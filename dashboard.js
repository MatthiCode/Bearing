/* Bearing — tableau de bord privé des joueurs. Les chiffres viennent de push/stats.js, avec la clé ADMIN_KEY.
   Les noms viennent des joueurs : toujours écrits avec textContent, jamais en HTML. */
(() => {
'use strict';
const URL_ = 'https://bearing-push.bearing.workers.dev/admin/stats', STORE = 'bearing:admin';
const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'S+', 'X', 'Ω'];             // mêmes rangs que dans app.js
const $ = s => document.querySelector(s);
const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; };
const svg = (tag, o = {}, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(o)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const nf = n => n.toLocaleString('fr-FR'), pl = (n, a, b) => n > 1 ? b : a;
const store = { get: () => { try { return localStorage.getItem(STORE) || ''; } catch { return ''; } }, set: v => { try { v ? localStorage.setItem(STORE, v) : localStorage.removeItem(STORE); } catch {} } };
let D = null, key = store.get(), range = 30, sort = { k: 'last', up: true }, shown = 15, busy = false;

const dateOf = ago => new Date(Date.parse(D.day + 'T12:00:00Z') - ago * 864e5);
const fmt = (ago, o) => dateOf(ago).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o });
const short = ago => fmt(ago, { day: 'numeric', month: 'short' });
const since = n => n == null ? 'jamais' : n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : n < 60 ? `il y a ${n} jours` : fmt(n, { month: 'short', year: 'numeric' });

async function load() {
  if (busy) return;
  busy = true; $('#view').classList.add('wait');
  let msg = '';
  try {
    const r = await fetch(URL_, { headers: { Authorization: 'Admin ' + encodeURIComponent(key) }, cache: 'no-store' });
    if (r.status === 401) { key = ''; store.set(''); D = null; msg = 'clé refusée. vérifie-la, ou que le secret ADMIN_KEY est bien en place.'; }
    else if (r.status === 429) msg = 'trop d’essais. réessaie dans 10 minutes.';
    else if (!r.ok) msg = 'le serveur ne répond pas correctement. réessaie dans un moment.';
    else { D = await r.json(); store.set(key); }
  } catch { msg = 'pas de connexion au serveur. réessaie.'; }
  busy = false; $('#view').classList.remove('wait');
  $('#login').hidden = !!D; $('#view').hidden = !D;
  $(D ? '#err2' : '#err').textContent = msg; $('#err2').hidden = !msg;
  if (D) render(); else $('#key').focus();
}

/* ---- Calculs ---- */
const activeIn = (p, from, to) => p.days.some(d => d >= from && d < to);
const perDay = f => { const a = Array(range).fill(0); D.players.forEach(p => f(p).forEach(d => { if (d != null && d < range) a[range - 1 - d]++; })); return a; };   // du plus ancien à aujourd'hui
function delta(now, before) {
  const d = now - before;
  return d ? `${d > 0 ? '▲ +' : '▼ −'}${nf(Math.abs(d))} par rapport aux ${range} jours d’avant` : `comme les ${range} jours d’avant`;
}

/* ---- Graphiques : une ligne ou des colonnes, avec lecture au doigt, à la souris et au clavier ---- */
function plot(box, vals, kind, unit) {
  const W = Math.max(240, box.clientWidth), H = 190, L = 30, Rr = 12, T = 22, B = 24, w = W - L - Rr, h = H - T - B, n = vals.length;
  const max = Math.max(...vals), raw = Math.max(1, max / 3), mag = 10 ** Math.floor(Math.log10(raw)), step = Math.ceil([1, 2, 5, 10].find(m => m * mag >= raw) * mag), top = Math.max(step, Math.ceil(max / step) * step);
  const slot = w / n, x = i => L + slot * (i + .5), y = v => T + h * (1 - v / top);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true' });
  for (let v = 0; v <= top; v += step) s.append(svg('path', { class: 'grid', d: `M${L} ${y(v)}H${W - Rr}` }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, nf(v)));
  const ticks = n <= 7 ? [0, 3, 6] : [0, Math.round((n - 1) / 2), n - 1];
  ticks.forEach(i => s.append(svg('text', { x: i === n - 1 ? W - Rr : i ? x(i) : L, y: H - 5, 'text-anchor': i === n - 1 ? 'end' : i ? 'middle' : 'start' }, i === n - 1 ? 'aujourd’hui' : short(n - 1 - i))));
  const cross = svg('path', { class: 'cross', visibility: 'hidden' }), marks = [];
  const label = (i, v) => s.append(svg('text', { class: 'v', x: Math.min(W - Rr, Math.max(L + 6, x(i))), y: y(v) - 9, 'text-anchor': x(i) > W - 40 ? 'end' : 'middle' }, nf(v)));
  if (kind === 'line') {
    const pts = vals.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L');
    s.append(svg('path', { d: `M${x(0)} ${y(0)}L${pts}L${x(n - 1)} ${y(0)}Z`, fill: 'var(--data)', opacity: .1 }), cross,
      svg('path', { d: 'M' + pts, fill: 'none', stroke: 'var(--data)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    label(n - 1, vals[n - 1]);
  } else {
    s.append(cross);
    const bw = Math.min(24, Math.max(1.5, slot - 2));
    vals.forEach((v, i) => { if (!v) return; const r = Math.min(4, bw / 2, y(0) - y(v)), a = x(i) - bw / 2, b = a + bw, t = y(v); const m = svg('path', { d: `M${a} ${y(0)}V${t + r}Q${a} ${t} ${a + r} ${t}H${b - r}Q${b} ${t} ${b} ${t + r}V${y(0)}Z`, fill: 'var(--data)' }); marks[i] = m; s.append(m); });
    if (max) label(vals.lastIndexOf(max), max);
  }
  const dot = svg('circle', { r: 4.5, fill: 'var(--data)', stroke: 'var(--card)', 'stroke-width': 2 });
  const rest = () => { if (kind === 'line') { dot.setAttribute('cx', x(n - 1)); dot.setAttribute('cy', y(vals[n - 1])); } };
  if (kind === 'line') { s.append(dot); rest(); }
  const tip = el('div', { className: 'tip', hidden: true });
  let at = n - 1, lit = null;
  const show = i => {
    at = Math.max(0, Math.min(n - 1, i));
    const v = vals[at];
    cross.setAttribute('d', `M${x(at)} ${T}V${y(0)}`); cross.setAttribute('visibility', 'visible');
    if (kind === 'line') { dot.setAttribute('cx', x(at)); dot.setAttribute('cy', y(v)); }
    if (lit) lit.style.filter = ''; lit = marks[at]; if (lit) lit.style.filter = 'brightness(1.25)';
    tip.replaceChildren(el('b', { textContent: `${nf(v)} ${v > 1 ? unit[1] : unit[0]}` }), ' · ' + fmt(n - 1 - at, { weekday: 'short', day: 'numeric', month: 'short' }));
    tip.hidden = false;
    tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, x(at) * box.clientWidth / W - tip.offsetWidth / 2)) + 'px';
    box.setAttribute('aria-valuenow', at); box.setAttribute('aria-valuetext', tip.textContent);
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); if (lit) lit.style.filter = ''; rest(); };
  const from = e => { const r = box.getBoundingClientRect(); show(Math.floor(((e.clientX - r.left) * W / r.width - L) / slot)); };
  box.replaceChildren(s, tip);
  box.onpointermove = box.onpointerdown = from; box.onpointerleave = hide; box.onblur = hide; box.onfocus = () => { if (box.matches(':focus-visible')) show(n - 1); };
  box.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n }[e.key]; if (d) { e.preventDefault(); show(at + d); } };
  for (const [k, v] of Object.entries({ tabindex: 0, role: 'slider', 'aria-label': `${unit[1]} par jour`, 'aria-valuemin': 0, 'aria-valuemax': n - 1, 'aria-valuenow': n - 1, 'aria-valuetext': `${vals[n - 1]} aujourd’hui` })) box.setAttribute(k, v);
}
const tableOf = (vals, head) => el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'jour' }), el('th', { textContent: head }))),
  el('tbody', {}, ...vals.map((v, i) => el('tr', {}, el('td', { textContent: short(vals.length - 1 - i) }), el('td', { textContent: nf(v) }))).reverse()));

/* ---- Affichage ---- */
function render() {
  const P = D.players, act = P.filter(p => activeIn(p, 0, range)), prev = P.filter(p => activeIn(p, range, 2 * range)).length;
  const born = (a, b) => P.filter(p => p.created != null && p.created >= a && p.created < b).length;
  const today = P.filter(p => p.last === 0).length, yest = P.filter(p => p.days.includes(1)).length;
  // Fidélité : parmi les comptes créés il y a plus d'une semaine, ceux qui ont coché une tâche ces 7 derniers jours.
  const old = P.filter(p => p.created != null && p.created >= 7), kept = old.filter(p => activeIn(p, 0, 7)).length;
  $('#when').textContent = `mis à jour à ${new Date(D.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  document.querySelectorAll('.range button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === range)));
  const tile = (label, v, sub, cls = '') => el('div', { className: 'card tile ' + cls }, el('span', { className: 'sub', textContent: label }), el('b', { textContent: v }), el('span', { className: 'sub', textContent: sub }));
  $('#tiles').replaceChildren(
    tile('actifs aujourd’hui', nf(today), `${nf(yest)} hier`, 'hero'),
    tile(`actifs en ${range} jours`, nf(act.length), delta(act.length, prev)),
    tile(`nouveaux en ${range} jours`, nf(born(0, range)), delta(born(0, range), born(range, 2 * range))),
    tile('comptes au total', nf(P.length), `${nf(P.filter(p => p.friends).length)} avec au moins un ami`),
    tile('toujours là', old.length ? Math.round(100 * kept / old.length) + ' %' : '–', old.length ? `${nf(kept)} sur ${nf(old.length)} comptes de plus d’une semaine, actifs ces 7 jours` : 'aucun compte de plus d’une semaine'));
  const a = perDay(p => p.days), n = perDay(p => [p.created]);
  plot($('#pActive'), a, 'line', ['joueur actif', 'joueurs actifs']); $('#tActive').replaceChildren(tableOf(a, 'joueurs actifs'));
  plot($('#pNew'), n, 'cols', ['nouveau compte', 'nouveaux comptes']); $('#tNew').replaceChildren(tableOf(n, 'nouveaux comptes'));
  const by = RANKS.map((_, i) => act.filter(p => Math.min(p.rank, RANKS.length - 1) === i).length), m = Math.max(1, ...by);
  $('#ranks').replaceChildren(...RANKS.map((r, i) => el('li', { title: `rang ${r} : ${by[i]} ${pl(by[i], 'joueur', 'joueurs')}` }, el('span', { className: 'r', textContent: r }),
    el('div', { className: 'w' }, ...(by[i] ? [el('i', { style: `width:${(88 * by[i] / m).toFixed(1)}%` })] : []), el('span', { textContent: nf(by[i]) })))));
  table();
}
const COLS = [['name', 'joueur'], ['last', 'dernière activité'], ['act', 'jours actifs'], ['streak', 'série'], ['best', 'record'], ['rank', 'rang'], ['xp', 'xp'], ['wk', 'xp semaine'], ['friends', 'amis'], ['created', 'inscription']];
const ASC = ['name', 'last', 'created'];                                       // du plus récent (0 jour) au plus ancien
function table() {
  const q = $('#q').value.trim().toLowerCase().replace(/^@/, '');
  const l = D.players.map(p => ({ ...p, act: p.days.filter(d => d < range).length })).filter(p => !q || p.handle.includes(q) || p.name.toLowerCase().includes(q));
  const { k, up } = sort, v = p => k === 'name' ? (p.name || p.handle || '~').toLowerCase() : k === 'rank' ? p.rank * 1e10 + p.xp : p[k] ?? 1e6;
  l.sort((a, b) => (k === 'name' ? v(a).localeCompare(v(b), 'fr') : v(a) - v(b)) * (up ? 1 : -1) || b.xp - a.xp);
  $('#count').textContent = `${nf(l.length)} ${pl(l.length, 'joueur', 'joueurs')} · jours actifs comptés sur ${range} jours`;
  const cell = (p, c) => c === 'name' ? el('td', {}, p.name || p.handle || 'sans pseudo', ...(p.handle ? [el('small', { textContent: '@' + p.handle })] : []))
    : el('td', { textContent: c === 'last' ? since(p.last) : c === 'created' ? (p.created == null ? '–' : fmt(p.created, { day: 'numeric', month: 'short', year: 'numeric' })) : c === 'rank' ? RANKS[Math.min(p.rank, RANKS.length - 1)] : nf(p[c]) });
  $('#players').replaceChildren(l.length ? el('table', {},
    el('thead', {}, el('tr', {}, ...COLS.map(([c, name]) => { const th = el('th', { scope: 'col' }, el('button', { textContent: name + (c === k ? (up ? ' ↑' : ' ↓') : ''), onclick: () => { sort = { k: c, up: c === k ? !up : ASC.includes(c) }; table(); } })); if (c === k) th.setAttribute('aria-sort', up ? 'ascending' : 'descending'); return th; }))),
    el('tbody', {}, ...l.slice(0, shown).map(p => el('tr', {}, ...COLS.map(([c]) => cell(p, c)))))) : el('p', { className: 'none', textContent: q ? 'aucun joueur à ce nom.' : 'aucun compte pour l’instant.' }));
  $('#more').hidden = l.length <= shown;
}

$('#login').addEventListener('submit', e => { e.preventDefault(); key = $('#key').value.trim(); $('#key').value = ''; $('#err').textContent = ''; load(); });
$('#reload').onclick = load;
$('#out').onclick = () => { key = ''; D = null; store.set(''); $('#view').hidden = true; $('#login').hidden = false; $('#err').textContent = ''; $('#players').replaceChildren(); };
$('.range').onclick = e => { const n = +e.target.dataset.n; if (n) { range = n; render(); } };
$('#q').oninput = () => { shown = 15; table(); };
$('#more').onclick = () => { shown += 50; table(); };
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (D) render(); }, 150); });
if (key) load(); else $('#login').hidden = false;
})();
