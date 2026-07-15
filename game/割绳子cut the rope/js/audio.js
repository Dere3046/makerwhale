// Synthesized sound engine using WebAudio - no external files needed.
const Sound = (() => {
  let ctx = null;
  let enabled = true;
  let masterGain = null;

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.6;
      masterGain.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }

  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
  function setEnabled(v) { enabled = v; }

  function env(node, t, attack, decay, peak, sustain) {
    const g = node.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + attack + decay);
  }

  function tone({ freq = 440, type = 'sine', dur = 0.2, vol = 0.3, slideTo = null, attack = 0.01, decay = 0.08 }) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    env(g, t, attack, decay, vol, 0.0001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noise({ dur = 0.15, vol = 0.3, filterFreq = 2000, type = 'lowpass' }) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter(); filt.type = type; filt.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(g); g.connect(masterGain);
    src.start(t); src.stop(t + dur);
  }

  const sfx = {
    cut() { init(); noise({ dur: 0.12, vol: 0.25, filterFreq: 5000, type: 'highpass' }); tone({ freq: 900, slideTo: 1600, type: 'triangle', dur: 0.1, vol: 0.15 }); },
    star() { init(); tone({ freq: 1200, slideTo: 1800, type: 'sine', dur: 0.18, vol: 0.28 }); tone({ freq: 1600, slideTo: 2400, type: 'sine', dur: 0.14, vol: 0.15, attack: 0.02 }); },
    bubble() { init(); tone({ freq: 300, slideTo: 700, type: 'sine', dur: 0.25, vol: 0.25 }); },
    pop() { init(); tone({ freq: 800, slideTo: 200, type: 'sine', dur: 0.12, vol: 0.25 }); },
    win() { init();
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => setTimeout(() => tone({ freq: f, type: 'triangle', dur: 0.3, vol: 0.3 }), i * 120));
    },
    lose() { init(); tone({ freq: 400, slideTo: 120, type: 'sawtooth', dur: 0.5, vol: 0.25 }); },
    eat() { init(); tone({ freq: 200, slideTo: 90, type: 'sawtooth', dur: 0.2, vol: 0.3 }); noise({ dur: 0.15, vol: 0.15, filterFreq: 800 }); },
    spike() { init(); noise({ dur: 0.2, vol: 0.3, filterFreq: 3000 }); tone({ freq: 200, slideTo: 60, type: 'square', dur: 0.2, vol: 0.2 }); },
    bounce() { init(); tone({ freq: 500, slideTo: 900, type: 'sine', dur: 0.1, vol: 0.2 }); },
    button() { init(); tone({ freq: 700, type: 'square', dur: 0.06, vol: 0.15 }); },
    air() { init(); noise({ dur: 0.25, vol: 0.12, filterFreq: 1200, type: 'bandpass' }); },
    spider() { init(); tone({ freq: 250, slideTo: 150, type: 'sawtooth', dur: 0.3, vol: 0.2 }); }
  };

  return { init, resume, setEnabled, sfx, get enabled() { return enabled; } };
})();
