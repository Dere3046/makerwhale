OS.registerApp("shooter", {
  title: "太空射击", menuName: "太空射击", iconClass: "ic-game", icon: ICONS.game,
  width: 820, height: 540, minW: 480, minH: 360,
  mount(content, rec) {
    content.innerHTML = `
      <div class="game-wrap">
        <canvas class="game-canvas"></canvas>
        <div class="game-hud">
          <div>得分 <b id="g-score">0</b> &nbsp;·&nbsp; 波次 <b id="g-wave">1</b></div>
          <div class="hud-hp">护盾 <div class="hud-bar"><div class="hud-bar-fill" id="g-hp"></div></div></div>
        </div>
        <div class="game-overlay" id="g-overlay">
          <h2>星际防线</h2>
          <p>驾驶你的战机抵御来袭的敌舰。击落敌人得分，别让它们突破你的护盾！</p>
          <div class="game-keys"><kbd>W A S D</kbd> / <kbd>方向键</kbd> 移动 · <kbd>空格</kbd> 或 <kbd>鼠标</kbd> 射击</div>
          <button class="game-btn" id="g-start">开始游戏</button>
        </div>
      </div>`;

    if (typeof THREE === "undefined") {
      content.querySelector("#g-overlay").innerHTML = '<h2>无法加载</h2><p>3D 引擎 (Three.js) 未能加载，请检查网络连接后重新打开。</p>';
      return {};
    }

    const canvas = content.querySelector(".game-canvas");
    const wrap = content.querySelector(".game-wrap");
    const overlay = content.querySelector("#g-overlay");
    const scoreEl = content.querySelector("#g-score");
    const waveEl = content.querySelector("#g-wave");
    const hpEl = content.querySelector("#g-hp");

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05060f, 0.011);

    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
    camera.position.set(0, 3.2, 14);
    camera.lookAt(0, 0, -20);

    scene.add(new THREE.AmbientLight(0x556688, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(4, 8, 10); scene.add(key);
    const rim = new THREE.PointLight(0x7b2ff7, 2, 60); rim.position.set(-8, 4, -6); scene.add(rim);
    const rim2 = new THREE.PointLight(0xf107a3, 1.6, 60); rim2.position.set(8, -2, -10); scene.add(rim2);

    // Starfield
    const starGeo = new THREE.BufferGeometry();
    const STAR = 900;
    const sp = new Float32Array(STAR * 3);
    for (let i = 0; i < STAR; i++) { sp[i * 3] = (Math.random() - 0.5) * 120; sp[i * 3 + 1] = (Math.random() - 0.5) * 80; sp[i * 3 + 2] = -Math.random() * 260; }
    starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xafc4ff, size: 0.32, transparent: true, opacity: 0.9 }));
    scene.add(stars);

    // Player ship
    const ship = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2fa4ff, metalness: 0.7, roughness: 0.3, emissive: 0x0a2a55, emissiveIntensity: 0.6 });
    const fin = new THREE.MeshStandardMaterial({ color: 0xf107a3, metalness: 0.6, roughness: 0.4, emissive: 0x50002f, emissiveIntensity: 0.5 });
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 6), bodyMat); hull.rotation.x = -Math.PI / 2; ship.add(hull);
    const wingGeo = new THREE.BoxGeometry(2.6, 0.12, 0.9);
    const wing = new THREE.Mesh(wingGeo, fin); wing.position.z = 0.4; ship.add(wing);
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2299cc, emissiveIntensity: 0.8, metalness: 0.4, roughness: 0.1 })); cockpit.position.set(0, 0.18, -0.1); ship.add(cockpit);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x66ccff });
    const thrustL = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.9, 8), glowMat); thrustL.rotation.x = Math.PI / 2; thrustL.position.set(-0.5, 0, 1.2); ship.add(thrustL);
    const thrustR = thrustL.clone(); thrustR.position.x = 0.5; ship.add(thrustR);
    ship.position.set(0, 0, 8);
    scene.add(ship);

    const BOUND_X = 11, BOUND_Y = 6.4;
    const bullets = [], enemies = [], particles = [], eBullets = [];
    const game = { running: false, over: false, score: 0, wave: 1, hp: 100, spawnT: 0, spawnGap: 1.05, waveKills: 0, waveNeed: 6, shootCD: 0 };
    const keys = {};
    const mouse = { x: 0, active: false, down: false };

    function makeEnemy() {
      const g = new THREE.Group();
      const type = Math.random() < 0.28 ? "heavy" : "light";
      const color = type === "heavy" ? 0xff4d6d : 0xffd166;
      const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.35, emissive: color, emissiveIntensity: 0.45 });
      const core = new THREE.Mesh(type === "heavy" ? new THREE.IcosahedronGeometry(0.95, 0) : new THREE.OctahedronGeometry(0.7, 0), mat);
      g.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(type === "heavy" ? 1.15 : 0.9, 0.08, 8, 24), new THREE.MeshBasicMaterial({ color }));
      ring.rotation.x = Math.PI / 2; g.add(ring);
      g.position.set((Math.random() - 0.5) * BOUND_X * 1.7, (Math.random() - 0.5) * BOUND_Y * 1.5, -120 - Math.random() * 40);
      g.userData = { type, hp: type === "heavy" ? 3 : 1, speed: (type === "heavy" ? 9 : 13) + game.wave * 0.8, spin: (Math.random() - 0.5) * 3, drift: (Math.random() - 0.5) * 2, fireCD: 1 + Math.random() * 2, radius: type === "heavy" ? 1.2 : 0.9, core, ring };
      scene.add(g); enemies.push(g);
    }

    function spawnBullet() {
      const geo = new THREE.CapsuleGeometry ? new THREE.CylinderGeometry(0.09, 0.09, 0.9, 6) : new THREE.CylinderGeometry(0.09, 0.09, 0.9, 6);
      const b = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x66ffcc }));
      b.rotation.x = Math.PI / 2;
      b.position.copy(ship.position); b.position.z -= 1.4;
      b.userData = { vz: -80 };
      scene.add(b); bullets.push(b);
      addFlash(ship.position.x, ship.position.y, ship.position.z - 1.4, 0x66ffcc, 4);
    }

    function enemyShoot(e) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5e5e }));
      b.position.copy(e.position);
      const dir = new THREE.Vector3().subVectors(ship.position, e.position).normalize();
      b.userData = { v: dir.multiplyScalar(28 + game.wave) };
      scene.add(b); eBullets.push(b);
    }

    function addFlash(x, y, z, color, n) {
      for (let i = 0; i < n; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.12 + Math.random() * 0.16, 6, 6), new THREE.MeshBasicMaterial({ color, transparent: true }));
        p.position.set(x, y, z);
        p.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12), life: 0.5 + Math.random() * 0.3, age: 0 };
        scene.add(p); particles.push(p);
      }
    }
    function explode(x, y, z, color) { addFlash(x, y, z, color, 18); }

    function updateHUD() {
      scoreEl.textContent = game.score;
      waveEl.textContent = game.wave;
      hpEl.style.width = Math.max(0, game.hp) + "%";
      hpEl.style.background = game.hp > 50 ? "linear-gradient(90deg,#30d158,#ffd60a)" : game.hp > 25 ? "linear-gradient(90deg,#ffd60a,#ff9f0a)" : "linear-gradient(90deg,#ff9f0a,#ff375f)";
    }

    function reset() {
      [...bullets, ...enemies, ...particles, ...eBullets].forEach((o) => scene.remove(o));
      bullets.length = enemies.length = particles.length = eBullets.length = 0;
      Object.assign(game, { running: true, over: false, score: 0, wave: 1, hp: 100, spawnT: 0, spawnGap: 1.05, waveKills: 0, waveNeed: 6, shootCD: 0 });
      ship.position.set(0, 0, 8);
      updateHUD();
    }

    function endGame(win) {
      game.running = false; game.over = true;
      overlay.classList.remove("hidden");
      overlay.innerHTML = `<h2>${win ? "任务达成" : "战机损毁"}</h2>
        <p>${win ? "你成功守住了防线！" : "护盾被击穿了……"} 最终得分 <b>${game.score}</b>，抵达第 <b>${game.wave}</b> 波。</p>
        <button class="game-btn" id="g-restart">再来一局</button>`;
      overlay.querySelector("#g-restart").addEventListener("click", start);
    }

    function start() {
      overlay.classList.add("hidden");
      reset();
    }

    // Input
    const onKeyDown = (e) => { if (rec.el.classList.contains("focused")) { keys[e.key.toLowerCase()] = true; if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(e.key.toLowerCase())) e.preventDefault(); } };
    const onKeyUp = (e) => { keys[e.key.toLowerCase()] = false; };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("mousemove", (e) => { const r = canvas.getBoundingClientRect(); mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.y = -(((e.clientY - r.top) / r.height) * 2 - 1); mouse.active = true; });
    canvas.addEventListener("mousedown", () => { mouse.down = true; });
    canvas.addEventListener("mouseup", () => { mouse.down = false; });
    canvas.addEventListener("mouseleave", () => { mouse.down = false; });
    content.querySelector("#g-start").addEventListener("click", start);

    function resize() {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }

    const clock = new THREE.Clock();
    let raf = null;

    function loop() {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      stars.position.z = (t * 6) % 60;
      thrustL.scale.y = thrustR.scale.y = 1 + Math.sin(t * 30) * 0.3;
      rim.position.x = Math.sin(t) * 8; rim2.position.x = Math.cos(t * 0.8) * 8;

      if (game.running) {
        // movement
        let dx = 0, dy = 0;
        if (keys["a"] || keys["arrowleft"]) dx -= 1;
        if (keys["d"] || keys["arrowright"]) dx += 1;
        if (keys["w"] || keys["arrowup"]) dy += 1;
        if (keys["s"] || keys["arrowdown"]) dy -= 1;
        const spd = 22;
        ship.position.x += dx * spd * dt;
        ship.position.y += dy * spd * dt;
        if (mouse.active && dx === 0 && dy === 0) {
          ship.position.x += (mouse.x * BOUND_X - ship.position.x) * Math.min(1, dt * 8);
          ship.position.y += (mouse.y * BOUND_Y - ship.position.y) * Math.min(1, dt * 8);
        }
        ship.position.x = Math.max(-BOUND_X, Math.min(BOUND_X, ship.position.x));
        ship.position.y = Math.max(-BOUND_Y, Math.min(BOUND_Y, ship.position.y));
        ship.rotation.z = -dx * 0.4 + (mouse.active && dx === 0 ? -(mouse.x) * 0.25 : 0);
        ship.rotation.x = -Math.PI / 2 * 0 + dy * 0.12;

        // shooting
        game.shootCD -= dt;
        if ((keys[" "] || mouse.down) && game.shootCD <= 0) { spawnBullet(); game.shootCD = 0.16; }

        // spawn
        game.spawnT -= dt;
        if (game.spawnT <= 0) { makeEnemy(); game.spawnT = Math.max(0.35, game.spawnGap - game.wave * 0.05); }

        // bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i]; b.position.z += b.userData.vz * dt;
          if (b.position.z < -140) { scene.remove(b); bullets.splice(i, 1); }
        }
        // enemy bullets
        for (let i = eBullets.length - 1; i >= 0; i--) {
          const b = eBullets[i]; b.position.addScaledVector(b.userData.v, dt);
          if (b.position.distanceTo(ship.position) < 1.1) { scene.remove(b); eBullets.splice(i, 1); damage(8); continue; }
          if (b.position.z > 16 || b.position.z < -150) { scene.remove(b); eBullets.splice(i, 1); }
        }
        // enemies
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i], u = e.userData;
          e.position.z += u.speed * dt;
          e.position.x += Math.sin(t + i) * u.drift * dt;
          u.core.rotation.x += u.spin * dt; u.core.rotation.y += u.spin * 0.7 * dt;
          e.userData.ring.rotation.z += dt * 2;
          u.fireCD -= dt;
          if (u.fireCD <= 0 && e.position.z < 4 && e.position.z > -60) { enemyShoot(e); u.fireCD = 1.6 + Math.random() * 2; }

          // hit by bullet?
          let killed = false;
          for (let j = bullets.length - 1; j >= 0; j--) {
            if (bullets[j].position.distanceTo(e.position) < u.radius + 0.5) {
              scene.remove(bullets[j]); bullets.splice(j, 1);
              u.hp -= 1; addFlash(e.position.x, e.position.y, e.position.z, 0xffffff, 3);
              if (u.hp <= 0) killed = true;
              break;
            }
          }
          if (killed) {
            explode(e.position.x, e.position.y, e.position.z, u.type === "heavy" ? 0xff4d6d : 0xffd166);
            scene.remove(e); enemies.splice(i, 1);
            game.score += u.type === "heavy" ? 30 : 10;
            game.waveKills++;
            if (game.waveKills >= game.waveNeed) { game.wave++; game.waveKills = 0; game.waveNeed += 3; game.hp = Math.min(100, game.hp + 12); }
            updateHUD();
            continue;
          }
          // reached player
          if (e.position.z > 9) {
            explode(e.position.x, e.position.y, e.position.z, 0xff4d6d);
            scene.remove(e); enemies.splice(i, 1);
            damage(u.type === "heavy" ? 22 : 14);
          } else if (e.position.distanceTo(ship.position) < u.radius + 1) {
            explode(e.position.x, e.position.y, e.position.z, 0xff4d6d);
            scene.remove(e); enemies.splice(i, 1);
            damage(25);
          }
        }
      }

      // particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.userData.age += dt;
        p.position.addScaledVector(p.userData.v, dt);
        p.userData.v.multiplyScalar(0.94);
        const k = 1 - p.userData.age / p.userData.life;
        p.material.opacity = Math.max(0, k); p.scale.setScalar(Math.max(0.01, k));
        if (p.userData.age >= p.userData.life) { scene.remove(p); particles.splice(i, 1); }
      }

      renderer.render(scene, camera);
    }

    function damage(v) {
      if (!game.running) return;
      game.hp -= v; updateHUD();
      wrap.animate([{ filter: "brightness(1.8) saturate(1.4)" }, { filter: "brightness(1)" }], { duration: 200 });
      if (game.hp <= 0) { game.hp = 0; updateHUD(); explode(ship.position.x, ship.position.y, ship.position.z, 0x66ccff); endGame(false); }
    }

    updateHUD();
    setTimeout(resize, 30);
    loop();

    return {
      onResize: resize,
      onFocus: resize,
      onClose() {
        if (raf) cancelAnimationFrame(raf);
        document.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("keyup", onKeyUp);
        scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); } });
        renderer.dispose();
      },
    };
  },
});
