/* Vérifie un jeton d'identité Google (« id_token », signé RS256) : signature avec les clés publiques de Google,
   émetteur, destinataire (notre identifiant client), expiration et nonce. Renvoie ses champs, ou lance une erreur. */
const enc = new TextEncoder();
const dec64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
let jwks = null, jwksAt = 0;
async function keys(fetcher) {
  if (!jwks || Date.now() - jwksAt > 3600e3) {
    const r = await fetcher('https://www.googleapis.com/oauth2/v3/certs');
    if (!r.ok) throw new Error('jwks ' + r.status);
    jwks = (await r.json()).keys; jwksAt = Date.now();
  }
  return jwks;
}
export async function verifyGoogle(token, { clientIds, nonce, fetcher = fetch, now = Date.now() }) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('format');
  const head = JSON.parse(new TextDecoder().decode(dec64(parts[0]))), body = JSON.parse(new TextDecoder().decode(dec64(parts[1])));
  if (head.alg !== 'RS256') throw new Error('alg');
  let jwk = (await keys(fetcher)).find(k => k.kid === head.kid);
  if (!jwk && Date.now() - jwksAt > 60e3) { jwks = null; jwk = (await keys(fetcher)).find(k => k.kid === head.kid); }   // clés renouvelées (au plus une fois par minute)
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, dec64(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('signature');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(body.iss)) throw new Error('iss');
  if (!clientIds.includes(body.aud)) throw new Error('aud');
  if (!(body.exp * 1000 > now - 60e3)) throw new Error('exp');
  if (nonce && body.nonce !== nonce) throw new Error('nonce');
  if (!body.sub) throw new Error('sub');
  return body;
}
