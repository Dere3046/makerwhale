// ============ Entities: physics base, Player, Enemy, Projectile, Drop ============
const GRAVITY = 0.42;
const MAX_FALL = 14;

class Entity {
  constructor(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.vx = 0; this.vy = 0;
    this.onGround = false;
    this.dead = false;
    this.facing = 1;
    this.inLiquid = 0; // 0 none, 1 water, 2 lava
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  // Collide with solid tiles; platforms only collide from above when moving down.
  physics(world, opts = {}) {
    const gravity = opts.gravity !== undefined ? opts.gravity : GRAVITY;
    const canDropPlatform = opts.dropPlatform || false;

    // liquid check at center
    const lq = world.getLiquid(Math.floor(this.cx / TS), Math.floor(this.cy / TS));
    this.inLiquid = lq.amt > 40 ? lq.type : 0;
    const drag = this.inLiquid ? (this.inLiquid === 2 ? 0.6 : 0.72) : 1;

    this.vy += gravity * (this.inLiquid ? 0.35 : 1);
    if (this.vy > MAX_FALL) this.vy = MAX_FALL;
    if (this.inLiquid && this.vy > 3) this.vy = 3;

    // Horizontal
    this.x += this.vx * drag;
    this._collideAxis(world, 'x');
    // Vertical
    this.y += this.vy * drag;
    this.onGround = false;
    this._collideAxis(world, 'y', canDropPlatform);
  }

  _collideAxis(world, axis, canDropPlatform) {
    const x0 = Math.floor(this.x / TS);
    const x1 = Math.floor((this.x + this.w - 0.01) / TS);
    const y0 = Math.floor(this.y / TS);
    const y1 = Math.floor((this.y + this.h - 0.01) / TS);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = world.getTile(tx, ty);
        const d = TileData[t];
        if (!d) continue;
        const isPlat = d.platform;
        const solid = d.solid;
        if (!solid && !isPlat) continue;

        const bx = tx * TS, by = ty * TS;
        if (axis === 'x') {
          if (isPlat) continue; // platforms don't block horizontal
          if (!solid) continue;
          if (this.vx > 0) { this.x = bx - this.w; this.vx = 0; }
          else if (this.vx < 0) { this.x = bx + TS; this.vx = 0; }
        } else {
          if (isPlat) {
            // only when moving down and feet were above the platform top
            if (this.vy >= 0 && !canDropPlatform) {
              const feetPrev = this.y + this.h - this.vy;
              if (feetPrev <= by + 4) {
                this.y = by - this.h; this.vy = 0; this.onGround = true;
              }
            }
            continue;
          }
          if (!solid) continue;
          if (this.vy > 0) { this.y = by - this.h; this.vy = 0; this.onGround = true; }
          else if (this.vy < 0) { this.y = by + TS; this.vy = 0; }
        }
      }
    }
  }
}

// ---------------- Player ----------------
class Player extends Entity {
  constructor(x, y) {
    super(x, y, 20, 42);
    this.maxHp = 100; this.hp = 100;
    this.maxMp = 20; this.mp = 20;
    this.defense = 0;
    this.speed = 3.0;
    this.jumpPower = 8.4;
    this.jumpsLeft = 1;
    this.maxJumps = 1;
    this.useCooldown = 0;
    this.swingTime = 0;
    this.swingDir = 1;
    this.invuln = 0;
    this.regenTimer = 0;
    this.mpRegenTimer = 0;
    this.hasSpeedBoots = false;
    this.hasSlowFall = false;
    this.runAnim = 0;
    this.dropPlatformTimer = 0;
  }

  update(world, input, game) {
    const wasGround = this.onGround;
    // Horizontal input
    let move = 0;
    if (input.left) move -= 1;
    if (input.right) move += 1;
    let targetSpeed = this.speed * (this.hasSpeedBoots ? 1.7 : 1);
    if (move !== 0) {
      this.facing = move;
      this.vx = Utils.lerp(this.vx, move * targetSpeed, this.onGround ? 0.35 : 0.12);
      this.runAnim += Math.abs(this.vx) * 0.08;
    } else {
      this.vx = Utils.lerp(this.vx, 0, this.onGround ? 0.4 : 0.06);
      this.runAnim = 0;
    }

    // Drop through platforms
    let dropPlat = false;
    if (input.down && this.dropPlatformTimer <= 0) {
      dropPlat = true;
    }

    // Jump
    if (input.jumpPressed) {
      if (this.onGround) {
        this.vy = -this.jumpPower;
        this.jumpsLeft = this.maxJumps - 1;
      } else if (this.jumpsLeft > 0) {
        this.vy = -this.jumpPower * 0.92;
        this.jumpsLeft--;
        game.spawnParticles(this.cx, this.y + this.h, 6, '#ffffff');
      }
      input.jumpPressed = false;
    }
    // Swim up in liquid
    if (input.jump && this.inLiquid) {
      this.vy -= 0.5;
      if (this.vy < -3) this.vy = -3;
    }

    // Slow fall accessory
    const grav = (this.hasSlowFall && this.vy > 0 && input.jump) ? GRAVITY * 0.3 : GRAVITY;

    this.physics(world, { gravity: grav, dropPlatform: dropPlat });
    if (this.dropPlatformTimer > 0) this.dropPlatformTimer--;
    if (dropPlat) this.dropPlatformTimer = 8;

    if (this.onGround) this.jumpsLeft = this.maxJumps;

    // Lava damage
    if (this.inLiquid === 2 && this.invuln <= 0) {
      this.hurt(15, 0);
      this.invuln = 30;
    }

    // Timers
    if (this.useCooldown > 0) this.useCooldown--;
    if (this.swingTime > 0) this.swingTime--;
    if (this.invuln > 0) this.invuln--;

    // Health regen
    this.regenTimer++;
    const regenRate = game.hasRegenBand ? 45 : 90;
    if (this.regenTimer > regenRate && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + 1);
      this.regenTimer = 0;
    }
    // Mana regen
    this.mpRegenTimer++;
    if (this.mpRegenTimer > 20 && this.mp < this.maxMp) {
      this.mp = Math.min(this.maxMp, this.mp + 1);
      this.mpRegenTimer = 0;
    }

    // Death
    if (this.hp <= 0 && !this.dead) {
      this.dead = true;
      game.onPlayerDeath();
    }
  }

  hurt(dmg, knockbackDir) {
    if (this.invuln > 0) return;
    const real = Math.max(1, dmg - this.defense);
    this.hp -= real;
    this.invuln = 45;
    this.regenTimer = 0;
    if (knockbackDir) { this.vx += knockbackDir * 4; this.vy = -4; }
    return real;
  }
}

// ---------------- Enemy ----------------
class Enemy extends Entity {
  constructor(type, x, y) {
    const d = EnemyData[type];
    super(x, y, d.w, d.h);
    this.type = type;
    this.data = d;
    this.hp = d.hp;
    this.maxHp = d.hp;
    this.flying = d.flying;
    this.jumper = d.jumper;
    this.boss = d.boss;
    this.jumpCd = 0;
    this.hitFlash = 0;
    this.aiTimer = 0;
    this.wingPhase = Math.random() * 6;
  }

  update(world, player, game) {
    const dx = player.cx - this.cx;
    const dy = player.cy - this.cy;
    const dir = Math.sign(dx) || 1;
    this.facing = dir;
    const d = this.data;

    if (this.flying) {
      // fly toward player
      const dist = Math.hypot(dx, dy) || 1;
      this.vx = Utils.lerp(this.vx, (dx / dist) * d.speed * 2, 0.05);
      this.vy = Utils.lerp(this.vy, (dy / dist) * d.speed * 2, 0.05);
      if (this.boss) {
        // charge behavior
        this.aiTimer++;
        if (this.aiTimer % 200 < 60) {
          this.vx = (dx / dist) * d.speed * 3.4;
          this.vy = (dy / dist) * d.speed * 3.4;
        }
      }
      this.x += this.vx; this.y += this.vy;
      this.wingPhase += 0.3;
      // don't sink into ground
      if (world.isSolid(Math.floor(this.cx / TS), Math.floor((this.y + this.h) / TS))) {
        this.vy = Math.min(this.vy, 0);
      }
    } else {
      // walk toward player
      this.vx = Utils.lerp(this.vx, dir * d.speed, 0.1);
      // jump if obstacle or jumper type
      this.jumpCd--;
      const frontX = Math.floor((this.cx + dir * (this.w / 2 + 2)) / TS);
      const footY = Math.floor((this.y + this.h - 2) / TS);
      const blocked = world.isSolid(frontX, footY);
      if ((this.jumper || blocked) && this.onGround && this.jumpCd <= 0) {
        this.vy = -7.5 - (this.jumper ? 1.5 : 0);
        this.jumpCd = this.jumper ? Utils.randInt(30, 70) : 20;
      }
      this.physics(world);
    }

    // contact damage
    if (Utils.aabb(this, player)) {
      const applied = player.hurt(d.dmg, this.facing);
      if (applied) game.spawnDamageNumber(player.cx, player.y, applied, '#ff5555');
    }

    if (this.hitFlash > 0) this.hitFlash--;

    // despawn if too far & not boss
    if (!this.boss && Utils.dist(this.cx, this.cy, player.cx, player.cy) > 2400) {
      this.dead = true;
    }
    if (this.hp <= 0) this.die(game);
  }

  hurt(dmg, kbDir, kbPower, game) {
    const real = Math.max(1, dmg - this.data.defense);
    this.hp -= real;
    this.hitFlash = 6;
    this.vx += kbDir * (kbPower || 3);
    if (!this.flying) this.vy = -3;
    game.spawnDamageNumber(this.cx, this.y, real, '#ffff66');
    if (this.hp <= 0) this.die(game);
    return real;
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    game.spawnParticles(this.cx, this.cy, 12, this.data.color);
    // loot
    if (this.data.loot) {
      for (const [item, min, max, chance] of this.data.loot) {
        if (Math.random() <= chance) {
          const c = Utils.randInt(min, max);
          if (c > 0) game.spawnDrop(this.cx, this.cy, item, c);
        }
      }
    }
    // coins/hearts chance
    if (Math.random() < 0.12) game.spawnDrop(this.cx, this.cy, 'mushroom', 1);
    if (this.boss) {
      game.onBossDefeated(this);
    }
  }
}

// ---------------- Projectile ----------------
class Projectile extends Entity {
  constructor(x, y, vx, vy, opts) {
    super(x, y, opts.size || 6, opts.size || 6);
    this.vx = vx; this.vy = vy;
    this.dmg = opts.dmg;
    this.friendly = opts.friendly;
    this.gravity = opts.gravity || 0;
    this.life = opts.life || 180;
    this.color = opts.color || '#fff';
    this.knockback = opts.knockback || 2;
    this.light = opts.light;
    this.kind = opts.kind || 'arrow';
    this.pierce = opts.pierce || 0;
    this.hitSet = new Set();
  }

  update(world, game) {
    this.vy += this.gravity;
    this.x += this.vx;
    this.y += this.vy;
    this.life--;
    if (this.kind === 'arrow') this.facing = Math.atan2(this.vy, this.vx);

    // tile collision
    const tx = Math.floor(this.cx / TS), ty = Math.floor(this.cy / TS);
    if (world.isSolid(tx, ty)) { this.dead = true; game.spawnParticles(this.cx, this.cy, 4, this.color); }
    if (this.life <= 0) this.dead = true;
    if (this.x < 0 || this.x > world.w * TS || this.y > world.h * TS) this.dead = true;

    // hit
    if (this.friendly) {
      for (const e of game.enemies) {
        if (e.dead || this.hitSet.has(e)) continue;
        if (Utils.aabb(this, e)) {
          e.hurt(this.dmg, Math.sign(this.vx) || 1, this.knockback, game);
          this.hitSet.add(e);
          if (this.pierce <= 0) { this.dead = true; break; }
          this.pierce--;
        }
      }
    } else {
      if (Utils.aabb(this, game.player)) {
        const ap = game.player.hurt(this.dmg, Math.sign(this.vx) || 1);
        if (ap) game.spawnDamageNumber(game.player.cx, game.player.y, ap, '#ff5555');
        this.dead = true;
      }
    }
  }
}

// ---------------- Item Drop ----------------
class Drop extends Entity {
  constructor(x, y, item, count) {
    super(x, y, 12, 12);
    this.item = item;
    this.count = count;
    this.vx = Utils.rand(-1.5, 1.5);
    this.vy = Utils.rand(-3, -1);
    this.life = 3600;
    this.pickupDelay = 25;
    this.bob = Math.random() * 6;
  }

  update(world, player, game) {
    this.physics(world);
    this.vx *= 0.9;
    this.life--;
    this.bob += 0.1;
    if (this.pickupDelay > 0) this.pickupDelay--;
    if (this.life <= 0) { this.dead = true; return; }

    const dist = Utils.dist(this.cx, this.cy, player.cx, player.cy);
    if (this.pickupDelay <= 0 && dist < 120) {
      // magnet toward player
      const dx = player.cx - this.cx, dy = player.cy - this.cy;
      const dd = Math.hypot(dx, dy) || 1;
      this.x += (dx / dd) * 4;
      this.y += (dy / dd) * 4;
    }
    if (this.pickupDelay <= 0 && dist < 24) {
      const added = game.inventory.add(this.item, this.count);
      if (added > 0) {
        this.count -= added;
        game.onPickup(this.item, added);
        if (this.count <= 0) this.dead = true;
      }
    }
  }
}
