// Main controller: input, UI, progress, game loop.
(function () {
  const canvas = document.getElementById('game');
  const game = new Game(canvas);

  // ---------- Progress (localStorage) ----------
  const SAVE_KEY = 'cuttherope_progress_v1';
  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || { stars: {}, unlocked: 1 }; }
    catch (e) { return { stars: {}, unlocked: 1 }; }
  }
  function saveProgress(p) { localStorage.setItem(SAVE_KEY, JSON.stringify(p)); }
  let progress = loadProgress();

  // ---------- DOM refs ----------
  const $ = id => document.getElementById(id);
  const hud = $('hud');
  const startMenu = $('start-menu');
  const levelSelect = $('level-select');
  const winScreen = $('win-screen');
  const loseScreen = $('lose-screen');
  const pauseScreen = $('pause-screen');
  const levelGrid = $('level-grid');
  const levelLabel = $('level-label');

  function show(el) { el.classList.remove('hidden'); }
  function hide(el) { el.classList.add('hidden'); }
  function hideAllOverlays() { [startMenu, levelSelect, winScreen, loseScreen, pauseScreen].forEach(hide); }

  // ---------- Level select grid ----------
  function buildLevelGrid() {
    levelGrid.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const cell = document.createElement('div');
      cell.className = 'level-cell';
      const locked = (i + 1) > progress.unlocked;
      if (locked) cell.classList.add('locked');
      const stars = progress.stars[i] || 0;
      cell.innerHTML = `<span class="lvnum">${i + 1}</span>` +
        `<span class="mini-stars">${'★'.repeat(stars)}<span class="empty">${'★'.repeat(3 - stars)}</span></span>`;
      if (!locked) cell.addEventListener('click', () => { Sound.sfx.button(); startLevel(i); });
      levelGrid.appendChild(cell);
    });
  }

  // ---------- HUD stars ----------
  function updateHudStars(n) {
    document.querySelectorAll('#stars-hud .star-slot').forEach((el, i) => {
      el.classList.toggle('filled', i < n);
    });
  }

  // ---------- Flow ----------
  function startLevel(i) {
    Sound.resume();
    hideAllOverlays();
    show(hud);
    game.loadLevel(i);
    levelLabel.textContent = `关卡 ${i + 1}`;
    updateHudStars(0);
  }

  game.onWin = (stars) => {
    // save
    const prev = progress.stars[game.levelIndex] || 0;
    if (stars > prev) progress.stars[game.levelIndex] = stars;
    if (game.levelIndex + 2 > progress.unlocked && game.levelIndex + 1 < LEVELS.length)
      progress.unlocked = game.levelIndex + 2;
    saveProgress(progress);
    // show win screen
    hide(hud);
    document.querySelectorAll('.wstar').forEach((el, i) => {
      el.classList.toggle('on', i < stars);
    });
    $('win-score').textContent = `收集星星: ${stars} / 3`;
    $('win-title').textContent = stars === 3 ? '完美通关！' : '过关！';
    const isLast = game.levelIndex >= LEVELS.length - 1;
    $('btn-next').style.display = isLast ? 'none' : 'block';
    show(winScreen);
  };

  game.onLose = () => {
    hide(hud);
    show(loseScreen);
  };

  // ---------- Input: cutting ----------
  let dragging = false;
  let lastPt = null;

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return { sx: t.clientX - rect.left, sy: t.clientY - rect.top };
  }

  function pointerDown(e) {
    if (game.state !== 'playing') return;
    Sound.resume();
    dragging = true;
    const { sx, sy } = getPos(e);
    const w = game.screenToWorld(sx, sy);
    lastPt = w;
    game.mouseTrail = [w];
    // tap on bubble to pop
    tryPopBubble(w);
    e.preventDefault();
  }

  function pointerMove(e) {
    if (!dragging || game.state !== 'playing') return;
    const { sx, sy } = getPos(e);
    const w = game.screenToWorld(sx, sy);
    if (lastPt) {
      game.cutLine(lastPt.x, lastPt.y, w.x, w.y);
      tryPopBubbleLine(lastPt, w);
    }
    lastPt = w;
    game.mouseTrail.push(w);
    if (game.mouseTrail.length > 12) game.mouseTrail.shift();
    e.preventDefault();
  }

  function pointerUp(e) {
    dragging = false;
    lastPt = null;
    e.preventDefault();
  }

  function tryPopBubble(w) {
    if (!game.bubbles) return;
    for (const b of game.bubbles) {
      if (!b.popped && Math.hypot(w.x - b.x, w.y - b.y) < b.r + 10) {
        game.popBubble(b);
      }
    }
  }
  function tryPopBubbleLine(a, b) {
    if (!game.bubbles) return;
    for (const bub of game.bubbles) {
      if (bub.popped) continue;
      if (distToSegment(bub.x, bub.y, a.x, a.y, b.x, b.y) < bub.r) {
        game.popBubble(bub);
      }
    }
  }

  canvas.addEventListener('mousedown', pointerDown);
  window.addEventListener('mousemove', pointerMove);
  window.addEventListener('mouseup', pointerUp);
  canvas.addEventListener('touchstart', pointerDown, { passive: false });
  canvas.addEventListener('touchmove', pointerMove, { passive: false });
  canvas.addEventListener('touchend', pointerUp, { passive: false });

  // fade cut trail when idle
  setInterval(() => {
    if (!dragging && game.mouseTrail.length > 0) game.mouseTrail.shift();
  }, 30);

  // ---------- Buttons ----------
  $('btn-play').addEventListener('click', () => { Sound.sfx.button(); startLevel(0); });
  $('btn-levels').addEventListener('click', () => { Sound.sfx.button(); buildLevelGrid(); hide(startMenu); show(levelSelect); });
  $('btn-back').addEventListener('click', () => { Sound.sfx.button(); hide(levelSelect); show(startMenu); });
  $('btn-restart').addEventListener('click', () => { Sound.sfx.button(); game.restart(); updateHudStars(0); });
  $('btn-menu').addEventListener('click', () => { Sound.sfx.button(); game.state = 'paused'; show(pauseScreen); });
  $('btn-resume').addEventListener('click', () => { Sound.sfx.button(); hide(pauseScreen); game.state = 'playing'; });
  $('btn-pause-restart').addEventListener('click', () => { Sound.sfx.button(); hide(pauseScreen); game.restart(); updateHudStars(0); });
  $('btn-pause-menu').addEventListener('click', () => { Sound.sfx.button(); hide(pauseScreen); hide(hud); buildLevelGrid(); show(levelSelect); });
  $('btn-next').addEventListener('click', () => { Sound.sfx.button(); startLevel(Math.min(game.levelIndex + 1, LEVELS.length - 1)); });
  $('btn-replay').addEventListener('click', () => { Sound.sfx.button(); startLevel(game.levelIndex); });
  $('btn-tomenu').addEventListener('click', () => { Sound.sfx.button(); hide(winScreen); buildLevelGrid(); show(levelSelect); });
  $('btn-retry').addEventListener('click', () => { Sound.sfx.button(); startLevel(game.levelIndex); });
  $('btn-lose-menu').addEventListener('click', () => { Sound.sfx.button(); hide(loseScreen); buildLevelGrid(); show(levelSelect); });
  $('chk-sound').addEventListener('change', e => Sound.setEnabled(e.target.checked));

  window.addEventListener('resize', () => game.resize());

  // ---------- Om Nom preview on menu ----------
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = 120; previewCanvas.height = 120;
  $('omnom-preview').appendChild(previewCanvas);
  const pctx = previewCanvas.getContext('2d');
  function drawPreview(t) {
    pctx.clearRect(0, 0, 120, 120);
    pctx.save();
    pctx.translate(60, 65);
    const s = 0.85 + Math.sin(t * 3) * 0.03;
    pctx.scale(s, s);
    const R = 48;
    const bg = pctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.3, 0, 0, R);
    bg.addColorStop(0, '#8ee06a'); bg.addColorStop(0.7, '#5cb84a'); bg.addColorStop(1, '#3e9a34');
    pctx.fillStyle = bg;
    pctx.beginPath(); pctx.arc(0, 0, R, 0, 6.2832); pctx.fill();
    pctx.fillStyle = '#3e9a34';
    pctx.beginPath(); pctx.ellipse(-R * 0.5, R * 0.85, 14, 9, 0, 0, 6.2832); pctx.fill();
    pctx.beginPath(); pctx.ellipse(R * 0.5, R * 0.85, 14, 9, 0, 0, 6.2832); pctx.fill();
    pctx.strokeStyle = '#2e6a24'; pctx.lineWidth = 3; pctx.lineCap = 'round';
    pctx.beginPath(); pctx.arc(0, R * 0.1, 18, 0.2, Math.PI - 0.2); pctx.stroke();
    const blink = (Math.sin(t * 1.7) > 0.96) ? 0.15 : 1;
    for (const ex of [-16, 16]) {
      pctx.fillStyle = '#fff';
      pctx.beginPath(); pctx.ellipse(ex, -R * 0.5, 12, 15, 0, 0, 6.2832); pctx.fill();
      pctx.strokeStyle = '#3e9a34'; pctx.lineWidth = 2; pctx.stroke();
      pctx.fillStyle = '#222';
      pctx.save(); pctx.translate(ex + Math.sin(t) * 3, -R * 0.5); pctx.scale(1, blink);
      pctx.beginPath(); pctx.arc(0, 0, 5, 0, 6.2832); pctx.fill(); pctx.restore();
    }
    pctx.restore();
  }

  // ---------- Game loop ----------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    game.update(dt);
    game.render();
    if (!startMenu.classList.contains('hidden')) drawPreview(now / 1000);
    requestAnimationFrame(loop);
  }

  // init
  Sound.init();
  buildLevelGrid();
  requestAnimationFrame(loop);
})();
