const scope = new URL(self.registration.scope);
const cachePrefix = 'dh-setup-shell:' + scope.pathname + ':';
const cacheName = cachePrefix + 'v7';
const ocrCache = cachePrefix + 'ocr-7';
const home = new URL('./', scope).href;
const index = new URL('./index.html', scope).pathname;
const assets = [
  './', './app.css', './i18n.js', './app.js', './race-dates.js', './grid-calendar.js', './journal.js', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png', './custom-bike-shop.png',
].map(file => new URL(file, scope).href);
const ocrAssets = ['ocr-main.js', 'ocr-worker.js', 'ocr-core.wasm.js', 'bul.traineddata.gz', 'eng.traineddata.gz']
  .map(file => new URL(file, scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const obsolete = keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName && key !== ocrCache);
    if (scope.pathname === '/' && keys.includes('dh-setup-shell-v1')) obsolete.push('dh-setup-shell-v1');
    await Promise.all(obsolete.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate' && [scope.pathname, index].includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(home))
      .then(saved => saved || fetch(event.request)));
  } else if (assets.includes(url.href)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(event.request))
      .then(saved => saved || fetch(event.request)));
  } else if (ocrAssets.includes(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(ocrCache);
      const saved = await cache.match(event.request);
      if (saved) return saved;
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone()).catch(() => {});
      return response;
    })());
  }
});
