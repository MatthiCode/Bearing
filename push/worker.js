/* Bearing — serveur de notifications push (Cloudflare Worker + Durable Object).
   Le téléphone s'abonne et envoie un petit résumé de son état (le même que lit le service worker : prénom, série,
   tâches du jour, heures des rappels). Toutes les 5 minutes, le serveur regarde, pour chaque abonné et à son heure
   locale, si un rappel est dû (même moteur que l'app : reminders.js) et l'envoie. Rien d'autre n'est gardé. */
import '../reminders.js';
import { makeVapid, sendPush } from './webpush.js';
import { Social, netOf } from './social.js';
import { Links } from './links.js';
import { isAdmin, stats } from './stats.js';

const R = globalThis.BearingReminders;
const SUBJECT = 'https://matthicode.github.io/bearing/';
// Annonce d'une nouveauté : envoyée une seule fois à chaque appareil abonné (rappels activés), entre 10 h et 20 h chez lui,
// jusqu'à la date until. L'app offre le coffre annoncé à sa prochaine ouverture (ANNOUNCE dans app.js, même id).
const NEWS = { id: 'coffres-2026-12', until: '2027-01-15', title: 'nouveau : les coffres s’ouvrent en grand', body: 'un coffre t’est offert pour fêter ça. viens l’ouvrir !' };
const MAX_SUBS = 5000, MAX_DEVICES = 10, STALE_MS = 60 * 864e5;   // abonnements muets depuis 60 jours : oubliés
// Seuls les vrais services de push sont acceptés comme adresse d'envoi.
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^android\.googleapis\.com$/];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

// L'heure qu'il est chez l'abonné, sous forme d'une date dont les champs « locaux » (UTC ici) sont les siens.
function localNow(tz, at = new Date()) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(at).map(x => [x.type, x.value]));
    return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second));
  } catch { return localNow('Europe/Paris', at); }
}
const okSub = s => {
  try {
    const u = new URL(s.endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some(r => r.test(u.hostname)) && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string'
      && s.keys.p256dh.length < 200 && s.keys.auth.length < 100 && s.endpoint.length < 1000;
  } catch { return false; }
};
const okTz = tz => typeof tz === 'string' && tz.length < 64 && (() => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } })();
// Tâches à heure fixe : leurs rappels (une semaine, un jour, quelques heures ou minutes avant, à l'heure) sont
// choisis dans l'app ; le moteur est partagé (reminders.js). Les anciennes versions de l'app n'envoient pas de liste :
// 15 min avant, puis à l'heure.
const timedDue = (rec, now) => R.timedDue(rec.meta.timed, now.getTime() / 60000, rec.sentT || {});

// Le résumé de l'app, réduit à ce dont le moteur de rappels a besoin.
function cleanMeta(m = {}) {
  const s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const num = v => Number.isFinite(+v) ? Math.max(0, Math.min(1e7, Math.floor(+v))) : 0;
  const p = m.pending || {};
  return {
    enabled: !!m.enabled, level: ['soft', 'regular', 'loud'].includes(m.level) ? m.level : 'regular', time: /^\d\d:\d\d$/.test(m.time) ? m.time : '09:00',
    name: s(m.name, 24), goal: s(m.goal, 120), since: s(m.since, 10), lastActive: s(m.lastActive, 10), streak: num(m.streak), xp: num(m.xp),
    pending: { date: s(p.date, 10), count: num(p.count), title: s(p.title, 80) },
    timed: (Array.isArray(m.timed) ? m.timed : []).slice(0, 60)
      .filter(x => x && /^\d{4}-\d\d-\d\d$/.test(x.d) && /^\d\d:\d\d$/.test(x.t))
      .map(x => ({ d: x.d, t: x.t, title: s(x.title, 80), k: s(String(x.k || ''), 40), ...(Array.isArray(x.r) ? { r: R.remList(x.r) } : {}) })),
  };
}
async function idOf(endpoint) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return 'sub:' + [...h.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Limites de débit, en mémoire (une seule instance du serveur) : clé → [début de la fenêtre, nombre].
const LIMITS = {
  all: [240, 60e3],          // toutes requêtes, par adresse
  auth: [20, 10 * 60e3],     // connexions
  look: [60, 60e3],          // profils, pseudos, recherche
  write: [60, 60e3],         // actions de compte (amis, encouragements, synchro…)
  newsub: [10, 3600e3],      // nouveaux abonnements push
  test: [5, 3600e3],         // notification de test, par appareil
};
export class Hub {
  constructor(state, env = {}) { this.st = state.storage; this.rl = new Map(); this.env = env; this.links = new Links(this.st, env); this.social = new Social(this.st, env, (uid, p) => this.pushTo(uid, p), this.links); }
  hit(kind, who) {
    const [max, ms] = LIMITS[kind], k = kind + '|' + who, now = Date.now();
    if (this.rl.size > 20000) for (const [key, v] of this.rl) if (now - v[0] > 3600e3) this.rl.delete(key);
    let v = this.rl.get(k);
    if (!v || now - v[0] > ms) { v = [now, 0]; this.rl.set(k, v); }
    return ++v[1] > max;
  }
  // Abonnements d'un utilisateur connecté (un par appareil, 10 au plus) : index us:<id> pour ne pas tout parcourir.
  async linkSub(uid, id, on) {
    if (!uid) return;
    let list = (await this.st.get('us:' + uid)) || [];
    if (on && list.includes(id)) return;                  // déjà rangé : pas d'écriture
    list = list.filter(x => x !== id);
    if (on) { list.push(id); if (list.length > MAX_DEVICES) list = list.slice(-MAX_DEVICES); }
    if (list.length) await this.st.put('us:' + uid, list); else await this.st.delete('us:' + uid);
  }
  async pushTo(uid, payload) {
    const list = (await this.st.get('us:' + uid)) || [];
    for (const id of list) {
      const rec = await this.st.get(id);
      if (!rec || rec.uid !== uid) { await this.linkSub(uid, id, false); continue; }
      if (rec.meta?.enabled) { try { await this.send(id, rec, payload); } catch {} }
    }
  }
  async vapid() {
    let v = await this.st.get('vapid');
    if (!v) { v = await makeVapid(); await this.st.put('vapid', v); }
    return v;
  }
  async send(id, rec, payload) {
    const r = await sendPush(rec.sub, payload, await this.vapid(), SUBJECT);
    if (r.status === 404 || r.status === 410) { await this.st.delete(id); if (rec.uid) await this.linkSub(rec.uid, id, false); }   // abonnement révoqué : on l'oublie
    else if (r.status >= 400) console.log('push', r.status, r.text);
    return r;
  }
  async fetch(req) {
    const url = new URL(req.url), path = url.pathname;
    if (path === '/tick') { await this.tick(); return json({ ok: true }); }
    const ip = req.headers.get('CF-Connecting-IP') || '';
    const slow = () => json({ error: 'trop de requêtes, réessaie dans un moment' }, 429);
    if (this.hit('all', ip)) return slow();
    if (path === '/key') return json({ key: (await this.vapid()).pub });
    if (path === '/admin/stats') {                                        // tableau de bord privé (stats.js) : seuls les essais ratés comptent
      if (!(await isAdmin(req, this.env))) return this.hit('auth', ip) ? slow() : json({ error: 'clé refusée' }, 401);
      const r = json(await stats(this.st)); r.headers.set('Cache-Control', 'no-store'); return r;
    }
    if (path === '/link/cb') {                                            // retour de Google ou de Notion (connexions)
      if (this.hit('auth', ip)) return slow();
      const to = new URL(this.env.APP_URL);
      to.searchParams.set('lien', await this.links.callback(url, await netOf(req)));
      return new Response(null, { status: 302, headers: { Location: to.href, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
    }
    if (!['/sub', '/meta', '/unsub', '/test'].includes(path)) {           // comptes et amis
      const kind = path === '/auth' ? 'auth' : path === '/auth/poll' ? null : path.startsWith('/p/') || path === '/search' || (path === '/handle' && req.method === 'GET') ? 'look' : req.method === 'POST' ? 'write' : null;
      if (kind && this.hit(kind, ip)) return slow();
      let r;
      try { r = await this.social.route(req, path, url); } catch (e) { console.log('route', path, e && e.message); return json({ error: 'requête invalide' }, 400); }
      return json(r.body, r.status);
    }
    const who = await this.social.session(req);                           // appareil d'un utilisateur connecté
    let b;
    try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
    const s = b.sub || { endpoint: b.endpoint };
    if (!s || typeof s.endpoint !== 'string') return json({ error: 'no endpoint' }, 400);
    const id = await idOf(s.endpoint);
    if (path === '/unsub') { const old = await this.st.get(id); await this.st.delete(id); if (old && old.uid) await this.linkSub(old.uid, id, false); return json({ ok: true }); }
    const rec = await this.st.get(id);
    if (path === '/sub') {
      if (!okSub(s)) return json({ error: 'bad subscription' }, 400);
      if (!rec && this.hit('newsub', ip)) return slow();
      if (!rec && (await this.st.list({ prefix: 'sub:', limit: MAX_SUBS })).size >= MAX_SUBS) return json({ error: 'full' }, 503);
      const uid = who ? who.id : (rec || {}).uid || '';
      await this.st.put(id, { ...(rec || {}), sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, meta: cleanMeta(b.meta), tz: okTz(b.tz) ? b.tz : 'Europe/Paris', at: Date.now(), uid });
      if (rec && rec.uid && rec.uid !== uid) await this.linkSub(rec.uid, id, false);
      await this.linkSub(uid, id, true);
      return json({ ok: true });
    }
    if (!rec) return json({ error: 'unknown' }, 404);                          // l'app se réabonne alors
    if (path === '/meta') {
      const uid = who ? who.id : b.logout ? '' : rec.uid || '';
      await this.st.put(id, { ...rec, meta: cleanMeta(b.meta), tz: okTz(b.tz) ? b.tz : rec.tz, at: Date.now(), uid });
      if (rec.uid !== uid) await this.linkSub(rec.uid, id, false);
      await this.linkSub(uid, id, true);
      return json({ ok: true });
    }
    if (path === '/test' && this.hit('test', id)) return slow();
    if (path === '/test') {
      const msg = R.preview(rec.meta, localNow(rec.tz));
      const r = await this.send(id, rec, { title: msg.title, body: msg.body, tag: 'bearing-test' });
      return json({ ok: r.status < 300, status: r.status });
    }
    return json({ error: 'not found' }, 404);
  }
  // Toutes les 5 minutes : un rappel par créneau échu, et le récap du dimanche midi.
  async tick() {
    try { await this.social.sweep(); } catch {}
    const all = await this.st.list({ prefix: 'sub:' });
    if (!(await this.st.get('mig:us'))) {                 // une fois : index des abonnements par utilisateur
      for (const [id, rec] of all) if (rec.uid) await this.linkSub(rec.uid, id, true);
      await this.st.put('mig:us', 1);
    }
    for (const [id, rec] of all) {
      try {
        if (Date.now() - (rec.at || 0) > STALE_MS) { await this.st.delete(id); if (rec.uid) await this.linkSub(rec.uid, id, false); continue; }
        if (!rec.meta?.enabled) continue;
        const now = localNow(rec.tz), day = R.ymd(now);
        if (rec.news !== NEWS.id && day <= NEWS.until && now.getUTCHours() >= 10 && now.getUTCHours() < 20) {
          rec.news = NEWS.id; await this.st.put(id, rec);
          await this.send(id, rec, { title: NEWS.title, body: NEWS.body, tag: 'bearing-news' });
          continue;
        }
        const timed = timedDue(rec, now);                   // tâches à heure fixe
        if (timed.length) {
          rec.sentT = R.pruneSent(rec.sentT, day);
          timed.forEach(t => t.keys.forEach(k => { rec.sentT[k] = 1; }));
          await this.st.put(id, rec);
          let dead = false;
          for (const t of timed) { const r = await this.send(id, rec, t.msg); if (r.status === 404 || r.status === 410) { dead = true; break; } }
          if (dead) continue;
        }
        if (now.getUTCDay() === 0 && now.getUTCHours() >= 12 && rec.recapSent !== day) {
          rec.recapSent = day; await this.st.put(id, rec);
          await this.send(id, rec, { title: 'ta semaine en bref est prête', body: 'tes chiffres de la semaine t’attendent dans bearing', tag: 'bearing-recap' });
          continue;
        }
        if (rec.uid) {                                      // le soir : une série entre amis en danger
          const w = await this.social.eveningWarn(rec.uid, now.getUTCHours());
          if (w) { await this.send(id, rec, w); continue; }
        }
        const d = R.due({ ...rec.meta, lastSlot: rec.lastSlot }, now);
        if (!d) continue;
        rec.lastSlot = d.key; await this.st.put(id, rec);
        if (d.msg) await this.send(id, rec, { title: d.msg.title, body: d.msg.body, tag: 'bearing-' + d.key });
      } catch (e) { console.log('tick', id, e && e.message); }
    }
    try { await this.links.tick(); } catch (e) { console.log('links', e && e.message); }   // après les rappels, qui passent d'abord
  }
}

const hub = env => env.HUB.get(env.HUB.idFromName('main'));
async function readCapped(req, max) {
  if (+(req.headers.get('content-length') || 0) > max) return null;
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { try { await reader.cancel(); } catch {} return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const { pathname } = new URL(req.url);
    if (req.method === 'GET' && pathname === '/') return json({ ok: true, name: 'bearing-push' });
    if (pathname === '/tick') return json({ error: 'not found' }, 404);
    if (req.method === 'POST') {                       // corps lu avec une taille maximale, même sans Content-Length
      const max = pathname === '/sync' ? 2e6 : 16384, body = await readCapped(req, max);
      if (!body) return json({ error: 'too big' }, 413);
      req = new Request(req.url, { method: 'POST', headers: req.headers, body });
    }
    return hub(env).fetch(req);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(hub(env).fetch('https://hub/tick', { method: 'POST' }));
  },
};
