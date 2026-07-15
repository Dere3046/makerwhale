/* ============================================================
   game.js — 世界/经济/系统 主管理器 (window.game / G)
   ============================================================ */
(function () {
  "use strict";
  const { TILE, M } = window.Engine;

  class Game {
    constructor() {
      window.game = this; window.G = this;
      this.cols = 90; this.rows = 68;
      this.worldW = this.cols * TILE;
      this.worldH = this.rows * TILE;
      this.grid = new PathGrid(this.cols, this.rows);
      this.units = [];
      this.buildings = [];
      this.projectiles = [];
      this.fx = [];
      this.oreNodes = []; // {tx,ty}
      this.credits = { 0: 1500, 1: 1500 };
      this.income = { 0: 0, 1: 0 };
      this.tick = 0;
      this.running = false;
      this.gameOver = false;
      this.difficulty = "normal";
      // 空间哈希
      this.cell = 96;
      this.hashCols = Math.ceil(this.worldW / this.cell);
      this.hashRows = Math.ceil(this.worldH / this.cell);
      this.buckets = [];
      // 迷雾
      this.explored = new Uint8Array(this.cols * this.rows);
      this.vis = new Uint8Array(this.cols * this.rows);
      this.fogEnabled = true;
    }

    /* --------- 地图生成 --------- */
    generateMap() {
      const g = this.grid;
      // 全陆地
      g.terrain.fill(0);
      // 水域湖泊 (右侧中部)
      this._blob(Math.floor(this.cols * 0.68), Math.floor(this.rows * 0.5), 11, 1);
      this._blob(Math.floor(this.cols * 0.2), Math.floor(this.rows * 0.62), 7, 1);
      // 山岩障碍
      const rockSpots = [
        [this.cols * 0.5, this.rows * 0.5, 4],
        [this.cols * 0.35, this.rows * 0.3, 3],
        [this.cols * 0.62, this.rows * 0.72, 3],
        [this.cols * 0.78, this.rows * 0.25, 3],
        [this.cols * 0.22, this.rows * 0.3, 2],
      ];
      for (const [x, y, r] of rockSpots) this._blob(Math.floor(x), Math.floor(y), r, 2);

      // 清理基地区域为陆地，保证可建造
      this._clearArea(6, 54, 12, 12);   // 玩家基地
      this._clearArea(70, 2, 16, 14);   // 敌方基地

      // 矿点: 两方基地附近各若干 + 中立
      const oreSpots = [
        [16, 62], [20, 59], [6, 48], [24, 56],       // 玩家方
        [84, 12], [72, 2], [86, 5], [70, 13],        // 敌方
        [45, 20], [45, 48], [30, 40], [60, 34],      // 中立争夺
        [55, 55], [35, 15],
      ];
      for (const [tx, ty] of oreSpots) {
        const x = M.clamp(tx, 2, this.cols - 3), y = M.clamp(ty, 2, this.rows - 3);
        if (this.grid.terrain[this.grid.idx(x, y)] !== 0) continue;
        this.oreNodes.push({ tx: x, ty: y });
      }
    }
    _clearArea(tx, ty, w, h) {
      for (let y = ty; y < ty + h; y++)
        for (let x = tx; x < tx + w; x++)
          if (this.grid.inBounds(x, y)) this.grid.terrain[this.grid.idx(x, y)] = 0;
    }
    _blob(cx, cy, r, val) {
      for (let y = cy - r; y <= cy + r; y++)
        for (let x = cx - r; x <= cx + r; x++) {
          if (!this.grid.inBounds(x, y)) continue;
          const d = Math.hypot(x - cx, y - cy) + M.rand(-1.2, 1.2);
          if (d <= r) this.grid.terrain[this.grid.idx(x, y)] = val;
        }
    }

    /* --------- 初始基地 --------- */
    setupBases() {
      // 玩家基地 左下
      this._base(0, 8, 56);
      // 敌方基地 右上
      this._base(1, 78, 6);
    }
    _base(team, tx, ty) {
      const cc = new Building("commandCenter", tx, ty, team, false);
      this.buildings.push(cc);
      // 初始工程师
      for (let i = 0; i < 3; i++) {
        const u = new Unit("builder", (tx + 1.5) * TILE + M.rand(-30, 30), (ty + (team === 0 ? -2 : 4)) * TILE + M.rand(-10, 10), team);
        this.units.push(u);
      }
      // 一个初始工厂
      const fx = team === 0 ? tx + 4 : tx - 4;
      const fy = ty;
      if (this.canPlace("factory", fx, fy, team)) {
        const f = new Building("factory", fx, fy, team, false);
        this.buildings.push(f);
      }
      if (team === 0) this._playerCC = cc; else this._enemyCC = cc;
    }

    /* --------- 经济 --------- */
    addCredits(team, n) { this.credits[team] += n; }
    spend(team, n) { if (this.credits[team] >= n) { this.credits[team] -= n; return true; } return false; }
    refund(team, n) { this.credits[team] += Math.floor(n * 0.75); }
    canAfford(team, n) { return this.credits[team] >= n; }

    /* --------- 实体管理 --------- */
    addUnit(u) { this.units.push(u); }
    onUnitDeath(u) {
      this.fx.push({ x: u.x, y: u.y, t: 22, mt: 22, type: "explosion", r: u.radius * 1.6 });
      u.selected = false;
    }
    onBuildingDeath(b) {
      this.fx.push({ x: b.x, y: b.y, t: 34, mt: 34, type: "explosion", r: b.radius * 1.3 });
      b.selected = false;
    }
    onBuildingComplete(b) {
      this.showToast && null;
    }

    /* --------- 建造放置 --------- */
    canPlace(type, tx, ty, team) {
      const d = DATA.BUILDINGS[type];
      if (!d) return false;
      for (let y = ty; y < ty + d.h; y++)
        for (let x = tx; x < tx + d.w; x++) {
          if (!this.grid.inBounds(x, y)) return false;
          const i = this.grid.idx(x, y);
          const t = this.grid.terrain[i];
          if (this.grid.solid[i]) return false;
          if (d.onWater) { if (t !== 1) return false; }
          else if (t !== 0) return false; // 需陆地
        }
      // 采矿厂须覆盖矿点
      if (d.onOre) {
        if (!this._coversOre(tx, ty, d.w, d.h)) return false;
      }
      // 海军工厂须靠近水
      return true;
    }
    _coversOre(tx, ty, w, h) {
      for (const o of this.oreNodes)
        if (o.tx >= tx && o.tx < tx + w && o.ty >= ty && o.ty < ty + h) return true;
      return false;
    }
    oreAt(tx, ty) { return this.oreNodes.some(o => o.tx === tx && o.ty === ty); }

    placeBuilding(type, tx, ty, team, builders) {
      const d = DATA.BUILDINGS[type];
      if (!this.canPlace(type, tx, ty, team)) return null;
      if (!this.spend(team, d.cost)) return null;
      const b = new Building(type, tx, ty, team, true);
      this.buildings.push(b);
      if (builders) for (const u of builders) u.issue("build", { building: b }, false);
      return b;
    }

    findSpawnSpot(building, move) {
      const cxT = building.tx + building.w / 2, cyT = building.ty + building.h;
      for (let r = 0; r < 10; r++) {
        for (let a = 0; a < 8; a++) {
          const ang = a / 8 * Math.PI * 2;
          const tx = Math.floor(cxT + Math.cos(ang) * (r + building.w));
          const ty = Math.floor(cyT + Math.sin(ang) * (r + 1));
          if (this.grid.passable(tx, ty, move))
            return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
        }
      }
      return { x: building.x, y: building.y + building.radius + 20 };
    }

    /* --------- 空间查询 --------- */
    _rebuildHash() {
      this.buckets = new Array(this.hashCols * this.hashRows);
      const add = (e) => {
        const cx = M.clamp((e.x / this.cell) | 0, 0, this.hashCols - 1);
        const cy = M.clamp((e.y / this.cell) | 0, 0, this.hashRows - 1);
        const k = cy * this.hashCols + cx;
        (this.buckets[k] || (this.buckets[k] = [])).push(e);
      };
      for (const u of this.units) if (!u.dead) add(u);
      for (const b of this.buildings) if (!b.dead) add(b);
    }
    _query(x, y, r) {
      const out = [];
      const x0 = M.clamp(((x - r) / this.cell) | 0, 0, this.hashCols - 1);
      const x1 = M.clamp(((x + r) / this.cell) | 0, 0, this.hashCols - 1);
      const y0 = M.clamp(((y - r) / this.cell) | 0, 0, this.hashRows - 1);
      const y1 = M.clamp(((y + r) / this.cell) | 0, 0, this.hashRows - 1);
      for (let cy = y0; cy <= y1; cy++)
        for (let cx = x0; cx <= x1; cx++) {
          const b = this.buckets[cy * this.hashCols + cx];
          if (b) for (const e of b) out.push(e);
        }
      return out;
    }
    unitsNear(x, y, r, team, self) {
      const res = [];
      for (const e of this._query(x, y, r)) {
        if (e === self || e.dead || !e.isUnit || e.team !== team) continue;
        if (M.dist2(x, y, e.x, e.y) <= r * r) res.push(e);
      }
      return res;
    }
    entitiesInRadius(x, y, r, excludeTeam) {
      const res = [];
      for (const e of this._query(x, y, r)) {
        if (e.dead || e.team === excludeTeam) continue;
        if (e.isBuilding && e.isSite) { /* 工地也可被击中 */ }
        if (M.dist(x, y, e.x, e.y) <= r + (e.radius || 0)) res.push(e);
      }
      return res;
    }
    acquireTarget(shooter, w) {
      const range = w.range;
      let best = null, bestD = Infinity;
      for (const e of this._query(shooter.x, shooter.y, range + 40)) {
        if (e.dead || e.team === shooter.team) continue;
        if (e.isBuilding && e.isSite && !e.isCoreSite) { /* 允许打工地 */ }
        const air = e.def.move === "air";
        if (air && !w.targetsAir) continue;
        if (!air && !w.targetsLand) continue;
        const d = M.dist(shooter.x, shooter.y, e.x, e.y) - (e.radius || 0);
        if (d <= range && d < bestD) { bestD = d; best = e; }
      }
      return best;
    }

    spawnProjectile(o) { this.projectiles.push(new Projectile(o)); }

    /* --------- 迷雾 --------- */
    updateFog() {
      if (!this.fogEnabled) return;
      this.vis.fill(0);
      const mark = (x, y, sightPx) => {
        const rt = Math.ceil(sightPx / TILE);
        const cx = (x / TILE) | 0, cy = (y / TILE) | 0;
        for (let ty = cy - rt; ty <= cy + rt; ty++)
          for (let tx = cx - rt; tx <= cx + rt; tx++) {
            if (!this.grid.inBounds(tx, ty)) continue;
            if ((tx - cx) * (tx - cx) + (ty - cy) * (ty - cy) <= rt * rt) {
              const i = this.grid.idx(tx, ty);
              this.vis[i] = 1; this.explored[i] = 1;
            }
          }
      };
      for (const u of this.units) if (u.team === 0 && !u.dead) mark(u.x, u.y, u.def.sight);
      for (const b of this.buildings) if (b.team === 0 && !b.dead) mark(b.x, b.y, b.def.sight);
    }
    isVisible(x, y) {
      if (!this.fogEnabled) return true;
      const tx = (x / TILE) | 0, ty = (y / TILE) | 0;
      if (!this.grid.inBounds(tx, ty)) return false;
      return this.vis[this.grid.idx(tx, ty)] === 1;
    }

    /* --------- 主更新 --------- */
    update() {
      if (!this.running || this.gameOver) return;
      this.tick++;
      this._rebuildHash();

      for (const u of this.units) if (!u.dead) u.update();
      for (const b of this.buildings) if (!b.dead) b.update();
      for (const p of this.projectiles) if (!p.dead) p.update();
      for (const f of this.fx) f.t--;

      if (this.tick % 6 === 0) { this.updateFog(); window.UI && window.UI.onFogUpdated(); }
      if (this.tick % 15 === 0) this._recalcIncome();
      if (this.ai) this.ai.update();

      // 清理
      this.units = this.units.filter(u => !u.dead);
      this.buildings = this.buildings.filter(b => !b.dead);
      this.projectiles = this.projectiles.filter(p => !p.dead);
      this.fx = this.fx.filter(f => f.t > 0);

      if (this.tick % 30 === 0) this._checkVictory();
    }
    _recalcIncome() {
      this.income = { 0: 0, 1: 0 };
      for (const b of this.buildings)
        if (!b.dead && !b.isSite && b.def.income) this.income[b.team] += b.def.income;
    }
    _checkVictory() {
      const alive = (team) => {
        const hasB = this.buildings.some(b => b.team === team && !b.dead);
        const hasBuilder = this.units.some(u => u.team === team && !u.dead && u.def.isBuilder);
        return hasB || hasBuilder;
      };
      const p = alive(0), e = alive(1);
      if (!e) this.endGame(true);
      else if (!p) this.endGame(false);
    }
    endGame(win) {
      if (this.gameOver) return;
      this.gameOver = true; this.running = false;
      window.UI && window.UI.showEnd(win);
    }

    counts(team) {
      let u = 0, b = 0;
      for (const x of this.units) if (x.team === team && !x.dead) u++;
      for (const x of this.buildings) if (x.team === team && !x.dead) b++;
      return { u, b };
    }
  }

  window.Game = Game;
})();
