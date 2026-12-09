/* Replaced with a unique release ID by scripts/prepare-pwa.cjs. */
const BUILD_ID = '__PACE_BUILD_ID__';
const BASE_PATH = '__PACE_BASE_PATH__';
const PRECACHE_URLS = __PACE_PRECACHE_URLS__;
const CACHE_PREFIX = 'pace-shell-';
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;
const APP_SHELL_URL = `${BASE_PATH}/`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const releaseAssets = [APP_SHELL_URL, ...PRECACHE_URLS];
    await Promise.all(releaseAssets.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response.ok) await cache.put(url, response);
      } catch {
        // Offline-first installation must still succeed if an optional asset is unavailable.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response.ok) await cache.put(APP_SHELL_URL, response.clone());
        return response;
      } catch {
        return (await cache.match(APP_SHELL_URL)) || new Response(
          'Pace is offline. Reconnect to the internet, then try again.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
        );
      }
    })());
    return;
  }

  const staticPrefixes = [
    `${BASE_PATH}/_expo/static/`,
    `${BASE_PATH}/assets/`,
    `${BASE_PATH}/pwa/`,
  ];
  const isStaticAsset = staticPrefixes.some((prefix) => url.pathname.startsWith(prefix))
    || url.pathname === `${BASE_PATH}/pdf.worker.min.mjs`;
  if (!isStaticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
