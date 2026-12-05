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
  { id: 'juan', name: 'Juan', stats: { prec: 8, fuerza: 7, efecto: 7, temple: 9 }, height: 1.76 },
  { id: 'german', name: 'Germán', stats: { prec: 9, fuerza: 6, efecto: 8, temple: 8 }, height: 1.797 },   // con el tupé (la cabeza, a la misma altura que antes de cambiarle el peinado)
  { id: 'jose', name: 'José', stats: { prec: 7, fuerza: 9, efecto: 6, temple: 8 }, height: 1.75, limp: 'R' },   // cojea un poco de la derecha (LIMP)
  { id: 'pilar', name: 'Pilar', stats: { prec: 9, fuerza: 5, efecto: 7, temple: 10 }, height: 1.531, guest: true },   // jugadora invitada: no es de Woodpetanker's (T.guest)
  { id: 'ramon', name: 'Ramón', stats: { prec: 8, fuerza: 7, efecto: 6, temple: 8 }, height: 1.795 },
  { id: 'elio', name: 'Elio', stats: { prec: 8, fuerza: 7, efecto: 7, temple: 7 }, height: 1.752 },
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
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);

export async function loadCharacter(d, onProgress) {
  const gltf = await gltfLoader.loadAsync(MODELS + d.id + '.glb', onProgress);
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
    if (/high-poly/i.test(m.name)) m.color.setRGB(0.74, 0.6, 0.54);   // ojos castaño oscuro (la textura base tira a rojizo)
    m.metalness = 0;
    m.roughness = /body|skin/i.test(m.name) ? 0.62 : /high-poly/i.test(m.name) ? 0.15 : /teeth/i.test(m.name) ? 0.35 : cut ? 0.75 : 0.88;
    if (/gafas_lente/i.test(m.name)) { m.transparent = true; m.opacity = 0.14; m.depthWrite = false; m.roughness = 0.06; o.castShadow = false; }   // cristal de las gafas de José
    else if (/gafas_montura/i.test(m.name)) m.roughness = 0.32;
    if (d.print && m.name.includes(d.print.shirt)) paintPrint(o, d.print, model);
  });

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
  const ch = { def: d, root, body, j, bones, rest, order, topParentQ, model, proxyRoot, rig: null };
  ch.rig = new Rig(ch);
  return ch;
}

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
const LIMP_OF = { idle: 'stand', hero: 'stand', think: 'stand', cheer: 'stand', fist: 'stand', sad: 'stand',
                  aimP: 'crouch', backP: 'crouch', relP: 'crouch', follP: 'crouch', sit: 'sit', sitCheer: 'sit' };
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
function poseQ(name, limp) {
  const key = limp ? name + '|' + limp : name;
  if (QCACHE[key]) return QCACHE[key];
  const p = P[name], q = {}, j = limp ? limpJoints(p.j, name, limp) : p.j;
  for (const n of JOINTS) { const a = j[n] || [0, 0, 0]; q[n] = new THREE.Quaternion().setFromEuler(_e.set(a[0], a[1], a[2])); }
  return (QCACHE[key] = { y: p.y, q });
}
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

/* Animador: mezcla suave hacia una pose, o reproduce una secuencia con eventos */
class Rig {
  constructor(ch) { this.ch = ch; this.k = (ch.def.height || 1.75) / 1.75; this.limp = ch.def.limp; this.target = poseQ('idle', this.limp); this.y = 0; this.speed = 7; this.seq = null; this.time = Math.random() * 10; this.breath = 1; this.look = null; this.lk = { yaw: 0, pitch: 0 }; }
  pose(name, speed = 7) { this.seq = null; this.target = poseQ(name, this.limp); this.speed = speed; }
  snap(name) { this.pose(name); const t = this.target; for (const n of JOINTS) this.ch.j[n].quaternion.copy(t.q[n]); this.y = t.y; this.ch.body.position.y = this.y * this.k; retarget(this.ch); }
  /* keys: [{t: segundos, p: 'pose', ev?: 'nombre'}] */
  play(keys, onEvent, onEnd) { this.seq = { keys, t: 0, fired: new Set(), onEvent, onEnd, from: this.capture() }; }
  capture() { const q = {}; for (const n of JOINTS) q[n] = this.ch.j[n].quaternion.clone(); return { y: this.y, q }; }
  update(dt) {
    this.time += dt;
    const J = this.ch.j;
    if (this.seq) {
      const s = this.seq; s.t += dt;
      const k = s.keys; let i = 0;
      while (i < k.length - 1 && s.t >= k[i + 1].t) i++;
      for (const key of k) if (key.ev && s.t >= key.t && !s.fired.has(key)) { s.fired.add(key); s.onEvent && s.onEvent(key.ev); }
      const A = i === 0 && s.t < k[0].t ? s.from : poseQ(k[i].p, this.limp);
      const nxt = k[Math.min(i + 1, k.length - 1)];
      const B = poseQ(s.t < k[0].t ? k[0].p : nxt.p, this.limp);
      const t0 = s.t < k[0].t ? 0 : k[i].t, t1 = s.t < k[0].t ? k[0].t : nxt.t;
      const a = t1 > t0 ? ease(Math.min(1, (s.t - t0) / (t1 - t0))) : 1;
      for (const n of JOINTS) J[n].quaternion.slerpQuaternions(A.q[n], B.q[n], a);
      this.y = A.y + (B.y - A.y) * a;
      if (s.t >= k[k.length - 1].t) { const end = s.onEnd; this.target = poseQ(k[k.length - 1].p, this.limp); this.seq = null; end && end(); }
    } else {
      const f = 1 - Math.exp(-this.speed * dt);
      for (const n of JOINTS) J[n].quaternion.slerp(this.target.q[n], f);
      this.y += (this.target.y - this.y) * f;
    }
    // mirada: cuello y cabeza giran hacia el punto de interés (la bola o el boliche), con límites naturales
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
    if (Math.abs(this.lk.yaw) > 1e-3 || Math.abs(this.lk.pitch) > 1e-3) {
      J.chest.rotateY(this.lk.yaw * 0.14); J.neck.rotateY(this.lk.yaw * 0.34); J.head.rotateY(this.lk.yaw * 0.46);
      J.head.rotateX(this.lk.pitch * 0.5);
    }
    // respiración y balanceo
    const br = Math.sin(this.time * 2.1) * 0.018 * this.breath;
    J.chest.rotateX(-br); J.shL.rotateZ(br * 0.6); J.shR.rotateZ(-br * 0.6);
    J.head.rotateY(Math.sin(this.time * 0.6) * 0.02 * this.breath);
    this.ch.body.position.y = (this.y + Math.sin(this.time * 2.1) * 0.003 * this.breath) * this.k;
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
  const cam = new THREE.PerspectiveCamera(22, size.x / size.y, 0.05, 20);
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
