'use strict';

// ---------- Procedural sprite drawing (no image assets) ----------
const Sprites = {
  // Draw Isaac-like body. dir: 'down','up','left','right'. Colors customizable.
  drawIsaac(ctx, x, y, dir, walkFrame, opt = {}) {
    const skin = opt.skin || '#f2d5b0';
    const skinShade = opt.skinShade || '#d9b489';
    const eye = opt.eye || '#2a2a2a';
    const scale = opt.scale || 1;
    const flying = opt.flying;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const bob = flying ? Math.sin(performance.now() / 200) * 2 : Math.sin(walkFrame) * 1.2;

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, 13, 10, 4, 0, 0, TAU); ctx.fill();

    // body (belly)
    ctx.save();
    ctx.translate(0, bob);
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.ellipse(0, 6, 8, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = skinShade;
    ctx.beginPath(); ctx.ellipse(2, 8, 5, 4, 0, 0, TAU); ctx.fill();
    // belly button
    ctx.fillStyle = 'rgba(150,110,80,0.6)';
    ctx.fillRect(-0.5, 8, 1, 2);

    // legs
    ctx.fillStyle = skin;
    const legOff = Math.sin(walkFrame) * 2;
    ctx.fillRect(-5, 11 + legOff, 3, 4);
    ctx.fillRect(2, 11 - legOff, 3, 4);

    // head (big)
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -6, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = skinShade;
    ctx.beginPath(); ctx.arc(3, -3, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(-1, -7, 10, 0, TAU); ctx.fill();

    // hair curl
    ctx.strokeStyle = skinShade; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(-1, -16, 2, 0, Math.PI); ctx.stroke();

    // eyes + tears
    ctx.fillStyle = eye;
    let ex = 0, ey = -6;
    if (dir === 'left') { 
      ctx.beginPath(); ctx.arc(-5, -6, 1.8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(-1, -6, 1.4, 0, TAU); ctx.fill();
    } else if (dir === 'right') {
      ctx.beginPath(); ctx.arc(5, -6, 1.8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(1, -6, 1.4, 0, TAU); ctx.fill();
    } else if (dir === 'up') {
      ctx.beginPath(); ctx.arc(-4, -9, 1.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(4, -9, 1.5, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(-4, -5, 1.8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(4, -5, 1.8, 0, TAU); ctx.fill();
    }
    // eternal tear streaks
    ctx.fillStyle = 'rgba(150,200,255,0.55)';
    if (dir === 'down') { ctx.fillRect(-4.5, -3, 1.2, 3); ctx.fillRect(3.5, -3, 1.2, 3); }
    ctx.restore();
    ctx.restore();
  },

  // Simple monster blob
  drawBlob(ctx, x, y, r, color, dark, t, opt = {}) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, r * 0.7, r * 0.9, r * 0.35, 0, 0, TAU); ctx.fill();
    const wob = Math.sin(t * 5) * (r * 0.08);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, r + wob, r - wob, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(r * 0.25, r * 0.25, r * 0.5, r * 0.4, 0, 0, TAU); ctx.fill();
    if (!opt.noeyes) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.15, r * 0.22, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.3, -r * 0.15, r * 0.22, 0, TAU); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.12, r * 0.1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.32, -r * 0.12, r * 0.1, 0, TAU); ctx.fill();
    }
    ctx.restore();
  },

  drawTear(ctx, x, y, r, color, z = 0) {
    ctx.save();
    ctx.translate(x, y - z);
    // shadow at ground
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(0, z, r * 0.8, r * 0.35, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.35, 0, TAU); ctx.fill();
    ctx.restore();
  },

  // pickups
  drawHeart(ctx, x, y, type = 'red', scale = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    let c1 = '#e23b3b', c2 = '#a01f1f';
    if (type === 'soul') { c1 = '#5aa6ff'; c2 = '#2a6ad0'; }
    else if (type === 'black') { c1 = '#5a4a6a'; c2 = '#2a1a3a'; }
    else if (type === 'eternal') { c1 = '#e8e8f0'; c2 = '#a0a0c0'; }
    else if (type === 'half') { c1 = '#e23b3b'; c2 = '#a01f1f'; }
    const heart = (col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 5);
      ctx.bezierCurveTo(-6, -2, -5, -7, 0, -3);
      ctx.bezierCurveTo(5, -7, 6, -2, 0, 5);
      ctx.fill();
    };
    heart(c2);
    ctx.save(); ctx.translate(-0.5, -0.5); ctx.scale(0.82, 0.82); heart(c1); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(-2.2, -2.2, 1.2, 0, TAU); ctx.fill();
    ctx.restore();
  },

  drawCoin(ctx, x, y, kind = 'penny') {
    ctx.save(); ctx.translate(x, y);
    let c = '#e8c14a', d = '#b0902c';
    if (kind === 'nickel') { c = '#c8c8d0'; d = '#8a8a95'; }
    if (kind === 'dime') { c = '#d8d8e0'; d = '#9a9aa5'; }
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(0, 5, 5, 2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = d;
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.stroke();
    ctx.fillStyle = d; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 0);
    ctx.restore();
  },

  drawBomb(ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 6, 6, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2a2a2a';
    ctx.beginPath(); ctx.arc(0, 1, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(-2, -1, 2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8a7050'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.quadraticCurveTo(4, -8, 3, -10); ctx.stroke();
    ctx.fillStyle = '#ffcc33';
    ctx.beginPath(); ctx.arc(3, -10, 1.5, 0, TAU); ctx.fill();
    ctx.restore();
  },

  drawKey(ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(0, 6, 5, 2, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#e8c14a'; ctx.fillStyle = '#e8c14a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -3, 3, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(3, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(2.5, 6); ctx.stroke();
    ctx.restore();
  },

  drawPill(ctx, x, y, c1, c2) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5);
    ctx.fillStyle = c1 || '#e8e8e8';
    roundRect(ctx, -5, -3, 10, 6, 3); ctx.fill();
    ctx.fillStyle = c2 || '#d04040';
    ctx.beginPath(); roundRect(ctx, -5, -3, 5, 6, 3); ctx.fill();
    ctx.restore();
  },

  drawCard(ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#f0ead0'; roundRect(ctx, -4, -6, 8, 12, 1.5); ctx.fill();
    ctx.strokeStyle = '#c0a060'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#5a4a8a'; ctx.beginPath(); ctx.arc(0, -1, 2, 0, TAU); ctx.fill();
    ctx.restore();
  }
};
