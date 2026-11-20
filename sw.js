/**
 * NEXORA HOME — Service Worker
 * Version: 1.1.0
 * Features:
 * - App shell caching for offline launch & rapid booting
 * - Immediate activation on updates (skipWaiting + clients.claim, no version locking)
 * - Strict exclusion of Supabase API calls & dynamic project data
 * - Network-first for HTML documents and prices.json to guarantee freshness
 * - Cache-first for immutable vendor libraries and local fonts
 */

const CACHE_NAME = 'nexora-shell-v10';

const APP_SHELL_URLS = [
  './',
  './index.html',
  './tokens.css',
  './app.css',
  './app.js',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/fonts/fonts.css',
  './vendor/three.min.js',
  './vendor/OrbitControls.js',
  './vendor/GLTFLoader.js',
  './vendor/DRACOLoader.js',
  './vendor/RGBELoader.js',
  './vendor/tween.umd.js',
  './vendor/TransformControls.js',
  './nexora-data.js',
  './nexora-projects.js',
  './nexora-builder.js',
  './nexora-floors-roof.js',
  './samples/index.json'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'PRECACHE_SHELL') {
    caches.open(CACHE_NAME).then((cache) => {
      cache.addAll(APP_SHELL_URLS).catch((err) => {
        console.warn('[SW] Idle precaching notice:', err);
      });
    });
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        );
      })
    ])
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Strictly NEVER cache Supabase network requests or project cloud sync endpoints
  if (
    url.hostname.includes('supabase.co') ||
    url.pathname.includes('/rest/v1/') ||
    url.pathname.includes('/auth/v1/') ||
    url.pathname.includes('/storage/v1/') ||
    url.searchParams.has('user_id')
  ) {
    return;
  }

  // HTML and prices.json and samples/: Network-first to always pick up fresh updates, falling back to cache offline
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '' || url.pathname.endsWith('.html') || url.pathname.endsWith('prices.json') || url.pathname.startsWith('/samples/') || url.pathname.endsWith('samples/index.json')) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Immutable vendor libs, fonts: Cache-first
  if (url.pathname.includes('/vendor/') || url.pathname.includes('/assets/fonts/')) {
    event.respondWith(
      caches.match(req).then((cachedRes) => {
        if (cachedRes) return cachedRes;
        return fetch(req).then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        });
      })
    );
    return;
  }

  // Default: Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cachedRes) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(() => cachedRes);
      return cachedRes || fetchPromise;
    })
  );
});
