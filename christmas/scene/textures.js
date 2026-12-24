import * as THREE from "../../vendor/three.module.min.js";

const TAU = Math.PI * 2;

function rngFactory(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let v = s;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { alpha: true });
  draw(ctx, w, h);
  return c;
}

function wrapTex(canvas, opts = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = opts.wrapS ?? THREE.RepeatWrapping;
  tex.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  tex.anisotropy = opts.anisotropy ?? 8;
  tex.needsUpdate = true;
  return tex;
}

// 统一全通道 PBR 派生：从 Albedo Canvas 亮度高度场经 3×3 Sobel 输出 Linear NormalMap + Linear RoughnessMap + 微 AO 压暗
function buildPBRSet(w, h, drawAlbedo, opts = {}) {
  const albedoCanvas = makeCanvas(w, h, drawAlbedo);
  const pbrDim = Math.min(w, opts.pbrDim ?? 512);
  const pw = pbrDim;
  const ph = Math.max(16, Math.round((h / w) * pbrDim));

  const sC = document.createElement("canvas");
  sC.width = pw; sC.height = ph;
  const sCtx = sC.getContext("2d", { willReadFrequently: true });
  sCtx.drawImage(albedoCanvas, 0, 0, pw, ph);
  const src = sCtx.getImageData(0, 0, pw, ph).data;
  const lum = new Float32Array(pw * ph);
  for (let i = 0; i < pw * ph; i++) {
    const o = i * 4;
    lum[i] = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
  }

  const strength = opts.normalStrength ?? 2.6;
  const rMin = opts.roughMin ?? 0.55;
  const rMax = opts.roughMax ?? 0.96;
  const wrap = (opts.wrapS ?? THREE.RepeatWrapping) === THREE.RepeatWrapping;
  const at = (x, y) => {
    const xx = wrap ? (x + pw) % pw : Math.max(0, Math.min(pw - 1, x));
    const yy = wrap ? (y + ph) % ph : Math.max(0, Math.min(ph - 1, y));
    return lum[yy * pw + xx];
  };

  const nC = document.createElement("canvas");
  nC.width = pw; nC.height = ph;
  const nCtx = nC.getContext("2d");
  const nImg = nCtx.createImageData(pw, ph);
  const nd = nImg.data;

  const rC = document.createElement("canvas");
  rC.width = pw; rC.height = ph;
  const rCtx = rC.getContext("2d");
  const rImg = rCtx.createImageData(pw, ph);
  const rd = rImg.data;

  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
      const ml = at(x - 1, y),     mc = at(x, y),     mr = at(x + 1, y);
      const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1.0);
      const idx = (y * pw + x) * 4;
      nd[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;

      const rough = Math.max(0, Math.min(1, rMax - mc * (rMax - rMin)));
      const rv = Math.round(rough * 255);
      rd[idx] = rv; rd[idx + 1] = rv; rd[idx + 2] = rv; rd[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: wrapTex(albedoCanvas, { ...opts, linear: false }),
    normalMap: wrapTex(nC, { ...opts, linear: true }),
    roughnessMap: wrapTex(rC, { ...opts, linear: true }),
  };
}

// 1. 做旧橡木地板（错缝长条木板、年轮、木结、暗缝 AO）
function drawOakFloor(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  ctx.fillStyle = "#3c2618";
  ctx.fillRect(0, 0, w, h);
  const planks = 8;
  const pw = w / planks;
  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const tone = 44 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${tone + 18}, ${tone - 2}, ${tone - 18})`;
    ctx.fillRect(x + 2, 0, pw - 4, h);

    // 错缝横接头
    const jointY = Math.floor(((i * 0.37 + 0.2) % 1) * h);
    ctx.fillStyle = "rgba(10, 5, 2, 0.72)";
    ctx.fillRect(x, jointY, pw, 3);

    // 纵向木纹纤维
    for (let k = 0; k < 22; k++) {
      const lx = x + 4 + rand() * (pw - 8);
      ctx.strokeStyle = rand() > 0.45
        ? `rgba(18, 9, 4, ${0.08 + rand() * 0.14})`
        : `rgba(165, 112, 68, ${0.04 + rand() * 0.09})`;
      ctx.lineWidth = 0.8 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      for (let y = 0; y <= h; y += 24) {
        ctx.lineTo(lx + Math.sin(y * 0.025 + k + i) * 3.8, y);
      }
      ctx.stroke();
    }

    // 木结
    if (rand() > 0.35) {
      const kx = x + pw * (0.28 + rand() * 0.44);
      const ky = 90 + rand() * (h - 180);
      for (let r = 1; r <= 3; r++) {
        ctx.strokeStyle = `rgba(14, 7, 3, ${0.28 / r})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 5 * r, 11 * r, 0.12, 0, TAU);
        ctx.stroke();
      }
    }

    // 板缝暗槽 (AO)
    ctx.fillStyle = "rgba(7, 3, 1, 0.82)";
    ctx.fillRect(x, 0, 3, h);
  }
}

// 2. 北欧原木内墙 + 浅米灰泥灰填缝（Chinking）+ 强凹凸木纹与深暗接缝 AO
function drawSpruceWall(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  ctx.fillStyle = "#3e291b";
  ctx.fillRect(0, 0, w, h);
  const rows = 8;
  const rh = h / rows;
  const chinkH = 16;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const logY = y + chinkH * 0.5;
    const logH = rh - chinkH;
    const base = 68 + Math.floor(rand() * 24);

    // 半圆原木上下明暗弧度渐变，配合 Sobel 产生强立体圆木起伏
    const logGrad = ctx.createLinearGradient(0, logY, 0, logY + logH);
    logGrad.addColorStop(0.0, `rgb(${Math.max(20, base - 20)}, ${Math.max(12, base - 34)}, ${Math.max(8, base - 44)})`);
    logGrad.addColorStop(0.22, `rgb(${base + 14}, ${base - 8}, ${base - 26})`);
    logGrad.addColorStop(0.46, `rgb(${base + 30}, ${base + 6}, ${base - 14})`);
    logGrad.addColorStop(0.76, `rgb(${base + 6}, ${base - 15}, ${base - 30})`);
    logGrad.addColorStop(1.0, `rgb(${Math.max(16, base - 26)}, ${Math.max(10, base - 38)}, ${Math.max(6, base - 46)})`);
    ctx.fillStyle = logGrad;
    ctx.fillRect(0, logY, w, logH);

    // 强对比度横向原木纤维与年轮裂纹
    for (let k = 0; k < 28; k++) {
      const ly = logY + 5 + rand() * (logH - 10);
      ctx.strokeStyle = rand() > 0.42
        ? `rgba(18, 9, 4, ${0.10 + rand() * 0.16})`
        : `rgba(198, 150, 98, ${0.06 + rand() * 0.11})`;
      ctx.lineWidth = 0.9 + rand() * 2.1;
      ctx.beginPath();
      ctx.moveTo(0, ly);
      for (let x = 0; x <= w; x += 28) {
        ctx.lineTo(x, ly + Math.sin(x * 0.016 + k * 1.4 + r) * 3.0);
      }
      ctx.stroke();
    }

    // 原木干裂微缝与节疤
    if (rand() > 0.25) {
      const kx = 80 + rand() * (w - 160);
      const ky = logY + logH * (0.3 + rand() * 0.4);
      for (let ring = 1; ring <= 3; ring++) {
        ctx.strokeStyle = `rgba(14, 7, 3, ${0.32 / ring})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 14 * ring, 5.5 * ring, (rand() - 0.5) * 0.18, 0, TAU);
        ctx.stroke();
      }
    }

    // 浅米灰泥灰填缝条（Chinking）+ 粗灰泥颗粒 + 上下深暗接缝 AO（加宽至 16px 提亮米灰增强原木对比）
    const cy = y - chinkH * 0.5;
    const chinkGrad = ctx.createLinearGradient(0, cy, 0, cy + chinkH);
    chinkGrad.addColorStop(0.0, "#a89d8c");
    chinkGrad.addColorStop(0.5, "#e6ddd0");
    chinkGrad.addColorStop(1.0, "#a49887");
    ctx.fillStyle = chinkGrad;
    ctx.fillRect(0, Math.max(0, cy), w, chinkH);
    for (let g = 0; g < 320; g++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255, 250, 240, 0.28)" : "rgba(62, 52, 42, 0.22)";
      ctx.fillRect(rand() * w, Math.max(0, cy) + rand() * chinkH, 2 + rand() * 4, 1.5 + rand() * 2.5);
    }
    // 泥灰紧贴原木上下边缘的深暗接缝 AO
    ctx.fillStyle = "rgba(8, 4, 2, 0.90)";
    ctx.fillRect(0, logY - 1, w, 3);
    ctx.fillRect(0, logY + logH - 2, w, 3);
  }
}

// 3. 粗凿壁炉岩石与凹陷灰缝
function drawStoneWall(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  ctx.fillStyle = "#3c3934"; // 凹陷灰浆
  ctx.fillRect(0, 0, w, h);
  const rows = 9;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -45;
    while (x < w + 60) {
      const sw = 95 + rand() * 115;
      const sh = rh - 8 - rand() * 5;
      const y = r * rh + 4 + rand() * 3;
      const g = 78 + Math.floor(rand() * 44);
      const warm = Math.floor((rand() - 0.35) * 18);
      ctx.fillStyle = `rgb(${g + warm}, ${g + Math.floor(warm * 0.5)}, ${g - 6})`;
      ctx.beginPath();
      ctx.roundRect(x + 4, y, sw - 8, sh, 8);
      ctx.fill();
      // 凿面颗粒与阴影
      for (let s = 0; s < 32; s++) {
        ctx.fillStyle = rand() > 0.5
          ? `rgba(220, 210, 195, ${0.04 + rand() * 0.08})`
          : `rgba(18, 16, 14, ${0.06 + rand() * 0.12})`;
        ctx.fillRect(x + 8 + rand() * (sw - 16), y + 4 + rand() * (sh - 8), 2 + rand() * 8, 2 + rand() * 5);
      }
      x += sw;
    }
  }
}

// 4. 复古浓郁大尺寸波斯编织地毯（深酒红底 + 靛蓝暖金双层繁复边框 + 中央菱形徽章与四角花蔓 + 细腻织物肌理）
function drawWoolRug(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  // 浓郁复古深酒红羊毛底色
  ctx.fillStyle = "#6c1a22";
  ctx.fillRect(0, 0, w, h);

  // 多层经典波斯边框（最外暗金 → 宽靛蓝卷草带 → 奶金细线 → 深绿内带）
  ctx.strokeStyle = "#c89b4a";
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.strokeStyle = "#1c2d42";
  ctx.lineWidth = 48;
  ctx.strokeRect(56, 56, w - 112, h - 112);

  // 靛蓝边带上的重复暖金小菱花饰
  ctx.fillStyle = "#d9af5e";
  ctx.strokeStyle = "#9c2a2e";
  ctx.lineWidth = 2;
  const stepB = 42;
  for (let x = 68; x <= w - 68; x += stepB) {
    for (const y of [56, h - 56]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 12); ctx.lineTo(x + 12, y); ctx.lineTo(x, y + 12); ctx.lineTo(x - 12, y); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }
  for (let y = 68; y <= h - 68; y += stepB) {
    for (const x of [56, w - 56]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 12); ctx.lineTo(x + 12, y); ctx.lineTo(x, y + 12); ctx.lineTo(x - 12, y); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }

  ctx.strokeStyle = "#e6cfa2";
  ctx.lineWidth = 6;
  ctx.strokeRect(86, 86, w - 172, h - 172);
  ctx.strokeStyle = "#1f4734";
  ctx.lineWidth = 16;
  ctx.strokeRect(102, 102, w - 204, h - 204);
  ctx.strokeStyle = "#cfa454";
  ctx.lineWidth = 4;
  ctx.strokeRect(116, 116, w - 232, h - 232);

  // 四角波斯角隅纹（Spandrels）
  const corners = [[120, 120, 1, 1], [w - 120, 120, -1, 1], [120, h - 120, 1, -1], [w - 120, h - 120, -1, -1]];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.fillStyle = "#1d3046";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + sx * 126, cy);
    ctx.quadraticCurveTo(cx + sx * 48, cy + sy * 48, cx, cy + sy * 126);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#d9b060";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // 内场繁复底纹（暗金蔓草格栅）
  ctx.strokeStyle = "rgba(218, 174, 96, 0.24)";
  ctx.lineWidth = 2.5;
  for (let cy = 180; cy <= h - 180; cy += 76) {
    for (let cx = 180; cx <= w - 180; cx += 76) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 26); ctx.lineTo(cx + 26, cy); ctx.lineTo(cx, cy + 26); ctx.lineTo(cx - 26, cy); ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = "rgba(232, 200, 134, 0.28)";
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 中央经典波斯大菱形徽章（Medallion）
  const mx = w * 0.5, my = h * 0.5;
  const drawDiamond = (rx, ry, fill, stroke, lw) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(mx, my - ry);
    ctx.quadraticCurveTo(mx + rx * 0.45, my - ry * 0.45, mx + rx, my);
    ctx.quadraticCurveTo(mx + rx * 0.45, my + ry * 0.45, mx, my + ry);
    ctx.quadraticCurveTo(mx - rx * 0.45, my + ry * 0.45, mx - rx, my);
    ctx.quadraticCurveTo(mx - rx * 0.45, my - ry * 0.45, mx, my - ry);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  drawDiamond(w * 0.24, h * 0.24, "#1b2e44", "#ddb464", 6);
  drawDiamond(w * 0.16, h * 0.16, "#7b1e28", "#ecd298", 4);
  drawDiamond(w * 0.08, h * 0.08, "#224a36", "#e4be6c", 3);

  // 编织经纬肌理与温暖羊毛绒毛噪点
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? "rgba(28, 12, 10, 0.11)" : "rgba(255, 240, 214, 0.05)";
    ctx.fillRect(0, y, w, 1.5);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? "rgba(28, 12, 10, 0.07)" : "rgba(255, 240, 214, 0.035)";
    ctx.fillRect(x, 0, 1.5, h);
  }
  for (let i = 0; i < 20000; i++) {
    ctx.fillStyle = rand() > 0.5
      ? `rgba(24, 10, 10, ${0.04 + rand() * 0.08})`
      : `rgba(255, 238, 208, ${0.03 + rand() * 0.06})`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
}

// 5. 厚麻布/羊毛布艺（沙发、窗帘、抱枕）
function drawLinen(ctx, w, h, seed, baseHex = "#b9ae9e") {
  const rand = rngFactory(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = `rgba(30, 22, 16, ${0.03 + rand() * 0.05})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 2) {
    ctx.fillStyle = `rgba(255, 250, 240, ${0.025 + rand() * 0.045})`;
    ctx.fillRect(x, 0, 1, h);
  }
}

// 6. 针织格纹毛毯（红绿暖米色北欧格子）
function drawPlaid(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  ctx.fillStyle = "#7a2326";
  ctx.fillRect(0, 0, w, h);
  const bands = [
    [0, 64, "rgba(24, 58, 42, 0.72)"],
    [160, 44, "rgba(24, 58, 42, 0.72)"],
    [320, 64, "rgba(24, 58, 42, 0.72)"],
    [92, 10, "rgba(225, 204, 168, 0.78)"],
    [250, 10, "rgba(225, 204, 168, 0.78)"],
    [418, 10, "rgba(225, 204, 168, 0.78)"],
  ];
  for (const [pos, bw, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(pos, 0, bw, h);
    ctx.fillRect(0, pos, w, bw);
  }
  for (let i = 0; i < 8000; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,245,230,0.05)" : "rgba(15,5,5,0.07)";
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
}

// 7. 做旧复古皮革
function drawLeather(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  ctx.fillStyle = "#5b3421";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const x = rand() * w, y = rand() * h, r = 1.5 + rand() * 4.5;
    ctx.fillStyle = rand() > 0.48
      ? `rgba(128, 76, 46, ${0.04 + rand() * 0.08})`
      : `rgba(28, 14, 7, ${0.05 + rand() * 0.1})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
}

// 8. 复古水彩风《初雪山谷》雪山极光木屋画作（挂壁炉上方木框）
function drawPainting(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  // 暖米白水彩棉纸底色 + 卡纸内衬
  ctx.fillStyle = "#ebe0cb";
  ctx.fillRect(0, 0, w, h);
  const pad = 22;
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.clip();

  // 深靛蓝冬夜水彩天空渐变
  const sky = ctx.createLinearGradient(0, pad, 0, h * 0.68);
  sky.addColorStop(0, "#0c1b30");
  sky.addColorStop(0.45, "#19334d");
  sky.addColorStop(0.82, "#355a6e");
  sky.addColorStop(1, "#7b98a6");
  ctx.fillStyle = sky;
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  // 水彩晕染极光丝带（翡翠绿 + 冰青 + 淡紫罗兰）
  for (let b = 0; b < 3; b++) {
    const aurG = ctx.createLinearGradient(0, h * (0.14 + b * 0.06), 0, h * (0.44 + b * 0.04));
    aurG.addColorStop(0, "rgba(148, 86, 188, 0.0)");
    aurG.addColorStop(0.28, b === 1 ? "rgba(148, 92, 198, 0.34)" : "rgba(62, 195, 178, 0.30)");
    aurG.addColorStop(0.66, "rgba(92, 232, 168, 0.44)");
    aurG.addColorStop(1, "rgba(92, 232, 168, 0.0)");
    ctx.fillStyle = aurG;
    ctx.beginPath();
    ctx.moveTo(pad, h * 0.46);
    for (let x = pad; x <= w - pad; x += 24) {
      const u = (x - pad) / (w - pad * 2);
      const yTop = h * (0.15 + b * 0.05) + Math.sin(u * 5.2 + b * 1.4) * 26 + Math.cos(u * 9.0 - b) * 10;
      ctx.lineTo(x, yTop);
    }
    ctx.lineTo(w - pad, h * 0.48);
    ctx.closePath();
    ctx.fill();
  }

  // 点点星光
  for (let i = 0; i < 65; i++) {
    const sx = pad + rand() * (w - pad * 2);
    const sy = pad + rand() * (h * 0.42);
    ctx.fillStyle = `rgba(245, 248, 255, ${0.35 + rand() * 0.55})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 0.8 + rand() * 1.5, 0, TAU);
    ctx.fill();
  }

  // 远层阿尔卑斯水彩冰川山脉（柔和宽阔的自然三峰剪影 + 连贯水彩积雪斜面，绝无锯齿）
  const mtBack = [[0.0, 0.56], [0.18, 0.36], [0.34, 0.47], [0.54, 0.30], [0.72, 0.46], [0.88, 0.35], [1.0, 0.52]];
  ctx.fillStyle = "#263c52";
  ctx.beginPath();
  ctx.moveTo(pad, h);
  for (const [ux, uy] of mtBack) ctx.lineTo(pad + ux * (w - pad * 2), uy * h);
  ctx.lineTo(w - pad, h);
  ctx.closePath();
  ctx.fill();

  // 连贯柔和的向光面水彩雪坡（大笔触渐变铺雪，告别规则小三角）
  const snowSlopeGrad = ctx.createLinearGradient(0, h * 0.28, 0, h * 0.62);
  snowSlopeGrad.addColorStop(0, "rgba(232, 241, 249, 0.82)");
  snowSlopeGrad.addColorStop(0.65, "rgba(182, 206, 224, 0.42)");
  snowSlopeGrad.addColorStop(1, "rgba(120, 152, 176, 0.0)");
  ctx.fillStyle = snowSlopeGrad;
  for (const [px, py, rx, ry] of [
    [0.18, 0.36, 0.33, 0.56],
    [0.54, 0.30, 0.72, 0.55],
    [0.88, 0.35, 1.00, 0.56],
  ]) {
    const x0 = pad + px * (w - pad * 2), y0 = py * h;
    const x1 = pad + rx * (w - pad * 2), y1 = ry * h;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.55, y0 + (y1 - y0) * 0.38, x1, y1);
    ctx.lineTo(x0 - 18, y1 + 8);
    ctx.quadraticCurveTo(x0 - 4, y0 + (y1 - y0) * 0.48, x0, y0);
    ctx.closePath();
    ctx.fill();
  }

  // 山谷厚雪坡与冰封河湾
  const snowGrad = ctx.createLinearGradient(0, h * 0.58, 0, h - pad);
  snowGrad.addColorStop(0, "#dce6ee");
  snowGrad.addColorStop(0.55, "#bcccd8");
  snowGrad.addColorStop(1, "#8ca2b4");
  ctx.fillStyle = snowGrad;
  ctx.beginPath();
  ctx.moveTo(pad, h * 0.64);
  ctx.bezierCurveTo(w * 0.32, h * 0.56, w * 0.66, h * 0.72, w - pad, h * 0.60);
  ctx.lineTo(w - pad, h - pad);
  ctx.lineTo(pad, h - pad);
  ctx.closePath();
  ctx.fill();

  // 冰封小河倒映极光青色
  ctx.fillStyle = "rgba(92, 165, 178, 0.52)";
  ctx.beginPath();
  ctx.moveTo(w * 0.42, h * 0.64);
  ctx.bezierCurveTo(w * 0.54, h * 0.72, w * 0.35, h * 0.84, w * 0.62, h - pad);
  ctx.lineTo(w * 0.82, h - pad);
  ctx.bezierCurveTo(w * 0.56, h * 0.82, w * 0.68, h * 0.72, w * 0.50, h * 0.64);
  ctx.closePath();
  ctx.fill();

  // 山麓墨绿积雪松林
  for (let i = 0; i < 46; i++) {
    const px = pad + 10 + rand() * (w - pad * 2 - 20);
    const py = h * 0.62 + rand() * (h * 0.26);
    const ph = 18 + rand() * 36;
    ctx.fillStyle = rand() > 0.4 ? "#172d28" : "#213c35";
    ctx.beginPath();
    ctx.moveTo(px, py - ph);
    ctx.lineTo(px - ph * 0.26, py);
    ctx.lineTo(px + ph * 0.26, py);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(235, 244, 250, 0.62)";
    ctx.beginPath();
    ctx.moveTo(px, py - ph);
    ctx.lineTo(px - ph * 0.14, py - ph * 0.48);
    ctx.lineTo(px + ph * 0.14, py - ph * 0.48);
    ctx.closePath();
    ctx.fill();
  }

  // 前景左侧守灯人小木屋 + 亮起暖窗与炊烟
  const cx = w * 0.28, cy = h * 0.76;
  ctx.fillStyle = "#5a3924";
  ctx.fillRect(cx - 26, cy - 22, 52, 30);
  // 覆雪双坡屋顶
  ctx.fillStyle = "#eef4f8";
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy - 20);
  ctx.lineTo(cx, cy - 44);
  ctx.lineTo(cx + 34, cy - 20);
  ctx.closePath();
  ctx.fill();
  // 暖琥珀窗光晕
  const winGlow = ctx.createRadialGradient(cx, cy - 8, 2, cx, cy - 8, 34);
  winGlow.addColorStop(0, "rgba(255, 206, 118, 0.85)");
  winGlow.addColorStop(1, "rgba(255, 166, 72, 0)");
  ctx.fillStyle = winGlow;
  ctx.fillRect(cx - 38, cy - 42, 76, 72);
  ctx.fillStyle = "#ffd98c";
  ctx.fillRect(cx - 14, cy - 13, 10, 10);
  ctx.fillRect(cx + 5, cy - 13, 10, 10);

  // 水彩画纸纹理噪点
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(255, 250, 240, 0.045)" : "rgba(25, 20, 18, 0.045)";
    ctx.fillRect(pad + rand() * (w - pad * 2), pad + rand() * (h - pad * 2), 2, 2);
  }
  ctx.restore();

  // 卡纸内边烫金细框
  ctx.strokeStyle = "rgba(138, 104, 58, 0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
}

// 10. 接地接触暗影贴图（边缘严格归零的平滑径向暖黑渐变，彻底无矩形框接缝）
function drawContactShadow(ctx, w, h) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const ny = (y / (h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const nx = (x / (w - 1)) * 2 - 1;
      const r = Math.min(1, Math.hypot(nx, ny));
      // 距离边界 0.92 即平滑归零，杜绝任何边缘裁切硬线
      const falloff = r >= 0.92 ? 0 : Math.pow(1 - r / 0.92, 2.35);
      const idx = (y * w + x) * 4;
      d[idx] = 10;
      d[idx + 1] = 6;
      d[idx + 2] = 4;
      d[idx + 3] = Math.round(falloff * 185);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// 9. 带 Alpha 透明通道的真实松针枝片（用于圣诞树 InstancedMesh 针叶簇）
function drawNeedleFrond(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  // 中央木质细枝
  ctx.strokeStyle = "#3a2617";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.96);
  ctx.lineTo(w / 2, h * 0.08);
  ctx.stroke();

  const rand = rngFactory(919);
  for (let i = 0; i < 110; i++) {
    const t = i / 110;
    const y = h * (0.94 - t * 0.86);
    const spread = (1 - t * 0.78) * (w * 0.44);
    for (const side of [-1, 1]) {
      const ang = side * (0.48 + rand() * 0.42);
      const len = spread * (0.62 + rand() * 0.48);
      const tipX = w / 2 + Math.sin(ang) * len;
      const tipY = y - Math.cos(ang) * len * 0.75;
      const g = 52 + Math.floor(t * 36 + rand() * 24);
      ctx.strokeStyle = `rgb(${Math.floor(g * 0.36)}, ${g}, ${Math.floor(g * 0.56)})`;
      ctx.lineWidth = 2.6 + (1 - t) * 1.4;
      ctx.beginPath();
      ctx.moveTo(w / 2, y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
    }
  }
}

function drawGlow(ctx, w, h) {
  // Round 48: 严格将径向光晕收在内切半径 45% 内且外沿归零为全黑透明，彻底杜绝 Additive Sprite 方形亮框穿帮
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.45);
  g.addColorStop(0.0, "rgba(255,248,225,1)");
  g.addColorStop(0.20, "rgba(255,212,138,0.82)");
  g.addColorStop(0.52, "rgba(255,154,68,0.24)");
  g.addColorStop(0.84, "rgba(180,82,20,0.03)");
  g.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// Round 48: 手拉坯窑变粗陶/冰裂釉面贴图（消除书架陶瓶塑料黏土感）
function drawArtisanCeramic(ctx, w, h, seed, baseHex, glazeHex, speckHex) {
  const rand = rngFactory(seed);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, glazeHex);
  bg.addColorStop(0.42, baseHex);
  bg.addColorStop(1.0, speckHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 手工拉坯横向细旋纹
  for (let y = 0; y < h; y += 3) {
    const a = 0.04 + rand() * 0.08;
    ctx.fillStyle = y % 6 === 0 ? `rgba(255,244,226,${a})` : `rgba(24,14,8,${a * 1.15})`;
    ctx.fillRect(0, y, w, 1 + (y % 4 === 0 ? 1 : 0));
  }
  // 窑变矿砂斑点与自然釉泪
  for (let i = 0; i < 620; i++) {
    const px = rand() * w, py = rand() * h;
    const r = 0.7 + rand() * 2.1;
    ctx.fillStyle = i % 3 === 0 ? `rgba(42,26,18,${0.12 + rand() * 0.16})` : `rgba(245,232,206,${0.08 + rand() * 0.14})`;
    ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
  }
  // 细冰裂暗纹
  ctx.strokeStyle = "rgba(48,30,18,0.16)";
  ctx.lineWidth = 0.8;
  for (let k = 0; k < 28; k++) {
    let x = rand() * w, y = rand() * h;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 44;
      y += (rand() - 0.3) * 38;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawPaper(ctx, w, h, seed) {
  const rand = rngFactory(seed);
  // 复古暖米旧纸底色（适度压低亮度防止室内暖光下过曝死白）
  ctx.fillStyle = "#c9b592";
  ctx.fillRect(0, 0, w, h);
  // 纸张边缘做旧暗角
  const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w * 0.65);
  vig.addColorStop(0, "rgba(255, 246, 224, 0.12)");
  vig.addColorStop(1, "rgba(92, 66, 38, 0.28)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(86, 62, 36, 0.07)" : "rgba(245, 232, 205, 0.06)";
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  // 复古装帧边框与手绘小雪屋插画 + 清晰深棕墨水手写文字排版
  ctx.strokeStyle = "rgba(88, 56, 30, 0.52)";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = "rgba(138, 98, 46, 0.40)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  // 上半部淡彩钢笔插画框（极光雪山与守灯人木屋速写）
  const bx = 52, by = 52, bw = w - 104, bh = 165;
  ctx.fillStyle = "rgba(38, 66, 86, 0.26)";
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = "rgba(74, 48, 26, 0.58)";
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  // 钢笔雪山与木屋线条
  ctx.strokeStyle = "rgba(42, 32, 24, 0.72)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(bx + 10, by + bh - 26);
  ctx.lineTo(bx + bw * 0.28, by + 42);
  ctx.lineTo(bx + bw * 0.48, by + 98);
  ctx.lineTo(bx + bw * 0.72, by + 34);
  ctx.lineTo(bx + bw - 10, by + bh - 26);
  ctx.stroke();
  ctx.fillStyle = "rgba(196, 132, 54, 0.55)";
  ctx.fillRect(bx + bw * 0.42, by + bh - 54, 44, 28);
  ctx.fillStyle = "rgba(78, 46, 26, 0.85)";
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.42 - 8, by + bh - 54);
  ctx.lineTo(bx + bw * 0.42 + 22, by + bh - 76);
  ctx.lineTo(bx + bw * 0.42 + 52, by + bh - 54);
  ctx.closePath();
  ctx.fill();

  // 下半部深棕墨水章节标题与段落文字
  ctx.fillStyle = "rgba(56, 34, 18, 0.86)";
  ctx.fillRect(56, 244, bw * 0.54, 9);
  ctx.fillStyle = "rgba(128, 72, 36, 0.65)";
  ctx.fillRect(56, 262, bw * 0.32, 4);
  ctx.fillStyle = "rgba(58, 38, 22, 0.62)";
  for (let y = 286; y < h - 56; y += 20) {
    const lineW = (y % 60 === 26 ? bw * 0.68 : bw - 16 - rand() * 52);
    ctx.fillRect(56, y, Math.max(80, lineW), 4);
  }
}

export function createProceduralTextures({ lowSpec = false } = {}) {
  // Round 19: 手机流畅档恢复 512 底图 / aniso=4 节省约 60MB 显存并提升室内帧率，纸张文字贴图保持 512 高清可读
  const hi = lowSpec ? 512 : 1024;
  const mid = lowSpec ? 256 : 512;
  const pbrHi = lowSpec ? 256 : 512;
  const pbrMid = lowSpec ? 128 : 256;
  const aniso = lowSpec ? 4 : 8;

  const oak = buildPBRSet(hi, hi, (c, w, h) => drawOakFloor(c, w, h, 17), {
    repeatX: 2.2, repeatY: 2.2, normalStrength: 2.5, roughMin: 0.44, roughMax: 0.88, pbrDim: pbrHi, anisotropy: aniso,
  });
  const wall = buildPBRSet(hi, hi, (c, w, h) => drawSpruceWall(c, w, h, 29), {
    repeatX: 2.0, repeatY: 1.35, normalStrength: 3.4, roughMin: 0.54, roughMax: 0.94, pbrDim: pbrHi, anisotropy: aniso,
  });
  const stone = buildPBRSet(hi, hi, (c, w, h) => drawStoneWall(c, w, h, 37), {
    repeatX: 1.4, repeatY: 1.8, normalStrength: 3.8, roughMin: 0.78, roughMax: 0.98, pbrDim: pbrHi, anisotropy: aniso,
  });
  const rug = buildPBRSet(hi, hi, (c, w, h) => drawWoolRug(c, w, h, 41), {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
    normalStrength: 2.8, roughMin: 0.84, roughMax: 0.99, pbrDim: pbrHi, anisotropy: aniso,
  });
  const linen = buildPBRSet(mid, mid, (c, w, h) => drawLinen(c, w, h, 53, "#c4b8a6"), {
    repeatX: 2.2, repeatY: 2.2, normalStrength: 2.0, roughMin: 0.82, roughMax: 0.98, pbrDim: pbrMid, anisotropy: aniso,
  });
  const plaid = buildPBRSet(mid, mid, (c, w, h) => drawPlaid(c, w, h, 61), {
    repeatX: 1.5, repeatY: 1.5, normalStrength: 2.0, roughMin: 0.84, roughMax: 0.98, pbrDim: pbrMid, anisotropy: aniso,
  });
  const leather = buildPBRSet(mid, mid, (c, w, h) => drawLeather(c, w, h, 71), {
    repeatX: 2.0, repeatY: 2.0, normalStrength: 2.2, roughMin: 0.46, roughMax: 0.68, pbrDim: pbrMid, anisotropy: aniso,
  });
  const paper = buildPBRSet(512, 512, (c, w, h) => drawPaper(c, w, h, 83), {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
    normalStrength: 1.2, roughMin: 0.82, roughMax: 0.96, pbrDim: 256, anisotropy: aniso,
  });

  const needleCanvas = makeCanvas(lowSpec ? 192 : 256, lowSpec ? 192 : 256, drawNeedleFrond);
  const needleMap = wrapTex(needleCanvas, {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: aniso,
  });
  // Round 48: 为室内圣诞树松针与花环枝片补齐真实法线图，消除平面反光
  const needlePbr = buildPBRSet(lowSpec ? 192 : 256, lowSpec ? 192 : 256, drawNeedleFrond, {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
    normalStrength: 3.2, roughMin: 0.72, roughMax: 0.94, pbrDim: lowSpec ? 128 : 256, anisotropy: aniso,
  });
  const needleNormalMap = needlePbr.normalMap;
  const ceramicTerracottaPbr = buildPBRSet(256, 256, (c, w, h) => drawArtisanCeramic(c, w, h, 109, "#8c4a32", "#a96444", "#5c2e1f"), {
    repeatX: 2, repeatY: 1, normalStrength: 2.2, roughMin: 0.52, roughMax: 0.88, pbrDim: 256, anisotropy: aniso,
  });
  const ceramicWarmPbr = buildPBRSet(256, 256, (c, w, h) => drawArtisanCeramic(c, w, h, 127, "#cfc2ab", "#e3d9c6", "#9a8a70"), {
    repeatX: 2, repeatY: 1, normalStrength: 1.8, roughMin: 0.36, roughMax: 0.72, pbrDim: 256, anisotropy: aniso,
  });
  const painting = wrapTex(makeCanvas(lowSpec ? 512 : 768, lowSpec ? 342 : 512, (c, w, h) => drawPainting(c, w, h, 97)), {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: aniso,
  });
  // Round 43: 异步无闪替换为 19 世纪古典北欧厚涂油画《初雪山谷》（兼容单文件 data URL 内联）
  try {
    const paintSrc = (typeof window !== "undefined" && window.__FSV_PHOTO_ASSETS?.mantelPainting)
      || "./assets/photos/mantel_oil_painting.webp?v=20261224r43";
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      painting.image = img;
      painting.colorSpace = THREE.SRGBColorSpace;
      painting.needsUpdate = true;
    };
    img.src = paintSrc;
  } catch (_) {}

  // Round 45: 高清写实木屋室内 PBR 贴图加载助手（优先读离线单文件 data URL，异步无闪替换程序化占位）
  const CABIN_TEX_VER = "v=20261224r45";
  const bindCabinAsset = (tex, key, file, isLinear = false) => {
    try {
      const src = (typeof window !== "undefined" && window.__FSV_CABIN_INDOOR_ASSETS?.[key])
        || `./assets/cabin_indoor/${file}?${CABIN_TEX_VER}`;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        tex.image = img;
        tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        tex.needsUpdate = true;
      };
      img.src = src;
    } catch (_) {}
    return tex;
  };
  const makeSolidPlaceholder = (hex, opts = {}) => {
    const c = makeCanvas(4, 4, (ctx, w, h) => {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, w, h);
    });
    return wrapTex(c, opts);
  };

  // 1) 原木 + 粗灰泥内墙（对齐 PBR：world-scale UV 平铺，故贴图 repeat 置 1,1）
  wall.map.repeat.set(1, 1);
  wall.normalMap.repeat.set(1, 1);
  wall.roughnessMap.repeat.set(1, 1);
  wall.ormMap = makeSolidPlaceholder("#d8b000", { repeatX: 1, repeatY: 1, linear: true, anisotropy: aniso });
  wall.ormMap.channel = 0;
  bindCabinAsset(wall.map, "spruce_log_wall_albedo", "spruce_log_wall_albedo.webp", false);
  bindCabinAsset(wall.normalMap, "spruce_log_wall_normal", "spruce_log_wall_normal.webp", true);
  bindCabinAsset(wall.ormMap, "spruce_log_wall_orm", "spruce_log_wall_orm.webp", true);

  // 2) 复古祖母墨绿手刷企口护墙板（对齐 PBR）
  const wainscot = {
    map: makeSolidPlaceholder("#1e4b35", { repeatX: 1, repeatY: 1, linear: false, anisotropy: aniso }),
    normalMap: makeSolidPlaceholder("#8080ff", { repeatX: 1, repeatY: 1, linear: true, anisotropy: aniso }),
    ormMap: makeSolidPlaceholder("#dc9600", { repeatX: 1, repeatY: 1, linear: true, anisotropy: aniso }),
  };
  wainscot.ormMap.channel = 0;
  bindCabinAsset(wainscot.map, "wainscot_green_albedo", "wainscot_green_albedo.webp", false);
  bindCabinAsset(wainscot.normalMap, "wainscot_green_normal", "wainscot_green_normal.webp", true);
  bindCabinAsset(wainscot.ormMap, "wainscot_green_orm", "wainscot_green_orm.webp", true);

  // 3) 16 本北欧古典精装书脊 + 底部泛黄书页切口图集（对齐 Normal + Roughness）
  const bookAtlas = {
    map: makeSolidPlaceholder("#5a3228", {
      wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, linear: false, anisotropy: aniso,
    }),
    normalMap: makeSolidPlaceholder("#8080ff", {
      wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, linear: true, anisotropy: aniso,
    }),
    roughnessMap: makeSolidPlaceholder("#b8b8b8", {
      wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, linear: true, anisotropy: aniso,
    }),
  };
  bindCabinAsset(bookAtlas.map, "book_atlas_albedo", "book_atlas_albedo.webp", false);
  bindCabinAsset(bookAtlas.normalMap, "book_atlas_normal", "book_atlas_normal.webp", true);
  bindCabinAsset(bookAtlas.roughnessMap, "book_atlas_roughness", "book_atlas_roughness.webp", true);

  // 4) 19 世纪复古铜版水彩《初雪山谷》真实高程地形测绘图
  const valleyMap = makeSolidPlaceholder("#dfd0b4", {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, linear: false, anisotropy: aniso,
  });
  bindCabinAsset(valleyMap, "valley_topo_map", "valley_topo_map.webp", false);

  const glow = wrapTex(makeCanvas(128, 128, drawGlow), {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, linear: true,
  });
  const contactShadow = wrapTex(makeCanvas(256, 256, drawContactShadow), {
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, linear: false,
  });

  return {
    oak,
    wall,
    wainscot,
    bookAtlas,
    valleyMap,
    stone,
    rug,
    linen,
    plaid,
    leather,
    paper,
    needleMap,
    needleNormalMap,
    ceramicTerracottaPbr,
    ceramicWarmPbr,
    painting,
    glow,
    contactShadow,
  };
}
