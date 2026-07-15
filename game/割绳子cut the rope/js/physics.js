// Verlet physics engine for ropes and the candy.
// The world uses a fixed logical resolution; rendering scales to the canvas.

const GRAVITY = 1400;      // px/s^2
const ROPE_SEGMENT = 14;   // preferred segment length in px
const CONSTRAINT_ITER = 14;

class Point {
  constructor(x, y, pinned = false) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;   // previous position
    this.ax = 0; this.ay = 0;   // accumulated acceleration
    this.pinned = pinned;
    this.pinX = x; this.pinY = y;
  }
  addForce(fx, fy) { this.ax += fx; this.ay += fy; }
  integrate(dt, damping = 0.99) {
    if (this.pinned) { this.x = this.pinX; this.y = this.pinY; this.px = this.pinX; this.py = this.pinY; return; }
    const vx = (this.x - this.px) * damping;
    const vy = (this.y - this.py) * damping;
    this.px = this.x; this.py = this.y;
    this.x += vx + this.ax * dt * dt;
    this.y += vy + this.ay * dt * dt;
    this.ax = 0; this.ay = 0;
  }
  setPin(x, y) { this.pinX = x; this.pinY = y; this.pinned = true; }
  velX() { return this.x - this.px; }
  velY() { return this.y - this.py; }
}

class Constraint {
  constructor(a, b, len = null, stiffness = 1) {
    this.a = a; this.b = b;
    this.len = len == null ? Math.hypot(a.x - b.x, a.y - b.y) : len;
    this.stiffness = stiffness;
    this.active = true;
    this.tearAt = Infinity; // break if stretched beyond len*tearAt
  }
  solve() {
    if (!this.active) return;
    const a = this.a, b = this.b;
    let dx = b.x - a.x, dy = b.y - a.y;
    let d = Math.hypot(dx, dy) || 0.0001;
    if (d > this.len * this.tearAt) { this.active = false; return; }
    const diff = (this.len - d) / d * 0.5 * this.stiffness;
    const ox = dx * diff, oy = dy * diff;
    if (!a.pinned && !b.pinned) {
      a.x -= ox; a.y -= oy; b.x += ox; b.y += oy;
    } else if (a.pinned && !b.pinned) {
      b.x += ox * 2; b.y += oy * 2;
    } else if (!a.pinned && b.pinned) {
      a.x -= ox * 2; a.y -= oy * 2;
    }
  }
}

// A rope connecting an anchor point to the candy (or to elastic behaviour)
class Rope {
  constructor(anchorX, anchorY, candy, restLen, opts = {}) {
    this.anchor = new Point(anchorX, anchorY, true);
    this.candy = candy;
    this.restLen = restLen;
    this.elastic = opts.elastic || false;     // sticky/elastic (blue) rope
    this.stiffness = opts.stiffness || (this.elastic ? 0.25 : 1);
    this.color = opts.color || (this.elastic ? '#8fd6ff' : '#c9a06a');
    this.cut = false;
    this.points = [];
    this.constraints = [];
    this.build();
  }
  build() {
    const cx = this.candy.point.x, cy = this.candy.point.y;
    const dx = cx - this.anchor.x, dy = cy - this.anchor.y;
    const dist = Math.hypot(dx, dy) || 1;
    const segCount = Math.max(2, Math.round(this.restLen / ROPE_SEGMENT));
    const segLen = this.restLen / segCount;
    this.segLen = segLen;
    this.points = [this.anchor];
    for (let i = 1; i < segCount; i++) {
      const t = i / segCount;
      const p = new Point(this.anchor.x + dx * t * (this.restLen / dist),
                          this.anchor.y + dy * t * (this.restLen / dist));
      this.points.push(p);
    }
    // last point is the candy itself
    this.points.push(this.candy.point);
    for (let i = 0; i < this.points.length - 1; i++) {
      const c = new Constraint(this.points[i], this.points[i + 1], segLen, this.stiffness);
      this.constraints.push(c);
    }
  }
  update(dt) {
    if (this.cut) return;
    for (const p of this.points) {
      if (p === this.candy.point) continue; // candy integrated by world
      p.addForce(0, GRAVITY * 0.5);
      p.integrate(dt, 0.98);
    }
  }
  solve() {
    if (this.cut) return;
    for (const c of this.constraints) c.solve();
  }
  // Returns true if the rope segment intersects the segment (x1,y1)-(x2,y2)
  cutIfCrossed(x1, y1, x2, y2) {
    if (this.cut) return false;
    for (let i = 0; i < this.points.length - 1; i++) {
      const a = this.points[i], b = this.points[i + 1];
      if (segmentsIntersect(a.x, a.y, b.x, b.y, x1, y1, x2, y2)) {
        this.cut = true;
        return true;
      }
    }
    return false;
  }
  midPoint() {
    const n = this.points.length;
    return this.points[Math.floor(n / 2)];
  }
}

function segmentsIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
  const d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d;
  const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
