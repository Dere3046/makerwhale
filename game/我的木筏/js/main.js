/* ===== 主循环：初始化 / 交互 / 存档 / 菜单 ===== */
(function () {
  'use strict';

  const SAVE_KEY = 'blockraft_save_v1';

  let renderer, scene, camera;
  let running = false, paused = false;
  let lastT = 0, elapsed = 0;
  let pointerLocked = false;

  /* ---------- 初始化 ---------- */
  function setup() {
    const canvas = document.getElementById('game-canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
    scene.add(camera);

    World.init(scene);
    Raft.init(scene);
    Shark.init(scene);
    UI.init();
    Player.init(scene, camera);
    UI.refreshHotbar();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    bindInput();
    bindMenu();

    document.getElementById('btn-continue').style.display =
      localStorage.getItem(SAVE_KEY) ? 'block' : 'none';

    requestAnimationFrame(loop);
  }

  /* ---------- 输入 ---------- */
  function bindInput() {
    const canvas = renderer.domElement;

    document.addEventListener('pointerlockchange', () => {
      pointerLocked = document.pointerLockElement === canvas;
      if (!pointerLocked && running && !UI.invOpen && !paused) showPause(true);
    });

    document.addEventListener('mousemove', e => {
      if (!pointerLocked || UI.invOpen) return;
      const p = Player.data;
      p.yaw -= e.movementX * 0.0024;
      p.pitch -= e.movementY * 0.0024;
      p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch));
    });

    document.addEventListener('mousedown', e => {
      if (!running || paused || UI.invOpen || !pointerLocked) return;
      if (e.button === 0) onPrimary();
      else if (e.button === 2) onSecondary();
    });

    document.addEventListener('keydown', e => {
      if (!running) return;
      const p = Player.data;

      if (e.code === 'Escape') return; // pointerlockchange 处理

      if (e.code === 'KeyE') {
        if (paused) return;
        const open = UI.toggleInventory();
        if (open) document.exitPointerLock();
        else renderer.domElement.requestPointerLock();
        return;
      }

      if (paused || UI.invOpen) return;

      if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.slice(5));
        if (n >= 1 && n <= 9) {
          p.hotbarIndex = n - 1;
          UI.refreshHotbar();
          UI.showHeldName();
          AudioSys.play('click');
        }
      }
      if (e.code === 'KeyR') {
        const held = Player.heldItem();
        if (held && GameData.ITEMS[held.id].tool === 'hammer') {
          p.buildPiece = (p.buildPiece + 1) % GameData.BUILD_PIECES.length;
          AudioSys.play('click');
        }
      }
      if (e.code === 'KeyQ') {
        const held = Player.heldItem();
        if (held) {
          held.num -= 1;
          if (held.num <= 0) p.inventory[p.hotbarIndex] = null;
          UI.refreshHotbar();
          AudioSys.play('swing');
        }
      }
    });

    document.addEventListener('wheel', e => {
      if (!running || paused || UI.invOpen) return;
      const p = Player.data;
      p.hotbarIndex = (p.hotbarIndex + (e.deltaY > 0 ? 1 : -1) + 9) % 9;
      UI.refreshHotbar();
      UI.showHeldName();
    });
  }

  /* ---------- 左键：使用工具 ---------- */
  function onPrimary() {
    const p = Player.data;
    const held = Player.heldItem();
    const def = held ? GameData.ITEMS[held.id] : null;
    const tool = def ? def.tool : null;
    p.swingT = 1;

    if (tool === 'hook') { Player.throwHook(); return; }
    if (tool === 'rod') { Player.castRod(); return; }

    if (tool === 'hammer') {
      const info = aimBuild();
      if (info) {
        const piece = GameData.BUILD_PIECES[p.buildPiece];
        if (canAfford(piece.cost)) {
          for (const [cid, cn] of Object.entries(piece.cost)) Player.consume(cid, cn);
          info.action();
          Player.damageHeldTool(1);
          UI.refreshBuildPanel();
        } else {
          UI.toast('材料不够！', null);
          AudioSys.play('click');
        }
      }
      return;
    }

    if (tool === 'spear') {
      AudioSys.play('spear');
      const hit = Shark.hit(def.damage, p.pos);
      if (hit) Player.damageHeldTool(1);
      return;
    }

    if (tool === 'axe') {
      const tree = aimTree();
      if (tree) {
        AudioSys.play('chop');
        tree.hp -= 1;
        tree.group.rotation.z = (Math.random() - 0.5) * 0.06;
        setTimeout(() => { tree.group.rotation.z = 0; }, 120);
        Player.damageHeldTool(1);
        if (tree.hp <= 0 && !tree.chopped) {
          tree.chopped = true;
          tree.group.visible = false;
          Player.give('log', 2 + (Math.random() * 2 | 0));
          Player.give('palmLeaf', 2 + (Math.random() * 3 | 0));
          if (tree.cocos.length) Player.give('coconut', tree.cocos.length);
          AudioSys.play('place');
        }
        return;
      }
      AudioSys.play('swing');
      return;
    }

    // 空手/其他：捡近处漂浮物 或 捡石头
    const fl = World.data.flotsam;
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const dir = Player.getLookDir();
    for (let i = fl.length - 1; i >= 0; i--) {
      const fp = fl[i].mesh.position;
      const d = fp.distanceTo(eye);
      if (d < 3.5) {
        const toward = fp.clone().sub(eye).normalize();
        if (toward.dot(dir) > 0.7) { Player.collectFlotsam(i); return; }
      }
    }
    const stone = aimStone();
    if (stone) {
      stone.taken = true;
      stone.mesh.visible = false;
      Player.give('stone', 1);
      AudioSys.play('stone');
      return;
    }
    AudioSys.play('swing');
  }

  /* ---------- 右键：交互 / 放置 / 吃喝 ---------- */
  function onSecondary() {
    const p = Player.data;
    const held = Player.heldItem();
    const def = held ? GameData.ITEMS[held.id] : null;

    // 1. 与设备交互
    const eq = aimEquipment();
    if (eq) { interactEquipment(eq); return; }

    // 2. 放置设备
    if (def && def.place) {
      const tile = Raft.tileAt(aimPoint().x, aimPoint().z);
      if (tile && !tile.equip && !tile.stairs) {
        if (Raft.placeEquipment(tile, def.place)) {
          held.num -= 1;
          if (held.num <= 0) p.inventory[p.hotbarIndex] = null;
          UI.refreshHotbar();
        }
      } else {
        UI.toast('要放在空的木筏地基上', null);
      }
      return;
    }

    // 3. 空杯舀水
    if (held && held.id === 'cupEmpty') {
      const eye = camera.getWorldPosition(new THREE.Vector3());
      const dir = Player.getLookDir();
      if (dir.y < -0.2 || p.inWater) {
        p.inventory[p.hotbarIndex] = { id: 'cupSalt', num: 1 };
        UI.refreshHotbar();
        AudioSys.play('splashSmall');
        UI.toast('舀了一杯盐水（需要净水器提纯）', 'cupSalt');
        return;
      }
    }

    // 4. 吃喝
    if (Player.useConsumable()) return;
  }

  /* ---------- 瞄准辅助 ---------- */
  function aimPoint() {
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const dir = Player.getLookDir();
    // 与木筏平面(y≈raftY)求交，否则取前方 3.5m
    const raftY = Raft.data.group.position.y;
    if (Math.abs(dir.y) > 0.05) {
      const t = (raftY - eye.y) / dir.y;
      if (t > 0 && t < 8) return eye.clone().addScaledVector(dir, t);
    }
    return eye.clone().addScaledVector(dir, 3.5);
  }

  function aimBuild() {
    const p = Player.data;
    const piece = GameData.BUILD_PIECES[p.buildPiece];
    return Raft.tryBuild(piece.id, aimPoint(), p.pos);
  }

  function aimEquipment() {
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const dir = Player.getLookDir();
    let best = null, bestD = 3.2;
    for (const eq of Raft.data.equipment) {
      const wp = eq.mesh.getWorldPosition(new THREE.Vector3());
      wp.y += 0.5;
      const d = wp.distanceTo(eye);
      if (d < bestD) {
        const toward = wp.clone().sub(eye).normalize();
        if (toward.dot(dir) > 0.75) { best = eq; bestD = d; }
      }
    }
    return best;
  }

  function aimTree() {
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const dir = Player.getLookDir();
    for (const isl of World.data.islands) {
      for (const tree of isl.trees) {
        if (tree.chopped) continue;
        const wp = tree.group.getWorldPosition(new THREE.Vector3());
        wp.y += 2;
        if (wp.distanceTo(eye) < 3.5) {
          const toward = wp.clone().sub(eye).normalize();
          if (toward.dot(dir) > 0.5) return tree;
        }
      }
    }
    return null;
  }

  function aimStone() {
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const dir = Player.getLookDir();
    for (const isl of World.data.islands) {
      for (const st of isl.stones) {
        if (st.taken) continue;
        const wp = st.mesh.getWorldPosition(new THREE.Vector3());
        if (wp.distanceTo(eye) < 3.5) {
          const toward = wp.clone().sub(eye).normalize();
          if (toward.dot(dir) > 0.6) return st;
        }
      }
    }
    return null;
  }

  /* ---------- 设备交互 ---------- */
  function interactEquipment(eq) {
    const p = Player.data;
    const held = Player.heldItem();

    if (eq.type === 'purifier') {
      if (eq.freshReady) {
        eq.freshReady = false; eq.hasSaltCup = false; eq.purifyT = 0;
        Player.give('cupFresh', 1);
        AudioSys.play('pickup');
      } else if (!eq.hasSaltCup && held && held.id === 'cupSalt') {
        eq.hasSaltCup = true; eq.purifyT = 0;
        p.inventory[p.hotbarIndex] = null;
        UI.refreshHotbar();
        AudioSys.play('splashSmall');
        UI.toast('盐水正在蒸馏…', 'purifier');
      } else if (eq.hasSaltCup) {
        UI.toast('净水器工作中…', 'purifier');
      } else {
        UI.toast('需要一杯盐水', 'cupSalt');
      }
      return;
    }

    if (eq.type === 'grill' || eq.type === 'furnace') {
      const accepted = eq.type === 'furnace'
        ? ['scrap']
        : ['fishRaw', 'potato', 'sharkMeat'];
      if (eq.cookedReady) {
        Player.give(eq.cookedReady, 1);
        eq.cookedReady = null; eq.cookT = 0;
        AudioSys.play('pickup');
      } else if (!eq.cooking && held && accepted.includes(held.id)) {
        eq.cooking = held.id; eq.cookT = 0;
        held.num -= 1;
        if (held.num <= 0) p.inventory[p.hotbarIndex] = null;
        UI.refreshHotbar();
        AudioSys.play('place');
        UI.toast((eq.type === 'furnace' ? '开始熔炼…' : '开始烤制…'), GameData.ITEMS[eq.cooking].icon);
      } else if (eq.cooking) {
        UI.toast('还没好…', null);
      } else {
        UI.toast(eq.type === 'furnace' ? '放入废金属熔炼' : '放上生食烤制', null);
      }
      return;
    }

    if (eq.type === 'bed') {
      const dn = currentDayNight();
      if (dn && !dn.isDay) sleep();
      else UI.toast('只能在夜晚睡觉', 'bed');
      return;
    }

    if (eq.type === 'anchor') {
      World.data.anchored = !World.data.anchored;
      UI.toast(World.data.anchored ? '⚓ 已抛锚，木筏停下了' : '收锚！木筏继续漂流', 'anchor');
      AudioSys.play('place');
      return;
    }
  }

  let dayNightCache = null;
  function currentDayNight() { return dayNightCache; }

  function sleep() {
    AudioSys.play('sleep');
    const fade = document.getElementById('sleep-fade');
    fade.classList.remove('hidden');
    requestAnimationFrame(() => fade.classList.add('show'));
    setTimeout(() => {
      // 跳到早晨
      const w = World.data;
      const dayFrac = (w.time % World.DAY_LENGTH) / World.DAY_LENGTH;
      w.time += World.DAY_LENGTH * ((1.05 - dayFrac) % 1);
      w.day += 1;
      updateDayLabel();
      const p = Player.data;
      p.health = Math.min(20, p.health + 4);
      fade.classList.remove('show');
      setTimeout(() => fade.classList.add('hidden'), 1300);
      UI.toast('新的一天！', null);
      saveGame();
    }, 1500);
  }

  function canAfford(cost) {
    for (const [cid, cn] of Object.entries(cost)) {
      if (Player.countItem(cid) < cn) return false;
    }
    return true;
  }

  /* ---------- 交互提示 ---------- */
  function updateInteractTips() {
    const eq = aimEquipment();
    const held = Player.heldItem();
    if (eq) {
      if (eq.type === 'purifier') {
        if (eq.freshReady) UI.setInteractTip('<b>右键</b> 取走净水');
        else if (eq.hasSaltCup) UI.setInteractTip('蒸馏中… ' + Math.floor(eq.purifyT / 40 * 100) + '%');
        else UI.setInteractTip('手持盐水杯 <b>右键</b> 放入');
      } else if (eq.type === 'grill' || eq.type === 'furnace') {
        const need = eq.type === 'furnace' ? 25 : 30;
        if (eq.cookedReady) UI.setInteractTip('<b>右键</b> 取出成品');
        else if (eq.cooking) UI.setInteractTip((eq.type === 'furnace' ? '熔炼中… ' : '烤制中… ') + Math.floor(eq.cookT / need * 100) + '%');
        else UI.setInteractTip(eq.type === 'furnace' ? '手持废金属 <b>右键</b> 熔炼' : '手持生食 <b>右键</b> 烤制');
      } else if (eq.type === 'bed') {
        UI.setInteractTip('<b>右键</b> 睡觉（夜晚）');
      } else if (eq.type === 'anchor') {
        UI.setInteractTip('<b>右键</b> ' + (World.data.anchored ? '收锚' : '抛锚'));
      }
    } else if (aimTree() && held && GameData.ITEMS[held.id].tool === 'axe') {
      UI.setInteractTip('<b>左键</b> 砍树');
    } else if (aimStone()) {
      UI.setInteractTip('<b>左键</b> 捡起石头');
    }
    UI.clearInteractTipFrame();
  }

  /* ---------- 建造预览 ---------- */
  function updateBuildGhost() {
    const held = Player.heldItem();
    if (held && GameData.ITEMS[held.id].tool === 'hammer' && pointerLocked && !UI.invOpen) {
      const info = aimBuild();
      const piece = GameData.BUILD_PIECES[Player.data.buildPiece];
      Player.setGhost(info, canAfford(piece.cost));
      UI.refreshBuildPanel();
    } else {
      Player.setGhost(null);
      document.getElementById('build-panel').classList.add('hidden');
    }
  }

  /* ---------- 主循环 ---------- */
  function loop(t) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    if (!running) { renderMenuBg(dt); return; }
    if (paused) return;

    elapsed += dt;
    const w = World.data;
    const prevDay = Math.floor(w.time / World.DAY_LENGTH);
    w.time += dt;
    if (Math.floor(w.time / World.DAY_LENGTH) > prevDay) {
      w.day += 1;
      updateDayLabel();
      UI.toast('第 ' + w.day + ' 天', null);
      saveGame();
    }

    const p = Player.data;
    World.updateOcean(elapsed);
    dayNightCache = World.updateDayNight(renderer);
    World.updateFlotsam(dt, elapsed, p.pos);
    World.updateIslands(dt, p.pos);
    Raft.update(dt, elapsed);
    Shark.update(dt, elapsed, p.pos, p.inWater);
    Player.update(dt, elapsed, pointerLocked && !UI.invOpen);

    UI.updateStats(p);
    updateInteractTips();
    updateBuildGhost();
    if (AudioSys.ready) AudioSys.tickAmbience(dt, dayNightCache.isDay);

    renderer.render(scene, camera);
  }

  function renderMenuBg() {
    // 主菜单时也渲染一帧海景做背景
  }

  function updateDayLabel() {
    document.getElementById('day-count').textContent = '第 ' + World.data.day + ' 天';
  }

  /* ---------- 菜单 ---------- */
  function bindMenu() {
    document.getElementById('btn-new').onclick = () => {
      AudioSys.init(); AudioSys.play('click');
      localStorage.removeItem(SAVE_KEY);
      startGame(false);
    };
    document.getElementById('btn-continue').onclick = () => {
      AudioSys.init(); AudioSys.play('click');
      startGame(true);
    };
    document.getElementById('btn-help').onclick = () => {
      if (AudioSys.ready) AudioSys.play('click');
      document.getElementById('help-screen').classList.remove('hidden');
    };
    document.getElementById('btn-help2').onclick = () => {
      AudioSys.play('click');
      document.getElementById('help-screen').classList.remove('hidden');
    };
    document.getElementById('btn-help-close').onclick = () => {
      if (AudioSys.ready) AudioSys.play('click');
      document.getElementById('help-screen').classList.add('hidden');
    };
    document.getElementById('btn-resume').onclick = () => {
      AudioSys.play('click');
      showPause(false);
      renderer.domElement.requestPointerLock();
    };
    document.getElementById('btn-save-quit').onclick = () => {
      AudioSys.play('click');
      saveGame();
      location.reload();
    };
    document.getElementById('btn-respawn').onclick = () => {
      AudioSys.play('click');
      Player.respawn();
      document.getElementById('death-screen').classList.add('hidden');
      renderer.domElement.requestPointerLock();
    };
    document.getElementById('volume-slider').oninput = e => AudioSys.setVolume(e.target.value / 100);
    document.getElementById('music-slider').oninput = e => AudioSys.setMusicVolume(e.target.value / 100);

    // 教程提示序列
  }

  function startGame(fromSave) {
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    running = true;
    if (fromSave) loadGame();
    else tutorialToasts();
    updateDayLabel();
    UI.refreshHotbar();
    renderer.domElement.requestPointerLock();
  }

  function tutorialToasts() {
    const tips = [
      ['用鼠标环顾四周，W A S D 移动', 3000],
      ['手持钩爪，左键投向海面的漂浮物！', 8000],
      ['按 E 打开背包合成工具和设备', 14000],
      ['收集木板和塑料，合成建造锤扩建木筏', 20000],
      ['小心鲨鱼！它会啃咬你的木筏', 27000]
    ];
    for (const [txt, delay] of tips) setTimeout(() => running && UI.toast(txt, null), delay);
  }

  function showPause(show) {
    paused = show;
    document.getElementById('pause-menu').classList.toggle('hidden', !show);
    if (show) saveGame();
  }

  /* ---------- 死亡 ---------- */
  function onPlayerDeath() {
    document.exitPointerLock();
    document.getElementById('death-screen').classList.remove('hidden');
    document.getElementById('death-cause').textContent = Player.data.deathCause;
    document.getElementById('death-days').textContent = '你在海上生存了 ' + World.data.day + ' 天';
    AudioSys.play('hurt');
  }

  /* ---------- 存档 ---------- */
  function saveGame() {
    try {
      const data = {
        world: { time: World.data.time, day: World.data.day, anchored: World.data.anchored },
        raft: Raft.serialize(),
        player: Player.serialize()
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) { /* 存档失败忽略 */ }
  }

  function loadGame() {
    try {
      const data = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!data) return;
      World.data.time = data.world.time;
      World.data.day = data.world.day;
      World.data.anchored = data.world.anchored;
      Raft.deserialize(data.raft);
      Player.deserialize(data.player);
      UI.toast('已读取存档 · 第 ' + data.world.day + ' 天', null);
    } catch (e) {
      UI.toast('存档损坏，已开始新游戏', null);
    }
  }

  window.addEventListener('beforeunload', () => { if (running) saveGame(); });

  window.Main = { onPlayerDeath, saveGame };

  try {
    setup();
  } catch (e) {
    window.__setupError = (e && e.message) + ' | ' + (e && e.stack ? e.stack.split('\n')[1] : '');
    console.error('初始化失败:', e);
  }
})();
