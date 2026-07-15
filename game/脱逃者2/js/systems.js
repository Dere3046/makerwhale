// ============================================================
// systems.js — 作息表 / 热度 / 点名 / 工作 / 越狱路线 / 禁闭
// ============================================================
'use strict';

const Systems = (() => {
  // ---------------- 时间 ----------------
  // 1 游戏分钟 = 1.0 真实秒
  let day = 1;
  let minutes = 6 * 60;   // 06:00 起床
  let minAcc = 0;

  // 作息表（脱逃者式）
  const SCHEDULE = [
    { start: 6 * 60, end: 7 * 60, name: '自由时间', zone: null },
    { start: 7 * 60, end: 8 * 60, name: '早点名', zone: 'rollcall', mandatory: true },
    { start: 8 * 60, end: 9 * 60, name: '早餐时间', zone: 'canteen', mandatory: true },
    { start: 9 * 60, end: 12 * 60, name: '工作时间(洗衣房)', zone: 'laundry', mandatory: true },
    { start: 12 * 60, end: 13 * 60, name: '午餐时间', zone: 'canteen', mandatory: true },
    { start: 13 * 60, end: 15 * 60, name: '自由时间', zone: null },
    { start: 15 * 60, end: 17 * 60, name: '锻炼时间', zone: 'yard', mandatory: true },
    { start: 17 * 60, end: 18 * 60, name: '淋浴时间', zone: 'shower', mandatory: true },
    { start: 18 * 60, end: 19 * 60, name: '晚餐时间', zone: 'canteen', mandatory: true },
    { start: 19 * 60, end: 21 * 60, name: '自由时间', zone: null },
    { start: 21 * 60, end: 22 * 60, name: '晚点名', zone: 'rollcall', mandatory: true },
    { start: 22 * 60, end: 24 * 60, name: '熄灯就寝', zone: 'cell', mandatory: true },
    { start: 0, end: 6 * 60, name: '熄灯就寝', zone: 'cell', mandatory: true },
  ];

  let currentPeriod = SCHEDULE[0];
  let attendance = 0;      // 本时段出勤累计秒
  let periodLen = 1;
  let periodTicked = 0;

  // ---------------- 热度 ----------------
  let heat = 0;
  let alarm = false;
  let alarmT = 0;

  // ---------------- 越狱状态 ----------------
  let tunnel = { progress: 0, need: 10, timberUsed: 0, open: false };
  let escaped = false;

  // ---------------- 工作 ----------------
  let jobCarrying = null;   // 手上有没有脏衣服流程由物品驱动
  let jobDoneToday = 0;

  const fmt = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
  const isNight = () => minutes >= 22 * 60 || minutes < 6 * 60;

  function periodFor(m) {
    for (const p of SCHEDULE) if (m >= p.start && m < p.end) return p;
    return SCHEDULE[0];
  }

  function playerInPeriodZone() {
    const p = Game.player;
    const z = currentPeriod.zone;
    if (!z) return true;
    if (z === 'cell') return World.inZone('cell' + Game.playerCell, p.tx, p.ty) || Game.sleeping;
    if (z === 'yard') return World.inZone('yard', p.tx, p.ty) || World.inZone('yardGym', p.tx, p.ty);
    return World.inZone(z, p.tx, p.ty);
  }

  function update(dt) {
    if (escaped) return;
    minAcc += dt;
    while (minAcc >= 1.0) {
      minAcc -= 1.0;
      tickMinute();
    }
    // 出勤统计
    periodTicked += dt;
    if (playerInPeriodZone()) attendance += dt;

    // 警报计时
    if (alarm) {
      alarmT -= dt;
      if (alarmT <= 0) setAlarm(false);
    }

    // 熄灯期间在外面游荡（有假人可豁免部分）
    if (isNight() && !Game.sleeping && !playerInPeriodZone() && !Game.player.disguised) {
      nightTimer += dt;
      if (nightTimer > 12) {
        nightTimer = 0;
        const c = World.cellList[Game.playerCell];
        const dummy = World.get(c.bed.x, c.bed.y) === 'bedDummy';
        if (!dummy) { addHeat(6); Game.toast('熄灯后不在牢房，警卫起疑了！', 'bad'); }
      }
    }
  }
  let nightTimer = 0;

  function tickMinute() {
    minutes++;
    if (minutes >= 24 * 60) { minutes = 0; }
    const p = periodFor(minutes);
    if (p !== currentPeriod) {
      endPeriod(currentPeriod);
      currentPeriod = p;
      attendance = 0; periodTicked = 0;
      periodLen = (p.end - p.start) * 1.0;
      announcePeriod(p);
    }
    // 热度自然衰减
    if (!alarm && heat > 0) heat = Math.max(0, heat - 0.35);
    UI.updateHUD();
  }

  function announcePeriod(p) {
    Game.banner(p.name);
    if (p.name.includes('点名')) AudioSys.sfx('bell');
    else if (p.zone === 'canteen') AudioSys.sfx('bell');
    else if (p.name.includes('熄灯')) { AudioSys.sfx('whistle'); lockCells(true); }
    else AudioSys.sfx('whistle');
    if (p.start === 6 * 60) { lockCells(false); newDay(); }
    if (p.zone && p.name !== '熄灯就寝') Game.toast(`请前往：${zoneLabel(p.zone)}`, '');
    AudioSys.setNight(isNight());
  }

  function zoneLabel(z) {
    return { rollcall: '走廊点名区', canteen: '食堂', laundry: '洗衣房', yard: '院子', shower: '淋浴间', cell: '自己的牢房' }[z] || z;
  }

  function endPeriod(p) {
    if (p.mandatory && p.zone !== 'cell') {
      const ratio = attendance / Math.max(20, periodTicked);
      if (ratio < 0.3) {
        addHeat(15);
        Game.toast(`缺席「${p.name}」，警戒热度上升！`, 'bad');
      }
    }
  }

  function lockCells(locked) {
    for (const c of World.cellList) {
      const t = World.get(c.door.x, c.door.y);
      if (locked && t === 'barsOpen') World.set(c.door.x, c.door.y, 'barsClosed');
      if (!locked && t === 'barsClosed') World.set(c.door.x, c.door.y, 'barsOpen');
    }
    if (!locked) AudioSys.sfx('doorMetal');
  }

  function newDay() {
    day++;
    jobDoneToday = 0;
    Game.restockShops();
    Game.toast(`第 ${day} 天开始了`, 'good');
  }

  // ---------------- 热度 ----------------
  function addHeat(v) {
    heat = Math.min(100, heat + v);
    if (heat >= 90 && !alarm) setAlarm(true);
    UI.updateHUD();
  }
  function setAlarm(on) {
    alarm = on;
    if (on) {
      alarmT = 45;
      AudioSys.setAlarm(true);
      AudioSys.sfx('siren1');
      Game.banner('🚨 警 报 🚨');
      Game.toast('全监狱警戒！狱警正在追捕你！', 'bad');
    } else {
      AudioSys.setAlarm(false);
      heat = Math.min(heat, 60);
      Game.toast('警报解除了……先低调一阵子。', '');
    }
    UI.updateHUD();
  }

  function witnessCrime(guard) {
    addHeat(35);
    Game.player.crimeFlash = 0;
    Game.toast(`${guard.name} 目击了你的行为！`, 'bad');
    AudioSys.sfx('whistle');
  }
  let restrictedAcc = 0;
  function seenInRestricted(guard, dt) {
    restrictedAcc += dt;
    if (restrictedAcc > 1.2) {
      restrictedAcc = 0;
      addHeat(9);
      Game.toast('你在禁区被发现了！', 'bad');
    }
  }
  let nightSeenAcc = 0;
  function seenAtNight(guard, dt) {
    nightSeenAcc += dt;
    if (nightSeenAcc > 1.5) {
      nightSeenAcc = 0;
      addHeat(7);
      Game.toast('熄灯后被巡逻狱警看到了！', 'bad');
    }
  }
  function evidenceFound(guard, x, y, type) {
    const names = { hole: '地道洞口', wallHole: '墙洞', fenceCut: '剪开的围栏', body: '昏迷的同事' };
    addHeat(30);
    Game.toast(`${guard.name} 发现了${names[type] || '异常'}！`, 'bad');
    AudioSys.sfx('whistle');
    if (type !== 'body') {
      // 30 秒后修复
      setTimeout(() => repairEvidence(x, y, type), 30000);
    }
  }
  function repairEvidence(x, y, type) {
    const cur = World.get(x, y);
    if (type === 'hole' && cur === 'hole') { World.set(x, y, 'floorCell'); tunnel.progress = 0; tunnel.open = false; }
    if (type === 'wallHole' && cur === 'wallHole') World.set(x, y, 'wallOuter');
    if (type === 'fenceCut' && cur === 'fenceCut') World.set(x, y, 'fence');
    Game.toast('维修工修复了破损处……', 'bad');
  }

  // ---------------- 被抓 ----------------
  function catchPlayer(guard) {
    if (Game.caughtLock) return;
    Game.caughtLock = true;
    AudioSys.sfx('caught');
    AudioSys.setAlarm(false);
    alarm = false;
    const p = Game.player;
    // 没收违禁品（书桌暗格里的不动）
    let confiscated = 0;
    for (let i = 0; i < p.inv.length; i++) {
      const s = p.inv[i];
      if (s && Items.get(s.id).contraband) { p.inv[i] = null; confiscated++; }
    }
    if (p.disguised) { p.disguised = false; }
    Game.fadeSequence(() => {
      // 关禁闭（蹲完直接送回自己牢房）
      const c = World.cellList[Game.playerCell];
      p.x = c.x1 + 1.5; p.y = c.y1 + 1.5;
      p.hp = Math.max(30, p.hp);
      heat = 0;
      // 时间流逝 3 小时
      minutes = (minutes + 180) % (24 * 60);
      currentPeriod = periodFor(minutes);
      attendance = 0; periodTicked = 0;
      Game.toast(`被抓进禁闭室！没收了 ${confiscated} 件违禁品`, 'bad');
      Game.banner('禁 闭');
      UI.updateHUD();
      setTimeout(() => { Game.caughtLock = false; }, 2000);
    });
  }

  // ---------------- NPC 作息区域 ----------------
  function npcZoneFor(npc) {
    const z = currentPeriod.zone;
    if (z === 'cell') return 'cell' + npc.cellIdx;
    if (z === 'rollcall') return 'rollcall';
    if (z === 'laundry') return Math.random() < 0.5 ? 'laundry' : 'gym'; // 囚犯各有工作，简化
    if (z) return z;
    // 自由时间随机逛
    const opts = ['yard', 'gym', 'canteen', 'library'];
    return opts[npc.cellIdx % opts.length];
  }

  // ---------------- 训练 ----------------
  function train(type) {
    const p = Game.player;
    if (p.stamina < 5) { Game.toast('体力不足，先休息或吃点东西', 'bad'); return; }
    p.stamina -= 4;
    let leveled = false;
    if (type === 'str' && p.str < 100) { p.str = Math.min(100, p.str + 1.2); leveled = true; }
    if (type === 'spd' && p.spd < 100) { p.spd = Math.min(100, p.spd + 1.2); leveled = true; }
    if (type === 'int' && p.int < 100) { p.int = Math.min(100, p.int + 1.5); leveled = true; }
    if (leveled) {
      AudioSys.sfx(type === 'int' ? 'levelup' : 'punch');
      const labels = { str: '力量', spd: '速度', int: '智力' };
      Game.floatText(p.x, p.y - 1, `${labels[type]} +`, type === 'int' ? '#b47ae0' : type === 'str' ? '#e05d5d' : '#58b7e6');
    }
    UI.updateHUD();
  }

  // ---------------- 工作（洗衣房） ----------------
  function doJobBasket() {
    const p = Game.player;
    if (p.hasItem('laundryClean')) {
      p.removeItem('laundryClean');
      p.money += 15;
      jobDoneToday++;
      AudioSys.sfx('cash');
      Game.toast('交付干净囚服 +$15', 'good');
    } else if (!p.hasItem('laundry')) {
      if (p.addItem('laundry')) {
        AudioSys.sfx('search');
        Game.toast('取出一件脏囚服，拿去洗衣机', '');
      }
    } else {
      Game.toast('先把手里的脏囚服洗了', '');
    }
    UI.updateHUD();
  }
  function doJobWasher() {
    const p = Game.player;
    if (p.hasItem('laundry')) {
      p.removeItem('laundry');
      p.addItem('laundryClean');
      AudioSys.sfx('craft');
      Game.toast('洗好了！拿回洗衣篮交付', 'good');
    } else {
      Game.toast('没有脏囚服。去洗衣篮取', '');
    }
  }

  // ---------------- 挖地道 ----------------
  function digTunnel() {
    const p = Game.player;
    const held = p.heldItem;
    const tool = held && Items.get(held.id).tool;
    if (tool !== 'shovel' && tool !== 'shovelCrude') { Game.toast('需要手持铲子才能挖', 'bad'); return; }
    if (p.stamina < 6) { Game.toast('体力不足', 'bad'); return; }
    // 需要支撑
    if (tunnel.progress >= 2 * (tunnel.timberUsed + 1) && tunnel.progress < tunnel.need) {
      if (p.hasItem('timber')) {
        p.removeItem('timber');
        tunnel.timberUsed++;
        Game.toast(`用掉 1 根木方支撑地道 (${tunnel.timberUsed}/${Math.floor(tunnel.need / 2)})`, 'good');
      } else {
        Game.toast('地道需要木方支撑！(合成: 木板x2+胶带)', 'bad');
        return;
      }
    }
    p.stamina -= 6;
    p.crimeFlash = 1.2;
    const power = tool === 'shovel' ? 1 : 0.5;
    tunnel.progress = Math.min(tunnel.need, tunnel.progress + power);
    AudioSys.sfx('dig');
    Game.floatText(p.x, p.y - 1, `挖掘 ${Math.floor(tunnel.progress)}/${tunnel.need}`, '#c8a060');
    // 工具磨损
    wearTool(held, 0.08);
    if (tunnel.progress >= tunnel.need) {
      tunnel.open = true;
      Game.toast('地道挖通了！从洞口钻出去吧！', 'good');
      AudioSys.sfx('levelup');
    }
    UI.updateHUD();
  }

  function wearTool(slot, amount) {
    if (!slot) return;
    slot.wear = (slot.wear || 0) + amount;
    if (slot.wear >= 1) {
      Game.toast(`${Items.get(slot.id).name} 用坏了！`, 'bad');
      AudioSys.sfx('breakBlock');
      const p = Game.player;
      const idx = p.inv.indexOf(slot);
      if (idx >= 0) p.inv[idx] = null;
      UI.refreshInv();
    }
  }

  // ---------------- 逃脱判定 ----------------
  function checkEscape() {
    if (escaped) return;
    const p = Game.player;
    if (tunnel.open && p.usedTunnel) { doEscape('地道'); return; }
    const z = World.zones['inside'];
    if (p.tx < z.x1 || p.tx > z.x2 || p.ty < z.y1 || p.ty > z.y2) {
      doEscape(p.escapeMethod || '越墙');
    }
  }
  function doEscape(method) {
    escaped = true;
    AudioSys.setAlarm(false);
    AudioSys.sfx('win');
    UI.showEnd(true, method, day);
  }
  function escapeByTunnel() {
    Game.player.usedTunnel = true;
    doEscape('床下地道');
  }

  return {
    update, addHeat, setAlarm, witnessCrime, seenInRestricted, seenAtNight,
    evidenceFound, catchPlayer, npcZoneFor, train, doJobBasket, doJobWasher,
    digTunnel, wearTool, checkEscape, escapeByTunnel, isNight, fmt,
    get day() { return day; },
    get minutes() { return minutes; },
    get heat() { return heat; },
    get alarm() { return alarm; },
    get currentPeriod() { return currentPeriod; },
    get attendanceRatio() { return Math.min(1, attendance / Math.max(1, periodTicked)); },
    get tunnel() { return tunnel; },
    get escaped() { return escaped; },
  };
})();
