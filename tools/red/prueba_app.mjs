// El juego como app instalada: servido por su service worker (?sw=1), en modo app (display-mode emulado), y dos
// «móviles» que se emparejan «Por internet» (lista de partidas abiertas) y «Juntos» (QR-enlace), con el servidor de prueba.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { mockSignal } from './mocksignal.mjs';
// uso: GAME_ROOT=<la web> node prueba_app.mjs   (con playwright al lado)
const ROOT = process.env.GAME_ROOT;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => { const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); }); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sig = await mockSignal();
let ok = true; const check = (c, w) => { console.log((c ? '  ok   ' : '  FAIL ') + w); if (!c) ok = false; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(p, fn, arg, ms = 60000, what = '') { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return; await sleep(200); } throw new Error('tiempo agotado: ' + what); }
const URL_ = (who) => `http://127.0.0.1:${server.address().port}/woodpetankers-juego.html?sw=1&norender=1&lankey=casa-${who}&sig=${encodeURIComponent(sig.url)}`;
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const errs = [];
async function app(who) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL_(who));
  await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada');
  await waitFor(p, () => navigator.serviceWorker && navigator.serviceWorker.controller, null, 60000, 'service worker').catch(async () => { await p.reload(); });
  await p.reload();   // (ya servida por el service worker, como al abrir la app desde su icono)
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] }).catch(() => {});
  await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada (app)');
  return p;
}
try {
  const [a, c] = [await app('a'), await app('b')];
  check(await a.evaluate(() => !!navigator.serviceWorker.controller), 'el juego lo sirve su service worker, como la app instalada');
  if (await a.evaluate(() => matchMedia('(display-mode: standalone)').matches)) check(await a.evaluate(() => document.getElementById('p3dInstall').hidden), 'en modo app ya no sale «Instalar el juego»');
  else console.log('  (este navegador de pruebas no simula el modo app: se prueba el juego servido por su service worker)');
  // por internet
  for (const p of [a, c]) { await p.click('[data-act=two]'); await p.click('[data-mode=internet]'); }
  await a.fill('[data-k=name]', 'App Uno'); await a.click('[data-a=host]');
  await waitFor(a, () => /^\d{4}$/.test(document.querySelector('[data-k=code]').textContent), null, 20000, 'código');
  const code = await a.evaluate(() => document.querySelector('[data-k=code]').textContent);
  await waitFor(c, (k) => document.querySelector(`.p3d-found-game[data-code="${k}"]`), code, 20000, 'en la lista');
  await c.click(`.p3d-found-game[data-code="${code}"]`);
  await Promise.all([a, c].map((p) => waitFor(p, () => window.__p3d.G.phase === 'select' && window.__p3d.ON.net && window.__p3d.ON.net.open, null, 45000, 'conectados')));
  check(true, `«Por internet» desde la app: la partida ${code} sale en la lista del otro y se conectan`);
  await a.evaluate(() => window.__p3d.leaveOnline()); await c.evaluate(() => window.__p3d.leaveOnline()); await sleep(800);
  // juntos, con el QR-enlace
  await a.click('[data-act=two]'); await a.click('[data-mode=juntos]'); await a.click('[data-a=host]');
  await waitFor(a, () => document.querySelector('.p3d-qrbox[data-text]'), null, 20000, 'QR');
  const link = await a.evaluate(() => document.querySelector('.p3d-qrbox').dataset.text);
  await c.click('[data-act=two]'); await c.click('[data-mode=juntos]'); await c.click('[data-a=scan]');
  await waitFor(c, () => window.__p3dNet.net && window.__p3dNet.net.scanner, null, 10000, 'cámara');
  await c.evaluate((t) => window.__p3dNet.feed(t), link);
  await Promise.all([a, c].map((p) => waitFor(p, () => window.__p3d.G.phase === 'select' && window.__p3d.ON.net && window.__p3d.ON.net.open, null, 45000, 'conectados (Juntos)')));
  check(true, '«Juntos» desde la app: el otro lee el QR y se conectan');
} catch (e) { check(false, e.message); }
check(!errs.length, 'sin errores' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close(); server.close(); sig.close();
console.log(ok ? 'APP OK' : 'APP FALLA');
