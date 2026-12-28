/* Keeps Alivio working offline. Change VERSION with every update, or phones will keep the old app. */
const VERSION = '1.3.0', CACHE = 'alivio-' + VERSION;
const FILES = ['./', 'index.html', 'css/style.css', 'js/logic.js', 'js/guidance.js', 'js/reference.js', 'js/store.js', 'js/tiny.js', 'js/discover.js', 'js/app.js', 'img/sky.webp', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// Only Alivio's own old caches are removed: other pages on the same github.io address share this storage.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(alivio|wildly)-/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await c.match('index.html'))) || fetch(e.request)));
});
