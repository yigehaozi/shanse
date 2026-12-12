/* Shanse Service Worker — Offline Static Cache + Network-First HTML Fallback */
const CACHE_NAME = 'wwwss-cache-v1';

const BYPASS_PREFIXES = [
  '/api/',
  '/admin',
  '/uploads/',
  '/forum/rss.xml',
  '/rss.xml',
  '/feed.json',
  '/sitemap.xml',
  '/llms.txt',
];

const STATIC_EXT_RE = /\.(?:js|mjs|css|woff2?|svg|png|jpe?g|webp|ico|webmanifest)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('wwwss-cache-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function shouldBypass(url) {
  if (url.origin !== self.location.origin) return true;
  const pathname = url.pathname || '/';
  return BYPASS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

function isStaticAsset(url) {
  const pathname = url.pathname || '/';
  if (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/fonts/') ||
    pathname.startsWith('/stickers/')
  ) {
    return true;
  }
  return STATIC_EXT_RE.test(pathname);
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

  if (shouldBypass(url)) return;

  // 1. Stale-While-Revalidate for versioned static bundles, fonts, and stickers
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              void cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const fresh = await networkPromise;
        return fresh || new Response('', { status: 504, statusText: 'Offline' });
      }),
    );
    return;
  }

  // 2. Network-First with cache fallback for public HTML page navigations
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.status === 200 && fresh.type === 'basic') {
            void cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          const exact = await cache.match(request);
          if (exact) return exact;
          const rootFallback = await cache.match('/');
          if (rootFallback) return rootFallback;
          return new Response(
            '<!doctype html><meta charset="utf-8"><title>Offline · Shanse</title><body style="font-family:sans-serif;padding:32px;background:#fcfcfa;color:#101010"><h1>当前处于离线状态</h1><p>网络连接恢复后请刷新页面重试。</p></body>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          );
        }
      }),
    );
  }
});
