// El emparejamiento con los servidores de verdad (necesita internet): dos navegadores, «Por internet», uno crea la
// partida (visible para todos) y el otro la encuentra en «Partidas abiertas» y entra; después se juntan por código.
//  - permitido: la web se sirve en http://127.0.0.1:8765, que el servidor del juego (Cloudflare) tiene entre sus webs
//    permitidas: se usa ese servidor, con su lista de partidas abiertas y su TURN;
//  - rechazado: la web se sirve como https://woodpeckers.test (Playwright la da desde el disco), que el servidor no
//    atiende (403 sin CORS, como woodpeckers.es mientras no se añada): el juego lo nota y vuelve solo al servidor público
//    de PeerJS (sin lista de internet).
// uso: node prueba_servidor.mjs permitido|rechazado [es|ca]   (con playwright al lado o GAME_ROOT=<la web>)
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.GAME_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOW = process.argv[2] || 'permitido';
const LANG = process.argv[3] || 'es';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => server.listen(HOW === 'permitido' ? 8765 : 0, '127.0.0.1', r));
const BASE = HOW === 'permitido' ? `http://127.0.0.1:${server.address().port}/` : 'https://woodpeckers.test/';
const PAGE = `${BASE}${LANG === 'ca' ? 'ca/' : ''}woodpetankers-juego.html`;
const url = (who) => `${PAGE}?norender=1&netdebug=1&lankey=casa-${who}`;

let ok = true;
const check = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) ok = false; return c; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(p, fn, arg, ms = 60000, what = 'condición') {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await sleep(200); }
  throw new Error('tiempo agotado: ' + what);
}
const browser = await chromium.launch();
const pages = [];
for (let i = 0; i < 2; i++) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  if (HOW !== 'permitido') await ctx.route('https://woodpeckers.test/**', (route) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  pages.push(await ctx.newPage());
}
const [host, guest] = pages;
const errors = [];
for (const [p, n] of [[host, 'anfitrión'], [guest, 'invitado']]) {
  p.on('pageerror', (e) => errors.push(`${n} ${e.message}`));
  p.on('console', (m) => { if (process.env.NETLOG && /\[net\]/.test(m.text())) console.log(`  (${n} ${m.text()})`); });
}
const own = HOW === 'permitido';
try {
  await Promise.all([host.goto(url('a')), guest.goto(url('b'))]);
  await Promise.all(pages.map((p) => waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada')));
  for (const p of pages) { await p.click('[data-act=two]'); await p.click('[data-mode=internet]'); }
  await Promise.all(pages.map((p) => waitFor(p, () => window.__p3dNet.server.checked, null, 15000, 'servidor elegido')));
  const st = await host.evaluate(() => ({ ...window.__p3dNet.server }));
  check(st.own === own, own ? 'esta web está permitida: se usa el servidor del juego en Cloudflare' : 'esta web no está permitida: el juego vuelve solo al servidor de PeerJS');
  if (!own) await waitFor(guest, () => /código|codi/.test(document.querySelector('[data-k=list]').textContent), null, 15000, 'aviso de la lista: solo las de la WiFi');
  await host.fill('[data-k=name]', 'Prueba');
  await host.click('[data-a=host]');
  await waitFor(host, () => /^\d{4}$/.test(document.querySelector('[data-k=code]').textContent), null, 30000, 'código');
  const code = await host.evaluate(() => document.querySelector('[data-k=code]').textContent);
  check(true, `sala ${code}`);
  if (own) {
    await waitFor(guest, (c) => document.querySelector(`.p3d-found-game[data-code="${c}"]`), code, 20000, 'partida en la lista de internet');
    const label = await guest.evaluate((c) => document.querySelector(`.p3d-found-game[data-code="${c}"]`).textContent, code);
    check(/Prueba/.test(label), `sale en «Partidas abiertas» de internet: «${label}»`);
    await guest.click(`.p3d-found-game[data-code="${code}"]`);
  } else {
    check(await guest.evaluate(() => !document.querySelector('.p3d-found-game')), 'sin lista de internet (PeerJS no la tiene); se entra con el código');
    check(await host.evaluate(() => document.querySelector('.p3d-vis').hidden && /Unirse con código|Uneix-te amb codi/.test(document.querySelector('[data-k=msg]').textContent)),
      'en la sala no sale «Visible para» y la ayuda dice que entren con el código');
    await guest.click('[data-a=join]');
    await guest.fill('#p3dCodeIn', code);
  }
  await Promise.all(pages.map((p) => waitFor(p, () => window.__p3d.G.phase === 'select' && window.__p3d.ON.net && window.__p3d.ON.net.open, null, 45000, 'conectados')));
  const via = await host.evaluate(() => (window.__p3d.ON.net.relayed ? 'por el relé' : 'directa'));
  check(true, `conectados (conexión ${via})`);
} catch (e) { check(false, e.message); }
if (errors.length) { check(false, 'errores en la página'); console.log(errors.join('\n')); }
for (const p of pages) await p.evaluate(() => window.__p3d.leaveOnline && window.__p3d.ON.net && window.__p3d.leaveOnline()).catch(() => {});
await sleep(500);
await browser.close(); server.close();
console.log(ok ? 'SERVIDOR OK' : 'SERVIDOR FALLA');
process.exit(ok ? 0 : 1);
