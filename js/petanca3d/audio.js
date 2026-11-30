/* Sonido sintetizado con WebAudio (sin archivos): grava, metal, aplausos y pájaros */
export const Audio = {
  ctx: null, master: null, noiseBuf: null, birdsT: 0,
  muted: (() => { try { return localStorage.getItem('wpk_p3d_muted') === '1'; } catch (e) { return false; } })(),

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('wpk_p3d_muted', m ? '1' : '0'); } catch (e) {}
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  },
  _noise(dur, freq, q, vol, type = 'lowpass', when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  },
  _tone(freq, dur, vol, type = 'sine', when = 0, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  /* golpe sordo de la bola al caer en la grava (fuerza 0..1) */
  land(f) { this._noise(0.18 + f * 0.12, 260 + f * 250, 0.8, 0.35 + f * 0.45); this._noise(0.35, 1800, 0.6, 0.05 + f * 0.08, 'bandpass', 0.02); },
  roll(f) { this._noise(0.12, 900, 0.5, 0.02 + f * 0.04, 'bandpass'); },
  /* choque metal-metal (o metal-madera para el boliche) */
  clack(f, wood) {
    if (wood) { this._tone(820, 0.06, 0.12 + f * 0.2, 'triangle'); this._noise(0.05, 2400, 1, 0.08 + f * 0.1, 'bandpass'); return; }
    [2650, 3720, 5180].forEach((fr, i) => this._tone(fr * (0.98 + Math.random() * 0.04), 0.25 - i * 0.05, (0.16 + f * 0.3) / (i + 1)));
    this._noise(0.04, 6000, 0.7, 0.2 + f * 0.25, 'highpass');
  },
  board() { this._tone(140, 0.18, 0.3, 'triangle', 0, 0.6); this._noise(0.1, 500, 1, 0.2); },
  whoosh() { this._noise(0.45, 900, 0.9, 0.06, 'bandpass'); },
  applause(n = 1) {
    if (!this.ctx) return;
    const claps = Math.round(36 * n);
    for (let i = 0; i < claps; i++) this._noise(0.05, 1500 + Math.random() * 1500, 1.2, 0.05 + Math.random() * 0.07, 'bandpass', Math.random() * 1.6);
  },
  ooh() { this._tone(220, 0.9, 0.05, 'sawtooth', 0, 1.25); this._tone(277, 0.9, 0.035, 'sawtooth', 0.02, 1.2); },
  ui() { this._tone(660, 0.06, 0.06, 'triangle'); },
  sting() { [392, 523, 659, 784].forEach((f, i) => this._tone(f, 0.25, 0.08, 'triangle', i * 0.07)); },
  /* pájaros de fondo de vez en cuando */
  tick(dt) {
    if (!this.ctx || this.muted) return;
    this.birdsT -= dt;
    if (this.birdsT < 0) {
      this.birdsT = 3 + Math.random() * 7;
      const base = 2600 + Math.random() * 1600, n = 2 + (Math.random() * 4 | 0);
      for (let i = 0; i < n; i++) this._tone(base * (0.9 + Math.random() * 0.25), 0.07, 0.012, 'sine', i * 0.11, 1.35);
    }
  }
};
