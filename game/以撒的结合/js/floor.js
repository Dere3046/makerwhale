'use strict';

// ---------- Floor generation (Isaac-style) ----------
const GRID_W = 13, GRID_H = 13;

const FLOOR_THEMES = [
  { name: 'Basement', floor: '#6a5236', floorLine: 'rgba(40,30,20,0.4)', wall: '#3a2d20', wallEdge: '#241a12', door: '#5a4632', doorFrame: '#2a2015', music: 'base' },
  { name: 'Caves', floor: '#7a6a4a', floorLine: 'rgba(50,40,25,0.4)', wall: '#4a3a28', wallEdge: '#2e2216', door: '#6a5238', doorFrame: '#32261a', music: 'base' },
  { name: 'Depths', floor: '#4a4a55', floorLine: 'rgba(20,20,30,0.5)', wall: '#28283a', wallEdge: '#16161f', door: '#3a3a48', doorFrame: '#1a1a26', music: 'dark' },
  { name: 'Womb', floor: '#8a3a3a', floorLine: 'rgba(60,20,20,0.5)', wall: '#5a1a1a', wallEdge: '#3a1010', door: '#6a2020', doorFrame: '#3a0e0e', music: 'dark' },
  { name: 'Sheol', floor: '#3a2a2a', floorLine: 'rgba(20,10,10,0.6)', wall: '#2a1818', wallEdge: '#180c0c', door: '#3a2020', doorFrame: '#1a0c0c', music: 'boss' }
];

class Floor {
  constructor(floorNum, game) {
    this.num = floorNum;
    this.game = game;
    this.grid = {};       // "x,y" -> Room
    this.startRoom = null;
    this.bossRoom = null;
    this.theme = FLOOR_THEMES[Math.min(floorNum - 1, FLOOR_THEMES.length - 1)];
    this.generate();
  }

  key(x, y) { return x + ',' + y; }
  get(x, y) { return this.grid[this.key(x, y)]; }
  has(x, y) { return !!this.grid[this.key(x, y)]; }

  neighbors(x, y) {
    return [[x, y - 1, 'up'], [x, y + 1, 'down'], [x - 1, y, 'left'], [x + 1, y, 'right']];
  }
  countNeighbors(x, y) {
    let c = 0;
    for (const [nx, ny] of this.neighbors(x, y)) if (this.has(nx, ny)) c++;
    return c;
  }

  generate() {
    // number of rooms scales with floor (Isaac: 2*floor + rng(2..6) roughly)
    const target = clamp(6 + this.num + RAND.int(0, 3), 7, 15);
    const cx = 6, cy = 6;
    const start = new Room(cx, cy, 'start');
    this.grid[this.key(cx, cy)] = start;
    this.startRoom = start;

    const queue = [[cx, cy]];
    let placed = 1;
    const endRooms = [];

    // BFS-ish growth with random acceptance (mirrors Isaac algorithm)
    while (queue.length && placed < target) {
      const [x, y] = queue.shift();
      // try each neighbor
      for (const [nx, ny, dir] of RAND.shuffle(this.neighbors(x, y))) {
        if (placed >= target) break;
        if (nx < 1 || ny < 1 || nx >= GRID_W - 1 || ny >= GRID_H - 1) continue;
        if (this.has(nx, ny)) continue;
        // rule: don't create room that would touch >1 existing (keeps corridors) — 50% reject
        if (this.countNeighbors(nx, ny) > 1) { if (RAND.chance(0.8)) continue; }
        // random acceptance
        if (RAND.chance(0.5)) continue;
        const room = new Room(nx, ny, 'normal');
        this.grid[this.key(nx, ny)] = room;
        queue.push([nx, ny]);
        placed++;
      }
      // re-queue current sometimes to allow more growth
      if (RAND.chance(0.3) && this.countNeighbors(x, y) < 3) queue.push([x, y]);
    }

    // If not enough rooms, force-grow
    let guard = 0;
    while (placed < target && guard++ < 400) {
      const keys = Object.keys(this.grid);
      const rk = RAND.pick(keys).split(',').map(Number);
      for (const [nx, ny, dir] of RAND.shuffle(this.neighbors(rk[0], rk[1]))) {
        if (nx < 1 || ny < 1 || nx >= GRID_W - 1 || ny >= GRID_H - 1) continue;
        if (this.has(nx, ny)) continue;
        if (this.countNeighbors(nx, ny) > 1) continue;
        this.grid[this.key(nx, ny)] = new Room(nx, ny, 'normal');
        placed++; break;
      }
    }

    // find dead-ends (endrooms: exactly 1 neighbor, not start)
    const cells = Object.values(this.grid);
    for (const r of cells) {
      if (r.type === 'start') continue;
      if (this.countNeighbors(r.gx, r.gy) === 1) endRooms.push(r);
    }
    // sort endrooms by distance from start (farthest for boss)
    endRooms.sort((a, b) =>
      (dist2(b.gx, b.gy, cx, cy)) - (dist2(a.gx, a.gy, cx, cy)));

    // assign special rooms to dead-ends
    const used = new Set();
    const assign = (type) => {
      for (const r of endRooms) {
        if (used.has(r)) continue;
        used.add(r); r.type = type; return r;
      }
      // fallback: any normal room far away
      for (const r of cells) { if (r.type === 'normal' && !used.has(r)) { used.add(r); r.type = type; return r; } }
      return null;
    };

    // boss room: farthest dead-end
    this.bossRoom = assign('boss');
    if (this.bossRoom) this.bossRoom.bossType = RAND.pick(BOSS_LIST);

    // treasure room (except on some floors, always here)
    assign('treasure');
    // shop
    assign('shop');
    // mini-boss / arcade sometimes
    if (RAND.chance(0.5)) assign('miniboss');
    if (RAND.chance(0.4)) assign('arcade');
    if (RAND.chance(0.7)) assign('sacrifice');

    // secret room: placed adjacent to as many rooms as possible in an empty cell
    this._placeSecret();

    // devil/angel handled after boss defeat (spawned dynamically)

    // set up doors between adjacent rooms
    this._connectDoors();

    // mark start visited
    start.visited = true; start.explored = true; start.cleared = true;
    this._revealNeighbors(start);
  }

  _placeSecret() {
    // find empty cell with most neighbors
    let best = null, bestC = 0;
    for (let x = 1; x < GRID_W - 1; x++) for (let y = 1; y < GRID_H - 1; y++) {
      if (this.has(x, y)) continue;
      const c = this.countNeighbors(x, y);
      // secret room can't touch boss room ideally
      let touchesBoss = false;
      for (const [nx, ny] of this.neighbors(x, y)) { const r = this.get(nx, ny); if (r && (r.type === 'boss')) touchesBoss = true; }
      if (touchesBoss) continue;
      if (c > bestC || (c === bestC && RAND.chance(0.5))) { bestC = c; best = [x, y]; }
    }
    if (best && bestC >= 2) {
      const r = new Room(best[0], best[1], 'secret');
      this.grid[this.key(best[0], best[1])] = r;
    }
  }

  _connectDoors() {
    for (const r of Object.values(this.grid)) {
      for (const [nx, ny, dir] of this.neighbors(r.gx, r.gy)) {
        const nb = this.get(nx, ny);
        if (!nb) continue;
        const opt = {};
        // boss door
        if (nb.type === 'boss' || r.type === 'boss') opt.isBoss = true;
        // secret rooms: no visible door until bombed (represented as locked/hidden)
        if (nb.type === 'secret' || r.type === 'secret') { opt.secret = true; }
        r.addDoor(dir, opt);
      }
    }
  }

  _revealNeighbors(room) {
    for (const [nx, ny] of this.neighbors(room.gx, room.gy)) {
      const r = this.get(nx, ny);
      if (r && r.type !== 'secret' && r.type !== 'super_secret') r.explored = true;
    }
  }

  // create devil or angel room off the boss room after clear
  spawnDevilAngel() {
    if (!this.bossRoom) return;
    const isAngel = RAND.chance(0.5);
    const type = isAngel ? 'angel' : 'devil';
    // find empty neighbor of boss
    for (const [nx, ny, dir] of RAND.shuffle(this.neighbors(this.bossRoom.gx, this.bossRoom.gy))) {
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      if (this.has(nx, ny)) continue;
      const r = new Room(nx, ny, type);
      if (isAngel) r.isAngel = true;
      this.grid[this.key(nx, ny)] = r;
      this.bossRoom.addDoor(dir, { special: true });
      r.addDoor(DIR_OPP[dir], { special: true });
      r.explored = true;
      return r;
    }
    return null;
  }
}
