// 《初雪山谷》蓝晒扉页 / 空瓶待机态（纯原生 Canvas 2D 零 GC 粒子系统，严禁引入 p5.js 或外部库）
// 普鲁士蓝粗纹亚麻底 + 极简白线玻璃瓶 + 有机递归枯枝 + 刹那绽白花 + 流星光尾垂落化星尘

const MAX_PETALS = 132;
const TRAIL_LEN = 10; // 8-12 点历史轨迹队列（零 GC 定长环缓冲）
const MAX_DUST = 72;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildPrussianLinenCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(2, Math.floor(w));
  c.height = Math.max(2, Math.floor(h));
  const g = c.getContext("2d");

  // 普鲁士深蓝渐变底（#0B2742 -> #133B63）
  const bg = g.createRadialGradient(w * 0.50, h * 0.44, Math.min(w, h) * 0.06, w * 0.50, h * 0.50, Math.max(w, h) * 0.78);
  bg.addColorStop(0, "#15416b");
  bg.addColorStop(0.54, "#103254");
  bg.addColorStop(1, "#081c31");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // 粗纹亚麻布经纬织感（离屏一次性烘焙，运行时零开销）
  const rnd = makeRng(20261222);
  g.lineWidth = 1;
  for (let y = 0; y < h; y += 3) {
    const a = 0.018 + rnd() * 0.028;
    g.strokeStyle = y % 6 === 0 ? `rgba(210, 232, 250, ${a})` : `rgba(5, 16, 28, ${a * 1.4})`;
    g.beginPath();
    g.moveTo(0, y + 0.5);
    g.lineTo(w, y + 0.5);
    g.stroke();
  }
  for (let x = 0; x < w; x += 4) {
    const a = 0.014 + rnd() * 0.024;
    g.strokeStyle = x % 8 === 0 ? `rgba(205, 228, 248, ${a})` : `rgba(4, 14, 24, ${a * 1.3})`;
    g.beginPath();
    g.moveTo(x + 0.5, 0);
    g.lineTo(x + 0.5, h);
    g.stroke();
  }
  // 蓝晒药液手工涂刷微斑
  for (let i = 0; i < 18; i++) {
    const sx = rnd() * w;
    const sy = rnd() * h;
    const sr = 40 + rnd() * 110;
    const rg = g.createRadialGradient(sx, sy, 4, sx, sy, sr);
    rg.addColorStop(0, i % 2 === 0 ? "rgba(28, 86, 138, 0.08)" : "rgba(6, 19, 34, 0.11)");
    rg.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = rg;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
  }

  // 柔和蓝晒显影暗角与极淡细白内框线
  const vig = g.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4, 13, 24, 0.56)");
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);

  g.strokeStyle = "rgba(222, 238, 252, 0.16)";
  g.lineWidth = 1;
  g.strokeRect(14.5, 14.5, w - 29, h - 29);
  return c;
}

export function createCyanotypeCanvas(canvas, { onBloomSound = null } = {}) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const reducedMotion = typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let width = 640;
  let height = 560;
  let dpr = 1;
  let linenBg = null;

  // 递归分叉枯枝数据结构（按画布归一化，尺寸变化时重建）
  let segments = [];
  let tipAnchors = [];

  // 零 GC 花瓣与轨迹状态数组
  // state: 0=idle, 1=swelling, 2=dwelling, 3=falling
  const pState = new Uint8Array(MAX_PETALS);
  const pTipIdx = new Uint16Array(MAX_PETALS);
  const pOx = new Float32Array(MAX_PETALS);
  const pOy = new Float32Array(MAX_PETALS);
  const pX = new Float32Array(MAX_PETALS);
  const pY = new Float32Array(MAX_PETALS);
  const pVx = new Float32Array(MAX_PETALS);
  const pVy = new Float32Array(MAX_PETALS);
  const pAge = new Float32Array(MAX_PETALS);
  const pDelay = new Float32Array(MAX_PETALS);
  const pDwell = new Float32Array(MAX_PETALS);
  const pSize = new Float32Array(MAX_PETALS);
  const pPhase = new Float32Array(MAX_PETALS);
  const pAlpha = new Float32Array(MAX_PETALS);
  const pTrailX = new Float32Array(MAX_PETALS * TRAIL_LEN);
  const pTrailY = new Float32Array(MAX_PETALS * TRAIL_LEN);
  const pTrailCount = new Uint8Array(MAX_PETALS);

  // 瓶底星尘粒子（零 GC）
  const dActive = new Uint8Array(MAX_DUST);
  const dX = new Float32Array(MAX_DUST);
  const dY = new Float32Array(MAX_DUST);
  const dVx = new Float32Array(MAX_DUST);
  const dVy = new Float32Array(MAX_DUST);
  const dLife = new Float32Array(MAX_DUST);
  const dMaxLife = new Float32Array(MAX_DUST);
  let dustCursor = 0;

  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let bloomCount = 0;
  let autoBloomTimer = null;

  function vaseMetrics() {
    const cx = width * 0.50;
    const baseY = height * 0.865;
    const vaseH = Math.min(height * 0.30, 178);
    const neckY = baseY - vaseH;
    const neckW = Math.min(width * 0.044, 24);
    const bellyW = Math.min(width * 0.125, 68);
    return { cx, baseY, vaseH, neckY, neckW, bellyW };
  }

  function rebuildBranches() {
    segments = [];
    tipAnchors = [];
    const { cx, neckY } = vaseMetrics();
    const scale = Math.min(width, height) / 560;
    const rnd = makeRng(88421);

    function grow(x0, y0, angle, len, thick, depth, rootIdx) {
      const x1 = x0 + Math.cos(angle) * len;
      const y1 = y0 + Math.sin(angle) * len;
      const ctrlX = (x0 + x1) * 0.5 + (rnd() - 0.5) * len * 0.18;
      const ctrlY = (y0 + y1) * 0.5 + (rnd() - 0.5) * len * 0.14;
      segments.push({ x0, y0, ctrlX, ctrlY, x1, y1, thick, depth, rootIdx });

      if (depth >= 2) {
        tipAnchors.push({ x: x1, y: y1, rootIdx, depth });
        // 在中段也点缀少量花芽锚点
        if (depth >= 3) {
          tipAnchors.push({ x: (x0 + x1) * 0.5, y: (y0 + y1) * 0.5, rootIdx, depth });
        }
      }
      if (depth >= 4 || len < 14 * scale) return;

      const forks = depth === 0 ? 2 : (rnd() > 0.34 ? 2 : 3);
      for (let f = 0; f < forks; f++) {
        const spread = (f - (forks - 1) * 0.5) * (0.44 + rnd() * 0.24) + (rnd() - 0.5) * 0.14;
        const childLen = len * (0.66 + rnd() * 0.16);
        const startT = f === 0 ? 0.96 : (0.62 + rnd() * 0.32);
        const sx = x0 + (x1 - x0) * startT;
        const sy = y0 + (y1 - y0) * startT;
        grow(sx, sy, angle + spread, childLen, thick * 0.66, depth + 1, rootIdx);
      }
    }

    // 4 根自然优雅探出窄口玻璃瓶的枯枝
    const roots = [
      { ox: -5 * scale, ang: -Math.PI * 0.63, len: 108 * scale, thick: 4.0 * scale },
      { ox: -1 * scale, ang: -Math.PI * 0.52, len: 122 * scale, thick: 4.3 * scale },
      { ox: 4 * scale, ang: -Math.PI * 0.41, len: 112 * scale, thick: 3.9 * scale },
      { ox: 7 * scale, ang: -Math.PI * 0.32, len: 86 * scale, thick: 3.2 * scale },
    ];
    roots.forEach((r, idx) => {
      grow(cx + r.ox, neckY + 12 * scale, r.ang, r.len, r.thick, 0, idx);
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(260, Math.round(rect.width || 620));
    height = Math.max(240, Math.round(rect.height || 520));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    linenBg = buildPrussianLinenCanvas(width, height);
    rebuildBranches();
    if (reducedMotion) {
      drawStaticReducedMotion();
    } else if (!running) {
      renderFrame(0);
    }
  }

  function spawnStardust(x, y) {
    for (let k = 0; k < 2; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % MAX_DUST;
      dActive[i] = 1;
      dX[i] = x + (Math.random() - 0.5) * 8;
      dY[i] = y - Math.random() * 2;
      dVx[i] = (Math.random() - 0.5) * 18;
      dVy[i] = -(4 + Math.random() * 14);
      dLife[i] = 0;
      dMaxLife[i] = 0.75 + Math.random() * 0.85;
    }
  }

  function triggerBloom(silent = false) {
    if (tipAnchors.length === 0) rebuildBranches();
    bloomCount++;
    const count = Math.min(MAX_PETALS, 116);
    for (let i = 0; i < MAX_PETALS; i++) {
      if (i >= count) {
        pState[i] = 0;
        continue;
      }
      const tipIdx = i % tipAnchors.length;
      const tip = tipAnchors[tipIdx];
      pState[i] = 1; // swelling
      pTipIdx[i] = tipIdx;
      pOx[i] = (Math.random() - 0.5) * 26;
      pOy[i] = (Math.random() - 0.5) * 22;
      pX[i] = tip.x + pOx[i];
      pY[i] = tip.y + pOy[i];
      pVx[i] = (Math.random() - 0.5) * 14;
      pVy[i] = 14 + Math.random() * 22;
      pAge[i] = 0;
      pDelay[i] = (i / count) * 0.42 + Math.random() * 0.12;
      pDwell[i] = 0.82 + Math.random() * 0.58; // 0.8-1.4s 静谧停驻
      pSize[i] = 2.6 + Math.random() * 3.1;
      pPhase[i] = Math.random() * Math.PI * 2;
      pAlpha[i] = 0;
      pTrailCount[i] = 0;
    }
    if (!silent && typeof onBloomSound === "function") {
      onBloomSound();
    }
    if (reducedMotion) {
      drawStaticReducedMotion();
    }
  }

  function drawVaseAndBranches(t) {
    const { cx, baseY, neckY, neckW, bellyW } = vaseMetrics();
    const swayBase = reducedMotion ? 0 : Math.sin(t * 0.85) * 4.5;

    // 1) 水平桌面微弱蓝晒水痕线
    ctx.save();
    const lineGrad = ctx.createLinearGradient(cx - bellyW * 2.5, baseY, cx + bellyW * 2.5, baseY);
    lineGrad.addColorStop(0, "rgba(218, 236, 250, 0)");
    lineGrad.addColorStop(0.5, "rgba(218, 236, 250, 0.34)");
    lineGrad.addColorStop(1, "rgba(218, 236, 250, 0)");
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - bellyW * 2.5, baseY + 1);
    ctx.lineTo(cx + bellyW * 2.5, baseY + 1);
    ctx.stroke();

    // 2) 深暗色有机枯枝（微风轻缓摆动）
    ctx.lineCap = "round";
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const sway0 = swayBase * Math.max(0, (neckY - s.y0) / 220) * (0.7 + s.rootIdx * 0.12);
      const sway1 = swayBase * Math.max(0, (neckY - s.y1) / 220) * (0.7 + s.rootIdx * 0.12);
      ctx.strokeStyle = s.depth <= 1 ? "rgba(8, 20, 34, 0.90)" : "rgba(12, 29, 48, 0.78)";
      ctx.lineWidth = Math.max(0.9, s.thick);
      ctx.beginPath();
      ctx.moveTo(s.x0 + sway0, s.y0);
      ctx.quadraticCurveTo(s.ctrlX + (sway0 + sway1) * 0.5, s.ctrlY, s.x1 + sway1, s.y1);
      ctx.stroke();
      // 极淡蓝晒冷白枝脊高光
      if (s.depth <= 2) {
        ctx.strokeStyle = "rgba(198, 224, 246, 0.16)";
        ctx.lineWidth = Math.max(0.6, s.thick * 0.32);
        ctx.beginPath();
        ctx.moveTo(s.x0 + sway0 - 0.8, s.y0);
        ctx.quadraticCurveTo(s.ctrlX + (sway0 + sway1) * 0.5 - 0.8, s.ctrlY, s.x1 + sway1 - 0.8, s.y1);
        ctx.stroke();
      }
    }

    // 3) 极简柔光细白线窄口玻璃瓶（带手绘呼吸微抖与内壁高光弧）
    const w1 = reducedMotion ? 0 : Math.sin(t * 1.4) * 0.55;
    const w2 = reducedMotion ? 0 : Math.cos(t * 1.1) * 0.55;
    const shoulderY = neckY + (baseY - neckY) * 0.34;
    const bellyY = neckY + (baseY - neckY) * 0.68;

    // 瓶身微透柔白体光
    ctx.fillStyle = "rgba(218, 236, 252, 0.045)";
    ctx.beginPath();
    ctx.moveTo(cx - neckW, neckY);
    ctx.bezierCurveTo(cx - neckW * 1.05, shoulderY, cx - bellyW, shoulderY + 10, cx - bellyW * 0.92, bellyY);
    ctx.quadraticCurveTo(cx - bellyW * 0.82, baseY, cx - bellyW * 0.56, baseY);
    ctx.lineTo(cx + bellyW * 0.56, baseY);
    ctx.quadraticCurveTo(cx + bellyW * 0.82, baseY, cx + bellyW * 0.92, bellyY);
    ctx.bezierCurveTo(cx + bellyW, shoulderY + 10, cx + neckW * 1.05, shoulderY, cx + neckW, neckY);
    ctx.closePath();
    ctx.fill();

    // 柔光外晕线 + 清晰白主线
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? "rgba(210, 235, 255, 0.24)" : "rgba(244, 249, 255, 0.86)";
      ctx.lineWidth = pass === 0 ? 4.2 : 1.35;
      ctx.beginPath();
      ctx.moveTo(cx - neckW - 2 + w1, neckY);
      ctx.bezierCurveTo(cx - neckW * 1.02 + w2, shoulderY, cx - bellyW + w1, shoulderY + 12, cx - bellyW * 0.92 + w2, bellyY);
      ctx.quadraticCurveTo(cx - bellyW * 0.82, baseY, cx - bellyW * 0.56, baseY);
      ctx.lineTo(cx + bellyW * 0.56, baseY);
      ctx.quadraticCurveTo(cx + bellyW * 0.82, baseY, cx + bellyW * 0.92 - w2, bellyY);
      ctx.bezierCurveTo(cx + bellyW - w1, shoulderY + 12, cx + neckW * 1.02 - w2, shoulderY, cx + neckW + 2 - w1, neckY);
      ctx.stroke();
    }

    // 瓶口椭圆 + 玻璃内壁柔和弧形高光
    ctx.strokeStyle = "rgba(244, 249, 255, 0.82)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, neckY, neckW + 2.5, 4.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(232, 244, 255, 0.32)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx - bellyW * 0.66, shoulderY + 26);
    ctx.quadraticCurveTo(cx - bellyW * 0.74, bellyY, cx - bellyW * 0.52, baseY - 12);
    ctx.stroke();
    ctx.restore();
  }

  function drawStarFlower(x, y, r, alpha) {
    if (alpha <= 0.01) return;
    // 暖白柔光晕
    const halo = ctx.createRadialGradient(x, y, 0.5, x, y, r * 3.1);
    halo.addColorStop(0, `rgba(255, 252, 242, ${alpha * 0.52})`);
    halo.addColorStop(1, "rgba(235, 245, 255, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // 细碎洁白星花五瓣
    ctx.fillStyle = `rgba(252, 250, 244, ${alpha})`;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = k % 2 === 0 ? r * 1.18 : r * 0.48;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawStaticReducedMotion() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (linenBg) ctx.drawImage(linenBg, 0, 0, width, height);
    drawVaseAndBranches(0);
    const rnd = makeRng(4049);
    for (let i = 0; i < tipAnchors.length; i++) {
      const t = tipAnchors[i];
      for (let k = 0; k < 2; k++) {
        drawStarFlower(t.x + (rnd() - 0.5) * 20, t.y + (rnd() - 0.5) * 18, 2.8 + rnd() * 2.4, 0.92);
      }
    }
  }

  function renderFrame(dt) {
    const safeDt = Math.min(dt, 0.045);
    elapsed += safeDt;
    const { baseY, neckY } = vaseMetrics();
    const swayBase = Math.sin(elapsed * 0.85) * 4.5;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (linenBg) ctx.drawImage(linenBg, 0, 0, width, height);
    drawVaseAndBranches(elapsed);

    // 更新并绘制白星花 & 流星光尾飘落
    for (let i = 0; i < MAX_PETALS; i++) {
      const st = pState[i];
      if (st === 0) continue;

      if (pDelay[i] > 0) {
        pDelay[i] -= safeDt;
        continue;
      }

      pAge[i] += safeDt;
      if (st === 1) {
        // 刹那微胀显影（0.22s）
        const u = Math.min(1, pAge[i] / 0.22);
        const tip = tipAnchors[pTipIdx[i]] || tipAnchors[0];
        const sway = swayBase * Math.max(0, (neckY - tip.y) / 220) * (0.7 + tip.rootIdx * 0.12);
        pX[i] = tip.x + sway + pOx[i];
        pY[i] = tip.y + pOy[i];
        pAlpha[i] = u;
        const popScale = 0.5 + 0.65 * Math.sin(u * Math.PI * 0.72);
        drawStarFlower(pX[i], pY[i], pSize[i] * popScale, pAlpha[i]);
        if (u >= 1) {
          pState[i] = 2;
          pAge[i] = 0;
        }
      } else if (st === 2) {
        // 枝梢短暂停驻（0.8-1.4s）
        const tip = tipAnchors[pTipIdx[i]] || tipAnchors[0];
        const sway = swayBase * Math.max(0, (neckY - tip.y) / 220) * (0.7 + tip.rootIdx * 0.12);
        pX[i] = tip.x + sway + pOx[i];
        pY[i] = tip.y + pOy[i];
        pAlpha[i] = 0.94;
        drawStarFlower(pX[i], pY[i], pSize[i], pAlpha[i]);
        if (pAge[i] >= pDwell[i]) {
          pState[i] = 3;
          pAge[i] = 0;
          pTrailCount[i] = 1;
          const baseIdx = i * TRAIL_LEN;
          pTrailX[baseIdx] = pX[i];
          pTrailY[baseIdx] = pY[i];
        }
      } else if (st === 3) {
        // 脱离枝梢：轻重力 + 正弦微风 + 短历史轨迹队列流星光尾
        const breeze = Math.sin(elapsed * 2.1 + pPhase[i] + pY[i] * 0.015) * 28;
        pVx[i] = pVx[i] * Math.exp(-1.2 * safeDt) + breeze * safeDt;
        pVy[i] = Math.min(115, pVy[i] + 54 * safeDt);
        pX[i] += pVx[i] * safeDt;
        pY[i] += pVy[i] * safeDt;

        // 推入定长历史轨迹（零 GC 位移）
        const baseIdx = i * TRAIL_LEN;
        const curCnt = Math.min(TRAIL_LEN, pTrailCount[i] + 1);
        for (let k = curCnt - 1; k >= 1; k--) {
          pTrailX[baseIdx + k] = pTrailX[baseIdx + k - 1];
          pTrailY[baseIdx + k] = pTrailY[baseIdx + k - 1];
        }
        pTrailX[baseIdx] = pX[i];
        pTrailY[baseIdx] = pY[i];
        pTrailCount[i] = curCnt;

        // 绘出渐细渐变白丝流星光尾
        if (curCnt >= 2) {
          for (let k = 0; k < curCnt - 1; k++) {
            const frac = 1 - k / curCnt;
            ctx.strokeStyle = `rgba(244, 248, 255, ${frac * 0.56})`;
            ctx.lineWidth = Math.max(0.6, frac * 2.1);
            ctx.beginPath();
            ctx.moveTo(pTrailX[baseIdx + k], pTrailY[baseIdx + k]);
            ctx.lineTo(pTrailX[baseIdx + k + 1], pTrailY[baseIdx + k + 1]);
            ctx.stroke();
          }
        }
        drawStarFlower(pX[i], pY[i], pSize[i] * 0.84, 0.92);

        if (pY[i] >= baseY) {
          pState[i] = 0;
          spawnStardust(pX[i], baseY);
        }
      }
    }

    // 瓶底水平面微弱星尘淡散
    for (let i = 0; i < MAX_DUST; i++) {
      if (!dActive[i]) continue;
      dLife[i] += safeDt;
      if (dLife[i] >= dMaxLife[i]) {
        dActive[i] = 0;
        continue;
      }
      dX[i] += dVx[i] * safeDt;
      dY[i] += dVy[i] * safeDt;
      dVy[i] += 18 * safeDt;
      const u = 1 - dLife[i] / dMaxLife[i];
      ctx.fillStyle = `rgba(242, 248, 255, ${u * 0.72})`;
      ctx.beginPath();
      ctx.arc(dX[i], dY[i], 1.4 * u + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function loop(ts) {
    if (!running) return;
    const dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    renderFrame(dt);
    rafId = window.requestAnimationFrame(loop);
  }

  function start({ autoBloom = true } = {}) {
    if (reducedMotion) {
      resize();
      return;
    }
    if (!linenBg) resize();
    if (!running) {
      running = true;
      lastTs = 0;
      rafId = window.requestAnimationFrame(loop);
    }
    if (autoBloom) {
      if (autoBloomTimer) window.clearTimeout(autoBloomTimer);
      autoBloomTimer = window.setTimeout(() => {
        if (running) triggerBloom(false);
      }, 600);
    }
  }

  function pause() {
    running = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (autoBloomTimer) {
      window.clearTimeout(autoBloomTimer);
      autoBloomTimer = null;
    }
  }

  function destroy() {
    pause();
    linenBg = null;
  }

  function getState() {
    let activeBlossoms = 0;
    let fallingPetals = 0;
    for (let i = 0; i < MAX_PETALS; i++) {
      if (pState[i] === 1 || pState[i] === 2) activeBlossoms++;
      else if (pState[i] === 3) fallingPetals++;
    }
    let stardustCount = 0;
    for (let i = 0; i < MAX_DUST; i++) if (dActive[i]) stardustCount++;
    return {
      running,
      blooming: activeBlossoms + fallingPetals > 0,
      activeBlossoms,
      fallingPetals,
      stardustCount,
      bloomCount,
      reducedMotion,
    };
  }

  return {
    start,
    pause,
    resize,
    triggerBloom,
    destroy,
    isRunning: () => running,
    getState,
  };
}
