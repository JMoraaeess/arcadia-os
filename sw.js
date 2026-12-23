const CACHE_NAME = 'arcadia-os-v2';
const ASSETS = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/js/audio.js',
  '/js/catalog.js',
  '/js/bridge.js',
  '/js/player.js',
  '/js/input.js',
  '/js/app.js',
  '/assets/icon.svg',
  '/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Never intercept local Android Bridge API requests
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
