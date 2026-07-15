/* ============================================================
   engine.js — 数学工具 / 摄像机 / 常量
   全局: Engine
   ============================================================ */
(function () {
  "use strict";

  const TILE = 24; // 每格像素

  const M = {
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
    dist2: (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; },
    angle: (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax),
    rand: (a, b) => a + Math.random() * (b - a),
    randInt: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    chance: (p) => Math.random() < p,
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    // 角度插值，处理环绕
    turnTo: (cur, target, maxStep) => {
      let d = target - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) <= maxStep) return target;
      return cur + Math.sign(d) * maxStep;
    },
    normAngle: (a) => {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    },
  };

  // 摄像机
  class Camera {
    constructor() {
      this.x = 0; this.y = 0; this.zoom = 1;
      this.minZoom = 0.4; this.maxZoom = 2.2;
      this.vw = 0; this.vh = 0; // 视口像素
      this.worldW = 0; this.worldH = 0;
    }
    setViewport(w, h) { this.vw = w; this.vh = h; }
    setWorld(w, h) { this.worldW = w; this.worldH = h; }
    clampToWorld() {
      const viewW = this.vw / this.zoom, viewH = this.vh / this.zoom;
      if (viewW >= this.worldW) this.x = (this.worldW - viewW) / 2;
      else this.x = M.clamp(this.x, 0, this.worldW - viewW);
      if (viewH >= this.worldH) this.y = (this.worldH - viewH) / 2;
      else this.y = M.clamp(this.y, 0, this.worldH - viewH);
    }
    setZoom(z, sx, sy) {
      // 以屏幕点(sx,sy)为锚点缩放
      const wpt = this.screenToWorld(sx, sy);
      this.zoom = M.clamp(z, this.minZoom, this.maxZoom);
      const npt = this.screenToWorld(sx, sy);
      this.x += wpt.x - npt.x;
      this.y += wpt.y - npt.y;
      this.clampToWorld();
    }
    worldToScreen(wx, wy) {
      return { x: (wx - this.x) * this.zoom, y: (wy - this.y) * this.zoom };
    }
    screenToWorld(sx, sy) {
      return { x: sx / this.zoom + this.x, y: sy / this.zoom + this.y };
    }
    centerOn(wx, wy) {
      this.x = wx - this.vw / this.zoom / 2;
      this.y = wy - this.vh / this.zoom / 2;
      this.clampToWorld();
    }
    pan(dx, dy) { this.x += dx; this.y += dy; this.clampToWorld(); }
  }

  window.Engine = { TILE, M, Camera };
})();
