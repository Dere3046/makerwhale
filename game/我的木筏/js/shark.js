/* ===== 鲨鱼 AI ===== */
(function () {
  'use strict';

  let scene, shark;

  function buildSharkMesh() {
    const g = new THREE.Group();
    const matBody = new THREE.MeshLambertMaterial({ color: 0x5a6a7a });
    const matBelly = new THREE.MeshLambertMaterial({ color: 0xb8c4cc });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 3.2), matBody);
    g.add(body);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 3.0), matBelly);
    belly.position.y = -0.4;
    g.add(belly);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.8, 1.0), matBody);
    head.position.set(0, -0.05, -2.0);
    g.add(head);
    // 眼睛
    const matEye = new THREE.MeshBasicMaterial({ color: 0x111111 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), matEye);
      eye.position.set(s * 0.5, 0.15, -2.3);
      g.add(eye);
    }
    // 背鳍
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 1.0), matBody);
    fin.position.set(0, 0.9, 0.2);
    g.add(fin);
    // 尾巴（可摆动）
    const tail = new THREE.Group();
    const tailSeg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 1.2), matBody);
    tailSeg.position.z = 0.6;
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.4, 0.7), matBody);
    tailFin.position.z = 1.3;
    tail.add(tailSeg, tailFin);
    tail.position.z = 1.6;
    g.add(tail);
    g.userData.tail = tail;
    // 侧鳍
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 0.6), matBody);
      side.position.set(s * 0.9, -0.3, -1.0);
      side.rotation.z = s * -0.35;
      g.add(side);
    }
    return g;
  }

  function init(sc) {
    scene = sc;
    const mesh = buildSharkMesh();
    scene.add(mesh);
    shark = {
      mesh,
      state: 'patrol',   // patrol | approach | biting | flee | dead
      hp: 12, maxHp: 12,
      angle: Math.random() * Math.PI * 2,
      patrolR: 14,
      attackTimer: 45 + Math.random() * 30,
      biteTile: null,
      biteTick: 0,
      fleeT: 0,
      respawnT: 0,
      hitFlash: 0
    };
    return shark;
  }

  function posOnWave(x, z, t, depth) {
    return new THREE.Vector3(x, World.waveHeight(x, z, t) - depth, z);
  }

  function update(dt, t, playerPos, playerInWater) {
    const m = shark.mesh;

    if (shark.state === 'dead') {
      shark.respawnT -= dt;
      if (shark.respawnT <= 0) {
        shark.hp = shark.maxHp;
        shark.state = 'patrol';
        shark.attackTimer = 40 + Math.random() * 30;
        m.visible = true;
        UI.toast('新的鲨鱼出现在附近……', 'sharkMeatRaw');
        AudioSys.play('alarm');
      }
      return;
    }

    // 尾巴摆动
    const speedFactor = shark.state === 'approach' ? 3 : 1.5;
    m.userData.tail.rotation.y = Math.sin(t * 4 * speedFactor) * 0.5;

    // 受击闪红
    if (shark.hitFlash > 0) {
      shark.hitFlash -= dt;
      m.traverse(o => { if (o.isMesh && o.material.color) o.material.emissive && o.material.emissive.setRGB(0.5, 0, 0); });
      if (shark.hitFlash <= 0) m.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setRGB(0, 0, 0); });
    }

    switch (shark.state) {
      case 'patrol': {
        shark.angle += dt * 0.25;
        const cx = 0, cz = 0;
        const target = posOnWave(cx + Math.cos(shark.angle) * shark.patrolR, cz + Math.sin(shark.angle) * shark.patrolR, t, 0.5);
        moveToward(m, target, dt, 2.2);

        shark.attackTimer -= dt;
        // 玩家下水则优先追玩家
        if (playerInWater) {
          shark.state = 'huntPlayer';
          AudioSys.play('alarm');
          UI.toast('鲨鱼盯上你了，快上木筏！', null);
        } else if (shark.attackTimer <= 0) {
          const edges = Raft.edgeTiles();
          if (edges.length > 0) {
            shark.biteTile = edges[(Math.random() * edges.length) | 0];
            shark.state = 'approach';
            document.getElementById('shark-warning').classList.remove('hidden');
            AudioSys.play('alarm');
          } else {
            shark.attackTimer = 20;
          }
        }
        break;
      }

      case 'huntPlayer': {
        if (!playerInWater) { shark.state = 'patrol'; break; }
        const target = playerPos.clone();
        moveToward(m, target, dt, 3.4);
        if (m.position.distanceTo(playerPos) < 1.6) {
          Player.damage(3, '被鲨鱼咬了');
          AudioSys.play('sharkBite');
          // 咬完撤退一下
          shark.state = 'fleeShort';
          shark.fleeT = 3;
        }
        break;
      }

      case 'fleeShort': {
        shark.fleeT -= dt;
        const away = m.position.clone().sub(playerPos).normalize().multiplyScalar(10).add(m.position);
        away.y = World.waveHeight(away.x, away.z, t) - 1;
        moveToward(m, away, dt, 3.5);
        if (shark.fleeT <= 0) shark.state = playerInWater ? 'huntPlayer' : 'patrol';
        break;
      }

      case 'approach': {
        if (!shark.biteTile || !Raft.tileAtGrid(shark.biteTile.gx, shark.biteTile.gz)) {
          shark.state = 'patrol'; hideWarning(); break;
        }
        const tp = Raft.tileWorldPos(shark.biteTile);
        tp.y = World.waveHeight(tp.x, tp.z, t) - 0.4;
        moveToward(m, tp, dt, 3.2);
        if (m.position.distanceTo(tp) < 1.8) {
          shark.state = 'biting';
          shark.biteTick = 0;
        }
        break;
      }

      case 'biting': {
        if (!shark.biteTile || !Raft.tileAtGrid(shark.biteTile.gx, shark.biteTile.gz)) {
          shark.state = 'patrol'; hideWarning(); break;
        }
        const tp = Raft.tileWorldPos(shark.biteTile);
        // 咬住边缘晃动
        m.position.x = tp.x + Math.sin(t * 8) * 0.15;
        m.position.z = tp.z + 1.2 + Math.cos(t * 7) * 0.1;
        m.position.y = World.waveHeight(tp.x, tp.z, t) - 0.2;
        m.lookAt(tp.x, m.position.y, tp.z);

        shark.biteTick += dt;
        if (shark.biteTick >= 2.5) {
          shark.biteTick = 0;
          shark.biteTile.hp -= 2;
          AudioSys.play('sharkBite');
          if (shark.biteTile.hp <= 0) {
            // 地基被咬毁！
            const tileObj = Raft.tileAtGrid(shark.biteTile.gx, shark.biteTile.gz);
            if (tileObj) Raft.removeTile(tileObj);
            UI.toast('一块木筏地基被鲨鱼咬毁了！', 'planksOld');
            endAttack();
          }
        }
        // 咬 12 秒后自行离开
        if (shark.biteTick === 0 && shark.stateTime > 12) endAttack();
        break;
      }

      case 'flee': {
        shark.fleeT -= dt;
        const away = new THREE.Vector3(m.position.x * 2, -2, m.position.z * 2);
        moveToward(m, away, dt, 4);
        if (shark.fleeT <= 0) {
          shark.state = 'patrol';
          shark.attackTimer = 35 + Math.random() * 30;
        }
        break;
      }
    }

    shark.stateTime = (shark.stateTime || 0) + dt;
  }

  function moveToward(m, target, dt, speed) {
    const dir = target.clone().sub(m.position);
    const dist = dir.length();
    if (dist > 0.05) {
      dir.normalize();
      m.position.addScaledVector(dir, Math.min(dist, speed * dt));
      const look = m.position.clone().add(dir);
      m.lookAt(look);
      m.rotateY(Math.PI); // 模型头朝 -Z
    }
  }

  function endAttack() {
    hideWarning();
    shark.biteTile = null;
    shark.state = 'flee';
    shark.fleeT = 4;
    shark.stateTime = 0;
  }

  function hideWarning() {
    document.getElementById('shark-warning').classList.add('hidden');
  }

  // 玩家用矛攻击
  function hit(damage, fromPos) {
    if (shark.state === 'dead') return false;
    const d = shark.mesh.position.distanceTo(fromPos);
    if (d > 4.5) return false;
    shark.hp -= damage;
    shark.hitFlash = 0.25;
    AudioSys.play('sharkHurt');
    if (shark.hp <= 0) {
      shark.state = 'dead';
      shark.mesh.visible = false;
      shark.respawnT = 120;
      hideWarning();
      Player.give('sharkMeat', 2);
      UI.toast('击杀了鲨鱼！获得鲨鱼肉 ×2', 'sharkMeatRaw');
      AudioSys.play('complete');
    } else if (shark.state === 'biting' || shark.state === 'approach') {
      endAttack();
      UI.toast('鲨鱼被赶跑了！', null);
    } else if (shark.state === 'huntPlayer') {
      shark.state = 'fleeShort';
      shark.fleeT = 5;
    }
    return true;
  }

  window.Shark = {
    init, update, hit,
    get data() { return shark; }
  };
})();
