/* Service worker: guarda el juego para que abra rápido y funcione sin internet (contra la CPU).
   Primero intenta la red, así siempre carga la versión más nueva cuando hay conexión. */
const CACHE = 'duelo-nucleos-v4';
const FILES = ['./', 'index.html', 'game.js', 'config.js', 'personajes.js', 'lib/three.min.js', 'lib/GLTFLoader.js', 'lib/SkeletonUtils.js', 'lib/peerjs.min.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'personajes/spreen.webp', 'personajes/westcol.webp', 'personajes/lacobra.webp', 'personajes/auronplay.webp', 'personajes/rubius.webp', 'personajes/davoo.webp'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
