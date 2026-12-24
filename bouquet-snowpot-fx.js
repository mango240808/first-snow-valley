/**
 * 《圣诞书 · 初雪山谷》「雪夜花盆」破框雪树独立模块（Batch 4）
 *
 * 画面意象（纸艺雪夜绘本克制版）：
 * - 深邃午夜蓝灰内框（外周预留宽裕破框走廊），右上淡暖金手工弯月，左下复古陶土花盆；
 * - 暖白/浅冰蓝/淡羊皮金微雪粒自盆口轻升，沿有机弯曲分形枝干聚成蓬松雪树，
 *   枝梢余雪持续越过蓝框四边「破框飘出」画外消散；
 * - 自由模式零门槛直达（插花工坊顶栏钮 / 插花完成态自动礼赞 / 记忆袋动效回看钮），点击画布或「再落一次雪」可重播；
 * - 严格按设备限流（桌面 <= 900 / 移动 <= 440），关闭立即停 rAF 释放资源，零外部依赖，零毛玻璃。
 */

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
  if (typeof document === 'undefined' || document.getElementById('fsv-snowpot-styles')) return;
  const st = document.createElement('style');
  st.id = 'fsv-snowpot-styles';
  st.textContent = `
    .fsv-snowpot-modal {
      position: fixed;
      inset: 0;
      z-index: 985;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(11, 10, 9, 0.78);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), visibility 240ms ease;
      font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
      user-select: none;
      -webkit-user-select: none;
      overflow: hidden;
    }
    .fsv-snowpot-modal.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }
    .fsv-snowpot-card {
      position: relative;
      width: min(560px, calc(100vw - 24px));
      max-height: calc(100dvh - 24px);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 14px 16px 14px;
      border-radius: 5px;
      background: linear-gradient(180deg, #f3ead8 0%, #e7dac2 100%);
      border: 2px solid #3c2b1e;
      box-shadow: 0 28px 72px rgba(6, 4, 3, 0.74), inset 0 0 0 1px rgba(154, 118, 72, 0.32);
      color: #281d13;
      transform: translateY(10px) scale(0.985);
      transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
      box-sizing: border-box;
    }
    .fsv-snowpot-modal.is-open .fsv-snowpot-card {
      transform: translateY(0) scale(1);
    }
    .fsv-snowpot-head {
      width: 100%;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      padding: 0 4px 8px;
      border-bottom: 1px dashed rgba(116, 88, 56, 0.32);
    }
    .fsv-snowpot-title {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      letter-spacing: 0.14em;
      color: #241910;
    }
    .fsv-snowpot-sub {
      font-size: 12px;
      color: #6b543d;
      letter-spacing: 0.08em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .fsv-snowpot-stage {
      position: relative;
      width: 100%;
      display: flex;
      justify-content: center;
      align-items: center;
      margin: 8px 0 6px;
    }
    .fsv-snowpot-canvas {
      display: block;
      width: min(492px, calc(100vw - 64px));
      height: min(378px, calc(100dvh - 156px));
      cursor: pointer;
      touch-action: manipulation;
    }
    .fsv-snowpot-foot {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-top: 8px;
      border-top: 1px solid rgba(116, 88, 56, 0.22);
      flex-wrap: wrap;
    }
    .fsv-snowpot-caption {
      font-size: 12px;
      color: #5c4631;
      letter-spacing: 0.06em;
    }
    .fsv-snowpot-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .fsv-snowpot-btn {
      appearance: none;
      padding: 5px 12px;
      border-radius: 3px;
      border: 1px solid rgba(102, 76, 48, 0.38);
      background: rgba(252, 246, 234, 0.86);
      color: #2d1f14;
      font-family: inherit;
      font-size: 12px;
      letter-spacing: 0.08em;
      cursor: pointer;
      min-height: 32px;
      transition: background 150ms ease, border-color 150ms ease;
    }
    .fsv-snowpot-btn:hover {
      background: #fff9ec;
      border-color: rgba(123, 41, 51, 0.62);
    }
    .fsv-snowpot-btn.is-primary {
      background: #7b2933;
      border-color: #5c1c24;
      color: #fdf6ea;
    }
    .fsv-snowpot-btn.is-primary:hover {
      background: #92333e;
    }
    .fsv-snowpot-iframe-modal {
      position: fixed;
      inset: 0;
      z-index: 992;
      background: #120d0a;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), visibility 220ms ease;
    }
    .fsv-snowpot-iframe-modal.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }
    .fsv-snowpot-iframe-modal iframe {
      display: block;
      width: 100%;
      height: 100%;
      border: 0;
    }
    @media (max-height: 450px) {
      .fsv-snowpot-card {
        width: min(540px, calc(100vw - 24px));
        padding: 8px 12px;
      }
      .fsv-snowpot-head { padding-bottom: 5px; }
      .fsv-snowpot-title { font-size: 14px; }
      .fsv-snowpot-stage { margin: 4px 0; }
      .fsv-snowpot-canvas {
        width: min(460px, calc(100vw - 56px));
        height: min(244px, calc(100dvh - 116px));
      }
      .fsv-snowpot-foot { padding-top: 5px; }
      .fsv-snowpot-btn { min-height: 30px; padding: 4px 10px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .fsv-snowpot-modal, .fsv-snowpot-card {
        transition-duration: 140ms !important;
        transform: none !important;
      }
    }
  `;
  document.head.appendChild(st);
}

/**
 * 构建一棵自左下花盆口向上斜展的有机雪树枝干结构（相对内框归一化坐标 0..1）
 */
function buildTreeSkeleton() {
  // 盆口中心约在内框 (0.29, 0.77)
  const branches = [
    // 主干弧线
    { p0: [0.29, 0.77], p1: [0.30, 0.61], p2: [0.39, 0.45], p3: [0.50, 0.25], w: 4.0, t0: 0.02, t1: 0.44 },
    // 右下大枝
    { p0: [0.34, 0.60], p1: [0.46, 0.56], p2: [0.58, 0.49], p3: [0.73, 0.44], w: 2.7, t0: 0.14, t1: 0.56 },
    // 左中斜枝
    { p0: [0.36, 0.52], p1: [0.27, 0.46], p2: [0.21, 0.37], p3: [0.16, 0.26], w: 2.4, t0: 0.18, t1: 0.58 },
    // 右中上枝（伸向弯月下方）
    { p0: [0.43, 0.40], p1: [0.53, 0.35], p2: [0.64, 0.31], p3: [0.76, 0.27], w: 2.2, t0: 0.24, t1: 0.64 },
    // 左上冠枝
    { p0: [0.45, 0.33], p1: [0.38, 0.26], p2: [0.33, 0.19], p3: [0.29, 0.10], w: 1.9, t0: 0.28, t1: 0.68 },
    // 顶部主冠梢（探向框上沿破框区）
    { p0: [0.50, 0.25], p1: [0.53, 0.17], p2: [0.58, 0.10], p3: [0.64, 0.02], w: 1.7, t0: 0.32, t1: 0.74 },
    // 细副枝们
    { p0: [0.56, 0.50], p1: [0.64, 0.55], p2: [0.71, 0.54], p3: [0.81, 0.52], w: 1.4, t0: 0.34, t1: 0.72 },
    { p0: [0.25, 0.42], p1: [0.22, 0.34], p2: [0.24, 0.26], p3: [0.22, 0.17], w: 1.3, t0: 0.36, t1: 0.74 },
    { p0: [0.60, 0.32], p1: [0.68, 0.25], p2: [0.74, 0.18], p3: [0.83, 0.13], w: 1.3, t0: 0.38, t1: 0.78 },
  ];
  return branches;
}

function evalCubicPt(b, u) {
  const t = Math.max(0, Math.min(1, u));
  const inv = 1 - t;
  return [
    inv * inv * inv * b.p0[0] + 3 * inv * inv * t * b.p1[0] + 3 * inv * t * t * b.p2[0] + t * t * t * b.p3[0],
    inv * inv * inv * b.p0[1] + 3 * inv * inv * t * b.p1[1] + 3 * inv * t * t * b.p2[1] + t * t * t * b.p3[1],
  ];
}

export function createSnowPotFx() {
  injectStyles();

  let modal = null;
  let iframeModal = null;
  let iframeEl = null;
  let iframeOpen = false;
  let titleEl = null;
  let subEl = null;
  let captionEl = null;
  let canvas = null;
  let replayBtn = null;
  let closeBtn = null;

  let isOpen = false;
  let rafId = 0;
  let startMs = 0;
  let lastTs = 0;
  let playCount = 0;
  let lastTrigger = null;
  let autoCloseTimer = null;

  let treeParticles = [];
  let breakoutParticles = [];
  let bgStars = [];
  let layout = null;
  let staticBgCanvas = null;
  const branches = buildTreeSkeleton();

  function ensureDom() {
    if (modal) return;
    modal = document.createElement('div');
    modal.id = 'fsv-snowpot-modal';
    modal.className = 'fsv-snowpot-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="fsv-snowpot-card">
        <div class="fsv-snowpot-head">
          <h3 class="fsv-snowpot-title" id="fsv-snowpot-title">雪夜花盆</h3>
          <span class="fsv-snowpot-sub" id="fsv-snowpot-sub">雪粒从盆口升起 · 破框飘向冬夜</span>
        </div>
        <div class="fsv-snowpot-stage">
          <canvas class="fsv-snowpot-canvas" id="fsv-snowpot-canvas" title="轻点夜空再落一次雪"></canvas>
        </div>
        <div class="fsv-snowpot-foot">
          <span class="fsv-snowpot-caption" id="fsv-snowpot-caption">轻触画框可再落一次雪</span>
          <div class="fsv-snowpot-actions">
            <button type="button" class="fsv-snowpot-btn" id="fsv-snowpot-replay">再落一次雪</button>
            <button type="button" class="fsv-snowpot-btn" id="fsv-snowpot-studio">独立互动版</button>
            <button type="button" class="fsv-snowpot-btn is-primary" id="fsv-snowpot-close">收好画框</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    titleEl = modal.querySelector('#fsv-snowpot-title');
    subEl = modal.querySelector('#fsv-snowpot-sub');
    captionEl = modal.querySelector('#fsv-snowpot-caption');
    canvas = modal.querySelector('#fsv-snowpot-canvas');
    replayBtn = modal.querySelector('#fsv-snowpot-replay');
    closeBtn = modal.querySelector('#fsv-snowpot-close');

    const doReplay = (ev) => {
      ev?.stopPropagation?.();
      clearAutoClose();
      replay();
    };
    replayBtn.addEventListener('click', doReplay);
    modal.querySelector('#fsv-snowpot-studio')?.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
      openInteractive();
    });
    canvas.addEventListener('click', doReplay);
    closeBtn.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    window.addEventListener('keydown', (e) => {
      if (isOpen && e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (iframeOpen && e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeInteractive();
      }
    }, true);
    window.addEventListener('message', (ev) => {
      if (ev?.data?.type === 'fsv:close-snow-pot' && iframeOpen) {
        closeInteractive();
      }
    });
  }

  function ensureIframeModal() {
    if (iframeModal) return;
    iframeModal = document.createElement('div');
    iframeModal.id = 'fsv-snowpot-iframe-modal';
    iframeModal.className = 'fsv-snowpot-iframe-modal';
    iframeModal.setAttribute('role', 'dialog');
    iframeModal.setAttribute('aria-modal', 'true');
    iframeModal.setAttribute('aria-hidden', 'true');
    iframeEl = document.createElement('iframe');
    iframeEl.id = 'fsv-snowpot-iframe';
    iframeEl.title = '雪夜花盆独立粒子交互项目';
    iframeModal.appendChild(iframeEl);
    document.body.appendChild(iframeModal);
  }

  function openInteractive() {
    ensureDom();
    ensureIframeModal();
    if (!iframeOpen) {
      lastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : lastTrigger;
    }
    if (isOpen) close();
    try { document.exitPointerLock?.(); } catch (_) {}
    iframeOpen = true;
    if (typeof window !== 'undefined') window.__snowPotModalOpen = true;
    const curSrc = iframeEl.getAttribute('src');
    const curSrcdoc = iframeEl.getAttribute('srcdoc');
    if (!curSrcdoc && (!curSrc || curSrc === 'about:blank')) {
      if (typeof window !== 'undefined' && window.__SNOWPOT_HTML) {
        iframeEl.removeAttribute('src');
        iframeEl.setAttribute('srcdoc', window.__SNOWPOT_HTML);
      } else {
        iframeEl.setAttribute('src', './snow-pot/index.html?embed=1&v=20261224r51b2');
      }
    } else {
      try { iframeEl.contentWindow?.postMessage({ type: 'snowpot-visibility', visible: true }, '*'); } catch (_) {}
    }
    iframeModal.classList.add('is-open');
    iframeModal.setAttribute('aria-hidden', 'false');
  }

  function closeInteractive() {
    if (!iframeOpen) return;
    iframeOpen = false;
    if (typeof window !== 'undefined') window.__snowPotModalOpen = false;
    try { iframeEl?.contentWindow?.postMessage({ type: 'snowpot-visibility', visible: false }, '*'); } catch (_) {}
    iframeModal?.classList.remove('is-open');
    iframeModal?.setAttribute('aria-hidden', 'true');
    if (lastTrigger && document.contains(lastTrigger)) {
      try { lastTrigger.focus({ preventScroll: true }); } catch (_) {}
      lastTrigger = null;
    }
  }

  function clearAutoClose() {
    if (autoCloseTimer) {
      clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function computeLayout() {
    const cssW = Math.max(280, canvas.clientWidth || 460);
    const cssH = Math.max(200, canvas.clientHeight || 340);
    const mobile = isCompactViewport();
    const dpr = mobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    // 外围留出显著「破框」留白走廊，使枝梢雪粒真实飘越午夜蓝框边界
    const padX = Math.round(cssW * 0.13);
    const padTop = Math.round(cssH * 0.13);
    const padBot = Math.round(cssH * 0.08);
    const fx = padX;
    const fy = padTop;
    const fw = cssW - padX * 2;
    const fh = cssH - padTop - padBot;

    layout = { cssW, cssH, dpr, fx, fy, fw, fh, mobile };
    buildStaticBackdropCache(layout);
    return layout;
  }

  function buildStaticBackdropCache(L) {
    staticBgCanvas = document.createElement('canvas');
    staticBgCanvas.width = Math.round(L.cssW * L.dpr);
    staticBgCanvas.height = Math.round(L.cssH * L.dpr);
    const ctx = staticBgCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    const { cssW, cssH, fx, fy, fw, fh } = L;

    // 1) 外围暖旧棉纸底
    ctx.fillStyle = '#efe5d2';
    ctx.fillRect(0, 0, cssW, cssH);

    // 2) 内框午夜蓝灰雪夜天空
    const skyGrad = ctx.createLinearGradient(fx, fy, fx, fy + fh);
    skyGrad.addColorStop(0, '#162336');
    skyGrad.addColorStop(0.62, '#1d2e45');
    skyGrad.addColorStop(1, '#26384d');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(fx, fy, fw, fh);

    // 细铜双线复古画框边
    ctx.strokeStyle = 'rgba(208, 178, 128, 0.54)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);
    ctx.strokeStyle = 'rgba(130, 98, 62, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(fx - 4.5, fy - 4.5, fw + 9, fh + 9);

    // 3) 右上角淡暖金弯月
    const moonX = fx + fw * 0.82;
    const moonY = fy + fh * 0.19;
    const moonR = Math.max(15, Math.min(24, fw * 0.068));
    const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 2.2);
    halo.addColorStop(0, 'rgba(235, 212, 156, 0.24)');
    halo.addColorStop(1, 'rgba(235, 212, 156, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ecd59c';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0.32 * Math.PI, 1.78 * Math.PI, false);
    ctx.quadraticCurveTo(moonX + moonR * 0.14, moonY - moonR * 0.08, moonX + Math.cos(0.32 * Math.PI) * moonR, moonY + Math.sin(0.32 * Math.PI) * moonR);
    ctx.closePath();
    ctx.fill();

    // 4) 细雪地平线与左下复古赤陶小花盆
    const floorY = fy + fh * 0.89;
    ctx.fillStyle = 'rgba(220, 230, 240, 0.16)';
    ctx.fillRect(fx + 1, floorY, fw - 2, fy + fh - floorY - 1);

    const potCx = fx + fw * 0.29;
    const potTopY = fy + fh * 0.76;
    const potBotY = fy + fh * 0.92;
    const rimW = fw * 0.15;
    const botW = fw * 0.095;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.42)';
    ctx.beginPath();
    ctx.ellipse(potCx, potBotY + 2, botW * 0.72, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const potGrad = ctx.createLinearGradient(potCx - rimW * 0.5, potTopY, potCx + rimW * 0.5, potBotY);
    potGrad.addColorStop(0, '#9c624b');
    potGrad.addColorStop(0.55, '#824e3b');
    potGrad.addColorStop(1, '#61382a');
    ctx.fillStyle = potGrad;
    ctx.beginPath();
    ctx.moveTo(potCx - rimW * 0.46, potTopY + 6);
    ctx.lineTo(potCx + rimW * 0.46, potTopY + 6);
    ctx.lineTo(potCx + botW * 0.5, potBotY);
    ctx.lineTo(potCx - botW * 0.5, potBotY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a86c53';
    ctx.fillRect(potCx - rimW * 0.54, potTopY - 2, rimW * 1.08, 9);
    ctx.fillStyle = 'rgba(242, 238, 228, 0.76)';
    ctx.fillRect(potCx - rimW * 0.50, potTopY - 3, rimW * 0.62, 2.5);
  }

  function initParticles(seedOffset = 0) {
    const L = layout || computeLayout();
    const r = seededRand(202612240 + seedOffset * 97);
    const mobile = L.mobile;
    const treeCount = mobile ? 310 : 620;
    const breakCount = mobile ? 120 : 240;

    // 低饱和绘本冷暖微雪色板（暖雪白 / 浅冰蓝 / 淡羊皮金 / 霜灰白）
    const colors = ['#f4efe2', '#e7eef4', '#cfdce9', '#e6d3a5', '#f9f5eb'];

    bgStars = [];
    for (let i = 0; i < 26; i++) {
      bgStars.push({
        x: L.fx + L.fw * (0.06 + r() * 0.88),
        y: L.fy + L.fh * (0.06 + r() * 0.56),
        size: 1.0 + r() * 1.4,
        phase: r() * Math.PI * 2,
      });
    }

    const potMouthX = L.fx + L.fw * 0.29;
    const potMouthY = L.fy + L.fh * 0.765;

    treeParticles = [];
    for (let i = 0; i < treeCount; i++) {
      const b = branches[Math.floor(r() * branches.length)];
      const u = Math.pow(r(), 0.72);
      const [nx, ny] = evalCubicPt(b, u);
      const canopySpread = (10 + u * 26) * (L.fw / 340);
      const ang = r() * Math.PI * 2;
      const rad = Math.pow(r(), 0.65) * canopySpread;
      const tx = L.fx + nx * L.fw + Math.cos(ang) * rad;
      const ty = L.fy + ny * L.fh + Math.sin(ang) * rad * 0.78;
      const sx = potMouthX + (r() - 0.5) * (L.fw * 0.12);
      const sy = potMouthY + (r() - 0.5) * 6;
      treeParticles.push({
        sx, sy, tx, ty,
        ctrlX: (sx + tx) * 0.5 + (r() - 0.45) * 44,
        ctrlY: (sy + ty) * 0.5 - (14 + r() * 34),
        delay: Math.round((b.t0 * 1400) + u * 900 + r() * 520),
        dur: 1150 + r() * 950,
        size: (mobile ? 1.5 : 1.7) + r() * 2.1,
        color: colors[Math.floor(r() * colors.length)],
        phase: r() * Math.PI * 2,
        alphaMax: 0.66 + r() * 0.30,
      });
    }

    // 破框飘出雪粒（自枝梢不断越过蓝框四边飞散到外围纸面留白区）
    breakoutParticles = [];
    const tipAnchors = [
      [0.64, 0.04], [0.76, 0.26], [0.82, 0.14], [0.29, 0.11], [0.17, 0.27], [0.74, 0.44], [0.50, 0.22],
    ];
    for (let i = 0; i < breakCount; i++) {
      const anc = tipAnchors[i % tipAnchors.length];
      const ox = L.fx + anc[0] * L.fw + (r() - 0.5) * 26;
      const oy = L.fy + anc[1] * L.fh + (r() - 0.5) * 22;
      const outRight = anc[0] >= 0.45;
      const vx = (outRight ? 1 : -0.75) * (12 + r() * 34) + (r() - 0.4) * 14;
      const vy = -(10 + r() * 26);
      breakoutParticles.push({
        ox, oy, x: ox, y: oy, vx, vy,
        swayAmp: 6 + r() * 14,
        swayFreq: 1.4 + r() * 2.0,
        phase: r() * Math.PI * 2,
        life: 2.2 + r() * 2.4,
        age: -(0.75 + r() * 2.8),
        size: 1.5 + r() * 2.1,
        color: colors[Math.floor(r() * colors.length)],
        alphaMax: 0.62 + r() * 0.32,
      });
    }
  }

  function drawStaticBackdrop(ctx, L, elapsedSec, growth01) {
    const { fx, fy, fw, fh } = L;
    // O(1) 直接拷贝离屏静态画框底图（含棉纸外框、蓝灰夜空、暖金弯月与赤陶花盆）
    if (staticBgCanvas) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(staticBgCanvas, 0, 0);
      ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    }

    // 夜空极克制微星轻闪
    ctx.fillStyle = '#efe6cf';
    for (let i = 0; i < bgStars.length; i++) {
      const s = bgStars[i];
      ctx.globalAlpha = 0.28 + 0.24 * Math.sin(elapsedSec * 1.4 + s.phase);
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;

    // 柔和枝干骨架（随雪粒生长渐显）
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(206, 218, 230, 0.34)';
    for (let i = 0; i < branches.length; i++) {
      const b = branches[i];
      const u = Math.max(0, Math.min(1, (growth01 - b.t0) / Math.max(0.05, b.t1 - b.t0)));
      if (u <= 0.01) continue;
      ctx.lineWidth = b.w * (L.fw / 360);
      ctx.beginPath();
      const [x0, y0] = [fx + b.p0[0] * fw, fy + b.p0[1] * fh];
      ctx.moveTo(x0, y0);
      const steps = 8;
      for (let s = 1; s <= steps; s++) {
        const [px, py] = evalCubicPt(b, (s / steps) * u);
        ctx.lineTo(fx + px * fw, fy + py * fh);
      }
      ctx.stroke();
    }
  }

  function renderFrame(now, { instant = false } = {}) {
    if (!canvas || !layout) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const L = layout;
    const dt = lastTs ? Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000)) : 0.016;
    lastTs = now;
    const elapsedMs = instant ? 3600 : (now - startMs);
    const elapsedSec = elapsedMs / 1000;
    const growth01 = instant ? 1 : Math.max(0, Math.min(1, elapsedMs / 2900));

    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    drawStaticBackdrop(ctx, L, elapsedSec, growth01);

    // 1) 盆口升起并沿枝桠凝结成雪树的粒子（允许自然越出内框顶部微破框）
    for (let i = 0; i < treeParticles.length; i++) {
      const p = treeParticles[i];
      const age = elapsedMs - p.delay;
      if (age < 0) continue;
      const rawT = Math.min(1, age / p.dur);
      const e = 1 - Math.pow(1 - rawT, 3);
      const inv = 1 - e;
      const sway = rawT >= 1 ? Math.sin(elapsedSec * 1.35 + p.phase) * 1.6 : 0;
      const x = inv * inv * p.sx + 2 * inv * e * p.ctrlX + e * e * p.tx + sway;
      const y = inv * inv * p.sy + 2 * inv * e * p.ctrlY + e * e * p.ty + sway * 0.4;
      const alpha = Math.min(1, rawT * 2.6) * p.alphaMax;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(x - p.size * 0.5, y - p.size * 0.5, p.size, p.size);
    }

    // 2) 枝梢逸出并「破框飘散」至午夜蓝框外围画纸的雪粒
    for (let i = 0; i < breakoutParticles.length; i++) {
      const bp = breakoutParticles[i];
      if (instant) {
        const u = ((i * 0.173) % 0.72) + 0.15;
        const bx = bp.ox + bp.vx * u * 1.9;
        const by = bp.oy + bp.vy * u * 1.9;
        ctx.globalAlpha = (1 - u) * bp.alphaMax;
        ctx.fillStyle = bp.color;
        ctx.fillRect(bx - bp.size * 0.5, by - bp.size * 0.5, bp.size, bp.size);
        continue;
      }
      bp.age += dt;
      if (bp.age < 0) continue;
      if (bp.age >= bp.life) {
        bp.age = 0;
        bp.x = bp.ox;
        bp.y = bp.oy;
      }
      const u = bp.age / bp.life;
      bp.x += (bp.vx + Math.sin(elapsedSec * bp.swayFreq + bp.phase) * bp.swayAmp) * dt;
      bp.y += bp.vy * dt;
      if (bp.x < 2 || bp.x > L.cssW - 2 || bp.y < 2 || bp.y > L.cssH - 2) continue;

      const fadeIn = Math.min(1, u / 0.16);
      const fadeOut = 1 - Math.pow(Math.max(0, (u - 0.58) / 0.42), 1.3);
      // 飘出蓝框外时用低饱和冰蓝灰使其在暖棉纸留白区清晰飘逸，凸显“破框感”
      const outsideFrame = (bp.x < L.fx || bp.x > L.fx + L.fw || bp.y < L.fy || bp.y > L.fy + L.fh);
      ctx.globalAlpha = fadeIn * fadeOut * bp.alphaMax * (outsideFrame ? 0.92 : 1.0);
      ctx.fillStyle = outsideFrame ? '#607a96' : bp.color;
      const sz = outsideFrame ? bp.size * 1.25 : bp.size;
      ctx.fillRect(bp.x - sz * 0.5, bp.y - sz * 0.5, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  function startAnimation() {
    stopLoop();
    computeLayout();
    playCount += 1;
    initParticles(playCount);
    startMs = performance.now();
    lastTs = 0;

    if (isFxDisabled() || prefersReducedMotion()) {
      renderFrame(startMs, { instant: true });
      return;
    }

    const loop = (now) => {
      if (!isOpen) {
        stopLoop();
        return;
      }
      renderFrame(now, { instant: false });
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
  }

  function replay() {
    if (!isOpen) {
      open();
      return;
    }
    startAnimation();
  }

  function open({ title = '雪夜花盆', subtitle = '雪粒从盆口升起 · 破框飘向冬夜', caption = '轻触画框可再落一次雪', autoCloseMs = 0 } = {}) {
    ensureDom();
    clearAutoClose();
    if (!isOpen) {
      lastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle;
    if (captionEl) captionEl.textContent = caption;

    isOpen = true;
    if (typeof window !== 'undefined') window.__snowPotModalOpen = true;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      if (isOpen) startAnimation();
    });

    if (autoCloseMs > 0) {
      autoCloseTimer = setTimeout(() => {
        if (isOpen) close();
      }, autoCloseMs);
    }
  }

  function close() {
    clearAutoClose();
    if (!isOpen) return;
    isOpen = false;
    if (typeof window !== 'undefined') window.__snowPotModalOpen = false;
    stopLoop();
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
    if (lastTrigger && document.contains(lastTrigger)) {
      try { lastTrigger.focus({ preventScroll: true }); } catch (_) {}
      lastTrigger = null;
    }
  }

  const api = {
    open,
    close,
    openInteractive,
    closeInteractive,
    replay,
    isOpen: () => isOpen || iframeOpen,
    isInteractiveOpen: () => iframeOpen,
    getState: () => ({
      open: isOpen,
      running: !!rafId,
      playCount,
      treeParticleCount: treeParticles.length,
      breakoutParticleCount: breakoutParticles.length,
      totalParticles: treeParticles.length + breakoutParticles.length,
      disabled: isFxDisabled(),
      reducedMotion: prefersReducedMotion(),
    }),
  };

  if (typeof window !== 'undefined') {
    window.__fsvSnowPotFx = api;
  }
  return api;
}
