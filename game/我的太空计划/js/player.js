/* ============================================================
 * player.js —— 第一人称控制：移动 / 挖掘 / 放置 / 快捷栏
 * ============================================================ */
"use strict";

var Player = (function () {
  var pos = new THREE.Vector3(66.5, 24, 62.5);
  var vel = new THREE.Vector3();
  var yaw = Math.PI * 0.75, pitch = 0;
  var onGround = false;
  var W = 0.6, H = 1.8, EYE = 1.62;
  var keys = {};
  var locked = false;
  var active = false;
  var camera = null;
  var mining = null;      // {x,y,z,progress,total}
  var stepTimer = 0;
  var breakMesh = null;

  /* ---------------- 快捷栏 ---------------- */
  var hotbar = [
    { kind: "tool", name: "钻石镐", icon: null },
    { kind: "block", name: "圆石", block: 4, item: "cobble" },
    { kind: "block", name: "泥土", block: 2, item: "dirt" },
    { kind: "block", name: "木板", block: 6, item: "planks" },
    { kind: "block", name: "沙子", block: 5, item: "sand" },
    { kind: "block", name: "原木", block: 7, item: "log" }
  ];
  var hotIndex = 0;
  var itemCounts = { cobble: 0, dirt: 0, planks: 0, sand: 0, log: 0 };

  var dropMap = {
    1: "dirt", 2: "dirt", 3: "cobble", 4: "cobble", 5: "sand",
    6: "planks", 7: "log", 15: "cobble", 20: "sand"
  };

  function makePickIcon() {
    var cv = document.createElement("canvas");
    cv.width = 16; cv.height = 16;
    var c = cv.getContext("2d");
    function p(x, y, col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); }
    var head = "#4aedd9", stick = "#8a6244";
    // 镐头
    [[3,2],[4,2],[5,2],[6,2],[7,2],[8,2],[9,2],[10,2],[11,3],[12,4],[2,3],[1,4],[12,5],[1,5]].forEach(function (q) { p(q[0], q[1], head); });
    [[4,3],[5,3],[9,3],[10,3]].forEach(function (q) { p(q[0], q[1], head); });
    // 手柄
    for (var i = 0; i < 9; i++) p(7 - 0 + i * 0, 4 + i, stick), p(7, 4 + i, stick);
    for (var j = 0; j < 9; j++) p(7, 4 + j, stick);
    var out = document.createElement("canvas");
    out.width = 64; out.height = 64;
    var oc = out.getContext("2d");
    oc.imageSmoothingEnabled = false;
    oc.drawImage(cv, 0, 0, 64, 64);
    return out.toDataURL();
  }

  function buildHotbarUI() {
    var el = document.getElementById("hotbar");
    el.innerHTML = "";
    hotbar.forEach(function (slot, i) {
      var div = document.createElement("div");
      div.className = "hb-slot" + (i === hotIndex ? " active" : "");
      var img = document.createElement("img");
      if (slot.kind === "tool") img.src = slot.icon || (slot.icon = makePickIcon());
      else {
        var def = BLOCKS[slot.block];
        img.src = TEX.tileDataURL(def.all || def.side || def.top, 4);
      }
      div.appendChild(img);
      if (slot.kind === "block") {
        var cnt = document.createElement("span");
        cnt.className = "cnt";
        cnt.textContent = itemCounts[slot.item] || "";
        div.appendChild(cnt);
      }
      var nm = document.createElement("span");
      nm.className = "nm";
      nm.textContent = slot.name;
      div.appendChild(nm);
      div.addEventListener("click", function () { selectSlot(i); });
      el.appendChild(div);
    });
  }

  function refreshHotbarCounts() {
    var slots = document.querySelectorAll("#hotbar .hb-slot");
    var creative = typeof Game !== "undefined" && Game.isCreative && Game.isCreative();
    hotbar.forEach(function (slot, i) {
      if (slot.kind !== "block") return;
      var cnt = slots[i] && slots[i].querySelector(".cnt");
      if (cnt) cnt.textContent = creative ? "∞" : (itemCounts[slot.item] > 0 ? itemCounts[slot.item] : "");
    });
  }

  function selectSlot(i) {
    hotIndex = ((i % hotbar.length) + hotbar.length) % hotbar.length;
    var slots = document.querySelectorAll("#hotbar .hb-slot");
    slots.forEach(function (s, j) { s.classList.toggle("active", j === hotIndex); });
    AudioSys.uiHover();
  }

  function pickupToast(text) {
    var box = document.getElementById("pickup-toasts");
    var t = document.createElement("div");
    t.className = "pk-toast";
    t.textContent = text;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 1700);
  }

  /* ---------------- 碰撞 ---------------- */
  function collides(px, py, pz) {
    var x0 = Math.floor(px - W / 2), x1 = Math.floor(px + W / 2);
    var y0 = Math.floor(py), y1 = Math.floor(py + H);
    var z0 = Math.floor(pz - W / 2), z1 = Math.floor(pz + W / 2);
    for (var x = x0; x <= x1; x++)
      for (var y = y0; y <= y1; y++)
        for (var z = z0; z <= z1; z++) {
          var b = World.getBlock(x, y, z);
          if (b !== 0 && BLOCKS[b].solid !== false && !BLOCKS[b].liquid) return true;
        }
    return false;
  }

  /* ---------------- 输入 ---------------- */
  function onKey(e, down) {
    if (!active) return;
    keys[e.code] = down;
    if (!down) return;
    if (e.code.indexOf("Digit") === 0) {
      var n = parseInt(e.code.slice(5), 10);
      if (n >= 1 && n <= hotbar.length) selectSlot(n - 1);
    }
    if (e.code === "KeyE") tryInteract();
  }

  function onMouseMove(e) {
    if (!locked || !active) return;
    yaw -= e.movementX * 0.0024;
    pitch -= e.movementY * 0.0024;
    pitch = Math.max(-1.55, Math.min(1.55, pitch));
  }

  var mouseDown = { 0: false, 2: false };

  function eyePos() { return new THREE.Vector3(pos.x, pos.y + EYE, pos.z); }
  function lookDir() {
    return new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    );
  }

  function tryInteract() {
    var zone = World.zoneAt(pos.x, pos.y, pos.z);
    if (zone === "vab") { Game.enterVAB(); }
    else if (zone === "launch") { Game.gotoLaunch(); }
  }

  /* ---------------- 挖掘/放置 ---------------- */
  function updateMining(dt) {
    if (!mouseDown[0]) { mining = null; updateBreakMesh(); return; }
    var hit = World.raycast(eyePos(), lookDir(), 5);
    if (!hit) { mining = null; updateBreakMesh(); return; }
    var def = BLOCKS[hit.block];
    if (!def || def.hard < 0) { mining = null; updateBreakMesh(); AudioSys.digTick("metal"); mouseDown[0] = false; return; }
    if (!mining || mining.x !== hit.x || mining.y !== hit.y || mining.z !== hit.z) {
      var total = Game.isCreative() ? Math.min(def.hard, 0.18) : def.hard;
      mining = { x: hit.x, y: hit.y, z: hit.z, progress: 0, total: total, tick: 0 };
    }
    mining.progress += dt;
    mining.tick += dt;
    if (mining.tick > 0.22) { mining.tick = 0; AudioSys.digTick(def.mat); }
    updateBreakMesh();
    if (mining.progress >= mining.total) {
      breakBlock(hit.x, hit.y, hit.z, def);
      mining = null;
      updateBreakMesh();
    }
  }

  function breakBlock(x, y, z, def) {
    var blockId = null;
    for (var id in BLOCKS) { if (BLOCKS[id] === def) { blockId = id; break; } }
    World.setBlock(x, y, z, 0);
    AudioSys.blockBreak(def.mat);
    if (def.drop) {
      for (var k in def.drop) {
        Game.addResource(k, def.drop[k]);
        pickupToast("+" + def.drop[k] + " " + Game.resName(k));
      }
    }
    var itemKey = blockId !== null ? dropMap[blockId] : null;
    if (itemKey) {
      itemCounts[itemKey] = (itemCounts[itemKey] || 0) + 1;
      refreshHotbarCounts();
      AudioSys.pop();
    }
  }

  function tryPlace() {
    var slot = hotbar[hotIndex];
    if (slot.kind !== "block") return;
    var creative = Game.isCreative();
    if (!creative && (itemCounts[slot.item] || 0) <= 0) { AudioSys.uiError(); return; }
    var hit = World.raycast(eyePos(), lookDir(), 5);
    if (!hit) return;
    var nx = hit.x + hit.face[0], ny = hit.y + hit.face[1], nz = hit.z + hit.face[2];
    // 不能放在玩家身体里
    var px0 = Math.floor(pos.x - W / 2), px1 = Math.floor(pos.x + W / 2);
    var pz0 = Math.floor(pos.z - W / 2), pz1 = Math.floor(pos.z + W / 2);
    var py0 = Math.floor(pos.y), py1 = Math.floor(pos.y + H);
    if (nx >= px0 && nx <= px1 && nz >= pz0 && nz <= pz1 && ny >= py0 && ny <= py1) return;
    if (World.getBlock(nx, ny, nz) !== 0) return;
    World.setBlock(nx, ny, nz, slot.block);
    if (!creative) itemCounts[slot.item]--;
    refreshHotbarCounts();
    AudioSys.blockPlace(BLOCKS[slot.block].mat);
  }

  function updateBreakMesh() {
    if (!breakMesh) return;
    if (mining) {
      breakMesh.visible = true;
      breakMesh.position.set(mining.x + 0.5, mining.y + 0.5, mining.z + 0.5);
      var f = mining.progress / mining.total;
      breakMesh.material.opacity = 0.25 + f * 0.45;
      var s = 1.002 + f * 0.02;
      breakMesh.scale.set(s, s, s);
    } else {
      breakMesh.visible = false;
    }
  }

  /* ---------------- 主更新 ---------------- */
  function update(dt) {
    if (!active) return;
    dt = Math.min(dt, 0.05);

    var speed = keys["ShiftLeft"] || keys["ShiftRight"] ? 6.4 : 4.2;
    var fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    var right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    var move = new THREE.Vector3();
    if (keys["KeyW"]) move.add(fwd);
    if (keys["KeyS"]) move.sub(fwd);
    if (keys["KeyD"]) move.add(right);
    if (keys["KeyA"]) move.sub(right);
    if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);

    vel.x = move.x; vel.z = move.z;
    vel.y -= 22 * dt;
    if (keys["Space"] && onGround) { vel.y = 7.6; onGround = false; }

    // 分轴碰撞
    var np = pos.clone();
    np.x += vel.x * dt;
    if (collides(np.x, pos.y, pos.z)) np.x = pos.x;
    np.z += vel.z * dt;
    if (collides(np.x, pos.y, np.z)) np.z = pos.z;
    np.y = pos.y + vel.y * dt;
    if (collides(np.x, np.y, np.z)) {
      if (vel.y < 0) onGround = true;
      vel.y = 0;
      np.y = pos.y;
    } else {
      if (vel.y < -0.1) onGround = false;
    }
    pos.copy(np);

    // 世界边界
    pos.x = Math.max(2, Math.min(World.WX - 2, pos.x));
    pos.z = Math.max(2, Math.min(World.WZ - 2, pos.z));
    if (pos.y < -10) { pos.set(66.5, 26, 62.5); vel.set(0, 0, 0); }

    // 脚步声
    if (onGround && move.lengthSq() > 0) {
      stepTimer -= dt;
      if (stepTimer <= 0) {
        stepTimer = speed > 5 ? 0.28 : 0.38;
        var below = World.getBlock(Math.floor(pos.x), Math.floor(pos.y - 0.2), Math.floor(pos.z));
        AudioSys.footstep(BLOCKS[below] ? BLOCKS[below].mat : "grass");
      }
    }

    updateMining(dt);

    // 相机
    camera.position.set(pos.x, pos.y + EYE, pos.z);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(yaw);
    camera.rotateX(pitch);

    // 交互提示
    var zone = World.zoneAt(pos.x, pos.y, pos.z);
    var tip = document.getElementById("interact-tip");
    if (zone === "vab") { tip.textContent = "按 E 进入装配大楼"; tip.classList.remove("hidden"); }
    else if (zone === "launch") { tip.textContent = "按 E 前往发射（使用当前火箭）"; tip.classList.remove("hidden"); }
    else tip.classList.add("hidden");
  }

  /* ---------------- 启停 ---------------- */
  function init(cam, scene) {
    camera = cam;
    var geo = new THREE.BoxGeometry(1, 1, 1);
    var mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, wireframe: false });
    breakMesh = new THREE.Mesh(geo, mat);
    breakMesh.visible = false;
    scene.add(breakMesh);

    document.addEventListener("keydown", function (e) { onKey(e, true); });
    document.addEventListener("keyup", function (e) { onKey(e, false); });
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointerlockchange", function () {
      locked = document.pointerLockElement === document.getElementById("game");
    });
    var cvs = document.getElementById("game");
    cvs.addEventListener("mousedown", function (e) {
      if (!active) return;
      if (!locked) { cvs.requestPointerLock(); return; }
      mouseDown[e.button] = true;
      if (e.button === 2) tryPlace();
    });
    document.addEventListener("mouseup", function (e) { mouseDown[e.button] = false; });
    document.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    document.addEventListener("wheel", function (e) {
      if (!active || !locked) return;
      selectSlot(hotIndex + (e.deltaY > 0 ? 1 : -1));
    });
    buildHotbarUI();
  }

  function setActive(a) {
    active = a;
    keys = {};
    mouseDown = { 0: false, 2: false };
    mining = null;
    if (!a && document.pointerLockElement) document.exitPointerLock();
  }

  function spawnAtPad() {
    pos.set(World.PAD_CENTER.x + 0.5 - 6, World.GROUND + 2, World.PAD_CENTER.z + 0.5);
    vel.set(0, 0, 0);
    yaw = -Math.PI / 2;
  }

  function getState() { return { pos: pos.toArray(), items: itemCounts }; }
  function loadState(s) {
    if (!s) return;
    if (s.pos) pos.fromArray(s.pos);
    if (s.items) { itemCounts = s.items; }
    buildHotbarUI();
  }

  return {
    init: init, update: update, setActive: setActive,
    pos: pos, spawnAtPad: spawnAtPad,
    getState: getState, loadState: loadState,
    refreshHotbarCounts: refreshHotbarCounts
  };
})();
