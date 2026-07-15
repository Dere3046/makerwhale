'use strict';

// ---------- Items database ----------
// type: 'passive' | 'active' | 'familiar'
// onPickup(player): apply stat/flags
// tearMod: flags applied to tears
// use(player, game): for active items; returns true if used

const ITEMS = {
  // ============ PASSIVE — stat ups ============
  sad_onion: {
    name: 'Sad Onion', type: 'passive', quality: 1,
    desc: '射速 +0.7', color: '#c9a04a',
    onPickup: p => { p.stats.fireDelay = Math.max(1, p.stats.fireDelay - 2.5); }
  },
  the_inner_eye: {
    name: 'The Inner Eye', type: 'passive', quality: 3,
    desc: '三重射击 · 射速下降', color: '#8a5aaa',
    onPickup: p => { p.flags.triple = true; p.stats.fireDelay += 4.5; }
  },
  spoon_bender: {
    name: 'Spoon Bender', type: 'passive', quality: 2,
    desc: '追踪眼泪', color: '#5a8ad0',
    onPickup: p => { p.flags.homing = true; }
  },
  cricket_head: {
    name: "Cricket's Head", type: 'passive', quality: 3,
    desc: '伤害 x1.5', color: '#4a9a4a',
    onPickup: p => { p.damageMult *= 1.5; }
  },
  my_reflection: {
    name: 'My Reflection', type: 'passive', quality: 1,
    desc: '回旋眼泪 · 伤害+', color: '#7a9ab0',
    onPickup: p => { p.flags.boomerang = true; p.damageMult *= 1.5; p.stats.shotSpeed += 0.5; }
  },
  number_one: {
    name: 'Number One', type: 'passive', quality: 1,
    desc: '射速大增 · 射程降低', color: '#d0d040',
    onPickup: p => { p.stats.fireDelay = Math.max(1, p.stats.fireDelay - 4.5); p.stats.range -= 2.5; }
  },
  blood_of_the_martyr: {
    name: 'Blood of the Martyr', type: 'passive', quality: 1,
    desc: '伤害 +1', color: '#b03030',
    onPickup: p => { p.stats.damage += 1; }
  },
  brother_bobby: {
    name: 'Brother Bobby', type: 'familiar', quality: 1,
    desc: '跟班：向前射击', color: '#5aa0d0',
    onPickup: p => { p.addFamiliar('bobby'); }
  },
  the_halo: {
    name: 'The Halo', type: 'passive', quality: 4,
    desc: '全属性小幅提升', color: '#f0e090',
    onPickup: p => {
      p.stats.damage += 0.3; p.stats.fireDelay = Math.max(1, p.stats.fireDelay - 1);
      p.stats.range += 1.5; p.stats.shotSpeed += 0.1; p.stats.speed += 0.1; p.stats.luck += 1;
      p.addSoulHearts(2);
    }
  },
  mom_knife: {
    name: "Mom's Knife", type: 'passive', quality: 4,
    desc: '投掷刀 · 蓄力', color: '#c0c0c0',
    onPickup: p => { p.flags.knife = true; p.damageMult *= 2; }
  },
  polyphemus: {
    name: 'Polyphemus', type: 'passive', quality: 4,
    desc: '巨大伤害 · 射速降低', color: '#d0c0a0',
    onPickup: p => { p.damageMult *= 2; p.stats.damage += 4; p.stats.fireDelay += 5; p.flags.pierce = true; }
  },
  sacred_heart: {
    name: 'Sacred Heart', type: 'passive', quality: 4,
    desc: '追踪 · 伤害巨增', color: '#e05a7a',
    onPickup: p => { p.flags.homing = true; p.damageMult *= 2.3; p.stats.fireDelay += 3; p.stats.range += 2; p.addSoulHearts(2); }
  },
  tammys_head: {
    name: "Tammy's Head", type: 'active', quality: 2,
    desc: '环形爆发眼泪', color: '#d05a5a', charge: 0,
    use: (p, g) => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        g.spawnPlayerTear(p.x, p.y, Math.cos(a) * 7, Math.sin(a) * 7, p.getTearDamage() * 1.2, {});
      }
      Sound.shoot(); return true;
    }
  },
  magic_mushroom: {
    name: 'Magic Mushroom', type: 'passive', quality: 4,
    desc: '全属性提升 · 体型变大', color: '#d05050',
    onPickup: p => {
      p.damageMult *= 1.5; p.stats.damage += 0.3; p.stats.speed += 0.3;
      p.stats.range += 1.5; p.stats.fireDelay = Math.max(1, p.stats.fireDelay - 1);
      p.sizeBonus += 0.35; p.addHeartContainer(1);
    }
  },
  cricket_body: {
    name: "Cricket's Body", type: 'passive', quality: 3,
    desc: '眼泪落地爆裂', color: '#5a9a5a',
    onPickup: p => { p.flags.splitOnHit = true; p.stats.fireDelay += 1; p.stats.range += 1; }
  },
  the_common_cold: {
    name: 'The Common Cold', type: 'passive', quality: 1,
    desc: '几率中毒', color: '#8ac0a0',
    onPickup: p => { p.flags.poison = true; }
  },
  ipecac: {
    name: 'Ipecac', type: 'passive', quality: 3,
    desc: '爆炸抛射眼泪 · 剧毒', color: '#4a7a3a',
    onPickup: p => { p.flags.ipecac = true; p.flags.poison = true; p.stats.damage += 40; p.stats.fireDelay += 10; p.flags.arc = true; }
  },
  lump_of_coal: {
    name: 'Lump of Coal', type: 'passive', quality: 3,
    desc: '飞行越远伤害越高', color: '#3a3a3a',
    onPickup: p => { p.flags.coal = true; p.stats.range += 1; }
  },
  '20_20': {
    name: '20/20', type: 'passive', quality: 2,
    desc: '双重射击', color: '#a0a0c0',
    onPickup: p => { p.flags.double = true; }
  },
  cursed_eye: {
    name: 'Cursed Eye', type: 'passive', quality: 0,
    desc: '蓄力爆发射击', color: '#7a3a5a',
    onPickup: p => { p.flags.charged = true; p.flags.burst = true; }
  },
  technology: {
    name: 'Technology', type: 'passive', quality: 3,
    desc: '激光射线 · 穿透', color: '#e04040',
    onPickup: p => { p.flags.laser = true; p.flags.pierce = true; p.stats.damage += 0.5; }
  },
  soy_milk: {
    name: 'Soy Milk', type: 'passive', quality: 3,
    desc: '超高射速 · 微弱伤害', color: '#f0f0e0',
    onPickup: p => { p.stats.fireDelay = Math.max(1, p.stats.fireDelay * 0.28); p.damageMult *= 0.2; p.sizeBonus -= 0.2; }
  },
  '9_volt': {
    name: '9 Volt', type: 'passive', quality: 2,
    desc: '主动道具充能加快', color: '#e0c040',
    onPickup: p => { p.flags.nineVolt = true; }
  },
  guppys_tail: {
    name: "Guppy's Tail", type: 'passive', quality: 0,
    desc: '几率宝箱掉落', color: '#8a7a5a',
    onPickup: p => { p.flags.guppyTail = true; }
  },

  // Tears color / special
  spider_bite: {
    name: 'Spider Bite', type: 'passive', quality: 1,
    desc: '几率减速敌人', color: '#7a6a5a',
    onPickup: p => { p.flags.slowing = true; }
  },
  the_virus: {
    name: 'The Virus', type: 'passive', quality: 1,
    desc: '接触中毒 · 速度+', color: '#4a6a3a',
    onPickup: p => { p.flags.touchPoison = true; p.stats.speed += 0.2; }
  },
  fire_mind: {
    name: 'Fire Mind', type: 'passive', quality: 1,
    desc: '燃烧眼泪', color: '#e07030',
    onPickup: p => { p.flags.burn = true; }
  },

  // ============ ACTIVE items ============
  d6: {
    name: 'The D6', type: 'active', quality: 3, charge: 6,
    desc: '重随当前房间道具', color: '#e0e0e0',
    use: (p, g) => { return g.rerollItems(); }
  },
  yum_heart: {
    name: 'Yum Heart', type: 'active', quality: 2, charge: 4,
    desc: '回复一颗红心', color: '#e05a5a',
    use: (p, g) => { if (p.hearts >= p.maxHearts * 2) return false; p.heal(2); Sound.pickup(); return true; }
  },
  book_of_belial: {
    name: 'Book of Belial', type: 'active', quality: 1, charge: 3,
    desc: '本房间伤害提升', color: '#7a2a2a',
    use: (p, g) => { p.tempBuffs.push({ stat: 'damage', amt: 2, time: 6 * 60 }); Sound.powerup(); return true; }
  },
  the_bible: {
    name: 'The Bible', type: 'active', quality: 1, charge: 4,
    desc: '短暂飞行', color: '#d0c080',
    use: (p, g) => { p.flightTimer = 8 * 60; Sound.powerup(); return true; }
  },
  lemon_mishap: {
    name: 'Lemon Mishap', type: 'active', quality: 1, charge: 2,
    desc: '喷洒伤害尿液', color: '#e0e050',
    use: (p, g) => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.spawnPlayerTear(p.x, p.y, Math.cos(a) * 5, Math.sin(a) * 5, p.getTearDamage(), { color: '#e0e050' });
      }
      Sound.splat(); return true;
    }
  },
  necronomicon: {
    name: 'Necronomicon', type: 'active', quality: 3, charge: 6,
    desc: '对全房敌人造成伤害', color: '#5a4a6a',
    use: (p, g) => {
      let hit = false;
      for (const e of g.room.enemies) { e.hurt(40); hit = true; }
      Sound.explode(); g.shake(10); return true;
    }
  },
  the_nail: {
    name: 'The Nail', type: 'active', quality: 2, charge: 6,
    desc: '本房间伤害与速度提升', color: '#8a8a8a',
    use: (p, g) => {
      p.tempBuffs.push({ stat: 'damage', amt: 1, time: 30 * 60 });
      p.tempBuffs.push({ stat: 'speed', amt: 0.28, time: 30 * 60 });
      p.flags.tempFlight = 30 * 60;
      Sound.powerup(); return true;
    }
  },
  mom_bra: {
    name: "Mom's Bra", type: 'active', quality: 1, charge: 4,
    desc: '定身全房敌人', color: '#d090a0',
    use: (p, g) => { for (const e of g.room.enemies) e.freeze = 3 * 60; Sound.powerup(); return true; }
  },
  kamikaze: {
    name: 'Kamikaze!', type: 'active', quality: 1, charge: 1,
    desc: '原地爆炸(会自伤)', color: '#e08030',
    use: (p, g) => { g.explode(p.x, p.y, 60, 40, true); return true; }
  },
  teleport: {
    name: 'Teleport!', type: 'active', quality: 1, charge: 6,
    desc: '随机传送', color: '#8a5ad0',
    use: (p, g) => { g.teleportRandom(); return true; }
  },
  forget_me_now: {
    name: 'Forget Me Now', type: 'active', quality: 3, charge: 6,
    desc: '重生本层', color: '#a05aa0',
    use: (p, g) => { g.regenerateFloor(); return true; }
  }
};

// item pools
const ITEM_POOLS = {
  treasure: ['sad_onion', 'the_inner_eye', 'spoon_bender', 'cricket_head', 'my_reflection',
    'number_one', 'blood_of_the_martyr', 'the_halo', 'mom_knife', 'polyphemus',
    'magic_mushroom', 'cricket_body', 'the_common_cold', 'ipecac', 'lump_of_coal',
    '20_20', 'cursed_eye', 'technology', 'soy_milk', '9_volt', 'spider_bite',
    'the_virus', 'fire_mind', 'brother_bobby', 'yum_heart', 'book_of_belial',
    'the_bible', 'the_nail', 'mom_bra', 'teleport', 'tammys_head'],
  boss: ['cricket_head', 'the_halo', 'polyphemus', 'magic_mushroom', 'sacred_heart',
    'blood_of_the_martyr', 'mom_knife', 'technology', 'the_inner_eye'],
  shop: ['sad_onion', 'yum_heart', 'the_bible', 'book_of_belial', '9_volt', 'lemon_mishap',
    'the_common_cold', 'number_one', 'spider_bite'],
  devil: ['cricket_head', 'sacred_heart', 'mom_knife', 'ipecac', 'polyphemus', 'necronomicon'],
  angel: ['sacred_heart', 'the_halo', 'the_bible'],
  secret: ['forget_me_now', 'kamikaze', 'teleport', 'the_nail']
};
