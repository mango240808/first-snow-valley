/**
 * 《边角账》Canvas 2D 动态叠字与五档手写体渲染器
 * - 零生图文字：所有账面、边角、划改、涂黑透字、条件新字均在运行期精确绘制
 * - 严格按开发规格：五档字迹演化 + 边角小一号并倾斜 2–3° + 涂改破痕 + 第 1 页未做机关模糊 2px
 */

import * as THREE from '../vendor/three.module.min.js';
import { LEDGER_HANDWRITING_TIERS } from './ledger-spec-data.js';

function seededRand(seed) {
  let s = (seed | 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) / 4294967296);
  };
}

/**
 * 逐字手写绘制（带微抖动与自然字距，用于还原年轻整齐 -> 成熟 -> 工整手抄 -> 发抖 -> 大而抖）
 */
function drawHandwrittenLine(ctx, text, x, y, tierKey, {
  fontScale = 1.0,
  alphaMul = 1.0,
  bold = false,
  seed = 11,
  colorOverride = null,
  strikeToken = null,
  tornPaperScratch = false,
} = {}) {
  const tier = LEDGER_HANDWRITING_TIERS[tierKey] || LEDGER_HANDWRITING_TIERS.mature;
  const r = seededRand(seed);
  const px = Math.round(tier.fontSize * fontScale);
  ctx.save();
  ctx.font = `${bold ? '600 ' : ''}${px}px ${tier.fontFamily}`;
  ctx.fillStyle = colorOverride || tier.inkColor;
  ctx.globalAlpha = Math.max(0, Math.min(1, tier.alpha * alphaMul));
  ctx.textBaseline = 'alphabetic';

  let cursorX = x;
  let strikeStart = -1;
  let strikeEnd = -1;
  const strikeIdx = strikeToken ? text.indexOf(strikeToken) : -1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const jx = (r() - 0.5) * 2 * tier.jitterPx;
    const jy = (r() - 0.5) * 2 * tier.jitterPx;
    const rot = ((r() - 0.5) * tier.jitterPx * 0.025) + (tier.tiltDeg * Math.PI / 180) * 0.35;

    if (strikeIdx >= 0 && i === strikeIdx) strikeStart = cursorX - 2;

    ctx.save();
    ctx.translate(cursorX + jx, y + jy);
    ctx.rotate(rot);
    ctx.fillText(ch, 0, 0);
    ctx.restore();

    const w = ctx.measureText(ch).width;
    cursorX += w + tier.letterSpacing;
    if (strikeIdx >= 0 && i === strikeIdx + strikeToken.length - 1) strikeEnd = cursorX + 2;
  }

  // 第三开页边角「他不是故意的」——「不是」被反复划掉，纸面微破
  if (strikeStart >= 0 && strikeEnd > strikeStart) {
    ctx.globalAlpha = 0.88 * alphaMul;
    if (tornPaperScratch) {
      // 纸面微破浅色毛纤维底
      ctx.fillStyle = 'rgba(244, 236, 222, 0.55)';
      ctx.fillRect(strikeStart - 2, y - px * 0.78, strikeEnd - strikeStart + 4, px * 0.92);
      ctx.strokeStyle = 'rgba(130, 108, 86, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(strikeStart - 2, y - px * 0.78, strikeEnd - strikeStart + 4, px * 0.92);
    }
    ctx.strokeStyle = '#241B16';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      const oy = y - px * (0.28 + k * 0.14);
      ctx.moveTo(strikeStart, oy + (k - 1) * 2.5);
      ctx.quadraticCurveTo((strikeStart + strikeEnd) * 0.5, oy - 3 + k * 2, strikeEnd, oy - (k - 1) * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 绘制一页旧账簿底页（米白或 Y4–5 泛黄 + 淡横线 + 细红竖栏 + 微纤维噪点 + 中缝装订阴影）
 */
function drawLedgerBase(ctx, W, H, { aged = false, darkStop = false, side = 'left' } = {}) {
  const baseBg = darkStop ? '#998C78' : (aged ? '#DACCB0' : '#E7DDC7');
  ctx.fillStyle = baseBg;
  ctx.fillRect(0, 0, W, H);

  // 纸面柔和老化边缘与纤维微斑
  const r = seededRand(aged ? 912 : 419);
  for (let i = 0; i < 420; i++) {
    const px = r() * W;
    const py = r() * H;
    const rad = 1 + r() * 4.5;
    ctx.fillStyle = r() > 0.5 ? 'rgba(116,96,74,0.045)' : 'rgba(255,248,234,0.05)';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 顶部双线与竖栏
  ctx.strokeStyle = darkStop ? 'rgba(42,33,26,0.34)' : 'rgba(116,98,80,0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(36, 76); ctx.lineTo(W - 36, 76);
  ctx.moveTo(36, 82); ctx.lineTo(W - 36, 82);
  ctx.stroke();

  const redX = side === 'left' ? 88 : W - 88;
  ctx.strokeStyle = darkStop ? 'rgba(98,46,42,0.28)' : 'rgba(154,76,68,0.30)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(redX, 34); ctx.lineTo(redX, H - 34);
  ctx.stroke();

  // 18 行账簿淡横线
  ctx.strokeStyle = darkStop ? 'rgba(46,38,31,0.24)' : 'rgba(114,98,82,0.23)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const y = 122 + i * 38;
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(W - 40, y);
    ctx.stroke();
  }

  // 靠近书脊一侧柔和折痕阴影
  const spineGrad = side === 'left'
    ? ctx.createLinearGradient(W - 96, 0, W, 0)
    : ctx.createLinearGradient(0, 0, 96, 0);
  if (side === 'left') {
    spineGrad.addColorStop(0, 'rgba(44,32,22,0)');
    spineGrad.addColorStop(1, 'rgba(34,24,16,0.28)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(W - 96, 0, 96, H);
  } else {
    spineGrad.addColorStop(0, 'rgba(34,24,16,0.28)');
    spineGrad.addColorStop(1, 'rgba(44,32,22,0)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(0, 0, 96, H);
  }
}

/**
 * 创建一个可实时刷新文字/模糊/划痕/透字状态的双页 CanvasTexture 对（左页 + 右页）
 */
export function createSpreadTypographyPair(pageDef, { cutouts = null } = {}) {
  const W = 768;
  const H = 860;
  const leftCanvas = document.createElement('canvas');
  leftCanvas.width = W; leftCanvas.height = H;
  const rightCanvas = document.createElement('canvas');
  rightCanvas.width = W; rightCanvas.height = H;

  const leftTex = new THREE.CanvasTexture(leftCanvas);
  leftTex.colorSpace = THREE.SRGBColorSpace;
  const rightTex = new THREE.CanvasTexture(rightCanvas);
  rightTex.colorSpace = THREE.SRGBColorSpace;

  let boundCutouts = cutouts;
  // Round 19: 第四开页静态纸底与碳墨图章离屏缓存（彻底消除提灯移动时每帧重绘 768x860 造成的帧率骤降与提灯手抽搐）
  let p4StaticKey = '';
  let p4LeftStatic = null;
  let p4RightStatic = null;
  let p4InkKey = '';
  let p4LeftWithInk = null;
  let p4RightHadSpot = false;

  function render(opts = {}) {
    const lg = leftCanvas.getContext('2d');
    const rg = rightCanvas.getContext('2d');
    const id = pageDef.id;
    const aged = id === 'spread4_unopened' || id === 'spread5_lastline';
    const darkStop = id === 'spread4_unopened' && !opts.allRevealed;

    if (id !== 'spread4_unopened') {
      drawLedgerBase(lg, W, H, { aged, darkStop, side: 'left' });
      drawLedgerBase(rg, W, H, { aged, darkStop, side: 'right' });
    }

    if (id === 'prologue') {
      // 底座底部少年字迹 + 右侧桥边成年小字（倾斜 2.4°）
      drawHandwrittenLine(lg, pageDef.ledgerLines[0], 98, 766, 'boyhood', { fontScale: 1.18, seed: 101 });
      rg.save();
      rg.translate(390, 728);
      rg.rotate((pageDef.marginTiltDeg || 2.4) * Math.PI / 180);
      drawHandwrittenLine(rg, pageDef.marginLines[0], 0, 0, 'mature', { fontScale: 0.92, alphaMul: 0.82, seed: 102 });
      rg.restore();
    } else if (id === 'spread1_sample') {
      // 左页下部：三行年轻整齐账面文案（第三行「改：自留，不卖。」在价格牌翻面时加深）
      drawHandwrittenLine(lg, pageDef.ledgerLines[0], 96, 652, 'young_neat', { fontScale: 1.06, seed: 201 });
      drawHandwrittenLine(lg, pageDef.ledgerLines[1], 96, 692, 'young_neat', { fontScale: 1.06, seed: 202 });
      const deepened = !!opts.inkDeepened;
      drawHandwrittenLine(lg, pageDef.ledgerLines[2], 96, 732, 'young_neat', {
        fontScale: 1.08,
        bold: deepened,
        alphaMul: deepened ? 1.0 : 0.48,
        colorOverride: deepened ? '#1C140F' : '#4E4137',
        seed: 203,
      });
      // 右页折页边角：年轻用力字迹（未完成机关前高斯模糊 2px，做完清晰）
      rg.save();
      if (!opts.mechanismDone) rg.filter = 'blur(2.2px)';
      rg.translate(160, 706);
      rg.rotate((pageDef.marginTiltDeg || -2.6) * Math.PI / 180);
      drawHandwrittenLine(rg, pageDef.marginLines[0], 0, 0, 'young_neat', { fontScale: 0.92, bold: true, seed: 204 });
      drawHandwrittenLine(rg, pageDef.marginLines[1], 12, 36, 'young_neat', { fontScale: 0.94, bold: true, colorOverride: '#5B1F24', seed: 205 });
      rg.restore();
    } else if (id === 'spread2_curtain') {
      // 左页下部：4 行成熟账面文案
      pageDef.ledgerLines.forEach((line, i) => {
        drawHandwrittenLine(lg, line, 96, 616 + i * 38, 'mature', { fontScale: 1.05, seed: 300 + i });
      });
      // 右页底部边角：倾斜 2.2°
      rg.save();
      rg.translate(160, 712);
      rg.rotate((pageDef.marginTiltDeg || 2.2) * Math.PI / 180);
      drawHandwrittenLine(rg, pageDef.marginLines[0], 0, 0, 'mature', { fontScale: 0.92, seed: 311 });
      drawHandwrittenLine(rg, pageDef.marginLines[1], 14, 34, 'mature', { fontScale: 0.92, seed: 312 });
      rg.restore();
    } else if (id === 'spread3_lantern') {
      // 左页下部：工整手抄 3 行
      pageDef.ledgerLines.forEach((line, i) => {
        drawHandwrittenLine(lg, line, 94, 646 + i * 38, 'copied_neat', { fontScale: 1.02, seed: 400 + i });
      });
      // 右页底部边角：「他不是故意的。」——「不是」划改+破纸痕
      const m = pageDef.marginLines[0];
      rg.save();
      rg.translate(220, 738);
      rg.rotate((pageDef.marginTiltDeg || -2.3) * Math.PI / 180);
      drawHandwrittenLine(rg, m.text, 0, 0, 'mature', {
        fontScale: 1.0,
        strikeToken: m.strikeToken,
        tornPaperScratch: true,
        seed: 421,
      });
      rg.restore();
    } else if (id === 'spread4_unopened') {
      // 左页中下部：3 处浓黑炭笔狂涂墨块（优先叠印 env_p5_heavy_ink_torn + env_ink_scribble_cluster）+ 提灯暖光透出纸背 3 行字
      const revealed = opts.revealedLines || [false, false, false];
      const progress = opts.lineProgress || [0, 0, 0];
      const spot = opts.lanternUV || null; // { x: 0..1, y: 0..1 } across full spread (0..0.5 left, 0.5..1 right)
      const heavyInkImg = opts.heavyInkImg || boundCutouts?.get?.('env_p5_heavy_ink_torn') || null;
      const inkClusterImg = opts.inkClusterImg || boundCutouts?.get?.('env_ink_scribble_cluster') || null;
      const teddyLitNow = !!opts.teddyLit;

      // 1) 离屏缓存左右页静态底图（纸纹/水渍/折痕/暗角/顶部抖字/右页墨团/泰迪小字），仅在状态变化时重建
      const nextStaticKey = `${darkStop ? 1 : 0}|${opts.allRevealed ? 1 : 0}|${heavyInkImg ? 1 : 0}|${inkClusterImg ? 1 : 0}|${teddyLitNow ? 1 : 0}`;
      let rightNeedsUpload = false;
      if (nextStaticKey !== p4StaticKey || !p4LeftStatic || !p4RightStatic) {
        p4StaticKey = nextStaticKey;
        p4InkKey = ''; // 底图变更时联动重建左页墨块层
        if (!p4LeftStatic) {
          p4LeftStatic = document.createElement('canvas');
          p4LeftStatic.width = W; p4LeftStatic.height = H;
        }
        if (!p4RightStatic) {
          p4RightStatic = document.createElement('canvas');
          p4RightStatic.width = W; p4RightStatic.height = H;
        }
        const slg = p4LeftStatic.getContext('2d');
        const srg = p4RightStatic.getContext('2d');
        drawLedgerBase(slg, W, H, { aged, darkStop, side: 'left' });
        drawLedgerBase(srg, W, H, { aged, darkStop, side: 'right' });

        // 底座两行抖字迹（左页上方）
        drawHandwrittenLine(slg, pageDef.ledgerLines[0], 98, 160, 'shaky', { fontScale: 1.25, seed: 501 });
        drawHandwrittenLine(slg, pageDef.ledgerLines[1].text, 98, 206, 'shaky', { fontScale: 0.92, alphaMul: 0.80, seed: 502 });

        // 左页沧桑旧水渍、书页角落深褐老化暗角与压痕折痕（避开顶部两行抖字可读性）
        slg.save();
        const leftStains = [
          [165, 310, 210, 0.22],
          [520, 460, 235, 0.24],
          [240, 680, 220, 0.20],
          [630, 175, 165, 0.17],
        ];
        for (const [cx, cy, rad, a] of leftStains) {
          const sg = slg.createRadialGradient(cx, cy, rad * 0.12, cx, cy, rad);
          sg.addColorStop(0, `rgba(38, 27, 19, ${a})`);
          sg.addColorStop(0.65, `rgba(54, 41, 30, ${a * 0.58})`);
          sg.addColorStop(1, 'rgba(54, 41, 30, 0)');
          slg.fillStyle = sg;
          slg.beginPath();
          slg.arc(cx, cy, rad, 0, Math.PI * 2);
          slg.fill();
        }
        slg.strokeStyle = 'rgba(38, 27, 19, 0.22)';
        slg.lineWidth = 2.2;
        slg.beginPath();
        slg.moveTo(42, 275); slg.lineTo(722, 695);
        slg.moveTo(695, 240); slg.lineTo(105, 760);
        slg.stroke();
        const lVig = slg.createRadialGradient(W * 0.48, H * 0.44, 150, W * 0.48, H * 0.44, 560);
        lVig.addColorStop(0, 'rgba(22, 15, 10, 0)');
        lVig.addColorStop(0.72, 'rgba(26, 18, 13, 0.16)');
        lVig.addColorStop(1, 'rgba(20, 14, 9, 0.42)');
        slg.fillStyle = lVig;
        slg.fillRect(0, 0, W, H);
        slg.restore();

        // 右页隧道框周围深度旧水渍、折痕暗线、压抑暗角 + 右上方空白区浓黑狂涂墨团（绝不碰底部泰迪旁小字区）
        srg.save();
        const stainCenters = [
          [295, 345, 235, 0.26],
          [455, 455, 205, 0.22],
          [205, 530, 165, 0.18],
          [565, 195, 195, 0.24],
        ];
        for (const [cx, cy, rad, a] of stainCenters) {
          const sg = srg.createRadialGradient(cx, cy, rad * 0.14, cx, cy, rad);
          sg.addColorStop(0, `rgba(34, 24, 17, ${a})`);
          sg.addColorStop(0.68, `rgba(52, 39, 29, ${a * 0.56})`);
          sg.addColorStop(1, 'rgba(52, 39, 29, 0)');
          srg.fillStyle = sg;
          srg.beginPath();
          srg.arc(cx, cy, rad, 0, Math.PI * 2);
          srg.fill();
        }
        srg.strokeStyle = 'rgba(38, 27, 19, 0.24)';
        srg.lineWidth = 2.4;
        srg.beginPath();
        srg.moveTo(46, 205); srg.lineTo(715, 595);
        srg.moveTo(648, 122); srg.lineTo(128, 655);
        srg.stroke();
        const rightInkAlpha = opts.allRevealed ? 0.72 : 0.94;
        if (heavyInkImg) {
          srg.save();
          srg.globalCompositeOperation = 'multiply';
          srg.globalAlpha = rightInkAlpha;
          srg.translate(585, 185);
          srg.rotate(0.16);
          srg.drawImage(heavyInkImg, -148, -142, 296, 284);
          srg.restore();
        }
        if (inkClusterImg) {
          srg.save();
          srg.globalCompositeOperation = 'multiply';
          srg.globalAlpha = rightInkAlpha * 0.88;
          srg.translate(540, 265);
          srg.rotate(-0.14);
          srg.scale(-1, 1);
          srg.drawImage(inkClusterImg, -135, -68, 270, 136);
          srg.restore();
        }
        const vig = srg.createRadialGradient(W * 0.50, H * 0.46, 155, W * 0.50, H * 0.46, 560);
        vig.addColorStop(0, 'rgba(22, 16, 11, 0)');
        vig.addColorStop(0.72, 'rgba(26, 18, 13, 0.16)');
        vig.addColorStop(1, 'rgba(18, 12, 8, 0.42)');
        srg.fillStyle = vig;
        srg.fillRect(0, 0, W, H);
        srg.restore();

        if (teddyLitNow) {
          srg.save();
          srg.translate(148, 760);
          srg.rotate(1.8 * Math.PI / 180);
          drawHandwrittenLine(srg, pageDef.teddyEdgeNote, 0, 0, 'shaky', {
            fontScale: 0.92,
            colorOverride: '#2B1F16',
            seed: 588,
          });
          srg.restore();
        }
        rightNeedsUpload = true;
      }

      // 2) 离屏缓存左页三行墨块与透光字（按 5% 步长量化，仅在透字进度实际推进时重建）
      const progBuckets = [0, 1, 2].map((i) => (revealed[i] ? 20 : Math.min(19, Math.floor((progress[i] || 0) * 20))));
      const nextInkKey = `${p4StaticKey}|${progBuckets.join(',')}`;
      let leftNeedsUpload = false;
      if (nextInkKey !== p4InkKey || !p4LeftWithInk) {
        p4InkKey = nextInkKey;
        if (!p4LeftWithInk) {
          p4LeftWithInk = document.createElement('canvas');
          p4LeftWithInk.width = W; p4LeftWithInk.height = H;
        }
        const ilg = p4LeftWithInk.getContext('2d');
        ilg.drawImage(p4LeftStatic, 0, 0);

        const lineYs = [362, 496, 636];
        pageDef.backsideHiddenLines.forEach((line, idx) => {
          const y = lineYs[idx];
          const rev = revealed[idx] ? 1.0 : Math.min(0.95, progBuckets[idx] / 20);
          const blotchAlpha = Math.max(0.32, 0.96 - rev * 0.62);
          const rr = seededRand(540 + idx * 31);
          ilg.save();
          ilg.globalCompositeOperation = 'multiply';
          if (heavyInkImg || inkClusterImg) {
            if (heavyInkImg) {
              const heavyStamps = [
                [
                  { cx: 242, cy: y - 10, w: 268, h: 150, rot: -0.06, flip: 1, a: 0.95 },
                  { cx: 472, cy: y - 6, w: 256, h: 146, rot: 0.08, flip: -1, a: 0.92 },
                ],
                [
                  { cx: 230, cy: y - 8, w: 252, h: 148, rot: 0.07, flip: -1, a: 0.94 },
                  { cx: 446, cy: y - 12, w: 278, h: 156, rot: -0.05, flip: 1, a: 0.96 },
                ],
                [
                  { cx: 262, cy: y - 10, w: 274, h: 150, rot: -0.08, flip: 1, a: 0.94 },
                  { cx: 492, cy: y - 6, w: 246, h: 144, rot: 0.06, flip: -1, a: 0.90 },
                ],
              ][idx] || [];
              for (const stp of heavyStamps) {
                ilg.save();
                ilg.globalAlpha = blotchAlpha * stp.a;
                ilg.translate(stp.cx + (rr() - 0.5) * 12, stp.cy + (rr() - 0.5) * 8);
                ilg.rotate(stp.rot);
                ilg.scale(stp.flip, 1);
                ilg.drawImage(heavyInkImg, -stp.w / 2, -stp.h / 2, stp.w, stp.h);
                ilg.restore();
              }
            }
            if (inkClusterImg) {
              const stampLayouts = [
                [
                  { cx: 255, cy: y - 10, w: 315, h: 128, rot: -0.07, flip: 1, a: 0.90 },
                  { cx: 482, cy: y - 6, w: 292, h: 120, rot: 0.06, flip: -1, a: 0.86 },
                ],
                [
                  { cx: 232, cy: y - 8, w: 275, h: 122, rot: 0.08, flip: -1, a: 0.88 },
                  { cx: 442, cy: y - 14, w: 330, h: 134, rot: -0.05, flip: 1, a: 0.92 },
                ],
                [
                  { cx: 265, cy: y - 12, w: 320, h: 126, rot: -0.09, flip: 1, a: 0.90 },
                  { cx: 492, cy: y - 6, w: 280, h: 118, rot: 0.05, flip: -1, a: 0.85 },
                ],
              ][idx] || [];
              for (const stp of stampLayouts) {
                ilg.save();
                ilg.globalAlpha = blotchAlpha * stp.a;
                ilg.translate(stp.cx + (rr() - 0.5) * 14, stp.cy + (rr() - 0.5) * 8);
                ilg.rotate(stp.rot);
                ilg.scale(stp.flip, 1);
                ilg.drawImage(inkClusterImg, -stp.w / 2, -stp.h / 2, stp.w, stp.h);
                ilg.restore();
              }
            }
            ilg.globalAlpha = blotchAlpha * 0.58;
            ilg.strokeStyle = '#14100D';
            ilg.lineCap = 'round';
            for (let s = 0; s < 10; s++) {
              const sy = y - 34 + rr() * 54;
              ilg.lineWidth = 2.0 + rr() * 3.4;
              ilg.beginPath();
              ilg.moveTo(82 + rr() * 44, sy);
              ilg.quadraticCurveTo(350 + (rr() - 0.5) * 90, sy + (rr() - 0.5) * 32, 646 - rr() * 48, sy + (rr() - 0.5) * 24);
              ilg.stroke();
            }
          } else {
            ilg.globalAlpha = blotchAlpha;
            ilg.strokeStyle = '#1B1613';
            for (let s = 0; s < 22; s++) {
              const sy = y - 28 + s * 2.4 + (rr() - 0.5) * 3;
              ilg.lineWidth = 4 + rr() * 4;
              ilg.beginPath();
              ilg.moveTo(96 + rr() * 14, sy);
              ilg.quadraticCurveTo(360, sy + (rr() - 0.5) * 10, 650 - rr() * 16, sy + (rr() - 0.5) * 5);
              ilg.stroke();
            }
          }
          ilg.restore();

          if (rev > 0.05) {
            ilg.save();
            const gGlow = ilg.createRadialGradient(360, y - 6, 18, 360, y - 6, 290);
            gGlow.addColorStop(0, `rgba(240, 186, 102, ${0.34 * rev})`);
            gGlow.addColorStop(1, 'rgba(240, 186, 102, 0)');
            ilg.fillStyle = gGlow;
            ilg.fillRect(72, y - 48, 620, 80);
            drawHandwrittenLine(ilg, line, 104, y, 'shaky', {
              fontScale: 1.08,
              alphaMul: 0.25 + rev * 0.75,
              colorOverride: rev > 0.85 ? '#221710' : '#4C3828',
              seed: 560 + idx,
            });
            ilg.restore();
          }
        });
        leftNeedsUpload = true;
      }

      // 3) 仅拷贝离屏缓存并叠绘单层提灯光斑（极轻 O(1) blit，绝不反复生成纸纹/墨块）
      const spotOnLeft = !!(spot && spot.x <= 0.55);
      const spotOnRight = !!(spot && spot.x >= 0.45);
      if (leftNeedsUpload || spotOnLeft || !spot) {
        lg.drawImage(p4LeftWithInk, 0, 0);
        if (spotOnLeft) {
          const sx = (spot.x / 0.5) * W;
          const sy = spot.y * H;
          const rad = lg.createRadialGradient(sx, sy, 14, sx, sy, 195);
          rad.addColorStop(0, 'rgba(255, 206, 128, 0.34)');
          rad.addColorStop(0.6, 'rgba(232, 168, 78, 0.14)');
          rad.addColorStop(1, 'rgba(232, 168, 78, 0)');
          lg.fillStyle = rad;
          lg.fillRect(0, 0, W, H);
        }
        leftTex.needsUpdate = true;
      }
      if (rightNeedsUpload || spotOnRight || p4RightHadSpot) {
        rg.drawImage(p4RightStatic, 0, 0);
        if (spotOnRight) {
          const sx = ((spot.x - 0.5) / 0.5) * W;
          const sy = spot.y * H;
          const rad = rg.createRadialGradient(sx, sy, 14, sx, sy, 195);
          rad.addColorStop(0, 'rgba(255, 206, 128, 0.34)');
          rad.addColorStop(0.6, 'rgba(232, 168, 78, 0.14)');
          rad.addColorStop(1, 'rgba(232, 168, 78, 0)');
          rg.fillStyle = rad;
          rg.fillRect(0, 0, W, H);
        }
        p4RightHadSpot = spotOnRight;
        rightTex.needsUpdate = true;
      }
      return;
    } else if (id === 'spread5_lastline') {
      // 左页左上 2700K 暖黄台灯斜射柔光晕（营造左亮暖、右冷紫极光的极致色彩呼应）
      lg.save();
      const lampGrad = lg.createRadialGradient(130, 155, 24, 245, 260, 560);
      lampGrad.addColorStop(0, 'rgba(255, 218, 144, 0.34)');
      lampGrad.addColorStop(0.45, 'rgba(248, 198, 114, 0.16)');
      lampGrad.addColorStop(1, 'rgba(248, 198, 114, 0)');
      lg.fillStyle = lampGrad;
      lg.fillRect(0, 0, W, H);
      const beam = lg.createLinearGradient(0, 0, W * 0.85, H * 0.72);
      beam.addColorStop(0, 'rgba(255, 224, 156, 0.22)');
      beam.addColorStop(0.55, 'rgba(255, 210, 130, 0.07)');
      beam.addColorStop(1, 'rgba(255, 210, 130, 0)');
      lg.fillStyle = beam;
      lg.fillRect(0, 0, W, H);
      lg.restore();

      // 左页：大而抖两行 + 条件满足时浮现墨迹未干的新字「今年，他问我了。」
      drawHandwrittenLine(lg, pageDef.ledgerLines[0], 96, 260, 'large_shaky', { fontScale: 1.15, seed: 601 });
      drawHandwrittenLine(lg, pageDef.ledgerLines[1], 96, 336, 'large_shaky', { fontScale: 1.15, seed: 602 });
      // 最后一行横线提示留白
      lg.strokeStyle = 'rgba(130, 108, 86, 0.48)';
      lg.lineWidth = 1.6;
      lg.beginPath(); lg.moveTo(96, 462); lg.lineTo(660, 462); lg.stroke();
      if (opts.showConditionalFinalLine) {
        // 墨迹未干微晕染
        lg.save();
        lg.fillStyle = 'rgba(42, 30, 22, 0.08)';
        lg.fillRect(92, 420, 310, 46);
        drawHandwrittenLine(lg, pageDef.conditionalFinalLine.text, 98, 452, 'large_shaky', {
          fontScale: 1.24,
          bold: true,
          colorOverride: '#1D1510',
          seed: 609,
        });
        lg.restore();
      }
      // 右页下部大字
      rg.save();
      rg.translate(160, 718);
      rg.rotate(-1.8 * Math.PI / 180);
      drawHandwrittenLine(rg, pageDef.rightPageLargeNote[0], 0, 0, 'large_shaky', { fontScale: 1.06, seed: 615 });
      drawHandwrittenLine(rg, pageDef.rightPageLargeNote[1], 28, 44, 'large_shaky', { fontScale: 1.06, seed: 616 });
      rg.restore();
    }

    leftTex.needsUpdate = true;
    rightTex.needsUpdate = true;
  }

  render();
  return {
    leftTex,
    rightTex,
    render,
    setCutouts(c) { boundCutouts = c; },
  };
}

/**
 * 封底内侧翻盖微卷小纸条贴图（仅合书结局可见女儿年轻利落字迹）
 */
export function createBackCoverNoteTexture(lines) {
  const W = 512;
  const H = 320;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#EFE6D2';
  ctx.fillRect(0, 0, W, H);
  // 纸条细折痕与微卷边阴影
  ctx.strokeStyle = 'rgba(132, 114, 92, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  const g = ctx.createLinearGradient(W - 90, H - 90, W, H);
  g.addColorStop(0, 'rgba(60, 44, 30, 0)');
  g.addColorStop(1, 'rgba(60, 44, 30, 0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(W - 90, H - 90, 90, 90);

  if (Array.isArray(lines)) {
    drawHandwrittenLine(ctx, lines[0] || '', 42, 118, 'daughter_crisp', { fontScale: 1.24, bold: true, seed: 801 });
    // 换行排版第二句
    const s2 = lines[1] || '';
    const mid = Math.ceil(s2.length * 0.52);
    const splitAt = s2.indexOf('，', 6);
    const lineA = splitAt > 0 ? s2.slice(0, splitAt + 1) : s2.slice(0, mid);
    const lineB = splitAt > 0 ? s2.slice(splitAt + 1) : s2.slice(mid);
    drawHandwrittenLine(ctx, lineA, 42, 178, 'daughter_crisp', { fontScale: 1.08, seed: 802 });
    if (lineB) drawHandwrittenLine(ctx, lineB, 42, 224, 'daughter_crisp', { fontScale: 1.08, seed: 803 });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
