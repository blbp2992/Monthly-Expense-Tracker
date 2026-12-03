// Expenses Tracker - Service Worker
// Cache-first for static assets, network-first for navigation

const CACHE_NAME = 'expenses-tracker-v4';
const STATIC_ASSETS = [
  '/Monthly-Expense-Tracker/',
  '/Monthly-Expense-Tracker/manifest.json',
  '/Monthly-Expense-Tracker/icon.svg?v=receipt',
  '/Monthly-Expense-Tracker/apple-touch-icon.png',
];

// Install: pre-cache the app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME && /^(expenses|expanses)-tracker-v[0-9]+$/.test(name))
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch: network-first for navigation, cache-first for static assets
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Skip non-GET requests
  if (request.method !== 'GET') return;

  // Let Firebase and Gemini API traffic (auth, Firestore streams) bypass the cache
  const { hostname } = new URL(request.url);
  if (hostname.endsWith('googleapis.com') && hostname !== 'fonts.googleapis.com') return;

  // Navigation requests: network-first
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Static assets: cache-first
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        // Cache successful responses for JS, CSS, fonts, images
        if (response.ok && /\.(js|css|woff2?|png|svg|ico)$/i.test(request.url)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
