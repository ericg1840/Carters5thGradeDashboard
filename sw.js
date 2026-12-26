// Bump this to discard old caches (e.g. after renaming or removing files).
const CACHE_VERSION = 'carters-dashboard-v4';
const NETWORK_TIMEOUT_MS = 4000;

const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/icon-180.png',
  '/icon-192.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache =>
      Promise.all(PRECACHE_URLS.map(url => cache.add(url).catch(() => {})))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function fetchAndCache(req) {
  const res = await fetch(req);
  if (res.ok) {
    // Clone before returning: once the page starts reading the body it can't be cloned.
    const copy = res.clone();
    caches.open(CACHE_VERSION).then(cache => cache.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  const network = fetchAndCache(req);
  event.waitUntil(network.catch(() => {}));

  event.respondWith((async () => {
    const cached = await caches.match(req);
    if (!cached) return network;
    // Pages: network first, so updated grades show right away; cache if offline or slow.
    // Everything else: cached copy now, refreshed in the background.
    if (req.mode !== 'navigate') return cached;
    const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_TIMEOUT_MS, cached));
    return Promise.race([network.catch(() => cached), timeout]);
  })());
});
