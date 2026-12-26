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
const DORADA = new THREE.Color(1.12, 0.93, 0.68);   // (la foto de la grava salió gris: así tiene el tono de la pista al sol)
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
// el arbolito, en invierno: sin hojas, con las ramas finas hacia arriba
function bareTree(x, z, parent, r) {
  const g = new THREE.Group(), tm = mat({ color: '#8a7b6c', roughness: 0.9 });
  limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 4.6, 0), 0.05, 0.012, tm, g, 8);
  for (let i = 0; i < 15; i++) {
    const y = 1.9 + i * 0.17, a = i * 2.4 + r(), l = (1.15 - i * 0.055) * (0.8 + r() * 0.4), p = new THREE.Vector3(y * 0.011, y, 0);
    const q = new THREE.Vector3(Math.cos(a) * l * 0.6, y + l * 0.75, Math.sin(a) * l * 0.6); limb(p, q, 0.015, 0.006, tm, g, 5);
    for (let k = 0; k < 3; k++) { const b = p.clone().lerp(q, 0.4 + k * 0.22), d = a + (r() - 0.5) * 2.4; limb(b, new THREE.Vector3(b.x + Math.cos(d) * l * 0.22, b.y + l * 0.3, b.z + Math.sin(d) * l * 0.22), 0.007, 0.003, tm, g, 4); }
  }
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
// la farola del paseo: poste gris, cuello curvado y cabeza ovalada y plana
function lamp(x, z, h, parent, s = 1) {
  const m = mat({ color: '#7b8088', roughness: 0.45, metalness: 0.5 }), V = (a, b) => new THREE.Vector3(x + a * s, b, z);
  limb(V(0, 0), V(0, h * 0.2), 0.085, 0.085, m, parent, 14); limb(V(0, h * 0.2), V(0, h * 0.8), 0.062, 0.055, m, parent, 14);
  const c = new THREE.CatmullRomCurve3([V(0, h * 0.8), V(0, h * 0.86), V(-0.1, h * 0.92), V(-0.12, h)]);
  const t = new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.04, 10), m); t.castShadow = true; parent.add(t);
  const k = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12), mat({ color: '#4d5258', roughness: 0.4, metalness: 0.5 })); k.scale.set(1, 0.16, 0.62); k.position.copy(V(0.05, h + 0.02)); k.castShadow = true; parent.add(k);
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
    const cols = ['#2f5222', '#3a6128', '#47702f', '#557536', '#66743a', '#294c21'].map((c) => new THREE.Color(c));
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      o.position.set(-W - 1.36 - r() * 0.48, 0, -9.5 + r() * 22); o.rotation.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5);
      o.scale.set(0.8 + r() * 0.8, 0.3 + r() * 0.75, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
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
  concrete.repeat.set(1, 9);
  plane(3.1, 34, mat({ map: concrete, color: '#eef0f2', roughness: 0.9 }), 7.05, -1.5, 0.004, scene);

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
  // (el muro de verdad, con su hiedra y su humedad, enderezado de una foto: la imagen va de z = 7,4 a z = −9,9)
  const wallTex = photoTex('muro_blanco.webp', 24 / 17.3, 1); wallTex.offset.x = -6.1 / 17.3;
  box(0.35, 3.4, 24, mat({ map: wallTex, color: '#f4f1ea', roughness: 0.92 }), -W - 2.1, 1.7, 1.5, scene);
  // barandilla sobre el muro
  const rail = mat({ color: '#6b7076', roughness: 0.4, metalness: 0.7 });
  box(0.04, 0.04, 24, rail, -W - 2.05, 4.45, 1.5, scene, false);
  for (let z = -10; z < 13; z += 0.3) box(0.02, 1.0, 0.02, rail, -W - 2.05, 3.95, z, scene, false);
  /* ---------- fondo: muro de piedra, corten, farolas ---------- */
  // (la piedra de verdad, del vídeo; una repetición son 3,4 × 2,5 m. Medidas, calculadas de las fotos)
  const stone = (w, h) => mat({ map: photoTex('piedra_real.webp', w / 3.4, h / 2.5, false), color: '#c4b3a6', normalMap: dataTex('piedra_real_n.webp', w / 3.4, h / 2.5), normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.95 });
  const wz = -L - 1.5;
  box(6.8, 2.4, 0.55, stone(6.8, 2.4), -0.8, 1.2, wz, scene);
  const pillarM = mat({ map: photoTex('pilar.webp', 1, 1, false), color: '#c4b3a6', roughness: 0.95 });
  box(2.6, 3.1, 0.6, pillarM, 3.9, 1.55, wz, scene); box(2.5, 3.1, 0.6, pillarM, 9.85, 1.55, wz, scene);
  lamp(4.7, -L - 0.7, 4.6, scene, -1); lamp(5.3, 11.9, 4.6, scene, 1);
  /* ---------- derecha: bancos, papelera, árbol, valla, columpio ---------- */
  bench(3.5, -3.0, -Math.PI / 2 + 0.35, scene);
  bench(3.9, -0.8, -Math.PI / 2 + 0.25, scene);
  bin(4.7, 0.9, scene);
  bareTree(2.95, -6.2, scene, r);
  { // la jardinera de acero, con sus plantas y los dos tutores del arbolito
    const cm = mat({ map: photoTex('corten.webp', 0.6, 0.2, false), color: '#c9a39a', roughness: 0.8 });
    for (const [w, d, x, z] of [[1.1, 0.03, 0, 1.1], [1.1, 0.03, 0, -1.1], [0.03, 2.2, 0.55, 0], [0.03, 2.2, -0.55, 0]]) box(w, 0.24, d, cm, 2.95 + x, 0.12, -6.2 + z, scene);
    plane(1.08, 2.18, mat({ color: '#2e3a20', roughness: 1 }), 2.95, -6.2, 0.19, scene);
    const st = mat({ color: '#b98a55', roughness: 0.85 }); for (const dz of [-0.3, 0.3]) box(0.07, 1.5, 0.07, st, 2.95, 0.75, -6.2 + dz, scene);
    box(0.03, 0.05, 0.62, mat({ color: '#1c1c1c' }), 2.95, 1.25, -6.2, scene);
    const lg = new THREE.CircleGeometry(0.035, 5), N = 700, im = new THREE.InstancedMesh(lg, mat({ roughness: 0.8, side: THREE.DoubleSide }), N), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const flor = r() < 0.09; o.position.set(2.95 + (r() - 0.5) * 1.05, 0.21 + r() * 0.14 + (flor ? 0.05 : 0), -6.2 + (r() - 0.5) * 2.15); o.rotation.set(-1.57 + (r() - 0.5) * 1.6, r() * 6.28, r() * 6.28);
      o.scale.setScalar(flor ? 0.4 : 0.8 + r() * 0.8); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, flor ? c.set('#eef0e6') : c.setHSL(0.27 + r() * 0.05, 0.35 + r() * 0.2, 0.16 + r() * 0.16));
    }
    im.receiveShadow = true; scene.add(im);
  }
  const fenceM = mat({ color: '#1f4b37', roughness: 0.5, metalness: 0.4 });
  const meshTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#1d4a35'; g.lineWidth = 3;
    for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); }
    for (let j = 0; j <= h; j += 64) { g.beginPath(); g.moveTo(0, j); g.lineTo(w, j); g.stroke(); }
  }, { repeat: true });
  meshTex.repeat.set(48, 2.4);
  const fence = new THREE.Mesh(new THREE.PlaneGeometry(24, 1.6), new THREE.MeshStandardMaterial({ map: meshTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.6 }));
  fence.position.set(8.7, 0.8, 1); fence.rotation.y = Math.PI / 2; scene.add(fence);
  for (let z = -11; z <= 13; z += 2.4) box(0.06, 1.7, 0.06, fenceM, 8.7, 0.85, z, scene);
  { // el parque de los perros: la rueda naranja, la rampa azul, la mesa amarilla y los postes del eslalon
    const g = new THREE.Group(), M = (color) => mat({ color, roughness: 0.55 }), wd = M('#6b4a3a');
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.15, 10, 28), M('#d8432a')); aro.position.set(12.2, 0.85, -3.2); aro.scale.z = 0.35; aro.castShadow = true; g.add(aro);
    for (const dx of [-0.6, 0.6]) box(0.1, 1.3, 0.1, wd, 12.2 + dx, 0.65, -3.2, g);
    const az = M('#1f56b8'), am = M('#e2c437');
    for (const k of [-1, 1]) { const b = box(0.75, 0.05, 1.75, az, 14, 0.72, -0.6 + k * 0.5, g); b.rotation.x = k * 0.98; for (let i = -2; i <= 2; i++) { const l = box(0.7, 0.03, 0.05, am, 0, 0.035, i * 0.32, b); l.castShadow = false; } }
    box(0.95, 0.07, 0.95, am, 11.4, 0.5, 1.2, g); for (const dx of [-0.35, 0.35]) for (const dz of [-0.35, 0.35]) box(0.13, 0.5, 0.13, wd, 11.4 + dx, 0.25, 1.2 + dz, g);
    for (let i = 0; i < 5; i++) { box(0.09, 1.2, 0.09, wd, 14.6, 0.6, 2.4 + i * 0.7, g); box(0.16, 0.04, 0.2, M('#3cbf5c'), 14.6, 1.22, 2.4 + i * 0.7, g).rotation.x = 0.4; }
    scene.add(g);
  }

  /* ---------- lo que rodea la pista: fotos de verdad ---------- */
  /* La panorámica está cosida con cuatro fotos hechas desde el mismo sitio (de pie en la escalera: x −0,37, 2,96 m de alto,
     z 11,3; el 26-12-2026). Va en un cilindro centrado justo ahí, con el cielo recortado (el cielo es el del juego). La imagen
     va de −78° a 142° (0° = el fondo de la pista, hacia la derecha) y de la tangente −0,10 a 0,66 de altura. */
  const foto = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...o });
  {
    const Rp = 38, a0 = -78, a1 = 142, t0 = -0.10, t1 = 0.66, n = 72, pos = [], uv = [], ix = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = THREE.MathUtils.degToRad(a0 + (a1 - a0) * u);
      for (const [t, v] of [[t0, 0], [t1, 1]]) { pos.push(Math.sin(a) * Rp, t * Rp, -Math.cos(a) * Rp); uv.push(u, v); }
      if (i < n) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const t = photoTex('panorama.webp', 1, 1, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const m = new THREE.Mesh(g, foto({ map: t, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, depthWrite: false })); m.position.set(-0.37, 2.96, 11.3); m.renderOrder = -0.5; m.name = 'panorama'; scene.add(m);
  }
  { // la calle, a la altura del borde del muro
    const c = plane(40, 60, mat({ color: '#8c8c8a', roughness: 1 }), -24.4, -8, 3.36, scene); c.receiveShadow = false;
  }
  // el seto: a lo largo del parque y detrás de la escalera
  const seto = (w, h, x, y, z, ry, tono = '#ffffff') => {
    const t = photoTex('seto.webp', w / (2.1 * h), 1); t.wrapT = THREE.ClampToEdgeWrapping;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), foto({ map: t, color: tono, alphaTest: 0.5, side: THREE.DoubleSide })); m.position.set(x, y + h / 2, z); m.rotation.y = ry; scene.add(m);
  };
  seto(34, 3, 17.5, 0, 5, -Math.PI / 2, '#d8dfd8'); seto(26, 7.5, 9, 0, 21, Math.PI, '#c9d2ca'); seto(20, 5, -13, 3, 24, Math.PI, '#d5dcd5');
  { // el bloque blanco de lo alto de la escalera
    const t = photoTex('bloque_blanco.webp', 1, 1, false), m = new THREE.Mesh(new THREE.PlaneGeometry(21, 16), foto({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide })); m.position.set(-9, 12, 40); m.rotation.y = Math.PI; scene.add(m);
  }
  { // la escalera: sube desde el paseo hasta la calle, con su murete blanco, la franja granate y el pasamanos
    const x0 = 5.2, x1 = -4.1, z0 = 13, N = 18, alto = 3.3;
    const cara = (pts, m, z, g) => { const f = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), e = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: g, bevelEnabled: false }), m); e.position.z = z; e.castShadow = e.receiveShadow = true; scene.add(e); };
    cara([[x0, 0], [x0, 0.75], [x1, alto + 0.75], [x1, 0]], mat({ color: '#dfe2e4', roughness: 0.9 }), z0, 0.35);
    cara([[x0 - 0.6, 0], [x0 - 0.6, 0.35], [x0 - 3, 1.15], [x1, 1.15], [x1, 0]], mat({ color: '#8e2745', roughness: 0.85 }), z0 - 0.012, 0.012);
    const pel = mat({ map: photoTex('escalon.webp', 2, 0.4), roughness: 0.95 });
    for (let i = 0; i < N; i++) { const w = (x0 - x1) / N; box(w, (alto * (i + 1)) / N, 5.5, pel, x0 - w * (i + 0.5), (alto * (i + 1)) / N / 2, z0 + 3.1, scene, false); }
    const hierro = mat({ color: '#5a2a2c', roughness: 0.5, metalness: 0.3 }), A = new THREE.Vector3(x0, 1, z0 + 3), B = new THREE.Vector3(x1, alto + 1, z0 + 3);
    limb(A, B, 0.045, 0.045, hierro, scene, 10); for (let i = 0; i <= 5; i++) { const q = A.clone().lerp(B, i / 5); limb(new THREE.Vector3(q.x, q.y - 1, q.z), q, 0.04, 0.04, hierro, scene, 8); }
  }

  const dust = makeDust(scene);
  return { scene, sun, dust, court, update(dt) { dust.update(dt); } };
}
