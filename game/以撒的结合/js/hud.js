'use strict';

// ---------- HUD ----------
const HUD = {
  draw(ctx, game) {
    const p = game.player;
    // ----- hearts (top-left) -----
    let hx = 12, hy = 14;
    const containers = p.maxHearts;
    const redHalves = p.hearts;
    let drawn = 0;
    // red heart containers
    for (let i = 0; i < containers; i++) {
      const filled = redHalves - i * 2;
      let type = 'empty';
      if (filled >= 2) type = 'full';
      else if (filled === 1) type = 'half';
      this._heartIcon(ctx, hx + (drawn % 6) * 20, hy + Math.floor(drawn / 6) * 18, type, 'red');
      drawn++;
    }
    // soul/black hearts
    let soulLeft = p.soulHearts;
    let blackLeft = p.blackHearts;
    let soulRed = soulLeft - blackLeft; // regular soul half count
    // draw soul first then black (approx order)
    const soulUnits = Math.ceil(soulRed / 2);
    for (let i = 0; i < soulUnits; i++) {
      const filled = soulRed - i * 2;
      this._heartIcon(ctx, hx + (drawn % 6) * 20, hy + Math.floor(drawn / 6) * 18, filled >= 2 ? 'full' : 'half', 'soul');
      drawn++;
    }
    const blackUnits = Math.ceil(blackLeft / 2);
    for (let i = 0; i < blackUnits; i++) {
      const filled = blackLeft - i * 2;
      this._heartIcon(ctx, hx + (drawn % 6) * 20, hy + Math.floor(drawn / 6) * 18, filled >= 2 ? 'full' : 'half', 'black');
      drawn++;
    }

    // ----- resources (below hearts) -----
    const ry = hy + Math.floor(drawn / 6) * 18 + 22;
    ctx.font = 'bold 13px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    Sprites.drawCoin(ctx, 18, ry, 'penny'); ctx.fillStyle = '#e8d9b5'; ctx.fillText('' + p.coins, 28, ry);
    Sprites.drawBomb(ctx, 66, ry - 1); ctx.fillStyle = '#e8d9b5'; ctx.fillText('' + p.bombs, 76, ry);
    Sprites.drawKey(ctx, 112, ry); ctx.fillStyle = '#e8d9b5'; ctx.fillText('' + p.keys, 122, ry);

    // ----- active item (top-left, under resources) -----
    if (p.activeItem) {
      const it = ITEMS[p.activeItem];
      const ax = 16, ay = ry + 18;
      ctx.fillStyle = '#1a140e'; roundRect(ctx, ax, ay, 34, 34, 4); ctx.fill();
      ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2; ctx.stroke();
      // charge fill
      const pct = p.activeMaxCharge ? p.activeCharge / p.activeMaxCharge : 1;
      ctx.fillStyle = 'rgba(90,160,220,0.35)';
      ctx.fillRect(ax, ay + 34 * (1 - pct), 34, 34 * pct);
      // icon
      ctx.fillStyle = it.color || '#c0c0c0';
      ctx.beginPath(); ctx.arc(ax + 17, ay + 17, 9, 0, TAU); ctx.fill();
      // charge pips
      ctx.fillStyle = pct >= 1 ? '#ffe080' : '#6a90b0';
      ctx.font = '9px monospace'; ctx.textAlign = 'center';
      ctx.fillText('Q', ax + 17, ay + 42);
    }

    // ----- consumable (pill/card) -----
    if (p.consumable) {
      const cx = 58, cy = ry + 35;
      if (p.consumable.type === 'pill') Sprites.drawPill(ctx, cx, cy, '#e8e8e8', '#d04040');
      else Sprites.drawCard(ctx, cx, cy);
      ctx.fillStyle = '#8a7658'; ctx.font = '9px monospace'; ctx.textAlign = 'center'; ctx.fillText('R', cx, cy + 14);
    }

    // ----- passive items list (top-right small icons) -----
    let ix = 700, iy = 14;
    ctx.textAlign = 'right';
    let col = 0, rowc = 0;
    for (const key of p.items) {
      const it = ITEMS[key]; if (!it) continue;
      const px = 700 - (col * 16), py = 14 + rowc * 16;
      ctx.fillStyle = it.color || '#c0c0c0';
      ctx.beginPath(); ctx.arc(px, py + 5, 5, 0, TAU); ctx.fill();
      col++; if (col >= 6) { col = 0; rowc++; }
    }

    // ----- floor / stats (bottom-left) -----
    ctx.textAlign = 'left'; ctx.font = '11px monospace'; ctx.fillStyle = '#b0a080';
    const st = `DMG ${p.getDamage().toFixed(1)}  TEARS ${tearsStat(p.getFireDelay()).toFixed(1)}  SPD ${p.getSpeed().toFixed(1)}  RNG ${p.getRange().toFixed(1)}  LUCK ${p.stats.luck}`;
    ctx.fillText(st, 12, 528);
    ctx.fillStyle = '#d9c089'; ctx.font = 'bold 12px monospace';
    ctx.fillText(`${game.floor.theme.name}  L${game.floorNum}`, 12, 512);

    // ----- minimap (top-right) -----
    this._minimap(ctx, game);

    // toast
    if (game.toastMsg && game.toastTimer > 0) {
      ctx.globalAlpha = clamp(game.toastTimer / 30, 0, 1);
      ctx.fillStyle = '#000a'; ctx.fillRect(210, 500, 300, 24);
      ctx.fillStyle = '#e8d9b5'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
      ctx.fillText(game.toastMsg, 360, 514);
      ctx.globalAlpha = 1;
    }
  },

  _heartIcon(ctx, x, y, type, color) {
    // background empty container
    if (type === 'empty' && color === 'red') {
      Sprites.drawHeart(ctx, x + 8, y + 8, 'red', 1);
      ctx.fillStyle = 'rgba(20,10,10,0.7)';
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 13); ctx.bezierCurveTo(x + 2, y + 6, x + 3, y + 1, x + 8, y + 5);
      ctx.bezierCurveTo(x + 13, y + 1, x + 14, y + 6, x + 8, y + 13); ctx.fill();
      return;
    }
    let t = color === 'soul' ? 'soul' : (color === 'black' ? 'black' : 'red');
    ctx.save();
    if (type === 'half') {
      // clip left half
      ctx.beginPath(); ctx.rect(x, y, 8, 16); ctx.clip();
    }
    Sprites.drawHeart(ctx, x + 8, y + 8, t, 1);
    ctx.restore();
    if (type === 'half') {
      // draw empty right half for red
      if (color === 'red') {
        ctx.save(); ctx.beginPath(); ctx.rect(x + 8, y, 8, 16); ctx.clip();
        ctx.fillStyle = 'rgba(20,10,10,0.7)';
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 13); ctx.bezierCurveTo(x + 2, y + 6, x + 3, y + 1, x + 8, y + 5);
        ctx.bezierCurveTo(x + 13, y + 1, x + 14, y + 6, x + 8, y + 13); ctx.fill();
        ctx.restore();
      }
    }
  },

  _minimap(ctx, game) {
    const floor = game.floor;
    const cell = 12, gap = 2;
    const mmW = 90, mmH = 90;
    const ox = 720 - mmW - 8, oy = 40;
    // find bounds of explored rooms
    let minX = 99, minY = 99, maxX = -99, maxY = -99;
    for (const r of Object.values(floor.grid)) {
      if (!r.explored && !r.visited) continue;
      minX = Math.min(minX, r.gx); maxX = Math.max(maxX, r.gx);
      minY = Math.min(minY, r.gy); maxY = Math.max(maxY, r.gy);
    }
    if (minX > maxX) return;
    // center on current room
    const cur = game.room;
    const cxr = cur.gx, cyr = cur.gy;
    const centerX = ox + mmW / 2, centerY = oy + mmH / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, ox - 4, oy - 4, mmW + 8, mmH + 8, 4); ctx.fill();
    for (const r of Object.values(floor.grid)) {
      if (!r.explored && !r.visited) continue;
      const rx = centerX + (r.gx - cxr) * (cell + gap) - cell / 2;
      const ry = centerY + (r.gy - cyr) * (cell + gap) - cell / 2;
      if (rx < ox - cell || rx > ox + mmW || ry < oy - cell || ry > oy + mmH) continue;
      let col = r.visited ? '#8a7a5a' : '#4a3f2e';
      if (r === cur) col = '#e8d9b5';
      ctx.fillStyle = col;
      roundRect(ctx, rx, ry, cell, cell, 2); ctx.fill();
      // icon
      const icons = { boss: '☠', treasure: '★', shop: '$', devil: 'D', angel: 'A', secret: '?', miniboss: '◆', arcade: '¤', sacrifice: '†' };
      if (icons[r.type] && (r.visited || r.type === 'boss' || r.type === 'treasure' || r.type === 'shop')) {
        ctx.fillStyle = r === cur ? '#1a1008' : (r.type === 'boss' ? '#c04040' : (r.type === 'treasure' ? '#e0c040' : '#c0b090'));
        ctx.font = '9px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(icons[r.type], rx + cell / 2, ry + cell / 2 + 0.5);
      }
    }
    ctx.restore();
  },

  // Full-screen map (Tab)
  drawFullMap(ctx, game) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, 720, 540);
    const floor = game.floor;
    const cell = 26, gap = 4;
    const cur = game.room;
    const centerX = 360, centerY = 270;
    ctx.fillStyle = '#d9c089'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${floor.theme.name} — 第 ${game.floorNum} 层`, 360, 40);
    for (const r of Object.values(floor.grid)) {
      if (!r.explored && !r.visited && r.type !== 'boss') continue;
      const rx = centerX + (r.gx - cur.gx) * (cell + gap) - cell / 2;
      const ry = centerY + (r.gy - cur.gy) * (cell + gap) - cell / 2;
      let col = r.visited ? '#8a7a5a' : '#4a3f2e';
      if (r === cur) col = '#e8d9b5';
      ctx.fillStyle = col; roundRect(ctx, rx, ry, cell, cell, 3); ctx.fill();
      const icons = { boss: '☠', treasure: '★', shop: '$', devil: 'D', angel: 'A', secret: '?', miniboss: '◆', arcade: '¤', sacrifice: '†', start: '⌂' };
      if (icons[r.type]) {
        ctx.fillStyle = r === cur ? '#1a1008' : '#1a1008';
        ctx.font = '14px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(icons[r.type], rx + cell / 2, ry + cell / 2);
      }
    }
    ctx.fillStyle = '#8a7658'; ctx.font = '12px monospace'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('松开 Tab 关闭地图', 360, 510);
  }
};
