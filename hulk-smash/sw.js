const CACHE_PREFIX = 'jrpg-hulk-smash-';
const CACHE_NAME = CACHE_PREFIX + 'v4-pages1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './hulk_smash_wasm.wasm',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/math.js',
  './js/perf.js',
  './js/wasm-bridge.js',
  './js/shaders.js',
  './js/textures.js',
  './js/renderer.js',
  './js/city.js',
  './js/hulk.js',
  './js/ironman.js',
  './js/physics.js',
  './js/military.js',
  './js/audio.js',
  './js/hud.js',
  './js/input.js',
  './js/main.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r && r.ok) { const cl = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cl)); }
      return r;
    }).catch(() => caches.match(e.request)),
  );
});
