/* ============================================================
   LOS RETOS DEL DÍA: qué toca cada día, cómo se coloca la pista, cómo se puntúa y qué se dice
   Todo sale de la fecha (la de Madrid): el mismo reto para todos, sin preguntar al servidor. Hay siete y cada semana
   salen los siete, en un orden distinto; nunca el mismo dos días seguidos.
   Este módulo no dibuja nada: main.js pone las bolas y las dianas que devuelve escena() y le pregunta los puntos.

   El servidor de la liga (tools/liga/worker.js) guarda un número por intento, de 0 a 3000, y gana el menor. El reto de
   arrimar manda sus centímetros; los de puntos mandan PUNTOS_0 − puntos (aServidor / deServidor), y así no hace falta
   tocar el servidor. 3000 es «sin marca».
============================================================ */
import { COURT, R_B, seeded } from './physics.js?v=2';

export const TIPOS = ['arrimar', 'bolos', 'diana', 'limpia', 'escalera', 'carreau', 'sinfallo'];
// desde este día varían; antes, el de siempre (para no mezclar en una misma tabla marcas de dos retos distintos)
export const DESDE = '2026-12-27';
const PUNTOS_0 = 2900;

const diaN = (dia) => Math.round(Date.parse(dia + 'T12:00:00Z') / 864e5);
export const masDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// el orden de una semana (de lunes a domingo): los siete, barajados con el número de la semana
function baraja(sem) {
  const r = seeded((sem * 2654435761) >>> 0), o = TIPOS.slice();
  for (let i = o.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
function semana(sem) {
  const o = baraja(sem), antes = baraja(sem - 1);
  // (si el lunes repite el del domingo, se cambia por el del martes; el domingo no se toca, que es lo que mira la siguiente)
  if (o[0] === antes[6]) [o[0], o[1]] = [o[1], o[0]];
  return o;
}
export function tipoDe(dia) {
  if (dia < DESDE) return 'arrimar';
  const n = diaN(dia) + 3;                                  // (el 1-1-1970 fue jueves: +3 y las semanas empiezan en lunes)
  return semana(Math.floor(n / 7))[n % 7];
}
export const esPuntos = (tipo) => tipo !== 'arrimar';
// marca (cm o puntos) ↔ el número del servidor
export const aServidor = (tipo, v) => (v === null ? null : esPuntos(tipo) ? PUNTOS_0 - v : v);
export const deServidor = (tipo, v) => (v === null || v === undefined || v >= 3000 ? null : esPuntos(tipo) ? Math.max(0, Math.round(PUNTOS_0 - v)) : v);
export const mejorQue = (tipo, a, b) => a !== null && (b === null || (esPuntos(tipo) ? a > b : a < b));

/* Medallas: bronce, plata y oro. */
export const MEDALLAS = { arrimar: [35, 12, 3], bolos: [170, 270, 360], diana: [120, 190, 235], limpia: [120, 250, 380], escalera: [130, 210, 245], carreau: [70, 180, 280], sinfallo: [250, 600, 1000] };   // (calibradas simulando a tres niveles de jugador)
export function medalla(tipo, v) {                          // 0 (ninguna), 1, 2 o 3
  if (v === null) return 0;
  const m = MEDALLAS[tipo]; let n = 0;
  for (const x of m) if (esPuntos(tipo) ? v >= x : v <= x) n++;
  return n;
}

/* La pista de cada reto. jack: el boliche, o (blanco: true) el punto al que se apunta, sin boliche; obs: las bolas del
   rival; aros: las dianas pintadas en el suelo; bolas: cuántas se lanzan. */
const lim = COURT.halfW - 0.3;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const DIANA = [1, 0.5, 0.25];
export function escena(tipo, semilla) {
  const r = seeded(semilla), z = (d) => COURT.circleZ - d;
  if (tipo === 'bolos') {
    const d = 6.6 + r() * 1.4, x = (r() - 0.5) * 1.2, s = 0.19, obs = [];
    for (let f = 0; f < 3; f++) for (let i = 0; i <= f; i++) obs.push({ x: x + (i - f / 2) * s, z: z(d) - f * s * 0.88 });
    return { tipo, d, blanco: true, jack: { x, z: z(d) }, obs, aros: [], bolas: 3, tiro: 'shoot' };
  }
  if (tipo === 'diana') {
    const d = 6.4 + r() * 3, x = (r() - 0.5) * 1.6;
    return { tipo, d, blanco: true, jack: { x, z: z(d) }, obs: [], aros: DIANA.map((q) => ({ x, z: z(d), r: q })), bolas: 3 };
  }
  if (tipo === 'escalera') {
    const metas = [5.6, 7.6, 9.6].map((d) => ({ x: (r() - 0.5) * 2, z: z(d + (r() - 0.5) * 0.8) }));
    return { tipo, d: COURT.circleZ - metas[0].z, blanco: true, jack: metas[0], metas, obs: [], aros: metas.flatMap((m, i) => [{ ...m, r: 0.6, n: i }, { ...m, r: 0.25, n: i }]), bolas: 3 };
  }
  if (tipo === 'carreau') {
    const d = 6.4 + r() * 1.8, x = (r() - 0.5) * 1.4;
    return { tipo, d, blanco: true, jack: { x, z: z(d) }, obs: [{ x, z: z(d) }], aros: [{ x, z: z(d), r: 0.5 }], bolas: 3, tiro: 'shoot' };
  }
  if (tipo === 'sinfallo') {
    const metas = Array.from({ length: 10 }, (_, i) => ({ x: cl((r() - 0.5) * (1.4 + i * 0.16), -lim, lim), z: z(5.8 + r() * (1.8 + i * 0.22)), r: 0.8 - i * 0.068 }));
    return { tipo, d: COURT.circleZ - metas[0].z, blanco: true, jack: metas[0], metas, obs: [], aros: [{ ...metas[0], n: 0 }], bolas: 10 };
  }
  // arrimar y limpia: boliche de verdad y bolas del rival alrededor
  const d = 6.6 + r() * 3.0 * (tipo === 'limpia' ? 0.6 : 1), jx = (r() - 0.5) * 1.6, jz = z(d), azar = r();   // (azar: el rival; en este orden, el de siempre)
  const at = (a, q) => ({ x: cl(jx + Math.sin(a) * q, -lim - 0.1, lim + 0.1), z: jz + Math.cos(a) * q });
  if (tipo === 'limpia') {
    const a0 = (r() - 0.5) * 0.7, obs = [0, 1, 2].map((i) => at(a0 + i * 2.09 + (r() - 0.5) * 0.4, 0.2 + r() * 0.14));
    return { tipo, d, azar, jack: { x: jx, z: jz }, obs, aros: [{ x: jx, z: jz, r: FUERA }], bolas: 3, tiro: 'shoot' };
  }
  const obs = [at((r() - 0.5) * 0.9, 0.25 + r() * 0.45)];                          // en el camino (hacia el que lanza)
  let o2; do { o2 = at(Math.PI * 0.35 + r() * Math.PI * 1.3, 0.15 + r() * 0.35); } while (Math.hypot(o2.x - obs[0].x, o2.z - obs[0].z) < R_B * 2 + 0.03);
  obs.push(o2);                                                                   // al lado o detrás
  return { tipo, d, azar, jack: { x: jx, z: jz }, obs, aros: [], bolas: 3 };
}

/* Los puntos. st: { mias: [{x, z, viva}], suyas: [{x, z, viva, x0, z0}], jack: {x, z}, tiradas: [puntos ya dados] } */
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cerca = (cm) => Math.max(0, Math.round(100 - cm));    // 100 en el centro, uno menos por centímetro
export const BOLO = 0.12;                                   // lo que tiene que moverse una bola para contar como tirada (m)
export const FUERA = 0.6;                                   // «limpia la pista»: a esta distancia del boliche ya no estorba (m)
export function puntos(sc, st) {
  const suma = (st.tiradas || []).reduce((a, b) => a + b, 0);
  if (sc.tipo === 'diana') return st.mias.reduce((a, b) => a + (b.viva ? cerca(lejos(b, sc.jack) * 100) : 0), 0);
  if (sc.tipo === 'bolos') return suma + st.suyas.reduce((a, b) => { const m = lejos(b, { x: b.x0, z: b.z0 }); return a + (!b.viva ? 70 : m > BOLO ? 50 + Math.min(20, Math.floor(m * 10)) : 0); }, 0);
  if (sc.tipo === 'limpia') {
    const mejor = Math.max(0, ...st.mias.map((b) => (b.viva ? cerca(Math.max(0, lejos(b, st.jack) - R_B) * 100) : 0)));
    return st.suyas.filter((b) => !b.viva || lejos(b, st.jack) > FUERA).length * 100 + mejor;
  }
  return suma;                                              // escalera, carreau y sin fallo: se puntúa cada tirada
}
// los puntos de una tirada suelta, donde se ha parado la bola
export function puntosTirada(sc, i, b, golpe) {
  if (sc.tipo === 'escalera') return b.viva ? cerca(lejos(b, sc.metas[i]) * 100) : 0;
  if (sc.tipo === 'carreau') return !golpe ? 0 : (golpe === 'directo' ? 50 : 20) + (b.viva ? cerca(lejos(b, sc.jack) * 100) : 0);
  if (sc.tipo === 'sinfallo') { const m = sc.metas[i], q = lejos(b, m); return b.viva && q <= m.r ? 100 + Math.round(50 * (1 - q / m.r)) : 0; }
  return 0;
}

/* Racha de días y medallas, en este móvil. */
const K = 'wpk_p3d_retos';
const lee = () => { try { return Object.assign({ racha: 0, mejor: 0, ult: '', med: [0, 0, 0], dia: '', hoyMed: 0 }, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) { return { racha: 0, mejor: 0, ult: '', med: [0, 0, 0], dia: '', hoyMed: 0 }; } };
// la racha que vale hoy: si el último reto no fue ni hoy ni ayer, ya no hay
export function diario(hoy) { const o = lee(); if (o.ult !== hoy && o.ult !== masDias(hoy, -1)) o.racha = 0; return o; }
export function apunta(dia, med) {
  const o = diario(dia);
  if (o.ult !== dia) { o.racha++; o.ult = dia; o.mejor = Math.max(o.mejor, o.racha); }
  if (o.dia !== dia) { o.dia = dia; o.hoyMed = 0; }
  if (med > o.hoyMed) { if (o.hoyMed) o.med[o.hoyMed - 1]--; o.med[med - 1]++; o.hoyMed = med; }   // (de cada día, solo la mejor)
  try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) { /* sin almacenamiento */ }
  return o;
}
// lo que falta para la medianoche de Madrid
export function faltan() {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const v = (t) => Number(p.find((x) => x.type === t).value), m = 1440 - v('hour') * 60 - v('minute');
  return { h: Math.floor(m / 60), m: m % 60 };
}

/* ---------- textos ---------- */
const ES = {
  n: {
    arrimar: ['Al boliche', 'Deja una bola lo más cerca que puedas del boliche', (riv) => `El boliche ya está en la pista y ${riv} ha dejado dos bolas por en medio. Tienes tres bolas: cuenta la que quede más cerca. Puedes tirar para sacar las suyas.`],
    bolos: ['Bolos', 'Seis bolas en triángulo: túmbalas todas', () => 'Seis bolas en triángulo y tres bolas tuyas. Cada una que muevas vale 50 puntos, y hasta 20 más cuanto más lejos salga. Si mueves las seis a la primera, pleno: 100 de regalo; a la segunda, 50.'],
    diana: ['La diana', 'Tres bolas al centro de la diana', () => 'Hay una diana pintada en la grava. Cada bola vale 100 puntos en el centro y uno menos por cada centímetro que se aleje. Suman las tres, y ojo: se pueden empujar.'],
    limpia: ['Limpia la pista', 'Saca las tres bolas que rodean el boliche', (riv) => `${riv} ha rodeado el boliche con tres bolas. Cada una que saques del círculo vale 100 puntos, y tu bola más cercana al boliche suma hasta 100 más. Si sale el boliche, te quedas sin marca.`],
    escalera: ['La escalera', 'Tres dianas: corta, media y larga', () => 'Tres dianas, cada una más lejos que la anterior, y una sola bola para cada una. Cada bola vale 100 puntos en el centro y uno menos por centímetro.'],
    carreau: ['Carreau', 'Dale a la bola y quédate en su sitio', (riv) => `Una bola de ${riv} y tres tiros; tras cada uno, vuelve a su sitio. Darle por el aire vale 50 puntos (rodando, 20), y si le das, cuanto más cerca de su sitio se quede la tuya, hasta 100 más.`],
    sinfallo: ['Sin fallo', 'Acierta o se acaba: el círculo encoge en cada tirada', () => 'Mete la bola en el círculo y sigues; si fallas, se acaba. En cada tirada cambia de sitio y es más pequeño. Cada acierto vale 100 puntos y hasta 50 más por precisión. ¿Llegarás a diez?'],
  },
  pts: (v) => v + (v === 1 ? ' punto' : ' puntos'), ahora: (v) => 'Llevas ' + v + (v === 1 ? ' punto' : ' puntos'),
  bolas: ['bola tuya', 'bolas tuyas'], hasta: 'de distancia', oro: 'para el oro',
  med: ['Bronce', 'Plata', 'Oro'], falta: (m, f) => `Te ${/^1 /.test(f) ? 'falta' : 'faltan'} ${f} para ${m === 2 ? 'el oro' : m === 1 ? 'la plata' : 'el bronce'}`,
  manana: 'El reto de mañana', en: (h, m) => 'Empieza en ' + (h ? h + ' h ' : '') + m + ' min',
  racha: (n) => n === 1 ? 'Primer día seguido' : n + ' días seguidos', vuelve: (n) => n > 1 ? `Vuelve mañana y serán ${n + 1} días seguidos.` : 'Vuelve mañana y empiezas una racha.',
  pleno: '¡Pleno!', plenoN: (n) => '+' + n + ' puntos', bolosN: (n) => n === 1 ? 'Una bola movida' : n + ' bolas movidas', dentro: '¡Dentro!', fuera: '¡Fuera! Se acabó', nivel: (n) => 'Círculo ' + n + ' de 10', perfecto: '¡Diez de diez!', nada: 'Nada', limpias: (n) => n === 3 ? '¡Pista limpia!' : n === 1 ? 'Una bola fuera' : n + ' bolas fuera',
  porque: (t) => 'Hoy: ' + t + '. El mismo reto para todos y cambia cada día. Tres intentos; cuenta el mejor.', porqueAyer: (t) => 'Ayer: ' + t + '.',
};
const CA = {
  n: {
    arrimar: ['Al bolitx', 'Deixa una bola tan a prop del bolitx com puguis', (riv) => `El bolitx ja és a la pista i ${riv} hi ha deixat dues boles pel mig. Tens tres boles: compta la que quedi més a prop. Pots tirar per treure les seves.`],
    bolos: ['Bitlles', 'Sis boles en triangle: tomba-les totes', () => 'Sis boles en triangle i tres boles teves. Cada una que moguis val 50 punts, i fins a 20 més com més lluny surti. Si mous les sis a la primera, ple: 100 de regal; a la segona, 50.'],
    diana: ['La diana', 'Tres boles al centre de la diana', () => 'Hi ha una diana pintada a la grava. Cada bola val 100 punts al centre i un menys per cada centímetre que se n’allunyi. Sumen les tres, i compte: es poden empènyer.'],
    limpia: ['Neteja la pista', 'Treu les tres boles que envolten el bolitx', (riv) => `${riv} ha envoltat el bolitx amb tres boles. Cada una que treguis del cercle val 100 punts, i la teva bola més propera al bolitx suma fins a 100 més. Si surt el bolitx, et quedes sense marca.`],
    escalera: ['L’escala', 'Tres dianes: curta, mitjana i llarga', () => 'Tres dianes, cada una més lluny que l’anterior, i una sola bola per a cada una. Cada bola val 100 punts al centre i un menys per centímetre.'],
    carreau: ['Carreau', 'Toca la bola i queda’t al seu lloc', (riv) => `Una bola de ${riv} i tres tirs; després de cada un, torna al seu lloc. Tocar-la per l’aire val 50 punts (rodant, 20), i si la toques, com més a prop del seu lloc es quedi la teva, fins a 100 més.`],
    sinfallo: ['Sense fallar', 'Encerta o s’acaba: el cercle s’encongeix a cada tirada', () => 'Fica la bola al cercle i continues; si falles, s’acaba. A cada tirada canvia de lloc i és més petit. Cada encert val 100 punts i fins a 50 més per precisió. Arribaràs a deu?'],
  },
  pts: (v) => v + (v === 1 ? ' punt' : ' punts'), ahora: (v) => 'Portes ' + v + (v === 1 ? ' punt' : ' punts'),
  bolas: ['bola teva', 'boles teves'], hasta: 'de distància', oro: 'per a l’or',
  med: ['Bronze', 'Plata', 'Or'], falta: (m, f) => `Et ${/^1 /.test(f) ? 'falta' : 'falten'} ${f} per ${m === 2 ? 'a l’or' : m === 1 ? 'a la plata' : 'al bronze'}`,
  manana: 'El repte de demà', en: (h, m) => 'Comença d’aquí a ' + (h ? h + ' h ' : '') + m + ' min',
  racha: (n) => n === 1 ? 'Primer dia seguit' : n + ' dies seguits', vuelve: (n) => n > 1 ? `Torna demà i seran ${n + 1} dies seguits.` : 'Torna demà i comences una ratxa.',
  pleno: 'Ple!', plenoN: (n) => '+' + n + ' punts', bolosN: (n) => n === 1 ? 'Una bola moguda' : n + ' boles mogudes', dentro: 'Dins!', fuera: 'Fora! S’ha acabat', nivel: (n) => 'Cercle ' + n + ' de 10', perfecto: 'Deu de deu!', nada: 'Res', limpias: (n) => n === 3 ? 'Pista neta!' : n === 1 ? 'Una bola fora' : n + ' boles fora',
  porque: (t) => 'Avui: ' + t + '. El mateix repte per a tothom i canvia cada dia. Tres intents; compta el millor.', porqueAyer: (t) => 'Ahir: ' + t + '.',
};
export const R = document.documentElement.lang.startsWith('ca') ? CA : ES;
export const nombre = (tipo) => R.n[tipo][0];
export const resumen = (tipo) => R.n[tipo][1];
export const reglas = (tipo, riv) => R.n[tipo][2](riv);
