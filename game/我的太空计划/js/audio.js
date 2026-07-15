/* ============================================================
 * audio.js —— WebAudio 全合成音效引擎（原创音效）
 * 引擎轰鸣 / 挖掘 / 脚步 / UI / 分级 / 爆炸 / 风声 / 环境音乐
 * ============================================================ */
"use strict";

var AudioSys = (function () {
  var ctx = null;
  var master = null, sfxBus = null, musicBus = null;
  var started = false;

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1.0; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
    buildNoiseBuffer();
    return true;
  }

  var noiseBuf = null;
  function buildNoiseBuffer() {
    var len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function now() { return ctx.currentTime; }

  /* ---------- 基础工具 ---------- */
  function envGain(t0, a, d, peak, sustain) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t0 + a + d);
    return g;
  }

  function noiseSrc(loop) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = loop !== false;
    return src;
  }

  function blip(freq, type, dur, vol, slide) {
    if (!ensure()) return;
    var t = now();
    var o = ctx.createOscillator();
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(slide, 1), t + dur);
    var g = envGain(t, 0.004, dur, vol || 0.2, 0.0001);
    o.connect(g); g.connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, vol, fLow, fHigh, type) {
    if (!ensure()) return;
    var t = now();
    var src = noiseSrc(false);
    var f = ctx.createBiquadFilter();
    f.type = type || "bandpass";
    f.frequency.setValueAtTime(fHigh || 1200, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(fLow || 300, 30), t + dur);
    f.Q.value = 0.8;
    var g = envGain(t, 0.005, dur, vol || 0.3, 0.0001);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t); src.stop(t + dur + 0.05);
  }

  /* ---------- UI ---------- */
  function uiClick() { blip(520, "square", 0.06, 0.14, 220); }
  function uiHover() { blip(880, "square", 0.03, 0.05); }
  function uiOpen() { blip(340, "triangle", 0.14, 0.16, 620); }
  function uiError() { blip(140, "sawtooth", 0.22, 0.2, 80); }
  function uiSuccess() {
    if (!ensure()) return;
    [523, 659, 784, 1047].forEach(function (f, i) {
      setTimeout(function () { blip(f, "triangle", 0.18, 0.14); }, i * 90);
    });
  }

  /* ---------- 我的世界式：挖掘/放置/脚步 ---------- */
  var digProfiles = {
    stone: { fl: 250, fh: 900, type: "bandpass", v: 0.35 },
    dirt:  { fl: 120, fh: 420, type: "lowpass", v: 0.3 },
    grass: { fl: 200, fh: 800, type: "highpass", v: 0.22 },
    sand:  { fl: 400, fh: 1600, type: "highpass", v: 0.2 },
    wood:  { fl: 180, fh: 620, type: "bandpass", v: 0.32 },
    metal: { fl: 700, fh: 2400, type: "bandpass", v: 0.3 }
  };
  function digTick(mat) {
    var p = digProfiles[mat] || digProfiles.stone;
    noiseBurst(0.07, p.v * 0.55, p.fl, p.fh * (0.9 + Math.random() * 0.3), p.type);
  }
  function blockBreak(mat) {
    var p = digProfiles[mat] || digProfiles.stone;
    noiseBurst(0.16, p.v, p.fl * 0.6, p.fh, p.type);
    setTimeout(function () { noiseBurst(0.1, p.v * 0.6, p.fl * 0.5, p.fh * 0.7, p.type); }, 40);
  }
  function blockPlace(mat) {
    var p = digProfiles[mat] || digProfiles.stone;
    noiseBurst(0.09, p.v * 0.8, p.fl, p.fh * 0.8, p.type);
    blip(90 + Math.random() * 40, "sine", 0.08, 0.18);
  }
  function footstep(mat) {
    var p = digProfiles[mat] || digProfiles.grass;
    noiseBurst(0.05, p.v * 0.28, p.fl, p.fh * (0.8 + Math.random() * 0.4), p.type);
  }
  function pop() { blip(600 + Math.random() * 300, "sine", 0.09, 0.2, 1400); }

  /* ---------- KSP 式：引擎 / 分级 / 爆炸 ---------- */
  var engine = null;
  function engineStart() {
    if (!ensure()) return;
    if (engine) return;
    var t = now();
    var src = noiseSrc(true);
    var lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 400; lp.Q.value = 0.6;
    var hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 40;
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    var sub = ctx.createOscillator(); sub.type = "sawtooth"; sub.frequency.value = 34;
    var subG = ctx.createGain(); subG.gain.value = 0.0;
    var lfo = ctx.createOscillator(); lfo.frequency.value = 13;
    var lfoG = ctx.createGain(); lfoG.gain.value = 60;
    lfo.connect(lfoG); lfoG.connect(lp.frequency);
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(sfxBus);
    sub.connect(subG); subG.connect(sfxBus);
    src.start(t); sub.start(t); lfo.start(t);
    engine = { src: src, lp: lp, g: g, sub: sub, subG: subG, lfo: lfo, level: 0 };
  }
  function engineSet(throttle, solidMix) {
    if (!engine) { if (throttle > 0) engineStart(); if (!engine) return; }
    var t = now();
    var th = Math.max(0, Math.min(1, throttle));
    var target = th <= 0 ? 0.0001 : 0.14 + th * 0.5;
    engine.g.gain.setTargetAtTime(target, t, 0.08);
    engine.lp.frequency.setTargetAtTime(250 + th * 900 + (solidMix || 0) * 600, t, 0.1);
    engine.subG.gain.setTargetAtTime(th <= 0 ? 0.0001 : 0.05 + th * 0.16, t, 0.08);
    engine.sub.frequency.setTargetAtTime(30 + th * 22, t, 0.1);
    engine.level = th;
  }
  function engineStop() {
    if (!engine) return;
    var t = now();
    engine.g.gain.setTargetAtTime(0.0001, t, 0.15);
    engine.subG.gain.setTargetAtTime(0.0001, t, 0.15);
    var e = engine; engine = null;
    setTimeout(function () {
      try { e.src.stop(); e.sub.stop(); e.lfo.stop(); } catch (err) {}
    }, 800);
  }
  function ignition() {
    noiseBurst(0.5, 0.5, 80, 2200, "lowpass");
    blip(60, "sawtooth", 0.4, 0.3, 30);
  }
  function decouple() {
    noiseBurst(0.12, 0.5, 300, 3000, "highpass");
    blip(120, "square", 0.1, 0.25, 60);
  }
  function explosion(big) {
    if (!ensure()) return;
    var t = now();
    var src = noiseSrc(false);
    var f = ctx.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(60, t + (big ? 1.6 : 0.8));
    var g = envGain(t, 0.008, big ? 1.6 : 0.8, big ? 0.9 : 0.55, 0.0001);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t); src.stop(t + 2);
    blip(50, "sine", big ? 1.2 : 0.6, 0.4, 25);
  }
  function chuteDeploy() {
    noiseBurst(0.4, 0.4, 200, 1800, "bandpass");
    setTimeout(function () { noiseBurst(0.25, 0.25, 150, 700, "lowpass"); }, 150);
  }
  function sonicRumble() { noiseBurst(0.8, 0.3, 40, 300, "lowpass"); }

  /* ---------- 风声（连续，随速度/密度） ---------- */
  var wind = null;
  function windSet(intensity) {
    if (!ensure()) return;
    if (!wind) {
      var src = noiseSrc(true);
      var f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 500; f.Q.value = 0.5;
      var g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(sfxBus);
      src.start();
      wind = { src: src, f: f, g: g };
    }
    var t = now();
    var v = Math.max(0, Math.min(1, intensity));
    wind.g.gain.setTargetAtTime(v * 0.28, t, 0.25);
    wind.f.frequency.setTargetAtTime(300 + v * 1400, t, 0.3);
  }
  function windStop() { if (wind) wind.g.gain.setTargetAtTime(0, now(), 0.3); }

  /* ---------- 警报 ---------- */
  function alarm() {
    if (!ensure()) return;
    for (var i = 0; i < 3; i++) {
      (function (i) {
        setTimeout(function () { blip(880, "square", 0.12, 0.15, 660); }, i * 220);
      })(i);
    }
  }

  /* ---------- 环境音乐：舒缓生成式和弦 ---------- */
  var musicTimer = null;
  var chordSets = [
    [130.81, 164.81, 196.00, 246.94],
    [110.00, 130.81, 164.81, 196.00],
    [146.83, 174.61, 220.00, 261.63],
    [98.00, 123.47, 146.83, 196.00],
    [130.81, 155.56, 196.00, 233.08]
  ];
  function playPad(freqs, dur) {
    var t = now();
    freqs.forEach(function (f0, i) {
      var o = ctx.createOscillator();
      o.type = i % 2 === 0 ? "sine" : "triangle";
      o.frequency.value = f0 * (i >= 2 ? 2 : 1);
      o.detune.value = (Math.random() - 0.5) * 8;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.03, t + dur * 0.35);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(musicBus);
      o.start(t); o.stop(t + dur + 0.1);
    });
    // 偶尔的高音闪烁
    if (Math.random() < 0.6) {
      var delay = Math.random() * dur * 0.5;
      setTimeout(function () {
        if (!musicTimer) return;
        var o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = freqs[Math.floor(Math.random() * freqs.length)] * 4;
        var t2 = now();
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t2);
        g.gain.linearRampToValueAtTime(0.045, t2 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t2 + 2.2);
        o.connect(g); g.connect(musicBus);
        o.start(t2); o.stop(t2 + 2.4);
      }, delay * 1000);
    }
  }
  function musicStart(mood) {
    if (!ensure()) return;
    if (musicTimer) return;
    var step = function () {
      var set = chordSets[Math.floor(Math.random() * chordSets.length)];
      var dur = 7 + Math.random() * 5;
      playPad(set, dur);
      musicTimer = setTimeout(step, (dur - 1.5) * 1000);
    };
    step();
  }
  function musicStop() {
    if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
  }
  function musicMood(space) {
    if (!ctx) return;
    musicBus.gain.setTargetAtTime(space ? 0.45 : 0.3, now(), 1.5);
  }

  return {
    ensure: ensure,
    uiClick: uiClick, uiHover: uiHover, uiOpen: uiOpen, uiError: uiError, uiSuccess: uiSuccess,
    digTick: digTick, blockBreak: blockBreak, blockPlace: blockPlace, footstep: footstep, pop: pop,
    engineSet: engineSet, engineStop: engineStop, ignition: ignition,
    decouple: decouple, explosion: explosion, chuteDeploy: chuteDeploy, sonicRumble: sonicRumble,
    windSet: windSet, windStop: windStop, alarm: alarm,
    musicStart: musicStart, musicStop: musicStop, musicMood: musicMood
  };
})();
