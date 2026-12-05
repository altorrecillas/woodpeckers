/* Caché del juego Woodpetanker's: los jugadores 3D (unos 9 MB) y el motor solo se descargan la primera vez.
   El resto de la web NO pasa por aquí (se deja al navegador), así que no puede servir páginas antiguas.
   Al cambiar un modelo o Three.js, sube el número de VERSION. */
const VERSION = 'wp-juego-v10';  // v10 (05-12-2026, noche): el cuerpo de Juan, como en su foto de cuerpo entero (corpulento, vaquero oscuro)
const CACHEABLE = /\/(models\/[^/]+\.glb|js\/vendor\/.+\.js|img\/petanca3d\/.+|fonts\/.+\.woff2)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('wp-juego-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !CACHEABLE.test(url.pathname)) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && res.status === 200) cache.put(e.request, res.clone());
    return res;
  }));
});
