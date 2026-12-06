/* Service Worker for Truyền thừa tông môn — versioned offline cache & controlled updates */
const SW_VERSION = '__SW_VERSION__';
const CACHE_PREFIX = 'tt-pwa-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${SW_VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${SW_VERSION}`;
const FONT_CACHE = `${CACHE_PREFIX}fonts-v1`;

const CORE_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/dharmawheel.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/gdrive-auth.js',
  '/firebase-auth.js',
  '/pwa-client.js',
  '/assets/drive-icon.svg',
];

const EXTERNAL_CACHE_ORIGINS = new Set([
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
  'https://cdnjs.cloudflare.com',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        CORE_ASSETS.map(async (url) => {
          try {
            const req = new Request(url, { cache: 'reload' });
            const res = await fetch(req);
            if (res && res.ok) {
              await cache.put(url, res);
            }
          } catch {
            // Skip individual precache failures gracefully so SW installation still succeeds offline-ready.
          }
        })
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== SHELL_CACHE && name !== RUNTIME_CACHE && name !== FONT_CACHE)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach((client) => {
        client.postMessage({ type: 'SW_ACTIVATED', version: SW_VERSION });
      });
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'GET_VERSION') {
    const port = event.ports && event.ports[0];
    if (port) {
      port.postMessage({ version: SW_VERSION });
    } else if (event.source && 'postMessage' in event.source) {
      event.source.postMessage({ type: 'SW_VERSION', version: SW_VERSION });
    }
  }
});

function isNavigationRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  return url.origin === self.location.origin && url.pathname === '/' && accept.includes('text/html');
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const fresh = await fetch(request, { cache: 'no-cache' });
    if (fresh && fresh.ok && (fresh.headers.get('content-type') || '').includes('text/html')) {
      cache.put('/', fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch {
    const cached = (await cache.match('/')) || (await cache.match(request));
    if (cached) return cached;
    return new Response(
      '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ngoại tuyến — Truyền thừa tông môn</title></head><body style="font-family:system-ui,sans-serif;padding:32px;background:#eceee9;color:#1f2a2e;max-width:480px;margin:0 auto"><h2>Đang ngoại tuyến</h2><p>Chưa có bản lưu sẵn trong bộ nhớ đệm. Hãy kết nối mạng một lần để tải ứng dụng, sau đó bạn có thể dùng hoàn toàn ngoại tuyến.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((res) => {
      if (res && (res.ok || res.type === 'opaque')) {
        cache.put(request, res.clone()).catch(() => {});
      }
      return res;
    })
    .catch(() => null);
  if (cached) {
    return cached;
  }
  const fresh = await networkPromise;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'Offline' });
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && (res.ok || res.type === 'opaque')) {
      cache.put(request, res.clone()).catch(() => {});
    }
    return res;
  } catch {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Always bypass API / OAuth endpoints and service worker script itself
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') {
      return;
    }
    if (isNavigationRequest(request, url)) {
      event.respondWith(networkFirstNavigation(request));
      return;
    }
    // Same-origin static scripts, icons, audio, dictionaries (e.g. /hanviet-addon.js)
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
    return;
  }

  // Cache Google Fonts & jsPDF CDN assets for offline rendering
  if (EXTERNAL_CACHE_ORIGINS.has(url.origin)) {
    event.respondWith(cacheFirst(request, FONT_CACHE));
  }
});
