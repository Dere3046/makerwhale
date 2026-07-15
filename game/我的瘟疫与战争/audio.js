/* ============================================================
   audio.js — Web Audio 程序化音效引擎（全部合成原创音效）
   点击 / 购买 / 感染扩散 / 战斗 / 升级 / 胜负 / 环境音乐
   ============================================================ */
'use strict';

const SFX = (() => {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        musicGain = ctx.createGain();
        musicGain.gain.value = 0.16;
        musicGain.connect(master);
      } catch (e) { /* 无音频环境 */ }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return !!ctx;
  }

  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  function osc(type, freq, t, dur, peak = 0.12, dest = null) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    env(g, t, 0.008, peak, dur);
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  function noise(t, dur, peak = 0.1, filterFreq = 1200) {
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = ctx.createGain();
    env(g, t, 0.005, peak, dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  const S = {
    // UI 点击：短促方波 “嗒”
    click() {
      const t = ctx.currentTime;
      const o = osc('square', 620, t, 0.06, 0.09);
      o.frequency.exponentialRampToValueAtTime(340, t + 0.05);
    },
    // 悬停轻音
    hover() {
      osc('square', 880, ctx.currentTime, 0.03, 0.03);
    },
    // 购买/进化成功：上行琶音（经验球感觉）
    buy() {
      const t = ctx.currentTime;
      [660, 880, 1100, 1320].forEach((f, i) => {
        osc('square', f * (0.98 + Math.random() * 0.04), t + i * 0.055, 0.09, 0.07);
      });
    },
    // 拒绝：低音双响
    deny() {
      const t = ctx.currentTime;
      osc('square', 200, t, 0.08, 0.1);
      osc('square', 150, t + 0.1, 0.12, 0.1);
    },
    // 疫病扩散：低沉滑音 + 咕噜
    spread() {
      const t = ctx.currentTime;
      const o = osc('sawtooth', 220, t, 0.4, 0.06);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.38);
      noise(t + 0.05, 0.25, 0.03, 400);
    },
    // 僵尸低吼
    zombie() {
      const t = ctx.currentTime;
      const o = osc('sawtooth', 110 + Math.random() * 30, t, 0.5, 0.07);
      o.frequency.linearRampToValueAtTime(70, t + 0.45);
      const o2 = osc('triangle', 140, t + 0.08, 0.3, 0.04);
      o2.frequency.linearRampToValueAtTime(90, t + 0.35);
    },
    // 战斗：金属撞击 + 噪声
    combat() {
      const t = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        noise(t + i * 0.09, 0.07, 0.09, 2600);
        osc('square', 180 + Math.random() * 60, t + i * 0.09, 0.06, 0.06);
      }
    },
    // 铁傀儡重击
    golem() {
      const t = ctx.currentTime;
      noise(t, 0.12, 0.12, 900);
      const o = osc('triangle', 90, t, 0.25, 0.14);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.22);
    },
    // 爆炸/破坏
    boom() {
      const t = ctx.currentTime;
      noise(t, 0.5, 0.18, 600);
      const o = osc('sawtooth', 120, t, 0.45, 0.1);
      o.frequency.exponentialRampToValueAtTime(30, t + 0.42);
    },
    // 警报（政府反应/解药推进）
    alert() {
      const t = ctx.currentTime;
      for (let i = 0; i < 2; i++) {
        const o = osc('triangle', 640, t + i * 0.18, 0.14, 0.09);
        o.frequency.setValueAtTime(820, t + i * 0.18 + 0.07);
      }
    },
    // 升级/区域占领：清脆上行
    levelup() {
      const t = ctx.currentTime;
      [523, 659, 784, 1046].forEach((f, i) => {
        osc('triangle', f, t + i * 0.09, 0.22, 0.1);
      });
    },
    // 事件出现
    event() {
      const t = ctx.currentTime;
      const o = osc('triangle', 420, t, 0.5, 0.1);
      o.frequency.exponentialRampToValueAtTime(210, t + 0.22);
      o.frequency.exponentialRampToValueAtTime(560, t + 0.46);
    },
    // 收入叮当
    coin() {
      const t = ctx.currentTime;
      osc('square', 1320, t, 0.06, 0.05);
      osc('square', 1760, t + 0.06, 0.1, 0.05);
    },
    // 胜利号角
    victory() {
      const t = ctx.currentTime;
      [523, 659, 784, 1046, 1318].forEach((f, i) => {
        osc('square', f, t + i * 0.14, 0.3, 0.08);
        osc('triangle', f / 2, t + i * 0.14, 0.3, 0.06);
      });
      osc('triangle', 1568, t + 0.75, 0.7, 0.08);
    },
    // 失败低鸣
    defeat() {
      const t = ctx.currentTime;
      [392, 349, 311, 233].forEach((f, i) => {
        osc('sawtooth', f, t + i * 0.22, 0.32, 0.08);
        osc('triangle', f / 2, t + i * 0.22, 0.34, 0.06);
      });
    },
  };

  function play(name) {
    if (muted || !ensure() || !S[name]) return;
    try { S[name](); } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 环境音乐：随机温柔琶音（原创生成） ---------------- */
  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
  function musicStep() {
    if (muted || !ctx) return;
    const t = ctx.currentTime;
    // 随机安静琶音，模拟静谧感
    if (Math.random() < 0.7) {
      const n = SCALE[(Math.random() * SCALE.length) | 0];
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = n;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      o.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + 2.8);
      if (Math.random() < 0.35) {
        const o2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        o2.type = 'sine';
        o2.frequency.value = n * 1.5;
        g2.gain.setValueAtTime(0.0001, t + 0.4);
        g2.gain.exponentialRampToValueAtTime(0.06, t + 0.8);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        o2.connect(g2); g2.connect(musicGain);
        o2.start(t + 0.4); o2.stop(t + 2.6);
      }
    }
  }
  function startMusic() {
    if (!ensure() || musicTimer) return;
    musicTimer = setInterval(musicStep, 1400);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  function setMuted(m) {
    muted = m;
    if (m) stopMusic(); else startMusic();
  }
  function isMuted() { return muted; }

  return { play, startMusic, stopMusic, setMuted, isMuted, ensure };
})();
