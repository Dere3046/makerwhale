/* ============================================================
 * world.js —— 体素世界：地形生成、区块网格化、航天中心建筑
 * ============================================================ */
"use strict";

var BLOCKS = {
  0:  { name: "空气", solid: false },
  1:  { name: "草方块", top: "grass_top", side: "grass_side", bottom: "dirt", hard: 0.6, mat: "grass", drop: null },
  2:  { name: "泥土", all: "dirt", hard: 0.5, mat: "dirt", drop: null },
  3:  { name: "石头", all: "stone", hard: 1.6, mat: "stone", drop: { stone: 1 } },
  4:  { name: "圆石", all: "cobble", hard: 1.8, mat: "stone", drop: null },
  5:  { name: "沙子", all: "sand", hard: 0.5, mat: "sand", drop: null },
  6:  { name: "木板", all: "planks", hard: 1.2, mat: "wood", drop: null },
  7:  { name: "原木", top: "log_top", side: "log_side", bottom: "log_top", hard: 1.4, mat: "wood", drop: null },
  8:  { name: "树叶", all: "leaves", hard: 0.3, mat: "grass", transparent: true, drop: null },
  9:  { name: "水", all: "water", hard: -1, mat: "dirt", transparent: true, liquid: true },
  10: { name: "基岩", all: "bedrock", hard: -1, mat: "stone" },
  11: { name: "铁矿石", all: "iron_ore", hard: 2.6, mat: "stone", drop: { iron: 1 } },
  12: { name: "煤矿石", all: "coal_ore", hard: 2.2, mat: "stone", drop: { coal: 1 } },
  13: { name: "红石矿石", all: "redstone_ore", hard: 2.4, mat: "stone", drop: { redstone: 1 } },
  14: { name: "发射台", all: "pad", hard: -1, mat: "metal" },
  15: { name: "混凝土", all: "concrete", hard: 2.4, mat: "stone", drop: { stone: 1 } },
  16: { name: "装配楼墙", all: "vab_wall", hard: -1, mat: "stone" },
  17: { name: "金属板", all: "metal", hard: -1, mat: "metal" },
  18: { name: "桁架", all: "girder", hard: -1, mat: "metal", transparent: true },
  19: { name: "雪", all: "snow", hard: 0.4, mat: "sand", drop: null },
  20: { name: "沙砾", all: "gravel", hard: 0.6, mat: "dirt", drop: null }
};

var World = (function () {
  var WX = 128, WY = 48, WZ = 128;
  var CH = 16;                       // 区块尺寸（x/z）
  var data = new Uint8Array(WX * WY * WZ);
  var group = new THREE.Group();
  var chunkMeshes = {};              // key "cx,cz" -> {solid, trans}
  var dirty = {};
  var GROUND = 20;

  function idx(x, y, z) { return (y * WZ + z) * WX + x; }
  function inBounds(x, y, z) { return x >= 0 && x < WX && y >= 0 && y < WY && z >= 0 && z < WZ; }
  function getBlock(x, y, z) {
    if (!inBounds(x, y, z)) return 0;
    return data[idx(x, y, z)];
  }
  function setBlock(x, y, z, v, silent) {
    if (!inBounds(x, y, z)) return;
    data[idx(x, y, z)] = v;
    if (!silent) {
      markDirty(x, z);
      if (x % CH === 0) markDirty(x - 1, z);
      if (x % CH === CH - 1) markDirty(x + 1, z);
      if (z % CH === 0) markDirty(x, z - 1);
      if (z % CH === CH - 1) markDirty(x, z + 1);
    }
  }
  function markDirty(x, z) {
    if (x < 0 || z < 0 || x >= WX || z >= WZ) return;
    dirty[Math.floor(x / CH) + "," + Math.floor(z / CH)] = true;
  }

  /* ---------------- 地形生成 ---------------- */
  function valueNoise(rnd, size) {
    var g = [];
    for (var i = 0; i <= size; i++) {
      g[i] = [];
      for (var j = 0; j <= size; j++) g[i][j] = rnd();
    }
    return function (x, z) {
      var fx = x * size, fz = z * size;
      var x0 = Math.floor(fx), z0 = Math.floor(fz);
      var tx = fx - x0, tz = fz - z0;
      var sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
      var a = g[x0][z0], b = g[Math.min(x0 + 1, size)][z0];
      var c = g[x0][Math.min(z0 + 1, size)], d = g[Math.min(x0 + 1, size)][Math.min(z0 + 1, size)];
      return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
    };
  }

  var heightMap = new Uint8Array(WX * WZ);

  function generate(seed) {
    var rnd = TEX.rngFactory(seed || 20260715);
    var n1 = valueNoise(rnd, 8), n2 = valueNoise(rnd, 20);
    var x, y, z;

    for (x = 0; x < WX; x++) {
      for (z = 0; z < WZ; z++) {
        var u = x / WX, v = z / WZ;
        var h = GROUND - 3 + n1(u, v) * 12 + n2(u, v) * 4;
        // KSC 平整区
        var dx = Math.max(0, Math.max(40 - x, x - 92));
        var dz = Math.max(0, Math.max(40 - z, z - 92));
        var d = Math.sqrt(dx * dx + dz * dz);
        var flat = Math.max(0, 1 - d / 14);
        h = h * (1 - flat) + GROUND * flat;
        var ih = Math.max(3, Math.min(WY - 6, Math.round(h)));
        heightMap[z * WX + x] = ih;

        for (y = 0; y <= ih; y++) {
          var b = 3;
          if (y === 0) b = 10;
          else if (y === ih) b = ih <= 16 ? 5 : 1;
          else if (y >= ih - 3) b = ih <= 16 ? 5 : 2;
          else {
            var r = rnd();
            if (y < 14 && r < 0.035) b = 11;
            else if (y < 16 && r < 0.06) b = 12;
            else if (y < 10 && r < 0.075) b = 13;
            else if (r < 0.09) b = 20;
          }
          data[idx(x, y, z)] = b;
        }
        // 水面
        for (y = ih + 1; y <= 16; y++) data[idx(x, y, z)] = 9;
      }
    }

    // 树
    for (var t = 0; t < 60; t++) {
      var tx = 4 + Math.floor(rnd() * (WX - 8));
      var tz = 4 + Math.floor(rnd() * (WZ - 8));
      if (tx > 36 && tx < 96 && tz > 36 && tz < 96) continue; // 避开 KSC
      var th = heightMap[tz * WX + tx];
      if (th <= 16 || getBlock(tx, th, tz) !== 1) continue;
      var trunk = 4 + Math.floor(rnd() * 2);
      for (y = 1; y <= trunk; y++) data[idx(tx, th + y, tz)] = 7;
      for (var lx = -2; lx <= 2; lx++)
        for (var lz = -2; lz <= 2; lz++)
          for (var ly = 0; ly <= 2; ly++) {
            if (Math.abs(lx) + Math.abs(lz) + ly > 4) continue;
            var px = tx + lx, pyy = th + trunk + ly, pz = tz + lz;
            if (inBounds(px, pyy, pz) && data[idx(px, pyy, pz)] === 0)
              data[idx(px, pyy, pz)] = 8;
          }
      data[idx(tx, th + trunk + 2, tz)] = 8;
    }

    buildKSC();

    for (var cx = 0; cx < WX / CH; cx++)
      for (var cz = 0; cz < WZ / CH; cz++)
        dirty[cx + "," + cz] = true;
  }

  /* ---------------- 航天中心 ---------------- */
  var PAD_CENTER = { x: 73, z: 73 };
  var VAB_DOOR = { x: 56, z: 59 };

  function fillBox(x0, y0, z0, x1, y1, z1, b) {
    for (var x = x0; x <= x1; x++)
      for (var y = y0; y <= y1; y++)
        for (var z = z0; z <= z1; z++)
          if (inBounds(x, y, z)) data[idx(x, y, z)] = b;
  }

  function buildKSC() {
    var g = GROUND;
    // 混凝土地坪
    fillBox(46, g, 44, 90, g, 90, 15);
    // 通往发射台的道路
    fillBox(58, g, 62, 62, g, 78, 14);

    // ---- 发射台 ----
    fillBox(PAD_CENTER.x - 4, g, PAD_CENTER.z - 4, PAD_CENTER.x + 4, g + 1, PAD_CENTER.z + 4, 14);
    fillBox(PAD_CENTER.x - 4, g + 2, PAD_CENTER.z - 4, PAD_CENTER.x + 4, WY - 1, PAD_CENTER.z + 4, 0);
    // 发射塔（桁架）
    for (var ty = 1; ty <= 12; ty++) data[idx(PAD_CENTER.x - 4, g + 1 + ty, PAD_CENTER.z - 4)] = 18;
    for (var ta = 0; ta <= 2; ta++) data[idx(PAD_CENTER.x - 4 + ta, g + 13, PAD_CENTER.z - 4)] = 18;
    // 导焰槽
    fillBox(PAD_CENTER.x - 1, g - 2, PAD_CENTER.z - 1, PAD_CENTER.x + 1, g - 1, PAD_CENTER.z + 1, 17);
    fillBox(PAD_CENTER.x - 1, g, PAD_CENTER.z - 1, PAD_CENTER.x + 1, g + 1, PAD_CENTER.z + 1, 14);

    // ---- 装配大楼 VAB ----
    var x0 = 48, x1 = 60, z0 = 46, z1 = 58, h = 14;
    fillBox(x0, g + 1, z0, x1, g + h, z1, 16);
    fillBox(x0 + 1, g + 1, z0 + 1, x1 - 1, g + h - 1, z1 - 1, 0); // 掏空
    fillBox(x0, g + h, z0, x1, g + h, z1, 17);                    // 金属屋顶
    fillBox(x0 + 1, g, z0 + 1, x1 - 1, g, z1 - 1, 15);            // 室内地板
    // 大门（南侧）
    fillBox(54, g + 1, z1, 58, g + 8, z1, 0);
    // 高窗条
    fillBox(x0, g + h - 3, z0, x0, g + h - 3, z1, 18);
    fillBox(x1, g + h - 3, z0, x1, g + h - 3, z1, 18);

    // ---- 跟踪站（装饰） ----
    fillBox(80, g + 1, 48, 84, g + 3, 52, 4);
    fillBox(81, g + 4, 49, 83, g + 4, 51, 17);
    data[idx(82, g + 5, 50)] = 18;
    data[idx(82, g + 6, 50)] = 17;

    // ---- 旗杆 ----
    for (var fy = 1; fy <= 5; fy++) data[idx(66, g + fy, 56)] = 18;

    // 跑道灯带
    for (var lx2 = 48; lx2 <= 88; lx2 += 4) data[idx(lx2, g, 88)] = 17;
  }

  /* ---------------- 网格化 ---------------- */
  var FACES = [
    { dir: [1, 0, 0],  corners: [[1,1,1],[1,0,1],[1,1,0],[1,0,0]], face: "side" },
    { dir: [-1, 0, 0], corners: [[0,1,0],[0,0,0],[0,1,1],[0,0,1]], face: "side" },
    { dir: [0, 1, 0],  corners: [[0,1,1],[1,1,1],[0,1,0],[1,1,0]], face: "top" },
    { dir: [0, -1, 0], corners: [[0,0,0],[1,0,0],[0,0,1],[1,0,1]], face: "bottom" },
    { dir: [0, 0, 1],  corners: [[0,1,1],[0,0,1],[1,1,1],[1,0,1]], face: "side" },
    { dir: [0, 0, -1], corners: [[1,1,0],[1,0,0],[0,1,0],[0,0,0]], face: "side" }
  ];
  var FACE_LIGHT = [0.8, 0.8, 1.0, 0.5, 0.65, 0.65];

  var solidMat = null, transMat = null;

  function getMats() {
    if (!solidMat) {
      solidMat = new THREE.MeshLambertMaterial({ map: TEX.getAtlasTexture(), vertexColors: true });
      transMat = new THREE.MeshLambertMaterial({ map: TEX.getAtlasTexture(), vertexColors: true, transparent: true, alphaTest: 0.05, opacity: 0.92, side: THREE.DoubleSide });
    }
    return { solid: solidMat, trans: transMat };
  }

  function tileFor(def, face) {
    if (def.all) return def.all;
    if (face === "top") return def.top || def.side;
    if (face === "bottom") return def.bottom || def.side;
    return def.side;
  }

  function buildChunk(cx, cz) {
    var key = cx + "," + cz;
    var old = chunkMeshes[key];
    if (old) {
      if (old.solid) { group.remove(old.solid); old.solid.geometry.dispose(); }
      if (old.trans) { group.remove(old.trans); old.trans.geometry.dispose(); }
    }
    var buffers = {
      solid: { pos: [], uv: [], col: [], idx: [] },
      trans: { pos: [], uv: [], col: [], idx: [] }
    };
    var x0 = cx * CH, z0 = cz * CH;

    for (var x = x0; x < x0 + CH; x++) {
      for (var z = z0; z < z0 + CH; z++) {
        for (var y = 0; y < WY; y++) {
          var b = getBlock(x, y, z);
          if (b === 0) continue;
          var def = BLOCKS[b];
          var target = def.transparent ? buffers.trans : buffers.solid;
          for (var f = 0; f < 6; f++) {
            var F = FACES[f];
            var nb = getBlock(x + F.dir[0], y + F.dir[1], z + F.dir[2]);
            var nbDef = BLOCKS[nb];
            var visible;
            if (def.transparent) visible = nb === 0 || (nb !== b && nbDef && nbDef.transparent);
            else visible = nb === 0 || (nbDef && nbDef.transparent);
            if (!visible) continue;

            var tile = tileFor(def, F.face);
            var uv = TEX.uvRect(tile);
            var base = target.pos.length / 3;
            var light = FACE_LIGHT[f];
            for (var ci = 0; ci < 4; ci++) {
              var c = F.corners[ci];
              target.pos.push(x + c[0], y + c[1], z + c[2]);
              target.col.push(light, light, light);
            }
            target.uv.push(uv[0], uv[3], uv[0], uv[1], uv[2], uv[3], uv[2], uv[1]);
            target.idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
          }
        }
      }
    }

    var mats = getMats();
    var meshes = {};
    ["solid", "trans"].forEach(function (kind) {
      var buf = buffers[kind];
      if (buf.idx.length === 0) { meshes[kind] = null; return; }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
      geo.setIndex(buf.idx);
      geo.computeVertexNormals();
      var mesh = new THREE.Mesh(geo, kind === "solid" ? mats.solid : mats.trans);
      mesh.frustumCulled = true;
      group.add(mesh);
      meshes[kind] = mesh;
    });
    chunkMeshes[key] = meshes;
  }

  function rebuildDirty(maxPerFrame) {
    var keys = Object.keys(dirty);
    var n = maxPerFrame || keys.length;
    for (var i = 0; i < Math.min(n, keys.length); i++) {
      var key = keys[i];
      var parts = key.split(",");
      buildChunk(parseInt(parts[0], 10), parseInt(parts[1], 10));
      delete dirty[key];
    }
    return keys.length;
  }

  /* ---------------- 射线（DDA） ---------------- */
  function raycast(origin, dir, maxDist) {
    var x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    var stepX = dir.x > 0 ? 1 : -1, stepY = dir.y > 0 ? 1 : -1, stepZ = dir.z > 0 ? 1 : -1;
    var tDeltaX = Math.abs(1 / (dir.x || 1e-10));
    var tDeltaY = Math.abs(1 / (dir.y || 1e-10));
    var tDeltaZ = Math.abs(1 / (dir.z || 1e-10));
    var xBound = stepX > 0 ? x + 1 : x, yBound = stepY > 0 ? y + 1 : y, zBound = stepZ > 0 ? z + 1 : z;
    var tMaxX = Math.abs((xBound - origin.x) / (dir.x || 1e-10));
    var tMaxY = Math.abs((yBound - origin.y) / (dir.y || 1e-10));
    var tMaxZ = Math.abs((zBound - origin.z) / (dir.z || 1e-10));
    var face = [0, 0, 0];
    var t = 0;
    while (t <= maxDist) {
      var b = getBlock(x, y, z);
      if (b !== 0 && !BLOCKS[b].liquid) {
        return { x: x, y: y, z: z, block: b, face: face.slice(), dist: t };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; t = tMaxX; tMaxX += tDeltaX; face = [-stepX, 0, 0];
      } else if (tMaxY < tMaxZ) {
        y += stepY; t = tMaxY; tMaxY += tDeltaY; face = [0, -stepY, 0];
      } else {
        z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; face = [0, 0, -stepZ];
      }
    }
    return null;
  }

  function surfaceHeight(x, z) {
    for (var y = WY - 1; y >= 0; y--) {
      var b = getBlock(x, y, z);
      if (b !== 0 && !BLOCKS[b].liquid) return y;
    }
    return 0;
  }

  /* ---------------- 交互区域 ---------------- */
  function zoneAt(px, py, pz) {
    var dxp = px - (PAD_CENTER.x + 0.5), dzp = pz - (PAD_CENTER.z + 0.5);
    if (Math.abs(dxp) < 5 && Math.abs(dzp) < 5) return "launch";
    var dxv = px - VAB_DOOR.x, dzv = pz - VAB_DOOR.z;
    if (Math.abs(dxv) < 5 && Math.abs(dzv) < 4) return "vab";
    if (px > 48 && px < 60 && pz > 46 && pz < 58) return "vab";
    return null;
  }

  return {
    WX: WX, WY: WY, WZ: WZ, GROUND: GROUND,
    PAD_CENTER: PAD_CENTER, VAB_DOOR: VAB_DOOR,
    group: group,
    generate: generate,
    getBlock: getBlock, setBlock: setBlock,
    rebuildDirty: rebuildDirty,
    raycast: raycast,
    surfaceHeight: surfaceHeight,
    zoneAt: zoneAt
  };
})();
