/* ============================================================
 * textures.js —— 程序化生成像素贴图（原创 MC 风格）
 * 16x16 像素块，拼合成图集供 Three.js 使用
 * ============================================================ */
"use strict";

var TEX = (function () {
  var TILE = 16, GRID = 16;
  var atlasCanvas = document.createElement("canvas");
  atlasCanvas.width = TILE * GRID;
  atlasCanvas.height = TILE * GRID;
  var actx = atlasCanvas.getContext("2d");

  function rngFactory(seed) {
    var s = seed >>> 0;
    return function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function rgbStr(c) { return "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")"; }
  function shade(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }

  var tileIndex = {};
  var cursor = 0;

  // 在图集上绘制一个 16x16 tile；painter(px) px(x,y,color[])
  function makeTile(name, painter) {
    var idx = cursor++;
    var tx = (idx % GRID) * TILE, ty = Math.floor(idx / GRID) * TILE;
    var cv = document.createElement("canvas");
    cv.width = TILE; cv.height = TILE;
    var c = cv.getContext("2d");
    function px(x, y, col) {
      c.fillStyle = rgbStr(col);
      c.fillRect(x, y, 1, 1);
    }
    painter(px, c);
    actx.drawImage(cv, tx, ty);
    tileIndex[name] = { idx: idx, canvas: cv };
    return idx;
  }

  // 基础噪声填充
  function noiseFill(base, amt, seed) {
    var rnd = rngFactory(seed);
    return function (px) {
      for (var y = 0; y < 16; y++)
        for (var x = 0; x < 16; x++) {
          var f = 1 - amt / 2 + rnd() * amt;
          px(x, y, shade(base, f));
        }
    };
  }

  // 矿石：石头底+矿斑
  function orePainter(oreCol, seed) {
    var rnd = rngFactory(seed);
    return function (px) {
      noiseFill(hexToRgb("#7d7d7d"), 0.25, seed * 7 + 1)(px);
      var spots = 4 + Math.floor(rnd() * 3);
      for (var i = 0; i < spots; i++) {
        var cx = 2 + Math.floor(rnd() * 11), cy = 2 + Math.floor(rnd() * 11);
        var shape = [[0,0],[1,0],[0,1],[1,1],[2,0],[0,2]];
        for (var j = 0; j < shape.length; j++) {
          if (rnd() < 0.75) {
            var f = 0.85 + rnd() * 0.3;
            px(cx + shape[j][0], cy + shape[j][1], shade(oreCol, f));
          }
        }
      }
    };
  }

  /* ---------------- 方块贴图 ---------------- */
  makeTile("grass_top", function (px) {
    var rnd = rngFactory(101);
    var g = hexToRgb("#7cbd4b");
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) px(x, y, shade(g, 0.82 + rnd() * 0.32));
  });

  makeTile("dirt", noiseFill(hexToRgb("#8a6244"), 0.3, 202));

  makeTile("grass_side", function (px) {
    noiseFill(hexToRgb("#8a6244"), 0.3, 203)(px);
    var rnd = rngFactory(104);
    var g = hexToRgb("#7cbd4b");
    for (var x = 0; x < 16; x++) {
      var h = 3 + Math.floor(rnd() * 2);
      for (var y = 0; y < h; y++) px(x, y, shade(g, 0.8 + rnd() * 0.3));
    }
  });

  makeTile("stone", noiseFill(hexToRgb("#7d7d7d"), 0.22, 305));

  makeTile("cobble", function (px) {
    var rnd = rngFactory(406);
    var base = hexToRgb("#828282");
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var v = Math.sin(x * 1.7 + Math.floor(y / 4) * 3) * Math.cos(y * 1.3);
        var f = 0.75 + (v * 0.5 + 0.5) * 0.4 + rnd() * 0.12;
        px(x, y, shade(base, f));
      }
  });

  makeTile("sand", noiseFill(hexToRgb("#dbcf9c"), 0.14, 507));
  makeTile("gravel", noiseFill(hexToRgb("#8b8383"), 0.35, 508));

  makeTile("planks", function (px) {
    var rnd = rngFactory(609);
    var w = hexToRgb("#b08a4f");
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = 0.85 + rnd() * 0.2;
        if (y % 4 === 3) f *= 0.62;
        if ((y < 4 && x === 12) || (y >= 4 && y < 8 && x === 4) || (y >= 8 && y < 12 && x === 9) || (y >= 12 && x === 2)) f *= 0.66;
        px(x, y, shade(w, f));
      }
  });

  makeTile("log_side", function (px) {
    var rnd = rngFactory(710);
    var b = hexToRgb("#6b5335");
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = 0.8 + rnd() * 0.2;
        if (x % 4 === 0) f *= 0.65;
        px(x, y, shade(b, f));
      }
  });

  makeTile("log_top", function (px) {
    var rnd = rngFactory(711);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        var ring = (Math.floor(d) % 2 === 0) ? 1 : 0.78;
        var col = d > 6.5 ? hexToRgb("#6b5335") : hexToRgb("#c29d62");
        px(x, y, shade(col, ring * (0.9 + rnd() * 0.15)));
      }
  });

  makeTile("leaves", function (px) {
    var rnd = rngFactory(812);
    var g = hexToRgb("#4a8f28");
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = 0.55 + rnd() * 0.65;
        px(x, y, shade(g, f));
      }
  });

  makeTile("water", function (px) {
    var rnd = rngFactory(913);
    var b = hexToRgb("#3f66d0");
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var w = Math.sin((x + y * 2) * 0.8) * 0.1;
        px(x, y, shade(b, 0.85 + w + rnd() * 0.12));
      }
  });

  makeTile("bedrock", function (px) {
    var rnd = rngFactory(1014);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = rnd() < 0.5 ? 0.35 : 0.85;
        px(x, y, shade(hexToRgb("#888888"), f * (0.8 + rnd() * 0.3)));
      }
  });

  makeTile("iron_ore", orePainter(hexToRgb("#e2c0a8"), 1115));
  makeTile("coal_ore", orePainter(hexToRgb("#2e2e2e"), 1216));
  makeTile("redstone_ore", orePainter(hexToRgb("#e01818"), 1317));

  makeTile("snow", noiseFill(hexToRgb("#f2f6f6"), 0.06, 1418));

  /* ---------------- 航天中心 / 火箭材质 ---------------- */
  makeTile("pad", function (px) { // 发射台深色格纹
    var rnd = rngFactory(1519);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = ((x >> 2) + (y >> 2)) % 2 === 0 ? 0.9 : 0.7;
        px(x, y, shade(hexToRgb("#4a4a50"), f * (0.9 + rnd() * 0.15)));
      }
  });

  makeTile("concrete", noiseFill(hexToRgb("#9a9a94"), 0.1, 1620));

  makeTile("vab_wall", function (px) { // 装配楼白墙+条纹
    var rnd = rngFactory(1721);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var col = hexToRgb("#d8d8d2");
        if (y >= 6 && y <= 9) col = hexToRgb("#3f5e8c");
        px(x, y, shade(col, 0.92 + rnd() * 0.12));
      }
  });

  makeTile("metal", function (px) { // 金属面板+铆钉
    var rnd = rngFactory(1822);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = 0.88 + rnd() * 0.14;
        if (x === 0 || y === 0) f *= 0.72;
        px(x, y, shade(hexToRgb("#a9b2ba"), f));
      }
    px(2, 2, hexToRgb("#e8eef2")); px(13, 2, hexToRgb("#e8eef2"));
    px(2, 13, hexToRgb("#6a747c")); px(13, 13, hexToRgb("#6a747c"));
  });

  makeTile("tank_white", function (px) { // 燃料罐白壳
    var rnd = rngFactory(1923);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = 0.94 + rnd() * 0.08;
        if (y === 0 || y === 15) f *= 0.7;
        if (x === 0) f *= 0.85;
        px(x, y, shade(hexToRgb("#e4e6e2"), f));
      }
  });

  makeTile("tank_stripe", function (px) { // 燃料罐橙条纹
    var rnd = rngFactory(2024);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var col = (y >= 5 && y <= 10) ? hexToRgb("#e07820") : hexToRgb("#e4e6e2");
        var f = 0.92 + rnd() * 0.1;
        if (y === 0 || y === 15) f *= 0.7;
        px(x, y, shade(col, f));
      }
  });

  makeTile("pod_side", function (px) { // 指令舱侧面：灰白+舷窗
    var rnd = rngFactory(2125);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = 0.9 + rnd() * 0.12;
        px(x, y, shade(hexToRgb("#c8ccc8"), f));
      }
    for (var wy = 5; wy <= 9; wy++)
      for (var wx = 5; wx <= 10; wx++) {
        var edge = wy === 5 || wy === 9 || wx === 5 || wx === 10;
        px(wx, wy, edge ? hexToRgb("#3a3f44") : hexToRgb("#7fd4ff"));
      }
  });

  makeTile("pod_top", function (px) {
    noiseFill(hexToRgb("#c0c4c0"), 0.08, 2226)(px);
    for (var i = 5; i <= 10; i++) { px(i, 7, hexToRgb("#606870")); px(i, 8, hexToRgb("#606870")); }
  });

  makeTile("heatshield", function (px) {
    noiseFill(hexToRgb("#5b4634"), 0.2, 2327)(px);
  });

  makeTile("engine_side", function (px) { // 引擎：深灰机械
    var rnd = rngFactory(2428);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var f = 0.8 + rnd() * 0.2;
        if (y > 10) f *= 0.6 + (y - 10) * 0.05;
        if (x % 5 === 2) f *= 0.8;
        px(x, y, shade(hexToRgb("#5d6166"), f));
      }
  });

  makeTile("nozzle", function (px) {
    var rnd = rngFactory(2529);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var d = Math.sqrt((x - 7.5) * (x - 7.5) + (y - 7.5) * (y - 7.5));
        var f = d < 5 ? 0.28 : 0.75 + rnd() * 0.2;
        px(x, y, shade(hexToRgb("#4c5054"), f));
      }
  });

  makeTile("srb", function (px) { // 固推：白+红鼻锥纹
    var rnd = rngFactory(2630);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var col = (y < 3) ? hexToRgb("#c8483a") : hexToRgb("#ded8ce");
        px(x, y, shade(col, 0.9 + rnd() * 0.12));
      }
  });

  makeTile("decoupler", function (px) {
    var rnd = rngFactory(2731);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var col = (y >= 6 && y <= 9) ? hexToRgb("#c8b028") : hexToRgb("#3c4046");
        px(x, y, shade(col, 0.85 + rnd() * 0.2));
      }
  });

  makeTile("chute_pack", function (px) { // 降落伞包
    var rnd = rngFactory(2832);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var col = ((x >> 2) % 2 === 0) ? hexToRgb("#d8d0c0") : hexToRgb("#c8503a");
        px(x, y, shade(col, 0.85 + rnd() * 0.18));
      }
  });

  makeTile("fin", function (px) {
    noiseFill(hexToRgb("#7a8288"), 0.12, 2933)(px);
  });

  makeTile("solar", function (px) { // 太阳能板
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var edge = x % 4 === 0 || y % 8 === 0;
        px(x, y, edge ? hexToRgb("#20242a") : hexToRgb("#2a4a8c"));
      }
  });

  makeTile("battery", function (px) {
    var rnd = rngFactory(3135);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var col = (y >= 4 && y <= 11) ? hexToRgb("#3a3e44") : hexToRgb("#c8b028");
        px(x, y, shade(col, 0.88 + rnd() * 0.15));
      }
    px(7, 7, hexToRgb("#8fe85a")); px(8, 7, hexToRgb("#8fe85a"));
  });

  makeTile("science", function (px) { // 科学舱
    var rnd = rngFactory(3236);
    noiseFill(hexToRgb("#b8a878"), 0.12, 3237)(px);
    for (var y = 4; y <= 11; y++)
      for (var x = 4; x <= 11; x++) {
        if (x === 4 || x === 11 || y === 4 || y === 11) px(x, y, hexToRgb("#4c4436"));
        else px(x, y, shade(hexToRgb("#7fe8d0"), 0.8 + rnd() * 0.3));
      }
  });

  makeTile("rcs", function (px) {
    noiseFill(hexToRgb("#9aa2aa"), 0.1, 3338)(px);
    px(7, 7, hexToRgb("#30343a")); px(8, 7, hexToRgb("#30343a"));
    px(7, 8, hexToRgb("#30343a")); px(8, 8, hexToRgb("#30343a"));
  });

  makeTile("nosecone", function (px) {
    var rnd = rngFactory(3439);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++)
        px(x, y, shade(hexToRgb("#c8483a"), 0.85 + rnd() * 0.2 - y * 0.01));
  });

  makeTile("girder", function (px) { // 桁架
    var rnd = rngFactory(3540);
    for (var y = 0; y < 16; y++)
      for (var x = 0; x < 16; x++) {
        var on = (x + y) % 8 < 2 || (x - y + 32) % 8 < 2 || x < 2 || x > 13 || y < 2 || y > 13;
        px(x, y, on ? shade(hexToRgb("#8a9298"), 0.85 + rnd() * 0.2) : hexToRgb("#14161a"));
      }
  });

  var atlasTexture = null;
  function getAtlasTexture() {
    if (!atlasTexture) {
      atlasTexture = new THREE.CanvasTexture(atlasCanvas);
      atlasTexture.magFilter = THREE.NearestFilter;
      atlasTexture.minFilter = THREE.NearestFilter;
      atlasTexture.generateMipmaps = false;
    }
    return atlasTexture;
  }

  // 返回 tile 的 UV 区域 [u0,v0,u1,v1]（v 已翻转适配 three）
  function uvRect(name) {
    var t = tileIndex[name];
    var idx = t.idx;
    var x = (idx % GRID) / GRID, y = Math.floor(idx / GRID) / GRID;
    var s = 1 / GRID, pad = 0.001;
    return [x + pad, 1 - y - s + pad, x + s - pad, 1 - y - pad];
  }

  function tileDataURL(name, scale) {
    var t = tileIndex[name];
    var cv = document.createElement("canvas");
    var s = scale || 4;
    cv.width = 16 * s; cv.height = 16 * s;
    var c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.drawImage(t.canvas, 0, 0, cv.width, cv.height);
    return cv.toDataURL();
  }

  // 为单个 tile 创建独立贴图（用于火箭零件材质，可平铺）
  function tileTexture(name, repeatX, repeatY) {
    var t = tileIndex[name];
    var tex = new THREE.CanvasTexture(t.canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX) tex.repeat.set(repeatX, repeatY || repeatX);
    return tex;
  }

  /* ---------------- 资源图标（16x16 独立小图） ---------------- */
  function iconCanvas(painter) {
    var cv = document.createElement("canvas");
    cv.width = 16; cv.height = 16;
    var c = cv.getContext("2d");
    function px(x, y, col) { c.fillStyle = rgbStr(col); c.fillRect(x, y, 1, 1); }
    painter(px, c);
    var out = document.createElement("canvas");
    out.width = 64; out.height = 64;
    var oc = out.getContext("2d");
    oc.imageSmoothingEnabled = false;
    oc.drawImage(cv, 0, 0, 64, 64);
    return out.toDataURL();
  }

  var icons = {};
  icons.iron = iconCanvas(function (px) {
    var c1 = hexToRgb("#e8e8e8"), c2 = hexToRgb("#b8bcc0"), c3 = hexToRgb("#888c90");
    for (var y = 6; y <= 11; y++)
      for (var x = 2; x <= 13; x++) {
        var col = y <= 7 ? c1 : (y <= 9 ? c2 : c3);
        if (x === 2 || x === 13) col = c3;
        px(x, y, col);
      }
  });
  icons.coal = iconCanvas(function (px) {
    var rnd = rngFactory(41);
    var pts = [[7,4],[5,6],[9,5],[4,9],[7,8],[10,8],[6,11],[9,11],[8,6],[6,8]];
    for (var i = 0; i < pts.length; i++) {
      var f = 0.5 + rnd() * 0.9;
      px(pts[i][0], pts[i][1], shade(hexToRgb("#3a3a3e"), f));
      px(pts[i][0]+1, pts[i][1], shade(hexToRgb("#2a2a2e"), f));
      px(pts[i][0], pts[i][1]+1, shade(hexToRgb("#222226"), f));
    }
  });
  icons.redstone = iconCanvas(function (px) {
    var rnd = rngFactory(42);
    for (var i = 0; i < 22; i++) {
      var x = 3 + Math.floor(rnd() * 10), y = 4 + Math.floor(rnd() * 9);
      px(x, y, shade(hexToRgb("#e01818"), 0.6 + rnd() * 0.6));
    }
  });
  icons.stone = iconCanvas(function (px) {
    var rnd = rngFactory(43);
    for (var y = 4; y <= 12; y++)
      for (var x = 3; x <= 12; x++) {
        if ((x === 3 || x === 12) && (y === 4 || y === 12)) continue;
        px(x, y, shade(hexToRgb("#8a8a8a"), 0.75 + rnd() * 0.35));
      }
  });
  icons.science = iconCanvas(function (px) {
    var glass = hexToRgb("#cfe8f0"), fluid = hexToRgb("#4ad0ff");
    for (var y = 2; y <= 5; y++) { px(7, y, glass); px(8, y, glass); }
    for (var y2 = 6; y2 <= 12; y2++) {
      var w = Math.min(3, y2 - 4);
      for (var x = 7 - w; x <= 8 + w; x++) px(x, y2, y2 >= 9 ? fluid : glass);
    }
    px(6, 2, glass); px(9, 2, glass);
  });

  /* ---------------- 主菜单全景图 ---------------- */
  function makePanorama() {
    var cv = document.createElement("canvas");
    cv.width = 480; cv.height = 270;
    var c = cv.getContext("2d");
    var rnd = rngFactory(777);
    // 星空渐变
    var grad = c.createLinearGradient(0, 0, 0, 270);
    grad.addColorStop(0, "#050510");
    grad.addColorStop(0.45, "#101838");
    grad.addColorStop(0.75, "#2a4a78");
    grad.addColorStop(1, "#4a7ab0");
    c.fillStyle = grad;
    c.fillRect(0, 0, 480, 270);
    // 星星
    for (var i = 0; i < 160; i++) {
      var b = 0.4 + rnd() * 0.6;
      c.fillStyle = "rgba(255,255,255," + b + ")";
      c.fillRect(Math.floor(rnd() * 480), Math.floor(rnd() * 150), rnd() < 0.15 ? 2 : 1, 1);
    }
    // 方块月亮
    c.fillStyle = "#e8e8d8";
    c.fillRect(370, 30, 40, 40);
    c.fillStyle = "#c8c8b8";
    c.fillRect(378, 38, 10, 10); c.fillRect(394, 52, 8, 8);
    // 方块地形剪影
    for (var x = 0; x < 480; x += 8) {
      var h = 200 + Math.floor(Math.sin(x * 0.02) * 18 + Math.sin(x * 0.05 + 3) * 10);
      c.fillStyle = "#182818";
      c.fillRect(x, h, 8, 270 - h);
      c.fillStyle = "#284828";
      c.fillRect(x, h, 8, 6);
    }
    // 发射台上的像素小火箭
    var bx = 120, by = 150;
    c.fillStyle = "#3a3a40"; c.fillRect(bx - 14, by + 46, 44, 6);
    c.fillStyle = "#e8e8e4"; c.fillRect(bx, by, 16, 34);
    c.fillStyle = "#e07820"; c.fillRect(bx, by + 14, 16, 8);
    c.fillStyle = "#c8483a";
    c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + 8, by - 14); c.lineTo(bx + 16, by); c.fill();
    c.fillStyle = "#5d6166"; c.fillRect(bx + 2, by + 34, 12, 6);
    c.fillStyle = "#7a8288";
    c.fillRect(bx - 5, by + 26, 5, 12); c.fillRect(bx + 16, by + 26, 5, 12);
    // 尾焰
    c.fillStyle = "#ffd24a"; c.fillRect(bx + 4, by + 40, 8, 8);
    c.fillStyle = "#ff8a2a"; c.fillRect(bx + 6, by + 46, 4, 6);
    return cv.toDataURL();
  }

  return {
    atlas: atlasCanvas,
    getAtlasTexture: getAtlasTexture,
    uvRect: uvRect,
    tileDataURL: tileDataURL,
    tileTexture: tileTexture,
    icons: icons,
    makePanorama: makePanorama,
    rngFactory: rngFactory
  };
})();
