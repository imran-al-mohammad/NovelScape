/* NovelScape service worker: keeps the app itself available offline.
   Books and pictures live in IndexedDB. Requests to other sites are never touched.
   Raise VERSION whenever you change a file. */
const VERSION = 'novelscape-2.5.0';
const BIG = 'large-1'; // raise when the files in vendor/harper or vendor/comic change
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'vendor/fflate.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'icons/icon-192.png',
  ...['config', 'parser', 'extract', 'sketch', 'comic', 'art', 'proofread', 'harper-worker', 'store', 'app'].map(f => `js/${f}.js`),
  ...['saira-extra-condensed-latin-700-normal', 'montserrat-latin-400-normal', 'montserrat-latin-600-normal', 'montserrat-latin-400-italic'].map(f => `fonts/${f}.woff2`)];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(novelscape|harper|large)-/.test(k) && k !== VERSION && k !== BIG).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { // network first, so an update on GitHub shows at once; cache when offline
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (/\/vendor\/(harper|comic)\//.test(e.request.url)) { // large and fixed: fetched when first needed, then kept
    e.respondWith((async () => { const c = await caches.open(BIG), hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return r; })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(VERSION), key = e.request.mode === 'navigate' ? 'index.html' : e.request;
    try { const r = await fetch(e.request, { signal: AbortSignal.timeout(6000) }); if (r.ok) c.put(key, r.clone()); return r; } catch (err) { const hit = await c.match(key); if (hit) return hit; throw err; }
  })());
});
