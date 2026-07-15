'use strict';

// ---------- Bosses ----------
class Boss extends Enemy {
  constructor(x, y, type) {
    super(x, y, type);
    this.isBoss = true;
    this.phase = 0;
    this.stateTimer = 60;
    this.state = 'idle';
    this.name = BOSS_TYPES[type].displayName;
  }
  setup(type) {
    const cfg = BOSS_TYPES[type];
    Object.assign(this, {
      hp: cfg.hp, r: cfg.r, speed: cfg.speed, damage: cfg.damage || 1,
      color: cfg.color, dark: cfg.dark, flying: cfg.flying || false,
      shooter: false
    });
    this.ai = 'boss';
    this.bossType = type;
    this.jumpZ = 0;
  }

  startDeath() {
    this.dying = true; this.dieTimer = 60; // longer death
    Sound.tone(80, 0.6, 'sawtooth', 0.3);
  }

  update(game) {
    if (this.hitFlash > 0) this.hitFlash--;
    this.t += 0.05;
    if (this.dying) {
      this.dieTimer--;
      // death spasms
      if (this.dieTimer % 8 === 0) { game.spawnSplash(this.x + RAND.range(-15, 15), this.y + RAND.range(-15, 15), '#c04040'); Sound.enemyHurt(); }
      if (this.dieTimer <= 0) { this.dead = true; game.onBossKilled(this); }
      return;
    }
    if (this.poisonTime > 0) { this.poisonTime--; if (++this.poisonTick >= 20) { this.poisonTick = 0; this.hp -= 2; } }
    if (this.burnTime > 0) { this.burnTime--; if (this.burnTime % 18 === 0) this.hp -= 2; }
    if (this.slow > 0) this.slow--;
    if (this.hp <= 0) { this.startDeath(); return; }
    if (this.freeze > 0) { this.freeze--; return; }

    const p = game.player;
    const fn = this['ai_' + this.bossType];
    if (fn) fn.call(this, game, p);

    this._applyKnock(game);
    this._collideRoom(game);
    if (dist(this.x, this.y, p.x, p.y) < this.r + p.r - 4) p.takeDamage(this.damage, this.x, this.y);
  }

  // ---- Monstro: hops toward player + spits tears ----
  ai_monstro(game, p) {
    if (this.state === 'idle') {
      if (--this.stateTimer <= 0) {
        this.state = RAND.chance(0.5) ? 'jump' : 'spit';
        this.stateTimer = this.state === 'jump' ? 1 : 1;
      }
    } else if (this.state === 'jump') {
      this.jumping = true; this.jumpVz = 8; this.jumpZ = 0.1;
      const a = Math.atan2(p.y - this.y, p.x - this.x);
      this.hopvx = Math.cos(a) * 3.2; this.hopvy = Math.sin(a) * 3.2;
      this.state = 'jumping';
    } else if (this.state === 'jumping') {
      this.jumpZ += this.jumpVz; this.jumpVz -= 0.5;
      this.x += this.hopvx; this.y += this.hopvy;
      if (this.jumpZ <= 0) {
        this.jumpZ = 0; this.jumping = false;
        game.shake(8); Sound.explode();
        // splash tears on land
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; game.spawnEnemyTear(this.x, this.y, Math.cos(a) * 3.5, Math.sin(a) * 3.5, 1); }
        this.state = 'idle'; this.stateTimer = 40;
      }
    } else if (this.state === 'spit') {
      // barrage
      const base = Math.atan2(p.y - this.y, p.x - this.x);
      for (let i = -2; i <= 2; i++) {
        const a = base + i * 0.22;
        game.spawnEnemyTear(this.x, this.y, Math.cos(a) * 4, Math.sin(a) * 4, 1);
      }
      Sound.tone(180, 0.15, 'square', 0.15);
      this.state = 'idle'; this.stateTimer = 60;
    }
  }

  // ---- Larry Jr: worm segments, moves in a line ----
  ai_larry(game, p) {
    if (!this.segAngle) { this.segAngle = 0; this.turnTimer = 0; }
    if (--this.turnTimer <= 0) { this.segAngle = Math.atan2(p.y - this.y, p.x - this.x) + RAND.range(-0.6, 0.6); this.turnTimer = RAND.int(30, 60); }
    this.x += Math.cos(this.segAngle) * this.speed * 1.6;
    this.y += Math.sin(this.segAngle) * this.speed * 1.6;
    const b = game.room.bounds;
    if (this.x < b.x + this.r || this.x > b.x + b.w - this.r) { this.segAngle = Math.PI - this.segAngle; }
    if (this.y < b.y + this.r || this.y > b.y + b.h - this.r) { this.segAngle = -this.segAngle; }
    // trail history for segments
    if (!this.hist) this.hist = [];
    this.hist.unshift({ x: this.x, y: this.y });
    if (this.hist.length > 60) this.hist.pop();
  }

  // ---- Duke of Flies: spawns flies, floats ----
  ai_duke(game, p) {
    this._wander(game, 1);
    const b = game.room.bounds;
    if (this.x < b.x + this.r || this.x > b.x + b.w - this.r) this.vx *= -1;
    if (this.y < b.y + this.r || this.y > b.y + b.h - this.r) this.vy *= -1;
    if (!this.flyTimer) this.flyTimer = 90;
    if (--this.flyTimer <= 0) {
      this.flyTimer = 120;
      const alive = game.room.enemies.filter(e => e.type === 'fly' && !e.dead).length;
      if (alive < 6) {
        for (let i = 0; i < 3; i++) {
          const a = RAND.range(0, TAU);
          game.room.enemies.push(new Enemy(this.x + Math.cos(a) * 15, this.y + Math.sin(a) * 15, 'fly'));
        }
        Sound.tone(150, 0.1, 'square', 0.1);
      }
    }
  }

  // ---- Gurdy: stationary, spawns and shoots barrages ----
  ai_gurdy(game, p) {
    this.x = approach(this.x, game.room.bounds.x + game.room.bounds.w / 2, 0.5);
    this.y = approach(this.y, game.room.bounds.y + 40, 0.5);
    if (!this.atkTimer) this.atkTimer = 60;
    if (--this.atkTimer <= 0) {
      this.atkTimer = 90;
      const mode = RAND.int(0, 2);
      if (mode === 0) {
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; game.spawnEnemyTear(this.x, this.y, Math.cos(a) * 3, Math.sin(a) * 3, 1); }
      } else if (mode === 1) {
        const base = Math.atan2(p.y - this.y, p.x - this.x);
        for (let i = -3; i <= 3; i++) { const a = base + i * 0.18; game.spawnEnemyTear(this.x, this.y, Math.cos(a) * 4, Math.sin(a) * 4, 1); }
      } else {
        const alive = game.room.enemies.filter(e => e.type === 'fly' && !e.dead).length;
        if (alive < 8) for (let i = 0; i < 4; i++) { const a = RAND.range(0, TAU); game.room.enemies.push(new Enemy(this.x + Math.cos(a) * 20, this.y + 20, 'fly')); }
      }
      Sound.tone(140, 0.12, 'square', 0.13);
    }
  }

  // ---- Famine: rides, charges + shoots ----
  ai_famine(game, p) {
    if (this.hp < this.maxHp * 0.5) this.speed = 1.8; // enrage
    this._charger(p, game, 1);
    if (!this.shootTimer) this.shootTimer = 70;
    if (--this.shootTimer <= 0) {
      this.shootTimer = 80;
      const base = Math.atan2(p.y - this.y, p.x - this.x);
      for (let i = -1; i <= 1; i++) { const a = base + i * 0.25; game.spawnEnemyTear(this.x, this.y, Math.cos(a) * 4, Math.sin(a) * 4, 1); }
    }
  }

  // ---- Gemini-like: two blobs (simplified as fast chaser that splits) ----
  ai_gemini(game, p) {
    this._chase(p, 1.2);
    if (this.hp <= this.maxHp * 0.5 && !this.split) {
      this.split = true; this.speed *= 1.5;
    }
  }

  draw(ctx) {
    // Larry Jr segments
    if (this.bossType === 'larry' && this.hist) {
      for (let i = this.hist.length - 1; i >= 0; i -= 12) {
        const h = this.hist[i];
        Sprites.drawBlob(ctx, h.x, h.y, this.r * 0.7, this.color, this.dark, this.t, { noeyes: true });
      }
    }
    const z = this.jumpZ || 0;
    ctx.save();
    if (this.dying && Math.floor(this.dieTimer / 3) % 2) ctx.globalAlpha = 0.6;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(this.x, this.y + this.r * 0.7, this.r * 0.9, this.r * 0.35, 0, 0, TAU); ctx.fill();
    let col = this.color, dark = this.dark;
    if (this.hitFlash > 0) { col = '#ffffff'; }
    Sprites.drawBlob(ctx, this.x, this.y - z, this.r, col, dark, this.t, BOSS_TYPES[this.bossType].noeyes ? { noeyes: true } : {});
    ctx.restore();
  }
}

const BOSS_TYPES = {
  monstro: { displayName: 'Monstro', hp: 120, r: 22, speed: 1, damage: 1, color: '#d8b0b0', dark: '#a07878' },
  larry: { displayName: 'Larry Jr.', hp: 100, r: 14, speed: 1, damage: 1, color: '#5aa060', dark: '#307838', noeyes: true },
  duke: { displayName: 'Duke of Flies', hp: 90, r: 20, speed: 0.8, damage: 1, color: '#7a6a4a', dark: '#4a3a2a' },
  gurdy: { displayName: 'Gurdy', hp: 150, r: 26, speed: 0.5, damage: 1, color: '#c08080', dark: '#905050' },
  famine: { displayName: 'Famine', hp: 100, r: 16, speed: 1.2, damage: 1, color: '#a0c060', dark: '#708030' },
  gemini: { displayName: 'Gemini', hp: 110, r: 16, speed: 1, damage: 1, color: '#e0a0a0', dark: '#b07070' }
};

const BOSS_LIST = ['monstro', 'larry', 'duke', 'gurdy', 'famine', 'gemini'];
