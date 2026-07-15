/* ==========================================================
   game.js —— 核心模拟：区域稳定行动 + 庇护所生存
   ========================================================== */
"use strict";

const Game = (() => {
  const DAY_MS = 5200;          // 1 天的真实毫秒（1x 速度）
  let G = null;                 // 全局状态
  let rafId = null;
  let lastT = 0;

  /* ================= 新开一局 ================= */
  function newGame() {
    const seed = (Math.random() * 1e9) | 0;
    const zones = MAP.generate(seed);

    G = {
      seed,
      day: 1,
      dayFrac: 0,
      speed: 1,
      paused: false,
      over: false,

      emerald: 30,
      rep: 55,
      inflation: 1.0,
      inflationStep: 0.09,
      bought: new Set(),

      hqZone: 0,
      selectedZone: -1,
      focusZone: -1,
      globalIntel: false,

      golemCap: 0,
      tntCharges: 0,
      swordBoost: 0,     // 铁剑层数
      carePacks: 0,

      insurgencyStarted: false,
      peaceLevel: 0,

      // 统计
      stats: { kills: 0, strikes: 0, civCas: 0, donated: 0, scavenges: 0, crafted: 0, stabDone: 0 },

      inv: { wood: 6, stone: 2, cloth: 2, herb: 1, rawfood: 5, meal: 2, water: 4, bandage: 1, medicine: 1, iron: 0, gunpowder: 0, intel: 0 },
      buildings: new Set(),

      survivors: SURVIVOR_DEFS.map(d => ({
        ...d,
        alive: true,
        hunger: 25 + Math.random() * 15,   // 越高越饿
        health: 100,
        mood: 70,
        fatigue: 20 + Math.random() * 15,
        job: "rest",
        away: false,       // 在外搜刮
      })),

      scavPlan: { who: -1, zone: -1 },
      pendingScav: null,

      newsQueue: [],
      eventCooldown: 3,
    };

    // 初始区域状态
    const hq = pickHQ(zones);
    G.hqZone = hq.id;
    hq.stab = 55;
    hq.intel = true;

    for (const z of zones) {
      if (z.id !== hq.id) z.stab = z.adj.has(hq.id) ? 12 + ((Math.random() * 10) | 0) : 0;
    }

    pushNews("你抵达绿石行省。指挥部设在 " + hq.name + "。任务：恢复全境稳定。");
    pushNews("参谋提醒：偏远山区有可疑活动的报告，请尽快建立侦察网络。");
    return G;
  }

  function pickHQ(zones) {
    // 选一个靠中间的城镇当指挥部
    const cities = zones.filter(z => z.isCity);
    cities.sort((a, b) =>
      (Math.abs(a.cx - 30) + Math.abs(a.cy - 19)) - (Math.abs(b.cx - 30) + Math.abs(b.cy - 19)));
    return cities[0] || zones[0];
  }

  /* ================= 主循环 ================= */
  function start() {
    lastT = performance.now();
    cancelAnimationFrame(rafId);
    const loop = (t) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(100, t - lastT);
      lastT = t;
      if (G && !G.paused && !G.over) {
        G.dayFrac += (dt * G.speed) / DAY_MS;
        if (G.dayFrac >= 1) {
          G.dayFrac = 0;
          tickDay();
        }
      }
      MAP.render(G || { selectedZone: -1 }, t);
      UI.frame(t);
    };
    rafId = requestAnimationFrame(loop);
  }

  function stop() { cancelAnimationFrame(rafId); }

  /* ================= 每日推进 ================= */
  function tickDay() {
    G.day++;
    SFX.play("dawn");
    const Z = MAP.zones;

    /* ---- 1. 结算夜间搜刮 ---- */
    resolveScavenge();

    /* ---- 2. 经济 ---- */
    const income = calcIncome();
    G.emerald += income;

    /* ---- 3. 法案每日效果 ---- */
    if (G.bought.has("radio_st")) G.rep = Math.min(100, G.rep + 0.4);
    if (G.bought.has("clinic") && G.day % 3 === 0) { addItem("medicine", 1); pushNews("乡村诊所送来一份药品。"); }

    /* ---- 4. 叛乱 ---- */
    if (!G.insurgencyStarted && G.day >= 6) startInsurgency();
    if (G.insurgencyStarted) insurgencyTick();

    /* ---- 5. 稳定推进 ---- */
    stabilizationTick();

    /* ---- 6. 战斗 ---- */
    combatTick();

    /* ---- 7. 庇护所 ---- */
    shelterTick();
    raidTick();

    /* ---- 8. 设施产出 ---- */
    if (G.buildings.has("rain")) addItem("water", 2);
    if (G.buildings.has("garden") && G.day % 2 === 0) addItem("herb", 1);
    if (G.buildings.has("radio")) G.survivors.forEach(s => { if (s.alive) s.mood = Math.min(100, s.mood + 3); });

    /* ---- 9. 随机事件 ---- */
    G.eventCooldown--;
    if (G.eventCooldown <= 0 && Math.random() < 0.45) {
      G.eventCooldown = 3 + ((Math.random() * 3) | 0);
      fireDailyEvent();
    }

    /* ---- 10. 风味新闻 ---- */
    if (Math.random() < 0.3) pushNews(NEWS_FLAVOR[(Math.random() * NEWS_FLAVOR.length) | 0]);

    /* ---- 11. 冷却与胜负 ---- */
    for (const z of Z) {
      if (z.strikeCd > 0) z.strikeCd--;
      if (z.attackedFlash > 0) z.attackedFlash = Math.max(0, z.attackedFlash - 0.5);
    }
    checkEnd();
    UI.dirtyAll();
  }

  function calcIncome() {
    let inc = 3;
    for (const z of MAP.zones) if (z.stab >= 100) inc += 2;
    if (G.bought.has("market")) inc += 4;
    if (G.bought.has("jobs")) inc += 3;
    return inc;
  }

  /* ================= 叛乱 ================= */
  function startInsurgency() {
    G.insurgencyStarted = true;
    // 距 HQ 最远的区域爆发
    const hq = MAP.zones[G.hqZone];
    let far = null, fd = -1;
    for (const z of MAP.zones) {
      const d = (z.cx - hq.cx) ** 2 + (z.cy - hq.cy) ** 2;
      if (d > fd) { fd = d; far = z; }
    }
    far.insurgents = 8;
    far.stab = Math.min(far.stab, 5);
    SFX.play("hiss");
    SFX.play("alarm");
    pushNews("⚠ 紧急：" + far.name + " 出现苦力怕叛军！多处哨所遇袭！");
    UI.flashWarning();
  }

  function insurgencyTick() {
    const Z = MAP.zones;
    const spreadCut = fxSum("spreadCut");
    const calm = fxSum("calm");
    let totalIns = 0;

    for (const z of Z) {
      if (z.insurgents <= 0) continue;
      totalIns += z.insurgents;

      // 增长
      const growth = 0.13 * (1 - Math.min(0.8, spreadCut));
      z.insurgents = Math.min(40, z.insurgents * (1 + growth) + 0.3);

      // 破坏稳定
      if (z.stab > 0 && z.garrison.length === 0) {
        z.stab = Math.max(0, z.stab - 2.5);
      }

      // 蔓延
      if (z.insurgents >= 10 && Math.random() < 0.13 * (1 - spreadCut)) {
        const targets = [...z.adj].map(i => Z[i]).filter(t => t.insurgents === 0 && t.id !== G.hqZone);
        if (targets.length) {
          const t = targets[(Math.random() * targets.length) | 0];
          t.insurgents = 4;
          z.insurgents -= 4;
          pushNews("⚠ 叛军渗透进了 " + t.name + "！");
          SFX.play("groan");
        }
      }

      // 袭击（掉声望）
      const aggro = 0.22 * (1 - calm);
      if (z.stab > 25 && Math.random() < aggro) {
        const defense = Math.min(0.8, fxSum("defense"));
        const dmg = (3 + Math.random() * 4) * (1 - defense);
        z.stab = Math.max(0, z.stab - dmg * 2);
        G.rep = Math.max(0, G.rep - dmg * 0.8);
        z.attackedFlash = 1;
        pushNews("💥 " + z.name + " 遭到袭击，民心受挫。");
        SFX.play("battle");
      }
    }

    // 叛军控制区拖累声望
    const controlled = Z.filter(z => z.insurgents > 6 && z.stab <= 5).length;
    if (controlled > 0) G.rep = Math.max(0, G.rep - controlled * 0.35);

    G.totalInsurgents = totalIns;
  }

  /* ================= 稳定 ================= */
  function stabilizationTick() {
    const Z = MAP.zones;
    const civMul = 1 + fxSum("stabMul");
    for (const z of Z) {
      if (z.stab >= 100 || z.insurgents > 1) continue;
      // 必须与稳定源相邻（HQ 或稳定度≥70 的区域）
      const nearStable = z.id === G.hqZone ||
        [...z.adj].some(i => Z[i].stab >= 70 || i === G.hqZone);
      if (!nearStable) continue;

      let rate = 2.0 * civMul;
      if (z.focus) rate *= 1.7;
      if (z.isCity) rate *= 0.85;
      const before = z.stab;
      z.stab = Math.min(100, z.stab + rate);

      if (before < 100 && z.stab >= 100) {
        z.stab = 100;
        G.rep = Math.min(100, G.rep + 4);
        G.stats.stabDone++;
        if (z.focus) { z.focus = false; G.focusZone = -1; }
        pushNews("✔ " + z.name + " 恢复稳定！居民挂起了绿旗。（声望+4）");
        SFX.play("levelup");
        MAP.addEffect(z.id, "heal");
      }
    }
  }

  /* ================= 战斗 ================= */
  function combatTick() {
    const milMul = 1 + fxSum("milMul") + G.swordBoost * 0.15;
    for (const z of MAP.zones) {
      if (z.garrison.length === 0) continue;
      if (z.insurgents > 0) {
        // 卫队杀伤
        const power = z.garrison.reduce((a, u) => a + u.hp / 10, 0);
        const kills = Math.min(z.insurgents, power * (1.6 + Math.random()) * milMul);
        z.insurgents = Math.max(0, z.insurgents - kills);
        G.stats.kills += kills;

        // 叛军反击
        const dmg = Math.min(6, z.insurgents * 0.35 * (0.6 + Math.random() * 0.8));
        if (dmg > 0 && z.garrison.length) {
          const u = z.garrison[(Math.random() * z.garrison.length) | 0];
          u.hp -= dmg;
          if (u.hp <= 0) {
            z.garrison.splice(z.garrison.indexOf(u), 1);
            pushNews("☠ 一支卫队在 " + z.name + " 全灭……");
            SFX.play("bad");
          }
        }
        if (kills > 0.5) SFX.play("sword");
        if (z.insurgents <= 0.5) {
          z.insurgents = 0;
          pushNews("✔ " + z.name + " 的叛军被肃清！");
          SFX.play("good");
          G.rep = Math.min(100, G.rep + 2);
        }
      } else {
        // 驻守恢复 & 协助稳定
        z.garrison.forEach(u => u.hp = Math.min(10, u.hp + 1.5));
        if (z.stab < 100) z.stab = Math.min(100, z.stab + 0.8);
      }
    }
  }

  /* ================= 庇护所 ================= */
  function shelterTick() {
    const alive = G.survivors.filter(s => s.alive);
    if (!alive.length) return;

    // 开饭：优先熟食
    for (const s of alive) {
      if (s.away) continue;
      s.hunger += 14;
      if (s.hunger > 45) {
        if (G.inv.meal > 0) {
          G.inv.meal--; s.hunger = Math.max(0, s.hunger - 55);
          s.mood = Math.min(100, s.mood + 3);
        } else if (G.inv.rawfood > 0) {
          G.inv.rawfood--; s.hunger = Math.max(0, s.hunger - 38);
          s.mood = Math.max(0, s.mood - (hasCookOnDuty() ? 2 : 5));
        }
      }
      // 饥饿伤害
      if (s.hunger >= 85) {
        s.health -= 8; s.mood -= 6;
        pushNews("🍖 " + s.name + " 饿得眼冒金星……");
      }

      // 岗位效果
      switch (s.job) {
        case "rest": {
          const bed = G.buildings.has("beds") ? 1.5 : 1;
          s.fatigue = Math.max(0, s.fatigue - 26 * bed);
          s.health = Math.min(100, s.health + 4);
          break;
        }
        case "cook": s.fatigue += 6; break;
        case "craft": s.fatigue += 6; break;
        case "guard": s.fatigue += 10; break;
        case "medic": {
          s.fatigue += 6;
          // 治疗最伤的人
          const patient = alive.filter(x => x !== s && !x.away).sort((a, b) => a.health - b.health)[0];
          if (patient && patient.health < 85) {
            let heal = s.id === 2 ? 16 : 8; // 老周翻倍
            if (G.inv.bandage > 0) { G.inv.bandage--; heal += 10; }
            else if (G.inv.medicine > 0 && patient.health < 50) { G.inv.medicine--; heal += 18; }
            patient.health = Math.min(100, patient.health + heal);
            MAP.addEffect(G.hqZone, "heal");
          }
          break;
        }
      }

      // 疲劳惩罚
      if (s.fatigue >= 90) { s.health -= 5; s.mood -= 5; }
      s.fatigue = Math.min(100, s.fatigue);

      // 心情自然回落/回升
      if (G.rep > 65) s.mood = Math.min(100, s.mood + 1);
      if (G.rep < 30) s.mood = Math.max(0, s.mood - 2);

      // 濒危
      s.health = Math.max(0, Math.min(100, s.health));
      s.mood = Math.max(0, Math.min(100, s.mood));
      if (s.health <= 0) killSurvivor(s, "伤病");
      else if (s.mood <= 0) {
        s.mood = 5;
        s.health -= 10;
        pushNews("💔 " + s.name + " 陷入了深深的消沉……");
      }
    }
  }

  function hasCookOnDuty() {
    return G.survivors.some(s => s.alive && !s.away && s.job === "cook");
  }

  /* ================= 夜袭庇护所 ================= */
  function raidTick() {
    if (!G.insurgencyStarted) return;
    const hq = MAP.zones[G.hqZone];
    const threat = hq.insurgents > 0 ||
      [...hq.adj].some(i => MAP.zones[i].insurgents > 5);
    if (!threat || Math.random() > 0.22) return;

    const guard = G.survivors.find(s => s.alive && !s.away && s.job === "guard");
    const door = G.buildings.has("door");
    let severity = 1;
    if (guard) severity -= 0.45;
    if (door) severity -= 0.4;

    SFX.play("groan");
    if (severity <= 0.2) {
      pushNews("🛡 深夜有人试图闯入庇护所——" + (guard ? guard.name + " 把他们赶跑了！" : "加固的大门纹丝不动。"));
      if (guard && Math.random() < 0.3) {
        guard.health = Math.max(1, guard.health - 8);
        guard.fatigue = Math.min(100, guard.fatigue + 15);
        pushNews("🩹 " + guard.name + " 在扭打中挂了彩。");
      }
      SFX.play("sword");
      return;
    }

    // 物资被抢
    SFX.play("alarm");
    UI.flashWarning();
    const stealable = Object.keys(G.inv).filter(k => (G.inv[k] || 0) > 0);
    const lost = [];
    const times = Math.max(1, Math.round(2 * severity));
    for (let i = 0; i < times && stealable.length; i++) {
      const k = stealable[(Math.random() * stealable.length) | 0];
      const n = Math.min(G.inv[k], 1 + ((Math.random() * 2) | 0));
      G.inv[k] -= n;
      lost.push(ITEMS[k].name + "×" + n);
    }
    G.survivors.forEach(s => { if (s.alive) s.mood = Math.max(0, s.mood - 8); });
    if (guard && Math.random() < 0.5) {
      guard.health = Math.max(1, guard.health - 20);
      pushNews("🩹 " + guard.name + " 为了护住物资受了伤！");
    }
    pushNews("🌙 庇护所遭到夜袭！损失：" + (lost.join("、") || "无") + "。大家一夜无眠。");
  }

  function killSurvivor(s, cause) {
    if (!s.alive) return;
    s.alive = false;
    s.away = false;
    G.rep = Math.max(0, G.rep - 10);
    G.survivors.forEach(o => { if (o.alive) o.mood = Math.max(0, o.mood - 20); });
    pushNews("☠ " + s.name + " 因" + cause + "离开了我们。庇护所一片沉默。（声望-10）");
    SFX.play("death");
    UI.flashWarning();
  }

  /* ================= 夜间搜刮 ================= */
  function planScavenge(who, zoneId) {
    G.scavPlan = { who, zone: zoneId };
  }

  function resolveScavenge() {
    // 上一晚出发的人回来
    const p = G.pendingScav;
    G.pendingScav = null;
    if (p) {
      const s = G.survivors[p.who];
      if (s && s.alive) {
        s.away = false;
        doScavengeResult(s, MAP.zones[p.zone]);
      }
    }
    // 今晚的计划变成出发
    const plan = G.scavPlan;
    if (plan.who >= 0 && plan.zone >= 0) {
      const s = G.survivors[plan.who];
      if (s && s.alive && !s.away) {
        s.away = true;
        s.fatigue = Math.min(100, s.fatigue + 25);
        G.pendingScav = { ...plan };
        SFX.play("steps");
        pushNews("🌙 " + s.name + " 趁夜色出发，前往 " + MAP.zones[plan.zone].name + " 搜刮。");
      }
      G.scavPlan = { who: -1, zone: -1 };
    }
  }

  function doScavengeResult(s, z) {
    G.stats.scavenges++;
    const danger = Math.min(0.65, z.insurgents * 0.02 + (z.stab < 30 ? 0.12 : 0) - (s.id === 3 ? 0.1 : 0));
    const lootTable = TERRAINS[z.terrain].loot;

    // 掉落
    const loot = {};
    let slots = 3 + (s.id === 3 ? 1 : 0) + (z.stab < 40 ? 1 : 0);
    const keys = Object.keys(lootTable);
    for (let i = 0; i < slots; i++) {
      const k = keys[(Math.random() * keys.length) | 0];
      loot[k] = (loot[k] || 0) + 1 + ((Math.random() * lootTable[k]) | 0);
    }
    if (s.id === 0) { // 阿石
      const bonus = Math.random() < 0.5 ? "stone" : "iron";
      loot[bonus] = (loot[bonus] || 0) + 1;
    }
    if (Math.random() < 0.35) loot.intel = (loot.intel || 0) + 1;

    // 情报解锁该区域
    z.intel = true;

    // 事件
    const ev = SCAV_EVENTS[(Math.random() * SCAV_EVENTS.length) | 0];
    UI.showScavEvent(s, z, ev, loot, danger);
  }

  // UI 在事件选择后调用
  function finishScavenge(s, z, loot, extraFx, danger) {
    SFX.play("rummage");
    let hurtMsg = "";
    const dangerTotal = danger + (extraFx.danger || 0);
    if (Math.random() < dangerTotal) {
      const dmg = 15 + Math.random() * 30;
      s.health = Math.max(1, s.health - dmg);
      s.mood = Math.max(0, s.mood - 10);
      hurtMsg = s.name + " 在混乱中受了伤！";
      SFX.play("hurt");
    }
    for (const [k, v] of Object.entries(loot)) addItem(k, v);
    applyEventFx(extraFx, s);
    const list = Object.entries(loot).map(([k, v]) => ITEMS[k].name + "×" + v).join("、");
    pushNews("🎒 " + s.name + " 从 " + z.name + " 带回：" + (list || "空空如也") + "。" + hurtMsg);
    SFX.play("pickup");
    UI.dirtyAll();
  }

  /* ================= 事件系统 ================= */
  function fireDailyEvent() {
    const pool = [];
    for (const ev of DAILY_EVENTS) for (let i = 0; i < ev.w; i++) pool.push(ev);
    const ev = pool[(Math.random() * pool.length) | 0];
    UI.showDailyEvent(ev);
  }

  function applyEventFx(fx, survivor) {
    if (!fx) return;
    if (fx.em) G.emerald = Math.max(0, G.emerald + fx.em);
    if (fx.rep) G.rep = Math.max(0, Math.min(100, G.rep + fx.rep));
    if (fx.mood && survivor) survivor.mood = Math.max(0, Math.min(100, survivor.mood + fx.mood));
    if (fx.moodAll) G.survivors.forEach(s => { if (s.alive) s.mood = Math.max(0, Math.min(100, s.mood + fx.moodAll)); });
    if (fx.healAll) G.survivors.forEach(s => { if (s.alive) s.health = Math.max(1, Math.min(100, s.health + fx.healAll)); });
    if (fx.loot) for (const [k, v] of Object.entries(fx.loot)) addItem(k, v);
    if (fx.lose) for (const [k, v] of Object.entries(fx.lose)) G.inv[k] = Math.max(0, (G.inv[k] || 0) - v);
    if (fx.stabHit) {
      const z = MAP.zones.filter(z => z.stab > 20).sort(() => Math.random() - 0.5)[0];
      if (z) z.stab = Math.max(0, z.stab - fx.stabHit);
    }
  }

  /* ================= 玩家操作 ================= */
  function fxSum(key) {
    let v = 0;
    for (const id of G.bought) {
      const op = INITIATIVES.find(o => o.id === id);
      if (op && op.fx[key]) v += op.fx[key];
    }
    return v;
  }

  function opCost(op) {
    return Math.ceil(op.cost * G.inflation);
  }

  function canBuy(op) {
    if (G.bought.has(op.id)) return false;
    if (op.req && !G.bought.has(op.req)) return false;
    return G.emerald >= opCost(op);
  }

  function buyInitiative(id) {
    const op = INITIATIVES.find(o => o.id === id);
    if (!op || !canBuy(op)) { SFX.play("bad"); return false; }
    G.emerald -= opCost(op);
    G.bought.add(id);

    // 通胀
    const audited = G.bought.has("audit");
    G.inflation += audited ? G.inflationStep / 2 : G.inflationStep;

    // 即时效果
    const fx = op.fx;
    if (fx.rep) G.rep = Math.min(100, G.rep + fx.rep);
    if (fx.intel) { G.globalIntel = true; MAP.zones.forEach(z => z.intel = true); }
    if (fx.audit) G.inflation = Math.max(1, G.inflation * 0.8);
    if (fx.golemCap) G.golemCap += fx.golemCap;
    if (fx.tnt) G.tntCharges += fx.tnt;
    if (fx.peace) {
      G.peaceLevel++;
      pushNews("🕊 和平进程推进（" + G.peaceLevel + "/3）。");
    }

    pushNews("📜 已推行法案：" + op.name + "。");
    SFX.play("cash");
    SFX.play("write");
    UI.dirtyAll();
    return true;
  }

  function deployedGolems() {
    return MAP.zones.reduce((a, z) => a + z.garrison.length, 0);
  }

  function deployGarrison(zoneId) {
    const cost = 10;
    if (G.golemCap <= 0) { UI.toast("需要先推行【铁傀儡工坊】法案"); SFX.play("bad"); return; }
    if (deployedGolems() >= G.golemCap) { UI.toast("卫队数量已达上限（" + G.golemCap + "）"); SFX.play("bad"); return; }
    if (G.emerald < cost) { UI.toast("绿宝石不足（需要 " + cost + "）"); SFX.play("bad"); return; }
    G.emerald -= cost;
    MAP.zones[zoneId].garrison.push({ hp: 10 });
    MAP.addEffect(zoneId, "deploy");
    pushNews("🛡 一支铁傀儡卫队进驻 " + MAP.zones[zoneId].name + "。");
    SFX.play("craft");
    UI.dirtyAll();
  }

  function tntStrike(zoneId) {
    const z = MAP.zones[zoneId];
    if (G.tntCharges <= 0) { UI.toast("没有 TNT 了！推行【TNT 空袭队】或合成 TNT"); SFX.play("bad"); return; }
    if (z.strikeCd > 0) { UI.toast("该区域空袭冷却中（" + z.strikeCd + " 天）"); SFX.play("bad"); return; }
    if (z.insurgents <= 0) { UI.toast("该区域没有已知叛军目标"); SFX.play("bad"); return; }

    G.tntCharges--;
    z.strikeCd = 3;
    G.stats.strikes++;
    SFX.play("fuse");
    setTimeout(() => SFX.play("explosion"), 450);
    MAP.addEffect(zoneId, "boom");

    const killed = z.insurgents * (0.5 + Math.random() * 0.3);
    z.insurgents = Math.max(0, z.insurgents - killed);
    G.stats.kills += killed;

    if (Math.random() < 0.35) {
      // 误伤
      G.stats.civCas++;
      G.rep = Math.max(0, G.rep - 7);
      z.stab = Math.max(0, z.stab - 10);
      pushNews("💥 TNT 落在 " + z.name + "——叛军伤亡惨重，但也有平民没能跑出来。（声望-7）");
      SFX.play("bad");
    } else {
      pushNews("💥 TNT 精准命中 " + z.name + " 的叛军营地！");
    }
    UI.dirtyAll();
  }

  function setFocus(zoneId) {
    const z = MAP.zones[zoneId];
    if (z.focus) { z.focus = false; G.focusZone = -1; UI.dirtyAll(); return; }
    MAP.zones.forEach(o => o.focus = false);
    z.focus = true;
    G.focusZone = zoneId;
    pushNews("🚩 重建资源正向 " + z.name + " 倾斜。");
    SFX.play("click");
    UI.dirtyAll();
  }

  function donate(zoneId) {
    if (G.carePacks <= 0) {
      // 也允许直接用物资
      if ((G.inv.meal || 0) >= 3 && (G.inv.medicine || 0) >= 1) {
        G.inv.meal -= 3; G.inv.medicine -= 1;
      } else {
        UI.toast("需要 1 个物资包（或 熟食×3 + 药品×1）");
        SFX.play("bad");
        return;
      }
    } else G.carePacks--;

    const z = MAP.zones[zoneId];
    z.stab = Math.min(100, z.stab + 12);
    G.rep = Math.min(100, G.rep + 2);
    G.stats.donated++;
    MAP.addEffect(zoneId, "heal");
    pushNews("🎁 人道物资送抵 " + z.name + "，村民排起了长队道谢。（声望+2）");
    SFX.play("good");
    UI.dirtyAll();
  }

  /* ================= 合成 ================= */
  function canCraft(r) {
    if (r.need && !G.buildings.has(r.need)) return false;
    for (const [k, v] of Object.entries(r.inp)) if ((G.inv[k] || 0) < v) return false;
    if (r.special === "sword" && G.swordBoost >= 4) return false;
    return true;
  }

  function craft(rid) {
    const r = RECIPES.find(x => x.id === rid);
    if (!r || !canCraft(r)) { SFX.play("bad"); return; }

    // 制作岗位：几率返还 1 材料
    const crafterOnDuty = G.survivors.some(s => s.alive && !s.away && s.job === "craft");
    // 麦琪做饭省料
    const cookBonus = rid === "meal" && G.survivors.some(s => s.alive && !s.away && s.job === "cook" && s.id === 1);

    for (const [k, v] of Object.entries(r.inp)) {
      let use = v;
      if (cookBonus && k === "rawfood") use = Math.max(1, v - 1);
      G.inv[k] -= use;
    }
    if (crafterOnDuty && Math.random() < 0.35) {
      const k = Object.keys(r.inp)[0];
      addItem(k, 1);
      pushNews("🔧 巧手节省了一份 " + ITEMS[k].name + "。");
    }

    for (const [k, v] of Object.entries(r.out)) addItem(k, v);

    if (r.special === "tnt") { G.tntCharges++; pushNews("🧨 TNT +1（现有 " + G.tntCharges + " 发）。"); }
    if (r.special === "sword") { G.swordBoost++; pushNews("⚔ 铁剑送往前线，卫队战力提升！（" + G.swordBoost + "/4）"); }
    if (r.special === "carepack") { G.carePacks++; pushNews("🎁 物资包 +1（现有 " + G.carePacks + "）。"); }
    if (r.special === "intelmap") {
      G.globalIntel = true;
      MAP.zones.forEach(z => z.intel = true);
      pushNews("🗺 情报网整理完毕：全境叛军动向尽收眼底。");
    }

    G.stats.crafted++;
    SFX.play("craft");
    UI.dirtyAll();
  }

  function build(bid) {
    const b = BUILDINGS.find(x => x.id === bid);
    if (!b || G.buildings.has(bid)) return;
    for (const [k, v] of Object.entries(b.cost)) if ((G.inv[k] || 0) < v) { SFX.play("bad"); UI.toast("材料不足"); return; }
    for (const [k, v] of Object.entries(b.cost)) G.inv[k] -= v;
    G.buildings.add(bid);
    pushNews("🏠 庇护所建成了「" + b.name + "」。");
    SFX.play("craft");
    setTimeout(() => SFX.play("levelup"), 300);
    UI.dirtyAll();
  }

  function addItem(k, v) {
    G.inv[k] = (G.inv[k] || 0) + v;
  }

  /* ================= 胜负 ================= */
  function checkEnd() {
    if (G.over) return;
    const Z = MAP.zones;
    const totalIns = Z.reduce((a, z) => a + z.insurgents, 0);
    const allStab = Z.every(z => z.stab >= 100);
    const anyAlive = G.survivors.some(s => s.alive);

    if (G.rep <= 0) return endGame(false, "声望扫地",
      "行省议会全票通过了对你的不信任案。\n直升机把你接走的那天，没有人来送行。");
    if (!anyAlive) return endGame(false, "人去楼空",
      "庇护所的炉火熄灭了。\n没能保护好身边的人，又谈何保护一个行省？");
    if (G.insurgencyStarted && allStab && totalIns <= 0)
      return endGame(true, "全境光复",
        "最后一面绿旗在山口升起。\n孩子们跑回了学校，铁傀儡站在花田里生了锈。\n你和四位伙伴坐在庇护所门口，看了很久很久的日落。");
    if (G.peaceLevel >= 3 && G.insurgencyStarted && totalIns < 25)
      return endGame(true, "和平协定",
        "谈判桌上，叛军代表签下了名字。\n没有胜利者的欢呼，只有整个行省长长舒出的一口气。\n战争结束的方式，不止一种。");
  }

  function endGame(win, title, text) {
    G.over = true;
    G.paused = true;
    if (win) SFX.play("levelup"); else SFX.play("death");
    UI.showEnd(win, title, text);
  }

  /* ================= 新闻 ================= */
  function pushNews(msg) {
    G.newsQueue.push(msg);
    if (G.newsQueue.length > 8) G.newsQueue.shift();
    UI.updateNews();
  }

  return {
    newGame, start, stop,
    buyInitiative, deployGarrison, tntStrike, setFocus, donate,
    craft, build, canCraft, canBuy, opCost, fxSum,
    planScavenge, finishScavenge, applyEventFx,
    deployedGolems, calcIncome, pushNews,
    _debugTick: tickDay,
    get state() { return G; },
  };
})();
