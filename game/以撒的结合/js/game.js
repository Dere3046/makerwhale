'use strict';

// ---------- Game ----------
class Game {
  constructor(canvas, charKey) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width; this.H = canvas.height;
    this.charKey = charKey;

    this.state = 'play';   // play | itemPickup | paused | transition | gameover
    this.floorNum = 1;
    this.player = new Player(charKey);

    // effects
    this.tears = [];        // all tears (friendly & enemy)
    this.lasers = [];
    this.particles = [];
    this.pending = [];      // deferred loot spawns per room
    this.shakeAmt = 0;
    this.toastMsg = ''; this.toastTimer = 0;

    // item pickup display
    this.pickupItemKey = null; this.pickupTimer = 0;

    // transition
    this.transDir = null; this.transT = 0; this.transTarget = null; this.fromDir = null;
    this.floorTransT = 0;

    // stats tracking
    this.kills = 0; this.startTime = performance.now();
    this.devilChance = 0.25;
    this.itemsTaken = 0;

    this.showMap = false;

    this.newFloor(1, true);
  }

  get room() { return this._room; }
  get floorTheme() { return this.floor.theme; }

  // ---------- floor / room management ----------
  newFloor(num, first) {
    this.floorNum = num;
    this.floor = new Floor(num, this);
    this._room = this.floor.startRoom;
    this._room.visited = true; this._room.explored = true;
    this._room.generate(num, this);
    // place player center
    const b = this._room.bounds;
    this.player.x = b.x + b.w / 2; this.player.y = b.y + b.h / 2;
    this.tears = []; this.lasers = []; this.particles = [];
    this.devilAngelSpawned = false;
    this._openDoorsIfClear();
    Sound.startMusic(this.floor.theme.music);
    if (!first) this.toast(this.floor.theme.name + ' 第' + num + '层');
  }

  nextFloor() {
    this.floorTransT = 60;
    this.state = 'transition';
    this._pendingFloor = this.floorNum + 1;
  }

  regenerateFloor() {
    RAND = new RNG((Math.random() * 1e9) | 0);
    this.newFloor(this.floorNum, false);
    this.state = 'play';
    return true;
  }

  changeRoom(dir) {
    const cur = this._room;
    const [dx, dy] = DIRS[dir];
    const nb = this.floor.get(cur.gx + dx, cur.gy + dy);
    if (!nb) return;
    this.state = 'transition';
    this.transDir = dir;
    this.transTarget = nb;
    this.fromDir = DIR_OPP[dir];
    this.transT = 24;
  }

  _finishTransition() {
    const nb = this.transTarget;
    this._room = nb;
    nb.visited = true; nb.explored = true;
    nb.generate(this.floorNum, this);
    this.floor._revealNeighbors(nb);
    // flush deferred loot
    this._flushDeferred(nb);
    // place player at entry
    const ep = nb.entryPoint(this.fromDir);
    this.player.x = ep.x; this.player.y = ep.y;
    this.player.vx = 0; this.player.vy = 0;
    this.tears = []; this.lasers = [];
    this._openDoorsIfClear();
    if (nb.type === 'boss' && !nb.cleared && nb.enemies.some(e => e.isBoss)) {
      Sound.bossIntro();
      this.bossIntroT = 90;
      Sound.startMusic('boss');
    }
    this.state = 'play';
    this.transTarget = null; this.transDir = null;
  }

  _openDoorsIfClear() {
    const r = this._room;
    const clear = r.cleared || r.allEnemiesDead();
    for (const dir in r.doors) {
      const d = r.doors[dir];
      d.open = clear;
    }
  }

  // ---------- item pools ----------
  pullItem(pool) {
    const list = ITEM_POOLS[pool] || ITEM_POOLS.treasure;
    // avoid dupes of already-owned passives
    const owned = new Set(this.player.items);
    const avail = list.filter(k => !owned.has(k) || ITEMS[k].type === 'active');
    const src = avail.length ? avail : list;
    return RAND.pick(src);
  }

  // reroll current room items (D6)
  rerollItems() {
    let did = false;
    for (const pk of this._room.pickups) {
      if (pk.kind === 'item' && !pk.dead) {
        pk.sub = this.pullItem('treasure'); did = true;
      }
    }
    if (did) Sound.item();
    return did;
  }

  onItemTaken(pk) {
    this.itemsTaken++;
  }

  pauseForItem(key) {
    this.pickupItemKey = key;
    this.pickupTimer = 90;
    this.state = 'itemPickup';
    Sound.powerup();
  }

  // ---------- spawning ----------
  spawnPlayerTear(x, y, vx, vy, dmg, opt = {}) {
    const o = Object.assign({ friendly: true }, opt);
    this.tears.push(new Tear(x, y, vx, vy, dmg, o));
  }
  spawnEnemyTear(x, y, vx, vy, dmg) {
    this.tears.push(new Tear(x, y, vx, vy, dmg, { friendly: false, r: 5, color: '#c04040', life: 120 }));
  }
  fireLaser(x, y, angle, dmg, friendly) {
    this.lasers.push({ x, y, angle, dmg, friendly, life: 12, maxLife: 12, width: 10 });
  }

  spawnSplash(x, y, color) {
    for (let i = 0; i < 5; i++) {
      const a = RAND.range(0, TAU), s = RAND.range(0.5, 2);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 15, maxLife: 15, color, r: RAND.range(1, 3) });
    }
  }
  spawnGib(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const a = RAND.range(0, TAU), s = RAND.range(1, 3);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 25, maxLife: 25, color, r: RAND.range(2, 4), grav: true });
    }
  }

  spawnPickup(x, y, kind, sub) {
    const p = new Pickup(x, y, kind, sub);
    this._room.pickups.push(p);
    return p;
  }

  // random loot drop
  spawnLoot(x, y) {
    const roll = RAND.next();
    if (roll < 0.40) this.spawnPickup(x, y, 'coin', RAND.chance(0.2) ? 'nickel' : 'penny');
    else if (roll < 0.60) this.spawnPickup(x, y, 'heart', RAND.chance(0.3) ? 'half' : 'red');
    else if (roll < 0.75) this.spawnPickup(x, y, 'bomb', 'single');
    else if (roll < 0.88) this.spawnPickup(x, y, 'key', null);
    else if (roll < 0.95) this.spawnPickup(x, y, 'heart', 'soul');
    else this.spawnPickup(x, y, RAND.chance(0.5) ? 'pill' : 'card', RAND.int(0, 8));
  }

  deferLoot(room, x, y) {
    if (!room._deferred) room._deferred = [];
    room._deferred.push({ x, y });
  }
  _flushDeferred(room) {
    if (room._deferred) { for (const d of room._deferred) this.spawnLoot(d.x, d.y); room._deferred = null; }
  }

  // ---------- explosions ----------
  explode(x, y, radius, dmg, hurtPlayer) {
    this.shake(12);
    Sound.explode();
    // particles
    for (let i = 0; i < 20; i++) {
      const a = RAND.range(0, TAU), s = RAND.range(1, 5);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 25, maxLife: 25, color: i % 2 ? '#e0a040' : '#808080', r: RAND.range(2, 5) });
    }
    this.particles.push({ x, y, life: 18, maxLife: 18, flash: true, r: radius });
    // damage enemies
    for (const e of this._room.enemies) {
      if (e.dead) continue;
      if (dist(x, y, e.x, e.y) < radius + e.r) {
        const a = Math.atan2(e.y - y, e.x - x);
        e.hurt(dmg, Math.cos(a) * 6, Math.sin(a) * 6);
      }
    }
    // damage player
    if (dist(x, y, this.player.x, this.player.y) < radius + this.player.r) {
      if (hurtPlayer !== false) this.player.takeDamage(1, x, y);
    }
    // destroy obstacles
    for (const ob of this._room.obstacles) {
      if (ob.destroyed) continue;
      if (ob.type === 'rock' || ob.type === 'poop' || ob.type === 'tnt') {
        const ocx = ob.x + ob.w / 2, ocy = ob.y + ob.h / 2;
        if (dist(x, y, ocx, ocy) < radius + 16) {
          ob.destroyed = true;
          if (ob.type === 'tnt') this.explode(ocx, ocy, 50, 30, hurtPlayer);
        }
      }
    }
  }

  placeBomb() {
    const p = this.player;
    if (p.bombs <= 0) return;
    p.bombs--;
    const bx = p.x, by = p.y;
    this.particles.push({ bomb: true, x: bx, y: by, timer: 90, r: 6 });
    Sound.tone(200, 0.1, 'square', 0.1);
  }

  shake(amt) { this.shakeAmt = Math.max(this.shakeAmt, amt); }

  toast(msg) { this.toastMsg = msg; this.toastTimer = 120; }

  // ---------- events ----------
  onEnemyKilled(e) {
    this.kills++;
    this.spawnGib(e.x, e.y, e.color);
    Sound.splat();
    // guppy's tail chance chest
    // drop chance
    if (RAND.chance(0.28)) this.spawnLoot(e.x, e.y);
    this._checkRoomClear();
  }

  onBossKilled(boss) {
    this.kills++;
    this.spawnGib(boss.x, boss.y, boss.color);
    for (let i = 0; i < 3; i++) this.spawnGib(boss.x + RAND.range(-15, 15), boss.y + RAND.range(-15, 15), boss.color);
    Sound.clear();
    this.shake(16);
    // boss reward: item pedestal + trapdoor to next floor
    const b = this._room.bounds;
    const key = this.pullItem('boss');
    this.spawnPickup(b.x + b.w / 2, b.y + b.h / 2 - 10, 'item', key);
    // trapdoor
    this.spawnPickup(b.x + b.w / 2, b.y + b.h / 2 + 50, 'trapdoor', null);
    // spawn devil/angel door
    if (!this.devilAngelSpawned) {
      this.devilAngelSpawned = true;
      if (RAND.chance(this.devilChance)) {
        const r = this.floor.spawnDevilAngel();
        if (r) this._openDoorsIfClear();
      }
    }
    this._checkRoomClear();
  }

  _checkRoomClear() {
    const r = this._room;
    if (r.cleared) return;
    if (r.allEnemiesDead()) {
      r.cleared = true;
      this.player.onRoomClear();
      this._openDoorsIfClear();
      Sound.door();
      // reward for special normal rooms sometimes
    }
  }

  teleportRandom() {
    const rooms = Object.values(this.floor.grid).filter(r => r.type !== 'boss' || r.cleared);
    const r = RAND.pick(rooms);
    this._teleportTo(r);
    Sound.powerup();
  }
  gotoBossRoom() { if (this.floor.bossRoom) this._teleportTo(this.floor.bossRoom); }
  gotoTreasure() { const t = Object.values(this.floor.grid).find(r => r.type === 'treasure'); if (t) this._teleportTo(t); }
  gotoSecret() { const t = Object.values(this.floor.grid).find(r => r.type === 'secret'); if (t) this._teleportTo(t); }
  _teleportTo(r) {
    this._room = r; r.visited = true; r.explored = true;
    r.generate(this.floorNum, this);
    this.floor._revealNeighbors(r);
    this._flushDeferred(r);
    const b = r.bounds; this.player.x = b.x + b.w / 2; this.player.y = b.y + b.h / 2;
    this.tears = []; this.lasers = [];
    this._openDoorsIfClear();
    if (r.type === 'boss' && !r.cleared) { Sound.bossIntro(); this.bossIntroT = 90; }
  }

  // ---------- main update ----------
  update() {
    if (this.state === 'paused') return;

    // toast timer
    if (this.toastTimer > 0) this.toastTimer--;
    if (this.shakeAmt > 0) this.shakeAmt *= 0.85;

    if (this.state === 'transition') { this._updateTransition(); Input.postUpdate(); return; }
    if (this.state === 'itemPickup') {
      this.pickupTimer--;
      if (this.pickupTimer <= 0 || Input.hit(' ', 'e', 'Enter')) this.state = 'play';
      Input.postUpdate();
      return;
    }
    if (this.state === 'gameover') { Input.postUpdate(); return; }

    if (this.bossIntroT > 0) { this.bossIntroT--; }

    // map toggle
    this.showMap = Input.down('Tab');

    // bomb
    if (Input.hit('e', ' ')) this.placeBomb();

    // player
    this.player.update(this);
    if (this.player.dead) { this.gameOver(false); Input.postUpdate(); return; }

    // enemies
    for (const e of this._room.enemies) e.update(this);
    this._room.enemies = this._room.enemies.filter(e => !e.dead);

    // tears
    for (const t of this.tears) {
      t.update(this);
      if (t.dead) continue;
      // collisions
      if (t.friendly) this._tearHitEnemies(t);
      else this._tearHitPlayer(t);
    }
    this.tears = this.tears.filter(t => !t.dead);

    // lasers
    this._updateLasers();

    // pickups
    for (const pk of this._room.pickups) pk.update(this);
    this._room.pickups = this._room.pickups.filter(pk => !pk.dead);

    // particles / bombs
    this._updateParticles();

    // spike/pit damage on player
    this._hazards();

    // door interaction
    this._checkDoors();

    // check room clear (for arriving in already-empty rooms)
    this._checkRoomClear();

    Input.postUpdate();
  }

  _updateTransition() {
    if (this.floorTransT > 0) {
      this.floorTransT--;
      if (this.floorTransT === 30) { this.newFloor(this._pendingFloor, false); }
      if (this.floorTransT <= 0) this.state = 'play';
      return;
    }
    this.transT--;
    if (this.transT <= 0) this._finishTransition();
  }

  _tearHitEnemies(t) {
    for (const e of this._room.enemies) {
      if (e.dead || e.dying) continue;
      if (t.hitList.has(e)) continue;
      const rr = t.r + e.r;
      if (dist2(t.x, t.y, e.x, e.y) < rr * rr && (!t.arc || t.z < 8)) {
        const kx = t.vx * 0.5, ky = t.vy * 0.5;
        e.hurt(t.damage, kx, ky, { poison: t.poison, burn: t.burn, slowing: t.slowing });
        if (t.explosive) { this.explode(t.x, t.y, 45, t.damage, false); t.dead = true; return; }
        if (t.splitOnHit) t._split(this);
        this.spawnSplash(t.x, t.y, t.color);
        t.hitList.add(e);
        if (!t.pierce) { t.dead = true; return; }
      }
    }
  }

  _tearHitPlayer(t) {
    const p = this.player;
    const rr = t.r + p.r - 2;
    if (dist2(t.x, t.y, p.x, p.y) < rr * rr && (!t.arc || t.z < 8)) {
      p.takeDamage(1, t.x, t.y);
      this.spawnSplash(t.x, t.y, t.color);
      t.dead = true;
    }
  }

  _updateLasers() {
    for (const l of this.lasers) {
      l.life--;
      // damage along the line each frame
      const len = 800;
      const ex = l.x + Math.cos(l.angle) * len, ey = l.y + Math.sin(l.angle) * len;
      if (l.friendly) {
        for (const e of this._room.enemies) {
          if (e.dead) continue;
          if (this._pointNearSegment(e.x, e.y, l.x, l.y, ex, ey) < e.r + l.width / 2) {
            e.hurt(l.dmg * 0.34, Math.cos(l.angle) * 2, Math.sin(l.angle) * 2);
          }
        }
      }
    }
    this.lasers = this.lasers.filter(l => l.life > 0);
  }

  _pointNearSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return dist(px, py, x1 + t * dx, y1 + t * dy);
  }

  _updateParticles() {
    for (const pt of this.particles) {
      if (pt.bomb) {
        pt.timer--;
        if (pt.timer <= 0) { this.explode(pt.x, pt.y, 55, 40, true); pt._done = true; }
        continue;
      }
      if (pt.flash) { pt.life--; continue; }
      pt.x += pt.vx || 0; pt.y += pt.vy || 0;
      if (pt.grav) { pt.vy = (pt.vy || 0) + 0.3; pt.vx *= 0.95; }
      else { pt.vx *= 0.9; pt.vy *= 0.9; }
      pt.life--;
    }
    this.particles = this.particles.filter(pt => (pt.life > 0 || (pt.bomb && !pt._done)));
  }

  _hazards() {
    const p = this.player;
    if (p.flying || p.invuln > 0) return;
    for (const ob of this._room.obstacles) {
      if (ob.destroyed) continue;
      if (ob.type === 'spikes') {
        if (circleRect(p.x, p.y, p.r - 2, ob.x, ob.y, ob.w, ob.h)) p.takeDamage(1, ob.x + ob.w / 2, ob.y + ob.h / 2);
      }
    }
  }

  _checkDoors() {
    const p = this.player, r = this._room;
    if (!r.cleared && !r.allEnemiesDead()) return;
    for (const dir in r.doors) {
      const d = r.doors[dir];
      if (!d.open) continue;
      const dr = r.doorRect(dir);
      if (aabb(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2, dr.x, dr.y, dr.w, dr.h)) {
        // must be pushing toward door
        const mv = Input.moveVec();
        const [ddx, ddy] = DIRS[dir];
        if (mv.x === ddx && ddy === 0 || mv.y === ddy && ddx === 0 || (mv.x === ddx && mv.y === ddy)) {
          this.changeRoom(dir);
          return;
        }
      }
    }
  }

  gameOver(won) {
    this.state = 'gameover';
    Sound.stopMusic();
    const time = ((performance.now() - this.startTime) / 1000) | 0;
    const m = (time / 60 | 0), s = time % 60;
    window.__onGameOver(won, {
      floor: this.floorNum, kills: this.kills, items: this.itemsTaken,
      time: `${m}:${s.toString().padStart(2, '0')}`
    });
  }

  // ---------- render ----------
  render() {
    const ctx = this.ctx;
    ctx.save();
    // screen shake
    if (this.shakeAmt > 0.5) ctx.translate(RAND.range(-this.shakeAmt, this.shakeAmt), RAND.range(-this.shakeAmt, this.shakeAmt));

    // background
    ctx.fillStyle = '#000'; ctx.fillRect(-20, -20, this.W + 40, this.H + 40);

    if (this.state === 'transition' && this.transTarget) {
      this._renderTransition(ctx);
      ctx.restore();
      HUD.draw(ctx, this);
      return;
    }

    // room
    this._room.draw(ctx, this);

    // depth-sorted entities
    const ents = [];
    for (const pk of this._room.pickups) ents.push({ y: pk.y, o: pk });
    for (const e of this._room.enemies) ents.push({ y: e.y, o: e });
    ents.push({ y: this.player.y, o: this.player });
    ents.sort((a, b) => a.y - b.y);
    for (const ent of ents) ent.o.draw(ctx);

    // tears above
    for (const t of this.tears) t.draw(ctx);

    // lasers
    this._drawLasers(ctx);

    // particles
    this._drawParticles(ctx);

    // boss intro banner
    if (this.bossIntroT > 0 && this._room.type === 'boss') {
      const boss = this._room.enemies.find(e => e.isBoss);
      if (boss) {
        ctx.globalAlpha = clamp(this.bossIntroT / 30, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 230, 720, 80);
        ctx.fillStyle = '#e05050'; ctx.font = 'bold 34px monospace'; ctx.textAlign = 'center';
        ctx.fillText(boss.name.toUpperCase(), 360, 282);
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();

    // HUD (no shake)
    HUD.draw(ctx, this);
    if (this.showMap) HUD.drawFullMap(ctx, this);
    if (this.state === 'itemPickup') this._renderItemPickup(ctx);
    if (this.floorTransT > 0) this._renderFloorTrans(ctx);
  }

  _renderTransition(ctx) {
    // slide from current to target
    const dir = this.transDir;
    const [dx, dy] = DIRS[dir];
    const prog = 1 - this.transT / 24;
    const off = prog;
    ctx.save();
    ctx.translate(-dx * this.W * off, -dy * this.H * off);
    this._room.draw(ctx, this);
    for (const e of this._room.enemies) e.draw(ctx);
    this.player.draw(ctx);
    ctx.restore();
    ctx.save();
    ctx.translate(dx * this.W * (1 - off), dy * this.H * (1 - off));
    // draw target room shell
    const tmp = this._room;
    this._room = this.transTarget;
    this.transTarget.draw(ctx, this);
    this._room = tmp;
    ctx.restore();
  }

  _renderItemPickup(ctx) {
    const it = ITEMS[this.pickupItemKey];
    if (!it) return;
    const a = clamp(this.pickupTimer / 20, 0, 1) * clamp((90 - this.pickupTimer) / 10, 0, 1);
    ctx.globalAlpha = clamp(a, 0.3, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(160, 200, 400, 140);
    ctx.strokeStyle = '#e0c060'; ctx.lineWidth = 2; ctx.strokeRect(160, 200, 400, 140);
    ctx.fillStyle = it.color || '#c0c0c0';
    ctx.beginPath(); ctx.arc(360, 246, 20, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(353, 239, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8d9b5'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
    ctx.fillText(it.name, 360, 292);
    ctx.fillStyle = '#b0a080'; ctx.font = '13px monospace';
    const lines = (it.desc || '').split('\n');
    lines.forEach((ln, i) => ctx.fillText(ln, 360, 312 + i * 16));
    ctx.globalAlpha = 1;
  }

  _renderFloorTrans(ctx) {
    const a = this.floorTransT > 30 ? (60 - this.floorTransT) / 30 : this.floorTransT / 30;
    ctx.fillStyle = `rgba(0,0,0,${clamp(1 - a, 0, 1)})`;
    ctx.fillRect(0, 0, this.W, this.H);
    if (this.floorTransT <= 32) {
      ctx.fillStyle = '#e8d9b5'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center';
      ctx.fillText(this.floor.theme.name + '  ' + this.floorNum, 360, 270);
    }
  }

  _drawLasers(ctx) {
    for (const l of this.lasers) {
      const alpha = l.life / l.maxLife;
      const len = 800;
      const ex = l.x + Math.cos(l.angle) * len, ey = l.y + Math.sin(l.angle) * len;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ff3030'; ctx.lineWidth = l.width * (0.6 + 0.4 * alpha); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = '#ffd0d0'; ctx.lineWidth = l.width * 0.4;
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.restore();
    }
  }

  _drawParticles(ctx) {
    for (const pt of this.particles) {
      if (pt.bomb) { Sprites.drawBomb(ctx, pt.x, pt.y); 
        if (Math.floor(pt.timer / 6) % 2 && pt.timer < 40) { ctx.fillStyle = 'rgba(255,80,40,0.6)'; ctx.beginPath(); ctx.arc(pt.x, pt.y - 3, 8, 0, TAU); ctx.fill(); }
        continue; }
      if (pt.flash) {
        const a = pt.life / pt.maxLife;
        const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, pt.r);
        g.addColorStop(0, `rgba(255,240,180,${a})`); g.addColorStop(0.5, `rgba(255,140,40,${a * 0.7})`); g.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, TAU); ctx.fill();
        continue;
      }
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
