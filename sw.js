const CACHE_NAME = 'hk-eta-pwa-v5';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './css/styles.css',
  './js/data.js',
  './js/api.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never cache live ETA / weather API calls or dynamic cloud pattern JSON
  const isLiveApi =
    url.hostname.includes('etagmb.gov.hk') ||
    url.hostname.includes('etabus.gov.hk') ||
    url.hostname.includes('rt.data.gov.hk') ||
    url.hostname.includes('weather.gov.hk') ||
    url.pathname.endsWith('/data/80m-pattern.json');

  if (isLiveApi || event.request.method !== 'GET') {
    return;
  }

  // Stale-while-revalidate for local app shell files
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
