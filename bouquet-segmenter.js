// 《初雪山谷》纯前端离线花卉智能检测与抠图引擎（CIELAB/HSV + Sobel 梯度阻断 + 绿叶抑制 + 孔洞填充 + 柔边羽化）
// 100% 离线零外部依赖，单次检测 < 30ms

const WORK_MAX_SIDE = 168;
const OUT_SIZE = 512;

const TOLERANCE_PRESETS = {
  tight: { labThresh: 26, edgePenalty: 0.58, greenPenalty: 22, radialWeight: 18, maxRadiusRatio: 0.34 },
  standard: { labThresh: 36, edgePenalty: 0.44, greenPenalty: 18, radialWeight: 13, maxRadiusRatio: 0.42 },
  loose: { labThresh: 48, edgePenalty: 0.32, greenPenalty: 13, radialWeight: 9, maxRadiusRatio: 0.48 },
};

function rgbToLab(r, g, b) {
  let sr = r / 255;
  let sg = g / 255;
  let sb = b / 255;
  sr = sr > 0.04045 ? Math.pow((sr + 0.055) / 1.055, 2.4) : sr / 12.92;
  sg = sg > 0.04045 ? Math.pow((sg + 0.055) / 1.055, 2.4) : sg / 12.92;
  sb = sb > 0.04045 ? Math.pow((sb + 0.055) / 1.055, 2.4) : sb / 12.92;

  let x = (sr * 0.4124 + sg * 0.3576 + sb * 0.1805) / 0.95047;
  let y = (sr * 0.2126 + sg * 0.7152 + sb * 0.0722) / 1.00000;
  let z = (sr * 0.0193 + sg * 0.1192 + sb * 0.9505) / 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max > 1e-5 ? d / max : 0;
  return [h, s, max];
}

function isGreenFoliage(h, s, v) {
  return h >= 68 && h <= 165 && s >= 0.20 && v >= 0.10 && v <= 0.88;
}

export function resizeImageToCanvas(img, maxSide = 1024) {
  const nw = img.naturalWidth || img.width || 512;
  const nh = img.naturalHeight || img.height || 512;
  const scale = Math.min(1, maxSide / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  return c;
}

function buildFallbackCutout(srcCanvas, u, v) {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const cx = Math.max(0, Math.min(sw - 1, Math.round(u * sw)));
  const cy = Math.max(0, Math.min(sh - 1, Math.round(v * sh)));
  const rad = Math.max(28, Math.round(Math.min(sw, sh) * 0.21));
  const x0 = Math.max(0, cx - rad);
  const y0 = Math.max(0, cy - rad);
  const x1 = Math.min(sw, cx + rad);
  const y1 = Math.min(sh, cy + rad);
  const cw = Math.max(1, x1 - x0);
  const ch = Math.max(1, y1 - y0);

  const out = document.createElement("canvas");
  out.width = OUT_SIZE;
  out.height = OUT_SIZE;
  const og = out.getContext("2d");

  const pad = 34;
  const drawSize = OUT_SIZE - pad * 2;
  const scale = Math.min(drawSize / cw, drawSize / ch);
  const dw = cw * scale;
  const dh = ch * scale;
  const dx = (OUT_SIZE - dw) * 0.5;
  const dy = (OUT_SIZE - dh) * 0.5;

  og.save();
  og.beginPath();
  // 柔和 6 瓣花形轮廓回退
  const rBase = Math.min(dw, dh) * 0.46;
  const ocx = OUT_SIZE * 0.5;
  const ocy = OUT_SIZE * 0.5;
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = rBase * (0.88 + 0.12 * Math.cos(a * 6));
    const px = ocx + Math.cos(a) * r;
    const py = ocy + Math.sin(a) * r;
    if (i === 0) og.moveTo(px, py);
    else og.lineTo(px, py);
  }
  og.closePath();
  og.clip();
  og.drawImage(srcCanvas, x0, y0, cw, ch, dx, dy, dw, dh);
  og.restore();

  // 边缘柔羽化
  og.save();
  og.globalCompositeOperation = "destination-in";
  const rg = og.createRadialGradient(ocx, ocy, rBase * 0.68, ocx, ocy, rBase * 1.02);
  rg.addColorStop(0, "rgba(255,255,255,1)");
  rg.addColorStop(0.84, "rgba(255,255,255,0.92)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  og.fillStyle = rg;
  og.fillRect(0, 0, OUT_SIZE, OUT_SIZE);
  og.restore();

  const contour = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r = rad * (0.88 + 0.12 * Math.cos(a * 6));
    contour.push([
      Math.max(0, Math.min(1, (cx + Math.cos(a) * r) / sw)),
      Math.max(0, Math.min(1, (cy + Math.sin(a) * r) / sh)),
    ]);
  }
  return {
    cutoutCanvas: out,
    contour,
    bboxNorm: { x: x0 / sw, y: y0 / sh, w: cw / sw, h: ch / sh },
    alphaCoverage: 0.42,
    usedFallback: true,
  };
}

export function segmentFlowerAtPoint(srcCanvas, u, v, { tolerance = "standard" } = {}) {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const preset = TOLERANCE_PRESETS[tolerance] || TOLERANCE_PRESETS.standard;
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  if (!sw || !sh) {
    return { ...buildFallbackCutout(srcCanvas, 0.5, 0.5), elapsedMs: 0 };
  }

  // 1. 缩放至工作画布（长边 <= 280px）保证 < 30ms
  const scale = Math.min(1, WORK_MAX_SIDE / Math.max(sw, sh));
  const w = Math.max(24, Math.round(sw * scale));
  const h = Math.max(24, Math.round(sh * scale));
  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wg = work.getContext("2d", { willReadFrequently: true });
  wg.drawImage(srcCanvas, 0, 0, w, h);
  const imgData = wg.getImageData(0, 0, w, h).data;

  const cx = Math.max(1, Math.min(w - 2, Math.round(u * w)));
  const cy = Math.max(1, Math.min(h - 2, Math.round(v * h)));
  const total = w * h;

  // 2. 预计算亮度 + Lab + HSV + Sobel 边缘梯度
  const labL = new Float32Array(total);
  const labA = new Float32Array(total);
  const labB = new Float32Array(total);
  const hsvH = new Float32Array(total);
  const hsvS = new Float32Array(total);
  const hsvV = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const r = imgData[o];
    const g = imgData[o + 1];
    const b = imgData[o + 2];
    const [L, A, B] = rgbToLab(r, g, b);
    labL[i] = L;
    labA[i] = A;
    labB[i] = B;
    const [H, S, V] = rgbToHsv(r, g, b);
    hsvH[i] = H;
    hsvS[i] = S;
    hsvV[i] = V;
  }

  const grad = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const gx =
        -labL[idx - w - 1] + labL[idx - w + 1]
        - 2 * labL[idx - 1] + 2 * labL[idx + 1]
        - labL[idx + w - 1] + labL[idx + w + 1];
      const gy =
        -labL[idx - w - 1] - 2 * labL[idx - w] - labL[idx - w + 1]
        + labL[idx + w - 1] + 2 * labL[idx + w] + labL[idx + w + 1];
      grad[idx] = Math.min(100, Math.hypot(gx, gy) * 0.25);
    }
  }

  // 3. 采样点击核心圆盘前景种子统计（半径 6px）+ 远环背景参考
  const seedR = Math.max(4, Math.round(Math.min(w, h) * 0.032));
  let sL = 0, sA = 0, sB = 0, sCnt = 0, greenSeedCnt = 0;
  for (let dy = -seedR; dy <= seedR; dy++) {
    for (let dx = -seedR; dx <= seedR; dx++) {
      if (dx * dx + dy * dy > seedR * seedR) continue;
      const px = cx + dx;
      const py = cy + dy;
      if (px < 0 || px >= w || py < 0 || py >= h) continue;
      const idx = py * w + px;
      sL += labL[idx];
      sA += labA[idx];
      sB += labB[idx];
      if (isGreenFoliage(hsvH[idx], hsvS[idx], hsvV[idx])) greenSeedCnt++;
      sCnt++;
    }
  }
  if (sCnt === 0) {
    return { ...buildFallbackCutout(srcCanvas, u, v), elapsedMs: 1 };
  }
  sL /= sCnt;
  sA /= sCnt;
  sB /= sCnt;
  const seedIsGreen = greenSeedCnt > sCnt * 0.45;

  // 背景参考（图像四边采样）
  let bL = 0, bA = 0, bB = 0, bCnt = 0;
  for (let x = 0; x < w; x += 3) {
    for (const y of [1, h - 2]) {
      const idx = y * w + x;
      bL += labL[idx];
      bA += labA[idx];
      bB += labB[idx];
      bCnt++;
    }
  }
  for (let y = 0; y < h; y += 3) {
    for (const x of [1, w - 2]) {
      const idx = y * w + x;
      bL += labL[idx];
      bA += labA[idx];
      bB += labB[idx];
      bCnt++;
    }
  }
  if (bCnt > 0) {
    bL /= bCnt;
    bA /= bCnt;
    bB /= bCnt;
  }

  // 4. 边缘梯度阻断 + Lab 色彩距离 + 径向软先验 + 绿叶背景抑制的区域生长
  const mask = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;
  const maxRad = Math.max(24, Math.min(w, h) * preset.maxRadiusRatio);

  const seedIdx = cy * w + cx;
  mask[seedIdx] = 1;
  visited[seedIdx] = 1;
  queue[qTail++] = seedIdx;

  // 把小核心圆盘内平滑低梯度像素一起作为初始种子
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dx * dx + dy * dy > 9) continue;
      const px = cx + dx;
      const py = cy + dy;
      if (px <= 0 || px >= w - 1 || py <= 0 || py >= h - 1) continue;
      const ni = py * w + px;
      if (!visited[ni]) {
        visited[ni] = 1;
        mask[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  const dirs = [-1, 1, -w, w];
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const x = cur % w;
    const y = (cur - x) / w;
    const cL = labL[cur];
    const cA = labA[cur];
    const cB = labB[cur];

    for (let d = 0; d < 4; d++) {
      const ni = cur + dirs[d];
      if (ni < 0 || ni >= total || visited[ni]) continue;
      const nx = ni % w;
      const ny = (ni - nx) / w;
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
      if (nx <= 0 || nx >= w - 1 || ny <= 0 || ny >= h - 1) continue;

      const distR = Math.hypot(nx - cx, ny - cy);
      if (distR > maxRad) continue;

      const dSeed = Math.hypot(labL[ni] - sL, (labA[ni] - sA) * 1.15, (labB[ni] - sB) * 1.15);
      const dLocal = Math.hypot(labL[ni] - cL, labA[ni] - cA, labB[ni] - cB);
      const dBg = Math.hypot(labL[ni] - bL, labA[ni] - bA, labB[ni] - bB);

      let cost = dSeed * 0.72 + dLocal * 0.45 + grad[ni] * preset.edgePenalty + (distR / maxRad) * preset.radialWeight;
      if (!seedIsGreen && isGreenFoliage(hsvH[ni], hsvS[ni], hsvV[ni])) {
        cost += preset.greenPenalty;
      }
      // 暗部阴影背景轻惩罚（当花朵本身较亮时）
      if (sL > 42 && labL[ni] < 18 && hsvS[ni] < 0.35) {
        cost += 18;
      }
      // 若像素明显更靠近远环背景而非花瓣种子，施加轻微背景排斥
      if (dBg + 8 < dSeed && distR > seedR * 1.6) {
        cost += 12;
      }

      if (cost <= preset.labThresh) {
        visited[ni] = 1;
        mask[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  // 5. 内部孔洞自动填充（保留白/粉花瓣中间的黄/深色花蕊）
  const extBg = new Uint8Array(total);
  qHead = 0;
  qTail = 0;
  for (let x = 0; x < w; x++) {
    for (const y of [0, h - 1]) {
      const idx = y * w + x;
      if (!mask[idx] && !extBg[idx]) {
        extBg[idx] = 1;
        queue[qTail++] = idx;
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (const x of [0, w - 1]) {
      const idx = y * w + x;
      if (!mask[idx] && !extBg[idx]) {
        extBg[idx] = 1;
        queue[qTail++] = idx;
      }
    }
  }
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const x = cur % w;
    const y = (cur - x) / w;
    for (let d = 0; d < 4; d++) {
      const ni = cur + dirs[d];
      if (ni < 0 || ni >= total || extBg[ni] || mask[ni]) continue;
      const nx = ni % w;
      const ny = (ni - nx) / w;
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
      extBg[ni] = 1;
      queue[qTail++] = ni;
    }
  }
  for (let i = 0; i < total; i++) {
    if (!extBg[i]) mask[i] = 1;
  }

  // 6. 轻量形态学平滑（3x3 闭运算去除细碎毛刺）
  const smooth = new Uint8Array(total);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      let sum = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          sum += mask[idx + oy * w + ox];
        }
      }
      smooth[idx] = sum >= 5 ? 1 : 0;
    }
  }

  // 仅保留包含点击点的主连通域并统计外接框
  const finalMask = new Uint8Array(total);
  qHead = 0;
  qTail = 0;
  if (smooth[seedIdx]) {
    finalMask[seedIdx] = 1;
    queue[qTail++] = seedIdx;
  }
  let minX = w, minY = h, maxX = 0, maxY = 0, fgCount = 0;
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const x = cur % w;
    const y = (cur - x) / w;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    fgCount++;
    for (let d = 0; d < 4; d++) {
      const ni = cur + dirs[d];
      if (ni < 0 || ni >= total || finalMask[ni] || !smooth[ni]) continue;
      const nx = ni % w;
      const ny = (ni - nx) / w;
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
      finalMask[ni] = 1;
      queue[qTail++] = ni;
    }
  }

  const areaRatio = fgCount / total;
  const elapsedMs = +(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0).toFixed(1));
  // 若分割面积过小或覆盖全图（纯色无边界），优雅回退为柔和花形羽化抠图
  if (fgCount < 45 || areaRatio > 0.72 || maxX - minX < 8 || maxY - minY < 8) {
    return { ...buildFallbackCutout(srcCanvas, u, v), elapsedMs };
  }

  // 7. 提取归一化轮廓点（用于照片表面白金高亮光边闪动）
  const angleBins = 48;
  const maxDistPerBin = new Float32Array(angleBins);
  const binPtX = new Float32Array(angleBins);
  const binPtY = new Float32Array(angleBins);
  const fcx = (minX + maxX) * 0.5;
  const fcy = (minY + maxY) * 0.5;
  for (let y = minY; y <= maxY; y++) {
    const row = y * w;
    for (let x = minX; x <= maxX; x++) {
      const idx = row + x;
      if (!finalMask[idx]) continue;
      const isEdge =
        !finalMask[idx - 1] || !finalMask[idx + 1] || !finalMask[idx - w] || !finalMask[idx + w];
      if (!isEdge) continue;
      let ang = Math.atan2(y - fcy, x - fcx);
      if (ang < 0) ang += Math.PI * 2;
      const bi = Math.min(angleBins - 1, Math.floor((ang / (Math.PI * 2)) * angleBins));
      const d = Math.hypot(x - fcx, y - fcy);
      if (d > maxDistPerBin[bi]) {
        maxDistPerBin[bi] = d;
        binPtX[bi] = x / w;
        binPtY[bi] = y / h;
      }
    }
  }
  const contour = [];
  for (let i = 0; i < angleBins; i++) {
    if (maxDistPerBin[i] > 0) contour.push([binPtX[i], binPtY[i]]);
  }

  // 8. 构建工作掩码 Canvas + 1.5px 柔边羽化 + 裁切映射到 512×512 透明底输出
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mg = maskCanvas.getContext("2d");
  const mImg = mg.createImageData(w, h);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const vAlpha = finalMask[i] ? 255 : 0;
    mImg.data[o] = 255;
    mImg.data[o + 1] = 255;
    mImg.data[o + 2] = 255;
    mImg.data[o + 3] = vAlpha;
  }
  mg.putImageData(mImg, 0, 0);

  const padWork = 4;
  const bx0 = Math.max(0, minX - padWork);
  const by0 = Math.max(0, minY - padWork);
  const bx1 = Math.min(w, maxX + padWork + 1);
  const by1 = Math.min(h, maxY + padWork + 1);
  const bw = Math.max(1, bx1 - bx0);
  const bh = Math.max(1, by1 - by0);

  const sx0 = (bx0 / w) * sw;
  const sy0 = (by0 / h) * sh;
  const scw = (bw / w) * sw;
  const sch = (bh / h) * sh;

  const out = document.createElement("canvas");
  out.width = OUT_SIZE;
  out.height = OUT_SIZE;
  const og = out.getContext("2d");
  const margin = 32;
  const usable = OUT_SIZE - margin * 2;
  const fit = Math.min(usable / scw, usable / sch);
  const dw = scw * fit;
  const dh = sch * fit;
  const dx = (OUT_SIZE - dw) * 0.5;
  const dy = (OUT_SIZE - dh) * 0.5;

  // 先绘原图裁切区
  og.drawImage(srcCanvas, sx0, sy0, scw, sch, dx, dy, dw, dh);

  // 使用柔边羽化掩码做 destination-in（256x256 羽化后双线性叠合，单次检测 < 30ms）
  const softSize = 256;
  const softMask = document.createElement("canvas");
  softMask.width = softSize;
  softMask.height = softSize;
  const smg = softMask.getContext("2d");
  smg.imageSmoothingEnabled = true;
  smg.imageSmoothingQuality = "high";
  smg.filter = "blur(1.2px)";
  const rScale = softSize / OUT_SIZE;
  smg.drawImage(maskCanvas, bx0, by0, bw, bh, dx * rScale, dy * rScale, dw * rScale, dh * rScale);
  smg.filter = "none";

  og.globalCompositeOperation = "destination-in";
  og.drawImage(softMask, 0, 0, OUT_SIZE, OUT_SIZE);
  og.globalCompositeOperation = "source-over";

  // 统计输出前景 Alpha 覆盖率（用于验收与防空图兜底）
  const outPix = og.getImageData(0, 0, OUT_SIZE, OUT_SIZE).data;
  let opaquePx = 0;
  for (let i = 3; i < outPix.length; i += 16) {
    if (outPix[i] > 48) opaquePx++;
  }
  const alphaCoverage = +(opaquePx / (outPix.length / 16)).toFixed(3);

  return {
    cutoutCanvas: out,
    contour,
    bboxNorm: { x: bx0 / w, y: by0 / h, w: bw / w, h: bh / h },
    alphaCoverage,
    elapsedMs,
    usedFallback: false,
  };
}

export function canvasToCompactDataUrl(canvas, maxSide = 256) {
  const c = document.createElement("canvas");
  c.width = maxSide;
  c.height = maxSide;
  const g = c.getContext("2d");
  g.drawImage(canvas, 0, 0, maxSide, maxSide);
  try {
    const webp = c.toDataURL("image/webp", 0.82);
    if (webp.startsWith("data:image/webp")) return webp;
  } catch (_) {}
  return c.toDataURL("image/png");
}
