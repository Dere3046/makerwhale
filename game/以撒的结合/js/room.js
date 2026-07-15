'use strict';

// ---------- Room ----------
// Room types: 'start','normal','treasure','shop','boss','miniboss','secret','super_secret','sacrifice','curse','angel','devil','arcade'
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const DIR_OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

class Room {
  constructor(gx, gy, type) {
    this.gx = gx; this.gy = gy;
    this.type = type;
    this.doors = {};        // dir -> {locked, isBoss, target}
    this.cleared = false;
    this.visited = false;
    this.explored = false;  // seen on map
    this.enemies = [];
    this.obstacles = [];
    this.pickups = [];
    this.tears = [];        // enemy tears live here too? we keep in game
    this.generated = false;
    this.bossType = null;
    this.itemGiven = false;
    this.shopStock = null;
    this.bounds = { x: 60, y: 60, w: 600, h: 420 }; // inner playable area (canvas 720x540, HUD top)
  }

  addDoor(dir, opt = {}) { this.doors[dir] = Object.assign({ locked: false, open: false }, opt); }

  // door rectangles for collision/interaction
  doorRect(dir) {
    const b = this.bounds;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const dw = 56, dh = 40;
    switch (dir) {
      case 'up': return { x: cx - dw / 2, y: b.y - dh + 8, w: dw, h: dh };
      case 'down': return { x: cx - dw / 2, y: b.y + b.h - 8, w: dw, h: dh };
      case 'left': return { x: b.x - dh + 8, y: cy - dw / 2, w: dh, h: dw };
      case 'right': return { x: b.x + b.w - 8, y: cy - dw / 2, w: dh, h: dw };
    }
  }
  // where player appears when entering from `dir` (the door they came through)
  entryPoint(fromDir) {
    const b = this.bounds;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    switch (fromDir) {
      case 'up': return { x: cx, y: b.y + 30 };
      case 'down': return { x: cx, y: b.y + b.h - 30 };
      case 'left': return { x: b.x + 30, y: cy };
      case 'right': return { x: b.x + b.w - 30, y: cy };
    }
    return { x: cx, y: cy };
  }

  // Generate contents (obstacles + enemies) based on type & floor
  generate(floorNum, game) {
    if (this.generated) return;
    this.generated = true;
    const b = this.bounds;

    if (this.type === 'start') { this.cleared = true; return; }

    // obstacles: rocks / poop grid
    if (['normal', 'miniboss', 'arcade'].includes(this.type)) {
      this._genObstacles();
    }
    if (this.type === 'boss') {
      // few obstacles
      if (RAND.chance(0.4)) this._genObstacles(0.5);
    }

    // enemies
    if (this.type === 'normal' || this.type === 'miniboss') {
      this._genEnemies(floorNum);
    } else if (this.type === 'boss') {
      this._genBoss(floorNum, game);
    } else if (this.type === 'arcade') {
      this.cleared = true;
    } else {
      this.cleared = true;
    }

    // special room contents
    if (this.type === 'treasure' && !this.itemGiven) {
      const pool = this.isAngel ? ITEM_POOLS.angel : ITEM_POOLS.treasure;
      const key = game.pullItem(this.isAngel ? 'angel' : 'treasure');
      this.pickups.push(this._makeItem(b.x + b.w / 2, b.y + b.h / 2, key));
      this.itemGiven = true;
    }
    if (this.type === 'shop') this._genShop(game);
    if (this.type === 'devil') this._genDevil(game);
    if (this.type === 'angel') this._genAngel(game);
    if (this.type === 'secret' || this.type === 'super_secret') {
      if (RAND.chance(0.6)) { const k = game.pullItem('secret'); this.pickups.push(this._makeItem(b.x + b.w / 2, b.y + b.h / 2, k)); }
      else { for (let i = 0; i < 3; i++) game.deferLoot(this, b.x + b.w / 2 + RAND.range(-40, 40), b.y + b.h / 2 + RAND.range(-30, 30)); }
      this.cleared = true;
    }
    if (this.type === 'sacrifice') {
      this.obstacles.push({ type: 'spikes', x: b.x + b.w / 2 - 16, y: b.y + b.h / 2 - 16, w: 32, h: 32, hp: Infinity });
      this.cleared = true;
    }
  }

  _makeItem(x, y, key) { const p = new Pickup(x, y, 'item', key); return p; }

  _genObstacles(density = 1) {
    const b = this.bounds;
    const cols = 9, rows = 6;
    const cw = b.w / cols, ch = b.h / rows;
    const count = Math.floor(RAND.int(4, 9) * density);
    const used = new Set();
    for (let i = 0; i < count; i++) {
      // avoid center and door lanes
      let gx = RAND.int(1, cols - 2), gy = RAND.int(1, rows - 2);
      const key = gx + ',' + gy;
      if (used.has(key)) continue;
      used.add(key);
      const cx = b.x + gx * cw + cw / 2, cy = b.y + gy * ch + ch / 2;
      const size = 26;
      const roll = RAND.next();
      let type = 'rock';
      if (roll < 0.15) type = 'poop';
      else if (roll < 0.22) type = 'tnt';
      else if (roll < 0.30) type = 'pit';
      else if (roll < 0.36) type = 'spikes';
      const ob = { type, x: cx - size / 2, y: cy - size / 2, w: size, h: size, destroyed: false, hp: type === 'poop' ? 4 : (type === 'tnt' ? 8 : Infinity) };
      this.obstacles.push(ob);
    }
  }

  _genEnemies(floorNum) {
    const b = this.bounds;
    const pool = this._enemyPool(floorNum);
    const count = RAND.int(3, 5) + Math.floor(floorNum / 2);
    for (let i = 0; i < count; i++) {
      const t = RAND.pick(pool);
      let x, y, tries = 0;
      do {
        x = RAND.range(b.x + 40, b.x + b.w - 40);
        y = RAND.range(b.y + 40, b.y + b.h - 40);
        tries++;
      } while (this._blocked(x, y) && tries < 10);
      this.enemies.push(new Enemy(x, y, t));
    }
  }

  _enemyPool(floorNum) {
    const basic = ['fly', 'gaper', 'pooter', 'horf', 'clotty', 'spider'];
    const mid = ['gaper', 'frowning_gaper', 'clotty', 'hopper', 'boom_fly', 'host', 'charger', 'mulligan', 'trite'];
    const hard = ['frowning_gaper', 'charger', 'fatty', 'boom_fly', 'host', 'trite', 'clotty'];
    if (floorNum <= 1) return basic;
    if (floorNum <= 3) return basic.concat(mid);
    return mid.concat(hard);
  }

  _genBoss(floorNum, game) {
    const b = this.bounds;
    const bt = this.bossType || RAND.pick(BOSS_LIST);
    this.bossType = bt;
    const boss = new Boss(b.x + b.w / 2, b.y + 90, bt);
    boss.hp = Math.floor(boss.hp * (1 + (floorNum - 1) * 0.25));
    boss.maxHp = boss.hp;
    this.enemies.push(boss);
  }

  _genShop(game) {
    const b = this.bounds;
    const cx = b.x + b.w / 2, y = b.y + 120;
    // 3 shop slots
    const items = ['heart', 'bomb', 'item'];
    const positions = [cx - 110, cx, cx + 110];
    // heart
    let ph = new Pickup(positions[0], y, 'heart', 'red'); ph.price = 3; ph.spawnTimer = 0; this.pickups.push(ph);
    // random consumable
    let pk = new Pickup(positions[1], y, RAND.chance(0.5) ? 'bomb' : 'key', RAND.chance(0.5) ? 'single' : null); pk.price = 5; pk.spawnTimer = 0; this.pickups.push(pk);
    // item
    const key = game.pullItem('shop');
    let pi = this._makeItem(positions[2], y, key); pi.price = 15; pi.spawnTimer = 0; this.pickups.push(pi);
    this.cleared = true;
  }

  _genDevil(game) {
    const b = this.bounds;
    const cx = b.x + b.w / 2, y = b.y + 120;
    const k1 = game.pullItem('devil'), k2 = game.pullItem('devil');
    let a = this._makeItem(cx - 80, y, k1); a.heartCost = 2; a.spawnTimer = 0; this.pickups.push(a);
    let bb = this._makeItem(cx + 80, y, k2); bb.heartCost = 4; bb.spawnTimer = 0; this.pickups.push(bb);
    this.cleared = true;
  }

  _genAngel(game) {
    const b = this.bounds;
    const k = game.pullItem('angel');
    let a = this._makeItem(b.x + b.w / 2, b.y + 120, k); a.spawnTimer = 0; this.pickups.push(a);
    // soul heart bonus
    this.pickups.push(new Pickup(b.x + b.w / 2 - 40, b.y + 160, 'heart', 'soul'));
    this.cleared = true;
  }

  _blocked(x, y) {
    for (const ob of this.obstacles) {
      if (ob.destroyed) continue;
      if (circleRect(x, y, 14, ob.x, ob.y, ob.w, ob.h)) return true;
    }
    return false;
  }

  allEnemiesDead() { return this.enemies.every(e => e.dead); }

  // ---------- draw environment ----------
  draw(ctx, game) {
    const b = this.bounds;
    // floor
    const floorColors = game.floorTheme.floor;
    ctx.fillStyle = floorColors;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    // floor tile pattern
    ctx.strokeStyle = game.floorTheme.floorLine;
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= 9; gx++) { ctx.beginPath(); ctx.moveTo(b.x + gx * b.w / 9, b.y); ctx.lineTo(b.x + gx * b.w / 9, b.y + b.h); ctx.stroke(); }
    for (let gy = 0; gy <= 6; gy++) { ctx.beginPath(); ctx.moveTo(b.x, b.y + gy * b.h / 6); ctx.lineTo(b.x + b.w, b.y + gy * b.h / 6); ctx.stroke(); }

    // walls
    const wallT = 60;
    ctx.fillStyle = game.floorTheme.wall;
    ctx.fillRect(b.x - wallT, b.y - wallT, b.w + wallT * 2, wallT);            // top
    ctx.fillRect(b.x - wallT, b.y + b.h, b.w + wallT * 2, wallT);             // bottom
    ctx.fillRect(b.x - wallT, b.y - wallT, wallT, b.h + wallT * 2);           // left
    ctx.fillRect(b.x + b.w, b.y - wallT, wallT, b.h + wallT * 2);            // right
    // inner wall edge shadow
    ctx.strokeStyle = game.floorTheme.wallEdge; ctx.lineWidth = 4;
    ctx.strokeRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);

    // doors
    for (const dir in this.doors) this._drawDoor(ctx, dir, game);

    // obstacles
    for (const ob of this.obstacles) this._drawObstacle(ctx, ob, game);

    // room type label
    if (this.type !== 'normal' && this.type !== 'start' && this.type !== 'boss') {
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.font = '10px monospace'; ctx.textAlign = 'center';
      ctx.fillText(this._label(), b.x + b.w / 2, b.y + b.h / 2 - 60);
    }
  }

  _label() {
    return { treasure: '宝物房', shop: '商店', devil: '恶魔房', angel: '天使房', secret: '密室', super_secret: '超级密室', sacrifice: '献祭房', miniboss: '小boss', arcade: '街机房' }[this.type] || '';
  }

  _drawDoor(ctx, dir, game) {
    const d = this.doors[dir];
    const r = this.doorRect(dir);
    const b = this.bounds;
    // door frame
    ctx.fillStyle = game.floorTheme.doorFrame;
    ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
    // opening
    if (d.open && this.cleared && !d.locked) {
      // show floor through (dark opening leading out)
      ctx.fillStyle = '#000';
      const inner = this._doorOpening(dir);
      ctx.fillStyle = game.floorTheme.floor;
      ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
    } else {
      // closed door slab
      ctx.fillStyle = d.isBoss ? '#6a2a2a' : (d.locked ? '#c0a040' : game.floorTheme.door);
      const inner = this._doorOpening(dir);
      ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
      // details
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
      ctx.strokeRect(inner.x + 4, inner.y + 4, inner.w - 8, inner.h - 8);
      if (d.locked) { ctx.fillStyle = '#e8c14a'; ctx.beginPath(); ctx.arc(inner.x + inner.w / 2, inner.y + inner.h / 2, 5, 0, TAU); ctx.fill(); }
      if (d.isBoss) { ctx.fillStyle = '#e0d0d0'; ctx.font = '14px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('☠', inner.x + inner.w / 2, inner.y + inner.h / 2); }
      if (this.type === 'treasure' || d.toTreasure) { }
    }
  }

  _doorOpening(dir) {
    const b = this.bounds;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const w = 52, t = 16;
    switch (dir) {
      case 'up': return { x: cx - w / 2, y: b.y - t, w, h: t };
      case 'down': return { x: cx - w / 2, y: b.y + b.h, w, h: t };
      case 'left': return { x: b.x - t, y: cy - w / 2, w: t, h: w };
      case 'right': return { x: b.x + b.w, y: cy - w / 2, w: t, h: w };
    }
  }

  _drawObstacle(ctx, ob, game) {
    if (ob.destroyed) {
      if (ob.type === 'rock' || ob.type === 'poop') {
        // rubble
        ctx.fillStyle = 'rgba(80,60,40,0.4)';
        ctx.beginPath(); ctx.ellipse(ob.x + ob.w / 2, ob.y + ob.h / 2, ob.w / 2, ob.h / 4, 0, 0, TAU); ctx.fill();
      }
      return;
    }
    const x = ob.x, y = ob.y, w = ob.w, h = ob.h;
    switch (ob.type) {
      case 'rock':
        ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - 2, w / 2, 4, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#8a7a68'; roundRect(ctx, x, y, w, h, 5); ctx.fill();
        ctx.fillStyle = '#a89880'; roundRect(ctx, x + 2, y + 2, w - 8, h - 8, 4); ctx.fill();
        ctx.fillStyle = '#6a5a48'; ctx.fillRect(x + w * 0.3, y + h * 0.4, 3, h * 0.4);
        break;
      case 'poop':
        ctx.fillStyle = '#7a5a3a';
        ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.7, w / 2, h / 4, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.45, w / 3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.25, w / 5, 0, TAU); ctx.fill();
        if (ob.hp < 4) { ctx.strokeStyle = '#4a3020'; ctx.beginPath(); ctx.moveTo(x + w * 0.3, y + h * 0.4); ctx.lineTo(x + w * 0.6, y + h * 0.7); ctx.stroke(); }
        break;
      case 'tnt':
        ctx.fillStyle = '#b03020'; ctx.fillRect(x + 2, y + 4, w - 4, h - 6);
        ctx.fillStyle = '#e0e0d0'; ctx.fillRect(x + 2, y + h * 0.4, w - 4, 5);
        ctx.fillStyle = '#3a2a1a'; ctx.font = '8px monospace'; ctx.textAlign = 'center'; ctx.fillText('TNT', x + w / 2, y + h * 0.42 + 4);
        break;
      case 'pit':
        ctx.fillStyle = '#1a1208'; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#2a2015'; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
        ctx.strokeStyle = '#0a0805'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
        break;
      case 'spikes':
        ctx.fillStyle = '#5a4a3a'; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#c0c0c8';
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const sx = x + 4 + i * (w - 8) / 2.5, sy = y + 4 + j * (h - 8) / 2.5;
          ctx.beginPath(); ctx.moveTo(sx, sy + 6); ctx.lineTo(sx + 3, sy); ctx.lineTo(sx + 6, sy + 6); ctx.fill();
        }
        break;
    }
  }
}
