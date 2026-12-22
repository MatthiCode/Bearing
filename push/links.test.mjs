// Connexions Google Agenda et Notion, avec de faux serveurs Google et Notion. Lancer : cd push && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self = globalThis;                                // comme dans un Worker Cloudflare
const { Hub } = await import('./worker.js');
const C = globalThis.BearingCal;
const TZ = 'Europe/Paris', day = n => C.addDays(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()), n);
const T = o => ({ id: 'a', title: 'courir', freq: 'once', date: day(0), days: [], time: '', done: {}, skip: {}, subs: [], subDone: {}, until: '', link: '', cat: '', ...o });

function world() {
  const m = new Map(), st = {
    get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k),
    list: async ({ prefix, limit } = {}) => new Map([...m].filter(([k]) => k.startsWith(prefix)).sort().slice(0, limit || 1e9)),
  };
  const w = { m, st, ev: new Map(), rows: new Map(), log: [], tok: 'g1', cals: 0, deny: false, busy: 0, delay: null };
  const res = (j, s = 200) => new Response(s === 204 ? null : JSON.stringify(j), { status: s });
  const fetcher = async (url, o = {}) => {
    const u = new URL(url), p = u.pathname, me = o.method || 'GET', b = typeof o.body === 'string' ? JSON.parse(o.body) : o.body;
    w.log.push(me + ' ' + u.host + p);
    if (w.delay) await w.delay();
    if (p.endsWith('/revoke')) return res({});
    if (u.host === 'oauth2.googleapis.com') {
      if (w.deny) return res({ error: 'invalid_grant' }, 400);
      return res({ access_token: w.tok, expires_in: 3600, scope: 'https://www.googleapis.com/auth/calendar.app.created', ...(b.get('grant_type') === 'authorization_code' ? { refresh_token: 'r' } : {}) });
    }
    if (p === '/v1/oauth/token') return res({ access_token: 'n1', refresh_token: 'nr' });
    if (w.busy > 0) { w.busy--; return res({}, 429); }
    if (u.host === 'www.googleapis.com') {
      if (o.headers.Authorization !== 'Bearer ' + w.tok) return res({}, 401);
      if (p.endsWith('/calendars')) return res({ id: 'cal' + ++w.cals });
      const id = p.split('/events/')[1];
      if (!p.includes('/events')) return res({ id: 'cal1' }, w.cals ? 200 : 404);
      if (me === 'POST') { if (w.ev.has(b.id)) return res({}, 409); w.ev.set(b.id, b); return res(b); }
      if (!w.ev.has(id)) return res({}, 404);
      if (me === 'DELETE') { w.ev.delete(id); return res(null, 204); }
      w.ev.set(id, b); return res(b);
    }
    if (p === '/v1/search') return res({ results: [{ id: 'page1', parent: { type: 'workspace' } }] });
    if (p === '/v1/databases') { w.db = b; return res({ id: 'db1', url: 'https://www.notion.so/db1', data_sources: [{ id: 'ds1' }] }); }
    if (p === '/v1/pages') { const id = 'row' + (w.rows.size + 1); w.rows.set(id, b.properties); return res({ id }); }
    const id = p.split('/').pop(); if (b.in_trash) w.rows.delete(id); else w.rows.set(id, b.properties); return res({ id });
  };
  const env = { GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gs', NOTION_CLIENT_ID: 'nid', NOTION_CLIENT_SECRET: 'ns', APP_URL: 'https://app.test/Bearing/', fetcher };
  w.hub = new Hub({ storage: st }, env); w.env = env;
  w.req = async (path, body, ip = '1.1.1.1') => {
    const r = await w.hub.fetch(new Request('https://srv.test' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + w.session, 'CF-Connecting-IP': ip }, body: body && JSON.stringify(body) }));
    return { s: r.status, to: r.headers.get('Location'), j: await r.json().catch(() => null) };
  };
  w.idle = async () => { for (let i = 0; i < 500; i++) { await new Promise(r => setTimeout(r, 2)); if (!w.hub.links.busy.size) return; } throw new Error('envoi sans fin'); };
  w.sync = async tasks => { const r = await w.req('/sync', { data: JSON.stringify({ tasks }), force: true }); await w.idle(); return r; };
  w.connect = async (k, ip) => { const { j } = await w.req('/link/start', { k }); const r = await w.req('/link/cb?code=c&state=' + new URL(j.url).searchParams.get('state'), null, ip); await w.idle(); return r.to; };
  w.init = async () => { const u = { id: 'u1', g: 'g', handle: 'x', pub: {}, tz: TZ, inv: 'i' }; await st.put('u:u1', u); w.session = await w.hub.social.newSession(u); return w; };
  return w.init();
}
const evs = w => [...w.ev.values()], names = w => evs(w).map(e => e.summary).sort();

test('google : connexion, ajout, modification, cochée, suppression', async () => {
  const w = await world();
  await w.sync([T(), T({ id: 'b', title: 'rdv', time: '23:45' }), T({ id: 'c', title: 'vieille', date: day(-30) })]);
  assert.equal(w.log.length, 0);                             // rien n'est envoyé sans connexion
  assert.equal(await w.connect('gcal'), 'https://app.test/Bearing/?lien=gcal');
  assert.deepEqual(names(w), ['courir', 'rdv']);
  const rdv = evs(w).find(e => e.summary === 'rdv');
  assert.deepEqual(rdv.start, { dateTime: day(0) + 'T23:45:00', timeZone: TZ }); assert.equal(rdv.end.dateTime, day(1) + 'T00:15:00');
  const n = w.log.length;
  await w.sync([T(), T({ id: 'b', title: 'rdv', time: '23:45' })]);
  assert.equal(w.log.length, n);                             // rien n'a changé : aucun appel
  await w.sync([T({ done: { [day(0)]: 1 } }), T({ id: 'b', title: 'rdv dentiste' })]);
  assert.deepEqual(names(w), ['rdv dentiste', '✓ courir']);
  await w.sync([T({ id: 'b', title: 'rdv dentiste' })]);
  assert.deepEqual(names(w), ['rdv dentiste']);
  assert.ok(evs(w).every(e => /^[a-v0-9]{5,1024}$/.test(e.id || 'aaaaa')));
});
test('notion : tableau, ligne, case, suppression', async () => {
  const w = await world();
  await w.sync([T({ cat: 'sante', time: '08:00', link: 'https://a.fr/' })]);
  assert.match(await w.connect('notion'), /lien=notion$/);
  assert.equal(w.db.parent.page_id, 'page1');
  let r = [...w.rows.values()][0];
  assert.equal(r['Catégorie'].select.name, 'santé'); assert.deepEqual(r.Date.date, { start: day(0) + 'T08:00:00', time_zone: TZ });
  assert.deepEqual(Object.keys(r).sort(), Object.keys(C.notionColumns).sort());
  await w.sync([T({ done: { [day(0)]: 1 } })]);
  r = [...w.rows.values()][0]; assert.equal(w.rows.size, 1); assert.equal(r.Fait.checkbox, true);
  await w.sync([]); assert.equal(w.rows.size, 0);
});
test('beaucoup de tâches : par lots, sans doublon, la suite au passage suivant', async () => {
  const w = await world(); await w.connect('gcal');
  await w.sync(Array.from({ length: 40 }, (_, i) => T({ id: 't' + i, title: 't' + i })));
  assert.equal(w.ev.size, 15);
  assert.equal((await w.req('/link')).j.gcal.wait, true); await w.idle();
  for (let i = 0; i < 4; i++) await w.hub.links.tick();
  assert.equal(w.ev.size, 40); assert.equal((await w.req('/link')).j.gcal.wait, false);
});
test('surcharge puis jeton périmé : on réessaie et on renouvelle', async () => {
  const w = await world(); await w.connect('gcal');
  w.busy = 1; await w.sync([T()]); assert.equal(w.ev.size, 0);
  w.tok = 'g2'; await w.hub.links.tick(); assert.equal(w.ev.size, 1);
});
test('autorisation retirée : erreur affichée, plus aucun appel', async () => {
  const w = await world(); await w.connect('gcal');
  w.tok = 'g2'; w.deny = true; await w.sync([T()]);
  assert.equal((await w.req('/link')).j.gcal.err, 'auth');
  const n = w.log.length; await w.sync([T({ title: 'x' })]); assert.equal(w.log.length, n);
  w.deny = false; await w.connect('gcal'); assert.deepEqual(names(w), ['x']); assert.equal(w.cals, 1);   // même agenda repris
});
test('retour depuis un autre réseau, ou rejoué : refusé', async () => {
  const w = await world();
  assert.match(await w.connect('gcal', '9.9.9.9'), /lien=non$/);
  assert.match((await w.req('/link/cb?code=c&state=faux')).to, /lien=non$/);
  assert.equal((await w.req('/link')).j.gcal.on, false); assert.equal(w.log.length, 0);
});
test('déconnexion pendant un envoi : la connexion ne revient pas', async () => {
  const w = await world(); await w.connect('gcal');
  let go; w.delay = () => new Promise(r => { go = r; });
  const p = w.req('/sync', { data: JSON.stringify({ tasks: [T(), T({ id: 'b' })] }), force: true }); await p;
  while (!go) await new Promise(r => setTimeout(r, 2));
  w.delay = null; await w.req('/link/off', { k: 'gcal' }); go(); await w.idle();
  const L = w.m.get('lk:u1').gcal; assert.equal(L.on, false); assert.equal(L.tok, undefined); assert.equal(w.ev.size, 1);
});
test('suppression du compte : jetons effacés et révoqués', async () => {
  const w = await world(); await w.connect('gcal'); await w.connect('notion');
  await w.req('/account/delete', {});
  assert.ok(!w.m.has('lk:u1') && !w.m.has('lq:u1')); assert.equal(w.log.filter(x => x.endsWith('/revoke')).length, 2);
});
test('sans identifiants : connexions masquées', async () => {
  const w = await world(); delete w.env.NOTION_CLIENT_SECRET;
  assert.equal((await w.req('/link')).j.notion.ok, false); assert.equal((await w.req('/link/start', { k: 'notion' })).s, 503);
});
test('répétitions', () => {
  const ev = o => C.event(T({ date: '2026-01-31', ...o }), TZ, '2026-02-01');
  assert.deepEqual(ev({ freq: 'monthly' }).recurrence, ['RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1']);
  assert.equal(ev({ freq: 'monthly' }).start.date, '2026-02-28');
  const wk = ev({ freq: 'weekly', days: [3, 1], time: '09:00', until: '2026-07-01', skip: { '2026-02-04': 1 } });
  assert.equal(wk.start.dateTime, '2026-02-02T09:00:00');
  assert.deepEqual(wk.recurrence, ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20260701T215900Z', 'EXDATE;TZID=Europe/Paris:20260204T090000']);
  assert.equal(ev({ freq: 'daily', until: '2026-01-31' }), null);
  assert.equal(C.notionRow(T({ freq: 'daily', date: '2026-01-01', done: { '2026-02-01': 1 } }), TZ, '2026-02-01').Date.date.start, '2026-02-02');
});
