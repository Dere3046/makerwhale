/* ===== 世界：天空 / 海洋 / 昼夜 / 漂浮物 / 岛屿 ===== */
(function () {
  'use strict';

  const DAY_LENGTH = 480; // 一天 8 分钟
  const OCEAN_SIZE = 400;
  const OCEAN_SEG = 80;
  const DRIFT_SPEED = 1.6; // 世界相对木筏漂流速度 (m/s)

  let scene, world = {};

  function boxMat(texName) {
    return new THREE.MeshLambertMaterial({ map: TexGen.blockTexture(texName) });
  }

  function init(sc) {
    scene = sc;
    world.time = DAY_LENGTH * 0.3; // 早晨开始
    world.day = 1;
    world.anchored = false;
    world.flotsam = [];
    world.islands = [];
    world.spawnTimer = 0;
    world.islandTimer = 60 + Math.random() * 60;

    buildSky();
    buildOcean();
    return world;
  }

  /* ---------- 天空 ---------- */
  function buildSky() {
    scene.fog = new THREE.Fog(0x88bbee, 60, 220);

    world.sunLight = new THREE.DirectionalLight(0xffffff, 1.4);
    world.sunLight.position.set(40, 60, 20);
    scene.add(world.sunLight);
    world.ambLight = new THREE.AmbientLight(0x8899bb, 1.1);
    scene.add(world.ambLight);

    // 方形太阳 / 月亮（原创方块风格天体）
    const sunGeo = new THREE.PlaneGeometry(18, 18);
    world.sun = new THREE.Mesh(sunGeo, new THREE.MeshBasicMaterial({ color: 0xfff4a0, fog: false }));
    scene.add(world.sun);
    world.moon = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), new THREE.MeshBasicMaterial({ color: 0xd8e2ff, fog: false }));
    scene.add(world.moon);

    // 星星
    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    for (let i = 0; i < 300; i++) {
      const t = Math.random() * Math.PI * 2, p = Math.random() * Math.PI;
      const r = 250;
      starPos.push(r * Math.sin(p) * Math.cos(t), Math.abs(r * Math.cos(p)) + 10, r * Math.sin(p) * Math.sin(t));
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    world.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, fog: false, transparent: true }));
    scene.add(world.stars);

    // 方块云
    world.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 22; i++) {
      const cluster = new THREE.Group();
      const n = 2 + (Math.random() * 4 | 0);
      for (let j = 0; j < n; j++) {
        const w = 6 + Math.random() * 10;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, 4 + Math.random() * 8), cloudMat);
        m.position.set(j * 5 - n * 2.5, 0, (Math.random() - 0.5) * 6);
        cluster.add(m);
      }
      cluster.position.set((Math.random() - 0.5) * 380, 55 + Math.random() * 14, (Math.random() - 0.5) * 380);
      world.clouds.add(cluster);
    }
    scene.add(world.clouds);
  }

  /* ---------- 海洋 ---------- */
  function buildOcean() {
    const geo = new THREE.PlaneGeometry(OCEAN_SIZE, OCEAN_SIZE, OCEAN_SEG, OCEAN_SEG);
    geo.rotateX(-Math.PI / 2);
    const tex = TexGen.blockTexture('water');
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(OCEAN_SIZE / 4, OCEAN_SIZE / 4);
    const mat = new THREE.MeshLambertMaterial({
      map: tex, transparent: true, opacity: 0.88, color: 0x9ec8ff
    });
    world.ocean = new THREE.Mesh(geo, mat);
    world.ocean.position.y = 0;
    scene.add(world.ocean);
    world.oceanGeo = geo;
    world.oceanBase = Float32Array.from(geo.attributes.position.array);

    // 海底渐变色平面（增加深度感）
    const deep = new THREE.Mesh(
      new THREE.PlaneGeometry(OCEAN_SIZE, OCEAN_SIZE),
      new THREE.MeshBasicMaterial({ color: 0x0a2a55 })
    );
    deep.rotateX(-Math.PI / 2);
    deep.position.y = -14;
    scene.add(deep);
  }

  function waveHeight(x, z, t) {
    return Math.sin(x * 0.18 + t * 1.1) * 0.22 +
           Math.cos(z * 0.15 + t * 0.9) * 0.18 +
           Math.sin((x + z) * 0.08 + t * 0.6) * 0.14;
  }

  function updateOcean(t) {
    const pos = world.oceanGeo.attributes.position;
    const base = world.oceanBase;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      pos.array[i * 3 + 1] = waveHeight(x, z, t);
    }
    pos.needsUpdate = true;
    world.oceanGeo.computeVertexNormals();
    world.ocean.material.map.offset.x = t * 0.008;
    world.ocean.material.map.offset.y = t * 0.005;
  }

  /* ---------- 昼夜 ---------- */
  const SKY_DAY = new THREE.Color(0x79a6ff);
  const SKY_SET = new THREE.Color(0xe8956a);
  const SKY_NIGHT = new THREE.Color(0x0a1030);
  const FOG_DAY = new THREE.Color(0x9dc3ee);
  const FOG_NIGHT = new THREE.Color(0x0e1838);

  function updateDayNight(renderer) {
    const frac = (world.time % DAY_LENGTH) / DAY_LENGTH; // 0 = 日出
    const angle = frac * Math.PI * 2 - Math.PI / 2;
    const sunY = Math.sin(frac * Math.PI * 2);

    world.sun.position.set(Math.cos(angle) * 200, Math.sin(frac * Math.PI * 2) * 160 + 10, -120);
    world.sun.lookAt(0, 0, 0);
    world.moon.position.set(-Math.cos(angle) * 200, -sunY * 160 + 10, -120);
    world.moon.lookAt(0, 0, 0);

    let sky = new THREE.Color(), fog = new THREE.Color();
    let lightI, ambI;
    const d = Math.max(0, Math.min(1, sunY * 2.5 + 0.5));
    if (sunY > -0.15 && sunY < 0.25) {
      // 日出/日落过渡
      const k = Math.abs(sunY - 0.05) / 0.2;
      sky.lerpColors(SKY_SET, sunY > 0.05 ? SKY_DAY : SKY_NIGHT, Math.min(1, k));
    } else {
      sky.copy(sunY > 0 ? SKY_DAY : SKY_NIGHT);
    }
    fog.lerpColors(FOG_NIGHT, FOG_DAY, d);
    lightI = 0.25 + d * 1.2;
    ambI = 0.35 + d * 0.8;

    renderer.setClearColor(sky);
    scene.fog.color.copy(fog);
    world.sunLight.intensity = lightI;
    world.sunLight.color.setHSL(0.12, sunY < 0.2 && sunY > -0.1 ? 0.5 : 0.15, 0.9);
    world.sunLight.position.set(Math.cos(angle) * 60, Math.max(8, sunY * 80), -30);
    world.ambLight.intensity = ambI;
    world.stars.material.opacity = Math.max(0, 1 - d * 1.6);
    world.ocean.material.color.setHSL(0.6, 0.45, 0.25 + d * 0.5);

    // HUD 时钟
    const dial = document.getElementById('clock-dial');
    if (dial) dial.style.top = (-sunY * 50) + '%';

    return { frac, sunY, isDay: sunY > 0 };
  }

  /* ---------- 漂浮物 ---------- */
  const flotsamGeoCache = {};
  function flotsamMesh(type) {
    let geo, mat;
    switch (type.shape) {
      case 'plank':
        geo = flotsamGeoCache.plank || (flotsamGeoCache.plank = new THREE.BoxGeometry(1.4, 0.22, 0.5));
        mat = boxMat('planksOld'); break;
      case 'plastic':
        geo = flotsamGeoCache.plastic || (flotsamGeoCache.plastic = new THREE.BoxGeometry(0.7, 0.3, 0.7));
        mat = new THREE.MeshLambertMaterial({ color: 0xdbe6ee }); break;
      case 'leaf':
        geo = flotsamGeoCache.leaf || (flotsamGeoCache.leaf = new THREE.BoxGeometry(0.9, 0.12, 0.9));
        mat = boxMat('leaves'); break;
      case 'scrap':
        geo = flotsamGeoCache.scrap || (flotsamGeoCache.scrap = new THREE.BoxGeometry(0.6, 0.35, 0.6));
        mat = boxMat('scrapBlock'); break;
      case 'barrel': {
        const g = new THREE.Group();
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.0, 0.85), boxMat('barrel'));
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.06, 0.87), boxMat('barrelTop'));
        top.position.y = 0.5;
        g.add(side, top);
        return g;
      }
    }
    return new THREE.Mesh(geo, mat);
  }

  function spawnFlotsam(playerPos, zOffset) {
    const type = GameData.pickWeighted(GameData.FLOTSAM_TYPES);
    const mesh = flotsamMesh(type);
    // 从漂流方向的上游生成（-Z 方向，向 +Z 漂来）
    const x = playerPos.x + (Math.random() - 0.5) * 50;
    const z = playerPos.z + (zOffset !== undefined ? zOffset : -50 - Math.random() * 40);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    scene.add(mesh);
    world.flotsam.push({ mesh, item: type.item, isBarrel: type.item === 'barrel', bobOff: Math.random() * 10 });
  }

  function updateFlotsam(dt, t, playerPos) {
    // 首次进入：在玩家四周预生成一批漂浮物
    if (!world.populated) {
      world.populated = true;
      for (let i = 0; i < 16; i++) {
        spawnFlotsam(playerPos, -70 + Math.random() * 85); // z: -70 ~ +15
      }
    }
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0 && world.flotsam.length < 30) {
      world.spawnTimer = 1.4 + Math.random() * 2.2;
      spawnFlotsam(playerPos);
    }
    const drift = world.anchored ? 0.15 : DRIFT_SPEED;
    for (let i = world.flotsam.length - 1; i >= 0; i--) {
      const f = world.flotsam[i];
      f.mesh.position.z += drift * dt;
      f.mesh.position.y = waveHeight(f.mesh.position.x, f.mesh.position.z, t) + (f.isBarrel ? 0.25 : 0.02);
      f.mesh.rotation.y += dt * 0.1;
      if (f.mesh.position.z > playerPos.z + 60) removeFlotsam(i);
    }
  }

  function removeFlotsam(i) {
    scene.remove(world.flotsam[i].mesh);
    world.flotsam.splice(i, 1);
  }

  /* ---------- 岛屿 ---------- */
  function buildIsland() {
    const g = new THREE.Group();
    const rnd = Math.random;
    const R = 6 + rnd() * 4;
    const matSand = boxMat('sand');
    const matGrassTop = boxMat('grass');
    const matGrassSide = boxMat('grassSide');
    const matStone = boxMat('stone');
    const unit = new THREE.BoxGeometry(1, 1, 1);

    const cells = [];
    for (let x = -R; x <= R; x++) {
      for (let z = -R; z <= R; z++) {
        const d = Math.sqrt(x * x + z * z) + (rnd() - 0.5) * 1.4;
        if (d > R) continue;
        const h = Math.max(0, Math.round((1 - d / R) * 3 + rnd() * 0.5));
        for (let y = 0; y <= h; y++) {
          const isTop = y === h;
          const grass = isTop && d < R * 0.55 && h >= 2;
          let mesh;
          if (grass) {
            mesh = new THREE.Mesh(unit, [matGrassSide, matGrassSide, matGrassTop, matSand, matGrassSide, matGrassSide]);
          } else {
            mesh = new THREE.Mesh(unit, matSand);
          }
          mesh.position.set(x, y - 1.2, z);
          g.add(mesh);
          if (isTop) cells.push({ x, y: y - 1.2, z, grass });
        }
      }
    }

    // 棕榈树
    const trees = [];
    const grassCells = cells.filter(c => c.grass);
    const treeN = 2 + (rnd() * 3 | 0);
    for (let i = 0; i < treeN && grassCells.length; i++) {
      const c = grassCells.splice((rnd() * grassCells.length) | 0, 1)[0];
      const tree = new THREE.Group();
      const h = 4 + (rnd() * 2 | 0);
      const matLog = boxMat('log');
      const matLogTop = boxMat('logTop');
      for (let y = 0; y < h; y++) {
        const seg = new THREE.Mesh(unit, y === h - 1 ? [matLog, matLog, matLogTop, matLogTop, matLog, matLog] : matLog);
        seg.position.y = y + 1;
        seg.scale.set(0.6, 1, 0.6);
        tree.add(seg);
      }
      const matLeaf = boxMat('leaves');
      const leafOffsets = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [2, -0.4, 0], [-2, -0.4, 0], [0, -0.4, 2], [0, -0.4, -2], [0, 0.8, 0]];
      for (const [lx, ly, lz] of leafOffsets) {
        const leaf = new THREE.Mesh(unit, matLeaf);
        leaf.position.set(lx, h + 0.5 + ly, lz);
        tree.add(leaf);
      }
      // 椰子
      const cocoMat = boxMat('log');
      const cocoNum = 1 + (rnd() * 2 | 0);
      const cocos = [];
      for (let ci = 0; ci < cocoNum; ci++) {
        const coco = new THREE.Mesh(unit, cocoMat);
        coco.scale.set(0.35, 0.35, 0.35);
        coco.position.set((rnd() - 0.5) * 1.4, h + 0.1, (rnd() - 0.5) * 1.4);
        tree.add(coco);
        cocos.push(coco);
      }
      tree.position.set(c.x, c.y - 0.5, c.z);
      g.add(tree);
      trees.push({ group: tree, hp: 4, cocos, chopped: false });
    }

    // 石头
    const stones = [];
    const stoneN = 3 + (rnd() * 3 | 0);
    for (let i = 0; i < stoneN && cells.length; i++) {
      const c = cells.splice((rnd() * cells.length) | 0, 1)[0];
      const st = new THREE.Mesh(unit, matStone);
      st.scale.set(0.5, 0.4, 0.5);
      st.position.set(c.x, c.y + 0.7, c.z);
      g.add(st);
      stones.push({ mesh: st, taken: false });
    }

    return { group: g, radius: R, trees, stones };
  }

  function spawnIsland(playerPos) {
    const isl = buildIsland();
    isl.group.position.set(playerPos.x + (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 15), 0, playerPos.z - 130);
    scene.add(isl.group);
    world.islands.push(isl);
    UI.toast('前方发现岛屿！', 'grass');
    AudioSys.play('complete');
  }

  function updateIslands(dt, playerPos) {
    world.islandTimer -= dt;
    if (world.islandTimer <= 0 && world.islands.length < 1) {
      world.islandTimer = 90 + Math.random() * 90;
      spawnIsland(playerPos);
    }
    const drift = world.anchored ? 0 : DRIFT_SPEED * 0.9;
    for (let i = world.islands.length - 1; i >= 0; i--) {
      const isl = world.islands[i];
      isl.group.position.z += drift * dt;
      if (isl.group.position.z > playerPos.z + 90) {
        scene.remove(isl.group);
        world.islands.splice(i, 1);
      }
    }
  }

  // 岛屿地面高度（用于玩家行走）
  function islandHeightAt(x, z) {
    for (const isl of world.islands) {
      const lx = x - isl.group.position.x;
      const lz = z - isl.group.position.z;
      const d = Math.sqrt(lx * lx + lz * lz);
      if (d < isl.radius + 1) {
        const h = Math.max(0, (1 - d / isl.radius) * 3);
        if (h > 0.2) return h - 0.7 + 0.5;
      }
    }
    return null;
  }

  window.World = {
    init, updateOcean, updateDayNight, updateFlotsam, updateIslands,
    waveHeight, islandHeightAt, removeFlotsam,
    DAY_LENGTH, DRIFT_SPEED,
    get data() { return world; }
  };
})();
