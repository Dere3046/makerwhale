// ============ Inventory ============
class Inventory {
  constructor(size) {
    this.size = size;           // total slots (hotbar first 10)
    this.slots = new Array(size).fill(null); // {item, count}
    this.selected = 0;
    // equipment
    this.armor = { head: null, body: null, legs: null };
    this.accessories = [null, null, null];
    this.ammo = null;           // {item, count}
  }

  add(item, count) {
    const data = ItemData[item];
    if (!data) return 0;
    const max = data.max || 999;
    let remaining = count;
    // fill existing stacks
    for (let i = 0; i < this.size && remaining > 0; i++) {
      const s = this.slots[i];
      if (s && s.item === item && s.count < max) {
        const space = max - s.count;
        const move = Math.min(space, remaining);
        s.count += move; remaining -= move;
      }
    }
    // new stacks
    for (let i = 0; i < this.size && remaining > 0; i++) {
      if (!this.slots[i]) {
        const move = Math.min(max, remaining);
        this.slots[i] = { item, count: move };
        remaining -= move;
      }
    }
    return count - remaining;
  }

  count(item) {
    let n = 0;
    for (const s of this.slots) if (s && s.item === item) n += s.count;
    return n;
  }

  has(item, count) { return this.count(item) >= count; }

  remove(item, count) {
    let remaining = count;
    for (let i = 0; i < this.size && remaining > 0; i++) {
      const s = this.slots[i];
      if (s && s.item === item) {
        const take = Math.min(s.count, remaining);
        s.count -= take; remaining -= take;
        if (s.count <= 0) this.slots[i] = null;
      }
    }
    return count - remaining;
  }

  selectedStack() { return this.slots[this.selected]; }

  consumeSelected(n = 1) {
    const s = this.slots[this.selected];
    if (!s) return;
    s.count -= n;
    if (s.count <= 0) this.slots[this.selected] = null;
  }

  // Move/swap between slots (for drag & drop)
  swap(a, b) {
    const tmp = this.slots[a];
    this.slots[a] = this.slots[b];
    this.slots[b] = tmp;
  }

  serialize() {
    return {
      slots: this.slots, selected: this.selected,
      armor: this.armor, accessories: this.accessories, ammo: this.ammo,
    };
  }
  load(data) {
    this.slots = data.slots || this.slots;
    this.selected = data.selected || 0;
    this.armor = data.armor || this.armor;
    this.accessories = data.accessories || this.accessories;
    this.ammo = data.ammo || this.ammo;
  }
}
