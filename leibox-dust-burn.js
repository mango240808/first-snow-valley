/**
 * 《圣诞书 · 初雪山谷》LeiBox Batch 2 原生纸艺物理微效模块
 * - ③ 旧棉纸卡片粒子化尘消散（dissolveElementToDust）：真相段静默不发声、不抢 remember→me
 * - ⑤ 第 5 年纸边长按燃烧转场（attachPaperEdgeBurnHold）：只烧旧纸外缘窄边，不烧正文内容、不剧透反转
 * 纯原生 Canvas 2D，零外部依赖、零玻璃拟态，支持 ?leibox2=0 一键回滚与 prefers-reduced-motion 自动退让
 */

export function isLeibox2Enabled() {
  if (typeof window === "undefined") return true;
  try {
    const p = new URLSearchParams(window.location.search || "").get("leibox2");
    if (p === "0" || p === "false" || p === "off") return false;
  } catch (_) {}
  if (typeof window.__FSV_LEIBOX2_ENABLED === "boolean") {
    return window.__FSV_LEIBOX2_ENABLED;
  }
  return true;
}

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (_) {
    return false;
  }
}

const telemetry = {
  dustTriggers: 0,
  lastDustParticles: 0,
  lastDustVariant: null,
  burnTriggers: 0,
  lastBurnProgress: 0,
  lastBurnMode: null,
};

/**
 * ③ 旧纸卡片 / 真相段 / 结局藏书票化尘飘散
 * @param {HTMLElement|DOMRect} target
 * @param {{ variant?: string, durationMs?: number }} opts
 */
export function dissolveElementToDust(target, { variant = "default", durationMs = 960 } = {}) {
  if (!isLeibox2Enabled() || prefersReducedMotion() || typeof document === "undefined") {
    return { played: false, particles: 0 };
  }
  const rect = target && typeof target.getBoundingClientRect === "function"
    ? target.getBoundingClientRect()
    : target;
  if (!rect || rect.width < 24 || rect.height < 24) {
    return { played: false, particles: 0 };
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const isCompact = vw <= 900 || vh <= 500;
  const count = isCompact ? 220 : 480;

  const canvas = document.createElement("canvas");
  canvas.className = "fsv-leibox-dust-canvas";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;z-index:260;pointer-events:none;";
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  canvas.style.width = `${vw}px`;
  canvas.style.height = `${vh}px`;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return { played: false, particles: 0 };
  }

  // 旧棉纸 / 铁胆墨屑 / 烫金微粉 / 朱红蜡屑调色板（严守纸艺世界色调）
  const palette = variant === "truth"
    ? ["#e8dcc6", "#d7c6a8", "#bda786", "#5e4a38", "#3f3023"]
    : (variant === "ending-close" || variant === "ending-turn")
      ? ["#f2e6cf", "#dec7a0", "#c4a068", "#8f372e", "#5b4430"]
      : ["#efe4ce", "#dccba9", "#b79f7d", "#5b4735"];

  let seed = (Math.round(rect.left * 7 + rect.top * 13 + count * 31) >>> 0) || 20261223;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 定长 TypedArray 零 GC 粒子状态
  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const vx = new Float32Array(count);
  const vy = new Float32Array(count);
  const delay = new Float32Array(count);
  const size = new Float32Array(count);
  const colIdx = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    // 70% 分布于整张卡片面积，30% 聚集于四边毛纸边缘增强撕纸化沙观感
    const onEdge = i >= count * 0.70;
    let u = rnd();
    let v = rnd();
    if (onEdge) {
      const side = i % 4;
      if (side === 0) v = rnd() * 0.14;
      else if (side === 1) v = 1 - rnd() * 0.14;
      else if (side === 2) u = rnd() * 0.12;
      else u = 1 - rnd() * 0.12;
    }
    px[i] = rect.left + u * rect.width;
    py[i] = rect.top + v * rect.height;
    // 从右侧与顶部先顺风起尘，如旧纸风化
    delay[i] = ((1 - u) * 0.34 + v * 0.16 + rnd() * 0.16) * 0.45;
    vx[i] = 36 + rnd() * 115 + (u - 0.5) * 32;
    vy[i] = -28 - rnd() * 68 + (v - 0.5) * 26;
    size[i] = 1.4 + Math.pow(rnd(), 1.5) * 3.1;
    colIdx[i] = Math.floor(rnd() * palette.length);
  }

  telemetry.dustTriggers += 1;
  telemetry.lastDustParticles = count;
  telemetry.lastDustVariant = variant;

  const t0 = performance.now();
  let lastTs = t0;

  function step(now) {
    const dt = Math.min(0.04, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const normT = (now - t0) / durationMs;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    if (normT >= 1.15) {
      canvas.remove();
      return;
    }

    for (let i = 0; i < count; i++) {
      const local = (normT - delay[i]) / Math.max(0.25, 1.0 - delay[i]);
      if (local < 0) continue;
      if (local >= 1.0) continue;

      const swirl = Math.sin(now * 0.004 + i * 0.7) * 18;
      px[i] += (vx[i] + swirl * 0.35) * dt;
      py[i] += (vy[i] - 14 * local) * dt;
      vx[i] *= Math.exp(-0.9 * dt);

      const alpha = Math.sin(Math.min(1, local * 4.5) * Math.PI * 0.5) * Math.pow(1 - local, 1.45) * 0.88;
      if (alpha <= 0.015) continue;

      const r = size[i] * (1 - local * 0.45);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = palette[colIdx[i]];
      ctx.fillRect(px[i] - r * 0.5, py[i] - r * 0.5, r * 1.15, r * 0.92);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
  return { played: true, particles: count };
}

/**
 * ⑤ 第 5 年纸边「长按燃烧转场」（只烧旧纸外缘窄边，不烧正文内容，轻点同样兼容直达）
 * @param {HTMLElement} buttonEl
 * @param {HTMLElement} cardBoxEl
 * @param {{ holdMs?: number, accent?: 'close'|'turn', onCommit: Function }} opts
 */
export function attachPaperEdgeBurnHold(buttonEl, cardBoxEl, { holdMs = 820, accent = "close", onCommit = null } = {}) {
  if (!buttonEl || !cardBoxEl || typeof onCommit !== "function") return null;

  // 若关闭 leibox2 或系统偏好减少动效，退化为普通点击
  if (!isLeibox2Enabled() || prefersReducedMotion()) {
    const simpleClick = (e) => {
      e.stopPropagation();
      onCommit();
    };
    buttonEl.addEventListener("click", simpleClick);
    return { triggerDemoBurn: () => onCommit(), dispose: () => buttonEl.removeEventListener("click", simpleClick) };
  }

  buttonEl.classList.add("fsv-burn-hold-btn");
  cardBoxEl.style.position = cardBoxEl.style.position || "relative";

  // 共享纸边燃烧画布（贴合 cardBoxEl 四周外缘，pointer-events: none）
  let edgeCanvas = cardBoxEl.querySelector(".fsv-burn-edge-canvas");
  if (!edgeCanvas) {
    edgeCanvas = document.createElement("canvas");
    edgeCanvas.className = "fsv-burn-edge-canvas";
    edgeCanvas.setAttribute("aria-hidden", "true");
    edgeCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:18;border-radius:inherit;";
    cardBoxEl.appendChild(edgeCanvas);
  }

  const MAX_ASH = 44;
  const ashX = new Float32Array(MAX_ASH);
  const ashY = new Float32Array(MAX_ASH);
  const ashVx = new Float32Array(MAX_ASH);
  const ashVy = new Float32Array(MAX_ASH);
  const ashLife = new Float32Array(MAX_ASH);
  const ashEmber = new Uint8Array(MAX_ASH);
  let ashCursor = 0;

  let holding = false;
  let committed = false;
  let quickFinishing = false;
  let progress = 0; // 0..1
  let downAt = 0;
  let rafId = 0;
  let lastTs = 0;

  function syncCanvasSize() {
    const r = cardBoxEl.getBoundingClientRect();
    const w = Math.max(80, Math.round(r.width));
    const h = Math.max(80, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (edgeCanvas.width !== Math.round(w * dpr) || edgeCanvas.height !== Math.round(h * dpr)) {
      edgeCanvas.width = Math.round(w * dpr);
      edgeCanvas.height = Math.round(h * dpr);
    }
    return { w, h, dpr };
  }

  function spawnEdgeEmber(w, h, p) {
    const idx = ashCursor % MAX_ASH;
    ashCursor++;
    const side = Math.floor(Math.random() * 4);
    let x = 8, y = 8;
    if (side === 0) { x = 10 + Math.random() * (w - 20); y = 8 + Math.random() * (6 + p * 8); }
    else if (side === 1) { x = 10 + Math.random() * (w - 20); y = h - 8 - Math.random() * (6 + p * 8); }
    else if (side === 2) { x = 8 + Math.random() * (6 + p * 8); y = 10 + Math.random() * (h - 20); }
    else { x = w - 8 - Math.random() * (6 + p * 8); y = 10 + Math.random() * (h - 20); }
    ashX[idx] = x;
    ashY[idx] = y;
    ashVx[idx] = (Math.random() - 0.35) * 28;
    ashVy[idx] = -26 - Math.random() * 44;
    ashLife[idx] = 0.55 + Math.random() * 0.65;
    ashEmber[idx] = Math.random() < 0.62 ? 1 : 0;
  }

  function renderEdgeBurn(dt) {
    const { w, h, dpr } = syncCanvasSize();
    const ctx = edgeCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (progress <= 0.005) return;

    // 仅侵蚀纸张外缘 6..15px 窄边（绝不遮挡正文与签名画布）
    const borderDepth = 5 + progress * 11;
    const emberCol = accent === "close" ? "rgba(255, 134, 48," : "rgba(240, 168, 72,";

    ctx.save();
    // 四边不规则炭化锯齿外框
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const drawEdgeBand = (widthPx, strokeStyle) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = widthPx;
      ctx.beginPath();
      const pad = 3;
      const segs = 28;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const j = Math.sin(t * 27.0 + progress * 5.0) * (1.8 + progress * 2.4);
        const x = pad + t * (w - pad * 2);
        const y = pad + Math.abs(j);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const j = Math.cos(t * 23.0 - progress * 4.5) * (1.8 + progress * 2.4);
        ctx.lineTo(w - pad - Math.abs(j), pad + t * (h - pad * 2));
      }
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const j = Math.sin(t * 29.0 + progress * 6.0) * (1.8 + progress * 2.4);
        ctx.lineTo(w - pad - t * (w - pad * 2), h - pad - Math.abs(j));
      }
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const j = Math.cos(t * 25.0 + progress * 3.5) * (1.8 + progress * 2.4);
        ctx.lineTo(pad + Math.abs(j), h - pad - t * (h - pad * 2));
      }
      ctx.closePath();
      ctx.stroke();
    };

    // 1) 外圈焦褐炭化边
    drawEdgeBand(borderDepth * 1.15, `rgba(42, 22, 12, ${0.42 + progress * 0.42})`);
    // 2) 中圈炽热橘红余烬带
    drawEdgeBand(Math.max(2.2, borderDepth * 0.44), `${emberCol} ${0.46 + progress * 0.48})`);
    // 3) 内缘炽白火星细丝
    drawEdgeBand(Math.max(1.0, borderDepth * 0.16), `rgba(255, 232, 168, ${progress * 0.72})`);
    ctx.restore();

    // 生成并更新飘升火星/灰烬（上限 44 粒）
    if (holding || quickFinishing) {
      if (Math.random() < 0.75) spawnEdgeEmber(w, h, progress);
      if (progress > 0.55 && Math.random() < 0.6) spawnEdgeEmber(w, h, progress);
    }
    for (let i = 0; i < MAX_ASH; i++) {
      if (ashLife[i] <= 0) continue;
      ashLife[i] -= dt;
      ashX[i] += ashVx[i] * dt;
      ashY[i] += ashVy[i] * dt;
      if (ashLife[i] <= 0) continue;
      const a = Math.min(1, ashLife[i] * 1.4);
      ctx.globalAlpha = a;
      ctx.fillStyle = ashEmber[i] ? "#ff983c" : "#4b382a";
      ctx.beginPath();
      ctx.arc(ashX[i], ashY[i], ashEmber[i] ? 1.8 : 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    const dt = Math.min(0.04, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (holding || quickFinishing) {
      const speed = quickFinishing ? (1000 / 360) : (1000 / holdMs);
      progress = Math.min(1, progress + dt * speed);
    } else {
      progress = Math.max(0, progress - dt * 2.6);
    }
    telemetry.lastBurnProgress = +progress.toFixed(3);
    buttonEl.style.setProperty("--burn-p", `${(progress * 100).toFixed(1)}%`);

    renderEdgeBurn(dt);

    if (progress >= 1 && !committed) {
      committed = true;
      holding = false;
      quickFinishing = false;
      telemetry.burnTriggers += 1;
      telemetry.lastBurnMode = accent;
      // 收尾顺带从卡片边缘释放纸尘微效
      dissolveElementToDust(cardBoxEl, { variant: accent === "close" ? "ending-close" : "ending-turn", durationMs: 820 });
      onCommit();
      rafId = 0;
      return;
    }

    if (holding || quickFinishing || progress > 0.005) {
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = 0;
      const ctx = edgeCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, edgeCanvas.width, edgeCanvas.height);
    }
  }

  function ensureLoop() {
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  const onDown = (e) => {
    if (committed) return;
    e.stopPropagation();
    holding = true;
    downAt = performance.now();
    try { buttonEl.setPointerCapture?.(e.pointerId); } catch (_) {}
    ensureLoop();
  };
  const onUp = (e) => {
    if (committed) return;
    e.stopPropagation();
    const heldMs = performance.now() - downAt;
    holding = false;
    try {
      if (buttonEl.hasPointerCapture?.(e.pointerId)) buttonEl.releasePointerCapture(e.pointerId);
    } catch (_) {}
    // 轻点 (<260ms) 兼容快速燃边提交，不强迫长按、永不卡死
    if (heldMs < 260 && e.type === "pointerup") {
      quickFinishing = true;
      ensureLoop();
    }
  };
  const onKey = (e) => {
    if (committed) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      quickFinishing = true;
      ensureLoop();
    }
  };

  buttonEl.addEventListener("pointerdown", onDown);
  buttonEl.addEventListener("pointerup", onUp);
  buttonEl.addEventListener("pointercancel", onUp);
  buttonEl.addEventListener("keydown", onKey);

  return {
    // 供自动化截图预览纸边燃烧中段状态（不直接提交关闭弹窗）
    previewBurnProgress(p = 0.72) {
      progress = Math.max(0, Math.min(0.95, Number(p) || 0.72));
      buttonEl.style.setProperty("--burn-p", `${(progress * 100).toFixed(1)}%`);
      for (let i = 0; i < 18; i++) {
        const { w, h } = syncCanvasSize();
        spawnEdgeEmber(w, h, progress);
      }
      renderEdgeBurn(0.016);
      telemetry.lastBurnProgress = +progress.toFixed(3);
      return telemetry.lastBurnProgress;
    },
    dispose() {
      if (rafId) cancelAnimationFrame(rafId);
      buttonEl.removeEventListener("pointerdown", onDown);
      buttonEl.removeEventListener("pointerup", onUp);
      buttonEl.removeEventListener("pointercancel", onUp);
      buttonEl.removeEventListener("keydown", onKey);
    },
  };
}

if (typeof window !== "undefined") {
  window.__fsvLeibox2 = {
    isEnabled: isLeibox2Enabled,
    setEnabled: (v) => { window.__FSV_LEIBOX2_ENABLED = !!v; },
    dissolveElementToDust,
    getTelemetry: () => ({ ...telemetry, enabled: isLeibox2Enabled() }),
  };
}
