/* ==========================================================
   ui.js —— 面板 / 物品栏 / 合成 / 事件弹窗 / 新闻条 / tooltip
   ========================================================== */
"use strict";

const UI = (() => {
  let curBranch = "civil";
  let dirty = true;
  let lastSlowRefresh = 0;
  let toastTimer = null;

  const $ = id => document.getElementById(id);

  /* ================= 初始化 ================= */
  function init() {
    // 顶栏按钮
    $("btnPause").onclick = () => { togglePause(); };
    $("btnSpeed1").onclick = () => setSpeed(1);
    $("btnSpeed2").onclick = () => setSpeed(2);
    $("btnSound").onclick = () => {
      const on = SFX.toggleAll();
      $("btnSound").textContent = on ? "♪" : "×";
      if (on) SFX.play("click");
    };
    $("btnMenu").onclick = () => {
      SFX.play("click");
      if (confirm("返回标题界面？当前进度将丢失。")) {
        location.reload();
      }
    };

    // 页签
    document.querySelectorAll(".tab-btn").forEach(b => {
      b.onclick = () => {
        SFX.play("click");
        document.querySelectorAll(".tab-btn").forEach(x => x.classList.remove("active"));
        b.classList.add("active");
        document.querySelectorAll(".tab-page").forEach(p => p.classList.add("hidden"));
        $(b.dataset.tab).classList.remove("hidden");
        dirtyAll();
      };
    });

    // 法案分支
    document.querySelectorAll(".branch-btn").forEach(b => {
      b.onclick = () => {
        SFX.play("click");
        curBranch = b.dataset.branch;
        document.querySelectorAll(".branch-btn").forEach(x => x.classList.remove("active"));
        b.classList.add("active");
        renderOps();
      };
    });

    // 地图点击
    $("mapCanvas").addEventListener("click", e => {
      const z = MAP.zoneAt(e);
      const G = Game.state;
      if (z >= 0) {
        G.selectedZone = z;
        SFX.play("pop");
        showZonePanel(z);
      } else {
        G.selectedZone = -1;
        $("zonePanel").classList.add("hidden");
      }
    });
    $("zpClose").onclick = () => {
      SFX.play("close");
      Game.state.selectedZone = -1;
      $("zonePanel").classList.add("hidden");
    };

    // 区域操作
    $("zpDeploy").onclick = () => { SFX.play("click"); Game.deployGarrison(Game.state.selectedZone); showZonePanel(Game.state.selectedZone); };
    $("zpStrike").onclick = () => { SFX.play("click"); Game.tntStrike(Game.state.selectedZone); showZonePanel(Game.state.selectedZone); };
    $("zpFocus").onclick = () => { Game.setFocus(Game.state.selectedZone); showZonePanel(Game.state.selectedZone); };
    $("zpDonate").onclick = () => { SFX.play("click"); Game.donate(Game.state.selectedZone); showZonePanel(Game.state.selectedZone); };

    // 键盘
    window.addEventListener("keydown", e => {
      if ($("gameScreen").classList.contains("hidden")) return;
      if (e.code === "Space") { e.preventDefault(); togglePause(); }
      if (e.key === "1") setSpeed(1);
      if (e.key === "2") setSpeed(2);
      if (e.key === "e" || e.key === "E") {
        document.querySelector('[data-tab="tabCraft"]').click();
      }
    });

    // tooltip
    initTooltip();

    // 顶栏图标
    document.querySelectorAll(".chip-icon").forEach(c => {
      c.width = 22; c.height = 22;
      TEX.drawTo(c, c.dataset.icon);
    });

    $("btnEndBack").onclick = () => location.reload();
  }

  function togglePause() {
    const G = Game.state;
    if (!G || G.over) return;
    G.paused = !G.paused;
    $("btnPause").textContent = G.paused ? "▶" : "❚❚";
    $("btnPause").classList.toggle("active", G.paused);
    SFX.play("click");
  }

  function setSpeed(n) {
    const G = Game.state;
    if (!G) return;
    G.speed = n;
    G.paused = false;
    $("btnPause").textContent = "❚❚";
    $("btnSpeed1").classList.toggle("active", n === 1);
    $("btnSpeed2").classList.toggle("active", n === 2);
    SFX.play("click");
  }

  /* ================= tooltip ================= */
  function initTooltip() {
    const tip = $("tooltip");
    document.addEventListener("mouseover", e => {
      const el = e.target.closest("[data-tip]");
      if (!el) { tip.classList.add("hidden"); return; }
      tip.innerHTML = el.dataset.tipTitle
        ? `<div class="tt-title">${el.dataset.tipTitle}</div><div>${el.dataset.tip}</div>`
        : el.dataset.tip;
      tip.classList.remove("hidden");
    });
    document.addEventListener("mousemove", e => {
      if (tip.classList.contains("hidden")) return;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      let x = e.clientX + 16, y = e.clientY + 14;
      if (x + w > innerWidth - 8) x = e.clientX - w - 12;
      if (y + h > innerHeight - 8) y = e.clientY - h - 10;
      tip.style.left = x + "px";
      tip.style.top = y + "px";
    });
  }

  /* ================= 每帧刷新 ================= */
  function frame(t) {
    const G = Game.state;
    if (!G) return;
    if (dirty || t - lastSlowRefresh > 500) {
      lastSlowRefresh = t;
      refreshTop();
      if (dirty) {
        renderOps();
        renderShelter();
        renderInventory();
        renderHotbar();
        dirty = false;
      }
    }
  }

  function dirtyAll() { dirty = true; }

  /* ================= 顶栏 ================= */
  function refreshTop() {
    const G = Game.state;
    if (!G) return;
    $("statDay").textContent = "第 " + G.day + " 天";
    $("statEmerald").textContent = Math.floor(G.emerald);
    $("statIncome").textContent = "+" + Game.calcIncome() + "/天";
    const rep = Math.round(G.rep);
    $("repText").textContent = rep;
    $("repFill").style.width = rep + "%";
    $("repFill").style.background = rep > 50
      ? "linear-gradient(#8fe08f,#3faf3f 50%,#2c8a2c)"
      : rep > 25
        ? "linear-gradient(#e8d080,#c8a030 50%,#a08020)"
        : "linear-gradient(#e08f8f,#af3f3f 50%,#8a2c2c)";
  }

  /* ================= 法案 ================= */
  function renderOps() {
    const G = Game.state;
    if (!G) return;
    const list = $("opsList");
    list.innerHTML = "";
    for (const op of INITIATIVES) {
      if (op.br !== curBranch) continue;
      const bought = G.bought.has(op.id);
      const locked = op.req && !G.bought.has(op.req);
      const cost = Game.opCost(op);

      const card = document.createElement("div");
      card.className = "op-card" + (bought ? " bought" : "");
      card.dataset.tipTitle = op.name;
      card.dataset.tip = op.desc + (locked ? `<br><span style="color:#f88">前置：${INITIATIVES.find(o => o.id === op.req).name}</span>` : "");

      const cv = document.createElement("canvas");
      cv.width = 32; cv.height = 32;
      TEX.drawTo(cv, op.icon);
      card.appendChild(cv);

      const info = document.createElement("div");
      info.className = "op-info";
      info.innerHTML = `<div class="op-name">${op.name}</div><div class="op-desc">${op.desc}</div>`;
      card.appendChild(info);

      if (bought) {
        const done = document.createElement("div");
        done.className = "op-cost";
        done.textContent = "✔ 已推行";
        card.appendChild(done);
      } else {
        const btn = document.createElement("button");
        btn.className = "mc-btn small";
        btn.innerHTML = locked ? "🔒" : `${cost} ◆`;
        btn.disabled = locked || G.emerald < cost;
        btn.onclick = () => Game.buyInitiative(op.id);
        card.appendChild(btn);
      }
      list.appendChild(card);
    }
    $("inflationNote").textContent = "物价指数 ×" + G.inflation.toFixed(2) +
      (G.bought.has("audit") ? "（审计生效中）" : "");
  }

  /* ================= 庇护所 ================= */
  function renderShelter() {
    const G = Game.state;
    if (!G) return;
    const list = $("survivorList");
    list.innerHTML = "";

    for (const s of G.survivors) {
      const card = document.createElement("div");
      card.className = "sv-card" + (s.alive ? "" : " dead");

      const head = document.createElement("div");
      head.className = "sv-head";
      const face = document.createElement("canvas");
      face.className = "sv-face";
      face.width = 32; face.height = 32;
      TEX.drawTo(face, s.face);
      head.appendChild(face);
      const nameBox = document.createElement("div");
      nameBox.innerHTML = `<div class="sv-name">${s.name}</div><div class="sv-trait">${s.trait}</div>`;
      nameBox.dataset.tipTitle = s.name + " · " + s.trait;
      nameBox.dataset.tip = s.traitDesc + "<br><span class='tt-sub'>" + s.bio + "</span>";
      head.appendChild(nameBox);

      const st = document.createElement("div");
      st.className = "sv-status";
      if (!s.alive) { st.textContent = "☠ 已故"; st.style.color = "#800"; }
      else if (s.away) { st.textContent = "🌙 在外"; st.style.color = "#446"; }
      else if (s.health < 35) { st.textContent = "重伤"; st.style.color = "#a00"; }
      else if (s.mood < 25) { st.textContent = "消沉"; st.style.color = "#557"; }
      else if (s.hunger > 70) { st.textContent = "挨饿"; st.style.color = "#a60"; }
      else { st.textContent = "还好"; st.style.color = "#173"; }
      head.appendChild(st);
      card.appendChild(head);

      if (s.alive) {
        const bars = document.createElement("div");
        bars.className = "sv-bars";
        bars.appendChild(svBar("heart", "健康", s.health, "#d33822"));
        bars.appendChild(svBar("hunger", "饱食", 100 - s.hunger, "#c07a3a"));
        bars.appendChild(svBar("mood", "心情", s.mood, "#d8b020"));
        bars.appendChild(svBar("fatigue", "精力", 100 - s.fatigue, "#5a8ac8"));
        card.appendChild(bars);

        const jobRow = document.createElement("div");
        jobRow.className = "sv-job";
        jobRow.innerHTML = "<span>日间岗位</span>";
        const sel = document.createElement("select");
        for (const [k, j] of Object.entries(JOBS)) {
          const o = document.createElement("option");
          o.value = k; o.textContent = j.name + " · " + j.desc;
          if (s.job === k) o.selected = true;
          sel.appendChild(o);
        }
        sel.disabled = s.away;
        sel.onchange = () => { s.job = sel.value; SFX.play("click"); };
        jobRow.appendChild(sel);
        card.appendChild(jobRow);
      }
      list.appendChild(card);
    }

    // 设施
    const bl = $("buildingList");
    bl.innerHTML = "";
    for (const b of BUILDINGS) {
      const built = G.buildings.has(b.id);
      const row = document.createElement("div");
      row.className = "bld-row" + (built ? " built" : "");
      row.dataset.tipTitle = b.name;
      row.dataset.tip = b.desc;
      const cv = document.createElement("canvas");
      cv.width = 24; cv.height = 24;
      TEX.drawTo(cv, b.icon);
      row.appendChild(cv);
      const info = document.createElement("div");
      info.innerHTML = `<div>${b.name}</div><div class="bld-cost">${Object.entries(b.cost).map(([k, v]) => ITEMS[k].name + "×" + v).join(" ")}</div>`;
      row.appendChild(info);
      if (built) {
        const ok = document.createElement("span");
        ok.style.cssText = "margin-left:auto;color:#1a6a1a;font-weight:bold;";
        ok.textContent = "✔";
        row.appendChild(ok);
      } else {
        const btn = document.createElement("button");
        btn.className = "mc-btn small";
        btn.textContent = "建造";
        const afford = Object.entries(b.cost).every(([k, v]) => (G.inv[k] || 0) >= v);
        btn.disabled = !afford;
        btn.onclick = () => Game.build(b.id);
        row.appendChild(btn);
      }
      bl.appendChild(row);
    }

    // 搜刮计划
    const sp = $("scavengePlan");
    sp.innerHTML = "";
    const selWho = document.createElement("select");
    const noneW = document.createElement("option");
    noneW.value = -1; noneW.textContent = "—— 今晚不派人 ——";
    selWho.appendChild(noneW);
    G.survivors.forEach(s => {
      if (!s.alive || s.away) return;
      const o = document.createElement("option");
      o.value = s.id;
      o.textContent = s.name + "（" + s.trait + "）" + (s.fatigue > 70 ? "· 很疲惫!" : "");
      if (G.scavPlan.who === s.id) o.selected = true;
      selWho.appendChild(o);
    });
    const selZone = document.createElement("select");
    MAP.zones.forEach(z => {
      if (z.id === G.hqZone) return;
      const o = document.createElement("option");
      o.value = z.id;
      const insTxt = (z.intel || G.globalIntel) ? (z.insurgents > 0 ? "⚠叛军" + Math.round(z.insurgents) : "安全") : "情况不明";
      o.textContent = z.name + "（" + TERRAINS[z.terrain].name + " · " + insTxt + "）";
      if (G.scavPlan.zone === z.id) o.selected = true;
      selZone.appendChild(o);
    });
    const update = () => {
      Game.planScavenge(parseInt(selWho.value), parseInt(selZone.value));
      SFX.play("click");
    };
    selWho.onchange = update;
    selZone.onchange = update;
    sp.appendChild(selWho);
    sp.appendChild(selZone);
    const note = document.createElement("div");
    note.className = "scv-note";
    note.textContent = "天亮时结算收获。叛军越多越危险，收获也越丰厚；城镇能搜到药品和情报。";
    sp.appendChild(note);
    if (G.pendingScav) {
      const away = document.createElement("div");
      away.className = "scv-note";
      away.textContent = "🌙 " + G.survivors[G.pendingScav.who].name + " 正在 " + MAP.zones[G.pendingScav.zone].name + " 摸黑翻找……";
      sp.appendChild(away);
    }
  }

  function svBar(icon, label, val, color) {
    const row = document.createElement("div");
    row.className = "sv-bar-row";
    row.dataset.tip = label + "：" + Math.round(val) + "/100";
    const cv = document.createElement("canvas");
    cv.width = 14; cv.height = 14;
    TEX.drawTo(cv, icon);
    row.appendChild(cv);
    const bar = document.createElement("div");
    bar.className = "sv-bar";
    const fill = document.createElement("div");
    fill.style.width = Math.max(0, Math.min(100, val)) + "%";
    fill.style.background = color;
    bar.appendChild(fill);
    row.appendChild(bar);
    return row;
  }

  /* ================= 物品与合成 ================= */
  function renderInventory() {
    const G = Game.state;
    if (!G) return;
    const grid = $("invGrid");
    grid.innerHTML = "";
    for (const [k, item] of Object.entries(ITEMS)) {
      const n = G.inv[k] || 0;
      const slot = document.createElement("div");
      slot.className = "inv-slot";
      slot.dataset.tipTitle = item.name + (n ? " ×" + n : "");
      slot.dataset.tip = item.desc;
      if (n > 0) {
        const cv = document.createElement("canvas");
        cv.width = 32; cv.height = 32;
        TEX.drawTo(cv, item.icon);
        slot.appendChild(cv);
        const cnt = document.createElement("span");
        cnt.className = "inv-count";
        cnt.textContent = n;
        slot.appendChild(cnt);
      }
      grid.appendChild(slot);
    }

    const rl = $("recipeList");
    rl.innerHTML = "";
    for (const r of RECIPES) {
      const row = document.createElement("div");
      const needB = r.need && !G.buildings.has(r.need);
      row.className = "recipe-row" + (needB ? " locked" : "");
      row.dataset.tipTitle = r.name;
      row.dataset.tip = r.desc + (needB ? `<br><span style="color:#f88">需要设施：${BUILDINGS.find(b => b.id === r.need).name}</span>` : "");

      const io = document.createElement("div");
      io.className = "recipe-io";
      for (const [k, v] of Object.entries(r.inp)) {
        io.appendChild(rSlot(ITEMS[k].icon, v, (G.inv[k] || 0) >= v));
      }
      const arrow = document.createElement("span");
      arrow.className = "r-arrow";
      arrow.textContent = "→";
      io.appendChild(arrow);
      if (Object.keys(r.out).length) {
        for (const [k, v] of Object.entries(r.out)) io.appendChild(rSlot(ITEMS[k].icon, v, true));
      } else {
        const spec = { tnt: "tnt", sword: "sword", carepack: "coinBag", intelmap: "book" }[r.special];
        io.appendChild(rSlot(spec, 1, true));
      }
      row.appendChild(io);

      const nm = document.createElement("div");
      nm.className = "recipe-name";
      nm.textContent = r.name;
      row.appendChild(nm);

      const btn = document.createElement("button");
      btn.className = "mc-btn small";
      btn.textContent = "合成";
      btn.disabled = !Game.canCraft(r);
      btn.onclick = () => Game.craft(r.id);
      row.appendChild(btn);
      rl.appendChild(row);
    }
  }

  function rSlot(icon, n, ok) {
    const s = document.createElement("div");
    s.className = "r-slot";
    if (!ok) s.style.outline = "2px solid rgba(200,40,40,.6)";
    const cv = document.createElement("canvas");
    cv.width = 22; cv.height = 22;
    TEX.drawTo(cv, icon);
    s.appendChild(cv);
    if (n > 1) {
      const c = document.createElement("span");
      c.className = "inv-count";
      c.textContent = n;
      s.appendChild(c);
    }
    return s;
  }

  /* ================= 热键栏 ================= */
  const HOTBAR_KEYS = ["meal", "rawfood", "water", "medicine", "bandage", "wood", "iron", "gunpowder", "intel"];
  function renderHotbar() {
    const G = Game.state;
    if (!G) return;
    const hb = $("hotbar");
    hb.innerHTML = "";
    for (const k of HOTBAR_KEYS) {
      const slot = document.createElement("div");
      slot.className = "hb-slot";
      slot.dataset.tipTitle = ITEMS[k].name;
      slot.dataset.tip = ITEMS[k].desc;
      const n = G.inv[k] || 0;
      if (n > 0) {
        const cv = document.createElement("canvas");
        cv.width = 34; cv.height = 34;
        TEX.drawTo(cv, ITEMS[k].icon);
        slot.appendChild(cv);
        const c = document.createElement("span");
        c.className = "inv-count";
        c.textContent = n;
        slot.appendChild(c);
      }
      hb.appendChild(slot);
    }
    // TNT / 物资包 特殊格
    const extras = [
      ["tnt", "TNT 空袭余量", Game.state.tntCharges, "可用的空袭次数。"],
      ["coinBag", "物资包", Game.state.carePacks, "可在区域面板捐赠，换取稳定与声望。"],
      ["sword", "铁剑强化", Game.state.swordBoost, "卫队战力加成层数（每层+15%）。"],
    ];
    for (const [icon, name, n, desc] of extras) {
      const slot = document.createElement("div");
      slot.className = "hb-slot";
      slot.style.outline = "2px solid #4a3a1a";
      slot.dataset.tipTitle = name + " ×" + n;
      slot.dataset.tip = desc;
      if (n > 0) {
        const cv = document.createElement("canvas");
        cv.width = 34; cv.height = 34;
        TEX.drawTo(cv, icon);
        slot.appendChild(cv);
        const c = document.createElement("span");
        c.className = "inv-count";
        c.textContent = n;
        slot.appendChild(c);
      }
      hb.appendChild(slot);
    }
  }

  /* ================= 区域面板 ================= */
  function showZonePanel(zid) {
    const G = Game.state;
    if (zid < 0) return;
    const z = MAP.zones[zid];
    $("zonePanel").classList.remove("hidden");
    $("zpName").textContent = (zid === G.hqZone ? "★ " : "") + z.name;
    $("zpTerrain").textContent = TERRAINS[z.terrain].name + (z.isCity ? "（城镇）" : "");
    $("zpPop").textContent = z.pop + " 人";
    $("zpStabFill").style.width = Math.min(100, z.stab) + "%";
    $("zpStabTxt").textContent = Math.round(z.stab) + "%" + (z.stab >= 100 ? " 已稳定" : "");
    const known = z.intel || G.globalIntel;
    $("zpInsurgents").textContent = z.insurgents > 0
      ? (known ? "约 " + Math.round(z.insurgents) + " 名苦力怕" : "？？？（缺乏情报）")
      : "无";
    $("zpInsurgents").style.color = z.insurgents > 0 ? "#a00" : "#173";
    $("zpGarrison").textContent = z.garrison.length > 0 ? z.garrison.length + " 支铁傀儡卫队" : "无";

    $("zpDeploy").disabled = G.golemCap <= 0 || Game.deployedGolems() >= G.golemCap || G.emerald < 10;
    $("zpDeploy").textContent = "部署卫队 (10◆)";
    $("zpStrike").disabled = G.tntCharges <= 0 || z.strikeCd > 0 || z.insurgents <= 0;
    $("zpStrike").textContent = z.strikeCd > 0 ? "空袭冷却" + z.strikeCd + "天" : "TNT空袭 ×" + G.tntCharges;
    $("zpFocus").textContent = z.focus ? "取消重点" : "重点稳定";
    $("zpFocus").disabled = z.stab >= 100;
    const packOk = G.carePacks > 0 || ((G.inv.meal || 0) >= 3 && (G.inv.medicine || 0) >= 1);
    $("zpDonate").disabled = !packOk || z.stab >= 100;
  }

  /* ================= 新闻 ================= */
  function updateNews() {
    const G = Game.state;
    if (!G) return;
    const txt = G.newsQueue.slice(-5).join("　　✦　　");
    const el = $("newsText");
    if (el.textContent !== txt) {
      el.textContent = txt;
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
    }
  }

  /* ================= 事件弹窗 ================= */
  function showDailyEvent(ev) {
    const G = Game.state;
    G.paused = true;
    $("btnPause").textContent = "▶";
    SFX.play("open");
    $("evTitle").textContent = ev.title;
    $("evText").textContent = ev.text;
    TEX.drawTo($("evIcon"), ev.icon);
    const box = $("evChoices");
    box.innerHTML = "";
    for (const c of ev.choices) {
      const btn = document.createElement("button");
      btn.className = "mc-btn";
      btn.textContent = c.t;
      let ok = true;
      if (c.need) for (const [k, v] of Object.entries(c.need)) if ((G.inv[k] || 0) < v) ok = false;
      if (c.needEm && G.emerald < c.needEm) ok = false;
      btn.disabled = !ok;
      btn.onclick = () => {
        SFX.play("click");
        Game.applyEventFx(c.fx, null);
        showResult(ev.title, c.r, ev.icon, () => {
          G.paused = false;
          $("btnPause").textContent = "❚❚";
        });
        dirtyAll();
      };
      box.appendChild(btn);
    }
    $("eventModal").classList.remove("hidden");
  }

  function showScavEvent(s, z, ev, loot, danger) {
    const G = Game.state;
    G.paused = true;
    $("btnPause").textContent = "▶";
    SFX.play("open");
    SFX.play("dusk");
    $("evTitle").textContent = "🌙 " + s.name + " 在 " + z.name;
    $("evText").textContent = ev.text;
    TEX.drawTo($("evIcon"), ev.icon);
    const box = $("evChoices");
    box.innerHTML = "";
    for (const c of ev.choices) {
      const btn = document.createElement("button");
      btn.className = "mc-btn";
      btn.textContent = c.t;
      let ok = true;
      if (c.need) for (const [k, v] of Object.entries(c.need)) if ((G.inv[k] || 0) < v) ok = false;
      if (c.needEm && G.emerald < c.needEm) ok = false;
      btn.disabled = !ok;
      btn.onclick = () => {
        SFX.play("click");
        const fx = { ...c.fx };
        const extraLoot = fx.loot || {};
        delete fx.loot;
        const merged = { ...loot };
        for (const [k, v] of Object.entries(extraLoot)) merged[k] = (merged[k] || 0) + v;
        Game.finishScavenge(s, z, merged, fx, danger);
        showResult("黎明归来", c.r + "\n\n带回物资：" +
          (Object.entries(merged).map(([k, v]) => ITEMS[k].name + "×" + v).join("、") || "无"),
          "moon", () => {
            G.paused = false;
            $("btnPause").textContent = "❚❚";
          });
      };
      box.appendChild(btn);
    }
    $("eventModal").classList.remove("hidden");
  }

  function showResult(title, text, icon, onClose) {
    $("evTitle").textContent = title;
    $("evText").textContent = text;
    TEX.drawTo($("evIcon"), icon);
    const box = $("evChoices");
    box.innerHTML = "";
    const btn = document.createElement("button");
    btn.className = "mc-btn";
    btn.textContent = "继续";
    btn.onclick = () => {
      SFX.play("close");
      $("eventModal").classList.add("hidden");
      if (onClose) onClose();
      dirtyAll();
    };
    box.appendChild(btn);
  }

  /* ================= 结局 ================= */
  function showEnd(win, title, text) {
    const G = Game.state;
    $("endTitle").textContent = (win ? "🏆 " : "💀 ") + title;
    $("endTitle").style.color = win ? "#1a6a1a" : "#7a1a1a";
    $("endText").textContent = text;
    const st = G.stats;
    $("endStats").innerHTML =
      `坚持天数：<b>${G.day}</b> 天<br>` +
      `恢复稳定的区域：<b>${st.stabDone}</b> 个<br>` +
      `肃清叛军：<b>${Math.round(st.kills)}</b> 名 ｜ TNT 空袭：<b>${st.strikes}</b> 次（误伤 ${st.civCas} 次）<br>` +
      `夜间搜刮：<b>${st.scavenges}</b> 次 ｜ 合成物品：<b>${st.crafted}</b> 件 ｜ 捐赠物资：<b>${st.donated}</b> 次<br>` +
      `幸存者：<b>${G.survivors.filter(s => s.alive).length} / 4</b><br>` +
      `最终声望：<b>${Math.round(G.rep)}</b>`;
    $("endModal").classList.remove("hidden");
  }

  /* ================= 杂项 ================= */
  function toast(msg) {
    Game.pushNews("ℹ " + msg);
    updateNews();
  }

  function flashWarning() {
    const el = $("mapWrap");
    el.style.boxShadow = "inset 0 0 60px rgba(255,0,0,.6)";
    setTimeout(() => el.style.boxShadow = "", 700);
  }

  function closeModal(id) {
    SFX.play("close");
    $(id).classList.add("hidden");
  }

  return {
    init, frame, dirtyAll, updateNews, toast, flashWarning,
    showDailyEvent, showScavEvent, showEnd, showZonePanel, closeModal,
  };
})();
