// ============================================================
// textures.js — 程序化生成全部像素贴图（方块风格，原创绘制）
// ============================================================
'use strict';

const Tex = (() => {
  // 带种子的伪随机，保证贴图噪点稳定
  let _seed = 12345;
  function srand(s) { _seed = s; }
  function rnd() {
    _seed = (_seed * 16807) % 2147483647;
    return (_seed - 1) / 2147483646;
  }

  function mk(w, h, fn, seed) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    srand(seed || 7);
    fn(g, w, h);
    return c;
  }
  const tile16 = (fn, seed) => mk(16, 16, fn, seed);

  function px(g, x, y, c, w = 1, h = 1) { g.fillStyle = c; g.fillRect(x, y, w, h); }

  // 底色 + 噪点（方块像素质感核心）
  function noiseFill(g, base, specks, density = 0.45, w = 16, h = 16) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (rnd() < density) px(g, x, y, specks[Math.floor(rnd() * specks.length)]);
    }
  }

  // ---------------- 地块贴图 ----------------
  const tiles = {};

  tiles.grass = tile16(g => noiseFill(g, '#69a83e', ['#5d9c36', '#74b447', '#619f39', '#7fbb52', '#578f33']), 11);
  tiles.grass2 = tile16(g => {
    noiseFill(g, '#69a83e', ['#5d9c36', '#74b447', '#619f39', '#7fbb52']);
    px(g, 4, 9, '#8ccf5e'); px(g, 4, 8, '#8ccf5e'); px(g, 3, 10, '#8ccf5e');
    px(g, 11, 5, '#8ccf5e'); px(g, 12, 4, '#8ccf5e'); px(g, 11, 3, '#8ccf5e');
  }, 22);
  tiles.flower = tile16(g => {
    noiseFill(g, '#69a83e', ['#5d9c36', '#74b447', '#619f39']);
    px(g, 7, 8, '#3d7020', 1, 4); px(g, 6, 5, '#f3d94e', 3, 3); px(g, 7, 6, '#c9781e');
  }, 33);
  tiles.dirt = tile16(g => noiseFill(g, '#8a6440', ['#7b5837', '#96704a', '#815e3c', '#a07a52']), 44);
  tiles.gravel = tile16(g => noiseFill(g, '#8f8b88', ['#7d7a77', '#a3a09b', '#6f6c6a', '#b5b1ac'], 0.6), 55);
  tiles.stone = tile16(g => noiseFill(g, '#7f7f7f', ['#747474', '#8a8a8a', '#6f6f6f', '#909090']), 66);

  // 石质地板（走廊）
  tiles.floor = tile16(g => {
    noiseFill(g, '#9a9a9a', ['#929292', '#a2a2a2', '#8e8e8e'], 0.35);
    g.strokeStyle = '#7c7c7c'; g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, 15, 15);
    px(g, 1, 1, '#a8a8a8', 14, 1); px(g, 1, 1, '#a8a8a8', 1, 14);
  }, 77);
  // 牢房地板
  tiles.floorCell = tile16(g => {
    noiseFill(g, '#8b8f93', ['#83878b', '#93979b', '#7f8387'], 0.35);
    g.strokeStyle = '#6f7377'; g.strokeRect(0.5, 0.5, 15, 15);
  }, 88);
  // 木地板（食堂/图书馆）
  tiles.floorWood = tile16(g => {
    noiseFill(g, '#a8814f', ['#9c7647', '#b28a56', '#a37c4b'], 0.35);
    px(g, 0, 3, '#7d5c35', 16, 1); px(g, 0, 7, '#7d5c35', 16, 1);
    px(g, 0, 11, '#7d5c35', 16, 1); px(g, 0, 15, '#7d5c35', 16, 1);
    px(g, 5, 0, '#7d5c35', 1, 4); px(g, 12, 4, '#7d5c35', 1, 4);
    px(g, 3, 8, '#7d5c35', 1, 4); px(g, 10, 12, '#7d5c35', 1, 4);
  }, 99);
  // 浴室瓷砖
  tiles.floorTile = tile16(g => {
    noiseFill(g, '#b8ccd4', ['#aec3cc', '#c2d5dc', '#a8bec8'], 0.3);
    g.strokeStyle = '#8fa8b2';
    g.strokeRect(0.5, 0.5, 7.5, 7.5); g.strokeRect(8.5, 0.5, 7, 7.5);
    g.strokeRect(0.5, 8.5, 7.5, 7); g.strokeRect(8.5, 8.5, 7, 7);
  }, 111);
  // 禁闭室地板
  tiles.floorDark = tile16(g => noiseFill(g, '#4c4f55', ['#44474d', '#54575d', '#3f4248'], 0.4), 122);
  // 警戒区地板（黄色斜纹）
  tiles.floorStaff = tile16(g => {
    noiseFill(g, '#9a9a9a', ['#929292', '#a2a2a2'], 0.3);
    g.strokeStyle = '#7c7c7c'; g.strokeRect(0.5, 0.5, 15, 15);
    for (let i = -16; i < 16; i += 8) {
      g.strokeStyle = 'rgba(220,180,40,.5)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(i, 16); g.lineTo(i + 16, 0); g.stroke();
    }
  }, 133);

  // 石砖墙
  tiles.wall = tile16(g => {
    noiseFill(g, '#6e6e70', ['#666668', '#77777a', '#606062'], 0.4);
    g.fillStyle = '#4c4c4e';
    g.fillRect(0, 0, 16, 1); g.fillRect(0, 8, 16, 1);
    g.fillRect(8, 1, 1, 7); g.fillRect(0, 9, 1, 7); g.fillRect(15, 9, 1, 7);
    g.fillRect(4, 9, 1, 7); g.fillRect(12, 9, 1, 7);
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.fillRect(0, 1, 16, 1); g.fillRect(0, 9, 16, 1);
  }, 144);
  // 混凝土外墙（可凿）
  tiles.wallOuter = tile16(g => {
    noiseFill(g, '#84807a', ['#7b7772', '#8d8983', '#767370'], 0.45);
    g.fillStyle = '#5d5a56';
    g.fillRect(0, 0, 16, 1); g.fillRect(0, 8, 16, 1);
    g.fillRect(8, 1, 1, 7); g.fillRect(3, 9, 1, 7); g.fillRect(11, 9, 1, 7);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, 1, 16, 1);
  }, 155);
  // 铁丝网围栏（画在草地上）
  tiles.fence = tile16(g => {
    g.drawImage(tiles.grass, 0, 0);
    g.strokeStyle = '#b0b4b8'; g.lineWidth = 1;
    for (let i = -16; i <= 16; i += 4) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 16); g.stroke();
      g.beginPath(); g.moveTo(i + 16, 0); g.lineTo(i, 16); g.stroke();
    }
    px(g, 0, 0, '#6a6e72', 2, 16); px(g, 14, 0, '#6a6e72', 2, 16);
    px(g, 0, 0, '#8a8e92', 1, 16); px(g, 14, 0, '#8a8e92', 1, 16);
    px(g, 0, 1, '#54585c', 16, 2);
    px(g, 0, 13, '#54585c', 16, 2);
  }, 166);
  tiles.fenceCut = tile16(g => {
    g.drawImage(tiles.grass, 0, 0);
    px(g, 0, 0, '#6a6e72', 2, 16); px(g, 14, 0, '#6a6e72', 2, 16);
    g.strokeStyle = '#9a9ea2';
    g.beginPath(); g.moveTo(2, 1); g.lineTo(5, 4); g.stroke();
    g.beginPath(); g.moveTo(14, 13); g.lineTo(11, 10); g.stroke();
    px(g, 3, 12, '#7d7a77'); px(g, 9, 3, '#7d7a77'); px(g, 6, 8, '#7d7a77');
  }, 177);
  // 牢房铁栏杆
  tiles.barsClosed = tile16(g => {
    noiseFill(g, '#57595c', ['#505255', '#5e6063'], 0.3);
    px(g, 0, 0, '#3a3c3e', 16, 2); px(g, 0, 14, '#3a3c3e', 16, 2);
    for (let x = 2; x < 16; x += 4) {
      px(g, x, 2, '#83878b', 1, 12); px(g, x + 1, 2, '#4a4c4e', 1, 12);
    }
  }, 188);
  tiles.barsOpen = tile16(g => {
    g.drawImage(tiles.floorCell, 0, 0);
    px(g, 0, 0, '#3a3c3e', 3, 16); px(g, 13, 0, '#3a3c3e', 3, 16);
    px(g, 1, 0, '#83878b', 1, 16); px(g, 14, 0, '#83878b', 1, 16);
  }, 199);
  // 金属门
  function doorTex(trim) {
    return tile16(g => {
      noiseFill(g, '#8d9094', ['#85888c', '#95989c'], 0.3);
      g.strokeStyle = '#5a5d61'; g.strokeRect(1.5, 0.5, 13, 15);
      px(g, 3, 2, '#7a7d81', 10, 5);
      px(g, 11, 8, '#3c3e40', 2, 2);
      px(g, 2, 0, trim, 12, 1); px(g, 2, 15, trim, 12, 1);
      px(g, 1, 0, trim, 1, 16); px(g, 14, 0, trim, 1, 16);
    }, 210);
  }
  tiles.door = doorTex('#6a6d71');
  tiles.doorRed = doorTex('#a33c3c');
  tiles.doorYellow = doorTex('#c2a03a');
  tiles.doorGreen = doorTex('#3f9e4d');
  tiles.doorOpen = tile16(g => {
    g.drawImage(tiles.floor, 0, 0);
    px(g, 0, 0, '#5a5d61', 2, 16); px(g, 14, 0, '#5a5d61', 2, 16);
  }, 221);

  // 床（顶视）
  tiles.bed = tile16(g => {
    g.drawImage(tiles.floorCell, 0, 0);
    px(g, 1, 0, '#6b4a2a', 14, 16);
    px(g, 2, 1, '#e8e4dc', 12, 5);
    px(g, 3, 2, '#f5f2ea', 10, 3);
    px(g, 2, 6, '#b03434', 12, 9);
    px(g, 2, 6, '#c74444', 12, 2);
    px(g, 2, 13, '#8e2828', 12, 2);
  }, 232);
  tiles.bedDummy = tile16(g => {
    g.drawImage(tiles.bed, 0, 0);
    px(g, 5, 2, '#d9a066', 6, 3);
    px(g, 5, 2, '#4a3120', 6, 1);
    px(g, 4, 7, '#c0c0c0', 8, 6);
  }, 243);
  // 书桌
  tiles.desk = tile16(g => {
    g.drawImage(tiles.floorCell, 0, 0);
    px(g, 1, 2, '#9c7647', 14, 12);
    px(g, 1, 2, '#b28a56', 14, 2);
    px(g, 2, 6, '#7d5c35', 5, 6);
    px(g, 4, 8, '#d4b054', 1, 2);
    px(g, 9, 6, '#e8e4dc', 5, 4);
    px(g, 10, 7, '#9aa4ae', 3, 1); px(g, 10, 9, '#9aa4ae', 3, 1);
  }, 254);
  // 马桶
  tiles.toilet = tile16(g => {
    g.drawImage(tiles.floorCell, 0, 0);
    px(g, 4, 2, '#d8d8d4', 8, 4);
    px(g, 3, 6, '#e8e8e4', 10, 8);
    px(g, 5, 8, '#7ab0d4', 6, 4);
  }, 265);
  // 餐桌
  tiles.table = tile16(g => {
    g.drawImage(tiles.floorWood, 0, 0);
    px(g, 1, 1, '#c49a62', 14, 14);
    px(g, 1, 1, '#d4aa72', 14, 2); px(g, 1, 1, '#d4aa72', 2, 14);
    px(g, 13, 1, '#a3814e', 2, 14); px(g, 1, 13, '#a3814e', 14, 2);
  }, 276);
  tiles.tableTray = tile16(g => {
    g.drawImage(tiles.table, 0, 0);
    px(g, 4, 5, '#8a8e92', 8, 6);
    px(g, 5, 6, '#d4a017', 3, 2); px(g, 9, 6, '#7ab04a', 2, 2); px(g, 5, 9, '#c0603a', 5, 1);
  }, 287);
  // 长椅
  tiles.bench = tile16(g => {
    g.drawImage(tiles.floorWood, 0, 0);
    px(g, 1, 5, '#9c7647', 14, 6);
    px(g, 1, 5, '#b28a56', 14, 2);
    px(g, 2, 11, '#6b4a2a', 2, 3); px(g, 12, 11, '#6b4a2a', 2, 3);
  }, 298);
  // 配餐台
  tiles.counter = tile16(g => {
    g.drawImage(tiles.floorWood, 0, 0);
    px(g, 0, 2, '#7f8387', 16, 12);
    px(g, 0, 2, '#93979b', 16, 3);
    px(g, 2, 7, '#c2b28a', 4, 4); px(g, 3, 8, '#d4a017', 2, 2);
    px(g, 7, 7, '#c2b28a', 4, 4); px(g, 8, 8, '#c0603a', 2, 2);
    px(g, 12, 7, '#c2b28a', 3, 4); px(g, 12, 8, '#7ab04a', 2, 2);
  }, 309);
  // 淋浴
  tiles.shower = tile16(g => {
    g.drawImage(tiles.floorTile, 0, 0);
    px(g, 6, 0, '#8a8e92', 4, 3);
    px(g, 5, 3, '#a8acb0', 6, 2);
    px(g, 5, 6, 'rgba(140,190,230,.75)', 1, 8); px(g, 8, 6, 'rgba(140,190,230,.75)', 1, 9);
    px(g, 10, 6, 'rgba(140,190,230,.75)', 1, 7); px(g, 7, 8, 'rgba(140,190,230,.6)', 1, 6);
    px(g, 4, 13, 'rgba(160,205,240,.5)', 9, 2);
  }, 320);
  // 举重凳
  tiles.weights = tile16(g => {
    g.drawImage(tiles.floor, 0, 0);
    px(g, 6, 3, '#4a3120', 4, 11);
    px(g, 2, 4, '#3a3c3e', 12, 2);
    px(g, 1, 2, '#2a2c2e', 3, 6); px(g, 12, 2, '#2a2c2e', 3, 6);
  }, 331);
  // 跑步机
  tiles.treadmill = tile16(g => {
    g.drawImage(tiles.floor, 0, 0);
    px(g, 3, 1, '#5a5d61', 10, 14);
    px(g, 4, 4, '#2e3032', 8, 10);
    px(g, 4, 6, '#46484a', 8, 1); px(g, 4, 9, '#46484a', 8, 1); px(g, 4, 12, '#46484a', 8, 1);
    px(g, 4, 1, '#8a8e92', 8, 2);
    px(g, 6, 1, '#5df05d', 2, 1);
  }, 342);
  // 书架
  tiles.bookshelf = tile16(g => {
    g.drawImage(tiles.floorWood, 0, 0);
    px(g, 0, 0, '#9c7647', 16, 16);
    px(g, 0, 0, '#7d5c35', 16, 1); px(g, 0, 15, '#7d5c35', 16, 1);
    const cols = ['#b03434', '#3a6db0', '#3f9e4d', '#c2a03a', '#7a3ab0', '#c0603a'];
    for (const yy of [2, 9]) {
      let x = 1;
      while (x < 15) {
        const w = 1 + Math.floor(rnd() * 2);
        px(g, x, yy + (rnd() < .3 ? 1 : 0), cols[Math.floor(rnd() * cols.length)], w, 5);
        x += w;
      }
      px(g, 0, yy + 6, '#7d5c35', 16, 1);
    }
  }, 353);
  // 洗衣机
  tiles.washer = tile16(g => {
    g.drawImage(tiles.floorTile, 0, 0);
    px(g, 1, 1, '#dcdcd8', 14, 14);
    px(g, 1, 1, '#c4c4c0', 14, 3);
    px(g, 3, 2, '#5df05d', 2, 1); px(g, 11, 2, '#3a3c3e', 3, 1);
    px(g, 4, 6, '#3a3c3e', 8, 8);
    px(g, 5, 7, '#6a9ec4', 6, 6);
    px(g, 6, 8, '#8ec0e0', 2, 2);
  }, 364);
  // 洗衣篮
  tiles.basket = tile16(g => {
    g.drawImage(tiles.floorTile, 0, 0);
    px(g, 2, 3, '#a3814e', 12, 11);
    px(g, 3, 4, '#8a6c40', 10, 9);
    px(g, 4, 4, '#e8e4dc', 8, 3);
    px(g, 5, 6, '#e07020', 6, 3);
    px(g, 2, 3, '#c49a62', 12, 1);
  }, 375);
  // 箱子
  tiles.chest = tile16(g => {
    g.drawImage(tiles.floor, 0, 0);
    px(g, 1, 1, '#9c6b30', 14, 14);
    px(g, 1, 1, '#b0803c', 14, 5);
    px(g, 1, 6, '#5a3a18', 14, 1);
    px(g, 7, 5, '#8a8e92', 2, 4);
    px(g, 1, 1, '#5a3a18', 1, 14); px(g, 14, 1, '#5a3a18', 1, 14);
  }, 386);
  // 违禁品探测器
  tiles.detector = tile16(g => {
    g.drawImage(tiles.floor, 0, 0);
    px(g, 0, 0, '#3a5d8a', 3, 16); px(g, 13, 0, '#3a5d8a', 3, 16);
    px(g, 0, 0, '#5a7daa', 1, 16); px(g, 13, 0, '#5a7daa', 1, 16);
    px(g, 1, 2, '#ff5555', 1, 1); px(g, 14, 2, '#ff5555', 1, 1);
    px(g, 3, 0, '#3a5d8a', 10, 2);
  }, 397);
  // 探照灯柱
  tiles.lamp = tile16(g => {
    g.drawImage(tiles.grass, 0, 0);
    px(g, 7, 2, '#4a4c4e', 2, 12);
    px(g, 5, 0, '#3a3c3e', 6, 4);
    px(g, 6, 1, '#ffe27a', 4, 2);
  }, 408);
  // 地上的洞
  tiles.hole = tile16(g => {
    g.drawImage(tiles.floorCell, 0, 0);
    g.fillStyle = '#1a140e';
    g.beginPath(); g.ellipse(8, 8, 6.5, 5.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2e2418';
    g.beginPath(); g.ellipse(8, 7, 5, 4, 0, 0, Math.PI * 2); g.fill();
    px(g, 2, 3, '#6b5030', 2, 1); px(g, 12, 12, '#6b5030', 2, 1);
  }, 419);
  // 墙洞
  tiles.wallHole = tile16(g => {
    g.drawImage(tiles.wallOuter, 0, 0);
    g.fillStyle = '#141210';
    g.beginPath(); g.ellipse(8, 8, 6.8, 6.8, 0, 0, Math.PI * 2); g.fill();
    px(g, 1, 13, '#5d5a56', 3, 2); px(g, 12, 2, '#5d5a56', 2, 2);
  }, 430);
  // 海报（贴在墙上）
  tiles.poster = tile16(g => {
    g.drawImage(tiles.wallOuter, 0, 0);
    px(g, 2, 1, '#e8e0cc', 12, 14);
    px(g, 3, 2, '#c4a24a', 10, 6);
    px(g, 3, 6, '#5a8ac4', 10, 4);
    px(g, 5, 3, '#e8d24a', 3, 3);
    px(g, 3, 11, '#8a4a4a', 10, 3);
    px(g, 2, 1, '#b8a888', 12, 1);
  }, 441);
  // 电话
  tiles.phone = tile16(g => {
    g.drawImage(tiles.floor, 0, 0);
    px(g, 4, 1, '#2e5da0', 8, 12);
    px(g, 5, 2, '#0e1e40', 6, 4);
    px(g, 6, 8, '#c0c4c8', 4, 4);
  }, 452);
  // 医疗床
  tiles.medbed = tile16(g => {
    g.drawImage(tiles.floorTile, 0, 0);
    px(g, 1, 0, '#a8acb0', 14, 16);
    px(g, 2, 1, '#f0f0ec', 12, 14);
    px(g, 3, 2, '#e0e0dc', 10, 4);
    px(g, 6, 8, '#d04040', 4, 1); px(g, 7, 7, '#d04040', 2, 3);
  }, 463);
  // 岗哨塔底
  tiles.tower = tile16(g => {
    g.drawImage(tiles.grass, 0, 0);
    px(g, 2, 2, '#6b4a2a', 12, 12);
    px(g, 3, 3, '#8a6238', 10, 10);
    px(g, 2, 2, '#4a3120', 12, 2);
  }, 474);

  // 破坏裂纹遮罩（3 阶段）
  const cracks = [0, 1, 2].map(stage => tile16(g => {
    g.strokeStyle = 'rgba(20,16,12,.85)'; g.lineWidth = 1;
    const n = 3 + stage * 3;
    for (let i = 0; i < n; i++) {
      let x = 2 + rnd() * 12, y = 2 + rnd() * 12;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += (rnd() - .5) * 8; y += (rnd() - .5) * 8;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, 500 + stage * 17));

  // ---------------- 物品图标 (16x16) ----------------
  const icons = {};
  function icon(id, fn, seed) { icons[id] = mk(16, 16, fn, seed || 9); }

  icon('stick', g => {
    px(g, 10, 2, '#8a6238', 2, 2); px(g, 8, 4, '#8a6238', 2, 2); px(g, 6, 6, '#8a6238', 2, 2);
    px(g, 4, 8, '#8a6238', 2, 2); px(g, 2, 10, '#8a6238', 2, 2);
    px(g, 11, 2, '#a87c48', 1, 1); px(g, 9, 4, '#a87c48', 1, 1); px(g, 7, 6, '#a87c48', 1, 1);
  });
  icon('plank', g => {
    px(g, 2, 4, '#b28a56', 12, 8);
    px(g, 2, 4, '#c49a62', 12, 2);
    px(g, 2, 7, '#8a6238', 12, 1); px(g, 2, 10, '#8a6238', 12, 1);
    px(g, 2, 4, '#7d5c35', 1, 8); px(g, 13, 4, '#7d5c35', 1, 8);
  });
  icon('timber', g => {
    px(g, 1, 3, '#9c7647', 14, 4); px(g, 1, 3, '#b28a56', 14, 1);
    px(g, 1, 9, '#9c7647', 14, 4); px(g, 1, 9, '#b28a56', 14, 1);
    px(g, 3, 2, '#6b4a2a', 2, 12); px(g, 11, 2, '#6b4a2a', 2, 12);
  });
  icon('ironPiece', g => {
    px(g, 3, 5, '#c8ccd0', 7, 6); px(g, 6, 3, '#b8bcc0', 7, 5);
    px(g, 3, 5, '#e8ecf0', 7, 1); px(g, 6, 3, '#dce0e4', 7, 1);
    px(g, 4, 10, '#8a8e92', 6, 1);
  });
  icon('ironIngot', g => {
    px(g, 2, 6, '#c8ccd0', 12, 6);
    px(g, 4, 4, '#dce0e4', 8, 2);
    px(g, 2, 6, '#e8ecf0', 12, 1);
    px(g, 2, 11, '#8a8e92', 12, 1);
  });
  icon('file', g => {
    px(g, 3, 12, '#6b4a2a', 3, 3);
    for (let i = 0; i < 8; i++) px(g, 5 + i, 11 - i, '#b8bcc0', 2, 2);
    for (let i = 0; i < 4; i++) px(g, 6 + i * 2, 10 - i * 2, '#8a8e92', 1, 1);
  });
  icon('tape', g => {
    g.fillStyle = '#c0c4c8'; g.beginPath(); g.arc(8, 8, 6, 0, 7); g.fill();
    g.fillStyle = '#8a8e92'; g.beginPath(); g.arc(8, 8, 3, 0, 7); g.fill();
    g.fillStyle = '#e0e4e8'; g.beginPath(); g.arc(8, 8, 6, -0.6, 0.6); g.lineTo(8, 8); g.fill();
    px(g, 13, 6, '#e0e4e8', 3, 4);
  });
  icon('soap', g => {
    px(g, 3, 5, '#e8b0c0', 10, 7);
    px(g, 3, 5, '#f4ccd8', 10, 2);
    px(g, 5, 3, '#ffffff', 2, 2); px(g, 10, 2, '#ffffff', 1, 1);
  });
  icon('sock', g => {
    px(g, 6, 2, '#e8e4dc', 4, 8);
    px(g, 4, 8, '#e8e4dc', 6, 5);
    px(g, 6, 2, '#c04040', 4, 2);
    px(g, 4, 11, '#c8c4bc', 6, 2);
  });
  icon('sockMace', g => {
    px(g, 9, 1, '#e8e4dc', 3, 7);
    px(g, 9, 1, '#c04040', 3, 2);
    px(g, 5, 7, '#e8e4dc', 8, 7);
    px(g, 7, 9, '#d8a8b8', 4, 3);
  });
  icon('toothbrush', g => {
    px(g, 3, 11, '#4a90d0', 10, 2);
    px(g, 11, 8, '#4a90d0', 2, 4);
    px(g, 11, 5, '#f0f0ec', 3, 4);
  });
  icon('blade', g => {
    px(g, 4, 4, '#dce0e4', 8, 8);
    px(g, 5, 5, '#b8bcc0', 6, 6);
    px(g, 7, 7, '#4a4c4e', 2, 2);
    px(g, 4, 4, '#f4f8fc', 8, 1);
  });
  icon('shiv', g => {
    px(g, 3, 12, '#4a90d0', 4, 3);
    for (let i = 0; i < 7; i++) px(g, 6 + i, 11 - i, '#dce0e4', 2, 2);
    px(g, 12, 3, '#f4f8fc', 2, 2);
  });
  icon('knife', g => {
    px(g, 3, 12, '#6b4a2a', 4, 3);
    for (let i = 0; i < 7; i++) px(g, 6 + i, 11 - i, '#e8ecf0', 3, 2);
    px(g, 13, 3, '#ffffff', 2, 2);
  });
  icon('shovelCrude', g => {
    px(g, 7, 2, '#8a6238', 2, 9);
    px(g, 5, 10, '#a8acb0', 6, 5);
    px(g, 6, 14, '#8a8e92', 4, 1);
  });
  icon('shovel', g => {
    px(g, 7, 1, '#8a6238', 2, 9);
    px(g, 6, 0, '#8a6238', 4, 2);
    px(g, 4, 9, '#dce0e4', 8, 6);
    px(g, 5, 14, '#b8bcc0', 6, 1);
  });
  icon('pickCrude', g => {
    px(g, 7, 4, '#8a6238', 2, 11);
    px(g, 2, 3, '#a8acb0', 12, 2);
    px(g, 2, 5, '#8a8e92', 2, 2); px(g, 12, 5, '#8a8e92', 2, 2);
  });
  icon('pickaxe', g => {
    px(g, 7, 4, '#8a6238', 2, 11);
    px(g, 3, 2, '#dce0e4', 10, 2);
    px(g, 1, 3, '#c8ccd0', 3, 3); px(g, 12, 3, '#c8ccd0', 3, 3);
    px(g, 2, 5, '#a8acb0', 2, 2); px(g, 12, 5, '#a8acb0', 2, 2);
  });
  icon('cutters', g => {
    px(g, 3, 10, '#c04040', 3, 5); px(g, 9, 10, '#c04040', 3, 5);
    px(g, 5, 7, '#8a8e92', 2, 4); px(g, 8, 7, '#8a8e92', 2, 4);
    px(g, 4, 2, '#dce0e4', 3, 6); px(g, 8, 2, '#dce0e4', 3, 6);
    px(g, 6, 6, '#4a4c4e', 3, 2);
  });
  icon('cuttersHD', g => {
    px(g, 3, 10, '#3f9e4d', 3, 5); px(g, 9, 10, '#3f9e4d', 3, 5);
    px(g, 5, 7, '#b8bcc0', 2, 4); px(g, 8, 7, '#b8bcc0', 2, 4);
    px(g, 3, 1, '#f4f8fc', 4, 7); px(g, 8, 1, '#f4f8fc', 4, 7);
    px(g, 6, 6, '#4a4c4e', 3, 2);
  });
  icon('wax', g => {
    px(g, 4, 6, '#e8d888', 8, 7);
    px(g, 5, 4, '#f0e4a0', 6, 3);
    px(g, 4, 6, '#f8f0c0', 8, 1);
  });
  function keyIcon(color, dark) {
    return g => {
      g.fillStyle = color; g.beginPath(); g.arc(5, 5, 3.5, 0, 7); g.fill();
      g.fillStyle = dark; g.beginPath(); g.arc(5, 5, 1.5, 0, 7); g.fill();
      px(g, 7, 6, color, 7, 2);
      px(g, 11, 8, color, 2, 3); px(g, 13, 8, color, 1, 2);
    };
  }
  icon('keyRed', keyIcon('#e05d5d', '#5a1a1a'));
  icon('keyYellow', keyIcon('#e0c05d', '#5a4a1a'));
  icon('keyGreen', keyIcon('#5dc06d', '#1a5a2a'));
  function moldIcon(color) {
    return g => {
      px(g, 2, 3, '#e8d888', 12, 10);
      px(g, 3, 4, '#c8b868', 10, 8);
      g.fillStyle = color; g.beginPath(); g.arc(6, 8, 2, 0, 7); g.fill();
      px(g, 8, 7, color, 4, 1.5);
    };
  }
  icon('moldRed', moldIcon('#a04040'));
  icon('moldYellow', moldIcon('#a08840'));
  icon('moldGreen', moldIcon('#40a050'));
  function plasticKeyIcon(color) {
    return g => {
      g.fillStyle = color; g.beginPath(); g.arc(5, 5, 3.5, 0, 7); g.fill();
      g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(5, 5, 1.5, 0, 7); g.fill();
      px(g, 7, 6, color, 7, 2); px(g, 11, 8, color, 2, 3);
      px(g, 12, 2, '#ffffff', 2, 1);
    };
  }
  icon('pkeyRed', plasticKeyIcon('#f0a0a0'));
  icon('pkeyYellow', plasticKeyIcon('#f0e0a0'));
  icon('pkeyGreen', plasticKeyIcon('#a0e0b0'));
  icon('comb', g => {
    px(g, 2, 6, '#e05da0', 12, 3);
    for (let x = 2; x < 14; x += 2) px(g, x, 9, '#e05da0', 1, 4);
  });
  icon('lighter', g => {
    px(g, 5, 5, '#d04040', 6, 9);
    px(g, 5, 5, '#e86060', 6, 2);
    px(g, 6, 3, '#8a8e92', 4, 2);
    px(g, 7, 1, '#f0a030', 2, 2); px(g, 7, 0, '#ffe27a', 2, 1);
  });
  icon('moltenPlastic', g => {
    g.fillStyle = '#e0e0e4';
    g.beginPath(); g.ellipse(8, 10, 6, 4, 0, 0, 7); g.fill();
    g.fillStyle = '#f0f0f4';
    g.beginPath(); g.ellipse(7, 9, 4, 2.5, 0, 0, 7); g.fill();
    px(g, 4, 4, '#e0e0e4', 3, 4); px(g, 10, 5, '#e0e0e4', 2, 3);
  });
  icon('paper', g => {
    px(g, 3, 2, '#f0f0ec', 10, 12);
    px(g, 4, 4, '#9aa4ae', 8, 1); px(g, 4, 6, '#9aa4ae', 8, 1);
    px(g, 4, 8, '#9aa4ae', 6, 1); px(g, 4, 10, '#9aa4ae', 7, 1);
  });
  icon('poster', g => {
    px(g, 2, 1, '#e8e0cc', 12, 14);
    px(g, 3, 2, '#c4a24a', 10, 6);
    px(g, 3, 6, '#5a8ac4', 10, 4);
    px(g, 5, 3, '#e8d24a', 3, 3);
    px(g, 3, 11, '#8a4a4a', 10, 3);
  });
  icon('pillow', g => {
    px(g, 2, 4, '#f0f0ec', 12, 8);
    px(g, 3, 5, '#ffffff', 10, 2);
    px(g, 1, 4, '#d8d8d4', 1, 8); px(g, 14, 4, '#d8d8d4', 1, 8);
  });
  icon('dummy', g => {
    px(g, 5, 1, '#d9a066', 6, 5);
    px(g, 5, 1, '#4a3120', 6, 2);
    px(g, 4, 6, '#f0f0ec', 8, 8);
    px(g, 6, 8, '#e07020', 4, 4);
  });
  icon('uniformGuard', g => {
    px(g, 4, 3, '#2e4a80', 8, 10);
    px(g, 2, 3, '#2e4a80', 2, 5); px(g, 12, 3, '#2e4a80', 2, 5);
    px(g, 6, 3, '#1a2a50', 4, 2);
    px(g, 5, 6, '#e8d24a', 1, 1);
    px(g, 4, 13, '#1a2a50', 8, 2);
  });
  icon('uniformInmate', g => {
    px(g, 4, 3, '#e07020', 8, 10);
    px(g, 2, 3, '#e07020', 2, 5); px(g, 12, 3, '#e07020', 2, 5);
    px(g, 6, 3, '#c05a10', 4, 2);
    px(g, 4, 13, '#c05a10', 8, 2);
  });
  icon('foodTray', g => {
    px(g, 1, 5, '#8a8e92', 14, 8);
    px(g, 2, 6, '#a8acb0', 12, 6);
    px(g, 3, 7, '#d4a017', 4, 3); px(g, 8, 7, '#7ab04a', 3, 2); px(g, 12, 7, '#c0603a', 2, 3);
  });
  icon('bread', g => {
    px(g, 2, 6, '#c08a4a', 12, 6);
    px(g, 3, 4, '#d09a5a', 10, 3);
    px(g, 4, 4, '#e8c088', 3, 1); px(g, 9, 4, '#e8c088', 3, 1);
  });
  icon('apple', g => {
    px(g, 4, 5, '#d04040', 8, 8);
    px(g, 3, 6, '#d04040', 10, 5);
    px(g, 5, 6, '#f08080', 2, 2);
    px(g, 7, 2, '#6b4a2a', 2, 3);
    px(g, 9, 2, '#5a9e3d', 3, 2);
  });
  icon('energyDrink', g => {
    px(g, 5, 3, '#30a0c0', 6, 11);
    px(g, 5, 3, '#50c0e0', 6, 2);
    px(g, 6, 1, '#8a8e92', 4, 2);
    px(g, 7, 7, '#ffe27a', 2, 4); px(g, 6, 8, '#ffe27a', 1, 1); px(g, 9, 9, '#ffe27a', 1, 1);
  });
  icon('coffee', g => {
    px(g, 4, 5, '#f0f0ec', 8, 9);
    px(g, 12, 7, '#f0f0ec', 2, 4);
    px(g, 5, 6, '#5a3a20', 6, 2);
    px(g, 6, 3, '#c8ccd0', 1, 2); px(g, 9, 2, '#c8ccd0', 1, 2);
  });
  icon('bandage', g => {
    px(g, 3, 5, '#f0f0ec', 10, 6);
    px(g, 5, 7, '#e8b0b0', 6, 2);
    px(g, 3, 5, '#d8d8d4', 10, 1); px(g, 3, 10, '#d8d8d4', 10, 1);
  });
  icon('flashlight', g => {
    px(g, 3, 6, '#4a4c4e', 9, 4);
    px(g, 12, 5, '#8a8e92', 2, 6);
    px(g, 14, 4, '#ffe27a', 2, 8);
  });
  icon('screwdriver', g => {
    px(g, 3, 12, '#d04040', 4, 3);
    for (let i = 0; i < 7; i++) px(g, 6 + i, 11 - i, '#b8bcc0', 2, 1);
    px(g, 12, 3, '#dce0e4', 2, 2);
  });
  icon('spoon', g => {
    px(g, 7, 6, '#c8ccd0', 2, 9);
    g.fillStyle = '#dce0e4'; g.beginPath(); g.ellipse(8, 4, 3, 3.6, 0, 0, 7); g.fill();
    g.fillStyle = '#a8acb0'; g.beginPath(); g.ellipse(8, 4, 1.5, 2, 0, 0, 7); g.fill();
  });
  icon('trayDirty', g => {
    px(g, 1, 5, '#8a8e92', 14, 8);
    px(g, 2, 6, '#7a7e82', 12, 6);
    px(g, 4, 7, '#5a5040', 3, 2); px(g, 9, 8, '#5a5040', 3, 2);
  });
  icon('laundry', g => {
    px(g, 3, 4, '#e07020', 10, 9);
    px(g, 4, 5, '#c05a10', 3, 2); px(g, 9, 8, '#6b5030', 3, 3);
    px(g, 3, 4, '#f08030', 10, 1);
  });
  icon('laundryClean', g => {
    px(g, 3, 4, '#e07020', 10, 9);
    px(g, 3, 4, '#f09040', 10, 1);
    px(g, 5, 2, '#ffffff', 2, 2); px(g, 11, 3, '#ffffff', 1, 1); px(g, 4, 10, '#ffffff', 1, 1);
  });
  icon('money', g => {
    px(g, 2, 4, '#5a9e3d', 12, 8);
    px(g, 3, 5, '#7ab84d', 10, 6);
    g.fillStyle = '#3d7020'; g.beginPath(); g.arc(8, 8, 2.5, 0, 7); g.fill();
    px(g, 7, 6, '#e8e8c0', 2, 4);
  });

  // ---------------- 角色精灵 ----------------
  // 方块小人：front/back/side + 2 帧走路
  function charSprite(pal, dir, frame) {
    return mk(16, 22, g => {
      const legOff = frame === 1 ? 1 : 0;
      // 腿
      px(g, 4, 16 + legOff, pal.pants, 3, 5 - legOff);
      px(g, 9, 17 - legOff, pal.pants, 3, 5);
      // 身体
      px(g, 3, 9, pal.shirt, 10, 8);
      px(g, 3, 9, pal.shirtDark, 10, 1);
      // 手臂
      px(g, 1, 9 + (frame === 1 ? 1 : 0), pal.shirt, 2, 6);
      px(g, 13, 9 + (frame === 0 ? 1 : 0), pal.shirt, 2, 6);
      px(g, 1, 14, pal.skin, 2, 2); px(g, 13, 14, pal.skin, 2, 2);
      // 头
      px(g, 4, 0, pal.skin, 8, 9);
      if (dir === 'back') {
        px(g, 4, 0, pal.hair, 8, 6);
        if (pal.cap) { px(g, 3, 0, pal.cap, 10, 4); }
      } else {
        px(g, 4, 0, pal.hair, 8, 3);
        px(g, 4, 3, pal.hair, 1, 2); px(g, 11, 3, pal.hair, 1, 2);
        if (pal.cap) {
          px(g, 3, 0, pal.cap, 10, 3);
          px(g, 3, 3, pal.capDark || pal.cap, 10, 1);
        }
        if (dir === 'side') {
          px(g, 10, 4, '#ffffff', 2, 2); px(g, 11, 4, '#3a2a6a', 1, 2);
        } else {
          px(g, 5, 4, '#ffffff', 2, 2); px(g, 9, 4, '#ffffff', 2, 2);
          px(g, 6, 4, '#3a2a6a', 1, 2); px(g, 9, 4, '#3a2a6a', 1, 2);
          px(g, 6, 7, pal.mouth || '#b06a4a', 4, 1);
        }
      }
      if (pal.badge) px(g, 5, 10, pal.badge, 2, 2);
    }, 601 + frame * 31 + (dir === 'back' ? 7 : dir === 'side' ? 13 : 0));
  }

  function buildCharSet(pal) {
    return {
      front: [charSprite(pal, 'front', 0), charSprite(pal, 'front', 1)],
      back: [charSprite(pal, 'back', 0), charSprite(pal, 'back', 1)],
      side: [charSprite(pal, 'side', 0), charSprite(pal, 'side', 1)],
    };
  }

  const PAL = {
    player: { skin: '#e8b088', hair: '#4a3120', shirt: '#e8781e', shirtDark: '#c05a10', pants: '#c05a10' },
    inmateA: { skin: '#d99c70', hair: '#1a1a1a', shirt: '#e8781e', shirtDark: '#c05a10', pants: '#c05a10' },
    inmateB: { skin: '#f0c8a0', hair: '#c0a030', shirt: '#e8781e', shirtDark: '#c05a10', pants: '#c05a10' },
    inmateC: { skin: '#a06a40', hair: '#111111', shirt: '#e8781e', shirtDark: '#c05a10', pants: '#c05a10' },
    inmateD: { skin: '#e8b088', hair: '#803020', shirt: '#e8781e', shirtDark: '#c05a10', pants: '#c05a10' },
    guard: { skin: '#e8b088', hair: '#2a2a2a', shirt: '#31549a', shirtDark: '#22386a', pants: '#22386a', cap: '#22386a', capDark: '#16244a', badge: '#e8d24a' },
  };

  const chars = {};
  for (const k in PAL) chars[k] = buildCharSet(PAL[k]);
  // 玩家穿狱警制服的皮肤
  chars.playerGuard = buildCharSet({ ...PAL.player, shirt: '#31549a', shirtDark: '#22386a', pants: '#22386a', cap: '#22386a', capDark: '#16244a', badge: '#e8d24a' });

  // KO 倒地精灵（横躺）
  function koSprite(pal) {
    return mk(22, 16, g => {
      px(g, 0, 5, pal.skin, 8, 8);
      px(g, 0, 5, pal.hair, 3, 8);
      if (pal.cap) px(g, 0, 4, pal.cap, 3, 10);
      px(g, 4, 7, '#ffffff', 2, 1); px(g, 4, 10, '#ffffff', 2, 1);
      px(g, 8, 6, pal.shirt, 8, 7);
      px(g, 16, 7, pal.pants, 5, 2); px(g, 16, 10, pal.pants, 5, 2);
    }, 700);
  }
  const koChars = { guard: koSprite(PAL.guard), inmate: koSprite(PAL.inmateA), player: koSprite(PAL.player) };

  // 心形图标（满/半/空）
  function heart(kind) {
    return mk(9, 9, g => {
      const out = '#1a1a1a';
      const red = kind === 'empty' ? '#3a3a3a' : '#e02020';
      const hi = kind === 'empty' ? '#4a4a4a' : '#ff7070';
      px(g, 1, 0, out, 3, 1); px(g, 5, 0, out, 3, 1);
      px(g, 0, 1, out, 9, 5);
      px(g, 1, 6, out, 7, 1); px(g, 2, 7, out, 5, 1); px(g, 3, 8, out, 3, 1);
      const fw = kind === 'half' ? 4 : 7;
      g.save(); g.beginPath(); g.rect(1, 1, fw, 7); g.clip();
      px(g, 1, 1, red, 7, 4); px(g, 2, 5, red, 5, 2); px(g, 3, 7, red, 3, 1);
      px(g, 2, 1, hi, 2, 2);
      g.restore();
    }, 800);
  }
  const hearts = { full: heart('full'), half: heart('half'), empty: heart('empty') };

  // 头顶标记
  const marker = {
    alert: mk(8, 12, g => {
      px(g, 2, 0, '#ff3030', 4, 7); px(g, 2, 9, '#ff3030', 4, 3);
      px(g, 3, 1, '#ff8080', 1, 5);
    }, 900),
    question: mk(10, 12, g => {
      px(g, 2, 0, '#f0d030', 6, 2); px(g, 6, 2, '#f0d030', 3, 3);
      px(g, 4, 5, '#f0d030', 3, 3); px(g, 4, 10, '#f0d030', 3, 2);
    }, 910),
    zzz: mk(12, 12, g => {
      g.fillStyle = '#c0e0ff'; g.font = 'bold 10px monospace'; g.fillText('Z', 0, 10); g.fillText('z', 7, 6);
    }, 920),
  };

  return { tiles, icons, chars, koChars, hearts, cracks, marker, mk, px, noiseFill };
})();
