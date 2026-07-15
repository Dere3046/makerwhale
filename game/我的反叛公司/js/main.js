/* ==========================================================
   main.js —— 标题界面 / 启动 / 背景动画
   ========================================================== */
"use strict";

(() => {
  const $ = id => document.getElementById(id);

  /* ---------- 标题背景：缓缓漂移的方块大地 ---------- */
  let titleRaf = null;
  function titleBgStart() {
    const c = $("titleBg");
    const g = c.getContext("2d");
    const TILES = ["grass", "grass2", "leaves", "dirt", "stone", "sand", "water", "farmland"];
    const rnd = TEX.mulberry(42);
    // 生成一大片瓦片
    const COLS = 90, ROWS = 60;
    const world = [];
    for (let y = 0; y < ROWS; y++) {
      world.push([]);
      for (let x = 0; x < COLS; x++) {
        let t = "grass";
        const n = Math.sin(x * 0.25) + Math.cos(y * 0.31) + rnd() * 1.4;
        if (n > 1.9) t = "leaves";
        else if (n > 1.4) t = "grass2";
        else if (n < -0.9) t = "water";
        else if (n < -0.5) t = "sand";
        else if (rnd() < 0.05) t = "farmland";
        else if (rnd() < 0.04) t = "dirt";
        world[y].push(t);
      }
    }
    function draw(t) {
      titleRaf = requestAnimationFrame(draw);
      c.width = innerWidth; c.height = innerHeight;
      g.imageSmoothingEnabled = false;
      const size = 42;
      const off = (t * 0.01) % size;
      g.save();
      g.translate(-off, -off * 0.6);
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const px = x * size, py = y * size;
          if (px > c.width + size || py > c.height + size) continue;
          g.drawImage(TEX.get(world[y][x]), px, py, size, size);
          g.fillStyle = "rgba(255,255,255,.05)";
          g.fillRect(px, py, size, 3);
          g.fillStyle = "rgba(0,0,0,.08)";
          g.fillRect(px, py + size - 3, size, 3);
        }
      }
      g.restore();
      // 暗角 + 压暗，突出标题
      const grad = g.createRadialGradient(c.width / 2, c.height / 2, 100, c.width / 2, c.height / 2, c.width * 0.7);
      grad.addColorStop(0, "rgba(0,0,0,.25)");
      grad.addColorStop(1, "rgba(0,0,0,.72)");
      g.fillStyle = grad;
      g.fillRect(0, 0, c.width, c.height);
    }
    draw(0);
  }
  function titleBgStop() {
    cancelAnimationFrame(titleRaf);
  }

  /* ---------- 趣味语 ---------- */
  function rollSplash() {
    $("splashText").textContent = SPLASHES[(Math.random() * SPLASHES.length) | 0];
  }

  /* ---------- 启动游戏 ---------- */
  function startGame() {
    SFX.ensure();
    SFX.play("levelup");
    if (SFX.musicOn) SFX.startMusic();
    titleBgStop();
    $("titleScreen").classList.add("hidden");
    $("gameScreen").classList.remove("hidden");

    Game.newGame();
    MAP.attach($("mapCanvas"));
    setTimeout(() => MAP.resize(), 50);
    UI.init();
    UI.dirtyAll();
    UI.updateNews();
    Game.start();
  }

  /* ---------- 绑定标题按钮 ---------- */
  window.addEventListener("DOMContentLoaded", () => {
    rollSplash();
    setInterval(rollSplash, 6000);
    titleBgStart();

    $("btnNewGame").onclick = () => startGame();
    $("btnHowTo").onclick = () => {
      SFX.ensure(); SFX.play("open");
      $("howtoModal").classList.remove("hidden");
    };
    $("btnCredits").onclick = () => {
      SFX.ensure(); SFX.play("open");
      $("creditsModal").classList.remove("hidden");
    };
    $("btnToggleMusicTitle").onclick = () => {
      SFX.ensure();
      const on = SFX.toggleMusic();
      $("btnToggleMusicTitle").textContent = "音乐：" + (on ? "开" : "关");
      SFX.play("click");
    };

    // 悬停音效（全局按钮）
    document.addEventListener("mouseover", e => {
      if (e.target.closest && e.target.closest("button:not(:disabled)")) SFX.play("hover");
    });
  });
})();
