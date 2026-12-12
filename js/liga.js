/* II Liga Interbarrios de Petanca en Gavà: el calendario de la página del equipo (woodpetankers.html y ca/woodpetankers.html).
   Los partidos están en js/liga-datos.js. Dibuja:
     · los próximos partidos de nuestros cuatro equipos (y la línea «Próximo partido» de cada equipo en la plantilla),
     · cada jornada, con la próxima abierta según la fecha de hoy, y quién descansa,
     · la temporada completa de cualquier equipo (casa o fuera, rival, pista y, cuando los haya, resultados).
   Sin JavaScript se ve el cartel oficial. Para probar otra fecha: woodpetankers.html?hoy=2027-01-20#liga */
import { EQUIPOS, PISTAS, JORNADAS, CLASIFICACION } from './liga-datos.js?v=2';

const CA = document.documentElement.lang === 'ca';
const NUESTROS = ['wblack', 'wred', 'wgold', 'wblue'];
const ESCUDO = new URL('../img/woodpetankers-escudo-128.webp', import.meta.url).href;   // marca nuestra pista (Can Tintorer)
const T = CA ? {
  porJornadas: 'Per jornades', otro: 'Un altre equip', elige: 'Tria un equip…', jornada: 'Jornada', jornadas: 'Jornades',
  proxima: 'Propera', jugada: 'Jugada', enJuego: 'En joc', anterior: 'Jornada anterior', siguiente: 'Jornada següent',
  descansa: 'Descansa', casa: 'A casa', fuera: 'Fora', horaPC: 'Hora per confirmar', aplazado: 'Ajornat', fechaPC: 'Data per confirmar',
  seJuega: (d, j) => `Es juga ${d} (jornada ${j})`, jugadoDespues: 'Jugat més tard', deLaJ: (j) => `Partit ajornat de la jornada ${j}`, proximoPartido: 'Proper partit',
  hoy: 'Avui', manana: 'Demà', enDias: (n) => `D'aquí a ${n} dies`, terminada: 'Temporada acabada', pendiente: 'Pendent',
  pendienteVs: (r, j) => `Pendent: contra ${r} (ajornat a la jornada ${j})`, vs: 'vs', calendario: 'Calendari',
  resumen: (n, c, f, j) => `${n} partits: ${c} a casa i ${f} fora. Descansa a la jornada ${j}.`, proximaJornada: 'Propera jornada',
  ganado: 'Guanyat', perdido: 'Perdut', empate: 'Empat', ligaChip: 'II Lliga Interbarris', descansaEn: 'Descansa',
  verJornada: 'Veure la jornada', noJuega: 'No juga aquesta jornada', local: 'local', visitante: 'visitant', juegaAplazado: (j) => `juga l'ajornat de la jornada ${j}`, nuestraPista: 'la nostra pista', clasif: 'Classificació', calendario2: 'Calendari', trasJ: (n) => `Després de la jornada ${n}`,
  ord: (n) => n === 1 ? '1r' : n === 2 ? '2n' : n === 3 ? '3r' : n === 4 ? '4t' : n + 'è',
  posT: (o, p) => `${o} a la classificació, ${p} ${p === 1 ? 'punt' : 'punts'}`, enClasif: (o, p) => ` ${cap(o)} a la classificació amb ${p} ${p === 1 ? 'punt' : 'punts'}.`,
  col: { pos: 'Posició', eq: 'Equip', pts: 'Pts', ptsT: 'Punts (un per enfrontament guanyat)', pj: 'J', pjT: 'Enfrontaments jugats', pg: 'G', pgT: 'Guanyats', pp: 'P', ppT: 'Perduts',
    par: 'Partides', parT: 'Partides guanyades–perdudes', dpa: 'Average de partides (guanyades − perdudes)', tan: 'Tanteig', tanT: 'Punts a favor–en contra', dpu: 'Average de punts (a favor − en contra)' },
  leyCl: "<b>Pts</b>: punts (un per enfrontament guanyat) · <b>J, G, P</b>: enfrontaments jugats, guanyats i perduts · <b>Partides</b>: guanyades–perdudes · <b>Tanteig</b>: punts a favor–en contra · <b>+/−</b>: average. Amb els mateixos punts, s'ordena per l'average de partides i després pel de punts, com a la taula oficial.",
  desliza: 'Llisca per veure-ho tot',
} : {
  porJornadas: 'Por jornadas', otro: 'Otro equipo', elige: 'Elige un equipo…', jornada: 'Jornada', jornadas: 'Jornadas',
  proxima: 'Próxima', jugada: 'Jugada', enJuego: 'En juego', anterior: 'Jornada anterior', siguiente: 'Jornada siguiente',
  descansa: 'Descansa', casa: 'En casa', fuera: 'Fuera', horaPC: 'Hora por confirmar', aplazado: 'Aplazado', fechaPC: 'Fecha por confirmar',
  seJuega: (d, j) => `Se juega el ${d} (jornada ${j})`, jugadoDespues: 'Jugado más tarde', deLaJ: (j) => `Partido aplazado de la jornada ${j}`, proximoPartido: 'Próximo partido',
  hoy: 'Hoy', manana: 'Mañana', enDias: (n) => `Dentro de ${n} días`, terminada: 'Temporada terminada', pendiente: 'Pendiente',
  pendienteVs: (r, j) => `Pendiente: contra ${r} (aplazado en la jornada ${j})`, vs: 'vs', calendario: 'Calendario',
  resumen: (n, c, f, j) => `${n} partidos: ${c} en casa y ${f} fuera. Descansa en la jornada ${j}.`, proximaJornada: 'Próxima jornada',
  ganado: 'Ganado', perdido: 'Perdido', empate: 'Empate', ligaChip: 'II Liga Interbarrios', descansaEn: 'Descansa',
  verJornada: 'Ver la jornada', noJuega: 'No juega esta jornada', local: 'local', visitante: 'visitante', juegaAplazado: (j) => `juega el aplazado de la jornada ${j}`, nuestraPista: 'nuestra pista', clasif: 'Clasificación', calendario2: 'Calendario', trasJ: (n) => `Tras la jornada ${n}`,
  ord: (n) => n + '.º',
  posT: (o, p) => `${o} en la clasificación, ${p} ${p === 1 ? 'punto' : 'puntos'}`, enClasif: (o, p) => ` ${o} en la clasificación con ${p} ${p === 1 ? 'punto' : 'puntos'}.`,
  col: { pos: 'Posición', eq: 'Equipo', pts: 'Pts', ptsT: 'Puntos (uno por encuentro ganado)', pj: 'J', pjT: 'Encuentros jugados', pg: 'G', pgT: 'Ganados', pp: 'P', ppT: 'Perdidos',
    par: 'Partidas', parT: 'Partidas ganadas–perdidas', dpa: 'Average de partidas (ganadas − perdidas)', tan: 'Tanteo', tanT: 'Puntos a favor–en contra', dpu: 'Average de puntos (a favor − en contra)' },
  leyCl: '<b>Pts</b>: puntos (uno por encuentro ganado) · <b>J, G, P</b>: encuentros jugados, ganados y perdidos · <b>Partidas</b>: ganadas–perdidas · <b>Tanteo</b>: puntos a favor–en contra · <b>+/−</b>: average. Con los mismos puntos se ordena por el average de partidas y después por el de puntos, como en la tabla oficial.',
  desliza: 'Desliza para verlo todo',
};

/* ---------- fechas (por días, sin horas) ---------- */
const dia = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const HOY = (() => {
  const q = new URLSearchParams(location.search).get('hoy');
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return dia(q);
  const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate());
})();
const DIA_MS = 86400000;
const entre = (a, b) => Math.round((b - a) / DIA_MS);
const D = CA ? {
  sem: ['dg', 'dl', 'dt', 'dc', 'dj', 'dv', 'ds'], semL: ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'],
  mes: ['gen', 'febr', 'març', 'abr', 'maig', 'juny', 'jul', 'ag', 'set', 'oct', 'nov', 'des'],
  mesL: ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
} : {
  sem: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], semL: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  mes: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  mesL: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
};
const deMes = (m) => CA ? (/^[aeiouà]/.test(D.mesL[m]) ? 'd’' : 'de ') + D.mesL[m] : 'de ' + D.mesL[m];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** «sáb 16 ene» */
const corta = (d) => `${D.sem[d.getDay()]} ${d.getDate()} ${D.mes[d.getMonth()]}`;
/** fechas de una jornada en corto: «16-17 ene», «21-24 nov», «sáb 17 oct» */
function rango(a, b) {
  if (+a === +b) return corta(a);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}-${b.getDate()} ${D.mes[a.getMonth()]}`;
  return `${a.getDate()} ${D.mes[a.getMonth()]}-${b.getDate()} ${D.mes[b.getMonth()]}`;
}
/** fechas de una jornada en largo: «Sábado 16 y domingo 17 de enero de 2027» */
function larga(a, b) {
  const y = (d) => ' de ' + d.getFullYear();
  if (+a === +b) return cap(`${D.semL[a.getDay()]} ${a.getDate()} ${deMes(a.getMonth())}`) + y(a);
  const y_ = CA ? ' i ' : ' y ';
  if (entre(a, b) === 1 && a.getMonth() === b.getMonth())
    return cap(`${D.semL[a.getDay()]} ${a.getDate()}${y_}${D.semL[b.getDay()]} ${b.getDate()} ${deMes(b.getMonth())}`) + y(b);
  return `Del ${D.semL[a.getDay()]} ${a.getDate()} al ${D.semL[b.getDay()]} ${b.getDate()} ${deMes(b.getMonth())}` + y(b);
}
const relativo = (d) => { const n = entre(HOY, d); return n <= 0 ? T.hoy : n === 1 ? T.manana : T.enDias(n); };

/* ---------- modelo ---------- */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const J = JORNADAS.map((j) => ({ ...j, a: dia(j.ini), b: dia(j.fin) }));
const nombre = (k) => (CA && EQUIPOS[k].ca) || EQUIPOS[k].n;
const nPista = (p) => (CA && PISTAS[p].ca) || PISTAS[p].n;
const nuestro = (k) => EQUIPOS[k] && EQUIPOS[k].nuestro;
const corto = (k) => (nuestro(k) ? cap(EQUIPOS[k].nuestro) : nombre(k));
/** días en que puede jugarse un partido: el suyo si el cartel lo da; si no, los de la jornada */
const dias = (m, j) => m.d ? [dia(m.d), dia(m.d)] : [j.a, j.b];
/** estado de una jornada respecto a hoy */
const estadoJ = (j) => (j.b < HOY ? 'jugada' : j.a <= HOY ? 'enJuego' : 'futura');
const proximaJ = () => (J.find((j) => j.b >= HOY) || J[J.length - 1]);
const enJornada = (j) => j.partidos.filter((m) => !m.de);
function descansa(j) {
  const juegan = new Set(enJornada(j).flatMap((m) => [m.l, m.v]));
  return Object.keys(EQUIPOS).filter((k) => !juegan.has(k));
}
/** temporada de un equipo: una fila por jornada (partido o descanso), con el día en que se juega de verdad */
function temporada(k) {
  return J.map((j) => {
    const m = enJornada(j).find((x) => x.l === k || x.v === k);
    if (!m) return { j, descanso: true };
    const casa = m.l === k, rival = casa ? m.v : m.l;
    let jj = j, mm = m;
    if (m.aplazado && m.aplazado.d) { jj = J.find((x) => x.n === m.aplazado.j) || j; mm = { ...m, d: m.aplazado.d }; }
    const [a, b] = dias(mm, jj);
    return { j, m, casa, rival, a, b, pendiente: m.aplazado === true, movido: !!(m.aplazado && m.aplazado.d), enJ: jj };
  });
}
function proximo(k) {
  const fx = temporada(k).filter((f) => !f.descanso && !f.pendiente && !f.m.r && f.b >= HOY);
  fx.sort((x, y) => x.a - y.a);
  return fx[0] || null;
}
function resultado(m, k) {
  if (!m.r) return null;
  const [gl, gv] = m.r.split('-').map(Number);
  const mio = k ? (m.l === k ? gl - gv : gv - gl) : 0;
  return { gl, gv, clase: !k ? '' : mio > 0 ? 'gana' : mio < 0 ? 'pierde' : 'empata', txt: !k ? '' : mio > 0 ? T.ganado : mio < 0 ? T.perdido : T.empate };
}

/* ---------- clasificación ---------- */
const CL = (() => {
  if (!CLASIFICACION) return [];
  const f = CLASIFICACION.equipos.map(([k, pj, pg, pp, pts, parg, parp, pf, pc]) => ({ k, pj, pg, pp, pts, parg, parp, pf, pc, dpa: parg - parp, dpu: pf - pc }));
  for (const r of f) if (!EQUIPOS[r.k] || r.pg + r.pp > r.pj) console.warn('Clasificación: revisa la fila de', r.k);
  f.sort((a, b) => b.pts - a.pts || b.dpa - a.dpa || b.dpu - a.dpu);
  f.forEach((r, i) => { const a = f[i - 1]; r.pos = a && a.pts === r.pts && a.dpa === r.dpa && a.dpu === r.dpu ? a.pos : i + 1; });
  return f;
})();
const POS = Object.fromEntries(CL.map((r) => [r.k, r]));

/* ---------- piezas ---------- */
const boule = (k) => nuestro(k) ? `<span class="lg-boule lg-boule--${EQUIPOS[k].nuestro}" aria-hidden="true"></span>` : '';
const pin = (p) => p && PISTAS[p].nuestra
  ? `<span class="lg-pista lg-pista--nuestra" title="${cap(T.nuestraPista)}"><img class="lg-pin lg-pin--escudo" src="${ESCUDO}" alt="" width="18" height="18" decoding="async">${esc(nPista(p))}<span class="lg-sr"> (${T.nuestraPista})</span></span>`
  : p ? `<span class="lg-pista"><svg class="lg-pin" viewBox="0 0 24 24" aria-hidden="true" style="--pin:${PISTAS[p].c}"><path d="M12 22s7-7.1 7-12.2A7 7 0 0 0 5 9.8C5 14.9 12 22 12 22Z"/><circle cx="12" cy="9.6" r="2.6"/></svg>${esc(nPista(p))}</span>` : '';
const equipo = (k, cls = '') => `<span class="lg-eq${nuestro(k) ? ' lg-eq--wp lg-eq--' + EQUIPOS[k].nuestro : ''}${cls}">${boule(k)}<span>${esc(nombre(k))}</span></span>`;
function cuando(m, j, conRango = false) {
  // hora y día concreto de un partido dentro de su jornada
  const hora = m.h ? `<b class="lg-h">${m.h}</b>` : `<b class="lg-h lg-h--pc">${T.horaPC}</b>`;
  const d = m.d ? `<span class="lg-d">${corta(dia(m.d))}</span>` : (conRango && +j.a !== +j.b ? `<span class="lg-d">${rango(j.a, j.b)}</span>` : '');
  return hora + d;
}

/* ---------- vistas ---------- */
const $ = (s, r = document) => r.querySelector(s);
const app = $('#ligaApp');
if (app) iniciar();

function iniciar() {
  app.hidden = false;
  pintarProximos();
  pintarClasificacion();
  pintarPlantilla();
  pintarChip();
  const tabs = $('#ligaTabs'), sel = $('#ligaOtro');
  sel.innerHTML = `<option value="">${T.elige}</option>` + Object.keys(EQUIPOS).filter((k) => !nuestro(k))
    .map((k) => `<option value="${k}">${esc(nombre(k))}</option>`).join('');
  let vista = 'jornadas', jSel = proximaJ().n;
  try { const v = localStorage.getItem('wp_liga_vista'); if (v && (v === 'jornadas' || EQUIPOS[v])) vista = v; } catch (e) { /* sin almacenamiento */ }
  const pintarTrack = () => {
    const pj = proximaJ().n;
    $('#ligaTrack').innerHTML = J.map((j) => {
      const e = estadoJ(j);
      return `<button type="button" class="lg-jb lg-jb--${e}${j.n === pj ? ' lg-jb--next' : ''}" data-j="${j.n}" aria-pressed="${j.n === jSel}" aria-label="J${j.n} (${T.jornada.toLowerCase()} ${j.n}), ${rango(j.a, j.b)}${e === 'jugada' ? ', ' + T.jugada.toLowerCase() : j.n === pj ? ', ' + T.proxima.toLowerCase() : ''}">
        <span class="lg-jb-ball" aria-hidden="true"></span><span class="lg-jb-n">J${j.n}</span> <span class="lg-jb-d">${rango(j.a, j.b)}</span></button>`;
    }).join('');
    // la jornada elegida, a la vista dentro de la tira (sin mover la página)
    const tr = $('#ligaTrack'), b = tr.querySelector('[aria-pressed="true"]');
    if (b && tr.scrollWidth > tr.clientWidth) tr.scrollLeft = b.offsetLeft - (tr.clientWidth - b.offsetWidth) / 2;
  };
  const marcarTabs = () => {
    for (const t of tabs.querySelectorAll('[role="tab"]')) {
      const on = t.dataset.v === vista; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
    }
    sel.value = EQUIPOS[vista] && !nuestro(vista) ? vista : '';
    $('#ligaPanel').setAttribute('aria-labelledby', (tabs.querySelector('[aria-selected="true"]') || sel).id);
  };
  const mostrar = (anim = true) => {
    marcarTabs();
    const panel = $('#ligaPanel');
    $('#ligaTrackWrap').hidden = vista !== 'jornadas';
    panel.innerHTML = vista === 'jornadas' ? vistaJornada(J.find((j) => j.n === jSel)) : vistaEquipo(vista);
    if (vista === 'jornadas') pintarTrack();
    if (anim) { panel.classList.remove('lg-in'); void panel.offsetWidth; panel.classList.add('lg-in'); }
    try { localStorage.setItem('wp_liga_vista', vista); } catch (e) { /* sin almacenamiento */ }
  };
  tabs.addEventListener('click', (e) => {
    const t = e.target.closest('[role="tab"]'); if (!t) return;
    vista = t.dataset.v; mostrar();
  });
  tabs.addEventListener('keydown', (e) => {
    const ts = [...tabs.querySelectorAll('[role="tab"]')], i = ts.indexOf(document.activeElement);
    if (i < 0) return;
    const k = { ArrowRight: 1, ArrowLeft: -1, Home: -i, End: ts.length - 1 - i }[e.key];
    if (k === undefined) return;
    e.preventDefault(); const n = ts[(i + k + ts.length) % ts.length]; n.focus(); vista = n.dataset.v; mostrar();
  });
  sel.addEventListener('change', () => { if (sel.value) { vista = sel.value; mostrar(); } });
  $('#ligaTrack').addEventListener('click', (e) => {
    const b = e.target.closest('[data-j]'); if (!b) return;
    jSel = +b.dataset.j; mostrar();
  });
  $('#ligaTrack').addEventListener('keydown', (e) => {
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!k) return;
    e.preventDefault(); jSel = Math.min(15, Math.max(1, jSel + k)); mostrar();
    $(`#ligaTrack [data-j="${jSel}"]`).focus();
  });
  $('#ligaPanel').addEventListener('click', (e) => {
    const nav = e.target.closest('[data-ir]');
    if (nav) { jSel = Math.min(15, Math.max(1, jSel + +nav.dataset.ir)); mostrar(); return; }
    const vj = e.target.closest('[data-ver-j]');
    if (vj) { vista = 'jornadas'; jSel = +vj.dataset.verJ; mostrar(); $('#ligaTrackWrap').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  });
  // enlaces externos a un equipo o a una jornada (p. ej. los de la plantilla): #liga-black, #liga-j7
  const abrirHash = () => {
    const m = location.hash.match(/^#liga-(?:(black|red|gold|blue)|j(\d{1,2}))$/);
    if (!m) return false;
    if (m[1]) vista = 'w' + m[1]; else { vista = 'jornadas'; jSel = Math.min(15, Math.max(1, +m[2])); }
    mostrar(false); return true;
  };
  window.addEventListener('hashchange', () => { if (abrirHash()) $('#liga').scrollIntoView({ behavior: 'smooth' }); });
  if (abrirHash()) requestAnimationFrame(() => $('#liga').scrollIntoView());
  else mostrar(false);
  // cartel oficial a pantalla completa
  const dlg = $('#ligaCartel'), lnk = $('#ligaCartelLink');
  if (dlg && lnk && typeof dlg.showModal === 'function') {
    lnk.addEventListener('click', (e) => { e.preventDefault(); dlg.showModal(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-cerrar]')) dlg.close(); });
  }
}

function vistaJornada(j) {
  const e = estadoJ(j), pj = proximaJ().n;
  const chip = e === 'jugada' ? `<span class="lg-chip lg-chip--jugada">${T.jugada}</span>` : e === 'enJuego' ? `<span class="lg-chip lg-chip--vivo">${T.enJuego}</span>` : j.n === pj ? `<span class="lg-chip lg-chip--next">${T.proxima}</span>` : '';
  const filas = j.partidos.map((m, i) => {
    const wp = nuestro(m.l) || nuestro(m.v);
    const r = resultado(m);
    let nota = '';
    if (m.aplazado === true) nota = `<span class="lg-note lg-note--warn">${T.aplazado} · ${T.fechaPC}</span>`;
    else if (m.aplazado === 'jugado') nota = `<span class="lg-note">${T.aplazado} · ${T.jugadoDespues}</span>`;
    else if (m.aplazado) nota = `<span class="lg-note lg-note--warn">${T.aplazado} · ${T.seJuega(corta(dia(m.aplazado.d)), m.aplazado.j)}</span>`;
    else if (m.de) nota = `<span class="lg-note">${T.deLaJ(m.de)}</span>`;
    const color = wp ? ` lg-m--${EQUIPOS[nuestro(m.l) ? m.l : m.v].nuestro}` : '';
    const derby = nuestro(m.l) && nuestro(m.v) ? ' lg-m--derbi' : '';
    return `<li class="lg-m${wp ? ' lg-m--wp' : ''}${color}${derby}${m.aplazado && m.aplazado !== 'jugado' ? ' lg-m--aplazado' : ''}" style="--i:${i}">
      <div class="lg-when">${m.aplazado === 'jugado' ? `<b class="lg-h">${T.aplazado}</b>` : m.aplazado ? `<b class="lg-h lg-h--warn">${T.aplazado}</b>` : cuando(m, j)}</div>
      <div class="lg-teams">${equipo(m.l, ' lg-eq--l')}<span class="lg-vs">${r ? `${r.gl}<i>–</i>${r.gv}` : T.vs}</span>${equipo(m.v, ' lg-eq--v')}</div>
      <div class="lg-where">${pin(m.p)}${nota}</div>
    </li>`;
  }).join('');
  const desc = descansa(j);
  return `<div class="lg-ph">
      <button type="button" class="lg-nav" data-ir="-1" ${j.n === 1 ? 'disabled' : ''} aria-label="${T.anterior}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button>
      <div class="lg-ph-t"><h3>${T.jornada} ${j.n} ${chip}</h3><p>${larga(j.a, j.b)}</p></div>
      <button type="button" class="lg-nav" data-ir="1" ${j.n === 15 ? 'disabled' : ''} aria-label="${T.siguiente}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg></button>
    </div>
    <ul class="lg-list">${filas}</ul>
    <p class="lg-rest">${T.descansa}: ${desc.map((k) => { const ap = j.partidos.find((m) => m.de && (m.l === k || m.v === k)); return equipo(k) + (ap ? ` <span class="lg-note">(${T.juegaAplazado(ap.de)})</span>` : ''); }).join(', ')}</p>`;
}

function vistaEquipo(k) {
  const fx = temporada(k), px = proximo(k);
  const jug = fx.filter((f) => !f.descanso), casa = jug.filter((f) => f.casa).length, d = fx.find((f) => f.descanso);
  const filas = fx.map((f, i) => {
    const pasado = f.descanso ? f.j.b < HOY : (!f.pendiente && f.b < HOY) || !!f.m.r;
    const esProx = !!px && !f.descanso && f.j.n === px.j.n;
    if (f.descanso) return `<li class="lg-fx lg-fx--rest${pasado ? ' lg-fx--past' : ''}" style="--i:${i}">
        <span class="lg-fx-j">J${f.j.n}</span><span class="lg-fx-when"><span class="lg-d">${rango(f.j.a, f.j.b)}</span></span>
        <span class="lg-fx-main">${T.descansa}</span></li>`;
    const r = resultado(f.m, k);
    let when;
    if (f.pendiente) when = `<b class="lg-h lg-h--warn">${T.aplazado}</b><span class="lg-d">${T.fechaPC}</span>`;
    else if (f.m.aplazado === 'jugado') when = `<b class="lg-h">${T.aplazado}</b><span class="lg-d">${T.jugadoDespues}</span>`;
    else if (f.movido) when = `<b class="lg-h${f.m.h ? '' : ' lg-h--pc'}">${f.m.h || T.horaPC}</b><span class="lg-d">${corta(f.a)} · J${f.enJ.n}</span>`;
    else when = cuando(f.m, f.j, true);
    return `<li class="lg-fx${pasado ? ' lg-fx--past' : ''}${esProx ? ' lg-fx--next' : ''}${f.pendiente ? ' lg-fx--aplazado' : ''}" style="--i:${i}">
        <span class="lg-fx-j">J${f.j.n}</span>
        <span class="lg-fx-when">${when}</span>
        <span class="lg-fx-main"><span class="lg-ha lg-ha--${f.casa ? 'casa' : 'fuera'}">${f.casa ? T.casa : T.fuera}</span>${equipo(f.rival)}</span>
        <span class="lg-fx-where">${pin(f.m.p)}</span>
        <span class="lg-fx-end">${r ? `<b class="lg-res lg-res--${r.clase}">${f.casa ? r.gl + '–' + r.gv : r.gv + '–' + r.gl}<small>${r.txt}</small></b>` : esProx ? `<b class="lg-chip lg-chip--next">${T.proximoPartido}</b>` : f.movido ? `<span class="lg-note lg-note--warn">${T.aplazado}</span>` : ''}</span>
      </li>`;
  }).join('');
  const color = nuestro(k) ? ` lg-team--${EQUIPOS[k].nuestro}` : '';
  return `<div class="lg-team${color}">
      <div class="lg-team-h">${boule(k)}<div><h3>${esc(nombre(k))}</h3><p>${T.resumen(jug.length, casa, jug.length - casa, d ? d.j.n : '—')}${POS[k] ? T.enClasif(T.ord(POS[k].pos), POS[k].pts) : ''}</p></div></div>
      <ol class="lg-fxs">${filas}</ol>
    </div>`;
}

function posPill(k) {
  const r = POS[k]; if (!r) return '';
  return `<span class="lg-nx-pos" title="${T.posT(T.ord(r.pos), r.pts)}"><span class="lg-sr">${T.posT(T.ord(r.pos), r.pts)}</span><span aria-hidden="true">${T.ord(r.pos)}</span></span>`;
}

function pintarClasificacion() {
  const box = $('#ligaClasif'); if (!box || !CL.length) { if (box) box.hidden = true; return; }
  const sg = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');
  const cls = (n) => (n > 0 ? ' lg-cl-mas' : n < 0 ? ' lg-cl-menos' : '');
  const c = T.col, th = (txt, tit, cl = '') => `<th scope="col"${cl ? ` class="${cl}"` : ''}><abbr title="${tit}">${txt}</abbr></th>`;
  box.innerHTML = `<div class="lg-cl-h"><h3 class="lg-sub">${T.clasif}</h3><span class="lg-chip lg-chip--jugada">${T.trasJ(CLASIFICACION.jornada)}</span></div>
    <div class="lg-cl-wrap" tabindex="0" role="region" aria-label="${T.clasif}">
      <table class="lg-cl">
        <caption class="lg-sr">${T.clasif}. ${T.trasJ(CLASIFICACION.jornada)}</caption>
        <thead><tr>${th('#', c.pos, 'lg-cl-pos')}<th scope="col" class="lg-cl-eq">${c.eq}</th>${th(c.pts, c.ptsT, 'lg-cl-pts')}${th(c.pj, c.pjT)}${th(c.pg, c.pgT)}${th(c.pp, c.ppT)}${th(c.par, c.parT, 'lg-cl-ancha')}${th('+/−', c.dpa)}${th(c.tan, c.tanT, 'lg-cl-ancha')}${th('+/−', c.dpu)}</tr></thead>
        <tbody>${CL.map((r) => `<tr class="${nuestro(r.k) ? 'lg-cl--wp lg-cl--' + EQUIPOS[r.k].nuestro : ''}${r.pos === 1 ? ' lg-cl--lider' : ''}">
          <td class="lg-cl-pos">${r.pos}</td><th scope="row" class="lg-cl-eq">${equipo(r.k)}</th><td class="lg-cl-pts">${r.pts}</td>
          <td>${r.pj}</td><td>${r.pg}</td><td>${r.pp}</td><td class="lg-cl-ancha">${r.parg}–${r.parp}</td><td class="lg-cl-dif${cls(r.dpa)}">${sg(r.dpa)}</td>
          <td class="lg-cl-ancha">${r.pf}–${r.pc}</td><td class="lg-cl-dif${cls(r.dpu)}">${sg(r.dpu)}</td></tr>`).join('')}</tbody>
      </table>
    </div>
    <p class="lg-cl-ley">${T.leyCl}</p>`;
}

function pintarProximos() {
  const ul = $('#ligaProximos'); if (!ul) return;
  ul.innerHTML = NUESTROS.map((k) => {
    const c = EQUIPOS[k].nuestro, p = proximo(k);
    const pend = temporada(k).find((f) => f.pendiente);
    const pendTxt = pend ? `<p class="lg-nx-pend">${T.pendienteVs(esc(corto(pend.rival)), pend.j.n)}</p>` : '';
    if (!p) return `<li class="lg-nx lg-nx--${c}"><div class="lg-nx-top">${boule(k)}<h4>${cap(c)}</h4>${posPill(k)}</div><p class="lg-nx-when">${T.terminada}</p>${pendTxt}</li>`;
    const fecha = +p.a === +p.b ? corta(p.a) : rango(p.a, p.b);
    return `<li class="lg-nx lg-nx--${c}">
        <div class="lg-nx-top">${boule(k)}<h4>${cap(c)}</h4>${posPill(k)}<a class="lg-nx-j" href="#liga-j${p.enJ.n}" data-ver-j="${p.enJ.n}">${T.jornada} ${p.enJ.n}</a></div>
        <p class="lg-nx-when"><time datetime="${(p.m.d || p.j.ini)}">${cap(fecha)}</time>${p.m.h ? ` · <b>${p.m.h}</b>` : ` · <span class="lg-h--pc">${T.horaPC.toLowerCase()}</span>`}</p>
        <p class="lg-nx-vs"><span class="lg-ha lg-ha--${p.casa ? 'casa' : 'fuera'}">${p.casa ? T.casa : T.fuera}</span><span class="lg-nx-r">${esc(nombre(p.rival))}</span></p>
        <p class="lg-nx-where">${pin(p.m.p)}<span class="lg-nx-rel">${relativo(p.a)}</span></p>
        ${pendTxt}
      </li>`;
  }).join('');
  ul.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ver-j]'); if (!a) return;
    e.preventDefault(); location.hash = 'liga-j' + a.dataset.verJ;
  });
}

function pintarPlantilla() {
  for (const el of document.querySelectorAll('[data-liga-equipo]')) {
    const k = el.dataset.ligaEquipo, p = proximo(k);
    if (!p) { el.hidden = true; continue; }
    const fecha = +p.a === +p.b ? corta(p.a) : rango(p.a, p.b);
    el.innerHTML = `<span>${T.proximoPartido}</span><a href="#liga-${EQUIPOS[k].nuestro}">${cap(fecha)}${p.m.h ? ' · ' + p.m.h : ''} · ${p.casa ? T.casa.toLowerCase() : T.fuera.toLowerCase()} · ${esc(nombre(p.rival))}</a>`;
    el.hidden = false;
  }
}

function pintarChip() {
  const el = $('#ligaChip'); if (!el) return;
  const j = proximaJ(), e = estadoJ(j);
  const t = el.querySelector('[data-chip-txt]');
  if (t) t.textContent = j.b < HOY ? T.terminada : `${T.ligaChip} · ${e === 'enJuego' ? T.enJuego : T.proximaJornada}: ${rango(j.a, j.b)}`;
}
