'use strict';

// ---------- Stats system (based on Isaac Rebirth formulas) ----------
// Fire rate: MaxFireDelay (frames). Displayed Tears = 30 / (MaxFireDelay + 1).
// Tears-up flat items reduce MaxFireDelay. We store fireDelay in frames (60fps).

const BASE_STATS = {
  speed: 1.0,       // multiplier -> pixel speed = speed * PX_SPEED
  fireDelay: 10,    // frames between shots (lower = faster)
  damage: 3.5,      // per tear
  range: 6.5,       // tear height/range factor
  shotSpeed: 1.0,   // tear velocity multiplier
  luck: 0,
  tearFalloff: 0    // extra
};

// Convert fireDelay to displayed tears stat
function tearsStat(fireDelay) { return 30 / (fireDelay + 1); }

// Characters
const CHARACTERS = {
  isaac: {
    name: 'Isaac', desc: '均衡起手\n持有 D6',
    maxHearts: 3, // containers (each = 2 hp)
    hearts: 6,    // current red hp (half-hearts)
    stats: {},    // deltas
    startItem: 'd6',
    skin: '#f2d5b0', skinShade: '#d9b489',
    flying: false
  },
  magdalene: {
    name: 'Magdalene', desc: '4 血起手\n伤害偏高',
    maxHearts: 4, hearts: 8,
    stats: { damage: 0.0, speed: -0.1 },
    startItem: null,
    startPill: true,
    skin: '#f2c8b0', skinShade: '#d99f89',
    flying: false
  },
  cain: {
    name: 'Cain', desc: '幸运+\n射速与射程强',
    maxHearts: 2, hearts: 4,
    stats: { luck: 1, range: 2.0, shotSpeed: 0.16, fireDelay: 0 },
    startItem: 'lucky_foot',
    skin: '#e0c8a0', skinShade: '#c0a878',
    eye: '#3a3a3a',
    flying: false
  },
  judas: {
    name: 'Judas', desc: '高伤害\n低血量',
    maxHearts: 1, hearts: 2,
    stats: { damage: 1.0 },
    startItem: 'book_of_belial',
    skin: '#c8a888', skinShade: '#a88868',
    flying: false
  },
  '???': {
    name: '???', desc: '蓝血宝宝\n3 魂心',
    maxHearts: 0, hearts: 0, soulHearts: 6,
    stats: {},
    startItem: null,
    skin: '#bcd0e0', skinShade: '#9ab0c8',
    eye: '#202030',
    flying: false
  },
  eve: {
    name: 'Eve', desc: '低血高危\n死鸟 & 鞭子',
    maxHearts: 2, hearts: 4,
    stats: { damage: 0.0, speed: 0.1 },
    startItem: 'whore_of_babylon',
    skin: '#d8c0b0', skinShade: '#b89888',
    eye: '#101010',
    flying: false
  },
  azazel: {
    name: 'Azazel', desc: '短距恶魔激光\n飞行',
    maxHearts: 0, hearts: 0, soulHearts: 6,
    stats: { damage: 0.0, range: -3.0, fireDelay: 0, flying: true },
    startItem: null,
    brimstone: true,
    skin: '#8a4a4a', skinShade: '#6a2a2a',
    eye: '#ffcc00',
    flying: true
  },
  eden: {
    name: 'Eden', desc: '随机化\n随机数值',
    maxHearts: 0, hearts: 0,
    stats: {},
    random: true,
    skin: '#e0d0c0', skinShade: '#c0b0a0',
    flying: false
  }
};

// Build a fresh stats object for a character
function buildStats(charKey) {
  const c = CHARACTERS[charKey];
  const s = Object.assign({}, BASE_STATS);
  if (c.random) {
    // Eden: randomize
    s.speed = 1.0 + RAND.range(-0.15, 0.25);
    s.fireDelay = clamp(10 + RAND.range(-4, 4), 2, 20);
    s.damage = 3.5 + RAND.range(-1, 2.5);
    s.range = 6.5 + RAND.range(-2, 3);
    s.shotSpeed = 1.0 + RAND.range(-0.15, 0.25);
    s.luck = RAND.int(-1, 2);
  }
  for (const k in (c.stats || {})) {
    if (k === 'flying') { s.flying = c.stats[k]; continue; }
    s[k] = (s[k] || 0) + c.stats[k];
  }
  if (c.flying) s.flying = true;
  return s;
}
