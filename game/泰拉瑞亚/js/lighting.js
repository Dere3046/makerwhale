// ============ Lighting System ============
// Tile-based light propagation with colored light sources & sunlight.
class Lighting {
  constructor(world) {
    this.world = world;
    this.w = world.w;
    this.h = world.h;
    // light channels stored per tile (0..1), R,G,B
    this.lr = new Float32Array(this.w * this.h);
    this.lg = new Float32Array(this.w * this.h);
    this.lb = new Float32Array(this.w * this.h);
  }

  idx(x, y) { return y * this.w + x; }

  // Compute lighting only for the visible region (+padding) each frame region
  compute(x0, y0, x1, y1, sunLevel) {
    const w = this.w, h = this.h;
    x0 = Utils.clamp(x0 - 12, 0, w - 1);
    y0 = Utils.clamp(y0 - 12, 0, h - 1);
    x1 = Utils.clamp(x1 + 12, 0, w - 1);
    y1 = Utils.clamp(y1 + 12, 0, h - 1);
    const world = this.world;

    // Reset region
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = this.idx(x, y);
        this.lr[i] = this.lg[i] = this.lb[i] = 0;
      }
    }

    // Seed sources: sunlight (open to sky) + emissive tiles
    for (let x = x0; x <= x1; x++) {
      let sky = true;
      // Determine if sky is open above column start
      for (let y = 0; y < y0; y++) {
        const t = world.getTile(x, y);
        const wall = world.getWall(x, y);
        if ((t !== TILE.AIR && TileData[t] && TileData[t].solid) || wall) { sky = false; break; }
      }
      for (let y = y0; y <= y1; y++) {
        const i = this.idx(x, y);
        const t = world.getTile(x, y);
        const wall = world.getWall(x, y);
        const td = TileData[t];
        // Sunlight
        if (sky) {
          const s = sunLevel;
          this.lr[i] = Math.max(this.lr[i], s);
          this.lg[i] = Math.max(this.lg[i], s * 0.98);
          this.lb[i] = Math.max(this.lb[i], s * 0.92);
        }
        // Block sky if solid or has wall
        if ((td && td.solid && t !== TILE.AIR) || wall) sky = false;
        // Emissive
        if (td && td.light) {
          const lc = td.lightColor || [255, 240, 210];
          this.lr[i] = Math.max(this.lr[i], td.light * lc[0] / 255);
          this.lg[i] = Math.max(this.lg[i], td.light * lc[1] / 255);
          this.lb[i] = Math.max(this.lb[i], td.light * lc[2] / 255);
        }
      }
    }

    // Player-held torch / dynamic sources injected externally via addSource before propagate
    if (this._sources) {
      for (const s of this._sources) {
        if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue;
        const i = this.idx(s.x, s.y);
        this.lr[i] = Math.max(this.lr[i], s.r);
        this.lg[i] = Math.max(this.lg[i], s.g);
        this.lb[i] = Math.max(this.lb[i], s.b);
      }
    }

    // Propagate (multiple passes, both directions)
    const decayAir = 0.86, decaySolid = 0.72;
    const passes = 3;
    for (let p = 0; p < passes; p++) {
      // forward
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          this._spread(x, y, x0, y0, x1, y1, decayAir, decaySolid);
      // backward
      for (let y = y1; y >= y0; y--)
        for (let x = x1; x >= x0; x--)
          this._spread(x, y, x0, y0, x1, y1, decayAir, decaySolid);
    }
    this._sources = null;
  }

  _spread(x, y, x0, y0, x1, y1, decayAir, decaySolid) {
    const i = this.idx(x, y);
    const t = this.world.getTile(x, y);
    const td = TileData[t];
    const solid = td && td.solid && t !== TILE.AIR;
    const d = solid ? decaySolid : decayAir;
    let r = this.lr[i], g = this.lg[i], b = this.lb[i];
    // neighbors
    const neigh = [
      [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]
    ];
    for (const [nx, ny] of neigh) {
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
      const ni = this.idx(nx, ny);
      const nr = this.lr[ni] * d, ng = this.lg[ni] * d, nb = this.lb[ni] * d;
      if (nr > r) r = nr;
      if (ng > g) g = ng;
      if (nb > b) b = nb;
    }
    this.lr[i] = r; this.lg[i] = g; this.lb[i] = b;
  }

  addSources(sources) { this._sources = sources; }

  getLight(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0];
    const i = this.idx(x, y);
    return [this.lr[i], this.lg[i], this.lb[i]];
  }
}
