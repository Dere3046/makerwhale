// Core game logic: candy, Om Nom, elements, particles, rendering, physics loop.

const CANDY_R = 26;
const STAR_R = 26;

class Candy {
  constructor(x, y) {
    this.point = new Point(x, y);
    this.point.px = x; this.point.py = y;
    this.r = CANDY_R;
    this.inBubble = null;   // bubble object if trapped
    this.dead = false;
    this.eaten = false;
    this.spin = 0;
  }
  update(dt) {
    const p = this.point;
    if (this.inBubble) {
      // buoyancy: bubble floats up gently
      p.addForce(0, -GRAVITY * 0.55);
      p.integrate(dt, 0.96);
    } else {
      p.addForce(0, GRAVITY);
      p.integrate(dt, 0.995);
    }
    this.spin += (p.velX()) * 0.02;
  }
}

class Particle {
  constructor(x, y, vx, vy, life, color, size, gravity = true) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = life; this.maxLife = life;
    this.color = color; this.size = size; this.gravity = gravity;
  }
  update(dt) {
    if (this.gravity) this.vy += GRAVITY * 0.6 * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.life -= dt;
  }
  get alive() { return this.life > 0; }
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1; this.ox = 0; this.oy = 0;
    this.levelIndex = 0;
    this.state = 'menu'; // menu, playing, won, lost, paused
    this.particles = [];
    this.mouseTrail = [];
    this.lastCut = { x: 0, y: 0, active: false };
    this.onWin = null; this.onLose = null;
    this.time = 0;
    this.omnomAnim = 0;    // mouth open animation 0..1
    this.omnomEat = 0;     // eat timer
    this.starburst = [];
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // fit world into view
    this.scale = Math.min(w / WORLD_W, h / WORLD_H);
    this.ox = (w - WORLD_W * this.scale) / 2;
    this.oy = (h - WORLD_H * this.scale) / 2;
    this.viewW = w; this.viewH = h;
  }

  screenToWorld(sx, sy) {
    return { x: (sx - this.ox) / this.scale, y: (sy - this.oy) / this.scale };
  }

  loadLevel(index) {
    this.levelIndex = index;
    const L = LEVELS[index];
    this.level = L;
    this.candy = new Candy(L.candy.x, L.candy.y);
    this.ropes = (L.ropes || []).map(r => {
      const a = L.anchors[r.anchor];
      return new Rope(a.x, a.y, this.candy,
        r.len || Math.hypot(a.x - L.candy.x, a.y - L.candy.y),
        { elastic: r.elastic });
    });
    this.stars = (L.stars || []).map(s => ({ x: s.x, y: s.y, taken: false, pulse: Math.random() * 6.28 }));
    this.bubbles = (L.bubbles || []).map(b => ({ x: b.x, y: b.y, r: b.r, popped: false, wobble: Math.random() * 6.28 }));
    this.spikes = (L.spikes || []).map(s => ({ ...s }));
    this.bouncers = (L.bouncers || []).map(b => ({ ...b, flash: 0 }));
    this.air = (L.air || []).map(a => ({ ...a }));
    this.omnom = { x: L.omnom.x, y: L.omnom.y, flip: L.omnom.flip || false, happy: 0, blink: 0, blinkTimer: 2 + Math.random() * 3 };
    this.particles = [];
    this.starburst = [];
    this.omnomAnim = 0; this.omnomEat = 0;
    this.starsCollected = 0;
    this.state = 'playing';
    this.time = 0;
    this.win = false;
  }

  restart() { this.loadLevel(this.levelIndex); }

  // Called on drag to cut ropes
  cutLine(x1, y1, x2, y2) {
    let cutAny = false;
    for (const rope of this.ropes) {
      if (rope.cutIfCrossed(x1, y1, x2, y2)) {
        cutAny = true;
        this.spawnRopeCutParticles(rope);
      }
    }
    if (cutAny) Sound.sfx.cut();
    return cutAny;
  }

  spawnRopeCutParticles(rope) {
    const mid = rope.midPoint();
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * 6.28;
      this.particles.push(new Particle(mid.x, mid.y,
        Math.cos(a) * 120, Math.sin(a) * 120 - 60,
        0.5 + Math.random() * 0.3, rope.color, 3 + Math.random() * 3));
    }
  }

  popBubble(b) {
    b.popped = true;
    this.candy.inBubble = null;
    Sound.sfx.pop();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.28;
      this.particles.push(new Particle(b.x, b.y,
        Math.cos(a) * 180, Math.sin(a) * 180,
        0.4 + Math.random() * 0.3, 'rgba(180,225,255,0.9)', 4 + Math.random() * 3, false));
    }
  }

  collectStar(s) {
    s.taken = true;
    this.starsCollected++;
    Sound.sfx.star();
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.28, sp = 100 + Math.random() * 150;
      this.particles.push(new Particle(s.x, s.y,
        Math.cos(a) * sp, Math.sin(a) * sp,
        0.5 + Math.random() * 0.4, '#ffd93b', 3 + Math.random() * 4, false));
    }
    this.starburst.push({ x: s.x, y: s.y, t: 0 });
  }

  update(dt) {
    if (this.state !== 'playing') { this.updateParticles(dt); this.time += dt; return; }
    this.time += dt;
    dt = Math.min(dt, 0.025);

    const c = this.candy;

    // Physics substeps for stability
    const steps = 2;
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      // Air cushions apply force
      if (!c.inBubble) {
        for (const a of this.air) {
          if (c.point.x > a.x - a.w / 2 && c.point.x < a.x + a.w / 2 &&
              c.point.y > a.y - a.h / 2 && c.point.y < a.y + a.h / 2) {
            c.point.addForce(Math.cos(a.dir) * a.power, Math.sin(a.dir) * a.power);
          }
        }
      }
      for (const rope of this.ropes) rope.update(sdt);
      c.update(sdt);
      // constraint solving
      for (let it = 0; it < CONSTRAINT_ITER; it++) {
        for (const rope of this.ropes) rope.solve();
      }
    }

    // Bubble carrying
    if (c.inBubble) {
      c.inBubble.x = c.point.x;
      c.inBubble.y = c.point.y;
    }

    // Check bubble entry
    if (!c.inBubble) {
      for (const b of this.bubbles) {
        if (b.popped) continue;
        if (Math.hypot(c.point.x - b.x, c.point.y - b.y) < b.r) {
          c.inBubble = b;
          Sound.sfx.bubble();
          break;
        }
      }
    }

    // Star collection
    for (const s of this.stars) {
      if (s.taken) continue;
      if (Math.hypot(c.point.x - s.x, c.point.y - s.y) < STAR_R + c.r) {
        this.collectStar(s);
      }
    }

    // Bouncer collision
    for (const b of this.bouncers) {
      this.handleBouncer(c, b);
      b.flash = Math.max(0, b.flash - dt * 4);
    }

    // Spike collision -> death
    for (const sp of this.spikes) {
      if (this.pointNearBar(c.point.x, c.point.y, sp, c.r + 6)) {
        this.killCandy();
        return;
      }
    }

    // Om Nom mouth reach
    const dm = Math.hypot(c.point.x - this.omnom.x, c.point.y - this.omnom.y);
    this.omnomAnim = Math.max(0, 1 - (dm - 90) / 200);
    this.omnomAnim = Math.min(1, this.omnomAnim);
    if (dm < 70) {
      this.eatCandy();
      return;
    }

    // Out of bounds -> lose
    if (c.point.y > WORLD_H + 100 || c.point.x < -150 || c.point.x > WORLD_W + 150) {
      this.killCandy();
      return;
    }

    // Om Nom idle blink
    this.omnom.blinkTimer -= dt;
    if (this.omnom.blinkTimer <= 0) { this.omnom.blink = 0.16; this.omnom.blinkTimer = 2 + Math.random() * 3; }
    this.omnom.blink = Math.max(0, this.omnom.blink - dt);

    this.updateParticles(dt);
    for (const s of this.stars) s.pulse += dt * 3;
    for (const b of this.bubbles) b.wobble += dt * 2;
  }

  handleBouncer(c, b) {
    // Represent bouncer as a line segment; if candy crosses and moving toward it, reflect
    const half = b.w / 2;
    const nx = Math.sin(b.angle), ny = -Math.cos(b.angle); // normal
    const x1 = b.x - Math.cos(b.angle) * half, y1 = b.y - Math.sin(b.angle) * half;
    const x2 = b.x + Math.cos(b.angle) * half, y2 = b.y + Math.sin(b.angle) * half;
    const d = distToSegment(c.point.x, c.point.y, x1, y1, x2, y2);
    if (d < c.r + 8) {
      const vx = c.point.velX(), vy = c.point.velY();
      const dot = vx * nx + vy * ny;
      if (dot < 0) {
        // reflect and amplify
        const rvx = vx - 2 * dot * nx;
        const rvy = vy - 2 * dot * ny;
        const boost = 1.6;
        c.point.px = c.point.x - rvx * boost;
        c.point.py = c.point.y - rvy * boost;
        // push out
        c.point.x += nx * (c.r + 8 - d);
        c.point.y += ny * (c.r + 8 - d);
        b.flash = 1;
        Sound.sfx.bounce();
      }
    }
  }

  pointNearBar(px, py, bar, r) {
    const half = bar.w / 2;
    const x1 = bar.x - Math.cos(bar.angle) * half, y1 = bar.y - Math.sin(bar.angle) * half;
    const x2 = bar.x + Math.cos(bar.angle) * half, y2 = bar.y + Math.sin(bar.angle) * half;
    return distToSegment(px, py, x1, y1, x2, y2) < r;
  }

  killCandy() {
    if (this.state !== 'playing') return;
    this.candy.dead = true;
    this.state = 'lost';
    Sound.sfx.spike();
    const c = this.candy.point;
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * 6.28, sp = 100 + Math.random() * 200;
      this.particles.push(new Particle(c.x, c.y, Math.cos(a) * sp, Math.sin(a) * sp,
        0.6 + Math.random() * 0.4, '#e0402a', 3 + Math.random() * 4));
    }
    setTimeout(() => { if (this.onLose) this.onLose(); }, 700);
  }

  eatCandy() {
    if (this.state !== 'playing') return;
    this.candy.eaten = true;
    this.state = 'won';
    this.omnomEat = 1;
    this.omnom.happy = 1.5;
    Sound.sfx.eat();
    setTimeout(() => Sound.sfx.win(), 200);
    const c = this.candy.point;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.28, sp = 60 + Math.random() * 100;
      this.particles.push(new Particle(this.omnom.x, this.omnom.y, Math.cos(a) * sp, Math.sin(a) * sp,
        0.5, '#ff8fb0', 3 + Math.random() * 3, false));
    }
    setTimeout(() => { if (this.onWin) this.onWin(this.starsCollected); }, 900);
  }

  updateParticles(dt) {
    for (const p of this.particles) p.update(dt);
    this.particles = this.particles.filter(p => p.alive);
    for (const s of this.starburst) s.t += dt * 2.5;
    this.starburst = this.starburst.filter(s => s.t < 1);
    if (this.omnomEat > 0) this.omnomEat -= dt * 2;
    if (this.omnom && this.omnom.happy > 0) this.omnom.happy -= dt;
  }

  // ---------- RENDERING ----------
  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    this.drawBackground(ctx);

    ctx.save();
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.scale, this.scale);

    if (this.level) {
      this.drawAir(ctx);
      this.drawBouncers(ctx);
      this.drawSpikes(ctx);
      this.drawOmNom(ctx);
      this.drawStars(ctx);
      this.drawRopes(ctx);
      this.drawBubbles(ctx);
      if (!this.candy.eaten && !this.candy.dead) this.drawCandy(ctx);
      this.drawAnchors(ctx);
      this.drawParticles(ctx);
      this.drawStarbursts(ctx);
    }
    ctx.restore();

    this.drawCutTrail(ctx);
  }

  drawBackground(ctx) {
    // subtle vignette handled by CSS; draw wooden planks texture lightly
    const g = ctx.createLinearGradient(0, 0, 0, this.viewH);
    g.addColorStop(0, 'rgba(120,80,50,0.15)');
    g.addColorStop(1, 'rgba(40,25,15,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
  }

  drawAnchors(ctx) {
    for (const a of this.level.anchors) {
      // suction cup / pin
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.fillStyle = '#4a3020';
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#8a6a45';
      ctx.beginPath(); ctx.arc(-3, -3, 4, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }

  drawRopes(ctx) {
    for (const rope of this.ropes) {
      if (rope.cut) continue;
      const pts = rope.points;
      // rope body
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = rope.elastic ? '#7ec8ff' : '#8a5a34';
      ctx.lineWidth = rope.elastic ? 7 : 6;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      // highlight
      ctx.strokeStyle = rope.elastic ? 'rgba(200,240,255,0.6)' : 'rgba(210,160,110,0.6)';
      ctx.lineWidth = rope.elastic ? 3 : 2.5;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  }

  drawCandy(ctx) {
    const c = this.candy;
    ctx.save();
    ctx.translate(c.point.x, c.point.y);
    ctx.rotate(c.spin * 0.3);
    const r = c.r;
    // wrapper ends
    ctx.fillStyle = '#d0342a';
    this.drawWrapEnd(ctx, -r - 8, 0, -1);
    this.drawWrapEnd(ctx, r + 8, 0, 1);
    // candy body glossy red
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.2, 0, 0, r);
    g.addColorStop(0, '#ff6b5a');
    g.addColorStop(0.6, '#e0402a');
    g.addColorStop(1, '#b02015');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.fill();
    // shine
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.28, r * 0.18, -0.6, 0, 6.2832); ctx.fill();
    // stripe
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.7, -0.4, 1.2); ctx.stroke();
    ctx.restore();
  }

  drawWrapEnd(ctx, x, y, dir) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-dir * 14, -12);
    ctx.lineTo(-dir * 10, 0);
    ctx.lineTo(-dir * 14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawStars(ctx) {
    for (const s of this.stars) {
      if (s.taken) continue;
      const pulse = 1 + Math.sin(s.pulse) * 0.08;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(pulse, pulse);
      ctx.rotate(Math.sin(s.pulse * 0.5) * 0.1);
      // glow
      ctx.shadowColor = '#ffd93b'; ctx.shadowBlur = 18;
      this.drawStarShape(ctx, 0, 0, STAR_R, '#ffd93b', '#ffb400');
      ctx.restore();
    }
  }

  drawStarShape(ctx, cx, cy, R, fill, stroke) {
    const r = R * 0.45;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 === 0 ? R : r;
      const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2.5; ctx.stroke(); }
  }

  drawBubbles(ctx) {
    for (const b of this.bubbles) {
      if (b.popped) continue;
      const wob = Math.sin(b.wobble) * 2;
      ctx.save();
      ctx.translate(b.x, b.y);
      const g = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, 2, 0, 0, b.r);
      g.addColorStop(0, 'rgba(255,255,255,0.5)');
      g.addColorStop(0.7, 'rgba(160,215,255,0.18)');
      g.addColorStop(1, 'rgba(120,190,255,0.35)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, b.r + wob, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(200,235,255,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, b.r + wob, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.13, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }

  drawSpikes(ctx) {
    for (const sp of this.spikes) {
      const half = sp.w / 2;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.angle);
      // base bar
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(-half, 0, sp.w, 16);
      // spikes triangles
      const n = Math.floor(sp.w / 20);
      const step = sp.w / n;
      ctx.fillStyle = '#c9c9d0';
      for (let i = 0; i < n; i++) {
        const x = -half + i * step;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + step / 2, -22);
        ctx.lineTo(x + step, 0);
        ctx.closePath();
        ctx.fill();
      }
      // spike shading
      ctx.strokeStyle = '#9a9aa5'; ctx.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        const x = -half + i * step;
        ctx.beginPath(); ctx.moveTo(x + step / 2, -22); ctx.lineTo(x + step, 0); ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawBouncers(ctx) {
    for (const b of this.bouncers) {
      const half = b.w / 2;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      const stretch = 1 + b.flash * 0.3;
      ctx.fillStyle = b.flash > 0 ? '#7ed957' : '#4caf3f';
      ctx.beginPath();
      ctx.moveTo(-half, 0);
      ctx.quadraticCurveTo(0, 18 * stretch, half, 0);
      ctx.quadraticCurveTo(0, -8, -half, 0);
      ctx.closePath();
      ctx.fill();
      // posts
      ctx.fillStyle = '#3a2818';
      ctx.fillRect(-half - 6, -4, 8, 26);
      ctx.fillRect(half - 2, -4, 8, 26);
      ctx.restore();
    }
  }

  drawAir(ctx) {
    for (const a of this.air) {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.dir);
      // fan base
      ctx.fillStyle = 'rgba(120,170,220,0.25)';
      ctx.fillRect(-a.w / 2, -a.h / 2, a.w, a.h);
      // animated arrows
      ctx.strokeStyle = 'rgba(180,220,255,0.5)';
      ctx.lineWidth = 3;
      const t = (this.time * 120) % 40;
      for (let x = -a.w / 2 + t; x < a.w / 2; x += 40) {
        for (let y = -a.h / 2 + 20; y < a.h / 2; y += 40) {
          ctx.beginPath();
          ctx.moveTo(x, y - 8); ctx.lineTo(x + 10, y); ctx.lineTo(x, y + 8);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  drawOmNom(ctx) {
    const o = this.omnom;
    ctx.save();
    ctx.translate(o.x, o.y);
    if (o.flip) ctx.scale(1, -1);
    const happy = o.happy > 0 ? Math.sin(o.happy * 10) * 0.05 : 0;
    ctx.scale(1 + happy, 1 - happy);

    const R = 62;
    const mouth = this.state === 'won' ? 1 : this.omnomAnim;

    // body (green blob)
    const bg = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.3, 0, 0, R);
    bg.addColorStop(0, '#8ee06a');
    bg.addColorStop(0.7, '#5cb84a');
    bg.addColorStop(1, '#3e9a34');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.2832); ctx.fill();

    // feet
    ctx.fillStyle = '#3e9a34';
    ctx.beginPath(); ctx.ellipse(-R * 0.5, R * 0.85, 18, 12, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(R * 0.5, R * 0.85, 18, 12, 0, 0, 6.2832); ctx.fill();

    // mouth (opens toward candy = upward-ish). Draw as dark cavity.
    const mo = mouth * 34;
    if (mo > 1) {
      ctx.fillStyle = '#7a1a1a';
      ctx.beginPath();
      ctx.ellipse(0, R * 0.25, 34, 12 + mo, 0, 0, 6.2832);
      ctx.fill();
      // teeth top
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-30, R * 0.25 - (12 + mo) + 2);
      for (let i = -30; i <= 30; i += 12) {
        ctx.lineTo(i + 6, R * 0.25 - (12 + mo) + 10);
        ctx.lineTo(i + 12, R * 0.25 - (12 + mo) + 2);
      }
      ctx.closePath(); ctx.fill();
      // tongue
      ctx.fillStyle = '#e05a6a';
      ctx.beginPath();
      ctx.ellipse(0, R * 0.25 + mo * 0.4, 20, 8 + mo * 0.3, 0, 0, 6.2832);
      ctx.fill();
    } else {
      // closed smiling mouth
      ctx.strokeStyle = '#2e6a24'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, R * 0.1, 22, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    // eyes (two white bumps on top)
    const eyeY = -R * 0.55;
    const blink = o.blink > 0 ? 0.15 : 1;
    for (const ex of [-20, 20]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, 16, 20, 0, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#3e9a34'; ctx.lineWidth = 2; ctx.stroke();
      // pupil looks toward candy
      let lookX = 0, lookY = 0;
      if (this.candy && !this.candy.eaten) {
        const dx = this.candy.point.x - (o.x + ex), dy = (o.flip ? -1 : 1) * (this.candy.point.y - (o.y + eyeY));
        const d = Math.hypot(dx, dy) || 1;
        lookX = dx / d * 5; lookY = dy / d * 7;
      }
      ctx.fillStyle = '#222';
      ctx.save();
      ctx.translate(ex + lookX, eyeY + lookY);
      ctx.scale(1, blink);
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.2832); ctx.fill();
      ctx.restore();
      // eye shine
      if (blink > 0.5) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.arc(ex + lookX - 2, eyeY + lookY - 3, 2.5, 0, 6.2832); ctx.fill();
      }
    }

    // cheeks when happy
    if (o.happy > 0) {
      ctx.fillStyle = 'rgba(255,150,160,0.5)';
      ctx.beginPath(); ctx.arc(-R * 0.6, R * 0.05, 10, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(R * 0.6, R * 0.05, 10, 0, 6.2832); ctx.fill();
    }

    ctx.restore();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawStarbursts(ctx) {
    for (const s of this.starburst) {
      const R = STAR_R + s.t * 40;
      ctx.globalAlpha = 1 - s.t;
      this.drawStarShape(ctx, s.x, s.y, R, 'rgba(255,220,60,0.4)', null);
    }
    ctx.globalAlpha = 1;
  }

  drawCutTrail(ctx) {
    if (this.mouseTrail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 1; i < this.mouseTrail.length; i++) {
      const a = this.mouseTrail[i - 1], b = this.mouseTrail[i];
      const alpha = i / this.mouseTrail.length;
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.9})`;
      ctx.lineWidth = alpha * 8 + 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // glow tip
    const tip = this.mouseTrail[this.mouseTrail.length - 1];
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 5, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
}
