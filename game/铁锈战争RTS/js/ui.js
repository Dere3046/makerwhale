/* ============================================================
   ui.js — 渲染 / 输入 / 指令面板 / 小地图 (window.UI)
   ============================================================ */
(function () {
  "use strict";
  const { TILE, M } = window.Engine;

  const UI = {
    canvas: null, ctx: null, mm: null, mmctx: null,
    cam: null,
    selected: [],
    groups: {},          // 编队
    keys: {},            // 按下的键
    mouse: { x: 0, y: 0, down: false, wx: 0, wy: 0 },
    dragStart: null,
    dragging: false,
    placement: null,     // {type}
    attackMovePending: false,
    hotkeyMap: {},
    lastSelSig: "",
    terrainCanvas: null,
    fogCanvas: null, fogCtx: null,

    init() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.mm = document.getElementById("minimap-canvas");
      this.mmctx = this.mm.getContext("2d");
      this.cam = new window.Engine.Camera();
      this.resize();
      window.addEventListener("resize", () => this.resize());
      this._bindInput();
    },

    resize() {
      const dpr = 1;
      this.canvas.width = window.innerWidth * dpr;
      this.canvas.height = window.innerHeight * dpr;
      this.cam.setViewport(this.canvas.width, this.canvas.height);
    },

    onNewGame() {
      const G = window.game;
      this.cam.setWorld(G.worldW, G.worldH);
      // 定位到玩家基地
      const cc = G._playerCC;
      if (cc) this.cam.centerOn(cc.x, cc.y);
      this._buildTerrain();
      this.fogCanvas = document.createElement("canvas");
      this.fogCanvas.width = G.cols; this.fogCanvas.height = G.rows;
      this.fogCtx = this.fogCanvas.getContext("2d");
      this.selected = [];
      this.groups = {};
      this.placement = null;
      window.game.updateFog();
      this._updateFogCanvas();
      this.rebuildCommandGrid();
    },

    /* ---------- 地形预渲染 ---------- */
    _buildTerrain() {
      const G = window.game;
      const c = document.createElement("canvas");
      c.width = G.worldW; c.height = G.worldH;
      const x = c.getContext("2d");
      for (let ty = 0; ty < G.rows; ty++) {
        for (let tx = 0; tx < G.cols; tx++) {
          const t = G.grid.terrain[G.grid.idx(tx, ty)];
          const px = tx * TILE, py = ty * TILE;
          let base;
          if (t === 1) base = ((tx + ty) & 1) ? "#274b63" : "#2b5069";       // 水
          else if (t === 2) base = ((tx + ty) & 1) ? "#4a4640" : "#565048";  // 山
          else base = ((tx + ty) & 1) ? "#243b28" : "#28402c";               // 草
          x.fillStyle = base;
          x.fillRect(px, py, TILE, TILE);
        }
      }
      // 山岩纹理
      x.fillStyle = "rgba(0,0,0,.18)";
      for (let ty = 0; ty < G.rows; ty++)
        for (let tx = 0; tx < G.cols; tx++)
          if (G.grid.terrain[G.grid.idx(tx, ty)] === 2) {
            x.beginPath();
            x.arc(tx * TILE + TILE / 2, ty * TILE + TILE / 2, TILE * 0.32, 0, 7);
            x.fill();
          }
      // 矿点
      for (const o of G.oreNodes) {
        const cx = (o.tx + 1) * TILE, cy = (o.ty + 1) * TILE;
        x.fillStyle = "#c9a24a";
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          x.beginPath();
          x.arc(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 4, 0, 7);
          x.fill();
        }
        x.fillStyle = "#e0be6a";
        x.font = "16px serif"; x.textAlign = "center"; x.textBaseline = "middle";
        x.fillText("◈", cx, cy);
      }
      this.terrainCanvas = c;
    },

    _updateFogCanvas() {
      const G = window.game;
      if (!G.fogEnabled) return;
      const img = this.fogCtx.createImageData(G.cols, G.rows);
      for (let i = 0; i < G.cols * G.rows; i++) {
        let a;
        if (G.vis[i]) a = 0;
        else if (G.explored[i]) a = 130;
        else a = 235;
        img.data[i * 4] = 0; img.data[i * 4 + 1] = 0; img.data[i * 4 + 2] = 0;
        img.data[i * 4 + 3] = a;
      }
      this.fogCtx.putImageData(img, 0, 0);
    },

    /* ================= 渲染 ================= */
    render() {
      const G = window.game, ctx = this.ctx, cam = this.cam;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#0a0e11";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      ctx.save();
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      // 地形
      if (this.terrainCanvas) ctx.drawImage(this.terrainCanvas, 0, 0);

      // 建造预览
      if (this.placement) this._drawGhost(ctx);

      // 实体 (受迷雾影响)
      const vb = this._viewBounds();
      for (const b of G.buildings) {
        if (b.team !== 0 && !G.isVisible(b.x, b.y)) continue;
        if (!this._inView(b, vb)) continue;
        b.draw(ctx);
        this._drawRange(ctx, b);
      }
      for (const u of G.units) {
        if (u.team !== 0 && !G.isVisible(u.x, u.y)) continue;
        if (!this._inView(u, vb)) continue;
        u.draw(ctx);
        this._drawRange(ctx, u);
      }
      // 移动指示线
      if (this.selected.length) this._drawOrders(ctx);

      // 投射物
      for (const p of G.projectiles) {
        if (p.team !== 0 && !G.isVisible(p.x, p.y)) continue;
        p.draw(ctx);
      }
      // 特效
      for (const f of G.fx) this._drawFx(ctx, f);

      // 迷雾
      if (G.fogEnabled && this.fogCanvas) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(this.fogCanvas, 0, 0, G.cols, G.rows, 0, 0, G.worldW, G.worldH);
        ctx.restore();
      }

      ctx.restore();

      // 攻击移动光标提示
      if (this.attackMovePending) {
        ctx.strokeStyle = "#e5533c"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.mouse.x, this.mouse.y, 12, 0, 7); ctx.stroke();
      }

      this._renderMinimap();
      this._updateHud();
    },

    _viewBounds() {
      const c = this.cam, m = 80;
      return { x0: c.x - m, y0: c.y - m, x1: c.x + this.canvas.width / c.zoom + m, y1: c.y + this.canvas.height / c.zoom + m };
    },
    _inView(e, vb) { return e.x >= vb.x0 && e.x <= vb.x1 && e.y >= vb.y0 && e.y <= vb.y1; },

    _drawRange(ctx, e) {
      if (!e.selected) return;
      const w = e.def.weapon;
      if (!w) return;
      ctx.save();
      ctx.strokeStyle = "rgba(229,83,60,.28)"; ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(e.x, e.y, w.range, 0, 7); ctx.stroke();
      ctx.restore();
    },

    _drawOrders(ctx) {
      ctx.save();
      ctx.strokeStyle = "rgba(127,255,207,.5)"; ctx.lineWidth = 1;
      for (const u of this.selected) {
        if (!u.isUnit) continue;
        let px = u.x, py = u.y;
        const drawTo = (x, y, col) => {
          ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
          px = x; py = y;
        };
        if (u.goal) drawTo(u.goal.x, u.goal.y, "rgba(127,255,207,.5)");
        if (u.target && !u.target.dead) drawTo(u.target.x, u.target.y, "rgba(229,83,60,.6)");
        for (const q of u.queue) if (q.opts && q.opts.x != null) drawTo(q.opts.x, q.opts.y, "rgba(127,255,207,.35)");
      }
      ctx.restore();
    },

    _drawGhost(ctx) {
      const G = window.game, d = DATA.BUILDINGS[this.placement.type];
      const p = this._placeTile();
      const ok = G.canPlace(this.placement.type, p.tx, p.ty, 0) && G.canAfford(0, d.cost);
      const px = p.tx * TILE, py = p.ty * TILE, w = d.w * TILE, h = d.h * TILE;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = ok ? "#6fd3c7" : "#e5533c";
      ctx.fillRect(px, py, w, h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ok ? "#7fffcf" : "#e5533c"; ctx.lineWidth = 2;
      ctx.strokeRect(px, py, w, h);
      // 范围
      if (d.weapon) {
        ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(px + w / 2, py + h / 2, d.weapon.range, 0, 7); ctx.stroke();
      }
      ctx.restore();
    },

    _drawFx(ctx, f) {
      const k = f.t / f.mt;
      if (f.type === "explosion") {
        const r = f.r * (1.2 - k * 0.6);
        ctx.save();
        ctx.globalAlpha = k;
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
        grad.addColorStop(0, "#fff2b0"); grad.addColorStop(0.4, "#ff8a3c");
        grad.addColorStop(1, "rgba(120,40,10,0)");
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 7); ctx.fill();
        ctx.restore();
      } else if (f.type === "spark") {
        ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = "#ffe08a";
        ctx.beginPath(); ctx.arc(f.x, f.y, 3 * k + 1, 0, 7); ctx.fill(); ctx.restore();
      } else if (f.type === "muzzle") {
        ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = "#fff4c0";
        ctx.beginPath(); ctx.arc(f.x, f.y, 4 * k + 1, 0, 7); ctx.fill(); ctx.restore();
      }
    },

    /* ================= 小地图 ================= */
    _renderMinimap() {
      const G = window.game, c = this.mmctx, W = this.mm.width, H = this.mm.height;
      const sx = W / G.worldW, sy = H / G.worldH;
      c.fillStyle = "#0d1417"; c.fillRect(0, 0, W, H);
      // 地形缩略 (每隔取样)
      const step = 2;
      for (let ty = 0; ty < G.rows; ty += step)
        for (let tx = 0; tx < G.cols; tx += step) {
          const i = G.grid.idx(tx, ty);
          if (G.fogEnabled && !G.explored[i]) continue;
          const t = G.grid.terrain[i];
          c.fillStyle = t === 1 ? "#274b63" : t === 2 ? "#4a4640" : "#243b28";
          c.fillRect(tx * TILE * sx, ty * TILE * sy, TILE * sx * step + 1, TILE * sy * step + 1);
        }
      // 矿点
      c.fillStyle = "#c9a24a";
      for (const o of G.oreNodes) c.fillRect((o.tx + 1) * TILE * sx - 1, (o.ty + 1) * TILE * sy - 1, 3, 3);
      // 实体
      for (const b of G.buildings) {
        if (b.team !== 0 && G.fogEnabled && !G.isVisible(b.x, b.y)) continue;
        c.fillStyle = window.TEAM_COLOR[b.team];
        c.fillRect(b.x * sx - 2, b.y * sy - 2, 4, 4);
      }
      for (const u of G.units) {
        if (u.team !== 0 && G.fogEnabled && !G.isVisible(u.x, u.y)) continue;
        c.fillStyle = window.TEAM_COLOR[u.team];
        c.fillRect(u.x * sx - 1, u.y * sy - 1, 2, 2);
      }
      // 迷雾遮罩
      if (G.fogEnabled) {
        c.save(); c.globalAlpha = 0.45; c.fillStyle = "#000";
        for (let ty = 0; ty < G.rows; ty += step)
          for (let tx = 0; tx < G.cols; tx += step) {
            const i = G.grid.idx(tx, ty);
            if (!G.vis[i]) c.fillRect(tx * TILE * sx, ty * TILE * sy, TILE * sx * step + 1, TILE * sy * step + 1);
          }
        c.restore();
      }
      // 视野框
      const cam = this.cam;
      c.strokeStyle = "#7fffcf"; c.lineWidth = 1;
      c.strokeRect(cam.x * sx, cam.y * sy, (this.canvas.width / cam.zoom) * sx, (this.canvas.height / cam.zoom) * sy);
    },

    /* ================= HUD ================= */
    _updateHud() {
      const G = window.game;
      document.getElementById("credits-val").textContent = Math.floor(G.credits[0]);
      document.getElementById("income-val").textContent = G.income[0];
      const cnt = G.counts(0);
      document.getElementById("units-val").textContent = cnt.u;
      const sec = Math.floor(G.tick / 60);
      document.getElementById("game-clock").textContent =
        String((sec / 60) | 0).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
      this._updateSelectionPanel();
      if (G.tick % 8 === 0) this._refreshGridDynamic();
    },

    _updateSelectionPanel() {
      const nameEl = document.getElementById("sel-name");
      const statsEl = document.getElementById("sel-stats");
      const hpEl = document.getElementById("sel-hpbar");
      const portEl = document.getElementById("sel-portrait");
      const sel = this.selected.filter(e => !e.dead);
      this.selected = sel;
      if (!sel.length) {
        nameEl.textContent = "未选择单位";
        statsEl.innerHTML = ""; hpEl.style.width = "0%"; portEl.textContent = "";
        return;
      }
      if (sel.length === 1) {
        const e = sel[0], d = e.def;
        nameEl.textContent = d.name;
        portEl.style.fontSize = "40px"; portEl.textContent = d.icon;
        let s = `生命 ${Math.ceil(e.hp)}/${e.maxHp}　护甲 ${d.armor}<br>`;
        if (d.weapon) s += `攻击 ${d.weapon.damage}　射程 ${d.weapon.range}<br>`;
        if (d.income) s += `产出 ${d.income}/s<br>`;
        s += `<span style="color:#8fa2a9">${d.desc || ""}</span>`;
        statsEl.innerHTML = s;
        hpEl.style.width = M.clamp(e.hp / e.maxHp * 100, 0, 100) + "%";
      } else {
        nameEl.textContent = `已选择 ${sel.length} 个单位`;
        portEl.style.fontSize = "26px"; portEl.textContent = "⬡";
        const kinds = {};
        for (const e of sel) kinds[e.def.name] = (kinds[e.def.name] || 0) + 1;
        statsEl.innerHTML = Object.entries(kinds).map(([k, v]) => `${k} ×${v}`).join("　");
        const avg = sel.reduce((a, e) => a + e.hp / e.maxHp, 0) / sel.length;
        hpEl.style.width = avg * 100 + "%";
      }
    },

    /* ================= 指令面板 ================= */
    _selSig() {
      const sel = this.selected.filter(e => !e.dead);
      if (!sel.length) return "none";
      const types = [...new Set(sel.map(e => e.type))].sort().join(",");
      return types + "|" + (sel.length === 1 && sel[0].isBuilding ? "B" + sel[0].id : "");
    },
    rebuildCommandGrid() {
      const grid = document.getElementById("command-grid");
      grid.innerHTML = "";
      this.hotkeyMap = {};
      const sel = this.selected.filter(e => !e.dead && e.team === 0);
      if (!sel.length) return;

      const builders = sel.filter(e => e.isUnit && e.def.isBuilder);
      const singleBuilding = sel.length === 1 && sel[0].isBuilding ? sel[0] : null;
      const combat = sel.filter(e => e.isUnit && e.def.weapon);

      const addBtn = (opt) => {
        const b = document.createElement("div");
        b.className = "cmd-btn" + (opt.disabled ? " disabled" : "");
        b.innerHTML =
          `<span class="cmd-icon">${opt.icon}</span><span class="cmd-label">${opt.label}</span>` +
          (opt.key ? `<span class="cmd-key">${opt.key}</span>` : "") +
          (opt.cost != null ? `<span class="cmd-cost">${opt.cost}</span>` : "") +
          (opt.count ? `<span class="cmd-count">${opt.count}</span>` : "");
        b.title = opt.title || "";
        b.onclick = (e) => { e.stopPropagation(); if (!opt.disabled) opt.action(); };
        if (opt.key) this.hotkeyMap[opt.key.toLowerCase()] = () => { if (!opt.disabled) opt.action(); };
        grid.appendChild(b);
        opt._el = b;
        return b;
      };

      if (singleBuilding && singleBuilding.def.produces && !singleBuilding.isSite) {
        // 生产建筑
        for (const ut of singleBuilding.def.produces) {
          const d = DATA.UNITS[ut];
          addBtn({
            icon: d.icon, label: d.name, key: d.hotkey, cost: d.cost,
            title: d.desc, dataType: ut, kind: "produce", building: singleBuilding,
            action: () => { if (!singleBuilding.enqueue(ut)) this.toast("金币不足"); this._refreshGridDynamic(); },
          });
        }
        addBtn({
          icon: "🚩", label: "集结点", key: "P", kind: "rally",
          title: "右键地图设置集结点",
          action: () => this.toast("右键点击地图设置集结点"),
        });
        addBtn({
          icon: "✖", label: "取消", kind: "cancel",
          action: () => { singleBuilding.cancelLast(); this._refreshGridDynamic(); },
        });
      } else if (builders.length) {
        // 工程师建造菜单
        for (const bt of DATA.BUILDER_MENU) {
          const d = DATA.BUILDINGS[bt];
          addBtn({
            icon: d.icon, label: d.name, key: d.hotkey, cost: d.cost,
            title: d.desc, dataType: bt, kind: "build",
            action: () => this.enterPlacement(bt),
          });
        }
        this._addCommonCmds(addBtn, sel);
      } else if (combat.length) {
        this._addCommonCmds(addBtn, sel);
      }
    },
    _addCommonCmds(addBtn, sel) {
      addBtn({ icon: "🛑", label: "停止", key: "S", action: () => { for (const e of sel) if (e.stop) e.stop(); } });
      const hasWeapon = sel.some(e => e.def.weapon);
      if (hasWeapon) {
        addBtn({ icon: "⚔", label: "攻击移动", key: "F", title: "点击目标地点", action: () => { this.attackMovePending = true; this.placement = null; } });
        addBtn({ icon: "⛨", label: "原地防守", key: "O", action: () => { for (const e of sel) if (e.issue) e.issue("hold", {}); } });
      }
      addBtn({ icon: "💀", label: "自毁", action: () => { for (const e of sel) if (e.isUnit) e.die(); this.selected = []; this.rebuildCommandGrid(); } });
    },
    _refreshGridDynamic() {
      const sig = this._selSig();
      if (sig !== this.lastSelSig) { this.lastSelSig = sig; this.rebuildCommandGrid(); return; }
      // 更新可用性与队列计数
      const G = window.game;
      const grid = document.getElementById("command-grid");
      const singleBuilding = this.selected.length === 1 && this.selected[0].isBuilding ? this.selected[0] : null;
      for (const el of grid.children) {
        const costEl = el.querySelector(".cmd-cost");
        if (costEl) {
          const cost = parseInt(costEl.textContent, 10);
          if (!isNaN(cost)) el.classList.toggle("disabled", !G.canAfford(0, cost));
        }
      }
      if (singleBuilding && singleBuilding.queue) {
        const cnt = {};
        for (const q of singleBuilding.queue) cnt[q.type] = (cnt[q.type] || 0) + 1;
        // 依据顺序匹配
        let idx = 0;
        for (const ut of (singleBuilding.def.produces || [])) {
          const el = grid.children[idx++];
          if (!el) break;
          let cc = el.querySelector(".cmd-count");
          const n = cnt[ut] || 0;
          if (n) {
            if (!cc) { cc = document.createElement("span"); cc.className = "cmd-count"; el.appendChild(cc); }
            cc.textContent = n;
          } else if (cc) cc.remove();
        }
      }
    },

    enterPlacement(type) {
      this.placement = { type };
      this.attackMovePending = false;
    },

    /* ================= 坐标 / 拾取 ================= */
    _placeTile() {
      const d = DATA.BUILDINGS[this.placement.type];
      const w = this.cam.screenToWorld(this.mouse.x, this.mouse.y);
      const tx = Math.floor(w.x / TILE - d.w / 2 + 0.5);
      const ty = Math.floor(w.y / TILE - d.h / 2 + 0.5);
      return { tx, ty };
    },
    entityAt(wx, wy, teamFilter) {
      const G = window.game;
      let best = null, bd = Infinity;
      for (const u of G.units) {
        if (u.dead) continue;
        if (teamFilter != null && u.team !== teamFilter) continue;
        if (u.team !== 0 && !G.isVisible(u.x, u.y)) continue;
        const yy = u.move === "air" ? u.y - (u.def.altitude || 60) * 0.5 : u.y;
        const d = M.dist(wx, wy, u.x, yy);
        if (d <= u.radius + 6 && d < bd) { bd = d; best = u; }
      }
      if (best) return best;
      for (const b of G.buildings) {
        if (b.dead) continue;
        if (teamFilter != null && b.team !== teamFilter) continue;
        if (b.team !== 0 && !G.isVisible(b.x, b.y)) continue;
        if (wx >= b.tx * TILE && wx < (b.tx + b.w) * TILE && wy >= b.ty * TILE && wy < (b.ty + b.h) * TILE)
          return b;
      }
      return null;
    },

    /* ================= 输入绑定 ================= */
    _bindInput() {
      const cv = this.canvas;
      cv.addEventListener("contextmenu", e => e.preventDefault());
      cv.addEventListener("mousedown", e => this._onMouseDown(e));
      window.addEventListener("mousemove", e => this._onMouseMove(e));
      window.addEventListener("mouseup", e => this._onMouseUp(e));
      cv.addEventListener("wheel", e => this._onWheel(e), { passive: false });
      window.addEventListener("keydown", e => this._onKeyDown(e));
      window.addEventListener("keyup", e => { this.keys[e.key.toLowerCase()] = false; });
      // 小地图
      this.mm.addEventListener("mousedown", e => this._onMinimap(e));
      this.mm.addEventListener("mousemove", e => { if (e.buttons & 1) this._onMinimap(e); });
    },

    _onMinimap(e) {
      const G = window.game, r = this.mm.getBoundingClientRect();
      const wx = (e.clientX - r.left) / this.mm.width * G.worldW;
      const wy = (e.clientY - r.top) / this.mm.height * G.worldH;
      this.cam.centerOn(wx, wy);
    },

    _onMouseDown(e) {
      if (e.button === 0) {
        // 左键
        if (this.placement) { this._doPlace(e.shiftKey); return; }
        if (this.attackMovePending) { this._doAttackMove(); this.attackMovePending = false; return; }
        this.dragStart = { x: e.clientX, y: e.clientY };
        this.dragging = false;
        this.mouse.down = true;
      } else if (e.button === 2) {
        // 右键指令
        if (this.placement) { this.placement = null; return; }
        if (this.attackMovePending) { this.attackMovePending = false; return; }
        this._doRightClick(e.shiftKey);
      }
    },
    _onMouseMove(e) {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      const w = this.cam.screenToWorld(this.mouse.x, this.mouse.y);
      this.mouse.wx = w.x; this.mouse.wy = w.y;
      if (this.mouse.down && this.dragStart) {
        const dx = e.clientX - this.dragStart.x, dy = e.clientY - this.dragStart.y;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) this.dragging = true;
        if (this.dragging) {
          const box = document.getElementById("selection-box");
          box.style.display = "block";
          box.style.left = Math.min(e.clientX, this.dragStart.x) + "px";
          box.style.top = Math.min(e.clientY, this.dragStart.y) + "px";
          box.style.width = Math.abs(dx) + "px";
          box.style.height = Math.abs(dy) + "px";
        }
      }
    },
    _onMouseUp(e) {
      if (e.button !== 0) return;
      this.mouse.down = false;
      document.getElementById("selection-box").style.display = "none";
      if (!this.dragStart) return;
      if (this.dragging) this._boxSelect(e.shiftKey);
      else this._clickSelect(e.shiftKey);
      this.dragStart = null; this.dragging = false;
    },
    _onWheel(e) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      this.cam.setZoom(this.cam.zoom * factor, this.mouse.x, this.mouse.y);
    },
    _onKeyDown(e) {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === "escape") { this.placement = null; this.attackMovePending = false; this._clearSelection(); return; }
      if (k === " ") { e.preventDefault(); window.MAIN.togglePause(); return; }
      if (k === "delete") { for (const u of this.selected) if (u.isUnit) u.die(); this._clearSelection(); return; }
      // 编队
      if (/^[0-9]$/.test(k)) {
        if (e.ctrlKey) { this.groups[k] = this.selected.filter(x => !x.dead && x.team === 0); this.toast("编队 " + k); }
        else { const g = (this.groups[k] || []).filter(x => !x.dead); this._setSelection(g); }
        return;
      }
      // 相机键不作指令
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) return;
      // 指令热键
      if (this.hotkeyMap[k] && !e.ctrlKey) { e.preventDefault(); this.hotkeyMap[k](); }
    },

    /* ================= 选择 ================= */
    _clickSelect(add) {
      const ent = this.entityAt(this.mouse.wx, this.mouse.wy);
      if (!ent) { if (!add) this._clearSelection(); return; }
      if (ent.team === 0) {
        if (add) this._toggleSel(ent); else this._setSelection([ent]);
      } else {
        // 选中敌方仅查看
        this._setSelection([ent]);
      }
    },
    _boxSelect(add) {
      const G = window.game;
      const r = this.canvas.getBoundingClientRect();
      const p0 = this.cam.screenToWorld(Math.min(this.dragStart.x - r.left, this.mouse.x), Math.min(this.dragStart.y - r.top, this.mouse.y));
      const p1 = this.cam.screenToWorld(Math.max(this.dragStart.x - r.left, this.mouse.x), Math.max(this.dragStart.y - r.top, this.mouse.y));
      const inBox = (e) => e.x >= p0.x && e.x <= p1.x && e.y >= p0.y && e.y <= p1.y;
      let picked = G.units.filter(u => !u.dead && u.team === 0 && inBox(u));
      if (!picked.length) {
        // 框到建筑
        const b = G.buildings.filter(bb => !bb.dead && bb.team === 0 && inBox(bb));
        if (b.length) picked = [b[0]];
      }
      if (!picked.length) { if (!add) this._clearSelection(); return; }
      if (add) { const set = new Set(this.selected); picked.forEach(p => set.add(p)); this._setSelection([...set]); }
      else this._setSelection(picked);
    },
    _setSelection(list) {
      this._clearSelection();
      this.selected = list;
      for (const e of list) e.selected = true;
      this.lastSelSig = "";
      this.rebuildCommandGrid();
    },
    _toggleSel(ent) {
      const i = this.selected.indexOf(ent);
      if (i >= 0) { ent.selected = false; this.selected.splice(i, 1); }
      else { ent.selected = true; this.selected.push(ent); }
      this.lastSelSig = "";
      this.rebuildCommandGrid();
    },
    _clearSelection() {
      for (const e of this.selected) e.selected = false;
      this.selected = [];
      this.lastSelSig = "";
      this.rebuildCommandGrid();
    },

    /* ================= 指令 ================= */
    _doPlace(shift) {
      const G = window.game, p = this._placeTile();
      const builders = this.selected.filter(e => e.isUnit && e.def.isBuilder);
      const b = G.placeBuilding(this.placement.type, p.tx, p.ty, 0, builders);
      if (!b) { this.toast("无法在此建造"); return; }
      if (!shift) this.placement = null;
    },
    _doAttackMove() {
      const units = this.selected.filter(e => e.isUnit);
      const pts = this._formation(this.mouse.wx, this.mouse.wy, units.length);
      units.forEach((u, i) => u.issue("attackmove", pts[i]));
    },
    _doRightClick(shift) {
      const G = window.game;
      const units = this.selected.filter(e => e.isUnit && !e.dead);
      // 建筑设集结点
      if (!units.length && this.selected.length === 1 && this.selected[0].isBuilding) {
        this.selected[0].rally = { x: this.mouse.wx, y: this.mouse.wy };
        this.toast("集结点已设置");
        return;
      }
      if (!units.length) return;
      const tgt = this.entityAt(this.mouse.wx, this.mouse.wy);
      if (tgt && tgt.team !== 0 && !tgt.dead) {
        for (const u of units) if (u.def.weapon) u.issue("attack", { target: tgt }, shift); else u.issue("move", { x: tgt.x, y: tgt.y }, shift);
        this._ping(tgt.x, tgt.y, "#e5533c");
        return;
      }
      if (tgt && tgt.team === 0 && tgt.isBuilding && tgt.hp < tgt.maxHp) {
        // 工程师修理
        const builders = units.filter(u => u.def.isBuilder);
        const rest = units.filter(u => !u.def.isBuilder);
        for (const u of builders) u.issue("repair", { target: tgt }, shift);
        this._moveGroup(rest, this.mouse.wx, this.mouse.wy, shift);
        if (builders.length) this._ping(tgt.x, tgt.y, "#6fd3c7");
        return;
      }
      if (tgt && tgt.team === 0 && tgt.isBuilding && tgt.isSite) {
        for (const u of units) if (u.def.isBuilder) u.issue("build", { building: tgt }, shift);
        return;
      }
      // 普通移动
      this._moveGroup(units, this.mouse.wx, this.mouse.wy, shift);
      this._ping(this.mouse.wx, this.mouse.wy, "#7fffcf");
    },
    _moveGroup(units, x, y, shift) {
      if (!units.length) return;
      const pts = this._formation(x, y, units.length);
      units.forEach((u, i) => u.issue("move", pts[i], shift));
    },
    _formation(cx, cy, n) {
      if (n <= 1) return [{ x: cx, y: cy }];
      const pts = [];
      const cols = Math.ceil(Math.sqrt(n));
      const gap = 30;
      let i = 0;
      for (let row = 0; i < n; row++)
        for (let col = 0; col < cols && i < n; col++, i++)
          pts.push({ x: cx + (col - (cols - 1) / 2) * gap, y: cy + (row) * gap });
      return pts;
    },
    _ping(x, y, color) { window.game.fx.push({ x, y, t: 14, mt: 14, type: "spark", color }); },

    /* ================= 相机更新 (每帧) ================= */
    updateCamera() {
      const spd = 14 / this.cam.zoom;
      let dx = 0, dy = 0;
      if (this.keys["a"] || this.keys["arrowleft"]) dx -= spd;
      if (this.keys["d"] || this.keys["arrowright"]) dx += spd;
      if (this.keys["w"] || this.keys["arrowup"]) dy -= spd;
      if (this.keys["s"] || this.keys["arrowdown"]) dy += spd;
      // 边缘滚动 (避开顶栏/底栏/小地图)
      const edge = 12;
      const overPanel = this.mouse.y < 40 ||
        this.mouse.y > this.canvas.height - 152 ||
        (this.mouse.x > this.canvas.width - 220 && this.mouse.y > this.canvas.height - 330);
      if (!overPanel) {
        if (this.mouse.x < edge) dx -= spd;
        else if (this.mouse.x > this.canvas.width - edge) dx += spd;
        if (this.mouse.y < edge && this.mouse.y > 0) dy -= spd;
        else if (this.mouse.y > this.canvas.height - edge) dy += spd;
      }
      if (dx || dy) this.cam.pan(dx, dy);
    },

    toast(msg) {
      const t = document.getElementById("toast");
      t.textContent = msg; t.classList.add("show");
      clearTimeout(this._toastT);
      this._toastT = setTimeout(() => t.classList.remove("show"), 1500);
    },
    showEnd(win) {
      const el = document.getElementById("endscreen");
      const title = document.getElementById("end-title");
      title.textContent = win ? "胜利" : "失败";
      title.className = win ? "win" : "lose";
      document.getElementById("end-sub").textContent = win ?
        "敌方基地已被摧毁！" : "你的基地被摧毁了……";
      el.style.display = "flex";
    },

    onFogUpdated() { this._updateFogCanvas(); },
  };

  window.UI = UI;
})();
