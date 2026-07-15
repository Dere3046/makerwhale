/* ===== 玩家：移动 / 视角 / 工具使用 / 生存数值 / 背包 ===== */
(function () {
  'use strict';

  const EYE = 1.62;
  const WALK_SPEED = 4.3;
  const SWIM_SPEED = 2.8;

  let scene, camera, player;

  function init(sc, cam) {
    scene = sc;
    camera = cam;
    player = {
      pos: new THREE.Vector3(1, 1.5, 1),
      vel: new THREE.Vector3(),
      yaw: Math.PI, pitch: 0,
      onGround: true,
      inWater: false,
      sneaking: false,
      health: 20, hunger: 20, thirst: 20, oxygen: 20,
      hurtCd: 0,
      dead: false,
      deathCause: '',
      // 背包：36 格 {id, num, dur}
      inventory: new Array(36).fill(null),
      hotbarIndex: 0,
      // 钩爪
      hook: null,          // {mesh, line, state:'fly'|'return', vel}
      // 钓鱼
      fishing: null,       // {bobber, state:'wait'|'bite', t}
      // 建造
      buildPiece: 0,
      // 挥手动画
      swingT: 0,
      stepT: 0,
      unlockedRecipes: {}
    };

    // 初始物品
    give('hook', 1);

    buildHand();
    buildHookMeshes();
    buildGhost();
    return player;
  }

  /* ---------- 手持物品显示 ---------- */
  let handGroup, handMesh, handMat;
  function buildHand() {
    handGroup = new THREE.Group();
    handMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, alphaTest: 0.1 });
    handMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), handMat);
    handMesh.position.set(0.42, -0.38, -0.75);
    handMesh.rotation.set(-0.2, -0.5, -0.2);
    handGroup.add(handMesh);
    camera.add(handGroup);
  }

  function updateHand(dt) {
    const it = heldItem();
    if (it) {
      handMat.map = TexGen.iconTexture(GameData.ITEMS[it.id].icon);
      handMat.needsUpdate = true;
      handMesh.visible = true;
    } else {
      handMesh.visible = false;
    }
    // 挥动动画
    if (player.swingT > 0) {
      player.swingT -= dt * 4;
      const k = Math.sin(Math.max(0, player.swingT) * Math.PI);
      handMesh.position.z = -0.75 - k * 0.3;
      handMesh.rotation.x = -0.2 - k * 1.2;
    } else {
      // 走路摆动
      const bob = Math.sin(player.stepT * 8) * 0.02;
      handMesh.position.z = -0.75;
      handMesh.position.y = -0.38 + bob;
      handMesh.rotation.x = -0.2;
    }
  }

  /* ---------- 钩爪 ---------- */
  let hookMesh, hookLine;
  function buildHookMeshes() {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xdbe6ee });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.5), mat);
    g.add(shaft);
    for (const s of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.25, 0.08), mat);
      claw.position.set(s * 0.12, -0.12, -0.25);
      g.add(claw);
    }
    hookMesh = g;
    hookMesh.visible = false;
    scene.add(hookMesh);

    const lineMat = new THREE.LineBasicMaterial({ color: 0xd8c9a0 });
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    hookLine = new THREE.Line(lineGeo, lineMat);
    hookLine.visible = false;
    scene.add(hookLine);
  }

  function throwHook() {
    if (player.hook) return;
    const it = heldItem();
    if (!it) return;
    const dir = getLookDir();
    hookMesh.visible = true;
    hookLine.visible = true;
    hookMesh.position.copy(camera.getWorldPosition(new THREE.Vector3()));
    player.hook = {
      state: 'fly',
      vel: dir.multiplyScalar(22).add(new THREE.Vector3(0, 3, 0)),
      power: GameData.ITEMS[it.id].power || 1,
      collected: []
    };
    player.swingT = 1;
    AudioSys.play('hookThrow');
  }

  function updateHook(dt, t) {
    if (!player.hook) return;
    const h = player.hook;
    const eyePos = camera.getWorldPosition(new THREE.Vector3());

    if (h.state === 'fly') {
      h.vel.y -= 18 * dt;
      hookMesh.position.addScaledVector(h.vel, dt);
      const waterY = World.waveHeight(hookMesh.position.x, hookMesh.position.z, t);
      if (hookMesh.position.y <= waterY) {
        hookMesh.position.y = waterY;
        h.state = 'return';
        AudioSys.play('splashSmall');
      }
      if (hookMesh.position.distanceTo(eyePos) > 40) h.state = 'return';
    } else {
      // 收回，途中捞取漂浮物
      const dir = eyePos.clone().sub(hookMesh.position);
      const dist = dir.length();
      dir.normalize();
      const speed = 8 * h.power;
      hookMesh.position.addScaledVector(dir, speed * dt);
      const waterY = World.waveHeight(hookMesh.position.x, hookMesh.position.z, t);
      if (hookMesh.position.y < waterY) hookMesh.position.y = waterY;

      // 捞取范围内的漂浮物
      const fl = World.data.flotsam;
      for (let i = fl.length - 1; i >= 0; i--) {
        if (fl[i].mesh.position.distanceTo(hookMesh.position) < 1.6) {
          collectFlotsam(i);
        }
      }

      if (dist < 1.2) {
        hookMesh.visible = false;
        hookLine.visible = false;
        player.hook = null;
        damageHeldTool(1);
        AudioSys.play('hookReel');
      }
    }

    // 绳索
    const pts = hookLine.geometry.attributes.position;
    const handPos = eyePos.clone().add(getLookDir().multiplyScalar(0.5)).add(new THREE.Vector3(0, -0.2, 0));
    pts.setXYZ(0, handPos.x, handPos.y, handPos.z);
    pts.setXYZ(1, hookMesh.position.x, hookMesh.position.y, hookMesh.position.z);
    pts.needsUpdate = true;
  }

  function collectFlotsam(i) {
    const f = World.data.flotsam[i];
    if (f.isBarrel) {
      // 木桶开出 2~3 样东西
      const n = 2 + (Math.random() * 2 | 0);
      for (let j = 0; j < n; j++) {
        const loot = GameData.pickWeighted(GameData.BARREL_LOOT);
        const num = loot.min + (Math.random() * (loot.max - loot.min + 1) | 0);
        give(loot.item, num);
      }
      UI.toast('打开了木桶！', 'barrel');
    } else {
      give(f.item, 1);
    }
    AudioSys.play('pickup');
    World.removeFlotsam(i);
  }

  /* ---------- 钓鱼 ---------- */
  let bobberMesh;
  function ensureBobber() {
    if (bobberMesh) return;
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), new THREE.MeshBasicMaterial({ color: 0xe04040 }));
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    top.position.y = 0.08; bottom.position.y = -0.07;
    g.add(top, bottom);
    bobberMesh = g;
    scene.add(bobberMesh);
    bobberMesh.visible = false;
  }

  function castRod() {
    ensureBobber();
    if (player.fishing) {
      // 收竿
      if (player.fishing.state === 'bite') {
        give('fishRaw', 1);
        AudioSys.play('catchFish');
        UI.toast('钓到一条鱼！', 'fishRaw');
        damageHeldTool(1);
      } else {
        AudioSys.play('swing');
      }
      bobberMesh.visible = false;
      player.fishing = null;
      return;
    }
    const dir = getLookDir();
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const landing = eye.clone().addScaledVector(dir, 7);
    landing.y = 0;
    bobberMesh.position.copy(landing);
    bobberMesh.visible = true;
    player.fishing = { state: 'wait', t: 4 + Math.random() * 8, biteT: 0 };
    player.swingT = 1;
    AudioSys.play('hookThrow');
    setTimeout(() => AudioSys.play('splashSmall'), 400);
  }

  function updateFishing(dt, t) {
    if (!player.fishing) return;
    const f = player.fishing;
    const wy = World.waveHeight(bobberMesh.position.x, bobberMesh.position.z, t);
    if (f.state === 'wait') {
      bobberMesh.position.y = wy;
      f.t -= dt;
      if (f.t <= 0) {
        f.state = 'bite';
        f.biteT = 1.6;
        AudioSys.play('bobber');
      }
    } else {
      bobberMesh.position.y = wy - 0.25 + Math.sin(t * 20) * 0.05;
      f.biteT -= dt;
      if (f.biteT <= 0) {
        f.state = 'wait';
        f.t = 4 + Math.random() * 8;
      }
    }
    // 提示
    UI.setInteractTip(f.state === 'bite' ? '<b>咬钩了！</b>快按左键收竿！' : '等待鱼儿上钩…');
  }

  /* ---------- 背包 ---------- */
  function give(id, num) {
    const def = GameData.ITEMS[id];
    if (!def) return false;
    let left = num;
    // 先叠加
    if (def.stack > 1) {
      for (const slot of player.inventory) {
        if (slot && slot.id === id && slot.num < def.stack) {
          const add = Math.min(left, def.stack - slot.num);
          slot.num += add; left -= add;
          if (left <= 0) break;
        }
      }
    }
    // 再放空位
    while (left > 0) {
      const idx = player.inventory.findIndex(s => s === null);
      if (idx === -1) { UI.toast('背包满了！', null); return false; }
      const put = Math.min(left, def.stack);
      player.inventory[idx] = { id, num: put, dur: def.durability || undefined };
      left -= put;
    }
    UI.toast('+' + num + ' ' + def.name, def.icon);
    UI.refreshHotbar();
    unlockCheck(id);
    return true;
  }

  function countItem(id) {
    let n = 0;
    for (const s of player.inventory) if (s && s.id === id) n += s.num;
    return n;
  }

  function consume(id, num) {
    let left = num;
    for (let i = 0; i < player.inventory.length && left > 0; i++) {
      const s = player.inventory[i];
      if (s && s.id === id) {
        const take = Math.min(left, s.num);
        s.num -= take; left -= take;
        if (s.num <= 0) player.inventory[i] = null;
      }
    }
    UI.refreshHotbar();
    return left === 0;
  }

  function heldItem() { return player.inventory[player.hotbarIndex]; }

  function damageHeldTool(n) {
    const it = heldItem();
    if (!it || it.dur === undefined) return;
    it.dur -= n;
    if (it.dur <= 0) {
      UI.toast(GameData.ITEMS[it.id].name + ' 坏掉了！', GameData.ITEMS[it.id].icon);
      AudioSys.play('hurt');
      player.inventory[player.hotbarIndex] = null;
    }
    UI.refreshHotbar();
  }

  function unlockCheck(id) {
    // 有材料时解锁新配方提示
    for (const r of GameData.RECIPES) {
      if (player.unlockedRecipes[r.id]) continue;
      if (r.cost[id]) {
        let all = true;
        for (const c in r.cost) if (countItem(c) < 1) { all = false; break; }
        if (all) {
          player.unlockedRecipes[r.id] = true;
        }
      }
    }
  }

  /* ---------- 移动 ---------- */
  const keys = {};
  window.addEventListener('keydown', e => { keys[e.code] = true; });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  function getLookDir() {
    const d = new THREE.Vector3(0, 0, -1);
    d.applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    return d;
  }

  function update(dt, t, inputEnabled) {
    if (player.dead) return;
    player.stepT += dt * (player.vel.lengthSq() > 0.5 ? 1 : 0);

    const waterY = World.waveHeight(player.pos.x, player.pos.z, t);
    const raftY = Raft.surfaceHeightAt(player.pos.x, player.pos.z, player.pos.y);
    const islandY = World.islandHeightAt(player.pos.x, player.pos.z);
    let groundY = null;
    if (raftY !== null) groundY = raftY;
    if (islandY !== null && (groundY === null || islandY > groundY)) groundY = islandY;

    const wasInWater = player.inWater;
    player.inWater = groundY === null && player.pos.y < waterY + 0.4;
    if (player.inWater && !wasInWater) AudioSys.play('splash');

    // 输入
    let mx = 0, mz = 0;
    if (inputEnabled) {
      if (keys['KeyW']) mz -= 1;
      if (keys['KeyS']) mz += 1;
      if (keys['KeyA']) mx -= 1;
      if (keys['KeyD']) mx += 1;
      player.sneaking = !!keys['ShiftLeft'];
    }
    const moveDir = new THREE.Vector3(mx, 0, mz);
    if (moveDir.lengthSq() > 0) {
      moveDir.normalize().applyEuler(new THREE.Euler(0, player.yaw, 0));
    }

    if (player.inWater) {
      // 游泳
      const spd = SWIM_SPEED;
      player.vel.x += (moveDir.x * spd - player.vel.x) * Math.min(1, dt * 4);
      player.vel.z += (moveDir.z * spd - player.vel.z) * Math.min(1, dt * 4);
      // 浮力
      const submerge = waterY - player.pos.y;
      player.vel.y += (submerge * 6 - player.vel.y * 2) * dt;
      if (inputEnabled && keys['Space']) player.vel.y += 8 * dt;
      if (inputEnabled && keys['ShiftLeft']) player.vel.y -= 8 * dt;
      if (moveDir.lengthSq() > 0 && Math.random() < dt * 1.2) AudioSys.play('swimStroke');
      // 氧气
      const headY = player.pos.y + EYE * 0.7;
      if (headY < waterY) {
        player.oxygen -= dt * 2;
        if (player.oxygen <= 0) { player.oxygen = 0; damage(dt * 4, '溺水身亡'); }
      } else {
        player.oxygen = Math.min(20, player.oxygen + dt * 6);
      }
    } else {
      // 陆上/木筏
      const spd = WALK_SPEED * (player.sneaking ? 0.45 : 1);
      player.vel.x += (moveDir.x * spd - player.vel.x) * Math.min(1, dt * 10);
      player.vel.z += (moveDir.z * spd - player.vel.z) * Math.min(1, dt * 10);
      player.vel.y -= 22 * dt;
      if (player.onGround && inputEnabled && keys['Space']) {
        player.vel.y = 7.5;
        player.onGround = false;
      }
      player.oxygen = Math.min(20, player.oxygen + dt * 6);
      // 脚步声
      if (player.onGround && moveDir.lengthSq() > 0) {
        if (player.stepT % 0.45 < dt) AudioSys.play(islandY !== null ? 'stepSand' : 'stepWood');
      }
    }

    // 潜行防掉落：预判下一位置
    let nx = player.pos.x + player.vel.x * dt;
    let nz = player.pos.z + player.vel.z * dt;
    if (player.sneaking && player.onGround && groundY !== null && !player.inWater) {
      const nextGround = Raft.surfaceHeightAt(nx, nz, player.pos.y) ?? World.islandHeightAt(nx, nz);
      if (nextGround === null) { nx = player.pos.x; nz = player.pos.z; player.vel.x = 0; player.vel.z = 0; }
    }
    player.pos.x = nx;
    player.pos.z = nz;
    player.pos.y += player.vel.y * dt;

    // 地面碰撞
    player.onGround = false;
    const newGround = (() => {
      const r = Raft.surfaceHeightAt(player.pos.x, player.pos.z, player.pos.y);
      const isl = World.islandHeightAt(player.pos.x, player.pos.z);
      let g = null;
      if (r !== null) g = r;
      if (isl !== null && (g === null || isl > g)) g = isl;
      return g;
    })();
    if (newGround !== null && player.pos.y <= newGround && player.vel.y <= 0) {
      player.pos.y = newGround;
      player.vel.y = 0;
      player.onGround = true;
    }

    // 相机
    camera.position.copy(player.pos).add(new THREE.Vector3(0, EYE - (player.sneaking && !player.inWater ? 0.25 : 0), 0));
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');

    // 水下画面效果
    const headUnder = camera.position.y < World.waveHeight(camera.position.x, camera.position.z, t);
    document.getElementById('underwater-overlay').style.opacity = headUnder ? 1 : 0;
    if (AudioSys.ready) AudioSys.setUnderwater(headUnder);

    // 生存数值
    player.hunger -= dt * (20 / 300);   // 5 分钟耗完
    player.thirst -= dt * (20 / 240);   // 4 分钟耗完
    if (player.hunger <= 0) { player.hunger = 0; damage(dt * 0.8, '饿死了'); }
    if (player.thirst <= 0) { player.thirst = 0; damage(dt * 1.0, '渴死了'); }
    // 吃饱喝足慢慢回血
    if (player.hunger > 15 && player.thirst > 15 && player.health < 20) {
      player.health = Math.min(20, player.health + dt * 0.4);
    }
    if (player.hurtCd > 0) player.hurtCd -= dt;

    updateHook(dt, t);
    updateFishing(dt, t);
    updateHand(dt);
  }

  function damage(n, cause) {
    if (player.dead) return;
    if (n >= 1 && player.hurtCd > 0) return;
    player.health -= n;
    if (n >= 1) {
      player.hurtCd = 0.7;
      AudioSys.play('hurt');
      const flash = document.getElementById('damage-flash');
      flash.style.transition = 'none';
      flash.style.opacity = 0.5;
      requestAnimationFrame(() => { flash.style.transition = 'opacity .5s'; flash.style.opacity = 0; });
    }
    if (player.health <= 0) {
      player.health = 0;
      player.dead = true;
      player.deathCause = cause || '死亡';
      Main.onPlayerDeath();
    }
  }

  /* ---------- 吃喝使用 ---------- */
  function useConsumable() {
    const it = heldItem();
    if (!it) return false;
    const def = GameData.ITEMS[it.id];
    if (def.food === undefined && def.water === undefined) return false;
    if (player.hunger >= 19.6 && def.food && !def.water) { UI.toast('现在不饿', null); return true; }
    if (def.food) player.hunger = Math.min(20, player.hunger + def.food);
    if (def.water) player.thirst = Math.min(20, player.thirst + def.water);
    AudioSys.play(def.water && !def.food ? 'drink' : 'eat');
    if ((def.food || 0) >= 5) setTimeout(() => AudioSys.play('burp'), 700);
    if (it.id === 'cupFresh') {
      player.inventory[player.hotbarIndex] = { id: 'cupEmpty', num: 1 };
    } else {
      it.num -= 1;
      if (it.num <= 0) player.inventory[player.hotbarIndex] = null;
    }
    UI.refreshHotbar();
    return true;
  }

  function respawn() {
    player.dead = false;
    player.health = 20;
    player.hunger = 14;
    player.thirst = 14;
    player.oxygen = 20;
    player.pos.set(1, 2, 1);
    player.vel.set(0, 0, 0);
    // 确保至少有一块地基
    if (Raft.data.tiles.size === 0) Raft.addFoundation(0, 0, true);
  }

  /* ---------- 存档 ---------- */
  function serialize() {
    return {
      pos: player.pos.toArray(),
      yaw: player.yaw, pitch: player.pitch,
      health: player.health, hunger: player.hunger, thirst: player.thirst,
      inventory: player.inventory,
      hotbarIndex: player.hotbarIndex,
      unlockedRecipes: player.unlockedRecipes
    };
  }
  function deserialize(d) {
    player.pos.fromArray(d.pos);
    player.yaw = d.yaw; player.pitch = d.pitch;
    player.health = d.health; player.hunger = d.hunger; player.thirst = d.thirst;
    player.inventory = d.inventory;
    player.hotbarIndex = d.hotbarIndex;
    player.unlockedRecipes = d.unlockedRecipes || {};
  }

  /* ---------- 建造预览 ---------- */
  let ghostMesh;
  function buildGhost() {
    ghostMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0x4cff4c, transparent: true, opacity: 0.35, depthWrite: false })
    );
    ghostMesh.visible = false;
    scene.add(ghostMesh);
  }
  function setGhost(info, canAfford) {
    if (!info) { ghostMesh.visible = false; return; }
    ghostMesh.visible = true;
    ghostMesh.position.copy(info.pos);
    ghostMesh.scale.set(info.size[0], info.size[1], info.size[2]);
    ghostMesh.material.color.setHex(canAfford ? 0x4cff4c : 0xff4c4c);
  }

  window.Player = {
    init, update, damage, give, countItem, consume, heldItem, damageHeldTool,
    throwHook, castRod, useConsumable, getLookDir, respawn, setGhost,
    serialize, deserialize, collectFlotsam,
    get data() { return player; },
    get keys() { return keys; }
  };
})();
