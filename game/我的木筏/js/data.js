/* ===== 物品 / 配方 / 建造部件 数据 ===== */
(function () {
  'use strict';

  // stack: 最大堆叠; food/water: 恢复量; tool: 工具类型; durability: 耐久
  const ITEMS = {
    plank:        { name: '木板', icon: 'plank', stack: 64, desc: '基础建材，从海上漂浮物或原木获得。' },
    plastic:      { name: '塑料', icon: 'plastic', stack: 64, desc: '轻便防水，扩建木筏地基必备。' },
    palmLeaf:     { name: '棕榈叶', icon: 'palmLeaf', stack: 64, desc: '可以编成绳子，或铺成屋顶。' },
    scrap:        { name: '废金属', icon: 'scrap', stack: 64, desc: '海上打捞的金属碎片，可熔炼成锭。' },
    rope:         { name: '绳子', icon: 'rope', stack: 64, desc: '用棕榈叶搓成，几乎做什么都要用。' },
    nail:         { name: '钉子', icon: 'nail', stack: 64, desc: '固定结构，由木板削制。' },
    log:          { name: '棕榈原木', icon: 'logItem', stack: 64, desc: '岛上砍伐的原木，可加工成木板。' },
    stone:        { name: '石头', icon: 'stoneItem', stack: 64, desc: '在岛屿上捡到的石块。' },
    ingot:        { name: '金属锭', icon: 'ingot', stack: 64, desc: '熔炉炼制的金属锭，用于高级工具。' },
    coconut:      { name: '椰子', icon: 'coconut', stack: 16, food: 2, water: 3, desc: '喝了解渴又充饥。右键食用。' },
    potato:       { name: '马铃薯', icon: 'potato', stack: 16, food: 2, desc: '生吃不太好吃，烤一烤更棒。' },
    potatoCooked: { name: '烤马铃薯', icon: 'potatoCooked', stack: 16, food: 5, desc: '热乎乎的烤马铃薯。' },
    fishRaw:      { name: '生鱼', icon: 'fishRaw', stack: 16, food: 1, desc: '生吃只能垫垫肚子，放上烤架吧。' },
    fishCooked:   { name: '烤鱼', icon: 'fishCooked', stack: 16, food: 6, desc: '外焦里嫩的烤鱼。' },
    sharkMeat:    { name: '生鲨鱼肉', icon: 'sharkMeatRaw', stack: 16, food: 2, desc: '击退鲨鱼的战利品。' },
    sharkCooked:  { name: '烤鲨鱼肉', icon: 'sharkMeatCooked', stack: 16, food: 8, desc: '海上硬汉的大餐。' },
    cupEmpty:     { name: '塑料杯', icon: 'cupEmpty', stack: 1, desc: '右键对着海水舀一杯盐水。' },
    cupSalt:      { name: '盐水杯', icon: 'cupSalt', stack: 1, desc: '不能直接喝！放进净水器提纯。' },
    cupFresh:     { name: '净水杯', icon: 'cupFresh', stack: 1, water: 6, desc: '清凉解渴的淡水。右键饮用。' },

    hook:         { name: '塑料钩爪', icon: 'hook', stack: 1, tool: 'hook', durability: 60, power: 1, desc: '左键投掷，收集海上漂浮物。' },
    scrapHook:    { name: '废铁钩爪', icon: 'scrapHook', stack: 1, tool: 'hook', durability: 150, power: 1.6, desc: '更结实、收线更快的钩爪。' },
    hammer:       { name: '建造锤', icon: 'hammer', stack: 1, tool: 'hammer', durability: 90, desc: '手持后可扩建木筏，按 R 切换部件。' },
    spearWood:    { name: '木矛', icon: 'spearWood', stack: 1, tool: 'spear', durability: 40, damage: 2, desc: '左键刺击，赶走讨厌的鲨鱼。' },
    spearMetal:   { name: '金属矛', icon: 'spearMetal', stack: 1, tool: 'spear', durability: 100, damage: 4, desc: '锋利的金属矛头，鲨鱼杀手。' },
    axe:          { name: '斧头', icon: 'axe', stack: 1, tool: 'axe', durability: 60, damage: 2, desc: '砍伐岛上的棕榈树获取原木。' },
    rod:          { name: '钓竿', icon: 'rod', stack: 1, tool: 'rod', durability: 50, desc: '左键甩竿，鱼咬钩时再点一次。' },

    purifier:     { name: '简易净水器', icon: 'purifier', stack: 4, place: 'purifier', desc: '放在木筏上，把盐水晒成淡水。' },
    grill:        { name: '简易烤架', icon: 'grill', stack: 4, place: 'grill', desc: '放在木筏上，烤熟食物。' },
    furnace:      { name: '熔炉', icon: 'furnaceItem', stack: 4, place: 'furnace', desc: '烧炼废金属，产出金属锭。' },
    bed:          { name: '床', icon: 'bed', stack: 1, place: 'bed', desc: '夜晚右键入睡，一觉到天亮。' },
    torch:        { name: '火把', icon: 'torch', stack: 16, place: 'torch', desc: '照亮夜晚的木筏。' },
    anchor:       { name: '抛锚', icon: 'anchor', stack: 1, place: 'anchor', desc: '放置后可停住木筏，方便探索岛屿。' }
  };

  /* 合成配方：cat 分类 tools/materials/equipment/food */
  const RECIPES = [
    { id: 'plank4',    out: 'plank', num: 4, cat: 'materials', cost: { log: 1 } },
    { id: 'rope',      out: 'rope', num: 1, cat: 'materials', cost: { palmLeaf: 2 } },
    { id: 'nail',      out: 'nail', num: 2, cat: 'materials', cost: { plank: 1 } },
    { id: 'cupEmpty',  out: 'cupEmpty', num: 1, cat: 'materials', cost: { plastic: 2 } },

    { id: 'hammer',    out: 'hammer', num: 1, cat: 'tools', cost: { plank: 4, rope: 2 } },
    { id: 'spearWood', out: 'spearWood', num: 1, cat: 'tools', cost: { plank: 3, rope: 2 } },
    { id: 'spearMetal',out: 'spearMetal', num: 1, cat: 'tools', cost: { plank: 2, ingot: 2, rope: 1 } },
    { id: 'axe',       out: 'axe', num: 1, cat: 'tools', cost: { plank: 2, scrap: 1, rope: 1 } },
    { id: 'rod',       out: 'rod', num: 1, cat: 'tools', cost: { plank: 3, rope: 2 } },
    { id: 'scrapHook', out: 'scrapHook', num: 1, cat: 'tools', cost: { scrap: 2, rope: 1, plank: 1 } },

    { id: 'purifier',  out: 'purifier', num: 1, cat: 'equipment', cost: { plank: 2, plastic: 2, palmLeaf: 2 } },
    { id: 'grill',     out: 'grill', num: 1, cat: 'equipment', cost: { plank: 4, rope: 1, nail: 2 } },
    { id: 'furnace',   out: 'furnace', num: 1, cat: 'equipment', cost: { stone: 6, plank: 2 } },
    { id: 'torch',     out: 'torch', num: 2, cat: 'equipment', cost: { plank: 1, palmLeaf: 1 } },
    { id: 'bed',       out: 'bed', num: 1, cat: 'equipment', cost: { plank: 4, palmLeaf: 4, rope: 2 } },
    { id: 'anchor',    out: 'anchor', num: 1, cat: 'equipment', cost: { scrap: 4, rope: 2, plank: 2 } }
  ];

  const RECIPE_CATS = [
    { id: 'materials', name: '材料' },
    { id: 'tools', name: '工具' },
    { id: 'equipment', name: '设备' }
  ];

  /* 建造锤部件 */
  const BUILD_PIECES = [
    { id: 'foundation', name: '木筏地基', cost: { plank: 2, plastic: 2 }, icon: 'planksOld' },
    { id: 'floor',      name: '二层地板', cost: { plank: 3 }, icon: 'planks' },
    { id: 'wall',       name: '木墙', cost: { plank: 3 }, icon: 'planks' },
    { id: 'wallThatch', name: '棕榈墙', cost: { palmLeaf: 4, plank: 1 }, icon: 'thatch' },
    { id: 'pillar',     name: '支柱', cost: { plank: 2 }, icon: 'log' },
    { id: 'stairs',     name: '楼梯', cost: { plank: 4 }, icon: 'planks' }
  ];

  /* 漂浮物掉落表 */
  const FLOTSAM_TYPES = [
    { item: 'plank', weight: 34, color: '#8f7248', shape: 'plank' },
    { item: 'plastic', weight: 26, color: '#dbe6ee', shape: 'plastic' },
    { item: 'palmLeaf', weight: 20, color: '#3e7a1f', shape: 'leaf' },
    { item: 'scrap', weight: 12, color: '#9a8f85', shape: 'scrap' },
    { item: 'barrel', weight: 8, color: '#7a5c34', shape: 'barrel' }
  ];

  /* 木桶战利品 */
  const BARREL_LOOT = [
    { item: 'plank', min: 1, max: 3, weight: 20 },
    { item: 'plastic', min: 1, max: 3, weight: 18 },
    { item: 'palmLeaf', min: 1, max: 3, weight: 16 },
    { item: 'scrap', min: 1, max: 2, weight: 14 },
    { item: 'potato', min: 1, max: 2, weight: 12 },
    { item: 'rope', min: 1, max: 2, weight: 10 },
    { item: 'coconut', min: 1, max: 1, weight: 6 },
    { item: 'ingot', min: 1, max: 1, weight: 4 }
  ];

  function pickWeighted(list) {
    let total = 0;
    for (const e of list) total += e.weight;
    let r = Math.random() * total;
    for (const e of list) { r -= e.weight; if (r <= 0) return e; }
    return list[0];
  }

  window.GameData = { ITEMS, RECIPES, RECIPE_CATS, BUILD_PIECES, FLOTSAM_TYPES, BARREL_LOOT, pickWeighted };
})();
