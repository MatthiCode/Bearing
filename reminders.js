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
    { t: 'Commence doucement la journée', b: 'Pas besoin de tout faire : une première petite tâche, {name}.' },
    { t: 'Il est {time}', b: 'Connecte-toi pour fixer un nouvel objectif.' },
    { t: 'N’oublie pas de bien commencer la journée', b: 'Quelques secondes sur Bearing, et le reste suit.' },
    { t: 'N’oublie pas ta streak !', b: '{n} jours d’affilée. Une tâche ce matin et c’est réglé.', n: ['streak'] },
  ];
  const MEAL = [
    { t: 'Pause repas', b: 'Le meilleur moment pour écrire tes objectifs. Deux minutes sur Bearing ?' },
    { t: 'Il est {time}', b: 'Le repas, c’est le moment idéal pour noter tes objectifs, {name}.' },
    { t: 'Tu manges ? Note tes objectifs', b: 'Un repas, un objectif : ça tient en une ligne.' },
    { t: 'N’oublie pas ta streak !', b: '{n} jours d’affilée. Profite de ta pause pour cocher une tâche.', n: ['streak'] },
  ];
  const NUDGE = [
    { t: 'Psst, {name}', b: '« {title} » ne va pas se faire toute seule.', n: ['title'] },
    { t: 'Il te reste {tasks}', b: 'Ça se joue en quelques minutes.', n: ['count'] },
    { t: 'Toujours rien de coché', b: 'Même une toute petite tâche remplit ton tracker.' },
    { t: '{xp} XP à récolter', b: 'Maintiens 1,5 s sur le bouton, c’est tout.', n: ['xp'] },
    { t: 'Ton objectif t’attend', b: '« {goal} » : qu’est-ce qui t’en rapproche aujourd’hui ?', n: ['goal'] },
    { t: 'Rappel amical', b: 'Bearing est là. Ta journée aussi.' },
    { t: 'N’oublie pas ta streak !', b: '{n} jours d’affilée, une tâche suffit pour la garder.', n: ['streak'] },
    { t: 'Il est {time}', b: 'Connecte-toi pour un nouvel objectif, {name}.' },
  ];
  const AWAY_MILD = [
    { t: '{name}, tu nous manques', b: 'Ça fait {d} jours. Reviens avec un nouvel objectif, on t’attend.' },
    { t: 'Hé {name}, ça fait {d} jours…', b: 'Tes tâches commencent à se sentir seules. Une seule aujourd’hui ?' },
    { t: '{name}, on t’a gardé ta place', b: 'Mais ton tracker a des cases vides. Reviens les remplir.' },
    { t: 'Il manque quelqu’un ici', b: 'C’est toi, {name}. Reviens avec de nouveaux objectifs.' },
  ];
  const AWAY_MID = [
    { t: '{name}, tu nous manques vraiment', b: '{d} jours sans nouvelles. Reviens avec de nouveaux objectifs, on t’aide à repartir.' },
    { t: '{name}, tout va bien ?', b: 'Plus de {d} jours d’absence. Ouvre Bearing, une seule tâche suffit pour repartir.' },
    { t: 'Ton objectif te cherche', b: '« {goal} » se demande où tu es, {name}. Reviens.', n: ['goal'] },
    { t: 'Je commence à m’inquiéter, {name}', b: 'Prouve-moi que tout va bien : une tâche, maintenant.' },
  ];
  const AWAY_LONG = [
    { t: '{name}, reviens, tu nous manques', b: '{d} jours, c’est long. Un nouveau départ, de nouveaux objectifs : on est là.' },
    { t: 'Bearing a vu un fantôme', b: 'C’était toi, {name} ? Reviens, ton rang t’attend.' },
    { t: '{name}, {d} jours…', b: 'Même ton rang se demande si tu reviens. Fixe-toi un nouveau cap.' },
    { t: 'On pense à toi, {name}', b: 'Une tâche de rien du tout suffit pour repartir. Reviens quand tu veux.' },
  ];
  const FAREWELL = [{ t: 'Dernier message, {name}', b: 'Tu nous manques, mais on arrête de te déranger. Ta place reste ici, et on sera là quand tu reviendras.' }];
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
      time: `${now.getHours()} h ${pad(now.getMinutes())}`,
    };
  }

  const ready = (v, c) => (v.n || []).every(k => k === 'title' ? !!c.title : k === 'count' ? c.count > 0 : k === 'goal' ? !!c.goal : k === 'xp' ? c.xp > 0 : k === 'streak' ? c.streak > 0 : true);
  const short = (s, n) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  const fill = (s, c) => s
    .replace(/\{time\}/g, c.time).replace(/\{name\}/g, c.name).replace(/\{n\}/g, c.streak).replace(/\{d\}/g, c.daysAway)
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
    return choose(c.hour < 11 ? MORNING : c.hour < 15 ? MEAL : NUDGE, c, seed);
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

  /* ---- Rappels des tâches à heure fixe ----
     Chaque tâche garde ses rappels en minutes avant son heure (0 = à l'heure), de quelques minutes à 4 semaines.
     Les heures sont comptées en minutes « locales » (champs UTC d'une date qui porte l'heure de l'abonné). */
  const REM_MAX = 4 * 10080, REM_COUNT = 5, REM_DEFAULT = [0, 15], LATE = 30;
  const stamp = (d, t) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +t.slice(0, 2), +t.slice(3, 5)) / 60000;
  const localMin = (now = new Date()) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()) / 60000;
  const remList = r => Array.isArray(r) ? [...new Set(r.map(o => Math.floor(+o)).filter(o => Number.isFinite(o) && o >= 0 && o <= REM_MAX))].sort((a, b) => a - b).slice(0, REM_COUNT) : [...REM_DEFAULT];
  /** « 15 min », « 3 h », « 1 jour », « 2 semaines »… */
  function remLabel(o) {
    if (!o) return 'à l’heure';
    if (o % 10080 === 0) return o === 10080 ? '1 semaine' : `${o / 10080} semaines`;
    if (o % 1440 === 0) return o === 1440 ? '1 jour' : `${o / 1440} jours`;
    if (o >= 1440) return `${Math.floor(o / 1440)} j ${Math.round(o % 1440 / 60)} h`;
    if (o % 60 === 0) return `${o / 60} h`;
    if (o > 60) return `${Math.floor(o / 60)} h ${pad(o % 60)}`;
    return `${o} min`;
  }
  const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const T_SOON = [['« {t} » dans {w}', 'c’est bientôt l’heure. tu t’y mets ?'], ['dans {w} : « {t} »', 'un petit coup d’avance, ça fait du bien.'], ['« {t} » approche', 'plus que {w}.']];
  const T_FAR = [['« {t} » {when}', 'prévue {date} à {h}. tu as le temps de t’y préparer.'], ['rappel : « {t} »', 'c’est {when}, {date} à {h}.'], ['n’oublie pas « {t} »', '{date} à {h}, c’est noté.']];
  const T_NOW = [['c’est l’heure : « {t} »', 'coche-la dès que c’est fait.'], ['« {t} », c’est maintenant', 'à toi de jouer.'], ['l’heure de « {t} »', 'une tâche de plus vers ta série.']];
  function taskMsg(x, o, at) {
    const bank = o === 0 ? T_NOW : o >= 1440 ? T_FAR : T_SOON, v = bank[(x.title.length + at + o) % bank.length];
    const dt = new Date(Date.UTC(+x.d.slice(0, 4), +x.d.slice(5, 7) - 1, +x.d.slice(8, 10)));
    const fillT = s => s.replace('{t}', short(x.title || 'ta tâche', 40)).replace('{w}', remLabel(o))
      .replace('{when}', o === 1440 ? 'demain' : `dans ${remLabel(o)}`)
      .replace('{date}', `${DAYS[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}`).replace('{h}', x.t.slice(3) === '00' ? `${+x.t.slice(0, 2)} h` : `${+x.t.slice(0, 2)} h ${x.t.slice(3)}`);
    return { title: fillT(v[0]), body: fillT(v[1]), tag: 'bearing-t-' + (x.k || at) };
  }
  /** Rappels de tâches à envoyer maintenant. list = [{ d, t, title, k, r }] ; sent = clés déjà envoyées.
      Pour chaque tâche, seul le rappel le plus proche de l'heure part (les plus lointains, manqués, sont sautés). */
  function timedDue(list, nowMin, sent = {}) {
    const out = [];
    for (const x of list || []) {
      if (!x || !/^\d{4}-\d\d-\d\d$/.test(x.d) || !/^\d\d:\d\d$/.test(x.t)) continue;
      const at = stamp(x.d, x.t), base = `${x.d}|${x.t}|${x.k}`, offs = remList(x.r);
      const key = o => base + '|' + (o === 0 ? 'now' : o === 15 ? 'soon' : o);
      const open = offs.filter(o => nowMin >= at - o && nowMin < (o ? Math.min(at - o + LATE, at) : at + LATE));
      if (!open.length) continue;
      const o = open[0];
      if (offs.some(p => p <= o && sent[key(p)])) continue;
      out.push({ key: key(o), keys: offs.filter(p => p >= o).map(key), msg: taskMsg(x, o, at) });
    }
    return out;
  }
  /** Oublie les clés des tâches d'avant-hier et plus. */
  const pruneSent = (sent, today) => Object.fromEntries(Object.entries(sent || {}).filter(([k]) => k.slice(0, 10) >= addDays(today, -1)));

  root.BearingReminders = { slots, context, compose, due, preview, cheer, seedFor, ymd, addDays, dayDiff, LEVELS, MILESTONES,
    REM_MAX, REM_COUNT, REM_DEFAULT, remList, remLabel, stamp, localMin, timedDue, pruneSent };
})(typeof self !== 'undefined' ? self : this);
