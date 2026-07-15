/* ============================================================
   entities.js — Unit / Building / Projectile
   依赖: window.game (G), Engine, DATA, findPath
   坐标均为世界像素；draw 在世界坐标系下绘制
   ============================================================ */
(function () {
  "use strict";
  const { TILE, M } = window.Engine;
  let NEXT_ID = 1;

  const TEAM_COLOR = { 0: "#4aa3ff", 1: "#e5533c", 2: "#c9a24a" };
  const TEAM_DARK = { 0: "#1e4d80", 1: "#7a2418", 2: "#6b5320" };

  function applyDamage(target, dmg) {
    if (target.dead) return;
    const armor = target.def.armor || 0;
    const real = Math.max(dmg * 0.12, dmg - armor);
    target.hp -= real;
    target.hitFlash = 6;
    if (target.hp <= 0) target.die();
  }

  /* ================= 单位 ================= */
  class Unit {
    constructor(type, x, y, team) {
      this.id = NEXT_ID++;
      this.type = type;
      this.def = DATA.UNITS[type];
      this.team = team;
      this.x = x; this.y = y;
      this.hp = this.def.hp; this.maxHp = this.def.hp;
      this.radius = this.def.radius;
      this.angle = team === 0 ? -Math.PI / 2 : Math.PI / 2;
      this.turretAngle = this.angle;
      this.move = this.def.move;
      this.speed = this.def.speed;
      this.selected = false;
      this.dead = false;
      this.hitFlash = 0;
      this.isUnit = true;

      this.state = "idle"; // idle move attackmove attack build repair hold
      this.path = null; this.pathI = 0;
      this.goal = null;       // {x,y}
      this.queue = [];        // 排队指令 [{cmd,x,y,target}]
      this.target = null;
      this.buildTask = null;  // {building}
      this.reload = 0;
      this.repathCD = 0;
      this.vx = 0; this.vy = 0;
      this.bobPhase = Math.random() * Math.PI * 2;
      this.stuck = 0;
      this.lastx = x; this.lasty = y;
    }

    get tileX() { return (this.x / TILE) | 0; }
    get tileY() { return (this.y / TILE) | 0; }

    die() {
      if (this.dead) return;
      this.dead = true;
      G.onUnitDeath(this);
    }

    /* ---- 指令 ---- */
    stop() {
      this.path = null; this.goal = null; this.target = null;
      this.queue.length = 0; this.buildTask = null;
      this.state = this.def.turret || this.def.weapon ? "idle" : "idle";
    }
    issue(cmd, opts, queued) {
      if (!queued) { this.queue.length = 0; this._startCmd(cmd, opts); }
      else this.queue.push({ cmd, opts });
    }
    _startCmd(cmd, o) {
      this.buildTask = null;
      if (cmd === "move") { this.target = null; this.state = "move"; this._setGoal(o.x, o.y); }
      else if (cmd === "attackmove") { this.target = null; this.state = "attackmove"; this._setGoal(o.x, o.y); }
      else if (cmd === "attack") { this.target = o.target; this.state = "attack"; this.path = null; }
      else if (cmd === "build") { this._startBuild(o.building); }
      else if (cmd === "repair") { this.target = o.target; this.state = "repair"; }
      else if (cmd === "hold") { this.state = "hold"; this.path = null; this.goal = null; }
    }
    _nextQueued() {
      if (this.queue.length) { const q = this.queue.shift(); this._startCmd(q.cmd, q.opts); return true; }
      return false;
    }
    _setGoal(x, y) {
      this.goal = { x, y };
      this._repath();
    }
    _repath() {
      if (!this.goal) return;
      if (this.move === "air") { this.path = [{ x: this.goal.x, y: this.goal.y }]; this.pathI = 0; return; }
      const p = findPath(G.grid, this.tileX, this.tileY,
        (this.goal.x / TILE) | 0, (this.goal.y / TILE) | 0, this.move);
      if (p && p.length) { this.path = p; this.pathI = 0; }
      else { this.path = [{ x: this.goal.x, y: this.goal.y }]; this.pathI = 0; }
    }
    _startBuild(building) {
      this.buildTask = { building };
      this.target = null;
      this.state = "build";
      this.goal = { x: building.x, y: building.y };
      this._repath();
    }

    /* ---- 更新 ---- */
    update() {
      if (this.hitFlash > 0) this.hitFlash--;
      if (this.reload > 0) this.reload--;
      if (this.repathCD > 0) this.repathCD--;

      const w = this.def.weapon;
      // 自动索敌 (idle/hold/attackmove 且有武器)
      if (w && (!this.target || this.target.dead)) {
        if (this.state === "attack") { this.target = null; if (!this._nextQueued()) this.state = "idle"; }
      }
      if (w && this.state !== "build" && this.state !== "repair") {
        if ((this.state === "idle" || this.state === "hold" || this.state === "attackmove" || this.state === "move")
          && (!this.target || this.target.dead)) {
          const t = G.acquireTarget(this, w);
          if (t) { this.target = t; if (this.state === "idle" || this.state === "hold") this._acqState = this.state; }
        }
      }

      switch (this.state) {
        case "move": this._doMove(); break;
        case "attackmove": this._doAttackMove(); break;
        case "attack": this._doAttack(); break;
        case "build": this._doBuild(); break;
        case "repair": this._doRepair(); break;
        case "hold": this._doHold(); break;
        default: this._doIdle();
      }

      // 卡住检测
      const moved = M.dist(this.x, this.y, this.lastx, this.lasty);
      if ((this.state === "move" || this.state === "attackmove" || this.state === "build") && moved < 0.15) {
        this.stuck++;
        if (this.stuck > 40) { this.repathCD = 0; this._repath(); this.stuck = 0; }
      } else this.stuck = 0;
      this.lastx = this.x; this.lasty = this.y;
    }

    _doIdle() {
      if (this.target && !this.target.dead && this.def.weapon) { this._engage(this.target); }
      else this._nextQueued();
      this._separate();
    }
    _doHold() {
      if (this.target && !this.target.dead && this.def.weapon) this._fireAt(this.target, false);
      this._separate();
    }
    _doMove() {
      if (this._advancePath()) { if (!this._nextQueued()) this.state = "idle"; }
      this._separate();
    }
    _doAttackMove() {
      if (this.target && !this.target.dead) { this._engage(this.target, true); return; }
      if (this._advancePath()) { if (!this._nextQueued()) this.state = "idle"; }
      this._separate();
    }
    _doAttack() {
      if (!this.target || this.target.dead) { this.target = null; if (!this._nextQueued()) this.state = "idle"; return; }
      this._engage(this.target);
    }
    // 靠近并攻击目标
    _engage(t, returnAfter) {
      const w = this.def.weapon;
      const d = M.dist(this.x, this.y, t.x, t.y);
      const range = w.range + (t.radius || 0);
      if (!this._canHit(t, w)) { // 无法攻击该目标(如对空/对地)
        this.target = null; return;
      }
      if (d <= range) {
        this.path = null; this.goal = null;
        this._fireAt(t, false);
        // 火炮最小射程后退
        if (this.def.minRange && d < this.def.minRange) {
          const a = M.angle(t.x, t.y, this.x, this.y);
          this._steer(this.x + Math.cos(a) * 40, this.y + Math.sin(a) * 40, this.speed);
        }
      } else {
        if (this.repathCD <= 0 || !this.path) {
          this.goal = { x: t.x, y: t.y }; this._repath(); this.repathCD = 20;
        }
        this._advancePath();
      }
      this._separate();
    }
    _canHit(t, w) {
      const air = t.def.move === "air";
      return air ? w.targetsAir : w.targetsLand;
    }
    _fireAt(t) {
      const w = this.def.weapon;
      const aim = M.angle(this.x, this.y, t.x, t.y);
      const rotSpeed = this.def.turret ? 0.18 : 0.09;
      if (this.def.turret) this.turretAngle = M.turnTo(this.turretAngle, aim, 0.22);
      else { this.angle = M.turnTo(this.angle, aim, rotSpeed); this.turretAngle = this.angle; }
      const aligned = Math.abs(M.normAngle((this.def.turret ? this.turretAngle : this.angle) - aim)) < 0.25;
      const d = M.dist(this.x, this.y, t.x, t.y);
      if (this.reload <= 0 && aligned && d <= w.range + (t.radius || 0)) {
        this._fireVolley(t, w);
        this.reload = w.reload;
      }
    }
    _fireVolley(t, w) {
      const shots = w.shots || 1;
      for (let i = 0; i < shots; i++) {
        const ox = Math.cos(this.turretAngle) * (this.radius + 2);
        const oy = Math.sin(this.turretAngle) * (this.radius + 2);
        G.spawnProjectile({
          x: this.x + ox, y: this.y + oy, target: t, w, team: this.team,
          spreadMul: i * 0.6 + 1,
        });
      }
      this.muzzle = 5;
      G.fx.push({ x: this.x + Math.cos(this.turretAngle) * this.radius, y: this.y + Math.sin(this.turretAngle) * this.radius, t: 5, mt: 5, type: "muzzle" });
    }

    _doBuild() {
      const b = this.buildTask && this.buildTask.building;
      if (!b || b.dead) { this.buildTask = null; if (!this._nextQueued()) this.state = "idle"; return; }
      if (b.buildProgress >= 1) { this.buildTask = null; if (!this._nextQueued()) this.state = "idle"; return; }
      const reach = this.def.buildRange + (Math.max(b.def.w, b.def.h) * TILE) / 2;
      const d = M.dist(this.x, this.y, b.x, b.y);
      if (d <= reach) {
        this.path = null; this.goal = null;
        this.angle = M.turnTo(this.angle, M.angle(this.x, this.y, b.x, b.y), 0.2);
        b.construct(1);
        this.building = true;
      } else {
        this.building = false;
        if (this.repathCD <= 0 || !this.path) { this.goal = { x: b.x, y: b.y }; this._repath(); this.repathCD = 25; }
        this._advancePath();
        this._separate();
      }
    }
    _doRepair() {
      const t = this.target;
      if (!t || t.dead || t.hp >= t.maxHp) { this.target = null; if (!this._nextQueued()) this.state = "idle"; return; }
      const reach = this.def.buildRange + (t.radius || TILE);
      const d = M.dist(this.x, this.y, t.x, t.y);
      if (d <= reach) {
        this.path = null; this.goal = null;
        t.hp = Math.min(t.maxHp, t.hp + t.maxHp / (t.def.buildTime || 400) * 0.8);
        t.repairFx = 4;
        this.building = true;
      } else {
        this.building = false;
        if (this.repathCD <= 0 || !this.path) { this.goal = { x: t.x, y: t.y }; this._repath(); this.repathCD = 25; }
        this._advancePath();
        this._separate();
      }
    }

    // 沿路径推进；返回是否到达
    _advancePath() {
      if (!this.path || this.pathI >= this.path.length) { return true; }
      const wp = this.path[this.pathI];
      const d = M.dist(this.x, this.y, wp.x, wp.y);
      const arrive = this.pathI === this.path.length - 1 ? Math.max(6, this.radius) : this.radius + 4;
      if (d <= arrive) {
        this.pathI++;
        if (this.pathI >= this.path.length) { this.path = null; return true; }
        return false;
      }
      this._steer(wp.x, wp.y, this.speed);
      return false;
    }

    _steer(tx, ty, spd) {
      const a = M.angle(this.x, this.y, tx, ty);
      // 车体转向
      if (!this.def.turret && !this.def.weapon || this.move === "air") {
        this.angle = M.turnTo(this.angle, a, this.move === "air" ? 0.14 : 0.16);
      } else {
        this.angle = M.turnTo(this.angle, a, 0.16);
        if (!this.def.turret) this.turretAngle = this.angle;
      }
      const moveAng = this.def.turret || this.move === "air" ? a : this.angle;
      this.x += Math.cos(moveAng) * spd;
      this.y += Math.sin(moveAng) * spd;
      this.x = M.clamp(this.x, 4, G.worldW - 4);
      this.y = M.clamp(this.y, 4, G.worldH - 4);
    }

    // 单位间分离，避免堆叠
    _separate() {
      if (this.move === "air") return; // 空军可重叠(不同高度)
      const near = G.unitsNear(this.x, this.y, this.radius * 3, this.team, this);
      let px = 0, py = 0, n = 0;
      for (const o of near) {
        if (o.move === "air") continue;
        const dx = this.x - o.x, dy = this.y - o.y;
        const dd = Math.hypot(dx, dy) || 0.01;
        const minD = this.radius + o.radius;
        if (dd < minD) {
          const f = (minD - dd) / minD;
          px += (dx / dd) * f; py += (dy / dd) * f; n++;
        }
      }
      if (n) {
        const push = (this.state === "idle" || this.state === "hold") ? 0.5 : 0.35;
        this.x += px * push; this.y += py * push;
      }
    }

    draw(ctx) {
      const c = TEAM_COLOR[this.team], dc = TEAM_DARK[this.team];
      ctx.save();
      // 空军阴影
      if (this.move === "air") {
        const alt = this.def.altitude || 60;
        ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = "#000";
        ctx.beginPath(); ctx.ellipse(this.x, this.y + alt * 0.55, this.radius, this.radius * 0.6, 0, 0, 7); ctx.fill();
        ctx.restore();
        ctx.translate(this.x, this.y - alt * 0.5);
      } else {
        ctx.translate(this.x, this.y);
      }
      const bob = this.move === "water" ? Math.sin(G.tick * 0.06 + this.bobPhase) * 1.2 : 0;
      ctx.translate(0, bob);
      ctx.rotate(this.angle + Math.PI / 2);
      drawUnitShape(ctx, this, c, dc);
      ctx.restore();

      // 选中圈
      if (this.selected) {
        ctx.save();
        const yy = this.move === "air" ? this.y - (this.def.altitude || 60) * 0.5 : this.y;
        ctx.strokeStyle = "#7fffcf"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(this.x, yy, this.radius + 5, 0, 7); ctx.stroke();
        ctx.restore();
      }
      // 血条
      if (this.hp < this.maxHp || this.selected) this._drawHpBar(ctx);
      if (this.building) this._drawBuildBeam(ctx);
    }
    _drawHpBar(ctx) {
      const yy = (this.move === "air" ? this.y - (this.def.altitude || 60) * 0.5 : this.y) - this.radius - 8;
      const w = Math.max(20, this.radius * 2.2), h = 3.5;
      const p = M.clamp(this.hp / this.maxHp, 0, 1);
      ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(this.x - w / 2, yy, w, h);
      ctx.fillStyle = p > 0.5 ? "#4ade80" : p > 0.25 ? "#f5b942" : "#e5533c";
      ctx.fillRect(this.x - w / 2, yy, w * p, h);
    }
    _drawBuildBeam(ctx) {
      const b = this.buildTask ? this.buildTask.building : this.target;
      if (!b) return;
      ctx.save();
      ctx.strokeStyle = "rgba(111,211,199,0.7)"; ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]); ctx.lineDashOffset = -G.tick * 0.5;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }
  }

  /* ================= 建筑 ================= */
  class Building {
    constructor(type, tx, ty, team, asSite) {
      this.id = NEXT_ID++;
      this.type = type;
      this.def = DATA.BUILDINGS[type];
      this.team = team;
      this.tx = tx; this.ty = ty;
      this.w = this.def.w; this.h = this.def.h;
      this.x = (tx + this.w / 2) * TILE;
      this.y = (ty + this.h / 2) * TILE;
      this.radius = Math.max(this.w, this.h) * TILE / 2;
      this.maxHp = this.def.hp;
      this.buildProgress = asSite ? 0 : 1;
      this.hp = asSite ? this.maxHp * 0.05 : this.maxHp;
      this.isSite = !!asSite;
      this.dead = false;
      this.isBuilding = true;
      this.selected = false;
      this.hitFlash = 0;
      this.turretAngle = team === 0 ? -Math.PI / 2 : Math.PI / 2;
      this.reload = 0;
      this.target = null;
      this.queue = [];          // 生产队列 [{type, prog, time}]
      this.rally = null;        // {x,y}
      this.incomeAcc = 0;
      this.repairFx = 0;
      G.grid.setSolid(tx, ty, this.w, this.h, 1);
    }

    die() {
      if (this.dead) return;
      this.dead = true;
      G.grid.setSolid(this.tx, this.ty, this.w, this.h, 0);
      G.onBuildingDeath(this);
    }
    construct(rate) {
      const inc = rate / (this.def.buildTime);
      this.buildProgress = Math.min(1, this.buildProgress + inc);
      this.hp = Math.min(this.maxHp, this.maxHp * (0.05 + 0.95 * this.buildProgress));
      if (this.buildProgress >= 1 && this.isSite) {
        this.isSite = false;
        G.onBuildingComplete(this);
      }
    }
    // 加入生产队列
    enqueue(unitType) {
      const d = DATA.UNITS[unitType];
      if (!d) return false;
      if (!G.spend(this.team, d.cost)) return false;
      this.queue.push({ type: unitType, prog: 0, time: d.buildTime, cost: d.cost });
      return true;
    }
    cancelLast() {
      if (this.queue.length) {
        const q = this.queue.pop();
        G.refund(this.team, q.cost);
      }
    }

    update() {
      if (this.hitFlash > 0) this.hitFlash--;
      if (this.reload > 0) this.reload--;
      if (this.repairFx > 0) this.repairFx--;
      if (this.isSite) return;

      // 采矿收入
      if (this.def.income) {
        this.incomeAcc += this.def.income / 60; // 每秒income, 每帧
        if (this.incomeAcc >= 1) { const g = Math.floor(this.incomeAcc); G.addCredits(this.team, g); this.incomeAcc -= g; }
      }
      // 生产
      if (this.queue.length) {
        const item = this.queue[0];
        item.prog += 1;
        if (item.prog >= item.time) {
          this._spawnUnit(item.type);
          this.queue.shift();
        }
      }
      // 防御武器
      const w = this.def.weapon;
      if (w) {
        if (!this.target || this.target.dead || M.dist(this.x, this.y, this.target.x, this.target.y) > w.range + 20)
          this.target = G.acquireTarget(this, w);
        if (this.target && !this.target.dead) {
          const t = this.target;
          const air = t.def.move === "air";
          if ((air && w.targetsAir) || (!air && w.targetsLand)) {
            const aim = M.angle(this.x, this.y, t.x, t.y);
            this.turretAngle = M.turnTo(this.turretAngle, aim, 0.2);
            const d = M.dist(this.x, this.y, t.x, t.y);
            if (this.reload <= 0 && d <= w.range && Math.abs(M.normAngle(this.turretAngle - aim)) < 0.2) {
              for (let i = 0; i < (w.shots || 1); i++)
                G.spawnProjectile({ x: this.x, y: this.y, target: t, w, team: this.team, spreadMul: i + 1 });
              this.reload = w.reload;
              G.fx.push({ x: this.x + Math.cos(this.turretAngle) * this.radius, y: this.y + Math.sin(this.turretAngle) * this.radius, t: 5, mt: 5, type: "muzzle" });
            }
          } else this.target = null;
        }
      }
    }
    _spawnUnit(type) {
      // 在建筑下方/集结点生成
      const d = DATA.UNITS[type];
      let sx = this.x, sy = this.y + this.radius + 18;
      const spot = G.findSpawnSpot(this, d.move);
      if (spot) { sx = spot.x; sy = spot.y; }
      const u = new Unit(type, sx, sy, this.team);
      G.addUnit(u);
      if (this.rally) {
        u.issue(this.def.produces && d.isBuilder ? "move" : "attackmove",
          { x: this.rally.x, y: this.rally.y });
      }
      return u;
    }

    draw(ctx) {
      const c = TEAM_COLOR[this.team], dc = TEAM_DARK[this.team];
      const px = this.tx * TILE, py = this.ty * TILE;
      const w = this.w * TILE, h = this.h * TILE;
      ctx.save();
      if (this.isSite) ctx.globalAlpha = 0.45 + this.buildProgress * 0.4;
      drawBuildingShape(ctx, this, px, py, w, h, c, dc);
      ctx.restore();

      // 建造进度环
      if (this.isSite) {
        ctx.save();
        ctx.strokeStyle = "#6fd3c7"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.radius * 0.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.buildProgress); ctx.stroke();
        ctx.restore();
      }
      if (this.repairFx > 0) {
        ctx.save(); ctx.strokeStyle = "rgba(111,211,199,0.6)"; ctx.lineWidth = 2;
        ctx.strokeRect(px, py, w, h); ctx.restore();
      }
      if (this.selected) {
        ctx.save(); ctx.strokeStyle = "#7fffcf"; ctx.lineWidth = 2;
        ctx.strokeRect(px - 3, py - 3, w + 6, h + 6); ctx.restore();
        if (this.rally) {
          ctx.save(); ctx.strokeStyle = "rgba(127,255,207,.5)"; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.rally.x, this.rally.y); ctx.stroke();
          ctx.fillStyle = "#7fffcf"; ctx.beginPath(); ctx.arc(this.rally.x, this.rally.y, 4, 0, 7); ctx.fill();
          ctx.restore();
        }
      }
      if (this.hp < this.maxHp || this.selected) {
        const p = M.clamp(this.hp / this.maxHp, 0, 1);
        const bw = w, bh = 4;
        ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(px, py - 8, bw, bh);
        ctx.fillStyle = p > 0.5 ? "#4ade80" : p > 0.25 ? "#f5b942" : "#e5533c";
        ctx.fillRect(px, py - 8, bw * p, bh);
      }
      // 生产进度
      if (this.queue.length && !this.isSite) {
        const item = this.queue[0];
        const p = item.prog / item.time;
        ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(px, py + h + 2, w, 3);
        ctx.fillStyle = "#6fd3c7"; ctx.fillRect(px, py + h + 2, w * p, 3);
      }
    }
  }

  /* ================= 投射物 ================= */
  class Projectile {
    constructor(o) {
      this.x = o.x; this.y = o.y;
      this.team = o.team;
      this.w = o.w;
      this.target = o.target;
      this.damage = o.w.damage;
      this.splash = o.w.splash || 0;
      this.speed = o.w.speed;
      this.proj = o.w.proj;
      this.dead = false;
      // 目标点(带散布)
      const spread = (o.w.spread || 0) * (o.spreadMul || 1);
      const a = M.angle(this.x, this.y, o.target.x, o.target.y) + M.rand(-spread, spread);
      const d = M.dist(this.x, this.y, o.target.x, o.target.y);
      this.tx = o.target.x + Math.cos(a + Math.PI / 2) * M.rand(-1, 1) * spread * d * 0.4;
      this.ty = o.target.y + Math.sin(a + Math.PI / 2) * M.rand(-1, 1) * spread * d * 0.4;
      this.homing = this.w.targetsAir && (this.proj === "missile");
      this.angle = a;
      this.life = 240;
      this.z = 0; this.z0 = 0;
      this.startD = d;
      this.arc = (this.proj === "arc" || this.proj === "bomb");
      this.travel = 0;
    }
    update() {
      this.life--;
      if (this.life <= 0) { this.dead = true; return; }
      let aimx = this.tx, aimy = this.ty;
      if (this.homing && this.target && !this.target.dead) { aimx = this.target.x; aimy = this.target.y; }
      const a = M.angle(this.x, this.y, aimx, aimy);
      if (this.homing) this.angle = M.turnTo(this.angle, a, 0.18); else this.angle = a;
      const d = M.dist(this.x, this.y, aimx, aimy);
      const step = Math.min(this.speed, d);
      this.x += Math.cos(this.angle) * step;
      this.y += Math.sin(this.angle) * step;
      this.travel += step;
      // 抛物线高度
      if (this.arc) {
        const t = M.clamp(this.travel / Math.max(this.startD, 1), 0, 1);
        this.z = Math.sin(t * Math.PI) * Math.max(30, this.startD * 0.22);
      }
      // 命中判定
      if (d <= Math.max(step, 4)) this._impact();
      // 直击目标(非抛射且追踪)
      if (this.homing && this.target && !this.target.dead) {
        if (M.dist(this.x, this.y, this.target.x, this.target.y) <= this.target.radius + 3) this._impact();
      }
    }
    _impact() {
      this.dead = true;
      if (this.splash > 0) {
        G.fx.push({ x: this.tx, y: this.ty, t: 18, mt: 18, type: "explosion", r: this.splash });
        const victims = G.entitiesInRadius(this.tx, this.ty, this.splash, this.team);
        for (const v of victims) {
          const canAir = this.w.targetsAir, canLand = this.w.targetsLand;
          const air = v.def.move === "air";
          if (air && !canAir) continue;
          if (!air && !canLand) continue;
          const dd = M.dist(this.tx, this.ty, v.x, v.y);
          const falloff = 1 - dd / (this.splash + (v.radius || 0));
          if (falloff > 0) applyDamage(v, this.damage * Math.max(0.35, falloff));
        }
      } else {
        G.fx.push({ x: this.x, y: this.y, t: 8, mt: 8, type: "spark" });
        if (this.target && !this.target.dead &&
          M.dist(this.x, this.y, this.target.x, this.target.y) <= this.target.radius + 10) {
          applyDamage(this.target, this.damage);
        } else {
          // 命中最近的敌方
          const v = G.entitiesInRadius(this.x, this.y, 12, this.team)[0];
          if (v) applyDamage(v, this.damage);
        }
      }
    }
    draw(ctx) {
      const yy = this.y - this.z;
      ctx.save();
      if (this.proj === "shell" || this.proj === "arc") {
        ctx.fillStyle = "#ffe08a"; ctx.beginPath(); ctx.arc(this.x, yy, 2.6, 0, 7); ctx.fill();
      } else if (this.proj === "missile") {
        ctx.translate(this.x, yy); ctx.rotate(this.angle);
        ctx.fillStyle = "#ddd"; ctx.fillRect(-4, -1.5, 8, 3);
        ctx.fillStyle = "#ff8a3c"; ctx.fillRect(-7, -1, 3, 2);
      } else if (this.proj === "bullet") {
        ctx.strokeStyle = "#fff4b0"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(this.x, yy); ctx.lineTo(this.x - Math.cos(this.angle) * 6, yy - Math.sin(this.angle) * 6); ctx.stroke();
      } else if (this.proj === "bomb") {
        ctx.fillStyle = "#333"; ctx.beginPath(); ctx.arc(this.x, yy, 3.4, 0, 7); ctx.fill();
      } else if (this.proj === "plasma") {
        ctx.fillStyle = "#c78aff"; ctx.shadowColor = "#c78aff"; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.arc(this.x, yy, 3.6, 0, 7); ctx.fill();
      } else { ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(this.x, yy, 2.4, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }

  /* ================= 单位矢量绘制 ================= */
  function drawUnitShape(ctx, u, c, dc) {
    const flash = u.hitFlash > 0;
    const body = flash ? "#fff" : c;
    const r = u.radius;
    const s = u.def.shape;
    ctx.lineWidth = 1;
    switch (s) {
      case "builder":
        ctx.fillStyle = body; roundRect(ctx, -r * 0.7, -r * 0.8, r * 1.4, r * 1.6, 3); ctx.fill();
        ctx.fillStyle = dc; ctx.fillRect(-r * 0.4, -r * 0.3, r * 0.8, r * 0.6);
        ctx.fillStyle = "#f5b942"; ctx.fillRect(-2, -r - 2, 4, 4);
        break;
      case "tank":
        ctx.fillStyle = dc; ctx.fillRect(-r * 0.85, -r, r * 1.7, r * 2); // 履带
        ctx.fillStyle = body; roundRect(ctx, -r * 0.6, -r * 0.75, r * 1.2, r * 1.5, 2); ctx.fill();
        drawTurret(ctx, u, body, dc, r * 0.55, r * 1.15);
        break;
      case "heavy":
        ctx.fillStyle = dc; ctx.fillRect(-r * 0.95, -r, r * 1.9, r * 2);
        ctx.fillStyle = body; roundRect(ctx, -r * 0.75, -r * 0.8, r * 1.5, r * 1.6, 3); ctx.fill();
        drawTurret(ctx, u, body, dc, r * 0.7, r * 1.3, true);
        break;
      case "arty":
        ctx.fillStyle = dc; ctx.fillRect(-r * 0.7, -r, r * 1.4, r * 2);
        ctx.fillStyle = body; roundRect(ctx, -r * 0.6, -r * 0.5, r * 1.2, r, 2); ctx.fill();
        drawTurret(ctx, u, body, dc, r * 0.4, r * 1.7);
        break;
      case "aa":
        ctx.fillStyle = dc; ctx.fillRect(-r * 0.8, -r, r * 1.6, r * 2);
        ctx.fillStyle = body; roundRect(ctx, -r * 0.6, -r * 0.6, r * 1.2, r * 1.2, 2); ctx.fill();
        ctx.save(); ctx.rotate(u.turretAngle - u.angle - Math.PI / 2);
        ctx.fillStyle = "#bbb"; ctx.fillRect(-2, -r * 1.2, 1.6, r * 1.2); ctx.fillRect(1, -r * 1.2, 1.6, r * 1.2);
        ctx.restore();
        break;
      case "heli":
        ctx.fillStyle = body; roundRect(ctx, -r * 0.4, -r, r * 0.8, r * 1.8, 4); ctx.fill();
        ctx.fillStyle = dc; ctx.fillRect(-r * 0.2, r * 0.6, r * 0.4, r * 0.8);
        // 旋翼
        ctx.save(); ctx.rotate(G.tick * 0.9); ctx.strokeStyle = "rgba(220,220,220,.6)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-r * 1.4, 0); ctx.lineTo(r * 1.4, 0); ctx.moveTo(0, -r * 1.4); ctx.lineTo(0, r * 1.4); ctx.stroke();
        ctx.restore();
        break;
      case "bomber":
        ctx.fillStyle = body; ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r * 0.5, r * 0.7); ctx.lineTo(0, r * 0.4); ctx.lineTo(-r * 0.5, r * 0.7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = dc; ctx.fillRect(-r * 1.1, -r * 0.1, r * 2.2, r * 0.35); // 机翼
        break;
      case "gunboat":
        ctx.fillStyle = body; ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r * 0.6, -r * 0.2); ctx.lineTo(r * 0.6, r); ctx.lineTo(-r * 0.6, r); ctx.lineTo(-r * 0.6, -r * 0.2); ctx.closePath(); ctx.fill();
        drawTurret(ctx, u, body, dc, r * 0.4, r * 1.1);
        break;
      case "battleship":
        ctx.fillStyle = body; ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r * 0.55, -r * 0.3); ctx.lineTo(r * 0.55, r); ctx.lineTo(-r * 0.55, r); ctx.lineTo(-r * 0.55, -r * 0.3); ctx.closePath(); ctx.fill();
        ctx.fillStyle = dc; ctx.fillRect(-r * 0.35, -r * 0.4, r * 0.7, r * 0.9);
        drawTurret(ctx, u, body, dc, r * 0.4, r * 1.2);
        break;
      case "titan":
        ctx.fillStyle = dc; roundRect(ctx, -r * 0.9, -r * 0.9, r * 1.8, r * 1.8, 4); ctx.fill();
        ctx.fillStyle = body; roundRect(ctx, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4, 3); ctx.fill();
        ctx.fillStyle = "#c78aff"; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.25, 0, 7); ctx.fill();
        drawTurret(ctx, u, "#8a6ab0", dc, r * 0.6, r * 1.5, true);
        break;
      default:
        ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    }
  }
  function drawTurret(ctx, u, body, dc, base, barrel, dual) {
    ctx.save();
    ctx.rotate(u.turretAngle - u.angle - Math.PI / 2);
    ctx.fillStyle = "#9aa"; 
    if (dual) { ctx.fillRect(-3, -barrel, 2, barrel); ctx.fillRect(1, -barrel, 2, barrel); }
    else ctx.fillRect(-1.5, -barrel, 3, barrel);
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, base, 0, 7); ctx.fill();
    ctx.fillStyle = dc; ctx.beginPath(); ctx.arc(0, 0, base * 0.5, 0, 7); ctx.fill();
    ctx.restore();
  }

  /* ================= 建筑矢量绘制 ================= */
  function drawBuildingShape(ctx, b, px, py, w, h, c, dc) {
    const flash = b.hitFlash > 0;
    const body = flash ? "#fff" : c;
    ctx.fillStyle = dc; ctx.fillRect(px, py, w, h);
    ctx.fillStyle = body; ctx.fillRect(px + 3, py + 3, w - 6, h - 6);
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
    const cx = b.x, cy = b.y;
    ctx.fillStyle = dc;
    switch (b.type) {
      case "commandCenter":
        ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, w * 0.25, 0, 7); ctx.fill();
        ctx.fillStyle = TEAM_COLOR[b.team]; ctx.beginPath(); ctx.arc(cx, cy, w * 0.15, 0, 7); ctx.fill();
        ctx.fillStyle = dc;
        ctx.fillRect(px + 4, py + 4, 6, 6); ctx.fillRect(px + w - 10, py + 4, 6, 6);
        ctx.fillRect(px + 4, py + h - 10, 6, 6); ctx.fillRect(px + w - 10, py + h - 10, 6, 6);
        break;
      case "factory": case "airfactory": case "seafactory": case "lab":
        ctx.fillStyle = dc;
        for (let i = 0; i < 3; i++) ctx.fillRect(px + 5 + i * (w - 10) / 3, py + 5, (w - 10) / 3 - 3, h - 10);
        ctx.fillStyle = body; ctx.font = `${Math.min(w, h) * 0.4}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(b.def.icon, cx, cy);
        break;
      case "extractor":
        ctx.fillStyle = "#c9a24a"; ctx.beginPath(); ctx.arc(cx, cy, w * 0.22, 0, 7); ctx.fill();
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(G.tick * 0.05);
        ctx.strokeStyle = dc; ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -w * 0.3); ctx.stroke(); }
        ctx.restore();
        break;
      case "turret": case "aaturret":
        drawBuildingTurret(ctx, b, body, dc);
        break;
      case "wall":
        ctx.fillStyle = dc; ctx.fillRect(px + 1, py + 1, w - 2, h - 2);
        ctx.fillStyle = body; ctx.fillRect(px + 3, py + 3, w - 6, h - 6);
        ctx.strokeStyle = dc; ctx.beginPath();
        ctx.moveTo(px + w / 2, py); ctx.lineTo(px + w / 2, py + h);
        ctx.moveTo(px, py + h / 2); ctx.lineTo(px + w, py + h / 2); ctx.stroke();
        break;
      default:
        ctx.fillStyle = body; ctx.font = `${Math.min(w, h) * 0.5}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(b.def.icon, cx, cy);
    }
  }
  function drawBuildingTurret(ctx, b, body, dc) {
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.fillStyle = dc; ctx.beginPath(); ctx.arc(0, 0, b.radius * 0.55, 0, 7); ctx.fill();
    ctx.rotate(b.turretAngle + Math.PI / 2);
    ctx.fillStyle = "#9aa";
    if (b.type === "aaturret") { ctx.fillRect(-4, -b.radius * 0.9, 2.5, b.radius * 0.9); ctx.fillRect(1.5, -b.radius * 0.9, 2.5, b.radius * 0.9); }
    else ctx.fillRect(-2, -b.radius, 4, b.radius);
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, b.radius * 0.38, 0, 7); ctx.fill();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  window.Unit = Unit;
  window.Building = Building;
  window.Projectile = Projectile;
  window.applyDamage = applyDamage;
  window.TEAM_COLOR = TEAM_COLOR;
})();
