// 木屋室内「碎纸照片树手办（Shredded-Photo Tree Figurine）」核心模块
// 1) 胡桃木车削底座 + 迷你拉丝黄铜碎纸槽 + 合批雕塑感微缩枝干含细密末梢枝（1 Draw Call）
// 2) Patch 2：48×64 = 3072 片动态卷曲微碎纸叶 + 96 片精致底座落叶（合并为单个 THREE.InstancedMesh = 1 Draw Call）
// 3) 确定性六态 FSM：IDLE_TREE / SHREDDING_BUILD / SHAKING_DETACH / REASSEMBLING / POSTCARD_VIEW
// 4) 0 渲染帧 GC（全预分配 TypedArray 与模块级复用临时对象）、旧纹理严格 dispose() 零显存泄漏

import * as THREE from "../../vendor/three.module.min.js";
import { mergeGeometries } from "../../vendor/BufferGeometryUtils.js";
import { bevelBox, cylinder, lathe, group, setInteractive, contactShadowDecal } from "./primitives.js";

const COLS = 48;
const ROWS = 64;
const LEAF_COUNT = COLS * ROWS; // 3072 片高密度微碎纸参与摇散与拼图
const GROUND_LEAVES = 96;       // 底座周边 96 片更精致细小的同色碎纸屑
const TOTAL_INSTANCES = LEAF_COUNT + GROUND_LEAVES;

const LEAF_BASE_W = 0.0062;     // 微缩细长单片碎纸宽 (m)
const LEAF_BASE_H = 0.0086;     // 微缩细长单片碎纸高 (m)

const PHOTO_W = 768;
const PHOTO_H = 1024;           // 严格 3:4 竖版明信片比例
const CARD_W = 0.168;           // 特写镜头前 0.34m 处 3D 明信片物理宽 (m)，完全脱离树冠零穿模
const CARD_H = 0.224;           // 3:4 竖版物理高 (m)
const DETACH_THRESHOLD = 0.92;  // 摇散率 >= 92% 自动飞聚拼图

const STORAGE_PHOTO_KEY = "fsv_shred_tree_photo_v1";
const STORAGE_MSG_KEY   = "fsv_shred_tree_msg_v1";

const DEFAULT_MESSAGE = {
  salutation: "亲爱的冬夜旅人：",
  body: "当第一场初雪落在海拔 1,624 米的冰川峡谷，门廊的暖灯会一直为你亮着。\n愿你在噼啪作响的炉火旁，捧着温热的可可，把这一年的星光与温柔都小心珍藏。",
  signature: "守灯人 · 初雪山谷",
};

export const FIGURINE_STATES = {
  IDLE_TREE: "IDLE_TREE",
  SHREDDING_BUILD: "SHREDDING_BUILD",
  SHAKING_DETACH: "SHAKING_DETACH",
  REASSEMBLING: "REASSEMBLING",
  POSTCARD_VIEW: "POSTCARD_VIEW",
};

function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 1. 内置开箱默认《初雪山谷》冬夜手绘插画（768×1024，3:4 竖版，丰富冷暖色彩让默认树冠层次明艳）──
function createDefaultPhotoCanvas() {
  const cvs = document.createElement("canvas");
  cvs.width = PHOTO_W;
  cvs.height = PHOTO_H;
  const ctx = cvs.getContext("2d");

  // 1) 极光雪夜渐变天穹（深靛蓝 → 翡翠青绿极光 → 紫粉星雾）
  const sky = ctx.createLinearGradient(0, 0, 0, PHOTO_H * 0.62);
  sky.addColorStop(0.00, "#0b1a3c");
  sky.addColorStop(0.32, "#153d63");
  sky.addColorStop(0.65, "#287d7d");
  sky.addColorStop(1.00, "#3b4c7a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);

  // 2) 璀璨丝带极光（翡翠青 + 梦幻丁香紫）
  const drawAuroraRibbon = (yBase, amp, colA, colB, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    const g = ctx.createLinearGradient(0, yBase - 140, PHOTO_W, yBase + 130);
    g.addColorStop(0.0, colA);
    g.addColorStop(0.5, colB);
    g.addColorStop(1.0, colA);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= PHOTO_W; x += 24) {
      const y = yBase + Math.sin(x * 0.0075 + yBase * 0.01) * amp;
      ctx.lineTo(x, y);
    }
    for (let x = PHOTO_W; x >= 0; x -= 24) {
      const y = yBase + 115 + Math.cos(x * 0.006 + yBase * 0.01) * (amp * 0.65);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawAuroraRibbon(210, 52, "#39f0b8", "#a96bff", 0.52);
  drawAuroraRibbon(295, 42, "#5ee4ff", "#63f5b2", 0.44);

  // 3) 弯月与繁星
  const rng = mulberry32(4217);
  ctx.fillStyle = "#fff8e8";
  for (let i = 0; i < 90; i++) {
    const sx = rng() * PHOTO_W;
    const sy = rng() * PHOTO_H * 0.48;
    const sr = 1.2 + rng() * 2.4;
    ctx.globalAlpha = 0.45 + rng() * 0.55;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;
  const moonG = ctx.createRadialGradient(590, 140, 8, 590, 140, 86);
  moonG.addColorStop(0, "rgba(255,248,220,0.95)");
  moonG.addColorStop(0.38, "rgba(255,232,175,0.45)");
  moonG.addColorStop(1, "rgba(255,232,175,0)");
  ctx.fillStyle = moonG;
  ctx.beginPath(); ctx.arc(590, 140, 86, 0, Math.PI * 2); ctx.fill();

  // 4) 远近双层冰川雪山峰脊
  ctx.fillStyle = "#88accf";
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.lineTo(130, 420); ctx.lineTo(255, 505); ctx.lineTo(395, 375);
  ctx.lineTo(540, 490); ctx.lineTo(660, 405); ctx.lineTo(PHOTO_W, 530);
  ctx.lineTo(PHOTO_W, 740); ctx.lineTo(0, 740); ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#dceafa";
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.lineTo(190, 480); ctx.lineTo(335, 575); ctx.lineTo(485, 455);
  ctx.lineTo(640, 565); ctx.lineTo(PHOTO_W, 500);
  ctx.lineTo(PHOTO_W, PHOTO_H); ctx.lineTo(0, PHOTO_H); ctx.closePath();
  ctx.fill();

  // 5) 冰封蓝河与前景厚雪岸
  const iceG = ctx.createLinearGradient(0, 680, 0, PHOTO_H);
  iceG.addColorStop(0, "#1c4a75");
  iceG.addColorStop(0.5, "#2f6b9e");
  iceG.addColorStop(1, "#e6f2fc");
  ctx.fillStyle = iceG;
  ctx.fillRect(0, 690, PHOTO_W, PHOTO_H - 690);

  // 河岸雪坡
  ctx.fillStyle = "#eef6ff";
  ctx.beginPath();
  ctx.moveTo(0, 675);
  ctx.quadraticCurveTo(220, 635, 420, 705);
  ctx.quadraticCurveTo(590, 755, PHOTO_W, 695);
  ctx.lineTo(PHOTO_W, PHOTO_H); ctx.lineTo(0, PHOTO_H); ctx.closePath();
  ctx.fill();

  // 6) 温馨北欧雪夜木屋（暖琥珀金窗 + 红门花环 + 厚雪屋顶 + 门廊金光）
  const cx = 390, cy = 695;
  const warmAura = ctx.createRadialGradient(cx, cy - 30, 15, cx, cy - 30, 210);
  warmAura.addColorStop(0, "rgba(255,186,82,0.72)");
  warmAura.addColorStop(0.55, "rgba(255,136,54,0.22)");
  warmAura.addColorStop(1, "rgba(255,136,54,0)");
  ctx.fillStyle = warmAura;
  ctx.beginPath(); ctx.arc(cx, cy - 30, 210, 0, Math.PI * 2); ctx.fill();

  // 木屋墙体与烟囱
  ctx.fillStyle = "#6c4327";
  ctx.fillRect(cx - 108, cy - 96, 216, 108);
  ctx.fillStyle = "#7e685c";
  ctx.fillRect(cx + 52, cy - 186, 32, 74);
  // 双坡厚雪屋顶
  ctx.fillStyle = "#f7fbff";
  ctx.beginPath();
  ctx.moveTo(cx - 138, cy - 88);
  ctx.lineTo(cx, cy - 196);
  ctx.lineTo(cx + 138, cy - 88);
  ctx.lineTo(cx + 114, cy - 72);
  ctx.lineTo(cx, cy - 166);
  ctx.lineTo(cx - 114, cy - 72);
  ctx.closePath();
  ctx.fill();
  // 暖亮六格木窗与红色圣诞花环门
  ctx.fillStyle = "#ffd370";
  ctx.fillRect(cx - 82, cy - 72, 50, 44);
  ctx.fillRect(cx + 32, cy - 72, 50, 44);
  ctx.fillStyle = "#ffedaf";
  ctx.fillRect(cx - 22, cy - 144, 44, 34);
  ctx.fillStyle = "#a8242e";
  ctx.fillRect(cx - 20, cy - 74, 40, 82);
  ctx.strokeStyle = "#2b7a44";
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy - 42, 11, 0, Math.PI * 2); ctx.stroke();

  // 7) 两侧覆雪针叶圣诞松树与金色灯串
  const drawPine = (px, py, sc, withLights) => {
    ctx.fillStyle = "#1f593b";
    for (let t = 0; t < 4; t++) {
      const w = (74 - t * 13) * sc;
      const h = (68 - t * 6) * sc;
      const y = py - t * 38 * sc;
      ctx.beginPath();
      ctx.moveTo(px, y - h);
      ctx.lineTo(px + w, y);
      ctx.lineTo(px - w, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#eaf4ff";
      ctx.beginPath();
      ctx.moveTo(px, y - h);
      ctx.lineTo(px + w * 0.56, y - h * 0.42);
      ctx.lineTo(px - w * 0.56, y - h * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1f593b";
    }
    if (withLights) {
      const bulbCols = ["#ffd55e", "#ff5268", "#6ce4ff", "#ffe99e"];
      for (let b = 0; b < 14; b++) {
        ctx.fillStyle = bulbCols[b % bulbCols.length];
        const bx = px + Math.sin(b * 2.1) * (36 - b * 1.9) * sc;
        const by = py - (16 + b * 12) * sc;
        ctx.beginPath(); ctx.arc(bx, by, 4.5 * sc, 0, Math.PI * 2); ctx.fill();
      }
    }
  };
  drawPine(130, 745, 1.18, true);
  drawPine(645, 765, 1.24, true);
  drawPine(230, 725, 0.72, false);

  // 8) 底部暖金落日/雪地反光点缀
  const fgGlow = ctx.createLinearGradient(0, 790, 0, PHOTO_H);
  fgGlow.addColorStop(0, "rgba(255,204,116,0.28)");
  fgGlow.addColorStop(1, "rgba(210,232,252,0.55)");
  ctx.fillStyle = fgGlow;
  ctx.fillRect(0, 790, PHOTO_W, PHOTO_H - 790);

  return cvs;
}

// 居中裁切任意图片为 3:4 (768×1024) Canvas
function cropImageTo3x4Canvas(img) {
  const cvs = document.createElement("canvas");
  cvs.width = PHOTO_W;
  cvs.height = PHOTO_H;
  const ctx = cvs.getContext("2d");
  const targetRatio = PHOTO_W / PHOTO_H; // 0.75
  const iw = img.naturalWidth || img.width || PHOTO_W;
  const ih = img.naturalHeight || img.height || PHOTO_H;
  const srcRatio = iw / Math.max(1, ih);
  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (srcRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) * 0.5;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) * 0.5;
  }
  ctx.fillStyle = "#f5efe4";
  ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, PHOTO_W, PHOTO_H);
  return cvs;
}

// ── 2. 1024×1365 高清程序化明信片背面 Canvas + 强健中文逐字自动换行引擎 ────────
function renderPostcardBackCanvas(msgObj) {
  const W = 1024, H = 1365;
  const cvs = document.createElement("canvas");
  cvs.width = W;
  cvs.height = H;
  const ctx = cvs.getContext("2d");

  const salutation = (msgObj?.salutation || DEFAULT_MESSAGE.salutation).trim();
  const body = (msgObj?.body || DEFAULT_MESSAGE.body).trim();
  const signature = (msgObj?.signature || DEFAULT_MESSAGE.signature).trim();

  // 1) 温润米白水彩棉浆纸肌理
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0.0, "#fbf6ec");
  bg.addColorStop(0.5, "#f6efe1");
  bg.addColorStop(1.0, "#f0e6d4");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 细腻水彩棉浆纤维噪点（确定性 PRNG）
  const rand = mulberry32(8848);
  for (let i = 0; i < 4800; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const w = 1 + rand() * 3.2;
    const h = 0.8 + rand() * 1.6;
    ctx.fillStyle = rand() < 0.55 ? "rgba(176,152,118,0.085)" : "rgba(255,252,246,0.16)";
    ctx.fillRect(x, y, w, h);
  }
  // 边缘极轻微做旧暗角
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.36, W * 0.5, H * 0.5, H * 0.72);
  vig.addColorStop(0, "rgba(180,152,112,0)");
  vig.addColorStop(1, "rgba(148,118,82,0.13)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // 2) 极细暗金双层复古明信片边框线与四角饰花
  ctx.strokeStyle = "#b59150";
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 46, W - 92, H - 92);
  ctx.strokeStyle = "rgba(181,145,80,0.48)";
  ctx.lineWidth = 1.8;
  ctx.strokeRect(62, 62, W - 124, H - 124);

  // 左上角明信片英文/中文精致角标
  ctx.fillStyle = "#98743c";
  ctx.font = '600 24px Georgia, "Times New Roman", serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("POST CARD · WINTER MEMORY", 96, 100);
  ctx.fillStyle = "#b59150";
  ctx.fillRect(96, 138, 220, 2);

  // 3) 右上角精致复古齿孔雪花邮票
  const stX = W - 266, stY = 92, stW = 166, stH = 204;
  ctx.save();
  ctx.fillStyle = "#fbf7ef";
  ctx.shadowColor = "rgba(92,68,42,0.18)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillRect(stX, stY, stW, stH);
  ctx.restore();
  // 齿孔装饰边缘
  ctx.fillStyle = "#f4ecdc";
  for (let x = stX + 8; x < stX + stW; x += 16) {
    ctx.beginPath(); ctx.arc(x, stY, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, stY + stH, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  for (let y = stY + 8; y < stY + stH; y += 16) {
    ctx.beginPath(); ctx.arc(stX, y, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(stX + stW, y, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  // 邮票深蓝内芯与烫金六角雪花
  const stampG = ctx.createLinearGradient(stX + 14, stY + 14, stX + stW - 14, stY + stH - 14);
  stampG.addColorStop(0, "#1c3664");
  stampG.addColorStop(1, "#2f578c");
  ctx.fillStyle = stampG;
  ctx.fillRect(stX + 14, stY + 14, stW - 28, stH - 28);
  ctx.strokeStyle = "#f3d58c";
  ctx.lineWidth = 2.6;
  const scx = stX + stW * 0.5, scy = stY + stH * 0.44;
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.lineTo(scx + Math.cos(a) * 42, scy + Math.sin(a) * 42);
    ctx.stroke();
    const mx = scx + Math.cos(a) * 26, my = scy + Math.sin(a) * 26;
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(a + 0.65) * 12, my + Math.sin(a + 0.65) * 12);
    ctx.lineTo(mx, my);
    ctx.lineTo(mx + Math.cos(a - 0.65) * 12, my + Math.sin(a - 0.65) * 12);
    ctx.stroke();
  }
  ctx.fillStyle = "#f5dea0";
  ctx.font = '600 17px Georgia, serif';
  ctx.textAlign = "center";
  ctx.fillText("1624m · WINTER", scx, stY + stH - 42);

  // 4) 「初雪山谷 · FIRST SNOW VALLEY」复古冬日圆邮戳与波浪邮戳线
  ctx.save();
  ctx.translate(stX - 54, stY + 148);
  ctx.rotate(-0.22);
  ctx.strokeStyle = "rgba(138, 62, 52, 0.72)";
  ctx.fillStyle = "rgba(138, 62, 52, 0.78)";
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.stroke();
  ctx.font = '700 22px "STKaiti", "KaiTi", "Songti SC", "Microsoft YaHei", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("初雪山谷", 0, -14);
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText("FIRST SNOW VALLEY", 0, 12);
  ctx.font = '600 12px Georgia, serif';
  ctx.fillText("DEC · SOLSTICE", 0, 32);
  // 邮戳波浪线
  ctx.lineWidth = 2.0;
  for (let row = -1; row <= 1; row++) {
    ctx.beginPath();
    for (let x = 76; x <= 185; x += 6) {
      const y = row * 12 + Math.sin(x * 0.18) * 3.5;
      if (x === 76) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 5) 信笺淡金色横格底线（营造手写明信片书信温度）
  ctx.strokeStyle = "rgba(181,145,80,0.22)";
  ctx.lineWidth = 1.5;
  for (let ly = 445; ly <= 1080; ly += 78) {
    ctx.beginPath();
    ctx.moveTo(96, ly);
    ctx.lineTo(W - 96, ly);
    ctx.stroke();
  }

  // 6) 强健中文逐字自动换行排版引擎（支持中英混排、标点、手动 \n 换行、超长自动缩字号永不截断溢出）
  const fontStack = '"STKaiti", "KaiTi", "Kaiti SC", "PingFang SC", "Microsoft YaHei", Georgia, serif';
  const maxTextW = W - 196;
  const bodyTop = 408;
  const bodyMaxH = 685;

  function layoutParagraphs(text, fontSize, lineHeight) {
    ctx.font = `500 ${fontSize}px ${fontStack}`;
    const rawParas = String(text || "").replace(/\r\n/g, "\n").split("\n");
    const lines = [];
    for (let p = 0; p < rawParas.length; p++) {
      const para = rawParas[p];
      if (!para) {
        lines.push("");
        continue;
      }
      let cur = "";
      for (const ch of para) {
        const test = cur + ch;
        if (ctx.measureText(test).width > maxTextW && cur.length > 0) {
          lines.push(cur);
          cur = ch;
        } else {
          cur = test;
        }
      }
      if (cur.length > 0) lines.push(cur);
      if (p < rawParas.length - 1) lines.push("__PARA_GAP__");
    }
    const totalH = lines.reduce((acc, l) => acc + (l === "__PARA_GAP__" ? lineHeight * 0.42 : lineHeight), 0);
    return { lines, totalH, fontSize, lineHeight };
  }

  // 自适应字号选择（44px 向下平滑微调至最低 24px，确保完整容纳长寄语）
  let fitted = null;
  for (let fs = 44; fs >= 24; fs -= 2) {
    const lh = Math.round(fs * 1.72);
    const res = layoutParagraphs(body, fs, lh);
    fitted = res;
    if (res.totalH <= bodyMaxH) break;
  }

  // 绘制称呼
  ctx.fillStyle = "#3a291a";
  ctx.font = `700 44px ${fontStack}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(salutation, 96, 318);

  // 绘制正文（故事模式莉娜手写「雪还没停。」采用逐字微抖笔锋 + 铁胆棕墨微晕染 + 雪花邮戳）
  if (msgObj?._isStoryLinaHand) {
    // 复古雪花邮戳（右上角空白处）
    ctx.save();
    ctx.translate(W - 185, 255);
    ctx.rotate(-0.18);
    ctx.strokeStyle = "rgba(138, 66, 54, 0.52)";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(138, 66, 54, 0.62)";
    ctx.font = `700 18px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("12月24日", 0, -14);
    ctx.font = `600 16px ${fontStack}`;
    ctx.fillText("初雪山谷", 0, 14);
    ctx.restore();

    // 莉娜苍老发抖大字（逐字基线偏移 + 微倾角 + 铁胆墨晕）
    const chars = [..."雪还没停。"];
    const jitters = [
      { dy: -3, rot: -0.05, sc: 1.02 },
      { dy:  5, rot:  0.04, sc: 0.98 },
      { dy: -2, rot: -0.06, sc: 1.04 },
      { dy:  6, rot:  0.05, sc: 0.96 },
      { dy:  8, rot:  0.02, sc: 0.90 },
    ];
    let hx = 112;
    const hy = bodyTop + 72;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let i = 0; i < chars.length; i++) {
      const jt = jitters[i % jitters.length];
      ctx.save();
      ctx.translate(hx, hy + jt.dy);
      ctx.rotate(jt.rot);
      ctx.scale(jt.sc, jt.sc);
      ctx.font = `700 94px "KaiTi", "STKaiti", "FangSong", "Songti SC", Georgia, serif`;
      // 柔和铁胆墨晕层
      ctx.fillStyle = "rgba(74, 48, 30, 0.22)";
      ctx.fillText(chars[i], 2, 2);
      ctx.fillText(chars[i], -1, 1);
      // 主笔锋（略微发抖的重墨）
      ctx.fillStyle = "#342215";
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
      hx += i === 3 ? 104 : 112;
    }
    // 淡淡墨渍小点
    ctx.fillStyle = "rgba(62, 42, 26, 0.28)";
    ctx.beginPath();
    ctx.arc(548, hy + 46, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // 轻柔手写批注小字
    ctx.fillStyle = "rgba(104, 78, 52, 0.72)";
    ctx.font = `italic 500 26px ${fontStack}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("（字写得很大，很慢，笔锋微微发抖。）", 104, hy + 96);
  } else {
    ctx.fillStyle = "#463322";
    ctx.font = `500 ${fitted.fontSize}px ${fontStack}`;
    let curY = bodyTop;
    for (const line of fitted.lines) {
      if (line === "__PARA_GAP__") {
        curY += fitted.lineHeight * 0.42;
        continue;
      }
      if (curY + fitted.fontSize <= bodyTop + bodyMaxH + 24) {
        ctx.fillText(line, 96, curY);
      }
      curY += fitted.lineHeight;
    }
  }

  // 绘制右下角落款与雪花分隔小饰符
  ctx.fillStyle = "#6c4e31";
  ctx.font = `700 38px ${fontStack}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(`—— ${signature}`, W - 102, H - 116);

  if (msgObj?._eliasReply) {
    ctx.save();
    ctx.fillStyle = "#2b426b";
    ctx.font = 'italic 600 42px Georgia, "Times New Roman", serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(msgObj._eliasReply, W - 102, H - 178);
    ctx.restore();
  }

  ctx.fillStyle = "rgba(181,145,80,0.72)";
  ctx.font = '500 20px Georgia, serif';
  ctx.textAlign = "left";
  ctx.fillText("❄  Shredded-Photo Tree Memory", 96, H - 116);

  return cvs;
}

// ── 3. 3×2 细分微薄曲面纸片几何体（卷曲/微扭转在顶点着色器按 uAssembleBlend 动态驱动）──
function createFoldedLeafGeometry() {
  const geo = new THREE.PlaneGeometry(LEAF_BASE_W, LEAF_BASE_H, 3, 2);
  geo.computeVertexNormals();
  return geo;
}

// ── 4. 雕塑感微缩枝干（1 主干 + 12 扭转次级枝杈，mergeGeometries 合批为 1 Draw Call）──
function createSculpturalTrunkMesh(barkMat) {
  const geos = [];
  const addTaperedBranch = (pts, r0, r1, segs = 14, radSegs = 7) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const frames = curve.computeFrenetFrames(segs, false);
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const vPos = new THREE.Vector3();
    const vNor = new THREE.Vector3();

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPointAt(t);
      const r = r0 + (r1 - r0) * Math.pow(t, 0.85);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      for (let j = 0; j <= radSegs; j++) {
        const u = j / radSegs;
        const a = u * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        vNor.set(
          N.x * ca + B.x * sa,
          N.y * ca + B.y * sa,
          N.z * ca + B.z * sa,
        ).normalize();
        vPos.copy(p).addScaledVector(vNor, r);
        positions.push(vPos.x, vPos.y, vPos.z);
        normals.push(vNor.x, vNor.y, vNor.z);
        uvs.push(u * 2, t * 4);
      }
    }
    const stride = radSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + j + 1;
        const d = i * stride + j + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    geos.push(g);
  };

  // 自然微曲盆景感主干（从底座顶部 y = 0.024 伸展至 0.215）
  addTaperedBranch(
    [[0, 0.020, 0], [0.004, 0.068, 0.002], [-0.005, 0.125, -0.003], [0.003, 0.185, 0.002], [0.0, 0.228, 0]],
    0.0155, 0.0032, 18, 9,
  );
  // 4 根优雅微露的根盘抓地根系
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.35;
    addTaperedBranch(
      [
        [Math.cos(a) * 0.007, 0.038, Math.sin(a) * 0.007],
        [Math.cos(a) * 0.022, 0.027, Math.sin(a) * 0.022],
        [Math.cos(a) * 0.036, 0.023, Math.sin(a) * 0.036],
      ],
      0.0062, 0.0020, 6, 6,
    );
  }
  // 12 条多层放射状优雅弯曲枝杈，撑起饱满蓬松的盆景树冠轮廓
  const branchSpecs = [
    { y0: 0.112, ang: 0.2,  len: 0.088, rise: 0.056 },
    { y0: 0.118, ang: 1.5,  len: 0.086, rise: 0.052 },
    { y0: 0.122, ang: 2.75, len: 0.090, rise: 0.058 },
    { y0: 0.126, ang: 4.05, len: 0.084, rise: 0.050 },
    { y0: 0.132, ang: 5.35, len: 0.082, rise: 0.055 },
    { y0: 0.155, ang: 0.85, len: 0.074, rise: 0.064 },
    { y0: 0.160, ang: 2.15, len: 0.072, rise: 0.068 },
    { y0: 0.166, ang: 3.45, len: 0.070, rise: 0.062 },
    { y0: 0.172, ang: 4.75, len: 0.072, rise: 0.066 },
    { y0: 0.192, ang: 0.45, len: 0.052, rise: 0.058 },
    { y0: 0.198, ang: 2.55, len: 0.048, rise: 0.062 },
    { y0: 0.204, ang: 4.65, len: 0.046, rise: 0.056 },
  ];
  const tips = [];
  for (let i = 0; i < branchSpecs.length; i++) {
    const b = branchSpecs[i];
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    const twist = (i % 2 === 0 ? 1 : -1) * 0.012;
    const p1 = [ca * b.len * 0.45 - sa * twist, b.y0 + b.rise * 0.42, sa * b.len * 0.45 + ca * twist];
    const p2 = [ca * b.len, b.y0 + b.rise, sa * b.len];
    addTaperedBranch([[0, b.y0, 0], p1, p2], 0.0054, 0.0015, 9, 6);
    tips.push(p2);

    // 加密末梢细枝分支（每条主枝分出 2 条优雅纤细末梢，共 +24 根细枝，仍合并为 1 Draw Call）
    for (const side of [-1, 1]) {
      const subAng = b.ang + side * (0.48 + (i % 3) * 0.08);
      const sca = Math.cos(subAng), ssa = Math.sin(subAng);
      const startMix = side < 0 ? 0.52 : 0.70;
      const sx = p1[0] + (p2[0] - p1[0]) * (startMix - 0.3);
      const sy = p1[1] + (p2[1] - p1[1]) * (startMix - 0.3);
      const sz = p1[2] + (p2[2] - p1[2]) * (startMix - 0.3);
      const subLen = b.len * (side < 0 ? 0.44 : 0.38);
      const subRise = b.rise * (side < 0 ? 0.36 : 0.46);
      const mp = [sx + sca * subLen * 0.52, sy + subRise * 0.55, sz + ssa * subLen * 0.52];
      const ep = [sx + sca * subLen, sy + subRise, sz + ssa * subLen];
      addTaperedBranch([[sx, sy, sz], mp, ep], 0.0021, 0.00072, 5, 5);
      tips.push(ep);
    }
  }

  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, barkMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.noBatch = true;
  return { mesh, tips };
}

// ── 5. 碎纸叶自定义 Instanced 着色器（动态卷曲 + 撕纸纤维边缘 + 奶油白切口高光 + Canopy AO + 壁炉暖光背透）──
const LEAF_VERT = /* glsl */ `
  attribute vec4 aTileUV;
  attribute vec3 aLeafTint;
  attribute float aCanopyAO;
  attribute vec4 aLeafSeed;
  uniform float uAssembleBlend;
  varying vec2 vUv;
  varying vec4 vTileUV;
  varying vec3 vLeafTint;
  varying float vCanopyAO;
  varying vec4 vLeafSeed;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vTileUV = aTileUV;
    vLeafTint = aLeafTint;
    vCanopyAO = aCanopyAO;
    vLeafSeed = aLeafSeed;

    // 挂树/飞舞态 (uAssembleBlend=0) 施加自然卷曲 Curl 与微扭转 Twist；拼合明信片 (uAssembleBlend->1) 平滑归零严丝合缝
    float curlK = 1.0 - clamp(uAssembleBlend, 0.0, 1.0);
    vec3 lp = position;
    vec3 ln = normal;
    if (curlK > 0.001) {
      float nx = (uv.x - 0.5) * 2.0; // [-1, 1]
      float ny = (uv.y - 0.5) * 2.0; // [-1, 1]
      float curlX = aLeafSeed.x * 0.00135 * curlK;
      float curlY = aLeafSeed.w * 0.00165 * curlK;
      float dz = curlX * (nx * nx - 0.34) + curlY * (ny * ny - 0.30) + sin(ny * 2.6 + aLeafSeed.z) * 0.00028 * curlK;
      lp.z += dz;

      // 沿纸片纵轴轻微扭转
      float twAng = ny * aLeafSeed.y * 0.42 * curlK;
      float ct = cos(twAng), st = sin(twAng);
      vec2 rxz = mat2(ct, -st, st, ct) * vec2(lp.x, lp.z);
      lp.x = rxz.x;
      lp.z = rxz.y;

      // 解析局部曲面法线偏移，让壁炉与窗光勾勒真实纸片弯曲高光
      float dZdx = (2.0 * curlX * nx) / 0.00310;
      float dZdy = (2.0 * curlY * ny) / 0.00430;
      vec3 bentN = normalize(vec3(-dZdx, -dZdy, 1.0));
      vec2 nxz = mat2(ct, -st, st, ct) * vec2(bentN.x, bentN.z);
      ln = normalize(vec3(nxz.x, bentN.y, nxz.y));
    }

    vec4 instPos = instanceMatrix * vec4(lp, 1.0);
    vec4 wp = modelMatrix * instPos;
    vWorldPos = wp.xyz;
    mat3 instMat3 = mat3(instanceMatrix);
    vWorldNormal = normalize(mat3(modelMatrix) * (instMat3 * ln));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LEAF_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uPhotoTex;
  uniform float uOpacity;
  uniform float uGlow;
  uniform float uAssembleBlend;
  varying vec2 vUv;
  varying vec4 vTileUV;
  varying vec3 vLeafTint;
  varying float vCanopyAO;
  varying vec4 vLeafSeed;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    if (uOpacity < 0.01) discard;
    float blend = clamp(uAssembleBlend, 0.0, 1.0);
    float tearK = 1.0 - blend;

    // 1) 细微不规则撕纸边缘裁剪（拼合明信片时平滑归零为严丝合缝矩形瓦片）
    float edgeHighlight = 0.0;
    if (tearK > 0.01) {
      float s = vLeafSeed.z * 17.3;
      float jL = (vnoise(vec2(vUv.y * 9.5 + s, 1.3)) * 0.65 + vnoise(vec2(vUv.y * 23.0 - s, 4.1)) * 0.35);
      float jR = (vnoise(vec2(vUv.y * 9.5 + s + 5.7, 2.7)) * 0.65 + vnoise(vec2(vUv.y * 23.0 + s, 6.3)) * 0.35);
      float jB = (vnoise(vec2(vUv.x * 8.5 + s, 3.1)) * 0.65 + vnoise(vec2(vUv.x * 20.0 - s, 7.9)) * 0.35);
      float jT = (vnoise(vec2(vUv.x * 8.5 + s + 3.9, 5.2)) * 0.65 + vnoise(vec2(vUv.x * 20.0 + s, 9.4)) * 0.35);
      float insetAmp = 0.085 * tearK;
      float dL = vUv.x - jL * insetAmp;
      float dR = (1.0 - vUv.x) - jR * insetAmp;
      float dB = vUv.y - jB * insetAmp;
      float dT = (1.0 - vUv.y) - jT * insetAmp;
      float edgeDist = min(min(dL, dR), min(dB, dT));
      if (edgeDist < 0.0) discard;
      // 极细奶油白纸切口高光（模拟撕纸微绒纤维切边）
      edgeHighlight = (1.0 - smoothstep(0.0, 0.068, edgeDist)) * tearK;
    }

    vec2 pUv = clamp(vTileUV.xy + vUv * vTileUV.zw, vec2(0.001), vec2(0.999));
    // ShaderMaterial 手动将 sRGB 贴图严格解码至 Linear HDR 空间，并做轻度色度提纯
    vec3 rawPhoto = texture2D(uPhotoTex, pUv).rgb;
    vec3 photoLin = pow(max(rawPhoto, vec3(1e-4)), vec3(2.2));
    float luma = dot(photoLin, vec3(0.2126, 0.7152, 0.0722));
    vec3 photoCol = max(mix(vec3(luma), photoLin, 1.18), vec3(0.0));

    // 2) 高频棉浆纸纤维法线与背面温润奶油白棉浆背纸
    vec2 fiberCoord = vUv * vec2(34.0, 44.0) + vTileUV.xy * 110.0;
    float f0 = vnoise(fiberCoord);
    float fX = vnoise(fiberCoord + vec2(0.75, 0.0)) - f0;
    float fY = vnoise(fiberCoord + vec2(0.0, 0.75)) - f0;
    vec3 backPaper = vec3(0.78, 0.70, 0.57) * (0.93 + 0.11 * f0);

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    // 叠加高频棉浆纸纤维微法线起伏（拼合明信片时平滑减弱保持清晰）
    N = normalize(N + vec3(fX, fY, 0.0) * (0.28 * tearK));

    // 3) 融合壁炉暖琥珀主光 + 窗外冷蓝补光 + 树冠内芯立体 Canopy AO + 暖色半透明背光透射
    vec3 warmDir = normalize(vec3(-0.45, 0.68, 0.58));
    vec3 coolDir = normalize(vec3(0.65, 0.52, -0.55));
    float ndlWarm = max(dot(N, warmDir), 0.0);
    float ndlCool = max(dot(N, coolDir), 0.0);
    float canopyAO = mix(vCanopyAO, 1.0, blend);

    vec3 treeLight = (vec3(0.22, 0.18, 0.16) + vec3(1.02, 0.80, 0.58) * ndlWarm * 0.94 + vec3(0.26, 0.38, 0.58) * ndlCool * 0.34) * canopyAO;
    vec3 flatLight = vec3(0.98, 0.96, 0.93);
    vec3 lit = mix(treeLight, flatLight, blend);

    vec3 baseCol = gl_FrontFacing ? (photoCol * mix(vLeafTint, vec3(1.0), blend)) : backPaper;
    // 奶油白纸张纤维切口高光
    baseCol = mix(baseCol, vec3(0.95, 0.89, 0.78), edgeHighlight * 0.58);
    vec3 col = baseCol * lit;

    // 面向壁炉光源的暖色半透明纸张背光透射（Subsurface Backlit Translucency）
    if (tearK > 0.01) {
      vec3 V = normalize(cameraPosition - vWorldPos);
      float backView = pow(max(dot(-V, warmDir), 0.0), 2.4);
      float backFace = max(dot(-N, warmDir), 0.0);
      float sss = (backView * 0.42 + backFace * 0.24) * (0.55 + 0.45 * canopyAO) * tearK;
      vec3 transTint = mix(photoCol, vec3(0.92, 0.76, 0.56), gl_FrontFacing ? 0.22 : 0.65);
      col += transTint * vec3(1.18, 0.72, 0.38) * sss;
      // 极细撕纸边缘迎光微亮
      col += vec3(1.0, 0.88, 0.70) * edgeHighlight * (0.14 + 0.18 * ndlWarm) * canopyAO;
    }

    // 凝滞蓄力期的柔和暖金微光晕
    col += vec3(1.05, 0.76, 0.38) * uGlow * 0.32;
    gl_FragColor = vec4(col, uOpacity);
  }
`;

// ── 6. 照片滑入碎纸槽裁剪着色器 ──────────────────────────────────────────────
const SHRED_SHEET_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHRED_SHEET_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uPhotoTex;
  uniform float uClipV;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    if (vUv.y < uClipV || uOpacity < 0.01) discard;
    vec3 col = pow(max(texture2D(uPhotoTex, vUv).rgb, vec3(1e-4)), vec3(2.2));
    float edgeGlow = exp(-pow((vUv.y - uClipV) * 26.0, 2.0)) * 0.45;
    vec3 outCol = col * vec3(0.96, 0.92, 0.86) + vec3(1.1, 0.84, 0.45) * edgeGlow;
    gl_FragColor = vec4(outCol, uOpacity);
  }
`;

export function createShreddedPhotoTree({ materials, textures, audio, onStateChange, onToast }) {
  const root = group("shredded-photo-tree");
  root.userData.dynamic = true;
  root.userData.noBatch = true;

  // ── 1) 胡桃木车削圆角底座 + 迷你拉丝黄铜碎纸槽 ───────────────────────────
  const walnutMat = materials.darkOak.clone();
  walnutMat.color.setHex(0x4b2f1d);
  walnutMat.roughness = 0.44;
  walnutMat.metalness = 0.04;

  const baseMesh = lathe(
    [
      [0.068, 0.000],
      [0.070, 0.006],
      [0.065, 0.018],
      [0.058, 0.025],
      [0.052, 0.026],
      [0.000, 0.026],
    ],
    walnutMat,
    32,
  );
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // 底部细腻接触暗影（贴合桌面）
  const baseShadow = contactShadowDecal(0.165, 0.165, materials.contactShadow, 0, 0, 0.0012, 0.68);
  root.add(baseShadow);

  // 底座前沿迷你拉丝黄铜碎纸槽饰条（面向正面 +Z，清晰可见亮金倒角唇边与深色投纸缝）
  const slotGroup = group("brass-shred-slot");
  slotGroup.position.set(0, 0.017, 0.056);
  const brassSlotMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6be68,
    emissive: 0x3b2608,
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.90,
    clearcoat: 0.45,
  });
  slotGroup.add(bevelBox(0.098, 0.016, 0.022, 0.0028, brassSlotMat, 0, 0, 0));
  // 槽口深色投入口缝隙
  const slotGapMat = new THREE.MeshStandardMaterial({ color: 0x0e0906, roughness: 0.94 });
  slotGroup.add(bevelBox(0.082, 0.0045, 0.006, 0.0008, slotGapMat, 0, 0.0082, 0.001, { cast: false }));
  root.add(slotGroup);

  // ── 2) 雕塑感沉稳深棕胡桃木微缩枝干（1 Draw Call 合批）───────────────────
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x2b180e,
    roughness: 0.82,
    metalness: 0.04,
    normalMap: materials.timberBeam?.normalMap || null,
    normalScale: new THREE.Vector2(1.15, 1.15),
  });
  const trunkBuilt = createSculpturalTrunkMesh(barkMat);
  const trunkMesh = trunkBuilt.mesh;
  root.add(trunkMesh);

  // ── 3) 加载持久化 / 默认照片与背面寄语（故事模式未自定义时展示莉娜大字「雪还没停。」；真相后浮现 Elias 署名，绝不覆盖玩家自写留言）──
  let hasCustomUserMessage = false;
  function getDefaultBackMessage() {
    const st = typeof window !== "undefined" ? window.__story?.getState?.() : null;
    if (st && st.enabled) {
      const isTruth = st.phase === "truth" || st.phase === "ending";
      return {
        salutation: "埃利亚斯：",
        body: "雪还没停。\n\n（字写得很大，很慢，笔锋微微发抖。）",
        signature: "莉娜",
        _isStoryLinaHand: true,
        _eliasReply: isTruth ? "Elias · 我看见了" : "",
      };
    }
    return { ...DEFAULT_MESSAGE };
  }
  let messageData = getDefaultBackMessage();
  try {
    const rawMsg = window.localStorage?.getItem(STORAGE_MSG_KEY);
    if (rawMsg) {
      const parsed = JSON.parse(rawMsg);
      if (parsed && typeof parsed === "object") {
        hasCustomUserMessage = true;
        messageData = {
          salutation: typeof parsed.salutation === "string" && parsed.salutation.trim() ? parsed.salutation : DEFAULT_MESSAGE.salutation,
          body: typeof parsed.body === "string" && parsed.body.trim() ? parsed.body : DEFAULT_MESSAGE.body,
          signature: typeof parsed.signature === "string" && parsed.signature.trim() ? parsed.signature : DEFAULT_MESSAGE.signature,
        };
      }
    }
  } catch (_) {}

  let photoTex = new THREE.CanvasTexture(createDefaultPhotoCanvas());
  photoTex.colorSpace = THREE.SRGBColorSpace;
  photoTex.anisotropy = 4;
  photoTex.needsUpdate = true;

  let backTex = new THREE.CanvasTexture(renderPostcardBackCanvas(messageData));
  backTex.colorSpace = THREE.SRGBColorSpace;
  backTex.anisotropy = 4;
  backTex.needsUpdate = true;

  if (typeof window !== "undefined" && window.__story?.subscribe) {
    window.__story.subscribe(() => {
      if (hasCustomUserMessage) return;
      const nextDef = getDefaultBackMessage();
      if (nextDef.body === messageData.body && nextDef._eliasReply === messageData._eliasReply) return;
      messageData = nextDef;
      const newBack = new THREE.CanvasTexture(renderPostcardBackCanvas(messageData));
      newBack.colorSpace = THREE.SRGBColorSpace;
      newBack.anisotropy = 4;
      newBack.needsUpdate = true;
      const oldBack = backTex;
      backTex = newBack;
      if (typeof backMat !== "undefined" && backMat) {
        backMat.map = backTex;
        backMat.needsUpdate = true;
      }
      if (oldBack && oldBack !== backTex) oldBack.dispose();
    });
  }

  // ── 4) 3072 + 96 片微缩照片碎纸 InstancedMesh（1 Draw Call）──────────────────
  const leafGeo = createFoldedLeafGeometry();
  const aTileUV = new Float32Array(TOTAL_INSTANCES * 4);
  const aLeafTint = new Float32Array(TOTAL_INSTANCES * 3);
  const aCanopyAO = new Float32Array(TOTAL_INSTANCES);
  const aLeafSeed = new Float32Array(TOTAL_INSTANCES * 4);

  const du = 1 / COLS;
  const dv = 1 / ROWS;
  const rand = mulberry32(202612);

  // 全部 3072 片树叶 + 96 片底座落叶的预分配类型化数组（Zero Per-Frame GC）
  const restPos = new Float32Array(TOTAL_INSTANCES * 3);
  const restRot = new Float32Array(TOTAL_INSTANCES * 3);
  const restScale = new Float32Array(TOTAL_INSTANCES);
  const curPos = new Float32Array(TOTAL_INSTANCES * 3);
  const curRot = new Float32Array(TOTAL_INSTANCES * 3);
  const vel = new Float32Array(TOTAL_INSTANCES * 3);
  const angVel = new Float32Array(TOTAL_INSTANCES * 3);
  const leafState = new Uint8Array(TOTAL_INSTANCES); // 0=枝头, 1=空中飘落, 2=落地停驻
  const leafPhase = new Float32Array(TOTAL_INSTANCES);
  const leafCenterDist = new Float32Array(LEAF_COUNT); // 离照片中心归一化距离（用于错峰弧线归位）

  // REASSEMBLING / SHREDDING 起止位姿快照
  const startPos = new Float32Array(LEAF_COUNT * 3);
  const startQuat = new Float32Array(LEAF_COUNT * 4);
  const endPos = new Float32Array(LEAF_COUNT * 3);
  const ctrlPos = new Float32Array(LEAF_COUNT * 3);

  // 为 3072 片微碎纸生成轻盈繁密的蓬松盆景树冠 restPos 与内芯明暗层次 aCanopyAO
  const tips = trunkBuilt.tips;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const idx = row * COLS + col;
      const i4 = idx * 4;
      const i3 = idx * 3;
      const u0 = col * du;
      const v0 = row * dv; // v0=0 照片底 -> v0=1 照片顶
      aTileUV[i4]     = u0;
      aTileUV[i4 + 1] = v0;
      aTileUV[i4 + 2] = du;
      aTileUV[i4 + 3] = dv;

      const tint = 0.93 + rand() * 0.13;
      aLeafTint[i3]     = tint;
      aLeafTint[i3 + 1] = tint;
      aLeafTint[i3 + 2] = tint;

      // 每片独立卷曲、微扭转与撕纸边缘种子
      aLeafSeed[i4]     = (rand() < 0.5 ? -1 : 1) * (0.45 + rand() * 0.75); // curlX
      aLeafSeed[i4 + 1] = (rand() - 0.5) * 1.8;                              // twist
      aLeafSeed[i4 + 2] = rand() * 10.0;                                     // tearSeed
      aLeafSeed[i4 + 3] = (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.70); // curlY

      // 映射到轻盈饱满的蓬松盆景树冠（总高 0.138m ~ 0.348m，半径 ~0.114m）
      const hNorm = Math.max(0, Math.min(1, v0 + (rand() - 0.5) * 0.16));
      const angBase = (u0 - 0.5) * Math.PI * 2 + (rand() - 0.5) * 0.62;
      const crownProfile = Math.sin(Math.pow(hNorm, 0.78) * Math.PI * 0.92 + 0.16);
      const radialFrac = Math.pow(rand(), 0.48); // 0=内芯, 1=外缘
      const shellR = (0.28 + 0.72 * radialFrac) * (0.030 + 0.088 * crownProfile);
      // 柔和吸附向 36 处主/细枝梢形成空气感枝叶簇
      const tip = tips[(col * 5 + row * 11) % tips.length];
      const cx = Math.cos(angBase) * shellR;
      const cy = 0.150 + hNorm * 0.188 + (rand() - 0.5) * 0.017;
      const cz = Math.sin(angBase) * shellR;
      const clusterMix = 0.28;
      const rx = cx * (1 - clusterMix) + (tip[0] + (rand() - 0.5) * 0.034) * clusterMix;
      const ry = Math.max(0.130, cy * (1 - clusterMix) + (tip[1] + (rand() - 0.5) * 0.030) * clusterMix);
      const rz = cz * (1 - clusterMix) + (tip[2] + (rand() - 0.5) * 0.034) * clusterMix;
      restPos[i3]     = rx;
      restPos[i3 + 1] = ry;
      restPos[i3 + 2] = rz;

      // 树冠立体明暗层次（Canopy AO）：内芯压暗 0.62~0.80，外缘受光纸叶 0.90~1.06 明亮饱满
      const distCore = Math.hypot(rx / 0.105, (ry - 0.235) / 0.095, rz / 0.105);
      const aoT = Math.max(0, Math.min(1, distCore * 0.72 + hNorm * 0.28));
      aCanopyAO[idx] = 0.62 + aoT * 0.44;

      restRot[i3]     = (rand() - 0.5) * 1.5;
      restRot[i3 + 1] = angBase + (rand() - 0.5) * 1.3;
      restRot[i3 + 2] = (rand() - 0.5) * 1.3;
      restScale[idx]  = 0.80 + rand() * 0.34;

      curPos[i3]     = restPos[i3];
      curPos[i3 + 1] = restPos[i3 + 1];
      curPos[i3 + 2] = restPos[i3 + 2];
      curRot[i3]     = restRot[i3];
      curRot[i3 + 1] = restRot[i3 + 1];
      curRot[i3 + 2] = restRot[i3 + 2];
      leafState[idx] = 0;
      leafPhase[idx] = rand() * Math.PI * 2;

      const dnx = (col + 0.5) / COLS - 0.5;
      const dny = (row + 0.5) / ROWS - 0.5;
      leafCenterDist[idx] = Math.min(1, Math.hypot(dnx, dny) / 0.72);
    }
  }

  // 后 96 片：底座四周撒落的更精致细小的同色碎纸屑（落在底座沿与桌面上）
  for (let k = 0; k < GROUND_LEAVES; k++) {
    const idx = LEAF_COUNT + k;
    const i4 = idx * 4;
    const i3 = idx * 3;
    const sc = (k * 11) % COLS;
    const sr = (k * 17) % ROWS;
    aTileUV[i4]     = sc * du;
    aTileUV[i4 + 1] = sr * dv;
    aTileUV[i4 + 2] = du;
    aTileUV[i4 + 3] = dv;
    aLeafTint[i3] = aLeafTint[i3 + 1] = aLeafTint[i3 + 2] = 0.94;
    aCanopyAO[idx] = 0.84 + rand() * 0.14;
    aLeafSeed[i4]     = (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.45);
    aLeafSeed[i4 + 1] = (rand() - 0.5) * 0.9;
    aLeafSeed[i4 + 2] = rand() * 10.0;
    aLeafSeed[i4 + 3] = (rand() < 0.5 ? -1 : 1) * (0.20 + rand() * 0.40);

    const a = (k / GROUND_LEAVES) * Math.PI * 2 + (rand() - 0.5) * 0.32;
    const onPlinth = k % 5 === 0;
    const r = onPlinth ? (0.028 + rand() * 0.026) : (0.064 + rand() * 0.056);
    restPos[i3]     = Math.cos(a) * r;
    restPos[i3 + 1] = onPlinth ? (0.0272 + rand() * 0.0014) : (0.0022 + rand() * 0.0024);
    restPos[i3 + 2] = Math.sin(a) * r;
    restRot[i3]     = -Math.PI * 0.5 + (rand() - 0.5) * 0.14;
    restRot[i3 + 1] = rand() * Math.PI * 2;
    restRot[i3 + 2] = (rand() - 0.5) * 0.16;
    restScale[idx]  = 0.58 + rand() * 0.36;

    curPos[i3]     = restPos[i3];
    curPos[i3 + 1] = restPos[i3 + 1];
    curPos[i3 + 2] = restPos[i3 + 2];
    curRot[i3]     = restRot[i3];
    curRot[i3 + 1] = restRot[i3 + 1];
    curRot[i3 + 2] = restRot[i3 + 2];
    leafState[idx] = 2;
    leafPhase[idx] = rand() * Math.PI * 2;
  }

  leafGeo.setAttribute("aTileUV", new THREE.InstancedBufferAttribute(aTileUV, 4));
  leafGeo.setAttribute("aLeafTint", new THREE.InstancedBufferAttribute(aLeafTint, 3));
  leafGeo.setAttribute("aCanopyAO", new THREE.InstancedBufferAttribute(aCanopyAO, 1));
  leafGeo.setAttribute("aLeafSeed", new THREE.InstancedBufferAttribute(aLeafSeed, 4));

  const leafMat = new THREE.ShaderMaterial({
    uniforms: {
      uPhotoTex:      { value: photoTex },
      uOpacity:       { value: 1.0 },
      uGlow:          { value: 0.0 },
      uAssembleBlend: { value: 0.0 },
    },
    vertexShader: LEAF_VERT,
    fragmentShader: LEAF_FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
  });

  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, TOTAL_INSTANCES);
  leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leafMesh.frustumCulled = false;
  leafMesh.castShadow = false;
  leafMesh.receiveShadow = false;
  leafMesh.userData.noBatch = true;
  root.add(leafMesh);

  // ── 5) 照片滑入碎纸槽动画片（SHREDDING_BUILD 专用）──────────────────────────
  const shredSheetMat = new THREE.ShaderMaterial({
    uniforms: {
      uPhotoTex: { value: photoTex },
      uClipV:    { value: 0.0 },
      uOpacity:  { value: 0.0 },
    },
    vertexShader: SHRED_SHEET_VERT,
    fragmentShader: SHRED_SHEET_FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const shredSheetMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.076, 0.101), shredSheetMat);
  shredSheetMesh.position.set(0, 0.072, 0.051);
  shredSheetMesh.visible = false;
  shredSheetMesh.renderOrder = 8;
  shredSheetMesh.userData.noBatch = true;
  root.add(shredSheetMesh);

  // ── 6) 无接缝高清 3D 实体明信片（POSTCARD_VIEW 专用，带 4% 奶油白留边与正反两面）──
  const postcardGroup = group("shred-postcard-3d");
  // 初始置于正高度 y=0.22 防止任何包围盒采样把底座误拉高浮空
  postcardGroup.position.set(0, 0.22, 0.24);
  postcardGroup.visible = false;
  postcardGroup.userData.noBatch = true;

  const cardInner = group("shred-postcard-inner");
  const borderPadX = CARD_W * 0.04;
  const borderPadY = CARD_H * 0.04;
  const totalCardW = CARD_W + borderPadX * 2;
  const totalCardH = CARD_H + borderPadY * 2;
  const cardThick = 0.0026;

  // 卡片奶油白纸边主体
  const cardPaperMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f1e4,
    roughness: 0.72,
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.55,
    transparent: true,
    opacity: 0.0,
  });
  const cardBodyMesh = bevelBox(totalCardW, totalCardH, cardThick, 0.0012, cardPaperMat, 0, 0, 0, { cast: false, receive: false });
  cardInner.add(cardBodyMesh);

  // 正面无接缝高清照片面
  const frontMat = new THREE.MeshPhysicalMaterial({
    map: photoTex,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
    transparent: true,
    opacity: 0.0,
  });
  const frontMesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), frontMat);
  frontMesh.position.z = cardThick * 0.5 + 0.0005;
  frontMesh.renderOrder = 10;
  cardInner.add(frontMesh);

  // 背面 1024×1365 高清复古邮戳手写寄语面
  const backMat = new THREE.MeshPhysicalMaterial({
    map: backTex,
    roughness: 0.78,
    metalness: 0.02,
    clearcoat: 0.08,
    clearcoatRoughness: 0.65,
    transparent: true,
    opacity: 0.0,
  });
  const backMesh = new THREE.Mesh(new THREE.PlaneGeometry(totalCardW - 0.002, totalCardH - 0.002), backMat);
  backMesh.position.z = -cardThick * 0.5 - 0.0005;
  backMesh.rotation.y = Math.PI;
  backMesh.renderOrder = 10;
  cardInner.add(backMesh);

  postcardGroup.add(cardInner);
  root.add(postcardGroup);

  // 隐形交互命中体（供木屋漫游准星瞄准点击进入特写）
  const hitCyl = cylinder(0.115, 0.075, 0.36, new THREE.MeshBasicMaterial({ visible: false }), 0, 0.18, 0, 12, { cast: false, receive: false });
  hitCyl.userData.noBatch = true;
  root.add(hitCyl);
  setInteractive(root, "shredded-photo-tree");

  // ── 7) 零 GC 预分配复用临时矩阵/向量/四元数 ────────────────────────────────
  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _scl = new THREE.Vector3();
  const _eul = new THREE.Euler();
  const _qA = new THREE.Quaternion();
  const _qB = new THREE.Quaternion();
  const _qTmp = new THREE.Quaternion();
  const _invRoot = new THREE.Matrix4();
  const _camLocal = new THREE.Vector3();
  const _camFwdLocal = new THREE.Vector3();
  const _camRightLocal = new THREE.Vector3();
  const _camUpLocal = new THREE.Vector3();
  const _planeN = new THREE.Vector3();
  const _planePt = new THREE.Vector3();
  const _ray = new THREE.Ray();
  const _rayDir = new THREE.Vector3();
  const _hitPrev = new THREE.Vector3();
  const _hitCur = new THREE.Vector3();
  const _segAB = new THREE.Vector3();
  const _segAP = new THREE.Vector3();
  const _closest = new THREE.Vector3();
  const _cardOriginLocal = new THREE.Vector3();
  const _cardRightLocal = new THREE.Vector3();
  const _cardUpLocal = new THREE.Vector3();
  const _cardQuatLocal = new THREE.Quaternion();
  const _cardMat = new THREE.Matrix4();
  const _worldCamFwd = new THREE.Vector3();
  const _worldCamUp = new THREE.Vector3();
  const _worldCamRight = new THREE.Vector3();
  const _worldTargetPos = new THREE.Vector3();

  // ── 8) 确定性六态 FSM 核心状态变量 ─────────────────────────────────────────
  let fsmState = FIGURINE_STATES.IDLE_TREE;
  let inspectActive = false;
  let stateTimer = 0;
  let detachedCount = 0;
  let lastFlutterSfxAt = 0;

  // 闲置态自然单叶飘落计时器（每 1.5–2.5s 随机 1 片外缘树叶打转飘落并复原）
  let ambientLeafIdx = -1;
  let ambientLeafTimer = 1.6;
  let ambientLeafAge = 0;

  // 指针扫掠与明信片 3D 弹性翻面 / 视差微倾状态
  let hasPrevPointer = false;
  const prevNdc = { x: 0, y: 0 };
  const curNdc = { x: 0, y: 0 };
  let postcardFlipped = false;
  let flipAngle = 0;
  let flipVel = 0;
  let tiltX = 0;
  let tiltY = 0;
  let targetTiltX = 0;
  let targetTiltY = 0;
  let cardFade = 0;
  let lastCamera = null;

  const notifyState = () => {
    if (typeof onStateChange === "function") {
      onStateChange(getState());
    }
  };

  function setCardOpacity(alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    cardPaperMat.opacity = a;
    frontMat.opacity = a;
    backMat.opacity = a;
    postcardGroup.visible = a > 0.005;
  }

  function resetAllLeavesToTree() {
    detachedCount = 0;
    ambientLeafIdx = -1;
    for (let i = 0; i < LEAF_COUNT; i++) {
      const i3 = i * 3;
      curPos[i3]     = restPos[i3];
      curPos[i3 + 1] = restPos[i3 + 1];
      curPos[i3 + 2] = restPos[i3 + 2];
      curRot[i3]     = restRot[i3];
      curRot[i3 + 1] = restRot[i3 + 1];
      curRot[i3 + 2] = restRot[i3 + 2];
      vel[i3] = vel[i3 + 1] = vel[i3 + 2] = 0;
      angVel[i3] = angVel[i3 + 1] = angVel[i3 + 2] = 0;
      leafState[i] = 0;
    }
    leafMat.uniforms.uOpacity.value = 1.0;
    leafMat.uniforms.uGlow.value = 0.0;
    leafMat.uniforms.uAssembleBlend.value = 0.0;
    leafMat.depthWrite = true;
    leafMesh.visible = true;
    setCardOpacity(0);
    shredSheetMesh.visible = false;
    postcardFlipped = false;
    flipAngle = 0;
    flipVel = 0;
    cardFade = 0;
  }

  function computeCardFrameInLocal(cam) {
    root.updateWorldMatrix(true, false);
    _invRoot.copy(root.matrixWorld).invert();
    if (cam) {
      cam.getWorldDirection(_worldCamFwd);
      _worldCamUp.set(0, 1, 0).applyQuaternion(cam.quaternion).normalize();
      _worldCamRight.set(1, 0, 0).applyQuaternion(cam.quaternion).normalize();
      // 明信片稳妥悬停于特写相机正前方 0.34m 处（距树枝尖端 > 18cm，3D 翻转 180° 绝对零穿模）
      _worldTargetPos
        .copy(cam.position)
        .addScaledVector(_worldCamFwd, 0.34)
        .addScaledVector(_worldCamUp, 0.014);

      _cardOriginLocal.copy(_worldTargetPos).applyMatrix4(_invRoot);
      _cardRightLocal.copy(_worldCamRight).transformDirection(_invRoot).normalize();
      _cardUpLocal.copy(_worldCamUp).transformDirection(_invRoot).normalize();
      // 卡片正面法向指向相机（即 -camFwd）
      _planeN.copy(_worldCamFwd).negate().transformDirection(_invRoot).normalize();
      _cardMat.makeBasis(_cardRightLocal, _cardUpLocal, _planeN);
      _cardQuatLocal.setFromRotationMatrix(_cardMat);
    } else {
      _cardOriginLocal.set(0, 0.24, 0.26);
      _cardRightLocal.set(1, 0, 0);
      _cardUpLocal.set(0, 1, 0);
      _cardQuatLocal.identity();
    }
  }

  function enterReassembling(cam) {
    fsmState = FIGURINE_STATES.REASSEMBLING;
    stateTimer = 0;
    cardFade = 0;
    postcardFlipped = false;
    flipAngle = 0;
    flipVel = 0;
    setCardOpacity(0);
    leafMat.depthWrite = false;

    // 震落残余零星树叶并记录全部 1200 片当前位姿快照
    computeCardFrameInLocal(cam || lastCamera);
    const tileW = CARD_W / COLS;
    const tileH = CARD_H / ROWS;

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const idx = row * COLS + col;
        const i3 = idx * 3;
        const i4 = idx * 4;
        leafState[idx] = 1;
        startPos[i3]     = curPos[i3];
        startPos[i3 + 1] = curPos[i3 + 1];
        startPos[i3 + 2] = curPos[i3 + 2];

        _eul.set(curRot[i3], curRot[i3 + 1], curRot[i3 + 2]);
        _qA.setFromEuler(_eul);
        startQuat[i4]     = _qA.x;
        startQuat[i4 + 1] = _qA.y;
        startQuat[i4 + 2] = _qA.z;
        startQuat[i4 + 3] = _qA.w;

        // 计算该碎纸在特写相机前方 3:4 严密网格中的目标槽位
        const lx = ((col + 0.5) / COLS - 0.5) * CARD_W;
        const ly = ((row + 0.5) / ROWS - 0.5) * CARD_H;
        const ex = _cardOriginLocal.x + _cardRightLocal.x * lx + _cardUpLocal.x * ly;
        const ey = _cardOriginLocal.y + _cardRightLocal.y * lx + _cardUpLocal.y * ly;
        const ez = _cardOriginLocal.z + _cardRightLocal.z * lx + _cardUpLocal.z * ly;
        endPos[i3]     = ex;
        endPos[i3 + 1] = ey;
        endPos[i3 + 2] = ez;

        // 优雅三次贝塞尔拱形控制点
        const swirlAng = leafPhase[idx];
        const archR = 0.055 + leafCenterDist[idx] * 0.09;
        ctrlPos[i3]     = (startPos[i3] + ex) * 0.5 + Math.cos(swirlAng) * archR;
        ctrlPos[i3 + 1] = Math.max(startPos[i3 + 1], ey) + 0.065 + Math.sin(swirlAng) * 0.035;
        ctrlPos[i3 + 2] = (startPos[i3 + 2] + ez) * 0.5 + Math.sin(swirlAng) * archR;
      }
    }
    detachedCount = LEAF_COUNT;
    postcardGroup.position.copy(_cardOriginLocal);
    postcardGroup.quaternion.copy(_cardQuatLocal);
    cardInner.rotation.set(0, 0, 0);
    // 记录标准网格目标缩放（微碎纸单片 LEAF_BASE_W × LEAF_BASE_H -> 严格对齐 48×64 网格，微搭接 3.5% 防缝）
    _targetTileScaleX = (tileW / LEAF_BASE_W) * 1.035;
    _targetTileScaleY = (tileH / LEAF_BASE_H) * 1.035;
    notifyState();
  }
  let _targetTileScaleX = 0.58;
  let _targetTileScaleY = 0.42;

  function detachLeaf(idx, pushX, pushY, pushZ) {
    if (idx < 0 || idx >= LEAF_COUNT || leafState[idx] !== 0) return false;
    leafState[idx] = 1;
    detachedCount += 1;
    const i3 = idx * 3;
    const ph = leafPhase[idx];
    const layer = 0.65 + (idx % 5) * 0.14;
    vel[i3]     = pushX * 0.85 + Math.cos(ph * 3.1) * 0.19 * layer;
    vel[i3 + 1] = pushY * 0.82 + 0.11 + Math.abs(Math.sin(ph * 2.3)) * 0.14 * layer;
    vel[i3 + 2] = pushZ * 0.85 + Math.sin(ph * 2.7) * 0.19 * layer;
    // 更轻盈细腻的慢速打转角速度
    angVel[i3]     = Math.sin(ph * 5.1) * 4.8;
    angVel[i3 + 1] = Math.cos(ph * 4.3) * 4.2;
    angVel[i3 + 2] = Math.sin(ph * 6.7) * 4.6;
    return true;
  }

  function playRustleThrottled(countJustDetached) {
    if (!audio || countJustDetached <= 0) return;
    const now = performance.now();
    if (now - lastFlutterSfxAt < 65) return;
    lastFlutterSfxAt = now;
    const intensity = Math.min(1.0, 0.25 + countJustDetached * 0.045);
    audio.unlock().then((ok) => ok && audio.playPaperRustle?.(intensity));
  }

  // 防高速跳帧线段扫掠碰撞（Swept-Segment Collision）
  function sweepPointer(ndcX, ndcY, cam) {
    if (!inspectActive) return 0;
    if (cam) lastCamera = cam;
    const activeCam = cam || lastCamera;
    if (!activeCam) return 0;

    curNdc.x = ndcX;
    curNdc.y = ndcY;

    // 明信片视图：实时更新 ±7° 视差微倾
    if (fsmState === FIGURINE_STATES.POSTCARD_VIEW) {
      targetTiltY = ndcX * 0.122; // ±7°
      targetTiltX = -ndcY * 0.105;
      hasPrevPointer = true;
      prevNdc.x = ndcX;
      prevNdc.y = ndcY;
      return 0;
    }

    if (fsmState === FIGURINE_STATES.IDLE_TREE) {
      fsmState = FIGURINE_STATES.SHAKING_DETACH;
      notifyState();
    }
    if (fsmState !== FIGURINE_STATES.SHAKING_DETACH) {
      hasPrevPointer = true;
      prevNdc.x = ndcX;
      prevNdc.y = ndcY;
      return 0;
    }

    if (!hasPrevPointer) {
      hasPrevPointer = true;
      prevNdc.x = ndcX;
      prevNdc.y = ndcY;
      return 0;
    }

    const ndcSpeed = Math.hypot(ndcX - prevNdc.x, ndcY - prevNdc.y);
    if (ndcSpeed < 0.004) {
      prevNdc.x = ndcX;
      prevNdc.y = ndcY;
      return 0;
    }

    // 反投影前后两帧鼠标至经过树冠中心 (0, 0.23, 0)、面向相机的局部交互平面
    root.updateWorldMatrix(true, false);
    _invRoot.copy(root.matrixWorld).invert();
    _camLocal.copy(activeCam.position).applyMatrix4(_invRoot);
    activeCam.getWorldDirection(_worldCamFwd);
    _planeN.copy(_worldCamFwd).negate().transformDirection(_invRoot).normalize();
    _planePt.set(0, 0.235, 0);

    const projectNdcToLocalPlane = (nx, ny, out) => {
      _rayDir.set(nx, ny, 0.5).unproject(activeCam).sub(activeCam.position).normalize();
      _rayDir.transformDirection(_invRoot).normalize();
      const denom = _planeN.dot(_rayDir);
      if (Math.abs(denom) < 1e-5) return false;
      const t = _segAP.copy(_planePt).sub(_camLocal).dot(_planeN) / denom;
      if (t <= 0) return false;
      out.copy(_camLocal).addScaledVector(_rayDir, t);
      return true;
    };

    const okA = projectNdcToLocalPlane(prevNdc.x, prevNdc.y, _hitPrev);
    const okB = projectNdcToLocalPlane(ndcX, ndcY, _hitCur);
    prevNdc.x = ndcX;
    prevNdc.y = ndcY;
    if (!okA || !okB) return 0;

    _segAB.copy(_hitCur).sub(_hitPrev);
    const segLenSq = _segAB.lengthSq();
    const sweepRadius = 0.066;
    const sweepRadiusSq = sweepRadius * sweepRadius;
    const pushMul = Math.min(2.6, 0.85 + ndcSpeed * 6.5);
    const dirX = segLenSq > 1e-8 ? (_segAB.x / Math.sqrt(segLenSq)) * 0.24 * pushMul : 0;
    const dirY = segLenSq > 1e-8 ? (_segAB.y / Math.sqrt(segLenSq)) * 0.22 * pushMul : 0.08;
    const dirZ = segLenSq > 1e-8 ? (_segAB.z / Math.sqrt(segLenSq)) * 0.24 * pushMul : 0;

    let newlyDetached = 0;
    for (let i = 0; i < LEAF_COUNT; i++) {
      if (leafState[i] !== 0) continue;
      const i3 = i * 3;
      const lx = curPos[i3], ly = curPos[i3 + 1], lz = curPos[i3 + 2];
      let t = 0;
      if (segLenSq > 1e-8) {
        t = ((lx - _hitPrev.x) * _segAB.x + (ly - _hitPrev.y) * _segAB.y + (lz - _hitPrev.z) * _segAB.z) / segLenSq;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
      }
      const cx = _hitPrev.x + _segAB.x * t;
      const cy = _hitPrev.y + _segAB.y * t;
      const cz = _hitPrev.z + _segAB.z * t;
      const dx = lx - cx, dy = ly - cy, dz = lz - cz;
      // 沿视线深度方向宽容放宽，确保鼠标划过树冠前后两侧树叶皆能被自然扫散
      const distSq = dx * dx + dy * dy + dz * dz * 0.42;
      if (distSq <= sweepRadiusSq) {
        if (detachLeaf(i, dirX, dirY, dirZ)) newlyDetached++;
      }
    }

    if (newlyDetached > 0) {
      playRustleThrottled(newlyDetached);
      notifyState();
      if (detachedCount / LEAF_COUNT >= DETACH_THRESHOLD) {
        enterReassembling(activeCam);
      }
    }
    return newlyDetached;
  }

  // 「一键轻摇」辅助方法：分批或快速震散树冠（支持用户点击按钮或自动化测试）
  function gentleShake(fraction = 0.38, cam = null) {
    if (cam) lastCamera = cam;
    if (fsmState === FIGURINE_STATES.POSTCARD_VIEW || fsmState === FIGURINE_STATES.REASSEMBLING) return 0;
    if (fsmState === FIGURINE_STATES.IDLE_TREE || fsmState === FIGURINE_STATES.SHREDDING_BUILD) {
      fsmState = FIGURINE_STATES.SHAKING_DETACH;
    }
    const need = Math.max(120, Math.round(LEAF_COUNT * fraction));
    let shook = 0;
    for (let i = 0; i < LEAF_COUNT && shook < need; i++) {
      // 交错步进保证视觉上整棵树均匀飘落而非单侧秃一块
      const idx = (i * 197 + detachedCount * 13) % LEAF_COUNT;
      if (leafState[idx] !== 0) continue;
      const ph = leafPhase[idx];
      if (detachLeaf(idx, Math.cos(ph) * 0.28, 0.16, Math.sin(ph) * 0.28)) shook++;
    }
    if (shook > 0) {
      playRustleThrottled(shook);
      notifyState();
    }
    if (detachedCount / LEAF_COUNT >= DETACH_THRESHOLD) {
      enterReassembling(cam || lastCamera);
    }
    return shook;
  }

  // ── 9) 替换照片（含旧纹理严格 dispose 零泄漏 + SHREDDING_BUILD 碎纸成树仪式）──
  function applyPhotoCanvas(cvs, { playShredAnimation = true, persist = true } = {}) {
    const newTex = new THREE.CanvasTexture(cvs);
    newTex.colorSpace = THREE.SRGBColorSpace;
    newTex.anisotropy = 4;
    newTex.needsUpdate = true;

    const oldTex = photoTex;
    photoTex = newTex;
    leafMat.uniforms.uPhotoTex.value = photoTex;
    shredSheetMat.uniforms.uPhotoTex.value = photoTex;
    frontMat.map = photoTex;
    frontMat.needsUpdate = true;
    if (oldTex && oldTex !== photoTex) {
      oldTex.dispose();
    }

    if (persist) {
      try {
        let dataUrl = cvs.toDataURL("image/webp", 0.82);
        if (!dataUrl || dataUrl.length > 230000) {
          dataUrl = cvs.toDataURL("image/jpeg", 0.80);
        }
        if (dataUrl && dataUrl.length < 245000) {
          window.localStorage?.setItem(STORAGE_PHOTO_KEY, dataUrl);
        }
      } catch (_) {}
    }

    if (playShredAnimation) {
      startShreddingBuild();
    } else {
      resetAllLeavesToTree();
      fsmState = FIGURINE_STATES.IDLE_TREE;
      notifyState();
    }
  }

  function startShreddingBuild() {
    fsmState = FIGURINE_STATES.SHREDDING_BUILD;
    stateTimer = 0;
    detachedCount = 0;
    setCardOpacity(0);
    leafMat.uniforms.uOpacity.value = 1.0;
    leafMat.uniforms.uGlow.value = 0.0;
    leafMat.uniforms.uAssembleBlend.value = 0.0;
    leafMat.depthWrite = true;
    leafMesh.visible = true;
    shredSheetMesh.visible = true;
    shredSheetMat.uniforms.uClipV.value = 0.0;
    shredSheetMat.uniforms.uOpacity.value = 1.0;

    // 所有 1200 片纸叶从黄铜碎纸槽口盘旋飞升落满枝头
    for (let i = 0; i < LEAF_COUNT; i++) {
      const i3 = i * 3;
      const col = i % COLS;
      const sx = ((col / COLS) - 0.5) * 0.072;
      startPos[i3]     = sx;
      startPos[i3 + 1] = 0.022;
      startPos[i3 + 2] = 0.052;
      curPos[i3]     = sx;
      curPos[i3 + 1] = 0.022;
      curPos[i3 + 2] = 0.052;
      leafState[i] = 0;
    }
    audio?.unlock().then((ok) => ok && audio.playShredder?.());
    notifyState();
  }

  function loadPhotoFromDataUrl(dataUrl, opts = {}) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const cropped = cropImageTo3x4Canvas(img);
          applyPhotoCanvas(cropped, opts);
          resolve(true);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (e) => reject(e);
      img.src = dataUrl;
    });
  }

  function loadPhotoFromFile(file, opts = {}) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error("No file")); return; }
      const reader = new FileReader();
      reader.onload = () => {
        loadPhotoFromDataUrl(String(reader.result), { playShredAnimation: true, persist: true, ...opts })
          .then(resolve)
          .catch(reject);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // 启动时加载默认实拍雪山照片（优先恢复用户手动上传的持久化照片，否则加载内置日照金山实拍图）
  const DEFAULT_SHRED_PHOTO_URL = (() => {
    try {
      const inline = typeof window !== "undefined"
        ? (window.__FSV_PHOTO_ASSETS?.shreddedTree || window.parent?.__FSV_PHOTO_ASSETS?.shreddedTree)
        : null;
      if (inline) return inline;
      return new URL("../../assets/photos/shredded_tree_default.webp?v=20261223r38", import.meta.url).href;
    } catch (_) {
      return "../assets/photos/shredded_tree_default.webp?v=20261223r38";
    }
  })();

  function loadDefaultPhotoImage() {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          applyPhotoCanvas(cropImageTo3x4Canvas(img), { playShredAnimation: false, persist: false });
          resolve(true);
        } catch (_) { resolve(false); }
      };
      img.onerror = () => resolve(false);
      img.src = DEFAULT_SHRED_PHOTO_URL;
    });
  }

  try {
    const savedPhoto = window.localStorage?.getItem(STORAGE_PHOTO_KEY);
    if (savedPhoto && savedPhoto.startsWith("data:image/")) {
      loadPhotoFromDataUrl(savedPhoto, { playShredAnimation: false, persist: false }).catch(() => {
        loadDefaultPhotoImage();
      });
    } else {
      loadDefaultPhotoImage();
    }
  } catch (_) {
    loadDefaultPhotoImage();
  }

  // ── 10) 更新明信片背面自定义手写寄语（严格 dispose 旧纹理防泄漏）──────────
  function setPostcardMessage(nextMsg, persist = true) {
    if (persist) hasCustomUserMessage = true;
    messageData = {
      salutation: typeof nextMsg?.salutation === "string" && nextMsg.salutation.trim() ? nextMsg.salutation.trim() : messageData.salutation,
      body: typeof nextMsg?.body === "string" && nextMsg.body.trim() ? nextMsg.body.trim() : messageData.body,
      signature: typeof nextMsg?.signature === "string" && nextMsg.signature.trim() ? nextMsg.signature.trim() : messageData.signature,
    };
    const newBack = new THREE.CanvasTexture(renderPostcardBackCanvas(messageData));
    newBack.colorSpace = THREE.SRGBColorSpace;
    newBack.anisotropy = 4;
    newBack.needsUpdate = true;

    const oldBack = backTex;
    backTex = newBack;
    backMat.map = backTex;
    backMat.needsUpdate = true;
    if (oldBack && oldBack !== backTex) {
      oldBack.dispose();
    }
    if (persist) {
      try {
        window.localStorage?.setItem(STORAGE_MSG_KEY, JSON.stringify(messageData));
      } catch (_) {}
    }
    notifyState();
    return { ...messageData };
  }

  function flipPostcard(forceSide = null) {
    if (fsmState !== FIGURINE_STATES.POSTCARD_VIEW) return postcardFlipped;
    const next = typeof forceSide === "boolean" ? forceSide : !postcardFlipped;
    if (next !== postcardFlipped) {
      postcardFlipped = next;
      // 赋予弹性翻转脉冲初速度
      flipVel += (postcardFlipped ? 1 : -1) * 2.4;
      audio?.unlock().then((ok) => ok && audio.playPaperRustle?.(0.45));
      notifyState();
    }
    return postcardFlipped;
  }

  function regrowTree() {
    startShreddingBuild();
  }

  function setInspectActive(active, cam = null) {
    const next = !!active;
    if (cam) lastCamera = cam;
    if (next === inspectActive) return inspectActive;
    inspectActive = next;
    hasPrevPointer = false;
    targetTiltX = 0;
    targetTiltY = 0;
    if (!next) {
      // 退出手办微距特写时恢复完整静谧树态，不挡木屋正常漫游视线
      resetAllLeavesToTree();
      fsmState = FIGURINE_STATES.IDLE_TREE;
    } else if (fsmState === FIGURINE_STATES.IDLE_TREE) {
      notifyState();
    }
    notifyState();
    return inspectActive;
  }

  // 计算微距特写推荐相机世界位姿（供 main.js 复用主相机平滑推进，0 额外 WebGL Context）
  const _macroCamPos = new THREE.Vector3();
  const _macroCamLook = new THREE.Vector3();
  function getMacroCameraPose() {
    root.updateWorldMatrix(true, false);
    // 放置在茶几前斜上方 0.62m 处，胡桃木底座+黄铜碎纸槽+完整树冠居中构图；明信片悬停于前方 0.34m 处完全脱离树枝
    _macroCamPos.set(0.02, 0.29, 0.62).applyMatrix4(root.matrixWorld);
    _macroCamLook.set(0.0, 0.175, 0.0).applyMatrix4(root.matrixWorld);
    return { pos: _macroCamPos, look: _macroCamLook, fov: 44 };
  }

  // 同步写入全部 1236 片 InstancedMesh 变换矩阵（Zero Per-Frame GC）
  function flushInstanceMatrices(elapsed, flatBlend = 0, scaleXOverride = 0, scaleYOverride = 0, useQuatMode = false, quatSlerpT = 0) {
    for (let i = 0; i < LEAF_COUNT; i++) {
      const i3 = i * 3;
      _pos.set(curPos[i3], curPos[i3 + 1], curPos[i3 + 2]);
      if (useQuatMode) {
        const i4 = i * 4;
        _qA.set(startQuat[i4], startQuat[i4 + 1], startQuat[i4 + 2], startQuat[i4 + 3]);
        _qTmp.copy(_qA).slerp(_cardQuatLocal, quatSlerpT);
      } else {
        _eul.set(curRot[i3], curRot[i3 + 1], curRot[i3 + 2]);
        _qTmp.setFromEuler(_eul);
      }
      const s0 = restScale[i];
      if (scaleXOverride > 0) {
        _scl.set(
          s0 + (scaleXOverride - s0) * flatBlend,
          s0 + (scaleYOverride - s0) * flatBlend,
          s0 * (1 - flatBlend * 0.96),
        );
      } else {
        _scl.set(s0, s0, s0);
      }
      _m4.compose(_pos, _qTmp, _scl);
      leafMesh.setMatrixAt(i, _m4);
    }
    // 36 片底座静态碎纸落叶
    const groundVis = fsmState === FIGURINE_STATES.POSTCARD_VIEW ? 0.0001 : 1.0;
    for (let k = 0; k < GROUND_LEAVES; k++) {
      const idx = LEAF_COUNT + k;
      const i3 = idx * 3;
      _pos.set(curPos[i3], curPos[i3 + 1], curPos[i3 + 2]);
      _eul.set(curRot[i3], curRot[i3 + 1], curRot[i3 + 2]);
      _qTmp.setFromEuler(_eul);
      const s = restScale[idx] * groundVis;
      _scl.set(s, s, s);
      _m4.compose(_pos, _qTmp, _scl);
      leafMesh.setMatrixAt(idx, _m4);
    }
    leafMesh.instanceMatrix.needsUpdate = true;
  }

  // 初始化首帧矩阵
  flushInstanceMatrices(0);

  // ── 11) 逐帧更新（严格 Zero Per-Frame GC）──────────────────────────────────
  function update(dt, elapsed, cam = null) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (cam) lastCamera = cam;

    if (fsmState === FIGURINE_STATES.IDLE_TREE) {
      // 极低开销微风树叶轻晃 + 每 1.5–2.5s 随机 1 片外缘树叶打转飘落至底座并悄然复原
      ambientLeafTimer -= safeDt;
      if (ambientLeafTimer <= 0 && ambientLeafIdx < 0) {
        ambientLeafIdx = Math.floor(((Math.sin(elapsed * 19.7) * 0.5 + 0.5) * LEAF_COUNT)) % LEAF_COUNT;
        ambientLeafAge = 0;
        ambientLeafTimer = 1.6 + (Math.cos(elapsed * 7.3) * 0.5 + 0.5) * 0.9;
      }

      for (let i = 0; i < LEAF_COUNT; i++) {
        const i3 = i * 3;
        const ph = leafPhase[i];
        if (i === ambientLeafIdx) {
          ambientLeafAge += safeDt;
          const p = Math.min(1, ambientLeafAge / 2.2);
          curPos[i3]     = restPos[i3] + Math.sin(p * 11.0 + ph) * 0.022 * p;
          curPos[i3 + 1] = restPos[i3 + 1] * (1 - p) + 0.004 * p;
          curPos[i3 + 2] = restPos[i3 + 2] + Math.cos(p * 9.0 + ph) * 0.022 * p;
          curRot[i3]     = restRot[i3] + p * 6.0;
          curRot[i3 + 1] = restRot[i3 + 1] + p * 4.5;
          curRot[i3 + 2] = restRot[i3 + 2] + Math.sin(p * 12.0) * 0.8;
          if (ambientLeafAge >= 2.55) {
            curPos[i3]     = restPos[i3];
            curPos[i3 + 1] = restPos[i3 + 1];
            curPos[i3 + 2] = restPos[i3 + 2];
            ambientLeafIdx = -1;
          }
        } else {
          const sway = Math.sin(elapsed * 1.45 + ph) * 0.0022;
          curPos[i3]     = restPos[i3] + sway;
          curPos[i3 + 1] = restPos[i3 + 1] + Math.cos(elapsed * 1.2 + ph) * 0.0012;
          curPos[i3 + 2] = restPos[i3 + 2] + sway * 0.7;
          curRot[i3]     = restRot[i3] + sway * 16.0;
          curRot[i3 + 1] = restRot[i3 + 1];
          curRot[i3 + 2] = restRot[i3 + 2] + sway * 14.0;
        }
      }
      flushInstanceMatrices(elapsed);
      return;
    }

    if (fsmState === FIGURINE_STATES.SHREDDING_BUILD) {
      // 约 2.0s 碎纸成树仪式：上方照片垂直滑入黄铜碎纸槽，1200 片彩色纸叶盘旋飞升落满枝头
      stateTimer += safeDt;
      const dur = 2.0;
      const p = Math.min(1, stateTimer / dur);

      // 前 1.05s 照片片缓缓向下滑进黄铜槽（ClipV 从 0 -> 1）
      const sheetP = Math.min(1, stateTimer / 1.05);
      shredSheetMesh.visible = sheetP < 0.99;
      shredSheetMesh.position.y = 0.078 - sheetP * 0.088;
      shredSheetMat.uniforms.uClipV.value = sheetP;
      shredSheetMat.uniforms.uOpacity.value = 1.0 - Math.max(0, (sheetP - 0.85) / 0.15);

      for (let i = 0; i < LEAF_COUNT; i++) {
        const i3 = i * 3;
        const rowNorm = Math.floor(i / COLS) / ROWS; // 底行先出槽、顶行后出槽
        const delay = rowNorm * 0.42;
        const lt = Math.max(0, Math.min(1, (p - delay) / 0.58));
        if (lt <= 0.001) {
          curPos[i3]     = startPos[i3];
          curPos[i3 + 1] = 0.018;
          curPos[i3 + 2] = 0.050;
          continue;
        }
        // 五次缓动 + 螺旋上升弧线
        const s = lt * lt * lt * (lt * (lt * 6 - 15) + 10);
        const arc = Math.sin(lt * Math.PI);
        const sw = leafPhase[i] + lt * 4.5;
        const swirlR = 0.068 * arc;
        curPos[i3]     = startPos[i3] + (restPos[i3] - startPos[i3]) * s + Math.cos(sw) * swirlR;
        curPos[i3 + 1] = startPos[i3 + 1] + (restPos[i3 + 1] - startPos[i3 + 1]) * s + arc * 0.055;
        curPos[i3 + 2] = startPos[i3 + 2] + (restPos[i3 + 2] - startPos[i3 + 2]) * s + Math.sin(sw) * swirlR;
        curRot[i3]     = restRot[i3] + (1 - s) * 5.2;
        curRot[i3 + 1] = restRot[i3 + 1] + (1 - s) * 6.5;
        curRot[i3 + 2] = restRot[i3 + 2] + (1 - s) * 4.2;
      }
      flushInstanceMatrices(elapsed);
      if (p >= 1) {
        shredSheetMesh.visible = false;
        fsmState = FIGURINE_STATES.IDLE_TREE;
        resetAllLeavesToTree();
        notifyState();
      }
      return;
    }

    if (fsmState === FIGURINE_STATES.SHAKING_DETACH) {
      // Patch 2 精细空气涡流飘落：轻重力 + 分层滞空 + 双频空气涡流慢速打转 + 桌面柔和停驻
      const gravity = -0.38;
      const drag = Math.exp(-safeDt * 3.1);
      for (let i = 0; i < LEAF_COUNT; i++) {
        const i3 = i * 3;
        const st = leafState[i];
        const ph = leafPhase[i];
        if (st === 0) {
          const sway = Math.sin(elapsed * 2.1 + ph) * 0.0024;
          curPos[i3]     = restPos[i3] + sway;
          curPos[i3 + 1] = restPos[i3 + 1];
          curPos[i3 + 2] = restPos[i3 + 2] + sway * 0.7;
        } else if (st === 1) {
          const stratum = 0.72 + (i % 7) * 0.08; // 分层下落速度差异
          vel[i3 + 1] += gravity * stratum * safeDt;
          vel[i3] *= drag;
          vel[i3 + 1] = Math.max(-0.155 * stratum, vel[i3 + 1] * drag);
          vel[i3 + 2] *= drag;
          // 细腻双频空气涡流飘荡（绕树柔和打转 + 轻盈滑翔）
          const vortexA = elapsed * 2.1 + ph + curPos[i3 + 1] * 9.0;
          const flutterX = Math.sin(elapsed * 4.2 + ph) * 0.12 + Math.cos(vortexA) * 0.065;
          const flutterZ = Math.cos(elapsed * 3.7 + ph * 1.3) * 0.12 + Math.sin(vortexA) * 0.065;
          const liftY = Math.sin(elapsed * 5.4 + ph * 1.7) * 0.028;
          curPos[i3]     += (vel[i3] + flutterX) * safeDt;
          curPos[i3 + 1] += (vel[i3 + 1] + liftY) * safeDt;
          curPos[i3 + 2] += (vel[i3 + 2] + flutterZ) * safeDt;
          curRot[i3]     += angVel[i3] * safeDt;
          curRot[i3 + 1] += angVel[i3 + 1] * safeDt;
          curRot[i3 + 2] += angVel[i3 + 2] * safeDt;

          // 落到底座或桌面高度柔和停驻
          const rHoriz = Math.hypot(curPos[i3], curPos[i3 + 2]);
          const floorH = rHoriz < 0.064 ? 0.0278 : 0.0032;
          if (curPos[i3 + 1] <= floorH) {
            curPos[i3 + 1] = floorH + (i % 9) * 0.00024;
            curRot[i3] = -Math.PI * 0.5 + Math.sin(ph) * 0.10;
            curRot[i3 + 2] = Math.cos(ph) * 0.10;
            vel[i3] = vel[i3 + 1] = vel[i3 + 2] = 0;
            leafState[i] = 2;
          }
        }
      }
      flushInstanceMatrices(elapsed);
      return;
    }

    if (fsmState === FIGURINE_STATES.REASSEMBLING) {
      // 1.65s 3072 片微碎纸自动飞聚拼图演出（uAssembleBlend 0 -> 1 卷曲与撕纸边缘平滑归零）
      stateTimer += safeDt;
      const t = stateTimer;

      // 实时微跟随特写相机位姿，确保始终正对镜头
      computeCardFrameInLocal(lastCamera);
      postcardGroup.position.copy(_cardOriginLocal);
      postcardGroup.quaternion.copy(_cardQuatLocal);

      if (t < 0.28) {
        // 0.00–0.28s 凝滞蓄力：全部纸屑轻盈浮起并泛起柔和暖金微光
        const p = t / 0.28;
        const lift = p * p * (3 - 2 * p);
        leafMat.uniforms.uGlow.value = lift * 0.85;
        leafMat.uniforms.uAssembleBlend.value = 0.0;
        for (let i = 0; i < LEAF_COUNT; i++) {
          const i3 = i * 3;
          curPos[i3]     = startPos[i3];
          curPos[i3 + 1] = startPos[i3 + 1] + lift * (0.028 + (i % 5) * 0.004);
          curPos[i3 + 2] = startPos[i3 + 2];
        }
        flushInstanceMatrices(elapsed, 0, _targetTileScaleX, _targetTileScaleY, true, lift * 0.12);
      } else if (t < 1.55) {
        // 0.28–1.55s 错峰贝塞尔弧线精准归位
        const u = (t - 0.28) / (1.55 - 0.28);
        const assembleSmooth = Math.min(1, u * u * (3 - 2 * u) * 1.08);
        leafMat.uniforms.uGlow.value = (1 - u) * 0.72;
        leafMat.uniforms.uAssembleBlend.value = assembleSmooth;
        for (let i = 0; i < LEAF_COUNT; i++) {
          const i3 = i * 3;
          const dDelay = leafCenterDist[i] * 0.28;
          const lt = Math.max(0, Math.min(1, (u - dDelay) / (1 - dDelay)));
          const s = lt * lt * lt * (lt * (lt * 6 - 15) + 10);
          const inv = 1 - s;
          // 二次贝塞尔弧线（由凝滞抬升起点 -> 控制点 -> 严格网格槽位）
          const sx = startPos[i3];
          const sy = startPos[i3 + 1] + 0.032;
          const sz = startPos[i3 + 2];
          curPos[i3]     = inv * inv * sx + 2 * inv * s * ctrlPos[i3]     + s * s * endPos[i3];
          curPos[i3 + 1] = inv * inv * sy + 2 * inv * s * ctrlPos[i3 + 1] + s * s * endPos[i3 + 1];
          curPos[i3 + 2] = inv * inv * sz + 2 * inv * s * ctrlPos[i3 + 2] + s * s * endPos[i3 + 2];
        }
        const qT = Math.min(1, Math.pow(u, 0.85));
        flushInstanceMatrices(elapsed, qT, _targetTileScaleX, _targetTileScaleY, true, qT);
      } else {
        // 1.55–1.65s 无缝 Cross-Fade 融合至高清 3D 实体明信片 + 风铃大三和弦
        const f = Math.min(1, (t - 1.55) / 0.10);
        if (cardFade === 0 && f > 0) {
          audio?.unlock().then((ok) => ok && audio.playPostcardChime?.());
        }
        cardFade = f;
        leafMat.uniforms.uGlow.value = (1 - f) * 0.18;
        leafMat.uniforms.uAssembleBlend.value = 1.0;
        leafMat.uniforms.uOpacity.value = 1.0 - f;
        setCardOpacity(f);
        for (let i = 0; i < LEAF_COUNT; i++) {
          const i3 = i * 3;
          curPos[i3]     = endPos[i3];
          curPos[i3 + 1] = endPos[i3 + 1];
          curPos[i3 + 2] = endPos[i3 + 2];
        }
        flushInstanceMatrices(elapsed, 1.0, _targetTileScaleX, _targetTileScaleY, true, 1.0);
        if (f >= 1) {
          leafMesh.visible = false;
          fsmState = FIGURINE_STATES.POSTCARD_VIEW;
          notifyState();
        }
      }
      return;
    }

    if (fsmState === FIGURINE_STATES.POSTCARD_VIEW) {
      // 3D 实体明信片正反面阻尼过冲弹簧翻转 + ±7° 鼠标视差微倾
      computeCardFrameInLocal(lastCamera);
      postcardGroup.position.copy(_cardOriginLocal);
      postcardGroup.quaternion.copy(_cardQuatLocal);
      setCardOpacity(1.0);
      leafMesh.visible = false;

      const targetAngle = postcardFlipped ? Math.PI : 0;
      const stiffness = 68.0;
      const damping = 11.5;
      const accel = (targetAngle - flipAngle) * stiffness - flipVel * damping;
      flipVel += accel * safeDt;
      flipAngle += flipVel * safeDt;

      tiltX += (targetTiltX - tiltX) * Math.min(1, safeDt * 8.5);
      tiltY += (targetTiltY - tiltY) * Math.min(1, safeDt * 8.5);

      const breatheY = Math.sin(elapsed * 1.8) * 0.0028;
      cardInner.position.set(0, breatheY, 0);
      cardInner.rotation.set(tiltX, flipAngle + tiltY, Math.sin(elapsed * 1.3) * 0.008);
    }
  }

  function getState() {
    const pct = Math.min(100, Math.round((detachedCount / LEAF_COUNT) * 100));
    return {
      state: fsmState,
      inspectActive,
      detachedCount,
      totalLeaves: LEAF_COUNT,
      detachPercent: pct,
      postcardFlipped,
      flipAngle: +flipAngle.toFixed(3),
      message: { ...messageData },
    };
  }

  return {
    group: root,
    leafMesh,
    postcardGroup,
    getState,
    getMacroCameraPose,
    setInspectActive,
    sweepPointer,
    gentleShake,
    loadPhotoFromFile,
    loadPhotoFromDataUrl,
    applyPhotoCanvas,
    setPostcardMessage,
    flipPostcard,
    regrowTree,
    forceReassemble: (cam = null) => enterReassembling(cam || lastCamera),
    update,
  };
}
