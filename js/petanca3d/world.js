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
function photoTex(name, rx, ry, mirrored = true) {
  const t = loader.load(IMG + name);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
function speckle(g, w, h, base, cols, n, seed, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.globalAlpha = 0.25 + r() * 0.6; const s = size * (0.5 + r()); g.fillRect(r() * w, r() * h, s, s); }
  g.globalAlpha = 1;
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
function addGrains(m, per, amount, bump = 0) {
  const tex = gravelGrains();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: tex }; sh.uniforms.detailK = { value: new THREE.Vector3(per, amount, bump) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D detailMap;\nuniform vec3 detailK;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb *= 1.0 + ( texture2D( detailMap, vMapUv * detailK.x ).r * 2.0 - 1.0 ) * detailK.y;');
    if (bump) sh.fragmentShader = sh.fragmentShader.replace('#include <bumpmap_pars_fragment>',
      THREE.ShaderChunk.bumpmap_pars_fragment.replace(/texture2D\( bumpMap, ([^)]+) \)\.x/g, '( texture2D( bumpMap, $1 ).x + detailK.z * texture2D( detailMap, ( $1 ) * detailK.x ).r )'));
  };
  m.customProgramCacheKey = () => 'granos' + (bump ? 'R' : '');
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
function makeSky(sunDir, radius = 400) {
  const g = new THREE.SphereGeometry(radius, 48, 24);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sunDir }, zen: { value: new THREE.Color('#2f6fd0') }, hor: { value: new THREE.Color('#b9d6f3') }, gnd: { value: new THREE.Color('#8a7f6c') } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 sunDir, zen, hor, gnd; varying vec3 vD;
      void main(){ float h = vD.y; vec3 c = mix(hor, zen, pow(clamp(h,0.,1.), .5));
        c = mix(c, gnd, smoothstep(0., -.08, h));
        float s = max(dot(vD, normalize(sunDir)), 0.);
        c += vec3(1.,.86,.62) * (pow(s, 600.) * 4. + pow(s, 12.) * .18);
        gl_FragColor = vec4(c, 1.); }`,
  });
  const me = new THREE.Mesh(g, m); me.renderOrder = -1; return me;
}

/* ---------- vegetación ---------- */
function pine(x, z, s, parent, r) {
  const g = new THREE.Group();
  const trunkM = mat({ color: '#5b4331', roughness: 0.95 });
  const h = 7.5 * s;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.32 * s, h, 9), trunkM);
  trunk.position.y = h / 2; trunk.rotation.z = (r() - 0.5) * 0.12; trunk.castShadow = true; g.add(trunk);
  const leafM = mat({ color: '#2f4a2b', roughness: 0.92 });
  for (let i = 0; i < 9; i++) {
    const geo = new THREE.IcosahedronGeometry(1.6 * s * (0.7 + r() * 0.5), 2);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const f = 0.85 + r() * 0.3; p.setXYZ(k, p.getX(k) * f, p.getY(k) * f * 0.55, p.getZ(k) * f); }
    geo.computeVertexNormals();
    const c = new THREE.Mesh(geo, leafM);
    const a = r() * Math.PI * 2, d = r() * 2.4 * s;
    c.position.set(Math.cos(a) * d, h + (r() - 0.3) * 1.1 * s, Math.sin(a) * d);
    c.castShadow = true; g.add(c);
  }
  g.position.set(x, 0, z); parent.add(g); return g;
}
function smallTree(x, z, parent, r) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 2.6, 6), mat({ color: '#6a5444', roughness: 0.9 }));
  t.position.y = 1.3; t.castShadow = true; g.add(t);
  const cols = ['#7e3a26', '#93492b', '#5f6b32', '#a0582f', '#6d3020'];
  for (let i = 0; i < 34; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14 + r() * 0.12, 0), mat({ color: cols[(r() * 5) | 0], roughness: 0.95, flatShading: true }));
    const a = r() * 6.28, d = r() * 0.6;
    m.position.set(Math.cos(a) * d, 1.8 + r() * 1.5, Math.sin(a) * d); m.rotation.set(r() * 3, r() * 3, 0); m.castShadow = true; g.add(m);
  }
  g.position.set(x, 0, z); parent.add(g);
}

/* ---------- mobiliario ---------- */
function bench(x, z, rotY, parent) {
  const g = new THREE.Group();
  const wood = mat({ color: '#a8673b', roughness: 0.7 });
  const iron = mat({ color: '#3a3c40', roughness: 0.45, metalness: 0.7 });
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
function facadeTex(base, win, cols, rows, seed, balcony) {
  return canvasTex(512, 512, (g, w, h) => {
    speckle(g, w, h, base, ['#ffffff', '#000000'], 2500, seed, 2);
    const cw = w / cols, rh = h / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(i * cw + cw * 0.2 - 3, j * rh + rh * 0.22 - 3, cw * 0.6 + 6, rh * 0.55 + 6);
      g.fillStyle = win; g.fillRect(i * cw + cw * 0.2, j * rh + rh * 0.22, cw * 0.6, rh * 0.55);
      if (balcony) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(i * cw + cw * 0.12, j * rh + rh * 0.78, cw * 0.76, rh * 0.06); }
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
  const envScene = new THREE.Scene(); envScene.add(makeSky(sunDir, 60));   // dentro del alcance (far = 100) de la cámara del PMREM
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
  const greyGravel = canvasTex(512, 512, (g, w, h) => speckle(g, w, h, '#9a958a', ['#6d685f', '#c8c3b7', '#857f73', '#b1ab9f'], 26000, 7, 2.2), { repeat: true });
  greyGravel.repeat.set(30, 30);
  plane(80, 80, addGrains(mat({ map: greyGravel, roughness: 1 }), 80 / 30 / 0.46, 0.4), 0, 0, -0.002, scene);

  const courtTex = photoTex('grava.webp', (2 * W) / 1.15, (2 * L) / 1.15);
  const court = plane(2 * W, 2 * L, addGrains(mat({ map: courtTex, bumpMap: courtTex, bumpScale: 0.7, roughness: 1, color: '#f6eee2' }), 2.5, 0.6, quality === 'low' ? 0 : 0.7), 0, 0, 0.001, scene);
  court.name = 'court';

  // franja de grava izquierda + bordillo + parterre
  const stripTex = photoTex('grava.webp', 1.1 / 1.15, 22 / 1.15);
  plane(1.1, 22, addGrains(mat({ map: stripTex, roughness: 1, color: '#f2ece0' }), 2.5, 0.5), -W - 0.62, 1.5, 0.001, scene);
  const curbM = mat({ color: '#b9b8b2', roughness: 0.8 });
  box(0.14, 0.13, 22, curbM, -W - 1.25, 0.065, 1.5, scene);
  plane(0.55, 22, mat({ color: '#3a3226', roughness: 1 }), -W - 1.6, 1.5, 0.003, scene);
  // hierba del parterre (instanciada)
  {
    const geo = new THREE.ConeGeometry(0.025, 0.2, 4); geo.translate(0, 0.1, 0);
    const im = new THREE.InstancedMesh(geo, mat({ color: '#4f7d33', roughness: 0.9 }), 900);
    const o = new THREE.Object3D();
    for (let i = 0; i < 900; i++) {
      o.position.set(-W - 1.36 - r() * 0.48, 0, -9.5 + r() * 22); o.rotation.set((r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6);
      o.scale.setScalar(0.6 + r() * 1.1); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    }
    scene.add(im);
  }
  // paseo de hormigón a la derecha
  const concrete = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#d2d0ca', ['#bdbab3', '#e3e1dc', '#a9a69f'], 5000, 11, 1.5), { repeat: true });
  concrete.repeat.set(3, 26);
  plane(2.6, 30, mat({ map: concrete, roughness: 0.9 }), 7.3, 0, 0.004, scene);

  /* ---------- bordes de la pista ---------- */
  const woodSide = photoTex('madera.webp', (2 * L) / 3.2, 1, false);
  const woodEnd = photoTex('madera.webp', (2 * W) / 3.2, 1, false);
  const sideM = mat({ map: woodSide, roughness: 0.85, color: '#d9cfd2' });
  const endM = mat({ map: woodEnd, roughness: 0.85, color: '#d9cfd2' });
  const BH = COURT.boardH, BT = 0.11;
  box(BT, BH + 0.1, 2 * L + 2 * BT, sideM, -W - BT / 2, (BH - 0.1) / 2, 0, scene);
  box(BT, BH + 0.1, 2 * L + 2 * BT, sideM, W + BT / 2, (BH - 0.1) / 2, 0, scene);
  box(2 * W, BH + 0.1, BT, endM, 0, (BH - 0.1) / 2, L + BT / 2, scene);
  // tabla del fondo: acero corten
  const rust = canvasTex(512, 128, (g, w, h) => {
    speckle(g, w, h, '#7b3d20', ['#5a2a15', '#9a5228', '#3f1e10', '#b0632f'], 9000, 21, 2.5);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(40,18,8,.18)'; g.fillRect(r() * w, 0, 1 + r() * 3, h); }
  }, { repeat: true });
  rust.repeat.set(2, 1);
  box(2 * W + 2 * BT, BH + 0.16, 0.05, mat({ map: rust, roughness: 0.8, metalness: 0.35 }), 0, (BH + 0.06) / 2, -L - 0.03, scene);
  // pletinas metálicas
  const galv = mat({ color: '#bfc4c8', roughness: 0.45, metalness: 0.75 });
  for (let z = -L + 1.5; z < L; z += 2.5) {
    for (const sx of [-1, 1]) box(0.012, 0.22, 0.12, galv, sx * (W - 0.006), 0.13, z, scene);
  }
  // círculo de tiro
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.255, 48), mat({ color: '#c8322e', roughness: 0.6 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.006, COURT.circleZ); ring.receiveShadow = true; scene.add(ring);

  /* ---------- muro blanco con hiedra (izquierda) ---------- */
  const wallTex = canvasTex(512, 512, (g, w, h) => {
    speckle(g, w, h, '#e7e4dc', ['#d4d0c6', '#f2f0eb', '#c9c4b8'], 9000, 33, 2);
    g.fillStyle = 'rgba(80,70,60,.18)'; g.fillRect(0, 0, 2, h); g.fillRect(w / 2, 0, 2, h);
    const grd = g.createLinearGradient(0, h * 0.7, 0, h); grd.addColorStop(0, 'rgba(90,80,60,0)'); grd.addColorStop(1, 'rgba(90,80,60,.22)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(60,50,40,.06)'; g.fillRect(r() * w, r() * h * 0.6, 1.5, 20 + r() * 120); }
  }, { repeat: true });
  wallTex.repeat.set(7, 1);
  box(0.35, 3.4, 24, mat({ map: wallTex, roughness: 0.92 }), -W - 2.1, 1.7, 1.5, scene);
  // barandilla sobre el muro
  const rail = mat({ color: '#6b7076', roughness: 0.4, metalness: 0.7 });
  box(0.04, 0.04, 24, rail, -W - 2.05, 4.45, 1.5, scene, false);
  for (let z = -10; z < 13; z += 0.3) box(0.02, 1.0, 0.02, rail, -W - 2.05, 3.95, z, scene, false);
  // hiedra
  const ivyTex = canvasTex(256, 512, (g, w, h) => {
    const rr = rng(77);
    for (let v = 0; v < 5; v++) {
      let x = w * (0.2 + rr() * 0.6), y = h;
      g.strokeStyle = '#3b4a22'; g.lineWidth = 2;
      for (let s = 0; s < 40; s++) {
        const nx = x + (rr() - 0.5) * 30, ny = y - 12 - rr() * 6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        for (let l = 0; l < 2; l++) {
          g.fillStyle = ['#2f6b2a', '#3f8a35', '#24561f', '#58a043'][(rr() * 4) | 0];
          g.beginPath(); g.ellipse(nx + (rr() - 0.5) * 16, ny + (rr() - 0.5) * 10, 5 + rr() * 5, 4 + rr() * 3, rr() * 3, 0, Math.PI * 2); g.fill();
        }
        x = nx; y = ny; if (y < h * 0.05) break;
      }
    }
  });
  const ivyM = new THREE.MeshStandardMaterial({ map: ivyTex, transparent: true, alphaTest: 0.35, roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const hgt = 1.4 + r() * 1.6;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9 + r() * 0.6, hgt), ivyM);
    p.position.set(-W - 1.92, hgt / 2 + 0.05, -9 + i * 2.4 + r()); p.rotation.y = Math.PI / 2; p.castShadow = true; scene.add(p);
  }

  /* ---------- fondo: muro de piedra, corten, farolas ---------- */
  const stone = photoTex('piedra.webp', 2.2, 1);
  const stoneM = mat({ map: stone, roughness: 0.95, bumpMap: stone, bumpScale: 2 });
  box(6.4, 2.4, 0.55, stoneM, -0.9, 1.2, -L - 1.1, scene);
  const pillarTex = photoTex('piedra.webp', 0.45, 1.2); const pillarM = mat({ map: pillarTex, roughness: 0.95 });
  box(1.0, 2.9, 0.9, pillarM, 3.4, 1.45, -L - 1.0, scene);
  box(1.0, 2.9, 0.9, pillarM, 6.0, 1.45, -L - 1.0, scene);
  lamp(2.6, -L - 0.6, 5.2, scene);
  lamp(-0.6, -L - 0.85, 2.9, scene);

  /* ---------- derecha: bancos, papelera, árbol, valla, columpio ---------- */
  bench(3.5, -3.0, -Math.PI / 2 + 0.35, scene);
  bench(3.9, -0.8, -Math.PI / 2 + 0.25, scene);
  bin(4.7, 0.9, scene);
  smallTree(2.95, -6.2, scene, r);
  const fenceM = mat({ color: '#1f4b37', roughness: 0.5, metalness: 0.4 });
  const meshTex = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#2a5a43'; g.lineWidth = 3;
    for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); }
    for (let j = 0; j <= h; j += 32) { g.beginPath(); g.moveTo(0, j); g.lineTo(w, j); g.stroke(); }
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
  const yellow = facadeTex('#e8c584', '#5d4636', 4, 3, 41, false);
  building(-11, -9, 11, 8, 9, yellow, scene, 2, 1);
  const roofM = mat({ color: '#b5562f', roughness: 0.8 });
  for (const s of [-1, 1]) { const rf = box(11.6, 0.18, 5.4, roofM, -11, 8.9, -9 + s * 2.3, scene, false); rf.rotation.x = s * 0.42; }
  building(1.5, -21, 28, 6.5, 8, canvasTex(256, 128, (g, w, h) => {
    speckle(g, w, h, '#6a3a22', ['#4e2a18', '#8a4b2a', '#3a1e10'], 4000, 51, 2);
    for (let i = 0; i < w; i += 8) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(i, 0, 2, h); }
  }), scene, 6, 1).receiveShadow = false;                            // (queda fuera del mapa de sombras: le llegaría solo un trozo de la del pino)
  building(17, -15, 10, 17, 10, facadeTex('#e7b8b8', '#46515e', 4, 6, 61, true), scene, 2, 2);
  building(24, -3, 10, 13, 12, facadeTex('#cfd8e6', '#3d4754', 4, 5, 71, true), scene, 2, 2);
  building(-20, 6, 10, 10, 18, facadeTex('#ead9b5', '#4f4436', 5, 4, 81, true), scene, 2, 2);
  pine(-5.5, -14, 1.1, scene, r); pine(4.5, -13, 1.25, scene, r); pine(12, -7, 0.95, scene, r);
  pine(-14, -2, 1.0, scene, r); pine(16, 15, 0.9, scene, r); pine(-2, -30, 1.4, scene, r);

  const dust = makeDust(scene);
  return { scene, sun, dust, court, update(dt) { dust.update(dt); } };
}
