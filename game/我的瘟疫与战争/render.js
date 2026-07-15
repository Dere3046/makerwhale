/* ============================================================
   render.js — 地图渲染 / 标题背景 / 粒子效果
   ============================================================ */
'use strict';

const MAP = { cellW: 0, cellH: 0, pad: 20, cols: 5, rows: 5 };
let animFrame = 0;

function resizeMap() {
  const cvs = document.getElementById('map-canvas');
  const area = document.getElementById('map-area');
  cvs.width = area.clientWidth;
  cvs.height = area.clientHeight - 26;
  MAP.cellW = (cvs.width - MAP.pad * 2) / MAP.cols;
  MAP.cellH = (cvs.height - MAP.pad * 2) / MAP.rows;
}

function zoneRect(z) {
  const gap = 3;
  return {
    x: MAP.pad + z.x * MAP.cellW + gap,
    y: MAP.pad + z.y * MAP.cellH + gap,
    w: MAP.cellW - gap * 2,
    h: MAP.cellH - gap * 2,
  };
}

// 平铺纹理填充矩形（方块表面感）
function drawTiled(ctx, name, seed, x, y, w, h, frame) {
  const animated = (name === 'water' || name === 'lava');
  const tile = TEX.get(name, seed % 97, animated ? frame % 4 : 0);
  const ts = Math.max(12, Math.floor(w / 4));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let ty = 0; ty < h; ty += ts) {
    for (let tx = 0; tx < w; tx += ts) {
      ctx.drawImage(tile, x + tx, y + ty, ts, ts);
    }
  }
  ctx.restore();
}

function renderMap() {
  const cvs = document.getElementById('map-canvas');
  const ctx = cvs.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#080a14';
  ctx.fillRect(0, 0, cvs.width, cvs.height);

  const frame = (animFrame / 10) | 0;

  for (const z of game.zones) {
    const r = zoneRect(z);
    const infRatio = z.pop > 0 ? z.infected / (z.pop + z.dead) : 0;

    drawTiled(ctx, z.biome.tex, z.seed, r.x, r.y, r.w, r.h, frame);

    // 感染腐蚀叠加
    if (z.hasPlague && infRatio > 0.05) {
      ctx.globalAlpha = Math.min(0.72, infRatio + 0.15);
      drawTiled(ctx, infRatio > 0.5 ? 'corrupt2' : 'corrupt1', z.seed + 50, r.x, r.y, r.w, r.h, 0);
      ctx.globalAlpha = 1;
    }

    // 3D 方块立体边
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(r.x, r.y, r.w, 3);
    ctx.fillRect(r.x, r.y, 3, r.h);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(r.x, r.y + r.h - 3, r.w, 3);
    ctx.fillRect(r.x + r.w - 3, r.y, 3, r.h);

    // 归属边框
    let border = '#3a4160';
    if (z.owner === 'rebel') border = '#e67e22';
    else if (z.owner === 'contested') border = '#e23c3c';
    else if (z.stability > 70) border = '#3498db';
    ctx.strokeStyle = border;
    ctx.lineWidth = z.owner === 'rebel' ? 3 : 2;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);

    // 群系图标
    ctx.font = `${Math.floor(r.h * 0.22)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.9;
    ctx.fillText(z.biome.icon, r.x + r.w / 2, r.y + r.h * 0.3);
    ctx.globalAlpha = 1;

    // 区域名（描边文字）
    ctx.font = `bold ${Math.max(10, Math.floor(Math.min(r.w, r.h) * 0.11))}px 'Segoe UI','Microsoft YaHei',sans-serif`;
    ctx.fillStyle = '#000';
    ctx.fillText(z.name, r.x + r.w / 2 + 1, r.y + r.h * 0.55 + 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(z.name, r.x + r.w / 2, r.y + r.h * 0.55);

    // 状态条
    const bx = r.x + 8, bw = r.w - 16, bh = 5;
    let by = r.y + r.h - 22;
    if (z.hasPlague && z.pop > 0) {
      ctx.fillStyle = '#000'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = infRatio > 0.6 ? '#c030e0' : '#8e44ad';
      ctx.fillRect(bx, by, bw * Math.min(1, infRatio), bh);
      by += 7;
    }
    if (z.control > 0) {
      ctx.fillStyle = '#000'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#e67e22';
      ctx.fillRect(bx, by, bw * (z.control / 100), bh);
    }

    // 角标
    const iconSz = Math.max(14, Math.floor(r.h * 0.15));
    if (z.hasPlague && z.infected > 0.5) {
      ctx.drawImage(TEX.get('zombie'), r.x + 5, r.y + 5, iconSz, iconSz);
    }
    if (z.owner === 'rebel') {
      ctx.drawImage(TEX.get('flag'), r.x + r.w - iconSz - 4, r.y + 4, iconSz, iconSz);
    } else if (z.govForce > 0.5) {
      ctx.drawImage(TEX.get('shield'), r.x + r.w - iconSz - 4, r.y + 4, iconSz * 0.85, iconSz);
    }

    // 军团
    const arms = game.armiesAt(z.x, z.y);
    if (arms.length) {
      const gs = Math.max(14, Math.floor(r.h * 0.18));
      for (let i = 0; i < Math.min(3, arms.length); i++) {
        ctx.drawImage(TEX.get('golem'), r.x + 6 + i * (gs * 0.7), r.y + r.h - gs - 28, gs, gs);
      }
      if (arms.length > 3) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('x' + arms.length, r.x + 8 + 3 * (gs * 0.7), r.y + r.h - 32);
        ctx.textAlign = 'center';
      }
    }

    // 选中高亮
    if (game.selected && game.selected.id === z.id) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#fcdb3d'; ctx.lineWidth = 1;
      ctx.strokeRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

/* ---------- 标题背景：方块飘落 ---------- */
let titleBlocks = [];
function initTitleBg() {
  const cvs = document.getElementById('title-bg');
  cvs.width = window.innerWidth;
  cvs.height = window.innerHeight;
  titleBlocks = [];
  const names = ['grass', 'stone', 'sand', 'forest', 'plank', 'corrupt1', 'snow', 'netherrack'];
  for (let i = 0; i < 42; i++) {
    titleBlocks.push({
      x: Math.random() * cvs.width,
      y: Math.random() * cvs.height,
      size: 24 + Math.random() * 44,
      spd: 0.2 + Math.random() * 0.6,
      rot: Math.random() * Math.PI,
      rotSpd: (Math.random() - 0.5) * 0.012,
      tex: names[(Math.random() * names.length) | 0],
      seed: (Math.random() * 90) | 0,
      alpha: 0.14 + Math.random() * 0.26,
    });
  }
}
function renderTitleBg() {
  const cvs = document.getElementById('title-bg');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0b0d17';
  ctx.fillRect(0, 0, cvs.width, cvs.height);
  for (const b of titleBlocks) {
    b.y += b.spd;
    b.rot += b.rotSpd;
    if (b.y > cvs.height + 60) { b.y = -60; b.x = Math.random() * cvs.width; }
    ctx.save();
    ctx.globalAlpha = b.alpha;
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.drawImage(TEX.get(b.tex, b.seed), -b.size / 2, -b.size / 2, b.size, b.size);
    ctx.restore();
  }
}

/* ---------- 粒子与飘字 ---------- */
function spawnParticle(z, emoji, n = 8) {
  const r = zoneRect(z);
  const layer = document.getElementById('particle-layer');
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.textContent = emoji;
    p.style.left = (cx + (Math.random() - 0.5) * r.w * 0.6) + 'px';
    p.style.top = (cy + (Math.random() - 0.5) * r.h * 0.4) + 'px';
    p.style.animationDuration = (0.6 + Math.random() * 0.6) + 's';
    layer.appendChild(p);
    setTimeout(() => p.remove(), 1300);
  }
}

function dmgNum(z, txt, color) {
  const r = zoneRect(z);
  const layer = document.getElementById('particle-layer');
  const d = document.createElement('div');
  d.className = 'dmg-num';
  d.textContent = txt;
  d.style.color = color;
  d.style.left = (r.x + r.w / 2 - 10 + (Math.random() - 0.5) * 30) + 'px';
  d.style.top = (r.y + r.h / 2) + 'px';
  layer.appendChild(d);
  setTimeout(() => d.remove(), 1000);
}
