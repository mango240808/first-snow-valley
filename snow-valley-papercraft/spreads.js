import * as THREE from 'three';
import {
  applyPaperGrain,
  createPaperMaterial,
  createCutoutStandee,
  registerPopUp,
} from './book-engine.js';

export const PAGE_W = 3.55;
export const PAGE_H = 4.65;
export const SPREAD_W = PAGE_W * 2;

export const STORY_PAGES = [
  {
    index: 0,
    label: '封面',
    chapter: '封面',
    title: '初雪山谷的守灯人手记',
    body: '',
  },
  {
    index: 1,
    label: '第 1 跨页',
    chapter: '第 1 跨页 · CHAPTER I',
    title: '冰川初雪与守灯木屋',
    body: '当每年第一场雪落满海拔 1,624 米的冰川峡谷，河水渐渐封冻。守林人点亮门廊的第一盏暖灯，等待冬至夜的到来。',
  },
  {
    index: 2,
    label: '第 2 跨页',
    chapter: '第 2 跨页 · CHAPTER II',
    title: '炉火与松香木屋',
    body: '推开覆雪的六格玻璃木门，石砌壁炉里松木噼啪作响。窗外夜色越深，屋里的热可可、旧书与炉火便越发温暖。',
  },
  {
    index: 3,
    label: '第 3 跨页',
    chapter: '第 3 跨页 · CHAPTER III',
    title: '河心圣诞岛与极光雪橇',
    body: '跨过覆雪的实木桥，河心平台点亮了冬夜最温暖的灯火。午夜抬头仰望极光，还能隐约看见驯鹿雪橇拖着星尘掠过天际。',
  },
  {
    index: 4,
    label: '封底',
    chapter: '封底',
    title: '初雪山谷 · 守灯人藏书票',
    body: '愿初雪山谷的灯火，温暖你的整个冬天。',
  },
];

/* ==================== 精确切块宽高比表（与 cutouts/manifest.json 同步） ==================== */
const CUTOUTS = {
  mountainsAurora: { url: './assets/cutouts/pop-mountains-aurora.png', aspect: 1.924 },
  cabinExterior: { url: './assets/cutouts/pop-cabin-exterior.png', aspect: 1.112 },
  bridgeIsland: { url: './assets/cutouts/pop-bridge-island.png', aspect: 2.0436 },
  cabinInterior: { url: './assets/cutouts/pop-cabin-interior.png', aspect: 1.2722 },
  santaSleigh: { url: './assets/cutouts/pop-santa-sleigh.png', aspect: 2.8687 },
  campfireSignpost: { url: './assets/cutouts/pop-campfire-signpost.png', aspect: 1.2957 },
  forestAnimals: { url: './assets/cutouts/pop-forest-animals.png', aspect: 1.2357 },
  lanternCart: { url: './assets/cutouts/pop-lantern-cart.png', aspect: 0.9689 },
  teddyBear: { url: './assets/cutouts/npc-teddy-bear.png', aspect: 0.7026 },
};

/* ==================== 封面 / 封底深蓝压纹烫金硬壳纹理 ==================== */
function drawSnowflake(ctx, cx, cy, r, color = '#e8c16c') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.lineWidth = 2.2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r * 0.9);
    ctx.stroke();

    ctx.lineWidth = 2.3;
    for (const frac of [0.45, 0.72]) {
      const y = -r * frac;
      const b = r * (0.24 - frac * 0.08);
      ctx.beginPath();
      ctx.moveTo(-b, y - b * 0.7);
      ctx.lineTo(0, y);
      ctx.lineTo(b, y - b * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.lineWidth = 2.3;
  ctx.fillStyle = 'rgba(232, 193, 108, 0.16)';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const x = Math.cos(a) * r * 0.27;
    const y = Math.sin(a) * r * 0.27;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fae5a6';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createFrontCoverTexture() {
  const w = 768;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 深靛蓝绒布棉纸硬壳
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1b2e52');
  grad.addColorStop(0.5, '#13213c');
  grad.addColorStop(1, '#0b1427');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 细腻布纹斜织感
  ctx.strokeStyle = 'rgba(255,255,255,0.028)';
  ctx.lineWidth = 1;
  for (let i = -h; i < w + h; i += 7) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - h * 0.5, h);
    ctx.stroke();
  }

  // 左侧书脊压槽阴影
  const spineGrad = ctx.createLinearGradient(0, 0, 58, 0);
  spineGrad.addColorStop(0, 'rgba(4,8,16,0.72)');
  spineGrad.addColorStop(0.65, 'rgba(4,8,16,0.18)');
  spineGrad.addColorStop(1, 'rgba(4,8,16,0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 58, h);

  // 烫金双花框
  const goldGrad = ctx.createLinearGradient(60, 60, w - 60, h - 60);
  goldGrad.addColorStop(0, '#fae5a6');
  goldGrad.addColorStop(0.5, '#d6a44b');
  goldGrad.addColorStop(1, '#a97726');

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 4.2;
  ctx.strokeRect(56, 48, w - 98, h - 96);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(72, 64, w - 130, h - 128);

  const corners = [
    [72, 64, 1, 1],
    [w - 58, 64, -1, 1],
    [72, h - 64, 1, -1],
    [w - 58, h - 64, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.quadraticCurveTo(8, 8, 44, 0);
    ctx.stroke();
    ctx.fillStyle = '#f5dc93';
    ctx.beginPath();
    ctx.arc(16, 16, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 烫金星芒点缀
  const stars = [
    [155, 165, 5], [630, 175, 4.2], [190, 645, 4], [610, 620, 5],
    [255, 210, 3.2], [545, 228, 3.6], [160, 430, 3.6], [635, 440, 4],
  ];
  ctx.fillStyle = '#f7e09d';
  for (const [sx, sy, sr] of stars) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - sr * 1.8);
    ctx.lineTo(sx + sr * 0.45, sy - sr * 0.45);
    ctx.lineTo(sx + sr * 1.8, sy);
    ctx.lineTo(sx + sr * 0.45, sy + sr * 0.45);
    ctx.lineTo(sx, sy + sr * 1.8);
    ctx.lineTo(sx - sr * 0.45, sy + sr * 0.45);
    ctx.lineTo(sx - sr * 1.8, sy);
    ctx.lineTo(sx - sr * 0.45, sy - sr * 0.45);
    ctx.closePath();
    ctx.fill();
  }

  drawSnowflake(ctx, w * 0.5 + 8, 362, 126, '#e8c16c');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fae6aa';
  ctx.shadowColor = 'rgba(0,0,0,0.58)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.font = '700 54px "Songti SC", "STSong", "SimSun", Georgia, serif';
  ctx.fillText('初雪山谷的', w * 0.5 + 8, 628);
  ctx.fillText('守灯人手记', w * 0.5 + 8, 702);

  ctx.shadowBlur = 0;
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 120, 746);
  ctx.lineTo(w * 0.5 + 136, 746);
  ctx.stroke();

  ctx.fillStyle = 'rgba(245, 221, 154, 0.85)';
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText('FIRST SNOW VALLEY · POP-UP CHRONICLE', w * 0.5 + 8, 792);
  ctx.fillStyle = 'rgba(245, 221, 154, 0.7)';
  ctx.font = '500 21px "Kaiti SC", "KaiTi", serif';
  ctx.fillText('海拔 1,624 米 · 手绘水彩纸艺立体绘本', w * 0.5 + 8, 858);

  applyPaperGrain(ctx, w, h, 0.045);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBackCoverTexture() {
  const w = 768;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#162646');
  grad.addColorStop(1, '#0c1528');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#d6a44b';
  ctx.lineWidth = 3.2;
  ctx.strokeRect(56, 56, w - 112, h - 112);
  ctx.lineWidth = 1.3;
  ctx.strokeRect(72, 72, w - 144, h - 144);

  // 中央复古暖灯徽章
  ctx.save();
  ctx.translate(w * 0.5, 410);
  ctx.strokeStyle = '#e8c16b';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -36, 15, Math.PI, 0);
  ctx.stroke();
  ctx.strokeRect(-23, -22, 46, 56);
  ctx.fillStyle = 'rgba(248, 210, 118, 0.28)';
  ctx.fillRect(-16, -16, 32, 44);
  ctx.fillStyle = '#fde6a2';
  ctx.beginPath();
  ctx.arc(0, 6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5da90';
  ctx.font = '600 34px "Songti SC", "SimSun", serif';
  ctx.fillText('守灯人藏书票', w * 0.5, 578);
  ctx.fillStyle = 'rgba(245, 221, 154, 0.82)';
  ctx.font = '500 24px "Kaiti SC", "KaiTi", serif';
  ctx.fillText('愿初雪山谷的灯火，温暖你的整个冬天', w * 0.5, 642);

  applyPaperGrain(ctx, w, h, 0.045);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ==================== 实体微弧度跨页底面（书脊中缝轻凹 + 复古书页印字） ==================== */

function createCurvedPageGeometry(width, depth) {
  const geo = new THREE.PlaneGeometry(width, depth, 48, 6);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const half = width * 0.5;
    const sideU = Math.abs(x) / half; // 0 在书脊，1 在外缘
    // 每半页轻微优雅拱起，书脊中缝轻柔下凹
    const arch = Math.sin(sideU * Math.PI) * 0.045;
    const crease = -Math.exp(-sideU * sideU * 42) * 0.032;
    pos.setY(i, arch + crease);
  }
  geo.computeVertexNormals();
  return geo;
}

function decorateSpreadCanvas(ctx, w, h, pageNum, cornerNote) {
  // 中央书脊柔和折痕阴影
  const foldGrad = ctx.createLinearGradient(w * 0.5 - 48, 0, w * 0.5 + 48, 0);
  foldGrad.addColorStop(0, 'rgba(34, 24, 16, 0)');
  foldGrad.addColorStop(0.45, 'rgba(34, 24, 16, 0.16)');
  foldGrad.addColorStop(0.5, 'rgba(22, 15, 10, 0.34)');
  foldGrad.addColorStop(0.55, 'rgba(34, 24, 16, 0.16)');
  foldGrad.addColorStop(1, 'rgba(34, 24, 16, 0)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(w * 0.5 - 48, 0, 96, h);

  // 复古书页奶油外框与烫金细线
  ctx.strokeStyle = 'rgba(246, 239, 224, 0.85)';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, w - 22, h - 22);

  ctx.strokeStyle = 'rgba(166, 128, 68, 0.58)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // 左下角精致深棕墨水印刷小标与页码
  ctx.save();
  ctx.fillStyle = 'rgba(246, 239, 224, 0.84)';
  ctx.fillRect(34, h - 76, 360, 42);
  ctx.strokeStyle = 'rgba(154, 114, 56, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(34, h - 76, 360, 42);
  ctx.fillStyle = '#4a3424';
  ctx.font = '600 18px "Kaiti SC", "KaiTi", "Songti SC", serif';
  ctx.textAlign = 'left';
  ctx.fillText(cornerNote, 48, h - 49);

  // 右下角复古页码
  ctx.fillStyle = 'rgba(246, 239, 224, 0.84)';
  ctx.fillRect(w - 110, h - 72, 74, 36);
  ctx.fillStyle = '#5c412d';
  ctx.font = '600 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`— ${pageNum} —`, w - 73, h - 48);
  ctx.restore();

  applyPaperGrain(ctx, w, h, 0.04);
}

/** 基于真实水彩底图 ground-valley-spread.jpg 生成微弧度跨页底面 */
function createImageSpreadFloor(imgUrl, pageNum, cornerNote) {
  const w = 1280;
  const h = 840;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 初始柔和奶油纸底（图片加载完立刻覆盖绘制）
  ctx.fillStyle = '#efe8da';
  ctx.fillRect(0, 0, w, h);
  decorateSpreadCanvas(ctx, w, h, pageNum, cornerNote);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const img = new Image();
  img.onload = () => {
    // Cover 铺满书页并留出复古白边
    const pad = 16;
    const dw = w - pad * 2;
    const dh = h - pad * 2;
    const scale = Math.max(dw / img.width, dh / img.height);
    const sw = dw / scale;
    const sh = dh / scale;
    const sx = (img.width - sw) * 0.5;
    const sy = (img.height - sh) * 0.5;
    ctx.drawImage(img, sx, sy, sw, sh, pad, pad, dw, dh);
    decorateSpreadCanvas(ctx, w, h, pageNum, cornerNote);
    tex.needsUpdate = true;
  };
  img.src = imgUrl;

  const mat = createPaperMaterial(0xffffff, { map: tex, roughness: 0.94, bumpScale: 0.01 });
  const geo = createCurvedPageGeometry(SPREAD_W - 0.14, PAGE_H - 0.14);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.028;
  mesh.receiveShadow = true;
  return mesh;
}

/** 第 2 跨页专用：程序化手绘水彩温暖实木地板 + 北欧编织地毯底图 */
function createInteriorSpreadFloor(pageNum, cornerNote) {
  const w = 1280;
  const h = 840;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 温暖水彩松木地板
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#8d6644');
  bg.addColorStop(0.55, '#a87d56');
  bg.addColorStop(1, '#c49b72');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const plankH = 52;
  for (let y = 0; y < h; y += plankH) {
    ctx.fillStyle = (Math.floor(y / plankH) % 2 === 0)
      ? 'rgba(255, 236, 206, 0.12)'
      : 'rgba(72, 42, 20, 0.12)';
    ctx.fillRect(0, y, w, plankH - 2);
    // 水彩木纹细线
    ctx.strokeStyle = 'rgba(78, 46, 24, 0.2)';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 4; k++) {
      const yy = y + 9 + k * 11;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      for (let x = 0; x <= w; x += 80) {
        ctx.lineTo(x, yy + Math.sin(x * 0.01 + y * 0.05 + k) * 2.5);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(66, 39, 20, 0.36)';
    ctx.fillRect(0, y + plankH - 2, w, 2);
  }

  // 壁炉映照出的温暖光晕
  const fireGlow = ctx.createRadialGradient(w * 0.52, h * 0.44, 30, w * 0.52, h * 0.52, 460);
  fireGlow.addColorStop(0, 'rgba(255, 206, 128, 0.42)');
  fireGlow.addColorStop(0.6, 'rgba(255, 168, 86, 0.12)');
  fireGlow.addColorStop(1, 'rgba(40, 22, 12, 0.18)');
  ctx.fillStyle = fireGlow;
  ctx.fillRect(0, 0, w, h);

  // 编织北欧毛毯（与 pop-cabin-interior 里的手工地毯配色呼应）
  const rx = w * 0.2, ry = h * 0.46, rw = w * 0.6, rh = h * 0.4;
  ctx.fillStyle = '#e7d7bc';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = '#9f4739';
  ctx.lineWidth = 8;
  ctx.strokeRect(rx + 14, ry + 14, rw - 28, rh - 28);
  ctx.strokeStyle = '#536f5a';
  ctx.lineWidth = 4;
  ctx.strokeRect(rx + 30, ry + 30, rw - 60, rh - 60);

  // 菱形几何织纹
  ctx.fillStyle = 'rgba(162, 74, 58, 0.55)';
  for (let i = 0; i < 5; i++) {
    const cx = rx + rw * (0.2 + i * 0.15);
    const cy = ry + rh * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 36);
    ctx.lineTo(cx + 30, cy);
    ctx.lineTo(cx, cy + 36);
    ctx.lineTo(cx - 30, cy);
    ctx.closePath();
    ctx.fill();
  }

  // 两侧流苏
  ctx.strokeStyle = '#efe5d0';
  ctx.lineWidth = 3;
  for (let y = ry + 10; y < ry + rh - 8; y += 10) {
    ctx.beginPath();
    ctx.moveTo(rx - 18, y);
    ctx.lineTo(rx, y);
    ctx.moveTo(rx + rw, y);
    ctx.lineTo(rx + rw + 18, y);
    ctx.stroke();
  }

  decorateSpreadCanvas(ctx, w, h, pageNum, cornerNote);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const mat = createPaperMaterial(0xffffff, { map: tex, roughness: 0.94, bumpScale: 0.01 });
  const geo = createCurvedPageGeometry(SPREAD_W - 0.14, PAGE_H - 0.14);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.028;
  mesh.receiveShadow = true;
  return mesh;
}

/** 构造第 3 跨页用的漂浮金色星尘与微雪粒子 */
function createFloatingMagicDust() {
  const count = 90;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  const gold = new THREE.Color(0xffe18c);
  const snow = new THREE.Color(0xf4f8ff);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 6.2;
    positions[i * 3 + 1] = 0.35 + Math.random() * 3.1;
    positions[i * 3 + 2] = -1.35 + Math.random() * 2.5;
    const c = i % 3 === 0 ? gold : snow;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.085,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.userData = { baseY: positions.slice(), phases };
  return points;
}

/* ==================== 第 1 跨页：冰川初雪与守灯木屋 ==================== */
function buildSpread1() {
  const group = new THREE.Group();
  const spread = { group, popups: [], update: null };

  const floor = createImageSpreadFloor('./assets/ground-valley-spread.jpg', 'I', '壹 · 冰川初雪与守灯木屋');
  group.add(floor);

  // 后排远景层：雪山松林与极光折片（铺满天际线）
  const mountains = createCutoutStandee(CUTOUTS.mountainsAurora.url, 6.42, CUTOUTS.mountainsAurora.aspect, {
    backStrut: true,
  });
  mountains.position.set(0, 0.05, -1.62);
  group.add(mountains);
  registerPopUp(spread, mountains, { type: 'stand', delay: 0.0, overshoot: 0.07 });

  // 中排主角层：圣诞木屋外观折片（左侧偏中）
  const cabin = createCutoutStandee(CUTOUTS.cabinExterior.url, 2.95, CUTOUTS.cabinExterior.aspect, {
    backStrut: true,
  });
  cabin.position.set(-1.18, 0.06, -0.34);
  cabin.rotation.y = 0.08;
  group.add(cabin);
  registerPopUp(spread, cabin, { type: 'stand', delay: 0.1, overshoot: 0.1 });

  // 木屋后方暖琥珀背光，映亮窗光与后排雪山
  const cabinWarmGlow = new THREE.PointLight(0xffb55a, 1.8, 4.2);
  cabinWarmGlow.position.set(-1.15, 1.05, -0.58);
  group.add(cabinWarmGlow);

  // 右侧中景层：篝火路标与知更鸟
  const campfire = createCutoutStandee(CUTOUTS.campfireSignpost.url, 2.1, CUTOUTS.campfireSignpost.aspect, {
    backStrut: true,
  });
  campfire.position.set(1.62, 0.06, -0.2);
  campfire.rotation.y = -0.1;
  group.add(campfire);
  registerPopUp(spread, campfire, { type: 'stand', delay: 0.16, overshoot: 0.1 });

  const campLight = new THREE.PointLight(0xff9238, 1.35, 3.2);
  campLight.position.set(1.62, 0.58, 0.08);
  group.add(campLight);

  // 前排右下角：铃铛驯鹿、松鼠与小白兔
  const animals = createCutoutStandee(CUTOUTS.forestAnimals.url, 1.72, CUTOUTS.forestAnimals.aspect);
  animals.position.set(1.88, 0.055, 0.98);
  animals.rotation.y = -0.14;
  group.add(animals);
  registerPopUp(spread, animals, { type: 'stand', delay: 0.22, overshoot: 0.11, swayAmp: 0.012, swaySpeed: 1.4 });

  spread.update = (elapsed, openT) => {
    cabinWarmGlow.intensity = (1.65 + Math.sin(elapsed * 2.2) * 0.2) * openT;
    campLight.intensity = (1.25 + Math.sin(elapsed * 6.4) * 0.25) * openT;
  };
  return spread;
}

/* ==================== 第 2 跨页：炉火与松香木屋 ==================== */
function buildSpread2() {
  const group = new THREE.Group();
  const spread = { group, popups: [], update: null };

  const floor = createInteriorSpreadFloor('II', '贰 · 炉火与松香木屋');
  group.add(floor);

  // 中央大主角层：石壁炉、格纹扶手椅、热可可与书本折片
  const interior = createCutoutStandee(CUTOUTS.cabinInterior.url, 4.78, CUTOUTS.cabinInterior.aspect, {
    backStrut: true,
  });
  interior.position.set(0.32, 0.055, -0.58);
  group.add(interior);
  registerPopUp(spread, interior, { type: 'stand', delay: 0.04, overshoot: 0.08 });

  // 壁炉炉膛摇曳暖琥珀点光源（真实照亮书页地板与小熊）
  const hearthLight = new THREE.PointLight(0xff8e36, 2.35, 5.5);
  hearthLight.position.set(0.32, 0.95, -0.05);
  group.add(hearthLight);

  // 前景左侧：守灯小熊泰迪提灯迎客
  const teddy = createCutoutStandee(CUTOUTS.teddyBear.url, 1.24, CUTOUTS.teddyBear.aspect);
  teddy.position.set(-2.15, 0.055, 0.72);
  teddy.rotation.y = 0.22;
  group.add(teddy);
  registerPopUp(spread, teddy, { type: 'stand', delay: 0.18, overshoot: 0.12, swayAmp: 0.018, swaySpeed: 1.8 });

  const lanternLight = new THREE.PointLight(0xffcb68, 0.9, 2.2);
  lanternLight.position.set(-1.82, 0.98, 0.88);
  group.add(lanternLight);

  spread.update = (elapsed, openT) => {
    hearthLight.intensity = (2.15 + Math.sin(elapsed * 6.8) * 0.32 + Math.cos(elapsed * 11.4) * 0.16) * openT;
    lanternLight.intensity = (0.85 + Math.sin(elapsed * 3.1) * 0.12) * openT;
  };
  return spread;
}

/* ==================== 第 3 跨页：河心圣诞岛与极光雪橇 ==================== */
function buildSpread3() {
  const group = new THREE.Group();
  const spread = { group, popups: [], update: null };

  const floor = createImageSpreadFloor('./assets/ground-valley-spread.jpg', 'III', '叁 · 河心圣诞岛与极光雪橇');
  group.add(floor);

  // 后排远景层：雪山松林与极光折片
  const mountains = createCutoutStandee(CUTOUTS.mountainsAurora.url, 6.42, CUTOUTS.mountainsAurora.aspect, {
    backStrut: true,
  });
  mountains.position.set(0, 0.05, -1.65);
  group.add(mountains);
  registerPopUp(spread, mountains, { type: 'stand', delay: 0.0, overshoot: 0.07 });

  // 中景大主角层：覆雪木桥、河心木平台、雪人与圣诞雪橇
  const bridgeIsland = createCutoutStandee(CUTOUTS.bridgeIsland.url, 4.55, CUTOUTS.bridgeIsland.aspect, {
    backStrut: true,
  });
  bridgeIsland.position.set(0.28, 0.058, -0.25);
  group.add(bridgeIsland);
  registerPopUp(spread, bridgeIsland, { type: 'stand', delay: 0.1, overshoot: 0.09 });

  // 前景左侧：复古花环路灯与装满松果礼盒的木推车
  const cart = createCutoutStandee(CUTOUTS.lanternCart.url, 1.68, CUTOUTS.lanternCart.aspect);
  cart.position.set(-2.15, 0.055, 0.86);
  cart.rotation.y = 0.14;
  group.add(cart);
  registerPopUp(spread, cart, { type: 'stand', delay: 0.18, overshoot: 0.11 });

  // 前景右侧：守灯小熊泰迪在河心岛岸边挥手
  const teddy = createCutoutStandee(CUTOUTS.teddyBear.url, 1.08, CUTOUTS.teddyBear.aspect);
  teddy.position.set(2.22, 0.055, 0.88);
  teddy.rotation.y = -0.22;
  group.add(teddy);
  registerPopUp(spread, teddy, { type: 'stand', delay: 0.2, overshoot: 0.12, swayAmp: 0.02, swaySpeed: 1.9 });

  // 高空悬空层：圣诞老人驯鹿雪橇与星尘折片（极细半透明折纸支撑条 + 柔和浮游动画）
  const sleighWrap = new THREE.Group();
  const sleigh = createCutoutStandee(CUTOUTS.santaSleigh.url, 3.68, CUTOUTS.santaSleigh.aspect, {
    castShadow: false,
  });
  sleighWrap.add(sleigh);

  // 两条极细半透明水彩纸条，模拟立体书悬空折纸机关支撑
  const stripMat = createPaperMaterial(0xf5f0e6, {
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });
  for (const sx of [-0.95, 0.85]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 1.55), stripMat);
    strip.position.set(sx, -0.58, -0.04);
    sleighWrap.add(strip);
  }

  sleighWrap.position.set(0.08, 2.02, -0.82);
  group.add(sleighWrap);
  registerPopUp(spread, sleighWrap, { type: 'float', delay: 0.22, overshoot: 0.08 });

  // 3D 飘浮金色星尘与微雪颗粒
  const magicDust = createFloatingMagicDust();
  group.add(magicDust);

  // 河心岛暖灯 + 极光星尘柔光
  const islandLamp = new THREE.PointLight(0xffc66e, 1.55, 4.8);
  islandLamp.position.set(0.65, 1.35, 0.35);
  group.add(islandLamp);

  spread.update = (elapsed, openT) => {
    islandLamp.intensity = (1.4 + Math.sin(elapsed * 2.5) * 0.18) * openT;
    magicDust.visible = openT > 0.25;
    magicDust.material.opacity = 0.82 * openT;
    const pos = magicDust.geometry.attributes.position;
    const base = magicDust.userData.baseY;
    const phases = magicDust.userData.phases;
    for (let i = 0; i < phases.length; i++) {
      const ph = phases[i];
      const dy = ((elapsed * 0.22 + ph) % 2.8);
      pos.setY(i, Math.max(0.2, 3.35 - dy));
      pos.setX(i, base[i * 3] + Math.sin(elapsed * 0.8 + ph) * 0.18);
    }
    pos.needsUpdate = true;
  };
  return spread;
}

export function buildAllSpreads() {
  return [
    buildSpread1(),
    buildSpread2(),
    buildSpread3(),
  ];
}
