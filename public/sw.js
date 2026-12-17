/* Service Worker for Truyền thừa tông môn — offline-first shell cache & controlled updates */
const SW_VERSION = '__SW_VERSION__';
const CACHE_REV = 'r3';
const CACHE_PREFIX = 'tt-pwa-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${SW_VERSION}-${CACHE_REV}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${SW_VERSION}-${CACHE_REV}`;
const FONT_CACHE = `${CACHE_PREFIX}fonts-v1`;

const NAV_NETWORK_TIMEOUT_MS = 4000;
const MAX_RUNTIME_ENTRIES = 60;
const MAX_FONT_ENTRIES = 30;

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
  '/assets/aistudio/meow_56156f06.wav',
];

const OPTIONAL_ASSETS = [
  '/hanviet-addon.js',
  '/lineage-network.js',
  '/gedcom-import.js',
];

const CORE_ASSET_SET = new Set(CORE_ASSETS);

const EXTERNAL_CACHE_ORIGINS = new Set([
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
  'https://cdnjs.cloudflare.com',
]);

const BYPASS_ORIGINS = new Set([
  'https://identitytoolkit.googleapis.com',
  'https://securetoken.googleapis.com',
  'https://firestore.googleapis.com',
]);

const NON_HTML_EXT_RE = /\.(?:js|mjs|cjs|css|map|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|wav|mp3|mp4|webm|json|webmanifest)$/i;
const NON_HTML_DESTINATIONS = new Set([
  'script',
  'worker',
  'sharedworker',
  'serviceworker',
  'style',
  'image',
  'font',
  'audio',
  'video',
  'manifest',
]);

function isNoStore(res) {
  const cc = (res.headers.get('cache-control') || '').toLowerCase();
  return cc.includes('no-store');
}

function isValidAssetResponse(url, res, request) {
  if (!res) return false;
  if (res.type === 'opaque') return true;
  if (res.status !== 200) return false;
  if (isNoStore(res)) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const dest = request && typeof request.destination === 'string' ? request.destination : '';
  // Never poison asset caches or serve HTML SPA fallback responses for scripts/assets
  if ((NON_HTML_EXT_RE.test(url.pathname) || NON_HTML_DESTINATIONS.has(dest)) && ct.includes('text/html')) {
    return false;
  }
  return true;
}

async function purgePoisonedLegacyCaches() {
  let shouldSkipWaiting = false;
  try {
    const names = await caches.keys();
    for (const name of names) {
      if (!name.startsWith(CACHE_PREFIX)) continue;
      if (/^tt-pwa-(?:shell|runtime)-\d+\.\d+\.\d+$/.test(name)) {
        shouldSkipWaiting = true;
      }
      const cache = await caches.open(name);
      const reqs = await cache.keys();
      for (const req of reqs) {
        try {
          const u = new URL(req.url);
          if (!NON_HTML_EXT_RE.test(u.pathname)) continue;
          const res = await cache.match(req);
          const ct = (res?.headers?.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) {
            await cache.delete(req);
            shouldSkipWaiting = true;
          }
        } catch {
          // ignore malformed cache entries
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return shouldSkipWaiting;
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  } catch {
    // ignore quota / pruning errors
  }
}

async function precacheUrl(cache, assetPath) {
  try {
    const url = new URL(assetPath, self.location.origin);
    const req = new Request(assetPath, { cache: 'reload' });
    const res = await fetch(req);
    if (assetPath === '/') {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.status === 200 && ct.includes('text/html') && !isNoStore(res)) {
        await cache.put('/', res);
      }
      return;
    }
    if (isValidAssetResponse(url, res)) {
      await cache.put(assetPath, res);
    }
  } catch {
    // Skip individual precache failures gracefully so SW installation remains resilient.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(CORE_ASSETS.map((url) => precacheUrl(cache, url)));
      const recovered = await purgePoisonedLegacyCaches();
      if (recovered) {
        await self.skipWaiting();
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              name.startsWith(CACHE_PREFIX) &&
              name !== SHELL_CACHE &&
              name !== RUNTIME_CACHE &&
              name !== FONT_CACHE
          )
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

function replyToMessage(event, payload) {
  const port = event.ports && event.ports[0];
  if (port) {
    port.postMessage(payload);
  } else if (event.source && 'postMessage' in event.source) {
    event.source.postMessage(payload);
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'GET_VERSION') {
    replyToMessage(event, { type: 'SW_VERSION', version: SW_VERSION });
    return;
  }
  if (data.type === 'GET_CACHE_STATUS') {
    event.waitUntil(
      (async () => {
        try {
          const [shellCache, runtimeCache, fontCache] = await Promise.all([
            caches.open(SHELL_CACHE),
            caches.open(RUNTIME_CACHE),
            caches.open(FONT_CACHE),
          ]);
          const [shellKeys, runtimeKeys, fontKeys, rootHit] = await Promise.all([
            shellCache.keys(),
            runtimeCache.keys(),
            fontCache.keys(),
            shellCache.match('/'),
          ]);
          replyToMessage(event, {
            type: 'SW_CACHE_STATUS',
            version: SW_VERSION,
            shellCached: Boolean(rootHit),
            shellCount: shellKeys.length,
            expectedCoreCount: CORE_ASSETS.length,
            runtimeCount: runtimeKeys.length,
            fontCount: fontKeys.length,
          });
        } catch {
          replyToMessage(event, {
            type: 'SW_CACHE_STATUS',
            version: SW_VERSION,
            shellCached: false,
            shellCount: 0,
            expectedCoreCount: CORE_ASSETS.length,
            runtimeCount: 0,
            fontCount: 0,
          });
        }
      })()
    );
    return;
  }
  if (data.type === 'WARM_OFFLINE_CACHE') {
    event.waitUntil(
      (async () => {
        const [shellCache, runtimeCache] = await Promise.all([
          caches.open(SHELL_CACHE),
          caches.open(RUNTIME_CACHE),
        ]);
        await Promise.allSettled([
          ...CORE_ASSETS.map((u) => precacheUrl(shellCache, u)),
          ...OPTIONAL_ASSETS.map((u) => precacheUrl(runtimeCache, u)),
        ]);
        await trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
        replyToMessage(event, { type: 'SW_WARMED', version: SW_VERSION, ok: true });
      })()
    );
  }
});

function isNavigationRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  return url.origin === self.location.origin && url.pathname === '/' && accept.includes('text/html');
}

function offlineFallbackHtml() {
  return new Response(
    '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ngoại tuyến — Truyền thừa tông môn</title></head><body style="font-family:system-ui,sans-serif;padding:32px;background:#eceee9;color:#1f2a2e;max-width:480px;margin:0 auto"><h2>Đang ngoại tuyến</h2><p>Chưa có bản lưu sẵn trong bộ nhớ đệm. Hãy kết nối mạng một lần để tải ứng dụng, sau đó bạn có thể dùng hoàn toàn ngoại tuyến.</p><p><button type="button" onclick="location.reload()" style="padding:8px 14px;border-radius:8px;border:1px solid #4f6b55;background:#4f6b55;color:#fff;cursor:pointer">Thử tải lại</button></p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cachedShell =
    (await cache.match('/')) ||
    (await cache.match(request, { ignoreSearch: true }));

  const controller = typeof AbortController !== 'undefined' && cachedShell ? new AbortController() : null;
  let timerId = null;

  const fetchPromise = fetch(request, {
    cache: 'no-cache',
    ...(controller ? { signal: controller.signal } : {}),
  })
    .then((fresh) => {
      if (timerId !== null) clearTimeout(timerId);
      const ct = (fresh.headers.get('content-type') || '').toLowerCase();
      if (fresh && fresh.status === 200 && ct.includes('text/html') && !isNoStore(fresh)) {
        cache.put('/', fresh.clone()).catch(() => {});
      }
      return fresh;
    })
    .catch(() => {
      if (timerId !== null) clearTimeout(timerId);
      return null;
    });

  if (cachedShell && controller) {
    timerId = setTimeout(() => {
      try {
        controller.abort();
      } catch {
        // ignore
      }
    }, NAV_NETWORK_TIMEOUT_MS);
  }

  const fresh = await fetchPromise;
  if (fresh) return fresh;
  if (cachedShell) return cachedShell;
  return offlineFallbackHtml();
}

async function staleWhileRevalidate(request, url, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  let cached = await cache.match(request);
  let cachedFromShell = false;
  if (cached && !isValidAssetResponse(url, cached, request)) {
    cache.delete(request).catch(() => {});
    cached = null;
  }
  if (!cached && cacheName !== SHELL_CACHE) {
    const shell = await caches.open(SHELL_CACHE);
    const shellHit = await shell.match(request);
    if (shellHit && isValidAssetResponse(url, shellHit, request)) {
      cached = shellHit;
      cachedFromShell = true;
    } else if (shellHit) {
      shell.delete(request).catch(() => {});
    }
  }
  if (!cached && cacheName === SHELL_CACHE) {
    const pathHit = await cache.match(url.pathname);
    if (pathHit && isValidAssetResponse(url, pathHit, request)) {
      cached = pathHit;
      cachedFromShell = true;
    } else if (pathHit) {
      cache.delete(url.pathname).catch(() => {});
    }
  }

  const networkPromise = fetch(request)
    .then((res) => {
      if (isValidAssetResponse(url, res, request)) {
        const cacheKey = cacheName === SHELL_CACHE ? url.pathname : request;
        cache
          .put(cacheKey, res.clone())
          .then(() => (maxEntries ? trimCache(cacheName, maxEntries) : undefined))
          .catch(() => {});
      }
      return res;
    })
    .catch(() => null);

  if (cached && (cachedFromShell || isValidAssetResponse(url, cached, request))) {
    return cached;
  }
  const fresh = await networkPromise;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'Offline' });
}

async function cacheFirst(request, url, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  let cached = await cache.match(request);
  if (cached && !isValidAssetResponse(url, cached, request)) {
    cache.delete(request).catch(() => {});
    cached = null;
  }
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (isValidAssetResponse(url, res, request)) {
      cache
        .put(request, res.clone())
        .then(() => (maxEntries ? trimCache(cacheName, maxEntries) : undefined))
        .catch(() => {});
    }
    return res;
  } catch {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (BYPASS_ORIGINS.has(url.origin)) return;

  // Always bypass API / OAuth endpoints, dev/proxy internals, and service worker script itself
  if (url.origin === self.location.origin) {
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname === '/sw.js' ||
      url.pathname.startsWith('/@') ||
      url.pathname.startsWith('/__')
    ) {
      return;
    }
    if (isNavigationRequest(request, url)) {
      event.respondWith(networkFirstNavigation(request));
      return;
    }
    // Serve precached core shell assets directly from SHELL_CACHE with SWR revalidation
    if (CORE_ASSET_SET.has(url.pathname)) {
      event.respondWith(staleWhileRevalidate(request, url, SHELL_CACHE, 0));
      return;
    }
    // Other same-origin static assets & lazy dictionaries (e.g. /hanviet-addon.js)
    event.respondWith(staleWhileRevalidate(request, url, RUNTIME_CACHE, MAX_RUNTIME_ENTRIES));
    return;
  }

  // Cache Google Fonts & jsPDF/XLSX CDN assets for offline rendering
  if (EXTERNAL_CACHE_ORIGINS.has(url.origin)) {
    event.respondWith(cacheFirst(request, url, FONT_CACHE, MAX_FONT_ENTRIES));
  }
});
