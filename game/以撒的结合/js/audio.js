'use strict';

// ---------- Procedural audio (WebAudio synth, no assets) ----------
const Sound = {
  ctx: null,
  master: null,
  musicGain: null,
  sfxGain: null,
  enabled: true,
  _musicTimer: null,
  _musicStep: 0,

  init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.35;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.75;
      this.sfxGain.connect(this.master);
    } catch (e) { this.enabled = false; }
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },

  tone(freq, dur, type = 'square', vol = 0.3, dest = null, detune = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },

  noise(dur, vol = 0.3, filterFreq = 1200, dest = null) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(dest || this.sfxGain);
    src.start(t);
  },

  shoot() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(680, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.12);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + 0.15);
  },
  splat() { this.noise(0.12, 0.25, 900); this.tone(160, 0.1, 'square', 0.12); },
  hurt() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.25);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + 0.3);
  },
  enemyHurt() { this.tone(220, 0.06, 'square', 0.12); },
  pickup() { this.tone(660, 0.07, 'square', 0.2); setTimeout(() => this.tone(990, 0.09, 'square', 0.2), 60); },
  coin() { this.tone(1200, 0.05, 'square', 0.18); setTimeout(() => this.tone(1600, 0.07, 'square', 0.16), 50); },
  key() { this.tone(880, 0.06, 'triangle', 0.2); setTimeout(() => this.tone(1320, 0.08, 'triangle', 0.18), 55); },
  door() { this.noise(0.25, 0.3, 500); this.tone(80, 0.3, 'square', 0.2); },
  bomb() { this.noise(0.5, 0.6, 700); this.tone(60, 0.4, 'square', 0.4); },
  explode() { this.noise(0.4, 0.5, 600); this.tone(50, 0.35, 'square', 0.35); },
  item() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.15, 'triangle', 0.25), i * 90));
  },
  powerup() {
    [392, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.12, 'square', 0.22), i * 70));
  },
  bossIntro() {
    [110, 110, 130, 110, 98].forEach((f, i) => setTimeout(() => this.tone(f, 0.2, 'sawtooth', 0.3), i * 200));
  },
  clear() {
    [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => this.tone(f, 0.14, 'triangle', 0.22), i * 80));
  },
  charge() { this.tone(300, 0.15, 'sine', 0.15); },
  select() { this.tone(500, 0.05, 'square', 0.15); },

  // ---- simple generative background music ----
  startMusic(scale) {
    if (!this.enabled || !this.ctx) return;
    this.stopMusic();
    const scales = {
      base: [220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33],
      dark: [196, 220, 233.08, 293.66, 311.13, 392, 415.30, 466.16],
      boss: [174.61, 185, 220, 233.08, 277.18, 349.23, 370, 440]
    };
    const notes = scales[scale] || scales.base;
    this._musicStep = 0;
    const bass = [notes[0] / 2, notes[0] / 2, notes[2] / 2, notes[4] / 2];
    this._musicTimer = setInterval(() => {
      if (!this.enabled) return;
      const s = this._musicStep;
      // bass
      if (s % 2 === 0) this.tone(bass[(s / 2) % bass.length], 0.4, 'triangle', 0.14, this.musicGain);
      // arpeggio
      if (s % 1 === 0 && Math.random() < 0.8) {
        const n = notes[Math.floor(Math.random() * notes.length)];
        this.tone(n, 0.28, 'square', 0.05, this.musicGain);
      }
      // occasional high lead
      if (s % 4 === 2 && Math.random() < 0.5) {
        this.tone(notes[Math.floor(Math.random() * notes.length)] * 2, 0.2, 'triangle', 0.04, this.musicGain);
      }
      this._musicStep++;
    }, 250);
  },
  stopMusic() { if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; } }
};
