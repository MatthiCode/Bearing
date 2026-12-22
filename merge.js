/* Bearing — fusion de deux sauvegardes modifiées chacune de leur côté (deux appareils du même compte).
   base = la dernière version commune (null si on ne l'a pas), mine = cet appareil, theirs = le compte.
   Règles : un changement fait d'un seul côté est gardé ; des deux côtés, cet appareil l'emporte ; une tâche supprimée d'un
   côté mais modifiée de l'autre est gardée. Les compteurs (xp, pièces…) additionnent ce que chaque côté a gagné, sans compter
   deux fois la même chose. Sans base, rien n'est supprimé et les compteurs prennent le plus grand des deux.
   Les trois versions sont déjà passées par sanitize (app.js). Aucune dépendance au DOM. */
(function (root) {
  'use strict';
  const eq = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const pick = (b, m, t) => eq(m, t) || eq(t, b) ? m : eq(m, b) || m === undefined ? t : m;
  const keysOf = (...l) => [...new Set(l.flatMap(o => Object.keys(o || {})))];
  function map3(b, m, t, f = pick) {
    const out = {};
    for (const k of keysOf(m, t)) { const v = f((b || {})[k], (m || {})[k], (t || {})[k], k); if (v !== undefined) out[k] = v; }
    return out;
  }
  const num = (b, m = 0, t = 0) => b === null ? Math.max(m, t) : m + t - (b || 0);
  // Nombres d'un objet : ce que chaque côté a ajouté depuis la base (sans base : le plus grand).
  const sums = (b, m, t) => map3(b, m, t, (x, y, z) => Math.max(0, num(b ? x : null, y, z)) || undefined);
  // Liste d'objets à identifiant : ajouts des deux côtés, suppressions respectées sauf si l'autre côté a modifié l'objet.
  function list3(b, m, t, id, both = pick) {
    const by = l => new Map((l || []).map(x => [x[id], x])), B = by(b), M = by(m), T = by(t), out = [];
    for (const k of new Set([...M.keys(), ...T.keys()])) {
      const x = B.get(k), y = M.get(k), z = T.get(k);
      if (y && z) out.push(both(x, y, z));
      else if (!x || !eq(x, y || z)) out.push(y || z);
    }
    return out;
  }
  const set3 = (b, m, t) => list3(...[b, m, t].map(l => (l || []).map(v => ({ v }))), 'v').map(x => x.v);
  // Liste avec répétitions (coffres à ouvrir) : on compte chaque sorte.
  function bag3(b, m = [], t = []) {
    const n = (l, v) => l.filter(x => x === v).length;
    return [...new Set([...m, ...t])].flatMap(v => Array(Math.max(0, num(b ? n(b, v) : null, n(m, v), n(t, v)))).fill(v));
  }
  const WHEN = ['freq', 'time', 'date', 'days', 'until', 'post'];   // se décident ensemble
  function task3(b, m, t) {
    const o = map3(b, m, t), w = x => x && WHEN.map(k => x[k]), from = eq(pick(w(b), w(m), w(t)), w(m)) ? m : t;
    WHEN.forEach(k => { o[k] = from[k]; });
    ['done', 'skip', 'prog'].forEach(k => { o[k] = map3(b && b[k], m[k], t[k]); });
    o.count = map3(b && b.count, m.count, t.count, (x, y, z) => eq(y, x) || eq(z, x) ? pick(x, y, z) : Math.max(y || 0, z || 0));
    o.subs = list3(b && b.subs, m.subs, t.subs, 'id');
    o.subDone = map3(b && b.subDone, m.subDone, t.subDone, (x, y, z) => { const l = set3(x, y, z); return l.length ? l : undefined; });
    return o;
  }

  /** opts.dayCoins(n) : pièces du n-ième jour de connexion ; opts.goals : paliers de série [{ n, c }]. */
  function merge(base, mine, theirs, opts = {}) {
    const B = base || {}, m = mine, t = theirs, o = map3(B, m, t);
    const n3 = k => Math.max(0, num(base ? B[k] || 0 : null, m[k], t[k]));
    o.profile = map3(B.profile, m.profile, t.profile);
    o.settings = map3(B.settings, m.settings, t.settings);
    o.tasks = list3(B.tasks, m.tasks, t.tasks, 'id', task3);
    o.rewards = list3(B.rewards, m.rewards, t.rewards, 'key', (x, y, z) => y.claimed !== z.claimed ? (y.claimed ? y : z) : pick(x, y, z));
    ['frozen', 'achv', 'read', 'rubChest', 'twins', 'goals', 'dist'].forEach(k => { o[k] = map3(B[k], m[k], t[k]); });
    o.dist = map3(B.dist, m.dist, t.dist, (x, y, z) => (z || []).length > (y || []).length ? z : y);
    o.quiz = map3(B.quiz, m.quiz, t.quiz, (x, y = 0, z = 0) => Math.max(y, z));
    ['log', 'xpLog', 'lbLog'].forEach(k => { o[k] = sums(base && (B[k] || {}), m[k], t[k]); });
    const ms = m.stats || {}, ts = t.stats || {}, bs = B.stats || {};
    o.stats = map3(bs, ms, ts, (x, y, z) => typeof y === 'number' && typeof z === 'number' ? Math.max(0, num(base ? x || 0 : null, y, z)) : pick(x, y, z));
    o.stats.cats = sums(base && (bs.cats || {}), ms.cats, ts.cats);
    ['xp', 'coins', 'freezes', 'promoFz', 'rerolls'].forEach(k => { o[k] = n3(k); });
    o.chests = bag3(base && (B.chests || []), m.chests, t.chests);
    o.distOpen = bag3(base && (B.distOpen || []), m.distOpen, t.distOpen);
    o.owned = set3(B.owned, m.owned, t.owned);
    o.closet = [...new Set([...(m.closet || []), ...(t.closet || [])])];   // garde-robe : un achat n'est jamais perdu
    o.outfit = map3(B.outfit, m.outfit, t.outfit);
    o.shop = list3(B.shop, m.shop, t.shop, 'id');
    ['chestDay', 'questPop', 'recapSeen', 'lastLogin'].forEach(k => { o[k] = (m[k] || '') > (t[k] || '') ? m[k] : t[k]; });
    o.loginRun = m.lastLogin === t.lastLogin ? Math.max(m.loginRun, t.loginRun) : (m.lastLogin > t.lastLogin ? m : t).loginRun;
    o.since = m.since < t.since ? m.since : t.since;
    o.boost = (m.boost || {}).until >= ((t.boost || {}).until || 0) ? m.boost : t.boost;
    if (!base) return o;

    // Fait des deux côtés depuis la base : compté une seule fois.
    const less = (map, k, n) => { if (!map) return; const v = Math.max(0, (map[k] || 0) - n); if (v) map[k] = v; else delete map[k]; };
    const old = new Map((B.tasks || []).map(x => [x.id, x])), other = new Map(t.tasks.map(x => [x.id, x]));
    for (const a of m.tasks) {
      const c = other.get(a.id), was = old.get(a.id) || {};
      if (!c) continue;
      for (const d of Object.keys(a.done)) if (c.done[d] && !has(was.done, d)) {
        less(o.log, d, 1); o.stats.done = Math.max(0, o.stats.done - 1);
        if (a.cat && a.cat === c.cat) less(o.stats.cats, a.cat, 1);
      }
      for (const d of Object.keys(a.subDone)) for (const s of a.subDone[d]) if ((c.subDone[d] || []).includes(s) && !(((was.subDone || {})[d]) || []).includes(s)) {
        less(o.log, d, 1); o.stats.subs = Math.max(0, o.stats.subs - 1);
      }
    }
    const rb = new Map((B.rewards || []).map(r => [r.key, r])), rt = new Map(t.rewards.map(r => [r.key, r]));
    for (const r of m.rewards) {
      const z = rt.get(r.key), x = rb.get(r.key);
      if (!z || !r.claimed || !z.claimed || (x && x.claimed)) continue;
      const g = q => q.got || q.amount, [keep, drop] = g(r) >= g(z) ? [r, z] : [z, r], got = g(drop), d = drop.lbd || drop.date;   // la récolte la plus forte reste
      o.xp = Math.max(0, o.xp - got); less(o.xpLog, d, got); less(o.lbLog, d, drop.amount);
      o.coins = Math.max(0, o.coins - (drop.coins || 0));
      o.rewards = o.rewards.map(q => q.key === r.key ? keep : q);
    }
    if (m.lastLogin === t.lastLogin && m.lastLogin > (B.lastLogin || '') && opts.dayCoins) o.coins = Math.max(0, o.coins - opts.dayCoins(Math.min(m.loginRun, t.loginRun)));
    (opts.goals || []).forEach(g => { if (has(m.goals, g.n) && has(t.goals, g.n) && !has(B.goals, g.n) && m.goals[g.n] !== '-') o.coins = Math.max(0, o.coins - g.c); });
    o.freezes += Object.keys(m.frozen).filter(d => t.frozen[d] && !has(B.frozen, d)).length;
    return o;
  }
  /** Petite empreinte d'un texte (comparaison seulement, rien de secret). */
  function hash(s) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36);
  }
  root.BearingMerge = { merge, hash };
})(globalThis);
