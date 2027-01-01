const CACHE_PREFIX = 'jrpg-gagamba-kid-';
const CACHE_NAME = CACHE_PREFIX + 'v7-pages1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './gagamba_kid_wasm.wasm',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/main.js',
  './js/math.js',
  './js/perf.js',
  './js/wasm-bridge.js',
  './js/shaders.js',
  './js/textures.js',
  './js/renderer.js',
  './js/city.js',
  './js/character.js',
  './js/boss.js',
  './js/skinwalker.js',
  './js/aliens.js',
  './js/physics.js',
  './js/missions.js',
  './js/audio.js',
  './js/hud.js',
  './js/input.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

// Network-first with offline cache fallback: guarantees fresh updates immediately on reload
// while still booting 100% offline when installed as an iPhone/Android PWA!
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(event.request)),
  );
});
