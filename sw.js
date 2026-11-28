/* Bearing — service worker : hors-ligne + rappel quotidien. */
const VERSION = 'bearing-v1';
const META_CACHE = 'bearing-meta';
const META_KEY = '/__bearing_meta';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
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

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Déclenché périodiquement par Chrome (PWA installée, Periodic Background Sync) : l'heure exacte n'est pas garantie.
async function remind() {
  const meta = await readMeta(), now = new Date(), today = ymd(now);
  if (!meta.enabled || !meta.time) return;
  const [h, m] = meta.time.split(':').map(Number);
  const due = now.getHours() > h || (now.getHours() === h && now.getMinutes() >= m);
  if (!due || meta.lastOpen === today || meta.lastNotified === today) return;
  await self.registration.showNotification('Bearing', {
    body: meta.body || "Garde ton cap : une petite action aujourd'hui ?",
    icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'bearing-daily',
  });
  await (await caches.open(META_CACHE)).put(META_KEY, new Response(JSON.stringify({ ...meta, lastNotified: today }), { headers: { 'content-type': 'application/json' } }));
}

self.addEventListener('periodicsync', e => { if (e.tag === 'bearing-daily') e.waitUntil(remind()); });

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => 'focus' in c);
    return open ? open.focus() : self.clients.openWindow('./');
  }));
});
