/* ===== 木筏：网格建造系统 ===== */
(function () {
  'use strict';

  const TILE = 2; // 每格 2 米
  let scene, raft;

  function boxMat(texName) {
    return new THREE.MeshLambertMaterial({ map: TexGen.blockTexture(texName) });
  }

  function key(gx, gz) { return gx + ',' + gz; }

  function init(sc) {
    scene = sc;
    raft = {
      group: new THREE.Group(),
      tiles: new Map(),      // key -> tile {gx,gz,hp,mesh,walls:{},floor2,stairs,pillar,equip}
      equipment: [],         // 放置的设备
      bobPhase: 0
    };
    scene.add(raft.group);
    // 初始 2x2 木筏
    for (let x = 0; x < 2; x++) for (let z = 0; z < 2; z++) addFoundation(x, z, true);
    return raft;
  }

  /* ---------- 地基 ---------- */
  function addFoundation(gx, gz, free) {
    const k = key(gx, gz);
    if (raft.tiles.has(k)) return false;
    const geo = new THREE.BoxGeometry(TILE, 0.35, TILE);
    const mesh = new THREE.Mesh(geo, boxMat('planksOld'));
    mesh.position.set(gx * TILE, -0.05, gz * TILE);
    raft.group.add(mesh);
    const tile = { gx, gz, hp: 10, maxHp: 10, mesh, walls: {}, floor2: null, stairs: null, pillars: [], equip: null };
    raft.tiles.set(k, tile);
    if (!free) AudioSys.play('place');
    return true;
  }

  function removeTile(tile) {
    raft.group.remove(tile.mesh);
    for (const d in tile.walls) if (tile.walls[d]) raft.group.remove(tile.walls[d]);
    if (tile.floor2) raft.group.remove(tile.floor2);
    if (tile.stairs) raft.group.remove(tile.stairs.mesh);
    for (const p of tile.pillars) raft.group.remove(p);
    if (tile.equip) removeEquipMesh(tile.equip);
    raft.tiles.delete(key(tile.gx, tile.gz));
  }

  function removeEquipMesh(eq) {
    raft.group.remove(eq.mesh);
    const i = raft.equipment.indexOf(eq);
    if (i >= 0) raft.equipment.splice(i, 1);
  }

  /* ---------- 墙 / 楼层 / 支柱 / 楼梯 ---------- */
  const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

  function addWall(tile, dir, texName) {
    if (tile.walls[dir]) return false;
    const isNS = dir === 'n' || dir === 's';
    const geo = new THREE.BoxGeometry(isNS ? TILE : 0.2, 2.4, isNS ? 0.2 : TILE);
    const mesh = new THREE.Mesh(geo, boxMat(texName || 'planks'));
    const [dx, dz] = DIRS[dir];
    mesh.position.set(tile.gx * TILE + dx * (TILE / 2 - 0.1), 1.32, tile.gz * TILE + dz * (TILE / 2 - 0.1));
    raft.group.add(mesh);
    tile.walls[dir] = mesh;
    AudioSys.play('place');
    return true;
  }

  function addFloor2(tile) {
    if (tile.floor2) return false;
    const geo = new THREE.BoxGeometry(TILE, 0.25, TILE);
    const mesh = new THREE.Mesh(geo, boxMat('planks'));
    mesh.position.set(tile.gx * TILE, 2.65, tile.gz * TILE);
    raft.group.add(mesh);
    tile.floor2 = mesh;
    AudioSys.play('place');
    return true;
  }

  function addPillar(tile, corner) {
    if (tile.pillars.length >= 1) return false;
    const geo = new THREE.BoxGeometry(0.3, 2.5, 0.3);
    const mesh = new THREE.Mesh(geo, boxMat('log'));
    mesh.position.set(tile.gx * TILE + TILE / 2 - 0.2, 1.35, tile.gz * TILE + TILE / 2 - 0.2);
    raft.group.add(mesh);
    tile.pillars.push(mesh);
    AudioSys.play('place');
    return true;
  }

  function addStairs(tile, facing) {
    if (tile.stairs) return false;
    const g = new THREE.Group();
    const mat = boxMat('planks');
    for (let i = 0; i < 5; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.5), mat);
      step.position.set(0, 0.3 + i * 0.52, -1 + i * 0.5);
      g.add(step);
    }
    g.position.set(tile.gx * TILE, 0, tile.gz * TILE);
    g.rotation.y = facing || 0;
    raft.group.add(g);
    tile.stairs = { mesh: g, facing: facing || 0 };
    AudioSys.play('place');
    return true;
  }

  /* ---------- 设备放置 ---------- */
  function buildEquipMesh(type) {
    const g = new THREE.Group();
    const unit = (w, h, d, tex) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat(tex));
      g.add(m); return m;
    };
    switch (type) {
      case 'purifier': {
        const base = unit(1.1, 0.3, 1.1, 'planksOld'); base.position.y = 0.15;
        const panel = unit(0.95, 0.12, 0.95, 'solarTop'); panel.position.y = 0.36;
        const cupSpot = unit(0.3, 0.25, 0.3, 'barrel'); cupSpot.position.set(0.35, 0.5, 0.35);
        break;
      }
      case 'grill': {
        const legs = unit(0.15, 0.8, 0.15, 'log'); legs.position.set(-0.4, 0.4, -0.4);
        const l2 = unit(0.15, 0.8, 0.15, 'log'); l2.position.set(0.4, 0.4, -0.4);
        const l3 = unit(0.15, 0.8, 0.15, 'log'); l3.position.set(-0.4, 0.4, 0.4);
        const l4 = unit(0.15, 0.8, 0.15, 'log'); l4.position.set(0.4, 0.4, 0.4);
        const top = unit(1.2, 0.12, 1.2, 'barrelTop'); top.position.y = 0.85;
        const coal = unit(0.7, 0.2, 0.7, 'furnace'); coal.position.y = 0.35;
        break;
      }
      case 'furnace': {
        const body = unit(1.1, 1.1, 1.1, 'furnace'); body.position.y = 0.55;
        break;
      }
      case 'bed': {
        const frame = unit(1.1, 0.25, 2.0, 'planks'); frame.position.y = 0.2;
        const mattress = unit(1.0, 0.18, 1.9, 'bedTop'); mattress.position.y = 0.42;
        break;
      }
      case 'torch': {
        const stick = unit(0.1, 0.7, 0.1, 'log'); stick.position.y = 0.35;
        const flame = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.2, 0.18),
          new THREE.MeshBasicMaterial({ color: 0xffcf3f })
        );
        flame.position.y = 0.8;
        g.add(flame);
        const light = new THREE.PointLight(0xffa030, 1.5, 9);
        light.position.y = 1;
        g.add(light);
        g.userData.flame = flame;
        break;
      }
      case 'anchor': {
        const post = unit(0.25, 0.9, 0.25, 'log'); post.position.y = 0.45;
        const wheel = unit(0.7, 0.7, 0.15, 'barrel'); wheel.position.y = 0.8;
        break;
      }
    }
    return g;
  }

  function placeEquipment(tile, type) {
    if (tile.equip || tile.stairs) return false;
    const mesh = buildEquipMesh(type);
    mesh.position.set(tile.gx * TILE, 0.12, tile.gz * TILE);
    raft.group.add(mesh);
    const eq = {
      type, tile, mesh,
      // 净水器状态
      hasSaltCup: false, purifyT: 0, freshReady: false,
      // 烤架/熔炉状态
      cooking: null, cookT: 0, cookedReady: null
    };
    tile.equip = eq;
    raft.equipment.push(eq);
    AudioSys.play('place');
    return true;
  }

  /* ---------- 每帧更新 ---------- */
  function update(dt, t) {
    // 木筏随浪起伏
    raft.group.position.y = World.waveHeight(0, 0, t) * 0.35 + 0.25;
    raft.group.rotation.x = Math.sin(t * 0.5) * 0.006;
    raft.group.rotation.z = Math.cos(t * 0.4) * 0.006;

    // 火把闪烁
    for (const eq of raft.equipment) {
      if (eq.type === 'torch' && eq.mesh.userData.flame) {
        eq.mesh.userData.flame.scale.setScalar(0.9 + Math.sin(t * 12 + eq.tile.gx) * 0.15);
      }
      // 净水器
      if (eq.type === 'purifier' && eq.hasSaltCup && !eq.freshReady) {
        eq.purifyT += dt;
        if (eq.purifyT >= 40) { eq.freshReady = true; AudioSys.play('ding'); UI.toast('净水器：淡水好了！', 'cupFresh'); }
      }
      // 烤架 / 熔炉
      if ((eq.type === 'grill' || eq.type === 'furnace') && eq.cooking && !eq.cookedReady) {
        eq.cookT += dt;
        const need = eq.type === 'furnace' ? 25 : 30;
        if (eq.cookT >= need) {
          const map = { fishRaw: 'fishCooked', potato: 'potatoCooked', sharkMeat: 'sharkCooked', scrap: 'ingot' };
          eq.cookedReady = map[eq.cooking] || null;
          eq.cooking = null;
          AudioSys.play(eq.type === 'furnace' ? 'smelt' : 'ding');
          UI.toast((eq.type === 'furnace' ? '熔炉' : '烤架') + '：完成了！', GameData.ITEMS[eq.cookedReady].icon);
        }
      }
    }

    // 受损地基视觉
    for (const tile of raft.tiles.values()) {
      if (tile.hp < tile.maxHp) {
        const f = tile.hp / tile.maxHp;
        tile.mesh.material.color.setRGB(1, 0.5 + f * 0.5, 0.5 + f * 0.5);
        tile.mesh.position.y = -0.05 - (1 - f) * 0.1;
      } else {
        tile.mesh.material.color.setRGB(1, 1, 1);
      }
    }
  }

  /* ---------- 查询 ---------- */
  function tileAt(wx, wz) {
    const gx = Math.round(wx / TILE), gz = Math.round(wz / TILE);
    return raft.tiles.get(key(gx, gz)) || null;
  }

  function tileAtGrid(gx, gz) { return raft.tiles.get(key(gx, gz)) || null; }

  // 玩家站立高度：地基顶 / 二层地板顶 / 楼梯
  function surfaceHeightAt(wx, wz, playerY) {
    const tile = tileAt(wx, wz);
    if (!tile) return null;
    const baseY = raft.group.position.y;
    const results = [];
    results.push(baseY + 0.13);
    if (tile.floor2) results.push(baseY + 2.78);
    if (tile.stairs) {
      // 楼梯：根据局部 z 计算渐升高度
      const lz = wz - tile.gz * TILE;
      const prog = Math.max(0, Math.min(1, (lz + 1) / 2.2));
      results.push(baseY + 0.13 + prog * 2.6);
    }
    // 选择不高于玩家脚部太多的最高面
    let best = null;
    for (const h of results) {
      if (h <= playerY + 0.6 && (best === null || h > best)) best = h;
    }
    return best !== null ? best : results[0];
  }

  // 边缘地基列表（供鲨鱼攻击）
  function edgeTiles() {
    const out = [];
    for (const tile of raft.tiles.values()) {
      let edge = false;
      for (const d in DIRS) {
        const [dx, dz] = DIRS[d];
        if (!raft.tiles.has(key(tile.gx + dx, tile.gz + dz))) { edge = true; break; }
      }
      if (edge) out.push(tile);
    }
    return out;
  }

  function tileWorldPos(tile) {
    return new THREE.Vector3(tile.gx * TILE, raft.group.position.y, tile.gz * TILE);
  }

  /* ---------- 建造锤放置逻辑 ---------- */
  // 返回 {ok, action, preview position...} 或 null
  function tryBuild(pieceId, aimPoint, playerPos) {
    const gx = Math.round(aimPoint.x / TILE), gz = Math.round(aimPoint.z / TILE);
    const existing = tileAtGrid(gx, gz);

    if (pieceId === 'foundation') {
      if (existing) return null;
      // 必须与已有地基相邻
      let adjacent = false;
      for (const d in DIRS) {
        const [dx, dz] = DIRS[d];
        if (tileAtGrid(gx + dx, gz + dz)) { adjacent = true; break; }
      }
      if (!adjacent) return null;
      return { action: () => addFoundation(gx, gz), pos: new THREE.Vector3(gx * TILE, raft.group.position.y, gz * TILE), size: [TILE, 0.35, TILE] };
    }

    if (!existing) return null;

    if (pieceId === 'wall' || pieceId === 'wallThatch') {
      // 选最近的边
      const lx = aimPoint.x - gx * TILE, lz = aimPoint.z - gz * TILE;
      let dir;
      if (Math.abs(lx) > Math.abs(lz)) dir = lx > 0 ? 'e' : 'w';
      else dir = lz > 0 ? 's' : 'n';
      if (existing.walls[dir]) return null;
      const [dx, dz] = DIRS[dir];
      const tex = pieceId === 'wallThatch' ? 'thatch' : 'planks';
      return {
        action: () => addWall(existing, dir, tex),
        pos: new THREE.Vector3(gx * TILE + dx * (TILE / 2 - 0.1), raft.group.position.y + 1.32, gz * TILE + dz * (TILE / 2 - 0.1)),
        size: [dir === 'n' || dir === 's' ? TILE : 0.2, 2.4, dir === 'n' || dir === 's' ? 0.2 : TILE]
      };
    }

    if (pieceId === 'floor') {
      if (existing.floor2) return null;
      return { action: () => addFloor2(existing), pos: new THREE.Vector3(gx * TILE, raft.group.position.y + 2.65, gz * TILE), size: [TILE, 0.25, TILE] };
    }

    if (pieceId === 'pillar') {
      if (existing.pillars.length) return null;
      return { action: () => addPillar(existing), pos: new THREE.Vector3(gx * TILE + TILE / 2 - 0.2, raft.group.position.y + 1.35, gz * TILE + TILE / 2 - 0.2), size: [0.3, 2.5, 0.3] };
    }

    if (pieceId === 'stairs') {
      if (existing.stairs || existing.equip) return null;
      const facing = Math.round((Math.atan2(playerPos.x - gx * TILE, playerPos.z - gz * TILE)) / (Math.PI / 2)) * (Math.PI / 2);
      return { action: () => addStairs(existing, facing + Math.PI), pos: new THREE.Vector3(gx * TILE, raft.group.position.y + 1.3, gz * TILE), size: [1.2, 2.6, 2] };
    }

    return null;
  }

  /* ---------- 存档 ---------- */
  function serialize() {
    const tiles = [];
    for (const tile of raft.tiles.values()) {
      tiles.push({
        gx: tile.gx, gz: tile.gz, hp: tile.hp,
        walls: Object.keys(tile.walls),
        wallTex: Object.fromEntries(Object.entries(tile.walls).map(([d, m]) => [d, m.material.map === TexGen.blockTexture('thatch') ? 'thatch' : 'planks'])),
        floor2: !!tile.floor2,
        pillar: tile.pillars.length > 0,
        stairs: tile.stairs ? tile.stairs.facing : null,
        equip: tile.equip ? {
          type: tile.equip.type, hasSaltCup: tile.equip.hasSaltCup, purifyT: tile.equip.purifyT,
          freshReady: tile.equip.freshReady, cooking: tile.equip.cooking, cookT: tile.equip.cookT, cookedReady: tile.equip.cookedReady
        } : null
      });
    }
    return { tiles };
  }

  function deserialize(data) {
    // 清空
    for (const tile of [...raft.tiles.values()]) removeTile(tile);
    for (const td of data.tiles) {
      addFoundation(td.gx, td.gz, true);
      const tile = tileAtGrid(td.gx, td.gz);
      tile.hp = td.hp;
      for (const d of td.walls) addWall(tile, d, td.wallTex ? td.wallTex[d] : 'planks');
      if (td.floor2) addFloor2(tile);
      if (td.pillar) addPillar(tile);
      if (td.stairs !== null && td.stairs !== undefined) addStairs(tile, td.stairs);
      if (td.equip) {
        placeEquipment(tile, td.equip.type);
        Object.assign(tile.equip, td.equip, { tile, mesh: tile.equip.mesh, type: tile.equip.type });
      }
    }
  }

  window.Raft = {
    init, update, tileAt, tileAtGrid, surfaceHeightAt, edgeTiles, tileWorldPos,
    addFoundation, placeEquipment, tryBuild, removeTile, serialize, deserialize,
    TILE,
    get data() { return raft; }
  };
})();
