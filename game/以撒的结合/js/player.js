'use strict';

const PX_SPEED = 2.6; // base speed at speed=1.0

class Player {
  constructor(charKey) {
    this.charKey = charKey;
    const c = CHARACTERS[charKey];
    this.stats = buildStats(charKey);
    this.damageMult = 1;
    this.sizeBonus = 0;

    this.x = 360; this.y = 270;
    this.r = 10;
    this.vx = 0; this.vy = 0;
    this.dir = 'down';
    this.walkFrame = 0;

    // health
    this.maxHearts = c.maxHearts;        // containers
    this.hearts = c.hearts;              // current red half-hearts
    this.soulHearts = c.soulHearts || 0; // half-hearts (blue)
    this.blackHearts = 0;                // half-hearts (black), stored count within soul slots
    this.soulOrder = [];                 // track order for last-in-first-out: 'soul'/'black'

    // resources
    this.coins = 0; this.bombs = 1; this.keys = 1;

    // items
    this.items = [];                 // collected passive/active keys
    this.activeItem = null;          // key
    this.activeCharge = 0;
    this.activeMaxCharge = 0;
    this.consumable = null;          // {type:'pill'|'card', sub}
    this.familiars = [];
    this.flags = {};
    this.tempBuffs = [];
    this.flightTimer = 0;

    // firing
    this.fireCooldown = 0;
    this.chargeTime = 0;             // for charged shots
    this.headDir = 'down';

    // damage state
    this.invuln = 0;
    this.dead = false;

    // seed for soul heart tracking
    for (let i = 0; i < (c.soulHearts || 0) / 2; i++) this.soulOrder.push('soul');

    // apply start item
    if (c.startItem) this.giveItem(c.startItem, null, true);
    if (c.brimstone) this.flags.brimstone = true;
    if (c.startPill) this.consumable = { type: 'pill', sub: 0 };
    if (c.stats && c.stats.flying) this.stats.flying = true;

    this.stColor = c.skin; this.stShade = c.skinShade; this.stEye = c.eye;
  }

  get flying() { return this.stats.flying || this.flightTimer > 0 || (this.flags.tempFlight > 0); }

  // ---------- stats access ----------
  getDamage() {
    let d = this.stats.damage;
    for (const b of this.tempBuffs) if (b.stat === 'damage') d += b.amt;
    return Math.max(0.5, d) * this.damageMult;
  }
  getTearDamage() { return this.getDamage(); }
  getSpeed() {
    let s = this.stats.speed;
    for (const b of this.tempBuffs) if (b.stat === 'speed') s += b.amt;
    return clamp(s, 0.3, 2.0);
  }
  getFireDelay() { return clamp(this.stats.fireDelay, 1, 40); }
  getShotSpeed() { return clamp(this.stats.shotSpeed, 0.4, 2.5); }
  getRange() { return clamp(this.stats.range, 2, 20); }
  getTearLife() { return Math.floor(this.getRange() * 8 + 20); }

  // ---------- health ----------
  get totalSoul() { return this.soulHearts; }
  addHeartContainer(n) { this.maxHearts += n; }
  addSoulHearts(halfCount) {
    this.soulHearts += halfCount;
    for (let i = 0; i < Math.ceil(halfCount / 2); i++) this.soulOrder.push('soul');
    this._capSoul();
  }
  addBlackHearts(halfCount) {
    this.soulHearts += halfCount; this.blackHearts += halfCount;
    for (let i = 0; i < Math.ceil(halfCount / 2); i++) this.soulOrder.push('black');
    this._capSoul();
  }
  _capSoul() { this.soulHearts = Math.min(this.soulHearts, 24); }
  heal(halfCount) { this.hearts = Math.min(this.maxHearts * 2, this.hearts + halfCount); }

  payHearts(cost) {
    // devil deal: cost in half-hearts (2 per heart). Prefer soul, else red container.
    if (this.soulHearts >= cost) { this._drainSoul(cost); return true; }
    if (this.hearts > cost) { this.hearts -= cost; return true; }
    // if red hearts equal cost, would kill; disallow unless soul present
    if (this.hearts + this.soulHearts > cost) {
      let rem = cost;
      const s = Math.min(this.soulHearts, rem); this._drainSoul(s); rem -= s;
      this.hearts -= rem; return true;
    }
    return false;
  }
  _drainSoul(n) {
    this.soulHearts = Math.max(0, this.soulHearts - n);
    // recompute black
    this.blackHearts = Math.min(this.blackHearts, this.soulHearts);
  }

  takeDamage(amount, srcX, srcY) {
    if (this.invuln > 0 || this.dead) return;
    if (this.flags.tempFlight > 0) return;
    // amount 0.5 -> 1 half-heart; amount 1 -> 1 full heart (2 halves)
    let dmg = Math.max(1, Math.round(amount * 2));
    // black hearts explode when depleted
    const hadBlack = this.blackHearts > 0;
    // soul/black first
    if (this.soulHearts > 0) {
      const s = Math.min(this.soulHearts, dmg);
      this._drainSoul(s); dmg -= s;
      if (hadBlack && this.blackHearts < 1 && window.__game) {
        // black heart depleted -> AoE (Necronomicon-like)
      }
    }
    if (dmg > 0) this.hearts -= dmg;

    this.invuln = 60;
    // knockback
    if (srcX != null) {
      const a = Math.atan2(this.y - srcY, this.x - srcX);
      this.vx += Math.cos(a) * 4; this.vy += Math.sin(a) * 4;
    }
    Sound.hurt();
    if (this.hearts <= 0 && this.soulHearts <= 0) this.dead = true;
  }

  // ---------- items ----------
  giveItem(key, game, silent) {
    const it = ITEMS[key];
    if (!it) return;
    if (it.type === 'active') {
      // swap active
      if (this.activeItem) {
        // drop old on ground? just replace for simplicity, keep in items list
      }
      this.activeItem = key;
      this.activeMaxCharge = it.charge || 4;
      this.activeCharge = this.activeMaxCharge;
    } else {
      this.items.push(key);
      if (it.onPickup) it.onPickup(this);
    }
    if (!silent && game) { /* handled by game pause */ }
  }

  addFamiliar(kind) { this.familiars.push({ kind, x: this.x, y: this.y, cooldown: 0, angle: RAND.range(0, TAU) }); }

  setConsumable(type, sub) { this.consumable = { type, sub }; }

  useActive(game) {
    if (!this.activeItem) return;
    const it = ITEMS[this.activeItem];
    if (this.activeCharge < this.activeMaxCharge) return;
    const used = it.use(this, game);
    if (used) { this.activeCharge = 0; Sound.charge(); }
  }

  useConsumable(game) {
    if (!this.consumable) return;
    const c = this.consumable;
    if (c.type === 'pill') this._usePill(c.sub, game);
    else this._useCard(c.sub, game);
    this.consumable = null;
  }

  _usePill(sub, game) {
    // random effect
    const effects = ['health_up', 'health_down', 'range_up', 'speed_up', 'speed_down',
      'tears_up', 'tears_down', 'lucky', 'bad_trip', 'balls', 'full_health'];
    const e = effects[(sub != null ? sub : RAND.int(0, effects.length - 1)) % effects.length];
    switch (e) {
      case 'health_up': this.addHeartContainer(1); this.heal(2); break;
      case 'full_health': this.heal(99); break;
      case 'health_down': if (this.maxHearts > 1) { this.maxHearts--; this.hearts = Math.min(this.hearts, this.maxHearts * 2); } break;
      case 'range_up': this.stats.range += 1.5; break;
      case 'speed_up': this.stats.speed += 0.15; break;
      case 'speed_down': this.stats.speed -= 0.15; break;
      case 'tears_up': this.stats.fireDelay = Math.max(1, this.stats.fireDelay - 1.5); break;
      case 'tears_down': this.stats.fireDelay += 1.5; break;
      case 'lucky': this.stats.luck += 1; this.coins = Math.min(99, this.coins + 3); break;
      case 'bad_trip': this.takeDamage(1, null); break;
      case 'balls': this.bombs = Math.min(99, this.bombs + 1); break;
    }
    Sound.powerup();
    game.toast('药丸: ' + e);
  }

  _useCard(sub, game) {
    const cards = ['fool', 'magician', 'high_priestess', 'empress', 'emperor', 'hierophant',
      'chariot', 'strength', 'hermit', 'wheel', 'star', 'moon', 'sun', 'judgement'];
    const c = cards[(sub != null ? sub : RAND.int(0, cards.length - 1)) % cards.length];
    switch (c) {
      case 'emperor': game.gotoBossRoom(); break;
      case 'fool': game.teleportRandom(); break;
      case 'hierophant': this.addSoulHearts(4); break;
      case 'strength': this.tempBuffs.push({ stat: 'damage', amt: 1, time: 30 * 60 }); this.addHeartContainer(1); this.heal(2); break;
      case 'star': game.gotoTreasure(); break;
      case 'sun': this.heal(99); for (const e of game.room.enemies) e.hurt(20); break;
      case 'moon': game.gotoSecret(); break;
      case 'wheel': for (let i = 0; i < 4; i++) game.spawnLoot(this.x + RAND.range(-30, 30), this.y + RAND.range(-30, 30)); break;
      case 'chariot': this.tempBuffs.push({ stat: 'speed', amt: 0.4, time: 8 * 60 }); this.invuln = 8 * 60; break;
      case 'empress': this.tempBuffs.push({ stat: 'damage', amt: 2, time: 30 * 60 }); this.addHeartContainer(2); this.heal(4); break;
      case 'magician': this.flags.homing = true; game.toast('魔术师: 追踪(本层)'); break;
      case 'high_priestess': for (const e of game.room.enemies) e.hurt(15); game.shake(6); break;
      case 'hermit': game.teleportShop && game.teleportShop(); break;
      case 'judgement': game.spawnPickup(this.x, this.y - 20, 'heart', 'soul'); break;
      default: game.teleportRandom();
    }
    Sound.powerup();
    game.toast('卡牌: ' + c);
  }

  // ---------- update ----------
  update(game) {
    if (this.dead) return;
    if (this.invuln > 0) this.invuln--;
    if (this.flightTimer > 0) this.flightTimer--;
    if (this.flags.tempFlight > 0) this.flags.tempFlight--;

    // temp buffs
    for (const b of this.tempBuffs) b.time--;
    this.tempBuffs = this.tempBuffs.filter(b => b.time > 0);

    // charge active
    if (this.activeCharge < this.activeMaxCharge) {
      // trickle when moving? Isaac charges on room clear; here trickle slowly + on clear
    }

    // movement
    const mv = Input.moveVec();
    const sp = this.getSpeed() * PX_SPEED;
    const accel = 0.6, fric = 0.75;
    if (mv.x !== 0) this.vx = approach(this.vx, mv.x * sp, accel * sp * 0.4 + 0.4);
    else this.vx *= fric;
    if (mv.y !== 0) this.vy = approach(this.vy, mv.y * sp, accel * sp * 0.4 + 0.4);
    else this.vy *= fric;

    // clamp velocity
    const vmag = Math.hypot(this.vx, this.vy);
    if (vmag > sp) { this.vx = this.vx / vmag * sp; this.vy = this.vy / vmag * sp; }

    this.x += this.vx; this.y += this.vy;

    if (Math.abs(this.vx) > 0.2 || Math.abs(this.vy) > 0.2) this.walkFrame += 0.35;
    // body facing
    if (Math.abs(mv.x) > Math.abs(mv.y)) this.dir = mv.x < 0 ? 'left' : 'right';
    else if (mv.y !== 0) this.dir = mv.y < 0 ? 'up' : 'down';

    // room bounds + obstacle collision
    this._collide(game);

    // firing
    this._handleFire(game);

    // familiars
    this._updateFamiliars(game);

    // consumables & active input
    if (Input.hit('q')) this.useActive(game);
    if (Input.hit('r')) this.useConsumable(game);
  }

  _collide(game) {
    const b = game.room.bounds;
    this.x = clamp(this.x, b.x + this.r, b.x + b.w - this.r);
    this.y = clamp(this.y, b.y + this.r, b.y + b.h - this.r);
    if (!this.flying) {
      for (const ob of game.room.obstacles) {
        if (ob.destroyed) continue;
        if (ob.type === 'pit') {
          // fall in pit? Isaac: non-flying can't cross; treat as solid for movement
        }
        if (circleRect(this.x, this.y, this.r, ob.x, ob.y, ob.w, ob.h)) {
          // resolve: push out along smallest axis
          const cx = ob.x + ob.w / 2, cy = ob.y + ob.h / 2;
          const dx = this.x - cx, dy = this.y - cy;
          const ox = (ob.w / 2 + this.r) - Math.abs(dx);
          const oy = (ob.h / 2 + this.r) - Math.abs(dy);
          if (ox < oy) { this.x += sign(dx) * ox; this.vx = 0; }
          else { this.y += sign(dy) * oy; this.vy = 0; }
        }
      }
    }
  }

  _handleFire(game) {
    if (this.fireCooldown > 0) this.fireCooldown--;
    const sv = Input.shootVec();
    const firing = sv.x !== 0 || sv.y !== 0;

    if (firing) {
      // head dir
      if (Math.abs(sv.x) >= Math.abs(sv.y)) this.headDir = sv.x < 0 ? 'left' : 'right';
      else this.headDir = sv.y < 0 ? 'up' : 'down';
    }

    // charged weapons (mom's knife, brimstone, cursed eye)
    if (this.flags.brimstone || this.flags.knife || this.flags.charged) {
      if (firing) { this.chargeTime++; if (this.chargeTime % 10 === 0) Sound.charge && 0; }
      else if (this.chargeTime > 0) {
        // release
        if (this.chargeTime > 15) this._fireCharged(game, this._lastShootDir(sv));
        this.chargeTime = 0;
      }
      // store last dir
      if (firing) this._lastDir = { x: sv.x, y: sv.y };
      return;
    }

    if (firing && this.fireCooldown <= 0) {
      this._fire(game, sv);
      this.fireCooldown = this.getFireDelay();
    }
  }

  _lastShootDir(sv) { return (sv.x || sv.y) ? sv : (this._lastDir || { x: 0, y: 1 }); }

  _fire(game, sv) {
    const dir = this._normDir(sv);
    const baseSpeed = 5.5 * this.getShotSpeed();
    // account for player velocity (Isaac adds a fraction)
    const inheritX = this.vx * 0.3, inheritY = this.vy * 0.3;
    const dmg = this.getTearDamage();
    const opt = this._tearOpts();

    const spawnX = this.x + dir.x * 8;
    const spawnY = this.y - 6 + dir.y * 8;

    const shots = [];
    let n = 1;
    if (this.flags.triple) n = 3;
    else if (this.flags.double) n = 2;

    for (let i = 0; i < n; i++) {
      let spread = 0;
      if (n === 3) spread = (i - 1) * 0.14;
      else if (n === 2) spread = (i - 0.5) * 0.14;
      const ang = Math.atan2(dir.y, dir.x) + spread;
      let vx = Math.cos(ang) * baseSpeed + inheritX;
      let vy = Math.sin(ang) * baseSpeed + inheritY;
      const o = Object.assign({}, opt);
      if (this.flags.arc || this.flags.ipecac) { o.arc = true; o.vz = 4.5; o.z = 6; }
      game.spawnPlayerTear(spawnX, spawnY, vx, vy, dmg, o);
    }
    if (this.flags.laser) { /* laser handled separately below */ }
    Sound.shoot();
  }

  _fireCharged(game, sv) {
    const dir = this._normDir(sv);
    const dmg = this.getTearDamage();
    if (this.flags.brimstone) {
      game.fireLaser(this.x, this.y - 6, Math.atan2(dir.y, dir.x), dmg * 2.2, true);
      Sound.tone(90, 0.4, 'sawtooth', 0.3);
    } else if (this.flags.knife) {
      // throw knife: a fast piercing big tear
      const o = this._tearOpts(); o.pierce = true; o.r = 7; o.life = this.getTearLife() * 1.5; o.color = '#d0d0d0'; o.knife = true;
      game.spawnPlayerTear(this.x + dir.x * 8, this.y - 6 + dir.y * 8, dir.x * 9, dir.y * 9, dmg * 1.6, o);
      Sound.shoot();
    } else if (this.flags.charged || this.flags.burst) {
      // cursed eye burst: 4 tears
      const o = this._tearOpts();
      for (let i = 0; i < 4; i++) {
        game.spawnPlayerTear(this.x + dir.x * 8, this.y - 6 + dir.y * 8, dir.x * (5 + i * 0.6), dir.y * (5 + i * 0.6), dmg, Object.assign({}, o));
      }
      Sound.shoot();
    }
  }

  _tearOpts() {
    const o = {
      friendly: true,
      life: this.getTearLife(),
      r: 5 * (1 + this.sizeBonus * 0.4),
      owner: this,
      homing: this.flags.homing,
      pierce: this.flags.pierce,
      poison: this.flags.poison,
      burn: this.flags.burn,
      slowing: this.flags.slowing,
      splitOnHit: this.flags.splitOnHit,
      coal: this.flags.coal,
      explosive: this.flags.ipecac,
      boomerang: this.flags.boomerang
    };
    // tear color from effects
    if (this.flags.ipecac) o.color = '#5a9a3a';
    else if (this.flags.poison) o.color = '#8ac06a';
    else if (this.flags.burn) o.color = '#e08040';
    return o;
  }

  _normDir(sv) {
    let x = sv.x, y = sv.y;
    if (x === 0 && y === 0) { const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[this.headDir]; x = d[0]; y = d[1]; }
    const m = Math.hypot(x, y) || 1;
    return { x: x / m, y: y / m };
  }

  _updateFamiliars(game) {
    let idx = 0;
    for (const f of this.familiars) {
      // orbit / follow behind
      f.angle += 0.03;
      const tx = this.x - this.vx * 6 + Math.cos(f.angle + idx * 2) * 22;
      const ty = this.y - this.vy * 6 + Math.sin(f.angle + idx * 2) * 22;
      f.x = lerp(f.x, tx, 0.15); f.y = lerp(f.y, ty, 0.15);
      if (f.cooldown > 0) f.cooldown--;
      if (f.kind === 'bobby') {
        // shoot at nearest enemy
        if (f.cooldown <= 0) {
          let best = null, bd = 1e9;
          for (const e of game.room.enemies) { if (e.dead) continue; const d = dist2(f.x, f.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
          if (best && bd < 200 * 200) {
            const a = Math.atan2(best.y - f.y, best.x - f.x);
            game.spawnPlayerTear(f.x, f.y, Math.cos(a) * 5, Math.sin(a) * 5, this.getTearDamage() * 0.5, { r: 4, friendly: true, owner: this });
            f.cooldown = 40;
          }
        }
      }
      idx++;
    }
  }

  // ---------- draw ----------
  draw(ctx) {
    // familiars behind
    for (const f of this.familiars) {
      Sprites.drawBlob(ctx, f.x, f.y, 6, '#8ac0e0', '#5a90b0', performance.now() / 300);
    }
    const blink = this.invuln > 0 && Math.floor(this.invuln / 4) % 2;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.4;
    const drawDir = (Input.shootVec().x || Input.shootVec().y) ? this.headDir : this.dir;
    Sprites.drawIsaac(ctx, this.x, this.y, drawDir, this.walkFrame,
      { skin: this.stColor, skinShade: this.stShade, eye: this.stEye, flying: this.flying, scale: 1 + this.sizeBonus * 0.35 });
    ctx.restore();

    // charge indicator
    if ((this.flags.brimstone || this.flags.knife || this.flags.charged) && this.chargeTime > 0) {
      const pct = clamp(this.chargeTime / 40, 0, 1);
      ctx.strokeStyle = 'rgba(255,220,120,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(this.x, this.y - 20, 8, -Math.PI / 2, -Math.PI / 2 + pct * TAU); ctx.stroke();
    }
  }

  // called on room clear -> charge active by 1 (2 with 9-volt)
  onRoomClear() {
    const gain = this.flags.nineVolt ? 2 : 1;
    this.activeCharge = Math.min(this.activeMaxCharge, this.activeCharge + gain);
  }
}
