// ============================================================
// items.js — 物品注册与合成配方（融合MC资源+脱逃者配方逻辑）
// ============================================================
'use strict';

const Items = (() => {
  // 物品定义 {id, name, desc, contraband?, stackMax, weapon?, damage?, tool?, icon, price?}
  const defs = [
    { id: 'stick', name: '木棍', desc: '随处可见的木头棍子。', stackMax: 8, icon: 'stick', price: 3 },
    { id: 'plank', name: '木板', desc: '加工过的木板，合成常用。', stackMax: 8, icon: 'plank', price: 5 },
    { id: 'timber', name: '木方支撑', desc: '粗木方，用来支撑地道防止塌方。', stackMax: 4, icon: 'timber', price: 10 },
    { id: 'ironPiece', name: '铁片', desc: '生锈的铁片，加工可得铁锭。', stackMax: 8, icon: 'ironPiece', price: 6 },
    { id: 'ironIngot', name: '铁锭', desc: '坚固的铁块，高级工具原材料。', stackMax: 6, icon: 'ironIngot', price: 17 },
    { id: 'file', name: '锉刀', desc: '能磨尖或加工金属，也可做武器。(违禁品)', contraband: true, stackMax: 1, weapon: true, damage: 6, icon: 'file', price: 22 },
    { id: 'tape', name: '胶带', desc: '万能粘贴。', stackMax: 8, icon: 'tape', price: 6 },
    { id: 'paper', name: '纸', desc: '写笔记或贴海报用的。', stackMax: 8, icon: 'paper', price: 3 },
    { id: 'soap', name: '肥皂', desc: '监狱发的普通肥皂。', stackMax: 4, icon: 'soap', price: 3 },
    { id: 'sock', name: '袜子', desc: '把重东西塞进去就能变身闷棍。(违禁品)', contraband: true, stackMax: 1, icon: 'sock', price: 5 },
    { id: 'toothbrush', name: '牙刷', desc: '可以磨出一把利刃。', stackMax: 1, icon: 'toothbrush', price: 4 },
    { id: 'blade', name: '刀片', desc: '非常锋利。(违禁品)', contraband: true, stackMax: 3, icon: 'blade', price: 8 },
    { id: 'shiv', name: '自制匕首', desc: '牙刷绑刀片，原始但致命。(违禁品)', contraband: true, stackMax: 1, weapon: true, damage: 14, icon: 'shiv', price: 35 },
    { id: 'knife', name: '代用刀', desc: '金属锐物，攻击力可观。(违禁品)', contraband: true, stackMax: 1, weapon: true, damage: 20, icon: 'knife', price: 55 },
    { id: 'sockMace', name: '袜子槌', desc: '肥皂塞进袜子里打闷棍。(违禁品)', contraband: true, stackMax: 1, weapon: true, damage: 10, icon: 'sockMace', price: 28 },
    { id: 'shovelCrude', name: '粗制铲', desc: '勉强能挖地。(违禁品)', contraband: true, stackMax: 1, tool: 'shovelCrude', icon: 'shovelCrude', price: 30 },
    { id: 'shovel', name: '铁铲', desc: '结实耐用，挖地道专用。(违禁品)', contraband: true, stackMax: 1, tool: 'shovel', icon: 'shovel', price: 50 },
    { id: 'pickCrude', name: '粗制凿', desc: '能慢慢凿墙。(违禁品)', contraband: true, stackMax: 1, tool: 'pickCrude', icon: 'pickCrude', price: 20 },
    { id: 'pickaxe', name: '铁镐', desc: '凿穿混凝土墙的利器。(违禁品)', contraband: true, stackMax: 1, tool: 'pickaxe', icon: 'pickaxe', price: 45 },
    { id: 'cutters', name: '粗制剪钳', desc: '能勉强剪铁丝网。(违禁品)', contraband: true, stackMax: 1, tool: 'cutters', icon: 'cutters', price: 20 },
    { id: 'cuttersHD', name: '重型剪钳', desc: '轻松剪断铁丝网，越狱神器。(违禁品)', contraband: true, stackMax: 1, tool: 'cuttersHD', icon: 'cuttersHD', price: 60 },
    { id: 'wax', name: '蜡块', desc: '把钥匙按进去就能拓模。', stackMax: 3, icon: 'wax', price: 8 },
    { id: 'keyRed', name: '红钥匙', desc: '牢房区钥匙。', stackMax: 1, tool: 'keyRed', icon: 'keyRed', price: 0 },
    { id: 'keyYellow', name: '黄钥匙', desc: '职员区钥匙。', stackMax: 1, tool: 'keyYellow', icon: 'keyYellow', price: 0 },
    { id: 'keyGreen', name: '绿钥匙', desc: '大门钥匙。', stackMax: 1, tool: 'keyGreen', icon: 'keyGreen', price: 0 },
    { id: 'moldRed', name: '红钥匙蜡模', desc: '拓了红钥匙的蜡模。', stackMax: 1, icon: 'moldRed', price: 0 },
    { id: 'moldYellow', name: '黄钥匙蜡模', desc: '拓了黄钥匙的蜡模。', stackMax: 1, icon: 'moldYellow', price: 0 },
    { id: 'moldGreen', name: '绿钥匙蜡模', desc: '拓了绿钥匙的蜡模。', stackMax: 1, icon: 'moldGreen', price: 0 },
    { id: 'pkeyRed', name: '塑料红钥匙', desc: '蜡模复制品，用几次会断。(违禁品)', contraband: true, stackMax: 1, tool: 'keyRed', uses: 3, icon: 'pkeyRed', price: 0 },
    { id: 'pkeyYellow', name: '塑料黄钥匙', desc: '蜡模复制品。(违禁品)', contraband: true, stackMax: 1, tool: 'keyYellow', uses: 3, icon: 'pkeyYellow', price: 0 },
    { id: 'pkeyGreen', name: '塑料绿钥匙', desc: '蜡模复制品。(违禁品)', contraband: true, stackMax: 1, tool: 'keyGreen', uses: 3, icon: 'pkeyGreen', price: 0 },
    { id: 'comb', name: '梳子', desc: '塑料梳子，可融化成型。', stackMax: 1, icon: 'comb', price: 4 },
    { id: 'lighter', name: '打火机', desc: '点火用具。(违禁品)', contraband: true, stackMax: 1, icon: 'lighter', price: 15 },
    { id: 'moltenPlastic', name: '熔融塑料', desc: '趁热浇进蜡模。', stackMax: 1, contraband: true, icon: 'moltenPlastic', price: 0 },
    { id: 'poster', name: '海报', desc: '贴在墙上遮住凿开的洞。', stackMax: 2, icon: 'poster', price: 4 },
    { id: 'pillow', name: '枕头', desc: '牢房标配，做假人道具。', stackMax: 1, icon: 'pillow', price: 6 },
    { id: 'dummy', name: '床铺假人', desc: '放在床上骗过查房狱警。', stackMax: 1, icon: 'dummy', price: 0 },
    { id: 'uniformGuard', name: '狱警制服', desc: '穿上混进职员区。(违禁品)', contraband: true, stackMax: 1, icon: 'uniformGuard', price: 0 },
    { id: 'uniformInmate', name: '囚服', desc: '标准橙色囚服。', stackMax: 1, icon: 'uniformInmate', price: 0 },
    { id: 'foodTray', name: '餐盘', desc: '食堂标餐。', stackMax: 1, icon: 'foodTray', food: { hp: 5, stam: 15 }, price: 0 },
    { id: 'bread', name: '面包', desc: '充饥恢复体力。', stackMax: 5, icon: 'bread', food: { hp: 3, stam: 10 }, price: 5 },
    { id: 'apple', name: '苹果', desc: '一颗小红苹果。', stackMax: 5, icon: 'apple', food: { hp: 2, stam: 8 }, price: 4 },
    { id: 'energyDrink', name: '能量饮料', desc: '瞬间提神。', stackMax: 3, icon: 'energyDrink', food: { hp: 1, stam: 20 }, price: 8 },
    { id: 'coffee', name: '咖啡', desc: '热咖啡暖身恢复少量体力。', stackMax: 3, icon: 'coffee', food: { hp: 1, stam: 6 }, price: 4 },
    { id: 'bandage', name: '绷带', desc: '包扎伤口。', stackMax: 3, icon: 'bandage', food: { hp: 8, stam: 0 }, price: 8 },
    { id: 'flashlight', name: '手电筒', desc: '夜间照明。', stackMax: 1, icon: 'flashlight', price: 8 },
    { id: 'screwdriver', name: '螺丝刀', desc: '撬锁、拆通风口。', stackMax: 1, contraband: true, icon: 'screwdriver', price: 12 },
    { id: 'spoon', name: '汤匙', desc: '也许能用来挖点什么。', stackMax: 1, icon: 'spoon', price: 3 },
    { id: 'laundry', name: '脏囚服', desc: '拿去洗衣机洗。', stackMax: 1, icon: 'laundry', price: 0 },
    { id: 'laundryClean', name: '干净囚服', desc: '洗好熨好的，交差换钱。', stackMax: 1, icon: 'laundryClean', price: 0 },
    { id: 'trayDirty', name: '脏餐盘', desc: '吃完饭把盘子放回配餐台。', stackMax: 1, icon: 'trayDirty', price: 0 },
    { id: 'money', name: '现金', desc: '监狱硬通货。', stackMax: 99, icon: 'money', price: 0 },
  ];

  const byId = {};
  for (const d of defs) byId[d.id] = d;

  // 取定义，不存在则返回占位对象
  function get(id) { return byId[id] || { id, name: id, desc: '', stackMax: 1, icon: 'stick', price: 0 }; }

  // 合成配方 [[...input, output, count, intReq]]
  // 输入用 id 列表（无序组合），intReq 为所需智力等级
  const recipes = [
    // 基础工具
    [['toothbrush', 'blade'], 'shiv', 1, 0],
    [['sock', 'soap'], 'sockMace', 1, 0],
    [['stick', 'blade'], 'shiv', 1, 8],
    [['plank', 'file'], 'knife', 1, 14],
    [['stick', 'ironPiece'], 'pickCrude', 1, 0],
    [['plank', 'ironIngot'], 'pickaxe', 1, 22],
    [['stick', 'spoon'], 'shovelCrude', 1, 0],
    [['plank', 'ironIngot', 'tape'], 'shovel', 1, 22],
    [['plank', 'file', 'tape'], 'cutters', 1, 12],
    [['ironIngot', 'file', 'tape'], 'cuttersHD', 1, 30],
    [['screwdriver', 'blade'], 'knife', 1, 18],
    // 越狱辅助
    [['paper', 'tape'], 'poster', 1, 0],
    [['plank', 'plank', 'tape'], 'timber', 2, 8],
    [['pillow', 'sock'], 'dummy', 1, 0],
    [['wax', 'keyRed'], 'moldRed', 1, 0],
    [['wax', 'keyYellow'], 'moldYellow', 1, 0],
    [['wax', 'keyGreen'], 'moldGreen', 1, 0],
    [['comb', 'lighter'], 'moltenPlastic', 1, 6],
    [['moltenPlastic', 'moldRed'], 'pkeyRed', 1, 10],
    [['moltenPlastic', 'moldYellow'], 'pkeyYellow', 1, 10],
    [['moltenPlastic', 'moldGreen'], 'pkeyGreen', 1, 10],
    // 材料转换
    [['ironPiece', 'ironPiece'], 'ironIngot', 1, 10],
    [['stick', 'stick', 'stick'], 'plank', 1, 6],
    [['plank', 'plank'], 'stick', 4, 0],
    // 恢复
    [['paper', 'tape'], 'bandage', 1, 8],
    // 附加：烛台 -> 蜡
    [['stick', 'soap'], 'wax', 1, 6],
  ];

  const recipeList = recipes.map(([inputs, output, count, intReq], idx) => ({
    id: idx, inputs: [...inputs].sort(), output, count, intReq
  }));

  // 狱友商店池
  const shopPool = [
    { id: 'stick', priceRandom: [2, 4] }, { id: 'plank', priceRandom: [4, 7] },
    { id: 'ironPiece', priceRandom: [5, 9] }, { id: 'tape', priceRandom: [5, 8] },
    { id: 'soap', priceRandom: [2, 4] }, { id: 'sock', priceRandom: [4, 7] },
    { id: 'toothbrush', priceRandom: [3, 5] }, { id: 'blade', priceRandom: [6, 12] },
    { id: 'file', priceRandom: [18, 30] }, { id: 'wax', priceRandom: [6, 12] },
    { id: 'comb', priceRandom: [3, 6] }, { id: 'lighter', priceRandom: [12, 20] },
    { id: 'paper', priceRandom: [2, 5] }, { id: 'pillow', priceRandom: [5, 8] },
    { id: 'bread', priceRandom: [4, 7] }, { id: 'apple', priceRandom: [3, 6] },
    { id: 'energyDrink', priceRandom: [7, 12] }, { id: 'screwdriver', priceRandom: [10, 16] },
    { id: 'spoon', priceRandom: [2, 4] },
  ];

  return { get, recipes: recipeList, shopPool, byId };
})();
