/**
 * 《圣诞书 · 初雪山谷》「星芒炸开」独立单次演出模块（Batch 5）
 *
 * 画面意象（纸艺雪夜绘本克制版，严禁黑底高饱和霓虹）：
 * - 阶段一（0..0.34）：一颗淡暖金八芒星沿纤细斜向虚线轨迹平稳爬升至中上定点；
 * - 阶段二（0.34..1.00）：定点只绽放一次、绝不循环——放射弧线星轨舒展，散出大小错落的
 *   暖金(#e9cfa0)与羊皮纸白(#f3ead8)四/八芒星群与轻雪尘，随后阻尼缓停并温柔淡隐；
 * - 落点：合书结局 / 真相揭晓自动播 1 次；自由模式在记忆袋与《边角账》末页提供「星芒」单次触发钮；
 * - 播完/跳过立即 cancelAnimationFrame 并隐藏释放，零外部依赖、零毛玻璃、零横向溢出。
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

function drawStarGlyph(ctx, x, y, rOut, points, rot, fillStyle, strokeStyle) {
  const rIn = rOut * (points === 8 ? 0.26 : 0.30);
  const total = points * 2;
  ctx.beginPath();
  for (let i = 0; i < total; i++) {
    const ang = rot + (i * Math.PI) / points;
    const rad = i % 2 === 0 ? rOut : rIn;
    const px = x + Math.cos(ang) * rad;
    const py = y + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
}

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById('fsv-starburst-styles')) return;
  const st = document.createElement('style');
  st.id = 'fsv-starburst-styles';
  st.textContent = `
    .fsv-starburst-root {
      position: fixed;
      inset: 0;
      z-index: 982;
      pointer-events: none;
      overflow: hidden;
      max-width: 100vw;
      max-height: 100dvh;
      opacity: 0;
      transition: opacity 260ms cubic-bezier(0.22, 1, 0.36, 1);
      user-select: none;
      -webkit-user-select: none;
    }
    .fsv-starburst-root[hidden] { display: none; }
    .fsv-starburst-root.is-visible { opacity: 1; }
    .fsv-starburst-canvas {
      display: block;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
  `;
  document.head.appendChild(st);
}

export function createStarburstFx() {
  injectStyles();

  let rootEl = null;
  let canvas = null;
  let rafId = 0;
  let running = false;
  let playCount = 0;
  let lastMeta = { stars: 0, arcs: 0, dust: 0 };

  function ensureDom() {
    if (rootEl) return;
    rootEl = document.createElement('div');
    rootEl.id = 'fsv-starburst-overlay';
    rootEl.className = 'fsv-starburst-root';
    rootEl.setAttribute('aria-hidden', 'true');
    rootEl.hidden = true;

    canvas = document.createElement('canvas');
    canvas.className = 'fsv-starburst-canvas';
    rootEl.appendChild(canvas);
    document.body.appendChild(rootEl);
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    running = false;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (rootEl) {
      rootEl.classList.remove('is-visible');
      rootEl.hidden = true;
    }
  }

  /**
   * 单次播放「星芒炸开」（绝不循环，播完自动停 rAF 清理）
   */
  function play({ onComplete = null, originNorm = null } = {}) {
    if (isFxDisabled()) {
      onComplete?.({ played: false, disabled: true });
      return false;
    }
    ensureDom();
    stop();

    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 720);
    const mobile = isCompactViewport();
    const dpr = mobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    playCount += 1;
    running = true;
    rootEl.hidden = false;
    void rootEl.offsetWidth;
    rootEl.classList.add('is-visible');

    const reduced = prefersReducedMotion();
    const TOTAL_MS = reduced ? 950 : 3200;
    const CLIMB_END = 0.34;

    // 起点在左下偏中、定点在中上视野黄金位
    const startX = vw * (originNorm ? originNorm[0] : 0.34);
    const startY = vh * (originNorm ? originNorm[1] : 0.72);
    const burstX = vw * 0.52;
    const burstY = vh * 0.38;
    const minDim = Math.min(vw, vh);

    const r = seededRand(202612248 + playCount * 53);
    const arcCount = mobile ? 10 : 14;
    const starCount = mobile ? 26 : 44;
    const dustCount = mobile ? 56 : 124;

    const palette = ['#f6efe0', '#ecd39e', '#e1c489', '#efe7d6', '#faf5ea'];

    const arcs = [];
    for (let i = 0; i < arcCount; i++) {
      const baseAng = (i / arcCount) * Math.PI * 2 + (r() - 0.5) * 0.24;
      const dist = minDim * (0.24 + r() * 0.25);
      const curveBend = (r() < 0.5 ? -1 : 1) * (0.20 + r() * 0.24);
      const midAng = baseAng + curveBend;
      arcs.push({
        ex: burstX + Math.cos(baseAng) * dist,
        ey: burstY + Math.sin(baseAng) * dist,
        cx: burstX + Math.cos(midAng) * dist * 0.56,
        cy: burstY + Math.sin(midAng) * dist * 0.56,
        dashed: i % 2 === 0,
        color: palette[i % palette.length],
        width: 1.25 + r() * 0.75,
        delay: r() * 0.06,
      });
    }

    const stars = [];
    for (let i = 0; i < starCount; i++) {
      const ang = r() * Math.PI * 2;
      const dist = minDim * (0.07 + Math.pow(r(), 0.72) * 0.40);
      stars.push({
        ang,
        dist,
        bend: (r() - 0.5) * 28,
        rOut: (mobile ? 5.2 : 6.4) + r() * (mobile ? 7.2 : 9.8),
        points: r() < 0.42 ? 8 : 4,
        rot: r() * Math.PI,
        vRot: (r() - 0.5) * 1.4,
        color: palette[Math.floor(r() * palette.length)],
        delay: r() * 0.10,
        alphaMax: 0.72 + r() * 0.26,
      });
    }

    const dust = [];
    for (let i = 0; i < dustCount; i++) {
      const ang = r() * Math.PI * 2;
      const dist = minDim * (0.05 + Math.pow(r(), 0.65) * 0.46);
      dust.push({
        ex: burstX + Math.cos(ang) * dist,
        ey: burstY + Math.sin(ang) * dist + (r() * 24),
        size: 1.5 + r() * 2.1,
        color: palette[Math.floor(r() * palette.length)],
        delay: r() * 0.12,
        alphaMax: 0.52 + r() * 0.40,
      });
    }
    lastMeta = { stars: stars.length, arcs: arcs.length, dust: dust.length };

    // 预建午夜纸纱径向渐变（零每帧重建开销，仅调 globalAlpha）
    const veilGrad = ctx.createRadialGradient(burstX, burstY, minDim * 0.04, burstX, burstY, minDim * 0.74);
    veilGrad.addColorStop(0, 'rgba(15, 23, 38, 0.64)');
    veilGrad.addColorStop(0.62, 'rgba(13, 20, 33, 0.42)');
    veilGrad.addColorStop(1, 'rgba(13, 20, 33, 0)');
    const climbCtrlX = (startX + burstX) * 0.5;
    const climbCtrlY = (startY + burstY) * 0.5 - 38;
    const solidDash = [];
    const fineDash = [4, 6];
    const arcDash = [4, 5];

    const t0 = performance.now();

    const step = (now) => {
      if (!running) return;
      const p = Math.min(1, (now - t0) / TOTAL_MS);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      // 极克制午夜纸纱暗衬（托出淡金与羊皮纸星芒，绝无纯黑荧光霓虹）
      const veilEnv = p < 0.14 ? (p / 0.14) : (p > 0.76 ? Math.max(0, (1 - p) / 0.24) : 1);
      if (veilEnv > 0.01) {
        ctx.globalAlpha = veilEnv;
        ctx.fillStyle = veilGrad;
        ctx.fillRect(0, 0, vw, vh);
      }

      if (reduced) {
        const a = Math.sin(p * Math.PI) * 0.90;
        ctx.globalAlpha = a;
        drawStarGlyph(ctx, burstX, burstY, 24, 8, 0, '#e9cfa0', '#f3ead8');
        for (let i = 0; i < Math.min(12, stars.length); i++) {
          const s = stars[i];
          const sx = burstX + Math.cos(s.ang) * s.dist * 0.55;
          const sy = burstY + Math.sin(s.ang) * s.dist * 0.55;
          ctx.globalAlpha = a * 0.72;
          drawStarGlyph(ctx, sx, sy, s.rOut * 0.72, s.points, s.rot, s.color, null);
        }
        ctx.globalAlpha = 1;
      } else {
        // 阶段一：单颗八芒星沿纤细斜虚线爬升蓄力
        const climbU = Math.min(1, p / CLIMB_END);
        const climbEase = 1 - Math.pow(1 - climbU, 2.4);
        const invC = 1 - climbEase;
        const q01x = startX + (climbCtrlX - startX) * climbEase;
        const q01y = startY + (climbCtrlY - startY) * climbEase;
        const curX = invC * invC * startX + 2 * invC * climbEase * climbCtrlX + climbEase * climbEase * burstX;
        const curY = invC * invC * startY + 2 * invC * climbEase * climbCtrlY + climbEase * climbEase * burstY;
        const trailFade = p <= CLIMB_END ? 1 : Math.max(0, 1 - (p - CLIMB_END) / 0.30);

        if (trailFade > 0.01) {
          ctx.globalAlpha = 0.80 * trailFade;
          ctx.strokeStyle = '#ecd4a2';
          ctx.lineWidth = 1.65;
          ctx.setLineDash(fineDash);
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.quadraticCurveTo(q01x, q01y, curX, curY);
          ctx.stroke();
          ctx.setLineDash(solidDash);

          if (p <= CLIMB_END + 0.05) {
            const leadScale = 0.80 + climbEase * 0.60;
            ctx.globalAlpha = Math.min(1, climbU * 3.5) * trailFade;
            drawStarGlyph(ctx, curX, curY, 16.5 * leadScale, 8, climbEase * 0.8, '#f6efe0', '#dfb973');
          }
        }

        // 阶段二：定点优雅绽放（零 save/restore 高性能绘制放射弧线 + 四/八芒星群 + 羊皮纸微雪尘）
        if (p >= CLIMB_END) {
          const bp = (p - CLIMB_END) / (1 - CLIMB_END);
          const fadeOut = bp > 0.64 ? Math.max(0, 1 - (bp - 0.64) / 0.36) : 1;

          // 中心温润柔光环与中心主八芒星闪耀
          if (bp < 0.48) {
            const ringU = bp / 0.48;
            const ringR = 14 + (1 - Math.pow(1 - ringU, 3)) * minDim * 0.19;
            ctx.globalAlpha = (1 - ringU) * 0.62;
            ctx.strokeStyle = '#efd8a8';
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            ctx.arc(burstX, burstY, ringR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.globalAlpha = (1 - ringU) * 0.85;
            drawStarGlyph(ctx, burstX, burstY, 22 * (1 - ringU * 0.35), 8, ringU * 0.6, '#f7f0e0', '#e4c280');
          }

          // 放射曲线星轨（单次 De Casteljau 局部二次贝塞尔，极速零分配）
          for (let i = 0; i < arcs.length; i++) {
            const a = arcs[i];
            const au = Math.max(0, Math.min(1, (bp - a.delay) / 0.62));
            if (au <= 0.01) continue;
            const e = 1 - Math.pow(1 - au, 3);
            const inv = 1 - e;
            const pcx = burstX + (a.cx - burstX) * e;
            const pcy = burstY + (a.cy - burstY) * e;
            const pex = inv * inv * burstX + 2 * inv * e * a.cx + e * e * a.ex;
            const pey = inv * inv * burstY + 2 * inv * e * a.cy + e * e * a.ey;
            ctx.globalAlpha = Math.sin(Math.min(1, au * 1.4) * Math.PI * 0.5) * 0.68 * fadeOut;
            ctx.strokeStyle = a.color;
            ctx.lineWidth = a.width;
            ctx.setLineDash(a.dashed ? arcDash : solidDash);
            ctx.beginPath();
            ctx.moveTo(burstX, burstY);
            ctx.quadraticCurveTo(pcx, pcy, pex, pey);
            ctx.stroke();
          }
          ctx.setLineDash(solidDash);

          // 四/八芒星群阻尼飞散
          for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            const su = Math.max(0, Math.min(1, (bp - s.delay) / 0.78));
            if (su <= 0.005) continue;
            const e = 1 - Math.pow(1 - su, 3.2);
            const sx = burstX + Math.cos(s.ang) * s.dist * e + Math.sin(su * Math.PI) * s.bend * 0.35;
            const sy = burstY + Math.sin(s.ang) * s.dist * e + su * su * 14;
            const twinkle = 0.85 + 0.15 * Math.sin(bp * 16 + i);
            ctx.globalAlpha = Math.min(1, su * 4) * s.alphaMax * fadeOut * twinkle;
            drawStarGlyph(ctx, sx, sy, s.rOut * (0.48 + 0.52 * e), s.points, s.rot + e * s.vRot, s.color, null);
          }

          // 羊皮纸白微雪星尘
          for (let i = 0; i < dust.length; i++) {
            const d = dust[i];
            const du = Math.max(0, Math.min(1, (bp - d.delay) / 0.82));
            if (du <= 0.005) continue;
            const e = 1 - Math.pow(1 - du, 2.8);
            const dx = burstX + (d.ex - burstX) * e;
            const dy = burstY + (d.ey - burstY) * e + du * du * 18;
            ctx.globalAlpha = Math.min(1, du * 3) * d.alphaMax * fadeOut;
            ctx.fillStyle = d.color;
            ctx.fillRect(dx - d.size * 0.5, dy - d.size * 0.5, d.size, d.size);
          }
          ctx.globalAlpha = 1;
        }
      }

      if (p < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        stop();
        onComplete?.({ played: true, playCount });
      }
    };
    rafId = requestAnimationFrame(step);
    return true;
  }

  const api = {
    play,
    stop,
    isRunning: () => running,
    getState: () => ({
      running,
      playCount,
      ...lastMeta,
      disabled: isFxDisabled(),
      reducedMotion: prefersReducedMotion(),
    }),
  };

  if (typeof window !== 'undefined') {
    window.__fsvStarburstFx = api;
  }
  return api;
}
