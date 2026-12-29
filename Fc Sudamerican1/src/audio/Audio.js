// Sonido generado por código (Web Audio): ambiente de estadio, efectos de
// juego y música original. No se usa ningún archivo de audio externo.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.35, music: 0.3, sfx: 0.55, crowd: 0.35 };
    this.track = null;
    this.timer = null;
    this.crowdLevel = 0;
    this.crowdOn = false;
    this.crowdTension = 0;
    this.chantT = 0;
    this.drumT = 0;
    this.stadiumScale = 1;
  }

  /** Debe llamarse tras un gesto del usuario (los navegadores lo exigen). */
  init(external) {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !external) return;
    const ctx = external || new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -9; comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.crowdBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.crowdBus.connect(this.master);
    // Bus de reverberación de estadio (IR sintética cacheada)
    if (ctx.createConvolver) {
      this.reverbBus = ctx.createGain();
      this.reverbWet = ctx.createGain();
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this.buildStadiumIR(ctx, this.stadiumScale);
      this.reverbWet.gain.value = 0.24;
      this.reverbBus.connect(this.convolver).connect(this.reverbWet).connect(this.master);
    }
    // Ruido blanco reutilizable
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // Ruido marrón (grave) para el murmullo
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
    this.applyVolumes();
    if (this.pending) { const p = this.pending; this.pending = null; this.music(p); }
  }

  buildStadiumIR(ctx, scale = 1) {
    const dur = Math.max(0.55, Math.min(1.45, 0.95 * scale));
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    const early = [Math.floor(ctx.sampleRate * 0.022), Math.floor(ctx.sampleRate * 0.044), Math.floor(ctx.sampleRate * 0.072)];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.7);
        const w = Math.random() * 2 - 1;
        lp = lp * 0.72 + w * 0.28;
        data[i] = lp * env * 0.45;
      }
      for (let e = 0; e < early.length; e++) {
        const idx = early[e] + ch * 19;
        if (idx < len) data[idx] += 0.24 / (e + 1);
      }
    }
    return buf;
  }

  setStadiumScale(scale = 1) {
    this.stadiumScale = Math.max(0.65, Math.min(1.45, scale || 1));
    if (this.ctx && this.convolver) {
      this.convolver.buffer = this.buildStadiumIR(this.ctx, this.stadiumScale);
      if (this.reverbWet) this.reverbWet.gain.setTargetAtTime(0.18 + this.stadiumScale * 0.08, this.ctx.currentTime, 0.1);
    }
  }

  sfxRoute(pos, wetAmount = 0.28) {
    if (!this.ctx || !pos) return this.sfxBus;
    const ctx = this.ctx;
    const x = pos.x || 0, z = pos.z || 0;
    const dist = Math.hypot(x * 0.8, z);
    const atten = Math.max(0.56, Math.min(1, 1 - dist / 125));
    const gain = ctx.createGain();
    gain.gain.value = atten;
    let outNode = gain;
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.78, Math.min(0.78, x / 54));
      gain.connect(pan);
      outNode = pan;
    }
    outNode.connect(this.sfxBus);
    if (this.reverbBus) {
      const wet = ctx.createGain();
      wet.gain.value = Math.min(0.62, wetAmount + (1 - atten) * 0.65) * this.vol.sfx;
      outNode.connect(wet).connect(this.reverbBus);
    }
    return gain;
  }

  setVolumes(v) {
    Object.assign(this.vol, v);
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master * 0.52, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.72, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx * 0.85, t, 0.05);
    this.crowdBus.gain.setTargetAtTime(this.vol.crowd * 0.65, t, 0.05);
  }

  // ---------------------------------------------------------------- utilidades
  noiseSrc(buf = this.noise, loop = false) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = loop;
    if (loop) s.loopStart = Math.random();
    return s;
  }

  env(g, t, a, peak, d) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  burst(bus, { freq = 1000, q = 1, type = 'bandpass', a = 0.01, d = 0.2, peak = 0.5, f2, delay = 0, buf }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = this.noiseSrc(buf || this.noise);
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    const g = ctx.createGain();
    this.env(g, t, a, peak, d);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + a + d + 0.05);
  }

  tone(bus, { freq, f2, type = 'sine', a = 0.005, d = 0.2, peak = 0.4, delay = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    const g = ctx.createGain();
    this.env(g, t, a, peak, d);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + a + d + 0.05);
  }

  // ------------------------------------------------------------------ efectos
  kick(power = 0.5, soft = false, meta = {}) {
    if (!this.ctx) return;
    const p = Math.min(1, Math.max(0.15, power));
    const out = this.sfxRoute(meta.pos, 0.24 + p * 0.16);
    if (meta.type === 'header') {
      this.tone(out, { freq: 125 + p * 35, f2: 52, d: 0.095, peak: 0.48 * p + 0.12 });
      this.burst(out, { freq: 950, q: 0.9, d: 0.045, peak: 0.18 * p, type: 'bandpass' });
      return;
    }
    this.tone(out, { freq: 150 + p * 60, f2: 48, d: 0.11, peak: (soft ? 0.35 : 0.75) * p + 0.1 });
    this.burst(out, { freq: 2600, q: 0.8, d: 0.035, peak: 0.25 * p, type: 'highpass' });
    if (meta.kind === 'power' || meta.kind === 'knuckle') {
      this.tone(out, { freq: 105, f2: 36, d: 0.14, peak: 0.42 * p });
    }
    if ((meta.spin || 0) > 0.42 || meta.kind === 'trivela' || meta.kind === 'finesse') {
      this.burst(out, { freq: 1850, f2: 3600, q: 1.8, a: 0.015, d: 0.16, peak: 0.2 * p, type: 'bandpass' });
    }
  }

  feint(kind = 'cut', aerial = false) {
    if (!this.ctx) return;
    const isHigh = aerial || kind === 'sombrero' || kind === 'rainbow' || kind === 'lambretta_falcao' || kind === 'espuela_ricardinho';
    this.burst(this.sfxBus, {
      freq: isHigh ? 1420 : 880, f2: isHigh ? 2450 : 1950, q: 1.2, a: 0.01, d: 0.09, peak: 0.14, type: 'bandpass',
    });
  }

  nutmeg() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 440, f2: 1120, d: 0.11, peak: 0.18, type: 'triangle' });
    this.burst(this.sfxBus, { freq: 1850, f2: 3200, q: 1.5, a: 0.008, d: 0.08, peak: 0.15, type: 'bandpass' });
  }

  tacticPing() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 740, f2: 960, d: 0.08, peak: 0.11, type: 'sine' });
  }

  bounce(v = 3, pos) {
    if (!this.ctx) return;
    const p = Math.min(1, v / 12);
    const out = this.sfxRoute(pos, 0.16);
    this.tone(out, { freq: 120, f2: 60, d: 0.07, peak: 0.25 * p + 0.03 });
  }

  post(speed = 15, pos) {
    if (!this.ctx) return;
    const p = Math.min(1, speed / 22) * 0.5 + 0.2;
    const out = this.sfxRoute(pos, 0.45);
    for (const [f, d] of [[820, 0.5], [1310, 0.38], [2090, 0.25], [3120, 0.16]]) {
      this.tone(out, { freq: f, d, peak: p * 0.3, type: 'triangle' });
    }
    this.burst(out, { freq: 3000, type: 'highpass', d: 0.03, peak: 0.4 });
  }

  net(pos) {
    if (!this.ctx) return;
    const out = this.sfxRoute(pos, 0.32);
    this.burst(out, { freq: 5200, f2: 1800, q: 0.6, a: 0.02, d: 0.32, peak: 0.3 });
  }

  tackle(slide, pos) {
    if (!this.ctx) return;
    const out = this.sfxRoute(pos, 0.22);
    this.burst(out, { freq: 420, q: 0.7, d: slide ? 0.3 : 0.12, peak: 0.4, type: 'lowpass', buf: this.brown });
    this.tone(out, { freq: 95, f2: 55, d: 0.1, peak: 0.35 });
  }

  trap(pos) {
    if (!this.ctx) return;
    const out = this.sfxRoute(pos, 0.18);
    this.tone(out, { freq: 145, f2: 85, d: 0.065, peak: 0.18, type: 'sine' });
    this.burst(out, { freq: 620, q: 0.8, a: 0.005, d: 0.05, peak: 0.12, type: 'lowpass' });
  }

  block(pos) {
    if (!this.ctx) return;
    const out = this.sfxRoute(pos, 0.28);
    this.tone(out, { freq: 118, f2: 54, d: 0.1, peak: 0.34, type: 'triangle' });
    this.burst(out, { freq: 950, q: 0.9, d: 0.075, peak: 0.28, type: 'bandpass' });
  }

  shoulderBump(pos) {
    if (!this.ctx) return;
    const out = this.sfxRoute(pos, 0.2);
    this.tone(out, { freq: 86, f2: 44, d: 0.095, peak: 0.28, type: 'sine' });
    this.burst(out, { freq: 340, q: 0.6, d: 0.08, peak: 0.22, type: 'lowpass', buf: this.brown });
  }

  whistle(kind = 'short', pos) {
    if (!this.ctx) return;
    const blasts = {
      short: [[0, 0.28]], long: [[0, 0.7]], goal: [[0, 0.55]],
      half: [[0, 0.35], [0.5, 0.7]], full: [[0, 0.32], [0.45, 0.32], [0.9, 1.0]],
    }[kind] || [[0, 0.3]];
    const ctx = this.ctx;
    const out = this.sfxRoute(pos, 0.42);
    for (const [off, dur] of blasts) {
      const t = ctx.currentTime + off;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.1, t + 0.02);
      g.gain.setValueAtTime(0.1, t + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2950; bp.Q.value = 6;
      // Trino de la bolita del silbato
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 31;
      const lg = ctx.createGain();
      lg.gain.value = 0.35;
      const trem = ctx.createGain();
      trem.gain.value = 0.7;
      lfo.connect(lg).connect(trem.gain);
      for (const f of [2860, 2985]) {
        const o = ctx.createOscillator();
        o.type = 'square'; o.frequency.value = f;
        o.connect(bp);
        o.start(t); o.stop(t + dur + 0.05);
      }
      bp.connect(trem).connect(g).connect(out);
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
  }

  ui(kind = 'move') {
    if (!this.ctx) return;
    if (kind === 'move') this.tone(this.sfxBus, { freq: 660, d: 0.05, peak: 0.12, type: 'triangle' });
    else if (kind === 'ok') {
      this.tone(this.sfxBus, { freq: 520, d: 0.07, peak: 0.16, type: 'triangle' });
      this.tone(this.sfxBus, { freq: 780, d: 0.12, peak: 0.16, type: 'triangle', delay: 0.06 });
    } else this.tone(this.sfxBus, { freq: 330, f2: 220, d: 0.1, peak: 0.14, type: 'triangle' });
  }

  perfectShot() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 620, f2: 1180, d: 0.14, peak: 0.22, type: 'triangle' });
    this.tone(this.sfxBus, { freq: 920, f2: 1480, d: 0.12, peak: 0.16, type: 'sine', delay: 0.03 });
  }

  cardSting(red = false) {
    if (!this.ctx) return;
    if (red) {
      this.tone(this.sfxBus, { freq: 310, f2: 210, d: 0.28, peak: 0.24, type: 'sawtooth' });
      this.tone(this.sfxBus, { freq: 230, f2: 145, d: 0.36, peak: 0.24, type: 'sawtooth', delay: 0.16 });
    } else {
      this.tone(this.sfxBus, { freq: 540, f2: 420, d: 0.2, peak: 0.18, type: 'triangle' });
    }
  }

  subChime() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 660, d: 0.09, peak: 0.15, type: 'sine' });
    this.tone(this.sfxBus, { freq: 880, d: 0.14, peak: 0.15, type: 'sine', delay: 0.08 });
  }

  heartbeat() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 76, f2: 42, d: 0.11, peak: 0.24, type: 'sine' });
    this.tone(this.sfxBus, { freq: 64, f2: 38, d: 0.13, peak: 0.18, type: 'sine', delay: 0.16 });
  }

  trophyFanfare() {
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(this.sfxBus, { freq: f, d: i === 3 ? 0.45 : 0.18, peak: 0.18, type: 'triangle', delay: i * 0.09 });
    });
  }

  powerupPickup(kind = 'turbo') {
    if (!this.ctx) return;
    const base = kind === 'cannon' ? 380 : kind === 'magnet' ? 520 : kind === 'shield' ? 440 : 600;
    this.tone(this.sfxBus, { freq: base, f2: base * 1.45, d: 0.13, peak: 0.22, type: 'triangle' });
    this.tone(this.sfxBus, { freq: base * 1.5, f2: base * 2, d: 0.16, peak: 0.18, type: 'sine', delay: 0.06 });
  }

  comboTick(count = 2) {
    if (!this.ctx) return;
    const f = Math.min(1180, 460 + Math.max(0, count - 2) * 58);
    this.tone(this.sfxBus, { freq: f, d: 0.09, peak: 0.14, type: 'sine' });
  }

  onFireIgnite() {
    if (!this.ctx) return;
    this.burst(this.sfxBus, { freq: 900, f2: 2600, q: 1.1, a: 0.02, d: 0.26, peak: 0.24, type: 'bandpass' });
    this.tone(this.sfxBus, { freq: 330, f2: 660, d: 0.22, peak: 0.22, type: 'triangle' });
  }

  targetHit(bullseye = false) {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: bullseye ? 784 : 620, d: 0.1, peak: 0.22, type: 'triangle' });
    if (bullseye) {
      this.tone(this.sfxBus, { freq: 1174, d: 0.18, peak: 0.24, type: 'triangle', delay: 0.06 });
    }
  }

  levelUpFanfare() {
    if (!this.ctx) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(this.sfxBus, { freq: f, d: i === 4 ? 0.42 : 0.14, peak: 0.2, type: 'triangle', delay: i * 0.075 });
    });
  }

  packOpen(bestRarity = 'comun') {
    if (!this.ctx) return;
    this.burst(this.sfxBus, { freq: 1200, f2: 3400, q: 0.8, a: 0.02, d: 0.24, peak: 0.22, type: 'bandpass' });
    const top = bestRarity === 'leyenda' ? 1174 : bestRarity === 'oro' ? 987 : 784;
    this.tone(this.sfxBus, { freq: 440, d: 0.12, peak: 0.18, type: 'triangle', delay: 0.08 });
    this.tone(this.sfxBus, { freq: 587, d: 0.14, peak: 0.2, type: 'triangle', delay: 0.16 });
    this.tone(this.sfxBus, { freq: top, d: 0.38, peak: 0.24, type: 'triangle', delay: 0.25 });
  }

  coinClink() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 1320, d: 0.06, peak: 0.14, type: 'sine' });
    this.tone(this.sfxBus, { freq: 1760, d: 0.12, peak: 0.14, type: 'sine', delay: 0.05 });
  }

  goalHorn() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 146.8, f2: 144, d: 0.85, peak: 0.22, type: 'sawtooth' });
    this.tone(this.sfxBus, { freq: 220.0, f2: 218, d: 0.85, peak: 0.18, type: 'sawtooth', delay: 0.02 });
    this.tone(this.sfxBus, { freq: 293.7, f2: 290, d: 0.75, peak: 0.14, type: 'triangle', delay: 0.04 });
  }

  vuvuzelaBurst() {
    if (!this.ctx) return;
    this.tone(this.crowdBus, { freq: 233, f2: 236, a: 0.06, d: 0.65, peak: 0.16, type: 'sawtooth' });
    this.tone(this.crowdBus, { freq: 466, f2: 470, a: 0.08, d: 0.6, peak: 0.09, type: 'sawtooth', delay: 0.03 });
  }

  fireworkPop() {
    if (!this.ctx) return;
    [0, 0.22, 0.48].forEach((delay, idx) => {
      this.tone(this.sfxBus, { freq: 260 + idx * 90, f2: 760 + idx * 140, d: 0.14, peak: 0.12, type: 'sine', delay });
      this.burst(this.sfxBus, { freq: 1400 + idx * 350, q: 0.7, a: 0.005, d: 0.18, peak: 0.22, delay: delay + 0.12 });
    });
  }

  superNovaKick() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 180, f2: 52, d: 0.24, peak: 0.34, type: 'triangle' });
    this.burst(this.sfxBus, { freq: 2200, f2: 450, q: 0.6, a: 0.005, d: 0.25, peak: 0.28 });
    this.tone(this.sfxBus, { freq: 880, f2: 1420, d: 0.22, peak: 0.18, type: 'sine', delay: 0.03 });
  }

  rouletteTick() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 920, d: 0.045, peak: 0.14, type: 'triangle' });
  }

  rouletteWin() {
    if (!this.ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(this.sfxBus, { freq: f, d: i === 3 ? 0.3 : 0.1, peak: 0.2, type: 'triangle', delay: i * 0.065 });
    });
  }

  ultimateActivate() {
    if (!this.ctx) return;
    this.burst(this.sfxBus, { freq: 650, f2: 2800, q: 0.9, a: 0.02, d: 0.32, peak: 0.26, type: 'bandpass' });
    [392, 523.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(this.sfxBus, { freq: f, d: 0.26, peak: 0.2, type: 'triangle', delay: i * 0.05 });
    });
  }

  // ------------------------------------------------------------------ público
  crowdStart() {
    if (!this.ctx || this.crowdOn) return;
    const ctx = this.ctx;
    this.crowdOn = true;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.0001;
    this.crowdGain.connect(this.crowdBus);
    // Capa 1: Murmullo grave de estadio
    const a = this.noiseSrc(this.brown, true);
    this.crowdLF = ctx.createBiquadFilter();
    this.crowdLF.type = 'lowpass'; this.crowdLF.frequency.value = 480;
    const ga = ctx.createGain(); ga.gain.value = 0.9;
    a.connect(this.crowdLF).connect(ga).connect(this.crowdGain);
    // Capa 2: Voces medias con vaivén dinámico según intensidad
    const b = this.noiseSrc(this.noise, true);
    this.crowdBP = ctx.createBiquadFilter();
    this.crowdBP.type = 'bandpass'; this.crowdBP.frequency.value = 900; this.crowdBP.Q.value = 0.6;
    this.crowdMidGain = ctx.createGain(); this.crowdMidGain.gain.value = 0.16;
    this.crowdLFO = ctx.createOscillator(); this.crowdLFO.frequency.value = 0.17;
    const lg = ctx.createGain(); lg.gain.value = 0.055;
    this.crowdLFO.connect(lg).connect(this.crowdMidGain.gain);
    b.connect(this.crowdBP).connect(this.crowdMidGain).connect(this.crowdGain);
    // Capa 3: Brillo/ovación de alta frecuencia (se activa en ataques claros y finales intensos)
    const c = this.noiseSrc(this.noise, true);
    this.crowdHiBP = ctx.createBiquadFilter();
    this.crowdHiBP.type = 'bandpass'; this.crowdHiBP.frequency.value = 2150; this.crowdHiBP.Q.value = 0.85;
    this.crowdHiGain = ctx.createGain(); this.crowdHiGain.gain.value = 0.015;
    c.connect(this.crowdHiBP).connect(this.crowdHiGain).connect(this.crowdGain);
    a.start(); b.start(); c.start(); this.crowdLFO.start();
    this.crowdNodes = [a, b, c, this.crowdLFO];
    this.crowdSet(0.35, 0);
  }

  crowdStop() {
    if (!this.crowdOn) return;
    this.crowdOn = false;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(0.0001, t, 0.3);
    const nodes = this.crowdNodes;
    setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch (e) { /* ya parado */ } }), 1500);
  }

  /** Nivel de ambiente continuo (0 = casi silencio, 1 = estadio encendido) con tensión contextual. */
  crowdSet(level, tension = 0) {
    if (!this.crowdOn || !this.ctx) return;
    const lv = Number.isFinite(level) ? Math.max(0, Math.min(1.5, level)) : 0.35;
    const tn = Number.isFinite(tension) ? Math.max(0, Math.min(1.5, tension)) : 0;
    this.crowdLevel = lv;
    this.crowdTension = tn;
    const t = this.ctx.currentTime;
    if (!Number.isFinite(t)) return;
    const intensity = Math.min(1.4, lv * 0.72 + tn * 0.58);
    this.crowdGain.gain.setTargetAtTime(0.11 + lv * 0.48 + tn * 0.2, t, 0.42);
    if (this.crowdLF) this.crowdLF.frequency.setTargetAtTime(420 + intensity * 310, t, 0.45);
    this.crowdBP.frequency.setTargetAtTime(720 + lv * 680 + tn * 360, t, 0.42);
    this.crowdBP.Q.setTargetAtTime(0.55 + tn * 0.4, t, 0.45);
    if (this.crowdMidGain) this.crowdMidGain.gain.setTargetAtTime(0.14 + intensity * 0.16, t, 0.42);
    if (this.crowdHiGain) this.crowdHiGain.gain.setTargetAtTime(0.01 + Math.max(0, intensity - 0.35) * 0.13, t, 0.35);
    if (this.crowdLFO) this.crowdLFO.frequency.setTargetAtTime(0.16 + intensity * 0.26, t, 0.6);
  }

  /** Sube súbitamente la multitud en una contra, tiro claro o entrada al área. */
  crowdSwell(intensity = 0.7, dur = 1.6) {
    if (!this.ctx) return;
    const p = Math.min(1, Math.max(0.15, intensity));
    this.burst(this.crowdBus, { freq: 620, f2: 1450, q: 0.65, a: 0.16, d: dur, peak: 0.18 + p * 0.26 });
    this.burst(this.crowdBus, { freq: 2100, f2: 2600, q: 0.9, a: 0.22, d: dur * 0.7, peak: 0.08 + p * 0.12 });
  }

  /** Reacción breve de asombro (fuera de juego al límite, falta dura, lesión). */
  crowdGasp(intensity = 0.6) {
    if (!this.ctx) return;
    const p = Math.min(1, Math.max(0.2, intensity));
    this.burst(this.crowdBus, { freq: 980, f2: 460, q: 1.4, a: 0.04, d: 0.75, peak: 0.16 + p * 0.2 });
  }

  /** Rugido: gol (intensity 1), ocasión (0.4)... */
  cheer(intensity = 1, dur = 4) {
    if (!this.ctx) return;
    const p = 0.25 + intensity * 0.55;
    this.burst(this.crowdBus, { freq: 700, f2: 1500, q: 0.5, a: 0.12, d: dur, peak: p });
    this.burst(this.crowdBus, { freq: 2400, f2: 1800, q: 0.7, a: 0.2, d: dur * 0.8, peak: p * 0.35 });
    this.burst(this.crowdBus, { freq: 300, q: 0.6, a: 0.15, d: dur * 1.1, peak: p * 0.9, type: 'lowpass', buf: this.brown });
  }

  ooh(intensity = 0.6) {
    if (!this.ctx) return;
    this.burst(this.crowdBus, { freq: 620, f2: 330, q: 1.2, a: 0.08, d: 1.1, peak: 0.25 + intensity * 0.3 });
  }

  boo(intensity = 0.6) {
    if (!this.ctx) return;
    this.burst(this.crowdBus, { freq: 260, f2: 200, q: 1.5, a: 0.2, d: 1.8, peak: 0.6 + intensity * 0.6 });
    for (let i = 0; i < 5; i++) {
      const f = 2100 + Math.random() * 1300;
      this.tone(this.crowdBus, { freq: f, f2: f * (0.9 + Math.random() * 0.25), a: 0.05, d: 0.5 + Math.random() * 0.7, peak: 0.05 + intensity * 0.05, delay: Math.random() * 0.7 });
    }
  }

  /** Silencio tenso en la grada tras un gol visitante o revisión VAR. */
  crowdSilence(dur = 2.6) {
    if (!this.crowdOn || !this.ctx || !this.crowdGain) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(0.055, t, 0.22);
    this.crowdBP.frequency.setTargetAtTime(520, t, 0.3);
    this.crowdGain.gain.setTargetAtTime(0.12 + this.crowdLevel * 0.38, t + dur, 0.85);
  }

  /** Sonido breve de aviso VAR televisivo. */
  varSting() {
    if (!this.ctx) return;
    this.tone(this.sfxBus, { freq: 523.25, f2: 523.25, a: 0.02, d: 0.14, peak: 0.18, type: 'triangle' });
    this.tone(this.sfxBus, { freq: 659.25, f2: 659.25, a: 0.02, d: 0.22, peak: 0.18, type: 'triangle', delay: 0.12 });
  }

  /** Palmas rítmicas de la grada. */
  clapPattern() {
    if (!this.ctx) return;
    const steps = [0, 0.42, 0.84, 1.05, 1.26, 1.9, 2.1, 2.3, 2.5, 2.92, 3.34];
    for (const s of steps) {
      this.burst(this.crowdBus, { freq: 1700, q: 0.9, d: 0.06, peak: 0.28 + this.crowdLevel * 0.25, delay: s });
      this.burst(this.crowdBus, { freq: 1100, q: 1.2, d: 0.05, peak: 0.2, delay: s + 0.012 });
    }
  }

  /** Tambores de la hinchada: golpe grave y ataque de parche corto. */
  drumPattern(intensity = 0.7) {
    if (!this.ctx) return;
    const p = Math.min(1, Math.max(0.2, intensity));
    const steps = [0, 0.34, 0.68, 1.02, 1.7, 2.04, 2.38, 2.72];
    for (const s of steps) {
      const accent = s === 0 || s === 1.7 ? 1.25 : 1;
      this.tone(this.crowdBus, {
        freq: 115,
        f2: 58,
        a: 0.006,
        d: 0.16,
        peak: 0.16 * p * accent,
        delay: s,
      });
      this.burst(this.crowdBus, {
        freq: 950,
        q: 0.9,
        a: 0.003,
        d: 0.055,
        peak: 0.12 * p * accent,
        type: 'bandpass',
        buf: this.noise,
        delay: s,
      });
    }
  }

  /** Cántico sintético de grada, sin usar voces o archivos externos. */
  chantPattern(intensity = 0.7) {
    if (!this.ctx) return;
    const p = Math.min(1, Math.max(0.2, intensity));
    const base = 175 + this.crowdLevel * 35;
    for (const [delay, ratio] of [[0, 1], [0.34, 1], [0.68, 1.12], [1.02, 1.12], [1.7, 1], [2.04, 1], [2.38, 1.26], [2.72, 1.26]]) {
      this.tone(this.crowdBus, {
        freq: base * ratio,
        f2: base * ratio * 1.015,
        type: 'triangle',
        a: 0.04,
        d: 0.23,
        peak: 0.045 * p,
        delay,
      });
      this.burst(this.crowdBus, {
        freq: 680 + ratio * 120,
        q: 0.7,
        a: 0.05,
        d: 0.22,
        peak: 0.08 * p,
        type: 'bandpass',
        delay,
      });
    }
  }

  /** Llamar cada fotograma durante el partido para los cánticos espontáneos y tensión en descuento. */
  crowdTick(dt, playing, homeBias = 0.5, tension = 0) {
    if (!this.crowdOn || !playing) return;
    const pace = 1 + Math.max(0, tension) * 0.65;
    const bias = Math.max(0.25, Math.min(1.25, 0.72 + homeBias * 0.5));
    this.chantT -= dt * pace;
    this.drumT -= dt * pace;
    if (this.chantT <= 0) {
      this.chantT = (12 + Math.random() * 19) / pace;
      this.clapPattern();
      this.chantPattern(Math.min(1, (0.5 + this.crowdLevel * 0.42 + tension * 0.18) * bias));
    }
    if (this.drumT <= 0) {
      this.drumT = (15 + Math.random() * 21) / pace;
      this.drumPattern(Math.min(1, (0.52 + this.crowdLevel * 0.42 + tension * 0.2) * bias));
    }
  }

  // ------------------------------------------------------------------- música
  /** track: 'menu' | 'select' | 'win' | 'lose' | 'draw' | null */
  music(track) {
    if (!this.ctx) { this.pending = track; return; }
    if (this.track === track) return;
    this.track = track;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (!this.ctx || !track) return;
    const song = SONGS[track];
    if (!song) return;
    const ctx = this.ctx;
    let step = 0;
    let next = ctx.currentTime + 0.1;
    const sixteenth = 60 / song.bpm / 4;
    this.timer = setInterval(() => {
      while (next < ctx.currentTime + 0.25) {
        this.playStep(song, step, next, sixteenth);
        step++;
        next += sixteenth;
      }
    }, 60);
  }

  playStep(song, step, t, dur) {
    const bar = Math.floor(step / 16) % song.chords.length;
    const pos = step % 16;
    const chord = song.chords[bar];
    const loop = Math.floor(step / (16 * song.chords.length));
    // Colchón armónico
    if (pos === 0) for (const n of chord) this.pad(NOTE(n), t, dur * 16, song.pad);
    // Bajo
    const bassHit = song.bass[pos];
    if (bassHit) this.bass(NOTE(chord[0] - 12 + (bassHit === 2 ? 12 : 0)), t, dur * 1.8);
    // Arpegio
    const ar = song.arp[pos];
    if (ar !== undefined && ar !== null && (loop > 0 || song.arpIntro)) {
      const n = chord[ar % chord.length] + 12 * Math.floor(ar / chord.length);
      this.pluck(NOTE(n + 12), t, dur * 1.5, song.arpVol);
    }
    // Melodía
    if (song.lead && loop % 2 === 1) {
      const ln = song.lead[(Math.floor(step / 16) % (song.lead.length / 16 | 0)) * 16 + pos];
      if (ln) this.lead(NOTE(ln), t, dur * 3, 0.12);
    }
    // Percusión
    if (song.drums && (loop > 0 || song.drumsIntro)) {
      if (song.drums.kick[pos]) this.drumKick(t);
      if (song.drums.snare[pos]) this.drumSnare(t);
      if (song.drums.hat[pos]) this.drumHat(t, song.drums.hat[pos] === 2);
    }
  }

  pad(freq, t, dur, vol = 0.05) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.linearRampToValueAtTime(vol * 0.7, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.08);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 0.4;
    for (const det of [-7, 0, 8]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det;
      o.connect(f);
      o.start(t); o.stop(t + dur * 1.1);
    }
    f.connect(g).connect(this.musicBus);
  }

  bass(freq, t, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator();
    o.type = 'sawtooth'; o2.type = 'sine';
    o.frequency.value = freq; o2.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(140, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); o2.connect(f); f.connect(g).connect(this.musicBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }

  pluck(freq, t, dur, vol = 0.07) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'square'; o2.frequency.value = freq; o2.detune.value = 5;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o2.connect(g2).connect(g); g.connect(this.musicBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }

  lead(freq, t, dur, vol) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(vol * 0.6, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 2400;
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det;
      o.connect(f);
      o.start(t); o.stop(t + dur + 0.02);
    }
    f.connect(g).connect(this.musicBus);
  }

  drumKick(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.musicBus);
    o.start(t); o.stop(t + 0.22);
  }

  drumSnare(t) {
    const ctx = this.ctx;
    const s = this.noiseSrc();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    s.connect(f).connect(g).connect(this.musicBus);
    s.start(t, Math.random()); s.stop(t + 0.16);
  }

  drumHat(t, open) {
    const ctx = this.ctx;
    const s = this.noiseSrc();
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(open ? 0.09 : 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.16 : 0.04));
    s.connect(f).connect(g).connect(this.musicBus);
    s.start(t, Math.random()); s.stop(t + 0.2);
  }
}

// Canciones originales. Acordes en notas MIDI; patrones de 16 pasos por compás.
const _ = null;
export const SONGS = {
  menu: {
    bpm: 108,
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]],
    pad: 0.045, arpVol: 0.06, arpIntro: true, drumsIntro: false,
    bass: [1, 0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 0, 0, 2, 0],
    arp: [0, _, 1, _, 2, _, 3, _, 2, _, 1, _, 4, _, 2, _],
    lead: [
      76, 0, 0, 0, 0, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0, 69, 0, 0, 0, 72, 0, 0, 0, 77, 0, 0, 0, 76, 0, 0, 0,
      79, 0, 0, 0, 0, 0, 76, 0, 72, 0, 0, 0, 0, 0, 0, 0, 74, 0, 0, 0, 0, 0, 71, 0, 67, 0, 0, 0, 0, 0, 0, 0,
      76, 0, 0, 0, 0, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0, 69, 0, 0, 0, 72, 0, 0, 0, 77, 0, 0, 0, 81, 0, 0, 0,
      77, 0, 0, 0, 74, 0, 0, 0, 69, 0, 0, 0, 0, 0, 0, 0, 71, 0, 0, 0, 76, 0, 0, 0, 80, 0, 0, 0, 83, 0, 0, 0,
    ],
    drums: {
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 2, 0],
    },
  },
  select: {
    bpm: 96,
    chords: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]],
    pad: 0.04, arpVol: 0.065, arpIntro: true, drumsIntro: true,
    bass: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 2, 0],
    arp: [0, _, _, 2, _, _, 1, _, 3, _, _, 2, _, _, 4, _],
    drums: {
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    },
  },
  win: {
    bpm: 124,
    chords: [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]],
    pad: 0.05, arpVol: 0.07, arpIntro: true, drumsIntro: true,
    bass: [1, 0, 1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 0, 0, 2, 0],
    arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 3, 4, 5],
    lead: [
      72, 0, 72, 0, 76, 0, 79, 0, 84, 0, 0, 0, 79, 0, 0, 0, 83, 0, 0, 0, 79, 0, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0,
      76, 0, 76, 0, 81, 0, 84, 0, 88, 0, 0, 0, 84, 0, 0, 0, 81, 0, 0, 0, 77, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0, 0,
    ],
    drums: {
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 2, 0],
    },
  },
  lose: {
    bpm: 72,
    chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 55, 59]],
    pad: 0.055, arpVol: 0.06, arpIntro: true,
    bass: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    arp: [0, _, _, _, 2, _, _, _, 1, _, _, _, 3, _, _, _],
  },
  draw: {
    bpm: 92,
    chords: [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]],
    pad: 0.045, arpVol: 0.06, arpIntro: true, drumsIntro: true,
    bass: [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    arp: [0, _, 2, _, 1, _, 3, _, 2, _, 4, _, 3, _, 1, _],
    drums: {
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    },
  },
};
