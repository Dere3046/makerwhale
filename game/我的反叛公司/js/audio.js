/* ==========================================================
   audio.js —— 全部音效由 WebAudio 实时合成（原创音频）
   ========================================================== */
"use strict";

const SFX = (() => {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let enabled = true;
  let musicOn = true;
  let musicTimer = null;

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function env(g, t0, a, d, peak = 1) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  function tone(freq, dur, type = "square", vol = 0.3, slide = 0, delay = 0) {
    if (!enabled) return;
    ensure();
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    env(g, t0, 0.005, dur, vol);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol = 0.3, filterFreq = 1000, delay = 0, slideTo = null) {
    if (!enabled) return;
    ensure();
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, (dur * ctx.sampleRate) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(filterFreq, t0);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    env(g, t0, 0.005, dur, vol);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  /* ---------- 具体音效 ---------- */
  const S = {
    // 经典的干脆按钮声
    click() { noise(0.045, 0.5, 2400); tone(520, 0.05, "square", 0.12, -80); },
    hover() { noise(0.02, 0.12, 3000); },
    open()  { tone(300, 0.08, "triangle", 0.2, 160); noise(0.06, 0.2, 1600); },
    close() { tone(420, 0.08, "triangle", 0.2, -180); noise(0.06, 0.2, 1200); },
    pop()   { tone(680, 0.07, "sine", 0.3, 240); },
    // 捡东西 / 得到物品
    pickup() {
      tone(490, 0.09, "square", 0.16, 300);
      tone(740, 0.09, "square", 0.14, 300, 0, 0.06);
    },
    // 绿宝石 / 交易
    cash() {
      tone(880, 0.1, "square", 0.16);
      tone(1320, 0.14, "square", 0.14, 0, 0, 0.08);
    },
    // 升级 / 稳定完成（清脆琶音）
    levelup() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, "triangle", 0.2, 0, 0, i * 0.09));
    },
    // 合成 / 建造
    craft() {
      noise(0.08, 0.35, 900);
      tone(240, 0.1, "square", 0.18, 60, 0.05);
      noise(0.06, 0.3, 1400, 0.12);
    },
    // 吃东西
    eat() {
      for (let i = 0; i < 3; i++) noise(0.05, 0.3, 700 + Math.random() * 500, i * 0.11);
      tone(300, 0.12, "sine", 0.12, 80, 0, 0.36);
    },
    // 喝药
    drink() {
      for (let i = 0; i < 4; i++) tone(400 + i * 60, 0.06, "sine", 0.14, 40, 0, i * 0.09);
    },
    // 受伤
    hurt() { tone(310, 0.16, "sawtooth", 0.24, -140); },
    death() {
      tone(280, 0.3, "sawtooth", 0.26, -160);
      tone(180, 0.45, "sawtooth", 0.2, -120, 0, 0.2);
    },
    // TNT
    explosion() {
      noise(0.7, 0.7, 900, 0, 90);
      tone(70, 0.55, "sine", 0.5, -40);
      noise(0.4, 0.35, 300, 0.12, 60);
    },
    fuse() { noise(0.5, 0.2, 4200, 0, 2400); },
    // 战斗
    sword() { noise(0.09, 0.3, 5200, 0, 900); tone(700, 0.05, "square", 0.08, -300); },
    battle() {
      noise(0.1, 0.3, 4000, 0, 800);
      tone(180, 0.12, "square", 0.15, -60, 0, 0.1);
      noise(0.08, 0.25, 2500, 0.2);
    },
    // 苦力怕嘶嘶
    hiss() { noise(0.8, 0.28, 5600, 0, 3000); },
    // 僵尸哼声
    groan() { tone(140, 0.4, "sawtooth", 0.16, -30); tone(110, 0.35, "sawtooth", 0.12, -20, 0, 0.18); },
    // 警报
    alarm() {
      tone(760, 0.16, "square", 0.2);
      tone(600, 0.16, "square", 0.2, 0, 0, 0.2);
      tone(760, 0.16, "square", 0.2, 0, 0, 0.4);
    },
    // 坏消息
    bad() { tone(220, 0.25, "triangle", 0.22, -60); tone(165, 0.35, "triangle", 0.2, -40, 0, 0.22); },
    // 好消息
    good() { tone(660, 0.15, "triangle", 0.2); tone(880, 0.25, "triangle", 0.2, 0, 0, 0.14); },
    // 白天鸡鸣式提示（合成鸟叫）
    dawn() {
      tone(1200, 0.08, "sine", 0.1, 500);
      tone(1500, 0.1, "sine", 0.09, -300, 0, 0.12);
      tone(1100, 0.07, "sine", 0.08, 600, 0, 0.28);
    },
    // 夜幕
    dusk() { tone(300, 0.5, "sine", 0.12, -120); },
    // 脚步（搜刮）
    steps() { for (let i = 0; i < 4; i++) noise(0.04, 0.22, 500, i * 0.16); },
    // 翻找
    rummage() { for (let i = 0; i < 5; i++) noise(0.05, 0.2, 1200 + Math.random() * 1500, i * 0.1); },
    // 雨声（短）
    rain() { noise(1.2, 0.12, 3600); },
    write() { for (let i = 0; i < 3; i++) noise(0.03, 0.14, 4500, i * 0.08); },
  };

  /* ---------- 背景音乐：舒缓五声音阶随机音符（原创生成式） ---------- */
  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
  function musicNote() {
    if (!musicOn || !enabled || !ctx) return;
    const t0 = ctx.currentTime;
    const f = SCALE[(Math.random() * SCALE.length) | 0] / (Math.random() < 0.3 ? 2 : 1);
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine"; o2.type = "triangle";
    o.frequency.value = f; o2.frequency.value = f * 2.001;
    const dur = 2.6 + Math.random() * 2;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.5, t0 + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    o.connect(g); o2.connect(g2); g2.connect(g);
    g.connect(musicGain);
    o.start(t0); o2.start(t0);
    o.stop(t0 + dur); o2.stop(t0 + dur);
  }

  function startMusic() {
    ensure();
    if (musicTimer) return;
    musicTimer = setInterval(() => {
      if (Math.random() < 0.75) musicNote();
      if (Math.random() < 0.25) setTimeout(musicNote, 600 + Math.random() * 800);
    }, 2200);
    musicNote();
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  return {
    play(name) { try { if (S[name]) S[name](); } catch (e) { /* 忽略音频错误 */ } },
    ensure,
    startMusic, stopMusic,
    get enabled() { return enabled; },
    get musicOn() { return musicOn; },
    toggleAll() {
      enabled = !enabled;
      if (!enabled) stopMusic(); else if (musicOn) startMusic();
      return enabled;
    },
    toggleMusic() {
      musicOn = !musicOn;
      if (musicOn && enabled) startMusic(); else stopMusic();
      return musicOn;
    },
  };
})();
