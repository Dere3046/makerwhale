/* ============================================================
   data.js — 游戏数据：群系 / 疫病树 / 法案 / 事件
   ============================================================ */
'use strict';

const BIOMES = {
  plains:   { name: '平原', tex: 'grass',        icon: '🌾', pop: 520, infra: 55, tags: ['temperate'] },
  forest:   { name: '森林', tex: 'forest',       icon: '🌲', pop: 360, infra: 32, tags: ['humid', 'temperate'] },
  desert:   { name: '沙漠', tex: 'sand',         icon: '🏜️', pop: 210, infra: 22, tags: ['hot', 'dry'] },
  tundra:   { name: '冻原', tex: 'snow',         icon: '❄️', pop: 160, infra: 16, tags: ['cold'] },
  jungle:   { name: '丛林', tex: 'grass_jungle', icon: '🌴', pop: 420, infra: 26, tags: ['hot', 'humid'] },
  swamp:    { name: '沼泽', tex: 'grass_swamp',  icon: '🪵', pop: 260, infra: 19, tags: ['humid', 'wet'] },
  mountain: { name: '山地', tex: 'stone',        icon: '⛰️', pop: 190, infra: 14, tags: ['cold', 'isolated'] },
  village:  { name: '村庄', tex: 'plank',        icon: '🏘️', pop: 640, infra: 68, tags: ['urban', 'temperate'] },
  nether:   { name: '下界', tex: 'netherrack',   icon: '🔥', pop: 110, infra: 9,  tags: ['hot', 'isolated'] },
  end:      { name: '末地', tex: 'endstone',     icon: '🌑', pop: 90,  infra: 6,  tags: ['isolated', 'cold'] },
};

const ZONE_LAYOUT = [
  ['tundra', 'mountain', 'plains', 'forest', 'village'],
  ['mountain', 'plains', 'forest', 'swamp', 'jungle'],
  ['plains', 'village', 'plains', 'forest', 'mountain'],
  ['desert', 'swamp', 'jungle', 'plains', 'village'],
  ['desert', 'desert', 'mountain', 'nether', 'end'],
];
const ZONE_NAMES = [
  ['北境冰原', '石峰要塞', '希望平原', '幽暗森林', '橡木主城'],
  ['雪山哨站', '金色麦田', '密林深处', '毒沼湿地', '翡翠丛林'],
  ['草原驿站', '中央城镇', '十字路口', '荆棘林地', '断崖山脉'],
  ['炽沙废土', '暗影沼泽', '热带雨林', '东部牧场', '边疆村落'],
  ['龙骨沙漠', '黑石峡谷', '熔岩山脉', '下界要塞', '末影浮岛'],
];

/* ---------- 疫病研究树（瘟疫内核） ---------- */
const PLAGUE_TREE = {
  transmission: [
    { id: 'air',       name: '空气传播', icon: '💨', cost: 5,  desc: '病原体随风扩散，跨区传播率 +25%', prereq: [] },
    { id: 'water',     name: '水源传播', icon: '💧', cost: 8,  desc: '污染河流井水，湿润群系扩散 +30%', prereq: [] },
    { id: 'blood',     name: '血液传播', icon: '🩸', cost: 12, desc: '接触与伤口传播，传染性 +3', prereq: ['air'], inf: 3 },
    { id: 'insect',    name: '虫媒传播', icon: '🦟', cost: 15, desc: '蚊虫携带，湿热群系扩散提升', prereq: ['water'], inf: 3 },
    { id: 'livestock', name: '牲畜传播', icon: '🐄', cost: 18, desc: '牲畜成为移动传染源，村庄 +40%', prereq: ['blood', 'insect'], inf: 4 },
    { id: 'extreme',   name: '极端适应', icon: '🌍', cost: 28, desc: '全环境适应，任意群系扩散 +50%', prereq: ['livestock'], inf: 6 },
  ],
  symptoms: [
    { id: 'cough',       name: '咳嗽',     icon: '😷', cost: 3,  desc: '轻微咳嗽，传染性 +3', prereq: [], inf: 3 },
    { id: 'fever',       name: '发热',     icon: '🤒', cost: 5,  desc: '高烧不退，严重性 +4', prereq: [], sev: 4 },
    { id: 'rash',        name: '皮疹',     icon: '🔴', cost: 7,  desc: '皮肤溃烂，可见度 +8 严重性 +2', prereq: ['cough'], sev: 2, vis: 8 },
    { id: 'nausea',      name: '呕吐',     icon: '🤢', cost: 9,  desc: '持续呕吐，传染性 +4 严重性 +4', prereq: ['fever'], inf: 4, sev: 4 },
    { id: 'pneumonia',   name: '肺炎',     icon: '🫁', cost: 14, desc: '重症肺炎，致命性 +5', prereq: ['cough', 'fever'], let: 5 },
    { id: 'necrosis',    name: '组织坏死', icon: '💀', cost: 20, desc: '组织坏死，致命性 +10 可见度 +6', prereq: ['pneumonia', 'rash'], let: 10, vis: 6 },
    { id: 'haemorrhage', name: '内出血',   icon: '🩸', cost: 26, desc: '大出血，致命性 +15', prereq: ['necrosis'], let: 15 },
    { id: 'organ',       name: '器官衰竭', icon: '☠️', cost: 38, desc: '全身衰竭，致命性 +25', prereq: ['haemorrhage'], let: 25 },
  ],
  abilities: [
    { id: 'coldRes', name: '抗寒基因', icon: '🧊', cost: 7,  desc: '寒冷群系传播效率 +40%', prereq: [] },
    { id: 'heatRes', name: '抗热基因', icon: '🔥', cost: 7,  desc: '炎热群系传播效率 +40%', prereq: [] },
    { id: 'stealth', name: '隐匿潜伏', icon: '👻', cost: 9,  desc: '可见度 -8，延缓政府察觉', prereq: [], vis: -8 },
    { id: 'drug1',   name: '耐药性 I',  icon: '💊', cost: 10, desc: '解药研发速度 -25%', prereq: [] },
    { id: 'mutate',  name: '基因突变', icon: '🧬', cost: 16, desc: '强化属性，DNA 获取 +15%', prereq: ['stealth'] },
    { id: 'drug2',   name: '耐药性 II', icon: '💉', cost: 22, desc: '解药研发速度再 -40%', prereq: ['drug1'] },
  ],
};

/* ---------- 治理法案（反叛内核） ---------- */
const REBEL_INITIATIVES = {
  civilian: [
    { id: 'civ_food',   name: '粮食发放', icon: '🍞', cost: 6,  desc: '发放面包，民心 +1.5 民控增速 +8%' },
    { id: 'civ_edu',    name: '知识传播', icon: '📚', cost: 8,  desc: '开办学堂，民心 +1 民控增速 +10%' },
    { id: 'civ_health', name: '医疗草药', icon: '🧪', cost: 12, desc: '酿造治疗药水，感染区死亡 -25%' },
    { id: 'civ_build',  name: '基建修复', icon: '🏗️', cost: 14, desc: '修复村庄，控制区收入 +30%' },
    { id: 'civ_aid',    name: '物资空投', icon: '📦', cost: 20, desc: '大规模援助，民心 +2.5' },
    { id: 'civ_faith',  name: '信仰凝聚', icon: '🔔', cost: 28, desc: '民心 +3 民控增速 +20%（终极民生）' },
  ],
  military: [
    { id: 'mil_recruit', name: '招募义勇', icon: '🗡️', cost: 8,  desc: '指挥点上限 +6，可部署更多军团' },
    { id: 'mil_forge',   name: '铁匠锻造', icon: '⚒️', cost: 12, desc: '军团攻击 +25%' },
    { id: 'mil_armor',   name: '锻造护甲', icon: '🛡️', cost: 16, desc: '军团生命 +40%' },
    { id: 'mil_scout',   name: '侦察斥候', icon: '🔭', cost: 12, desc: '揭示政府军动向，指挥点恢复 +50%' },
    { id: 'mil_totem',   name: '不死图腾', icon: '🌟', cost: 22, desc: '军团阵亡时 40% 概率复活' },
    { id: 'mil_beacon',  name: '信标增益', icon: '🔆', cost: 32, desc: '所有军团全属性 +30%（终极军事）' },
  ],
  government: [
    { id: 'gov_prop',    name: '宣传渗透', icon: '📢', cost: 7,  desc: '削弱政府稳定，全局稳定 -6' },
    { id: 'gov_bribe',   name: '收买官员', icon: '💰', cost: 10, desc: '每回合额外收入 +绿宝石' },
    { id: 'gov_spy',     name: '情报网络', icon: '🕵️', cost: 12, desc: '延缓政府解药研发 -20%' },
    { id: 'gov_strike',  name: '煽动罢工', icon: '✊', cost: 15, desc: '全局政府军力 -15%' },
    { id: 'gov_defect',  name: '策反守军', icon: '🔄', cost: 22, desc: '争夺区政府军消耗加快' },
    { id: 'gov_collapse',name: '政权瓦解', icon: '💥', cost: 38, desc: '全局稳定 -25 军力 -25%（终极政务）' },
  ],
};

/* ---------- 随机事件（带选项） ---------- */
const EVENTS = [
  {
    id: 'refugees', title: '难民潮', icon: '🏃', minDay: 6,
    check: g => g.zones.some(z => z.hasPlague && z.infected > 40),
    text: '感染区的村民纷纷逃往邻近区域，他们可能带来疫病，也可能带来支持你的人手。',
    choices: [
      { label: '开放边境接纳', eff: '民心 +0.8，疫病扩散加速', act: g => { g.rep = Math.min(g.repMax, g.rep + 0.8); const inf = g.zones.filter(z => z.hasPlague); const cl = g.zones.filter(z => !z.hasPlague && z.pop > 0); if (inf.length && cl.length) { const d = cl[(Math.random() * cl.length) | 0]; d.hasPlague = true; d.infected += 8; } } },
      { label: '封锁道路', eff: '疫病受阻 3 天，民心 -0.6', act: g => { g.rep = Math.max(0, g.rep - 0.6); g.zones.forEach(z => { if (z.hasPlague) z.spreadLock = 3; }); } },
    ],
  },
  {
    id: 'cure_lab', title: '政府解药实验室', icon: '🏥', minDay: 10,
    check: g => g.cure > 20,
    text: '侦察兵发现政府在某区域建立了秘密解药实验室，研发正在加速。',
    choices: [
      { label: '派突击队摧毁（10 指挥点）', eff: '解药进度 -15%', cond: g => g.cmd >= 10, act: g => { g.cmd -= 10; g.cure = Math.max(0, g.cure - 15); SFX.play('boom'); } },
      { label: '按兵不动', eff: '解药进度 +3%', act: g => { g.cure += 3; } },
    ],
  },
  {
    id: 'defection', title: '守军动摇', icon: '🤝', minDay: 8,
    check: g => g.getContestedZones().length > 0,
    text: '前线一支政府守军对当前政权失去信心，愿意商谈倒戈事宜。',
    choices: [
      { label: '许以重利（8 绿宝石）', eff: '一个争夺区民控 +30', cond: g => g.fund >= 8, act: g => { g.fund -= 8; const zs = g.getContestedZones(); if (zs.length) { const z = zs[0]; z.control = Math.min(100, z.control + 30); z.govForce = Math.max(0, z.govForce - 8); } } },
      { label: '策动兵变', eff: '50% 成功民控 +15，失败民心 -0.5', act: g => { if (Math.random() < 0.5) { const zs = g.getContestedZones(); if (zs.length) zs[0].control += 15; } else { g.rep = Math.max(0, g.rep - 0.5); } } },
    ],
  },
  {
    id: 'mutation', title: '病毒突变', icon: '🧬', minDay: 5,
    check: g => g.getGlobalInfected() > 30,
    text: '你的病原体发生了一次自然突变，你可以选择强化方向。',
    choices: [
      { label: '强化传染性', eff: '传染性 +6', act: g => { g.plague.inf += 6; } },
      { label: '强化致命性', eff: '致命性 +5', act: g => { g.plague.let += 5; } },
      { label: '强化隐匿性', eff: '可见度 -6，解药 -8%', act: g => { g.plague.vis = Math.max(0, g.plague.vis - 6); g.cure = Math.max(0, g.cure - 8); } },
    ],
  },
  {
    id: 'harvest', title: '丰收季', icon: '🌾', minDay: 4,
    check: g => g.getRebelZones().length > 0,
    text: '你控制的农业区迎来丰收，村民士气高涨。',
    choices: [
      { label: '举办庆典', eff: '民心 +1', act: g => { g.rep = Math.min(g.repMax, g.rep + 1); } },
      { label: '囤积换钱', eff: '绿宝石 +10', act: g => { g.fund += 10; SFX.play('coin'); } },
    ],
  },
  {
    id: 'airdrop', title: '神秘商人', icon: '🧳', minDay: 3,
    check: () => true,
    text: '一位流浪商人带着货物出现，愿意与你交易。',
    choices: [
      { label: '购买研究资料（8 绿宝石）', eff: 'DNA +10', cond: g => g.fund >= 8, act: g => { g.fund -= 8; g.dna += 10; SFX.play('buy'); } },
      { label: '购买军备（10 绿宝石）', eff: '指挥点 +15', cond: g => g.fund >= 10, act: g => { g.fund -= 10; g.cmd = Math.min(g.cmdMax, g.cmd + 15); } },
      { label: '婉拒', eff: '无', act: () => {} },
    ],
  },
];

const HELP_HTML = `
<h3>🎯 游戏目标</h3>
<p>你是方块世界的革命领袖。一手<b>散播疫病</b>削弱政府统治（瘟疫玩法），一手<b>争取民心、部署军团</b>解放区域（反叛玩法）。当所有区域插上叛军旗帜即为胜利。</p>
<h3>💀 失败条件</h3>
<p>· <b>民心 ❤️ 归零</b>：行动激怒民众。<br>· <b>政府解药达 100%</b>：疫病被终结。</p>
<h3>🧬 左侧 · 疫病研究树</h3>
<p>用 <b>DNA</b>（感染人群自动产出）解锁<span class="hk">传播</span><span class="hk">症状</span><span class="hk">能力</span>。传染性让疫病扩散更快，致命性造成死亡，但过高可见度会加速政府解药！</p>
<h3>📜 右侧 · 治理法案</h3>
<p>用 <b>💠绿宝石</b>（控制区产出）通过<span class="hk">民生</span><span class="hk">军事</span><span class="hk">政务</span>法案，提升民心、强化军团、瓦解政府。</p>
<h3>🛠️ 底部 · 操作工具（数字键切换）</h3>
<p><span class="hk">1</span> 观察 · <span class="hk">2</span> 投放感染源 · <span class="hk">3</span> 鼓动民众提升民控 · <span class="hk">4</span> 部署铁傀儡军团 · <span class="hk">5</span> 破坏政府设施</p>
<h3>🗿 铁傀儡军团</h3>
<p>军团驻扎区域会清剿政府军并推进民控。政府军会反击，配合护甲、信标法案强化军团。</p>
<h3>⚙️ 核心连招</h3>
<p>疫病降低区域稳定，稳定越低民控涨得越快——<b>先放毒，再起义</b>！<span class="hk">空格</span> 暂停/继续。</p>
`;
