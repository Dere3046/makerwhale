// ============================================================
// audio.js — WebAudio 程序化音效与环境音乐（全部原创合成）
// ============================================================
'use strict';

const AudioSys = (() => {
  let ctx = null;
  let master = null, sfxGain = null, musGain = null;
  let alarmNodes = null;
  let musicTimer = null;
  let stepToggle = false;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 1.0; sfxGain.connect(master);
    musGain = ctx.createGain(); musGain.gain.value = 0.5; musGain.connect(master);
    startMusic();
  }

  const now = () => ctx.currentTime;

  function osc(type, freq, t0, dur, vol, dest, freqEnd) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }

  let noiseBuf = null;
  function getNoise() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function noise(t0, dur, vol, filterFreq, type = 'lowpass', dest, q = 1) {
    const src = ctx.createBufferSource(); src.buffer = getNoise(); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(dest || sfxGain);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  // ---------------- 音效库 ----------------
  const SFX = {
    step() {
      stepToggle = !stepToggle;
      noise(now(), 0.07, 0.12, stepToggle ? 700 : 550);
    },
    stepGrass() {
      stepToggle = !stepToggle;
      noise(now(), 0.09, 0.10, stepToggle ? 1400 : 1100, 'bandpass');
    },
    punch() {
      const t = now();
      noise(t, 0.09, 0.5, 900, 'bandpass', sfxGain, 2);
      osc('sine', 130, t, 0.12, 0.5, sfxGain, 55);
    },
    hurt() {
      const t = now();
      osc('square', 260, t, 0.15, 0.25, sfxGain, 120);
      noise(t, 0.1, 0.3, 700, 'bandpass');
    },
    swing() { noise(now(), 0.11, 0.16, 2400, 'bandpass', sfxGain, 3); },
    ko() {
      const t = now();
      osc('sine', 220, t, 0.4, 0.4, sfxGain, 45);
      noise(t + 0.12, 0.18, 0.4, 350);
    },
    dig() {
      const t = now();
      noise(t, 0.22, 0.5, 420, 'lowpass');
      noise(t + 0.05, 0.12, 0.3, 900, 'bandpass');
    },
    chip() {
      const t = now();
      osc('square', 1700 + Math.random() * 500, t, 0.04, 0.14);
      noise(t, 0.09, 0.4, 2600, 'highpass');
      osc('sine', 190, t, 0.09, 0.3, sfxGain, 90);
    },
    cut() {
      const t = now();
      osc('square', 2100, t, 0.035, 0.14, sfxGain, 1400);
      osc('square', 2600, t + 0.07, 0.035, 0.12, sfxGain, 1700);
      noise(t, 0.05, 0.2, 3200, 'highpass');
    },
    breakBlock() {
      const t = now();
      noise(t, 0.3, 0.6, 700);
      noise(t + 0.06, 0.25, 0.4, 320);
      osc('sine', 150, t, 0.2, 0.4, sfxGain, 60);
    },
    pickup() {
      const t = now();
      osc('sine', 520 + Math.random() * 120, t, 0.09, 0.25, sfxGain, 900);
    },
    drop() { osc('sine', 400, now(), 0.1, 0.2, sfxGain, 220); },
    click() { osc('square', 850, now(), 0.035, 0.12); },
    slot() { osc('sine', 300, now(), 0.05, 0.18, sfxGain, 420); },
    invOpen() { noise(now(), 0.12, 0.14, 1800, 'bandpass'); osc('sine', 330, now(), 0.08, 0.12, sfxGain, 520); },
    invClose() { noise(now(), 0.1, 0.12, 1400, 'bandpass'); osc('sine', 520, now(), 0.08, 0.12, sfxGain, 330); },
    craft() {
      const t = now();
      noise(t, 0.12, 0.25, 1600, 'bandpass');
      osc('sine', 660, t + 0.08, 0.1, 0.22, sfxGain);
      osc('sine', 990, t + 0.17, 0.14, 0.22, sfxGain);
    },
    eat() {
      const t = now();
      for (let i = 0; i < 3; i++) noise(t + i * 0.13, 0.08, 0.3, 900 + Math.random() * 500, 'bandpass', sfxGain, 2);
    },
    drink() {
      const t = now();
      for (let i = 0; i < 3; i++) osc('sine', 300 + i * 80, t + i * 0.11, 0.08, 0.18, sfxGain, 240 + i * 80);
    },
    cash() {
      const t = now();
      osc('square', 988, t, 0.07, 0.15);
      osc('square', 1319, t + 0.08, 0.16, 0.15);
    },
    door() {
      const t = now();
      noise(t, 0.1, 0.3, 500);
      osc('sine', 180, t + 0.05, 0.12, 0.3, sfxGain, 90);
    },
    doorMetal() {
      const t = now();
      osc('square', 140, t, 0.09, 0.2, sfxGain, 90);
      noise(t, 0.14, 0.28, 2200, 'highpass');
      osc('sine', 95, t + 0.08, 0.15, 0.3, sfxGain, 60);
    },
    locked() {
      const t = now();
      osc('square', 190, t, 0.09, 0.2);
      osc('square', 150, t + 0.12, 0.12, 0.2);
    },
    unlock() {
      const t = now();
      osc('square', 900, t, 0.04, 0.15);
      osc('square', 1250, t + 0.09, 0.05, 0.15);
      noise(t + 0.05, 0.06, 0.2, 3000, 'highpass');
    },
    bell() {
      const t = now();
      for (let i = 0; i < 3; i++) {
        osc('sine', 880, t + i * 0.5, 0.42, 0.25);
        osc('sine', 1320, t + i * 0.5, 0.3, 0.1);
      }
    },
    whistle() {
      const t = now();
      osc('sine', 2100, t, 0.18, 0.2, sfxGain, 2300);
      osc('sine', 2300, t + 0.22, 0.3, 0.2, sfxGain, 2000);
    },
    search() {
      const t = now();
      for (let i = 0; i < 4; i++) noise(t + i * 0.09, 0.07, 0.18, 1500 + Math.random() * 800, 'bandpass');
    },
    sleep() {
      const t = now();
      for (let i = 0; i < 3; i++) osc('sine', 500 - i * 120, t + i * 0.25, 0.3, 0.14, sfxGain);
    },
    levelup() {
      const t = now();
      [523, 659, 784].forEach((f, i) => osc('sine', f, t + i * 0.09, 0.18, 0.2, sfxGain));
    },
    win() {
      const t = now();
      [392, 523, 659, 784, 1047].forEach((f, i) => {
        osc('square', f, t + i * 0.16, 0.3, 0.12, sfxGain);
        osc('sine', f * 2, t + i * 0.16, 0.3, 0.08, sfxGain);
      });
      osc('sine', 1047, t + 0.85, 0.9, 0.15, sfxGain);
    },
    caught() {
      const t = now();
      [440, 370, 311, 233].forEach((f, i) => osc('square', f, t + i * 0.22, 0.25, 0.16, sfxGain));
    },
    siren1() {
      const t = now();
      osc('sawtooth', 600, t, 0.85, 0.09, sfxGain, 950);
    },
  };

  function sfx(name) {
    if (!ctx || ctx.state !== 'running') return;
    try { if (SFX[name]) SFX[name](); } catch (e) { /* ignore */ }
  }

  // ---------------- 警报循环 ----------------
  function setAlarm(on) {
    if (!ctx) return;
    if (on && !alarmNodes) {
      const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 750;
      lfo.type = 'triangle'; lfo.frequency.value = 1.1;
      lg.gain.value = 220;
      lfo.connect(lg); lg.connect(o.frequency);
      g.gain.value = 0.0;
      g.gain.linearRampToValueAtTime(0.055, now() + 0.4);
      o.connect(g); g.connect(master);
      o.start(); lfo.start();
      alarmNodes = { o, g, lfo };
    } else if (!on && alarmNodes) {
      const a = alarmNodes; alarmNodes = null;
      a.g.gain.linearRampToValueAtTime(0.0001, now() + 0.5);
      setTimeout(() => { try { a.o.stop(); a.lfo.stop(); } catch (e) {} }, 700);
    }
  }

  // ---------------- 生成式环境音乐 ----------------
  // 缓慢的五声音阶氛围垫音，昼夜不同调性（原创生成）
  const DAY_SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
  const NIGHT_SCALE = [220.0, 246.9, 293.7, 329.6, 392.0];
  let isNight = false;

  function padNote(freq, t0, dur, vol) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300;
    o1.type = 'triangle'; o1.frequency.value = freq;
    o2.type = 'sine'; o2.frequency.value = freq * 2.003;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.35);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(musGain);
    o1.start(t0); o2.start(t0); o1.stop(t0 + dur + 0.1); o2.stop(t0 + dur + 0.1);
  }

  function startMusic() {
    if (musicTimer) return;
    const tick = () => {
      if (ctx && ctx.state === 'running' && !alarmNodes) {
        const scale = isNight ? NIGHT_SCALE : DAY_SCALE;
        const f = scale[Math.floor(Math.random() * scale.length)];
        const oct = Math.random() < 0.35 ? 0.5 : 1;
        padNote(f * oct, now() + 0.05, 3.2 + Math.random() * 2.5, isNight ? 0.045 : 0.06);
        if (Math.random() < 0.3) padNote(f * 1.5 * oct, now() + 0.6, 3.0, 0.03);
      }
      musicTimer = setTimeout(tick, 2400 + Math.random() * 2600);
    };
    tick();
  }

  function setNight(n) { isNight = n; }
  function setMusicVolume(v) { if (musGain) musGain.gain.value = v; }

  return { init, sfx, setAlarm, setNight, setMusicVolume };
})();
