/* Bearing — moteur de rappels « façon Duolingo ».
   Partagé par la page (app.js) et le service worker (sw.js) : aucune dépendance au DOM. */
(function (root) {
  'use strict';

  const OFFSETS = { soft: [0, 11], regular: [0, 5, 10], loud: [0, 3, 6, 9, 12] };   // heures après le 1er rappel
  const LEVELS = { soft: 'doux', regular: 'régulier', loud: 'insistant' };
  const LAST_MIN = 22 * 60 + 30;                                                      // jamais après 22 h 30
  const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
  const dayDiff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);

  /** Heures des rappels de la journée, ex. slots('regular', '09:00') → ['09:00','14:00','19:00']. */
  function slots(level, first) {
    const [h, m] = String(first || '09:00').split(':').map(Number);
    const base = h * 60 + (m || 0);
    const out = (OFFSETS[level] || OFFSETS.regular).map(o => base + o * 60).filter(x => x <= LAST_MIN)
      .map(x => `${pad(Math.floor(x / 60))}:${pad(x % 60)}`);
    return out.length ? out : [`${pad(h)}:${pad(m || 0)}`];
  }

  /* ---- Banque de messages : t = titre, b = corps, n = infos nécessaires ---- */
  const DANGER = [
    { t: 'Ta série de {n} jours est en danger', b: 'Une seule tâche suffit, {name}. Dix secondes, promis.' },
    { t: 'Ta flamme vacille', b: "{n} jours de série qui s'éteignent à minuit. Tu les laisses faire ?" },
    { t: '« {title} » peut sauver ta série', b: "{n} jours d'efforts valent bien une tâche.", n: ['title'] },
    { t: 'Tu vas vraiment jeter {n} jours ?', b: 'Ouvre Bearing. On fait vite, on fait bien.' },
    { t: '{name}, c’est maintenant', b: 'Coche une tâche et ta série de {n} jours est sauvée.' },
  ];
  const DANGER_LATE = [
    { t: 'Il reste quelques heures', b: 'Ta série de {n} jours finit à minuit. Je dis ça, je dis rien.' },
    { t: 'Minuit approche', b: '{n} jours de série, une seule tâche pour les garder.' },
    { t: 'Dernier appel', b: 'Après minuit, ta série repart de zéro. Une tâche, {name}.' },
  ];
  const MORNING = [
    { t: 'Bonjour {name}', b: 'Une journée, un cap. Quelle est ta première tâche ?' },
    { t: 'Nouvelle journée', b: '« {title} » t’attend déjà.', n: ['title'] },
    { t: 'Ton cap du jour', b: '« {goal} ». Une petite action pour commencer ?', n: ['goal'] },
    { t: '{tasks} au programme', b: 'Autant s’y mettre tout de suite.', n: ['count'] },
    { t: 'Série : {n} jours', b: 'Garde-la au chaud avec une première tâche.', n: ['streak'] },
  ];
  const NUDGE = [
    { t: 'Psst, {name}', b: '« {title} » ne va pas se faire toute seule.', n: ['title'] },
    { t: 'Il te reste {tasks}', b: 'Ça se joue en quelques minutes.', n: ['count'] },
    { t: 'Toujours rien de coché', b: 'Même une toute petite tâche remplit ton tracker.' },
    { t: '{xp} XP à récolter', b: 'Maintiens 1,5 s sur le bouton, c’est tout.', n: ['xp'] },
    { t: 'Ton objectif t’attend', b: '« {goal} » : qu’est-ce qui t’en rapproche aujourd’hui ?', n: ['goal'] },
    { t: 'Rappel amical', b: 'Bearing est là. Ta journée aussi.' },
  ];
  const AWAY_MILD = [
    { t: 'Ça fait {d} jours…', b: 'Tes tâches commencent à se sentir seules.' },
    { t: '{name}, tout va bien ?', b: 'Reprends doucement : une seule tâche aujourd’hui.' },
    { t: 'On t’a gardé ta place', b: 'Mais ton tracker a des cases vides.' },
  ];
  const AWAY_MID = [
    { t: 'Je commence à m’inquiéter', b: '{d} jours sans nouvelles, {name}.' },
    { t: 'Ces rappels ne servent à rien ?', b: 'Prouve-moi le contraire : une tâche, maintenant.' },
    { t: 'Ton objectif te cherche', b: '« {goal} » se demande où tu es.', n: ['goal'] },
  ];
  const AWAY_LONG = [
    { t: 'Bearing a vu un fantôme', b: 'C’était toi ? Reviens, ton rang t’attend.' },
    { t: '{d} jours…', b: 'Même ton rang se demande si tu reviens.' },
    { t: 'Toujours là ?', b: 'Une tâche de rien du tout suffit pour repartir.' },
  ];
  const FAREWELL = [{ t: 'Dernier message', b: 'On arrête de te déranger. Ta place reste ici, {name}.' }];
  const XP_ONLY = [{ t: '{xp} XP prêts à être récoltés', b: 'Bien joué aujourd’hui. Maintiens 1,5 s pour les prendre.', n: ['xp'] }];

  const CHEER = {
    done: ['Tout est fait. À demain, {name}.', 'Journée bouclée. Ton futur toi te remercie.', 'Zéro tâche en attente. Respire.'],
    streak: ['{n} jours de série. La flamme tient bon.', '{n} jours d’affilée. Impressionnant, {name}.', 'Série de {n} jours : on ne te l’enlèvera plus.'],
  };

  /* ---- Contexte & composition ---- */
  /** Transforme les infos synchronisées par la page (« meta ») en contexte pour `compose`. */
  function context(meta, now) {
    const today = ymd(now), lit = meta.lastActive === today;
    const alive = lit || meta.lastActive === addDays(today, -1);
    const ref = meta.lastActive || meta.since || today;
    const p = meta.pending && meta.pending.date === today ? meta.pending : null;
    return {
      name: meta.name || 'Hé', goal: meta.goal || '', lit,
      streak: alive ? (meta.streak || 0) : 0,
      daysAway: Math.max(0, dayDiff(ref, today)),
      count: p ? p.count : null, title: p ? p.title || '' : '',
      xp: meta.xp || 0, hour: now.getHours(),
    };
  }

  const ready = (v, c) => (v.n || []).every(k => k === 'title' ? !!c.title : k === 'count' ? c.count > 0 : k === 'goal' ? !!c.goal : k === 'xp' ? c.xp > 0 : k === 'streak' ? c.streak > 0 : true);
  const short = (s, n) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  const fill = (s, c) => s
    .replace(/\{name\}/g, c.name).replace(/\{n\}/g, c.streak).replace(/\{d\}/g, c.daysAway)
    .replace(/\{title\}/g, short(c.title || '', 40)).replace(/\{goal\}/g, short(c.goal || '', 60)).replace(/\{xp\}/g, c.xp)
    .replace(/\{tasks\}/g, c.count === 1 ? '1 tâche' : `${c.count} tâches`);
  const choose = (list, c, seed) => {
    const ok = list.filter(v => ready(v, c)), v = ok[Math.abs(seed) % ok.length];
    return { title: fill(v.t, c), body: fill(v.b, c) };
  };

  /** Message d'un rappel (ou null s'il n'y a rien à dire). slot = { index, total }. */
  function compose(c, slot, seed) {
    const last = slot.index === slot.total - 1;
    if (c.daysAway > 14) return null;                                  // on arrête de harceler
    if (c.daysAway === 14) return choose(FAREWELL, c, seed);
    if (c.lit) return c.xp > 0 && last ? choose(XP_ONLY, c, seed) : null;   // déjà fait aujourd'hui : silence
    if (c.daysAway >= 8) return choose(AWAY_LONG, c, seed);
    if (c.daysAway >= 4) return choose(AWAY_MID, c, seed);
    if (c.daysAway >= 2) return choose(AWAY_MILD, c, seed);
    if (c.streak > 0 && c.hour >= 21) return choose(DANGER_LATE, c, seed);
    if (c.streak > 0 && c.hour >= 17) return choose(DANGER, c, seed);
    return choose(c.hour < 11 ? MORNING : NUDGE, c, seed);
  }

  const seedFor = (now, idx) => (now.getFullYear() * 372 + now.getMonth() * 31 + now.getDate()) * 13 + idx;

  /** Rappel à envoyer maintenant : le dernier créneau échu et pas encore traité (sinon null). */
  function due(meta, now) {
    const times = slots(meta.level, meta.time), mins = now.getHours() * 60 + now.getMinutes();
    let idx = -1;
    times.forEach((t, i) => { const [h, m] = t.split(':').map(Number); if (h * 60 + m <= mins) idx = i; });
    if (idx < 0) return null;
    const today = ymd(now), [ld, li] = String(meta.lastSlot || '').split('#');
    if (ld === today && Number(li) >= idx) return null;
    return { key: `${today}#${idx}`, msg: compose(context(meta, now), { index: idx, total: times.length }, seedFor(now, idx)) };
  }

  /** Aperçu pour le bouton « tester » : toujours un message, même si tout est déjà fait. */
  function preview(meta, now) {
    const c = context(meta, now);
    c.lit = false; c.daysAway = Math.min(c.daysAway, 1);
    return compose(c, { index: 0, total: 3 }, Math.floor(Math.random() * 1000));
  }

  /** Petit message d'encouragement affiché dans l'app. kind = 'done' | 'streak'. */
  function cheer(kind, o, seed) {
    const list = CHEER[kind];
    return list[Math.abs(seed) % list.length].replace(/\{name\}/g, o.name || 'toi').replace(/\{n\}/g, o.n || 0);
  }

  root.BearingReminders = { slots, context, compose, due, preview, cheer, seedFor, ymd, addDays, dayDiff, LEVELS, MILESTONES };
})(typeof self !== 'undefined' ? self : this);
