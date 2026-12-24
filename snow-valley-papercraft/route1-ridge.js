import * as THREE from 'three';
import {
  createPaperMat,
  makeSoftGlowHalo,
  makeGroundWarmDecal,
  makeCutoutStandee,
  makeSlottedPine,
  makeSnowHillCutout,
  Spring,
  registerRouteCutoutSlot,
  makeRouteCutoutCard,
} from './paper-world-core.js';

/**
 * 路线 1 · 北岭星穹缆车与观星台线 (`route1-ridge.js`)
 * 100% 沿用现有立体书手绘水彩纸艺风格（棉浆哑光纸面 + 奶油模切纸边 + 折痕弹簧弹起 + 柔光晕贴花，零写实穿帮）：
 * 1. 主干道木屋右侧岔路翻折指路牌（北岭星穹缆车 ↗）
 * 2. 雪顶原木缆车站 + 双股麻绳空中索道 + 红金折纸缆车吊厢（可承载小旅人滑升登岭）
 * 3. 阶梯折纸悬崖雪坡 + 蜿蜒雪径 + 手绘十字插接雪松 + 暖灯与木栅栏
 * 4. 旋转木格纸风车塔（点击加速旋转并吹落一阵纸艺雪花）
 * 5. 八角星空转盘（Volvelle）观星台 + 咬合黄铜齿轮 + 黄铜望远镜（点击旋转星盘切换 4 态水彩夜空与 5 颗流星雨）
 * 6. 雪顶回声铜钟亭（点击摇响铜钟 + 3 层烫金纸艺声波环外扩 + 三段衰减空谷回声）
 */

export const RIDGE_SKY_MODES = [
  { id: 'aurora',   label: '翠绿极光夜', note: '转动黄铜星空转盘，翠绿与淡紫的水彩极光在北岭雪峰上空缓缓舒展！', bgHex: 0x26395c },
  { id: 'milkyway', label: '银河星海夜', note: '星盘咔哒啮合——璀璨的纸艺银河斜跨夜空，千点鎏金星尘闪耀山谷！', bgHex: 0x1c2848 },
  { id: 'meteor',   label: '五星流星雨', note: '转盘定格流星刻度！五颗拖着金尾的手绘纸艺流星接连划过极光天穹！', bgHex: 0x202d50 },
  { id: 'moon',     label: '霜月满穹夜', note: '一轮温润淡金满月自雪峰后升起，整条北岭雪道洒满清澈银蓝月晕！', bgHex: 0x2b3c60 },
];

/* ==================== 1. 手绘水彩卡纸贴图生成器 ==================== */
function makeSignboardTex(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const ctx = c.getContext('2d');
  // 奶油白模切纸边 + 温润胡桃木底板
  ctx.fillStyle = '#faf5ea';
  ctx.beginPath(); ctx.roundRect(4, 4, 504, 152, 22); ctx.fill();
  ctx.fillStyle = '#734f33';
  ctx.beginPath(); ctx.roundRect(14, 14, 484, 132, 16); ctx.fill();
  for (let y = 20; y < 140; y += 12) {
    ctx.fillStyle = y % 24 === 0 ? 'rgba(54,32,18,0.22)' : 'rgba(160,118,76,0.16)';
    ctx.fillRect(18, y, 476, 4);
  }
  ctx.strokeStyle = '#e8c472';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 112);
  ctx.fillStyle = '#fdf6e4';
  ctx.font = 'bold 42px "Kaiti SC", "STKaiti", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 82);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeTimberWallTex(withWindows = 2) {
  const w = 512, h = 320;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b6242';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 26) {
    ctx.fillStyle = (Math.floor(y / 26) % 2 === 0) ? '#976c4a' : '#7f5739';
    ctx.fillRect(0, y, w, 23);
    ctx.fillStyle = '#533520';
    ctx.fillRect(0, y + 23, w, 3);
  }
  // 半木构斜撑木框
  ctx.strokeStyle = '#4e311d';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  // 底部石砌基座
  ctx.fillStyle = '#7e7d82';
  ctx.fillRect(0, h - 54, w, 54);
  for (let x = 0; x < w; x += 48) {
    ctx.fillStyle = (x / 48) % 2 === 0 ? '#97949a' : '#6c6b72';
    ctx.fillRect(x + 3, h - 50, 42, 22);
    ctx.fillRect(x + 18, h - 25, 42, 22);
  }
  const drawWin = (wx, wy, ww, wh) => {
    ctx.fillStyle = '#482c1a';
    ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
    const wg = ctx.createRadialGradient(wx + ww * 0.5, wy + wh * 0.55, 6, wx + ww * 0.5, wy + wh * 0.5, ww * 0.7);
    wg.addColorStop(0, '#fff7cc');
    wg.addColorStop(0.55, '#f9c768');
    wg.addColorStop(1, '#d6893a');
    ctx.fillStyle = wg;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = '#4f311d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy); ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.5); ctx.lineTo(wx + ww, wy + wh * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#f8f5ee';
    ctx.beginPath(); ctx.ellipse(wx + ww * 0.5, wy + wh + 5, ww * 0.54, 8, 0, 0, Math.PI * 2); ctx.fill();
  };
  if (withWindows === 2) {
    drawWin(82, 86, 98, 110);
    drawWin(w - 180, 86, 98, 110);
  } else if (withWindows === 1) {
    drawWin(w * 0.5 - 56, 86, 112, 112);
  }
  ctx.strokeStyle = '#e5dac6';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeGondolaSideTex() {
  const w = 512, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  // 绯红哑光卡纸底色 + 烫金腰线
  ctx.fillStyle = '#b9342d';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#992520';
  ctx.fillRect(0, h * 0.64, w, h * 0.36);
  ctx.fillStyle = '#e8c068';
  ctx.fillRect(0, h * 0.60, w, 12);
  ctx.fillRect(0, 14, w, 8);
  // 3 扇圆角暖光车窗
  for (let i = 0; i < 3; i++) {
    const wx = 34 + i * 154;
    const wy = 40, ww = 132, wh = 98;
    ctx.fillStyle = '#681a17';
    ctx.beginPath(); ctx.roundRect(wx - 5, wy - 5, ww + 10, wh + 10, 14); ctx.fill();
    const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    g.addColorStop(0, '#fff4c2');
    g.addColorStop(1, '#f4b856');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(wx, wy, ww, wh, 10); ctx.fill();
    ctx.strokeStyle = '#d9b05c';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.strokeStyle = '#f2e8d4';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeStarVolvelleTex() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const cx = s * 0.5, cy = s * 0.5;

  // 外圈黄铜齿轮齿盘底 + 午夜蓝星图纸面
  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = '#d4a64c';
  ctx.beginPath(); ctx.arc(cx, cy, 248, 0, Math.PI * 2); ctx.fill();
  const skyG = ctx.createRadialGradient(cx, cy, 18, cx, cy, 224);
  skyG.addColorStop(0, '#20345c');
  skyG.addColorStop(0.68, '#162547');
  skyG.addColorStop(1, '#0f1a36');
  ctx.fillStyle = skyG;
  ctx.beginPath(); ctx.arc(cx, cy, 224, 0, Math.PI * 2); ctx.fill();

  // 烫金同心圆与 12 宫经线
  ctx.strokeStyle = 'rgba(242, 208, 130, 0.78)';
  ctx.lineWidth = 2.5;
  for (const r of [64, 128, 186, 214, 224]) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
    ctx.stroke();
  }
  // 4 个象限的星座连线与金星
  const constellations = [
    [[0.22, 0.30], [0.34, 0.25], [0.42, 0.33], [0.37, 0.43]],
    [[0.64, 0.24], [0.74, 0.30], [0.70, 0.42], [0.60, 0.38]],
    [[0.24, 0.68], [0.36, 0.62], [0.44, 0.72], [0.32, 0.78]],
    [[0.62, 0.66], [0.72, 0.60], [0.79, 0.72], [0.68, 0.77]],
  ];
  ctx.strokeStyle = 'rgba(252, 226, 156, 0.85)';
  ctx.lineWidth = 2.2;
  for (const poly of constellations) {
    ctx.beginPath();
    poly.forEach(([ux, uy], i) => {
      if (i === 0) ctx.moveTo(ux * s, uy * s);
      else ctx.lineTo(ux * s, uy * s);
    });
    ctx.stroke();
    for (const [ux, uy] of poly) {
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath(); ctx.arc(ux * s, uy * s, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 4 处模式图标标记（极光 / 银河 / 流星 / 满月）
  const marks = ['✦', '✵', '☄', '☾'];
  ctx.fillStyle = '#f8dea0';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  marks.forEach((ch, idx) => {
    const a = idx * Math.PI * 0.5 - Math.PI * 0.5;
    ctx.fillText(ch, cx + Math.cos(a) * 200, cy + Math.sin(a) * 200);
  });
  // 细密星点
  let seed = 4219;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 85; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 20 + rnd() * 195;
    ctx.fillStyle = `rgba(255, 245, 210, ${0.4 + rnd() * 0.6})`;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.4 + rnd() * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeRidgeSkyBackdropTex(modeId = 'aurora') {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  // 水彩夜空基底
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (modeId === 'milkyway') {
    bg.addColorStop(0, '#141d3a');
    bg.addColorStop(0.55, '#25335e');
    bg.addColorStop(1, '#495b84');
  } else if (modeId === 'meteor') {
    bg.addColorStop(0, '#172342');
    bg.addColorStop(0.55, '#2b3e6a');
    bg.addColorStop(1, '#586a94');
  } else if (modeId === 'moon') {
    bg.addColorStop(0, '#1d2d4e');
    bg.addColorStop(0.55, '#344c78');
    bg.addColorStop(1, '#7184ac');
  } else {
    bg.addColorStop(0, '#182848');
    bg.addColorStop(0.52, '#2d476c');
    bg.addColorStop(1, '#68799e');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 模式专属手绘水彩天象
  if (modeId === 'aurora' || modeId === 'meteor') {
    const curtains = [
      { y: 155, col: 'rgba(104, 224, 174, 0.42)', amp: 46 },
      { y: 118, col: 'rgba(176, 134, 226, 0.34)', amp: 38 },
      { y: 205, col: 'rgba(130, 238, 194, 0.30)', amp: 52 },
    ];
    for (const ct of curtains) {
      ctx.fillStyle = ct.col;
      ctx.beginPath();
      ctx.moveTo(0, ct.y);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, ct.y + Math.sin(x * 0.0085 + ct.y) * ct.amp);
      }
      ctx.lineTo(w, ct.y - 90);
      ctx.lineTo(0, ct.y - 90);
      ctx.closePath();
      ctx.fill();
    }
  } else if (modeId === 'milkyway') {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.42);
    ctx.rotate(-0.26);
    const mw = ctx.createLinearGradient(0, -110, 0, 110);
    mw.addColorStop(0, 'rgba(186, 206, 255, 0)');
    mw.addColorStop(0.5, 'rgba(225, 218, 255, 0.42)');
    mw.addColorStop(1, 'rgba(186, 206, 255, 0)');
    ctx.fillStyle = mw;
    ctx.fillRect(-w * 0.7, -110, w * 1.4, 220);
    ctx.restore();
  } else if (modeId === 'moon') {
    const mx = w * 0.72, my = h * 0.30;
    const mg = ctx.createRadialGradient(mx, my, 24, mx, my, 170);
    mg.addColorStop(0, 'rgba(255, 244, 202, 0.96)');
    mg.addColorStop(0.32, 'rgba(252, 228, 166, 0.48)');
    mg.addColorStop(1, 'rgba(195, 215, 250, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(mx, my, 170, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff5d4';
    ctx.beginPath(); ctx.arc(mx, my, 48, 0, Math.PI * 2); ctx.fill();
  }

  // 柔和星点
  let seed = 8821 + modeId.length * 97;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const starN = modeId === 'milkyway' ? 240 : 120;
  for (let i = 0; i < starN; i++) {
    ctx.fillStyle = `rgba(255, 250, 232, ${0.45 + rnd() * 0.55})`;
    ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h * 0.78, 1.0 + rnd() * 2.1, 0, Math.PI * 2); ctx.fill();
  }

  // 下方手绘多层雪山山脊剪影（带奶油纸边折痕线）
  const drawRange = (pts, fillLight, fillShade) => {
    ctx.fillStyle = fillLight;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    // 右侧山脊冷蓝阴影面
    ctx.fillStyle = fillShade;
    for (let i = 1; i < pts.length - 1; i += 2) {
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      ctx.lineTo(pts[i][0] + 24, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#f6f2e8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
  };
  drawRange([[0, 390], [160, 215], [320, 355], [510, 245], [690, 355], [840, 198], [1024, 340]], '#dce5f2', '#95a7c7');
  drawRange([[0, 445], [120, 325], [275, 425], [435, 310], [620, 420], [790, 302], [1024, 410]], '#f2f0ea', '#b2c0d8');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ==================== 2. 纸艺折纸组件构造函数 ==================== */
function makeCableStation() {
  const g = new THREE.Group();
  const wallFrontMat = createPaperMat({ map: makeTimberWallTex(2), emissive: 0x261f16, emissiveIntensity: 0.22 });
  const wallSideMat = createPaperMat({ map: makeTimberWallTex(1), emissive: 0x261f16, emissiveIntensity: 0.22 });
  const woodMat = createPaperMat({ color: 0x7a5436 });
  const darkWoodMat = createPaperMat({ color: 0x4f3420 });
  const snowMat = createPaperMat({ color: 0xf7f5ef, emissive: 0x222634, emissiveIntensity: 0.14 });

  const W = 3.6, H = 2.05, D = 2.9, GH = 1.25;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(W, H, D),
    [wallSideMat, wallSideMat, woodMat, woodMat, wallFrontMat, wallFrontMat],
  );
  body.position.y = H * 0.5;
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W * 0.5, 0); gableShape.lineTo(W * 0.5, 0); gableShape.lineTo(0, GH); gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D - 0.04, bevelEnabled: false });
  gableGeo.translate(0, 0, -(D - 0.04) * 0.5);
  const gable = new THREE.Mesh(gableGeo, woodMat);
  gable.position.y = H;
  gable.castShadow = true;
  g.add(gable);

  const slopeLen = Math.hypot(W * 0.5 + 0.38, GH + 0.18);
  const slopeAng = Math.atan2(GH, W * 0.5);
  const roofGeo = new THREE.BoxGeometry(slopeLen, 0.15, D + 0.72);
  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(roofGeo, [snowMat, snowMat, snowMat, darkWoodMat, snowMat, snowMat]);
    r.position.set(side * (W * 0.25 + 0.09), H + GH * 0.52, 0);
    r.rotation.z = -side * slopeAng;
    r.castShadow = true; r.receiveShadow = true;
    g.add(r);
  }
  // 石烟囱（带石砌顶帽与厚雪盖）+ 带雨棚与双柱扶手的登车木廊
  const stoneMat = createPaperMat({ color: 0x86827f });
  const goldMat = createPaperMat({ color: 0xe6be68, emissive: 0x3a280a, emissiveIntensity: 0.22 });
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.22, 0.48), stoneMat);
  chimney.position.set(-0.88, H + GH * 0.72, -0.25);
  chimney.castShadow = true;
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), darkWoodMat);
  chimCap.position.set(-0.88, H + GH * 0.72 + 0.64, -0.25);
  const chimSnow = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.66), snowMat);
  chimSnow.position.set(-0.88, H + GH * 0.72 + 0.73, -0.25);

  // 四角深木包边立柱与山墙人字装饰桁架
  for (const sx of [-W * 0.5, W * 0.5]) {
    for (const sz of [-D * 0.5, D * 0.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.15, H + 0.04, 0.15), darkWoodMat);
      col.position.set(sx, H * 0.5, sz);
      g.add(col);
    }
  }
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, D + 0.80), snowMat);
  ridgeCap.position.set(0, H + GH + 0.08, 0);
  const gableTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.24, 0.10, 0.12), darkWoodMat);
  gableTrim.position.set(0, H, D * 0.5 + 0.02);

  // 登车木廊平台 + 雨棚双柱 + 覆雪门廊小顶 + 门廊铜钟
  const porch = new THREE.Mesh(new THREE.BoxGeometry(W + 0.26, 0.22, 1.05), woodMat);
  porch.position.set(0, 0.11, D * 0.5 + 0.52);
  porch.receiveShadow = true;
  const porchStep = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.42), darkWoodMat);
  porchStep.position.set(0, 0.06, D * 0.5 + 1.18);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 0.12, 1.15), snowMat);
  awning.position.set(0, 1.88, D * 0.5 + 0.52);
  awning.rotation.x = 0.22;
  awning.castShadow = true;
  for (const px of [-W * 0.46, W * 0.46]) {
    const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.66, 0.11), darkWoodMat);
    pPost.position.set(px, 0.96, D * 0.5 + 0.94);
    pPost.castShadow = true;
    g.add(pPost);
  }
  const stationBell = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 10), goldMat);
  stationBell.position.set(W * 0.46 - 0.24, 1.56, D * 0.5 + 0.94);
  g.add(chimney, chimCap, chimSnow, ridgeCap, gableTrim, porch, porchStep, awning, stationBell);

  // 柔和窗光晕 + 地面暖贴花（0 刺眼点光）
  const halo1 = makeSoftGlowHalo(1.5, 0xffd076, 0.48);
  halo1.position.set(-0.9, 1.05, D * 0.5 + 0.15);
  const halo2 = makeSoftGlowHalo(1.5, 0xffd076, 0.48);
  halo2.position.set(0.9, 1.05, D * 0.5 + 0.15);
  const gWarm = makeGroundWarmDecal(4.4, 0xffc46a, 0.22);
  gWarm.position.set(0, 0.03, D * 0.5 + 1.05);
  g.add(halo1, halo2, gWarm);
  return g;
}

function makeOrigamiCableCar() {
  const pivot = new THREE.Group(); // 原点在顶部滑轮槽中心，直接挂到麻绳上！
  const ironMat = createPaperMat({ color: 0x454956 });
  const redMat = createPaperMat({ color: 0xb9342d });
  const darkRedMat = createPaperMat({ color: 0x8a221d });
  const goldMat = createPaperMat({ color: 0xe8c26c, emissive: 0x422d0c, emissiveIntensity: 0.22 });
  const snowMat = createPaperMat({ color: 0xf8f6f0 });
  const sideMat = createPaperMat({ map: makeGondolaSideTex(), emissive: 0x362414, emissiveIntensity: 0.30 });

  // 双滑轮铸铁轮组 + 倒 V 型折纸吊臂
  for (const px of [-0.22, 0.22]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), ironMat);
    wheel.rotation.x = Math.PI * 0.5;
    wheel.position.set(px, 0, 0);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 8), goldMat);
    hub.rotation.x = Math.PI * 0.5;
    hub.position.set(px, 0, 0);
    pivot.add(wheel, hub);
  }
  const bogieBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.10), ironMat);
  bogieBar.position.y = -0.10;
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.72, 0.075), ironMat);
    strut.position.set(side * 0.20, -0.44, 0);
    strut.rotation.z = side * 0.24;
    pivot.add(strut);
  }
  // 折纸双坡覆雪金边车顶 + 顶灯
  const roofBase = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.11, 1.02), goldMat);
  roofBase.position.y = -0.82;
  const roofCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.78, 0.22, 4), snowMat);
  roofCrown.rotation.y = Math.PI * 0.25;
  roofCrown.scale.set(1.38, 1.0, 0.88);
  roofCrown.position.y = -0.71;
  const topLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), createPaperMat({ color: 0xffe49c, emissive: 0xffb84c, emissiveIntensity: 1.1 }));
  topLamp.position.set(0.76, -0.86, 0);

  // 折纸红金吊厢主体 + 四角金饰立柱 + 底部鎏金护杠与折边底座
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.50, 0.96, 0.94),
    [redMat, redMat, goldMat, darkRedMat, sideMat, sideMat],
  );
  cabin.position.y = -1.34;
  cabin.castShadow = true;
  for (const sx of [-0.74, 0.74]) {
    for (const sz of [-0.46, 0.46]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.98, 0.06), goldMat);
      pillar.position.set(sx, -1.34, sz);
      pivot.add(pillar);
    }
  }
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.04), goldMat);
  bumper.position.y = -1.80;
  const keel = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 0.80), darkRedMat);
  keel.position.y = -1.88;

  const glow = makeSoftGlowHalo(2.1, 0xffd682, 0.50);
  glow.position.set(0, -1.30, 0.56);
  pivot.add(bogieBar, roofBase, roofCrown, topLamp, cabin, bumper, keel, glow);
  return pivot;
}

function makePapercraftWindmill() {
  const g = new THREE.Group();
  const woodMat = createPaperMat({ color: 0x7e5839 });
  const darkWoodMat = createPaperMat({ color: 0x543822 });
  const creamPaperMat = createPaperMat({ color: 0xf4eee0, emissive: 0x262420, emissiveIntensity: 0.18 });
  const snowMat = createPaperMat({ color: 0xf8f6f0 });

  // 八角镂空木桁架塔身（8 根斜倾立柱 + 3 层环梁 + 交叉斜撑，纯折纸透空结构！）
  const H = 4.6, rBot = 1.28, rTop = 0.78;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.cos(a) * rBot, 0, Math.sin(a) * rBot);
    const p1 = new THREE.Vector3(Math.cos(a) * rTop, H, Math.sin(a) * rTop);
    const dir = p1.clone().sub(p0);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, dir.length(), 0.11), woodMat);
    col.position.copy(p0).add(p1).multiplyScalar(0.5);
    col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    col.castShadow = true;
    g.add(col);
  }
  // 内部暖木核心小屋 + 中层覆雪环廊护栏
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.96, H * 0.88, 8), darkWoodMat);
  core.position.y = H * 0.44;
  core.castShadow = true;
  g.add(core);

  const deckY = 2.45;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.14, 8), woodMat);
  deck.position.y = deckY;
  deck.castShadow = true; deck.receiveShadow = true;
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(1.30, 0.055, 6, 8), snowMat);
  railRing.rotation.x = Math.PI * 0.5;
  railRing.position.y = deckY + 0.52;
  g.add(deck, railRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.08), woodMat);
    post.position.set(Math.cos(a) * 1.28, deckY + 0.28, Math.sin(a) * 1.28);
    g.add(post);
  }

  // 覆雪折纸尖顶帽
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.25, 8), snowMat);
  cap.position.y = H + 0.62;
  cap.castShadow = true;
  g.add(cap);

  // 旋转四叶纸格风车翼（原点在转轴中心）
  const bladesHub = new THREE.Group();
  bladesHub.position.set(0, H - 0.18, 0.96);
  const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.36, 10), darkWoodMat);
  hubBoss.rotation.x = Math.PI * 0.5;
  bladesHub.add(hubBoss);

  for (let i = 0; i < 4; i++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = i * Math.PI * 0.5 + 0.35;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.55, 0.07), darkWoodMat);
    spar.position.y = 1.28;
    spar.castShadow = true;
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.98, 0.045), creamPaperMat);
    sail.position.set(0.34, 1.48, -0.02);
    sail.castShadow = true;
    // 纸格横竖木条（还原定型图镂空木格质感）
    for (let r = 0; r < 5; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.045, 0.065), woodMat);
      rung.position.set(0.34, 0.62 + r * 0.42, 0.0);
      armGroup.add(rung);
    }
    const edgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.02, 0.065), woodMat);
    edgeBar.position.set(0.65, 1.48, 0.0);
    armGroup.add(spar, sail, edgeBar);
    bladesHub.add(armGroup);
  }
  g.add(bladesHub);

  const halo = makeSoftGlowHalo(2.0, 0xffd680, 0.38);
  halo.position.set(0, 1.1, 1.15);
  g.add(halo);
  return { group: g, bladesHub };
}

function makeStarObservatory() {
  const g = new THREE.Group();
  const woodMat = createPaperMat({ color: 0x845c3c });
  const darkWoodMat = createPaperMat({ color: 0x543822 });
  const brassMat = createPaperMat({ color: 0xdca94e, emissive: 0x3b2a0e, emissiveIntensity: 0.25 });
  const snowMat = createPaperMat({ color: 0xf7f5ef });

  const R = 2.65, deckH = 1.45;
  // 8 根高架木桩 + 斜撑（符合 papercraft 开放式架空建筑规范）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * (R - 0.22), pz = Math.sin(a) * (R - 0.22);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, deckH + 0.92, 0.16), darkWoodMat);
    post.position.set(px, (deckH + 0.92) * 0.5, pz);
    post.castShadow = true;
    g.add(post);
  }
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.08, 0.20, 8), woodMat);
  deck.position.y = deckH;
  deck.castShadow = true; deck.receiveShadow = true;
  g.add(deck);

  // 八角围栏（留出右侧登台开口）
  for (let i = 0; i < 8; i++) {
    if (i === 1) continue;
    const a0 = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const x0 = Math.cos(a0) * (R - 0.18), z0 = Math.sin(a0) * (R - 0.18);
    const x1 = Math.cos(a1) * (R - 0.18), z1 = Math.sin(a1) * (R - 0.18);
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, len), woodMat);
    topRail.position.set((x0 + x1) * 0.5, deckH + 0.86, (z0 + z1) * 0.5);
    topRail.rotation.y = yaw;
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, len), darkWoodMat);
    midRail.position.set((x0 + x1) * 0.5, deckH + 0.44, (z0 + z1) * 0.5);
    midRail.rotation.y = yaw;
    const railSnow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, len * 0.92), snowMat);
    railSnow.position.set((x0 + x1) * 0.5, deckH + 0.93, (z0 + z1) * 0.5);
    railSnow.rotation.y = yaw;
    g.add(topRail, midRail, railSnow);
  }

  // 中央午夜蓝烫金星空转盘（Volvelle Wheel，支持手绘星盘图热覆写与画布直接按住旋转拨盘）
  const starWheelTopMat = createPaperMat({ map: makeStarVolvelleTex(), alphaTest: 0.32, emissive: 0x202d4c, emissiveIntensity: 0.34 });
  registerRouteCutoutSlot('observatory', starWheelTopMat);
  const starWheel = new THREE.Mesh(
    new THREE.CylinderGeometry(1.72, 1.72, 0.09, 28),
    [brassMat, starWheelTopMat, brassMat],
  );
  starWheel.position.set(-0.12, deckH + 0.15, 0);
  starWheel.receiveShadow = true;
  g.add(starWheel);

  // 咬合黄铜小齿轮（随星盘反向咬合旋转！）
  const brassGear = new THREE.Group();
  brassGear.position.set(0.55, deckH + 0.24, -0.32);
  const gearDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 16), brassMat);
  brassGear.add(gearDisc);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.12), brassMat);
    tooth.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
    tooth.rotation.y = -a;
    brassGear.add(tooth);
  }
  g.add(brassGear);

  // 黄铜折纸折射望远镜（三脚架 + 镜筒）
  const scopeGroup = new THREE.Group();
  scopeGroup.position.set(1.12, deckH + 0.10, -0.58);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.06), darkWoodMat);
    leg.position.set(Math.cos(a) * 0.24, 0.55, Math.sin(a) * 0.24);
    leg.rotation.z = Math.cos(a) * 0.28;
    leg.rotation.x = -Math.sin(a) * 0.28;
    scopeGroup.add(leg);
  }
  const tubePivot = new THREE.Group();
  tubePivot.position.y = 1.12;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.38, 12), brassMat);
  barrel.rotation.z = -Math.PI * 0.34;
  barrel.rotation.y = -0.35;
  barrel.castShadow = true;
  tubePivot.add(barrel);
  scopeGroup.add(tubePivot);
  g.add(scopeGroup);

  const starGlow = makeSoftGlowHalo(3.4, 0x9ce2ff, 0.34);
  starGlow.position.set(0, deckH + 0.65, 0);
  g.add(starGlow);

  return { group: g, starWheel, brassGear, tubePivot, starGlow };
}

function makeEchoBellPavilion() {
  const g = new THREE.Group();
  const stoneMat = createPaperMat({ color: 0x8c8c96 });
  const woodMat = createPaperMat({ color: 0x7b5537 });
  const snowMat = createPaperMat({ color: 0xf8f6f0 });
  const bronzeMat = createPaperMat({ color: 0xb8863c, emissive: 0x3a260a, emissiveIntensity: 0.28 });
  const goldWaveMat = createPaperMat({
    color: 0xf6d87e,
    emissive: 0xffc64c,
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });

  // 石砌踏阶底座
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.28, 2.35), stoneMat);
  base.position.y = 0.14; base.receiveShadow = true;
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 0.55), stoneMat);
  step.position.set(0, 0.08, 1.35);
  g.add(base, step);

  // 四角立柱 + 双坡雪顶
  const H = 2.55;
  for (const sx of [-0.95, 0.95]) {
    for (const sz of [-0.85, 0.85]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, H, 0.15), woodMat);
      post.position.set(sx, 0.28 + H * 0.5, sz);
      post.castShadow = true;
      g.add(post);
    }
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.16, 0.18), woodMat);
  beam.position.set(0, 0.28 + H, 0);
  g.add(beam);

  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.15, 2.55), snowMat);
    r.position.set(side * 0.72, 0.28 + H + 0.52, 0);
    r.rotation.z = -side * 0.56;
    r.castShadow = true; r.receiveShadow = true;
    g.add(r);
  }

  // 悬吊古铜钟（真实 LatheGeometry 收腰钟身 + 浮雕金环 + 钟耳，原点在顶梁挂环，敲响时单摆晃动）
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 0.28 + H - 0.06, 0);
  const bellProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.18, -0.05),
    new THREE.Vector2(0.24, -0.18),
    new THREE.Vector2(0.27, -0.44),
    new THREE.Vector2(0.36, -0.66),
    new THREE.Vector2(0.46, -0.78),
    new THREE.Vector2(0.43, -0.80),
  ];
  const bellBody = new THREE.Mesh(new THREE.LatheGeometry(bellProfile, 16), bronzeMat);
  bellBody.castShadow = true;
  const bellRing = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.028, 6, 16), createPaperMat({ color: 0xe6be68, emissive: 0x45300c, emissiveIntensity: 0.28 }));
  bellRing.rotation.x = Math.PI * 0.5;
  bellRing.position.y = -0.66;
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), createPaperMat({ color: 0x5c3e18 }));
  clapper.position.y = -0.84;
  // 屋脊鎏金宝顶与四角木斜撑
  const ridgeFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), createPaperMat({ color: 0xe6be68, emissive: 0x45300c, emissiveIntensity: 0.28 }));
  ridgeFinial.position.set(0, 0.28 + H + 1.06, 0);
  g.add(ridgeFinial);
  bellPivot.add(bellBody, bellRing, clapper);
  g.add(bellPivot);

  // 两侧 3 层浮空烫金纸艺声波弧（还原定型图标志性声波效果！）
  const waveArcs = [];
  for (let i = 0; i < 3; i++) {
    const rad = 0.72 + i * 0.36;
    const mat = goldWaveMat.clone();
    const pair = [];
    for (const side of [-1, 1]) {
      const arcGeo = new THREE.RingGeometry(rad, rad + 0.09, 18, 1, side > 0 ? -0.68 : Math.PI - 0.68, 1.36);
      const mesh = new THREE.Mesh(arcGeo, mat);
      mesh.position.set(side * (0.92 + i * 0.18), 2.15, 0.06);
      g.add(mesh);
      pair.push(mesh);
    }
    waveArcs.push({ pair, mat, baseOffset: 0.92 + i * 0.18 });
  }

  const bellGlow = makeSoftGlowHalo(2.2, 0xffd882, 0.42);
  bellGlow.position.set(0, 1.9, 0.35);
  g.add(bellGlow);

  return { group: g, bellPivot, waveArcs, bellGlow };
}

function makeTrailLantern() {
  const g = new THREE.Group();
  const postMat = createPaperMat({ color: 0x5a3e28 });
  const lampMat = createPaperMat({ color: 0xffe6a0, emissive: 0xffb346, emissiveIntensity: 1.2 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.08), postMat);
  post.position.y = 0.675; post.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.06), postMat);
  arm.position.set(0.16, 1.28, 0);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), lampMat);
  lamp.position.set(0.30, 1.12, 0);
  const halo = makeSoftGlowHalo(1.1, 0xffd27a, 0.52);
  halo.position.set(0.30, 1.12, 0.1);
  g.add(post, arm, lamp, halo);
  return g;
}

/* ==================== 3. 主构建入口：路线 1 北岭星穹缆车与观星台线 ==================== */
export function buildRoute1Ridge(scene, manager, pathCenterX) {
  const root = new THREE.Group();
  root.name = 'papercraft-route1-ridge';
  scene.add(root);

  const interactiveMeshes = [];
  const registerHit = (obj, actionId) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData = child.userData || {};
        child.userData.route1Action = actionId;
        interactiveMeshes.push(child);
      }
    });
  };

  // ── A. 主干道木屋右侧岔路翻折指路牌（入口机关）──
  const forkZ = -24.8;
  const forkX = pathCenterX(forkZ) + 3.05;
  const signpost = new THREE.Group();
  const spPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.25, 0.14), createPaperMat({ color: 0x62432a }));
  spPost.position.y = 1.12; spPost.castShadow = true;
  const spBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 0.58, 0.07),
    [
      createPaperMat({ color: 0xf4eee0 }), createPaperMat({ color: 0xf4eee0 }),
      createPaperMat({ color: 0xf4eee0 }), createPaperMat({ color: 0xf4eee0 }),
      createPaperMat({ map: makeSignboardTex('北岭星穹缆车 ↗'), emissive: 0x2c2214, emissiveIntensity: 0.24 }),
      createPaperMat({ color: 0xd9ccb6 }),
    ],
  );
  spBoard.position.set(0.35, 1.82, 0);
  spBoard.rotation.z = 0.06;
  spBoard.castShadow = true;
  const spHalo = makeSoftGlowHalo(1.45, 0xffd584, 0.50);
  spHalo.position.set(0.35, 1.82, 0.18);
  signpost.add(spPost, spBoard, spHalo);
  registerHit(signpost, 'enter-route1');
  const forkEntry = manager.add(signpost, {
    x: forkX, y: 0, z: forkZ, rotY: -0.28,
    triggerAhead: 22, foldBehind: 18, hz: 2.5, zeta: 0.44, pitchScale: 1.15,
    tag: 'route1-signpost',
  });

  // ── B. 阶梯折纸悬崖雪岭（多层切面卡纸岩崖 + 奶白雪顶平台，严格保持纸艺折痕感）──
  const cliffFaceMat = createPaperMat({ color: 0x8ea2c8 });
  const cliffShadeMat = createPaperMat({ color: 0x7388b2 });
  const snowTopMat = createPaperMat({ color: 0xf7f5ef });

  const terraces = [
    { x: 19.0, y: 3.2, z: -31.2, rTop: 4.5, rBot: 6.2 },
    { x: 26.2, y: 4.2, z: -29.6, rTop: 4.8, rBot: 6.8 },
    { x: 32.4, y: 5.1, z: -34.6, rTop: 4.0, rBot: 5.8 },
  ];
  terraces.forEach((tr, idx) => {
    const tGrp = new THREE.Group();
    const rock = new THREE.Mesh(
      new THREE.CylinderGeometry(tr.rTop, tr.rBot, tr.y, 7),
      idx % 2 === 0 ? cliffFaceMat : cliffShadeMat,
    );
    rock.position.y = tr.y * 0.5;
    rock.castShadow = true; rock.receiveShadow = true;
    // 二层错角切面卡纸岩脊 + 双层厚雪檐，告别单调光面圆柱
    const facet = new THREE.Mesh(
      new THREE.CylinderGeometry(tr.rTop * 0.94, tr.rBot * 1.04, tr.y * 0.68, 7),
      idx % 2 === 0 ? cliffShadeMat : cliffFaceMat,
    );
    facet.position.y = tr.y * 0.34;
    facet.rotation.y = Math.PI / 7;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(tr.rTop + 0.16, tr.rTop + 0.26, 0.24, 7), snowTopMat);
    cap.position.y = tr.y;
    cap.receiveShadow = true;
    const snowRim = new THREE.Mesh(new THREE.CylinderGeometry(tr.rTop + 0.28, tr.rTop + 0.14, 0.16, 7), snowTopMat);
    snowRim.position.y = tr.y - 0.14;
    snowRim.rotation.y = Math.PI / 7;
    tGrp.add(rock, facet, cap, snowRim);
    tGrp.position.set(tr.x, 0, tr.z);
    root.add(tGrp);
  });

  // 山脊三站连通折纸雪道曲线（供小旅人在北岭漫游！）
  const ridgePathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(19.0, 3.32, -28.0),
    new THREE.Vector3(22.6, 3.85, -28.6),
    new THREE.Vector3(26.2, 4.32, -26.5),
    new THREE.Vector3(29.8, 4.75, -29.8),
    new THREE.Vector3(32.4, 5.22, -32.2),
  ]);
  // 沿山脊雪道铺设薄卡纸雪板踏步 + 暖光路灯
  for (let i = 0; i < 16; i++) {
    const u = i / 15;
    const p = ridgePathCurve.getPointAt(u);
    const tan = ridgePathCurve.getTangentAt(u);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 1.05), snowTopMat);
    step.position.set(p.x, p.y - 0.05, p.z);
    step.rotation.y = Math.atan2(tan.x, tan.z);
    step.receiveShadow = true;
    root.add(step);
  }
  for (const lu of [0.18, 0.56, 0.86]) {
    const lp = ridgePathCurve.getPointAt(lu);
    const lan = makeTrailLantern();
    lan.position.set(lp.x + 0.95, lp.y - 0.05, lp.z + 0.65);
    root.add(lan);
  }

  // ── C. 雪顶原木缆车站 + 双股麻绳索道 + 红金折纸缆车吊厢 ──
  const stationPos = new THREE.Vector3(10.6, 0, -24.2);
  const stationMesh = makeCableStation();
  registerHit(stationMesh, 'enter-route1');
  const stationEntry = manager.add(stationMesh, {
    x: stationPos.x, y: 0, z: stationPos.z, rotY: -0.22,
    triggerAhead: 28, foldBehind: 26, hz: 2.1, zeta: 0.46, keepOpen: true,
    tag: 'route1-station',
  });

  const cableStart = new THREE.Vector3(11.3, 3.15, -24.6);
  const cableEnd = new THREE.Vector3(19.0, 7.65, -31.2);
  const cableMid = cableStart.clone().lerp(cableEnd, 0.5).add(new THREE.Vector3(0, -0.55, 0));
  const cableCurve = new THREE.CatmullRomCurve3([cableStart, cableMid, cableEnd]);
  const ropeMat = createPaperMat({ color: 0xcab28a });
  for (const offZ of [-0.14, 0.14]) {
    const pts = cableCurve.getPoints(24).map((p) => new THREE.Vector3(p.x, p.y, p.z + offZ));
    const ropeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.036, 6, false);
    const rope = new THREE.Mesh(ropeGeo, ropeMat);
    root.add(rope);
  }

  const gondola = makeOrigamiCableCar();
  registerHit(gondola, 'ride-gondola');
  gondola.position.copy(cableCurve.getPointAt(0.14));
  gondola.rotation.y = Math.atan2(cableEnd.z - cableStart.z, cableEnd.x - cableStart.x) * -1;
  root.add(gondola);

  // ── D. 3 座山脊核心纸艺互动地标 ──
  const windmill = makePapercraftWindmill();
  registerHit(windmill.group, 'windmill');
  const windmillEntry = manager.add(windmill.group, {
    x: 19.0, y: 3.3, z: -31.2, rotY: -0.18,
    triggerAhead: 42, foldBehind: 42, hz: 2.0, zeta: 0.46, keepOpen: true,
    tag: 'route1-windmill',
  });

  const observatory = makeStarObservatory();
  registerHit(observatory.group, 'observatory');
  const observatoryEntry = manager.add(observatory.group, {
    x: 26.2, y: 4.3, z: -29.6, rotY: -0.22,
    triggerAhead: 42, foldBehind: 42, hz: 2.05, zeta: 0.45, keepOpen: true,
    tag: 'route1-observatory',
  });

  const bellPavilion = makeEchoBellPavilion();
  registerHit(bellPavilion.group, 'bell');
  const bellEntry = manager.add(bellPavilion.group, {
    x: 32.4, y: 5.2, z: -34.6, rotY: -0.32,
    triggerAhead: 42, foldBehind: 42, hz: 2.15, zeta: 0.45, keepOpen: true,
    tag: 'route1-bell',
  });

  // 山脊手绘十字插接雪松群
  const pineSpots = [
    [13.4, 0, -21.8, 3.6], [14.8, 0, -27.2, 4.1], [16.2, 2.8, -33.2, 3.5],
    [22.4, 3.4, -33.8, 3.8], [29.5, 4.3, -36.4, 3.6], [35.4, 4.8, -32.2, 4.2],
    [23.2, 3.2, -25.2, 3.0], [34.8, 4.2, -37.5, 4.0],
  ];
  pineSpots.forEach(([px, py, pz, ph], idx) => {
    const p = makeSlottedPine(ph, 80 + idx);
    p.position.set(px, py, pz);
    root.add(p);
  });

  // ── E. 远景极光/银河/流星/满月动态水彩折页背板 + 5 颗纸艺流星（放入独立 backdropGroup，仅登北岭时显示，0 遮挡主谷木桥与河心岛！）──
  const backdropGroup = new THREE.Group();
  backdropGroup.name = 'route1-sky-backdrop';
  backdropGroup.visible = false;
  root.add(backdropGroup);

  const skyTextures = {};
  for (const m of RIDGE_SKY_MODES) {
    skyTextures[m.id] = makeRidgeSkyBackdropTex(m.id);
  }
  const backdropMat = createPaperMat({
    map: skyTextures.aurora,
    emissive: 0x263450,
    emissiveIntensity: 0.34,
    side: THREE.DoubleSide,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(36, 19), backdropMat);
  backdrop.position.set(29.5, 10.2, -46.8);
  backdrop.rotation.y = -0.18;
  backdropGroup.add(backdrop);

  // 遮挡背板底边的奶白矮雪丘（随北岭背板一同在进入路线 1 时展开，不侵占主谷河道视野）
  const hillL = makeSnowHillCutout(20, 4.8);
  hillL.position.set(22.2, 0, -42.2);
  const hillR = makeSnowHillCutout(24, 5.4);
  hillR.position.set(34.5, 0, -42.8);
  backdropGroup.add(hillL, hillR);

  // 5 颗手绘纸艺流星（切换至 meteor 模式时循环划过北岭夜空！）
  const meteorMat = createPaperMat({ color: 0xfff2b0, emissive: 0xffd268, emissiveIntensity: 1.4, transparent: true, opacity: 0.9 });
  const meteors = Array.from({ length: 5 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.14, 2.8, 4), meteorMat.clone());
    m.rotation.z = -Math.PI * 0.34;
    m.visible = false;
    backdropGroup.add(m);
    return { mesh: m, life: -i * 0.35, active: false, startX: 16 + i * 5.0, startY: 16.2 + (i % 3) * 1.4 };
  });

  // 风车加速吹落的局部纸艺雪花粒子
  const swirlCount = 70;
  const swirlPos = new Float32Array(swirlCount * 3);
  const swirlVel = new Float32Array(swirlCount * 3);
  const swirlGeo = new THREE.BufferGeometry();
  swirlGeo.setAttribute('position', new THREE.BufferAttribute(swirlPos, 3));
  const swirlMat = new THREE.PointsMaterial({ color: 0xfdfaf4, size: 0.32, transparent: true, opacity: 0, depthWrite: false });
  const swirlSnow = new THREE.Points(swirlGeo, swirlMat);
  root.add(swirlSnow);

  // ── F. 路线 1 内部机关动画状态 ──
  let cableT = 0.14;
  let windmillSpeed = 0.55;
  let windmillBoost = 0;
  let swirlAge = 99;
  let skyIndex = 0;
  let wheelAngle = 0;
  let wheelTargetAngle = 0;
  let bellSwing = 0;
  let bellWaveAge = 99;
  let interactions = { windmill: 0, observatory: 0, bell: 0 };

  function triggerWindmill() {
    interactions.windmill += 1;
    windmillBoost = 4.6;
    swirlAge = 0;
    const pos = swirlGeo.attributes.position;
    for (let i = 0; i < swirlCount; i++) {
      pos.setXYZ(i, 19.0 + (Math.random() - 0.5) * 4.5, 6.2 + (Math.random() - 0.5) * 2.4, -30.5 + (Math.random() - 0.5) * 3.2);
      swirlVel[i * 3] = 1.6 + Math.random() * 2.8;
      swirlVel[i * 3 + 1] = -0.5 - Math.random() * 1.2;
      swirlVel[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
    }
    pos.needsUpdate = true;
    return interactions.windmill;
  }

  function triggerSkyVolvelle() {
    interactions.observatory += 1;
    skyIndex = (skyIndex + 1) % RIDGE_SKY_MODES.length;
    wheelTargetAngle += Math.PI * 0.5;
    const mode = RIDGE_SKY_MODES[skyIndex];
    backdropMat.map = skyTextures[mode.id];
    backdropMat.needsUpdate = true;
    if (mode.id === 'meteor') {
      meteors.forEach((m, i) => {
        m.active = true;
        m.life = -i * 0.28;
      });
    }
    return mode;
  }

  function setVolvelleAngle(rad) {
    wheelTargetAngle = rad;
    wheelAngle = rad;
    const nextIdx = (((Math.round(rad / (Math.PI * 0.5)) % RIDGE_SKY_MODES.length) + RIDGE_SKY_MODES.length) % RIDGE_SKY_MODES.length);
    if (nextIdx !== skyIndex) {
      skyIndex = nextIdx;
      const mode = RIDGE_SKY_MODES[skyIndex];
      backdropMat.map = skyTextures[mode.id];
      backdropMat.needsUpdate = true;
      if (mode.id === 'meteor') {
        meteors.forEach((m, i) => { m.active = true; m.life = -i * 0.28; });
      }
      return { changed: true, mode };
    }
    return { changed: false, mode: RIDGE_SKY_MODES[skyIndex] };
  }

  function snapVolvelleFromDrag() {
    interactions.observatory += 1;
    const step = Math.round(wheelTargetAngle / (Math.PI * 0.5));
    wheelTargetAngle = step * Math.PI * 0.5;
    const nextIdx = ((step % RIDGE_SKY_MODES.length) + RIDGE_SKY_MODES.length) % RIDGE_SKY_MODES.length;
    skyIndex = nextIdx;
    const mode = RIDGE_SKY_MODES[skyIndex];
    backdropMat.map = skyTextures[mode.id];
    backdropMat.needsUpdate = true;
    if (mode.id === 'meteor') {
      meteors.forEach((m, i) => { m.active = true; m.life = -i * 0.28; });
    }
    return mode;
  }

  function triggerEchoBell() {
    interactions.bell += 1;
    bellSwing = 1.0;
    bellWaveAge = 0;
    return interactions.bell;
  }

  function forceOpenRidgeLandmarks() {
    for (const en of [stationEntry, windmillEntry, observatoryEntry, bellEntry]) {
      en.keepOpen = true;
      en.spring.target = 1;
    }
  }

  function update(dt, elapsed) {
    // 1. 缆车微晃与绳索挂载
    const cPos = cableCurve.getPointAt(THREE.MathUtils.clamp(cableT, 0.04, 0.96));
    gondola.position.copy(cPos);
    gondola.rotation.z = Math.sin(elapsed * 2.1) * 0.045;

    // 2. 纸风车叶片旋转与局部吹雪
    windmillBoost = Math.max(0, windmillBoost - dt * 1.35);
    windmill.bladesHub.rotation.z -= (windmillSpeed + windmillBoost) * dt;
    if (swirlAge < 3.6) {
      swirlAge += dt;
      const pos = swirlGeo.attributes.position;
      for (let i = 0; i < swirlCount; i++) {
        pos.setXYZ(
          i,
          pos.getX(i) + swirlVel[i * 3] * dt,
          pos.getY(i) + swirlVel[i * 3 + 1] * dt,
          pos.getZ(i) + swirlVel[i * 3 + 2] * dt,
        );
      }
      pos.needsUpdate = true;
      swirlMat.opacity = Math.sin(Math.min(1, swirlAge / 0.35) * Math.PI * 0.5) * Math.max(0, 1 - swirlAge / 3.6) * 0.88;
    } else {
      swirlMat.opacity = 0;
    }

    // 3. 观星台 Volvelle 星盘与咬合铜齿轮
    wheelAngle += (wheelTargetAngle - wheelAngle) * Math.min(1, dt * 6.5);
    observatory.starWheel.rotation.y = wheelAngle;
    observatory.brassGear.rotation.y = -wheelAngle * 2.6;
    observatory.tubePivot.rotation.x = Math.sin(elapsed * 0.9) * 0.05;

    // 4. 流星雨动画
    for (const m of meteors) {
      if (!m.active) continue;
      m.life += dt;
      if (m.life < 0) { m.mesh.visible = false; continue; }
      if (m.life > 1.35) {
        if (RIDGE_SKY_MODES[skyIndex].id === 'meteor') {
          m.life = -0.4 - Math.random() * 0.8;
        } else {
          m.active = false;
        }
        m.mesh.visible = false;
        continue;
      }
      m.mesh.visible = true;
      const u = m.life / 1.35;
      m.mesh.position.set(m.startX + u * 16.5, m.startY - u * 8.2, -43.2);
      m.mesh.material.opacity = Math.sin(u * Math.PI) * 0.95;
    }

    // 5. 铜钟单摆与 3 层烫金纸艺声波环外扩
    if (bellSwing > 0.002) {
      bellSwing = Math.max(0, bellSwing - dt * 0.42);
      bellPavilion.bellPivot.rotation.z = Math.sin(elapsed * 9.5) * 0.42 * bellSwing;
    } else {
      bellPavilion.bellPivot.rotation.z = Math.sin(elapsed * 1.4) * 0.025;
    }
    if (bellWaveAge < 2.2) {
      bellWaveAge += dt;
      bellPavilion.waveArcs.forEach((w, idx) => {
        const localT = bellWaveAge - idx * 0.22;
        if (localT <= 0 || localT >= 1.45) {
          w.mat.opacity = 0;
        } else {
          const u = localT / 1.45;
          w.mat.opacity = Math.sin(u * Math.PI) * 0.92;
          const sc = 0.72 + u * 0.65;
          w.pair.forEach((mesh, sIdx) => {
            const side = sIdx === 0 ? -1 : 1;
            mesh.scale.setScalar(sc);
            mesh.position.x = side * (w.baseOffset + u * 0.65);
          });
        }
      });
    }
  }

  return {
    root,
    backdropGroup,
    setBackdropVisible: (vis) => { backdropGroup.visible = !!vis; },
    interactiveMeshes,
    forkPos: new THREE.Vector3(forkX, 0, forkZ),
    stationPos: stationPos.clone(),
    forkEntry,
    cableCurve,
    ridgePathCurve,
    setCableT: (t) => { cableT = THREE.MathUtils.clamp(t, 0.04, 0.96); },
    getCableT: () => cableT,
    getGondolaPos: () => gondola.position.clone(),
    forceOpenRidgeLandmarks,
    triggerWindmill,
    triggerSkyVolvelle,
    setVolvelleAngle,
    getVolvelleAngle: () => wheelTargetAngle,
    snapVolvelleFromDrag,
    triggerEchoBell,
    getCurrentSkyMode: () => RIDGE_SKY_MODES[skyIndex],
    getState: () => ({
      cableT: +cableT.toFixed(2),
      skyMode: RIDGE_SKY_MODES[skyIndex].id,
      skyLabel: RIDGE_SKY_MODES[skyIndex].label,
      windmillSpin: +(windmillSpeed + windmillBoost).toFixed(2),
      interactions: { ...interactions },
    }),
    update,
  };
}
