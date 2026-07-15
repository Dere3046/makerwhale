// ---------- Icons ----------
const ICONS = {
  finder: '<svg viewBox="0 0 48 48"><defs></defs><path fill="#fff" d="M17 15c1.6 0 3 1.8 3 4s-1.4 4-3 4-3-1.8-3-4 1.4-4 3-4zm14 0c1.6 0 3 1.8 3 4s-1.4 4-3 4-3-1.8-3-4 1.4-4 3-4z"/><circle cx="17" cy="19" r="1.4" fill="#1c1c1e"/><circle cx="31" cy="19" r="1.4" fill="#1c1c1e"/><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" d="M24 16v12c0 1.5 1.4 2.5 3 2.5M15 33c5 3.5 13 3.5 18 0"/></svg>',
  calc: '<svg viewBox="0 0 48 48"><rect x="12" y="10" width="24" height="28" rx="3" fill="none"/><rect x="15" y="13" width="18" height="6" rx="1.5" fill="#ff9f0a"/><g fill="#fff"><circle cx="17" cy="25" r="1.8"/><circle cx="24" cy="25" r="1.8"/><circle cx="31" cy="25" r="1.8"/><circle cx="17" cy="31" r="1.8"/><circle cx="24" cy="31" r="1.8"/></g><rect x="29" y="29" width="4" height="6" rx="2" fill="#ff9f0a"/></svg>',
  settings: '<svg viewBox="0 0 48 48"><path fill="#fff" d="M24 15a9 9 0 100 18 9 9 0 000-18zm0 5.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7z"/><g fill="#fff"><rect x="22.5" y="7" width="3" height="6" rx="1.5"/><rect x="22.5" y="35" width="3" height="6" rx="1.5"/><rect x="7" y="22.5" width="6" height="3" rx="1.5"/><rect x="35" y="22.5" width="6" height="3" rx="1.5"/><rect x="11" y="12" width="3" height="6" rx="1.5" transform="rotate(-45 12.5 15)"/><rect x="34" y="30" width="3" height="6" rx="1.5" transform="rotate(-45 35.5 33)"/><rect x="34" y="12" width="3" height="6" rx="1.5" transform="rotate(45 35.5 15)"/><rect x="11" y="30" width="3" height="6" rx="1.5" transform="rotate(45 12.5 33)"/></g></svg>',
  terminal: '<svg viewBox="0 0 48 48"><path fill="none" stroke="#33ff66" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M15 18l6 6-6 6M25 30h8"/></svg>',
  game: '<svg viewBox="0 0 48 48"><path fill="#fff" d="M24 10l4 9 9 3-6 5 1 10-8-5-8 5 1-10-6-5 9-3z"/></svg>',
};

// ================= FINDER =================
OS.registerApp("finder", {
  title: "访达", menuName: "访达", iconClass: "ic-finder", icon: ICONS.finder,
  width: 720, height: 460,
  mount(content) {
    const dirs = {
      "隔空投送": [{ i: "👤", n: "附近的设备" }],
      "最近使用": [{ i: "📄", n: "毕业设计.pages" }, { i: "🖼️", n: "极光.png" }, { i: "🎬", n: "旅行vlog.mp4" }, { i: "📊", n: "季度报表.numbers" }],
      "应用程序": [{ i: "🧭", n: "访达" }, { i: "🧮", n: "计算器" }, { i: "⚙️", n: "系统设置" }, { i: "💻", n: "终端" }, { i: "🚀", n: "太空射击" }, { i: "🎵", n: "音乐" }, { i: "📮", n: "邮件" }, { i: "🗓️", n: "日历" }],
      "桌面": [{ i: "📁", n: "工作" }, { i: "📁", n: "截图" }, { i: "📁", n: "素材" }, { i: "🗒️", n: "readme.txt" }],
      "文稿": [{ i: "📁", n: "项目A" }, { i: "📁", n: "合同" }, { i: "📄", n: "简历.pdf" }, { i: "📄", n: "笔记.md" }],
      "下载": [{ i: "📦", n: "AtlasOS.dmg" }, { i: "🗜️", n: "assets.zip" }, { i: "🖼️", n: "wallpaper.jpg" }],
      "图片": [{ i: "🖼️", n: "IMG_0421.HEIC" }, { i: "🖼️", n: "IMG_0422.HEIC" }, { i: "🌄", n: "日落.jpg" }, { i: "🐈", n: "猫.png" }],
    };
    const links = Object.keys(dirs);
    content.innerHTML = `
      <div class="finder">
        <div class="finder-sidebar">
          <div class="finder-sect">个人收藏</div>
          ${links.map((l, i) => `<div class="finder-link ${i === 3 ? "active" : ""}" data-dir="${l}"><span>${dirs[l][0].i}</span><span>${l}</span></div>`).join("")}
        </div>
        <div class="finder-main"><div class="finder-grid"></div></div>
      </div>`;
    const grid = content.querySelector(".finder-grid");
    const render = (dir) => {
      grid.innerHTML = dirs[dir].map((f) => `<div class="finder-file"><div class="ff-icon">${f.i}</div><div class="ff-name">${f.n}</div></div>`).join("");
      grid.querySelectorAll(".finder-file").forEach((el) => el.addEventListener("dblclick", () => {
        const n = el.querySelector(".ff-name").textContent;
        if (n === "计算器") OS.launch("calculator");
        else if (n === "系统设置") OS.launch("settings");
        else if (n === "终端") OS.launch("terminal");
        else if (n === "太空射击") OS.launch("shooter");
        else if (n === "访达") OS.launch("finder");
      }));
    };
    content.querySelectorAll(".finder-link").forEach((link) => link.addEventListener("click", () => {
      content.querySelectorAll(".finder-link").forEach((l) => l.classList.remove("active"));
      link.classList.add("active"); render(link.dataset.dir);
    }));
    render("桌面");
    return {};
  },
});

// ================= CALCULATOR =================
OS.registerApp("calculator", {
  title: "计算器", menuName: "计算器", iconClass: "ic-calc", icon: ICONS.calc,
  width: 260, height: 380, resizable: false,
  mount(content) {
    content.innerHTML = `
      <div class="calc">
        <div class="calc-display" id="calc-disp">0</div>
        <div class="calc-grid">
          <div class="calc-btn func" data-k="clear">AC</div>
          <div class="calc-btn func" data-k="neg">±</div>
          <div class="calc-btn func" data-k="pct">%</div>
          <div class="calc-btn op" data-k="/">÷</div>
          <div class="calc-btn" data-k="7">7</div><div class="calc-btn" data-k="8">8</div><div class="calc-btn" data-k="9">9</div><div class="calc-btn op" data-k="*">×</div>
          <div class="calc-btn" data-k="4">4</div><div class="calc-btn" data-k="5">5</div><div class="calc-btn" data-k="6">6</div><div class="calc-btn op" data-k="-">−</div>
          <div class="calc-btn" data-k="1">1</div><div class="calc-btn" data-k="2">2</div><div class="calc-btn" data-k="3">3</div><div class="calc-btn op" data-k="+">+</div>
          <div class="calc-btn zero" data-k="0">0</div><div class="calc-btn" data-k=".">.</div><div class="calc-btn op" data-k="=">=</div>
        </div>
      </div>`;
    const disp = content.querySelector("#calc-disp");
    let cur = "0", prev = null, op = null, fresh = true;
    const fmt = (n) => { let s = (+n).toPrecision(12).replace(/\.?0+$/, ""); if (s.length > 9 && s.includes(".")) s = (+n).toFixed(Math.max(0, 8 - String(Math.trunc(+n)).length)); return String(+s); };
    const show = () => (disp.textContent = cur.length > 9 ? (+cur).toExponential(4) : cur);
    const compute = (a, b, o) => ({ "+": a + b, "-": a - b, "*": a * b, "/": b === 0 ? NaN : a / b }[o]);
    const clearOps = () => content.querySelectorAll(".calc-btn.op").forEach((b) => b.classList.remove("active"));
    const press = (k) => {
      if (/[0-9]/.test(k)) { cur = fresh ? k : (cur === "0" ? k : cur + k); fresh = false; clearOps(); }
      else if (k === ".") { if (fresh) { cur = "0."; fresh = false; } else if (!cur.includes(".")) cur += "."; clearOps(); }
      else if (k === "clear") { cur = "0"; prev = null; op = null; fresh = true; clearOps(); }
      else if (k === "neg") cur = fmt(-parseFloat(cur));
      else if (k === "pct") cur = fmt(parseFloat(cur) / 100);
      else if (["+", "-", "*", "/"].includes(k)) {
        if (op && !fresh) { const r = compute(parseFloat(prev), parseFloat(cur), op); cur = fmt(r); prev = cur; }
        else prev = cur;
        op = k; fresh = true; clearOps();
        content.querySelector(`.calc-btn[data-k="${k}"]`).classList.add("active");
      }
      else if (k === "=") { if (op) { const r = compute(parseFloat(prev), parseFloat(cur), op); cur = isNaN(r) ? "错误" : fmt(r); op = null; prev = null; fresh = true; } clearOps(); }
      show();
    };
    content.querySelectorAll(".calc-btn").forEach((b) => b.addEventListener("click", () => press(b.dataset.k)));
    const onKey = (e) => {
      const map = { Enter: "=", "=": "=", Backspace: "clear", Escape: "clear", x: "*" };
      let k = map[e.key] || e.key;
      if (/^[0-9.+\-*/]$/.test(k) || ["=", "clear"].includes(k)) { press(k); e.preventDefault(); }
    };
    document.addEventListener("keydown", onKey);
    show();
    return { onClose() { document.removeEventListener("keydown", onKey); } };
  },
});

// ================= TERMINAL =================
OS.registerApp("terminal", {
  title: "终端", menuName: "终端", iconClass: "ic-terminal", icon: ICONS.terminal,
  width: 620, height: 400,
  mount(content) {
    content.innerHTML = `<div class="terminal" id="term"></div>`;
    const term = content.querySelector("#term");
    const host = "atlas";
    let cwd = "~";
    const fs = { "~": ["Desktop", "Documents", "Downloads", "Pictures", "readme.txt"], "~/Desktop": ["工作", "readme.txt"], "~/Documents": ["简历.pdf", "笔记.md"] };
    const write = (html, cls = "") => { const l = document.createElement("div"); l.className = "term-line " + cls; l.innerHTML = html; term.appendChild(l); term.scrollTop = term.scrollHeight; };
    const esc = (s) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");

    const commands = {
      help: () => write(`可用命令: <span class="term-accent">help clear ls cd pwd echo date whoami neofetch open theme wallpaper cowsay calc</span>`),
      clear: () => (term.innerHTML = ""),
      pwd: () => write(cwd.replace("~", "/Users/atlas")),
      whoami: () => write(host),
      date: () => write(new Date().toString()),
      echo: (a) => write(esc(a.join(" "))),
      ls: () => write((fs[cwd] || []).map((f) => (f.includes(".") ? f : `<span class="term-prompt-path">${f}</span>`)).join("   ")),
      cd: (a) => {
        const t = a[0];
        if (!t || t === "~") cwd = "~";
        else if (t === "..") cwd = cwd === "~" ? "~" : "~";
        else { const cand = cwd === "~" ? "~/" + t : cwd + "/" + t; if (fs[cand] || (fs[cwd] || []).includes(t)) cwd = fs[cand] ? cand : cwd; else return write(`cd: 无此目录: ${esc(t)}`, "term-err"); }
      },
      open: (a) => {
        const map = { finder: "finder", 访达: "finder", calc: "calculator", calculator: "calculator", 计算器: "calculator", settings: "settings", 设置: "settings", game: "shooter", 游戏: "shooter", shooter: "shooter" };
        const app = map[(a[0] || "").toLowerCase()];
        if (app) { OS.launch(app); write(`正在打开 ${a[0]}…`, "term-accent"); } else write(`open: 未找到应用 ${esc(a[0] || "")}`, "term-err");
      },
      theme: (a) => { if (["light", "dark"].includes(a[0])) { OS.applyTheme(a[0]); write(`外观已切换为 ${a[0]}`); } else write("用法: theme light|dark", "term-err"); },
      wallpaper: (a) => { const w = ["aurora", "sunset", "ocean", "graphite", "bloom"]; if (w.includes(a[0])) { OS.setWallpaper(a[0]); write(`壁纸已切换为 ${a[0]}`); } else write("可选: " + w.join(" "), "term-err"); },
      calc: (a) => { try { const r = Function(`"use strict";return (${a.join(" ").replace(/[^-()\d/*+.\s]/g, "")})`)(); write("= " + r, "term-accent"); } catch { write("表达式错误", "term-err"); } },
      cowsay: (a) => { const t = a.join(" ") || "Hello AtlasOS"; write(esc(` ${"_".repeat(t.length + 2)}\n< ${t} >\n ${"-".repeat(t.length + 2)}\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||`)); },
      neofetch: () => write(`<span class="term-prompt-user">atlas</span>@<span class="term-prompt-path">AtlasOS</span>
<span class="term-accent">--------------------</span>
<span class="term-accent">OS</span>: AtlasOS 1.0 "Nebula"
<span class="term-accent">Kernel</span>: web-6.6.0
<span class="term-accent">Shell</span>: atlas-sh 1.0
<span class="term-accent">DE</span>: Aqua Glass
<span class="term-accent">Terminal</span>: AtlasTerm
<span class="term-accent">CPU</span>: Atlas M-Web (8) @ 3.2GHz
<span class="term-accent">Memory</span>: 5120MiB / 16384MiB`),
    };

    const runLine = (raw) => {
      const cmd = raw.trim();
      const promptHTML = `<span class="term-prompt-user">${host}</span>:<span class="term-prompt-path">${cwd}</span>$ ${esc(cmd)}`;
      write(promptHTML);
      if (!cmd) return newPrompt();
      const [name, ...args] = cmd.split(/\s+/);
      if (commands[name]) commands[name](args);
      else write(`atlas-sh: 未找到命令: ${esc(name)}  (输入 help 查看)`, "term-err");
      newPrompt();
    };

    const newPrompt = () => {
      const line = document.createElement("div");
      line.className = "term-input-line";
      line.innerHTML = `<span><span class="term-prompt-user">${host}</span>:<span class="term-prompt-path">${cwd}</span>$&nbsp;</span><input class="term-input" spellcheck="false" autocomplete="off" />`;
      term.appendChild(line);
      const input = line.querySelector(".term-input");
      const hist = commands._hist || (commands._hist = []);
      let hi = hist.length;
      input.focus();
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { const v = input.value; input.disabled = true; line.querySelector("input").outerHTML = `<span>${esc(v)}</span>`; if (v.trim()) hist.push(v); runLine(v); }
        else if (e.key === "ArrowUp") { if (hi > 0) input.value = hist[--hi] || ""; e.preventDefault(); }
        else if (e.key === "ArrowDown") { if (hi < hist.length) input.value = hist[++hi] || ""; e.preventDefault(); }
        else if (e.key === "l" && e.ctrlKey) { term.innerHTML = ""; newPrompt(); e.preventDefault(); }
      });
      term.scrollTop = term.scrollHeight;
    };

    write(`<span class="term-accent">AtlasOS 终端</span> — 输入 <span class="term-prompt-path">help</span> 查看可用命令。`);
    commands.neofetch();
    write("");
    newPrompt();
    term.addEventListener("click", () => { const inp = term.querySelector(".term-input:not([disabled])"); if (inp) inp.focus(); });
    return { onFocus() { const inp = term.querySelector(".term-input:not([disabled])"); if (inp) inp.focus(); } };
  },
});

// ================= SETTINGS =================
OS.registerApp("settings", {
  title: "系统设置", menuName: "系统设置", iconClass: "ic-settings", icon: ICONS.settings,
  width: 720, height: 480,
  mount(content) {
    const navs = [
      { id: "appearance", i: "🎨", n: "外观" },
      { id: "wallpaper", i: "🖼️", n: "墙纸" },
      { id: "sound", i: "🔊", n: "声音" },
      { id: "network", i: "📶", n: "网络" },
      { id: "battery", i: "🔋", n: "电池" },
      { id: "about", i: "ℹ️", n: "关于本机" },
    ];
    content.innerHTML = `
      <div class="settings">
        <div class="settings-side">
          <div class="settings-profile"><div class="settings-avatar">A</div><div><div style="font-weight:600;font-size:13px">Atlas 用户</div><div style="font-size:11px;color:var(--sub-text)">Apple 账户</div></div></div>
          ${navs.map((v, i) => `<div class="settings-nav ${i === 0 ? "active" : ""}" data-nav="${v.id}"><div class="sn-icon" style="background:linear-gradient(160deg,var(--accent),var(--accent-2))">${v.i}</div>${v.n}</div>`).join("")}
        </div>
        <div class="settings-main" id="settings-main"></div>
      </div>`;
    const main = content.querySelector("#settings-main");
    const s = OS.state.settings;

    const pages = {
      appearance: () => `
        <div class="settings-h">外观</div>
        <div class="settings-card">
          <div class="settings-item"><span>外观模式</span><div class="seg" id="seg-theme"><span data-theme="light" class="${s.theme === "light" ? "active" : ""}">浅色</span><span data-theme="dark" class="${s.theme === "dark" ? "active" : ""}">深色</span></div></div>
          <div class="settings-item"><span>强调色</span><div style="display:flex;gap:8px" id="accent-row">
            ${["#0a84ff", "#5e5ce6", "#ff375f", "#30d158", "#ff9f0a", "#bf5af2"].map((c) => `<div class="accent-dot" data-c="${c}" style="width:22px;height:22px;border-radius:50%;background:${c};cursor:pointer;border:2px solid ${c === "var(--accent)" ? "#fff" : "transparent"}"></div>`).join("")}
          </div></div>
          <div class="settings-item"><span>透明效果</span><div class="switch on" id="sw-trans"></div></div>
        </div>`,
      wallpaper: () => `
        <div class="settings-h">墙纸</div>
        <div class="settings-card" style="padding:16px">
          <div class="wallpaper-grid">
            ${["aurora", "sunset", "ocean", "graphite", "bloom"].map((w) => `<div><div class="wp-thumb wp-${w} ${s.wallpaper === w ? "active" : ""}" data-wp="${w}"></div><div style="font-size:11px;text-align:center;margin-top:5px;color:var(--sub-text)">${{ aurora: "极光", sunset: "日落", ocean: "海洋", graphite: "石墨", bloom: "绽放" }[w]}</div></div>`).join("")}
          </div>
        </div>`,
      sound: () => `
        <div class="settings-h">声音</div>
        <div class="settings-card">
          <div class="settings-item"><span>输出音量</span><input type="range" min="0" max="100" value="${s.volume}" style="width:200px" id="set-vol"></div>
          <div class="settings-item"><span>提示音</span><div class="seg"><span class="active">玻璃</span><span>水滴</span><span>英雄</span></div></div>
          <div class="settings-item"><span>静音</span><div class="switch" id="sw-mute"></div></div>
        </div>`,
      network: () => `
        <div class="settings-h">网络</div>
        <div class="settings-card">
          <div class="settings-item"><span>Wi‑Fi</span><div class="switch ${s.wifi ? "on" : ""}" data-sw="wifi"></div></div>
          <div class="settings-item"><span>已连接</span><span style="color:var(--sub-text)">AtlasNet · 已连接</span></div>
          <div class="settings-item"><span>IP 地址</span><span style="color:var(--sub-text)">192.168.1.42</span></div>
          <div class="settings-item"><span>蓝牙</span><div class="switch ${s.bluetooth ? "on" : ""}" data-sw="bluetooth"></div></div>
        </div>`,
      battery: () => `
        <div class="settings-h">电池</div>
        <div class="settings-card">
          <div class="settings-item"><span>电池电量</span><span style="color:#30d158;font-weight:600">86%</span></div>
          <div class="settings-item"><span>剩余时间</span><span style="color:var(--sub-text)">6 小时 12 分钟</span></div>
          <div class="settings-item"><span>低电量模式</span><div class="switch" id="sw-lp"></div></div>
          <div class="settings-item"><span>电源适配器</span><span style="color:var(--sub-text)">未连接</span></div>
        </div>`,
      about: () => `
        <div class="settings-about">
          <div class="about-logo">🖥️</div>
          <div style="font-size:22px;font-weight:700">AtlasOS</div>
          <div style="color:var(--sub-text);margin:4px 0 20px">版本 1.0 “Nebula”</div>
          <div class="settings-card" style="text-align:left;max-width:360px;margin:0 auto">
            <div class="settings-item"><span>芯片</span><span style="color:var(--sub-text)">Atlas M-Web</span></div>
            <div class="settings-item"><span>内存</span><span style="color:var(--sub-text)">16 GB</span></div>
            <div class="settings-item"><span>启动磁盘</span><span style="color:var(--sub-text)">Macintosh HD</span></div>
            <div class="settings-item"><span>序列号</span><span style="color:var(--sub-text)">ATLS-2026-NBLA</span></div>
          </div>
        </div>`,
    };

    const bindPage = (id) => {
      if (id === "appearance") {
        main.querySelectorAll("#seg-theme span").forEach((el) => el.addEventListener("click", () => { OS.applyTheme(el.dataset.theme); render("appearance"); }));
        main.querySelector("#sw-trans").addEventListener("click", (e) => e.currentTarget.classList.toggle("on"));
        main.querySelectorAll(".accent-dot").forEach((d) => d.addEventListener("click", () => {
          document.documentElement.style.setProperty("--accent", d.dataset.c);
          main.querySelectorAll(".accent-dot").forEach((x) => (x.style.border = "2px solid transparent"));
          d.style.border = "2px solid #fff";
        }));
      } else if (id === "wallpaper") {
        main.querySelectorAll(".wp-thumb").forEach((el) => el.addEventListener("click", () => { OS.setWallpaper(el.dataset.wp); main.querySelectorAll(".wp-thumb").forEach((x) => x.classList.remove("active")); el.classList.add("active"); }));
      } else if (id === "sound") {
        const v = main.querySelector("#set-vol"); v.addEventListener("input", () => { s.volume = +v.value; const cc = document.getElementById("cc-volume"); if (cc) { cc.value = v.value; cc.style.setProperty("--val", v.value + "%"); } });
        main.querySelectorAll(".seg span").forEach((sp) => sp.addEventListener("click", () => { main.querySelectorAll(".seg span").forEach((x) => x.classList.remove("active")); sp.classList.add("active"); }));
        main.querySelector("#sw-mute").addEventListener("click", (e) => e.currentTarget.classList.toggle("on"));
      } else if (id === "network") {
        main.querySelectorAll("[data-sw]").forEach((el) => el.addEventListener("click", () => { el.classList.toggle("on"); s[el.dataset.sw] = el.classList.contains("on"); const cc = document.querySelector(`.cc-toggle[data-toggle="${el.dataset.sw}"]`); if (cc) cc.classList.toggle("off", !s[el.dataset.sw]); }));
      } else if (id === "battery") {
        main.querySelector("#sw-lp").addEventListener("click", (e) => e.currentTarget.classList.toggle("on"));
      }
    };

    const render = (id) => {
      main.innerHTML = pages[id]();
      content.querySelectorAll(".settings-nav").forEach((n) => n.classList.toggle("active", n.dataset.nav === id));
      bindPage(id);
    };
    content.querySelectorAll(".settings-nav").forEach((n) => n.addEventListener("click", () => render(n.dataset.nav)));
    render("appearance");
    OS.state.apps.settings._goAbout = () => render("about");
    return {};
  },
});
