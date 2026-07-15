// ============ Utility functions ============
const Utils = {
  clamp: (v, min, max) => v < min ? min : (v > max ? max : v),
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (min, max) => Math.random() * (max - min) + min,
  randInt: (min, max) => Math.floor(Math.random() * (max - min + 1)) + min,
  choice: (arr) => arr[Math.floor(Math.random() * arr.length)],
  dist: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),
  aabb: (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y,
};

// Seeded PRNG (mulberry32)
function makeRNG(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1D value noise for terrain
function makeNoise1D(rng) {
  const perm = [];
  for (let i = 0; i < 512; i++) perm[i] = rng();
  return function (x, freq) {
    const xf = x * freq;
    const x0 = Math.floor(xf);
    const t = xf - x0;
    const s = t * t * (3 - 2 * t);
    const a = perm[((x0 % 512) + 512) % 512];
    const b = perm[(((x0 + 1) % 512) + 512) % 512];
    return Utils.lerp(a, b, s);
  };
}

// 2D value noise for caves / ore
function makeNoise2D(rng) {
  const size = 256;
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  function at(ix, iy) {
    ix = ((ix % size) + size) % size;
    iy = ((iy % size) + size) % size;
    return grid[iy * size + ix];
  }
  return function (x, y, freq) {
    const xf = x * freq, yf = y * freq;
    const x0 = Math.floor(xf), y0 = Math.floor(yf);
    const tx = xf - x0, ty = yf - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const n00 = at(x0, y0), n10 = at(x0 + 1, y0);
    const n01 = at(x0, y0 + 1), n11 = at(x0 + 1, y0 + 1);
    return Utils.lerp(Utils.lerp(n00, n10, sx), Utils.lerp(n01, n11, sx), sy);
  };
}

// Fractal brownian motion helper
function fbm2D(noise, x, y, freq, octaves) {
  let amp = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, freq) * amp;
    norm += amp;
    amp *= 0.5; freq *= 2;
  }
  return sum / norm;
}

function showMsg(text, color = '#fff') {
  const log = document.getElementById('msg-log');
  const el = document.createElement('div');
  el.className = 'msg';
  el.style.color = color;
  el.textContent = text;
  log.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}
