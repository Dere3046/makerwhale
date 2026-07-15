/* ============================================================
 * parts.js —— 火箭零件目录：数值、体素建模、图标渲染
 * 质量单位：吨(t)  推力：kN  比冲：s
 * ============================================================ */
"use strict";

var Parts = (function () {

  function boxMesh(w, h, d, tiles) {
    // tiles: {top,bottom,side} 或 单一字符串
    var top = typeof tiles === "string" ? tiles : (tiles.top || tiles.side);
    var bottom = typeof tiles === "string" ? tiles : (tiles.bottom || tiles.side);
    var side = typeof tiles === "string" ? tiles : tiles.side;
    function m(tile, rx, ry) {
      return new THREE.MeshLambertMaterial({ map: TEX.tileTexture(tile, rx, ry) });
    }
    var mats = [
      m(side, d, h), m(side, d, h),
      m(top, w, d), m(bottom, w, d),
      m(side, w, h), m(side, w, h)
    ];
    var geo = new THREE.BoxGeometry(w, h, d);
    return new THREE.Mesh(geo, mats);
  }

  // 阶梯圆锥（方块风格锥体）
  function steppedCone(baseW, height, steps, tile, flip) {
    var g = new THREE.Group();
    for (var i = 0; i < steps; i++) {
      var f = flip ? (i + 1) / steps : 1 - i / steps;
      var w = Math.max(0.4, baseW * f);
      var hh = height / steps;
      var mesh = boxMesh(w, hh, w, tile);
      mesh.position.y = hh * (i + 0.5);
      g.add(mesh);
    }
    return g;
  }

  var D = 2.0; // 核心级直径（方块单位）

  /* ============ 零件定义 ============ */
  var defs = [
    {
      id: "pod1", cat: "指令", name: "MK1 方块指令舱",
      mass: 0.84, height: 2, elec: 50, pod: true, torque: 4,
      cost: { iron: 6, redstone: 4, stone: 4 },
      desc: "一位勇敢的方块航天员的座驾。舷窗视野极佳，隔音较差。<b>提供控制能力</b>与 50 单位电力。",
      model: function () {
        var g = new THREE.Group();
        var body = steppedCone(D, 1.6, 3, "pod_side");
        g.add(body);
        var base = boxMesh(D, 0.4, D, { side: "heatshield", top: "pod_top", bottom: "heatshield" });
        base.position.y = -0.2;
        g.add(base);
        var hatch = boxMesh(0.6, 0.35, 0.6, "pod_top");
        hatch.position.y = 1.72;
        g.add(hatch);
        g.userData.h = 2.0; g.userData.yOff = 0.4;
        return g;
      }
    },
    {
      id: "chute", cat: "应急", name: "MK-2 方块降落伞",
      mass: 0.12, height: 0.6, chute: true,
      cost: { stone: 2, iron: 2 },
      desc: "折叠得整整齐齐的救命棉被。<b>最后一级自动待命</b>，低空自动完全展开。回收火箭必备！",
      model: function () {
        var g = new THREE.Group();
        var m = boxMesh(1.1, 0.55, 1.1, "chute_pack");
        m.position.y = 0.28;
        g.add(m);
        g.userData.h = 0.6;
        return g;
      }
    },
    {
      id: "tankS", cat: "燃料", name: "FL-100 小燃料罐",
      mass: 0.07, fuel: 0.5, height: 1.4,
      cost: { iron: 4, stone: 2 },
      desc: "入门级燃料罐，装着 0.5 吨液体燃料。罐壁上有可爱的方块涂装。",
      model: function () {
        var g = new THREE.Group();
        var m = boxMesh(D, 1.4, D, { side: "tank_white", top: "metal", bottom: "metal" });
        m.position.y = 0.7;
        g.add(m);
        g.userData.h = 1.4;
        return g;
      }
    },
    {
      id: "tankM", cat: "燃料", name: "FL-200 燃料罐",
      mass: 0.13, fuel: 1.2, height: 2.4,
      cost: { iron: 7, stone: 3 },
      desc: "标准燃料罐。橙色条纹不是装饰——好吧其实就是装饰。1 吨液体燃料。",
      model: function () {
        var g = new THREE.Group();
        var m = boxMesh(D, 2.4, D, { side: "tank_stripe", top: "metal", bottom: "metal" });
        m.position.y = 1.2;
        g.add(m);
        g.userData.h = 2.4;
        return g;
      }
    },
    {
      id: "tankL", cat: "燃料", name: "FL-400 大型燃料罐",
      mass: 0.26, fuel: 2.4, height: 4.2,
      cost: { iron: 13, stone: 6, coal: 2 },
      desc: "巨大的橙色燃料罐，2 吨液体燃料。工程师看它的眼神充满爱意。",
      model: function () {
        var g = new THREE.Group();
        var a = boxMesh(D, 1.4, D, { side: "tank_stripe", top: "metal", bottom: "metal" });
        a.position.y = 0.7;
        var b = boxMesh(D, 1.4, D, { side: "tank_white", top: "metal", bottom: "metal" });
        b.position.y = 2.1;
        var c = boxMesh(D, 1.4, D, { side: "tank_stripe", top: "metal", bottom: "metal" });
        c.position.y = 3.5;
        g.add(a); g.add(b); g.add(c);
        g.userData.h = 4.2;
        return g;
      }
    },
    {
      id: "engS", cat: "引擎", name: "LV-05「雨燕」液体引擎",
      mass: 0.5, height: 1.2, thrust: 80, isp: 360, gimbal: 2,
      cost: { iron: 8, coal: 4, redstone: 2 },
      desc: "高效的真空型小引擎，推力 80kN，比冲 360s。适合上面级，安静得像只雨燕（并不）。",
      model: function () {
        var g = new THREE.Group();
        var top = boxMesh(1.4, 0.5, 1.4, "engine_side");
        top.position.y = 0.95;
        g.add(top);
        var noz = steppedCone(1.2, 0.7, 2, "nozzle", true);
        noz.position.y = 0.0;
        g.add(noz);
        g.userData.h = 1.2;
        g.userData.flameY = 0.1;
        return g;
      }
    },
    {
      id: "engM", cat: "引擎", name: "LV-30「擎天」主引擎",
      mass: 1.5, height: 1.6, thrust: 215, isp: 300, gimbal: 3,
      cost: { iron: 16, coal: 8, redstone: 4 },
      desc: "可靠的起飞主力，推力 215kN，海平面表现优秀。点火时请远离喷口 100 个方块。",
      model: function () {
        var g = new THREE.Group();
        var top = boxMesh(1.8, 0.6, 1.8, "engine_side");
        top.position.y = 1.3;
        g.add(top);
        var noz = steppedCone(1.7, 1.0, 3, "nozzle", true);
        g.add(noz);
        g.userData.h = 1.6;
        g.userData.flameY = 0.1;
        return g;
      }
    },
    {
      id: "srb", cat: "引擎", name: "RT-8「轰隆」固体助推器",
      mass: 0.45, solid: 1.4, height: 4.0, thrust: 155, isp: 175, radial: true,
      cost: { iron: 6, coal: 10, stone: 4 },
      desc: "点了就停不下来的大炮仗！侧挂式固体助推器，推力 155kN。<b>点火后全程满推力</b>。",
      model: function () {
        var g = new THREE.Group();
        var body = boxMesh(1.2, 3.2, 1.2, { side: "srb", top: "metal", bottom: "metal" });
        body.position.y = 2.0;
        g.add(body);
        var nose = steppedCone(1.2, 0.7, 2, "nosecone");
        nose.position.y = 3.6;
        g.add(nose);
        var noz = steppedCone(1.0, 0.5, 2, "nozzle", true);
        noz.position.y = -0.1;
        g.add(noz);
        g.userData.h = 4.0;
        g.userData.flameY = 0.0;
        return g;
      }
    },
    {
      id: "decoupler", cat: "结构", name: "TD-1 分离环",
      mass: 0.12, height: 0.5, decoupler: true,
      cost: { iron: 3, redstone: 2 },
      desc: "内藏微型爆炸螺栓。<b>激活时抛弃其下方的所有零件</b>。分级的灵魂，砰！",
      model: function () {
        var g = new THREE.Group();
        var m = boxMesh(D, 0.5, D, { side: "decoupler", top: "metal", bottom: "metal" });
        m.position.y = 0.25;
        g.add(m);
        g.userData.h = 0.5;
        return g;
      }
    },
    {
      id: "nosecone", cat: "结构", name: "AC-1 方块整流锥",
      mass: 0.08, height: 1.2, noseDrag: 0.5,
      cost: { stone: 3 },
      desc: "尖尖的帽子让空气也讲礼貌。<b>降低整体阻力</b>，放在顶端效果最佳。",
      model: function () {
        var g = new THREE.Group();
        var m = steppedCone(D, 1.2, 3, "nosecone");
        g.add(m);
        g.userData.h = 1.2;
        return g;
      }
    },
    {
      id: "fin", cat: "气动", name: "AV-4 方块尾翼",
      mass: 0.08, height: 1.2, fin: true, torque: 3, radial: true, finStab: 1,
      cost: { iron: 2, stone: 1 },
      desc: "四片式格栅尾翼，提供<b>大气层内的稳定与转向力</b>。没有它，火箭会跳起广场舞。",
      model: function () {
        var g = new THREE.Group();
        for (var i = 0; i < 4; i++) {
          var f = boxMesh(0.18, 1.1, 0.9, "fin");
          var ang = i * Math.PI / 2;
          f.position.set(Math.cos(ang) * (D / 2 + 0.45), 0.55, Math.sin(ang) * (D / 2 + 0.45));
          f.rotation.y = -ang;
          g.add(f);
        }
        g.userData.h = 0.0; // 环绕安装不占堆叠高度
        g.userData.wrap = true;
        return g;
      }
    },
    {
      id: "battery", cat: "电力", name: "Z-200 电池组",
      mass: 0.05, height: 0.4, elec: 200,
      cost: { redstone: 6, iron: 2 },
      desc: "红石驱动的能量方块，储存 200 单位电力。SAS 和科学实验都是用电大户。",
      model: function () {
        var g = new THREE.Group();
        var m = boxMesh(D * 0.9, 0.4, D * 0.9, { side: "battery", top: "metal", bottom: "metal" });
        m.position.y = 0.2;
        g.add(m);
        g.userData.h = 0.4;
        return g;
      }
    },
    {
      id: "solar", cat: "电力", name: "OX-1 太阳能板",
      mass: 0.04, height: 0.4, elecGen: 1.2, radial: true,
      cost: { redstone: 5, iron: 3 },
      desc: "在阳光下缓慢回复电力。方块工程师说：白嫖的能量最香。",
      model: function () {
        var g = new THREE.Group();
        var l = boxMesh(1.6, 0.12, 0.7, "solar");
        l.position.set(-(D / 2 + 0.85), 0.2, 0);
        var r = boxMesh(1.6, 0.12, 0.7, "solar");
        r.position.set(D / 2 + 0.85, 0.2, 0);
        g.add(l); g.add(r);
        g.userData.h = 0.4;
        g.userData.wrap = true;
        return g;
      }
    },
    {
      id: "science", cat: "科学", name: "GO-B 神秘方块观察舱",
      mass: 0.25, height: 1.0, science: true,
      cost: { iron: 4, redstone: 4, stone: 2 },
      desc: "舱内装着一坨会发光的神秘凝胶。<b>在不同高度层运行实验</b>可获得科学点数！",
      model: function () {
        var g = new THREE.Group();
        var m = boxMesh(1.6, 0.9, 1.6, { side: "science", top: "metal", bottom: "metal" });
        m.position.y = 0.5;
        g.add(m);
        g.userData.h = 1.0;
        return g;
      }
    }
  ];

  var byId = {};
  defs.forEach(function (d) { byId[d.id] = d; });

  var CATS = ["指令", "燃料", "引擎", "结构", "气动", "电力", "科学", "应急"];

  /* ============ 图标渲染（离屏） ============ */
  var iconCache = {};
  var iconRenderer = null;

  function renderIcon(id) {
    if (iconCache[id]) return iconCache[id];
    if (!iconRenderer) {
      iconRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
      iconRenderer.setSize(96, 96);
    }
    var scene = new THREE.Scene();
    var amb = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(amb);
    var sun = new THREE.DirectionalLight(0xffffff, 0.7);
    sun.position.set(2, 3, 4);
    scene.add(sun);
    var model = byId[id].model();
    var box = new THREE.Box3().setFromObject(model);
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    scene.add(model);
    var maxDim = Math.max(size.x, size.y, size.z);
    var cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    var dist = maxDim * 1.9;
    cam.position.set(dist * 0.8, dist * 0.55, dist * 0.9);
    cam.lookAt(0, 0, 0);
    iconRenderer.render(scene, cam);
    var url = iconRenderer.domElement.toDataURL();
    iconCache[id] = url;
    return url;
  }

  /* ============ 火箭组装数据 ============ */
  // rocket = { name, stack: [partId,...] (顶->底), radials: {stackIndex: [partId,...]} }
  function newRocket() {
    return { name: "无畏方块一号", stack: [], radials: {} };
  }

  function defaultRocket() {
    return {
      name: "无畏方块一号",
      stack: ["chute", "pod1", "tankM", "engS", "decoupler", "tankL", "engM"],
      radials: { 5: ["fin", "srb", "srb"] }
    };
  }

  function calcStats(rocket) {
    var totalMass = 0, fuel = 0, solid = 0, elec = 0, thrustSL = 0;
    var parts = 0, height = 0, cost = {};
    var hasPod = false, hasChute = false, engines = 0, hasFin = false;
    function addPart(id) {
      var d = byId[id];
      if (!d) return;
      parts++;
      totalMass += d.mass + (d.fuel || 0) + (d.solid || 0);
      fuel += d.fuel || 0;
      solid += d.solid || 0;
      elec += d.elec || 0;
      if (d.pod) hasPod = true;
      if (d.chute) hasChute = true;
      if (d.fin) hasFin = true;
      if (d.thrust) engines++;
      for (var k in (d.cost || {})) cost[k] = (cost[k] || 0) + d.cost[k];
    }
    rocket.stack.forEach(function (id, i) {
      addPart(id);
      height += byId[id] ? byId[id].height : 0;
      (rocket.radials[i] || []).forEach(addPart);
    });
    // 第一级推力（底部连续引擎 + 所有径向固推）
    for (var i = rocket.stack.length - 1; i >= 0; i--) {
      var d = byId[rocket.stack[i]];
      if (d && d.thrust) { thrustSL += d.thrust; break; }
      if (d && d.decoupler) break;
    }
    rocket.stack.forEach(function (id, i) {
      (rocket.radials[i] || []).forEach(function (rid) {
        var rd = byId[rid];
        if (rd && rd.thrust) thrustSL += rd.thrust;
      });
    });
    var twr = totalMass > 0 ? thrustSL / (totalMass * 9.81) : 0;
    return {
      mass: totalMass, fuel: fuel, solid: solid, elec: elec,
      twr: twr, parts: parts, height: height, cost: cost,
      hasPod: hasPod, hasChute: hasChute, engines: engines, hasFin: hasFin
    };
  }

  /* ============ 分级序列计算 ============ */
  // 返回 stages 数组（先点火的在前）：
  // [{items:[{id, where}], type}]
  function computeStages(rocket) {
    var stages = [];
    // 收集分离器位置（从底往上）
    var decouplerIdx = [];
    for (var i = rocket.stack.length - 1; i >= 0; i--) {
      if (byId[rocket.stack[i]] && byId[rocket.stack[i]].decoupler) decouplerIdx.push(i);
    }
    // 段划分：底段 = decoupler 之下
    var segments = [];   // 每段 {from,to} stack 索引（含）
    var bottom = rocket.stack.length - 1;
    decouplerIdx.forEach(function (di) {
      segments.push({ from: di, to: bottom }); // 含分离器
      bottom = di - 1;
    });
    segments.push({ from: 0, to: bottom });

    // 生成分级：每段的点火（引擎+固推）一级，分离一级
    segments.forEach(function (seg, si) {
      var ignite = [];
      for (var i = seg.from; i <= seg.to; i++) {
        var d = byId[rocket.stack[i]];
        if (d && d.thrust && !d.radial) ignite.push({ id: rocket.stack[i], stackIndex: i, radial: false });
        (rocket.radials[i] || []).forEach(function (rid, ri) {
          var rd = byId[rid];
          if (rd && rd.thrust) ignite.push({ id: rid, stackIndex: i, radial: true, rIndex: ri });
        });
      }
      if (ignite.length) stages.push({ type: "ignite", items: ignite });
      // 分离器在段顶
      var dTop = byId[rocket.stack[seg.from]];
      if (dTop && dTop.decoupler) {
        stages.push({ type: "decouple", items: [{ id: rocket.stack[seg.from], stackIndex: seg.from }] });
      }
    });
    // 降落伞最后
    rocket.stack.forEach(function (id, i) {
      if (byId[id] && byId[id].chute) stages.push({ type: "chute", items: [{ id: id, stackIndex: i }] });
    });
    return stages;
  }

  return {
    defs: defs, byId: byId, CATS: CATS,
    renderIcon: renderIcon,
    newRocket: newRocket, defaultRocket: defaultRocket,
    calcStats: calcStats, computeStages: computeStages,
    boxMesh: boxMesh, steppedCone: steppedCone, D: D
  };
})();
