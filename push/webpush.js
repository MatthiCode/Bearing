/* Bearing — Web Push sans dépendance (WebCrypto) : chiffrement aes128gcm (RFC 8291) et signature VAPID (RFC 8292).
   Marche dans un Worker Cloudflare comme dans Node (globalThis.crypto). */
const enc = new TextEncoder();
const sub = () => globalThis.crypto.subtle;

export const b64u = {
  enc(buf) { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); },
};
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) {
  const k = await sub().importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await sub().sign('HMAC', k, data));
}

// Paire de clés VAPID : la publique (65 octets, base64url) va au navigateur, la privée (JWK) reste au serveur.
export async function makeVapid() {
  const kp = await sub().generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { pub: b64u.enc(await sub().exportKey('raw', kp.publicKey)), jwk: await sub().exportKey('jwk', kp.privateKey) };
}

async function vapidAuth(endpoint, vapid, subject) {
  const aud = new URL(endpoint).origin;
  const head = b64u.enc(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u.enc(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await sub().importKey('jwk', vapid.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await sub().sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));   // déjà au format JWS (r || s)
  return `vapid t=${head}.${body}.${b64u.enc(sig)}, k=${vapid.pub}`;
}

// Chiffre le message pour un abonnement { endpoint, keys: { p256dh, auth } }.
export async function encrypt(subscription, text) {
  const uaPub = b64u.dec(subscription.keys.p256dh), auth = b64u.dec(subscription.keys.auth);
  const as = await sub().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await sub().exportKey('raw', as.publicKey));
  const uaKey = await sub().importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await sub().deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hmac(await hmac(auth, shared), cat(enc.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])));
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await sub().importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await sub().encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(enc.encode(text), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);                                     // taille d'enregistrement : 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

// Envoie un message ; renvoie le code HTTP du service de push (201 = remis, 404/410 = abonnement mort).
export async function sendPush(subscription, payload, vapid, subject, ttl = 6 * 3600) {
  const body = await encrypt(subscription, JSON.stringify(payload));
  const r = await fetch(subscription.endpoint, {
    method: 'POST', body,
    headers: {
      Authorization: await vapidAuth(subscription.endpoint, vapid, subject),
      'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
      TTL: String(ttl), Urgency: 'high',
    },
  });
  return { status: r.status, text: r.ok ? '' : (await r.text()).slice(0, 300) };
}
