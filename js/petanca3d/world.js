/* Escenario: la pista de petanca de Woodpecker's (modelada a partir de las fotos) */
import * as THREE from '../vendor/three.module.min.js';
import { COURT } from './physics.js?v=2';   // (el mismo ?v= que en main.js)

const IMG = new URL('../../img/petanca3d/', import.meta.url).href;
const loader = new THREE.TextureLoader();

function rng(seed) { let s = seed % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// (cada imagen se descarga y se sube a la gráfica una sola vez, aunque la usen varios materiales con repeticiones distintas)
const _fotos = {};
function photoTex(name, rx, ry, mirrored = true) {
  const f = _fotos[name] || (_fotos[name] = { hijas: [], lista: false });
  if (!f.base) f.base = loader.load(IMG + name, () => { f.lista = true; for (const h of f.hijas) h.needsUpdate = true; });
  const t = f.base.clone(); f.hijas.push(t); if (f.lista) t.needsUpdate = true;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
// textura que no es de color (relieve, manchas)
function dataTex(name, rx = 1, ry = 1) { const t = photoTex(name, rx, ry, false); t.colorSpace = THREE.NoColorSpace; return t; }
const DORADA = new THREE.Color(1.16, 1.0, 0.75);   // (la foto de la grava salió gris: así tiene el tono de la pista al sol)
function speckle(g, w, h, base, cols, n, seed, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.globalAlpha = 0.25 + r() * 0.6; const s = size * (0.5 + r()); g.fillRect(r() * w, r() * h, s, s); }
  g.globalAlpha = 1;
}
// manchas suaves, claras y oscuras: el desgaste de un revoco o un hormigón (en vez del punteado, que de cerca parecía ruido)
function mottle(g, w, h, r, n, rad, a) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = rad * (0.5 + r()), d = r() < 0.5 ? '0,0,0' : '255,255,255';
    const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${d},${a})`); gr.addColorStop(1, `rgba(${d},0)`);
    g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
}
// un grano fino por encima (poros, arena)
function grain(g, w, h, r, n, a) {
  for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); }
}
/* La grava, de cerca. La foto de la grava da 2 mm por punto y con la cámara baja (la tirada, vista desde detrás del
   jugador) el suelo cercano se veía borroso. Encima va una capa de detalle: piedrecitas dibujadas, a 0,45 mm por punto,
   que se repite cada 46 cm; aclara y oscurece el color de la foto y le añade relieve. Su media es gris neutro, así que
   de lejos (donde el mipmap la promedia) no cambia nada ni hace aguas. */
let _grains = null;
function gravelGrains() {
  if (_grains) return _grains;
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), r = rng(4242);
  g.fillStyle = '#585858'; g.fillRect(0, 0, S, S);                    // el hueco entre piedras, en sombra
  // cada piedra: un polígono irregular, más claro por donde le da el sol, con su tono (de gris oscuro a casi blanco) y un filo de sombra
  const stone = (x, y, a, b, rot, v, q) => {
    const c = Math.cos(rot), s = Math.sin(rot), n = q.length;
    g.beginPath();
    for (let k = 0; k < n; k++) { const t = (k / n) * 6.2832, u = Math.cos(t) * a * q[k], w = Math.sin(t) * b * q[k]; g[k ? 'lineTo' : 'moveTo'](x + u * c - w * s, y + u * s + w * c); }
    g.closePath();
    const gr = g.createLinearGradient(x - a, y - a, x + a, y + a);
    gr.addColorStop(0, `rgb(${v + 26},${v + 26},${v + 26})`); gr.addColorStop(1, `rgb(${v - 30},${v - 30},${v - 30})`);
    g.fillStyle = gr; g.fill(); g.lineWidth = 1.1; g.strokeStyle = 'rgba(24,24,24,.6)'; g.stroke();
  };
  for (let i = 0; i < 15000; i++) {                                   // de gruesas a finas: de 8 a 2 mm
    const k = i / 15000, a = (9 - 6.5 * k) * (0.6 + 0.8 * r()), b = a * (0.55 + 0.4 * r()), x = r() * S, y = r() * S, rot = r() * Math.PI, v = (70 + r() * 150) | 0;
    const q = []; for (let j = 6 + ((r() * 3) | 0); j > 0; j--) q.push(0.75 + 0.35 * r());
    for (const dx of x < 20 ? [0, S] : x > S - 20 ? [0, -S] : [0]) for (const dy of y < 20 ? [0, S] : y > S - 20 ? [0, -S] : [0]) stone(x + dx, y + dy, a, b, rot, v, q);   // (sin costura al repetirse)
  }
  const im = g.getImageData(0, 0, S, S), d = im.data; let m = 0;
  for (let i = 0; i < d.length; i += 4) m += d[i];
  m /= d.length / 4;
  for (let i = 0; i < d.length; i += 4) { const v = 128 + (d[i] - m) * 1.1; d[i] = d[i + 1] = d[i + 2] = v; }   // media: gris neutro
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return (_grains = t);
}
// (per: cuántas veces cabe el detalle en una repetición de la textura del material; amount: cuánto cambia el color; bump: cuánto relieve)
// (macro: { map, rep }: una segunda textura, a lo largo y ancho de todo el suelo, con las manchas de la pista de verdad; gris medio = nada)
function addGrains(m, per, amount, bump = 0, macro = null) {
  const tex = gravelGrains();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: tex }; sh.uniforms.detailK = { value: new THREE.Vector3(per, amount, bump) };
    if (macro) { sh.uniforms.macroMap = { value: macro.map }; sh.uniforms.macroRep = { value: macro.rep }; }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D detailMap;\nuniform vec3 detailK;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb *= 1.0 + ( texture2D( detailMap, vMapUv * detailK.x ).r * 2.0 - 1.0 ) * detailK.y;');
    if (macro) sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec3 detailK;', 'uniform vec3 detailK;\nuniform sampler2D macroMap;\nuniform vec2 macroRep;')
      .replace('#include <roughnessmap_fragment>', '\tdiffuseColor.rgb *= texture2D( macroMap, vMapUv / macroRep ).rgb * 1.99;\n#include <roughnessmap_fragment>');
    if (bump) sh.fragmentShader = sh.fragmentShader.replace('#include <bumpmap_pars_fragment>',
      THREE.ShaderChunk.bumpmap_pars_fragment.replace(/texture2D\( bumpMap, ([^)]+) \)\.x/g, '( texture2D( bumpMap, $1 ).x + detailK.z * texture2D( detailMap, ( $1 ) * detailK.x ).r )'));
  };
  m.customProgramCacheKey = () => 'granos' + (bump ? 'R' : '') + (macro ? 'M' : '');
  return m;
}
const mat = (o) => new THREE.MeshStandardMaterial(o);
function box(w, h, d, m, x, y, z, parent, shadow = true) {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  me.position.set(x, y, z); me.castShadow = shadow; me.receiveShadow = true; parent.add(me); return me;
}
function plane(w, d, m, x, z, y = 0, parent) {
  const me = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  me.rotation.x = -Math.PI / 2; me.position.set(x, y, z); me.receiveShadow = true; parent.add(me); return me;
}

/* ---------- cielo ---------- */
function makeSky(sunDir, radius = 400, light = false) {
  const g = new THREE.SphereGeometry(radius, 48, 24);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sunDir }, zen: { value: light ? new THREE.Color('#2f6fd0') : new THREE.Color(0.36, 0.6, 0.89) }, hor: { value: light ? new THREE.Color('#b9d6f3') : new THREE.Color(0.7, 0.85, 0.98) }, gnd: { value: new THREE.Color('#8a7f6c') } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 sunDir, zen, hor, gnd; varying vec3 vD;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a*noise(p); p = p*2.03 + vec2(17., 9.); a *= .5; } return s; }
      void main(){ float h = vD.y; vec3 c = mix(hor, zen, pow(clamp(h,0.,1.), .5));
        float s = max(dot(vD, normalize(sunDir)), 0.);
        if (h > 0.01) {                                              // nubes altas y sueltas, más claras hacia el sol
          vec2 q = vD.xz / (h + .22) * 1.3;
          float cl = smoothstep(.5, .8, fbm(q + vec2(3.1, 1.7))) * smoothstep(.01, .16, h);
          float sh = fbm(q * 2.1 + 5.);
          c = mix(c, mix(vec3(.80,.84,.90), vec3(1.,.985,.96), clamp(sh * 1.25 + s * .3, 0., 1.)), cl * .3);
        }
        c = mix(c, gnd, smoothstep(0., -.08, h));
        c += vec3(1.,.86,.62) * (pow(s, 600.) * 4. + pow(s, 12.) * .18);
        gl_FragColor = vec4(c, 1.); }`,
  });
  const me = new THREE.Mesh(g, m); me.renderOrder = -1; return me;
}

/* ---------- vegetación ---------- */
/* Los pinos (piñoneros: copa ancha y aplanada) y el arbolito. Antes eran bolas de pocas caras, que se veían de cartón.
   Ahora la copa son masas redondeadas con el borde irregular, sombreadas por debajo (color por vértice) y con una textura
   de acículas; el tronco lleva corteza y ramas hasta la copa. El arbolito tiene hojas sueltas (instanciadas). */
let _veg = null;
function veg() {
  if (_veg) return _veg;
  const needles = canvasTex(256, 256, (g, w, h) => {
    const rr = rng(909); g.fillStyle = '#34512b'; g.fillRect(0, 0, w, h);
    const cols = ['#27401f', '#48693a', '#1e3219', '#5a7c42', '#3b5d30', '#6d8a4c'];
    for (let i = 0; i < 9000; i++) {
      const x = rr() * w, y = rr() * h, a = rr() * 6.283, l = 4 + rr() * 8;
      g.strokeStyle = cols[(rr() * cols.length) | 0]; g.globalAlpha = 0.5 + rr() * 0.5; g.lineWidth = 0.8 + rr() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1;
  }, { repeat: true });
  needles.repeat.set(7, 4);
  const bark = canvasTex(128, 256, (g, w, h) => {
    const rr = rng(313); g.fillStyle = '#6b4a36'; g.fillRect(0, 0, w, h);
    const cols = ['#4a3224', '#84604a', '#3a271c', '#9a765c', '#5a3d2c'];
    for (let i = 0; i < 700; i++) {                                   // placas alargadas de corteza, con su grieta oscura
      const x = rr() * w, y = rr() * h, a = 3 + rr() * 6, b = 10 + rr() * 26;
      g.fillStyle = cols[(rr() * cols.length) | 0]; g.globalAlpha = 0.55 + rr() * 0.4; g.fillRect(x, y, a, b);
      g.fillStyle = '#24170f'; g.globalAlpha = 0.5; g.fillRect(x + a, y, 1.2, b);
    }
    g.globalAlpha = 1;
  }, { repeat: true });
  bark.repeat.set(2, 5);
  const tuft = canvasTex(128, 128, (g, w, h) => {                       // un ramillete de acículas, en abanico, con el fondo transparente
    const rr = rng(515), cols = ['#8a9d66', '#a9b981', '#6f854f', '#c0cb98'];
    for (let i = 0; i < 230; i++) {
      const a = rr() * 6.283, l = 24 + rr() * 36, x = w / 2 + (rr() - 0.5) * 26, y = h / 2 + (rr() - 0.5) * 26;
      g.strokeStyle = cols[(rr() * cols.length) | 0]; g.lineWidth = 1.6 + rr(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
  return (_veg = {
    tuft: mat({ map: tuft, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 }),
    leaf: mat({ map: needles, bumpMap: needles, bumpScale: 1.2, roughness: 0.92, vertexColors: true }),
    trunk: mat({ map: bark, bumpMap: bark, bumpScale: 1.5, roughness: 0.95 }),
  });
}
// una masa de copa: esfera con el borde ondulado (la ondulación depende del punto: sin costuras) y oscura por debajo
function canopyBlob(rad, flat, r) {
  const geo = new THREE.SphereGeometry(rad, 22, 14), p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const a = [2.1 + r() * 1.5, 2.3 + r() * 1.5, 1.9 + r() * 1.5], ph = [r() * 6, r() * 6, r() * 6];
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k) / rad, y = p.getY(k) / rad, z = p.getZ(k) / rad;
    const f = 1 + 0.2 * Math.sin(x * a[0] * 2 + ph[0]) * Math.sin(y * a[1] * 2 + ph[1]) * Math.sin(z * a[2] * 2 + ph[2])
                + 0.09 * Math.sin(x * 9.1 + ph[1]) * Math.sin(z * 8.3 + ph[2]) + 0.05 * Math.sin(y * 13 + x * 11 + ph[0]);
    p.setXYZ(k, x * rad * f, y * rad * f * (y < 0 ? flat * 0.6 : flat), z * rad * f);
    const sh = 0.42 + 0.58 * Math.min(1, Math.max(0, y * 0.9 + 0.55)), t = 0.9 + 0.2 * Math.sin(x * 5 + z * 4 + ph[0]);
    col[k * 3] = sh * t; col[k * 3 + 1] = sh; col[k * 3 + 2] = sh * (0.92 + 0.1 * (1 - t));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
}
const _up = new THREE.Vector3(0, 1, 0);
function limb(a, b, r0, r1, m, parent, sides = 7) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const me = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, sides), m);
  me.position.copy(a).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(_up, d.normalize()); me.castShadow = true; parent.add(me); return me;
}
function pine(x, z, s, parent, r) {
  const g = new THREE.Group(), V = veg();
  const h = 7.5 * s, lean = (r() - 0.5) * 0.9 * s, top = new THREE.Vector3(lean, h, (r() - 0.5) * 0.5 * s);
  limb(new THREE.Vector3(0, 0, 0), top, 0.33 * s, 0.17 * s, V.trunk, g, 12);
  const fork = top.clone().multiplyScalar(0.8), NT = 70, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), V.tuft, 9 * NT), o = new THREE.Object3D(), tc = new THREE.Color(), n = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.6, d = i ? (0.9 + r() * 1.7) * s : 0, rad = 1.5 * s * (0.75 + r() * 0.5);
    const c = new THREE.Mesh(canopyBlob(rad, 0.5 + r() * 0.12, r), V.leaf);
    c.position.set(top.x + Math.cos(a) * d, h + (r() - 0.25) * 0.9 * s + (i ? 0 : 0.5 * s), top.z + Math.sin(a) * d);
    c.rotation.y = r() * 6.28; c.castShadow = true; g.add(c); c.updateMatrix();
    const P = c.geometry.attributes.position, Q = c.geometry.attributes.normal;
    for (let k = 0; k < NT; k++) {
      const v = (r() * P.count) | 0; q.fromBufferAttribute(P, v); n.fromBufferAttribute(Q, v).applyEuler(c.rotation);
      o.position.copy(q.applyMatrix4(c.matrix)); o.lookAt(q.x + n.x + (r() - 0.5) * 1.6, q.y + n.y + 0.4, q.z + n.z + (r() - 0.5) * 1.6); o.rotateZ(r() * 6.28);
      o.scale.setScalar((0.55 + r() * 0.5) * s); o.updateMatrix(); im.setMatrixAt(i * NT + k, o.matrix);
      const sh = 0.5 + 0.5 * Math.max(0, Math.min(1, n.y * 0.8 + 0.45)); im.setColorAt(i * NT + k, tc.setRGB(0.62 * sh * (0.85 + r() * 0.3), 0.72 * sh, 0.5 * sh));
    }
    if (i && i % 2) limb(fork, c.position.clone().add(new THREE.Vector3(0, -0.25 * s, 0)), 0.1 * s, 0.045 * s, V.trunk, g, 6);
  }
  im.receiveShadow = true; g.add(im);
  g.position.set(x, 0, z); parent.add(g); return g;
}
function smallTree(x, z, parent, r) {
  const g = new THREE.Group(), V = veg(), tm = mat({ color: '#5e4a3c', roughness: 0.9 });
  limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 1.9, 0), 0.06, 0.04, tm, g, 8);
  const tips = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + r(), tip = new THREE.Vector3(Math.cos(a) * (0.3 + r() * 0.35), 2.5 + r() * 0.8, Math.sin(a) * (0.3 + r() * 0.35));
    limb(new THREE.Vector3(0.03, 1.6 + r() * 0.3, 0), tip, 0.028, 0.008, tm, g, 5); tips.push(tip);
  }
  // hojas de otoño: una a una, con su color, alrededor de las puntas de las ramas
  const lg = new THREE.CircleGeometry(0.05, 5); lg.scale(1.5, 1, 1);
  const N = 1300, im = new THREE.InstancedMesh(lg, mat({ roughness: 0.85, side: THREE.DoubleSide }), N);
  const cols = ['#8a3d22', '#a5522a', '#b8742f', '#6d7a34', '#7a2f1c', '#c08a3a', '#93492b'].map((c) => new THREE.Color(c));
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const t = tips[i % tips.length], u = r() * 6.283, v = Math.acos(2 * r() - 1), d = 0.5 * Math.pow(r(), 0.45);
    o.position.set(t.x * (0.6 + r() * 0.5) + Math.sin(v) * Math.cos(u) * d, t.y - 0.25 + Math.cos(v) * d * 0.9, t.z * (0.6 + r() * 0.5) + Math.sin(v) * Math.sin(u) * d);
    o.rotation.set(r() * 6.28, r() * 6.28, r() * 6.28); o.scale.setScalar(0.7 + r() * 0.8); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    im.setColorAt(i, c.copy(cols[(r() * cols.length) | 0]).multiplyScalar(0.75 + r() * 0.4));
  }
  im.castShadow = true; im.receiveShadow = true; g.add(im);
  g.position.set(x, 0, z); parent.add(g);
}

/* ---------- mobiliario ---------- */
function bench(x, z, rotY, parent) {
  const g = new THREE.Group();
  const wt = photoTex('tablon.webp', 0.8, 0.6), wood = mat({ map: wt, color: '#ffc08a', roughness: 0.7 });
  const iron = mat({ color: '#70757a', roughness: 0.45, metalness: 0.6 });
  for (let i = 0; i < 3; i++) box(1.8, 0.035, 0.11, wood, 0, 0.45, -0.14 + i * 0.13, g);
  for (let i = 0; i < 2; i++) { const b = box(1.8, 0.11, 0.035, wood, 0, 0.62 + i * 0.15, -0.26 - i * 0.02, g); b.rotation.x = -0.18; }
  for (const sx of [-0.75, 0.75]) {
    box(0.05, 0.45, 0.05, iron, sx, 0.225, 0.08, g); box(0.05, 0.8, 0.05, iron, sx, 0.4, -0.24, g).rotation.x = -0.15;
    box(0.05, 0.05, 0.42, iron, sx, 0.43, -0.07, g); box(0.05, 0.05, 0.36, iron, sx, 0.64, 0.02, g);
  }
  g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
}
function bin(x, z, parent) {
  const g = new THREE.Group();
  const m = mat({ color: '#6f7479', roughness: 0.5, metalness: 0.5 });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.6, 20, 1, true), m);
  c.position.y = 0.62; c.castShadow = true; g.add(c);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 24), mat({ color: '#2c2f33', metalness: 0.6, roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.92; g.add(rim);
  box(0.05, 0.95, 0.05, m, 0, 0.47, -0.27, g);
  g.position.set(x, 0, z); parent.add(g);
}
function lamp(x, z, h, parent) {
  const m = mat({ color: '#45484c', roughness: 0.4, metalness: 0.6 });
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, h, 10), m);
  p.position.set(x, h / 2, z); p.castShadow = true; parent.add(p);
  box(0.5, 0.08, 0.18, m, x - 0.2, h, z, parent);
}

/* ---------- edificios ---------- */
/* Fachadas: revoco con manchas suaves y churretones bajo los alféizares; ventanas con hueco en sombra, marco, cristal que
   refleja el cielo, parteluz y persiana a distinta altura; línea de forjado en cada planta y, donde toca, balcón con losa
   y barandilla de barrotes. */
function facadeTex(base, win, cols, rows, seed, balcony) {
  return canvasTex(1024, 1024, (g, w, h) => {
    const rr = rng(seed), cw = w / cols, rh = h / rows;
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    mottle(g, w, h, rr, 160, 70, 0.045); grain(g, w, h, rr, 9000, 0.035);
    const blinds = ['#d9d3c4', '#b9b2a2', '#8f958b', '#c7b99a'];
    for (let j = 0; j < rows; j++) {
      g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(0, j * rh, w, 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, j * rh + 3, w, 2);
      for (let i = 0; i < cols; i++) {
        const x = i * cw + cw * 0.23, y = j * rh + rh * 0.2, ww = cw * 0.54, hh = rh * 0.56;
        const st = g.createLinearGradient(0, y + hh, 0, y + hh + rh * 0.3); st.addColorStop(0, 'rgba(60,50,40,.16)'); st.addColorStop(1, 'rgba(60,50,40,0)');
        g.fillStyle = st; g.fillRect(x + ww * 0.1, y + hh, ww * 0.8, rh * 0.3);
        g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(x - 5, y - 5, ww + 10, hh + 10);
        g.fillStyle = '#ece9e2'; g.fillRect(x - 2, y - 2, ww + 4, hh + 4);
        const gl = g.createLinearGradient(x, y, x + ww, y + hh); gl.addColorStop(0, win); gl.addColorStop(0.5 + rr() * 0.2, '#7d99b6'); gl.addColorStop(1, win);
        g.fillStyle = gl; g.fillRect(x, y, ww, hh);
        if (rr() < 0.4) { g.fillStyle = 'rgba(235,228,210,.35)'; g.fillRect(x + (rr() < 0.5 ? 0 : ww * 0.55), y, ww * 0.45, hh); }   // un visillo
        if (rr() < 0.65) {
          const ph = hh * (0.15 + rr() * 0.8); g.fillStyle = blinds[(rr() * blinds.length) | 0]; g.fillRect(x, y, ww, ph);
          g.fillStyle = 'rgba(0,0,0,.2)'; for (let yy = y + 4; yy < y + ph; yy += 6) g.fillRect(x, yy, ww, 1.5);
        }
        g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(x, y, ww, hh * 0.08); g.fillRect(x, y, ww * 0.05, hh);   // la sombra del hueco
        g.fillStyle = '#ece9e2'; g.fillRect(x + ww / 2 - 2, y, 4, hh);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x - 8, y + hh + 9, ww + 16, 5);
        g.fillStyle = '#dcd8cf'; g.fillRect(x - 9, y + hh + 2, ww + 18, 7);
        if (balcony) {
          const bx = i * cw + cw * 0.1, bw = cw * 0.8, by = y + hh + 8;
          g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(bx, by + 9, bw, 12);
          g.fillStyle = '#cfcac0'; g.fillRect(bx, by, bw, 10);
          g.fillStyle = '#2e3236'; for (let xx = bx + 3; xx < bx + bw; xx += 9) g.fillRect(xx, y + hh * 0.5, 2, by - y - hh * 0.5);
          g.fillRect(bx, y + hh * 0.5 - 3, bw, 4);
        }
      }
    }
  });
}
function building(x, z, w, h, d, tex, parent, rx = 1, ry = 1) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rx, ry);
  const b = box(w, h, d, mat({ map: tex, roughness: 0.85 }), x, h / 2, z, parent, false);
  return b;
}

/* ---------- partículas de polvo ---------- */
function makeDust(parent) {
  const N = 260;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), life = new Float32Array(N), size = new Float32Array(N);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { color: { value: new THREE.Color('#cdb894') } },
    vertexShader: `attribute float aLife; attribute float aSize; varying float vL;
      void main(){ vL = aLife; vec4 mv = modelViewMatrix*vec4(position,1.); gl_PointSize = aSize * (320.0 / -mv.z) * (1.6 - aLife*.6); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 color; varying float vL;
      void main(){ float d = length(gl_PointCoord-.5)*2.; float a = pow(max(1.-d,0.),2.) * vL * .55; if (a < .01) discard; gl_FragColor = vec4(color, a); }`,
  });
  const pts = new THREE.Points(geo, m); pts.frustumCulled = false; parent.add(pts);
  const vel = new Float32Array(N * 3); let head = 0;
  return {
    emit(p, n, f) {
      for (let i = 0; i < n; i++) {
        const k = head++ % N, a = Math.random() * Math.PI * 2, s = (0.3 + Math.random() * 0.9) * f;
        pos[k * 3] = p.x; pos[k * 3 + 1] = 0.03; pos[k * 3 + 2] = p.z;
        vel[k * 3] = Math.cos(a) * s; vel[k * 3 + 1] = (0.4 + Math.random()) * f; vel[k * 3 + 2] = Math.sin(a) * s;
        life[k] = 1; size[k] = 0.05 + Math.random() * 0.08 * (0.5 + f);
      }
    },
    update(dt) {
      for (let k = 0; k < N; k++) {
        if (life[k] <= 0) continue;
        life[k] -= dt * 1.1;
        vel[k * 3 + 1] -= 1.2 * dt; vel[k * 3] *= 0.96; vel[k * 3 + 2] *= 0.96;
        pos[k * 3] += vel[k * 3] * dt; pos[k * 3 + 1] = Math.max(0.01, pos[k * 3 + 1] + vel[k * 3 + 1] * dt); pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
        if (life[k] < 0) life[k] = 0;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.aLife.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;
    },
  };
}

/* =================================================================== */
const SHADE = { x: [-4.6, 8.8], y: [0, 3.6], z: [-10.8, 14.5] };     // el recinto que recibe sombra (m)
export function buildWorld(renderer, quality) {
  const scene = new THREE.Scene();
  const r = rng(20261113);
  const sunDir = new THREE.Vector3(0.55, 0.62, 0.56).normalize();
  const sky = makeSky(sunDir); scene.add(sky);
  scene.fog = new THREE.Fog('#b9d3ec', 35, 160);

  // entorno para los reflejos de las bolas metálicas
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); envScene.add(makeSky(sunDir, 60, true));   // dentro del alcance (far = 100) de la cámara del PMREM
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(50, 32), new THREE.MeshBasicMaterial({ color: '#9b8b6c' }));
  gnd.rotation.x = -Math.PI / 2; gnd.position.y = -1; envScene.add(gnd);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.85;
  pm.dispose();

  // luces
  scene.add(new THREE.HemisphereLight('#d6e7ff', '#9a8463', 0.75));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.9);
  sun.position.copy(sunDir).multiplyScalar(30); sun.target.position.set(0, 0, -1);
  sun.castShadow = true;
  /* El mapa de sombras cubre solo el recinto —la pista, el paseo y el banco, de la pared a la valla (SHADE)— y va alineado
     con la pista: el «arriba» de su cámara es el fondo de la pista, no la vertical, que lo dejaba en diagonal y obligaba a
     cubrir 26 × 30 m. Ahora son unos 12 × 27 m en un mapa el doble de alto que de ancho, y cada punto de sombra mide la
     mitad (en el móvil, 1,3 cm en vez de 2,7). Lo de fuera —la calle, los árboles del fondo— no recibe sombra arrojada. */
  const sc = sun.shadow.camera, inv = new THREE.Matrix4(), bb = new THREE.Box3(), p = new THREE.Vector3();
  sc.up.set(0, 0, -1); sc.position.copy(sun.position); sc.lookAt(sun.target.position); sc.updateMatrixWorld();
  inv.copy(sc.matrixWorld).invert();
  for (const x of SHADE.x) for (const y of SHADE.y) for (const z of SHADE.z) bb.expandByPoint(p.set(x, y, z).applyMatrix4(inv));
  Object.assign(sc, { left: bb.min.x, right: bb.max.x, bottom: bb.min.y, top: bb.max.y, near: 5, far: 70 });
  const sm = Math.min(quality === 'low' ? 1024 : 2048, renderer.capabilities.maxTextureSize >> 1);   // (el alto es el doble: que quepa)
  sun.shadow.mapSize.set(sm, sm * 2);
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  /* ---------- suelos ---------- */
  const W = COURT.halfW, L = COURT.halfL;
  // (los colores y las manchas, medidos en dos fotos de la pista de verdad, del 13-11-2026)
  const around = photoTex('grava.webp', 80 / 1.15, 80 / 1.15);
  plane(80, 80, addGrains(mat({ map: around, roughness: 1, color: DORADA }), 2.5, 0.5), 0, 0, -0.002, scene);

  const courtTex = photoTex('grava.webp', (2 * W) / 1.15, (2 * L) / 1.15);
  const court = plane(2 * W, 2 * L, addGrains(mat({ map: courtTex, bumpMap: courtTex, bumpScale: 0.7, roughness: 1, color: DORADA }), 2.5, 0.6, quality === 'low' ? 0 : 0.7, { map: dataTex('manchas.webp'), rep: courtTex.repeat }), 0, 0, 0.001, scene);
  court.name = 'court';

  // franja de grava izquierda + bordillo + parterre
  const stripTex = photoTex('grava.webp', 1.1 / 1.15, 22 / 1.15);
  plane(1.1, 22, addGrains(mat({ map: stripTex, roughness: 1, color: DORADA }), 2.5, 0.5), -W - 0.62, 1.5, 0.001, scene);
  const curbM = mat({ color: '#b9b8b2', roughness: 0.8 });
  box(0.14, 0.13, 22, curbM, -W - 1.25, 0.065, 1.5, scene);
  plane(0.55, 22, mat({ color: '#3a3226', roughness: 1 }), -W - 1.6, 1.5, 0.003, scene);
  // hierba del parterre (instanciada)
  {
    // briznas finas y curvadas, cada una con su verde (antes eran conos de un solo color, muy vivos)
    const geo = new THREE.PlaneGeometry(0.016, 0.2, 1, 3); geo.translate(0, 0.1, 0);
    const gp = geo.attributes.position;
    for (let k = 0; k < gp.count; k++) { const t = gp.getY(k) / 0.2; gp.setX(k, gp.getX(k) * (1 - t * 0.88)); gp.setZ(k, t * t * 0.06); }
    geo.computeVertexNormals();
    const N = quality === 'low' ? 1800 : 3600, im = new THREE.InstancedMesh(geo, mat({ roughness: 0.85, side: THREE.DoubleSide }), N);
    const cols = ['#3d6a2a', '#4a7a30', '#5b8a3a', '#6b8f3f', '#7d8c46', '#35602a'].map((c) => new THREE.Color(c));
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      o.position.set(-W - 1.36 - r() * 0.48, 0, -9.5 + r() * 22); o.rotation.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5);
      o.scale.set(0.8 + r() * 0.8, 0.5 + r() * 1.3, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, c.copy(cols[(r() * cols.length) | 0]).multiplyScalar(0.8 + r() * 0.35));
    }
    im.receiveShadow = true; scene.add(im);
  }
  // paseo de hormigón a la derecha
  const concrete = canvasTex(512, 512, (g, w, h) => {                 // losas con su junta, manchas y poros
    const rr = rng(11); g.fillStyle = '#bdbab2'; g.fillRect(0, 0, w, h);
    mottle(g, w, h, rr, 90, 80, 0.05); grain(g, w, h, rr, 14000, 0.06);
    g.strokeStyle = 'rgba(40,38,34,.45)'; g.lineWidth = 4; g.strokeRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1.5; g.strokeRect(4, 4, w - 8, h - 8);
  }, { repeat: true });
  concrete.repeat.set(2, 23);
  plane(2.6, 30, mat({ map: concrete, roughness: 0.9 }), 7.3, 0, 0.004, scene);

  /* ---------- bordes de la pista ---------- */
  // (la viga de la foto, vista de frente: una repetición son 3 m × 15 cm)
  const woodSide = photoTex('tablon.webp', (2 * L) / 3, 2.4), woodEnd = photoTex('tablon.webp', (2 * W) / 3, 2.4);
  const sideM = mat({ map: woodSide, bumpMap: woodSide, bumpScale: 1.5, roughness: 0.85 });
  const endM = mat({ map: woodEnd, bumpMap: woodEnd, bumpScale: 1.5, roughness: 0.85 });
  const BH = COURT.boardH, BT = 0.11;
  box(BT, BH + 0.1, 2 * L + 2 * BT, sideM, -W - BT / 2, (BH - 0.1) / 2, 0, scene);
  box(BT, BH + 0.1, 2 * L + 2 * BT, sideM, W + BT / 2, (BH - 0.1) / 2, 0, scene);
  box(2 * W, BH + 0.1, BT, endM, 0, (BH - 0.1) / 2, L + BT / 2, scene);
  // tope del fondo: dos tablones del mismo burdeos que los bordes
  for (const [h, y] of [[0.2, 0.06], [0.2, 0.265]]) box(2 * W + 2 * BT, h, 0.13, endM, 0, y, -L - 0.065, scene);
  // pletinas metálicas
  const galv = mat({ color: '#bfc4c8', roughness: 0.45, metalness: 0.75 });
  for (let z = -L + 1.5; z < L; z += 2.5) {
    for (const sx of [-1, 1]) box(0.012, 0.22, 0.12, galv, sx * (W - 0.006), 0.13, z, scene);
    for (const sx of [-1, 1]) box(BT + 0.03, 0.01, 0.12, galv, sx * (W + BT / 2), BH + 0.005, z, scene);   // (y la que abraza el canto por arriba)
  }
  // círculo de tiro
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.255, 48), mat({ color: '#c8322e', roughness: 0.6 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.006, COURT.circleZ); ring.receiveShadow = true; scene.add(ring);

  /* ---------- muro blanco con hiedra (izquierda) ---------- */
  const wallTex = canvasTex(512, 512, (g, w, h) => {
    const rr = rng(33); g.fillStyle = '#e4e1d8'; g.fillRect(0, 0, w, h); mottle(g, w, h, rr, 120, 70, 0.04); grain(g, w, h, rr, 12000, 0.04);
    g.fillStyle = 'rgba(80,70,60,.18)'; g.fillRect(0, 0, 2, h); g.fillRect(w / 2, 0, 2, h);
    const grd = g.createLinearGradient(0, h * 0.7, 0, h); grd.addColorStop(0, 'rgba(90,80,60,0)'); grd.addColorStop(1, 'rgba(90,80,60,.22)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(55,52,48,${0.03 + rr() * 0.07})`; g.fillRect(rr() * w, 0, 1 + rr() * 3, 12 + rr() * rr() * 170); }
    for (let i = 0; i < 26; i++) {
      const x = rr() * w, y = h - rr() * rr() * 70, n = 9, R = 4 + rr() * 13; g.fillStyle = `rgba(${rr() < 0.5 ? '120,112,98' : '96,104,78'},${0.18 + rr() * 0.3})`; g.beginPath();
      for (let k = 0; k < n; k++) { const t = (k / n) * 6.283, q = R * (0.5 + rr() * 0.8); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(t) * q * 1.5, y + Math.sin(t) * q); } g.fill();
    }
  }, { repeat: true });
  wallTex.repeat.set(7, 1);
  box(0.35, 3.4, 24, mat({ map: wallTex, roughness: 0.92 }), -W - 2.1, 1.7, 1.5, scene);
  // barandilla sobre el muro
  const rail = mat({ color: '#6b7076', roughness: 0.4, metalness: 0.7 });
  box(0.04, 0.04, 24, rail, -W - 2.05, 4.45, 1.5, scene, false);
  for (let z = -10; z < 13; z += 0.3) box(0.02, 1.0, 0.02, rail, -W - 2.05, 3.95, z, scene, false);
  // hiedra
  const ivyTex = canvasTex(512, 1024, (g, w, h) => {
    const rr = rng(77), cols = ['#1f4a1c', '#2a5e24', '#356f2b', '#3f7d33', '#234f20', '#4a8a3a'];
    const leaf = (x, y, s, a) => {                                    // hoja de hiedra: tres lóbulos y su nervio
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = cols[(rr() * cols.length) | 0];
      g.beginPath(); g.moveTo(0, s); g.quadraticCurveTo(-s * 1.2, s * 0.5, -s, -s * 0.3); g.lineTo(-s * 0.4, -s * 0.2); g.lineTo(0, -s);
      g.lineTo(s * 0.4, -s * 0.2); g.lineTo(s, -s * 0.3); g.quadraticCurveTo(s * 1.2, s * 0.5, 0, s); g.fill();
      g.strokeStyle = 'rgba(190,215,150,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, s * 0.8); g.lineTo(0, -s * 0.8); g.stroke();
      g.restore();
    };
    for (let v = 0; v < 7; v++) {
      let x = w * (0.3 + rr() * 0.4), y = h; const tira = (rr() - 0.5) * 26;   // (cada rama se abre hacia un lado)
       const top = h * (0.04 + rr() * 0.3);
      for (let s = 0; s < 90 && y > top; s++) {
        const nx = Math.min(w - 30, Math.max(30, x + tira * (1 - (h - y) / h) + (rr() - 0.5) * 50)), ny = y - 10 - rr() * 10, k = 1 - 0.5 * (h - y) / h;
        g.strokeStyle = '#3a3320'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        for (let l = 0; l < 6; l++) leaf(nx + (rr() - 0.5) * 84 * k, ny + (rr() - 0.5) * 26, (9 + rr() * 15) * k, (rr() - 0.5) * 2.4);
        x = nx; y = ny;
      }
    }
  });
  const ivyM = new THREE.MeshStandardMaterial({ map: ivyTex, transparent: true, alphaTest: 0.35, roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const hgt = 1.1 + r() * r() * 1.9;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(hgt * (0.55 + r() * 0.25), hgt), ivyM);
    p.position.set(-W - 1.92, hgt / 2 + 0.05, -9 + i * 2.4 + r()); p.rotation.y = Math.PI / 2; p.castShadow = true; scene.add(p);
  }

  /* ---------- fondo: muro de piedra, corten, farolas ---------- */
  // (piedra fotografiada, CC0 de Poly Haven, con los colores del muro de verdad; una repetición son 1,85 m)
  const stone = (w, h) => mat({ map: photoTex('muro.webp', w / 1.85, h / 1.85, false), normalMap: dataTex('muro_n.webp', w / 1.85, h / 1.85), normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.95 });
  box(6.4, 2.4, 0.55, stone(6.4, 2.4), -0.9, 1.2, -L - 1.1, scene);
  const pillarM = stone(1.0, 2.9);
  box(1.0, 2.9, 0.9, pillarM, 3.4, 1.45, -L - 1.0, scene);
  box(1.0, 2.9, 0.9, pillarM, 6.0, 1.45, -L - 1.0, scene);
  lamp(2.6, -L - 0.6, 5.2, scene);
  lamp(-0.6, -L - 0.85, 2.9, scene);

  /* ---------- derecha: bancos, papelera, árbol, valla, columpio ---------- */
  bench(3.5, -3.0, -Math.PI / 2 + 0.35, scene);
  bench(3.9, -0.8, -Math.PI / 2 + 0.25, scene);
  bin(4.7, 0.9, scene);
  smallTree(2.95, -6.2, scene, r);
  { // la jardinera de acero, al pie del arbolito
    const cm = mat({ map: photoTex('corten.webp', 0.6, 0.2, false), color: '#c9a39a', roughness: 0.8 });
    for (const [w, d, x, z] of [[1.1, 0.03, 0, 0.55], [1.1, 0.03, 0, -0.55], [0.03, 1.1, 0.55, 0], [0.03, 1.1, -0.55, 0]]) box(w, 0.24, d, cm, 2.95 + x, 0.12, -6.2 + z, scene);
    plane(1.08, 1.08, mat({ color: '#3a3226', roughness: 1 }), 2.95, -6.2, 0.19, scene);
  }
  const fenceM = mat({ color: '#1f4b37', roughness: 0.5, metalness: 0.4 });
  const meshTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#24503b'; g.lineWidth = 3.4;
    for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); }
    for (let j = 0; j <= h; j += 64) { g.beginPath(); g.moveTo(0, j); g.lineTo(w, j); g.stroke(); }
  }, { repeat: true });
  meshTex.repeat.set(12, 1.3);
  const fence = new THREE.Mesh(new THREE.PlaneGeometry(24, 1.6), new THREE.MeshStandardMaterial({ map: meshTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 }));
  fence.position.set(8.7, 0.8, 1); fence.rotation.y = Math.PI / 2; scene.add(fence);
  for (let z = -11; z <= 13; z += 2.4) box(0.06, 1.7, 0.06, fenceM, 8.7, 0.85, z, scene);
  plane(8, 24, mat({ color: '#c9b48c', roughness: 1 }), 13, 1, 0.002, scene);
  { // columpio de muelle naranja
    const g = new THREE.Group(); const o = mat({ color: '#e2632b', roughness: 0.5 });
    const spring = new THREE.Mesh(new THREE.TorusKnotGeometry(0.12, 0.025, 64, 6, 1, 6), mat({ color: '#30343a', metalness: 0.7, roughness: 0.4 }));
    spring.position.y = 0.3; spring.scale.y = 1.6; g.add(spring);
    box(0.7, 0.18, 0.25, o, 0, 0.62, 0, g); box(0.18, 0.4, 0.22, o, 0.3, 0.85, 0, g);
    g.position.set(11, 0, 3); scene.add(g);
  }

  /* ---------- edificios y pinos del fondo ---------- */
  const yellow = facadeTex('#dcbf86', '#4a3226', 3, 3, 41, false);
  building(-11, -9, 11, 8, 9, yellow, scene, 1, 1);
  const roofM = mat({ map: photoTex('tejas.webp', 5.5, 2.6, false), color: '#f0d2b4', roughness: 0.85 });
  for (const s of [-1, 1]) { const rf = box(11.6, 0.18, 5.4, roofM, -11, 8.9, -9 + s * 2.3, scene, false); rf.rotation.x = s * 0.42; }
  const corten = photoTex('corten.webp', 9, 1.6, false);
  const steel = box(28, 4.9, 8, mat({ map: corten, color: '#a87b78', roughness: 0.75, metalness: 0.2 }), 1.5, 2.45, -21, scene, false); steel.receiveShadow = false;   // (queda fuera del mapa de sombras: le llegaría solo un trozo de la del pino)
  building(25, -34, 14, 13, 10, facadeTex('#e7b8b8', '#46515e', 4, 6, 61, true), scene, 2, 2);
  building(40, -30, 14, 14, 10, facadeTex('#b9c6de', '#3d4754', 4, 5, 71, true), scene, 2, 2);
  building(-20, 6, 10, 10, 18, facadeTex('#ead9b5', '#4f4436', 5, 4, 81, true), scene, 2, 2);
  pine(-5.5, -14, 1.1, scene, r); pine(4.5, -13, 1.25, scene, r); pine(12, -7, 0.95, scene, r);
  pine(-14, -2, 1.0, scene, r); pine(16, 15, 0.9, scene, r); pine(-2, -30, 1.4, scene, r);

  const dust = makeDust(scene);
  return { scene, sun, dust, court, update(dt) { dust.update(dt); } };
}
