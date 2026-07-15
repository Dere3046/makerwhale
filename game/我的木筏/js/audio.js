/* ===== WebAudio 合成音效系统（全部程序化合成） ===== */
(function () {
  'use strict';

  let ctx = null;
  let masterGain, sfxGain, musicGain, ambGain;
  let started = false;

  function init() {
    if (started) return;
    started = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.7;
    masterGain.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.connect(masterGain);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.5; musicGain.connect(masterGain);
    ambGain = ctx.createGain(); ambGain.gain.value = 0.8; ambGain.connect(masterGain);
    startOcean();
    startMusic();
  }

  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  function setVolume(v) { if (masterGain) masterGain.gain.value = v; }
  function setMusicVolume(v) { if (musicGain) musicGain.gain.value = v; }

  /* ---------- 工具 ---------- */
  function env(gainNode, t0, a, d, peak, sustain) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0001), t0 + a);
    g.exponentialRampToValueAtTime(Math.max(sustain || 0.0001, 0.0001), t0 + a + d);
  }

  function tone(freq, type, dur, vol, opts) {
    if (!ctx) return;
    opts = opts || {};
    const t0 = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(opts.slide, 1), t0 + dur);
    const g = ctx.createGain();
    env(g, t0, opts.attack || 0.005, dur, vol, 0.0001);
    o.connect(g).connect(opts.out || sfxGain);
    o.start(t0); o.stop(t0 + dur + 0.1);
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function noiseBurst(dur, vol, filterFreq, filterType, opts) {
    if (!ctx) return;
    opts = opts || {};
    const t0 = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur + 0.1);
    const f = ctx.createBiquadFilter();
    f.type = filterType || 'lowpass';
    f.frequency.setValueAtTime(filterFreq, t0);
    if (opts.filterSlide) f.frequency.exponentialRampToValueAtTime(opts.filterSlide, t0 + dur);
    f.Q.value = opts.q || 1;
    const g = ctx.createGain();
    env(g, t0, opts.attack || 0.005, dur, vol);
    src.connect(f).connect(g).connect(sfxGain);
    src.start(t0); src.stop(t0 + dur + 0.15);
  }

  /* ---------- 具体音效 ---------- */
  const SFX = {
    // MC 风格 "pop" 拾取声
    pickup() {
      const f = 380 + Math.random() * 120;
      tone(f, 'sine', 0.09, 0.35, { slide: f * 2.4, attack: 0.002 });
    },
    // UI 点击
    click() { tone(320, 'square', 0.05, 0.15, { attack: 0.001 }); },
    // 合成成功
    craft() {
      noiseBurst(0.12, 0.2, 1800, 'bandpass', { q: 2 });
      tone(520, 'triangle', 0.12, 0.25, { delay: 0.05, slide: 780 });
      tone(780, 'triangle', 0.15, 0.2, { delay: 0.14, slide: 1040 });
    },
    // 放置木头方块
    place() {
      noiseBurst(0.09, 0.4, 900, 'lowpass', { attack: 0.002 });
      tone(160, 'triangle', 0.08, 0.3, { slide: 90 });
    },
    // 敲击木头
    chop() {
      noiseBurst(0.07, 0.35, 1200, 'lowpass', { attack: 0.002 });
      tone(220, 'triangle', 0.06, 0.25, { slide: 120 });
    },
    // 敲石头
    stone() {
      noiseBurst(0.08, 0.35, 2400, 'lowpass', { attack: 0.002 });
      tone(300, 'square', 0.05, 0.12, { slide: 180 });
    },
    // 钩爪投掷
    hookThrow() { noiseBurst(0.25, 0.25, 900, 'bandpass', { q: 1.5, filterSlide: 300, attack: 0.01 }); },
    // 钩爪收回（棘轮感）
    hookReel() {
      for (let i = 0; i < 4; i++) tone(700 + i * 40, 'square', 0.03, 0.06, { delay: i * 0.07 });
    },
    // 入水
    splash() {
      noiseBurst(0.35, 0.5, 1500, 'lowpass', { filterSlide: 400, attack: 0.005 });
      tone(300, 'sine', 0.2, 0.15, { slide: 80 });
    },
    splashSmall() { noiseBurst(0.18, 0.3, 2000, 'lowpass', { filterSlide: 500 }); },
    // 吃东西（三声咀嚼）
    eat() {
      for (let i = 0; i < 3; i++) {
        noiseBurst(0.08, 0.3, 700 + Math.random() * 400, 'bandpass', { delay: i * 0.16, q: 2 });
        tone(180 + Math.random() * 60, 'sawtooth', 0.06, 0.1, { delay: i * 0.16, slide: 100 });
      }
    },
    // 喝水
    drink() {
      for (let i = 0; i < 3; i++) tone(320 + i * 70, 'sine', 0.1, 0.22, { delay: i * 0.15, slide: 500 + i * 90, attack: 0.01 });
    },
    burp() { tone(120, 'sawtooth', 0.2, 0.15, { slide: 70 }); },
    // 受伤
    hurt() {
      tone(280, 'sawtooth', 0.12, 0.35, { slide: 160, attack: 0.002 });
      tone(180, 'square', 0.15, 0.2, { delay: 0.03, slide: 100 });
    },
    // 鲨鱼咬木筏
    sharkBite() {
      noiseBurst(0.3, 0.55, 500, 'lowpass', { attack: 0.003 });
      tone(90, 'sawtooth', 0.25, 0.4, { slide: 45 });
      noiseBurst(0.15, 0.3, 1600, 'bandpass', { delay: 0.12, q: 2 });
    },
    // 鲨鱼受击
    sharkHurt() {
      tone(160, 'sawtooth', 0.2, 0.35, { slide: 90, attack: 0.002 });
      noiseBurst(0.2, 0.35, 800, 'lowpass', { attack: 0.003 });
    },
    // 矛刺
    spear() { noiseBurst(0.12, 0.3, 2500, 'bandpass', { q: 1.2, filterSlide: 700, attack: 0.003 }); },
    // 挥空
    swing() { noiseBurst(0.15, 0.15, 1200, 'bandpass', { q: 1.5, filterSlide: 400, attack: 0.01 }); },
    // 鱼咬钩
    bobber() {
      tone(900, 'sine', 0.06, 0.3, { slide: 600 });
      noiseBurst(0.1, 0.25, 1800, 'lowpass', { delay: 0.02, filterSlide: 500 });
    },
    // 钓到鱼
    catchFish() {
      noiseBurst(0.25, 0.4, 1600, 'lowpass', { filterSlide: 400 });
      tone(500, 'triangle', 0.1, 0.25, { delay: 0.1, slide: 900 });
    },
    // 升级/完成
    complete() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 'triangle', 0.25, 0.2, { delay: i * 0.09 }));
    },
    // 睡觉
    sleep() { tone(400, 'sine', 0.8, 0.15, { slide: 150, attack: 0.1 }); },
    // 警告
    alarm() {
      tone(600, 'square', 0.12, 0.12);
      tone(450, 'square', 0.12, 0.12, { delay: 0.15 });
    },
    // 熔炉炼成
    smelt() {
      noiseBurst(0.3, 0.2, 3000, 'highpass', { attack: 0.02 });
      tone(660, 'triangle', 0.2, 0.2, { delay: 0.1, slide: 990 });
    },
    // 净水完成叮声
    ding() { tone(880, 'triangle', 0.3, 0.25, { attack: 0.002 }); },
    // 脚步（木板）
    stepWood() { noiseBurst(0.05, 0.12, 600 + Math.random() * 300, 'lowpass', { attack: 0.002 }); },
    stepSand() { noiseBurst(0.07, 0.1, 1200 + Math.random() * 400, 'bandpass', { q: 0.8, attack: 0.004 }); },
    // 游泳划水
    swimStroke() { noiseBurst(0.25, 0.18, 1000, 'lowpass', { filterSlide: 350, attack: 0.03 }); },
    // 海鸥（白天环境点缀）
    gull() {
      const base = 900 + Math.random() * 300;
      for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) {
        tone(base, 'sawtooth', 0.18, 0.04, { delay: i * 0.22, slide: base * 0.6, attack: 0.03 });
      }
    },
    // 蟋蟀般夜晚点缀
    night() {
      for (let i = 0; i < 3; i++) tone(4200, 'sine', 0.04, 0.03, { delay: i * 0.09 });
    },
    thunderHint() { noiseBurst(1.2, 0.2, 250, 'lowpass', { filterSlide: 60, attack: 0.05 }); }
  };

  /* ---------- 海浪环境音（循环） ---------- */
  let oceanNodes = null;
  function startOcean() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(4);
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 400; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0.06;
    // 波浪起伏 LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.035;
    lfo.connect(lfoGain).connect(g.gain);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.07;
    const lfo2Gain = ctx.createGain(); lfo2Gain.gain.value = 180;
    lfo2.connect(lfo2Gain).connect(f.frequency);
    src.connect(f).connect(g).connect(ambGain);
    src.start(); lfo.start(); lfo2.start();
    oceanNodes = { g };
  }
  function setUnderwater(under) {
    if (!oceanNodes) return;
    oceanNodes.g.gain.setTargetAtTime(under ? 0.02 : 0.06, ctx.currentTime, 0.3);
    masterGain.gain.setTargetAtTime(under ? 0.45 : parseFloat(document.getElementById('volume-slider').value) / 100, ctx.currentTime, 0.2);
  }

  /* ---------- 舒缓背景音乐（程序化五声音阶琴声） ---------- */
  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.26, 784.0];
  let musicTimer = null;
  function playNote(freq, dur, vol, delay) {
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = freq * 2;
    const g = ctx.createGain();
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); o2.connect(g2).connect(g);
    g.connect(musicGain);
    o.start(t0); o.stop(t0 + dur + 0.1);
    o2.start(t0); o2.stop(t0 + dur + 0.1);
  }
  function musicPhrase() {
    // 随机生成一段舒缓的琶音乐句
    let delay = 0;
    let idx = 2 + (Math.random() * 4 | 0);
    const notes = 3 + (Math.random() * 5 | 0);
    for (let i = 0; i < notes; i++) {
      idx += (Math.random() * 5 | 0) - 2;
      idx = Math.max(0, Math.min(SCALE.length - 1, idx));
      const dur = 1.5 + Math.random() * 2;
      playNote(SCALE[idx], dur, 0.10 + Math.random() * 0.05, delay);
      if (Math.random() < 0.35) playNote(SCALE[Math.max(0, idx - 3)], dur * 1.2, 0.06, delay);
      delay += 0.5 + Math.random() * 0.9;
    }
    return delay;
  }
  function startMusic() {
    function loop() {
      const len = musicPhrase();
      musicTimer = setTimeout(loop, (len + 4 + Math.random() * 8) * 1000);
    }
    musicTimer = setTimeout(loop, 2000);
  }

  /* ---------- 环境点缀调度 ---------- */
  let ambTimer = 0;
  function tickAmbience(dt, isDay) {
    ambTimer -= dt;
    if (ambTimer <= 0) {
      ambTimer = 6 + Math.random() * 14;
      if (isDay) { if (Math.random() < 0.6) SFX.gull(); }
      else { if (Math.random() < 0.5) SFX.night(); }
    }
  }

  window.AudioSys = {
    init, resume, setVolume, setMusicVolume, setUnderwater, tickAmbience,
    play(name) { if (ctx && SFX[name]) SFX[name](); },
    get ready() { return started; }
  };
})();
