/* ============================================================
   LIGA ONLINE, CLASIFICACIONES, RETO DEL DÍA, LOGROS Y COMPARTIR
   ------------------------------------------------------------
   El servidor es «woodpetankers-liga» (Cloudflare Workers + D1; su código, en tools/liga/). Aquí:
   - quién eres para el servidor: un identificador y una clave al azar, guardados en el móvil (wpk_p3d_liga), y el
     apodo, el mismo de «Por internet» (wpk_p3d_name). Se pueden llevar a otro móvil con un código (perfil);
   - los resultados que se envían: partidas contra la máquina, el reto del día y las partidas de la liga (las de dos
     móviles: cuentan cuando los dos mandan el mismo resultado). Sin conexión, las partidas contra la máquina y el reto
     se guardan en una cola (wpk_p3d_cola) y se envían en cuanto vuelve;
   - las pantallas: clasificación (liga, reto, rachas y bola más cerca), perfil de cada jugador y logros;
   - la imagen para compartir un resultado.
   Si el servidor no está (o no contesta), el juego sigue igual: solo se avisa en estas pantallas.
   Los textos (castellano / catalán), en L, al principio.
============================================================ */
import { LANG } from './i18n.js?v=9';
import * as Retos from './retos.js?v=1';   // (el mismo ?v= que en main.js)

const Q = new URLSearchParams(location.search);
// (para las pruebas: ?liga=http://127.0.0.1:8787 usa otro servidor)
export const LIGA_URL = (Q.get('liga') || 'https://weathered-wildflower-df4b.servidor-multijugador.workers.dev').replace(/\/+$/, '');
const CREST = new URL('../../img/woodpetankers-escudo-320.webp', import.meta.url).href;
const GAME_URL = 'https://woodpeckers.es/' + (LANG === 'ca' ? 'ca/' : '') + 'woodpetankers-juego.html';

/* ---------- textos ---------- */
const ES = {
  ranking: 'Clasificación', profile: 'Perfil y logros', achievements: 'Logros', daily: 'Reto del día',
  tabs: { liga: 'Liga online', reto: 'Reto del día', racha: 'Rachas', cerca: 'Más cerca' },
  general: 'General', month: 'Este mes', always: 'Siempre', today: 'Hoy', yesterday: 'Ayer',
  diff: { easy: 'Fácil', normal: 'Normal', hard: 'Difícil' },
  div: { aprendiz: 'Aprendiz', barrio: 'Barrio', pista: 'Pista', club: 'Club', leyenda: 'Leyenda' },
  division: (d) => 'División ' + d,
  loading: 'Cargando…', empty: 'Todavía no hay nadie. ¡Estrena la tabla!',
  offline: 'La clasificación no está disponible ahora mismo. Tus partidas se guardan y se enviarán en cuanto se pueda.',
  you: 'Tú', back: 'Atrás', close: 'Cerrar', save: 'Guardar', of: 'de',
  pts: 'pts', wins: 'victorias', played: 'partidas', streakV: 'seguidas', cm: 'cm',
  valueLiga: (v) => v + ' pts', valueMes: (v) => (v > 0 ? '+' : '') + v,
  valueRacha: (v) => v + (v === 1 ? ' victoria' : ' victorias'), valueCm: (v) => (v >= 3000 ? '—' : fmtCm(v)),
  extraLiga: (e) => e.ganadas + ' de ' + e.partidas + ' ganadas', extraMes: (e) => e.partidas + (e.partidas === 1 ? ' partida' : ' partidas'),
  extraReto: (e) => e.intentos + (e.intentos === 1 ? ' intento' : ' intentos'),
  ligaWhy: 'Juega «Por internet» o «Juntos» con tu apodo: cada partida terminada suma o resta puntos según el nivel del rival. Al empezar el mes, la tabla de «Este mes» vuelve a cero.',
  retoWhy: 'La misma tirada para todos: tres bolas para dejar una lo más cerca posible del boliche. Tres intentos al día; cuenta el mejor.',
  rachaWhy: 'Victorias seguidas contra la máquina, en cada dificultad.',
  cercaWhy: 'La bola más cerca del boliche en una partida contra la máquina.',
  noName: 'Ponte un apodo para salir en la clasificación.',
  nickLabel: 'Tu apodo', nickPh: 'Cómo te verán los demás',
  setNick: 'Poner apodo',
  nickWhy: 'Al guardar tu apodo entras en la clasificación: desde entonces se envían tus resultados (contra la máquina, el reto del día y la liga) con ese apodo. Puedes borrarlo todo cuando quieras, aquí abajo.',
  err: { apodo_invalido: 'Ese apodo no vale: de 2 a 16 letras o números.', apodo_ofensivo: 'Ese apodo no está permitido.', apodo_cogido: 'Ese apodo ya lo tiene otra persona.', red: 'No se ha podido conectar con la clasificación.', otro: 'Algo ha fallado. Prueba otra vez.' },
  saved: 'Apodo guardado',
  rank: (p, t) => p + 'º de ' + t,
  lastGames: 'Últimas partidas', rivals: 'Rivales', h2h: (g, p) => g + '–' + p,
  noGames: 'Aún no ha jugado ninguna partida de la liga.',
  retired: 'Jugador retirado',
  bestElo: 'Mejor marca', monthPts: 'Puntos este mes', streakNow: 'Racha',
  nextDiv: (d, n) => 'A ' + n + ' pts de ' + d, topDiv: 'La división más alta',
  // perfil
  moveTitle: 'Llévate tu perfil a otro móvil',
  moveWhy: 'Copia este código y pégalo en el otro móvil (Perfil y logros → «Tengo un código»). Quien lo tenga juega con tu perfil: no lo compartas.',
  copy: 'Copiar código', copied: 'Código copiado', haveCode: 'Tengo un código', codePh: 'Pega aquí el código', useCode: 'Usar este código',
  badCode: 'Ese código no es válido.', codeOk: 'Perfil recuperado',
  delTitle: 'Borrar mi perfil de la clasificación', delWhy: 'Se borran tu apodo, tus resultados y tus partidas de la liga (en las de tus rivales saldrás como «Jugador retirado»). No se puede deshacer.',
  delBtn: 'Borrar mi perfil', delSure: 'Pulsa otra vez para confirmar', deleted: 'Perfil borrado',
  logrosN: (a, b) => a + ' de ' + b,
  locked: 'Por conseguir',
  newAch: 'Nuevo logro',
  // liga al acabar
  ligaTitle: 'Liga online', ligaSending: 'Enviando el resultado a la liga…', ligaWaiting: (n) => 'Esperando a que ' + n + ' confirme el resultado…',
  ligaNoName: 'Esta partida no cuenta para la liga: ponte un apodo para la próxima.',
  ligaRivalNoName: (n) => 'Esta partida no cuenta para la liga: ' + n + ' no está en la clasificación.',
  ligaOffline: 'No se ha podido enviar a la liga (sin conexión con la clasificación).',
  ligaTimeout: 'Tu rival no ha confirmado el resultado: esta partida no cuenta.',
  ligaMismatch: 'Los dos móviles no dan el mismo resultado: esta partida no cuenta.',
  ligaUp: (d) => '¡Subes a ' + d + '!', ligaDown: (d) => 'Bajas a ' + d,
  posMove: (a, b) => (a === null ? 'Entras en la tabla: ' + b + 'º' : a === b ? 'Sigues ' + b + 'º' : (b < a ? 'Subes al ' : 'Bajas al ') + b + 'º'),
  vsRecord: (n, g, p) => 'Contra ' + n + ': ' + g + '–' + p,
  rivalGot: (n, d) => n + ' ' + (d >= 0 ? '+' : '') + d,
  // fin contra la máquina / reto
  posLine: (what, p, t) => what + ': ' + p + 'º de ' + t,
  posRacha: (d) => 'Racha en ' + d, posCerca: 'Bola más cerca del mes',
  queued: 'Sin conexión: se enviará a la clasificación más tarde.',
  // reto del día
  retoTitle: 'Reto del día', retoDate: (d) => d,
  retoRules: (riv) => 'El boliche ya está en la pista y ' + riv + ' ha dejado dos bolas por en medio. Tienes tres bolas: deja una lo más cerca que puedas. Puedes tirar para sacar las suyas (o la tuya).',
  retoTries: (n) => n === 0 ? 'Ya has hecho tus tres intentos de hoy: puedes seguir practicando (no cuenta).' : 'Te ' + (n === 1 ? 'queda 1 intento' : 'quedan ' + n + ' intentos') + ' de hoy (cuenta el mejor).',
  retoBest: (cm, p, t) => 'Tu mejor marca de hoy: ' + fmtReto(cm) + (p ? ' · ' + p + 'º de ' + t : ''),
  retoGo: 'Empezar intento', retoPractice: 'Practicar', retoPick: 'Elige con quién lo intentas',
  retoBall: (n) => 'Bola ' + n + ' de 3', retoNow: (cm) => 'Tu mejor bola: ' + fmtCm(cm),
  retoDone: 'Reto terminado', retoResult: 'Tu marca', retoNoMark: 'Sin marca', retoJackOut: 'El boliche ha salido: intento sin marca.',
  retoAgain: 'Otro intento', retoPracticeAgain: 'Practicar otra vez', retoTable: 'Ver la clasificación',
  retoOfficial: (i) => 'Intento oficial ' + i + ' de 3', retoPracticeTag: 'Práctica (no cuenta)',
  retoTitleBtn: 'Reto del día', retoTitleSub: (n, best) => best !== null ? 'Hoy: ' + fmtReto(best) + (n ? ' · ' + n + (n === 1 ? ' intento' : ' intentos') : ' · hecho') : (n === 3 ? '3 intentos' : n + (n === 1 ? ' intento' : ' intentos')),
  retoAbandon: 'El intento que dejaste a medias cuenta como sin marca.',
  // compartir
  share: 'Compartir', shareText: (t) => t + ' ¿Me superas? Juega gratis a Woodpetanker\'s:', shareSaved: 'Imagen guardada',
  shareWin: '¡He ganado!', shareLose: 'Revancha pendiente', shareReto: 'Reto del día', shareLiga: 'Liga online',
  shareFooter: 'Juega gratis en woodpeckers.es',
  // título
  rankBtn: 'Clasificación', achBtn: 'Perfil y logros',
};
const CA = {
  ranking: 'Classificació', profile: 'Perfil i fites', achievements: 'Fites', daily: 'Repte del dia',
  tabs: { liga: 'Lliga en línia', reto: 'Repte del dia', racha: 'Ratxes', cerca: 'Més a prop' },
  general: 'General', month: 'Aquest mes', always: 'Sempre', today: 'Avui', yesterday: 'Ahir',
  diff: { easy: 'Fàcil', normal: 'Normal', hard: 'Difícil' },
  div: { aprendiz: 'Aprenent', barrio: 'Barri', pista: 'Pista', club: 'Club', leyenda: 'Llegenda' },
  division: (d) => 'Divisió ' + d,
  loading: 'Carregant…', empty: 'Encara no hi ha ningú. Estrena la taula!',
  offline: 'La classificació no està disponible ara mateix. Les teves partides es guarden i s’enviaran tan aviat com es pugui.',
  you: 'Tu', back: 'Enrere', close: 'Tanca', save: 'Desa', of: 'de',
  pts: 'pts', wins: 'victòries', played: 'partides', streakV: 'seguides', cm: 'cm',
  valueLiga: (v) => v + ' pts', valueMes: (v) => (v > 0 ? '+' : '') + v,
  valueRacha: (v) => v + (v === 1 ? ' victòria' : ' victòries'), valueCm: (v) => (v >= 3000 ? '—' : fmtCm(v)),
  extraLiga: (e) => e.ganadas + ' de ' + e.partidas + ' guanyades', extraMes: (e) => e.partidas + (e.partidas === 1 ? ' partida' : ' partides'),
  extraReto: (e) => e.intentos + (e.intentos === 1 ? ' intent' : ' intents'),
  ligaWhy: 'Juga «Per internet» o «Junts» amb el teu àlies: cada partida acabada suma o resta punts segons el nivell del rival. Quan comença el mes, la taula d’«Aquest mes» torna a zero.',
  retoWhy: 'La mateixa tirada per a tothom: tres boles per deixar-ne una tan a prop del bolitx com es pugui. Tres intents al dia; compta el millor.',
  rachaWhy: 'Victòries seguides contra la màquina, a cada dificultat.',
  cercaWhy: 'La bola més a prop del bolitx en una partida contra la màquina.',
  noName: 'Posa’t un àlies per sortir a la classificació.',
  nickLabel: 'El teu àlies', nickPh: 'Com et veuran els altres',
  setNick: 'Posar àlies',
  nickWhy: 'En desar el teu àlies entres a la classificació: des d’aleshores s’envien els teus resultats (contra la màquina, el repte del dia i la lliga) amb aquest àlies. Ho pots esborrar tot quan vulguis, aquí a sota.',
  err: { apodo_invalido: 'Aquest àlies no val: de 2 a 16 lletres o números.', apodo_ofensivo: 'Aquest àlies no està permès.', apodo_cogido: 'Aquest àlies ja el té una altra persona.', red: 'No s’ha pogut connectar amb la classificació.', otro: 'Alguna cosa ha fallat. Torna-ho a provar.' },
  saved: 'Àlies desat',
  rank: (p, t) => p + 'è de ' + t,
  lastGames: 'Últimes partides', rivals: 'Rivals', h2h: (g, p) => g + '–' + p,
  noGames: 'Encara no ha jugat cap partida de la lliga.',
  retired: 'Jugador retirat',
  bestElo: 'Millor marca', monthPts: 'Punts aquest mes', streakNow: 'Ratxa',
  nextDiv: (d, n) => 'A ' + n + ' pts de ' + d, topDiv: 'La divisió més alta',
  moveTitle: 'Emporta’t el perfil a un altre mòbil',
  moveWhy: 'Copia aquest codi i enganxa’l a l’altre mòbil (Perfil i fites → «Tinc un codi»). Qui el tingui juga amb el teu perfil: no el comparteixis.',
  copy: 'Copia el codi', copied: 'Codi copiat', haveCode: 'Tinc un codi', codePh: 'Enganxa aquí el codi', useCode: 'Fes servir aquest codi',
  badCode: 'Aquest codi no és vàlid.', codeOk: 'Perfil recuperat',
  delTitle: 'Esborrar el meu perfil de la classificació', delWhy: 'S’esborren el teu àlies, els teus resultats i les teves partides de la lliga (a les dels teus rivals sortiràs com a «Jugador retirat»). No es pot desfer.',
  delBtn: 'Esborra el meu perfil', delSure: 'Torna-hi a prémer per confirmar', deleted: 'Perfil esborrat',
  logrosN: (a, b) => a + ' de ' + b,
  locked: 'Per aconseguir',
  newAch: 'Nova fita',
  ligaTitle: 'Lliga en línia', ligaSending: 'Enviant el resultat a la lliga…', ligaWaiting: (n) => 'Esperant que ' + n + ' confirmi el resultat…',
  ligaNoName: 'Aquesta partida no compta per a la lliga: posa’t un àlies per a la propera.',
  ligaRivalNoName: (n) => 'Aquesta partida no compta per a la lliga: ' + n + ' no és a la classificació.',
  ligaOffline: 'No s’ha pogut enviar a la lliga (sense connexió amb la classificació).',
  ligaTimeout: 'El teu rival no ha confirmat el resultat: aquesta partida no compta.',
  ligaMismatch: 'Els dos mòbils no donen el mateix resultat: aquesta partida no compta.',
  ligaUp: (d) => 'Puges a ' + d + '!', ligaDown: (d) => 'Baixes a ' + d,
  posMove: (a, b) => (a === null ? 'Entres a la taula: ' + b + 'è' : a === b ? 'Continues ' + b + 'è' : (b < a ? 'Puges al ' : 'Baixes al ') + b + 'è'),
  vsRecord: (n, g, p) => 'Contra ' + n + ': ' + g + '–' + p,
  rivalGot: (n, d) => n + ' ' + (d >= 0 ? '+' : '') + d,
  posLine: (what, p, t) => what + ': ' + p + 'è de ' + t,
  posRacha: (d) => 'Ratxa a ' + d, posCerca: 'Bola més a prop del mes',
  queued: 'Sense connexió: s’enviarà a la classificació més tard.',
  retoTitle: 'Repte del dia', retoDate: (d) => d,
  retoRules: (riv) => 'El bolitx ja és a la pista i ' + riv + ' hi ha deixat dues boles pel mig. Tens tres boles: deixa’n una tan a prop com puguis. Pots tirar per treure les seves (o la teva).',
  retoTries: (n) => n === 0 ? 'Ja has fet els tres intents d’avui: pots continuar practicant (no compta).' : 'Et ' + (n === 1 ? 'queda 1 intent' : 'queden ' + n + ' intents') + ' d’avui (compta el millor).',
  retoBest: (cm, p, t) => 'La teva millor marca d’avui: ' + fmtReto(cm) + (p ? ' · ' + p + 'è de ' + t : ''),
  retoGo: 'Comença l’intent', retoPractice: 'Practica', retoPick: 'Tria amb qui ho intentes',
  retoBall: (n) => 'Bola ' + n + ' de 3', retoNow: (cm) => 'La teva millor bola: ' + fmtCm(cm),
  retoDone: 'Repte acabat', retoResult: 'La teva marca', retoNoMark: 'Sense marca', retoJackOut: 'El bolitx ha sortit: intent sense marca.',
  retoAgain: 'Un altre intent', retoPracticeAgain: 'Torna a practicar', retoTable: 'Mira la classificació',
  retoOfficial: (i) => 'Intent oficial ' + i + ' de 3', retoPracticeTag: 'Pràctica (no compta)',
  retoTitleBtn: 'Repte del dia', retoTitleSub: (n, best) => best !== null ? 'Avui: ' + fmtReto(best) + (n ? ' · ' + n + (n === 1 ? ' intent' : ' intents') : ' · fet') : (n === 3 ? '3 intents' : n + (n === 1 ? ' intent' : ' intents')),
  retoAbandon: 'L’intent que vas deixar a mitges compta com a sense marca.',
  share: 'Comparteix', shareText: (t) => t + ' Em superes? Juga gratis a Woodpetanker\'s:', shareSaved: 'Imatge desada',
  shareWin: 'He guanyat!', shareLose: 'Revenja pendent', shareReto: 'Repte del dia', shareLiga: 'Lliga en línia',
  shareFooter: 'Juga gratis a woodpeckers.es',
  rankBtn: 'Classificació', achBtn: 'Perfil i fites',
};
export const L = LANG === 'ca' ? CA : ES;
// 3,5 cm / 12 cm / 1,2 m
function fmtCm(v) { if (v === null || v === undefined) return '—'; v = Number(v); return v >= 100 ? (v / 100).toFixed(2).replace('.', ',').replace(/,?0+$/, '') + ' m' : (Math.round(v * 10) / 10).toString().replace('.', ',') + ' cm'; }
export { fmtCm };
// la marca de un reto, tal como la guarda el servidor (cm o, en los de puntos, 2900 − puntos), dicha como toca ese día
export function fmtReto(v, dia = hoy()) { const t = Retos.tipoDe(dia), x = Retos.deServidor(t, v); return x === null ? '—' : Retos.esPuntos(t) ? Retos.R.pts(x) : fmtCm(x); }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- divisiones (las mismas cuentas que el servidor) ---------- */
export const DIVS = [
  { k: 'aprendiz', min: -Infinity, n: 1, col: '#9c8a78' },
  { k: 'barrio', min: 900, n: 2, col: '#d08a4c' },
  { k: 'pista', min: 1050, n: 3, col: '#c9d2db' },
  { k: 'club', min: 1200, n: 4, col: '#fcbf49' },
  { k: 'leyenda', min: 1350, n: 5, col: '#ff5a5f' },
];
export const divOf = (elo) => { let d = DIVS[0]; for (const x of DIVS) if (elo >= x.min) d = x; return d; };
const divByKey = (k) => DIVS.find((d) => d.k === k) || DIVS[0];
// el escudo de la división: tantas bolas como el nivel (la leyenda, con corona)
export function divBadge(k, size = 22) {
  const d = divByKey(k), balls = d.k === 'leyenda' ? 3 : d.n;
  const cx = (i) => 12 + (i - (balls - 1) / 2) * 5.2;
  const dots = Array.from({ length: balls }, (_, i) => `<circle cx="${cx(i)}" cy="${d.k === 'leyenda' ? 14.5 : 13}" r="2.1" fill="#120c0a"/>`).join('');
  const crown = d.k === 'leyenda' ? '<path d="M7.5 9.5l2-3 2.5 2.2L14.5 6.5l2 3z" fill="#120c0a"/>' : '';
  return `<svg class="lg-badge" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="M12 2l8 3v6.2c0 5-3.4 8.6-8 10.8C7.4 19.8 4 16.2 4 11.2V5z" fill="${d.col}"/>${crown}${dots}</svg>`;
}
export const divName = (k) => L.div[divByKey(k).k];

/* ---------- almacenamiento ---------- */
const ls = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
const lsJSON = (k, d) => { try { const v = JSON.parse(ls(k) || 'null'); return v === null ? d : v; } catch (e) { return d; } };
const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const HEX32 = /^[0-9a-f]{32}$/;
const K_ID = 'wpk_p3d_liga', K_NAME = 'wpk_p3d_name', K_ME = 'wpk_p3d_liga_yo', K_QUEUE = 'wpk_p3d_cola', K_ACH = 'wpk_p3d_logros', K_RETO = 'wpk_p3d_reto';

export function ident() {
  let o = lsJSON(K_ID, null);
  if (!o || !HEX32.test(o.id) || !HEX32.test(o.clave)) { o = { id: hex(16), clave: hex(16) }; lsSet(K_ID, JSON.stringify(o)); }
  return o;
}
const cleanName = (s) => String(s || '').replace(/[<>&"`|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
export const me = () => lsJSON(K_ME, null);   // { id, apodo, elo, division, partidas, ganadas } tal como lo dio el servidor
// En la clasificación solo está quien lo ha pedido: al guardar su apodo en «Mi perfil» (no basta con haber escrito un
// nombre para jugar por internet). Desde entonces, sus partidas se envían solas; al borrar el perfil, se acabó.
export const registrado = () => { const m = me(); return !!(m && m.id === ident().id && m.apodo); };
export const apodo = () => (registrado() ? me().apodo : '');
const sugerido = () => cleanName(ls(K_NAME));   // (para rellenar el campo del apodo la primera vez)

/* ---------- el servidor ---------- */
// fecha de hoy (y el mes) en Madrid, como el servidor
const madrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
export const hoy = (d = new Date()) => madrid.format(d);
export const ayer = () => hoy(new Date(Date.now() - 864e5));
async function api(path, body, { timeout = 9000 } = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  let r;
  try {
    r = await fetch(LIGA_URL + path, body === undefined ? { signal: ctl.signal } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
  } catch (e) { throw Object.assign(new Error('red'), { code: 'red' }); } finally { clearTimeout(t); }
  let j = null; try { j = await r.json(); } catch (e) { /* sin cuerpo */ }
  if (!r.ok) {
    if (j && j.error === 'jugador' && body && body.id === ident().id) { try { localStorage.removeItem(K_ME); } catch (e) { /* nada */ } }   // (borrado desde el servidor)
    throw Object.assign(new Error((j && j.error) || 'otro'), { code: (j && j.error) || (r.status >= 500 ? 'red' : 'otro'), status: r.status });
  }
  return j || {};
}
const auth = () => { const { id, clave } = ident(); return { id, clave }; };
const errText = (e) => L.err[e && e.code] || L.err.otro;

// darse de alta (o cambiar el apodo), desde «Mi perfil». Devuelve { ok, jugador } o { error: texto }
export async function registrar(nombre) {
  nombre = cleanName(nombre);
  if (nombre.length < 2) return { error: L.err.apodo_invalido };
  try {
    const r = await api('/jugador', { ...auth(), apodo: nombre });
    lsSet(K_ME, JSON.stringify({ ...r.jugador })); lsSet(K_NAME, r.jugador.apodo);
    return { ok: true, jugador: r.jugador };
  } catch (e) { return { error: errText(e), code: e.code }; }
}

/* ---------- cola: lo que no se pudo enviar se manda después ---------- */
function enqueue(path, body) {
  const q = lsJSON(K_QUEUE, []);
  q.push({ path, body, t: Date.now() }); lsSet(K_QUEUE, JSON.stringify(q.slice(-30)));
}
let flushing = false;
export async function flush() {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    let q = lsJSON(K_QUEUE, []);
    while (q.length) {
      const it = q[0];
      if (!registrado()) break;
      try { await api(it.path, { ...it.body, ...auth() }); }
      catch (e) { if (e.code === 'red') break; /* rechazada (p. ej. un reto de otro día): fuera */ }
      q = lsJSON(K_QUEUE, []); q.shift(); lsSet(K_QUEUE, JSON.stringify(q));
    }
  } finally { flushing = false; }
}
addEventListener('online', () => flush());

// Una partida contra la máquina. Devuelve las posiciones (o null: sin apodo, sin servidor —y entonces va a la cola—)
export async function enviarCpu(d) {
  if (!apodo()) return null;
  const body = { dif: d.dif, gano: !!d.gano, yo: d.yo | 0, maquina: d.maquina | 0, mejorCm: d.mejorCm === null ? null : Math.max(0, Math.min(3000, +d.mejorCm)), carreaux: d.carreaux | 0, racha: d.racha | 0 };
  try { return await api('/partida/cpu', { ...auth(), ...body }); }
  catch (e) { if (e.code === 'red') { enqueue('/partida/cpu', body); return { queued: true }; } return null; }
}

/* ---------- reto del día ---------- */
// El escenario del día sale de la fecha: el mismo para todos (semilla) y los intentos que llevas, en el móvil
export function semillaReto(dia = hoy()) {
  let h = 2166136261;
  for (const ch of 'woodpetankers|' + dia) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// (los intentos y la mejor marca de hoy, guardados aquí: así se ven también sin conexión)
export function retoLocal(dia = hoy()) {
  const r = lsJSON(K_RETO, null);
  return r && r.dia === dia ? r : { dia, intentos: 0, mejor: null, enCurso: false, pos: null, total: null };
}
const saveReto = (r) => lsSet(K_RETO, JSON.stringify(r));
export const retoRestantes = (dia = hoy()) => Math.max(0, 3 - retoLocal(dia).intentos);
// al lanzar la primera bola de un intento oficial: cuenta aunque se deje a medias (si no, bastaría salir al ir mal)
export function retoEmpieza() { const r = retoLocal(); r.enCurso = true; saveReto(r); }
// un intento que se quedó a medias (se cerró el juego): cuenta como sin marca
export async function retoPendiente() {
  const r = retoLocal();
  if (!r.enCurso) return false;
  await retoTermina(null, []);
  return true;
}
// fin de un intento oficial: cm (o null, sin marca) → { intento, restantes, mejor, pos, total, queued }
export async function retoTermina(cm, tiradas) {
  const r = retoLocal();
  r.enCurso = false; r.intentos = Math.min(3, r.intentos + 1);
  if (cm !== null && (r.mejor === null || cm < r.mejor)) r.mejor = cm;
  saveReto(r);
  const body = { dia: r.dia, cm: cm === null ? 3000 : Math.max(0, Math.min(3000, Math.round(cm * 10) / 10)), tiradas: tiradas.slice(0, 3).map((x) => (x === null ? 3000 : Math.round(x * 10) / 10)) };
  if (!apodo()) return { intento: r.intentos, restantes: 3 - r.intentos, mejor: r.mejor, pos: null, total: null, local: true };
  try {
    const s = await api('/reto', { ...auth(), ...body });
    const rr = retoLocal(); rr.mejor = s.mejor >= 3000 ? null : s.mejor; rr.intentos = s.intento; rr.pos = s.pos; rr.total = s.total; saveReto(rr);
    return { ...s, mejor: rr.mejor };
  } catch (e) {
    if (e.code === 'red') { enqueue('/reto', body); return { intento: r.intentos, restantes: 3 - r.intentos, mejor: r.mejor, queued: true }; }
    if (e.code === 'sin_intentos') { const rr = retoLocal(); rr.intentos = 3; saveReto(rr); }
    return { intento: r.intentos, restantes: Math.max(0, 3 - r.intentos), mejor: r.mejor };
  }
}
// lo que dice el servidor de hoy (por si se jugó en otro móvil con el mismo perfil)
export async function retoEstado() {
  if (!registrado()) return retoLocal();
  try {
    const s = await api('/reto/estado?id=' + ident().id + '&dia=' + hoy());
    const r = retoLocal();
    r.intentos = Math.max(r.intentos, s.intentos | 0); if (s.mejor !== null && s.mejor < 3000 && (r.mejor === null || s.mejor < r.mejor)) r.mejor = s.mejor;
    r.pos = s.pos; r.total = s.total; saveReto(r);
    return r;
  } catch (e) { return retoLocal(); }
}

/* ---------- liga: el resultado de una partida entre dos móviles ---------- */
export const nuevaPartida = () => hex(10);
// Manda el resultado y espera a que el rival mande el suyo (cada 2 s, hasta 40 s). onState(estado, datos) va contando
// lo que pasa: 'enviando', 'esperando', 'confirmada' (datos = resultado), 'discrepancia', 'tiempo', 'red', 'sinapodo'
export async function ligaReportar({ partida, rival, yo, el, objetivo, stats }, onState) {
  if (!apodo()) { onState('sinapodo'); return; }
  onState('enviando');
  const body = { ...auth(), partida, rival, yo: yo | 0, el: el | 0, objetivo: objetivo === 13 ? 13 : 7, stats: { carreaux: stats.carreaux | 0, mejorCm: stats.mejorCm === null ? null : Math.max(0, Math.min(3000, Math.round(stats.mejorCm * 10) / 10)) } };
  let res;
  for (let k = 0; k < 3; k++) {
    try { res = await api('/liga/partida', body); break; } catch (e) { if (e.code !== 'red' || k === 2) { onState(e.code === 'red' ? 'red' : 'discrepancia'); return; } await sleep(1500); }
  }
  const t0 = Date.now();
  while (res.estado === 'pendiente' && Date.now() - t0 < 40000) {
    onState('esperando');
    await sleep(2000);
    try { res = await api('/liga/partida/' + partida + '?id=' + ident().id); } catch (e) { /* se reintenta */ }
  }
  if (res.estado === 'confirmada') {
    const m = me() || {}; lsSet(K_ME, JSON.stringify({ ...m, elo: res.resultado.elo, division: res.resultado.division }));
    onState('confirmada', res.resultado);
  } else onState(res.estado === 'discrepancia' ? 'discrepancia' : 'tiempo');
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/* ============================================================
   LOGROS (en el móvil; no necesitan servidor)
============================================================ */
const ICO = {
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H5a2 2 0 0 0 0 4h2.5M17 6h2a2 2 0 0 1 0 4h-2.5M12 14v4M8 20h8"/>',
  bolt: '<path d="M13 2 5 13h6l-1 9 8-11h-6z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  up: '<path d="M4 17l6-6 4 4 6-7"/><path d="M15 8h5v5"/>',
  flame: '<path d="M12 21c-4 0-6-2.7-6-6 0-4 4-6 4-10 3 2 8 5.5 8 10 0 3.3-2 6-6 6z"/><path d="M12 21c-1.7 0-2.6-1.2-2.6-2.6 0-1.8 1.6-2.6 2.6-4.4 1 1.8 2.6 2.6 2.6 4.4 0 1.4-.9 2.6-2.6 2.6z"/>',
  skull: '<path d="M12 3a8 8 0 0 0-5 14.2V20h10v-2.8A8 8 0 0 0 12 3z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  podium: '<path d="M9 8h6v12H9zM3 13h6v7H3zM15 11h6v9h-6z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  medal: '<circle cx="12" cy="15" r="5"/><path d="M8.5 11 6 3h4l2 5 2-5h4l-2.5 8"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  team: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2.5 20a5.5 5.5 0 0 1 11 0M10.5 20a5.5 5.5 0 0 1 11 0"/>',
};
const ACH = {
  es: {
    primera: ['Primera victoria', 'Gana una partida.'], carreau: ['¡Carreau!', 'Saca una bola rival y quédate en su sitio.'],
    fanny: ['Fanny', 'Gana sin que el rival marque un solo punto (en la petanca, al que pierde así le toca «besar a Fanny»).'],
    remontada: ['Remontada', 'Gana una partida después de ir perdiendo por 5 puntos o más.'],
    racha5: ['Imparable', 'Encadena 5 victorias seguidas contra la máquina.'], dificil: ['Sin miedo', 'Gana a la máquina en Difícil.'],
    cm1: ['Al milímetro', 'Deja una bola a 1 cm o menos del boliche.'], reto: ['Reto cumplido', 'Termina un intento oficial del reto del día.'],
    retotop: ['Podio del día', 'Acaba el reto del día entre los tres primeros.'], liga1: ['Debut en la liga', 'Juega tu primera partida de la liga online.'],
    liga10: ['Veterano', 'Gana 10 partidas de la liga online.'], club: ['Socio de club', 'Llega a la división Club de la liga.'],
    leyenda: ['Leyenda del barrio', 'Llega a la división Leyenda.'], todos: ['Todo el equipo', 'Gana una partida con cada uno de los nueve jugadores.'],
  },
  ca: {
    primera: ['Primera victòria', 'Guanya una partida.'], carreau: ['Carreau!', 'Treu una bola rival i queda’t al seu lloc.'],
    fanny: ['Fanny', 'Guanya sense que el rival faci ni un punt (a la petanca, a qui perd així li toca «fer un petó a la Fanny»).'],
    remontada: ['Remuntada', 'Guanya una partida després d’anar perdent de 5 punts o més.'],
    racha5: ['Imparable', 'Encadena 5 victòries seguides contra la màquina.'], dificil: ['Sense por', 'Guanya la màquina en Difícil.'],
    cm1: ['Al mil·límetre', 'Deixa una bola a 1 cm o menys del bolitx.'], reto: ['Repte superat', 'Acaba un intent oficial del repte del dia.'],
    retotop: ['Podi del dia', 'Acaba el repte del dia entre els tres primers.'], liga1: ['Debut a la lliga', 'Juga la teva primera partida de la lliga en línia.'],
    liga10: ['Veterà', 'Guanya 10 partides de la lliga en línia.'], club: ['Soci de club', 'Arriba a la divisió Club de la lliga.'],
    leyenda: ['Llegenda del barri', 'Arriba a la divisió Llegenda.'], todos: ['Tot l’equip', 'Guanya una partida amb cadascun dels nou jugadors.'],
  },
};
const ACH_ICO = { primera: 'trophy', carreau: 'bolt', fanny: 'heart', remontada: 'up', racha5: 'flame', dificil: 'skull', cm1: 'target', reto: 'cal', retotop: 'podium', liga1: 'globe', liga10: 'medal', club: 'crown', leyenda: 'crown', todos: 'team' };
const achText = (k) => ACH[LANG][k];
const icon = (name, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[name]}</svg>`;
export const logros = () => lsJSON(K_ACH, { got: {}, winsWith: {}, ligaWins: 0 });
const saveLogros = (o) => lsSet(K_ACH, JSON.stringify(o));
// Lo que ha pasado en una partida o en el reto: se desbloquea lo que toque y se anuncia
export function logrosTras(ev) {
  const o = logros(), add = [];
  const got = (k) => { if (!o.got[k]) { o.got[k] = Date.now(); add.push(k); } };
  if (ev.gano) {
    got('primera');
    if (ev.rivalPts === 0) got('fanny');
    if (ev.maxDeficit >= 5) got('remontada');
    if (ev.char) { o.winsWith[ev.char] = (o.winsWith[ev.char] || 0) + 1; if (Object.keys(o.winsWith).length >= 9) got('todos'); }
    if (ev.dif === 'hard') got('dificil');
    if (ev.liga) o.ligaWins = (o.ligaWins || 0) + 1;
  }
  if (ev.carreaux > 0) got('carreau');
  if (ev.mejorCm !== null && ev.mejorCm !== undefined && ev.mejorCm <= 1) got('cm1');
  if (ev.racha >= 5) got('racha5');
  if (ev.reto) got('reto');
  if (ev.retoPos && ev.retoPos <= 3) got('retotop');
  if (ev.liga) got('liga1');
  if ((o.ligaWins || 0) >= 10) got('liga10');
  if (ev.elo >= 1200) got('club');
  if (ev.elo >= 1350) got('leyenda');
  saveLogros(o);
  add.forEach((k) => { popQ.push(k); });
  if (add.length && !popBusy) { popBusy = true; setTimeout(nextPop, 900); }
  return add;
}
// (de uno en uno: cada aviso espera a que se vaya el anterior)
const popQ = []; let popBusy = false;
function nextPop() { const k = popQ.shift(); if (!k) { popBusy = false; return; } announce(k); setTimeout(nextPop, 3300); }
// el aviso de un logro nuevo: una tarjeta que baja desde arriba
function announce(k) {
  const [t, d] = achText(k);
  const el = document.createElement('div');
  el.className = 'lg-ach-pop'; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="lg-ach-ico">${icon(ACH_ICO[k], 26)}</span><span><small>${L.newAch}</small><b>${esc(t)}</b><em>${esc(d)}</em></span>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 600); }, 2700);
}

/* ============================================================
   PANTALLAS: clasificación, perfiles, mi perfil y logros
============================================================ */
let panel = null;
function modal(cls, html) {
  closePanel();
  const wrap = document.createElement('div');
  wrap.className = 'p3d-modal lg-modal';
  wrap.innerHTML = `<div class="p3d-panel lg-panel ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(wrap);
  const esc2 = (e) => { if (e.key === 'Escape') closePanel(); };
  addEventListener('keydown', esc2);
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-lg=close]')) closePanel(); });
  panel = { wrap, off: () => removeEventListener('keydown', esc2), back: null };
  return wrap.firstElementChild;
}
export function closePanel() { if (panel) { panel.off(); panel.wrap.remove(); const b = panel.back; panel = null; if (b) b(); } }

// la cabecera de los paneles: quién eres (apodo y división) o el botón para ponerte apodo
function meChip() {
  const m = me();
  if (!apodo()) return `<button class="lg-me lg-me-empty" type="button" data-lg="nick">${L.setNick}</button>`;
  const d = m && m.division ? m.division : null;
  return `<button class="lg-me" type="button" data-lg="profile">${d ? divBadge(d, 20) : ''}<b>${esc(apodo())}</b>${m && m.partidas ? `<span>${m.elo}</span>` : ''}</button>`;
}

const STATE = { tab: 'liga', ligaP: 'general', racha: 'hard', rachaP: 'siempre', cercaP: 'mes', retoD: 'hoy' };
export function abrirClasificacion(tab, onClose, filtros) {
  if (tab) STATE.tab = tab;
  if (filtros) Object.assign(STATE, filtros);
  const p = modal('lg-rank', `
    <div class="lg-head"><h2>${L.ranking}</h2>${meChip()}<button class="lg-x" type="button" data-lg="close" aria-label="${L.close}">×</button></div>
    <div class="lg-tabs" role="tablist">${Object.entries(L.tabs).map(([k, t]) => `<button role="tab" type="button" data-tab="${k}" aria-selected="${k === STATE.tab}">${t}</button>`).join('')}</div>
    <div class="lg-filters" data-k="filters"></div>
    <p class="lg-why" data-k="why"></p>
    <div class="lg-list" data-k="list" aria-live="polite"></div>`);
  panel.back = onClose || null;
  p.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { STATE.tab = t.dataset.tab; p.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === t))); paintRank(p); return; }
    const f = e.target.closest('[data-f]'); if (f) { STATE[f.dataset.f] = f.dataset.v; paintRank(p); return; }
    const row = e.target.closest('[data-player]'); if (row) { verJugador(row.dataset.player, () => abrirClasificacion(null, onClose)); return; }
    if (e.target.closest('[data-lg=profile]')) { abrirPerfil(() => abrirClasificacion(null, onClose)); return; }
    if (e.target.closest('[data-lg=nick]')) { abrirPerfil(() => abrirClasificacion(null, onClose)); }
  });
  paintRank(p);
  flush();
}
function seg(key, opts) {
  return `<div class="p3d-seg">${opts.map(([v, t]) => `<button type="button" data-f="${key}" data-v="${v}" aria-pressed="${STATE[key] === v}">${t}</button>`).join('')}</div>`;
}
let rankReq = 0;
async function paintRank(p) {
  const tab = STATE.tab, list = p.querySelector('[data-k=list]'), filters = p.querySelector('[data-k=filters]'), why = p.querySelector('[data-k=why]');
  let q = '', fmt, extra = () => '', badge = false;
  if (tab === 'liga') {
    filters.innerHTML = seg('ligaP', [['general', L.general], ['mes', L.month]]);
    why.textContent = L.ligaWhy;
    if (STATE.ligaP === 'mes') { q = 'tabla=ligames'; fmt = L.valueMes; extra = L.extraMes; badge = true; }
    else { q = 'tabla=liga'; fmt = L.valueLiga; extra = L.extraLiga; badge = true; }
  } else if (tab === 'reto') {
    filters.innerHTML = seg('retoD', [['hoy', L.today], ['ayer', L.yesterday]]);
    const dia = STATE.retoD === 'ayer' ? ayer() : hoy(), nom = Retos.nombre(Retos.tipoDe(dia));
    why.textContent = STATE.retoD === 'ayer' ? Retos.R.porqueAyer(nom) : Retos.R.porque(nom);
    q = 'tabla=reto&dia=' + dia; fmt = (v) => fmtReto(v, dia); extra = L.extraReto;
  } else if (tab === 'racha') {
    filters.innerHTML = seg('racha', Object.entries(L.diff)) + seg('rachaP', [['mes', L.month], ['siempre', L.always]]);
    why.textContent = L.rachaWhy;
    q = 'tabla=racha&dif=' + STATE.racha + '&periodo=' + STATE.rachaP; fmt = L.valueRacha;
  } else {
    filters.innerHTML = seg('cercaP', [['mes', L.month], ['siempre', L.always]]);
    why.textContent = L.cercaWhy;
    q = 'tabla=cerca&periodo=' + STATE.cercaP; fmt = L.valueCm;
  }
  const n = ++rankReq;
  list.innerHTML = `<p class="lg-msg">${L.loading}</p>`;
  let r;
  try { r = await api('/clasificacion?' + q + (registrado() ? '&id=' + ident().id : '')); }
  catch (e) { if (n === rankReq) list.innerHTML = `<p class="lg-msg">${L.offline}</p>`; return; }
  if (n !== rankReq || !panel) return;
  const mine = ident().id;
  const row = (f) => `<button type="button" class="lg-row${f.id === mine ? ' is-me' : ''}${f.pos <= 3 ? ' top' + f.pos : ''}" data-player="${esc(f.id)}">
      <span class="lg-pos">${f.pos}</span>
      <span class="lg-name">${badge && f.extra && f.extra.division ? divBadge(f.extra.division, 18) : ''}<b>${esc(f.apodo)}</b>${f.id === mine ? `<i>${L.you}</i>` : ''}${extra(f.extra || {}) ? `<small>${esc(extra(f.extra || {}))}</small>` : ''}</span>
      <span class="lg-val">${esc(fmt(f.valor))}</span></button>`;
  if (!r.filas || !r.filas.length) { list.innerHTML = `<p class="lg-msg">${L.empty}</p>`; return; }
  let html = r.filas.map(row).join('');
  if (r.yo && !r.filas.some((f) => f.id === mine)) html += `<p class="lg-gap">…</p>` + row({ pos: r.yo.pos, id: mine, apodo: apodo(), valor: r.yo.valor, extra: r.yo.extra || (me() ? { division: me().division } : {}) });
  list.innerHTML = html;
  const meRow = list.querySelector('.is-me'); if (meRow && meRow.offsetTop > list.clientHeight) meRow.scrollIntoView({ block: 'center' });
}

// la ficha de un jugador: división, puntos, últimas partidas y rivales
export async function verJugador(id, back) {
  const p = modal('lg-player', `<div class="lg-head"><button class="lg-back" type="button" data-lg="back">← ${L.back}</button><button class="lg-x" type="button" data-lg="close" aria-label="${L.close}">×</button></div><div data-k="body"><p class="lg-msg">${L.loading}</p></div>`);
  p.querySelector('[data-lg=back]').addEventListener('click', () => { panel.back = null; closePanel(); back && back(); });
  let j;
  try { j = (await api('/jugador/' + encodeURIComponent(id))).jugador; }
  catch (e) { p.querySelector('[data-k=body]').innerHTML = `<p class="lg-msg">${L.offline}</p>`; return; }
  if (!panel) return;
  p.querySelector('[data-k=body]').innerHTML = playerCard(j);
}
function playerCard(j) {
  const d = divByKey(j.division), next = DIVS[DIVS.indexOf(d) + 1];
  const prog = next ? Math.max(0, Math.min(1, (j.elo - Math.max(800, d.min)) / (next.min - Math.max(800, d.min)))) : 1;
  const name = (r) => (r && r.apodo ? esc(r.apodo) : L.retired);
  const games = (j.ultimas || []).map((u) => `<li class="${u.gano ? 'w' : 'l'}"><b>${u.yo}–${u.el}</b><span>${name(u.rival)}</span><em>${u.delta > 0 ? '+' : ''}${u.delta}</em></li>`).join('');
  const rivals = (j.rivales || []).map((r) => `<li><span>${name(r)}</span><b>${L.h2h(r.ganadas, r.perdidas)}</b></li>`).join('');
  const dots = (j.ultimas || []).slice(0, 10).reverse().map((u) => `<i class="${u.gano ? 'w' : 'l'}"></i>`).join('');
  return `<div class="lg-card" style="--div:${d.col}">
      <div class="lg-card-top">${divBadge(d.k, 54)}<div><h2>${esc(j.apodo)}</h2><p>${L.division(L.div[d.k])}${j.posicion ? ' · ' + L.rank(j.posicion, j.total) : ''}</p></div><strong>${j.elo}<small>${L.pts}</small></strong></div>
      <div class="lg-prog"><i style="width:${(prog * 100).toFixed(1)}%"></i></div>
      <p class="lg-prog-t">${next ? L.nextDiv(L.div[next.k], Math.max(0, next.min - j.elo)) : L.topDiv}</p>
      <div class="lg-stats">
        <div><b>${j.ganadas}/${j.partidas}</b><span>${L.wins}</span></div>
        <div><b>${j.racha > 0 ? '+' + j.racha : j.racha}</b><span>${L.streakNow}</span></div>
        <div><b>${j.mejorElo || j.elo}</b><span>${L.bestElo}</span></div>
        <div><b>${j.mes ? (j.mes.puntos > 0 ? '+' : '') + j.mes.puntos : 0}</b><span>${L.monthPts}</span></div>
      </div>
      ${dots ? `<div class="lg-form" aria-hidden="true">${dots}</div>` : ''}
      ${games ? `<h3>${L.lastGames}</h3><ul class="lg-games">${games}</ul>` : `<p class="lg-msg">${L.noGames}</p>`}
      ${rivals ? `<h3>${L.rivals}</h3><ul class="lg-rivals">${rivals}</ul>` : ''}
    </div>`;
}

// mi perfil: apodo, mi ficha, logros, llevarse el perfil y borrarlo
export function abrirPerfil(back) {
  const o = logros(), keys = Object.keys(ACH_ICO), n = keys.filter((k) => o.got[k]).length;
  const p = modal('lg-profile', `
    <div class="lg-head"><h2>${L.profile}</h2><button class="lg-x" type="button" data-lg="close" aria-label="${L.close}">×</button></div>
    <form class="lg-nick" data-k="nick"><label><span>${L.nickLabel}</span><input name="n" maxlength="16" autocomplete="nickname" spellcheck="false" placeholder="${esc(L.nickPh)}" value="${esc(apodo() || sugerido())}"></label><button class="btn btn-primary" type="submit">${L.save}</button><p class="lg-nick-msg" data-k="nickmsg" aria-live="polite"></p>${registrado() ? '' : `<p class="lg-nick-why">${L.nickWhy}</p>`}</form>
    <div data-k="card"></div>
    <h3 class="lg-sub">${L.achievements} <span>${L.logrosN(n, keys.length)}</span></h3>
    <ul class="lg-achs">${keys.map((k) => { const [t, d] = achText(k); return `<li class="${o.got[k] ? 'got' : ''}"><span class="lg-ach-ico">${icon(ACH_ICO[k], 22)}</span><b>${esc(t)}</b><em>${o.got[k] ? esc(d) : L.locked + ': ' + esc(d)}</em></li>`; }).join('')}</ul>
    <details class="lg-more"><summary>${L.moveTitle}</summary><p>${L.moveWhy}</p>
      <div class="lg-code"><code data-k="code"></code><button class="btn btn-ghost" type="button" data-lg="copy">${L.copy}</button></div>
      <form class="lg-import" data-k="import"><input name="c" placeholder="${esc(L.codePh)}" autocomplete="off" spellcheck="false"><button class="btn btn-ghost" type="submit">${L.useCode}</button></form></details>
    <details class="lg-more"><summary>${L.delTitle}</summary><p>${L.delWhy}</p><button class="btn btn-ghost lg-del" type="button" data-lg="del">${L.delBtn}</button></details>`);
  panel.back = back || null;
  const { id, clave } = ident();
  p.querySelector('[data-k=code]').textContent = (id + clave).match(/.{8}/g).join('-');
  const card = p.querySelector('[data-k=card]');
  const loadCard = async () => {
    if (!registrado()) { card.innerHTML = `<p class="lg-msg">${L.noName}</p>`; return; }
    try { const j = (await api('/jugador/' + id)).jugador; if (panel) card.innerHTML = playerCard(j); } catch (e) { /* sin servidor: sin ficha */ }
  };
  loadCard();
  const msg = p.querySelector('[data-k=nickmsg]');
  p.querySelector('[data-k=nick]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = cleanName(e.target.n.value);
    msg.textContent = L.loading;
    const r = await registrar(v);
    if (r.ok) { msg.textContent = L.saved; const w = p.querySelector('.lg-nick-why'); if (w) w.remove(); loadCard(); flush(); }
    else msg.textContent = r.error;
  });
  p.querySelector('[data-lg=copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(p.querySelector('[data-k=code]').textContent); msg.textContent = L.copied; } catch (e) { /* el navegador no deja: se puede seleccionar a mano */ }
  });
  p.querySelector('[data-k=import]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = e.target.c.value.toLowerCase().replace(/[^0-9a-f]/g, '');
    if (c.length !== 64) { msg.textContent = L.badCode; return; }
    const nid = c.slice(0, 32), ncl = c.slice(32);
    try {
      const j = (await api('/jugador/' + nid)).jugador;
      // (con la clave nueva se comprueba de verdad al cambiar el apodo: mismo apodo, solo se valida la clave)
      const r = await api('/jugador', { id: nid, clave: ncl, apodo: j.apodo });
      lsSet(K_ID, JSON.stringify({ id: nid, clave: ncl })); lsSet(K_NAME, r.jugador.apodo); lsSet(K_ME, JSON.stringify(r.jugador));
      msg.textContent = L.codeOk; abrirPerfil(back);
    } catch (err) { msg.textContent = err.code === 'red' ? L.err.red : L.badCode; }
  });
  const del = p.querySelector('[data-lg=del]');
  del.addEventListener('click', async () => {
    if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = L.delSure; return; }
    try { await api('/jugador/borrar', auth()); } catch (e) { if (e.code === 'red') { msg.textContent = L.err.red; return; } }
    try { localStorage.removeItem(K_ID); localStorage.removeItem(K_ME); localStorage.removeItem(K_QUEUE); } catch (e) { /* nada */ }
    msg.textContent = L.deleted; del.disabled = true; card.innerHTML = '';
  });
}

/* ============================================================
   EL RESULTADO DE LA LIGA AL ACABAR (en la pantalla final de una partida en red)
============================================================ */
// Pinta en `box` lo que va pasando y, al confirmarse, los puntos que suben o bajan (con su animación)
export function pintarLiga(box, estado, r, rivalName, sound) {
  if (!box) return;
  const msg = { enviando: L.ligaSending, esperando: L.ligaWaiting(esc(rivalName)), sinapodo: L.ligaNoName, red: L.ligaOffline, tiempo: L.ligaTimeout, discrepancia: L.ligaMismatch }[estado];
  if (estado !== 'confirmada') {
    box.className = 'lg-result' + (estado === 'enviando' || estado === 'esperando' ? ' is-wait' : ' is-off');
    box.innerHTML = `<p class="lg-result-h">${L.ligaTitle}</p><p class="lg-result-msg">${msg || ''}</p>`;
    return;
  }
  const up = r.delta >= 0, dA = divByKey(r.divisionAntes), dB = divByKey(r.division);
  const changed = dA.k !== dB.k, promo = DIVS.indexOf(dB) > DIVS.indexOf(dA);
  box.className = 'lg-result is-done ' + (up ? 'up' : 'down');
  box.style.setProperty('--div', dB.col);
  box.innerHTML = `<p class="lg-result-h">${L.ligaTitle}</p>
    <div class="lg-result-main">${divBadge(dB.k, 46)}<div><strong data-k="elo">${r.eloAntes}</strong><span>${L.division(L.div[dB.k])}</span></div><b class="lg-delta">${up ? '+' : ''}${r.delta}</b></div>
    ${changed ? `<p class="lg-promo ${promo ? 'up' : 'down'}">${promo ? L.ligaUp(L.div[dB.k]) : L.ligaDown(L.div[dB.k])}</p>` : ''}
    <p class="lg-result-line">${L.posMove(r.posAntes, r.pos)} ${L.of} ${r.total} · ${esc(L.vsRecord(rivalName, r.cara.ganadas, r.cara.perdidas))}</p>
    <p class="lg-result-riv">${esc(L.rivalGot(r.rival.apodo || rivalName, r.rival.delta))} → ${r.rival.elo}</p>`;
  // el contador de puntos sube (o baja) hasta el nuevo valor
  const el = box.querySelector('[data-k=elo]'), a = r.eloAntes, b = r.elo, t0 = performance.now(), dur = 1300;
  const step = (now) => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(a + (b - a) * e); if (k < 1) requestAnimationFrame(step); else if (changed && promo && sound) sound(); };
  requestAnimationFrame(step);
}

/* ============================================================
   COMPARTIR: una imagen del resultado (1080 × 1350) para WhatsApp o Instagram
============================================================ */
let crestImg = null;
const loadCrest = () => crestImg || (crestImg = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = CREST; }));
// o = { kicker, big, sub, lines: [..], tone: 'gold' | 'red' }
export async function compartir(o, toast) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const font = (w, s, f = "'Bricolage Grotesque', 'Arial Narrow', sans-serif") => `${w} ${s}px ${f}`;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2a1b14'); bg.addColorStop(1, '#0e0a08');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // rayas del toldo arriba
  for (let x = 0; x < W; x += 90) { g.fillStyle = (x / 90) % 2 ? '#f6ecd9' : '#2e55a5'; g.fillRect(x, 0, 90, 70); g.beginPath(); g.arc(x + 45, 70, 45, 0, Math.PI); g.fill(); }
  const crest = await loadCrest();
  if (crest) g.drawImage(crest, W / 2 - 150, 170, 300, 300);
  g.textAlign = 'center'; g.fillStyle = '#fcbf49'; g.font = font(700, 44); g.fillText(o.kicker || "Woodpetanker's", W / 2, 540);
  g.fillStyle = o.tone === 'red' ? '#ff6b6f' : '#fef5e7';
  let size = 220; g.font = font(800, size); while (g.measureText(o.big).width > W - 120 && size > 90) { size -= 10; g.font = font(800, size); }
  g.fillText(o.big, W / 2, 560 + size * 0.95);
  g.fillStyle = '#fef5e7'; g.font = font(700, 60); g.fillText(o.sub || '', W / 2, 560 + size * 0.95 + 100);
  g.fillStyle = 'rgba(254,245,231,.72)'; g.font = font(500, 40);
  (o.lines || []).slice(0, 4).forEach((t, i) => g.fillText(t, W / 2, 560 + size * 0.95 + 180 + i * 58));
  g.fillStyle = '#c8201f'; g.fillRect(0, H - 130, W, 130);
  g.fillStyle = '#fef5e7'; g.font = font(700, 46); g.fillText(L.shareFooter, W / 2, H - 50);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  const text = L.shareText(o.text || o.big);
  const file = blob && new File([blob], 'woodpetankers.png', { type: 'image/png' });
  try {
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, url: GAME_URL }); return; }
    if (navigator.share) { await navigator.share({ text, url: GAME_URL }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  // sin «compartir» en el navegador: se descarga la imagen
  if (blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'woodpetankers.png';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    if (toast) toast(L.shareSaved, '', 'info');
  }
}

// (al cargar) lo que quedó pendiente de enviar
flush();
