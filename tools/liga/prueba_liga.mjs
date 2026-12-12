// Prueba de punta a punta del servidor de la liga (worker.js + D1), en local con wrangler: no toca Cloudflare.
//
//   WRANGLER=/ruta/a/node_modules/wrangler/bin/wrangler.js [WRANGLER_NODE=/ruta/a/node22] node tools/liga/prueba_liga.mjs
//
// WRANGLER: el wrangler.js (o el ejecutable «wrangler») instalado con «npm i wrangler@4» en cualquier carpeta.
// WRANGLER_NODE: el Node con que se ejecuta (wrangler 4 pide Node 22 o más; si no se da, el mismo de la prueba).
// Copia worker.js, schema.sql y wrangler.toml a una carpeta temporal (la base local de D1 vive ahí), crea las tablas,
// arranca «wrangler dev --local» en un puerto libre y prueba todas las rutas. Escribe «ok …» / «FAIL …» y al final
// «LIGA OK» o «LIGA FALLA».
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WRANGLER = process.env.WRANGLER;
if (!WRANGLER) { console.error('Falta WRANGLER (ruta a wrangler.js o al ejecutable wrangler). Ver la cabecera.'); process.exit(2); }
const NODE = process.env.WRANGLER_NODE || process.execPath;
const cmd = (args) => (WRANGLER.endsWith('.js') ? [NODE, [WRANGLER, ...args]] : [WRANGLER, args]);
const TOKEN = 'secreto-de-prueba-' + crypto.randomBytes(6).toString('hex');

let fallos = 0;
const check = (c, que) => { console.log((c ? '  ok   ' : '  FAIL ') + que); if (!c) fallos++; };

// ── Preparar la copia y arrancar el servidor ──
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'liga-'));
for (const f of ['worker.js', 'schema.sql', 'wrangler.toml']) fs.copyFileSync(path.join(AQUI, f), path.join(dir, f));
fs.writeFileSync(path.join(dir, '.dev.vars'), `ADMIN_TOKEN=${TOKEN}\nORIGENES="https://woodpeckers.es,https://*.woodpeckers.es,https://altorrecillas.github.io,http://localhost:*,http://127.0.0.1:*"\n`);
const estado = path.join(dir, 'estado');
const [c1, a1] = cmd(['d1', 'execute', 'woodpetankers-liga', '--local', '--persist-to', estado, '--file', 'schema.sql']);
execFileSync(c1, a1, { cwd: dir, stdio: 'pipe' });
const libre = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const PUERTO = await libre();
const [c2, a2] = cmd(['dev', '--local', '--port', String(PUERTO), '--ip', '127.0.0.1', '--persist-to', estado]);
const dev = spawn(c2, a2, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; dev.stdout.on('data', (d) => { log += d; }); dev.stderr.on('data', (d) => { log += d; });
const parar = () => { try { process.kill(-dev.pid, 'SIGTERM'); } catch (e) { /* ya parado */ } };
process.on('exit', parar);
const B = `http://127.0.0.1:${PUERTO}`;
for (let i = 0; ; i++) {
  try { const r = await fetch(B + '/salud'); if (r.ok) break; } catch (e) { /* aún no */ }
  if (i > 120) { console.error('El servidor no arranca:\n' + log); process.exit(1); }
  await new Promise((r) => setTimeout(r, 500));
}

// ── Utilidades ──
let ipN = 0;
const nuevaIP = () => `10.9.${Math.floor(++ipN / 250)}.${ipN % 250 + 1}`;
let IP = nuevaIP();
const grupo = (titulo) => { IP = nuevaIP(); console.log('\n' + titulo); };
async function pedir(metodo, ruta, cuerpo, { origen, token, ip } = {}) {
  const h = { 'CF-Connecting-IP': ip || IP };
  if (cuerpo !== undefined) h['Content-Type'] = 'application/json';
  if (origen) h.Origin = origen;
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(B + ruta, { method: metodo, headers: h, body: cuerpo === undefined ? undefined : (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) { /* sin cuerpo */ }
  return { s: r.status, j, h: r.headers };
}
const get = (ruta, o) => pedir('GET', ruta, undefined, o);
const post = (ruta, cuerpo, o) => pedir('POST', ruta, cuerpo, o);
const hex = () => crypto.randomBytes(16).toString('hex');
const jugador = (apodo) => ({ id: hex(), clave: hex(), apodo });
const cred = (j) => ({ id: j.id, clave: j.clave });
const madrid = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};
const HOY = madrid();
const division = (e) => (e < 900 ? 'aprendiz' : e < 1050 ? 'barrio' : e < 1200 ? 'pista' : e < 1350 ? 'club' : 'leyenda');
// Elo esperado, calculado aquí por separado
function elo(ra, rb, ganaA, ta, tb, obj, pa, pb) {
  const m = 1 + 0.5 * (Math.abs(ta - tb) / obj);
  const d = (r, ro, g, p) => { let x = Math.round((p < 10 ? 40 : 24) * m * ((g ? 1 : 0) - 1 / (1 + 10 ** ((ro - r) / 400)))); if (g && x < 1) x = 1; if (!g && x > -1) x = -1; return x; };
  return [d(ra, rb, ganaA, pa), d(rb, ra, !ganaA, pb)];
}
let nPartida = 0;
const idPartida = () => `prueba-${Date.now().toString(36)}-${++nPartida}`;
async function jugarLiga(a, b, ta, tb, obj = 13) {
  const p = idPartida();
  const r1 = await post('/liga/partida', { ...cred(a), partida: p, rival: b.id, yo: ta, el: tb, objetivo: obj, stats: { carreaux: 1, mejorCm: 3.2 } });
  const r2 = await post('/liga/partida', { ...cred(b), partida: p, rival: a.id, yo: tb, el: ta, objetivo: obj, stats: { carreaux: 0, mejorCm: null } });
  return { p, r1, r2 };
}

try {
  grupo('Salud y CORS');
  let r = await get('/salud');
  check(r.s === 200 && r.j.ok === true && r.j.version === '1.0', 'GET /salud responde {ok, version 1.0}');
  r = await get('/salud', { origen: 'https://woodpeckers.es' });
  check(r.h.get('access-control-allow-origin') === 'https://woodpeckers.es' && /Origin/.test(r.h.get('vary') || ''), 'origen permitido (woodpeckers.es): lo devuelve en Access-Control-Allow-Origin, con Vary: Origin');
  r = await get('/salud', { origen: 'https://liga.woodpeckers.es' });
  check(r.s === 200 && r.h.get('access-control-allow-origin') === 'https://liga.woodpeckers.es', 'subdominio de woodpeckers.es permitido');
  r = await get('/salud', { origen: 'http://localhost:5173' });
  check(r.s === 200 && r.h.get('access-control-allow-origin') === 'http://localhost:5173', 'localhost con cualquier puerto permitido');
  for (const o of ['https://evil.example', 'https://woodpeckers.es.evil.com', 'http://woodpeckers.es', 'https://xwoodpeckers.es']) {
    r = await get('/salud', { origen: o });
    check(r.s === 403 && r.j.error === 'origen' && !r.h.get('access-control-allow-origin'), `origen no permitido (${o}) → 403 origen, sin cabeceras CORS`);
  }
  r = await pedir('OPTIONS', '/jugador', undefined, { origen: 'https://altorrecillas.github.io' });
  check(r.s === 204 && /POST/.test(r.h.get('access-control-allow-methods') || '') && /Authorization/i.test(r.h.get('access-control-allow-headers') || ''), 'preflight OPTIONS de un origen permitido → 204 con métodos y cabeceras');
  r = await pedir('OPTIONS', '/jugador', undefined, { origen: 'https://evil.example' });
  check(r.s === 403, 'preflight de un origen no permitido → 403');
  r = await get('/nada'); check(r.s === 404 && r.j.error === 'ruta', 'ruta desconocida → 404 ruta');
  r = await get('/partida/cpu'); check(r.s === 405 && r.j.error === 'metodo', 'GET en una ruta de POST → 405 metodo');
  r = await post('/jugador', '{no es json'); check(r.s === 400 && r.j.error === 'json', 'cuerpo que no es JSON → 400 json');

  grupo('Jugadores y apodos');
  const A = jugador('Ramón'), Bj = jugador('Pilar'), C = jugador('Germán'), E = jugador('Elio');
  for (const j of [A, Bj, C, E]) {
    r = await post('/jugador', j);
    check(r.s === 200 && r.j.jugador.apodo === j.apodo && r.j.jugador.elo === 1000 && r.j.jugador.division === 'barrio' && r.j.jugador.partidas === 0, `crear «${j.apodo}» → perfil con Elo 1000 (barrio)`);
  }
  for (const nombre of ['Juan', 'Peres', 'Escorpión', 'Col·la', 'Pola', 'Vergara', 'Cálculo 3', 'Diputado', "D'Artañán", 'Niño_7', 'Penedès']) {
    r = await post('/jugador', jugador(nombre));
    check(r.s === 200, `apodo normal aceptado: «${nombre}»` + (r.s !== 200 ? ` (${r.s} ${r.j && r.j.error})` : ''));
  }
  for (const nombre of ['PUT4', 'hijodeputa', 'Cul0', 'g1l1p0llas', 'Nazi', 'El Puto Amo', 'puuuta', 'M1erda', 'fuck you', 'Zorra']) {
    r = await post('/jugador', jugador(nombre));
    check(r.s === 400 && r.j.error === 'apodo_ofensivo', `apodo ofensivo rechazado: «${nombre}»`);
  }
  for (const nombre of ['a', 'x'.repeat(17), 'emoji😀', '..', '<b>hola</b>', '   ']) {
    r = await post('/jugador', jugador(nombre));
    check(r.s === 400 && r.j.error === 'apodo_invalido', `apodo no válido rechazado: «${nombre}»`);
  }
  r = await post('/jugador', jugador('  RAMON  '));
  check(r.s === 409 && r.j.error === 'apodo_cogido', 'apodo ya cogido sin mirar mayúsculas ni acentos («RAMON» = «Ramón») → 409');
  r = await post('/jugador', { ...cred(A), apodo: 'Ramón  el   Bueno' });
  check(r.s === 200 && r.j.jugador.apodo === 'Ramón el Bueno' && r.j.jugador.id === A.id, 'cambiar el apodo (con espacios de más, que se recortan)');
  A.apodo = 'Ramón el Bueno';
  r = await post('/jugador', { ...cred(A), apodo: 'ramón el bueno' });
  check(r.s === 200 && r.j.jugador.apodo === 'ramón el bueno', 'volver a poner el mismo apodo con otras mayúsculas se permite');
  A.apodo = 'ramón el bueno';
  r = await post('/jugador', { id: A.id, clave: hex(), apodo: 'Otro' });
  check(r.s === 403 && r.j.error === 'clave', 'cambiar el apodo con otra clave → 403 clave');
  r = await post('/jugador', { id: 'XYZ', clave: hex(), apodo: 'Otro' });
  check(r.s === 400 && r.j.error === 'id', 'id que no son 32 hex → 400 id');
  r = await get('/jugador/' + A.id);
  check(r.s === 200 && r.j.jugador.apodo === A.apodo && r.j.jugador.posicion === null && r.j.jugador.ultimas.length === 0 && r.j.jugador.reto.dia === HOY, 'GET /jugador/:id: perfil sin partidas de liga (posición null, reto de hoy)');
  r = await get('/jugador/' + hex()); check(r.s === 404 && r.j.error === 'jugador', 'jugador que no existe → 404');

  grupo('Contra la máquina: rachas y bola más cerca');
  r = await post('/partida/cpu', { ...cred(A), dif: 'hard', gano: true, yo: 13, maquina: 5, mejorCm: 12.34, carreaux: 2, racha: 1 });
  check(r.s === 200 && r.j.racha.pos === 1 && r.j.racha.total === 1 && r.j.cerca.pos === 1, 'primera victoria en Difícil: 1.º en racha y en bola más cerca');
  r = await post('/partida/cpu', { ...cred(A), dif: 'hard', gano: true, yo: 13, maquina: 12, mejorCm: 4.5, carreaux: 0, racha: 2 });
  check(r.s === 200 && r.j.racha.pos === 1, 'segunda victoria (racha 2)');
  r = await post('/partida/cpu', { ...cred(Bj), dif: 'hard', gano: true, yo: 7, maquina: 3, mejorCm: 8, carreaux: 0, racha: 2 });
  check(r.s === 200 && r.j.racha.pos === 1 && r.j.racha.total === 2 && r.j.cerca.pos === 2 && r.j.cerca.total === 2, 'Pilar empata la racha (puesto 1 compartido) y es 2.ª en bola más cerca');
  r = await post('/partida/cpu', { ...cred(C), dif: 'normal', gano: false, yo: 4, maquina: 13, mejorCm: null, carreaux: 0, racha: 0 });
  check(r.s === 200 && r.j.racha.pos === null && r.j.cerca === null, 'una derrota (racha 0, sin bola medida): sin puesto');
  for (const [que, d] of [['13-13', { yo: 13, maquina: 13, gano: true }], ['12-5 (nadie llega)', { yo: 12, maquina: 5, gano: true }],
    ['gana pero el marcador dice que pierde', { yo: 5, maquina: 13, gano: true }], ['14 tantos', { yo: 14, maquina: 2, gano: true }]]) {
    r = await post('/partida/cpu', { ...cred(A), dif: 'easy', mejorCm: 3, carreaux: 0, racha: 1, ...d });
    check(r.s === 400 && r.j.error === 'marcador', `marcador imposible rechazado: ${que}`);
  }
  r = await post('/partida/cpu', { ...cred(A), dif: 'imposible', gano: true, yo: 13, maquina: 0, mejorCm: 1, carreaux: 0, racha: 1 });
  check(r.s === 400 && r.j.error === 'dif', 'dificultad desconocida → 400 dif');
  r = await post('/partida/cpu', { ...cred(A), dif: 'easy', gano: false, yo: 3, maquina: 13, mejorCm: 1, carreaux: 0, racha: 4 });
  check(r.s === 400 && r.j.error === 'racha', 'racha mayor que 0 después de perder → 400 racha');
  r = await post('/partida/cpu', { ...cred(A), dif: 'easy', gano: true, yo: 13, maquina: 0, mejorCm: 5000, carreaux: 0, racha: 1 });
  check(r.s === 400 && r.j.error === 'cm', 'bola a 50 m → 400 cm');
  r = await get(`/clasificacion?tabla=racha&dif=hard&periodo=siempre&id=${Bj.id}`);
  check(r.s === 200 && r.j.filas.length === 2 && r.j.filas.every((f) => f.pos === 1 && f.valor === 2) && r.j.yo.pos === 1 && r.j.total === 2, 'tabla racha Difícil: empate en el puesto 1 (ranking 1, 1)');
  r = await get('/clasificacion?tabla=racha&dif=hard&periodo=mes');
  check(r.s === 200 && r.j.periodo === 'mes' && r.j.total === 2, 'tabla racha del mes');
  r = await get('/clasificacion?tabla=racha&dif=normal');
  check(r.s === 200 && r.j.total === 0, 'las rachas a 0 no salen');
  r = await get(`/clasificacion?tabla=cerca&periodo=mes&id=${Bj.id}`);
  check(r.s === 200 && r.j.filas[0].id === A.id && r.j.filas[0].valor === 4.5 && r.j.filas[1].valor === 8 && r.j.yo.pos === 2 && r.j.yo.valor === 8, 'tabla bola más cerca del mes: de menos a más cm, con «yo»');
  r = await get('/clasificacion?tabla=racha'); check(r.s === 400 && r.j.error === 'dif', 'tabla racha sin dificultad → 400 dif');
  r = await get('/clasificacion?tabla=nada'); check(r.s === 400 && r.j.error === 'tabla', 'tabla desconocida → 400 tabla');
  r = await get('/clasificacion?tabla=cerca&periodo=ayer'); check(r.s === 400 && r.j.error === 'periodo', 'periodo desconocido → 400 periodo');

  grupo('Reto del día');
  for (let i = 1; i <= 3; i++) {
    r = await post('/reto', { ...cred(A), dia: HOY, cm: [20, 6.25, 9][i - 1], tiradas: [30, 20, 25] });
    check(r.s === 200 && r.j.intento === i && r.j.restantes === 3 - i && r.j.pos === 1, `intento ${i} de 3 del reto de hoy`);
  }
  check(r.j.mejor === 6.3 || r.j.mejor === 6.2 || r.j.mejor === 6.25, 'se queda el mejor intento (≈ 6,25 cm)');
  r = await post('/reto', { ...cred(A), dia: HOY, cm: 1 });
  check(r.s === 409 && r.j.error === 'sin_intentos', 'cuarto intento → 409 sin_intentos');
  r = await post('/reto', { ...cred(Bj), dia: '2020-01-01', cm: 1 });
  check(r.s === 400 && r.j.error === 'dia', 'reto de otro día → 400 dia');
  r = await post('/reto', { ...cred(Bj), dia: HOY, cm: 3.1, tiradas: [3.1, 40] });
  check(r.s === 200 && r.j.pos === 1 && r.j.total === 2, 'Pilar mejora el reto: 1.ª de 2');
  r = await post('/reto', { ...cred(Bj), dia: HOY, cm: 3, tiradas: [1, 2, 3, 4] });
  check(r.s === 400 && r.j.error === 'tiradas', 'más de 3 tiradas → 400 tiradas');
  r = await get(`/reto/estado?id=${A.id}&dia=${HOY}`);
  check(r.s === 200 && r.j.intentos === 3 && r.j.restantes === 0 && r.j.pos === 2 && r.j.total === 2, 'GET /reto/estado: 3 intentos gastados, 2.º puesto');
  r = await get(`/reto/estado?id=${C.id}`);
  check(r.s === 200 && r.j.dia === HOY && r.j.intentos === 0 && r.j.restantes === 3 && r.j.mejor === null && r.j.pos === null, 'reto/estado de quien aún no ha jugado hoy');
  r = await get(`/clasificacion?tabla=reto&id=${A.id}`);
  check(r.s === 200 && r.j.dia === HOY && r.j.filas[0].id === Bj.id && r.j.filas[1].extra.intentos === 3 && r.j.yo.pos === 2, 'tabla del reto de hoy (de menos a más cm, con los intentos)');

  grupo('Liga online: confirmación, Elo y discrepancias');
  let p = idPartida();
  r = await post('/liga/partida', { ...cred(A), partida: p, rival: Bj.id, yo: 13, el: 7, objetivo: 13, stats: { carreaux: 2, mejorCm: 1.5 } });
  check(r.s === 200 && r.j.estado === 'pendiente', 'el primero en enviar espera: pendiente');
  r = await get(`/liga/partida/${p}?id=${A.id}`);
  check(r.s === 200 && r.j.estado === 'pendiente', 'consultando mientras espera: pendiente');
  r = await get(`/liga/partida/${p}?id=${Bj.id}`);
  check(r.s === 404 && r.j.error === 'partida', 'quien aún no ha enviado esa partida → 404 partida');
  r = await post('/liga/partida', { ...cred(Bj), partida: p, rival: A.id, yo: 7, el: 13, objetivo: 13, stats: { carreaux: 0, mejorCm: null } });
  const [dA, dB] = elo(1000, 1000, true, 13, 7, 13, 0, 0);
  const rb = r.j.resultado;
  check(r.s === 200 && r.j.estado === 'confirmada', 'el segundo cuenta lo mismo: confirmada');
  check(rb && rb.delta === dB && rb.eloAntes === 1000 && rb.elo === 1000 + dB && rb.rival.delta === dA && rb.rival.elo === 1000 + dA && dA === 25 && dB === -25,
    `Elo con factor de diferencia: 13-7 entre dos de 1000 → +${dA} / ${dB}`);
  check(rb && rb.posAntes === null && rb.pos === 2 && rb.total === 2 && rb.racha === -1 && rb.cara.ganadas === 0 && rb.cara.perdidas === 1 && rb.division === division(1000 + dB) && rb.divisionAntes === 'barrio',
    'resultado para quien pierde: puesto 2 de 2, racha -1, cara a cara 0-1');
  r = await get(`/liga/partida/${p}?id=${A.id}`);
  const ra = r.j.resultado;
  check(r.j.estado === 'confirmada' && ra.delta === dA && ra.pos === 1 && ra.posAntes === null && ra.racha === 1 && ra.cara.ganadas === 1 && ra.rival.apodo === 'Pilar', 'el que esperaba lo ve confirmado: puesto 1, racha 1, cara a cara 1-0');
  r = await post('/liga/partida', { ...cred(A), partida: p, rival: Bj.id, yo: 13, el: 7, objetivo: 13 });
  check(r.s === 200 && r.j.estado === 'confirmada' && r.j.resultado.delta === dA, 'reenviar el mismo informe es inofensivo (devuelve lo mismo)');
  r = await post('/liga/partida', { ...cred(A), partida: p, rival: Bj.id, yo: 13, el: 2, objetivo: 13 });
  check(r.s === 409 && r.j.error === 'ya_enviada', 'otro marcador para la misma partida → 409 ya_enviada');
  r = await get('/jugador/' + A.id);
  check(r.j.jugador.elo === 1000 + dA && r.j.jugador.partidas === 1 && r.j.jugador.ganadas === 1 && r.j.jugador.racha === 1 && r.j.jugador.mejorElo === 1000 + dA && r.j.jugador.posicion === 1, 'el perfil se actualiza (Elo, partidas, racha, mejor Elo, posición)');

  p = idPartida();
  await post('/liga/partida', { ...cred(A), partida: p, rival: Bj.id, yo: 13, el: 10, objetivo: 13 });
  r = await post('/liga/partida', { ...cred(Bj), partida: p, rival: A.id, yo: 13, el: 10, objetivo: 13 });
  check(r.s === 200 && r.j.estado === 'discrepancia' && !r.j.resultado, 'los dos dicen que han ganado: discrepancia, sin resultado');
  r = await get(`/liga/partida/${p}?id=${A.id}`); check(r.j.estado === 'discrepancia', 'el otro también ve la discrepancia');
  r = await get('/jugador/' + Bj.id); check(r.j.jugador.elo === 1000 + dB && r.j.jugador.partidas === 1, 'una discrepancia no cambia el Elo');

  r = await post('/liga/partida', { ...cred(A), partida: idPartida(), rival: hex(), yo: 13, el: 1, objetivo: 13 });
  check(r.s === 404 && r.j.error === 'rival', 'rival que no existe → 404 rival');
  r = await post('/liga/partida', { ...cred(A), partida: idPartida(), rival: A.id, yo: 13, el: 1, objetivo: 13 });
  check(r.s === 400 && r.j.error === 'rival', 'jugar contra uno mismo → 400 rival');
  r = await post('/liga/partida', { ...cred(A), partida: idPartida(), rival: Bj.id, yo: 13, el: 1, objetivo: 7 });
  check(r.s === 400 && r.j.error === 'marcador', '13 tantos en una partida a 7 → 400 marcador');
  r = await post('/liga/partida', { ...cred(A), partida: 'corto', rival: Bj.id, yo: 13, el: 1, objetivo: 13 });
  check(r.s === 400 && r.j.error === 'partida', 'número de partida demasiado corto → 400 partida');
  r = await post('/liga/partida', { ...cred(A), partida: idPartida(), rival: Bj.id, yo: 13, el: 1, objetivo: 11 });
  check(r.s === 400 && r.j.error === 'objetivo', 'objetivo que no es 13 ni 7 → 400 objetivo');

  // Partida a 7: gana el de menos Elo
  const eA = 1000 + dA, eB = 1000 + dB;
  const { r2 } = await jugarLiga(Bj, A, 7, 6, 7);
  const [dB2, dA2] = elo(eB, eA, true, 7, 6, 7, 1, 1);
  check(r2.j.estado === 'confirmada' && r2.j.resultado.delta === dA2 && r2.j.resultado.rival.delta === dB2 && r2.j.resultado.posAntes === 1, `partida a 7, gana el de menos Elo (7-6): ${dB2 > 0 ? '+' : ''}${dB2} / ${dA2} (el favorito pierde más)`);
  check(dB2 > Math.abs(dB) * 0, 'el ganador sube al menos 1');

  // K: 40 en las 10 primeras partidas, 24 después
  const X = jugador('Carpintero'), Y = jugador('Almacén');
  await post('/jugador', X); await post('/jugador', Y);
  let ex = 1000, ey = 1000, todoBien = true, ultimo;
  for (let i = 0; i < 11; i++) {
    const { r1, r2: rr } = await jugarLiga(X, Y, 13, 0);
    const [dx, dy] = elo(ex, ey, true, 13, 0, 13, i, i);
    const res = rr.j.resultado;
    if (!(r1.j.estado === 'pendiente' && rr.j.estado === 'confirmada' && res.delta === dy && res.rival.delta === dx)) todoBien = false;
    ex += dx; ey += dy; ultimo = { dx, dy, res };
  }
  check(todoBien, '11 partidas seguidas: cada Elo coincide con el calculado aparte');
  const k24 = elo(ex - ultimo.dx, ey - ultimo.dy, true, 13, 0, 13, 10, 10), k40 = elo(ex - ultimo.dx, ey - ultimo.dy, true, 13, 0, 13, 9, 9);
  check(ultimo.dx === k24[0] && (k24[0] !== k40[0] || k24[1] !== k40[1]), `a partir de la 11.ª partida la K baja de 40 a 24 (última: +${ultimo.dx} / ${ultimo.dy})`);
  check(ultimo.res.racha === -11 && ultimo.res.cara.ganadas === 0 && ultimo.res.cara.perdidas === 11, 'racha -11 y cara a cara 0-11 para el que pierde siempre');
  r = await get('/jugador/' + X.id);
  check(r.j.jugador.elo === ex && r.j.jugador.division === division(ex) && r.j.jugador.racha === 11 && r.j.jugador.ultimas.length === 10 && r.j.jugador.ultimas[0].gano === true && r.j.jugador.ultimas[0].rival.apodo === 'Almacén' && r.j.jugador.rivales[0].ganadas === 11,
    `perfil tras 11 victorias: Elo ${ex} (${division(ex)}), últimas 10, rival más frecuente 11-0`);

  r = await get(`/clasificacion?tabla=liga&id=${Y.id}`);
  const elos = r.j.filas.map((f) => f.valor);
  check(r.s === 200 && r.j.total === 4 && elos.every((v, i) => i === 0 || elos[i - 1] >= v) && r.j.filas[0].id === X.id && r.j.filas[0].extra.division === division(ex) && r.j.filas[0].extra.partidas === 11 && r.j.yo.pos === 4,
    'tabla de la liga: ordenada por Elo, con división y partidas; «yo» en el puesto 4');
  r = await get(`/clasificacion?tabla=ligames&id=${A.id}`);
  const filaA = r.j.filas.find((f) => f.id === A.id);
  check(r.s === 200 && r.j.periodo === 'mes' && filaA && filaA.valor === dA + dA2 && filaA.extra.partidas === 2 && filaA.extra.ganadas === 1 && filaA.extra.elo === eA + dA2, `liga del mes: suma de puntos del mes (${dA + dA2} para Ramón en 2 partidas)`);
  r = await get('/jugador/' + A.id);
  check(r.j.jugador.mes.puntos === dA + dA2 && r.j.jugador.mes.partidas === 2 && r.j.jugador.cpu.mejorRacha === 2 && r.j.jugador.cpu.mejorCm === 4.5 && r.j.jugador.reto.intentos === 3, 'perfil: puntos del mes, mejor racha contra la máquina, mejor bola y reto de hoy');

  grupo('Administración');
  r = await post('/admin/ocultar', { apodo: 'Pilar' });
  check(r.s === 401 && r.j.error === 'admin', 'sin contraseña → 401 admin');
  r = await post('/admin/ocultar', { apodo: 'Pilar' }, { token: 'mala' });
  check(r.s === 401 && r.j.error === 'admin', 'con otra contraseña → 401 admin');
  r = await post('/admin/ocultar', { apodo: 'pilar' }, { token: TOKEN });
  check(r.s === 200 && r.j.ok === true, 'ocultar a «Pilar» (sin mirar mayúsculas)');
  r = await get('/clasificacion?tabla=liga');
  check(!r.j.filas.some((f) => f.id === Bj.id) && r.j.total === 3, 'oculta: ya no sale en la liga');
  r = await get(`/clasificacion?tabla=reto`); check(!r.j.filas.some((f) => f.id === Bj.id), 'ni en el reto');
  r = await get('/jugador/' + Bj.id); check(r.s === 404, 'su perfil da 404');
  r = await post('/partida/cpu', { ...cred(Bj), dif: 'easy', gano: true, yo: 13, maquina: 1, mejorCm: 1, carreaux: 0, racha: 1 });
  check(r.s === 403 && r.j.error === 'oculto', 'y no puede enviar nada → 403 oculto');
  r = await get('/jugador/' + A.id);
  check(r.j.jugador.ultimas.some((u) => u.rival.id === Bj.id && u.rival.apodo === null), 'en el historial de su rival sale sin apodo');
  r = await post('/admin/mostrar', { apodo: 'Pilar' }, { token: TOKEN });
  r = await get('/clasificacion?tabla=liga'); check(r.j.filas.some((f) => f.id === Bj.id), 'mostrar: vuelve a la liga');
  r = await post('/admin/renombrar', { apodo: 'Germán', nuevo: 'Germán R.' }, { token: TOKEN });
  check(r.s === 200, 'renombrar a «Germán R.»');
  r = await get('/jugador/' + C.id); check(r.j.jugador.apodo === 'Germán R.', 'el apodo nuevo se ve en su perfil');
  r = await post('/admin/renombrar', { apodo: 'Germán R.', nuevo: 'pilar' }, { token: TOKEN });
  check(r.s === 409 && r.j.error === 'apodo_cogido', 'renombrar a un apodo ya cogido → 409');
  r = await post('/admin/ocultar', { apodo: 'Nadie Así' }, { token: TOKEN });
  check(r.s === 404, 'apodo que no existe → 404');

  grupo('Borrar la cuenta');
  const F = jugador('Me Borro');
  await post('/jugador', F);
  await post('/partida/cpu', { ...cred(F), dif: 'easy', gano: true, yo: 13, maquina: 2, mejorCm: 0.5, carreaux: 0, racha: 1 });
  await post('/reto', { ...cred(F), dia: HOY, cm: 0.2 });
  const jf = await jugarLiga(F, A, 13, 11);
  check(jf.r2.j.estado === 'confirmada', 'juega una partida de liga contra Ramón');
  const pend = idPartida();
  await post('/liga/partida', { ...cred(F), partida: pend, rival: A.id, yo: 13, el: 0, objetivo: 13 });
  r = await post('/jugador/borrar', { id: F.id, clave: hex() });
  check(r.s === 403 && r.j.error === 'clave', 'borrar con otra clave → 403 clave');
  r = await post('/jugador/borrar', cred(F));
  check(r.s === 200 && r.j.ok === true, 'POST /jugador/borrar → {ok: true}');
  r = await get('/jugador/' + F.id); check(r.s === 404, 'su perfil ya no existe');
  r = await get('/clasificacion?tabla=cerca&periodo=siempre'); check(!r.j.filas.some((f) => f.id === F.id), 'sus partidas contra la máquina se han borrado');
  r = await get('/clasificacion?tabla=reto'); check(!r.j.filas.some((f) => f.id === F.id), 'sus retos también');
  r = await get('/jugador/' + A.id);
  const u = r.j.jugador.ultimas[0];
  check(u.rival.id === null && u.rival.apodo === null && u.yo === 11 && u.el === 13 && u.gano === false, 'su rival conserva la partida: rival {id: null, apodo: null}, 11-13 perdida');
  check(r.j.jugador.rivales.some((x) => x.id === null && x.apodo === null && x.perdidas === 1), 'y en sus rivales sale como retirado');
  r = await get(`/liga/partida/${jf.p}?id=${A.id}`);
  check(r.j.estado === 'confirmada' && r.j.resultado.rival.id === null && r.j.resultado.rival.apodo === null, 'el resultado guardado de esa partida tampoco lleva ya su id');
  r = await post('/liga/partida', { ...cred(A), partida: pend, rival: F.id, yo: 0, el: 13, objetivo: 13 });
  check(r.s === 404 && r.j.error === 'rival', 'su informe pendiente se ha borrado (ya no se puede confirmar)');
  // Un jugador oculto también puede borrarse
  const G = jugador('Escondido');
  await post('/jugador', G);
  await post('/admin/ocultar', { apodo: 'Escondido' }, { token: TOKEN });
  r = await post('/jugador/borrar', cred(G)); check(r.s === 200, 'un jugador oculto también puede borrar su cuenta');
  r = await post('/admin/borrar', { apodo: 'Elio' }, { token: TOKEN });
  check(r.s === 200 && r.j.ok === true, 'POST /admin/borrar → {ok: true}');
  r = await get('/jugador/' + E.id); check(r.s === 404, 'el jugador borrado por el administrador ya no existe');
  r = await post('/admin/borrar', { apodo: 'Elio' }, { token: TOKEN }); check(r.s === 404, 'borrar otra vez → 404');
  r = await post('/jugador', { ...E, apodo: 'Elio' }); check(r.s === 200, 'su apodo vuelve a quedar libre');

  grupo('Límite de envíos (40 por minuto)');
  const ipLim = '203.0.113.77';
  let ok40 = true;
  // (si justo cambia el minuto a mitad, se repite una vez)
  for (let intento = 0; intento < 2; intento++) {
    const m0 = Math.floor(Date.now() / 60000);
    ok40 = true;
    for (let i = 0; i < 40; i++) { const x = await post('/jugador', {}, { ip: ipLim + '.' + intento }); if (x.s === 429) ok40 = false; }
    r = await post('/jugador', {}, { ip: ipLim + '.' + intento });
    if (Math.floor(Date.now() / 60000) === m0) break;
  }
  check(ok40 && r.s === 429 && r.j.error === 'demasiadas', 'los 40 primeros envíos pasan; el 41.º → 429 demasiadas');
  r = await post('/jugador', {}, { ip: '198.51.100.9' }); check(r.s === 400, 'desde otra IP se sigue pudiendo');
  r = await get('/salud', { ip: ipLim + '.0' }); check(r.s === 200, 'las consultas (GET) no cuentan para el límite');
  // La tabla de límites no guarda IP
  const [c3, a3] = cmd(['d1', 'execute', 'woodpetankers-liga', '--local', '--persist-to', estado, '--json', '--command', 'SELECT ip, minuto FROM limites']);
  const filas = JSON.parse(execFileSync(c3, a3, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] }).toString())[0].results;
  check(filas.length > 0 && filas.every((f) => /^[0-9a-f]{32}$/.test(f.ip) && !/\d+\.\d+\.\d+/.test(f.ip)), `la tabla de límites guarda resúmenes de 32 hex, no IP (${filas.length} filas)`);
} catch (e) {
  console.log('  FAIL error inesperado: ' + (e && e.stack || e));
  fallos++;
}
parar();
console.log(fallos ? `\nLIGA FALLA (${fallos})` : '\nLIGA OK');
process.exit(fallos ? 1 : 0);
