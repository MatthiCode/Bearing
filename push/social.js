/* Bearing — comptes (connexion Google), sauvegarde, amis, classement de la semaine, séries entre amis, encouragements.
   Tout vit dans le même Durable Object que les notifications (stockage clé → valeur) :
     u:<id>    l'utilisateur : pseudo, profil public, jours actifs, xp par jour, amis, demandes, nouvelles, tâches proposées
     g:<sub>   compte Google → id        h:<pseudo> → id        s:<empreinte du jeton> → session
     b:<id>    la sauvegarde complète de l'app        n:<nonce> → jeton, le temps de revenir de Google
     d:<id>:<id>  un duo (ids triés) : ses quêtes à deux et le nombre de quêtes réussies */
import { verifyGoogle } from './google.js';

const KINDS = ['gcal', 'notion'];                          // connexions (links.js)
const te = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const rand = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const sha = async s => hex(await crypto.subtle.digest('SHA-256', te.encode(s)));
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const int = (v, max = 1e9) => Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.floor(+v))) : 0;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
export const HANDLE = /^[a-z0-9_.]{3,20}$/;
const HANDOFF_MS = 2 * 60e3;
const SESSION_IDLE = 90 * 864e5, MAX_SESSIONS = 10;        // une session non utilisée pendant 90 jours expire ; 10 appareils au plus
const ADDS_PER_DAY = 30, MAX_REQ = 100, DECLINE_MS = 30 * 864e5;
// Suggestions d'amis : les amis de mes amis, 6 au plus ; une suggestion masquée ne revient pas avant 90 jours.
const SUGG_MAX = 6, HIDE_MS = 90 * 864e5;
// Tâches proposées à un ami : 20 par jour, 30 en attente chez lui (5 par ami), une notification toutes les 10 minutes par ami.
// Propositions de tâches : 1 par jour et par ami, une catégorie (ou aucune : devinée chez l'ami) et une durée en jours
// (1 = aujourd'hui seulement ; 3, 7 ou 30 = chaque jour pendant ce nombre de jours).
const SUG_MAX = 30, SUG_FROM = 5, SUG_PUSH_MS = 10 * 60e3, SUG_DAYS = [1, 3, 7, 30];
const SUG_CATS = ['sport', 'sante', 'etudes', 'travail', 'maison', 'social', 'finances', 'perso'];
const CAT_NAME = { sante: 'santé', etudes: 'études' };
const sugTo = (u, day) => u.sugs && u.sugs.d === day && Array.isArray(u.sugs.to) ? u.sugs.to : [];
const sugOut = x => ({ id: x.id, title: x.title, cat: x.cat || '', days: x.days || (x.freq === 'daily' ? 30 : 1), at: x.at });
// Gels de série offerts : 1 par jour et par ami, 2 en attente au plus chez celui qui les reçoit (sa réserve n'en contient pas plus).
const GIFT_MAX = 2;
const giftTo = (u, day) => u.gave && u.gave.d === day && Array.isArray(u.gave.to) ? u.gave.to : [];
// Titre proposé : texte simple, sans caractères de contrôle ni d'inversion de sens, espaces resserrés, 60 caractères.
const cleanBio = v => typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 50).join('').trim() : '';   // bio du profil, 50 caractères
const cleanTitle = v => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60).trim() : '';
// Réseau de l'appareil (adresse IPv4, ou préfixe /64 en IPv6), haché : sert seulement à comparer deux requêtes.
export async function netOf(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  return sha(ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);
}
const MAX_BACKUP = 1800000;
const NEWS_MS = 864e5;                                     // une nouvelle disparaît au bout de 24 h
const freshNews = u => (u.news || []).filter(n => Date.now() - (n.at || 0) < NEWS_MS);

// Dates « locales » : on reprend la même astuce que les rappels (date dont les champs UTC sont l'heure de l'abonné).
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(Date.UTC(y, m - 1, d + n))); };
export function localDay(tz, at = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at); }
  catch { return localDay('Europe/Paris', at); }
}
const monday = day => { const [y, m, d] = day.split('-').map(Number), w = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; return addDays(day, -w); };

// Ce que l'app envoie de public : vérifié et borné.
export function cleanPub(p = {}) {
  const pic = (v, max) => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < max ? v : '';
  const avatar = pic(p.avatar, 60000), banner = pic(p.banner, 160000);   // photo 128 px, bannière 900 × 300 (profil seulement)
  const days = (Array.isArray(p.days) ? p.days : []).filter(isDate).slice(-400);
  const xpDays = {};
  Object.entries(p.xpDays && typeof p.xpDays === 'object' ? p.xpDays : {}).filter(([d]) => isDate(d)).sort().slice(-21).forEach(([d, v]) => { xpDays[d] = int(v, 1e6); });
  // Tâches cochées par jour et par catégorie (« autre » : sans catégorie), sur 14 jours : sert aux quêtes à deux.
  const cats = {};
  Object.entries(p.cats && typeof p.cats === 'object' ? p.cats : {}).filter(([d, v]) => isDate(d) && v && typeof v === 'object').sort().slice(-14).forEach(([d, v]) => {
    const o = {};
    Object.entries(v).forEach(([c, n]) => { const k = int(n, 500); if (k && (SUG_CATS.includes(c) || c === 'autre')) o[c] = k; });
    if (Object.keys(o).length) cats[d] = o;
  });
  return {
    name: str(p.name, 24), bio: cleanBio(p.bio), avatar, banner, color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '',
    rank: int(p.rank, 50), xp: int(p.xp), streak: int(p.streak, 1e5), best: int(p.best, 1e5), dist: int(p.dist, 1e4),
    days, xpDays, cats,
  };
}
export const weekXp = (u, day = localDay(u.tz)) => { const from = monday(day); return Object.entries(u.pub?.xpDays || {}).reduce((a, [d, v]) => d >= from && d <= day ? a + v : a, 0); };
// Série entre amis : jours consécutifs où les deux ont coché au moins une tâche (aujourd'hui compte s'il est déjà fait par les deux).
export function friendStreak(a, b, day) {
  const A = new Set(a.pub?.days || []), B = new Set(b.pub?.days || []);
  const both = d => A.has(d) && B.has(d);
  const lit = both(day);
  let d = lit ? day : addDays(day, -1), n = 0;
  while (both(d) && n < 4000) { n++; d = addDays(d, -1); }
  return { n, lit };
}
// ---- Quêtes à deux
// Deux amis lancent une quête de 7 jours (aujourd'hui compris) :
//   goal  « objectif commun » : n tâches cochées à eux deux, d'une catégorie ou de toutes ;
//   same  « le même jour »    : n jours où chacun coche au moins une tâche de la catégorie.
// Une seule quête de chaque sorte à la fois par duo. Réussie, elle compte pour le duo (badge, flamme jumelle).
export const Q_GOAL = [10, 20, 30], Q_SAME = [3, 5, 7], Q_LEN = 7;
const Q_PUSH_MS = 10 * 60e3, Q_KEEP_MS = 30 * 864e5;
export const pairKey = (a, b) => 'd:' + [a, b].sort().join(':');
const catsOn = (u, d, cat) => { const c = (u.pub?.cats || {})[d] || {}; return cat ? c[cat] || 0 : Object.values(c).reduce((a, v) => a + v, 0); };
// Avancement vu par a : sa part, celle de l'autre, et le total (borné à l'objectif).
export function questProgress(q, a, b) {
  let mine = 0, theirs = 0, same = 0;
  for (let d = q.from, k = 0; d <= q.to && k < 40; d = addDays(d, 1), k++) {
    const x = catsOn(a, d, q.cat), y = catsOn(b, d, q.cat);
    if (q.k === 'same') { mine += x ? 1 : 0; theirs += y ? 1 : 0; if (x && y) same++; }
    else { mine += x; theirs += y; }
  }
  return { mine, theirs, got: Math.min(q.n, q.k === 'same' ? same : mine + theirs) };
}
// Vue publique d'un utilisateur.
export function view(u) {
  const day = localDay(u.tz), p = u.pub || {};
  return { id: u.id, handle: u.handle || '', name: p.name || u.handle || '', avatar: p.avatar || '', color: p.color || '', rank: p.rank || 0, xp: p.xp || 0,
    streak: (p.days || []).includes(day) || (p.days || []).includes(addDays(day, -1)) ? p.streak || 0 : 0, best: p.best || 0, dist: p.dist || 0,
    wk: weekXp(u, day), today: (p.days || []).includes(day) };
}

export class Social {
  constructor(st, env, pushTo, links) { this.st = st; this.env = env; this.pushTo = pushTo; this.links = links; }
  ids() { return String(this.env.GOOGLE_CLIENT_ID || '').split(',').map(s => s.trim()).filter(Boolean); }
  async user(id) { return id ? await this.st.get('u:' + id) : null; }
  async save(u) { await this.st.put('u:' + u.id, u); }
  async session(req) {
    const m = /^Bearer (.{20,100})$/.exec(req.headers.get('Authorization') || '');
    if (!m) return null;
    const k = 's:' + await sha(m[1]), s = await this.st.get(k), now = Date.now();
    if (!s) return null;
    const seen = s.seen || s.at || 0;
    if (now - seen > SESSION_IDLE) { await this.st.delete(k); return null; }
    if (now - seen > 864e5) await this.st.put(k, { ...s, seen: now });   // « vue » au plus une fois par jour
    const u = await this.user(s.uid);
    if (!u) await this.st.delete(k);
    return u || null;
  }
  // Nouvelle session : 10 appareils au plus, la plus ancienne est fermée au-delà.
  async newSession(u) {
    const token = rand(32), h = await sha(token);
    await this.st.put('s:' + h, { uid: u.id, at: Date.now(), seen: Date.now() });
    u.sess = [...(u.sess || []), h];
    while (u.sess.length > MAX_SESSIONS) await this.st.delete('s:' + u.sess.shift());
    await this.save(u);
    return token;
  }
  async dropSessions(u) {
    const all = await this.st.list({ prefix: 's:' });
    for (const [k, s] of all) if (s && s.uid === u.id) await this.st.delete(k);
    u.sess = [];
  }
  async news(u, item) { u.news = [{ ...item, at: Date.now() }, ...freshNews(u)].slice(0, 30); }
  // Le duo de u et t, vu par u : quêtes avec leur avancement. Marque les quêtes atteintes comme réussies (et prévient t),
  // retire celles qui ont expiré sans être finies et celles qui sont réussies et récupérées par les deux (ou trop vieilles).
  async duo(u, t, day = localDay(u.tz)) {
    const key = pairKey(u.id, t.id), P = await this.st.get(key);
    if (!P) return { wins: 0, q: [] };
    let changed = false, won = [];
    for (const q of P.q) {
      if (q.done) continue;
      if (questProgress(q, u, t).got >= q.n) { q.done = day; q.doneAt = Date.now(); P.wins = (P.wins || 0) + 1; changed = true; won.push(q); }
    }
    const keep = P.q.filter(q => q.done ? (q.got || []).length < 2 && Date.now() - (q.doneAt || 0) < Q_KEEP_MS : q.to >= day);
    if (keep.length !== P.q.length) { P.q = keep; changed = true; }
    if (changed) await this.st.put(key, P);
    for (const q of won) {
      await this.news(u, { k: 'qdone', from: t.id }); await this.news(t, { k: 'qdone', from: u.id });
      await this.save(u); await this.save(t);
      await this.pushTo(t.id, { title: `quête à deux réussie avec ${view(u).name || '@' + u.handle}`, body: 'ouvre bearing pour récupérer ta récompense.', tag: 'bearing-qdone-' + u.id });
    }
    return {
      wins: P.wins || 0,
      q: P.q.map(q => ({ id: q.id, k: q.k, cat: q.cat, n: q.n, from: q.from, to: q.to, mineStart: q.by === u.id, done: q.done || '', claimed: (q.got || []).includes(u.id), ...questProgress(q, u, t) })),
    };
  }
  // Les duos d'un utilisateur qui ont déjà réussi une quête, les meilleurs d'abord (badges du profil).
  async duos(u, max = 3) {
    const out = [];
    for (const id of u.duo || []) {
      const P = await this.st.get(pairKey(u.id, id)); if (!P || !P.wins) continue;
      const t = await this.user(id); if (!t) continue;
      out.push({ ...view(t), wins: P.wins });
    }
    return out.sort((a, b) => b.wins - a.wins).slice(0, max);
  }
  async dropDuo(u, t) {
    await this.st.delete(pairKey(u.id, t.id));
    u.duo = (u.duo || []).filter(i => i !== t.id); t.duo = (t.duo || []).filter(i => i !== u.id);
  }
  me(u) {
    return { ...view(u), friends: u.friends || [], reqIn: u.reqIn || [], reqOut: u.reqOut || [], inv: u.inv, hasBackup: !!u.rev, rev: u.rev || 0, sugOff: !!u.sugOff };
  }
  /* Suggestions d'amis : les amis de mes amis, classés par nombre d'amis en commun. Jamais : moi, mes amis, les demandes
     en cours, ceux que j'ai masqués, ceux qui ont refusé ma demande il y a moins de 30 jours, ni ceux qui ont choisi de ne
     pas apparaître dans les suggestions (sugOff). Seul le nombre d'amis en commun est montré, pas leurs noms. */
  async suggestions(u, friends) {
    const skip = new Set([u.id, ...(u.friends || []), ...(u.reqIn || []), ...(u.reqOut || [])]), now = Date.now();
    Object.entries(u.sugHide || {}).forEach(([id, at]) => { if (now - at < HIDE_MS) skip.add(id); });
    const common = new Map();
    friends.forEach(f => (f.friends || []).forEach(id => { if (!skip.has(id)) common.set(id, (common.get(id) || 0) + 1); }));
    const top = [...common.entries()].sort((a, b) => b[1] - a[1]).slice(0, SUGG_MAX * 3);
    const users = await Promise.all(top.map(([id]) => this.user(id)));
    return users.map((c, i) => c && c.handle && !c.sugOff && !(now - ((c.declined || {})[u.id] || 0) < DECLINE_MS) ? { ...view(c), common: top[i][1] } : null)
      .filter(Boolean).slice(0, SUGG_MAX);
  }

  async route(req, path, url) {
    const J = (o, s = 200) => ({ body: o, status: s });
    // ---- Connexion
    if (path === '/auth' && req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      if (!this.ids().length) return J({ error: 'google non configuré' }, 503);
      // Le nombre à usage unique est obligatoire, et un jeton Google ne sert qu'une fois.
      if (typeof b.nonce !== 'string' || b.nonce.length < 16 || b.nonce.length > 100) return J({ error: 'connexion refusée' }, 401);
      const used = 'un:' + await sha(b.nonce);
      if (await this.st.get(used)) return J({ error: 'connexion refusée' }, 401);
      let g;
      try { g = await verifyGoogle(b.id_token, { clientIds: this.ids(), nonce: b.nonce, fetcher: this.env.fetcher || fetch }); }
      catch { return J({ error: 'connexion refusée' }, 401); }
      await this.st.put(used, { at: Date.now() });
      let id = await this.st.get('g:' + g.sub), u = await this.user(id), created = false;
      if (!u) {
        id = rand(9); created = true;
        u = { id, g: g.sub, handle: '', pub: cleanPub({}), tz: 'Europe/Paris', friends: [], reqIn: [], reqOut: [], news: [], inv: rand(6), created: Date.now() };
        await this.save(u); await this.st.put('g:' + g.sub, id);
      }
      // Relais vers l'app (iPhone : page de retour ouverte hors de l'app). Seulement si l'app le demande, gardé 2 minutes,
      // et remis uniquement à un appareil sur le même réseau : un lien de connexion fabriqué ailleurs ne rapporte rien.
      if (b.handoff) {
        await this.st.put('n:' + await sha(b.nonce), { uid: id, at: Date.now(), net: await netOf(req) });
        return J({ handoff: true });
      }
      const token = await this.newSession(u);
      return J({ token, created, me: this.me(u) });
    }
    if (path === '/auth/poll') {
      const n = url.searchParams.get('n') || '', k = 'n:' + await sha(n), v = n && await this.st.get(k);
      if (!v) return J({ pending: true });
      if (Date.now() - v.at > HANDOFF_MS) { await this.st.delete(k); return J({ pending: true }); }
      if (v.net !== await netOf(req)) return J({ pending: true });     // autre réseau : jamais de session
      await this.st.delete(k);
      const owner = await this.user(v.uid);
      if (!owner) return J({ pending: true });
      return J({ token: await this.newSession(owner) });
    }
    if (path.startsWith('/p/')) {                                   // profil public, par pseudo
      const id = await this.st.get('h:' + decodeURIComponent(path.slice(3)).toLowerCase()), u = await this.user(id);
      if (!u) return J({ error: 'introuvable' }, 404);
      const me = await this.session(req);
      const out = { ...view(u), banner: u.pub?.banner || '', bio: u.pub?.bio || '' };     // bannière et bio : seulement sur le profil
      if (me && me.id !== u.id) {
        out.rel = (me.friends || []).includes(u.id) ? 'friend' : (me.reqOut || []).includes(u.id) ? 'sent' : (me.reqIn || []).includes(u.id) ? 'asked' : 'none';
        if (out.rel === 'friend') { out.fs = friendStreak(me, u, localDay(me.tz)); out.duo = await this.duo(me, u); }
      }
      out.duos = await this.duos(u);
      return J(out);
    }
    if (path === '/handle' && req.method === 'GET') {
      const h = (url.searchParams.get('h') || '').toLowerCase();
      return J({ ok: HANDLE.test(h), free: HANDLE.test(h) && !(await this.st.get('h:' + h)) });
    }

    const u = await this.session(req);
    if (!u) return J({ error: 'non connecté' }, 401);
    const b = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

    if (path === '/me') return J({ me: this.me(u) });
    if (path === '/logout') {
      if (b.all) { await this.dropSessions(u); await this.save(u); return J({ ok: true }); }   // tous les appareils
      const m = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || ''), h = await sha(m[1]);
      await this.st.delete('s:' + h);
      u.sess = (u.sess || []).filter(x => x !== h); await this.save(u);
      return J({ ok: true });
    }
    if (path === '/handle') {
      const h = String(b.handle || '').toLowerCase().trim();
      if (!HANDLE.test(h)) return J({ error: 'pseudo invalide' }, 400);
      const owner = await this.st.get('h:' + h);
      if (owner && owner !== u.id) return J({ error: 'pseudo déjà pris' }, 409);
      if (u.handle && u.handle !== h) await this.st.delete('h:' + u.handle);
      u.handle = h; await this.st.put('h:' + h, u.id); await this.save(u);
      return J({ me: this.me(u) });
    }
    // ---- Sauvegarde et profil public
    if (path === '/sync') {
      const before = weekXp(u);
      if (b.pub) u.pub = cleanPub(b.pub);
      if (typeof b.tz === 'string' && b.tz.length < 64) { try { localDay(b.tz); u.tz = b.tz; } catch {} }
      let conflict = false;
      if (typeof b.data === 'string') {
        if (b.data.length > MAX_BACKUP) return J({ error: 'sauvegarde trop lourde' }, 413);
        if (!b.force && (b.base || 0) !== (u.rev || 0)) conflict = true;
        else { u.rev = (u.rev || 0) + 1; u.at = Date.now(); await this.st.put('b:' + u.id, { rev: u.rev, at: u.at, data: b.data }); await this.links.mark(u.id); }
      }
      await this.save(u);
      if (typeof b.data === 'string' && !conflict) this.links.kick(u.id);   // agenda et notion : en arrière-plan
      await this.overtake(u, before);
      for (const id of u.duo || []) {                          // une quête à deux vient peut-être d'être atteinte
        const P = await this.st.get(pairKey(u.id, id));
        if (!P || !P.q.some(q => !q.done)) continue;
        const t = await this.user(id); if (t && (u.friends || []).includes(t.id)) await this.duo(u, t);
      }
      return J(conflict ? { conflict: true, rev: u.rev, at: u.at } : { rev: u.rev || 0, at: u.at || 0 }, conflict ? 409 : 200);
    }
    if (path === '/backup') {
      const bk = await this.st.get('b:' + u.id);
      return J(bk || { rev: 0, data: null });
    }
    // ---- Connexions : Google Agenda et Notion (links.js)
    if (path === '/link') return J(await this.links.status(u));
    if (path === '/link/start') {
      const to = await this.links.start(u, b.k, url.origin, await netOf(req));
      return to ? J({ url: to }) : J({ error: 'connexion non configurée' }, 503);
    }
    if (path === '/link/off') {
      if (!KINDS.includes(b.k)) return J({ error: 'connexion inconnue' }, 400);
      await this.links.off(u.id, b.k);
      return J(await this.links.status(u));
    }
    // ---- Amis
    if (path === '/friends') {
      const day = localDay(u.tz), ids = [...new Set([...(u.friends || []), ...(u.reqIn || []), ...(u.reqOut || [])])];
      const all = new Map((await Promise.all(ids.map(id => this.user(id)))).filter(Boolean).map(x => [x.id, x]));
      const v = id => all.get(id);
      const friends = await Promise.all((u.friends || []).map(v).filter(Boolean).map(async f => ({ ...view(f), fs: friendStreak(u, f, day), cheered: (u.cheers || {})[f.id] === day,
        duo: (u.duo || []).includes(f.id) ? await this.duo(u, f, day) : { wins: 0, q: [] } })));
      if ((u.news || []).length !== freshNews(u).length) { u.news = freshNews(u); await this.save(u); }   // ménage des nouvelles de plus de 24 h
      const newsIds = [...new Set([...(u.news || []), ...(u.sug || []), ...(u.gifts || [])].map(n => n.from))].filter(id => id && !all.has(id));
      (await Promise.all(newsIds.map(id => this.user(id)))).filter(Boolean).forEach(x => all.set(x.id, x));
      return J({
        me: { ...this.me(u), wk: weekXp(u, day) }, friends,
        reqIn: (u.reqIn || []).map(v).filter(Boolean).map(view), reqOut: (u.reqOut || []).map(v).filter(Boolean).map(view),
        news: (u.news || []).filter(n => all.has(n.from)).map(n => ({ ...n, who: view(all.get(n.from)) })),
        sug: (u.sug || []).filter(x => all.has(x.from)).map(x => ({ ...sugOut(x), who: view(all.get(x.from)) })),
        sugTo: sugTo(u, day),                                   // amis à qui une tâche a déjà été proposée aujourd'hui
        gifts: (u.gifts || []).map(g => ({ id: g.id, who: all.has(g.from) ? view(all.get(g.from)) : null })),   // gels offerts, à récupérer
        giftTo: giftTo(u, day),
        week: { from: monday(day), to: addDays(monday(day), 6), day },
        sugg: await this.suggestions(u, (u.friends || []).map(v).filter(Boolean)),
      });
    }
    if (path === '/friend/hide') {                            // « × » sur une suggestion : elle ne revient pas avant 90 jours
      if (typeof b.id !== 'string' || b.id.length > 64) return J({ error: 'introuvable' }, 400);
      const now = Date.now();
      u.sugHide = Object.fromEntries(Object.entries(u.sugHide || {}).filter(([, at]) => now - at < HIDE_MS).slice(-199));
      u.sugHide[b.id] = now;
      await this.save(u);
      return J({ ok: true });
    }
    if (path === '/privacy') {                                // apparaître ou non dans les suggestions des amis de mes amis
      u.sugOff = b.sugOff === true;
      await this.save(u);
      return J({ me: this.me(u) });
    }
    if (path === '/search') {
      const q = (url.searchParams.get('q') || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_.]/g, '');
      if (q.length < 2) return J({ users: [] });
      const hits = await this.st.list({ prefix: 'h:' + q, limit: 10 });
      const users = (await Promise.all([...hits.values()].filter(id => id !== u.id).map(id => this.user(id)))).filter(Boolean).map(x => ({
        ...view(x), rel: (u.friends || []).includes(x.id) ? 'friend' : (u.reqOut || []).includes(x.id) ? 'sent' : (u.reqIn || []).includes(x.id) ? 'asked' : 'none' }));
      return J({ users });
    }
    if (path === '/friend/add') {
      const id = b.id || await this.st.get('h:' + String(b.handle || '').toLowerCase()), t = await this.user(id);
      if (!t || t.id === u.id) return J({ error: 'introuvable' }, 404);
      if ((u.friends || []).includes(t.id)) return J({ status: 'friend' });
      if ((u.friends || []).length >= 200) return J({ error: 'trop d’amis' }, 400);
      const viaLink = typeof b.code === 'string' && b.code.length > 0 && b.code === t.inv, asked = (u.reqIn || []).includes(t.id);
      if (viaLink || asked) { await this.link(u, t); return J({ status: 'friend' }); }
      if ((u.reqOut || []).includes(t.id)) return J({ status: 'sent' });             // déjà demandé : ni doublon, ni notification
      // Anti-spam : 30 demandes par jour, 100 en attente de chaque côté, et une demande refusée ne revient pas avant 30 jours.
      const day = localDay(u.tz);
      u.adds = u.adds && u.adds.d === day ? u.adds : { d: day, n: 0 };
      if (u.adds.n >= ADDS_PER_DAY) return J({ error: 'trop de demandes aujourd’hui' }, 429);
      if ((u.reqOut || []).length >= MAX_REQ) return J({ error: 'trop de demandes en attente' }, 429);
      if ((t.reqIn || []).length >= MAX_REQ) return J({ error: 'cette personne a trop de demandes' }, 429);
      u.adds.n++;
      const refused = (t.declined || {})[u.id];
      if (refused && Date.now() - refused < DECLINE_MS) { await this.save(u); return J({ status: 'sent' }); }   // en silence
      u.reqOut = [...new Set([...(u.reqOut || []), t.id])]; t.reqIn = [...new Set([...(t.reqIn || []), u.id])];
      // Une seule notification par jour et par personne, même si la demande est annulée puis refaite.
      t.reqPush = Object.fromEntries(Object.entries(t.reqPush || {}).filter(([, d]) => d === localDay(t.tz)));
      const notify = !t.reqPush[u.id];
      t.reqPush[u.id] = localDay(t.tz);
      await this.news(t, { k: 'req', from: u.id });
      await this.save(u); await this.save(t);
      if (notify) await this.pushTo(t.id, { title: `${view(u).name || '@' + u.handle} veut être ton ami`, body: 'ouvre bearing pour accepter.', tag: 'bearing-req-' + u.id });
      return J({ status: 'sent' });
    }
    if (path === '/friend/accept' || path === '/friend/decline' || path === '/friend/remove') {
      const t = await this.user(b.id);
      if (!t) return J({ error: 'introuvable' }, 404);
      if (path === '/friend/accept') {
        if (!(u.reqIn || []).includes(t.id)) return J({ error: 'pas de demande' }, 400);
        await this.link(u, t); return J({ status: 'friend' });
      }
      if (path === '/friend/decline' && (u.reqIn || []).includes(t.id)) {          // refusée : pas de nouvelle demande avant 30 jours
        u.declined = Object.fromEntries(Object.entries(u.declined || {}).filter(([, at]) => Date.now() - at < DECLINE_MS));
        u.declined[t.id] = Date.now();
      }
      const drop = (x, y) => { x.friends = (x.friends || []).filter(i => i !== y.id); x.reqIn = (x.reqIn || []).filter(i => i !== y.id); x.reqOut = (x.reqOut || []).filter(i => i !== y.id); x.sug = (x.sug || []).filter(s => s.from !== y.id); };
      drop(u, t); drop(t, u);
      if (path !== '/friend/decline') await this.dropDuo(u, t);
      await this.save(u); await this.save(t);
      return J({ ok: true });
    }
    if (path === '/cheer') {
      const t = await this.user(b.id), day = localDay(u.tz);
      if (!t || !(u.friends || []).includes(t.id)) return J({ error: 'pas ami' }, 400);
      u.cheers = Object.fromEntries(Object.entries(u.cheers || {}).filter(([, d]) => d === day));
      if (u.cheers[t.id] === day) return J({ error: 'déjà encouragé aujourd’hui' }, 429);
      u.cheers[t.id] = day;
      await this.news(t, { k: 'cheer', from: u.id });
      await this.save(u); await this.save(t);
      const who = view(u).name || '@' + u.handle, fs = friendStreak(u, t, day);
      const lines = fs.n >= 2 ? [`${who} t’encourage`, `votre série de ${fs.n} jours compte sur toi.`] : t && view(t).today ? [`${who} t’encourage`, 'belle journée, continue comme ça !'] : [`${who} t’encourage`, 'une petite tâche aujourd’hui ?'];
      await this.pushTo(t.id, { title: lines[0], body: lines[1], tag: 'bearing-cheer-' + u.id });
      return J({ ok: true });
    }
    // ---- Offrir un gel de série (l'app de celui qui offre retire le gel ou les pièces quand la réponse est bonne)
    if (path === '/gift') {
      const t = await this.user(b.id), day = localDay(u.tz), to = giftTo(u, day);
      if (!t || !(u.friends || []).includes(t.id)) return J({ error: 'pas ami' }, 400);
      if (to.includes(t.id)) return J({ error: 'déjà un gel offert aujourd’hui' }, 429);
      if ((t.gifts || []).length >= GIFT_MAX) return J({ error: 'cet ami a déjà des gels en attente' }, 409);
      u.gave = { d: day, to: [...to, t.id] };
      t.gifts = [...(t.gifts || []), { id: rand(6), from: u.id, at: Date.now() }];
      await this.news(t, { k: 'gift', from: u.id });
      await this.save(u); await this.save(t);
      await this.pushTo(t.id, { title: `${view(u).name || '@' + u.handle} t’offre un gel de série`, body: 'ouvre bearing pour le récupérer.', tag: 'bearing-gift-' + u.id });
      return J({ ok: true });
    }
    if (path === '/gift/claim') {                             // une seule fois, même avec deux appareils
      if (!(u.gifts || []).some(g => g.id === b.gid)) return J({ error: 'introuvable' }, 404);
      u.gifts = u.gifts.filter(g => g.id !== b.gid);
      await this.save(u);
      return J({ ok: true });
    }
    // ---- Proposer une tâche à un ami
    if (path === '/suggest') {
      const t = await this.user(b.id), day = localDay(u.tz);
      if (!t || !(u.friends || []).includes(t.id)) return J({ error: 'pas ami' }, 400);
      const title = cleanTitle(b.title), cat = SUG_CATS.includes(b.cat) ? b.cat : '', days = SUG_DAYS.includes(+b.days) ? +b.days : 1;
      if (!title) return J({ error: 'tâche vide' }, 400);
      const to = sugTo(u, day);
      if (to.includes(t.id)) return J({ error: 'déjà une tâche proposée aujourd’hui' }, 429);
      const pend = t.sug || [];
      if (pend.length >= SUG_MAX || pend.filter(x => x.from === u.id).length >= SUG_FROM) return J({ error: 'assez de propositions en attente' }, 429);
      if (pend.some(x => x.from === u.id && x.title.toLowerCase() === title.toLowerCase())) return J({ error: 'déjà proposée, en attente' }, 409);
      u.sugs = { d: day, to: [...to, t.id] };
      t.sug = [...pend, { id: rand(6), from: u.id, title, cat, days, at: Date.now() }];
      t.sugPush = Object.fromEntries(Object.entries(t.sugPush || {}).filter(([, at]) => Date.now() - at < SUG_PUSH_MS));
      const notify = !t.sugPush[u.id];
      if (notify) t.sugPush[u.id] = Date.now();
      await this.save(u); await this.save(t);
      if (notify) await this.pushTo(t.id, { title: `${view(u).name || '@' + u.handle} te propose une tâche`, body: `« ${title} »`, tag: 'bearing-sug-' + u.id });
      return J({ ok: true });
    }
    if (path === '/suggest/answer') {
      const x = (u.sug || []).find(s => s.id === b.sid);
      if (!x) return J({ error: 'introuvable' }, 404);
      u.sug = u.sug.filter(s => s.id !== x.id);
      const from = b.ok ? await this.user(x.from) : null;
      if (from) await this.news(from, { k: 'sugok', from: u.id, title: x.title });
      await this.save(u); if (from) await this.save(from);
      if (from) await this.pushTo(from.id, { title: `${view(u).name || '@' + u.handle} a ajouté ta tâche`, body: `« ${x.title} »`, tag: 'bearing-sugok-' + u.id });
      return J({ ok: true, task: b.ok ? sugOut(x) : null });
    }
    // ---- Quêtes à deux
    if (path === '/duo/start' || path === '/duo/cancel' || path === '/duo/claim') {
      const t = await this.user(b.id), day = localDay(u.tz);
      if (!t || !(u.friends || []).includes(t.id)) return J({ error: 'pas ami' }, 400);
      const key = pairKey(u.id, t.id), P = (await this.st.get(key)) || { wins: 0, q: [] };
      if (path === '/duo/start') {
        const k = b.k === 'same' ? 'same' : b.k === 'goal' ? 'goal' : '', cat = SUG_CATS.includes(b.cat) ? b.cat : '';
        if (!k) return J({ error: 'quête inconnue' }, 400);
        const n = (k === 'goal' ? Q_GOAL : Q_SAME).includes(+b.n) ? +b.n : (k === 'goal' ? Q_GOAL : Q_SAME)[0];
        await this.duo(u, t, day);                             // ménage d'abord : une quête expirée libère la place
        const cur = (await this.st.get(key)) || P;
        if (cur.q.some(q => q.k === k && !q.done)) return J({ error: 'une quête de ce genre est déjà en cours' }, 409);
        cur.q = [...cur.q, { id: rand(6), k, cat, n, from: day, to: addDays(day, Q_LEN - 1), by: u.id, at: Date.now(), done: '', got: [] }];
        await this.st.put(key, cur);
        u.duo = [...new Set([...(u.duo || []), t.id])]; t.duo = [...new Set([...(t.duo || []), u.id])];
        await this.news(t, { k: 'qnew', from: u.id });
        cur.push = Object.fromEntries(Object.entries(cur.push || {}).filter(([, at]) => Date.now() - at < Q_PUSH_MS));
        const notify = !cur.push[u.id];
        if (notify) { cur.push[u.id] = Date.now(); await this.st.put(key, cur); }
        await this.save(u); await this.save(t);
        if (notify) await this.pushTo(t.id, { title: `${view(u).name || '@' + u.handle} lance une quête à deux`, body: k === 'goal' ? `objectif commun : ${n} tâches à vous deux en 7 jours.` : `accomplir pendant ${n} jours une tâche${cat ? ' ' + (CAT_NAME[cat] || cat) : ''}, cochée par vous deux le même jour.`, tag: 'bearing-qnew-' + u.id });
        return J({ duo: await this.duo(u, t, day) });
      }
      const q = P.q.find(x => x.id === b.qid);
      if (!q) return J({ error: 'quête introuvable' }, 404);
      if (path === '/duo/cancel') {
        if (q.done) return J({ error: 'déjà réussie' }, 409);
        P.q = P.q.filter(x => x !== q); await this.st.put(key, P);
        return J({ duo: await this.duo(u, t, day) });
      }
      if (!q.done) return J({ error: 'pas encore réussie' }, 409);
      if ((q.got || []).includes(u.id)) return J({ error: 'déjà récupérée' }, 409);
      q.got = [...(q.got || []), u.id]; await this.st.put(key, P);
      return J({ ok: true, k: q.k, wins: P.wins || 0, duo: await this.duo(u, t, day) });
    }
    if (path === '/account/delete') {
      for (const id of new Set([...(u.friends || []), ...(u.reqIn || []), ...(u.reqOut || [])])) {
        const t = await this.user(id); if (!t) continue;
        t.friends = (t.friends || []).filter(i => i !== u.id); t.reqIn = (t.reqIn || []).filter(i => i !== u.id); t.reqOut = (t.reqOut || []).filter(i => i !== u.id);
        t.news = (t.news || []).filter(n => n.from !== u.id); t.sug = (t.sug || []).filter(s => s.from !== u.id);
        t.gifts = (t.gifts || []).map(g => g.from === u.id ? { ...g, from: '' } : g);   // le cadeau reste, sans son auteur
        await this.dropDuo(u, t);
        await this.save(t);
      }
      await this.links.drop(u.id);
      await this.dropSessions(u);
      if (u.handle) await this.st.delete('h:' + u.handle);
      await this.st.delete('g:' + u.g); await this.st.delete('b:' + u.id); await this.st.delete('u:' + u.id);
      return J({ ok: true });
    }
    return J({ error: 'not found' }, 404);
  }

  async link(u, t) {
    const add = (x, y) => { x.friends = [...new Set([...(x.friends || []), y.id])]; x.reqIn = (x.reqIn || []).filter(i => i !== y.id); x.reqOut = (x.reqOut || []).filter(i => i !== y.id); };
    add(u, t); add(t, u);
    await this.news(t, { k: 'friend', from: u.id });
    await this.save(u); await this.save(t);
    await this.pushTo(t.id, { title: `${view(u).name || '@' + u.handle} et toi êtes amis`, body: 'votre série commune commence aujourd’hui.', tag: 'bearing-friend-' + u.id });
  }
  // Après une synchro : les amis que tu viens de dépasser au classement de la semaine sont prévenus (une fois par jour et par ami).
  async overtake(u, before) {
    const now = weekXp(u), day = localDay(u.tz);
    if (now <= before) return;
    for (const id of u.friends || []) {
      const t = await this.user(id); if (!t) continue;
      const theirs = weekXp(t, day);
      if (!(before <= theirs && now > theirs)) continue;
      t.passed = Object.fromEntries(Object.entries(t.passed || {}).filter(([, d]) => d === day));
      if (t.passed[u.id]) continue;
      t.passed[u.id] = day;
      await this.news(t, { k: 'pass', from: u.id });
      await this.save(t);
      await this.pushTo(t.id, { title: `${view(u).name || '@' + u.handle} t’a dépassé`, body: `${now} xp cette semaine, contre ${theirs} pour toi. tu reprends ta place ?`, tag: 'bearing-pass-' + u.id });
    }
  }
  // Ménage : relais de connexion et nombres déjà utilisés, au-delà d'une heure.
  async sweep() {
    for (const pre of ['n:', 'un:', 'ls:']) {
      const all = await this.st.list({ prefix: pre, limit: 500 });
      for (const [k, v] of all) if (!v || Date.now() - (v.at || 0) > 3600e3) await this.st.delete(k);
    }
  }
  // Le soir (20 h, heure de l'abonné) : une série entre amis va s'éteindre si tu ne coches rien.
  async eveningWarn(uid, localHour) {
    if (localHour !== 20) return null;
    const u = await this.user(uid); if (!u) return null;
    const day = localDay(u.tz);
    if ((u.pub?.days || []).includes(day) || u.warned === day) return null;
    let best = null;
    for (const id of u.friends || []) {
      const t = await this.user(id); if (!t) continue;
      const fs = friendStreak(u, t, day);
      if (fs.n >= 2 && (!best || fs.n > best.n)) best = { n: fs.n, who: view(t).name || '@' + t.handle };
    }
    if (!best) return null;
    u.warned = day; await this.save(u);
    return { title: `ta série avec ${best.who} s’éteint à minuit`, body: `${best.n} jours ensemble. une tâche suffit pour la garder.`, tag: 'bearing-fs' };
  }
}
