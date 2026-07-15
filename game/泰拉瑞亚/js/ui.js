// ============ UI: HUD, hotbar, inventory panel, crafting, save/load ============

Game.prototype.updateHUD = function () {
  this.updateHearts();
  this.updateHotbar();
  this.updateClock();
};

Game.prototype.updateHearts = function () {
  const p = this.player;
  const heartsEl = document.getElementById('hearts');
  const manaEl = document.getElementById('mana');
  // hearts: each = 20 hp
  const totalHearts = Math.ceil(p.maxHp / 20);
  const fullHearts = p.hp / 20;
  let html = '';
  for (let i = 0; i < totalHearts; i++) {
    const filled = i < Math.floor(fullHearts);
    const partial = !filled && i < fullHearts;
    html += `<span class="heart ${filled || partial ? '' : 'empty'}" title="${Math.ceil(p.hp)}/${p.maxHp}"></span>`;
  }
  heartsEl.innerHTML = html;
  // mana stars: each = 20 mp
  const totalStars = Math.ceil(p.maxMp / 20);
  const fullStars = p.mp / 20;
  let mhtml = '';
  for (let i = 0; i < totalStars; i++) {
    mhtml += `<span class="star ${i < Math.ceil(fullStars) ? '' : 'empty'}"></span>`;
  }
  manaEl.innerHTML = mhtml;
};

Game.prototype.updateClock = function () {
  const t = this.dayTime / DAY_LENGTH;
  // Terraria: 4:30 AM day start. Map t to 24h loosely.
  let hours = ((t * 24) + 4.5) % 24;
  const hh = Math.floor(hours);
  const mm = Math.floor((hours - hh) * 60);
  const period = this.getSunLevel() > 0.4 ? '☀ 白天' : '🌙 夜晚';
  document.getElementById('clock').textContent =
    `${period}  ${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`;
};

Game.prototype.drawItemIcon = function (canvas, item, size) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const data = ItemData[item];
  if (!data) return;
  const col = data.color || '#aaa';
  ctx.fillStyle = col;
  const type = data.type;
  const m = size * 0.15;
  if (type === 'tool' || (type === 'weapon' && data.wtype === 'melee')) {
    // diagonal blade
    ctx.save(); ctx.translate(size/2, size/2); ctx.rotate(-Math.PI/4);
    ctx.fillRect(-2, -size*0.32, 4, size*0.55);
    ctx.fillStyle = '#5a3a20'; ctx.fillRect(-3, size*0.15, 6, size*0.16);
    ctx.restore();
  } else if (type === 'weapon' && data.wtype === 'bow') {
    ctx.strokeStyle = col; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(size*0.35, size/2, size*0.32, -1, 1); ctx.stroke();
    ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(size*0.55, size*0.2); ctx.lineTo(size*0.55, size*0.8); ctx.stroke();
  } else if (type === 'block') {
    ctx.fillRect(m, m, size - 2*m, size - 2*m);
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(m, m, size - 2*m, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(m, size - m - 3, size - 2*m, 3);
  } else if (type === 'consumable') {
    // potion bottle
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(size/2, size*0.6, size*0.28, 0, Math.PI*2); ctx.fill();
    ctx.fillRect(size*0.42, size*0.2, size*0.16, size*0.3);
    ctx.fillStyle = '#5a3a20'; ctx.fillRect(size*0.4, size*0.15, size*0.2, size*0.08);
  } else if (type === 'armor' || type === 'accessory') {
    ctx.fillRect(m*1.5, m*1.5, size - 3*m, size - 3*m);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(m*1.5, m*1.5, size-3*m, 3);
  } else if (type === 'ammo') {
    ctx.save(); ctx.translate(size/2, size/2); ctx.rotate(Math.PI/4);
    ctx.fillRect(-size*0.3, -1.5, size*0.6, 3);
    ctx.fillStyle = '#ccc'; ctx.fillRect(size*0.2, -3, 4, 6);
    ctx.restore();
  } else {
    // material: rounded chunk
    ctx.beginPath(); ctx.arc(size/2, size/2, size*0.3, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(size*0.4, size*0.4, size*0.1, 0, Math.PI*2); ctx.fill();
  }
};

Game.prototype.updateHotbar = function () {
  const bar = document.getElementById('hotbar');
  if (!this._hotbarBuilt) {
    bar.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.i = i;
      const cv = document.createElement('canvas');
      cv.width = 34; cv.height = 34; cv.className = 'icon';
      const cnt = document.createElement('span'); cnt.className = 'count';
      const kn = document.createElement('span'); kn.className = 'keynum';
      kn.textContent = (i + 1) % 10;
      slot.appendChild(kn); slot.appendChild(cv); slot.appendChild(cnt);
      slot.onclick = () => { this.inventory.selected = i; this.updateHotbar(); };
      slot.onmouseenter = (e) => this.showTooltip(this.inventory.slots[i], e);
      slot.onmouseleave = () => this.hideTooltip();
      bar.appendChild(slot);
    }
    this._hotbarBuilt = true;
  }
  const slots = bar.children;
  for (let i = 0; i < 10; i++) {
    const el = slots[i];
    el.classList.toggle('active', i === this.inventory.selected);
    const s = this.inventory.slots[i];
    const cv = el.querySelector('.icon');
    const cnt = el.querySelector('.count');
    if (s) {
      this.drawItemIcon(cv, s.item, 34);
      cnt.textContent = s.count > 1 ? s.count : '';
    } else {
      cv.getContext('2d').clearRect(0, 0, 34, 34);
      cnt.textContent = '';
    }
  }
};

Game.prototype.showTooltip = function (stack, e) {
  const tt = document.getElementById('tooltip');
  if (!stack) { tt.classList.add('hidden'); return; }
  const d = ItemData[stack.item];
  let html = `<div class="tt-name" style="color:${d.color}">${d.name}</div>`;
  const lines = [];
  if (d.type === 'tool') lines.push(`工具 · ${d.tool === 'pick' ? '镐' : d.tool === 'axe' ? '斧' : '锤'}`);
  if (d.dmg) lines.push(`伤害 ${d.dmg}`);
  if (d.power) lines.push(`力量 ${d.power}%`);
  if (d.defense) lines.push(`防御 +${d.defense}`);
  if (d.heal) lines.push(`恢复 ${d.heal} 生命`);
  if (d.mana && d.type==='consumable') lines.push(`恢复 ${d.mana} 魔力`);
  if (d.type === 'weapon' && d.mana) lines.push(`消耗 ${d.mana} 魔力`);
  if (d.desc) lines.push(`<span class="tt-desc">${d.desc}</span>`);
  html += lines.map(l => `<div>${l}</div>`).join('');
  tt.innerHTML = html;
  tt.classList.remove('hidden');
  const r = e.target.getBoundingClientRect();
  tt.style.left = (r.left) + 'px';
  tt.style.top = (r.bottom + 6) + 'px';
};
Game.prototype.hideTooltip = function () { document.getElementById('tooltip').classList.add('hidden'); };

// ---------------- Full inventory panel ----------------
Game.prototype.updateInventoryUI = function () {
  const panel = document.getElementById('inventory-panel');
  panel.classList.toggle('hidden', !this.showInventory);
  if (!this.showInventory) return;

  const grid = document.getElementById('inventory-grid');
  grid.innerHTML = '';
  // if chest open, show chest row label + chest slots at top
  const startSlots = [];
  // player inventory 50 slots
  for (let i = 0; i < this.inventory.size; i++) {
    const slot = this.makeInvSlot(i);
    grid.appendChild(slot);
  }

  // chest section
  let chestSection = document.getElementById('chest-section');
  if (this.openChest) {
    if (!chestSection) {
      chestSection = document.createElement('div');
      chestSection.id = 'chest-section';
      chestSection.style.marginTop = '10px';
      panel.appendChild(chestSection);
    }
    this.renderChest(chestSection);
    chestSection.style.display = '';
  } else if (chestSection) {
    chestSection.style.display = 'none';
  }

  this.updateCrafting();
};

Game.prototype.makeInvSlot = function (i) {
  const slot = document.createElement('div');
  slot.className = 'slot';
  const cv = document.createElement('canvas'); cv.width = 34; cv.height = 34; cv.className = 'icon';
  const cnt = document.createElement('span'); cnt.className = 'count';
  slot.appendChild(cv); slot.appendChild(cnt);
  const s = this.inventory.slots[i];
  if (s) { this.drawItemIcon(cv, s.item, 34); cnt.textContent = s.count > 1 ? s.count : ''; }
  slot.onmouseenter = (e) => this.showTooltip(this.inventory.slots[i], e);
  slot.onmouseleave = () => this.hideTooltip();
  slot.onclick = (e) => this.handleSlotClick(i, e.shiftKey);
  slot.oncontextmenu = (e) => { e.preventDefault(); this.handleSlotRight(i); };
  return slot;
};

Game.prototype.handleSlotClick = function (i, shift) {
  const s = this.inventory.slots[i];
  // if chest open + shift: move to/from chest
  if (this.openChest && shift && s) {
    this.moveToChest(i);
    this.updateInventoryUI();
    return;
  }
  // equip armor/accessory on shift-click
  if (shift && s) {
    const d = ItemData[s.item];
    if (d.type === 'armor') { this.equipArmor(i); this.updateInventoryUI(); return; }
    if (d.type === 'accessory') { this.equipAccessory(i); this.updateInventoryUI(); return; }
    if (d.type === 'consumable') { this.inventory.selected = i; this.useConsumable(); this.updateInventoryUI(); return; }
  }
  // pick up / drop with cursor
  if (this._cursorStack) {
    const cur = this._cursorStack;
    if (!s) { this.inventory.slots[i] = cur; this._cursorStack = null; }
    else if (s.item === cur.item) {
      const max = ItemData[s.item].max || 999;
      const move = Math.min(max - s.count, cur.count);
      s.count += move; cur.count -= move;
      if (cur.count <= 0) this._cursorStack = null;
    } else { this.inventory.slots[i] = cur; this._cursorStack = s; }
  } else if (s) {
    this._cursorStack = s; this.inventory.slots[i] = null;
  }
  this.updateCursorGhost();
  this.updateInventoryUI();
  this.updateHotbar();
};

Game.prototype.handleSlotRight = function (i) {
  // split half or take one
  const s = this.inventory.slots[i];
  if (!s) return;
  if (!this._cursorStack) {
    const half = Math.ceil(s.count / 2);
    this._cursorStack = { item: s.item, count: half };
    s.count -= half; if (s.count <= 0) this.inventory.slots[i] = null;
  } else if (this._cursorStack.item === s.item) {
    s.count++; this._cursorStack.count--;
    if (this._cursorStack.count <= 0) this._cursorStack = null;
  }
  this.updateCursorGhost();
  this.updateInventoryUI();
  this.updateHotbar();
};

Game.prototype.updateCursorGhost = function () {
  let g = document.getElementById('cursor-ghost');
  if (!this._cursorStack) { if (g) g.remove(); return; }
  if (!g) {
    g = document.createElement('canvas');
    g.id = 'cursor-ghost'; g.className = 'drag-ghost'; g.width = 40; g.height = 40;
    document.getElementById('game-container').appendChild(g);
    document.addEventListener('mousemove', (e) => {
      const gg = document.getElementById('cursor-ghost');
      if (gg) { gg.style.left = (e.clientX + 8) + 'px'; gg.style.top = (e.clientY + 8) + 'px'; }
    });
  }
  this.drawItemIcon(g, this._cursorStack.item, 40);
};

Game.prototype.equipArmor = function (i) {
  const s = this.inventory.slots[i];
  const slot = ItemData[s.item].slot;
  const cur = this.inventory.armor[slot];
  this.inventory.armor[slot] = s;
  this.inventory.slots[i] = cur || null;
  this.recomputeStats();
  showMsg('装备: ' + ItemData[s.item].name, '#88ff88');
};
Game.prototype.equipAccessory = function (i) {
  const s = this.inventory.slots[i];
  const free = this.inventory.accessories.findIndex(a => !a);
  const idx = free >= 0 ? free : 0;
  const cur = this.inventory.accessories[idx];
  this.inventory.accessories[idx] = s;
  this.inventory.slots[i] = cur || null;
  this.recomputeStats();
  showMsg('装备: ' + ItemData[s.item].name, '#88ff88');
};

// ---------------- Chest ----------------
Game.prototype.renderChest = function (container) {
  container.innerHTML = '<h3 style="color:#ffdd55;font-size:14px;margin-bottom:6px;">宝箱 (Shift点击存取)</h3>';
  const grid = document.createElement('div');
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = 'repeat(10, 46px)';
  grid.style.gap = '4px';
  const items = this.world.chests[this.openChest.key];
  for (let i = 0; i < 20; i++) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const cv = document.createElement('canvas'); cv.width = 34; cv.height = 34; cv.className = 'icon';
    const cnt = document.createElement('span'); cnt.className = 'count';
    slot.appendChild(cv); slot.appendChild(cnt);
    const it = items[i];
    if (it) { this.drawItemIcon(cv, it.item, 34); cnt.textContent = it.count > 1 ? it.count : ''; }
    slot.onclick = () => { this.takeFromChest(i); this.updateInventoryUI(); };
    slot.onmouseenter = (e) => this.showTooltip(items[i], e);
    slot.onmouseleave = () => this.hideTooltip();
    grid.appendChild(slot);
  }
  container.appendChild(grid);
};

Game.prototype.moveToChest = function (invIdx) {
  const s = this.inventory.slots[invIdx];
  if (!s) return;
  const items = this.world.chests[this.openChest.key];
  // stack
  for (const it of items) {
    if (it.item === s.item) {
      const max = ItemData[s.item].max || 999;
      const move = Math.min(max - it.count, s.count);
      it.count += move; s.count -= move;
    }
  }
  if (s.count > 0 && items.length < 20) { items.push({ item: s.item, count: s.count }); s.count = 0; }
  if (s.count <= 0) this.inventory.slots[invIdx] = null;
};

Game.prototype.takeFromChest = function (chestIdx) {
  const items = this.world.chests[this.openChest.key];
  const it = items[chestIdx];
  if (!it) return;
  const added = this.inventory.add(it.item, it.count);
  it.count -= added;
  if (it.count <= 0) items.splice(chestIdx, 1);
};

// ---------------- Crafting UI ----------------
Game.prototype.getNearbyStations = function () {
  const stations = new Set();
  const p = this.player;
  const px = Math.floor(p.cx / TS), py = Math.floor(p.cy / TS);
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -5; dx <= 5; dx++) {
      const t = this.world.getTile(px + dx, py + dy);
      const d = TileData[t];
      if (d && d.station) stations.add(d.station);
    }
  return stations;
};

Game.prototype.updateCrafting = function () {
  const list = document.getElementById('crafting-list');
  const stations = this.getNearbyStations();
  const recipes = this.crafting.available(stations);
  list.innerHTML = '';
  const stationName = { workbench: '工作台', furnace: '熔炉', anvil: '铁砧' };
  let statusText = '附近: ' + (stations.size ? [...stations].map(s => stationName[s]).join(', ') : '无（仅徒手配方）');
  const status = document.createElement('div');
  status.style.cssText = 'font-size:11px;color:#88aa88;margin-bottom:6px;';
  status.textContent = statusText;
  list.appendChild(status);

  for (const r of recipes) {
    const can = this.crafting.canCraft(r);
    const item = document.createElement('div');
    item.className = 'craft-item' + (can ? '' : ' locked');
    const cv = document.createElement('canvas'); cv.width = 28; cv.height = 28; cv.className = 'icon';
    this.drawItemIcon(cv, r.out, 28);
    const info = document.createElement('div'); info.style.flex = '1';
    const nm = document.createElement('div'); nm.className = 'cname';
    nm.textContent = ItemData[r.out].name + (r.n > 1 ? ' x' + r.n : '');
    const req = document.createElement('div'); req.className = 'creq';
    req.innerHTML = Object.entries(r.req).map(([it, n]) => {
      const have = this.inventory.count(it);
      const color = have >= n ? '#8f8' : '#f88';
      return `<span style="color:${color}">${ItemData[it].name} ${have}/${n}</span>`;
    }).join(', ');
    info.appendChild(nm); info.appendChild(req);
    item.appendChild(cv); item.appendChild(info);
    if (can) item.onclick = () => {
      this.crafting.craft(r);
      showMsg('制作: ' + ItemData[r.out].name, '#ffdd55');
      this.updateInventoryUI();
      this.updateHotbar();
    };
    item.onmouseenter = (e) => this.showTooltip({ item: r.out }, e);
    item.onmouseleave = () => this.hideTooltip();
    list.appendChild(item);
  }
};

// ---------------- Save / Load ----------------
Game.prototype.saveGame = function (silent) {
  try {
    const w = this.world;
    const save = {
      seed: w.seed, w: w.w, h: w.h,
      tiles: Array.from(this.rle(w.tiles)),
      walls: Array.from(this.rle(w.walls)),
      liquid: Array.from(this.rle(w.liquid)),
      liquidType: Array.from(this.rle(w.liquidType)),
      chests: w.chests,
      spawnX: w.spawnX, spawnY: w.spawnY,
      surfaceY: Array.from(w.surfaceY),
      player: {
        x: this.player.x, y: this.player.y, hp: this.player.hp, maxHp: this.player.maxHp,
        mp: this.player.mp, maxMp: this.player.maxMp,
      },
      inventory: this.inventory.serialize(),
      dayTime: this.dayTime,
      eyeBossDefeated: this.eyeBossDefeated,
    };
    localStorage.setItem('terraria_save', JSON.stringify(save));
    if (!silent) showMsg('已保存', '#88ff88');
  } catch (e) { console.error(e); if (!silent) showMsg('保存失败: ' + e.message, '#ff6666'); }
};

Game.prototype.rle = function (arr) {
  // simple run-length encoding -> [value,count,value,count,...]
  const out = [];
  let i = 0;
  while (i < arr.length) {
    const v = arr[i]; let n = 1;
    while (i + n < arr.length && arr[i + n] === v && n < 65535) n++;
    out.push(v, n); i += n;
  }
  return out;
};
Game.prototype.unrle = function (data, target) {
  let i = 0;
  for (let k = 0; k < data.length; k += 2) {
    const v = data[k], n = data[k + 1];
    for (let j = 0; j < n; j++) target[i++] = v;
  }
  return target;
};

Game.prototype.loadGame = function () {
  const raw = localStorage.getItem('terraria_save');
  if (!raw) return false;
  try {
    const save = JSON.parse(raw);
    const w = new World(save.w, save.h, save.seed);
    this.unrle(save.tiles, w.tiles);
    this.unrle(save.walls, w.walls);
    this.unrle(save.liquid, w.liquid);
    this.unrle(save.liquidType, w.liquidType);
    w.chests = save.chests || {};
    w.spawnX = save.spawnX; w.spawnY = save.spawnY;
    if (save.surfaceY) w.surfaceY = Int16Array.from(save.surfaceY);
    this.world = w;
    this.lighting = new Lighting(w);
    this.inventory = new Inventory(50);
    this.inventory.load(save.inventory);
    this.crafting = new Crafting(this.inventory);
    this.player = new Player(save.player.x, save.player.y);
    this.player.hp = save.player.hp; this.player.maxHp = save.player.maxHp;
    this.player.mp = save.player.mp; this.player.maxMp = save.player.maxMp;
    this.dayTime = save.dayTime || 0;
    this.eyeBossDefeated = save.eyeBossDefeated || false;
    this.camX = this.player.cx - this.vw / 2;
    this.camY = this.player.cy - this.vh / 2;
    this.enemies = []; this.projectiles = []; this.drops = [];
    this.recomputeStats();
    showMsg('存档已载入', '#88ff88');
    return true;
  } catch (e) { console.error(e); showMsg('载入失败: ' + e.message, '#ff6666'); return false; }
};

// ---------------- Boss summon via key ----------------
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyB' && window.game && window.game.running && !window.game.showInventory) {
    if (!window.game.bossActive) window.game.spawnEyeBoss();
  }
  if (e.code === 'KeyF' && window.game && window.game.running) {
    window.game.saveGame();
  }
});

// ============ Bootstrap ============
window.addEventListener('load', () => {
  window.game = new Game();
  // build hotbar shell
  game.inventory = new Inventory(50);
  game.updateHotbar();
  // if a save exists, hint continue
  if (localStorage.getItem('terraria_save')) {
    document.getElementById('overlay-msg').textContent = '检测到存档，可点击"继续"。';
  }
});
