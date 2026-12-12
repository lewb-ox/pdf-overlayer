/* PDF Overlayer offline worker. Generated at build time by vite-plugins/offline.ts. */
const FILES = self.__PRECACHE__;
const CACHE = 'pdf-overlayer-' + self.__VERSION__;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});

// A new version takes over only when no tab is still running the old one, so an open
// editor never loses the lazily loaded files it was built with.
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('pdf-overlayer-') && key !== CACHE).map(key => caches.delete(key)),
  )));
});

self.addEventListener('message', event => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Every page of the app is the same single page.
    const cached = request.mode === 'navigate'
      ? await cache.match('./', { ignoreSearch: true, ignoreVary: true })
      : await cache.match(request, { ignoreSearch: true, ignoreVary: true });
    if (cached) return cached;
    return fetch(request);
  })());
});
