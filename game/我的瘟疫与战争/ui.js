/* ============================================================
   ui.js — 界面渲染 / 交互 / 启动流程
   ============================================================ */
'use strict';

let leftTab = 'transmission';
let rightTab = 'civilian';
let newsItems = [];

/* ---------- 面板渲染 ---------- */
function renderPlagueTree() {
  const c = document.getElementById('plague-tree');
  if (!game) return;
  const items = PLAGUE_TREE[leftTab];
  let h = '';
  for (const it of items) {
    const owned = game.hasEvo(it.id);
    const can = game.canEvo(it);
    let cls = 'tech-item';
    if (owned) cls += ' owned';
    else if (!can) cls += ' locked';
    const costCls = owned ? '' : (game.dna >= it.cost ? 'ok' : 'no');
    h += '<div class="' + cls + '" data-cat="plague" data-id="' + it.id + '">' +
      '<span class="ti-ico">' + it.icon + '</span>' +
      '<span class="ti-body"><span class="ti-name">' + it.name + '</span>' +
      '<span class="ti-desc">' + it.desc + '</span></span>' +
      '<span class="ti-cost ' + costCls + '">' + (owned ? '✓' : it.cost + ' 🧬') + '</span></div>';
  }
  c.innerHTML = h;
}

function renderRebelInit() {
  const c = document.getElementById('rebel-initiatives');
  if (!game) return;
  const items = REBEL_INITIATIVES[rightTab];
  let h = '';
  for (const it of items) {
    const owned = game.hasAct(it.id);
    const can = game.canAct(it);
    let cls = 'tech-item';
    if (owned) cls += ' owned';
    else if (!can) cls += ' locked';
    const costCls = owned ? '' : (game.fund >= it.cost ? 'ok' : 'no');
    h += '<div class="' + cls + '" data-cat="rebel" data-id="' + it.id + '">' +
      '<span class="ti-ico">' + it.icon + '</span>' +
      '<span class="ti-body"><span class="ti-name">' + it.name + '</span>' +
      '<span class="ti-desc">' + it.desc + '</span></span>' +
      '<span class="ti-cost ' + costCls + '">' + (owned ? '✓' : it.cost + ' 💠') + '</span></div>';
  }
  c.innerHTML = h;
}

let heartCache = {};
function heartSrc(kind) {
  if (!heartCache[kind]) heartCache[kind] = TEX.get(kind).toDataURL();
  return heartCache[kind];
}
function renderHearts() {
  const el = document.getElementById('hearts');
  const full = Math.floor(game.rep);
  const half = (game.rep - full) >= 0.5;
  let h = '';
  for (let i = 0; i < game.repMax; i++) {
    let kind;
    if (i < full) kind = 'heart';
    else if (i === full && half) kind = 'heart_half';
    else kind = 'heart_empty';
    h += '<img class="heart" src="' + heartSrc(kind) + '">';
  }
  el.innerHTML = h;
}

function updateUI() {
  if (!game) return;
  document.getElementById('dna-val').textContent = Math.floor(game.dna);
  document.getElementById('fund-val').textContent = Math.floor(game.fund);
  document.getElementById('cmd-val').textContent = Math.floor(game.cmd) + '/' + game.cmdMax;
  document.getElementById('cure-pct').textContent = Math.floor(game.cure) + '%';
  document.getElementById('cure-fill').style.width = game.cure + '%';
  document.getElementById('clock-day').textContent = '第' + game.day + '天';
  renderHearts();

  document.getElementById('stat-inf').textContent = Math.floor(game.plague.inf);
  document.getElementById('stat-sev').textContent = Math.floor(game.plague.sev);
  document.getElementById('stat-let').textContent = Math.floor(game.plague.let);
  document.getElementById('stat-ctrl').textContent = game.getRebelZones().length + '/25';
  document.getElementById('stat-army').textContent = game.armies.length;

  document.querySelectorAll('.speed-btn').forEach(b => {
    b.classList.toggle('active', +b.dataset.sp === game.speed);
  });

  updateZoneDetail();
}

function updateZoneDetail() {
  const z = game ? game.selected : null;
  const info = document.getElementById('zd-info');
  if (!z) {
    document.getElementById('zd-ico').textContent = '🗺️';
    document.getElementById('zd-name').textContent = '— 点击地图选择区域 —';
    const own0 = document.getElementById('zd-owner');
    own0.textContent = '';
    own0.className = 'zd-owner';
    ['zd-infect', 'zd-control', 'zd-stable'].forEach(id => {
      document.getElementById(id).style.width = '0%';
    });
    ['zd-infect-v', 'zd-control-v', 'zd-stable-v'].forEach(id => {
      document.getElementById(id).textContent = '0%';
    });
    info.textContent = '提示：先用 🧫 投毒降低稳定，再用 📢 鼓动民众，最后 🗿 军团清场！';
    return;
  }
  const total = z.pop + z.dead;
  const ip = total > 0 ? (z.infected / total * 100) : 0;
  document.getElementById('zd-ico').textContent = z.biome.icon;
  document.getElementById('zd-name').textContent = z.name + ' · ' + z.biome.name;
  const own = document.getElementById('zd-owner');
  own.textContent = z.owner === 'rebel' ? '叛军控制' : z.owner === 'contested' ? '激战中' : '政府控制';
  own.className = 'zd-owner ' + z.owner;
  document.getElementById('zd-infect').style.width = ip + '%';
  document.getElementById('zd-control').style.width = z.control + '%';
  document.getElementById('zd-stable').style.width = z.stability + '%';
  document.getElementById('zd-infect-v').textContent = ip.toFixed(0) + '%';
  document.getElementById('zd-control-v').textContent = z.control.toFixed(0) + '%';
  document.getElementById('zd-stable-v').textContent = z.stability.toFixed(0) + '%';
  const arms = game.armiesAt(z.x, z.y).length;
  info.innerHTML = '人口 <b>' + Math.floor(z.pop) + '</b> · 感染 <b style="color:#b06bd0">' + Math.floor(z.infected) +
    '</b> · 死亡 <b style="color:#e23c3c">' + Math.floor(z.dead) +
    '</b> · 政府军 <b style="color:#7fd4ff">' + Math.floor(z.govForce) + '</b>' +
    (arms ? ' · 驻军 <b style="color:#7cc04f">' + arms + '</b>' : '');
}

/* ---------- 购买 ---------- */
function findItem(tree, id) {
  for (const cat of Object.values(tree)) {
    const f = cat.find(i => i.id === id);
    if (f) return f;
  }
  return null;
}

function buyPlague(id) {
  const item = findItem(PLAGUE_TREE, id);
  if (!item || !game.canEvo(item)) { SFX.play('deny'); return; }
  game.dna -= item.cost;
  game.evos[id] = true;
  if (item.inf) game.plague.inf += item.inf;
  if (item.sev) game.plague.sev += item.sev;
  if (item.let) game.plague.let += item.let;
  if (item.vis) game.plague.vis = Math.max(0, game.plague.vis + item.vis);
  if (id === 'drug1') game.drugMul *= 0.75;
  if (id === 'drug2') game.drugMul *= 0.60;
  if (id === 'mutate') { game.plague.inf += 4; game.plague.sev += 3; game.plague.let += 2; }
  SFX.play('buy');
  toast('🧬 疫病进化：' + item.name, 'success');
  renderPlagueTree();
  updateUI();
}

function buyRebel(id) {
  const item = findItem(REBEL_INITIATIVES, id);
  if (!item || !game.canAct(item)) { SFX.play('deny'); return; }
  game.fund -= item.cost;
  game.acts[id] = true;
  applyRebel(id);
  SFX.play('buy');
  toast('📜 法案通过：' + item.name, 'success');
  renderRebelInit();
  updateUI();
}

function applyRebel(id) {
  const g = game;
  switch (id) {
    case 'civ_food': g.rep = Math.min(g.repMax, g.rep + 1.5); g.controlSpeedMul += 0.08; break;
    case 'civ_edu': g.rep = Math.min(g.repMax, g.rep + 1); g.controlSpeedMul += 0.10; break;
    case 'civ_health': g.deathMul *= 0.75; break;
    case 'civ_build': g.incomeMul += 0.30; break;
    case 'civ_aid': g.rep = Math.min(g.repMax, g.rep + 2.5); break;
    case 'civ_faith': g.rep = Math.min(g.repMax, g.rep + 3); g.controlSpeedMul += 0.20; break;
    case 'mil_recruit': g.cmdMax += 6; break;
    case 'mil_forge': g.armyAtkMul *= 1.25; g.armies.forEach(a => a.atk *= 1.25); break;
    case 'mil_armor': g.armyHpMul *= 1.4; g.armies.forEach(a => { a.maxHp *= 1.4; a.hp *= 1.4; }); break;
    case 'mil_scout': break;
    case 'mil_totem': g.totem = true; break;
    case 'mil_beacon':
      g.armyAtkMul *= 1.3; g.armyHpMul *= 1.3;
      g.armies.forEach(a => { a.atk *= 1.3; a.maxHp *= 1.3; a.hp *= 1.3; });
      break;
    case 'gov_prop': g.zones.forEach(z => z.stability = Math.max(0, z.stability - 6)); break;
    case 'gov_bribe': g.bribeIncome += 2; break;
    case 'gov_spy': g.spyMul *= 0.80; break;
    case 'gov_strike': g.govForceMul *= 0.85; g.zones.forEach(z => z.govForce *= 0.85); break;
    case 'gov_defect': g.defect = true; break;
    case 'gov_collapse':
      g.zones.forEach(z => { z.stability = Math.max(0, z.stability - 25); z.govForce *= 0.75; });
      g.govForceMul *= 0.75;
      break;
  }
}

/* ---------- 工具 ---------- */
const TOOL_COST = {
  inspect: { label: '观察模式' },
  infect: { label: '投放感染源 · 6 🧬' },
  rally: { label: '鼓动民众 · 5 💠' },
  deploy: { label: '部署铁傀儡军团 · 6 ⚙️' },
  sabotage: { label: '破坏设施 · 7 💠' },
};

function setTool(t) {
  if (!game) return;
  game.tool = t;
  document.querySelectorAll('.hb-slot').forEach(s => s.classList.toggle('active', s.dataset.tool === t));
  document.getElementById('hb-cost').textContent = TOOL_COST[t].label;
  SFX.play('click');
}

function useTool(z) {
  const g = game;
  switch (g.tool) {
    case 'inspect':
      SFX.play('click');
      break;
    case 'infect': {
      if (g.dna < 6) { SFX.play('deny'); toast('DNA 不足', 'warn'); return; }
      g.dna -= 6;
      z.hasPlague = true;
      z.infected = Math.min(z.pop, z.infected + Math.max(8, z.pop * 0.03));
      SFX.play('spread');
      spawnParticle(z, '🦠', 10);
      toast('🧫 已在 ' + z.name + ' 投放感染源', 'success');
      addNews('行动', '不明疫病在 ' + z.name + ' 突然出现');
      break;
    }
    case 'rally': {
      if (g.fund < 5) { SFX.play('deny'); toast('绿宝石不足', 'warn'); return; }
      g.fund -= 5;
      g.rep = Math.max(0, g.rep - 0.1);
      z.control = Math.min(100, z.control + 15 * g.controlSpeedMul);
      z.stability = Math.max(0, z.stability - 6);
      SFX.play('levelup');
      spawnParticle(z, '📢', 6);
      updateZoneOwner(z);
      break;
    }
    case 'deploy': {
      if (g.cmd < 6) { SFX.play('deny'); toast('指挥点不足', 'warn'); return; }
      g.cmd -= 6;
      const hp = 100 * g.armyHpMul;
      g.armies.push({ id: g.armyId++, zx: z.x, zy: z.y, hp, maxHp: hp, atk: 14 * g.armyAtkMul });
      SFX.play('golem');
      spawnParticle(z, '🗿', 6);
      toast('🗿 铁傀儡军团已部署至 ' + z.name, 'success');
      break;
    }
    case 'sabotage': {
      if (g.fund < 7) { SFX.play('deny'); toast('绿宝石不足', 'warn'); return; }
      g.fund -= 7;
      z.infra = Math.max(0, z.infra - 15);
      z.stability = Math.max(0, z.stability - 8);
      g.cure = Math.max(0, g.cure - 2);
      SFX.play('boom');
      spawnParticle(z, '💥', 12);
      toast('💣 破坏了 ' + z.name + ' 的政府设施', 'success');
      addNews('破坏', z.name + ' 的政府设施遭到不明袭击');
      break;
    }
  }
  renderPlagueTree();
  renderRebelInit();
  updateUI();
}

/* ---------- 新闻 ---------- */
function addNews(tag, text) {
  newsItems.unshift({ tag, text });
  if (newsItems.length > 12) newsItems.pop();
  renderNews();
}
function renderNews() {
  const track = document.getElementById('ticker-track');
  if (!newsItems.length) {
    track.innerHTML = '<span class="ticker-item">📰 世界局势平静……但暗流涌动</span>';
    return;
  }
  track.innerHTML = newsItems.map(n =>
    '<span class="ticker-item"><span class="tk-tag">[' + n.tag + ']</span>' + n.text + '</span>'
  ).join('');
}

/* ---------- 通知 ---------- */
function toast(msg, type) {
  let layer = document.getElementById('toast-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'toast-layer';
    document.body.appendChild(layer);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + (type || '');
  t.textContent = msg;
  layer.appendChild(t);
  setTimeout(() => {
    t.style.transition = 'opacity .4s';
    t.style.opacity = '0';
    setTimeout(() => t.remove(), 400);
  }, 2800);
}

/* ---------- 速度 ---------- */
function setSpeed(sp) {
  if (!game) return;
  game.speed = sp;
  game.paused = sp === 0;
  if (loop) clearInterval(loop);
  loop = null;
  if (sp > 0 && !game.over) loop = setInterval(gameTick, SPEED_MS[sp]);
  updateUI();
}

/* ---------- tooltip ---------- */
function showTip(e, title, body, cost) {
  const t = document.getElementById('global-tooltip');
  t.innerHTML = (title ? '<div class="gt-title">' + title + '</div>' : '') +
    '<div>' + body + '</div>' +
    (cost ? '<div class="gt-cost">' + cost + '</div>' : '');
  t.style.display = 'block';
  moveTip(e);
}
function moveTip(e) {
  const t = document.getElementById('global-tooltip');
  if (t.style.display === 'none') return;
  let x = e.clientX + 14, y = e.clientY + 14;
  const r = t.getBoundingClientRect();
  if (x + r.width > window.innerWidth) x = e.clientX - r.width - 14;
  if (y + r.height > window.innerHeight) y = e.clientY - r.height - 14;
  t.style.left = x + 'px';
  t.style.top = y + 'px';
}
function hideTip() {
  document.getElementById('global-tooltip').style.display = 'none';
}

/* ---------- 输入 ---------- */
function getZoneAt(px, py) {
  for (const z of game.zones) {
    const r = zoneRect(z);
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return z;
  }
  return null;
}

function setupInput() {
  const cvs = document.getElementById('map-canvas');
  cvs.addEventListener('click', e => {
    if (!game) return;
    const rect = cvs.getBoundingClientRect();
    const z = getZoneAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!z) return;
    game.selected = z;
    useTool(z);
    updateZoneDetail();
  });

  cvs.addEventListener('mousemove', e => {
    if (!game) return;
    const rect = cvs.getBoundingClientRect();
    const z = getZoneAt(e.clientX - rect.left, e.clientY - rect.top);
    const tip = document.getElementById('zone-tooltip');
    if (z) {
      const total = z.pop + z.dead;
      const ip = total > 0 ? (z.infected / total * 100) : 0;
      tip.innerHTML = '<div class="zt-title">' + z.biome.icon + ' ' + z.name + '</div>' +
        '<div class="zt-row"><span>感染</span><b>' + ip.toFixed(0) + '%</b></div>' +
        '<div class="zt-row"><span>民控</span><b>' + z.control.toFixed(0) + '%</b></div>' +
        '<div class="zt-row"><span>稳定</span><b>' + z.stability.toFixed(0) + '%</b></div>' +
        '<div class="zt-row"><span>政府军</span><b>' + Math.floor(z.govForce) + '</b></div>';
      tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX - rect.left + 14, cvs.width - 230) + 'px';
      tip.style.top = Math.min(e.clientY - rect.top + 14, cvs.height - 130) + 'px';
    } else {
      tip.style.display = 'none';
    }
  });
  cvs.addEventListener('mouseleave', () => {
    document.getElementById('zone-tooltip').style.display = 'none';
  });

  document.querySelectorAll('.hb-slot').forEach(s => {
    s.addEventListener('click', () => setTool(s.dataset.tool));
  });

  window.addEventListener('keydown', e => {
    if (!game || !document.getElementById('game-screen').classList.contains('show')) return;
    const map = { '1': 'inspect', '2': 'infect', '3': 'rally', '4': 'deploy', '5': 'sabotage' };
    if (map[e.key]) setTool(map[e.key]);
    if (e.key === ' ') {
      e.preventDefault();
      setSpeed(game.speed === 0 ? 1 : 0);
    }
  });

  document.getElementById('plague-tree').addEventListener('click', e => {
    const it = e.target.closest('.tech-item');
    if (it) buyPlague(it.dataset.id);
  });
  document.getElementById('rebel-initiatives').addEventListener('click', e => {
    const it = e.target.closest('.tech-item');
    if (it) buyRebel(it.dataset.id);
  });

  [['plague-tree', PLAGUE_TREE, '🧬DNA'], ['rebel-initiatives', REBEL_INITIATIVES, '💠绿宝石']].forEach(([pid, tree, unit]) => {
    const el = document.getElementById(pid);
    el.addEventListener('mouseover', e => {
      const it = e.target.closest('.tech-item');
      if (!it) return;
      const item = findItem(tree, it.dataset.id);
      if (item) {
        const owned = pid === 'plague-tree' ? game.hasEvo(item.id) : game.hasAct(item.id);
        showTip(e, item.icon + ' ' + item.name, item.desc,
          owned ? '✓ 已获得' : '花费：' + item.cost + ' ' + unit);
      }
    });
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseout', hideTip);
  });

  document.getElementById('left-tabs').addEventListener('click', e => {
    const t = e.target.closest('.ptab');
    if (!t) return;
    leftTab = t.dataset.tab;
    document.querySelectorAll('#left-tabs .ptab').forEach(b => b.classList.toggle('active', b === t));
    renderPlagueTree();
    SFX.play('click');
  });
  document.getElementById('right-tabs').addEventListener('click', e => {
    const t = e.target.closest('.ptab');
    if (!t) return;
    rightTab = t.dataset.tab;
    document.querySelectorAll('#right-tabs .ptab').forEach(b => b.classList.toggle('active', b === t));
    renderRebelInit();
    SFX.play('click');
  });

  document.querySelectorAll('.speed-btn').forEach(b => {
    b.addEventListener('click', () => setSpeed(+b.dataset.sp));
  });

  document.querySelectorAll('.res-item, .cure-mini').forEach(el => {
    el.addEventListener('mouseover', e => {
      if (el.dataset.tip) showTip(e, '', el.dataset.tip);
    });
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseout', hideTip);
  });
}

/* ---------- 屏幕切换 ---------- */
function show(id) { document.getElementById(id).classList.add('show'); }
function hide(id) { document.getElementById(id).classList.remove('show'); }

function startGame(diff) {
  hide('setup-screen');
  document.getElementById('title-screen').style.display = 'none';
  document.getElementById('game-screen').classList.add('show');
  game = new Game(diff);
  leftTab = 'transmission';
  rightTab = 'civilian';
  newsItems = [];
  addNews('速报', '疫病在 ' + game.getZone(4, 0).name + ' 悄然出现，革命火种已在 ' + game.getZone(1, 2).name + ' 点燃');
  resizeMap();
  setTool('inspect');
  renderPlagueTree();
  renderRebelInit();
  updateUI();
  SFX.ensure();
  SFX.startMusic();
  setSpeed(1);
}

function quitToTitle() {
  if (loop) { clearInterval(loop); loop = null; }
  game = null;
  document.getElementById('game-screen').classList.remove('show');
  document.getElementById('title-screen').style.display = 'flex';
  hide('menu-popup');
  hide('end-popup');
  SFX.stopMusic();
}

/* ---------- 启动 ---------- */
function boot() {
  document.getElementById('btn-play').onclick = () => {
    SFX.ensure();
    SFX.play('click');
    show('setup-screen');
  };
  document.getElementById('btn-howto').onclick = () => {
    SFX.play('click');
    document.getElementById('help-body').innerHTML = HELP_HTML;
    show('help-popup');
  };
  document.getElementById('btn-back-title').onclick = () => {
    SFX.play('click');
    hide('setup-screen');
  };
  document.querySelectorAll('.diff-card').forEach(c => {
    c.onclick = () => {
      SFX.play('levelup');
      startGame(c.dataset.diff);
    };
  });

  const updateSoundBtns = () => {
    const txt = '音效: ' + (SFX.isMuted() ? '关' : '开');
    document.getElementById('btn-sound').textContent = txt;
    document.getElementById('btn-sound2').textContent = txt;
  };
  const toggleSound = () => {
    SFX.setMuted(!SFX.isMuted());
    if (!SFX.isMuted()) SFX.play('click');
    updateSoundBtns();
  };
  document.getElementById('btn-sound').onclick = toggleSound;
  document.getElementById('btn-sound2').onclick = toggleSound;

  document.getElementById('btn-menu').onclick = () => {
    if (!game) return;
    SFX.play('click');
    game.paused = true;
    if (loop) { clearInterval(loop); loop = null; }
    show('menu-popup');
  };
  document.getElementById('btn-resume').onclick = () => {
    SFX.play('click');
    hide('menu-popup');
    setSpeed(game.speed || 1);
  };
  document.getElementById('btn-help2').onclick = () => {
    SFX.play('click');
    document.getElementById('help-body').innerHTML = HELP_HTML;
    show('help-popup');
  };
  document.getElementById('btn-quit').onclick = () => {
    SFX.play('click');
    quitToTitle();
  };
  document.getElementById('btn-help-close').onclick = () => {
    SFX.play('click');
    hide('help-popup');
  };

  document.getElementById('btn-restart').onclick = () => {
    SFX.play('click');
    const d = game ? game.diff : 'normal';
    hide('end-popup');
    startGame(d);
  };
  document.getElementById('btn-to-title').onclick = () => {
    SFX.play('click');
    quitToTitle();
  };

  setupInput();
  initTitleBg();

  const splashes = ['感染世界！', '起义吧！', '方块革命', '为了自由！', '一块一块拆掉旧世界',
    '铁傀儡出击！', '民心所向', '99% 传染率', '嘶嘶嘶……', '也适用于像素！'];
  setInterval(() => {
    const el = document.getElementById('logo-splash');
    if (el) el.textContent = splashes[(Math.random() * splashes.length) | 0];
  }, 3000);

  function raf() {
    animFrame++;
    if (document.getElementById('title-screen').style.display !== 'none') {
      renderTitleBg();
    } else if (game && document.getElementById('game-screen').classList.contains('show')) {
      renderMap();
    }
    requestAnimationFrame(raf);
  }
  raf();

  window.addEventListener('resize', () => {
    initTitleBg();
    if (game) resizeMap();
  });
}

window.addEventListener('DOMContentLoaded', boot);
