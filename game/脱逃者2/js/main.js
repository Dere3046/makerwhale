// ============================================================
// main.js — 游戏主体：初始化 / 输入 / 交互 / 渲染 / 主循环
// ============================================================
'use strict';

const Game = (() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0;
  const TS = World.TS;

  let player = null;
  let inmates = [];
  let guards = [];
  let playerCell = 0;
  let running = false;
  let sleeping = false;
  let caughtLock = false;
  let floatTexts = [];
  let lastTime = 0;

  const input = { up: false, down: false, left: false, right: false, run: false };

  // ------------------------------------------------------------
  // 初始化
  // ------------------------------------------------------------
  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', resize);

  function start() {
    World.build();
    playerCell = 0;
    const c = World.cellList[playerCell];
    player = new Player(c.x1 + 1, c.y1 + 1);
    player.addItem('uniformInmate');
    player.addItem('bread', 2);

    // 囚犯
    const names = ['铁桶老张', '瘦猴阿飞', '大块头', '眼镜六', '快嘴红毛', '沉默囚徒', '老好人陈叔'];
    const skins = ['inmateA', 'inmateB', 'inmateC', 'inmateD'];
    inmates = [];
    for (let i = 0; i < 7; i++) {
      const cell = World.cellList[i + 1];
      const inm = new Inmate(cell.x1 + 1, cell.y1 + 1, names[i], skins[i % skins.length], i + 1);
      inmates.push(inm);
    }
    // 委托任务
    inmates[1].favor = { itemId: 'file', reward: 55, done: false, text: '给我搞一把【锉刀】来，钱不是问题。' };
    inmates[3].favor = { itemId: 'lighter', reward: 40, done: false, text: '兄弟，搞个【打火机】呗，夜里冷。' };
    inmates[5].favor = { itemId: 'soap', reward: 20, done: false, text: '我的【肥皂】被人顺走了……帮帮我。' };
    restockShops();

    // 狱警巡逻路线
    const routes = {
      corridorA: [{ x: 8, y: 9 }, { x: 30, y: 9 }, { x: 46, y: 10 }, { x: 30, y: 10 }],
      corridorB: [{ x: 8, y: 17 }, { x: 30, y: 18 }, { x: 50, y: 17 }, { x: 30, y: 17 }],
      yard: [{ x: 10, y: 27 }, { x: 50, y: 27 }, { x: 50, y: 38 }, { x: 10, y: 38 }],
      building: [{ x: 30, y: 12 }, { x: 30, y: 22 }, { x: 20, y: 14 }, { x: 40, y: 14 }],
    };
    guards = [
      new Guard(10, 9, '狱警·布洛克', routes.corridorA, 'keyRed'),
      new Guard(50, 17, '狱警·汉森', routes.corridorB, 'keyYellow'),
      new Guard(30, 30, '狱警·雷伊', routes.yard, 'keyGreen'),
      new Guard(30, 14, '狱警·卡特', routes.building, 'keyRed'),
    ];

    UI.init();
    document.getElementById('hud').classList.remove('hidden');
    running = true;
    lastTime = performance.now();
    banner('第 1 天 · 越狱计划开始');
    toast('按 I 打开物品栏，跟着作息表行动，暗中准备越狱！', 'good');
    requestAnimationFrame(loop);
  }

  function restockShops() {
    for (const inm of inmates) {
      inm.shop = [];
      const pool = [...Items.shopPool];
      for (let k = 0; k < 2; k++) {
        const i = Math.floor(Math.random() * pool.length);
        const entry = pool.splice(i, 1)[0];
        const price = entry.priceRandom[0] + Math.floor(Math.random() * (entry.priceRandom[1] - entry.priceRandom[0] + 1));
        inm.shop.push({ itemId: entry.id, price, stock: 1 + Math.floor(Math.random() * 2) });
      }
    }
  }

  // ------------------------------------------------------------
  // 输入
  // ------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') input.up = true;
    if (k === 's' || k === 'arrowdown') input.down = true;
    if (k === 'a' || k === 'arrowleft') input.left = true;
    if (k === 'd' || k === 'arrowright') input.right = true;
    if (k === 'shift') input.run = true;
    if (k >= '1' && k <= '9') { player.sel = +k - 1; UI.updateHotbar(); AudioSys.sfx('click'); }
    if (k === 'i' || k === 'tab') { e.preventDefault(); if (UI.dialogOpen) return; UI.toggleInventory(nearOwnDesk()); }
    if (k === 'escape') { UI.closeInventory(); UI.closeDialog(); }
    if (k === 'e') { if (UI.invOpen || UI.dialogOpen) return; interact(); }
    if (k === 'q') { if (!UI.invOpen && !UI.dialogOpen) dropHeld(); }
    if (k === ' ') { e.preventDefault(); if (!UI.invOpen && !UI.dialogOpen) action(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') input.up = false;
    if (k === 's' || k === 'arrowdown') input.down = false;
    if (k === 'a' || k === 'arrowleft') input.left = false;
    if (k === 'd' || k === 'arrowright') input.right = false;
    if (k === 'shift') input.run = false;
  });
  canvas.addEventListener('mousedown', () => { if (running && !UI.invOpen && !UI.dialogOpen) action(); });
  window.addEventListener('wheel', (e) => {
    if (!running || UI.invOpen || UI.dialogOpen) return;
    player.sel = (player.sel + (e.deltaY > 0 ? 1 : 8)) % 9;
    UI.updateHotbar();
    AudioSys.sfx('click');
  });

  // ------------------------------------------------------------
  // 面向的图块
  // ------------------------------------------------------------
  function facingTile() {
    let dx = 0, dy = 0;
    if (player.dir === 'side') dx = player.flip ? -1 : 1;
    else dy = player.dir === 'back' ? -1 : 1;
    return { x: Math.floor(player.x + dx * 0.85), y: Math.floor(player.y + dy * 0.85) };
  }
  function nearOwnDesk() {
    const c = World.cellList[playerCell];
    return Math.abs(player.x - (c.desk.x + 0.5)) < 1.6 && Math.abs(player.y - (c.desk.y + 0.5)) < 1.6;
  }
  function nearestNPC(maxDist) {
    let best = null, bd = maxDist;
    for (const n of [...inmates, ...guards]) {
      const d = player.dist(n);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  // ------------------------------------------------------------
  // E 互动
  // ------------------------------------------------------------
  function interact() {
    const npc = nearestNPC(1.4);
    if (npc) { interactNPC(npc); return; }
    const f = facingTile();
    const t = World.get(f.x, f.y);
    const d = World.def(f.x, f.y);

    if (d.door) { tryDoor(f.x, f.y, t); return; }

    switch (d.use) {
      case 'bed': return useBed(f.x, f.y);
      case 'desk': return useDesk(f.x, f.y);
      case 'counter': return useCounter();
      case 'table': return useTable(f.x, f.y, t);
      case 'shower': return useShower();
      case 'weights': return Systems.train('str');
      case 'treadmill': return Systems.train('spd');
      case 'bookshelf': return Systems.train('int');
      case 'washer': return Systems.doJobWasher();
      case 'basket': return Systems.doJobBasket();
      case 'chest': return useChest(f.x, f.y);
      case 'toilet': return toast('冲了下水……嗯，很干净。', '');
      case 'hole': return useHole();
      case 'wallHole': return useWallHole(f.x, f.y);
      case 'phone': return toast('电话那头没人接……', '');
      case 'medbed': { player.hp = Math.min(100, player.hp + 20); AudioSys.sfx('levelup'); return toast('治疗了一下 ❤+20', 'good'); }
      case 'posterWall': return usePosterWall(f.x, f.y);
    }
    // 对墙贴海报（提前遮掩）
    if ((t === 'wallOuter') && heldIs('poster')) {
      toast('先把墙凿穿，再用海报遮住洞口', '');
    }
  }

  function heldIs(id) { return player.heldItem && player.heldItem.id === id; }
  function heldTool() { return player.heldItem ? Items.get(player.heldItem.id).tool : null; }

  // ---- 门 ----
  function tryDoor(x, y, t) {
    const needKey = { doorRed: 'keyRed', doorYellow: 'keyYellow', doorGreen: 'keyGreen', barsClosed: 'keyRed' }[t];
    if (t === 'door') { openDoorAt(x, y, t); return; }
    if (t === 'barsClosed' && !Systems.isNight()) { openDoorAt(x, y, t); return; }
    if (!needKey) { openDoorAt(x, y, t); return; }
    // 找钥匙（真钥匙或塑料钥匙）
    const keySlot = player.inv.find(s => s && Items.get(s.id).tool === needKey);
    if (keySlot) {
      AudioSys.sfx('unlock');
      openDoorAt(x, y, t);
      if (t === 'doorGreen') player.escapeMethod = '用钥匙走正门';
      // 塑料钥匙磨损
      if (keySlot.id.startsWith('pkey')) {
        keySlot.uses = (keySlot.uses == null ? 3 : keySlot.uses) - 1;
        if (keySlot.uses <= 0) {
          const idx = player.inv.indexOf(keySlot);
          player.inv[idx] = null;
          toast('塑料钥匙断掉了！', 'bad');
          AudioSys.sfx('breakBlock');
        }
      }
      if (t !== 'barsClosed') player.crimeFlash = 1.0;
      UI.refreshInv();
    } else {
      AudioSys.sfx('locked');
      const names = { keyRed: '红钥匙', keyYellow: '黄钥匙', keyGreen: '绿钥匙' };
      toast(`锁着的，需要${names[needKey]}`, 'bad');
    }
  }
  function openDoorAt(x, y, t) {
    AudioSys.sfx('doorMetal');
    const openId = t === 'barsClosed' ? 'barsOpen' : 'doorOpen';
    World.set(x, y, openId);
    World.getMeta(x, y).wasDoor = t;
    scheduleDoorClose(x, y, t);
  }
  function scheduleDoorClose(x, y, t) {
    setTimeout(() => {
      const cur = World.get(x, y);
      if (cur === 'doorOpen' || cur === 'barsOpen') {
        const occupied = [player, ...inmates, ...guards].some(e => e.tx === x && e.ty === y);
        if (!occupied) {
          World.set(x, y, t);
        } else {
          scheduleDoorClose(x, y, t);
        }
      }
    }, 8000);
  }
  function npcOpenDoor(x, y, npc) {
    const t = World.get(x, y);
    if (World.def(x, y).door) openDoorAt(x, y, t);
  }

  // ---- 床 ----
  function useBed(x, y) {
    const c = World.cellList[playerCell];
    const own = (x === c.bed.x && y === c.bed.y);
    if (!own) {
      if (World.inZone('solitary', x, y)) { toast('禁闭室的床……还是别睡了。', ''); return; }
      toast('这不是你的床。', '');
      return;
    }
    const opts = [];
    if (Systems.isNight()) {
      opts.push({ label: '😴 睡觉（跳到清晨 6:00，恢复状态）', fn: () => { UI.closeDialog(); sleep(); } });
    } else {
      opts.push({ label: '😴 现在还不能睡（熄灯后才行）', disabled: true, fn: () => {} });
    }
    if (player.hasItem('dummy') && World.get(x, y) === 'bed') {
      opts.push({ label: '放置床铺假人（骗过夜间查房）', icon: 'dummy', fn: () => {
        player.removeItem('dummy');
        World.set(x, y, 'bedDummy');
        AudioSys.sfx('search');
        toast('假人放好了，夜里出去浪也不容易被发现', 'good');
        UI.closeDialog(); UI.refreshInv();
      }});
    }
    if (World.get(x, y) === 'bedDummy') {
      opts.push({ label: '收回假人', icon: 'dummy', fn: () => {
        World.set(x, y, 'bed');
        player.addItem('dummy');
        UI.closeDialog(); UI.refreshInv();
      }});
    }
    // 挖地道
    const tun = Systems.tunnel;
    if (tun.open) {
      opts.push({ label: '🕳 钻进地道逃出去！！', fn: () => { UI.closeDialog(); Systems.escapeByTunnel(); } });
    } else {
      opts.push({ label: `⛏ 移开床铺挖地道 (${Math.floor(tun.progress)}/${tun.need}) — 需手持铲子`, fn: () => {
        UI.closeDialog();
        Systems.digTunnel();
      }});
    }
    opts.push({ label: '离开', fn: () => UI.closeDialog() });
    UI.showDialog('你的床', '标准监狱单人床。床底下的地面看起来可以挖……', opts);
  }

  function sleep() {
    sleeping = true;
    AudioSys.sfx('sleep');
    fadeSequence(() => {
      skipToMorning();
      player.hp = Math.min(100, player.hp + 40);
      player.stamina = 100;
      sleeping = false;
      banner(`第 ${Systems.day} 天`);
      UI.updateHUD();
    });
  }
  function skipToMorning() {
    // 通过大量 tick 快进（简单可靠）
    let safety = 24 * 60;
    while (Systems.minutes !== 6 * 60 && safety-- > 0) {
      Systems.update(1.0);
    }
  }

  // ---- 书桌 ----
  function useDesk(x, y) {
    const c = World.cellList[playerCell];
    if (x === c.desk.x && y === c.desk.y) {
      UI.toggleInventory(true);
      return;
    }
    // 搜别人的书桌（犯罪）
    if (World.inZone('guardroom', x, y)) { searchDesk('警卫的办公桌', 0.5); return; }
    searchDesk('别人的书桌', 0.35);
  }
  const searchedDesks = new Set();
  function searchDesk(label, chance) {
    const f = facingTile();
    const key = f.x + ',' + f.y;
    player.crimeFlash = 1.2;
    AudioSys.sfx('search');
    if (searchedDesks.has(key)) { toast(`${label}已经搜过了`, ''); return; }
    searchedDesks.add(key);
    setTimeout(() => searchedDesks.delete(key), 120000);
    if (Math.random() < chance) {
      const loot = ['stick', 'tape', 'paper', 'comb', 'soap', 'blade', 'wax', 'spoon', 'ironPiece', 'lighter'];
      const id = loot[Math.floor(Math.random() * loot.length)];
      player.addItem(id);
      AudioSys.sfx('pickup');
      toast(`搜到了 ${Items.get(id).name}！`, 'good');
      UI.refreshInv();
    } else {
      toast(`${label}里什么都没有`, '');
    }
  }

  // ---- 食堂 ----
  function useCounter() {
    const pn = Systems.currentPeriod.name;
    if (pn.includes('餐')) {
      if (player.hasItem('foodTray')) { toast('先把手里那份吃了', ''); return; }
      player.addItem('foodTray');
      AudioSys.sfx('pickup');
      toast('领到一份餐，找张桌子吃吧', 'good');
      UI.refreshInv();
    } else {
      toast('还没到饭点', '');
    }
  }
  function useTable(x, y, t) {
    if (player.hasItem('foodTray')) {
      player.removeItem('foodTray');
      player.hp = Math.min(100, player.hp + 5);
      player.stamina = Math.min(100, player.stamina + 30);
      AudioSys.sfx('eat');
      toast('吃饱了 ❤+5 体力+30', 'good');
      UI.refreshInv(); UI.updateHUD();
    } else {
      toast('桌上没什么可吃的', '');
    }
  }

  // ---- 淋浴 ----
  let showerCd = 0;
  function useShower() {
    if (showerCd > 0) return;
    showerCd = 2;
    AudioSys.sfx('search');
    player.stamina = Math.min(100, player.stamina + 8);
    if (Systems.currentPeriod.zone === 'shower') toast('洗得干干净净，警卫很满意', 'good');
    else toast('冲了个澡，体力+8', '');
    UI.updateHUD();
  }

  // ---- 箱子 ----
  const lootedChests = new Set();
  function useChest(x, y) {
    const key = x + ',' + y;
    player.crimeFlash = World.isRestricted(x, y) ? 1.2 : 0;
    AudioSys.sfx('door');
    if (lootedChests.has(key)) { toast('箱子是空的', ''); return; }
    lootedChests.add(key);
    if (World.inZone('guardroom', x, y)) {
      player.addItem('uniformGuard');
      toast('找到了一套狱警制服！(违禁品)', 'good');
    } else {
      const loot = ['plank', 'ironPiece', 'tape', 'timber', 'file'];
      const id = loot[Math.floor(Math.random() * loot.length)];
      player.addItem(id);
      toast(`箱子里有 ${Items.get(id).name}！`, 'good');
    }
    AudioSys.sfx('pickup');
    UI.refreshInv();
  }

  // ---- 洞口 ----
  function useHole() {
    if (Systems.tunnel.open) Systems.escapeByTunnel();
    else toast(`地道还没挖通 (${Math.floor(Systems.tunnel.progress)}/${Systems.tunnel.need})`, '');
  }
  function useWallHole(x, y) {
    if (heldIs('poster')) {
      player.removeItem('poster');
      World.set(x, y, 'poster');
      World.getMeta(x, y).hiddenHole = true;
      AudioSys.sfx('search');
      toast('用海报把洞遮住了，巡逻的看不出来', 'good');
      UI.refreshInv();
      return;
    }
    toast('墙洞：手持海报按 E 可以遮住它', '');
  }
  function usePosterWall(x, y) {
    const m = World.getMeta(x, y);
    if (m.hiddenHole) {
      World.set(x, y, 'wallHole');
      player.addItem('poster');
      toast('掀开海报，露出了墙洞', '');
      AudioSys.sfx('search');
      UI.refreshInv();
    }
  }

  // ---- NPC 互动 ----
  function interactNPC(npc) {
    if (npc instanceof Guard) {
      if (npc.ko > 0) return searchGuard(npc);
      const lines = [
        '别惹事，犯人。', '继续走，这里没什么好看的。', '按作息表行动，不然有你好受的。',
        '我盯着你呢。', '今天的伙食还行吧？我可没吃。',
      ];
      UI.showDialog(npc.name, lines[Math.floor(Math.random() * lines.length)], [
        { label: '离开', fn: () => UI.closeDialog() },
      ]);
      return;
    }
    if (npc.ko > 0) { toast(`${npc.name} 昏过去了……`, ''); return; }
    openInmateDialog(npc);
  }

  function openInmateDialog(inm) {
    const opts = [];
    // 商店
    for (const s of inm.shop) {
      if (s.stock <= 0) continue;
      const def = Items.get(s.itemId);
      opts.push({
        label: `购买 ${def.name}${def.contraband ? ' ⚠' : ''} (剩${s.stock})`,
        icon: s.itemId, price: s.price,
        disabled: player.money < s.price,
        fn: () => {
          if (player.money < s.price) return;
          if (!player.addItem(s.itemId)) { toast('背包满了！', 'bad'); return; }
          player.money -= s.price;
          s.stock--;
          AudioSys.sfx('cash');
          toast(`买到了 ${def.name}`, 'good');
          UI.refreshInv(); UI.updateHUD();
          openInmateDialog(inm);
        },
      });
    }
    // 委托
    if (inm.favor && !inm.favor.done) {
      const f = inm.favor;
      if (player.hasItem(f.itemId)) {
        opts.push({
          label: `交付委托：${Items.get(f.itemId).name} → 报酬 $${f.reward}`,
          icon: f.itemId,
          fn: () => {
            player.removeItem(f.itemId);
            player.money += f.reward;
            f.done = true;
            AudioSys.sfx('cash');
            toast(`完成了 ${inm.name} 的委托！+$${f.reward}`, 'good');
            UI.refreshInv(); UI.updateHUD();
            UI.closeDialog();
          },
        });
      } else {
        opts.push({ label: `📜 委托：${f.text} (报酬 $${f.reward})`, disabled: true, fn: () => {} });
      }
    }
    opts.push({ label: '闲聊', fn: () => {
      UI.showDialog(inm.name, inm.chatLines[Math.floor(Math.random() * inm.chatLines.length)], [
        { label: '继续', fn: () => openInmateDialog(inm) },
        { label: '离开', fn: () => UI.closeDialog() },
      ]);
    }});
    opts.push({ label: '离开', fn: () => UI.closeDialog() });
    UI.showDialog(inm.name + '（狱友）', '「需要点什么？我这儿货很全。」', opts);
  }

  // ---- 搜身 KO 狱警 ----
  function searchGuard(g) {
    const opts = [];
    if (g.keyType && !g.molded && player.hasItem('wax')) {
      const moldId = { keyRed: 'moldRed', keyYellow: 'moldYellow', keyGreen: 'moldGreen' }[g.keyType];
      opts.push({
        label: `用蜡块拓印他的${Items.get(g.keyType).name}`,
        icon: moldId,
        fn: () => {
          player.removeItem('wax');
          player.addItem(moldId);
          g.molded = true;
          player.crimeFlash = 1.2;
          AudioSys.sfx('craft');
          toast(`拓下了${Items.get(moldId).name}！钥匙放回去了`, 'good');
          UI.refreshInv();
          UI.closeDialog();
        },
      });
    } else if (g.keyType && !g.molded) {
      opts.push({ label: `他身上有${Items.get(g.keyType).name}——需要【蜡块】才能拓模`, disabled: true, fn: () => {} });
    }
    if (!g.lootedCash) {
      opts.push({ label: '摸走一点现金', icon: 'money', fn: () => {
        g.lootedCash = true;
        const amt = 5 + Math.floor(Math.random() * 12);
        player.money += amt;
        player.crimeFlash = 1.2;
        AudioSys.sfx('cash');
        toast(`+$${amt}`, 'good');
        UI.updateHUD();
        UI.closeDialog();
      }});
    }
    opts.push({ label: '离开', fn: () => UI.closeDialog() });
    UI.showDialog(g.name + '（昏迷）', '他晕得很彻底，但很快会醒……动作要快。', opts);
  }

  // ------------------------------------------------------------
  // 空格：攻击 / 工具
  // ------------------------------------------------------------
  function action() {
    if (player.attackCd > 0) return;
    player.attackCd = 0.42;
    const tool = heldTool();
    const f = facingTile();
    const t = World.get(f.x, f.y);

    // 换装
    if (heldIs('uniformGuard')) { toggleDisguise(); return; }
    if (heldIs('uniformInmate') && player.disguised) { toggleDisguise(); return; }
    // 吃东西
    const heldDef = player.heldItem ? Items.get(player.heldItem.id) : null;
    if (heldDef && heldDef.food) { consumeHeld(heldDef); return; }

    // 工具优先作用于目标格
    if ((tool === 'pickaxe' || tool === 'pickCrude') && t === 'wallOuter') return chipWall(f.x, f.y, tool);
    if ((tool === 'cutters' || tool === 'cuttersHD') && t === 'fence') return cutFence(f.x, f.y, tool);
    if ((tool === 'shovel' || tool === 'shovelCrude')) {
      const c = World.cellList[playerCell];
      if (Math.abs(player.x - (c.bed.x + 0.5)) < 2 && Math.abs(player.y - (c.bed.y + 0.5)) < 2) {
        Systems.digTunnel();
        return;
      }
    }

    // 攻击
    const npc = nearestNPC(1.35);
    if (npc && npc.ko <= 0) return attackNPC(npc);
    AudioSys.sfx('swing');
  }

  function toggleDisguise() {
    player.disguised = !player.disguised;
    AudioSys.sfx('search');
    if (player.disguised) toast('换上了狱警制服！禁区随便走（但别靠太近露馅）', 'good');
    else toast('换回了囚服', '');
  }

  function consumeHeld(def) {
    const slot = player.heldItem;
    slot.count--;
    if (slot.count <= 0) player.inv[player.sel] = null;
    player.hp = Math.min(100, player.hp + def.food.hp);
    player.stamina = Math.min(100, player.stamina + def.food.stam);
    AudioSys.sfx(def.id === 'energyDrink' || def.id === 'coffee' ? 'drink' : 'eat');
    floatText(player.x, player.y - 1, `❤+${def.food.hp}`, '#ff7070');
    UI.refreshInv(); UI.updateHUD();
  }

  function chipWall(x, y, tool) {
    if (player.stamina < 4) { toast('体力不足', 'bad'); return; }
    player.stamina -= 4;
    player.crimeFlash = 1.2;
    const m = World.getMeta(x, y);
    m.dmg = (m.dmg || 0) + (tool === 'pickaxe' ? 18 : 8);
    AudioSys.sfx('chip');
    Systems.wearTool(player.heldItem, tool === 'pickaxe' ? 0.06 : 0.12);
    if (m.dmg >= (World.TILES.wallOuter.hp || 120)) {
      World.set(x, y, 'wallHole');
      AudioSys.sfx('breakBlock');
      toast('墙被凿穿了！记得用海报遮住', 'good');
    }
    UI.updateHUD();
  }

  function cutFence(x, y, tool) {
    if (player.stamina < 3) { toast('体力不足', 'bad'); return; }
    player.stamina -= 3;
    player.crimeFlash = 1.2;
    const m = World.getMeta(x, y);
    m.dmg = (m.dmg || 0) + (tool === 'cuttersHD' ? 20 : 9);
    AudioSys.sfx('cut');
    Systems.wearTool(player.heldItem, tool === 'cuttersHD' ? 0.05 : 0.12);
    if (m.dmg >= (World.TILES.fence.hp || 70)) {
      World.set(x, y, 'fenceCut');
      AudioSys.sfx('breakBlock');
      toast('围栏剪开了！快跑！', 'good');
      player.escapeMethod = '剪开围栏';
    }
    UI.updateHUD();
  }

  function attackNPC(npc) {
    const wDef = player.heldItem ? Items.get(player.heldItem.id) : null;
    const dmg = 6 + player.str * 0.18 + (wDef && wDef.weapon ? wDef.damage : 0);
    npc.hp -= dmg;
    player.crimeFlash = 1.4;
    player.stamina = Math.max(0, player.stamina - 5);
    AudioSys.sfx('punch');
    floatText(npc.x, npc.y - 1, `-${Math.floor(dmg)}`, '#ff5050');
    if (wDef && wDef.weapon) Systems.wearTool(player.heldItem, 0.07);
    if (npc.hp <= 0) {
      npc.ko = npc instanceof Guard ? 25 : 40;
      npc.spotted = false;
      npc.hp = 0;
      AudioSys.sfx('ko');
      toast(`${npc.name} 被打晕了！`, 'good');
      if (npc instanceof Guard) toast('趁他昏迷搜身(E)，可以拓钥匙模！', '');
    } else if (npc instanceof Guard) {
      Systems.addHeat(20);
    }
    UI.updateHUD();
  }

  function dropHeld() {
    const s = player.heldItem;
    if (!s) return;
    s.count--;
    if (s.count <= 0) player.inv[player.sel] = null;
    AudioSys.sfx('drop');
    toast(`丢掉了 ${Items.get(s.id).name}`, '');
    UI.refreshInv();
  }

  // ------------------------------------------------------------
  // 违禁品探测器
  // ------------------------------------------------------------
  let detectorCd = 0;
  function checkDetector(dt) {
    if (detectorCd > 0) { detectorCd -= dt; return; }
    if (World.get(player.tx, player.ty) === 'detector') {
      const hasContraband = player.inv.some(s => s && Items.get(s.id).contraband);
      if (hasContraband && !player.disguised) {
        detectorCd = 3;
        Systems.addHeat(45);
        AudioSys.sfx('siren1');
        toast('🚨 探测器发现你身上的违禁品！', 'bad');
      }
    }
  }

  // ------------------------------------------------------------
  // 提示层
  // ------------------------------------------------------------
  function toast(text, kind) {
    const box = document.getElementById('toasts');
    const d = document.createElement('div');
    d.className = 'toast' + (kind ? ' ' + kind : '');
    d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { d.style.opacity = 0; d.style.transition = 'opacity .5s'; }, 2600);
    setTimeout(() => d.remove(), 3200);
  }
  function banner(text) {
    const b = document.getElementById('objective-banner');
    b.textContent = text;
    b.classList.remove('hidden');
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = '';
  }
  function floatText(x, y, text, color) {
    floatTexts.push({ x, y, text, color, t: 1.4 });
  }
  function fadeSequence(mid) {
    const f = document.getElementById('fade-overlay');
    f.style.opacity = 1;
    setTimeout(() => { mid(); f.style.opacity = 0; }, 700);
  }

  // ------------------------------------------------------------
  // 互动提示文本
  // ------------------------------------------------------------
  function updatePrompt() {
    if (UI.invOpen || UI.dialogOpen) { UI.setPrompt(null); return; }
    const npc = nearestNPC(1.4);
    if (npc) {
      if (npc.ko > 0) UI.setPrompt(`<b>[E]</b> 搜查 ${npc.name}`);
      else if (npc instanceof Guard) UI.setPrompt(`<b>[E]</b> 和 ${npc.name} 说话`);
      else UI.setPrompt(`<b>[E]</b> ${npc.name} — 交易/委托/闲聊`);
      return;
    }
    const f = facingTile();
    const t = World.get(f.x, f.y);
    const d = World.def(f.x, f.y);
    const c = World.cellList[playerCell];
    let msg = null;
    if (d.door) {
      if (t === 'door' || t === 'doorOpen' || t === 'barsOpen') msg = '<b>[E]</b> 开门';
      else msg = '<b>[E]</b> 开锁的门';
    }
    else if (d.use === 'bed' && f.x === c.bed.x && f.y === c.bed.y) msg = '<b>[E]</b> 床 — 睡觉/放假人/挖地道';
    else if (d.use === 'bed') msg = '<b>[E]</b> 床';
    else if (d.use === 'desk' && f.x === c.desk.x && f.y === c.desk.y) msg = '<b>[E]</b> 你的书桌 — 打开暗格';
    else if (d.use === 'desk') msg = '<b>[E]</b> 搜查书桌 <span style="color:#ff8080">(犯罪)</span>';
    else if (d.use === 'counter') msg = '<b>[E]</b> 配餐台 — 领餐';
    else if (d.use === 'table') msg = player.hasItem('foodTray') ? '<b>[E]</b> 在餐桌吃饭' : null;
    else if (d.use === 'weights') msg = '<b>[E]</b> 举重 — 练力量';
    else if (d.use === 'treadmill') msg = '<b>[E]</b> 跑步机 — 练速度';
    else if (d.use === 'bookshelf') msg = '<b>[E]</b> 读书 — 涨智力';
    else if (d.use === 'washer') msg = '<b>[E]</b> 洗衣机';
    else if (d.use === 'basket') msg = '<b>[E]</b> 洗衣篮 — 取活/交活';
    else if (d.use === 'chest') msg = '<b>[E]</b> 打开箱子' + (World.isRestricted(f.x, f.y) ? ' <span style="color:#ff8080">(禁区)</span>' : '');
    else if (d.use === 'shower') msg = '<b>[E]</b> 淋浴';
    else if (d.use === 'medbed') msg = '<b>[E]</b> 医疗床 — 治疗';
    else if (d.use === 'hole') msg = Systems.tunnel.open ? '<b>[E]</b> 🕳 钻进地道！' : '<b>[E]</b> 地道洞口';
    else if (d.use === 'wallHole') msg = heldIs('poster') ? '<b>[E]</b> 用海报遮住墙洞' : '墙洞 — 可以钻过去';
    else if (d.use === 'posterWall') msg = World.getMeta(f.x, f.y).hiddenHole ? '<b>[E]</b> 掀开海报' : null;
    else if (t === 'wallOuter') {
      const tool = heldTool();
      if (tool === 'pickaxe' || tool === 'pickCrude') {
        const m = World.getMeta(f.x, f.y);
        msg = `<b>[空格]</b> 凿墙 (${Math.floor((m.dmg || 0) / (World.TILES.wallOuter.hp) * 100)}%) <span style="color:#ff8080">(犯罪)</span>`;
      }
    }
    else if (t === 'fence') {
      const tool = heldTool();
      if (tool === 'cutters' || tool === 'cuttersHD') {
        const m = World.getMeta(f.x, f.y);
        msg = `<b>[空格]</b> 剪围栏 (${Math.floor((m.dmg || 0) / (World.TILES.fence.hp) * 100)}%) <span style="color:#ff8080">(犯罪)</span>`;
      } else msg = '铁丝围栏 — 需要剪钳';
    }
    if (!msg && player.heldItem) {
      const hd = Items.get(player.heldItem.id);
      if (hd.food) msg = '<b>[空格]</b> 吃掉 ' + hd.name;
      if (hd.id === 'uniformGuard') msg = '<b>[空格]</b> ' + (player.disguised ? '脱下制服' : '换上狱警制服');
    }
    UI.setPrompt(msg);
  }

  // ------------------------------------------------------------
  // 主循环
  // ------------------------------------------------------------
  function loop(now) {
    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    if (running && !Systems.escaped) {
      if (!sleeping && !UI.dialogOpen && !UI.invOpen) {
        player.update(dt, input);
      } else {
        player.moving = false;
      }
      for (const g of guards) g.update(dt);
      for (const i of inmates) i.update(dt);
      Systems.update(dt);
      checkDetector(dt);
      Systems.checkEscape();
      if (showerCd > 0) showerCd -= dt;
      updatePrompt();
      UI.updateHUD();
      // 浮动文字
      for (const ft of floatTexts) { ft.t -= dt; ft.y -= dt * 0.8; }
      floatTexts = floatTexts.filter(f => f.t > 0);
    }
    render();
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------
  // 渲染
  // ------------------------------------------------------------
  let camX = 0, camY = 0;
  function render() {
    if (!player) return;
    ctx.fillStyle = '#0d0d10';
    ctx.fillRect(0, 0, W, H);

    // 相机
    const targetX = player.x * TS - W / 2;
    const targetY = player.y * TS - H / 2;
    camX += (targetX - camX) * 0.12;
    camY += (targetY - camY) * 0.12;
    const maxX = World.W * TS - W, maxY = World.H * TS - H;
    camX = Math.max(Math.min(camX, maxX < 0 ? maxX / 2 : maxX), maxX < 0 ? maxX / 2 : 0);
    camY = Math.max(Math.min(camY, maxY < 0 ? maxY / 2 : maxY), maxY < 0 ? maxY / 2 : 0);

    const x0 = Math.max(0, Math.floor(camX / TS));
    const y0 = Math.max(0, Math.floor(camY / TS));
    const x1 = Math.min(World.W - 1, Math.ceil((camX + W) / TS));
    const y1 = Math.min(World.H - 1, Math.ceil((camY + H) / TS));

    // 图块
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = World.get(x, y);
        const tex = Tex.tiles[t] || Tex.tiles.grass;
        const sx = Math.floor(x * TS - camX), sy = Math.floor(y * TS - camY);
        ctx.drawImage(tex, sx, sy, TS, TS);
        // 破坏裂纹
        const m = World.getMeta(x, y);
        if (m.dmg > 0) {
          const hpMax = World.TILES[t] ? (World.TILES[t].hp || 100) : 100;
          const stage = Math.min(2, Math.floor(m.dmg / hpMax * 3));
          ctx.drawImage(Tex.cracks[stage], sx, sy, TS, TS);
        }
      }
    }

    // 当前时段目标区域指示
    drawZoneMarker();

    // 实体（按 y 排序）
    const ents = [player, ...inmates, ...guards].sort((a, b) => a.y - b.y);
    for (const e of ents) drawEntity(e);

    // 浮动文字
    ctx.font = 'bold 17px "ZCOOL QingKe HuangYou", monospace';
    ctx.textAlign = 'center';
    for (const ft of floatTexts) {
      ctx.globalAlpha = Math.min(1, ft.t);
      ctx.fillStyle = '#000';
      ctx.fillText(ft.text, ft.x * TS - camX + 2, ft.y * TS - camY + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x * TS - camX, ft.y * TS - camY);
    }
    ctx.globalAlpha = 1;

    // 昼夜光照
    drawLighting();
  }

  function drawZoneMarker() {
    const p = Systems.currentPeriod;
    if (!p.zone) return;
    let zn = p.zone;
    if (zn === 'cell') zn = 'cell' + playerCell;
    const z = World.zones[zn];
    if (!z) return;
    const t = performance.now() / 500;
    ctx.strokeStyle = `rgba(120, 230, 120, ${0.35 + 0.2 * Math.sin(t)})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(z.x1 * TS - camX, z.y1 * TS - camY, (z.x2 - z.x1 + 1) * TS, (z.y2 - z.y1 + 1) * TS);
    ctx.setLineDash([]);
    // 屏幕外方向箭头
    const cx = (z.x1 + z.x2 + 1) / 2 * TS - camX;
    const cy = (z.y1 + z.y2 + 1) / 2 * TS - camY;
    if (cx < 0 || cx > W || cy < 0 || cy > H) {
      const px = player.x * TS - camX, py = player.y * TS - camY;
      const ang = Math.atan2(cy - py, cx - px);
      const ax = px + Math.cos(ang) * 90, ay = py + Math.sin(ang) * 90;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(120, 230, 120, ${0.6 + 0.3 * Math.sin(t)})`;
      ctx.beginPath();
      ctx.moveTo(12, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawEntity(e) {
    const sx = e.x * TS - camX, sy = e.y * TS - camY;
    // 阴影
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + TS * 0.32, TS * 0.3, TS * 0.12, 0, 0, 7);
    ctx.fill();

    if (e.ko > 0) {
      const spr = e instanceof Guard ? Tex.koChars.guard : Tex.koChars.inmate;
      ctx.drawImage(spr, sx - TS * 0.6, sy - TS * 0.35, TS * 1.2, TS * 0.85);
      // 头顶星星
      const t = performance.now() / 300;
      ctx.fillStyle = '#ffe27a';
      ctx.font = '16px monospace';
      ctx.fillText('✶', sx + Math.sin(t) * 10, sy - TS * 0.5);
      return;
    }
    let set;
    if (e === player) set = player.disguised ? Tex.chars.playerGuard : Tex.chars.player;
    else if (e instanceof Guard) set = Tex.chars.guard;
    else set = Tex.chars[e.skin] || Tex.chars.inmateA;
    const frames = set[e.dir] || set.front;
    const spr = frames[e.moving ? e.frame : 0];
    const dw = TS * 0.95, dh = dw * 22 / 16;
    ctx.save();
    if (e.dir === 'side' && e.flip) {
      ctx.translate(sx, 0); ctx.scale(-1, 1); ctx.translate(-sx, 0);
    }
    ctx.drawImage(spr, sx - dw / 2, sy - dh + TS * 0.38, dw, dh);
    ctx.restore();

    // 名字（狱警红色/囚犯白）
    if (e !== player && e.dist(player) < 5) {
      ctx.font = '13px "ZCOOL QingKe HuangYou", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillText(e.name, sx + 1, sy - dh + TS * 0.3 + 1);
      ctx.fillStyle = e instanceof Guard ? '#ff9c9c' : '#d0e8ff';
      ctx.fillText(e.name, sx, sy - dh + TS * 0.3);
    }
    // 狱警警觉标记
    if (e instanceof Guard && e.state === 'chase') {
      ctx.drawImage(Tex.marker.alert, sx - 5, sy - dh + TS * 0.1 - 14, 10, 15);
    }
    // 有委托的狱友头顶问号
    if (e instanceof Inmate && e.favor && !e.favor.done && !Game.player.hasItem(e.favor.itemId)) {
      const bob = Math.sin(performance.now() / 350) * 3;
      ctx.drawImage(Tex.marker.question, sx - 6, sy - dh + TS * 0.1 - 16 + bob, 12, 15);
    }
  }

  function drawLighting() {
    const min = Systems.minutes;
    let darkness = 0;
    if (min >= 21 * 60) darkness = Math.min(0.78, (min - 21 * 60) / 60 * 0.78);
    else if (min < 5 * 60) darkness = 0.78;
    else if (min < 7 * 60) darkness = Math.max(0, 0.78 * (1 - (min - 5 * 60) / 120));
    if (Systems.alarm) darkness = Math.max(darkness, 0.25);

    if (darkness <= 0.02) return;

    // 用离屏画布做灯光洞
    const lc = drawLighting._c || (drawLighting._c = document.createElement('canvas'));
    if (lc.width !== W || lc.height !== H) { lc.width = W; lc.height = H; }
    const lg = lc.getContext('2d');
    lg.clearRect(0, 0, W, H);
    lg.fillStyle = `rgba(8, 10, 30, ${darkness})`;
    lg.fillRect(0, 0, W, H);
    lg.globalCompositeOperation = 'destination-out';
    const lightsArr = [...World.lights, { x: player.x, y: player.y, r: player.hasItem('flashlight') ? 5 : 2.6 }];
    for (const L of lightsArr) {
      const lx = L.x * TS - camX, ly = L.y * TS - camY;
      const lr = L.r * TS;
      if (lx < -lr || lx > W + lr || ly < -lr || ly > H + lr) continue;
      const grad = lg.createRadialGradient(lx, ly, lr * 0.15, lx, ly, lr);
      grad.addColorStop(0, 'rgba(0,0,0,0.95)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = grad;
      lg.beginPath(); lg.arc(lx, ly, lr, 0, 7); lg.fill();
    }
    lg.globalCompositeOperation = 'source-over';
    ctx.drawImage(lc, 0, 0);

    // 警报红光
    if (Systems.alarm) {
      const pulse = 0.10 + 0.08 * Math.sin(performance.now() / 200);
      ctx.fillStyle = `rgba(255, 30, 30, ${pulse})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ------------------------------------------------------------
  // 标题界面
  // ------------------------------------------------------------
  function initTitle() {
    resize();
    // 标题背景：平铺草地+围栏图案
    const bg = document.getElementById('title-bg');
    const patC = document.createElement('canvas');
    patC.width = 128; patC.height = 128;
    const pg = patC.getContext('2d');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const t = (x + y) % 7 === 0 ? Tex.tiles.fence : ((x * 3 + y) % 5 === 0 ? Tex.tiles.grass2 : Tex.tiles.grass);
      pg.drawImage(t, x * 32, y * 32, 32, 32);
    }
    bg.style.background = `url(${patC.toDataURL()})`;
    bg.style.backgroundSize = '256px';
    bg.style.filter = 'brightness(0.55)';
    bg.style.imageRendering = 'pixelated';

    document.getElementById('start-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      AudioSys.init();
      AudioSys.sfx('click');
      document.getElementById('title-screen').classList.add('hidden');
      start();
    });
    document.getElementById('help-btn').addEventListener('click', () => {
      AudioSys.init();
      AudioSys.sfx('click');
      document.getElementById('help-screen').classList.remove('hidden');
    });
    document.getElementById('help-close').addEventListener('click', () => {
      AudioSys.sfx('click');
      document.getElementById('help-screen').classList.add('hidden');
    });
  }

  window.addEventListener('DOMContentLoaded', initTitle);

  return {
    toast, banner, floatText, fadeSequence, restockShops, npcOpenDoor,
    get player() { return player; },
    get guards() { return guards; },
    get inmates() { return inmates; },
    get playerCell() { return playerCell; },
    get sleeping() { return sleeping; },
    get caughtLock() { return caughtLock; },
    set caughtLock(v) { caughtLock = v; },
  };
})();
