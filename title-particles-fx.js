/**
 * 《圣诞书 · 初雪山谷》主标题「26 Particles 雪粒聚字」独立模块（Batch 5）
 *
 * 严格遵循中文粒子成字工程红线：
 * - 采样前必须 await document.fonts.ready（带 900ms 兜底防阻塞），按 min(dpr, 2) 放大高清采样调步长；
 * - 严格按设备限流（桌面 <= 1450 / 移动 <= 620），低饱和暖雪白 + 羊皮纸淡金配色，绝不荧光赛博；
 * - 汇聚完成后平滑交叉淡入真实衬线文本层保证锐利可读，停留片刻温柔退隐并立即停 rAF 释放画布；
 * - 自由模式入谷加载完成后自动播 1 次，且点击左上标题 / 记忆袋按钮均可随时重播；支持 ?fxPack=0 与 reduced-motion。
 */

const TITLE_TEXT = '圣诞书';
const SUBTITLE_TEXT = '初雪山谷 · 纸艺雪夜绘本';
const FONT_FAMILY = '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif';

const PALETTE = [
  '#f4ede0', // 暖雪白
  '#e7dac1', // 旧棉纸米
  '#dcc291', // 淡羊皮金
];

function easeOutQuart(t) {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv * inv;
}

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function isFxDisabled() {
  if (typeof window === 'undefined') return false;
  try {
    const p = new URLSearchParams(window.location.search || '').get('fxPack');
    if (p === '0' || p === 'false' || p === 'off') return true;
  } catch (_) {}
  if (typeof window.__FSV_FX_PACK_ENABLED === 'boolean' && !window.__FSV_FX_PACK_ENABLED) return true;
  return false;
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

function isCompactViewport() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 920 || window.innerHeight <= 520;
}

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById('fsv-title-particles-styles')) return;
  const st = document.createElement('style');
  st.id = 'fsv-title-particles-styles';
  st.textContent = `
    .fsv-title-fx-root {
      position: fixed;
      inset: 0;
      z-index: 205;
      pointer-events: none;
      overflow: hidden;
      max-width: 100vw;
      max-height: 100dvh;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    .fsv-title-fx-root[hidden] { display: none; }
    .fsv-title-fx-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
      pointer-events: none;
    }
    .fsv-title-fx-real {
      position: absolute;
      left: 50%;
      top: 23%;
      transform: translate(-50%, -50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 14px 36px 12px;
      background: radial-gradient(ellipse 80% 78% at 50% 50%, rgba(18, 14, 11, 0.44) 0%, rgba(18, 14, 11, 0.14) 64%, rgba(18, 14, 11, 0) 100%);
      opacity: 0;
      pointer-events: none;
    }
    .fsv-title-fx-main {
      font-family: ${FONT_FAMILY};
      font-weight: 500;
      font-size: clamp(32px, 4.4vw, 54px);
      line-height: 1.18;
      letter-spacing: 0.28em;
      text-indent: 0.28em;
      color: #f4ede0;
      text-shadow: 0 2px 16px rgba(10, 7, 5, 0.78), 0 0 1px rgba(220, 194, 145, 0.45);
      white-space: nowrap;
    }
    .fsv-title-fx-rule {
      width: 118px;
      height: 1px;
      margin: 8px 0 6px;
      background: linear-gradient(90deg, rgba(220, 194, 145, 0) 0%, rgba(220, 194, 145, 0.64) 50%, rgba(220, 194, 145, 0) 100%);
    }
    .fsv-title-fx-sub {
      font-family: ${FONT_FAMILY};
      font-size: 12.5px;
      letter-spacing: 0.22em;
      text-indent: 0.22em;
      color: rgba(232, 216, 186, 0.88);
      text-shadow: 0 1px 8px rgba(10, 7, 5, 0.90);
      white-space: nowrap;
    }
    @media (max-height: 460px) {
      .fsv-title-fx-real { top: 25%; padding: 8px 22px; }
      .fsv-title-fx-main { font-size: clamp(24px, 4vw, 34px); letter-spacing: 0.22em; text-indent: 0.22em; }
      .fsv-title-fx-rule { width: 84px; margin: 5px 0 4px; }
      .fsv-title-fx-sub { font-size: 11px; letter-spacing: 0.16em; text-indent: 0.16em; }
    }
  `;
  document.head.appendChild(st);
}

export function createTitleParticlesFx() {
  injectStyles();

  let rootEl = null;
  let canvas = null;
  let realWrap = null;
  let mainTextEl = null;
  let ctx = null;

  let state = 'IDLE'; // IDLE | FONT_WAIT | GATHER | CROSSFADE | HOLD | FADEOUT | SETTLED
  let runToken = 0;
  let rafId = 0;
  let particles = [];
  let stageStartMs = 0;
  let lastParticleCount = 0;
  let lastDpr = 1;
  let playCount = 0;
  let reducedMode = false;

  const GATHER_MS = 1150;
  const CROSSFADE_MS = 380;
  const HOLD_MS = 1650;
  const FADEOUT_MS = 640;

  function ensureDom() {
    if (rootEl) return;
    rootEl = document.createElement('div');
    rootEl.id = 'fsv-title-particles-fx';
    rootEl.className = 'fsv-title-fx-root';
    rootEl.setAttribute('aria-hidden', 'true');
    rootEl.hidden = true;

    canvas = document.createElement('canvas');
    canvas.className = 'fsv-title-fx-canvas';
    ctx = canvas.getContext('2d');

    realWrap = document.createElement('div');
    realWrap.className = 'fsv-title-fx-real';
    realWrap.innerHTML = `
      <div class="fsv-title-fx-main">${TITLE_TEXT}</div>
      <div class="fsv-title-fx-rule" aria-hidden="true"></div>
      <div class="fsv-title-fx-sub">${SUBTITLE_TEXT}</div>
    `;
    mainTextEl = realWrap.querySelector('.fsv-title-fx-main');

    rootEl.append(canvas, realWrap);
    document.body.appendChild(rootEl);
  }

  function cancel() {
    runToken += 1;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    particles = [];
    state = 'IDLE';
    if (rootEl) {
      rootEl.hidden = true;
      rootEl.style.opacity = '';
    }
    if (canvas && ctx && canvas.width > 0 && canvas.height > 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.style.opacity = '';
    }
    if (realWrap) realWrap.style.opacity = '';
  }

  function sampleChineseTitleParticles(vw, vh, dpr, compact) {
    const maxParticles = compact ? 580 : 1400;
    const rect = mainTextEl.getBoundingClientRect();
    const cs = window.getComputedStyle(mainTextEl);
    const fontSize = Math.max(24, parseFloat(cs.fontSize) || (compact ? 28 : 48));
    const letterSpacing = parseFloat(cs.letterSpacing) || fontSize * 0.26;
    const centerX = rect.width > 10 ? (rect.left + rect.width * 0.5) : (vw * 0.5);
    const centerY = rect.height > 10 ? (rect.top + rect.height * 0.5) : (vh * 0.23);

    // 离屏高清采样（按 sampleDpr = min(dpr, 2) 放大并调步长，精准捕捉汉字撇捺）
    const sampleDpr = Math.min(window.devicePixelRatio || 1, 2);
    const off = document.createElement('canvas');
    const tmpCtx = off.getContext('2d', { willReadFrequently: true });
    if (!tmpCtx) return [];
    tmpCtx.font = `500 ${fontSize}px ${FONT_FAMILY}`;
    const chars = Array.from(TITLE_TEXT);
    const widths = chars.map((ch) => Math.max(fontSize * 0.72, tmpCtx.measureText(ch).width));
    const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * letterSpacing;
    const padX = Math.ceil(fontSize * 0.9);
    const padY = Math.ceil(fontSize * 0.7);
    const sampleW = Math.min(vw, Math.ceil(totalW + padX * 2));
    const sampleH = Math.ceil(fontSize * 1.7 + padY * 2);

    off.width = Math.max(64, Math.round(sampleW * sampleDpr));
    off.height = Math.max(48, Math.round(sampleH * sampleDpr));
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!octx) return [];

    octx.setTransform(sampleDpr, 0, 0, sampleDpr, 0, 0);
    octx.clearRect(0, 0, sampleW, sampleH);
    octx.font = `500 ${fontSize}px ${FONT_FAMILY}`;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillStyle = '#f4ede0';

    let cursorX = (sampleW - totalW) * 0.5;
    const midY = sampleH * 0.5;
    for (let i = 0; i < chars.length; i++) {
      const cw = widths[i];
      octx.fillText(chars[i], cursorX + cw * 0.5, midY);
      cursorX += cw + letterSpacing;
    }

    const img = octx.getImageData(0, 0, off.width, off.height).data;
    const step = Math.max(2, Math.round((compact ? 2.6 : 1.9) * sampleDpr));
    const candidates = [];
    const originX = centerX - sampleW * 0.5;
    const originY = centerY - sampleH * 0.5;

    for (let py = 0; py < off.height; py += step) {
      for (let px = 0; px < off.width; px += step) {
        const alpha = img[(py * off.width + px) * 4 + 3];
        if (alpha > 96) {
          candidates.push({
            tx: originX + px / sampleDpr,
            ty: originY + py / sampleDpr,
            weight: alpha / 255,
          });
        }
      }
    }

    let seed = (20261224 + playCount * 131) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    if (candidates.length > maxParticles) {
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }
      candidates.length = maxParticles;
    }

    const spreadX = compact ? 54 : 92;
    const spreadY = compact ? 36 : 58;
    return candidates.map((pt) => {
      const ang = rnd() * Math.PI * 2;
      const dist = 0.25 + Math.pow(rnd(), 0.72) * 0.75;
      return {
        sx: Math.max(12, Math.min(vw - 12, pt.tx + Math.cos(ang) * spreadX * dist)),
        sy: Math.max(12, Math.min(vh - 12, pt.ty + Math.sin(ang) * spreadY * dist - (14 + rnd() * 24))),
        tx: pt.tx,
        ty: pt.ty,
        size: (compact ? 1.8 : 2.1) + rnd() * (compact ? 1.1 : 1.5),
        delay: rnd() * 0.18,
        swayAmp: (3.5 + rnd() * 7.5) * (rnd() < 0.5 ? -1 : 1),
        swayPhase: rnd() * Math.PI * 2,
        color: PALETTE[Math.floor(rnd() * PALETTE.length)],
        alphaBase: 0.68 + pt.weight * 0.28,
      };
    });
  }

  function renderParticles(progress, fadeMul) {
    if (!ctx || !canvas) return;
    const dpr = lastDpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    if (fadeMul <= 0.002) return;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const localT = Math.max(0, Math.min(1, (progress - p.delay) / Math.max(0.01, 1 - p.delay)));
      const k = easeOutQuart(localT);
      const sway = (1 - k) * Math.sin(localT * Math.PI * 1.4 + p.swayPhase) * p.swayAmp;
      const x = p.sx + (p.tx - p.sx) * k + sway;
      const y = p.sy + (p.ty - p.sy) * k;
      const a = p.alphaBase * Math.min(1, localT * 3.0) * fadeMul;
      if (a <= 0.01) continue;
      const sz = p.size * (1.16 - k * 0.24);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(x - sz * 0.5, y - sz * 0.5, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    const dtMs = now - stageStartMs;
    if (state === 'GATHER') {
      const u = Math.min(1, dtMs / GATHER_MS);
      renderParticles(u, 1.0);
      if (u >= 1) {
        state = 'CROSSFADE';
        stageStartMs = now;
      }
      rafId = requestAnimationFrame(tick);
      return;
    }
    if (state === 'CROSSFADE') {
      const u = Math.min(1, dtMs / CROSSFADE_MS);
      const k = easeInOutCubic(u);
      realWrap.style.opacity = k.toFixed(3);
      if (!reducedMode) {
        renderParticles(1.0, 1.0 - k);
        canvas.style.opacity = (1.0 - k).toFixed(3);
      }
      if (u >= 1) {
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.style.opacity = '0';
        realWrap.style.opacity = '1';
        state = 'HOLD';
        stageStartMs = now;
      }
      rafId = requestAnimationFrame(tick);
      return;
    }
    if (state === 'HOLD') {
      if (dtMs >= HOLD_MS) {
        state = 'FADEOUT';
        stageStartMs = now;
      }
      rafId = requestAnimationFrame(tick);
      return;
    }
    if (state === 'FADEOUT') {
      const u = Math.min(1, dtMs / FADEOUT_MS);
      rootEl.style.opacity = (1 - easeInOutCubic(u)).toFixed(3);
      if (u >= 1) {
        particles = [];
        state = 'SETTLED';
        rootEl.hidden = true;
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    }
  }

  async function play() {
    if (isFxDisabled()) return false;
    ensureDom();
    cancel();
    playCount += 1;
    const token = ++runToken;
    state = 'FONT_WAIT';
    reducedMode = prefersReducedMotion();

    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((res) => setTimeout(res, 900)),
        ]);
      }
    } catch (_) {}
    if (token !== runToken) return false;

    rootEl.hidden = false;
    rootEl.style.opacity = '1';
    realWrap.style.opacity = '0';

    if (reducedMode) {
      canvas.style.opacity = '0';
      particles = [];
      lastParticleCount = 0;
      state = 'CROSSFADE';
      stageStartMs = performance.now();
      rafId = requestAnimationFrame(tick);
      return true;
    }

    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 720);
    const compact = isCompactViewport();
    const dpr = compact ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    lastDpr = dpr;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.opacity = '1';

    particles = sampleChineseTitleParticles(vw, vh, dpr, compact);
    lastParticleCount = particles.length;
    state = particles.length > 0 ? 'GATHER' : 'CROSSFADE';
    stageStartMs = performance.now();
    rafId = requestAnimationFrame(tick);
    return true;
  }

  const api = {
    play,
    cancel,
    getState: () => ({
      state,
      playCount,
      particleCount: lastParticleCount,
      maxCap: isCompactViewport() ? 580 : 1400,
      dpr: lastDpr,
      title: TITLE_TEXT,
      disabled: isFxDisabled(),
      reducedMotion: prefersReducedMotion(),
    }),
  };

  if (typeof window !== 'undefined') {
    window.__fsvTitleParticlesFx = api;
  }
  return api;
}
