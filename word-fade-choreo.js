/**
 * 《初雪山谷》「单词消失四词整合」独立演出模块
 * - 严格“一词一处、永不连排”，统一挂载在主窗口顶层，跨 iframe 无缝衔接 8s 慢合书
 * - 死锁每个字母原始槽位（独立 span，绝不 display:none 或折叠宽度），保留词始终钉死原横向坐标
 * - 350ms 防误触保护期 + 之后点击/Esc 跳过（严格 stopPropagation + preventDefault 防穿透）
 * - 支持 prefers-reduced-motion: reduce、window.__FSV_WORD_FADE_ENABLED 与 ?wordFade=0 一键回滚
 */

export const WORD_FADE_NODES = Object.freeze({
  truth_reveal: Object.freeze({
    node: 'truth_reveal',
    word: 'believe',
    keepIndices: Object.freeze([2, 3, 4]), // lie
    effectStyle: 'retype', // 32 Retype 纸艺词根保留改字：保留 lie，斜划折隐余字
    durationMs: 2400,
    holdMs: 1200,
    exitMs: 480,
    staggerMs: 135,
    placement: 'center',
    veil: true,
    modal: true,
    sinkPx: 0,
    enabled: true,
    chineseWhisper: '以为是真的那页，原来只是被写进来的',
  }),
  ending_close_book: Object.freeze({
    node: 'ending_close_book',
    word: 'remember',
    keepIndices: Object.freeze([2, 3]), // me
    effectStyle: 'converge', // 25 Converge 合书微粒汇聚：左右页微雪纸尘向书脊中轴收合凝拢
    durationMs: 3600,
    holdMs: 1500,
    exitMs: 1800, // 与主窗口 8s 慢合书前 1.8s 纸背压暗同步溶入纸纹
    staggerMs: 125,
    placement: 'lower-third',
    veil: false,
    modal: true,
    sinkPx: 2,
    enabled: true,
    chineseWhisper: '合上之前，只留这一笔',
  }),
  year5_opening: Object.freeze({
    node: 'year5_opening',
    word: 'alone',
    keepIndices: Object.freeze([2, 3, 4]), // one
    effectStyle: 'fall_apart', // 24 Fall Apart 纸屑雪粒解体散落
    durationMs: 2200,
    holdMs: 1000,
    exitMs: 600,
    staggerMs: 120,
    placement: 'center-upper',
    veil: false,
    modal: false,
    sinkPx: 0,
    enabled: true,
    chineseWhisper: '第五年的雪，落得比前四年更轻',
  }),
  traveler_or_teddy_farewell: Object.freeze({
    node: 'traveler_or_teddy_farewell',
    word: 'friend',
    keepIndices: Object.freeze([3, 4, 5]), // end
    effectStyle: 'fall_apart', // 24 Fall Apart 纸屑雪粒解体散落（自由模式直触 + 告别节点复用）
    durationMs: 2400,
    holdMs: 1200,
    exitMs: 600,
    staggerMs: 120,
    placement: 'center',
    veil: false,
    modal: true,
    sinkPx: 0,
    enabled: true,
    chineseWhisper: '走到冬夜尽头，仍留这半程光',
  }),
});

const GUARD_MS = 350;

function readInitialEnabled() {
  if (typeof window === 'undefined') return false;
  try {
    const qs = new URLSearchParams(window.location.search || '');
    const p = qs.get('wordFade');
    if (p === '0' || p === 'false' || p === 'off') {
      window.__FSV_WORD_FADE_ENABLED = false;
      return false;
    }
  } catch (_) {}
  if (typeof window.__FSV_WORD_FADE_ENABLED === 'boolean') {
    return window.__FSV_WORD_FADE_ENABLED;
  }
  window.__FSV_WORD_FADE_ENABLED = true;
  return true;
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

function isLeibox2Enabled() {
  if (typeof window === 'undefined') return true;
  try {
    const p = new URLSearchParams(window.location.search || '').get('leibox2');
    if (p === '0' || p === 'false' || p === 'off') return false;
  } catch (_) {}
  if (typeof window.__FSV_LEIBOX2_ENABLED === 'boolean') return window.__FSV_LEIBOX2_ENABLED;
  return true;
}

function isFxPackEnabled() {
  if (typeof window === 'undefined') return true;
  try {
    const p = new URLSearchParams(window.location.search || '').get('fxPack');
    if (p === '0' || p === 'false' || p === 'off') return false;
  } catch (_) {}
  if (typeof window.__FSV_FX_PACK_ENABLED === 'boolean') return window.__FSV_FX_PACK_ENABLED;
  return true;
}

function isCompactViewport() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 920 || window.innerHeight <= 520;
}

export function createWordFadeChoreo() {
  readInitialEnabled();

  let rootEl = null;
  let stageEl = null;
  let wordEl = null;
  let whisperEl = null;
  let bloomCanvas = null;
  let fxCanvas = null;
  let bloomRafId = 0;
  let fxRafId = 0;

  let activeRun = null;
  let runSeq = 0;

  function ensureDom() {
    if (rootEl) return rootEl;
    if (typeof document === 'undefined' || !document.body) return null;
    rootEl = document.createElement('div');
    rootEl.id = 'fsv-word-fade-overlay';
    rootEl.className = 'fsv-wf-root';
    rootEl.setAttribute('role', 'status');
    rootEl.setAttribute('aria-live', 'polite');
    rootEl.hidden = true;

    fxCanvas = document.createElement('canvas');
    fxCanvas.className = 'fsv-wf-fx-canvas';
    fxCanvas.setAttribute('aria-hidden', 'true');

    stageEl = document.createElement('div');
    stageEl.className = 'fsv-wf-stage';

    bloomCanvas = document.createElement('canvas');
    bloomCanvas.className = 'fsv-wf-bloom-canvas';
    bloomCanvas.setAttribute('aria-hidden', 'true');

    wordEl = document.createElement('div');
    wordEl.className = 'fsv-wf-word';

    whisperEl = document.createElement('p');
    whisperEl.className = 'fsv-wf-whisper';

    stageEl.append(bloomCanvas, wordEl, whisperEl);
    rootEl.append(fxCanvas, stageEl);
    document.body.appendChild(rootEl);

    // 防穿透拦截：保护期内吸收点击，350ms 后允许点击跳过（绝不透传底层 3D/机关/二次合书）
    const onPointer = (ev) => {
      if (!activeRun || !activeRun.cfg.modal) return;
      ev.stopPropagation();
      ev.preventDefault();
      if (performance.now() < activeRun.guardUntil) return;
      finishActiveRun({ skipped: true });
    };
    rootEl.addEventListener('pointerdown', onPointer, true);
    rootEl.addEventListener('click', onPointer, true);

    window.addEventListener('keydown', (ev) => {
      if (!activeRun) return;
      if (ev.code === 'Escape') {
        ev.stopPropagation();
        ev.preventDefault();
        if (performance.now() < activeRun.guardUntil) return;
        finishActiveRun({ skipped: true });
      }
    }, true);

    return rootEl;
  }

  function clearTimers(run) {
    if (!run) return;
    if (run.settleTimer) clearTimeout(run.settleTimer);
    if (run.whisperTimer) clearTimeout(run.whisperTimer);
    if (run.exitTimer) clearTimeout(run.exitTimer);
    if (run.doneTimer) clearTimeout(run.doneTimer);
    run.settleTimer = null;
    run.whisperTimer = null;
    run.exitTimer = null;
    run.doneTimer = null;
  }

  function stopBloomCanvas() {
    if (bloomRafId) {
      cancelAnimationFrame(bloomRafId);
      bloomRafId = 0;
    }
    if (bloomCanvas) {
      const ctx = bloomCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, bloomCanvas.width, bloomCanvas.height);
    }
  }

  function stopFxCanvas() {
    if (fxRafId) {
      cancelAnimationFrame(fxRafId);
      fxRafId = 0;
    }
    if (fxCanvas) {
      const ctx = fxCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    }
  }

  // 24 Fall Apart：非保留字母解体为纸屑微雪与淡墨点，物理重力+风阻摆动+翻面飘落（严格视口裁切零滚动条）
  function startFallApartCanvas(run, singleFadeDur, fadeOrderMap) {
    stopFxCanvas();
    if (!fxCanvas || !wordEl || run.reduced || !isFxPackEnabled()) return;

    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 720);
    const mobile = isCompactViewport();
    const dpr = mobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.round(vw * dpr);
    fxCanvas.height = Math.round(vh * dpr);
    const ctx = fxCanvas.getContext('2d');
    if (!ctx) return;

    const perChar = mobile ? 20 : 34;
    const spans = wordEl.querySelectorAll('.fsv-wf-ch.is-fade');
    let seed = (run.cfg.word.length * 3571 + run.id * 131 + 19) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // 低饱和绘本纸艺色板：铁胆墨屑、深棕纤维、浅金纸屑、旧羊皮纸片、微雪粒（在浅纸卡与雪夜底上均清晰）
    const palette = ['#2d1f15', '#5a4532', '#9b7b4c', '#efe5cf', '#f7f2e7'];
    const particles = [];

    spans.forEach((sp, spIdx) => {
      const r = sp.getBoundingClientRect();
      const idx = Number(sp.dataset.charIndex || 0);
      const baseDelay = fadeOrderMap.get(idx) || 0;
      const sideBias = spIdx < spans.length * 0.5 ? -1 : 1;
      for (let i = 0; i < perChar; i++) {
        const isPaperChip = rnd() < 0.62;
        const px = r.left + r.width * (0.10 + rnd() * 0.80);
        const py = r.top + r.height * (0.14 + rnd() * 0.72);
        particles.push({
          x: px,
          y: py,
          vx: sideBias * (22 + rnd() * 58) + (rnd() - 0.5) * 48,
          vy: -(16 + rnd() * 34),
          gravity: isPaperChip ? (44 + rnd() * 48) : (24 + rnd() * 28),
          drag: isPaperChip ? 0.968 : 0.982,
          swayAmp: 12 + rnd() * 24,
          swayFreq: 2.2 + rnd() * 2.8,
          phase: rnd() * Math.PI * 2,
          rot: rnd() * Math.PI * 2,
          vRot: (rnd() - 0.5) * 5.6,
          w: isPaperChip ? (3.0 + rnd() * 4.8) : (1.7 + rnd() * 2.2),
          h: isPaperChip ? (1.5 + rnd() * 2.6) : (1.7 + rnd() * 2.2),
          isPaperChip,
          color: palette[Math.floor(rnd() * palette.length)],
          delay: baseDelay + Math.round(rnd() * Math.min(280, singleFadeDur * 0.28)),
          life: 1150 + rnd() * 1050,
          alphaMax: isPaperChip ? (0.82 + rnd() * 0.16) : (0.72 + rnd() * 0.22),
        });
      }
    });

    if (!particles.length) return;
    run.fxParticleCount = particles.length;
    let lastTs = performance.now();

    const step = (now) => {
      if (activeRun !== run || run.finalized) {
        stopFxCanvas();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const elapsed = now - run.startedAt;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      let alive = false;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const age = elapsed - p.delay;
        if (age < 0) { alive = true; continue; }
        const t = age / p.life;
        if (t >= 1) continue;
        alive = true;

        p.vy += p.gravity * dt;
        const dragPow = Math.pow(p.drag, dt * 60);
        p.vx *= dragPow;
        p.vy *= dragPow;
        p.x += (p.vx + Math.sin(age * 0.001 * p.swayFreq + p.phase) * p.swayAmp) * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;

        if (p.x < -16 || p.x > vw + 16 || p.y > vh + 16) continue;

        const fadeIn = Math.min(1, t / 0.12);
        const fadeOut = 1 - Math.pow(Math.max(0, (t - 0.58) / 0.42), 1.4);
        const alpha = fadeIn * fadeOut * p.alphaMax;
        if (alpha <= 0.01) continue;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.isPaperChip) {
          const c = Math.cos(p.rot);
          const s = Math.sin(p.rot);
          const flipScale = 0.35 + 0.65 * Math.abs(Math.cos(p.rot * 1.4 + p.phase));
          ctx.setTransform(dpr * c, dpr * s, -dpr * s * flipScale, dpr * c * flipScale, dpr * p.x, dpr * p.y);
          ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
        } else {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.w * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (alive) {
        fxRafId = requestAnimationFrame(step);
      } else {
        stopFxCanvas();
      }
    };
    fxRafId = requestAnimationFrame(step);
  }

  // 25 Converge：合书汇聚——左右两页微雪与羊皮纸尘沿阻尼弧线向垂直书脊中轴及保留词 me 轻柔凝拢（高性能无 save/restore 批绘）
  function startConvergeCanvas(run) {
    stopFxCanvas();
    if (!fxCanvas || !wordEl || run.reduced || !isFxPackEnabled()) return;

    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 720);
    const mobile = isCompactViewport();
    const dpr = mobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.round(vw * dpr);
    fxCanvas.height = Math.round(vh * dpr);
    const ctx = fxCanvas.getContext('2d');
    if (!ctx) return;

    const keepSpans = Array.from(wordEl.querySelectorAll('.fsv-wf-ch.is-keep'));
    let targetX = vw * 0.5;
    let targetY = vh * 0.72;
    if (keepSpans.length > 0) {
      let sx = 0; let sy = 0;
      keepSpans.forEach((sp) => {
        const r = sp.getBoundingClientRect();
        sx += r.left + r.width * 0.5;
        sy += r.top + r.height * 0.5;
      });
      targetX = sx / keepSpans.length;
      targetY = sy / keepSpans.length;
    }

    const count = mobile ? 180 : 360;
    let seed = (run.id * 977 + 5025) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const colors = ['#f3ead8', '#e6dac3', '#d8bc86', '#c9b496', '#f8f4eb'];
    const particles = [];
    for (let i = 0; i < count; i++) {
      const side = (i % 2 === 0 ? -1 : 1);
      const fromWordBand = rnd() < 0.34;
      const sx = fromWordBand
        ? targetX + side * (48 + rnd() * Math.min(vw * 0.38, 340))
        : (side < 0 ? rnd() * vw * 0.44 : vw * 0.56 + rnd() * vw * 0.44);
      const sy = fromWordBand
        ? targetY + (rnd() - 0.5) * 140
        : vh * (0.08 + rnd() * 0.84);
      const spinePull = rnd() < 0.58;
      const ex = targetX + (rnd() - 0.5) * (spinePull ? 10 : 54);
      const ey = spinePull
        ? (vh * 0.14 + rnd() * vh * 0.72) * 0.45 + targetY * 0.55
        : targetY + (rnd() - 0.5) * 26;
      const ctrlX = (sx + ex) * 0.5 + side * (16 + rnd() * 44);
      const ctrlY = (sy + ey) * 0.5 - (18 + rnd() * 52);
      particles.push({
        sx, sy, ctrlX, ctrlY, ex, ey,
        r: 1.2 + rnd() * 2.0,
        isFiber: rnd() < 0.32,
        rot: rnd() * Math.PI,
        colorIdx: Math.floor(rnd() * colors.length),
        delay: Math.round(rnd() * 880),
        dur: 1750 + rnd() * 1450,
        alphaMax: 0.44 + rnd() * 0.38,
      });
    }

    run.fxParticleCount = particles.length;
    const totalSpan = run.cfg.durationMs + run.cfg.holdMs + 600;
    const halfH = vh * 0.44;
    const spineGrad = ctx.createLinearGradient(targetX, Math.max(0, targetY - halfH), targetX, Math.min(vh, targetY + halfH));
    spineGrad.addColorStop(0, 'rgba(232, 214, 178, 0)');
    spineGrad.addColorStop(0.5, 'rgba(226, 200, 148, 1)');
    spineGrad.addColorStop(1, 'rgba(232, 214, 178, 0)');

    const step = (now) => {
      if (activeRun !== run || run.finalized) {
        stopFxCanvas();
        return;
      }
      const elapsed = now - run.startedAt;
      if (elapsed > totalSpan + 1200) {
        stopFxCanvas();
        return;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      const spineP = Math.max(0, Math.min(1, elapsed / (run.cfg.durationMs * 0.92)));
      const spineExit = run.exiting ? Math.max(0, 1 - (now - (run.exitStartedAt || now)) / Math.max(240, run.cfg.exitMs)) : 1;
      const spineAlpha = Math.sin(Math.min(1, spineP) * Math.PI * 0.85) * 0.28 * spineExit;
      if (spineAlpha > 0.008) {
        ctx.globalAlpha = spineAlpha;
        ctx.fillStyle = spineGrad;
        ctx.fillRect(targetX - 1.3, Math.max(0, targetY - halfH), 2.6, Math.min(vh, halfH * 2));
      }

      let anyAlive = false;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const age = elapsed - p.delay;
        if (age < 0) { anyAlive = true; continue; }
        const rawT = age / p.dur;
        if (rawT > 1.28) continue;
        anyAlive = true;

        const t = Math.min(1, rawT);
        const e = 1 - Math.pow(1 - t, 3);
        const inv = 1 - e;
        const x = inv * inv * p.sx + 2 * inv * e * p.ctrlX + e * e * p.ex;
        const y = inv * inv * p.sy + 2 * inv * e * p.ctrlY + e * e * p.ey;

        const fadeIn = Math.min(1, rawT / 0.16);
        const settleFade = rawT > 0.86 ? Math.max(0, 1 - (rawT - 0.86) / 0.42) : 1;
        const alpha = fadeIn * settleFade * p.alphaMax * spineExit;
        if (alpha <= 0.01) continue;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = colors[p.colorIdx];
        if (p.isFiber) {
          const ang = p.rot + e * 1.1;
          const c = Math.cos(ang);
          const s = Math.sin(ang);
          ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, dpr * x, dpr * y);
          ctx.fillRect(-p.r * 1.35, -p.r * 0.42, p.r * 2.7, p.r * 0.84);
        } else {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const rad = p.r * (1 - e * 0.25);
          ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
      }
      ctx.globalAlpha = 1;

      if (anyAlive && spineExit > 0.01) {
        fxRafId = requestAnimationFrame(step);
      } else {
        stopFxCanvas();
      }
    };
    fxRafId = requestAnimationFrame(step);
  }

  // ② LeiBox 灵感 · 单词消失节点「钢笔墨线冬花开花再散」（仅作用于消失字母，保留词凝实钉死原位）
  function startLetterBlooms(run, singleFadeDur, fadeOrderMap) {
    stopBloomCanvas();
    if (!bloomCanvas || !stageEl || !wordEl || run.reduced || !isLeibox2Enabled()) return;

    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width < 10 || stageRect.height < 10) return;
    const padX = 48;
    const padY = 44;
    const w = Math.round(stageRect.width + padX * 2);
    const h = Math.round(stageRect.height + padY * 2);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    bloomCanvas.width = Math.round(w * dpr);
    bloomCanvas.height = Math.round(h * dpr);
    bloomCanvas.style.width = `${w}px`;
    bloomCanvas.style.height = `${h}px`;
    bloomCanvas.style.left = `${-padX}px`;
    bloomCanvas.style.top = `${-padY}px`;

    const ctx = bloomCanvas.getContext('2d');
    if (!ctx) return;

    // 收集每个消失字母的精确笔画锚点
    const flowers = [];
    const spans = wordEl.querySelectorAll('.fsv-wf-ch.is-fade');
    let seed = (run.cfg.word.length * 1931 + run.id * 79) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    spans.forEach((sp, i) => {
      const r = sp.getBoundingClientRect();
      const idx = Number(sp.dataset.charIndex || 0);
      const delay = fadeOrderMap.get(idx) || 0;
      const cx = (r.left - stageRect.left) + padX + r.width * 0.5;
      const cy = (r.top - stageRect.top) + padY + r.height * 0.44;
      const dir = (i % 2 === 0 ? -1 : 1);
      const stemH = 26 + rnd() * 20;
      const stemCurveX = dir * (12 + rnd() * 14);
      const petalCount = 5;
      const petalLen = 15 + rnd() * 7.5;
      const motes = [];
      for (let m = 0; m < 6; m++) {
        motes.push({
          ang: -Math.PI * 0.5 + (rnd() - 0.5) * 2.1,
          dist: 22 + rnd() * 40,
          r: 1.3 + rnd() * 1.6,
          driftX: (rnd() - 0.32) * 28,
        });
      }
      flowers.push({
        cx, cy, delay: Math.round(delay * 0.65),
        dur: Math.max(1150, singleFadeDur * 1.05),
        stemH, stemCurveX, petalCount, petalLen,
        rot: (rnd() - 0.5) * 0.9,
        leafDir: -dir,
        motes,
        goldCore: run.cfg.node === 'ending_close_book',
      });
    });

    if (flowers.length === 0) return;
    run.bloomCount = flowers.length;

    const drawFrame = (now) => {
      if (activeRun !== run || run.finalized) {
        stopBloomCanvas();
        return;
      }
      const elapsed = now - run.startedAt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      let anyAlive = false;
      for (const fl of flowers) {
        const localT = (elapsed - fl.delay) / fl.dur;
        if (localT < 0) { anyAlive = true; continue; }
        if (localT > 1.15) continue;
        anyAlive = true;

        // 0..0.42 舒展绽放；0.42..0.68 清晰停留；0.68..1.10 随字母洇墨轻散化尘
        const growP = Math.min(1, localT / 0.42);
        const growEase = 1 - Math.pow(1 - growP, 3);
        const scatterP = Math.max(0, Math.min(1, (localT - 0.62) / 0.48));
        const alpha = (growEase * (1 - Math.pow(scatterP, 1.35))) * 0.95;
        if (alpha <= 0.01) continue;

        const riseY = -scatterP * 18;
        const driftX = scatterP * 14;
        const tipX = fl.cx + fl.stemCurveX * growEase + driftX;
        const tipY = fl.cy - fl.stemH * growEase + riseY;

        ctx.save();
        ctx.globalAlpha = alpha;
        // 清晰铁胆墨水细茎 + 一枚侧生小叶弧
        ctx.strokeStyle = '#312115';
        ctx.lineWidth = 1.65;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fl.cx + driftX * 0.35, fl.cy + 6 + riseY * 0.3);
        ctx.quadraticCurveTo(fl.cx + fl.stemCurveX * 0.25 + driftX * 0.55, fl.cy - fl.stemH * 0.45 + riseY * 0.6, tipX, tipY);
        ctx.stroke();

        // 侧生细叶
        const leafP = Math.max(0, Math.min(1, (growEase - 0.22) / 0.5));
        if (leafP > 0.05) {
          const lx = fl.cx + fl.stemCurveX * 0.42 + driftX * 0.5;
          const ly = fl.cy - fl.stemH * 0.44 + riseY * 0.5;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.quadraticCurveTo(lx + fl.leafDir * 10 * leafP, ly - 5 * leafP, lx + fl.leafDir * 14 * leafP, ly - 10 * leafP);
          ctx.stroke();
        }

        // 钢笔描边 5 瓣冬花（暖宣纸高光填充 + 清晰铁胆墨线）
        const bloomOpen = Math.max(0, Math.min(1, (growEase - 0.22) / 0.72));
        if (bloomOpen > 0.02) {
          ctx.translate(tipX, tipY);
          ctx.rotate(fl.rot + scatterP * 0.42);
          ctx.strokeStyle = '#28190e';
          ctx.fillStyle = 'rgba(250, 243, 228, 0.86)';
          ctx.lineWidth = 1.5;
          for (let p = 0; p < fl.petalCount; p++) {
            const pa = (p / fl.petalCount) * Math.PI * 2;
            const sep = scatterP * (12 + (p % 2) * 6);
            const len = fl.petalLen * bloomOpen;
            const wid = len * 0.44;
            ctx.save();
            ctx.rotate(pa);
            ctx.translate(0, -sep);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(-wid, -len * 0.35, -wid * 0.86, -len * 0.92, 0, -len);
            ctx.bezierCurveTo(wid * 0.86, -len * 0.92, wid, -len * 0.35, 0, 0);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          // 暖金 / 暗绛花蕊点
          ctx.fillStyle = fl.goldCore ? '#b88538' : '#8b3b36';
          ctx.beginPath();
          ctx.arc(0, 0, 3.0 * bloomOpen, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 消散期细墨与棉纸微尘飘出
        if (scatterP > 0.05) {
          ctx.save();
          ctx.fillStyle = fl.goldCore ? '#9f793f' : '#5b4632';
          for (const mt of fl.motes) {
            const mp = Math.min(1, scatterP * 1.15);
            const mx = tipX + Math.cos(mt.ang) * mt.dist * mp + mt.driftX * mp;
            const my = tipY + Math.sin(mt.ang) * mt.dist * mp - mp * 12;
            ctx.globalAlpha = Math.max(0, (1 - mp) * 0.72);
            ctx.beginPath();
            ctx.arc(mx, my, mt.r * (1 - mp * 0.35), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (anyAlive) {
        bloomRafId = requestAnimationFrame(drawFrame);
      } else {
        stopBloomCanvas();
      }
    };
    bloomRafId = requestAnimationFrame(drawFrame);
  }

  function finalizeCleanup(run, { skipped = false } = {}) {
    if (!run || run.finalized) return;
    run.finalized = true;
    clearTimers(run);
    stopBloomCanvas();
    stopFxCanvas();
    if (rootEl) {
      rootEl.classList.remove(
        'is-visible', 'is-animating', 'is-settled', 'is-exiting',
        'is-whisper-visible', 'has-veil', 'is-modal', 'is-lower-third',
        'is-center-upper', 'is-retype', 'is-fall-apart', 'is-converge',
      );
      rootEl.hidden = true;
      rootEl.dataset.node = '';
      rootEl.dataset.phase = 'idle';
    }
    if (activeRun === run) activeRun = null;
    if (!run.beginExitFired) {
      run.beginExitFired = true;
      try { run.onBeginExit?.({ node: run.cfg.node, skipped }); } catch (_) {}
    }
    try { run.onComplete?.({ node: run.cfg.node, skipped }); } catch (_) {}
    run.resolve?.({ played: true, skipped, node: run.cfg.node });
  }

  function beginExitPhase(run, { skipped = false } = {}) {
    if (!run || run.exiting || run.finalized) return;
    run.exiting = true;
    run.exitStartedAt = performance.now();
    clearTimers(run);
    if (rootEl) {
      rootEl.classList.remove('is-animating');
      rootEl.classList.add('is-settled', 'is-exiting');
      rootEl.dataset.phase = 'exiting';
    }
    if (!run.beginExitFired) {
      run.beginExitFired = true;
      try { run.onBeginExit?.({ node: run.cfg.node, skipped }); } catch (_) {}
    }
    const exitDur = skipped ? Math.min(180, run.cfg.exitMs) : (prefersReducedMotion() ? 120 : run.cfg.exitMs);
    if (rootEl) rootEl.style.setProperty('--wf-exit-ms', `${exitDur}ms`);
    run.doneTimer = setTimeout(() => finalizeCleanup(run, { skipped }), exitDur + 20);
  }

  function finishActiveRun({ skipped = false } = {}) {
    if (!activeRun) return;
    beginExitPhase(activeRun, { skipped });
  }

  function isEnabled() {
    if (typeof window !== 'undefined' && typeof window.__FSV_WORD_FADE_ENABLED === 'boolean') {
      return window.__FSV_WORD_FADE_ENABLED;
    }
    return true;
  }

  /**
   * 触发指定节点的单词消失演出
   * @param {string} nodeKey - 'truth_reveal' | 'ending_close_book' | 'year5_opening' | 'traveler_or_teddy_farewell'
   * @param {{ onBeginExit?: Function, onComplete?: Function, onAudioCue?: Function, chineseWhisper?: string }} opts
   */
  function play(nodeKey, opts = {}) {
    const cfg = WORD_FADE_NODES[nodeKey];
    // 禁用、未知节点或总开关关闭：不挂载 UI，直接平滑放行回调
    if (!cfg || !cfg.enabled || !isEnabled()) {
      try { opts.onBeginExit?.({ node: nodeKey, skipped: true, disabled: true }); } catch (_) {}
      try { opts.onComplete?.({ node: nodeKey, skipped: true, disabled: true }); } catch (_) {}
      return Promise.resolve({ played: false, disabled: true, node: nodeKey });
    }

    // 防止重叠连排：若已有前序演出未完，立即收尾清理
    if (activeRun) {
      finalizeCleanup(activeRun, { skipped: true });
    }

    const el = ensureDom();
    if (!el) {
      try { opts.onBeginExit?.({ node: nodeKey, skipped: true }); } catch (_) {}
      try { opts.onComplete?.({ node: nodeKey, skipped: true }); } catch (_) {}
      return Promise.resolve({ played: false, node: nodeKey });
    }

    const reduced = prefersReducedMotion();
    const keepSet = new Set(cfg.keepIndices);
    const chars = Array.from(cfg.word);
    const fadeIndices = chars.map((_, i) => i).filter((i) => !keepSet.has(i));
    const fadeOrderMap = new Map();
    // 从外向内/自然阅读错峰 110–130ms
    fadeIndices.forEach((charIdx, orderIdx) => {
      fadeOrderMap.set(charIdx, orderIdx * (cfg.staggerMs || 120));
    });

    const maxDelay = fadeIndices.length > 0 ? (fadeIndices.length - 1) * (cfg.staggerMs || 120) : 0;
    const singleFadeDur = Math.max(850, cfg.durationMs - maxDelay);

    wordEl.innerHTML = '';
    const midIdx = (chars.length - 1) * 0.5;
    chars.forEach((ch, idx) => {
      const sp = document.createElement('span');
      sp.className = `fsv-wf-ch ${keepSet.has(idx) ? 'is-keep' : 'is-fade'}`;
      sp.textContent = ch;
      sp.dataset.charIndex = String(idx);
      if (!keepSet.has(idx)) {
        const dir = idx < midIdx ? -1 : 1;
        sp.style.setProperty('--wf-delay', `${fadeOrderMap.get(idx) || 0}ms`);
        sp.style.setProperty('--wf-drift-x', `${Math.round(dir * (10 + (idx % 3) * 6))}px`);
        sp.style.setProperty('--wf-tilt', `${dir * (8 + (idx % 3) * 5)}deg`);
        sp.style.setProperty('--wf-converge-x', `${Math.round(-dir * (8 + (idx % 2) * 5))}px`);
      }
      wordEl.appendChild(sp);
    });

    const whisperText = typeof opts.chineseWhisper === 'string' ? opts.chineseWhisper : (cfg.chineseWhisper || '');
    whisperEl.textContent = whisperText;

    const activeStyle = isFxPackEnabled() ? (cfg.effectStyle || 'ink') : 'ink';
    el.className = 'fsv-wf-root';
    if (cfg.veil) el.classList.add('has-veil');
    if (cfg.modal) el.classList.add('is-modal');
    if (cfg.placement === 'lower-third') el.classList.add('is-lower-third');
    if (cfg.placement === 'center-upper') el.classList.add('is-center-upper');
    if (activeStyle === 'retype') el.classList.add('is-retype');
    if (activeStyle === 'fall_apart') el.classList.add('is-fall-apart');
    if (activeStyle === 'converge') el.classList.add('is-converge');

    el.style.setProperty('--wf-fade-dur', `${singleFadeDur}ms`);
    el.style.setProperty('--wf-keep-dur', `${cfg.durationMs}ms`);
    el.style.setProperty('--wf-sink', `${cfg.sinkPx || 0}px`);
    el.style.setProperty('--wf-exit-ms', `${cfg.exitMs}ms`);
    el.dataset.node = cfg.node;
    el.dataset.word = cfg.word;
    el.dataset.kept = chars.filter((_, i) => keepSet.has(i)).join('');
    el.dataset.effectStyle = activeStyle;
    el.dataset.phase = reduced ? 'settled' : 'animating';
    el.hidden = false;

    let resolvePromise = null;
    const donePromise = new Promise((r) => { resolvePromise = r; });

    const run = {
      id: ++runSeq,
      cfg,
      effectStyle: activeStyle,
      fxParticleCount: 0,
      reduced,
      startedAt: performance.now(),
      guardUntil: performance.now() + GUARD_MS,
      onBeginExit: opts.onBeginExit || null,
      onComplete: opts.onComplete || null,
      onAudioCue: opts.onAudioCue || null,
      beginExitFired: false,
      exiting: false,
      exitStartedAt: 0,
      finalized: false,
      settleTimer: null,
      whisperTimer: null,
      exitTimer: null,
      doneTimer: null,
      resolve: resolvePromise,
    };
    activeRun = run;

    // 强制重排一帧后启动过渡
    void el.offsetWidth;
    el.classList.add('is-visible');

    if (reduced) {
      el.classList.add('is-settled');
      if (whisperText) el.classList.add('is-whisper-visible');
      run.exitTimer = setTimeout(() => {
        try { run.onAudioCue?.('page_turn_soft'); } catch (_) {}
        beginExitPhase(run, { skipped: false });
      }, Math.max(900, cfg.holdMs));
    } else {
      el.classList.add('is-animating');
      if (activeStyle === 'fall_apart') {
        startFallApartCanvas(run, singleFadeDur, fadeOrderMap);
      } else if (activeStyle === 'converge') {
        startConvergeCanvas(run);
      } else {
        startLetterBlooms(run, singleFadeDur, fadeOrderMap);
      }
      // 在洇散完成约 72% 时轻轻浮现底部淡墨中文余韵
      if (whisperText) {
        run.whisperTimer = setTimeout(() => {
          if (activeRun === run && !run.exiting) {
            el.classList.add('is-whisper-visible');
          }
        }, Math.round(cfg.durationMs * 0.72));
      }
      // 洇散完成：移除 is-animating（释放 will-change），进入 is-settled 定格期
      run.settleTimer = setTimeout(() => {
        if (activeRun !== run || run.exiting) return;
        el.classList.remove('is-animating');
        el.classList.add('is-settled');
        el.dataset.phase = 'hold';
      }, cfg.durationMs + 40);

      // 定格结束：轻放翻页/融雪纸声并进入淡出收尾
      run.exitTimer = setTimeout(() => {
        if (activeRun !== run || run.exiting) return;
        try { run.onAudioCue?.('page_turn_soft'); } catch (_) {}
        beginExitPhase(run, { skipped: false });
      }, cfg.durationMs + cfg.holdMs);
    }

    return donePromise;
  }

  const api = {
    play,
    skip: () => finishActiveRun({ skipped: true }),
    isEnabled,
    setEnabled: (v) => {
      if (typeof window !== 'undefined') window.__FSV_WORD_FADE_ENABLED = !!v;
      if (!v && activeRun) finalizeCleanup(activeRun, { skipped: true });
    },
    getConfig: () => WORD_FADE_NODES,
    getState: () => ({
      enabled: isEnabled(),
      fxPackEnabled: isFxPackEnabled(),
      active: !!activeRun,
      node: activeRun?.cfg?.node || null,
      effectStyle: activeRun?.effectStyle || rootEl?.dataset?.effectStyle || null,
      phase: rootEl?.dataset?.phase || 'idle',
      reducedMotion: prefersReducedMotion(),
      bloomCount: activeRun?.bloomCount || 0,
      fxParticleCount: activeRun?.fxParticleCount || 0,
      leibox2Enabled: isLeibox2Enabled(),
      guardRemainingMs: activeRun ? Math.max(0, Math.round(activeRun.guardUntil - performance.now())) : 0,
    }),
  };

  if (typeof window !== 'undefined') {
    window.__fsvWordFade = api;
  }
  return api;
}
