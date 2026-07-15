/* ===== UI：快捷栏 / 背包 / 合成 / HUD / 提示 ===== */
(function () {
  'use strict';

  let invOpen = false;
  let dragStack = null; // {id, num, dur}
  let currentCat = 'materials';

  /* ---------- 状态图标行 ---------- */
  const statEls = { health: [], hunger: [], thirst: [], oxygen: [] };
  function buildStatRows() {
    const defs = [
      { row: 'health-row', key: 'health', full: 'heartFull', half: 'heartHalf', empty: 'heartEmpty' },
      { row: 'hunger-row', key: 'hunger', full: 'foodFull', half: 'foodFull', empty: 'foodEmpty' },
      { row: 'thirst-row', key: 'thirst', full: 'dropFull', half: 'dropFull', empty: 'dropEmpty' },
      { row: 'oxygen-row', key: 'oxygen', full: 'bubble', half: 'bubble', empty: null }
    ];
    for (const d of defs) {
      const rowEl = document.getElementById(d.row);
      rowEl.innerHTML = '';
      statEls[d.key] = [];
      for (let i = 0; i < 10; i++) {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'width:18px;height:18px;position:relative;';
        const under = d.empty ? TexGen.statIcon(d.empty) : null;
        if (under) { under.style.cssText = 'position:absolute;inset:0;width:18px;height:18px;'; wrap.appendChild(under); }
        const over = TexGen.statIcon(d.full);
        over.style.cssText = 'position:absolute;inset:0;width:18px;height:18px;';
        wrap.appendChild(over);
        const halfC = TexGen.statIcon(d.half);
        halfC.style.cssText = 'position:absolute;inset:0;width:18px;height:18px;display:none;';
        wrap.appendChild(halfC);
        rowEl.appendChild(wrap);
        statEls[d.key].push({ over, half: halfC });
      }
    }
  }

  function updateStats(p) {
    setRow('health', p.health);
    setRow('hunger', p.hunger);
    setRow('thirst', p.thirst);
    // 氧气只在水下显示
    const oxRow = document.getElementById('oxygen-row');
    if (p.oxygen < 19.9) {
      oxRow.style.visibility = 'visible';
      setRow('oxygen', p.oxygen);
    } else {
      oxRow.style.visibility = 'hidden';
    }
    // 低血量抖动
    const shake = p.health <= 6;
    statEls.health.forEach(e => e.over.classList.toggle('shake', shake));
  }

  function setRow(key, value) {
    const icons = statEls[key];
    for (let i = 0; i < 10; i++) {
      const v = value - i * 2;
      icons[i].over.style.display = v >= 1.5 ? '' : 'none';
      icons[i].half.style.display = (v >= 0.5 && v < 1.5) ? '' : 'none';
    }
  }

  /* ---------- 快捷栏 ---------- */
  const hotbarSlots = [];
  function buildHotbar() {
    const bar = document.getElementById('hotbar');
    bar.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const el = document.createElement('div');
      el.className = 'slot';
      bar.appendChild(el);
      hotbarSlots.push(el);
    }
  }

  function renderSlot(el, stack, showDur) {
    el.innerHTML = '';
    if (!stack) return;
    const def = GameData.ITEMS[stack.id];
    el.appendChild(TexGen.iconClone(def.icon));
    if (stack.num > 1) {
      const c = document.createElement('span');
      c.className = 'count';
      c.textContent = stack.num;
      el.appendChild(c);
    }
    if (stack.dur !== undefined && def.durability && stack.dur < def.durability) {
      const bar = document.createElement('div');
      bar.className = 'durability';
      const fill = document.createElement('div');
      const f = stack.dur / def.durability;
      fill.style.width = (f * 100) + '%';
      fill.style.background = f > 0.5 ? '#4cff4c' : f > 0.25 ? '#ffd24c' : '#ff4c4c';
      bar.appendChild(fill);
      el.appendChild(bar);
    }
  }

  let nameTimer = null;
  function refreshHotbar() {
    if (hotbarSlots.length < 9) return;
    const p = Player.data;
    for (let i = 0; i < 9; i++) {
      hotbarSlots[i].classList.toggle('selected', i === p.hotbarIndex);
      renderSlot(hotbarSlots[i], p.inventory[i]);
    }
    if (invOpen) refreshInventory();
  }

  function showHeldName() {
    const p = Player.data;
    const it = p.inventory[p.hotbarIndex];
    const el = document.getElementById('held-item-name');
    el.textContent = it ? GameData.ITEMS[it.id].name : '';
    el.style.opacity = 1;
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => { el.style.opacity = 0; }, 1500);
  }

  /* ---------- 背包 ---------- */
  const invSlots = [];
  function buildInventory() {
    const grid = document.getElementById('inv-grid');
    const hb = document.getElementById('inv-hotbar');
    grid.innerHTML = ''; hb.innerHTML = '';
    for (let i = 9; i < 36; i++) invSlots[i] = makeInvSlot(grid, i);
    for (let i = 0; i < 9; i++) invSlots[i] = makeInvSlot(hb, i);

    // 分类页签
    const tabs = document.getElementById('craft-tabs');
    tabs.innerHTML = '';
    for (const cat of GameData.RECIPE_CATS) {
      const el = document.createElement('div');
      el.className = 'craft-tab';
      el.textContent = cat.name;
      el.dataset.cat = cat.id;
      el.onclick = () => { currentCat = cat.id; AudioSys.play('click'); refreshCrafting(); };
      tabs.appendChild(el);
    }
  }

  function makeInvSlot(parent, index) {
    const el = document.createElement('div');
    el.className = 'slot';
    el.dataset.index = index;
    el.addEventListener('mousedown', e => onSlotClick(e, index));
    el.addEventListener('mouseenter', () => showSlotTooltip(el, index));
    el.addEventListener('mouseleave', hideTooltip);
    parent.appendChild(el);
    return el;
  }

  function onSlotClick(e, index) {
    e.preventDefault();
    const inv = Player.data.inventory;
    const cur = inv[index];
    AudioSys.play('click');

    if (e.button === 0) {
      // 左键：拿起/放下/交换/合并
      if (!dragStack) {
        if (cur) { dragStack = cur; inv[index] = null; }
      } else {
        if (!cur) { inv[index] = dragStack; dragStack = null; }
        else if (cur.id === dragStack.id && GameData.ITEMS[cur.id].stack > 1) {
          const max = GameData.ITEMS[cur.id].stack;
          const add = Math.min(dragStack.num, max - cur.num);
          cur.num += add; dragStack.num -= add;
          if (dragStack.num <= 0) dragStack = null;
        } else {
          inv[index] = dragStack; dragStack = cur;
        }
      }
    } else if (e.button === 2) {
      // 右键：放一个 / 拿一半
      if (dragStack) {
        if (!cur) {
          inv[index] = { id: dragStack.id, num: 1, dur: dragStack.dur };
          dragStack.num -= 1;
          if (dragStack.num <= 0) dragStack = null;
        } else if (cur.id === dragStack.id && cur.num < GameData.ITEMS[cur.id].stack) {
          cur.num += 1; dragStack.num -= 1;
          if (dragStack.num <= 0) dragStack = null;
        }
      } else if (cur && cur.num > 1) {
        const half = Math.ceil(cur.num / 2);
        dragStack = { id: cur.id, num: cur.num - half, dur: cur.dur };
        cur.num = half;
      }
    }
    refreshHotbar();
    refreshInventory();
    updateDragGhost(e);
  }

  function refreshInventory() {
    const inv = Player.data.inventory;
    for (let i = 0; i < 36; i++) renderSlot(invSlots[i], inv[i]);
    refreshCrafting();
  }

  function updateDragGhost(e) {
    const ghost = document.getElementById('drag-ghost');
    if (!dragStack) { ghost.classList.add('hidden'); return; }
    ghost.classList.remove('hidden');
    ghost.innerHTML = '';
    ghost.appendChild(TexGen.iconClone(GameData.ITEMS[dragStack.id].icon));
    if (dragStack.num > 1) {
      const c = document.createElement('span');
      c.className = 'count';
      c.textContent = dragStack.num;
      ghost.appendChild(c);
    }
    if (e) { ghost.style.left = (e.clientX - 20) + 'px'; ghost.style.top = (e.clientY - 20) + 'px'; }
  }

  document.addEventListener('mousemove', e => {
    if (dragStack) updateDragGhost(e);
    const tt = document.getElementById('tooltip');
    if (!tt.classList.contains('hidden')) {
      tt.style.left = Math.min(window.innerWidth - 300, e.clientX + 16) + 'px';
      tt.style.top = (e.clientY + 12) + 'px';
    }
  });

  /* ---------- 工具提示 ---------- */
  function showSlotTooltip(el, index) {
    const stack = Player.data.inventory[index];
    if (!stack) return hideTooltip();
    const def = GameData.ITEMS[stack.id];
    const tt = document.getElementById('tooltip');
    let html = '<div class="t-name">' + def.name + '</div>';
    if (def.desc) html += '<div class="t-desc">' + def.desc + '</div>';
    if (stack.dur !== undefined) html += '<div class="t-desc">耐久：' + stack.dur + ' / ' + def.durability + '</div>';
    if (def.food) html += '<div class="t-desc">🍗 饱食 +' + def.food + '</div>';
    if (def.water) html += '<div class="t-desc">💧 水分 +' + def.water + '</div>';
    tt.innerHTML = html;
    tt.classList.remove('hidden');
  }
  function hideTooltip() { document.getElementById('tooltip').classList.add('hidden'); }

  /* ---------- 合成 ---------- */
  function refreshCrafting() {
    document.querySelectorAll('.craft-tab').forEach(el =>
      el.classList.toggle('active', el.dataset.cat === currentCat));
    const list = document.getElementById('craft-list');
    list.innerHTML = '';
    for (const r of GameData.RECIPES) {
      if (r.cat !== currentCat) continue;
      const def = GameData.ITEMS[r.out];
      const el = document.createElement('div');
      el.className = 'recipe';
      let canCraft = true;
      let costHtml = '';
      for (const [cid, cn] of Object.entries(r.cost)) {
        const have = Player.countItem(cid);
        const ok = have >= cn;
        if (!ok) canCraft = false;
        costHtml += '<span class="ing ' + (ok ? 'have' : 'lack') + '">' +
          '<canvas data-icon="' + GameData.ITEMS[cid].icon + '" class="icon"></canvas>' + have + '/' + cn + '</span>';
      }
      if (!canCraft) el.classList.add('locked');
      el.innerHTML =
        '<canvas data-icon="' + def.icon + '" class="icon"></canvas>' +
        '<span class="r-name">' + def.name + (r.num > 1 ? ' ×' + r.num : '') + '</span>' +
        '<span class="r-cost">' + costHtml + '</span>';
      // 替换 canvas 占位为真实图标
      el.querySelectorAll('canvas[data-icon]').forEach(c => {
        c.replaceWith(TexGen.iconClone(c.dataset.icon));
      });
      el.onclick = () => {
        if (!canCraft) { AudioSys.play('click'); return; }
        for (const [cid, cn] of Object.entries(r.cost)) Player.consume(cid, cn);
        Player.give(r.out, r.num);
        AudioSys.play('craft');
        refreshInventory();
        refreshHotbar();
      };
      el.onmouseenter = () => {
        const tt = document.getElementById('tooltip');
        tt.innerHTML = '<div class="t-name">' + def.name + '</div><div class="t-desc">' + (def.desc || '') + '</div>';
        tt.classList.remove('hidden');
      };
      el.onmouseleave = hideTooltip;
      list.appendChild(el);
    }
  }

  /* ---------- 建造面板 ---------- */
  function refreshBuildPanel() {
    const panel = document.getElementById('build-panel');
    const p = Player.data;
    const held = Player.heldItem();
    if (!held || GameData.ITEMS[held.id].tool !== 'hammer') {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');
    panel.innerHTML = '';
    GameData.BUILD_PIECES.forEach((piece, i) => {
      const el = document.createElement('div');
      el.className = 'build-opt' + (i === p.buildPiece ? ' selected' : '');
      let afford = true;
      let costTxt = [];
      for (const [cid, cn] of Object.entries(piece.cost)) {
        const have = Player.countItem(cid);
        if (have < cn) afford = false;
        costTxt.push(GameData.ITEMS[cid].name + ' ' + have + '/' + cn);
      }
      el.appendChild(TexGen.iconClone(piece.icon));
      const info = document.createElement('div');
      info.innerHTML = piece.name + '<br><span class="cost ' + (afford ? 'ok' : 'no') + '">' + costTxt.join('  ') + '</span>';
      el.appendChild(info);
      panel.appendChild(el);
    });
  }

  /* ---------- Toast ---------- */
  function toast(text, icon) {
    const area = document.getElementById('toast-area');
    const el = document.createElement('div');
    el.className = 'toast';
    if (icon) el.appendChild(TexGen.iconClone(icon));
    const span = document.createElement('span');
    span.textContent = text;
    el.appendChild(span);
    area.appendChild(el);
    while (area.children.length > 4) area.removeChild(area.firstChild);
    setTimeout(() => el.classList.add('fade'), 2200);
    setTimeout(() => el.remove(), 3000);
  }

  /* ---------- 交互提示 ---------- */
  let tipShownThisFrame = false;
  function setInteractTip(html) {
    const el = document.getElementById('interact-tip');
    if (html) {
      el.innerHTML = html;
      el.classList.remove('hidden');
      tipShownThisFrame = true;
    }
  }
  function clearInteractTipFrame() {
    if (!tipShownThisFrame) document.getElementById('interact-tip').classList.add('hidden');
    tipShownThisFrame = false;
  }

  /* ---------- 进度条 ---------- */
  function setProgress(label, frac) {
    const el = document.getElementById('progress-cast');
    if (frac === null) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    document.getElementById('progress-cast-fill').style.width = (frac * 100) + '%';
    document.getElementById('progress-cast-label').textContent = label;
  }

  /* ---------- 背包开关 ---------- */
  function toggleInventory(open) {
    invOpen = open === undefined ? !invOpen : open;
    document.getElementById('inventory-screen').classList.toggle('hidden', !invOpen);
    if (invOpen) { refreshInventory(); AudioSys.play('click'); }
    else {
      hideTooltip();
      // 拖拽中物品放回
      if (dragStack) {
        const inv = Player.data.inventory;
        const idx = inv.findIndex(s => s === null);
        if (idx >= 0) inv[idx] = dragStack;
        dragStack = null;
        updateDragGhost();
        refreshHotbar();
      }
    }
    return invOpen;
  }

  document.addEventListener('contextmenu', e => e.preventDefault());

  function init() {
    buildStatRows();
    buildHotbar();
    buildInventory();
  }

  window.UI = {
    init, refreshHotbar, refreshInventory, updateStats, toast, showHeldName,
    setInteractTip, clearInteractTipFrame, refreshBuildPanel, toggleInventory, setProgress,
    get invOpen() { return invOpen; }
  };
})();
