const CACHE_NAME = 'ekhanei-sob-v75';

const APP_SHELL_URLS = [
  './',
  './index.html',
  './tools.html',
  './privacy.html',
  './manifest.json',
  './logo-dome.png',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './pwa-maskable-512x512.png',
  './apple-touch-icon.png',
  './favicon-32x32.png',
  './favicon-64x64.png',
];

// Automatically populated with built ./assets/* chunks during Vite/Netlify build
const PRECACHE_ASSETS = [];

const STALE_WHILE_REVALIDATE_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'api.alquran.cloud',
  'cdn.jsdelivr.net',
]);

function isFirebaseOrApiRequest(url) {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();

  if (
    host.includes('firestore.googleapis.com') ||
    host.includes('identitytoolkit.googleapis.com') ||
    host.includes('securetoken.googleapis.com') ||
    host.includes('firebase') ||
    (host.endsWith('.googleapis.com') && !STALE_WHILE_REVALIDATE_HOSTS.has(host))
  ) {
    return true;
  }

  if (path.startsWith('/api/') || path.startsWith('/exports/')) {
    return true;
  }

  return false;
}

function isViteDevAsset(url) {
  const p = url.pathname;
  return (
    p.startsWith('/src/') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules/') ||
    p.endsWith('.tsx') ||
    p.endsWith('.ts') ||
    url.searchParams.has('v') ||
    url.searchParams.has('t')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL_URLS).catch(() => {});
        if (PRECACHE_ASSETS.length > 0) {
          await Promise.allSettled(
            PRECACHE_ASSETS.map(async (assetUrl) => {
              const hit = await cache.match(assetUrl);
              if (!hit) await cache.add(assetUrl);
            })
          );
        }
      })
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data && event.data.type === 'SHOW_OS_NOTIFICATION') {
    const payload = event.data.payload || {};
    const iconUrl = new URL('./pwa-192x192.png', self.registration.scope).href;
    event.waitUntil(
      self.registration.showNotification(payload.title || 'এখানেই সব', {
        body: payload.body || '',
        icon: iconUrl,
        badge: iconUrl,
        tag: payload.tag || `ekhanei-${Date.now()}`,
        renotify: true,
        silent: false,
        vibrate: [280, 100, 280, 100, 280],
        data: { url: self.registration.scope },
      }).catch(() => {})
    );
    return;
  }
  if (event.data && event.data.type === 'WARMUP_OFFLINE' && Array.isArray(event.data.urls)) {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) =>
        Promise.allSettled(
          event.data.urls.map(async (u) => {
            const hit = await cache.match(u);
            if (!hit) await cache.add(u);
          })
        )
      )
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./');
      }
      return undefined;
    })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Never intercept Firebase, backend APIs, or Vite dev server modules
  if (isFirebaseOrApiRequest(url) || isViteDevAsset(url)) {
    return;
  }

  // Navigation requests: Fast 2s network race with instant cached index.html fallback when slow/offline
  if (request.mode === 'navigate') {
    if (/\/(privacy|account|admin|kids|care|signup)\.html$/.test(url.pathname)) return;
    if (url.pathname.endsWith('/tools.html')) {
      event.respondWith(fetch(request).catch(async () => (await caches.match('./tools.html')) || Response.error()));
      return;
    }
    event.respondWith(
      (async () => {
        const cachedIndex = (await caches.match('./index.html')) || (await caches.match('./'));
        const networkPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const copy = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
            }
            return networkResponse;
          })
          .catch(() => null);

        if (!cachedIndex) {
          const fresh = await networkPromise;
          return fresh || Response.error();
        }

        const timeoutFallback = new Promise((resolve) => setTimeout(() => resolve(null), 2000));
        const winner = await Promise.race([networkPromise, timeoutFallback]);
        if (winner) return winner;
        event.waitUntil(networkPromise);
        return cachedIndex;
      })()
    );
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isAllowedExternal = STALE_WHILE_REVALIDATE_HOSTS.has(url.hostname.toLowerCase());

  if (!isSameOrigin && !isAllowedExternal) {
    return;
  }

  // Immutable hashed production assets (/assets/*) and allowed external CDNs: Cache-first + background refresh
  const isHashedAsset = isSameOrigin && url.pathname.includes('/assets/');
  if (isHashedAsset || isAllowedExternal) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const networkFetch = fetch(request)
          .then((networkResponse) => {
            const ct = (networkResponse.headers?.get('content-type') || '').toLowerCase();
            if (
              networkResponse &&
              ((networkResponse.status === 200 && !ct.includes('text/html')) || networkResponse.type === 'opaque')
            ) {
              const copy = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        if (cachedResponse) {
          event.waitUntil(networkFetch.catch(() => {}));
          return cachedResponse;
        }

        return networkFetch;
      })
    );
    return;
  }

  // Other same-origin files (sw.js, manifest.json, icons): Network-first so updates show immediately
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return networkResponse;
      })
      .catch(() => caches.match(request))
  );
});
