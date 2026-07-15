const OS = (() => {
  const state = {
    zIndex: 100,
    windows: new Map(),
    apps: {},
    activeApp: "Finder",
    settings: { theme: "dark", wallpaper: "aurora", brightness: 90, volume: 70, wifi: true, bluetooth: true, airdrop: true },
  };

  const layer = () => document.getElementById("windows-layer");

  function registerApp(id, config) { state.apps[id] = config; }

  function launch(id) {
    const app = state.apps[id];
    if (!app) return;
    if (state.windows.has(id)) {
      const w = state.windows.get(id);
      if (w.minimized) restoreWindow(id);
      focusWindow(id);
      return;
    }
    createWindow(id, app);
  }

  function createWindow(id, app) {
    const w = document.createElement("div");
    w.className = "window";
    const width = app.width || 640, height = app.height || 440;
    const offset = state.windows.size * 26;
    const left = Math.max(20, (window.innerWidth - width) / 2 + offset - 60);
    const top = Math.max(40, (window.innerHeight - height) / 2 - 30 + offset);
    w.style.width = width + "px";
    w.style.height = height + "px";
    w.style.left = left + "px";
    w.style.top = top + "px";
    w.style.zIndex = ++state.zIndex;
    w.dataset.app = id;

    w.innerHTML = `
      <div class="titlebar">
        <div class="traffic">
          <span class="t-close" title="关闭"><svg viewBox="0 0 12 12" width="8" height="8"><path stroke="currentColor" stroke-width="1.5" d="M3 3l6 6M9 3l-6 6"/></svg></span>
          <span class="t-min" title="最小化"><svg viewBox="0 0 12 12" width="8" height="8"><path stroke="currentColor" stroke-width="1.5" d="M3 6h6"/></svg></span>
          <span class="t-max" title="全屏"><svg viewBox="0 0 12 12" width="8" height="8"><path stroke="currentColor" stroke-width="1.5" fill="none" d="M3.5 3.5h5v5z"/></svg></span>
        </div>
        <div class="win-title">${app.title}</div>
      </div>
      <div class="win-content"></div>
      ${app.resizable === false ? "" : '<div class="resize-handle"></div>'}
    `;
    layer().appendChild(w);

    const content = w.querySelector(".win-content");
    const rec = { el: w, minimized: false, maximized: false, prevRect: null, app: id, instance: null };
    state.windows.set(id, rec);

    if (app.mount) rec.instance = app.mount(content, rec);

    setupWindowInteractions(id, w, app);
    focusWindow(id);
    updateDockRunning();
  }

  function setupWindowInteractions(id, w, app) {
    const titlebar = w.querySelector(".titlebar");
    w.addEventListener("mousedown", () => focusWindow(id), true);

    w.querySelector(".t-close").addEventListener("click", (e) => { e.stopPropagation(); closeWindow(id); });
    w.querySelector(".t-min").addEventListener("click", (e) => { e.stopPropagation(); minimizeWindow(id); });
    w.querySelector(".t-max").addEventListener("click", (e) => { e.stopPropagation(); toggleMaximize(id); });

    let drag = null;
    titlebar.addEventListener("mousedown", (e) => {
      if (e.target.closest(".traffic")) return;
      const rec = state.windows.get(id);
      if (rec.maximized) return;
      drag = { x: e.clientX, y: e.clientY, left: w.offsetLeft, top: w.offsetTop };
      e.preventDefault();
    });
    titlebar.addEventListener("dblclick", (e) => { if (!e.target.closest(".traffic")) toggleMaximize(id); });

    const handle = w.querySelector(".resize-handle");
    let resize = null;
    if (handle) handle.addEventListener("mousedown", (e) => {
      resize = { x: e.clientX, y: e.clientY, w: w.offsetWidth, h: w.offsetHeight };
      e.preventDefault(); e.stopPropagation();
    });

    const onMove = (e) => {
      if (drag) {
        w.style.left = Math.max(-40, drag.left + e.clientX - drag.x) + "px";
        w.style.top = Math.max(26, drag.top + e.clientY - drag.y) + "px";
      } else if (resize) {
        const nw = Math.max(app.minW || 280, resize.w + e.clientX - resize.x);
        const nh = Math.max(app.minH || 180, resize.h + e.clientY - resize.y);
        w.style.width = nw + "px"; w.style.height = nh + "px";
        const rec = state.windows.get(id);
        if (rec.instance && rec.instance.onResize) rec.instance.onResize();
      }
    };
    const onUp = () => { drag = null; resize = null; };
    w._onMove = onMove; w._onUp = onUp;
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  function focusWindow(id) {
    const rec = state.windows.get(id);
    if (!rec) return;
    state.windows.forEach((r) => r.el.classList.remove("focused"));
    rec.el.classList.add("focused");
    rec.el.style.zIndex = ++state.zIndex;
    state.activeApp = state.apps[id].title;
    document.getElementById("active-app-name").textContent = state.apps[id].menuName || state.apps[id].title;
    if (rec.instance && rec.instance.onFocus) rec.instance.onFocus();
  }

  function closeWindow(id) {
    const rec = state.windows.get(id);
    if (!rec) return;
    if (rec.instance && rec.instance.onClose) rec.instance.onClose();
    rec.el.classList.add("closing");
    document.removeEventListener("mousemove", rec.el._onMove);
    document.removeEventListener("mouseup", rec.el._onUp);
    setTimeout(() => { rec.el.remove(); state.windows.delete(id); updateDockRunning(); }, 190);
  }

  function minimizeWindow(id) {
    const rec = state.windows.get(id);
    if (!rec || rec.minimized) return;
    rec.el.classList.add("minimizing");
    setTimeout(() => { rec.el.style.display = "none"; rec.el.classList.remove("minimizing"); rec.minimized = true; }, 340);
  }

  function restoreWindow(id) {
    const rec = state.windows.get(id);
    if (!rec) return;
    rec.el.style.display = "flex";
    rec.minimized = false;
    rec.el.style.animation = "winopen .28s var(--ease-spring)";
    focusWindow(id);
  }

  function toggleMaximize(id) {
    const rec = state.windows.get(id);
    if (!rec) return;
    const w = rec.el;
    if (rec.maximized) {
      Object.assign(w.style, rec.prevRect);
      w.classList.remove("win-maximized");
      rec.maximized = false;
    } else {
      rec.prevRect = { left: w.style.left, top: w.style.top, width: w.style.width, height: w.style.height };
      Object.assign(w.style, { left: "0px", top: "var(--menubar-h)", width: "100vw", height: "calc(100vh - var(--menubar-h) - var(--dock-h) - 14px)" });
      w.classList.add("win-maximized");
      rec.maximized = true;
    }
    if (rec.instance && rec.instance.onResize) setTimeout(() => rec.instance.onResize(), 50);
  }

  function updateDockRunning() {
    document.querySelectorAll(".dock-item").forEach((el) => {
      const id = el.dataset.app;
      el.classList.toggle("running", state.windows.has(id));
    });
  }

  // -------- Dock --------
  function buildDock() {
    const dock = document.getElementById("dock");
    const order = ["finder", "sep", "calculator", "settings", "terminal", "shooter"];
    order.forEach((id) => {
      if (id === "sep") { const s = document.createElement("div"); s.className = "dock-sep"; dock.appendChild(s); return; }
      const app = state.apps[id];
      const item = document.createElement("div");
      item.className = "dock-item";
      item.dataset.app = id;
      item.innerHTML = `<div class="dock-tooltip">${app.title}</div><div class="dock-icon ${app.iconClass}">${app.icon}</div><div class="dock-dot"></div>`;
      item.addEventListener("click", () => { bounce(item); launch(id); });
      dock.appendChild(item);
    });
    setupDockMagnify(dock);
  }

  function bounce(item) {
    const icon = item.querySelector(".dock-icon");
    icon.animate([{ transform: "translateY(0)" }, { transform: "translateY(-22px)" }, { transform: "translateY(0)" }], { duration: 500, easing: "ease-out" });
  }

  function setupDockMagnify(dock) {
    const items = () => Array.from(dock.querySelectorAll(".dock-item"));
    dock.addEventListener("mousemove", (e) => {
      items().forEach((item) => {
        const rect = item.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        const dist = Math.abs(e.clientX - center);
        const max = 130;
        let scale = 1;
        if (dist < max) scale = 1 + 0.55 * (1 - dist / max);
        item.style.transform = `scale(${scale}) translateY(${-(scale - 1) * 20}px)`;
      });
    });
    dock.addEventListener("mouseleave", () => { items().forEach((i) => (i.style.transform = "")); });
  }

  // -------- Menubar clock --------
  function startClock() {
    const dateEl = document.getElementById("clock-date");
    const timeEl = document.getElementById("clock-time");
    const days = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    const tick = () => {
      const d = new Date();
      dateEl.textContent = `${days[d.getDay()]} ${d.getMonth() + 1}月${d.getDate()}日`;
      timeEl.textContent = d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
    };
    tick();
    setInterval(tick, 1000);
  }

  // -------- Theme & wallpaper --------
  function applyTheme(theme) {
    state.settings.theme = theme;
    document.body.classList.toggle("theme-dark", theme === "dark");
    document.body.classList.toggle("theme-light", theme === "light");
    document.querySelectorAll("[data-theme]").forEach((el) => el.classList.toggle("active", el.dataset.theme === theme));
    document.dispatchEvent(new CustomEvent("os-theme", { detail: theme }));
  }
  function setWallpaper(name) {
    state.settings.wallpaper = name;
    document.body.dataset.wallpaper = name;
    document.querySelectorAll(".wp-thumb").forEach((el) => el.classList.toggle("active", el.dataset.wp === name));
  }
  function setBrightness(v) {
    state.settings.brightness = v;
    document.getElementById("brightness-overlay").style.opacity = (1 - v / 100) * 0.65;
  }

  // -------- Popups: apple menu & control center --------
  function setupPopups() {
    const appleMenu = document.getElementById("apple-menu");
    const cc = document.getElementById("control-center");
    const shield = document.getElementById("context-shield");
    let openPopup = null;

    const closeAll = () => {
      appleMenu.classList.add("hidden");
      cc.classList.add("hidden");
      shield.classList.add("hidden");
      document.getElementById("status-control").classList.remove("active");
      openPopup = null;
    };
    shield.addEventListener("click", closeAll);
    shield.addEventListener("contextmenu", (e) => { e.preventDefault(); closeAll(); });

    document.querySelector(".menu-logo").addEventListener("click", (e) => {
      e.stopPropagation();
      if (openPopup === "apple") return closeAll();
      closeAll(); appleMenu.classList.remove("hidden"); shield.classList.remove("hidden"); openPopup = "apple";
    });
    document.getElementById("status-control").addEventListener("click", (e) => {
      e.stopPropagation();
      if (openPopup === "cc") return closeAll();
      closeAll(); cc.classList.remove("hidden"); shield.classList.remove("hidden");
      document.getElementById("status-control").classList.add("active"); openPopup = "cc";
    });

    appleMenu.querySelectorAll(".dropdown-item").forEach((item) => {
      item.addEventListener("click", () => {
        const a = item.dataset.action;
        closeAll();
        if (a === "settings" || a === "about") { launch("settings"); if (a === "about") setTimeout(() => state.apps.settings._goAbout && state.apps.settings._goAbout(), 60); }
        else if (a === "sleep") sleepScreen();
        else if (a === "restart" || a === "shutdown") powerCycle(a);
      });
    });

    // Control center interactions
    cc.querySelectorAll("[data-toggle]").forEach((el) => {
      el.addEventListener("click", () => {
        const t = el.dataset.toggle;
        if (t === "theme") { applyTheme(state.settings.theme === "dark" ? "light" : "dark"); return; }
        state.settings[t] = !state.settings[t];
        el.classList.toggle("off", !state.settings[t]);
      });
    });
    cc.querySelectorAll(".cc-theme-switch span").forEach((s) => s.addEventListener("click", (e) => { e.stopPropagation(); applyTheme(s.dataset.theme); }));

    const bright = document.getElementById("cc-brightness");
    const vol = document.getElementById("cc-volume");
    const bindSlider = (el, fn) => {
      const upd = () => { el.style.setProperty("--val", el.value + "%"); fn(+el.value); };
      el.addEventListener("input", upd); upd();
    };
    bindSlider(bright, setBrightness);
    bindSlider(vol, (v) => (state.settings.volume = v));

    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAll(); });
  }

  function sleepScreen() {
    const ov = document.getElementById("brightness-overlay");
    ov.style.transition = "opacity .6s"; ov.style.opacity = "1";
    const wake = () => { ov.style.opacity = (1 - state.settings.brightness / 100) * 0.65; document.removeEventListener("click", wake); document.removeEventListener("keydown", wake); };
    setTimeout(() => { document.addEventListener("click", wake); document.addEventListener("keydown", wake); }, 400);
  }

  function powerCycle(kind) {
    const boot = document.getElementById("boot-screen");
    boot.querySelector(".boot-title").textContent = kind === "restart" ? "正在重新启动…" : "正在关机…";
    boot.classList.remove("done");
    boot.style.transition = "opacity .5s"; boot.style.opacity = "1"; boot.style.pointerEvents = "auto";
    if (kind === "restart") setTimeout(() => location.reload(), 1800);
  }

  // -------- System stats animation --------
  function animateStats() {
    const cpu = document.getElementById("cc-cpu");
    const mem = document.getElementById("cc-mem");
    setInterval(() => {
      const base = 18 + state.windows.size * 8;
      cpu.style.width = Math.min(95, base + Math.random() * 22) + "%";
      mem.style.width = Math.min(92, 34 + state.windows.size * 9 + Math.random() * 10) + "%";
    }, 1600);
  }

  function boot() {
    buildDock();
    startClock();
    setupPopups();
    animateStats();
    applyTheme(state.settings.theme);
    setWallpaper(state.settings.wallpaper);
    launch("finder");
  }

  return { registerApp, launch, boot, focusWindow, closeWindow, applyTheme, setWallpaper, setBrightness, state };
})();
window.OS = OS;
