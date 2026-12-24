/**
 * 《边角账》Canvas 2D 动态叠字与五档手写体渲染器（2× 超采样 1536×1720 + 各向异性过滤）
 * - 零生图文字：所有账面、边角、划改、涂黑透字、条件新字与日常账目边注均在运行期精确绘制
 * - 严格按开发规格：五档字迹演化 + 边角小一号并倾斜 2–3° + 涂改破痕 + 第 1 页未做机关模糊 2px
 * - 2× 超采样逻辑坐标系（768×860 逻辑坐标 → 1536×1720 物理像素）+ 暖纸净空护底 + 真实旧账簿双红栏/印戳/纸艺小物
 */

import * as THREE from '../vendor/three.module.min.js';
import { LEDGER_HANDWRITING_TIERS } from './ledger-spec-data.js';
import { drawPage5RootTextSpread } from './page5-root-text-fx.js?v=20261224r50b3';

const LOGIC_W = 768;
const LOGIC_H = 860;
// 桌面维持 2× 超采样 (1536×1720)；手机横屏 (<=900px) 单页仅占 ~340px 屏幕宽度，1× (768×860) 已超 2.2× 像素密度且纹理上传带宽减 75%
const SUPERSAMPLE = (typeof window !== 'undefined' && (window.innerWidth <= 900 || window.innerHeight <= 500)) ? 1 : 2;

const DEEPENED_INK = {
  boyhood: '#1F1711',
  young_neat: '#1B130E',
  mature: '#18110C',
  copied_neat: '#1A130E',
  shaky: '#1E1510',
  large_shaky: '#160F0A',
  daughter_crisp: '#1B140F',
};

function seededRand(seed) {
  let s = (seed | 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) / 4294967296);
  };
}

function configureCrispTexture(tex, maxAnisotropy = 8) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(16, Math.max(4, maxAnisotropy || 8));
  tex.needsUpdate = true;
  return tex;
}

/**
 * 柔和暖纸「净空护底」（无硬边框、羽化边缘），在文字下方适度压淡底纹与横线以提升 30° 俯拍清晰度
 */
function drawTextClearanceHalo(ctx, x, y, width, height, { aged = false, darkStop = false, strength = 0.72 } = {}) {
  const cx = x + width * 0.5;
  const cy = y - height * 0.34;
  const rx = Math.max(48, width * 0.62);
  const ry = Math.max(22, height * 0.92);
  const rgb = darkStop ? '160, 146, 124' : (aged ? '224, 211, 184' : '236, 227, 206');

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, rx * 0.18, 0, 0, rx);
  grad.addColorStop(0, `rgba(${rgb}, ${strength})`);
  grad.addColorStop(0.68, `rgba(${rgb}, ${strength * 0.56})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 逐字手写绘制（带可控微抖动、净空护底与自然字距，用于还原年轻整齐 -> 成熟 -> 工整手抄 -> 发抖 -> 大而抖）
 */
function drawHandwrittenLine(ctx, text, x, y, tierKey, {
  fontScale = 1.0,
  alphaMul = 1.0,
  bold = false,
  seed = 11,
  colorOverride = null,
  strikeToken = null,
  tornPaperScratch = false,
  halo = true,
  aged = false,
  darkStop = false,
  maxWidth = 610,
  boostSize = true,
} = {}) {
  if (!text) return 0;
  const tier = LEDGER_HANDWRITING_TIERS[tierKey] || LEDGER_HANDWRITING_TIERS.mature;
  const r = seededRand(seed);
  // 整体字号抬升 ~20% 以显著增强俯拍清晰度（次级边注可通过 boostSize:false 保持克制）
  const sizeBoost = boostSize ? 1.20 : 1.0;
  let px = Math.round(tier.fontSize * fontScale * sizeBoost);
  const spacing = tier.letterSpacing * (boostSize ? 1.05 : 0.95);

  ctx.save();
  ctx.font = `${bold ? '600 ' : ''}${px}px ${tier.fontFamily}`;

  // 测量总宽并在超宽时微调字号，确保任何提号后的长句永不裁切或压线
  let totalW = 0;
  for (let i = 0; i < text.length; i++) {
    totalW += ctx.measureText(text[i]).width + spacing;
  }
  if (maxWidth && totalW > maxWidth) {
    const shrink = maxWidth / totalW;
    px = Math.max(15, Math.floor(px * shrink));
    ctx.font = `${bold ? '600 ' : ''}${px}px ${tier.fontFamily}`;
    totalW = 0;
    for (let i = 0; i < text.length; i++) {
      totalW += ctx.measureText(text[i]).width + spacing;
    }
  }

  if (halo && alphaMul >= 0.45) {
    drawTextClearanceHalo(ctx, x - 12, y + 4, totalW + 24, px * 1.48, {
      aged,
      darkStop,
      strength: darkStop ? 0.50 : 0.72,
    });
  }

  const ink = colorOverride || DEEPENED_INK[tierKey] || tier.inkColor;
  ctx.fillStyle = ink;
  ctx.globalAlpha = Math.max(0, Math.min(1, Math.min(1, tier.alpha * 1.08) * alphaMul));
  ctx.textBaseline = 'alphabetic';

  // 适度收敛极端抖动，避免小笔画断裂发虚，同时保留各档笔触辨识度
  const effJitter = tier.jitterPx * 0.72;
  let cursorX = x;
  let strikeStart = -1;
  let strikeEnd = -1;
  const strikeIdx = strikeToken ? text.indexOf(strikeToken) : -1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const jx = (r() - 0.5) * 2 * effJitter;
    const jy = (r() - 0.5) * 2 * effJitter;
    const rot = ((r() - 0.5) * effJitter * 0.022) + (tier.tiltDeg * Math.PI / 180) * 0.32;

    if (strikeIdx >= 0 && i === strikeIdx) strikeStart = cursorX - 2;

    ctx.save();
    ctx.translate(cursorX + jx, y + jy);
    ctx.rotate(rot);
    // 极轻 0.35px 同色描边增强宋体/楷体细笔画在 3D 俯拍斜视角下的实体感
    if (boostSize && alphaMul >= 0.6) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = bold ? 0.55 : 0.32;
      ctx.strokeText(ch, 0, 0);
    }
    ctx.fillText(ch, 0, 0);
    ctx.restore();

    const w = ctx.measureText(ch).width;
    cursorX += w + spacing;
    if (strikeIdx >= 0 && i === strikeIdx + strikeToken.length - 1) strikeEnd = cursorX + 2;
  }

  // 第三开页边角「他不是故意的」——「不是」被反复划掉，纸面微破
  if (strikeStart >= 0 && strikeEnd > strikeStart) {
    ctx.globalAlpha = 0.92 * alphaMul;
    if (tornPaperScratch) {
      ctx.fillStyle = 'rgba(244, 236, 222, 0.62)';
      ctx.fillRect(strikeStart - 2, y - px * 0.78, strikeEnd - strikeStart + 4, px * 0.92);
      ctx.strokeStyle = 'rgba(130, 108, 86, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(strikeStart - 2, y - px * 0.78, strikeEnd - strikeStart + 4, px * 0.92);
    }
    ctx.strokeStyle = '#1E140F';
    ctx.lineWidth = 2.6;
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
  return totalW;
}

/**
 * 绘制页面边角扁平纸艺小物（压平冷杉松针、邮票残角、火漆残印、折角小签）
 */
function drawPaperEphemera(ctx, W, H, { pageIdx = 0, side = 'left', darkStop = false } = {}) {
  ctx.save();
  const alphaScale = darkStop ? 0.65 : 1.0;

  if (side === 'left' && (pageIdx === 0 || pageIdx === 2 || pageIdx === 5)) {
    // 左上角压平冷杉松针标本 + 半透明牛皮纸胶带
    ctx.save();
    ctx.translate(W - 148, 128);
    ctx.rotate(-0.42);
    ctx.globalAlpha = 0.74 * alphaScale;
    ctx.strokeStyle = '#394D38';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, 6);
    ctx.quadraticCurveTo(0, -4, 44, 4);
    ctx.stroke();
    ctx.lineWidth = 1.25;
    for (let i = -34; i <= 34; i += 7) {
      ctx.beginPath();
      ctx.moveTo(i, 1);
      ctx.lineTo(i - 6, -11);
      ctx.moveTo(i + 2, 2);
      ctx.lineTo(i - 4, 13);
      ctx.stroke();
    }
    // 小段半透明胶带压住枝干
    ctx.rotate(0.68);
    ctx.fillStyle = 'rgba(226, 206, 168, 0.62)';
    ctx.fillRect(-16, -6, 32, 12);
    ctx.strokeStyle = 'rgba(138, 114, 82, 0.32)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-16, -6, 32, 12);
    ctx.restore();
  }

  if (side === 'right' && (pageIdx === 1 || pageIdx === 3 || pageIdx === 5)) {
    // 右上角褪色旧邮票残角（带锯齿边与邮戳弧线）
    ctx.save();
    ctx.translate(W - 118, 96);
    ctx.rotate(0.08);
    ctx.globalAlpha = 0.72 * alphaScale;
    ctx.fillStyle = '#E8DCC4';
    ctx.fillRect(0, 0, 60, 72);
    ctx.strokeStyle = 'rgba(128, 96, 68, 0.42)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(0, 0, 60, 72);
    ctx.setLineDash([]);
    ctx.fillStyle = pageIdx === 3 ? 'rgba(66, 94, 124, 0.36)' : 'rgba(148, 66, 58, 0.34)';
    ctx.fillRect(6, 6, 48, 60);
    ctx.strokeStyle = 'rgba(72, 54, 40, 0.46)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, 40, 52);
    ctx.fillStyle = 'rgba(54, 38, 28, 0.62)';
    ctx.font = '600 11px "Songti SC","STSong",serif';
    ctx.fillText('雪谷', 18, 34);
    ctx.font = '10px "Songti SC","STSong",serif';
    ctx.fillText('贰分', 20, 52);
    // 邮戳波浪线
    ctx.strokeStyle = 'rgba(46, 36, 28, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(8, 54, 24, -1.2, 0.4);
    ctx.stroke();
    ctx.restore();
  }

  if (side === 'right' && (pageIdx === 0 || pageIdx === 2)) {
    // 右下角微折耳折痕
    ctx.save();
    ctx.globalAlpha = 0.85 * alphaScale;
    ctx.fillStyle = 'rgba(72, 54, 36, 0.14)';
    ctx.beginPath();
    ctx.moveTo(W - 56, H);
    ctx.lineTo(W, H - 56);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#EFE6D2';
    ctx.beginPath();
    ctx.moveTo(W - 54, H);
    ctx.lineTo(W, H - 54);
    ctx.lineTo(W - 44, H - 44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(116, 92, 66, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  if (side === 'left' && (pageIdx === 1 || pageIdx === 3)) {
    // 左下边角暗红火漆残印
    ctx.save();
    ctx.translate(74, H - 64);
    ctx.globalAlpha = 0.64 * alphaScale;
    ctx.fillStyle = '#8F312C';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0.2, Math.PI * 1.65);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 224, 200, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0.3, Math.PI * 1.5);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * 绘制不喧宾夺主的日常手工记账边注（仅填补空白账栏，绝不触碰主线台词与机关区）
 */
function drawAmbientLedgerEntries(ctx, pageIdx, side, { aged = false, darkStop = false } = {}) {
  const entriesByPage = {
    0: {
      left: [
        { item: '松柴三捆', amt: '贰角', y: 156 },
        { item: '补门闩铁钉', amt: '伍分', y: 194 },
        { item: '棉线一轴', amt: '壹角', y: 232, strike: '壹角', fix: '捌分' },
      ],
      right: [
        { item: '北桥栏绳', amt: '待补', y: 156 },
      ],
    },
    1: {
      left: [
        { item: '碎布边角料', amt: '叁角', y: 156 },
        { item: '铜扣六枚', amt: '壹角贰', y: 194 },
        { item: '煤油半壶', amt: '壹角伍', y: 232, strike: '伍', fix: '捌' },
      ],
      right: [
        { item: '旧邮票两枚', amt: '肆分', y: 156 },
      ],
    },
    2: {
      left: [
        { item: '深红绒布半尺', amt: '肆角', y: 156 },
        { item: '玻璃灯罩', amt: '叁角', y: 194 },
        { item: '炉灰铲修补', amt: '陆分', y: 232 },
      ],
      right: [
        { item: '窗缝棉条', amt: '壹角', y: 156 },
      ],
    },
    3: {
      left: [
        { item: '油纸灯笼骨', amt: '贰角', y: 156 },
        { item: '腊烛两支', amt: '壹角肆', y: 194, strike: '肆', fix: '陆' },
        { item: '桐油小瓶', amt: '壹角', y: 232 },
      ],
      right: [
        { item: '南岸修路记', amt: '未结', y: 156 },
      ],
    },
    5: {
      left: [],
      right: [
        { item: '今年雪大', amt: '记讫', y: 156 },
      ],
    },
  };

  const list = entriesByPage[pageIdx]?.[side];
  if (!list || list.length === 0) return;

  ctx.save();
  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    const baseX = side === 'left' ? 104 : 114;
    const amtX = side === 'left' ? 536 : 518;
    drawHandwrittenLine(ctx, row.item, baseX, row.y, 'copied_neat', {
      fontScale: 0.78,
      alphaMul: darkStop ? 0.34 : 0.48,
      colorOverride: '#4A3A2B',
      seed: 900 + pageIdx * 31 + i,
      halo: false,
      boostSize: false,
      maxWidth: 360,
    });
    drawHandwrittenLine(ctx, row.amt, amtX, row.y, 'copied_neat', {
      fontScale: 0.74,
      alphaMul: darkStop ? 0.34 : 0.46,
      colorOverride: '#5A3A2C',
      strikeToken: row.strike || null,
      seed: 950 + pageIdx * 31 + i,
      halo: false,
      boostSize: false,
      maxWidth: 110,
    });
    if (row.fix) {
      drawHandwrittenLine(ctx, row.fix, amtX + 64, row.y - 3, 'mature', {
        fontScale: 0.72,
        alphaMul: darkStop ? 0.42 : 0.56,
        colorOverride: '#7C2B26',
        seed: 980 + pageIdx * 31 + i,
        halo: false,
        boostSize: false,
        maxWidth: 64,
      });
    }
  }
  ctx.restore();
}

/**
 * 绘制一页真实复古旧账簿底页（米白或 Y4–5 泛黄 + 顶部双红线 + 手盖年份印戳 + 右侧红蓝金额竖栏 + 装订孔缝线 + 轻微茶渍/蜡滴）
 */
function drawLedgerBase(ctx, W, H, { aged = false, darkStop = false, side = 'left', pageIdx = 0 } = {}) {
  const baseBg = darkStop ? '#998C78' : (aged ? '#DCD0B6' : '#EBE2CE');
  ctx.fillStyle = baseBg;
  ctx.fillRect(0, 0, W, H);

  // 纸面柔和老化边缘与纤维微斑
  const r = seededRand((aged ? 912 : 419) + pageIdx * 17 + (side === 'right' ? 7 : 0));
  for (let i = 0; i < 420; i++) {
    const px = r() * W;
    const py = r() * H;
    const rad = 1 + r() * 4.2;
    ctx.fillStyle = r() > 0.5 ? 'rgba(116,96,74,0.042)' : 'rgba(255,248,234,0.048)';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 极轻微茶渍环 / 暖蜡滴（仅落在边缘留白区，不干扰正文字迹）
  ctx.save();
  const stainX = side === 'left' ? 112 : W - 122;
  const stainY = side === 'left' ? H - 118 : 268;
  ctx.strokeStyle = darkStop ? 'rgba(66,48,32,0.10)' : 'rgba(146,112,72,0.10)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(stainX, stainY, 34 + (pageIdx % 3) * 6, 0.2, Math.PI * 1.85);
  ctx.stroke();
  // 微透明滴蜡点
  const waxX = side === 'left' ? W - 134 : 136;
  const waxY = 98 + (pageIdx % 4) * 14;
  const waxGrad = ctx.createRadialGradient(waxX, waxY, 1, waxX, waxY, 11);
  waxGrad.addColorStop(0, 'rgba(255, 246, 224, 0.26)');
  waxGrad.addColorStop(1, 'rgba(255, 246, 224, 0)');
  ctx.fillStyle = waxGrad;
  ctx.beginPath();
  ctx.arc(waxX, waxY, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 顶部复古双红抬头线
  ctx.strokeStyle = darkStop ? 'rgba(98,46,42,0.34)' : 'rgba(156,64,56,0.42)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(36, 74); ctx.lineTo(W - 36, 74);
  ctx.moveTo(36, 80); ctx.lineTo(W - 36, 80);
  ctx.stroke();

  // 页眉手盖年份/卷次小朱印与账页抬头
  const volLabels = ['卷序·初雪', '卷壹·样本', '卷贰·窗帘', '卷叁·提灯', '卷肆·未拆', '卷伍·末行'];
  const stampText = volLabels[pageIdx] || '边角账';
  ctx.save();
  const stampX = side === 'left' ? 98 : W - 188;
  ctx.strokeStyle = darkStop ? 'rgba(104,44,40,0.38)' : 'rgba(154,54,46,0.46)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(stampX, 40, 86, 24);
  ctx.fillStyle = darkStop ? 'rgba(96,42,38,0.44)' : 'rgba(150,52,44,0.56)';
  ctx.font = '600 13px "Songti SC","STSong","Noto Serif SC",serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(stampText, stampX + 8, 52.5);
  // 栏头小字（摘要 / 收付）
  ctx.fillStyle = darkStop ? 'rgba(56,44,34,0.38)' : 'rgba(108,86,66,0.46)';
  ctx.font = '12px "Songti SC","STSong",serif';
  if (side === 'left') {
    ctx.fillText('摘 要', 240, 56);
    ctx.fillText('收 支', 544, 56);
  } else {
    ctx.fillText('备 记', 132, 56);
    ctx.fillText(`第 ${pageIdx * 2 + 2} 页`, 340, 56);
  }
  ctx.restore();

  // 主红竖栏 + 右侧经典红蓝金额分栏线
  const redX = side === 'left' ? 88 : W - 88;
  ctx.strokeStyle = darkStop ? 'rgba(98,46,42,0.28)' : 'rgba(154,68,60,0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(redX, 34); ctx.lineTo(redX, H - 34);
  ctx.stroke();

  // 金额分栏（双淡蓝细线 + 外侧红细线）
  const amtLeft = side === 'left' ? 520 : 502;
  ctx.strokeStyle = darkStop ? 'rgba(62,74,90,0.20)' : 'rgba(94,116,140,0.22)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(amtLeft, 76); ctx.lineTo(amtLeft, H - 38);
  ctx.moveTo(amtLeft + 44, 76); ctx.lineTo(amtLeft + 44, H - 38);
  ctx.moveTo(amtLeft + 88, 76); ctx.lineTo(amtLeft + 88, H - 38);
  ctx.stroke();

  // 18 行账簿极淡横线（降低透明度以防与正文手写字争抢视线）
  ctx.strokeStyle = darkStop ? 'rgba(46,38,31,0.16)' : 'rgba(114,98,82,0.145)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 18; i++) {
    const y = 122 + i * 38;
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(W - 40, y);
    ctx.stroke();
  }

  // 四角轻度复古泛黄暗角
  const cornerVig = ctx.createRadialGradient(W * 0.5, H * 0.5, 250, W * 0.5, H * 0.5, 590);
  cornerVig.addColorStop(0, 'rgba(60, 44, 28, 0)');
  cornerVig.addColorStop(0.78, 'rgba(72, 54, 34, 0.05)');
  cornerVig.addColorStop(1, darkStop ? 'rgba(34, 24, 16, 0.24)' : 'rgba(84, 62, 38, 0.16)');
  ctx.fillStyle = cornerVig;
  ctx.fillRect(0, 0, W, H);

  // 靠近书脊一侧柔和折痕阴影 + 手工针眼装订线
  const spineGrad = side === 'left'
    ? ctx.createLinearGradient(W - 104, 0, W, 0)
    : ctx.createLinearGradient(0, 0, 104, 0);
  if (side === 'left') {
    spineGrad.addColorStop(0, 'rgba(44,32,22,0)');
    spineGrad.addColorStop(0.68, 'rgba(40,28,18,0.11)');
    spineGrad.addColorStop(1, 'rgba(28,19,12,0.34)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(W - 104, 0, 104, H);
  } else {
    spineGrad.addColorStop(0, 'rgba(28,19,12,0.34)');
    spineGrad.addColorStop(0.32, 'rgba(40,28,18,0.11)');
    spineGrad.addColorStop(1, 'rgba(44,32,22,0)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(0, 0, 104, H);
  }

  // 书脊针孔与棉线迹
  const stitchX = side === 'left' ? W - 14 : 14;
  ctx.save();
  ctx.fillStyle = 'rgba(32, 22, 14, 0.48)';
  ctx.strokeStyle = 'rgba(136, 48, 44, 0.45)';
  ctx.lineWidth = 1.6;
  for (let sy = 110; sy <= H - 110; sy += 96) {
    ctx.beginPath();
    ctx.arc(stitchX, sy, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(stitchX, sy + 2);
    ctx.lineTo(stitchX, sy + 26);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 创建一个可实时刷新文字/模糊/划痕/透字状态的双页 CanvasTexture 对（左页 + 右页，2× 超采样 1536×1720）
 */
export function createSpreadTypographyPair(pageDef, { cutouts = null, maxAnisotropy = 8 } = {}) {
  const W = LOGIC_W;
  const H = LOGIC_H;
  const PW = W * SUPERSAMPLE;
  const PH = H * SUPERSAMPLE;

  const leftCanvas = document.createElement('canvas');
  leftCanvas.width = PW; leftCanvas.height = PH;
  const rightCanvas = document.createElement('canvas');
  rightCanvas.width = PW; rightCanvas.height = PH;

  const leftTex = configureCrispTexture(new THREE.CanvasTexture(leftCanvas), maxAnisotropy);
  const rightTex = configureCrispTexture(new THREE.CanvasTexture(rightCanvas), maxAnisotropy);

  let boundCutouts = cutouts;
  // 第四开页静态纸底与碳墨图章离屏缓存（2× 超采样同样保持 O(1) blit 流畅提灯拖拽）
  let p4StaticKey = '';
  let p4LeftStatic = null;
  let p4RightStatic = null;
  let p4InkKey = '';
  let p4LeftWithInk = null;
  let p4RightHadSpot = false;
  // 第五开页左页静态纸底 + 暖台灯离屏缓存（支持树根文字生长 O(1) blit 流畅重绘）
  let p5LeftStatic = null;
  let p5RightRendered = false;

  function render(opts = {}) {
    const lg = leftCanvas.getContext('2d');
    const rg = rightCanvas.getContext('2d');
    lg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
    rg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);

    const id = pageDef.id;
    const pageIdx = typeof pageDef.index === 'number' ? pageDef.index : 0;
    const aged = id === 'spread4_unopened' || id === 'spread5_lastline';
    const darkStop = id === 'spread4_unopened' && !opts.allRevealed;

    if (id !== 'spread4_unopened' && id !== 'spread5_lastline') {
      drawLedgerBase(lg, W, H, { aged, darkStop, side: 'left', pageIdx });
      drawLedgerBase(rg, W, H, { aged, darkStop, side: 'right', pageIdx });
      drawPaperEphemera(lg, W, H, { pageIdx, side: 'left', darkStop });
      drawPaperEphemera(rg, W, H, { pageIdx, side: 'right', darkStop });
      drawAmbientLedgerEntries(lg, pageIdx, 'left', { aged, darkStop });
      drawAmbientLedgerEntries(rg, pageIdx, 'right', { aged, darkStop });
    }

    if (id === 'prologue') {
      // 底座底部少年字迹 + 右侧桥边成年小字（倾斜 2.4°）
      drawHandwrittenLine(lg, pageDef.ledgerLines[0], 96, 766, 'boyhood', { fontScale: 1.16, seed: 101, aged, darkStop, maxWidth: 610 });
      rg.save();
      rg.translate(340, 728);
      rg.rotate((pageDef.marginTiltDeg || 2.4) * Math.PI / 180);
      drawHandwrittenLine(rg, pageDef.marginLines[0], 0, 0, 'mature', { fontScale: 0.94, alphaMul: 0.90, seed: 102, aged, darkStop, maxWidth: 380 });
      rg.restore();
    } else if (id === 'spread1_sample') {
      // 左页下部：三行年轻整齐账面文案（第三行「改：自留，不卖。」在价格牌翻面时加深）
      drawHandwrittenLine(lg, pageDef.ledgerLines[0], 96, 646, 'young_neat', { fontScale: 1.04, seed: 201, aged, darkStop, maxWidth: 600 });
      drawHandwrittenLine(lg, pageDef.ledgerLines[1], 96, 690, 'young_neat', { fontScale: 1.04, seed: 202, aged, darkStop, maxWidth: 600 });
      const deepened = !!opts.inkDeepened;
      drawHandwrittenLine(lg, pageDef.ledgerLines[2], 96, 736, 'young_neat', {
        fontScale: 1.06,
        bold: deepened,
        alphaMul: deepened ? 1.0 : 0.54,
        colorOverride: deepened ? '#160E0A' : '#45382E',
        seed: 203,
        aged,
        darkStop,
        maxWidth: 600,
      });
      // 右页折页边角：年轻用力字迹（未完成机关前高斯模糊 2px，做完清晰）
      rg.save();
      if (!opts.mechanismDone) rg.filter = 'blur(2.2px)';
      rg.translate(148, 700);
      rg.rotate((pageDef.marginTiltDeg || -2.6) * Math.PI / 180);
      drawHandwrittenLine(rg, pageDef.marginLines[0], 0, 0, 'young_neat', { fontScale: 0.92, bold: true, seed: 204, aged, darkStop, maxWidth: 520 });
      drawHandwrittenLine(rg, pageDef.marginLines[1], 12, 42, 'young_neat', { fontScale: 0.94, bold: true, colorOverride: '#5B1A20', seed: 205, aged, darkStop, maxWidth: 520 });
      rg.restore();
    } else if (id === 'spread2_curtain') {
      // 左页下部：4 行成熟账面文案
      pageDef.ledgerLines.forEach((line, i) => {
        drawHandwrittenLine(lg, line, 96, 608 + i * 42, 'mature', { fontScale: 1.02, seed: 300 + i, aged, darkStop, maxWidth: 600 });
      });
      // 右页底部边角：倾斜 2.2°
      rg.save();
      rg.translate(146, 706);
      rg.rotate((pageDef.marginTiltDeg || 2.2) * Math.PI / 180);
      drawHandwrittenLine(rg, pageDef.marginLines[0], 0, 0, 'mature', { fontScale: 0.92, seed: 311, aged, darkStop, maxWidth: 520 });
      drawHandwrittenLine(rg, pageDef.marginLines[1], 14, 40, 'mature', { fontScale: 0.92, seed: 312, aged, darkStop, maxWidth: 520 });
      rg.restore();
    } else if (id === 'spread3_lantern') {
      // 左页下部：工整手抄 3 行
      pageDef.ledgerLines.forEach((line, i) => {
        drawHandwrittenLine(lg, line, 94, 640 + i * 42, 'copied_neat', { fontScale: 1.0, seed: 400 + i, aged, darkStop, maxWidth: 600 });
      });
      // 右页底部边角：「他不是故意的。」——「不是」划改+破纸痕
      const m = pageDef.marginLines[0];
      rg.save();
      rg.translate(200, 738);
      rg.rotate((pageDef.marginTiltDeg || -2.3) * Math.PI / 180);
      drawHandwrittenLine(rg, m.text, 0, 0, 'mature', {
        fontScale: 1.0,
        strikeToken: m.strikeToken,
        tornPaperScratch: true,
        seed: 421,
        aged,
        darkStop,
        maxWidth: 460,
      });
      rg.restore();
    } else if (id === 'spread4_unopened') {
      // 左页中下部：3 处浓黑炭笔狂涂墨块 + 提灯暖光透出纸背 3 行字
      const revealed = opts.revealedLines || [false, false, false];
      const progress = opts.lineProgress || [0, 0, 0];
      const spot = opts.lanternUV || null;
      const heavyInkImg = opts.heavyInkImg || boundCutouts?.get?.('env_p5_heavy_ink_torn') || null;
      const inkClusterImg = opts.inkClusterImg || boundCutouts?.get?.('env_ink_scribble_cluster') || null;
      const teddyLitNow = !!opts.teddyLit;

      // 1) 离屏缓存左右页静态底图（2× 超采样），仅在状态变化时重建
      const nextStaticKey = `${darkStop ? 1 : 0}|${opts.allRevealed ? 1 : 0}|${heavyInkImg ? 1 : 0}|${inkClusterImg ? 1 : 0}|${teddyLitNow ? 1 : 0}`;
      let rightNeedsUpload = false;
      if (nextStaticKey !== p4StaticKey || !p4LeftStatic || !p4RightStatic) {
        p4StaticKey = nextStaticKey;
        p4InkKey = '';
        if (!p4LeftStatic) {
          p4LeftStatic = document.createElement('canvas');
          p4LeftStatic.width = PW; p4LeftStatic.height = PH;
        }
        if (!p4RightStatic) {
          p4RightStatic = document.createElement('canvas');
          p4RightStatic.width = PW; p4RightStatic.height = PH;
        }
        const slg = p4LeftStatic.getContext('2d');
        const srg = p4RightStatic.getContext('2d');
        slg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
        srg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
        drawLedgerBase(slg, W, H, { aged, darkStop, side: 'left', pageIdx: 4 });
        drawLedgerBase(srg, W, H, { aged, darkStop, side: 'right', pageIdx: 4 });

        // 底座两行抖字迹（左页上方）
        drawHandwrittenLine(slg, pageDef.ledgerLines[0], 96, 158, 'shaky', { fontScale: 1.20, seed: 501, aged, darkStop, maxWidth: 600 });
        drawHandwrittenLine(slg, pageDef.ledgerLines[1].text, 96, 208, 'shaky', { fontScale: 0.92, alphaMul: 0.88, seed: 502, aged, darkStop, maxWidth: 600 });

        // 左页沧桑旧水渍、书页角落深褐老化暗角与压痕折痕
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

        // 右页隧道框周围深度旧水渍、折痕暗线、压抑暗角 + 右上方空白区浓黑狂涂墨团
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
          srg.translate(136, 760);
          srg.rotate(1.8 * Math.PI / 180);
          drawHandwrittenLine(srg, pageDef.teddyEdgeNote, 0, 0, 'shaky', {
            fontScale: 0.92,
            colorOverride: '#1E140E',
            seed: 588,
            aged,
            darkStop,
            maxWidth: 520,
          });
          srg.restore();
        }
        rightNeedsUpload = true;
      }

      // 2) 离屏缓存左页三行墨块与透光字（按 5% 步长量化）
      const progBuckets = [0, 1, 2].map((i) => (revealed[i] ? 20 : Math.min(19, Math.floor((progress[i] || 0) * 20))));
      const nextInkKey = `${p4StaticKey}|${progBuckets.join(',')}`;
      let leftNeedsUpload = false;
      if (nextInkKey !== p4InkKey || !p4LeftWithInk) {
        p4InkKey = nextInkKey;
        if (!p4LeftWithInk) {
          p4LeftWithInk = document.createElement('canvas');
          p4LeftWithInk.width = PW; p4LeftWithInk.height = PH;
        }
        const ilg = p4LeftWithInk.getContext('2d');
        ilg.setTransform(1, 0, 0, 1, 0, 0);
        ilg.drawImage(p4LeftStatic, 0, 0);
        ilg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);

        const lineYs = [362, 496, 636];
        pageDef.backsideHiddenLines.forEach((line, idx) => {
          const y = lineYs[idx];
          const rev = revealed[idx] ? 1.0 : Math.min(0.95, progBuckets[idx] / 20);
          const blotchAlpha = Math.max(0.30, 0.96 - rev * 0.64);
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
            const gGlow = ilg.createRadialGradient(360, y - 6, 18, 360, y - 6, 300);
            gGlow.addColorStop(0, `rgba(246, 202, 122, ${0.46 * rev})`);
            gGlow.addColorStop(0.65, `rgba(240, 186, 102, ${0.24 * rev})`);
            gGlow.addColorStop(1, 'rgba(240, 186, 102, 0)');
            ilg.fillStyle = gGlow;
            ilg.fillRect(68, y - 54, 628, 92);
            drawHandwrittenLine(ilg, line, 100, y, 'shaky', {
              fontScale: 1.08,
              alphaMul: 0.30 + rev * 0.70,
              colorOverride: rev > 0.85 ? '#1A110B' : '#3E2B1D',
              seed: 560 + idx,
              halo: false,
              maxWidth: 590,
            });
            ilg.restore();
          }
        });
        leftNeedsUpload = true;
      }

      // 3) 仅拷贝离屏缓存并叠绘单层提灯光斑（纯物理像素 O(1) blit，零二次缩放损耗）
      const spotOnLeft = !!(spot && spot.x <= 0.55);
      const spotOnRight = !!(spot && spot.x >= 0.45);
      if (leftNeedsUpload || spotOnLeft || !spot) {
        lg.setTransform(1, 0, 0, 1, 0, 0);
        lg.drawImage(p4LeftWithInk, 0, 0);
        if (spotOnLeft) {
          lg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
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
        rg.setTransform(1, 0, 0, 1, 0, 0);
        rg.drawImage(p4RightStatic, 0, 0);
        if (spotOnRight) {
          rg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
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
      // 1) 构建/复用左页静态旧纸 + 2700K 暖台灯柔光缓存（树根生长期间零重复噪点绘制）
      if (!p5LeftStatic) {
        p5LeftStatic = document.createElement('canvas');
        p5LeftStatic.width = PW;
        p5LeftStatic.height = PH;
        const slg = p5LeftStatic.getContext('2d');
        slg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
        drawLedgerBase(slg, W, H, { aged, darkStop, side: 'left', pageIdx });
        drawPaperEphemera(slg, W, H, { pageIdx, side: 'left', darkStop });
        slg.save();
        const lampGrad = slg.createRadialGradient(130, 155, 24, 245, 260, 560);
        lampGrad.addColorStop(0, 'rgba(255, 218, 144, 0.34)');
        lampGrad.addColorStop(0.45, 'rgba(248, 198, 114, 0.16)');
        lampGrad.addColorStop(1, 'rgba(248, 198, 114, 0)');
        slg.fillStyle = lampGrad;
        slg.fillRect(0, 0, W, H);
        const beam = slg.createLinearGradient(0, 0, W * 0.85, H * 0.72);
        beam.addColorStop(0, 'rgba(255, 224, 156, 0.22)');
        beam.addColorStop(0.55, 'rgba(255, 210, 130, 0.07)');
        beam.addColorStop(1, 'rgba(255, 210, 130, 0)');
        slg.fillStyle = beam;
        slg.fillRect(0, 0, W, H);
        slg.restore();
      }

      // O(1) 拷贝静态左页底纸并绘「树上是节、根下是账」树根文字
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.drawImage(p5LeftStatic, 0, 0);
      lg.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
      const rootGrowth = typeof opts.rootGrowth === 'number' ? opts.rootGrowth : 1.0;
      drawPage5RootTextSpread(lg, {
        growth: rootGrowth,
        pageDef,
        drawHandwrittenLine,
        aged,
        darkStop,
        showConditionalFinalLine: !!opts.showConditionalFinalLine,
      });
      // 动态生长期间关闭 Mipmap 重算以保护移动端帧率，定格满长时恢复最高锐度 Mipmap
      const isGrowing = rootGrowth < 0.999;
      if (isGrowing && leftTex.generateMipmaps) {
        leftTex.generateMipmaps = false;
        leftTex.minFilter = THREE.LinearFilter;
      } else if (!isGrowing && !leftTex.generateMipmaps) {
        leftTex.generateMipmaps = true;
        leftTex.minFilter = THREE.LinearMipmapLinearFilter;
      }
      leftTex.needsUpdate = true;

      // 仅首次或非 rootOnly 时绘制右页底纸与大字，动画期间零右页纹理上传开销
      if (!opts.rootOnly || !p5RightRendered) {
        drawLedgerBase(rg, W, H, { aged, darkStop, side: 'right', pageIdx });
        drawPaperEphemera(rg, W, H, { pageIdx, side: 'right', darkStop });
        drawAmbientLedgerEntries(rg, pageIdx, 'right', { aged, darkStop });
        rg.save();
        rg.translate(144, 712);
        rg.rotate(-1.8 * Math.PI / 180);
        drawHandwrittenLine(rg, pageDef.rightPageLargeNote[0], 0, 0, 'large_shaky', { fontScale: 1.04, seed: 615, aged, darkStop, maxWidth: 520 });
        drawHandwrittenLine(rg, pageDef.rightPageLargeNote[1], 24, 48, 'large_shaky', { fontScale: 1.04, seed: 616, aged, darkStop, maxWidth: 520 });
        rg.restore();
        p5RightRendered = true;
        rightTex.needsUpdate = true;
      }
      return;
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
 * 封底内侧翻盖微卷小纸条贴图（2× 超采样 1024×640 + 各向异性过滤，仅合书结局可见女儿年轻利落字迹）
 */
export function createBackCoverNoteTexture(lines, { maxAnisotropy = 8 } = {}) {
  const W = 512;
  const H = 320;
  const c = document.createElement('canvas');
  c.width = W * SUPERSAMPLE;
  c.height = H * SUPERSAMPLE;
  const ctx = c.getContext('2d');
  ctx.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);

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
    drawHandwrittenLine(ctx, lines[0] || '', 40, 116, 'daughter_crisp', { fontScale: 1.16, bold: true, seed: 801, maxWidth: 432 });
    const s2 = lines[1] || '';
    const mid = Math.ceil(s2.length * 0.52);
    const splitAt = s2.indexOf('，', 6);
    const lineA = splitAt > 0 ? s2.slice(0, splitAt + 1) : s2.slice(0, mid);
    const lineB = splitAt > 0 ? s2.slice(splitAt + 1) : s2.slice(mid);
    drawHandwrittenLine(ctx, lineA, 40, 178, 'daughter_crisp', { fontScale: 1.04, seed: 802, maxWidth: 432 });
    if (lineB) drawHandwrittenLine(ctx, lineB, 40, 226, 'daughter_crisp', { fontScale: 1.04, seed: 803, maxWidth: 432 });
  }
  return configureCrispTexture(new THREE.CanvasTexture(c), maxAnisotropy);
}
