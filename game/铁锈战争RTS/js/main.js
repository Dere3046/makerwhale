/* ============================================================
   main.js — 启动引导 / 主循环 (window.MAIN)
   ============================================================ */
(function () {
  "use strict";

  const MAIN = {
    paused: false,
    speed: 1,
    speeds: [1, 2, 3],
    speedIdx: 0,
    difficulty: "normal",
    acc: 0,
    last: 0,
    STEP: 1000 / 60, // 逻辑步长(ms)

    boot() {
      window.UI.init();
      this._bindMenu();
      requestAnimationFrame(t => this.loop(t));
    },

    _bindMenu() {
      document.querySelectorAll(".diff-btn").forEach(b => {
        b.onclick = () => {
          document.querySelectorAll(".diff-btn").forEach(x => x.classList.remove("selected"));
          b.classList.add("selected");
          this.difficulty = b.dataset.diff;
        };
      });
      document.getElementById("btn-start").onclick = () => this.startGame();
      document.getElementById("btn-restart").onclick = () => location.reload();
      document.getElementById("btn-pause").onclick = () => this.togglePause();
      document.getElementById("btn-speed").onclick = () => this.cycleSpeed();
      document.getElementById("btn-help").onclick = () => {
        document.getElementById("modal-overlay").style.display = "flex";
        if (window.game) window.game.running = false;
      };
    },

    startGame() {
      document.getElementById("modal-overlay").style.display = "none";
      document.getElementById("endscreen").style.display = "none";
      if (!window.game) {
        const g = new window.Game();
        g.difficulty = this.difficulty;
        g.generateMap();
        g.setupBases();
        g.ai = new window.AI(1, this.difficulty);
        window.UI.onNewGame();
        g.running = true;
      } else {
        window.game.running = true;
      }
      this.paused = false;
      document.getElementById("btn-pause").textContent = "⏸";
    },

    togglePause() {
      if (!window.game || window.game.gameOver) return;
      this.paused = !this.paused;
      document.getElementById("btn-pause").textContent = this.paused ? "▶" : "⏸";
      window.UI.toast(this.paused ? "已暂停" : "继续");
    },
    cycleSpeed() {
      this.speedIdx = (this.speedIdx + 1) % this.speeds.length;
      this.speed = this.speeds[this.speedIdx];
      document.getElementById("btn-speed").textContent = this.speed + "x";
    },

    loop(t) {
      if (!this.last) this.last = t;
      let dt = t - this.last;
      this.last = t;
      if (dt > 250) dt = 250;

      const G = window.game;
      if (G && G.running && !this.paused && !G.gameOver) {
        this.acc += dt;
        let steps = 0;
        const maxSteps = 6 * this.speed;
        while (this.acc >= this.STEP && steps < maxSteps) {
          for (let s = 0; s < this.speed; s++) if (G.running && !G.gameOver) G.update();
          this.acc -= this.STEP;
          steps++;
        }
      } else {
        this.acc = 0;
      }

      if (G) {
        window.UI.updateCamera();
        window.UI.render();
      }
      requestAnimationFrame(tt => this.loop(tt));
    },
  };

  window.MAIN = MAIN;
  window.addEventListener("load", () => MAIN.boot());
})();
