'use strict';

// ---------- Main / bootstrap ----------
(function () {
  const canvas = document.getElementById('game');
  const overlay = document.getElementById('overlay');
  const pauseScreen = document.getElementById('pauseScreen');
  const gameoverScreen = document.getElementById('gameoverScreen');
  const charSelect = document.getElementById('charSelect');
  const startBtn = document.getElementById('startBtn');

  let game = null;
  let selectedChar = 'isaac';

  Input.init();
  Sound.init();

  // ---- build character select cards ----
  const order = ['isaac', 'magdalene', 'cain', 'judas', '???', 'eve', 'azazel', 'eden'];
  for (const key of order) {
    const c = CHARACTERS[key];
    const card = document.createElement('div');
    card.className = 'charCard' + (key === selectedChar ? ' sel' : '');
    card.dataset.key = key;
    const cv = document.createElement('canvas');
    cv.width = 48; cv.height = 48;
    const cx = cv.getContext('2d');
    cx.translate(24, 28);
    cx.scale(1.4, 1.4);
    Sprites.drawIsaac(cx, 0, 0, 'down', 0, { skin: c.skin, skinShade: c.skinShade, eye: c.eye });
    card.appendChild(cv);
    const nm = document.createElement('div'); nm.className = 'cn'; nm.textContent = c.name;
    const ds = document.createElement('div'); ds.className = 'cd'; ds.textContent = c.desc.replace('\n', ' · ');
    card.appendChild(nm); card.appendChild(ds);
    card.addEventListener('click', () => {
      selectedChar = key;
      document.querySelectorAll('.charCard').forEach(el => el.classList.remove('sel'));
      card.classList.add('sel');
      Sound.resume(); Sound.select();
    });
    charSelect.appendChild(card);
  }

  function startGame() {
    Sound.resume();
    RAND = new RNG((Math.random() * 1e9) | 0);
    game = new Game(canvas, selectedChar);
    overlay.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
  }

  startBtn.addEventListener('click', startGame);

  document.getElementById('resumeBtn').addEventListener('click', () => togglePause());
  document.getElementById('restartBtn').addEventListener('click', () => { pauseScreen.classList.add('hidden'); startGame(); });
  document.getElementById('goRestartBtn').addEventListener('click', () => { gameoverScreen.classList.add('hidden'); startGame(); });

  function togglePause() {
    if (!game) return;
    if (game.state === 'paused') {
      game.state = 'play';
      pauseScreen.classList.add('hidden');
      Sound.resume();
    } else if (game.state === 'play' || game.state === 'itemPickup') {
      game.state = 'paused';
      pauseScreen.classList.remove('hidden');
    }
  }

  // global pause key
  window.addEventListener('keydown', (e) => {
    if (e.key === 'p' || e.key === 'P') { if (game && game.state !== 'gameover') togglePause(); }
  });

  // game over callback
  window.__onGameOver = function (won, stats) {
    const title = document.getElementById('goTitle');
    const statsEl = document.getElementById('goStats');
    title.textContent = won ? '通关！' : '你死了';
    statsEl.innerHTML = `到达层数: ${stats.floor}<br>击杀数: ${stats.kills}<br>获得道具: ${stats.items}<br>用时: ${stats.time}`;
    gameoverScreen.classList.remove('hidden');
  };

  // ---- game loop (fixed timestep) ----
  let last = performance.now();
  let acc = 0;
  const STEP = 1000 / 60;
  function loop(now) {
    acc += now - last;
    last = now;
    if (acc > 200) acc = 200;
    if (game && (game.state !== 'paused')) {
      let steps = 0;
      while (acc >= STEP && steps < 5) { game.update(); acc -= STEP; steps++; }
    } else { acc = 0; }
    if (game) game.render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
