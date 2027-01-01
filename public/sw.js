// Keeps a copy of the practical on the headset, so it opens even when the classroom Wi-Fi is down.
const CACHE = 'practicals-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // Copies kept by an earlier version are no longer needed.
      for (const k of await caches.keys()) if (k.startsWith('practicals-') && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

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
      ? caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request).then(save))
      : fetch(e.request).then(save).catch(() => caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || Response.error())),
  );
});

// The first visit loads its files before this worker is in charge, so the page's own files are fetched once more here.
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data)) return;
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // One at a time, so that a single failed file never costs the rest.
      for (const url of e.data) {
        try {
          if (!(await cache.match(url, { ignoreVary: true }))) await cache.add(url);
        } catch {
          /* it will be kept the next time it is fetched */
        }
      }
    })(),
  );
});
