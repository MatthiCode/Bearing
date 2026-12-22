// Fusion de deux sauvegardes (deux appareils). Lancer : cd push && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
await import('../merge.js');
const { merge } = globalThis.BearingMerge, D = '2026-12-22';
const T = (id, o) => ({ id, title: id, freq: 'once', date: D, days: [], time: '', until: '', post: null, cat: '', done: {}, skip: {}, prog: {}, count: {}, subs: [], subDone: {}, ...o });
const St = o => ({ profile: { name: 'x' }, settings: { sound: true, calm: false }, tasks: [], rewards: [], xp: 0, coins: 0, freezes: 0, log: {}, xpLog: {}, lbLog: {}, stats: { done: 0, subs: 0, cats: {} }, frozen: {}, goals: {}, chests: [], owned: [], shop: [], since: D, lastLogin: D, loginRun: 1, boost: { x: 1, until: 0 }, ...o });
const ids = s => s.tasks.map(t => t.id).sort().join('');
const copy = o => structuredClone(o);
const done = (s, id) => { const t = s.tasks.find(x => x.id === id); t.done[D] = 1; s.log[D] = (s.log[D] || 0) + 1; s.stats.done++; s.rewards.push({ key: id + '|m', amount: 20, date: D, claimed: true, lbd: D }); s.xp += 20; s.xpLog[D] = (s.xpLog[D] || 0) + 20; s.lbLog[D] = (s.lbLog[D] || 0) + 20; };

test('ajouts des deux côtés gardés, suppression respectée', () => {
  const b = St({ tasks: [T('a'), T('b'), T('c')] }), m = copy(b), t = copy(b);
  m.tasks = [b.tasks[0], b.tasks[1], T('m')]; t.tasks.push(T('t')); t.tasks.shift();
  assert.equal(ids(merge(b, m, t)), 'bmt');
});
test('supprimée ici, modifiée là-bas : gardée', () => {
  const b = St({ tasks: [T('a')] }), m = St(), t = St({ tasks: [T('a', { title: 'neuf' })] });
  assert.equal(merge(b, m, t).tasks[0].title, 'neuf'); assert.equal(merge(b, t, m).tasks[0].title, 'neuf');
});
test('même tâche modifiée des deux côtés : les deux changements', () => {
  const b = St({ tasks: [T('a', { subs: [{ id: '1', title: 'x' }] })] }), m = copy(b), t = copy(b);
  m.tasks[0].title = 'titre'; m.tasks[0].subs.push({ id: '2', title: 'y' }); t.tasks[0].time = '09:00'; t.tasks[0].date = '2026-12-25'; t.tasks[0].subDone = { [D]: ['1'] };
  const a = merge(b, m, t).tasks[0];
  assert.deepEqual([a.title, a.time, a.date, a.subs.length, a.subDone[D]], ['titre', '09:00', '2026-12-25', 2, ['1']]);
});
test('xp : additionnée si différente, comptée une fois si identique', () => {
  const b = St({ tasks: [T('a'), T('b')], xp: 100 }), m = copy(b), t = copy(b);
  done(m, 'a'); done(t, 'b');
  let o = merge(b, m, t); assert.deepEqual([o.xp, o.log[D], o.stats.done, o.lbLog[D]], [140, 2, 2, 40]);
  done(t, 'a'); o = merge(b, m, t); assert.deepEqual([o.xp, o.log[D], o.stats.done, o.lbLog[D], o.rewards.length], [140, 2, 2, 40, 2]);
});
test('tâche décochée d’un côté : reste décochée', () => {
  const b = St({ tasks: [T('a')] }); done(b, 'a'); const t = copy(b), m = St({ tasks: [T('a')] }); t.tasks.push(T('z'));
  const o = merge(b, m, t); assert.deepEqual([o.xp, o.tasks[0].done, o.log, ids(o)], [0, {}, {}, 'az']);
});
test('pièces : dépenses et gains s’ajoutent, connexion du jour une seule fois', () => {
  const b = St({ coins: 100, lastLogin: '2026-12-21', loginRun: 1, chests: ['commun'] }), m = copy(b), t = copy(b);
  Object.assign(m, { coins: 112 - 60, lastLogin: D, loginRun: 2, chests: [] }); Object.assign(t, { coins: 112, lastLogin: D, loginRun: 2, chests: ['commun', 'rare'] });
  const o = merge(b, m, t, { dayCoins: n => 8 + 2 * n }); assert.deepEqual([o.coins, o.chests, o.loginRun], [52, ['rare'], 2]);
});
test('réglages et profil : champ par champ', () => {
  const b = St(), m = copy(b), t = copy(b); m.settings.calm = true; t.settings.sound = false; t.profile.name = 'y';
  const o = merge(b, m, t); assert.deepEqual([o.settings, o.profile.name], [{ sound: false, calm: true }, 'y']);
});
test('sans base : rien n’est supprimé, compteurs jamais doublés', () => {
  const m = St({ tasks: [T('a', { done: { [D]: 1 } })], xp: 50, log: { [D]: 1 } }), t = St({ tasks: [T('a'), T('b')], xp: 80, log: { [D]: 2 } });
  const o = merge(null, m, t); assert.deepEqual([ids(o), o.xp, o.log[D], o.tasks[0].done], ['ab', 80, 2, { [D]: 1 }]);
});
test('un seul côté a changé : on obtient ce côté', () => {
  const b = St({ tasks: [T('a')], xp: 5 }), t = copy(b); t.tasks.push(T('b')); done(t, 'a');
  for (const o of [merge(b, copy(b), t), merge(b, t, copy(b))]) for (const k of Object.keys(t)) assert.deepEqual(o[k], t[k], k);
});
test('note écrite d’un côté, titre changé de l’autre : les deux gardés', () => {
  const b = St({ tasks: [T('a', { note: '' })] }), m = copy(b), t = copy(b); m.tasks[0].note = 'ligne 1\nligne 2'; t.tasks[0].title = 'neuf';
  const a = merge(b, m, t).tasks[0]; assert.deepEqual([a.note, a.title], ['ligne 1\nligne 2', 'neuf']);
});
test('garde-robe : achats des deux côtés gardés, tenue emplacement par emplacement', () => {
  const b = St({ closet: ['fleur'], outfit: { hat: 'fleur', neck: '', bg: '' } }), m = copy(b), t = copy(b);
  m.closet.push('rouge'); m.outfit.neck = 'rouge'; t.closet.push('plage'); t.outfit.bg = 'plage';
  const o = merge(b, m, t); assert.deepEqual([o.closet.sort(), o.outfit], [['fleur', 'plage', 'rouge'], { hat: 'fleur', neck: 'rouge', bg: 'plage' }]);
});
