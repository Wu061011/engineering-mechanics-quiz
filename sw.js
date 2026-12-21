/* Offline support for hosted HTTPS deployments and installed PWAs.
   On plain HTTP LAN access Safari does not expose service workers, so the
   app still works online via localStorage. */
const CACHE = 'engineering-mechanics-quiz-v1';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './data/questions.js',
  './manifest.webmanifest',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/favicon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();

    // Background-prefetch the full question bank so it also works offline.
    try {
      const cache = await caches.open(CACHE);
      const list = await fetch('./data/precache.json', { cache: 'no-store' }).then(r => r.json());
      for (const url of list) {
        if (!(await cache.match(url))) {
          cache.add(url).catch(() => {});
        }
      }
    } catch (_) { /* prefetch is best-effort */ }
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
