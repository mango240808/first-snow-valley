/**
 * 《边角账》第五开页「致一页前的你」微雪羊皮纸星粒聚字动效（独立可回滚小批模块）
 *
 * 严格遵循《圣诞书》交互动效与美学红线：
 * - 纯原生 JS + Canvas 2D + 原生 CSS，零外部依赖；
 * - 纸艺雪夜绘本克制配色（暖白 #f3ead8 / 淡羊皮金 #d9c196 / 旧纸浅米 #e6d6b8），零荧光霓虹、零毛玻璃；
 * - 严格按设备限流（桌面 <= 1350 / 移动 <= 620）；
 * - 中文字形采样前等待 document.fonts.ready 并按 min(dpr, 2) 高清采样；
 * - 汇聚完成后平滑淡入真实 DOM 衬线文本层保证锐利可读，随后温柔淡出归还交互视野；
 * - 支持 ?textFx=0 与 prefers-reduced-motion: reduce 静谧降级；切页立即中止 rAF 归零开销。
 */

const TITLE_TEXT = '致一页前的你';
const SUBTITLE_TEXT = '第五开页 · 最后一行';
const FONT_FAMILY = '"Songti SC", "STSong", "Noto Serif SC", Georgia, serif';

// 纸艺雪夜克制低饱和色板（暖雪白 / 羊皮纸米 / 淡旧金）
const PALETTE = [
  [243, 234, 216], // #f3ead8 暖雪白
  [230, 214, 184], // #e6d6b8 旧棉纸米
  [217, 193, 150], // #d9c196 淡羊皮金
];

const DELAY_MS = 420;
const GATHER_MS = 1150;
const CROSSFADE_MS = 380;
const HOLD_MS = 1950;
const FADEOUT_MS = 720;

function easeOutQuart(t) {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv * inv;
}

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function isFxDisabledByQuery() {
  try {
    const qs = new URLSearchParams(window.location.search);
    return qs.get('textFx') === '0' || qs.get('textfx') === '0';
  } catch (_) {
    return false;
  }
}

function prefersReducedMotion() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

function isCompactDevice() {
  return Math.min(window.innerWidth || 1024, window.innerHeight || 768) < 540 || navigator.maxTouchPoints > 1 && window.innerWidth < 960;
}

export function createPage5ParticleTitle() {
  const root = document.createElement('div');
  root.id = 'ledger-p5-title-fx';
  root.className = 'ledger-p5-fx';
  root.setAttribute('aria-hidden', 'true');
  root.hidden = true;

  const canvas = document.createElement('canvas');
  canvas.className = 'ledger-p5-fx-canvas';

  const realWrap = document.createElement('div');
  realWrap.className = 'ledger-p5-fx-real';
  realWrap.innerHTML = `
    <div class="ledger-p5-fx-main">${TITLE_TEXT}</div>
    <div class="ledger-p5-fx-rule" aria-hidden="true"></div>
    <div class="ledger-p5-fx-sub">${SUBTITLE_TEXT}</div>
  `;

  root.append(canvas, realWrap);
  document.body.appendChild(root);

  const ctx = canvas.getContext('2d');
  const mainTextEl = realWrap.querySelector('.ledger-p5-fx-main');

  let state = 'IDLE'; // IDLE | DELAY | FONT_WAIT | GATHER | CROSSFADE | HOLD | FADEOUT | SETTLED
  let playedOnce = false;
  let runToken = 0;
  let delayTimer = null;
  let rafId = 0;
  let particles = [];
  let stageStartMs = 0;
  let lastParticleCount = 0;
  let lastDpr = 1;
  let reducedMode = false;

  function clearTimersAndRaf() {
    if (delayTimer) {
      clearTimeout(delayTimer);
      delayTimer = null;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function cancel() {
    runToken += 1;
    clearTimersAndRaf();
    particles = [];
    state = 'IDLE';
    root.hidden = true;
    root.classList.remove('is-active', 'is-reduced');
    root.style.opacity = '';
    canvas.style.opacity = '';
    realWrap.style.opacity = '';
    if (ctx && canvas.width > 0 && canvas.height > 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function layoutCanvas() {
    const w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1024);
    const h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 768);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    lastDpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    return { w, h, dpr };
  }

  function sampleGlyphParticles(w, h, dpr) {
    const compact = isCompactDevice();
    const maxParticles = compact ? 620 : 1350;

    // 读取真实 DOM 主标题几何位置与字号，保证星粒聚字与真实文本 100% 像素级重合
    const rect = mainTextEl.getBoundingClientRect();
    const cs = window.getComputedStyle(mainTextEl);
    const fontSize = Math.max(19, parseFloat(cs.fontSize) || (compact ? 24 : 34));
    const letterSpacing = parseFloat(cs.letterSpacing) || fontSize * 0.22;
    const centerX = rect.width > 10 ? (rect.left + rect.width * 0.5) : (w * 0.28);
    const centerY = rect.height > 10 ? (rect.top + rect.height * 0.5) : (h * 0.21);

    // 离屏高清采样画布（按实际文字宽度 + 充足边距，绝不裁切右侧汉字）
    const off = document.createElement('canvas');
    const tmpCtx = off.getContext('2d', { willReadFrequently: true });
    if (!tmpCtx) return [];
    tmpCtx.font = `500 ${fontSize}px ${FONT_FAMILY}`;
    const chars = Array.from(TITLE_TEXT);
    const widths = chars.map((ch) => Math.max(fontSize * 0.6, tmpCtx.measureText(ch).width));
    const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * letterSpacing;
    const padX = Math.ceil(fontSize * 1.0);
    const padY = Math.ceil(fontSize * 0.8);
    const sampleW = Math.min(w, Math.ceil(totalW + padX * 2));
    const sampleH = Math.ceil(fontSize * 1.8 + padY * 2);
    off.width = Math.max(64, Math.round(sampleW * dpr));
    off.height = Math.max(48, Math.round(sampleH * dpr));
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!octx) return [];

    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.clearRect(0, 0, sampleW, sampleH);
    octx.font = `500 ${fontSize}px ${FONT_FAMILY}`;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillStyle = '#f3ead8';

    let cursorX = (sampleW - totalW) * 0.5;
    const midY = sampleH * 0.5;
    for (let i = 0; i < chars.length; i++) {
      const cw = widths[i];
      octx.fillText(chars[i], cursorX + cw * 0.5, midY);
      cursorX += cw + letterSpacing;
    }

    const img = octx.getImageData(0, 0, off.width, off.height).data;
    const step = Math.max(2, Math.round((compact ? 2.4 : 1.9) * dpr));
    const candidates = [];
    const originX = centerX - sampleW * 0.5;
    const originY = centerY - sampleH * 0.5;

    for (let py = 0; py < off.height; py += step) {
      for (let px = 0; px < off.width; px += step) {
        const alpha = img[(py * off.width + px) * 4 + 3];
        if (alpha > 96) {
          candidates.push({
            tx: originX + px / dpr,
            ty: originY + py / dpr,
            weight: alpha / 255,
          });
        }
      }
    }

    // 确定性伪随机降采样，保证跨平台稳定且严格不超过 maxParticles
    let seed = 20261224;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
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

    const spreadX = compact ? 42 : 68;
    const spreadY = compact ? 28 : 44;
    return candidates.map((pt) => {
      const ang = rnd() * Math.PI * 2;
      const dist = 0.22 + Math.pow(rnd(), 0.72) * 0.78;
      const sx = Math.max(12, Math.min(w - 12, pt.tx + Math.cos(ang) * spreadX * dist));
      const sy = Math.max(12, Math.min(h - 12, pt.ty + Math.sin(ang) * spreadY * dist - (10 + rnd() * 18)));
      const col = PALETTE[Math.floor(rnd() * PALETTE.length)];
      return {
        sx,
        sy,
        tx: pt.tx,
        ty: pt.ty,
        r: (compact ? 1.15 : 1.35) + rnd() * (compact ? 0.75 : 1.0),
        delay: rnd() * 0.16,
        swayAmp: (3.0 + rnd() * 6.5) * (rnd() < 0.5 ? -1 : 1),
        swayPhase: rnd() * Math.PI * 2,
        rgb: col,
        alphaBase: (0.68 + pt.weight * 0.30),
      };
    });
  }

  function renderParticles(progress, fadeMul = 1.0) {
    if (!ctx) return;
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
      // 初现轻雪柔和淡入，汇聚落定后微缩锐化贴合纸面
      const appear = Math.min(1, localT * 3.2);
      const a = p.alphaBase * appear * fadeMul;
      if (a <= 0.01) continue;
      const rad = p.r * (1.18 - k * 0.24);
      const [cr, cg, cb] = p.rgb;
      ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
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
      const k = 1 - easeInOutCubic(u);
      root.style.opacity = k.toFixed(3);
      if (u >= 1) {
        particles = [];
        state = 'SETTLED';
        root.hidden = true;
        root.classList.remove('is-active', 'is-reduced');
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    }
  }

  async function startSequence(token) {
    state = 'FONT_WAIT';
    reducedMode = isFxDisabledByQuery() || prefersReducedMotion();

    // 必须等待中文字体就绪（带 900ms 兜底超时防网络/系统字体阻塞）
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((res) => setTimeout(res, 900)),
        ]);
      }
    } catch (_) {}
    if (token !== runToken) return;

    root.hidden = false;
    root.style.opacity = '1';
    root.classList.add('is-active');
    realWrap.style.opacity = '0';

    if (reducedMode) {
      root.classList.add('is-reduced');
      canvas.style.opacity = '0';
      particles = [];
      lastParticleCount = 0;
      state = 'CROSSFADE';
      stageStartMs = performance.now();
      rafId = requestAnimationFrame(tick);
      return;
    }

    const { w, h, dpr } = layoutCanvas();
    particles = sampleGlyphParticles(w, h, dpr);
    lastParticleCount = particles.length;
    canvas.style.opacity = '1';

    if (!particles.length) {
      // 极端无字形像素兜底：直接柔淡真实文本，不留空白
      state = 'CROSSFADE';
    } else {
      state = 'GATHER';
    }
    stageStartMs = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function trigger({ force = false, delayMs = DELAY_MS } = {}) {
    if (playedOnce && !force) return false;
    cancel();
    playedOnce = true;
    const token = ++runToken;
    state = 'DELAY';
    if (delayMs <= 0) {
      startSequence(token);
    } else {
      delayTimer = setTimeout(() => {
        delayTimer = null;
        if (token === runToken) startSequence(token);
      }, delayMs);
    }
    return true;
  }

  // 视口旋转/缩放时若正在聚字则直接切换为真实文本交接，防坐标偏移或产生溢出
  window.addEventListener('resize', () => {
    if (state === 'GATHER') {
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.style.opacity = '0';
      realWrap.style.opacity = '1';
      state = 'HOLD';
      stageStartMs = performance.now();
    }
  });

  return {
    trigger,
    cancel,
    getState: () => ({
      state,
      playedOnce,
      reducedMode,
      particleCount: lastParticleCount,
      maxCap: isCompactDevice() ? 620 : 1350,
      dpr: lastDpr,
      title: TITLE_TEXT,
    }),
  };
}
