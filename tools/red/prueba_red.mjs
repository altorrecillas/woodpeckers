// Woodpetanker's en red, de punta a punta, con dos «móviles» (dos navegadores con su propio almacenamiento) que se
// presentan a través de un servidor de códigos de mentira (mocksignal.mjs, sin internet), como lo haría la gente:
//  - «Por internet»: uno crea la partida; el otro se la encuentra sola en la lista de partidas abiertas, por la
//    «WiFi» (wifi) o por la lista del servidor (inet; con «Solo con código» desaparece de la lista y vuelve con
//    «Todos»), o escribe el código (code); rele: como code, pero la conexión directa no se puede abrir y la partida va
//    por el relé del servidor;
//  - «Juntos»: el otro lee el QR del que crea la partida, que es un enlace al juego (link), o abre ese enlace con la
//    cámara de fotos (enlace); sin servidor, los dos QR, cada uno lee el del otro (qr). La cámara de cada lado se
//    sustituye por el texto del QR del otro;
//  - cada uno elige jugador y ve lo que mira el otro; no se puede elegir el que ya tiene el rival; el anfitrión
//    cambia los puntos y el otro lo ve; ¡A la pista! en los dos;
//  - la partida entera: cada móvil lanza en su turno (con el toque de verdad) y, cada vez que las bolas se paran,
//    las de los dos móviles están en el mismo sitio; cuánto se separan las dos copias de cada tirada;
//  - a media partida se corta la conexión del que se une: vuelve solo y la partida sigue donde estaba;
//  - el final en los dos (el mismo marcador; nadie pasa de los puntos), la revancha (los dos pulsan) y otra partida;
//  - el que se une sale: al anfitrión se le avisa y sigue contra la máquina.
// uso: node prueba_red.mjs [carpeta de capturas] [wifi|inet|code|rele|link|enlace|qr] [chromium|webkit (el que se une)] [es|ca]
// (con playwright junto a este fichero, o en una carpeta con node_modules/playwright y GAME_ROOT=<la web>)
import { chromium, webkit } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';
import { mockSignal } from './mocksignal.mjs';

const ROOT = process.env.GAME_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = process.argv[2] || '.';
const HOW = process.argv[3] || 'wifi';
const ENGINE = process.argv[4] || 'chromium';
const LANG = process.argv[5] || 'es';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f.endsWith('/') ? f + 'index.html' : f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sig = await mockSignal();
const PAGE = `http://127.0.0.1:${server.address().port}/${LANG === 'ca' ? 'ca/' : ''}woodpetankers-juego.html`;
// (la «WiFi» de cada móvil: la misma solo en wifi; en las demás, cada uno en la suya, como desde casas distintas)
const urlFor = (who) => `${PAGE}?norender=1&rapido=3&netdebug=1&lankey=${HOW === 'wifi' ? 'testnet' : 'casa-' + who}&sig=${encodeURIComponent(HOW === 'qr' ? 'ws://127.0.0.1:9/none' : sig.url)}`;
const KIND = ['link', 'enlace', 'qr'].includes(HOW) ? 'juntos' : 'internet';

const errors = [];
let ok = true;
const check = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) ok = false; return c; };
const watch = (p, n) => {
  p.on('pageerror', (e) => errors.push(`${n} PAGEERROR ${e.message}\n${e.stack}`));
  p.on('console', (m) => {
    const t = m.text();
    if (process.env.NETLOG && t.startsWith('[net]')) console.log(`  (${n} ${t})`);
    if (m.type() === 'error' && !/404|ERR_CONNECTION_REFUSED|WebSocket|Failed to load resource|ERR_NAME|net::/.test(t)) errors.push(`${n} ${t}`);
  });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(p, fn, arg, ms = 60000, what = 'condición') {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await sleep(150); }
  throw new Error('tiempo agotado: ' + what);
}
const shot = async (p, name) => { await p.evaluate(() => window.__p3d.render()).catch(() => {}); await p.screenshot({ path: path.join(OUT, name) }).catch(() => {}); };
const st = (p) => p.evaluate(() => {
  const { G, ON } = window.__p3d;
  return { phase: G.phase, mode: G.mode, me: G.me, score: { ...G.score }, mene: G.mene, left: { ...G.left }, current: G.current, throwN: G.throwN, target: G.target,
    pid: G.pid, cid: G.cid, series: { ...G.series }, open: !!(ON.net && ON.net.open), q: ON.q.length, dev: ON.dev.slice(),
    balls: G.balls.map((b) => [b.isJack ? 'j' : b.team, b.pos.x, b.pos.z, b.state, !!b.fix]) };
});

const browserH = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const browserG = ENGINE === 'webkit' ? await webkit.launch() : browserH;
const vp = { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 };
const host = await (await browserH.newContext(vp)).newPage();
const guest = await (await browserG.newContext(vp)).newPage();
watch(host, 'anfitrión'); watch(guest, 'invitado');
// rele: sin conexión directa posible (ni una dirección que dar al otro): solo queda el relé del servidor
if (HOW === 'rele') for (const p of [host, guest]) await p.addInitScript(() => {
  const R = window.RTCPeerConnection;
  window.RTCPeerConnection = function (cfg) { return new R({ ...(cfg || {}), iceServers: [], iceTransportPolicy: 'relay' }); };
  window.RTCPeerConnection.prototype = R.prototype;
});
const both = [host, guest];
const t0 = Date.now();
try {
  await Promise.all([host.goto(urlFor('a')), guest.goto(urlFor('b'))]);
  await Promise.all(both.map((p) => waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada')));
  console.log(`cargados en ${((Date.now() - t0) / 1000).toFixed(1)} s (${ENGINE}, ${HOW}, ${LANG})`);

  // ---------------------------------------------------------------- juntarse
  const listed = (p, c) => p.evaluate((c) => !!document.querySelector(`.p3d-found-game[data-code="${c}"]`), c);
  await host.click('[data-act=two]'); await host.click(`[data-mode=${KIND}]`);
  if (HOW !== 'enlace') { await guest.click('[data-act=two]'); await guest.click(`[data-mode=${KIND}]`); }
  if (KIND === 'juntos') {
    await host.click('[data-a=host]');
    await waitFor(host, () => document.querySelector('.p3d-qrbox[data-text]'), null, 30000, 'QR del anfitrión');
    const text = await host.evaluate(() => document.querySelector('.p3d-qrbox').dataset.text);
    await shot(host, 'red_juntos_qr.png');
    if (HOW === 'qr') {
      check(/^WPT/.test(text) && text.length < 200, `sin servidor, los dos QR: el del anfitrión, ${text.length} caracteres, etiqueta WPT`);
      await guest.click('[data-a=scan]');
      // un QR de otro juego: se rechaza con un aviso
      await waitFor(guest, () => window.__p3dNet.net && window.__p3dNet.net.scanner, null, 10000, 'cámara');
      await guest.evaluate(() => window.__p3dNet.feed('PDB1|0.92|o|x|y|z|'));
      await waitFor(guest, () => /Woodpetanker/.test(document.querySelector('[data-k=msg]').textContent), null, 5000, 'QR de otro juego rechazado');
      check(true, 'un QR de otro juego se rechaza con un aviso');
      await guest.evaluate((t) => window.__p3dNet.feed(t), text);
      await waitFor(guest, () => document.querySelector('[data-k=mine]:not([hidden]) .p3d-qrbox[data-text]'), null, 30000, 'QR de respuesta');
      const answer = await guest.evaluate(() => document.querySelector('[data-k=mine] .p3d-qrbox').dataset.text);
      await shot(guest, 'red_qr_invitado.png');
      await host.evaluate((t) => window.__p3dNet.feed(t), answer);
    } else {
      const u = new URL(text), code = u.searchParams.get('unirse');
      check(/^\d{4}$/.test(code) && u.pathname.endsWith('woodpetankers-juego.html') && code === await host.evaluate(() => document.querySelector('[data-k=code]').textContent),
        `el QR de «Juntos» es el enlace del juego con el código (${u.pathname.split('/').slice(-2).join('/')}?unirse=${code})`);
      check(sig.rooms.size === 0, 'la partida de «Juntos» no sale en la lista de internet');
      if (HOW === 'link') {
        await guest.click('[data-a=scan]');
        await waitFor(guest, () => window.__p3dNet.net && window.__p3dNet.net.scanner, null, 10000, 'cámara');
        await guest.evaluate(() => window.__p3dNet.feed('https://example.com/otra-cosa'));
        await sleep(300);
        check(await guest.evaluate(() => !!document.querySelector('.p3d-cam')), 'un QR que no es de una partida no hace nada');
        await guest.evaluate((t) => window.__p3dNet.feed(t), text);
      } else {
        await guest.goto(text);   // (la cámara de fotos del móvil abre el enlace)
        await waitFor(guest, () => !/unirse=/.test(location.search), null, 120000, 'el enlace se quita de la dirección');
        check(true, 'el enlace abre el juego y entra solo en la partida (y se quita de la dirección)');
      }
    }
  } else {
    if (HOW === 'inet') await host.fill('[data-k=name]', 'Rival Uno');
    await host.click('[data-a=host]');
    await waitFor(host, () => /^\d{4}$/.test(document.querySelector('[data-k=code]').textContent), null, 20000, 'código');
    const code = await host.evaluate(() => document.querySelector('[data-k=code]').textContent);
    check(true, `sala ${code}`);
    await shot(host, 'red_sala.png');
    if (HOW === 'wifi' || HOW === 'inet') {
      await waitFor(guest, (c) => document.querySelector(`.p3d-found-game[data-code="${c}"]`), code, 20000, 'partida en la lista');
      const label = await guest.evaluate((c) => document.querySelector(`.p3d-found-game[data-code="${c}"]`).textContent, code);
      check(HOW === 'wifi' ? /WiFi|wifi/.test(label) : /Rival Uno/.test(label) && !/WiFi|wifi/.test(label),
        HOW === 'wifi' ? `la partida sale sola en la lista, marcada «en tu WiFi» («${label}»)` : `la partida sale en la lista de internet con el nombre de quien la crea («${label}»)`);
      await shot(guest, 'red_lista.png');
      if (HOW === 'inet') {
        await host.click('[data-a=vis][data-v="0"]');
        await waitFor(guest, (c) => !document.querySelector(`.p3d-found-game[data-code="${c}"]`), code, 10000, 'privada: fuera de la lista');
        check(true, '«Solo con código»: la partida desaparece de la lista');
        await host.click('[data-a=vis][data-v="1"]');
        await waitFor(guest, (c) => document.querySelector(`.p3d-found-game[data-code="${c}"]`), code, 10000, 'otra vez en la lista');
        check(true, '«Todos»: vuelve a salir');
      }
      await guest.click(`.p3d-found-game[data-code="${code}"]`);
    } else {
      await guest.click('[data-a=join]');
      await guest.fill('#p3dCodeIn', code);
    }
  }
  await Promise.all(both.map((p) => waitFor(p, () => window.__p3d.G.phase === 'select' && window.__p3d.ON.net && window.__p3d.ON.net.open, null, 45000, 'conectados')));
  check(true, 'conectados: los dos en «Elige jugador»');
  {
    const via = await Promise.all(both.map((p) => p.evaluate(() => !!window.__p3d.ON.net.relayed)));
    if (HOW === 'rele') check(via[0] && via[1] && sig.stats.relays >= 1, `sin conexión directa, por el relé del servidor (salas del relé: ${sig.stats.relays})`);
    else check(!via[0] && !via[1] && sig.stats.relays === 0, 'conexión directa entre los dos móviles (sin relé)');
    if (KIND === 'internet' || HOW === 'link' || HOW === 'enlace') check(sig.rooms.size === 0, 'la partida, ya llena, sale de la lista de internet');
  }
  const hs = await st(host), gs = await st(guest);
  check(hs.me === 'p' && gs.me === 'c', 'el que crea la partida lleva las doradas y el otro las plateadas');

  // ---------------------------------------------------------------- elegir jugador
  await guest.click('.p3d-card[data-id=german]');
  await waitFor(host, () => { const t = document.querySelector('.p3d-card[data-id=german] .p3d-card-tag'); return t && !t.hidden && t.classList.contains('soft'); }, null, 5000, 'el anfitrión ve lo que mira el otro');
  check(true, 'el anfitrión ve a quién está mirando el otro');
  await host.click('.p3d-card[data-id=juan]');
  await host.click('[data-act=pick]');
  await waitFor(guest, () => document.querySelector('.p3d-card[data-id=juan]').classList.contains('is-taken'), null, 15000, 'Juan, ocupado');
  await guest.click('.p3d-card[data-id=juan]', { force: true });   // (está marcado como no disponible: se toca igual)
  check((await st(guest)).cid === 'german', 'el que se une no puede elegir al que ya tiene el otro');
  await shot(guest, 'red_elegir.png');
  await guest.click('[data-act=pick]');
  await Promise.all(both.map((p) => waitFor(p, () => window.__p3d.G.phase === 'setup', null, 8000, 'preparar la partida')));
  check(true, 'los dos elegidos: «Prepara la partida» en los dos');
  check(await guest.evaluate(() => !document.querySelector('[data-act=go]') && !!document.querySelector('.p3d-wait-host')), 'el que se une espera a que el anfitrión empiece');
  await host.click('.p3d-seg[data-key=target] button[data-v="13"]');
  await waitFor(guest, () => window.__p3d.G.target === 13, null, 5000, 'los puntos, en el otro');
  await host.click('.p3d-seg[data-key=target] button[data-v="7"]');
  await waitFor(guest, () => window.__p3d.G.target === 7, null, 5000, 'los puntos, en el otro');
  check(true, 'el anfitrión cambia los puntos y el otro lo ve');
  await shot(guest, 'red_preparar.png');
  await host.click('[data-act=go]');
  await Promise.all(both.map((p) => waitFor(p, () => window.__p3d.G.phase === 'vs', null, 8000, 'VS')));
  await shot(guest, 'red_vs.png');
  {
    await sleep(1200);
    const pill = await Promise.all(both.map((p) => p.evaluate(() => { const e = document.querySelector('#p3dNet'); return e && !e.hidden ? e.textContent : ''; })));
    check(pill.every((t) => t && (HOW === 'rele' ? /servidor/.test(t) : !/servidor/.test(t))), `el estado de la conexión, arriba: «${pill.join('» / «')}»`);
  }

  // ---------------------------------------------------------------- la partida
  let compared = 0, diff = 0, cut = false, cutOK = false, turnsH = 0, turnsG = 0, lastCmp = -1, cutAt = 0;
  async function play(stopAt) {
    const tStart = Date.now();
    while (Date.now() - tStart < 900000) {
      const [a, b] = await Promise.all([st(host), st(guest)]);
      if (stopAt && stopAt(a, b)) return [a, b];
      if (a.phase === 'end' && b.phase === 'end') return [a, b];
      // las bolas en el mismo sitio cada vez que los dos esperan un turno con el mismo número de tiradas
      if (a.throwN === b.throwN && ['aim', 'remote'].includes(a.phase) && ['aim', 'remote'].includes(b.phase) && !b.balls.some((x) => x[4]) && a.balls.length === b.balls.length) {
        const d = Math.max(0, ...a.balls.map((x, i) => (x[3] === 'dead' ? 0 : Math.hypot(x[1] - b.balls[i][1], x[2] - b.balls[i][2]))));
        if (lastCmp !== a.throwN) { lastCmp = a.throwN; compared++; if (d > 1e-6) { diff++; console.log(`  (tirada ${a.throwN}: las bolas difieren ${d.toExponential(2)} m)`); } }
      }
      for (const [p, s, n] of [[host, a, 'H'], [guest, b, 'G']]) {
        if (s.phase === 'aim' && s.current === s.me) {
          if (n === 'H') turnsH++; else turnsG++;
          await p.evaluate(() => { const { G } = window.__p3d; G.aim.ang += (Math.random() - 0.5) * 0.04; G.aim.power *= 0.97 + Math.random() * 0.06; window.__p3d.playerThrow(); });
          await sleep(260);
          await p.evaluate(() => window.__p3d.touchStop(false));
        }
        const nb = await p.$('.p3d-next:not(.is-wait)');
        if (nb && (s.phase === 'measure')) await nb.click().catch(() => {});
      }
      // a media partida, se corta la conexión del que se une
      if (!cut && HOW !== 'qr' && b.throwN >= 6 && ['aim', 'remote'].includes(b.phase)) {
        cut = true; cutAt = b.throwN + 1;
        console.log('  (se corta la WiFi del que se une)');
        await guest.evaluate(() => window.__p3d.ON.net.host.link.pc.close());
        await waitFor(guest, () => window.__p3d.ON.net && window.__p3d.ON.net.open && !document.querySelector('.p3d-notice'), null, 60000, 'vuelta tras el corte');
        await sleep(800);
        const [a2, b2] = await Promise.all([st(host), st(guest)]);
        cutOK = a2.score.p === b2.score.p && a2.score.c === b2.score.c && a2.throwN === b2.throwN && a2.balls.length === b2.balls.length;
        check(cutOK, `tras el corte, vuelve solo y la partida sigue igual (tiradas ${a2.throwN}/${b2.throwN}, bolas ${a2.balls.length}/${b2.balls.length}, ${a2.score.p}-${a2.score.c})`);
        await shot(guest, 'red_tras_corte.png');
      }
      await sleep(200);
    }
    throw new Error('la partida no acaba');
  }
  const [hEnd, gEnd] = await play();
  console.log(`  (partida: ${hEnd.score.p}-${hEnd.score.c} en ${hEnd.mene} melés y ${hEnd.throwN} tiradas; turnos: anfitrión ${turnsH}, invitado ${turnsG})`);
  check(compared > 5 && diff === 0, `las bolas, en el mismo sitio en los dos móviles en cada turno (${compared} comparaciones, ${diff} diferencias)`);
  // (idénticas: hasta 0,01 mm, lo que redondea el anfitrión al mandar dónde han quedado; una tirada que se perdió con
  // el corte de la WiFi no cuenta: el otro móvil la vuelve a lanzar)
  const dev = gEnd.dev.filter((x) => !cutAt || x.n !== cutAt), maxDev = Math.max(0, ...dev.map((x) => x.d));
  for (const x of gEnd.dev) if (x.d > 1e-5) console.log(`  (tirada ${x.n}: ${(x.d * 1000).toFixed(3)} mm, fase ${x.ph})`);
  console.log(`  (las dos copias de cada tirada, antes de corregir: ${dev.filter((x) => x.d <= 1e-5).length} de ${dev.length} iguales; la mayor diferencia, ${(maxDev * 1000).toFixed(4)} mm)`);
  check(ENGINE !== 'chromium' || maxDev <= 1e-5, 'con el mismo navegador, las dos copias de cada tirada salen iguales (hasta 0,01 mm)');
  check(hEnd.score.p === gEnd.score.p && hEnd.score.c === gEnd.score.c, `el mismo marcador en los dos: ${hEnd.score.p}-${hEnd.score.c}`);
  check(Math.max(hEnd.score.p, hEnd.score.c) === 7 && Math.min(hEnd.score.p, hEnd.score.c) < 7, 'la partida acaba justo en 7');
  if (HOW !== 'qr') check(cut && cutOK, 'el corte de la WiFi a media partida no la estropea');
  await shot(host, 'red_final_anfitrion.png');
  await shot(guest, 'red_final_invitado.png');

  // ---------------------------------------------------------------- revancha
  await guest.click('[data-act=rematch]');
  await waitFor(host, () => /\S/.test((document.getElementById('readyNote') || {}).textContent || ''), null, 5000, 'aviso de revancha');
  check(true, 'el anfitrión ve que el otro quiere la revancha');
  await host.click('[data-act=rematch]');
  await Promise.all(both.map((p) => waitFor(p, () => ['vs', 'jack', 'throw', 'sim'].includes(window.__p3d.G.phase), null, 10000, 'revancha')));
  const [hr, gr] = await Promise.all([st(host), st(guest)]);
  check(hr.series.p + hr.series.c === 1 && hr.series.p === gr.series.p, `revancha en los dos (partidas ganadas ${hr.series.p}-${hr.series.c})`);

  // ---------------------------------------------------------------- el que se une sale
  await play((a, b) => a.throwN >= 3 && ['aim', 'remote'].includes(a.phase) && ['aim', 'remote'].includes(b.phase));
  if (HOW === 'qr') {
    // con QR no hay servidor por el que volver a encontrarse: si se corta, los dos lo saben y el anfitrión sigue solo
    console.log('  (se corta la conexión del que se une)');
    await guest.evaluate(() => window.__p3d.ON.net.host.link.pc.close());
    await waitFor(guest, () => document.querySelector('.p3d-notice [data-a=quit]'), null, 30000, 'aviso del corte, en el que se une');
    await waitFor(host, () => document.querySelector('.p3d-notice [data-a=cpu]'), null, 30000, 'aviso del corte, en el anfitrión');
    check(true, 'con QR, un corte se avisa en los dos móviles');
    await shot(guest, 'red_qr_corte_invitado.png');
    await guest.click('.p3d-notice [data-a=quit]');
    check(await guest.evaluate(() => window.__p3d.G.phase === 'title' && !window.__p3d.ON.net), 'el que se une vuelve a la portada');
  } else {
    await guest.evaluate(() => window.__p3d.leaveOnline());
    await waitFor(host, () => document.querySelector('.p3d-notice [data-a=cpu]'), null, 10000, 'aviso de salida');
    check(await guest.evaluate(() => window.__p3d.G.phase === 'title'), 'el que sale vuelve a la portada');
  }
  await shot(host, 'red_rival_sale.png');
  await host.click('.p3d-notice [data-a=cpu]');
  const thr = (await st(host)).throwN;
  await play((a) => a.throwN >= thr + 2);
  const hc = await st(host);
  check(hc.mode === 'cpu' && hc.throwN >= thr + 2, 'el anfitrión sigue la partida contra la máquina');
} catch (e) {
  ok = false;
  console.log('  FAIL ' + e.message);
  await shot(host, 'error_anfitrion.png'); await shot(guest, 'error_invitado.png');
  console.log(JSON.stringify(await st(host).catch(() => null)));
  console.log(JSON.stringify(await st(guest).catch(() => null)));
}
for (const e of errors) console.log('  ERROR ' + e);
if (errors.length) ok = false;
console.log(ok ? `RED OK (${((Date.now() - t0) / 1000).toFixed(0)} s)` : 'RED FALLA');
await browserH.close(); if (browserG !== browserH) await browserG.close();
sig.close(); server.close();
process.exit(ok ? 0 : 1);
