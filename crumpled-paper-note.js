/**
 * 《初雪山谷》揉皱纸张展开 · 原生 Three.js 24×24 细分网格演出 (crumpled-paper-note.js)
 * 灵感参考 LeiBox 揉皱纸张展开交互机制，100% 原生 Three.js + Canvas 2D 自研重写，零新增依赖。
 * 特性：
 * - 24×24 细分平面 + 预计算多折痕位移场 + 折痕深度写入顶点色 + 动态 computeVertexNormals()
 * - 按需启动 RAF：仅在弹窗打开时运行动画循环，收起/关闭即刻停止并释放临时纹理
 * - 退出时显式归还焦点与指针控制（window.__fsvReleaseOverlayInteraction）
 */
import * as THREE from './vendor/three.module.min.js';

const SEG_X = 24;
const SEG_Y = 24;
const PAPER_W = 3.2;
const PAPER_H = 2.15;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildLetterTexture({ title = '雪夜折笺', kicker = '记忆袋 · 随身旧纸', body = '', note = '', footer = '' }) {
  const W = 1024;
  const H = 688;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 暖棉纸底
  const bg = ctx.createRadialGradient(W * 0.45, H * 0.42, 40, W * 0.5, H * 0.5, W * 0.72);
  bg.addColorStop(0, '#faf4e6');
  bg.addColorStop(0.65, '#f0e5ce');
  bg.addColorStop(1, '#e1d1b2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 纸张细微纤维与水彩晕染
  const rng = mulberry32(20261222);
  for (let i = 0; i < 420; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 6 + rng() * 24;
    const ang = rng() * Math.PI;
    ctx.strokeStyle = `rgba(128, 98, 66, ${0.025 + rng() * 0.045})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // 十字折叠痕（淡茶褐折印）
  ctx.save();
  ctx.strokeStyle = 'rgba(116, 86, 56, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 22); ctx.lineTo(W * 0.5, H - 22);
  ctx.moveTo(22, H * 0.5); ctx.lineTo(W - 22, H * 0.5);
  ctx.moveTo(56, 36); ctx.lineTo(W * 0.62, H - 36);
  ctx.stroke();
  ctx.restore();

  // 信笺横格细线
  ctx.strokeStyle = 'rgba(122, 92, 62, 0.18)';
  ctx.lineWidth = 1;
  for (let y = 186; y < H - 108; y += 54) {
    ctx.beginPath();
    ctx.moveTo(78, y);
    ctx.lineTo(W - 78, y);
    ctx.stroke();
  }

  // 内缩细墨线框
  ctx.strokeStyle = 'rgba(84, 58, 36, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(38, 38, W - 76, H - 76);

  // 右上角冬日朱红蜡印/邮戳
  ctx.save();
  ctx.translate(W - 128, 118);
  ctx.rotate(-0.18);
  ctx.strokeStyle = 'rgba(156, 44, 34, 0.62)';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(156, 44, 34, 0.78)';
  ctx.font = '700 16px "Noto Serif SC", "Songti SC", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('初雪山谷', 0, -4);
  ctx.font = '500 12px "Noto Serif SC", Georgia, serif';
  ctx.fillText('旧笺封存', 0, 16);
  ctx.restore();

  // 眉题与标题
  ctx.fillStyle = 'rgba(116, 80, 46, 0.80)';
  ctx.font = '500 20px "Noto Serif SC", "Songti SC", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(kicker, 78, 96);

  ctx.fillStyle = '#2d2015';
  ctx.font = '700 40px "Noto Serif SC", "Songti SC", Georgia, serif';
  ctx.fillText(title, 78, 148);

  // 自动换行正文
  const drawWrapped = (text, startY, lineH, font, color) => {
    if (!text) return startY;
    ctx.font = font;
    ctx.fillStyle = color;
    const maxW = W - 156;
    let line = '';
    let y = startY;
    for (const ch of String(text)) {
      if (ch === '\n') {
        ctx.fillText(line, 78, y);
        line = '';
        y += lineH;
        continue;
      }
      const next = line + ch;
      if (ctx.measureText(next).width > maxW && line.length > 0) {
        ctx.fillText(line, 78, y);
        line = ch;
        y += lineH;
      } else {
        line = next;
      }
    }
    if (line) {
      ctx.fillText(line, 78, y);
      y += lineH;
    }
    return y;
  };

  let curY = drawWrapped(body, 226, 54, '400 28px "Noto Serif SC", "Songti SC", Georgia, serif', '#38291b');
  if (note) {
    curY += 16;
    curY = drawWrapped(`「${note}」`, Math.max(curY, 390), 48, '500 27px "Noto Serif SC", "Songti SC", Georgia, serif', '#8b2f24');
  }

  // 页脚签名
  ctx.fillStyle = 'rgba(98, 72, 46, 0.72)';
  ctx.font = '400 20px "Noto Serif SC", "Songti SC", Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(footer || '折起留在布袋里 · 点一下可再次揉皱或展开', W - 78, H - 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCrumpledPaperNote() {
  if (typeof document === 'undefined') return null;

  const modal = document.createElement('div');
  modal.id = 'fsv-crumple-modal';
  modal.className = 'fsv-crumple-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-hidden', 'true');
  modal.innerHTML = `
    <div class="fsv-crumple-shell">
      <div class="fsv-crumple-head">
        <div class="fsv-crumple-title-wrap">
          <h3 class="fsv-crumple-title" id="fsv-crumple-title">雪夜折笺</h3>
          <span class="fsv-crumple-kicker" id="fsv-crumple-kicker">记忆袋 · 旧纸便笺</span>
        </div>
        <div class="fsv-crumple-actions">
          <button type="button" class="fsv-paper-btn" id="fsv-crumple-toggle">揉回纸团</button>
          <button type="button" class="fsv-paper-btn is-primary" id="fsv-crumple-close" aria-label="关闭便笺">收好 (Esc)</button>
        </div>
      </div>
      <div class="fsv-crumple-stage" id="fsv-crumple-stage" title="轻点纸面展开或折起">
        <canvas class="fsv-crumple-canvas" id="fsv-crumple-canvas"></canvas>
        <div class="fsv-crumple-hint" id="fsv-crumple-hint">轻点纸面可切换「展开 / 揉皱」</div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const titleEl = modal.querySelector('#fsv-crumple-title');
  const kickerEl = modal.querySelector('#fsv-crumple-kicker');
  const toggleBtn = modal.querySelector('#fsv-crumple-toggle');
  const closeBtn = modal.querySelector('#fsv-crumple-close');
  const stageEl = modal.querySelector('#fsv-crumple-stage');
  const canvasEl = modal.querySelector('#fsv-crumple-canvas');
  const hintEl = modal.querySelector('#fsv-crumple-hint');

  let renderer = null;
  let scene = null;
  let camera = null;
  let paperMesh = null;
  let paperGeo = null;
  let paperMat = null;
  let activeTex = null;

  // 预计算折痕位移场
  const cols = SEG_X + 1;
  const rows = SEG_Y + 1;
  const vertCount = cols * rows;
  const basePos = new Float32Array(vertCount * 3);
  const crumpleOffset = new Float32Array(vertCount * 3);
  const creaseDepth = new Float32Array(vertCount);

  function precomputeFoldField(seed = 77) {
    const rng = mulberry32(seed);
    // 5 条随机斜向折痕平面
    const folds = [];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI + (rng() - 0.5) * 0.45;
      folds.push({
        nx: Math.cos(ang),
        ny: Math.sin(ang),
        off: (rng() - 0.5) * 0.65,
        amp: 0.28 + rng() * 0.24,
      });
    }
    for (let iy = 0; iy < rows; iy++) {
      // THREE.PlaneGeometry 顶点按 y 从上(+PAPER_H/2)到下(-PAPER_H/2)排列，保持与 CanvasTexture 正向一致
      const v = 1 - iy / SEG_Y;
      const y = (v - 0.5) * PAPER_H;
      for (let ix = 0; ix < cols; ix++) {
        const u = ix / SEG_X;
        const x = (u - 0.5) * PAPER_W;
        const idx = iy * cols + ix;
        basePos[idx * 3] = x;
        basePos[idx * 3 + 1] = y;
        basePos[idx * 3 + 2] = 0;

        // 多折痕山谷叠加
        let z = 0;
        let depth = 0;
        for (const f of folds) {
          const d = (x * f.nx + y * f.ny) - f.off;
          const ridge = Math.abs(d);
          z += Math.max(0, 0.55 - ridge) * f.amp * (d > 0 ? 1 : -0.75);
          depth += Math.exp(-ridge * ridge * 18.0) * 0.45;
        }
        // 十字主折 + 纸团向心聚拢收缩
        const crossX = Math.exp(-x * x * 16.0);
        const crossY = Math.exp(-y * y * 16.0);
        depth = Math.min(1.0, depth + (crossX + crossY) * 0.32);

        const radial = Math.hypot(u - 0.5, v - 0.5) * 2.0;
        const pinch = 0.52 + 0.14 * Math.sin(x * 3.8 + y * 2.4);
        const dx = -x * pinch * (0.65 + 0.35 * radial) + Math.sin(y * 5.2) * 0.09;
        const dy = -y * pinch * (0.65 + 0.35 * radial) + Math.cos(x * 4.7) * 0.09;
        const dz = z * 1.45 + (0.28 - radial * 0.24) + Math.sin(x * 4.1) * Math.cos(y * 3.9) * 0.26;

        crumpleOffset[idx * 3] = dx;
        crumpleOffset[idx * 3 + 1] = dy;
        crumpleOffset[idx * 3 + 2] = dz;
        creaseDepth[idx] = depth;
      }
    }
  }

  function applyPaperUnfold(progress) {
    if (!paperGeo) return;
    // progress: 0 = 揉皱纸团, 1 = 完全展开平缓信笺（带轻微残余折痕）
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const crumpleAmt = Math.pow(1 - p, 1.42);
    const residual = 0.045; // 展开后保留淡淡纸折记忆
    const pos = paperGeo.attributes.position;
    const col = paperGeo.attributes.color;

    for (let i = 0; i < vertCount; i++) {
      const bx = basePos[i * 3];
      const by = basePos[i * 3 + 1];
      const bz = basePos[i * 3 + 2];
      const ox = crumpleOffset[i * 3];
      const oy = crumpleOffset[i * 3 + 1];
      const oz = crumpleOffset[i * 3 + 2];
      const d = creaseDepth[i];

      pos.setXYZ(
        i,
        bx + ox * crumpleAmt,
        by + oy * crumpleAmt,
        bz + oz * (crumpleAmt + residual) + Math.sin(bx * 1.4 + p * 3.0) * 0.015 * p,
      );

      // 折痕明暗：纸团时对比深邃，展开后淡淡留痕
      const shadowStrength = 0.08 + 0.34 * crumpleAmt;
      const shade = THREE.MathUtils.clamp(1.0 - d * shadowStrength, 0.56, 1.04);
      col.setXYZ(i, shade, shade * 0.985, shade * 0.96);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    paperGeo.computeVertexNormals();
  }

  function ensureScene() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.1, 25);
    camera.position.set(0, 0.15, 4.35);

    const hemi = new THREE.HemisphereLight('#fff5e4', '#5c422c', 0.95);
    const key = new THREE.DirectionalLight('#ffedd0', 1.35);
    key.position.set(2.4, 3.2, 3.6);
    const rim = new THREE.DirectionalLight('#c8daf5', 0.45);
    rim.position.set(-2.6, -1.2, 2.2);
    scene.add(hemi, key, rim);

    paperGeo = new THREE.PlaneGeometry(PAPER_W, PAPER_H, SEG_X, SEG_Y);
    const colors = new Float32Array(vertCount * 3);
    colors.fill(1);
    paperGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    paperMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    paperMesh = new THREE.Mesh(paperGeo, paperMat);
    scene.add(paperMesh);
  }

  function resize() {
    if (!renderer || !camera) return;
    const rect = canvasEl.getBoundingClientRect();
    const fallback = stageEl.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width || fallback.width));
    const h = Math.max(160, Math.floor(rect.height || fallback.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = h < 340 ? 4.45 : (w < 620 ? 4.95 : 4.25);
    camera.updateProjectionMatrix();
  }

  let isOpen = false;
  let unfoldProgress = 0;
  let targetProgress = 1;
  let vel = 0;
  let rafId = 0;
  let lastTs = 0;
  let toggleLockUntil = 0;

  function stopRaf() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTs = 0;
  }

  function step(ts) {
    if (!isOpen) { stopRaf(); return; }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    // 柔和阻尼二阶弹簧展开曲线
    const stiffness = targetProgress > 0.5 ? 26 : 34;
    const damping = targetProgress > 0.5 ? 7.8 : 9.2;
    const acc = (targetProgress - unfoldProgress) * stiffness - vel * damping;
    vel += acc * dt;
    unfoldProgress = THREE.MathUtils.clamp(unfoldProgress + vel * dt, 0, 1.03);
    const visualP = Math.min(1, unfoldProgress);

    applyPaperUnfold(visualP);
    if (paperMesh) {
      paperMesh.rotation.z = (1 - visualP) * -0.22;
      paperMesh.rotation.y = (1 - visualP) * 0.28 + Math.sin(ts * 0.0009) * 0.025 * visualP;
      paperMesh.rotation.x = (1 - visualP) * -0.14;
    }
    renderer.render(scene, camera);

    const settled = Math.abs(targetProgress - unfoldProgress) < 0.002 && Math.abs(vel) < 0.008;
    if (settled) {
      unfoldProgress = targetProgress;
      vel = 0;
      applyPaperUnfold(unfoldProgress);
      renderer.render(scene, camera);
      // 展开静止时仍低成本停帧等待交互，避免后台空转
      stopRaf();
      return;
    }
    rafId = window.requestAnimationFrame(step);
  }

  function kickRaf() {
    if (!isOpen || rafId) return;
    lastTs = 0;
    rafId = window.requestAnimationFrame(step);
  }

  function syncButtons() {
    const unfolded = targetProgress > 0.5;
    toggleBtn.textContent = unfolded ? '揉回纸团' : '展开信笺';
    hintEl.textContent = unfolded ? '展开态 · 轻点纸面可重新揉皱' : '纸团态 · 轻点纸面展开信笺';
  }

  function setTarget(nextTarget) {
    const now = performance.now();
    if (now < toggleLockUntil) return;
    toggleLockUntil = now + 180;
    targetProgress = nextTarget;
    syncButtons();
    kickRaf();
  }

  function open(opts = {}) {
    ensureScene();
    const {
      title = '雪夜折笺',
      kicker = '记忆袋 · 随身旧纸',
      body = '这张折起来的旧纸里，留着你在初雪山谷走过的痕迹。',
      note = '',
      footer = '',
      seed = 77,
      startProgress = 0.08,
    } = opts;

    precomputeFoldField(seed);
    if (activeTex) { activeTex.dispose(); activeTex = null; }
    activeTex = buildLetterTexture({ title, kicker, body, note, footer });
    paperMat.map = activeTex;
    paperMat.needsUpdate = true;

    titleEl.textContent = title;
    kickerEl.textContent = kicker;

    isOpen = true;
    window.__fsvPaperNoteOpen = true;
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }

    modal.classList.add('is-visible');
    modal.setAttribute('aria-hidden', 'false');
    resize();

    unfoldProgress = startProgress;
    targetProgress = 1;
    vel = 0.4;
    syncButtons();
    applyPaperUnfold(unfoldProgress);
    renderer.render(scene, camera);
    kickRaf();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    window.__fsvPaperNoteOpen = false;
    stopRaf();
    modal.classList.remove('is-visible');
    modal.setAttribute('aria-hidden', 'true');
    if (activeTex) {
      activeTex.dispose();
      activeTex = null;
      if (paperMat) paperMat.map = null;
    }
    window.__fsvReleaseOverlayInteraction?.();
  }

  function setProgressImmediate(p) {
    if (!isOpen) return;
    stopRaf();
    unfoldProgress = THREE.MathUtils.clamp(p, 0, 1);
    targetProgress = unfoldProgress;
    vel = 0;
    applyPaperUnfold(unfoldProgress);
    if (paperMesh) {
      paperMesh.rotation.z = (1 - unfoldProgress) * -0.22;
      paperMesh.rotation.y = (1 - unfoldProgress) * 0.28;
      paperMesh.rotation.x = (1 - unfoldProgress) * -0.14;
    }
    renderer?.render(scene, camera);
    syncButtons();
  }

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setTarget(targetProgress > 0.5 ? 0 : 1);
  });
  stageEl.addEventListener('click', (e) => {
    e.stopPropagation();
    setTarget(targetProgress > 0.5 ? 0 : 1);
  });
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  window.addEventListener('keydown', (e) => {
    if (isOpen && e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }, true);
  window.addEventListener('resize', () => {
    if (isOpen) {
      resize();
      renderer?.render(scene, camera);
    }
  });

  const api = {
    open,
    close,
    isOpen: () => isOpen,
    setProgressImmediate,
    getState: () => ({
      open: isOpen,
      unfoldProgress: Number(unfoldProgress.toFixed(3)),
      targetProgress,
      rafActive: !!rafId,
    }),
  };
  window.__fsvPaperNote = api;
  return api;
}
