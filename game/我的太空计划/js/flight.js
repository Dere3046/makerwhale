/* ============================================================
 * flight.js —— 发射与飞行：轨道物理 / 分级 / 导航球 / 地图
 * 平面二维轨道力学（东-上平面），方块渲染
 * ============================================================ */
"use strict";

var Flight = (function () {
  /* ---------- 星球参数（类坎星） ---------- */
  var R = 600000;              // 半径 m
  var MU = 3.5316e12;          // 引力参数
  var ATMO = 70000;            // 大气层顶 m
  var SCALE_H = 5600;          // 大气标高
  var RHO0 = 1.2;

  /* ---------- 月球（方块月亮） ---------- */
  var MOON = {
    dist: 12000000,            // 轨道半径 m
    R: 200000,                 // 月球半径 m
    MU: 6.5138e10,             // 引力参数
    a0: 0.9                    // 初始相位角
  };
  MOON.T = Math.PI * 2 * Math.sqrt(Math.pow(MOON.dist, 3) / MU);
  MOON.SOI = 2400000;

  function moonAngle(t) { return MOON.a0 + Math.PI * 2 * t / MOON.T; }
  function moonPosAt(t) {
    var a = moonAngle(t);
    return new THREE.Vector2(Math.cos(a) * MOON.dist, Math.sin(a) * MOON.dist);
  }
  function moonVelAt(t) {
    var a = moonAngle(t);
    var v = Math.sqrt(MU / MOON.dist);
    return new THREE.Vector2(-Math.sin(a) * v, Math.cos(a) * v);
  }

  var scene = null, camera = null;
  var active = false;

  /* ---------- 物理状态 ---------- */
  var st = null; // 全部飞行状态

  /* ---------- 渲染对象 ---------- */
  var rocketGroup = null, builtModel = null;
  var planetMesh = null, spaceMesh = null, stars = null, cloudGroup = null;
  var moonMesh = null;
  var planetTex = null, moonTex = null;
  var flameGroup = null, flameLight = null;
  var debris = [];
  var chuteMesh = null;
  var skyColorLow = new THREE.Color(0x87c5eb);
  var skyColorHigh = new THREE.Color(0x02030a);
  var worldAttached = false;

  var PAD = { x: 0, y: 0, z: 0 }; // 渲染中的发射台位置（初始化时设置）

  function initScene() {
    scene = new THREE.Scene();
    scene.background = skyColorLow.clone();
    camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2000000);

    scene.add(new THREE.AmbientLight(0xdfe8f0, 0.7));
    var sun = new THREE.DirectionalLight(0xfff2dc, 0.9);
    sun.position.set(0.4, 1, 0.3).multiplyScalar(100);
    scene.add(sun);

    // 星空
    var starGeo = new THREE.BufferGeometry();
    var sp = [];
    var rnd = TEX.rngFactory(4242);
    for (var i = 0; i < 900; i++) {
      var v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(1500);
      sp.push(v.x, v.y, v.z);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0 }));
    scene.add(stars);

    // 远景星球（1 单位 = 1km，仅高空显示）
    var planetTexCv = document.createElement("canvas");
    planetTexCv.width = 128; planetTexCv.height = 64;
    var pc = planetTexCv.getContext("2d");
    var prnd = TEX.rngFactory(999);
    for (var y = 0; y < 64; y++)
      for (var x = 0; x < 128; x++) {
        var lat = Math.abs(y - 32) / 32;
        var n = prnd();
        var col;
        if (lat > 0.86) col = "#e8f0f0";
        else if (n < 0.62) col = n < 0.3 ? "#3a66c8" : "#2f57b0";
        else col = n < 0.82 ? "#5a9c3a" : "#8a6f4a";
        pc.fillStyle = col;
        pc.fillRect(x, y, 1, 1);
      }
    planetTex = new THREE.CanvasTexture(planetTexCv);
    planetTex.magFilter = THREE.NearestFilter;
    planetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(600, 48, 32),
      new THREE.MeshLambertMaterial({ map: planetTex })
    );
    planetMesh.visible = false;
    scene.add(planetMesh);

    // 方块月球贴图（灰色陨石坑）
    var moonTexCv = document.createElement("canvas");
    moonTexCv.width = 64; moonTexCv.height = 32;
    var mc = moonTexCv.getContext("2d");
    var mrnd = TEX.rngFactory(777001);
    for (var my = 0; my < 32; my++)
      for (var mx = 0; mx < 64; mx++) {
        var mn = mrnd();
        var g = mn < 0.15 ? 90 : (mn < 0.85 ? 150 + Math.floor(mrnd() * 40) : 200);
        mc.fillStyle = "rgb(" + g + "," + g + "," + (g + 8) + ")";
        mc.fillRect(mx, my, 1, 1);
      }
    // 大陨石坑
    for (var cr = 0; cr < 8; cr++) {
      var ccx = Math.floor(mrnd() * 64), ccy = Math.floor(mrnd() * 32), crr = 2 + Math.floor(mrnd() * 3);
      mc.fillStyle = "rgba(70,70,84,0.85)";
      mc.fillRect(ccx - crr, ccy - crr, crr * 2, crr * 2);
      mc.fillStyle = "rgba(210,210,224,0.7)";
      mc.fillRect(ccx - crr, ccy - crr, crr * 2, 1);
    }
    moonTex = new THREE.CanvasTexture(moonTexCv);
    moonTex.magFilter = THREE.NearestFilter;
    moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(MOON.R / 1000, 32, 24),
      new THREE.MeshLambertMaterial({ map: moonTex })
    );
    moonMesh.visible = false;
    scene.add(moonMesh);
    // 大气光晕
    spaceMesh = new THREE.Mesh(
      new THREE.SphereGeometry(612, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0x6fb8ff, transparent: true, opacity: 0.15, side: THREE.BackSide })
    );
    spaceMesh.visible = false;
    scene.add(spaceMesh);

    // 方块云
    cloudGroup = new THREE.Group();
    var cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    var crnd = TEX.rngFactory(555);
    for (var c = 0; c < 30; c++) {
      var cl = new THREE.Group();
      var nb = 3 + Math.floor(crnd() * 5);
      for (var b = 0; b < nb; b++) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(8 + crnd() * 10, 2.5, 8 + crnd() * 10), cloudMat);
        m.position.set((crnd() - 0.5) * 22, (crnd() - 0.5) * 2, (crnd() - 0.5) * 22);
        cl.add(m);
      }
      cl.position.set((crnd() - 0.5) * 1600, 500 + crnd() * 1400, (crnd() - 0.5) * 1600);
      cloudGroup.add(cl);
    }
    scene.add(cloudGroup);

    // 尾焰
    flameGroup = new THREE.Group();
    var flameCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 3, 0.9),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.95 })
    );
    flameCore.name = "core";
    var flameOuter = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 4.6, 1.5),
      new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.55 })
    );
    flameOuter.name = "outer";
    flameGroup.add(flameCore);
    flameGroup.add(flameOuter);
    flameLight = new THREE.PointLight(0xffaa44, 0, 60);
    flameGroup.add(flameLight);
    flameGroup.visible = false;
    scene.add(flameGroup);

    // 降落伞（方块伞盖）
    chuteMesh = new THREE.Group();
    var canopy = new THREE.Group();
    var cpMat = new THREE.MeshLambertMaterial({ color: 0xe05a3a });
    var cpMat2 = new THREE.MeshLambertMaterial({ color: 0xf0f0e0 });
    for (var cx = -2; cx <= 2; cx++)
      for (var cz = -2; cz <= 2; cz++) {
        if (Math.abs(cx) === 2 && Math.abs(cz) === 2) continue;
        var seg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.5), (cx + cz) % 2 === 0 ? cpMat : cpMat2);
        seg.position.set(cx * 1.5, -Math.abs(cx) * 0.35 - Math.abs(cz) * 0.35, cz * 1.5);
        canopy.add(seg);
      }
    canopy.position.y = 9;
    chuteMesh.add(canopy);
    var lineMat = new THREE.LineBasicMaterial({ color: 0xd8d8c8 });
    var lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(-3, 8.6, -3),
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(3, 8.6, -3),
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(-3, 8.6, 3),
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(3, 8.6, 3)
    ]);
    chuteMesh.add(new THREE.LineSegments(lineGeo, lineMat));
    chuteMesh.visible = false;
    scene.add(chuteMesh);
  }

  /* ---------- 火箭状态初始化 ---------- */
  function segmentOf(rocket, stackIndex) {
    // 段号：从顶部数被多少分离器隔开
    var seg = 0;
    for (var i = 0; i <= stackIndex; i++) {
      var d = Parts.byId[rocket.stack[i]];
      if (d && d.decoupler && i <= stackIndex && i !== stackIndex) seg++;
      else if (d && d.decoupler && i === stackIndex) { /* 分离器属于下段 */ seg++; }
    }
    return seg;
  }

  function setupRocket(rocket) {
    var stats = Parts.calcStats(rocket);
    var stages = Parts.computeStages(rocket);

    // 段燃料池
    var segFuel = {};
    var segParts = {};
    rocket.stack.forEach(function (id, i) {
      var d = Parts.byId[id];
      if (!d) return;
      var seg = segmentOf(rocket, i);
      segFuel[seg] = (segFuel[seg] || 0) + (d.fuel || 0);
      (segParts[seg] = segParts[seg] || []).push(i);
    });

    st = {
      rocket: rocket,
      stages: stages,
      stageIndex: -1,           // 尚未点火
      met: 0,
      warp: 1, warpIdx: 0,
      throttle: 1.0,
      sas: true,
      // 平面坐标：x 沿地表东向弧线，y 从星心
      pos: new THREE.Vector2(0, R),     // 星心系
      vel: new THREE.Vector2(0, 0),
      att: Math.PI / 2,          // 绝对姿态角（PI/2 = 竖直向上）
      attRate: 0,
      segFuel: segFuel,
      segParts: segParts,
      currentSeg: 0,             // 当前底段号（越大越靠下）
      maxSeg: 0,
      solidUnits: {},            // key stackIndex_rIndex -> 剩余
      burning: [],               // 当前燃烧的 items
      elec: stats.elec, elecMax: Math.max(stats.elec, 1),
      elecGen: 0,
      mass: stats.mass,
      chuteState: 0,             // 0收纳 1半开 2全开
      landed: true,
      dead: false,
      done: false,
      simTime: 0,                // 全程模拟时钟（月球公转用）
      maxAlt: 0, maxSpd: 0,
      science: 0,
      sciDone: {},
      startTime: 0,
      gForce: 1,
      q: 0,
      status: "发射前"
    };
    for (var k in segFuel) st.maxSeg = Math.max(st.maxSeg, parseInt(k, 10));
    st.currentSeg = st.maxSeg;

    // 太阳能
    rocket.stack.forEach(function (id, i) {
      (rocket.radials[i] || []).concat([id]).forEach(function (pid) {
        var d = Parts.byId[pid];
        if (d && d.elecGen) st.elecGen += d.elecGen;
      });
    });

    // 固推装填
    rocket.stack.forEach(function (id, i) {
      (rocket.radials[i] || []).forEach(function (rid, ri) {
        var d = Parts.byId[rid];
        if (d && d.solid) st.solidUnits[i + "_" + ri] = d.solid;
      });
    });

    // 模型
    if (builtModel) scene.remove(builtModel.group);
    builtModel = RocketModel.build(rocket);
    rocketGroup = builtModel.group;
    scene.add(rocketGroup);
  }

  /* ---------- 帮助函数 ---------- */
  function altitude() { return st.pos.length() - R; }
  function upVec() { return st.pos.clone().normalize(); }
  function eastVec() { var u = upVec(); return new THREE.Vector2(u.y, -u.x); }
  function pitchAngle() {
    // 姿态相对当地水平的仰角
    var u = upVec();
    var posAng = Math.atan2(u.y, u.x); // 当地"上"的绝对角
    return normAngle(st.att - (posAng - Math.PI / 2));
  }
  function density() {
    var a = altitude();
    if (a > ATMO) return 0;
    return RHO0 * Math.exp(-a / SCALE_H);
  }
  function orbitInfo() {
    var r = st.pos.length();
    var v2 = st.vel.lengthSq();
    var energy = v2 / 2 - MU / r;
    var a = -MU / (2 * energy);
    // 角动量
    var h = st.pos.x * st.vel.y - st.pos.y * st.vel.x;
    var e = Math.sqrt(Math.max(0, 1 + 2 * energy * h * h / (MU * MU)));
    var ap = a * (1 + e) - R, pe = a * (1 - e) - R;
    if (energy >= 0) { ap = Infinity; }
    return { a: a, e: e, ap: ap, pe: pe, h: h, energy: energy };
  }

  /* ---------- 分级 ---------- */
  function activateNextStage() {
    if (st.dead || st.done) return;
    if (st.stageIndex >= st.stages.length - 1) { AudioSys.uiError(); return; }
    st.stageIndex++;
    var stage = st.stages[st.stageIndex];
    if (stage.type === "ignite") {
      st.burning = st.burning.concat(stage.items.filter(function (it) {
        // 该 item 是否还在船上
        return itemAlive(it);
      }));
      AudioSys.ignition();
      if (st.met === 0) st.startTime = performance.now();
      toast("第 " + (st.stageIndex + 1) + " 级点火！", false);
    } else if (stage.type === "decouple") {
      doDecouple(stage.items[0].stackIndex);
      toast("级间分离", false);
    } else if (stage.type === "chute") {
      deployChute();
    }
    refreshStageUI();
  }

  function itemAlive(it) {
    var seg = segmentOf(st.rocket, it.stackIndex);
    return seg <= st.currentSeg;
  }

  function doDecouple(decIdx) {
    AudioSys.decouple();
    // 移除 decIdx 及其下所有 stack 零件的质量与模型
    var droppedMass = 0;
    var dropSegMin = segmentOf(st.rocket, decIdx);
    for (var i = decIdx; i < st.rocket.stack.length; i++) {
      var d = Parts.byId[st.rocket.stack[i]];
      if (!d) continue;
      droppedMass += d.mass;
      (st.rocket.radials[i] || []).forEach(function (rid, ri) {
        var rd = Parts.byId[rid];
        if (rd) droppedMass += rd.mass + (st.solidUnits[i + "_" + ri] || 0);
        delete st.solidUnits[i + "_" + ri];
      });
    }
    // 掉落段的剩余液体燃料
    for (var s = dropSegMin; s <= st.maxSeg; s++) {
      droppedMass += st.segFuel[s] || 0;
      st.segFuel[s] = 0;
    }
    st.currentSeg = dropSegMin - 1;
    st.mass = Math.max(0.1, st.mass - droppedMass);
    // 停止已分离引擎
    st.burning = st.burning.filter(function (it) { return itemAlive(it); });

    // 模型拆分 → 碎片
    var dropped = new THREE.Group();
    var keep = [];
    builtModel.partNodes.forEach(function (pn) {
      if (pn.stackIndex >= decIdx) {
        rocketGroup.remove(pn.mesh);
        dropped.add(pn.mesh);
      } else keep.push(pn);
    });
    builtModel.partNodes = keep;
    if (dropped.children.length) {
      dropped.position.copy(rocketGroup.position);
      dropped.rotation.copy(rocketGroup.rotation);
      scene.add(dropped);
      debris.push({ mesh: dropped, vel: new THREE.Vector3((Math.random() - 0.5) * 2, -3, (Math.random() - 0.5) * 2), spin: (Math.random() - 0.5) * 1.5, life: 12 });
    }
    // 火箭底部对齐：把保留零件整体下移
    var minY = Infinity;
    keep.forEach(function (pn) { minY = Math.min(minY, pn.y0); });
    if (minY !== Infinity && minY > 0) {
      keep.forEach(function (pn) { pn.mesh.position.y -= minY; pn.y0 -= minY; });
    }
  }

  function deployChute() {
    var hasChute = st.rocket.stack.some(function (id, i) {
      return Parts.byId[id] && Parts.byId[id].chute && segmentOf(st.rocket, i) <= st.currentSeg;
    });
    if (!hasChute) { AudioSys.uiError(); return; }
    if (st.chuteState === 0) {
      st.chuteState = altitude() < 1200 ? 2 : 1;
      AudioSys.chuteDeploy();
      chuteMesh.visible = true;
      toast(st.chuteState === 2 ? "降落伞完全展开！" : "降落伞半开待命", false);
    }
  }

  /* ---------- 提示 ---------- */
  function toast(text, milestone) {
    var box = document.getElementById("flight-toasts");
    var t = document.createElement("div");
    t.className = "fl-toast" + (milestone ? " milestone" : "");
    t.textContent = text;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 4100);
    if (milestone) AudioSys.uiSuccess();
  }

  /* ---------- 物理步进 ---------- */
  var keys = {};
  var WARPS = [1, 2, 4, 10, 50, 100, 1000, 5000];

  function physStep(dt) {
    if (st.dead || st.done) return;
    if (st.stageIndex >= 0) st.met += dt;
    st.simTime += dt;

    var alt = altitude();
    var rho = density();
    var up = upVec();
    var east = eastVec();

    /* --- 姿态控制 --- */
    var torque = 0;
    builtModel.partNodes.forEach(function (pn) {
      if (pn.def.torque) torque += pn.def.torque;
    });
    var ctrl = 0;
    if (keys["KeyA"]) ctrl = 1;
    if (keys["KeyD"]) ctrl = -1;
    var hasElec = st.elec > 0.1;
    if (!hasElec) ctrl = 0;
    if (ctrl !== 0) {
      st.attRate += ctrl * torque / Math.max(st.mass, 0.2) * 0.6 * dt;
      st.elec = Math.max(0, st.elec - 1.6 * dt);
    } else if (st.sas && hasElec) {
      st.attRate -= st.attRate * Math.min(1, 3.5 * dt);
      st.elec = Math.max(0, st.elec - 0.25 * dt);
    }
    // 尾翼气动稳定：向速度方向对齐
    var spd = st.vel.length();
    if (rho > 0.001 && spd > 40) {
      var finCount = 0;
      builtModel.partNodes.forEach(function (pn) { if (pn.def.finStab) finCount++; });
      if (finCount > 0) {
        var velAbs = Math.atan2(st.vel.y, st.vel.x); // 速度绝对角
        var diff = normAngle(velAbs - st.att);
        st.attRate += diff * Math.min(0.5, finCount * 0.12) * Math.min(1, rho * spd * spd / 40000) * dt * 3;
        st.attRate -= st.attRate * Math.min(1, finCount * 0.4 * dt);
      }
    }
    st.attRate = Math.max(-1.6, Math.min(1.6, st.attRate));
    st.att += st.attRate * dt;

    /* --- 推力 --- */
    var thrust = 0, fuelRate = 0, solidThrust = 0;
    var burningNow = [];
    st.burning.forEach(function (it) {
      var d = Parts.byId[it.id];
      if (!d || !d.thrust) return;
      if (d.solid) {
        var key = it.stackIndex + "_" + it.rIndex;
        if ((st.solidUnits[key] || 0) > 0) {
          solidThrust += d.thrust;
          var burn = d.thrust / (d.isp * 9.81) * dt;
          st.solidUnits[key] = Math.max(0, st.solidUnits[key] - burn);
          st.mass = Math.max(0.1, st.mass - burn);
          burningNow.push(it);
        }
      } else {
        var seg = segmentOf(st.rocket, it.stackIndex);
        var pool = st.segFuel[seg] || 0;
        // 允许消耗当前段以上的同株燃料（简化：本段）
        if (pool > 0 && st.throttle > 0) {
          thrust += d.thrust * st.throttle;
          var burn2 = d.thrust * st.throttle / (d.isp * 9.81) * dt;
          burn2 = Math.min(burn2, pool);
          st.segFuel[seg] = pool - burn2;
          st.mass = Math.max(0.1, st.mass - burn2);
          burningNow.push(it);
        }
      }
    });
    var totalThrust = thrust + solidThrust; // kN
    var thrustDir = new THREE.Vector2(Math.cos(st.att), Math.sin(st.att));

    /* --- 合力 --- */
    var r = st.pos.length();
    var acc = new THREE.Vector2();
    // 主星引力
    acc.add(st.pos.clone().multiplyScalar(-MU / (r * r * r)));
    // 月球引力
    var mp = moonPosAt(st.simTime);
    var toMoon = mp.clone().sub(st.pos);
    var md = toMoon.length();
    if (md > MOON.R * 0.5) {
      acc.add(toMoon.clone().multiplyScalar(MOON.MU / (md * md * md)));
    }
    // 起飞检测（必须在推力并入合力【之前】：
    // 否则点火第一帧推力被跳过、只剩重力，高度微降会被误判为"着陆成功"）
    if (st.landed) {
      var upAcc = totalThrust / st.mass - MU / (r * r);
      if (upAcc > 0) {
        st.landed = false;
        toast("升空！", false);
      } else {
        st.vel.set(0, 0);
      }
    }
    // 推力（吨 → kN: a = F/m, F kN, m t → m/s²）
    if (totalThrust > 0 && !st.landed) {
      acc.add(thrustDir.clone().multiplyScalar(totalThrust / st.mass));
    }
    // 阻力
    st.q = 0.5 * rho * spd * spd;
    if (rho > 0 && spd > 0.1 && !st.landed) {
      var cd = 0.35;
      var hasNose = builtModel.partNodes.some(function (pn) { return pn.def.noseDrag; });
      var hasPodTop = st.rocket.stack.length && Parts.byId[st.rocket.stack[0]] && (Parts.byId[st.rocket.stack[0]].pod || Parts.byId[st.rocket.stack[0]].chute);
      if (hasNose) cd *= 0.55;
      else if (!hasPodTop) cd *= 1.4;
      var area = 3.0;
      var dragF = 0.5 * rho * spd * spd * cd * area / 1000; // kN
      // 降落伞
      if (st.chuteState === 1) dragF += 0.5 * rho * spd * spd * 25 / 1000;
      if (st.chuteState === 2) dragF += 0.5 * rho * spd * spd * 300 / 1000;
      acc.add(st.vel.clone().normalize().multiplyScalar(-dragF / st.mass));
    }
    st.gForce = acc.clone().add(st.pos.clone().multiplyScalar(MU / (r * r * r))).length() / 9.81;
    if (st.landed) st.gForce = 1;

    if (!st.landed) {
      st.vel.add(acc.multiplyScalar(dt));
      st.pos.add(st.vel.clone().multiplyScalar(dt));
    }

    // 降落伞自动全开
    if (st.chuteState === 1 && alt < 1200) {
      st.chuteState = 2;
      AudioSys.chuteDeploy();
      toast("降落伞完全展开！", false);
    }

    // 电力
    st.elec = Math.min(st.elecMax, st.elec + st.elecGen * dt);

    // 统计（用更新后的位置重新计算高度——修复点火即"着陆"的 bug）
    var altNow = altitude();
    st.maxAlt = Math.max(st.maxAlt, altNow);
    st.maxSpd = Math.max(st.maxSpd, spd);
    st.burningActive = burningNow.length > 0;
    st.thrustNow = totalThrust;
    st.solidActive = solidThrust > 0;

    // 月球状态
    var moonSurf = md - MOON.R;
    st.moonDist = moonSurf;

    // 里程碑
    Game.checkMilestones(st, orbitInfo(), { alt: altNow, moonDist: moonSurf });

    /* --- 主星落地判定（位置已更新，且必须处于真正的下降段） --- */
    if (altNow <= 0 && !st.landed) {
      var up2 = upVec();
      var east2 = eastVec();
      var vs = st.vel.dot(up2);          // + 上升 / - 下降
      var hs = Math.abs(st.vel.dot(east2));
      if (vs > 0.5 || st.met < 2) {
        // 上升中 / 刚点火的过渡帧：只把位置夹回地表，绝不判定着陆
        st.pos.setLength(R + 0.05);
      } else if (Math.abs(vs) < 12 && hs < 15) {
        st.landed = true;
        st.vel.set(0, 0);
        st.pos.setLength(R);
        st.warpIdx = 0; st.warp = 1;
        st.status = "已着陆";
        toast("接地确认！方块航天员安然无恙。", true);
        var refP = st;
        setTimeout(function () { if (refP === st) endFlight(true); }, 1400);
      } else {
        crash();
      }
    }

    /* --- 月面着陆判定 --- */
    if (moonSurf <= 0 && !st.landed && !st.dead) {
      var relVel = st.vel.clone().sub(moonVelAt(st.simTime));
      if (relVel.length() < 14) {
        st.landed = true;
        st.landedMoon = true;
        st.vel.copy(moonVelAt(st.simTime));
        st.warpIdx = 0; st.warp = 1;
        st.status = "月面着陆！";
        toast("🌙 月面着陆成功！！这是方块的一大步！", true);
        Game.checkMilestones(st, orbitInfo(), { alt: altNow, moonDist: 0, moonLanded: true });
        var refM = st;
        setTimeout(function () { if (refM === st) endFlight(true); }, 1800);
      } else {
        crash();
      }
    }
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function crash() {
    if (st.dead) return;
    st.dead = true;
    st.status = "已坠毁";
    st.warpIdx = 0; st.warp = 1;
    AudioSys.engineStop();
    AudioSys.windStop();
    AudioSys.explosion(true);
    rocketGroup.visible = false;
    chuteMesh.visible = false;
    flameGroup.visible = false;
    spawnExplosion(rocketGroup.position);
    var refC = st;
    setTimeout(function () { if (refC === st) endFlight(false); }, 2200);
  }

  var explosionParticles = [];
  function spawnExplosion(pos) {
    var g = new THREE.Group();
    var cols = [0xffd24a, 0xff7a2a, 0xd83a1e, 0x555555];
    for (var i = 0; i < 40; i++) {
      var m = new THREE.Mesh(
        new THREE.BoxGeometry(0.6 + Math.random(), 0.6 + Math.random(), 0.6 + Math.random()),
        new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true })
      );
      m.position.copy(pos);
      m.userData.vel = new THREE.Vector3((Math.random() - 0.5) * 24, Math.random() * 22, (Math.random() - 0.5) * 24);
      g.add(m);
    }
    scene.add(g);
    explosionParticles.push({ group: g, life: 2.4 });
  }

  /* ---------- 科学实验 ---------- */
  function runScience() {
    var hasSci = builtModel && builtModel.partNodes.some(function (pn) { return pn.def.science; });
    if (!hasSci) { toast("船上没有科学设备！", false); AudioSys.uiError(); return; }
    if (st.elec < 5) { toast("电力不足！", false); AudioSys.uiError(); return; }
    var alt = altitude();
    var band, name, value;
    if (alt < 12000) { band = "low"; name = "低空飞行"; value = 8; }
    else if (alt < ATMO) { band = "high"; name = "高空飞行"; value = 14; }
    else if (alt < 250000) { band = "spaceLow"; name = "近空间"; value = 25; }
    else { band = "spaceHigh"; name = "高层空间"; value = 40; }
    if (st.sciDone[band]) { toast("该区域实验已完成", false); return; }
    st.sciDone[band] = true;
    st.elec -= 5;
    st.science += value;
    toast("🧪 " + name + "实验完成 +" + value + " 科学", true);
  }

  /* ---------- 渲染更新 ---------- */
  var camYawF = 0.5, camPitchF = 0.25, camDistF = 26;
  var dragging = false, lastX = 0, lastY = 0;
  var shakeT = 0;

  function updateRender(dt) {
    var alt = altitude();
    var spd = st.vel.length();
    // 渲染位置：发射台系。downrange = 沿地表弧长
    var posAng = Math.atan2(st.pos.y, st.pos.x);
    var downrange = (Math.PI / 2 - posAng) * R;
    var renderX = PAD.x + Math.max(-100000, Math.min(100000, downrange));
    var renderY = PAD.y + alt;
    if (!st.dead) rocketGroup.position.set(renderX, renderY, PAD.z);
    // 姿态
    var pitchRel = pitchAngle();
    rocketGroup.rotation.set(0, 0, 0);
    rocketGroup.rotateZ(pitchRel - Math.PI / 2);
    if (st.burningActive && st.thrustNow > 60) {
      shakeT += dt * 30;
      rocketGroup.rotation.z += Math.sin(shakeT * 7.3) * 0.004;
      rocketGroup.position.x += Math.sin(shakeT * 11.7) * 0.05;
    }

    // 尾焰
    if (st.burningActive && !st.landed || (st.burningActive && st.thrustNow > 0)) {
      flameGroup.visible = true;
      var fy = -1.2 - (st.thrustNow / 100);
      var local = new THREE.Vector3(0, fy, 0);
      rocketGroup.updateMatrixWorld();
      flameGroup.position.copy(local.applyMatrix4(rocketGroup.matrixWorld));
      flameGroup.rotation.copy(rocketGroup.rotation);
      var s = 0.6 + Math.random() * 0.3 + st.thrustNow / 300;
      flameGroup.scale.set(s, s * (1 + Math.random() * 0.3), s);
      flameLight.intensity = 1.5 + Math.random();
    } else {
      flameGroup.visible = false;
      flameLight.intensity = 0;
    }

    // 降落伞
    if (st.chuteState > 0 && !st.dead) {
      chuteMesh.visible = true;
      chuteMesh.position.set(rocketGroup.position.x, rocketGroup.position.y + builtModel.height, rocketGroup.position.z);
      var cs = st.chuteState === 2 ? 1 : 0.35;
      chuteMesh.scale.set(cs, cs, cs);
    } else chuteMesh.visible = false;

    // 天空颜色/星星/星球
    var f = Math.min(1, alt / 60000);
    scene.background.copy(skyColorLow).lerp(skyColorHigh, f);
    stars.material.opacity = Math.max(0, f - 0.35) / 0.65;
    stars.position.copy(rocketGroup.position);
    var showPlanet = alt > 7000;
    planetMesh.visible = showPlanet;
    spaceMesh.visible = showPlanet;
    if (showPlanet) {
      // 1 unit = 1km：本地地平系中星球中心永远在正下方
      var centerDist = (R + alt) / 1000;
      var ang = downrange / R;
      planetMesh.position.copy(rocketGroup.position).add(new THREE.Vector3(0, -centerDist, 0));
      planetMesh.rotation.z = -ang;   // 贴图随下方地表滚动
      spaceMesh.position.copy(planetMesh.position);
      var atGlow = Math.max(0.03, 0.2 - alt / ATMO * 0.15);
      spaceMesh.material.opacity = atGlow;
    }
    // 方块月球（本地地平系）
    if (moonMesh) {
      var mp2 = moonPosAt(st.simTime);
      var upv = upVec(), ev = eastVec();
      var dMoon = mp2.clone().sub(st.pos);
      moonMesh.visible = alt > 2000;
      if (moonMesh.visible) {
        moonMesh.position.set(
          rocketGroup.position.x + dMoon.dot(ev) / 1000,
          rocketGroup.position.y + dMoon.dot(upv) / 1000,
          rocketGroup.position.z
        );
        moonMesh.rotation.z = moonAngle(st.simTime);
      }
    }
    // 体素世界的显隐
    if (worldAttached) World.group.visible = alt < 7000 && Math.abs(downrange) < 3000;
    cloudGroup.visible = alt < 12000;

    // 碎片
    for (var i = debris.length - 1; i >= 0; i--) {
      var d = debris[i];
      d.vel.y -= 9.8 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.z += d.spin * dt;
      d.life -= dt;
      if (d.life <= 0) { scene.remove(d.mesh); debris.splice(i, 1); }
    }
    // 爆炸粒子
    for (var e = explosionParticles.length - 1; e >= 0; e--) {
      var ex = explosionParticles[e];
      ex.life -= dt;
      ex.group.children.forEach(function (m) {
        m.userData.vel.y -= 20 * dt;
        m.position.addScaledVector(m.userData.vel, dt);
        m.material.opacity = Math.max(0, ex.life / 2.4);
        m.rotation.x += dt * 3; m.rotation.y += dt * 2;
      });
      if (ex.life <= 0) { scene.remove(ex.group); explosionParticles.splice(e, 1); }
    }

    // 相机跟随
    var target = st.dead ? rocketGroup.position : rocketGroup.position;
    var ch = builtModel ? builtModel.height / 2 : 5;
    camera.position.set(
      target.x + Math.sin(camYawF) * Math.cos(camPitchF) * camDistF,
      target.y + ch + Math.sin(camPitchF) * camDistF,
      target.z + Math.cos(camYawF) * Math.cos(camPitchF) * camDistF
    );
    camera.lookAt(target.x, target.y + ch, target.z);

    // 声音
    if (!st.dead && !st.done) {
      if (st.burningActive) {
        AudioSys.engineSet(Math.max(st.thrustNow > 0 ? 0.25 : 0, Math.min(1, st.thrustNow / 250)), st.solidActive ? 0.5 : 0);
      } else {
        AudioSys.engineSet(0, 0);
      }
      var windI = Math.min(1, st.q / 15000) * Math.min(1, density() / 0.1);
      AudioSys.windSet(windI);
    }
  }

  /* ---------- 导航球 ---------- */
  function drawNavball() {
    var cvs = document.getElementById("navball");
    var c = cvs.getContext("2d");
    var CX = 110, CY = 110, RD = 100;
    c.clearRect(0, 0, 220, 220);
    c.save();
    c.beginPath();
    c.arc(CX, CY, RD, 0, Math.PI * 2);
    c.clip();

    var pitchRel = pitchAngle();           // 火箭仰角（0=水平, PI/2=竖直）
    var K = RD * 1.2;
    var horizonY = CY + (pitchRel / (Math.PI / 2)) * K;

    // 天空
    var skyGrad = c.createLinearGradient(0, horizonY - RD, 0, horizonY);
    skyGrad.addColorStop(0, "#1c66c8");
    skyGrad.addColorStop(1, "#5aa8e8");
    c.fillStyle = skyGrad;
    c.fillRect(0, 0, 220, Math.max(0, horizonY));
    // 地面
    var gndGrad = c.createLinearGradient(0, horizonY, 0, horizonY + RD);
    gndGrad.addColorStop(0, "#b07840");
    gndGrad.addColorStop(1, "#6b4426");
    c.fillStyle = gndGrad;
    c.fillRect(0, Math.max(0, horizonY), 220, 220);
    // 地平线
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, horizonY); c.lineTo(220, horizonY); c.stroke();

    // 俯仰刻度
    c.fillStyle = "rgba(255,255,255,.85)";
    c.strokeStyle = "rgba(255,255,255,.7)";
    c.lineWidth = 1.5;
    c.font = "bold 11px Consolas";
    c.textAlign = "center";
    for (var deg = -80; deg <= 80; deg += 10) {
      if (deg === 0) continue;
      var y = horizonY - deg / 90 * K;
      if (y < 10 || y > 210) continue;
      var w = deg % 30 === 0 ? 34 : 18;
      c.beginPath(); c.moveTo(CX - w, y); c.lineTo(CX + w, y); c.stroke();
      if (deg % 30 === 0) c.fillText(Math.abs(deg) + "", CX - w - 14, y + 4);
    }

    // 顺行标记（速度方向）
    var spd = st.vel.length();
    if (spd > 5) {
      var up = upVec(), east = eastVec();
      var velPitch = Math.atan2(st.vel.dot(up), st.vel.dot(east)); // 相对水平
      var py = horizonY - (velPitch / (Math.PI / 2)) * K;
      if (py > 8 && py < 212) {
        c.strokeStyle = "#c8ff4a";
        c.lineWidth = 2.5;
        c.beginPath(); c.arc(CX, py, 9, 0, Math.PI * 2); c.stroke();
        c.beginPath();
        c.moveTo(CX - 16, py); c.lineTo(CX - 9, py);
        c.moveTo(CX + 9, py); c.lineTo(CX + 16, py);
        c.moveTo(CX, py - 16); c.lineTo(CX, py - 9);
        c.stroke();
        c.fillStyle = "#c8ff4a";
        c.fillRect(CX - 1.5, py - 1.5, 3, 3);
      }
    }
    c.restore();

    // 中心飞行器指示（KSP 橙色 V 形）
    c.strokeStyle = "#ff9c1e";
    c.lineWidth = 4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(CX - 34, CY); c.lineTo(CX - 12, CY);
    c.lineTo(CX, CY + 10); c.lineTo(CX + 12, CY);
    c.lineTo(CX + 34, CY);
    c.stroke();
    c.fillStyle = "#ff9c1e";
    c.beginPath(); c.arc(CX, CY, 3.4, 0, Math.PI * 2); c.fill();

    // 外圈刻度
    c.strokeStyle = "rgba(255,255,255,.35)";
    c.lineWidth = 1;
    for (var a = 0; a < 360; a += 15) {
      var rad = a * Math.PI / 180;
      var r1 = RD - (a % 45 === 0 ? 8 : 4);
      c.beginPath();
      c.moveTo(CX + Math.cos(rad) * r1, CY + Math.sin(rad) * r1);
      c.lineTo(CX + Math.cos(rad) * RD, CY + Math.sin(rad) * RD);
      c.stroke();
    }
  }

  /* ---------- 3D 轨道地图 ---------- */
  var mapOn = false;
  var mapScene = null, mapCamera = null;
  var mapPlanet = null, mapAtmoShell = null, mapMoon = null, mapMoonOrbit = null;
  var mapOrbitLine = null, mapShip = null, mapApMarker = null, mapPeMarker = null, mapKsc = null;
  var mapYaw = 1.1, mapPitch = 0.55, mapDist = 340;
  var MAP_SCALE = 1 / 10000;   // 1 单位 = 10 km
  var mapLabels = {};
  var ORBIT_PTS = 200;

  function makeMapLabel(cls, text) {
    var el = document.createElement("div");
    el.className = "map-label " + cls;
    el.textContent = text;
    document.getElementById("map-labels").appendChild(el);
    return el;
  }

  function initMapScene() {
    mapScene = new THREE.Scene();
    mapScene.background = new THREE.Color(0x04060e);
    mapCamera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 60000);

    mapScene.add(new THREE.AmbientLight(0x8898a8, 0.9));
    var sun = new THREE.DirectionalLight(0xfff2dc, 0.9);
    sun.position.set(3, 2, 4);
    mapScene.add(sun);

    // 星空
    var starGeo = new THREE.BufferGeometry();
    var sp = [];
    var rnd = TEX.rngFactory(9911);
    for (var i = 0; i < 1200; i++) {
      var v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(30000);
      sp.push(v.x, v.y, v.z);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    mapScene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false })));

    // 主星（复用飞行场景贴图）
    mapPlanet = new THREE.Mesh(
      new THREE.SphereGeometry(R * MAP_SCALE, 40, 28),
      new THREE.MeshLambertMaterial({ map: planetTex })
    );
    mapScene.add(mapPlanet);
    mapAtmoShell = new THREE.Mesh(
      new THREE.SphereGeometry((R + ATMO) * MAP_SCALE, 40, 28),
      new THREE.MeshBasicMaterial({ color: 0x5aa0ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    );
    mapScene.add(mapAtmoShell);

    // 月球 + 月球轨道圈
    mapMoon = new THREE.Mesh(
      new THREE.SphereGeometry(MOON.R * MAP_SCALE * 2.2, 24, 18),  // 稍放大便于观察
      new THREE.MeshLambertMaterial({ map: moonTex })
    );
    mapScene.add(mapMoon);
    var moPts = [];
    for (var a = 0; a <= 128; a++) {
      var ang = a / 128 * Math.PI * 2;
      moPts.push(new THREE.Vector3(Math.cos(ang) * MOON.dist * MAP_SCALE, Math.sin(ang) * MOON.dist * MAP_SCALE, 0));
    }
    mapMoonOrbit = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(moPts),
      new THREE.LineBasicMaterial({ color: 0x8878b8, transparent: true, opacity: 0.5 })
    );
    mapScene.add(mapMoonOrbit);

    // 船轨道（动态椭圆）
    var og = new THREE.BufferGeometry();
    og.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((ORBIT_PTS + 1) * 3), 3));
    mapOrbitLine = new THREE.Line(og, new THREE.LineBasicMaterial({ color: 0x4ad0ff }));
    mapOrbitLine.frustumCulled = false;
    mapScene.add(mapOrbitLine);

    // 飞船 / Ap / Pe / KSC 标记
    mapShip = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    mapScene.add(mapShip);
    mapApMarker = new THREE.Mesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0xc8ff4a }));
    mapPeMarker = new THREE.Mesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0x4ad0ff }));
    mapScene.add(mapApMarker);
    mapScene.add(mapPeMarker);
    mapKsc = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), new THREE.MeshBasicMaterial({ color: 0xffd24a }));
    mapKsc.position.set(0, R * MAP_SCALE, 0);
    mapScene.add(mapKsc);

    // HTML 标签
    mapLabels.ship = makeMapLabel("ship", "飞船");
    mapLabels.ap = makeMapLabel("ap", "Ap");
    mapLabels.pe = makeMapLabel("pe", "Pe");
    mapLabels.moon = makeMapLabel("moon", "方块月球");
    mapLabels.ksc = makeMapLabel("ksc", "KSC");
  }

  function placeMapLabel(el, pos3, show) {
    if (!show) { el.style.display = "none"; return; }
    var v = pos3.clone().project(mapCamera);
    if (v.z > 1 || v.z < -1) { el.style.display = "none"; return; }
    el.style.display = "block";
    el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + "px";
    el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + "px";
  }

  function updateMap() {
    if (!mapScene) return;
    // 相机
    if (mapCamera.aspect !== innerWidth / innerHeight) {
      mapCamera.aspect = innerWidth / innerHeight;
      mapCamera.updateProjectionMatrix();
    }
    mapCamera.position.set(
      Math.sin(mapYaw) * Math.cos(mapPitch),
      Math.sin(mapPitch),
      Math.cos(mapYaw) * Math.cos(mapPitch)
    ).multiplyScalar(mapDist);
    mapCamera.lookAt(0, 0, 0);

    // 天体
    var mp = moonPosAt(st.simTime);
    mapMoon.position.set(mp.x * MAP_SCALE, mp.y * MAP_SCALE, 0);
    mapMoon.rotation.y += 0.001;

    // 飞船
    var shipPos = new THREE.Vector3(st.pos.x * MAP_SCALE, st.pos.y * MAP_SCALE, 0);
    mapShip.position.copy(shipPos);
    var ms = Math.max(0.6, mapDist / 130);
    mapShip.scale.set(ms, ms, ms);
    mapShip.rotation.y += 0.02;
    mapApMarker.scale.set(ms, ms, ms);
    mapPeMarker.scale.set(ms, ms, ms);
    var ks = Math.max(0.5, mapDist / 260);
    mapKsc.scale.set(ks, ks, ks);

    // 轨道椭圆
    var info = orbitInfo();
    var spd = st.vel.length();
    var showOrbit = spd > 10 && info.e < 1 && isFinite(info.ap) && !st.landed;
    mapOrbitLine.visible = showOrbit;
    mapApMarker.visible = showOrbit;
    mapPeMarker.visible = showOrbit && info.pe > -R * 0.5;
    var apPos = null, pePos = null;
    if (showOrbit) {
      var aa = info.a, e = info.e, h = info.h;
      var rlen = st.pos.length();
      var ex = (st.vel.y * h) / MU - st.pos.x / rlen;
      var ey = (-st.vel.x * h) / MU - st.pos.y / rlen;
      var peAng = Math.atan2(ey, ex);
      var attr = mapOrbitLine.geometry.getAttribute("position");
      for (var i = 0; i <= ORBIT_PTS; i++) {
        var t = i / ORBIT_PTS * Math.PI * 2;
        var rr = aa * (1 - e * e) / (1 + e * Math.cos(t));
        var px = Math.cos(t + peAng) * rr * MAP_SCALE;
        var py = Math.sin(t + peAng) * rr * MAP_SCALE;
        attr.setXYZ(i, px, py, 0);
      }
      attr.needsUpdate = true;
      var peR = aa * (1 - e), apR = aa * (1 + e);
      pePos = new THREE.Vector3(Math.cos(peAng) * peR * MAP_SCALE, Math.sin(peAng) * peR * MAP_SCALE, 0);
      apPos = new THREE.Vector3(Math.cos(peAng + Math.PI) * apR * MAP_SCALE, Math.sin(peAng + Math.PI) * apR * MAP_SCALE, 0);
      mapPeMarker.position.copy(pePos);
      mapApMarker.position.copy(apPos);
      mapLabels.ap.textContent = "Ap " + fmtAlt(info.ap);
      mapLabels.pe.textContent = "Pe " + fmtAlt(info.pe);
    }

    // 标签
    mapLabels.ship.textContent = st.rocket.name;
    mapLabels.moon.textContent = "方块月球 " + fmtAlt(st.moonDist !== undefined ? st.moonDist : mp.clone().sub(st.pos).length() - MOON.R);
    placeMapLabel(mapLabels.ship, shipPos, true);
    placeMapLabel(mapLabels.moon, mapMoon.position, true);
    placeMapLabel(mapLabels.ksc, mapKsc.position, true);
    placeMapLabel(mapLabels.ap, apPos, showOrbit && !!apPos);
    placeMapLabel(mapLabels.pe, pePos, showOrbit && mapPeMarker.visible && !!pePos);
  }

  function fmtAlt(m) {
    if (!isFinite(m)) return "∞";
    if (Math.abs(m) >= 1000000) return (m / 1000000).toFixed(2) + "Mm";
    if (Math.abs(m) >= 1000) return (m / 1000).toFixed(1) + "km";
    return Math.round(m) + "m";
  }

  /* ---------- UI 刷新 ---------- */
  function refreshStageUI() {
    var el = document.getElementById("stage-stack");
    el.innerHTML = "";
    st.stages.forEach(function (stage, i) {
      var div = document.createElement("div");
      div.className = "sst" + (i <= st.stageIndex ? " spent" : "") + (i === st.stageIndex + 1 ? " next" : "");
      var n = document.createElement("span");
      n.className = "n";
      n.textContent = st.stages.length - i;
      div.appendChild(n);
      stage.items.slice(0, 3).forEach(function (it) {
        var img = document.createElement("img");
        img.src = Parts.renderIcon(it.id);
        div.appendChild(img);
      });
      el.appendChild(div);
    });
  }

  function fmtTime(t) {
    var s = Math.floor(t % 60), m = Math.floor(t / 60) % 60, h = Math.floor(t / 3600);
    function p(v) { return (v < 10 ? "0" : "") + v; }
    return "T+ " + p(h) + ":" + p(m) + ":" + p(s);
  }

  function refreshHUD() {
    var alt = altitude();
    var spd = st.vel.length();
    var info = orbitInfo();
    var altEl = document.getElementById("alt-digits");
    if (alt >= 1000000) altEl.textContent = (alt / 1000000).toFixed(2) + " Mm";
    else altEl.textContent = String(Math.max(0, Math.round(alt))).padStart(6, "0");
    document.getElementById("met-time").textContent = fmtTime(st.met);
    document.getElementById("met-warp").textContent = "▶".repeat(Math.min(6, st.warpIdx + 1)) + " ×" + st.warp;
    document.getElementById("ro-ap").textContent = fmtAlt(info.ap);
    document.getElementById("ro-pe").textContent = fmtAlt(info.pe);
    document.getElementById("ro-vel").textContent = Math.round(spd) + " m/s";
    document.getElementById("ro-q").textContent = (st.q / 1000).toFixed(1) + " kPa";
    var mdNow = st.moonDist !== undefined ? st.moonDist
      : moonPosAt(st.simTime).sub(st.pos).length() - MOON.R;
    document.getElementById("ro-moon").textContent = fmtAlt(mdNow);
    document.getElementById("throttle-fill").style.height = (st.throttle * 100) + "%";
    document.getElementById("gee-fill").style.height = Math.min(100, st.gForce / 8 * 100) + "%";
    document.getElementById("sas-light").classList.toggle("on", st.sas && st.elec > 0.1);

    // 状态
    var status;
    if (st.dead) status = "任务失败";
    else if (st.done) status = "任务结束";
    else if (st.landed && st.met === 0) status = "发射前 · 按空格点火";
    else if (st.landed) status = st.landedMoon ? "月面着陆！" : "已着陆";
    else if (mdNow < MOON.SOI) status = "月球引力圈内！";
    else if (alt > ATMO && info.pe > ATMO) status = "环绕轨道！";
    else if (alt > ATMO) status = "亚轨道空间";
    else status = "大气层内飞行";
    st.status = status;
    document.getElementById("flight-status").textContent = status;

    // 燃料条：当前段
    var segF = 0, segFMax = 0;
    var seg = st.currentSeg;
    // 找当前燃烧段（若无燃烧则显示最底段）
    st.burning.forEach(function (it) {
      var d = Parts.byId[it.id];
      if (d && !d.solid) seg = segmentOf(st.rocket, it.stackIndex);
    });
    segF = st.segFuel[seg] || 0;
    st.segParts[seg] && st.segParts[seg].forEach(function (i) {
      var d = Parts.byId[st.rocket.stack[i]];
      if (d && d.fuel) segFMax += d.fuel;
    });
    document.getElementById("fbar-fuel").style.width = segFMax > 0 ? (segF / segFMax * 100) + "%" : "0%";
    var sTot = 0, sMax = 0;
    for (var k in st.solidUnits) { sTot += st.solidUnits[k]; }
    st.rocket.stack.forEach(function (id, i) {
      (st.rocket.radials[i] || []).forEach(function (rid, ri) {
        var d = Parts.byId[rid];
        if (d && d.solid && segmentOf(st.rocket, i) <= st.currentSeg) sMax += d.solid;
      });
    });
    document.getElementById("fbar-solid").style.width = sMax > 0 ? (sTot / sMax * 100) + "%" : "0%";
    document.getElementById("fbar-elec").style.width = (st.elec / st.elecMax * 100) + "%";
  }

  /* ---------- 结束流程 ---------- */
  function endFlight(success) {
    if (st.done) return;
    st.done = true;
    AudioSys.engineStop();
    AudioSys.windStop();
    Game.flightEnded(st, success);
  }

  /* ---------- 输入 ---------- */
  function bindInput() {
    document.addEventListener("keydown", function (e) {
      if (!active) return;
      keys[e.code] = true;
      if (e.code === "Space") { e.preventDefault(); activateNextStage(); }
      if (e.code === "KeyT") { st.sas = !st.sas; AudioSys.uiClick(); }
      if (e.code === "KeyM") { toggleMap(); }
      if (e.code === "KeyZ") st.throttle = 1;
      if (e.code === "KeyX") st.throttle = 0;
      if (e.code === "Comma") { st.warpIdx = Math.max(0, st.warpIdx - 1); st.warp = WARPS[st.warpIdx]; }
      if (e.code === "Period") {
        var maxIdx;
        if (density() > 0.0001 || st.burningActive) maxIdx = 2;          // 大气内/点火中 ×4
        else if (altitude() < 200000) maxIdx = 5;                        // 近地 ×100
        else maxIdx = WARPS.length - 1;                                  // 深空 ×5000
        st.warpIdx = Math.min(maxIdx, st.warpIdx + 1);
        st.warp = WARPS[st.warpIdx];
      }
    });
    document.addEventListener("keyup", function (e) { if (active) keys[e.code] = false; });

    var cvs = document.getElementById("game");
    cvs.addEventListener("mousedown", function (e) {
      if (!active || e.button !== 0) return;
      dragging = true; lastX = e.clientX; lastY = e.clientY;
    });
    document.addEventListener("mousemove", function (e) {
      if (!active || !dragging) return;
      if (mapOn) {
        mapYaw -= (e.clientX - lastX) * 0.007;
        mapPitch += (e.clientY - lastY) * 0.005;
        mapPitch = Math.max(-1.35, Math.min(1.35, mapPitch));
      } else {
        camYawF -= (e.clientX - lastX) * 0.008;
        camPitchF += (e.clientY - lastY) * 0.005;
        camPitchF = Math.max(-0.5, Math.min(1.3, camPitchF));
      }
      lastX = e.clientX; lastY = e.clientY;
    });
    document.addEventListener("mouseup", function () { dragging = false; });
    document.addEventListener("wheel", function (e) {
      if (!active) return;
      if (mapOn) {
        mapDist = Math.max(90, Math.min(30000, mapDist * (1 + e.deltaY * 0.001)));
      } else {
        camDistF = Math.max(8, Math.min(220, camDistF + e.deltaY * 0.02));
      }
    });

    document.getElementById("stage-btn").addEventListener("click", activateNextStage);
    document.getElementById("fl-map").addEventListener("click", toggleMap);
    document.getElementById("fl-sci").addEventListener("click", runScience);
    document.getElementById("fl-abort").addEventListener("click", function () {
      AudioSys.uiClick();
      if (st.done || st.dead) return;
      if (st.landed) endFlight(true);
      else crash();
    });
  }

  function toggleMap() {
    mapOn = !mapOn;
    if (mapOn && !mapScene) initMapScene();
    document.getElementById("map-labels").classList.toggle("hidden", !mapOn);
    document.getElementById("map-hint").classList.toggle("hidden", !mapOn);
    if (mapOn) updateMap();
    AudioSys.uiOpen();
  }

  /* ---------- 生命周期 ---------- */
  var inited = false;
  function enter(rocket) {
    if (!inited) { initScene(); bindInput(); inited = true; }
    // 体素世界搬进飞行场景
    scene.add(World.group);
    World.group.visible = true;
    worldAttached = true;
    PAD.x = World.PAD_CENTER.x + 0.5;
    PAD.y = World.GROUND + 2;
    PAD.z = World.PAD_CENTER.z + 0.5;

    setupRocket(rocket);
    rocketGroup.position.set(PAD.x, PAD.y, PAD.z);
    rocketGroup.visible = true;
    camYawF = 0.7; camPitchF = 0.15;
    camDistF = Math.max(16, builtModel.height * 2.4);
    mapOn = false;
    mapYaw = 1.1; mapPitch = 0.55; mapDist = 340;
    document.getElementById("map-labels").classList.add("hidden");
    document.getElementById("map-hint").classList.add("hidden");
    keys = {};
    refreshStageUI();
    refreshHUD();
    drawNavball();
    AudioSys.musicMood(false);
    active = true;
  }

  function exit() {
    active = false;
    AudioSys.engineStop();
    AudioSys.windStop();
    if (worldAttached) { worldAttached = false; }
    debris.forEach(function (d) { scene.remove(d.mesh); });
    debris = [];
    if (builtModel) { scene.remove(builtModel.group); builtModel = null; }
    explosionParticles.forEach(function (ex) { scene.remove(ex.group); });
    explosionParticles = [];
    chuteMesh.visible = false;
    flameGroup.visible = false;
    mapOn = false;
    document.getElementById("map-labels").classList.add("hidden");
    document.getElementById("map-hint").classList.add("hidden");
  }

  var hudTimer = 0;
  function update(dt) {
    if (!active || !st) return;
    // 油门
    if (keys["ShiftLeft"] || keys["ShiftRight"]) st.throttle = Math.min(1, st.throttle + dt * 0.7);
    if (keys["ControlLeft"] || keys["ControlRight"]) st.throttle = Math.max(0, st.throttle - dt * 0.7);

    if (!st.dead && !st.done) {
      // 点火时强制限制加速档
      if (st.burningActive && st.warpIdx > 2) { st.warpIdx = 2; st.warp = WARPS[2]; }
      // 高倍加速：限制子步数、拉长步长（辛欧拉积分对大步长稳定）
      var steps = Math.min(60, Math.max(1, Math.round(st.warp)));
      var sdt = Math.min(4, dt * st.warp / steps);
      for (var i = 0; i < steps; i++) physStep(st.warp === 1 ? Math.min(dt, 0.033) : sdt);
    }
    updateRender(dt);
    if (mapOn) updateMap();
    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.08;
      refreshHUD();
      drawNavball();
    }
  }

  function getScene() { return mapOn && mapScene ? mapScene : scene; }
  function getCamera() { return mapOn && mapCamera ? mapCamera : camera; }
  function getState() { return st; }

  return {
    enter: enter, exit: exit, update: update,
    getScene: getScene, getCamera: getCamera, getState: getState,
    R: R, ATMO: ATMO
  };
})();

