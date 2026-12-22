/* Bearing — connexions : les tâches d'un compte recopiées dans Google Agenda et dans Notion (sens unique, Bearing → eux).
     lk:<id>  les connexions d'un utilisateur : { gcal, notion } (jetons, agenda ou tableau créé, tâches déjà envoyées)
     lq:<id>  il reste des changements à envoyer        ls:<empreinte>  connexion en cours, le temps de revenir (10 min)
   Google : agenda « Bearing » à part. L'autorisation demandée ne donne accès qu'aux agendas créés par l'app, jamais aux autres.
   Notion : tableau « Bearing », dans la page choisie à la connexion (sinon à la racine de l'espace).
   Chaque envoi ne porte que sur les tâches modifiées (empreinte), par petits lots : le reste part au passage suivant. */
import '../cal.js';
import { localDay } from './social.js';

const C = globalThis.BearingCal;
const te = new TextEncoder();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const rand = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const obj = v => v && typeof v === 'object' ? v : {};
const dates = o => Object.fromEntries(Object.keys(obj(o)).filter(isDate).map(d => [d, 1]));
const KINDS = ['gcal', 'notion'];
const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';
const GAPI = 'https://www.googleapis.com/calendar/v3/', NAPI = 'https://api.notion.com/v1/', NOTION_VERSION = '2025-09-03';
const STATE_MS = 10 * 60e3, OLD_DAYS = 7;                  // une tâche unique passée depuis plus de 7 jours n'est pas envoyée
const BATCH = 15, TICK_BATCH = 20;                         // envois par passage (l'offre gratuite de Cloudflare limite les requêtes sortantes)

class Fail extends Error { constructor(kind, msg) { super(msg || kind); this.kind = kind; } }   // 'auth' et 'gone' : à reconnecter ; 'later' : on réessaie

// La sauvegarde vient de l'app de l'utilisateur : on n'en reprend que ce qui sert, vérifié.
function cleanTasks(data) {
  let l; try { l = JSON.parse(data).tasks; } catch { return null; }
  if (!Array.isArray(l)) return null;
  return l.filter(t => t && str(t.id, 32) && str(t.title, 120) && isDate(t.date)).map(t => ({
    id: str(t.id, 32), title: str(t.title, 120), date: t.date, freq: ['daily', 'weekly', 'monthly'].includes(t.freq) ? t.freq : 'once',
    days: (Array.isArray(t.days) ? t.days : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6), time: /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time) ? t.time : '',
    until: isDate(t.until) ? t.until : '', cat: str(t.cat, 20), link: /^https?:\/\//.test(t.link) ? str(t.link, 600) : '',
    done: dates(t.done), skip: dates(t.skip), subDone: obj(t.subDone),
    subs: (Array.isArray(t.subs) ? t.subs : []).slice(0, 50).filter(s => s && typeof s.title === 'string').map(s => ({ id: s.id, title: str(s.title, 100) })),
  })).filter(t => t.freq !== 'weekly' || t.days.length);
}

export class Links {
  constructor(st, env) { this.st = st; this.env = env; this.busy = new Set(); this.again = new Set(); }
  fetch(...a) { return (this.env.fetcher || fetch)(...a); }
  creds(k) {
    const e = this.env, id = k === 'gcal' ? String(e.GOOGLE_CLIENT_ID || '').split(',')[0].trim() : e.NOTION_CLIENT_ID, secret = k === 'gcal' ? e.GOOGLE_CLIENT_SECRET : e.NOTION_CLIENT_SECRET;
    return id && secret ? { id, secret } : null;
  }
  async all(uid) { return (await this.st.get('lk:' + uid)) || {}; }
  // Enregistre une connexion, sauf si elle a été coupée ou refaite pendant l'envoi (gen : une valeur par connexion).
  async save(uid, k, c) {
    const L = await this.all(uid);
    if (!L[k] || L[k].gen !== c.gen) return false;
    L[k] = c; await this.st.put('lk:' + uid, L); return true;
  }
  async status(u) {
    const L = await this.all(u.id), wait = !!(await this.st.get('lq:' + u.id)), out = {};
    for (const k of KINDS) {
      const c = L[k] || {};
      out[k] = { ok: !!this.creds(k), on: !!c.on, err: c.on ? c.err || '' : '', n: c.on ? Object.keys(c.map || {}).length : 0, wait: !!c.on && !c.err && wait, url: c.on ? c.url || '' : '' };
    }
    if (wait) this.kick(u.id);
    return out;
  }

  // ---- Connexion
  async start(u, k, origin, net) {
    const cr = KINDS.includes(k) && this.creds(k);
    if (!cr) return null;
    const state = rand(), back = origin + '/link/cb';
    await this.st.put('ls:' + await sha(state), { uid: u.id, k, net, back, at: Date.now() });
    if (k === 'notion') return 'https://api.notion.com/v1/oauth/authorize?' + new URLSearchParams({ client_id: cr.id, response_type: 'code', owner: 'user', redirect_uri: back, state });
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: cr.id, response_type: 'code', redirect_uri: back, scope: SCOPE, access_type: 'offline', prompt: 'consent', login_hint: u.g || '', state });
  }
  // Retour de Google ou de Notion. Même garde-fou que la connexion au compte : seulement depuis le réseau qui a fait la
  // demande, sinon un lien envoyé à quelqu'un d'autre brancherait son agenda sur le compte de l'envoyeur.
  async callback(url, net) {
    const key = 'ls:' + await sha(url.searchParams.get('state') || ''), s = await this.st.get(key), code = url.searchParams.get('code');
    if (!s) return 'non';
    await this.st.delete(key);
    if (!code || s.net !== net || Date.now() - s.at > STATE_MS) return 'non';
    const u = await this.st.get('u:' + s.uid);
    if (!u) return 'non';
    try {
      const t = await this.token(s.k, { grant_type: 'authorization_code', code, redirect_uri: s.back });
      if (s.k === 'gcal' && (!t.refresh_token || !String(t.scope || '').split(' ').includes(SCOPE))) return 'non';
      const old = (await this.all(s.uid))[s.k] || {};
      const c = { ...old, on: true, err: '', gen: rand(), tok: t.access_token, rt: t.refresh_token || '', exp: Date.now() + (t.expires_in || 0) * 1000 };
      const L = await this.all(s.uid); L[s.k] = c; await this.st.put('lk:' + s.uid, L);   // enregistré d'abord : un jeton renouvelé pendant la suite est gardé
      try { await (s.k === 'gcal' ? this.openCal(s.uid, c, u) : this.openDb(s.uid, c)); }
      catch (e) { c.on = false; c.tok = c.rt = ''; await this.save(s.uid, s.k, c); throw e; }
      await this.save(s.uid, s.k, c);
      await this.mark(s.uid); this.kick(s.uid);
      return s.k;
    } catch (e) { console.log('link', s.k, e && e.message); return 'non'; }
  }
  // Agenda (ou tableau) créé par l'app : repris s'il existe encore, pour ne pas faire de doublon en se reconnectant.
  async openCal(uid, c, u) {
    if (c.cal && (await this.call(uid, 'gcal', c, 'GET', 'calendars/' + encodeURIComponent(c.cal))).s === 200) return;
    const r = await this.call(uid, 'gcal', c, 'POST', 'calendars', { summary: 'Bearing', description: 'tes tâches bearing', timeZone: u.tz });
    if (r.s !== 200) throw new Error('calendars ' + r.s + ' ' + r.why);
    c.cal = r.j.id; c.map = {}; c.url = 'https://calendar.google.com/calendar/r';
  }
  async openDb(uid, c) {
    if (c.db) { const r = await this.call(uid, 'notion', c, 'GET', 'databases/' + c.db); if (r.s === 200 && !r.j.in_trash) return; }
    const f = await this.call(uid, 'notion', c, 'POST', 'search', { filter: { property: 'object', value: 'page' }, page_size: 20 });
    const pages = (f.j.results || []).filter(p => !p.in_trash && ['page_id', 'workspace'].includes((p.parent || {}).type));
    const page = pages.find(p => p.parent.type === 'workspace') || pages[0];
    const r = await this.call(uid, 'notion', c, 'POST', 'databases', {
      parent: page ? { type: 'page_id', page_id: page.id } : { type: 'workspace', workspace: true },
      title: [{ type: 'text', text: { content: 'Bearing' } }], initial_data_source: { properties: C.notionColumns },
    });
    const ds = r.j.data_sources && r.j.data_sources[0];
    if (r.s !== 200 || !ds) throw new Error('databases ' + r.s + ' ' + r.why);
    c.db = r.j.id; c.ds = ds.id; c.map = {}; c.url = /^https:\/\//.test(r.j.url) ? r.j.url : '';
  }
  // Coupe une connexion : jetons révoqués et effacés. L'agenda et le tableau restent à l'utilisateur.
  async off(uid, k) {
    const L = await this.all(uid), c = L[k];
    if (!c) return;
    const { tok, rt } = c;
    L[k] = { cal: c.cal, db: c.db, ds: c.ds, url: c.url, map: c.map || {}, on: false, gen: rand() };
    await this.st.put('lk:' + uid, L);
    await this.revoke(k, tok, rt);
  }
  async drop(uid) {                                          // compte supprimé
    const L = await this.all(uid);
    await this.st.delete('lk:' + uid); await this.st.delete('lq:' + uid);
    for (const k of KINDS) if (L[k]) await this.revoke(k, L[k].tok, L[k].rt);
  }
  async revoke(k, tok, rt) {
    const cr = this.creds(k);
    if (!cr || !(tok || rt)) return;
    try {
      if (k === 'gcal') await this.fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: rt || tok }) });
      else await this.fetch(NAPI + 'oauth/revoke', { method: 'POST', headers: this.basic(cr), body: JSON.stringify({ token: tok }) });
    } catch {}
  }

  // ---- Appels
  basic(cr) { return { Authorization: 'Basic ' + btoa(cr.id + ':' + cr.secret), 'Content-Type': 'application/json', 'Notion-Version': NOTION_VERSION }; }
  async token(k, body) {
    const cr = this.creds(k);
    if (!cr) throw new Fail('later', 'non configuré');
    const r = k === 'gcal'
      ? await this.fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ ...body, client_id: cr.id, client_secret: cr.secret }) })
      : await this.fetch(NAPI + 'oauth/token', { method: 'POST', headers: this.basic(cr), body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Fail(j.error === 'invalid_grant' ? 'auth' : 'later', 'jeton ' + r.status + ' ' + str(j.error, 60));
    return j;
  }
  async refresh(uid, k, c) {
    if (!c.rt) throw new Fail('auth');
    const t = await this.token(k, { grant_type: 'refresh_token', refresh_token: c.rt });
    c.tok = t.access_token; c.rt = t.refresh_token || c.rt; c.exp = Date.now() + (t.expires_in || 0) * 1000;
    if (!await this.save(uid, k, c)) throw new Fail('stop');
  }
  async call(uid, k, c, method, path, body) {
    if (k === 'gcal' && c.exp < Date.now() + 60e3) await this.refresh(uid, k, c);
    for (let n = 0; ; n++) {
      const r = await this.fetch((k === 'gcal' ? GAPI : NAPI) + path, {
        method, headers: { Authorization: 'Bearer ' + c.tok, 'Content-Type': 'application/json', ...(k === 'notion' ? { 'Notion-Version': NOTION_VERSION } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const j = await r.json().catch(() => ({})), why = str(k === 'gcal' ? ((((j.error || {}).errors || [])[0]) || {}).reason : j.code, 80);
      if (r.status === 401) { if (n) throw new Fail('auth'); await this.refresh(uid, k, c); continue; }
      if (r.status === 429 || r.status >= 500 || (r.status === 409 && k === 'notion') || (r.status === 403 && /limit|quota/i.test(why))) throw new Fail('later', k + ' ' + r.status);
      if (r.status === 403) throw new Fail('auth', k + ' 403 ' + why);
      return { s: r.status, j, why };
    }
  }

  // ---- Envoi
  async mark(uid) {                                          // la sauvegarde vient de changer
    const L = await this.all(uid);
    if (KINDS.some(k => L[k] && L[k].on && !L[k].err)) await this.st.put('lq:' + uid, { id: rand() });
  }
  // Lance l'envoi sans faire attendre l'app ; un seul à la fois par utilisateur.
  kick(uid, max = BATCH) {
    if (this.busy.has(uid)) { this.again.add(uid); return Promise.resolve(); }
    this.busy.add(uid);
    return this.run(uid, max).catch(e => console.log('links', e && e.message)).finally(() => {
      this.busy.delete(uid);
      if (this.again.delete(uid)) return this.kick(uid, max);
    });
  }
  async tick() {                                             // toutes les 5 minutes : ce qui n'est pas encore parti
    for (const [key] of await this.st.list({ prefix: 'lq:', limit: 5 })) await this.kick(key.slice(3), Math.floor(TICK_BATCH / 5));
  }
  async run(uid, max) {
    const mark = await this.st.get('lq:' + uid), u = await this.st.get('u:' + uid), bk = await this.st.get('b:' + uid);
    if (!mark) return;
    const tasks = bk && cleanTasks(bk.data);
    let left = false;
    if (u && tasks) for (const k of KINDS) {
      const c = (await this.all(uid))[k];
      if (!c || !c.on || c.err) continue;
      try { if (await this.push(uid, k, c, tasks, u.tz || 'Europe/Paris', max)) left = true; }
      catch (e) {
        if (e.kind === 'auth' || e.kind === 'gone') { c.err = e.kind; await this.save(uid, k, c); }
        else if (e.kind !== 'stop') left = true;
        console.log('links', k, e && e.message);
      }
    }
    const now = await this.st.get('lq:' + uid);
    if (!now || now.id !== mark.id) return;                  // une sauvegarde plus récente est arrivée : elle repassera
    await this.st.delete('lq:' + uid);
    if (left) await this.st.put('lq:' + uid, { id: rand() });
  }
  // Envoie au plus max changements ; renvoie true s'il en reste.
  async push(uid, k, c, tasks, tz, max) {
    const today = localDay(tz), map = c.map = c.map || {}, seen = new Set();
    for (const t of tasks) {
      const m = map[t.id];
      seen.add(t.id);
      if (!m && ((t.freq === 'once' && t.date < C.addDays(today, -OLD_DAYS)) || (t.until && t.until < today))) continue;
      const from = (m && m.from) || today;                   // une répétition démarre au jour du premier envoi, pas dans le passé
      const body = k === 'gcal' ? C.event(t, tz, from) : C.notionRow(t, tz, today);
      if (!body) continue;
      const h = (await sha(JSON.stringify(body))).slice(0, 16);
      if (m && m.h === h) continue;
      if (max-- <= 0) return true;
      map[t.id] = { ...(m || {}), h, from, ...(k === 'gcal' ? await this.putEvent(uid, c, t.id, body, m) : await this.putRow(uid, c, body, m)) };
      if (!await this.save(uid, k, c)) throw new Fail('stop');
    }
    for (const id of Object.keys(map)) {                     // supprimées dans Bearing
      if (seen.has(id)) continue;
      if (max-- <= 0) return true;
      if (k === 'gcal') await this.call(uid, k, c, 'DELETE', this.evPath(c, await this.evId(uid, id)));
      else if (map[id].id) await this.call(uid, k, c, 'PATCH', 'pages/' + map[id].id, { in_trash: true });
      delete map[id];
      if (!await this.save(uid, k, c)) throw new Fail('stop');
    }
    return false;
  }
  evPath(c, id = '') { return `calendars/${encodeURIComponent(c.cal)}/events${id && '/' + id}`; }
  async evId(uid, tid) { return 'b' + (await sha(uid + '|' + tid)).slice(0, 40); }   // toujours le même : un envoi répété ne crée pas de doublon
  async putEvent(uid, c, tid, ev, m) {
    const id = await this.evId(uid, tid), put = () => this.call(uid, 'gcal', c, 'PUT', this.evPath(c, id), ev), add = () => this.call(uid, 'gcal', c, 'POST', this.evPath(c), { ...ev, id });
    let r = m ? await put() : await add();
    if (m && r.s === 404) r = await add(); else if (!m && r.s === 409) r = await put();
    if (r.s === 404) throw new Fail('gone');                 // l'agenda a été supprimé
    if (r.s !== 200) console.log('gcal', r.s, r.why);        // tâche refusée : on n'insiste pas tant qu'elle ne change pas
    return {};
  }
  async putRow(uid, c, properties, m) {
    if (m && m.id) { await this.call(uid, 'notion', c, 'PATCH', 'pages/' + m.id, { properties }); return {}; }   // ligne jetée dans Notion : on ne la remet pas
    const r = await this.call(uid, 'notion', c, 'POST', 'pages', { parent: { type: 'data_source_id', data_source_id: c.ds }, properties });
    if (r.s === 404) throw new Fail('gone');
    if (r.s !== 200) console.log('notion', r.s, r.why);
    return r.s === 200 ? { id: r.j.id } : {};
  }
}
