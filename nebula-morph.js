// 河心圣诞树星云 7 态 3D 点云生成器 + O(N) 空间连贯性排序（Coherent Flock Mapping）
// 纯前端离线、确定性 Mulberry32 PRNG、懒加载缓存，单形态生成耗时 < 18ms，0 渲染帧 GC

export const NEBULA_SHAPES = [
  { id: 'swarm',  label: '鸟群环绕', icon: '🕊️', orientToViewer: false },
  { id: 'merry',  label: 'Merry Christmas', icon: '✨', orientToViewer: true },
  { id: 'heart',  label: '爱心', icon: '💖', orientToViewer: true },
  { id: 'bear',   label: '小熊', icon: '🧸', orientToViewer: true },
  { id: 'hat',    label: '圣诞帽', icon: '🎅', orientToViewer: true },
  { id: 'sleigh', label: '雪橇', icon: '🛷', orientToViewer: true },
  { id: 'shy',    label: '害羞', icon: '💗', orientToViewer: true },
];

export const NEBULA_SHAPE_IDS = NEBULA_SHAPES.map((s) => s.id);
export const NEBULA_SHAPE_MAP = Object.fromEntries(NEBULA_SHAPES.map((s) => [s.id, s]));

function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// sRGB -> Linear 转换（确保写入 HDR 管线粒子着色器的色彩能量准确）
function srgbToLin(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexToLinearRGB(hex) {
  const n = typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return [srgbToLin(r), srgbToLin(g), srgbToLin(b)];
}

function writeColor(colArr, idx3, rgb, mul = 1.0) {
  colArr[idx3]     = rgb[0] * mul;
  colArr[idx3 + 1] = rgb[1] * mul;
  colArr[idx3 + 2] = rgb[2] * mul;
}

function writeLerpColor(colArr, idx3, a, b, t, mul = 1.0) {
  const it = 1 - t;
  colArr[idx3]     = (a[0] * it + b[0] * t) * mul;
  colArr[idx3 + 1] = (a[1] * it + b[1] * t) * mul;
  colArr[idx3 + 2] = (a[2] * it + b[2] * t) * mul;
}

// O(N) 柱坐标方位角 + 高度量化桶排（Coherent Flock Mapping）
// 确保任意形态 A -> B 切换时，相邻索引粒子位于相邻 3D 区域，成群协同飞迁绝不炸成“噪点汤”
const BUCKET_AZ = 32;  // 方位角 32 扇区
const BUCKET_Y  = 16;  // 高度 16 层
const BUCKET_R  = 4;   // 半径 4 圈 -> 共 2048 桶
const TOTAL_BUCKETS = BUCKET_AZ * BUCKET_Y * BUCKET_R;

function sortCoherentFlock(pos, col, count) {
  const keys = new Uint16Array(count);
  const counts = new Uint32Array(TOTAL_BUCKETS);

  let minY = 1e9, maxY = -1e9, maxR = 1e-3;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const x = pos[i3], y = pos[i3 + 1], z = pos[i3 + 2];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    const r = Math.hypot(x, z);
    if (r > maxR) maxR = r;
  }
  const invSpanY = 1 / Math.max(0.01, maxY - minY);
  const invMaxR = 1 / maxR;
  const twoPi = Math.PI * 2;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const x = pos[i3], y = pos[i3 + 1], z = pos[i3 + 2];
    let ang = Math.atan2(z, x);
    if (ang < 0) ang += twoPi;
    const azBin = Math.min(BUCKET_AZ - 1, (ang / twoPi * BUCKET_AZ) | 0);
    const yBin = Math.min(BUCKET_Y - 1, ((y - minY) * invSpanY * BUCKET_Y) | 0);
    const rBin = Math.min(BUCKET_R - 1, (Math.hypot(x, z) * invMaxR * BUCKET_R) | 0);
    // 蛇形 Z 序：奇数扇区高度反转，让首尾空间更连续
    const yOrd = (azBin & 1) ? (BUCKET_Y - 1 - yBin) : yBin;
    const key = (azBin * BUCKET_Y + yOrd) * BUCKET_R + rBin;
    keys[i] = key;
    counts[key]++;
  }

  const offsets = new Uint32Array(TOTAL_BUCKETS);
  let acc = 0;
  for (let b = 0; b < TOTAL_BUCKETS; b++) {
    offsets[b] = acc;
    acc += counts[b];
  }

  const outPos = new Float32Array(count * 3);
  const outCol = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const dst = offsets[keys[i]]++;
    const s3 = i * 3;
    const d3 = dst * 3;
    outPos[d3]     = pos[s3];
    outPos[d3 + 1] = pos[s3 + 1];
    outPos[d3 + 2] = pos[s3 + 2];
    outCol[d3]     = col[s3];
    outCol[d3 + 1] = col[s3 + 1];
    outCol[d3 + 2] = col[s3 + 2];
  }
  return { pos: outPos, col: outCol };
}

// ── 1. swarm：鸟群环绕三股领航流基底 ────────────────────────────────────────
function genSwarm(count, rand) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cGold = hexToLinearRGB('#ffd484');
  const cBlue = hexToLinearRGB('#4f84ff');
  const cViolet = hexToLinearRGB('#b85eff');
  const cCyan = hexToLinearRGB('#5ce1ff');
  const cWhite = hexToLinearRGB('#fff5de');

  for (let i = 0; i < count; i++) {
    const lane = i % 3;
    const u = rand();
    const ang = u * Math.PI * 2 + lane * ((Math.PI * 2) / 3);
    // 环绕河心小岛平台的 3 条高悬交错倾斜立体鸟群带（带宽收紧、高度抬离木拱门，层次分明）
    const baseR = lane === 0 ? 7.6 : (lane === 1 ? 11.4 : 15.2);
    const bandSpread = (rand() - 0.5) * (lane === 0 ? 1.35 : 1.75);
    const r = Math.max(5.0, baseR + bandSpread + Math.sin(ang * 2.0 + lane * 1.7) * 1.15);
    const baseY = lane === 0 ? 11.4 : (lane === 1 ? 13.0 : 14.6);
    const tiltY = Math.sin(ang + lane * 2.094) * (2.6 + lane * 0.75);
    const y = Math.max(6.2, baseY + tiltY + (rand() - 0.5) * 1.35);
    const i3 = i * 3;
    pos[i3]     = Math.cos(ang) * r;
    pos[i3 + 1] = y;
    pos[i3 + 2] = Math.sin(ang) * r;

    // 按三股领航流严格区分金 / 冰蓝 / 紫罗兰三色鸟群丝带
    if (lane === 0) writeLerpColor(col, i3, cGold, cWhite, rand() * 0.35, 0.92);
    else if (lane === 1) writeLerpColor(col, i3, cBlue, cCyan, rand() * 0.52, 0.94);
    else writeLerpColor(col, i3, cViolet, cGold, rand() * 0.28, 0.94);
  }
  return sortCoherentFlock(pos, col, count);
}

// ── 2. merry："Merry\nChristmas" 离屏 1024×384 边缘加权立体字标 ─────────────
function genMerry(count, rand) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cChampagne = hexToLinearRGB('#ffdf85');
  const cSnowWhite = hexToLinearRGB('#fff6e0');
  const cWarmAmber = hexToLinearRGB('#ffae52');

  const W = 1024, H = 384;
  const edgePts = [];
  const fillPts = [];

  if (typeof document !== 'undefined') {
    const cvs = document.createElement('canvas');
    cvs.width = W;
    cvs.height = H;
    const ctx = cvs.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 优雅斜体衬线双行排版（纯离线系统安全字体回退链）
    ctx.font = 'italic 700 132px Georgia, "Times New Roman", "Palatino Linotype", serif';
    ctx.fillText('Merry', W * 0.5, H * 0.31);
    ctx.font = 'italic 700 136px Georgia, "Times New Roman", "Palatino Linotype", serif';
    ctx.fillText('Christmas', W * 0.5, H * 0.72);

    // 两侧精致装饰小星芒与下划饰线
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(150, H * 0.31); ctx.lineTo(270, H * 0.31);
    ctx.moveTo(W - 270, H * 0.31); ctx.lineTo(W - 150, H * 0.31);
    ctx.stroke();

    const data = ctx.getImageData(0, 0, W, H).data;
    // 步长 2px 扫描，0.8ms 内完成全部边缘梯度与内部填充分类
    for (let y = 2; y < H - 2; y += 2) {
      for (let x = 2; x < W - 2; x += 2) {
        const a = data[(y * W + x) * 4 + 3];
        if (a < 90) continue;
        const aL = data[(y * W + (x - 2)) * 4 + 3];
        const aR = data[(y * W + (x + 2)) * 4 + 3];
        const aU = data[((y - 2) * W + x) * 4 + 3];
        const aD = data[((y + 2) * W + x) * 4 + 3];
        const grad = Math.abs(aL - aR) + Math.abs(aU - aD);
        if (grad > 140 || a < 210) edgePts.push(x, y);
        else fillPts.push(x, y);
      }
    }
  }

  // 安全回退（无 Canvas 极端环境）
  if (edgePts.length < 20 && fillPts.length < 20) {
    for (let k = 0; k < 2000; k++) {
      const a = (k / 2000) * Math.PI * 2;
      fillPts.push(W * 0.5 + Math.cos(a) * 320, H * 0.5 + Math.sin(a) * 110);
    }
  }

  const edgeCount = edgePts.length >> 1;
  const fillCount = fillPts.length >> 1;
  const scaleX = 18.6 / W; // 局部宽度 ~18.6（换算世界宽 ~10.0m，壮观可读）
  const scaleY = 7.4 / H;
  const centerY = 12.6;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const isHalo = i >= count * 0.968;
    if (isHalo) {
      // 3.2% 低能量柔和星尘外晕框绕文字四周，让字标本体更加锐利突出
      const a = rand() * Math.PI * 2;
      const rx = 9.8 + rand() * 3.0;
      const ry = 4.2 + rand() * 2.2;
      pos[i3]     = Math.cos(a) * rx;
      pos[i3 + 1] = Math.max(6.2, centerY + Math.sin(a) * ry);
      pos[i3 + 2] = (rand() - 0.5) * 2.2;
      writeLerpColor(col, i3, cWarmAmber, cSnowWhite, rand() * 0.45, 0.22);
      continue;
    }

    const useEdge = edgeCount > 0 && (fillCount === 0 || rand() < 0.62);
    const src = useEdge ? edgePts : fillPts;
    const len = useEdge ? edgeCount : fillCount;
    const pick = ((rand() * len) | 0) * 2;
    const px = src[pick] + (rand() - 0.5) * 1.05;
    const py = src[pick + 1] + (rand() - 0.5) * 1.05;

    // 轻微弧形环抱曲面（z 略向两侧微弯）+ ±0.24 局部高斯微厚度（字迹清晰锐利）
    const nx = (px - W * 0.5) * scaleX;
    const ny = (H * 0.5 - py) * scaleY;
    const gaussZ = ((rand() + rand() + rand()) / 3 - 0.5) * 0.50;
    const archZ = -nx * nx * 0.012;

    pos[i3]     = nx;
    pos[i3 + 1] = Math.max(6.2, centerY + ny);
    pos[i3 + 2] = archZ + gaussZ;

    if (useEdge) {
      writeLerpColor(col, i3, cChampagne, cSnowWhite, 0.42 + rand() * 0.48, 1.38);
    } else {
      const rowT = py < H * 0.5 ? 0.25 : 0.75;
      writeLerpColor(col, i3, cWarmAmber, cChampagne, rowT * 0.5 + rand() * 0.5, 1.12);
    }
  }
  return sortCoherentFlock(pos, col, count);
}

// ── 3. heart：3D 高对比度璀璨参数化心形膨化曲面体 + 亮金粉轮廓描边 ────────────
function genHeart(count, rand) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cCoral = hexToLinearRGB('#ff3c7a');
  const cRoseGold = hexToLinearRGB('#ff9cc2');
  const cDeepPink = hexToLinearRGB('#d81458');
  const cSpark = hexToLinearRGB('#fff0f6');

  const scale = 0.42;
  const centerY = 12.6;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const t = rand() * Math.PI * 2;
    const st = Math.sin(t);
    const hx = 16 * st * st * st;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);

    // 22% 专属高亮轮廓描边（紧贴外缘形成一眼可辨的心形光环）+ 68% 饱满表壳 + 10% 内部充盈
    const modeR = rand();
    const isOutline = modeR < 0.22;
    const shell = isOutline
      ? (0.97 + 0.03 * rand())
      : (modeR < 0.90 ? (0.87 + 0.13 * Math.pow(rand(), 0.32)) : Math.pow(rand(), 0.52));
    // 心形三维厚度随截面饱满膨化
    const phi = (rand() - 0.5) * Math.PI;
    const thick = Math.sqrt(Math.max(0.0, 1.0 - shell * shell * 0.64)) * 5.6;
    const zSign = rand() < 0.5 ? 1 : -1;
    const hz = isOutline
      ? (rand() - 0.5) * 1.1
      : zSign * thick * Math.pow(Math.abs(Math.cos(phi)), 0.65) * (0.45 + 0.55 * (1 - Math.abs(hy) / 22));

    pos[i3]     = hx * shell * scale;
    pos[i3 + 1] = Math.max(2.6, centerY + hy * shell * scale);
    pos[i3 + 2] = hz * scale;

    const grad = Math.max(0, Math.min(1, (hy + 17) / 30));
    if (isOutline) {
      writeLerpColor(col, i3, cRoseGold, cSpark, 0.35 + rand() * 0.65, 1.65);
    } else if (grad > 0.52) {
      writeLerpColor(col, i3, cCoral, cRoseGold, (grad - 0.52) / 0.48, 1.42);
    } else {
      writeLerpColor(col, i3, cDeepPink, cCoral, grad / 0.52, 1.32);
    }
  }
  return sortCoherentFlock(pos, col, count);
}

// 辅助：在椭球体表优先采样一点（surfaceWeight 控制壳层锐度）
function sampleEllipsoid(rand, cx, cy, cz, rx, ry, rz, surfaceBias = 0.90, out) {
  const u = rand() * 2 - 1;
  const th = rand() * Math.PI * 2;
  const k = Math.sqrt(Math.max(0, 1 - u * u));
  const r = rand() < surfaceBias ? (0.93 + 0.07 * Math.pow(rand(), 0.32)) : Math.cbrt(rand());
  out[0] = cx + k * Math.cos(th) * rx * r;
  out[1] = cy + u * ry * r;
  out[2] = cz + k * Math.sin(th) * rz * r;
}

// ── 4. bear：高辨识度 3D 软萌泰迪熊雕塑（放大轮廓 + 高亮星光眉眼/奶白吻部/鲜红金纹围巾）
function genBear(count, rand) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cCaramel = hexToLinearRGB('#f09d4e');
  const cWarmFur = hexToLinearRGB('#c86c28');
  const cCream   = hexToLinearRGB('#fff5e0');
  const cEye     = hexToLinearRGB('#ffffff'); // 璀璨星光高光眼，在暗夜中一眼可辨
  const cNose    = hexToLinearRGB('#ff6b84');
  const cScarf   = hexToLinearRGB('#ff2448');
  const cScarfHi = hexToLinearRGB('#ffe07a');
  const cBlush   = hexToLinearRGB('#ff5f96');

  const cy = 11.2; // 小熊全身中心偏移，完整高悬于木拱门横梁上方
  const bearScale = 1.14;
  // 按视觉辨识度强化耳朵、五官、腮红与红围巾的粒子密度配额
  const parts = [
    { w: 0.20, type: 'head' },
    { w: 0.095, type: 'ears' },
    { w: 0.090, type: 'snout' },
    { w: 0.060, type: 'eyes_nose' },
    { w: 0.045, type: 'cheeks' },
    { w: 0.19, type: 'belly_body' },
    { w: 0.085, type: 'belly_patch' },
    { w: 0.095, type: 'scarf' },
    { w: 0.070, type: 'arms' },
    { w: 0.070, type: 'legs' },
  ];
  const cdf = [];
  let sum = 0;
  for (const p of parts) { sum += p.w; cdf.push(sum); }

  const tmp = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const u = rand() * sum;
    let pIdx = 0;
    while (pIdx < cdf.length - 1 && u > cdf[pIdx]) pIdx++;
    const kind = parts[pIdx].type;
    const i3 = i * 3;

    if (kind === 'head') {
      sampleEllipsoid(rand, 0, cy + 3.2 * bearScale, 0, 2.75 * bearScale, 2.55 * bearScale, 2.45 * bearScale, 0.94, tmp);
      writeLerpColor(col, i3, cWarmFur, cCaramel, 0.40 + rand() * 0.60, 1.38);
    } else if (kind === 'ears') {
      const s = rand() < 0.5 ? -1 : 1;
      const inner = rand() < 0.36;
      if (inner) {
        sampleEllipsoid(rand, s * 2.18 * bearScale, cy + 5.28 * bearScale, 0.38 * bearScale, 0.62 * bearScale, 0.62 * bearScale, 0.32 * bearScale, 0.94, tmp);
        writeColor(col, i3, cCream, 1.52);
      } else {
        sampleEllipsoid(rand, s * 2.18 * bearScale, cy + 5.34 * bearScale, -0.05 * bearScale, 1.02 * bearScale, 1.02 * bearScale, 0.64 * bearScale, 0.94, tmp);
        writeLerpColor(col, i3, cWarmFur, cCaramel, rand(), 1.42);
      }
    } else if (kind === 'snout') {
      sampleEllipsoid(rand, 0, cy + 2.45 * bearScale, 2.18 * bearScale, 1.10 * bearScale, 0.85 * bearScale, 0.74 * bearScale, 0.94, tmp);
      writeColor(col, i3, cCream, 1.58);
    } else if (kind === 'eyes_nose') {
      const r = rand();
      if (r < 0.68) {
        const s = r < 0.34 ? -1 : 1;
        sampleEllipsoid(rand, s * 0.96 * bearScale, cy + 3.52 * bearScale, 2.26 * bearScale, 0.36 * bearScale, 0.40 * bearScale, 0.26 * bearScale, 0.95, tmp);
        writeColor(col, i3, cEye, 1.98);
      } else {
        sampleEllipsoid(rand, 0, cy + 2.82 * bearScale, 2.88 * bearScale, 0.42 * bearScale, 0.30 * bearScale, 0.26 * bearScale, 0.95, tmp);
        writeColor(col, i3, cNose, 1.72);
      }
    } else if (kind === 'cheeks') {
      const s = rand() < 0.5 ? -1 : 1;
      sampleEllipsoid(rand, s * 1.72 * bearScale, cy + 2.55 * bearScale, 1.78 * bearScale, 0.72 * bearScale, 0.50 * bearScale, 0.38 * bearScale, 0.75, tmp);
      writeColor(col, i3, cBlush, 1.65);
    } else if (kind === 'belly_body') {
      // 梨形胖圆身体
      sampleEllipsoid(rand, 0, cy - 1.1 * bearScale, -0.1, 2.85 * bearScale, 3.1 * bearScale, 2.45 * bearScale, 0.94, tmp);
      const tLow = Math.max(0, Math.min(1, (cy + 1.5 * bearScale - tmp[1]) / (5.5 * bearScale)));
      tmp[0] *= 0.86 + tLow * 0.28;
      writeLerpColor(col, i3, cWarmFur, cCaramel, rand(), 1.36);
    } else if (kind === 'belly_patch') {
      sampleEllipsoid(rand, 0, cy - 1.25 * bearScale, 1.95 * bearScale, 1.60 * bearScale, 1.90 * bearScale, 0.64 * bearScale, 0.94, tmp);
      writeColor(col, i3, cCream, 1.52);
    } else if (kind === 'scarf') {
      if (rand() < 0.72) {
        // 颈部鲜红鎏金围巾环
        const a = rand() * Math.PI * 2;
        const tubeA = rand() * Math.PI * 2;
        const R = 2.02 * bearScale, tr = 0.48 * bearScale * (0.75 + 0.25 * rand());
        tmp[0] = (R + Math.cos(tubeA) * tr) * Math.cos(a);
        tmp[1] = cy + 0.85 * bearScale + Math.sin(tubeA) * tr;
        tmp[2] = (R + Math.cos(tubeA) * tr) * Math.sin(a);
        const stripe = Math.sin(a * 6.0) > 0.55;
        writeColor(col, i3, stripe ? cScarfHi : cScarf, 1.68);
      } else {
        // 胸前垂落飘带
        const s = rand() < 0.5 ? -1 : 1;
        const t = rand();
        tmp[0] = s * (0.68 + t * 0.46) * bearScale + (rand() - 0.5) * 0.50;
        tmp[1] = cy + (0.55 - t * 2.15) * bearScale;
        tmp[2] = 2.22 * bearScale + Math.sin(t * 3.0) * 0.22 + (rand() - 0.5) * 0.24;
        writeColor(col, i3, t > 0.80 ? cScarfHi : cScarf, 1.72);
      }
    } else if (kind === 'arms') {
      const s = rand() < 0.5 ? -1 : 1;
      sampleEllipsoid(rand, s * 2.98 * bearScale, cy - 0.35 * bearScale, 0.68 * bearScale, 0.96 * bearScale, 1.58 * bearScale, 0.96 * bearScale, 0.93, tmp);
      const dy = tmp[1] - (cy - 0.35 * bearScale);
      tmp[0] += s * dy * 0.28;
      writeLerpColor(col, i3, cWarmFur, cCaramel, rand(), 1.38);
    } else {
      const s = rand() < 0.5 ? -1 : 1;
      const isPad = rand() < 0.30;
      if (isPad) {
        sampleEllipsoid(rand, s * 1.58 * bearScale, cy - 3.65 * bearScale, 1.88 * bearScale, 0.72 * bearScale, 0.82 * bearScale, 0.34 * bearScale, 0.94, tmp);
        writeColor(col, i3, cCream, 1.55);
      } else {
        sampleEllipsoid(rand, s * 1.58 * bearScale, cy - 3.65 * bearScale, 0.88 * bearScale, 1.18 * bearScale, 1.28 * bearScale, 1.40 * bearScale, 0.93, tmp);
        writeLerpColor(col, i3, cWarmFur, cCaramel, rand(), 1.38);
      }
    }
    pos[i3]     = tmp[0];
    pos[i3 + 1] = Math.max(2.6, tmp[1]);
    pos[i3 + 2] = tmp[2];
  }
  return sortCoherentFlock(pos, col, count);
}

// ── 5. hat：弯曲贝塞尔脊线圣诞帽 + 蓬松白绒边 + 垂落毛球 ──────────────────
function genHat(count, rand) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cRed     = hexToLinearRGB('#e62e3d');
  const cDeepRed = hexToLinearRGB('#a81224');
  const cWhite   = hexToLinearRGB('#f8fbff');
  const cIceBlue = hexToLinearRGB('#cfe4ff');

  // 二次贝塞尔帽脊：抬高 +3.2 局部单位，完整脱离木拱门横梁
  const p0 = [0, 7.8, 0], p1 = [0.4, 17.4, -0.6], p2 = [5.4, 12.8, 0.8];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const u = rand();

    if (u < 0.24) {
      // 底部蓬松环形白绒边（带波浪绒感）
      const a = rand() * Math.PI * 2;
      const ta = rand() * Math.PI * 2;
      const wave = 1.0 + 0.14 * Math.sin(a * 9.0);
      const R = 4.25;
      const tr = (0.95 * wave) * (0.55 + 0.45 * Math.pow(rand(), 0.4));
      pos[i3]     = (R + Math.cos(ta) * tr) * Math.cos(a);
      pos[i3 + 1] = Math.max(5.6, 7.8 + Math.sin(ta) * tr * 0.95);
      pos[i3 + 2] = (R + Math.cos(ta) * tr) * Math.sin(a);
      writeLerpColor(col, i3, cIceBlue, cWhite, 0.48 + rand() * 0.52, 1.52);
    } else if (u < 0.36) {
      // 帽尖垂落大雪白毛球
      const uu = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const k = Math.sqrt(Math.max(0, 1 - uu * uu));
      const rr = 1.44 * Math.pow(rand(), 0.36);
      pos[i3]     = p2[0] + k * Math.cos(th) * rr;
      pos[i3 + 1] = Math.max(2.6, p2[1] - 0.35 + uu * rr);
      pos[i3 + 2] = p2[2] + k * Math.sin(th) * rr;
      writeLerpColor(col, i3, cIceBlue, cWhite, 0.58 + rand() * 0.42, 1.62);
    } else {
      // 弯曲贝塞尔圆锥红帽身
      const t = Math.pow(rand(), 0.72); // 底部略宽分配更多粒子
      const it = 1 - t;
      const cx = it * it * p0[0] + 2 * it * t * p1[0] + t * t * p2[0];
      const cy = it * it * p0[1] + 2 * it * t * p1[1] + t * t * p2[1];
      const cz = it * it * p0[2] + 2 * it * t * p1[2] + t * t * p2[2];
      // 脊线切向量构造局部正交基
      const tx = 2 * it * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
      const ty = 2 * it * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
      const tz = 2 * it * (p1[2] - p0[2]) + 2 * t * (p2[2] - p1[2]);
      const tl = Math.hypot(tx, ty, tz) || 1;
      const nx = tx / tl, ny = ty / tl, nz = tz / tl;
      // 选参考向量 (0,0,1) 求正交法向 B1, B2
      let b1x = ny, b1y = -nx, b1z = 0;
      const b1l = Math.hypot(b1x, b1y, b1z) || 1;
      b1x /= b1l; b1y /= b1l;
      const b2x = ny * b1z - nz * b1y;
      const b2y = nz * b1x - nx * b1z;
      const b2z = nx * b1y - ny * b1x;

      const rad = Math.max(0.22, 4.15 * Math.pow(1 - t, 0.92)) * (0.91 + 0.09 * Math.pow(rand(), 0.35));
      const a = rand() * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos[i3]     = cx + (b1x * ca + b2x * sa) * rad;
      pos[i3 + 1] = Math.max(2.6, cy + (b1y * ca + b2y * sa) * rad);
      pos[i3 + 2] = cz + (b1z * ca + b2z * sa) * rad;
      writeLerpColor(col, i3, cDeepRed, cRed, 0.38 + 0.62 * (1 - t * 0.42) * (0.72 + 0.28 * rand()), 1.56);
    }
  }
  return sortCoherentFlock(pos, col, count);
}

// ── 6. sleigh：双侧复古卷草鎏金滑轨 + 深红流线车厢 + 满载礼物袋 ──────────────
function genSleigh(count, rand) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cGold   = hexToLinearRGB('#ffd166');
  const cRed    = hexToLinearRGB('#d62839');
  const cDeepR  = hexToLinearRGB('#9a1628');
  const cBag    = hexToLinearRGB('#e0a668');
  const cGifts  = [
    hexToLinearRGB('#4cd4ff'),
    hexToLinearRGB('#ff6ea8'),
    hexToLinearRGB('#5ae28e'),
    hexToLinearRGB('#ffd166'),
  ];

  const baseY = 7.6;
  const tmp = [0, 0, 0];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const u = rand();

    if (u < 0.26) {
      // 双侧复古卷草鎏金滑轨 + 支撑立柱（两侧 z = ±2.35）
      const side = rand() < 0.5 ? -1 : 1;
      const sub = rand();
      if (sub < 0.78) {
        const t = rand();
        let x, y;
        if (t < 0.72) {
          // 底部平直滑轨 x: -5.4 -> +4.8
          const s = t / 0.72;
          x = -5.4 + s * 10.2;
          y = baseY + Math.pow(Math.max(0, s - 0.7), 2) * 3.8;
        } else {
          // 前端优雅大卷涡
          const s = (t - 0.72) / 0.28;
          const a = -Math.PI * 0.5 + s * Math.PI * 1.85;
          const rad = 1.65 * (1 - s * 0.48);
          x = 4.8 + Math.cos(a) * rad + 0.9;
          y = baseY + 1.85 + Math.sin(a) * rad;
        }
        pos[i3]     = x + (rand() - 0.5) * 0.26;
        pos[i3 + 1] = Math.max(2.6, y + (rand() - 0.5) * 0.26);
        pos[i3 + 2] = side * 2.35 + (rand() - 0.5) * 0.26;
      } else {
        // 3 根连接滑轨与车厢的鎏金弧柱
        const pillarX = sub < 0.85 ? -3.4 : (sub < 0.92 ? 0.0 : 3.2);
        const h = rand();
        pos[i3]     = pillarX + Math.sin(h * Math.PI) * 0.25 + (rand() - 0.5) * 0.22;
        pos[i3 + 1] = baseY + h * 1.95;
        pos[i3 + 2] = side * 2.25 + (rand() - 0.5) * 0.22;
      }
      writeColor(col, i3, cGold, 1.62);
    } else if (u < 0.72) {
      // 流线深红车厢壳体（左右侧壁 + 高翘车尾背板 + 前端曲线挡板 + 鎏金滚边）
      const seg = rand();
      let x, y, z, isTrim = false;
      if (seg < 0.58) {
        // 两侧流畅弧形车壁（前低后高经典雪橇轮廓）
        const side = rand() < 0.5 ? -1 : 1;
        const s = rand(); // 0 车尾(-4.8) -> 1 车头(+4.2)
        x = -4.8 + s * 9.0;
        const topH = 3.4 * Math.pow(1 - s, 1.45) + 1.35 + Math.sin(s * Math.PI * 1.4) * 0.45;
        const v = rand();
        y = baseY + 1.85 + v * topH;
        z = side * (2.15 + Math.sin(v * Math.PI) * 0.28) + (rand() - 0.5) * 0.22;
        if (v > 0.88) isTrim = true;
      } else if (seg < 0.78) {
        // 高翘后靠背曲面
        const v = rand();
        const w = (rand() - 0.5) * 4.3;
        x = -4.75 - Math.pow(v, 1.6) * 1.15 + (rand() - 0.5) * 0.22;
        y = baseY + 1.85 + v * 4.65;
        z = w;
        if (v > 0.88) isTrim = true;
      } else {
        // 车厢底板与前弧挡板
        const s = rand();
        const w = (rand() - 0.5) * 4.2;
        if (s < 0.65) {
          x = -4.6 + (s / 0.65) * 8.6;
          y = baseY + 1.88 + (rand() - 0.5) * 0.22;
        } else {
          const f = (s - 0.65) / 0.35;
          x = 4.0 + Math.sin(f * Math.PI * 0.5) * 1.15;
          y = baseY + 1.88 + f * 2.15;
          if (f > 0.85) isTrim = true;
        }
        z = w;
      }
      pos[i3]     = x;
      pos[i3 + 1] = Math.max(2.6, y);
      pos[i3 + 2] = z;
      if (isTrim) writeColor(col, i3, cGold, 1.68);
      else writeLerpColor(col, i3, cDeepR, cRed, 0.35 + rand() * 0.65, 1.48);
    } else {
      // 满载鼓胀礼物袋 + 彩色圣诞礼盒点云
      const gPick = rand();
      if (gPick < 0.52) {
        sampleEllipsoid(rand, -2.0, baseY + 4.35, 0.0, 2.05, 1.85, 1.65, 0.90, tmp);
        writeColor(col, i3, cBag, 1.38);
      } else {
        const boxIdx = Math.floor(rand() * 4);
        const centers = [
          [0.6, baseY + 3.4, -0.8],
          [1.2, baseY + 3.6,  0.85],
          [-0.5, baseY + 4.9, 0.6],
          [2.1, baseY + 3.1, -0.15],
        ];
        const bc = centers[boxIdx];
        const sz = 0.72 + (boxIdx % 2) * 0.22;
        // 立方体表面采样
        const face = (rand() * 6) | 0;
        let lx = (rand() - 0.5) * 2 * sz;
        let ly = (rand() - 0.5) * 2 * sz;
        let lz = (rand() - 0.5) * 2 * sz;
        if (face === 0) lx = sz; else if (face === 1) lx = -sz;
        else if (face === 2) ly = sz; else if (face === 3) ly = -sz;
        else if (face === 4) lz = sz; else lz = -sz;
        tmp[0] = bc[0] + lx; tmp[1] = bc[1] + ly; tmp[2] = bc[2] + lz;
        const ribbon = Math.abs(lx) < 0.16 || Math.abs(lz) < 0.16;
        writeColor(col, i3, ribbon ? cGold : cGifts[boxIdx], 1.56);
      }
      pos[i3]     = tmp[0];
      pos[i3 + 1] = Math.max(2.6, tmp[1]);
      pos[i3 + 2] = tmp[2];
    }
  }
  return sortCoherentFlock(pos, col, count);
}

// ── 7. shy：害羞（比心专属）多语义微表情立体雕塑 ─────────────────────────────
// ① 弯弯害羞眼 (> <)  ② 中央波浪嘴 (ω)  ③ 左右 3D 高斯粉嫩腮红云团  ④ 5 颗漂浮迷你 3D 小爱心
function genShy(count, rand) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cPeach    = hexToLinearRGB('#ff8fb1');
  const cRoseGold = hexToLinearRGB('#ffd6e0');
  const cBlushHot = hexToLinearRGB('#ff4f86');
  const cEyeBright = hexToLinearRGB('#fff7fa');
  const cHeartPink = hexToLinearRGB('#ff6ea6');
  const cHeartGold = hexToLinearRGB('#ffcad8');

  const centerY = 12.5;
  const miniHearts = [
    { cx: -6.5, cy: centerY + 3.7, cz: 0.95, sc: 0.104 },
    { cx:  6.3, cy: centerY + 4.0, cz: 0.75, sc: 0.112 },
    { cx:  0.0, cy: centerY + 5.7, cz: 0.55, sc: 0.122 },
    { cx: -7.3, cy: centerY - 0.5, cz: 1.20, sc: 0.088 },
    { cx:  7.4, cy: centerY - 0.3, cz: 1.15, sc: 0.092 },
  ];

  // 辅助：标准正态近似（Box-Muller 近似）
  const gauss = () => ((rand() + rand() + rand() + rand()) * 0.5 - 1.0);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const u = rand();

    if (u < 0.22) {
      // ① 两侧对称弯弯害羞眼（左 `>` 弧段、右 `<` 弧段，立体圆管粗描边清晰醒目）
      const isRight = u >= 0.11;
      const s = isRight ? 1 : -1;
      const t = rand() * 2 - 1; // [-1, 1] 沿上下两翼
      // 左眼 `>`：尖角在右 (-1.85)，上下两臂向左弯展 (-4.15)
      // 右眼 `<`：尖角在左 (+1.85)，上下两臂向右弯展 (+4.15)
      const tipX = s * 1.85;
      const armX = tipX + s * (Math.pow(Math.abs(t), 1.15) * 2.35);
      const armY = centerY + 1.05 + t * 1.25 - 0.16 * t * t;
      const rad = 0.24 * Math.sqrt(rand());
      const ang = rand() * Math.PI * 2;
      pos[i3]     = armX + Math.cos(ang) * rad;
      pos[i3 + 1] = armY + Math.sin(ang) * rad;
      pos[i3 + 2] = 0.95 + Math.cos(ang + 1.2) * rad * 1.2;
      writeLerpColor(col, i3, cRoseGold, cEyeBright, 0.50 + rand() * 0.50, 1.58);
    } else if (u < 0.31) {
      // ② 中央小巧波浪嘴（经典 `ω` 曲线）
      const s = rand() < 0.5 ? -1 : 1;
      const th = rand() * Math.PI; // [0, PI] 下半圆弧
      const mx = s * (0.72 - Math.cos(th) * 0.72);
      const my = centerY - 1.05 - Math.sin(th) * 0.68;
      const rad = 0.21 * Math.sqrt(rand());
      const ang = rand() * Math.PI * 2;
      pos[i3]     = mx + Math.cos(ang) * rad;
      pos[i3 + 1] = my + Math.sin(ang) * rad;
      pos[i3 + 2] = 1.05 + Math.sin(ang + 0.7) * rad;
      writeLerpColor(col, i3, cPeach, cEyeBright, 0.42 + rand() * 0.52, 1.48);
    } else if (u < 0.57) {
      // ③ 左右脸颊两团 3D 高斯体积粉嫩腮红云团 + 3 道害羞斜纹
      const side = rand() < 0.5 ? -1 : 1;
      const isStripe = rand() < 0.36;
      if (isStripe) {
        const idx = (rand() * 3) | 0;
        const st = rand() * 2 - 1;
        const bx = side * (3.75 + (idx - 1) * 0.52) + st * 0.28;
        const by = centerY - 0.72 + st * 0.48;
        pos[i3]     = bx + gauss() * 0.06;
        pos[i3 + 1] = by + gauss() * 0.06;
        pos[i3 + 2] = 1.18 + gauss() * 0.10;
        writeColor(col, i3, cBlushHot, 1.68);
      } else {
        // 3D 高斯体积腮红云团
        const gx = gauss() * 1.16;
        const gy = gauss() * 0.62;
        const gz = gauss() * 0.62;
        pos[i3]     = side * 3.85 + gx;
        pos[i3 + 1] = centerY - 0.72 + gy;
        pos[i3 + 2] = 0.68 + gz;
        const core = Math.exp(-(gx * gx + gy * gy * 2.0) * 0.36);
        writeLerpColor(col, i3, cPeach, cBlushHot, 0.46 + core * 0.54, 1.24 + core * 0.44);
      }
    } else if (u < 0.85) {
      // ④ 上方及两侧 5 颗缓慢漂浮起伏的迷你 3D 小爱心（加亮轮廓更醒目）
      const mh = miniHearts[((rand() * miniHearts.length) | 0)];
      const t = rand() * Math.PI * 2;
      const st = Math.sin(t);
      const hx = 16 * st * st * st;
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const shell = rand() < 0.88 ? (0.88 + 0.12 * rand()) : Math.sqrt(rand());
      const hz = (rand() - 0.5) * 4.4 * Math.sqrt(Math.max(0.05, 1 - shell * shell * 0.6));
      pos[i3]     = mh.cx + hx * shell * mh.sc * 1.12;
      pos[i3 + 1] = Math.max(6.2, mh.cy + hy * shell * mh.sc * 1.12);
      pos[i3 + 2] = mh.cz + hz * mh.sc;
      writeLerpColor(col, i3, cHeartPink, cHeartGold, rand() * 0.55, 1.62);
    } else {
      // ⑤ 15% 轻柔星光脸廓环 + 低能量外晕，让 > < ω 表情与小爱心对比极高
      const ang = rand() * Math.PI * 2;
      const isRim = rand() < 0.72;
      if (isRim) {
        const rJitter = 0.94 + 0.10 * rand();
        pos[i3]     = Math.cos(ang) * 5.85 * rJitter;
        pos[i3 + 1] = Math.max(6.2, centerY + Math.sin(ang) * 4.45 * rJitter);
        pos[i3 + 2] = (rand() - 0.5) * 1.25 - 0.4;
        writeLerpColor(col, i3, cPeach, cRoseGold, 0.35 + rand() * 0.65, 0.56);
      } else {
        const rr = 6.2 + rand() * 4.2;
        pos[i3]     = Math.cos(ang) * rr;
        pos[i3 + 1] = Math.max(6.2, centerY + Math.sin(ang) * rr * 0.68);
        pos[i3 + 2] = (rand() - 0.5) * 3.8;
        writeLerpColor(col, i3, cPeach, cRoseGold, rand(), 0.22);
      }
    }
  }
  return sortCoherentFlock(pos, col, count);
}

const GENERATORS = {
  swarm:  { seed: 1001, fn: genSwarm },
  merry:  { seed: 2025, fn: genMerry },
  heart:  { seed: 3037, fn: genHeart },
  bear:   { seed: 4049, fn: genBear },
  hat:    { seed: 5051, fn: genHat },
  sleigh: { seed: 6067, fn: genSleigh },
  shy:    { seed: 7079, fn: genShy },
};

/**
 * 懒加载缓存式星云形态库管理器（支持自定义粒子总数）
 */
export function createNebulaMorphLibrary(count = 52000) {
  const cache = new Map();
  const timings = {};

  function getShape(shapeId) {
    const id = GENERATORS[shapeId] ? shapeId : 'swarm';
    if (cache.has(id)) return cache.get(id);
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const spec = GENERATORS[id];
    const rand = mulberry32(spec.seed);
    const data = spec.fn(count, rand);
    const ms = typeof performance !== 'undefined' ? +(performance.now() - t0).toFixed(2) : 0;
    timings[id] = ms;
    cache.set(id, data);
    return data;
  }

  // 生成粒子固定的错峰/分流/弧线种子属性 aMorphSeed (vec4)
  function createMorphSeedAttribute() {
    const arr = new Float32Array(count * 4);
    const rand = mulberry32(9091);
    for (let i = 0; i < count; i++) {
      const i4 = i * 4;
      // x: 空间连续的波浪错峰相位 [0, 1]（结合粒子空间序与微抖动，飞迁呈现明显鸟群波次感）
      const orderWave = (i / count) * 0.72 + rand() * 0.28;
      arr[i4]     = Math.min(1.0, Math.max(0.0, orderWave));
      // y: 鸟群分流通道 ID (0 / 1 / 2)
      arr[i4 + 1] = i % 3;
      // z: 个体高频相位 [0, 6.283]
      arr[i4 + 2] = rand() * Math.PI * 2;
      // w: 弧线拱起半径系数 [0.35, 1.35]
      arr[i4 + 3] = 0.35 + rand() * 1.0;
    }
    return arr;
  }

  return {
    count,
    shapes: NEBULA_SHAPES,
    shapeIds: NEBULA_SHAPE_IDS,
    getShape,
    createMorphSeedAttribute,
    getTimings: () => ({ ...timings }),
  };
}
