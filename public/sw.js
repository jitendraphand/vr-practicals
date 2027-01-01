// Keeps a copy of the practical on the headset, so it opens even when the classroom Wi-Fi is down.
const CACHE = 'practicals-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const save = async (res) => {
    if (res.ok) await (await caches.open(CACHE)).put(e.request, res.clone());
    return res;
  };
  // Built files carry a fingerprint in their name, so a saved copy is always right. Pages are fetched fresh first.
  const built = url.pathname.includes('/assets/');
  e.respondWith(
    built
      ? caches.match(e.request).then((hit) => hit || fetch(e.request).then(save))
      : fetch(e.request).then(save).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || Response.error())),
  );
});

// The first visit loads its files before this worker is in charge, so the page's own files are fetched once more here.
self.addEventListener('message', (e) => {
  if (Array.isArray(e.data)) e.waitUntil(caches.open(CACHE).then((c) => c.addAll(e.data)));
});
