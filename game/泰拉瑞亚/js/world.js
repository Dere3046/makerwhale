// ============ World: generation, tiles, liquids ============
const TS = 16; // tile size in px

class World {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.seed = seed >>> 0;
    this.tiles = new Uint8Array(w * h);
    this.walls = new Uint8Array(w * h);       // background walls
    this.liquid = new Uint8Array(w * h);      // 0..255 liquid level; type via tile WATER/LAVA marker
    this.liquidType = new Uint8Array(w * h);  // 0 none,1 water,2 lava
    this.damage = new Float32Array(w * h);    // mining progress 0..1
    this.surfaceY = new Int16Array(w);        // surface height per column
    this.spawnX = Math.floor(w / 2);
    this.spawnY = 0;
    this.chests = {};                          // key x,y -> items array
    this.trees = [];
  }

  idx(x, y) { return y * this.w + x; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  getTile(x, y) { return this.inBounds(x, y) ? this.tiles[this.idx(x, y)] : TILE.STONE; }
  setTile(x, y, t) { if (this.inBounds(x, y)) this.tiles[this.idx(x, y)] = t; }
  getWall(x, y) { return this.inBounds(x, y) ? this.walls[this.idx(x, y)] : 0; }
  setWall(x, y, wl) { if (this.inBounds(x, y)) this.walls[this.idx(x, y)] = wl; }

  isSolid(x, y) {
    const t = this.getTile(x, y);
    const d = TileData[t];
    return d && d.solid;
  }
  isPlatform(x, y) {
    const t = this.getTile(x, y);
    const d = TileData[t];
    return d && d.platform;
  }

  // ---------- Generation ----------
  generate() {
    const rng = makeRNG(this.seed);
    const n1 = makeNoise1D(makeRNG(this.seed ^ 0x1234));
    const n2 = makeNoise2D(makeRNG(this.seed ^ 0x9abc));
    const nOre = makeNoise2D(makeRNG(this.seed ^ 0x55aa));
    const w = this.w, h = this.h;

    const surfaceBase = Math.floor(h * 0.30);
    const caveStart = Math.floor(h * 0.38);
    const rockStart = Math.floor(h * 0.42);
    const hellStart = Math.floor(h * 0.90);

    // Biome map: 0 forest, 1 desert, 2 snow, 3 jungle
    // left side snow, right desert, middle forest, a jungle patch
    const jungleCenter = Math.floor(w * (0.68 + rng() * 0.1));
    const jungleHalf = Math.floor(w * 0.09);

    const biomeAt = (x) => {
      if (x < w * 0.14) return 2;         // snow
      if (x > w * 0.86) return 1;         // desert
      if (Math.abs(x - jungleCenter) < jungleHalf) return 3; // jungle
      return 0;                            // forest
    };

    // 1) Surface heightmap
    for (let x = 0; x < w; x++) {
      let hgt = fbm2D((xx, yy, f) => n1(xx, f), x, 0, 0.012, 4);
      let elev = surfaceBase + Math.floor((hgt - 0.5) * 60);
      // small hills detail
      elev += Math.floor((n1(x, 0.06) - 0.5) * 12);
      const b = biomeAt(x);
      if (b === 1) elev += 6;   // desert lower/flatter
      if (b === 2) elev -= 2;
      elev = Utils.clamp(elev, 40, caveStart - 6);
      this.surfaceY[x] = elev;
    }

    // 2) Fill terrain
    for (let x = 0; x < w; x++) {
      const sy = this.surfaceY[x];
      const b = biomeAt(x);
      for (let y = sy; y < h; y++) {
        const i = this.idx(x, y);
        let t = TILE.STONE;
        const depth = y - sy;
        if (b === 1) { // desert
          if (depth < 14) t = TILE.SAND; else t = TILE.STONE;
        } else if (b === 2) { // snow
          if (depth === 0) t = TILE.SNOW;
          else if (depth < 10) t = (rng() < 0.5 ? TILE.SNOW : TILE.ICE);
          else t = (depth < 16 ? TILE.DIRT : TILE.STONE);
        } else if (b === 3) { // jungle
          if (depth === 0) t = TILE.JUNGLE_GRASS;
          else if (depth < 22) t = TILE.MUD;
          else t = TILE.STONE;
        } else { // forest
          if (depth === 0) t = TILE.GRASS;
          else if (depth < 10 + Math.floor(n1(x, 0.1) * 8)) t = TILE.DIRT;
          else t = TILE.STONE;
        }
        this.tiles[i] = t;
        // background walls underground
        if (y > sy + 4) {
          if (b === 3) this.walls[i] = TILE.MUD;
          else if (y > rockStart) this.walls[i] = TILE.STONE;
          else this.walls[i] = TILE.DIRT;
        }
      }
    }

    // 3) Clay pockets & dirt patches in stone
    for (let x = 0; x < w; x++) {
      for (let y = rockStart; y < h - 40; y++) {
        const i = this.idx(x, y);
        if (this.tiles[i] !== TILE.STONE) continue;
        const c = n2(x, y, 0.08);
        if (c > 0.80) this.tiles[i] = TILE.DIRT;
      }
    }

    // 4) Caves (2D noise threshold, more open deeper)
    for (let x = 2; x < w - 2; x++) {
      for (let y = caveStart; y < h - 6; y++) {
        const i = this.idx(x, y);
        if (this.tiles[i] === TILE.AIR) continue;
        let cv = fbm2D(n2, x, y, 0.045, 3);
        // tunnels
        let worm = Math.abs(n2(x, y, 0.02) - 0.5);
        const openness = Utils.clamp((y - caveStart) / (h - caveStart), 0, 1);
        const thr = 0.40 - openness * 0.05;
        if (cv > 0.62 || worm < 0.028) {
          this.tiles[i] = TILE.AIR;
        }
      }
    }

    // 5) Ores
    const oreVein = (tileId, minDepth, maxDepth, freq, thr, seedOff) => {
      const nn = makeNoise2D(makeRNG(this.seed ^ seedOff));
      for (let x = 0; x < w; x++) {
        for (let y = minDepth; y < Math.min(maxDepth, h); y++) {
          const i = this.idx(x, y);
          if (this.tiles[i] !== TILE.STONE) continue;
          if (nn(x, y, freq) > thr) this.tiles[i] = tileId;
        }
      }
    };
    const useTin = rng() < 0.5, useLead = rng() < 0.5, useTung = rng() < 0.5, usePlat = rng() < 0.5;
    oreVein(TILE.COAL, rockStart, h - 30, 0.16, 0.80, 0x01);
    oreVein(useTin ? TILE.TIN : TILE.COPPER, rockStart, Math.floor(h * 0.7), 0.18, 0.82, 0x02);
    oreVein(useLead ? TILE.LEAD : TILE.IRON, Math.floor(h * 0.5), Math.floor(h * 0.8), 0.19, 0.85, 0x03);
    oreVein(useTung ? TILE.TUNGSTEN : TILE.SILVER, Math.floor(h * 0.6), Math.floor(h * 0.88), 0.20, 0.87, 0x04);
    oreVein(usePlat ? TILE.PLATINUM : TILE.GOLD, Math.floor(h * 0.7), hellStart, 0.21, 0.885, 0x05);
    oreVein(TILE.DIAMOND, Math.floor(h * 0.72), hellStart, 0.24, 0.93, 0x06);
    oreVein(TILE.GEM_RUBY, Math.floor(h * 0.72), hellStart, 0.24, 0.93, 0x07);

    // 6) Underworld (hell)
    for (let x = 0; x < w; x++) {
      for (let y = hellStart; y < h; y++) {
        const i = this.idx(x, y);
        const cv = fbm2D(n2, x, y + 999, 0.05, 3);
        if (y > h - 4) { this.tiles[i] = TILE.ASH; this.walls[i] = 0; continue; }
        if (cv > 0.55) this.tiles[i] = TILE.AIR;
        else {
          this.tiles[i] = (nOre(x, y, 0.15) > 0.80) ? TILE.HELLSTONE : TILE.ASH;
        }
        this.walls[i] = 0;
      }
    }
    // lava lakes in hell
    for (let x = 0; x < w; x++) {
      for (let y = hellStart + 6; y < h - 6; y++) {
        const i = this.idx(x, y);
        if (this.tiles[i] === TILE.AIR && this.tiles[this.idx(x, y + 1)] !== TILE.AIR) {
          if (fbm2D(n2, x, y, 0.03, 2) > 0.5) { this.liquidType[i] = 2; this.liquid[i] = 255; }
        }
      }
    }

    // 7) Underground cabins with chests
    this.placeChests(rng, rockStart, hellStart);

    // 8) Surface decoration: trees, cactus, grass, water ponds
    this.decorateSurface(rng, n1, biomeAt);

    // 9) Water in surface caves / ponds
    this.placeSurfaceWater(rng, biomeAt);

    // 10) spawn point (find grass surface near center)
    let sx = Math.floor(w / 2);
    this.spawnX = sx;
    this.spawnY = this.surfaceY[sx] - 3;

    // settle initial liquids a bit
    for (let k = 0; k < 40; k++) this.updateLiquids(true);
  }

  decorateSurface(rng, n1, biomeAt) {
    const w = this.w;
    for (let x = 3; x < w - 3; x++) {
      const sy = this.surfaceY[x];
      const top = this.getTile(x, sy);
      const b = biomeAt(x);
      if (this.getTile(x, sy - 1) !== TILE.AIR) continue;

      if (b === 0 && top === TILE.GRASS && rng() < 0.16) {
        this.growTree(x, sy - 1, rng, 'forest');
      } else if (b === 3 && top === TILE.JUNGLE_GRASS && rng() < 0.22) {
        this.growTree(x, sy - 1, rng, 'jungle');
      } else if (b === 2 && rng() < 0.14) {
        this.growTree(x, sy - 1, rng, 'snow');
      } else if (b === 1 && top === TILE.SAND && rng() < 0.10) {
        // cactus
        const ch = Utils.randInt(2, 4);
        for (let k = 0; k < ch; k++) {
          if (this.getTile(x, sy - 1 - k) === TILE.AIR) this.setTile(x, sy - 1 - k, TILE.CACTUS);
        }
      } else if ((b === 0 || b === 3) && rng() < 0.20) {
        // grass tuft / mushroom
        if (rng() < 0.3) this.setTile(x, sy - 1, TILE.MUSHROOM);
      }
    }
  }

  growTree(x, groundY, rng, kind) {
    const height = Utils.randInt(5, 11);
    for (let k = 0; k < height; k++) {
      const y = groundY - k;
      if (!this.inBounds(x, y)) break;
      if (this.getTile(x, y) !== TILE.AIR) break;
      this.setTile(x, y, TILE.TREE);
    }
    // canopy
    const topY = groundY - height;
    const leafColor = kind;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 1; dy++) {
        const lx = x + dx, ly = topY + dy;
        if (Math.abs(dx) + Math.abs(dy) <= 3 && this.getTile(lx, ly) === TILE.AIR) {
          this.setTile(lx, ly, TILE.LEAVES);
        }
      }
    }
    this.trees.push({ x, base: groundY, height, kind });
  }

  placeChests(rng, rockStart, hellStart) {
    const w = this.w, h = this.h;
    const target = Math.max(6, Math.floor(w / 40));
    let placed = 0, attempts = 0;
    while (placed < target && attempts < target * 40) {
      attempts++;
      const cx = Utils.randInt(6, w - 6);
      let cy = Utils.randInt(rockStart + 6, hellStart - 6);
      // scan downward to find an air cell that has a solid floor
      let found = -1;
      for (let s = 0; s < 40; s++) {
        const y = cy + s;
        if (y >= hellStart - 2) break;
        if (this.getTile(cx, y) === TILE.AIR && this.isSolid(cx, y + 1) &&
            this.getTile(cx, y - 1) === TILE.AIR) { found = y; break; }
      }
      if (found < 0) continue;
      cy = found;
      this.setTile(cx, cy, TILE.CHEST);
      this.chests[cx + ',' + cy] = this.rollChestLoot(rng, cy / h);
      if (this.getTile(cx + 1, cy) === TILE.AIR && this.isSolid(cx + 1, cy + 1)) this.setTile(cx + 1, cy, TILE.TORCH);
      placed++;
    }
  }

  rollChestLoot(rng, depthFrac) {
    const loot = [];
    const pool = [
      ['torch', 5, 15], ['wood', 10, 30], ['arrow', 15, 40], ['gel', 5, 20],
      ['iron_ore', 3, 10], ['copper_ore', 5, 15], ['hp_potion', 1, 3],
      ['mp_potion', 1, 2], ['gold_ore', 2, 6],
    ];
    // guaranteed a possible accessory / weapon deeper
    if (rng() < 0.35) loot.push({ item: Utils.choice(['cloud_boots', 'hermes_boots', 'band_regen', 'shackle', 'feather']), count: 1 });
    if (depthFrac > 0.6 && rng() < 0.3) loot.push({ item: 'silver_sword', count: 1 });
    const n = Utils.randInt(2, 5);
    for (let i = 0; i < n; i++) {
      const p = Utils.choice(pool);
      loot.push({ item: p[0], count: Utils.randInt(p[1], p[2]) });
    }
    return loot;
  }

  placeSurfaceWater(rng, biomeAt) {
    const w = this.w;
    // find local minima on surface and fill some with water
    for (let x = 5; x < w - 5; x++) {
      const sy = this.surfaceY[x];
      const left = this.surfaceY[x - 1], right = this.surfaceY[x + 1];
      if (sy > left && sy > right && rng() < 0.25 && biomeAt(x) !== 1) {
        // small pond
        const depth = Utils.randInt(2, 5);
        for (let d = 0; d < depth; d++) {
          const y = sy - d;
          const i = this.idx(x, y);
          if (this.getTile(x, y) === TILE.AIR) { this.liquidType[i] = 1; this.liquid[i] = 255; }
        }
      }
    }
  }

  // ---------- Liquid simulation ----------
  updateLiquids(fast) {
    const w = this.w, h = this.h;
    // Only iterate a band? For simplicity iterate bottom-up occasionally.
    // To keep perf we process a random subset each tick unless fast(full).
    const process = (x, y) => {
      const i = this.idx(x, y);
      const amt = this.liquid[i];
      if (amt === 0) return;
      const type = this.liquidType[i];
      if (this.isSolid(x, y)) { return; }
      // flow down
      const below = this.idx(x, y + 1);
      if (y + 1 < h && !this.isSolid(x, y + 1)) {
        const space = 255 - this.liquid[below];
        if (space > 0 && (this.liquidType[below] === 0 || this.liquidType[below] === type)) {
          const move = Math.min(amt, space);
          this.liquid[below] += move;
          this.liquidType[below] = type;
          this.liquid[i] -= move;
          if (this.liquid[i] === 0) { this.liquidType[i] = 0; return; }
        } else if (this.liquidType[below] !== type && this.liquid[below] > 0) {
          // water+lava = obsidian
          this.handleMix(x, y, x, y + 1, type, this.liquidType[below]);
          return;
        }
      }
      // flow sideways
      const cur = this.liquid[i];
      for (const dx of (Math.random() < 0.5 ? [-1, 1] : [1, -1])) {
        const nx = x + dx;
        if (nx < 0 || nx >= w) continue;
        if (this.isSolid(nx, y)) continue;
        const ni = this.idx(nx, y);
        if (this.liquidType[ni] !== 0 && this.liquidType[ni] !== type) {
          this.handleMix(x, y, nx, y, type, this.liquidType[ni]); continue;
        }
        if (this.liquid[ni] < this.liquid[i] - 2) {
          const diff = Math.floor((this.liquid[i] - this.liquid[ni]) / 2);
          if (diff > 0) {
            this.liquid[ni] += diff; this.liquidType[ni] = type;
            this.liquid[i] -= diff;
          }
        }
      }
    };

    if (fast) {
      for (let y = h - 2; y >= 0; y--)
        for (let x = 0; x < w; x++) process(x, y);
    } else {
      // process visible-ish random band handled by game via updateLiquidsRegion
    }
  }

  updateLiquidsRegion(x0, y0, x1, y1) {
    x0 = Utils.clamp(x0, 0, this.w - 1); x1 = Utils.clamp(x1, 0, this.w - 1);
    y0 = Utils.clamp(y0, 0, this.h - 1); y1 = Utils.clamp(y1, 0, this.h - 1);
    for (let y = y1; y >= y0; y--) {
      for (let x = x0; x <= x1; x++) {
        const i = this.idx(x, y);
        if (this.liquid[i] === 0) continue;
        this._flowCell(x, y);
      }
    }
  }

  _flowCell(x, y) {
    const w = this.w, h = this.h;
    const i = this.idx(x, y);
    const amt = this.liquid[i];
    if (amt === 0) return;
    const type = this.liquidType[i];
    if (this.isSolid(x, y)) { this.liquid[i] = 0; this.liquidType[i] = 0; return; }
    // down
    if (y + 1 < h && !this.isSolid(x, y + 1)) {
      const below = this.idx(x, y + 1);
      if (this.liquidType[below] === 0 || this.liquidType[below] === type) {
        const space = 255 - this.liquid[below];
        if (space > 0) {
          const move = Math.min(amt, space);
          this.liquid[below] += move; this.liquidType[below] = type;
          this.liquid[i] -= move;
          if (this.liquid[i] === 0) { this.liquidType[i] = 0; return; }
        }
      } else {
        this.handleMix(x, y, x, y + 1, type, this.liquidType[below]); return;
      }
    }
    // sideways balance
    for (const dx of (Math.random() < 0.5 ? [-1, 1] : [1, -1])) {
      const nx = x + dx;
      if (nx < 0 || nx >= w || this.isSolid(nx, y)) continue;
      const ni = this.idx(nx, y);
      if (this.liquidType[ni] !== 0 && this.liquidType[ni] !== type) {
        this.handleMix(x, y, nx, y, type, this.liquidType[ni]); continue;
      }
      if (this.liquid[ni] < this.liquid[i] - 1) {
        const diff = Math.floor((this.liquid[i] - this.liquid[ni]) / 2);
        if (diff > 0) { this.liquid[ni] += diff; this.liquidType[ni] = type; this.liquid[i] -= diff; }
      }
    }
    if (this.liquid[i] < 2) { this.liquid[i] = 0; this.liquidType[i] = 0; }
  }

  handleMix(ax, ay, bx, by, ta, tb) {
    // water(1) + lava(2) -> obsidian at lava, remove water
    const waterCell = ta === 1 ? { x: ax, y: ay } : { x: bx, y: by };
    const lavaCell = ta === 2 ? { x: ax, y: ay } : { x: bx, y: by };
    const li = this.idx(lavaCell.x, lavaCell.y);
    const wi = this.idx(waterCell.x, waterCell.y);
    this.setTile(lavaCell.x, lavaCell.y, TILE.OBSIDIAN);
    this.liquid[li] = 0; this.liquidType[li] = 0;
    this.liquid[wi] = Math.max(0, this.liquid[wi] - 40);
    if (this.liquid[wi] === 0) this.liquidType[wi] = 0;
  }

  getLiquid(x, y) {
    if (!this.inBounds(x, y)) return { amt: 0, type: 0 };
    const i = this.idx(x, y);
    return { amt: this.liquid[i], type: this.liquidType[i] };
  }
}
