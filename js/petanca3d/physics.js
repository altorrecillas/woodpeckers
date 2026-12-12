/* Física de la petanca: vuelo, caída en grava, rodadura, choques y tablas.
   Unidades en metros y segundos. La pista va en el eje Z: se lanza desde
   z = +CIRCLE_Z hacia -Z; x es el ancho. */
export const COURT = { halfW: 2.0, halfL: 7.5, circleZ: 6.0, boardH: 0.26 };
export const R_B = 0.05, R_J = 0.024;          // bolas un poco agrandadas para que se lean bien
export const G = 9.81, MU = 1.45;              // gravedad y frenado de la grava (m/s²)
const HOP_VY = 3.2, HOP_K = 0.12;

export const TYPES = {
  point: { angle: 52 * Math.PI / 180, vmax: 11.4, h0: 0.55 },   // arrimar: bola alta
  shoot: { angle: 22 * Math.PI / 180, vmax: 15.0, h0: 0.95 },   // tirar: rápida y tendida
  jack:  { angle: 32 * Math.PI / 180, vmax: 10.5, h0: 0.60 },   // boliche
};

/* cuánta velocidad horizontal conserva la bola al tocar la grava */
export function landingFactor(vy, vh, spin) {
  const th = Math.atan2(Math.abs(vy), Math.max(vh, 1e-4));
  return Math.max(0.04, (0.62 - 0.5 * Math.sin(th)) * (1 - 0.35 * spin));
}

export function releasePoint(type, x) {
  return { x: x || 0, y: TYPES[type].h0, z: COURT.circleZ - 0.28 };
}

/* Predicción sin choques (la misma física que stepBalls, en forma cerrada) */
export function predict(type, power, ang, spin, origin) {
  const T = TYPES[type], o = origin || releasePoint(type);
  const r = type === 'jack' ? R_J : R_B;
  const v = Math.max(0.01, power) * T.vmax;
  const vh = v * Math.cos(T.angle), vy0 = v * Math.sin(T.angle);
  const h = o.y - r;
  const t = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * h)) / G;
  const dLand = vh * t, vyL = vy0 - G * t;
  let vA = vh * landingFactor(vyL, vh, spin), dExtra = 0;
  if (-vyL > HOP_VY) {
    const vyh = -vyL * HOP_K, th = 2 * vyh / G;
    dExtra = vA * th;
    vA = vA * landingFactor(-vyh, vA, spin);
  }
  const dStop = dLand + dExtra + (vA * vA) / (2 * MU * (type === 'jack' ? 1.15 : 1));
  const sx = Math.sin(ang), sz = -Math.cos(ang);
  const pts = [];
  for (let i = 0; i <= 36; i++) {
    const tt = t * i / 36;
    pts.push({ x: o.x + sx * vh * tt, y: o.y + vy0 * tt - 0.5 * G * tt * tt, z: o.z + sz * vh * tt });
  }
  return {
    land: { x: o.x + sx * dLand, z: o.z + sz * dLand },
    stop: { x: o.x + sx * dStop, z: o.z + sz * dStop },
    dLand, dStop, t, pts,
    vel: { x: sx * vh, y: vy0, z: sz * vh }, origin: o,
  };
}

/* Fuerza necesaria para que la bola acabe (o caiga) a cierta distancia */
export function solvePower(type, dist, spin, useLanding) {
  let lo = 0.02, hi = 1.15;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const p = predict(type, mid, 0, spin);
    const d = useLanding ? p.dLand : p.dStop;
    if (d < dist) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/* Un paso de simulación. Devuelve eventos para sonido, cámara y reglas.
   rnd: el azar de la grava. En la partida en red, los dos móviles le pasan el mismo generador con la misma semilla
   (seeded, abajo) y dan pasos del mismo tamaño (STEP): así la misma tirada sale igual en los dos. */
export const STEP = 1 / 240;
export function seeded(seed) {   // mulberry32: el mismo número de semilla da la misma serie en cualquier navegador
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function stepBalls(balls, dt, events, rnd = Math.random) {
  const H = COURT.halfW, L = COURT.halfL, BH = COURT.boardH;
  for (const b of balls) {
    if (b.state === 'flying') {
      b.vel.y -= G * dt;
      b.pos.x += b.vel.x * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt;
      if (b.pos.y <= b.r) {
        const vy = b.vel.y, vh = Math.hypot(b.vel.x, b.vel.z);
        const k = landingFactor(vy, vh, b.spin);
        b.pos.y = b.r; b.vel.x *= k; b.vel.z *= k;
        if (-vy > HOP_VY && !b.hopped) { b.vel.y = -vy * HOP_K; b.hopped = true; }
        else { b.vel.y = 0; b.state = 'rolling'; }
        if (!b.landed) { b.landed = true; events.push({ type: 'land', ball: b, f: Math.min(1, -vy / 9) }); }
      }
    } else if (b.state === 'rolling') {
      const sp = Math.hypot(b.vel.x, b.vel.z);
      const dec = MU * dt * (b.isJack ? 1.15 : 1);
      if (sp <= dec || sp < 0.025) { b.vel.set(0, 0, 0); b.state = 'rest'; events.push({ type: 'stop', ball: b }); }
      else {
        const ns = sp - dec;
        b.vel.x *= ns / sp; b.vel.z *= ns / sp;
        // la grava desvía un poco la bola: pequeño ruido lateral proporcional a la velocidad
        const j = (rnd() - 0.5) * 0.35 * Math.min(sp, 3) * dt;
        b.vel.x += -b.vel.z / sp * j; b.vel.z += b.vel.x / sp * j;
        b.pos.x += b.vel.x * dt; b.pos.z += b.vel.z * dt;
      }
    }
    if ((b.state === 'flying' || b.state === 'rolling') && b.pos.y < BH + b.r) {
      if (b.pos.x > H - b.r) { b.pos.x = H - b.r; b.vel.x = -Math.abs(b.vel.x) * 0.35; events.push({ type: 'side', ball: b }); }
      if (b.pos.x < -H + b.r) { b.pos.x = -H + b.r; b.vel.x = Math.abs(b.vel.x) * 0.35; events.push({ type: 'side', ball: b }); }
      if (b.pos.z > L - b.r) { b.pos.z = L - b.r; b.vel.z = -Math.abs(b.vel.z) * 0.3; events.push({ type: 'side', ball: b }); }
      if (b.pos.z < -L + b.r) { b.pos.z = -L + b.r; b.vel.z = Math.abs(b.vel.z) * 0.3; events.push({ type: 'back', ball: b }); }
    }
  }
  // choques entre bolas (3D, con restitución)
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.state === 'dead' || a.state === 'hand') continue;
    for (let k = i + 1; k < balls.length; k++) {
      const c = balls[k];
      if (c.state === 'dead' || c.state === 'hand') continue;
      if (a.state === 'rest' && c.state === 'rest') continue;
      const dx = c.pos.x - a.pos.x, dy = c.pos.y - a.pos.y, dz = c.pos.z - a.pos.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz), min = a.r + c.r;
      if (d >= min || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, nz = dz / d;
      const rel = (a.vel.x - c.vel.x) * nx + (a.vel.y - c.vel.y) * ny + (a.vel.z - c.vel.z) * nz;
      const ia = 1 / a.m, ic = 1 / c.m, over = min - d;
      a.pos.x -= nx * over * ia / (ia + ic); a.pos.z -= nz * over * ia / (ia + ic);
      c.pos.x += nx * over * ic / (ia + ic); c.pos.z += nz * over * ic / (ia + ic);
      if (rel <= 0) continue;
      const e = (a.isJack || c.isJack) ? 0.62 : 0.82;
      const j = (1 + e) * rel / (ia + ic);
      a.vel.x -= j * ia * nx; a.vel.y -= j * ia * ny; a.vel.z -= j * ia * nz;
      c.vel.x += j * ic * nx; c.vel.y += j * ic * ny; c.vel.z += j * ic * nz;
      for (const b of [a, c]) {
        if (b.state === 'flying') continue;
        if (b.vel.y > 0.6) { b.state = 'flying'; b.landed = true; b.hopped = true; }
        else { b.vel.y = 0; b.pos.y = b.r; b.state = 'rolling'; }
      }
      events.push({ type: 'hit', a, b: c, f: Math.min(1, rel / 7), wood: a.isJack || c.isJack });
    }
  }
}

export const isMoving = (balls) => balls.some(b => b.state === 'flying' || b.state === 'rolling');
