// Woodpetanker's en un solo móvil: lo que no necesita a otro móvil.
//  1. contra la máquina, como siempre: elegir, jugar unas tiradas, la máquina tira sola;
//  2. dos en el mismo móvil: el jugador 1 elige, el 2 no puede coger el mismo; los dos tiran por turnos, con el aviso
//     de pasarse el móvil; la partida acaba justo en los puntos; el final con las cuentas de los dos; la revancha;
//  3. «Instalar el juego»: el botón siempre está en la portada; su panel explica los pasos de este aparato (y, plegados,
//     los de los demás); cuando el navegador deja instalar desde la página, «Instalar ahora» abre su ventana; en el
//     iPhone, los pasos con Compartir; ?instalar=1 (el botón de la página del equipo) abre el panel al cargar;
//  4. sin conexión (el juego guardado por /sw.js): una vez abierto, se corta la red, se recarga y se juega igual.
// uso: node prueba_local.mjs [carpeta de capturas] [es|ca]   (GAME_ROOT=<la web>, con playwright al lado)
import { chromium, webkit, devices } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.GAME_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = process.argv[2] || '.';
const LANG = process.argv[3] || 'es';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f.endsWith('/') ? f + 'index.html' : f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PAGE = `http://127.0.0.1:${server.address().port}/${LANG === 'ca' ? 'ca/' : ''}woodpetankers-juego.html`;

const errors = [];
let ok = true;
const check = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) ok = false; return c; };
const watch = (p, n) => {
  p.on('pageerror', (e) => errors.push(`${n} PAGEERROR ${e.message}\n${e.stack}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource|ERR_INTERNET_DISCONNECTED|net::|umami/i.test(m.text())) errors.push(`${n} ${m.text()}`); });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(p, fn, arg, ms = 60000, what = 'condición') {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await sleep(150); }
  throw new Error('tiempo agotado: ' + what);
}
const shot = async (p, name) => { await p.evaluate(() => window.__p3d.render()).catch(() => {}); await p.screenshot({ path: path.join(OUT, name) }).catch(() => {}); };
const st = (p) => p.evaluate(() => { const { G } = window.__p3d; return { phase: G.phase, mode: G.mode, me: G.me, score: { ...G.score }, current: G.current, throwN: G.throwN, pid: G.pid, cid: G.cid, series: { ...G.series }, target: G.target }; });
// tira quien tenga el turno en este móvil (con el toque de verdad: arrastrar y soltar)
async function throwIfMine(p) {
  const s = await st(p);
  if (s.phase === 'aim' && (s.mode === 'local' || s.current === s.me)) {
    await p.evaluate(() => { const { G } = window.__p3d; G.aim.ang += (Math.random() - 0.5) * 0.04; G.aim.power *= 0.97 + Math.random() * 0.06; window.__p3d.playerThrow(); });
    await sleep(260);
    await p.evaluate(() => window.__p3d.touchStop(false));
    return s.current;
  }
  if (s.phase === 'measure') { const nb = await p.$('.p3d-next'); if (nb) await nb.click().catch(() => {}); }
  return null;
}

const browser = await chromium.launch();
const t0 = Date.now();
try {
  // ---------------------------------------------------------------- 1. contra la máquina
  {
    const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
    watch(p, 'máquina');
    await p.goto(PAGE + '?norender=1&rapido=3');
    await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada');
    await p.click('[data-act=play]');
    await waitFor(p, () => window.__p3d.G.phase === 'select', null, 5000, 'elegir');
    await p.click('.p3d-card[data-id=jose]'); await p.click('[data-act=pick]');
    await waitFor(p, () => window.__p3d.G.phase === 'setup', null, 5000, 'preparar');
    check(await p.evaluate(() => !!document.querySelector('.p3d-seg[data-key=diff]')), 'contra la máquina se elige la dificultad');
    await p.click('[data-act=go]');
    let mine = 0, cpu = 0;
    for (let i = 0; i < 400 && mine + cpu < 10; i++) {
      const s = await st(p);
      if (s.phase === 'cpu' && s.current === 'c') { cpu++; await waitFor(p, () => window.__p3d.G.phase !== 'cpu', null, 15000, 'tirada de la máquina'); }
      if (await throwIfMine(p)) mine++;
      await sleep(200);
    }
    const s = await st(p);
    check(s.mode === 'cpu' && s.pid === 'jose' && s.cid && s.cid !== 'jose' && mine >= 3 && cpu >= 3, `contra la máquina: ${mine} tiradas tuyas y ${cpu} de la máquina (${s.cid})`);
    await p.context().close();
  }

  // ---------------------------------------------------------------- 2. dos en el mismo móvil
  {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const p = await ctx.newPage();
    watch(p, 'mismo móvil');
    await p.goto(PAGE + '?norender=1&rapido=3');
    await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada');
    await shot(p, 'local_portada.png');
    await p.click('[data-act=two]');
    await shot(p, 'local_dos_jugadores.png');
    await p.click('[data-mode=local]');
    await waitFor(p, () => window.__p3d.G.phase === 'select' && window.__p3d.G.mode === 'local', null, 5000, 'elegir (jugador 1)');
    await p.click('.p3d-card[data-id=ramon]'); await p.click('[data-act=pick]');
    await waitFor(p, () => window.__p3d.G.selFor === 'c', null, 5000, 'elegir (jugador 2)');
    await p.click('.p3d-card[data-id=ramon]', { force: true });
    check((await st(p)).cid !== 'ramon', 'el jugador 2 no puede elegir al mismo que el 1');
    await p.click('.p3d-card[data-id=pilar]');
    await shot(p, 'local_elegir_2.png');
    await p.click('[data-act=pick]');
    await waitFor(p, () => window.__p3d.G.phase === 'setup', null, 5000, 'preparar');
    check(await p.evaluate(() => document.querySelectorAll('.p3d-who').length === 2 && !document.querySelector('.p3d-seg[data-key=diff]')), 'los dos jugadores en «Prepara la partida», sin dificultad');
    await shot(p, 'local_preparar.png');
    await p.click('.p3d-seg[data-key=target] button[data-v="7"]');
    await p.click('[data-act=go]');
    const by = { p: 0, c: 0 }; let passed = 0;
    for (let i = 0; i < 4000; i++) {
      const s = await st(p);
      if (s.phase === 'end') break;
      // (antes de tirar: después, el aviso de la tirada tapa al de a quién le toca)
      if (s.phase === 'aim' && await p.evaluate(() => /show/.test(document.getElementById('p3dToast').className) && /toca/.test(document.getElementById('p3dToast').textContent))) passed++;
      const who = await throwIfMine(p);
      if (who) {
        by[who]++;
        if (by.p + by.c === 4) await shot(p, 'local_partida.png');
      }
      await sleep(150);
    }
    const s = await st(p);
    check(s.phase === 'end', `la partida acaba: ${s.score.p}-${s.score.c}`);
    check(Math.max(s.score.p, s.score.c) === 7 && Math.min(s.score.p, s.score.c) < 7, 'justo en 7');
    check(by.p > 5 && by.c > 5, `tiran los dos desde el mismo móvil (${by.p} y ${by.c} tiradas)`);
    check(passed > 0, 'el aviso de a quién le toca (para pasarse el móvil)');
    check(await p.evaluate(() => !!document.querySelector('.p3d-end-two') && document.querySelectorAll('.p3d-end-two tbody tr').length === 3), 'el final, con las cuentas de los dos');
    await shot(p, 'local_final.png');
    await p.click('[data-act=rematch]');
    await waitFor(p, () => ['vs', 'jack', 'throw', 'sim', 'aim'].includes(window.__p3d.G.phase), null, 5000, 'revancha');
    const r = await st(p);
    check(r.series.p + r.series.c === 1 && r.pid === 'ramon' && r.cid === 'pilar', `revancha con los mismos (partidas ganadas ${r.series.p}-${r.series.c})`);
    await ctx.close();
  }

  // ---------------------------------------------------------------- 3. instalar
  {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    const p = await ctx.newPage();
    watch(p, 'instalar');
    await p.goto(PAGE + '?norender=1');
    await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada');
    check(await p.evaluate(() => !document.getElementById('p3dInstall').hidden), 'en la portada está el botón «Instalar el juego»');
    await shot(p, 'instalar_portada.png');
    await p.click('[data-act=install]');
    await waitFor(p, () => document.querySelector('.p3d-inst ol li'), null, 5000, 'panel de instalar');
    check(await p.evaluate(() => !document.querySelector('[data-a=now]') && /Chrome|Edge/.test(document.querySelector('.p3d-inst h3').textContent) && document.querySelectorAll('.p3d-inst-more h4').length === 5),
      'sin que el navegador lo ofrezca: los pasos para este ordenador y, plegados, los de los otros 5 aparatos');
    await shot(p, 'instalar_pasos.png');
    // (lo que hace Chrome cuando la página se puede instalar: el panel abierto cambia a «Instalar ahora»)
    await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__asked = true; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
    await waitFor(p, () => document.querySelector('.p3d-inst [data-a=now]'), null, 3000, 'Instalar ahora');
    await shot(p, 'instalar_ahora.png');
    await p.click('[data-a=now]');
    await sleep(300);
    check(await p.evaluate(() => window.__asked === true && !document.querySelector('.p3d-inst')), 'cuando el navegador lo ofrece, «Instalar ahora» abre su ventana de instalar');
    await p.goto(PAGE + '?norender=1&instalar=1');
    await waitFor(p, () => document.querySelector('.p3d-inst'), null, 120000, 'panel con ?instalar=1');
    check(await p.evaluate(() => !/instalar/.test(location.search)), 'desde la página del equipo (?instalar=1) el panel sale solo al abrir el juego');
    await ctx.close();
    const wk = await webkit.launch();
    const ictx = await wk.newContext({ ...devices['iPhone 13'] });
    const ip = await ictx.newPage();
    watch(ip, 'iPhone');
    await ip.goto(PAGE + '?norender=1');
    await waitFor(ip, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada (iPhone)');
    check(await ip.evaluate(() => !document.getElementById('p3dInstall').hidden), 'en el iPhone sale «Instalar el juego»');
    await ip.click('[data-act=install]');
    await waitFor(ip, () => document.querySelector('.p3d-inst ol li'), null, 5000, 'cómo instalar en el iPhone');
    check(await ip.evaluate(() => /iPhone/.test(document.querySelector('.p3d-inst h3').textContent) && !!document.querySelector('.p3d-inst ol .p3d-ico svg')), 'y explica cómo hacerlo con Compartir');
    await shot(ip, 'instalar_iphone.png');
    await ip.click('.p3d-inst [data-a=close]');
    check(await ip.evaluate(() => !document.querySelector('.p3d-inst')), 'y se cierra');
    await wk.close();
  }

  // ---------------------------------------------------------------- 4. sin conexión
  {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    const p = await ctx.newPage();
    watch(p, 'sin conexión');
    await p.goto(PAGE + '?norender=1&rapido=3&sw=1');
    await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada');
    // lo guarda todo (la página se lo pasa al registrarlo)
    await waitFor(p, async () => {
      if (!navigator.serviceWorker.controller) return false;
      const c = await caches.open('wp-juego-v11'); const k = (await c.keys()).map((r) => r.url);
      return k.filter((u) => u.endsWith('.glb')).length >= 6 && k.some((u) => /jsqr\.js$/.test(u)) && k.some((u) => /woodpetankers-juego\.html$/.test(u));
    }, null, 60000, 'el juego guardado');
    const keys = await p.evaluate(async () => (await (await caches.open('wp-juego-v11')).keys()).map((r) => new URL(r.url).pathname));
    check(true, `guardados ${keys.length} ficheros (${keys.filter((u) => u.endsWith('.glb')).length} jugadores 3D)`);
    check(!keys.some((u) => /index\.html|carta|politica/.test(u)), 'solo el juego: nada del resto de la web');
    await ctx.setOffline(true);
    await p.reload();
    await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 60000, 'portada sin conexión');
    check(true, 'sin conexión, el juego carga');
    await p.click('[data-act=play]');
    await p.click('[data-act=pick]');
    await p.click('[data-act=go]');
    let n = 0;
    for (let i = 0; i < 200 && n < 2; i++) { if (await throwIfMine(p)) n++; await sleep(200); }
    check(n === 2, 'y se juega');
    // en red sin internet: crear partida avisa; los QR sí se pueden usar
    await p.evaluate(() => window.__p3d.screenTitle ? 0 : 0);
    await p.goto(PAGE + '?norender=1&sw=1').catch(() => {});
    await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 60000, 'portada sin conexión (2)');
    await p.click('[data-act=two]'); await p.click('[data-mode=juntos]');
    await waitFor(p, () => document.querySelector('[data-a=host]'), null, 5000, 'Juntos');
    await p.click('[data-a=host]');
    await waitFor(p, () => { const b = document.querySelector('.p3d-qrbox[data-text]'); return b && b.querySelector('canvas, img, svg'); }, null, 30000, 'QR sin conexión');
    check(await p.evaluate(() => /^WPT/.test(document.querySelector('.p3d-qrbox').dataset.text) && !!document.querySelector('.p3d-cam')),
      'sin internet, «Juntos → Crear partida» pasa sola a los dos QR (el suyo y la cámara para el del otro)');
    await shot(p, 'offline_qr.png');
    await ctx.close();
  }
} catch (e) {
  ok = false;
  console.log('  FAIL ' + e.message);
}
for (const e of errors) console.log('  ERROR ' + e);
if (errors.length) ok = false;
console.log(ok ? `LOCAL OK (${((Date.now() - t0) / 1000).toFixed(0)} s)` : 'LOCAL FALLA');
await browser.close(); server.close();
process.exit(ok ? 0 : 1);
