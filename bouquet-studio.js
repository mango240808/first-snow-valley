// 《初雪山谷》雪夜电子插花 · 3D 花束工坊主控（蓝晒扉页双态切换 + 细分曲面顶点着色器弯曲 + 阻尼二阶弹簧物理）
import * as THREE from "./vendor/three.module.min.js";
import {
  FLOWER_CATALOG,
  WRAP_STYLES,
  getFlowerAlbumCardUrl,
  getFlowerCutoutForFly,
  registerCustomFlower,
  computeSpiralStemPose,
  createFlowerStemMesh,
  createBouquetWrapGroup,
  loadSavedBouquetRecipe,
  saveBouquetRecipe,
} from "./bouquet-flowers.js?v=20261222r31";
import { createCyanotypeCanvas } from "./bouquet-cyanotype.js?v=20261222r31";
import {
  resizeImageToCanvas,
  segmentFlowerAtPoint,
  canvasToCompactDataUrl,
} from "./bouquet-segmenter.js?v=20261222r31";

const MAX_STEMS = 14;
const SPRING_K = 28.0;
const SPRING_DAMP = 5.4;

function createStudioSfx(audioRef) {
  let ctx = null;
  function getCtx() {
    if (audioRef && (audioRef.muted || audioRef.isMuted?.())) return null;
    if (typeof window !== "undefined" && window.__fsvAudio?.isMuted?.()) return null;
    if (audioRef && audioRef.ctx && audioRef.ctx.state !== "closed") {
      if (audioRef.ctx.state === "suspended") audioRef.ctx.resume().catch(() => {});
      return audioRef.ctx;
    }
    if (!ctx && typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  return {
    playBloomChime() {
      const ac = getCtx();
      if (!ac) return;
      const now = ac.currentTime;
      const notes = [659.25, 783.99, 987.77, 1318.51];
      notes.forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.085);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.032, now + idx * 0.085 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.95);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + idx * 0.085);
        osc.stop(now + idx * 0.085 + 1.0);
      });
    },
    playSnipPick() {
      const ac = getCtx();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    },
    playPaperRustle() {
      const ac = getCtx();
      if (!ac) return;
      const len = Math.floor(ac.sampleRate * 0.22);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.18;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1850;
      filter.Q.value = 1.2;
      const gain = ac.createGain();
      gain.gain.value = 0.24;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start();
    },
  };
}

export function createBouquetStudio({ audio = null, onOpenChange = null, onPlaceInVase = null, onToast = null } = {}) {
  const sfx = createStudioSfx(audio);
  let open = false;
  let selectedFlowerId = FLOWER_CATALOG[0].id;
  let stems = []; // array of flowerIds (built-in or custom_*)
  let wrapStyleIndex = 0; // 0=none, 1=pearl, 2=cotton
  let manualCyanotype = false;
  // 用户自传实拍花照队列：{ id, name, canvas, previewUrl }
  const uploadedPhotos = [];
  let activeUploadId = null;
  let segmentTolerance = "standard"; // tight | standard | loose
  let lastSegmentResult = null;
  let customFlowerSeq = 1;

  // 若本地已有持久化花束，作为初始可编辑配方载入；若无则空瓶态进入蓝晒扉页
  const saved = loadSavedBouquetRecipe();
  if (saved && saved.stems.length > 0) {
    stems = [...saved.stems];
    const wi = WRAP_STYLES.findIndex((w) => w.id === saved.wrapStyle);
    wrapStyleIndex = wi >= 0 ? wi : 0;
  }

  // ── DOM 构建 ──
  const modal = document.createElement("div");
  modal.id = "bouquet-studio-modal";
  modal.className = "bouquet-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "雪夜电子插花 · 3D 花束工坊");
  modal.setAttribute("aria-hidden", "true");

  modal.innerHTML = `
    <div class="bouquet-shell">
      <header class="bouquet-header">
        <div class="bouquet-title-group">
          <h2 class="bouquet-title">雪夜电子插花 · 花束工坊</h2>
          <span class="bouquet-subtitle">点击左侧相册花朵采枝 · 右侧可 360° 轻转观察</span>
        </div>
        <div class="bouquet-header-right">
          <span class="bouquet-count-badge" id="bouquet-stem-count">0 / ${MAX_STEMS} 枝</span>
          <button type="button" class="bouquet-close-btn" id="bouquet-close-btn">返回木屋 (Esc)</button>
        </div>
      </header>
      <div class="bouquet-body">
        <section class="bouquet-album-pane" id="bouquet-album-pane" aria-label="雪谷花影相册">
          <div class="bouquet-photo-stage" id="bouquet-photo-stage" title="点击花朵采一枝（支持拖入本地花照）">
            <img class="bouquet-photo-img" id="bouquet-photo-img" alt="花影相册预览" />
            <canvas class="bouquet-contour-canvas" id="bouquet-contour-canvas"></canvas>
            <button type="button" class="bouquet-upload-corner-btn" id="bouquet-upload-corner-btn">+ 上传花照</button>
            <input type="file" class="bouquet-file-input" id="bouquet-file-input" accept="image/*" multiple />
            <span class="bouquet-hotspot-ring" id="bouquet-hotspot-ring" aria-hidden="true"></span>
            <span class="bouquet-photo-hint" id="bouquet-photo-hint">轻点花朵采一枝</span>
            <button type="button" class="bouquet-pick-mobile-btn" id="bouquet-pick-btn">采一枝</button>
          </div>
          <div class="bouquet-flower-meta">
            <span class="bouquet-flower-name" id="bouquet-flower-name"></span>
            <span class="bouquet-flower-note" id="bouquet-flower-note"></span>
          </div>
          <div class="bouquet-tolerance-row" id="bouquet-tolerance-row">
            <span>抠图范围</span>
            <div class="bouquet-tol-group" role="group" aria-label="抠图容差">
              <button type="button" class="bouquet-tol-btn" data-tol="tight">紧凑</button>
              <button type="button" class="bouquet-tol-btn is-active" data-tol="standard">标准</button>
              <button type="button" class="bouquet-tol-btn" data-tol="loose">宽松</button>
            </div>
          </div>
          <div class="bouquet-thumb-strip" id="bouquet-thumb-strip" role="listbox" aria-label="选择花材"></div>
        </section>
        <section class="bouquet-stage-pane" aria-label="3D 螺旋花束舞台">
          <div class="bouquet-stage-viewport" id="bouquet-stage-viewport">
            <span class="bouquet-stage-drag-hint" id="bouquet-drag-hint">拖拽 360° 旋转花束</span>
            <button type="button" class="bouquet-cyanotype-pill" id="bouquet-cyanotype-pill">蓝晒</button>
            <canvas class="bouquet-three-canvas" id="bouquet-three-canvas"></canvas>
            <div class="bouquet-cyanotype-layer" id="bouquet-cyanotype-layer" title="点击画布或枯枝再次绽放">
              <canvas class="bouquet-cyanotype-canvas" id="bouquet-cyanotype-canvas"></canvas>
              <div class="bouquet-cyanotype-caption">轻触蓝晒枯枝重绽白花 · 从左侧采下第 1 枝花开始扎束</div>
            </div>
          </div>
          <footer class="bouquet-controls">
            <div class="bouquet-controls-left">
              <button type="button" class="bouquet-btn" id="bouquet-undo-btn">撤销上一枝</button>
              <button type="button" class="bouquet-btn" id="bouquet-clear-btn">清空重扎</button>
              <button type="button" class="bouquet-btn" id="bouquet-wrap-btn">包扎花纸：裸束扎</button>
            </div>
            <button type="button" class="bouquet-btn bouquet-btn-primary" id="bouquet-place-btn">插进窗台花瓶</button>
          </footer>
        </section>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const albumPane = modal.querySelector("#bouquet-album-pane");
  const photoStage = modal.querySelector("#bouquet-photo-stage");
  const photoImg = modal.querySelector("#bouquet-photo-img");
  const contourCanvas = modal.querySelector("#bouquet-contour-canvas");
  const uploadCornerBtn = modal.querySelector("#bouquet-upload-corner-btn");
  const fileInput = modal.querySelector("#bouquet-file-input");
  const photoHint = modal.querySelector("#bouquet-photo-hint");
  const toleranceRow = modal.querySelector("#bouquet-tolerance-row");
  const hotspotRing = modal.querySelector("#bouquet-hotspot-ring");
  const pickBtn = modal.querySelector("#bouquet-pick-btn");
  const flowerNameEl = modal.querySelector("#bouquet-flower-name");
  const flowerNoteEl = modal.querySelector("#bouquet-flower-note");
  const thumbStrip = modal.querySelector("#bouquet-thumb-strip");
  const countBadge = modal.querySelector("#bouquet-stem-count");
  const closeBtn = modal.querySelector("#bouquet-close-btn");
  const stageViewport = modal.querySelector("#bouquet-stage-viewport");
  const threeCanvas = modal.querySelector("#bouquet-three-canvas");
  const cyanoLayer = modal.querySelector("#bouquet-cyanotype-layer");
  const cyanoCanvas = modal.querySelector("#bouquet-cyanotype-canvas");
  const cyanoPill = modal.querySelector("#bouquet-cyanotype-pill");
  const dragHint = modal.querySelector("#bouquet-drag-hint");
  const undoBtn = modal.querySelector("#bouquet-undo-btn");
  const clearBtn = modal.querySelector("#bouquet-clear-btn");
  const wrapBtn = modal.querySelector("#bouquet-wrap-btn");
  const placeBtn = modal.querySelector("#bouquet-place-btn");

  // ── 蓝晒扉页引擎 ──
  const cyanotype = createCyanotypeCanvas(cyanoCanvas, {
    onBloomSound: () => sfx.playBloomChime(),
  });
  let cyanoFadeTimer = null;

  // ── 3D 螺旋花束 Three.js 舞台（懒初始化） ──
  let renderer = null;
  let scene = null;
  let camera = null;
  let bouquetPivot = null;
  let wrapHolder = null;
  let currentWrapObj = null;
  let wrapScaleSpring = 1.0;
  let wrapScaleVel = 0.0;
  let threeRafId = 0;
  let threeLastTs = 0;
  let threeElapsed = 0;

  // 每枝花的独立阻尼二阶弹簧状态
  // { flowerId, pivot, uniforms, dispose, angleX, angleZ, velX, velZ, popScale }
  const stemEntries = [];
  let rotY = 0;
  let rotVelY = 0;
  let dragging = false;
  let lastPtrX = 0;
  const camPosTarget = new THREE.Vector3(0, 0.34, 2.75);
  const camLookCurrent = new THREE.Vector3(0, 0.32, 0);
  const camLookTarget = new THREE.Vector3(0, 0.32, 0);
  let stageResizeObserver = null;

  function computeBouquetWorldBox(onlyBlooms = false) {
    const box = new THREE.Box3();
    if (!bouquetPivot) return box;
    const savedPivotY = bouquetPivot.position.y;
    const savedWrapScale = wrapHolder ? wrapHolder.scale.x : 1;
    const savedScales = stemEntries.map((e) => e.pivot.scale.x);
    bouquetPivot.position.y = 0;
    if (wrapHolder) wrapHolder.scale.setScalar(1);
    stemEntries.forEach((e) => e.pivot.scale.setScalar(1));
    bouquetPivot.updateMatrixWorld(true);

    if (onlyBlooms) {
      bouquetPivot.traverse((obj) => {
        if (obj.isMesh && obj.userData?.isBloomHead) {
          box.expandByObject(obj);
        }
      });
    } else {
      box.setFromObject(bouquetPivot);
    }

    bouquetPivot.position.y = savedPivotY;
    if (wrapHolder) wrapHolder.scale.setScalar(savedWrapScale);
    stemEntries.forEach((e, i) => e.pivot.scale.setScalar(savedScales[i]));
    bouquetPivot.updateMatrixWorld(true);
    return box;
  }

  // 动态 Box3 相机自适应取景：确保任意采花/包扎/缩放窗口下整束花占比约 66%~74%、顶部留白 >=10%、底部距工具栏留白 >=8%
  function fitBouquetCamera({ immediate = false } = {}) {
    if (!camera || !bouquetPivot) return;
    const box = computeBouquetWorldBox(false);
    if (box.isEmpty()) {
      camLookTarget.set(0, 0.32, 0);
      camPosTarget.set(0, 0.34, 2.75);
    } else {
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const h = Math.max(0.55, size.y);
      // 360° 旋转防裁切：取水平旋转外接半径
      const rotRadius = Math.max(0.28, Math.hypot(size.x, size.z) * 0.5);
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const tanHalfV = Math.tan(vFov * 0.5);
      const tanHalfH = tanHalfV * Math.max(0.5, camera.aspect);

      // 目标高度占视口 ~69%（半高占 0.69），宽度 360° 旋转占视口 <= 78%
      const distV = (h * 0.5) / (tanHalfV * 0.69);
      const distH = rotRadius / (tanHalfH * 0.78);
      // 加上适度前景深度余量，确保 360° 旋转透视近端永不溢出四边
      const dist = Math.max(distV, distH) + rotRadius * 0.42;
      // 略微下移 lookAt.y 让花束视觉微上浮，留足底部工具栏呼吸间距
      const lookY = center.y - h * 0.035;
      camLookTarget.set(0, lookY, 0);
      camPosTarget.set(0, lookY + h * 0.04, Math.max(1.45, dist));
    }

    if (immediate) {
      camera.position.copy(camPosTarget);
      camLookCurrent.copy(camLookTarget);
      camera.lookAt(camLookCurrent);
      camera.updateMatrixWorld(true);
    }
  }

  function getStudioFramingMetrics() {
    if (!camera || !bouquetPivot || !stageViewport) return null;
    const fullBox = computeBouquetWorldBox(false);
    const bloomBox = computeBouquetWorldBox(true);
    if (fullBox.isEmpty()) return null;

    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();

    const corners = [
      new THREE.Vector3(fullBox.min.x, fullBox.min.y, fullBox.min.z),
      new THREE.Vector3(fullBox.min.x, fullBox.min.y, fullBox.max.z),
      new THREE.Vector3(fullBox.min.x, fullBox.max.y, fullBox.min.z),
      new THREE.Vector3(fullBox.min.x, fullBox.max.y, fullBox.max.z),
      new THREE.Vector3(fullBox.max.x, fullBox.min.y, fullBox.min.z),
      new THREE.Vector3(fullBox.max.x, fullBox.min.y, fullBox.max.z),
      new THREE.Vector3(fullBox.max.x, fullBox.max.y, fullBox.min.z),
      new THREE.Vector3(fullBox.max.x, fullBox.max.y, fullBox.max.z),
    ];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of corners) {
      c.project(camera);
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.y > maxY) maxY = c.y;
    }

    const topMarginPct = +(((1 - maxY) * 50).toFixed(2));
    const bottomMarginPct = +(((minY + 1) * 50).toFixed(2));
    const heightOccupancyPct = +(((maxY - minY) * 50).toFixed(2));
    const studioBouquetCropped = minX < -0.98 || maxX > 0.98 || minY < -0.98 || maxY > 0.98;

    const stageRect = stageViewport.getBoundingClientRect();
    const toolbarEl = modal.querySelector(".bouquet-stage-toolbar");
    const toolbarRect = toolbarEl ? toolbarEl.getBoundingClientRect() : null;
    const projectedBottomPx = stageRect.top + (1 - minY) * 0.5 * stageRect.height;
    const bottomClearOfToolbar = toolbarRect ? (projectedBottomPx <= toolbarRect.top - 4) : (bottomMarginPct >= 6);

    const totalH = Math.max(1e-4, fullBox.max.y - fullBox.min.y);
    const bloomH = bloomBox.isEmpty() ? 0 : Math.max(0, bloomBox.max.y - bloomBox.min.y);
    const bloomClusterHeightRatio = +(bloomH / totalH).toFixed(3);

    return {
      studioBouquetCropped,
      topMarginPct,
      bottomMarginPct,
      heightOccupancyPct,
      bottomClearOfToolbar,
      bloomClusterHeightRatio,
      ndcBounds: {
        minX: +minX.toFixed(3),
        maxX: +maxX.toFixed(3),
        minY: +minY.toFixed(3),
        maxY: +maxY.toFixed(3),
      },
      worldHeight: +totalH.toFixed(3),
      bloomHeight: +bloomH.toFixed(3),
    };
  }

  function ensureThreeStage() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({
      canvas: threeCanvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1.2, 0.1, 20);
    camera.position.copy(camPosTarget);
    camera.lookAt(camLookTarget);

    const hemi = new THREE.HemisphereLight(0xfff6e8, 0xcab9a0, 1.12);
    const key = new THREE.DirectionalLight(0xfff1dc, 1.18);
    key.position.set(2.2, 3.4, 2.8);
    const rim = new THREE.DirectionalLight(0xdbe8f8, 0.58);
    rim.position.set(-2.4, 2.0, -2.2);
    scene.add(hemi, key, rim);

    bouquetPivot = new THREE.Group();
    bouquetPivot.position.set(0, 0.0, 0);
    scene.add(bouquetPivot);

    wrapHolder = new THREE.Group();
    bouquetPivot.add(wrapHolder);

    if (typeof ResizeObserver !== "undefined" && !stageResizeObserver) {
      stageResizeObserver = new ResizeObserver(() => {
        if (open) resizeThree();
      });
      stageResizeObserver.observe(stageViewport);
    }

    resizeThree();
  }

  function resizeThree() {
    if (!renderer || !camera) return;
    const rect = stageViewport.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 560));
    const h = Math.max(220, Math.round(rect.height || 480));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitBouquetCamera({ immediate: false });
  }

  function rebuildThreeStems({ impulseIndex = -1 } = {}) {
    if (!bouquetPivot) return;
    while (stemEntries.length > 0) {
      const old = stemEntries.pop();
      bouquetPivot.remove(old.pivot);
      old.dispose();
    }
    const total = stems.length;
    stems.forEach((fid, idx) => {
      const pose = computeSpiralStemPose(idx, total);
      const obj = createFlowerStemMesh(THREE, fid, pose, { baseHeight: 0.84, baseWidth: 0.39 });
      bouquetPivot.add(obj.pivot);
      const isNew = idx === impulseIndex;
      stemEntries.push({
        flowerId: fid,
        pivot: obj.pivot,
        uniforms: obj.uniforms,
        dispose: obj.dispose,
        angleX: isNew ? (Math.random() - 0.5) * 0.22 : 0,
        angleZ: isNew ? 0.24 : 0,
        velX: isNew ? (Math.random() - 0.5) * 1.4 : (impulseIndex >= 0 ? (Math.random() - 0.5) * 0.65 : 0),
        velZ: isNew ? -2.2 : (impulseIndex >= 0 ? (Math.random() - 0.5) * 0.65 : 0),
        popScale: isNew ? 0.35 : 1.0,
      });
    });
    fitBouquetCamera({ immediate: false });
  }

  function rebuildThreeWrap(withSpring = true) {
    if (!wrapHolder) return;
    if (currentWrapObj) {
      wrapHolder.remove(currentWrapObj.group);
      currentWrapObj.dispose();
      currentWrapObj = null;
    }
    const style = WRAP_STYLES[wrapStyleIndex] || WRAP_STYLES[0];
    if (style.id !== "none" && stems.length > 0) {
      currentWrapObj = createBouquetWrapGroup(THREE, style.id, { scale: 1.0 });
      wrapHolder.add(currentWrapObj.group);
      if (withSpring) {
        wrapScaleSpring = 0.68;
        wrapScaleVel = 4.2;
      } else {
        wrapScaleSpring = 1.0;
        wrapScaleVel = 0;
      }
      wrapHolder.scale.setScalar(wrapScaleSpring);
    }
    fitBouquetCamera({ immediate: false });
  }

  function stepThree(ts) {
    if (!open) {
      threeRafId = 0;
      return;
    }
    const rawDt = threeLastTs ? (ts - threeLastTs) / 1000 : 0.016;
    threeLastTs = ts;
    // 严格钳位 dt 防止切屏回来弹簧物理发散
    const dt = Math.min(Math.max(rawDt, 0.001), 0.04);
    threeElapsed += dt;

    const showCyanotype = manualCyanotype || stems.length === 0;
    if (!showCyanotype && renderer && scene && camera) {
      // 自由松手后轻缓呼吸自转
      if (!dragging) {
        rotVelY *= Math.exp(-5.2 * dt);
        rotY += (rotVelY + 0.14) * dt;
      }
      bouquetPivot.rotation.y = rotY;
      bouquetPivot.position.y = Math.sin(threeElapsed * 1.35) * 0.012;

      // 阻尼二阶弹簧积分（胡克定律 + 阻尼，每枝独立更新）
      const inertia = THREE.MathUtils.clamp(rotVelY * 0.16, -0.32, 0.32);
      for (let i = 0; i < stemEntries.length; i++) {
        const e = stemEntries[i];
        const accX = -SPRING_K * e.angleX - SPRING_DAMP * e.velX + inertia * 14.0;
        const accZ = -SPRING_K * e.angleZ - SPRING_DAMP * e.velZ;
        e.velX = THREE.MathUtils.clamp(e.velX + accX * dt, -6.5, 6.5);
        e.velZ = THREE.MathUtils.clamp(e.velZ + accZ * dt, -6.5, 6.5);
        e.angleX = THREE.MathUtils.clamp(e.angleX + e.velX * dt, -0.45, 0.45);
        e.angleZ = THREE.MathUtils.clamp(e.angleZ + e.velZ * dt, -0.45, 0.45);

        e.popScale += (1.0 - e.popScale) * Math.min(1, dt * 11.0);
        e.pivot.scale.setScalar(e.popScale);
        e.uniforms.uSpringBend.value.set(e.angleX, e.angleZ);
        e.uniforms.uTime.value = threeElapsed;
      }

      // 花纸展开弹簧
      if (currentWrapObj) {
        const wAcc = -32.0 * (wrapScaleSpring - 1.0) - 6.8 * wrapScaleVel;
        wrapScaleVel = THREE.MathUtils.clamp(wrapScaleVel + wAcc * dt, -8, 8);
        wrapScaleSpring = THREE.MathUtils.clamp(wrapScaleSpring + wrapScaleVel * dt, 0.5, 1.18);
        wrapHolder.scale.setScalar(wrapScaleSpring);
      }

      // 动态 Box3 相机平滑插值
      const camLerp = 1 - Math.exp(-8.5 * dt);
      camera.position.lerp(camPosTarget, camLerp);
      camLookCurrent.lerp(camLookTarget, camLerp);
      camera.lookAt(camLookCurrent);

      renderer.render(scene, camera);
    }

    threeRafId = window.requestAnimationFrame(stepThree);
  }

  // ── 双态（蓝晒扉页 ↔ 3D 花束舞台）无缝流转 + 零开销休眠 ──
  function syncDualStage({ autoBloom = false } = {}) {
    const showCyanotype = manualCyanotype || stems.length === 0;
    if (cyanoFadeTimer) {
      window.clearTimeout(cyanoFadeTimer);
      cyanoFadeTimer = null;
    }

    if (showCyanotype) {
      cyanoLayer.classList.remove("is-hidden");
      cyanoPill.classList.add("is-cyanotype-active");
      cyanoPill.textContent = stems.length > 0 ? "返回花束" : "蓝晒";
      dragHint.style.opacity = "0";
      if (open) {
        cyanotype.resize();
        cyanotype.start({ autoBloom });
      }
    } else {
      cyanoLayer.classList.add("is-hidden");
      cyanoPill.classList.remove("is-cyanotype-active");
      cyanoPill.textContent = "蓝晒";
      dragHint.style.opacity = "1";
      // 淡出 450ms 期间立即或淡出结束即彻底休眠蓝晒动画循环（零 CPU/GPU 浪费）
      cyanotype.pause();
    }
  }

  function syncUi() {
    countBadge.textContent = `${stems.length} / ${MAX_STEMS} 枝`;
    undoBtn.disabled = stems.length === 0;
    clearBtn.disabled = stems.length === 0;
    wrapBtn.disabled = stems.length === 0;
    placeBtn.disabled = stems.length === 0;
    const style = WRAP_STYLES[wrapStyleIndex] || WRAP_STYLES[0];
    wrapBtn.textContent = `包扎花纸：${style.label}`;

    const activeUpload = activeUploadId ? uploadedPhotos.find((p) => p.id === activeUploadId) : null;
    if (activeUpload) {
      photoImg.src = activeUpload.previewUrl;
      photoImg.alt = activeUpload.name;
      photoImg.style.objectFit = "contain";
      hotspotRing.style.display = "none";
      flowerNameEl.textContent = `自传花照 · ${activeUpload.name}`;
      flowerNoteEl.textContent = "点击照片中任意花朵自动抠花入束";
      photoHint.textContent = "点照片里任意花朵自动抠图采枝";
      toleranceRow.classList.add("is-visible");
    } else {
      const spec = FLOWER_CATALOG.find((f) => f.id === selectedFlowerId) || FLOWER_CATALOG[0];
      photoImg.src = getFlowerAlbumCardUrl(spec.id);
      photoImg.alt = spec.name;
      photoImg.style.objectFit = "cover";
      hotspotRing.style.display = "";
      hotspotRing.style.left = `${spec.hotspot.x * 100}%`;
      hotspotRing.style.top = `${spec.hotspot.y * 100}%`;
      flowerNameEl.textContent = `${spec.name} · ${spec.latin}`;
      flowerNoteEl.textContent = spec.note;
      photoHint.textContent = "轻点花朵采一枝";
      toleranceRow.classList.remove("is-visible");
    }

    toleranceRow.querySelectorAll(".bouquet-tol-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tol === segmentTolerance);
    });

    thumbStrip.querySelectorAll(".bouquet-thumb-btn[data-flower-id]").forEach((btn) => {
      const active = !activeUploadId && btn.dataset.flowerId === selectedFlowerId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    thumbStrip.querySelectorAll(".bouquet-thumb-btn[data-upload-id]").forEach((btn) => {
      const active = activeUploadId === btn.dataset.uploadId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function clearContourCanvas() {
    const cg = contourCanvas.getContext("2d");
    if (cg) cg.clearRect(0, 0, contourCanvas.width, contourCanvas.height);
  }

  function getImageContentBox() {
    const stageRect = photoStage.getBoundingClientRect();
    const nw = photoImg.naturalWidth || stageRect.width || 1;
    const nh = photoImg.naturalHeight || stageRect.height || 1;
    const sw = stageRect.width || 1;
    const sh = stageRect.height || 1;
    if (photoImg.style.objectFit === "contain") {
      const s = Math.min(sw / nw, sh / nh);
      const rw = nw * s;
      const rh = nh * s;
      return { left: (sw - rw) * 0.5, top: (sh - rh) * 0.5, width: rw, height: rh, stageRect };
    }
    const s = Math.max(sw / nw, sh / nh);
    const rw = nw * s;
    const rh = nh * s;
    return { left: (sw - rw) * 0.5, top: (sh - rh) * 0.5, width: rw, height: rh, stageRect };
  }

  let contourFadeTimer = null;
  function flashContourHighlight(contour, { persistMs = 1100 } = {}) {
    if (!contour || contour.length < 3) return;
    const box = getImageContentBox();
    const w = Math.max(1, Math.round(box.stageRect.width));
    const h = Math.max(1, Math.round(box.stageRect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    contourCanvas.width = Math.round(w * dpr);
    contourCanvas.height = Math.round(h * dpr);
    const cg = contourCanvas.getContext("2d");
    cg.setTransform(dpr, 0, 0, dpr, 0, 0);
    cg.clearRect(0, 0, w, h);

    cg.save();
    cg.beginPath();
    contour.forEach(([nu, nv], idx) => {
      const px = box.left + nu * box.width;
      const py = box.top + nv * box.height;
      if (idx === 0) cg.moveTo(px, py);
      else cg.lineTo(px, py);
    });
    cg.closePath();
    cg.fillStyle = "rgba(255, 246, 224, 0.26)";
    cg.fill();
    cg.shadowColor = "rgba(255, 224, 148, 0.98)";
    cg.shadowBlur = 16;
    cg.strokeStyle = "rgba(255, 232, 168, 0.92)";
    cg.lineWidth = 5.0;
    cg.stroke();
    cg.shadowBlur = 0;
    cg.strokeStyle = "rgba(255, 253, 244, 0.98)";
    cg.lineWidth = 2.4;
    cg.stroke();
    cg.restore();

    if (contourFadeTimer) window.clearTimeout(contourFadeTimer);
    contourFadeTimer = window.setTimeout(() => {
      clearContourCanvas();
    }, persistMs);
  }

  async function handleImageFiles(fileList) {
    if (!fileList || fileList.length === 0) return [];
    const added = [];
    for (const file of Array.from(fileList)) {
      if (!file || (file.type && !file.type.startsWith("image/"))) continue;
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("read failed"));
          reader.readAsDataURL(file);
        });
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => reject(new Error("decode failed"));
          im.src = dataUrl;
        });
        const resized = resizeImageToCanvas(img, 1024);
        const uid = `upload_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const entry = {
          id: uid,
          name: (file.name || "实拍花影").replace(/\.[^.]+$/, "").slice(0, 12),
          canvas: resized,
          previewUrl: resized.toDataURL("image/jpeg", 0.88),
        };
        uploadedPhotos.unshift(entry);
        added.push(entry);
      } catch (_) {}
    }
    if (added.length > 0) {
      activeUploadId = added[0].id;
      clearContourCanvas();
      buildThumbnails();
      syncUi();
      onToast?.(`已载入 ${added.length} 张实拍花照，点击照片里的花朵即可自动抠花`);
    }
    return added;
  }

  function pickFromUploadedPhoto(u, v, originPt = null) {
    const activeUpload = uploadedPhotos.find((p) => p.id === activeUploadId);
    if (!activeUpload) return null;
    if (stems.length >= MAX_STEMS) {
      onToast?.(`花束已满 ${MAX_STEMS} 枝，可以先包扎或插进窗台花瓶`);
      return null;
    }
    const seg = segmentFlowerAtPoint(activeUpload.canvas, u, v, { tolerance: segmentTolerance });
    const customId = `custom_${Date.now().toString(36)}_${customFlowerSeq++}`;
    const compactDataUrl = canvasToCompactDataUrl(seg.cutoutCanvas, 256);
    registerCustomFlower(customId, seg.cutoutCanvas, compactDataUrl);
    lastSegmentResult = {
      customId,
      elapsedMs: seg.elapsedMs,
      alphaCoverage: seg.alphaCoverage,
      usedFallback: seg.usedFallback,
      contourPoints: seg.contour.length,
      bboxNorm: seg.bboxNorm,
      tolerance: segmentTolerance,
    };
    flashContourHighlight(seg.contour, { persistMs: 1400 });
    pickFlower(customId, originPt);
    return lastSegmentResult;
  }

  function buildThumbnails() {
    thumbStrip.innerHTML = "";
    // 首位：「+ 上传花照」按钮
    const uploadBtn = document.createElement("button");
    uploadBtn.type = "button";
    uploadBtn.className = "bouquet-thumb-btn bouquet-thumb-upload";
    uploadBtn.id = "bouquet-thumb-upload-btn";
    uploadBtn.title = "上传本地实拍花照片";
    uploadBtn.innerHTML = `<span class="bouquet-thumb-upload-plus">+</span><span>上传花照</span>`;
    uploadBtn.addEventListener("click", () => {
      fileInput.value = "";
      fileInput.click();
    });
    thumbStrip.appendChild(uploadBtn);

    // 用户自传照片（带删除按钮）
    uploadedPhotos.forEach((up) => {
      const wrap = document.createElement("div");
      wrap.className = "bouquet-thumb-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bouquet-thumb-btn";
      btn.dataset.uploadId = up.id;
      btn.setAttribute("role", "option");
      const img = document.createElement("img");
      img.src = up.previewUrl;
      img.alt = up.name;
      const lbl = document.createElement("span");
      lbl.textContent = up.name.slice(0, 4);
      btn.append(img, lbl);
      btn.addEventListener("click", () => {
        activeUploadId = up.id;
        clearContourCanvas();
        syncUi();
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "bouquet-thumb-del";
      del.title = "移除这张照片";
      del.textContent = "×";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = uploadedPhotos.findIndex((x) => x.id === up.id);
        if (idx >= 0) uploadedPhotos.splice(idx, 1);
        if (activeUploadId === up.id) {
          activeUploadId = uploadedPhotos[0]?.id || null;
          clearContourCanvas();
        }
        buildThumbnails();
        syncUi();
      });

      wrap.append(btn, del);
      thumbStrip.appendChild(wrap);
    });

    // 内置 8 张冬日花影示例卡片
    FLOWER_CATALOG.forEach((f) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bouquet-thumb-btn";
      btn.dataset.flowerId = f.id;
      btn.setAttribute("role", "option");
      const img = document.createElement("img");
      img.src = getFlowerAlbumCardUrl(f.id);
      img.alt = f.name;
      const lbl = document.createElement("span");
      lbl.textContent = f.name.slice(0, 5);
      btn.append(img, lbl);
      btn.addEventListener("click", () => {
        activeUploadId = null;
        selectedFlowerId = f.id;
        clearContourCanvas();
        syncUi();
      });
      thumbStrip.appendChild(btn);
    });
  }

  function spawnFlyingPetal(flowerId, originX, originY) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    const cutout = getFlowerCutoutForFly(flowerId);
    const stageRect = stageViewport.getBoundingClientRect();
    const targetX = stageRect.left + stageRect.width * 0.5;
    const targetY = stageRect.top + stageRect.height * 0.46;

    const el = document.createElement("img");
    el.className = "bouquet-fly-petal";
    el.src = cutout.toDataURL("image/png");
    el.style.left = `${originX - 58}px`;
    el.style.top = `${originY - 58}px`;
    document.body.appendChild(el);

    const dx = targetX - originX;
    const dy = targetY - originY;
    const startTs = performance.now();
    const dur = 420;
    function anim(now) {
      const u = Math.min(1, (now - startTs) / dur);
      const ease = 1 - Math.pow(1 - u, 3);
      const arcY = -Math.sin(u * Math.PI) * 92;
      const sc = 0.92 + Math.sin(u * Math.PI) * 0.28 - u * 0.16;
      const rot = (u - 0.5) * 26;
      el.style.transform = `translate3d(${dx * ease}px, ${dy * ease + arcY}px, 0) scale(${sc}) rotate(${rot}deg)`;
      el.style.opacity = String(u > 0.82 ? Math.max(0, 1 - (u - 0.82) / 0.18) : 1);
      if (u < 1) {
        requestAnimationFrame(anim);
      } else {
        el.remove();
      }
    }
    requestAnimationFrame(anim);
  }

  function pickFlower(flowerId = selectedFlowerId, originPt = null) {
    if (stems.length >= MAX_STEMS) {
      onToast?.(`花束已满 ${MAX_STEMS} 枝，可以先包扎或插进窗台花瓶`);
      return false;
    }
    const wasZero = stems.length === 0;
    stems.push(flowerId);
    manualCyanotype = false;
    sfx.playSnipPick();

    if (originPt) {
      spawnFlyingPetal(flowerId, originPt.x, originPt.y);
    }
    ensureThreeStage();
    rebuildThreeStems({ impulseIndex: stems.length - 1 });
    if (wasZero || currentWrapObj) {
      rebuildThreeWrap(false);
    }
    syncUi();
    syncDualStage({ autoBloom: false });
    return true;
  }

  function undoLast() {
    if (stems.length === 0) return;
    stems.pop();
    sfx.playPaperRustle();
    rebuildThreeStems({ impulseIndex: -1 });
    if (stems.length === 0) {
      wrapStyleIndex = 0;
      rebuildThreeWrap(false);
    }
    syncUi();
    syncDualStage({ autoBloom: stems.length === 0 });
  }

  function clearAll() {
    stems = [];
    wrapStyleIndex = 0;
    manualCyanotype = false;
    sfx.playPaperRustle();
    rebuildThreeStems({ impulseIndex: -1 });
    rebuildThreeWrap(false);
    syncUi();
    syncDualStage({ autoBloom: true });
  }

  function setWrapStyle(styleIdOrIndex) {
    let idx = wrapStyleIndex;
    if (typeof styleIdOrIndex === "number") {
      idx = ((styleIdOrIndex % WRAP_STYLES.length) + WRAP_STYLES.length) % WRAP_STYLES.length;
    } else if (typeof styleIdOrIndex === "string") {
      const found = WRAP_STYLES.findIndex((w) => w.id === styleIdOrIndex);
      if (found >= 0) idx = found;
    }
    wrapStyleIndex = idx;
    sfx.playPaperRustle();
    ensureThreeStage();
    rebuildThreeWrap(true);
    // 施加轻微弹性抖动到所有花枝
    for (const e of stemEntries) {
      e.velX += (Math.random() - 0.5) * 1.1;
      e.velZ += (Math.random() - 0.5) * 1.1;
    }
    syncUi();
  }

  function cycleWrapStyle() {
    setWrapStyle((wrapStyleIndex + 1) % WRAP_STYLES.length);
  }

  function placeInVase() {
    if (stems.length === 0) return false;
    const recipe = {
      stems: [...stems],
      wrapStyle: (WRAP_STYLES[wrapStyleIndex] || WRAP_STYLES[0]).id,
    };
    saveBouquetRecipe(recipe);
    sfx.playPaperRustle();
    onPlaceInVase?.(recipe);
    setOpen(false);
    onToast?.(`已将这束 ${recipe.stems.length} 枝冬日花插进窗台玻璃花瓶`);
    return true;
  }

  function setOpen(next) {
    const target = !!next;
    if (target === open) return;
    open = target;
    modal.classList.toggle("is-visible", open);
    modal.setAttribute("aria-hidden", open ? "false" : "true");

    if (open) {
      ensureThreeStage();
      buildThumbnails();
      rebuildThreeStems({ impulseIndex: -1 });
      rebuildThreeWrap(false);
      syncUi();
      resizeThree();
      fitBouquetCamera({ immediate: true });
      syncDualStage({ autoBloom: stems.length === 0 || manualCyanotype });
      threeLastTs = 0;
      if (!threeRafId) threeRafId = window.requestAnimationFrame(stepThree);
    } else {
      cyanotype.pause();
      if (threeRafId) {
        window.cancelAnimationFrame(threeRafId);
        threeRafId = 0;
      }
      dragging = false;
    }
    onOpenChange?.(open);
  }

  // ── 事件绑定 ──
  closeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setOpen(false);
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) setOpen(false);
  });
  uploadCornerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.value = "";
    fileInput.click();
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files.length > 0) {
      handleImageFiles(fileInput.files);
    }
  });
  // 支持将本地图片直接拖拽到左侧相册区
  albumPane.addEventListener("dragover", (e) => {
    e.preventDefault();
    albumPane.classList.add("is-drag-over");
  });
  albumPane.addEventListener("dragleave", () => {
    albumPane.classList.remove("is-drag-over");
  });
  albumPane.addEventListener("drop", (e) => {
    e.preventDefault();
    albumPane.classList.remove("is-drag-over");
    if (e.dataTransfer?.files?.length) {
      handleImageFiles(e.dataTransfer.files);
    }
  });
  toleranceRow.querySelectorAll(".bouquet-tol-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      segmentTolerance = btn.dataset.tol || "standard";
      syncUi();
    });
  });

  photoStage.addEventListener("click", (e) => {
    if (e.target === pickBtn || e.target === uploadCornerBtn) return;
    if (activeUploadId) {
      const box = getImageContentBox();
      const u = Math.max(0.01, Math.min(0.99, (e.clientX - box.stageRect.left - box.left) / Math.max(1, box.width)));
      const v = Math.max(0.01, Math.min(0.99, (e.clientY - box.stageRect.top - box.top) / Math.max(1, box.height)));
      pickFromUploadedPhoto(u, v, { x: e.clientX, y: e.clientY });
      return;
    }
    pickFlower(selectedFlowerId, { x: e.clientX, y: e.clientY });
  });
  pickBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const r = photoStage.getBoundingClientRect();
    if (activeUploadId) {
      pickFromUploadedPhoto(0.5, 0.48, { x: r.left + r.width * 0.5, y: r.top + r.height * 0.48 });
      return;
    }
    pickFlower(selectedFlowerId, { x: r.left + r.width * 0.5, y: r.top + r.height * 0.42 });
  });

  cyanoLayer.addEventListener("click", () => {
    if (cyanotype.isRunning()) {
      cyanotype.triggerBloom(false);
    } else {
      cyanotype.start({ autoBloom: false });
      cyanotype.triggerBloom(false);
    }
  });

  cyanoPill.addEventListener("click", (e) => {
    e.stopPropagation();
    if (stems.length === 0) {
      cyanotype.triggerBloom(false);
      return;
    }
    manualCyanotype = !manualCyanotype;
    syncDualStage({ autoBloom: manualCyanotype });
  });

  undoBtn.addEventListener("click", undoLast);
  clearBtn.addEventListener("click", clearAll);
  wrapBtn.addEventListener("click", cycleWrapStyle);
  placeBtn.addEventListener("click", placeInVase);

  // 360° 指针/单指拖拽旋转观察
  threeCanvas.addEventListener("pointerdown", (e) => {
    if (manualCyanotype || stems.length === 0) return;
    dragging = true;
    lastPtrX = e.clientX;
    try { threeCanvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  threeCanvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPtrX;
    lastPtrX = e.clientX;
    rotY += dx * 0.011;
    rotVelY = THREE.MathUtils.clamp(dx * 0.28, -9.5, 9.5);
  });
  const endDrag = () => { dragging = false; };
  threeCanvas.addEventListener("pointerup", endDrag);
  threeCanvas.addEventListener("pointercancel", endDrag);

  window.addEventListener("resize", () => {
    if (!open) return;
    resizeThree();
    if (manualCyanotype || stems.length === 0) cyanotype.resize();
  });

  window.addEventListener("keydown", (e) => {
    if (open && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }, true);

  const api = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    setOpen,
    isOpen: () => open,
    pickFlower,
    undoLast,
    clearAll,
    setWrapStyle,
    placeInVase,
    toggleCyanotype: (force) => {
      manualCyanotype = typeof force === "boolean" ? force : !manualCyanotype;
      syncDualStage({ autoBloom: manualCyanotype });
    },
    triggerCyanotypeBloom: () => cyanotype.triggerBloom(false),
    dragRotate: (deltaRad, velocity = 2.6) => {
      rotY += deltaRad;
      rotVelY = velocity;
    },
    getState: () => ({
      open,
      stemCount: stems.length,
      stems: [...stems],
      wrapStyle: (WRAP_STYLES[wrapStyleIndex] || WRAP_STYLES[0]).id,
      manualCyanotype,
      showingCyanotype: manualCyanotype || stems.length === 0,
      cyanotypeRunning: cyanotype.isRunning(),
      rotY: Number(rotY.toFixed(3)),
    }),
    getCyanotypeState: () => cyanotype.getState(),
    getSpringTelemetry: () => {
      let maxBend = 0;
      let hasNaN = false;
      for (const e of stemEntries) {
        if (!Number.isFinite(e.angleX) || !Number.isFinite(e.angleZ) || !Number.isFinite(e.velX) || !Number.isFinite(e.velZ)) {
          hasNaN = true;
        }
        const m = Math.hypot(e.angleX, e.angleZ);
        if (m > maxBend) maxBend = m;
      }
      return {
        stemCount: stemEntries.length,
        maxBend: Number(maxBend.toFixed(4)),
        hasNaN,
        wrapScale: Number(wrapScaleSpring.toFixed(3)),
      };
    },
    getRenderInfo: () => (renderer ? {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    } : null),
    clickUploadedFlowerAt: (u, v) => {
      const box = getImageContentBox();
      return pickFromUploadedPhoto(u, v, {
        x: box.stageRect.left + box.left + u * box.width,
        y: box.stageRect.top + box.top + v * box.height,
      });
    },
    setTolerance: (tol) => {
      segmentTolerance = tol;
      syncUi();
    },
    getUploadState: () => ({
      uploadedCount: uploadedPhotos.length,
      activeUploadId,
      tolerance: segmentTolerance,
      lastSegmentResult,
    }),
    fitCamera: (immediate = true) => fitBouquetCamera({ immediate }),
    getStudioFramingMetrics,
  };

  if (typeof window !== "undefined") {
    window.__bouquetDebug = api;
  }

  return api;
}
