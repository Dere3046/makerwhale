/* ==========================================================
   textures.js —— 全部贴图由代码逐像素绘制（原创像素素材）
   ========================================================== */
"use strict";

const TEX = (() => {
  const cache = {};

  // 可复现随机
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mkCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c;
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r * f)));
    g = Math.max(0, Math.min(255, Math.round(g * f)));
    b = Math.max(0, Math.min(255, Math.round(b * f)));
    return `rgb(${r},${g},${b})`;
  }

  // 噪点方块贴图：16x16，基色 + 随机明暗，模拟方块颗粒感
  function noiseTile(name, base, opts = {}) {
    const { vary = 0.16, speck = null, speckN = 0, seed = 7, border = 0 } = opts;
    const c = mkCanvas(16, 16), g = c.getContext("2d");
    const rnd = mulberry(seed + name.length * 131);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const f = 1 - vary / 2 + rnd() * vary;
        g.fillStyle = shade(base, f);
        g.fillRect(x, y, 1, 1);
      }
    }
    if (speck) {
      for (let i = 0; i < speckN; i++) {
        g.fillStyle = speck;
        g.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1 + (rnd() * 2 | 0), 1);
      }
    }
    if (border) {
      g.fillStyle = "rgba(0,0,0,.25)";
      g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1);
      g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16);
    }
    cache[name] = c;
    return c;
  }

  // 8x8 像素画图标（放大渲染即可）
  function icon(name, rows, pal) {
    const c = mkCanvas(8, 8), g = c.getContext("2d");
    for (let y = 0; y < 8; y++) {
      const row = rows[y];
      for (let x = 0; x < 8; x++) {
        const ch = row[x];
        if (ch === "." || !pal[ch]) continue;
        g.fillStyle = pal[ch];
        g.fillRect(x, y, 1, 1);
      }
    }
    cache[name] = c;
    return c;
  }

  /* ============ 地形方块 ============ */
  noiseTile("grass",   "#6cae43", { vary: .22, seed: 11 });
  noiseTile("grass2",  "#5f9e3a", { vary: .22, seed: 12 });
  noiseTile("dirt",    "#8a6244", { vary: .2,  seed: 13 });
  noiseTile("stone",   "#7f7f7f", { vary: .18, seed: 14, speck: "#6a6a6a", speckN: 6 });
  noiseTile("sand",    "#d9cf9a", { vary: .12, seed: 15 });
  noiseTile("water",   "#3b62d9", { vary: .14, seed: 16 });
  noiseTile("water2",  "#3558c4", { vary: .14, seed: 17 });
  noiseTile("planks",  "#a8834f", { vary: .1,  seed: 18 });
  noiseTile("leaves",  "#3f7a28", { vary: .3,  seed: 19 });
  noiseTile("snow",    "#e8eef2", { vary: .06, seed: 20 });
  noiseTile("gravel",  "#9a9490", { vary: .22, seed: 21, speck: "#736e6a", speckN: 8 });
  noiseTile("path",    "#b09a63", { vary: .1,  seed: 22 });
  noiseTile("brick",   "#9c5a50", { vary: .1,  seed: 23 });
  noiseTile("farmland","#6b4a2f", { vary: .18, seed: 24 });
  noiseTile("ruin",    "#5c5c5c", { vary: .3,  seed: 25, speck: "#3a3a3a", speckN: 10 });

  // 木板：加横纹
  (() => {
    const g = cache["planks"].getContext("2d");
    g.fillStyle = "rgba(0,0,0,.28)";
    [3, 7, 11, 15].forEach(y => g.fillRect(0, y, 16, 1));
    g.fillRect(4, 0, 1, 4); g.fillRect(11, 4, 1, 4);
    g.fillRect(6, 8, 1, 4); g.fillRect(13, 12, 1, 4);
  })();
  // 砖块：砖缝
  (() => {
    const g = cache["brick"].getContext("2d");
    g.fillStyle = "#d8cfc5";
    [3, 7, 11, 15].forEach(y => g.fillRect(0, y, 16, 1));
    g.fillRect(5, 0, 1, 3); g.fillRect(12, 4, 1, 3);
    g.fillRect(3, 8, 1, 3); g.fillRect(10, 12, 1, 3);
  })();
  // 耕地：垄沟
  (() => {
    const g = cache["farmland"].getContext("2d");
    g.fillStyle = "#4c3520";
    [2, 6, 10, 14].forEach(y => g.fillRect(0, y, 16, 1));
    g.fillStyle = "#7fb84a";
    for (let x = 1; x < 16; x += 4) g.fillRect(x, 0, 1, 1);
  })();

  /* ============ 常用调色 ============ */
  const SKIN = "#c98d68", SKIN_D = "#a06a48";

  /* ============ 物品图标（8x8 原创像素画） ============ */
  icon("wood", [
    "..bbbb..",
    ".biiiib.",
    "biirriib",
    "biriirib",
    "biirriib",
    "biiiiiib",
    ".biiiib.",
    "..bbbb..",
  ], { b: "#5e4426", i: "#c9a366", r: "#8a6a3a" });

  icon("stoneI", [
    "........",
    ".sssss..",
    "sdssssd.",
    "ssdssss.",
    ".sssdss.",
    ".dsssss.",
    "..sssd..",
    "........",
  ], { s: "#8a8a8a", d: "#636363" });

  icon("iron", [
    "........",
    "...hhh..",
    "..hwwwh.",
    ".hwwwwh.",
    "hwwwwhh.",
    "hwwwhh..",
    "hhhhh...",
    "........",
  ], { h: "#8f8f9a", w: "#e8e8f0" });

  icon("cloth", [
    "........",
    ".wwwwww.",
    ".wswwsw.",
    ".wwwwww.",
    ".wswwsw.",
    ".wwwwww.",
    ".wwwwww.",
    "........",
  ], { w: "#e6e2d4", s: "#b8b2a0" });

  icon("herb", [
    "....g...",
    "...gg...",
    ".g.gg.g.",
    ".gggggg.",
    "...gg...",
    "...gg...",
    "..dgd...",
    "..ddd...",
  ], { g: "#4fae3f", d: "#6a4a2a" });

  icon("rawfood", [
    "........",
    "..mmmm..",
    ".mrrrrm.",
    ".mrrrrm.",
    ".mrrrbm.",
    ".mrrbb..",
    "..mmb...",
    "...bb...",
  ], { m: "#d98b7a", r: "#c26454", b: "#e8d8c8" });

  icon("meal", [
    "........",
    "..oooo..",
    ".oyyyyo.",
    "oyyooyy.",
    "oyyyyyyo",
    ".oyyyyo.",
    "..oooo..",
    "........",
  ], { o: "#a2712f", y: "#e0b25f" });

  icon("waterI", [
    "...b....",
    "...bb...",
    "..bwbb..",
    ".bwwbbb.",
    ".bwbbbb.",
    ".bbbbbb.",
    "..bbbb..",
    "........",
  ], { b: "#3b62d9", w: "#9db8f0" });

  icon("medicine", [
    "..ccc...",
    "..gcg...",
    "..ggg...",
    ".gpppg..",
    ".gprpg..",
    ".gpppg..",
    ".ggggg..",
    "........",
  ], { c: "#cccccc", g: "#8fd8e8", p: "#e05a8a", r: "#ffffff" });

  icon("bandage", [
    "........",
    ".wwww...",
    "wwsswww.",
    "wswwssw.",
    "wswwssw.",
    "wwsswww.",
    ".wwww...",
    "........",
  ], { w: "#efe9dc", s: "#c4baa4" });

  icon("gunpowder", [
    "........",
    "..g.gg..",
    ".ggggg..",
    "gggggg..",
    ".gggggg.",
    "..ggggg.",
    "...gg...",
    "........",
  ], { g: "#5a5a5a" });

  icon("intel", [
    ".pppppp.",
    ".pwwwwp.",
    ".pwrwwp.",
    ".pwwrwp.",
    ".pwrrwp.",
    ".pwwwwp.",
    ".pppppp.",
    "........",
  ], { p: "#7a5230", w: "#e8dcc0", r: "#b04030" });

  icon("emerald", [
    "...ee...",
    "..egge..",
    ".eggige.",
    ".egiige.",
    ".eggige.",
    "..egge..",
    "...ee...",
    "........",
  ], { e: "#1a7a3a", g: "#2fd06a", i: "#a8ffc8" });

  icon("sword", [
    ".....ww.",
    "....www.",
    "...www..",
    "..www...",
    "bwww....",
    ".bw.....",
    "hbb.....",
    "hh.b....",
  ], { w: "#dfe8ef", b: "#5e4426", h: "#8a6a3a" });

  icon("tnt", [
    "........",
    ".rrrrrr.",
    ".rwtwtr.",
    ".rwwwwr.",
    ".rrrrrr.",
    ".rwwwwr.",
    ".rrrrrr.",
    "........",
  ], { r: "#c23b2a", w: "#e8dcc0", t: "#3a3a3a" });

  icon("bed", [
    "........",
    "........",
    ".pww....",
    "prrrrrr.",
    "prrrrrr.",
    "pbbbbbb.",
    "p.....b.",
    "........",
  ], { p: "#e8e8e8", w: "#ffffff", r: "#b03030", b: "#5e4426" });

  icon("stove", [
    "........",
    ".ssssss.",
    ".s.ss.s.",
    ".ssssss.",
    ".sfoofs.",
    ".sfoofs.",
    ".ssssss.",
    "........",
  ], { s: "#6f6f6f", f: "#3a3a3a", o: "#e8813a" });

  icon("rain", [
    ".sssss..",
    "s.....s.",
    "swwwwws.",
    ".swwws..",
    ".swwws..",
    ".sssss..",
    "..b.b...",
    ".b.b....",
  ], { s: "#7f7f7f", w: "#3b62d9", b: "#9db8f0" });

  icon("garden", [
    "g.g..g..",
    ".ggg.gg.",
    "..g...g.",
    "dddddddd",
    "dbbbbbbd",
    "dbbbbbbd",
    "dddddddd",
    "........",
  ], { g: "#4fae3f", d: "#5e4426", b: "#6b4a2f" });

  icon("radio", [
    "..a.....",
    "..a.....",
    ".ssssss.",
    ".swwsos.",
    ".swwsss.",
    ".ssssss.",
    "........",
    "........",
  ], { a: "#c8c8c8", s: "#5e4426", w: "#8fd8e8", o: "#e8813a" });

  icon("door", [
    "..pppp..",
    "..piip..",
    "..piip..",
    "..pppp..",
    "..ppop..",
    "..pppp..",
    "..pppp..",
    "..pppp..",
  ], { p: "#8a6a3a", i: "#c9a366", o: "#3a3a3a" });

  icon("bench", [
    "........",
    ".pppppp.",
    ".pggppr.",
    ".pppppp.",
    ".pb..bp.",
    ".pb..bp.",
    ".pb..bp.",
    "........",
  ], { p: "#a8834f", g: "#7f7f7f", r: "#b03030", b: "#5e4426" });

  icon("shield", [
    ".ssssss.",
    ".swwwws.",
    ".swbbws.",
    ".swbbws.",
    ".swwwws.",
    "..swws..",
    "...ss...",
    "........",
  ], { s: "#5e4426", w: "#a8b8c8", b: "#4a6a9a" });

  icon("heart", [
    "........",
    ".rr.rr..",
    "rrrrrrr.",
    "rrrrrrr.",
    ".rrrrr..",
    "..rrr...",
    "...r....",
    "........",
  ], { r: "#e03535" });

  icon("hunger", [
    "........",
    "....mm..",
    "...mmmm.",
    "..mmmm..",
    ".bmmm...",
    "bbmm....",
    "bb......",
    "........",
  ], { m: "#c07a3a", b: "#e8d8b8" });

  icon("mood", [
    "..yyyy..",
    ".yyyyyy.",
    "yybyybyy",
    "yyyyyyyy",
    "yybyybyy",
    "yyybbyyy",
    ".yyyyyy.",
    "..yyyy..",
  ], { y: "#e8c83a", b: "#5a4a10" });

  icon("fatigue", [
    "..bbb...",
    ".bb.....",
    "..bbb...",
    "....zz..",
    "...zz...",
    "..zzzz..",
    "........",
    "........",
  ], { b: "#8fb8e8", z: "#c8d8f0" });

  icon("sun", [
    "y..yy..y",
    ".yyyyyy.",
    ".yooooy.",
    "yyooooyy",
    "yyooooyy",
    ".yooooy.",
    ".yyyyyy.",
    "y..yy..y",
  ], { y: "#e8c83a", o: "#f0e060" });

  icon("moon", [
    "..wwww..",
    ".wwwww..",
    "wwwww...",
    "wwww....",
    "wwww....",
    "wwwww...",
    ".wwwww..",
    "..wwww..",
  ], { w: "#d8d8e8" });

  /* ============ 生物脸（原创方块脸） ============ */
  icon("creeper", [
    "gggggggg",
    "gbbggbbg",
    "gbbggbbg",
    "gggbbggg",
    "ggbbbbgg",
    "ggbbbbgg",
    "ggbggbgg",
    "gggggggg",
  ], { g: "#4fae3f", b: "#1a1a1a" });

  icon("zombie", [
    "zzzzzzzz",
    "zzzzzzzz",
    "zbzzzzbz",
    "zzzzzzzz",
    "zzzddzzz",
    "zzdzzdzz",
    "zzzzzzzz",
    "zzzzzzzz",
  ], { z: "#5a8a4a", b: "#1a1a1a", d: "#3a5a30" });

  icon("golem", [
    "wwwwwwww",
    "wwwwwwww",
    "wrwwwwrw",
    "wwwnnwww",
    "wwwnnwww",
    "gwwnnwwg",
    "wwwwwwww",
    "wwwwwwww",
  ], { w: "#dcd0c0", r: "#b03030", n: "#a89880", g: "#6a8a5a" });

  icon("villager", [
    "hhhhhhhh",
    "hffffffh",
    "fgffffgf",
    "ffffffff",
    "fffnnfff",
    "fffnnfff",
    "ffffffff",
    "fffddfff",
  ], { h: "#5e4426", f: SKIN, g: "#3a5a30", n: SKIN_D, d: "#8a6a4a" });

  icon("soldier", [
    "iiiiiiii",
    "iffffffi",
    "fbffffbf",
    "ffffffff",
    "ffffffff",
    "fffddfff",
    "gggggggg",
    "gggggggg",
  ], { i: "#4a5a3a", f: SKIN, b: "#2a2a4a", d: SKIN_D, g: "#3a4a2e" });

  /* 幸存者头像（4 款） */
  icon("face0", [ // 阿石 矿工
    "hhhhhhhh","hhhhhhhh","fbffffbf","ffffffff","ffffdfff","fffddfff","ffffffff","ssssssss",
  ], { h: "#3a2a1a", f: SKIN, b: "#2a2a4a", d: SKIN_D, s: "#5a5a6a" });
  icon("face1", [ // 麦琪 厨师
    "yyyyyyyy","yffffffy","fbffffbf","ffffffff","ffffffff","fffrrfff","ffffffff","wwwwwwww",
  ], { y: "#c8963a", f: "#e0b090", b: "#3a5a30", r: "#c06a5a", w: "#e8e8e8" });
  icon("face2", [ // 老周 医生
    "gggggggg","gffffffg","fwffffwf","fbffffbf","ffffffff","fffddfff","ffffffff","cccccccc",
  ], { g: "#8a8a8a", f: "#d8a878", w: "#e8e8e8", b: "#2a2a2a", d: "#a87a58", c: "#d8e8e8" });
  icon("face3", [ // 小蕾 侦察
    "rrrrrrrr","rffffffr","fbffffbf","ffffffff","ffffffff","fffddfff","ffffffff","kkkkkkkk",
  ], { r: "#7a3a2a", f: "#e8c0a0", b: "#4a2a5a", d: "#c09070", k: "#3a3a3a" });

  icon("skull", [
    "........",
    ".wwwwww.",
    ".wwwwww.",
    ".wbwwbw.",
    ".wwwwww.",
    "..wbbw..",
    "..wwww..",
    "........",
  ], { w: "#e0e0d8", b: "#1a1a1a" });

  icon("flagGreen", [
    "p.......",
    "pgggg...",
    "pggggg..",
    "pgggg...",
    "p.......",
    "p.......",
    "p.......",
    "p.......",
  ], { p: "#5e4426", g: "#2fd06a" });

  icon("flagRed", [
    "p.......",
    "prrrr...",
    "prrrrr..",
    "prrrr...",
    "p.......",
    "p.......",
    "p.......",
    "p.......",
  ], { p: "#5e4426", r: "#e03535" });

  icon("book", [
    "........",
    ".bbbbbb.",
    "bwwwwwwb",
    "bwwwwwwb",
    "bwwwwwwb",
    "bwwwwwwb",
    ".bbbbbb.",
    "........",
  ], { b: "#3a5a9a", w: "#e8dcc0" });

  icon("hammer", [
    "..ssss..",
    "..ssss..",
    "..ssss..",
    "....b...",
    "....b...",
    "....b...",
    "....b...",
    "........",
  ], { s: "#7f7f7f", b: "#8a6a3a" });

  icon("gear", [
    ".g..g.g.",
    "gggggggg",
    ".gwwwwg.",
    "ggwggwgg",
    "ggwggwgg",
    ".gwwwwg.",
    "gggggggg",
    ".g.g..g.",
  ], { g: "#6f6f6f", w: "#a8a8a8" });

  icon("coinBag", [
    "...ss...",
    "..spps..",
    ".spppps.",
    "spppppps",
    "speppeps",
    "spppppps",
    ".spppps.",
    "..ssss..",
  ], { s: "#5e4426", p: "#a8834f", e: "#2fd06a" });

  icon("mask", [
    "........",
    ".kkkkkk.",
    "kkkkkkkk",
    "kwkkkkwk",
    "kkkkkkkk",
    ".kkffkk.",
    "..kkkk..",
    "........",
  ], { k: "#2a2a2a", w: "#e03535", f: "#4a4a4a" });

  /* ============ API ============ */
  function get(name) { return cache[name] || cache["stoneI"]; }

  // 把某个贴图画进一个小 canvas 元素
  function drawTo(canvasEl, name) {
    if (!canvasEl) return;
    const src = get(name);
    if (!canvasEl.width) { canvasEl.width = 32; canvasEl.height = 32; }
    const g = canvasEl.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvasEl.width, canvasEl.height);
    g.drawImage(src, 0, 0, canvasEl.width, canvasEl.height);
  }

  return { get, drawTo, mulberry };
})();
