/**
 * 《边角账》独立 Papercraft 立体书总控舞台
 * - 基于 papercraft skill v0.7.0 (paperkit-3d.js / paperkit-2d.js / paper-motion.js / paper-sound.js)
 * - 固定书前 35mm 30° 俯拍，零漫游，左 2700K 暖台灯 + 右冷蓝雪夜窗光，零 CDN 外部依赖
 * - 独立运行支持 ?demo=all 预览全 8 页，主游戏内由木屋茶几灰布账本嵌入打开，Esc/关闭返回木屋
 */

import * as THREE from '../vendor/three.module.min.js';
import { paperTextures, PAPER_LIGHT, paperMaterial, enableSoftShadows } from './lib/paperkit-3d.js';
import { LEDGER_PAGES } from './ledger-spec-data.js';
import { createLedgerState } from './ledger-state.js?v=20261217q';
import { createLedgerAudio } from './ledger-audio.js';
import { createSpreadTypographyPair } from './ledger-typography.js?v=20261224r50b3';
import { loadLedgerCutouts, makeSoftGlowHalo, makeGroundWarmDecal, getGlowTexture } from './ledger-cutouts.js';
import {
  BOOK_HALF_W, BOOK_H, samplePageArchY,
  buildCoverScene, buildPrologueSpread, buildSpread1Sample,
  buildSpread2Curtain, buildSpread3Lantern,
} from './ledger-pages-a.js?v=20261224r50b4';
import {
  buildSpread4Unopened, buildSpread5LastLine, buildBackCoverScene,
} from './ledger-pages-b.js?v=20261223r38';
import { createPage5ParticleTitle } from './page5-particle-title.js?v=20261224r49';
import { createPage5RootGrowthController, renderPage5RootPreviewCanvas } from './page5-root-text-fx.js?v=20261224r50b3';
import { createStarburstFx } from '../starburst-fx.js?v=20261224r50b5';

const canvas = document.getElementById('ledger-canvas');
const pageTagEl = document.getElementById('ledger-page-tag');
const readBtn = document.getElementById('ledger-read-btn');
const slipBtn = document.getElementById('ledger-slip-btn');
slipBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const def = pageDefsByIndex.get(currentIndex);
  const payload = {
    title: def ? `夹页折笺 · ${def.title}` : '边角账 · 夹页折笺',
    kicker: '边角账 · 折起的便条',
    body: def?.lines?.summary || '这一页缝线旁边夹着一张反复折过的旧纸条。写到一半的字被雪水微微晕开了，翻到后面或许还能读清。',
    note: '不要丢掉这张折笺，它记着第一次推开木屋门时的温度。',
    footer: '轻点纸面可重新揉皱 · 收好继续翻阅《边角账》',
    seed: 91 + Math.max(0, currentIndex) * 19,
  };
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'fsv:open-paper-note', payload }, '*');
  } else if (window.__fsvPaperNote?.open) {
    window.__fsvPaperNote.open(payload);
  }
});
const readCard = document.getElementById('ledger-read-card');
const readTitleEl = document.getElementById('ledger-read-title');
const readBodyEl = document.getElementById('ledger-read-body');
const readCloseBtn = document.getElementById('ledger-read-close');
const soundBtn = document.getElementById('ledger-sound-btn');
const closeBtn = document.getElementById('ledger-close-btn');
const prevBtn = document.getElementById('btn-prev-page');
const nextBtn = document.getElementById('btn-next-page');
const mechDock = document.getElementById('ledger-mech-dock');
const subtitleEl = document.getElementById('ledger-subtitle');
const accompanyBanner = document.getElementById('accompany-banner');
const accompanyText = document.getElementById('accompany-text');
const accompanySkipBtn = document.getElementById('btn-accompany-skip');
const sigOverlay = document.getElementById('sig-overlay');
const sigCanvas = document.getElementById('sig-draw-canvas');
const sigAutoBtn = document.getElementById('btn-sig-auto');
const sigConfirmBtn = document.getElementById('btn-sig-confirm');

const store = createLedgerState();
const audio = createLedgerAudio();
const page5TitleFx = createPage5ParticleTitle();
const ledgerStarburstFx = createStarburstFx();
const page5RootFx = createPage5RootGrowthController({
  onFrame(growth) {
    if (currentIndex !== 5) return;
    const st = store.get();
    const cond = !!(st.lina_asked && st.lina_accompanied);
    typographies.get(5)?.render({ rootGrowth: growth, showConditionalFinalLine: cond, rootOnly: true });
    if (closeReadMode && readCard && !readCard.hidden) {
      const rCanvas = readBodyEl?.querySelector('#ledger-read-root-canvas');
      if (rCanvas) {
        const def = pageDefsByIndex.get(5);
        renderPage5RootPreviewCanvas(rCanvas, growth, {
          ledgerLines: def?.ledgerLines || [],
          conditionalText: (cond && def?.conditionalFinalLine?.text) ? def.conditionalFinalLine.text : '',
        });
      }
    }
  },
});

// ── 字幕系统（页底无气泡小字，呈现近/远/隔纸方向感）──────────────────────────
let subTimer = null;
function showLine(lineObj, durationMs = 5200) {
  if (!lineObj || !lineObj.text) return;
  subtitleEl.textContent = lineObj.text;
  subtitleEl.classList.remove('is-far', 'is-through');
  if (lineObj.spatial === 'far' || lineObj.spatial === 'outside') subtitleEl.classList.add('is-far');
  if (lineObj.spatial === 'through_paper') subtitleEl.classList.add('is-through');
  subtitleEl.classList.add('is-visible');
  if (subTimer) clearTimeout(subTimer);
  subTimer = setTimeout(() => subtitleEl.classList.remove('is-visible'), durationMs);
}
function clearLine() {
  if (subTimer) clearTimeout(subTimer);
  subtitleEl.classList.remove('is-visible');
}

// ── Three.js 哑光纸艺渲染器与双色光源 ──────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const computeLedgerDpr = (w, h) => {
  const cssPx = Math.max(1, w * h);
  const isCompact = Math.min(w, h) <= 500 || w <= 900;
  const pixelBudget = isCompact ? 820000 : 1600000;
  const pixelCapPr = Math.sqrt(pixelBudget / cssPx);
  return Math.max(1.0, Math.min(window.devicePixelRatio || 1, isCompact ? 1.65 : 2.25, pixelCapPr));
};
renderer.setPixelRatio(computeLedgerDpr(window.innerWidth, window.innerHeight));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1c140f');
scene.fog = new THREE.FogExp2('#1c140f', 0.022);

// 35mm 等效、略俯视 30° 固定面对木屋茶几上的立体书（书占画面 ~85%，窄窗/4:3 时按水平视野守恒自适应拉高 FOV 防左右书页裁切）
const BASE_ASPECT = 1.78;
const BASE_VFOV_DEG = 31;
const BASE_HFOV_RAD = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(BASE_VFOV_DEG * 0.5)) * BASE_ASPECT);
const camera = new THREE.PerspectiveCamera(BASE_VFOV_DEG, window.innerWidth / window.innerHeight, 0.2, 60);
function applyResponsiveCameraProjection() {
  const aspect = Math.max(0.75, window.innerWidth / Math.max(1, window.innerHeight));
  camera.aspect = aspect;
  if (aspect < BASE_ASPECT) {
    const neededVfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(BASE_HFOV_RAD * 0.5) / aspect));
    camera.fov = Math.min(48, Math.max(BASE_VFOV_DEG, neededVfov));
  } else {
    camera.fov = BASE_VFOV_DEG;
  }
  camera.updateProjectionMatrix();
}
applyResponsiveCameraProjection();
camera.position.set(0, 7.6, 10.7);
camera.lookAt(0, 0.42, 0.15);

// 配置 papercraft 纸艺 BRDF 暖褐阴影透光色（加深暖琥珀透光与世界阴影色，告别平灰）
PAPER_LIGHT.wrap.value = 0.36;
PAPER_LIGHT.leak.value.set('#4c311f');
PAPER_LIGHT.trans.value = 0.42;
PAPER_LIGHT.transTint.value.set('#ffc87c');

// 左侧 2700K 暖黄台灯主光（更低更侧的戏剧光角，投射柔和修长纸层彩影）
const keyLight = new THREE.DirectionalLight('#ffd096', 3.05);
keyLight.position.set(-10.4, 9.6, 6.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 34;
keyLight.shadow.camera.left = -9.5;
keyLight.shadow.camera.right = 9.5;
keyLight.shadow.camera.top = 8.5;
keyLight.shadow.camera.bottom = -8.5;
keyLight.shadow.bias = -0.00045;
keyLight.shadow.normalBias = 0.018;
enableSoftShadows(keyLight, { softness: 0.28, maxPenumbra: 1.05 });
scene.add(keyLight);

// papercraft 法则 3：克制柔和正面补光（约主光 1/4），保留立片明暗立体反差不发平
const frontalFill = new THREE.DirectionalLight('#efd8b8', 0.82);
frontalFill.position.set(1.4, 5.8, 11.8);
scene.add(frontalFill);

// 右侧冷蓝雪夜窗光辅光（与左暖台灯形成清晰冷暖对话）
const coldFill = new THREE.DirectionalLight('#94bce8', 1.08);
coldFill.position.set(10.8, 6.2, 4.0);
scene.add(coldFill);

// 柔和暖褐环境半球光（保护背光面质感不死黑，也不冲淡纸影）
const hemi = new THREE.HemisphereLight('#e2cfb8', '#3c2b1e', 0.56);
scene.add(hemi);

// ── 加载 Phase A 生成的 570.9 KB 本地 WebP 哑光纸纹库 ──────────────────────────
const texLoader = new THREE.TextureLoader();
function loadTex(name, { srgb = false, repeat = null } = {}) {
  const t = texLoader.load(`./textures/${name}`);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

const textures = {
  grey_cloth_cover_albedo: loadTex('grey_cloth_cover_albedo.webp', { srgb: true, repeat: [2, 2] }),
  grey_cloth_cover_normal: loadTex('grey_cloth_cover_normal.webp', { repeat: [2, 2] }),
  blue_cloth_patch: loadTex('blue_cloth_patch.webp', { srgb: true }),
  ledger_page_cream_albedo: loadTex('ledger_page_cream_albedo.webp', { srgb: true }),
  ledger_page_cream_normal: loadTex('ledger_page_cream_normal.webp', { repeat: [2, 2] }),
  ledger_page_aged_normal: loadTex('ledger_page_aged_normal.webp', { repeat: [2, 2] }),
  cardstock_cutout_normal: loadTex('cardstock_cutout_normal.webp', { repeat: [2, 2] }),
  translucent_tissue_albedo: loadTex('translucent_tissue_albedo.webp', { srgb: true }),
  translucent_tissue_normal: loadTex('translucent_tissue_normal.webp', { repeat: [2, 2] }),
  lace_curtain_alpha: loadTex('lace_curtain_alpha.webp', { srgb: true }),
};

// papercraft 程序化卡纸共享纹理上下文
const paper = paperTextures(renderer, { color: '#efe7d6', seed: 17, size: 512, unitsPerTile: 5, normalStrength: 2.2 });

// ── 深色胡桃木书桌背景（程序化木板拼缝 + 曲线木纹 + 木结节 + 柔和桌缘暗角）─────────
const deskCanvas = document.createElement('canvas');
deskCanvas.width = 1024; deskCanvas.height = 1024;
const dg = deskCanvas.getContext('2d');
dg.fillStyle = '#2d1e14';
dg.fillRect(0, 0, 1024, 1024);

// 6 块宽幅胡桃木拼板，带微色调差与细腻曲线木纤维
const plankCount = 6;
const plankH = 1024 / plankCount;
let deskSeed = 4219;
const deskRand = () => {
  deskSeed = (deskSeed * 1664525 + 1013904223) >>> 0;
  return deskSeed / 4294967296;
};
for (let p = 0; p < plankCount; p++) {
  const y0 = Math.round(p * plankH);
  const y1 = Math.round((p + 1) * plankH);
  const toneShift = (deskRand() - 0.5) * 14;
  const r0 = Math.round(52 + toneShift);
  const g0 = Math.round(35 + toneShift * 0.72);
  const b0 = Math.round(23 + toneShift * 0.52);
  const pGrad = dg.createLinearGradient(0, y0, 0, y1);
  pGrad.addColorStop(0, `rgb(${r0 - 6},${g0 - 4},${b0 - 3})`);
  pGrad.addColorStop(0.5, `rgb(${r0 + 3},${g0 + 2},${b0 + 1})`);
  pGrad.addColorStop(1, `rgb(${r0 - 7},${g0 - 5},${b0 - 3})`);
  dg.fillStyle = pGrad;
  dg.fillRect(0, y0, 1024, y1 - y0);

  // 曲线木纤维（非机械水平条纹）
  const waveFreq = 0.004 + deskRand() * 0.004;
  const wavePhase = deskRand() * Math.PI * 2;
  for (let i = 0; i < 42; i++) {
    const fy = y0 + 4 + deskRand() * (y1 - y0 - 8);
    const amp = 1.6 + deskRand() * 3.8;
    const dark = deskRand() > 0.42;
    dg.strokeStyle = dark
      ? `rgba(22, 13, 8, ${(0.12 + deskRand() * 0.16).toFixed(2)})`
      : `rgba(116, 82, 52, ${(0.07 + deskRand() * 0.09).toFixed(2)})`;
    dg.lineWidth = 0.8 + deskRand() * 2.2;
    dg.beginPath();
    for (let x = 0; x <= 1024; x += 32) {
      const yy = fy + Math.sin(x * waveFreq + wavePhase + i * 0.3) * amp;
      if (x === 0) dg.moveTo(x, yy);
      else dg.lineTo(x, yy);
    }
    dg.stroke();
  }

  // 每块板 1 个自然椭圆木结节（同心深色年轮）
  const kx = 120 + deskRand() * 780;
  const ky = y0 + 32 + deskRand() * (plankH - 64);
  const krx = 22 + deskRand() * 26;
  const kry = 7 + deskRand() * 8;
  for (let ring = 4; ring >= 1; ring--) {
    dg.save();
    dg.translate(kx, ky);
    dg.scale(1, kry / krx);
    dg.beginPath();
    dg.arc(0, 0, krx * (ring / 4), 0, Math.PI * 2);
    dg.strokeStyle = `rgba(20, 11, 6, ${(0.24 + (5 - ring) * 0.08).toFixed(2)})`;
    dg.lineWidth = 2.0;
    dg.stroke();
    if (ring === 1) {
      dg.fillStyle = 'rgba(24, 14, 8, 0.55)';
      dg.fill();
    }
    dg.restore();
  }

  // 拼板暗缝 + 微倒角暖光边
  dg.fillStyle = 'rgba(12, 7, 4, 0.62)';
  dg.fillRect(0, y0, 1024, 2);
  dg.fillStyle = 'rgba(130, 96, 62, 0.14)';
  dg.fillRect(0, y0 + 2, 1024, 1.5);
}

// 柔和桌面边缘暗角与微细木孔噪点
const deskVig = dg.createRadialGradient(512, 512, 160, 512, 512, 680);
deskVig.addColorStop(0, 'rgba(255, 224, 178, 0.05)');
deskVig.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
deskVig.addColorStop(1, 'rgba(10, 6, 4, 0.38)');
dg.fillStyle = deskVig;
dg.fillRect(0, 0, 1024, 1024);

const deskTex = new THREE.CanvasTexture(deskCanvas);
deskTex.colorSpace = THREE.SRGBColorSpace;
deskTex.wrapS = deskTex.wrapT = THREE.RepeatWrapping;
deskTex.repeat.set(2.4, 1.8);
deskTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const deskMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(36, 26),
  new THREE.MeshStandardMaterial({
    map: deskTex,
    normalMap: textures.grey_cloth_cover_normal,
    normalScale: new THREE.Vector2(0.16, 0.16),
    roughness: 0.88,
    metalness: 0.04,
  })
);
deskMesh.rotation.x = -Math.PI / 2;
deskMesh.position.y = -0.02;
deskMesh.receiveShadow = true;
scene.add(deskMesh);

// ── 打开状态的灰布旧账本共享书壳、外缘堆叠起毛纸边与微拱双页底座 ────────────────
const openBookShell = new THREE.Group();
const coverClothMat = paperMaterial({
  color: '#dad6ce',
  map: textures.grey_cloth_cover_albedo,
  normalMap: textures.grey_cloth_cover_normal,
  normalScale: 0.48,
});
const pageStackMat = paperMaterial({
  color: '#f2eadc',
  map: textures.ledger_page_cream_albedo,
  normalMap: textures.ledger_page_cream_normal,
  normalScale: 0.32,
});

// 书桌手工亚麻压边桌垫（沉稳暖褐麻布，柔和界定立体书陈列区）
function makeLinenDeskMatTex() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#33251c';
  g.fillRect(0, 0, 512, 384);
  // 细密手工亚麻经纬织纹
  for (let y = 0; y < 384; y += 3) {
    g.fillStyle = y % 6 === 0 ? 'rgba(218, 194, 158, 0.032)' : 'rgba(12, 7, 4, 0.048)';
    g.fillRect(0, y, 512, 1.5);
  }
  for (let x = 0; x < 512; x += 3) {
    g.fillStyle = x % 6 === 0 ? 'rgba(218, 194, 158, 0.026)' : 'rgba(12, 7, 4, 0.036)';
    g.fillRect(x, 0, 1.5, 384);
  }
  // 内缩双道手缝压边明线
  g.strokeStyle = 'rgba(196, 166, 126, 0.24)';
  g.lineWidth = 1.6;
  g.setLineDash([7, 5]);
  g.strokeRect(14, 14, 484, 356);
  g.setLineDash([]);
  g.strokeStyle = 'rgba(14, 8, 5, 0.42)';
  g.lineWidth = 3;
  g.strokeRect(3, 3, 506, 378);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const linenDeskMat = new THREE.Mesh(
  new THREE.BoxGeometry(BOOK_HALF_W * 2 + 2.55, 0.024, BOOK_H + 1.85),
  new THREE.MeshStandardMaterial({
    map: makeLinenDeskMatTex(),
    normalMap: textures.grey_cloth_cover_normal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.95,
    metalness: 0.0,
  })
);
linenDeskMat.position.set(0, 0.002, 0.06);
linenDeskMat.receiveShadow = true;
openBookShell.add(linenDeskMat);

// 外封硬灰布衬底与厚页芯
const backBoard = new THREE.Mesh(new THREE.BoxGeometry(BOOK_HALF_W * 2 + 0.56, 0.14, BOOK_H + 0.48), coverClothMat);
backBoard.position.y = 0.082;
backBoard.castShadow = true;
backBoard.receiveShadow = true;
openBookShell.add(backBoard);

const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(BOOK_HALF_W * 2 + 0.08, 0.30, BOOK_H + 0.06), pageStackMat);
pageBlock.position.y = 0.285;
pageBlock.castShadow = true;
pageBlock.receiveShadow = true;
openBookShell.add(pageBlock);

// 外缘 7 层错位起毛堆叠纸边（暖象牙/旧棉纸交替，呈现厚重手工锁线书质感）
const deckleColors = ['#efe6d2', '#ddd2bc', '#ece2ce', '#d5cab4', '#f2ead8', '#dfd4be', '#f0e7d4'];
for (let i = 0; i < 7; i++) {
  const mat = paperMaterial({
    color: deckleColors[i],
    normalMap: textures.ledger_page_cream_normal,
    normalScale: 0.30,
  });
  const shrink = i * 0.040;
  const sheet = new THREE.Mesh(
    new THREE.BoxGeometry(BOOK_HALF_W * 2 + 0.32 - shrink, 0.028, BOOK_H + 0.26 - shrink * 0.85),
    mat
  );
  sheet.position.set(
    ((i % 2) ? 1 : -1) * 0.016,
    0.160 + i * 0.041,
    0.02 + (i % 3 - 1) * 0.012
  );
  sheet.rotation.y = (i % 2 === 0 ? 1 : -1) * (0.003 + (i % 3) * 0.0018);
  sheet.castShadow = true;
  sheet.receiveShadow = true;
  openBookShell.add(sheet);
}

// 微拱曲面书页几何生成器（保留完美 0..1 UV，按 samplePageArchY(worldX) 柔和拱起）
function buildArchedPageGeo(offsetX) {
  const geo = new THREE.PlaneGeometry(BOOK_HALF_W, BOOK_H, 24, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const worldX = offsetX + lx;
    pos.setZ(i, samplePageArchY(worldX));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// 左页与右页动态叠字承载微拱曲面
const leftPageMat = new THREE.MeshStandardMaterial({
  roughness: 0.95, metalness: 0, normalMap: textures.ledger_page_cream_normal, normalScale: new THREE.Vector2(0.25, 0.25),
});
const rightPageMat = new THREE.MeshStandardMaterial({
  roughness: 0.95, metalness: 0, normalMap: textures.ledger_page_cream_normal, normalScale: new THREE.Vector2(0.25, 0.25),
});
const leftPageMesh = new THREE.Mesh(buildArchedPageGeo(-BOOK_HALF_W / 2), leftPageMat);
leftPageMesh.rotation.x = -Math.PI / 2;
leftPageMesh.position.set(-BOOK_HALF_W / 2, 0.448, 0);
leftPageMesh.receiveShadow = true;
openBookShell.add(leftPageMesh);

const rightPageMesh = new THREE.Mesh(buildArchedPageGeo(BOOK_HALF_W / 2), rightPageMat);
rightPageMesh.rotation.x = -Math.PI / 2;
rightPageMesh.position.set(BOOK_HALF_W / 2, 0.448, 0);
rightPageMesh.receiveShadow = true;
openBookShell.add(rightPageMesh);

// 中缝书沟柔和渐变立体阴影带（强化厚精装书脊折沟的真实空间纵深）
function makeGutterShadowMesh() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.00, 'rgba(38, 24, 14, 0.0)');
  grad.addColorStop(0.24, 'rgba(42, 26, 15, 0.14)');
  grad.addColorStop(0.42, 'rgba(34, 20, 11, 0.36)');
  grad.addColorStop(0.50, 'rgba(24, 14, 8, 0.56)');
  grad.addColorStop(0.58, 'rgba(34, 20, 11, 0.34)');
  grad.addColorStop(0.76, 'rgba(42, 26, 15, 0.12)');
  grad.addColorStop(1.00, 'rgba(38, 24, 14, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 32);
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(1.72, BOOK_H, 16, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    pos.setZ(i, samplePageArchY(lx) + 0.006);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.450, 0);
  m.renderOrder = 1;
  return m;
}
openBookShell.add(makeGutterShadowMesh());

// 中缝红线装订针脚与小针孔凹影
const spineThreadMat = paperMaterial({ color: '#8a2931' });
const pinHoleMat = new THREE.MeshBasicMaterial({ color: '#2b1b12' });
for (let i = -2; i <= 2; i++) {
  const sz = i * 1.12;
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.022, 0.46), spineThreadMat);
  st.position.set(0, 0.456, sz);
  st.castShadow = true;
  const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 8), pinHoleMat);
  h1.position.set(0, 0.453, sz - 0.24);
  const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 8), pinHoleMat);
  h2.position.set(0, 0.453, sz + 0.24);
  openBookShell.add(st, h1, h2);
}

// 柔性双面书脊卷曲翻页活页（28×8 高细分双面真页纹理 + 动态折痕明暗）
const LEAF_SEG_X = 28;
const LEAF_SEG_Z = 8;
function buildFlexibleLeafGeometry(isBack = false) {
  const cols = LEAF_SEG_X + 1;
  const rows = LEAF_SEG_Z + 1;
  const vCount = cols * rows;
  const positions = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices = [];
  for (let iz = 0; iz < rows; iz++) {
    const v = iz / LEAF_SEG_Z;
    const zLocal = (v - 0.5) * BOOK_H;
    for (let ix = 0; ix < cols; ix++) {
      const s = ix / LEAF_SEG_X;
      const idx = iz * cols + ix;
      positions[idx * 3] = s * BOOK_HALF_W;
      positions[idx * 3 + 1] = samplePageArchY(s * BOOK_HALF_W);
      positions[idx * 3 + 2] = zLocal;
      colors[idx * 3] = colors[idx * 3 + 1] = colors[idx * 3 + 2] = 1.0;
      uvs[idx * 2] = isBack ? (1 - s) : s;
      uvs[idx * 2 + 1] = 1 - v;
    }
  }
  for (let iz = 0; iz < LEAF_SEG_Z; iz++) {
    for (let ix = 0; ix < LEAF_SEG_X; ix++) {
      const a = iz * cols + ix;
      const b = (iz + 1) * cols + ix;
      const c = (iz + 1) * cols + (ix + 1);
      const d = iz * cols + (ix + 1);
      if (!isBack) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, c, b, a, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const turnLeafPivot = new THREE.Group();
turnLeafPivot.position.set(0, 0.464, 0);
const turnLeafFrontGeo = buildFlexibleLeafGeometry(false);
const turnLeafBackGeo = buildFlexibleLeafGeometry(true);
const turnLeafFrontMat = new THREE.MeshStandardMaterial({
  color: '#ffffff',
  vertexColors: true,
  roughness: 0.93,
  metalness: 0,
  normalMap: textures.ledger_page_cream_normal,
  normalScale: new THREE.Vector2(0.24, 0.24),
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
const turnLeafBackMat = new THREE.MeshStandardMaterial({
  color: '#ffffff',
  vertexColors: true,
  roughness: 0.93,
  metalness: 0,
  normalMap: textures.ledger_page_cream_normal,
  normalScale: new THREE.Vector2(0.24, 0.24),
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});
const turnLeafFrontMesh = new THREE.Mesh(turnLeafFrontGeo, turnLeafFrontMat);
turnLeafFrontMesh.castShadow = true;
turnLeafFrontMesh.receiveShadow = true;
const turnLeafBackMesh = new THREE.Mesh(turnLeafBackGeo, turnLeafBackMat);
turnLeafBackMesh.castShadow = true;
turnLeafBackMesh.receiveShadow = true;
turnLeafPivot.add(turnLeafFrontMesh, turnLeafBackMesh);
turnLeafPivot.visible = false;
openBookShell.add(turnLeafPivot);

function updateFlexibleTurnLeaf(p, bendStrength = 1.0, turnDir = 1) {
  const clampedP = THREE.MathUtils.clamp(p, 0, 1);
  const midBell = Math.sin(clampedP * Math.PI);
  const baseTheta = clampedP * Math.PI;
  const cols = LEAF_SEG_X + 1;
  const rows = LEAF_SEG_Z + 1;
  const fPos = turnLeafFrontGeo.attributes.position;
  const bPos = turnLeafBackGeo.attributes.position;
  const fCol = turnLeafFrontGeo.attributes.color;
  const bCol = turnLeafBackGeo.attributes.color;

  for (let iz = 0; iz < rows; iz++) {
    const v = iz / LEAF_SEG_Z;
    const zLocal = (v - 0.5) * BOOK_H;
    // 书页下角（靠近拇指翻页处）略微超前卷起，形成自然对角线翻卷
    const cornerLead = 0.28 * midBell * (0.5 + 0.5 * (zLocal / (BOOK_H * 0.5))) * bendStrength;
    for (let ix = 0; ix < cols; ix++) {
      const s = ix / LEAF_SEG_X;
      const idx = iz * cols + ix;
      const sinS = Math.sin(s * Math.PI);
      // 保持纸张卷曲时的弧长观感，避免中段过度拉长
      const r = s * BOOK_HALF_W * (1 - 0.14 * midBell * sinS * bendStrength);
      // 增强外缘翻角滞后弯曲（s^2 + s^3）并按翻页方向对称
      const lag = (s * s * 0.92 + s * s * s * 0.24) * midBell * bendStrength;
      const rawTheta = baseTheta - turnDir * lag + turnDir * cornerLead * s;
      const theta = THREE.MathUtils.clamp(rawTheta, 0, Math.PI);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const arch = samplePageArchY(cosT * r) * (1 - midBell * 0.62);
      // 明显的中段拱起与法向滚卷弧度
      const billowY = sinS * midBell * 0.52 * bendStrength;
      const rollN = sinS * midBell * 0.34 * bendStrength;
      const nx = -sinT;
      const ny = cosT;
      const px = cosT * r + nx * turnDir * rollN;
      const py = sinT * r + arch + billowY + Math.abs(ny) * rollN * 0.45;
      const thickHalf = 0.0045;

      fPos.setXYZ(idx, px + nx * thickHalf, py + ny * thickHalf, zLocal);
      bPos.setXYZ(idx, px - nx * thickHalf, py - ny * thickHalf, zLocal);

      // 动态书脊折痕明暗：翻页中段书脊暗影加深 + 卷曲峰部暖纸微亮
      const creaseShade = 1.0 - (1.0 - Math.min(1, s * 2.8)) * 0.25 * midBell;
      const crestGlow = 1.0 + sinS * 0.08 * midBell;
      const shade = THREE.MathUtils.clamp(creaseShade * crestGlow, 0.68, 1.08);
      fCol.setXYZ(idx, shade, shade * 0.99, shade * 0.97);
      bCol.setXYZ(idx, shade, shade * 0.99, shade * 0.97);
    }
  }
  fPos.needsUpdate = true;
  bPos.needsUpdate = true;
  fCol.needsUpdate = true;
  bCol.needsUpdate = true;
  turnLeafFrontGeo.computeVertexNormals();
  turnLeafBackGeo.computeVertexNormals();
}

// 未解锁页红线扯回示意线
const pullBackThread = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.045), spineThreadMat);
pullBackThread.position.set(0.35, 0.58, 0.85);
pullBackThread.visible = false;
openBookShell.add(pullBackThread);

// 各开页 3D 纸艺立片挂载容器（精确落在纸面基线 y = 0.45）
const spreadMount = new THREE.Group();
spreadMount.position.y = 0.45;
openBookShell.add(spreadMount);
scene.add(openBookShell);

// ── 懒加载手绘透明切图库（ready=false 时静默回退程序化卡纸，0 报错）──────────────
const cutouts = await loadLedgerCutouts();

// ── 书桌四角微虚化氛围造景（复古拉丝铜灯 / 挂霜松枝剪刀与木纹线轴 / 右上烫金深蓝原书一角）───
function makeSoftContactShadow(radius = 1.4, opacity = 0.42) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, `rgba(10, 6, 4, ${opacity})`);
  grad.addColorStop(0.55, `rgba(14, 8, 5, ${(opacity * 0.45).toFixed(2)})`);
  grad.addColorStop(1, 'rgba(14, 8, 5, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  return m;
}

function makeBrushedBrassTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#5a4024');
  grad.addColorStop(0.5, '#8a663b');
  grad.addColorStop(1, '#4c351e');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = y % 4 === 0 ? 'rgba(255, 226, 174, 0.08)' : 'rgba(24, 14, 6, 0.08)';
    g.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const deskPropsGroup = new THREE.Group();
// 左上角 (-6.95, 0, -3.55)：车削复古青铜书桌马灯 + 磨砂暖乳白玻璃罩 + 金属护栏提环 + 温润灯芯光池
const lampGroup = new THREE.Group();
lampGroup.position.set(-6.95, 0.0, -3.55);
const brassMat = new THREE.MeshStandardMaterial({
  map: makeBrushedBrassTex(),
  color: '#b89464',
  roughness: 0.46,
  metalness: 0.62,
});
const darkBronzeMat = new THREE.MeshStandardMaterial({
  color: '#3a291b',
  roughness: 0.58,
  metalness: 0.50,
});
// 车削优雅灯座（告别粗笨圆台拼接）
const basePts = [
  new THREE.Vector2(0.00, 0.00), new THREE.Vector2(0.76, 0.00), new THREE.Vector2(0.74, 0.08),
  new THREE.Vector2(0.62, 0.14), new THREE.Vector2(0.58, 0.26), new THREE.Vector2(0.46, 0.34),
  new THREE.Vector2(0.32, 0.46), new THREE.Vector2(0.44, 0.56), new THREE.Vector2(0.48, 0.64),
  new THREE.Vector2(0.38, 0.68),
];
const lampBase = new THREE.Mesh(new THREE.LatheGeometry(basePts, 28), brassMat);
lampBase.castShadow = true;
lampBase.receiveShadow = true;
// 柔和灯腹玻璃罩（优雅灯笼弧线）
const glassPts = [
  new THREE.Vector2(0.34, 0.66), new THREE.Vector2(0.45, 0.88), new THREE.Vector2(0.46, 1.16),
  new THREE.Vector2(0.37, 1.44), new THREE.Vector2(0.28, 1.56),
];
const lampGlass = new THREE.Mesh(
  new THREE.LatheGeometry(glassPts, 28),
  new THREE.MeshStandardMaterial({
    color: '#ffe6b8',
    emissive: '#ffbe64',
    emissiveIntensity: 0.92,
    roughness: 0.34,
    metalness: 0.02,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  })
);
const lampCore = new THREE.Mesh(
  new THREE.SphereGeometry(0.11, 12, 12),
  new THREE.MeshBasicMaterial({ color: '#fff6dc' })
);
lampCore.position.y = 1.06;
// 车削铜顶烟囱帽
const capPts = [
  new THREE.Vector2(0.62, 1.50), new THREE.Vector2(0.46, 1.58), new THREE.Vector2(0.32, 1.70),
  new THREE.Vector2(0.20, 1.84), new THREE.Vector2(0.18, 1.96), new THREE.Vector2(0.06, 2.02),
  new THREE.Vector2(0.00, 2.02),
];
const lampCap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 28), brassMat);
lampCap.castShadow = true;
// 4 根纤细铜护栏丝 + 顶部挂环
for (let k = 0; k < 4; k++) {
  const a = (k / 4) * Math.PI * 2 + 0.4;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.90, 6), darkBronzeMat);
  rod.position.set(Math.cos(a) * 0.48, 1.09, Math.sin(a) * 0.48);
  lampGroup.add(rod);
}
const lampHandle = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.018, 8, 20), darkBronzeMat);
lampHandle.position.set(0, 2.06, 0);
lampHandle.rotation.y = 0.4;
const lampShadow = makeSoftContactShadow(1.35, 0.52);
const deskLampHalo = makeSoftGlowHalo(3.8, 0xffcf7e, 0.48);
deskLampHalo.position.set(0.15, 1.15, 0.20);
const deskLampDecal = makeGroundWarmDecal(7.2, 0xffc066, 0.25);
deskLampDecal.position.set(1.65, 0.03, 1.45);
const deskLampLight = new THREE.PointLight('#ffc068', 1.48, 11.2, 1.65);
deskLampLight.position.set(0.35, 1.65, 0.45);
lampGroup.add(lampShadow, lampBase, lampGlass, lampCore, lampCap, lampHandle, deskLampHalo, deskLampDecal, deskLampLight);
deskPropsGroup.add(lampGroup);

// 桌面贴片工具（使用 env_desk_props_sprig 挂霜松枝松果 + 旧黄铜剪刀）
const deskSprigImg = cutouts.get('env_desk_props_sprig');
function makeDeskSprigPlane({ width = 2.35, flipX = false } = {}) {
  if (!deskSprigImg) return null;
  const aspect = cutouts.getAspect('env_desk_props_sprig') || 1.03;
  const geo = new THREE.PlaneGeometry(width, width / aspect);
  if (flipX) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    uv.needsUpdate = true;
  }
  const tex = new THREE.Texture(deskSprigImg);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: tex, transparent: true, alphaTest: 0.18, roughness: 0.92, metalness: 0, side: THREE.DoubleSide,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

// 左下角 (-6.9, 0.05, 2.3)：松枝剪刀 + 一卷酒红缝线轴
const sprigBL = makeDeskSprigPlane({ width: 2.35, flipX: false });
if (sprigBL) {
  sprigBL.position.set(-6.9, 0.04, 2.3);
  sprigBL.rotation.z = 0.22;
  deskPropsGroup.add(sprigBL);
}
const spoolGroup = new THREE.Group();
spoolGroup.position.set(-5.85, 0.0, 3.05);
const spoolWoodMat = new THREE.MeshStandardMaterial({
  map: deskTex,
  color: '#c4986a',
  roughness: 0.78,
  metalness: 0.02,
});
const spoolThreadMat = new THREE.MeshStandardMaterial({
  color: '#8f2d36',
  normalMap: textures.grey_cloth_cover_normal,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughness: 0.90,
  metalness: 0,
});
const spoolThread = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.36, 18), spoolThreadMat);
spoolThread.position.y = 0.22;
spoolThread.castShadow = true;
const spoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 18), spoolWoodMat);
spoolTop.position.y = 0.42;
spoolTop.castShadow = true;
const spoolBot = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 18), spoolWoodMat);
spoolBot.position.y = 0.03;
const spoolShadow = makeSoftContactShadow(0.52, 0.44);
spoolGroup.add(spoolShadow, spoolThread, spoolTop, spoolBot);
deskPropsGroup.add(spoolGroup);

// 右上角 (7.55, 0.0, -3.35)：精装深靛布面烫金《圣诞书》一角（带立体弧脊、烫金花框、象牙页边与酒红丝带书签）
const blueCornerBook = new THREE.Group();
blueCornerBook.position.set(7.55, 0.0, -3.35);
blueCornerBook.rotation.y = -0.34;
function makeGoldFoilCoverTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 320);
  grad.addColorStop(0, '#223856');
  grad.addColorStop(0.55, '#1b2e47');
  grad.addColorStop(1, '#142338');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 320);
  // 细麻布纹
  for (let y = 0; y < 320; y += 3) {
    g.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    g.fillRect(0, y, 256, 1.5);
  }
  // 烫金双线画框与四角星饰
  g.strokeStyle = '#cda660';
  g.lineWidth = 2.4;
  g.strokeRect(20, 20, 216, 280);
  g.strokeStyle = 'rgba(218, 182, 114, 0.52)';
  g.lineWidth = 1.1;
  g.strokeRect(28, 28, 200, 264);
  // 中央烫金星芒与压花
  g.strokeStyle = '#d6b06b';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(128, 148, 34, 0, Math.PI * 2);
  g.stroke();
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    const len = a % 2 === 0 ? 24 : 13;
    g.beginPath();
    g.moveTo(128, 148);
    g.lineTo(128 + Math.cos(rad) * len, 148 + Math.sin(rad) * len);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const blueCoverMat = new THREE.MeshStandardMaterial({
  map: makeGoldFoilCoverTex(),
  normalMap: textures.grey_cloth_cover_normal,
  normalScale: new THREE.Vector2(0.45, 0.45),
  roughness: 0.76,
  metalness: 0.14,
});
const blueSpineMat = new THREE.MeshStandardMaterial({
  color: '#1b2e47',
  normalMap: textures.grey_cloth_cover_normal,
  normalScale: new THREE.Vector2(0.50, 0.50),
  roughness: 0.82,
  metalness: 0.08,
});
const bBot = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.08, 3.85), blueSpineMat);
bBot.position.y = 0.04;
bBot.castShadow = true;
const bPages = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.34, 3.66), pageStackMat);
bPages.position.set(0.06, 0.24, 0);
const bTop = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.08, 3.85), blueCoverMat);
bTop.position.y = 0.44;
bTop.castShadow = true;
bTop.receiveShadow = true;
const bSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.85, 16, 1, false, Math.PI * 0.5, Math.PI), blueSpineMat);
bSpine.rotation.x = Math.PI / 2;
bSpine.position.set(-1.58, 0.24, 0);
bSpine.castShadow = true;
// 书脊烫金五道压筋
const goldBandMat = new THREE.MeshStandardMaterial({ color: '#cfa65c', roughness: 0.34, metalness: 0.68 });
for (const rz of [-1.42, -0.72, 0.0, 0.72, 1.42]) {
  const rib = new THREE.Mesh(new THREE.TorusGeometry(0.244, 0.016, 6, 16, Math.PI), goldBandMat);
  rib.rotation.y = Math.PI * 0.5;
  rib.position.set(-1.58, 0.24, rz);
  blueCornerBook.add(rib);
}
// 垂出的酒红丝带书签
const bRib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 1.05), new THREE.MeshStandardMaterial({ color: '#7d2027', roughness: 0.72 }));
bRib.position.set(-0.35, 0.03, 2.25);
bRib.rotation.y = 0.22;
const blueBookShadow = makeSoftContactShadow(2.65, 0.50);
blueBookShadow.scale.set(1.0, 1.18, 1.0);
blueCornerBook.add(blueBookShadow, bBot, bPages, bTop, bSpine, bRib);
deskPropsGroup.add(blueCornerBook);

const sprigTR = makeDeskSprigPlane({ width: 2.05, flipX: true });
if (sprigTR) {
  sprigTR.position.set(6.8, 0.04, -1.25);
  sprigTR.rotation.z = -0.38;
  deskPropsGroup.add(sprigTR);
}
openBookShell.add(deskPropsGroup);

// ── 纸艺空气生命系统（外景雪页 24 片白纸屑雪花 + 暖室/封底 22 粒暖金微尘）──────────
const snowFlakeGroup = new THREE.Group();
const snowFlakeMat = paperMaterial({ color: '#f4efe6', side: THREE.DoubleSide });
const snowFlakes = [];
for (let i = 0; i < 24; i++) {
  const s = 0.075 + (i % 4) * 0.022;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.82), snowFlakeMat);
  const fx = -4.8 + (i / 23) * 9.6 + (Math.sin(i * 7.3) * 0.35);
  const fy = 0.55 + ((i * 0.37) % 3.2);
  const fz = -2.15 + ((i * 0.61) % 3.15); // 避开最前底边写字区
  m.position.set(fx, fy, fz);
  m.rotation.set(i * 0.6, i * 1.1, i * 0.4);
  snowFlakeGroup.add(m);
  snowFlakes.push({
    m,
    baseX: fx,
    speedY: 0.22 + (i % 5) * 0.045,
    swayAmp: 0.14 + (i % 3) * 0.05,
    swayFreq: 0.65 + (i % 4) * 0.18,
    phase: i * 1.37,
  });
}
snowFlakeGroup.visible = false;
spreadMount.add(snowFlakeGroup);

const dustCount = 22;
const warmDustGeo = new THREE.BufferGeometry();
const warmDustPos = new Float32Array(dustCount * 3);
const warmDustSeeds = [];
for (let i = 0; i < dustCount; i++) {
  const dx = -4.4 + ((i * 1.93) % 8.8);
  const dy = 0.85 + ((i * 0.71) % 2.4);
  const dz = -1.9 + ((i * 1.17) % 3.3);
  warmDustPos[i * 3] = dx;
  warmDustPos[i * 3 + 1] = dy;
  warmDustPos[i * 3 + 2] = dz;
  warmDustSeeds.push({ baseY: dy, phase: i * 1.13, vx: 0.03 + (i % 3) * 0.015 });
}
warmDustGeo.setAttribute('position', new THREE.BufferAttribute(warmDustPos, 3));
const warmDustPoints = new THREE.Points(
  warmDustGeo,
  new THREE.PointsMaterial({
    map: getGlowTexture(),
    color: '#ffe09c',
    size: 0.19,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
warmDustPoints.visible = false;
scene.add(warmDustPoints);

// ── 构建全部 8 个面（封面 + 序页 + 第 1–5 开页 + 封底）与动态叠字对 ────────────
const pageDefsByIndex = new Map(LEDGER_PAGES.map((p) => [p.index, p]));
const maxAnisotropy = Math.min(16, Math.max(4, renderer.capabilities.getMaxAnisotropy?.() || 8));
const typographies = new Map();
for (const p of LEDGER_PAGES) {
  if (p.index >= 0 && p.index <= 5) {
    typographies.set(p.index, createSpreadTypographyPair(p, { cutouts, maxAnisotropy }));
  }
}

let currentIndex = -1; // -1=封面, 0=序页, 1..5=第一..五开页, 6=封底
let currentWasSeen = false;
let coverEnterTime = 0;
let coverIdleSpoken = false;
let clickAssistCount = 0;
let accompanyTimer = null;
let accompanyRemain = 20;

const pageScenes = new Map();

pageScenes.set(-1, buildCoverScene({ textures }));

pageScenes.set(0, buildPrologueSpread({
  paper, textures, cutouts,
  callbacks: {
    onComplete() {
      store.markMechanismDone(0);
      if (!currentWasSeen) showLine(pageDefsByIndex.get(0).lines.afterHardStop);
      refreshTurnButtons();
    },
    onHardPull(count) {
      audio.playThreadTaut(1.2);
      store.sendReaction('hard_pull', 0);
      if (!currentWasSeen && count === 1) {
        showLine(pageDefsByIndex.get(0).lines.pullAgain);
      }
    },
  },
}));

pageScenes.set(1, buildSpread1Sample({
  paper, textures, cutouts,
  callbacks: {
    onComplete() {
      store.markMechanismDone(1);
      audio.playSlotClick();
      typographies.get(1).render({ inkDeepened: true, mechanismDone: true });
      if (!currentWasSeen) showLine(pageDefsByIndex.get(1).lines.figureSlidIn);
      refreshTurnButtons();
      renderMechDock();
    },
    onTryPullOut() {
      audio.playThreadTaut(1.35);
      store.sendReaction('pull_out_doll', 1);
      if (!currentWasSeen) {
        const l = pageDefsByIndex.get(1).lines.tryPullOut;
        setTimeout(() => showLine(l), (l.delaySec || 2.0) * 1000);
      }
    },
  },
}));

pageScenes.set(2, buildSpread2Curtain({
  paper, textures, cutouts,
  callbacks: {
    onWeddingOverlap() {
      if (!currentWasSeen) showLine(pageDefsByIndex.get(2).lines.weddingOverlap);
    },
    onFullyOpen() {
      store.markMechanismDone(2);
      audio.playSlotClick();
      if (!currentWasSeen) showLine(pageDefsByIndex.get(2).lines.fullyOpen);
      refreshTurnButtons();
    },
  },
}));

pageScenes.set(3, buildSpread3Lantern({
  paper, textures, cutouts,
  callbacks: {
    onDropStart() { audio.playPaperFlutter(3); },
    onDropped(failCount) {
      store.incLanternFail();
      audio.playPaperFlutter(failCount === 1 ? 6 : 2);
      if (!currentWasSeen && failCount === 2) {
        showLine(pageDefsByIndex.get(3).lines.secondDrop);
      }
      renderMechDock();
    },
    onThirdStop() {
      store.markMechanismDone(3);
      audio.playThreadTaut(0.8);
      store.sendReaction('lantern_drop_3', 3);
      if (!currentWasSeen) showLine(pageDefsByIndex.get(3).lines.thirdDragOrTimeout);
      refreshTurnButtons();
      renderMechDock();
    },
    onTimeoutStop() {
      store.markMechanismDone(3);
      if (!currentWasSeen) showLine(pageDefsByIndex.get(3).lines.thirdDragOrTimeout);
      refreshTurnButtons();
      renderMechDock();
    },
  },
}));

pageScenes.set(4, buildSpread4Unopened({
  paper, textures, cutouts,
  callbacks: {
    onTypographySync(opts) {
      typographies.get(4).render(opts);
    },
    onLineRevealed(lineIdx, allDone) {
      store.setPage4LineRevealed(lineIdx);
      audio.playSlotClick();
      if (!currentWasSeen && lineIdx === 1) {
        showLine(pageDefsByIndex.get(4).lines.secondHiddenLine);
      }
      if (allDone) {
        store.markMechanismDone(4);
        store.sendReaction('page4_truth_revealed', 4);
        if (page4IdleTimer) { clearTimeout(page4IdleTimer); page4IdleTimer = null; }
        postAudioCue('page4_truth_silence');
        targetExposure = 1.04; // 三行全显现后恢复正常曝光
        if (!currentWasSeen) showLine(pageDefsByIndex.get(4).lines.thirdHiddenLine);
        refreshTurnButtons();
        renderMechDock();
      }
    },
    onTeddyLit() {
      store.setPage4TeddyLit();
      audio.playPaperFlutter(2);
    },
  },
}));

pageScenes.set(5, buildSpread5LastLine({ paper, textures, cutouts }));

pageScenes.set(6, buildBackCoverScene({
  textures,
  noteLines: pageDefsByIndex.get(6).closeEndingNoteLines,
}));

// 把封面/封底挂在 scene（合书/半合独立展示），开页 0..5 挂在 spreadMount
for (const [idx, obj] of pageScenes.entries()) {
  obj.root.visible = false;
  if (idx === -1 || idx === 6) scene.add(obj.root);
  else spreadMount.add(obj.root);
}

// ── 光影曝光切换（每页按场景提示词与 measure.py 定标切换氛围）────────────────────
let targetExposure = 1.06;
function applyPageLighting(idx) {
  const st = store.get();
  if (idx === 4 && !st.book_mechanism_done[4]) {
    // 第四开页未揭晓前曝光低一档
    targetExposure = 0.64;
    keyLight.intensity = 1.52;
    frontalFill.intensity = 0.36;
    keyLight.position.set(-10.4, 9.6, 6.8);
    coldFill.intensity = 0.62;
    coldFill.color.set('#6888b4');
  } else if (idx === 5) {
    // 第五开页暖灯占主导，冷蓝只剩极光
    targetExposure = 1.12;
    keyLight.intensity = 3.35;
    frontalFill.intensity = 0.92;
    keyLight.position.set(-9.2, 9.8, 6.8);
    coldFill.intensity = 0.58;
    coldFill.color.set('#7a94bc');
  } else if (idx === 6) {
    // 封底：右侧窗台暖晨光斜进山谷书缝
    targetExposure = 1.14;
    keyLight.intensity = 3.55;
    frontalFill.intensity = 0.96;
    keyLight.color.set('#ffd492');
    keyLight.position.set(11.4, 6.8, 5.4);
    coldFill.intensity = 0.88;
    coldFill.color.set('#dfc9ae');
  } else {
    targetExposure = 1.08;
    keyLight.intensity = 3.05;
    frontalFill.intensity = 0.82;
    keyLight.color.set('#ffd096');
    keyLight.position.set(-10.4, 9.6, 6.8);
    coldFill.intensity = 1.08;
    coldFill.color.set('#94bce8');
  }
}

// ── 翻页动画（正常翻页 / 第 4 页 ×1.6 阻力 / 未解锁线缝扯回）─────────────────────
let turnAnim = null;

const STITCHED_HINTS = {
  1: '线还缝着——先回山谷生火、烤棉花糖或放盏河灯，今年再翻。',
  2: '线还缝着——这一页要等第二年在木屋把她哄回来才解开。',
  3: '线还缝着——这一页要等第三年去桥上走一遭、收到回信才解开。',
  4: '线还缝着——这一页要等第四年陪泰迪补上音乐盒最后一个音才解开。',
  5: '最后一页还缝着——等走完五年或照透第四页纸背再翻。',
  6: '合上书或再翻一页之后，才能翻到封底。',
};

function playStitchedPullbackAnim(targetIdx = 1) {
  audio.playStitchedPullback();
  const curTypo = typographies.get(Math.max(0, Math.min(5, currentIndex)));
  turnLeafFrontMat.map = curTypo?.rightTex || null;
  turnLeafBackMat.map = curTypo?.leftTex || null;
  turnLeafFrontMat.needsUpdate = true;
  turnLeafBackMat.needsUpdate = true;
  updateFlexibleTurnLeaf(0, 0.85);
  turnLeafPivot.visible = true;
  pullBackThread.visible = true;
  turnAnim = {
    type: 'pullback',
    t: 0,
    dur: 0.62,
  };
  const hint = STITCHED_HINTS[targetIdx] || '这一页的红线还缝着，先回山谷继续今年的故事吧。';
  showLine({ text: hint, spatial: 'through_paper' }, 4400);
}

function goToPage(nextIdx, { skipAnim = false } = {}) {
  const target = Math.max(-1, Math.min(6, nextIdx));
  if (target === currentIndex && !skipAnim) return;

  // 若上一次翻页动画尚未结束，先立刻收尾落位再开启新翻页，防止底页纹理残留
  if (turnAnim && turnAnim.type !== 'pullback') {
    commitPageSwitch(turnAnim.target);
    turnLeafPivot.visible = false;
    spreadMount.scale.y = 1;
    turnAnim = null;
    if (target === currentIndex && !skipAnim) return;
  }

  // 未解锁页：线缝状态，翻到一半被线扯回，配纸声与页底轻提示（不弹硬提示框）
  if (target > currentIndex && !store.isPageUnlocked(target)) {
    playStitchedPullbackAnim(target);
    return;
  }

  const heavyTurn = target === 4;
  if (!skipAnim && currentIndex >= 0 && currentIndex <= 5 && target >= 0 && target <= 5) {
    const isForward = target > currentIndex;
    const fromTypo = typographies.get(currentIndex);
    const toTypo = typographies.get(target);
    const toAged = target === 4 || target === 5;
    const toNormalMap = toAged ? textures.ledger_page_aged_normal : textures.ledger_page_cream_normal;
    audio.playTurn({ heavy: heavyTurn, seed: 20 + target * 7 });
    if (isForward) {
      // 向后翻（旧页 A -> 新页 B，右向左翻）：
      // u=0：底层左页保持 A 左页，底层右页立即切换为 B 右页；活页正面=A 右页，背面=B 左页
      // u=1：底层左页切换为 B 左页并隐藏活页
      if (fromTypo?.leftTex) {
        leftPageMat.map = fromTypo.leftTex;
        leftPageMat.needsUpdate = true;
      }
      if (toTypo?.rightTex) {
        rightPageMat.map = toTypo.rightTex;
        rightPageMat.normalMap = toNormalMap;
        rightPageMat.needsUpdate = true;
      }
      turnLeafFrontMat.map = fromTypo?.rightTex || null;
      turnLeafBackMat.map = toTypo?.leftTex || null;
      updateFlexibleTurnLeaf(0, heavyTurn ? 0.85 : 1.0, 1);
    } else {
      // 向前翻（旧页 A -> 新页 B，左向右翻）：
      // u=0：底层右页保持 A 右页，底层左页立即切换为 B 左页；活页正面=B 右页，背面=A 左页
      // u=1：底层右页切换为 B 右页并隐藏活页
      if (fromTypo?.rightTex) {
        rightPageMat.map = fromTypo.rightTex;
        rightPageMat.needsUpdate = true;
      }
      if (toTypo?.leftTex) {
        leftPageMat.map = toTypo.leftTex;
        leftPageMat.normalMap = toNormalMap;
        leftPageMat.needsUpdate = true;
      }
      turnLeafFrontMat.map = toTypo?.rightTex || null;
      turnLeafBackMat.map = fromTypo?.leftTex || null;
      updateFlexibleTurnLeaf(1, heavyTurn ? 0.85 : 1.0, -1);
    }
    turnLeafFrontMat.needsUpdate = true;
    turnLeafBackMat.needsUpdate = true;
    turnLeafPivot.visible = true;
    pullBackThread.visible = false;
    turnAnim = {
      type: isForward ? 'forward' : 'backward',
      t: 0,
      dur: heavyTurn ? 0.95 : 0.68,
      bend: heavyTurn ? 0.85 : 1.0,
      switched: false,
      target,
      finalLeftTex: toTypo?.leftTex || null,
      finalRightTex: toTypo?.rightTex || null,
      finalNormalMap: toNormalMap,
    };
    return;
  }
  spreadMount.scale.y = 1;
  commitPageSwitch(target);
}

let page4IdleTimer = null;
function postAudioCue(cue, extra = {}) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'fsv:ledger-audio-cue', cue, ...extra }, '*');
    }
  } catch (_) {}
}

function commitPageSwitch(idx, { keepLeftTex = false, keepRightTex = false } = {}) {
  stopAccompany(false);
  page5TitleFx.cancel();
  page5RootFx.stop();
  clearLine();
  clickAssistCount = 0;
  if (page4IdleTimer) { clearTimeout(page4IdleTimer); page4IdleTimer = null; }
  postAudioCue('page_turn', { pageIdx: idx });

  for (const [k, s] of pageScenes.entries()) s.root.visible = (k === idx);

  const isClosed = idx === -1 || idx === 6;
  openBookShell.visible = !isClosed;
  currentIndex = idx;

  const def = pageDefsByIndex.get(idx);
  pageTagEl.textContent = def ? def.title : '边角账';
  if (readBtn) {
    readBtn.hidden = isClosed;
  }
  if (isClosed && closeReadMode) {
    setCloseReadMode(false);
  } else if (closeReadMode) {
    renderCloseReadCard();
  }

  const st = store.get();
  if (idx >= 0 && idx <= 5) {
    currentWasSeen = store.markSeen(idx);
    const typo = typographies.get(idx);
    const aged = idx === 4 || idx === 5;
    const targetNormal = aged ? textures.ledger_page_aged_normal : textures.ledger_page_cream_normal;
    if (!keepLeftTex) {
      leftPageMat.normalMap = targetNormal;
      leftPageMat.map = typo.leftTex;
      leftPageMat.needsUpdate = true;
    }
    if (!keepRightTex) {
      rightPageMat.normalMap = targetNormal;
      rightPageMat.map = typo.rightTex;
      rightPageMat.needsUpdate = true;
    }
  } else {
    currentWasSeen = !!st.cover_opened_once;
  }

  applyPageLighting(idx);
  audio.setPageAmbient(def?.id || '');

  // 切换对应页面的纸艺空气生命粒子（外景雪页 0/3/5 慢落纸雪花；暖室与封底 1/2/6 浮游暖金微尘）
  snowFlakeGroup.visible = (idx === 0 || idx === 3 || idx === 5);
  warmDustPoints.visible = (idx === 1 || idx === 2 || idx === 6);

  // 调用各页入场状态机与首翻/重翻台词
  if (idx === -1) {
    coverEnterTime = performance.now();
    coverIdleSpoken = false;
    pageScenes.get(-1).onEnter();
    if (!st.cover_opened_once) {
      showLine(def.lines.firstOpenBefore);
    }
  } else if (idx === 0) {
    audio.playPopStagger(4, 0.25);
    pageScenes.get(0).onEnter(currentWasSeen);
    typographies.get(0).render();
  } else if (idx === 1) {
    audio.playPopStagger(2, 0.2);
    const done = st.book_mechanism_done[1];
    pageScenes.get(1).onEnter(currentWasSeen, done);
    typographies.get(1).render({ inkDeepened: done, mechanismDone: done });
    if (!currentWasSeen) showLine(def.lines.enter);
  } else if (idx === 2) {
    audio.playPopStagger(2, 0.2);
    pageScenes.get(2).onEnter(currentWasSeen, st.book_mechanism_done[2]);
    typographies.get(2).render();
    if (!currentWasSeen) showLine(def.lines.enter);
  } else if (idx === 3) {
    audio.playPopStagger(2, 0.22);
    pageScenes.get(3).onEnter(currentWasSeen, st.book_mechanism_done[3], st.lantern_fail);
    typographies.get(3).render();
    // 《边角账》第 3 页桥头灯：橋本由香利《Lost my pieces (Piano Ver.)》低音量截段
    setTimeout(() => { if (currentIndex === 3) postAudioCue('page3_lantern'); }, 820);
  } else if (idx === 4) {
    pageScenes.get(4).onEnter(currentWasSeen, st.page4_revealed_lines, st.page4_teddy_lit);
    // 第 4 页离开第 3 页配乐；若尚未揭示真相，静置 5.5 秒偶发《You and Me》低音量碎片；揭示真相则强保 >=3s 静默
    postAudioCue('leave_special');
    if (!st.book_mechanism_done[4]) {
      page4IdleTimer = setTimeout(() => {
        if (currentIndex === 4 && !store.get().book_mechanism_done[4]) {
          postAudioCue('page4_idle');
        }
      }, 5500);
    } else {
      postAudioCue('page4_truth_silence');
    }
  } else if (idx === 5) {
    postAudioCue('leave_special');
    audio.playPopStagger(4, 0.14);
    pageScenes.get(5).onEnter(st.placed_items, st.signature_done);
    typographies.get(5).render({ rootGrowth: 0, showConditionalFinalLine: st.lina_asked && st.lina_accompanied });
    if (!currentWasSeen) showLine(def.lines.enter);
    page5TitleFx.trigger();
    page5RootFx.start();
  } else if (idx === 6) {
    const showNote = st.ending_choice === 'close' || (store.isDemoAll() && st.ending_choice !== 'turn_page');
    pageScenes.get(6).onEnter(showNote);
  } else {
    postAudioCue('leave_special');
  }

  refreshTurnButtons();
  renderMechDock();
}

function refreshTurnButtons() {
  const st = store.get();
  if (currentIndex === -1) {
    prevBtn.hidden = true;
    nextBtn.hidden = false;
    nextBtn.textContent = '翻开账本 →';
    nextBtn.className = 'ledger-turn-corner is-next is-glow';
    return;
  }
  if (currentIndex === 6) {
    prevBtn.hidden = false;
    prevBtn.textContent = '← 回到第五页';
    nextBtn.hidden = false;
    nextBtn.textContent = '合上离开';
    nextBtn.className = 'ledger-turn-corner is-next is-glow';
    return;
  }
  prevBtn.hidden = false;
  prevBtn.textContent = currentIndex === 0 ? '← 封面' : '← 上一页';

  if (currentIndex === 5) {
    // 第五页通过结局选择去封底或回主山谷（演示模式下也可直翻封底）
    nextBtn.hidden = !(store.isDemoAll() || st.ending_choice);
    nextBtn.textContent = '封底 →';
    nextBtn.className = 'ledger-turn-corner is-next is-glow';
    return;
  }

  const nextIdx = currentIndex + 1;
  const unlocked = store.isPageUnlocked(nextIdx);
  const done = st.book_mechanism_done[currentIndex];
  nextBtn.hidden = false;
  nextBtn.textContent = unlocked ? '下一页 →' : '线缝未解 →';
  nextBtn.className = 'ledger-turn-corner is-next' + (unlocked ? (done ? ' is-glow' : '') : ' is-stitched');
}

// ── 通用机关交互条（拖动 + 点击 3 次兜底 + 手机横屏 >= 44px）──────────────────────
function renderMechDock() {
  mechDock.innerHTML = '';
  const st = store.get();

  if (currentIndex === -1 || currentIndex === 6) {
    mechDock.hidden = true;
    return;
  }
  mechDock.hidden = false;

  if (currentIndex === 0) {
    const pg = pageScenes.get(0);
    mechDock.innerHTML = `<span class="mech-label">页边拉条 · 描红线</span>`;
    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '100';
    slider.value = String(Math.round(pg.getProgress() * 100));
    slider.className = 'mech-slider';
    slider.addEventListener('input', () => {
      const v = Number(slider.value) / 100;
      pg.setProgress(v, { isHardPull: v >= 0.99 });
    });
    slider.addEventListener('change', () => {
      const v = Number(slider.value) / 100;
      if (v > 0.12 && v < 0.88 && !st.book_mechanism_done[0]) {
        // 拖动距离不足：松手回弹并轻提示
        slider.value = '12';
        pg.setProgress(0.12);
        audio.playThreadTaut(0.7);
      } else if (v >= 0.88) {
        slider.value = '100';
        pg.setProgress(1.0, { isHardPull: true });
      }
    });
    const clickBtn = document.createElement('button');
    clickBtn.type = 'button'; clickBtn.className = 'mech-chip is-breath';
    clickBtn.textContent = st.book_mechanism_done[0] ? '再拉一下红线' : '拉动拉条';
    clickBtn.addEventListener('click', () => {
      if (pg.getProgress() >= 0.98) {
        pg.setProgress(1.0, { isHardPull: true });
        return;
      }
      clickAssistCount++;
      const nextP = clickAssistCount === 1 ? 0.52 : 1.0;
      slider.value = String(Math.round(nextP * 100));
      pg.setProgress(nextP, { isHardPull: nextP >= 1 });
      audio.playThreadTaut(0.8);
    });
    mechDock.append(slider, clickBtn);
  } else if (currentIndex === 1) {
    const pg = pageScenes.get(1);
    const done = st.book_mechanism_done[1];
    mechDock.innerHTML = `<span class="mech-label">拉条 · 纸偶入书</span>`;
    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '100';
    slider.value = String(Math.round(pg.getProgress() * 100));
    slider.className = 'mech-slider';
    slider.addEventListener('input', () => {
      const v = Number(slider.value) / 100;
      if (done && v < 0.85) {
        slider.value = '100';
        pg.setProgress(v, { tryingPullOut: true });
      } else {
        pg.setProgress(v);
      }
    });
    slider.addEventListener('change', () => {
      const v = Number(slider.value) / 100;
      if (!done && v > 0.1 && v < 0.88) {
        slider.value = '10';
        pg.setProgress(0.1);
        audio.playThreadTaut(0.7);
      } else if (!done && v >= 0.88) {
        slider.value = '100';
        pg.setProgress(1.0);
      }
    });
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'mech-chip' + (done ? '' : ' is-breath');
    btn.textContent = done ? '试着拉出纸偶' : '拉动滑入样品书';
    btn.addEventListener('click', () => {
      if (done) {
        pg.setProgress(0.2, { tryingPullOut: true });
        return;
      }
      clickAssistCount++;
      const nextP = clickAssistCount === 1 ? 0.5 : 1.0;
      slider.value = String(Math.round(nextP * 100));
      pg.setProgress(nextP);
      audio.playSlotClick();
    });
    mechDock.append(slider, btn);
  } else if (currentIndex === 2) {
    const pg = pageScenes.get(2);
    mechDock.innerHTML = `<span class="mech-label">页边纸转盘 · 拉开窗帘</span>`;
    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '100';
    slider.value = String(Math.round(pg.getProgress() * 100));
    slider.className = 'mech-slider';
    slider.addEventListener('input', () => pg.setProgress(Number(slider.value) / 100));
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'mech-chip is-breath';
    btn.textContent = '转动转盘';
    btn.addEventListener('click', () => {
      clickAssistCount++;
      const cur = pg.getProgress();
      const nextP = cur < 0.45 ? 0.50 : (cur < 0.92 ? 1.0 : 0.0);
      slider.value = String(Math.round(nextP * 100));
      pg.setProgress(nextP);
      audio.playSlotClick();
    });
    mechDock.append(slider, btn);
  } else if (currentIndex === 3) {
    const pg = pageScenes.get(3);
    const done = st.book_mechanism_done[3];
    mechDock.innerHTML = `<span class="mech-label">V 折断桥 · 空钩挂灯</span>`;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'mech-chip' + (done ? '' : ' is-breath');
    btn.textContent = done ? '轻碰小纸灯' : `把小纸灯挂上右钩（已落 ${st.lantern_fail} 次）`;
    btn.addEventListener('click', () => pg.attemptHang());
    const rainBtn = document.createElement('button');
    rainBtn.type = 'button';
    rainBtn.id = 'ledger-p3-rain-btn';
    rainBtn.className = 'mech-chip';
    rainBtn.textContent = '重播桥灯星雪';
    rainBtn.title = '重播桥头垂丝星雪滴落与河面同心圆涟漪（或直接点击夜空）';
    rainBtn.addEventListener('click', () => {
      audio.playPaperFlutter(2);
      pg.triggerSnowGust?.();
    });
    mechDock.append(btn, rainBtn);
  } else if (currentIndex === 4) {
    const pg = pageScenes.get(4);
    const revCount = st.page4_revealed_lines.filter(Boolean).length;
    mechDock.innerHTML = `<span class="mech-label">在纸面上移动提灯照透墨块（${revCount}/3）</span>`;
    const sweepBtn = document.createElement('button');
    sweepBtn.type = 'button'; sweepBtn.className = 'mech-chip is-breath';
    sweepBtn.textContent = '🏮 提灯慢扫纸背';
    sweepBtn.addEventListener('click', () => pg.startAutoSweep());
    mechDock.append(sweepBtn);
  } else if (currentIndex === 5) {
    const def = pageDefsByIndex.get(5);
    const pg = pageScenes.get(5);
    // 5 件记忆袋摆件（摆几件留几件，可取出重摆）
    def.slotItems.forEach((item) => {
      const active = st.placed_items.includes(item.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mech-chip' + (active ? ' is-active' : '');
      b.textContent = `${active ? '✓ ' : '+ '}${item.label}`;
      b.addEventListener('click', () => {
        const added = store.togglePlacedItem(item.id);
        pg.syncPlaced(store.get().placed_items);
        audio.playSlotClick();
        if (added) showLine({ spatial: 'near', text: item.line });
        renderMechDock();
      });
      mechDock.append(b);
    });

    // 树根文字重播按钮（自由模式与剧情模式零门槛直触，点击随时重播树冠与避字树根生长）
    const rootBtn = document.createElement('button');
    rootBtn.type = 'button';
    rootBtn.id = 'ledger-root-replay-btn';
    rootBtn.className = 'mech-chip';
    rootBtn.textContent = '重播树根';
    rootBtn.title = '重播第五页「树上是节、根下是账」树根文字生长';
    rootBtn.addEventListener('click', () => {
      audio.playPaperFlutter(2);
      page5RootFx.replay();
    });
    const starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.id = 'ledger-starburst-btn';
    starBtn.className = 'mech-chip';
    starBtn.textContent = '星芒';
    starBtn.title = '单次绽放淡金星芒与放射星轨（不循环）';
    starBtn.addEventListener('click', () => {
      audio.playPaperFlutter(2);
      ledgerStarburstFx.play();
    });
    mechDock.append(rootBtn, starBtn);

    // 描名字按钮
    const sigBtn = document.createElement('button');
    sigBtn.type = 'button';
    sigBtn.className = 'mech-chip' + (st.signature_done ? ' is-active' : ' is-breath');
    sigBtn.textContent = st.signature_done ? '✓ 已描名字' : '描下名字';
    sigBtn.addEventListener('click', () => openSignaturePad());
    mechDock.append(sigBtn);

    // 描完名字或自由模式（demo=all）均直接显示「合上书」/「再翻一页」（自由模式零门槛可触 Converge 合书汇聚）
    if (st.signature_done || store.isDemoAll()) {
      if (st.signature_done && !st.lina_asked) {
        const askBtn = document.createElement('button');
        askBtn.type = 'button';
        askBtn.className = 'mech-chip is-breath';
        askBtn.textContent = '先问她想不想合上';
        askBtn.addEventListener('click', () => startAskAndAccompany());
        mechDock.append(askBtn);
      }
      const closeBookBtn = document.createElement('button');
      closeBookBtn.type = 'button';
      closeBookBtn.id = 'ledger-close-book-btn';
      closeBookBtn.className = 'mech-chip is-primary';
      closeBookBtn.textContent = '合上书';
      closeBookBtn.addEventListener('click', () => triggerEnding('close'));

      const turnPageBtn = document.createElement('button');
      turnPageBtn.type = 'button';
      turnPageBtn.className = 'mech-chip';
      turnPageBtn.textContent = '再翻一页';
      turnPageBtn.addEventListener('click', () => triggerEnding('turn_page'));

      mechDock.append(closeBookBtn, turnPageBtn);
    }
  }
}

// ── 第五页：描名字画板、先问她与 20 秒静默陪伴、双结局分支 ──────────────────────
let sigDrawing = false;
let sigStrokes = 0;

function openSignaturePad() {
  page5TitleFx.cancel();
  sigOverlay.hidden = false;
  sigStrokes = 0;
  const g = sigCanvas.getContext('2d');
  g.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
  g.strokeStyle = 'rgba(130, 108, 86, 0.28)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(190, 56, 28, 0, Math.PI * 2);
  g.moveTo(126, 168); g.quadraticCurveTo(138, 96, 190, 92); g.quadraticCurveTo(242, 96, 254, 168);
  g.stroke();
}

function getCanvasPt(ev) {
  const r = sigCanvas.getBoundingClientRect();
  return {
    x: (ev.clientX - r.left) * (sigCanvas.width / r.width),
    y: (ev.clientY - r.top) * (sigCanvas.height / r.height),
  };
}
sigCanvas.addEventListener('pointerdown', (e) => {
  sigDrawing = true;
  const g = sigCanvas.getContext('2d');
  const p = getCanvasPt(e);
  g.strokeStyle = '#261e19'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(p.x, p.y);
});
sigCanvas.addEventListener('pointermove', (e) => {
  if (!sigDrawing) return;
  const g = sigCanvas.getContext('2d');
  const p = getCanvasPt(e);
  g.lineTo(p.x, p.y); g.stroke();
  sigStrokes++;
});
window.addEventListener('pointerup', () => { sigDrawing = false; });

function completeSignature() {
  sigOverlay.hidden = true;
  store.setSignatureDone(true);
  pageScenes.get(5).setSigned(true);
  pageScenes.get(5).triggerStarsMoon?.();
  audio.playSlotClick();
  showLine(pageDefsByIndex.get(5).lines.afterSignature);
  renderMechDock();
}
sigAutoBtn.addEventListener('click', completeSignature);
sigConfirmBtn.addEventListener('click', completeSignature);

function startAskAndAccompany() {
  store.setAsked(true);
  showLine(pageDefsByIndex.get(5).lines.enter, 6500);
  accompanyRemain = 20;
  accompanyBanner.hidden = false;
  accompanyText.textContent = `陪她安静待一会儿……（${accompanyRemain} 秒）`;
  if (accompanyTimer) clearInterval(accompanyTimer);
  accompanyTimer = setInterval(() => {
    accompanyRemain--;
    if (accompanyRemain <= 0) {
      stopAccompany(true);
    } else {
      accompanyText.textContent = `陪她安静待一会儿……（${accompanyRemain} 秒）`;
    }
  }, 1000);
  renderMechDock();
}

function stopAccompany(completed) {
  if (accompanyTimer) { clearInterval(accompanyTimer); accompanyTimer = null; }
  accompanyBanner.hidden = true;
  if (completed) {
    store.setAccompanied(true);
    // 条件满足：左页末行墨迹未干浮现「今年，他问我了。」并演绎星月沉河
    typographies.get(5).render({ showConditionalFinalLine: true });
    pageScenes.get(5).triggerStarsMoon?.();
    audio.playSlotClick();
    renderMechDock();
  }
}
accompanySkipBtn.addEventListener('click', () => stopAccompany(false));

let endingChoreoInFlight = false;
function setWordFadeChoreoUiLocked(locked) {
  document.body.classList.toggle('is-word-fade-choreo', !!locked);
  if (readBtn) readBtn.disabled = !!locked;
  if (prevBtn) prevBtn.disabled = !!locked;
  if (nextBtn) nextBtn.disabled = !!locked;
}

function triggerEnding(choice) {
  if (endingChoreoInFlight) return;
  page5TitleFx.cancel();
  stopAccompany(false);

  // 合书结局：先平滑收起细读卡片并还原视角、隐藏下三分之一 HUD 并禁用按钮，同步淡隐星月层，通知主窗口播放顶层「remember → me」
  if (choice === 'close') {
    endingChoreoInFlight = true;
    pageScenes.get(5)?.fadeOutStarsMoon?.();
    if (closeReadMode) setCloseReadMode(false);
    clearLine();
    setWordFadeChoreoUiLocked(true);
    store.markMechanismDone(5);
    const st = store.get();
    const isEmbedded = !!(window.parent && window.parent !== window);
    if (isEmbedded) {
      try {
        window.parent.postMessage({
          type: 'fsv:ledger-word-fade-close',
          lina_asked: !!st.lina_asked,
          lina_accompanied: !!st.lina_accompanied,
          placed_items: Array.isArray(st.placed_items) ? st.placed_items.slice() : [],
        }, '*');
        return;
      } catch (_) {}
    }
    // 独立直开模式兜底（无父窗口）
    store.setEndingChoice('close');
    pageScenes.get(5).playEndingAnimation('close');
    audio.playTurn({ heavy: true, seed: 901 });
    postAudioCue('ending_close');
    setTimeout(() => {
      endingChoreoInFlight = false;
      setWordFadeChoreoUiLocked(false);
      if (currentIndex === 5) commitPageSwitch(6);
    }, 1800);
    return;
  }

  // 「再翻一页」结局：绝不触发 remember → me，保持既有流程
  store.setEndingChoice(choice);
  store.markMechanismDone(5);
  const st = store.get();
  const lines = pageDefsByIndex.get(5).lines;
  const askedAndAccompanied = st.lina_asked && st.lina_accompanied;

  pageScenes.get(5).playEndingAnimation(choice);
  audio.playTurn({ heavy: false, seed: 901 });
  postAudioCue('ending_turn');

  if (askedAndAccompanied) {
    showLine(lines.turnPageAskedAndAccompanied, 6500);
  } else {
    clearLine();
  }
  refreshTurnButtons();
}

// ── 画布指针交互（±1.6° 阻尼视差 / 3D 机关直触 / 封面打开 / 第 4 页提灯扫纸背）──
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const pagePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
const hitPoint = new THREE.Vector3();

const BASE_CAM_X = 0;
const BASE_CAM_Y = 7.6;
const BASE_CAM_Z = 10.7;
const CAM_LOOK = new THREE.Vector3(0, 0.42, 0.15);
let parallaxTargetX = 0;
let parallaxTargetY = 0;
let parallaxCurX = 0;
let parallaxCurY = 0;

let pointerDownAt = null;
let active3DDrag = null; // { type, pageIndex, startX, startY, startProgress, moved }

function setNDCFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - r.top) / r.height) * 2 + 1;
}

function hitInteractive3D(e) {
  const pg = pageScenes.get(currentIndex);
  if (!pg || !pg.root || !pg.root.visible) return null;
  setNDCFromEvent(e);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(pg.root.children, true);
  for (const h of hits) {
    if (h.object?.userData?.ledgerInteractive) {
      return h.object.userData.ledgerInteractive;
    }
  }
  return null;
}

function syncDockSlider(val01) {
  const slider = mechDock.querySelector('.mech-slider');
  if (slider) slider.value = String(Math.round(Math.max(0, Math.min(1, val01)) * 100));
}

window.addEventListener('pointermove', (e) => {
  if (window.innerWidth > 0 && window.innerHeight > 0) {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    parallaxTargetX = THREE.MathUtils.clamp(nx, -1, 1) * 0.45;
    parallaxTargetY = THREE.MathUtils.clamp(-ny, -1, 1) * 0.22;
  }
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  pointerDownAt = { x: e.clientX, y: e.clientY };

  if (currentIndex === 4) {
    updatePage4Lantern(e);
    return;
  }

  const hit = hitInteractive3D(e);
  if (hit) {
    const pg = pageScenes.get(currentIndex);
    if (hit.type === 'tab' || hit.type === 'wheel') {
      active3DDrag = {
        type: hit.type,
        pageIndex: currentIndex,
        startX: e.clientX,
        startY: e.clientY,
        startProgress: pg?.getProgress?.() || 0,
        moved: false,
      };
      canvas.style.cursor = 'grabbing';
    } else if (hit.type === 'lantern' && currentIndex === 3) {
      pg?.attemptHang?.();
    } else if (hit.type === 'page3_sky' && currentIndex === 3) {
      pg?.triggerSnowGust?.();
      audio.playPaperFlutter(2);
    } else if (hit.type === 'curtain' && currentIndex === 2) {
      pg?.triggerPetalGust?.(145, 1.04);
      audio.playSlotClick();
    } else if (hit.type === 'night_sky' && currentIndex === 5) {
      pg?.triggerStarsMoon?.();
    }
  } else if (currentIndex === 5) {
    // 第五页轻点左页树冠/账面可直接重播「树根文字」生长
    setNDCFromEvent(e);
    raycaster.setFromCamera(pointerNDC, camera);
    const leftHits = raycaster.intersectObject(leftPageMesh, false);
    if (leftHits.length > 0) {
      audio.playPaperFlutter(2);
      page5RootFx.replay();
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (active3DDrag) {
    const dx = e.clientX - active3DDrag.startX;
    const dy = e.clientY - active3DDrag.startY;
    if (Math.hypot(dx, dy) > 7) active3DDrag.moved = true;
    const pg = pageScenes.get(active3DDrag.pageIndex);
    if (!pg) return;
    const st = store.get();

    if (active3DDrag.type === 'tab') {
      const nextP = THREE.MathUtils.clamp(active3DDrag.startProgress + dx / 155, 0, 1);
      if (active3DDrag.pageIndex === 0) {
        pg.setProgress(nextP, { isHardPull: nextP >= 0.99 });
      } else if (active3DDrag.pageIndex === 1) {
        if (st.book_mechanism_done[1] && nextP < 0.85) {
          pg.setProgress(nextP, { tryingPullOut: true });
          syncDockSlider(1);
          return;
        }
        pg.setProgress(nextP);
      }
      syncDockSlider(pg.getProgress());
    } else if (active3DDrag.type === 'wheel') {
      const delta = (dy * 0.65 - dx * 0.65) / 145;
      const nextP = THREE.MathUtils.clamp(active3DDrag.startProgress + delta, 0, 1);
      pg.setProgress(nextP);
      syncDockSlider(pg.getProgress());
    }
    return;
  }

  if (currentIndex === 4) {
    updatePage4Lantern(e);
    canvas.style.cursor = 'crosshair';
    return;
  }

  if ((currentIndex >= 0 && currentIndex <= 3) || currentIndex === 5) {
    const hover = hitInteractive3D(e);
    canvas.style.cursor = hover ? ((hover.type === 'lantern' || hover.type === 'page3_sky' || hover.type === 'curtain' || hover.type === 'night_sky') ? 'pointer' : 'grab') : 'default';
  } else {
    canvas.style.cursor = currentIndex === -1 ? 'pointer' : 'default';
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (active3DDrag) {
    const drag = active3DDrag;
    active3DDrag = null;
    canvas.style.cursor = 'default';
    const pg = pageScenes.get(drag.pageIndex);
    const st = store.get();
    if (pg && !drag.moved) {
      // 点击 3D 机关时的兜底步进，与纸签按钮体验完全一致
      if (drag.type === 'tab' && drag.pageIndex === 0) {
        if (pg.getProgress() >= 0.98) {
          pg.setProgress(1.0, { isHardPull: true });
        } else {
          clickAssistCount++;
          const nextP = clickAssistCount === 1 ? 0.52 : 1.0;
          pg.setProgress(nextP, { isHardPull: nextP >= 1 });
          syncDockSlider(nextP);
          audio.playThreadTaut(0.8);
        }
      } else if (drag.type === 'tab' && drag.pageIndex === 1) {
        if (st.book_mechanism_done[1]) {
          pg.setProgress(0.2, { tryingPullOut: true });
        } else {
          clickAssistCount++;
          const nextP = clickAssistCount === 1 ? 0.50 : 1.0;
          pg.setProgress(nextP);
          syncDockSlider(nextP);
          audio.playSlotClick();
        }
      } else if (drag.type === 'wheel' && drag.pageIndex === 2) {
        const cur = pg.getProgress();
        const nextP = cur < 0.45 ? 0.50 : (cur < 0.92 ? 1.0 : 0.0);
        pg.setProgress(nextP);
        syncDockSlider(nextP);
        audio.playSlotClick();
      }
    }
    pointerDownAt = null;
    return;
  }

  if (currentIndex === -1 && pointerDownAt) {
    const dy = pointerDownAt.y - e.clientY;
    const elapsed = performance.now() - coverEnterTime;
    // 封面特写 0.8 秒后允许点击或上滑翻开
    if (elapsed >= 750 || dy > 24) {
      store.get().cover_opened_once = true;
      audio.playTurn({ seed: 1 });
      commitPageSwitch(0);
    }
  }
  pointerDownAt = null;
});

let lastPage4Uv = null;
function updatePage4Lantern(e) {
  setNDCFromEvent(e);
  raycaster.setFromCamera(pointerNDC, camera);
  let nextUv = null;
  // 优先对微拱曲面双页做精确射线拾取（UV 与动态叠字 100% 精准对齐）
  const pageHits = raycaster.intersectObjects([leftPageMesh, rightPageMesh], false);
  if (pageHits.length > 0 && pageHits[0].uv) {
    const isRight = pageHits[0].object === rightPageMesh;
    const u = isRight ? 0.5 + pageHits[0].uv.x * 0.5 : pageHits[0].uv.x * 0.5;
    const v = 1 - pageHits[0].uv.y;
    nextUv = { x: THREE.MathUtils.clamp(u, 0, 1), y: THREE.MathUtils.clamp(v, 0, 1) };
  } else if (raycaster.ray.intersectPlane(pagePlane, hitPoint)) {
    // 书脊中缝兜底：按与微拱双页一致的坐标系映射，避免中缝瞬间落差跳变
    const u = (hitPoint.x + BOOK_HALF_W) / (BOOK_HALF_W * 2);
    const v = (hitPoint.z + BOOK_H / 2) / BOOK_H;
    if (u >= -0.02 && u <= 1.02 && v >= -0.02 && v <= 1.02) {
      nextUv = { x: THREE.MathUtils.clamp(u, 0, 1), y: THREE.MathUtils.clamp(v, 0, 1) };
    }
  }
  if (!nextUv) return;
  if (lastPage4Uv) {
    // 轻微滤波抑制中缝/边缘单帧坐标尖峰
    nextUv.x = lastPage4Uv.x + (nextUv.x - lastPage4Uv.x) * 0.65;
    nextUv.y = lastPage4Uv.y + (nextUv.y - lastPage4Uv.y) * 0.65;
  }
  lastPage4Uv = nextUv;
  pageScenes.get(4).setLanternUV(nextUv);
}

// ── 顶部与翻页按钮事件 / 细读文字模式 / Esc 返回木屋 ────────────────────────────
let closeReadMode = false;
let closeReadBlend = 0; // 0 = 正常30°俯拍, 1 = 细读贴近视角
const READ_CAM_Y = 5.65;
const READ_CAM_Z = 7.75;
const READ_CAM_LOOK = new THREE.Vector3(0, 0.28, 0.56);
const camLookCur = new THREE.Vector3(0, 0.42, 0.15);

function appendReadLine(container, text, { className = '', strikeToken = null } = {}) {
  if (!text) return;
  const p = document.createElement('p');
  p.className = `ledger-read-line${className ? ` ${className}` : ''}`;
  if (strikeToken && text.includes(strikeToken)) {
    const idx = text.indexOf(strikeToken);
    p.appendChild(document.createTextNode(text.slice(0, idx)));
    const s = document.createElement('span');
    s.className = 'ledger-read-strike';
    s.textContent = strikeToken;
    p.appendChild(s);
    p.appendChild(document.createTextNode(text.slice(idx + strikeToken.length)));
  } else {
    p.textContent = text;
  }
  container.appendChild(p);
}

function renderCloseReadCard() {
  if (!readCard || !readBodyEl) return;
  const def = pageDefsByIndex.get(currentIndex);
  if (!def || currentIndex < 0 || currentIndex > 5) {
    readCard.hidden = true;
    return;
  }
  if (readTitleEl) readTitleEl.textContent = `${def.title} · 账面细读`;
  readBodyEl.innerHTML = '';
  const st = store.get();

  if (Array.isArray(def.ledgerLines) && def.ledgerLines.length > 0) {
    const lbl = document.createElement('div');
    lbl.className = 'ledger-read-sec-label';
    lbl.textContent = '左页账面';
    readBodyEl.appendChild(lbl);
    for (const item of def.ledgerLines) {
      const txt = typeof item === 'string' ? item : item?.text;
      appendReadLine(readBodyEl, txt);
    }
  }

  if (def.id === 'spread4_unopened' && Array.isArray(def.backsideHiddenLines)) {
    const lbl = document.createElement('div');
    lbl.className = 'ledger-read-sec-label';
    lbl.textContent = '纸背透光字迹';
    readBodyEl.appendChild(lbl);
    const revArr = st.page4_lines_revealed || [false, false, false];
    def.backsideHiddenLines.forEach((line, idx) => {
      if (revArr[idx] || st.book_mechanism_done?.[4]) {
        appendReadLine(readBodyEl, line);
      } else {
        appendReadLine(readBodyEl, `第 ${idx + 1} 处墨块：提灯扫过纸背即可透见字迹`, { className: 'is-muted' });
      }
    });
    if (st.page4_teddy_lit && def.teddyEdgeNote) {
      const mlbl = document.createElement('div');
      mlbl.className = 'ledger-read-sec-label';
      mlbl.textContent = '右页边角';
      readBodyEl.appendChild(mlbl);
      appendReadLine(readBodyEl, def.teddyEdgeNote, { className: 'is-margin' });
    }
  }

  if (def.id === 'spread5_lastline') {
    const rootWrap = document.createElement('div');
    rootWrap.className = 'ledger-read-root-wrap';
    rootWrap.innerHTML = `
      <div class="ledger-read-root-bar">
        <span>树上是节 · 根下是账</span>
        <button type="button" class="ledger-read-root-replay" id="ledger-read-root-replay">重播生长</button>
      </div>
      <canvas class="ledger-read-root-canvas" id="ledger-read-root-canvas" title="轻点重播树根生长"></canvas>
    `;
    readBodyEl.prepend(rootWrap);
    const rCanvas = rootWrap.querySelector('#ledger-read-root-canvas');
    const rReplay = rootWrap.querySelector('#ledger-read-root-replay');
    const triggerReplay = (ev) => {
      ev.stopPropagation();
      audio.playPaperFlutter(2);
      page5RootFx.replay();
    };
    rReplay?.addEventListener('click', triggerReplay);
    rCanvas?.addEventListener('click', triggerReplay);
    requestAnimationFrame(() => {
      const curG = page5RootFx.getState().growth;
      const condTxt = (st.lina_asked && st.lina_accompanied && def.conditionalFinalLine?.text) ? def.conditionalFinalLine.text : '';
      renderPage5RootPreviewCanvas(rCanvas, curG > 0.02 ? curG : 1.0, {
        ledgerLines: def.ledgerLines || [],
        conditionalText: condTxt,
      });
    });

    if (st.lina_asked && st.lina_accompanied && def.conditionalFinalLine?.text) {
      appendReadLine(readBodyEl, def.conditionalFinalLine.text);
    }
    if (Array.isArray(def.rightPageLargeNote) && def.rightPageLargeNote.length > 0) {
      const mlbl = document.createElement('div');
      mlbl.className = 'ledger-read-sec-label';
      mlbl.textContent = '右页手记';
      readBodyEl.appendChild(mlbl);
      for (const ln of def.rightPageLargeNote) {
        appendReadLine(readBodyEl, ln, { className: 'is-margin' });
      }
    }
  }

  if (Array.isArray(def.marginLines) && def.marginLines.length > 0) {
    const mlbl = document.createElement('div');
    mlbl.className = 'ledger-read-sec-label';
    mlbl.textContent = '右页边角批注';
    readBodyEl.appendChild(mlbl);
    for (const m of def.marginLines) {
      if (typeof m === 'string') {
        appendReadLine(readBodyEl, m, { className: 'is-margin' });
      } else if (m && m.text) {
        appendReadLine(readBodyEl, m.text, { className: 'is-margin', strikeToken: m.strikeToken || null });
      }
    }
  }
}

let readCardHideTimer = null;
let readCardHideHandler = null;
function setCloseReadMode(enabled) {
  const canOpen = currentIndex >= 0 && currentIndex <= 5;
  const next = !!(enabled && canOpen);
  const wasOpen = closeReadMode;
  closeReadMode = next;
  if (readBtn) {
    readBtn.classList.toggle('is-active', closeReadMode);
    readBtn.setAttribute('aria-pressed', String(closeReadMode));
    readBtn.textContent = closeReadMode ? '还原视角' : '细读文字';
  }
  if (readCard) {
    // 可随时打断上一次退场收尾，绝不因连点卡死
    if (readCardHideTimer) { clearTimeout(readCardHideTimer); readCardHideTimer = null; }
    if (readCardHideHandler) { readCard.removeEventListener('transitionend', readCardHideHandler); readCardHideHandler = null; }
    if (closeReadMode) {
      page5TitleFx.cancel();
      renderCloseReadCard();
      readCard.hidden = false;
      void readCard.offsetWidth;
      readCard.classList.add('is-open');
    } else if (!readCard.hidden) {
      readCard.classList.remove('is-open');
      const finishHide = () => {
        if (readCardHideTimer) { clearTimeout(readCardHideTimer); readCardHideTimer = null; }
        if (readCardHideHandler) { readCard.removeEventListener('transitionend', readCardHideHandler); readCardHideHandler = null; }
        if (!closeReadMode) readCard.hidden = true;
      };
      readCardHideHandler = (ev) => {
        if (ev.target === readCard && (ev.propertyName === 'opacity' || ev.propertyName === 'transform')) finishHide();
      };
      readCard.addEventListener('transitionend', readCardHideHandler);
      readCardHideTimer = setTimeout(finishHide, 260);
      if (wasOpen && readBtn && !readBtn.hidden) {
        try { readBtn.focus({ preventScroll: true }); } catch (_) {}
      }
    }
  }
}

function closeLedgerAndReturn() {
  audio.stopAmbient();
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'fsv:close-ledger-book' }, '*');
    }
  } catch (_) {}
}

if (readBtn) {
  readBtn.addEventListener('click', () => {
    audio.unlock();
    setCloseReadMode(!closeReadMode);
  });
}
if (readCloseBtn) {
  readCloseBtn.addEventListener('click', () => setCloseReadMode(false));
}
closeBtn.addEventListener('click', closeLedgerAndReturn);
soundBtn.addEventListener('click', () => {
  audio.unlock();
  const nextMuted = !audio.isMuted();
  audio.setMuted(nextMuted);
  soundBtn.textContent = nextMuted ? '纸声：关' : '纸声：开';
});
prevBtn.addEventListener('click', () => {
  audio.unlock();
  goToPage(currentIndex - 1);
});
nextBtn.addEventListener('click', () => {
  audio.unlock();
  if (currentIndex === -1) {
    store.get().cover_opened_once = true;
    audio.playTurn({ seed: 1 });
    commitPageSwitch(0);
  } else if (currentIndex === 6) {
    closeLedgerAndReturn();
  } else {
    goToPage(currentIndex + 1);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (!sigOverlay.hidden) { sigOverlay.hidden = true; return; }
    if (closeReadMode) { setCloseReadMode(false); return; }
    closeLedgerAndReturn();
  }
});

// 监听主山谷主动打开指定开页（例如第 5 年统一最后一页直达第 5 开页）及解锁刷新
store.subscribe((_st, reason) => {
  if (reason === 'unlock' || reason === 'free_mode') refreshTurnButtons();
});
window.addEventListener('message', (ev) => {
  const msg = ev?.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'fsv:ledger-open-page' && Number.isInteger(msg.pageIdx)) {
    endingChoreoInFlight = false;
    setWordFadeChoreoUiLocked(false);
    const targetIdx = Math.max(-1, Math.min(6, msg.pageIdx));
    if (targetIdx >= 0 && targetIdx <= 5) {
      store.unlockPage(targetIdx);
      store.get().cover_opened_once = true;
    }
    commitPageSwitch(targetIdx);
  } else if (msg.type === 'fsv:ledger-word-fade-done') {
    endingChoreoInFlight = false;
    setWordFadeChoreoUiLocked(false);
  }
});

// 支持 URL ?page=5 直达，并主动向父窗口发出 ready 握手以彻底消除 top-level await 异步竞态（兼容离线 srcdoc）
try {
  const initPageParam = new URLSearchParams(window.location.search).get('page');
  if (initPageParam !== null && /^-?\d+$/.test(initPageParam)) {
    const targetIdx = Math.max(-1, Math.min(6, Number(initPageParam)));
    if (targetIdx >= 0 && targetIdx <= 5) {
      store.unlockPage(targetIdx);
      store.get().cover_opened_once = true;
    }
    commitPageSwitch(targetIdx);
  }
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'fsv:ledger-ready' }, '*');
  }
} catch (_) {}

window.addEventListener('resize', () => {
  applyResponsiveCameraProjection();
  renderer.setPixelRatio(computeLedgerDpr(window.innerWidth, window.innerHeight));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ── 主循环（严格遵循 papercraft 铁律：dt 钳制在 [0, 0.05]）──────────────────────
let lastTime = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
  lastTime = now;
  elapsed += dt;

  // 曝光平滑过渡
  renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, targetExposure, Math.min(1, dt * 3.5));

  // ±1.6° 鼠标阻尼 3D 视差 + 「细读文字」平滑推进视角
  const pEase = Math.min(1, dt * 3.2);
  parallaxCurX = THREE.MathUtils.lerp(parallaxCurX, parallaxTargetX, pEase);
  parallaxCurY = THREE.MathUtils.lerp(parallaxCurY, parallaxTargetY, pEase);
  closeReadBlend = THREE.MathUtils.lerp(closeReadBlend, closeReadMode ? 1 : 0, Math.min(1, dt * 5.0));
  const camY = THREE.MathUtils.lerp(BASE_CAM_Y, READ_CAM_Y, closeReadBlend);
  const camZ = THREE.MathUtils.lerp(BASE_CAM_Z, READ_CAM_Z, closeReadBlend);
  const pScale = 1 - closeReadBlend * 0.55;
  camera.position.set(BASE_CAM_X + parallaxCurX * pScale, camY + parallaxCurY * pScale, camZ);
  camLookCur.lerpVectors(CAM_LOOK, READ_CAM_LOOK, closeReadBlend);
  camera.lookAt(camLookCur);

  // 桌角复古台灯呼吸微光
  if (openBookShell.visible) {
    deskLampHalo.material.opacity = 0.42 + Math.sin(elapsed * 1.55) * 0.04;
  }

  // 外景雪页慢落纸屑雪花（序页 / 断桥 / 第五页）
  if (snowFlakeGroup.visible) {
    for (const f of snowFlakes) {
      f.m.position.y -= f.speedY * dt;
      f.m.position.x = f.baseX + Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp;
      f.m.rotation.x += dt * 0.55;
      f.m.rotation.z += dt * 0.42;
      if (f.m.position.y < 0.24) {
        f.m.position.y = 3.75 + (f.phase % 0.65);
      }
    }
  }

  // 暖室与封底缓飘暖金微尘（样品 / 窗帘 / 封底）
  if (warmDustPoints.visible) {
    const dp = warmDustGeo.attributes.position;
    for (let i = 0; i < dustCount; i++) {
      const sd = warmDustSeeds[i];
      let nx = dp.getX(i) + sd.vx * dt;
      if (nx > 4.6) nx = -4.6;
      dp.setX(i, nx);
      dp.setY(i, sd.baseY + Math.sin(elapsed * 0.65 + sd.phase) * 0.14);
    }
    dp.needsUpdate = true;
  }

  // 封面停顿 5 秒未打开触发莉娜轻催
  if (currentIndex === -1 && !coverIdleSpoken && !store.get().cover_opened_once && (now - coverEnterTime) >= 5000) {
    coverIdleSpoken = true;
    showLine(pageDefsByIndex.get(-1).lines.idle5s);
  }

  // 柔性双面书脊卷曲翻页与未解锁页红线扯回动画（含立体纸艺折起/立起无缝衔接）
  if (turnAnim) {
    turnAnim.t += dt;
    const u = Math.min(1, turnAnim.t / turnAnim.dur);
    if (turnAnim.type === 'pullback') {
      // 翻到一半（~38%）被红线柔韧扯回
      const arc = u < 0.45 ? (u / 0.45) * 0.36 : 0.36 * (1 - ((u - 0.45) / 0.55));
      updateFlexibleTurnLeaf(arc, 0.9);
      if (u >= 1) {
        turnLeafPivot.visible = false;
        pullBackThread.visible = false;
        turnAnim = null;
      }
    } else {
      // easeInOutCubic 缓动曲线
      const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const isForward = turnAnim.type === 'forward';
      const leafP = isForward ? eased : (1 - eased);
      updateFlexibleTurnLeaf(leafP, turnAnim.bend ?? 1.0, isForward ? 1 : -1);

      // 立体纸艺与翻页同步折起 -> 隐藏切页 -> 顺滑立起（中段保持被活页盖住一侧的旧底页，杜绝重字穿模）
      if (u < 0.46) {
        const foldU = u / 0.46;
        spreadMount.scale.y = Math.max(0.03, 1 - foldU * foldU * 0.97);
      } else {
        if (!turnAnim.switched) {
          turnAnim.switched = true;
          commitPageSwitch(turnAnim.target, isForward ? { keepLeftTex: true } : { keepRightTex: true });
        }
        const unfoldU = (u - 0.46) / 0.54;
        const smoothUnfold = 1 - Math.pow(1 - Math.min(1, unfoldU), 2.4);
        spreadMount.scale.y = 0.03 + smoothUnfold * 0.97;
      }

      if (u >= 1) {
        // u=1 落页瞬间切换最终底页并隐藏活页，全程任意时刻不出现两层相同文字重叠
        if (isForward && turnAnim.finalLeftTex) {
          leftPageMat.map = turnAnim.finalLeftTex;
          if (turnAnim.finalNormalMap) leftPageMat.normalMap = turnAnim.finalNormalMap;
          leftPageMat.needsUpdate = true;
        } else if (!isForward && turnAnim.finalRightTex) {
          rightPageMat.map = turnAnim.finalRightTex;
          if (turnAnim.finalNormalMap) rightPageMat.normalMap = turnAnim.finalNormalMap;
          rightPageMat.needsUpdate = true;
        }
        spreadMount.scale.y = 1;
        turnLeafPivot.visible = false;
        turnAnim = null;
      }
    }
  }

  const active = pageScenes.get(currentIndex);
  if (active) active.update(dt, elapsed);

  renderer.render(scene, camera);
}

// ── 启动默认落在第 0 页封面（或 ?page=N 调试直达）──────────────────────────────
const initPageParam = new URLSearchParams(window.location.search).get('page');
const startIdx = initPageParam !== null ? Number(initPageParam) : -1;
commitPageSwitch(Number.isFinite(startIdx) ? startIdx : -1);
requestAnimationFrame(animate);

// 暴露自动化验收接口
window.__ledgerDebug = {
  getCurrentIndex: () => currentIndex,
  getState: () => JSON.parse(JSON.stringify(store.get())),
  goToPage: (idx, opts) => goToPage(idx, opts),
  commitPageSwitch: (idx) => commitPageSwitch(idx),
  unlockAll: () => { for (let i = 0; i <= 5; i++) store.unlockPage(i); refreshTurnButtons(); },
  setPageProgress: (p, opts) => pageScenes.get(currentIndex)?.setProgress?.(p, opts),
  attemptHangLantern: () => pageScenes.get(3)?.attemptHang?.(),
  sweepPage4: () => pageScenes.get(4)?.startAutoSweep?.(),
  forceRevealPage4: () => {
    for (let i = 0; i < 3; i++) store.setPage4LineRevealed(i);
    store.setPage4TeddyLit();
    store.markMechanismDone(4);
    if (page4IdleTimer) { clearTimeout(page4IdleTimer); page4IdleTimer = null; }
    postAudioCue('page4_truth_silence');
    typographies.get(4).render({ revealedLines: [true, true, true], lineProgress: [1, 1, 1], teddyLit: true, allRevealed: true });
    targetExposure = 1.04;
    refreshTurnButtons();
    renderMechDock();
  },
  placeItem: (id) => {
    store.togglePlacedItem(id);
    pageScenes.get(5).syncPlaced(store.get().placed_items);
    renderMechDock();
  },
  completeSignature,
  setAskedAccompanied: (asked, accompanied) => {
    store.setAsked(asked);
    store.setAccompanied(accompanied);
    typographies.get(5).render({ showConditionalFinalLine: asked && accompanied });
    renderMechDock();
  },
  triggerEnding,
  getSubtitle: () => subtitleEl.textContent,
  isPullbackActive: () => turnAnim?.type === 'pullback',
  setCloseReadMode: (enabled) => setCloseReadMode(enabled),
  isCloseReadMode: () => closeReadMode,
  getTypographyInfo: () => {
    const t = typographies.get(Math.max(0, Math.min(5, currentIndex)));
    return t ? {
      leftWidth: t.leftTex.image?.width || 0,
      leftHeight: t.leftTex.image?.height || 0,
      rightWidth: t.rightTex.image?.width || 0,
      rightHeight: t.rightTex.image?.height || 0,
      anisotropy: t.leftTex.anisotropy,
      generateMipmaps: t.leftTex.generateMipmaps,
    } : null;
  },
  triggerPoeticFx: (pageIdx) => {
    const idx = typeof pageIdx === 'number' ? pageIdx : currentIndex;
    const pg = pageScenes.get(idx);
    if (!pg) return false;
    if (idx === 2) { pg.triggerPetalGust?.(185, 1.08); return true; }
    if (idx === 3) { pg.triggerSnowGust?.(); return true; }
    if (idx === 5) { pg.triggerStarsMoon?.(); return true; }
    return false;
  },
  getPoeticFxStats: (pageIdx) => {
    const idx = typeof pageIdx === 'number' ? pageIdx : currentIndex;
    return pageScenes.get(idx)?.getFxStats?.() || null;
  },
  getRenderInfo: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  getTurnAnimState: () => (turnAnim ? {
    type: turnAnim.type,
    u: Number((turnAnim.t / turnAnim.dur).toFixed(3)),
    dur: turnAnim.dur,
    leafVisible: turnLeafPivot.visible,
  } : null),
  getCutoutStatus: () => ({ ready: cutouts.ready, count: cutouts.count, manifest: cutouts.manifest }),
  getPage5TitleFxState: () => page5TitleFx.getState(),
  triggerPage5TitleFx: (opts) => page5TitleFx.trigger(opts),
  getPage5RootState: () => page5RootFx.getState(),
  replayPage5Roots: () => { page5RootFx.replay(); return true; },
};
