/* ============================================================
   PETANCA WOODPECKER'S 3D — juego principal
============================================================ */
import * as THREE from '../vendor/three.module.min.js';
import { buildWorld } from './world.js?v=6';
import { creaAnimador, OJO } from './animador.js?v=1';
import { CHARS, loadCharacter, makePortraits } from './characters.js?v=7';   // (?v=: como el de i18n.js, más abajo)
import { COURT, R_B, R_J, predict, solvePower, stepBalls, isMoving, releasePoint, seeded, STEP } from './physics.js?v=2';   // (el mismo ?v= en world.js: un solo módulo)
import { Audio } from './audio.js';
import { T, BIO, LANG } from './i18n.js?v=9';   // (?v=: que no se quede en caché el de antes, sin los textos nuevos)
import { openOnline, netError } from './online.js?v=7';
import { ponVersion } from './net/config.js?v=5';
import { setupInstall } from './install.js?v=4';
import * as Retos from './retos.js?v=1';   // los siete retos del día: cuál toca, su pista y sus puntos (el mismo ?v= en liga.js)
import * as Liga from './liga.js?v=4';   // liga online, clasificaciones, reto del día, logros y compartir
const { L } = Liga;

const $ = (s, r = document) => r.querySelector(s);
const CREST = new URL('../../img/woodpetankers-escudo-320.webp', import.meta.url).href;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ui = $('#ui');
const canvas = $('#p3dCanvas');

/* ---------- arranque del render ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('no gl');
} catch (e) {
  ui.innerHTML = `<div class="p3d-screen p3d-fallback"><div class="p3d-panel"><h1>Woodpetanker's</h1><p>${T.noWebGL}</p><a class="btn btn-clay" href="woodpetankers.html">${T.backSite}</a></div></div>`;
  throw e;
}
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
// Si el navegador pierde el contexto gráfico (el iPhone lo hace cuando anda justo de memoria o al volver de otra app),
// todo se queda en negro para siempre: al recuperarlo se vuelve a cargar el juego, que es lo único que lo deja bien.
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
// Los móviles potentes (8 GB de memoria según el navegador; o, donde no lo dice —el iPhone—, 6 núcleos o más) dibujan como
// un portátil: sombras al doble de detalle y hasta 2 píxeles por punto. Si luego no van sueltos, adaptQuality baja primero
// la resolución y después las sombras, así que pasarse aquí solo cuesta unos segundos.
const strong = mobile && devicePixelRatio >= 2 && (navigator.deviceMemory ? navigator.deviceMemory >= 8 : (navigator.hardwareConcurrency || 4) >= 6);
const quality = mobile ? (strong ? 'mid' : 'low') : (devicePixelRatio > 1.5 ? 'mid' : 'high');
let dprCap = Math.min(devicePixelRatio, mobile && !strong ? 1.5 : 2);
renderer.setPixelRatio(dprCap);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const world = buildWorld(renderer, quality);
const scene = world.scene;
const camera = new THREE.PerspectiveCamera(48, 1, 0.03, 600);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ---------- cámara con suavizado ---------- */
const cam = { pos: V3(14, 7, 16), look: V3(0, 0, 0), tPos: V3(14, 7, 16), tLook: V3(), k: 2, kLook: 0, fov: 48, shake: 0, orbit: null,
  shift: new THREE.Vector2(), tShift: new THREE.Vector2() };   // (centro de la imagen desplazado, en píxeles: solo en «Elige jugador», ver frameSel)
const SIN_DESPLAZAR = new THREE.Vector2();
// (kLook: con qué viveza gira hacia donde mira; si no se da, la misma con la que se mueve. Siguiendo la bola en vuelo, más)
function camTo(p, l, k = 2.2, fov, kLook = 0) { cam.tPos.copy(p); cam.tLook.copy(l); cam.k = k; cam.kLook = kLook; if (fov) cam.fov = fov; cam.orbit = null; cam.tShift.set(0, 0); }
// (un corte: la cámara aparece ya en su sitio, sin viaje)
function camCut(p, l, fov) { camTo(p, l, 2.2, fov); cam.pos.copy(p); cam.look.copy(l); camera.fov = fov; }
function camUpdate(dt, t) {
  if (cam.orbit) {
    const o = cam.orbit, a = o.a0 + Math.sin(t * o.speed) * o.amp;
    cam.tPos.set(o.c.x + Math.sin(a) * o.r, o.h, o.c.z + Math.cos(a) * o.r); cam.tLook.copy(o.look);
  }
  const f = 1 - Math.exp(-cam.k * dt);
  cam.pos.lerp(cam.tPos, f); cam.look.lerp(cam.tLook, cam.kLook ? 1 - Math.exp(-cam.kLook * dt) : f);
  camera.fov += (cam.fov - camera.fov) * f;
  // proyección descentrada: el eje de la cámara cae en (centro de la pantalla + shift); el resto de la imagen, igual
  cam.shift.lerp(G.phase === 'select' || G.phase === 'setup' ? cam.tShift : SIN_DESPLAZAR, f);
  const W = innerWidth, H = innerHeight, sx = cam.shift.x, sy = cam.shift.y;
  if (Math.abs(sx) + Math.abs(sy) > 0.5) {
    const fw = W + 2 * Math.abs(sx), fh = H + 2 * Math.abs(sy);
    camera.aspect = fw / fh; camera.setViewOffset(fw, fh, Math.abs(sx) - sx, Math.abs(sy) - sy, W, H);
  } else if (camera.view && camera.view.enabled) { cam.shift.set(0, 0); camera.clearViewOffset(); camera.aspect = W / H; }
  camera.updateProjectionMatrix();
  camera.position.copy(cam.pos);
  if (cam.shake > 0 && !reduceMotion) { camera.position.x += (Math.random() - 0.5) * cam.shake; camera.position.y += (Math.random() - 0.5) * cam.shake; cam.shake *= Math.pow(0.02, dt); }
  camera.lookAt(cam.look);
}

/* ---------- personajes ---------- */
const CH = {};   // se rellena al cargar los modelos (ver «carga», al final)
let PORTRAIT = {};
const BENCH_SEATS = [ // posiciones en los dos bancos (mirando a la pista)
  { x: 3.5, z: -3.0, r: -Math.PI / 2 + 0.35, o: -0.42 }, { x: 3.5, z: -3.0, r: -Math.PI / 2 + 0.35, o: 0.42 },
  { x: 3.9, z: -0.8, r: -Math.PI / 2 + 0.25, o: -0.42 }, { x: 3.9, z: -0.8, r: -Math.PI / 2 + 0.25, o: 0.42 },
];
const STAND_SPOTS = [ // de pie, mirando a la pista: entre el banco de delante y la papelera, y más allá del banco del fondo
  { x: 4.25, z: 0.45, r: -Math.PI / 2 + 0.12 }, { x: 4.55, z: 1.75, r: -Math.PI / 2 - 0.05 }, { x: 3.35, z: -4.35, r: -Math.PI / 2 + 0.5 },
];
function placeChar(c, x, z, rotY, pose = 'idle') { c.root.visible = true; c.seated = false; c.afoot = false; c.root.position.set(x, 0, z); c.root.rotation.y = rotY; c.rig.pose(pose); }
function seat(c, s) {
  const ax = Math.cos(s.r), az = -Math.sin(s.r);   // eje largo del banco
  const fx = Math.sin(s.r), fz = Math.cos(s.r);    // hacia delante del banco
  placeChar(c, s.x + ax * s.o + fx * 0.06, s.z + az * s.o + fz * 0.06, s.r);
  c.rig.snap('sit'); c.seated = true; c.afoot = false; c.bench = BENCH_SEATS.indexOf(s) >> 1;   // (bench: 0, el banco del fondo; 1, el de delante)
}

/* ---------- bolas ---------- */
function stripeTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#ffffff'; for (const y of [40, 64, 88]) g.fillRect(0, y - 2, 256, 4);
  for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 255},${Math.random() < 0.5 ? 0 : 255},128,.08)`; g.fillRect(Math.random() * 256, Math.random() * 128, 2, 2); }
  const t = new THREE.CanvasTexture(c); return t;
}
const stripes = stripeTex();
const MATS = {
  p: new THREE.MeshStandardMaterial({ color: '#c99a55', metalness: 1, roughness: 0.32, roughnessMap: stripes }),
  c: new THREE.MeshStandardMaterial({ color: '#9ba4ae', metalness: 1, roughness: 0.24, roughnessMap: stripes }),
  j: new THREE.MeshStandardMaterial({ color: '#f29f2e', roughness: 0.45 }),
};
const TEAMCOL = { p: '#fcbf49', c: '#ff5a5f' };
const boulGeo = new THREE.SphereGeometry(R_B, 36, 24), jackGeo = new THREE.SphereGeometry(R_J, 24, 16);
const ringGeo = new THREE.RingGeometry(0.066, 0.075, 40);
/* Sombra de contacto: una mancha oscura y difusa en el suelo, bajo cada bola y bajo cada pie. La sombra del sol sale de un
   mapa que cubre toda la pista y de cerca queda blanda y algo despegada de lo que la da; esta mancha es la que hace que
   las bolas y los jugadores «pisen» el suelo. Cuanto más alto está el objeto, más grande y más tenue (a medio metro, nada). */
const blobTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function makeBlob() {
  const m = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0 }));
  m.renderOrder = 1; m.visible = false; scene.add(m); return m;
}
// (x, z: dónde; h: altura sobre el suelo; sx, sz: tamaño a ras de suelo; k: cuánto oscurece; rot: giro en planta)
function setBlob(m, x, z, h, sx, sz, k, rot = 0) {
  const f = Math.max(0, 1 - h / 0.5); m.visible = f > 0.02; if (!m.visible) return;
  m.position.set(x, 0.006, z); m.scale.set(sx * (1 + h * 3), 1, sz * (1 + h * 3)); m.rotation.y = rot; m.material.opacity = k * f * f;
}
const _f1 = V3(), _f2 = V3();
function feetBlobs() {
  for (const id in CH) {
    const c = CH[id]; if (!c.blobs) c.blobs = [makeBlob(), makeBlob()];
    for (let i = 0; i < 2; i++) {
      const s = i ? 'r' : 'l', foot = c.bones['foot_' + s], toe = c.bones['ball_' + s], m = c.blobs[i];
      if (!c.root.visible || !foot || !toe) { m.visible = false; continue; }
      foot.getWorldPosition(_f1); toe.getWorldPosition(_f2);
      setBlob(m, (_f1.x + _f2.x) / 2, (_f1.z + _f2.z) / 2, Math.max(0, _f2.y - 0.045), 0.17, 0.34, 0.42, Math.atan2(_f2.x - _f1.x, _f2.z - _f1.z));
    }
  }
}
function makeBall(team) {
  const isJack = team === 'j';
  const m = new THREE.Mesh(isJack ? jackGeo : boulGeo, MATS[team]);
  m.castShadow = true; m.receiveShadow = true; scene.add(m);
  let ring = null;
  if (!isJack) {
    ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: TEAMCOL[team], transparent: true, opacity: 0, depthWrite: false }));
    ring.renderOrder = 2;
    ring.rotation.x = -Math.PI / 2; scene.add(ring);
  }
  return { mesh: m, ring, blob: makeBlob(), team, isJack, r: isJack ? R_J : R_B, m: isJack ? 0.03 : 0.7, pos: m.position, vel: V3(), state: 'hand', spin: 0, landed: false, hopped: false, sink: 0 };
}
function removeBall(b) { scene.remove(b.mesh); if (b.ring) scene.remove(b.ring); if (b.blob) { scene.remove(b.blob); b.blob.material.dispose(); } }
// (en red) la bola, exactamente donde la tiene el anfitrión: la física sigue desde esos números, no desde el deslizamiento
function endFix(b) { if (!b.fix) return; b.pos.x = b.fix.x; b.pos.z = b.fix.z; if (b.state !== 'dead') b.pos.y = b.fix.y; b.fix = null; }

/* ---------- ayudas de puntería ---------- */
const aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 37 }, () => V3())),
  new THREE.LineDashedMaterial({ color: '#fff6e0', dashSize: 0.14, gapSize: 0.09, transparent: true, opacity: 0.9, depthTest: false }));
aimLine.renderOrder = 10; aimLine.frustumCulled = false; scene.add(aimLine);
const landMark = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: '#fcbf49', transparent: true, opacity: 0.85, depthWrite: false }));
landMark.rotation.x = -Math.PI / 2; landMark.renderOrder = 9; scene.add(landMark);
const stopMark = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.045, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
stopMark.rotation.x = -Math.PI / 2; stopMark.renderOrder = 9; scene.add(stopMark);
// puntos gruesos sobre la trayectoria: su tamaño se ajusta a la distancia para que se vean igual de cerca que de lejos
const AIM_DOTS = 18;
const aimDots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0.95, depthTest: false }), AIM_DOTS);
aimDots.renderOrder = 11; aimDots.frustumCulled = false; scene.add(aimDots);
// aro que marca el boliche (en el móvil, a 8 m, el boliche es un punto diminuto)
const jackBeacon = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40), new THREE.MeshBasicMaterial({ color: '#fcbf49', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
jackBeacon.rotation.x = -Math.PI / 2; jackBeacon.renderOrder = 8; jackBeacon.visible = false; scene.add(jackBeacon);
const _m4 = new THREE.Matrix4(), _q0 = new THREE.Quaternion(), _sc = new THREE.Vector3();
let aimPts = null;
function layoutAimVisuals(t) {
  // se llama cada fotograma mientras se apunta: la cámara se mueve y el tamaño en pantalla debe mantenerse
  const k = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / Math.max(1, innerHeight) * 2;   // metros por píxel a 1 m
  if (aimDots.visible && aimPts) {
    for (let i = 0; i < AIM_DOTS; i++) {
      const p = aimPts[Math.min(aimPts.length - 1, 1 + i * 2)];
      const r = camera.position.distanceTo(p) * k * (mobile ? 3.4 : 2.6);
      _m4.compose(p, _q0, _sc.setScalar(r)); aimDots.setMatrixAt(i, _m4);
    }
    aimDots.instanceMatrix.needsUpdate = true;
  }
  if (jackBeacon.visible && G.jack) {
    const r = Math.max(R_J * 2.2, camera.position.distanceTo(G.jack.mesh.position) * k * (mobile ? 16 : 12)) * (1 + 0.12 * Math.sin(t * 4));
    jackBeacon.position.set(G.jack.pos.x, 0.012, G.jack.pos.z); jackBeacon.scale.setScalar(r);
  }
}
function showAim(v) { aimLine.visible = landMark.visible = stopMark.visible = aimDots.visible = v; jackBeacon.visible = v && !!G.jack; }
showAim(false);
const measureLines = [];

/* ============================================================
   ESTADO DEL JUEGO
============================================================ */
/* Los dos lados de la partida son siempre 'p' (bolas doradas, a la izquierda del marcador) y 'c' (plateadas, a la
   derecha). Quién lleva cada uno depende del modo (G.mode):
   - 'cpu': 'p' es el jugador y 'c' la máquina;
   - 'local': dos personas en el mismo móvil, que se lo van pasando (las dos juegan aquí);
   - 'online': cada uno en su móvil; 'p' es el que crea la partida (el anfitrión) y 'c' el que se une. G.me dice cuál
     es el de este móvil. El anfitrión lleva las reglas (turnos, puntos, melé nula) y el otro móvil le sigue: ver
     «PARTIDA EN RED», más abajo. */
const newStats = () => ({ p: { carreaux: 0, best: null, menes: 0 }, c: { carreaux: 0, best: null, menes: 0 } });
const G = {
  phase: 'loading', mode: 'cpu', me: 'p', pid: 'juan', cid: null, target: 7, diff: 'normal',
  score: { p: 0, c: 0 }, mene: 0, starter: 'p', left: { p: 3, c: 3 }, balls: [], jack: null,
  thrower: null, current: null, aim: { ang: 0, power: 0.6, type: 'point' }, typeOf: { p: 'point', c: 'point' }, view: 0,
  stats: newStats(), series: { p: 0, c: 0 }, events: [], settleT: 0, hitInfo: null, firstTurnHint: true,
  run: 0, throwN: 0, rng: Math.random, acc: 0, selFor: 'p',
};
const P = () => CH[G.pid], C = () => CH[G.cid];
const chOf = (team) => (team === 'p' ? P() : C());
const nameOf = (team) => chOf(team).def.name;
const other = (team) => (team === 'p' ? 'c' : 'p');
// ¿lanza desde este móvil? (la máquina y el rival de otro móvil, no)
const humanHere = (team) => G.mode === 'local' || team === G.me;
// lo bueno para el de este móvil se celebra en dorado; lo del rival, en rojo (con dos en el mismo móvil, todo en dorado)
const goodFor = (team) => G.mode === 'local' || team === G.me;
// Los temporizadores de la partida solo cuentan si sigue siendo la misma partida: al salir a mitad (o perder la
// conexión) no deben lanzar bolas ni cambiar de pantalla después
function later(ms, fn) { const r = G.run; return setTimeout(() => { if (G.run === r) fn(); }, ms); }
const alive = (b) => b.state !== 'dead';
function bestOf(team) {
  let best = null;
  for (const b of G.balls) {
    if (b.team !== team || !alive(b) || b.state === 'hand') continue;
    const d = Math.hypot(b.pos.x - G.jack.pos.x, b.pos.z - G.jack.pos.z) - b.r - G.jack.r;
    if (!best || d < best.d) best = { ball: b, d };
  }
  return best;
}

/* ============================================================
   INTERFAZ
============================================================ */
const statBars = (s) => Object.entries(T.stats).map(([k, lbl]) =>
  `<div class="p3d-stat"><span>${lbl}</span><i><b style="width:${s[k] * 10}%"></b></i><em>${s[k]}</em></div>`).join('');
function bio(id) { return BIO[id][LANG]; }
function show(html, cls = '') { ui.innerHTML = html; ui.className = cls; }
let toastT = 0;
function toast(big, small = '', kind = '') {
  const t = $('#p3dToast');
  t.className = 'p3d-toast show ' + kind;
  t.innerHTML = `<strong>${big}</strong>${small ? `<span>${small}</span>` : ''}`;
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

function screenTitle() {
  if (ON.net) { const n = ON.net; ON.net = null; n.bye(); netStatus(true); }
  hideNotice();
  G.phase = 'title'; G.run++; G.mode = 'cpu'; G.me = 'p'; G.flight = null; G.hand = null;
  showAim(false); clearBalls(); keepAwake(false);
  document.body.classList.remove('p3d-online', 'p3d-playing');
  for (const id in CH) CH[id].root.visible = false;
  placeChar(CH.juan, -0.45, 6.4, 0.5, 'hero'); placeChar(CH.german, 0.45, 6.2, -0.5, 'think');
  CH.german.root.visible = true;
  seat(CH.jose, BENCH_SEATS[0]); seat(CH.ramon, BENCH_SEATS[1]);
  cam.orbit = { c: V3(0, 0, 2.5), r: 8.5, h: 3.4, a0: 0.42, amp: 0.38, speed: 0.12, look: V3(0, 0.7, 2.2) }; cam.k = 1.2;
  show(`<section class="p3d-screen p3d-title">
      <div class="p3d-title-box">
        <p class="p3d-kicker">${T.tagline}</p>
        <img class="p3d-crest" src="${CREST}" alt="" width="150" height="150"><h1>Woodpetanker's<span>${T.titleSub}</span></h1>
        <p class="p3d-lead">${T.intro}</p>
        <div class="p3d-actions">
          <button class="btn btn-primary p3d-big" data-act="play">${T.play}</button>
          <button class="btn btn-clay p3d-big" data-act="two">${T.twoPlayers}</button>
          <button class="btn btn-ghost p3d-reto-btn" data-act="reto"><b>${L.retoTitleBtn}</b><small id="retoSub">${retoSubText(Liga.retoLocal())}</small></button>
        </div>
        <div class="p3d-title-links">
          <button type="button" data-act="ranking"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 8h6v12H9zM3 13h6v7H3zM15 11h6v9h-6z"/></svg>${L.rankBtn}</button>
          <button type="button" data-act="profile"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="15" r="5"/><path d="M8.5 11 6 3h4l2 5 2-5h4l-2.5 8"/></svg>${L.achBtn}</button>
          <button type="button" data-act="how"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1V14M12 17.2v.1"/></svg>${T.howto}</button>
        </div>
        ${(() => { const r = loadRec(); return r.played ? `<p class="p3d-rec">${T.record(r.won, r.played, r.bestCm)}${r.streak > 1 ? ' · ' + T.streak(r.streak) : ''}</p>` : ''; })()}
        <p class="p3d-install" id="p3dInstall" hidden><button class="btn btn-ghost p3d-install-btn" type="button" data-act="install"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 19h14"/></svg>${T.install}</button><span>${T.installWhy}</span></p>
      </div>
    </section>`, 'is-title');
  install.paint();
  // los intentos del reto de hoy (por si se ha jugado en otro móvil con el mismo perfil) y lo que quedó por enviar
  Liga.retoEstado().then((r) => { const el = $('#retoSub'); if (el && G.phase === 'title') el.textContent = retoSubText(r); });
  Liga.flush();
}
const retoSubText = (r) => Retos.nombre(Retos.tipoDe(Liga.hoy())) + ' · ' + L.retoTitleSub(Math.max(0, 3 - r.intentos), r.mejor);
// «Dos jugadores»: en el mismo móvil (os lo pasáis), juntos cada uno con el suyo (uno lee el QR del otro) o cada uno
// desde su casa, por internet (partidas abiertas o código)
function screenTwo() {
  const wrap = document.createElement('div');
  wrap.className = 'p3d-modal'; wrap.id = 'p3dTwo';
  wrap.innerHTML = `<div class="p3d-panel p3d-two" role="dialog" aria-modal="true" aria-labelledby="twoT">
      <h2 id="twoT">${T.twoPlayers}</h2>
      <div class="p3d-two-grid">
        <button class="p3d-mode" data-mode="local"><b>${T.modeLocal}</b><span>${T.modeLocalWhy}</span></button>
        <button class="p3d-mode" data-mode="juntos"><b>${T.modeTogether}</b><span>${T.modeTogetherWhy}</span></button>
        <button class="p3d-mode" data-mode="internet"><b>${T.modeInternet}</b><span>${T.modeInternetWhy}</span></button>
      </div>
      <button class="btn btn-ghost" data-mode="">${T.back}</button>
    </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector('.p3d-mode').focus();
  const close = () => { wrap.remove(); removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', esc);
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b && e.target !== wrap) return;
    Audio.ui(); close();
    if (!b) return;
    if (b.dataset.mode === 'local') { G.mode = 'local'; G.me = null; G.selFor = 'p'; G.cid = null; G.seriesKey = null; screenSelect(); }
    else if (b.dataset.mode) toOnline(b.dataset.mode);
  });
}

function screenHow(back) {
  const items = T.how.map(([h, p], i) => `<div class="p3d-how-card"><b>${i + 1}</b><h3>${h}</h3><p>${p}</p></div>`).join('');
  const wrap = document.createElement('div');
  wrap.className = 'p3d-modal'; wrap.innerHTML = `<div class="p3d-panel p3d-how"><h2>${T.howto}</h2><div class="p3d-how-grid">${items}</div><p class="p3d-keys">${T.aimHintKeys}</p><button class="btn btn-clay" data-act="closeHow">${T.close}</button></div>`;
  document.body.appendChild(wrap);
  wrap.querySelector('[data-act=closeHow]').focus();
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.dataset.act === 'closeHow') { wrap.remove(); back && back(); } });
}

// Quién elige en esta pantalla: el jugador (contra la máquina), el jugador 1 y luego el 2 (los dos en el mismo móvil: G.selFor)
// o el de este móvil (en red; el del otro móvil sale marcado como «Rival» en su retrato)
const selTeam = () => (G.mode === 'online' ? G.me : G.mode === 'local' ? G.selFor : 'p');
const selKey = (team = selTeam()) => (team === 'p' ? 'pid' : 'cid');
// el jugador que no se puede elegir: el del jugador 1 (mismo móvil) o el que ya ha elegido el rival (en red)
function takenId() {
  if (G.mode === 'local') return G.selFor === 'c' ? G.pid : null;
  if (G.mode === 'online') return ON.rival.ok ? ON.rival.id : null;
  return null;
}
function screenSelect() {
  G.phase = 'select';
  for (const id in CH) CH[id].root.visible = false;
  CHARS.forEach((d, i) => placeChar(CH[d.id], (i - (CHARS.length - 1) / 2) * 0.7, 3.6, 0, 'idle'));   // (en fila, centrados)
  camTo(V3(0, 1.35, 8.2), V3(0, 0.95, 3.6), 2.2, 40);
  // (en el mismo móvil, el jugador 2 empieza en el primero libre)
  if (!G[selKey()] || G[selKey()] === takenId()) G[selKey()] = CHARS.map((d) => d.id).find((id) => id !== takenId());
  const cards = CHARS.map(d => `<button class="p3d-card" data-id="${d.id}" aria-pressed="false">
      <img src="${PORTRAIT[d.id] || ''}" alt="" width="160" height="160"><span>${d.name}</span>${d.guest ? `<em class="p3d-card-guest">${T.guestTag}</em>` : ''}<i class="p3d-card-tag" hidden></i></button>`).join('');
  const head = G.mode === 'local' ? T.chooseN(G.selFor === 'p' ? 1 : 2) : G.mode === 'reto' ? L.retoPick : T.choose;
  // (dos pasos: aquí solo se elige jugador; los puntos y el rival, después, en «Prepara la partida»: screenSetup)
  show(`<section class="p3d-screen p3d-select">
      <div class="p3d-sel-head"><h2>${head}</h2>${G.mode === 'online' ? `<p class="p3d-sel-sub" id="selSub"></p>` : ''}</div>
      <div class="p3d-sel-info p3d-panel" id="selInfo"></div>
      <div class="p3d-sel-bottom">
        <div class="p3d-cards">${cards}</div>
        <button class="btn btn-primary p3d-big p3d-pick" data-act="pick" id="selPick"></button>
      </div>
    </section>`, 'is-select');
  selectChar(G[selKey()]);
}
// las marcas de los retratos: el que no se puede elegir y, en red, el que está mirando el rival
function paintCards() {
  const taken = takenId(), mine = G[selKey()];
  const peek = G.mode === 'online' && !ON.rival.ok ? ON.rival.id : null;
  document.querySelectorAll('.p3d-card').forEach((c) => {
    const id = c.dataset.id, tag = c.querySelector('.p3d-card-tag');
    c.setAttribute('aria-pressed', String(id === mine));
    c.classList.toggle('is-taken', id === taken);
    c.setAttribute('aria-disabled', String(id === taken));
    const txt = id === taken ? (G.mode === 'local' ? T.playerN(1) : T.rivalTag) : id === peek ? T.rivalTag : '';
    tag.hidden = !txt; tag.textContent = txt; tag.classList.toggle('soft', id !== taken);
  });
  const pick = $('#selPick');
  if (pick) {
    const waiting = G.mode === 'online' && ON.ok;
    pick.textContent = waiting ? T.waitRival(ON.rival.id ? CH[ON.rival.id].def.name : '') : T.pick(CH[mine].def.name);
    pick.classList.toggle('is-wait', waiting);
    pick.setAttribute('aria-disabled', String(waiting || mine === taken));
  }
  const sub = $('#selSub');
  if (sub) sub.textContent = ON.rival.ok ? T.rivalPicked(CH[ON.rival.id].def.name) : T.rivalChoosing;
}
// paso 2: la partida (a cuántos puntos y el rival), con el jugador elegido a la vista y la opción de cambiarlo
function screenSetup() {
  G.phase = 'setup';
  const who = (id, change) => { const d = CH[id].def, [nick] = bio(id);
    return `<div class="p3d-who"><img src="${PORTRAIT[d.id] || ''}" alt="" width="160" height="160">
          <div><span class="p3d-nick">${nick}${d.guest ? ' · ' + T.guestTag : ''}</span><b>${d.name}</b></div>
          ${change ? `<button class="btn btn-ghost p3d-change" data-act="select">${T.change}</button>` : ''}</div>`; };
  const two = G.mode !== 'cpu', host = G.mode !== 'online' || G.me === 'p';
  const players = G.mode === 'cpu' ? who(G.pid, true)
    : G.mode === 'local' ? `${who(G.pid, true)}<p class="p3d-vs-mini">vs</p>${who(G.cid, false)}`
    : `${who(G.me === 'p' ? G.pid : G.cid, true)}<p class="p3d-vs-mini">vs</p>${who(G.me === 'p' ? G.cid : G.pid, false)}`;
  show(`<section class="p3d-screen p3d-select p3d-setup">
      <div class="p3d-sel-head"><h2>${T.setup}</h2></div>
      <div class="p3d-opts p3d-panel${two ? ' is-two' : ''}">
        ${players}
        <div class="p3d-opt"><span>${T.pointsTo}</span><div class="p3d-seg" data-key="target"${host ? '' : ' aria-disabled="true"'}>
          <button data-v="7" aria-pressed="${G.target === 7}"${host ? '' : ' disabled'}>7</button><button data-v="13" aria-pressed="${G.target === 13}"${host ? '' : ' disabled'}>13</button></div></div>
        ${G.mode === 'cpu' ? `<div class="p3d-opt"><span>${T.rival}</span><div class="p3d-seg" data-key="diff">
          ${['easy', 'normal', 'hard'].map(k => `<button data-v="${k}" aria-pressed="${G.diff === k}">${T.diff[k]}</button>`).join('')}</div></div>` : ''}
        ${host ? `<button class="btn btn-primary p3d-big" data-act="go">${T.toCourt}</button>`
          : `<p class="p3d-wait-host">${T.hostSets(CH[G.pid].def.name)}</p>`}
      </div>
    </section>`, 'is-select is-setup');
  frameSel(G.mode === 'online' ? G[selKey(G.me)] : G.pid);
}
function selectChar(id) {
  if (!CH[id]) return;
  if (id === takenId()) { toast(G.mode === 'local' ? T.takenLocal : T.takenRival, '', 'info'); return; }
  G[selKey()] = id;
  if (G.mode === 'online') { ON.ok = false; netSend({ t: 'sel', id, ok: false }); }
  const d = CH[id].def, [nick, text] = bio(id);
  $('#selInfo').innerHTML = `<p class="p3d-nick">${nick}</p><h3>${d.name}</h3>${d.guest ? `<p class="p3d-guest">${T.guest}</p>` : ''}<p>${text}</p><div class="p3d-stats">${statBars(d.stats)}</div>`;
  paintCards();
  CHARS.forEach((dd) => {
    const c = CH[dd.id], sel = dd.id === id;
    if (sel && c.rig.name !== 'hero') c.rig.wave();   // (el elegido saluda con la mano)
    c.root.position.z = sel ? 4.4 : 3.6; c.rig.pose(sel ? 'hero' : 'idle', 6);
    c.root.rotation.y = sel ? -0.25 : 0;
  });
  frameSel(id);
}
// «Jugar con …»: contra la máquina, a preparar la partida; con dos en el mismo móvil, el jugador 2 elige después del 1;
// en red, queda elegido y se espera al rival (los dos elegidos: a preparar la partida, ver onlineSel)
function pickChar() {
  const id = G[selKey()];
  if (id === takenId()) { toast(G.mode === 'local' ? T.takenLocal : T.takenRival, '', 'info'); return; }
  if (G.mode === 'local' && G.selFor === 'p') { G.selFor = 'c'; screenSelect(); return; }
  if (G.mode === 'reto') { retoIntro(); return; }
  if (G.mode === 'online') {
    if (ON.ok) return;
    ON.ok = true; netSend({ t: 'sel', id, ok: true });
    paintCards(); onlineSel(); return;
  }
  screenSetup();
}
// Encuadre del elegido: se busca el hueco libre más grande que dejan la barra de arriba, el título, la ficha, los
// retratos y las opciones, y el jugador se dibuja ENTERO en ese hueco (de los pies a la mano del saludo), sin nada
// encima. La cámara, siempre a la misma distancia y a la altura de su cintura, mirando de frente; el centro de la imagen
// se lleva al centro del hueco (proyección descentrada, cam.shift) y el ángulo se ajusta para que quepa.
const ANCHO = 0.5;   // ancho del jugador saludando, en proporción a su alto (medido: 0,36 a 0,42)
function freeRect() {
  const W = innerWidth, H = innerHeight;
  // (cajas sin transformaciones: la ficha entra con una animación que la desplaza)
  const box = (el) => { let x = 0, y = 0; for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x - 10, y - 10, x + el.offsetWidth + 10, y + el.offsetHeight + 10]; };
  const obs = ['.p3d-top', '.p3d-sel-head h2', '#selInfo', '.p3d-cards', '.p3d-pick', '.p3d-opts'].map((q) => document.querySelector(q)).filter((e) => e && e.offsetWidth).map(box);
  const xs = [...new Set([0, W, ...obs.flatMap((o) => [o[0], o[2]])])].filter((v) => v >= 0 && v <= W);
  const ys = [...new Set([0, H, ...obs.flatMap((o) => [o[1], o[3]])])].filter((v) => v >= 0 && v <= H);
  let best = [0, 0, W, H], score = -1;
  for (const x1 of xs) for (const x2 of xs) if (x2 > x1) for (const y1 of ys) for (const y2 of ys) {
    if (y2 <= y1 || obs.some((o) => o[0] < x2 && o[2] > x1 && o[1] < y2 && o[3] > y1)) continue;
    const sc = Math.min(y2 - y1, (x2 - x1) / ANCHO);          // alto que puede tener un jugador
    if (sc > score) { score = sc; best = [x1, y1, x2, y2]; }
  }
  return best;
}
function frameSel(id) {
  const c = CH[id], [x1, y1, x2, y2] = freeRect(), W = innerWidth, H = innerHeight;
  const alto = c.def.height * 1.12, centro = c.def.height * 0.53;        // (con margen arriba para la mano y la gorra)
  const k = Math.min((y2 - y1) * 0.94, (x2 - x1) / ANCHO) / alto;        // píxeles por metro a la altura del jugador
  const sx = (x1 + x2) / 2 - W / 2, sy = (y1 + y2) / 2 - H / 2, fh = H + 2 * Math.abs(sy), d = 4.2;
  const fov = Math.min(120, Math.max(12, 2 * Math.atan(fh / (2 * k * d)) * 180 / Math.PI));
  const px = c.root.position.x, pz = c.root.position.z;
  camTo(V3(px, centro, pz + d), V3(px, centro, pz), 2.4, fov);
  cam.tShift.set(sx, sy);
}
addEventListener('resize', () => { if (G.phase === 'select' || G.phase === 'setup') frameSel(G.pid); });

function screenVS(cb) {
  G.phase = 'vs';
  for (const id in CH) CH[id].root.visible = false;
  placeChar(P(), -0.75, 5.2, 0.35, 'hero'); placeChar(C(), 0.75, 5.2, -0.35, 'hero');
  cam.pos.set(0, 1.2, 10.5); cam.shift.set(0, 0); camTo(V3(0, 1.3, 8.0), V3(0, 1.05, 5.2), 1.4, 36);
  const pd = P().def, cd = C().def;
  // quién es quién: tú y la máquina; jugador 1 y 2 (mismo móvil); tú y tu rival (en red, cada uno lo ve desde su lado)
  const tag = (team) => G.mode === 'cpu' ? (team === 'p' ? T.you : T.cpu) : G.mode === 'local' ? T.playerN(team === 'p' ? 1 : 2) : (team === G.me ? T.you : T.rivalTag);
  // (en red) quién es cada uno en la liga: apodo, división y puntos
  const liga = (team) => {
    if (G.mode !== 'online') return '';
    const o = team === G.me ? ligaMe() : ON.ligaRival;
    return o && o.apodo ? `<em class="p3d-vs-liga">${o.division ? Liga.divBadge(o.division, 18) : ''}${escH(o.apodo)}${o.elo ? ' · ' + o.elo : ''}</em>` : '';
  };
  show(`<section class="p3d-screen p3d-vs"${G.mode === 'online' ? '' : ' data-act="skipvs"'}>
      <div class="p3d-vs-side p3d-vs-l"><img src="${PORTRAIT[pd.id]}" alt=""><div><small>${tag('p')}</small><b>${pd.name}</b><span>${bio(pd.id)[0]}${pd.guest ? ' · ' + T.guest : ''}</span>${liga('p')}</div></div>
      <div class="p3d-vs-mark">VS</div>
      <div class="p3d-vs-side p3d-vs-r"><img src="${PORTRAIT[cd.id]}" alt=""><div><small>${tag('c')}</small><b>${cd.name}</b><span>${bio(cd.id)[0]}${cd.guest ? ' · ' + T.guest : ''}</span>${liga('c')}</div></div>
      <p class="p3d-vs-sub">${T.mene} ${G.mene + 1} · ${T.starts(nameOf(G.starter))}</p>
    </section>`, 'is-vs');
  Audio.sting();
  // (en red, el que se une no sale de aquí por su cuenta: espera a que el anfitrión empiece la melé)
  if (!cb) return;
  let done = false; const go = () => { if (done) return; done = true; cb(); };
  later(3000, go);
  const skip = ui.querySelector('[data-act=skipvs]'); if (skip) skip.addEventListener('click', go);
}

function hud() {
  const pd = P().def, cd = C().def;
  const you = (team) => G.mode === 'online' && team === G.me ? `<small class="p3d-you">${T.you}</small>` : '';
  show(`<div class="p3d-hud">
      <div class="p3d-score p3d-score-p"><img src="${PORTRAIT[pd.id]}" alt=""><div><span>${pd.name}${you('p')}</span><b id="scP">${G.score.p}</b><i id="pipsP"></i></div></div>
      <div class="p3d-mene">${G.mode === 'reto' ? `<b id="meneN">${RETO.official ? L.retoOfficial(Liga.retoLocal().intentos + 1) : L.retoPracticeTag}</b><span>${Retos.nombre(RETO.tipo)}</span>` : `<b id="meneN">${T.mene} ${G.mene}</b><span>${T.pointsTo} ${G.target}</span>`}</div>
      <div class="p3d-score p3d-score-c"><div><span>${you('c')}${cd.name}</span><b id="scC">${G.score.c}</b><i id="pipsC"></i></div><img src="${PORTRAIT[cd.id]}" alt=""></div>
    </div>
    <div class="p3d-turn" id="turn" aria-live="polite"></div>
    <div class="p3d-pointinfo" id="pointInfo" aria-live="polite"></div>
    <div class="p3d-touch" id="touch" hidden>
      <p>${T.touchHint}</p>
      <div class="p3d-touch-bar"><i class="z2"></i><i class="z1"></i><b id="touchMark"></b></div>
    </div>
    <div class="p3d-controls" id="controls" hidden>
      <div class="p3d-seg p3d-type" role="group">
        <button data-type="point" aria-pressed="${G.aim.type === 'point'}">${T.point_t}</button><button data-type="shoot" aria-pressed="${G.aim.type === 'shoot'}">${T.shoot_t}</button>
      </div>
      <div class="p3d-power"><i><b id="powBar"></b></i><span id="powTxt"></span></div>
      <button class="btn btn-ghost p3d-view" data-act="view">${T.view}</button>
      <button class="btn btn-primary p3d-throw" data-act="throw">${T.throwBtn}</button>
      <p class="p3d-hint" id="hint">${T.aimHint}</p>
    </div>
    <div class="p3d-labels" id="labels"></div>`, 'is-hud' + (G.mode === 'reto' ? ' is-reto' : ''));
  updatePips();
}
function updatePips() {
  const pip = (n, team) => Array.from({ length: 3 }, (_, i) => `<em class="${i < n ? 'on' : ''} ${team}"></em>`).join('');
  const a = $('#pipsP'), b = $('#pipsC'); if (a) a.innerHTML = G.mode === 'reto' && RETO.tipo === 'sinfallo' ? '' : pip(G.left.p, 'p'); if (b) b.innerHTML = pip(G.left.c, 'c');
  const sp = $('#scP'), sc = $('#scC'), mn = $('#meneN');
  if (sp) sp.textContent = G.score.p; if (sc) sc.textContent = G.score.c; if (mn && G.mode !== 'reto') mn.textContent = `${T.mene} ${G.mene}`;
}
// de quién es el turno: el cartel sale un momento y se apaga solo (no tapa la tirada); la ficha de quien tira se queda encendida
let turnoT = 0;
function setTurn(txt, team) {
  const t = $('#turn'); if (!t) return; t.textContent = txt; t.className = 'p3d-turn show ' + (team || '');
  const h = $('.p3d-hud'); if (h) h.dataset.turno = team || '';
  clearTimeout(turnoT); turnoT = setTimeout(() => t.classList.add('fuera'), 2400);
}

/* ============================================================
   PARTIDA
============================================================ */
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
// (al volver a la página se vuelve a pedir: el navegador lo suelta al ocultarla. En red, también en los menús: un móvil
// con la pantalla apagada corta la conexión)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (ON.net || (G.cid && !['end', 'title', 'select'].includes(G.phase)))) keepAwake(true); });
// La partida empieza: contra la máquina, el rival sale al azar; con dos jugadores, ya están elegidos. En red, el
// anfitrión decide quién empieza y se lo dice al otro móvil (netStart), que llega aquí con opts.
function startMatch(opts) {
  Audio.ensure(); keepAwake(true); G.run++;
  document.body.classList.add('p3d-playing');
  if (G.mode === 'cpu') {
    const others = CHARS.map(d => d.id).filter(id => id !== G.pid);
    G.cid = others[(Math.random() * others.length) | 0];
  }
  G.score = { p: 0, c: 0 }; G.mene = 0; G.stats = newStats(); G.throwN = 0; G.firstTurnHint = true;
  G.maxDef = { p: 0, c: 0 }; G.noRank = false; G.ligaState = null;
  if (G.mode === 'online' && G.me === 'p') G.ligaMatch = Liga.nuevaPartida();   // (la partida de la liga: el mismo id en los dos móviles)
  G.typeOf = { p: 'point', c: 'point' }; G.aim.type = 'point';
  G.starter = opts ? opts.starter : Math.random() < 0.5 ? 'p' : 'c';
  // el marcador de la noche (partidas seguidas de los mismos dos): vuelve a cero si cambia la pareja
  const pair = G.pid + '|' + G.cid;
  if (opts && opts.series) G.series = opts.series;
  else if (G.seriesKey !== pair) G.series = { p: 0, c: 0 };
  G.seriesKey = pair;
  if (G.mode === 'online' && G.me === 'p') netSend({ t: 'start', pid: G.pid, cid: G.cid, target: G.target, starter: G.starter, series: G.series, liga: G.ligaMatch });
  if (G.mode === 'online' && G.me === 'c') { screenVS(null); return; }
  screenVS(() => { hud(); setupSpectators(); startMene(); });
}
// Los que no juegan miran la partida: cuatro, sentados en los dos bancos; los demás, de pie junto a ellos (STAND_SPOTS).
// Quién se sienta sale al azar en cada partida.
function setupSpectators() {
  const others = CHARS.map(d => d.id).filter(id => id !== G.pid && id !== G.cid);
  for (let i = others.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [others[i], others[j]] = [others[j], others[i]]; }
  others.forEach((id, i) => {
    if (i < BENCH_SEATS.length) { seat(CH[id], BENCH_SEATS[i]); return; }
    const s = STAND_SPOTS[(i - BENCH_SEATS.length) % STAND_SPOTS.length];
    placeChar(CH[id], s.x, s.z, s.r, 'idle'); CH[id].bench = -1; CH[id].afoot = true;   // (afoot: mira de pie; reacciona como los del banco)
  });
}
function clearBalls() { G.balls.forEach(removeBall); G.balls = []; G.jack = null; G.holder = null; quitaAros(); { const pi = $('#pointInfo'); if (pi) pi.className = 'p3d-pointinfo'; } measureLines.forEach(l => scene.remove(l)); measureLines.length = 0; $('#labels') && ($('#labels').innerHTML = ''); }
function standBy(team) {
  // el que lanza, en el círculo; el otro espera a un lado
  const thr = team === 'p' ? P() : C(), wait = team === 'p' ? C() : P();
  placeChar(thr, 0, COURT.circleZ + 0.05, Math.PI, 'idle');
  placeChar(wait, 2.75, 3.4, -2.0, 'idle');
}
// Una melé nueva (o la misma otra vez, si el boliche salió: replay). El boliche lo lanza quien empieza, solo: en red,
// lo decide el anfitrión y se lo manda al otro móvil como una tirada más.
function startMene(replay) {
  clearBalls();
  { const b = ui.querySelector('.p3d-next'); if (b) b.remove(); }
  if (!replay) G.mene++;
  G.left = { p: 3, c: 3 }; G.thrower = null; G.current = null; updatePips();
  const team = G.starter;
  standBy(team);
  setTurn(T.jack(nameOf(team)), team);
  G.phase = 'jack';
  camTo(V3(1.6, 1.6, COURT.circleZ + 2.6), V3(0, 0.4, 0), 2, 46);
  if (G.mode === 'online') {
    if (G.me !== 'p') return;                       // (el otro móvil espera la tirada del boliche)
    netSend({ t: 'mene', n: G.mene, starter: team, replay: !!replay, score: G.score });
  }
  later(700, () => {
    const dist = 6.6 + Math.random() * 3.0;
    const ang = (Math.random() - 0.5) * 0.12;
    launch(team, 'jack', ang, solvePower('jack', dist, 0, false), true);
  });
}

function nextThrower() {
  const { p, c } = G.left;
  if (!p && !c) return null;
  if (!p) return 'c'; if (!c) return 'p';
  const bp = bestOf('p'), bc = bestOf('c');
  if (!bp && !bc) return G.thrower ? (G.thrower === 'p' ? 'c' : 'p') : G.starter;
  if (!bp) return 'p'; if (!bc) return 'c';
  return bp.d <= bc.d ? 'c' : 'p';
}
// (en red solo lo llama el anfitrión, que avisa al otro móvil de a quién le toca)
function nextTurn() {
  const team = nextThrower();
  if (!team) return G.mode === 'reto' ? retoEnd(false) : endMene();
  if (G.mode === 'online') netSend({ t: 'turn', team, left: G.left });
  if (G.mode === 'reto') retoSiguiente();
  beginTurn(team);
}
function beginTurn(team) {
  G.current = team;
  standBy(team);
  if (humanHere(team)) enterAim();
  else if (G.mode === 'cpu') cpuTurn();
  else remoteTurn(team);
}

/* ---------- turno de una persona en este móvil ---------- */
function enterAim() {
  const team = G.current;
  G.phase = 'aim';
  // con dos en el mismo móvil, el rótulo dice a quién le toca coger el móvil
  setTurn(G.mode === 'local' ? T.turnOf(nameOf(team)) : T.yourTurn + ' · ' + nameOf(team), team);
  if (G.mode === 'local') toast(nameOf(team), T.passPhone, team === 'p' ? 'gold' : 'info');
  G.aim.type = G.typeOf[team];
  document.querySelectorAll('.p3d-type button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === G.aim.type)));
  const o = releasePoint(G.aim.type);
  const dx = G.jack.pos.x - o.x, dz = G.jack.pos.z - o.z;
  G.aim.ang = Math.atan2(dx, -dz);
  const spin = spinOf(team, G.aim.type);
  G.aim.power = solvePower(G.aim.type, Math.hypot(dx, dz), spin, G.aim.type === 'shoot') * (0.86 + Math.random() * 0.06);
  chOf(team).rig.pose(G.aim.type === 'point' ? 'aimP' : 'aimS', 5);
  if (G.mode === 'online') netSend({ t: 'aim', type: G.aim.type });
  const ctr = $('#controls'); ctr.hidden = false;
  $('#hint').hidden = !G.firstTurnHint;
  setView(G.view);
  updateAim();
}
/* ---------- turno del rival del otro móvil: se le ve preparar la tirada, que llega por la red (onNet: 'throw') ---------- */
function remoteTurn(team) {
  G.phase = 'remote';
  setTurn(T.turnOf(nameOf(team)), team);
  chOf(team).rig.pose('think', 4);
  camTo(V3(-1.2, 1.7, COURT.circleZ + 2.4), V3(0, 0.3, G.jack.pos.z + 1), 2, 46);
}
function setView(v) {
  G.view = v;
  if (G.phase !== 'aim') return;
  const tall = innerWidth / innerHeight < 0.85;   // móvil en vertical: más alto y más atrás para que el jugador no tape la pista
  if (v === 0) camTo(tall ? V3(0.7, 2.75, COURT.circleZ + 3.5) : V3(0.85, 1.75, COURT.circleZ + 2.6), V3(0, 0.1, G.jack.pos.z + (tall ? 1.3 : 0.8)), 2.6, tall ? 55 : 46);
  else camTo(V3(G.jack.pos.x + 0.4, 3.2, G.jack.pos.z + 2.6), V3(G.jack.pos.x, 0, G.jack.pos.z - 0.2), 2.6, 42);
}
function spinOf(team, type) { const st = chOf(team).def.stats; return type === 'point' ? st.efecto / 10 : 0.1; }
function noiseOf(team, type, power) {
  const st = chOf(team).def.stats;
  const tight = G.score.p >= G.target - 2 || G.score.c >= G.target - 2 || G.left[team] === 1;
  const pressure = 1 + (10 - st.temple) * 0.06 * (tight ? 1 : 0.4);
  let sa = (0.0035 + (10 - st.prec) * 0.0026) * pressure * (type === 'shoot' ? 1.15 : 1);
  let sp = (0.005 + (10 - st.prec) * 0.002) * pressure * (1 + Math.max(0, power - 0.75) * (10 - st.fuerza) * 0.12);
  if (team === 'c' && G.mode === 'cpu') { const m = { easy: 2.2, normal: 1.25, hard: 0.7 }[G.diff]; sa *= m; sp *= m; }   // (la dificultad, solo para la máquina)
  return { sa, sp };
}
function updateAim() {
  const a = G.aim, spin = spinOf(G.current, a.type);
  const pr = predict(a.type, a.power, a.ang, spin);
  const pos = aimLine.geometry.attributes.position;
  pr.pts.forEach((p, i) => pos.setXYZ(i, p.x, Math.max(p.y, 0.01), p.z));
  aimPts = pr.pts.map(p => V3(p.x, Math.max(p.y, 0.02), p.z));
  pos.needsUpdate = true; aimLine.computeLineDistances();
  const n = noiseOf(G.current, a.type, a.power);
  landMark.position.set(pr.land.x, 0.012, pr.land.z); landMark.material.opacity = 0.95;
  landMark.scale.set(Math.max(0.05, pr.dLand * n.sa * 1.6), Math.max(0.05, pr.dLand * n.sp * 3.2), 1);
  landMark.rotation.z = -a.ang;
  stopMark.position.set(pr.stop.x, 0.013, pr.stop.z); stopMark.visible = a.type === 'point';
  showAim(true); stopMark.visible = a.type === 'point';
  const pb = $('#powBar'), pt = $('#powTxt');
  if (pb) { pb.style.width = clamp(a.power, 0, 1) * 100 + '%'; pt.textContent = (a.type === 'point' ? pr.dStop : pr.dLand).toFixed(1).replace('.', ',') + ' m'; }
}
let drag = null;
// guía en pantalla mientras se arrastra: línea desde donde empezó el dedo y aro en el punto actual
const dragGuide = document.createElement('div');
dragGuide.className = 'p3d-drag'; dragGuide.setAttribute('aria-hidden', 'true');
dragGuide.innerHTML = '<svg><line/><circle class="o" r="18"/><circle class="d" r="26"/></svg><span></span>';
document.body.appendChild(dragGuide);
function drawGuide(x, y) {
  if (!drag) { dragGuide.classList.remove('show'); return; }
  const svg = dragGuide.firstChild, [ln, o, d] = svg.children;
  ln.setAttribute('x1', drag.x); ln.setAttribute('y1', drag.y); ln.setAttribute('x2', x); ln.setAttribute('y2', y);
  o.setAttribute('cx', drag.x); o.setAttribute('cy', drag.y); d.setAttribute('cx', x); d.setAttribute('cy', y);
  const lab = dragGuide.lastChild; lab.textContent = Math.round(clamp(G.aim.power, 0, 1) * 100) + ' %';
  lab.style.transform = `translate(${x}px, ${y - 58}px) translateX(-50%)`;
  dragGuide.classList.toggle('show', drag.moved > 6);
}
const buzz = (ms) => { try { if (navigator.vibrate && !reduceMotion) navigator.vibrate(ms); } catch (e) {} };
canvas.addEventListener('pointerdown', (e) => {
  Audio.ensure();
  if (G.phase !== 'aim') return;
  drag = { x: e.clientX, y: e.clientY, ang: G.aim.ang, pow: G.aim.power, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || G.phase !== 'aim') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
  G.aim.ang = clamp(drag.ang + dx / innerWidth * 0.7, -0.45, 0.45);
  G.aim.power = clamp(drag.pow + dy / (innerHeight * 0.9), 0.05, 1);
  updateAim(); drawGuide(e.clientX, e.clientY);
});
const endDrag = () => { const go = drag && drag.moved > 14 && G.phase === 'aim'; drag = null; drawGuide(); if (go) playerThrow(); };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', () => { drag = null; drawGuide(); });
addEventListener('keydown', (e) => {
  if (G.phase === 'touch' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); touchStop(false); return; }
  if (G.phase === 'aim') {
    const k = e.key;
    if (k === 'ArrowLeft') G.aim.ang = clamp(G.aim.ang - 0.006, -0.45, 0.45);
    else if (k === 'ArrowRight') G.aim.ang = clamp(G.aim.ang + 0.006, -0.45, 0.45);
    else if (k === 'ArrowUp') G.aim.power = clamp(G.aim.power + 0.006, 0.05, 1);
    else if (k === 'ArrowDown') G.aim.power = clamp(G.aim.power - 0.006, 0.05, 1);
    else if (k === ' ' || k === 'Enter') { e.preventDefault(); playerThrow(); return; }
    else if (k === 't' || k === 'T') { setType(G.aim.type === 'point' ? 'shoot' : 'point'); return; }
    else if (k === 'v' || k === 'V') { setView(1 - G.view); return; }
    else return;
    e.preventDefault(); updateAim();
  } else if (G.phase === 'select' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault(); Audio.ui();
    const i = CHARS.findIndex((d) => d.id === G[selKey()]), n = CHARS.length, dir = e.key === 'ArrowRight' ? 1 : n - 1;
    let j = (i + dir) % n; if (CHARS[j].id === takenId()) j = (j + dir) % n;   // (se salta el que no se puede elegir)
    selectChar(CHARS[j].id);
  } else if (G.phase === 'setup' && e.key === 'Escape') { e.preventDefault(); backToSelect(false);
  } else if (e.key === 'Enter' && (G.phase === 'select' || G.phase === 'setup') && !(document.activeElement && document.activeElement.closest('#ui button'))) {
    e.preventDefault(); ui.querySelector(G.phase === 'select' ? '[data-act=pick]' : '[data-act=go]').click();
  } else if ((e.key === 'Enter' || e.key === ' ') && ui.querySelector('[data-act=next]')) { e.preventDefault(); ui.querySelector('[data-act=next]').click(); }
});
function setType(type) {
  if (G.phase !== 'aim' || G.aim.type === type) return;
  const team = G.current, old = G.aim.type, d = predict(old, G.aim.power, 0, spinOf(team, old));
  G.aim.type = G.typeOf[team] = type;
  G.aim.power = clamp(solvePower(type, old === 'point' ? d.dStop : d.dLand, spinOf(team, type), type === 'shoot'), 0.05, 1);
  document.querySelectorAll('.p3d-type button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === type)));
  chOf(team).rig.pose(type === 'point' ? 'aimP' : 'aimS', 5);
  if (G.mode === 'online') netSend({ t: 'aim', type });
  toast(type === 'point' ? T.point_t : T.shoot_t, type === 'point' ? T.point_h : T.shoot_h, 'info');
  updateAim();
}
/* El «toque»: al soltar, una marca va y viene por una barra; parar en el centro da un tiro limpio.
   Es lo que convierte la puntería en habilidad: el mismo tiro sale 5 veces más preciso con buen toque. */
const touch = { t: 0, speed: 3, x: 0, armed: 0 };
function playerThrow() {
  if (G.phase !== 'aim') return;
  G.firstTurnHint = false;
  $('#controls').hidden = true; buzz(12);
  const team = G.current, st = chOf(team).def.stats;
  const tight = G.score.p >= G.target - 2 || G.score.c >= G.target - 2 || G.left[team] === 1;
  touch.t = Math.random() * 0.4; touch.x = 0; touch.armed = performance.now() + 180;
  // (la dificultad elegida contra la máquina también aprieta el toque; entre dos personas, el de «Normal»)
  touch.speed = (2.5 + (10 - st.temple) * 0.2 + (tight ? 0.6 : 0)) * (G.mode === 'cpu' ? { easy: 0.8, normal: 1, hard: 1.2 }[G.diff] : 1);
  const el = $('#touch'); if (el) el.hidden = false;
  G.phase = 'touch';
}
function touchUpdate(dt) {
  touch.t += dt;
  touch.x = 0.5 - 0.5 * Math.cos(touch.t * touch.speed);            // 0 → 1 → 0…
  const m = $('#touchMark'); if (m) m.style.left = (touch.x * 100).toFixed(2) + '%';
  if (touch.t * touch.speed > Math.PI * 6) touchStop(true);          // tres idas y vueltas sin tocar: sale como esté
}
function touchStop(auto) {
  if (G.phase !== 'touch' || (!auto && performance.now() < touch.armed)) return;
  const q = 1 - Math.abs(touch.x - 0.5) * 2;                          // 1 = centro exacto
  const mult = q >= 0.88 ? 0.3 : 1.8 - 1.4 * (q / 0.88);              // dispersión: ×0,3 (perfecto) … ×1,8 (extremo)
  const el = $('#touch'); if (el) el.hidden = true;
  showAim(false);
  if (q >= 0.88) { toast(T.touchPerfect, '', 'gold'); buzz([14, 30, 14]); Audio.ui(); }
  else if (q >= 0.55) toast(T.touchGood, '', 'info');
  else { toast(T.touchBad, '', 'bad'); buzz(40); }
  G.lastTouch = q;
  const team = G.current, n = noiseOf(team, G.aim.type, G.aim.power);
  launch(team, G.aim.type, G.aim.ang + gauss() * n.sa * mult, G.aim.power * (1 + gauss() * n.sp * mult));
}
addEventListener('pointerdown', () => touchStop(false));

/* ---------- turno de la CPU ---------- */
function cpuTurn() {
  G.phase = 'cpu';
  setTurn(T.turnOf(nameOf('c')), 'c');
  C().rig.pose('think', 4);
  camTo(V3(-1.2, 1.7, COURT.circleZ + 2.4), V3(0, 0.3, G.jack.pos.z + 1), 2, 46);
  later(900, () => {
    const st = C().def.stats, jack = G.jack.pos;
    const pb = bestOf('p'), cb = bestOf('c');
    let type = 'point', tgt = { x: jack.x + (Math.random() - 0.5) * 0.04, z: jack.z + 0.03 };
    if (pb && (!cb || pb.d < cb.d)) {
      // El rival tiene el punto: ¿arrimar mejor o sacarle la bola? Depende de lo cerca que esté, de cuántos puntos
      // lleva, del carácter del jugador (tirador o arrimador) y de las bolas que quedan.
      const pPts = G.balls.filter(b => b.team === 'p' && alive(b) && b.state !== 'hand' && dist(b) < (cb ? cb.d : Infinity)).length;
      let want = pb.d < 0.12 ? 0.85 : pb.d < 0.3 ? 0.55 : pb.d < 0.5 ? 0.2 : 0;
      want += (pPts - 1) * 0.15 + (st.fuerza - 6) * 0.05 - (st.prec - 6) * 0.04;
      if (G.left.c === 1 && G.left.p > 0) want -= 0.15;                 // la última bola se guarda para arrimar
      const k = { easy: 0.45, normal: 1, hard: 1.3 }[G.diff];
      if (pb.d < 0.6 && Math.random() < clamp(want * k, 0, 0.95)) { type = 'shoot'; tgt = { x: pb.ball.pos.x, z: pb.ball.pos.z + 0.09 }; }
    } else if (cb && G.diff !== 'easy') {
      // Ya tiene el punto: arrima un poco por delante del boliche para tapar el camino
      tgt = { x: jack.x + (Math.random() - 0.5) * 0.1, z: jack.z + 0.12 + Math.random() * 0.1 };
    }
    const o = releasePoint(type);
    const dx = tgt.x - o.x, dz = tgt.z - o.z;
    const spin = spinOf('c', type);
    const power = solvePower(type, Math.hypot(dx, dz), spin, type === 'shoot');
    const ang = Math.atan2(dx, -dz);
    const n = noiseOf('c', type, power);
    C().rig.pose(type === 'point' ? 'aimP' : 'aimS', 5);
    later(650, () => launch('c', type, ang + gauss() * n.sa, power * (1 + gauss() * n.sp)));
  });
}

/* ---------- lanzamiento (animación + física) ---------- */
// Una tirada decidida en este móvil (por la persona, la máquina o el anfitrión con el boliche): con su semilla para el
// azar de la grava y, en red, enviada al otro móvil, que la repite igual (onNet: 'throw')
function launch(team, type, ang, power, isJackThrow = false) {
  const seed = (Math.random() * 4294967296) >>> 0;
  if (G.mode === 'reto' && RETO.official && !RETO.started) { RETO.started = true; Liga.retoEmpieza(); }
  if (G.mode === 'online') netSend({ t: 'throw', n: G.throwN + 1, team, type, ang, power, jack: isJackThrow, seed });
  throwBall(team, type, ang, power, isJackThrow, seed);
}
/* La tirada, en tercera persona: la cámara se acerca por detrás del que lanza, por encima del hombro de la bola, y se le
   ve de cerca mientras lleva el brazo atrás y suelta. Al salir la bola, la cámara sigue un momento a su espalda y luego
   va tras ella (tick). Medidas desde el que lanza: x a su derecha, z hacia atrás; para tirar se lanza de pie y para
   arrimar, agachado; en un móvil en vertical la imagen es estrecha y la cámara va más centrada y más alta. */
const TCAM = {
  tall: { point: { x: 0.34, y: 1.42, z: 1.55, lx: 0.1, ly: 0.55, lz: -3.2, fov: 58 }, shoot: { x: 0.36, y: 2.0, z: 1.75, lx: 0.1, ly: 0.95, lz: -3.4, fov: 58 } },
  wide: { point: { x: 0.72, y: 1.2, z: 1.5, lx: 0.28, ly: 0.5, lz: -3.2, fov: 46 }, shoot: { x: 0.8, y: 1.74, z: 1.65, lx: 0.32, ly: 1.0, lz: -3.4, fov: 46 } },
};
function throwCam(ch, type) {
  const c = TCAM[innerWidth / innerHeight < 0.85 ? 'tall' : 'wide'][type === 'shoot' ? 'shoot' : 'point'], p = ch.root.position, k = ch.rig.k;
  return { pos: V3(p.x + c.x, c.y * k, p.z + c.z), look: V3(p.x + c.lx, c.ly, p.z + c.lz), fov: c.fov };
}
const smooth01 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function throwBall(team, type, ang, power, isJackThrow, seed = (Math.random() * 4294967296) >>> 0) {
  G.phase = 'throw'; G.throwN++; document.body.classList.add('p3d-ya-lanzo');   // (la ayuda de cómo se lanza ya no hace falta)
  const ch = chOf(team), run = G.run;
  const tc = reduceMotion ? null : throwCam(ch, type);
  if (tc) camTo(tc.pos, tc.look, 3.4, tc.fov);
  const ball = makeBall(isJackThrow ? 'j' : team);
  ball.thrownBy = team; ball.type = type;
  G.balls.push(ball); if (isJackThrow) G.jack = ball; else { G.left[team]--; G.thrower = team; }
  updatePips();
  G.hand = { ball, ch };
  const pointer = type !== 'shoot';
  const keys = pointer
    ? [{ t: 0.25, p: 'aimP' }, { t: 0.8, p: 'backP' }, { t: 1.02, p: 'relP', ev: 'release' }, { t: 1.4, p: 'follP' }, { t: 2.3, p: 'follP' }, { t: 2.9, p: 'watch' }]
    : [{ t: 0.25, p: 'aimS' }, { t: 0.72, p: 'backS' }, { t: 0.93, p: 'relS', ev: 'release' }, { t: 1.25, p: 'follS' }, { t: 2.0, p: 'follS' }, { t: 2.6, p: 'watch' }];
  ch.rig.play(keys, () => {
    if (G.run !== run) return;                       // (ya no es la misma partida)
    for (const b of G.balls) endFix(b);
    const spin = isJackThrow ? 0 : spinOf(team, type);
    const pr = predict(type, Math.max(0.03, power), ang, spin);
    ball.pos.set(pr.origin.x, pr.origin.y, pr.origin.z);
    ball.vel.set(pr.vel.x, pr.vel.y, pr.vel.z);
    ball.spin = spin; ball.state = 'flying'; G.hand = null;
    G.flight = { ball, type, team, t: 0, slowDone: false, cam: tc };
    G.hitInfo = null;
    G.rng = seeded(seed); G.acc = 0;                 // (el mismo azar y los mismos pasos en los dos móviles: simulate)
    Audio.whoosh();
    G.phase = 'sim'; G.settleT = 0;
  });
}

/* ---------- simulación y eventos ---------- */
function handleEvents() {
  for (const ev of G.events) {
    if (ev.type === 'land') {
      Audio.land(ev.f); world.dust.emit(ev.ball.pos, 8 + ev.f * 26, 0.4 + ev.f);
      if (ev.f > 0.55) cam.shake = 0.025 * ev.f;
    } else if (ev.type === 'hit') {
      Audio.clack(ev.f, ev.wood); world.dust.emit(ev.a.pos, 6, 0.3);
      const fl = G.flight && G.flight.ball;
      if (fl && (ev.a === fl || ev.b === fl) && !G.hitInfo) {
        const other = ev.a === fl ? ev.b : ev.a;
        G.hitInfo = { other, at: other.pos.clone(), flying: fl.state === 'flying' };
      }
    } else if (ev.type === 'back') {
      Audio.board();
      const b = ev.ball;
      if (b.isJack) { G.jackOut = true; }
      else if (b.state !== 'dead') { b.state = 'dead'; b.vel.set(0, 0, 0); toast(T.dead, T.deadWhy, 'bad'); Audio.ooh(); }
    } else if (ev.type === 'side') { Audio.board(); }
  }
  G.events.length = 0;
}
// La física va a pasos fijos (STEP, 1/240 s), con lo que sobra de un fotograma guardado para el siguiente: así la
// tirada no depende de cuántos fotogramas por segundo dibuje cada móvil (en red, los dos la simulan a la vez)
function simulate(dt) {
  G.acc += dt;
  for (let n = 0; G.acc >= STEP && n < 240; n++) { stepBalls(G.balls, STEP, G.events, G.rng); G.acc -= STEP; }
  handleEvents();
  // cámara lenta justo antes de un tiro de bola
  const f = G.flight;
  if (f && f.ball.state === 'flying' && f.type === 'shoot' && !f.slowDone && !reduceMotion) {
    for (const b of G.balls) {
      if (b === f.ball || b.isJack || !alive(b) || b.team === f.team) continue;
      const d = b.pos.distanceTo(f.ball.pos);
      if (d < 0.9) { f.slowDone = true; slowT = 0.9; break; }
    }
  }
}
// Las bolas paradas: qué ha pasado con la tirada (melé nula, carreau, tiro de bola) y las cuentas de cada jugador.
// Devuelve lo que hay que enseñar (present), que en red el anfitrión manda tal cual al otro móvil.
function afterSettle() {
  const f = G.flight; G.flight = null;
  const out = [];
  if (G.jackOut) { G.jackOut = false; out.push('null'); }
  else if (f && f.ball.isJack) {
    const d = COURT.circleZ - f.ball.pos.z;
    if (d < 5.6 || d > 10.2) out.push('null');
  } else if (f) {
    if (G.hitInfo && G.hitInfo.other.team !== f.team && !G.hitInfo.other.isJack && f.type === 'shoot') {
      const moved = f.ball.state !== 'dead' && Math.hypot(f.ball.pos.x - G.hitInfo.at.x, f.ball.pos.z - G.hitInfo.at.z) < 0.35;
      if (moved && G.hitInfo.flying) { out.push('carreau'); G.stats[f.team].carreaux++; } else out.push('hit');
    }
    if (f.type === 'point' && f.ball.state !== 'dead') {
      const d = Math.hypot(f.ball.pos.x - G.jack.pos.x, f.ball.pos.z - G.jack.pos.z) - R_B - R_J, st = G.stats[f.team];
      if (st.best === null || d < st.best) st.best = d;
    }
  }
  present(out, f);
  return out;
}
/* Los del banco reaccionan a la tirada: si ha sido buena aplauden o levantan los brazos, y si ha sido muy mala se llevan
   las manos a la cabeza o niegan con ella. Cada uno a su aire: ni todos hacen lo mismo ni a la vez, y alguno ni se inmuta.
   grade: 'great' (carreau, o una bola pegada al boliche), 'good' (saca una bola rival, o arrima bien y se lleva el punto),
   'bad' (tira a sacar y no da a nada, o arrima muy lejos), 'awful' (la bola fuera de la pista, o melé nula). */
function shotGrade(out, f, hold) {
  if (out.includes('null')) return 'awful';
  if (!f || !f.ball || f.ball.isJack || !G.jack) return null;
  if (out.includes('carreau')) return 'great';
  if (f.ball.state === 'dead') return 'awful';
  if (out.includes('hit')) return 'good';
  if (f.type !== 'point') return 'bad';
  const d = Math.hypot(f.ball.pos.x - G.jack.pos.x, f.ball.pos.z - G.jack.pos.z) - R_B - R_J;
  return d < 0.08 ? 'great' : d < 0.3 && hold === f.team ? 'good' : d > 2.2 ? 'bad' : null;
}
function benchReact(grade, mine = false) {
  if (!grade) return;
  const rnd = (a, b) => a + Math.random() * (b - a), plan = [];
  for (const id in CH) {
    const c = CH[id]; if (!(c.seated || c.afoot) || !c.root.visible) continue;
    const r = Math.random(), g = c.seated ? { sitCheer: 'sitCheer', sitClap: 'sitClap', sitSad: 'sitSad' } : { sitCheer: 'cheer', sitClap: 'clap', sitSad: 'sad' };   // (los de pie, los mismos gestos sin sentarse)
    // (lo que hará cada uno se decide ya, para saber a quién enfocar: [cuánto se nota, el gesto])
    const act = grade === 'great' ? (r < 0.55 ? [3, () => c.rig.react(g.sitCheer, rnd(1.2, 1.8), [g.sitClap, rnd(1.4, 2.2)])] : [2, () => c.rig.react(g.sitClap, rnd(2.4, 3.4))])
      : grade === 'good' ? (r < 0.65 ? [2, () => c.rig.react(g.sitClap, rnd(1.5, 2.4))] : r < 0.8 ? [3, () => c.rig.react(g.sitCheer, rnd(1, 1.5))] : null)
      : grade === 'awful' ? (r < 0.55 ? [3, () => c.rig.react(g.sitSad, rnd(1.8, 2.6))] : r < 0.85 ? [2, () => c.rig.no(rnd(1.2, 1.6))] : null)
      : r < 0.3 ? [3, () => c.rig.react(g.sitSad, rnd(1.2, 1.8))] : r < 0.7 ? [2, () => c.rig.no(rnd(1, 1.4))] : null;
    if (!act) continue;
    if (c.seated) plan.push({ c, w: act[0] });   // (la toma del banco enfoca a los sentados)
    later(rnd(0, 500), () => { if (c.seated || c.afoot) act[1](); });
  }
  // los buenos puntos, por turnos: uno lo celebra el animador del balcón y el siguiente, los compañeros (si ninguno va a hacer nada, el animador)
  const bueno = grade === 'great' || grade === 'good';
  if (bueno) { BS.balcon = !BS.balcon || !plan.length; if (BS.balcon && balconCut(grade === 'great' ? 4000 : 2900)) return; }
  if (!(portrait() || (bueno && ANIM && !reduceMotion)) || !plan.length) return;   // (en horizontal, el banco solo cuando se turna con el animador)
  if (G.mode !== 'reto' && G.left.p + G.left.c === 0) return;   // (la última bola de la melé: el banco sale enseguida, al medir)
  const big = grade === 'great' || grade === 'awful';
  if (!big && !bueno && (BS.last === G.throwN - 1 || Math.random() > (mine ? 0.8 : 0.45))) return;
  BS.last = G.throwN;
  const w = [0, 0]; for (const q of plan) if (q.c.bench >= 0) w[q.c.bench] += q.w;
  benchCut(w[0] && w[1] ? (Math.random() < (grade === 'great' ? 0.6 : 0.4) ? 2 : w[0] > w[1] ? 0 : w[1] > w[0] ? 1 : +(Math.random() < 0.5)) : w[0] ? 0 : 1, grade === 'great' ? 2000 : 1650);
}
/* El banco, en primer plano. Con el móvil en vertical la imagen es estrecha y el banco, a un lado de la pista, queda fuera:
   no se les veía reaccionar. Cuando una tirada les hace reaccionar, la cámara corta un momento al banco, como en una
   retransmisión, y vuelve a donde estaba. Tres planos: cada banco de cerca (dos personas: se les ve la cara) o los dos a
   la vez; se elige el banco donde más se mueven. Con una tirada muy buena o muy mala sale siempre; con una buena o una
   mala, no siempre ni dos veces seguidas, y más si la tirada es de quien juega en este móvil. El juego espera a que acabe
   el plano (BS.hold) y, en red, el otro móvil aguanta mientras lo que le llega (BS.until, en netPump). También sale al
   acabar la melé, cuando el banco celebra (endMene). */
const BS = { hold: 0, until: 0, last: -9, back: null };
const BCAM = [V3(0.6, 1.15, -0.9), V3(0.9, 1.15, 1.2), V3(1.2, 1.25, 3.0)];   // desde dónde se mira: al banco del fondo, al de delante, a los dos
const portrait = () => innerWidth < innerHeight;
// (el encuadre: mira al centro del grupo, visto desde p, y abre lo justo para que quepan a lo ancho, brazos en alto incluidos;
//  se apunta por encima de las cabezas, para que queden bajo los avisos del centro de la pantalla)
function frameSeated(who, p) {
  let a0 = Infinity, a1 = -Infinity, dm = 0;
  for (const c of who) {
    const dx = c.root.position.x - p.x, dz = c.root.position.z - p.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, -dz), w = Math.atan(0.46 / d);
    a0 = Math.min(a0, a - w); a1 = Math.max(a1, a + w); dm += d / who.length;
  }
  const mid = (a0 + a1) / 2, fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan((a1 - a0) / 2) / (innerWidth / innerHeight))), 34, 60);
  return { pos: p.clone(), look: V3(p.x + Math.sin(mid) * dm, 1.4, p.z - Math.cos(mid) * dm), fov };
}
// pick: 0 o 1, ese banco; 2, los dos. ms: lo que dura el plano; at: cuánto tarda en cortar. Devuelve lo que hay que esperar
function benchCut(pick, ms, at = 150) {
  const who = Object.values(CH).filter((c) => c.seated && c.root.visible && (pick === 2 || c.bench === pick));
  if (!who.length) return 0;
  const run = G.run, end = performance.now() + at + ms;
  BS.hold = at + ms; BS.until = end + 80;
  later(at, () => {
    const fr = frameSeated(who, BCAM[pick]);
    const me = BS.back = { pos: cam.tPos.clone(), look: cam.tLook.clone(), fov: cam.fov };
    camCut(fr.pos, fr.look, fr.fov);
    if (!reduceMotion) camTo(fr.pos.clone().lerp(fr.look, 0.07), fr.look, 0.4);   // (se acerca un poco, despacio)
    // el plano acaba a su hora, pase lo que pase; la cámara vuelve solo si la partida sigue y nadie la ha movido entretanto
    setTimeout(() => {
      if (BS.back !== me) return;
      BS.back = null;
      if (G.run === run && cam.tLook.equals(fr.look)) camCut(me.pos, me.look, me.fov);
    }, Math.max(0, end - performance.now()));
  });
  return BS.hold;
}
/* El animador del balcón (animador.js): en los buenos puntos la cámara se va al bloque de la derecha y se acerca hasta él, que
   baila con los pompones; luego vuelve a donde estaba. Se carga después de la portada, sin hacer esperar a nadie: si aún no
   ha llegado (o el móvil pide menos movimiento), lo celebra el banco, como antes. Mismas reglas que benchCut (BS). */
let ANIM = null, animListo = null;
function balconCut(ms, at = 250) {
  if (!ANIM || reduceMotion) return 0;
  const run = G.run, end = performance.now() + at + ms;
  BS.hold = at + ms; BS.until = end + 80; BS.last = G.throwN;
  later(at, () => {
    const me = BS.back = { pos: cam.tPos.clone(), look: cam.tLook.clone(), fov: cam.fov }, c = ANIM.centro(), r = innerWidth / innerHeight;
    ANIM.sale();
    const lejos = c.clone(); lejos.y -= 2.2;   // (más abierto o más alto asoma el borde de la panorámica)
    camCut(OJO, lejos, r < 0.85 ? 26 : 22);
    camTo(OJO, c, 1.5, clamp(THREE.MathUtils.radToDeg(2 * Math.atan(1.3 / r / 18.8)), 10, 17));
    setTimeout(() => {
      ANIM.quita();
      if (BS.back !== me) return;
      BS.back = null;
      if (G.run === run && cam.tLook.equals(c)) camCut(me.pos, me.look, me.fov);
    }, Math.max(0, end - performance.now()));
  });
  return BS.hold;
}
function present(out, f) {
  BS.hold = 0;
  if (out.includes('null')) { if (G.mode === 'reto') toast(L.retoNoMark, L.retoJackOut, 'bad'); else toast(T.nullMene, T.nullWhy, 'bad'); benchReact('awful'); return; }
  if (G.mode === 'reto' && Retos.esPuntos(RETO.tipo)) { retoPunto(f); return; }
  if (out.includes('carreau')) { toast(T.carreau, nameOf(f.team), 'gold'); buzz([30, 40, 60]); Audio.applause(0.8); chOf(f.team).rig.pose('cheer', 6); }
  else if (out.includes('hit')) toast(T.hit, '', 'info');
  const hold = updatePoint();
  { const g = shotGrade(out, f, hold); benchReact(g, !!f && humanHere(f.team)); if (g === 'good') Audio.applause(0.4); else if (g === 'great' && !out.includes('carreau')) Audio.applause(0.8); }
  if (f && f.ball && !f.ball.isJack && !out.includes('carreau')) {
    const ch = chOf(f.team), oth = chOf(other(f.team));
    if (f.ball.state === 'dead') ch.rig.pose('sad', 5);
    else if (hold === f.team) { ch.rig.pose('fist', 7); oth.rig.pose('think', 3); }
    else ch.rig.pose('think', 3);
  }
}
/* quién tiene el punto y a qué distancia: lo más importante para decidir si arrimar o tirar */
function updatePoint() {
  const el = $('#pointInfo'); G.holder = null;
  if (!G.jack) { if (el) el.className = 'p3d-pointinfo'; return null; }
  if (G.mode === 'reto' && Retos.esPuntos(RETO.tipo)) {
    if (el) { el.textContent = Retos.R.ahora(RETO.total); el.className = 'p3d-pointinfo' + (G.phase === 'retoIntro' ? '' : ' show p'); }
    return null;
  }
  if (G.mode === 'reto') {
    const bp = bestOf('p');
    if (!bp) { if (el) el.className = 'p3d-pointinfo'; return null; }
    G.holder = bp.ball;
    if (el) { el.textContent = L.retoNow(Math.max(0, bp.d * 100)); el.className = 'p3d-pointinfo show p'; }
    return 'p';
  }
  const bp = bestOf('p'), bc = bestOf('c');
  const w = bp && (!bc || bp.d < bc.d) ? 'p' : bc ? 'c' : null;
  if (!w) { if (el) el.className = 'p3d-pointinfo'; return null; }
  const b = w === 'p' ? bp : bc, cm = Math.max(0, Math.round(b.d * 100));
  G.holder = b.ball;
  // («tienes el punto» solo para el de este móvil; con dos en el mismo, el nombre de quien lo tiene)
  if (el) { el.textContent = G.mode !== 'local' && w === G.me ? T.youHold(cm) : T.holds(nameOf(w), cm); el.className = 'p3d-pointinfo show ' + w; }
  return w;
}

/* ---------- fin de melé: medición ---------- */
// (en red, el otro móvil llega aquí con lo que ha medido el anfitrión: forced)
function endMene(forced) {
  G.phase = 'measure'; G.current = null;
  const bp = bestOf('p'), bc = bestOf('c');
  let win = null, pts = 0;
  if (forced) { win = forced.win; pts = forced.pts; }
  else if (bp && (!bc || bp.d < bc.d)) { win = 'p'; pts = G.balls.filter(b => b.team === 'p' && alive(b) && dist(b) < (bc ? bc.d : Infinity)).length; }
  else if (bc) { win = 'c'; pts = G.balls.filter(b => b.team === 'c' && alive(b) && dist(b) < (bp ? bp.d : Infinity)).length; }
  if (G.mode === 'online' && G.me === 'p') netSend({ t: 'measure', win, pts, stats: G.stats });
  const j = G.jack.pos;
  const t = $('#turn'); if (t) t.className = 'p3d-turn';
  // encuadre: boliche + la mejor bola de cada equipo
  const fp = [j, ...[bp, bc].filter(Boolean).map(b => b.ball.pos)];
  const c = fp.reduce((a, p) => a.add(V3(p.x, 0, p.z)), V3()).multiplyScalar(1 / fp.length);
  const spread = Math.max(0.25, ...fp.map(p => Math.hypot(p.x - c.x, p.z - c.z)));
  camTo(V3(c.x + 0.05, 0.9 + spread * 2.4, c.z + 0.5 + spread * 1.1), V3(c.x, 0, c.z - 0.05), 2.2, 42);
  // líneas de medición y etiquetas
  const labels = $('#labels'); labels.innerHTML = '';
  for (const [team, b] of [['p', bp], ['c', bc]]) {
    if (!b) continue;
    const g = new THREE.BufferGeometry().setFromPoints([V3(j.x, 0.03, j.z), V3(b.ball.pos.x, 0.03, b.ball.pos.z)]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: TEAMCOL[team], depthTest: false, transparent: true }));
    l.renderOrder = 11; scene.add(l); measureLines.push(l);
    const el = document.createElement('div'); el.className = 'p3d-label ' + team;
    el.innerHTML = `${nameOf(team)} <b>${Math.max(0, Math.round(b.d * 100))} ${T.cm}</b>`;
    el._pos = V3((j.x + b.ball.pos.x) / 2, 0.05, (j.z + b.ball.pos.z) / 2);
    labels.appendChild(el);
  }
  later(1300, () => {
    if (win) {
      // la partida acaba justo en los puntos elegidos (13 o 7): la última melé suma solo hasta ahí (de 12, con 2 bolas
      // mejor colocadas, 13 y no 14), y el aviso dice lo que sube el marcador
      const suma = Math.min(pts, G.target - G.score[win]);
      G.score[win] += suma; G.stats[win].menes++;
      if (G.maxDef) for (const t of ['p', 'c']) G.maxDef[t] = Math.max(G.maxDef[t], G.score[other(t)] - G.score[t]);
      G.starter = win; updatePips();
      toast(T.meneWon(nameOf(win)), T.scores(nameOf(win), suma), goodFor(win) ? 'gold' : 'bad');
      chOf(win).rig.pose('cheer', 6); chOf(other(win)).rig.pose('sad', 5);
      for (const id in CH) if (CH[id].seated) { const r = Math.random(); CH[id].rig.pose(r < 0.45 ? 'sitCheer' : r < 0.85 ? 'sitClap' : 'sit', 5); }
        else if (CH[id].afoot) { const r = Math.random(); CH[id].rig.pose(r < 0.4 ? 'cheer' : r < 0.85 ? 'clap' : 'idle', 5); }   // (fin de la melé: el banco, brazos arriba o aplaudiendo)
      Audio.applause(goodFor(win) ? 1 : 0.4);
      if (portrait()) benchCut(Math.random() < 0.5 ? 2 : +(Math.random() < 0.5), 1300, 200);   // (en vertical no se les veía: un momento en primer plano y vuelta a la medición)
    }
    later(1600, () => {
      for (const id in CH) if (CH[id].seated) CH[id].rig.pose('sit', 3);
      if (G.score.p >= G.target || G.score.c >= G.target) return screenEnd();
      const btn = document.createElement('button');
      btn.className = 'btn btn-primary p3d-next'; btn.dataset.act = 'next'; btn.textContent = T.next;
      ui.appendChild(btn); btn.focus();
      // (en red, la siguiente melé empieza cuando los dos han pulsado: ready)
      btn.addEventListener('click', () => { if (G.mode === 'online') { readyFor('next' + G.mene); return; } btn.remove(); startMene(); });
      if (G.mode === 'online') paintReady('next' + G.mene);
    });
  });
}
const dist = (b) => Math.hypot(b.pos.x - G.jack.pos.x, b.pos.z - G.jack.pos.z) - b.r - G.jack.r;

const REC_KEY = 'wp3d_record';
function loadRec() { try { return Object.assign({ played: 0, won: 0, streak: 0, bestStreak: 0, carreaux: 0, bestCm: null }, JSON.parse(localStorage.getItem(REC_KEY) || '{}')); } catch (e) { return { played: 0, won: 0, streak: 0, bestStreak: 0, carreaux: 0, bestCm: null }; } }
function saveRec(r) { try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch (e) {} }
function screenEnd() {
  G.phase = 'end'; if (G.mode !== 'online') keepAwake(false);   // (en red sigue encendida: un móvil dormido corta la conexión)
  $('#p3dToast').classList.remove('show');   // (el aviso de la última melé no tapa el final)
  document.body.classList.remove('p3d-playing');
  const pw = G.score.p >= G.target, wt = pw ? 'p' : 'c', w = chOf(wt), l = chOf(other(wt));
  placeChar(w, -0.4, 5.0, 0.3, 'cheer'); placeChar(l, 0.6, 4.7, -0.5, 'sad');
  camTo(V3(0.2, 1.3, 7.6), V3(0, 1.0, 5.0), 1.6, 36);
  const cm = (v) => (v === null ? '—' : Math.max(0, Math.round(v * 100)) + ' ' + T.cm);
  const final = `<p class="p3d-final"><span>${P().def.name}</span><b>${G.score.p}</b><i>–</i><b>${G.score.c}</b><span>${C().def.name}</span></p>`;
  let body;
  if (G.mode === 'cpu') {
    const rec = loadRec(); let isRecord = false;
    rec.played++; if (pw) { rec.won++; rec.streak++; if (rec.streak > rec.bestStreak) { rec.bestStreak = rec.streak; isRecord = rec.streak > 1; } } else rec.streak = 0;
    // (la racha de cada dificultad, para su clasificación)
    const sb = rec.streakBy = rec.streakBy || {}; sb[G.diff] = pw ? (sb[G.diff] || 0) + 1 : 0;
    const st = G.stats.p;
    rec.carreaux += st.carreaux;
    if (st.best !== null) { const c = Math.max(0, Math.round(st.best * 100)); if (rec.bestCm === null || c < rec.bestCm) { isRecord = isRecord || rec.bestCm !== null; rec.bestCm = c; } }
    saveRec(rec);
    if (pw) Audio.applause(1.6); else Audio.ooh();
    body = `${isRecord ? `<p class="p3d-newrec">${T.newRecord}</p>` : ''}${final}
        <div class="p3d-end-stats">
          <div><b>${st.menes}</b><span>${T.statMenes}</span></div>
          <div><b>${st.carreaux}</b><span>${T.statCarreaux}</span></div>
          <div><b>${cm(st.best)}</b><span>${T.statBest}</span></div>
        </div>
        <p class="p3d-rec">${T.record(rec.won, rec.played, rec.bestCm)}${rec.streak > 1 ? ' · ' + T.streak(rec.streak) : ''}</p>
        <div class="p3d-end-rank" id="endRank" aria-live="polite"></div>
        <div class="p3d-actions">
          <button class="btn btn-primary" data-act="rematch">${T.rematch}</button>
          <button class="btn btn-ghost" data-act="select">${T.change}</button>
          <button class="btn btn-ghost p3d-share" type="button" data-act="share">${SHARE_ICO}${L.share}</button>
          <a class="p3d-link" href="index.html">${T.toBar}</a>
        </div>`;
    endCpu = { pw, st, streak: sb[G.diff] };
  } else {
    // dos jugadores: las cuentas de los dos, una al lado de la otra, y el marcador de la noche (las partidas seguidas)
    G.series[wt]++;
    if (G.mode === 'local' || wt === G.me) Audio.applause(1.6); else Audio.ooh();
    const row = (k, lbl, f) => `<tr><td>${f(G.stats.p[k])}</td><th scope="row">${lbl}</th><td>${f(G.stats.c[k])}</td></tr>`;
    const n = (v) => v;
    body = `${final}
        <table class="p3d-end-two"><thead><tr><th scope="col">${P().def.name}</th><td></td><th scope="col">${C().def.name}</th></tr></thead><tbody>
          ${row('menes', T.statMenes, n)}${row('carreaux', T.statCarreaux, n)}${row('best', T.statBest, cm)}</tbody></table>
        ${G.series.p + G.series.c > 1 ? `<p class="p3d-rec">${T.series(P().def.name, G.series.p, G.series.c, C().def.name)}</p>` : ''}
        ${G.mode === 'online' ? '<div class="lg-result" id="ligaBox" aria-live="polite"></div>' : ''}
        <div class="p3d-actions">
          <button class="btn btn-primary" data-act="rematch">${T.rematch}</button>
          <button class="btn btn-ghost" data-act="select">${T.changeBoth}</button>
          <button class="btn btn-ghost p3d-share" type="button" data-act="share">${SHARE_ICO}${L.share}</button>
          <button class="p3d-link" type="button" data-act="quit">${G.mode === 'online' ? T.leaveOnline : T.toTitle}</button>
        </div>
        ${G.mode === 'online' ? '<p class="p3d-ready-note" id="readyNote" aria-live="polite"></p>' : ''}`;
  }
  show(`<section class="p3d-screen p3d-end">
      <div class="p3d-panel p3d-end-box${G.mode === 'cpu' ? '' : ' is-two'}">
        <img src="${PORTRAIT[w.def.id]}" alt="" width="120" height="120">
        <h2>${T.wins(w.def.name)}</h2>
        ${body}
      </div>
    </section>`, 'is-end');
  clearBalls();
  if (G.mode === 'online') paintReady(rematchKey());
  endRanking(wt);
}
const rematchKey = () => 'rematch' + (G.series.p + G.series.c);
const SHARE_ICO = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.8 7.4-4.4M8.3 13.2l7.4 4.4"/></svg>';
const escH = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let endCpu = null;
// Después de pintar el final: la clasificación (contra la máquina), la liga (en red) y los logros
function endRanking(wt) {
  const run = G.run;
  if (G.mode === 'cpu' && endCpu && !G.noRank) {
    const { pw, st, streak } = endCpu; endCpu = null;
    const best = st.best === null ? null : Math.max(0, st.best * 100);
    Liga.logrosTras({ gano: pw, rivalPts: G.score.c, maxDeficit: G.maxDef ? G.maxDef.p : 0, char: G.pid, dif: G.diff, carreaux: st.carreaux, mejorCm: best, racha: streak });
    const box = $('#endRank');
    if (!Liga.apodo()) { if (box) box.innerHTML = `<button class="p3d-link" type="button" data-act="profile">${L.noName}</button>`; return; }
    Liga.enviarCpu({ dif: G.diff, gano: pw, yo: G.score.p, maquina: G.score.c, mejorCm: best, carreaux: st.carreaux, racha: streak }).then((r) => {
      const el = $('#endRank'); if (!el || G.run !== run || !r) return;
      if (r.queued) { el.innerHTML = `<p>${L.queued}</p>`; return; }
      const lines = [];
      if (r.racha && r.racha.pos) lines.push(L.posLine(L.posRacha(L.diff[G.diff]), r.racha.pos, r.racha.total));
      if (r.cerca && r.cerca.pos) lines.push(L.posLine(L.posCerca, r.cerca.pos, r.cerca.total));
      el.innerHTML = lines.map((t) => `<button type="button" data-act="ranking-${t === lines[0] && r.racha && r.racha.pos ? 'racha' : 'cerca'}">${escH(t)}</button>`).join('');
    });
  } else if (G.mode === 'online') {
    const won = wt === G.me, mine = G.stats[G.me];
    if (!G.ligaState) Liga.logrosTras({ gano: won, rivalPts: G.score[other(G.me)], maxDeficit: G.maxDef ? G.maxDef[G.me] : 0, char: G.me === 'p' ? G.pid : G.cid, carreaux: mine.carreaux, mejorCm: mine.best === null ? null : Math.max(0, mine.best * 100) });
    ligaEnd(won);
  }
}
// El resultado, a la liga (los dos móviles lo mandan; cuenta cuando coinciden) y lo que pasa, en la pantalla final
function ligaEnd(won) {
  const rivalName = (ON.ligaRival && ON.ligaRival.apodo) || nameOf(other(G.me));
  const paint = () => { const [e, r] = G.ligaState; Liga.pintarLiga($('#ligaBox'), e, r, rivalName, () => { Audio.applause(1.4); buzz([30, 40, 60]); }); };
  if (G.ligaState) { paint(); return; }   // (la pantalla final otra vez, tras volver de un corte: lo que ya se sabía)
  const match = G.ligaMatch;
  if (!match) return;
  if (!Liga.apodo()) { G.ligaState = ['sinapodo']; paint(); return; }
  if (!ON.ligaRival || !ON.ligaRival.id) {
    G.ligaState = ['sinapodo']; const box = $('#ligaBox');
    if (box) { box.className = 'lg-result is-off'; box.innerHTML = `<p class="lg-result-h">${L.ligaTitle}</p><p class="lg-result-msg">${escH(L.ligaRivalNoName(rivalName))}</p>`; }
    return;
  }
  const mine = G.stats[G.me];
  Liga.ligaReportar({ partida: match, rival: ON.ligaRival.id, yo: G.score[G.me], el: G.score[other(G.me)], objetivo: G.target,
    stats: { carreaux: mine.carreaux, mejorCm: mine.best === null ? null : Math.max(0, mine.best * 100) } }, (estado, r) => {
    if (G.ligaMatch !== match) return;
    G.ligaState = [estado, r];
    if (G.phase === 'end') paint();
    if (estado === 'confirmada') {
      Liga.logrosTras({ liga: true, gano: won, elo: r.elo });
      ON.ligaMe = { ...(ON.ligaMe || {}), elo: r.elo, division: r.division };
      if (ON.ligaRival) { ON.ligaRival.elo = r.rival.elo; ON.ligaRival.division = Liga.divOf(r.rival.elo).k; }
    }
  });
}
// compartir el resultado: una imagen con el marcador (o la marca del reto)
function shareEnd() {
  if (G.mode === 'reto') {
    const r = RETO.last || {};
    const mark = retoMarca(r.v), med = Retos.medalla(RETO.tipo, r.v ?? null);
    Liga.compartir({ kicker: Retos.nombre(RETO.tipo) + ' · ' + retoFecha(RETO.dia), big: mark, sub: r.pos ? L.posLine(L.retoTitle, r.pos, r.total) : P().def.name,
      lines: [med ? Retos.R.med[med - 1] : '', Retos.diario(Liga.hoy()).racha > 1 ? Retos.R.racha(Retos.diario(Liga.hoy()).racha) : ''].filter(Boolean), text: L.shareReto + ' (' + Retos.nombre(RETO.tipo) + '): ' + mark + '.', tone: 'gold' }, toast);
    return;
  }
  const meT = G.mode === 'online' ? G.me : 'p', won = G.score[meT] >= G.target;
  const lines = [nameOf(meT) + ' vs ' + nameOf(other(meT))];
  const st = G.ligaState;
  if (st && st[0] === 'confirmada') lines.push((st[1].delta >= 0 ? '+' : '') + st[1].delta + ' ' + L.pts + ' · ' + L.division(Liga.divName(st[1].division)));
  const big = G.score[meT] + '–' + G.score[other(meT)];
  Liga.compartir({ kicker: G.mode === 'online' ? L.shareLiga : "Woodpetanker's", big, sub: G.mode === 'local' ? T.wins(nameOf(won ? meT : other(meT))) : won ? L.shareWin : L.shareLose,
    lines, text: big + '.', tone: won || G.mode === 'local' ? 'gold' : 'red' }, toast);
}


/* ============================================================
   RETO DEL DÍA
   Cada día uno (retos.js): la misma pista y las mismas reglas para todos, sacadas de la fecha. Tres intentos oficiales al
   día (cuenta el mejor, en el servidor); después, a practicar. Un intento oficial cuenta desde la primera bola, aunque se
   deje a medias. Con ?reto=bolos (o diana, limpia, escalera, carreau, sinfallo, arrimar) se abre ese, solo de práctica.
============================================================ */
const RETO = { official: false, started: false, throws: [], dia: '', tipo: 'arrimar', sc: null, n: 0, pts: [], total: 0, pleno: false, aros: [], last: null };
RETO.fijo = ((t) => (Retos.TIPOS.includes(t) ? t : null))(new URLSearchParams(location.search).get('reto'));
function retoScene(dia) {
  RETO.tipo = RETO.fijo || Retos.tipoDe(dia);
  const semilla = Liga.semillaReto(dia), sc = Retos.escena(RETO.tipo, semilla), ids = CHARS.map((c) => c.id);
  let rival = ids[((sc.azar ?? seeded(semilla ^ 0x5bd1)()) * ids.length) | 0];
  if (rival === G.pid) rival = ids[(ids.indexOf(rival) + 1) % ids.length];
  sc.rival = rival; RETO.sc = sc;
  return sc;
}
function quitaAros() { for (const m of RETO.aros) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } RETO.aros.length = 0; }
// las dianas, pintadas en la grava: un disco casi transparente y su borde (rojo y crema, alternos)
function ponAros(lista) {
  quitaAros();
  lista.forEach((a, i) => {
    const col = i % 2 ? '#fff3dc' : '#e0352f';
    for (const [geo, op, y] of [[new THREE.CircleGeometry(a.r, 56), 0.2, 0.0035], [new THREE.RingGeometry(a.r - 0.028, a.r, 64), 0.92, 0.0065]]) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.rotation.x = -Math.PI / 2; m.position.set(a.x, y + i * 0.0005, a.z); m.receiveShadow = true; m.renderOrder = 2 + i; scene.add(m); RETO.aros.push(m);
    }
  });
}
function retoBola(team, x, z) { const b = makeBall(team); b.pos.set(x, b.r, z); b.state = 'rest'; b.landed = b.hopped = true; b.x0 = x; b.z0 = z; G.balls.push(b); return b; }
function placeReto(sc) {
  clearBalls();
  // (sin boliche, G.jack es solo el punto al que se apunta: no se ve ni choca, y las distancias salen de centro a centro)
  if (sc.blanco) { const pos = V3(sc.jack.x, 0.01, sc.jack.z); G.jack = { pos, r: -R_B, mesh: { position: pos }, isJack: true, state: 'rest' }; }
  else G.jack = retoBola('j', sc.jack.x, sc.jack.z);
  for (const o of sc.obs) retoBola('c', o.x, o.z);
  ponAros(sc.aros);
}
const retoEstadoPista = () => {
  const f = (b) => ({ x: b.pos.x, z: b.pos.z, x0: b.x0, z0: b.z0, viva: alive(b) });
  return { mias: G.balls.filter((b) => b.team === 'p').map(f), suyas: G.balls.filter((b) => b.team === 'c').map(f), jack: G.jack.pos, tiradas: RETO.pts };
};
// los puntos de la tirada que se acaba de parar, con su rótulo y su celebración
function retoPunto(f) {
  const sc = RETO.sc, i = RETO.n++, antes = RETO.total, X = Retos.R, b = f && f.ball;
  let big = '', kind = 'info', nota = 0;                              // nota: 0 mal, 1 regular, 2 bien, 3 para celebrarlo
  if (RETO.tipo === 'escalera' || RETO.tipo === 'carreau' || RETO.tipo === 'sinfallo') {
    const h = G.hitInfo && G.hitInfo.other.team === 'c' ? (G.hitInfo.flying ? 'directo' : 'rodando') : null;
    RETO.pts.push(b ? Retos.puntosTirada(sc, i, { x: b.pos.x, z: b.pos.z, viva: alive(b) }, h) : 0);
  } else if (RETO.tipo === 'bolos' && !RETO.pleno && G.balls.every((q) => q.team !== 'c' || !alive(q) || Math.hypot(q.pos.x - q.x0, q.pos.z - q.z0) > Retos.BOLO)) {
    RETO.pleno = true; RETO.pts.push([100, 50, 0][i] || 0); big = X.pleno; nota = 3;
  }
  const st = retoEstadoPista(), total = RETO.total = Retos.puntos(sc, st), gana = total - antes;
  if (RETO.tipo === 'sinfallo') {
    if (!gana) { big = X.fuera; kind = 'bad'; G.left.p = 0; } else { big = i === 9 ? X.perfecto : X.dentro; nota = i === 9 || i >= 4 ? 3 : 2; }
  } else if (RETO.tipo === 'carreau') { nota = gana >= 110 ? 3 : gana >= 50 ? 2 : gana ? 1 : 0; big = gana >= 110 ? T.carreau : gana ? T.hit : X.nada; }
  else if (RETO.tipo === 'bolos') { if (!big) { const n = st.suyas.filter((q) => !q.viva || Math.hypot(q.x - q.x0, q.z - q.z0) > Retos.BOLO).length; nota = gana >= 200 ? 3 : gana >= 100 ? 2 : gana ? 1 : 0; big = gana ? X.bolosN(n) : X.nada; } }
  else if (RETO.tipo === 'limpia') { const n = st.suyas.filter((q) => !q.viva || Math.hypot(q.x - st.jack.x, q.z - st.jack.z) > Retos.FUERA).length; nota = gana >= 100 ? (n === 3 ? 3 : 2) : gana > 0 ? 1 : 0; big = gana >= 100 && n ? X.limpias(n) : gana > 0 ? X.plenoN(gana) : X.nada; }
  else { nota = gana >= 88 ? 3 : gana >= 60 ? 2 : gana > 0 ? 1 : 0; big = gana > 0 ? X.plenoN(gana) : X.nada; }
  toast(big, big === X.plenoN(gana) || gana <= 0 ? '' : X.plenoN(gana), kind === 'bad' || !nota ? 'bad' : nota > 1 ? 'gold' : 'info');
  updatePoint(); updatePips();
  benchReact(['bad', null, 'good', 'great'][nota], true);
  const me = P().rig;
  if (nota === 3) { me.pose('cheer', 6); Audio.applause(1.1); buzz([30, 40, 60]); confeti(70); }
  else if (nota === 2) { me.pose('fist', 7); Audio.applause(0.5); }
  else if (!nota) { me.pose(RETO.tipo === 'sinfallo' ? 'sad' : 'think', 4); if (RETO.tipo === 'sinfallo') Audio.ooh(); }
}
// antes de la bola siguiente: la diana que toca, o la bola del rival otra vez en su sitio
function retoSiguiente() {
  const sc = RETO.sc, i = RETO.n;
  const quita = (t) => { for (const b of G.balls.filter((q) => q.team === t)) { removeBall(b); G.balls.splice(G.balls.indexOf(b), 1); } };
  if (RETO.tipo === 'carreau') { quita('p'); quita('c'); retoBola('c', sc.jack.x, sc.jack.z); }
  if (RETO.tipo === 'sinfallo') quita('p');
  if (sc.metas) {
    const m = sc.metas[Math.min(i, sc.metas.length - 1)];
    G.jack.pos.set(m.x, 0.01, m.z);
    if (RETO.tipo === 'sinfallo') { ponAros([m]); const el = $('#meneN'); if (el) el.textContent = Retos.R.nivel(i + 1); }
  }
}
// confeti: papelitos por delante de todo durante un par de segundos
function confeti(n = 90) {
  if (reduceMotion || NORENDER) return;
  const c = document.createElement('canvas'), W = c.width = innerWidth, H = c.height = innerHeight, g = c.getContext('2d');
  c.className = 'p3d-confeti'; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c);
  const cols = ['#fcbf49', '#c8201f', '#fef5e7', '#2e55a5', '#6d1a2d'];
  const ps = Array.from({ length: n }, (_, i) => { const s = i % 2 ? 1 : -1; return { x: W / 2 - s * W * 0.52, y: H * 0.62, vx: s * W * (0.35 + Math.random() * 0.75), vy: -H * (0.6 + Math.random() * 0.75), a: Math.random() * 6, w: 5 + Math.random() * 6, k: cols[i % cols.length], v: 4 + Math.random() * 9 }; });
  let t0 = 0, last0 = 0;
  const paso = (t) => {
    if (!t0) t0 = last0 = t;
    const dt = Math.min(0.05, (t - last0) / 1000), e = (t - t0) / 2400; last0 = t;
    if (e >= 1) { c.remove(); return; }
    g.clearRect(0, 0, W, H); g.globalAlpha = Math.min(1, (1 - e) * 3);
    for (const p of ps) { p.vy += H * 1.5 * dt; p.vx *= 1 - 1.4 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.v * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(1, Math.cos(p.a * 1.7)); g.fillStyle = p.k; g.fillRect(-p.w / 2, -p.w / 3, p.w, p.w * 0.66); g.restore(); }
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}
const retoFecha = (dia) => { try { return new Date(dia + 'T12:00:00').toLocaleDateString(LANG === 'ca' ? 'ca-ES' : 'es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return dia; } };
const retoMarca = (v) => (v === null || v === undefined ? L.retoNoMark : Retos.esPuntos(RETO.tipo) ? Retos.R.pts(v) : Liga.fmtCm(v));
const medallaIco = (n, s = 26) => `<svg class="p3d-med m${n}" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="M7 2h4l1 5-3 2zM17 2h-4l-1 5 3 2z" fill="#c8201f"/><circle cx="12" cy="15" r="7" class="d"/><circle cx="12" cy="15" r="4.6" fill="none" stroke="rgba(20,12,8,.45)" stroke-width="1.2"/></svg>`;
// lo de mañana: qué reto será y cuánto falta (el rótulo se pone al día solo: retoReloj)
const retoEn = () => { const f = Retos.faltan(); return Retos.R.en(f.h, f.m); };
function retoManana() {
  const t = Retos.tipoDe(Retos.masDias(Liga.hoy(), 1));
  return `<div class="p3d-manana"><p><span>${Retos.R.manana}</span><em data-reloj>${retoEn()}</em></p><b>${Retos.nombre(t)}</b><small>${Retos.resumen(t)}</small></div>`;
}
setInterval(() => { document.querySelectorAll('[data-reloj]').forEach((e) => { e.textContent = retoEn(); }); }, 20000);
// la presentación del reto: la pista ya puesta, las reglas, las medallas, los intentos, la mejor marca de hoy y lo de mañana
async function retoIntro() {
  G.mode = 'reto'; G.me = 'p'; G.phase = 'retoIntro'; G.run++;
  document.body.classList.remove('p3d-playing');
  if (await Liga.retoPendiente()) toast(L.retoNoMark, L.retoAbandon, 'info');
  RETO.dia = Liga.hoy(); RETO.total = 0;
  const sc = retoScene(RETO.dia); G.cid = sc.rival;
  for (const id in CH) CH[id].root.visible = false;
  hud(); placeReto(sc); updatePoint();
  G.left = { p: sc.bolas, c: 0 }; standBy('p'); setupSpectators();
  // (en vertical, el panel tapa la mitad de abajo: la pista del reto, arriba)
  const far = RETO.tipo === 'escalera' ? 2 : RETO.tipo === 'diana' ? 0.7 : 0;
  if (innerWidth / innerHeight < 0.85) camTo(V3(sc.jack.x + 0.5, 2.3 + far * 0.6, sc.jack.z + 2.9 + far * 0.5), V3(sc.jack.x, 0, sc.jack.z + 1.25 - far * 0.5), 1.6, 50);
  else camTo(V3(sc.jack.x - 0.2, 1.7 + far * 0.5, sc.jack.z + 2.7 + far * 0.6), V3(sc.jack.x - 0.75 - far * 0.3, 0, sc.jack.z - 0.1 - far * 0.5), 1.6, 42);   // (el panel, a la izquierda)
  const M = Retos.MEDALLAS[RETO.tipo], paint = (st) => {
    const left = RETO.fijo ? 0 : Math.max(0, 3 - st.intentos), dd = Retos.diario(RETO.dia);
    show(`<section class="p3d-screen p3d-reto">
        <div class="p3d-panel p3d-reto-box">
          <p class="p3d-kicker">${L.retoTitle} · ${escH(retoFecha(RETO.dia))}</p>
          <h2>${Retos.nombre(RETO.tipo)}</h2>
          <p class="p3d-reto-rules">${Retos.reglas(RETO.tipo, C().def.name)}</p>
          <ul class="p3d-reto-meds">${M.map((v, i) => `<li>${medallaIco(i + 1)}<b>${Retos.esPuntos(RETO.tipo) ? v : Liga.fmtCm(v)}</b><span>${Retos.R.med[i]}</span></li>`).join('')}</ul>
          <p class="p3d-reto-tries">${RETO.fijo ? L.retoPracticeTag : L.retoTries(left)}${dd.racha > 1 ? ` <strong>${Retos.R.racha(dd.racha)}</strong>` : ''}</p>
          ${!RETO.fijo && st.mejor !== null ? `<p class="p3d-reto-best">${L.retoBest(st.mejor, st.pos, st.total)}</p>` : ''}
          <div class="p3d-actions">
            <button class="btn btn-primary p3d-big" data-act="retoGo">${left ? L.retoGo : L.retoPractice}</button>
            <button class="btn btn-ghost" data-act="ranking-reto">${L.retoTable}</button>
            <button class="p3d-link" type="button" data-act="select">${T.change}</button>
          </div>
          ${retoManana()}
        </div>
      </section>`, 'is-reto');
  };
  paint(Liga.retoLocal());
  const run = G.run;
  Liga.retoEstado().then((st) => { if (G.run === run && G.phase === 'retoIntro') paint(st); });
}
function startReto() {
  Audio.ensure(); keepAwake(true); G.run++;
  document.body.classList.add('p3d-playing');
  RETO.official = !RETO.fijo && Liga.retoRestantes() > 0; RETO.started = false; RETO.throws = []; RETO.dia = Liga.hoy(); RETO.last = null;
  RETO.n = 0; RETO.pts = []; RETO.total = 0; RETO.pleno = false;
  const sc = retoScene(RETO.dia); G.cid = sc.rival;
  G.score = { p: 0, c: 0 }; G.mene = 1; G.stats = newStats(); G.throwN = 0; G.firstTurnHint = true; G.target = 13;
  G.typeOf = { p: sc.tiro || 'point', c: 'point' }; G.aim.type = G.typeOf.p; G.starter = 'p'; G.thrower = null; G.current = null;
  for (const id in CH) CH[id].root.visible = false;
  hud(); setupSpectators(); placeReto(sc);
  G.left = { p: sc.bolas, c: 0 }; updatePips(); retoSiguiente();
  beginTurn('p');
}
// fin del intento: la marca (los puntos o, al arrimar, la mejor bola), al servidor si es oficial, y el panel
async function retoEnd(jackOut) {
  if (G.mode !== 'reto' || G.phase === 'end') return;
  const run = G.run, ptos = Retos.esPuntos(RETO.tipo);
  G.phase = 'end'; G.current = null; keepAwake(false); showAim(false);
  document.body.classList.remove('p3d-playing'); $('#p3dToast').classList.remove('show');
  const t = $('#turn'); if (t) t.className = 'p3d-turn';
  const bp = jackOut || ptos ? null : bestOf('p'), cm = bp ? Math.max(0, Math.round(bp.d * 1000) / 10) : null;
  const v = jackOut ? null : ptos ? RETO.total : cm, med = Retos.medalla(RETO.tipo, v);
  // la medición: línea del boliche a la mejor bola, y la cámara encima
  if (bp && G.jack) {
    const j = G.jack.pos;
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(j.x, 0.03, j.z), V3(bp.ball.pos.x, 0.03, bp.ball.pos.z)]), new THREE.LineBasicMaterial({ color: TEAMCOL.p, depthTest: false, transparent: true }));
    l.renderOrder = 11; scene.add(l); measureLines.push(l);
    camTo(V3(j.x + 0.1, 0.9, j.z + 0.8), V3(j.x, 0, j.z - 0.05), 2.2, 42);
  } else if (G.jack) camTo(V3(G.jack.pos.x + 0.5, 2.1, G.jack.pos.z + 2.4), V3(G.jack.pos.x, 0, G.jack.pos.z), 2.2, 46);
  if (v !== null && (ptos ? v > 0 : true)) { P().rig.pose(med >= 2 || (cm !== null && cm < 10) ? 'cheer' : 'fist', 6); Audio.applause(med === 3 ? 1.6 : med ? 1 : 0.6); } else { P().rig.pose('sad', 5); Audio.ooh(); }
  if (med) confeti(40 + med * 45);
  const official = RETO.official, idx = Liga.retoLocal().intentos + 1;
  const M = Retos.MEDALLAS[RETO.tipo], dif = med < 3 ? Math.abs(M[med] - (v ?? 0)) : 0;
  let dd = null;
  const panel = (res) => `<section class="p3d-screen p3d-end p3d-reto-end">
      <div class="p3d-panel p3d-end-box">
        <img src="${PORTRAIT[G.pid]}" alt="" width="120" height="120">
        <p class="p3d-kicker">${official ? L.retoOfficial(Math.min(3, idx)) : L.retoPracticeTag}</p>
        <h2>${Retos.nombre(RETO.tipo)}</h2>
        <p class="p3d-reto-mark"><span>${L.retoResult}</span><b>${retoMarca(v)}</b></p>
        ${med ? `<p class="p3d-reto-med">${medallaIco(med, 44)}<b>${Retos.R.med[med - 1]}</b></p>` : ''}
        ${v !== null && med < 3 ? `<p class="p3d-reto-falta">${Retos.R.falta(med, ptos ? Retos.R.pts(dif) : Liga.fmtCm(dif))}</p>` : ''}
        <div class="p3d-end-rank" aria-live="polite">${res ? (res.queued ? `<p>${L.queued}</p>` : res.mejor !== null && res.mejor !== undefined ? `<button type="button" data-act="ranking-reto">${escH(L.retoBest(res.mejor, res.pos, res.total))}</button>` : '') : official ? `<p>${L.ligaSending.replace(/liga|lliga/, L.retoTitle.toLowerCase())}</p>` : ''}</div>
        ${official && !Liga.apodo() ? `<button class="p3d-link" type="button" data-act="profile">${L.noName}</button>` : ''}
        <p class="p3d-reto-tries">${RETO.fijo ? '' : L.retoTries(Liga.retoRestantes())}</p>
        <div class="p3d-actions">
          <button class="btn btn-primary" data-act="retoAgain">${!RETO.fijo && Liga.retoRestantes() ? L.retoAgain : L.retoPracticeAgain}</button>
          <button class="btn btn-ghost p3d-share" type="button" data-act="share">${SHARE_ICO}${L.share}</button>
          <button class="p3d-link" type="button" data-act="title">${T.toTitle}</button>
        </div>
        ${dd ? `<p class="p3d-racha"><b>${Retos.R.racha(dd.racha)}</b> ${Retos.R.vuelve(dd.racha)}</p>` : ''}
        ${retoManana()}
      </div>
    </section>`;
  RETO.last = { cm, v, pos: null, total: null };
  if (official) dd = Retos.apunta(RETO.dia, med);
  show(panel(null), 'is-end');
  if (!official) { if (!ptos) Liga.logrosTras({ mejorCm: cm }); return; }
  const res = await Liga.retoTermina(Retos.aServidor(RETO.tipo, v), ptos ? [] : RETO.throws.map((d) => (d === null ? null : Math.max(0, d * 100))));
  Object.assign(RETO.last, { pos: res.pos || null, total: res.total || null });
  Liga.logrosTras({ reto: true, retoPos: res.pos, mejorCm: cm });
  if (G.run === run && G.phase === 'end' && G.mode === 'reto') show(panel(res), 'is-end');
}

/* ---------- clics de la interfaz ---------- */
// volver a elegir jugador: con dos en el mismo móvil, desde el jugador 1; en red, los dos móviles a la vez
function backToSelect(tell = true) {
  if (G.mode === 'local') G.selFor = 'p';
  if (G.mode === 'online') {
    ON.ok = false; ON.ready = {};
    if (tell) netSend({ t: 'toselect' });
  }
  G.run++; clearBalls(); showAim(false);
  document.body.classList.remove('p3d-playing');
  screenSelect();
}
ui.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-act]'); if (!t) return;
  Audio.ensure();
  const act = t.dataset.act;
  if (t.classList.contains('p3d-card')) { Audio.ui(); return selectChar(t.dataset.id); }
  if (t.parentElement && t.parentElement.classList.contains('p3d-seg') && t.parentElement.dataset.key) {
    if (t.disabled) return;
    const key = t.parentElement.dataset.key; G[key] = key === 'target' ? Number(t.dataset.v) : t.dataset.v;
    t.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); Audio.ui();
    if (G.mode === 'online' && key === 'target') netSend({ t: 'opts', target: G.target });
    return;
  }
  if (t.dataset.type) return setType(t.dataset.type);
  if (act === 'play') { Audio.ui(); G.mode = 'cpu'; G.me = 'p'; screenSelect(); }
  else if (act === 'reto') { Audio.ui(); G.mode = 'reto'; G.me = 'p'; screenSelect(); }
  else if (act === 'retoGo') { Audio.ui(); startReto(); }
  else if (act === 'retoAgain') { Audio.ui(); retoIntro(); }
  else if (act === 'ranking') { Audio.ui(); Liga.abrirClasificacion(); }
  else if (act && act.startsWith('ranking-')) {   // (desde el final: la tabla en la que acabas de entrar)
    const tab = act.slice(8);
    Audio.ui(); Liga.abrirClasificacion(tab, null, tab === 'racha' ? { racha: G.diff, rachaP: 'siempre' } : tab === 'cerca' ? { cercaP: 'mes' } : tab === 'reto' ? { retoD: 'hoy' } : null);
  }
  else if (act === 'profile') { Audio.ui(); Liga.abrirPerfil(); }
  else if (act === 'share') shareEnd();
  else if (act === 'two') { Audio.ui(); screenTwo(); }
  else if (act === 'install') install.ask();
  else if (act === 'how') { Audio.ui(); screenHow(); }
  else if (act === 'title') screenTitle();
  else if (act === 'pick') { Audio.ui(); pickChar(); }
  else if (act === 'go') { Audio.ui(); startMatch(); }
  else if (act === 'throw') playerThrow();
  else if (act === 'view') setView(1 - G.view);
  else if (act === 'rematch') { if (G.mode === 'online') readyFor(rematchKey()); else startMatch(); }
  else if (act === 'select') backToSelect(G.phase === 'end');
  else if (act === 'quit') { if (G.mode === 'online') leaveOnline(); else screenTitle(); }
});
$('#p3dSound').addEventListener('click', () => { Audio.ensure(); Audio.setMuted(!Audio.muted); syncSound(); });
function syncSound() { const b = $('#p3dSound'); b.setAttribute('aria-pressed', String(!Audio.muted)); b.classList.toggle('off', Audio.muted); }
syncSound();
// pantalla completa (Android y escritorio; el Safari del iPhone no la permite: allí el botón no aparece)
const fsBtn = $('#p3dFull'), fsEl = document.documentElement;
const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
if (fsBtn && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
  fsBtn.hidden = false;
  fsBtn.addEventListener('click', () => {
    try {
      if (fsOn()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { const r = (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); }
    } catch (e) {}
  });
  const sync = () => { fsBtn.setAttribute('aria-pressed', String(fsOn())); fsBtn.classList.toggle('is-fs', fsOn()); setTimeout(resize, 120); };
  document.addEventListener('fullscreenchange', sync); document.addEventListener('webkitfullscreenchange', sync);
}

/* ============================================================
   BUCLE PRINCIPAL
============================================================ */
let last = performance.now(), slowT = 0, timeScale = 1, clock = 0;
const _v = V3(), _axis = V3(), DEAD_COL = new THREE.Color('#4a4a4a');
// Calidad adaptativa: si el móvil no llega a ~40 fps, baja la resolución interna por pasos (nunca por debajo de 0,75).
const perf = { n: 0, sum: 0, cool: 3 };
function adaptQuality(ms) {
  if (document.hidden || ms > 250) return;          // pestañas en segundo plano o pausas: no cuentan
  perf.sum += ms; perf.n++;
  if (perf.n < 90) return;
  const avg = perf.sum / perf.n; perf.n = 0; perf.sum = 0;
  if (perf.cool > 0) { perf.cool--; return; }       // los primeros segundos (compilación de shaders) no cuentan
  if (avg <= 25) return;
  const sh = world.sun.shadow;
  if (dprCap <= 1.25 && !perf.cut && sh.mapSize.y > 1024) {         // con poca resolución y aún lento: las sombras, a la mitad (una vez)
    perf.cut = true; sh.mapSize.multiplyScalar(0.5); if (sh.map) { sh.map.dispose(); sh.map = null; } perf.cool = 1;
  } else if (dprCap > 0.75) {                                       // (muy lento: baja el doble de una vez)
    dprCap = Math.max(0.75, +(dprCap - (avg > 40 ? 0.5 : 0.25)).toFixed(2));
    renderer.setPixelRatio(dprCap); resize(); perf.cool = 1;
  }
}
// (solo para las pruebas automáticas: ?norender=1 no dibuja, para que dos navegadores con 3D por software quepan en
// un ordenador; ?rapido=N pasa el tiempo N veces más deprisa. La física va a pasos fijos: sale igual)
const TEST = new URLSearchParams(location.search);
const NORENDER = TEST.has('norender'), RAPIDO = clamp(+TEST.get('rapido') || 1, 1, 8);
let pausa = null;   // (pruebas: __p3d.pausa(fn) para el juego, dibujado, en el fotograma en que fn() se cumple; __p3d.pausa(null) lo reanuda)
function frame(now) {
  requestAnimationFrame(frame);
  if (pausa) { if (pausa === true) { last = now; return; } if (pausa()) { pausa = true; renderer.render(scene, camera); last = now; return; } }
  const ms = now - last;
  const dt = Math.min(0.05, ms / 1000) * RAPIDO; last = now;
  tick(dt);
  if (!NORENDER) renderer.render(scene, camera);
  adaptQuality(ms);
}
function tick(dt) {
  clock += dt;
  if (slowT > 0) { slowT -= dt; timeScale += (0.25 - timeScale) * Math.min(1, dt * 12); }
  else timeScale += (1 - timeScale) * Math.min(1, dt * 4);
  const sdt = dt * timeScale;

  for (const id in CH) if (CH[id].root.visible) CH[id].rig.update(sdt);
  if (ANIM && ANIM.activo) ANIM.update(dt);
  feetBlobs();
  if (G.hand) { G.hand.ch.root.updateMatrixWorld(true); G.hand.ch.j.gripR.getWorldPosition(_v); G.hand.ball.pos.copy(_v); }

  if (G.phase === 'sim') {
    simulate(sdt);
    const f = G.flight;
    if (f) {
      const b = f.ball;
      if (b.state === 'flying') {
        f.t += sdt;
        const fp = V3(b.pos.x + 0.9, b.pos.y + 0.75, b.pos.z + 2.3), fl = V3(b.pos.x, b.pos.y * 0.5, b.pos.z - 1.4);
        // (el primer instante, aún a la espalda del que lanza: se le ve acompañar el gesto mientras la bola sale)
        const s = f.cam ? smooth01((f.t - 0.22) / 0.5) : 1;
        if (s < 1) { fp.lerpVectors(f.cam.pos, fp, s); fl.lerpVectors(_v.copy(f.cam.look).lerp(b.pos, 0.6), fl, s); }
        camTo(fp, fl, 4.5, f.cam ? f.cam.fov + (48 - f.cam.fov) * s : 48, 9);
      } else if (b.state === 'rolling') camTo(V3(b.pos.x + 0.7, 0.85, b.pos.z + 1.55), V3(b.pos.x, 0.05, b.pos.z - 0.3), 3, 44);
    }
    if (!isMoving(G.balls)) {
      G.settleT += dt;
      if (G.settleT > 0.7) {
        G.phase = 'settled';
        // (en red, el que se une no decide nada: espera el resultado del anfitrión, que le llega por la red: netPump)
        if (G.mode !== 'online' || G.me === 'p') {
          const f = G.flight, out = afterSettle();
          if (G.mode === 'online') {
            const rows = snapBalls();
            netSend({ t: 'settled', n: G.throwN, balls: rows, out, left: G.left, stats: G.stats,
              ft: f ? f.team : null, fi: f ? G.balls.indexOf(f.ball) : -1, fty: f ? f.type : null });
          }
          if (G.mode === 'reto') { RETO.throws.push(out.includes('null') ? null : (bestOf('p') || { d: null }).d); }
          // (si el banco sale en primer plano, hasta que acabe el plano: BS.hold)
          if (out.includes('null')) later(Math.max(1700, BS.hold + 60), () => (G.mode === 'reto' ? retoEnd(true) : startMene(true)));
          else later(Math.max(G.balls.length > 1 ? 1150 : 650, BS.hold + 60), () => { if (G.phase === 'settled') nextTurn(); });
        }
      }
    } else G.settleT = 0;
  }
  // bolas que el anfitrión ha colocado donde las tiene él (en red): se deslizan hasta ahí en un momento
  for (const b of G.balls) if (b.fix) {
    b.fix.t = Math.min(1, b.fix.t + dt / 0.3);
    const k = b.fix.t * b.fix.t * (3 - 2 * b.fix.t);
    b.pos.x = b.fix.x0 + (b.fix.x - b.fix.x0) * k; b.pos.z = b.fix.z0 + (b.fix.z - b.fix.z0) * k;
    if (b.state !== 'dead') b.pos.y = b.fix.y0 + (b.fix.y - b.fix.y0) * k;
    if (b.fix.t >= 1) endFix(b);
  }
  if (G.mode === 'online') netPump();
  if (ON.net) netStatus();
  // rodadura visible y anillos de equipo
  for (const b of G.balls) {
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if (b.state === 'rolling' && sp > 0.01) { _axis.set(b.vel.z, 0, -b.vel.x).normalize(); b.mesh.rotateOnWorldAxis(_axis, sp * sdt / b.r); }
    else if (b.state === 'flying') b.mesh.rotateX(-sdt * (8 + b.spin * 20));
    if (b.state === 'dead') {
      if (!b.deadMat) { b.mesh.material = b.mesh.material.clone(); b.deadMat = true; }
      b.sink = Math.min(1, b.sink + dt * 0.8); b.mesh.position.y = b.r - b.sink * b.r * 0.4; b.mesh.material.color.lerp(DEAD_COL, Math.min(1, dt * 3));
    }
    setBlob(b.blob, b.pos.x, b.pos.z, Math.max(0, b.mesh.position.y - b.r), b.r * 3.3, b.r * 3.3, b.state === 'dead' ? 0.25 : 0.5);
    if (b.ring) {
      b.ring.position.set(b.pos.x, 0.008, b.pos.z);
      const holds = b === G.holder;
      const target = b.state === 'rest' ? (holds ? 1 : 0.45) : 0;
      b.ring.material.opacity += (target - b.ring.material.opacity) * Math.min(1, dt * 5);
      b.ring.scale.setScalar(holds ? 1.5 + 0.18 * Math.sin(clock * 5) : 1);
    }
  }
  world.update(sdt);
  camUpdate(dt, clock);
  if (G.phase === 'aim' || G.phase === 'touch') layoutAimVisuals(clock);
  if (G.phase === 'touch') touchUpdate(dt);
  // todos siguen la bola con la mirada; si no hay ninguna en movimiento, miran al boliche
  const fb = G.flight && G.flight.ball, watching = fb && (fb.state === 'flying' || fb.state === 'rolling') ? fb.pos
    : (G.jack && ['aim', 'touch', 'cpu', 'remote', 'throw', 'settled', 'measure'].includes(G.phase) ? G.jack.pos : null);
  // (eligiendo jugador, el elegido mira a quien juega; los demás, a lo suyo)
  const choosing = G.phase === 'select' || G.phase === 'setup';
  const chosen = G.phase === 'select' ? G[selKey()] : G.phase === 'setup' ? (G.mode === 'online' ? G[selKey(G.me)] : G.pid) : null;
  for (const id in CH) {
    CH[id].rig.look = !CH[id].root.visible ? null : choosing ? (id === chosen ? camera.position : null) : watching;
    CH[id].rig.hold = !!(G.hand && G.hand.ch === CH[id]);   // (con la bola en la mano, los dedos la rodean)
  }
  // etiquetas de medición
  const labels = $('#labels');
  if (labels) labels.style.visibility = BS.back ? 'hidden' : '';   // (con el banco en primer plano, las medidas no pintan nada)
  if (labels && labels.children.length) for (const el of labels.children) {
    _v.copy(el._pos).project(camera);
    el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth}px, ${(-_v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -140%)`;
  }
  Audio.tick(dt);
}

// Instalar el juego como una app (Android y ordenador: el aviso del navegador; iPhone: cómo hacerlo desde Safari)
const install = setupInstall({ toast });

/* ============================================================
   PARTIDA EN RED (cada uno en su móvil)
   Las pantallas para conectarse están en online.js; aquí, la partida. El anfitrión (el que crea la partida, lado 'p')
   lleva las reglas: quién lanza, cuándo se repite la melé, quién gana cada una y los puntos. Por la red viajan:
   - las tiradas (tipo, dirección, fuerza y la semilla del azar de la grava): los dos móviles las simulan a la vez con
     la misma física (pasos fijos, el mismo azar), así que cada uno ve la bola en directo;
   - al pararse las bolas, dónde han quedado según el anfitrión ('settled'): el otro móvil las coloca ahí (si un
     navegador redondea distinto un seno, la diferencia no pasa de esa tirada) y enseña lo mismo (carreau, melé nula…);
   - los turnos, las melés, la medición y lo que se elige en los menús.
   El que se une guarda lo que le llega en una cola (ON.q) y lo va haciendo en orden cuando su propia copia de la
   tirada ha terminado (netPump). Si se corta la conexión y la partida es con código, vuelve solo a su sitio y el
   anfitrión le manda la partida tal como está ('sync').
============================================================ */
const ON = { net: null, rival: { id: null, ok: false }, ok: false, ready: {}, q: [], notice: null, backT: 0, statT: 0, dev: [], ligaRival: null, ligaMe: null };
// quién soy en la liga (lo que se le manda al rival al conectar): id, apodo, puntos y división
function ligaMe() {
  const m = Liga.me();
  return Liga.registrado() ? { id: Liga.ident().id, apodo: Liga.apodo(), elo: m && m.partidas ? m.elo : null, division: m && m.partidas ? m.division : null, ...(ON.ligaMe || {}) } : null;
}
function sendLiga(net) {
  if (ON.net !== net) return;
  const o = ligaMe();
  netSend({ t: 'liga', id: o ? o.id : null, apodo: o ? o.apodo : '', elo: o ? o.elo : null, division: o ? o.division : null });
}
function netSend(m) { if (ON.net) ON.net.send(m); }
const r5 = (v) => Math.round(v * 1e5) / 1e5;
// lo que llega del otro móvil no se usa sin comprobarlo
const num = (v, a, b) => { v = Number(v); return Number.isFinite(v) ? clamp(v, a, b) : null; };
const isTeam = (t) => t === 'p' || t === 'c';
const isChar = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(CH, id);
const okScore = (s) => (s && typeof s === 'object' ? { p: clamp(s.p | 0, 0, 13), c: clamp(s.c | 0, 0, 13) } : null);
const okLeft = (l) => (l && typeof l === 'object' ? { p: clamp(l.p | 0, 0, 3), c: clamp(l.c | 0, 0, 3) } : null);
function okStats(st) {
  if (!st || typeof st !== 'object') return null;
  const one = (o) => ({ carreaux: clamp((o && o.carreaux) | 0, 0, 99), best: o && o.best !== null && Number.isFinite(+o.best) ? clamp(+o.best, 0, 30) : null, menes: clamp((o && o.menes) | 0, 0, 99) });
  return { p: one(st.p), c: one(st.c) };
}

// kind: 'juntos' (con QR) o 'internet' (partidas abiertas y código); join: el código de una partida en la que entrar
// ya (el enlace del QR de «Juntos», abierto con la cámara de fotos del móvil)
function toOnline(kind = 'internet', join = '') {
  G.mode = 'online'; G.phase = 'lobby';
  openOnline({ root: ui, kind, join, onConnected: startOnline, onBack: screenTitle });
}
// los dos móviles conectados: a elegir jugador (cada uno el suyo; el que ha elegido el otro sale marcado)
function startOnline(net) {
  ON.net = net; ON.rival = { id: null, ok: false }; ON.ok = false; ON.ready = {}; ON.q = []; ON.notice = null; ON.ligaRival = null; ON.ligaMe = null;
  G.mode = 'online'; G.me = net.role === 'host' ? 'p' : 'c'; G.seriesKey = null; G.series = { p: 0, c: 0 };
  G.pid = G.me === 'p' ? G.pid : null; G.cid = null;
  document.body.classList.add('p3d-online');
  keepAwake(true);
  const live = (fn) => (...a) => { if (ON.net === net) fn(...a); };
  net.onstall = live(() => netStatus(true));
  net.onlost = live(onLost);
  net.onrejoin = live(onRejoin);
  net.on('bye', live(onBye));
  for (const t of ['sel', 'selno', 'opts', 'toselect', 'start', 'mene', 'turn', 'aim', 'throw', 'settled', 'measure', 'ready', 'sync', 'needsync', 'liga']) net.on(t, live(onNet));
  sendLiga(net);
  if (net.role === 'host') { net.lock(); net.started = true; }   // (ya no entra nadie más; el que se corte, sí puede volver)
  try { history.pushState({ p3dOnline: 1 }, ''); } catch (e) {}
  Audio.ui(); toast(T.connected, T.connectedWhy, 'gold'); buzz([20, 40, 20]);
  screenSelect();
  netStatus(true);
}
// los mensajes del rival: los de la partida, en orden y a su tiempo (netPump); los de los menús, al momento
const QUEUED = new Set(['throw', 'settled', 'turn', 'mene', 'measure']);
function onNet(m) {
  if (!m || typeof m !== 'object') return;
  if (G.me === 'c' && QUEUED.has(m.t)) { m.at = performance.now(); ON.q.push(m); netPump(); return; }
  handleNet(m);
}
function netPump() {
  while (ON.q.length && ON.net) {
    if (performance.now() < BS.until) return;   // (el banco, en primer plano: lo siguiente espera a que acabe)
    const m = ON.q[0], busy = G.phase === 'throw' || G.phase === 'sim';
    // (el resultado de una tirada espera a que acabe nuestra copia, como mucho 2,5 s; lo demás, a que no haya tirada)
    if (m.t === 'settled' ? G.phase === 'throw' || (G.phase === 'sim' && performance.now() - m.at < 2500) : busy) return;
    ON.q.shift();
    handleNet(m);
  }
}
function handleNet(m) {
  const host = G.me === 'p';
  switch (m.t) {
    case 'sel': {   // el rival mira o elige jugador
      if (!isChar(m.id)) return;
      ON.rival = { id: m.id, ok: !!m.ok };
      G[selKey(other(G.me))] = m.id;
      // los dos a la vez con el mismo: se lo queda el anfitrión
      if (m.ok && ON.ok && G[selKey()] === m.id) {
        if (host) { ON.rival.ok = false; netSend({ t: 'selno', id: m.id }); }
        else { ON.ok = false; toast(T.takenRival, '', 'info'); }
      }
      onlineSel(); return;
    }
    case 'selno': if (!host) { ON.ok = false; toast(T.takenRival, '', 'info'); onlineSel(); } return;
    case 'opts': {
      if (host) return;
      G.target = m.target === 13 ? 13 : 7;
      document.querySelectorAll('.p3d-seg[data-key=target] button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === G.target)));
      return;
    }
    case 'toselect': ON.rival.ok = false; if (G.phase !== 'select') backToSelect(false); else { ON.ok = false; onlineSel(); } return;
    case 'start': {   // (al que se une) el anfitrión empieza la partida
      if (host || !isChar(m.pid) || !isChar(m.cid) || m.pid === m.cid) return;
      G.pid = m.pid; G.cid = m.cid; G.target = m.target === 13 ? 13 : 7;
      ON.q = []; ON.ready = {};
      const lm = typeof m.liga === 'string' && /^[0-9a-f]{20}$/.test(m.liga) ? m.liga : null;
      const sr = okScore(m.series);
      startMatch({ starter: isTeam(m.starter) ? m.starter : 'p', series: sr });
      G.ligaMatch = lm;
      return;
    }
    case 'mene': {
      if (host || !isTeam(m.starter)) return;
      if (!$('.p3d-hud')) { hud(); setupSpectators(); }
      const b = ui.querySelector('.p3d-next'); if (b) b.remove();
      ON.ready = {};
      G.starter = m.starter; G.score = okScore(m.score) || G.score;
      G.mene = clamp((m.n | 0) - (m.replay ? 0 : 1), 0, 99);
      startMene(!!m.replay);
      return;
    }
    case 'turn': {
      if (host || !isTeam(m.team) || !G.jack) return;
      G.left = okLeft(m.left) || G.left; updatePips();
      beginTurn(m.team);
      return;
    }
    case 'aim': {   // el rival cambia entre arrimar y tirar: se le ve en la postura y en el rótulo
      if (G.phase !== 'remote' || !G.current || humanHere(G.current)) return;
      const shoot = m.type === 'shoot';
      chOf(G.current).rig.pose(shoot ? 'aimS' : 'aimP', 5);
      setTurn(T.turnOf(nameOf(G.current)) + ' · ' + (shoot ? T.shoot_t : T.point_t), G.current);
      return;
    }
    case 'throw': {
      const jack = !!m.jack, team = m.team, type = jack ? 'jack' : m.type;
      const ang = num(m.ang, -1.2, 1.2), power = num(m.power, 0, 1.6);
      if (!isTeam(team) || !['point', 'shoot', 'jack'].includes(type) || ang === null || power === null) return;
      if (host) {   // la del rival: solo en su turno
        if (jack || team !== 'c' || G.phase !== 'remote' || G.current !== 'c' || G.left.c < 1) return;
      } else {
        if (!jack && team !== 'p') return;            // (las nuestras ya están lanzadas aquí)
        if ((m.n | 0) !== G.throwN + 1) { netSend({ t: 'needsync' }); return; }   // nos falta algo: la partida entera otra vez
        if (jack && !G.jack) { G.current = null; } else if (!jack && (G.phase !== 'remote' || G.current !== 'p')) beginTurn('p');
      }
      showAim(false);
      throwBall(team, type, ang, power, jack, m.seed >>> 0);
      return;
    }
    case 'settled': if (!host) applySettled(m); return;
    case 'measure': {
      if (host || !G.jack) return;
      G.stats = okStats(m.stats) || G.stats;
      endMene({ win: isTeam(m.win) ? m.win : null, pts: clamp(m.pts | 0, 0, 3) });
      return;
    }
    case 'ready': {
      if (typeof m.k !== 'string' || m.k.length > 20) return;
      (ON.ready[m.k] = ON.ready[m.k] || {}).rival = true;
      paintReady(m.k);
      if (host && ON.ready[m.k].me) goReady(m.k);
      return;
    }
    case 'needsync': if (host) netSend(syncMsg()); return;
    case 'liga': {   // el rival en la liga: su id (si tiene apodo y está dado de alta), apodo, puntos y división
      const ok = typeof m.id === 'string' && /^[0-9a-f]{32}$/.test(m.id);
      const ap = typeof m.apodo === 'string' ? m.apodo.replace(/[<>&"`|\u0000-\u001f]/g, '').trim().slice(0, 16) : '';
      ON.ligaRival = { id: ok ? m.id : null, apodo: ap, elo: Number.isFinite(m.elo) ? clamp(m.elo | 0, 0, 5000) : null, division: Liga.DIVS.some((d) => d.k === m.division) ? m.division : null };
      return;
    }
    case 'sync': if (!host) applySync(m); return;
    default:
  }
}
// (en la elección de jugador) los dos elegidos: a preparar la partida; si uno cambia, los dos vuelven a elegir
function onlineSel() {
  if (G.phase !== 'select' && G.phase !== 'setup') return;
  const both = ON.ok && ON.rival.ok && ON.rival.id !== G[selKey()];
  if (both && G.phase === 'select') screenSetup();
  else if (!both && G.phase === 'setup') screenSelect();
  else if (G.phase === 'select') paintCards();
}
// dónde han quedado las bolas (en el anfitrión): a 0,01 mm, y él también se queda con eso, para que la siguiente
// tirada salga de las mismas posiciones en los dos móviles
function snapBalls() {
  return G.balls.map((b) => {
    b.pos.x = r5(b.pos.x); b.pos.z = r5(b.pos.z); if (b.state !== 'dead') b.pos.y = r5(b.pos.y);
    return [b.isJack ? 'j' : b.team, b.pos.x, r5(b.pos.y), b.pos.z, b.state === 'dead' ? 'dead' : b.state === 'hand' ? 'hand' : 'rest', r5(b.spin || 0)];
  });
}
// (en el que se une) las bolas donde dice el anfitrión: las que ya hay se deslizan hasta ahí; si no cuadran, se rehacen
function applyBalls(rows) {
  rows = rows.filter((r) => Array.isArray(r) && ['p', 'c', 'j'].includes(r[0]) && [1, 2, 3].every((k) => Number.isFinite(+r[k]))).slice(0, 7);
  const same = rows.length === G.balls.length && rows.every((r, i) => (G.balls[i].isJack ? 'j' : G.balls[i].team) === r[0]);
  if (!same) {
    G.balls.forEach(removeBall); G.balls = []; G.jack = null;
    for (const r of rows) { const b = makeBall(r[0]); b.landed = b.hopped = true; G.balls.push(b); if (b.isJack) G.jack = b; }
  }
  rows.forEach((r, i) => {
    const b = G.balls[i], x = clamp(+r[1], -9, 9), y = clamp(+r[2], 0, 3), z = clamp(+r[3], -9, 9);
    b.vel.set(0, 0, 0); b.spin = num(r[5], 0, 1) || 0;
    if (r[4] === 'dead') { if (b.state !== 'dead') { b.state = 'dead'; } }
    else {
      if (b.state === 'dead') { b.state = 'rest'; b.sink = 0; if (b.deadMat) { b.mesh.material = MATS[b.team]; b.deadMat = false; } }
      b.state = r[4] === 'hand' ? 'hand' : 'rest';
    }
    if (!same || Math.hypot(b.pos.x - x, b.pos.z - z) > 0.6) { b.pos.x = x; b.pos.z = z; if (b.state !== 'dead') b.pos.y = y; b.fix = null; }
    else b.fix = { x0: b.pos.x, y0: b.pos.y, z0: b.pos.z, x, y, z, t: 0 };
  });
}
function applySettled(m) {
  if (!Array.isArray(m.balls)) return;
  const f0 = G.flight; G.flight = null; G.hand = null; G.jackOut = false;
  // (para las pruebas: cuánto se ha separado nuestra copia de la tirada de la del anfitrión, en metros)
  if (m.balls.length === G.balls.length) ON.dev.push({ n: m.n | 0, ph: G.phase, d: Math.max(0, ...m.balls.map((r, i) => G.balls[i].state === 'dead' ? 0 : Math.hypot(G.balls[i].pos.x - r[1], G.balls[i].pos.z - r[3]))) });
  applyBalls(m.balls);
  G.throwN = clamp(m.n | 0, 0, 1e6);
  G.left = okLeft(m.left) || G.left; updatePips();
  G.stats = okStats(m.stats) || G.stats;
  G.phase = 'settled';
  const ball = G.balls[m.fi | 0];
  const f = isTeam(m.ft) && ball ? { team: m.ft, ball, type: m.fty === 'shoot' ? 'shoot' : 'point' } : (f0 && f0.ball && G.balls.includes(f0.ball) ? f0 : null);
  present(Array.isArray(m.out) ? m.out.filter((x) => ['null', 'carreau', 'hit'].includes(x)) : [], f);
}
// la partida tal como está, para el que vuelve tras un corte (o al que le falta algo)
function syncMsg() {
  return { t: 'sync', phase: G.phase, playing: document.body.classList.contains('p3d-playing'), pid: G.pid, cid: G.cid, target: G.target,
    mine: { id: G.pid, ok: ON.ok }, theirs: ON.rival, score: G.score, mene: G.mene, starter: G.starter, left: G.left,
    balls: snapBalls(), current: G.current, stats: G.stats, series: G.series, throwN: G.throwN, ready: Object.keys(ON.ready).filter((k) => ON.ready[k].me), liga: G.ligaMatch };
}
function applySync(m) {
  ON.q = []; hideNotice();
  G.run++; G.flight = null; G.hand = null; showAim(false);
  G.target = m.target === 13 ? 13 : 7;
  if (!m.playing || !isChar(m.pid) || !isChar(m.cid)) {
    // en los menús: a elegir otra vez, con lo que el anfitrión tenía elegido
    clearBalls(); document.body.classList.remove('p3d-playing');
    ON.rival = m.mine && isChar(m.mine.id) ? { id: m.mine.id, ok: !!m.mine.ok } : { id: null, ok: false };
    if (ON.rival.id) G.pid = ON.rival.id;
    ON.ok = false; G.phase = 'select'; screenSelect();
    return;
  }
  G.pid = m.pid; G.cid = m.cid;
  G.score = okScore(m.score) || G.score; G.mene = clamp(m.mene | 0, 0, 99); G.starter = isTeam(m.starter) ? m.starter : 'p';
  G.left = okLeft(m.left) || G.left; G.stats = okStats(m.stats) || G.stats; G.series = okScore(m.series) || G.series;
  G.seriesKey = G.pid + '|' + G.cid; G.throwN = clamp(m.throwN | 0, 0, 1e6);
  if (typeof m.liga === 'string' && /^[0-9a-f]{20}$/.test(m.liga)) G.ligaMatch = m.liga;
  document.body.classList.add('p3d-playing');
  if (m.phase === 'end') {
    const w = G.score.p >= G.target ? 'p' : 'c'; G.series[w] = Math.max(0, G.series[w] - 1);   // (screenEnd la vuelve a sumar)
    screenEnd(); return;
  }
  if (m.phase === 'vs') { screenVS(null); return; }
  hud(); setupSpectators(); clearBalls();
  if (Array.isArray(m.balls)) applyBalls(m.balls);
  updatePips(); updatePoint();
  const cur = isTeam(m.current) ? m.current : null;
  if (m.phase === 'measure') {
    G.phase = 'measure';
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary p3d-next'; btn.dataset.act = 'next'; btn.textContent = T.next;
    ui.appendChild(btn); btn.addEventListener('click', () => readyFor('next' + G.mene));
    for (const k of m.ready || []) if (typeof k === 'string') (ON.ready[k] = ON.ready[k] || {}).rival = true;
    paintReady('next' + G.mene);
  } else if ((m.phase === 'aim' || m.phase === 'touch') && cur === 'p') beginTurn('p');
  else if (m.phase === 'remote' && cur === 'c') beginTurn('c');
  else if (m.phase === 'jack') { standBy(G.starter); setTurn(T.jack(nameOf(G.starter)), G.starter); G.phase = 'jack'; }
  else { if (cur) standBy(cur); G.phase = 'wait'; }   // (una tirada en marcha: su resultado llega enseguida)
}
// En red, «Siguiente melé» y «Revancha» esperan a los dos: cada móvil dice que está listo y el anfitrión sigue
function readyFor(k) {
  const r = (ON.ready[k] = ON.ready[k] || {});
  if (r.me) return;
  r.me = true; Audio.ui();
  netSend({ t: 'ready', k });
  paintReady(k);
  if (G.me === 'p' && r.rival) goReady(k);
}
function goReady(k) {
  ON.ready = {};
  if (k.startsWith('next')) startMene();
  else if (k.startsWith('rematch')) startMatch();
}
function paintReady(k) {
  const r = ON.ready[k] || {}, rival = G.me ? nameOf(other(G.me)) : '';
  if (k.startsWith('next')) {
    const b = ui.querySelector('.p3d-next');
    if (b) { b.textContent = r.me ? T.waitFor(rival) : r.rival ? T.nextReady(rival) : T.next; b.classList.toggle('is-wait', !!r.me); }
  } else {
    const n = $('#readyNote'), b = ui.querySelector('[data-act=rematch]');
    if (n) n.textContent = r.me ? T.waitFor(rival) : r.rival ? T.rematchAsk(rival) : '';
    if (b) b.classList.toggle('is-wait', !!r.me);
  }
}
// un aviso encima del juego (conexión perdida, el rival se ha ido): botones [acción, texto]
function notice(title, text, buttons) {
  hideNotice();
  const el = document.createElement('div');
  el.className = 'p3d-modal p3d-notice'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="p3d-panel"><h2>${title}</h2><p data-k="msg">${text}</p>
    <div class="p3d-actions">${buttons.map(([a, l], i) => `<button class="btn ${i ? 'btn-ghost' : 'btn-primary'}" data-a="${a}">${l}</button>`).join('')}</div></div>`;
  document.body.appendChild(el); ON.notice = el;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'quit') leaveOnline();
    else if (b.dataset.a === 'cpu') vsMachine();
    else if (b.dataset.a === 'wait') hideNotice();
  });
  const first = el.querySelector('button'); if (first) first.focus();
  return el;
}
function hideNotice() { if (ON.notice) { ON.notice.remove(); ON.notice = null; } }
// se ha perdido la conexión: el anfitrión espera (con código, el otro puede volver solo) o sigue contra la máquina;
// el que se une llama otra vez a la partida él solo
function onLost() {
  const net = ON.net;
  netStatus(true);
  if (net.role === 'guest') { guestLost(); return; }
  const rival = G.cid ? nameOf('c') : T.rivalTag;
  notice(T.lostTitle(rival), net.mode === 'code' && net.sig ? T.lostCode(net.code) : T.lostQR,
    [['cpu', T.vsCpu], ['quit', T.leaveOnline]]);
}
async function guestLost() {
  const net = ON.net;
  if (net.mode !== 'code') { notice(T.lostTitle(G.pid ? nameOf('p') : T.rivalTag), T.lostQRGuest, [['quit', T.leaveOnline]]); return; }
  const el = notice(T.reconnecting, T.backTo(net.code), [['quit', T.leaveOnline]]);
  const ok = await net.rejoin();
  if (ON.net !== net) return;
  if (ok) { if (el === ON.notice) hideNotice(); toast(T.backIn, '', 'gold'); netStatus(true); return; }   // (el anfitrión nos manda la partida: 'sync')
  if (el === ON.notice) { const msg = el.querySelector('[data-k=msg]'); if (msg) msg.textContent = T.couldNotRejoin; }
}
function onRejoin(p) {
  hideNotice(); netStatus(true);
  sendLiga(ON.net);
  toast(T.rivalBack(G.cid ? nameOf('c') : T.rivalTag), '', 'gold');
  ON.net.sendTo(p, syncMsg());
}
// el otro se ha despedido (SALIR): se acabó la partida en red
function onBye() {
  const rival = G.me && (G.me === 'p' ? G.cid : G.pid) ? nameOf(other(G.me)) : T.rivalTag;
  const net = ON.net; ON.net = null; if (net) net.close();
  netStatus(true);
  const playing = document.body.classList.contains('p3d-playing') && G.phase !== 'end';
  if (G.me === 'p' && playing) notice(T.rivalLeft(rival), T.rivalLeftWhy, [['cpu', T.vsCpu], ['quit', T.toTitle]]);
  else notice(T.rivalLeft(rival), '', [['quit', T.toTitle]]);
}
// (el anfitrión, sin rival) la partida sigue igual, con la máquina en el sitio del otro
function vsMachine() {
  const net = ON.net; ON.net = null; ON.q = [];
  if (net) net.bye();
  hideNotice(); netStatus(true);
  G.mode = 'cpu'; G.me = 'p'; G.diff = G.diff || 'normal'; G.ligaMatch = null; G.noRank = true;
  document.body.classList.remove('p3d-online');
  const k = Object.keys(ON.ready).find((x) => ON.ready[x].me); ON.ready = {};
  if (G.phase === 'select' || G.phase === 'setup' || G.phase === 'lobby') { screenSelect(); return; }
  if (G.phase === 'remote') { cpuTurn(); return; }
  if (k) { goReady(k); return; }
  const b = ui.querySelector('.p3d-next'); if (b) { b.textContent = T.next; b.classList.remove('is-wait'); }
}
// salir de la partida en red: una despedida para el otro y al título
function leaveOnline() {
  const net = ON.net; ON.net = null; ON.q = []; ON.ready = {};
  if (net) { if (net.scanner) net.scanner.stop(); net.bye(); }
  hideNotice(); netStatus(true);
  if (history.state && history.state.p3dOnline) { try { history.back(); } catch (e) {} }
  screenTitle();
}
/* La versión del juego, abajo a la derecha. Se sube con cada mejora que se publica (0.33 → 0.34…). Es la única:
   también la del modo en red (dos móviles con versiones distintas no juegan entre sí: se les pide que actualicen). */
const VERSION = '0.38';
ponVersion(VERSION);
{ const v = document.createElement('p'); v.className = 'p3d-version'; v.textContent = 'v' + VERSION; document.body.appendChild(v); }
// el escudo de arriba (y el nombre, a su lado): a la pantalla principal del juego. Con una partida a medias pregunta antes,
// que un toque sin querer no la corte. En la pantalla principal sigue siendo el enlace a la página del equipo.
const SALIR = LANG === 'ca' ? { t: 'Vols deixar la partida?', p: 'Es perdrà el que portes jugat.', no: 'Continua jugant', alt: 'Woodpetanker’s, torna a l’inici del joc' }
  : { t: '¿Dejar la partida?', p: 'Se perderá lo que llevas jugado.', no: 'Seguir jugando', alt: 'Woodpetanker’s, volver al inicio del juego' };
const brand = $('.p3d-brand'), brandTag = $('.p3d-top .p3d-tag');
function logoInicio(e) {
  if (!$('#p3dLoading') && G.phase === 'title') { if (e.currentTarget === brandTag) brand.click(); return; }
  e.preventDefault();
  if ($('#p3dLoading')) return;
  Audio.ui();
  if (!['end', 'lobby'].includes(G.phase) && (ON.net || document.body.classList.contains('p3d-playing'))) notice(SALIR.t, SALIR.p, [['wait', SALIR.no], ['quit', T.toTitle]]);
  else leaveOnline();
}
if (brand) { brand.setAttribute('aria-label', SALIR.alt); brand.addEventListener('click', logoInicio); }
if (brandTag) brandTag.addEventListener('click', logoInicio);
// el gesto «atrás» del móvil: dos veces seguidas para salir (una sola, sin querer, cortaría la partida)
addEventListener('popstate', () => {
  if (!ON.net) return;
  const now = performance.now();
  if (now - ON.backT < 2500) { leaveOnline(); return; }
  ON.backT = now; toast(T.backAgain, '', 'info');
  try { history.pushState({ p3dOnline: 1 }, ''); } catch (e) {}
});
addEventListener('pagehide', () => { if (ON.net) ON.net.bye(); });
// el estado de la conexión, arriba: punto de color y el ping (o «esperando a…» si el otro no contesta)
function netStatus(now) {
  const el = $('#p3dNet'); if (!el) return;
  if (!now && performance.now() - ON.statT < 500) return;
  ON.statT = performance.now();
  const net = ON.net;
  el.hidden = !net;
  if (!net) return;
  const r = Math.round(net.rttLow || net.rtt || 0), bad = !net.open || net.stalled;
  const rival = G.me && (G.me === 'p' ? G.cid : G.pid) ? nameOf(other(G.me)) : T.rivalTag;
  // (por el relé del servidor, si la conexión directa no se abrió: se dice, porque va algo más lenta)
  const via = net.relayed ? ' · ' + T.netRelay : '';
  el.textContent = bad ? T.netWait(rival) : (r ? `${r} ms` : T.netOn) + via;
  el.className = 'p3d-net ' + (bad ? 'bad' : r > 160 ? 'bad' : r > 70 ? 'meh' : 'good');
  el.title = bad ? T.netWait(rival) : (r ? T.netPing(r) : T.netOn) + (net.relayed ? '. ' + T.netRelayWhy : '');
}

/* ---------- carga ---------- */
async function init() {
  const label = $('#p3dLoading p'), base = label ? label.textContent.replace(/\s*\d+\s*%$/, '') : '';
  const got = {}, total = {};
  const progress = () => {
    const a = Object.values(got).reduce((x, y) => x + y, 0), b = Object.values(total).reduce((x, y) => x + y, 0) || 1;
    if (label) label.textContent = base + ' ' + Math.min(99, Math.round(a / b * 100)) + ' %';
  };
  try {
    const list = await Promise.all(CHARS.map(d => { total[d.id] = 2.2e6; got[d.id] = 0;
      return loadCharacter(d, (e) => { if (e.total) total[d.id] = e.total; got[d.id] = e.loaded; progress(); }, mobile); }));
    for (const c of list) { CH[c.def.id] = c; c.root.visible = false; scene.add(c.root); }
  } catch (e) {
    console.error(e);
    ui.innerHTML = `<div class="p3d-screen p3d-fallback"><div class="p3d-panel"><h1>Woodpetanker's</h1><p>${T.noWebGL}</p><a class="btn btn-clay" href="woodpetankers.html">${T.backSite}</a></div></div>`;
    $('#p3dLoading') && $('#p3dLoading').remove();
    return;
  }
  await document.fonts.ready;
  PORTRAIT = makePortraits(renderer, Object.values(CH), scene.environment);
  resize();
  $('#p3dLoading') && $('#p3dLoading').remove();
  G.phase = 'title';
  screenTitle();
  animListo = new Promise((r) => setTimeout(r, 1500)).then(() => creaAnimador(scene, mobile)).then((a) => { a.g.visible = true; renderer.compile(scene, camera); a.g.visible = false; ANIM = a; }).catch((e) => console.warn('animador:', e));
  // el QR de «Juntos» es un enlace al juego con ?unirse=<código>: leído con la cámara de fotos, abre el juego y entra
  // en esa partida (se quita de la dirección, para que al recargar no vuelva a entrar)
  // ?instalar=1 (el botón «Instalar el juego» de la página del equipo): el panel de instalar, de entrada
  if (TEST.has('instalar')) {
    try { const u = new URL(location.href); u.searchParams.delete('instalar'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
    if (install.can()) install.ask();
  }
  const unirse = (TEST.get('unirse') || '').replace(/\D/g, '');
  if (unirse.length === 4) {
    try { const u = new URL(location.href); u.searchParams.delete('unirse'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
    toOnline('juntos', unirse);
  }
  requestAnimationFrame(frame);
}
const cargado = init();

// El juego guardado en el móvil (ver /sw.js): la segunda vez carga al instante y se puede jugar sin conexión (también
// instalado como app). Al registrarse, se le pasa la lista de lo que ya se ha descargado para que lo guarde (la primera
// visita aún no pasa por él). Solo en la web publicada (https); ?sw=1 para probarlo en el ordenador.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw=1/.test(location.search))) {
  addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url)).then(async (reg) => {
      const sw = reg.active || reg.waiting || reg.installing;
      if (!sw) return;
      if (sw.state !== 'activated') await new Promise((ok) => { const f = () => { if (sw.state === 'activated' || sw.state === 'redundant') ok(); }; sw.addEventListener('statechange', f); f(); });
      await Promise.resolve(cargado).catch(() => {}); await animListo;   // (con todo descargado: lo que aún venía de camino se quedaba fuera de la lista)
      const urls = [location.href, ...performance.getEntriesByType('resource').map((e) => e.name)];
      (reg.active || sw).postMessage({ guarda: urls });
    }).catch(() => {});
  });
}

// gancho para pruebas automáticas
window.__p3d = { get ANIM() { return ANIM; }, balconCut, benchReact, G, CH, ON, tick, camera, cam, TCAM, touch, touchStop, playerThrow, perf: () => ({ dprCap, wake: !!wakeLock }), advance: (s) => { for (let i = 0; i < s * 60; i++) tick(1 / 60); renderer.render(scene, camera); }, startMatch, selectChar, pickChar, throwBall: (t, a, p) => throwBall('p', t, a, p), launch, setType, screenSelect, screenSetup, screenTwo, toOnline, leaveOnline, bestOf, install, render: () => renderer.render(scene, camera), benchReact, benchCut, BS, sienta: (id, i) => seat(CH[id], BENCH_SEATS[i]), pausa: (fn) => { pausa = fn; }, parado: () => pausa === true, retoIntro, startReto, retoEnd, screenEnd, screenTitle, RETO, Retos, Liga };
