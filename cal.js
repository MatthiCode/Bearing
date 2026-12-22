/* Bearing — une tâche vue comme un évènement d'agenda (Google) ou une ligne de tableau (Notion).
   Partagé par la page (app.js : lien « ajouter à google agenda ») et le serveur (push/links.js) : aucune dépendance au DOM.
   Les jours sont des textes « AAAA-MM-JJ » ; tout se calcule en UTC pour ne pas dépendre du fuseau de la machine. */
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const utc = s => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
  const ymd = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const addDays = (s, n) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
  const flat = s => s.replace(/[-:]/g, '');
  const DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], EVENT_MIN = 30;   // une tâche à heure fixe occupe 30 minutes

  /** La tâche tombe-t-elle ce jour-là ? (mêmes règles que occursOn dans app.js) */
  function occurs(t, ds) {
    if (ds < t.date || (t.until && ds > t.until) || (t.skip && t.skip[ds])) return false;
    if (t.freq === 'daily') return true;
    if (t.freq === 'weekly') return t.days.includes(utc(ds).getUTCDay());
    if (t.freq === 'monthly') {
      const d = utc(ds), last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      return d.getUTCDate() === Math.min(utc(t.date).getUTCDate(), last);
    }
    return ds === t.date;
  }
  /** Premier jour de la tâche à partir de from ('' s'il n'y en a plus). */
  function next(t, from, ok = () => true) {
    let d = from > t.date ? from : t.date;
    for (let k = 0; k < 400; k++, d = addDays(d, 1)) { if (t.until && d > t.until) return ''; if (occurs(t, d) && ok(d)) return d; }
    return '';
  }
  // Instant UTC (« 20261222T225900Z ») d'une heure locale, dans le fuseau tz.
  function zulu(d, hm, tz) {
    const want = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +hm.slice(0, 2), +hm.slice(3, 5));
    const wall = at => {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(at)).map(x => [x.type, x.value]));
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    };
    let at = want;
    for (let i = 0; i < 2; i++) at += want - wall(at);
    return flat(new Date(at).toISOString().slice(0, 19)) + 'Z';
  }
  /** Règle de répétition (RFC 5545), '' pour une tâche unique. */
  function rrule(t, tz) {
    let r = '';
    if (t.freq === 'daily') r = 'FREQ=DAILY';
    else if (t.freq === 'weekly') r = 'FREQ=WEEKLY;BYDAY=' + [...t.days].sort().map(d => DAY[d]).join(',');
    else if (t.freq === 'monthly') {
      const n = utc(t.date).getUTCDate();               // le 31 : dernier jour des mois plus courts, comme dans l'app
      r = 'FREQ=MONTHLY;BYMONTHDAY=' + (n <= 28 ? n : Array.from({ length: n - 27 }, (_, i) => 28 + i).join(',') + ';BYSETPOS=-1');
    }
    if (r && t.until) r += ';UNTIL=' + (t.time ? zulu(t.until, '23:59', tz) : flat(t.until));
    return r && 'RRULE:' + r;
  }
  function span(t, d) {
    if (!t.time) return [d, addDays(d, 1)];
    const e = utc(d); e.setUTCMinutes(+t.time.slice(0, 2) * 60 + +t.time.slice(3, 5) + EVENT_MIN);
    return [`${d}T${t.time}:00`, `${ymd(e)}T${pad(e.getUTCHours())}:${pad(e.getUTCMinutes())}:00`];
  }
  function details(t) {
    const done = t.freq === 'once' ? (t.subDone || {})[t.date] || [] : [];
    return [...(t.subs || []).map(s => `${done.includes(s.id) ? '✓' : '·'} ${s.title}`), t.link || ''].filter(Boolean).join('\n');
  }
  /** Évènement de l'API Google Agenda ; from = premier jour à montrer. null s'il n'y a plus rien à venir. */
  function event(t, tz, from) {
    const d = next(t, t.freq === 'once' ? t.date : from);
    if (!d) return null;
    const [a, b] = span(t, d), at = v => t.time ? { dateTime: v, timeZone: tz } : { date: v }, rule = rrule(t, tz);
    const skip = Object.keys(t.skip || {}).filter(x => x >= d).sort();
    return {
      summary: (t.freq === 'once' && t.done[t.date] ? '✓ ' : '') + t.title, description: details(t), start: at(a), end: at(b), status: 'confirmed',
      recurrence: rule ? [rule, ...(skip.length ? [t.time ? `EXDATE;TZID=${tz}:${skip.map(x => `${flat(x)}T${flat(t.time)}00`).join(',')}` : `EXDATE;VALUE=DATE:${skip.map(flat).join(',')}`] : [])] : [],
      transparency: t.time ? 'opaque' : 'transparent',    // sans heure : la journée reste libre
      reminders: { useDefault: false },                   // les rappels viennent déjà de Bearing
    };
  }
  /** Lien qui ouvre Google Agenda avec la tâche déjà remplie : ni compte ni réglage. */
  function googleLink(t, tz, from) {
    const d = next(t, t.freq === 'once' ? t.date : from);
    if (!d) return '';
    const q = new URLSearchParams({ action: 'TEMPLATE', text: t.title, dates: span(t, d).map(flat).join('/'), details: details(t) }), rule = rrule(t, tz);
    if (t.time) q.set('ctz', tz);
    if (rule) q.set('recur', rule);
    return 'https://calendar.google.com/calendar/render?' + q;
  }
  const CATS = { sport: 'sport', sante: 'santé', etudes: 'études', travail: 'travail', maison: 'maison', social: 'social', finances: 'finances', perso: 'perso' };
  const FREQS = { once: 'une fois', daily: 'chaque jour', weekly: 'chaque semaine', monthly: 'chaque mois' };
  /** Colonnes du tableau Notion, et la ligne d'une tâche. Une tâche qui se répète montre sa prochaine date à faire. */
  const notionColumns = {
    'Tâche': { title: {} }, 'Date': { date: {} }, 'Fait': { checkbox: {} }, 'Catégorie': { select: { options: Object.values(CATS).map(name => ({ name })) } },
    'Répétition': { select: { options: Object.values(FREQS).map(name => ({ name })) } }, 'Lien': { url: {} },
  };
  function notionRow(t, tz, today) {
    const d = t.freq === 'once' ? t.date : next(t, today, x => !t.done[x]), sel = name => ({ select: name ? { name } : null });
    return {
      'Tâche': { title: [{ text: { content: t.title } }] },
      'Date': { date: d ? (t.time ? { start: `${d}T${t.time}:00`, time_zone: tz } : { start: d }) : null },
      'Fait': { checkbox: t.freq === 'once' ? !!t.done[t.date] : !d },
      'Catégorie': sel(CATS[t.cat]), 'Répétition': sel(FREQS[t.freq]), 'Lien': { url: t.link || null },
    };
  }
  root.BearingCal = { occurs, next, rrule, event, googleLink, notionColumns, notionRow, addDays };
})(globalThis);
