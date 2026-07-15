'use strict';

// ---------- Enemies ----------
class Enemy {
  constructor(x, y, type) {
    this.x = x; this.y = y;
    this.type = type;
    this.vx = 0; this.vy = 0;
    this.dead = false; this.dying = false; this.dieTimer = 0;
    this.freeze = 0;      // frozen frames (mom's bra)
    this.slow = 0;        // slowed frames
    this.poisonTime = 0; this.poisonTick = 0;
    this.burnTime = 0;
    this.hitFlash = 0;
    this.t = RAND.range(0, 100);
    this.knockx = 0; this.knocky = 0;
    this.isBoss = false;
    this.flying = false;
    this.setup(type);
    this.maxHp = this.hp;
  }

  setup(type) {
    const cfg = ENEMY_TYPES[type];
    Object.assign(this, {
      hp: cfg.hp, r: cfg.r, speed: cfg.speed, damage: cfg.damage || 1,
      color: cfg.color, dark: cfg.dark, flying: cfg.flying || false,
      shooter: cfg.shooter || false, fireRate: cfg.fireRate || 90,
      fireTimer: RAND.int(30, 90)
    });
    this.ai = cfg.ai || 'chase';
    this.jumpTimer = RAND.int(40, 120);
    this.jumping = false; this.jumpZ = 0; this.jumpVz = 0;
    this.attachDir = RAND.range(0, TAU);
  }

  hurt(dmg, kx = 0, ky = 0, effects = {}) {
    if (this.dying || this.dead) return;
    this.hp -= dmg;
    this.hitFlash = 5;
    this.knockx += kx; this.knocky += ky;
    if (effects.poison) { this.poisonTime = Math.max(this.poisonTime, 90); }
    if (effects.burn) { this.burnTime = Math.max(this.burnTime, 120); }
    if (effects.slowing) { this.slow = Math.max(this.slow, 120); }
    Sound.enemyHurt();
    if (this.hp <= 0) this.startDeath();
  }

  startDeath() {
    this.dying = true; this.dieTimer = 12;
  }

  update(game) {
    const p = game.player;
    this.t += 0.05;

    if (this.hitFlash > 0) this.hitFlash--;

    if (this.dying) {
      this.dieTimer--;
      if (this.dieTimer <= 0) { this.dead = true; game.onEnemyKilled(this); }
      return;
    }

    // status effects
    if (this.poisonTime > 0) {
      this.poisonTime--;
      if (++this.poisonTick >= 20) { this.poisonTick = 0; this.hp -= 1; this.hitFlash = 3; if (this.hp <= 0) { this.startDeath(); return; } }
    }
    if (this.burnTime > 0) {
      this.burnTime--;
      if (this.burnTime % 18 === 0) { this.hp -= 1.5; if (this.hp <= 0) { this.startDeath(); return; } }
    }
    if (this.slow > 0) this.slow--;
    if (this.freeze > 0) { this.freeze--; this._applyKnock(game); return; }

    const speedMul = this.slow > 0 ? 0.4 : 1;

    switch (this.ai) {
      case 'chase': this._chase(p, speedMul); break;
      case 'fly': this._chase(p, speedMul); break;
      case 'bounce': this._bounce(game); break;
      case 'hop': this._hop(p, speedMul); break;
      case 'charger': this._charger(p, game, speedMul); break;
      case 'shooter': this._shooterAI(p, game, speedMul); break;
      case 'wander': this._wander(game, speedMul); break;
      case 'guard': this._guard(p, game, speedMul); break;
      default: this._chase(p, speedMul);
    }

    // shooting
    if (this.shooter && this.ai !== 'shooter') {
      if (--this.fireTimer <= 0) { this._shoot(p, game); this.fireTimer = this.fireRate; }
    }

    this._applyKnock(game);
    this._collideRoom(game);

    // touch damage
    if (dist(this.x, this.y, p.x, p.y) < this.r + p.r - 2) {
      p.takeDamage(this.damage, this.x, this.y);
    }
  }

  _applyKnock(game) {
    this.x += this.knockx; this.y += this.knocky;
    this.knockx *= 0.8; this.knocky *= 0.8;
    if (Math.abs(this.knockx) < 0.1) this.knockx = 0;
    if (Math.abs(this.knocky) < 0.1) this.knocky = 0;
  }

  _chase(p, sm) {
    const a = Math.atan2(p.y - this.y, p.x - this.x);
    this.x += Math.cos(a) * this.speed * sm;
    this.y += Math.sin(a) * this.speed * sm;
  }

  _wander(game, sm) {
    if (RAND.chance(0.02) || (this.vx === 0 && this.vy === 0)) {
      const a = RAND.range(0, TAU);
      this.vx = Math.cos(a) * this.speed; this.vy = Math.sin(a) * this.speed;
    }
    this.x += this.vx * sm; this.y += this.vy * sm;
  }

  _guard(p, game, sm) {
    // stay near spawn, shoot
    this._wander(game, sm * 0.4);
  }

  _bounce(game) {
    if (this.vx === 0 && this.vy === 0) {
      const a = RAND.range(0, TAU);
      this.vx = Math.cos(a) * this.speed; this.vy = Math.sin(a) * this.speed;
    }
    this.x += this.vx; this.y += this.vy;
    const b = game.room.bounds;
    if (this.x - this.r < b.x || this.x + this.r > b.x + b.w) { this.vx *= -1; this.x = clamp(this.x, b.x + this.r, b.x + b.w - this.r); }
    if (this.y - this.r < b.y || this.y + this.r > b.y + b.h) { this.vy *= -1; this.y = clamp(this.y, b.y + this.r, b.y + b.h - this.r); }
  }

  _hop(p, sm) {
    if (!this.jumping) {
      if (--this.jumpTimer <= 0) {
        this.jumping = true; this.jumpVz = 5; this.jumpZ = 0;
        const a = Math.atan2(p.y - this.y, p.x - this.x);
        this.hopvx = Math.cos(a) * this.speed * 3; this.hopvy = Math.sin(a) * this.speed * 3;
      }
    } else {
      this.jumpZ += this.jumpVz; this.jumpVz -= 0.5;
      this.x += this.hopvx; this.y += this.hopvy;
      if (this.jumpZ <= 0) { this.jumping = false; this.jumpZ = 0; this.jumpTimer = RAND.int(30, 80); }
    }
  }

  _charger(p, game, sm) {
    if (!this.charging) {
      // line up
      const dx = p.x - this.x, dy = p.y - this.y;
      if (Math.abs(dx) < 30 || Math.abs(dy) < 30) {
        if (--this.fireTimer <= 0) {
          this.charging = true;
          if (Math.abs(dx) > Math.abs(dy)) { this.chvx = sign(dx) * this.speed * 4; this.chvy = 0; }
          else { this.chvx = 0; this.chvy = sign(dy) * this.speed * 4; }
          this.chargeTime = 40;
          Sound.tone(120, 0.1, 'sawtooth', 0.1);
        }
      } else {
        this.fireTimer = 30;
        this._chase(p, sm * 0.5);
      }
    } else {
      this.x += this.chvx; this.y += this.chvy;
      const b = game.room.bounds;
      if (this.x - this.r < b.x || this.x + this.r > b.x + b.w || this.y - this.r < b.y || this.y + this.r > b.y + b.h) {
        this.charging = false; this.fireTimer = 40;
      }
      if (--this.chargeTime <= 0) { this.charging = false; this.fireTimer = 40; }
    }
  }

  _shooterAI(p, game, sm) {
    const d = dist(this.x, this.y, p.x, p.y);
    if (d < 120) { const a = Math.atan2(this.y - p.y, this.x - p.x); this.x += Math.cos(a) * this.speed * sm; this.y += Math.sin(a) * this.speed * sm; }
    else if (d > 200) this._chase(p, sm * 0.6);
    else this._wander(game, sm * 0.3);
    if (--this.fireTimer <= 0) { this._shoot(p, game); this.fireTimer = this.fireRate; }
  }

  _shoot(p, game) {
    const a = Math.atan2(p.y - this.y, p.x - this.x);
    const sp = 3.2;
    game.spawnEnemyTear(this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, this.damage);
    Sound.tone(200, 0.08, 'square', 0.08);
  }

  _collideRoom(game) {
    const b = game.room.bounds;
    this.x = clamp(this.x, b.x + this.r, b.x + b.w - this.r);
    this.y = clamp(this.y, b.y + this.r, b.y + b.h - this.r);
    if (!this.flying && !(this.jumping && this.jumpZ > 4)) {
      for (const ob of game.room.obstacles) {
        if (ob.destroyed || ob.type === 'pit') continue;
        if (circleRect(this.x, this.y, this.r, ob.x, ob.y, ob.w, ob.h)) {
          // push out
          const cx = ob.x + ob.w / 2, cy = ob.y + ob.h / 2;
          const a = Math.atan2(this.y - cy, this.x - cx);
          this.x += Math.cos(a) * 2; this.y += Math.sin(a) * 2;
        }
      }
    }
  }

  draw(ctx) {
    const z = this.jumpZ || 0;
    ctx.save();
    if (this.dying) { ctx.globalAlpha = this.dieTimer / 12; ctx.translate(this.x, this.y); ctx.scale(1 + (1 - this.dieTimer / 12), 1 + (1 - this.dieTimer / 12)); ctx.translate(-this.x, -this.y); }
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(this.x, this.y + this.r * 0.7, this.r * 0.85, this.r * 0.32, 0, 0, TAU); ctx.fill();

    const drawY = this.y - z;
    let col = this.color, dark = this.dark;
    if (this.hitFlash > 0) { col = '#ffffff'; dark = '#ffdddd'; }
    if (this.burnTime > 0 && Math.floor(this.t * 10) % 2) { col = '#ff8030'; }

    Sprites.drawBlob(ctx, this.x, drawY, this.r, col, dark, this.t, ENEMY_TYPES[this.type].noeyes ? { noeyes: true } : {});

    // poison tint overlay
    if (this.poisonTime > 0) {
      ctx.fillStyle = 'rgba(90,200,90,0.28)';
      ctx.beginPath(); ctx.arc(this.x, drawY, this.r, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // hp bar for tanky
    if (this.maxHp >= 20 && !this.dying && this.hp < this.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(this.x - 12, drawY - this.r - 8, 24, 3);
      ctx.fillStyle = '#c04040'; ctx.fillRect(this.x - 12, drawY - this.r - 8, 24 * clamp(this.hp / this.maxHp, 0, 1), 3);
    }
  }
}

// enemy config
const ENEMY_TYPES = {
  fly: { hp: 2, r: 6, speed: 1.6, damage: 0.5, color: '#3a3a3a', dark: '#1a1a1a', flying: true, ai: 'fly', noeyes: false },
  pooter: { hp: 6, r: 9, speed: 0.8, damage: 1, color: '#c05a5a', dark: '#8a2a2a', flying: true, ai: 'fly', shooter: true, fireRate: 100 },
  gaper: { hp: 8, r: 11, speed: 1.1, damage: 1, color: '#d8a888', dark: '#b07858', ai: 'chase' },
  frowning_gaper: { hp: 10, r: 11, speed: 1.3, damage: 1, color: '#c89878', dark: '#a06848', ai: 'chase' },
  horf: { hp: 5, r: 9, speed: 0, damage: 1, color: '#d0b090', dark: '#a08060', ai: 'guard', shooter: true, fireRate: 80 },
  clotty: { hp: 10, r: 11, speed: 0.9, damage: 1, color: '#c04040', dark: '#802020', ai: 'chase', shooter: true, fireRate: 110 },
  spider: { hp: 4, r: 8, speed: 1.4, damage: 0.5, color: '#4a4a4a', dark: '#2a2a2a', ai: 'hop', noeyes: true },
  hopper: { hp: 12, r: 12, speed: 1.0, damage: 1, color: '#b0d090', dark: '#80a060', ai: 'hop' },
  boom_fly: { hp: 6, r: 9, speed: 2.0, damage: 1, color: '#5a5a5a', dark: '#2a2a2a', flying: true, ai: 'bounce' },
  host: { hp: 8, r: 10, speed: 0, damage: 1, color: '#d0d0d0', dark: '#a0a0a0', ai: 'guard', shooter: true, fireRate: 70 },
  charger: { hp: 10, r: 11, speed: 1.0, damage: 1, color: '#a04030', dark: '#701810', ai: 'charger' },
  mulligan: { hp: 8, r: 11, speed: 0.7, damage: 1, color: '#c0a060', dark: '#907030', ai: 'chase' },
  fatty: { hp: 20, r: 15, speed: 0.5, damage: 1, color: '#d0a0a0', dark: '#a07070', ai: 'chase' },
  trite: { hp: 6, r: 8, speed: 1.6, damage: 1, color: '#3a3a4a', dark: '#1a1a2a', ai: 'hop', noeyes: true }
};
