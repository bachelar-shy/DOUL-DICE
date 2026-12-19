const cachePrefix = 'dice-attendance-bundle-';
const releaseId = '__DICE_ATTENDANCE_RELEASE__';
const cacheName = cachePrefix + releaseId;
const assets = ['/workplace', '/workplace/app.js', '/workplace/strings.js', '/workplace/queue.js', '/workplace/styles.css'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  // Keep prior content-addressed generations for offline rollback.
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const asset = url.pathname === '/workplace/' ? '/workplace' : url.pathname;
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !assets.includes(asset)) return;
  event.respondWith((async () => {
    const requestedHash = url.searchParams.get('sha256');
    const currentCache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(event.request);
    } catch {
      const names = (await caches.keys()).filter(name => name.startsWith(cachePrefix));
      if (!requestedHash) return await currentCache.match(asset) ?? Response.error();
      for (const name of names) {
        const cached = await (await caches.open(name)).match(asset);
        if (cached && cached.headers.get('etag') === `\"sha256-${requestedHash}\"`) return cached;
      }
      return Response.error();
    }
    const cachedCurrent = await currentCache.match(asset);
    const etag = response.headers.get('etag');
    const isCurrentBytes = !requestedHash || cachedCurrent?.headers.get('etag') === etag;
    if (response.ok && response.type === 'basic' && isCurrentBytes) {
      try { await currentCache.put(asset, response.clone()); } catch {
        // A quota failure must not hide a successful network response.
      }
    }
    return response;
  })());
});
