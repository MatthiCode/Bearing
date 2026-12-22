// Tableau de bord privé : accès et contenu. Lancer : cd push && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self = globalThis;
const { Hub } = await import('./worker.js');
const { localDay } = await import('./social.js');
const KEY = 'une clé très secrète 42', ago = n => localDay('Europe/Paris', new Date(Date.now() - n * 864e5));

function world(env = { ADMIN_KEY: KEY }) {
  const m = new Map(), st = {
    get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k),
    list: async ({ prefix, limit, startAfter } = {}) => new Map([...m].filter(([k]) => k.startsWith(prefix) && (!startAfter || k > startAfter)).sort().slice(0, limit || 1e9)),
  };
  const hub = new Hub({ storage: st }, env);
  const ask = async (key, ip = '1.1.1.1') => { const r = await hub.fetch(new Request('https://srv.test/admin/stats', { headers: { 'CF-Connecting-IP': ip, ...(key ? { Authorization: 'Admin ' + encodeURIComponent(key) } : {}) } })); return { s: r.status, cache: r.headers.get('Cache-Control'), t: await r.text() }; };
  return { m, ask };
}
const user = (id, o = {}) => ({ id, g: 'google-' + id, handle: 'joueur' + id, inv: 'invitation', tz: 'Europe/Paris', created: Date.now() - 9 * 864e5, friends: ['x', 'y'],
  pub: { name: 'Léa', bio: 'ma bio', avatar: 'data:photo', rank: 2, xp: 400, streak: 3, best: 8, days: [ago(200), ago(2), ago(1), ago(0)], xpDays: {}, cats: { [ago(0)]: { sante: 3 } } }, ...o });

test('fermé sans la bonne clé, et si aucune clé n’est définie', async () => {
  const w = world(); w.m.set('u:1', user('1'));
  for (const k of ['', 'mauvaise', 'une clé très secrète 43']) assert.equal((await w.ask(k)).s, 401);
  for (const env of [{}, { ADMIN_KEY: '' }, { ADMIN_KEY: 'courte' }]) for (const k of ['', 'undefined', 'courte', KEY]) assert.equal((await world(env).ask(k)).s, 401);
});
test('essais limités par adresse', async () => {
  const w = world(); let s;
  for (let i = 0; i < 21; i++) s = (await w.ask('mauvaise clé, essai ' + i)).s;
  assert.equal(s, 429);
  assert.equal((await w.ask(KEY, '2.2.2.2')).s, 200);
});
test('une ligne par joueur, sans donnée privée', async () => {
  const w = world();
  for (let i = 100; i < 230; i++) w.m.set('u:' + i, user(String(i)));       // plusieurs pages
  w.m.set('u:300', user('300', { pub: undefined, handle: '', created: undefined, friends: undefined }));
  const r = await w.ask(KEY), j = JSON.parse(r.t);
  assert.equal(r.s, 200); assert.equal(r.cache, 'no-store'); assert.equal(j.players.length, 131);
  assert.deepEqual(j.players[0], { handle: 'joueur100', name: 'Léa', rank: 2, xp: 400, wk: 0, streak: 3, best: 8, friends: 2, created: 9, last: 0, days: [0, 1, 2] });
  assert.deepEqual(j.players.at(-1), { handle: '', name: '', rank: 0, xp: 0, wk: 0, streak: 0, best: 0, friends: 0, created: null, last: null, days: [] });
  for (const x of ['google-', 'ma bio', 'data:photo', 'sante', 'invitation']) assert.ok(!r.t.includes(x), x);
});
