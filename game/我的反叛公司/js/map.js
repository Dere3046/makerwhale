/* ==========================================================
   map.js —— 方块化区域地图：生成 + 渲染
   ========================================================== */
"use strict";

const MAP = (() => {
  const TW = 60, TH = 38;      // 地图瓦片数
  let TILE = 16;               // 瓦片渲染尺寸（自适应）
  let zones = [];              // 区域数组
  let grid = [];               // grid[y][x] = zoneId
  let terrainLayer = null;     // 预渲染地形
  let canvas = null, ctx = null;
  let hoverZone = -1;
  let effects = [];            // 特效 {x,y,type,ttl}
  let rnd = TEX.mulberry(1234);

  /* ---------- 生成 ---------- */
  function generate(seed) {
    rnd = TEX.mulberry(seed);
    zones = [];
    effects = [];
    hoverZone = -1;

    // 1. 撒区域种子点（保持间距）
    const N = 10;
    const seeds = [];
    let guard = 0;
    while (seeds.length < N && guard++ < 4000) {
      const x = 4 + rnd() * (TW - 8), y = 4 + rnd() * (TH - 8);
      if (seeds.every(s => (s.x - x) ** 2 + (s.y - y) ** 2 > 90)) seeds.push({ x, y });
    }

    // 2. 地形类型分配
    const terrainKeys = ["plains", "forest", "forest", "plains", "mountain", "desert", "plains", "forest", "mountain", "plains"];
    // 洗牌
    for (let i = terrainKeys.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      [terrainKeys[i], terrainKeys[j]] = [terrainKeys[j], terrainKeys[i]];
    }

    const names = ZONE_NAMES.slice();
    for (let i = names.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      [names[i], names[j]] = [names[j], names[i]];
    }

    seeds.forEach((s, i) => {
      zones.push({
        id: i,
        name: names[i],
        cx: Math.round(s.x), cy: Math.round(s.y),
        terrain: terrainKeys[i % terrainKeys.length],
        isCity: false,
        pop: 800 + ((rnd() * 3000) | 0),
        stab: 0,
        insurgents: 0,
        garrison: [],       // [{hp}]
        focus: false,
        adj: new Set(),
        tiles: [],
        intel: false,
        strikeCd: 0,
        attackedFlash: 0,
      });
    });

    // 3. 城镇：挑 2 个非山地区域 + HQ
    const cityCandidates = zones.filter(z => z.terrain !== "mountain");
    cityCandidates[0].isCity = true; cityCandidates[0].terrain = "city";
    cityCandidates[1].isCity = true; cityCandidates[1].terrain = "city";
    cityCandidates[0].pop += 3000; cityCandidates[1].pop += 2500;

    // 4. 瓦片归属（带噪声的最近种子）
    grid = [];
    for (let y = 0; y < TH; y++) {
      grid.push([]);
      for (let x = 0; x < TW; x++) {
        let best = -1, bd = 1e9;
        for (const z of zones) {
          const jx = Math.sin(x * 12.9898 + y * 78.233 + z.id * 3.7) * 1.8;
          const jy = Math.cos(x * 4.898 + y * 7.23 + z.id * 9.1) * 1.8;
          const d = (z.cx - x + jx) ** 2 + (z.cy - y + jy) ** 2;
          if (d < bd) { bd = d; best = z.id; }
        }
        grid[y].push(best);
        zones[best].tiles.push([x, y]);
      }
    }

    // 5. 邻接
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const a = grid[y][x];
        if (x + 1 < TW && grid[y][x + 1] !== a) { zones[a].adj.add(grid[y][x + 1]); zones[grid[y][x + 1]].adj.add(a); }
        if (y + 1 < TH && grid[y + 1][x] !== a) { zones[a].adj.add(grid[y + 1][x]); zones[grid[y + 1][x]].adj.add(a); }
      }
    }

    // 6. 河流（横穿地图的蜿蜒水带）
    const riverTiles = new Set();
    let ry = TH * (0.3 + rnd() * 0.4);
    for (let x = 0; x < TW; x++) {
      ry += (rnd() - 0.5) * 2.2;
      ry = Math.max(3, Math.min(TH - 4, ry));
      const yy = Math.round(ry);
      riverTiles.add(yy * TW + x);
      if (rnd() < 0.7) riverTiles.add((yy + 1) * TW + x);
    }

    // 7. 道路：每个区域连到最近的邻接区中心
    const roadTiles = new Set();
    function road(a, b) {
      let x = a.cx, y = a.cy;
      let g2 = 0;
      while ((x !== b.cx || y !== b.cy) && g2++ < 300) {
        if (Math.abs(b.cx - x) > Math.abs(b.cy - y)) x += Math.sign(b.cx - x);
        else y += Math.sign(b.cy - y);
        roadTiles.add(y * TW + x);
      }
    }
    const linked = new Set([0]);
    while (linked.size < zones.length) {
      let bi = -1, bj = -1, bd = 1e9;
      for (const i of linked) {
        for (let j = 0; j < zones.length; j++) {
          if (linked.has(j)) continue;
          const d = (zones[i].cx - zones[j].cx) ** 2 + (zones[i].cy - zones[j].cy) ** 2;
          if (d < bd) { bd = d; bi = i; bj = j; }
        }
      }
      road(zones[bi], zones[bj]);
      linked.add(bj);
    }

    // 8. 每格地表类型
    for (const z of zones) z.tileTypes = [];
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const z = zones[grid[y][x]];
        const k = y * TW + x;
        let t;
        if (riverTiles.has(k)) t = "water";
        else if (roadTiles.has(k)) t = "path";
        else {
          const base = TERRAINS[z.terrain].tile;
          t = base;
          const r = rnd();
          if (z.terrain === "forest" && r < 0.34) t = "leaves";
          else if (z.terrain === "plains" && r < 0.08) t = "leaves";
          else if (z.terrain === "plains" && r < 0.14) t = "farmland";
          else if (z.terrain === "mountain" && r < 0.2) t = "snow";
          else if (z.terrain === "mountain" && r < 0.3) t = "gravel";
          else if (z.terrain === "desert" && r < 0.1) t = "gravel";
          else if (z.terrain === "city") {
            if (r < 0.22) t = "planks";
            else if (r < 0.34) t = "brick";
            else if (r < 0.5) t = "path";
            else if (r < 0.6) t = "grass";
          }
        }
        z.tileTypes.push(t);
        // 存回全局查询表
        grid[y][x] = { z: z.id, t };
      }
    }

    prerender();
    return zones;
  }

  /* ---------- 预渲染地形层 ---------- */
  function prerender() {
    terrainLayer = document.createElement("canvas");
    terrainLayer.width = TW * 16; terrainLayer.height = TH * 16;
    const g = terrainLayer.getContext("2d");
    g.imageSmoothingEnabled = false;

    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const cell = grid[y][x];
        g.drawImage(TEX.get(cell.t), x * 16, y * 16, 16, 16);
        // 方块感：上亮下暗
        g.fillStyle = "rgba(255,255,255,.07)";
        g.fillRect(x * 16, y * 16, 16, 2);
        g.fillStyle = "rgba(0,0,0,.1)";
        g.fillRect(x * 16, y * 16 + 14, 16, 2);
      }
    }
    // 区域边界（深色描边）
    g.fillStyle = "rgba(20,20,20,.55)";
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const a = grid[y][x].z;
        if (x + 1 < TW && grid[y][x + 1].z !== a) g.fillRect(x * 16 + 15, y * 16, 2, 16);
        if (y + 1 < TH && grid[y + 1][x].z !== a) g.fillRect(x * 16, y * 16 + 15, 16, 2);
      }
    }
    // 城镇房屋
    for (const z of zones) {
      if (!z.isCity) continue;
      for (let i = 0; i < 6; i++) {
        const hx = (z.cx + ((rndStable(z.id * 31 + i) * 8) | 0) - 4) * 16;
        const hy = (z.cy + ((rndStable(z.id * 57 + i) * 6) | 0) - 3) * 16;
        drawHouse(g, hx, hy, i % 2 === 0);
      }
    }
  }

  function rndStable(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawHouse(g, x, y, brick) {
    g.fillStyle = brick ? "#9c5a50" : "#a8834f";
    g.fillRect(x, y + 6, 16, 10);
    g.fillStyle = "#6e6e6e";
    g.beginPath();
    g.moveTo(x - 2, y + 7); g.lineTo(x + 8, y - 2); g.lineTo(x + 18, y + 7);
    g.closePath(); g.fill();
    g.fillStyle = "#3a2a1a";
    g.fillRect(x + 6, y + 10, 4, 6);
    g.fillStyle = "#f0e060";
    g.fillRect(x + 2, y + 9, 3, 3); g.fillRect(x + 11, y + 9, 3, 3);
  }

  /* ---------- 初始化画布 ---------- */
  function attach(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d");
    resize();
    window.addEventListener("resize", resize);

    canvas.addEventListener("mousemove", e => {
      const z = zoneAt(e);
      if (z !== hoverZone) { hoverZone = z; }
    });
    canvas.addEventListener("mouseleave", () => hoverZone = -1);
  }

  function resize() {
    if (!canvas) return;
    const r = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(320, r.width);
    canvas.height = Math.max(240, r.height);
  }

  function viewTransform() {
    // 把 TW*16 x TH*16 的世界铺进画布，保持比例，居中
    const sw = canvas.width / (TW * 16), sh = canvas.height / (TH * 16);
    const s = Math.min(sw, sh);
    const ox = (canvas.width - TW * 16 * s) / 2;
    const oy = (canvas.height - TH * 16 * s) / 2;
    return { s, ox, oy };
  }

  function zoneAt(e) {
    const rect = canvas.getBoundingClientRect();
    const { s, ox, oy } = viewTransform();
    const wx = (e.clientX - rect.left - ox) / s / 16;
    const wy = (e.clientY - rect.top - oy) / s / 16;
    const x = wx | 0, y = wy | 0;
    if (x < 0 || y < 0 || x >= TW || y >= TH) return -1;
    return grid[y][x].z;
  }

  /* ---------- 特效 ---------- */
  function addEffect(zoneId, type) {
    const z = zones[zoneId];
    effects.push({ x: z.cx * 16, y: z.cy * 16, type, ttl: 1.2, max: 1.2 });
  }

  /* ---------- 渲染 ---------- */
  function render(state, time) {
    if (!ctx || !terrainLayer) return;
    const { s, ox, oy } = viewTransform();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#0d140d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    ctx.drawImage(terrainLayer, 0, 0);

    const T = time / 1000;

    // 悬停 & 选中高亮
    for (const [id, alpha] of [[hoverZone, 0.10], [state.selectedZone, 0.16 + Math.sin(T * 5) * 0.05]]) {
      if (id == null || id < 0) continue;
      const z = zones[id];
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      for (const [tx, ty] of z.tiles) ctx.fillRect(tx * 16, ty * 16, 16, 16);
    }

    // 每个区域：单位与标注
    for (const z of zones) {
      const px = z.cx * 16, py = z.cy * 16;

      // 叛军（苦力怕小人）
      const showIns = z.intel || state.globalIntel;
      if (z.insurgents > 0) {
        const n = Math.min(7, Math.ceil(z.insurgents / 5));
        for (let i = 0; i < n; i++) {
          const ang = i * 2.39996 + z.id;
          const rr = 22 + (i % 3) * 14;
          const ex = px + Math.cos(ang) * rr;
          const ey = py + Math.sin(ang) * rr * 0.6 + Math.sin(T * 3 + i) * 2;
          if (showIns) {
            ctx.drawImage(TEX.get("creeper"), ex - 6, ey - 6, 12, 12);
          } else if ((i + ((T * 0.7) | 0)) % 3 === 0) {
            ctx.fillStyle = "rgba(255,60,60,.85)";
            ctx.font = "bold 12px monospace";
            ctx.fillText("?", ex, ey);
          }
        }
      }

      // 卫队（傀儡）
      z.garrison.forEach((u, i) => {
        const gx = px - 24 + i * 16;
        const gy = py + 14 + Math.sin(T * 2 + i * 2) * 1.5;
        ctx.drawImage(TEX.get("golem"), gx, gy, 13, 13);
        // 血条
        ctx.fillStyle = "#300";
        ctx.fillRect(gx, gy - 3, 13, 2);
        ctx.fillStyle = "#e33";
        ctx.fillRect(gx, gy - 3, 13 * Math.max(0, u.hp / 10), 2);
      });

      // 被袭击闪烁
      if (z.attackedFlash > 0) {
        ctx.fillStyle = `rgba(255,40,40,${z.attackedFlash * 0.3})`;
        for (const [tx, ty] of z.tiles) ctx.fillRect(tx * 16, ty * 16, 16, 16);
      }

      // 名牌 + 稳定条
      const nw = 64;
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.fillRect(px - nw / 2, py - 26, nw, 20);
      ctx.font = "9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = z.id === state.hqZone ? "#ffe97a" : "#fff";
      ctx.fillText((z.id === state.hqZone ? "★" : "") + z.name, px, py - 17);

      // 稳定进度条（经验条风格）
      ctx.fillStyle = "#222";
      ctx.fillRect(px - nw / 2 + 3, py - 12, nw - 6, 4);
      const stabW = (nw - 6) * Math.min(1, z.stab / 100);
      ctx.fillStyle = z.stab >= 100 ? "#4dd94d" : (z.insurgents > 0 ? "#d9a04d" : "#80d940");
      ctx.fillRect(px - nw / 2 + 3, py - 12, stabW, 4);
      if (z.stab >= 100) {
        ctx.fillStyle = "#b8ffb8";
        ctx.font = "8px sans-serif";
        ctx.fillText("✓", px + nw / 2 - 2, py - 18);
      }

      // 重点稳定标记
      if (z.focus) {
        ctx.drawImage(TEX.get("flagGreen"), px + nw / 2 - 10, py - 38, 12, 12);
      }
    }

    // 特效
    for (const fx of effects) {
      const p = 1 - fx.ttl / fx.max;
      if (fx.type === "boom") {
        ctx.strokeStyle = `rgba(255,${160 - p * 120},40,${1 - p})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, 8 + p * 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255,200,80,${(1 - p) * 0.5})`;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, 6 + p * 30, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.type === "heal") {
        ctx.fillStyle = `rgba(120,255,120,${1 - p})`;
        ctx.font = "bold 14px sans-serif";
        ctx.fillText("+", fx.x, fx.y - p * 26);
      } else if (fx.type === "deploy") {
        ctx.strokeStyle = `rgba(160,200,255,${1 - p})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(fx.x - 20 - p * 8, fx.y - 20 - p * 8, 40 + p * 16, 40 + p * 16);
      }
    }
    effects = effects.filter(f => (f.ttl -= 1 / 60) > 0);

    // 夜色（傍晚时分渐暗）
    const dayFrac = state.dayFrac || 0;
    if (dayFrac > 0.72) {
      const nn = Math.min(0.45, (dayFrac - 0.72) / 0.28 * 0.45);
      ctx.fillStyle = `rgba(8,10,40,${nn})`;
      ctx.fillRect(0, 0, TW * 16, TH * 16);
    }

    ctx.restore();

    // 画布边框
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 4;
    ctx.strokeRect(ox, oy, TW * 16 * s, TH * 16 * s);
  }

  return {
    generate, attach, render, zoneAt, addEffect, resize,
    get zones() { return zones; },
    get hover() { return hoverZone; },
  };
})();
