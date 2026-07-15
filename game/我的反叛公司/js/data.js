/* ==========================================================
   data.js —— 物品 / 配方 / 法案 / 事件 / 文案（全部原创文案）
   ========================================================== */
"use strict";

/* ---------- 物品定义 ---------- */
const ITEMS = {
  wood:      { name: "木材",   icon: "wood",      desc: "基础建材。庇护所的一切都从一根木头开始。" },
  stone:     { name: "石料",   icon: "stoneI",    desc: "沉重但可靠，用来搭炉灶和工事。" },
  iron:      { name: "铁锭",   icon: "iron",      desc: "稀有金属。武器与机械的核心。" },
  cloth:     { name: "布料",   icon: "cloth",     desc: "能做绷带，也能让床更舒服。" },
  herb:      { name: "草药",   icon: "herb",      desc: "山里采的药草，处理伤口的土办法。" },
  rawfood:   { name: "生食",   icon: "rawfood",   desc: "生肉与野菜。直接吃会闹肚子（心情-）。" },
  meal:      { name: "熟食",   icon: "meal",      desc: "热腾腾的一餐，能填饱肚子还能暖人心。" },
  water:     { name: "净水",   icon: "waterI",    desc: "干净的饮用水，做饭和制药都需要。" },
  medicine:  { name: "药品",   icon: "medicine",  desc: "正经药物，治病救人的硬通货。" },
  bandage:   { name: "绷带",   icon: "bandage",   desc: "处理外伤，止血包扎。" },
  gunpowder: { name: "火药",   icon: "gunpowder", desc: "从废墟里搜出来的危险玩意儿。" },
  intel:     { name: "情报",   icon: "intel",     desc: "居民的口信、叛军的动向……知己知彼。" },
};

/* ---------- 合成配方 ---------- */
const RECIPES = [
  { id: "meal",     name: "烹饪熟食",   out: { meal: 2 },     inp: { rawfood: 2, water: 1 }, need: "stove",
    desc: "在炉灶上做两份热饭。有厨师帮忙不浪费食材。" },
  { id: "bandage",  name: "制作绷带",   out: { bandage: 1 },  inp: { cloth: 2, herb: 1 },    need: null,
    desc: "撕开布条，敷上碾碎的草药。" },
  { id: "medicine", name: "调制药品",   out: { medicine: 1 }, inp: { herb: 2, water: 1 },    need: "garden",
    desc: "在药草台上提炼正经药物。" },
  { id: "tnt",      name: "捆扎 TNT",   out: {},              inp: { gunpowder: 3, wood: 1 }, need: "bench2",
    desc: "为空袭多备一发 TNT（空袭次数 +1）。", special: "tnt" },
  { id: "sword",    name: "锻造铁剑",   out: {},              inp: { iron: 2, wood: 1 },     need: "bench2",
    desc: "送往前线：所有卫队战力 +15%（最多叠 4 次）。", special: "sword" },
  { id: "carepack", name: "打包物资包", out: {},              inp: { meal: 3, medicine: 1 }, need: null,
    desc: "打包一份人道物资，可在区域面板捐赠（也会立刻可用）。", special: "carepack" },
  { id: "intelmap", name: "整理情报网", out: {},              inp: { intel: 3 },             need: "radio",
    desc: "把零散情报钉在地图上：永久看穿所有区域叛军兵力。", special: "intelmap" },
];

/* ---------- 庇护所设施 ---------- */
const BUILDINGS = [
  { id: "bench2",  name: "强化工作台", icon: "bench",  cost: { wood: 6, stone: 2 },
    desc: "解锁高级配方：TNT、铁剑。" },
  { id: "stove",   name: "石砌炉灶",   icon: "stove",  cost: { stone: 6, iron: 1 },
    desc: "能做熟食。热汤是庇护所的灵魂。" },
  { id: "beds",    name: "像样的床",   icon: "bed",    cost: { wood: 6, cloth: 2 },
    desc: "睡眠质量大增：休息恢复疲劳 +50%。" },
  { id: "rain",    name: "雨水收集器", icon: "rain",   cost: { wood: 4, iron: 1 },
    desc: "每天自动收集 2 份净水。" },
  { id: "garden",  name: "药草园",     icon: "garden", cost: { wood: 3, herb: 2 },
    desc: "每 2 天产出 1 份草药，并解锁药品调制。" },
  { id: "radio",   name: "无线电台",   icon: "radio",  cost: { iron: 3, intel: 1 },
    desc: "全员心情每日 +3，还能整理情报网。" },
  { id: "door",    name: "加固大门",   icon: "door",   cost: { wood: 8, iron: 2 },
    desc: "夜袭时损失大幅减少。" },
];

/* ---------- 法案（三系）---------- */
const INITIATIVES = [
  /* 民生 */
  { id: "water",    br: "civil", name: "净水供应",   icon: "waterI",  cost: 8,
    desc: "打井修渠。稳定速度 +25%，声望 +3。", fx: { stabMul: .25, rep: 3 } },
  { id: "food",     br: "civil", name: "食品配给",   icon: "meal",    cost: 10,
    desc: "面包与汤。稳定速度 +25%，声望 +4。", fx: { stabMul: .25, rep: 4 } },
  { id: "clinic",   br: "civil", name: "乡村诊所",   icon: "medicine",cost: 14, req: "water",
    desc: "巡回医生。稳定速度 +30%，声望 +4，庇护所每 3 天获得 1 药品。", fx: { stabMul: .3, rep: 4, clinic: 1 } },
  { id: "school",   br: "civil", name: "方块学校",   icon: "book",    cost: 16, req: "food",
    desc: "孩子们回到课堂。稳定速度 +30%，声望 +5。", fx: { stabMul: .3, rep: 5 } },
  { id: "market",   br: "civil", name: "绿宝石集市", icon: "emerald", cost: 14,
    desc: "重开贸易。每日收入 +4。", fx: { income: 4 } },
  { id: "jobs",     br: "civil", name: "以工代赈",   icon: "hammer",  cost: 18, req: "market",
    desc: "雇佣居民重建。每日收入 +3，稳定速度 +20%。", fx: { income: 3, stabMul: .2 } },

  /* 政务 */
  { id: "recon",    br: "gov", name: "侦察网络",   icon: "intel",    cost: 10,
    desc: "村民线人网。看穿所有区域的叛军兵力。", fx: { intel: 1 } },
  { id: "audit",    br: "gov", name: "反腐审计",   icon: "coinBag",  cost: 12,
    desc: "清查账目。物价指数立即 -20%，之后涨价减半。", fx: { audit: 1 } },
  { id: "radio_st", br: "gov", name: "广播电台",   icon: "radio",    cost: 12,
    desc: "每天播报重建成果。声望每日 +0.4。", fx: { repDay: .4 } },
  { id: "border",   br: "gov", name: "边境哨所",   icon: "flagGreen",cost: 15, req: "recon",
    desc: "卡住山口。叛军增援与蔓延速度 -40%。", fx: { spreadCut: .4 } },
  { id: "talks1",   br: "gov", name: "初步谈判",   icon: "villager", cost: 14, req: "recon",
    desc: "递出橄榄枝。开启和平进程（1/3）。", fx: { peace: 1 } },
  { id: "talks2",   br: "gov", name: "停火协议",   icon: "villager", cost: 18, req: "talks1",
    desc: "叛军攻击性 -50%。和平进程（2/3）。", fx: { peace: 1, calm: .5 } },
  { id: "talks3",   br: "gov", name: "和解大会",   icon: "villager", cost: 24, req: "talks2",
    desc: "当叛军总兵力低于 25 时，达成永久和平（胜利）。", fx: { peace: 1 } },

  /* 军事 */
  { id: "militia",  br: "mil", name: "村民自卫队", icon: "soldier",  cost: 10,
    desc: "发木剑、修了望塔。区域被袭击的损失 -30%。", fx: { defense: .3 } },
  { id: "golem1",   br: "mil", name: "铁傀儡工坊", icon: "golem",    cost: 12,
    desc: "解锁部署铁傀儡卫队（上限 3 支）。", fx: { golemCap: 3 } },
  { id: "golem2",   br: "mil", name: "傀儡军团",   icon: "golem",    cost: 18, req: "golem1",
    desc: "卫队上限 +2，战力 +20%。", fx: { golemCap: 2, milMul: .2 } },
  { id: "watch",    br: "mil", name: "了望塔网",   icon: "flagRed",  cost: 12, req: "militia",
    desc: "卫队战力 +25%，叛军蔓延 -20%。", fx: { milMul: .25, spreadCut: .2 } },
  { id: "tntops",   br: "mil", name: "TNT 空袭队", icon: "tnt",      cost: 16,
    desc: "解锁 TNT 空袭（初始 2 发）。杀伤大量叛军，但可能误伤平民。", fx: { tnt: 2 } },
  { id: "fort",     br: "mil", name: "要塞工事",   icon: "shield",   cost: 20, req: "golem1",
    desc: "已稳定区域几乎不会失守（被袭击损失 -60%）。", fx: { defense: .6 } },
];

/* ---------- 区域名字 ---------- */
const ZONE_NAMES = [
  "桦林谷", "圆石镇", "沙砾滩", "云杉岭", "河湾村",
  "赤岩坡", "翠竹坳", "老矿区", "风车原", "灯芯港",
  "蘑菇洼", "霜落坡",
];

const TERRAINS = {
  plains:   { name: "平原", tile: "grass",  loot: { rawfood: 3, wood: 2, herb: 1 } },
  forest:   { name: "森林", tile: "grass2", loot: { wood: 4, herb: 2, rawfood: 1 } },
  desert:   { name: "沙漠", tile: "sand",   loot: { gunpowder: 2, cloth: 1, intel: 1 } },
  mountain: { name: "山地", tile: "stone",  loot: { stone: 4, iron: 2 } },
  city:     { name: "城镇", tile: "ruin",   loot: { cloth: 2, iron: 1, medicine: 1, intel: 2, gunpowder: 1 } },
};

/* ---------- 幸存者 ---------- */
const SURVIVOR_DEFS = [
  { id: 0, name: "阿石", face: "face0", trait: "前矿工",
    traitDesc: "搜刮时额外带回 1 份石料或铁锭。",
    bio: "塌方那天他挖了一夜，把三个人挖了出来。" },
  { id: 1, name: "麦琪", face: "face1", trait: "好厨娘",
    traitDesc: "做饭时食材消耗减少，心情惩罚更少。",
    bio: "她说：只要炉子还热着，家就没散。" },
  { id: 2, name: "老周", face: "face2", trait: "老军医",
    traitDesc: "担任医疗时治疗效果翻倍。",
    bio: "药箱上的红十字被磨掉了一半，手却稳得很。" },
  { id: 3, name: "小蕾", face: "face3", trait: "飞毛腿",
    traitDesc: "搜刮遇险概率更低，还能多带一件战利品。",
    bio: "整个行省的小路，闭着眼她都认得。" },
];

const JOBS = {
  rest:  { name: "休息",  desc: "恢复疲劳与少量健康。" },
  cook:  { name: "做饭",  desc: "开饭时优先做熟食，减少浪费。" },
  craft: { name: "制作",  desc: "合成时偶尔返还材料。" },
  guard: { name: "看守",  desc: "夜袭时保护物资与同伴。" },
  medic: { name: "医疗",  desc: "为伤病员治疗（消耗绷带/药品更有效）。" },
};

/* ---------- 搜刮事件（道德抉择）---------- */
const SCAV_EVENTS = [
  {
    id: "oldcouple",
    text: "废墟深处透出烛光。一对老夫妇守着半柜罐头，老人颤抖着说：\u201c孩子，都拿去吧，别伤害我们。\u201d",
    icon: "villager",
    choices: [
      { t: "什么都不拿，留下一份绷带", fx: { mood: +12, rep: +3, lose: { bandage: 1 } },
        r: "老人抓着你的手不肯松开。回去的路上，月亮好像也亮了一些。" },
      { t: "只拿一半", fx: { mood: -4, loot: { rawfood: 2, water: 1 } },
        r: "你避开老人的眼睛，拿了些吃的。谁都没说话。" },
      { t: "全部搜走", fx: { mood: -18, rep: -4, loot: { rawfood: 4, water: 2, medicine: 1 } },
        r: "背包沉甸甸的，心更沉。那晚的烛光在梦里一直亮着。" },
    ],
  },
  {
    id: "wounded",
    text: "一名陌生人倒在路边，腿上的伤口已经发黑。他望着你，没有力气说话。",
    icon: "skull",
    choices: [
      { t: "用绷带救他（需绷带×1）", need: { bandage: 1 }, fx: { mood: +10, rep: +5, lose: { bandage: 1 } },
        r: "几天后，一篮子鸡蛋放在了庇护所门口，没有署名。（声望+）" },
      { t: "无能为力，继续赶路", fx: { mood: -10 },
        r: "你走出很远还能感觉到那道目光。夜里没人说话。" },
    ],
  },
  {
    id: "cache",
    text: "你在地板下摸到一个上锁的木箱，锁已经锈了。附近似乎有脚步声。",
    icon: "wood",
    choices: [
      { t: "砸开拿走", fx: { loot: { iron: 2, gunpowder: 2, cloth: 1 }, danger: .25 },
        r: "锁砸开的声音在夜里传得很远……你抱起东西狂奔。" },
      { t: "太冒险，撤退", fx: { mood: +2 },
        r: "安全第一。你悄悄退了出去。" },
    ],
  },
  {
    id: "deal",
    text: "一个戴兜帽的商人拦住你：\u201c绿宝石换药，童叟无欺。\u201d他背包上别着叛军的徽记。",
    icon: "mask",
    choices: [
      { t: "交易（绿宝石-6，药品+2）", needEm: 6, fx: { em: -6, loot: { medicine: 2 } },
        r: "买卖是买卖。他消失在夜色里。" },
      { t: "扭头就走", fx: {},
        r: "不跟叛军的人打交道。他在你身后嗤笑了一声。" },
      { t: "告发他的行踪（情报+2）", fx: { loot: { intel: 2 }, mood: -5 },
        r: "你记下了他的路线。做告密者的滋味不太好受。" },
    ],
  },
  {
    id: "child",
    text: "一个孩子蹲在断墙边，用木棍在土里画一座完整的房子。他抬头问：\u201c叔叔，什么时候能回家？\u201d",
    icon: "face3",
    choices: [
      { t: "留下一份熟食（需熟食×1）", need: { meal: 1 }, fx: { mood: +14, rep: +4, lose: { meal: 1 } },
        r: "孩子小口小口地吃完，把画里的房子又加了一个烟囱。" },
      { t: "摸摸他的头离开", fx: { mood: -6 },
        r: "\u201c快了。\u201d你说。你自己都不知道信不信。" },
    ],
  },
  {
    id: "arsenal",
    text: "半塌的哨站里堆着叛军的物资：火药、地图，还有没送出去的信。",
    icon: "tnt",
    choices: [
      { t: "全部带走", fx: { loot: { gunpowder: 3, intel: 2 }, danger: .3 },
        r: "手脚麻利，满载而归——但巡逻队的火把已经出现在山脊上。" },
      { t: "只抄情报，原样放好", fx: { loot: { intel: 2 } },
        r: "不留痕迹。他们永远不知道自己已经暴露。" },
    ],
  },
  {
    id: "rainnight",
    text: "半夜下起了大雨。你躲进一间没塌的教堂，管风琴管子里居然存着干净的雨水。",
    icon: "rain",
    choices: [
      { t: "接满水袋", fx: { loot: { water: 3 } },
        r: "雨声像一支安眠曲。这个夜晚难得平静。" },
    ],
  },
  {
    id: "informer",
    text: "邻村的磨坊主悄悄凑过来：\u201c苦力怕的人这几天在东边集结……我全都看见了。\u201d",
    icon: "villager",
    choices: [
      { t: "认真记下（情报+2）", fx: { loot: { intel: 2 }, rep: +1 },
        r: "他说完就走，像什么都没发生过。好人还是多。" },
    ],
  },
];

/* ---------- 每日随机事件 ---------- */
const DAILY_EVENTS = [
  {
    id: "refugees", w: 3,
    title: "逃难的村民",
    icon: "villager",
    text: "十几名村民逃到指挥部门口，拖家带口，饿得走不动路。收留意味着口粮压力，赶走意味着人心。",
    choices: [
      { t: "开仓放粮（生食-3）", need: { rawfood: 3 },
        fx: { lose: { rawfood: 3 }, rep: +6, moodAll: +5 },
        r: "热汤下肚，有人哭了。消息传开：长官的门是开着的。（声望+6）" },
      { t: "婉言相拒", fx: { rep: -5, moodAll: -4 },
        r: "队伍沉默地走向远方。哨兵望着他们的背影，一夜没说话。（声望-5）" },
    ],
  },
  {
    id: "donation", w: 2,
    title: "国际援助",
    icon: "coinBag",
    text: "一批国际援助抵达：一箱绿宝石，附着一张纸条——\u201c望用于重建。\u201d",
    choices: [
      { t: "全部投入重建（绿宝石+12）", fx: { em: +12 }, r: "账目公开贴在了公告栏上。（绿宝石+12）" },
      { t: "分一部分给庇护所（绿宝石+6，药品+1，熟食+2）", fx: { em: +6, loot: { medicine: 1, meal: 2 } },
        r: "家里人也得活着。你安慰自己这不算挪用。" },
    ],
  },
  {
    id: "sabotage", w: 3,
    title: "水渠被炸",
    icon: "tnt",
    text: "凌晨一声巨响——刚修好的水渠被炸开一个大口子，苦力怕的绿色鳞片散落一地。",
    choices: [
      { t: "立刻抢修（绿宝石-6）", needEm: 6, fx: { em: -6, rep: +2 },
        r: "天亮前水又流了起来。村民说：这次政府动作真快。（声望+2）" },
      { t: "先放一放", fx: { rep: -6, stabHit: 6 },
        r: "干涸的水渠像一道伤疤，提醒着所有人谁说话算数。（声望-6）" },
    ],
  },
  {
    id: "festival", w: 2,
    title: "丰收小集",
    icon: "meal",
    text: "稳定下来的村子办起了久违的集市，孩子们在广场上追着跑。村长邀请你去讲两句。",
    choices: [
      { t: "出席并采购（绿宝石-4，生食+3，草药+2）", needEm: 4,
        fx: { em: -4, loot: { rawfood: 3, herb: 2 }, rep: +3, moodAll: +4 },
        r: "你举起一串烤肉：\u201c为了正常的日子！\u201d广场上一片欢呼。" },
      { t: "公务繁忙，遥祝", fx: { rep: -1 }, r: "村长有些失望，但集市照样热闹。" },
    ],
  },
  {
    id: "deserter", w: 2,
    title: "叛军逃兵",
    icon: "zombie",
    text: "一名叛军少年兵在哨卡投降。他交出了武器，还有一张画得歪歪扭扭的营地布防图。",
    choices: [
      { t: "收留他（情报+2，声望+2）", fx: { loot: { intel: 2 }, rep: +2 },
        r: "他吃饭时狼吞虎咽。也许所有人都只是想回家。" },
      { t: "驱逐出境", fx: { rep: -2, loot: { intel: 1 } },
        r: "布防图留下了，人赶走了。哨兵们对此意见不一。" },
    ],
  },
  {
    id: "sickness", w: 2,
    title: "流感来袭",
    icon: "medicine",
    text: "换季流感席卷行省，庇护所里也开始有人咳嗽。",
    choices: [
      { t: "分发药品（药品-1）", need: { medicine: 1 }, fx: { lose: { medicine: 1 }, healAll: 10, rep: +2 },
        r: "药片分下去，咳嗽声渐渐停了。（全员健康+）" },
      { t: "多喝热水硬扛", fx: { healAll: -12, moodAll: -3 },
        r: "夜里咳嗽声此起彼伏，谁都没睡好。（全员健康-）" },
    ],
  },
];

/* ---------- 新闻条 ---------- */
const NEWS_FLAVOR = [
  "绿石行省广播电台：今日天气晴，适合重建。",
  "小道消息：有人在老矿区看到会走路的绿色柱子……",
  "集市物价小幅波动，绿宝石依旧坚挺。",
  "一位母亲把自家腌菜送到了哨所，说是给夜班的孩子们。",
  "铁傀儡维修站提醒：请勿向傀儡投喂面包。",
  "边境公路恢复通车，第一辆矿车鸣笛三声。",
  "有村民自发在废墟上种下了云杉苗。",
  "广播点歌：一位听众为全体幸存者点播了一首安眠曲。",
];

/* ---------- 标题界面趣味语 ---------- */
const SPLASHES = [
  "100% 方块！",
  "苦力怕也想要和平！",
  "请勿舔铁傀儡！",
  "热汤能拯救世界！",
  "挖掘，建造，重建！",
  "声望比绿宝石贵！",
  "夜里别忘了带火把！",
  "村民对此表示：哼！",
  "和平进程 3/3！",
  "也支持方块人游玩！",
];
