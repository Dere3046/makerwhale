// ============ Rendering (extends Game via prototype) ============

Game.prototype.render = function () {
  const ctx = this.ctx;
  const world = this.world;

  // sky color based on day time
  const sun = this.getSunLevel();
  this.drawSky(ctx, sun);

  // compute lighting for visible region
  const tx0 = Math.floor(this.camX / TS);
  const ty0 = Math.floor(this.camY / TS);
  const tx1 = Math.ceil((this.camX + this.vw) / TS);
  const ty1 = Math.ceil((this.camY + this.vh) / TS);

  // dynamic light sources (player torch if holding, projectiles)
  const sources = [];
  const held = this.inventory.selectedStack();
  const pcx = Math.floor(this.player.cx / TS), pcy = Math.floor(this.player.cy / TS);
  // player always has small ambient so you can see
  sources.push({ x: pcx, y: pcy, r: 0.18, g: 0.18, b: 0.22 });
  if (held && (held.item === 'torch')) sources.push({ x: pcx, y: pcy, r: 1, g: 0.75, b: 0.4 });
  for (const pr of this.projectiles) {
    if (pr.light) {
      const px = Math.floor(pr.cx / TS), py = Math.floor(pr.cy / TS);
      sources.push({ x: px, y: py, r: 0.9, g: 0.6, b: 0.3 });
    }
  }
  this.lighting.addSources(sources);
  this.lighting.compute(tx0, ty0, tx1, ty1, sun);

  // draw tiles (background walls, then tiles, then liquids)
  this.drawWorld(ctx, tx0, ty0, tx1, ty1);

  // entities
  this.drawDrops(ctx);
  this.drawEnemies(ctx);
  this.drawProjectiles(ctx);
  this.drawPlayer(ctx);
  this.drawParticles(ctx);
  this.drawDamageNumbers(ctx);

  // tile highlight
  this.drawHover(ctx);

  // vignette / lava glow if in hell
  this.drawMinimap();
};

Game.prototype.getSunLevel = function () {
  // day 0..1
  const t = this.dayTime / DAY_LENGTH;
  // 0-0.5 day, 0.5-1 night. Smooth transitions
  let level;
  if (t < 0.05) level = Utils.lerp(0.25, 1, t / 0.05);
  else if (t < 0.45) level = 1;
  else if (t < 0.5) level = Utils.lerp(1, 0.25, (t - 0.45) / 0.05);
  else if (t < 0.95) level = 0.12;
  else level = Utils.lerp(0.12, 0.25, (t - 0.95) / 0.05);
  return level;
};

Game.prototype.drawSky = function (ctx, sun) {
  const t = this.dayTime / DAY_LENGTH;
  let top, bot;
  if (t < 0.45) { // day
    const dawn = t < 0.08;
    top = dawn ? '#8a6a9a' : '#4a90d8';
    bot = dawn ? '#e8a060' : '#a8d0f0';
  } else if (t < 0.5) { // dusk
    top = '#4a3a6a'; bot = '#e07050';
  } else { // night
    top = '#0a0a20'; bot = '#1a1a3a';
  }
  const g = ctx.createLinearGradient(0, 0, 0, this.vh);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, this.vw, this.vh);

  // stars at night
  if (sun < 0.3) {
    ctx.fillStyle = 'rgba(255,255,255,' + (0.3 - sun) * 3 + ')';
    if (!this._stars) {
      this._stars = [];
      for (let i = 0; i < 120; i++) this._stars.push({ x: Math.random(), y: Math.random() * 0.6, s: Math.random() * 2 + 0.5 });
    }
    for (const s of this._stars) ctx.fillRect(s.x * this.vw, s.y * this.vh, s.s, s.s);
  }
  // sun / moon
  const ang = (t < 0.5) ? (t / 0.5) : ((t - 0.5) / 0.5);
  const cx = ang * this.vw;
  const cy = this.vh * 0.5 - Math.sin(ang * Math.PI) * this.vh * 0.4;
  if (t < 0.5) {
    ctx.fillStyle = '#fff0b0';
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,0.3)';
    ctx.beginPath(); ctx.arc(cx, cy, 40, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#e8e8f0';
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill();
  }

  // parallax hills
  this.drawParallaxHills(ctx, sun);
};

Game.prototype.drawParallaxHills = function (ctx, sun) {
  const layers = [
    { color: `rgba(40,60,90,${0.5})`, off: 0.15, h: 0.72, amp: 40 },
    { color: `rgba(30,50,40,${0.7})`, off: 0.3, h: 0.8, amp: 60 },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.color;
    ctx.beginPath();
    const baseY = this.vh * L.h;
    ctx.moveTo(0, this.vh);
    const scroll = this.camX * L.off;
    for (let x = 0; x <= this.vw; x += 20) {
      const wx = x + scroll;
      const y = baseY + Math.sin(wx * 0.003) * L.amp + Math.sin(wx * 0.011) * L.amp * 0.4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(this.vw, this.vh);
    ctx.closePath();
    ctx.fill();
  }
};

Game.prototype.applyLight = function (baseColor, light) {
  // baseColor hex -> multiply by light
  const c = this._hex(baseColor);
  const r = Math.floor(c[0] * Utils.clamp(light[0], 0, 1.2));
  const g = Math.floor(c[1] * Utils.clamp(light[1], 0, 1.2));
  const b = Math.floor(c[2] * Utils.clamp(light[2], 0, 1.2));
  return `rgb(${r},${g},${b})`;
};

Game.prototype._hex = function (hex) {
  if (!this._hexCache) this._hexCache = {};
  if (this._hexCache[hex]) return this._hexCache[hex];
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  this._hexCache[hex] = c;
  return c;
};

Game.prototype.drawWorld = function (ctx, tx0, ty0, tx1, ty1) {
  const world = this.world;
  const camX = this.camX, camY = this.camY;

  // 1) Background walls
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!world.inBounds(tx, ty)) continue;
      const wl = world.getWall(tx, ty);
      if (!wl) continue;
      const t = world.getTile(tx, ty);
      if (t !== TILE.AIR && TileData[t] && TileData[t].solid) continue; // hidden behind tile anyway (still draw for edges) -> skip for perf
      const light = this.lighting.getLight(tx, ty);
      const wd = TileData[wl];
      const base = wd ? wd.color : '#333';
      // darker wall
      const c = this._hex(base);
      const dark = `rgb(${Math.floor(c[0]*0.45*light[0])},${Math.floor(c[1]*0.45*light[1])},${Math.floor(c[2]*0.45*light[2])})`;
      ctx.fillStyle = dark;
      ctx.fillRect(Math.floor(tx * TS - camX), Math.floor(ty * TS - camY), TS + 1, TS + 1);
    }
  }

  // 2) Tiles
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!world.inBounds(tx, ty)) continue;
      const t = world.getTile(tx, ty);
      if (t === TILE.AIR) continue;
      const d = TileData[t];
      if (!d) continue;
      const light = this.lighting.getLight(tx, ty);
      const px = Math.floor(tx * TS - camX), py = Math.floor(ty * TS - camY);
      this.drawTile(ctx, t, d, tx, ty, px, py, light);
      // mining damage overlay
      const dmg = world.damage[world.idx(tx, ty)];
      if (dmg > 0.05) {
        ctx.fillStyle = `rgba(0,0,0,${dmg * 0.5})`;
        ctx.fillRect(px, py, TS, TS);
        // cracks
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.moveTo(px + 4, py + 2); ctx.lineTo(px + 8, py + 10); ctx.lineTo(px + 5, py + 14);
        ctx.stroke();
      }
    }
  }

  // 3) Liquids
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!world.inBounds(tx, ty)) continue;
      const i = world.idx(tx, ty);
      const amt = world.liquid[i];
      if (amt < 4) continue;
      const type = world.liquidType[i];
      const light = this.lighting.getLight(tx, ty);
      const px = Math.floor(tx * TS - camX), py = Math.floor(ty * TS - camY);
      const level = amt / 255;
      const lh = Math.max(2, Math.floor(TS * level));
      let base = type === 2 ? '#e8501a' : '#3a6ec8';
      const c = this._hex(base);
      const ll = type === 2 ? 1 : Math.max(0.4, light[0]);
      ctx.fillStyle = type === 2
        ? `rgba(${c[0]},${c[1]},${c[2]},0.92)`
        : `rgba(${Math.floor(c[0]*ll)},${Math.floor(c[1]*ll)},${Math.floor(c[2]*ll)},0.72)`;
      ctx.fillRect(px, py + (TS - lh), TS, lh);
      if (type === 2) { ctx.fillStyle = 'rgba(255,180,60,0.3)'; ctx.fillRect(px, py + (TS - lh), TS, 2); }
    }
  }
};

Game.prototype.drawTile = function (ctx, t, d, tx, ty, px, py, light) {
  const world = this.world;
  let base = d.color;
  ctx.fillStyle = this.applyLight(base, light);

  if (d.platform) {
    ctx.fillRect(px, py, TS, Math.floor(TS * 0.4));
    return;
  }
  if (d.tree) {
    ctx.fillStyle = this.applyLight('#6a4523', light);
    ctx.fillRect(px + TS * 0.28, py, TS * 0.44, TS + 1);
    return;
  }
  if (d.bg && !d.solid) {
    // decorative: torch, plants, etc.
    if (t === TILE.TORCH) {
      ctx.fillStyle = this.applyLight('#6a4523', light);
      ctx.fillRect(px + 6, py + 6, 3, 9);
      ctx.fillStyle = '#ffdd55';
      const flick = 1 + Math.sin(this.frameCount * 0.3 + tx) * 0.15;
      ctx.beginPath();
      ctx.ellipse(px + 7.5, py + 5, 3.5 * flick, 5 * flick, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff0a0';
      ctx.beginPath(); ctx.arc(px + 7.5, py + 5, 1.6, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (t === TILE.LEAVES) {
      ctx.fillStyle = this.applyLight('#3e8e41', light);
      ctx.beginPath(); ctx.arc(px + 8, py + 8, 8, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (t === TILE.CACTUS) { ctx.fillStyle = this.applyLight('#4a8a3a', light); ctx.fillRect(px + 4, py, 8, TS + 1); return; }
    if (t === TILE.MUSHROOM) {
      ctx.fillStyle = this.applyLight('#d8c0a0', light); ctx.fillRect(px + 6, py + 8, 3, 6);
      ctx.fillStyle = this.applyLight('#e05a5a', light); ctx.beginPath(); ctx.arc(px + 7.5, py + 8, 5, Math.PI, 0); ctx.fill();
      return;
    }
    // stations & furniture: draw box with detail
    ctx.fillRect(px + 1, py + 2, TS - 2, TS - 2);
    if (d.station === 'furnace') { ctx.fillStyle = '#ff8030'; ctx.fillRect(px + 4, py + 8, TS - 8, 5); }
    if (d.station === 'anvil') { ctx.fillStyle = this.applyLight('#33333a', light); ctx.fillRect(px + 2, py + 4, TS - 4, 4); }
    if (d.container) { ctx.fillStyle = this.applyLight('#8a5a20', light); ctx.fillRect(px + 1, py + 7, TS - 2, 2); }
    if (d.door) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(px + 3, py, 2, TS); }
    return;
  }

  // Solid block
  ctx.fillRect(px, py, TS + 1, TS + 1);
  // grass top / jungle top
  if (d.top) {
    ctx.fillStyle = this.applyLight(d.top, light);
    ctx.fillRect(px, py, TS + 1, 4);
    // little blades
    if ((tx + ty) % 3 === 0 && world.getTile(tx, ty - 1) === TILE.AIR) {
      ctx.fillRect(px + 3, py - 3, 2, 3);
      ctx.fillRect(px + 9, py - 2, 2, 2);
    }
  }
  // ore speckles
  if (d.ore) {
    ctx.fillStyle = this.applyLight(d.ore, light);
    const r = (tx * 7 + ty * 13) % 5;
    ctx.fillRect(px + 3 + r, py + 4, 3, 3);
    ctx.fillRect(px + 9, py + 9 - (r % 3), 3, 3);
    ctx.fillRect(px + 5, py + 10, 2, 2);
  }
  // subtle inner shading for depth
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.fillRect(px, py + TS - 3, TS + 1, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(px, py, TS + 1, 2);
};

Game.prototype.drawHover = function (ctx) {
  if (!this.hoverTile) return;
  const { tx, ty } = this.hoverTile;
  const px = Math.floor(tx * TS - this.camX), py = Math.floor(ty * TS - this.camY);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TS, TS);
};

Game.prototype.drawPlayer = function (ctx) {
  const p = this.player;
  if (p.dead) return;
  const px = Math.floor(p.x - this.camX), py = Math.floor(p.y - this.camY);
  const light = this.lighting.getLight(Math.floor(p.cx / TS), Math.floor(p.cy / TS));
  const lf = Math.max(0.35, (light[0] + light[1] + light[2]) / 3);
  ctx.save();
  if (p.invuln > 0 && Math.floor(this.frameCount / 4) % 2) ctx.globalAlpha = 0.5;

  const cx = px + p.w / 2;
  const shade = (col) => this.applyLight(col, [lf, lf, lf]);

  // legs (animated)
  const legSwing = Math.sin(p.runAnim) * 5 * (Math.abs(p.vx) > 0.5 ? 1 : 0);
  ctx.fillStyle = shade('#3a4a8a');
  ctx.fillRect(px + 3, py + 28, 6, 14 + legSwing * 0);
  ctx.fillRect(px + p.w - 9, py + 28, 6, 14);
  // shoes
  ctx.fillStyle = shade('#5a3a20');
  ctx.fillRect(px + 2 + legSwing, py + 40, 8, 4);
  ctx.fillRect(px + p.w - 10 - legSwing, py + 40, 8, 4);
  // body
  ctx.fillStyle = shade(this.inventory.armor.body ? ItemData[this.inventory.armor.body.item].color : '#3a6ec8');
  ctx.fillRect(px + 2, py + 14, p.w - 4, 16);
  // head
  ctx.fillStyle = shade('#e8c090');
  ctx.fillRect(px + 4, py + 2, p.w - 8, 12);
  // hair / helmet
  ctx.fillStyle = shade(this.inventory.armor.head ? ItemData[this.inventory.armor.head.item].color : '#6a3a20');
  ctx.fillRect(px + 3, py, p.w - 6, 6);
  ctx.fillRect(px + (p.facing > 0 ? p.w - 6 : 3), py + 2, 3, 6);
  // eyes
  ctx.fillStyle = '#222';
  ctx.fillRect(px + (p.facing > 0 ? 11 : 6), py + 7, 2, 3);

  // held item / swing
  this.drawHeldItem(ctx, px, py, lf);

  ctx.restore();

  // health bar above if hurt
  if (p.hp < p.maxHp) {
    const bw = 34;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(cx - bw/2, py - 8, bw, 4);
    ctx.fillStyle = '#4caf50'; ctx.fillRect(cx - bw/2, py - 8, bw * (p.hp / p.maxHp), 4);
  }
};

Game.prototype.drawHeldItem = function (ctx, px, py, lf) {
  const p = this.player;
  const stack = this.inventory.selectedStack();
  if (!stack) return;
  const data = ItemData[stack.item];
  if (data.type !== 'weapon' && data.type !== 'tool') return;

  const swing = p.swingTime / 12;
  const dir = p.facing;
  ctx.save();
  const handX = px + (dir > 0 ? p.w - 2 : 2);
  const handY = py + 18;
  ctx.translate(handX, handY);
  ctx.scale(dir, 1);
  // swing rotation
  const angle = swing > 0 ? (-1.2 + (1 - swing) * 2.0) : -0.5;
  ctx.rotate(angle);
  ctx.fillStyle = this.applyLight(data.color, [lf, lf, lf]);
  if (data.type === 'tool' || data.wtype === 'melee') {
    // draw a sword/tool shape
    ctx.fillRect(0, -3, 20, 5);
    ctx.fillStyle = '#5a3a20';
    ctx.fillRect(-4, -2, 5, 3);
  } else if (data.wtype === 'bow') {
    ctx.strokeStyle = this.applyLight(data.color, [lf, lf, lf]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 12, -1, 1); ctx.stroke();
  } else {
    ctx.fillRect(0, -2, 16, 4);
  }
  ctx.restore();
};

Game.prototype.drawEnemies = function (ctx) {
  for (const e of this.enemies) {
    const px = Math.floor(e.x - this.camX), py = Math.floor(e.y - this.camY);
    if (px < -120 || px > this.vw + 120 || py < -120 || py > this.vh + 120) continue;
    const light = this.lighting.getLight(Math.floor(e.cx / TS), Math.floor(e.cy / TS));
    const lf = Math.max(0.3, (light[0] + light[1] + light[2]) / 3);
    let col = e.hitFlash > 0 ? '#ffffff' : this.applyLight(e.data.color, [lf, lf, lf]);
    ctx.fillStyle = col;

    if (e.type === 'slime' || e.type === 'green_slime' || e.type === 'cave_slime') {
      const squash = e.onGround ? 1 : 1.1;
      ctx.beginPath();
      ctx.ellipse(px + e.w/2, py + e.h/2, e.w/2, e.h/2 * squash, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(px + e.w*0.3, py + e.h*0.35, 3, 4); ctx.fillRect(px + e.w*0.6, py + e.h*0.35, 3, 4);
    } else if (e.flying) {
      // body
      ctx.beginPath(); ctx.ellipse(px + e.w/2, py + e.h/2, e.w/2, e.h/2, 0, 0, Math.PI * 2); ctx.fill();
      // wings
      const wf = Math.sin(e.wingPhase) * 6;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(px, py + e.h/2); ctx.lineTo(px - 8, py + e.h/2 - 8 - wf); ctx.lineTo(px - 4, py + e.h/2 + 4); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(px + e.w, py + e.h/2); ctx.lineTo(px + e.w + 8, py + e.h/2 - 8 - wf); ctx.lineTo(px + e.w + 4, py + e.h/2 + 4); ctx.fill();
      if (e.type === 'demon_eye' || e.boss) {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + e.w/2, py + e.h/2, e.w*0.22, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#c02020'; ctx.beginPath(); ctx.arc(px + e.w/2 + e.facing*3, py + e.h/2, e.w*0.1, 0, Math.PI*2); ctx.fill();
      }
    } else {
      // humanoid (zombie/skeleton)
      ctx.fillRect(px + 2, py + e.h*0.3, e.w - 4, e.h*0.5);
      ctx.fillRect(px + 4, py, e.w - 8, e.h*0.32);
      ctx.fillStyle = '#c02020'; ctx.fillRect(px + (e.facing>0? e.w-9:5), py + e.h*0.12, 3, 3);
    }

    // boss HP bar
    if (e.boss) {
      const bw = this.vw * 0.5;
      const bx = (this.vw - bw) / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx, this.vh - 40, bw, 16);
      ctx.fillStyle = '#c0304a'; ctx.fillRect(bx, this.vh - 40, bw * (e.hp / e.maxHp), 16);
      ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(e.data.name + '  ' + Math.max(0, Math.ceil(e.hp)) + '/' + e.maxHp, this.vw/2, this.vh - 28);
      ctx.textAlign = 'left';
    } else if (e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(px, py - 6, e.w, 3);
      ctx.fillStyle = '#e04040'; ctx.fillRect(px, py - 6, e.w * (e.hp / e.maxHp), 3);
    }
  }
};

Game.prototype.drawProjectiles = function (ctx) {
  for (const pr of this.projectiles) {
    const px = pr.cx - this.camX, py = pr.cy - this.camY;
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = pr.color;
    if (pr.kind === 'arrow') {
      ctx.rotate(Math.atan2(pr.vy, pr.vx));
      ctx.fillRect(-6, -1.5, 12, 3);
      ctx.fillStyle = '#ccc'; ctx.fillRect(4, -2, 3, 4);
    } else if (pr.kind === 'magic') {
      ctx.shadowBlur = 8; ctx.shadowColor = pr.color;
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.rotate(this.frameCount * 0.4);
      ctx.fillRect(-4, -4, 8, 8);
    }
    ctx.restore();
  }
};

Game.prototype.drawDrops = function (ctx) {
  for (const d of this.drops) {
    const bob = Math.sin(d.bob) * 3;
    const px = d.x - this.camX, py = d.y - this.camY + bob;
    const data = ItemData[d.item];
    const light = this.lighting.getLight(Math.floor(d.cx / TS), Math.floor(d.cy / TS));
    const lf = Math.max(0.4, (light[0]+light[1]+light[2])/3);
    ctx.fillStyle = this.applyLight(data.color || '#fff', [lf, lf, lf]);
    ctx.fillRect(px, py, 12, 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.strokeRect(px, py, 12, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(px+1, py+1, 4, 2);
  }
};

Game.prototype.drawParticles = function (ctx) {
  for (const pt of this.particles) {
    ctx.globalAlpha = Utils.clamp(pt.life / 30, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - this.camX - 1.5, pt.y - this.camY - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
};

Game.prototype.drawDamageNumbers = function (ctx) {
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  for (const dn of this.damageNumbers) {
    ctx.globalAlpha = Utils.clamp(dn.life / 40, 0, 1);
    ctx.fillStyle = dn.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
    ctx.strokeText(dn.val, dn.x - this.camX, dn.y - this.camY);
    ctx.fillText(dn.val, dn.x - this.camX, dn.y - this.camY);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
};

Game.prototype.drawMinimap = function () {
  const ctx = this.mmCtx;
  const mw = this.minimap.width, mh = this.minimap.height;
  ctx.clearRect(0, 0, mw, mh);
  const world = this.world;
  const scale = 2; // world tiles per pixel
  const p = this.player;
  const cx = Math.floor(p.cx / TS), cy = Math.floor(p.cy / TS);
  const halfW = Math.floor(mw / 2) * scale, halfH = Math.floor(mh / 2) * scale;
  for (let my = 0; my < mh; my++) {
    for (let mx = 0; mx < mw; mx++) {
      const wx = cx - halfW + mx * scale;
      const wy = cy - halfH + my * scale;
      if (!world.inBounds(wx, wy)) continue;
      const t = world.getTile(wx, wy);
      const li = world.liquidType[world.idx(wx, wy)];
      let col;
      if (li === 1 && world.liquid[world.idx(wx,wy)] > 30) col = '#2a5ea8';
      else if (li === 2 && world.liquid[world.idx(wx,wy)] > 30) col = '#e8501a';
      else if (t === TILE.AIR) col = world.getWall(wx, wy) ? '#2a2420' : null;
      else { const d = TileData[t]; col = d ? (d.top || d.color) : null; }
      if (col) { ctx.fillStyle = col; ctx.fillRect(mx, my, 1, 1); }
    }
  }
  // player marker
  ctx.fillStyle = '#ffdd55';
  ctx.fillRect(Math.floor(mw/2) - 1, Math.floor(mh/2) - 1, 3, 3);
  // enemies
  ctx.fillStyle = '#ff4444';
  for (const e of this.enemies) {
    const mx = Math.floor((e.cx/TS - cx) / scale + mw/2);
    const my = Math.floor((e.cy/TS - cy) / scale + mh/2);
    if (mx >= 0 && mx < mw && my >= 0 && my < mh) ctx.fillRect(mx, my, 2, 2);
  }
};
