const VERSION = 'nish-f1-pwa-v20';
const APP_FILES = ['./', './index.html', './nish-f1-race-offline.html', './manifest.webmanifest', './icon.svg', './nish-f1-race-cover.jpeg', './src/nish-f1-race-cover.jpeg', './src/index.html', './src/style.css', './src/game.js'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(APP_FILES.map(path => new URL(path, self.registration.scope).href))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('nish-f1-pwa-') && key !== VERSION).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    if (/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/.test(url.hostname)) {
      event.respondWith(caches.open(VERSION).then(async cache => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        try { const response = await fetch(event.request); if (response.ok || response.type === 'opaque') cache.put(event.request, response.clone()); return response; }
        catch { return Response.error(); }
      }));
    }
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) { const copy = response.clone(); caches.open(VERSION).then(cache => cache.put(event.request, copy)); }
    return response;
  })));
});
