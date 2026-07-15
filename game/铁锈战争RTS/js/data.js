/* ============================================================
   data.js — 单位/建筑/武器 配置 (还原铁锈战争风格)
   全局对象: DATA
   ============================================================ */
(function () {
  "use strict";

  // 护甲: 实际伤害 = max(damage*0.12, damage - armor)
  // 移动类型: land / air / water / hover
  // weapon: { name, damage, range, reload(帧), speed(px/帧), splash, targetsLand, targetsAir,
  //           shots, spread, proj }

  const UNITS = {
    /* ---------------- 陆军 ---------------- */
    builder: {
      name: "工程师", icon: "🔧", cat: "unit", hotkey: "E",
      hp: 130, armor: 0, speed: 1.35, radius: 9, sight: 200,
      cost: 60, buildTime: 300, move: "land", shape: "builder",
      isBuilder: true, buildRange: 130,
      desc: "建造与修复各类建筑。",
    },
    tank: {
      name: "坦克", icon: "🛡", cat: "unit", hotkey: "T",
      hp: 360, armor: 3, speed: 1.15, radius: 12, sight: 240,
      cost: 130, buildTime: 360, move: "land", shape: "tank",
      turret: true,
      weapon: { name: "加农炮", damage: 42, range: 210, reload: 55, speed: 7,
        splash: 0, targetsLand: true, targetsAir: false, shots: 1, spread: 0.02, proj: "shell" },
      desc: "通用主战坦克，坚固均衡。",
    },
    heavyTank: {
      name: "重型坦克", icon: "⚙", cat: "unit", hotkey: "H",
      hp: 950, armor: 7, speed: 0.8, radius: 16, sight: 260,
      cost: 350, buildTime: 720, move: "land", shape: "heavy",
      turret: true,
      weapon: { name: "双管重炮", damage: 60, range: 235, reload: 42, speed: 7.5,
        splash: 22, targetsLand: true, targetsAir: false, shots: 2, spread: 0.05, proj: "shell" },
      desc: "重甲双炮，攻坚核心。",
    },
    artillery: {
      name: "火炮", icon: "💥", cat: "unit", hotkey: "R",
      hp: 210, armor: 1, speed: 0.85, radius: 12, sight: 300,
      cost: 220, buildTime: 540, move: "land", shape: "arty",
      turret: true, minRange: 120,
      weapon: { name: "榴弹炮", damage: 85, range: 420, reload: 130, speed: 4.6,
        splash: 55, targetsLand: true, targetsAir: false, shots: 1, spread: 0.12, proj: "arc" },
      desc: "超远程范围杀伤，惧近战。",
    },
    antiair: {
      name: "防空车", icon: "🚀", cat: "unit", hotkey: "K",
      hp: 240, armor: 2, speed: 1.25, radius: 11, sight: 300,
      cost: 150, buildTime: 400, move: "land", shape: "aa",
      turret: true,
      weapon: { name: "防空导弹", damage: 30, range: 300, reload: 30, speed: 9,
        splash: 12, targetsLand: false, targetsAir: true, shots: 2, spread: 0.04, proj: "missile" },
      desc: "专职对空，无法攻击地面。",
    },
    /* ---------------- 空军 ---------------- */
    heli: {
      name: "武装直升机", icon: "🚁", cat: "unit", hotkey: "V",
      hp: 320, armor: 2, speed: 1.9, radius: 12, sight: 300, altitude: 60,
      cost: 240, buildTime: 520, move: "air", shape: "heli", turret: true,
      weapon: { name: "机炮/导弹", damage: 26, range: 230, reload: 14, speed: 10,
        splash: 6, targetsLand: true, targetsAir: true, shots: 1, spread: 0.03, proj: "bullet" },
      desc: "灵活多用途，可对地对空。",
    },
    bomber: {
      name: "轰炸机", icon: "✈", cat: "unit", hotkey: "B",
      hp: 380, armor: 3, speed: 2.9, radius: 14, sight: 320, altitude: 90,
      cost: 320, buildTime: 640, move: "air", shape: "bomber",
      weapon: { name: "航空炸弹", damage: 140, range: 90, reload: 150, speed: 6,
        splash: 70, targetsLand: true, targetsAir: false, shots: 1, spread: 0.1, proj: "bomb" },
      desc: "高速投弹，大范围爆炸。",
    },
    /* ---------------- 海军 ---------------- */
    gunboat: {
      name: "炮艇", icon: "🚤", cat: "unit", hotkey: "G",
      hp: 560, armor: 4, speed: 1.1, radius: 15, sight: 300,
      cost: 260, buildTime: 560, move: "water", shape: "gunboat", turret: true,
      weapon: { name: "舰炮", damage: 55, range: 260, reload: 50, speed: 7,
        splash: 14, targetsLand: true, targetsAir: true, shots: 2, spread: 0.05, proj: "shell" },
      desc: "海上多面手，对海陆空。",
    },
    battleship: {
      name: "战列舰", icon: "🛳", cat: "unit", hotkey: "N",
      hp: 1800, armor: 9, speed: 0.7, radius: 22, sight: 380,
      cost: 700, buildTime: 1200, move: "water", shape: "battleship", turret: true,
      weapon: { name: "主炮群", damage: 110, range: 480, reload: 90, speed: 6,
        splash: 60, targetsLand: true, targetsAir: false, shots: 3, spread: 0.06, proj: "arc" },
      desc: "海上霸主，远程重炮。",
    },
    /* ---------------- 实验单位 ---------------- */
    titan: {
      name: "泰坦机甲", icon: "🤖", cat: "unit", hotkey: "T",
      hp: 5000, armor: 14, speed: 0.62, radius: 26, sight: 340, big: true,
      cost: 2200, buildTime: 2400, move: "land", shape: "titan", turret: true,
      weapon: { name: "等离子巨炮", damage: 180, range: 320, reload: 40, speed: 8,
        splash: 45, targetsLand: true, targetsAir: true, shots: 2, spread: 0.03, proj: "plasma" },
      desc: "毁天灭地的实验兵器。",
    },
  };

  const BUILDINGS = {
    commandCenter: {
      name: "指挥中心", icon: "🏰", cat: "building", hotkey: "C",
      hp: 3200, armor: 6, w: 3, h: 3, sight: 320,
      cost: 800, buildTime: 900, isCore: true,
      produces: ["builder"], color: "#5a7d8c",
      desc: "基地核心，生产工程师。",
    },
    factory: {
      name: "陆军工厂", icon: "🏭", cat: "building", hotkey: "F",
      hp: 1600, armor: 4, w: 3, h: 2, sight: 240,
      cost: 320, buildTime: 600,
      produces: ["tank", "heavyTank", "artillery", "antiair"], color: "#6b7a52",
      desc: "生产地面作战载具。",
    },
    airfactory: {
      name: "空军工厂", icon: "🛩", cat: "building", hotkey: "Y",
      hp: 1300, armor: 3, w: 3, h: 2, sight: 240,
      cost: 400, buildTime: 700,
      produces: ["heli", "bomber"], color: "#527a7a",
      desc: "生产直升机与轰炸机。",
    },
    seafactory: {
      name: "海军工厂", icon: "⚓", cat: "building", hotkey: "U",
      hp: 1500, armor: 4, w: 3, h: 3, sight: 240, onWater: true,
      cost: 420, buildTime: 720,
      produces: ["gunboat", "battleship"], color: "#3f6285",
      desc: "须建于水面，生产舰船。",
    },
    extractor: {
      name: "采矿厂", icon: "⛏", cat: "building", hotkey: "X",
      hp: 450, armor: 2, w: 2, h: 2, sight: 180,
      cost: 120, buildTime: 300, onOre: true, income: 12,
      color: "#a5893f",
      desc: "须建在矿点上，持续产出金币。",
    },
    turret: {
      name: "加农炮塔", icon: "🎯", cat: "building", hotkey: "Q",
      hp: 750, armor: 5, w: 2, h: 2, sight: 300, turret: true,
      cost: 180, buildTime: 360,
      weapon: { name: "防御炮", damage: 55, range: 300, reload: 45, speed: 8,
        splash: 12, targetsLand: true, targetsAir: false, shots: 1, spread: 0.02, proj: "shell" },
      color: "#7a5252",
      desc: "对地防御工事。",
    },
    aaturret: {
      name: "防空炮塔", icon: "📡", cat: "building", hotkey: "Z",
      hp: 550, armor: 3, w: 2, h: 2, sight: 320, turret: true,
      cost: 160, buildTime: 340,
      weapon: { name: "高射炮", damage: 34, range: 330, reload: 22, speed: 10,
        splash: 14, targetsLand: false, targetsAir: true, shots: 2, spread: 0.03, proj: "missile" },
      color: "#52667a",
      desc: "对空防御工事。",
    },
    wall: {
      name: "城墙", icon: "🧱", cat: "building", hotkey: "B",
      hp: 2000, armor: 12, w: 1, h: 1, sight: 60,
      cost: 25, buildTime: 90, color: "#6b6b6b",
      desc: "廉价高血量障碍物。",
    },
    lab: {
      name: "实验工厂", icon: "🔬", cat: "building", hotkey: "L",
      hp: 3000, armor: 6, w: 4, h: 4, sight: 260,
      cost: 900, buildTime: 1200,
      produces: ["titan"], color: "#6a4f8c",
      desc: "生产终极兵器泰坦机甲。",
    },
  };

  const BUILDER_MENU = ["extractor", "factory", "airfactory", "seafactory",
    "turret", "aaturret", "wall", "lab", "commandCenter"];

  window.DATA = {
    UNITS, BUILDINGS, BUILDER_MENU,
    all: function (id) { return UNITS[id] || BUILDINGS[id]; },
    isUnit: function (id) { return !!UNITS[id]; },
    isBuilding: function (id) { return !!BUILDINGS[id]; },
  };
})();
