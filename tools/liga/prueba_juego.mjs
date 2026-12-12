// Prueba del juego con el servidor de la liga (js/petanca3d/liga.js + main.js contra worker.js), en local.
//  1. portada: «Reto del día», «Clasificación» y «Logros»; sin apodo, la clasificación invita a ponerse uno;
//  2. mi perfil: poner apodo (y que no deje coger uno ya cogido);
//  3. reto del día: el mismo escenario en dos móviles (boliche y dos bolas del rival), tres bolas, la marca al servidor,
//     los intentos que quedan; y un intento a medias (recargar) cuenta como sin marca;
//  4. contra la máquina: al acabar, la racha y la bola más cerca entran en la clasificación; logros (primera, fanny,
//     sin miedo) con su aviso;
//  5. liga online: dos móviles con el mismo resultado → confirmada, puntos que suben y bajan, división; la clasificación
//     de la liga con los dos, la ficha de un jugador;
//  6. compartir: la imagen (1080 × 1350) va a navigator.share; sin él, se descarga;
//  7. el perfil a otro móvil (código) y borrarlo;
//  8. sin servidor: el juego sigue y la clasificación lo dice.
// uso: LIGA=http://127.0.0.1:8787 SITE=http://127.0.0.1:8765 node tools/liga/prueba_juego.mjs [carpeta de capturas]
// (el servidor, con «wrangler dev --local» y las tablas de schema.sql; la web, con cualquier servidor estático; playwright al lado)
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path';

const LIGA = process.env.LIGA || 'http://127.0.0.1:8787';
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const OUT = process.argv[2] || '.';
fs.mkdirSync(OUT, { recursive: true });
const PAGE = (lang = 'es', extra = '') => `${SITE}/${lang === 'ca' ? 'ca/' : ''}woodpetankers-juego.html?norender=1&rapido=3&liga=${encodeURIComponent(LIGA)}${extra}`;

let ok = true;
const errors = [];
const check = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) ok = false; return c; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const watch = (p, n) => {
  p.on('pageerror', (e) => errors.push(`${n} PAGEERROR ${e.message}\n${e.stack}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource|net::|cloudflareinsights/i.test(m.text())) errors.push(`${n} ${m.text()}`); });
};
async function waitFor(p, fn, arg, ms = 30000, what = 'condición') {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await sleep(150); }
  throw new Error('tiempo agotado: ' + what);
}
const shot = async (p, name) => { await p.evaluate(() => window.__p3d.render()).catch(() => {}); await p.screenshot({ path: path.join(OUT, name) }).catch(() => {}); };
const api = async (ruta) => (await fetch(LIGA + ruta)).json();
async function open(ctx, n, lang = 'es', extra = '') {
  const p = await ctx.newPage(); watch(p, n);
  await p.goto(PAGE(lang, extra));
  await waitFor(p, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada (' + n + ')');
  return p;
}
async function setNick(p, nick) {
  if (!(await p.$('.lg-profile'))) await p.click('[data-act=profile]');
  await p.waitForSelector('.lg-profile');
  await p.evaluate(() => { document.querySelector('.lg-nick-msg').textContent = ''; });
  await p.fill('.lg-nick input', nick);
  await p.click('.lg-nick button[type=submit]');
  await waitFor(p, () => { const m = document.querySelector('.lg-nick-msg'); return m && m.textContent && !/Cargando|Carregant/.test(m.textContent); }, null, 15000, 'guardar apodo');
  return p.evaluate(() => document.querySelector('.lg-nick-msg').textContent);
}
const closePanel = (p) => p.evaluate(() => window.__p3d.Liga.closePanel());
// tira el que tiene el turno (con el toque de verdad: arrastrar y soltar)
async function throwOnce(p) {
  await waitFor(p, () => ['aim', 'end'].includes(window.__p3d.G.phase), null, 30000, 'turno');
  if (await p.evaluate(() => window.__p3d.G.phase === 'end')) return false;
  await p.evaluate(() => { const { G } = window.__p3d; G.aim.ang += (Math.random() - 0.5) * 0.02; window.__p3d.playerThrow(); });
  await sleep(260);
  await p.evaluate(() => window.__p3d.touchStop(false));
  await waitFor(p, () => !['throw', 'sim', 'aim'].includes(window.__p3d.G.phase) || window.__p3d.G.phase === 'aim' && window.__p3d.G.left.p < 3, null, 30000, 'tirada');
  return true;
}

const browser = await chromium.launch();
try {
  // ---------------------------------------------------------------- 1 y 2. portada y apodo
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const a = await open(ctxA, 'A');
  check(await p$(a, '[data-act=reto]') && await p$(a, '[data-act=ranking]') && await p$(a, '[data-act=profile]'), 'portada: reto del día, clasificación y logros');
  await shot(a, 'portada.png');
  await a.click('[data-act=ranking]');
  await a.waitForSelector('.lg-rank');
  check(await a.evaluate(() => !!document.querySelector('.lg-me-empty')), 'sin apodo, la clasificación invita a ponerse uno');
  await waitFor(a, () => !/Cargando/.test(document.querySelector('[data-k=list]').textContent), null, 10000, 'tabla');
  check(await a.evaluate(() => /Todavía no hay nadie/.test(document.querySelector('[data-k=list]').textContent)), 'tabla vacía: «Todavía no hay nadie»');
  await closePanel(a);
  const nickA = 'Ana' + Date.now().toString(36).slice(-4);
  check(/guardado/.test(await setNick(a, nickA)), 'mi perfil: apodo guardado (' + nickA + ')');
  const idA = await a.evaluate(() => window.__p3d.Liga.ident().id);
  check((await api('/jugador/' + idA)).jugador?.apodo === nickA, 'el servidor tiene el apodo');
  await shot(a, 'perfil.png');
  await closePanel(a);

  const ctxB = await browser.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const b = await open(ctxB, 'B');
  check(/ya lo tiene/.test(await setNick(b, nickA.toUpperCase())), 'otro móvil no puede coger el mismo apodo (ni en mayúsculas)');
  const nickB = 'Bea' + Date.now().toString(36).slice(-4);
  check(/guardado/.test(await setNick(b, nickB)), 'el segundo apodo, guardado (' + nickB + ')');
  const idB = await b.evaluate(() => window.__p3d.Liga.ident().id);
  await closePanel(b);

  // ---------------------------------------------------------------- 3. reto del día
  const toReto = async (p, who = 'juan') => {
    await p.click('[data-act=reto]');
    await waitFor(p, () => window.__p3d.G.phase === 'select', null, 5000, 'elegir (reto)');
    await p.click(`.p3d-card[data-id=${who}]`); await p.click('[data-act=pick]');
    await waitFor(p, () => window.__p3d.G.phase === 'retoIntro', null, 8000, 'presentación del reto');
  };
  const scene = (p) => p.evaluate(() => window.__p3d.G.balls.map((x) => `${x.team}:${x.pos.x.toFixed(3)},${x.pos.z.toFixed(3)}:${x.state}`).join(' '));
  await toReto(a, 'juan'); await toReto(b, 'pilar');
  const sa = await scene(a), sb = await scene(b);
  check(sa === sb && sa.split(' ').length === 3 && (sa.match(/c:/g) || []).length === 2 && /^j:/.test(sa), 'el mismo escenario en los dos móviles (boliche y dos bolas del rival): ' + sa);
  check(await a.evaluate(() => /3 intentos/.test(document.querySelector('.p3d-reto-tries').textContent)), 'quedan 3 intentos');
  await shot(a, 'reto_intro.png'); await shot(b, 'reto_intro_movil.png');
  await a.click('[data-act=retoGo]');
  let n = 0;
  for (let i = 0; i < 3; i++) if (await throwOnce(a)) n++;
  await waitFor(a, () => window.__p3d.G.phase === 'end', null, 30000, 'fin del reto');
  await waitFor(a, () => !!document.querySelector('.p3d-reto-end [data-act="ranking-reto"]') || /sin marca|Sin marca/i.test(document.querySelector('.p3d-reto-mark').textContent), null, 15000, 'la marca, en el servidor');
  const markA = await a.evaluate(() => window.__p3d.RETO.last);
  check(n === 3 && markA, `reto: ${n} bolas, marca ${markA.cm === null ? 'sin marca' : markA.cm + ' cm'}${markA.pos ? ', ' + markA.pos + 'º de ' + markA.total : ''}`);
  const estA = await api(`/reto/estado?id=${idA}&dia=${await a.evaluate(() => window.__p3d.Liga.hoy())}`);
  check(estA.intentos === 1 && estA.restantes === 2, 'el servidor cuenta 1 intento (quedan 2)');
  check(await a.evaluate(() => /quedan 2 intentos/.test(document.querySelector('.p3d-reto-tries').textContent)), 'la pantalla dice que quedan 2');
  await shot(a, 'reto_fin.png');
  // un intento a medias: se lanza una bola y se recarga → cuenta como sin marca
  await b.click('[data-act=retoGo]');
  await throwOnce(b);
  await b.reload();
  await waitFor(b, () => window.__p3d && window.__p3d.G.phase === 'title', null, 60000, 'portada (B, tras recargar)');
  await toReto(b, 'pilar');
  await waitFor(b, () => /quedan 2 intentos/.test(document.querySelector('.p3d-reto-tries')?.textContent || ''), null, 10000, 'el intento a medias cuenta');
  const estB = await api(`/reto/estado?id=${idB}&dia=${await b.evaluate(() => window.__p3d.Liga.hoy())}`);
  check(estB.intentos === 1, 'el intento a medias llega al servidor como sin marca');
  const tablaReto = await api('/clasificacion?tabla=reto&dia=' + await a.evaluate(() => window.__p3d.Liga.hoy()));
  check(tablaReto.total === 2 && tablaReto.filas[0].id === (markA.cm === null ? tablaReto.filas[0].id : idA), 'clasificación del reto: los dos, con la mejor marca arriba');
  await a.click('[data-act=title]'); await waitFor(a, () => window.__p3d.G.phase === 'title', null, 5000, 'portada (A)');
  await b.evaluate(() => window.__p3d.screenSetup && 0); await b.click('[data-act=select]').catch(() => {});

  // ---------------------------------------------------------------- 4. contra la máquina (el final, forzado)
  await a.evaluate(() => {
    const { G, startMatch } = window.__p3d;
    G.mode = 'cpu'; G.me = 'p'; G.pid = 'jose'; G.diff = 'hard'; G.target = 7; startMatch();
  });
  await waitFor(a, () => ['jack', 'aim', 'sim', 'throw'].includes(window.__p3d.G.phase), null, 15000, 'partida contra la máquina');
  await a.evaluate(() => { const { G, screenEnd } = window.__p3d; G.run++; G.score = { p: 7, c: 0 }; G.stats.p.carreaux = 1; G.stats.p.best = 0.008; screenEnd(); });
  await waitFor(a, () => /º de/.test(document.querySelector('#endRank')?.textContent || ''), null, 15000, 'posiciones al acabar');
  const endTxt = await a.evaluate(() => document.querySelector('#endRank').textContent);
  check(/Racha en Difícil: 1º de 1/.test(endTxt) && /Bola más cerca del mes: 1º de 1/.test(endTxt), 'al acabar: ' + endTxt.replace(/\s+/g, ' '));
  const lg = await a.evaluate(() => window.__p3d.Liga.logros().got);
  check(['primera', 'fanny', 'dificil', 'carreau', 'cm1', 'reto'].every((k) => lg[k]), 'logros: primera, fanny, sin miedo, carreau, al milímetro y reto: ' + Object.keys(lg).join(', '));
  await waitFor(a, () => document.querySelector('.lg-ach-pop.show'), null, 5000, 'aviso de logro');
  await shot(a, 'fin_cpu_logro.png');
  const rachas = await api('/clasificacion?tabla=racha&dif=hard&periodo=siempre');
  check(rachas.filas[0]?.apodo === nickA && rachas.filas[0].valor === 1, 'tabla de rachas en Difícil: ' + nickA + ' con 1');
  await a.click('#endRank button');
  await waitFor(a, () => document.querySelector('.lg-rank [data-tab=racha][aria-selected=true]') && document.querySelector('[data-f=racha][data-v=hard][aria-pressed=true]') && document.querySelector('.lg-row.is-me'), null, 10000, 'la tabla de la racha desde el final');
  check(true, 'desde el final se abre la tabla de rachas en Difícil, con mi fila marcada');
  await shot(a, 'tabla_rachas.png');
  await closePanel(a);

  // ---------------------------------------------------------------- 5. liga online (el final de una partida en red, forzado en los dos móviles)
  const partida = await a.evaluate(() => window.__p3d.Liga.nuevaPartida());
  const ligaEnd = (p, me, rivalId, rivalNick, score) => p.evaluate(({ me, rivalId, rivalNick, score, partida }) => {
    const { G, ON, screenEnd } = window.__p3d;
    G.run++; G.mode = 'online'; G.me = me; G.pid = 'juan'; G.cid = 'ramon'; G.target = 13; G.series = { p: 0, c: 0 };
    G.score = score; G.stats = { p: { carreaux: 2, best: 0.03, menes: 4 }, c: { carreaux: 0, best: 0.05, menes: 2 } };
    G.ligaMatch = partida; G.ligaState = null; G.maxDef = { p: 0, c: 6 };
    ON.ligaRival = { id: rivalId, apodo: rivalNick, elo: 1000, division: 'barrio' };
    screenEnd();
  }, { me, rivalId, rivalNick, score, partida });
  await ligaEnd(a, 'p', idB, nickB, { p: 13, c: 9 });
  await waitFor(a, () => /Esperando/.test(document.querySelector('#ligaBox')?.textContent || ''), null, 10000, 'A espera a B');
  check(true, 'A manda el resultado y espera a que lo confirme B');
  await shot(a, 'liga_esperando.png');
  await ligaEnd(b, 'c', idA, nickA, { p: 13, c: 9 });
  await waitFor(b, () => document.querySelector('#ligaBox.is-done'), null, 15000, 'B: confirmada');
  await waitFor(a, () => document.querySelector('#ligaBox.is-done'), null, 15000, 'A: confirmada');
  await sleep(1600);   // (el contador de puntos llega a su valor)
  const ra = await a.evaluate(() => window.__p3d.G.ligaState[1]), rb = await b.evaluate(() => window.__p3d.G.ligaState[1]);
  check(ra.delta > 0 && rb.delta < 0 && ra.delta === -rb.delta && ra.elo === 1000 + ra.delta, `liga: A ${ra.eloAntes} → ${ra.elo} (+${ra.delta}), B ${rb.eloAntes} → ${rb.elo} (${rb.delta})`);
  check(await a.evaluate((e) => document.querySelector('#ligaBox [data-k=elo]').textContent === String(e), ra.elo), 'el contador de puntos llega a ' + ra.elo);
  check(await a.evaluate(() => /Contra .+: 1–0/.test(document.querySelector('#ligaBox').textContent)), 'el cara a cara: 1–0');
  check(!!(await a.evaluate(() => window.__p3d.Liga.logros().got.liga1)) && !!(await b.evaluate(() => window.__p3d.Liga.logros().got.liga1)), 'logro «debut en la liga» en los dos');
  check(!!(await b.evaluate(() => window.__p3d.Liga.logros().got.remontada)) === false && !!(await a.evaluate(() => window.__p3d.Liga.logros().got.remontada)) === false, 'sin remontada (A no fue perdiendo de 5)');
  await shot(a, 'liga_confirmada.png'); await shot(b, 'liga_confirmada_movil.png');
  // la misma partida otra vez no suma dos veces
  const again = await fetch(LIGA + '/liga/partida/' + partida + '?id=' + idA).then((r) => r.json());
  check(again.estado === 'confirmada' && again.resultado.elo === ra.elo, 'la partida queda confirmada una sola vez');
  // clasificación de la liga
  await a.evaluate(() => window.__p3d.screenTitle());
  await waitFor(a, () => window.__p3d.G.phase === 'title', null, 5000, 'portada');
  await a.click('[data-act=ranking]');
  await a.click('[data-tab=liga]');
  await waitFor(a, () => document.querySelectorAll('.lg-row').length === 2, null, 10000, 'tabla de la liga');
  const rows = await a.evaluate(() => [...document.querySelectorAll('.lg-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
  check(rows[0].includes(nickA) && rows[0].includes('Tú') && rows[1].includes(nickB), 'tabla de la liga: ' + rows.join(' | '));
  await shot(a, 'tabla_liga.png');
  await a.click('.lg-row:nth-child(2)');
  await waitFor(a, () => document.querySelector('.lg-player .lg-card'), null, 10000, 'ficha del rival');
  check(await a.evaluate((n) => document.querySelector('.lg-card h2').textContent === n && /13–9|9–13/.test(document.querySelector('.lg-games').textContent), nickB), 'la ficha del rival: apodo, división y la partida');
  await shot(a, 'ficha.png');
  await a.click('[data-lg=back]');
  await waitFor(a, () => document.querySelector('.lg-rank'), null, 5000, 'volver a la tabla');
  await closePanel(a);
  // mes
  const mes = await api('/clasificacion?tabla=ligames');
  check(mes.filas[0].id === idA && mes.filas[0].valor === ra.delta, 'tabla del mes: A con +' + ra.delta);

  // ---------------------------------------------------------------- 6. compartir
  await a.evaluate(() => { window.__shared = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = { n: d.files && d.files.length, type: d.files && d.files[0].type, size: d.files && d.files[0].size, text: d.text, url: d.url }; }; });
  await ligaEnd(a, 'p', idB, nickB, { p: 13, c: 9 });   // (la misma partida: ya confirmada, se pinta sin volver a contar)
  await waitFor(a, () => document.querySelector('#ligaBox.is-done'), null, 15000, 'la liga otra vez');
  await a.click('[data-act=share]');
  await waitFor(a, () => window.__shared, null, 10000, 'compartir');
  const sh = await a.evaluate(() => window.__shared);
  check(sh.n === 1 && sh.type === 'image/png' && sh.size > 30000 && /woodpeckers\.es/.test(sh.url), `compartir: una imagen PNG de ${Math.round(sh.size / 1024)} KB y el enlace al juego`);
  // la imagen, para verla
  const png = await a.evaluate(async () => {
    const orig = HTMLCanvasElement.prototype.toBlob; let data = null;
    HTMLCanvasElement.prototype.toBlob = function (cb, t) { data = this.toDataURL('image/png'); return orig.call(this, cb, t); };
    navigator.share = async () => {}; document.querySelector('[data-act=share]').click();
    for (let i = 0; i < 50 && !data; i++) await new Promise((r) => setTimeout(r, 100));
    HTMLCanvasElement.prototype.toBlob = orig; return data;
  });
  if (png) fs.writeFileSync(path.join(OUT, 'compartir.png'), Buffer.from(png.split(',')[1], 'base64'));
  // sin navigator.share: se descarga
  const ctxC = await browser.newContext({ viewport: { width: 1280, height: 760 }, acceptDownloads: true });
  const c = await open(ctxC, 'C');
  await c.evaluate(() => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; navigator.share = undefined; navigator.canShare = undefined; });
  await c.evaluate(() => { const { G, startMatch } = window.__p3d; G.mode = 'cpu'; G.pid = 'elio'; G.diff = 'easy'; G.target = 7; startMatch(); });
  await waitFor(c, () => ['jack', 'aim', 'sim', 'throw'].includes(window.__p3d.G.phase), null, 15000, 'partida (C)');
  await c.evaluate(() => { const { G, screenEnd } = window.__p3d; G.run++; G.score = { p: 3, c: 7 }; screenEnd(); });
  const [dl] = await Promise.all([c.waitForEvent('download', { timeout: 10000 }), c.click('[data-act=share]')]);
  check(dl.suggestedFilename() === 'woodpetankers.png', 'sin «compartir» en el navegador, la imagen se descarga');
  check(await c.evaluate(() => /apodo/.test(document.querySelector('#endRank')?.textContent || '')), 'sin apodo, el final invita a ponerse uno (y no envía nada)');

  // ---------------------------------------------------------------- 7. el perfil a otro móvil y borrarlo
  const code = await a.evaluate(() => { const { id, clave } = window.__p3d.Liga.ident(); return id + clave; });
  await c.evaluate(() => window.__p3d.screenTitle());
  await waitFor(c, () => window.__p3d.G.phase === 'title', null, 5000, 'portada (C)');
  await c.click('[data-act=profile]'); await c.waitForSelector('.lg-profile');
  await c.evaluate(() => document.querySelectorAll('.lg-more')[0].open = true);
  await c.fill('.lg-import input', code.match(/.{8}/g).join('-'));
  await c.click('.lg-import button');
  await waitFor(c, () => /recuperado/.test(document.querySelector('.lg-nick-msg')?.textContent || '') || document.querySelector('.lg-nick input')?.value.length > 0, null, 10000, 'código');
  check(await c.evaluate(() => window.__p3d.Liga.apodo()) === nickA && await c.evaluate(() => window.__p3d.Liga.ident().id) === idA, 'con el código, el otro móvil juega con el perfil de A');
  await closePanel(c);
  await b.evaluate(() => window.__p3d.screenTitle());
  await waitFor(b, () => window.__p3d.G.phase === 'title', null, 5000, 'portada (B)');
  await b.click('[data-act=profile]'); await b.waitForSelector('.lg-profile');
  await b.evaluate(() => document.querySelectorAll('.lg-more')[1].open = true);
  await b.click('[data-lg=del]'); await b.click('[data-lg=del]');
  await waitFor(b, () => /borrado/.test(document.querySelector('.lg-nick-msg').textContent), null, 10000, 'borrar');
  const gone = await fetch(LIGA + '/jugador/' + idB);
  check(gone.status === 404, 'el perfil de B ya no está en el servidor');
  const fichaA = (await api('/jugador/' + idA)).jugador;
  check(fichaA.ultimas[0].rival.apodo === null, 'en la ficha de A, la partida queda contra un «jugador retirado»');
  await closePanel(b);

  // ---------------------------------------------------------------- 8. en catalán y sin servidor
  const ctxD = await browser.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true });
  const d = await ctxD.newPage(); watch(d, 'D');
  await d.goto(`${SITE}/ca/woodpetankers-juego.html?norender=1&liga=${encodeURIComponent('http://127.0.0.1:9')}`);
  await waitFor(d, () => window.__p3d && window.__p3d.G.phase === 'title', null, 120000, 'portada (ca)');
  check(await d.evaluate(() => /Repte del dia/.test(document.querySelector('[data-act=reto]').textContent) && /Classificació/.test(document.querySelector('[data-act=ranking]').textContent)), 'en catalán: «Repte del dia» y «Classificació»');
  await d.click('[data-act=ranking]');
  await waitFor(d, () => /no està disponible/.test(document.querySelector('[data-k=list]').textContent), null, 15000, 'sin servidor');
  check(true, 'sin servidor, la classificació ho diu');
  await shot(d, 'ca_sin_servidor.png');
} catch (e) {
  check(false, 'excepción: ' + e.message);
} finally {
  await browser.close();
}
async function p$(p, sel) { return !!(await p.$(sel)); }
if (errors.length) { console.log('\nErrores en las páginas:\n' + errors.join('\n')); ok = false; }
console.log(ok ? '\nJUEGO + LIGA OK' : '\nHAY FALLOS');
process.exit(ok ? 0 : 1);
