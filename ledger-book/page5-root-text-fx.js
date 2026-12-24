/**
 * 《边角账》第五开页 · 「树根文字」独立演出与绘制模块（Batch 3 · 最高优先级）
 *
 * 视觉意象：「树上是节，根下是账」
 * - 树冠在上：手工水彩墨线冷杉圣诞树（克制冬青暗红浆果、淡金雪点与树顶微星）破纸萌发；
 * - 根系在下：深褐老枯墨线分形主根与三级细须根沿账目行间与字缝向下钻生蔓延；
 * - 账目逐行显现：随着主根向下触达各行，正文与根间边角细账如墨入棉纸般逐行温润显字，不改动任何原文；
 * - 零新增外部依赖、零运行贴图增重（纯 Canvas 2D 程序绘制），支持 ?fxPack=0 与 prefers-reduced-motion: reduce。
 */

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp01(v) {
  return v <= 0 ? 0 : (v >= 1 ? 1 : v);
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

export function isRootFxDisabled() {
  if (typeof window === 'undefined') return false;
  try {
    const qs = new URLSearchParams(window.location.search || '');
    const p = qs.get('fxPack');
    if (p === '0' || p === 'false' || p === 'off') return true;
  } catch (_) {}
  if (typeof window.__FSV_FX_PACK_ENABLED === 'boolean' && !window.__FSV_FX_PACK_ENABLED) {
    return true;
  }
  return false;
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

// 根间填补空隙的克制边角旧账（只作纸面背景肌理与字缝衬托，绝不改动 ledger-spec-data.js 主线原文）
export const ROOT_INTERSTITIAL_ENTRIES = Object.freeze([
  { text: '松柴两捆 · 雪夜添炉', amt: '贰角', y: 534, startAt: 0.56, endAt: 0.72 },
  { text: '棉线半轴 · 补窗边旧袜', amt: '壹角', y: 582, startAt: 0.63, endAt: 0.79 },
  { text: '窗纸三寸 · 糊紧北风缝', amt: '伍分', y: 630, startAt: 0.70, endAt: 0.86 },
  { text: '煤油添盏 · 留灯照书脊', amt: '壹角贰', y: 678, startAt: 0.77, endAt: 0.92 },
  { text: '边角余页 · 留与明年雪', amt: '记讫', y: 726, startAt: 0.83, endAt: 0.97 },
]);

/**
 * 在三维二次/三次贝塞尔曲线上截断绘制 [0..t] 局部段落（De Casteljau 精确细分，丝滑生长无折角）
 */
function strokePartialCubic(ctx, p0, p1, p2, p3, t) {
  const u = clamp01(t);
  if (u <= 0.002) return;
  const x01 = p0[0] + (p1[0] - p0[0]) * u;
  const y01 = p0[1] + (p1[1] - p0[1]) * u;
  const x12 = p1[0] + (p2[0] - p1[0]) * u;
  const y12 = p1[1] + (p2[1] - p1[1]) * u;
  const x23 = p2[0] + (p3[0] - p2[0]) * u;
  const y23 = p2[1] + (p3[1] - p2[1]) * u;
  const x012 = x01 + (x12 - x01) * u;
  const y012 = y01 + (y12 - y01) * u;
  const x123 = x12 + (x23 - x12) * u;
  const y123 = y12 + (y23 - y12) * u;
  const x0123 = x012 + (x123 - x012) * u;
  const y0123 = y012 + (y123 - y012) * u;

  ctx.beginPath();
  ctx.moveTo(p0[0], p0[1]);
  ctx.bezierCurveTo(x01, y01, x012, y012, x0123, y0123);
  ctx.stroke();
}

function evalCubic(p0, p1, p2, p3, t) {
  const u = clamp01(t);
  const inv = 1 - u;
  const x = inv * inv * inv * p0[0] + 3 * inv * inv * u * p1[0] + 3 * inv * u * u * p2[0] + u * u * u * p3[0];
  const y = inv * inv * inv * p0[1] + 3 * inv * inv * u * p1[1] + 3 * inv * u * u * p2[1] + u * u * u * p3[1];
  return [x, y];
}

/**
 * 确定性预生成全套树根几何数据（零每帧 GC，主根沿字缝通道穿行，支根沿行间走廊横向伸展）
 */
function buildRootNetwork(trunkX = 374, trunkY = 224) {
  const r = seededRand(202612245);
  const segments = [];

  // 5 条主要字缝通道主根（刻意绕行于字间空隙与行间走廊：x≈158, 256, 374, 488, 594）
  const mainPolylines = [
    // 1. 中轴主根：穿过行1/行2中缝，向下直探页底余白
    {
      width: 4.8, startAt: 0.14, endAt: 0.88, depth: 0, overText: false,
      pts: [
        [trunkX, trunkY],
        [trunkX - 10, 258], [trunkX + 18, 312], [trunkX - 4, 344],
        [trunkX - 24, 396], [trunkX + 16, 444], [trunkX - 8, 496],
        [trunkX - 30, 558], [trunkX + 20, 616], [trunkX - 6, 684],
        [trunkX - 18, 728], [trunkX + 8, 762], [trunkX - 12, 792],
      ],
    },
    // 2. 左中主根：绕过行1首段，沿行1-行2走廊斜伸，再钻过左列字缝
    {
      width: 4.1, startAt: 0.18, endAt: 0.86, depth: 0, overText: false,
      pts: [
        [trunkX - 4, trunkY + 2],
        [trunkX - 46, 246], [trunkX - 96, 266], [248, 316],
        [206, 352], [234, 404], [202, 446],
        [168, 498], [218, 554], [186, 608],
        [152, 666], [190, 718], [164, 774],
      ],
    },
    // 3. 右中主根：沿右半页句读缝隙舒展，轻绕末行横线右端
    {
      width: 4.0, startAt: 0.20, endAt: 0.88, depth: 0, overText: false,
      pts: [
        [trunkX + 5, trunkY + 2],
        [trunkX + 48, 246], [trunkX + 98, 268], [488, 314],
        [528, 358], [492, 408], [526, 456],
        [562, 508], [508, 562], [542, 618],
        [572, 672], [524, 726], [548, 778],
      ],
    },
    // 4. 远左表根：贴着行1上方横廊绕至左侧装订边缘，托起全文左侧
    {
      width: 3.1, startAt: 0.24, endAt: 0.78, depth: 1, overText: false,
      pts: [
        [trunkX - 8, trunkY + 4],
        [302, 236], [212, 244], [134, 272],
        [92, 318], [116, 378], [86, 434],
        [74, 502], [108, 564], [84, 642],
      ],
    },
    // 5. 远右表根：绕至右侧金额栏旁向下轻垂
    {
      width: 3.0, startAt: 0.26, endAt: 0.80, depth: 1, overText: false,
      pts: [
        [trunkX + 8, trunkY + 4],
        [446, 236], [536, 246], [608, 276],
        [648, 326], [622, 386], [650, 446],
        [664, 514], [632, 578], [654, 658],
      ],
    },
  ];

  // 将主根多段折线转为平滑三次贝塞尔段，并在沿途行间走廊生成二级支根与三级细须毛根
  for (const poly of mainPolylines) {
    const pts = poly.pts;
    const segCount = Math.floor((pts.length - 1) / 3);
    const totalSpan = poly.endAt - poly.startAt;
    for (let s = 0; s < segCount; s++) {
      const p0 = pts[s * 3];
      const p1 = pts[s * 3 + 1];
      const p2 = pts[s * 3 + 2];
      const p3 = pts[s * 3 + 3];
      const t0 = poly.startAt + (s / segCount) * totalSpan;
      const t1 = poly.startAt + ((s + 1) / segCount) * totalSpan;
      const w0 = poly.width * (1 - s * 0.20);
      segments.push({ p0, p1, p2, p3, startAt: t0, endAt: t1, width: Math.max(1.1, w0), depth: poly.depth, overText: false });

      // 沿每段在行间走廊萌生 2–3 条侧向细支根（贴合行间缝隙横向钻出）
      const branchCount = s === 0 ? 2 : 3;
      for (let b = 0; b < branchCount; b++) {
        const attachU = 0.28 + b * 0.30 + (r() - 0.5) * 0.08;
        const bp0 = evalCubic(p0, p1, p2, p3, attachU);
        const side = (b + s) % 2 === 0 ? -1 : 1;
        const reachX = side * (46 + r() * 78);
        const dropY = 18 + r() * 44;
        const bp1 = [bp0[0] + reachX * 0.36, bp0[1] + dropY * 0.18 + (r() - 0.5) * 14];
        const bp2 = [bp0[0] + reachX * 0.72, bp0[1] + dropY * 0.68 + (r() - 0.5) * 16];
        const bp3 = [
          Math.max(58, Math.min(706, bp0[0] + reachX)),
          Math.min(812, bp0[1] + dropY),
        ];
        const bStart = t0 + (t1 - t0) * attachU;
        const bEnd = Math.min(0.98, bStart + 0.14 + r() * 0.12);
        const bw = Math.max(0.78, w0 * 0.44);
        // 约 20% 极细末梢须根浮于字缝纸面之上，营造根绕书页的真实交错感
        const overText = r() < 0.22 && bw < 1.5;
        segments.push({ p0: bp0, p1: bp1, p2: bp2, p3: bp3, startAt: bStart, endAt: bEnd, width: bw, depth: 2, overText });

        // 三级毛细须根
        if (r() < 0.72) {
          const tu = 0.52 + r() * 0.25;
          const tp0 = evalCubic(bp0, bp1, bp2, bp3, tu);
          const tSide = r() < 0.5 ? side : -side;
          const tReach = tSide * (20 + r() * 36);
          const tDrop = 14 + r() * 28;
          const tp1 = [tp0[0] + tReach * 0.42, tp0[1] + tDrop * 0.3];
          const tp2 = [tp0[0] + tReach * 0.78, tp0[1] + tDrop * 0.78];
          const tp3 = [
            Math.max(54, Math.min(712, tp0[0] + tReach)),
            Math.min(822, tp0[1] + tDrop),
          ];
          const twStart = bStart + (bEnd - bStart) * tu;
          segments.push({
            p0: tp0, p1: tp1, p2: tp2, p3: tp3,
            startAt: twStart,
            endAt: Math.min(0.995, twStart + 0.10 + r() * 0.08),
            width: 0.68,
            depth: 3,
            overText: false,
          });
        }
      }
    }
  }

  return segments;
}

// 预构建一套全局只读根网（逻辑坐标 768×860）
const DEFAULT_ROOTS = buildRootNetwork(374, 224);

/**
 * 绘制左页顶部「水彩墨线冷杉圣诞树」（树上是节，progress: 0..0.44 破纸长成并点亮浆果与微雪）
 */
function drawWatercolorFirCrown(ctx, growth, { trunkX = 374, trunkY = 224, darkStop = false } = {}) {
  const trunkP = smoothstep(0.0, 0.22, growth);
  const boughP = smoothstep(0.08, 0.40, growth);
  const decorP = smoothstep(0.28, 0.48, growth);
  if (trunkP <= 0.005) return;

  ctx.save();
  const alphaMul = darkStop ? 0.78 : 1.0;

  // 1) 纸面破纸微土痕与枯苔基座（让树与纸面长在一起）
  ctx.globalAlpha = trunkP * 0.44 * alphaMul;
  const baseGrad = ctx.createRadialGradient(trunkX, trunkY + 2, 4, trunkX, trunkY + 4, 48);
  baseGrad.addColorStop(0, 'rgba(66, 46, 30, 0.52)');
  baseGrad.addColorStop(0.55, 'rgba(92, 68, 44, 0.22)');
  baseGrad.addColorStop(1, 'rgba(92, 68, 44, 0)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.ellipse(trunkX, trunkY + 3, 46, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2) 柔和冷杉水彩底晕（5 层错落羽状松冠，逐层自下而上抽出，在 3D 俯拍下层次丰盈）
  const tiers = [
    { y: trunkY - 30, halfW: 78, h: 42, col: 'rgba(42, 72, 52, 0.36)', stroke: '#253f2f', start: 0.08 },
    { y: trunkY - 60, halfW: 64, h: 38, col: 'rgba(50, 84, 62, 0.38)', stroke: '#2b4936', start: 0.13 },
    { y: trunkY - 88, halfW: 50, h: 34, col: 'rgba(58, 94, 70, 0.39)', stroke: '#335540', start: 0.18 },
    { y: trunkY - 114, halfW: 36, h: 28, col: 'rgba(66, 104, 78, 0.40)', stroke: '#3c624a', start: 0.23 },
    { y: trunkY - 138, halfW: 22, h: 26, col: 'rgba(76, 114, 86, 0.40)', stroke: '#456d54', start: 0.28 },
  ];

  // 先绘渐细树干
  const topY = trunkY - 144 * easeOutCubic(trunkP);
  ctx.globalAlpha = 0.88 * alphaMul;
  ctx.strokeStyle = '#3d2a1c';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(trunkX, trunkY + 4);
  ctx.quadraticCurveTo(trunkX - 3, trunkY - 52 * trunkP, trunkX + 1, topY + 24 * (1 - trunkP));
  ctx.stroke();

  // 逐层绘制手工松针羽片（斜向下微垂，还原真实冷杉轮廓）
  for (let i = 0; i < tiers.length; i++) {
    const tr = tiers[i];
    const tp = easeOutCubic(smoothstep(tr.start, tr.start + 0.16, growth));
    if (tp <= 0.01) continue;
    const hw = tr.halfW * tp;

    // 淡彩松冠体块底色
    ctx.globalAlpha = tp * 0.92 * alphaMul;
    ctx.fillStyle = tr.col;
    ctx.beginPath();
    ctx.moveTo(trunkX, tr.y - tr.h * tp);
    ctx.quadraticCurveTo(trunkX - hw * 0.56, tr.y - tr.h * 0.22 * tp, trunkX - hw, tr.y + 7 * tp);
    ctx.quadraticCurveTo(trunkX, tr.y + 14 * tp, trunkX + hw, tr.y + 7 * tp);
    ctx.quadraticCurveTo(trunkX + hw * 0.56, tr.y - tr.h * 0.22 * tp, trunkX, tr.y - tr.h * tp);
    ctx.closePath();
    ctx.fill();

    // 左右冷杉枝干与细腻钢笔松针
    ctx.strokeStyle = tr.stroke;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const tipX = trunkX + side * hw;
      const tipY = tr.y + 5 * tp;
      ctx.lineWidth = 1.65;
      ctx.globalAlpha = tp * 0.84 * alphaMul;
      ctx.beginPath();
      ctx.moveTo(trunkX, tr.y - 6 * tp);
      ctx.quadraticCurveTo(trunkX + side * hw * 0.52, tr.y + 2 * tp, tipX, tipY);
      ctx.stroke();

      // 细密松针簇
      const needles = Math.max(5, Math.round(hw / 6.2));
      ctx.lineWidth = 1.05;
      ctx.globalAlpha = tp * 0.72 * alphaMul;
      for (let n = 1; n <= needles; n++) {
        const nu = n / (needles + 0.4);
        const bx = trunkX + side * hw * nu;
        const by = tr.y - 4 * tp + nu * 9 * tp;
        const len = (11.5 - nu * 4.5) * tp;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + side * len * 0.52, by - len * 0.76);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + side * len * 0.64, by + len * 0.62);
        ctx.stroke();
      }
    }
  }

  // 3) 树顶墨金小星 + 暗绛冬青果 + 轻落羊皮纸雪点（低饱和节日温度）
  if (decorP > 0.02) {
    const dp = easeOutCubic(decorP);
    const starY = trunkY - 152;
    ctx.save();
    ctx.translate(trunkX, starY);
    ctx.globalAlpha = dp * 0.88 * alphaMul;
    ctx.strokeStyle = '#9c7432';
    ctx.fillStyle = '#e7cf96';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    const rOut = 9.5 * dp;
    const rIn = 3.2 * dp;
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4 - Math.PI / 2;
      const rad = k % 2 === 0 ? rOut : rIn;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const berries = [
      [-36, -30], [28, -32], [-24, -62], [32, -56], [-14, -90], [16, -108],
    ];
    for (const [dx, dy] of berries) {
      ctx.globalAlpha = dp * 0.86 * alphaMul;
      ctx.fillStyle = '#8e2d2c';
      ctx.beginPath();
      ctx.arc(trunkX + dx, trunkY + dy, 3.3 * dp, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(248, 236, 218, 0.72)';
      ctx.beginPath();
      ctx.arc(trunkX + dx - 1.0, trunkY + dy - 1.0, 1.0 * dp, 0, Math.PI * 2);
      ctx.fill();
    }

    // 枝梢淡暖雪粒
    const snowDots = [
      [-52, -26], [48, -28], [-38, -54], [42, -52], [-26, -82], [24, -84], [-10, -114], [14, -124],
    ];
    ctx.fillStyle = '#f5efe0';
    for (const [dx, dy] of snowDots) {
      ctx.globalAlpha = dp * 0.78 * alphaMul;
      ctx.beginPath();
      ctx.arc(trunkX + dx, trunkY + dy, 2.2 * dp, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * 绘制分形枯墨树根（分底层根与局部字缝浮须两遍，确保文字永远清晰可读）
 */
function drawRootLayer(ctx, growth, { overText = false, darkStop = false } = {}) {
  if (growth <= 0.14) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const alphaMul = darkStop ? 0.78 : 1.0;

  for (let i = 0; i < DEFAULT_ROOTS.length; i++) {
    const seg = DEFAULT_ROOTS[i];
    if (!!seg.overText !== !!overText) continue;
    const localT = clamp01((growth - seg.startAt) / Math.max(0.01, seg.endAt - seg.startAt));
    if (localT <= 0.002) continue;

    // 深度越浅越深褐浓墨，毛细须根越细越柔和淡棕，绝不喧宾夺主抢汉字笔画
    if (seg.depth === 0) {
      ctx.strokeStyle = 'rgba(60, 40, 24, 0.72)';
    } else if (seg.depth === 1) {
      ctx.strokeStyle = 'rgba(74, 52, 33, 0.62)';
    } else if (seg.depth === 2) {
      ctx.strokeStyle = overText ? 'rgba(84, 58, 36, 0.40)' : 'rgba(88, 62, 39, 0.52)';
    } else {
      ctx.strokeStyle = 'rgba(104, 76, 50, 0.42)';
    }
    ctx.globalAlpha = alphaMul;
    ctx.lineWidth = seg.width;
    strokePartialCubic(ctx, seg.p0, seg.p1, seg.p2, seg.p3, easeOutCubic(localT));
  }
  ctx.restore();
}

/**
 * 供 ledger-typography.js 第五开页左页直接调用的一体化绘制入口
 * 严格保持 ledger-spec-data.js 原文不改，仅按 growth (0..1) 控制树冠、分形根系与逐行显字
 */
export function drawPage5RootTextSpread(ctx, {
  growth = 1.0,
  pageDef,
  drawHandwrittenLine,
  aged = true,
  darkStop = false,
  showConditionalFinalLine = false,
} = {}) {
  const g = (isRootFxDisabled() || prefersReducedMotion()) ? 1.0 : clamp01(growth);

  // 1) 上半部冷杉树冠（树上是节）+ 底层分形树根（根下是账）
  drawWatercolorFirCrown(ctx, g, { trunkX: 374, trunkY: 224, darkStop });
  drawRootLayer(ctx, g, { overText: false, darkStop });

  // 2) 主账目两行 + 末行横线与条件句（随主根抵达逐行温润显墨，自带轻柔纸晕防根线干扰识字）
  const aLine1 = smoothstep(0.18, 0.40, g);
  const aLine2 = smoothstep(0.34, 0.56, g);
  const aLine3 = smoothstep(0.50, 0.72, g);

  if (aLine1 > 0.01 && pageDef?.ledgerLines?.[0]) {
    drawHandwrittenLine(ctx, pageDef.ledgerLines[0], 96, 290, 'large_shaky', {
      fontScale: 1.12,
      alphaMul: aLine1,
      seed: 601,
      aged,
      darkStop,
      halo: true,
      maxWidth: 600,
    });
  }

  if (aLine2 > 0.01 && pageDef?.ledgerLines?.[1]) {
    drawHandwrittenLine(ctx, pageDef.ledgerLines[1], 96, 368, 'large_shaky', {
      fontScale: 1.12,
      alphaMul: aLine2,
      seed: 602,
      aged,
      darkStop,
      halo: true,
      maxWidth: 600,
    });
  }

  // 最后一行横线留白 + 条件句「今年，他问我了。」
  if (aLine3 > 0.01) {
    ctx.save();
    ctx.globalAlpha = aLine3;
    ctx.strokeStyle = 'rgba(116, 92, 68, 0.56)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(96, 466);
    ctx.lineTo(660, 466);
    ctx.stroke();
    ctx.restore();

    if (showConditionalFinalLine && pageDef?.conditionalFinalLine?.text) {
      ctx.save();
      ctx.fillStyle = `rgba(42, 30, 22, ${(0.08 * aLine3).toFixed(3)})`;
      ctx.fillRect(92, 420, 356, 52);
      drawHandwrittenLine(ctx, pageDef.conditionalFinalLine.text, 98, 456, 'large_shaky', {
        fontScale: 1.20,
        bold: true,
        alphaMul: aLine3,
        colorOverride: '#160E09',
        seed: 609,
        aged,
        darkStop,
        halo: true,
        maxWidth: 590,
      });
      ctx.restore();
    }
  }

  // 3) 根间空隙边角旧账（避开左下 3D 墨水瓶与钢笔区，排在中右净空纸面随根尖逐行显墨）
  for (let i = 0; i < ROOT_INTERSTITIAL_ENTRIES.length; i++) {
    const entry = ROOT_INTERSTITIAL_ENTRIES[i];
    const ea = smoothstep(entry.startAt, entry.endAt, g);
    if (ea <= 0.01) continue;
    const rowX = i < 2 ? 328 : 352;
    drawHandwrittenLine(ctx, entry.text, rowX, entry.y, 'copied_neat', {
      fontScale: 0.84,
      alphaMul: ea * (darkStop ? 0.48 : 0.72),
      colorOverride: '#3b2b1d',
      seed: 640 + i * 7,
      halo: true,
      boostSize: false,
      maxWidth: 245,
    });
    drawHandwrittenLine(ctx, entry.amt, 586, entry.y, 'copied_neat', {
      fontScale: 0.78,
      alphaMul: ea * (darkStop ? 0.42 : 0.64),
      colorOverride: '#6b362a',
      seed: 680 + i * 7,
      halo: true,
      boostSize: false,
      maxWidth: 96,
    });
  }

  // 4) 局部极细毛须根轻绕字缝纸面（营造纸与根交织的真实纵深）
  drawRootLayer(ctx, g, { overText: true, darkStop });
}

/**
 * 供「细读文字」展开卡片内嵌使用的独立高清迷你插画画布（同源算法，点击即可重播）
 */
export function renderPage5RootPreviewCanvas(canvas, growth = 1.0, {
  ledgerLines = [],
  conditionalText = '',
} = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cssW = Math.max(220, canvas.clientWidth || 300);
  const cssH = Math.max(180, canvas.clientHeight || 226);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  const g = (isRootFxDisabled() || prefersReducedMotion()) ? 1.0 : clamp01(growth);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // 旧棉纸卡底 + 淡红账簿横格线
  const bg = ctx.createLinearGradient(0, 0, 0, cssH);
  bg.addColorStop(0, '#efe5d0');
  bg.addColorStop(1, '#dfd1b6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.strokeStyle = 'rgba(130, 102, 76, 0.16)';
  ctx.lineWidth = 0.8;
  for (let y = 34; y < cssH - 12; y += 22) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(cssW - 12, y);
    ctx.stroke();
  }

  // 等比映射 768×860 逻辑坐标到预览卡片画布
  const sx = cssW / 768;
  const sy = cssH / 860;
  ctx.save();
  ctx.scale(sx, sy);
  drawWatercolorFirCrown(ctx, g, { trunkX: 374, trunkY: 224, darkStop: false });
  drawRootLayer(ctx, g, { overText: false, darkStop: false });

  // 在缩略卡片上以清晰衬线墨字同步逐行显现
  const rows = [
    { txt: ledgerLines[0] || '孙女来看书。说这山谷做得真好。', y: 294, a: smoothstep(0.18, 0.40, g), size: 32, col: '#22170f' },
    { txt: ledgerLines[1] || '手抖。线穿不进针了。', y: 374, a: smoothstep(0.34, 0.56, g), size: 32, col: '#22170f' },
    { txt: conditionalText || '— 最后一行留白 —', y: 462, a: smoothstep(0.50, 0.72, g), size: 28, col: conditionalText ? '#190f0a' : '#7b644d' },
  ];
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (const rw of rows) {
    if (rw.a <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = rw.a;
    ctx.font = `500 ${rw.size}px "STKaiti", "Songti SC", Georgia, serif`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(236, 225, 202, 0.82)';
    ctx.strokeText(rw.txt, 82, rw.y, 608);
    ctx.fillStyle = rw.col;
    ctx.fillText(rw.txt, 82, rw.y, 608);
    ctx.restore();
  }

  for (let i = 0; i < ROOT_INTERSTITIAL_ENTRIES.length; i++) {
    const e = ROOT_INTERSTITIAL_ENTRIES[i];
    const ea = smoothstep(e.startAt, e.endAt, g);
    if (ea <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = ea * 0.62;
    ctx.font = '24px "Songti SC", Georgia, serif';
    ctx.fillStyle = '#473526';
    ctx.fillText(`${e.text}   ${e.amt}`, 96, e.y, 580);
    ctx.restore();
  }

  drawRootLayer(ctx, g, { overText: true, darkStop: false });
  ctx.restore();
}

/**
 * 独立第 5 页树根文字生长控制器（负责 rAF 节流推进、切页清理、防重复、重播与状态查询）
 */
export function createPage5RootGrowthController({ onFrame } = {}) {
  const DURATION_MS = 3400;
  let rafId = 0;
  let running = false;
  let growth = 0;
  let startMs = 0;
  let lastPaintMs = 0;
  let playCount = 0;

  function getThrottleIntervalMs() {
    if (typeof window !== 'undefined' && (window.innerWidth <= 920 || window.innerHeight <= 520)) {
      return 115; // 移动端 ~9Hz 手绘墨渗节流上传纹理，杜绝 10MB 纹理频刷拖慢主循环 FPS
    }
    return 56;
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    running = false;
  }

  function start({ instant = false } = {}) {
    stop();
    playCount += 1;
    if (instant || isRootFxDisabled() || prefersReducedMotion()) {
      growth = 1.0;
      running = false;
      onFrame?.(1.0, { done: true, playCount });
      return;
    }
    growth = 0.0;
    running = true;
    startMs = performance.now();
    lastPaintMs = 0;
    onFrame?.(0.0, { done: false, playCount });

    const minInterval = getThrottleIntervalMs();
    const tick = (now) => {
      if (!running) return;
      const elapsed = now - startMs;
      const nextG = clamp01(elapsed / DURATION_MS);
      const isDone = nextG >= 1.0;
      if (isDone || lastPaintMs === 0 || (now - lastPaintMs) >= minInterval) {
        growth = nextG;
        lastPaintMs = now;
        onFrame?.(growth, { done: isDone, playCount });
      }
      if (isDone) {
        running = false;
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  return {
    start,
    stop,
    replay: () => start({ instant: false }),
    getState: () => ({
      running,
      growth: Number(growth.toFixed(3)),
      playCount,
      disabled: isRootFxDisabled(),
      reducedMotion: prefersReducedMotion(),
      rootSegmentCount: DEFAULT_ROOTS.length,
    }),
  };
}
