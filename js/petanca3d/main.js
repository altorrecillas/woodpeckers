/* ============================================================
   PETANCA WOODPECKER'S 3D — juego principal
============================================================ */
import * as THREE from '../vendor/three.module.min.js';
import { buildWorld } from './world.js';
import { CHARS, loadCharacter, makePortraits } from './characters.js?v=2';   // (?v=: como el de i18n.js, más abajo)
import { COURT, R_B, R_J, predict, solvePower, stepBalls, isMoving, releasePoint } from './physics.js';
import { Audio } from './audio.js';
import { T, BIO, LANG } from './i18n.js?v=3';   // (?v=: que no se quede en caché el de antes, sin los textos nuevos)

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
const quality = mobile ? 'low' : (devicePixelRatio > 1.5 ? 'mid' : 'high');
let dprCap = Math.min(devicePixelRatio, mobile ? 1.5 : 2);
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
const cam = { pos: V3(14, 7, 16), look: V3(0, 0, 0), tPos: V3(14, 7, 16), tLook: V3(), k: 2, fov: 48, shake: 0, orbit: null,
  shift: new THREE.Vector2(), tShift: new THREE.Vector2() };   // (centro de la imagen desplazado, en píxeles: solo en «Elige jugador», ver frameSel)
const SIN_DESPLAZAR = new THREE.Vector2();
function camTo(p, l, k = 2.2, fov) { cam.tPos.copy(p); cam.tLook.copy(l); cam.k = k; if (fov) cam.fov = fov; cam.orbit = null; cam.tShift.set(0, 0); }
function camUpdate(dt, t) {
  if (cam.orbit) {
    const o = cam.orbit, a = o.a0 + Math.sin(t * o.speed) * o.amp;
    cam.tPos.set(o.c.x + Math.sin(a) * o.r, o.h, o.c.z + Math.cos(a) * o.r); cam.tLook.copy(o.look);
  }
  const f = 1 - Math.exp(-cam.k * dt);
  cam.pos.lerp(cam.tPos, f); cam.look.lerp(cam.tLook, f);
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
function placeChar(c, x, z, rotY, pose = 'idle') { c.root.visible = true; c.seated = false; c.root.position.set(x, 0, z); c.root.rotation.y = rotY; c.rig.pose(pose); }
function seat(c, s) {
  const ax = Math.cos(s.r), az = -Math.sin(s.r);   // eje largo del banco
  const fx = Math.sin(s.r), fz = Math.cos(s.r);    // hacia delante del banco
  placeChar(c, s.x + ax * s.o + fx * 0.06, s.z + az * s.o + fz * 0.06, s.r);
  c.rig.snap('sit'); c.seated = true;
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
  return { mesh: m, ring, team, isJack, r: isJack ? R_J : R_B, m: isJack ? 0.03 : 0.7, pos: m.position, vel: V3(), state: 'hand', spin: 0, landed: false, hopped: false, sink: 0 };
}
function removeBall(b) { scene.remove(b.mesh); if (b.ring) scene.remove(b.ring); }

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
const G = {
  phase: 'loading', pid: 'juan', cid: null, target: 7, diff: 'normal',
  score: { p: 0, c: 0 }, mene: 0, starter: 'p', left: { p: 3, c: 3 }, balls: [], jack: null,
  thrower: null, current: null, aim: { ang: 0, power: 0.6, type: 'point' }, view: 0,
  stats: { carreaux: 0, best: null, menes: 0 }, events: [], settleT: 0, hitInfo: null, firstTurnHint: true,
};
const P = () => CH[G.pid], C = () => CH[G.cid];
const nameOf = (team) => (team === 'p' ? P() : C()).def.name;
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
  G.phase = 'title';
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
          <button class="btn btn-ghost" data-act="how">${T.howto}</button>
        </div>
        ${(() => { const r = loadRec(); return r.played ? `<p class="p3d-rec">${T.record(r.won, r.played, r.bestCm)}${r.streak > 1 ? ' · ' + T.streak(r.streak) : ''}</p>` : ''; })()}
      </div>
    </section>`, 'is-title');
}

function screenHow(back) {
  const items = T.how.map(([h, p], i) => `<div class="p3d-how-card"><b>${i + 1}</b><h3>${h}</h3><p>${p}</p></div>`).join('');
  const wrap = document.createElement('div');
  wrap.className = 'p3d-modal'; wrap.innerHTML = `<div class="p3d-panel p3d-how"><h2>${T.howto}</h2><div class="p3d-how-grid">${items}</div><p class="p3d-keys">${T.aimHintKeys}</p><button class="btn btn-clay" data-act="closeHow">${T.close}</button></div>`;
  document.body.appendChild(wrap);
  wrap.querySelector('[data-act=closeHow]').focus();
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.dataset.act === 'closeHow') { wrap.remove(); back && back(); } });
}

function screenSelect() {
  G.phase = 'select';
  for (const id in CH) CH[id].root.visible = false;
  CHARS.forEach((d, i) => placeChar(CH[d.id], -1.75 + i * 0.7, 3.6, 0, 'idle'));
  camTo(V3(0, 1.35, 8.2), V3(0, 0.95, 3.6), 2.2, 40);
  const cards = CHARS.map(d => `<button class="p3d-card" data-id="${d.id}" aria-pressed="${d.id === G.pid}">
      <img src="${PORTRAIT[d.id] || ''}" alt="" width="160" height="160"><span>${d.name}</span>${d.guest ? `<em class="p3d-card-guest">${T.guestTag}</em>` : ''}</button>`).join('');
  // (dos pasos: aquí solo se elige jugador; los puntos y el rival, después, en «Prepara la partida»: screenSetup)
  show(`<section class="p3d-screen p3d-select">
      <div class="p3d-sel-head"><h2>${T.choose}</h2></div>
      <div class="p3d-sel-info p3d-panel" id="selInfo"></div>
      <div class="p3d-sel-bottom">
        <div class="p3d-cards">${cards}</div>
        <button class="btn btn-primary p3d-big p3d-pick" data-act="pick" id="selPick"></button>
      </div>
    </section>`, 'is-select');
  selectChar(G.pid);
}
// paso 2: la partida (a cuántos puntos y el rival), con el jugador elegido a la vista y la opción de cambiarlo
function screenSetup() {
  G.phase = 'setup';
  const d = CH[G.pid].def, [nick] = bio(G.pid);
  show(`<section class="p3d-screen p3d-select p3d-setup">
      <div class="p3d-sel-head"><h2>${T.setup}</h2></div>
      <div class="p3d-opts p3d-panel">
        <div class="p3d-who"><img src="${PORTRAIT[d.id] || ''}" alt="" width="160" height="160">
          <div><span class="p3d-nick">${nick}${d.guest ? ' · ' + T.guestTag : ''}</span><b>${d.name}</b></div>
          <button class="btn btn-ghost p3d-change" data-act="select">${T.change}</button></div>
        <div class="p3d-opt"><span>${T.pointsTo}</span><div class="p3d-seg" data-key="target">
          <button data-v="7" aria-pressed="${G.target === 7}">7</button><button data-v="13" aria-pressed="${G.target === 13}">13</button></div></div>
        <div class="p3d-opt"><span>${T.rival}</span><div class="p3d-seg" data-key="diff">
          ${['easy', 'normal', 'hard'].map(k => `<button data-v="${k}" aria-pressed="${G.diff === k}">${T.diff[k]}</button>`).join('')}</div></div>
        <button class="btn btn-primary p3d-big" data-act="go">${T.toCourt}</button>
      </div>
    </section>`, 'is-select is-setup');
  frameSel(G.pid);
}
function selectChar(id) {
  G.pid = id;
  document.querySelectorAll('.p3d-card').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.id === id)));
  const d = CH[id].def, [nick, text] = bio(id);
  $('#selInfo').innerHTML = `<p class="p3d-nick">${nick}</p><h3>${d.name}</h3>${d.guest ? `<p class="p3d-guest">${T.guest}</p>` : ''}<p>${text}</p><div class="p3d-stats">${statBars(d.stats)}</div>`;
  $('#selPick').textContent = T.pick(d.name);
  CHARS.forEach((dd) => {
    const c = CH[dd.id], sel = dd.id === id;
    c.root.position.z = sel ? 4.4 : 3.6; c.rig.pose(sel ? 'hero' : 'idle', 6);
    c.root.rotation.y = sel ? -0.25 : 0;
  });
  frameSel(id);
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
  show(`<section class="p3d-screen p3d-vs" data-act="skipvs">
      <div class="p3d-vs-side p3d-vs-l"><img src="${PORTRAIT[pd.id]}" alt=""><div><small>${T.you}</small><b>${pd.name}</b><span>${bio(pd.id)[0]}${pd.guest ? ' · ' + T.guest : ''}</span></div></div>
      <div class="p3d-vs-mark">VS</div>
      <div class="p3d-vs-side p3d-vs-r"><img src="${PORTRAIT[cd.id]}" alt=""><div><small>${T.cpu}</small><b>${cd.name}</b><span>${bio(cd.id)[0]}${cd.guest ? ' · ' + T.guest : ''}</span></div></div>
      <p class="p3d-vs-sub">${T.mene} ${G.mene + 1} · ${T.starts(nameOf(G.starter))}</p>
    </section>`, 'is-vs');
  Audio.sting();
  let done = false; const go = () => { if (done) return; done = true; cb(); };
  setTimeout(go, 3000);
  ui.querySelector('[data-act=skipvs]').addEventListener('click', go);
}

function hud() {
  const pd = P().def, cd = C().def;
  show(`<div class="p3d-hud">
      <div class="p3d-score p3d-score-p"><img src="${PORTRAIT[pd.id]}" alt=""><div><span>${pd.name}</span><b id="scP">${G.score.p}</b><i id="pipsP"></i></div></div>
      <div class="p3d-mene"><b id="meneN">${T.mene} ${G.mene}</b><span>${T.pointsTo} ${G.target}</span></div>
      <div class="p3d-score p3d-score-c"><div><span>${cd.name}</span><b id="scC">${G.score.c}</b><i id="pipsC"></i></div><img src="${PORTRAIT[cd.id]}" alt=""></div>
    </div>
    <div class="p3d-turn" id="turn" aria-live="polite"></div>
    <div class="p3d-pointinfo" id="pointInfo" aria-live="polite"></div>
    <div class="p3d-touch" id="touch" hidden>
      <p>${T.touchHint}</p>
      <div class="p3d-touch-bar"><i class="z2"></i><i class="z1"></i><b id="touchMark"></b></div>
    </div>
    <div class="p3d-controls" id="controls" hidden>
      <div class="p3d-seg p3d-type" role="group">
        <button data-type="point" aria-pressed="true">${T.point_t}</button><button data-type="shoot" aria-pressed="false">${T.shoot_t}</button>
      </div>
      <div class="p3d-power"><i><b id="powBar"></b></i><span id="powTxt"></span></div>
      <button class="btn btn-ghost p3d-view" data-act="view">${T.view}</button>
      <button class="btn btn-primary p3d-throw" data-act="throw">${T.throwBtn}</button>
      <p class="p3d-hint" id="hint">${T.aimHint}</p>
    </div>
    <div class="p3d-labels" id="labels"></div>`, 'is-hud');
  updatePips();
}
function updatePips() {
  const pip = (n, team) => Array.from({ length: 3 }, (_, i) => `<em class="${i < n ? 'on' : ''} ${team}"></em>`).join('');
  const a = $('#pipsP'), b = $('#pipsC'); if (a) a.innerHTML = pip(G.left.p, 'p'); if (b) b.innerHTML = pip(G.left.c, 'c');
  const sp = $('#scP'), sc = $('#scC'), mn = $('#meneN');
  if (sp) sp.textContent = G.score.p; if (sc) sc.textContent = G.score.c; if (mn) mn.textContent = `${T.mene} ${G.mene}`;
}
function setTurn(txt, team) { const t = $('#turn'); if (!t) return; t.textContent = txt; t.className = 'p3d-turn show ' + (team || ''); }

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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && G.cid && G.phase !== 'end' && G.phase !== 'title' && G.phase !== 'select') keepAwake(true); });
function startMatch() {
  Audio.ensure(); keepAwake(true);
  const others = CHARS.map(d => d.id).filter(id => id !== G.pid);
  G.cid = others[(Math.random() * others.length) | 0];
  G.score = { p: 0, c: 0 }; G.mene = 0; G.stats = { carreaux: 0, best: null, menes: 0 };
  G.starter = Math.random() < 0.5 ? 'p' : 'c';
  screenVS(() => { hud(); setupSpectators(); startMene(); });
}
function setupSpectators() {
  const others = CHARS.map(d => d.id).filter(id => id !== G.pid && id !== G.cid);
  others.forEach((id, i) => seat(CH[id], BENCH_SEATS[i]));
}
function clearBalls() { G.balls.forEach(removeBall); G.balls = []; G.jack = null; G.holder = null; { const pi = $('#pointInfo'); if (pi) pi.className = 'p3d-pointinfo'; } measureLines.forEach(l => scene.remove(l)); measureLines.length = 0; $('#labels') && ($('#labels').innerHTML = ''); }
function standBy(team) {
  // el que lanza, en el círculo; el otro espera a un lado
  const thr = team === 'p' ? P() : C(), wait = team === 'p' ? C() : P();
  placeChar(thr, 0, COURT.circleZ + 0.05, Math.PI, 'idle');
  placeChar(wait, 2.75, 3.4, -2.0, 'idle');
}
function startMene(replay) {
  clearBalls();
  if (!replay) G.mene++;
  G.left = { p: 3, c: 3 }; G.thrower = null; updatePips();
  const team = G.starter;
  standBy(team);
  setTurn(T.jack(nameOf(team)), team);
  G.phase = 'jack';
  camTo(V3(1.6, 1.6, COURT.circleZ + 2.6), V3(0, 0.4, 0), 2, 46);
  setTimeout(() => {
    const dist = 6.6 + Math.random() * 3.0;
    const ang = (Math.random() - 0.5) * 0.12;
    throwBall(team, 'jack', ang, solvePower('jack', dist, 0, false), true);
  }, 700);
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
function nextTurn() {
  const team = nextThrower();
  if (!team) return endMene();
  G.current = team;
  standBy(team);
  if (team === 'p') enterAim(); else cpuTurn();
}

/* ---------- turno del jugador ---------- */
function enterAim() {
  G.phase = 'aim';
  setTurn(T.yourTurn + ' · ' + nameOf('p'), 'p');
  const o = releasePoint(G.aim.type);
  const dx = G.jack.pos.x - o.x, dz = G.jack.pos.z - o.z;
  G.aim.ang = Math.atan2(dx, -dz);
  const spin = spinOf('p', G.aim.type);
  G.aim.power = solvePower(G.aim.type, Math.hypot(dx, dz), spin, G.aim.type === 'shoot') * (0.86 + Math.random() * 0.06);
  P().rig.pose(G.aim.type === 'point' ? 'aimP' : 'aimS', 5);
  const ctr = $('#controls'); ctr.hidden = false;
  $('#hint').hidden = !G.firstTurnHint;
  setView(G.view);
  updateAim();
}
function setView(v) {
  G.view = v;
  if (G.phase !== 'aim') return;
  const tall = innerWidth / innerHeight < 0.85;   // móvil en vertical: más alto y más atrás para que el jugador no tape la pista
  if (v === 0) camTo(tall ? V3(0.7, 2.75, COURT.circleZ + 3.5) : V3(0.85, 1.75, COURT.circleZ + 2.6), V3(0, 0.1, G.jack.pos.z + (tall ? 1.3 : 0.8)), 2.6, tall ? 55 : 46);
  else camTo(V3(G.jack.pos.x + 0.4, 3.2, G.jack.pos.z + 2.6), V3(G.jack.pos.x, 0, G.jack.pos.z - 0.2), 2.6, 42);
}
function spinOf(team, type) { const st = (team === 'p' ? P() : C()).def.stats; return type === 'point' ? st.efecto / 10 : 0.1; }
function noiseOf(team, type, power) {
  const st = (team === 'p' ? P() : C()).def.stats;
  const tight = G.score.p >= G.target - 2 || G.score.c >= G.target - 2 || G.left[team] === 1;
  const pressure = 1 + (10 - st.temple) * 0.06 * (tight ? 1 : 0.4);
  let sa = (0.0035 + (10 - st.prec) * 0.0026) * pressure * (type === 'shoot' ? 1.15 : 1);
  let sp = (0.005 + (10 - st.prec) * 0.002) * pressure * (1 + Math.max(0, power - 0.75) * (10 - st.fuerza) * 0.12);
  if (team === 'c') { const m = { easy: 2.2, normal: 1.25, hard: 0.7 }[G.diff]; sa *= m; sp *= m; }
  return { sa, sp };
}
function updateAim() {
  const a = G.aim, spin = spinOf('p', a.type);
  const pr = predict(a.type, a.power, a.ang, spin);
  const pos = aimLine.geometry.attributes.position;
  pr.pts.forEach((p, i) => pos.setXYZ(i, p.x, Math.max(p.y, 0.01), p.z));
  aimPts = pr.pts.map(p => V3(p.x, Math.max(p.y, 0.02), p.z));
  pos.needsUpdate = true; aimLine.computeLineDistances();
  const n = noiseOf('p', a.type, a.power);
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
    const i = CHARS.findIndex((d) => d.id === G.pid), n = CHARS.length;
    selectChar(CHARS[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n].id);
  } else if (G.phase === 'setup' && e.key === 'Escape') { e.preventDefault(); screenSelect();
  } else if (e.key === 'Enter' && (G.phase === 'select' || G.phase === 'setup') && !(document.activeElement && document.activeElement.closest('#ui button'))) {
    e.preventDefault(); ui.querySelector(G.phase === 'select' ? '[data-act=pick]' : '[data-act=go]').click();
  } else if ((e.key === 'Enter' || e.key === ' ') && ui.querySelector('[data-act=next]')) { e.preventDefault(); ui.querySelector('[data-act=next]').click(); }
});
function setType(type) {
  if (G.phase !== 'aim' || G.aim.type === type) return;
  const old = G.aim.type, d = predict(old, G.aim.power, 0, spinOf('p', old));
  G.aim.type = type;
  G.aim.power = clamp(solvePower(type, old === 'point' ? d.dStop : d.dLand, spinOf('p', type), type === 'shoot'), 0.05, 1);
  document.querySelectorAll('.p3d-type button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === type)));
  P().rig.pose(type === 'point' ? 'aimP' : 'aimS', 5);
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
  const st = P().def.stats;
  const tight = G.score.p >= G.target - 2 || G.score.c >= G.target - 2 || G.left.p === 1;
  touch.t = Math.random() * 0.4; touch.x = 0; touch.armed = performance.now() + 180;
  touch.speed = (2.5 + (10 - st.temple) * 0.2 + (tight ? 0.6 : 0)) * ({ easy: 0.8, normal: 1, hard: 1.2 }[G.diff]);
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
  const n = noiseOf('p', G.aim.type, G.aim.power);
  throwBall('p', G.aim.type, G.aim.ang + gauss() * n.sa * mult, G.aim.power * (1 + gauss() * n.sp * mult));
}
addEventListener('pointerdown', () => touchStop(false));

/* ---------- turno de la CPU ---------- */
function cpuTurn() {
  G.phase = 'cpu';
  setTurn(T.turnOf(nameOf('c')), 'c');
  C().rig.pose('think', 4);
  camTo(V3(-1.2, 1.7, COURT.circleZ + 2.4), V3(0, 0.3, G.jack.pos.z + 1), 2, 46);
  setTimeout(() => {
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
    setTimeout(() => throwBall('c', type, ang + gauss() * n.sa, power * (1 + gauss() * n.sp)), 650);
  }, 900);
}

/* ---------- lanzamiento (animación + física) ---------- */
function throwBall(team, type, ang, power, isJackThrow) {
  G.phase = 'throw';
  const ch = team === 'p' ? P() : C();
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
    const spin = isJackThrow ? 0 : spinOf(team, type);
    const pr = predict(type, Math.max(0.03, power), ang, spin);
    ball.pos.set(pr.origin.x, pr.origin.y, pr.origin.z);
    ball.vel.set(pr.vel.x, pr.vel.y, pr.vel.z);
    ball.spin = spin; ball.state = 'flying'; G.hand = null;
    G.flight = { ball, type, team, t: 0, slowDone: false };
    G.hitInfo = null;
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
function simulate(dt) {
  let rem = dt;
  while (rem > 1e-6) {
    const h = Math.min(rem, 1 / 240);
    stepBalls(G.balls, h, G.events);
    rem -= h;
  }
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
function afterSettle() {
  const f = G.flight; G.flight = null;
  if (G.jackOut) { G.jackOut = false; toast(T.nullMene, T.nullWhy, 'bad'); setTimeout(() => startMene(true), 1800); return true; }
  if (f && f.ball.isJack) {
    const d = COURT.circleZ - f.ball.pos.z;
    if (d < 5.6 || d > 10.2) { toast(T.nullMene, T.nullWhy, 'bad'); setTimeout(() => startMene(true), 1500); return true; }
    return false;
  }
  if (f && G.hitInfo && G.hitInfo.other.team !== f.team && !G.hitInfo.other.isJack && f.type === 'shoot') {
    const moved = f.ball.state !== 'dead' && Math.hypot(f.ball.pos.x - G.hitInfo.at.x, f.ball.pos.z - G.hitInfo.at.z) < 0.35;
    if (moved && G.hitInfo.flying) { toast(T.carreau, nameOf(f.team), 'gold'); buzz([30, 40, 60]); if (f.team === 'p') G.stats.carreaux++; Audio.applause(0.8); (f.team === 'p' ? P() : C()).rig.pose('cheer', 6); }
    else toast(T.hit, '', 'info');
  }
  if (f && f.team === 'p' && f.type === 'point' && f.ball.state !== 'dead') {
    const d = Math.hypot(f.ball.pos.x - G.jack.pos.x, f.ball.pos.z - G.jack.pos.z) - R_B - R_J;
    if (G.stats.best === null || d < G.stats.best) G.stats.best = d;
  }
  const hold = updatePoint();
  if (f && !f.ball.isJack) {
    const ch = f.team === 'p' ? P() : C(), other = f.team === 'p' ? C() : P();
    if (f.ball.state === 'dead') ch.rig.pose('sad', 5);
    else if (hold === f.team) { ch.rig.pose('fist', 7); other.rig.pose('think', 3); }
    else ch.rig.pose('think', 3);
  }
  return false;
}
/* quién tiene el punto y a qué distancia: lo más importante para decidir si arrimar o tirar */
function updatePoint() {
  const el = $('#pointInfo'); G.holder = null;
  if (!G.jack) { if (el) el.className = 'p3d-pointinfo'; return null; }
  const bp = bestOf('p'), bc = bestOf('c');
  const w = bp && (!bc || bp.d < bc.d) ? 'p' : bc ? 'c' : null;
  if (!w) { if (el) el.className = 'p3d-pointinfo'; return null; }
  const b = w === 'p' ? bp : bc, cm = Math.max(0, Math.round(b.d * 100));
  G.holder = b.ball;
  if (el) { el.textContent = w === 'p' ? T.youHold(cm) : T.holds(nameOf('c'), cm); el.className = 'p3d-pointinfo show ' + w; }
  return w;
}

/* ---------- fin de mène: medición ---------- */
function endMene() {
  G.phase = 'measure';
  const bp = bestOf('p'), bc = bestOf('c');
  let win = null, pts = 0;
  if (bp && (!bc || bp.d < bc.d)) { win = 'p'; pts = G.balls.filter(b => b.team === 'p' && alive(b) && dist(b) < (bc ? bc.d : Infinity)).length; }
  else if (bc) { win = 'c'; pts = G.balls.filter(b => b.team === 'c' && alive(b) && dist(b) < (bp ? bp.d : Infinity)).length; }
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
  setTimeout(() => {
    if (win) {
      // la partida acaba justo en los puntos elegidos (13 o 7): la última mène suma solo hasta ahí (de 12, con 2 bolas
      // mejor colocadas, 13 y no 14), y el aviso dice lo que sube el marcador
      const suma = Math.min(pts, G.target - G.score[win]);
      G.score[win] += suma; if (win === 'p') G.stats.menes++;
      G.starter = win; updatePips();
      toast(T.meneWon(nameOf(win)), T.scores(nameOf(win), suma), win === 'p' ? 'gold' : 'bad');
      const wc = win === 'p' ? P() : C(), lc = win === 'p' ? C() : P();
      wc.rig.pose('cheer', 6); lc.rig.pose('sad', 5);
      for (const id in CH) if (CH[id].seated) CH[id].rig.pose(Math.random() < 0.6 ? 'sitCheer' : 'sit', 5);
      Audio.applause(win === 'p' ? 1 : 0.4);
    }
    setTimeout(() => {
      for (const id in CH) if (CH[id].seated) CH[id].rig.pose('sit', 3);
      if (G.score.p >= G.target || G.score.c >= G.target) return screenEnd();
      const btn = document.createElement('button');
      btn.className = 'btn btn-primary p3d-next'; btn.dataset.act = 'next'; btn.textContent = T.next;
      ui.appendChild(btn); btn.focus();
      btn.addEventListener('click', () => { btn.remove(); startMene(); });
    }, 1600);
  }, 1300);
}
const dist = (b) => Math.hypot(b.pos.x - G.jack.pos.x, b.pos.z - G.jack.pos.z) - b.r - G.jack.r;

const REC_KEY = 'wp3d_record';
function loadRec() { try { return Object.assign({ played: 0, won: 0, streak: 0, bestStreak: 0, carreaux: 0, bestCm: null }, JSON.parse(localStorage.getItem(REC_KEY) || '{}')); } catch (e) { return { played: 0, won: 0, streak: 0, bestStreak: 0, carreaux: 0, bestCm: null }; } }
function saveRec(r) { try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch (e) {} }
function screenEnd() {
  G.phase = 'end'; keepAwake(false);
  const pw = G.score.p >= G.target, w = pw ? P() : C(), l = pw ? C() : P();
  const rec = loadRec(); let isRecord = false;
  rec.played++; if (pw) { rec.won++; rec.streak++; if (rec.streak > rec.bestStreak) { rec.bestStreak = rec.streak; isRecord = rec.streak > 1; } } else rec.streak = 0;
  rec.carreaux += G.stats.carreaux;
  if (G.stats.best !== null) { const cm = Math.max(0, Math.round(G.stats.best * 100)); if (rec.bestCm === null || cm < rec.bestCm) { isRecord = isRecord || rec.bestCm !== null; rec.bestCm = cm; } }
  saveRec(rec);
  placeChar(w, -0.4, 5.0, 0.3, 'cheer'); placeChar(l, 0.6, 4.7, -0.5, 'sad');
  camTo(V3(0.2, 1.3, 7.6), V3(0, 1.0, 5.0), 1.6, 36);
  if (pw) Audio.applause(1.6); else Audio.ooh();
  const best = G.stats.best === null ? '—' : Math.max(0, Math.round(G.stats.best * 100)) + ' ' + T.cm;
  show(`<section class="p3d-screen p3d-end">
      <div class="p3d-panel p3d-end-box">
        <img src="${PORTRAIT[w.def.id]}" alt="" width="120" height="120">
        <h2>${T.wins(w.def.name)}</h2>
        ${isRecord ? `<p class="p3d-newrec">${T.newRecord}</p>` : ''}
        <p class="p3d-final"><span>${P().def.name}</span><b>${G.score.p}</b><i>–</i><b>${G.score.c}</b><span>${C().def.name}</span></p>
        <div class="p3d-end-stats">
          <div><b>${G.stats.menes}</b><span>${T.statMenes}</span></div>
          <div><b>${G.stats.carreaux}</b><span>${T.statCarreaux}</span></div>
          <div><b>${best}</b><span>${T.statBest}</span></div>
        </div>
        <p class="p3d-rec">${T.record(rec.won, rec.played, rec.bestCm)}${rec.streak > 1 ? ' · ' + T.streak(rec.streak) : ''}</p>
        <div class="p3d-actions">
          <button class="btn btn-primary" data-act="rematch">${T.rematch}</button>
          <button class="btn btn-ghost" data-act="select">${T.change}</button>
          <a class="p3d-link" href="index.html">${T.toBar}</a>
        </div>
      </div>
    </section>`, 'is-end');
  clearBalls();
}

/* ---------- clics de la interfaz ---------- */
ui.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-act]'); if (!t) return;
  Audio.ensure();
  const act = t.dataset.act;
  if (t.classList.contains('p3d-card')) { Audio.ui(); return selectChar(t.dataset.id); }
  if (t.parentElement && t.parentElement.classList.contains('p3d-seg') && t.parentElement.dataset.key) {
    const key = t.parentElement.dataset.key; G[key] = key === 'target' ? Number(t.dataset.v) : t.dataset.v;
    t.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); Audio.ui(); return;
  }
  if (t.dataset.type) return setType(t.dataset.type);
  if (act === 'play') { Audio.ui(); screenSelect(); }
  else if (act === 'how') screenHow();
  else if (act === 'title') screenTitle();
  else if (act === 'pick') { Audio.ui(); screenSetup(); }
  else if (act === 'go') { Audio.ui(); startMatch(); }
  else if (act === 'throw') playerThrow();
  else if (act === 'view') setView(1 - G.view);
  else if (act === 'rematch') startMatch();
  else if (act === 'select') screenSelect();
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
  if (avg > 25 && dprCap > 0.75) {
    dprCap = Math.max(0.75, +(dprCap - 0.25).toFixed(2));
    renderer.setPixelRatio(dprCap); resize(); perf.cool = 1;
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last;
  const dt = Math.min(0.05, ms / 1000); last = now;
  tick(dt);
  renderer.render(scene, camera);
  adaptQuality(ms);
}
function tick(dt) {
  clock += dt;
  if (slowT > 0) { slowT -= dt; timeScale += (0.25 - timeScale) * Math.min(1, dt * 12); }
  else timeScale += (1 - timeScale) * Math.min(1, dt * 4);
  const sdt = dt * timeScale;

  for (const id in CH) if (CH[id].root.visible) CH[id].rig.update(sdt);
  if (G.hand) { G.hand.ch.root.updateMatrixWorld(true); G.hand.ch.j.gripR.getWorldPosition(_v); G.hand.ball.pos.copy(_v); }

  if (G.phase === 'sim') {
    simulate(sdt);
    const f = G.flight;
    if (f) {
      const b = f.ball;
      if (b.state === 'flying') camTo(V3(b.pos.x + 0.9, b.pos.y + 0.75, b.pos.z + 2.3), V3(b.pos.x, b.pos.y * 0.5, b.pos.z - 1.4), 4.5, 48);
      else if (b.state === 'rolling') camTo(V3(b.pos.x + 0.7, 0.85, b.pos.z + 1.55), V3(b.pos.x, 0.05, b.pos.z - 0.3), 3, 44);
    }
    if (!isMoving(G.balls)) {
      G.settleT += dt;
      if (G.settleT > 0.7) {
        G.phase = 'settled';
        const handled = afterSettle();
        if (!handled) setTimeout(() => { if (G.phase === 'settled') nextTurn(); }, G.flight === null && G.balls.length > 1 ? 1150 : 650);
      }
    } else G.settleT = 0;
  }
  // rodadura visible y anillos de equipo
  for (const b of G.balls) {
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if (b.state === 'rolling' && sp > 0.01) { _axis.set(b.vel.z, 0, -b.vel.x).normalize(); b.mesh.rotateOnWorldAxis(_axis, sp * sdt / b.r); }
    else if (b.state === 'flying') b.mesh.rotateX(-sdt * (8 + b.spin * 20));
    if (b.state === 'dead') {
      if (!b.deadMat) { b.mesh.material = b.mesh.material.clone(); b.deadMat = true; }
      b.sink = Math.min(1, b.sink + dt * 0.8); b.mesh.position.y = b.r - b.sink * b.r * 0.4; b.mesh.material.color.lerp(DEAD_COL, Math.min(1, dt * 3));
    }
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
    : (G.jack && ['aim', 'touch', 'cpu', 'throw', 'settled', 'measure'].includes(G.phase) ? G.jack.pos : null);
  for (const id in CH) CH[id].rig.look = CH[id].root.visible ? watching : null;
  // etiquetas de medición
  const labels = $('#labels');
  if (labels && labels.children.length) for (const el of labels.children) {
    _v.copy(el._pos).project(camera);
    el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth}px, ${(-_v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -140%)`;
  }
  Audio.tick(dt);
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
      return loadCharacter(d, (e) => { if (e.total) total[d.id] = e.total; got[d.id] = e.loaded; progress(); }); }));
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
  requestAnimationFrame(frame);
}
init();

// Caché de los modelos y del motor para que la segunda visita cargue al instante (ver /sw.js).
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => { navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url)).catch(() => {}); });
}

// gancho para pruebas automáticas
window.__p3d = { G, CH, camera, cam, touch, touchStop, playerThrow, perf: () => ({ dprCap, wake: !!wakeLock }), advance: (s) => { for (let i = 0; i < s * 60; i++) tick(1 / 60); renderer.render(scene, camera); }, startMatch, selectChar, throwBall: (t, a, p) => throwBall('p', t, a, p), setType, screenSelect, screenSetup };
