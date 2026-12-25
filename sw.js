/* El juego Woodpetanker's guardado en el móvil: carga al instante la segunda vez y se juega sin conexión (también
   instalado como app, desde su icono). Solo pasan por aquí los ficheros del juego; el resto de la web se deja al
   navegador, así que no puede servir páginas antiguas.
   - Lo pesado (los jugadores 3D, unos 9 MB, el motor 3D, las texturas de la pista y las fuentes) se guarda la primera
     vez y se sirve desde el móvil. Al cambiar un modelo o Three.js, sube el número de VERSION: se vuelve a descargar.
   - Lo demás del juego (las dos páginas, el código, los estilos, los iconos) se pide siempre al servidor primero y se
     guarda su respuesta; la copia guardada solo se usa sin conexión. Así un cambio publicado se ve en seguida.
   - La primera visita aún no pasa por aquí: la página le manda la lista de lo que ya ha descargado ('guarda') y lo
     guarda entonces (js/petanca3d/main.js, al final). El lector de QR (jsqr.js, que en el iPhone hace falta justo
     cuando no hay internet) se guarda siempre. */
const VERSION = 'wp-juego-v13';  // v13 (25-12-2026): tres jugadores nuevos (Rafa, Juanma y Miguel); v12 (12-12-2026): modelos nuevos (gestos, cara con más detalle, peinado de Pilar); v11 (06-12-2026): instalable, sin conexión y dos jugadores
const HEAVY = /\/(models\/[^/]+\.glb|js\/vendor\/.+\.js|img\/petanca3d\/.+|fonts\/.+\.woff2)$/;
const FRESH = /\/((ca\/)?woodpetankers-juego\.html|(ca\/)?woodpetankers\.webmanifest|css\/(base|petanca3d)\.css|js\/petanca3d\/.+\.js|img\/woodpetankers-(escudo|icon)[^/]*\.(png|webp))$/;
const ALWAYS = ['js/vendor/qr/jsqr.js'];
const BASE = new URL('./', self.location).pathname;   // (la raíz de la web)

// la clave de cada fichero: su dirección sin ?v=… (los cambios se notan por FRESH o por VERSION)
const keyOf = (url) => { const u = new URL(url, self.location); return u.origin === self.location.origin ? u.origin + u.pathname : null; };
const ours = (url) => { const k = keyOf(url); return k && (HEAVY.test(k) || FRESH.test(k)) ? k : null; };

async function store(cache, url) {
  const k = ours(url);
  if (!k || (await cache.match(k))) return;
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (res.ok && res.status === 200) await cache.put(k, res);
  } catch (e) { /* sin conexión: ya se guardará cuando se use */ }
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(ALWAYS.map((p) => store(c, BASE + p)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('wp-juego-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// la página le pasa lo que ya ha descargado (la primera visita, que no pasó por aquí)
self.addEventListener('message', (e) => {
  const list = e.data && Array.isArray(e.data.guarda) ? e.data.guarda.filter((u) => typeof u === 'string').slice(0, 400) : null;
  if (!list) return;
  e.waitUntil(caches.open(VERSION).then(async (c) => {
    const todo = [...new Set([...list, ...ALWAYS.map((p) => BASE + p)])];
    // (de cuatro en cuatro: sin saturar la conexión del móvil)
    await Promise.all(Array.from({ length: 4 }, async () => { while (todo.length) await store(c, todo.shift()); }));
  }));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const k = ours(req.url);
  if (!k) return;
  if (HEAVY.test(k)) {
    e.respondWith(caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(k);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.status === 200) cache.put(k, res.clone());
      return res;
    }));
    return;
  }
  // primero el servidor (como mucho 5 s, que en el móvil sin cobertura «conectado» puede tardar una eternidad); su
  // respuesta se guarda; sin respuesta, la copia guardada
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const net = fetch(req).then((res) => { if (res.ok && res.status === 200) cache.put(k, res.clone()); return res; });
    e.waitUntil(net.catch(() => {}));
    try {
      return await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('lento')), 5000))]);
    } catch (err) {
      const hit = await cache.match(k);
      if (hit) return hit;
      return net;
    }
  }));
});
