// Gels de série offerts entre amis. Lancer : cd push && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self = globalThis;
const { Social } = await import('./social.js');

function world() {
  const m = new Map(), pushed = [], st = {
    get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k),
    list: async ({ prefix } = {}) => new Map([...m].filter(([k]) => k.startsWith(prefix))),
  };
  const s = new Social(st, {}, async (id, p) => pushed.push([id, p]), { drop: async () => {} });
  let me; s.session = async () => s.user(me);
  for (const id of ['a', 'b', 'c', 'd', 'x']) m.set('u:' + id, { id, handle: id, tz: 'Europe/Paris', friends: id === 'x' ? [] : ['a', 'b', 'c', 'd'].filter(i => i !== id), pub: { name: id, days: [] } });
  const ask = async (who, path, body) => { me = who; const url = new URL('https://srv.test' + path); return s.route(new Request(url, body ? { method: 'POST', body: JSON.stringify(body) } : {}), path, url); };
  return { m, pushed, ask };
}
test('offrir : l’ami est prévenu et le récupère une seule fois', async () => {
  const w = world();
  assert.equal((await w.ask('a', '/gift', { id: 'b' })).status, 200);
  assert.deepEqual(w.pushed.map(([id, p]) => [id, p.tag]), [['b', 'bearing-gift-a']]);
  assert.deepEqual((await w.ask('a', '/friends')).body.giftTo, ['b']);
  const F = (await w.ask('b', '/friends')).body;
  assert.equal(F.gifts.length, 1); assert.equal(F.gifts[0].who.id, 'a'); assert.equal(F.news[0].k, 'gift');
  assert.equal((await w.ask('c', '/gift/claim', { gid: F.gifts[0].id })).status, 404);      // pas le sien
  assert.equal((await w.ask('b', '/gift/claim', { gid: F.gifts[0].id })).status, 200);
  assert.equal((await w.ask('b', '/gift/claim', { gid: F.gifts[0].id })).status, 404);
});
test('refusé : pas ami, deux fois le même jour, trop de gels en attente', async () => {
  const w = world();
  assert.equal((await w.ask('x', '/gift', { id: 'b' })).status, 400);
  assert.equal((await w.ask('a', '/gift', { id: 'a' })).status, 400);
  await w.ask('a', '/gift', { id: 'b' });
  assert.equal((await w.ask('a', '/gift', { id: 'b' })).status, 429);
  await w.ask('c', '/gift', { id: 'b' });
  assert.equal((await w.ask('d', '/gift', { id: 'b' })).status, 409);
  assert.equal((await w.ask('d', '/gift', { id: 'c' })).status, 200);                        // un refus ne compte pas
});
test('compte supprimé : le gel reste, sans son auteur', async () => {
  const w = world();
  await w.ask('a', '/gift', { id: 'b' }); await w.ask('a', '/account/delete', {});
  const F = (await w.ask('b', '/friends')).body;
  assert.equal(F.gifts.length, 1); assert.equal(F.gifts[0].who, null);
});
