'use strict';

// ---------- Input ----------
const Input = {
  keys: {},
  pressed: {},   // edge-triggered (this frame)
  _prev: {},
  init() {
    window.addEventListener('keydown', e => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys[k] = true;
      // prevent scroll for game keys
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys[k] = false;
    });
    window.addEventListener('blur', () => { this.keys = {}; });
  },
  // call at end of each frame
  postUpdate() {
    this._prev = Object.assign({}, this.keys);
  },
  down(...ks) { return ks.some(k => this.keys[k]); },
  // pressed this frame (edge)
  hit(...ks) { return ks.some(k => this.keys[k] && !this._prev[k]); },

  // movement vector (WASD)
  moveVec() {
    let x = 0, y = 0;
    if (this.down('a')) x -= 1;
    if (this.down('d')) x += 1;
    if (this.down('w')) y -= 1;
    if (this.down('s')) y += 1;
    return { x, y };
  },
  // shoot vector: arrow keys + IJKL
  shootVec() {
    let x = 0, y = 0;
    if (this.down('ArrowLeft', 'j')) x -= 1;
    if (this.down('ArrowRight', 'l')) x += 1;
    if (this.down('ArrowUp', 'i')) y -= 1;
    if (this.down('ArrowDown', 'k')) y += 1;
    return { x, y };
  }
};
