/* ============================================================
   sim.js — 游戏状态与核心模拟
   疫病扩散(瘟疫玩法) × 区域治理/民心/军团(反叛玩法)
   ============================================================ */
'use strict';

class Game {
  constructor(diff) {
    this.diff = diff;
    const D = {
      easy:   { dna: 25, fund: 30, cmd: 10, rep: 10, repMax: 10, cureRate: 0.10, spread: 1.3, income: 1.3, gov: 0.8 },
      normal: { dna: 15, fund: 20, cmd: 8,  rep: 10, repMax: 10, cureRate: 0.18, spread: 1.0, income: 1.0, gov: 1.0 },
      hard:   { dna: 10, fund: 14, cmd: 6,  rep: 8,  repMax: 10, cureRate: 0.30, spread: 0.8, income: 0.8, gov: 1.25 },
    }[diff];
    this.D = D;
    this.day = 1;
    this.tick = 0;
    this.dna = D.dna;
    this.fund = D.fund;
    this.cmd = D.cmd;
    this.cmdMax = 20;
    this.rep = D.rep;
    this.repMax = D.repMax;
    this.speed = 1;
    this.paused = false;
    this.over = false;

    this.plague = { inf: 4, sev: 1, let: 1, vis: 10 };
    this.cure = 0;
    this.cureRateBase = D.cureRate;
    this.drugMul = 1;
    this.spyMul = 1;
    this.govForceMul = 1;
    this.controlSpeedMul = 1;
    this.incomeMul = 1;
    this.deathMul = 1;
    this.cmdRegen = 0.15;
    this.bribeIncome = 0;
    this.armyAtkMul = 1;
    this.armyHpMul = 1;
    this.totem = false;
    this.defect = false;
    this.repDrift = 0;

    this.evos = {};
    this.acts = {};

    this.zones = [];
    this.selected = null;
    this.tool = 'inspect';
    this.armies = [];
    this.armyId = 1;
    this.eventCd = 8;
    this.eventOpen = false;
    this.firedEvents = {};

    this.initZones();
  }

  initZones() {
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const bm = BIOMES[ZONE_LAYOUT[y][x]];
        const seed = (x * 31 + y * 97 + 13) | 0;
        this.zones.push({
          x, y, id: `${x},${y}`, name: ZONE_NAMES[y][x],
          biomeId: ZONE_LAYOUT[y][x], biome: bm, seed,
          pop: bm.pop + ((TEX.mulberry32(seed)() * 90) | 0),
          infected: 0, dead: 0,
          stability: 55 + ((TEX.mulberry32(seed + 1)() * 40) | 0),
          control: 0,
          hasPlague: false,
          govForce: 4 + ((TEX.mulberry32(seed + 2)() * 10) | 0),
          infra: bm.infra,
          spreadLock: 0,
          owner: 'gov',
          tags: bm.tags,
        });
      }
    }
    if (this.diff === 'hard') this.zones.forEach(z => { z.stability = Math.min(95, z.stability + 8); z.govForce += 4; });
    const home = this.getZone(1, 2);
    home.control = 70; home.owner = 'rebel'; home.stability -= 10;
    const p0 = this.getZone(4, 0);
    p0.hasPlague = true; p0.infected = 10;
  }

  getZone(x, y) { return this.zones.find(z => z.x === x && z.y === y); }
  adj(z) {
    const r = [];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const n = this.getZone(z.x + dx, z.y + dy);
      if (n) r.push(n);
    }
    return r;
  }
  getGlobalInfected() { return this.zones.reduce((s, z) => s + z.infected, 0); }
  getGlobalDead() { return this.zones.reduce((s, z) => s + z.dead, 0); }
  getGlobalPop() { return this.zones.reduce((s, z) => s + z.pop + z.dead, 0); }
  getRebelZones() { return this.zones.filter(z => z.owner === 'rebel'); }
  getContestedZones() { return this.zones.filter(z => z.owner === 'contested'); }

  hasEvo(id) { return !!this.evos[id]; }
  hasAct(id) { return !!this.acts[id]; }
  canEvo(it) {
    if (this.evos[it.id] || this.dna < it.cost) return false;
    return it.prereq.every(p => this.evos[p]);
  }
  canAct(it) { return !this.acts[it.id] && this.fund >= it.cost; }
  armiesAt(x, y) { return this.armies.filter(a => a.zx === x && a.zy === y); }
}

let game = null;
let loop = null;
const SPEED_MS = [0, 1400, 750, 350];

/* ---------- 群系修正 ---------- */
function biomeMod(z) {
  const g = game;
  let m = 1;
  if (z.tags.includes('cold')) m *= g.evos.coldRes ? 1.4 : 0.7;
  if (z.tags.includes('hot')) m *= g.evos.heatRes ? 1.4 : 0.75;
  if (z.tags.includes('humid') && g.evos.water) m *= 1.2;
  if (z.tags.includes('urban')) m *= 1.25;
  if (z.tags.includes('isolated')) m *= 0.6;
  return m;
}

/* ---------- 主模拟循环 ---------- */
function gameTick() {
  const g = game;
  if (!g || g.over || g.paused) return;
  g.tick++;
  g.day++;

  let newDNA = 0;

  // === 疫病模拟 ===
  for (const z of g.zones) {
    if (z.spreadLock > 0) z.spreadLock--;
    if (!z.hasPlague || z.pop <= 0) continue;

    const infectivity = g.plague.inf * biomeMod(z);
    const healthy = Math.max(0, z.pop - z.infected);
    const grow = healthy * (infectivity / 100) * (0.15 + z.infected / (z.pop + 1)) * g.D.spread;
    z.infected = Math.min(z.pop, z.infected + grow + 0.5);

    if (g.plague.let > 0) {
      const deaths = Math.min(z.infected, z.infected * (g.plague.let / 900) * g.deathMul);
      z.infected -= deaths;
      z.pop -= deaths;
      z.dead += deaths;
      if (deaths > 1) newDNA += deaths * 0.02;
    }

    newDNA += z.infected * 0.004 * (g.evos.mutate ? 1.15 : 1);
    z.stability = Math.max(0, z.stability - z.infected / (z.pop + 1) * 1.2);

    // 跨区扩散
    if (z.spreadLock <= 0 && z.infected > 3) {
      for (const n of g.adj(z)) {
        if (n.pop <= 0) continue;
        let chance = (infectivity / 100) * 0.12 * g.D.spread;
        if (g.evos.air) chance *= 1.25;
        if (g.evos.water && (n.tags.includes('wet') || n.tags.includes('humid'))) chance *= 1.3;
        if (g.evos.livestock && n.tags.includes('urban')) chance *= 1.4;
        if (g.evos.extreme) chance *= 1.5;
        chance *= biomeMod(n);
        if (!n.hasPlague && Math.random() < chance) {
          n.hasPlague = true;
          n.infected += 5;
          addNews('疫情', n.name + ' 出现首例感染病例');
          SFX.play('spread');
          spawnParticle(n, '🦠', 5);
        } else if (n.hasPlague) {
          n.infected = Math.min(n.pop, n.infected + z.infected * chance * 0.05);
        }
      }
    }
  }

  // 偶尔僵尸吼叫氛围音
  if (g.getGlobalInfected() > 50 && Math.random() < 0.15) SFX.play('zombie');

  // === 政府解药研发 ===
  if (g.getGlobalInfected() > 5) {
    const visibility = g.plague.vis + g.plague.sev * 0.5;
    let cureGain = g.cureRateBase * (visibility / 12) * g.drugMul * g.spyMul;
    const deathRatio = g.getGlobalDead() / (g.getGlobalPop() + 1);
    cureGain *= (1 - deathRatio * 0.5);
    g.cure = Math.min(100, g.cure + Math.max(0.02, cureGain));
    if (g.cure > 40 && g.tick % 10 === 0) {
      SFX.play('alert');
      addNews('警报', '政府解药研发进度已达 ' + Math.floor(g.cure) + '%');
    }
  }

  // === 治理 / 民控模拟 ===
  for (const z of g.zones) {
    if (z.owner === 'rebel') {
      z.control = Math.min(100, z.control + 0.5 * g.controlSpeedMul);
      g.fund += (z.pop / 500) * g.incomeMul * g.D.income * 0.55;
    }
    if (z.stability < 40 && z.owner !== 'rebel') {
      z.control = Math.min(100, z.control + (40 - z.stability) / 100 * g.controlSpeedMul);
    }
    if (z.stability > 65 && z.owner !== 'rebel' && g.armiesAt(z.x, z.y).length === 0) {
      z.control = Math.max(0, z.control - 0.6);
    }
    updateZoneOwner(z, true);
  }

  // === 军团战斗 ===
  for (const a of g.armies) {
    const z = g.getZone(a.zx, a.zy);
    if (!z) continue;
    if (z.govForce > 0.5) {
      const dmg = a.atk * (0.8 + Math.random() * 0.4);
      const defectMul = g.defect ? 1.5 : 1;
      z.govForce = Math.max(0, z.govForce - (dmg / 5) * defectMul);
      a.hp -= z.govForce * 0.6 * g.D.gov;
      if (g.tick % 2 === 0) {
        SFX.play('combat');
        dmgNum(z, '⚔', '#ff9060');
      }
      z.control = Math.min(100, z.control + 3 * g.controlSpeedMul);
      z.stability = Math.max(0, z.stability - 2);
    } else {
      z.control = Math.min(100, z.control + 4 * g.controlSpeedMul);
    }
  }
  // 阵亡结算
  g.armies = g.armies.filter(a => {
    if (a.hp <= 0) {
      if (g.totem && Math.random() < 0.4) {
        a.hp = a.maxHp * 0.5;
        toast('🌟 不死图腾救回一支军团！', 'success');
        SFX.play('levelup');
        return true;
      }
      const z = g.getZone(a.zx, a.zy);
      if (z) {
        dmgNum(z, '💀', '#fff');
        addNews('战报', '一支铁傀儡军团在 ' + z.name + ' 陨落');
      }
      SFX.play('boom');
      return false;
    }
    return true;
  });

  // === 政府反扑 ===
  for (const z of g.zones) {
    if (z.owner === 'contested' && g.armiesAt(z.x, z.y).length === 0) {
      z.govForce = Math.min(30, z.govForce + 0.4 * g.govForceMul * g.D.gov);
      z.control = Math.max(0, z.control - 0.8 * g.govForceMul);
    }
  }

  // === 资源结算 ===
  g.dna += newDNA;
  g.fund += g.bribeIncome * 0.15;
  g.cmd = Math.min(g.cmdMax, g.cmd + g.cmdRegen * (g.acts.mil_scout ? 1.5 : 1));

  const rebelZ = g.getRebelZones().length;
  const deathRatio2 = g.getGlobalDead() / (g.getGlobalPop() + 1);
  g.repDrift += rebelZ * 0.004 - deathRatio2 * 0.02;
  if (g.repDrift >= 1) {
    g.rep = Math.min(g.repMax, g.rep + 0.5);
    g.repDrift = 0;
  } else if (g.repDrift <= -1) {
    g.rep = Math.max(0, g.rep - 0.5);
    g.repDrift = 0;
    SFX.play('alert');
    toast('💔 死亡人数攀升，民心动摇！', 'danger');
  }

  // === 随机事件 ===
  g.eventCd--;
  if (g.eventCd <= 0 && !g.eventOpen) {
    tryFireEvent();
    g.eventCd = 8 + ((Math.random() * 6) | 0);
  }

  checkWinLose();
  renderPlagueTree();
  renderRebelInit();
  updateUI();
}

/* ---------- 区域归属 ---------- */
function updateZoneOwner(z, quiet) {
  const arms = game.armiesAt(z.x, z.y).length;
  if (z.control >= 65) {
    if (z.owner !== 'rebel') {
      z.owner = 'rebel';
      SFX.play('levelup');
      toast('🚩 ' + z.name + ' 已被解放！', 'success');
      addNews('解放', z.name + ' 宣布加入叛军阵营');
      spawnParticle(z, '🎉', 10);
    }
  } else if (z.control >= 25 || arms > 0) {
    if (z.owner === 'rebel' && z.control < 50) {
      addNews('警报', z.name + ' 的控制权正在丢失');
    }
    z.owner = 'contested';
  } else {
    z.owner = 'gov';
  }
}

/* ---------- 事件系统 ---------- */
function tryFireEvent() {
  const g = game;
  const avail = EVENTS.filter(e => g.day >= e.minDay && e.check(g));
  if (!avail.length) return;
  const ev = avail[(Math.random() * avail.length) | 0];
  showEvent(ev);
}

function showEvent(ev) {
  game.eventOpen = true;
  game.paused = true;
  SFX.play('event');
  document.getElementById('ev-title').textContent = ev.title;
  document.getElementById('ev-icon').textContent = ev.icon;
  document.getElementById('ev-text').textContent = ev.text;
  const box = document.getElementById('ev-choices');
  box.innerHTML = '';
  ev.choices.forEach(ch => {
    const disabled = ch.cond && !ch.cond(game);
    const b = document.createElement('button');
    b.className = 'ev-choice';
    b.innerHTML = ch.label + '<span class="ec-eff">' + ch.eff + '</span>';
    if (disabled) b.disabled = true;
    b.onclick = () => {
      SFX.play('click');
      ch.act(game);
      closeEvent();
    };
    box.appendChild(b);
  });
  document.getElementById('event-popup').classList.add('show');
  addNews('事件', ev.title);
}

function closeEvent() {
  document.getElementById('event-popup').classList.remove('show');
  game.eventOpen = false;
  game.paused = game.speed === 0;
  renderPlagueTree();
  renderRebelInit();
  updateUI();
}

/* ---------- 胜负判定 ---------- */
function checkWinLose() {
  const g = game;
  if (g.over) return;
  if (g.rep <= 0) {
    endGame(false, '民心尽失', '你的行动激怒了民众，起义失去了群众基础，运动土崩瓦解。');
    return;
  }
  if (g.cure >= 100) {
    endGame(false, '解药问世', '政府成功研发出解药，疫病被遏制，你失去了最重要的筹码。');
    return;
  }
  const alive = g.zones.filter(z => z.pop > 0.5);
  if (alive.length > 0 && alive.every(z => z.owner === 'rebel') && g.day > 5) {
    endGame(true, '革命胜利', '所有区域已插上叛军旗帜，旧政权彻底崩溃，新秩序在方块世界诞生！');
    return;
  }
  if (g.getRebelZones().length >= 20) {
    endGame(true, '大势已成', '你已掌控绝大多数区域，政府名存实亡——你赢了！');
  }
}

function endGame(win, title, text) {
  const g = game;
  g.over = true;
  g.paused = true;
  if (loop) { clearInterval(loop); loop = null; }
  SFX.stopMusic();
  SFX.play(win ? 'victory' : 'defeat');
  document.getElementById('end-title').textContent = win ? '🎉 胜利' : '💀 失败';
  document.getElementById('end-icon').textContent = win ? '🏆' : '💀';
  document.getElementById('end-text').innerHTML =
    '<b style="font-size:16px;color:' + (win ? '#1a9a50' : '#c23030') + '">' + title + '</b><br>' + text;
  document.getElementById('end-stats').innerHTML =
    '<div class="end-stat">坚持天数<b>' + g.day + '</b></div>' +
    '<div class="end-stat">解放区域<b>' + g.getRebelZones().length + '/25</b></div>' +
    '<div class="end-stat">当前感染<b>' + Math.floor(g.getGlobalInfected()) + '</b></div>' +
    '<div class="end-stat">累计死亡<b>' + Math.floor(g.getGlobalDead()) + '</b></div>' +
    '<div class="end-stat">疫病强度<b>' + Math.floor(g.plague.inf + g.plague.sev + g.plague.let) + '</b></div>' +
    '<div class="end-stat">解药进度<b>' + Math.floor(g.cure) + '%</b></div>';
  document.getElementById('end-popup').classList.add('show');
}
