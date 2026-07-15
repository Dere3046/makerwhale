/* ============================================================
   textures.js — 程序化像素贴图生成（原创像素资源）
   所有 16x16 贴图均由代码噪声算法绘制，方块像素风格
   ============================================================ */
'use strict';

const TEX = (() => {
  const SIZE = 16;
  const cache = {};

  // 简单可复现伪随机
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hex2rgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function rgb2css(r, g, b) { return `rgb(${r | 0},${g | 0},${b | 0})`; }
  function shade(hexColor, f) {
    const [r, g, b] = hex2rgb(hexColor);
    return rgb2css(
      Math.max(0, Math.min(255, r * f)),
      Math.max(0, Math.min(255, g * f)),
      Math.max(0, Math.min(255, b * f))
    );
  }

  function makeCanvas(w = SIZE, h = SIZE) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // 基础噪声块：底色 + 每像素随机明暗
  function noiseTile(base, variation, seed, opts = {}) {
    const c = makeCanvas();
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed);
    const [r, g, b] = hex2rgb(base);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let f = 1 + (rnd() - 0.5) * variation;
        if (opts.speckle && rnd() < opts.speckle) f *= 0.72;
        if (opts.bright && rnd() < opts.bright) f *= 1.22;
        ctx.fillStyle = rgb2css(r * f, g * f, b * f);
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  // 草方块顶面
  function grassTop(seed, base = '#5d9c3c') {
    const c = noiseTile(base, 0.28, seed, { bright: 0.1 });
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed + 7);
    for (let i = 0; i < 10; i++) {
      const x = (rnd() * SIZE) | 0, y = (rnd() * SIZE) | 0;
      ctx.fillStyle = shade(base, 1.3);
      ctx.fillRect(x, y, 1, 1);
    }
    return c;
  }

  // 树叶：深绿带孔洞感
  function leaves(seed, base = '#2f6b1f') {
    const c = noiseTile(base, 0.5, seed, { speckle: 0.14 });
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed + 3);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect((rnd() * SIZE) | 0, (rnd() * SIZE) | 0, 1, 1);
    }
    return c;
  }

  // 水面：波纹横条
  function water(seed, frame = 0) {
    const c = makeCanvas();
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed + frame * 13);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const wave = Math.sin((x + frame * 2) * 0.7 + y * 1.4) * 0.5 + 0.5;
        const f = 0.8 + wave * 0.34 + (rnd() - 0.5) * 0.1;
        ctx.fillStyle = rgb2css(38 * f, 92 * f, 178 * f);
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  // 石头：灰色带裂纹
  function stone(seed, base = '#7f7f7f') {
    const c = noiseTile(base, 0.22, seed, { speckle: 0.06 });
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed + 11);
    for (let i = 0; i < 3; i++) {
      let x = (rnd() * SIZE) | 0, y = (rnd() * SIZE) | 0;
      ctx.fillStyle = shade(base, 0.65);
      for (let j = 0; j < 4; j++) {
        ctx.fillRect(x, y, 1, 1);
        x += rnd() < 0.5 ? 1 : 0; y += rnd() < 0.6 ? 1 : -0;
        if (x >= SIZE || y >= SIZE) break;
      }
    }
    return c;
  }

  // 雪地
  function snow(seed) {
    return noiseTile('#e8f0f8', 0.08, seed, { bright: 0.15 });
  }

  // 沙子
  function sand(seed) {
    return noiseTile('#dbc879', 0.16, seed, { speckle: 0.04, bright: 0.08 });
  }

  // 菌丝/感染地面：紫黑色 + 亮紫斑点
  function corrupt(seed, level = 1) {
    const base = level >= 2 ? '#3d1a4d' : '#4a2a5a';
    const c = noiseTile(base, 0.4, seed, { speckle: 0.1 });
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed + 5);
    const dots = 4 + level * 4;
    for (let i = 0; i < dots; i++) {
      ctx.fillStyle = rnd() < 0.5 ? '#b06bd0' : '#8e44ad';
      ctx.fillRect((rnd() * SIZE) | 0, (rnd() * SIZE) | 0, 1, 1);
    }
    return c;
  }

  // 村庄地面：木板色
  function plank(seed, base = '#b58d5b') {
    const c = makeCanvas();
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed);
    const [r, g, b] = hex2rgb(base);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let f = 1 + (rnd() - 0.5) * 0.14;
        if (y % 4 === 3) f *= 0.62;           // 板缝
        if (x === 0 || x === 8) f *= 0.72;
        ctx.fillStyle = rgb2css(r * f, g * f, b * f);
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  // 农田：深褐垄沟 + 绿苗
  function farmland(seed) {
    const c = makeCanvas();
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const row = (y % 4) < 2;
        const f = (row ? 0.9 : 0.6) + (rnd() - 0.5) * 0.15;
        ctx.fillStyle = rgb2css(96 * f, 64 * f, 40 * f);
        ctx.fillRect(x, y, 1, 1);
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = (rnd() * SIZE) | 0;
      const y = ((rnd() * 4) | 0) * 4 + ((rnd() * 2) | 0);
      ctx.fillStyle = rnd() < 0.5 ? '#6ab84a' : '#4a9030';
      ctx.fillRect(x, y, 1, 1);
    }
    return c;
  }

  // 岩浆
  function lava(seed, frame = 0) {
    const c = makeCanvas();
    const ctx = c.getContext('2d');
    const rnd = mulberry32(seed + frame * 17);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const wave = Math.sin(x * 0.9 + frame) * Math.cos(y * 0.8 - frame * 0.7) * 0.5 + 0.5;
        const f = 0.7 + wave * 0.5 + (rnd() - 0.5) * 0.15;
        ctx.fillStyle = rgb2css(226 * f, (90 + wave * 80) * f, 20 * f);
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  // 深色蘑菇岩（下界风格红黑地面）
  function netherrack(seed) {
    return noiseTile('#6e2727', 0.36, seed, { speckle: 0.12 });
  }

  // 末地岩：淡黄白
  function endstone(seed) {
    return noiseTile('#d9d99a', 0.14, seed, { speckle: 0.06 });
  }

  /* ---------------- 精灵：单位与图标 (16x16 像素画) ---------------- */

  // 通用像素画绘制器：用字符串数组 + 调色板
  function sprite(rows, palette, scale = 1) {
    const h = rows.length, w = rows[0].length;
    const c = makeCanvas(w * scale, h * scale);
    const ctx = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (ch === '.' || ch === ' ') continue;
        ctx.fillStyle = palette[ch];
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    return c;
  }

  // 僵尸头（感染标记）
  const zombieHead = () => sprite([
    '..GGGGGGGGGG..',
    '.GGggGGGGggGG.',
    'GGggggGGggggGG',
    'GGgDDgGGgDDgGG',
    'GGgDDgGGgDDgGG',
    'GGggggGGggggGG',
    'GGGGGGGGGGGGGG',
    'GGGgggggggGGGG',
    'GGGgDDDDDgGGGG',
    'GGGggggggGGGGG',
    '.GGGGGGGGGGGG.',
    '..GGGGGGGGGG..',
  ], { G: '#4a7a3a', g: '#3a6030', D: '#16220e' });

  // 铁傀儡头（军团标记）
  const golemHead = () => sprite([
    '..IIIIIIIIII..',
    '.IIiiIIIIiiII.',
    'IIiiiiIIiiiiII',
    'IIiRRiIIiRRiII',
    'IIiiiiIIiiiiII',
    'IIIIIIIIIIIIII',
    'IIIvvvvvvvIIII',
    'IIIvIIIIIvIIII',
    'IIvvIIIIIIvvII',
    'IIvIIIIIIIIvII',
    '.IIIIIIIIIIII.',
    '..IIIIIIIIII..',
  ], { I: '#c8c8c0', i: '#a8a89e', R: '#d03030', v: '#7a9a6a' });

  // 村庄小屋图标
  const houseIcon = () => sprite([
    '.....RR.....',
    '....RRRR....',
    '...RRRRRR...',
    '..RRRRRRRR..',
    '.RRRRRRRRRR.',
    'RRRRRRRRRRRR',
    '.WWWWWWWWWW.',
    '.WWdWWWWddW.',
    '.WWdWWWWddW.',
    '.WWdWWWWWWW.',
    '.WWdWWWWWWW.',
    '.WWWWWWWWWW.',
  ], { R: '#8a4a2a', W: '#b58d5b', d: '#5a3a20' });

  // 心（生命值/民心）
  const heart = (full = true) => sprite([
    '.RR..RR.',
    'RRRRRRRR',
    'RRRRRRRR',
    'RRRRRRRR',
    '.RRRRRR.',
    '..RRRR..',
    '...RR...',
  ], full
    ? { R: '#dc3c3c' }
    : { R: '#3a3a3a' }, 2);

  const heartHalf = () => {
    const c = makeCanvas(16, 14);
    const ctx = c.getContext('2d');
    ctx.drawImage(heart(false), 0, 0);
    const fullC = heart(true);
    ctx.drawImage(fullC, 0, 0, 8, 14, 0, 0, 8, 14);
    return c;
  };

  // 绿宝石
  const emerald = () => sprite([
    '...EE...',
    '..EEEE..',
    '.EEeeEE.',
    'EEeeeeEE',
    'EEeeeeEE',
    '.EEeeEE.',
    '..EEEE..',
    '...EE...',
  ], { E: '#1a9a50', e: '#4ae08a' }, 2);

  // 旗帜（叛军控制）
  const flag = () => sprite([
    'P.........',
    'PFFFFFF...',
    'PFFffFFF..',
    'PFFffFFFF.',
    'PFFFFFFF..',
    'PFFFFFF...',
    'P.........',
    'P.........',
    'P.........',
    'P.........',
  ], { P: '#6b4d30', F: '#e67e22', f: '#ffd080' });

  // 政府盾牌
  const shield = () => sprite([
    'BBBBBBBB',
    'BbbbbbbB',
    'BbBBBBbB',
    'BbBwwBbB',
    'BbBwwBbB',
    'BbBBBBbB',
    '.BbbbbB.',
    '..BbbB..',
    '...BB...',
  ], { B: '#1a4a7a', b: '#3080c0', w: '#e8f0ff' });

  // 药水瓶（解药）
  const potion = () => sprite([
    '...CC...',
    '...CC...',
    '..CggC..',
    '.CggggC.',
    '.CggggC.',
    '.CggggC.',
    '..CCCC..',
  ], { C: '#c8c8d8', g: '#3ad0e8' }, 2);

  /* ---------------- 导出 ---------------- */

  function get(name, seed = 0, frame = 0) {
    const key = `${name}:${seed}:${frame}`;
    if (cache[key]) return cache[key];
    let c;
    switch (name) {
      case 'grass': c = grassTop(seed); break;
      case 'grass_cold': c = grassTop(seed, '#7ba080'); break;
      case 'grass_jungle': c = grassTop(seed, '#3c8c28'); break;
      case 'grass_swamp': c = grassTop(seed, '#5a7040'); break;
      case 'forest': c = leaves(seed); break;
      case 'jungle_leaves': c = leaves(seed, '#1f5c14'); break;
      case 'water': c = water(seed, frame); break;
      case 'stone': c = stone(seed); break;
      case 'stone_dark': c = stone(seed, '#5f5f66'); break;
      case 'snow': c = snow(seed); break;
      case 'sand': c = sand(seed); break;
      case 'corrupt1': c = corrupt(seed, 1); break;
      case 'corrupt2': c = corrupt(seed, 2); break;
      case 'plank': c = plank(seed); break;
      case 'farmland': c = farmland(seed); break;
      case 'lava': c = lava(seed, frame); break;
      case 'netherrack': c = netherrack(seed); break;
      case 'endstone': c = endstone(seed); break;
      case 'zombie': c = zombieHead(); break;
      case 'golem': c = golemHead(); break;
      case 'house': c = houseIcon(); break;
      case 'heart': c = heart(true); break;
      case 'heart_empty': c = heart(false); break;
      case 'heart_half': c = heartHalf(); break;
      case 'emerald': c = emerald(); break;
      case 'flag': c = flag(); break;
      case 'shield': c = shield(); break;
      case 'potion': c = potion(); break;
      default: c = noiseTile('#ff00ff', 0, seed); break;
    }
    cache[key] = c;
    return c;
  }

  return { get, shade, mulberry32 };
})();
