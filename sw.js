/* Bearing — service worker : hors-ligne + rappels façon coach. */
importScripts('reminders.js');
const R = self.BearingReminders;

const VERSION = 'bearing-v204';
const META_CACHE = 'bearing-meta';
const META_KEY = '/__bearing_meta';
const SHELL = ['./', 'index.html', 'privacy.html', 'style.css', 'app.js', 'icons.js', 'reminders.js', 'cal.js', 'merge.js', 'steps.js', 'tips.js', 'sfx.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/favicon.svg', 'icons/favicon-32.png', 'icons/favicon-48.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/badge-96.png',
  ...['commun', 'rare', 'epique'].flatMap(r => [`chests/${r}.webp`, `chests/${r}-petit.webp`]), 'chests/commun-petit-ouvert.webp',
  ...['ExtraLight', 'Light', 'Regular', 'Medium', 'SemiBold', 'Bold'].map(w => `fonts/CollabSans-${w}.woff2`)];

self.addEventListener('install', e => {
  // cache: 'reload' : on ne précharge jamais une version périmée gardée par le cache HTTP de GitHub Pages.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== META_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Stale-while-revalidate pour tout ce qui vient de l'app ; la page d'accueil sert de secours hors-ligne.
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
  })());
});

async function readMeta() {
  try { const r = await (await caches.open(META_CACHE)).match(META_KEY); return r ? await r.json() : {}; } catch { return {}; }
}
async function writeMeta(patch) {
  const cur = await readMeta();
  await (await caches.open(META_CACHE)).put(META_KEY, new Response(JSON.stringify({ ...cur, ...patch }), { headers: { 'content-type': 'application/json' } }));
}

// Déclenché périodiquement par Chrome (PWA installée, Periodic Background Sync) : l'heure exacte n'est pas garantie,
// on envoie donc le dernier créneau échu qui n'a pas encore été traité.
async function remind() {
  const meta = await readMeta();
  if (!meta.enabled || meta.push) return;                                // le serveur push s'en charge
  // Rappels des tâches à heure fixe (une semaine, un jour, quelques heures ou minutes avant, à l'heure).
  const sent = meta.sentT || {}, timed = R.timedDue(meta.timed, R.localMin(new Date()), sent);
  if (timed.length) {
    timed.forEach(t => t.keys.forEach(k => { sent[k] = 1; }));
    await writeMeta({ sentT: R.pruneSent(sent, R.ymd(new Date())) });
    for (const t of timed) await self.registration.showNotification(t.msg.title, { body: t.msg.body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: t.msg.tag });
  }
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (open.some(c => c.visibilityState === 'visible')) return;          // tu es déjà dans l'app
  // Dimanche à partir de midi : le récap de la semaine est prêt (une fois par dimanche).
  const now = new Date(), ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (now.getDay() === 0 && now.getHours() >= 12 && meta.recapSent !== ymd) {
    await writeMeta({ recapSent: ymd });
    await self.registration.showNotification('ta semaine en bref est prête', {
      body: 'tes chiffres de la semaine t’attendent dans bearing', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'bearing-recap',
    });
    return;
  }
  const d = R.due(meta, new Date());
  if (!d) return;
  await writeMeta({ lastSlot: d.key });
  if (d.msg) {
    await self.registration.showNotification(d.msg.title, {
      body: d.msg.body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'bearing-' + d.key,
    });
  }
}

// Notification push envoyée par le serveur (push/) : affichée telle quelle (iOS exige d'en montrer une à chaque push).
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'bearing', {
    body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: d.tag || 'bearing',
  }));
});

self.addEventListener('periodicsync', e => { if (e.tag === 'bearing-daily') e.waitUntil(remind()); });

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const amis = /^bearing-(req|cheer|friend|pass|fs|sug|gift)/.test(e.notification.tag || '');   // nouvelles des amis → onglet amis
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => 'focus' in c);
    if (open) { if (amis) open.postMessage({ tab: 'friends' }); return open.focus(); }
    return self.clients.openWindow(amis ? './?tab=amis' : './');
  }));
});
