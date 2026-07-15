// ============ Main Game Engine ============
const WORLD_W = 1200;
const WORLD_H = 600;
const DAY_LENGTH = 60 * 60 * 15; // frames for full day (15 min-ish at 60fps -> tuned)

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.minimap = document.getElementById('minimap');
    this.mmCtx = this.minimap.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.input = {
      left: false, right: false, up: false, down: false,
      jump: false, jumpPressed: false,
      mouseX: 0, mouseY: 0, mouseDown: false, rightDown: false,
    };
    this.running = false;
    this.time = 0;               // world time (frames)
    this.dayTime = DAY_LENGTH * 0.25; // start morning
    this.particles = [];
    this.damageNumbers = [];
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.frameCount = 0;
    this.spawnTimer = 0;
    this.starTimer = 0;
    this.bossActive = null;
    this.eyeBossDefeated = false;
    this.hasRegenBand = false;

    this.openChest = null;
    this.showInventory = false;

    this.setupInput();
    this.setupUI();
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.ctx.imageSmoothingEnabled = false;
    this.vw = this.canvas.width;
    this.vh = this.canvas.height;
  }

  // ---------------- New game / load ----------------
  newGame() {
    const seed = (Math.random() * 0xffffffff) >>> 0;
    this.world = new World(WORLD_W, WORLD_H, seed);
    showMsg('正在生成世界...', '#ffdd55');
    this.world.generate();
    this.lighting = new Lighting(this.world);
    this.inventory = new Inventory(50);
    this.crafting = new Crafting(this.inventory);
    // starter items
    this.inventory.add('copper_pick', 1);
    this.inventory.add('copper_axe', 1);
    this.inventory.add('wood_sword', 1);
    this.inventory.add('torch', 20);
    this.inventory.add('wood', 30);

    this.player = new Player(this.world.spawnX * TS, this.world.spawnY * TS);
    this.camX = this.player.cx - this.vw / 2;
    this.camY = this.player.cy - this.vh / 2;
    this.dayTime = DAY_LENGTH * 0.2;
    this.enemies = []; this.projectiles = []; this.drops = [];
    this.eyeBossDefeated = false;
    this.start();
    showMsg('欢迎来到泰拉瑞亚！', '#4caf50');
  }

  start() {
    document.getElementById('overlay').classList.add('hidden');
    this.running = true;
    if (!this._loopStarted) { this._loopStarted = true; this.loop(); }
  }

  // ---------------- Input ----------------
  setupInput() {
    const key = (e, down) => {
      switch (e.code) {
        case 'KeyA': case 'ArrowLeft': this.input.left = down; break;
        case 'KeyD': case 'ArrowRight': this.input.right = down; break;
        case 'KeyW': case 'ArrowUp':
          this.input.up = down;
          if (down && !this.input.jump) this.input.jumpPressed = true;
          this.input.jump = down; break;
        case 'Space':
          if (down && !this.input.jump) this.input.jumpPressed = true;
          this.input.jump = down;
          e.preventDefault(); break;
        case 'KeyS': case 'ArrowDown': this.input.down = down; break;
        case 'KeyE':
          if (down) this.toggleInventory();
          break;
        case 'Escape':
          if (down) { this.showInventory = false; this.openChest = null; this.updateInventoryUI(); }
          break;
      }
      // hotbar 1-0
      if (down && e.code.startsWith('Digit')) {
        let n = parseInt(e.code.slice(5));
        n = (n === 0) ? 9 : n - 1;
        if (n >= 0 && n < 10) { this.inventory.selected = n; this.updateHotbar(); }
      }
      // consume/heal quick
      if (down && e.code === 'KeyQ') this.useConsumable();
    };
    window.addEventListener('keydown', e => key(e, true));
    window.addEventListener('keyup', e => key(e, false));

    this.canvas.addEventListener('mousemove', e => {
      const r = this.canvas.getBoundingClientRect();
      this.input.mouseX = e.clientX - r.left;
      this.input.mouseY = e.clientY - r.top;
    });
    this.canvas.addEventListener('mousedown', e => {
      if (e.button === 0) this.input.mouseDown = true;
      if (e.button === 2) this.input.rightDown = true;
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.input.mouseDown = false;
      if (e.button === 2) this.input.rightDown = false;
    });
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    this.canvas.addEventListener('wheel', e => {
      const dir = Math.sign(e.deltaY);
      this.inventory.selected = (this.inventory.selected + dir + 10) % 10;
      this.updateHotbar();
      e.preventDefault();
    }, { passive: false });
  }

  setupUI() {
    document.getElementById('btn-new').onclick = () => this.newGame();
    document.getElementById('btn-continue').onclick = () => {
      if (this.loadGame()) this.start();
      else showMsg('没有存档', '#ff6666');
    };
  }

  toggleInventory() {
    this.showInventory = !this.showInventory;
    if (!this.showInventory) this.openChest = null;
    this.updateInventoryUI();
  }

  // ---------------- Main loop ----------------
  loop() {
    requestAnimationFrame(() => this.loop());
    if (!this.running) return;
    this.frameCount++;
    this.update();
    this.render();
  }

  update() {
    const p = this.player;
    if (!p.dead) p.update(this.world, this.input, this);

    // camera follow
    const targetX = p.cx - this.vw / 2;
    const targetY = p.cy - this.vh / 2;
    this.camX = Utils.lerp(this.camX, targetX, 0.12);
    this.camY = Utils.lerp(this.camY, targetY, 0.12);
    this.camX = Utils.clamp(this.camX, 0, this.world.w * TS - this.vw);
    this.camY = Utils.clamp(this.camY, 0, this.world.h * TS - this.vh);

    // day/night
    this.dayTime = (this.dayTime + 1) % DAY_LENGTH;

    // mining / placing / attacking
    this.handleMouse();

    // liquids in region
    const rx0 = Math.floor(this.camX / TS) - 4, ry0 = Math.floor(this.camY / TS) - 4;
    const rx1 = Math.ceil((this.camX + this.vw) / TS) + 4, ry1 = Math.ceil((this.camY + this.vh) / TS) + 4;
    if (this.frameCount % 3 === 0) this.world.updateLiquidsRegion(rx0, ry0, rx1, ry1);

    // entities
    for (const e of this.enemies) e.update(this.world, p, this);
    for (const pr of this.projectiles) pr.update(this.world, this);
    for (const d of this.drops) d.update(this.world, p, this);
    for (const pt of this.particles) { pt.update(); }
    for (const dn of this.damageNumbers) { dn.y -= 0.6; dn.life--; }

    // cull
    this.enemies = this.enemies.filter(e => !e.dead);
    this.projectiles = this.projectiles.filter(e => !e.dead);
    this.drops = this.drops.filter(e => !e.dead);
    this.particles = this.particles.filter(pt => pt.life > 0);
    this.damageNumbers = this.damageNumbers.filter(d => d.life > 0);

    // spawning
    this.handleSpawning();

    // falling stars at night
    this.handleStars();

    // sand gravity occasionally
    if (this.frameCount % 8 === 0) this.updateSandGravity(rx0, ry0, rx1, ry1);

    // UI updates
    this.updateHUD();

    // autosave
    if (this.frameCount % 3600 === 0) this.saveGame(true);
  }

  // ---------------- Mouse actions ----------------
  handleMouse() {
    const p = this.player;
    if (p.dead) return;
    const worldMX = this.input.mouseX + this.camX;
    const worldMY = this.input.mouseY + this.camY;
    const tx = Math.floor(worldMX / TS);
    const ty = Math.floor(worldMY / TS);
    this.hoverTile = { tx, ty };
    const reach = 6 * TS;
    const inReach = Utils.dist(worldMX, worldMY, p.cx, p.cy) < reach + 40;

    const stack = this.inventory.selectedStack();

    // Left click
    if (this.input.mouseDown && p.useCooldown <= 0) {
      if (stack) {
        const data = ItemData[stack.item];
        if (data.type === 'weapon') { this.useWeapon(stack, worldMX, worldMY); return; }
        if (data.type === 'tool') { if (inReach) this.mineTile(tx, ty, data); return; }
        if (data.type === 'consumable') { this.useConsumable(); return; }
      }
      // barehand / block: still allow mining slowly? bare hand does small mine
      if (inReach) this.mineTile(tx, ty, { power: 5, tool: 'pick', speed: 40, dmg: 1 });
    }

    // Right click - place / interact
    if (this.input.rightDown && p.useCooldown <= 0) {
      // interact with stations / chest / door
      const t = this.world.getTile(tx, ty);
      const td = TileData[t];
      if (td && (td.container || td.door) && inReach) {
        this.interactTile(tx, ty);
        p.useCooldown = 12;
        this.input.rightDown = false;
        return;
      }
      if (stack && ItemData[stack.item].type === 'block' && inReach) {
        this.placeTile(tx, ty, stack);
      } else if (stack && ItemData[stack.item].type === 'consumable') {
        this.useConsumable();
      }
    }
  }

  mineTile(tx, ty, tool) {
    const world = this.world;
    let t = world.getTile(tx, ty);
    if (t === TILE.AIR) return;
    const td = TileData[t];
    if (!td) return;
    // tool match
    const needTool = td.tool || 'pick';
    if (tool.tool !== needTool && !(needTool === 'pick' && tool.tool === 'pick')) {
      // wrong tool: allow but very slow, except tree needs axe
      if (needTool === 'axe' && tool.tool !== 'axe') { /* slow */ }
    }
    // power check for ores
    if (td.power && tool.power < td.power) {
      if (this.frameCount % 30 === 0) showMsg('镐力不足！', '#ff8866');
      return;
    }
    const i = world.idx(tx, ty);
    const hardness = td.hardness || 0.5;
    const toolMult = (tool.tool === needTool) ? 1 : 0.35;
    world.damage[i] += (tool.power / 100 + 0.15) * toolMult / hardness * 0.5;
    this.player.useCooldown = Math.max(6, tool.speed ? tool.speed / 2.2 : 12);
    this.player.swingTime = 8;
    this.player.swingDir = Math.sign(this.input.mouseX + this.camX - this.player.cx) || 1;
    this.spawnParticles(tx * TS + 8, ty * TS + 8, 2, td.color || '#999');

    if (world.damage[i] >= 1) {
      world.damage[i] = 0;
      // handle big multi-tile (chest/door) - just drop base
      this.breakTile(tx, ty);
    }
  }

  breakTile(tx, ty) {
    const world = this.world;
    const t = world.getTile(tx, ty);
    const td = TileData[t];
    if (!td) return;
    // door: break all 3
    if (td.door) {
      for (let d = -2; d <= 2; d++) {
        const tt = world.getTile(tx, ty + d);
        if (TileData[tt] && TileData[tt].door) world.setTile(tx, ty + d, TILE.AIR);
      }
    }
    // chest: drop contents
    if (td.container) {
      const key = tx + ',' + ty;
      const items = world.chests[key];
      if (items) {
        for (const it of items) this.spawnDrop(tx * TS + 8, ty * TS + 8, it.item, it.count);
        delete world.chests[key];
      }
    }
    // tree: chop upward
    if (td.tree) {
      let yy = ty;
      while (TileData[world.getTile(tx, yy)] && world.getTile(tx, yy) === TILE.TREE) {
        world.setTile(tx, yy, TILE.AIR);
        this.spawnDrop(tx * TS + 8, yy * TS + 8, 'wood', 1);
        yy--;
      }
      // leaves nearby
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -3; dy <= 1; dy++) {
          if (world.getTile(tx + dx, ty + dy - 3) === TILE.LEAVES) {
            if (Math.random() < 0.15) world.setTile(tx + dx, ty + dy - 3, TILE.AIR);
          }
        }
      if (Math.random() < 0.5) this.spawnDrop(tx * TS + 8, ty * TS + 8, 'seed', 1);
    } else {
      if (td.drop) this.spawnDrop(tx * TS + 8, ty * TS + 8, td.drop, 1);
      world.setTile(tx, ty, TILE.AIR);
    }
    this.spawnParticles(tx * TS + 8, ty * TS + 8, 5, td.color || '#999');

    // grass spread base becomes dirt handled naturally
  }

  placeTile(tx, ty, stack) {
    const world = this.world;
    const data = ItemData[stack.item];
    if (world.getTile(tx, ty) !== TILE.AIR) {
      // allow placing walls behind
      if (data.tile === TILE.WOOD_WALL) {
        if (!world.getWall(tx, ty)) { world.setWall(tx, ty, TILE.WOOD_WALL); this.inventory.consumeSelected(); this.player.useCooldown = 8; }
      }
      return;
    }
    // don't place inside player
    const box = { x: tx * TS, y: ty * TS, w: TS, h: TS };
    const td = TileData[data.tile];
    if (td && td.solid && Utils.aabb(box, this.player)) return;
    // need adjacent support (any neighbor solid/wall) for realism
    const hasSupport = world.isSolid(tx - 1, ty) || world.isSolid(tx + 1, ty) ||
      world.isSolid(tx, ty - 1) || world.isSolid(tx, ty + 1) ||
      world.getWall(tx, ty) || (TileData[world.getTile(tx,ty-1)] && TileData[world.getTile(tx,ty-1)].platform) ||
      world.getTile(tx, ty+1) !== TILE.AIR;
    if (!hasSupport) return;

    if (data.tile === TILE.WOOD_WALL) {
      world.setWall(tx, ty, TILE.WOOD_WALL);
    } else {
      world.setTile(tx, ty, data.tile);
      // chest storage init
      if (td.container) world.chests[tx + ',' + ty] = [];
    }
    this.inventory.consumeSelected();
    this.player.useCooldown = 8;
  }

  interactTile(tx, ty) {
    const world = this.world;
    const t = world.getTile(tx, ty);
    const td = TileData[t];
    if (td.door) {
      if (t === TILE.DOOR_CLOSED) {
        // find top of door
        let top = ty;
        while (world.getTile(tx, top - 1) === TILE.DOOR_CLOSED) top--;
        for (let d = 0; d < 3; d++) if (world.getTile(tx, top + d) === TILE.DOOR_CLOSED) world.setTile(tx, top + d, TILE.DOOR_OPEN);
      } else if (t === TILE.DOOR_OPEN) {
        let top = ty;
        while (world.getTile(tx, top - 1) === TILE.DOOR_OPEN) top--;
        for (let d = 0; d < 3; d++) if (world.getTile(tx, top + d) === TILE.DOOR_OPEN) world.setTile(tx, top + d, TILE.DOOR_CLOSED);
      }
      return;
    }
    if (td.container) {
      const key = tx + ',' + ty;
      if (!world.chests[key]) world.chests[key] = [];
      this.openChest = { key, tx, ty };
      this.showInventory = true;
      this.updateInventoryUI();
    }
  }

  // ---------------- Weapons ----------------
  useWeapon(stack, wmx, wmy) {
    const p = this.player;
    const data = ItemData[stack.item];
    p.swingTime = 12;
    p.swingDir = Math.sign(wmx - p.cx) || 1;
    p.facing = p.swingDir;
    p.useCooldown = data.speed / 2 || 12;

    if (data.wtype === 'melee') {
      // melee arc hit
      const range = 46;
      const hitBox = {
        x: p.cx + (p.swingDir > 0 ? 4 : -range - 4),
        y: p.cy - 26, w: range, h: 52,
      };
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Utils.aabb(hitBox, e)) {
          e.hurt(data.dmg, p.swingDir, data.knockback, this);
        }
      }
      if (data.light) this.spawnParticles(hitBox.x + range/2, p.cy, 3, '#ff8040');
    } else if (data.wtype === 'bow') {
      // need ammo
      const ammoStack = this.findAmmo('arrow');
      if (!ammoStack) { if (this.frameCount % 30 === 0) showMsg('没有箭！', '#ff8866'); return; }
      const ammoData = ItemData[ammoStack.item];
      const ang = Math.atan2(wmy - p.cy, wmx - p.cx);
      const spd = 13;
      this.projectiles.push(new Projectile(p.cx, p.cy - 6, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        dmg: data.dmg + ammoData.dmg, friendly: true, gravity: 0.14, life: 200,
        color: ammoData.color, knockback: data.knockback, kind: 'arrow', light: ammoData.light,
      }));
      this.consumeAmmoStack(ammoStack);
    } else if (data.wtype === 'throw') {
      const ang = Math.atan2(wmy - p.cy, wmx - p.cx);
      const spd = 11;
      this.projectiles.push(new Projectile(p.cx, p.cy - 6, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        dmg: data.dmg, friendly: true, gravity: 0.12, life: 120, color: data.color, knockback: data.knockback, kind: 'shuriken',
      }));
      this.inventory.consumeSelected();
    } else if (data.wtype === 'magic') {
      if (p.mp < data.mana) { if (this.frameCount % 30 === 0) showMsg('魔力不足！', '#6688ff'); return; }
      p.mp -= data.mana; p.mpRegenTimer = 0;
      const ang = Math.atan2(wmy - p.cy, wmx - p.cx);
      const spd = 9;
      this.projectiles.push(new Projectile(p.cx, p.cy - 6, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        dmg: data.dmg, friendly: true, gravity: 0, life: 60, color: data.color,
        knockback: data.knockback, kind: 'magic', light: true, size: 8,
      }));
    }
  }

  findAmmo(type) {
    for (let i = 0; i < this.inventory.size; i++) {
      const s = this.inventory.slots[i];
      if (s && ItemData[s.item].ammoType === type) return { ...s, _slot: i };
    }
    return null;
  }
  consumeAmmoStack(ammoStack) {
    const s = this.inventory.slots[ammoStack._slot];
    if (s) { s.count--; if (s.count <= 0) this.inventory.slots[ammoStack._slot] = null; }
  }

  useConsumable() {
    const stack = this.inventory.selectedStack();
    if (!stack) return;
    const data = ItemData[stack.item];
    if (data.type !== 'consumable') return;
    const p = this.player;
    let used = false;
    if (data.heal) { if (p.hp < p.maxHp) { p.hp = Math.min(p.maxHp, p.hp + data.heal); used = true; this.spawnParticles(p.cx, p.cy, 8, '#ff5577'); } }
    if (data.mana) { if (p.mp < p.maxMp) { p.mp = Math.min(p.maxMp, p.mp + data.mana); used = true; this.spawnParticles(p.cx, p.cy, 8, '#5577ff'); } }
    if (data.maxhp) { p.maxHp += data.maxhp; p.hp += data.maxhp; used = true; showMsg('最大生命 +' + data.maxhp, '#ff3060'); }
    if (data.maxmp) { p.maxMp += data.maxmp; p.mp += data.maxmp; used = true; showMsg('最大魔力 +' + data.maxmp, '#4080ff'); }
    if (used) { this.inventory.consumeSelected(); p.useCooldown = 20; }
  }

  // ---------------- Spawning ----------------
  handleSpawning() {
    this.spawnTimer++;
    const p = this.player;
    const isNight = this.dayTime > DAY_LENGTH * 0.5;
    const pTileY = Math.floor(p.cy / TS);
    const surfaceY = this.world.surfaceY[Utils.clamp(Math.floor(p.cx / TS), 0, this.world.w - 1)];
    const underground = pTileY > surfaceY + 18;
    const hell = pTileY > this.world.h * 0.9;
    const maxEnemies = this.bossActive ? 40 : 8;

    if (this.enemies.length >= maxEnemies) return;
    const interval = underground ? 70 : (isNight ? 90 : 260);
    if (this.spawnTimer < interval) return;
    this.spawnTimer = 0;

    // pick spawn location off-screen but nearby
    const side = Math.random() < 0.5 ? -1 : 1;
    const sx = p.cx + side * (this.vw / 2 + Utils.rand(40, 200));
    const stx = Math.floor(sx / TS);
    if (stx < 2 || stx > this.world.w - 2) return;

    let type = null;
    if (hell) {
      type = Utils.choice(['skeleton', 'bat']);
    } else if (underground) {
      type = Utils.choice(['skeleton', 'bat', 'cave_slime', 'slime']);
    } else if (isNight) {
      type = Utils.choice(['zombie', 'demon_eye', 'zombie', 'slime']);
    } else {
      if (Math.random() < 0.6) type = Utils.choice(['slime', 'green_slime']);
      else return;
    }
    const d = EnemyData[type];
    // find valid Y
    let sty;
    if (d.flying) {
      sty = Math.floor(p.cy / TS) - Utils.randInt(2, 6);
    } else {
      sty = underground || hell ? Math.floor(p.cy / TS) : this.world.surfaceY[stx] - 2;
      // ensure ground
      let tries = 0;
      while (tries < 30 && this.world.isSolid(stx, sty)) { sty--; tries++; }
    }
    if (sty < 1) return;
    const e = new Enemy(type, stx * TS, sty * TS - d.h);
    this.enemies.push(e);
  }

  spawnEyeBoss() {
    if (this.bossActive) return;
    const p = this.player;
    const e = new Enemy('eye_boss', p.cx - 300, p.cy - 300);
    this.enemies.push(e);
    this.bossActive = e;
    showMsg('克苏鲁之眼正在逼近...', '#ff4444');
  }

  onBossDefeated(boss) {
    this.bossActive = null;
    this.eyeBossDefeated = true;
    showMsg('你击败了 ' + boss.data.name + '！', '#ffdd55');
    this.spawnDrop(boss.cx, boss.cy, 'demonite_ore', 30);
    this.spawnDrop(boss.cx, boss.cy, 'gold_bar', 5);
  }

  handleStars() {
    // at night, spawn falling stars as drops occasionally
    const isNight = this.dayTime > DAY_LENGTH * 0.55 && this.dayTime < DAY_LENGTH * 0.95;
    if (!isNight) return;
    this.starTimer++;
    if (this.starTimer > 600) {
      this.starTimer = 0;
      if (Math.random() < 0.5) {
        const p = this.player;
        const sx = p.cx + Utils.rand(-this.vw / 2, this.vw / 2);
        const stx = Utils.clamp(Math.floor(sx / TS), 0, this.world.w - 1);
        const sy = (this.world.surfaceY[stx] - 3) * TS;
        this.spawnDrop(sx, sy, 'fallen_star', 1);
      }
    }
  }

  updateSandGravity(x0, y0, x1, y1) {
    const w = this.world;
    for (let y = Utils.clamp(y1, 0, w.h - 2); y >= Math.max(0, y0); y--) {
      for (let x = Math.max(0, x0); x <= Math.min(w.w - 1, x1); x++) {
        const t = w.getTile(x, y);
        if ((t === TILE.SAND) && w.getTile(x, y + 1) === TILE.AIR) {
          w.setTile(x, y, TILE.AIR);
          w.setTile(x, y + 1, TILE.SAND);
        }
      }
    }
  }

  // ---------------- Spawns helpers ----------------
  spawnDrop(x, y, item, count) {
    if (!ItemData[item] || count <= 0) return;
    this.drops.push(new Drop(x - 6, y - 6, item, count));
  }
  spawnParticles(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x, y, vx: Utils.rand(-2, 2), vy: Utils.rand(-3, 0.5),
        life: Utils.randInt(15, 35), color,
        update() { this.x += this.vx; this.y += this.vy; this.vy += 0.15; this.life--; }
      });
    }
  }
  spawnDamageNumber(x, y, val, color) {
    this.damageNumbers.push({ x: x + Utils.rand(-6, 6), y, val, life: 40, color });
  }

  onPickup(item, count) {
    const data = ItemData[item];
    // apply equipment auto? no—just message
  }

  onPlayerDeath() {
    showMsg('你死了！掉落了一些金币...', '#ff4444');
    // drop some items? Simplify: respawn after delay
    setTimeout(() => this.respawn(), 2500);
  }
  respawn() {
    const p = this.player;
    p.dead = false;
    p.hp = p.maxHp; p.mp = p.maxMp;
    p.x = this.world.spawnX * TS;
    p.y = this.world.spawnY * TS;
    p.vx = 0; p.vy = 0; p.invuln = 90;
    this.dayTime = DAY_LENGTH * 0.2;
    // clear nearby enemies
    this.enemies = this.enemies.filter(e => e.boss);
  }

  // ---------------- Equipment recompute ----------------
  recomputeStats() {
    const p = this.player;
    p.defense = 0;
    p.maxJumps = 1;
    p.hasSpeedBoots = false;
    p.hasSlowFall = false;
    this.hasRegenBand = false;
    for (const slot of ['head', 'body', 'legs']) {
      const a = this.inventory.armor[slot];
      if (a) p.defense += ItemData[a.item].defense || 0;
    }
    for (const acc of this.inventory.accessories) {
      if (!acc) continue;
      const d = ItemData[acc.item];
      if (d.effect === 'defense') p.defense += 1;
      if (d.effect === 'doublejump') p.maxJumps = 2;
      if (d.effect === 'speed') p.hasSpeedBoots = true;
      if (d.effect === 'slowfall') p.hasSlowFall = true;
      if (d.effect === 'regen') this.hasRegenBand = true;
    }
  }
}
