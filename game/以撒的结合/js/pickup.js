'use strict';

// ---------- Pickups ----------
class Pickup {
  constructor(x, y, kind, sub) {
    this.x = x; this.y = y;
    this.kind = kind;   // 'heart','coin','bomb','key','pill','card','chest','item','trapdoor','ladder'
    this.sub = sub;     // heart type / coin type / item key / chest kind
    this.r = 9;
    this.dead = false;
    this.bob = RAND.range(0, TAU);
    this.vy = -3; this.z = 8; // little drop animation
    this.spawnTimer = 12;     // grace period before pickup
    this.opened = false;      // for chests
    this.price = 0;           // shop price
  }

  update(game) {
    this.bob += 0.08;
    if (this.spawnTimer > 0) this.spawnTimer--;
    // settle drop
    if (this.z > 0) { this.z += this.vy; this.vy += 0.6; if (this.z <= 0) { this.z = 0; this.vy = 0; } }

    const p = game.player;
    if (this.spawnTimer > 0 || this.opened) return;
    if (dist(this.x, this.y, p.x, p.y) < this.r + p.r) {
      this.tryCollect(game, p);
    }
  }

  tryCollect(game, p) {
    switch (this.kind) {
      case 'heart': {
        if (this.sub === 'soul') { p.addSoulHearts(2); this.dead = true; Sound.pickup(); }
        else if (this.sub === 'half_soul') { p.addSoulHearts(1); this.dead = true; Sound.pickup(); }
        else if (this.sub === 'black') { p.addBlackHearts(2); this.dead = true; Sound.pickup(); }
        else if (this.sub === 'eternal') { p.addHeartContainer(1); p.heal(2); this.dead = true; Sound.pickup(); }
        else {
          const amt = this.sub === 'half' ? 1 : 2;
          if (p.hearts >= p.maxHearts * 2) return; // full
          p.heal(amt); this.dead = true; Sound.pickup();
        }
        break;
      }
      case 'coin': {
        let v = 1;
        if (this.sub === 'nickel') v = 5;
        else if (this.sub === 'dime') v = 10;
        p.coins = Math.min(99, p.coins + v); this.dead = true; Sound.coin();
        break;
      }
      case 'bomb': p.bombs = Math.min(99, p.bombs + (this.sub === 'double' ? 2 : 1)); this.dead = true; Sound.pickup(); break;
      case 'key': p.keys = Math.min(99, p.keys + 1); this.dead = true; Sound.key(); break;
      case 'pill': p.setConsumable('pill', this.sub); this.dead = true; Sound.pickup(); break;
      case 'card': p.setConsumable('card', this.sub); this.dead = true; Sound.pickup(); break;
      case 'chest': {
        if (this.opened) return;
        // locked chest needs key
        if (this.sub === 'locked') {
          if (p.keys <= 0) return;
          p.keys--;
        }
        this.open(game); Sound.door();
        break;
      }
      case 'item': {
        // shop price check
        if (this.price > 0) {
          if (p.coins < this.price) return;
          p.coins -= this.price;
        }
        // devil deal (heart cost)
        if (this.heartCost) {
          if (!p.payHearts(this.heartCost)) return;
        }
        p.giveItem(this.sub, game);
        game.onItemTaken(this);
        this.dead = true; Sound.item(); game.pauseForItem(this.sub);
        break;
      }
      case 'trapdoor': {
        game.nextFloor(); this.dead = true; break;
      }
    }
  }

  open(game) {
    this.opened = true;
    // spawn contents
    const kind = this.sub;
    const n = RAND.int(1, 3);
    if (kind === 'locked' && RAND.chance(0.35)) {
      // sometimes an item
      game.spawnPickup(this.x, this.y - 6, 'item', RAND.pick(ITEM_POOLS.treasure));
    } else {
      for (let i = 0; i < n; i++) {
        const ang = RAND.range(0, TAU), d = RAND.range(0, 20);
        game.spawnLoot(this.x + Math.cos(ang) * d, this.y + Math.sin(ang) * d);
      }
    }
  }

  draw(ctx) {
    const by = Math.sin(this.bob) * 1.5 - this.z;
    const y = this.y + by;
    ctx.save();
    switch (this.kind) {
      case 'heart': {
        let t = this.sub === 'half' ? 'half' : this.sub;
        if (this.sub === 'half_soul') t = 'soul';
        Sprites.drawHeart(ctx, this.x, y, t === 'red' ? 'red' : t, 1.3);
        if (this.sub === 'half') { // draw half overlay
          ctx.fillStyle = 'rgba(0,0,0,0)'; }
        break;
      }
      case 'coin': Sprites.drawCoin(ctx, this.x, y, this.sub); break;
      case 'bomb': Sprites.drawBomb(ctx, this.x, y); break;
      case 'key': Sprites.drawKey(ctx, this.x, y); break;
      case 'pill': Sprites.drawPill(ctx, this.x, y, this._pillColor(), '#d04040'); break;
      case 'card': Sprites.drawCard(ctx, this.x, y); break;
      case 'chest': this._drawChest(ctx, this.x, y); break;
      case 'item': this._drawPedestal(ctx); break;
      case 'trapdoor': this._drawTrapdoor(ctx); break;
    }
    // price / cost label
    if (this.kind === 'item' && !this.dead) {
      if (this.price > 0) { ctx.fillStyle = '#e8c14a'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center'; ctx.fillText(this.price + '¢', this.x, this.y + 24); }
      if (this.heartCost) { ctx.fillStyle = '#e05a5a'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center'; ctx.fillText('❤×' + (this.heartCost / 2), this.x, this.y + 24); }
    }
    ctx.restore();
  }

  _pillColor() { const cs = ['#e8e8e8', '#e0d040', '#d090c0', '#90c0e0', '#c0e090', '#e0a060']; return cs[(this.sub || 0) % cs.length]; }

  _drawChest(ctx, x, y) {
    let base = '#8a5a2a', lid = '#a06a34';
    if (this.sub === 'locked') { base = '#c0a040'; lid = '#e0c050'; }
    if (this.sub === 'red') { base = '#a03030'; lid = '#c04040'; }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 8, 11, 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = base; ctx.fillRect(x - 10, y - 2, 20, 10);
    ctx.fillStyle = lid;
    if (this.opened) { ctx.fillRect(x - 10, y - 10, 20, 4); }
    else { ctx.fillRect(x - 10, y - 8, 20, 8); }
    ctx.fillStyle = '#e8c14a'; ctx.fillRect(x - 1.5, y - 2, 3, 5);
  }

  _drawTrapdoor(ctx) {
    const x = this.x, y = this.y;
    ctx.fillStyle = '#1a1008';
    ctx.beginPath(); ctx.ellipse(x, y, 18, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath(); ctx.ellipse(x, y, 18, 12, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + performance.now() / 1000;
      ctx.fillStyle = 'rgba(120,80,160,0.5)';
      ctx.fillRect(x + Math.cos(a) * 10 - 1, y + Math.sin(a) * 6 - 1, 2, 2);
    }
  }

  _drawPedestal(ctx) {
    const x = this.x, y = this.y;
    const it = ITEMS[this.sub];
    const by = Math.sin(this.bob) * 2;
    // pedestal base
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y + 10, 12, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d8d0c0'; ctx.fillRect(x - 6, y + 2, 12, 8);
    ctx.fillStyle = '#b0a890'; ctx.fillRect(x - 8, y + 8, 16, 3);
    // glow
    const g = ctx.createRadialGradient(x, y - 6 + by, 2, x, y - 6 + by, 16);
    g.addColorStop(0, 'rgba(255,240,180,0.5)'); g.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 6 + by, 16, 0, TAU); ctx.fill();
    // item icon
    if (it) {
      ctx.fillStyle = it.color || '#c0c0c0';
      ctx.beginPath(); ctx.arc(x, y - 6 + by, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.arc(x - 2.5, y - 8.5 + by, 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y - 6 + by, 8, 0, TAU); ctx.stroke();
    }
  }
}
