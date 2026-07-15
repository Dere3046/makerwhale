/* ============================================================
   ai.js — 敌方 AI (team 1)
   ============================================================ */
(function () {
  "use strict";
  const { TILE, M } = window.Engine;

  const DIFF = {
    easy: { waveSize: 5, waveGrow: 1, thinkCD: 45, incomeBonus: 0, maxFactories: 2, useAir: false, useLab: false, unitBudget: 0.7 },
    normal: { waveSize: 7, waveGrow: 2, thinkCD: 35, incomeBonus: 0, maxFactories: 3, useAir: true, useLab: false, unitBudget: 0.85 },
    hard: { waveSize: 9, waveGrow: 3, thinkCD: 25, incomeBonus: 6, maxFactories: 4, useAir: true, useLab: true, unitBudget: 1.0 },
  };

  class AI {
    constructor(team, difficulty) {
      this.team = team;
      this.cfg = DIFF[difficulty] || DIFF.normal;
      this.wave = this.cfg.waveSize;
      this.army = [];
      this.attacking = false;
      this.incomeAcc = 0;
    }

    _my(list, filter) { return list.filter(e => e.team === this.team && !e.dead && (!filter || filter(e))); }

    update() {
      const G = window.game;
      // 难度补贴
      if (this.cfg.incomeBonus) {
        this.incomeAcc += this.cfg.incomeBonus / 60;
        if (this.incomeAcc >= 1) { G.addCredits(this.team, Math.floor(this.incomeAcc)); this.incomeAcc %= 1; }
      }
      if (G.tick % this.cfg.thinkCD !== 0) { this._microArmy(); return; }

      this._manageBuilders();
      this._manageProduction();
      this._manageArmy();
    }

    _cc() { return this._my(window.game.buildings, b => b.type === "commandCenter")[0] || this._my(window.game.buildings)[0]; }

    _manageBuilders() {
      const G = window.game;
      const builders = this._my(G.units, u => u.def.isBuilder);
      if (!builders.length) {
        // 没工程师则用指挥中心补
        const cc = this._my(G.buildings, b => b.type === "commandCenter")[0];
        if (cc && cc.queue.length === 0 && G.canAfford(this.team, 60)) cc.enqueue("builder");
        return;
      }
      const idle = builders.filter(u => u.state === "idle" && !u.buildTask);
      const cc = this._cc();
      if (!cc) return;

      const buildings = this._my(G.buildings);
      const nExtr = buildings.filter(b => b.type === "extractor").length;
      const nFact = buildings.filter(b => b.type === "factory").length;
      const nAir = buildings.filter(b => b.type === "airfactory").length;
      const nTurret = buildings.filter(b => b.type === "turret" || b.type === "aaturret").length;
      const nLab = buildings.filter(b => b.type === "lab").length;

      // 保证至少有工程师在造建筑；每次仅派一个空闲工程师
      const b0 = idle[0];
      if (!b0) return;

      // 决策优先级
      let target = null;
      const ore = this._nearestFreeOre(cc.x, cc.y);
      if (ore && G.canAfford(this.team, DATA.BUILDINGS.extractor.cost)) {
        target = { type: "extractor", tx: ore.tx, ty: ore.ty };
      } else if (nFact < 1 && G.canAfford(this.team, DATA.BUILDINGS.factory.cost)) {
        target = this._spot("factory", cc);
      } else if (nExtr >= 2 && nTurret < 2 && G.canAfford(this.team, DATA.BUILDINGS.turret.cost)) {
        target = this._spot(M.chance(0.5) ? "turret" : "aaturret", cc);
      } else if (nFact < this.cfg.maxFactories && G.canAfford(this.team, DATA.BUILDINGS.factory.cost) && nExtr >= 2) {
        target = this._spot("factory", cc);
      } else if (this.cfg.useAir && nAir < 1 && nExtr >= 3 && G.canAfford(this.team, DATA.BUILDINGS.airfactory.cost)) {
        target = this._spot("airfactory", cc);
      } else if (this.cfg.useLab && nLab < 1 && nExtr >= 4 && G.canAfford(this.team, DATA.BUILDINGS.lab.cost)) {
        target = this._spot("lab", cc);
      } else if (nTurret < 4 && nExtr >= 3 && G.canAfford(this.team, DATA.BUILDINGS.turret.cost)) {
        target = this._spot(M.chance(0.5) ? "turret" : "aaturret", cc);
      }

      if (target) {
        const near = builders.filter(u => M.dist(u.x, u.y, (target.tx + 1) * TILE, (target.ty + 1) * TILE) < 400 && (u.state === "idle" || u.buildTask));
        const crew = near.length ? near.slice(0, 2) : [b0];
        G.placeBuilding(target.type, target.tx, target.ty, this.team, crew);
      }
    }

    _manageProduction() {
      const G = window.game;
      const factories = this._my(G.buildings, b => b.def.produces && b.type !== "commandCenter" && !b.isSite);
      for (const f of factories) {
        if (f.queue.length >= 2) continue;
        const opts = f.def.produces;
        // 权重选择
        let pick;
        if (f.type === "factory") {
          const r = Math.random();
          pick = r < 0.45 ? "tank" : r < 0.65 ? "heavyTank" : r < 0.82 ? "antiair" : "artillery";
        } else if (f.type === "airfactory") {
          pick = M.chance(0.6) ? "heli" : "bomber";
        } else if (f.type === "lab") {
          pick = "titan";
        } else pick = opts[0];
        const d = DATA.UNITS[pick];
        // 预留部分资金给经济
        if (G.credits[this.team] > d.cost + 40) f.enqueue(pick);
      }
    }

    _manageArmy() {
      const G = window.game;
      const combat = this._my(G.units, u => !u.def.isBuilder && u.def.weapon);
      const playerCC = G._playerCC && !G._playerCC.dead ? G._playerCC :
        G.buildings.filter(b => b.team === 0 && !b.dead)[0];
      if (!playerCC) return;

      // 集结点在基地前方
      const cc = this._cc();
      const rally = cc ? { x: cc.x - 4 * TILE, y: cc.y + 4 * TILE } : { x: playerCC.x, y: playerCC.y };

      if (!this.attacking) {
        // 未开战：闲置部队回集结点
        for (const u of combat) {
          if (u.state === "idle" && M.dist(u.x, u.y, rally.x, rally.y) > 160)
            u.issue("move", { x: rally.x + M.rand(-60, 60), y: rally.y + M.rand(-60, 60) });
        }
        if (combat.length >= this.wave) {
          this.attacking = true;
          this._launch(combat, playerCC);
        }
      } else {
        // 进攻中：给闲置单位补令
        const idle = combat.filter(u => u.state === "idle");
        if (idle.length) {
          const tgt = this._pickTarget(playerCC);
          for (const u of idle) u.issue("attackmove", { x: tgt.x + M.rand(-40, 40), y: tgt.y + M.rand(-40, 40) });
        }
        // 部队过少则撤退重整
        if (combat.length <= 2) { this.attacking = false; this.wave += this.cfg.waveGrow; }
      }
    }
    _launch(combat, playerCC) {
      const tgt = this._pickTarget(playerCC);
      for (const u of combat)
        u.issue("attackmove", { x: tgt.x + M.rand(-60, 60), y: tgt.y + M.rand(-60, 60) });
    }
    _pickTarget(playerCC) {
      const G = window.game;
      // 优先最近的玩家建筑
      const pb = G.buildings.filter(b => b.team === 0 && !b.dead);
      if (!pb.length) {
        const pu = G.units.filter(u => u.team === 0 && !u.dead);
        return pu.length ? pu[0] : playerCC;
      }
      const cc = this._cc();
      let best = playerCC, bd = Infinity;
      for (const b of pb) {
        const d = cc ? M.dist(cc.x, cc.y, b.x, b.y) : 0;
        const w = b.type === "extractor" ? 0.7 : b.type === "commandCenter" ? 1.3 : 1;
        const score = d / w;
        if (score < bd) { bd = score; best = b; }
      }
      return best;
    }

    _microArmy() {
      // 轻量：受击建筑周边召回部队(简化略)
    }

    _nearestFreeOre(x, y) {
      const G = window.game;
      let best = null, bd = Infinity;
      for (const o of G.oreNodes) {
        // 已被采矿厂占据?
        const taken = G.buildings.some(b => !b.dead && b.type === "extractor" &&
          o.tx >= b.tx && o.tx < b.tx + b.w && o.ty >= b.ty && o.ty < b.ty + b.h);
        if (taken) continue;
        // 太靠近玩家基地的矿先不抢(优先近己方)
        const d = M.dist((o.tx + 1) * TILE, (o.ty + 1) * TILE, x, y);
        if (d > 1400) continue;
        if (G.canPlace("extractor", o.tx, o.ty, this.team) && d < bd) { bd = d; best = o; }
      }
      return best;
    }

    _spot(type, cc) {
      const G = window.game;
      const d = DATA.BUILDINGS[type];
      const bx = cc.tx, by = cc.ty;
      for (let r = 2; r < 22; r++) {
        for (let a = 0; a < 12; a++) {
          const ang = a / 12 * Math.PI * 2;
          const tx = Math.round(bx + Math.cos(ang) * r);
          const ty = Math.round(by + Math.sin(ang) * r);
          if (G.canPlace(type, tx, ty, this.team)) return { type, tx, ty };
        }
      }
      return null;
    }
  }

  window.AI = AI;
})();
