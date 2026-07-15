// ============================================================
// entities.js — 玩家 / 囚犯 / 狱警 实体与 AI
// ============================================================
'use strict';

// 通用可通行判定（NPC 用：不能穿门以外的实体）
function npcPassable(x, y) {
  const t = World.get(x, y);
  const d = World.def(x, y);
  if (!d.solid) return true;
  if (d.door) return true;   // NPC 可以开任何门
  return false;
}

class Entity {
  constructor(x, y) {
    this.x = x + 0.5; this.y = y + 0.5;  // 单位：格
    this.dir = 'front';                   // front/back/side
    this.flip = false;
    this.animT = 0; this.frame = 0;
    this.hp = 100; this.maxHp = 100;
    this.speed = 3.2;
    this.ko = 0;                          // 倒地剩余秒
    this.moving = false;
    this.stepT = 0;
  }
  get tx() { return Math.floor(this.x); }
  get ty() { return Math.floor(this.y); }

  moveBy(dx, dy, dt) {
    this.moving = (dx !== 0 || dy !== 0);
    if (!this.moving) return;
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;
    const sp = this.speed * dt;
    this.tryMove(dx * sp, 0);
    this.tryMove(0, dy * sp);
    if (Math.abs(dx) > Math.abs(dy)) { this.dir = 'side'; this.flip = dx < 0; }
    else this.dir = dy < 0 ? 'back' : 'front';
    this.animT += dt * 8;
    this.frame = Math.floor(this.animT) % 2;
  }
  tryMove(dx, dy) {
    const r = 0.32;
    const nx = this.x + dx, ny = this.y + dy;
    const checks = [
      [nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r],
    ];
    for (const [cx, cy] of checks) {
      if (this.blockedAt(Math.floor(cx), Math.floor(cy))) return;
    }
    this.x = nx; this.y = ny;
  }
  blockedAt(x, y) { return World.isSolid(x, y); }
  dist(o) { return Math.hypot(this.x - o.x, this.y - o.y); }
}

// ---------------- NPC 基类：路径行走 ----------------
class NPC extends Entity {
  constructor(x, y, name) {
    super(x, y);
    this.name = name;
    this.path = null;
    this.pathI = 0;
    this.target = null;
    this.idleT = Math.random() * 2;
    this.repathT = 0;
    this.openT = 0; // 正在开门暂停
  }
  setTarget(x, y) {
    this.target = { x: Math.floor(x), y: Math.floor(y) };
    this.path = World.findPath(this.tx, this.ty, this.target.x, this.target.y, npcPassable);
    this.pathI = 0;
  }
  atTarget() {
    return !this.target || (Math.abs(this.x - (this.target.x + 0.5)) < 0.35 && Math.abs(this.y - (this.target.y + 0.5)) < 0.35);
  }
  followPath(dt, speedMul = 1) {
    this.moving = false;
    if (this.openT > 0) { this.openT -= dt; return; }
    if (!this.path || this.pathI >= this.path.length) return;
    const node = this.path[this.pathI];
    const gx = node.x + 0.5, gy = node.y + 0.5;
    const dx = gx - this.x, dy = gy - this.y;
    if (Math.hypot(dx, dy) < 0.12) { this.pathI++; return; }
    // 门处理：NPC 穿过关闭的门 → 播放开门动作
    const d = World.def(node.x, node.y);
    if (d.solid && d.door) {
      Game.npcOpenDoor(node.x, node.y, this);
      this.openT = 0.45;
      return;
    }
    const sp = this.speed * speedMul * dt;
    const len = Math.hypot(dx, dy);
    this.x += dx / len * sp; this.y += dy / len * sp;
    this.moving = true;
    if (Math.abs(dx) > Math.abs(dy)) { this.dir = 'side'; this.flip = dx < 0; }
    else this.dir = dy < 0 ? 'back' : 'front';
    this.animT += dt * 8; this.frame = Math.floor(this.animT) % 2;
  }
  blockedAt(x, y) {
    const d = World.def(x, y);
    if (!d.solid) return false;
    if (d.door) return false;
    return true;
  }
}

// ---------------- 囚犯 ----------------
class Inmate extends NPC {
  constructor(x, y, name, skin, cellIdx) {
    super(x, y, name);
    this.skin = skin;
    this.cellIdx = cellIdx;
    this.shop = [];        // {itemId, price, stock}
    this.favor = null;     // {itemId, reward, done}
    this.speed = 2.6;
    this.chatLines = [
      '这里的伙食比隔壁监区好点……就一点。',
      '别盯着警卫看，他们记仇。',
      '听说 3 号牢房上个月有人越狱失败，关了一周禁闭。',
      '需要什么货可以问我，价格公道。',
      '把违禁品藏进书桌暗格，搜房时保你平安。',
      '院子的围栏……剪钳够硬的话，你懂的。',
      '图书馆多读书，脑子灵光才做得出好工具。',
    ];
  }
  update(dt) {
    if (this.ko > 0) { this.ko -= dt; if (this.ko <= 0) this.hp = 60; return; }
    // 按作息去区域
    this.idleT -= dt;
    const zoneName = Systems.npcZoneFor(this);
    if (this.idleT <= 0) {
      this.idleT = 2.5 + Math.random() * 4;
      if (zoneName && !World.inZone(zoneName, this.tx, this.ty)) {
        const p = World.randomInZone(zoneName);
        this.setTarget(p.x, p.y);
      } else if (zoneName && Math.random() < 0.55) {
        const p = World.randomInZone(zoneName);
        this.setTarget(p.x, p.y);
      }
    }
    this.followPath(dt);
  }
}

// ---------------- 狱警 ----------------
class Guard extends NPC {
  constructor(x, y, name, route, keyType) {
    super(x, y, name);
    this.skin = 'guard';
    this.route = route;        // 巡逻点列表
    this.routeI = Math.floor(Math.random() * route.length);
    this.keyType = keyType;    // 'keyRed'|'keyYellow'|'keyGreen'|null
    this.state = 'patrol';     // patrol | chase | escort
    this.speed = 2.9;
    this.alertT = 0;
    this.searchT = 0;          // 搜身冷却
    this.molded = false;       // 已被拓模
  }
  update(dt) {
    if (this.ko > 0) {
      this.ko -= dt;
      if (this.ko <= 0) { this.hp = 100; this.state = 'patrol'; Game.toast(this.name + ' 醒了过来！', 'bad'); Systems.addHeat(10); }
      return;
    }
    const p = Game.player;
    const seeP = this.canSee(p);

    if (Systems.alarm) this.state = 'chase';
    else if (this.state === 'chase' && !Systems.alarm) this.state = 'patrol';

    if (this.state === 'chase') {
      this.speed = 3.6;
      this.repathT -= dt;
      if (this.repathT <= 0) { this.repathT = 0.5; this.setTarget(p.tx, p.ty); }
      this.followPath(dt, 1.15);
      if (this.dist(p) < 0.85 && p.solitaryT <= 0) Systems.catchPlayer(this);
      return;
    }

    this.speed = 2.9;
    // 目击玩家犯罪 → 加热度
    if (seeP) {
      if (Game.player.crimeFlash > 0) Systems.witnessCrime(this);
      if (World.isRestricted(p.tx, p.ty) && !p.disguised) Systems.seenInRestricted(this, dt);
      if (Systems.isNight() && !World.inZone('cell' + Game.playerCell, p.tx, p.ty) && !p.disguised) {
        Systems.seenAtNight(this, dt);
      }
    }
    // 发现证据（洞/剪开的围栏/倒地的人）
    this.checkEvidence();

    // 巡逻
    this.idleT -= dt;
    if ((!this.path || this.pathI >= (this.path ? this.path.length : 0)) && this.idleT <= 0) {
      this.routeI = (this.routeI + 1) % this.route.length;
      const wp = this.route[this.routeI];
      this.setTarget(wp.x, wp.y);
      this.idleT = 1.5 + Math.random() * 3;
    }
    this.followPath(dt);
  }
  canSee(ent) {
    if (ent.hidden) return false;
    const d = this.dist(ent);
    if (d > 7) return false;
    return World.lineOfSight(this.tx, this.ty, ent.tx, ent.ty);
  }
  checkEvidence() {
    const r = 3;
    for (let y = this.ty - r; y <= this.ty + r; y++) {
      for (let x = this.tx - r; x <= this.tx + r; x++) {
        if (!World.inBounds(x, y)) continue;
        const t = World.get(x, y);
        const m = World.getMeta(x, y);
        if ((t === 'hole' || t === 'wallHole' || t === 'fenceCut') && !m.spotted) {
          if (World.lineOfSight(this.tx, this.ty, x, y)) {
            m.spotted = true;
            Systems.evidenceFound(this, x, y, t);
          }
        }
      }
    }
    // 发现倒地同事
    for (const g of Game.guards) {
      if (g !== this && g.ko > 0 && !g.spotted && this.dist(g) < 4 && this.canSee(g)) {
        g.spotted = true;
        Systems.evidenceFound(this, g.tx, g.ty, 'body');
      }
    }
  }
}

// ---------------- 玩家 ----------------
class Player extends Entity {
  constructor(x, y) {
    super(x, y);
    this.stamina = 100;
    this.money = 30;
    this.str = 10; this.spd = 10; this.int = 10;
    this.inv = new Array(36).fill(null);   // 0-8 快捷栏
    this.desk = new Array(9).fill(null);
    this.sel = 0;
    this.disguised = false;   // 穿狱警制服
    this.crimeFlash = 0;      // >0 表示刚做了坏事（狱警看到就加热度）
    this.attackCd = 0;
    this.solitaryT = 0;
    this.hidden = false;
    this.trainT = 0;
  }
  get heldItem() { return this.inv[this.sel]; }
  get moveSpeed() { return 3.1 + this.spd * 0.018; }

  update(dt, input) {
    if (this.crimeFlash > 0) this.crimeFlash -= dt;
    if (this.attackCd > 0) this.attackCd -= dt;
    let dx = 0, dy = 0;
    if (input.up) dy -= 1;
    if (input.down) dy += 1;
    if (input.left) dx -= 1;
    if (input.right) dx += 1;
    const running = input.run && this.stamina > 1 && (dx || dy);
    this.speed = this.moveSpeed * (running ? 1.55 : 1);
    if (running) this.stamina = Math.max(0, this.stamina - dt * 7);
    else this.stamina = Math.min(100, this.stamina + dt * (this.moving ? 1.5 : 4));
    this.moveBy(dx, dy, dt);
    // 脚步声
    if (this.moving) {
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = running ? 0.22 : 0.34;
        const st = World.def(this.tx, this.ty).step || 'step';
        AudioSys.sfx(st);
      }
    }
  }
  blockedAt(x, y) {
    const t = World.get(x, y);
    const d = World.def(x, y);
    if (!d.solid) return false;
    return true;
  }

  // 背包操作
  addItem(id, count = 1) {
    const def = Items.get(id);
    // 先叠加
    for (let i = 0; i < this.inv.length; i++) {
      const s = this.inv[i];
      if (s && s.id === id && s.count < def.stackMax) {
        const add = Math.min(count, def.stackMax - s.count);
        s.count += add; count -= add;
        if (count <= 0) return true;
      }
    }
    for (let i = 0; i < this.inv.length; i++) {
      if (!this.inv[i]) {
        const add = Math.min(count, def.stackMax);
        this.inv[i] = { id, count: add, uses: def.uses || null };
        count -= add;
        if (count <= 0) return true;
      }
    }
    return count <= 0;
  }
  hasItem(id, count = 1) {
    let n = 0;
    for (const s of this.inv) if (s && s.id === id) n += s.count;
    return n >= count;
  }
  removeItem(id, count = 1) {
    for (let i = 0; i < this.inv.length && count > 0; i++) {
      const s = this.inv[i];
      if (s && s.id === id) {
        const take = Math.min(count, s.count);
        s.count -= take; count -= take;
        if (s.count <= 0) this.inv[i] = null;
      }
    }
  }
  countFree() { return this.inv.filter(s => !s).length; }
}
