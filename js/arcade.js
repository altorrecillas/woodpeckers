/* ============================================================
   RECREATIVOS WOODPECKER'S — motor + 4 juegos propios
   La Serpiente · El Almacén · El Carpintero · Rompemuros
   Resolución lógica fija por juego, escalada al canvas (DPR).
   Entrada: teclado, gestos táctiles y botones en pantalla.
   Efectos comunes (FX): partículas, textos flotantes, destello,
   temblor de pantalla y micro-pausas de impacto.
============================================================ */
(function () {
  'use strict';

  /* ---------- idioma (según <html lang>) e iconos ---------- */
  const LANG = (document.documentElement.lang || 'es').slice(0, 2) === 'ca' ? 'ca' : 'es';
  const PIX = new URL('../img/pixel/', document.currentScript.src).href;
  const pix = (name) => PIX + name + '.svg';
  const T = {
    es: {
      snake: 'La Serpiente', snakeHelp: 'Come hamburguesas para crecer y no choques con los muros ni contigo. Cada cinco aparece la Nº 11 dorada: vale 5 y dura poco.',
      snakeHint: 'Desliza o usa <kbd>← ↑ ↓ →</kbd> / <kbd>WASD</kbd>', length: 'Longitud ', golden: '¡La Nº 11!',
      tetris: 'El Almacén', tetrisHelp: 'Llegan cajas al almacén: encájalas y completa filas para despacharlas. Cuatro de golpe es un pleno. Cuanto más nivel, más rápido.',
      tetrisHint: '<kbd>← →</kbd> mover · <kbd>↑</kbd> girar · <kbd>↓</kbd> bajar · <kbd>espacio</kbd> soltar · <kbd>C</kbd> reservar',
      tLeft: 'Izq', tRot: 'Girar', tRight: 'Der', tDown: 'Baja', tDrop: 'Caer', tHold: 'Guarda',
      aLeft: 'Mover a la izquierda', aRot: 'Girar pieza', aRight: 'Mover a la derecha', aDown: 'Bajar más rápido', aDrop: 'Caída instantánea', aHold: 'Reservar pieza',
      level: 'Nivel ', lines: 'Filas ', quad: '¡PLENO!', combo: 'Combo ×', levelUp: '¡Nivel ',
      flappy: 'El Carpintero', flappyHelp: 'Toca para batir las alas y cuela al pájaro carpintero entre los troncos. Cada tronco superado suma un punto.',
      flappyHint: 'Toca la pantalla o pulsa <kbd>espacio</kbd> / <kbd>↑</kbd> para volar',
      pipes: 'Troncos ', tapToStart: 'Toca para empezar', fly: 'VOLAR', aFly: 'Volar', tapToFly: 'Toca para empezar a volar',
      medals: ['', 'Medalla de bronce', 'Medalla de plata', 'Medalla de oro'],
      arkanoid: 'Rompemuros', arkHelp: 'Derriba el muro con la bola y no la dejes caer. Los golpes seguidos valen más y de algunos ladrillos caen ayudas: caña (barra larga), olivas (tres bolas), hielo (bola lenta) y hamburguesa (vida).',
      arkHint: 'Arrastra o <kbd>← →</kbd> para mover · toca para lanzar', launchHint: 'Toca o pulsa ● para lanzar', aLaunch: 'Lanzar bola',
      pw: { wide: '¡Barra larga!', multi: '¡Tres bolas!', slow: '¡Bola lenta!', life: '¡Vida extra!' }, cleared: '¡Muro derribado!',
      play: 'Jugar', over: 'Fin de la partida', scoreLbl: 'Puntuación: ', retry: 'Reintentar',
      pause: 'Pausa', pauseText: 'Tómate un respiro… y un bocado.', resume: 'Seguir',
      noteLen: (n) => 'Longitud final: ' + n, noteLvl: (l, n) => 'Nivel ' + l + ' · ' + n + (n === 1 ? ' fila' : ' filas'), noteWall: (l) => 'Has llegado al muro ' + l,
      actions: { up: 'Arriba', down: 'Abajo', left: 'Izquierda', right: 'Derecha', fire: 'Acción', hold: 'Reservar pieza' }
    },
    ca: {
      snake: 'La Serp', snakeHelp: 'Menja hamburgueses per créixer i no xoquis amb les parets ni amb tu. Cada cinc apareix la Nº 11 daurada: val 5 i dura poc.',
      snakeHint: 'Llisca o fes servir <kbd>← ↑ ↓ →</kbd> / <kbd>WASD</kbd>', length: 'Longitud ', golden: 'La Nº 11!',
      tetris: 'El Magatzem', tetrisHelp: 'Arriben caixes al magatzem: encaixa-les i completa files per despatxar-les. Quatre de cop és un ple. Com més nivell, més ràpid.',
      tetrisHint: '<kbd>← →</kbd> moure · <kbd>↑</kbd> girar · <kbd>↓</kbd> baixar · <kbd>espai</kbd> deixar anar · <kbd>C</kbd> reservar',
      tLeft: 'Esq', tRot: 'Gira', tRight: 'Dre', tDown: 'Baixa', tDrop: 'Cau', tHold: 'Desa',
      aLeft: 'Moure a l’esquerra', aRot: 'Girar la peça', aRight: 'Moure a la dreta', aDown: 'Baixar més ràpid', aDrop: 'Caiguda instantània', aHold: 'Reservar la peça',
      level: 'Nivell ', lines: 'Files ', quad: 'PLE!', combo: 'Combo ×', levelUp: 'Nivell ',
      flappy: 'El Picot', flappyHelp: 'Toca per batre les ales i fes passar el picot entre els troncs. Cada tronc superat suma un punt.',
      flappyHint: 'Toca la pantalla o prem <kbd>espai</kbd> / <kbd>↑</kbd> per volar',
      pipes: 'Troncs ', tapToStart: 'Toca per començar', fly: 'VOLA', aFly: 'Vola', tapToFly: 'Toca per començar a volar',
      medals: ['', 'Medalla de bronze', 'Medalla de plata', "Medalla d'or"],
      arkanoid: 'Trencamurs', arkHelp: 'Enderroca el mur amb la bola i no la deixis caure. Els cops seguits valen més i d’alguns maons cauen ajudes: canya (barra llarga), olives (tres boles), gel (bola lenta) i hamburguesa (vida).',
      arkHint: 'Arrossega o <kbd>← →</kbd> per moure · toca per llançar', launchHint: 'Toca o prem ● per llançar', aLaunch: 'Llançar la bola',
      pw: { wide: 'Barra llarga!', multi: 'Tres boles!', slow: 'Bola lenta!', life: 'Vida extra!' }, cleared: 'Mur enderrocat!',
      play: 'Juga', over: 'Fi de la partida', scoreLbl: 'Puntuació: ', retry: 'Torna-hi',
      pause: 'Pausa', pauseText: 'Fes un respir… i una mossegada.', resume: 'Continua',
      noteLen: (n) => 'Longitud final: ' + n, noteLvl: (l, n) => 'Nivell ' + l + ' · ' + n + (n === 1 ? ' fila' : ' files'), noteWall: (l) => 'Has arribat al mur ' + l,
      actions: { up: 'Amunt', down: 'Avall', left: 'Esquerra', right: 'Dreta', fire: 'Acció', hold: 'Reservar la peça' }
    }
  }[LANG];
  // Iconos dibujados para botones y mandos: no dependen de que el móvil tenga esos símbolos en su tipografía
  // (en Android, los triángulos de «reproducir» suelen pintarse como emoji de colores).
  const svgIc = (d) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + d + '</svg>';
  const LINE = ' fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
  const IC = {
    right: svgIc('<path d="M8 5v14l11-7z" fill="currentColor"/>'),
    left: svgIc('<path d="M16 5v14L5 12z" fill="currentColor"/>'),
    up: svgIc('<path d="M12 6l7 12H5z" fill="currentColor"/>'),
    down: svgIc('<path d="M12 18L5 6h14z" fill="currentColor"/>'),
    dot: svgIc('<circle cx="12" cy="12" r="6.5" fill="currentColor"/>'),
    rot: svgIc('<path d="M19 12a7 7 0 1 1-2.05-4.95"' + LINE + '/><path d="M19.5 3.5v5h-5"' + LINE + '/>'),
    retry: svgIc('<path d="M5 12a7 7 0 1 0 2.05-4.95"' + LINE + '/><path d="M4.5 3.5v5h5"' + LINE + '/>'),
    drop: svgIc('<path d="M12 4v10M7 10l5 5 5-5M6 20h12"' + LINE + '/>'),
    swap: svgIc('<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"' + LINE + '/>')
  };
  const ICON_SOUND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  const ICON_MUTED = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/></svg>';

  /* ---------- util ---------- */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (p) => { try { if (navigator.vibrate && !reduceMotion) navigator.vibrate(p); } catch (e) { /* sin vibración */ } };
  // pseudoaleatorio estable (decorados que no deben cambiar de un fotograma a otro)
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // roundRect con radio único o [sup-izq, sup-der, inf-der, inf-izq] (Safari antiguo no lo trae)
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const m = Math.min(Math.abs(w), Math.abs(h)) / 2;
      const rr = (Array.isArray(r) ? [r[0], r[1] === undefined ? r[0] : r[1], r[2] === undefined ? r[0] : r[2], r[3] === undefined ? (r[1] === undefined ? r[0] : r[1]) : r[3]] : [r, r, r, r]).map(v => Math.min(v || 0, m));
      this.moveTo(x + rr[0], y);
      this.arcTo(x + w, y, x + w, y + h, rr[1]);
      this.arcTo(x + w, y + h, x, y + h, rr[2]);
      this.arcTo(x, y + h, x, y, rr[3]);
      this.arcTo(x, y, x + w, y, rr[0]);
      this.closePath();
      return this;
    };
  }

  /* ---------- FX: lo que hace que cada golpe «se note» ---------- */
  let shakeAmt = 0;
  const FX = {
    parts: [], pops: [], flashA: 0, flashC: '255,255,255', freezeT: 0,
    shake(n) { if (!reduceMotion) shakeAmt = Math.max(shakeAmt, n); },
    freeze(ms) { if (!reduceMotion) this.freezeT = Math.max(this.freezeT, ms); },
    flash(rgb, a) { if (!reduceMotion) { this.flashC = rgb || '255,255,255'; this.flashA = Math.max(this.flashA, a || 0.5); } },
    /* color: uno o varios; o: { speed, life, gravity, size, angle, spread, square } */
    burst(x, y, color, n, o) {
      o = o || {}; n = reduceMotion ? Math.ceil((n || 8) / 3) : (n || 8);
      const sp = o.speed || 140, life = o.life || 520, g = o.gravity === undefined ? 520 : o.gravity, size = o.size || 3.2;
      const a0 = o.angle || 0, spread = o.spread === undefined ? TAU : o.spread;
      for (let i = 0; i < n && this.parts.length < 420; i++) {
        const a = a0 + (Math.random() - 0.5) * spread, v = sp * (0.35 + Math.random() * 0.65), l = life * (0.6 + Math.random() * 0.4);
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, life: l, max: l, c: Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color,
          s: size * (0.6 + Math.random() * 0.7), sq: !!o.square, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12 });
      }
    },
    pop(x, y, text, color, size) { this.pops.push({ x, y, text: String(text), c: color || '#fef5e7', s: size || 22, life: 950, max: 950 }); if (this.pops.length > 14) this.pops.shift(); },
    clear() { this.parts.length = 0; this.pops.length = 0; this.flashA = 0; this.freezeT = 0; shakeAmt = 0; },
    update(ms) {
      const s = ms / 1000;
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i]; p.life -= ms;
        if (p.life <= 0) { this.parts.splice(i, 1); continue; }
        p.vy += p.g * s; p.x += p.vx * s; p.y += p.vy * s; p.rot += p.vr * s;
      }
      for (let i = this.pops.length - 1; i >= 0; i--) { const p = this.pops[i]; p.life -= ms; if (p.life <= 0) { this.pops.splice(i, 1); continue; } p.y -= 34 * s; }
      if (this.flashA > 0) this.flashA = Math.max(0, this.flashA - ms / 260);
    },
    draw(ctx, W, H) {
      for (const p of this.parts) {
        ctx.globalAlpha = clamp(p.life / p.max * 1.6, 0, 1); ctx.fillStyle = p.c;
        if (p.sq) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s, -p.s, p.s * 2, p.s * 2); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill(); }
      }
      ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const p of this.pops) {
        const t = 1 - p.life / p.max, sc = t < 0.12 ? 0.6 + t / 0.12 * 0.55 : 1.15 - Math.min(0.15, (t - 0.12) * 0.6);
        ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
        ctx.font = Math.round(p.s * sc) + 'px VT323, monospace';
        const x = clamp(p.x, 34, W - 34);
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(14,10,8,.9)'; ctx.strokeText(p.text, x, p.y);
        ctx.fillStyle = p.c; ctx.fillText(p.text, x, p.y);
      }
      ctx.globalAlpha = 1;
      if (this.flashA > 0.01) { ctx.fillStyle = 'rgba(' + this.flashC + ',' + this.flashA.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    }
  };

  /* ---------- sonido (WebAudio, sin archivos) ---------- */
  const Sound = {
    ctx: null, out: null, nbuf: null, muted: localStorage.getItem('wp_arc_muted') === '1', _timers: [],
    ensure() {
      if (!this.ctx) {
        try {
          this.ctx = new (window.AudioContext || window.webkitAudioContext)();
          const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6;
          this.out = this.ctx.createGain(); this.out.gain.value = 0.9; this.out.connect(comp); comp.connect(this.ctx.destination);
        } catch (e) { this.ctx = null; }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    _later(fn, ms) { this._timers.push(setTimeout(fn, ms)); },
    stop() { this._timers.forEach(clearTimeout); this._timers.length = 0; },
    blip(freq, dur, type, vol, slide) {
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime, d = dur || 0.1;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + d);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.out);
      o.start(t); o.stop(t + d + 0.02);
    },
    noise(dur, vol, freq) {
      if (this.muted || !this.ctx) return;
      if (!this.nbuf) { this.nbuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate); const d = this.nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const t = this.ctx.currentTime, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      src.buffer = this.nbuf; f.type = 'lowpass'; f.frequency.value = freq || 1200;
      g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.out); src.start(t, Math.random() * 0.5, dur + 0.02);
    },
    arp(notes, step, type, vol) { notes.forEach((f, i) => this._later(() => this.blip(f, 0.11, type || 'triangle', vol || 0.11), i * (step || 70))); },
    eat(n) { const f = 620 * Math.pow(1.06, Math.min(n || 0, 12)); this.blip(f, 0.08, 'square', 0.1); this._later(() => this.blip(f * 1.5, 0.07, 'square', 0.07), 45); },
    bonus() { this.arp([784, 988, 1175, 1568], 60, 'square', 0.1); },
    score() { this.blip(880, 0.1, 'triangle', 0.12); this._later(() => this.blip(1180, 0.1, 'triangle', 0.1), 70); },
    hit() { this.blip(420, 0.06, 'square', 0.09); },
    wall() { this.blip(300, 0.05, 'triangle', 0.08); },
    brick(n) { this.blip(500 * Math.pow(1.07, Math.min(n || 0, 14)), 0.07, 'square', 0.09); },
    thud() { this.blip(120, 0.13, 'sine', 0.26, 48); this.noise(0.07, 0.12, 700); },
    flap() { this.blip(520, 0.07, 'sine', 0.09, 680); },
    rotate() { this.blip(300, 0.05, 'square', 0.07); },
    line(n) { this.arp([523, 659, 784, 1047, 1319].slice(0, 1 + (n || 1)), 65, 'sawtooth', 0.1); },
    power() { this.arp([523, 784, 1047], 55, 'triangle', 0.13); },
    level() { this.arp([523, 659, 784, 1047, 784, 1047], 80, 'square', 0.1); },
    crash() { this.noise(0.32, 0.3, 1500); this.blip(170, 0.3, 'sawtooth', 0.13, 45); },
    lose() { this.blip(330, 0.22, 'triangle', 0.14, 110); },
    over() { [440, 330, 247, 196].forEach((f, i) => this._later(() => this.blip(f, 0.16, 'square', 0.1), i * 130)); }
  };

  /* ---------- best scores ---------- */
  const Best = {
    get(id) { return parseInt(localStorage.getItem('wp_arc_best_' + id) || '0', 10) || 0; },
    set(id, v) { if (v > this.get(id)) { localStorage.setItem('wp_arc_best_' + id, String(v)); return true; } return false; }
  };

  /* hamburguesa dibujada (comida de la serpiente y vida extra del Rompemuros) */
  function drawBurger(ctx, cx, cy, w, gold) {
    const h = w * 0.82, x = cx - w / 2, y = cy - h / 2, bun = gold ? '#ffd766' : '#e8a64a';
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(cx, y + h + 2, w * 0.42, 2.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = bun; ctx.beginPath(); ctx.roundRect(x, y, w, h * 0.42, [w * 0.42, w * 0.42, 2, 2]); ctx.fill();
    ctx.fillStyle = '#fef5e7'; ctx.fillRect(x + w * 0.28, y + h * 0.14, 2, 2); ctx.fillRect(x + w * 0.6, y + h * 0.1, 2, 2); ctx.fillRect(x + w * 0.45, y + h * 0.24, 2, 2);
    ctx.fillStyle = '#a7c957'; ctx.fillRect(x - 1, y + h * 0.42, w + 2, h * 0.13);
    ctx.fillStyle = '#fcbf49'; ctx.fillRect(x, y + h * 0.53, w, h * 0.07);
    ctx.fillStyle = '#7a3b1c'; ctx.fillRect(x + 1, y + h * 0.6, w - 2, h * 0.19);
    ctx.fillStyle = bun; ctx.beginPath(); ctx.roundRect(x, y + h * 0.8, w, h * 0.2, [1, 1, 4, 4]); ctx.fill();
    if (gold) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(x + w * 0.14, y + h * 0.08, w * 0.2, 2); }
  }

  /* ============================================================
     LA SERPIENTE
  ============================================================ */
  function Snake() {
    const COLS = 19, ROWS = 19, CELL = 26;
    const W = COLS * CELL, H = ROWS * CELL;
    let snake, prev, dir, dirQ, food, bonus, eaten, score, over, moveT, step, grow, clock, lastEat, streak;

    function freeCell() {
      let p;
      do { p = { x: (Math.random() * COLS) | 0, y: (Math.random() * ROWS) | 0 }; }
      while (snake.some(s => s.x === p.x && s.y === p.y) || (food && food.x === p.x && food.y === p.y));
      return p;
    }
    const cx = (g) => g * CELL + CELL / 2;
    return {
      id: 'snake', name: T.snake, icon: 'snake', W, H,
      help: T.snakeHelp,
      controlHint: T.snakeHint,
      controls: [
        { action: 'up', icon: IC.up, cls: 'cb-up' },
        { action: 'left', icon: IC.left, cls: 'cb-left' },
        { action: 'down', icon: IC.down, cls: 'cb-down' },
        { action: 'right', icon: IC.right, cls: 'cb-right' }
      ], layout: 'dpad',
      get score() { return score; }, get over() { return over; },
      info() { return T.length + snake.length; },
      endNote() { return T.noteLen(snake.length); },
      _s: () => ({ snake, food, bonus, dir }),
      reset() {
        snake = [{ x: 9, y: 9 }, { x: 8, y: 9 }, { x: 7, y: 9 }];
        prev = snake.map(s => ({ x: s.x, y: s.y }));
        dir = { x: 1, y: 0 }; dirQ = []; score = 0; over = false; eaten = 0; bonus = null; clock = 0; lastEat = -9999; streak = 0;
        moveT = 0; step = 150; grow = 0; food = null; food = freeCell();
      },
      action(a) {
        const map = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
        const d = map[a]; if (!d) return;
        // Cola de 2 giros: dos pulsaciones rápidas dentro del mismo paso no se pisan
        const last = dirQ.length ? dirQ[dirQ.length - 1] : dir;
        if (d.x === -last.x && d.y === -last.y) return; // no reversa
        if (d.x === last.x && d.y === last.y) return;   // repetido
        if (dirQ.length < 2) dirQ.push(d);
      },
      gesture(g) { ({ U: () => this.action('up'), D: () => this.action('down'), L: () => this.action('left'), R: () => this.action('right') }[g] || (() => {}))(); },
      update(dt) {
        clock += dt;
        if (bonus && (bonus.t -= dt) <= 0) bonus = null;
        moveT += dt;
        step = Math.max(70, 150 - snake.length * 2.5);
        if (moveT < step) return;
        moveT = 0; if (dirQ.length) dir = dirQ.shift();
        const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
        if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS || snake.some(s => s.x === head.x && s.y === head.y)) {
          over = true; Sound.crash(); Sound.over(); FX.flash('230,57,70', 0.35); buzz([40, 30, 80]);
          snake.forEach((s, i) => FX.burst(cx(s.x), cx(s.y), i ? ['#a7c957', '#7fa53c'] : '#fcbf49', 5, { speed: 150, life: 700, size: 4 }));
          return;
        }
        prev = snake.map(s => ({ x: s.x, y: s.y }));
        snake.unshift(head);
        if (head.x === food.x && head.y === food.y) {
          streak = clock - lastEat < 2600 ? streak + 1 : 0; lastEat = clock;
          score += 1; grow += 1; eaten++; Sound.eat(streak); buzz(10);
          FX.burst(cx(head.x), cx(head.y), ['#e8a64a', '#a7c957', '#7a3b1c', '#fcbf49'], 12, { speed: 130, life: 480, square: true, size: 2.6 });
          FX.pop(cx(head.x), cx(head.y) - 16, '+1', '#fef5e7', 20);
          food = freeCell();
          if (eaten % 5 === 0 && !bonus) { bonus = freeCell(); bonus.t = bonus.max = 6500; }
        } else if (bonus && head.x === bonus.x && head.y === bonus.y) {
          score += 5; grow += 2; Sound.bonus(); buzz([12, 30, 12]); FX.shake(4); FX.flash('252,191,73', 0.22);
          FX.burst(cx(head.x), cx(head.y), ['#ffd766', '#fcbf49', '#fef5e7'], 26, { speed: 210, life: 650, size: 3.4 });
          FX.pop(cx(head.x), cx(head.y) - 18, T.golden + ' +5', '#ffd766', 26);
          bonus = null;
        }
        if (grow > 0) grow--; else snake.pop();
      },
      draw(ctx) {
        // suelo en damero muy sutil
        ctx.fillStyle = '#0f0a07'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(254,245,231,.022)';
        for (let j = 0; j < ROWS; j++) for (let i = (j % 2); i < COLS; i += 2) ctx.fillRect(i * CELL, j * CELL, CELL, CELL);
        // comida (late un poco) y Nº 11 dorada con su cuenta atrás
        const bob = Math.sin(clock / 260) * 1.6;
        drawBurger(ctx, cx(food.x), cx(food.y) + bob, CELL - 5, false);
        if (bonus) {
          const k = bonus.t / bonus.max, bx = cx(bonus.x), by = cx(bonus.y);
          if (k > 0.25 || Math.floor(clock / 110) % 2) {
            ctx.strokeStyle = 'rgba(255,215,102,.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx, by, CELL * 0.72, 0, TAU); ctx.stroke();
            ctx.strokeStyle = '#ffd766'; ctx.beginPath(); ctx.arc(bx, by, CELL * 0.72, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
            drawBurger(ctx, bx, by - bob, CELL - 3, true);
          }
        }
        // cuerpo continuo, de la cola (fina) a la cabeza, interpolado entre celdas
        const f = over ? 1 : clamp(moveT / step, 0, 1), n = snake.length;
        const pts = snake.map((s, i) => { const src = prev[Math.min(i, prev.length - 1)] || s; return { x: cx(src.x + (s.x - src.x) * f), y: cx(src.y + (s.y - src.y) * f) }; });
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const pass of [0, 1]) {
          for (let i = n - 1; i >= 1; i--) {
            const t = i / Math.max(1, n - 1), w = (CELL - 7) * (1 - t * 0.45);
            ctx.strokeStyle = pass ? `rgb(${Math.round(143 + 24 * (1 - t))},${Math.round(175 + 26 * (1 - t))},${Math.round(60 + 27 * (1 - t))})` : '#33471b';
            ctx.lineWidth = pass ? w : w + 4;
            ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[i - 1].x, pts[i - 1].y); ctx.stroke();
          }
        }
        // escamas: un punto claro por tramo
        ctx.fillStyle = 'rgba(254,245,231,.2)';
        for (let i = 1; i < n; i++) { ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 2, 0, TAU); ctx.fill(); }
        // cabeza con ojos y lengua
        const hx = pts[0].x, hy = pts[0].y, px = -dir.y, py = dir.x;
        if (!over && Math.sin(clock / 170) > 0.55) {
          ctx.strokeStyle = '#e63946'; ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(hx + dir.x * 10, hy + dir.y * 10); ctx.lineTo(hx + dir.x * 17, hy + dir.y * 17);
          ctx.lineTo(hx + dir.x * 20 + px * 3, hy + dir.y * 20 + py * 3); ctx.moveTo(hx + dir.x * 17, hy + dir.y * 17); ctx.lineTo(hx + dir.x * 20 - px * 3, hy + dir.y * 20 - py * 3); ctx.stroke();
        }
        ctx.fillStyle = '#33471b'; ctx.beginPath(); ctx.arc(hx, hy, CELL / 2 - 0.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fcbf49'; ctx.beginPath(); ctx.arc(hx, hy, CELL / 2 - 2.5, 0, TAU); ctx.fill();
        for (const sgn of [-1, 1]) {
          const ex = hx + dir.x * 3.5 + px * 5 * sgn, ey = hy + dir.y * 3.5 + py * 5 * sgn;
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 3.6, 0, TAU); ctx.fill();
          ctx.fillStyle = '#0e0a08'; ctx.beginPath(); ctx.arc(ex + dir.x * 1.4, ey + dir.y * 1.4, over ? 2.6 : 1.9, 0, TAU); ctx.fill();
        }
      }
    };
  }

  /* ============================================================
     EL ALMACÉN — cajas que caen: encájalas y despacha filas
  ============================================================ */
  function Tetris() {
    const COLS = 10, ROWS = 20, CELL = 26;
    const W = COLS * CELL, H = ROWS * CELL;
    const SHAPES = {   // colores de la casa: toldo, mostaza, kétchup, lechuga, naranja, madera y crema
      I: { c: '#4f86d6', m: [[1, 1, 1, 1]] },
      O: { c: '#fcbf49', m: [[1, 1], [1, 1]] },
      T: { c: '#e63946', m: [[0, 1, 0], [1, 1, 1]] },
      S: { c: '#a7c957', m: [[0, 1, 1], [1, 1, 0]] },
      Z: { c: '#f3863d', m: [[1, 1, 0], [0, 1, 1]] },
      J: { c: '#b98a5a', m: [[1, 0, 0], [1, 1, 1]] },
      L: { c: '#f1e4cc', m: [[0, 0, 1], [1, 1, 1]] }
    };
    const KEYS = Object.keys(SHAPES);
    const LOCK_DELAY = 500, MAX_RESETS = 15; // margen para recolocar la pieza apoyada
    let grid, cur, nextK, bag, score, lines, level, over, dropT, combo, clock;
    let hold, holdUsed, grounded, lockT, lockResets;
    let held = { left: false, right: false, down: false }, dasT = 0, dasDir = 0, dasCharged = false;
    let fxRows = [], trails = [], lockFx = [];

    function newBag() { const b = KEYS.slice(); for (let i = b.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[b[i], b[j]] = [b[j], b[i]]; } return b; }
    function pull() { if (!bag.length) bag = newBag(); return bag.pop(); }
    function makePiece(k) {
      const m = SHAPES[k].m.map(r => r.slice());
      return { k, m, c: SHAPES[k].c, x: ((COLS - m[0].length) / 2) | 0, y: 0 };
    }
    function clearLockState() { grounded = false; lockT = 0; lockResets = 0; }
    function topOut() { over = true; Sound.crash(); Sound.over(); FX.flash('230,57,70', 0.35); buzz([40, 30, 80]); }
    function spawn(forceK) {
      const k = forceK || nextK || pull();
      if (!forceK) nextK = pull();
      cur = makePiece(k);
      holdUsed = false; clearLockState();
      if (collide(cur.m, cur.x, cur.y)) topOut();
    }
    function holdPiece() {
      if (holdUsed || over) return;
      const k = cur.k;
      if (hold == null) { hold = k; spawn(); }
      else { const h = hold; hold = k; cur = makePiece(h); clearLockState(); if (collide(cur.m, cur.x, cur.y)) topOut(); }
      holdUsed = true; Sound.rotate();
    }
    // Tras un movimiento/giro válido: recalcula apoyo y renueva el margen de fijado.
    function afterShift() {
      if (!collide(cur.m, cur.x, cur.y + 1)) { grounded = false; }
      else if (!grounded) { grounded = true; lockT = 0; }
      else if (lockResets < MAX_RESETS) { lockT = 0; lockResets++; }
    }
    function collide(m, ox, oy) {
      for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) {
        if (!m[y][x]) continue;
        const nx = ox + x, ny = oy + y;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && grid[ny][nx]) return true;
      }
      return false;
    }
    function rotateM(m) { return m[0].map((_, i) => m.map(row => row[i]).reverse()); }
    function lock() {
      cur.m.forEach((row, y) => row.forEach((v, x) => {
        if (v && cur.y + y >= 0) { grid[cur.y + y][cur.x + x] = cur.c; lockFx.push({ x: cur.x + x, y: cur.y + y, life: 150 }); }
      }));
      const full = [];
      for (let y = 0; y < ROWS; y++) if (grid[y].every(c => c)) full.push(y);
      const cleared = full.length;
      if (cleared) {
        // astillas del color de cada caja despachada
        for (const y of full) for (let x = 0; x < COLS; x++) FX.burst(x * CELL + CELL / 2, y * CELL + CELL / 2, grid[y][x], 3, { speed: 190, life: 560, square: true, size: 3 });
        for (const y of full) { grid.splice(y, 1); grid.unshift(new Array(COLS).fill(0)); }
        if (!reduceMotion) full.forEach(y => fxRows.push({ y, life: 260 }));
        combo++;
        const base = [0, 100, 300, 500, 800][cleared] * level, extra = combo > 1 ? 50 * (combo - 1) * level : 0;
        lines += cleared; score += base + extra;
        const my = (full[0] + full[full.length - 1] + 1) / 2 * CELL;
        if (cleared === 4) { FX.pop(W / 2, my - 22, T.quad, '#fcbf49', 44); FX.flash('252,191,73', 0.28); FX.freeze(70); buzz([20, 30, 60]); }
        FX.pop(W / 2, my + (cleared === 4 ? 16 : 0), '+' + (base + extra), '#fef5e7', 26);
        if (combo > 1) FX.pop(W / 2, my + 40, T.combo + combo, '#7be495', 24);
        const nl = Math.floor(lines / 10) + 1;
        if (nl > level) { level = nl; FX.pop(W / 2, H * 0.2, T.levelUp + level + '!', '#7be495', 34); Sound.level(); }
        else Sound.line(cleared);
        FX.shake(cleared >= 4 ? 12 : 3 + cleared * 2); if (cleared < 4) buzz(14);
      } else { combo = 0; Sound.hit(); }
      spawn();
    }
    function move(d) { if (!collide(cur.m, cur.x + d, cur.y)) { cur.x += d; afterShift(); } }
    return {
      id: 'tetris', name: T.tetris, icon: 'tetris', W, H,
      help: T.tetrisHelp,
      controlHint: T.tetrisHint,
      controls: [
        { action: 'left', icon: '<span class="cb-ic">' + IC.left + '</span><span class="cb-sub">' + T.tLeft + '</span>', hold: true, aria: T.aLeft },
        { action: 'up', icon: '<span class="cb-ic">' + IC.rot + '</span><span class="cb-sub">' + T.tRot + '</span>', cls: 'cb-rot', aria: T.aRot },
        { action: 'right', icon: '<span class="cb-ic">' + IC.right + '</span><span class="cb-sub">' + T.tRight + '</span>', hold: true, aria: T.aRight },
        { action: 'down', icon: '<span class="cb-ic">' + IC.down + '</span><span class="cb-sub">' + T.tDown + '</span>', hold: true, aria: T.aDown },
        { action: 'fire', icon: '<span class="cb-ic">' + IC.drop + '</span><span class="cb-sub">' + T.tDrop + '</span>', cls: 'cb-drop', aria: T.aDrop },
        { action: 'hold', icon: '<span class="cb-ic">' + IC.swap + '</span><span class="cb-sub">' + T.tHold + '</span>', cls: 'cb-hold', aria: T.aHold }
      ], layout: 'tetris',
      get score() { return score; }, get over() { return over; },
      peekNext() { return nextK ? { m: SHAPES[nextK].m, c: SHAPES[nextK].c } : null; },
      peekHold() { return hold ? { m: SHAPES[hold].m, c: SHAPES[hold].c } : null; },
      info() { return T.level + level + ' · ' + T.lines + lines; },
      endNote() { return T.noteLvl(level, lines); },
      _s: () => ({ grid, cur, lines, level }),
      reset() {
        grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
        bag = newBag(); nextK = null; score = 0; lines = 0; level = 1; over = false; dropT = 0; combo = 0; clock = 0;
        hold = null; holdUsed = false; clearLockState(); fxRows = []; trails = []; lockFx = [];
        held = { left: false, right: false, down: false }; dasT = 0; dasDir = 0; dasCharged = false;
        spawn();
      },
      action(a, phase) {
        if (phase === 'up') { if (a === 'left' || a === 'right' || a === 'down') held[a] = false; return; }
        if (a === 'hold') { holdPiece(); return; }
        if (a === 'up') { const r = rotateM(cur.m); for (const k of [0, -1, 1, -2, 2]) { if (!collide(r, cur.x + k, cur.y)) { cur.m = r; cur.x += k; Sound.rotate(); afterShift(); break; } } return; }
        if (a === 'fire') {
          const y0 = cur.y; let n = 0; while (!collide(cur.m, cur.x, cur.y + 1)) { cur.y++; n++; }
          if (n > 1 && !reduceMotion) cur.m.forEach((row, yy) => row.forEach((v, xx) => { if (v && !(cur.m[yy - 1] && cur.m[yy - 1][xx])) trails.push({ x: cur.x + xx, y0: y0 + yy, y1: cur.y + yy, c: cur.c, life: 200 }); }));
          if (n) { Sound.thud(); FX.shake(2 + Math.min(4, n / 4)); buzz(8); const bw = cur.m[0].length * CELL; FX.burst(cur.x * CELL + bw / 2, (cur.y + cur.m.length) * CELL, 'rgba(254,245,231,.5)', 8, { speed: 90, life: 300, gravity: 0, angle: -Math.PI / 2, spread: Math.PI, size: 2 }); }
          score += n * 2; lock(); return;
        }
        if (a === 'left' || a === 'right') { move(a === 'left' ? -1 : 1); held[a] = true; dasDir = a === 'left' ? -1 : 1; dasT = 0; dasCharged = false; }
        if (a === 'down') { held.down = true; }
      },
      gesture(g) {
        if (g === 'tap' || g === 'U') this.action('up', 'down');
        else if (g === 'L') this.action('left', 'down');
        else if (g === 'R') this.action('right', 'down');
        else if (g === 'D') this.action('fire', 'down');
      },
      update(dt) {
        clock += dt;
        // Repetición al mantener: mueve una vez al pulsar, espera 150 ms y luego repite cada 55 ms
        if ((held.left && dasDir < 0) || (held.right && dasDir > 0)) {
          dasT += dt;
          const thresh = dasCharged ? 55 : 150;
          while (dasT >= thresh) { dasT -= thresh; move(dasDir); dasCharged = true; }
        } else { dasT = 0; dasCharged = false; }
        dropT += dt;
        const base = Math.max(70, 800 - (level - 1) * 70);
        const interval = held.down ? Math.min(45, base) : base;
        if (dropT >= interval) {
          dropT = 0;
          if (!collide(cur.m, cur.x, cur.y + 1)) {
            cur.y++; grounded = false; lockResets = 0;
            if (held.down) score += 1; // bajada rápida: 1 punto por celda
          } else { grounded = true; }
        }
        if (grounded) { lockT += dt; if (lockT >= LOCK_DELAY) { lock(); } }
        for (const list of [fxRows, trails, lockFx]) for (let i = list.length - 1; i >= 0; i--) { list[i].life -= dt; if (list[i].life <= 0) list.splice(i, 1); }
      },
      draw(ctx) {
        ctx.fillStyle = '#0b0805'; ctx.fillRect(0, 0, W, H);
        // retícula: un punto en cada cruce
        ctx.fillStyle = 'rgba(254,245,231,.07)';
        for (let y = 1; y < ROWS; y++) for (let x = 1; x < COLS; x++) ctx.fillRect(x * CELL - 0.5, y * CELL - 0.5, 1, 1);
        // caja: tapa clara arriba, sombra abajo y marco interior
        const block = (x, y, c) => {
          const px = x * CELL, py = y * CELL;
          ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(px + 1, py + 1, CELL - 2, CELL - 2, 5); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(px + 4, py + 3, CELL - 8, 3);
          ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.fillRect(px + 4, py + CELL - 6, CELL - 8, 3);
          ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 1; ctx.strokeRect(px + 6.5, py + 8.5, CELL - 13, CELL - 17);
        };
        // estela de la caída instantánea
        for (const t of trails) {
          const g = ctx.createLinearGradient(0, t.y0 * CELL, 0, t.y1 * CELL);
          g.addColorStop(0, 'rgba(254,245,231,0)'); g.addColorStop(1, 'rgba(254,245,231,' + (0.3 * t.life / 200).toFixed(3) + ')');
          ctx.fillStyle = g; ctx.fillRect(t.x * CELL + 3, t.y0 * CELL, CELL - 6, (t.y1 - t.y0) * CELL);
        }
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (grid[y][x]) block(x, y, grid[y][x]);
        if (cur && !over) {
          // sombra de dónde caerá: solo el contorno
          let gy = cur.y; while (!collide(cur.m, cur.x, gy + 1)) gy++;
          ctx.strokeStyle = cur.c; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5;
          cur.m.forEach((row, yy) => row.forEach((v, xx) => { if (v) { ctx.beginPath(); ctx.roundRect((cur.x + xx) * CELL + 2.5, (gy + yy) * CELL + 2.5, CELL - 5, CELL - 5, 4); ctx.stroke(); } }));
          ctx.globalAlpha = 1;
          cur.m.forEach((row, yy) => row.forEach((v, xx) => { if (v && cur.y + yy >= 0) block(cur.x + xx, cur.y + yy, cur.c); }));
        }
        // destello al fijar la pieza y al despachar filas
        for (const f of lockFx) { ctx.fillStyle = 'rgba(255,255,255,' + (0.55 * f.life / 150).toFixed(3) + ')'; ctx.fillRect(f.x * CELL + 1, f.y * CELL + 1, CELL - 2, CELL - 2); }
        for (const f of fxRows) { ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * f.life / 260).toFixed(3) + ')'; ctx.fillRect(0, f.y * CELL, W, CELL); }
        // aviso de peligro: el montón roza el techo
        let top = ROWS; for (let y = 0; y < ROWS && top === ROWS; y++) if (grid[y].some(c => c)) top = y;
        if (top < 5 && !over) {
          const g = ctx.createLinearGradient(0, 0, 0, CELL * 5);
          g.addColorStop(0, 'rgba(230,57,70,' + (0.2 + 0.16 * Math.sin(clock / 160)).toFixed(3) + ')'); g.addColorStop(1, 'rgba(230,57,70,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, CELL * 5);
        }
      }
    };
  }

  /* ============================================================
     EL CARPINTERO — el pájaro del bar entre troncos
  ============================================================ */
  function Flappy() {
    const W = 360, H = 560, GROUND = 70;
    const GRAV = 1500, FLAP = -420, SPEED = 165, GAP = 165, PW = 62, SPAWN = 1.45;
    let bird, pipes, score, over, started, spawnT, scroll, wing, dying, clock, stars, town;

    function trunk(ctx, x, y, h, capBottom) {
      if (h <= 0) return;
      const g = ctx.createLinearGradient(x, 0, x + PW, 0);
      g.addColorStop(0, '#5b3d24'); g.addColorStop(0.35, '#9a6c42'); g.addColorStop(0.7, '#7d5533'); g.addColorStop(1, '#4a3120');
      ctx.fillStyle = g; ctx.fillRect(x, y, PW, h);
      // vetas de la corteza
      ctx.strokeStyle = 'rgba(40,24,12,.5)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        const bx = x + 9 + i * 14 + hash(i + x * 0.01) * 4;
        ctx.beginPath(); ctx.moveTo(bx, y + 4); ctx.lineTo(bx + 2, y + h * 0.45); ctx.lineTo(bx - 1, y + h - 4); ctx.stroke();
      }
      // corte del tronco, con sus anillos
      const cy = capBottom ? y + h - 16 : y;
      ctx.fillStyle = '#3d2817'; ctx.beginPath(); ctx.roundRect(x - 5, cy, PW + 10, 16, 5); ctx.fill();
      ctx.fillStyle = '#d9b382'; ctx.beginPath(); ctx.roundRect(x - 3, cy + 2, PW + 6, 12, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(122,82,46,.7)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(x + PW / 2, cy + 8, PW * 0.36, 3.5, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + PW / 2, cy + 8, PW * 0.17, 1.6, 0, 0, TAU); ctx.stroke();
    }
    return {
      id: 'flappy', name: T.flappy, icon: 'flappy', W, H,
      help: T.flappyHelp,
      controlHint: T.flappyHint,
      controls: [{ action: 'fire', icon: T.fly, cls: 'cb-primary cb-flap', aria: T.aFly }], layout: 'row',
      get score() { return score; }, get over() { return over; },
      info() { return started ? T.pipes + score : T.tapToStart; },
      endNote() { return T.medals[score >= 30 ? 3 : score >= 15 ? 2 : score >= 5 ? 1 : 0]; },
      _s: () => ({ bird, pipes, dying }),
      reset() {
        bird = { x: 96, y: H / 2, vy: 0, r: 13, rot: 0 };
        pipes = []; score = 0; over = false; started = false; spawnT = 0; scroll = 0; wing = 0; dying = false; clock = 0;
        stars = Array.from({ length: 36 }, (_, i) => ({ x: hash(i) * W, y: hash(i + 50) * (H - GROUND - 150), r: 0.6 + hash(i + 90) * 1.1, ph: hash(i + 130) * TAU }));
        town = Array.from({ length: 14 }, (_, i) => ({ w: 34 + hash(i + 7) * 30, h: 46 + hash(i + 21) * 78, lit: hash(i + 33) }));
      },
      flap() {
        if (over || dying) return;
        started = true; bird.vy = FLAP; wing = 1; Sound.flap();
        FX.burst(bird.x - 10, bird.y + 4, ['#fef5e7', '#c9ccd1'], 2, { speed: 60, life: 420, gravity: 260, angle: Math.PI * 0.75, spread: 0.9, size: 2 });
      },
      action(a, phase) { if (phase !== 'up') this.flap(); },
      gesture() {}, onDown() { this.flap(); },
      die() {
        if (dying || over) return;
        dying = true; bird.vy = -230; Sound.crash(); FX.flash('255,255,255', 0.6); FX.shake(9); FX.freeze(80); buzz([30, 30, 70]);
        FX.burst(bird.x, bird.y, ['#fef5e7', '#e63946', '#20242b'], 14, { speed: 190, life: 800, gravity: 380, size: 3 });
      },
      update(dt) {
        const s = dt / 1000; clock += dt;
        wing = Math.max(0, wing - s * 4.5);
        if (dying) {   // cae dando vueltas; la partida acaba al tocar el suelo
          bird.vy += GRAV * s; bird.y += bird.vy * s; bird.rot += 9 * s;
          if (bird.y + bird.r >= H - GROUND) { bird.y = H - GROUND - bird.r; over = true; Sound.over(); FX.burst(bird.x, H - GROUND, 'rgba(201,168,118,.8)', 10, { speed: 110, life: 420, gravity: 300, angle: -Math.PI / 2, spread: Math.PI, size: 2.4 }); }
          return;
        }
        // dificultad progresiva: acelera y estrecha el hueco con la puntuación
        const speed = SPEED + Math.min(75, score * 2.5);
        scroll += speed * s;
        if (!started) { bird.y = H / 2 + Math.sin(clock / 250) * 8; bird.rot = 0; return; }
        bird.vy += GRAV * s; bird.y += bird.vy * s; bird.rot = clamp(bird.vy / 600, -0.5, 1.1);
        spawnT += s;
        if (spawnT >= SPAWN) { spawnT = 0; const gap = Math.max(120, GAP - score * 3); const gy = rand(70, H - GROUND - gap - 70); pipes.push({ x: W + 20, gy, gap, passed: false }); }
        pipes.forEach(p => p.x -= speed * s);
        pipes = pipes.filter(p => p.x + PW > -12);
        for (const p of pipes) {
          if (!p.passed && p.x + PW < bird.x) {
            p.passed = true; score++;
            if (score % 10 === 0) { Sound.level(); FX.pop(W / 2, H * 0.3, (LANG === 'es' ? '¡' : '') + score + '!', '#fcbf49', 46); FX.flash('252,191,73', 0.16); buzz([12, 30, 12]); }
            else { Sound.score(); FX.pop(bird.x + 26, bird.y - 22, '+1', '#fef5e7', 22); }
          }
          if (bird.x + bird.r > p.x && bird.x - bird.r < p.x + PW && (bird.y - bird.r < p.gy || bird.y + bird.r > p.gy + p.gap)) { this.die(); }
        }
        if (bird.y + bird.r > H - GROUND) { bird.y = H - GROUND - bird.r; this.die(); }
        if (bird.y - bird.r < 0) { bird.y = bird.r; bird.vy = 0; }
      },
      draw(ctx) {
        // cielo al atardecer, luna y estrellas
        const g = ctx.createLinearGradient(0, 0, 0, H - GROUND);
        g.addColorStop(0, '#1a1426'); g.addColorStop(0.55, '#3a2030'); g.addColorStop(1, '#7a3f2a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (const st of stars) { ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(clock / 900 + st.ph)); ctx.fillStyle = '#fef5e7'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(254,245,231,.1)'; ctx.beginPath(); ctx.arc(282, 92, 40, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f6e7c6'; ctx.beginPath(); ctx.arc(282, 92, 25, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(180,150,110,.35)'; ctx.beginPath(); ctx.arc(274, 86, 5, 0, TAU); ctx.arc(290, 100, 3.5, 0, TAU); ctx.fill();
        // el pueblo al fondo (se mueve despacio) con alguna ventana encendida
        const total = town.reduce((a, b) => a + b.w, 0);
        let bx = -((scroll * 0.18) % total);
        for (let k = 0; k < town.length * 2 && bx < W; k++) {
          const b = town[k % town.length];
          if (bx + b.w > 0) {
            ctx.fillStyle = '#20141a'; ctx.fillRect(bx, H - GROUND - b.h, b.w + 1, b.h);
            ctx.fillStyle = 'rgba(252,191,73,.55)';
            for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 2; wx++) if (hash(b.lit * 97 + wy * 3 + wx) > 0.55) ctx.fillRect(bx + 8 + wx * (b.w - 22), H - GROUND - b.h + 10 + wy * 18, 6, 8);
          }
          bx += b.w;
        }
        // arbustos cercanos
        ctx.fillStyle = '#2c2a1a';
        for (let i = -1; i < 8; i++) { const x = i * 62 - ((scroll * 0.45) % 62); ctx.beginPath(); ctx.arc(x + 20, H - GROUND + 6, 26, Math.PI, 0); ctx.arc(x + 50, H - GROUND + 8, 18, Math.PI, 0); ctx.fill(); }
        // troncos
        pipes.forEach(p => { trunk(ctx, p.x, 0, p.gy, true); trunk(ctx, p.x, p.gy + p.gap, H - GROUND - p.gy - p.gap, false); });
        // suelo con hierba
        ctx.fillStyle = '#3a2418'; ctx.fillRect(0, H - GROUND, W, GROUND);
        ctx.fillStyle = 'rgba(0,0,0,.22)';
        for (let i = -1; i < W / 24 + 1; i++) ctx.fillRect(i * 24 - (scroll % 24), H - GROUND + 12, 12, 5);
        ctx.fillStyle = '#7fa53c'; ctx.fillRect(0, H - GROUND, W, 6);
        ctx.fillStyle = '#a7c957';
        for (let i = -1; i < W / 12 + 1; i++) { const x = i * 12 - (scroll % 12); ctx.beginPath(); ctx.moveTo(x, H - GROUND + 1); ctx.lineTo(x + 3, H - GROUND - 6); ctx.lineTo(x + 6, H - GROUND + 1); ctx.fill(); }
        // el pájaro carpintero: plumaje negro y blanco, cresta roja y pico largo
        ctx.save();
        ctx.translate(bird.x, bird.y); ctx.rotate(bird.rot);
        const sq = 1 + wing * 0.1; ctx.scale(1 / sq, sq);
        ctx.fillStyle = '#20242b'; ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-25, -5); ctx.lineTo(-23, 6); ctx.fill();          // cola
        ctx.fillStyle = '#20242b'; ctx.beginPath(); ctx.ellipse(-2, 1, 14, 11, 0, 0, TAU); ctx.fill();                              // cuerpo
        ctx.fillStyle = '#fef5e7'; ctx.beginPath(); ctx.ellipse(1, 5, 9, 6, 0.15, 0, TAU); ctx.fill();                              // pecho
        ctx.fillStyle = '#20242b'; ctx.beginPath(); ctx.arc(9, -5, 8.5, 0, TAU); ctx.fill();                                        // cabeza
        ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.moveTo(3, -10); ctx.lineTo(4, -19); ctx.lineTo(9, -14); ctx.lineTo(12, -20); ctx.lineTo(15, -11); ctx.fill();   // cresta
        ctx.fillStyle = '#fef5e7'; ctx.beginPath(); ctx.ellipse(8, -1, 6, 3, 0.2, 0, TAU); ctx.fill();                              // mejilla
        ctx.fillStyle = '#f3c969'; ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(31, -3.5); ctx.lineTo(15, -1); ctx.fill();       // pico
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(11, -7, 3.3, 0, TAU); ctx.fill();
        ctx.fillStyle = '#0e0a08'; ctx.beginPath(); ctx.arc(dying ? 11 : 12, -7, dying ? 2.4 : 1.7, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(-4, 0); ctx.rotate(-0.25 - wing * 1.1 + (started && !dying ? Math.sin(clock / 70) * 0.12 : 0));                  // ala
        ctx.fillStyle = '#343a44'; ctx.beginPath(); ctx.ellipse(-3, 3, 10, 6, 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fef5e7'; ctx.fillRect(-9, 2, 3, 2); ctx.fillRect(-4, 4, 3, 2); ctx.fillRect(1, 3, 3, 2);
        ctx.restore();
        ctx.restore();
        if (!started) {
          ctx.fillStyle = 'rgba(254,245,231,.9)'; ctx.font = '600 16px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(T.tapToFly, W / 2, H / 2 - 70);
        }
      }
    };
  }

  /* ============================================================
     ROMPEMUROS — la bola, la barra y las ayudas del bar
  ============================================================ */
  function Arkanoid() {
    const W = 400, H = 520;
    const PAD_W = 76, PAD_WIDE = 118, PAD_H = 13, PAD_Y = H - 38, R = 7;
    const COLS = 8, ROWS = 5, BTOP = 64, BPAD = 10, BGAP = 6;
    const BW = (W - 2 * BPAD - (COLS - 1) * BGAP) / COLS, BH = 18;
    const ROWC = ['#e63946', '#f3863d', '#fcbf49', '#a7c957', '#7be495'];
    const KINDS = ['wide', 'multi', 'slow', 'life'];
    let pad, balls, bricks, drops, score, lives, over, launched, baseSpeed, padTarget, level, combo, wideT, slowT, clock, squash;
    let held = { left: false, right: false };

    // Un patrón distinto por nivel; desde el nivel 2 las filas altas aguantan 2 golpes.
    function build() {
      bricks = [];
      const pat = (level - 1) % 6;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        if (pat === 1 && (r + c) % 2 === 1) continue;                    // damero
        if (pat === 2 && (c < r || c >= COLS - r)) continue;             // pirámide
        if (pat === 3 && r % 2 === 1 && c > 1 && c < COLS - 2) continue; // almenas
        if (pat === 4 && Math.abs(c - 3.5) + Math.abs(r - 2) > 4) continue; // rombo
        if (pat === 5 && c % 3 === 2) continue;                          // columnas
        const hp = level > 1 && r < 2 ? 2 : 1;
        bricks.push({ x: BPAD + c * (BW + BGAP), y: BTOP + r * (BH + BGAP), c: ROWC[r], alive: true, hp, cracked: false, hit: 0 });
      }
    }
    function newBall() { return { x: pad.x, y: PAD_Y - R - 1, vx: 0, vy: 0, trail: [] }; }
    function resetBall() { launched = false; balls = [newBall()]; combo = 0; }
    const speedK = () => (slowT > 0 ? 0.7 : 1);
    // Mantiene un ángulo jugable: la bola nunca se queda casi horizontal (rebotes eternos).
    function enforceAngle(b) {
      const sp = Math.hypot(b.vx, b.vy) || 1, minVy = sp * 0.30;
      if (Math.abs(b.vy) < minVy) { b.vy = (b.vy < 0 ? -1 : 1) * minVy; b.vx = (b.vx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, sp * sp - b.vy * b.vy)); }
    }
    function give(kind, x, y) {
      Sound.power(); buzz([10, 20, 10]); FX.pop(x, y - 14, T.pw[kind], '#7be495', 24);
      FX.burst(x, y, ['#7be495', '#fef5e7', '#fcbf49'], 14, { speed: 160, life: 520, size: 3 });
      if (kind === 'wide') wideT = 12000;
      else if (kind === 'slow') slowT = 8000;
      else if (kind === 'life') lives = Math.min(5, lives + 1);
      else if (kind === 'multi') {
        const add = [];
        for (const b of balls) for (const a of [-0.45, 0.45]) {
          if (balls.length + add.length >= 5) break;
          const sp = Math.hypot(b.vx, b.vy) || baseSpeed, ang = Math.atan2(b.vy, b.vx) + a;
          const nb = { x: b.x, y: b.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, trail: [] }; enforceAngle(nb); add.push(nb);
        }
        balls.push(...add);
      }
    }
    // ayudas dibujadas (sin emojis: se ven igual en todos los móviles)
    function drawDrop(ctx, d) {
      ctx.save(); ctx.translate(d.x, d.y + Math.sin(clock / 180 + d.x) * 1.5);
      ctx.fillStyle = 'rgba(14,10,8,.75)'; ctx.strokeStyle = '#7be495'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill(); ctx.stroke();
      if (d.kind === 'wide') {         // caña de cerveza
        ctx.fillStyle = '#fcbf49'; ctx.beginPath(); ctx.roundRect(-5, -4, 9, 11, 2); ctx.fill();
        ctx.fillStyle = '#fef5e7'; ctx.beginPath(); ctx.roundRect(-6, -8, 11, 5, 2.5); ctx.fill();
        ctx.strokeStyle = '#fef5e7'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(5, 1, 3.5, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      } else if (d.kind === 'multi') { // tres olivas
        for (const [ox, oy] of [[-4.5, 2.5], [4.5, 2.5], [0, -4.5]]) { ctx.fillStyle = '#8fae3a'; ctx.beginPath(); ctx.arc(ox, oy, 4.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(ox + 1, oy - 0.5, 1.4, 0, TAU); ctx.fill(); }
      } else if (d.kind === 'slow') {  // cubito de hielo
        ctx.fillStyle = '#a9d8f0'; ctx.beginPath(); ctx.roundRect(-6.5, -6.5, 13, 13, 3); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(-4, -4, 5, 2); ctx.fillRect(-4, -4, 2, 5);
      } else drawBurger(ctx, 0, -1, 16, false);
      ctx.restore();
    }
    return {
      id: 'arkanoid', name: T.arkanoid, icon: 'arkanoid', W, H,
      help: T.arkHelp,
      controlHint: T.arkHint,
      controls: [
        { action: 'left', icon: IC.left, hold: true },
        { action: 'fire', icon: IC.dot, aria: T.aLaunch },
        { action: 'right', icon: IC.right, hold: true }
      ], layout: 'row',
      get score() { return score; }, get over() { return over; },
      info() { return T.level + level + ' · ' + '●'.repeat(Math.max(0, lives)) + '○'.repeat(Math.max(0, 3 - lives)); },
      endNote() { return T.noteWall(level); },
      _s: () => ({ pad, balls, bricks, drops, lives, level, give }),
      reset() {
        pad = { x: W / 2, w: PAD_W }; padTarget = pad.x; score = 0; lives = 3; over = false; level = 1; wideT = 0; slowT = 0; clock = 0; squash = 0;
        baseSpeed = 300; held = { left: false, right: false }; drops = []; build(); resetBall();
      },
      launch() {
        if (over || launched) return; launched = true;
        const ang = rand(-0.5, 0.5) - Math.PI / 2, b = balls[0];
        b.vx = Math.cos(ang) * baseSpeed; b.vy = Math.sin(ang) * baseSpeed; Sound.flap();
      },
      action(a, phase) {
        if (a === 'fire') { if (phase !== 'up') this.launch(); return; }
        if (a === 'left' || a === 'right') { held[a] = phase !== 'up'; }
      },
      gesture(g) { if (g === 'tap') this.launch(); },
      onDown(x) { padTarget = x; if (!launched) this.launch(); },
      onMove(x) { padTarget = x; },
      update(dt) {
        const s = dt / 1000; clock += dt;
        if (wideT > 0) wideT -= dt; if (slowT > 0) slowT -= dt;
        squash = Math.max(0, squash - s * 6);
        pad.w += ((wideT > 0 ? PAD_WIDE : PAD_W) - pad.w) * Math.min(1, 10 * s);
        if (held.left) padTarget -= 420 * s;
        if (held.right) padTarget += 420 * s;
        pad.x += (padTarget - pad.x) * Math.min(1, 18 * s);
        pad.x = clamp(pad.x, pad.w / 2, W - pad.w / 2);
        for (const b of bricks) if (b.hit > 0) b.hit -= dt;
        // ayudas que caen
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i]; d.y += 120 * s;
          if (d.y + 12 >= PAD_Y && d.y - 12 <= PAD_Y + PAD_H && Math.abs(d.x - pad.x) < pad.w / 2 + 12) { drops.splice(i, 1); give(d.kind, d.x, PAD_Y); }
          else if (d.y > H + 20) drops.splice(i, 1);
        }
        if (!launched) { balls[0].x = pad.x; balls[0].y = PAD_Y - R - 1; return; }
        const k = speedK();
        for (let bi = balls.length - 1; bi >= 0; bi--) {
          const ball = balls[bi];
          ball.trail.push(ball.x, ball.y); if (ball.trail.length > 16) ball.trail.splice(0, 2);
          ball.x += ball.vx * s * k; ball.y += ball.vy * s * k;
          if (ball.x - R < 0) { ball.x = R; ball.vx = Math.abs(ball.vx); Sound.wall(); }
          if (ball.x + R > W) { ball.x = W - R; ball.vx = -Math.abs(ball.vx); Sound.wall(); }
          if (ball.y - R < 0) { ball.y = R; ball.vy = Math.abs(ball.vy); Sound.wall(); }
          // la barra: según dónde golpee, sale con un ángulo u otro
          if (ball.vy > 0 && ball.y + R >= PAD_Y && ball.y + R <= PAD_Y + PAD_H + 6 && Math.abs(ball.x - pad.x) < pad.w / 2 + R) {
            const rel = clamp((ball.x - pad.x) / (pad.w / 2), -1, 1);
            const sp = Math.min(560, Math.hypot(ball.vx, ball.vy) * 1.02), ang = rel * 1.05 - Math.PI / 2;
            ball.vx = Math.cos(ang) * sp; ball.vy = Math.sin(ang) * sp; ball.y = PAD_Y - R - 1;
            Sound.hit(); combo = 0; squash = 1;
            FX.burst(ball.x, PAD_Y, 'rgba(254,245,231,.7)', 4, { speed: 80, life: 240, gravity: 0, angle: -Math.PI / 2, spread: 1.6, size: 1.8 });
          }
          // ladrillos
          for (const b of bricks) {
            if (!b.alive) continue;
            if (ball.x + R > b.x && ball.x - R < b.x + BW && ball.y + R > b.y && ball.y - R < b.y + BH) {
              b.hp--; combo++; b.hit = 110;
              const pts = 10 * Math.min(combo, 8); score += pts; Sound.brick(combo);
              const ox = Math.min(ball.x + R - b.x, b.x + BW - (ball.x - R));
              const oy = Math.min(ball.y + R - b.y, b.y + BH - (ball.y - R));
              if (ox < oy) ball.vx = -ball.vx; else ball.vy = -ball.vy;
              enforceAngle(ball);
              if (b.hp <= 0) {
                b.alive = false; FX.shake(3); buzz(8);
                FX.burst(b.x + BW / 2, b.y + BH / 2, [b.c, b.c, '#fef5e7'], 10, { speed: 170, life: 520, square: true, size: 3 });
                FX.pop(b.x + BW / 2, b.y + BH / 2, '+' + pts, combo >= 4 ? '#fcbf49' : '#fef5e7', combo >= 4 ? 24 : 18);
                if (drops.length < 2 && Math.random() < 0.16) drops.push({ x: b.x + BW / 2, y: b.y + BH / 2, kind: KINDS[(Math.random() * (lives >= 4 ? 3 : 4)) | 0] });
              } else { b.cracked = true; FX.shake(1.5); FX.burst(ball.x, ball.y, '#d9dde2', 4, { speed: 110, life: 300, size: 2 }); }
              break;
            }
          }
          if (ball.y - R > H) balls.splice(bi, 1);
        }
        if (!bricks.some(b => b.alive)) {
          score += 100 * level; FX.pop(W / 2, H * 0.42, T.cleared, '#fcbf49', 36); FX.pop(W / 2, H * 0.42 + 34, '+' + 100 * level, '#fef5e7', 26);
          FX.flash('252,191,73', 0.2); Sound.level(); buzz([20, 30, 40]);
          for (let i = 0; i < 5; i++) FX.burst(rand(40, W - 40), rand(80, 200), ROWC, 12, { speed: 200, life: 800, square: true, size: 3 });
          level++; baseSpeed = Math.min(440, baseSpeed * 1.08); drops = []; build(); resetBall();
          return;
        }
        if (!balls.length) {
          lives--; FX.shake(8); FX.flash('230,57,70', 0.3); buzz([40, 30, 40]);
          FX.burst(pad.x, H - 6, ['#e63946', '#fef5e7'], 16, { speed: 220, life: 600, gravity: 300, angle: -Math.PI / 2, spread: Math.PI, size: 3 });
          wideT = 0; slowT = 0; drops = [];
          if (lives <= 0) { over = true; Sound.crash(); Sound.over(); } else { resetBall(); Sound.lose(); }
        }
      },
      draw(ctx) {
        // pared de fondo: hiladas de ladrillo apenas insinuadas
        ctx.fillStyle = '#0b0805'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(254,245,231,.035)'; ctx.lineWidth = 1;
        for (let y = 0; y < H; y += 26) {
          ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
          for (let x = (y / 26) % 2 ? 26 : 0; x < W; x += 52) { ctx.beginPath(); ctx.moveTo(x + 0.5, y); ctx.lineTo(x + 0.5, y + 26); ctx.stroke(); }
        }
        bricks.forEach(b => {
          if (!b.alive) return;
          const g = ctx.createLinearGradient(0, b.y, 0, b.y + BH);
          g.addColorStop(0, b.c); g.addColorStop(1, 'rgba(0,0,0,.28)');
          ctx.fillStyle = b.c; ctx.beginPath(); ctx.roundRect(b.x, b.y, BW, BH, 4); ctx.fill();
          ctx.fillStyle = g; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.roundRect(b.x, b.y, BW, BH, 4); ctx.fill(); ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(b.x + 3, b.y + 3, BW - 6, 3);
          if (b.hp > 1) {        // reforzado: fleje de acero
            ctx.strokeStyle = 'rgba(235,238,242,.75)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.roundRect(b.x + 2, b.y + 2, BW - 4, BH - 4, 3); ctx.stroke();
            ctx.fillStyle = 'rgba(235,238,242,.9)'; ctx.fillRect(b.x + 5, b.y + BH / 2 - 1, 2, 2); ctx.fillRect(b.x + BW - 7, b.y + BH / 2 - 1, 2, 2);
          } else if (b.cracked) { // ya tocado: grieta
            ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(b.x + BW * .32, b.y + 2); ctx.lineTo(b.x + BW * .48, b.y + BH * .55); ctx.lineTo(b.x + BW * .38, b.y + BH - 2); ctx.moveTo(b.x + BW * .48, b.y + BH * .55); ctx.lineTo(b.x + BW * .66, b.y + BH * .4); ctx.stroke();
          }
          if (b.hit > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (0.6 * b.hit / 110).toFixed(3) + ')'; ctx.beginPath(); ctx.roundRect(b.x, b.y, BW, BH, 4); ctx.fill(); }
        });
        drops.forEach(d => drawDrop(ctx, d));
        // la barra: madera con cantos de latón; se aplasta un instante con cada golpe
        const ph = PAD_H * (1 - squash * 0.25), py = PAD_Y + (PAD_H - ph);
        const grd = ctx.createLinearGradient(0, py, 0, py + ph);
        grd.addColorStop(0, '#e0c48e'); grd.addColorStop(1, '#8b6f47');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.roundRect(pad.x - pad.w / 2, py, pad.w, ph, 6); ctx.fill();
        ctx.fillStyle = '#fcbf49'; ctx.beginPath(); ctx.roundRect(pad.x - pad.w / 2, py, 9, ph, [6, 2, 2, 6]); ctx.fill();
        ctx.beginPath(); ctx.roundRect(pad.x + pad.w / 2 - 9, py, 9, ph, [2, 6, 6, 2]); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(pad.x - pad.w / 2 + 11, py + 2, pad.w - 22, 2);
        // cuánto queda de cada ayuda
        if (wideT > 0) { ctx.fillStyle = '#fcbf49'; ctx.fillRect(pad.x - pad.w / 2, PAD_Y + PAD_H + 5, pad.w * clamp(wideT / 12000, 0, 1), 2.5); }
        if (slowT > 0) { ctx.fillStyle = '#a9d8f0'; ctx.fillRect(pad.x - pad.w / 2, PAD_Y + PAD_H + 9, pad.w * clamp(slowT / 8000, 0, 1), 2.5); }
        // bolas con estela
        for (const ball of balls) {
          for (let i = 0; i < ball.trail.length; i += 2) {
            const t = (i + 2) / ball.trail.length;
            ctx.globalAlpha = t * 0.3; ctx.fillStyle = slowT > 0 ? '#a9d8f0' : '#fcbf49';
            ctx.beginPath(); ctx.arc(ball.trail[i], ball.trail[i + 1], R * (0.35 + t * 0.6), 0, TAU); ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#fef5e7'; ctx.shadowColor = slowT > 0 ? 'rgba(169,216,240,.8)' : 'rgba(252,191,73,.7)'; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.arc(ball.x, ball.y, R, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
        }
        if (!launched && !over) {
          ctx.fillStyle = 'rgba(254,245,231,.85)'; ctx.font = '600 14px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(T.launchHint, W / 2, PAD_Y - 30);
        }
      }
    };
  }

  /* ============================================================
     MOTOR
  ============================================================ */
  const FACTORY = { snake: Snake, tetris: Tetris, flappy: Flappy, arkanoid: Arkanoid };
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const consoleEl = document.getElementById('console');
  const controlsEl = document.getElementById('controls');
  const hintEl = document.getElementById('hint');
  const hudEl = consoleEl.querySelector('.arc-hud');
  const overlay = document.getElementById('overlay');
  const elScore = document.getElementById('scoreVal');
  const elBest = document.getElementById('bestVal');
  const elInfo = document.getElementById('ahInfo');
  const elName = document.getElementById('ahName');
  const elEmoji = document.getElementById('ahEmoji');
  const ovIcon = document.getElementById('ovIcon');
  const ovTitle = document.getElementById('ovTitle');
  const ovText = document.getElementById('ovText');
  const ovBest = document.getElementById('ovBest');
  const ovBtn = document.getElementById('ovBtn');
  const btnPause = document.getElementById('btnPause');
  const btnRestart = document.getElementById('btnRestart');
  const btnMute = document.getElementById('btnMute');
  const nextWrap = document.getElementById('arcNext');
  const nextCanvas = document.getElementById('nextCanvas');
  const nctx = nextCanvas ? nextCanvas.getContext('2d') : null;
  const holdWrap = document.getElementById('arcHold');
  const holdCanvas = document.getElementById('holdCanvas');
  const hctx = holdCanvas ? holdCanvas.getContext('2d') : null;

  let game = null, state = 'idle', paused = false, lastT = 0, rafId = 0, lastScore = -1, lastInfo = '';
  // mientras se juega, la nieve de Navidad (js/nieve.js) se retira: taparía el tablero
  const jugando = (on) => document.documentElement.classList.toggle('is-jugando', on);

  // Mini-lienzos del HUD: "siguiente pieza" y "pieza reservada" (juegos que
  // exponen peekNext/peekHold, p.ej. Tetris). Así no se ensucia el tablero.
  function drawMini(mctx, mcanvas, piece) {
    if (!mctx) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const size = 40;
    if (mcanvas.width !== Math.round(size * dpr)) {
      mcanvas.width = Math.round(size * dpr);
      mcanvas.height = Math.round(size * dpr);
    }
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.imageSmoothingEnabled = true; mctx.imageSmoothingQuality = 'high';
    mctx.clearRect(0, 0, size, size);
    if (!piece) return;
    const m = piece.m, cols = m[0].length, rows = m.length;
    const cell = Math.floor(Math.min((size - 6) / cols, (size - 6) / rows));
    const ox = (size - cols * cell) / 2, oy = (size - rows * cell) / 2;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (!m[y][x]) continue;
      mctx.fillStyle = piece.c; mctx.beginPath();
      mctx.roundRect(ox + x * cell + 1, oy + y * cell + 1, cell - 2, cell - 2, 3); mctx.fill();
    }
  }
  function drawNext() { if (game && game.peekNext) drawMini(nctx, nextCanvas, game.peekNext()); }
  function drawHold() { if (game && game.peekHold) drawMini(hctx, holdCanvas, game.peekHold()); }

  // Altura de referencia ESTABLE para dimensionar el lienzo.
  // En móvil, al hacer scroll la barra del navegador se oculta/muestra y cambia
  // el "visual viewport"; si reaccionáramos a eso, el canvas crecería y encogería.
  // Usamos el "layout viewport" (clientHeight), que no cambia con el scroll, y nos
  // quedamos con la mayor altura vista para que nunca encoja (siempre lo más grande).
  let stableVH = 0, lastFitW = 0;
  function fit() {
    if (!game) return;
    const ar = game.W / game.H;
    const w = window.innerWidth;
    if (w !== lastFitW) { lastFitW = w; stableVH = 0; } // cambio real de ancho / orientación
    const vhNow = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
    if (vhNow > stableVH) stableVH = vhNow;
    const vh = stableVH;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 64;
    // Todo lo que NO es el tablero dentro de la consola (HUD + controles + hint
    // + sus márgenes) se mide directamente para no quedarnos cortos.
    const stageH = stage.offsetHeight || 0;
    const nonStage = Math.max(0, consoleEl.offsetHeight - stageH);
    // Respiro = hueco bajo la nav + aire inferior (menos en móvil para ganar tamaño).
    const breathing = vh <= 760 ? 26 : 48;
    const availH = Math.max(160, vh - navH - nonStage - breathing);
    // Limitamos SOLO el tablero (no la consola): así los controles mantienen un
    // ancho cómodo y el lienzo se hace tan grande como permita la altura disponible.
    const byWidth = consoleEl.clientWidth;
    const maxW = Math.min(480, byWidth, Math.max(160, availH * ar));
    stage.style.maxWidth = Math.round(maxW) + 'px';
    stage.style.setProperty('--play-w', byWidth + 'px');
    if (overlay.classList.contains('show')) fitOverlay();
  }
  let fitRAF = 0;
  const scheduleFit = () => { if (fitRAF) return; fitRAF = requestAnimationFrame(() => { fitRAF = 0; fit(); }); };
  // Solo re-ajustamos en cambios reales (rotación / tamaño de ventana), NO al
  // hacer scroll. No escuchamos visualViewport.resize a propósito: es lo que se
  // dispara al ocultarse/mostrarse la barra del navegador durante el scroll.
  window.addEventListener('resize', scheduleFit, { passive: true });
  window.addEventListener('orientationchange', scheduleFit, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);

  function setupCanvas() {
    // DPR hasta 3 para nitidez en pantallas retina/móvil (los lienzos son pequeños, coste bajo).
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(game.W * dpr);
    canvas.height = Math.round(game.H * dpr);
    canvas.style.aspectRatio = game.W + ' / ' + game.H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }

  const ARIA_ACTIONS = T.actions;
  function renderControls() {
    controlsEl.innerHTML = '';
    controlsEl.dataset.layout = game.layout || 'row';
    (game.controls || []).forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cbtn ' + (c.cls || '');
      b.innerHTML = c.icon;
      b.setAttribute('aria-label', c.aria || ARIA_ACTIONS[c.action] || c.action);
      const down = (e) => { e.preventDefault(); b.classList.add('pressed'); Sound.ensure(); doAction(c.action, 'down'); };
      const up = (e) => { e.preventDefault(); b.classList.remove('pressed'); if (c.hold) doAction(c.action, 'up'); };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointerleave', up);
      b.addEventListener('pointercancel', up);
      controlsEl.appendChild(b);
    });
  }

  function doAction(action, phase) {
    if (state !== 'playing' || paused) return;
    if (game.action) game.action(action, phase);
  }

  function load(id) {
    Sound.stop(); FX.clear();
    game = FACTORY[id]();
    game.reset();
    setupCanvas();
    renderControls();
    elName.textContent = game.name;
    elEmoji.src = pix(game.icon);
    elInfo.textContent = game.info ? game.info() : '';
    hintEl.innerHTML = game.controlHint || '';
    elScore.textContent = '0';
    elBest.textContent = Best.get(id);
    document.querySelectorAll('.arc-card').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.game === id)));
    if (nextWrap) nextWrap.hidden = !game.peekNext;
    if (holdWrap) holdWrap.hidden = !game.peekHold;
    state = 'idle'; paused = false; lastScore = -1; lastInfo = ''; jugando(false);
    showOverlay('start');
    fit(); draw();
  }

  function showOverlay(kind, opts) {
    opts = opts || {};
    overlay.classList.add('show');
    ovBest.hidden = true;
    if (kind === 'start') {
      ovIcon.src = pix(game.icon);
      ovTitle.textContent = game.name;
      ovText.innerHTML = game.help;
      setBtn(IC.right, T.play);
    } else if (kind === 'over') {
      ovIcon.src = pix(opts.newBest ? 'trophy' : 'gameover');
      ovTitle.textContent = T.over;
      const note = game.endNote ? game.endNote() : '';
      ovText.innerHTML = T.scoreLbl + '<strong>' + game.score + '</strong>' + (note ? '<br><span class="arc-note">' + note + '</span>' : '');
      ovBest.hidden = !opts.newBest;
      setBtn(IC.retry, T.retry);
    } else if (kind === 'pause') {
      ovIcon.src = pix('pause');
      ovTitle.textContent = T.pause;
      ovText.innerHTML = T.pauseText;
      setBtn(IC.right, T.resume);
    }
    fitOverlay();
  }
  function setBtn(icon, label) { ovBtn.innerHTML = icon + '<span>' + label + '</span>'; }
  function focusConsole(smooth) {
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 64;
    const avail = window.innerHeight - navH;                        // hueco libre bajo la barra superior
    let r = consoleEl.getBoundingClientRect();
    // si la consola no cabe entera (móvil en horizontal), manda el cartel: que se vea con su botón
    if (r.height > avail && overlay.classList.contains('show')) r = overlay.getBoundingClientRect();
    const free = avail - r.height;
    const top = r.top + window.scrollY - navH - Math.max(8, free / 2);
    window.scrollTo({ top: Math.max(0, top), behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  }
  function hideOverlay() {
    overlay.classList.remove('show');
    // si el cartel sobresalía del tablero, se le deja terminar de desvanecerse antes de volver a recortar
    setTimeout(() => { if (!overlay.classList.contains('show')) stage.classList.remove('ov-wide'); }, 400);
  }

  // El cartel tiene que caber SIEMPRE, con su botón entero. Se mide de verdad (así cuenta también el tamaño de letra
  // que tenga puesto el móvil) y se prueba en tres pasos: tal cual → compacto (sin dibujo, letra más justa) →
  // por fuera del tablero (una tarjeta centrada sobre él, tan alta como haga falta).
  const ovIn = overlay.querySelector('.arc-ov-in');
  function fitOverlay() {
    if (!ovIn) return;
    overlay.classList.remove('is-tight', 'is-wide'); stage.classList.remove('ov-wide');
    const fits = () => {
      const cs = getComputedStyle(overlay);
      const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      return ovIn.offsetHeight <= overlay.clientHeight - padY + 1 && ovIn.scrollWidth <= ovIn.clientWidth + 1;
    };
    if (fits()) return;
    overlay.classList.add('is-tight');
    if (fits()) return;
    overlay.classList.add('is-wide'); stage.classList.add('ov-wide');
  }

  function start() {
    Sound.ensure();
    Sound.stop(); FX.clear();
    game.reset();
    state = 'playing'; paused = false; lastScore = -1; lastInfo = ''; jugando(true);
    hideOverlay(); fit();
    elScore.textContent = '0';
  }

  function endGame() {
    state = 'over'; jugando(false);
    FX.shake(9);
    const nb = Best.set(game.id, game.score);
    if (nb) {
      elBest.textContent = game.score;
      const cardBest = document.querySelector('[data-best="' + game.id + '"]');
      if (cardBest) cardBest.textContent = game.score;
    }
    showOverlay('over', { newBest: nb });
  }

  function togglePause() {
    if (state === 'playing') { paused = true; state = 'paused'; showOverlay('pause'); jugando(false); }
    else if (state === 'paused') { paused = false; state = 'playing'; hideOverlay(); lastT = performance.now(); jugando(true); }
  }

  function draw() {
    ctx.clearRect(0, 0, game.W, game.H);
    let ox = 0, oy = 0;
    if (shakeAmt > 0.4) {
      ox = (Math.random() * 2 - 1) * shakeAmt;
      oy = (Math.random() * 2 - 1) * shakeAmt;
      shakeAmt *= 0.86;
    } else { shakeAmt = 0; }
    ctx.save(); if (ox || oy) ctx.translate(ox, oy);
    game.draw(ctx);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    FX.draw(ctx, game.W, game.H);       // partículas, textos flotantes y destello, por encima del juego
    ctx.restore();
    drawNext(); drawHold();
  }

  /* Bucle con paso de simulación fijo (físicas deterministas e idénticas a
     cualquier framerate). Se acumula el tiempo real y se avanza la lógica en
     pasos fijos; el render ocurre una vez por frame. */
  const SIM_STEP = 1000 / 120;
  let acc = 0;
  function loop(t) {
    rafId = requestAnimationFrame(loop);
    let frame = t - (lastT || t);
    lastT = t;
    if (frame < 0) frame = 0; else if (frame > 250) frame = 250;
    if (state !== 'paused') FX.update(frame);
    if (state === 'playing' && !paused && FX.freezeT > 0) { FX.freezeT -= frame; acc = 0; }   // micro-pausa de impacto
    else if (state === 'playing' && !paused) {
      acc += frame;
      let steps = 0;
      while (acc >= SIM_STEP && steps < 6) {
        game.update(SIM_STEP);
        acc -= SIM_STEP; steps++;
        if (game.over) { acc = 0; break; }
      }
      if (steps === 6) acc = 0; // descarta backlog tras un parón largo
      if (game.score !== lastScore) { lastScore = game.score; elScore.textContent = game.score; }
      const info = game.info ? game.info() : '';
      if (info !== lastInfo) { lastInfo = info; elInfo.textContent = info; }
      if (game.over) endGame();
    } else { acc = 0; }
    draw();
  }

  /* ---------- entrada global ---------- */
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'fire', KeyC: 'hold' };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP') { e.preventDefault(); togglePause(); return; }
    if (e.code === 'KeyR') { e.preventDefault(); start(); return; }
    if (e.code === 'KeyM') { e.preventDefault(); btnMute.click(); return; }
    if ((e.code === 'Enter' || e.code === 'Space') && (state === 'idle' || state === 'over')) { e.preventDefault(); start(); return; }
    if (state === 'paused' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); togglePause(); return; }
    const action = KEYMAP[e.code];
    if (action) {
      e.preventDefault();
      if (!e.repeat) { Sound.ensure(); doAction(action, 'down'); }
    }
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) doAction(action, 'up');
  });

  /* gestos / puntero sobre el canvas */
  let pDown = false, sx = 0, sy = 0, moved = false;
  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * game.W, y: (e.clientY - r.top) / r.height * game.H };
  }
  stage.addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || paused) return;
    e.preventDefault(); Sound.ensure();
    pDown = true; moved = false;
    const p = toLogical(e); sx = p.x; sy = p.y;
    if (game.onDown) game.onDown(p.x, p.y);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pDown) return;
    const p = toLogical(e);
    if (Math.abs(p.x - sx) > 8 || Math.abs(p.y - sy) > 8) moved = true;
    if (game.onMove) game.onMove(p.x, p.y);
  });
  function pUp(e) {
    if (!pDown) return; pDown = false;
    const p = toLogical(e);
    const dx = p.x - sx, dy = p.y - sy, ad = Math.hypot(dx, dy);
    let g;
    if (ad < 16) g = 'tap';
    else if (Math.abs(dx) > Math.abs(dy)) g = dx > 0 ? 'R' : 'L';
    else g = dy > 0 ? 'D' : 'U';
    if (state === 'playing' && !paused && game.gesture) game.gesture(g);
  }
  stage.addEventListener('pointerup', pUp);
  stage.addEventListener('pointercancel', () => { pDown = false; });

  /* botones HUD / overlay */
  ovBtn.addEventListener('click', () => { (state === 'paused') ? togglePause() : start(); });
  btnPause.addEventListener('click', togglePause);
  btnRestart.addEventListener('click', start);
  btnMute.addEventListener('click', () => {
    Sound.muted = !Sound.muted;
    localStorage.setItem('wp_arc_muted', Sound.muted ? '1' : '0');
    btnMute.innerHTML = Sound.muted ? ICON_MUTED : ICON_SOUND;
    btnMute.setAttribute('aria-pressed', String(Sound.muted));
  });
  if (Sound.muted) { btnMute.innerHTML = ICON_MUTED; btnMute.setAttribute('aria-pressed', 'true'); }

  /* selector de juegos */
  document.querySelectorAll('.arc-card').forEach(card => {
    const id = card.dataset.game;
    const b = card.querySelector('[data-best]'); if (b) b.textContent = Best.get(id);
    card.addEventListener('click', () => {
      load(id);
      focusConsole(true);
    });
  });

  /* pausa al ocultar la pestaña */
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') togglePause(); });
  window.addEventListener('blur', () => { if (state === 'playing') togglePause(); });

  /* arranque: respeta el #hash (arcade.html#almacen) o La Serpiente por defecto.
     Se aceptan los nombres en castellano y catalán, y los identificadores internos antiguos. */
  const ALIAS = { serpiente: 'snake', serp: 'snake', almacen: 'tetris', magatzem: 'tetris', carpintero: 'flappy', picot: 'flappy', rompemuros: 'arkanoid', trencamurs: 'arkanoid' };
  const hashGame = () => { const h = (location.hash || '').replace('#', '').toLowerCase(); return FACTORY[h] ? h : (ALIAS[h] || null); };
  const first = hashGame();
  load(first || 'snake');
  if (first) {
    requestAnimationFrame(() => focusConsole(false));
  }
  window.addEventListener('hashchange', () => {
    const h = hashGame();
    if (h) { load(h); focusConsole(true); }
  });
  // gancho para pruebas automáticas
  window.__arc = { game: () => game, state: () => state, FX, load, start, showOverlay };
  lastT = performance.now();
  rafId = requestAnimationFrame(loop);
})();
