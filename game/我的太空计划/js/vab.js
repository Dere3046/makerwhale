/* ============================================================
 * vab.js —— 装配大楼：火箭编辑器（3D 装配 + 分级 + 工程报告）
 * ============================================================ */
"use strict";

/* ---------- 共享：把 rocket 数据组装成 3D 模型 ---------- */
var RocketModel = (function () {
  function build(rocket) {
    var group = new THREE.Group();
    var partNodes = [];
    var y = 0;
    // 从底部往上（stack 末尾是底部）
    var levels = [];
    for (var i = rocket.stack.length - 1; i >= 0; i--) {
      var id = rocket.stack[i];
      var def = Parts.byId[id];
      if (!def) continue;
      levels.push({ id: id, def: def, stackIndex: i, y0: y });
      y += def.height;
    }
    levels.forEach(function (lv) {
      var model = lv.def.model();
      model.position.y = lv.y0;
      group.add(model);
      partNodes.push({ id: lv.id, def: lv.def, mesh: model, stackIndex: lv.stackIndex, radial: false, y0: lv.y0 });
      var radials = rocket.radials[lv.stackIndex] || [];
      // 同种径向零件均匀分布
      var groups = {};
      radials.forEach(function (rid, ri) {
        (groups[rid] = groups[rid] || []).push(ri);
      });
      for (var rid in groups) {
        var arr = groups[rid];
        var rdef = Parts.byId[rid];
        if (!rdef) continue;
        arr.forEach(function (ri, k) {
          var rmodel = rdef.model();
          if (rdef.model && rmodel.userData.wrap) {
            rmodel.position.y = lv.y0;
          } else {
            var ang = (k / arr.length) * Math.PI * 2 + Math.PI / 4;
            var dist = Parts.D / 2 + 0.75;
            rmodel.position.set(Math.cos(ang) * dist, lv.y0, Math.sin(ang) * dist);
          }
          group.add(rmodel);
          partNodes.push({ id: rid, def: rdef, mesh: rmodel, stackIndex: lv.stackIndex, radial: true, rIndex: ri, y0: lv.y0 });
        });
      }
    });
    return { group: group, partNodes: partNodes, height: y };
  }
  return { build: build };
})();

/* ---------- VAB 场景与 UI ---------- */
var VAB = (function () {
  var scene = null, camera = null;
  var rocket = null;
  var built = null;
  var active = false;
  var camYaw = 0.6, camPitch = 0.25, camDist = 14, camTargetY = 4;
  var dragging = false, lastX = 0, lastY = 0, dragMoved = 0;
  var selected = null;   // partNode
  var selBox = null;
  var currentCat = "指令";
  var raycaster = new THREE.Raycaster();

  function initScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x232a31);
    scene.fog = new THREE.Fog(0x232a31, 40, 90);
    camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);

    scene.add(new THREE.AmbientLight(0xbfc8d4, 0.75));
    var key = new THREE.DirectionalLight(0xfff2dc, 0.8);
    key.position.set(10, 20, 8);
    scene.add(key);
    var rim = new THREE.DirectionalLight(0x8ab0ff, 0.35);
    rim.position.set(-12, 8, -10);
    scene.add(rim);

    // 地板
    var floorTex = TEX.tileTexture("concrete", 24, 24);
    var floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshLambertMaterial({ map: floorTex })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    // 中央发射垫圈
    var padTex = TEX.tileTexture("pad", 8, 8);
    var pad = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshLambertMaterial({ map: padTex })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.01;
    scene.add(pad);

    // 墙面
    var wallTex = TEX.tileTexture("vab_wall", 20, 10);
    var wallMat = new THREE.MeshLambertMaterial({ map: wallTex });
    [[0, -30, 0], [0, 30, Math.PI], [-30, 0, Math.PI / 2], [30, 0, -Math.PI / 2]].forEach(function (w) {
      var wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), wallMat);
      wall.position.set(w[0], 15, w[1]);
      wall.rotation.y = w[2];
      scene.add(wall);
    });
    // 顶部桁架装饰
    var girderTex = TEX.tileTexture("girder", 20, 1);
    for (var i = -20; i <= 20; i += 10) {
      var beam = new THREE.Mesh(
        new THREE.BoxGeometry(60, 1, 1),
        new THREE.MeshLambertMaterial({ map: girderTex, transparent: true, alphaTest: 0.1 })
      );
      beam.position.set(0, 26, i);
      scene.add(beam);
    }
    // 吊灯光点
    for (var lx = -15; lx <= 15; lx += 15) {
      var bulb = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.3, 2.5),
        new THREE.MeshBasicMaterial({ color: 0xfff6d8 })
      );
      bulb.position.set(lx, 25.5, 0);
      scene.add(bulb);
    }

    selBox = new THREE.BoxHelper(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), 0xffd24a);
    selBox.visible = false;
    scene.add(selBox);
  }

  function rebuildModel() {
    if (built) scene.remove(built.group);
    built = RocketModel.build(rocket);
    scene.add(built.group);
    camTargetY = Math.max(3, built.height / 2);
    selected = null;
    selBox.visible = false;
    document.getElementById("vab-selected-tip").classList.add("hidden");
    refreshStages();
    refreshStats();
    refreshCost();
    Game.saveRocket(rocket);
  }

  /* ---------- 零件列表 UI ---------- */
  function buildTabs() {
    var tabs = document.getElementById("part-tabs");
    tabs.innerHTML = "";
    Parts.CATS.forEach(function (cat) {
      var t = document.createElement("div");
      t.className = "ptab" + (cat === currentCat ? " active" : "");
      t.textContent = cat;
      t.addEventListener("click", function () {
        currentCat = cat;
        AudioSys.uiClick();
        buildTabs();
        buildPartList();
      });
      tabs.appendChild(t);
    });
  }

  function costText(cost) {
    var names = { iron: "铁", coal: "煤", redstone: "红石", stone: "石" };
    var out = [];
    for (var k in cost) out.push(names[k] + "×" + cost[k]);
    return out.join(" ");
  }

  function buildPartList() {
    var list = document.getElementById("part-list");
    list.innerHTML = "";
    Parts.defs.filter(function (d) { return d.cat === currentCat; }).forEach(function (d) {
      var card = document.createElement("div");
      card.className = "part-card";
      var img = document.createElement("img");
      img.src = Parts.renderIcon(d.id);
      card.appendChild(img);
      var nm = document.createElement("div");
      nm.className = "pnm";
      nm.textContent = d.name;
      card.appendChild(nm);
      var pc = document.createElement("div");
      pc.className = "pcost";
      pc.textContent = costText(d.cost || {});
      card.appendChild(pc);
      card.addEventListener("mouseenter", function () {
        AudioSys.uiHover();
        var info = document.getElementById("part-info");
        info.classList.remove("hidden");
        info.innerHTML = "<b>" + d.name + "</b><br>" + d.desc +
          "<br>质量 " + (d.mass + (d.fuel || 0) + (d.solid || 0)).toFixed(2) + "t" +
          (d.thrust ? " · 推力 " + d.thrust + "kN · 比冲 " + d.isp + "s" : "") +
          (d.fuel ? " · 燃料 " + d.fuel + "t" : "") +
          (d.elec ? " · 电力 " + d.elec : "");
      });
      card.addEventListener("click", function () { addPart(d); });
      list.appendChild(card);
    });
  }

  function addPart(d) {
    AudioSys.blockPlace("metal");
    if (d.radial) {
      // 径向：挂到选中零件；否则挂到最底非引擎堆叠件
      var target = null;
      if (selected && !selected.radial) target = selected.stackIndex;
      else {
        for (var i = rocket.stack.length - 1; i >= 0; i--) {
          var sd = Parts.byId[rocket.stack[i]];
          if (sd && (sd.fuel || sd.solid || sd.decoupler)) { target = i; break; }
        }
        if (target === null && rocket.stack.length) target = rocket.stack.length - 1;
      }
      if (target === null) { AudioSys.uiError(); return; }
      (rocket.radials[target] = rocket.radials[target] || []).push(d.id);
    } else {
      // 堆叠：指令舱/降落伞/鼻锥放顶部，引擎放底部，其他插在引擎上方
      if (d.pod || d.chute || d.noseDrag) {
        if (d.chute) rocket.stack.unshift(d.id);
        else if (d.pod) {
          var insertAt = 0;
          while (insertAt < rocket.stack.length &&
                 Parts.byId[rocket.stack[insertAt]] &&
                 Parts.byId[rocket.stack[insertAt]].chute) insertAt++;
          rocket.stack.splice(insertAt, 0, d.id);
          remapRadials(insertAt, 1);
        } else rocket.stack.unshift(d.id);
        if (d.chute || d.noseDrag) remapRadials(0, 1);
      } else if (d.thrust) {
        rocket.stack.push(d.id);
      } else if (selected && !selected.radial) {
        rocket.stack.splice(selected.stackIndex + 1, 0, d.id);
        remapRadials(selected.stackIndex + 1, 1);
      } else {
        // 底部引擎之上
        var at = rocket.stack.length;
        while (at > 0) {
          var bd = Parts.byId[rocket.stack[at - 1]];
          if (bd && bd.thrust && !bd.radial) at--;
          else break;
        }
        rocket.stack.splice(at, 0, d.id);
        remapRadials(at, 1);
      }
    }
    rebuildModel();
  }

  // 在 index 处插入/删除后，radials 键需要平移
  function remapRadials(fromIndex, delta) {
    var nr = {};
    for (var k in rocket.radials) {
      var ki = parseInt(k, 10);
      var nk = ki >= fromIndex ? ki + delta : ki;
      if (rocket.radials[k].length) nr[nk] = rocket.radials[k];
    }
    rocket.radials = nr;
  }

  function deleteSelected() {
    if (!selected) return;
    AudioSys.blockBreak("metal");
    if (selected.radial) {
      var arr = rocket.radials[selected.stackIndex];
      if (arr) {
        arr.splice(selected.rIndex, 1);
        if (!arr.length) delete rocket.radials[selected.stackIndex];
      }
    } else {
      delete rocket.radials[selected.stackIndex];
      rocket.stack.splice(selected.stackIndex, 1);
      remapRadials(selected.stackIndex + 1, -1);
    }
    rebuildModel();
  }

  function moveSelected(dir) {
    if (!selected || selected.radial) return;
    var i = selected.stackIndex, j = i + dir;
    if (j < 0 || j >= rocket.stack.length) return;
    var tmp = rocket.stack[i];
    rocket.stack[i] = rocket.stack[j];
    rocket.stack[j] = tmp;
    var ri = rocket.radials[i], rj = rocket.radials[j];
    delete rocket.radials[i]; delete rocket.radials[j];
    if (ri) rocket.radials[j] = ri;
    if (rj) rocket.radials[i] = rj;
    AudioSys.uiClick();
    var keepId = tmp, keepIdx = j;
    rebuildModel();
    // 重新选中
    var node = built.partNodes.find(function (p) { return !p.radial && p.stackIndex === keepIdx && p.id === keepId; });
    if (node) selectNode(node);
  }

  /* ---------- 分级 / 报告 / 成本 ---------- */
  function refreshStages() {
    var stages = Parts.computeStages(rocket);
    var el = document.getElementById("stage-list");
    el.innerHTML = "";
    stages.forEach(function (st, i) {
      var block = document.createElement("div");
      block.className = "stage-block";
      var num = document.createElement("div");
      num.className = "snum";
      num.textContent = "第 " + (i + 1) + " 级";
      block.appendChild(num);
      st.items.forEach(function (it) {
        var row = document.createElement("div");
        row.className = "stage-item";
        var img = document.createElement("img");
        img.src = Parts.renderIcon(it.id);
        row.appendChild(img);
        var s = document.createElement("span");
        s.textContent = Parts.byId[it.id].name.split(" ")[0];
        row.appendChild(s);
        block.appendChild(row);
      });
      el.appendChild(block);
    });
  }

  function estimateDV(rocket) {
    // 粗略估算：按段用火箭方程
    var stages = Parts.computeStages(rocket);
    var stats = Parts.calcStats(rocket);
    var totalDV = 0;
    var mass = stats.mass;
    stages.forEach(function (st) {
      if (st.type !== "ignite") {
        if (st.type === "decouple") {
          // 丢掉分离器之下的质量
          var di = st.items[0].stackIndex;
          var dropped = 0;
          for (var i = di; i < rocket.stack.length; i++) {
            var d = Parts.byId[rocket.stack[i]];
            if (d) dropped += d.mass + (d.fuel || 0) + (d.solid || 0);
            (rocket.radials[i] || []).forEach(function (rid) {
              var rd = Parts.byId[rid];
              if (rd) dropped += rd.mass + (rd.fuel || 0) + (rd.solid || 0);
            });
          }
          // 已烧掉的燃料不重复扣（近似忽略）
          mass = Math.max(0.1, mass - dropped * 0.35);
        }
        return;
      }
      var burn = 0, ispSum = 0, n = 0;
      st.items.forEach(function (it) {
        var d = Parts.byId[it.id];
        burn += d.solid || 0;
        ispSum += d.isp || 300; n++;
      });
      // 该级可用液体燃料：段内液罐
      st.items.forEach(function (it) {
        var si = it.stackIndex;
        for (var i = si; i >= 0; i--) {
          var d = Parts.byId[rocket.stack[i]];
          if (!d) continue;
          if (d.decoupler) break;
          if (d.fuel && !it.radial) { burn += d.fuel; }
        }
      });
      burn = Math.min(burn, mass * 0.8);
      if (burn <= 0 || n === 0) return;
      var isp = ispSum / n;
      var dv = isp * 9.81 * Math.log(mass / Math.max(0.1, mass - burn));
      totalDV += dv;
      mass = Math.max(0.1, mass - burn);
    });
    return totalDV;
  }

  function refreshStats() {
    var s = Parts.calcStats(rocket);
    var dv = estimateDV(rocket);
    var el = document.getElementById("vab-stats");
    var rows = [];
    rows.push("零件 <b>" + s.parts + "</b> · 高度 <b>" + s.height.toFixed(1) + "m</b>");
    rows.push("总质量 <b>" + s.mass.toFixed(2) + " t</b>");
    rows.push("液体燃料 <b>" + s.fuel.toFixed(1) + "t</b> · 固体 <b>" + s.solid.toFixed(1) + "t</b>");
    rows.push("起飞推重比 TWR <span class='" + (s.twr >= 1.2 ? "good" : "warn") + "'>" + s.twr.toFixed(2) + "</span>");
    rows.push("预估 Δv ≈ <span class='" + (dv > 3200 ? "good" : "") + "'>" + Math.round(dv) + " m/s</span> <span style='opacity:.6'>(入轨需约3400)</span>");
    if (!s.hasPod) rows.push("<span class='warn'>⚠ 没有指令舱，无法控制！</span>");
    if (s.twr < 1.02 && s.engines > 0) rows.push("<span class='warn'>⚠ 推重比不足，飞不起来！</span>");
    if (!s.engines) rows.push("<span class='warn'>⚠ 没有引擎……这是雕塑吗？</span>");
    if (!s.hasChute) rows.push("<span class='warn'>⚠ 没有降落伞，回收堪忧。</span>");
    if (!s.hasFin) rows.push("<span class='warn'>△ 建议加装尾翼提高稳定性。</span>");
    el.innerHTML = rows.map(function (r) { return "<div>" + r + "</div>"; }).join("");
  }

  function refreshCost() {
    var s = Parts.calcStats(rocket);
    var el = document.getElementById("vab-cost");
    var names = { iron: "铁", coal: "煤", redstone: "红石", stone: "石头" };
    var lack = false;
    if (Game.isCreative()) {
      el.innerHTML = "<span style='color:#9ee86f'>创造模式：材料免费，随便造！</span>";
    } else {
      var html = "建造成本：";
      ["iron", "coal", "redstone", "stone"].forEach(function (k) {
        var need = s.cost[k] || 0;
        if (!need) return;
        var have = Game.resources[k] || 0;
        var bad = have < need;
        if (bad) lack = true;
        html += "<span class='" + (bad ? "lack" : "") + "'>" + names[k] + " " + need + "/" + have + "</span>";
      });
      el.innerHTML = html;
    }
    var btn = document.getElementById("vab-launch");
    var ok = s.hasPod && s.engines > 0 && !lack && rocket.stack.length > 0;
    btn.disabled = !ok;
    return { lack: lack, stats: s };
  }

  /* ---------- 选择 ---------- */
  function selectNode(node) {
    selected = node;
    if (node) {
      selBox.setFromObject(node.mesh);
      selBox.visible = true;
      var tip = document.getElementById("vab-selected-tip");
      tip.classList.remove("hidden");
      AudioSys.uiClick();
    } else {
      selBox.visible = false;
      document.getElementById("vab-selected-tip").classList.add("hidden");
    }
  }

  function pickPart(mx, my) {
    if (!built) return null;
    var ndc = new THREE.Vector2((mx / innerWidth) * 2 - 1, -(my / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects(built.group.children, true);
    if (!hits.length) return null;
    var obj = hits[0].object;
    for (var i = 0; i < built.partNodes.length; i++) {
      var pn = built.partNodes[i];
      var found = false;
      pn.mesh.traverse(function (o) { if (o === obj) found = true; });
      if (found) return pn;
    }
    return null;
  }

  /* ---------- 输入 ---------- */
  function bindInput() {
    var cvs = document.getElementById("game");
    cvs.addEventListener("mousedown", function (e) {
      if (!active || e.button !== 0) return;
      dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY;
    });
    document.addEventListener("mousemove", function (e) {
      if (!active || !dragging) return;
      dragMoved += Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY);
      camYaw -= (e.clientX - lastX) * 0.008;
      camPitch += (e.clientY - lastY) * 0.005;
      camPitch = Math.max(-0.4, Math.min(1.2, camPitch));
      lastX = e.clientX; lastY = e.clientY;
    });
    document.addEventListener("mouseup", function (e) {
      if (!active) return;
      if (e.button === 0 && dragging) {
        dragging = false;
        if (dragMoved < 5 && e.target === cvs) {
          selectNode(pickPart(e.clientX, e.clientY));
        }
      }
    });
    document.addEventListener("wheel", function (e) {
      if (!active) return;
      camDist = Math.max(5, Math.min(40, camDist + e.deltaY * 0.01));
    });
    document.addEventListener("keydown", function (e) {
      if (!active) return;
      if (e.code === "Delete" || e.code === "Backspace") deleteSelected();
    });

    document.getElementById("sel-del").addEventListener("click", deleteSelected);
    document.getElementById("sel-up").addEventListener("click", function () { moveSelected(-1); });
    document.getElementById("sel-down").addEventListener("click", function () { moveSelected(1); });
    document.getElementById("vab-new").addEventListener("click", function () {
      AudioSys.uiClick();
      rocket = Parts.newRocket();
      rocket.name = document.getElementById("rocket-name").value || "新火箭";
      rebuildModel();
    });
    document.getElementById("vab-exit").addEventListener("click", function () {
      AudioSys.uiClick();
      Game.exitToKSC();
    });
    document.getElementById("vab-launch").addEventListener("click", function () {
      var chk = refreshCost();
      if (chk.lack) { AudioSys.uiError(); return; }
      AudioSys.uiSuccess();
      rocket.name = document.getElementById("rocket-name").value || rocket.name;
      Game.launchRocket(rocket, chk.stats.cost);
    });
    document.getElementById("rocket-name").addEventListener("change", function () {
      rocket.name = this.value;
      Game.saveRocket(rocket);
    });
  }

  /* ---------- 生命周期 ---------- */
  var inited = false;
  function enter(rocketData) {
    if (!inited) { initScene(); bindInput(); buildTabs(); buildPartList(); inited = true; }
    rocket = rocketData || Parts.defaultRocket();
    document.getElementById("rocket-name").value = rocket.name;
    active = true;
    rebuildModel();
    AudioSys.uiOpen();
  }
  function exit() { active = false; }

  function update(dt) {
    if (!active) return;
    if (selected) selBox.setFromObject(selected.mesh);
    var tx = 0, ty = camTargetY;
    camera.position.set(
      tx + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
      ty + Math.sin(camPitch) * camDist,
      Math.cos(camYaw) * Math.cos(camPitch) * camDist
    );
    camera.lookAt(tx, ty, 0);
  }

  function getScene() { return scene; }
  function getCamera() { return camera; }
  function refreshExternal() { if (active) refreshCost(); }

  return { enter: enter, exit: exit, update: update, getScene: getScene, getCamera: getCamera, refreshExternal: refreshExternal };
})();
