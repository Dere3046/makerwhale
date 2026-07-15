/* ============================================================
   pathfinding.js — 网格 A* 寻路
   全局: PathGrid, findPath
   terrain: 0=陆地 1=水 2=山岩(全阻挡)
   ============================================================ */
(function () {
  "use strict";
  const { TILE } = window.Engine;

  class PathGrid {
    constructor(cols, rows) {
      this.cols = cols; this.rows = rows;
      this.terrain = new Uint8Array(cols * rows); // 0/1/2
      this.solid = new Uint8Array(cols * rows);   // 建筑占用(阻挡地面&水面)
    }
    idx(x, y) { return y * this.cols + x; }
    inBounds(x, y) { return x >= 0 && y >= 0 && x < this.cols && y < this.rows; }
    setSolid(tx, ty, w, h, v) {
      for (let y = ty; y < ty + h; y++)
        for (let x = tx; x < tx + w; x++)
          if (this.inBounds(x, y)) this.solid[this.idx(x, y)] = v;
    }
    // 某格对某移动类型是否可通行
    passable(x, y, move) {
      if (!this.inBounds(x, y)) return false;
      const i = this.idx(x, y);
      const t = this.terrain[i];
      if (t === 2) return false; // 山岩
      if (this.solid[i]) return false;
      if (move === "water") return t === 1;
      if (move === "hover") return t === 0 || t === 1;
      return t === 0; // land
    }
  }

  // 二叉堆
  class Heap {
    constructor() { this.a = []; }
    get size() { return this.a.length; }
    push(node, f) {
      this.a.push({ node, f });
      let i = this.a.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (this.a[p].f <= this.a[i].f) break;
        [this.a[p], this.a[i]] = [this.a[i], this.a[p]]; i = p;
      }
    }
    pop() {
      const top = this.a[0], last = this.a.pop();
      if (this.a.length) {
        this.a[0] = last; let i = 0;
        const n = this.a.length;
        while (true) {
          let l = 2 * i + 1, r = 2 * i + 2, s = i;
          if (l < n && this.a[l].f < this.a[s].f) s = l;
          if (r < n && this.a[r].f < this.a[s].f) s = r;
          if (s === i) break;
          [this.a[s], this.a[i]] = [this.a[i], this.a[s]]; i = s;
        }
      }
      return top.node;
    }
  }

  const gScore = new Map();
  const fScore = new Map();
  const came = new Map();
  const closed = new Set();

  // A* 寻路，返回世界坐标航点数组(不含起点)
  function findPath(grid, sx, sy, gx, gy, move) {
    if (move === "air") {
      return [{ x: (gx + 0.5) * TILE, y: (gy + 0.5) * TILE }];
    }
    if (!grid.inBounds(gx, gy)) return null;
    // 目标不可通行 -> 找最近可通行格
    if (!grid.passable(gx, gy, move)) {
      const alt = nearestPassable(grid, gx, gy, move);
      if (!alt) return null;
      gx = alt.x; gy = alt.y;
    }
    if (sx === gx && sy === gy) return [];

    gScore.clear(); fScore.clear(); came.clear(); closed.clear();
    const open = new Heap();
    const start = grid.idx(sx, sy);
    const goal = grid.idx(gx, gy);
    gScore.set(start, 0);
    const h0 = heur(sx, sy, gx, gy);
    fScore.set(start, h0);
    open.push(start, h0);

    let iter = 0;
    const maxIter = 12000;
    while (open.size && iter++ < maxIter) {
      const cur = open.pop();
      if (cur === goal) return reconstruct(grid, came, cur);
      if (closed.has(cur)) continue;
      closed.add(cur);
      const cx = cur % grid.cols, cy = (cur / grid.cols) | 0;
      const cg = gScore.get(cur);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy;
          if (!grid.passable(nx, ny, move)) continue;
          if (dx && dy) { // 防止穿角
            if (!grid.passable(cx + dx, cy, move) || !grid.passable(cx, cy + dy, move)) continue;
          }
          const ni = grid.idx(nx, ny);
          if (closed.has(ni)) continue;
          const step = (dx && dy) ? 1.414 : 1;
          const ng = cg + step;
          if (!gScore.has(ni) || ng < gScore.get(ni)) {
            came.set(ni, cur);
            gScore.set(ni, ng);
            const f = ng + heur(nx, ny, gx, gy);
            fScore.set(ni, f);
            open.push(ni, f);
          }
        }
      }
    }
    return null;
  }

  function heur(x, y, gx, gy) {
    const dx = Math.abs(x - gx), dy = Math.abs(y - gy);
    return (dx + dy) + (1.414 - 2) * Math.min(dx, dy);
  }

  function reconstruct(grid, came, cur) {
    const path = [];
    while (came.has(cur)) {
      const x = cur % grid.cols, y = (cur / grid.cols) | 0;
      path.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
      cur = came.get(cur);
    }
    path.reverse();
    return smooth(grid, path);
  }

  // 简单航点抽稀 (去掉共线中间点)
  function smooth(grid, path) {
    if (path.length <= 2) return path;
    const out = [path[0]];
    for (let i = 1; i < path.length - 1; i++) {
      const a = out[out.length - 1], b = path[i], c = path[i + 1];
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (Math.abs(cross) > 1) out.push(b);
    }
    out.push(path[path.length - 1]);
    return out;
  }

  function nearestPassable(grid, gx, gy, move) {
    for (let r = 1; r <= 14; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = gx + dx, y = gy + dy;
          if (grid.passable(x, y, move)) return { x, y };
        }
      }
    }
    return null;
  }

  window.PathGrid = PathGrid;
  window.findPath = findPath;
})();
