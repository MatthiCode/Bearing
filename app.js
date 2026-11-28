/* Bearing — app de productivité minimaliste. Zéro dépendance, tout reste dans localStorage. */
'use strict';
(() => {

/* ============================== Constantes ============================== */
const KEY = 'bearing:v1';
const HOLD_MS = 1500;          // durée d'appui pour récolter l'XP
const LONG_PRESS_MS = 520;     // durée d'appui pour compartimenter une tâche
const OPEN_W = 88;             // largeur du bouton poubelle révélé par le swipe
const XP_TASK = 20, XP_SUB = 5;
const streakBonus = n => Math.min(5 * n, 50);

const RANKS = [
  { name: 'Égaré',       xp: 0 },
  { name: 'Éclaireur',   xp: 100 },
  { name: 'Explorateur', xp: 300 },
  { name: 'Navigateur',  xp: 650 },
  { name: 'Cartographe', xp: 1200 },
  { name: 'Capitaine',   xp: 2000 },
  { name: 'Commodore',   xp: 3200 },
  { name: 'Amiral',      xp: 5000 },
  { name: 'Légende',     xp: 8000 },
  { name: 'Cap Nord',    xp: 12000 },
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];                 // lundi → dimanche (valeurs de getDay)
const DAY_INITIAL = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DAY_SHORT = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const FREQS = [['once', 'Une fois'], ['daily', 'Jour'], ['weekly', 'Semaine'], ['monthly', 'Mois']];
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/* ============================== Utilitaires ============================== */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const vibrate = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const img = v => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
const fmtDay = ds => parse(ds).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const fmtFull = ds => parse(ds).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, a, b) => n > 1 ? b : a;

/* ============================== État & stockage ============================== */
const fresh = () => ({
  v: 1,
  profile: { name: '', goal: '', avatar: '', banner: '' },
  tasks: [], rewards: [], xp: 0, log: {},
  settings: { notif: false, time: '09:00' },
});

function cleanTask(t) {
  if (!t || typeof t !== 'object' || !str(t.title, 1)) return null;
  const o = {
    id: str(t.id, 32) || uid(), title: str(t.title, 120),
    freq: ['once', 'daily', 'weekly', 'monthly'].includes(t.freq) ? t.freq : 'once',
    time: /^\d{2}:\d{2}$/.test(t.time) ? t.time : '',
    date: isDate(t.date) ? t.date : today(),
    days: Array.isArray(t.days) ? [...new Set(t.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))] : [],
    subs: [], done: {}, subDone: {}, created: Number(t.created) || Date.now(),
  };
  if (o.freq === 'weekly' && !o.days.length) o.days = [parse(o.date).getDay()];
  (Array.isArray(t.subs) ? t.subs : []).forEach(s => { if (s && str(s.title, 1)) o.subs.push({ id: str(s.id, 32) || uid(), title: str(s.title, 100) }); });
  if (t.done && typeof t.done === 'object') for (const k in t.done) if (isDate(k)) o.done[k] = 1;
  if (t.subDone && typeof t.subDone === 'object') for (const k in t.subDone) {
    if (isDate(k) && Array.isArray(t.subDone[k])) o.subDone[k] = t.subDone[k].filter(x => typeof x === 'string').slice(0, 100);
  }
  return o;
}

function sanitize(o) {
  const s = fresh();
  if (!o || typeof o !== 'object') return s;
  const p = o.profile || {};
  s.profile = { name: str(p.name, 24), goal: str(p.goal, 120), avatar: img(p.avatar), banner: img(p.banner) };
  s.tasks = (Array.isArray(o.tasks) ? o.tasks : []).map(cleanTask).filter(Boolean);
  s.rewards = (Array.isArray(o.rewards) ? o.rewards : []).filter(r => r && typeof r.key === 'string' && Number.isFinite(r.amount) && isDate(r.date))
    .map(r => ({ key: str(r.key, 80), tid: str(r.tid, 32), amount: Math.max(0, Math.round(r.amount)), label: str(r.label, 120), date: r.date, claimed: !!r.claimed }));
  s.xp = Math.max(0, Math.round(Number(o.xp) || 0));
  if (o.log && typeof o.log === 'object') for (const k in o.log) if (isDate(k) && o.log[k] > 0) s.log[k] = Math.round(o.log[k]);
  const st = o.settings || {};
  s.settings = { notif: !!st.notif, time: /^\d{2}:\d{2}$/.test(st.time) ? st.time : '09:00' };
  return s;
}

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return sanitize(JSON.parse(raw)); } catch {}
  return fresh();
}

let S = load();
let warnedStorage = false;
function save() {
  S.rewards = S.rewards.filter(r => !r.claimed || r.date === today());   // l'historique réclamé n'a plus besoin d'être gardé
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch {
    if (!warnedStorage) { warnedStorage = true; toast('Stockage plein : exporte tes données dans les réglages.'); }
  }
}

/* ============================== Domaine ============================== */
const task = id => S.tasks.find(t => t.id === id);
const subsDone = (t, ds) => (t.subDone[ds] || []).filter(id => t.subs.some(s => s.id === id));
const rankIndex = xp => RANKS.reduce((acc, r, i) => xp >= r.xp ? i : acc, 0);
const pendingFor = id => S.rewards.filter(r => !r.claimed && r.tid === id).reduce((a, r) => a + r.amount, 0);

function occursOn(t, ds) {
  if (ds < t.date) return false;
  switch (t.freq) {
    case 'once': return ds === t.date;
    case 'daily': return true;
    case 'weekly': return t.days.includes(parse(ds).getDay());
    case 'monthly': {
      const d = parse(ds), anchor = parse(t.date).getDate();
      return d.getDate() === Math.min(anchor, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
    }
  }
  return false;
}

function bump(ds, n) {
  const v = Math.max(0, (S.log[ds] || 0) + n);
  if (v) S.log[ds] = v; else delete S.log[ds];
}
function addReward(key, tid, amount, label, ds) {
  if (!S.rewards.some(r => r.key === key)) S.rewards.push({ key, tid, amount, label, date: ds, claimed: false });
}
function removeReward(key) {
  const i = S.rewards.findIndex(r => r.key === key);
  if (i < 0) return;
  if (S.rewards[i].claimed) S.xp = Math.max(0, S.xp - S.rewards[i].amount);
  S.rewards.splice(i, 1);
}

function setMain(t, ds, on) {
  if (!!t.done[ds] === on) return false;
  const key = `${t.id}|${ds}|m`;
  if (on) { t.done[ds] = 1; addReward(key, t.id, XP_TASK, t.title, ds); bump(ds, 1); }
  else { delete t.done[ds]; removeReward(key); bump(ds, -1); }
  return true;
}
function setSub(t, sid, ds, on) {
  const arr = t.subDone[ds] || (t.subDone[ds] = []);
  const has = arr.includes(sid), key = `${t.id}|${ds}|s${sid}`;
  if (has === on) { if (!arr.length) delete t.subDone[ds]; return false; }
  if (on) { arr.push(sid); addReward(key, t.id, XP_SUB, (t.subs.find(s => s.id === sid) || {}).title || '', ds); bump(ds, 1); }
  else { arr.splice(arr.indexOf(sid), 1); removeReward(key); bump(ds, -1); }
  if (!arr.length) delete t.subDone[ds];
  return true;
}

function streakAt(ds) { let n = 0; while (S.log[ds] > 0) { n++; ds = addDays(ds, -1); } return n; }
function currentStreak() { const t = today(); return S.log[t] > 0 ? streakAt(t) : streakAt(addDays(t, -1)); }
function bestStreak() {
  let best = 0, run = 0, prev = null;
  for (const d of Object.keys(S.log).sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run); prev = d;
  }
  return best;
}
// Bonus d'XP de série : accordé à la première action du jour, dès le 2ᵉ jour d'affilée.
function syncStreakReward(ds) {
  const key = `streak|${ds}`, has = S.rewards.some(r => r.key === key), n = streakAt(ds);
  if (S.log[ds] > 0 && n >= 2) { if (!has) addReward(key, 'streak', streakBonus(n), `Série de ${n} jours`, ds); }
  else if (has) removeReward(key);
}

/* ============================== Interface : profil, stats ============================== */
let view = today();
let curDay = today();

function renderProfile() {
  const p = S.profile, i = rankIndex(S.xp), cur = RANKS[i], next = RANKS[i + 1];
  $('#name').textContent = p.name || 'Voyageur';
  const av = $('#avatar');
  av.style.backgroundImage = p.avatar ? `url("${p.avatar}")` : '';
  $('#avatarInitial').textContent = p.avatar ? '' : (p.name || 'V').trim().charAt(0).toUpperCase();
  $('#banner').style.backgroundImage = p.banner ? `url("${p.banner}")` : '';
  const g = $('#goalText');
  g.textContent = p.goal || 'Définis ton cap';
  g.classList.toggle('empty', !p.goal);
  $('#rankRoman').textContent = ROMAN[i];
  $('#rankName').textContent = cur.name;
  $('#xpFill').style.width = (next ? (S.xp - cur.xp) / (next.xp - cur.xp) * 100 : 100) + '%';
  $('#xpNow').textContent = `${S.xp} XP`;
  $('#xpNext').textContent = next ? `${next.xp - S.xp} XP avant ${next.name}` : 'Rang maximum';
}

function renderStats() {
  const cur = currentStreak(), lit = S.log[today()] > 0 && cur > 0;
  $('#streakNow').textContent = cur;
  $('#statStreak').classList.toggle('lit', lit);
  $('#streakLabel').textContent = cur === 0 ? 'série' : lit ? plural(cur, 'jour de série', 'jours de série') : 'série à garder';
  $('#streakBest').textContent = bestStreak();
  const ds = today(), items = S.tasks.filter(t => occursOn(t, ds));
  $('#todayRatio').textContent = `${items.filter(t => t.done[ds]).length}/${items.length}`;
}

function renderHarvest() {
  const pend = S.rewards.filter(r => !r.claimed), sum = pend.reduce((a, r) => a + r.amount, 0);
  const st = pend.filter(r => r.tid === 'streak').reduce((a, r) => a + r.amount, 0);
  $('#harvest').innerHTML = sum ? `
    <button class="harvest" data-claim="all" style="--hold:${HOLD_MS}ms">
      <span><b>Récolter l'expérience</b><small>Maintiens ${(HOLD_MS / 1000).toLocaleString('fr-FR')} s${st ? ` · dont série +${st}` : ''}</small></span>
      <span class="amt">+${sum} XP</span>
    </button>` : '';
}

/* ============================== Interface : liste du jour ============================== */
let openId = null, justId = null;

function freqLabel(t) {
  switch (t.freq) {
    case 'daily': return '↻ Chaque jour';
    case 'weekly': return t.days.length === 7 ? '↻ Chaque jour' : '↻ ' + DAY_ORDER.filter(d => t.days.includes(d)).map(d => DAY_SHORT[d]).join(' · ');
    case 'monthly': return `↻ Le ${parse(t.date).getDate()} du mois`;
  }
  return '';
}

function taskHTML(t, ds, isToday, nowHM) {
  const done = !!t.done[ds], sd = subsDone(t, ds), pend = pendingFor(t.id);
  const meta = [];
  if (t.time) meta.push(`<span class="${isToday && !done && t.time < nowHM ? 'late' : ''}">${t.time}</span>`);
  if (t.freq !== 'once') meta.push(`<span>${esc(freqLabel(t))}</span>`);
  if (t.subs.length) meta.push(`<span>${sd.length}/${t.subs.length}</span>`);
  const subs = t.subs.length ? `<ul class="subs">${t.subs.map(s =>
    `<li class="sub ${sd.includes(s.id) ? 'done' : ''}" data-sub="${esc(s.id)}"><span class="check">${CHECK}</span><span class="t">${esc(s.title)}</span></li>`).join('')}</ul>` : '';
  const xp = pend ? `<button class="xp" data-claim="${esc(t.id)}" style="--hold:${HOLD_MS}ms" aria-label="Maintenir pour récolter ${pend} XP">
      <svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="16"/><circle class="prog" cx="18" cy="18" r="16" pathLength="100"/></svg><span>+${pend}</span></button>` : '';
  return `<li class="task ${openId === t.id ? 'open' : ''} ${justId === t.id ? 'just' : ''}" data-id="${esc(t.id)}">
    <button class="trash" data-del aria-label="Supprimer"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/></svg></button>
    <div class="card ${done ? 'done' : ''}">
      <div class="main" tabindex="0" role="checkbox" aria-checked="${done}">
        <span class="check">${CHECK}</span>
        <div class="txt"><div class="title">${esc(t.title)}</div>${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}</div>
        ${xp}
      </div>${subs}
    </div></li>`;
}

function renderList() {
  const ds = view, td = today(), isToday = ds === td;
  const now = new Date(), nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const items = S.tasks.filter(t => occursOn(t, ds)).sort((a, b) =>
    (!!a.done[ds] - !!b.done[ds]) || ((a.time || '99:99') < (b.time || '99:99') ? -1 : (a.time || '99:99') > (b.time || '99:99') ? 1 : 0) || a.created - b.created);

  $('#dayName').textContent = ds === td ? "Aujourd'hui" : ds === addDays(td, -1) ? 'Hier' : ds === addDays(td, 1) ? 'Demain' : parse(ds).toLocaleDateString('fr-FR', { weekday: 'long' });
  $('#dayDate').textContent = fmtDay(ds);
  $('#list').innerHTML = items.length ? items.map(t => taskHTML(t, ds, isToday, nowHM)).join('') : `
    <li class="empty">${S.profile.goal
      ? `<b>Quelle est la prochaine action vers « ${esc(S.profile.goal)} » ?</b><br>Écris-la ci-dessus.`
      : `<b>Rien de prévu.</b><br>Écris ta première tâche ci-dessus.`}</li>`;
  $('#listHint').hidden = !items.length || S.tasks.length > 4;
  justId = null;
}

/* ============================== Interface : tracker ============================== */
const level = n => n <= 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 7 ? 3 : 4;

function renderHeat() {
  const end = today(), weeks = 53;
  const wd = (parse(end).getDay() + 6) % 7;                       // 0 = lundi
  const start = addDays(end, -(wd + (weeks - 1) * 7));
  let months = '', cells = '', prev = -1, total = 0, active = 0;
  for (let w = 0; w < weeks; w++) {
    const col = addDays(start, w * 7), d = parse(col), m = d.getMonth();
    if (m !== prev && (w > 0 || d.getDate() <= 7)) months += `<span style="grid-column:${w + 1}">${d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</span>`;
    prev = m;
    for (let r = 0; r < 7; r++) {
      const ds = addDays(col, r);
      if (ds > end) { cells += '<i class="c void"></i>'; continue; }
      const n = S.log[ds] || 0;
      total += n; if (n) active++;
      cells += `<i class="c l${level(n)}${ds === end ? ' today' : ''}" data-d="${ds}" data-n="${n}"></i>`;
    }
  }
  $('#heat').style.setProperty('--cols', weeks);
  $('#heat').innerHTML = `<div class="months">${months}</div><div class="cells">${cells}</div>`;
  $('#heatSummary').textContent = `${total} ${plural(total, 'action', 'actions')} · ${active} ${plural(active, 'jour actif', 'jours actifs')}`;
}

function heatInfo(el) {
  const n = +el.dataset.n;
  $('#heatInfo').textContent = `${fmtFull(el.dataset.d)} · ${n ? `${n} ${plural(n, 'action', 'actions')}` : 'rien'}`;
}

function render() { renderProfile(); renderStats(); renderHarvest(); renderList(); renderHeat(); }

/* ============================== Toast & effets ============================== */
let toastT;
function toast(msg, label, fn, ms = 3600) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${esc(label)}</button>` : ''}`;
  if (label) t.querySelector('button').onclick = () => { fn(); t.classList.remove('show'); };
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), ms);
}

function burst(x, y, n = 10) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i'), a = i / n * Math.PI * 2, d = 26 + Math.random() * 24;
    s.className = 'spark';
    s.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`;
    $('#fx').append(s);
    setTimeout(() => s.remove(), 800);
  }
}
function fx(el, text) {
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (text) {
    const f = document.createElement('div');
    f.className = 'float'; f.textContent = text; f.style.left = x + 'px'; f.style.top = (y - 12) + 'px';
    $('#fx').append(f);
    setTimeout(() => f.remove(), 1200);
  }
  burst(x, y, text ? 14 : 8);
}

/* ============================== Actions sur les tâches ============================== */
function guardToday() {
  if (view === today()) return true;
  toast('Tu peux cocher uniquement le jour même.');
  return false;
}

function toggleTask(id) {
  const t = task(id); if (!t || !guardToday()) return;
  const ds = today(), li = $(`.task[data-id="${CSS.escape(id)}"] .check`);
  if (!t.done[ds]) {
    setMain(t, ds, true);
    t.subs.forEach(s => setSub(t, s.id, ds, true));
    vibrate(12);
    if (li) fx(li);
  } else setMain(t, ds, false);
  justId = id;
  syncStreakReward(ds); save(); render();
}

function toggleSub(id, sid) {
  const t = task(id); if (!t || !guardToday()) return;
  const ds = today(), on = !subsDone(t, ds).includes(sid);
  setSub(t, sid, ds, on);
  if (on && t.subs.every(s => subsDone(t, ds).includes(s.id))) setMain(t, ds, true);   // dernière étape → tâche faite
  vibrate(8);
  syncStreakReward(ds); save(); render();
}

let undo = null;
function deleteTask(id) {
  const i = S.tasks.findIndex(t => t.id === id); if (i < 0) return;
  const li = $(`.task[data-id="${CSS.escape(id)}"]`);
  const finish = () => {
    undo = { t: S.tasks[i], i };
    S.tasks.splice(i, 1); openId = null;
    save(); render();
    toast('Tâche supprimée', 'Annuler', () => {
      S.tasks.splice(Math.min(undo.i, S.tasks.length), 0, undo.t); undo = null; save(); render();
    }, 5000);
  };
  if (li) { li.classList.add('leaving'); setTimeout(finish, 220); } else finish();
}

/* ============================== Composer ============================== */
const newDraft = () => ({ freq: 'once', time: '', date: today(), days: [] });
let draft = newDraft();

function renderOpts() {
  const d = draft;
  let when;
  if (d.freq === 'once') when = `<input type="date" id="optDate" value="${d.date}" min="${today()}" aria-label="Jour">`;
  else if (d.freq === 'monthly') when = `<input type="date" id="optDate" value="${d.date}" min="${today()}" aria-label="Jour"><span class="opt-note">chaque ${parse(d.date).getDate()} du mois</span>`;
  else if (d.freq === 'daily') when = '<span class="opt-note">Tous les jours</span>';
  else when = `<div class="days">${DAY_ORDER.map(n => `<button type="button" data-day="${n}" class="${d.days.includes(n) ? 'on' : ''}" aria-pressed="${d.days.includes(n)}" aria-label="${DAY_SHORT[n]}">${DAY_INITIAL[n]}</button>`).join('')}</div>`;
  $('#addOpts').innerHTML = `<div class="opts-inner">
    <div class="opt-row"><span class="lbl">Répéter</span><div class="seg">${FREQS.map(([k, l]) => `<button type="button" data-freq="${k}" class="${d.freq === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="opt-row"><label class="lbl" for="optTime">Heure</label><input type="time" id="optTime" value="${d.time}">${d.time ? '<button type="button" class="chip-x" data-clear-time>Effacer</button>' : ''}</div>
    <div class="opt-row"><span class="lbl">Quand</span>${when}</div></div>`;
}

function setOpen(on) { $('#composer').classList.toggle('open', on); }

function addTask(title) {
  title = title.trim(); if (!title) return;
  const d = draft, td = today();
  const date = (d.freq === 'once' || d.freq === 'monthly') ? (isDate(d.date) && d.date >= td ? d.date : td) : td;
  const t = {
    id: uid(), title, freq: d.freq, time: d.time, date,
    days: d.freq === 'weekly' ? (d.days.length ? [...d.days].sort() : [parse(td).getDay()]) : [],
    subs: [], done: {}, subDone: {}, created: Date.now(),
  };
  S.tasks.push(t); save();
  view = occursOn(t, view) ? view : (occursOn(t, td) ? td : view);
  justId = null;
  render();
  const li = $(`.task[data-id="${CSS.escape(t.id)}"]`);
  if (li) li.classList.add('enter');
  if (!occursOn(t, view)) {
    let d2 = td, k = 0; while (!occursOn(t, d2) && k++ < 400) d2 = addDays(d2, 1);
    toast(`Ajoutée pour le ${fmtDay(d2)}`, 'Voir', () => { view = d2; render(); });
  }
  draft = newDraft(); renderOpts();
}

/* ============================== Gestes sur la liste ============================== */
let g = null;
function closeRows(except) {
  document.querySelectorAll('.task.open').forEach(li => { if (li !== except) li.classList.remove('open'); });
  if (!except) openId = null;
}
function endGesture() {
  if (!g) return;
  clearTimeout(g.timer); clearTimeout(g.pressT);
  g.card.classList.remove('pressing');
  g = null;
}

function bindList() {
  const list = $('#list');

  list.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.xp, .trash')) return;
    const card = e.target.closest('.card'); if (!card) return;
    endGesture();
    const li = card.parentElement;
    g = {
      id: li.dataset.id, li, card, x: e.clientX, y: e.clientY, pid: e.pointerId, mode: null, dx: 0,
      base: li.classList.contains('open') ? -OPEN_W : 0,
      sub: (e.target.closest('[data-sub]') || {}).dataset?.sub || null,
    };
    g.pressT = setTimeout(() => g && g.card.classList.add('pressing'), 140);
    g.timer = setTimeout(() => {
      if (!g || g.mode) return;
      g.mode = 'long'; vibrate(18); const id = g.id; endGesture(); openTask(id);
    }, LONG_PRESS_MS);
  });

  list.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.pid) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.mode) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        g.mode = 'swipe'; clearTimeout(g.timer); clearTimeout(g.pressT);
        g.card.classList.remove('pressing'); g.card.classList.add('dragging');
        try { g.card.setPointerCapture(g.pid); } catch {}
        closeRows(g.li);
      } else if (Math.abs(dy) > 8) { g.mode = 'scroll'; endGesture(); return; }
    }
    if (g.mode === 'swipe') {
      g.dx = clamp(g.base + dx, -g.li.offsetWidth, 0);
      g.card.style.transform = `translateX(${g.dx}px)`;
    }
  });

  const up = e => {
    if (!g || e.pointerId !== g.pid) return;
    const { id, li, card, mode, dx, sub } = g;
    const wasOpen = li.classList.contains('open');
    clearTimeout(g.timer);
    if (e.type === 'pointercancel') { card.style.transform = ''; card.classList.remove('dragging'); endGesture(); return; }
    if (mode === 'swipe') {
      card.classList.remove('dragging'); card.style.transform = '';
      endGesture();
      if (dx < -li.offsetWidth * 0.62) { deleteTask(id); }
      else if (dx < -OPEN_W / 2) { li.classList.add('open'); openId = id; }
      else { li.classList.remove('open'); openId = null; }
      return;
    }
    endGesture();
    if (mode) return;                                 // appui long ou scroll : déjà traité
    if (wasOpen) { closeRows(); return; }             // un tap referme la poubelle
    if (sub) toggleSub(id, sub); else toggleTask(id);
  };
  list.addEventListener('pointerup', up);
  list.addEventListener('pointercancel', up);
  list.addEventListener('contextmenu', e => e.preventDefault());

  list.addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) deleteTask(del.closest('.task').dataset.id);
  });
  list.addEventListener('keydown', e => {
    const main = e.target.closest('.main');
    if (!main) return;
    const id = main.closest('.task').dataset.id;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTask(id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteTask(id); }
  });

  document.addEventListener('pointerdown', e => {
    const open = document.querySelector('.task.open');
    if (open && !open.contains(e.target)) closeRows();
  });
}

/* ============================== Récolte d'XP (appui long) ============================== */
let hold = null, holdHinted = false;

function startHold(el, e) {
  stopHold();
  el.classList.add('holding');
  vibrate(8);
  hold = {
    el, x: e.clientX, y: e.clientY, pid: e.pointerId, t0: performance.now(),
    timer: setTimeout(() => {
      const h = hold; hold = null;
      h.el.classList.remove('holding');
      vibrate([15, 50, 30]);
      claim(h.el.dataset.claim, h.el);
    }, HOLD_MS),
  };
}
function stopHold(hint) {
  if (!hold) return;
  clearTimeout(hold.timer);
  hold.el.classList.remove('holding');
  if (hint && performance.now() - hold.t0 < 350 && !holdHinted) { holdHinted = true; toast("Maintiens appuyé pour récolter l'XP"); }
  hold = null;
}

function bindHold() {
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target.closest('[data-claim]');
    if (el) startHold(el, e);
  });
  document.addEventListener('pointermove', e => {
    if (hold && e.pointerId === hold.pid && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 28) stopHold();
  });
  document.addEventListener('pointerup', () => stopHold(true));
  document.addEventListener('pointercancel', () => stopHold());
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-claim]')) e.preventDefault(); });
}

function claim(scope, el) {
  const list = S.rewards.filter(r => !r.claimed && (scope === 'all' || r.tid === scope));
  if (!list.length) return;
  const sum = list.reduce((a, r) => a + r.amount, 0), before = rankIndex(S.xp);
  fx(el, `+${sum} XP`);
  list.forEach(r => { r.claimed = true; });
  S.xp += sum;
  save(); render();
  const x = $('#xpNow'); x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump');
  const after = rankIndex(S.xp);
  if (after > before) setTimeout(() => showRankUp(after), 900);
}

/* ============================== Dialogues ============================== */
function wireDialog(dlg) { dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); }

// ---- Profil
let pd = { avatar: '', banner: '' };

function paintPick() {
  const b = $('#pickBanner'), a = $('#pickAvatar');
  b.style.backgroundImage = pd.banner ? `url("${pd.banner}")` : ''; b.classList.toggle('has', !!pd.banner);
  a.style.backgroundImage = pd.avatar ? `url("${pd.avatar}")` : ''; a.classList.toggle('has', !!pd.avatar);
}
function openProfile(first = false, focus = null) {
  pd = { avatar: S.profile.avatar, banner: S.profile.banner };
  $('#profileTitle').textContent = first ? 'Bienvenue sur Bearing' : 'Ton profil';
  $('#profileSub').hidden = !first;
  $('#profileSub').textContent = 'Un pseudo, une photo, un objectif. Tout reste sur cet appareil.';
  $('#saveProfile').textContent = first ? 'Commencer' : 'Enregistrer';
  $('#fName').value = S.profile.name; $('#fGoal').value = S.profile.goal;
  paintPick();
  $('#dlgProfile').showModal();
  if (focus) setTimeout(() => $(focus).focus(), 60);
}

async function readImage(file, w, h, q = 0.82) {
  let src;
  try { src = await createImageBitmap(file); }
  catch {
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  }
  const sw = src.width, sh = src.height, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d'), k = Math.max(w / sw, h / sh);
  ctx.fillStyle = '#222'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k);
  return c.toDataURL('image/jpeg', q);
}

function bindProfile() {
  $('#pickAvatar').onclick = () => $('#fileAvatar').click();
  $('#pickBanner').onclick = () => $('#fileBanner').click();
  const pick = (input, key, w, h) => input.addEventListener('change', async () => {
    const f = input.files[0]; input.value = '';
    if (!f) return;
    try { pd[key] = await readImage(f, w, h); paintPick(); } catch { toast("Image illisible, essaie un autre fichier."); }
  });
  pick($('#fileAvatar'), 'avatar', 256, 256);
  pick($('#fileBanner'), 'banner', 960, 260);
  $('#clearImages').onclick = () => { pd.avatar = ''; pd.banner = ''; paintPick(); };
  $('#profileForm').addEventListener('submit', () => {
    S.profile = { name: $('#fName').value.trim().slice(0, 24) || 'Voyageur', goal: $('#fGoal').value.trim().slice(0, 120), avatar: pd.avatar, banner: pd.banner };
    save(); render(); syncMeta();
  });
  $('#dlgProfile').addEventListener('close', () => {
    if (!S.profile.name) { S.profile.name = 'Voyageur'; save(); render(); }
  });
  $('#avatar').onclick = $('#name').onclick = () => openProfile();
  $('#goal').onclick = () => openProfile(false, '#fGoal');
}

// ---- Édition / compartimentation d'une tâche
let editing = null;
function openTask(id) { editing = id; renderTaskDlg(); const d = $('#dlgTask'); if (!d.open) d.showModal(); }

function renderTaskDlg(focusSub) {
  const t = task(editing);
  if (!t) { $('#dlgTask').close(); return; }
  $('#taskBody').innerHTML = `
    <h2>Compartimenter</h2>
    <p class="sub">Découpe la tâche en étapes : chacune rapporte ${XP_SUB} XP, la tâche entière ${XP_TASK} XP.</p>
    <label class="field"><span>Tâche</span><input id="tTitle" value="${esc(t.title)}" maxlength="120"></label>
    <div class="sub-edit"><span class="sec">Sous-tâches</span>
      ${t.subs.map(s => `<div class="sub-line"><span>${esc(s.title)}</span><button data-rm="${esc(s.id)}" aria-label="Retirer"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join('')}
    </div>
    <form id="subForm"><input class="inp" id="subInput" maxlength="100" placeholder="Ajouter une étape…" autocomplete="off" enterkeyhint="done"></form>
    <div class="row-end"><button class="ghost danger" id="tDelete">Supprimer la tâche</button><button class="primary" id="tOk">OK</button></div>`;
  if (focusSub) $('#subInput').focus();
}

function bindTaskDlg() {
  const body = $('#taskBody'), dlg = $('#dlgTask');
  body.addEventListener('submit', e => {
    e.preventDefault();
    const inp = $('#subInput'), title = inp.value.trim(), t = task(editing);
    if (!title || !t) return;
    t.subs.push({ id: uid(), title });
    save(); render(); renderTaskDlg(true);
  });
  body.addEventListener('change', e => {
    if (e.target.id !== 'tTitle') return;
    const t = task(editing), v = e.target.value.trim();
    if (t && v) { t.title = v; save(); render(); } else if (t) e.target.value = t.title;
  });
  body.addEventListener('click', e => {
    const t = task(editing); if (!t) return;
    const rm = e.target.closest('[data-rm]');
    if (rm) { t.subs = t.subs.filter(s => s.id !== rm.dataset.rm); save(); render(); renderTaskDlg(); }
    else if (e.target.closest('#tOk')) dlg.close();
    else if (e.target.closest('#tDelete')) { dlg.close(); deleteTask(editing); }
  });
}

// ---- Rangs
function openRanks() {
  const cur = rankIndex(S.xp);
  $('#ranksBody').innerHTML = `
    <h2>Rangs</h2>
    <div class="rules">
      <div><b>+${XP_TASK}</b>tâche terminée</div>
      <div><b>+${XP_SUB}</b>sous-tâche</div>
      <div><b>+5/jour</b>de série (max 50)</div>
    </div>
    <div class="rank-list">${RANKS.map((r, i) => `
      <div class="rank-item ${i <= cur ? 'reached' : ''} ${i === cur ? 'current' : ''}">
        <span class="roman">${ROMAN[i]}</span><b>${r.name}</b><span class="xpv">${r.xp} XP</span></div>`).join('')}
    </div>`;
  $('#dlgRanks').showModal();
}

function showRankUp(i) {
  $('#rankUpBody').innerHTML = `
    <div class="big">${ROMAN[i]}</div><p>Nouveau rang</p><h3>${RANKS[i].name}</h3>
    <p>${S.xp} XP · continue sur ta lancée</p><button class="primary" id="rankUpOk">Continuer</button>`;
  $('#dlgRankUp').showModal();
  vibrate([20, 60, 20, 60, 40]);
  burst(innerWidth / 2, innerHeight / 2, 24);
}

/* ============================== Notifications ============================== */
const META_KEY = '/__bearing_meta';       // lu aussi par le service worker (cache API)
const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;

async function readMeta() {
  try { const r = await (await caches.open('bearing-meta')).match(META_KEY); return r ? await r.json() : {}; } catch { return {}; }
}
async function writeMeta(patch) {
  try {
    const cur = await readMeta();
    await (await caches.open('bearing-meta')).put(META_KEY, new Response(JSON.stringify({ ...cur, ...patch }), { headers: { 'content-type': 'application/json' } }));
  } catch {}
}
function reminderBody() {
  const { name, goal } = S.profile;
  return goal ? `${name || 'Hé'}, ton objectif : « ${goal} ». Une action aujourd'hui ?` : `${name || 'Hé'}, garde ton cap : une petite action aujourd'hui ?`;
}
function syncMeta() {
  writeMeta({ enabled: S.settings.notif, time: S.settings.time, lastOpen: today(), body: reminderBody() });
}
async function showNotif() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('Bearing', { body: reminderBody(), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'bearing-daily' });
}
async function registerPeriodic(on) {
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!('periodicSync' in reg)) return;
    if (on) await reg.periodicSync.register('bearing-daily', { minInterval: 6 * 3600 * 1000 });
    else await reg.periodicSync.unregister('bearing-daily');
  } catch {}
}

let remTimer;
function scheduleReminder() {
  clearTimeout(remTimer);
  if (!S.settings.notif || !canNotify() || Notification.permission !== 'granted') return;
  const [h, m] = S.settings.time.split(':').map(Number), now = new Date(), at = new Date(now);
  at.setHours(h, m, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  remTimer = setTimeout(async () => {
    const meta = await readMeta(), td = today();
    // On ne rappelle que si l'app est en arrière-plan et que rien n'a encore été fait aujourd'hui.
    if (meta.lastNotified !== td && document.hidden && !(S.log[td] > 0)) {
      try { await showNotif(); writeMeta({ lastNotified: td }); } catch {}
    }
    scheduleReminder();
  }, Math.min(at - now, 2 ** 31 - 1));
}

async function setNotif(on) {
  if (on) {
    if (!canNotify()) { toast('Notifications indisponibles sur cet appareil.'); return; }
    let p = Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    if (p !== 'granted') { S.settings.notif = false; save(); renderSettings(); toast('Notifications refusées.'); return; }
    S.settings.notif = true; registerPeriodic(true);
  } else { S.settings.notif = false; registerPeriodic(false); }
  save(); syncMeta(); scheduleReminder(); renderSettings();
}

/* ============================== Réglages & données ============================== */
function notifNote() {
  if (!canNotify()) return "Indisponible ici. Sur iPhone : Partager → « Sur l'écran d'accueil », puis rouvre Bearing depuis l'icône.";
  if (Notification.permission === 'denied') return 'Bloquées pour ce site : autorise-les dans les réglages du navigateur.';
  if (!S.settings.notif) return 'Une notification par jour, uniquement si tu ne t’es pas encore connecté.';
  return "Actif. Installée sur Android/Chrome, l'app peut te rappeler même fermée (l'heure est approximative). Ailleurs, le rappel part tant que l'app reste ouverte en arrière-plan.";
}

function renderSettings() {
  const st = S.settings, on = st.notif && canNotify() && Notification.permission === 'granted';
  $('#settingsBody').innerHTML = `
    <h2>Réglages</h2>
    <div class="switch"><div><b>Rappel quotidien</b></div><button class="tgl ${on ? 'on' : ''}" id="tglNotif" role="switch" aria-checked="${on}" aria-label="Rappel quotidien"></button></div>
    <div class="opt-row" ${on ? '' : 'hidden'}><label class="lbl" for="notifTime" style="width:auto;flex:1">Heure du rappel</label><input type="time" id="notifTime" class="inp" style="width:auto" value="${st.time}"></div>
    <p class="note">${notifNote()}</p>
    ${on ? '<div class="btn-row"><button class="btn" id="testNotif">Tester la notification</button></div>' : ''}
    <hr>
    <span class="sec">Tes données restent sur cet appareil</span>
    <div class="btn-row"><button class="btn" id="exportBtn">Exporter</button><button class="btn" id="importBtn">Importer</button></div>
    <button class="ghost danger" id="resetBtn">Tout effacer</button>`;
}

function bindSettings() {
  $('#btnSettings').onclick = () => { renderSettings(); $('#dlgSettings').showModal(); };
  const body = $('#settingsBody');
  body.addEventListener('click', async e => {
    if (e.target.closest('#tglNotif')) setNotif(!(S.settings.notif && Notification.permission === 'granted'));
    else if (e.target.closest('#testNotif')) { try { await showNotif(); } catch { toast('Impossible d’afficher la notification.'); } }
    else if (e.target.closest('#exportBtn')) exportData();
    else if (e.target.closest('#importBtn')) $('#fileImport').click();
    else if (e.target.closest('#resetBtn') && confirm('Effacer définitivement toutes tes données ?')) {
      localStorage.removeItem(KEY); S = fresh(); view = today(); save(); $('#dlgSettings').close(); render(); openProfile(true);
    }
  });
  body.addEventListener('change', e => {
    if (e.target.id !== 'notifTime' || !e.target.value) return;
    S.settings.time = e.target.value; save(); syncMeta(); scheduleReminder();
  });
  $('#fileImport').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const data = sanitize(JSON.parse(await f.text()));
      if (!confirm(`Remplacer tes données actuelles par cette sauvegarde (${data.tasks.length} tâches, ${data.xp} XP) ?`)) return;
      S = data; save(); view = today(); render(); syncMeta(); scheduleReminder(); $('#dlgSettings').close();
      toast('Sauvegarde importée.');
    } catch { toast('Fichier invalide.'); }
  });
}

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `bearing-${today()}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ============================== Initialisation ============================== */
function bindComposer() {
  const input = $('#addInput'), comp = $('#composer');
  const sync = () => comp.classList.toggle('ready', !!input.value.trim());
  input.addEventListener('focus', () => setOpen(true));
  input.addEventListener('input', () => { sync(); setOpen(true); });
  document.addEventListener('pointerdown', e => { if (!comp.contains(e.target) && !input.value.trim()) setOpen(false); });
  $('#addForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!input.value.trim()) return;
    addTask(input.value);
    input.value = ''; sync(); input.blur(); setOpen(false);
  });
  $('#addOpts').addEventListener('click', e => {
    const f = e.target.closest('[data-freq]'), d = e.target.closest('[data-day]');
    if (f) {
      draft.freq = f.dataset.freq;
      if (draft.freq === 'weekly' && !draft.days.length) draft.days = [new Date().getDay()];
      renderOpts();
    } else if (d) {
      const n = +d.dataset.day;
      draft.days = draft.days.includes(n) ? draft.days.filter(x => x !== n) : [...draft.days, n];
      renderOpts();
    } else if (e.target.closest('[data-clear-time]')) { draft.time = ''; renderOpts(); }
  });
  $('#addOpts').addEventListener('change', e => {
    if (e.target.id === 'optTime') { draft.time = e.target.value; renderOpts(); }
    else if (e.target.id === 'optDate') { draft.date = e.target.value || today(); renderOpts(); }
  });
  renderOpts();
}

function bindDay() {
  const go = n => { view = addDays(view, n); closeRows(); renderList(); };
  $('#dayPrev').onclick = () => go(-1);
  $('#dayNext').onclick = () => go(1);
  $('#dayTitle').onclick = () => { view = today(); renderList(); };
  $('#rank').onclick = openRanks;

  const heat = $('#heat');
  heat.addEventListener('click', e => { const c = e.target.closest('[data-d]'); if (c) heatInfo(c); });
  heat.addEventListener('mouseover', e => { const c = e.target.closest('[data-d]'); if (c) heatInfo(c); });
}

function checkNewDay() {
  const td = today();
  if (td === curDay) return;
  if (view === curDay) view = td;
  curDay = td;
  render(); syncMeta(); scheduleReminder();
}

function init() {
  ['#dlgProfile', '#dlgTask', '#dlgSettings', '#dlgRanks', '#dlgRankUp'].forEach(s => wireDialog($(s)));
  $('#dlgTask').addEventListener('close', () => { editing = null; render(); });
  $('#rankUpBody').addEventListener('click', e => { if (e.target.closest('#rankUpOk')) $('#dlgRankUp').close(); });
  bindList(); bindHold(); bindProfile(); bindTaskDlg(); bindSettings(); bindComposer(); bindDay();
  render();
  requestAnimationFrame(() => { const s = $('#heatScroll'); s.scrollLeft = s.scrollWidth; });

  setInterval(checkNewDay, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkNewDay(); syncMeta(); } });
  window.addEventListener('storage', e => { if (e.key === KEY) { S = load(); render(); } });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').then(() => {
      syncMeta(); scheduleReminder();
      if (S.settings.notif) registerPeriodic(true);
    }).catch(() => {});
  }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}

  if (!S.profile.name) openProfile(true);
}

init();
})();
