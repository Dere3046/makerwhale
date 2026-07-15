/* ============================================================
 * main.js —— 游戏总控：场景切换 / 资源 / 里程碑 / 存档 / 主循环
 * ============================================================ */
"use strict";

var Game = (function () {
  var renderer = null;
  var mode = "menu";        // menu | ksc | vab | flight
  var kscScene = null, kscCamera = null;

  var resources = { iron: 80, coal: 40, redstone: 20, stone: 40, science: 0 };
  var milestones = {};
  var savedRocket = null;
  var lastLaunchCost = null;
  var creative = false;

  var RES_NAMES = { iron: "铁", coal: "煤炭", redstone: "红石", stone: "石头", science: "科学" };

  /* ---------------- 存档 ---------------- */
  var SAVE_KEY = "bsp_save_v1";
  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        resources: resources,
        milestones: milestones,
        rocket: savedRocket,
        player: Player.getState(),
        creative: creative
      }));
    } catch (e) {}
  }
  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (s.resources) {
        for (var k in s.resources) resources[k] = s.resources[k];
      }
      if (s.milestones) milestones = s.milestones;
      if (s.rocket) savedRocket = s.rocket;
      if (s.player) Player.loadState(s.player);
      creative = !!s.creative;
      refreshModeUI();
      return true;
    } catch (e) { return false; }
  }
  function hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  function resetSave() { localStorage.removeItem(SAVE_KEY); }

  /* ---------------- 资源 ---------------- */
  function addResource(k, n) {
    resources[k] = (resources[k] || 0) + n;
    refreshResUI();
    save();
  }
  function spend(cost) {
    if (creative) return true;
    for (var k in cost) {
      if ((resources[k] || 0) < cost[k]) return false;
    }
    for (var k2 in cost) resources[k2] -= cost[k2];
    refreshResUI();
    save();
    return true;
  }
  function refreshResUI() {
    ["iron", "coal", "redstone", "stone", "science"].forEach(function (k) {
      var el = document.getElementById("res-" + k);
      if (el) el.textContent = (creative && k !== "science") ? "∞" : Math.floor(resources[k] || 0);
    });
    VAB.refreshExternal();
  }
  function resName(k) { return RES_NAMES[k] || k; }
  function isCreative() { return creative; }
  function refreshModeUI() {
    var btn = document.getElementById("qn-mode");
    if (btn) btn.textContent = "模式：" + (creative ? "创造" : "生存");
    refreshResUI();
  }
  function setCreative(c) {
    creative = c;
    refreshModeUI();
    save();
  }

  /* ---------------- 里程碑 ---------------- */
  var MILESTONES = [
    { id: "alt1k", test: function (alt) { return alt >= 1000; }, name: "突破 1,000 米！", reward: { stone: 6, science: 2 } },
    { id: "alt5k", test: function (alt) { return alt >= 5000; }, name: "飞越 5,000 米！", reward: { iron: 6, science: 4 } },
    { id: "alt10k", test: function (alt) { return alt >= 10000; }, name: "冲上万米高空！", reward: { iron: 10, coal: 6, science: 6 } },
    { id: "alt30k", test: function (alt) { return alt >= 30000; }, name: "平流层之上！", reward: { iron: 12, redstone: 6, science: 10 } },
    { id: "space", test: function (alt) { return alt >= 70000; }, name: "🚀 冲出大气层，抵达太空！", reward: { iron: 20, coal: 10, redstone: 10, science: 20 } },
    { id: "orbit", test: function (alt, info) { return info && info.pe > 70000 && isFinite(info.ap); }, name: "🌍 成功进入环绕轨道！！", reward: { iron: 40, coal: 20, redstone: 20, science: 50 } },
    { id: "moonSoi", test: function (alt, info, ex) { return ex && ex.moonDist !== undefined && ex.moonDist < 2200000; }, name: "🌙 进入月球引力圈！", reward: { iron: 50, coal: 30, redstone: 30, science: 80 } },
    { id: "moonLand", test: function (alt, info, ex) { return ex && ex.moonLanded; }, name: "🌙 月面着陆！方块的一大步！", reward: { iron: 100, coal: 60, redstone: 60, science: 200 } }
  ];

  function flToast(text, big) {
    var box = document.getElementById("flight-toasts");
    if (!box) return;
    var t = document.createElement("div");
    t.className = "fl-toast" + (big ? " milestone" : "");
    t.textContent = text;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 4100);
  }

  function checkMilestones(st, info, extra) {
    var alt = (extra && extra.alt !== undefined) ? extra.alt : st.pos.length() - Flight.R;
    MILESTONES.forEach(function (m) {
      if (milestones[m.id]) return;
      if (m.test(alt, info, extra)) {
        milestones[m.id] = true;
        var rewText = [];
        for (var k in m.reward) {
          resources[k] = (resources[k] || 0) + m.reward[k];
          rewText.push(resName(k) + "+" + m.reward[k]);
        }
        flToast("里程碑：" + m.name, true);
        flToast("奖励 " + rewText.join(" · "), false);
        AudioSys.uiSuccess();
        refreshResUI();
        save();
      }
    });
  }

  /* ---------------- 场景切换 ---------------- */
  function showScreen(ids) {
    ["menu", "howto", "ksc-ui", "vab-ui", "flight-ui", "dialog", "loading"].forEach(function (id) {
      document.getElementById(id).classList.toggle("hidden", ids.indexOf(id) < 0);
    });
  }

  function enterKSC() {
    mode = "ksc";
    if (World.group.parent !== kscScene) kscScene.add(World.group);
    World.group.visible = true;
    showScreen(["ksc-ui"]);
    Player.setActive(true);
    Player.refreshHotbarCounts();
    VAB.exit();
    AudioSys.musicStart();
    AudioSys.musicMood(false);
    refreshResUI();
  }

  function enterVAB() {
    mode = "vab";
    Player.setActive(false);
    showScreen(["vab-ui"]);
    VAB.enter(savedRocket || Parts.defaultRocket());
    save();
  }

  function exitToKSC() {
    Flight.exit();
    VAB.exit();
    enterKSC();
    save();
  }

  function launchRocket(rocket, cost) {
    if (!spend(cost)) { AudioSys.uiError(); return; }
    lastLaunchCost = cost;
    savedRocket = rocket;
    save();
    mode = "flight";
    Player.setActive(false);
    VAB.exit();
    showScreen(["flight-ui"]);
    Flight.enter(rocket);
    AudioSys.musicMood(true);
  }

  function gotoLaunch() {
    if (!savedRocket || !savedRocket.stack || !savedRocket.stack.length) {
      AudioSys.uiError();
      showDialog("没有火箭", "<p style='text-align:center'>你还没有在<b>装配大楼</b>里造火箭！<br>先去 VAB 拼一枚吧。</p>",
        [{ label: "去装配大楼", cb: enterVAB }, { label: "取消", cb: enterKSC }]);
      Player.setActive(false);
      showScreen(["ksc-ui", "dialog"]);
      return;
    }
    var stats = Parts.calcStats(savedRocket);
    var lack = false;
    if (!creative) {
      for (var k in stats.cost) if ((resources[k] || 0) < stats.cost[k]) lack = true;
    }
    if (lack) {
      AudioSys.uiError();
      Player.setActive(false);
      showDialog("材料不足", "<p style='text-align:center'>建造「" + savedRocket.name + "」的材料不够！<br>去挖矿收集更多资源，或在 VAB 修改设计。</p>",
        [{ label: "知道了", cb: enterKSC }]);
      showScreen(["ksc-ui", "dialog"]);
      return;
    }
    launchRocket(savedRocket, stats.cost);
  }

  function saveRocket(rocket) { savedRocket = rocket; save(); }

  /* ---------------- 飞行结束 ---------------- */
  function flightEnded(st, success) {
    var rows = [];
    function row(k, v) { rows.push("<div class='row'><span>" + k + "</span><span class='val'>" + v + "</span></div>"); }
    var alt = st.maxAlt;
    row("任务", st.rocket.name);
    row("结果", success ? (st.landedMoon ? "月面着陆 ✔ 🌙" : (st.status === "已着陆" ? "安全着陆 ✔" : "任务完成 ✔")) : "壮烈坠毁 ✘");
    row("最大高度", alt >= 1000 ? (alt / 1000).toFixed(1) + " km" : Math.round(alt) + " m");
    row("最大速度", Math.round(st.maxSpd) + " m/s");
    row("飞行时间", Math.floor(st.met / 60) + " 分 " + Math.floor(st.met % 60) + " 秒");
    if (st.science > 0) {
      resources.science += st.science;
      row("获得科学点数", "+" + st.science);
    }
    var refund = {};
    if (success && lastLaunchCost && !creative) {
      for (var k in lastLaunchCost) {
        var r = Math.floor(lastLaunchCost[k] * 0.6);
        if (r > 0) { refund[k] = r; resources[k] = (resources[k] || 0) + r; }
      }
      var refText = Object.keys(refund).map(function (k2) { return resName(k2) + "+" + refund[k2]; }).join(" ");
      if (refText) row("火箭回收返还 60%", refText);
    }
    if (!success) rows.push("<span class='big'>「每一次爆炸都是数据！」——方块工程师</span>");
    else rows.push("<span class='big'>任务成功！方块航天员向你敬礼 o7</span>");
    refreshResUI();
    save();

    if (success) AudioSys.uiSuccess();
    showDialog(success ? "飞 行 报 告" : "事 故 报 告", rows.join(""), [
      { label: "返回航天中心", cb: function () { exitToKSC(); } },
      { label: "回到装配大楼", cb: function () { Flight.exit(); enterVAB(); } }
    ]);
    showScreen(["flight-ui", "dialog"]);
  }

  /* ---------------- 对话框 ---------------- */
  function showDialog(title, bodyHTML, buttons) {
    document.getElementById("dlg-title").textContent = title;
    document.getElementById("dlg-body").innerHTML = bodyHTML;
    var btns = document.getElementById("dlg-btns");
    btns.innerHTML = "";
    buttons.forEach(function (b) {
      var el = document.createElement("button");
      el.className = "mc-btn";
      el.textContent = b.label;
      el.addEventListener("click", function () {
        AudioSys.uiClick();
        document.getElementById("dialog").classList.add("hidden");
        if (b.cb) b.cb();
      });
      btns.appendChild(el);
    });
    document.getElementById("dialog").classList.remove("hidden");
  }

  /* ---------------- KSC 场景 ---------------- */
  function initKSCScene() {
    kscScene = new THREE.Scene();
    kscScene.background = new THREE.Color(0x87c5eb);
    kscScene.fog = new THREE.Fog(0x9fd2f0, 60, 160);
    kscCamera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 400);

    kscScene.add(new THREE.HemisphereLight(0xcfe8ff, 0x6b5335, 0.85));
    var sun = new THREE.DirectionalLight(0xfff2dc, 0.75);
    sun.position.set(60, 100, 30);
    kscScene.add(sun);

    // 方块太阳
    var sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(12, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff8d0, fog: false })
    );
    sunMesh.position.set(220, 160, 80);
    kscScene.add(sunMesh);

    // 方块云（KSC 上空装饰）
    var cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    var rnd = TEX.rngFactory(888);
    for (var i = 0; i < 14; i++) {
      var cl = new THREE.Group();
      for (var b = 0; b < 4; b++) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(6 + rnd() * 8, 2, 6 + rnd() * 8), cloudMat);
        m.position.set((rnd() - 0.5) * 16, 0, (rnd() - 0.5) * 16);
        cl.add(m);
      }
      cl.position.set(rnd() * 200 - 30, 55 + rnd() * 20, rnd() * 200 - 30);
      kscScene.add(cl);
    }

    kscScene.add(World.group);
    Player.init(kscCamera, kscScene);
  }

  /* ---------------- 菜单 ---------------- */
  var SPLASHES = [
    "飞向月亮方块！", "也是方块做的！", "每次爆炸都是数据！",
    "推重比大于一！", "别忘了降落伞！", "挖矿造火箭！",
    "为了科学！", "又不是不能飞！", "o7"
  ];

  function initMenu() {
    document.documentElement.style.setProperty("--panorama", "url(" + TEX.makePanorama() + ")");
    document.documentElement.style.setProperty("--dirtbg", "url(" + TEX.tileDataURL("dirt", 4) + ")");
    document.documentElement.style.setProperty("--btntex", "url(" + TEX.tileDataURL("cobble", 4) + ")");
    document.getElementById("splash").textContent = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];

    // 资源图标
    document.querySelector(".ico-iron").style.backgroundImage = "url(" + TEX.icons.iron + ")";
    document.querySelector(".ico-coal").style.backgroundImage = "url(" + TEX.icons.coal + ")";
    document.querySelector(".ico-redstone").style.backgroundImage = "url(" + TEX.icons.redstone + ")";
    document.querySelector(".ico-stone").style.backgroundImage = "url(" + TEX.icons.stone + ")";
    document.querySelector(".ico-science").style.backgroundImage = "url(" + TEX.icons.science + ")";

    document.getElementById("btn-continue").disabled = !hasSave();

    document.getElementById("btn-start").addEventListener("click", function () {
      AudioSys.ensure(); AudioSys.uiClick();
      creative = false;
      refreshModeUI();
      startGame(false);
    });
    document.getElementById("btn-creative").addEventListener("click", function () {
      AudioSys.ensure(); AudioSys.uiClick();
      creative = true;
      refreshModeUI();
      startGame(false);
    });
    document.getElementById("btn-continue").addEventListener("click", function () {
      AudioSys.ensure(); AudioSys.uiClick();
      startGame(true);
    });
    document.getElementById("btn-howto").addEventListener("click", function () {
      AudioSys.ensure(); AudioSys.uiOpen();
      showScreen(["howto"]);
    });
    document.getElementById("btn-howto-back").addEventListener("click", function () {
      AudioSys.uiClick();
      showScreen(["menu"]);
    });
    document.getElementById("btn-reset").addEventListener("click", function () {
      AudioSys.ensure(); AudioSys.uiClick();
      resetSave();
      document.getElementById("btn-continue").disabled = true;
      document.getElementById("splash").textContent = "存档已重置！";
    });

    document.querySelectorAll(".mc-btn, .ksp-btn").forEach(function (b) {
      b.addEventListener("mouseenter", function () { AudioSys.uiHover(); });
    });

    document.getElementById("qn-mode").addEventListener("click", function () {
      AudioSys.uiClick();
      setCreative(!creative);
    });
    document.getElementById("qn-vab").addEventListener("click", function () { AudioSys.uiClick(); enterVAB(); });
    document.getElementById("qn-launch").addEventListener("click", function () { AudioSys.uiClick(); gotoLaunch(); });
    document.getElementById("qn-menu").addEventListener("click", function () {
      AudioSys.uiClick();
      Player.setActive(false);
      mode = "menu";
      document.getElementById("btn-continue").disabled = !hasSave();
      showScreen(["menu"]);
    });
  }

  function startGame(fromSave) {
    if (!fromSave) {
      // 新游戏：重置进度
      var defaults = { iron: 80, coal: 40, redstone: 20, stone: 40, science: 0 };
      for (var k in defaults) resources[k] = defaults[k];
      milestones = {};
      savedRocket = null;
      Player.loadState({ items: { cobble: 0, dirt: 0, planks: 0, sand: 0, log: 0 } });
      refreshModeUI();
    }
    showScreen(["loading"]);
    var fill = document.getElementById("loading-fill");
    fill.style.width = "10%";
    setTimeout(function () {
      World.generate(20260715);
      fill.style.width = "45%";
      setTimeout(function () {
        // 分帧建区块
        var buildStep = function () {
          var left = World.rebuildDirty(12);
          var pct = 45 + Math.max(0, 55 - left);
          fill.style.width = Math.min(100, pct) + "%";
          if (left > 0) setTimeout(buildStep, 0);
          else {
            if (fromSave) load();
            else { Player.spawnAtPad(); }
            enterKSC();
          }
        };
        buildStep();
      }, 30);
    }, 60);
  }

  /* ---------------- 主循环 ---------------- */
  var lastT = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.1, (t - lastT) / 1000);
    lastT = t;
    if (mode === "ksc") {
      Player.update(dt);
      World.rebuildDirty(2);
      renderer.render(kscScene, kscCamera);
    } else if (mode === "vab") {
      VAB.update(dt);
      if (VAB.getScene()) renderer.render(VAB.getScene(), VAB.getCamera());
    } else if (mode === "flight") {
      Flight.update(dt);
      if (Flight.getScene()) renderer.render(Flight.getScene(), Flight.getCamera());
    } else if (mode === "menu") {
      // 菜单背景由 CSS 全景图承担
    }
  }

  function onResize() {
    renderer.setSize(innerWidth, innerHeight);
    [kscCamera, VAB.getCamera && VAB.getCamera(), Flight.getCamera && Flight.getCamera()].forEach(function (cam) {
      if (cam) { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
    });
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("game"), antialias: false });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    initKSCScene();
    initMenu();
    refreshModeUI();
    window.addEventListener("resize", onResize);
    showScreen(["menu"]);
    document.getElementById("loading").classList.add("hidden");
    requestAnimationFrame(loop);
  }

  window.addEventListener("DOMContentLoaded", boot);

  return {
    resources: resources,
    addResource: addResource,
    resName: resName,
    isCreative: isCreative,
    enterVAB: enterVAB,
    exitToKSC: exitToKSC,
    gotoLaunch: gotoLaunch,
    launchRocket: launchRocket,
    saveRocket: saveRocket,
    flightEnded: flightEnded,
    checkMilestones: checkMilestones,
    showDialog: showDialog
  };
})();
