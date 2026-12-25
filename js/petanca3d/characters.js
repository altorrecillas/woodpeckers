/* Jugadores 3D realistas.
   Los modelos (models/*.glb) se generan con MakeHuman (MPFB en Blender): malla humana completa con piel,
   ojos, cejas, pestañas, dientes, pelo y ropa, y el esqueleto «game_engine» de 53 huesos. El script que
   los crea está documentado en el README.
   Las poses se animan en un esqueleto guía invisible (las mismas articulaciones de siempre) y cada fotograma
   se copian, como rotaciones en el espacio del personaje, a los huesos del modelo (retargeting). */
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';

const MODELS = new URL('../../models/', import.meta.url).href;

export const CHARS = [
  { id: 'juan', name: 'Juan', stats: { prec: 8, fuerza: 7, efecto: 7, temple: 9 }, height: 1.76, beardTop: 0.5 },   // (retoques de aspecto: ver «Retoques de textura»)
  { id: 'german', name: 'Germán', stats: { prec: 9, fuerza: 6, efecto: 8, temple: 8 }, height: 1.797, hair: [0.72, 0.72, 0.75] },   // con el tupé (la cabeza, a la misma altura que antes de cambiarle el peinado)
  { id: 'jose', name: 'José', stats: { prec: 7, fuerza: 9, efecto: 6, temple: 8 }, height: 1.75, limp: 'R', beard: { dark: 0.5, chin: 0.9 }, teeth: 0.4 },   // cojea un poco de la derecha (LIMP)
  { id: 'pilar', name: 'Pilar', stats: { prec: 9, fuerza: 5, efecto: 7, temple: 10 }, height: 1.531, guest: true, skin: { sat: 0.72, lift: 0.1 }, hair: [0.66, 0.69, 0.75], teeth: 0.35 },   // jugadora invitada: no es de Woodpetanker's (T.guest)
  { id: 'ramon', name: 'Ramón', stats: { prec: 8, fuerza: 7, efecto: 6, temple: 8 }, height: 1.795 },
  { id: 'elio', name: 'Elio', stats: { prec: 8, fuerza: 7, efecto: 7, temple: 7 }, height: 1.752, teeth: 0.3 },   // teeth: lo que se oscurecieron sus dientes al generar el modelo (teeth_dark en tools/mkchars.py)
  // (desde el 25-12-2026; estaturas y valores de juego, supuestos: no constan)
  { id: 'rafa', name: 'Rafa', stats: { prec: 8, fuerza: 8, efecto: 7, temple: 7 }, height: 1.77 },
  { id: 'juanma', name: 'Juanma', stats: { prec: 7, fuerza: 9, efecto: 6, temple: 8 }, height: 1.76 },
  { id: 'miguel', name: 'Miguel', stats: { prec: 9, fuerza: 6, efecto: 8, temple: 7 }, height: 1.74 },
];

/* esqueleto guía: articulación → hueso del modelo */
const MAP = {
  hips: ['pelvis'], spine: ['spine_01', 'spine_02'], chest: ['spine_03'], neck: ['neck_01'], head: ['head'],
  shL: ['upperarm_l'], elL: ['lowerarm_l'], wrL: ['hand_l'], shR: ['upperarm_r'], elR: ['lowerarm_r'], wrR: ['hand_r'],
  hipL: ['thigh_l'], kneeL: ['calf_l'], ankL: ['foot_l'], hipR: ['thigh_r'], kneeR: ['calf_r'], ankR: ['foot_r'],
};
/* huesos que en el esqueleto guía cuelgan rectos hacia abajo (en el modelo están en pose «A») */
const HANG = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', hand_l: 'middle_01_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r', hand_r: 'middle_01_r',
               thigh_l: 'calf_l', calf_l: 'foot_l', thigh_r: 'calf_r', calf_r: 'foot_r' };
const CUTOUT = /eyebrow|eyelash|short0|bob0|ponytail|braid|long0|afro|high-poly|low-poly|fedora|escudo|patrocin|puntas|barba|pelo_|bufanda/i;   // escudo y patrocinador: los de la sudadera (contorno recortado); puntas y pelo_: el pelo de Germán; barba: la de Juan; bufanda: la de Pilar (los flecos)

function buildProxy(parent) {
  const j = {};
  const J = (name, par, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); par.add(o); j[name] = o; return o; };
  const hips = J('hips', parent, 0, 0.98, 0), spine = J('spine', hips, 0, 0.09, 0), chest = J('chest', spine, 0, 0.17, 0);
  const neck = J('neck', chest, 0, 0.26, 0); J('head', neck, 0, 0.07, 0);
  for (const [s, x] of [['R', -1], ['L', 1]]) {
    const sh = J('sh' + s, chest, x * 0.19, 0.19, 0), el = J('el' + s, sh, 0, -0.285, 0); J('wr' + s, el, 0, -0.255, 0);
    const hp = J('hip' + s, hips, x * 0.09, -0.04, 0), kn = J('knee' + s, hp, 0, -0.43, 0); J('ank' + s, kn, 0, -0.425, 0);
  }
  return j;
}

/* estampado de la camiseta (Juan delante y detrás; Ramón solo detrás): se dibuja sobre su textura, buscando dónde cae el pecho en el mapa UV */
function paintPrint(mesh, pr, model) {
  const map = mesh.material.map; if (!map || !map.image) return;
  const img = map.image, up = img.width <= 1024 ? 2 : 1;      // el estampado, al doble de resolución que la tela
  const W = img.width * up, H = img.height * up;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H);
  const nor = mesh.geometry.attributes.normal, uv = mesh.geometry.attributes.uv;
  // Posiciones en metros. Con los modelos comprimidos (meshopt) la geometría viene cuantizada y, en mallas con
  // esqueleto, la escala para volver a metros va dentro de las matrices de los huesos: en la pose de reposo,
  // hueso.matrixWorld · boneInverse = (matriz del modelo) · (descuantización). Con un modelo sin comprimir es la identidad.
  const src = mesh.geometry.attributes.position, pos = new THREE.BufferAttribute(new Float32Array(src.count * 3), 3), _p = new THREE.Vector3();
  const dq = new THREE.Matrix4();
  if (mesh.isSkinnedMesh && model) {
    model.updateMatrixWorld(true);
    dq.copy(model.matrixWorld).invert().multiply(mesh.skeleton.bones[0].matrixWorld).multiply(mesh.skeleton.boneInverses[0]);
  }
  for (let i = 0; i < src.count; i++) { _p.fromBufferAttribute(src, i).applyMatrix4(dq); pos.setXYZ(i, _p.x, _p.y, _p.z); }
  const box = new THREE.Box3().setFromBufferAttribute(pos), size = box.getSize(new THREE.Vector3());
  const top = box.max.y, cx = (box.min.x + box.max.x) / 2;
  // punto UV exacto de la superficie delantera (o trasera) bajo (x, y): triángulo que lo contiene + baricéntricas
  const idx = mesh.geometry.index ? mesh.geometry.index.array : null;
  const nTri = idx ? idx.length / 3 : pos.count / 3;
  const vi = (t, k) => idx ? idx[t * 3 + k] : t * 3 + k;
  const near = (x, y, front) => {
    let best = null, bz = front ? -1e9 : 1e9;
    for (let t = 0; t < nTri; t++) {
      const a = vi(t, 0), b = vi(t, 1), c = vi(t, 2);
      const ax = pos.getX(a), ay = pos.getY(a), bx = pos.getX(b), by = pos.getY(b), cx_ = pos.getX(c), cy_ = pos.getY(c);
      const d = (by - cy_) * (ax - cx_) + (cx_ - bx) * (ay - cy_);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((by - cy_) * (x - cx_) + (cx_ - bx) * (y - cy_)) / d, l2 = ((cy_ - ay) * (x - cx_) + (ax - cx_) * (y - cy_)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      const nz = nor.getZ(a) * l1 + nor.getZ(b) * l2 + nor.getZ(c) * l3;
      if (front ? nz < 0.3 : nz > -0.3) continue;
      const z = pos.getZ(a) * l1 + pos.getZ(b) * l2 + pos.getZ(c) * l3;
      if (front ? z > bz : z < bz) {
        bz = z;
        best = new THREE.Vector2((uv.getX(a) * l1 + uv.getX(b) * l2 + uv.getX(c) * l3) * W, (uv.getY(a) * l1 + uv.getY(b) * l2 + uv.getY(c) * l3) * H);
      }
    }
    return best;
  };
  // cada letra se coloca por separado con la transformación UV local de su sitio: así no se deforma con la
  // curvatura del pecho ni con las costuras del mapa UV
  const stamp = (text, x, y, front, wM, font) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const full = g.measureText(text).width, k = wM / full, hM = 72 * k;
    let acc = 0;
    for (const ch of text) {
      const cw = g.measureText(ch).width;
      const off = (acc + cw / 2) / full * wM - wM / 2; acc += cw;      // centro de la letra respecto al centro del texto, en m
      if (ch === ' ') continue;
      const px = x + (front ? off : -off);
      const c = near(px, y, front), ex = near(px + (front ? 0.01 : -0.01), y, front), ey = near(px, y + 0.01, front);
      if (!c || !ex || !ey) continue;
      const ux = ex.clone().sub(c).divideScalar(0.01), uy = ey.clone().sub(c).divideScalar(0.01);
      g.save(); g.setTransform(ux.x, ux.y, -uy.x, -uy.y, c.x, c.y);
      if (pr.patch) { g.fillStyle = pr.patch; g.fillRect(-cw * k * 0.62, -hM * 0.8, cw * k * 1.24, hM * 1.6); }
      g.fillStyle = pr.ink; g.scale(k, k); g.fillText(ch, 0, 0);
      g.restore();
    }
  };
  const chestY = top - size.y * 0.2;
  if (pr.front) stamp(pr.front, cx, chestY + (pr.frontUp || 0), true, pr.frontW || 0.075, '900 100px "Bricolage Grotesque", Impact, sans-serif');   // centrado en el pecho
  if (pr.back) stamp(pr.back, cx, chestY - 0.03, false, pr.backW || 0.22, '800 100px "Bricolage Grotesque", Impact, sans-serif');
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  mesh.material.map = t; mesh.material.needsUpdate = true;
}

// Los modelos van comprimidos con meshopt (EXT_meshopt_compression): ~45 % menos de descarga.
/* Retoques de textura al cargar, tras comparar cada modelo con las fotos (12-12-2026). Se pinta sobre una copia de la
   textura; los .glb no se tocan. */
const canvasOf = (map) => { const img = map.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return [cv, g]; };
const texOf = (cv, map) => { const t = new THREE.CanvasTexture(cv); t.flipY = map.flipY; t.colorSpace = map.colorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 4; return t; };
/* Ojos castaño oscuro, como los tienen los seis: la textura los trae ámbar y al sol salían claros, casi verdes. Se
   oscurece solo el iris; las dos pupilas se buscan en la textura (lo negro de cada cuadrante), por si viene girada. */
function darkEyes(mat) {
  const map = mat.map; if (!map || !map.image) return;
  const [cv, g] = canvasOf(map), k = cv.width / 512, w = Math.round(160 * k);
  for (const x0 of [70, 280]) for (const y0 of [70, 280]) {
    const X = Math.round(x0 * k), Y = Math.round(y0 * k), d = g.getImageData(X, Y, w, w).data; let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 90) { const q = i >> 2; sx += q % w; sy += (q / w) | 0; n++; }
    if (n < 200 * k * k) continue;                                   // (en este cuadrante no hay pupila)
    const cx = X + sx / n, cy = Y + sy / n, R = 66 * k, gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    gr.addColorStop(0, '#6e4c36'); gr.addColorStop(0.78, '#6e4c36'); gr.addColorStop(1, '#ffffff');
    g.globalCompositeOperation = 'multiply'; g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
  }
  mat.map = texOf(cv, map); mat.color.setRGB(0.86, 0.83, 0.8);        // (el blanco del ojo, un punto apagado: al sol deslumbraba)
}
/* El tono de la piel (Pilar: la textura, sacada de fotos con luz cálida, salía anaranjada y dura): menos saturada y más clara. */
function toneSkin(mat, cfg) {
  const map = mat.map; if (!map || !map.image) return;
  const [cv, g] = canvasOf(map), im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, s = cfg.sat, l = cfg.lift;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    for (let c = 0; c < 3; c++) { const v = y + (d[i + c] - y) * s; d[i + c] = v + (255 - v) * l; }
  }
  g.putImageData(im, 0, 0); mat.map = texOf(cv, map);
}

/* La barba de José: en las fotos es oscura y cerrada en las mejillas y el bigote, y gris en el mentón; en la textura salía
   gris clara y desvaída. Se oscurece lo que en la cara es pelo (lo gris: poca saturación) y se respeta el mentón. La cara
   ocupa en la textura el recuadro FACE, tumbada: la frente a la izquierda y el mentón a la derecha. */
const FACE = [0.78, 0.36, 0.2, 0.3];                                // x, y, ancho y alto, en fracción de la textura
function toneBeard(mat, cfg, R = FACE) {                            // (R: dónde está la cara en esa textura)
  const map = mat.map; if (!map || !map.image) return;
  const [cv, g] = canvasOf(map), W = cv.width, H = cv.height, x0 = Math.round(R[0] * W), y0 = Math.round(R[1] * H), w = Math.round(R[2] * W), h = Math.round(R[3] * H);
  const im = g.getImageData(x0, y0, w, h), d = im.data, sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), u = x / w, v = y / h;
    let k = mx ? 1 - sm(((mx - mn) / mx - 0.1) / 0.14) : 0;           // cuánto es pelo
    k *= 1 - (1 - sm((u - 0.36) / 0.1)) * (1 - sm((Math.abs(v - 0.5) - 0.2) / 0.08));   // (los ojos y la frente, no)
    k *= sm(Math.min(u, 1 - u, v, 1 - v) / 0.06);                    // (y sin corte en el borde del recuadro)
    if (k < 0.01) { rnd(); continue; }
    const chin = sm(1.3 - Math.hypot((u - 0.84) / 0.13, (v - 0.5) / 0.16));             // 1 en el mentón
    const f = 1 + (cfg.dark + (cfg.chin - cfg.dark) * chin - 1) * k, n = 1 + (rnd() - 0.5) * 0.3 * k;   // (y un grano fino, de pelo)
    d[i] *= f * n; d[i + 1] *= f * n; d[i + 2] *= f * n;
  }
  g.putImageData(im, x0, y0); mat.map = texOf(cv, map);
}
/* La cara, con más detalle. El modelo trae, en el hueco de la textura emisiva de la piel, la cara sola al doble de
   resolución (cara_detalle en tools/mkchars.py: enfocada y con grano fino de piel). Aquí se saca de ese hueco y la piel
   la usa dentro del recuadro FACE, fundida en el borde. Lleva los mismos retoques que la textura de la piel. */
function faceDetail(m, d) {
  const h = { map: m.emissiveMap }; m.emissiveMap = null;
  if (d.skin) toneSkin(h, d.skin);
  if (d.beard) toneBeard(h, d.beard, [0, 0, 1, 1]);
  const map = h.map; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; map.anisotropy = 8;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.faceMap = { value: map }; sh.uniforms.faceRect = { value: new THREE.Vector4(FACE[0], FACE[1], FACE[2], FACE[3]) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D faceMap;\nuniform vec4 faceRect;')
      .replace('#include <map_fragment>', `#include <map_fragment>
	{
		vec2 fuv = ( vMapUv - faceRect.xy ) / faceRect.zw;
		vec2 fe = smoothstep( 0.0, 0.03, fuv ) * smoothstep( 0.0, 0.03, 1.0 - fuv );
		diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * texture2D( faceMap, fuv ).rgb, fe.x * fe.y );
	}`);
  };
  m.customProgramCacheKey = () => 'cara';
}
/* La barba de Juan (pelo por capas, malla aparte): en las fotos es oscura arriba —patillas, mejillas, bigote— y blanca en el
   mentón; el modelo la traía casi toda clara. Se oscurece de la boca hacia arriba con color por vértice. */
function shadeBeard(model, top) {
  const L = []; let y0 = 1e9, y1 = -1e9; const v = new THREE.Vector3();
  model.traverse((o) => {
    if (!o.isSkinnedMesh || !/^barba/i.test(o.material.name)) return;
    const dq = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(o.skeleton.bones[0].matrixWorld).multiply(o.skeleton.boneInverses[0]);
    const src = o.geometry.attributes.position, Y = new Float32Array(src.count);
    for (let i = 0; i < src.count; i++) { Y[i] = v.fromBufferAttribute(src, i).applyMatrix4(dq).y; y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]); }
    L.push([o, Y]);
  });
  for (const [o, Y] of L) {
    const c = new Float32Array(Y.length * 3);
    for (let i = 0; i < Y.length; i++) { let t = ((Y[i] - y0) / (y1 - y0) - 0.42) / 0.3; t = Math.max(0, Math.min(1, t)); c.fill(1 + (top - 1) * t * t * (3 - 2 * t), i * 3, i * 3 + 3); }
    o.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.material.vertexColors = true; o.material.needsUpdate = true;
  }
}

/* La sudadera, por detrás y por abajo. El modelo la ciñe al cuerpo: entre las dos nalgas la tela se hundía (1–3 cm), el
   bajo se metía por debajo, y cada lado seguía a su muslo, así que al agacharse a arrimar los dos lados se separaban y
   se marcaba la raja del culo. Aquí, al cargar el modelo:
   - se rellena ese hueco: la tela va recta de un lado a otro;
   - desde lo más salido hacia abajo cae casi a plomo, como una sudadera holgada, en vez de ceñirse por debajo;
   - la parte baja de la espalda deja de seguir a los muslos: va con la cadera, de una pieza;
   - y se rehacen las normales de la zona, para que la luz tampoco dibuje el pliegue.
   El parche del patrocinador (otra malla, pegada a la espalda) se mueve lo mismo que la tela que tiene debajo.
   Todo en metros del modelo, con él mirando a +Z: la espalda es z negativa. */
function fixSeat(model) {
  let hoodie = null; const patches = [];
  model.traverse((o) => { if (!o.isSkinnedMesh) return; if (o.name === 'sudadera') hoodie = o; else if (o.name === 'patrocinador') patches.push(o); });
  if (!hoodie || !hoodie.geometry.index) return;
  model.updateMatrixWorld(true);
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const v = new THREE.Vector3();
  // posiciones en metros (la geometría viene cuantizada: ver paintPrint) y la matriz para volver a guardarlas
  const metric = (mesh) => {
    const dq = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.skeleton.bones[0].matrixWorld).multiply(mesh.skeleton.boneInverses[0]);
    const src = mesh.geometry.attributes.position, P = new Float32Array(src.count * 3);
    for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i).applyMatrix4(dq); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    return { P, dq, back: dq.clone().invert(), src, n: src.count };
  };
  const H = metric(hoodie), P = H.P, n = H.n;
  let hem = 1e9; for (let i = 0; i < n; i++) if (Math.abs(P[i * 3]) < 0.2) hem = Math.min(hem, P[i * 3 + 1]);
  let zc = 0, nc = 0; for (let i = 0; i < n; i++) if (Math.abs(P[i * 3]) < 0.2 && P[i * 3 + 1] < hem + 0.3) { zc += P[i * 3 + 2]; nc++; }
  zc /= nc;
  // el bajo, por detrás: en el centro la tela se metía entre las nalgas y colgaba más que a los lados. La altura buena es la de los lados
  { const col = new Float32Array(8).fill(1e9);                       // (columnas de 1 cm, de 4 a 12 cm del centro, a cada lado)
    for (let i = 0; i < n; i++) { const ax = Math.abs(P[i * 3]); if (ax >= 0.04 && ax < 0.12 && P[i * 3 + 2] < zc) { const k = Math.floor((ax - 0.04) / 0.01); col[k] = Math.min(col[k], P[i * 3 + 1]); } }
    const ok = [...col].filter((y) => y < 1e8).sort((a, b) => a - b); if (ok.length) hem = ok[Math.min(1, ok.length - 1)]; }   // (de las más bajas: el centro no debe quedar más alto que los lados)
  // el perfil de la espalda, de centímetro en centímetro desde el bajo: lo más salido de toda la rebanada y de los lados
  const NB = 32, zAll = new Float32Array(NB).fill(1e9), zSide = new Float32Array(NB).fill(1e9);
  for (let i = 0; i < n; i++) {
    const ax = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (ax > 0.2 || z > zc || y > hem + 0.32) continue;
    const b0 = Math.round((y - hem) / 0.01);
    for (let b = Math.max(0, b0 - 1); b <= Math.min(NB - 1, b0 + 1); b++) { zAll[b] = Math.min(zAll[b], z); if (ax > 0.045 && ax < 0.125) zSide[b] = Math.min(zSide[b], z); }
  }
  for (let b = 0; b < NB; b++) { if (zAll[b] > 1e8) zAll[b] = b ? zAll[b - 1] : zc; if (zSide[b] > 1e8) zSide[b] = zAll[b]; }
  // (el perfil sale a saltos de algún milímetro de una altura a otra, según dónde caigan los puntos de la malla: se suaviza,
  // o las dos mitades de la sudadera, que se juntan en el centro con puntos a alturas distintas, quedarían a escalón)
  for (const a of [zAll, zSide]) for (let it = 0; it < 6; it++) { let prev = a[0]; for (let b = 1; b < NB - 1; b++) { const cur = a[b]; a[b] = (prev + 2 * cur + a[b + 1]) / 4; prev = cur; } }
  const drop = new Float32Array(NB); let env = 1e9;
  for (let b = 22; b >= 0; b--) { env = Math.min(env, zAll[b]); drop[b] = Math.min(0, env - zAll[b]) * 0.75; }
  const at = (a, y) => { const t = Math.max(0, Math.min(NB - 1.001, (y - hem) / 0.01)), i = Math.floor(t); return a[i] + (a[i + 1] - a[i]) * (t - i); };
  // cuánto se va hacia atrás un punto de la tela (zv: lo que se ve desde atrás en su sitio), y cuánto deja de seguir a los muslos
  const disp = (x, y, z, zv) => {
    const ax = Math.abs(x); if (ax > 0.25 || z > zc || y > hem + 0.3) return 0;
    const fill = Math.min(0, at(zSide, y) - zv) * (1 - sm((ax - 0.04) / 0.055)) * (1 - sm((y - hem - 0.2) / 0.1));
    return fill + at(drop, y) * sm((zc - z) / 0.09) * (1 - sm((ax - 0.2) / 0.05));
  };
  const loose = (x, y, z) => 0.94 * sm((zc - z) / 0.07) * (1 - sm((Math.abs(x) - 0.2) / 0.05)) * (1 - sm((y - hem - 0.18) / 0.08));
  const reweight = (mesh, i, t) => {
    if (t < 0.01) return;
    const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = mesh.skeleton.bones;
    const id = [0, 0, 0, 0], w = [0, 0, 0, 0]; let moved = 0, kp = -1;
    for (let k = 0; k < 4; k++) { id[k] = si.getComponent(i, k); w[k] = sw.getComponent(i, k); if (bones[id[k]].name === 'pelvis' && w[k] > 0) kp = k; }
    const leg = (k) => /^(thigh|calf)_/.test(bones[id[k]].name);
    if (kp < 0) {                                                    // (un punto que solo seguía a las piernas: su mayor parte pasa a la cadera)
      if (t < 0.5) return;
      for (let k = 0; k < 4; k++) if (leg(k) && (kp < 0 || w[k] > w[kp])) kp = k;
      if (kp < 0) return;
      id[kp] = bones.findIndex((b) => b.name === 'pelvis'); if (id[kp] < 0) return;
      si.setComponent(i, kp, id[kp]); si.needsUpdate = true; moved = 1e-9;
    }
    for (let k = 0; k < 4; k++) if (leg(k)) { const m = w[k] * t; w[k] -= m; moved += m; }
    if (!moved) return;
    w[kp] += moved; for (let k = 0; k < 4; k++) sw.setComponent(i, k, w[k]);
    sw.needsUpdate = true;
  };
  const D = new Float32Array(n), DY = new Float32Array(n), nor = hoodie.geometry.attributes.normal;
  /* La tela no es una lámina: tiene grosor (cara de fuera y cara de dentro), son dos mitades que se juntan en el centro
     de la espalda, y abajo lleva el elástico, con la tela metida por dentro; y en el hueco todo eso venía hundido y
     plegado. Si cada punto se llevara por su cuenta al mismo plano, las capas se montarían unas en otras. Así que se
     mira la espalda desde atrás, como en una foto de profundidad (qué es lo primero que se ve en cada milímetro), y
     todo lo que hay en ese milímetro —lo que se ve y lo que queda debajo— se mueve lo mismo: lo que se ve queda liso y
     lo de debajo sigue debajo, en su orden. */
  const idx = hoodie.geometry.index.array, RES = 0.001, X0 = -0.125, Y0 = hem - 0.04, BW = 250, BH = 380;
  // (la foto: en cada milímetro, la z de lo primero que se ve y, si se pide, un valor de los puntos —val— repartido por la cara)
  const raster = (val) => {
    const zb = new Float32Array(BW * BH).fill(1e9), vb = val ? new Float32Array(BW * BH) : null;
    for (let t = 0; t < idx.length; t += 3) {
      const v0 = idx[t], v1 = idx[t + 1], v2 = idx[t + 2], i0 = v0 * 3, i1 = v1 * 3, i2 = v2 * 3;
      if (P[i0 + 2] > zc && P[i1 + 2] > zc && P[i2 + 2] > zc) continue;
      const ax = (P[i0] - X0) / RES, ay = (P[i0 + 1] - Y0) / RES, bx = (P[i1] - X0) / RES, by = (P[i1 + 1] - Y0) / RES, cx = (P[i2] - X0) / RES, cy = (P[i2 + 1] - Y0) / RES;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(BW - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(BH - 1, Math.ceil(Math.max(ay, by, cy)));
      if (x0 > x1 || y0 > y1) continue;
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) continue;
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den, w = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den, q = 1 - u - w;
        if (u < -0.02 || w < -0.02 || q < -0.02) continue;
        const z = u * P[i0 + 2] + w * P[i1 + 2] + q * P[i2 + 2], k = py * BW + px;
        if (z < zb[k]) { zb[k] = z; if (vb) vb[k] = u * val[v0] + w * val[v1] + q * val[v2]; }
      }
    }
    return { zb, vb };
  };
  const zb = raster(null).zb;
  // (lo primero que se ve desde atrás en (x, y); un punto a menos de 2,5 mm de eso es de la superficie que se ve)
  const seen = (x, y, z) => { const px = Math.round((x - X0) / RES), py = Math.round((y - Y0) / RES); if (px < 0 || py < 0 || px >= BW || py >= BH) return z; const v = zb[py * BW + px]; return v > 1e8 || z - v < 0.0025 ? z : v; };
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    D[i] = disp(x, y, z, seen(x, y, z));
    reweight(hoodie, i, z < zc && y < hem + 0.26 ? loose(x, y, z) : 0);
    // (lo que colgaba por debajo del bajo, en el centro, sube a su altura)
    if (z < zc && y < hem) { const up = (hem - y) * (1 - sm((Math.abs(x) - 0.035) / 0.03)); if (up > 2e-4) { DY[i] = up; if (!D[i]) D[i] = -1e-3; } }
  }
  // el parche: cada punto, lo mismo que se ha movido la tela que tiene justo debajo (otra foto, ahora con lo que se mueve cada punto)
  if (patches.length) {
    const vb = raster(D).vb;
    for (const mesh of patches) {
      const M = metric(mesh); let any = false;
      for (let i = 0; i < M.n; i++) {
        const x = M.P[i * 3], y = M.P[i * 3 + 1], z = M.P[i * 3 + 2]; if (y > hem + 0.31 || z > zc) continue;
        const px = Math.round((x - X0) / RES), py = Math.round((y - Y0) / RES), k = py * BW + px;
        const d = px < 0 || py < 0 || px >= BW || py >= BH || zb[k] > 1e8 ? 0 : vb[k];
        if (Math.abs(d) > 1e-4) { v.set(x, y, z + d).applyMatrix4(M.back); M.src.setXYZ(i, v.x, v.y, v.z); any = true; }
        reweight(mesh, i, loose(x, y, z));
      }
      if (any) M.src.needsUpdate = true;
    }
  }
  // la tela, a su sitio, y las normales de lo que se ha movido
  const touched = new Uint8Array(n); let any = false;
  for (let i = 0; i < n; i++) if (Math.abs(D[i]) > 2e-4) { touched[i] = 1; any = true; P[i * 3 + 1] += DY[i]; P[i * 3 + 2] += D[i]; v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(H.back); H.src.setXYZ(i, v.x, v.y, v.z); }
  if (!any) return;
  H.src.needsUpdate = true;
  // (se juntan los puntos repetidos en las costuras del mapa UV: misma posición y misma normal. Los de una arista viva
  // —el canto de la tela en el centro de la espalda, donde se unen las dos mitades— tienen normales distintas y no se juntan)
  const slot = new Map(), acc = [], key = (i) => { const k = Math.round(P[i * 3] * 2e4) + '_' + Math.round(P[i * 3 + 1] * 2e4) + '_' + Math.round(P[i * 3 + 2] * 2e4) + '_' + Math.round(nor.getX(i) * 3) + '_' + Math.round(nor.getY(i) * 3) + '_' + Math.round(nor.getZ(i) * 3); let s = slot.get(k); if (s === undefined) { s = acc.length; slot.set(k, s); acc.push(new THREE.Vector3()); } return s; };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2]; if (!touched[i0] && !touched[i1] && !touched[i2]) continue;
    a.set(P[i0 * 3], P[i0 * 3 + 1], P[i0 * 3 + 2]); b.set(P[i1 * 3], P[i1 * 3 + 1], P[i1 * 3 + 2]); c.set(P[i2 * 3], P[i2 * 3 + 1], P[i2 * 3 + 2]);
    b.sub(a); c.sub(a); b.cross(c);                                  // (sin normalizar: pesa por el área)
    for (const i of [i0, i1, i2]) if (touched[i]) acc[key(i)].add(b);
  }
  const toQ = new THREE.Matrix3().setFromMatrix4(H.dq).transpose();   // normales: de metros al espacio cuantizado
  for (let i = 0; i < n; i++) {
    if (!touched[i]) continue;
    v.copy(acc[key(i)]); if (v.lengthSq() < 1e-16) continue;
    v.applyMatrix3(toQ).normalize();
    if (v.x * nor.getX(i) + v.y * nor.getY(i) + v.z * nor.getZ(i) < 0) continue;   // (una cara del revés: se deja la que tenía)
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  nor.needsUpdate = true;
}

const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);

/* Memoria de texturas en el móvil. Cada jugador trae unas 14 texturas (la piel a 2048, la ropa a 1024): unos 60 MB de
   memoria gráfica cada uno, 550 MB entre los nueve. En un iPhone eso no cabe siempre: cuando el navegador se queda sin
   memoria gráfica, las texturas que no entran se dibujan en negro (jugadores negros) y se pierde el reflejo del cielo
   (bolas negras). En el móvil, todo lo que pasa de 512 puntos se carga a la mitad (la cuarta parte de memoria: el
   juego entero pasa de 577 a 249 MB de texturas); la cara no pierde nada, porque va aparte, en su textura de detalle. Y la copia de trabajo se
   suelta en cuanto la textura está en la tarjeta gráfica. */
function shrinkTextures(model) {
  const seen = new Set();
  model.traverse((o) => {
    for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'bumpMap']) {
      const t = m[k]; if (!t || !t.image || seen.has(t.source)) continue; seen.add(t.source);   // (por imagen: dos texturas pueden compartirla)
      const im = t.image, w = im.width, h = im.height; if (!w || Math.max(w, h) <= 512) continue;
      const cv = document.createElement('canvas'); cv.width = w >> 1; cv.height = h >> 1;
      const g = cv.getContext('2d'); if (!g) continue;
      g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height);
      if (im.close) im.close();
      t.image = cv; t.needsUpdate = true; t.onUpdate = () => { cv.width = cv.height = 0; t.onUpdate = null; };
    }
  });
}
export async function loadCharacter(d, onProgress, light = false) {
  const gltf = await gltfLoader.loadAsync(MODELS + d.id + '.glb', onProgress);
  if (light) shrinkTextures(gltf.scene);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const model = gltf.scene; body.add(model);
  model.updateMatrixWorld(true);
  const raw = new THREE.Box3().setFromObject(model);
  const k = d.height / (raw.max.y - raw.min.y);
  model.scale.setScalar(k); model.position.y = -raw.min.y * k;
  model.updateMatrixWorld(true);

  const bones = {};
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const m = o.material, cut = CUTOUT.test(m.name) || CUTOUT.test(o.name);
    m.transparent = false; m.depthWrite = true; m.side = THREE.FrontSide;
    const capa = /barba_c(\d)/.exec(m.name);                       // barba de Juan y de Germán: pelo por capas; cada capa de fuera se recorta más alto
    m.alphaTest = cut ? (/eyebrow/i.test(m.name) ? 0.3 : /eyelash/i.test(m.name) ? 0.22 : capa ? 0.49 + 0.13 * capa[1] : 0.45) : 0; m.alphaToCoverage = cut;   // pestañas: umbral bajo para que no queden en puntitos
    // la barba y la visera de la gorra plana no dan sombra: el mapa de sombras es grueso y difuminado, y sobre la cara dejaban
    // un cerco gris violáceo (mejillas, ojos) que no está en la textura
    if (/^barba/i.test(m.name) || /gorra_plana_visera/i.test(o.name)) o.castShadow = false;
    if (/high-poly/i.test(m.name)) darkEyes(m);                      // ojos castaño oscuro
    if (d.skin && /body/i.test(m.name)) toneSkin(m, d.skin);
    if (d.beard && /body/i.test(m.name)) toneBeard(m, d.beard);
    if (/body/i.test(m.name) && m.emissiveMap) faceDetail(m, d);
    if (d.hair && /^pelo_/i.test(m.name)) m.color.setRGB(d.hair[0], d.hair[1], d.hair[2]);   // (el pelo de Pilar y de Germán salía más claro que en las fotos)
    // las cejas (las de José, que son una malla aparte): fundidas con la piel en vez de recortadas (salían a trozos), y un pelo por delante de ella
    if (/eyebrow/i.test(m.name)) o.renderOrder = 1;
    m.metalness = 0;
    m.roughness = /body|skin/i.test(m.name) ? 0.62 : /high-poly/i.test(m.name) ? 0.15 : /teeth/i.test(m.name) ? 0.35 : cut ? 0.75 : 0.88;
    if (/gafas_lente/i.test(m.name)) { m.transparent = true; m.opacity = 0.14; m.depthWrite = false; m.roughness = 0.06; o.castShadow = false; o.renderOrder = 2; }   // cristal de las gafas de José
    else if (/gafas_montura/i.test(m.name)) m.roughness = 0.32;
    if (/eyebrow/i.test(m.name)) { m.transparent = true; m.alphaTest = 0.03; m.alphaToCoverage = false; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8; o.castShadow = false;
      // (son pelos sueltos y finos: fundidos quedaban tenues; se les da más cuerpo)
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a = min(1.0, diffuseColor.a * 1.8);\n#include <alphatest_fragment>'); };
      m.customProgramCacheKey = () => 'ceja'; }
    if (d.print && m.name.includes(d.print.shirt)) paintPrint(o, d.print, model);
    if (m.map) m.map.anisotropy = 8;                                 // (la tela y el estampado, nítidos también vistos de refilón)
  });

  fixSeat(model);
  if (d.beardTop) shadeBeard(model, d.beardTop);
  const fingers = relaxHands(bones);
  // reposo de cada hueso en el espacio del modelo
  const rest = {}, order = [];
  const modelQinv = model.getWorldQuaternion(new THREE.Quaternion()).invert();
  model.traverse((o) => { if (o.isBone) order.push(o); });
  for (const b of order) {
    const r = { b, local: b.quaternion.clone(), parent: b.parent && b.parent.isBone ? b.parent.name : null, q0: modelQinv.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())), c: new THREE.Quaternion() };
    if (HANG[b.name] && bones[HANG[b.name]]) {
      b.getWorldPosition(_v1); bones[HANG[b.name]].getWorldPosition(_v2);
      const dir = _v2.sub(_v1).applyQuaternion(modelQinv).normalize();
      r.c.setFromUnitVectors(dir, DOWN);
    }
    rest[b.name] = r;
  }
  const top = order[0];
  const topParentQ = modelQinv.clone().multiply(top.parent.getWorldQuaternion(new THREE.Quaternion()));

  // agarre de la bola: en los nudillos de la mano derecha
  const grip = new THREE.Object3D();
  if (bones.hand_r && bones.middle_01_r) {
    bones.middle_01_r.getWorldPosition(_v2);
    grip.position.copy(bones.hand_r.worldToLocal(_v2.clone())).multiplyScalar(1.08);
    bones.hand_r.add(grip);
  }

  const proxyRoot = new THREE.Group(); body.add(proxyRoot);
  const j = buildProxy(proxyRoot); j.gripR = grip;
  const faces = [], teeth = [];
  model.traverse((o) => { if (!o.isMesh) return; if (o.morphTargetDictionary && o.morphTargetInfluences) faces.push(o); if (d.teeth && /teeth/i.test(o.material.name)) teeth.push(o.material); });
  // las medidas de las piernas, de pie como viene el modelo: para sentarse a la medida (seatFit)
  let leg = null;
  if (bones.thigh_l && bones.calf_l && bones.foot_l && bones.ball_l) {
    model.updateMatrixWorld(true);
    const wp = (n) => bones[n].getWorldPosition(new THREE.Vector3()), h = wp('thigh_l'), kn = wp('calf_l'), an = wp('foot_l'), bl = wp('ball_l');
    leg = { hip: h.y, lt: h.distanceTo(kn), ls: kn.distanceTo(an), ank: an.y, lf: Math.hypot(bl.x - an.x, bl.z - an.z) };
  }
  const ch = { def: d, root, body, j, bones, rest, order, topParentQ, model, proxyRoot, fingers, leg, face: faces.length ? new Face(faces, teeth, d.teeth) : null, rig: null };
  ch.rig = new Rig(ch);
  return ch;
}

const _qa = new THREE.Quaternion();
/* Manos relajadas: en el modelo los dedos vienen rectos, como los de un maniquí. Aquí se recogen un poco hacia la palma
   (más el meñique que el índice, como cuelga una mano suelta). El eje de cada falange sale de la propia mano
   (perpendicular al dedo y a la palma). Devuelve, por mano, cada falange con su giro: el animador abre la mano al
   saludar y la cierra un poco más al sujetar la bola (Rig.hands). */
const CURL = { index: [0.2, 0.34, 0.2], middle: [0.28, 0.42, 0.24], ring: [0.36, 0.48, 0.28], pinky: [0.44, 0.54, 0.3], thumb: [0.06, 0.14, 0.18] };
function relaxHands(bones) {
  const wp = (b) => b.getWorldPosition(new THREE.Vector3());
  const out = { l: [], r: [] };
  for (const s of ['l', 'r']) {
    const hand = bones['hand_' + s], i1 = bones['index_01_' + s], p1 = bones['pinky_01_' + s], pelvis = bones.pelvis;
    if (!hand || !i1 || !p1 || !pelvis) continue;
    const h = wp(hand);
    // hacia dónde mira la palma: con los brazos en «A», hacia el cuerpo y hacia abajo
    const palm = wp(i1).sub(h).cross(wp(p1).sub(h)).normalize();
    const inward = new THREE.Vector3(Math.sign(wp(pelvis).x - h.x), -1, 0);
    if (palm.dot(inward) < 0) palm.negate();
    for (const f in CURL) for (let i = 0; i < 3; i++) {
      const b = bones[`${f}_0${i + 1}_${s}`]; if (!b) continue;
      const nxt = bones[`${f}_0${i + 2}_${s}`];
      const dir = nxt ? wp(nxt).sub(wp(b)) : wp(b).sub(wp(b.parent));      // (la última falange: la dirección de la anterior)
      const axis = dir.normalize().cross(palm).normalize();                 // girando sobre este eje, el dedo va hacia la palma
      axis.applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert());
      out[s].push({ b, rest: b.quaternion.clone(), axis, ang: CURL[f][i] * (f === 'thumb' ? 0.5 : 1), thumb: f === 'thumb' });
    }
  }
  for (const s in out) setCurl(out[s], 1);
  return out;
}
// (k = 1: mano suelta; 0: abierta; más de 1: cerrada. El pulgar se cierra la mitad)
function setCurl(fingers, k) { for (const f of fingers) f.b.quaternion.copy(f.rest).multiply(_qa.setFromAxisAngle(f.axis, f.ang * (f.thumb ? 1 + (k - 1) * 0.5 : k))); }

/* copia la pose del esqueleto guía al modelo */
const R = {}, Wm = {};
export function retarget(ch) {
  ch.proxyRoot.updateMatrixWorld(true);
  const inv = ch.proxyRoot.getWorldQuaternion(_q2).invert();
  for (const n in MAP) R[n] = (R[n] || new THREE.Quaternion()).copy(inv).multiply(ch.j[n].getWorldQuaternion(_q));
  for (const b of ch.order) {
    const r = ch.rest[b.name];
    const pw = r.parent ? Wm[r.parent] : ch.topParentQ;
    const w = Wm[b.name] || (Wm[b.name] = new THREE.Quaternion());
    const src = BONE2J[b.name];
    if (src) {
      w.copy(R[src]).multiply(r.c).multiply(r.q0);
      b.quaternion.copy(pw).invert().multiply(w);
    } else {
      w.copy(pw).multiply(r.local);
    }
  }
}
const BONE2J = {}; for (const [j, bs] of Object.entries(MAP)) for (const b of bs) BONE2J[b] = j;

/* ---------- poses (ángulos de Euler en radianes; personaje mirando a +Z) ---------- */
const P = {
  idle:   { y: 0, j: { shL: [0.02, 0, 0.13], shR: [0.02, 0, -0.13], elL: [-0.15, 0, 0], elR: [-0.15, 0, 0], hipL: [0, 0, 0.04], hipR: [0, 0, -0.04] } },
  hero:   { y: 0, j: { shR: [-0.35, 0, -0.35], elR: [-2.15, 0, 0], wrR: [0.2, 0, 0], shL: [0.05, 0, 0.32], elL: [-0.45, 0, 0], spine: [-0.06, 0, 0], head: [-0.12, 0.15, 0], hipL: [0, 0, 0.1], hipR: [0, 0, -0.1] } },
  think:  { y: 0, j: { shR: [-0.45, 0, -0.18], elR: [-2.45, 0.3, 0], shL: [-0.25, 0, 0.3], elL: [-1.3, 0, 0], spine: [0.08, 0, 0], head: [0.18, -0.15, 0] } },
  aimP:   { y: -0.42, j: { hips: [0.05, 0, 0], spine: [0.42, 0, 0], chest: [0.12, 0, 0], neck: [-0.25, 0, 0], head: [-0.32, 0, 0],
            hipL: [-1.3, 0, 0.22], kneeL: [2.05, 0, 0], ankL: [-0.75, 0, 0], hipR: [-1.3, 0, -0.22], kneeR: [2.05, 0, 0], ankR: [-0.75, 0, 0],
            shR: [-0.85, 0, -0.06], elR: [-0.25, 0, 0], wrR: [-0.2, 0, 0], shL: [-0.75, 0, 0.18], elL: [-0.65, 0, 0] } },
  backP:  { y: -0.44, j: { spine: [0.5, 0, 0], chest: [0.14, 0, 0], neck: [-0.28, 0, 0], head: [-0.34, 0, 0], shR: [0.6, 0, -0.06], elR: [-0.12, 0, 0], wrR: [0.3, 0, 0] } },
  relP:   { y: -0.36, j: { spine: [0.3, 0, 0], chest: [0.08, 0, 0], neck: [-0.2, 0, 0], head: [-0.25, 0, 0], shR: [-1.75, 0, -0.06], elR: [-0.08, 0, 0], wrR: [-0.55, 0, 0] } },
  aimS:   { y: -0.06, j: { spine: [0.22, 0, 0], neck: [-0.1, 0, 0], head: [-0.15, 0, 0], hipL: [-0.28, 0, 0.08], kneeL: [0.38, 0, 0], ankL: [-0.1, 0, 0],
            hipR: [0.18, 0, -0.08], kneeR: [0.3, 0, 0], ankR: [-0.48, 0, 0], shR: [-0.45, 0, -0.08], elR: [-0.35, 0, 0], shL: [-0.35, 0, 0.3], elL: [-0.6, 0, 0] } },
  backS:  { y: -0.1, j: { spine: [0.32, 0, 0], shR: [1.45, 0, -0.08], elR: [-0.05, 0, 0], wrR: [0.35, 0, 0], shL: [-0.6, 0, 0.35] } },
  relS:   { y: -0.04, j: { spine: [0.12, 0, 0], shR: [-1.35, 0, -0.08], elR: [-0.05, 0, 0], wrR: [-0.4, 0, 0], hipR: [-0.35, 0, -0.08], kneeR: [0.25, 0, 0], ankR: [0, 0, 0] } },
  cheer:  { y: 0.04, j: { shL: [-2.95, 0, 0.35], shR: [-2.95, 0, -0.35], elL: [-0.3, 0, 0], elR: [-0.3, 0, 0], spine: [-0.14, 0, 0], head: [-0.22, 0, 0] } },
  sit:    { y: -0.42, j: { hipL: [-1.52, 0, 0.08], kneeL: [1.52, 0, 0], hipR: [-1.52, 0, -0.08], kneeR: [1.52, 0, 0], spine: [0.04, 0, 0],
            shL: [-0.45, 0, 0.1], elL: [-0.95, 0, 0], shR: [-0.45, 0, -0.1], elR: [-0.95, 0, 0], head: [0.06, 0, 0] } },
  sad:    { y: 0, j: { shL: [-2.45, 0, 0.85], shR: [-2.45, 0, -0.85], elL: [-2.3, 0, 0], elR: [-2.3, 0, 0], head: [0.42, 0, 0], spine: [0.25, 0, 0] } },
};
// acompañamiento tras soltar, espera mirando la bola y gesto de «¡buena!»
P.follP = { y: -0.24, j: { ...P.aimP.j, hips: [0.02, 0, 0], spine: [0.2, 0, 0], chest: [0.05, 0.12, 0], neck: [-0.18, 0, 0], head: [-0.28, 0, 0],
            hipL: [-0.95, 0, 0.2], kneeL: [1.5, 0, 0], ankL: [-0.55, 0, 0], hipR: [-0.95, 0, -0.2], kneeR: [1.5, 0, 0], ankR: [-0.55, 0, 0],
            shR: [-2.35, 0, -0.12], elR: [-0.3, 0, 0], wrR: [-0.75, 0, 0], shL: [-0.25, 0, 0.38], elL: [-0.5, 0, 0] } };
P.follS = { y: -0.03, j: { ...P.aimS.j, spine: [0.06, 0, 0], chest: [0, 0.22, 0], shR: [-2.2, 0, -0.28], elR: [-0.55, 0, 0], wrR: [-0.6, 0, 0],
            hipR: [-0.5, 0, -0.08], kneeR: [0.55, 0, 0], ankR: [-0.05, 0, 0], hipL: [0.16, 0, 0.08], kneeL: [0.1, 0, 0], shL: [0.4, 0, 0.42], elL: [-0.3, 0, 0] } };
P.watch = { y: -0.03, j: { spine: [0.14, 0, 0], neck: [-0.06, 0, 0], head: [-0.08, 0, 0], shL: [-0.2, 0, 0.16], elL: [-0.75, 0, 0], shR: [-0.2, 0, -0.16], elR: [-0.75, 0, 0],
            hipL: [-0.1, 0, 0.07], kneeL: [0.16, 0, 0], hipR: [-0.1, 0, -0.07], kneeR: [0.16, 0, 0] } };
P.fist = { y: 0.01, j: { shR: [-1.15, 0, -0.32], elR: [-2.25, 0, 0], wrR: [0.2, 0, 0], shL: [0.08, 0, 0.22], elL: [-0.5, 0, 0], spine: [-0.07, 0, 0], chest: [0, -0.12, 0], head: [-0.12, 0, 0] } };
P.sitCheer = { y: -0.42, j: { ...P.sit.j, shL: [-2.9, 0, 0.35], shR: [-2.9, 0, -0.35], elL: [-0.35, 0, 0], elR: [-0.35, 0, 0], head: [-0.15, 0, 0] } };
// los del banco: aplaudir (las manos juntas delante del pecho; el vaivén lo pone el animador) y manos a la cabeza
P.sitClap = { y: -0.42, j: { ...P.sit.j, shL: [-0.42, -0.5, 0.1], elL: [-1.6, 0, 0], shR: [-0.42, 0.5, -0.1], elR: [-1.6, 0, 0], spine: [0.02, 0, 0], head: [-0.05, 0, 0] } };
P.sitSad = { y: -0.42, j: { ...P.sit.j, shL: [-2.45, 0, 0.85], shR: [-2.45, 0, -0.85], elL: [-2.3, 0, 0], elR: [-2.3, 0, 0], spine: [0.16, 0, 0], head: [0.3, 0, 0] } };
// de pie, mirando: aplaudir (como sitClap, sin sentarse)
P.clap = { y: 0, j: { shL: [-0.5, -0.5, 0.1], elL: [-1.55, 0, 0], shR: [-0.5, 0.5, -0.1], elR: [-1.55, 0, 0], spine: [0.03, 0, 0], head: [-0.04, 0, 0] } };
// las poses de lanzamiento heredan de su postura base
for (const [k, base] of [['backP', 'aimP'], ['relP', 'aimP'], ['backS', 'aimS'], ['relS', 'aimS']]) P[k].j = { ...P[base].j, ...P[k].j };

/* Cojera (José, de la pierna derecha: en su foto sentado la lleva estirada): esa rodilla no se dobla del todo, así que
   cambia cómo apoya las piernas. De pie carga el peso en la buena y deja la otra recta, un poco adelantada y con la punta
   hacia fuera; agachado para arrimar la estira hacia delante y a un lado, con el talón en el suelo; sentado la estira.
   En el resto de posturas la rodilla mala no pasa de KNEE_MAX. Se escribe para la derecha; con limp: 'L' se refleja. */
const LIMP = {
  stand:  { hipR: [-0.09, -0.26, -0.07], kneeR: [0.02, 0, 0], ankR: [0.05, 0, 0], hipL: [-0.04, 0, 0.05], kneeL: [0.09, 0, 0], ankL: [-0.04, 0, 0] },
  crouch: { hipR: [-0.62, -0.35, -0.55], kneeR: [0.3, 0, 0], ankR: [0.3, 0, 0] },
  sit:    { hipR: [-1.22, -0.12, -0.14], kneeR: [0.85, 0, 0], ankR: [0.1, 0, 0] },
};
const LIMP_OF = { idle: 'stand', hero: 'stand', think: 'stand', cheer: 'stand', clap: 'stand', fist: 'stand', sad: 'stand',
                  aimP: 'crouch', backP: 'crouch', relP: 'crouch', follP: 'crouch', sit: 'sit', sitCheer: 'sit', sitClap: 'sit', sitSad: 'sit' };
const KNEE_MAX = 0.35;
function limpJoints(j, name, side) {
  const out = { ...j }, o = LIMP[LIMP_OF[name]];
  const sw = (n) => side === 'R' ? n : n.replace(/R$/, '#').replace(/L$/, 'R').replace('#', 'L');
  if (o) for (const [n, a] of Object.entries(o)) out[sw(n)] = side === 'R' ? a : [a[0], -a[1], -a[2]];
  const kn = side === 'R' ? 'kneeR' : 'kneeL';
  if (!o && out[kn] && out[kn][0] > KNEE_MAX) out[kn] = [KNEE_MAX, out[kn][1], out[kn][2]];
  return out;
}
const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'hipL', 'kneeL', 'ankL', 'hipR', 'kneeR', 'ankR'];
const QCACHE = {};
const _e = new THREE.Euler();
// (fit: el ajuste de sentado de ese jugador, seatFit; solo cuenta en las posturas de sentado)
function poseQ(name, limp, fit) {
  if (fit && !/^sit/.test(name)) fit = null;
  const key = (limp ? name + '|' + limp : name) + (fit ? '|' + fit.id : '');
  if (QCACHE[key]) return QCACHE[key];
  const p = P[name], q = {};
  let j = limp ? limpJoints(p.j, name, limp) : p.j;
  if (fit) {
    j = { ...j };
    for (const s of ['L', 'R']) {
      const f = limp === s ? fit.lame : fit.leg;
      for (const [n, v] of [['hip', f.hip], ['knee', f.knee], ['ank', f.ank]]) { const a = j[n + s] || [0, 0, 0]; j[n + s] = [v, a[1], a[2]]; }
    }
  }
  for (const n of JOINTS) { const a = j[n] || [0, 0, 0]; q[n] = new THREE.Quaternion().setFromEuler(_e.set(a[0], a[1], a[2])); }
  return (QCACHE[key] = { y: fit ? fit.y : p.y, q });
}
/* Sentarse a la medida. La postura de sentado (P.sit) bajaba la cadera lo mismo a todos, en proporción a la estatura, con
   los muslos casi horizontales y las espinillas a plomo. Pero no todos tienen las piernas igual de largas: a Pilar, que
   las tiene cortas, la cadera le quedaba 17 cm por debajo del asiento (los listones le pasaban por encima de los muslos)
   y los pies, hundidos en el suelo; a Germán se le hundían los pies 4 cm y a José, el talón de la pierna estirada, 14.
   Ahora, la primera vez que uno se sienta, se mide (con el modelo ya sentado) cuánto hay de la articulación de la cadera
   a la parte de abajo del muslo, y con eso y el largo de sus piernas se calcula:
   - la altura de la cadera: la parte de abajo del muslo, a SEAT_Y (3 cm hundida en los listones, como si cedieran);
   - la inclinación del muslo (a) para que la planta llegue justo al suelo con la espinilla a plomo: con las piernas
     largas, las rodillas quedan algo por encima de la cadera (hasta A_MIN) y, si aún sobra pierna, los pies se
     adelantan (b); con las piernas cortas, el muslo cae hacia la rodilla (hasta A_MAX) y, si aún no llega, apoya las
     puntas (t): es como se sienta en un banco quien no llega bien al suelo;
   - la pierna que no se dobla (cojera): con la rodilla a su ángulo, la inclinación del muslo con la que el talón llega al
     suelo, y la punta del pie hacia arriba.
   Los ángulos son los de P: cadera −π/2 + a, rodilla π/2 − a − b; el pie queda plano si cadera + rodilla + tobillo = 0. */
const SEAT_Y = 0.435, A_MIN = -0.14, A_MAX = 0.26, TOE_UP = 0.27;
const _sv = new THREE.Vector3();
// de la articulación de la cadera a la parte de abajo del muslo (el de la pierna buena), con el modelo sentado
function seatUnder(ch, side) {
  ch.root.updateMatrixWorld(true);
  const bone = ch.bones['thigh_' + side], hip = ch.root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  let min = Infinity;
  ch.model.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const bi = o.skeleton.bones.indexOf(bone), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    if (bi < 0 || !si || !sw) return;
    for (let i = 0, n = si.count; i < n; i++) {
      let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === bi) w += sw.getComponent(i, c);
      if (w < 0.5) continue;
      ch.root.worldToLocal(o.getVertexPosition(i, _sv).applyMatrix4(o.matrixWorld));
      const f = _sv.z - hip.z;                                          // (hacia delante de la cadera)
      if (f > 0.03 && f < 0.15 && _sv.y < min) min = _sv.y;
    }
  });
  return min < Infinity ? hip.y - min : 0.095 * ch.rig.k;
}
function seatFit(ch) {
  const L = ch.leg, limp = ch.def.limp, under = seatUnder(ch, limp === 'L' ? 'r' : 'l');
  const hh = SEAT_Y + under, D = hh - L.ank;                          // la cadera, y de ahí al tobillo con el pie plano en el suelo
  let a = Math.asin(Math.max(-1, Math.min(1, (D - L.ls) / L.lt))), b = 0, t = 0;
  if (a < A_MIN) { a = A_MIN; b = Math.acos(Math.max(0, Math.min(1, (D - L.lt * Math.sin(a)) / L.ls))); }
  else if (a > A_MAX) { a = A_MAX; t = Math.min(0.6, Math.asin(Math.max(0, Math.min(1, (D - L.lt * Math.sin(a) - L.ls) / L.lf)))); }
  const fit = { id: ch.def.id, under, a, b, t, y: (hh - L.hip) / ch.rig.k, leg: { hip: -Math.PI / 2 + a, knee: Math.PI / 2 - a - b, ank: b + t }, lame: null };
  if (limp) {
    // (por bisección: cuanto más cae el muslo, más baja el talón)
    const K = LIMP.sit.kneeR[0], h = (x) => hh - L.lt * Math.sin(x) - L.ls * Math.cos(Math.PI / 2 - x - K) - (L.ank + 0.01);
    let lo = -0.2, hi = 0.7; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (h(m) > 0) lo = m; else hi = m; }
    const x = (lo + hi) / 2;
    fit.lame = { hip: -Math.PI / 2 + x, knee: K, ank: Math.PI / 2 - x - K - TOE_UP };
  }
  return fit;
}
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

/* Animador: mezcla suave hacia una pose, o reproduce una secuencia con eventos.
   La pose (base) se guarda aparte de lo que se le suma en cada fotograma (la mirada, la respiración, el reparto del
   peso…): así lo que se suma no se arrastra de un fotograma al siguiente. Antes se arrastraba, y la respiración, de 1°,
   acababa meciendo el pecho 10° en una pantalla de 60 Hz y 20° en una de 120 Hz (el «balanceo raro» de los jugadores
   esperando); con la mirada pasaba lo mismo.
   Lo que se suma, parado y de pie (cada jugador a su ritmo, para que no se muevan a la vez):
   - respiración: el pecho se abre y el cuello lo compensa (la cabeza no cabecea); inspira más deprisa de lo que espira;
   - el peso pasa de una pierna a otra cada 10 o 15 segundos: la cadera se va hacia la pierna de apoyo y sube de ese
     lado, los hombros lo compensan, la otra rodilla se afloja, y los pies no se mueven del sitio (las piernas giran lo
     justo para que sigan donde estaban);
   - la cabeza: un vaivén muy lento y, de vez en cuando, un vistazo a un lado;
   - los brazos cuelgan (no siguen la inclinación del tronco) y cada uno los lleva un poco a su manera. */
/* ---------- la cara: parpadeo y gestos ----------
   Los modelos traen formas («morph targets», las unidades de expresión de MakeHuman: GESTOS en tools/mkchars.py) en la
   piel y en lo que va pegado a ella (pestañas, cejas, barba, dientes): blink, slit (ojos entornados), wide, smile, open
   (boca abierta), down (comisuras abajo), upper (sube el labio de arriba), browUp, browIn (cejas en pena) y browDown (ceño). Aquí se mezclan en gestos;
   el parpadeo va por su cuenta, cada jugador a su ritmo. */
const GESTO = {
  neutral: {},
  smile: { smile: 0.7, slit: 0.3, browUp: 0.15 },
  joy: { smile: 0.85, upper: 0.65, slit: 0.35, browUp: 0.3 },       // celebrando: sonrisa abierta, enseñando los dientes de arriba
  sad: { down: 0.8, browIn: 0.9, slit: 0.12 },
  focus: { browDown: 0.55, slit: 0.28 },                             // apuntando: ceño y ojos entornados
};
const FORMAS = ['blink', 'slit', 'wide', 'smile', 'open', 'down', 'upper', 'browUp', 'browIn', 'browDown'];
class Face {
  constructor(meshes, teeth = [], dark = 1) {
    this.meshes = meshes; this.w = {}; for (const k of FORMAS) this.w[k] = 0;
    // (a algunos se les oscurecieron los dientes, para que con la boca casi cerrada no asomaran blancos: al sonreír, a la luz, se aclaran)
    this.teeth = teeth; this.boost = 0.7 * Math.pow(1 / dark, 2.2);
    this.goal = GESTO.neutral; this.next = 1 + Math.random() * 4; this.t = 9; this.fixed = null;
  }
  set(name) { this.goal = GESTO[name] || GESTO.neutral; }
  update(dt) {
    const w = this.w, f = Math.min(1, dt * 7);
    for (const k of FORMAS) if (k !== 'blink') w[k] += ((this.goal[k] || 0) - w[k]) * f;
    // parpadeo: cierra en 70 ms, se queda 40 y abre en 150; cada 2–7 s, y a veces dos seguidos
    this.next -= dt; this.t += dt;
    if (this.next <= 0) { this.t = 0; this.next = Math.random() < 0.15 ? 0.32 : 2.2 + Math.random() * 4.8; }
    const t = this.t, b = t < 0.07 ? t / 0.07 : t < 0.11 ? 1 : t < 0.26 ? 1 - (t - 0.11) / 0.15 : 0;
    w.blink = b * b * (3 - 2 * b) * (1 - 0.45 * w.slit + 0.3 * w.wide);   // (con los ojos ya entornados falta menos para cerrarlos)
    const v = this.fixed || w;                                       // (fixed: solo para las pruebas)
    for (const m of this.meshes) { const d = m.morphTargetDictionary, inf = m.morphTargetInfluences; for (const k in d) inf[d[k]] = v[k] || 0; }
    if (this.teeth.length) { const c = 1 + (this.boost - 1) * Math.min(1, Math.max(v.upper || 0, v.open || 0) * 1.6); for (const m of this.teeth) m.color.setScalar(c); }
  }
}

const STAND = new Set(['idle', 'hero', 'think', 'fist', 'watch', 'cheer', 'sad', 'clap']);   // de pie: se reparte el peso
const CALM = new Set(['idle', 'hero', 'think', 'watch', 'sit']);                      // tranquilo: mira a los lados
/* Cambiar de postura con inercia (como en Puños de Barrio). Antes cada articulación iba hacia la postura nueva con un
   fundido exponencial: arrancaba de golpe, a su velocidad máxima, y todas a la vez, como un muñeco. Ahora pasa por dos
   filtros seguidos (un muelle críticamente amortiguado): arranca desde parado, acelera y frena. Y cada parte a su ritmo
   (LAG): la cadera y el tronco van delante, los hombros los siguen, luego los codos y al final las muñecas y la cabeza,
   que es como se mueve un cuerpo. Las piernas y la altura de la cadera van juntas, para que los pies no patinen. */
const LAG = { hips: 1.2, spine: 1.15, chest: 1.05, neck: 0.88, head: 0.78, shL: 0.95, shR: 0.9, elL: 0.8, elR: 0.76, wrL: 0.62, wrR: 0.6 };
const LEG = 0.855;                                                                    // muslo + pierna del esqueleto guía
const AXZ = new THREE.Vector3(0, 0, 1);
const preZ = (o, a) => o.quaternion.premultiply(_qa.setFromAxisAngle(AXZ, a));        // gira en los ejes del padre
class Rig {
  constructor(ch) {
    this.ch = ch; this.k = (ch.def.height || 1.75) / 1.75; this.limp = ch.def.limp;
    this.fit = null;                                                // (el ajuste de sentado: se calcula la primera vez que se sienta, snap)
    this.name = 'idle'; this.target = poseQ('idle', this.limp); this.y = 0; this.speed = 7; this.seq = null;
    this.base = {}; this.mid = {}; for (const n of JOINTS) { this.base[n] = this.target.q[n].clone(); this.mid[n] = this.target.q[n].clone(); }
    this.ym = 0; this.poseT = 9;
    this.time = Math.random() * 60; this.breath = 1; this.look = null; this.lk = { yaw: 0, pitch: 0 };
    const r = Math.random;
    this.tempo = { clap: 2.7 + r() * 0.8, dom: 0.56 + r() * 0.14, pump: 1.9 + r() * 0.6, br: 1.45 + r() * 0.45, sw: 0.4 + r() * 0.2, hd: 0.27 + r() * 0.16, ph: [r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3, r() * 6.3] };
    this.quirk = { elL: -r() * 0.16, elR: -r() * 0.16, shL: (r() - 0.5) * 0.07, shR: (r() - 0.5) * 0.07, tilt: (r() - 0.5) * 0.04 };
    this.stand = 1; this.calm = 1; this.waveT = 9;
    this.hold = false; this.curl = { l: 1, r: 1 };   // hold: lleva la bola en la mano derecha (lo pone el juego)
    this.back = null; this.clapT = 0; this.noT = 9;
    this.gl = { yaw: 0, pitch: 0, ty: 0, tp: 0, next: 1.5 + r() * 5 };
  }
  pose(name, speed = 7) { if (name !== this.name) this.poseT = 0; this.seq = null; this.back = null; this.name = name; this.target = poseQ(name, this.limp, this.fit); this.speed = speed; }
  // un gesto de un rato y vuelta a la postura en que estaba (los del banco: brazos arriba, aplaudir, manos a la cabeza);
  // then: [otro gesto, segundos] para encadenar uno más antes de volver
  react(name, secs, then) { const home = this.back ? this.back.to : this.name; this.pose(name, 6); this.back = { t: secs, to: home, then }; this.clapT = Math.random(); }
  no(secs = 1.3) { this.noT = -secs; }   // negar con la cabeza
  // (la pose tal cual, sin nada sumado: para los retratos y para sentarlos en el banco)
  snap(name) {
    const put = () => {
      this.pose(name); const t = this.target;
      for (const n of JOINTS) { this.base[n].copy(t.q[n]); this.mid[n].copy(t.q[n]); this.ch.j[n].quaternion.copy(t.q[n]); }
      this.y = this.ym = t.y; this.ch.body.position.set(0, this.y * this.k, 0); retarget(this.ch);
    };
    put();
    // (la primera vez que se sienta: con la postura de serie puesta, se mide y se le ajusta: seatFit)
    if (!this.fit && this.ch.leg && /^sit/.test(name)) { this.fit = seatFit(this.ch); put(); }
  }
  /* keys: [{t: segundos, p: 'pose', ev?: 'nombre'}] */
  play(keys, onEvent, onEnd) { this.seq = { keys, t: 0, fired: new Set(), onEvent, onEnd, from: this.capture() }; }
  capture() { const q = {}; for (const n of JOINTS) q[n] = this.base[n].clone(); return { y: this.y, q }; }
  wave() { this.waveT = 0; }   // saludo con la mano (al elegirlo)
  // los dedos: sueltos; la derecha, abierta al saludar o celebrar y más cerrada con la bola
  hands(dt) {
    const F = this.ch.fingers; if (!F) return;
    const up = this.name === 'hero' || this.name === 'cheer' || this.name === 'sitCheer', clap = this.name === 'sitClap' || this.name === 'clap' ? 0.55 : 0;
    const want = { l: clap || (up && this.name !== 'hero' ? 0.25 : 1), r: this.hold ? 1.35 : clap || (up ? 0.25 : this.name === 'fist' ? 2.6 : 1) };
    const f = 1 - Math.exp(-9 * dt);
    for (const s of ['l', 'r']) {
      if (Math.abs(want[s] - this.curl[s]) < 0.004) continue;
      this.curl[s] += (want[s] - this.curl[s]) * f; setCurl(F[s], this.curl[s]);
    }
  }
  update(dt) {
    this.time += dt; this.poseT += dt;
    if (this.back && (this.back.t -= dt) <= 0) { const b = this.back; if (b.then) { this.pose(b.then[0], 6); this.back = { t: b.then[1], to: b.to }; } else this.pose(b.to, 4); }
    const J = this.ch.j, B = this.base, t = this.time, T = this.tempo, A = this.breath;
    // ---- 1. la pose
    if (this.seq) {
      const s = this.seq; s.t += dt;
      const k = s.keys; let i = 0;
      while (i < k.length - 1 && s.t >= k[i + 1].t) i++;
      for (const key of k) if (key.ev && s.t >= key.t && !s.fired.has(key)) { s.fired.add(key); s.onEvent && s.onEvent(key.ev); }
      const P0 = i === 0 && s.t < k[0].t ? s.from : poseQ(k[i].p, this.limp, this.fit);
      const nxt = k[Math.min(i + 1, k.length - 1)];
      const P1 = poseQ(s.t < k[0].t ? k[0].p : nxt.p, this.limp, this.fit);
      const t0 = s.t < k[0].t ? 0 : k[i].t, t1 = s.t < k[0].t ? k[0].t : nxt.t;
      const a = t1 > t0 ? ease(Math.min(1, (s.t - t0) / (t1 - t0))) : 1;
      for (const n of JOINTS) { B[n].slerpQuaternions(P0.q[n], P1.q[n], a); this.mid[n].copy(B[n]); }
      this.y = this.ym = P0.y + (P1.y - P0.y) * a;
      if (s.t >= k[k.length - 1].t) { const end = s.onEnd; this.name = k[k.length - 1].p; this.target = poseQ(this.name, this.limp, this.fit); this.seq = null; end && end(); }
    } else {
      const w = this.speed * 2 * dt, M = this.mid, fl = 1 - Math.exp(-w * 1.2);
      for (const n of JOINTS) { const f = LAG[n] ? 1 - Math.exp(-w * LAG[n]) : fl; M[n].slerp(this.target.q[n], f); B[n].slerp(M[n], f); }
      this.ym += (this.target.y - this.ym) * fl; this.y += (this.ym - this.y) * fl;
    }
    for (const n of JOINTS) J[n].quaternion.copy(B[n]);
    // cuánto de «parado»: de pie y tranquilo se nota más; agachado o lanzando, casi nada
    const e = 1 - Math.exp(-3 * dt), busy = !!this.seq;
    this.stand += ((!busy && STAND.has(this.name) ? 1 : 0) - this.stand) * e;
    this.calm += ((!busy && CALM.has(this.name) ? 1 : 0) - this.calm) * e;

    // ---- 2. la mirada: cuello y cabeza giran hacia el punto de interés (la bola, el boliche o la cámara), con límites
    let ty = 0, tp = 0;
    if (this.look) {
      const l = this.ch.root.worldToLocal(_v1.copy(this.look));
      const yaw = Math.atan2(l.x, l.z);
      if (Math.abs(yaw) < 1.9) {                                   // lo que queda detrás no se mira
        ty = Math.max(-1.05, Math.min(1.05, yaw));
        tp = Math.max(-0.25, Math.min(0.45, Math.atan2(1.5 * this.k + this.ch.body.position.y - l.y, Math.hypot(l.x, l.z)) - 0.2));
      }
    }
    const lf = 1 - Math.exp(-5 * dt);
    this.lk.yaw += (ty - this.lk.yaw) * lf; this.lk.pitch += (tp - this.lk.pitch) * lf;
    // … y, sin nada que mirar, un vistazo a un lado de vez en cuando y un vaivén muy lento
    const g = this.gl;
    if (this.look || this.calm < 0.5) { g.ty = 0; g.tp = 0; g.next = Math.max(g.next, 1.2); }
    else if ((g.next -= dt) <= 0) {
      const away = g.ty === 0 || Math.random() < 0.35;
      g.ty = away ? (Math.random() - 0.5) * 0.55 : 0; g.tp = away ? (Math.random() - 0.35) * 0.1 : 0;
      g.next = away ? 0.9 + Math.random() * 2.2 : 2.5 + Math.random() * 5.5;
    }
    const gf = 1 - Math.exp(-4.5 * dt);
    g.yaw += (g.ty - g.yaw) * gf; g.pitch += (g.tp - g.pitch) * gf;
    const live = this.calm * A;
    const hy = this.lk.yaw + g.yaw * A + (Math.sin(t * T.hd + T.ph[2]) * 0.6 + Math.sin(t * T.hd * 2.3 + T.ph[3]) * 0.4) * 0.03 * live;
    const hp = this.lk.pitch * 0.5 + g.pitch * A + Math.sin(t * T.hd * 1.7 + T.ph[0]) * 0.012 * live;
    J.chest.rotateY(hy * 0.14); J.neck.rotateY(hy * 0.34); J.head.rotateY(hy * 0.46);
    J.head.rotateX(hp); J.head.rotateZ(this.quirk.tilt * live);
    if (this.noT < 0) {                                              // negar con la cabeza: de lado a lado, cada vez menos
      this.noT += dt; const env = Math.min(1, -this.noT * 2.5) * Math.min(1, (this.noT + 9) * 9);
      const a = Math.sin(this.noT * 9.5) * 0.3 * Math.max(0, Math.min(1, env));
      J.neck.rotateY(a * 0.4); J.head.rotateY(a * 0.6); if (this.noT >= 0) this.noT = 9;
    }

    // ---- 3. la respiración
    const ph = t * T.br + T.ph[4], br = (Math.sin(ph) + 0.28 * Math.sin(2 * ph + 0.9)) * 0.8 * A;
    J.chest.rotateX(-0.014 * br); J.spine.rotateX(0.004 * br); J.neck.rotateX(0.008 * br);
    J.shL.rotateZ(0.008 * br); J.shR.rotateZ(-0.008 * br);
    // … y el tronco, que nunca está del todo quieto
    const sway = (Math.sin(t * 0.23 + T.ph[1]) * 0.6 + Math.sin(t * 0.61 + T.ph[3]) * 0.4) * 0.007 * A * (0.35 + 0.65 * this.calm);
    J.spine.rotateX(sway); J.neck.rotateX(-sway * 0.6);

    // ---- 4. de pie: el peso, de una pierna a otra (w > 0: sobre la izquierda, que es la de +x)
    let bx = 0, by = 0;
    if (this.stand > 0.01) {
      const s = this.stand * A, q = this.quirk;
      let w = Math.tanh((Math.sin(t * T.sw + T.ph[0]) * 0.65 + Math.sin(t * T.sw * 0.37 + T.ph[1]) * 0.35) * 2.4);
      if (this.limp) w = (this.limp === 'R' ? 1 : -1) * (0.45 + 0.3 * w);     // el que cojea carga siempre en la pierna buena
      w *= s;
      const dx = w * 0.02, tiltZ = w * 0.022, leg = -Math.asin(dx / LEG);     // cadera 2 cm hacia el apoyo; las piernas, lo justo para que los pies no se muevan
      bx = dx; by = -0.09 * Math.abs(tiltZ);                                   // (la cadera de apoyo, a su altura: ese pie no se despega del suelo)
      J.hips.rotateZ(tiltZ); J.spine.rotateZ(-tiltZ * 0.7); J.chest.rotateZ(-tiltZ * 0.6); J.neck.rotateZ(tiltZ * 0.3);
      preZ(J.hipL, leg - tiltZ); preZ(J.hipR, leg - tiltZ); J.ankL.rotateZ(-leg); J.ankR.rotateZ(-leg);
      // la pierna que no carga se afloja: la rodilla se dobla lo que baja la cadera de ese lado (unos 11°), y el pie sigue plano
      const uR = Math.max(0, w) * 0.096, uL = Math.max(0, -w) * 0.096;
      J.hipR.rotateX(-uR); J.kneeR.rotateX(2 * uR); J.ankR.rotateX(-uR);
      J.hipL.rotateX(-uL); J.kneeL.rotateX(2 * uL); J.ankL.rotateX(-uL);
      // los brazos cuelgan (no siguen al tronco) y se mecen apenas
      J.shL.rotateZ(tiltZ * 0.3); J.shR.rotateZ(tiltZ * 0.3);
      J.shL.rotateX(q.shL * s + Math.sin(t * 0.47 + T.ph[0]) * 0.012 * s); J.shR.rotateX(q.shR * s + Math.sin(t * 0.53 + T.ph[2]) * 0.012 * s);
      J.elL.rotateX(q.elL * s); J.elR.rotateX(q.elR * s * (this.name === 'idle' ? 1 : 0.3));
    }
    // ---- 5. los gestos del banco: al aplaudir, las manos se abren y se juntan (el brazo gira sobre sí mismo y el antebrazo
    // va y viene); con los brazos arriba, se agitan un poco
    /* Aplaudir: antes era un vaivén de reloj, las dos manos igual. Ahora las manos se separan, vuelven deprisa, chocan y
       rebotan (la curva tiene un pico en el golpe); una mano manda (la buena hace más recorrido) y la otra casi espera;
       cada uno a su ritmo, que además no es fijo; el pecho y la cabeza dan un golpecito con cada palmada y el cuerpo se
       mece cada dos; empieza cuando las manos ya han llegado delante y se va apagando antes de volver a su postura. */
    if ((this.name === 'sitClap' || this.name === 'clap') && !this.seq) {
      this.clapT += dt * (1 + 0.1 * Math.sin(t * 1.3 + T.ph[1]));
      const left = this.back ? this.back.t : 9, into = Math.max(0, Math.min(1, (this.poseT - 0.22) / 0.3));
      const env = into * into * (3 - 2 * into) * Math.min(1, 0.3 + left / 0.8);
      const ph = this.clapT * T.clap, s = Math.abs(Math.sin(Math.PI * ph));
      const open = Math.pow(s, 0.75) * (0.25 + 0.07 * Math.sin(t * 0.9 + T.ph[2])) * env + 0.05 * (1 - env), hit = Math.pow(1 - s, 6) * env;
      const dR = 2 * T.dom, dL = 2 - dR, rock = Math.sin(Math.PI * ph * 0.5) * env;
      J.shL.rotateY(open * dL); J.shR.rotateY(-open * dR); J.elL.rotateX(open * 0.22 * dL); J.elR.rotateX(open * 0.22 * dR);
      J.shL.rotateX(-0.03 * hit); J.shR.rotateX(-0.03 * hit);
      J.chest.rotateX(0.016 * hit); J.neck.rotateX(0.012 * hit); J.head.rotateX(0.022 * hit); J.head.rotateZ(rock * 0.022); J.spine.rotateZ(rock * 0.012);
    } else if ((this.name === 'sitCheer' || this.name === 'cheer') && !this.seq) {
      /* Brazos arriba: en vez de un temblor, los brazos empujan hacia arriba y recogen, cada uno un poco a destiempo, con
         más fuerza al principio y cada vez menos; el tronco se estira con cada empujón y la cabeza lo acompaña. */
      const pt = this.poseT, en = 0.4 + 0.6 * Math.exp(-pt * 0.7), f = 6.2832 * T.pump;
      const a = Math.sin(pt * f + T.ph[0]), b = Math.sin(pt * f + T.ph[0] + 0.7 + T.ph[1] * 0.12);
      J.shL.rotateX(a * 0.13 * en); J.shR.rotateX(b * 0.13 * en); J.shL.rotateZ(a * 0.05 * en); J.shR.rotateZ(-b * 0.05 * en);
      J.elL.rotateX(-(0.5 - 0.5 * a) * 0.42 * en); J.elR.rotateX(-(0.5 - 0.5 * b) * 0.42 * en);
      J.spine.rotateX(-0.025 * en * (0.5 + 0.5 * a)); J.head.rotateX(-0.035 * en * a); J.chest.rotateZ((a - b) * 0.02 * en);
    }
    // ---- 6. el saludo con la mano (al elegirlo): el antebrazo, de lado a lado, tres veces
    if (this.waveT < 1.5) {
      this.waveT += dt;
      const env = Math.sin(Math.PI * Math.min(1, this.waveT / 1.5)), a = Math.sin(this.waveT * 13.5) * env * this.stand;
      preZ(J.elR, a * 0.26); J.wrR.rotateZ(a * 0.2);
    }
    this.hands(dt);
    const face = this.ch.face;
    if (face) {
      const n = this.name;
      face.set(n === 'cheer' || n === 'sitCheer' ? 'joy' : n === 'fist' || n === 'hero' || n === 'sitClap' || n === 'clap' || this.waveT < 1.5 ? 'smile'
        : n === 'sad' || n === 'sitSad' || this.noT < 0 ? 'sad' : this.hold || this.seq ? 'focus' : 'neutral');
      face.update(dt);
    }
    this.ch.body.position.set(bx * this.k, (this.y + by) * this.k, 0);   // (sin subir y bajar con la respiración: los pies, en el suelo)
    retarget(this.ch);
  }
}

/* ---------- retratos para la pantalla de selección ----------
   Se renderizan con el mismo renderer del juego (sin crear otro contexto WebGL) y se copian a una imagen. */
export function makePortraits(renderer, chars, env) {
  const out = {};
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2b1f19');
  scene.environment = env; scene.environmentIntensity = 0.7;
  scene.add(new THREE.HemisphereLight('#fff4e6', '#40302a', 0.9));
  const key = new THREE.DirectionalLight('#ffe2bf', 2.6); key.position.set(-1.2, 2.2, 2.4); scene.add(key);
  const rim = new THREE.DirectionalLight('#9fc4ff', 2.4); rim.position.set(1.6, 1.8, -1.6); scene.add(rim);
  const size = renderer.getSize(new THREE.Vector2());
  const asp = size.x / size.y;   // (con la pantalla en vertical, el ángulo se abre para que el cuadrado del retrato vea lo mismo que en horizontal)
  const cam = new THREE.PerspectiveCamera(asp >= 1 ? 22 : 2 * Math.atan(Math.tan(11 * Math.PI / 180) / asp) * 180 / Math.PI, asp, 0.05, 20);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  for (const ch of chars) {
    const parent = ch.root.parent, vis = ch.root.visible, p = ch.root.position.clone(), ry = ch.root.rotation.y;
    scene.add(ch.root); ch.root.visible = true; ch.root.position.set(0, 0, 0); ch.root.rotation.y = 0;
    ch.rig.snap('idle'); retarget(ch); ch.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); ch.bones.head.getWorldPosition(hp);
    cam.position.set(hp.x - 0.2, hp.y + 0.02, hp.z + 1.05); cam.lookAt(hp.x - 0.02, hp.y - 0.07, hp.z);
    renderer.render(scene, cam);
    const c = renderer.domElement, s = Math.min(c.width, c.height) * 0.9;
    g.clearRect(0, 0, 256, 256);
    g.drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, 256, 256);
    out[ch.def.id] = cv.toDataURL('image/jpeg', 0.88);
    if (parent) parent.add(ch.root); else scene.remove(ch.root);
    ch.root.visible = vis; ch.root.position.copy(p); ch.root.rotation.y = ry;
  }
  return out;
}
