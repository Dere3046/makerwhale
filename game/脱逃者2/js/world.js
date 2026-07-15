// ============================================================
// world.js — 监狱地图生成、图块定义、区域与寻路辅助
// ============================================================
'use strict';

const World = (() => {
  const W = 64, H = 46;
  const TS = 40; // 屏幕上每格像素

  // 图块属性表
  const TILES = {
    grass:      { solid: false, step: 'stepGrass' },
    grass2:     { solid: false, step: 'stepGrass' },
    flower:     { solid: false, step: 'stepGrass' },
    dirt:       { solid: false, step: 'stepGrass' },
    gravel:     { solid: false, step: 'step' },
    floor:      { solid: false, step: 'step' },
    floorCell:  { solid: false, step: 'step' },
    floorWood:  { solid: false, step: 'step' },
    floorTile:  { solid: false, step: 'step' },
    floorDark:  { solid: false, step: 'step' },
    floorStaff: { solid: false, step: 'step' },
    wall:       { solid: true },
    wallOuter:  { solid: true, breakable: true, hp: 120 },
    fence:      { solid: true, cuttable: true, hp: 70 },
    fenceCut:   { solid: false, step: 'stepGrass', evidence: true },
    barsClosed: { solid: true, door: 'cell' },
    barsOpen:   { solid: false, step: 'step' },
    door:       { solid: true, door: 'plain' },
    doorRed:    { solid: true, door: 'red' },
    doorYellow: { solid: true, door: 'yellow' },
    doorGreen:  { solid: true, door: 'green' },
    doorOpen:   { solid: false, step: 'step' },
    bed:        { solid: true, use: 'bed' },
    bedDummy:   { solid: true, use: 'bed' },
    desk:       { solid: true, use: 'desk' },
    toilet:     { solid: true, use: 'toilet' },
    table:      { solid: true, use: 'table' },
    tableTray:  { solid: true, use: 'table' },
    bench:      { solid: false, step: 'step' },
    counter:    { solid: true, use: 'counter' },
    shower:     { solid: false, use: 'shower', step: 'step' },
    weights:    { solid: true, use: 'weights' },
    treadmill:  { solid: true, use: 'treadmill' },
    bookshelf:  { solid: true, use: 'bookshelf' },
    washer:     { solid: true, use: 'washer' },
    basket:     { solid: true, use: 'basket' },
    chest:      { solid: true, use: 'chest' },
    detector:   { solid: false, detector: true, step: 'step' },
    lamp:       { solid: true },
    hole:       { solid: false, use: 'hole', evidence: true, step: 'stepGrass' },
    wallHole:   { solid: false, use: 'wallHole', evidence: true, step: 'step' },
    poster:     { solid: false, use: 'posterWall', step: 'step' },
    phone:      { solid: true, use: 'phone' },
    medbed:     { solid: true, use: 'medbed' },
    tower:      { solid: true },
  };

  // 地图数据
  let map = [];        // 图块 id
  let meta = [];       // 每格附加数据 {hp, locked, evidence...}
  let zones = {};      // 命名区域 {name:{x1,y1,x2,y2}}
  let cells = [];      // 牢房信息 {x1,y1,x2,y2,bed:{x,y},desk:{x,y},door:{x,y}}
  let restricted = []; // 禁区矩形

  const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const get = (x, y) => inBounds(x, y) ? map[y][x] : 'wall';
  const getMeta = (x, y) => inBounds(x, y) ? meta[y][x] : {};
  function set(x, y, id) { if (inBounds(x, y)) { map[y][x] = id; meta[y][x] = {}; } }
  const def = (x, y) => TILES[get(x, y)] || {};
  const isSolid = (x, y) => !!def(x, y).solid;

  function fill(x1, y1, x2, y2, id) {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) set(x, y, id);
  }
  function rectBorder(x1, y1, x2, y2, id) {
    for (let x = x1; x <= x2; x++) { set(x, y1, id); set(x, y2, id); }
    for (let y = y1; y <= y2; y++) { set(x1, y, id); set(x2, y, id); }
  }

  function zone(name, x1, y1, x2, y2) { zones[name] = { x1, y1, x2, y2 }; }
  const inZone = (name, x, y) => {
    const z = zones[name]; if (!z) return false;
    return x >= z.x1 && x <= z.x2 && y >= z.y1 && y <= z.y2;
  };
  function zoneCenter(name) {
    const z = zones[name];
    return { x: (z.x1 + z.x2) / 2, y: (z.y1 + z.y2) / 2 };
  }
  function randomInZone(name) {
    const z = zones[name];
    for (let i = 0; i < 40; i++) {
      const x = z.x1 + Math.floor(Math.random() * (z.x2 - z.x1 + 1));
      const y = z.y1 + Math.floor(Math.random() * (z.y2 - z.y1 + 1));
      if (!isSolid(x, y)) return { x, y };
    }
    return zoneCenter(name);
  }
  const isRestricted = (x, y) => restricted.some(r => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2);

  // ---------------- 地图构建 ----------------
  function build() {
    map = []; meta = []; zones = {}; cells = []; restricted = [];
    for (let y = 0; y < H; y++) {
      map.push(new Array(W).fill('grass'));
      meta.push(Array.from({ length: W }, () => ({})));
    }
    // 草地装饰
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const r = Math.random();
      if (r < 0.12) set(x, y, 'grass2');
      else if (r < 0.145) set(x, y, 'flower');
    }

    // 周界围栏
    rectBorder(3, 2, 60, 41, 'fence');
    // 四角岗哨塔
    for (const [tx, ty] of [[4, 3], [59, 3], [4, 40], [59, 40]]) set(tx, ty, 'tower');
    // 大门（绿锁，双开）
    set(30, 41, 'doorGreen'); set(31, 41, 'doorGreen');
    set(29, 41, 'wall'); set(32, 41, 'wall');

    // ============ 主楼 ============
    fill(6, 4, 57, 24, 'wall');
    // 走廊
    fill(7, 9, 56, 10, 'floor');       // 走廊A（牢房前）
    fill(30, 11, 31, 23, 'floor');     // 纵向走廊
    fill(7, 17, 56, 18, 'floor');      // 走廊B
    // 楼门（南，双开）
    set(30, 24, 'door'); set(31, 24, 'door');

    // ---- 牢房排（y=5..7 内部，y=8 门）----
    const cellXs = [7, 12, 17, 22, 27, 32, 37, 42];
    for (let i = 0; i < cellXs.length; i++) {
      const x0 = cellXs[i];
      fill(x0, 5, x0 + 3, 7, 'floorCell');
      set(x0, 5, 'bed');
      set(x0 + 3, 5, 'desk');
      set(x0, 7, 'toilet');
      set(x0 + 1, 8, 'barsClosed');            // 牢门
      const c = {
        x1: x0, y1: 5, x2: x0 + 3, y2: 7,
        bed: { x: x0, y: 5 }, desk: { x: x0 + 3, y: 5 }, door: { x: x0 + 1, y: 8 },
      };
      cells.push(c);
      zone('cell' + i, x0, 5, x0 + 3, 7);
    }
    // 储藏室（职员）——牢房排东侧
    fill(47, 5, 56, 7, 'floorStaff');
    set(48, 8, 'doorYellow');
    set(47, 5, 'chest'); set(49, 5, 'chest'); set(51, 5, 'chest');
    set(56, 5, 'lamp');
    zone('storage', 47, 5, 56, 7);
    restricted.push({ x1: 47, y1: 5, x2: 56, y2: 8 });

    // ---- A排房间（y=12..15）----
    // 食堂
    fill(7, 12, 28, 15, 'floorWood');
    set(18, 11, 'doorOpen'); set(19, 11, 'doorOpen');
    for (let x = 8; x <= 14; x++) set(x, 12, 'counter');
    for (let x = 9; x <= 26; x += 3) { set(x, 14, 'table'); if (Math.random() < .5) set(x, 14, 'tableTray'); }
    for (let x = 8; x <= 27; x += 3) set(x, 15, 'bench');
    zone('canteen', 7, 12, 28, 15);

    // 淋浴间
    fill(33, 12, 43, 15, 'floorTile');
    set(37, 11, 'doorOpen');
    for (let x = 34; x <= 42; x += 2) set(x, 12, 'shower');
    zone('shower', 33, 12, 43, 15);

    // 图书馆
    fill(45, 12, 56, 15, 'floorWood');
    set(50, 11, 'doorOpen');
    for (const bx of [46, 48, 52, 54]) set(bx, 12, 'bookshelf');
    set(46, 15, 'bookshelf'); set(48, 15, 'bookshelf');
    set(53, 14, 'table'); set(54, 15, 'bench');
    zone('library', 45, 12, 56, 15);

    // ---- B排房间（y=20..23）----
    // 健身房
    fill(7, 20, 28, 23, 'floor');
    set(17, 19, 'doorOpen');
    set(9, 21, 'weights'); set(12, 21, 'weights'); set(15, 21, 'weights');
    set(20, 21, 'treadmill'); set(23, 21, 'treadmill'); set(26, 21, 'treadmill');
    zone('gym', 7, 20, 28, 23);

    // 洗衣房（工作）
    fill(33, 20, 43, 23, 'floorTile');
    set(37, 19, 'doorOpen');
    set(34, 20, 'washer'); set(36, 20, 'washer'); set(38, 20, 'washer'); set(40, 20, 'washer');
    set(34, 23, 'basket'); set(37, 23, 'basket'); set(40, 23, 'basket');
    zone('laundry', 33, 20, 43, 23);

    // 警卫室（禁区）
    fill(45, 20, 50, 23, 'floorStaff');
    set(47, 19, 'doorYellow');
    set(45, 20, 'chest');       // 制服箱
    set(46, 20, 'desk');
    set(50, 20, 'phone');
    set(45, 23, 'medbed');
    zone('guardroom', 45, 20, 50, 23);
    restricted.push({ x1: 45, y1: 19, x2: 50, y2: 23 });

    // 禁闭室（禁区）
    fill(52, 20, 56, 23, 'floorDark');
    set(54, 19, 'doorYellow');
    set(52, 20, 'bed');
    zone('solitary', 52, 20, 56, 23);
    restricted.push({ x1: 52, y1: 19, x2: 56, y2: 23 });

    // 违禁品探测器：职员门内侧
    set(48, 9, 'detector');   // 储藏室门外走廊
    set(47, 18, 'detector');  // 警卫室门外走廊

    // ============ 院子 ============
    // 泥土小径
    fill(30, 25, 31, 40, 'dirt');
    fill(12, 32, 52, 33, 'dirt');
    // 院子健身角
    set(12, 29, 'weights'); set(14, 29, 'weights');
    set(12, 31, 'treadmill');
    zone('yardGym', 11, 28, 16, 31);
    // 长椅与电话
    set(22, 29, 'bench'); set(24, 29, 'bench'); set(40, 29, 'bench'); set(42, 29, 'bench');
    set(46, 29, 'phone');
    // 探照灯
    set(10, 26, 'lamp'); set(52, 26, 'lamp'); set(10, 38, 'lamp'); set(52, 38, 'lamp');
    zone('yard', 5, 25, 58, 40);

    // 主楼外圈墙体换成可凿的混凝土外墙
    for (let x = 6; x <= 57; x++) {
      if (get(x, 4) === 'wall') set(x, 4, 'wallOuter');
      if (get(x, 24) === 'wall') set(x, 24, 'wallOuter');
    }
    for (let y = 4; y <= 24; y++) {
      if (get(6, y) === 'wall') set(6, y, 'wallOuter');
      if (get(57, y) === 'wall') set(57, y, 'wallOuter');
    }

    // 点名区域：走廊A
    zone('rollcall', 8, 9, 46, 10);
    // 越狱判定：围栏外
    zone('inside', 4, 3, 59, 40);

    computeLights();
  }

  // 夜间光源（灯、走廊）
  let lights = [];
  function computeLights() {
    lights = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = get(x, y);
      if (t === 'lamp') lights.push({ x: x + 0.5, y: y + 0.5, r: 5.5 });
      if (t === 'tower') lights.push({ x: x + 0.5, y: y + 0.5, r: 6.5 });
    }
    // 走廊常亮灯
    for (let x = 10; x <= 54; x += 8) {
      lights.push({ x: x + 0.5, y: 9.5, r: 4 });
      lights.push({ x: x + 0.5, y: 17.5, r: 4 });
    }
    lights.push({ x: 30.5, y: 13.5, r: 3.5 });
    lights.push({ x: 30.5, y: 21.5, r: 3.5 });
  }

  // ---------------- 视线（Bresenham） ----------------
  function lineOfSight(x0, y0, x1, y1) {
    let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0, y = y0;
    while (true) {
      if (!(x === x0 && y === y0) && !(x === x1 && y === y1)) {
        const d = def(x, y);
        if (d.solid && !d.door && get(x, y) !== 'fence') return false;
        if (d.solid && d.door) return false;
      }
      if (x === x1 && y === y1) return true;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
  }

  // ---------------- BFS 寻路 ----------------
  // passFn(x,y) 返回该格是否可通行
  function findPath(sx, sy, tx, ty, passFn) {
    sx = Math.round(sx); sy = Math.round(sy); tx = Math.round(tx); ty = Math.round(ty);
    if (!inBounds(tx, ty)) return null;
    if (sx === tx && sy === ty) return [];
    const prev = new Int32Array(W * H).fill(-1);
    const visited = new Uint8Array(W * H);
    const qx = [sx], qy = [sy];
    visited[sy * W + sx] = 1;
    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < qx.length) {
      const cx = qx[head], cy = qy[head]; head++;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (!inBounds(nx, ny)) continue;
        const ni = ny * W + nx;
        if (visited[ni]) continue;
        if (!(nx === tx && ny === ty) && !passFn(nx, ny)) continue;
        if ((nx === tx && ny === ty) && !passFn(nx, ny)) {
          // 目标格不可通行（如床/桌），停在邻格
          prev[ni] = cy * W + cx;
          return reconstruct(prev, sx, sy, cx, cy);
        }
        visited[ni] = 1;
        prev[ni] = cy * W + cx;
        if (nx === tx && ny === ty) return reconstruct(prev, sx, sy, tx, ty);
        qx.push(nx); qy.push(ny);
      }
      if (head > 6000) break;
    }
    return null;
  }
  function reconstruct(prev, sx, sy, tx, ty) {
    const path = [];
    let cur = ty * W + tx;
    while (cur !== sy * W + sx) {
      path.push({ x: cur % W, y: Math.floor(cur / W) });
      cur = prev[cur];
      if (cur < 0) return null;
    }
    path.reverse();
    return path;
  }

  return {
    W, H, TS, TILES,
    build, get, set, getMeta, def, isSolid, inBounds,
    zone, inZone, zoneCenter, randomInZone, isRestricted,
    lineOfSight, findPath,
    get zones() { return zones; },
    get cellList() { return cells; },
    get lights() { return lights; },
    get restrictedRects() { return restricted; },
  };
})();
