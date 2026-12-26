// El animador del balcón: en los buenos puntos la cámara gira al bloque de la derecha y ahí está, bailando con los pompones.
// Es un personaje inventado (tools/mkchars.py, 'animador'). El balcón se hace en 3D encima del de la panorámica: visto desde
// donde se hicieron las fotos (OJO) cae justo en su sitio, así que la cámara se pone ahí y hace zum. Solo existe mientras sale.
import * as THREE from 'three';
import { loadCharacter, retarget } from './characters.js?v=7';

export const OJO = new THREE.Vector3(-0.37, 2.96, 11.3);
const AZ = THREE.MathUtils.degToRad(121), D = 18.8, SUELO = 2.96 + 0.394 * D;      // medido en la foto: hacia dónde, a qué distancia y a qué altura
const DEF = { id: 'animador', height: 1.86 };
const rnd = (s) => { let a = s; return () => (a = (a * 16807) % 2147483647) / 2147483647; };

function lienzo(w, h, f, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h, rnd(w + h * 7 + 3));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]);
  t.onUpdate = () => { c.width = c.height = 0; t.onUpdate = null; }; return t;
}

function balcon() {
  const g = new THREE.Group(), M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  const caja = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  const x0 = -1.42, x1 = 1.95, an = x1 - x0, cx = (x0 + x1) / 2, fondo = -1.3, alto = 2.62;
  // ladrillo naranja de junta fina, hilada a hilada (un azulejo de 1 × 1 m)
  const lad = lienzo(1024, 1024, (c, w, h, r) => {
    c.fillStyle = '#9a8f82'; c.fillRect(0, 0, w, h); const nf = 18, nc = 4, hf = h / nf, wc = w / nc;
    for (let j = 0; j < nf; j++) for (let i = -1; i <= nc; i++) {
      const k = 0.82 + r() * 0.3, x = i * wc + (j % 2) * wc / 2, y = j * hf; if (i === nc && !(j % 2)) continue;
      const kk = (i + (j % 2 ? 0 : 0) + nc) % nc === 0 ? 0.95 : k; c.fillStyle = `rgb(${(196 * kk) | 0},${(122 * kk) | 0},${(84 * kk) | 0})`; c.fillRect(x + 3, y + 4, wc - 6, hf - 8);
      for (let q = 0; q < 26; q++) { c.fillStyle = r() < 0.5 ? 'rgba(70,24,10,.16)' : 'rgba(255,205,165,.13)'; c.fillRect(x + 4 + r() * (wc - 12), y + 5 + r() * (hf - 12), 2 + r() * 10, 1 + r() * 3); }
      c.fillStyle = 'rgba(40,16,8,.4)'; c.fillRect(x + 3, y + hf - 7, wc - 6, 3);
    }
  }, [an, alto]);
  caja(an, alto, 0.12, M({ map: lad, bumpMap: lad, bumpScale: 1.2 }), cx, alto / 2, fondo - 0.06);
  // cal vieja y desconchada, en el canto de las dos losas
  const cal = lienzo(1024, 128, (c, w, h, r) => {
    c.fillStyle = '#dedad0'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = r() * w, y = h * (0.25 + r() * 0.9), s = 3 + r() * r() * 34; c.fillStyle = ['rgba(150,142,128,.16)', 'rgba(170,160,142,.2)', 'rgba(110,102,90,.13)', 'rgba(240,236,228,.4)'][(r() * 4) | 0]; c.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, q = s * (0.5 + r() * 0.7); c.lineTo(x + Math.cos(a) * q * 1.6, y + Math.sin(a) * q * 0.6); } c.fill(); }
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(60,56,48,${0.05 + r() * 0.14})`; c.fillRect(r() * w, 0, 1 + r() * 4, h * (0.3 + r() * 0.7)); }
  });
  const losa = M({ map: cal, bumpMap: cal, bumpScale: 1 }), liso = new THREE.MeshBasicMaterial({ color: '#a59c90', toneMapped: false });
  for (const y of [-0.16, alto + 0.16]) { caja(an, 0.32, 1.42, liso, cx, y, fondo + 0.71); caja(an + 0.02, 0.33, 0.03, losa, cx, y, 0.13); }
  // la puerta con su persiana, y la ventana
  const blanco = M({ color: '#e9e6de', roughness: 0.5 }), per = lienzo(64, 512, (c, w, h) => { for (let y = 0; y < h; y += 16) { c.fillStyle = '#d3cbb8'; c.fillRect(0, y, w, 16); c.fillStyle = 'rgba(70,60,45,.5)'; c.fillRect(0, y + 13, w, 3); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(0, y + 1, w, 2); } });
  const persiana = M({ map: per, roughness: 0.6 });
  for (const [x, w, a, b] of [[0.72, 0.86, 0, 2.1], [1.62, 0.5, 0.9, 2.1]]) {
    caja(w, b - a, 0.05, persiana, x, (a + b) / 2, fondo + 0.02); caja(w + 0.12, 0.16, 0.12, blanco, x, b + 0.08, fondo + 0.04);
    for (const s of [-1, 1]) caja(0.06, b - a, 0.09, blanco, x + s * (w / 2 + 0.03), (a + b) / 2, fondo + 0.04); if (a) caja(w + 0.2, 0.05, 0.16, blanco, x, a - 0.02, fondo + 0.06);
  }
  // barandilla blanca, con algo de óxido
  const ox = lienzo(128, 128, (c, w, h, r) => { c.fillStyle = '#ece9e2'; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(${130 + r() * 50},${80 + r() * 30},50,${r() * 0.3})`; c.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 8); } });
  const hierro = M({ map: ox, roughness: 0.5 });
  for (const [y, h] of [[0.96, 0.05], [0.78, 0.035], [0.1, 0.035]]) caja(an, h, 0.045, hierro, cx, y, 0.06);
  for (let x = x0 + 0.06; x < x1; x += 0.125) caja(0.018, 0.68, 0.018, hierro, x, 0.44, 0.06);
  for (const x of [x0 + 0.02, 0.43, x1 - 0.02]) caja(0.05, 1.28, 0.05, hierro, x, 0.34, 0.1);
  // la celosía de lamas de la izquierda
  const lam = lienzo(32, 256, (c, w, h) => { for (let y = 0; y < h; y += 16) { c.fillStyle = '#d6cfc0'; c.fillRect(0, y, w, 11); c.fillStyle = '#6e685c'; c.fillRect(0, y + 11, w, 5); } }, [1, 5]);
  caja(0.08, alto + 0.64, 1.45, M({ map: lam }), x0 - 0.04, alto / 2, fondo + 0.72);
  return g;
}

// un pompón: tiras finas y brillantes que salen de la mano en todas direcciones y se quedan atrás al moverla
function pompon(n) {
  const L = 0.19, geo = new THREE.PlaneGeometry(0.011, L, 1, 4); geo.translate(0, L / 2, 0);
  const uni = { lag: { value: new THREE.Vector3() }, t: { value: 0 } }, r = rnd(77);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0.35, roughness: 0.42, envMapIntensity: 1.1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uLag = uni.lag; s.uniforms.uT = uni.t;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uLag; uniform float uT;')
      .replace('#include <project_vertex>', `
        float k = position.y / ${L.toFixed(3)}; k *= k; float f = float(gl_InstanceID);
        vec4 ip = instanceMatrix * vec4(transformed, 1.0);
        ip.xyz += (uLag * (.7 + .6 * fract(f * .618)) + vec3(0., -.035, 0.) + .012 * vec3(sin(uT * 13. + f), sin(uT * 11. + f * 1.7), cos(uT * 12. + f * 2.3))) * k;
        vec4 mvPosition = modelViewMatrix * ip; gl_Position = projectionMatrix * mvPosition;`);
  };
  const im = new THREE.InstancedMesh(geo, m, n), o = new THREE.Object3D(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y); d.set(Math.cos(a) * q, y, Math.sin(a) * q);
    o.quaternion.setFromUnitVectors(up, d); o.rotateY(r() * 6.28); o.scale.set(0.8 + r() * 0.6, 0.8 + r() * 0.35, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    im.setColorAt(i, c.set(r() < 0.5 ? '#c4912a' : '#7a1230').multiplyScalar(0.75 + r() * 0.5));
  }
  im.castShadow = true; im.frustumCulled = false; im.userData.u = uni; im.userData.v = new THREE.Vector3(); im.userData.p = null; return im;
}

/* El baile: ocho figuras de medio compás, cada una con los brazos (hombro y codo), el tronco y las piernas. b: cuánto dobla las
   rodillas; s: hacia qué lado carga la cadera; giro: hacia dónde mira. Los brazos, en radianes, como las poses de characters.js. */
const V = [-0.15, 0, 2.55], T = [0, 0, 1.55], BAJO = [-0.25, 0, 0.55], ARRIBA = [-0.2, 0, 3.0], CADERA = [0.35, 0, 0.95], PECHO = [-0.45, 0, 0.45];
const F = [
  { L: V, R: V, b: 0.05, s: 0 }, { L: PECHO, R: PECHO, el: -1.9, er: -1.9, b: 0.32, s: 0 },
  { L: V, R: CADERA, er: -1.5, b: 0.1, s: 1 }, { L: CADERA, R: V, el: -1.5, b: 0.1, s: -1 },
  { L: T, R: T, b: 0.28, s: 0.7 }, { L: V, R: BAJO, b: 0.12, s: -0.9 }, { L: BAJO, R: V, b: 0.12, s: 0.9 }, { L: ARRIBA, R: ARRIBA, b: 0.3, s: 0 },
];
const PULSO = 0.44;                                                                 // segundos por figura (136 por minuto)
const _e = new THREE.Euler(), _p = new THREE.Vector3(), suave = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export async function creaAnimador(scene, light) {
  const ch = await loadCharacter(DEF, null, light);
  const g = new THREE.Group(), b = balcon(); g.add(b);
  g.position.set(OJO.x + Math.sin(AZ) * D, SUELO, OJO.z - Math.cos(AZ) * D); g.rotation.y = Math.atan2(-Math.sin(AZ), Math.cos(AZ));
  // (el eje x del balcón, hacia la derecha según se mira)
  ch.root.position.set(-0.3, 0, -0.5); g.add(ch.root);
  const pp = [pompon(light ? 420 : 760), pompon(light ? 420 : 760)]; for (const p of pp) g.add(p);
  g.visible = false; scene.add(g);
  const falda = []; ch.model.traverse((o) => { if (o.isMesh && /falda|forro|lazo/.test(o.material.name)) falda.push(o); });
  for (const o of falda) o.material.side = THREE.DoubleSide;
  ch.model.traverse((o) => { if (o.isMesh && /uniforme_(tela|falda)|lazo_granate/.test(o.material.name)) o.material.color.multiplyScalar(1.8); });   // (a la sombra del balcón, el granate salía casi negro)
  let t = 0; const J = ch.j, pone = (n, x, y, z) => J[n].quaternion.setFromEuler(_e.set(x, y, z));
  const mez = (a, c, k) => a + (c - a) * k;
  const A = {
    ch, g, activo: false,
    centro() { return g.localToWorld(new THREE.Vector3(-0.3, 1.18, -0.5)); },
    sale() { t = 0; A.activo = true; g.visible = true; for (const p of pp) p.userData.p = null; if (ch.face) ch.face.set('joy'); A.update(0.0001); },
    quita() { A.activo = false; g.visible = false; },
    update(dt) {
      if (!A.activo) return; t += dt;
      const n = t / PULSO, i = Math.floor(n), k = suave((n - i) / 0.62), a = F[(i + F.length - 1) % F.length], c = F[i % F.length], fr = n - i;
      const bote = Math.sin(Math.PI * fr), kn = mez(a.b, c.b, k) + 0.1 * (1 - bote), s = mez(a.s, c.s, k), sal = c === F[7] || c === F[0] ? 0.09 * Math.max(0, Math.sin(Math.PI * fr)) : 0;
      for (const [q, sg] of [['L', 1], ['R', -1]]) {
        const u = a[q], v = c[q], el = mez(a['e' + q.toLowerCase()] ?? -0.12, c['e' + q.toLowerCase()] ?? -0.12, k);
        pone('sh' + q, mez(u[0], v[0], k), 0, sg * mez(u[2], v[2], k)); pone('el' + q, el, 0, 0); pone('wr' + q, 0.25 * Math.sin(n * 12.566), 0, 0.2 * Math.sin(n * 12.566 + 1));
        const ab = 0.17; pone('hip' + q, -kn, sg * 0.12, sg * ab - s * 0.09); pone('knee' + q, 2 * kn, 0, 0); pone('ank' + q, -kn, 0, -sg * ab + s * 0.09);
      }
      pone('hips', 0, s * 0.18, s * 0.09); pone('spine', -0.04, -s * 0.1, -s * 0.13); pone('chest', -0.05, -s * 0.12, -s * 0.05);
      pone('neck', 0, 0, s * 0.05); pone('head', 0.2 + 0.05 * bote, s * 0.1, s * 0.09);
      ch.body.position.set(s * 0.05, (-0.855 * (1 - Math.cos(kn)) + sal) * (DEF.height / 1.75), 0);
      retarget(ch); if (ch.face) ch.face.update(dt);
      g.updateMatrixWorld(true);
      for (let z = 0; z < 2; z++) {
        const p = pp[z], h = ch.bones[z ? 'hand_r' : 'hand_l'], m = ch.bones[z ? 'middle_01_r' : 'middle_01_l']; if (!h || !m) continue;
        m.getWorldPosition(_p); g.worldToLocal(_p); const U = p.userData;
        if (U.p && dt > 0.001) { const v = _p.clone().sub(U.p).divideScalar(dt); U.v.lerp(v, 1 - Math.exp(-14 * dt)); } U.p = (U.p || new THREE.Vector3()).copy(_p);
        U.u.lag.value.copy(U.v).multiplyScalar(-0.03).clampLength(0, 0.11); U.u.t.value = t; p.position.copy(_p);
      }
    },
  };
  return A;
}
