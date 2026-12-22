// 《初雪山谷》雪夜电子插花 · 8 种冬日复古花材高清离屏绘卡 + 512x512 透明抠图 + 3D 顶点着色器弯曲花束构建器
// 纯原生 Canvas 2D + Three.js，100% 离线，零外部库依赖

export const BOUQUET_STORAGE_KEY = "fsv_cabin_bouquet_v1";

export const WRAP_STYLES = [
  { id: "none", label: "裸束扎", paperColor: null, ribbonColor: "#8b463d" },
  { id: "pearl", label: "浅香槟纸", paperColor: "#e6dac4", sheenColor: "#efe4cf", ribbonColor: "#9a5058" },
  { id: "cotton", label: "暖牛皮棉纸", paperColor: "#decbb4", sheenColor: "#eadcc7", ribbonColor: "#783238" },
];

export const FLOWER_CATALOG = [
  {
    id: "burgundy_orchid",
    name: "深酒红洋兰",
    latin: "Phalaenopsis · Velvet",
    note: "炉火边最沉静的丝绒酒红",
    bgTop: "#1c1317",
    bgBot: "#2c1b20",
    accent: "#9e2d44",
    stemTint: "#3a4f38",
    hotspot: { x: 0.50, y: 0.42, r: 0.30 },
  },
  {
    id: "coral_zinnia",
    name: "珊瑚粉百日草",
    latin: "Zinnia · Coral Film",
    note: "暖调胶片里的重瓣珊瑚光",
    bgTop: "#241918",
    bgBot: "#392320",
    accent: "#dc7462",
    stemTint: "#4a5f42",
    hotspot: { x: 0.50, y: 0.40, r: 0.28 },
  },
  {
    id: "pale_sakura",
    name: "淡粉樱枝",
    latin: "Prunus · Winter Blush",
    note: "雪夜提前醒来的几朵浅樱",
    bgTop: "#1a1b24",
    bgBot: "#2a2733",
    accent: "#eec5cc",
    stemTint: "#5a4236",
    hotspot: { x: 0.52, y: 0.42, r: 0.30 },
  },
  {
    id: "cream_hollyhock",
    name: "奶白蜀葵",
    latin: "Alcea · Warm Cream",
    note: "旧棉纸般温柔的褶皱花杯",
    bgTop: "#1e1c18",
    bgBot: "#322c24",
    accent: "#f1e8d6",
    stemTint: "#4a5e44",
    hotspot: { x: 0.50, y: 0.41, r: 0.29 },
  },
  {
    id: "blush_lily",
    name: "柔粉百合",
    latin: "Lilium · Soft Rose",
    note: "舒展反卷的冬夜清香",
    bgTop: "#1b171d",
    bgBot: "#2d232d",
    accent: "#e5a6b2",
    stemTint: "#3d553a",
    hotspot: { x: 0.50, y: 0.42, r: 0.30 },
  },
  {
    id: "warm_narcissus",
    name: "暖黄水仙",
    latin: "Narcissus · Candlelight",
    note: "窗台微光里的暖金小盏",
    bgTop: "#1c1c16",
    bgBot: "#2e2b1f",
    accent: "#ebd27d",
    stemTint: "#445d3f",
    hotspot: { x: 0.50, y: 0.41, r: 0.28 },
  },
  {
    id: "frost_edelweiss",
    name: "冷白雪绒花",
    latin: "Leontopodium · Snow",
    note: "雪峰寒风里不谢的绒星",
    bgTop: "#131c26",
    bgBot: "#1f2e3d",
    accent: "#e8eef2",
    stemTint: "#516456",
    hotspot: { x: 0.50, y: 0.42, r: 0.28 },
  },
  {
    id: "fir_red_berry",
    name: "冷杉红浆果",
    latin: "Abies · Winter Berry",
    note: "带霜松针与一串暖红冬青",
    bgTop: "#131d19",
    bgBot: "#1d2c25",
    accent: "#b83232",
    stemTint: "#284434",
    hotspot: { x: 0.50, y: 0.44, r: 0.30 },
  },
];

const _cutoutCache = new Map();
const _cardCache = new Map();
const _texCache = new WeakMap();

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawLeaf(g, x, y, len, wid, angle, colA, colB) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const grad = g.createLinearGradient(0, 0, len, 0);
  grad.addColorStop(0, colA);
  grad.addColorStop(1, colB);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.28, -wid, len * 0.72, -wid * 0.72, len, 0);
  g.bezierCurveTo(len * 0.72, wid * 0.72, len * 0.28, wid, 0, 0);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(255,248,232,0.22)";
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(4, 0);
  g.quadraticCurveTo(len * 0.5, -wid * 0.08, len * 0.9, 0);
  g.stroke();
  g.restore();
}

function drawStemAndLeaves(g, stemCol, seed, variant = "herb") {
  const rnd = makeRng(seed);
  g.save();
  g.lineCap = "round";
  // 轻微有机弯曲的主茎（底部居于 (256, 496) 便于螺旋束扎交汇）
  const ctrlX = 256 + (rnd() - 0.5) * 34;
  const topX = 256 + (rnd() - 0.5) * 14;
  const topY = variant === "branch" ? 132 : 186;
  const grad = g.createLinearGradient(256, 496, topX, topY);
  grad.addColorStop(0, "#243322");
  grad.addColorStop(0.55, stemCol);
  grad.addColorStop(1, variant === "branch" ? "#6d5244" : "#5a744f");
  g.strokeStyle = grad;
  g.lineWidth = variant === "branch" ? 8.5 : 7.5;
  g.beginPath();
  g.moveTo(256, 496);
  g.quadraticCurveTo(ctrlX, 342, topX, topY);
  g.stroke();

  // 茎身柔光高光边
  g.strokeStyle = "rgba(255,248,230,0.20)";
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(254, 492);
  g.quadraticCurveTo(ctrlX - 2, 342, topX - 1, topY + 6);
  g.stroke();

  if (variant !== "branch" && variant !== "fir") {
    drawLeaf(g, 256 + (ctrlX - 256) * 0.45, 368, 74, 24, -2.55, "#2d432b", "#4e6d47");
    drawLeaf(g, 256 + (ctrlX - 256) * 0.68, 314, 68, 21, -0.58, "#334b31", "#587950");
  }
  g.restore();
  return { topX, topY };
}

function drawVeinedPetal(g, rx, ry, colInner, colMid, colEdge, veinCol = "rgba(255,250,242,0.22)") {
  const grad = g.createRadialGradient(0, ry * 0.25, 4, 0, -ry * 0.12, Math.max(rx, ry) * 1.15);
  grad.addColorStop(0, colInner);
  grad.addColorStop(0.58, colMid);
  grad.addColorStop(1, colEdge);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, ry * 0.55);
  g.bezierCurveTo(-rx * 1.05, ry * 0.15, -rx * 0.92, -ry * 0.85, 0, -ry);
  g.bezierCurveTo(rx * 0.92, -ry * 0.85, rx * 1.05, ry * 0.15, 0, ry * 0.55);
  g.closePath();
  g.fill();

  g.strokeStyle = veinCol;
  g.lineWidth = 1.25;
  for (let v = -2; v <= 2; v++) {
    g.beginPath();
    g.moveTo(0, ry * 0.42);
    g.quadraticCurveTo(v * rx * 0.22, -ry * 0.15, v * rx * 0.32, -ry * 0.78);
    g.stroke();
  }
}

function paintFlowerOnContext(g, id) {
  if (id === "burgundy_orchid") {
    const { topX, topY } = drawStemAndLeaves(g, "#384d35", 101);
    const blooms = [
      { x: topX - 18, y: topY - 4, s: 0.96, rot: -0.18 },
      { x: topX + 34, y: topY - 58, s: 0.84, rot: 0.22 },
      { x: topX - 30, y: topY - 82, s: 0.72, rot: -0.32 },
    ];
    for (const b of blooms) {
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.rot);
      g.scale(b.s, b.s);
      // 后三萼片
      for (const ang of [-Math.PI / 2, -Math.PI / 2 + 2.15, -Math.PI / 2 - 2.15]) {
        g.save();
        g.rotate(ang);
        g.translate(0, -34);
        drawVeinedPetal(g, 24, 42, "#591326", "#7e1e36", "#a83850", "rgba(255,212,218,0.18)");
        g.restore();
      }
      // 两侧宽瓣
      for (const side of [-1, 1]) {
        g.save();
        g.rotate(side * 1.12);
        g.translate(0, -36);
        drawVeinedPetal(g, 38, 44, "#4b1020", "#8e243e", "#bf4e66", "rgba(255,222,228,0.22)");
        g.restore();
      }
      // 暖金喉唇瓣
      const lipGrad = g.createRadialGradient(0, 6, 3, 0, 12, 24);
      lipGrad.addColorStop(0, "#f5d482");
      lipGrad.addColorStop(0.55, "#c46b42");
      lipGrad.addColorStop(1, "#5c1424");
      g.fillStyle = lipGrad;
      g.beginPath();
      g.ellipse(0, 10, 15, 20, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return;
  }

  if (id === "coral_zinnia") {
    const { topX, topY } = drawStemAndLeaves(g, "#495f41", 202);
    g.save();
    g.translate(topX, topY - 22);
    const layers = [
      { n: 18, r: 58, rx: 15, ry: 34, c0: "#9e3b34", c1: "#d66454", c2: "#f19b84" },
      { n: 15, r: 44, rx: 13, ry: 28, c0: "#b2433a", c1: "#e27561", c2: "#f7b39d" },
      { n: 12, r: 30, rx: 10, ry: 21, c0: "#c45042", c1: "#ec8970", c2: "#fad0b6" },
    ];
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * Math.PI * 2 + li * 0.21;
        g.save();
        g.rotate(a);
        g.translate(0, -L.r * 0.62);
        drawVeinedPetal(g, L.rx, L.ry, L.c0, L.c1, L.c2, "rgba(255,238,220,0.20)");
        g.restore();
      }
    }
    const core = g.createRadialGradient(0, 0, 2, 0, 0, 24);
    core.addColorStop(0, "#52321b");
    core.addColorStop(0.58, "#8c5426");
    core.addColorStop(1, "#e8b354");
    g.fillStyle = core;
    g.beginPath();
    g.arc(0, 0, 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fce29a";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.beginPath();
      g.arc(Math.cos(a) * 16, Math.sin(a) * 16, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    return;
  }

  if (id === "pale_sakura") {
    const { topX, topY } = drawStemAndLeaves(g, "#5e463a", 303, "branch");
    // 细褐樱分支
    g.save();
    g.strokeStyle = "#5b4236";
    g.lineCap = "round";
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(topX, topY + 60);
    g.quadraticCurveTo(topX - 42, topY + 12, topX - 66, topY - 42);
    g.moveTo(topX, topY + 28);
    g.quadraticCurveTo(topX + 46, topY - 6, topX + 68, topY - 46);
    g.stroke();
    g.restore();

    const blossoms = [
      [topX - 48, topY - 22, 0.92],
      [topX + 48, topY - 30, 0.88],
      [topX + 2, topY - 58, 1.0],
      [topX - 18, topY + 16, 0.78],
      [topX + 34, topY + 26, 0.72],
    ];
    for (const [bx, by, bs] of blossoms) {
      g.save();
      g.translate(bx, by);
      g.scale(bs, bs);
      for (let i = 0; i < 5; i++) {
        g.save();
        g.rotate((i / 5) * Math.PI * 2 - Math.PI / 2);
        g.translate(0, -24);
        drawVeinedPetal(g, 19, 27, "#d98c9d", "#f3ced6", "#fbf0f2", "rgba(255,255,255,0.34)");
        g.restore();
      }
      g.fillStyle = "#b7586c";
      g.beginPath();
      g.arc(0, 0, 5.5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#f2d6a2";
      g.lineWidth = 1.2;
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
        g.stroke();
        g.fillStyle = "#f6dfa0";
        g.beginPath();
        g.arc(Math.cos(a) * 12.5, Math.sin(a) * 12.5, 1.8, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    return;
  }

  if (id === "cream_hollyhock") {
    const { topX, topY } = drawStemAndLeaves(g, "#4c6145", 404);
    const cups = [
      { x: topX - 14, y: topY - 12, s: 1.0, rot: -0.14 },
      { x: topX + 26, y: topY - 78, s: 0.76, rot: 0.2 },
    ];
    for (const c of cups) {
      g.save();
      g.translate(c.x, c.y);
      g.rotate(c.rot);
      g.scale(c.s, c.s);
      for (let i = 0; i < 5; i++) {
        g.save();
        g.rotate((i / 5) * Math.PI * 2 - Math.PI / 2);
        g.translate(0, -34);
        drawVeinedPetal(g, 38, 44, "#d8c39b", "#f0e7d5", "#faf6ec", "rgba(182,162,126,0.28)");
        g.restore();
      }
      const cg = g.createRadialGradient(0, 0, 2, 0, 0, 18);
      cg.addColorStop(0, "#e2c06e");
      cg.addColorStop(0.7, "#c6a35a");
      cg.addColorStop(1, "rgba(198,163,90,0)");
      g.fillStyle = cg;
      g.beginPath();
      g.arc(0, 0, 18, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return;
  }

  if (id === "blush_lily") {
    const { topX, topY } = drawStemAndLeaves(g, "#3d563a", 505);
    g.save();
    g.translate(topX, topY - 26);
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i / 6) * Math.PI * 2 - Math.PI / 2);
      g.translate(0, -48);
      drawVeinedPetal(g, 24, 58, "#c26c80", "#e6a9b6", "#f8e4e8", "rgba(255,250,250,0.30)");
      // 百合深玫红斑点
      g.fillStyle = "rgba(138,44,68,0.42)";
      for (let d = 0; d < 5; d++) {
        g.beginPath();
        g.arc((d - 2) * 4.5, 16 + (d % 2) * 7, 1.7, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    // 6 根修长焦糖色花药雄蕊
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3;
      const ex = Math.cos(a) * 32;
      const ey = Math.sin(a) * 32;
      g.strokeStyle = "#d9dec4";
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(ex * 0.5, ey * 0.5 - 6, ex, ey);
      g.stroke();
      g.fillStyle = "#8a4224";
      g.beginPath();
      g.ellipse(ex, ey, 6.2, 3.0, a, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    return;
  }

  if (id === "warm_narcissus") {
    const { topX, topY } = drawStemAndLeaves(g, "#445d3f", 606);
    const heads = [
      { x: topX - 18, y: topY - 12, s: 0.96, rot: -0.15 },
      { x: topX + 36, y: topY - 52, s: 0.80, rot: 0.25 },
    ];
    for (const h of heads) {
      g.save();
      g.translate(h.x, h.y);
      g.rotate(h.rot);
      g.scale(h.s, h.s);
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i / 6) * Math.PI * 2);
        g.translate(0, -34);
        drawVeinedPetal(g, 21, 38, "#e6dba8", "#f6f0dc", "#fcf9ef", "rgba(210,192,132,0.26)");
        g.restore();
      }
      // 暖金副冠杯
      const cup = g.createRadialGradient(0, 0, 3, 0, 0, 22);
      cup.addColorStop(0, "#c26c1c");
      cup.addColorStop(0.55, "#ebb238");
      cup.addColorStop(1, "#f7dc7a");
      g.fillStyle = cup;
      g.beginPath();
      g.arc(0, 0, 20, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#d68222";
      g.lineWidth = 2.2;
      g.stroke();
      g.restore();
    }
    return;
  }

  if (id === "frost_edelweiss") {
    const { topX, topY } = drawStemAndLeaves(g, "#526658", 707);
    const stars = [
      { x: topX - 2, y: topY - 26, s: 1.0 },
      { x: topX - 52, y: topY + 6, s: 0.68 },
      { x: topX + 54, y: topY - 6, s: 0.64 },
    ];
    for (const st of stars) {
      g.save();
      g.translate(st.x, st.y);
      g.scale(st.s, st.s);
      for (let i = 0; i < 9; i++) {
        g.save();
        g.rotate((i / 9) * Math.PI * 2 + (i % 2) * 0.08);
        g.translate(0, -34);
        drawVeinedPetal(g, 13, 40, "#bcc6ce", "#dfe6eb", "#f4f7f9", "rgba(255,255,255,0.45)");
        g.restore();
      }
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const r = k === 0 ? 0 : 10;
        g.fillStyle = k % 2 === 0 ? "#dfc16e" : "#c6a34c";
        g.beginPath();
        g.arc(Math.cos(a) * r, Math.sin(a) * r, 5.2, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    return;
  }

  // fir_red_berry: 冷杉红浆果松枝
  const { topX, topY } = drawStemAndLeaves(g, "#394836", 808, "fir");
  g.save();
  g.lineCap = "round";
  // 松针簇（两侧斜生深青+霜白尖）
  for (let i = 0; i < 42; i++) {
    const u = i / 41;
    const py = 400 - u * 290;
    const px = 256 + (topX - 256) * u;
    const spread = 24 + Math.sin(u * Math.PI) * 52;
    for (const side of [-1, 1]) {
      const ang = side * (0.45 + (i % 4) * 0.14);
      const ex = px + Math.sin(ang) * spread;
      const ey = py - Math.cos(ang) * spread * 0.72;
      g.strokeStyle = i % 3 === 0 ? "#3f654e" : "#224030";
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(ex, ey);
      g.stroke();
      if (i % 4 === 0) {
        g.strokeStyle = "rgba(232,242,248,0.48)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo((px + ex) * 0.5, (py + ey) * 0.5);
        g.lineTo(ex, ey);
        g.stroke();
      }
    }
  }
  // 饱满冬青红浆果簇（带高光与轻霜）
  const berries = [
    [topX - 28, 224, 12], [topX - 10, 210, 11], [topX - 20, 240, 10],
    [topX + 26, 268, 12], [topX + 42, 256, 10], [topX + 18, 286, 10],
    [topX - 6, 152, 11], [topX + 14, 162, 10],
  ];
  for (const [bx, by, br] of berries) {
    const bg = g.createRadialGradient(bx - br * 0.35, by - br * 0.35, 1.5, bx, by, br);
    bg.addColorStop(0, "#f27874");
    bg.addColorStop(0.45, "#b82528");
    bg.addColorStop(1, "#631015");
    g.fillStyle = bg;
    g.beginPath();
    g.arc(bx, by, br, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,244,240,0.72)";
    g.beginPath();
    g.arc(bx - br * 0.32, by - br * 0.32, br * 0.22, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export function getFlowerCutoutCanvas(id) {
  if (_cutoutCache.has(id)) return _cutoutCache.get(id);
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 512);
  paintFlowerOnContext(g, id);
  _cutoutCache.set(id, c);
  return c;
}

export function getFlowerAlbumCardUrl(id) {
  if (_cardCache.has(id)) return _cardCache.get(id);
  const spec = FLOWER_CATALOG.find((f) => f.id === id) || FLOWER_CATALOG[0];
  const w = 420;
  const h = 520;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");

  // 浅景深暗调胶片底色
  const bg = g.createLinearGradient(0, 0, w * 0.4, h);
  bg.addColorStop(0, spec.bgTop);
  bg.addColorStop(1, spec.bgBot);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // 柔和浅景深光斑（胶片散景）
  const rnd = makeRng(id.length * 9137 + 41);
  for (let i = 0; i < 9; i++) {
    const bx = rnd() * w;
    const by = rnd() * h * 0.78;
    const br = 24 + rnd() * 68;
    const rg = g.createRadialGradient(bx, by, 2, bx, by, br);
    rg.addColorStop(0, "rgba(248, 232, 202, 0.13)");
    rg.addColorStop(1, "rgba(248, 232, 202, 0)");
    g.fillStyle = rg;
    g.beginPath();
    g.arc(bx, by, br, 0, Math.PI * 2);
    g.fill();
  }

  // 主体暖侧逆光晕
  const spot = g.createRadialGradient(w * 0.50, h * 0.42, 16, w * 0.50, h * 0.42, w * 0.48);
  spot.addColorStop(0, "rgba(255, 240, 214, 0.18)");
  spot.addColorStop(1, "rgba(0, 0, 0, 0)");
  g.fillStyle = spot;
  g.fillRect(0, 0, w, h);

  // 叠加 512x512 透明花卉主体
  const cutout = getFlowerCutoutCanvas(id);
  g.drawImage(cutout, 18, 22, 384, 384);

  // 胶片暗角 + 细微胶片颗粒
  const vig = g.createRadialGradient(w * 0.5, h * 0.45, w * 0.24, w * 0.5, h * 0.48, w * 0.78);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(8,5,4,0.52)");
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);

  g.fillStyle = "rgba(255,248,236,0.035)";
  for (let i = 0; i < 650; i++) {
    g.fillRect(rnd() * w, rnd() * h, 1.4, 1.4);
  }

  // 底部复古相纸留白角标
  g.fillStyle = "rgba(244, 236, 222, 0.90)";
  g.font = '600 22px Georgia, "Noto Serif SC", serif';
  g.textAlign = "center";
  g.fillText(spec.name, w * 0.5, h - 54);
  g.fillStyle = "rgba(224, 211, 190, 0.72)";
  g.font = 'italic 13px Georgia, serif';
  g.fillText(spec.latin, w * 0.5, h - 30);

  const url = c.toDataURL("image/png");
  _cardCache.set(id, url);
  return url;
}

// ── 用户自传抠图花朵内存注册表（支持离线 dataURL 持久化） ──
const _customFlowerCanvases = new Map(); // id -> HTMLCanvasElement
const _customFlowerDataUrls = new Map(); // id -> compact dataURL
const _texCacheMaps = new Set(); // 追踪已创建的按 THREE 实例分桶的纹理 Map

export function isCustomFlowerId(id) {
  return typeof id === "string" && id.startsWith("custom_");
}

export function registerCustomFlower(id, cutoutCanvas, compactDataUrl = "") {
  if (!id || !cutoutCanvas) return;
  _customFlowerCanvases.set(id, cutoutCanvas);
  if (compactDataUrl) _customFlowerDataUrls.set(id, compactDataUrl);
  // 清理旧纹理缓存（若同 ID 重注册）
  for (const map of _texCacheMaps) {
    if (map.has(id)) {
      map.get(id).dispose?.();
      map.delete(id);
    }
  }
}

export function getCustomFlowerDataUrl(id) {
  return _customFlowerDataUrls.get(id) || "";
}

export function getFlowerCutoutForFly(id) {
  if (_customFlowerCanvases.has(id)) return _customFlowerCanvases.get(id);
  return getFlowerCutoutCanvas(id);
}

function createCanvasFromDataUrl(dataUrl) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const img = new Image();
  img.onload = () => {
    const g = c.getContext("2d");
    g.clearRect(0, 0, 256, 256);
    g.drawImage(img, 0, 0, 256, 256);
    for (const map of _texCacheMaps) {
      for (const tex of map.values()) {
        if (tex.image === c) tex.needsUpdate = true;
      }
    }
  };
  img.src = dataUrl;
  return c;
}

export function getFlowerThreeTexture(THREE, id) {
  let map = _texCache.get(THREE);
  if (!map) {
    map = new Map();
    _texCache.set(THREE, map);
    _texCacheMaps.add(map);
  }
  if (map.has(id)) return map.get(id);
  let srcCanvas = _customFlowerCanvases.get(id);
  if (!srcCanvas && _customFlowerDataUrls.has(id)) {
    srcCanvas = createCanvasFromDataUrl(_customFlowerDataUrls.get(id));
    _customFlowerCanvases.set(id, srcCanvas);
  }
  if (!srcCanvas) {
    srcCanvas = getFlowerCutoutCanvas(id);
  }
  const tex = new THREE.CanvasTexture(srcCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  map.set(id, tex);
  return tex;
}

// ── 窗台窄口玻璃花瓶外廓与内壁安全半径（与 room.js 1:1 共享单一真相源） ──
export const VASE_PROFILE = [
  [0.001, 0.000],
  [0.038, 0.002],
  [0.052, 0.048],
  [0.054, 0.102],
  [0.034, 0.148],
  [0.022, 0.182],
  [0.026, 0.212],
  [0.023, 0.214],
];

export function getVaseOuterRadius(y) {
  if (y <= VASE_PROFILE[0][1]) return VASE_PROFILE[0][0];
  const last = VASE_PROFILE[VASE_PROFILE.length - 1];
  if (y >= last[1]) return last[0];
  for (let i = 0; i < VASE_PROFILE.length - 1; i++) {
    const [r0, y0] = VASE_PROFILE[i];
    const [r1, y1] = VASE_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / Math.max(1e-6, y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return last[0];
}

export function getVaseInnerRadius(y) {
  // 扣除约 2.5mm 玻璃壁厚，确保物理绝对不穿玻璃壁
  return Math.max(0.008, getVaseOuterRadius(y) - 0.0025);
}

// ── 细分网格 + 自定义顶点着色器弯曲（支持花头与 3D 绿茎同步二阶弹簧弯曲）──
const STEM_BEND_VERT = /* glsl */ `
  uniform vec2 uSpringBend;
  uniform float uFlutter;
  uniform float uTime;
  uniform float uSeed;
  uniform float uRefHeight;
  varying float vH;
  varying vec3 vNormalV;

  void main() {
    vec3 p = position;
    float h = clamp(p.y / max(0.05, uRefHeight), 0.0, 1.2);
    vH = h;
    float w2 = h * h;
    float microSway = sin(uTime * 1.45 + uSeed * 6.2831) * uFlutter * w2;
    p.x += (uSpringBend.x + microSway) * w2;
    p.z += uSpringBend.y * w2;
    float bendMag = length(uSpringBend);
    p.y -= bendMag * bendMag * 0.10 * w2;
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const STEM_BEND_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uStemColor;
  varying float vH;
  varying vec3 vNormalV;

  void main() {
    vec3 N = normalize(vNormalV);
    vec3 L = normalize(vec3(0.45, 0.65, 0.62));
    float diff = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
    vec3 srgbStem = pow(max(uStemColor, vec3(0.0)), vec3(1.0 / 2.2));
    vec3 col = srgbStem * mix(0.68, 1.08, diff) * mix(0.86, 1.06, clamp(vH, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const FLOWER_HEAD_VERT = /* glsl */ `
  uniform vec2 uSpringBend;
  uniform float uCupCurl;
  uniform float uFlutter;
  uniform float uTime;
  uniform float uSeed;
  uniform vec3 uTipAnchor;
  uniform float uRefHeight;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 p = position;
    float cx = uv.x - 0.5;
    float cy = uv.y - 0.5;
    // 花瓣柔和兜杯曲率，360° 观察具立体花冠感
    float r2 = cx * cx + cy * cy;
    p.z += r2 * 2.2 * uCupCurl;

    // 把花头跟随茎顶锚点一起做二阶弹簧偏移（确保花头与茎顶 100% 严丝合缝衔接）
    float h = clamp(uTipAnchor.y / max(0.05, uRefHeight), 0.0, 1.2);
    float w2 = h * h;
    float microSway = sin(uTime * 1.45 + uSeed * 6.2831) * uFlutter * w2;
    vec3 worldOffset = vec3((uSpringBend.x + microSway) * w2, -dot(uSpringBend, uSpringBend) * 0.10 * w2, uSpringBend.y * w2);

    vec4 mvShifted = viewMatrix * (modelMatrix * vec4(p, 1.0) + vec4(worldOffset, 0.0));
    gl_Position = projectionMatrix * mvShifted;
  }
`;

const FLOWER_HEAD_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uUvMinY;
  uniform float uTintWarm;
  varying vec2 vUv;

  void main() {
    vec2 sampleUv = vec2(vUv.x, mix(uUvMinY, 1.0, vUv.y));
    vec4 tex = texture2D(uMap, sampleUv);
    if (tex.a < 0.34) discard;
    float shade = mix(0.90, 1.08, vUv.y);
    vec3 col = tex.rgb * shade * mix(vec3(1.0), vec3(1.02, 0.99, 0.95), uTintWarm);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const WRAP_PAPER_VERT = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WRAP_PAPER_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uBaseColor;
  uniform vec3 uSheenColor;
  uniform float uOpacity;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
    vec3 V = normalize(vViewDir);
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.4);
    // 暖雾面纸纵向折痕起伏与细腻纤维明暗
    float fold = 0.89 + 0.11 * sin(vUv.x * 20.0 + vUv.y * 2.2);
    float grain = 0.97 + 0.03 * sin(vUv.x * 95.0) * cos(vUv.y * 80.0);
    vec3 baseSrgb = pow(max(uBaseColor, vec3(0.0)), vec3(1.0 / 2.2));
    vec3 sheenSrgb = pow(max(uSheenColor, vec3(0.0)), vec3(1.0 / 2.2));
    vec3 col = mix(baseSrgb * fold * grain, sheenSrgb, fresnel * 0.30);
    // 柔和钳制亮度上限，严禁泛白或过曝
    col = min(col, vec3(0.91, 0.86, 0.78));
    float alpha = clamp(uOpacity + fresnel * 0.12, 0.40, 0.64);
    gl_FragColor = vec4(col, alpha);
  }
`;

// 螺旋束扎算法（三层穹顶式错落排布：内圈最高、中圈低 15%~22%、外圈低 30%~38% 并伏于花纸前口）
export function computeSpiralStemPose(index, totalCount) {
  const golden = 2.399963229728653; // 137.508°
  const t = totalCount <= 1 ? 0 : index / Math.max(1, totalCount - 1);
  const ringRatio = totalCount <= 1 ? 0 : Math.sqrt(index / Math.max(1, totalCount));
  const theta = index * golden;

  let tier = 0;
  let heightScale = 0.98;
  let spreadFactor = 0.16;
  let tilt = 0.08;
  if (totalCount <= 2) {
    tier = index === 0 ? 0 : 1;
    heightScale = index === 0 ? 0.98 : 0.80;
    spreadFactor = index === 0 ? 0.12 : 0.34;
    tilt = index === 0 ? 0.08 : 0.26;
  } else if (t < 0.26) {
    // 内圈主花：最高、居中挺拔
    tier = 0;
    const u = t / 0.26;
    heightScale = 1.00 - u * 0.05;
    spreadFactor = 0.10 + u * 0.20;
    tilt = 0.06 + u * 0.12;
  } else if (t < 0.62) {
    // 中圈花：下沉 15%~22%，柔和外倾
    tier = 1;
    const u = (t - 0.26) / 0.36;
    heightScale = 0.83 - u * 0.07;
    spreadFactor = 0.38 + u * 0.28;
    tilt = 0.24 + u * 0.16;
  } else {
    // 外圈花：下沉 30%~38%，贴着花纸前口绽放
    tier = 2;
    const u = (t - 0.62) / 0.38;
    heightScale = 0.68 - u * 0.09;
    spreadFactor = 0.72 + u * 0.28;
    tilt = 0.44 + u * 0.18;
  }

  const widthScale = (tier === 0 ? 1.06 : tier === 1 ? 1.00 : 0.95) + ((index * 17) % 5 - 2) * 0.025;
  // 严格收束于束腰安全半径 <= 0.015m，下方平行齐平裁切
  const waistRadius = 0.004 + ringRatio * 0.010;
  const cutStagger = (((index * 31) % 7) / 6 - 0.5) * 0.006; // 2~4mm 极轻自然错落
  return {
    tier,
    theta,
    tilt,
    ringRatio,
    spreadFactor,
    heightScale,
    widthScale,
    waistX: Math.cos(theta) * waistRadius,
    waistZ: Math.sin(theta) * waistRadius,
    cutStagger,
    bowCurve: 0.04 + ringRatio * 0.05,
    cupCurl: 0.065 + ((index % 3) * 0.018),
    seed: ((index + 1) * 0.371) % 1,
  };
}

// 通用弯曲绿叶几何体（用于工坊衬叶与木屋瓶口叶领）
function createCurvedLeafGeometry(THREE, length = 0.14, width = 0.048, arch = 0.028) {
  const geo = new THREE.PlaneGeometry(width, length, 4, 8);
  geo.translate(0, length * 0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const v = Math.max(0, Math.min(1, y / Math.max(1e-4, length)));
    const profile = Math.sin(Math.pow(v, 0.78) * Math.PI);
    const nx = x * profile;
    const cup = (nx * nx) / Math.max(1e-4, width * width) * width * 0.28;
    const bendZ = Math.sin(v * Math.PI * 0.85) * arch - v * v * arch * 0.65;
    p.setXYZ(i, nx, y, bendZ + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

// 工坊 3D 螺旋花枝：束腰下方整齐并拢深绿茎束 + 束腰上方三层错落穹顶花冠 + 绿叶填缝
export function createFlowerStemMesh(THREE, flowerId, pose, { baseHeight = 0.84, baseWidth = 0.45 } = {}) {
  const custom = isCustomFlowerId(flowerId);
  const spec = FLOWER_CATALOG.find((f) => f.id === flowerId);
  // 强制实体深植物绿（#2E4728 ~ #3D5934），严禁浅白发灰
  const DEEP_STEM_PALETTE = ["#2e4728", "#33502c", "#375530", "#3b5933"];
  const stemHex = spec?.stemTint === "#5a4236"
    ? "#453a2c"
    : DEEP_STEM_PALETTE[Math.floor(pose.seed * DEEP_STEM_PALETTE.length) % DEEP_STEM_PALETTE.length];

  const tipY = baseHeight * pose.heightScale;
  const spreadR = (0.04 + (pose.spreadFactor ?? pose.ringRatio) * 0.30) * (baseHeight / 0.84);
  const cosT = Math.cos(pose.theta);
  const sinT = Math.sin(pose.theta);

  // 束腰下方 y ∈ [-0.34, 0.0] 严格并拢、平行齐平裁切，让花冠占据整束总高 45%~55%
  const pBot = new THREE.Vector3(pose.waistX * 0.92, -0.34 + (pose.cutStagger || 0), pose.waistZ * 0.92);
  const pWaist = new THREE.Vector3(pose.waistX, 0.0, pose.waistZ);
  const pMid = new THREE.Vector3(
    pose.waistX + cosT * spreadR * 0.46,
    tipY * 0.48,
    pose.waistZ + sinT * spreadR * 0.46,
  );
  const pTip = new THREE.Vector3(
    pose.waistX + cosT * spreadR,
    tipY,
    pose.waistZ + sinT * spreadR,
  );

  const curve = new THREE.CatmullRomCurve3([pBot, pWaist, pMid, pTip]);
  const stemGeo = new THREE.TubeGeometry(curve, 24, 0.0095, 7, false);

  const sharedSpring = new THREE.Vector2(0, 0);
  const sharedTime = { value: 0 };
  const sharedFlutter = { value: 0.016 };

  const stemMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpringBend: { value: sharedSpring },
      uFlutter: sharedFlutter,
      uTime: sharedTime,
      uSeed: { value: pose.seed },
      uRefHeight: { value: baseHeight },
      uStemColor: { value: new THREE.Color(stemHex) },
    },
    vertexShader: STEM_BEND_VERT,
    fragmentShader: STEM_BEND_FRAG,
    side: THREE.FrontSide,
    transparent: false,
    depthWrite: true,
  });
  const stemMesh = new THREE.Mesh(stemGeo, stemMat);
  stemMesh.renderOrder = 1;
  stemMesh.userData.isStudioStem = true;
  stemMesh.userData.noBatch = true;

  // 12x12 细分立体花头（安装于茎顶 pTip，renderOrder = 2）
  const headSize = baseWidth * pose.widthScale * (custom ? 0.92 : 1.06);
  const headGeo = new THREE.PlaneGeometry(headSize, headSize, 12, 12);
  const headMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: getFlowerThreeTexture(THREE, flowerId) },
      uUvMinY: { value: custom ? 0.0 : 0.34 },
      uSpringBend: { value: sharedSpring },
      uCupCurl: { value: pose.cupCurl },
      uFlutter: sharedFlutter,
      uTime: sharedTime,
      uSeed: { value: pose.seed },
      uTipAnchor: { value: pTip.clone() },
      uRefHeight: { value: baseHeight },
      uTintWarm: { value: custom ? 0.12 : 0.24 },
    },
    vertexShader: FLOWER_HEAD_VERT,
    fragmentShader: FLOWER_HEAD_FRAG,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
  });

  const headPivot = new THREE.Group();
  headPivot.position.copy(pTip);
  headPivot.rotation.order = "YXZ";
  headPivot.rotation.y = -pose.theta + Math.PI * 0.5;
  headPivot.rotation.x = -0.26 - (pose.tier || 0) * 0.20 - pose.ringRatio * 0.16;
  headPivot.userData.isBloomHead = true;

  const mainHead = new THREE.Mesh(headGeo, headMat);
  mainHead.renderOrder = 2;
  mainHead.userData.isBloomHead = true;
  mainHead.userData.noBatch = true;
  const crossHead = new THREE.Mesh(headGeo, headMat);
  crossHead.rotation.y = Math.PI * 0.44;
  crossHead.scale.set(0.84, 0.94, 0.84);
  crossHead.renderOrder = 2;
  crossHead.userData.isBloomHead = true;
  crossHead.userData.noBatch = true;
  headPivot.add(mainHead, crossHead);

  const extraDisposables = [];
  const pivot = new THREE.Group();
  pivot.add(stemMesh, headPivot);

  // 中/外圈花枝附带深绿衬叶填缝，令花冠饱满自然（renderOrder = 2）
  if ((pose.tier ?? 1) >= 1) {
    const leafGeo = createCurvedLeafGeometry(THREE, 0.16, 0.056, 0.032);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x314e2b,
      roughness: 0.80,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const leafPos = curve.getPoint(0.76);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.copy(leafPos);
    leaf.rotation.order = "YXZ";
    leaf.rotation.y = -pose.theta + Math.PI * 0.5 + (pose.seed > 0.5 ? 0.45 : -0.45);
    leaf.rotation.x = 0.68 + pose.ringRatio * 0.28;
    leaf.renderOrder = 2;
    leaf.userData.noBatch = true;
    pivot.add(leaf);
    extraDisposables.push(leafGeo, leafMat);
  }

  // 对外保持统一的 uniforms 接口供 bouquet-studio.js 弹簧循环驱动
  const uniforms = {
    uSpringBend: { value: sharedSpring },
    uTime: sharedTime,
    uFlutter: sharedFlutter,
  };

  return {
    pivot,
    uniforms,
    dispose: () => {
      stemGeo.dispose();
      stemMat.dispose();
      headGeo.dispose();
      headMat.dispose();
      for (const d of extraDisposables) d.dispose();
    },
  };
}

// 丝带蝴蝶结与微飘丝带尾（工坊束腰与木屋玻璃瓶颈共用）
function buildRibbonBow(THREE, ribbonColor, { ringRadius = 0.032, tubeRadius = 0.008, y = 0.0, scale = 1.0 } = {}) {
  const grp = new THREE.Group();
  const disposables = [];
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.40,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  disposables.push(ribMat);

  const bandGeo = new THREE.TorusGeometry(ringRadius, tubeRadius, 10, 28);
  bandGeo.rotateX(Math.PI / 2);
  const band = new THREE.Mesh(bandGeo, ribMat);
  band.position.y = y;
  band.userData.noBatch = true;
  grp.add(band);
  disposables.push(bandGeo);

  const knotGeo = new THREE.SphereGeometry(0.015 * scale, 10, 8);
  const knot = new THREE.Mesh(knotGeo, ribMat);
  knot.position.set(0, y, ringRadius + 0.006 * scale);
  grp.add(knot);
  disposables.push(knotGeo);

  const loopGeo = new THREE.TorusGeometry(0.036 * scale, 0.0085 * scale, 8, 18);
  for (const side of [-1, 1]) {
    const lp = new THREE.Mesh(loopGeo, ribMat);
    lp.position.set(side * 0.035 * scale, y + 0.006 * scale, ringRadius + 0.005 * scale);
    lp.rotation.set(0.16, side * 0.30, side * 0.25);
    lp.scale.set(1.25, 0.72, 0.62);
    grp.add(lp);

    const tailGeo = new THREE.PlaneGeometry(0.020 * scale, 0.145 * scale, 1, 6);
    const tp = tailGeo.attributes.position;
    for (let k = 0; k < tp.count; k++) {
      const ty = tp.getY(k);
      const u = 0.5 - ty / (0.145 * scale);
      tp.setX(k, tp.getX(k) + side * Math.sin(u * 2.2) * 0.012 * scale);
      tp.setZ(k, Math.sin(u * 3.0) * 0.008 * scale);
    }
    tailGeo.computeVertexNormals();
    const tail = new THREE.Mesh(tailGeo, ribMat);
    tail.position.set(side * 0.020 * scale, y - 0.070 * scale, ringRadius + 0.008 * scale);
    tail.rotation.z = side * 0.15;
    grp.add(tail);
    disposables.push(tailGeo);
  }
  disposables.push(loopGeo);

  return { group: grp, disposables };
}

// 单片弧形褶皱纸片构造器（废除封闭圆锥，支持后高前低 V 字敞口与束腰短裙摆）
function buildFoldedPaperSheetGeometry(THREE, {
  centerAngle = Math.PI,
  arcSpan = 1.55,
  yBottom = -0.095,
  yTop = 0.84,
  radiusWaist = 0.028,
  radiusBottom = 0.062,
  radiusTop = 0.39,
  foldFreq = 4.0,
  foldAmp = 0.024,
  flareOut = 0.0,
  scallopAmp = 0.045,
  scale = 1.0,
} = {}) {
  const segU = 18;
  const segV = 14;
  const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 across arc
    const v = uv.getY(i); // 0..1 bottom..top
    const centeredU = u - 0.5; // -0.5..0.5
    const angle = centerAngle + centeredU * arcSpan;

    // 高度从 yBottom 到 yTop，顶部中段微微上扬成自然纸瓣轮廓
    const scallop = Math.cos(centeredU * Math.PI) * scallopAmp * Math.pow(v, 1.5);
    const y = (yBottom + (yTop - yBottom) * v + scallop) * scale;

    let r;
    if (y < 0) {
      const s = Math.min(1, Math.abs(y) / Math.max(0.02, Math.abs(yBottom) * scale));
      r = (radiusWaist + (radiusBottom - radiusWaist) * Math.pow(s, 0.85)) * scale;
      r += Math.sin(u * Math.PI * (foldFreq + 1.0)) * 0.008 * s * scale;
    } else {
      const h = Math.min(1, y / Math.max(0.05, yTop * scale));
      // 束腰贴紧 → 上部优雅舒展，前侧纸片顶部略外翻托出花头
      const curveR = radiusWaist + (radiusTop - radiusWaist) * Math.pow(h, 0.88) + flareOut * Math.pow(h, 2.2);
      const crease = Math.sin(u * Math.PI * foldFreq + h * 1.4) * foldAmp * h;
      r = (curveR + crease) * scale;
    }

    const x = Math.sin(angle) * r;
    const z = Math.cos(angle) * r;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 工坊多片叠压暖色半透明褶皱花纸（后高前低 V 形敞口，绝不用封闭白锥；严格分层 renderOrder）
export function createBouquetWrapGroup(THREE, wrapStyleId, { scale = 1.0 } = {}) {
  const style = WRAP_STYLES.find((w) => w.id === wrapStyleId) || WRAP_STYLES[0];
  const grp = new THREE.Group();
  grp.name = "bouquet-wrap-group";
  if (style.id === "none") return { group: grp, dispose: () => {} };

  const disposables = [];
  const baseOpacity = style.id === "pearl" ? 0.47 : 0.54;

  const makeSheetMat = (opacityMul = 1.0) => new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(style.paperColor) },
      uSheenColor: { value: new THREE.Color(style.sheenColor) },
      uOpacity: { value: baseOpacity * opacityMul },
    },
    vertexShader: WRAP_PAPER_VERT,
    fragmentShader: WRAP_PAPER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  // 5 片高低错落褶皱纸片：3 片后层衬托（renderOrder=0）+ 2 片前侧低领 V 字外翻托花（renderOrder=3）
  const sheetSpecs = [
    // 后中主衬片（略高于花冠背衬）
    { centerAngle: Math.PI, arcSpan: 1.40, yBottom: -0.09, yTop: 0.84, radiusWaist: 0.028, radiusBottom: 0.058, radiusTop: 0.36, foldFreq: 4.0, foldAmp: 0.024, scallopAmp: 0.055, renderOrder: 0, opMul: 1.04 },
    // 后左扇面片
    { centerAngle: Math.PI + 0.62, arcSpan: 1.50, yBottom: -0.095, yTop: 0.78, radiusWaist: 0.030, radiusBottom: 0.062, radiusTop: 0.38, foldFreq: 3.5, foldAmp: 0.022, scallopAmp: 0.045, renderOrder: 0, opMul: 0.98 },
    // 后右扇面片
    { centerAngle: Math.PI - 0.62, arcSpan: 1.50, yBottom: -0.095, yTop: 0.76, radiusWaist: 0.030, radiusBottom: 0.062, radiusTop: 0.38, foldFreq: 3.5, foldAmp: 0.022, scallopAmp: 0.045, renderOrder: 0, opMul: 0.98 },
    // 前左低领 V 字外翻托花片（前中留出 V 形敞口让花头自然溢出）
    { centerAngle: -0.96, arcSpan: 1.38, yBottom: -0.105, yTop: 0.44, radiusWaist: 0.029, radiusBottom: 0.064, radiusTop: 0.31, foldFreq: 3.0, foldAmp: 0.018, flareOut: 0.065, scallopAmp: 0.025, renderOrder: 3, opMul: 0.92 },
    // 前右低领 V 字外翻托花片
    { centerAngle: 0.96, arcSpan: 1.38, yBottom: -0.105, yTop: 0.42, radiusWaist: 0.029, radiusBottom: 0.064, radiusTop: 0.32, foldFreq: 3.0, foldAmp: 0.018, flareOut: 0.065, scallopAmp: 0.025, renderOrder: 3, opMul: 0.92 },
  ];

  for (let i = 0; i < sheetSpecs.length; i++) {
    const sp = sheetSpecs[i];
    const geo = buildFoldedPaperSheetGeometry(THREE, { ...sp, scale });
    const mat = makeSheetMat(sp.opMul);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `bouquet-wrap-sheet-${i}`;
    mesh.renderOrder = sp.renderOrder;
    mesh.userData.noBatch = true;
    grp.add(mesh);
    disposables.push(geo, mat);
  }

  // 束腰丝带环 + 蝴蝶结（紧扎在 y=0.0 捏褶束腰处，renderOrder = 4 最前层）
  const bow = buildRibbonBow(THREE, style.ribbonColor, {
    ringRadius: 0.032 * scale,
    tubeRadius: 0.0085 * scale,
    y: 0.0,
    scale,
  });
  bow.group.traverse((obj) => {
    if (obj.isMesh) obj.renderOrder = 4;
  });
  grp.add(bow.group);
  disposables.push(...bow.disposables);

  return {
    group: grp,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

// ── 木屋窗台窄口玻璃花瓶插花构建器（真实桌花黄金比例：露出高度 ≈ 0.9~1.15x 瓶高 + 大花头 + 粗深绿茎 + 瓶口叶领 + 拆纸保留外圈丝带）──
export function buildCabinVaseBouquet(THREE, recipe) {
  const root = new THREE.Group();
  root.name = "cabin-custom-bouquet";
  root.userData.noBatch = true;
  if (!recipe || !Array.isArray(recipe.stems) || recipe.stems.length === 0) {
    return { group: root, dispose: () => {} };
  }
  const disposables = [];
  const stems = recipe.stems.slice(0, 14);
  const stemMeshes = [];
  const DEEP_VASE_STEMS = [0x2e4728, 0x33502c, 0x375530, 0x3d5934];

  stems.forEach((flowerId, idx) => {
    const pose = computeSpiralStemPose(idx, stems.length);
    const custom = isCustomFlowerId(flowerId);
    const spec = FLOWER_CATALOG.find((f) => f.id === flowerId);
    const stemColorHex = spec?.stemTint === "#5a4236"
      ? 0x453a2c
      : DEEP_VASE_STEMS[idx % DEEP_VASE_STEMS.length];

    const cosT = Math.cos(pose.theta);
    const sinT = Math.sin(pose.theta);
    const ring = pose.ringRatio;

    // 1) 水下底部（y=0.012m，严格位于瓶腹内径 55% 以内）
    const rBot = (0.004 + ring * 0.014);
    const pBot = new THREE.Vector3(-cosT * rBot, 0.012, -sinT * rBot);
    // 2) 瓶腹中段（y=0.095m）
    const rBelly = (0.003 + ring * 0.012);
    const pBelly = new THREE.Vector3(-cosT * rBelly * 0.4, 0.095, -sinT * rBelly * 0.4);
    // 3) 瓶颈入收束点（y=0.150m）
    const rNeckIn = Math.min(getVaseInnerRadius(0.150) * 0.50, 0.003 + ring * 0.0075);
    const pNeckIn = new THREE.Vector3(cosT * rNeckIn * 0.6, 0.150, sinT * rNeckIn * 0.6);
    // 4) 最窄瓶颈硬收束点（y=0.182m，r <= 52% 内径，绝不穿玻璃壁）
    const rNeck = Math.min(getVaseInnerRadius(0.182) * 0.50, 0.002 + ring * 0.007);
    const pNeck = new THREE.Vector3(cosT * rNeck, 0.182, sinT * rNeck);
    // 5) 瓶口出口点（y=0.214m，r <= 54% 内径，100% 穿过瓶口内部）
    const rRim = Math.min(getVaseInnerRadius(0.214) * 0.52, 0.003 + ring * 0.0085);
    const pRim = new THREE.Vector3(cosT * rRim, 0.214, sinT * rRim);
    // 6) 越过瓶口后三层饱满紧凑桌花穹顶（露出瓶口总高控制在 0.90x~1.15x 瓶高，绝不拉成长签）
    const tierDrop = pose.tier === 0 ? 0.0 : pose.tier === 1 ? 0.036 : 0.068;
    const tipY = 0.342 - tierDrop - ring * 0.016;
    const tipR = 0.014 + (pose.spreadFactor ?? ring) * 0.068;
    const pMidOut = new THREE.Vector3(
      cosT * (rRim + tipR * 0.48),
      0.232 + (tipY - 0.232) * 0.46,
      sinT * (rRim + tipR * 0.48),
    );
    const pTip = new THREE.Vector3(cosT * tipR, tipY, sinT * tipR);

    const curve = new THREE.CatmullRomCurve3([pBot, pBelly, pNeckIn, pNeck, pRim, pMidOut, pTip]);
    // 真实植物花茎粗细（直径约 3.4 mm，半径 0.0017 m）
    const stemGeo = new THREE.TubeGeometry(curve, 28, 0.0017, 7, false);

    // 几何硬钳位安全网：确保瓶底至瓶口段（y ∈ [0.005, 0.216]）全部顶点径向距离 <= 0.60 * getVaseInnerRadius(y)
    const posAttr = stemGeo.attributes.position;
    for (let vi = 0; vi < posAttr.count; vi++) {
      const vx = posAttr.getX(vi);
      const vy = posAttr.getY(vi);
      const vz = posAttr.getZ(vi);
      if (vy >= 0.005 && vy <= 0.216) {
        const maxR = getVaseInnerRadius(vy) * 0.60;
        const curR = Math.hypot(vx, vz);
        if (curR > maxR && curR > 1e-6) {
          const s = maxR / curR;
          posAttr.setXYZ(vi, vx * s, vy, vz * s);
        }
      }
    }
    stemGeo.computeVertexNormals();

    const stemMat = new THREE.MeshStandardMaterial({
      color: stemColorHex,
      roughness: 0.82,
      metalness: 0.0,
      transparent: false,
      depthWrite: true,
    });
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.name = `vase-stem-${idx}`;
    stemMesh.userData.isVaseStem = true;
    stemMesh.userData.noBatch = true;
    root.add(stemMesh);
    stemMeshes.push(stemMesh);
    disposables.push(stemGeo, stemMat);

    // 放大 1.8x~2.2x 的饱满立体花头（世界视觉花径约 5.2~7.0 cm，与玻璃瓶身协调簇拥）
    const headSize = (custom ? 0.145 : 0.172) * pose.widthScale;
    const headGeo = new THREE.PlaneGeometry(headSize, headSize, 8, 8);
    const hp = headGeo.attributes.position;
    for (let hi = 0; hi < hp.count; hi++) {
      const hx = hp.getX(hi) / Math.max(0.01, headSize);
      const hy = hp.getY(hi) / Math.max(0.01, headSize);
      hp.setZ(hi, (hx * hx + hy * hy) * 0.018);
    }
    headGeo.computeVertexNormals();

    const headMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: getFlowerThreeTexture(THREE, flowerId) },
        uUvMinY: { value: custom ? 0.0 : 0.34 },
        uSpringBend: { value: new THREE.Vector2(0, 0) },
        uCupCurl: { value: 0.016 },
        uFlutter: { value: 0.0 },
        uTime: { value: 0.0 },
        uSeed: { value: pose.seed },
        uTipAnchor: { value: pTip.clone() },
        uRefHeight: { value: 0.35 },
        uTintWarm: { value: 0.16 },
      },
      vertexShader: FLOWER_HEAD_VERT,
      fragmentShader: FLOWER_HEAD_FRAG,
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
    });

    const headPivot = new THREE.Group();
    headPivot.position.copy(pTip);
    headPivot.rotation.order = "YXZ";
    headPivot.rotation.y = -pose.theta + Math.PI * 0.5;
    headPivot.rotation.x = -0.24 - (pose.tier || 0) * 0.22 - ring * 0.18;

    const mainHead = new THREE.Mesh(headGeo, headMat);
    mainHead.userData.noBatch = true;
    const crossHead = new THREE.Mesh(headGeo, headMat);
    crossHead.rotation.y = Math.PI * 0.45;
    crossHead.scale.set(0.84, 0.94, 0.84);
    crossHead.userData.noBatch = true;
    headPivot.add(mainHead, crossHead);
    root.add(headPivot);
    disposables.push(headGeo, headMat);
  });

  // 瓶口深绿衬叶领（6 片柔和外展弯曲绿叶环绕瓶沿，遮住瓶颈汇拢单薄感，且不侵入瓶内）
  const collarGroup = new THREE.Group();
  collarGroup.name = "vase-rim-foliage";
  const collarLeafGeo = createCurvedLeafGeometry(THREE, 0.072, 0.032, 0.020);
  const collarLeafMat = new THREE.MeshStandardMaterial({
    color: 0x2f4b28,
    roughness: 0.80,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  for (let li = 0; li < 6; li++) {
    const a = (li / 6) * Math.PI * 2 + 0.28;
    const lf = new THREE.Mesh(collarLeafGeo, collarLeafMat);
    lf.position.set(Math.cos(a) * 0.018, 0.218 + (li % 2) * 0.008, Math.sin(a) * 0.018);
    lf.rotation.order = "YXZ";
    lf.rotation.y = -a + Math.PI * 0.5;
    lf.rotation.x = 0.82 + (li % 2) * 0.16;
    lf.scale.setScalar(0.92 + (li % 3) * 0.09);
    lf.userData.noBatch = true;
    collarGroup.add(lf);
  }
  root.add(collarGroup);
  disposables.push(collarLeafGeo, collarLeafMat);

  // 拆纸插水、保留丝带：若玩家在工坊开启了包扎，将同色丝带蝴蝶结优雅系在玻璃花瓶瓶颈外圈（绝不塞花纸进瓶口）
  if (recipe.wrapStyle && recipe.wrapStyle !== "none") {
    const style = WRAP_STYLES.find((w) => w.id === recipe.wrapStyle);
    if (style) {
      const neckBow = buildRibbonBow(THREE, style.ribbonColor, {
        ringRadius: 0.0245,
        tubeRadius: 0.0026,
        y: 0.186,
        scale: 0.34,
      });
      neckBow.group.name = "vase-neck-ribbon";
      // 蝴蝶结朝向木屋室内观察视角（-X 方向）
      neckBow.group.rotation.y = -Math.PI * 0.5;
      root.add(neckBow.group);
      disposables.push(...neckBow.disposables);
    }
  }

  root.userData.stemMeshes = stemMeshes;
  return {
    group: root,
    dispose: () => {
      for (const d of disposables) d.dispose?.();
    },
  };
}

export function loadSavedBouquetRecipe() {
  try {
    const raw = window.localStorage.getItem(BOUQUET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.stems)) return null;
    const customMap = parsed.customFlowers && typeof parsed.customFlowers === "object" ? parsed.customFlowers : {};
    for (const [cid, dataUrl] of Object.entries(customMap)) {
      if (isCustomFlowerId(cid) && typeof dataUrl === "string" && dataUrl.startsWith("data:image/")) {
        _customFlowerDataUrls.set(cid, dataUrl);
      }
    }
    const validBuiltIn = new Set(FLOWER_CATALOG.map((f) => f.id));
    const stems = parsed.stems
      .filter((id) => validBuiltIn.has(id) || (isCustomFlowerId(id) && (_customFlowerCanvases.has(id) || _customFlowerDataUrls.has(id))))
      .slice(0, 14);
    const wrapStyle = WRAP_STYLES.some((w) => w.id === parsed.wrapStyle) ? parsed.wrapStyle : "none";
    return { stems, wrapStyle };
  } catch (_) {
    return null;
  }
}

export function saveBouquetRecipe(recipe) {
  try {
    if (!recipe || !Array.isArray(recipe.stems) || recipe.stems.length === 0) {
      window.localStorage.removeItem(BOUQUET_STORAGE_KEY);
      return;
    }
    const stems = recipe.stems.slice(0, 14);
    const customFlowers = {};
    let totalBytes = 0;
    const MAX_CUSTOM_BYTES = 1_400_000;
    for (const id of stems) {
      if (isCustomFlowerId(id) && !customFlowers[id]) {
        const du = _customFlowerDataUrls.get(id);
        if (du && totalBytes + du.length <= MAX_CUSTOM_BYTES) {
          customFlowers[id] = du;
          totalBytes += du.length;
        }
      }
    }
    const payload = JSON.stringify({
      stems,
      wrapStyle: recipe.wrapStyle || "none",
      customFlowers,
      updatedAt: Date.now(),
    });
    window.localStorage.setItem(BOUQUET_STORAGE_KEY, payload);
  } catch (_) {
    // 若 localStorage 超配额，降级仅保存内置花材避免抛异常
    try {
      const validBuiltIn = new Set(FLOWER_CATALOG.map((f) => f.id));
      const fallbackStems = (recipe?.stems || []).filter((id) => validBuiltIn.has(id)).slice(0, 14);
      window.localStorage.setItem(BOUQUET_STORAGE_KEY, JSON.stringify({
        stems: fallbackStems,
        wrapStyle: recipe?.wrapStyle || "none",
        updatedAt: Date.now(),
      }));
    } catch (__) {}
  }
}
