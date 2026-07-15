// ============================================================
// ui.js — HUD / 物品栏 / 合成 / 商店对话 / 结局界面
// ============================================================
'use strict';

const UI = (() => {
  const $ = (id) => document.getElementById(id);
  let cursorItem = null;       // 光标携带 {id,count,...}
  let cursorEl = null;
  let invOpen = false;
  let deskOpen = false;
  let craftSlots = [null, null, null];
  let iconURL = {};

  function iconSrc(itemId) {
    const def = Items.get(itemId);
    const key = def.icon;
    if (!iconURL[key]) iconURL[key] = (Tex.icons[key] || Tex.icons.stick).toDataURL();
    return iconURL[key];
  }

  // ---------------- 初始化 ----------------
  function init() {
    // 心形
    const row = $('hearts-row');
    for (let i = 0; i < 10; i++) {
      const img = document.createElement('img');
      img.src = Tex.hearts.full.toDataURL();
      row.appendChild(img);
    }
    // 快捷栏
    const hb = $('hotbar');
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('div');
      d.className = 'hotbar-slot';
      d.dataset.slot = i;
      d.addEventListener('click', () => { Game.player.sel = i; AudioSys.sfx('click'); updateHotbar(); });
      hb.appendChild(d);
    }
    $('hud-hint').textContent = 'E 互动 · 空格 攻击/使用工具 · I 物品栏 · Shift 奔跑 · Q 丢弃';

    // 物品栏格子
    buildGrid($('inv-grid'), 27, 'inv', 9);
    buildGrid($('inv-hotbar'), 9, 'inv', 0);
    buildGrid($('desk-grid'), 9, 'desk', 0);
    buildGrid($('craft-inputs'), 3, 'craft', 0);
    $('craft-result').addEventListener('click', takeCraftResult);
    $('craft-result').addEventListener('mousemove', (e) => {
      const r = currentRecipe();
      if (r) showTooltipItem(e, { id: r.output, count: r.count });
    });
    $('craft-result').addEventListener('mouseleave', hideTooltip);

    // 光标物品
    cursorEl = document.createElement('div');
    cursorEl.id = 'cursor-item';
    cursorEl.classList.add('hidden');
    document.body.appendChild(cursorEl);
    document.addEventListener('mousemove', (e) => {
      cursorEl.style.left = (e.clientX - 20) + 'px';
      cursorEl.style.top = (e.clientY - 20) + 'px';
    });

    $('recipe-book-btn').addEventListener('click', () => { showRecipes(); AudioSys.sfx('click'); });
    $('recipe-close').addEventListener('click', () => { $('recipe-screen').classList.add('hidden'); AudioSys.sfx('click'); });
    $('end-restart').addEventListener('click', () => location.reload());

    updateHUD();
  }

  function buildGrid(container, count, kind, offset) {
    container.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const d = document.createElement('div');
      d.className = 'slot';
      d.dataset.kind = kind;
      d.dataset.idx = i + offset;
      d.addEventListener('click', (e) => slotClick(kind, i + offset, e));
      d.addEventListener('mousemove', (e) => {
        const s = getSlot(kind, i + offset);
        if (s) showTooltipItem(e, s); else hideTooltip();
      });
      d.addEventListener('mouseleave', hideTooltip);
      container.appendChild(d);
    }
  }

  function getSlot(kind, idx) {
    if (kind === 'inv') return Game.player.inv[idx];
    if (kind === 'desk') return Game.player.desk[idx];
    if (kind === 'craft') return craftSlots[idx];
    return null;
  }
  function setSlot(kind, idx, val) {
    if (kind === 'inv') Game.player.inv[idx] = val;
    else if (kind === 'desk') Game.player.desk[idx] = val;
    else if (kind === 'craft') craftSlots[idx] = val;
  }

  function slotClick(kind, idx) {
    const cur = getSlot(kind, idx);
    if (!cursorItem && cur) {
      cursorItem = cur; setSlot(kind, idx, null);
      AudioSys.sfx('slot');
    } else if (cursorItem && !cur) {
      setSlot(kind, idx, cursorItem); cursorItem = null;
      AudioSys.sfx('slot');
    } else if (cursorItem && cur) {
      if (cur.id === cursorItem.id) {
        const max = Items.get(cur.id).stackMax;
        const add = Math.min(cursorItem.count, max - cur.count);
        cur.count += add; cursorItem.count -= add;
        if (cursorItem.count <= 0) cursorItem = null;
      } else {
        const tmp = cur; setSlot(kind, idx, cursorItem); cursorItem = tmp;
      }
      AudioSys.sfx('slot');
    }
    refreshInv();
  }

  // ---------------- 合成 ----------------
  function currentRecipe() {
    const ids = craftSlots.filter(Boolean).map(s => s.id).sort();
    if (ids.length < 2) return null;
    for (const r of Items.recipes) {
      if (r.inputs.length === ids.length && r.inputs.every((v, i) => v === ids[i])) {
        return r;
      }
    }
    return null;
  }
  function takeCraftResult() {
    const r = currentRecipe();
    if (!r) return;
    if (Game.player.int < r.intReq) {
      Game.toast(`智力不足 (需要 ${r.intReq})，去图书馆读书吧`, 'bad');
      AudioSys.sfx('locked');
      return;
    }
    if (cursorItem) return;
    // 消耗材料（钥匙拓模时钥匙保留）
    const keepKeys = ['keyRed', 'keyYellow', 'keyGreen'];
    for (let i = 0; i < 3; i++) {
      const s = craftSlots[i];
      if (!s) continue;
      if (r.output.startsWith('mold') && keepKeys.includes(s.id)) continue;
      s.count--;
      if (s.count <= 0) craftSlots[i] = null;
    }
    const def = Items.get(r.output);
    cursorItem = { id: r.output, count: r.count, uses: def.uses || null };
    AudioSys.sfx('craft');
    Game.toast(`合成了 ${def.name}！`, 'good');
    refreshInv();
  }

  function showRecipes() {
    const list = $('recipe-list');
    list.innerHTML = '';
    const sorted = [...Items.recipes].sort((a, b) => a.intReq - b.intReq);
    for (const r of sorted) {
      const row = document.createElement('div');
      row.className = 'recipe-row' + (Game.player.int < r.intReq ? ' locked' : '');
      r.inputs.forEach((inp, i) => {
        if (i > 0) {
          const plus = document.createElement('span');
          plus.className = 'recipe-plus'; plus.textContent = '+';
          row.appendChild(plus);
        }
        const img = document.createElement('img');
        img.src = iconSrc(inp); img.title = Items.get(inp).name;
        row.appendChild(img);
      });
      const arrow = document.createElement('span');
      arrow.className = 'recipe-plus'; arrow.textContent = '➜';
      row.appendChild(arrow);
      const out = document.createElement('img');
      out.src = iconSrc(r.output);
      row.appendChild(out);
      const name = document.createElement('span');
      name.className = 'recipe-name';
      name.innerHTML = `${Items.get(r.output).name}${r.count > 1 ? ' x' + r.count : ''}` +
        (r.intReq > 0 ? `<span class="recipe-int">需要智力 ${r.intReq}</span>` : '');
      row.appendChild(name);
      list.appendChild(row);
    }
    $('recipe-screen').classList.remove('hidden');
  }

  // ---------------- 渲染槽位 ----------------
  function renderSlotEl(el, slot) {
    el.innerHTML = '';
    if (!slot) return;
    const def = Items.get(slot.id);
    const img = document.createElement('img');
    img.src = iconSrc(slot.id);
    img.draggable = false;
    el.appendChild(img);
    if (slot.count > 1) {
      const c = document.createElement('span');
      c.className = 'slot-count'; c.textContent = slot.count;
      el.appendChild(c);
    }
    if (def.contraband) {
      const c = document.createElement('span');
      c.className = 'slot-contraband'; c.textContent = '⚠';
      el.appendChild(c);
    }
  }

  function refreshInv() {
    if (invOpen) {
      document.querySelectorAll('#inv-grid .slot, #inv-hotbar .slot, #desk-grid .slot, #craft-inputs .slot').forEach(el => {
        renderSlotEl(el, getSlot(el.dataset.kind, +el.dataset.idx));
      });
      const r = currentRecipe();
      const resEl = $('craft-result');
      renderSlotEl(resEl, r ? { id: r.output, count: r.count } : null);
      if (r && Game.player.int < r.intReq) resEl.style.opacity = 0.4; else resEl.style.opacity = 1;
    }
    // 光标
    if (cursorItem) {
      cursorEl.classList.remove('hidden');
      renderSlotEl(cursorEl, cursorItem);
    } else cursorEl.classList.add('hidden');
    updateHotbar();
  }

  function updateHotbar() {
    const slots = document.querySelectorAll('#hotbar .hotbar-slot');
    slots.forEach((el, i) => {
      renderSlotEl(el, Game.player.inv[i]);
      el.classList.toggle('selected', Game.player.sel === i);
    });
  }

  // ---------------- 物品栏开关 ----------------
  function toggleInventory(nearDesk) {
    if (invOpen) return closeInventory();
    invOpen = true;
    deskOpen = !!nearDesk;
    $('desk-area').classList.toggle('hidden', !deskOpen);
    $('inventory-screen').classList.remove('hidden');
    AudioSys.sfx('invOpen');
    refreshInv();
  }
  function closeInventory() {
    if (!invOpen) return;
    invOpen = false;
    // 拿回合成格和光标里的东西
    for (let i = 0; i < 3; i++) {
      if (craftSlots[i]) { Game.player.addItem(craftSlots[i].id, craftSlots[i].count); craftSlots[i] = null; }
    }
    if (cursorItem) { Game.player.addItem(cursorItem.id, cursorItem.count); cursorItem = null; }
    $('inventory-screen').classList.add('hidden');
    $('recipe-screen').classList.add('hidden');
    hideTooltip();
    AudioSys.sfx('invClose');
    refreshInv();
  }

  // ---------------- Tooltip ----------------
  function showTooltipItem(e, slot) {
    const def = Items.get(slot.id);
    const tt = $('tooltip');
    let html = `<div class="tt-name">${def.name}</div>`;
    if (def.contraband) html += `<div class="tt-contraband">⚠ 违禁品 — 被搜到会没收</div>`;
    if (def.weapon) html += `<div class="tt-extra">攻击力 +${def.damage}</div>`;
    if (def.food) html += `<div class="tt-extra">恢复 ❤${def.food.hp} 体力${def.food.stam}</div>`;
    if (slot.wear) html += `<div class="tt-extra">耐久 ${Math.round((1 - slot.wear) * 100)}%</div>`;
    html += `<div class="tt-desc">${def.desc}</div>`;
    tt.innerHTML = html;
    tt.classList.remove('hidden');
    tt.style.left = Math.min(window.innerWidth - 320, e.clientX + 16) + 'px';
    tt.style.top = Math.min(window.innerHeight - 120, e.clientY + 10) + 'px';
  }
  function hideTooltip() { $('tooltip').classList.add('hidden'); }

  // ---------------- HUD ----------------
  let lastHearts = -1;
  function updateHUD() {
    const p = Game.player;
    if (!p) return;
    $('clock-day').textContent = `第 ${Systems.day} 天`;
    $('clock-time').textContent = Systems.fmt(Systems.minutes);
    $('schedule-name').textContent = Systems.currentPeriod.name;
    $('schedule-fill').style.width = (Systems.attendanceRatio * 100) + '%';
    $('money-val').textContent = p.money;
    $('heat-fill').style.width = Systems.heat + '%';
    $('hud-heat').classList.toggle('alarm', Systems.alarm);
    // 心
    const hearts = Math.round(p.hp / 10 * 2) / 2;
    if (hearts !== lastHearts) {
      lastHearts = hearts;
      const imgs = $('hearts-row').children;
      for (let i = 0; i < 10; i++) {
        const v = hearts - i;
        imgs[i].src = (v >= 1 ? Tex.hearts.full : v >= 0.5 ? Tex.hearts.half : Tex.hearts.empty).toDataURL();
      }
    }
    $('stamina-fill').style.width = p.stamina + '%';
    // 属性
    $('stat-str').style.width = p.str + '%'; $('stat-str-v').textContent = Math.floor(p.str);
    $('stat-spd').style.width = p.spd + '%'; $('stat-spd-v').textContent = Math.floor(p.spd);
    $('stat-int').style.width = p.int + '%'; $('stat-int-v').textContent = Math.floor(p.int);
  }

  // ---------------- 互动提示 ----------------
  function setPrompt(text) {
    const el = $('interact-prompt');
    if (!text) { el.classList.add('hidden'); return; }
    el.innerHTML = text;
    el.classList.remove('hidden');
  }

  // ---------------- 对话/商店 ----------------
  let dialogOpen = false;
  function showDialog(name, text, options) {
    dialogOpen = true;
    $('dialog-name').textContent = name;
    $('dialog-text').textContent = text;
    const box = $('dialog-options');
    box.innerHTML = '';
    for (const opt of options) {
      const d = document.createElement('div');
      d.className = 'dialog-opt' + (opt.disabled ? ' disabled' : '');
      let html = '';
      if (opt.icon) html += `<img src="${iconSrc(opt.icon)}">`;
      html += `<span>${opt.label}</span>`;
      if (opt.price != null) html += `<span class="opt-price">$${opt.price}</span>`;
      d.innerHTML = html;
      if (!opt.disabled) d.addEventListener('click', () => { AudioSys.sfx('click'); opt.fn(); });
      box.appendChild(d);
    }
    $('dialog-screen').classList.remove('hidden');
  }
  function closeDialog() {
    dialogOpen = false;
    $('dialog-screen').classList.add('hidden');
  }

  // ---------------- 结局 ----------------
  function showEnd(win, method, days) {
    const p = Game.player;
    $('end-title').textContent = win ? '🎉 越狱成功！' : '越狱失败';
    $('end-title').classList.toggle('fail', !win);
    $('end-detail').textContent =
      `逃脱方式：${method}\n用时：${days} 天\n` +
      `最终属性：力量 ${Math.floor(p.str)} / 速度 ${Math.floor(p.spd)} / 智力 ${Math.floor(p.int)}\n` +
      `身上现金：$${p.money}`;
    $('end-screen').classList.remove('hidden');
    $('hud').classList.add('hidden');
  }

  return {
    init, updateHUD, refreshInv, updateHotbar, toggleInventory, closeInventory,
    setPrompt, showDialog, closeDialog, showEnd, iconSrc,
    get invOpen() { return invOpen; },
    get dialogOpen() { return dialogOpen; },
  };
})();
