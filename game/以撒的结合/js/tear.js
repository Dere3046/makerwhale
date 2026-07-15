'use strict';

// ---------- Tears / Projectiles ----------
class Tear {
  constructor(x, y, vx, vy, damage, opt = {}) {
    this.x = x; this.y = y;
    this.vx = vx; this.vy = vy;
    this.damage = damage;
    this.friendly = opt.friendly !== false; // player tear by default
    this.r = opt.r || 5;
    this.color = opt.color || (this.friendly ? '#a8d8ff' : '#c04040');
    this.dead = false;

    // arc / height simulation (z = height above ground)
    this.z = opt.z || 0;
    this.vz = opt.vz != null ? opt.vz : 0;
    this.grav = opt.grav != null ? opt.grav : 0.4;
    this.arc = !!opt.arc;

    // lifetime via range (frames)
    this.life = opt.life || 60;
    this.maxLife = this.life;

    // effect flags
    this.homing = opt.homing;
    this.pierce = opt.pierce;
    this.poison = opt.poison;
    this.burn = opt.burn;
    this.slowing = opt.slowing;
    this.splitOnHit = opt.splitOnHit;
    this.coal = opt.coal;
    this.explosive = opt.explosive; // ipecac
    this.boomerang = opt.boomerang;
    this.owner = opt.owner || null;

    this.hitList = new Set(); // for pierce
    this.traveled = 0;
    this.startX = x; this.startY = y;
    this.boomerangPhase = 0;
  }

  update(game) {
    const room = game.room;

    if (this.homing && this.friendly) {
      const target = this._nearestEnemy(room);
      if (target) {
        const ang = Math.atan2(target.y - this.y, target.x - this.x);
        const sp = Math.hypot(this.vx, this.vy);
        const cur = Math.atan2(this.vy, this.vx);
        const na = angleLerp(cur, ang, 0.18);
        this.vx = Math.cos(na) * sp;
        this.vy = Math.sin(na) * sp;
      }
    }

    if (this.boomerang && this.friendly) {
      this.boomerangPhase += 1;
      if (this.boomerangPhase > this.maxLife * 0.5 && this.owner) {
        const ang = Math.atan2(this.owner.y - this.y, this.owner.x - this.x);
        const sp = Math.hypot(this.vx, this.vy);
        const cur = Math.atan2(this.vy, this.vx);
        const na = angleLerp(cur, ang, 0.12);
        this.vx = Math.cos(na) * sp; this.vy = Math.sin(na) * sp;
        if (dist(this.x, this.y, this.owner.x, this.owner.y) < 14) this.dead = true;
      }
    }

    this.x += this.vx;
    this.y += this.vy;
    this.traveled += Math.hypot(this.vx, this.vy);

    // arc height
    if (this.arc) {
      this.z += this.vz;
      this.vz -= this.grav;
      if (this.z <= 0 && this.vz < 0) {
        this.onGroundHit(game);
        return;
      }
    }

    this.life--;
    if (this.life <= 0) {
      if (this.arc) this.onGroundHit(game);
      else this.impact(game, false);
      this.dead = true;
      return;
    }

    // wall collision
    const b = room.bounds;
    if (this.x - this.r < b.x || this.x + this.r > b.x + b.w ||
        this.y - this.r < b.y || this.y + this.r > b.y + b.h) {
      this.x = clamp(this.x, b.x + this.r, b.x + b.w - this.r);
      this.y = clamp(this.y, b.y + this.r, b.y + b.h - this.r);
      this.impact(game, true);
      if (!this.pierce) this.dead = true;
    }

    // rock/obstacle collision (arc tears fly over)
    if (!this.arc || this.z < 6) {
      for (const ob of room.obstacles) {
        if (ob.type === 'pit') continue;
        if (ob.destroyed) continue;
        if (circleRect(this.x, this.y, this.r, ob.x, ob.y, ob.w, ob.h)) {
          if (ob.type === 'poop' || ob.type === 'tnt') {
            ob.hp -= this.damage;
            if (ob.hp <= 0) {
              ob.destroyed = true;
              if (ob.type === 'tnt') game.explode(ob.x + ob.w / 2, ob.y + ob.h / 2, 55, 30, false);
            }
          }
          this.impact(game, true);
          if (!this.pierce) { this.dead = true; }
          break;
        }
      }
    }
  }

  _nearestEnemy(room) {
    let best = null, bd = 1e9;
    for (const e of room.enemies) {
      if (e.dead || e.dying) continue;
      const d = dist2(this.x, this.y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  onGroundHit(game) {
    if (this.explosive) {
      game.explode(this.x, this.y, 45, this.damage, false);
    } else {
      game.spawnSplash(this.x, this.y, this.color);
      if (this.splitOnHit) this._split(game);
    }
    Sound.splat();
    this.dead = true;
  }

  impact(game, isWall) {
    if (this.explosive && !isWall) {
      game.explode(this.x, this.y, 45, this.damage, false);
    }
    game.spawnSplash(this.x, this.y, this.color);
  }

  _split(game) {
    for (let i = 0; i < 3; i++) {
      const a = RAND.range(0, TAU);
      game.spawnPlayerTear(this.x, this.y, Math.cos(a) * 4, Math.sin(a) * 4, this.damage * 0.5, { life: 20, r: 3 });
    }
  }

  draw(ctx) {
    let r = this.r;
    if (this.coal) r = this.r * (0.6 + 0.6 * clamp(this.traveled / 300, 0, 1));
    Sprites.drawTear(ctx, this.x, this.y, r, this.color, this.z);
  }
}
