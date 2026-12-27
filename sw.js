/* NovelScape service worker: keeps the app itself available offline.
   Books and pictures live in IndexedDB. Requests to other sites are never touched.
   Raise VERSION whenever you change a file. */
const VERSION = 'novelscape-2.1.0';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'vendor/fflate.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'icons/icon-192.png',
  ...['config', 'parser', 'extract', 'sketch', 'art', 'store', 'app'].map(f => `js/${f}.js`),
  ...['saira-extra-condensed-latin-700-normal', 'montserrat-latin-400-normal', 'montserrat-latin-600-normal', 'montserrat-latin-400-italic'].map(f => `fonts/${f}.woff2`)];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('novelscape-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { // network first, so an update on GitHub shows at once; cache when offline
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION), key = e.request.mode === 'navigate' ? 'index.html' : e.request;
    try { const r = await fetch(e.request, { signal: AbortSignal.timeout(6000) }); if (r.ok) c.put(key, r.clone()); return r; } catch (err) { const hit = await c.match(key); if (hit) return hit; throw err; }
  })());
});
