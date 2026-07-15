// Level definitions. Logical world is WORLD_W x WORLD_H.
// Coordinates are in world units. The renderer scales to fit the canvas.
const WORLD_W = 900;
const WORLD_H = 1400;

// Element reference:
//  anchors: rope attach points  {x,y}
//  ropes:   {anchor:index into anchors, len, elastic?}   (all attach to the candy)
//  candy:   {x,y}
//  omnom:   {x,y}  (mouth target)
//  stars:   [{x,y}]
//  bubbles: [{x,y,r}]         floating bubble that lifts candy when candy enters
//  spikes:  [{x,y,w,angle}]   deadly bars
//  bouncers:[{x,y,w,angle}]   trampolines
//  air:     [{x,y,w,h,dir,power}]  air cushion pushing candy (dir angle in rad)
//  pins:    [{x,y}]           static pin points where rope can auto-attach? (we use as extra anchors)

const LEVELS = [
  // 1 - basic single rope drop
  {
    name: "初次见面",
    anchors: [{ x: 450, y: 300 }],
    ropes: [{ anchor: 0, len: 260 }],
    candy: { x: 450, y: 540 },
    omnom: { x: 450, y: 1150 },
    stars: [{ x: 450, y: 780 }, { x: 450, y: 940 }, { x: 450, y: 1090 }],
  },
  // 2 - two ropes swing
  {
    name: "荡秋千",
    anchors: [{ x: 280, y: 280 }, { x: 620, y: 280 }],
    ropes: [{ anchor: 0, len: 300 }, { anchor: 1, len: 300 }],
    candy: { x: 450, y: 480 },
    omnom: { x: 450, y: 1180 },
    stars: [{ x: 250, y: 700 }, { x: 450, y: 760 }, { x: 650, y: 700 }],
  },
  // 3 - swing to reach side stars
  {
    name: "摆动收集",
    anchors: [{ x: 200, y: 260 }],
    ropes: [{ anchor: 0, len: 340 }],
    candy: { x: 200, y: 560 },
    omnom: { x: 700, y: 1150 },
    stars: [{ x: 380, y: 640 }, { x: 540, y: 760 }, { x: 700, y: 900 }],
  },
  // 4 - bubble lift
  {
    name: "泡泡升空",
    anchors: [{ x: 450, y: 300 }],
    ropes: [{ anchor: 0, len: 220 }],
    candy: { x: 450, y: 500 },
    omnom: { x: 450, y: 240, flip: true },
    stars: [{ x: 450, y: 640 }, { x: 450, y: 780 }, { x: 450, y: 900 }],
    bubbles: [{ x: 450, y: 720, r: 55 }],
  },
  // 5 - spikes hazard
  {
    name: "尖刺危机",
    anchors: [{ x: 300, y: 280 }, { x: 600, y: 280 }],
    ropes: [{ anchor: 0, len: 280 }, { anchor: 1, len: 280 }],
    candy: { x: 450, y: 480 },
    omnom: { x: 450, y: 1180 },
    stars: [{ x: 450, y: 700 }, { x: 300, y: 900 }, { x: 600, y: 900 }],
    spikes: [{ x: 450, y: 1000, w: 140, angle: 0 }],
  },
  // 6 - bouncer trampoline
  {
    name: "弹跳板",
    anchors: [{ x: 250, y: 260 }],
    ropes: [{ anchor: 0, len: 300 }],
    candy: { x: 250, y: 540 },
    omnom: { x: 700, y: 800 },
    stars: [{ x: 450, y: 720 }, { x: 560, y: 620 }, { x: 680, y: 700 }],
    bouncers: [{ x: 450, y: 1050, w: 160, angle: -0.15 }],
  },
  // 7 - air cushion push
  {
    name: "气垫船",
    anchors: [{ x: 250, y: 300 }],
    ropes: [{ anchor: 0, len: 240 }],
    candy: { x: 250, y: 520 },
    omnom: { x: 720, y: 1050 },
    stars: [{ x: 420, y: 640 }, { x: 560, y: 640 }, { x: 700, y: 640 }],
    air: [{ x: 430, y: 700, w: 380, h: 160, dir: 0, power: 1500 }],
  },
  // 8 - triple rope net
  {
    name: "三绳网",
    anchors: [{ x: 250, y: 260 }, { x: 450, y: 220 }, { x: 650, y: 260 }],
    ropes: [{ anchor: 0, len: 300 }, { anchor: 1, len: 260 }, { anchor: 2, len: 300 }],
    candy: { x: 450, y: 460 },
    omnom: { x: 450, y: 1200 },
    stars: [{ x: 300, y: 760 }, { x: 450, y: 860 }, { x: 600, y: 760 }],
    spikes: [{ x: 250, y: 1050, w: 120, angle: 0 }, { x: 650, y: 1050, w: 120, angle: 0 }],
  },
  // 9 - elastic rope
  {
    name: "弹力绳",
    anchors: [{ x: 450, y: 260 }],
    ropes: [{ anchor: 0, len: 200, elastic: true }],
    candy: { x: 450, y: 460 },
    omnom: { x: 450, y: 1180 },
    stars: [{ x: 450, y: 640 }, { x: 450, y: 820 }, { x: 450, y: 1000 }],
  },
  // 10 - bubble + spikes maze
  {
    name: "泡泡迷宫",
    anchors: [{ x: 250, y: 300 }],
    ropes: [{ anchor: 0, len: 220 }],
    candy: { x: 250, y: 520 },
    omnom: { x: 700, y: 380 },
    stars: [{ x: 250, y: 700 }, { x: 450, y: 500 }, { x: 700, y: 560 }],
    bubbles: [{ x: 250, y: 760, r: 52 }],
    spikes: [{ x: 480, y: 640, w: 100, angle: 1.2 }],
  },
  // 11 - double bouncer
  {
    name: "连环弹跳",
    anchors: [{ x: 200, y: 240 }],
    ropes: [{ anchor: 0, len: 260 }],
    candy: { x: 200, y: 480 },
    omnom: { x: 750, y: 1150 },
    stars: [{ x: 350, y: 900 }, { x: 520, y: 800 }, { x: 680, y: 950 }],
    bouncers: [{ x: 300, y: 1080, w: 150, angle: -0.2 }, { x: 620, y: 1080, w: 150, angle: 0.2 }],
  },
  // 12 - air + bubble combo
  {
    name: "空气泡泡",
    anchors: [{ x: 450, y: 280 }],
    ropes: [{ anchor: 0, len: 200 }],
    candy: { x: 450, y: 470 },
    omnom: { x: 750, y: 700, flip: true },
    stars: [{ x: 450, y: 640 }, { x: 600, y: 760 }, { x: 720, y: 760 }],
    bubbles: [{ x: 450, y: 700, r: 50 }],
    air: [{ x: 500, y: 780, w: 340, h: 150, dir: 0, power: 1300 }],
  },
  // 13 - long swing hazards
  {
    name: "钟摆",
    anchors: [{ x: 450, y: 220 }],
    ropes: [{ anchor: 0, len: 420 }],
    candy: { x: 450, y: 620 },
    omnom: { x: 450, y: 1220 },
    stars: [{ x: 220, y: 780 }, { x: 450, y: 900 }, { x: 680, y: 780 }],
    spikes: [{ x: 250, y: 1080, w: 120, angle: 0 }, { x: 650, y: 1080, w: 120, angle: 0 }],
  },
  // 14 - two candies? keep single but complex
  {
    name: "十字尖刺",
    anchors: [{ x: 300, y: 260 }, { x: 600, y: 260 }],
    ropes: [{ anchor: 0, len: 260 }, { anchor: 1, len: 260 }],
    candy: { x: 450, y: 460 },
    omnom: { x: 450, y: 1220 },
    stars: [{ x: 450, y: 680 }, { x: 250, y: 880 }, { x: 650, y: 880 }],
    spikes: [{ x: 450, y: 780, w: 90, angle: 0 }, { x: 450, y: 1000, w: 200, angle: 0 }],
    bubbles: [{ x: 250, y: 950, r: 48 }],
  },
  // 15 - grand finale
  {
    name: "终极挑战",
    anchors: [{ x: 200, y: 240 }, { x: 700, y: 240 }],
    ropes: [{ anchor: 0, len: 300, elastic: true }, { anchor: 1, len: 300 }],
    candy: { x: 450, y: 460 },
    omnom: { x: 450, y: 1240 },
    stars: [{ x: 200, y: 820 }, { x: 450, y: 700 }, { x: 700, y: 820 }],
    bubbles: [{ x: 450, y: 640, r: 50 }],
    bouncers: [{ x: 450, y: 1120, w: 180, angle: 0 }],
    spikes: [{ x: 220, y: 1050, w: 110, angle: 0 }, { x: 680, y: 1050, w: 110, angle: 0 }],
    air: [{ x: 450, y: 950, w: 200, h: 140, dir: -1.5708, power: 900 }],
  },
];
