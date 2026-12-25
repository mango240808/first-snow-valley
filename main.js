import * as THREE from 'three';
import * as SH from './shaders.js?v=20261225r59';
import { makeTreeGeometry, makeTreeLODGeometries, ARCHETYPES } from './trees.js?v=8';
import { loadEnvRealisticKit } from './env-realistic-kit.js?v=20261225r54';
import { setupSnowValley } from './snowvalley.js?v=20261225r56b1';
import { buildCabin } from './cabin.js?v=20261225r56b1';
import { createIslandTree } from './island-tree.js?v=20261225r54';
import { createIslandFireworks } from './island-fireworks.js';
import { ISLAND_THEMES } from './island-themes.js';
import { GestureController, GESTURES, HAND_CONNECTIONS } from './island-gesture.js?v=20261225r56b1';
import { createTeddyNPC } from './teddy-npc.js?v=20261222r32';
import { createInteractiveSnowman } from './snowman-physics.js?v=20261224r42';
import { buildBridgeToCabinPath, computeCabinPathControl2D } from './cabin-path.js?v=20261224r44';
import { createSnowballGame } from './snowball-game.js?v=20261224r42';
import { createWishingLanternSystem } from './wishing-lanterns.js?v=20261223r40';
import { createChristmasPostbox } from './christmas-postbox.js?v=20261223r40';
import { createFireworkStation } from './firework-station.js?v=20261223r40';
import { createSnowCampfire } from './campfire-marshmallow.js?v=20261225r58';
import { createPolaroidCamera } from './polaroid-camera.js?v=20261223r40';
import { createMobileControls } from './mobile-controls.js?v=20261224r46';
import { createStoryEngine } from './story-engine.js?v=20261224r50b5';
import { createStoryUI } from './story-ui.js?v=20261224r51b2';
import { createStory3DWorld } from './story-3d-world.js?v=20261224r49';
import { createWordFadeChoreo } from './word-fade-choreo.js?v=20261224r50b2';
import { createStarburstFx } from './starburst-fx.js?v=20261224r50b5';
import { createTitleParticlesFx } from './title-particles-fx.js?v=20261224r50b5';
import { initHelpGuide } from './ui-help-guide.js?v=20261224r51b1';
import { createSeamlessTransitions } from './seamless-transitions.js?v=20261225r51b6';
import { createSnowPotFx } from './bouquet-snowpot-fx.js?v=20261224r51b2';
import { createAmbientBgmAudio } from './ambient-bgm-audio.js?v=20261220r22p1';
import { loadGlacierTerrain } from './terrain-loader.js?v=20261225r59';
import { loadScannedPBRSuite, createOfflineIBLSystem } from './pbr-ibl.js?v=20261225r52b2';
import { createHeroAssetSystem } from './hero-asset-loader.js?v=20261225r58';
import {
  createQualityManager,
  QUALITY_PRESETS,
  QUALITY_STORAGE_KEY,
  detectHardwareQualityTier,
  getSavedQualityTierRaw,
} from './quality.js?v=20261225r57w3';
import { SSRPass } from './ssr-pass.js?v=20261225r57w3';
import { SnowOverlayPass } from './snow-overlay-pass.js';
import { VolumetricPass } from './volumetrics.js?v=20261225r54';
import { CinematicDofPass } from './dof-pass.js?v=20261225r52b1';
import { CSM } from './vendor/addons/csm/CSM.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/decoders/meshopt_decoder.module.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { EffectComposer, RenderPass, EffectPass, Effect, BloomEffect, SMAAEffect, SMAAPreset, EdgeDetectionMode } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

// ── Config ───────────────────────────────────────────────────────────────────
const WATER_Y      = 0.0;
const WORLD_HALF   = 3000;          // matches 16-bit baked glacier terrain (6000m × 6000m)
const TERRAIN_SEG  = 620;           // graded grid segments (621×621 = 385,641 vertices)
const COARSE_RES   = 1024;          // 6 km heightfield/shadow map
const FINE_RES     = 1024;          // 1.5 km heightfield/shadow map
const FINE_HALF    = 760;
const GRASS_COUNT  = 0;
const PEBBLE_COUNT = 9000;
const BOULDER_COUNT= 80;
const FLOWER_COUNT = 0;
const DEW_COUNT    = 0;
const MOTE_COUNT   = 0;
const INSECT_COUNT = 0;
const MIST_COUNT   = 14;
const PLUME_COUNT  = 0;
const CABIN_SITE   = { x: -55, z: 115 };

const SUN_EL = 8.0 * Math.PI/180;
const SUN_AZ = 10.0 * Math.PI/180;
const SUN_DIR = new THREE.Vector3(
  Math.cos(SUN_EL)*Math.cos(SUN_AZ), Math.sin(SUN_EL), Math.cos(SUN_EL)*Math.sin(SUN_AZ)
).normalize();
const SUN_MORN = SUN_DIR.clone();          // shadow-bake direction: morning
const SUN_EVE = new THREE.Vector3(         // shadow-bake direction: evening (sun sets down-valley west)
  Math.cos(SUN_EL)*Math.cos(Math.PI - SUN_AZ), Math.sin(SUN_EL), Math.cos(SUN_EL)*Math.sin(Math.PI - SUN_AZ)
).normalize();
const WIND = new THREE.Vector2(-1.0, -0.18).normalize();

// ── Tiny utils ───────────────────────────────────────────────────────────────
const clamp = (x,a,b)=> x<a?a:(x>b?b:x);
const lerp = (a,b,t)=> a+(b-a)*t;
function sstep(a,b,x){ const t = clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); }
function mulberry32(seed){ let a = seed>>>0; return function(){ a|=0; a = a+0x6D2B79F5|0; let t = Math.imul(a^a>>>15, 1|a); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

const qs = new URLSearchParams(location.search);
// Round 52 写实光学总开关（?r52=0 精确回退 R51 基线；运行期可由 __dbg.r52.setEnabled 热切换 A/B）
let r52Enabled = qs.get('r52') !== '0';
// Round 53 总开关（?r53=0 精确回退 R52b2 基线：物理球壳极光 + 电影级远景水面连续 + SMAA 无感提帧）
let r53Enabled = qs.get('r53') !== '0';
// Round 54 总开关（?r54=0 精确回退 R53 基线：无损提帧 + 1m~2500m 无断层水面反射 + 室内外烘焙光影）
let r54Enabled = qs.get('r54') !== '0';
// Round 57 电影级水面全面升级总开关（?r57water=0 精确回退 R56b1 电影级水面基线，支持热切换 A/B 实测）
let r57WaterEnabled = qs.get('r57water') !== '0';
// Round 59 现实三层冰川雪山布局 + 24方位角 SkyAO + 6步宏观山影 + 高山岩雪/林线/日照金山升级总开关（?r59mtn=0 回退）
let r59MtnEnabled = qs.get('r59mtn') !== '0';
let BASE_ROAM_FOV = r52Enabled ? 45 : 55;
const FAST_INIT_YIELD = qs.has('shot') || qs.has('norender');
// 植被重摆 V2 与第 5 年稀疏化双回滚开关（?vegV2=0 可一键回滚原版散布；?vegY5=0 可关闭第 5 年稀疏化）
const VEG_LAYOUT_V2 = qs.get('vegV2') !== '0';
const VEG_YEAR5_SPARSE = qs.get('vegY5') !== '0';

const loadMsg = document.getElementById('loadmsg');
const loadBar = document.getElementById('loadbar');
const startupTimings = { tStart: performance.now(), stages: {} };
let _lastYieldTs = performance.now();
let _lastPaintYieldTs = _lastYieldTs;
const _macroYieldQueue = [];
let _macroYieldPort = null;
if (typeof MessageChannel === 'function') {
  try {
    const _mc = new MessageChannel();
    _mc.port1.onmessage = () => {
      const fn = _macroYieldQueue.shift();
      if (fn) fn();
    };
    _macroYieldPort = _mc.port2;
  } catch (_) {}
}
function yieldMacrotask() {
  if (_macroYieldPort) {
    return new Promise((r) => {
      _macroYieldQueue.push(() => {
        _lastYieldTs = performance.now();
        r();
      });
      _macroYieldPort.postMessage(0);
    });
  }
  return new Promise((r) => setTimeout(() => {
    _lastYieldTs = performance.now();
    r();
  }, 0));
}

function yieldFrame(force = false) {
  const now = performance.now();
  if (!force && (now - _lastYieldTs) < 12) return Promise.resolve();
  _lastYieldTs = now;
  if (FAST_INIT_YIELD || document.hidden || typeof requestAnimationFrame !== 'function') {
    return yieldMacrotask();
  }
  // 加载期按 ~30Hz (34ms) 节拍走 rAF 绘制加载动画，其余让帧走 <0.2ms MessageChannel 宏任务，消去冗余 VSync 空等
  if ((now - _lastPaintYieldTs) < 34) {
    return yieldMacrotask();
  }
  return new Promise((r) => requestAnimationFrame(() => {
    const tEnd = performance.now();
    _lastYieldTs = tEnd;
    _lastPaintYieldTs = tEnd;
    r();
  }));
}

function tick(msg, frac, { forceYield = true } = {}) {
  if (loadMsg) loadMsg.textContent = msg;
  if (loadBar) loadBar.style.width = (frac * 100).toFixed(0) + '%';
  if (window.FirstSnowLoader && typeof window.FirstSnowLoader.setProgress === 'function') {
    window.FirstSnowLoader.setProgress(frac, msg);
  }
  return yieldFrame(forceYield);
}

// ── CPU value noise with analytic derivatives (for erosion-weighted fBm) ────
let ND_n=0, ND_dx=0, ND_dz=0;
function h2(ix, iz){
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ 0x9E3779B9;
  h = Math.imul(h ^ (h>>>13), 1274126177);
  h ^= h>>>16;
  return (h>>>0) * (1/4294967296);
}
function vnoised(x, z){
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x-ix, fz = z-iz;
  const ux = fx*fx*fx*(fx*(fx*6-15)+10);
  const uz = fz*fz*fz*(fz*(fz*6-15)+10);
  const dux = 30*fx*fx*(fx*(fx-2)+1);
  const duz = 30*fz*fz*(fz*(fz-2)+1);
  const a = h2(ix,iz), b = h2(ix+1,iz), c = h2(ix,iz+1), d = h2(ix+1,iz+1);
  const k1 = b-a, k2 = c-a, k4 = a-b-c+d;
  ND_n  = a + k1*ux + k2*uz + k4*ux*uz;
  ND_dx = (k1 + k4*uz)*dux;
  ND_dz = (k2 + k4*ux)*duz;
}
function fbmE(x, z, oct){
  let a=0, w=0.5, f=1, dx=0, dz=0;
  for (let i=0;i<oct;i++){
    vnoised(x*f + i*13.7, z*f + i*7.3);
    dx += ND_dx*w*f; dz += ND_dz*w*f;
    a += w*(ND_n*2-1)/(1 + 0.7*(dx*dx + dz*dz));
    w *= 0.5; f *= 2.02;
  }
  return a;
}
function ridged(x, z, oct){
  let a=0, w=0.5, f=1, prev=1, dx=0, dz=0;
  for (let i=0;i<oct;i++){
    vnoised(x*f + i*5.2, z*f + i*11.8);
    const n = ND_n*2-1;
    dx += ND_dx*w*f; dz += ND_dz*w*f;
    let r = 1 - Math.abs(n); r = r*r;
    a += r*w*prev/(1 + 0.35*(dx*dx + dz*dz));
    prev = r;
    w *= 0.5; f *= 2.07;
  }
  return a;
}

// ── Terrain height function ──────────────────────────────────────────────────
function meanderC(x){ return 40*Math.sin(x*0.0042+1.3) + 15*Math.sin(x*0.0126+0.4) + 6*Math.sin(x*0.031); }
function halfWidth(x){ return 62 + 24*Math.sin(x*0.006+2.0) + 8*Math.sin(x*0.017); }

let activeHeightSampler = null;
function terrainH(x, z, lod){
  if (activeHeightSampler) return activeHeightSampler(x, z);
  const m = meanderC(x);
  const dz = z - m, ad = Math.abs(dz);
  const hw = halfWidth(x);
  const tBed = sstep(hw*0.8, hw*1.3, ad);
  let bed = 0, plain = 0;
  if (tBed < 0.999){
    const q = ad/hw;
    const cross = Math.max(0, 1 - q*q);
    const bars = fbmE(x*0.0062, dz*0.030, lod ? 3 : 4);
    bed = -1.7*Math.pow(cross, 0.7) + bars*1.9 + 0.55;
    bed = Math.min(bed, 0.75);
  }
  if (tBed > 0.001){
    plain = 0.9 + 5.5*sstep(hw, hw+230, ad)
          + 1.8*fbmE(x*0.013, z*0.013, lod ? 3 : 4)
          + (lod ? 0 : 0.5*fbmE(x*0.10, z*0.10, 3));
    plain = Math.max(plain, 0.35);
  }
  let h = bed*(1-tBed) + plain*tBed;

  // tiny rivulets feeding the river on the camera bank
  if (!lod && x > -90 && x < 110 && dz > hw*0.6 && z < 200){
    const axis = sstep(m + hw*0.55, m + hw*0.85, z) * (1 - sstep(168, 195, z));
    if (axis > 0.001){
      let mk = 0;
      const d1 = Math.abs(x - (-28 + 6*Math.sin(z*0.085+1.0)));
      mk = Math.max(mk, Math.exp(-d1*d1/1.1));
      const d2 = Math.abs(x - (58 + 5*Math.sin(z*0.07+0.3)));
      mk = Math.max(mk, Math.exp(-d2*d2/0.9));
      h = lerp(h, Math.min(h, -0.18), clamp(mk*1.4, 0, 1)*axis);
    }
  }

  // 青藏高原雄浑雪山地貌：角峰（Horn）、锯齿刃脊（Arête）、冰川悬谷与碎石坡（严格保护谷底安全区 ad<=hw+135、木屋与出生点）
  const tw = sstep(hw + 135, 1600, ad);
  const tp = sstep(420, 2650, ad);
  if (tw > 0.001){
    const dCab = Math.hypot(x - CABIN_SITE.x, z - CABIN_SITE.z);
    const dCam = Math.hypot(x, z - 134);
    const safeMask = sstep(42, 95, dCab) * sstep(32, 80, dCam);
    const twS = tw * safeMask;
    const tpS = tp * safeMask;
    if (twS > 0.0005) {
      // 大尺度双层域扭曲塑造绵延起伏的高原山脉主脊与不对称巨峰
      vnoised(x*0.00028 + 9.7, z*0.00028 + 3.1); const w1 = ND_n;
      vnoised(x*0.00024 + 1.2, z*0.00024 + 7.7); const w2 = ND_n;
      const wx = x + (w1 - 0.5)*1750, wz = z + (w2 - 0.5)*1750;
      const asym = dz >= 0 ? 1.12 : 0.96 + 0.28*Math.sin(x*0.0007 + 0.5);

      // 阿尔卑斯/北欧冬日雪峰：保留雄浑冰川刃脊与冲沟，山尖饱满自然不过细尖耸
      const ridge = ridged(wx*0.00052, wz*0.00052, lod ? 5 : 6);
      const ridge2 = ridged(wx*0.00108, wz*0.00108, lod ? 3 : 4);
      const arete = ridged(wx*0.00210, wz*0.00210, lod ? 3 : 4);
      const hornPeak = Math.pow(Math.max(ridge*1.46, 0), 1.52);

      // 冰川深切冲沟（悬谷/雪崩槽）
      const gullyRaw = Math.abs(fbmE(wx*0.0024 + 4.3, wz*0.0024 - 2.1, lod ? 3 : 4));
      const gullyCarve = Math.pow(clamp(1.0 - gullyRaw * 1.45, 0, 1), 2.1) * 150 * twS;

      let mtH = Math.pow(twS, 1.42) * 720 * asym * (0.50 + 0.94*ridge2);
      mtH += hornPeak * 2350 * tpS * asym;
      mtH += arete * 390 * Math.max(tpS, twS*0.52);
      mtH += fbmE(x*0.0036, z*0.0036, 4) * 155 * twS;
      mtH -= gullyCarve;

      // 温和冰川阶地
      const stepSize = 125;
      const terraced = mtH - Math.sin((mtH / stepSize) * Math.PI * 2) * (stepSize * 0.044) * sstep(140, 680, mtH);
      h += terraced;
    }
  }
  return h;
}

// ── Camera anchor ────────────────────────────────────────────────────────────
const CAM = new THREE.Vector3(0, 0, 134);
CAM.y = terrainH(CAM.x, CAM.z, 0) + 1.45;

// ── Heightfield grids + shadow baking ────────────────────────────────────────
function makeGrid(res, cx, cz, half, lod){
  const h = new Float32Array(res*res);
  const step = (2*half)/(res-1);
  return { h, res, cx, cz, half, step,
    fill: async function(progress0, progress1, label){
      for (let j=0;j<res;j++){
        const z = cz - half + j*step;
        for (let i=0;i<res;i++){
          h[j*res+i] = terrainH(cx - half + i*step, z, lod);
        }
        if ((j & 31) === 0 && (performance.now() - _lastYieldTs) >= 12) {
          await tick(label, lerp(progress0, progress1, j/res), { forceYield: true });
        }
      }
      await tick(label, progress1, { forceYield: false });
    },
    sample: function(x, z){
      const fx = clamp((x - (cx-half))/step, 0, res-1.001);
      const fz = clamp((z - (cz-half))/step, 0, res-1.001);
      const ix = Math.floor(fx), iz = Math.floor(fz);
      const tx = fx-ix, tz = fz-iz;
      const i0 = iz*res+ix;
      return lerp(lerp(h[i0], h[i0+1], tx), lerp(h[i0+res], h[i0+res+1], tx), tz);
    }
  };
}

async function bakeShadowsAsync(grid, sunDir, p0, p1, label){
  const { h, res, step } = grid;
  const vis = new Float32Array(res*res).fill(1);
  const horiz = Math.hypot(sunDir.x, sunDir.z);
  const dirx = sunDir.x/horiz, dirz = sunDir.z/horiz;
  const tanEl = sunDir.y/horiz;
  const maxD = grid.half*2;
  for (let j=0;j<res;j++){
    for (let i=0;i<res;i++){
      const px = i, pz = j;
      const h0 = h[j*res+i] + 0.6;
      let v = 1, d = 4, stp = Math.max(step*0.8, 3);
      for (let k=0;k<44;k++){
        d += stp; stp *= 1.10;
        if (d > maxD) break;
        const sx = px + dirx*d/step, sz = pz + dirz*d/step;
        if (sx < 0 || sz < 0 || sx >= res-1 || sz >= res-1) break;
        const ix = sx|0, iz = sz|0, tx = sx-ix, tz = sz-iz;
        const i0 = iz*res+ix;
        const ht = lerp(lerp(h[i0], h[i0+1], tx), lerp(h[i0+res], h[i0+res+1], tx), tz);
        const ray = h0 + tanEl*d;
        v = Math.min(v, clamp(0.5 + (ray-ht)/(d*0.035), 0, 1));
        if (v <= 0) break;
      }
      vis[j*res+i] = v;
    }
    if ((j & 15) === 15 && (performance.now() - _lastYieldTs) >= 12) {
      await tick(label, lerp(p0, p1, j / res), { forceYield: true });
    }
  }
  await tick(label, p1, { forceYield: false });
  return vis;
}

function gridTexture(grid, visM, visE, skyAO = null){
  const { res, h } = grid;
  const data = new Float32Array(res*res*4);
  for (let i=0;i<res*res;i++){
    data[i*4] = h[i];
    data[i*4+1] = visM[i];
    data[i*4+2] = visE[i];
    data[i*4+3] = skyAO ? skyAO[i] : 1;
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ── Main init ────────────────────────────────────────────────────────────────
async function init(){
  window.__BOOT_TIMINGS = startupTimings;
  const markStage = (k) => { startupTimings.stages[k] = Math.round(performance.now() - startupTimings.tStart); };
  await tick('正在初始化极光雪谷渲染引擎…', 0.04, { forceYield: false });

  // ── renderer / scene / camera / CSM 前移至 T=0，彻底打通首屏 5 路并行下载 ──────
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const hwDetect = detectHardwareQualityTier(renderer.getContext());
  const urlQuality = qs.get('quality');
  const savedQuality = getSavedQualityTierRaw();
  let loaderPickedQuality = null;
  const initialResolvedTier = urlQuality || savedQuality || hwDetect.tier;
  const initialReason = urlQuality ? 'url' : (savedQuality ? 'saved' : hwDetect.reason);
  if (window.FirstSnowLoader && typeof window.FirstSnowLoader.setRecommendedQuality === 'function') {
    window.FirstSnowLoader.setRecommendedQuality(initialResolvedTier, initialReason);
    window.FirstSnowLoader.onQualitySelect?.((tier) => {
      loaderPickedQuality = tier;
    });
  }

  const isMobileMode = typeof window !== 'undefined' && window.FirstSnowDevice
    ? !!window.FirstSnowDevice.isMobile
    : (
      hwDetect.reason === 'mobile'
      || qs.get('mobile') === '1'
      || qs.get('mode') === 'mobile'
      || window.matchMedia?.('(pointer: coarse)')?.matches
      || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
    );
  const getViewportWH = () => {
    if (!isMobileMode) {
      return { w: Math.max(1, innerWidth || 1), h: Math.max(1, innerHeight || 1) };
    }
    const rect = document.documentElement.getBoundingClientRect();
    const rawW = Math.max(1, Math.round(rect.width || innerWidth || document.documentElement.clientWidth || 1));
    const rawH = Math.max(1, Math.round(rect.height || innerHeight || document.documentElement.clientHeight || 1));
    if (window.__virtualLandscape && rawH > rawW + 20) {
      return { w: rawH, h: rawW };
    }
    return { w: rawW, h: rawH };
  };
  const isMobileResolutionBoost = isMobileMode;
  // T=0 启动内联 Web Worker 并行合成河心岛实木甲板 & 泥土程序化 PBR 贴图（像素公式与主线程按位一致，零拷贝回传）
  const _islandPbrWorkerJobs = new Map();
  const _islandPbrPrefetchSize = isMobileMode
    ? (initialResolvedTier === 'performance' ? 512 : 1024)
    : (initialResolvedTier === 'performance' ? 512 : 1024);
  if (typeof Worker === 'function' && typeof Blob === 'function' && typeof URL?.createObjectURL === 'function') {
    try {
      const workerCode = `
        const h2 = (x, y, s) => {
          let h = (Math.imul((x | 0), 374761393) + Math.imul((y | 0), 668265263) + Math.imul((s * 131) | 0, 1274126177)) | 0;
          h = Math.imul(h ^ (h >>> 13), 1274126177);
          return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
        };
        const tn = (u, v, px, py, s) => {
          const fx = u * px, fy = v * py;
          const ix = Math.floor(fx), iy = Math.floor(fy);
          const tx = fx - ix, ty = fy - iy;
          const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
          const x0 = ((ix % px) + px) % px, x1 = (x0 + 1) % px;
          const y0 = ((iy % py) + py) % py, y1 = (y0 + 1) % py;
          return (h2(x0, y0, s) * (1 - sx) + h2(x1, y0, s) * sx) * (1 - sy)
               + (h2(x0, y1, s) * (1 - sx) + h2(x1, y1, s) * sx) * sy;
        };
        const tfbm = (u, v, px, py, s) =>
          tn(u, v, px, py, s) * 0.52 + tn(u, v, px * 2, py * 2, s + 7) * 0.28 + tn(u, v, px * 4, py * 4, s + 19) * 0.20;
        self.onmessage = (e) => {
          const { mode, S } = e.data;
          const d = new Uint8ClampedArray(S * S * 4);
          const nd = new Uint8ClampedArray(S * S * 4);
          const rd = new Uint8ClampedArray(S * S * 4);
          const hBuf = new Float32Array(S * S);
          for (let y = 0; y < S; y++) {
            const v = y / S;
            for (let x = 0; x < S; x++) {
              const u = x / S;
              const idx = y * S + x;
              const o = idx * 4;
              if (mode === 'deck') {
                const planks = 8;
                const pPos = v * planks;
                const pIdx = Math.floor(pPos);
                const pFrac = pPos - pIdx;
                const pSeed = pIdx * 13.7 + 2.3;
                const endJoint = Math.abs(((u + (pIdx % 2) * 0.48) % 1) - 0.5);
                const flow = tfbm(u, v, 3, 18, pSeed) * 0.85;
                const ring = 0.5 + 0.5 * Math.sin((v * 42.0 + flow * 4.8 + pIdx * 1.9) * Math.PI * 2);
                const fine = tn(u, v, 8, 96, pSeed + 5);
                const tint = 0.86 + 0.26 * h2(pIdx, 4, 17);
                const g = Math.max(0, Math.min(1, (ring * 0.62 + fine * 0.38) * tint));
                const edgeDist = Math.min(pFrac, 1 - pFrac);
                const seam = Math.max(0, 1 - edgeDist / 0.036);
                const crossSeam = Math.max(0, 1 - endJoint / 0.008);
                const groov = Math.max(seam * seam * 0.95, crossSeam * 0.80);
                hBuf[idx] = Math.max(0, Math.min(1, 0.56 + (g - 0.5) * 0.32 - groov * 0.55));
                let r = 82 + g * 98, gr = 50 + g * 68, b = 28 + g * 42;
                r = r * (1 - groov * 0.82) + 22 * groov * 0.82;
                gr = gr * (1 - groov * 0.82) + 14 * groov * 0.82;
                b = b * (1 - groov * 0.82) + 9 * groov * 0.82;
                d[o] = r; d[o + 1] = gr; d[o + 2] = b; d[o + 3] = 255;
                const rv = Math.round(Math.max(0, Math.min(1, 0.95 - (1 - groov) * g * 0.45)) * 255);
                rd[o] = rv; rd[o + 1] = rv; rd[o + 2] = rv; rd[o + 3] = 255;
              } else {
                const clod1 = tfbm(u, v, 14, 14, 11);
                const clod2 = tn(u, v, 36, 36, 29);
                const grit  = tn(u, v, 96, 96, 53);
                const wetPatch = tfbm(u, v, 6, 6, 71);
                const frostEdge = Math.max(0, (tn(u, v, 24, 24, 97) - 0.78) / 0.22) * (1 - wetPatch) * 0.45;
                const needle1 = Math.max(0, tn(u * 1.4 + v * 0.9, v * 1.4 - u * 0.9, 64, 12, 83) - 0.82) * 5.0;
                const needle2 = Math.max(0, tn(u * 0.8 - v * 1.3, v * 0.8 + u * 1.3, 12, 64, 89) - 0.83) * 5.0;
                const needle = Math.min(1, needle1 + needle2);
                const h = Math.max(0, Math.min(1, clod1 * 0.45 + clod2 * 0.35 + grit * 0.20 + needle * 0.14));
                hBuf[idx] = h;
                const moist = Math.max(0, Math.min(1, wetPatch * 1.25 - 0.15));
                let r = (56 + h * 54) * (1 - moist * 0.34);
                let gr = (37 + h * 36) * (1 - moist * 0.34);
                let b = (22 + h * 22) * (1 - moist * 0.30);
                r = r * (1 - needle * 0.5) + 108 * needle * 0.5;
                gr = gr * (1 - needle * 0.5) + 74 * needle * 0.5;
                b = b * (1 - needle * 0.5) + 42 * needle * 0.5;
                r = r * (1 - frostEdge) + 206 * frostEdge;
                gr = gr * (1 - frostEdge) + 216 * frostEdge;
                b = b * (1 - frostEdge) + 230 * frostEdge;
                d[o] = Math.min(255, r); d[o + 1] = Math.min(255, gr); d[o + 2] = Math.min(255, b); d[o + 3] = 255;
                const rv = Math.round(Math.max(0, Math.min(1, 0.96 - moist * 0.44 - frostEdge * 0.15)) * 255);
                rd[o] = rv; rd[o + 1] = rv; rd[o + 2] = rv; rd[o + 3] = 255;
              }
            }
          }
          const str = mode === 'deck' ? 4.2 : 5.4;
          const at = (x, y) => hBuf[((y + S) % S) * S + ((x + S) % S)];
          for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
              const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
              const ml = at(x - 1, y),                        mr = at(x + 1, y);
              const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
              const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * str;
              const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * str;
              const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
              const o = (y * S + x) * 4;
              nd[o] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
              nd[o + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
              nd[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
              nd[o + 3] = 255;
            }
          }
          self.postMessage({ mode, S, d: d.buffer, nd: nd.buffer, rd: rd.buffer }, [d.buffer, nd.buffer, rd.buffer]);
        };
      `;
      const _pbrBlobUrl = URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
      let _pbrPending = 2;
      const _releasePbrBlob = () => {
        if (--_pbrPending <= 0) {
          try { URL.revokeObjectURL(_pbrBlobUrl); } catch (_) {}
        }
      };
      for (const mode of ['deck', 'soil']) {
        _islandPbrWorkerJobs.set(mode, {
          S: _islandPbrPrefetchSize,
          promise: new Promise((resolve) => {
            try {
              const w = new Worker(_pbrBlobUrl);
              const done = (val) => {
                try { w.terminate(); } catch (_) {}
                _releasePbrBlob();
                resolve(val);
              };
              w.onmessage = (ev) => done(ev.data || null);
              w.onerror = () => done(null);
              w.postMessage({ mode, S: _islandPbrPrefetchSize });
            } catch (_) {
              _releasePbrBlob();
              resolve(null);
            }
          }),
        });
      }
    } catch (_) {}
  }
  const getMobileTierDprCap = (tier) => (tier === 'performance' ? 1.5 : (tier === 'high' ? 1.85 : 2.25));
  const getMobileTierMaxPixels = (tier) => (tier === 'performance' ? 620000 : (tier === 'high' ? 1050000 : 1550000));
  const getMobileSafariCap = (tier) => (tier === 'performance' ? 580000 : (tier === 'high' ? 960000 : 1400000));
  let baseDpr = Math.min(
    devicePixelRatio,
    isMobileResolutionBoost
      ? getMobileTierDprCap(initialResolvedTier)
      : (initialResolvedTier === 'performance' ? 1.0 : (initialResolvedTier === 'high' ? 1.25 : 2.0)),
  );
  let resScale = 1.0;
  renderer.setPixelRatio(baseDpr);
  {
    const vp0 = getViewportWH();
    renderer.setSize(vp0.w, vp0.h, false);
  }
  if (isMobileMode) renderer.domElement.style.touchAction = 'none';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Round 53: 动态室外/室内裁剪面（室外 0.22..4200 提升 14x 远景深度精度，彻底根治水面远景量化断带；进木屋自动切 0.05..120）
  const OUTDOOR_NEAR = r53Enabled ? 0.22 : 0.06;
  const OUTDOOR_FAR  = r53Enabled ? 4200 : 16000;
  const INDOOR_NEAR  = 0.05;
  const INDOOR_FAR   = 120;
  const camera = new THREE.PerspectiveCamera(BASE_ROAM_FOV, innerWidth/innerHeight, OUTDOOR_NEAR, OUTDOOR_FAR);
  camera.position.copy(CAM);
  // 必须将 camera 加入 scene，所有相机子物体（莉娜之手、埃利亚斯手、手持蓄力雪球、呼气白雾）才能被 Three.js 渲染
  scene.add(camera);

  // ── Phase 4: 3 级 Cascaded Shadow Maps (CSM, 2048², practical lambda=0.62, fade=true, maxFar=780) ──
  const csmDummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  csmDummyTex.needsUpdate = true;
  const csm = new CSM({
    maxFar: 780,
    cascades: 3,
    mode: 'practical',
    practicalModeLambda: 0.62,
    shadowMapSize: 2048,
    lightDirection: new THREE.Vector3(-SUN_DIR.x, -Math.max(SUN_DIR.y, 0.22), -SUN_DIR.z).normalize(),
    lightIntensity: 1.5,
    shadowBias: -0.00022,
    lightMargin: 180,
    lightFar: 3200,
    camera,
    parent: scene,
  });
  csm.fade = true;
  csm.updateFrustums();
  const csmBiases = [-0.00018, -0.00034, -0.00058];
  const csmNormalBiases = [0.032, 0.082, 0.20];
  csm.lights.forEach((lt, idx) => {
    lt.shadow.bias = csmBiases[idx] ?? -0.0003;
    lt.shadow.normalBias = csmNormalBiases[idx] ?? 0.08;
    lt.shadow.mapSize.set(2048, 2048);
  });
  let csmActive = true;
  const csmLightDirTmp = new THREE.Vector3();
  const moonShadowDir = new THREE.Vector3(-0.42, 0.62, 0.66).normalize();

  // ── T=0 同步并发拉起 6 路首屏必需资产（含 5.25MB 环境针叶林套件，彻底消除二级串行瀑布流）──
  let iblSystemRef = null;
  const terrainPromise = loadGlacierTerrain('./assets/terrain', {
    onProgress: (f, label) => tick(label || '正在下载冰川山谷地貌…', 0.05 + f * 0.25, { forceYield: false }),
  });
  const pbrPromise = loadScannedPBRSuite(renderer, './assets/pbr');
  const envKitPromise = loadEnvRealisticKit({ renderer, timeoutMs: 12000 });
  const iblPromise = createOfflineIBLSystem(renderer, scene, './assets/hdri', { deferSecondary: true })
    .then((sys) => { iblSystemRef = sys; return sys; });
  const cabinModelPromise = (async () => {
    try {
      if (MeshoptDecoder && MeshoptDecoder.ready) await MeshoptDecoder.ready;
      const cabinLoader = new GLTFLoader();
      cabinLoader.setMeshoptDecoder(MeshoptDecoder);
      return await cabinLoader.loadAsync(window.__CABIN_GLB || './assets/cabin_aaa.glb?v=20261225r56b1');
    } catch (aaaError) {
      console.warn('cabin_aaa.glb failed to load, using procedural cabin', aaaError);
      return null;
    }
  })();
  const heroAssetsPromise = createHeroAssetSystem({
    renderer,
    csm,
    getIndoorEnvMap: () => iblSystemRef?.getIndoorEnvTexture?.() || null,
    basePath: './assets/models/hero',
    startupBudgetMs: 1200,
    deferBackgroundStart: true,
    initialQualityTier: initialResolvedTier,
    onProgress: (done, total) => {
      const f = 0.56 + (done / Math.max(1, total)) * 0.05;
      tick(`正在装载高精 3D 英雄资产（${done}/${total}）…`, f, { forceYield: false });
    },
  });

  await tick('正在读取冰川山谷地貌…', 0.05);
  const bakedTerrain = await terrainPromise;
  markStage('terrainLoad');
  activeHeightSampler = bakedTerrain.sampleHeight;
  if (bakedTerrain.meta?.cabinSite) {
    CABIN_SITE.x = bakedTerrain.meta.cabinSite.x;
    CABIN_SITE.z = bakedTerrain.meta.cabinSite.z;
  }
  CAM.y = bakedTerrain.sampleHeight(CAM.x, CAM.z) + 1.45;
  camera.position.copy(CAM);

  const coarseHalf = bakedTerrain.meta.worldSizeX * 0.5;
  const coarse = makeGrid(COARSE_RES, bakedTerrain.meta.originX, bakedTerrain.meta.originZ, coarseHalf, 1);
  if (bakedTerrain.res === COARSE_RES && bakedTerrain.heights?.length === coarse.h.length) {
    coarse.h.set(bakedTerrain.heights);
  } else if (!bakedTerrain.bakedShadows) {
    await coarse.fill(0.05, 0.09, '正在展开远山冰川高度场…');
  }
  coarse.sample = bakedTerrain.sampleHeight;
  const fine = makeGrid(FINE_RES, 0, 60, FINE_HALF, 0);
  // Round 51 首屏革命：预烘焙阴影就绪时跳过 105 万次无效 CPU fine.h 填充（fine.sample 直接复用 bakedTerrain 16-bit 采样）
  if (!bakedTerrain.bakedShadows) {
    await fine.fill(0.09, 0.14, '正在校准峡谷微地形…');
  }
  fine.sample = bakedTerrain.sampleHeight;
  markStage('heightGrids');

  // ── place boulders cleanly on shores/foothills WITHOUT mutating baked heightfield (preserves <1mm CPU-GPU parity)
  const HEAD = { x: Math.cos(-0.28), z: Math.sin(-0.28) };       // camera's down-river look
  let crossD = 10.5;
  if (bakedTerrain.meta?.islandSite) {
    crossD = Math.hypot(bakedTerrain.meta.islandSite.x - CAM.x, bakedTerrain.meta.islandSite.z - CAM.z) - 33.0;
  } else {
    for (let d = 5; d < 170; d += 1.0){
      const x = CAM.x + HEAD.x*d, z = CAM.z + HEAD.z*d;
      if (bakedTerrain.sampleHeight(x, z) < WATER_Y - 0.05){ crossD = d; break; }
    }
  }
  const ISL = bakedTerrain.meta?.islandSite
    ? { x: bakedTerrain.meta.islandSite.x, z: bakedTerrain.meta.islandSite.z, R: 9.5, H: 2.74 }
    : { x: CAM.x + HEAD.x*(crossD+33), z: CAM.z + HEAD.z*(crossD+33), R: 9.5, H: 2.74 };

  // ── 共享主路线距离场（木屋门廊 S 弯雪径 → 桥头 → 跨河木桥 → 河心圣诞树 ISL）与非对称木屋净空 ──
  const approxBridgeStart = {
    x: CAM.x + HEAD.x * Math.max(2.0, crossD - 5.2),
    z: CAM.z + HEAD.z * Math.max(2.0, crossD - 5.2),
  };
  const cabToCamDx = CAM.x - CABIN_SITE.x;
  const cabToCamDz = CAM.z - CABIN_SITE.z;
  const cabToCamLen = Math.hypot(cabToCamDx, cabToCamDz) || 1;
  const cabFrontDir = { x: cabToCamDx / cabToCamLen, z: cabToCamDz / cabToCamLen };
  const approxCabinDoor = {
    x: CABIN_SITE.x + cabFrontDir.x * 3.8,
    z: CABIN_SITE.z + cabFrontDir.z * 3.8,
  };
  const sharedPathInfo = computeCabinPathControl2D(approxBridgeStart, CABIN_SITE, approxCabinDoor);
  const sharedCurve3D = new THREE.CatmullRomCurve3(
    sharedPathInfo.ctrl2D.map((p) => new THREE.Vector3(p.x, 0, p.y)),
    false,
    'catmullrom',
    0.45,
  );
  const cabinTrailSamples = [];
  for (let i = 0; i <= 48; i++) {
    const pt = sharedCurve3D.getPointAt(i / 48);
    cabinTrailSamples.push({ x: pt.x, z: pt.z, u: i / 48 });
  }
  const bridgeRouteSamples = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    bridgeRouteSamples.push({
      x: lerp(approxBridgeStart.x, ISL.x, u),
      z: lerp(approxBridgeStart.z, ISL.z, u),
      u,
    });
  }
  const segDist2D = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz + 1e-6), 0, 1);
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  };
  const distToMainRoutes = (x, z) => {
    let minD = Infinity;
    for (let i = 0; i < cabinTrailSamples.length - 1; i++) {
      const a = cabinTrailSamples[i], b = cabinTrailSamples[i + 1];
      const d = segDist2D(x, z, a.x, a.z, b.x, b.z);
      if (d < minD) minD = d;
    }
    const dBridge = segDist2D(x, z, approxBridgeStart.x, approxBridgeStart.z, ISL.x, ISL.z);
    if (dBridge < minD) minD = dBridge;
    return minD;
  };
  // 非对称木屋净空：保留正门前院与望向桥头/圣诞树的视线走廊（26m），背侧与侧后方收进至 14.5–18m 阶梯环抱
  const isInsideCabinClearing = (x, z, extraPad = 0) => {
    const dx = x - CABIN_SITE.x, dz = z - CABIN_SITE.z;
    const d = Math.hypot(dx, dz);
    if (!VEG_LAYOUT_V2) return d < (28 + extraPad);
    if (d < 14.5 + extraPad) return true;
    if (d > 27.5 + extraPad) return false;
    const fwd = (dx * cabFrontDir.x + dz * cabFrontDir.z) / Math.max(1e-4, d);
    // fwd=+1 (正门方向) -> 26.5m; fwd=0 (侧向) -> 18.0m; fwd=-1 (背侧) -> 14.8m
    const rad = fwd > 0
      ? lerp(18.0, 26.5, Math.pow(fwd, 0.85))
      : lerp(18.0, 14.8, Math.pow(-fwd, 0.85));
    return d < (rad + extraPad);
  };
  // 远山与中远坡宏观群落噪声遮罩（Macro Patch Mask）：整片均匀密林中留出呼吸感雪坡
  const macroForestMask = (x, z) => {
    const n1 = Math.sin(x * 0.0072 + 1.3) * Math.cos(z * 0.0065 - 0.8);
    const n2 = Math.sin((x * 0.0115 - z * 0.0092) + 2.1) * 0.55;
    const n3 = Math.cos((x * 0.0041 + z * 0.0053) - 0.4) * 0.45;
    return clamp(0.54 + (n1 + n2 + n3) * 0.34, 0.0, 1.0);
  };

  const rng = mulberry32(1337);
  const boulders = [];
  if (VEG_LAYOUT_V2) {
    // V2 岩石群落化：80 块巨石重组为 22 组「1 大带 2~3 中小」自然石簇，落位河道弯道、坡脚与林缘锚点，腾出干净雪坡留白
    const clusterTarget = 22;
    const anchors = [];
    let guardC = 0;
    while (anchors.length < clusterTarget && guardC++ < 5000) {
      const ang = rng() * Math.PI * 2;
      const r = 18 + Math.pow(rng(), 1.45) * 320;
      const x = CAM.x + Math.cos(ang) * r;
      const z = CAM.z + Math.sin(ang) * r * 0.72 - 26;
      if (Math.abs(x) > FINE_HALF - 45 || Math.abs(z - 60) > FINE_HALF - 45) continue;
      if (isInsideCabinClearing(x, z, 1.5)) continue;
      if (Math.hypot(x - CAM.x, z - CAM.z) < 15) continue;
      if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 7.5) continue;
      if (distToMainRoutes(x, z) < 5.6) continue;
      if (anchors.some((a) => Math.hypot(a.x - x, a.z - z) < 18)) continue;
      const y = bakedTerrain.sampleHeight(x, z);
      if (y < -0.35 || y > 10.5) continue;
      anchors.push({ x, z, y, r });
    }
    for (const anc of anchors) {
      if (boulders.length >= BOULDER_COUNT) break;
      const heroS = (anc.r < 34 ? 0.95 : 1.35) + rng() * (anc.r < 34 ? 0.55 : 1.35);
      boulders.push({ x: anc.x, z: anc.z, y: anc.y, s: heroS, yaw: rng() * Math.PI * 2, seed: rng() * 100, flat: 0.58 + rng() * 0.36, isClusterHero: true });
      const companions = 2 + (rng() < 0.65 ? 1 : 0);
      for (let ci = 0; ci < companions && boulders.length < BOULDER_COUNT; ci++) {
        const ca = rng() * Math.PI * 2;
        const cd = heroS * 1.15 + 0.9 + rng() * 2.4;
        const cx = anc.x + Math.cos(ca) * cd;
        const cz = anc.z + Math.sin(ca) * cd;
        if (distToMainRoutes(cx, cz) < 5.0 || isInsideCabinClearing(cx, cz, 0.5)) continue;
        const cy = bakedTerrain.sampleHeight(cx, cz);
        if (cy < -0.5 || cy > 11.0) continue;
        const cs = heroS * (0.36 + rng() * 0.38);
        boulders.push({ x: cx, z: cz, y: cy, s: cs, yaw: rng() * Math.PI * 2, seed: rng() * 100, flat: 0.55 + rng() * 0.45, isClusterHero: false });
      }
    }
  } else {
    let guard = 0;
    while (boulders.length < BOULDER_COUNT && guard++ < 6000){
      const ang = rng()*Math.PI*2;
      const r = 16 + Math.pow(rng(), 1.6)*360;
      const x = CAM.x + Math.cos(ang)*r;
      const z = CAM.z + Math.sin(ang)*r*0.7 - 30;
      if (Math.abs(x) > FINE_HALF-40 || Math.abs(z-60) > FINE_HALF-40) continue;
      // Keep hero footprints (cabin pad, cabin-to-spawn corridor, bridge & island) 100% obstacle-free
      if (Math.hypot(x - CABIN_SITE.x, z - CABIN_SITE.z) < 28) continue;
      if (Math.hypot(x - CAM.x, z - CAM.z) < 16) continue;
      if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 7.5) continue;
      const dxW = CAM.x - CABIN_SITE.x, dzW = CAM.z - CABIN_SITE.z;
      const tW = clamp(((x - CABIN_SITE.x)*dxW + (z - CABIN_SITE.z)*dzW) / (dxW*dxW + dzW*dzW + 1e-6), 0, 1);
      if (Math.hypot(x - (CABIN_SITE.x + dxW*tW), z - (CABIN_SITE.z + dzW*tW)) < 13) continue;
      const dxB = ISL.x - CAM.x, dzB = ISL.z - CAM.z;
      const tB = clamp(((x - CAM.x)*dxB + (z - CAM.z)*dzB) / (dxB*dxB + dzB*dzB + 1e-6), 0, 1);
      if (Math.hypot(x - (CAM.x + dxB*tB), z - (CAM.z + dzB*tB)) < 11) continue;
      const y = bakedTerrain.sampleHeight(x, z);
      if (y < -0.6 || y > 9) continue;
      const s = 0.35 + Math.pow(rng(), 2.2)*2.6;
      if (r < 28 && s > 1.4) continue;
      boulders.push({ x, z, y, s, yaw: rng()*Math.PI*2, seed: rng()*100, flat: 0.55+rng()*0.5 });
    }
  }

  let coarseVisM, fineVisM, coarseVisE, fineVisE;
  let coarseSkyAO = null, fineSkyAO = null;
  let shadowBakeMode = 'runtime';
  if (bakedTerrain.bakedShadows) {
    coarseVisM = bakedTerrain.bakedShadows.coarseVisM;
    coarseVisE = bakedTerrain.bakedShadows.coarseVisE;
    coarseSkyAO = bakedTerrain.bakedShadows.coarseSkyAO || null;
    fineVisM = bakedTerrain.bakedShadows.fineVisM;
    fineVisE = bakedTerrain.bakedShadows.fineVisE;
    fineSkyAO = bakedTerrain.bakedShadows.fineSkyAO || null;
    shadowBakeMode = 'prebaked';
    await tick('已秒载离线烘焙雪山光影贴图…', 0.36, { forceYield: false });
  } else {
    coarseVisM = await bakeShadowsAsync(coarse, SUN_MORN, 0.14, 0.20, '正在烘焙雪山清晨光影…');
    fineVisM   = await bakeShadowsAsync(fine,   SUN_MORN, 0.20, 0.26, '正在烘焙峡谷清晨光影…');
    coarseVisE = await bakeShadowsAsync(coarse, SUN_EVE,  0.26, 0.32, '正在烘焙远峰暮色光影…');
    fineVisE   = await bakeShadowsAsync(fine,   SUN_EVE,  0.32, 0.38, '正在烘焙河谷暮色光影…');
  }
  markStage('shadowBake');

  const texCoarse = gridTexture(coarse, coarseVisM, coarseVisE, coarseSkyAO);
  const texFine = gridTexture(fine, fineVisM, fineVisE, fineSkyAO);

  // ── 汇总已并发启动的 PBR / 夜空 IBL / 首屏 2 件核心英雄资产 ──
  await tick('正在同步扫描级冰雪 PBR 与极光天光…', 0.48, { forceYield: false });
  const [pbrSuite, iblSystem] = await Promise.all([pbrPromise, iblPromise]);
  await tick('正在配置级联阴影与大气光照…', 0.54, { forceYield: false });
  markStage('pbrAndIbl');

  const heroAssets = await heroAssetsPromise;
  await tick('正在雕刻冰川峡谷地形…', 0.615, { forceYield: false });
  markStage('heroAssets');

  // ── 3A 预烘焙无缝平铺 256² 多通道噪声图（uProcNoise）与冰川河水波纹法线图（tWaterNormal）──
  // 彻底取代地形/水面/岩石/树叶片元着色器中的每像素 Voronoi 与多层 FBM 循环（零下载字节、100% 单文件离线兼容）
  function buildSeamlessShaderMaps(size = 256) {
    const hashP = (ix, iy, p, s) => {
      const x = ((ix % p) + p) % p;
      const y = ((iy % p) + p) % p;
      const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    };
    const vnoiseP = (u, v, p, s) => {
      const fx = u * p, fy = v * p;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = hashP(ix, iy, p, s), b = hashP(ix + 1, iy, p, s);
      const c = hashP(ix, iy + 1, p, s), d = hashP(ix + 1, iy + 1, p, s);
      return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
    };
    const makeVoronoiSites = (cells, seedOff) => {
      const sx = new Float32Array(cells * cells);
      const sy = new Float32Array(cells * cells);
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const i = y * cells + x;
          sx[i] = 0.12 + 0.76 * hashP(x, y, cells, seedOff);
          sy[i] = 0.12 + 0.76 * hashP(x, y, cells, seedOff + 37);
        }
      }
      return { cells, sx, sy };
    };
    const vorSample = (u, v, vtab) => {
      const c = vtab.cells;
      const fx = u * c, fy = v * c;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const rx = fx - ix, ry = fy - iy;
      let f1 = 8, f2 = 8;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = ((iy + oy) % c + c) % c;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = ((ix + ox) % c + c) % c;
          const idx = ny * c + nx;
          const dx = ox + vtab.sx[idx] - rx;
          const dy = oy + vtab.sy[idx] - ry;
          const d = dx * dx + dy * dy;
          if (d < f1) { f2 = f1; f1 = d; }
          else if (d < f2) { f2 = d; }
        }
      }
      const d1 = Math.sqrt(f1), d2 = Math.sqrt(f2);
      return [d1, d2 - d1];
    };

    const vorCaust = makeVoronoiSites(12, 19);
    const vorCrack = makeVoronoiSites(10, 83);
    const procData = new Uint8Array(size * size * 4);
    const waterH = new Float32Array(size * size);
    const waterFoam = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = y * size + x;
        // R: 3-octave smooth periodic FBM
        const fbmR = vnoiseP(u, v, 6, 3) * 0.56 + vnoiseP(u, v, 12, 11) * 0.29 + vnoiseP(u, v, 24, 23) * 0.15;
        // G: ridged high-frequency detail
        const r1 = 1 - Math.abs(vnoiseP(u, v, 10, 41) * 2 - 1);
        const r2 = 1 - Math.abs(vnoiseP(u, v, 20, 53) * 2 - 1);
        const r3 = vnoiseP(u, v, 40, 67);
        const ridgeG = r1 * r1 * 0.48 + r2 * r2 * 0.34 + r3 * 0.18;
        // B: inverted Voronoi F1 (caustics & pebbles)
        const [d1C] = vorSample(u, v, vorCaust);
        const caustB = clamp(1.0 - d1C * 1.08, 0, 1);
        // A: Voronoi edge F2-F1 (cracks)
        const [, edgeA] = vorSample(u, v, vorCrack);
        const crackA = clamp(edgeA * 1.45, 0, 1);

        const o = idx * 4;
        procData[o]     = Math.round(clamp(fbmR, 0, 1) * 255);
        procData[o + 1] = Math.round(clamp(ridgeG, 0, 1) * 255);
        procData[o + 2] = Math.round(caustB * 255);
        procData[o + 3] = Math.round(crackA * 255);

        // Anisotropic periodic river wave heightfield
        const wh =
          vnoiseP(u, v, 4, 101) * 0.42 +
          vnoiseP(u, v, 8, 113) * 0.28 +
          vnoiseP(u, v, 16, 127) * 0.18 +
          vnoiseP(u, v, 32, 139) * 0.12;
        waterH[idx] = wh;
        waterFoam[idx] = clamp(
          vnoiseP(u, v, 8, 151) * 0.55 + vnoiseP(u, v, 20, 163) * 0.30 + caustB * 0.15,
          0, 1,
        );
      }
    }

    const waterData = new Uint8Array(size * size * 4);
    const atH = (x, y) => waterH[((y + size) % size) * size + ((x + size) % size)];
    const normStrength = 7.5;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const dx = (atH(x + 1, y) - atH(x - 1, y)) * normStrength;
        const dy = (atH(x, y + 1) - atH(x, y - 1)) * normStrength;
        const inv = 1 / Math.hypot(dx, dy, 1.0);
        const o = idx * 4;
        waterData[o]     = Math.round(clamp(-dx * inv * 0.5 + 0.5, 0, 1) * 255);
        waterData[o + 1] = Math.round(clamp(-dy * inv * 0.5 + 0.5, 0, 1) * 255);
        waterData[o + 2] = Math.round(clamp(waterH[idx], 0, 1) * 255);
        waterData[o + 3] = Math.round(waterFoam[idx] * 255);
      }
    }

    const mkTex = (arr) => {
      const tex = new THREE.DataTexture(arr, size, size, THREE.RGBAFormat);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.colorSpace = THREE.NoColorSpace;
      tex.needsUpdate = true;
      return tex;
    };
    return { procNoiseTex: mkTex(procData), waterNormalTex: mkTex(waterData) };
  }
  const { procNoiseTex, waterNormalTex } = buildSeamlessShaderMaps(256);

  // 1×1 占位纹理：室外核心区光图 & 5 处局部反射探针图集异步就绪前安全兜底
  const r52DummyValleyCoreTex = new THREE.DataTexture(new Uint8Array([255, 0, 255, 255]), 1, 1, THREE.RGBAFormat);
  r52DummyValleyCoreTex.colorSpace = THREE.NoColorSpace;
  r52DummyValleyCoreTex.needsUpdate = true;
  const r52DummyProbeAtlasTex = new THREE.DataTexture(new Uint8Array([12, 22, 42, 255]), 1, 1, THREE.RGBAFormat);
  r52DummyProbeAtlasTex.colorSpace = THREE.NoColorSpace;
  r52DummyProbeAtlasTex.needsUpdate = true;
  const r52ProbePosArr = Array.from({ length: 5 }, () => new THREE.Vector4(0, -999, 0, 1));

  // shared uniforms (same value objects across all materials)
  const U = {
    uTime:        { value: 0 },
    uR52:         { value: r52Enabled ? 1.0 : 0.0 },
    uR53:         { value: r53Enabled ? 1.0 : 0.0 },
    uR54:         { value: r54Enabled ? 1.0 : 0.0 },
    uR57Water:    { value: r57WaterEnabled ? 1.0 : 0.0 },
    uR59Mtn:      { value: r59MtnEnabled ? 1.0 : 0.0 },
    uValleyCoreMap:      { value: r52DummyValleyCoreTex },
    uValleyCoreBounds:   { value: new THREE.Vector4(-86.0, 60.0, 1.0 / 160.0, 1.0 / 128.0) },
    uHasValleyCoreMap:   { value: 0.0 },
    uValleyCoreWarmPeak: { value: 0.77 },
    uDeckBridgeMap:      { value: r52DummyValleyCoreTex },
    uDeckBridgeBounds:   { value: new THREE.Vector4(2.0, 110.0, 1.0 / 52.0, 1.0 / 28.0) },
    uHasDeckBridgeMap:   { value: 0.0 },
    uDeckBridgeWarmPeak: { value: 0.75 },
    uProbeAtlas:         { value: r52DummyProbeAtlasTex },
    uProbePos:           { value: r52ProbePosArr },
    uHasProbeAtlas:      { value: 0.0 },
    uProbeAtlasScale:    { value: 1.0 },
    uSunDir:      { value: SUN_DIR },
    uSunColor:    { value: new THREE.Vector3(1.0, 0.52, 0.27).multiplyScalar(10.5) },
    uSkyZenith:   { value: new THREE.Vector3(0.21, 0.36, 0.65) },
    uHorizonCold: { value: new THREE.Vector3(0.46, 0.55, 0.72) },
    uHorizonWarm: { value: new THREE.Vector3(1.16, 0.55, 0.22) },
    uGroundBounce:{ value: new THREE.Vector3(0.10, 0.085, 0.07) },
    uMapCoarse:   { value: texCoarse },
    uMapFine:     { value: texFine },
    uRegCoarse:   { value: new THREE.Vector3(coarse.cx, coarse.cz, coarse.half) },
    uRegFine:     { value: new THREE.Vector3(fine.cx, fine.cz, fine.half) },
    uNormalMacro: { value: bakedTerrain.normalMacroTex },
    uSplatMap:    { value: bakedTerrain.splatMapTex },
    uTerrainOrigin:{ value: new THREE.Vector2(bakedTerrain.meta.originX, bakedTerrain.meta.originZ) },
    uTerrainSize: { value: new THREE.Vector2(bakedTerrain.meta.worldSizeX, bakedTerrain.meta.worldSizeZ) },
    uTerrainRes:  { value: Number(bakedTerrain.meta?.detailMapRes) || bakedTerrain.normalMacroTex?.image?.width || bakedTerrain.res },
    uPbrSnowAlbedo:{ value: pbrSuite.snow.albedo },
    uPbrSnowNormal:{ value: pbrSuite.snow.normal_gl },
    uPbrSnowOrm:   { value: pbrSuite.snow.orm },
    uPbrRockAlbedo:{ value: pbrSuite.rock.albedo },
    uPbrRockNormal:{ value: pbrSuite.rock.normal_gl },
    uPbrRockOrm:   { value: pbrSuite.rock.orm },
    uPbrIceAlbedo: { value: pbrSuite.ice.albedo },
    uPbrIceNormal: { value: pbrSuite.ice.normal_gl },
    uPbrIceOrm:    { value: pbrSuite.ice.orm },
    uPbrWoodAlbedo:{ value: pbrSuite.wood_log.albedo },
    uPbrWoodNormal:{ value: pbrSuite.wood_log.normal_gl },
    uPbrWoodOrm:   { value: pbrSuite.wood_log.orm },
    uProcNoise:    { value: procNoiseTex },
    uCsmMap0:      { value: csmDummyTex },
    uCsmMap1:      { value: csmDummyTex },
    uCsmMap2:      { value: csmDummyTex },
    uCsmMat0:      { value: csm.lights[0].shadow.matrix },
    uCsmMat1:      { value: csm.lights[1].shadow.matrix },
    uCsmMat2:      { value: csm.lights[2].shadow.matrix },
    uCsmSplits:    { value: new THREE.Vector4(28, 110, 360, 360) },
    uCsmTexelSize: { value: 1.0 / 2048.0 },
    uCsmEnabled:   { value: 1.0 },
    uCinematicOptics: { value: QUALITY_PRESETS[initialResolvedTier]?.optics ?? 0.35 },
    uWaterY:      { value: WATER_Y },
    uWindDir:     { value: WIND },
    uWindStrength:{ value: 0.3 },
    uAurora:      { value: 1.0 },
    uVisW:        { value: new THREE.Vector2(1, 0) },
    uSeasonT:     { value: 0 },
    uGreen:       { value: 0 },
    uAutumn:      { value: 0 },
    uBloom:       { value: 0.35 },
    uSnowUp:      { value: 0 },
    uLush:          { value: 0 },
    uWinter:        { value: 1.0 },
    uTreePos:       { value: new THREE.Vector3(ISL.x, WATER_Y + 3.2, ISL.z) },
    uTreeGlow:      { value: 1.0 },
    uTreeGlowColor: { value: new THREE.Color('#ffad58') },
    uFireworkFlash: { value: new THREE.Color(0, 0, 0) },
  };
  const withU = (extra) => Object.assign({}, U, extra);
  const COMMON = SH.COMMON;

  // Round 52 Batch 2 + Round 54 Batch 2: 异步绑定室外核心区与木桥/河心平台 Cycles 光照图（支持在线与离线双路径）
  let valleyCoreLightmapReady = false;
  let deckBridgeLightmapReady = false;
  function loadValleyCoreLightmap() {
    const injectedLm = window.__LIGHTMAP_ASSETS || null;
    const cfgTex = (tex) => {
      tex.colorSpace = THREE.NoColorSpace;
      tex.flipY = false;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      return tex;
    };
    const bindTex = (tex, vcMeta) => {
      U.uValleyCoreMap.value = cfgTex(tex);
      if (vcMeta) {
        const minX = Number(vcMeta.minX ?? -86.0);
        const maxX = Number(vcMeta.maxX ?? 74.0);
        const minZ = Number(vcMeta.minZ ?? 60.0);
        const maxZ = Number(vcMeta.maxZ ?? 188.0);
        U.uValleyCoreBounds.value.set(minX, minZ, 1.0 / Math.max(maxX - minX, 1.0), 1.0 / Math.max(maxZ - minZ, 1.0));
        if (typeof vcMeta.warmPeak === 'number') U.uValleyCoreWarmPeak.value = vcMeta.warmPeak;
      }
      U.uHasValleyCoreMap.value = 1.0;
      valleyCoreLightmapReady = true;
    };
    const bindDeckTex = (tex, dbMeta) => {
      U.uDeckBridgeMap.value = cfgTex(tex);
      if (dbMeta) {
        const minX = Number(dbMeta.minX ?? 2.0);
        const maxX = Number(dbMeta.maxX ?? 54.0);
        const minZ = Number(dbMeta.minZ ?? 110.0);
        const maxZ = Number(dbMeta.maxZ ?? 138.0);
        U.uDeckBridgeBounds.value.set(minX, minZ, 1.0 / Math.max(maxX - minX, 1.0), 1.0 / Math.max(maxZ - minZ, 1.0));
        if (typeof dbMeta.warmPeak === 'number') U.uDeckBridgeWarmPeak.value = dbMeta.warmPeak;
      }
      U.uHasDeckBridgeMap.value = 1.0;
      deckBridgeLightmapReady = true;
    };
    const texLoader = new THREE.TextureLoader();
    if (injectedLm?.files?.valley_core_ao_gi) {
      texLoader.load(injectedLm.files.valley_core_ao_gi, (t) => bindTex(t, injectedLm.meta?.valleyCore));
      if (injectedLm.files.deck_bridge_ao_gi) {
        texLoader.load(injectedLm.files.deck_bridge_ao_gi, (t) => bindDeckTex(t, injectedLm.meta?.deckBridge));
      }
      return;
    }
    fetch('./assets/lightmaps/manifest.json?v=20261225r56b1')
      .then((r) => (r.ok ? r.json() : null))
      .then((mf) => {
        const fn = mf?.files?.valley_core_ao_gi;
        if (fn) texLoader.load(`./assets/lightmaps/${fn}?v=20261225r56b1`, (t) => bindTex(t, mf.valleyCore));
        const dbFn = mf?.files?.deck_bridge_ao_gi;
        if (dbFn) texLoader.load(`./assets/lightmaps/${dbFn}?v=20261225r56b1`, (t) => bindDeckTex(t, mf.deckBridge));
      })
      .catch(() => {});
  }
  loadValleyCoreLightmap();

  // Round 52 Batch 2: 绑定 5 处局部 Cycles HDR 反射探针图集到 Shader
  iblSystem.onLocalProbesReady?.((atlas) => {
    if (!atlas?.ready || !atlas.texture) return;
    U.uProbeAtlas.value = atlas.texture;
    for (let i = 0; i < 5; i++) {
      if (atlas.positions?.[i]) U.uProbePos.value[i].copy(atlas.positions[i]);
    }
    U.uProbeAtlasScale.value = atlas.isFloat ? 1.0 : 2.0;
    U.uHasProbeAtlas.value = 1.0;
  });

  // ── sky ───────────────────────────────────────────────────────────────────
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(r53Enabled ? 3600 : 12000, 48, 24),
    new THREE.ShaderMaterial({ uniforms: withU({}), vertexShader: SH.skyVert,
      fragmentShader: SH.skyFrag(COMMON), side: THREE.BackSide, depthWrite: false })
  );
  scene.add(sky);

  // ── terrain: graded grid clamped strictly to baked 16-bit heightmap domain (CPU-GPU parity < 1mm)
  await tick('正在雕刻冰川峡谷地形…', 0.56);
  // Round 59: 远山保形双次幂网格分布——中远雪山(600-2600m)顶点密度提升 2.6x，彻底告别远山钝折线剪影，近景保持 ~1.2m 精度
  const grade = r59MtnEnabled
    ? (u) => {
        const au = Math.abs(u);
        return WORLD_HALF * u * (0.064 + 0.356 * Math.pow(au, 1.85) + 0.580 * Math.pow(au, 3.65));
      }
    : (u) => WORLD_HALF * u * (0.045 + 0.955 * Math.pow(Math.abs(u), 4));
  let terrainMat = null;
  let terrain = null;
  let terrainVertexCount = 0;
  const activeTerrainSeg = initialResolvedTier === 'performance'
    ? (isMobileMode ? 260 : 300)
    : (initialResolvedTier === 'high'
      ? (r59MtnEnabled ? 320 : (r54Enabled ? 300 : 380))
      : (r59MtnEnabled ? 380 : (r54Enabled ? 340 : (r53Enabled ? 420 : 520))));
  {
    const N = activeTerrainSeg, V = N+1;
    terrainVertexCount = V * V;
    const pos = new Float32Array(V*V*3);
    const xs = new Float32Array(V), zs = new Float32Array(V);
    const minX = bakedTerrain.meta.originX - bakedTerrain.meta.worldSizeX * 0.5;
    const maxX = bakedTerrain.meta.originX + bakedTerrain.meta.worldSizeX * 0.5;
    const minZ = bakedTerrain.meta.originZ - bakedTerrain.meta.worldSizeZ * 0.5;
    const maxZ = bakedTerrain.meta.originZ + bakedTerrain.meta.worldSizeZ * 0.5;
    for (let i=0;i<V;i++){
      xs[i] = clamp(CAM.x + grade(i/N*2-1), minX, maxX);
      zs[i] = clamp(CAM.z + grade(i/N*2-1), minZ, maxZ);
    }
    let k = 0;
    for (let j=0;j<V;j++){
      const z = zs[j];
      const dzSpan = j > 0 && j < N ? (zs[j+1] - zs[j-1]) * 0.5 : 1.0;
      for (let i=0;i<V;i++){
        const x = xs[i];
        // Strictly share the exact same bilinear height sampler as CPU getGroundHeight()
        let h = bakedTerrain.sampleHeight(x, z);
        const dxSpan = i > 0 && i < N ? (xs[i+1] - xs[i-1]) * 0.5 : 1.0;
        const cellSpan = Math.max(dxSpan, dzSpan);
        // Round 53: 远景地形格距 > 2.0m 跨越弯曲河道时做 5 点保谷下沉保护，杜绝粗三角面斜拉切穿 WATER_Y 形成水面间断
        if (r53Enabled && cellSpan > 2.0) {
          const dRiver = Math.abs(z - meanderC(x));
          const hwRiver = halfWidth(x);
          if (dRiver < hwRiver * 1.08) {
            const hx = Math.min(dxSpan * 0.45, 10.0);
            const hz = Math.min(dzSpan * 0.45, 10.0);
            const hMin = Math.min(
              h,
              bakedTerrain.sampleHeight(x - hx, z),
              bakedTerrain.sampleHeight(x + hx, z),
              bakedTerrain.sampleHeight(x, z - hz),
              bakedTerrain.sampleHeight(x, z + hz)
            );
            if (hMin < WATER_Y - 0.05) {
              const centerW = 1.0 - sstep(hwRiver * 0.55, hwRiver * 1.08, dRiver);
              h = Math.min(h, lerp(h, hMin, centerW));
            }
          }
        }
        // Round 59: 柔和远山刀脊保峰（仅在真实高脊微幅保形，避免在粗网格边缘人为拉出假陡壁）
        if (r59MtnEnabled && cellSpan > 8.0 && h > 95.0) {
          const hx = Math.min(dxSpan * 0.32, 12.0);
          const hz = Math.min(dzSpan * 0.32, 12.0);
          const hMax = Math.max(
            h,
            bakedTerrain.sampleHeight(x - hx, z),
            bakedTerrain.sampleHeight(x + hx, z),
            bakedTerrain.sampleHeight(x, z - hz),
            bakedTerrain.sampleHeight(x, z + hz)
          );
          if (hMax > h + 3.0) {
            const ridgeW = sstep(95.0, 280.0, hMax) * 0.24;
            h = lerp(h, hMax, ridgeW);
          }
        }
        pos[k++] = x; pos[k++] = h; pos[k++] = z;
      }
      if ((j & 31) === 0 && (performance.now() - _lastYieldTs) >= 12) {
        await tick('正在雕刻冰川峡谷地形…', lerp(0.56, 0.63, j/V));
      }
    }
    const idx = new Uint32Array(N*N*6);
    let q = 0;
    for (let j=0;j<N;j++) for (let i=0;i<N;i++){
      const a = j*V+i, b = a+1, c = a+V, d = c+1;
      idx[q++]=a; idx[q++]=c; idx[q++]=b; idx[q++]=b; idx[q++]=c; idx[q++]=d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();

    // track line: a short walk across the silt bar in front of the camera
    let trackZ = CAM.z - 8;
    for (let z = CAM.z; z > CAM.z - 60; z -= 1){
      const y = fine.sample(CAM.x + 14, z);
      if (y > 0.08 && y < 0.55){ trackZ = z; break; }
    }
    terrainMat = new THREE.ShaderMaterial({
      uniforms: withU({
        uTrackA: { value: new THREE.Vector2(CAM.x - 6, trackZ + 2) },
        uTrackB: { value: new THREE.Vector2(CAM.x + 42, trackZ - 5) },
        uWinter: { value: 1.0 },
        uTracks: { value: null },
        uTrackReg: { value: new THREE.Vector3(fine.cx, fine.cz, fine.half) },
        uTrackTexel: { value: 1 / (initialResolvedTier === 'cinematic' ? 1536 : (isMobileMode && initialResolvedTier === 'performance' ? 512 : 1024)) },
        uTrackDispEnable: { value: (isMobileMode && initialResolvedTier === 'performance') ? 0.0 : 1.0 },
        uPaperIndent: { value: 0.0 },
        uGlintMaxDist: { value: initialResolvedTier === 'cinematic' ? 34.0 : (initialResolvedTier === 'high' ? 24.0 : 15.0) },
      }),
      vertexShader: SH.terrainVert(COMMON), fragmentShader: SH.terrainFrag(COMMON),
    });
    terrain = new THREE.Mesh(geo, terrainMat);
    terrain.frustumCulled = false;
    // 大尺度山体阴影已由 1024² 烘焙 sunVis 精确覆盖，地形仅接收 3 级 CSM 避免 76 万三角面×3 的冗余 Shadow Pass
    terrain.castShadow = false;
    terrain.receiveShadow = true;
    scene.add(terrain);
  }

  // ── water: meander-following strip ────────────────────────────────────────
  await tick('正在注入冰川河谷流水…', 0.65);
  const refrInitW = Math.max(1, (innerWidth * 0.38) | 0);
  const refrInitH = Math.max(1, (innerHeight * 0.38) | 0);
  const refrDepthTex = new THREE.DepthTexture(refrInitW, refrInitH, THREE.UnsignedIntType);
  refrDepthTex.format = THREE.DepthFormat;
  refrDepthTex.minFilter = THREE.NearestFilter;
  refrDepthTex.magFilter = THREE.NearestFilter;
  refrDepthTex.generateMipmaps = false;
  const refrRT = new THREE.WebGLRenderTarget(refrInitW, refrInitH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    depthTexture: refrDepthTex,
  });
  const waterObstaclesArr = [
    new THREE.Vector4(ISL.x, WATER_Y, ISL.z, ISL.R * 0.92),
    new THREE.Vector4(0, -999, 0, 0),
    new THREE.Vector4(0, -999, 0, 0),
    new THREE.Vector4(0, -999, 0, 0),
  ];
  const initDB = renderer.getDrawingBufferSize(new THREE.Vector2());
  const initUseRefr = !isMobileMode && (
    r54Enabled
      ? (QUALITY_PRESETS[initialResolvedTier]?.useRefraction !== false && (initialResolvedTier !== 'cinematic' || r57WaterEnabled))
      : (initialResolvedTier !== 'performance')
  );
  const waterMat = new THREE.ShaderMaterial({
    uniforms: withU({
      tRefr: { value: refrRT.texture },
      tRefrDepth: { value: refrDepthTex },
      tWaterNormal: { value: waterNormalTex },
      uResolution: { value: new THREE.Vector2(Math.max(1, initDB.x), Math.max(1, initDB.y)) },
      uInvResolution: { value: new THREE.Vector2(1 / Math.max(1, initDB.x), 1 / Math.max(1, initDB.y)) },
      uIceOn: { value: 0.0 },   // river stays liquid; ice branch kept for reference
      uUseRefraction: { value: initUseRefr ? 1.0 : 0.0 },
      uCamNear: { value: camera.near || OUTDOOR_NEAR },
      uCamFar: { value: camera.far || OUTDOOR_FAR },
      uWaterObstacles: { value: waterObstaclesArr },
    }),
    vertexShader: SH.waterVert, fragmentShader: SH.waterFrag(COMMON),
    transparent: false, depthTest: true, depthWrite: true,
    polygonOffset: r53Enabled,
    polygonOffsetFactor: r53Enabled ? -1 : 0,
    polygonOffsetUnits: r53Enabled ? -1 : 0,
  });
  let water;
  {
    // Round 54: 水平河面几何精简（54,400 面 -> 8,960 面，-84% 顶点且河道曲线与波纹法线完全一致）
    const NX = initialResolvedTier === 'performance' ? 220 : (r54Enabled ? 280 : 680);
    const NZ = initialResolvedTier === 'performance' ? 12 : (r54Enabled ? 16 : 40);
    const V = (NX+1)*(NZ+1);
    const pos = new Float32Array(V*3);
    let k = 0;
    for (let i=0;i<=NX;i++){
      const x = CAM.x + grade(i/NX*2-1);
      const m = meanderC(x);
      for (let j=0;j<=NZ;j++){
        // 扩大弯道横向余量至 ±240m 并加密横向分段，确保水面网格始终完整伸入两岸雪坡下方、杜绝弯道边缘缺口
        pos[k++] = x; pos[k++] = WATER_Y; pos[k++] = m + (j/NZ*2-1)*240;
      }
    }
    const idx = new Uint32Array(NX*NZ*6);
    let q = 0;
    for (let i=0;i<NX;i++) for (let j=0;j<NZ;j++){
      const a = i*(NZ+1)+j, b = a+1, c = a+NZ+1, d = c+1;
      idx[q++]=a; idx[q++]=b; idx[q++]=c; idx[q++]=b; idx[q++]=d; idx[q++]=c;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    water = new THREE.Mesh(geo, waterMat);
    water.name = 'GlacialRiverWater';
    water.frustumCulled = false;
    scene.add(water);
  }

  // ── instanced helpers ─────────────────────────────────────────────────────
  function instanced(baseGeo, count, mat){
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    // 浅拷贝 attributes 字典：共享底层顶点 Buffer（零显存复制），避免多空间块互相覆盖 aOffset/aParam
    geo.attributes = Object.assign({}, baseGeo.attributes);
    geo.instanceCount = count;
    const offsets = new Float32Array(count*3);
    const params = new Float32Array(count*4);
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    geo.setAttribute('aParam', new THREE.InstancedBufferAttribute(params, 4));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return { mesh, offsets, params };
  }
  const slopeAt = (x,z) => {
    const e = 2.5;
    const dx = (fine.sample(x+e,z) - fine.sample(x-e,z))/(2*e);
    const dz = (fine.sample(x,z+e) - fine.sample(x,z-e))/(2*e);
    return Math.hypot(dx, dz);
  };

  // grass blades（P0：COUNT=0 时彻底跳过，避免创建零实例 ShaderMaterial 与死对象）
  await tick('正在铺设河岸冬霜卵石…', 0.67);
  if (GRASS_COUNT > 0) {
    const bladeGeo = new THREE.BufferGeometry();
    const segs = 3, w0 = 0.045;
    const bp = [], bn = [], bi = [];
    for (let s=0;s<=segs;s++){
      const t = s/segs, w = w0*(1-t*0.85);
      bp.push(-w, t, 0,  w, t, 0);
      bn.push(0,0,1, 0,0,1);
    }
    for (let s=0;s<segs;s++){
      const a = s*2;
      bi.push(a, a+1, a+2, a+1, a+3, a+2);
    }
    bladeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bp), 3));
    bladeGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bn), 3));
    bladeGeo.setIndex(bi);
    const mat = new THREE.ShaderMaterial({
      uniforms: withU({}), vertexShader: SH.grassVert(COMMON), fragmentShader: SH.grassFrag(COMMON),
      side: THREE.DoubleSide });
    const { mesh, offsets, params } = instanced(bladeGeo, GRASS_COUNT, mat);
    const grng = mulberry32(99);
    let n = 0, tries = 0;
    while (n < GRASS_COUNT && tries++ < GRASS_COUNT*10){
      const ang = grng()*Math.PI*2;
      const r = 1.2 + Math.pow(grng(), 2.1)*95;
      const x = CAM.x + Math.cos(ang)*r;
      const z = CAM.z + Math.sin(ang)*r;
      const y = fine.sample(x, z);
      if (y < WATER_Y+0.32 || y > WATER_Y+30) continue;
      if (slopeAt(x, z) > 0.45) continue;
      vnoised(x*0.045+7, z*0.045+7);
      if (ND_n < 0.40) continue;
      offsets[n*3]=x; offsets[n*3+1]=y-0.01; offsets[n*3+2]=z;
      params[n*4]   = 0.14 + grng()*0.32;
      params[n*4+1] = grng()*Math.PI*2;
      params[n*4+2] = grng()*20;
      params[n*4+3] = grng();
      n++;
    }
    mesh.geometry.instanceCount = n;
    scene.add(mesh);
    mesh.userData.noRefr = true;

    // dew droplets sitting on blade tips
    if (DEW_COUNT > 0 && n > 0) {
      const dewPos = new Float32Array(DEW_COUNT*3);
      const dewSeed = new Float32Array(DEW_COUNT);
      for (let i=0;i<DEW_COUNT;i++){
        const j = (grng()*n)|0;
        dewPos[i*3]   = offsets[j*3] + (grng()-0.5)*0.05;
        dewPos[i*3+1] = offsets[j*3+1] + params[j*4]*(0.7+grng()*0.3);
        dewPos[i*3+2] = offsets[j*3+2] + (grng()-0.5)*0.05;
        dewSeed[i] = grng();
      }
      const dewGeo = new THREE.BufferGeometry();
      dewGeo.setAttribute('position', new THREE.BufferAttribute(dewPos, 3));
      dewGeo.setAttribute('aSeed', new THREE.BufferAttribute(dewSeed, 1));
      const dew = new THREE.Points(dewGeo, new THREE.ShaderMaterial({
        uniforms: withU({}), vertexShader: SH.dewVert(COMMON), fragmentShader: SH.dewFrag(COMMON),
        transparent: true, depthWrite: false }));
      dew.frustumCulled = false; dew.renderOrder = 3; dew.userData.noRefr = true;
      scene.add(dew);
    }
  }

  // pebbles (shore + underwater，采用 20 面低模 + 按画质分档控制数量并开启精确包围球裁剪，高画质直省 31 万+ 碎石面)
  {
    const activePebbleCount = initialResolvedTier === 'performance'
      ? 1200
      : (initialResolvedTier === 'high' ? 2400 : 4500);
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: withU({}), vertexShader: SH.rockVert(COMMON, false), fragmentShader: SH.rockFrag(COMMON) });
    const { mesh, offsets, params } = instanced(geo, activePebbleCount, mat);
    const prng = mulberry32(555);
    let n = 0, tries = 0;
    while (n < activePebbleCount && tries++ < activePebbleCount*10){
      const ang = prng()*Math.PI*2;
      const r = 1.5 + Math.pow(prng(), 1.9)*70;
      const x = CAM.x + Math.cos(ang)*r;
      const z = CAM.z + Math.sin(ang)*r;
      const y = fine.sample(x, z);
      // 仅在水线窄带 [-0.7, +0.32m] 铺设冰缘碎石，既自然过渡水陆交界，又保持岸上积雪纯净无杂点
      if (y < WATER_Y-0.7 || y > WATER_Y+0.32) continue;
      if (slopeAt(x, z) > 0.5) continue;
      const s = 0.02 + Math.pow(prng(), 2.5)*0.10;
      offsets[n*3]=x; offsets[n*3+1]=y + s*0.25; offsets[n*3+2]=z;
      params[n*4]=s; params[n*4+1]=prng()*Math.PI*2; params[n*4+2]=prng()*100; params[n*4+3]=0.45+prng()*0.35;
      n++;
    }
    mesh.geometry.instanceCount = n;
    mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(CAM.x, WATER_Y, CAM.z), 74);
    mesh.frustumCulled = true;
    scene.add(mesh);
  }

  // 加载 Hyper3D Gen-2.5-High + Blender 烘焙写实北欧压雪云杉林与覆雪花岗岩巨石套件（失败自动回退程序化）
  const envKit = await envKitPromise;
  window.__dbg = window.__dbg || {};
  window.__dbg.envKit = envKit ? {
    loadedCount: envKit.loadedCount,
    v5TreesReady: !!envKit.v5TreesReady,
    spruceTall: envKit.spruceTall?.tris || null,
    firBroad: envKit.firBroad?.tris || null,
    spruceAncient: envKit.spruceAncient?.tris || null,
    saplingLean: envKit.saplingLean?.tris || null,
    snowBoulder: envKit.snowBoulder?.tris || null,
  } : null;

  // boulders（优先使用 Hyper3D 写实覆雪北欧花岗岩巨石 InstancedMesh，高/流畅档启用 LOD1 减面 + 包围球视锥裁剪）
  {
    const bKit = envKit?.snowBoulder;
    const useRealBoulder = !!(bKit && bKit.lods?.length);
    const geo = useRealBoulder
      ? (initialResolvedTier === 'cinematic' ? bKit.lods[0] : (bKit.lods[1] || bKit.lods[0]))
      : new THREE.IcosahedronGeometry(1, 2);
    const mat = useRealBoulder
      ? new THREE.ShaderMaterial({
          uniforms: withU({
            uMap: { value: bKit.map },
            uNormalMap: { value: bKit.normalMap },
            uOrmMap: { value: bKit.ormMap },
          }),
          vertexShader: SH.envBoulderVert(COMMON),
          fragmentShader: SH.envBoulderFrag(COMMON),
        })
      : new THREE.ShaderMaterial({
          uniforms: withU({}),
          vertexShader: SH.rockVert(COMMON, true),
          fragmentShader: SH.rockFrag(COMMON),
        });
    const { mesh, offsets, params } = instanced(geo, boulders.length, mat);
    let bMinX = Infinity, bMinY = Infinity, bMinZ = Infinity;
    let bMaxX = -Infinity, bMaxY = -Infinity, bMaxZ = -Infinity;
    boulders.forEach((b, i) => {
      const oy = b.y + (useRealBoulder ? -0.02 : b.s * 0.12);
      const sc = b.s * (useRealBoulder ? 1.15 : 1.0);
      offsets[i*3]=b.x; offsets[i*3+1]=oy; offsets[i*3+2]=b.z;
      params[i*4]=sc; params[i*4+1]=b.yaw; params[i*4+2]=b.seed; params[i*4+3]=b.flat;
      if (b.x - sc < bMinX) bMinX = b.x - sc;
      if (b.x + sc > bMaxX) bMaxX = b.x + sc;
      if (oy - sc < bMinY) bMinY = oy - sc;
      if (oy + sc * 2 > bMaxY) bMaxY = oy + sc * 2;
      if (b.z - sc < bMinZ) bMinZ = b.z - sc;
      if (b.z + sc > bMaxZ) bMaxZ = b.z + sc;
    });
    if (boulders.length > 0 && Number.isFinite(bMinX)) {
      mesh.geometry.boundingSphere = new THREE.Sphere(
        new THREE.Vector3((bMinX + bMaxX) * 0.5, (bMinY + bMaxY) * 0.5, (bMinZ + bMaxZ) * 0.5),
        Math.hypot((bMaxX - bMinX) * 0.5, (bMaxY - bMinY) * 0.5, (bMaxZ - bMinZ) * 0.5) + 4.0,
      );
      mesh.frustumCulled = true;
    }
    scene.add(mesh);
  }

  // wildflowers
  if (FLOWER_COUNT > 0) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI/2).translate(0, 1.0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: withU({}), vertexShader: SH.flowerVert(COMMON), fragmentShader: SH.flowerFrag(COMMON),
      side: THREE.DoubleSide });
    const { mesh, offsets, params } = instanced(geo, FLOWER_COUNT, mat);
    const frng = mulberry32(2024);
    let n = 0, tries = 0;
    while (n < FLOWER_COUNT && tries++ < FLOWER_COUNT*12){
      const ang = frng()*Math.PI*2;
      const r = 3 + Math.pow(frng(), 1.5)*42;
      const x = CAM.x + Math.cos(ang)*r;
      const z = CAM.z + Math.sin(ang)*r;
      const y = fine.sample(x, z);
      if (y < WATER_Y+0.34 || y > WATER_Y+20) continue;
      if (slopeAt(x, z) > 0.4) continue;
      vnoised(x*0.2+3, z*0.2+3);
      if (ND_n < 0.55) continue;
      offsets[n*3]=x; offsets[n*3+1]=y; offsets[n*3+2]=z;
      params[n*4]=0.05+frng()*0.06; params[n*4+1]=frng()*Math.PI*2; params[n*4+2]=frng()*20; params[n*4+3]=frng();
      n++;
    }
    mesh.geometry.instanceCount = n;
    mesh.userData.noRefr = true;
    scene.add(mesh);
  }

  // ice shelves along shorelines（严格落位在水侧近岸并配合片元水体掩码与径向羽化，彻底杜绝跨岸多边形穿帮）
  {
    const base = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI/2);
    const posAttr = base.getAttribute('position');
    const irng = mulberry32(31415);
    for (let i=0;i<posAttr.count;i++){
      const px = posAttr.getX(i), pz = posAttr.getZ(i);
      const rr = Math.hypot(px, pz);
      if (rr > 0.5){ const j = 0.86 + irng()*0.24; posAttr.setX(i, px*j); posAttr.setZ(i, pz*j); }
    }
    base.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: withU({}), vertexShader: SH.iceVert(COMMON), fragmentShader: SH.iceFrag(COMMON),
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const MAX_ICE = 360;
    const { mesh, offsets, params } = instanced(base, MAX_ICE, mat);
    let n = 0;
    for (let x = CAM.x - 320; x < CAM.x + 650 && n < MAX_ICE; x += 5){
      const m = meanderC(x);
      for (const side of [-1, 1]){
        for (let d = 8; d < 130; d += 2.2){
          const z = m + side*d;
          const y = fine.sample(x, z);
          if (y > WATER_Y - 0.02){
            // 向水体侧退回 1.6m 采样，确保冰缘浮片中心与外缘主体位于水面之上而非骑跨干雪岸坡
            const wz = z - side * 1.8;
            const wy = fine.sample(x, wz);
            if (wy <= WATER_Y - 0.05 && wy >= WATER_Y - 0.72){
              const visHere = (() => {
                const fx = clamp((x-(fine.cx-fine.half))/fine.step, 0, fine.res-1.01);
                const fz = clamp((wz-(fine.cz-fine.half))/fine.step, 0, fine.res-1.01);
                return fineVisM[(fz|0)*fine.res + (fx|0)];
              })();
              const nearCore = Math.hypot(x - CAM.x, wz - CAM.z) < 95;
              if ((visHere < 0.78 || nearCore) && irng() < (nearCore ? 0.65 : 0.48) && n < MAX_ICE){
                const ix = x + (irng()-0.5)*1.2;
                const iz = wz + (irng()-0.5)*0.9;
                if (fine.sample(ix, iz) <= WATER_Y - 0.04) {
                  offsets[n*3]=ix;
                  offsets[n*3+1]=WATER_Y + 0.012;
                  offsets[n*3+2]=iz;
                  params[n*4]=0.65+irng()*1.15; params[n*4+1]=irng()*Math.PI*2;
                  params[n*4+2]=irng()*40; params[n*4+3]=(irng()-0.5)*0.025;
                  n++;
                }
              }
            }
            break;
          }
        }
      }
    }
    mesh.name = 'ShoreIceShelves';
    mesh.geometry.instanceCount = n;
    mesh.renderOrder = 1;
    mesh.userData.noRefr = true;
    scene.add(mesh);
  }

  // Phase 2：冰河贴地漂移冷雾带（单 Draw Call InstancedMesh，近处 <9m 自动淡出不糊脸）
  {
    const mistCount = initialResolvedTier === 'performance' ? 14 : 26;
    const planeGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const mistMat = new THREE.ShaderMaterial({
      uniforms: withU({}),
      vertexShader: SH.riverMistVert(COMMON),
      fragmentShader: SH.riverMistFrag(COMMON),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const { mesh: rMist, offsets: rmOff, params: rmPar } = instanced(planeGeo, mistCount, mistMat);
    const mrng = mulberry32(88421);
    for (let i = 0; i < mistCount; i++) {
      const tSpan = (i + mrng() * 0.65) / mistCount;
      const mx = CAM.x - 120 + tSpan * 310;
      const mz = meanderC(mx) + (mrng() - 0.5) * 34;
      rmOff[i * 3] = mx;
      rmOff[i * 3 + 1] = WATER_Y + 0.08;
      rmOff[i * 3 + 2] = mz;
      rmPar[i * 4] = 24 + mrng() * 24;    // width 24~48m
      rmPar[i * 4 + 1] = 2.6 + mrng() * 2.2; // height 2.6~4.8m
      rmPar[i * 4 + 2] = mrng();
      rmPar[i * 4 + 3] = 0.65 + mrng() * 0.7;
    }
    rMist.frustumCulled = false;
    rMist.renderOrder = 3;
    rMist.userData.noRefr = true;
    scene.add(rMist);
  }

  // driftwood（Round 15 A2：精简写实覆雪河岸浮木至 4 处，远离出生点/木屋/河心岛主视线）
  {
    const dKit = envKit?.shoreDriftwood;
    const useRealDrift = !!(dKit && dKit.lods?.length);
    if (useRealDrift) {
      const geo = initialResolvedTier === 'performance' ? (dKit.lods[1] || dKit.lods[0]) : dKit.lods[0];
      const mat = new THREE.ShaderMaterial({
        uniforms: withU({
          uMap: { value: dKit.map },
          uNormalMap: { value: dKit.normalMap },
          uOrmMap: { value: dKit.ormMap },
        }),
        vertexShader: SH.envBoulderVert(COMMON),
        fragmentShader: SH.envBoulderFrag(COMMON),
      });
      const drng = mulberry32(99104);
      const driftTarget = VEG_LAYOUT_V2 ? 7 : 4;
      const spots = [];
      for (let k = 0; k < 420 && spots.length < driftTarget; k++) {
        const dx = CAM.x - 105 + drng() * 235;
        const m = meanderC(dx);
        const side = drng() < 0.5 ? -1 : 1;
        for (let d = 10; d < 75; d += 2.0) {
          const dz = m + side * d;
          const dy = fine.sample(dx, dz);
          if (dy >= WATER_Y + 0.14 && dy <= WATER_Y + 1.35) {
            const clearCabin = VEG_LAYOUT_V2 ? !isInsideCabinClearing(dx, dz, 1.0) : (Math.hypot(dx - CABIN_SITE.x, dz - CABIN_SITE.z) > 28);
            const clearRoute = VEG_LAYOUT_V2 ? (distToMainRoutes(dx, dz) > 5.2) : true;
            if (Math.hypot(dx - CAM.x, dz - CAM.z) > 22 && clearCabin && clearRoute && Math.hypot(dx - ISL.x, dz - ISL.z) > ISL.R + 12) {
              if (spots.every((s) => Math.hypot(s.x - dx, s.z - dz) > (VEG_LAYOUT_V2 ? 22 : 32))) {
                spots.push({ x: dx, y: dy - 0.08, z: dz, s: 0.62 + drng() * 0.30, yaw: drng() * Math.PI * 2, seed: drng() * 100 });
              }
            }
            break;
          }
        }
      }
      window.__dbg = window.__dbg || {};
      window.__dbg._shoreDriftwoodCount = spots.length;
      if (spots.length) {
        const { mesh, offsets, params } = instanced(geo, spots.length, mat);
        spots.forEach((sp, i) => {
          offsets[i * 3] = sp.x; offsets[i * 3 + 1] = sp.y; offsets[i * 3 + 2] = sp.z;
          params[i * 4] = sp.s; params[i * 4 + 1] = sp.yaw; params[i * 4 + 2] = sp.seed; params[i * 4 + 3] = 0.92;
        });
        scene.add(mesh);
      }
    } else {
      const mat = new THREE.ShaderMaterial({
        uniforms: withU({}), vertexShader: SH.woodVert, fragmentShader: SH.woodFrag(COMMON) });
      const logs = [
        { x: CAM.x - 34, z: CAM.z - 22, len: 2.6, r: 0.08, rotY: 2.1, rotZ: -0.04 },
        { x: CAM.x + 36, z: CAM.z - 28, len: 3.2, r: 0.10, rotY: 1.1, rotZ: 0.05 },
      ];
      for (const L of logs){
        const y = fine.sample(L.x, L.z);
        const g = new THREE.CylinderGeometry(L.r*0.7, L.r, L.len, 7, 1);
        const mesh = new THREE.Mesh(g, mat);
        mesh.position.set(L.x, y + L.r*0.6, L.z);
        mesh.rotation.set(Math.PI/2 + L.rotZ, L.rotY, 0);
        scene.add(mesh);
      }
    }
  }

  // ── mist & snow plumes ────────────────────────────────────────────────────
  await tick('正在凝聚山谷薄雾…', 0.69);
  function mistField(count, place, gain, wrapX0, wrapSpan){
    const base = new THREE.PlaneGeometry(2, 2);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes = base.attributes;
    geo.instanceCount = count;
    const centers = new Float32Array(count*3);
    const params = new Float32Array(count*4);
    for (let i=0;i<count;i++) place(i, centers, params);
    geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3));
    geo.setAttribute('aParam', new THREE.InstancedBufferAttribute(params, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: withU({ uMistGain: { value: gain }, uWrapX: { value: new THREE.Vector2(wrapX0, wrapSpan) } }),
      vertexShader: SH.mistVert(COMMON), fragmentShader: SH.mistFrag(COMMON),
      transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.userData.noRefr = true;
    return mesh;
  }
  const mrng = mulberry32(777);
  scene.add(mistField(MIST_COUNT, (i, c, p) => {
    // 避开河心岛与木屋 185m 视线走廊，仅在远谷深处轻柔漂浮，彻底消除小岛望远景发糊
    const x = ISL.x + 190 + Math.pow(mrng(), 0.78) * 1650;
    const m = meanderC(x);
    c[i*3]=x; c[i*3+1]=3.5+mrng()*11.0; c[i*3+2]=m+(mrng()-0.5)*160;
    p[i*4]=65+mrng()*120; p[i*4+1]=9+mrng()*16; p[i*4+2]=mrng()*10; p[i*4+3]=1.0+mrng()*1.8;
  }, 0.055, ISL.x + 175, 1850));
  // wind-blown snow plumes along high ridges
  if (PLUME_COUNT > 0) {
    const peaks = [];
    for (let t=0; t<4000 && peaks.length < PLUME_COUNT; t++){
      const x = (mrng()*2-1)*3200;
      const z = (mrng()*2-1)*3800;
      const y = coarse.sample(x, z);
      if (y > 1450 && (peaks.length===0 || peaks.every(p => Math.hypot(p.x-x, p.z-z) > 500))) peaks.push({x, z, y});
    }
    if (peaks.length > 0) {
      scene.add(mistField(peaks.length, (i, c, p) => {
        const pk = peaks[i];
        c[i*3]=pk.x; c[i*3+1]=pk.y+25+mrng()*30; c[i*3+2]=pk.z;
        p[i*4]=90+mrng()*120; p[i*4+1]=14+mrng()*18; p[i*4+2]=mrng()*10; p[i*4+3]=1.0+mrng()*1.5;
      }, 0.30, -3600, 7200));
    }
  }

  // ── drifting motes (pollen low / snow crystals) & insects ────────────────
  const moteCenterU = { value: new THREE.Vector3(CAM.x, 4.5, CAM.z - 25) };
  if (MOTE_COUNT > 0 || INSECT_COUNT > 0) {
    const prng = mulberry32(424242);
    if (MOTE_COUNT > 0) {
      const pos = new Float32Array(MOTE_COUNT*3);
      const seed = new Float32Array(MOTE_COUNT);
      for (let i=0;i<MOTE_COUNT;i++){
        pos[i*3]   = CAM.x + (prng()*2-1)*60;
        pos[i*3+1] = WATER_Y + 0.3 + prng()*8;
        pos[i*3+2] = CAM.z + (prng()*2-1)*60 - 25;
        seed[i] = prng();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      const motes = new THREE.Points(geo, new THREE.ShaderMaterial({
        uniforms: withU({ uMoteCenter: moteCenterU }),
        vertexShader: SH.moteVert(COMMON), fragmentShader: SH.moteFrag(COMMON),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      motes.frustumCulled = false; motes.renderOrder = 3; motes.userData.noRefr = true;
      scene.add(motes);
    }

    if (INSECT_COUNT > 0) {
      const ipos = new Float32Array(INSECT_COUNT*3);
      const iseed = new Float32Array(INSECT_COUNT);
      let n = 0, tries = 0;
      while (n < INSECT_COUNT && tries++ < 2400){
        const x = CAM.x + (prng()*2-1)*42;
        const z = CAM.z + (prng()*2-1)*42 - 12;
        const y = fine.sample(x, z);
        if (y > WATER_Y+0.8 || y < WATER_Y-1.2) continue;
        ipos[n*3]=x; ipos[n*3+1]=WATER_Y+0.25+prng()*1.1; ipos[n*3+2]=z;
        iseed[n]=prng(); n++;
      }
      if (n > 0) {
        const igeo = new THREE.BufferGeometry();
        igeo.setAttribute('position', new THREE.BufferAttribute(ipos.slice(0, n*3), 3));
        igeo.setAttribute('aSeed', new THREE.BufferAttribute(iseed.slice(0, n), 1));
        const insects = new THREE.Points(igeo, new THREE.ShaderMaterial({
          uniforms: withU({}), vertexShader: SH.insectVert(COMMON), fragmentShader: SH.insectFrag(COMMON),
          transparent: true, depthWrite: false }));
        insects.frustumCulled = false; insects.renderOrder = 3; insects.userData.noRefr = true;
        scene.add(insects);
      }
    }
  }

  // ── birds circling over the valley ────────────────────────────────────────
  const BIRD_COUNT = 0;
  if (BIRD_COUNT > 0) {
    const brng = mulberry32(606);
    const geo = new THREE.PlaneGeometry(1, 0.34).rotateX(-Math.PI/2);
    const mat = new THREE.ShaderMaterial({
      uniforms: withU({}), vertexShader: SH.birdVert(COMMON), fragmentShader: SH.birdFrag(COMMON),
      side: THREE.DoubleSide });
    const { mesh, offsets, params } = instanced(geo, BIRD_COUNT, mat);
    for (let i = 0; i < BIRD_COUNT; i++){
      const cx = CAM.x - 80 + brng()*520;
      const cz = meanderC(cx) + (brng()-0.5)*240;
      const cy = Math.max(coarse.sample(cx, cz) + 40, 45) + brng()*90;
      offsets[i*3]=cx; offsets[i*3+1]=cy; offsets[i*3+2]=cz;
      params[i*4]   = 25 + brng()*60;                            // orbit radius
      params[i*4+1] = (brng() < 0.5 ? -1 : 1)*(0.06 + brng()*0.10);
      params[i*4+2] = brng()*Math.PI*2;
      params[i*4+3] = 0.7 + brng()*0.5;                          // wingspan
    }
    mesh.userData.noRefr = true;
    scene.add(mesh);
  }

  // ── fish-rise rings on calm pools ─────────────────────────────────────────
  {
    const rrng = mulberry32(909);
    const spots = [];
    for (let i = 0; i < 6000 && spots.length < 0; i++){
      const x = CAM.x - 80 + rrng()*260;
      const z = meanderC(x) + (rrng()*2 - 1)*halfWidth(x)*0.8;
      if (fine.sample(x, z) < WATER_Y - 0.5 && slopeAt(x, z) < 0.15) spots.push({ x, z });
    }
    if (spots.length){
      const geo = new THREE.PlaneGeometry(1, 1);
      const mat = new THREE.ShaderMaterial({
        uniforms: withU({}), vertexShader: SH.ringVert(COMMON), fragmentShader: SH.ringFrag(COMMON),
        transparent: true, depthWrite: false });
      const { mesh, offsets, params } = instanced(geo, spots.length, mat);
      spots.forEach((s, i) => {
        offsets[i*3]=s.x; offsets[i*3+1]=WATER_Y + 0.015; offsets[i*3+2]=s.z;
        params[i*4]=2.2 + rrng()*1.8; params[i*4+1]=rrng()*10; params[i*4+2]=0.10 + rrng()*0.08; params[i*4+3]=0;
      });
      mesh.renderOrder = 2;
      mesh.userData.noRefr = true;
      scene.add(mesh);
    }
  }

  // ── splash droplets where the river is lively ─────────────────────────────
  {
    const srng = mulberry32(8088);
    const anchors = [];
    for (let x = CAM.x - 120; x < CAM.x + 220 && anchors.length < 0; x += 1.6){
      const m = meanderC(x);
      for (const side of [-1, 1]){
        for (let d = 6; d < 140; d += 1.8){
          const z = m + side*d;
          const y = fine.sample(x, z);
          if (y > WATER_Y - 0.05){
            if (y < WATER_Y + 0.06){
              const rapid = clamp(slopeAt(x, z)*2.0, 0, 1);
              if (srng() < 0.20 + rapid*0.55){
                anchors.push({ x: x + (srng()-0.5), z: z + (srng()-0.5),
                  rate: 0.5 + srng()*0.9, h: 0.05 + rapid*0.22 + srng()*0.06, spread: 0.15 + srng()*0.4 });
              }
            }
            break;
          }
        }
      }
    }
    for (const b of boulders){
      if (b.y > WATER_Y - 0.6 && b.y < WATER_Y + 0.1 && anchors.length < 0){
        for (let k = 0; k < 6; k++){
          const a = srng()*Math.PI*2;
          anchors.push({ x: b.x + Math.cos(a)*b.s*1.1, z: b.z + Math.sin(a)*b.s*1.1,
            rate: 0.7 + srng()*0.9, h: 0.10 + srng()*0.18, spread: 0.2 + srng()*0.4 });
        }
      }
    }
    if (anchors.length){
      const pos = new Float32Array(anchors.length*3);
      const par = new Float32Array(anchors.length*4);
      anchors.forEach((s, i) => {
        pos[i*3]=s.x; pos[i*3+1]=WATER_Y + 0.03; pos[i*3+2]=s.z;
        par[i*4]=srng()*100; par[i*4+1]=s.rate; par[i*4+2]=s.h; par[i*4+3]=s.spread;
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aParam', new THREE.BufferAttribute(par, 4));
      const splashes = new THREE.Points(geo, new THREE.ShaderMaterial({
        uniforms: withU({}), vertexShader: SH.splashVert(COMMON), fragmentShader: SH.splashFrag(COMMON),
        transparent: true, depthWrite: false }));
      splashes.frustumCulled = false; splashes.renderOrder = 3; splashes.userData.noRefr = true;
      scene.add(splashes);
    }
  }

  // ── trees & V2 understory: 3-tier LOD + spatial chunk frustum culling + Year 5 sparse linkage ──
  const year5VegChunks = [];
  let year5DeadfallMesh = null;
  let activeVegYear = 1;
  const applyVegetationYear = (year) => {
    activeVegYear = Number(year) || 1;
    const isY5 = VEG_LAYOUT_V2 && VEG_YEAR5_SPARSE && activeVegYear >= 5;
    for (let i = 0; i < year5VegChunks.length; i++) {
      const ch = year5VegChunks[i];
      if (ch.mesh?.geometry) {
        ch.mesh.geometry.instanceCount = isY5 ? ch.year5Count : ch.fullCount;
      }
    }
    if (year5DeadfallMesh) {
      year5DeadfallMesh.visible = isY5;
    }
    if (window.__dbg?.vegV2Stats) {
      window.__dbg.vegV2Stats.activeYear = activeVegYear;
      window.__dbg.vegV2Stats.year5SparseActive = isY5;
    }
  };

  await tick('正在种植初雪针叶松林…', 0.71);
  {
    const trng = mulberry32(4242);
    const arch = ARCHETYPES.map(A => ({ lods: makeTreeLODGeometries(A.seed, A.P), A, list: [] }));
    const [SPRUCE, FIR, PINE, SAPLING] = [0, 1, 2, 3];
    const shrubList = [];
    const fallenBranchList = [];
    const year5DeadfallList = [];
    const winterTuftList = [];
    const heroNearTrees = [];

    const distToCore = (x, z) => Math.min(
      Math.hypot(x - CAM.x, z - CAM.z),
      Math.hypot(x - CABIN_SITE.x, z - CABIN_SITE.z),
      Math.hypot(x - ISL.x, z - ISL.z),
    );

    if (VEG_LAYOUT_V2) {
      // ── V2 方法论 1：主路线两侧非等距簇团锚点（路心 < 4.5m 100% 留空，两侧 5.2–15.5m 成簇围合，簇距 13–24m 留 6–12m 透气缺口）──
      const routeAnchors = [];
      const collectRouteAnchors = (samples, minU, maxU) => {
        let accum = 4.0 + trng() * 5.0;
        let nextGap = 13.0 + trng() * 11.0;
        for (let i = 1; i < samples.length; i++) {
          const prev = samples[i - 1], cur = samples[i];
          const segL = Math.hypot(cur.x - prev.x, cur.z - prev.z);
          accum += segL;
          if (cur.u < minU || cur.u > maxU) continue;
          if (accum >= nextGap) {
            accum = 0;
            nextGap = 13.0 + trng() * 11.0; // 非等距 13–24m 间距
            const tx = (cur.x - prev.x) / Math.max(1e-4, segL);
            const tz = (cur.z - prev.z) / Math.max(1e-4, segL);
            const nx = -tz, nz = tx;
            // 每处随机放在单侧或错位双侧，绝不对等排树
            const sides = trng() < 0.35 ? [-1, 1] : [trng() < 0.5 ? -1 : 1];
            for (const side of sides) {
              const off = 6.4 + trng() * 8.2;
              const ax = cur.x + nx * side * off + (trng() - 0.5) * 2.2;
              const az = cur.z + nz * side * off + (trng() - 0.5) * 2.2;
              if (distToMainRoutes(ax, az) < 5.2) continue;
              if (isInsideCabinClearing(ax, az, 0.5)) continue;
              if (Math.hypot(ax - ISL.x, az - ISL.z) < ISL.R + 9.0) continue;
              if (Math.hypot(ax - CAM.x, az - CAM.z) < 9.5) continue;
              const ay = bakedTerrain.sampleHeight(ax, az);
              if (ay < WATER_Y + 0.55 || ay > WATER_Y + 32 || slopeAt(ax, az) > 0.42) continue;
              routeAnchors.push({ x: ax, y: ay, z: az });
            }
          }
        }
      };
      collectRouteAnchors(cabinTrailSamples, 0.08, 0.90);
      collectRouteAnchors(bridgeRouteSamples, 0.06, 0.42);

      // 额外在木屋背侧与侧后方（15–24m 环带）布置阶梯林缘锚点，把木屋自然抱进雪谷
      for (let ci = 0; ci < 9; ci++) {
        const backBase = Math.atan2(-cabFrontDir.z, -cabFrontDir.x);
        const ang = backBase + (ci / 8 - 0.5) * Math.PI * 1.18 + (trng() - 0.5) * 0.22;
        const r = 16.5 + trng() * 7.5;
        const ax = CABIN_SITE.x + Math.cos(ang) * r;
        const az = CABIN_SITE.z + Math.sin(ang) * r;
        if (distToMainRoutes(ax, az) < 5.0 || isInsideCabinClearing(ax, az, 0.2)) continue;
        const ay = bakedTerrain.sampleHeight(ax, az);
        if (ay < WATER_Y + 0.55 || ay > WATER_Y + 35 || slopeAt(ax, az) > 0.44) continue;
        routeAnchors.push({ x: ax, y: ay, z: az, isCabinHug: true });
      }

      // 为每个簇团锚点组合：1~2 棵大树 + 1~2 株微倾幼冷杉 + 2~3 丛雪灌木 + 0~1 根倒木 + 2~3 簇枯草落针
      for (const anc of routeAnchors) {
        const bigN = anc.isCabinHug ? (1 + (trng() < 0.65 ? 1 : 0)) : (1 + (trng() < 0.45 ? 1 : 0));
        for (let bi = 0; bi < bigN; bi++) {
          const ba = trng() * Math.PI * 2;
          const bd = bi === 0 ? 0 : (2.6 + trng() * 2.8);
          const bx = anc.x + Math.cos(ba) * bd;
          const bz = anc.z + Math.sin(ba) * bd;
          if (distToMainRoutes(bx, bz) < 5.0 || isInsideCabinClearing(bx, bz, 0.2)) continue;
          const by = bakedTerrain.sampleHeight(bx, bz);
          if (by < WATER_Y + 0.55 || slopeAt(bx, bz) > 0.45) continue;
          const k = trng() < 0.52 ? FIR : SPRUCE;
          const item = {
            x: bx, y: by, z: bz,
            s: 0.78 + trng() * 0.48,
            yaw: trng() * Math.PI * 2,
            seed: trng() * 100,
            dly: trng(),
            sink: 0.10 + trng() * 0.16,
            retireY5: trng() < 0.24,
          };
          arch[k].list.push(item);
          heroNearTrees.push(item);
        }
        const sapN = 1 + (trng() < 0.55 ? 1 : 0);
        for (let si = 0; si < sapN; si++) {
          const sa = trng() * Math.PI * 2;
          const sd = 2.0 + trng() * 3.4;
          const sx = anc.x + Math.cos(sa) * sd;
          const sz = anc.z + Math.sin(sa) * sd;
          if (distToMainRoutes(sx, sz) < 4.7 || isInsideCabinClearing(sx, sz, 0)) continue;
          const sy = bakedTerrain.sampleHeight(sx, sz);
          if (sy < WATER_Y + 0.50 || slopeAt(sx, sz) > 0.44) continue;
          arch[SAPLING].list.push({
            x: sx, y: sy, z: sz,
            s: 0.84 + trng() * 0.36,
            yaw: trng() * Math.PI * 2,
            seed: trng() * 100,
            dly: trng(),
            sink: 0.08 + trng() * 0.14,
            retireY5: trng() < 0.24,
          });
        }
        const shN = 2 + (trng() < 0.55 ? 1 : 0);
        for (let qi = 0; qi < shN; qi++) {
          const qa = trng() * Math.PI * 2;
          const qd = 1.6 + trng() * 3.8;
          const qx = anc.x + Math.cos(qa) * qd;
          const qz = anc.z + Math.sin(qa) * qd;
          if (distToMainRoutes(qx, qz) < 4.55 || isInsideCabinClearing(qx, qz, -0.4)) continue;
          const qy = bakedTerrain.sampleHeight(qx, qz);
          if (qy < WATER_Y + 0.42 || slopeAt(qx, qz) > 0.44) continue;
          shrubList.push({
            x: qx, y: qy, z: qz,
            s: 0.78 + trng() * 0.38,
            yaw: trng() * Math.PI * 2,
            seed: trng() * 100,
            dly: trng(),
            sink: 0.08 + trng() * 0.10,
            retireY5: trng() < 0.24,
          });
        }
        if (trng() < 0.42 && fallenBranchList.length < 18) {
          const fa = trng() * Math.PI * 2;
          const fd = 2.0 + trng() * 3.5;
          const fx = anc.x + Math.cos(fa) * fd;
          const fz = anc.z + Math.sin(fa) * fd;
          if (distToMainRoutes(fx, fz) >= 4.7 && !isInsideCabinClearing(fx, fz, -0.3)) {
            const fy = bakedTerrain.sampleHeight(fx, fz);
            if (fy >= WATER_Y + 0.42 && slopeAt(fx, fz) <= 0.36) {
              fallenBranchList.push({ x: fx, y: fy - 0.06, z: fz, s: 0.78 + trng() * 0.34, yaw: trng() * Math.PI * 2, seed: trng() * 100 });
            }
          }
        }
        const tuftN = 2 + (trng() < 0.5 ? 1 : 0);
        for (let ti = 0; ti < tuftN; ti++) {
          const ta = trng() * Math.PI * 2;
          const td = 1.2 + trng() * 3.6;
          const tx = anc.x + Math.cos(ta) * td;
          const tz = anc.z + Math.sin(ta) * td;
          if (distToMainRoutes(tx, tz) < 4.2 || isInsideCabinClearing(tx, tz, -1.2)) continue;
          const ty = bakedTerrain.sampleHeight(tx, tz);
          if (ty < WATER_Y + 0.38 || slopeAt(tx, tz) > 0.44) continue;
          winterTuftList.push({ x: tx, y: ty, z: tz, s: 0.76 + trng() * 0.46, yaw: trng() * Math.PI * 2, seed: trng() * 100, dly: trng(), sink: 0.03 });
        }
      }

      // ── V2 方法论 3：上层大树总数由 2250 净减至 1780（-20.9%），远山/中远坡引入低频 Macro Patch Mask 留白雪坡呼吸感 ──
      const BIG_TREE_TARGET = 1780;
      let placed = arch[SPRUCE].list.length + arch[FIR].list.length + arch[PINE].list.length;
      let tries = 0;
      while (placed < BIG_TREE_TARGET && tries++ < 150000) {
        if ((tries & 4095) === 0 && (performance.now() - _lastYieldTs) >= 12) {
          await tick('正在种植初雪针叶松林…', lerp(0.71, 0.75, placed / BIG_TREE_TARGET));
        }
        const farPick = trng() < 0.30;
        const spanX = farPick ? 1360 : 700;
        const spanZ = farPick ? 1200 : 660;
        const x = (trng() * 2 - 1) * spanX;
        const z = 50 + (trng() * 2 - 1) * spanZ;
        if (Math.hypot(x - CAM.x, z - CAM.z) < 16) continue;
        if (isInsideCabinClearing(x, z, 0)) continue;
        if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 9) continue;
        if (distToMainRoutes(x, z) < 4.8) continue;
        const dCore = distToCore(x, z);
        // 远山与中远坡宏观块面遮罩：大面积均质坡面直接整组留白
        if (dCore > 58) {
          const mMask = macroForestMask(x, z);
          if (mMask < 0.34 || trng() > mMask) continue;
        }
        const density = bakedTerrain.sampleForestDensity(x, z);
        if (density < 0.06 || trng() > density) continue;
        const y = bakedTerrain.sampleHeight(x, z);
        const relAlt = y - WATER_Y;
        if (relAlt < 0.58 || relAlt > 165) continue;
        if (slopeAt(x, z) > 0.48) continue;
        if (relAlt > 55 && trng() > Math.max(0.12, 1.0 - (relAlt - 55) / 118)) continue;
        const k = relAlt < 3.0 ? (trng() < 0.6 ? PINE : FIR)
                : relAlt > 22 ? (trng() < 0.68 ? SPRUCE : FIR)
                : (trng() < 0.45 ? PINE : SPRUCE);
        const altScale = relAlt > 56 ? (0.66 + (1.0 - Math.min(1, (relAlt - 56) / 115)) * 0.38) : 1.0;
        const item = {
          x, y, z,
          s: (0.68 + Math.pow(trng(), 1.25) * 0.96) * altScale,
          yaw: trng() * Math.PI * 2,
          seed: trng() * 100,
          dly: trng(),
          sink: 0.08 + trng() * 0.20,
          retireY5: dCore < 185 && trng() < 0.24,
        };
        arch[k].list.push(item);
        if (dCore < 125) heroNearTrees.push(item);
        placed++;
      }

      // ── V2 中层：微倾幼冷杉（nordic_sapling_lean）核心区补植至 ~225 株 ──
      tries = 0;
      const saplingTarget = initialResolvedTier === 'cinematic' ? 250 : 220;
      while (arch[SAPLING].list.length < saplingTarget && tries++ < 36000) {
        const x = -12 + (trng() * 2 - 1) * 200;
        const z = 118 + (trng() * 2 - 1) * 185;
        if (Math.hypot(x - CAM.x, z - CAM.z) < 11) continue;
        if (isInsideCabinClearing(x, z, 0)) continue;
        if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 8.5) continue;
        if (distToMainRoutes(x, z) < 4.7) continue;
        const density = bakedTerrain.sampleForestDensity(x, z);
        if (density < 0.12 || trng() > density * 1.15) continue;
        const y = bakedTerrain.sampleHeight(x, z);
        if (y < WATER_Y + 0.5 || y > WATER_Y + 42) continue;
        if (slopeAt(x, z) > 0.44) continue;
        arch[SAPLING].list.push({
          x, y, z,
          s: 0.80 + trng() * 0.42,
          yaw: trng() * Math.PI * 2,
          seed: trng() * 100,
          dly: trng(),
          sink: 0.08 + trng() * 0.16,
          retireY5: trng() < 0.24,
        });
      }

      // ── V2 中下层：覆雪针叶雪灌木（nordic_snow_shrub）林缘补植至 ~195 丛 ──
      tries = 0;
      const shrubTarget = initialResolvedTier === 'cinematic' ? 220 : 190;
      while (shrubList.length < shrubTarget && tries++ < 32000) {
        const x = -12 + (trng() * 2 - 1) * 185;
        const z = 118 + (trng() * 2 - 1) * 165;
        if (Math.hypot(x - CAM.x, z - CAM.z) < 9.5) continue;
        if (isInsideCabinClearing(x, z, -0.4)) continue;
        if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 7.5) continue;
        if (distToMainRoutes(x, z) < 4.55) continue;
        const density = bakedTerrain.sampleForestDensity(x, z);
        if (density < 0.10 || trng() > density * 1.2) continue;
        const y = bakedTerrain.sampleHeight(x, z);
        if (y < WATER_Y + 0.42 || y > WATER_Y + 34) continue;
        if (slopeAt(x, z) > 0.44) continue;
        shrubList.push({
          x, y, z,
          s: 0.76 + trng() * 0.44,
          yaw: trng() * Math.PI * 2,
          seed: trng() * 100,
          dly: trng(),
          sink: 0.08 + trng() * 0.12,
          retireY5: trng() < 0.24,
        });
      }

      // ── V2 林间枯枝倒木（补足至 18 根，合河岸浮木共 24-25 处）+ 第 5 年专属额外 12 根倒木 ──
      tries = 0;
      while (fallenBranchList.length < 18 && tries++ < 8000) {
        const x = -14 + (trng() * 2 - 1) * 135;
        const z = 116 + (trng() * 2 - 1) * 115;
        if (distToMainRoutes(x, z) < 4.8 || isInsideCabinClearing(x, z, 0)) continue;
        if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 8.5) continue;
        const y = bakedTerrain.sampleHeight(x, z);
        if (y < WATER_Y + 0.45 || y > WATER_Y + 24 || slopeAt(x, z) > 0.34) continue;
        fallenBranchList.push({ x, y: y - 0.06, z, s: 0.78 + trng() * 0.38, yaw: trng() * Math.PI * 2, seed: trng() * 100 });
      }
      tries = 0;
      while (year5DeadfallList.length < 12 && tries++ < 6000) {
        const x = -18 + (trng() * 2 - 1) * 105;
        const z = 116 + (trng() * 2 - 1) * 85;
        if (distToMainRoutes(x, z) < 4.8 || isInsideCabinClearing(x, z, 0.2)) continue;
        if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 8.5) continue;
        const y = bakedTerrain.sampleHeight(x, z);
        if (y < WATER_Y + 0.45 || y > WATER_Y + 18 || slopeAt(x, z) > 0.32) continue;
        year5DeadfallList.push({ x, y: y - 0.06, z, s: 0.82 + trng() * 0.36, yaw: trng() * Math.PI * 2, seed: trng() * 100 });
      }

      // ── V2 地表接地：约 40% 近景重点大树单侧 + 巨石脚下 + 路缘转角非对称散布冬日霜苇枯草簇（总计 ~320 簇，严禁每棵树套圈）──
      for (let i = 0; i < heroNearTrees.length && winterTuftList.length < 235; i++) {
        if (trng() > 0.40) continue; // 仅 ~40% 重点大树单侧点缀
        const tr = heroNearTrees[i];
        const a = trng() * Math.PI * 2;
        const rad = 0.85 + trng() * 1.15;
        const tx = tr.x + Math.cos(a) * rad;
        const tz = tr.z + Math.sin(a) * rad;
        if (distToMainRoutes(tx, tz) < 4.1) continue;
        const ty = bakedTerrain.sampleHeight(tx, tz);
        if (ty < WATER_Y + 0.38 || slopeAt(tx, tz) > 0.44) continue;
        winterTuftList.push({ x: tx, y: ty, z: tz, s: 0.78 + trng() * 0.46, yaw: trng() * Math.PI * 2, seed: trng() * 100, dly: trng(), sink: 0.03 });
      }
      for (let i = 0; i < boulders.length && winterTuftList.length < 325; i++) {
        const b = boulders[i];
        if (distToCore(b.x, b.z) > 135 || trng() > 0.72) continue;
        const a = trng() * Math.PI * 2;
        const rad = b.s * 0.85 + 0.45 + trng() * 0.65;
        const tx = b.x + Math.cos(a) * rad;
        const tz = b.z + Math.sin(a) * rad;
        if (distToMainRoutes(tx, tz) < 4.1) continue;
        const ty = bakedTerrain.sampleHeight(tx, tz);
        if (ty < WATER_Y + 0.35 || slopeAt(tx, tz) > 0.44) continue;
        winterTuftList.push({ x: tx, y: ty, z: tz, s: 0.74 + trng() * 0.44, yaw: trng() * Math.PI * 2, seed: trng() * 100, dly: trng(), sink: 0.03 });
      }
    } else {
      // ── V1 原版散布逻辑（?vegV2=0 一键回滚基线）──
      let placed = 0, tries = 0;
      while (placed < 2250 && tries++ < 130000){
        if ((tries & 4095) === 0 && (performance.now() - _lastYieldTs) >= 12) {
          await tick('正在种植初雪针叶松林…', lerp(0.71, 0.75, placed / 2250));
        }
        const farPick = trng() < 0.34;
        const spanX = farPick ? 1380 : 720;
        const spanZ = farPick ? 1220 : 680;
        const x = (trng()*2 - 1) * spanX;
        const z = 50 + (trng()*2 - 1) * spanZ;
        if (Math.hypot(x - CAM.x, z - CAM.z) < 19) continue;
        if (Math.hypot(x - CABIN_SITE.x, z - CABIN_SITE.z) < 28) continue;
        if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 9) continue;
        const density = bakedTerrain.sampleForestDensity(x, z);
        if (density < 0.06 || trng() > density) continue;
        const y = bakedTerrain.sampleHeight(x, z);
        const relAlt = y - WATER_Y;
        if (relAlt < 0.58 || relAlt > 165) continue;
        if (slopeAt(x, z) > 0.48) continue;
        if (relAlt > 55 && trng() > Math.max(0.12, 1.0 - (relAlt - 55) / 118)) continue;
        const k = relAlt < 3.0 ? (trng() < 0.6 ? PINE : FIR)
                : relAlt > 22 ? (trng() < 0.68 ? SPRUCE : FIR)
                : (trng() < 0.45 ? PINE : SPRUCE);
        const altScale = relAlt > 56 ? (0.66 + (1.0 - Math.min(1, (relAlt - 56) / 115)) * 0.38) : 1.0;
        arch[k].list.push({ x, y, z, s: (0.68 + Math.pow(trng(), 1.25) * 0.98) * altScale,
          yaw: trng()*Math.PI*2, seed: trng()*100, dly: trng(), sink: 0.06 });
        placed++;
      }
      tries = 0;
      const saplingTarget = initialResolvedTier === 'cinematic' ? 560 : 420;
      while (arch[SAPLING].list.length < saplingTarget && tries++ < 42000){
        const x = -6 + (trng()*2 - 1)*235;
        const z = 124 + (trng()*2 - 1)*215;
        if (Math.hypot(x - CAM.x, z - CAM.z) < 10) continue;
        if (Math.hypot(x - CABIN_SITE.x, z - CABIN_SITE.z) < 28) continue;
        if (Math.hypot(x - ISL.x, z - ISL.z) < ISL.R + 8) continue;
        const density = bakedTerrain.sampleForestDensity(x, z);
        if (density < 0.12 || trng() > density * 1.15) continue;
        const y = bakedTerrain.sampleHeight(x, z);
        if (y < WATER_Y + 0.5 || y > WATER_Y + 48) continue;
        if (slopeAt(x, z) > 0.44) continue;
        arch[SAPLING].list.push({ x, y, z, s: 0.62 + trng()*0.95,
          yaw: trng()*Math.PI*2, seed: trng()*100, dly: trng(), sink: 0.06 });
      }
    }

    const hasRealTrees = !!(envKit?.spruceTall || envKit?.firBroad);
    const LOD0_R = hasRealTrees
      ? (initialResolvedTier === 'performance' ? 40 : (initialResolvedTier === 'high' ? (r54Enabled ? 48 : 68) : (r54Enabled ? 62 : (r53Enabled ? 88 : 135))))
      : (initialResolvedTier === 'performance' ? 140 : 220);
    const LOD1_R = hasRealTrees
      ? (initialResolvedTier === 'performance' ? 125 : (initialResolvedTier === 'high' ? (r54Enabled ? 148 : 210) : (r54Enabled ? 178 : (r53Enabled ? 240 : 360))))
      : (initialResolvedTier === 'performance' ? 320 : 480);
    const LOD2_R = hasRealTrees
      ? (initialResolvedTier === 'performance' ? 290 : (initialResolvedTier === 'high' ? (r54Enabled ? 340 : 440) : (r54Enabled ? 420 : (r53Enabled ? 560 : 840))))
      : 9999;
    const SHADOW_MAX_R = initialResolvedTier === 'performance'
      ? 125
      : (initialResolvedTier === 'high' ? 220 : (r53Enabled ? 280 : 560));

    const setChunkBounds = (mesh, list, treeH) => {
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      let maxS = 1;
      for (let i = 0; i < list.length; i++) {
        const tr = list[i];
        if (tr.x < minX) minX = tr.x;
        if (tr.x > maxX) maxX = tr.x;
        if (tr.y < minY) minY = tr.y;
        if (tr.y > maxY) maxY = tr.y;
        if (tr.z < minZ) minZ = tr.z;
        if (tr.z > maxZ) maxZ = tr.z;
        if (tr.s > maxS) maxS = tr.s;
      }
      const padXZ = 4.0 * maxS;
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY + treeH * maxS) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const rx = (maxX - minX) * 0.5 + padXZ;
      const ry = (maxY - minY + treeH * maxS) * 0.5 + 1.8;
      const rz = (maxZ - minZ) * 0.5 + padXZ;
      mesh.geometry.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(cx, cy, cz),
        Math.hypot(rx, ry, rz),
      );
      mesh.frustumCulled = true;
    };

    // 将第 5 年退场的 ~24% 实例排到数组末尾，实现零卡顿 geometry.instanceCount 切换
    const partitionYear5 = (list) => {
      if (!VEG_LAYOUT_V2) return { ordered: list, fullCount: list.length, year5Count: list.length };
      const keep = [];
      const retire = [];
      for (let i = 0; i < list.length; i++) {
        if (list[i].retireY5) retire.push(list[i]);
        else keep.push(list[i]);
      }
      return { ordered: keep.concat(retire), fullCount: list.length, year5Count: keep.length };
    };

    const forestLodStats = {
      lodRadii: [LOD0_R, LOD1_R, LOD2_R],
      lodCounts: [0, 0, 0, 0],
      chunkMeshes: 0,
      totalForestTris: 0,
      shadowProxyTrees: 0,
    };

    const makeEnvTreeShaderMat = (texPack, isFoliageCard, crownHeightScale = 0.18, hasV4Meta = false, isV5Tree = false) => new THREE.ShaderMaterial({
      uniforms: withU({
        uMap: { value: texPack.map },
        uNormalMap: { value: texPack.normalMap },
        uOrmMap: { value: texPack.ormMap },
        uIsFoliageCard: { value: isFoliageCard ? 1.0 : 0.0 },
        uCrownHeightScale: { value: crownHeightScale },
        uHasV4Meta: { value: hasV4Meta ? 1.0 : 0.0 },
        uIsV5Tree: { value: isV5Tree ? 1.0 : 0.0 },
      }),
      vertexShader: SH.envTreeVert(COMMON),
      fragmentShader: SH.envTreeFrag(COMMON),
      side: isFoliageCard ? THREE.DoubleSide : THREE.FrontSide,
    });
    const envTreeSnowMat = new THREE.ShaderMaterial({
      uniforms: withU({}),
      vertexShader: SH.envTreeSnowVert(COMMON),
      fragmentShader: SH.envTreeSnowFrag(COMMON),
      side: THREE.FrontSide,
    });

    for (let archIdx = 0; archIdx < arch.length; archIdx++){
      const a = arch[archIdx];
      if (!a.list.length) continue;

      const useNewSapling = VEG_LAYOUT_V2 && archIdx === SAPLING && !!(envKit?.saplingLean && envKit.saplingLean.lods?.length);
      // Round 53 Batch 2: 四大树种 1:1 映射四款 3 部件 3D 雪帽主力树（含全新近景英雄老冷杉 nordic_spruce_ancient）
      const kitForArch = useNewSapling
        ? envKit.saplingLean
        : (archIdx === PINE
          ? (envKit?.spruceAncient || envKit?.spruceTall || envKit?.firBroad || null)
          : (archIdx === SPRUCE
            ? (envKit?.spruceTall || envKit?.firBroad || null)
            : (envKit?.firBroad || envKit?.spruceTall || null)));
      const useRealTree = !!(kitForArch && kitForArch.lods?.length >= 1);
      const realScaleMul = useNewSapling
        ? 1.0
        : (archIdx === SAPLING
          ? (2.25 / Math.max(1.0, kitForArch?.height || 7.4))
          : (archIdx === PINE ? (envKit?.spruceAncient ? 0.96 : 1.08) : 1.0));

      const archCrownHScale = useNewSapling ? 0.42 : 0.18;
      const archHasV4 = !!(useRealTree && kitForArch?.hasV4Meta);
      const archIsV5 = !!(useRealTree && kitForArch?.isV5ThreePartTree);
      const envTrunkMat = (useRealTree && kitForArch.isDualPartTree)
        ? makeEnvTreeShaderMat(kitForArch.trunk, false, archCrownHScale, archHasV4, archIsV5) : null;
      const envFoliageMat = (useRealTree && kitForArch.isDualPartTree)
        ? makeEnvTreeShaderMat(kitForArch.foliage, true, archCrownHScale, archHasV4, archIsV5) : null;
      const envTreeMat = (useRealTree && !kitForArch.isDualPartTree)
        ? makeEnvTreeShaderMat(kitForArch, false, archCrownHScale, archHasV4, archIsV5) : null;

      const woodMat = !useRealTree ? new THREE.ShaderMaterial({
        uniforms: withU({
          uBarkA: { value: new THREE.Vector3(...a.A.bark) },
          uBarkB: { value: new THREE.Vector3(...a.A.bark2) },
        }),
        vertexShader: SH.treeWoodVert(COMMON), fragmentShader: SH.treeWoodFrag(COMMON) }) : null;
      const leafMat = !useRealTree ? new THREE.ShaderMaterial({
        uniforms: withU({}), vertexShader: SH.treeLeafVert(COMMON),
        fragmentShader: SH.treeLeafFrag(COMMON), side: THREE.DoubleSide }) : null;
      const woodDepthMat = new THREE.ShaderMaterial({
        uniforms: withU({}),
        vertexShader: SH.treeWoodDepthVert(COMMON),
        fragmentShader: SH.treeDepthFrag,
      });

      const treeH = useRealTree ? (kitForArch.height * realScaleMul) : (a.A.P.height || 8.5);
      const chunkMap = new Map();
      const shadowList = [];

      for (let i = 0; i < a.list.length; i++) {
        const tr = a.list[i];
        const d = distToCore(tr.x, tr.z);
        const lod = d < LOD0_R ? 0 : (d < LOD1_R ? 1 : (d < LOD2_R ? 2 : 3));
        forestLodStats.lodCounts[lod] += 1;
        const cell = lod === 0 ? 240 : (lod === 1 ? 560 : (lod === 2 ? 1200 : 2000));
        const key = `${lod}|${Math.floor(tr.x / cell)}|${Math.floor(tr.z / cell)}`;
        let bucket = chunkMap.get(key);
        if (!bucket) { bucket = { lod, list: [] }; chunkMap.set(key, bucket); }
        bucket.list.push(tr);
        if (d <= SHADOW_MAX_R && archIdx !== SAPLING) shadowList.push(tr);
      }

      for (const { lod, list: rawList } of chunkMap.values()) {
        const { ordered: list, fullCount, year5Count } = partitionYear5(rawList);
        if (useRealTree && kitForArch.isDualPartTree) {
          const useCineTreeLods = initialResolvedTier === 'cinematic' && Array.isArray(kitForArch.cinematicFoliageLods);
          const fLods = useCineTreeLods ? kitForArch.cinematicFoliageLods : kitForArch.foliageLods;
          const tLods = useCineTreeLods ? kitForArch.cinematicTrunkLods : kitForArch.trunkLods;
          const sLods = useCineTreeLods ? kitForArch.cinematicSnowLods : kitForArch.snowLods;
          const maxLodIdx = fLods.length - 1;
          const effLod = (archIdx === SAPLING && !useNewSapling) ? Math.min(maxLodIdx, lod + 1) : Math.min(maxLodIdx, lod);
          const trunkGeo = tLods[Math.min(effLod, tLods.length - 1)];
          const snowGeo = sLods ? sLods[Math.min(effLod, sLods.length - 1)] : null;
          const foliageGeo = fLods[effLod];
          // 不透明 Trunk & 3D SnowCap 先行渲染触发硬件 Early-Z，显著降低后绘制针叶 Alpha Overdraw
          const parts = [];
          if (trunkGeo) parts.push({ geo: trunkGeo, mat: envTrunkMat });
          if (snowGeo) parts.push({ geo: snowGeo, mat: envTreeSnowMat });
          parts.push({ geo: foliageGeo, mat: envFoliageMat });
          for (const part of parts) {
            if (!part.geo || !part.mat) continue;
            const tCount = part.geo.index ? (part.geo.index.count / 3) : ((part.geo.attributes.position?.count || 0) / 3);
            forestLodStats.totalForestTris += Math.round(tCount * list.length);
            const { mesh, offsets, params } = instanced(part.geo, list.length, part.mat);
            for (let i = 0; i < list.length; i++) {
              const tr = list[i];
              offsets[i*3]=tr.x; offsets[i*3+1]=tr.y - (tr.sink ?? 0.06); offsets[i*3+2]=tr.z;
              params[i*4]=tr.s * realScaleMul; params[i*4+1]=tr.yaw; params[i*4+2]=tr.seed; params[i*4+3]=tr.dly;
            }
            setChunkBounds(mesh, list, treeH);
            mesh.castShadow = false;
            mesh.userData.noRefr = true;
            scene.add(mesh);
            if (year5Count < fullCount) year5VegChunks.push({ mesh, fullCount, year5Count });
            forestLodStats.chunkMeshes += 1;
          }
        } else if (useRealTree) {
          const maxLodIdx = kitForArch.lods.length - 1;
          const effLod = archIdx === SAPLING ? Math.min(maxLodIdx, lod + 1) : Math.min(maxLodIdx, lod);
          const geo = kitForArch.lods[effLod];
          const tCount = geo.index ? (geo.index.count / 3) : ((geo.attributes.position?.count || 0) / 3);
          forestLodStats.totalForestTris += Math.round(tCount * list.length);
          const { mesh, offsets, params } = instanced(geo, list.length, envTreeMat);
          for (let i = 0; i < list.length; i++) {
            const tr = list[i];
            offsets[i*3]=tr.x; offsets[i*3+1]=tr.y - (tr.sink ?? 0.06); offsets[i*3+2]=tr.z;
            params[i*4]=tr.s * realScaleMul; params[i*4+1]=tr.yaw; params[i*4+2]=tr.seed; params[i*4+3]=tr.dly;
          }
          setChunkBounds(mesh, list, treeH);
          mesh.castShadow = false;
          mesh.userData.noRefr = true;
          scene.add(mesh);
          if (year5Count < fullCount) year5VegChunks.push({ mesh, fullCount, year5Count });
          forestLodStats.chunkMeshes += 1;
        } else {
          const gPack = a.lods[Math.min(a.lods.length - 1, lod)];
          const woodTris = (gPack.woodGeo.index?.count || 0) / 3;
          const leafTris = (gPack.leafGeo.index?.count || 0) / 3;
          forestLodStats.totalForestTris += Math.round((woodTris + leafTris) * list.length);

          for (const [geo, mat] of [[gPack.woodGeo, woodMat], [gPack.leafGeo, leafMat]]){
            const { mesh, offsets, params } = instanced(geo, list.length, mat);
            for (let i = 0; i < list.length; i++) {
              const tr = list[i];
              offsets[i*3]=tr.x; offsets[i*3+1]=tr.y - 0.04; offsets[i*3+2]=tr.z;
              params[i*4]=tr.s; params[i*4+1]=tr.yaw; params[i*4+2]=tr.seed; params[i*4+3]=tr.dly;
            }
            setChunkBounds(mesh, list, treeH);
            mesh.castShadow = false;
            mesh.userData.noRefr = true;
            scene.add(mesh);
            if (year5Count < fullCount) year5VegChunks.push({ mesh, fullCount, year5Count });
            forestLodStats.chunkMeshes += 1;
          }
        }
      }

      if (shadowList.length > 0) {
        const { ordered: sOrd, fullCount: sFull, year5Count: sY5 } = partitionYear5(shadowList);
        const hT = treeH;
        const rT = Math.max(1.35, hT * 0.27);
        const pGeos = [
          new THREE.CylinderGeometry(rT * 0.09, rT * 0.16, hT * 0.45, 5, 1).translate(0, hT * 0.225, 0),
          new THREE.ConeGeometry(rT * 1.12, hT * 0.46, 6, 1).translate(0, hT * 0.39, 0),
          new THREE.ConeGeometry(rT * 0.84, hT * 0.42, 6, 1).translate(0, hT * 0.62, 0),
          new THREE.ConeGeometry(rT * 0.54, hT * 0.36, 6, 1).translate(0, hT * 0.84, 0),
        ].map((g) => g.toNonIndexed());
        const proxyGeo = mergeGeometries(pGeos, false);
        pGeos.forEach((g) => g.dispose());
        if (proxyGeo) {
          const proxyVisMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
          const { mesh: shProxy, offsets: spOff, params: spPar } = instanced(proxyGeo, sOrd.length, proxyVisMat);
          for (let i = 0; i < sOrd.length; i++) {
            const tr = sOrd[i];
            spOff[i*3]=tr.x; spOff[i*3+1]=tr.y - 0.04; spOff[i*3+2]=tr.z;
            spPar[i*4]=tr.s; spPar[i*4+1]=tr.yaw; spPar[i*4+2]=tr.seed; spPar[i*4+3]=tr.dly;
          }
          setChunkBounds(shProxy, sOrd, treeH);
          shProxy.castShadow = true;
          shProxy.receiveShadow = false;
          shProxy.customDepthMaterial = woodDepthMat;
          shProxy.userData.noRefr = true;
          scene.add(shProxy);
          if (sY5 < sFull) year5VegChunks.push({ mesh: shProxy, fullCount: sFull, year5Count: sY5 });
          forestLodStats.shadowProxyTrees += sOrd.length;
        }
      }
    }

    // ── V2 新中下层实体渲染：覆雪针叶雪灌木（nordic_snow_shrub）+ 冬日霜苇枯草簇（nordic_winter_tuft）+ 林间覆雪倒木（nordic_fallen_branch）──
    const mountChunkedFoliageLayer = (kit, items, lod0R, lod1R, allowYear5 = false, crownHeightScale = 1.05) => {
      if (!kit || !kit.lods?.length || !items.length) return 0;
      const mat = makeEnvTreeShaderMat(kit, true, crownHeightScale);
      const chunks = new Map();
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const d = distToCore(it.x, it.z);
        const lod = Math.min(kit.lods.length - 1, d < lod0R ? 0 : (d < lod1R ? 1 : 2));
        const cell = lod === 0 ? 110 : 220;
        const key = `${lod}|${Math.floor(it.x / cell)}|${Math.floor(it.z / cell)}`;
        let b = chunks.get(key);
        if (!b) { b = { lod, list: [] }; chunks.set(key, b); }
        b.list.push(it);
      }
      let addedTris = 0;
      for (const { lod, list: rawL } of chunks.values()) {
        const { ordered: list, fullCount, year5Count } = allowYear5 ? partitionYear5(rawL) : { ordered: rawL, fullCount: rawL.length, year5Count: rawL.length };
        const geo = kit.lods[lod];
        const tCount = geo.index ? (geo.index.count / 3) : ((geo.attributes.position?.count || 0) / 3);
        addedTris += Math.round(tCount * list.length);
        const { mesh, offsets, params } = instanced(geo, list.length, mat);
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          offsets[i*3] = it.x; offsets[i*3+1] = it.y - (it.sink ?? 0.06); offsets[i*3+2] = it.z;
          params[i*4] = it.s; params[i*4+1] = it.yaw; params[i*4+2] = it.seed; params[i*4+3] = it.dly;
        }
        setChunkBounds(mesh, list, kit.height || 1.0);
        mesh.castShadow = false;
        mesh.userData.noRefr = true;
        scene.add(mesh);
        if (allowYear5 && year5Count < fullCount) year5VegChunks.push({ mesh, fullCount, year5Count });
        forestLodStats.chunkMeshes += 1;
      }
      forestLodStats.totalForestTris += addedTris;
      return addedTris;
    };

    if (VEG_LAYOUT_V2) {
      mountChunkedFoliageLayer(envKit?.snowShrub, shrubList, 60, 125, true, 1.05);
      mountChunkedFoliageLayer(envKit?.winterTuft, winterTuftList, 48, 105, false, 1.25);

      const fbKit = envKit?.fallenBranch;
      if (fbKit && fbKit.lods?.length) {
        const fbGeo = initialResolvedTier === 'performance' ? (fbKit.lods[1] || fbKit.lods[0]) : fbKit.lods[0];
        const fbMat = new THREE.ShaderMaterial({
          uniforms: withU({
            uMap: { value: fbKit.map },
            uNormalMap: { value: fbKit.normalMap },
            uOrmMap: { value: fbKit.ormMap },
          }),
          vertexShader: SH.envBoulderVert(COMMON),
          fragmentShader: SH.envBoulderFrag(COMMON),
        });
        const buildDeadfallMesh = (list, visibleInit) => {
          if (!list.length) return null;
          const { mesh, offsets, params } = instanced(fbGeo, list.length, fbMat);
          for (let i = 0; i < list.length; i++) {
            const sp = list[i];
            offsets[i*3] = sp.x; offsets[i*3+1] = sp.y; offsets[i*3+2] = sp.z;
            params[i*4] = sp.s; params[i*4+1] = sp.yaw; params[i*4+2] = sp.seed; params[i*4+3] = 0.92;
          }
          setChunkBounds(mesh, list, fbKit.height || 0.6);
          mesh.visible = visibleInit;
          mesh.castShadow = false;
          mesh.userData.noRefr = true;
          scene.add(mesh);
          const tCount = fbGeo.index ? (fbGeo.index.count / 3) : ((fbGeo.attributes.position?.count || 0) / 3);
          forestLodStats.totalForestTris += Math.round(tCount * list.length);
          forestLodStats.chunkMeshes += 1;
          return mesh;
        };
        buildDeadfallMesh(fallenBranchList, true);
        year5DeadfallMesh = buildDeadfallMesh(year5DeadfallList, false);
      }
    }

    // 路心清障与贴地自检统计
    let routeBlockedCount = 0;
    let floatingCount = 0;
    const allCheck = [
      ...arch[SPRUCE].list, ...arch[FIR].list, ...arch[PINE].list, ...arch[SAPLING].list,
      ...shrubList, ...fallenBranchList, ...winterTuftList,
    ];
    for (let i = 0; i < allCheck.length; i++) {
      const it = allCheck[i];
      if (distToMainRoutes(it.x, it.z) < 3.8) routeBlockedCount++;
      const gH = bakedTerrain.sampleHeight(it.x, it.z);
      if ((it.y - (it.sink ?? 0.06)) - gH > 0.05) floatingCount++;
    }

    window.__dbg = window.__dbg || {};
    window.__dbg.forestLodStats = forestLodStats;
    window.__dbg.applyVegetationYear = applyVegetationYear;
    window.__dbg.vegV2Stats = {
      VEG_LAYOUT_V2,
      VEG_YEAR5_SPARSE,
      activeYear: activeVegYear,
      year5SparseActive: false,
      counts: {
        bigTrees: arch[SPRUCE].list.length + arch[FIR].list.length + arch[PINE].list.length,
        saplings: arch[SAPLING].list.length,
        snowShrubs: shrubList.length,
        fallenBranches: fallenBranchList.length,
        shoreDriftwood: window.__dbg._shoreDriftwoodCount || 0,
        year5ExtraDeadfall: year5DeadfallList.length,
        winterTufts: winterTuftList.length,
        boulders: boulders.length,
      },
      envKitLoaded: {
        spruceTall: !!envKit?.spruceTall,
        firBroad: !!envKit?.firBroad,
        saplingLean: !!envKit?.saplingLean,
        snowShrub: !!envKit?.snowShrub,
        fallenBranch: !!envKit?.fallenBranch,
        winterTuft: !!envKit?.winterTuft,
      },
      year5ChunksCount: year5VegChunks.length,
      routeBlockedCount,
      floatingCount,
      totalForestTris: forestLodStats.totalForestTris,
      chunkMeshes: forestLodStats.chunkMeshes,
    };

    // evergreen conifers: no autumn leaf-fall — needles persist through winter
  }

  // ── 冬季河心小岛：关闭旧夏日 16000 株高绿草/蕨类/野花，留出洁白雪地清晰展示玛尼堆、五彩经幡、避风营火与搁浅木船 ──
  await tick('正在搭建跨河木桥与河心平台…', 0.76);
  markStage('forests');
  if (false){
    const irng = mulberry32(20240628);
    // scatter `count` instances over the island disc, calling place(i,x,y,z)
    function scatter(count, tries, yMin, place){
      let n = 0, t = 0;
      while (n < count && t++ < tries){
        const a = irng()*Math.PI*2, rr = Math.pow(irng(), 0.7)*ISL.R*1.04;
        const x = ISL.x + Math.cos(a)*rr, z = ISL.z + Math.sin(a)*rr;
        const y = fine.sample(x, z);
        if (y < WATER_Y + yMin) continue;
        if (slopeAt(x, z) > 0.9) continue;
        place(n, x, y, z); n++;
      }
      return n;
    }

    // tall lush grass
    {
      const segs = 3, w0 = 0.05, bp = [], bn = [], bi = [];
      for (let s=0;s<=segs;s++){ const t=s/segs, w=w0*(1-t*0.85); bp.push(-w,t,0, w,t,0); bn.push(0,0,1, 0,0,1); }
      for (let s=0;s<segs;s++){ const a=s*2; bi.push(a,a+1,a+2, a+1,a+3,a+2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bp), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bn), 3));
      g.setIndex(bi);
      const mat = new THREE.ShaderMaterial({ uniforms: withU({ uLush: { value: 1 } }),
        vertexShader: SH.grassVert(COMMON), fragmentShader: SH.grassFrag(COMMON), side: THREE.DoubleSide });
      const { mesh, offsets, params } = instanced(g, 16000, mat);
      const n = scatter(16000, 200000, 0.16, (i,x,y,z) => {
        offsets[i*3]=x; offsets[i*3+1]=y-0.01; offsets[i*3+2]=z;
        params[i*4]=0.22+irng()*0.42; params[i*4+1]=irng()*Math.PI*2; params[i*4+2]=irng()*20; params[i*4+3]=irng();
      });
      mesh.geometry.instanceCount = n; mesh.userData.noRefr = true; scene.add(mesh);
    }
    // arching ferns
    {
      const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
      const mat = new THREE.ShaderMaterial({ uniforms: withU({ uLush: { value: 1 } }),
        vertexShader: SH.fernVert(COMMON), fragmentShader: SH.fernFrag(COMMON), side: THREE.DoubleSide });
      const { mesh, offsets, params } = instanced(g, 1000, mat);
      const n = scatter(1000, 40000, 0.2, (i,x,y,z) => {
        offsets[i*3]=x; offsets[i*3+1]=y; offsets[i*3+2]=z;
        params[i*4]=1.0+irng()*1.2; params[i*4+1]=irng()*Math.PI*2; params[i*4+2]=irng()*20; params[i*4+3]=0.35+irng()*0.65;
      });
      mesh.geometry.instanceCount = n; mesh.userData.noRefr = true; scene.add(mesh);
    }
    // wildflowers for colour
    {
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI/2).translate(0, 1.0, 0);
      const mat = new THREE.ShaderMaterial({ uniforms: withU({}),
        vertexShader: SH.flowerVert(COMMON), fragmentShader: SH.flowerFrag(COMMON), side: THREE.DoubleSide });
      const { mesh, offsets, params } = instanced(g, 500, mat);
      const n = scatter(500, 20000, 0.22, (i,x,y,z) => {
        offsets[i*3]=x; offsets[i*3+1]=y; offsets[i*3+2]=z;
        params[i*4]=0.06+irng()*0.07; params[i*4+1]=irng()*Math.PI*2; params[i*4+2]=irng()*20; params[i*4+3]=irng();
      });
      mesh.geometry.instanceCount = n; mesh.userData.noRefr = true; scene.add(mesh);
    }
  }

  // ── 实体化重型木桁架桥（含可行走斜坡引桥与物理高度采样）+ 北欧温馨圣诞雪岛 ──
  await tick('正在构筑河心岛实木甲板…', 0.77);
  const bridgeEndWorld = { x: ISL.x, z: ISL.z };
  const bridgeStartWorld = { x: CAM.x, z: CAM.z };
  // 桥面与河心木制平台物理查询接口（由玩家高度采样与护栏/树池碰撞调用）
  let bridgeSurfaceQuery = () => null;
  let islandDeckQuery = () => null;
  let cabinPorchQuery = () => null;
  let islandDeckInfo = { deckY: WATER_Y + 3.18, deckR: 8.4, planterR: 2.35, entryAngle: Math.PI };
  {
    const bpos = [], bnrm = [], bwood = [], buv = [], bidx = [];
    const V = THREE.Vector3;
    function addBox(c, hx, hy, hz, seed, kind){
      const faces = [[hx,hy,hz],[hx.clone().negate(),hz,hy],[hy,hz,hx],
                     [hy.clone().negate(),hx,hz],[hz,hx,hy],[hz.clone().negate(),hy,hx]];
      for (const [nv,uv,vv] of faces){
        const nn = nv.clone().normalize();
        const base = bpos.length/3;
        const uScale = uv.length() / 1.3;
        const vScale = vv.length() / 1.1;
        const uOff = (seed * 0.173) % 1.0;
        const vOff = (seed * 0.317) % 1.0;
        for (const [su,sv] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const p = c.clone().add(nv).addScaledVector(uv, su).addScaledVector(vv, sv);
          bpos.push(p.x,p.y,p.z); bnrm.push(nn.x,nn.y,nn.z); bwood.push(seed, kind);
          buv.push(uOff + (su * 0.5 + 0.5) * uScale, vOff + (sv * 0.5 + 0.5) * vScale);
        }
        bidx.push(base,base+1,base+2, base,base+2,base+3);
      }
    }
    function addBeam(a, b, halfThick, seed, kind){
      const mid = a.clone().lerp(b, 0.5);
      const dir = b.clone().sub(a);
      const L = dir.length();
      if (L < 0.01) return;
      dir.normalize();
      const refUp = Math.abs(dir.y) > 0.92 ? new V(1, 0, 0) : new V(0, 1, 0);
      const right = new V().crossVectors(refUp, dir).normalize();
      const up = new V().crossVectors(dir, right).normalize();
      addBox(mid, dir.multiplyScalar(L * 0.5), up.multiplyScalar(halfThick), right.multiplyScalar(halfThick), seed, kind);
    }

    // 异步分行程序化 PBR 纹理工具（优先复用 T=0 Worker 并行计算结果；无 Worker 或档位变更自动无感回退主线程）
    async function makeIslandPBRTexAsync(mode, p0, p1, label) {
      const activeEarlyTier = loaderPickedQuality || initialResolvedTier;
      const S = isMobileMode
        ? (activeEarlyTier === 'performance' ? 256 : 512)
        : (activeEarlyTier === 'performance' ? 512 : 1024);
      const wrapTex = (cv, isCol) => {
        const t = new THREE.CanvasTexture(cv);
        t.colorSpace = isCol ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.needsUpdate = true;
        return t;
      };
      const wJob = _islandPbrWorkerJobs.get(mode);
      if (wJob && wJob.S === S) {
        _islandPbrWorkerJobs.delete(mode);
        const wRes = await wJob.promise;
        if (wRes && wRes.S === S && wRes.d && wRes.nd && wRes.rd) {
          const mkCv = (buf) => {
            const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
            cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf), S, S), 0, 0);
            return cv;
          };
          await tick(label, p1, { forceYield: false });
          return { map: wrapTex(mkCv(wRes.d), true), normalMap: wrapTex(mkCv(wRes.nd), false), roughnessMap: wrapTex(mkCv(wRes.rd), false) };
        }
      }
      const c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(S, S); const d = img.data;
      const hBuf = new Float32Array(S * S);
      const nC = document.createElement('canvas'); nC.width = S; nC.height = S;
      const nCtx = nC.getContext('2d'); const nImg = nCtx.createImageData(S, S); const nd = nImg.data;
      const rC = document.createElement('canvas'); rC.width = S; rC.height = S;
      const rCtx = rC.getContext('2d'); const rImg = rCtx.createImageData(S, S); const rd = rImg.data;

      const h2 = (x, y, s) => {
        let h = (Math.imul((x | 0), 374761393) + Math.imul((y | 0), 668265263) + Math.imul((s * 131) | 0, 1274126177)) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
      };
      const tn = (u, v, px, py, s) => {
        const fx = u * px, fy = v * py;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const x0 = ((ix % px) + px) % px, x1 = (x0 + 1) % px;
        const y0 = ((iy % py) + py) % py, y1 = (y0 + 1) % py;
        return (h2(x0, y0, s) * (1 - sx) + h2(x1, y0, s) * sx) * (1 - sy)
             + (h2(x0, y1, s) * (1 - sx) + h2(x1, y1, s) * sx) * sy;
      };
      const tfbm = (u, v, px, py, s) =>
        tn(u, v, px, py, s) * 0.52 + tn(u, v, px * 2, py * 2, s + 7) * 0.28 + tn(u, v, px * 4, py * 4, s + 19) * 0.20;

      for (let y = 0; y < S; y++) {
        const v = y / S;
        for (let x = 0; x < S; x++) {
          const u = x / S;
          const idx = y * S + x;
          const o = idx * 4;
          if (mode === 'deck') {
            const planks = 8;
            const pPos = v * planks;
            const pIdx = Math.floor(pPos);
            const pFrac = pPos - pIdx;
            const pSeed = pIdx * 13.7 + 2.3;
            const endJoint = Math.abs(((u + (pIdx % 2) * 0.48) % 1) - 0.5);
            const flow = tfbm(u, v, 3, 18, pSeed) * 0.85;
            const ring = 0.5 + 0.5 * Math.sin((v * 42.0 + flow * 4.8 + pIdx * 1.9) * Math.PI * 2);
            const fine = tn(u, v, 8, 96, pSeed + 5);
            const tint = 0.86 + 0.26 * h2(pIdx, 4, 17);
            const g = Math.max(0, Math.min(1, (ring * 0.62 + fine * 0.38) * tint));
            const edgeDist = Math.min(pFrac, 1 - pFrac);
            const seam = Math.max(0, 1 - edgeDist / 0.036);
            const crossSeam = Math.max(0, 1 - endJoint / 0.008);
            const groov = Math.max(seam * seam * 0.95, crossSeam * 0.80);
            hBuf[idx] = Math.max(0, Math.min(1, 0.56 + (g - 0.5) * 0.32 - groov * 0.55));
            let r = 82 + g * 98, gr = 50 + g * 68, b = 28 + g * 42;
            r = r * (1 - groov * 0.82) + 22 * groov * 0.82;
            gr = gr * (1 - groov * 0.82) + 14 * groov * 0.82;
            b = b * (1 - groov * 0.82) + 9 * groov * 0.82;
            d[o] = r; d[o + 1] = gr; d[o + 2] = b; d[o + 3] = 255;
            const rv = Math.round(Math.max(0, Math.min(1, 0.95 - (1 - groov) * g * 0.45)) * 255);
            rd[o] = rv; rd[o + 1] = rv; rd[o + 2] = rv; rd[o + 3] = 255;
          } else {
            // 深褐色湿润腐殖松针泥土：强颗粒团粒 + 枯松针 + 局部湿润微霜
            const clod1 = tfbm(u, v, 14, 14, 11);
            const clod2 = tn(u, v, 36, 36, 29);
            const grit  = tn(u, v, 96, 96, 53);
            const wetPatch = tfbm(u, v, 6, 6, 71);
            const frostEdge = Math.max(0, (tn(u, v, 24, 24, 97) - 0.78) / 0.22) * (1 - wetPatch) * 0.45;
            const needle1 = Math.max(0, tn(u * 1.4 + v * 0.9, v * 1.4 - u * 0.9, 64, 12, 83) - 0.82) * 5.0;
            const needle2 = Math.max(0, tn(u * 0.8 - v * 1.3, v * 0.8 + u * 1.3, 12, 64, 89) - 0.83) * 5.0;
            const needle = Math.min(1, needle1 + needle2);
            const h = Math.max(0, Math.min(1, clod1 * 0.45 + clod2 * 0.35 + grit * 0.20 + needle * 0.14));
            hBuf[idx] = h;
            const moist = Math.max(0, Math.min(1, wetPatch * 1.25 - 0.15));
            let r = (56 + h * 54) * (1 - moist * 0.34);
            let gr = (37 + h * 36) * (1 - moist * 0.34);
            let b = (22 + h * 22) * (1 - moist * 0.30);
            r = r * (1 - needle * 0.5) + 108 * needle * 0.5;
            gr = gr * (1 - needle * 0.5) + 74 * needle * 0.5;
            b = b * (1 - needle * 0.5) + 42 * needle * 0.5;
            r = r * (1 - frostEdge) + 206 * frostEdge;
            gr = gr * (1 - frostEdge) + 216 * frostEdge;
            b = b * (1 - frostEdge) + 230 * frostEdge;
            d[o] = Math.min(255, r); d[o + 1] = Math.min(255, gr); d[o + 2] = Math.min(255, b); d[o + 3] = 255;
            const rv = Math.round(Math.max(0, Math.min(1, 0.96 - moist * 0.44 - frostEdge * 0.15)) * 255);
            rd[o] = rv; rd[o + 1] = rv; rd[o + 2] = rv; rd[o + 3] = 255;
          }
        }
        if ((y & 15) === 15 && (performance.now() - _lastYieldTs) >= 12) {
          await tick(label, lerp(p0, p0 + (p1 - p0) * 0.72, y / S), { forceYield: true });
        }
      }
      const str = mode === 'deck' ? 4.2 : 5.4;
      const at = (x, y) => hBuf[((y + S) % S) * S + ((x + S) % S)];
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
          const ml = at(x - 1, y),                        mr = at(x + 1, y);
          const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
          const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * str;
          const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * str;
          const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
          const o = (y * S + x) * 4;
          nd[o] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
          nd[o + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
          nd[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
          nd[o + 3] = 255;
        }
        if ((y & 31) === 31 && (performance.now() - _lastYieldTs) >= 12) {
          await tick(label, lerp(p0 + (p1 - p0) * 0.72, p1, y / S), { forceYield: true });
        }
      }
      ctx.putImageData(img, 0, 0); nCtx.putImageData(nImg, 0, 0); rCtx.putImageData(rImg, 0, 0);
      const wrap = (cv, isCol) => {
        const t = new THREE.CanvasTexture(cv);
        t.colorSpace = isCol ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.needsUpdate = true;
        return t;
      };
      return { map: wrap(c, true), normalMap: wrap(nC, false), roughnessMap: wrap(rC, false) };
    }

    const brng = mulberry32(8888);
    const head = new THREE.Vector2(HEAD.x, HEAD.z).normalize();
    const perp = new THREE.Vector2(-head.y, head.x);

    // 河心八角形木制观景平台核心参数（先定平台标高，再让木桥出口 0 高差无缝接驳！）
    const iX = ISL.x, iZ = ISL.z;
    const iGroundTop = fine.sample(iX, iZ);
    const DECK_R = 8.4;
    const DECK_APOTHEM = DECK_R * Math.cos(Math.PI / 8);
    const DECK_Y = Math.max(iGroundTop + 0.42, WATER_Y + 3.18);
    const PLANTER_R = 2.35;
    const PLANTER_H = 0.34;
    const entryAngle = Math.atan2(-head.y, -head.x);
    islandDeckInfo = { deckY: DECK_Y, deckR: DECK_R, planterR: PLANTER_R, entryAngle };

    let dShore = crossD - 4.2;
    const dEnd   = crossD + 33 - (DECK_APOTHEM - 0.14);
    const HALFW  = 1.32;
    const ptAt = (d, lat) => ({ x: CAM.x + head.x*d + perp.x*lat, z: CAM.z + head.y*d + perp.y*lat });
    // 向干雪高岸外延桥头起点，彻底封堵岸水交界处渗水（确保桥头中心及两侧边缘均明显高于河水面）
    for (let back = 0; back <= 12.0; back += 0.5) {
      const candD = (crossD - 4.2) - back;
      const pc = ptAt(candD, 0);
      const pl = ptAt(candD, -HALFW);
      const pr = ptAt(candD, HALFW);
      const hc = fine.sample(pc.x, pc.z);
      const hl = fine.sample(pl.x, pl.z);
      const hr = fine.sample(pr.x, pr.z);
      if (hc >= WATER_Y + 0.44 && hl >= WATER_Y + 0.30 && hr >= WATER_Y + 0.30) {
        dShore = candD;
        break;
      }
      dShore = candD;
    }
    const span   = Math.max(dEnd - dShore, 14);
    const shoreP = ptAt(dShore, 0);
    const shoreY = Math.max(fine.sample(shoreP.x, shoreP.z), WATER_Y + 0.46);
    const endP = ptAt(dEnd, 0);
    bridgeStartWorld.x = shoreP.x;
    bridgeStartWorld.z = shoreP.z;
    bridgeEndWorld.x = endP.x;
    bridgeEndWorld.z = endP.z;

    const deckEndCenterY = DECK_Y - 0.055; // 桥板顶面 = c.y + 0.055 === DECK_Y（0 高差无缝接驳）
    const deckAt = (u) => {
      const uc = clamp(u, 0, 1);
      const d = dShore + span*uc;
      const lat = 0.14*Math.sin(uc*Math.PI);
      const p = ptAt(d, lat);
      const ground = fine.sample(p.x, p.z);
      const rampIn = sstep(0.0, 0.16, uc);
      const arch = lerp(shoreY + 0.08, deckEndCenterY, sstep(0.0, 1.0, uc)) + 0.30 * Math.sin(Math.PI * uc) * rampIn;
      const minDryY = WATER_Y + lerp(0.50, 1.18, rampIn);
      const y = Math.max(lerp(Math.max(ground + 0.06, WATER_Y + 0.48), arch, rampIn), minDryY);
      const endLock = sstep(0.86, 1.0, uc);
      return { x: p.x, y: lerp(y, deckEndCenterY, endLock), z: p.z, lat };
    };

    // 注册实时桥面物理查询
    bridgeSurfaceQuery = (x, z) => {
      const rx = x - CAM.x, rz = z - CAM.z;
      const d = rx * head.x + rz * head.y;
      const u = (d - dShore) / span;
      if (u < -0.04 || u > 1.05) return null;
      const uc = clamp(u, 0, 1);
      const centerLat = 0.14 * Math.sin(uc * Math.PI);
      const rawLat = rx * perp.x + rz * perp.y;
      const lat = rawLat - centerLat;
      if (Math.abs(lat) > HALFW + 0.28) return null;
      const c = deckAt(uc);
      return {
        y: c.y + 0.055,
        u: uc,
        lat,
        centerX: c.x,
        centerZ: c.z,
        perpX: perp.x,
        perpZ: perp.y,
        halfW: HALFW,
      };
    };

    // 注册河心八角形木制观景平台物理查询
    islandDeckQuery = (x, z) => {
      const dx = x - iX, dz = z - iZ;
      const dist = Math.hypot(dx, dz);
      if (dist > DECK_R + 0.25) return null;
      const ang = Math.atan2(dz, dx);
      const relA = ang - entryAngle;
      const sector = Math.PI / 4;
      const modA = ((((relA + sector * 0.5) % sector) + sector) % sector) - sector * 0.5;
      const edgeDist = DECK_APOTHEM / Math.max(Math.cos(modA), 0.5);
      if (dist > edgeDist + 0.18) return null;
      const dEntry = Math.abs(Math.atan2(Math.sin(ang - entryAngle), Math.cos(ang - entryAngle)));
      return {
        y: DECK_Y,
        dist,
        edgeDist,
        inEntryOpening: dEntry < 0.24,
        inPlanter: dist < PLANTER_R + 0.36,
        planterR: PLANTER_R,
        cx: iX,
        cz: iZ,
      };
    };

    const NSEG = Math.max(24, Math.round(span/0.6));
    const path = [];
    for (let s=0;s<=NSEG;s++) path.push(deckAt(s/NSEG));
    const tangentAt = (s) => {
      const a = path[Math.max(0,s-1)], b = path[Math.min(NSEG,s+1)];
      return new V(b.x-a.x, b.y-a.y, b.z-a.z).normalize();
    };

    // 1) 三道粗壮纵向承重原木大梁
    for (const side of [-0.95, 0.0, 0.95]){
      for (let s=0;s<NSEG;s++){
        const a = path[s], b = path[s+1];
        const fwd = new V(b.x-a.x, b.y-a.y, b.z-a.z);
        const segLen = fwd.length(); fwd.normalize();
        const right = new V().crossVectors(new V(0,1,0), fwd).normalize();
        const up = new V().crossVectors(fwd, right).normalize();
        const cx = (a.x+b.x)/2 + right.x*side*HALFW;
        const cy = (a.y+b.y)/2 - 0.15;
        const cz = (a.z+b.z)/2 + right.z*side*HALFW;
        addBox(new V(cx,cy,cz), fwd.clone().multiplyScalar(segLen*0.52),
          up.clone().multiplyScalar(0.12), right.clone().multiplyScalar(0.09), brng()*9.0, 1);
      }
    }

    // 合批几何容器（木桥桥墩/护栏/桥灯单独分组，支持 Phase 4 `bridge_module_kit.glb` 无损双容器热切换）
    const stoneGeos = [];
    const snowGeos = [];
    const ironGeos = [];
    const oakGeos = [];
    const pineGeos = [];
    const redGeos = [];
    const goldGeos = [];
    const whiteGeos = [];
    const orangeGeos = [];
    const coneGeos = [];
    const brProcStoneGeos = [];
    const brProcSnowGeos = [];
    const brProcIronGeos = [];
    const brProcOakGeos = [];
    const bridgeDecorSlot = new THREE.Group();
    bridgeDecorSlot.name = 'bridge-decor-slot';
    const bridgeProcDecorGroup = new THREE.Group();
    bridgeProcDecorGroup.name = 'bridge-procedural-decor';
    const bridgeGlbDecorGroup = new THREE.Group();
    bridgeGlbDecorGroup.name = 'bridge-glb-module-kit';
    bridgeDecorSlot.add(bridgeProcDecorGroup, bridgeGlbDecorGroup);
    scene.add(bridgeDecorSlot);
    const hasBridgeKit = !!(heroAssets?.getSlot?.('bridge_module_kit')?.loaded);
    // 4 组木桥 GLB 模块矩阵收集表 → 统一合批为 4 个 InstancedMesh（无条件收集，确保后台流式到达后也能 100% 热挂载不丢栏杆！）
    const brKitMats = {
      Bridge_Pier_Icebreaker: [],
      Bridge_KingPost_Iron: [],
      Bridge_Truss_Panel: [],
      Bridge_Lantern_Gooseneck: [],
    };
    const pushKitMatrix = (partName, px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, order = 'XYZ') => {
      if (!brKitMats[partName]) return;
      const e = new THREE.Euler(rx, ry, rz, order);
      const q = new THREE.Quaternion().setFromEuler(e);
      const m = new THREE.Matrix4().compose(new V(px, py, pz), q, new V(sx, sy, sz));
      brKitMats[partName].push(m);
    };

    const m4Tmp = new THREE.Matrix4();
    const qTmp = new THREE.Quaternion();
    const pushG = (arr, geo, px, py, pz, rx=0, ry=0, rz=0, sx=1, sy=1, sz=1) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2), 2));
      for (const k of Object.keys(g.attributes)) if (k!=='position'&&k!=='normal'&&k!=='uv') g.deleteAttribute(k);
      qTmp.setFromEuler(new THREE.Euler(rx, ry, rz));
      m4Tmp.compose(new V(px, py, pz), qTmp, new V(sx, sy, sz));
      g.applyMatrix4(m4Tmp);
      arr.push(g);
    };
    const pushBeamG = (arr, a, b, rad) => {
      const d = new V().subVectors(b, a);
      const len = d.length();
      if (len < 1e-4) return;
      const g = new THREE.CylinderGeometry(rad, rad, len, 7);
      const q = new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.clone().divideScalar(len));
      const mid = new V().addVectors(a, b).multiplyScalar(0.5);
      const gg = g.toNonIndexed();
      g.dispose();
      if (!gg.attributes.normal) gg.computeVertexNormals();
      if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count*2), 2));
      for (const k of Object.keys(gg.attributes)) if (k!=='position'&&k!=='normal'&&k!=='uv') gg.deleteAttribute(k);
      m4Tmp.compose(mid, q, new V(1, 1, 1));
      gg.applyMatrix4(m4Tmp);
      arr.push(gg);
    };

    // 2) 河道中 3 组实木排架桥墩 + 破冰分水石墩（GLB `Bridge_Pier_Icebreaker` <-> 程序化双容器）
    let pierObsIdx = 1;
    for (const bu of [0.25, 0.50, 0.75]) {
      const s = Math.min(NSEG, Math.round(bu * NSEG));
      const c = deckAt(bu);
      if (pierObsIdx < waterObstaclesArr.length) {
        waterObstaclesArr[pierObsIdx].set(c.x, WATER_Y, c.z, 2.35);
        pierObsIdx += 1;
      }
      const fwd = tangentAt(s);
      const right = new V().crossVectors(new V(0, 1, 0), fwd).normalize();
      const capY = c.y - 0.28;
      const bedC = Math.min(fine.sample(c.x, c.z), WATER_Y - 1.2);
      pushBeamG(brProcOakGeos,
        new V(c.x - right.x*(HALFW+0.32), capY, c.z - right.z*(HALFW+0.32)),
        new V(c.x + right.x*(HALFW+0.32), capY, c.z + right.z*(HALFW+0.32)),
        0.13,
      );
      for (const po of [-HALFW*0.92, 0, HALFW*0.92]) {
        const px = c.x + right.x*po, pz = c.z + right.z*po;
        const bot = Math.min(fine.sample(px, pz) - 0.85, WATER_Y - 1.5);
        pushBeamG(brProcOakGeos, new V(px, bot, pz), new V(px, capY + 0.05, pz), 0.13);
      }
      const pLTop = new V(c.x - right.x*HALFW*0.9, capY - 0.08, c.z - right.z*HALFW*0.9);
      const pRTop = new V(c.x + right.x*HALFW*0.9, capY - 0.08, c.z + right.z*HALFW*0.9);
      const pLBot = new V(c.x - right.x*HALFW*0.9, Math.max(bedC + 0.3, WATER_Y + 0.08), c.z - right.z*HALFW*0.9);
      const pRBot = new V(c.x + right.x*HALFW*0.9, Math.max(bedC + 0.3, WATER_Y + 0.08), c.z + right.z*HALFW*0.9);
      pushBeamG(brProcOakGeos, pLTop, pRBot, 0.065);
      pushBeamG(brProcOakGeos, pRTop, pLBot, 0.065);
      const yawB = Math.atan2(right.x, right.z);
      pushG(brProcStoneGeos, new THREE.BoxGeometry(HALFW*2.42, 0.72, 0.84), c.x, WATER_Y + 0.02, c.z, 0, yawB, 0);
      pushG(brProcStoneGeos, new THREE.CylinderGeometry(0.42, 0.52, 0.74, 3), c.x + right.x*(HALFW*1.32), WATER_Y + 0.02, c.z + right.z*(HALFW*1.32), 0, yawB + Math.PI/2, 0);
      pushG(brProcStoneGeos, new THREE.CylinderGeometry(0.36, 0.44, 0.66, 3), c.x - right.x*(HALFW*1.28), WATER_Y + 0.0, c.z - right.z*(HALFW*1.28), 0, yawB - Math.PI/2, 0);
      pushG(brProcSnowGeos, new THREE.BoxGeometry(HALFW*2.22, 0.12, 0.68), c.x, WATER_Y + 0.40, c.z, 0, yawB, 0);
      pushG(brProcIronGeos, new THREE.BoxGeometry(HALFW*2.54, 0.06, 0.30), c.x, capY, c.z, 0, yawB, 0);

      // Phase 4 Blender 5.3.0 石砌破冰分水桥墩模块（无条件收集，确保后台流式到达/双档热切 100% 挂载）
      {
        const pierTopY = capY - 0.04;
        const pierBotY = Math.min(bedC - 0.35, WATER_Y - 1.15);
        const pierH = Math.max(2.15, pierTopY - pierBotY);
        pushKitMatrix('Bridge_Pier_Icebreaker', c.x, pierBotY, c.z, 0, Math.atan2(-fwd.z, fwd.x), 0, 1.0, pierH / 2.08, 1.0);
      }
    }

    // 1.5) 桥头河岸石砌护岸桥台 & 覆雪木质引桥缓坡（Round 22 P2 升级为 3A `bridge_abutment_kit.glb` 毛石护岸+风化枕木引桥双容器热切换）
    {
      const c0 = deckAt(0.0);
      const fwd0 = tangentAt(0);
      const right0 = new V().crossVectors(new V(0, 1, 0), fwd0).normalize();
      const yaw0 = Math.atan2(fwd0.x, fwd0.z);
      const abutH = Math.max(1.85, (c0.y - (WATER_Y - 1.35)));
      const abutCenterY = c0.y - abutH * 0.5 - 0.04;

      const abutSlotGroup = new THREE.Group();
      abutSlotGroup.name = 'bridge-abutment-slot';
      const abutProcGroup = new THREE.Group();
      abutProcGroup.name = 'bridge-abutment-procedural';
      const abutGlbGroup = new THREE.Group();
      abutGlbGroup.name = 'bridge-abutment-glb';
      abutGlbGroup.position.set(c0.x, c0.y, c0.z);
      abutGlbGroup.rotation.y = yaw0;
      abutSlotGroup.add(abutProcGroup, abutGlbGroup);
      scene.add(abutSlotGroup);

      const abProcStone = [], abProcSnow = [], abProcOak = [];
      pushG(abProcStone, new THREE.BoxGeometry(HALFW * 2.75, abutH, 3.6),
        c0.x + fwd0.x * 0.85, abutCenterY, c0.z + fwd0.z * 0.85, 0, yaw0, 0);
      for (const side of [-1, 1]) {
        pushG(abProcStone, new THREE.BoxGeometry(0.68, abutH + 0.35, 2.8),
          c0.x + right0.x * side * (HALFW + 0.42) + fwd0.x * 0.4, abutCenterY + 0.16, c0.z + right0.z * side * (HALFW + 0.42) + fwd0.z * 0.4, 0, yaw0, 0);
        pushG(abProcSnow, new THREE.BoxGeometry(0.76, 0.16, 2.72),
          c0.x + right0.x * side * (HALFW + 0.42) + fwd0.x * 0.4, c0.y + 0.24, c0.z + right0.z * side * (HALFW + 0.42) + fwd0.z * 0.4, 0, yaw0, 0);
      }
      for (let st = 1; st <= 4; st++) {
        const backDist = st * 0.46;
        const rx = c0.x - fwd0.x * backDist;
        const rz = c0.z - fwd0.z * backDist;
        const gH = fine.sample(rx, rz);
        const ry = Math.max(gH + 0.02, c0.y - st * 0.045);
        pushG(abProcOak, new THREE.BoxGeometry(HALFW * 2.18, 0.11, 0.44), rx, ry, rz, 0, yaw0, 0);
      }
      const addAbutProc = (geos, mat, cast = true) => {
        if (!geos.length) return;
        const merged = mergeGeometries(geos, false);
        geos.forEach((g) => g.dispose());
        if (!merged) return;
        if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) csm.setupMaterial(mat);
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = cast;
        m.receiveShadow = true;
        abutProcGroup.add(m);
      };
      addAbutProc(abProcStone, new THREE.MeshStandardMaterial({ color: 0x525864, roughness: 0.92, metalness: 0.04 }), true);
      addAbutProc(abProcSnow, new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 }), false);
      addAbutProc(abProcOak, new THREE.MeshStandardMaterial({ color: 0x6b4429, roughness: 0.80 }), true);

      if (heroAssets && typeof heroAssets.bindSlot === 'function') {
        heroAssets.bindSlot('bridge_abutment_kit', {
          proceduralGroup: abutProcGroup,
          glbGroup: abutGlbGroup,
          attachRoot: true,
        });
      } else {
        abutGlbGroup.visible = false;
        abutProcGroup.visible = true;
      }
    }

    // 3) 重型防滑错落铺装木板（微幅 ±3mm 真实手工起伏 + 两侧压边木梁与锻铁螺栓头）+ 桥面两侧积雪堆边
    const NPLANK = Math.round(span / 0.34);
    for (let k=0;k<NPLANK;k++){
      const u = (k+0.5)/NPLANK;
      const s = Math.min(NSEG, Math.round(u*NSEG));
      const c = deckAt(u);
      const fwd = tangentAt(s);
      const right = new V().crossVectors(new V(0,1,0), fwd).normalize();
      const up = new V().crossVectors(fwd, right).normalize();
      const microH = (brng() - 0.5) * 0.006;
      addBox(new V(c.x, c.y + microH, c.z),
        right.clone().multiplyScalar(HALFW + 0.10),
        up.clone().multiplyScalar(0.055),
        fwd.clone().multiplyScalar(0.145), brng()*9.0, 0);
      if (k % 3 === 0 && u > 0.04 && u < 0.96) {
        const plankYaw = Math.atan2(fwd.x, fwd.z);
        for (const side of [-1, 1]) {
          pushG(ironGeos, new THREE.CylinderGeometry(0.022, 0.022, 0.022, 6),
            c.x + right.x * side * (HALFW - 0.06), c.y + 0.064, c.z + right.z * side * (HALFW - 0.06), 0, plankYaw, 0);
        }
      }
    }

    // 3.5) Round 44: 连续有机风吹飘雪裙带（彻底取代原 BoxGeometry 豆腐块雪条！76 纵段 × 6 列平滑贴板收薄 + 扫描雪 PBR + 顶点冷影 AO）
    {
      const DRIFT_SEGS = 76;
      const COLS = 6;
      const dPos = [], dUv = [], dCol = [], dIdx = [];
      let baseV = 0;
      for (const side of [-1, 1]) {
        const ph = side < 0 ? 0.6 : 2.3;
        for (let i = 0; i <= DRIFT_SEGS; i++) {
          const t = i / DRIFT_SEGS;
          const u = 0.015 + t * 0.97;
          const s = Math.min(NSEG, Math.round(u * NSEG));
          const c = deckAt(u);
          const fwd = tangentAt(s);
          const right = new V().crossVectors(new V(0, 1, 0), fwd).normalize();
          const endFade = Math.min(1.0, Math.min(t / 0.07, (1.0 - t) / 0.07));
          // 沿桥长度有机风吹起伏：波浪宽度 0.34~0.58m，靠护栏立柱处自然堆厚
          const wWave = 0.44 + 0.12 * Math.sin(u * 23.0 + ph) + 0.06 * Math.cos(u * 47.0 - ph * 1.4);
          const hWave = (0.125 + 0.042 * Math.sin(u * 19.0 + ph * 1.7) + 0.022 * Math.cos(u * 41.0 + ph)) * endFade;
          const deckTop = c.y + 0.056;
          // 6 列横断面：外柱脚贴梁 -> 护栏内沿雪脊最高点 -> 柔坡中腹 -> 前锋收薄贴合木板
          const latFracs = [-0.08, 0.05, 0.24, 0.50, 0.78, 1.0];
          const hProfs   = [0.06,  0.94, 1.00, 0.62, 0.20, 0.00];
          for (let j = 0; j < COLS; j++) {
            const lf = latFracs[j];
            const distFromRail = lf * wWave;
            const lat = side * (HALFW + 0.04 - distFromRail);
            const vx = c.x + right.x * lat;
            const vz = c.z + right.z * lat;
            const vy = j === 0
              ? (deckTop - 0.018)
              : (deckTop + 0.002 + hWave * hProfs[j] + (j > 0 && j < COLS - 1 ? 0.008 * Math.sin(u * 61.0 + j * 1.9 + ph) * endFade : 0));
            dPos.push(vx, vy, vz);
            dUv.push(lf * 1.6, u * (span * 0.45));
            const aoK = j === 0 ? 0.80 : (j === 1 ? 0.92 : (j === 2 ? 0.99 : (j === COLS - 1 ? 0.88 : 0.96)));
            dCol.push(aoK * 0.95, aoK * 0.975, aoK * 1.0);
          }
          if (i < DRIFT_SEGS) {
            for (let j = 0; j < COLS - 1; j++) {
              const a = baseV + i * COLS + j;
              const b = a + 1;
              const cc = a + COLS;
              const d = cc + 1;
              if (side > 0) dIdx.push(a, cc, b, b, cc, d);
              else dIdx.push(a, b, cc, b, d, cc);
            }
          }
        }
        baseV += (DRIFT_SEGS + 1) * COLS;
      }
      const driftGeo = new THREE.BufferGeometry();
      driftGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
      driftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUv, 2));
      driftGeo.setAttribute('color', new THREE.Float32BufferAttribute(dCol, 3));
      driftGeo.setIndex(dIdx);
      driftGeo.computeVertexNormals();
      const brSnowPBR = pbrSuite?.snow ? pbrSuite.snow.cloneWithRepeat(1.8, 1.8) : null;
      const brDriftMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: brSnowPBR ? brSnowPBR.albedo : null,
        normalMap: brSnowPBR ? brSnowPBR.normal_gl : null,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: brSnowPBR ? brSnowPBR.orm : null,
        roughness: 0.84,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      csm.setupMaterial(brDriftMat);
      {
        const prevDriftOBC = brDriftMat.onBeforeCompile;
        brDriftMat.onBeforeCompile = (shader, rendererRef) => {
          if (typeof prevDriftOBC === 'function') prevDriftOBC(shader, rendererRef);
          shader.uniforms.uR54 = U.uR54;
          shader.uniforms.uDeckBridgeMap = U.uDeckBridgeMap;
          shader.uniforms.uDeckBridgeBounds = U.uDeckBridgeBounds;
          shader.uniforms.uHasDeckBridgeMap = U.uHasDeckBridgeMap;
          shader.uniforms.uDeckBridgeWarmPeak = U.uDeckBridgeWarmPeak;
          shader.uniforms.uSunDir = U.uSunDir;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vBrDriftWp;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBrDriftWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
uniform float uR54;
uniform sampler2D uDeckBridgeMap;
uniform vec4 uDeckBridgeBounds;
uniform float uHasDeckBridgeMap;
uniform float uDeckBridgeWarmPeak;
uniform vec3 uSunDir;
varying vec3 vBrDriftWp;`)
            .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 _drDb = vec3(1.0, 0.0, 1.0);
  float _drDbMask = 0.0;
  if (uR54 > 0.5 && uHasDeckBridgeMap > 0.5) {
    vec2 _drUv = (vBrDriftWp.xz - uDeckBridgeBounds.xy) * uDeckBridgeBounds.zw;
    if (_drUv.x >= 0.0 && _drUv.x <= 1.0 && _drUv.y >= 0.0 && _drUv.y <= 1.0) {
      _drDb = texture2D(uDeckBridgeMap, _drUv).rgb;
      _drDbMask = 1.0;
      float _drAo = mix(0.56, 1.02, _drDb.r) * mix(0.82, 1.01, _drDb.b);
      diffuseColor.rgb *= _drAo;
    }
  }`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (_drDbMask > 0.5 && _drDb.g > 0.01) {
    float _drNight = 1.0 - smoothstep(0.02, 0.24, uSunDir.y);
    float _drWarmE = _drDb.g * _drDb.g * clamp(uDeckBridgeWarmPeak, 0.35, 1.35);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.30) * _drWarmE * 0.24 * _drNight;
  }`);
        };
        brDriftMat.customProgramCacheKey = () => 'bridge_snow_drift_r54_v1';
      }
      const brDriftMesh = new THREE.Mesh(driftGeo, brDriftMat);
      brDriftMesh.name = 'bridge-snow-drifts';
      brDriftMesh.castShadow = true;
      brDriftMesh.receiveShadow = true;
      scene.add(brDriftMesh);
    }

    // 4) 粗壮原木护栏 + X 形斜撑 + 柱头雪帽 + 锻铁箍 + 4 盏天鹅颈锻铁暖光桥灯（GLB 模块套件 <-> 程序化双容器）
    const POSTS = Math.max(7, Math.round(span / 2.45));
    const postTops = { '-1': [], '1': [] };
    const postMids = { '-1': [], '1': [] };
    const postBots = { '-1': [], '1': [] };
    const postBases = { '-1': [], '1': [] };
    const postMeta = { '-1': [], '1': [] };
    for (let pI=0; pI<=POSTS; pI++){
      const u = pI/POSTS;
      const s = Math.min(NSEG, Math.round(u*NSEG));
      const c = deckAt(u);
      const fwd = tangentAt(s);
      const right = new V().crossVectors(new V(0,1,0), fwd).normalize();
      const postYaw = Math.atan2(-fwd.z, fwd.x);
      for (const side of [-1, 1]){
        const ex = c.x + right.x*side*(HALFW + 0.06), ez = c.z + right.z*side*(HALFW + 0.06);
        const top = c.y + 1.12;
        const bot = c.y - 0.28;
        pushBeamG(brProcOakGeos, new V(ex, bot, ez), new V(ex, top, ez), 0.075);
        pushG(brProcIronGeos, new THREE.BoxGeometry(0.19, 0.09, 0.19), ex, c.y - 0.04, ez);
        pushG(brProcOakGeos, new THREE.ConeGeometry(0.10, 0.11, 4), ex, top + 0.045, ez, 0, Math.PI / 4, 0);
        pushG(brProcSnowGeos, new THREE.SphereGeometry(0.105, 14, 9), ex, top + 0.088, ez, 0, 0, 0, 1.14, 0.44, 1.14);
        postTops[side].push(new V(ex, top - 0.08, ez));
        postMids[side].push(new V(ex, c.y + 0.52, ez));
        postBots[side].push(new V(ex, c.y + 0.12, ez));
        postBases[side].push(new V(ex, c.y - 0.10, ez));
        postMeta[side].push({ ex, ey: c.y, ez, postYaw, right: right.clone() });

        pushKitMatrix('Bridge_KingPost_Iron', ex, c.y - 0.10, ez, 0, postYaw, 0, 1, 1, 1);
      }
    }
    for (const side of [-1, 1]){
      for (let i=0;i<postTops[side].length-1;i++){
        pushBeamG(brProcOakGeos, postTops[side][i], postTops[side][i+1], 0.055);
        pushBeamG(brProcOakGeos, postMids[side][i], postMids[side][i+1], 0.038);
        pushBeamG(brProcOakGeos, postTops[side][i], postBots[side][i+1], 0.030);
        pushBeamG(brProcOakGeos, postBots[side][i], postTops[side][i+1], 0.030);

        {
          const p0 = postBases[side][i];
          const p1 = postBases[side][i + 1];
          const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
          const horiz = Math.hypot(dx, dz) || 1;
          const segLen = Math.hypot(horiz, dy);
          pushKitMatrix(
            'Bridge_Truss_Panel',
            (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5 + 0.08, (p0.z + p1.z) * 0.5,
            0, Math.atan2(-dz, dx), Math.atan2(dy, horiz),
            segLen / 2.40, 0.96, 1.0, 'YXZ',
          );
        }
      }
    }

    const lanternGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4aa, emissive: 0xff9a38, emissiveIntensity: 2.3, roughness: 0.24,
    });
    const outdoorLanternPositions = [];
    const addWarmLantern = (px, py, pz, lightInt = 5.5, targetProcArr = ironGeos, parentObj = scene) => {
      // 3A 锻铁四柱保护笼 + 锥形防雪铜顶盖 + 底座
      pushG(targetProcArr, new THREE.ConeGeometry(0.15, 0.12, 6), px, py + 0.18, pz);
      pushG(targetProcArr, new THREE.CylinderGeometry(0.11, 0.09, 0.05, 6), px, py + 0.12, pz);
      pushG(targetProcArr, new THREE.CylinderGeometry(0.085, 0.11, 0.06, 6), px, py - 0.14, pz);
      for (let b = 0; b < 4; b++) {
        const ba = (b / 4) * Math.PI * 2 + Math.PI / 4;
        pushG(targetProcArr, new THREE.CylinderGeometry(0.008, 0.008, 0.24, 5), px + Math.cos(ba) * 0.082, py, pz + Math.sin(ba) * 0.082);
      }
      const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.20, 8), lanternGlassMat);
      lm.position.set(px, py, pz);
      parentObj.add(lm);
      outdoorLanternPositions.push(new THREE.Vector3(px, py, pz));
      if (lightInt > 0) {
        const pl = new THREE.PointLight(0xffac52, lightInt, 18, 1.45);
        pl.position.set(px, py, pz);
        scene.add(pl);
      }
    };
    // 桥头桥尾 4 盏天鹅颈锻铁暖光灯（GLB 模式下挂载 Blender 天鹅颈铜顶马灯，程序化模式下使用锻铁护笼灯）
    const bridgeLanternPosts = [
      { side: 1, idx: 0, light: 4.8 },
      { side: -1, idx: 0, light: 0 },
      { side: -1, idx: POSTS, light: 4.8 },
      { side: 1, idx: POSTS, light: 0 },
    ];
    for (const bp of bridgeLanternPosts) {
      const m = postMeta[bp.side][bp.idx];
      if (!m) continue;
      // 程序化灯（仅 procedural 模式可见）
      addWarmLantern(m.ex, m.ey + 1.26, m.ez, bp.light, brProcIronGeos, bridgeProcDecorGroup);
      // GLB 天鹅颈铜顶桥灯（向桥面内侧优雅悬挑，无条件收集以支持异步流式/双档热切）
      {
        const inwardX = -bp.side * m.right.x;
        const inwardZ = -bp.side * m.right.z;
        pushKitMatrix('Bridge_Lantern_Gooseneck', m.ex, m.ey + 1.18, m.ez, 0, Math.atan2(-inwardX, -inwardZ), 0, 1, 1, 1);
      }
    }
    scene.userData.outdoorLanternPositions = outdoorLanternPositions;

    // 将 4 类木桥 GLB 模块构建为多材质合批 InstancedMesh（支持同步初始化、HTTP 异步热挂载与 high <-> performance 双档无重影热切换）
    let mountedBridgeKitSrcRoot = null;
    const mountBridgeKit = (kitRoot) => {
      if (!kitRoot || mountedBridgeKitSrcRoot === kitRoot) return;
      mountedBridgeKitSrcRoot = kitRoot;
      bridgeGlbDecorGroup.clear();
      for (const [partName, mats] of Object.entries(brKitMats)) {
        if (!mats.length) continue;
        const srcNode = kitRoot.getObjectByName(partName);
        if (!srcNode) continue;
        const srcMeshes = [];
        if (srcNode.isMesh) srcMeshes.push(srcNode);
        else srcNode.traverse?.((o) => { if (o.isMesh) srcMeshes.push(o); });
        for (let mi = 0; mi < srcMeshes.length; mi++) {
          const srcMesh = srcMeshes[mi];
          if (!srcMesh?.geometry || !srcMesh?.material) continue;
          const inst = new THREE.InstancedMesh(srcMesh.geometry, srcMesh.material, mats.length);
          inst.name = `${partName}_instanced_${mi}`;
          inst.castShadow = srcMesh.castShadow !== false;
          inst.receiveShadow = srcMesh.receiveShadow !== false;
          inst.frustumCulled = false;
          for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          bridgeGlbDecorGroup.add(inst);
        }
      }
    };
    if (hasBridgeKit) mountBridgeKit(heroAssets.getSlot('bridge_module_kit')?.root);

    // 合并程序化木桥装饰并绑定 Phase 4 `bridge_module_kit` 双容器
    const addBridgeProcMerged = (geos, mat, cast = true) => {
      if (!geos.length) return;
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) return;
      if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) csm.setupMaterial(mat);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      bridgeProcDecorGroup.add(mesh);
    };
    addBridgeProcMerged(brProcStoneGeos, new THREE.MeshStandardMaterial({ color: 0x525864, roughness: 0.92, metalness: 0.04 }), true);
    addBridgeProcMerged(brProcSnowGeos, new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 }), false);
    addBridgeProcMerged(brProcIronGeos, new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.45, metalness: 0.82 }), true);
    addBridgeProcMerged(brProcOakGeos, new THREE.MeshStandardMaterial({ color: 0x543a24, roughness: 0.88 }), true);
    if (heroAssets && typeof heroAssets.bindSlot === 'function') {
      heroAssets.bindSlot('bridge_module_kit', {
        proceduralGroup: bridgeProcDecorGroup,
        glbGroup: bridgeGlbDecorGroup,
        attachRoot: false,
        onLoaded: (root) => mountBridgeKit(root),
      });
    } else {
      bridgeGlbDecorGroup.visible = false;
      bridgeProcDecorGroup.visible = true;
    }

    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bpos), 3));
    bgeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bnrm), 3));
    bgeo.setAttribute('aWood', new THREE.BufferAttribute(new Float32Array(bwood), 2));
    const buvAttr = new THREE.BufferAttribute(new Float32Array(buv), 2);
    bgeo.setAttribute('uv', buvAttr);
    bgeo.setAttribute('uv1', buvAttr.clone());
    bgeo.setIndex(bidx);
    const hasBridgeScanDeck = !!(pbrSuite?.deck_planks && pbrSuite.report?.deck_planks?.loaded !== false);
    let bmat;
    if (hasBridgeScanDeck) {
      const bridgeScan = pbrSuite.deck_planks.cloneWithRepeat(1.0, 1.0);
      bmat = new THREE.MeshStandardMaterial({
        map: bridgeScan.albedo,
        normalMap: bridgeScan.normal_gl,
        normalScale: new THREE.Vector2(1.38, 1.38),
        roughnessMap: bridgeScan.orm,
        aoMap: bridgeScan.orm,
        aoMapIntensity: 0.78,
        roughness: 0.95,
        metalness: 0.04,
        envMapIntensity: 0.92,
        side: THREE.DoubleSide,
      });
      csm.setupMaterial(bmat);
      const prevBridgeOBC = bmat.onBeforeCompile;
      bmat.onBeforeCompile = (shader, rendererRef) => {
        if (typeof prevBridgeOBC === 'function') prevBridgeOBC(shader, rendererRef);
        shader.uniforms.uR54 = U.uR54;
        shader.uniforms.uDeckBridgeMap = U.uDeckBridgeMap;
        shader.uniforms.uDeckBridgeBounds = U.uDeckBridgeBounds;
        shader.uniforms.uHasDeckBridgeMap = U.uHasDeckBridgeMap;
        shader.uniforms.uDeckBridgeWarmPeak = U.uDeckBridgeWarmPeak;
        shader.uniforms.uSunDir = U.uSunDir;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 aWood;\nvarying vec2 vBridgeWood;\nvarying vec3 vBridgeWp;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBridgeWood = aWood;\nvBridgeWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
uniform float uR54;
uniform sampler2D uDeckBridgeMap;
uniform vec4 uDeckBridgeBounds;
uniform float uHasDeckBridgeMap;
uniform float uDeckBridgeWarmPeak;
uniform vec3 uSunDir;
varying vec2 vBridgeWood;
varying vec3 vBridgeWp;
float brDeckHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float brDeckNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(brDeckHash(i), brDeckHash(i+vec2(1,0)), f.x), mix(brDeckHash(i+vec2(0,1)), brDeckHash(i+vec2(1,1)), f.x), f.y);
}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
  float brMacro = brDeckNoise(vBridgeWp.xz * 0.30) * 0.65 + brDeckNoise(vBridgeWp.xz * 0.78 + vec2(3.7, -2.4)) * 0.35;
  float plankTone = mix(0.84, 1.14, fract(sin(vBridgeWood.x * 19.37) * 43758.5453));
  float beamDark = mix(1.0, 0.74, step(0.5, vBridgeWood.y));
  diffuseColor.rgb *= mix(0.80, 1.14, brMacro) * plankTone * beamDark;
  vec3 _brDb = vec3(1.0, 0.0, 1.0);
  float _brDbMask = 0.0;
  if (uR54 > 0.5 && uHasDeckBridgeMap > 0.5) {
    vec2 _brUv = (vBridgeWp.xz - uDeckBridgeBounds.xy) * uDeckBridgeBounds.zw;
    if (_brUv.x >= 0.0 && _brUv.x <= 1.0 && _brUv.y >= 0.0 && _brUv.y <= 1.0) {
      _brDb = texture2D(uDeckBridgeMap, _brUv).rgb;
      _brDbMask = 1.0;
      float _brAo = mix(0.48, 1.03, _brDb.r) * mix(0.76, 1.02, _brDb.b);
      diffuseColor.rgb *= _brAo;
    }
  }`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (_brDbMask > 0.5 && _brDb.g > 0.01) {
    float _brNight = 1.0 - smoothstep(0.02, 0.24, uSunDir.y);
    float _brWarmE = _brDb.g * _brDb.g * clamp(uDeckBridgeWarmPeak, 0.35, 1.35);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.64, 0.26) * _brWarmE * 0.38 * _brNight;
  }`);
      };
      bmat.customProgramCacheKey = () => 'bridge_scan_deck_v2_r54';
    } else {
      bmat = new THREE.ShaderMaterial({ uniforms: withU({}),
        vertexShader: SH.bridgeVert, fragmentShader: SH.bridgeFrag(COMMON), side: THREE.DoubleSide });
    }
    const bridge = new THREE.Mesh(bgeo, bmat);
    bridge.frustumCulled = false;
    bridge.castShadow = true;
    bridge.receiveShadow = true;
    scene.add(bridge);

    // ── 任务二：河心“圣诞木制观景平台 + 中心泥土树池”（0 高差接驳木桥，全合批低 Draw Call）──
    const islBulbPos = [];
    const islBulbCol = [];
    const xmasCols = [
      new THREE.Color(0xffd278),
      new THREE.Color(0xff4a3d),
      new THREE.Color(0xffb438),
      new THREE.Color(0x46dc82),
      new THREE.Color(0xfff0c2),
    ];

    // 2.1 八角形架空实木甲板（异步分行生成，零卡顿）
    const deckPBR = await makeIslandPBRTexAsync('deck', 0.78, 0.82, '正在铺设河心岛实木甲板…');
    const deckThickness = 0.24;
    const octShape = new THREE.Shape();
    const octVerts = [];
    for (let k = 0; k < 8; k++) {
      const a = entryAngle + (k - 0.5) * (Math.PI / 4);
      const vx = Math.cos(a) * DECK_R;
      const vz = Math.sin(a) * DECK_R;
      octVerts.push({ x: iX + vx, z: iZ + vz, a });
      if (k === 0) octShape.moveTo(vx, -vz);
      else octShape.lineTo(vx, -vz);
    }
    octShape.closePath();
    const deckGeo = new THREE.ExtrudeGeometry(octShape, {
      depth: deckThickness,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    deckGeo.rotateX(-Math.PI / 2);
    {
      const pos = deckGeo.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      const cA = Math.cos(-entryAngle), sA = Math.sin(-entryAngle);
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), pz = pos.getZ(i);
        uv[i * 2] = (px * cA - pz * sA) / 2.6;
        uv[i * 2 + 1] = (px * sA + pz * cA) / 2.2;
      }
      deckGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    // 河心平台 3A 真实摄影扫描木甲板（PolyHaven dark_wooden_planks + 边缘霜雪 + 宏观破重复 + 道具脚底接触阴影 AO）
    const hasScanDeck = !!(pbrSuite?.deck_planks && pbrSuite.report?.deck_planks?.loaded !== false);
    const deckScan = hasScanDeck ? pbrSuite.deck_planks.cloneWithRepeat(1.15, 1.15) : null;
    if (deckGeo.attributes.uv && !deckGeo.attributes.uv1) {
      deckGeo.setAttribute('uv1', deckGeo.attributes.uv.clone());
    }
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckScan ? deckScan.albedo : deckPBR.map,
      normalMap: deckScan ? deckScan.normal_gl : deckPBR.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: deckScan ? deckScan.orm : deckPBR.roughnessMap,
      aoMap: deckScan ? deckScan.orm : null,
      aoMapIntensity: 0.78,
      roughness: deckScan ? 0.96 : 0.84,
      metalness: 0.04,
      envMapIntensity: 0.95,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    csm.setupMaterial(deckMat);
    {
      const prevDeckOBC = deckMat.onBeforeCompile;
      deckMat.onBeforeCompile = (shader, rendererRef) => {
        if (typeof prevDeckOBC === 'function') prevDeckOBC(shader, rendererRef);
        shader.uniforms.uDeckCenter = { value: new THREE.Vector3(iX, DECK_Y, iZ) };
        shader.uniforms.uDeckRadius = { value: DECK_R };
        shader.uniforms.uPlanterR = { value: PLANTER_R };
        shader.uniforms.uR54 = U.uR54;
        shader.uniforms.uDeckBridgeMap = U.uDeckBridgeMap;
        shader.uniforms.uDeckBridgeBounds = U.uDeckBridgeBounds;
        shader.uniforms.uHasDeckBridgeMap = U.uHasDeckBridgeMap;
        shader.uniforms.uDeckBridgeWarmPeak = U.uDeckBridgeWarmPeak;
        shader.uniforms.uSunDir = U.uSunDir;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vDeckWp;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDeckWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
uniform vec3 uDeckCenter;
uniform float uDeckRadius;
uniform float uPlanterR;
uniform float uR54;
uniform sampler2D uDeckBridgeMap;
uniform vec4 uDeckBridgeBounds;
uniform float uHasDeckBridgeMap;
uniform float uDeckBridgeWarmPeak;
uniform vec3 uSunDir;
varying vec3 vDeckWp;
float deckHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float deckNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(deckHash(i), deckHash(i+vec2(1,0)), f.x), mix(deckHash(i+vec2(0,1)), deckHash(i+vec2(1,1)), f.x), f.y);
}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
  vec2 dRel = vDeckWp.xz - uDeckCenter.xz;
  float dR = length(dRel);
  // 宏观破重复潮湿与老木深浅变化（彻底消灭瓷砖平铺重复感）
  float macroVar = deckNoise(vDeckWp.xz * 0.28) * 0.65 + deckNoise(vDeckWp.xz * 0.72 + vec2(4.2, -3.1)) * 0.35;
  diffuseColor.rgb *= mix(0.76, 1.16, macroVar);
  // 护栏外缘 1.3m 与木板缝隙自然薄霜积雪（中央主步径被踩净露湿润深木）
  float rimSnow = smoothstep(uDeckRadius - 2.35, uDeckRadius - 0.55, dR) * smoothstep(0.32, 0.78, macroVar + 0.14);
  float planterFrost = smoothstep(uPlanterR + 0.95, uPlanterR + 0.08, dR) * 0.42 * macroVar;
  float deckFrost = clamp(rimSnow * 0.78 + planterFrost, 0.0, 0.84);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.81, 0.91), deckFrost);
  // Round 54: 优先采样 512² Cycles 真实物理接触光图（树池/护栏/拱门/雪人/雪橇/长椅/邮筒/烟花台/雪球站全接地）
  vec3 _dkDb = vec3(1.0, 0.0, 1.0);
  float _dkDbMask = 0.0;
  if (uR54 > 0.5 && uHasDeckBridgeMap > 0.5) {
    vec2 _dkUv = (vDeckWp.xz - uDeckBridgeBounds.xy) * uDeckBridgeBounds.zw;
    if (_dkUv.x >= 0.0 && _dkUv.x <= 1.0 && _dkUv.y >= 0.0 && _dkUv.y <= 1.0) {
      _dkDb = texture2D(uDeckBridgeMap, _dkUv).rgb;
      _dkDbMask = 1.0;
    }
  }
  if (_dkDbMask > 0.5) {
    float bakedContact = mix(0.38, 1.04, _dkDb.r);
    float bakedMacro = mix(0.74, 1.02, _dkDb.b);
    diffuseColor.rgb *= bakedContact * bakedMacro;
  } else {
    float planterAO = smoothstep(uPlanterR + 0.02, uPlanterR + 0.95, dR);
    float railAO = smoothstep(uDeckRadius - 0.12, uDeckRadius - 1.05, dR);
    float contactAO = mix(0.46, 1.0, planterAO) * mix(0.56, 1.0, railAO);
    diffuseColor.rgb *= contactAO;
  }`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (_dkDbMask > 0.5 && _dkDb.g > 0.01) {
    float _dkNight = 1.0 - smoothstep(0.02, 0.24, uSunDir.y);
    float _dkWarmE = _dkDb.g * _dkDb.g * clamp(uDeckBridgeWarmPeak, 0.35, 1.35);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.65, 0.28) * _dkWarmE * 0.44 * _dkNight;
  }`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  // 中央走道踩踏半湿微高光（0.42）vs 边缘粉雪哑光（0.92）拉开 3A 材质质感跨度
  float walkWet = (1.0 - smoothstep(uPlanterR + 0.3, uDeckRadius - 1.4, length(vDeckWp.xz - uDeckCenter.xz))) * smoothstep(0.35, 0.75, deckNoise(vDeckWp.xz * 0.42));
  roughnessFactor = clamp(mix(roughnessFactor, 0.40, walkWet * 0.58), 0.32, 0.96);
  roughnessFactor = mix(roughnessFactor, 0.92, smoothstep(uDeckRadius - 2.2, uDeckRadius - 0.6, length(vDeckWp.xz - uDeckCenter.xz)) * 0.65);`);
      };
      deckMat.customProgramCacheKey = () => 'aaa-island-deck-planks-v2-r54';
      deckMat.needsUpdate = true;
    }
    deckMesh.position.set(iX, DECK_Y - deckThickness - 0.03, iZ);
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    deckMesh.userData.noRefr = true;
    scene.add(deckMesh);

    // 2.2 平台下方粗大原木支撑桩（外圈 16 + 内圈 8 根扎入河床与冻土）+ 纵横承重木梁
    for (let k = 0; k < 16; k++) {
      const a = entryAngle + (k / 16) * Math.PI * 2;
      const pr = DECK_APOTHEM - 0.35;
      const px = iX + Math.cos(a) * pr, pz = iZ + Math.sin(a) * pr;
      const botY = Math.min(fine.sample(px, pz) - 0.8, WATER_Y - 1.3);
      const h = (DECK_Y - 0.16) - botY;
      pushG(oakGeos, new THREE.CylinderGeometry(0.17, 0.21, h, 8), px, botY + h * 0.5, pz);
      pushG(ironGeos, new THREE.CylinderGeometry(0.20, 0.20, 0.10, 8), px, DECK_Y - 0.32, pz);
      const baseSnowY = Math.max(fine.sample(px, pz), WATER_Y + 0.03);
      pushG(snowGeos, new THREE.SphereGeometry(0.36, 7, 5), px, baseSnowY + 0.05, pz, 0, 0, 0, 1.25, 0.42, 1.25);
    }
    for (let k = 0; k < 8; k++) {
      const a = entryAngle + (k / 8) * Math.PI * 2 + Math.PI / 8;
      const pr = DECK_APOTHEM * 0.54;
      const px = iX + Math.cos(a) * pr, pz = iZ + Math.sin(a) * pr;
      const botY = fine.sample(px, pz) - 0.7;
      const h = (DECK_Y - 0.18) - botY;
      if (h > 0.2) pushG(oakGeos, new THREE.CylinderGeometry(0.16, 0.19, h, 8), px, botY + h * 0.5, pz);
    }
    for (const off of [-4.8, -2.4, 0, 2.4, 4.8]) {
      const lenB = Math.sqrt(Math.max(4, DECK_APOTHEM * DECK_APOTHEM - off * off)) * 1.92;
      pushG(oakGeos, new THREE.BoxGeometry(lenB, 0.26, 0.22),
        iX - Math.sin(entryAngle) * off, DECK_Y - 0.36, iZ + Math.cos(entryAngle) * off, 0, -entryAngle, 0);
      pushG(oakGeos, new THREE.BoxGeometry(0.22, 0.24, lenB),
        iX + Math.cos(entryAngle) * off, DECK_Y - 0.56, iZ + Math.sin(entryAngle) * off, 0, -entryAngle, 0);
    }

    // 2.3 环岛八角木护栏（第 0 条正对木桥的边完全敞开，其余 7 边升级为 3A 雕花橡木铁艺雪花护栏 `platform_railing_kit.glb` 双容器 InstancedMesh！）
    const railSlotRoot = new THREE.Group();
    railSlotRoot.name = 'platform-railing-slot';
    const railProcGroup = new THREE.Group();
    railProcGroup.name = 'platform-railing-procedural';
    const railGlbGroup = new THREE.Group();
    railGlbGroup.name = 'platform-railing-glb';
    railSlotRoot.add(railProcGroup, railGlbGroup);
    scene.add(railSlotRoot);

    const hasPlatformRailingKit = !!(heroAssets?.getSlot?.('platform_railing_kit')?.loaded);
    const railPanelMats = [];
    const railPostMats = [];
    const railProcOak = [], railProcIron = [], railProcSnow = [], railProcPine = [], railProcRed = [], railProcGold = [];

    for (let k = 0; k < 8; k++) {
      const v0 = octVerts[k];
      const v1 = octVerts[(k + 1) % 8];
      const mx = (v0.x + v1.x) * 0.5, mz = (v0.z + v1.z) * 0.5;
      const ex = v1.x - v0.x, ez = v1.z - v0.z;
      const eLen = Math.hypot(ex, ez);
      const eYaw = Math.atan2(ex, ez);
      pushG(oakGeos, new THREE.BoxGeometry(0.20, 0.30, eLen + 0.18), mx, DECK_Y - 0.14, mz, 0, eYaw, 0);
      if (k === 0) continue;

      // 无条件收集八角平台护栏矩阵，确保后台流式到达也能热挂载
      {
        const panelYaw = eYaw + Math.PI * 0.5;
        const panelScaleX = (eLen * 0.5) / 3.20;
        for (const tMid of [0.25, 0.75]) {
          const px = lerp(v0.x, v1.x, tMid) - (mx - iX) * 0.024;
          const pz = lerp(v0.z, v1.z, tMid) - (mz - iZ) * 0.024;
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, panelYaw, 0));
          railPanelMats.push(new THREE.Matrix4().compose(new V(px, DECK_Y, pz), q, new V(panelScaleX, 1.0, 1.0)));
        }
        for (const tPost of [0.0, 0.5, 1.0]) {
          if (tPost === 1.0 && k < 7) continue;
          const px = lerp(v0.x, v1.x, tPost) - (mx - iX) * 0.024;
          const pz = lerp(v0.z, v1.z, tPost) - (mz - iZ) * 0.024;
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, panelYaw, 0));
          railPostMats.push(new THREE.Matrix4().compose(new V(px, DECK_Y, pz), q, new V(1, 1, 1)));
        }
      }

      for (const t of [0.0, 0.5, 1.0]) {
        const px = lerp(v0.x, v1.x, t) - (mx - iX) * 0.025;
        const pz = lerp(v0.z, v1.z, t) - (mz - iZ) * 0.025;
        pushG(railProcOak, new THREE.BoxGeometry(0.15, 1.08, 0.15), px, DECK_Y + 0.54, pz, 0, eYaw, 0);
        pushG(railProcIron, new THREE.BoxGeometry(0.19, 0.08, 0.19), px, DECK_Y + 0.04, pz, 0, eYaw, 0);
        if (t === 0.5) pushG(railProcSnow, new THREE.SphereGeometry(0.11, 7, 5), px, DECK_Y + 1.11, pz, 0, 0, 0, 1.2, 0.48, 1.2);
      }
      pushG(railProcOak, new THREE.BoxGeometry(0.13, 0.10, eLen), mx, DECK_Y + 1.02, mz, 0, eYaw, 0);
      pushG(railProcSnow, new THREE.BoxGeometry(0.14, 0.06, eLen * 0.94), mx, DECK_Y + 1.10, mz, 0, eYaw, 0);
      pushG(railProcOak, new THREE.BoxGeometry(0.08, 0.08, eLen), mx, DECK_Y + 0.52, mz, 0, eYaw, 0);
      pushG(railProcOak, new THREE.BoxGeometry(0.08, 0.08, eLen), mx, DECK_Y + 0.18, mz, 0, eYaw, 0);
      for (let g = 0; g <= 10; g++) {
        const u = g / 10;
        const droop = Math.sin(u * Math.PI * 2) * 0.08;
        const gx = lerp(v0.x, v1.x, u), gz = lerp(v0.z, v1.z, u);
        const gy = DECK_Y + 0.88 - Math.abs(droop);
        pushG(railProcPine, new THREE.ConeGeometry(0.10, 0.22, 6), gx, gy, gz, 0.45, eYaw + g * 1.1, 0.5);
        pushG(railProcPine, new THREE.ConeGeometry(0.09, 0.20, 6), gx, gy - 0.03, gz, -0.42, eYaw - g * 0.9, -0.45);
        if (g === 5) {
          pushG(railProcRed, new THREE.TorusGeometry(0.065, 0.022, 6, 12), gx, gy - 0.02, gz, 0, eYaw, 0.4);
          pushG(railProcGold, new THREE.SphereGeometry(0.035, 7, 5), gx, gy - 0.10, gz);
        }
        if (g % 2 === 1) {
          islBulbPos.push(gx, gy - 0.07, gz);
          islBulbCol.push(xmasCols[(k * 5 + g) % xmasCols.length]);
        }
      }
      pushG(ironGeos, new THREE.BoxGeometry(0.24, 0.26, 0.24), v0.x, DECK_Y - 0.14, v0.z, 0, eYaw, 0);
      const cornerSnowX = v0.x + (iX - v0.x) * 0.12;
      const cornerSnowZ = v0.z + (iZ - v0.z) * 0.12;
      pushG(snowGeos, new THREE.SphereGeometry(0.68, 8, 6), cornerSnowX, DECK_Y + 0.05, cornerSnowZ, 0, k * 1.1, 0, 1.35, 0.24, 0.95);
    }

    let mountedRailKitSrcRoot = null;
    const mountPlatformRailingKit = (rKitRoot) => {
      if (!rKitRoot || mountedRailKitSrcRoot === rKitRoot) return;
      mountedRailKitSrcRoot = rKitRoot;
      railGlbGroup.clear();
      const mountKitInst = (partName, mats) => {
        if (!mats.length) return;
        const srcNode = rKitRoot.getObjectByName(partName);
        if (!srcNode) return;
        const srcMeshes = [];
        if (srcNode.isMesh) srcMeshes.push(srcNode);
        else srcNode.traverse?.((o) => { if (o.isMesh) srcMeshes.push(o); });
        for (let mi = 0; mi < srcMeshes.length; mi++) {
          const srcMesh = srcMeshes[mi];
          if (!srcMesh?.geometry || !srcMesh?.material) continue;
          const inst = new THREE.InstancedMesh(srcMesh.geometry, srcMesh.material, mats.length);
          inst.name = `${partName}_instanced_${mi}`;
          inst.castShadow = srcMesh.castShadow !== false;
          inst.receiveShadow = srcMesh.receiveShadow !== false;
          inst.frustumCulled = false;
          for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          railGlbGroup.add(inst);
        }
      };
      mountKitInst('Platform_Railing_Panel', railPanelMats);
      mountKitInst('Platform_Corner_Post', railPostMats);
    };
    if (hasPlatformRailingKit) mountPlatformRailingKit(heroAssets.getSlot('platform_railing_kit')?.root);
    const addRailProc = (geos, mat, cast = true) => {
      if (!geos.length) return;
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) return;
      if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) csm.setupMaterial(mat);
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      railProcGroup.add(m);
    };
    addRailProc(railProcOak, new THREE.MeshStandardMaterial({ color: 0x6b4429, roughness: 0.80 }), true);
    addRailProc(railProcIron, new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.42, metalness: 0.85 }), true);
    addRailProc(railProcSnow, new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 }), false);
    addRailProc(railProcPine, new THREE.MeshStandardMaterial({ color: 0x1a4d2a, roughness: 0.86 }), true);
    addRailProc(railProcRed, new THREE.MeshStandardMaterial({ color: 0xc42020, roughness: 0.50 }), true);
    addRailProc(railProcGold, new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.88 }), true);
    if (heroAssets && typeof heroAssets.bindSlot === 'function') {
      heroAssets.bindSlot('platform_railing_kit', {
        proceduralGroup: railProcGroup,
        glbGroup: railGlbGroup,
        attachRoot: false,
        onLoaded: (root) => mountPlatformRailingKit(root),
      });
    } else {
      railGlbGroup.visible = false;
      railProcGroup.visible = true;
    }
    for (let k = 2; k <= 7; k++) {
      const v = octVerts[k];
      const lx = v.x + (iX - v.x) * 0.03;
      const lz = v.z + (iZ - v.z) * 0.03;
      pushG(ironGeos, new THREE.CylinderGeometry(0.04, 0.055, 0.55, 7), lx, DECK_Y + 1.34, lz);
      pushG(snowGeos, new THREE.SphereGeometry(0.15, 7, 5), lx, DECK_Y + 1.88, lz, 0, 0, 0, 1.1, 0.45, 1.1);
      addWarmLantern(lx, DECK_Y + 1.68, lz, (k % 2 === 0) ? 7.5 : 0);
    }

    // 2.4 平台入口：P0 暖光迎宾北欧雕花原木圣诞拱门（优先挂载 Blender 5.3 Cycles 1K PBR Hero GLB，支持 A/B 回退）
    const archCenter = deckAt(1.0);
    const archFwd = tangentAt(NSEG);
    const archRight = new V().crossVectors(new V(0, 1, 0), archFwd).normalize();
    const archYaw = Math.atan2(archFwd.x, archFwd.z);
    const archHalfW = 1.72;
    const archH = 3.45;
    const archTopY = DECK_Y + archH;

    const archSlotGroup = new THREE.Group();
    archSlotGroup.name = 'island-arch-slot';
    const archProcGroup = new THREE.Group();
    archProcGroup.name = 'island-arch-procedural';
    const archGlbGroup = new THREE.Group();
    archGlbGroup.name = 'island-arch-glb';
    archGlbGroup.position.set(archCenter.x, DECK_Y, archCenter.z);
    archGlbGroup.rotation.y = archYaw;
    archSlotGroup.add(archProcGroup, archGlbGroup);
    scene.add(archSlotGroup);

    const archProcOak = [], archProcIron = [], archProcSnow = [], archProcPine = [], archProcRed = [], archProcGold = [];
    for (const side of [-1, 1]) {
      const px = archCenter.x + archRight.x * side * archHalfW;
      const pz = archCenter.z + archRight.z * side * archHalfW;
      pushG(archProcOak, new THREE.CylinderGeometry(0.11, 0.13, archH, 8), px, DECK_Y + archH * 0.5, pz);
      pushG(archProcIron, new THREE.BoxGeometry(0.28, 0.10, 0.28), px, DECK_Y + 0.05, pz, 0, archYaw, 0);
      for (let k = 0; k < 6; k++) {
        pushG(archProcPine, new THREE.TorusGeometry(0.16, 0.055, 6, 12), px, DECK_Y + 0.55 + k * 0.44, pz, Math.PI / 2, 0, 0);
      }
    }
    pushG(archProcOak, new THREE.BoxGeometry(archHalfW * 2.32, 0.18, 0.24), archCenter.x, archTopY, archCenter.z, 0, archYaw, 0);
    pushG(archProcOak, new THREE.BoxGeometry(archHalfW * 2.04, 0.12, 0.18), archCenter.x, archTopY - 0.34, archCenter.z, 0, archYaw, 0);
    pushG(archProcOak, new THREE.BoxGeometry(0.92, 0.28, 0.08), archCenter.x, archTopY - 0.16, archCenter.z, 0, archYaw, 0);
    pushG(archProcGold, new THREE.BoxGeometry(0.84, 0.04, 0.095), archCenter.x, archTopY - 0.05, archCenter.z, 0, archYaw, 0);
    pushG(archProcGold, new THREE.BoxGeometry(0.84, 0.04, 0.095), archCenter.x, archTopY - 0.27, archCenter.z, 0, archYaw, 0);
    for (const side of [-1, 1]) {
      const bx = archCenter.x + archRight.x * side * (archHalfW - 0.36);
      const bz = archCenter.z + archRight.z * side * (archHalfW - 0.36);
      pushG(archProcOak, new THREE.BoxGeometry(0.11, 0.82, 0.11), bx, archTopY - 0.56, bz, 0, archYaw, side * 0.76);
      pushG(archProcIron, new THREE.BoxGeometry(0.28, 0.24, 0.28), archCenter.x + archRight.x * side * archHalfW, archTopY - 0.02, archCenter.z + archRight.z * side * archHalfW, 0, archYaw, 0);
      addWarmLantern(archCenter.x + archRight.x * side * (archHalfW - 0.42), archTopY - 0.54, archCenter.z + archRight.z * side * (archHalfW - 0.42), 0, archProcIron, archProcGroup);
    }
    pushG(archProcSnow, new THREE.BoxGeometry(archHalfW * 2.24, 0.13, 0.28), archCenter.x, archTopY + 0.13, archCenter.z, 0, archYaw, 0);
    for (let k = 0; k <= 14; k++) {
      const u = k / 14;
      const lat = (u - 0.5) * archHalfW * 1.98;
      const droop = Math.sin(u * Math.PI) * 0.28;
      const gx = archCenter.x + archRight.x * lat;
      const gz = archCenter.z + archRight.z * lat;
      const gy = archTopY - 0.12 - droop;
      pushG(archProcPine, new THREE.ConeGeometry(0.12, 0.26, 6), gx, gy, gz, 0.5, archYaw + k * 0.9, 0.45);
      pushG(archProcPine, new THREE.ConeGeometry(0.11, 0.24, 6), gx, gy - 0.04, gz, -0.45, archYaw - k * 0.8, -0.45);
      if (k === 0 || k === 7 || k === 14) {
        pushG(archProcRed, new THREE.TorusGeometry(0.085, 0.028, 6, 12), gx, gy - 0.06, gz, 0, archYaw, 0.35);
        pushG(archProcGold, new THREE.SphereGeometry(0.045, 7, 5), gx, gy - 0.15, gz);
      }
      islBulbPos.push(gx, gy - 0.16, gz);
      islBulbCol.push(xmasCols[k % xmasCols.length]);
    }
    const addArchProc = (geos, mat, cast = true) => {
      if (!geos.length) return;
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) return;
      if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) csm.setupMaterial(mat);
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      archProcGroup.add(m);
    };
    addArchProc(archProcOak, new THREE.MeshStandardMaterial({ color: 0x6b4429, roughness: 0.80 }), true);
    addArchProc(archProcIron, new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.42, metalness: 0.85 }), true);
    addArchProc(archProcSnow, new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 }), false);
    addArchProc(archProcPine, new THREE.MeshStandardMaterial({ color: 0x1a4d2a, roughness: 0.86 }), true);
    addArchProc(archProcRed, new THREE.MeshStandardMaterial({ color: 0xc42020, roughness: 0.50 }), true);
    addArchProc(archProcGold, new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.88 }), true);
    if (heroAssets && typeof heroAssets.bindSlot === 'function') {
      heroAssets.bindSlot('nordic_christmas_arch', {
        proceduralGroup: archProcGroup,
        glbGroup: archGlbGroup,
        attachRoot: true,
      });
    } else {
      archGlbGroup.visible = false;
      archProcGroup.visible = true;
    }

    // 为迎宾拱门横梁下方补充柔和暖金灯晕，消除雪夜死黑门框剪影
    const archGlowLight = new THREE.PointLight(0xffb45c, 9.5, 13, 1.45);
    archGlowLight.position.set(archCenter.x, archTopY - 0.55, archCenter.z);
    scene.add(archGlowLight);

    // 2.5 平台正中央：圆形粗凿条石+原木围边种植树池 + 1024px 深褐湿润腐殖泥土 + 松果枯枝与树根
    const planterSegs = 20;
    const planterWoodGeos = [];
    for (let s = 0; s < planterSegs; s++) {
      const a = (s / planterSegs) * Math.PI * 2;
      const segLen = (2 * Math.PI * PLANTER_R) / planterSegs + 0.06;
      const sx = iX + Math.cos(a) * PLANTER_R;
      const sz = iZ + Math.sin(a) * PLANTER_R;
      const syaw = -a + Math.PI / 2;
      // 外露粗凿条石砌块底座（错落微倾 + 略宽出，从俯视与侧视均清晰可见石块接缝）
      pushG(stoneGeos, new THREE.BoxGeometry(segLen * 0.94, PLANTER_H + 0.02, 0.44), sx, DECK_Y + PLANTER_H * 0.5, sz, (brng() - 0.5) * 0.03, syaw, (brng() - 0.5) * 0.03);
      // 顶圈带真实木纹 PBR 的粗原木压顶（略收窄 0.30m，露出下方粗石围墙立体台阶感）
      pushG(planterWoodGeos, new THREE.BoxGeometry(segLen * 0.96, 0.085, 0.30), sx, DECK_Y + PLANTER_H + 0.042, sz, 0, syaw, 0);
      // 偶发自然轻薄雪边点缀在石阶外角
      if (s % 5 === 0) pushG(snowGeos, new THREE.SphereGeometry(0.15, 7, 5), sx + Math.cos(a) * 0.12, DECK_Y + PLANTER_H + 0.05, sz + Math.sin(a) * 0.12, 0, syaw, 0, 1.3, 0.22, 0.75);
    }
    if (planterWoodGeos.length) {
      const pwMerged = mergeGeometries(planterWoodGeos, false);
      planterWoodGeos.forEach((g) => g.dispose());
      if (pwMerged) {
        const pwm = new THREE.Mesh(pwMerged, deckMat);
        pwm.castShadow = true;
        pwm.receiveShadow = true;
        scene.add(pwm);
      }
    }

    const soilPBR = await makeIslandPBRTexAsync('soil', 0.82, 0.85, '正在填充树池暖土与积雪…');
    soilPBR.map.repeat.set(2.6, 2.6);
    soilPBR.normalMap.repeat.set(2.6, 2.6);
    soilPBR.roughnessMap.repeat.set(2.6, 2.6);
    const soilRad = PLANTER_R - 0.08;
    const rings = 16, radSegs = 40;
    const sPos = [], sUv = [], sIdx = [];
    for (let ir = 0; ir <= rings; ir++) {
      const rf = ir / rings;
      for (let ia = 0; ia <= radSegs; ia++) {
        const af = ia / radSegs;
        const ang = af * Math.PI * 2;
        const r = rf * soilRad;
        const lx = Math.cos(ang) * r;
        const lz = Math.sin(ang) * r;
        // 中心自然隆起（+0.48m）、池边紧贴石墙（+0.28m），叠加清晰不规则团粒土丘起伏
        const mound = 0.28 + (1 - rf * rf) * 0.20;
        const clod = (Math.sin(lx * 3.1 + lz * 2.4) * 0.032 + Math.cos(lx * 5.7 - lz * 4.3) * 0.022) * (1 - rf * 0.35);
        sPos.push(lx, mound + clod, lz);
        sUv.push(lx / (soilRad * 2) + 0.5, lz / (soilRad * 2) + 0.5);
        if (ir < rings && ia < radSegs) {
          const a = ir * (radSegs + 1) + ia;
          const b = a + 1;
          const c = a + radSegs + 1;
          const d = c + 1;
          // 修正右手系顶面逆时针绕序，使法线严格朝 +Y 向上（彻底修复此前背面剔除导致泥土不可见的 Bug！）
          sIdx.push(a, b, c, b, d, c);
        }
      }
    }
    const soilGeo = new THREE.BufferGeometry();
    soilGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    soilGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
    soilGeo.setIndex(sIdx);
    soilGeo.computeVertexNormals();
    const soilMat = new THREE.MeshStandardMaterial({
      map: soilPBR.map,
      normalMap: soilPBR.normalMap,
      normalScale: new THREE.Vector2(1.95, 1.95),
      roughnessMap: soilPBR.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const soilMesh = new THREE.Mesh(soilGeo, soilMat);
    soilMesh.position.set(iX, DECK_Y, iZ);
    soilMesh.receiveShadow = true;
    soilMesh.userData.noRefr = true;
    scene.add(soilMesh);

    const soilTopY = DECK_Y + 0.44;
    // 5 条粗壮树根从树干底部向外自然斜插入隆起泥土中（精准扎根，0 穿出木板）
    for (let rI = 0; rI < 5; rI++) {
      const ra = (rI / 5) * Math.PI * 2 + 0.35;
      const rootCurve = new THREE.CatmullRomCurve3([
        new V(iX + Math.cos(ra) * 0.14, soilTopY + 0.24, iZ + Math.sin(ra) * 0.14),
        new V(iX + Math.cos(ra) * 0.48, soilTopY + 0.05, iZ + Math.sin(ra) * 0.48),
        new V(iX + Math.cos(ra) * 0.92, soilTopY - 0.12, iZ + Math.sin(ra) * 0.92),
      ]);
      pushG(oakGeos, new THREE.TubeGeometry(rootCurve, 8, 0.075, 6, false), 0, 0, 0);
    }
    for (let pc = 0; pc < 26; pc++) {
      const pa = brng() * Math.PI * 2;
      const pr = 0.62 + brng() * (soilRad - 0.78);
      const px = iX + Math.cos(pa) * pr, pz = iZ + Math.sin(pa) * pr;
      const rf = pr / soilRad;
      const py = DECK_Y + 0.28 + (1 - rf * rf) * 0.20;
      pushG(coneGeos, new THREE.ConeGeometry(0.048, 0.11, 6), px, py + 0.035, pz, 1.15 + brng() * 0.5, pa, brng());
    }
    for (let tw = 0; tw < 10; tw++) {
      const ta = (tw / 10) * Math.PI * 2 + brng() * 0.4;
      const tr = 0.85 + brng() * 0.95;
      const tx = iX + Math.cos(ta) * tr, tz = iZ + Math.sin(ta) * tr;
      const ty = DECK_Y + 0.30 + (1 - (tr / soilRad) ** 2) * 0.18;
      pushG(oakGeos, new THREE.CylinderGeometry(0.014, 0.020, 0.44, 5), tx, ty + 0.02, tz, Math.PI / 2 - 0.08, ta + 0.6, 0);
    }

    // 2.6 中央泥土树池上方由 5.2 万粒子互动圣诞树（island-tree.js）接管，保留平台柔和主补光与树池泥土局部照明
    const islWarmFill = new THREE.PointLight(0xffac54, 14, 22, 1.38);
    islWarmFill.position.set(iX - 2.6, DECK_Y + 2.2, iZ + 2.4);
    scene.add(islWarmFill);
    const planterAccentLight = new THREE.PointLight(0xffc682, 8.5, 10.5, 1.40);
    planterAccentLight.position.set(iX - 1.6, DECK_Y + 1.35, iZ + 1.6);
    scene.add(planterAccentLight);

    // 2.7 围绕中央树池精确贴合木甲板 (y = DECK_Y, 误差 = 0mm) 的圣诞陈设
    // （旧静态雪人已升级为 Phase 4 独立 8 部件 cannon-es 真实物理可推倒雪人，坐标锚定于 islandDeckInfo.snowmanAnchor）
    const smX = iX + 4.35, smZ = iZ + 3.65;
    const smYaw = Math.atan2(CAM.x - smX, CAM.z - smZ);
    islandDeckInfo.snowmanAnchor = { x: smX, z: smZ, yaw: smYaw };

    // Round 22 P2: 河心平台雪橇直接多实例复用 3A `porch_nordic_sleigh.glb`（带完整程序化回退）
    const slX = iX - 3.0, slZ = iZ + 3.4;
    const slYaw = 0.85;
    {
      const slSlotGroup = new THREE.Group();
      slSlotGroup.name = 'island-sleigh-slot';
      const slProcGroup = new THREE.Group();
      slProcGroup.name = 'island-sleigh-procedural';
      const slGlbGroup = new THREE.Group();
      slGlbGroup.name = 'island-sleigh-glb';
      slGlbGroup.position.set(slX, DECK_Y, slZ);
      slGlbGroup.rotation.y = slYaw;
      slGlbGroup.scale.setScalar(1.08);
      slSlotGroup.add(slProcGroup, slGlbGroup);
      scene.add(slSlotGroup);

      const slC = Math.cos(slYaw), slS = Math.sin(slYaw);
      const slProcGold = [], slProcIron = [], slProcRed = [], slProcPine = [];
      const addIslSl = (arr, geo, ox, oy, oz, rx = 0, ry = 0, rz = 0) => {
        pushG(arr, geo, slX + ox * slC + oz * slS, DECK_Y + oy, slZ - ox * slS + oz * slC, rx, slYaw + ry, rz);
      };
      for (const sx of [-0.52, 0.52]) {
        const rCurve = new THREE.CatmullRomCurve3([new V(0, 0.032, -0.95), new V(0, 0.032, 0.55), new V(0, 0.26, 1.02), new V(0, 0.54, 0.84)]);
        addIslSl(slProcGold, new THREE.TubeGeometry(rCurve, 16, 0.032, 6, false), sx, 0, 0);
        addIslSl(slProcIron, new THREE.CylinderGeometry(0.024, 0.024, 0.34, 6), sx, 0.20, -0.52);
        addIslSl(slProcIron, new THREE.CylinderGeometry(0.024, 0.024, 0.34, 6), sx, 0.20, 0.34);
      }
      addIslSl(slProcRed, new THREE.BoxGeometry(1.12, 0.10, 1.62), 0, 0.38, -0.08);
      addIslSl(slProcRed, new THREE.BoxGeometry(0.08, 0.44, 1.56), -0.54, 0.62, -0.08);
      addIslSl(slProcRed, new THREE.BoxGeometry(0.08, 0.44, 1.56), 0.54, 0.62, -0.08);
      addIslSl(slProcRed, new THREE.BoxGeometry(1.14, 0.58, 0.09), 0, 0.70, -0.84);
      addIslSl(slProcGold, new THREE.BoxGeometry(1.14, 0.26, 0.08), 0, 0.54, 0.68);
      addIslSl(slProcPine, new THREE.BoxGeometry(0.42, 0.36, 0.38), -0.18, 0.62, -0.25, 0, 0.2, 0);
      addIslSl(slProcGold, new THREE.BoxGeometry(0.36, 0.32, 0.34), 0.22, 0.60, -0.15, 0, -0.28, 0);
      addIslSl(slProcRed, new THREE.BoxGeometry(0.34, 0.28, 0.32), 0.0, 0.56, 0.26, 0, 0.15, 0);
      const addSlProc = (geos, mat) => {
        if (!geos.length) return;
        const merged = mergeGeometries(geos, false);
        geos.forEach((g) => g.dispose());
        if (!merged) return;
        csm.setupMaterial(mat);
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = true; m.receiveShadow = true;
        slProcGroup.add(m);
      };
      addSlProc(slProcGold, new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.88, emissive: 0x442a06, emissiveIntensity: 0.35 }));
      addSlProc(slProcIron, new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.42, metalness: 0.85 }));
      addSlProc(slProcRed, new THREE.MeshStandardMaterial({ color: 0xc42020, roughness: 0.50, emissive: 0x2a0505, emissiveIntensity: 0.25 }));
      addSlProc(slProcPine, new THREE.MeshStandardMaterial({ color: 0x1a4d2a, roughness: 0.86 }));

      if (heroAssets && typeof heroAssets.bindSlot === 'function') {
        heroAssets.bindSlot('porch_nordic_sleigh', {
          proceduralGroup: slProcGroup,
          glbGroup: slGlbGroup,
          attachRoot: true,
        });
      } else {
        slGlbGroup.visible = false;
        slProcGroup.visible = true;
      }
    }

    for (const [cxOff, czOff, ang] of [[5.2, 1.2, 0.4], [4.6, -3.4, -0.8], [-1.6, -5.2, 2.2], [1.4, -5.0, 1.8]]) {
      const cx = iX + cxOff, cz = iZ + czOff;
      for (let seg = 0; seg < 5; seg++) {
        pushG(seg % 2 === 0 ? redGeos : whiteGeos, new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8), cx, DECK_Y + 0.11 + seg * 0.22, cz);
      }
      const hookCurve = new THREE.CatmullRomCurve3([new V(0, 1.10, 0), new V(0, 1.38, 0), new V(0.18, 1.46, 0), new V(0.28, 1.28, 0)]);
      pushG(redGeos, new THREE.TubeGeometry(hookCurve, 12, 0.052, 7, false), cx, DECK_Y, cz, 0, ang, 0);
    }

    // Round 22 P2: 河心平台北欧长椅升级为 3A 铸铁卷草+旧橡木+自然积雪 `nordic_bench.glb` 双容器热切换
    const bnX = iX + 0.6, bnZ = iZ + 5.2;
    const bnYaw = Math.atan2(CAM.x - bnX, CAM.z - bnZ);
    {
      const bnSlotGroup = new THREE.Group();
      bnSlotGroup.name = 'island-bench-slot';
      const bnProcGroup = new THREE.Group();
      bnProcGroup.name = 'island-bench-procedural';
      const bnGlbGroup = new THREE.Group();
      bnGlbGroup.name = 'island-bench-glb';
      bnGlbGroup.position.set(bnX, DECK_Y, bnZ);
      bnGlbGroup.rotation.y = bnYaw;
      bnSlotGroup.add(bnProcGroup, bnGlbGroup);
      scene.add(bnSlotGroup);

      const bnProcOak = [], bnProcSnow = [], bnProcIron = [];
      pushG(bnProcOak, new THREE.BoxGeometry(1.55, 0.08, 0.48), bnX, DECK_Y + 0.48, bnZ, 0, bnYaw, 0);
      pushG(bnProcOak, new THREE.BoxGeometry(1.55, 0.44, 0.07), bnX - Math.sin(bnYaw) * 0.22, DECK_Y + 0.74, bnZ - Math.cos(bnYaw) * 0.22, -0.15, bnYaw, 0);
      pushG(bnProcSnow, new THREE.BoxGeometry(1.42, 0.05, 0.36), bnX, DECK_Y + 0.54, bnZ, 0, bnYaw, 0);
      for (const lx of [-0.62, 0.62]) {
        pushG(bnProcIron, new THREE.BoxGeometry(0.08, 0.46, 0.42), bnX + Math.cos(bnYaw) * lx, DECK_Y + 0.23, bnZ - Math.sin(bnYaw) * lx, 0, bnYaw, 0);
      }
      const addBnProc = (geos, mat, cast = true) => {
        if (!geos.length) return;
        const merged = mergeGeometries(geos, false);
        geos.forEach((g) => g.dispose());
        if (!merged) return;
        csm.setupMaterial(mat);
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = cast; m.receiveShadow = true;
        bnProcGroup.add(m);
      };
      addBnProc(bnProcOak, new THREE.MeshStandardMaterial({ color: 0x6b4429, roughness: 0.80 }), true);
      addBnProc(bnProcSnow, new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 }), false);
      addBnProc(bnProcIron, new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.42, metalness: 0.85 }), true);

      if (heroAssets && typeof heroAssets.bindSlot === 'function') {
        heroAssets.bindSlot('nordic_bench', {
          proceduralGroup: bnProcGroup,
          glbGroup: bnGlbGroup,
          attachRoot: true,
        });
      } else {
        bnGlbGroup.visible = false;
        bnProcGroup.visible = true;
      }
    }
    const mbX = bnX + Math.cos(bnYaw) * 1.15, mbZ = bnZ - Math.sin(bnYaw) * 1.15;
    // 候选 B：原简易红木盒邮筒已升级为 3A 独立交互圣诞许愿邮筒 (`christmas_postbox.glb`)
    islandDeckInfo.postboxAnchor = { x: mbX, z: mbZ, yaw: bnYaw + Math.PI };
    // 候选 C：北欧圣诞烟花发射站锚点（河心岛东侧开阔水岸边，无穿模正对极光夜空）
    const fwX = iX + 4.95, fwZ = iZ - 1.15;
    islandDeckInfo.fireworkAnchor = { x: fwX, z: fwZ, yaw: Math.atan2(fwX - iX, fwZ - iZ) };

    const addMergedProp = (geos, mat, cast = true) => {
      if (!geos.length) return;
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) return;
      if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) csm.setupMaterial(mat);
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      scene.add(m);
    };
    addMergedProp(stoneGeos, new THREE.MeshStandardMaterial({ color: 0x525864, roughness: 0.92, metalness: 0.04 }));
    addMergedProp(snowGeos, new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 }), false);
    addMergedProp(ironGeos, new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.42, metalness: 0.85 }));
    addMergedProp(oakGeos, new THREE.MeshStandardMaterial({ color: 0x6b4429, roughness: 0.80 }));
    addMergedProp(pineGeos, new THREE.MeshStandardMaterial({ color: 0x1a4d2a, roughness: 0.86 }));
    addMergedProp(redGeos, new THREE.MeshStandardMaterial({ color: 0xc42020, roughness: 0.50, emissive: 0x2a0505, emissiveIntensity: 0.25 }));
    addMergedProp(goldGeos, new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.88, emissive: 0x442a06, emissiveIntensity: 0.35 }));
    addMergedProp(whiteGeos, new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.62 }));
    addMergedProp(orangeGeos, new THREE.MeshStandardMaterial({ color: 0xe86c1c, roughness: 0.65 }));
    addMergedProp(coneGeos, new THREE.MeshStandardMaterial({ color: 0x5e3b22, roughness: 0.90 }), false);

    const ibCount = islBulbPos.length / 3;
    if (ibCount > 0) {
      const ibMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const iBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.042, 6, 5), ibMat, ibCount);
      const bm4 = new THREE.Matrix4();
      for (let i = 0; i < ibCount; i++) {
        bm4.makeTranslation(islBulbPos[i * 3], islBulbPos[i * 3 + 1], islBulbPos[i * 3 + 2]);
        iBulbs.setMatrixAt(i, bm4);
        iBulbs.setColorAt(i, islBulbCol[i]);
      }
      iBulbs.instanceMatrix.needsUpdate = true;
      iBulbs.instanceColor.needsUpdate = true;
      scene.add(iBulbs);
    }
  }

  // ── post pipeline: Linear HDR (HalfFloat) -> N8AO -> Bloom -> AgX ToneMapping (single pass, 0 double tonemap) ──
  // 移植 Three.js r0.170 官方标准 Troy Sobotka AgX（Inset Matrix + 6 阶多项式 + AgX Punchy + Outset + Linear->sRGB）
  class GradeEffect extends Effect {
    constructor() {
      super('GradeEffect', /* glsl */`
        uniform float uExposure;
        uniform float uT;
        uniform float uCinematic;
        uniform float uVignette;
        uniform float uGrain;
        uniform float uContrast;
        uniform float uSat;
        uniform float uCA;
        uniform float uSharpen;
        uniform float uFilmHarmony;
        float phash(vec2 p){
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        // Standard Troy Sobotka / Three.js r0.170 AgX Inset & Outset Matrices
        const mat3 AGX_INSET = mat3(
          0.856627153315983, 0.137318972929847, 0.11189821299995,
          0.0951212405381588, 0.761241990602591, 0.0767994186031903,
          0.0482516061458583, 0.101439036467562, 0.811302368396859
        );
        const mat3 AGX_OUTSET = mat3(
          1.1271005818144368, -0.1413297634984383, -0.1413297634984383,
          -0.11060664309660323, 1.157823702216272, -0.11060664309660323,
          -0.016493938717834573, -0.016493938717834573, 1.2519364065950405
        );
        vec3 agxDefaultContrastApprox(vec3 x){
          vec3 x2 = x * x;
          vec3 x4 = x2 * x2;
          return + 15.5     * x4 * x2
                 - 40.14    * x4 * x
                 + 31.96    * x4
                 - 6.868    * x2 * x
                 + 0.4298   * x2
                 + 0.1191   * x
                 - 0.00232;
        }
        vec3 agxToneMapping(vec3 color){
          const float AgxMinEv = -12.47393;
          const float AgxMaxEv = 4.026069;
          color = max(color, vec3(0.0));
          color = AGX_INSET * color;
          color = max(color, vec3(1e-10));
          color = log2(color);
          color = clamp((color - AgxMinEv) / (AgxMaxEv - AgxMinEv), 0.0, 1.0);
          color = agxDefaultContrastApprox(color);
          // AgX Punchy 微调：保持暗部立体对比与胶片自然饱和，高光柔和去饱和至洁白绝不偏黄
          vec3 slope = vec3(1.0);
          vec3 power = vec3(uContrast);
          color = pow(max(color * slope, vec3(0.0)), power);
          float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
          color = luma + uSat * (color - luma);
          if (uFilmHarmony > 0.001) {
            vec3 chroma = color - vec3(luma);
            float cLen = length(chroma);
            // 柔和收敛各来源资产高饱和杂色，暗部轻压杂彩，统一北欧实拍胶片色域
            float gamutComp = mix(1.0, 0.84 + 0.16 * exp(-cLen * 2.4), uFilmHarmony * 0.62);
            float darkDesat = mix(1.0 - 0.18 * uFilmHarmony, 1.0, smoothstep(0.04, 0.26, luma));
            color = vec3(luma) + chroma * (gamutComp * darkDesat);
            // 暗部至中灰微对比提纯：轻收灰雾、压深暗部并保留高光雪面通透，雪夜不再发灰
            float mContrast = 1.0 + 0.12 * clamp(uFilmHarmony, 0.0, 1.0);
            color = pow(max(color, vec3(0.0)), vec3(mContrast));
            float shade = 1.0 - smoothstep(0.16, 0.52, luma);
            color = max(color - vec3(0.014 * uFilmHarmony * shade), vec3(0.0));
          }
          // 电影级写实光学微调：保留纯白雪地与自然木色，暗部叠加细腻冷青电影透视、高光柔润暖金胶片滚降
          vec3 shadowTint = vec3(0.955, 0.988, 1.048);
          vec3 hiTint = vec3(1.035, 1.008, 0.968);
          vec3 splitCol = color * mix(shadowTint, hiTint, smoothstep(0.16, 0.76, luma));
          color = mix(color, splitCol, uCinematic * 0.58);
          color = AGX_OUTSET * color;
          color = pow(max(vec3(0.0), color), vec3(2.2));
          return clamp(color, 0.0, 1.0);
        }
        vec3 linearToSRGB(vec3 c){
          vec3 lo = c * 12.92;
          vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
          return mix(lo, hi, step(vec3(0.0031308), c));
        }
        void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
          // 清洗任何异常 NaN / Inf，防止坏点经 HalfFloat + Bloom 糊满整个视口
          vec3 raw = inputColor.rgb;
          vec2 centered = uv - 0.5;
          float r2 = dot(centered, centered);
          // 电影级镜头极边缘微色散（仅在屏幕四角以亚像素幅度显现，中心绝对锐利）
          if (uCA > 0.00001 && r2 > 0.06) {
            vec2 caOff = centered * (r2 * uCA * 3.2);
            vec3 baseB = texture2D(inputBuffer, uv).rgb;
            float rShift = texture2D(inputBuffer, clamp(uv + caOff, 0.001, 0.999)).r;
            float bShift = texture2D(inputBuffer, clamp(uv - caOff, 0.001, 0.999)).b;
            raw.r += clamp(rShift - baseB.r, -1.5, 1.5);
            raw.b += clamp(bShift - baseB.b, -1.5, 1.5);
          }
          raw.r = (raw.r >= 0.0 && raw.r <= 1e4) ? raw.r : 0.0;
          raw.g = (raw.g >= 0.0 && raw.g <= 1e4) ? raw.g : 0.0;
          raw.b = (raw.b >= 0.0 && raw.b <= 1e4) ? raw.b : 0.0;
          // Round 45: 电影级专属 35mm 胶片高光红橙 Halation（仅对线性亮度 > 1.35 的炽亮火源/灯芯/星芒微渗，纯白雪面零泛红）
          if (uCinematic > 0.5) {
            vec2 hStep = max(texelSize, vec2(1.0 / 4096.0)) * 3.8;
            vec3 h1 = max(vec3(0.0), clamp(texture2D(inputBuffer, clamp(uv + vec2(hStep.x, hStep.y), 0.001, 0.999)).rgb, vec3(0.0), vec3(12.0)) - vec3(1.35));
            vec3 h2 = max(vec3(0.0), clamp(texture2D(inputBuffer, clamp(uv + vec2(-hStep.x, hStep.y), 0.001, 0.999)).rgb, vec3(0.0), vec3(12.0)) - vec3(1.35));
            vec3 h3 = max(vec3(0.0), clamp(texture2D(inputBuffer, clamp(uv + vec2(hStep.x, -hStep.y), 0.001, 0.999)).rgb, vec3(0.0), vec3(12.0)) - vec3(1.35));
            vec3 h4 = max(vec3(0.0), clamp(texture2D(inputBuffer, clamp(uv + vec2(-hStep.x, -hStep.y), 0.001, 0.999)).rgb, vec3(0.0), vec3(12.0)) - vec3(1.35));
            vec3 hal = (h1 + h2 + h3 + h4) * 0.25;
            float halEnergy = min(dot(hal, vec3(0.38, 0.42, 0.20)), 2.4);
            raw += vec3(1.0, 0.34, 0.10) * (halEnergy * 0.11 * uCinematic);
          }
          // 零额外 Pass 轻量 4-tap 对比度自适应微锐化（CAS，移动端高 PPI 小屏显著提锐、高光区防白边）
          if (uSharpen > 0.001) {
            vec2 px = max(texelSize, vec2(1.0 / 4096.0));
            vec3 nN = clamp(texture2D(inputBuffer, clamp(uv + vec2(0.0, px.y), 0.001, 0.999)).rgb, vec3(0.0), vec3(16.0));
            vec3 nS = clamp(texture2D(inputBuffer, clamp(uv - vec2(0.0, px.y), 0.001, 0.999)).rgb, vec3(0.0), vec3(16.0));
            vec3 nE = clamp(texture2D(inputBuffer, clamp(uv + vec2(px.x, 0.0), 0.001, 0.999)).rgb, vec3(0.0), vec3(16.0));
            vec3 nW = clamp(texture2D(inputBuffer, clamp(uv - vec2(px.x, 0.0), 0.001, 0.999)).rgb, vec3(0.0), vec3(16.0));
            vec3 cClamped = clamp(raw, vec3(0.0), vec3(16.0));
            vec3 avgNbr = (nN + nS + nE + nW) * 0.25;
            vec3 mn = min(cClamped, min(min(nN, nS), min(nE, nW)));
            vec3 mx = max(cClamped, max(max(nN, nS), max(nE, nW)));
            // 在暗部与中高对比细节上适度锐化，对极亮高光（如太阳/光晕）自动减弱防黑环
            float hiAtten = 1.0 / (1.0 + max(cClamped.r, max(cClamped.g, cClamped.b)) * 0.65);
            vec3 detail = clamp(cClamped - avgNbr, vec3(-0.22), vec3(0.22));
            vec3 sharpened = raw + detail * (uSharpen * hiAtten);
            raw = clamp(sharpened, mn * 0.85, max(raw, mx * 1.15));
          }
          vec3 c = agxToneMapping(raw * uExposure);
          // 自然镜头渐晕 + 暗部加权 35mm 细腻胶片颗粒（高光雪面零噪点）
          c *= 1.0 - uVignette * r2;
          c = linearToSRGB(clamp(c, 0.0, 1.0));
          float srgbLuma = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float grainMask = 1.0 - smoothstep(0.18, 0.82, srgbLuma) * 0.78;
          c += (phash(uv * vec2(1913.0, 1021.0) + fract(uT) * 7.0) - 0.5) * uGrain * grainMask;
          outputColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }
      `, { uniforms: new Map([
        ['uExposure', new THREE.Uniform(0.9)],
        ['uT', new THREE.Uniform(0)],
        ['uCinematic', new THREE.Uniform(0)],
        ['uVignette', new THREE.Uniform(0.14)],
        ['uGrain', new THREE.Uniform(0.002)],
        ['uContrast', new THREE.Uniform(1.06)],
        ['uSat', new THREE.Uniform(1.03)],
        ['uCA', new THREE.Uniform(0.0)],
        ['uSharpen', new THREE.Uniform(isMobileMode ? 0.24 : 0.0)],
        ['uFilmHarmony', new THREE.Uniform(r52Enabled ? 0.78 : 0.0)],
      ]) });
    }
  }
  // Round 53: 全档关闭 HalfFloat 4x MSAA（根治电影级 MSAA Depth Resolve 水面远景间断并释放 25~35% GPU 带宽），电影级改用轻量后处理 SMAA + 高 DPR
  const initMsaa = (r53Enabled || hwDetect.isSafari || isMobileMode)
    ? 0
    : (initialResolvedTier === 'cinematic' ? 4 : 0);
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: initMsaa });
  const mainRenderPass = new RenderPass(scene, camera);
  composer.addPass(mainRenderPass);
  const aoPass = new N8AOPostPass(scene, camera, innerWidth, innerHeight);
  aoPass.enabled = initialResolvedTier !== 'performance';
  try {
    const cfg = aoPass.configuration;
    if (isMobileMode) {
      cfg.intensity = 1.15;
      cfg.aoRadius = 1.45;
      cfg.distanceFalloff = 1.6;
      cfg.aoSamples = 4;
      cfg.denoiseSamples = 1;
      cfg.denoiseIterations = 1;
      cfg.depthMips = false;
      cfg.depthAwareUpsampling = false;
      cfg.halfRes = true;
      cfg.screenSpaceRadius = false;
    } else {
      cfg.intensity = 1.12;
      cfg.aoRadius = 1.45;
      cfg.distanceFalloff = 1.6;
      cfg.aoSamples = r54Enabled ? 4 : 16;
      cfg.denoiseSamples = r54Enabled ? 1 : 4;
      cfg.denoiseIterations = r54Enabled ? 1 : 2;
      cfg.depthMips = !r54Enabled;
      cfg.depthAwareUpsampling = !r54Enabled;
      cfg.halfRes = true;
      cfg.screenSpaceRadius = false;
    }
  } catch (e) { /* configuration shape differs between n8ao versions */ }
  aoPass.setDepthTexture?.(null);
  // 修复 N8AOPostPass 透明渲染阶段（renderTransparency）误触发 3 级 CSM 阴影重绘的冗余开销（-36 Draw Calls）
  const _origAoRender = aoPass.render.bind(aoPass);
  aoPass.render = (ren, inputBuffer, outputBuffer, deltaTime, stencilTest) => {
    const prevShadowAuto = ren.shadowMap.autoUpdate;
    ren.shadowMap.autoUpdate = false;
    try {
      return _origAoRender(ren, inputBuffer, outputBuffer, deltaTime, stencilTest);
    } finally {
      ren.shadowMap.autoUpdate = prevShadowAuto;
    }
  };
  composer.addPass(aoPass);

  // Phase 5：严格位于 Linear HDR 空间、Bloom 与 AgX 之前的 SSR -> 独立后置降雪 -> 深度感知体积光 Pass
  // 将飘雪放在 SSRPass 之后叠绘，彻底消除河面反光中的刺眼雪花噪点，同时享受全分辨率深度遮挡与 AgX/Bloom 光感
  const ssrPass = new SSRPass(scene, camera, { pbrSuite, waterNormalTex, procNoiseTex });
  ssrPass.setR54Enabled?.(r54Enabled);
  ssrPass.setR57WaterEnabled?.(r57WaterEnabled);
  ssrPass.setCinematicOptics?.(U.uCinematicOptics.value);
  composer.addPass(ssrPass);
  const snowOverlayPass = new SnowOverlayPass(camera);
  composer.addPass(snowOverlayPass);
  const volumetricPass = new VolumetricPass(scene, camera);
  composer.addPass(volumetricPass);
  // Round 52：写实电影景深 Pass（位于 Linear HDR 体积光之后、Bloom/AgX 之前；零 readPixels 自动对焦）
  const dofPass = new CinematicDofPass(camera);
  dofPass.setCamera?.(camera);
  dofPass.enabled = r52Enabled;
  composer.addPass(dofPass);

  const gradeEffect = new GradeEffect();
  const bloomEffect = new BloomEffect({
    mipmapBlur: true,
    intensity: 0.15,
    luminanceThreshold: 1.38,
    luminanceSmoothing: 0.24,
    radius: 0.48,
    levels: isMobileMode ? 4 : 5,
    resolutionScale: isMobileMode ? 0.35 : 0.5,
  });
  // 单次 AgX + Linear->sRGB 输出 + 电影级独立可开关轻量 SMAA 抗锯齿（0 外网依赖，LUT 全部内联）
  const finalEffectPass = new EffectPass(camera, bloomEffect, gradeEffect);
  composer.addPass(finalEffectPass);
  const smaaEffect = new SMAAEffect({
    preset: SMAAPreset.LOW,
    edgeDetectionMode: EdgeDetectionMode.LUMA,
  });
  const smaaPass = new EffectPass(camera, smaaEffect);
  composer.addPass(smaaPass);
  function setSmaaEnabled(on) {
    const active = !!on;
    smaaPass.enabled = active;
    smaaPass.renderToScreen = active;
    finalEffectPass.renderToScreen = !active;
  }
  setSmaaEnabled(r53Enabled && QUALITY_PRESETS[initialResolvedTier]?.smaa && !isMobileMode);

  // ── controls: Minecraft 风格 Pointer Lock（隐藏鼠标 + 中心十字准星）+ 未锁定平滑拖拽回退 ──
  const noRender = qs.has("norender");
  const yaw0 = qs.has('yaw') ? parseFloat(qs.get('yaw')) : -0.28;  // down-river toward the sun
  let pitch0 = qs.has('pitch') ? parseFloat(qs.get('pitch')) : -0.045;
  let yaw = yaw0, pitch = pitch0;
  let targetYaw = yaw, targetPitch = pitch;
  let yawBase = yaw0;
  let rigLock = false;

  const crosshairEl = document.getElementById('crosshair');
  const lockHintEl = document.getElementById('lock-hint');
  let pointerLocked = false;
  let crosshairPreview = false;
  let lockReleasedAt = 0;
  let pointerLockEnteredAt = 0;
  let pointerLockSkipFrames = 0;
  let pointerLockSpikeDrops = 0;
  let dragLookSpikeDrops = 0;
  const dragLook = { active: false, pointerId: null, downX: 0, downY: 0, lastX: 0, lastY: 0, moved: 0 };
  // 电脑端鼠标拖拽/山脊/望远镜视角方向偏好：默认 'intuitive'（同向直觉转头，与 Pointer Lock 100% 一致），支持切回 'grab'（抓取画面）
  const DRAG_LOOK_STORAGE_KEY = 'fsv_drag_look_mode';
  let dragLookMode = 'intuitive';
  try {
    const savedDrag = window.localStorage?.getItem(DRAG_LOOK_STORAGE_KEY);
    if (savedDrag === 'grab' || savedDrag === 'intuitive') dragLookMode = savedDrag;
  } catch (_) {}
  window.__dragLookSign = dragLookMode === 'grab' ? -1 : 1;
  const dragModeBtn = document.getElementById('drag-mode-button');
  function syncDragModeUI() {
    window.__dragLookSign = dragLookMode === 'grab' ? -1 : 1;
    if (!dragModeBtn) return;
    const isGrab = dragLookMode === 'grab';
    const span = dragModeBtn.querySelector('span') || dragModeBtn;
    span.textContent = isGrab ? '视角:抓取' : '视角:同向';
    dragModeBtn.setAttribute('aria-pressed', String(isGrab));
    dragModeBtn.classList.toggle('active', isGrab);
  }
  function setDragLookMode(mode, { silent = false } = {}) {
    dragLookMode = mode === 'grab' ? 'grab' : 'intuitive';
    try { window.localStorage?.setItem(DRAG_LOOK_STORAGE_KEY, dragLookMode); } catch (_) {}
    syncDragModeUI();
    if (!silent) {
      window.__merged?.toast?.(
        dragLookMode === 'intuitive'
          ? '拖拽视角：同向直觉转头（往哪滑看哪边，与锁定视角一致）'
          : '拖拽视角：抓取画面模式（拖拽移动世界画面）'
      );
    }
    return dragLookMode;
  }
  syncDragModeUI();
  dragModeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setDragLookMode(dragLookMode === 'intuitive' ? 'grab' : 'intuitive');
  });

  // ── 视角灵敏度（0.5× ~ 2.0×，持久化并同步用于指针锁定、鼠标拖拽、山脊环绕与手机触控）──
  const LOOK_SENS_STORAGE_KEY = 'fsv_look_sensitivity_v1';
  let lookSensitivity = 1.0;
  try {
    const savedSens = parseFloat(window.localStorage?.getItem(LOOK_SENS_STORAGE_KEY) || '1');
    if (Number.isFinite(savedSens)) lookSensitivity = clamp(savedSens, 0.5, 2.0);
  } catch (_) {}
  window.__lookSensitivity = lookSensitivity;
  const lookSensInput = document.getElementById('fsv-look-sens');
  const lookSensValEl = document.getElementById('fsv-look-sens-val');
  function setLookSensitivity(val) {
    lookSensitivity = clamp(Number(val) || 1.0, 0.5, 2.0);
    window.__lookSensitivity = lookSensitivity;
    try { window.localStorage?.setItem(LOOK_SENS_STORAGE_KEY, String(lookSensitivity)); } catch (_) {}
    if (lookSensInput) lookSensInput.value = String(Math.round(lookSensitivity * 100));
    if (lookSensValEl) lookSensValEl.textContent = `${lookSensitivity.toFixed(lookSensitivity % 0.1 < 0.01 ? 1 : 2)}×`;
    return lookSensitivity;
  }
  setLookSensitivity(lookSensitivity);
  lookSensInput?.addEventListener('input', (e) => {
    e.stopPropagation();
    setLookSensitivity((Number(e.target.value) || 100) / 100);
  });
  document.querySelector('.htp-sliders')?.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.querySelector('.htp-sliders')?.addEventListener('click', (e) => e.stopPropagation());

  function isAnyOverlayOpen() {
    if (
      ridgeOrbit.active ||
      window.__wishDialogOpen ||
      window.__teddyDialogOpen ||
      window.__postboxDialogOpen ||
      window.__fireworkDialogOpen ||
      window.__polaroidDialogOpen ||
      window.__ledgerBookOpen ||
      window.__papercraftBookOpen ||
      window.__bouquetModalOpen ||
      window.__fsvVinylShelfOpen ||
      window.__fsvPaperNoteOpen ||
      window.__snowglobeModalOpen ||
      window.__wordFadeActive ||
      window.__wordFadeChoreo?.isActive?.()
    ) return true;
    const sh = window.__christmas?.getSharedState?.();
    if (sh && (sh.diaryOpen || sh.snowglobeOpen || sh.telescopeActive || sh.shredTreeActive || sh.bouquetOpen)) return true;
    return false;
  }

  function canLockPointer() {
    if (isAnyOverlayOpen()) return false;
    if (performance.now() - (window.__lastOverlayClosedAt || 0) < 400) return false;
    return true;
  }

  function requestLookLock() {
    if (!canLockPointer()) return;
    if (document.pointerLockElement === renderer.domElement) return;
    try {
      // 优先请求原生未加速原始输入（绕过 Windows 指针加速锯齿，不支持时自动退回标准锁鼠）
      const p = renderer.domElement.requestPointerLock?.({ unadjustedMovement: true });
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          try {
            const p2 = renderer.domElement.requestPointerLock?.();
            if (p2 && typeof p2.catch === 'function') p2.catch(() => {});
          } catch (_) {}
        });
      }
    } catch (_) {
      try {
        const p2 = renderer.domElement.requestPointerLock?.();
        if (p2 && typeof p2.catch === 'function') p2.catch(() => {});
      } catch (__) {}
    }
  }

  function exitLookLock() {
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
  }

  function clearDragLook() {
    if (dragLook.pointerId != null) {
      try { renderer.domElement.releasePointerCapture?.(dragLook.pointerId); } catch (_) {}
    }
    dragLook.active = false;
    dragLook.pointerId = null;
  }

  function releaseOverlayInteraction({ iframeEl = null } = {}) {
    window.__lastOverlayClosedAt = performance.now();
    clearDragLook();
    exitLookLock();
    try { iframeEl?.contentWindow?.blur?.(); } catch (_) {}
    try { iframeEl?.blur?.(); } catch (_) {}
    try {
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'IFRAME' || ae === iframeEl || ae.closest?.('[aria-hidden="true"]'))) {
        ae.blur?.();
      }
    } catch (_) {}
    try { window.focus?.(); } catch (_) {}
  }
  window.__fsvReleaseOverlayInteraction = releaseOverlayInteraction;
  window.__fsvClearDragLook = clearDragLook;

  document.addEventListener('pointerlockchange', () => {
    const next = document.pointerLockElement === renderer.domElement;
    if (pointerLocked && !next) lockReleasedAt = performance.now();
    if (!pointerLocked && next) {
      // Round 22 P1: 锁入指针后 80ms 且前 2 帧忽略首个跳变事件（根治 Chromium/Windows 指针归心大跳变）
      pointerLockEnteredAt = performance.now();
      pointerLockSkipFrames = 2;
    }
    pointerLocked = next;
    clearDragLook();
  });
  document.addEventListener('pointerlockerror', () => {
    pointerLocked = false;
    clearDragLook();
  });

  // 锁定态通过 movementX/Y 直控视角（80ms+2帧防抖 + >80px 尖峰丢弃 + ±45px 限幅）；
  // 未锁定态改用 pointermove + pointerId + setPointerCapture + ±48px 限幅，杜绝失焦/跨屏/多指针跳变
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (window.__mobileControls?.getState?.().enabled && (e.pointerType === 'touch' || qs.get('mobile') === '1')) return;
    if (ridgeOrbit.active || e.button !== 0) return;
    if (pointerLocked || isAnyOverlayOpen()) return;
    dragLook.active = true;
    dragLook.pointerId = e.pointerId;
    dragLook.downX = dragLook.lastX = e.clientX;
    dragLook.downY = dragLook.lastY = e.clientY;
    dragLook.moved = 0;
    try { renderer.domElement.setPointerCapture?.(e.pointerId); } catch (_) {}
  });

  // Round 17 翻天视角轻辅助（柔和上抬 +8°，玩家一旦动鼠标/触控立即打断，绝不强锁）
  const r17SkyPitchAssist = { active: false, goalPitch: 0 };
  const cancelSkyPitchAssist = () => { r17SkyPitchAssist.active = false; };

  addEventListener('mousemove', (e) => {
    if (!pointerLocked || ridgeOrbit.active) return;
    const sh = window.__christmas?.getSharedState?.();
    if (sh && (sh.diaryOpen || sh.snowglobeOpen || sh.telescopeActive || sh.shredTreeActive || sh.bouquetOpen)) return;
    if (pointerLockSkipFrames > 0) {
      pointerLockSkipFrames -= 1;
      return;
    }
    const sinceLockMs = performance.now() - pointerLockEnteredAt;
    if (sinceLockMs < 60) return;
    const rawDx = Number(e.movementX) || 0;
    const rawDy = Number(e.movementY) || 0;
    // 仅在刚锁入 240ms 内过滤 Chromium 归心跳变（>140px）；正常漫游仅过滤极端 OS 异常跳变（>360px），不再误吞正常快速甩头
    const spikeLimit = sinceLockMs < 240 ? 140 : 360;
    if (Math.abs(rawDx) > spikeLimit || Math.abs(rawDy) > spikeLimit) {
      pointerLockSpikeDrops += 1;
      return;
    }
    if (Math.abs(rawDx) + Math.abs(rawDy) > 1.5) cancelSkyPitchAssist();
    rigLock = false;
    const dx = clamp(rawDx, -160, 160);
    const dy = clamp(rawDy, -160, 160);
    targetYaw += dx * 0.0023 * lookSensitivity;
    targetPitch = clamp(targetPitch - dy * 0.0021 * lookSensitivity, -1.42, 1.42);
    yawBase = targetYaw;
  });

  addEventListener('pointermove', (e) => {
    if (!dragLook.active || pointerLocked || ridgeOrbit.active) return;
    if (dragLook.pointerId != null && e.pointerId !== dragLook.pointerId) return;
    if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      clearDragLook();
      return;
    }
    const sh = window.__christmas?.getSharedState?.();
    if (sh && (sh.diaryOpen || sh.snowglobeOpen || sh.telescopeActive || sh.shredTreeActive || sh.bouquetOpen)) {
      clearDragLook();
      return;
    }
    const rawDx = e.clientX - dragLook.lastX;
    const rawDy = e.clientY - dragLook.lastY;
    dragLook.lastX = e.clientX;
    dragLook.lastY = e.clientY;
    if (Math.hypot(rawDx, rawDy) > 360) {
      dragLookSpikeDrops += 1;
      return;
    }
    cancelSkyPitchAssist();
    rigLock = false;
    const dx = clamp(rawDx, -160, 160);
    const dy = clamp(rawDy, -160, 160);
    dragLook.moved += Math.hypot(dx, dy);
    // 默认同向直觉转头（与 Pointer Lock 一致），支持通过顶部「视角」按钮或 I 键切换为抓取模式
    const dSign = window.__dragLookSign === -1 ? -1 : 1;
    targetYaw += dSign * dx * 0.0036 * lookSensitivity;
    targetPitch = clamp(targetPitch - dSign * dy * 0.0032 * lookSensitivity, -1.42, 1.42);
    yawBase = targetYaw;
  });

  addEventListener('pointerup', (e) => {
    if (!dragLook.active) return;
    if (dragLook.pointerId != null && e.pointerId !== dragLook.pointerId) return;
    const wasClick = dragLook.moved < 6;
    clearDragLook();
    const nowMs = performance.now();
    const justToggledDoor = nowMs - (window.__lastClickEnteredCabin || 0) < 400;
    const justClosedOverlay = nowMs - (window.__lastOverlayClosedAt || 0) < 400;
    if (wasClick && !justToggledDoor && !justClosedOverlay && e.button === 0 && e.target === renderer.domElement && canLockPointer()) {
      requestLookLock();
    }
  });
  addEventListener('pointercancel', (e) => {
    if (dragLook.pointerId == null || e.pointerId === dragLook.pointerId) clearDragLook();
  });
  addEventListener('blur', () => { clearDragLook(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearDragLook();
  });

  // ── ridge free camera: orbit pivot + drag / wheel / pinch ────────────────
  const ridgeOrbit = {
    active: false, yaw: 0.6, pitch: -0.16, radius: 26,
    target: new THREE.Vector3(),
    pointers: new Map(), pinchDist: 0, dragX: 0, dragY: 0, dragging: false,
  };
  window.__ridgeOrbit = ridgeOrbit;

  function enterRidgeOrbit(spot) {
    exitLookLock();
    const sx = spot && isFinite(spot.x) ? spot.x : 90;
    const sy = spot && isFinite(spot.y) ? spot.y : 18;
    const sz = spot && isFinite(spot.z) ? spot.z : 95;
    // 轨道中心放在「山脊 → 谷心」方向的下坡处，且抬到地面之上 6 m，
    // 这样轨道中心落在山谷里而不是山体内部，望出去是山谷与远山。
    const dx = -sx, dz = -sz;
    const dl = Math.hypot(dx, dz) || 1;
    const L = 34;
    const tx = sx + (dx / dl) * L;
    const tz = sz + (dz / dl) * L;
    const ty = Math.max(groundAt(tx, tz) + 6, sy - L * 0.22);
    ridgeOrbit.target.set(tx, ty, tz);
    // 相机落在山脊点上方（不低于该点地面 2.6 m），避免镜头埋进山体
    const camY = Math.max(sy + 2.2, groundAt(sx, sz) + 2.6);
    const v = new THREE.Vector3(sx - tx, camY - ty, sz - tz);
    ridgeOrbit.radius = Math.min(Math.max(v.length(), 10), 70);
    ridgeOrbit.yaw = Math.atan2(v.z, v.x);
    ridgeOrbit.pitch = Math.asin(clamp(v.y / ridgeOrbit.radius, -1, 1));
    ridgeOrbit.active = true;
    ridgeOrbit.pointers.clear();
    ridgeOrbit.dragging = false;
  }
  function exitRidgeOrbit() {
    ridgeOrbit.active = false;
    ridgeOrbit.pointers.clear();
    ridgeOrbit.dragging = false;
    ridgeOrbit.pinchDist = 0;
  }
  function pinchLength() {
    const p = [...ridgeOrbit.pointers.values()];
    if (p.length < 2) return 0;
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  const orbitEl = renderer.domElement;
  orbitEl.addEventListener('pointerdown', (e) => {
    if (!ridgeOrbit.active) return;
    ridgeOrbit.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ridgeOrbit.pointers.size === 1) {
      ridgeOrbit.dragging = true;
      ridgeOrbit.dragX = e.clientX;
      ridgeOrbit.dragY = e.clientY;
    } else if (ridgeOrbit.pointers.size === 2) {
      ridgeOrbit.pinchDist = pinchLength();
    }
    try { orbitEl.setPointerCapture(e.pointerId); } catch (_) {}
  });
  orbitEl.addEventListener('pointermove', (e) => {
    if (!ridgeOrbit.active || !ridgeOrbit.pointers.has(e.pointerId)) return;
    ridgeOrbit.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ridgeOrbit.pointers.size >= 2) {
      const d = pinchLength();
      if (ridgeOrbit.pinchDist > 0 && d > 0) {
        ridgeOrbit.radius = clamp(ridgeOrbit.radius * (ridgeOrbit.pinchDist / d), 8, 70);
      }
      ridgeOrbit.pinchDist = d;
      return;
    }
    if (!ridgeOrbit.dragging) return;
    const dx = e.clientX - ridgeOrbit.dragX;
    const dy = e.clientY - ridgeOrbit.dragY;
    ridgeOrbit.dragX = e.clientX;
    ridgeOrbit.dragY = e.clientY;
    // 与鼠标拖拽视角偏好统一（默认同向直觉转头，可一键切回抓取模式）
    const rSign = window.__dragLookSign === -1 ? -1 : 1;
    ridgeOrbit.yaw += rSign * dx * 0.0042 * lookSensitivity;
    ridgeOrbit.pitch = clamp(ridgeOrbit.pitch - rSign * dy * 0.0036 * lookSensitivity, -0.55, 0.42);
  });
  const endOrbitPointer = (e) => {
    ridgeOrbit.pointers.delete(e.pointerId);
    if (ridgeOrbit.pointers.size < 2) ridgeOrbit.pinchDist = 0;
    if (ridgeOrbit.pointers.size === 0) ridgeOrbit.dragging = false;
  };
  orbitEl.addEventListener('pointerup', endOrbitPointer);
  orbitEl.addEventListener('pointercancel', endOrbitPointer);
  orbitEl.addEventListener('wheel', (e) => {
    if (!ridgeOrbit.active) return;
    e.preventDefault();
    ridgeOrbit.radius = clamp(ridgeOrbit.radius * Math.exp(e.deltaY * 0.0012), 8, 70);
  }, { passive: false });

  // ── player: walk the heightfield, gravity, jump ───────────────────────────
  const EYE = 1.62;
  const player = { x: CAM.x, z: CAM.z, y: CAM.y + 0.2, vy: 0, grounded: false };
  function terrainGroundAt(x, z){
    return bakedTerrain.sampleHeight(x, z);
  }
  // 融合木桥、河心八角木制观景平台与木屋三级宽踏步/门廊甲板高度：高差 = 0 无缝衔接，全程畅通可行走
  function groundAt(x, z){
    let h = terrainGroundAt(x, z);
    const bq = bridgeSurfaceQuery(x, z);
    if (bq && bq.y > h) h = bq.y;
    const dq = islandDeckQuery(x, z);
    if (dq && dq.y > h) h = dq.y;
    const cpq = cabinPorchQuery(x, z);
    if (cpq && cpq.y > h) h = cpq.y;
    return h;
  }
  const keys = Object.create(null);
  const isTypingTarget = (e) => {
    if (e?.isComposing || e?.keyCode === 229) return true;
    const isField = (el) => !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable));
    return isField(e?.target) || isField(document.activeElement);
  };
  window.__isTypingTarget = isTypingTarget;
  window.__clearMoveKeys = () => { for (const k in keys) keys[k] = false; };
  addEventListener('focusin', (e) => { if (isTypingTarget(e)) window.__clearMoveKeys(); });
  addEventListener('keydown', e => {
    if (isTypingTarget(e)) { window.__clearMoveKeys(); return; }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'Space' && player.grounded){ player.vy = 7.4; player.grounded = false; }
  });
  addEventListener('keyup', e => { keys[e.code] = false; });

  // ── timelapse: one sun arc = two seasons; full cycle = two days ───────────
  // day 1: winter sunrise → spring → summer · night 1: summer stars
  // day 2: summer → autumn (leaves fall) → winter · night 2: winter stars
  const CYCLE = qs.has('cycle') ? parseFloat(qs.get('cycle')) : 110;
  let seasonClock = qs.has('tt') ? parseFloat(qs.get('tt')) : CYCLE*0.92; // start at winter night
  let timeOn = false; // seasons are frozen; the four phases are driven by snowvalley.js
  let exposureBase = 1.15;
  const _c = new THREE.Vector3();
  function lerpSet(out, ax, ay, az, bx, by, bz, t){
    out.set(ax + (bx - ax)*t, ay + (by - ay)*t, az + (bz - az)*t);
  }
  let snowValley = null;
  const r51PerfStats = {
    csmFrozenFrames: 0,
    csmNearUpdates: 0,
    csmFarUpdates: 0,
    csmFarSkipped: 0,
    dayNightSkipped: 0,
  };
  let _lastDnSc = -999;
  let _lastDnIndoor = null;
  let _dnCallTick = 0;
  let _lastDnTick = -99;
  function updateDayNight(sc, force = false){
    _dnCallTick += 1;
    const isInNow = !!snowValley?.indoor;
    if (!force && _lastDnIndoor === isInNow && Math.abs(sc - _lastDnSc) < 0.00018 && (_dnCallTick - _lastDnTick) < 4) {
      r51PerfStats.dayNightSkipped += 1;
      return;
    }
    _lastDnSc = sc;
    _lastDnIndoor = isInNow;
    _lastDnTick = _dnCallTick;
    const T = ((sc/CYCLE) % 1 + 1) % 1;
    const half = T < 0.5 ? 0 : 1;
    const local = (T*2) % 1;
    let p, el, az;
    // 北欧/阿尔卑斯高纬度冬日太阳轨迹：正午峰值约 38° 斜射清冽日光，拉出树枝状冲沟与岩雪立体阴影
    if (local < 0.8){ p = local/0.8; el = -4 + 42*Math.sin(Math.PI*p); az = 12 + 156*p; }
    else { p = (local - 0.8)/0.2; el = -4 - 16*Math.sin(Math.PI*p); az = 170 + 200*p; }
    const season = half*2 + (local < 0.8 ? Math.min(p*2, 2) : 2);

    const er = el*Math.PI/180, ar = az*Math.PI/180;
    SUN_DIR.set(Math.cos(er)*Math.cos(ar), Math.sin(er), Math.cos(er)*Math.sin(ar));

    const sinEl = Math.sin(er);
    const elN = clamp(el/42, 0, 1);
    const dayF = sstep(-0.05, 0.06, sinEl);

    // blend morning/evening shadow bakes; high sun keeps subtle relief shadows
    const lowSun = (1 - sstep(22, 42, el)) * dayF;
    U.uVisW.value.set(lowSun*(1 - sstep(70, 110, az)), lowSun*sstep(70, 110, az));

    // light palettes: warm at the horizons, crisp calibrated alpine sun at noon, starlit at night
    lerpSet(_c, 1.0, 0.40, 0.16, 1.0, 0.94, 0.86, sstep(0.06, 0.5, elN));
    U.uSunColor.value.copy(_c).multiplyScalar(7.6*dayF*(0.58 + 0.36*elN));
    lerpSet(_c, 0.21, 0.36, 0.65, 0.28, 0.46, 0.82, elN);
    lerpSet(U.uSkyZenith.value, 0.014, 0.022, 0.048, _c.x, _c.y, _c.z, dayF);
    lerpSet(_c, 0.46, 0.55, 0.72, 0.56, 0.66, 0.80, elN);
    lerpSet(U.uHorizonCold.value, 0.020, 0.032, 0.068, _c.x, _c.y, _c.z, dayF);
    lerpSet(_c, 1.16, 0.55, 0.22, 0.88, 0.85, 0.84, sstep(0.2, 0.6, elN));
    lerpSet(U.uHorizonWarm.value, 0.034, 0.028, 0.046, _c.x, _c.y, _c.z, dayF);
    U.uGroundBounce.value.set(0.10, 0.085, 0.07).multiplyScalar(0.16 + 0.84*dayF*(0.4 + 0.6*elN));

    // season curves
    U.uSeasonT.value = season;
    U.uGreen.value  = sstep(0.35, 1.35, season)*(1 - sstep(2.45, 3.05, season));
    U.uAutumn.value = sstep(2.35, 2.95, season)*(1 - sstep(3.55, 3.95, season));
    U.uBloom.value  = 0.35 + 1.15*sstep(0.8, 1.5, season)*(1 - sstep(2.1, 2.7, season));
    U.uSnowUp.value = 560*sstep(0.5, 1.6, season)*(1 - sstep(2.5, 3.5, season));

    // AgX + 精确 Linear->sRGB 管线下的四时段曝光重校准（正午 0.58 清冽零死白 · 暮色/晨曦 0.78 · 雪夜 1.38 通透）
    exposureBase = (0.78 - 0.20 * elN * dayF) + 0.62 * (1 - dayF);

    // 同步更新 3 级 CSM 级联阴影主光方向、色温与强度（日间对齐太阳，雪夜对齐清冷月光）
    if (dayF > 0.14) {
      csmLightDirTmp.set(-SUN_DIR.x, -Math.max(SUN_DIR.y, 0.20), -SUN_DIR.z).normalize();
      csm.lightDirection.copy(csmLightDirTmp);
      const sunInt = 1.15 + 1.35 * elN * dayF;
      const sunR = lerp(1.0, 1.0, elN);
      const sunG = lerp(0.56, 0.95, sstep(0.06, 0.5, elN));
      const sunB = lerp(0.32, 0.88, sstep(0.06, 0.5, elN));
      for (const lt of csm.lights) {
        lt.color.setRGB(sunR, sunG, sunB);
        lt.intensity = sunInt;
      }
    } else {
      csmLightDirTmp.copy(moonShadowDir).negate();
      csm.lightDirection.copy(csmLightDirTmp);
      for (const lt of csm.lights) {
        lt.color.setRGB(0.45, 0.64, 0.96);
        lt.intensity = 0.52;
      }
    }
    const phaseKey = dayF < 0.12 ? 'night' : (elN > 0.58 ? 'noon' : (az < 90 ? 'dawn' : 'dusk'));
    iblSystem.setPhase(phaseKey, !!snowValley?.indoor);
  }

  window.__dbg = Object.assign(window.__dbg || {}, { player, keys, camera, U, view: () => ({ yaw, pitch }),
    setView: (y, p) => { yaw = targetYaw = yawBase = y; pitch = targetPitch = pitch0 = p; },
    season: () => U.uSeasonT.value });

  const rig = {
    player,
    getYaw: () => yaw,
    setYaw: (v) => { yaw = v; targetYaw = v; yawBase = v; },
    getPitch: () => pitch,
    setPitch: (v) => { pitch = v; targetPitch = v; },
    getRidgeOrbit: () => ({ active: ridgeOrbit.active, yaw: ridgeOrbit.yaw, pitch: ridgeOrbit.pitch, radius: ridgeOrbit.radius }),
    enterRidgeOrbit: (spot) => enterRidgeOrbit(spot),
    exitRidgeOrbit: () => exitRidgeOrbit(),
    isRidgeOrbit: () => ridgeOrbit.active,
    isPointerLocked: () => pointerLocked || crosshairPreview,
    isOnBridge: () => {
      const bq = bridgeSurfaceQuery(player.x, player.z);
      const dq = islandDeckQuery(player.x, player.z);
      const cpq = cabinPorchQuery(player.x, player.z);
      return !!(dq || cpq || (bq && bq.u > 0.04 && bq.u < 0.98));
    },
    requestLookLock,
    exitLookLock,
    wasLockJustReleased: () => (performance.now() - lockReleasedAt) < 280,
    get lockLookUntil() {
      return rigLock;
    },
    set lockLookUntil(value) {
      rigLock = value;
    },
  };

  await tick('正在点亮极光木屋炉火…', 0.87);
  markStage('bridgeAndIsland');
  const cabinModel = await cabinModelPromise;

  let _indoorBound = false;
  function bindDeferredCabinIndoor(ch) {
    if (_indoorBound || !ch) return;
    _indoorBound = true;
    const floorM = ch.getFloorMesh?.();
    if (floorM) ssrPass.registerReflector(floorM, 'wood_floor', 'indoor');
    if (ch.root) volumetricPass.bindCabinRoot(ch.root);
    try {
      const dustScale = (typeof qualityManager !== 'undefined' && qualityManager?.getPreset?.()?.volumetrics?.dustScale) ?? 1.0;
      const tierId = (typeof qualityManager !== 'undefined' && qualityManager?.getTier?.()) || activeTierId || 'high';
      ch.setDustScale?.(dustScale);
      ch.setQualityTier?.(tierId);
    } catch (_) {}
  }

  const cabin = buildCabin({
    THREE, scene, U, CAM,
    site: CABIN_SITE,
    sample: (x, z) => fine.sample(x, z),
    model: cabinModel,
    camera,
    renderer,
    pbrSuite,
    csm,
    iblSystem,
    heroAssets,
    lowSpec: initialResolvedTier === 'performance',
    deferPorchWoodPBR: !qs.has('shot'),
    onIndoorReady: bindDeferredCabinIndoor,
  });
  await tick('正在装点河心星云圣诞树…', 0.91);
  markStage('cabin');
  cabinPorchQuery = (x, z) => cabin.queryExteriorWalkSurface?.(x, z) || null;
  window.__dbg.cabin = cabin;
  window.__dbg.cabinPorchQuery = cabinPorchQuery;

  // 注册 Phase 5 选择性 SSR 反射体（室外冰面 / 室内磨损木地板严格隔离）与深度感知体积光锚点
  ssrPass.registerReflector(water, 'ice', 'outdoor');
  if (window.__christmas) {
    bindDeferredCabinIndoor(window.__christmas);
  } else {
    volumetricPass.bindCabinRoot(cabin.root);
  }
  const cabinLightAnchors = cabin.getVolumetricLightAnchors?.() || [];
  for (const a of cabinLightAnchors) {
    volumetricPass.addOutdoorLightCone({
      parentNode: cabin.root,
      localPos: a.localPos,
      height: a.height,
      topRadius: a.topRadius,
      bottomRadius: a.bottomRadius,
      intensity: a.intensity,
      softRadius: 0.95,
    });
  }
  const bridgeAndIslandLanterns = scene.userData.outdoorLanternPositions || [];
  for (let i = 0; i < bridgeAndIslandLanterns.length; i++) {
    const lp = bridgeAndIslandLanterns[i];
    // 桥头 2 盏 + 河心小岛外缘偶数柱灯挂载柔和体积光锥，兼顾层次与帧率
    if (i < 2 || i % 2 === 0) {
      volumetricPass.addOutdoorLightCone({
        worldPos: lp,
        height: i < 2 ? 3.2 : 3.45,
        topRadius: 0.13,
        bottomRadius: i < 2 ? 1.45 : 1.62,
        intensity: i < 2 ? 0.23 : 0.21,
        softRadius: 0.9,
      });
    }
  }

  const bridgeMidPos = new THREE.Vector3(
    (bridgeStartWorld.x + bridgeEndWorld.x) * 0.5,
    islandDeckInfo.deckY,
    (bridgeStartWorld.z + bridgeEndWorld.z) * 0.5,
  );
  // 《圣诞书》剧情/自由双模式状态机 + 统一 UI（零重资源、支持加载页与局内无损一键切换）
  const storyEngine = createStoryEngine();
  const storyUI = createStoryUI(storyEngine);
  window.__story = storyEngine;
  window.__storyUI = storyUI;
  if (window.FirstSnowLoader?.onPlayModeSelect) {
    window.FirstSnowLoader.onPlayModeSelect((mode) => {
      storyEngine.setPlayMode?.(mode);
    });
  }

  snowValley = setupSnowValley({
    THREE, scene, camera, renderer, U, terrainMat,
    fine: { cx: fine.cx, cz: fine.cz, half: fine.half },
    coarse: { cx: coarse.cx, cz: coarse.cz, half: coarse.half },
    sample: (x, z) => fine.sample(x, z),
    CAM,
    rig, cabin, keys,
    site: CABIN_SITE,
    islandPos: ISL,
    islandDeckY: islandDeckInfo.deckY,
    bridgeMidPos,
    heroAssets,
    initialQualityTier: initialResolvedTier,
    isMobile: isMobileMode,
  });
  const wordFadeChoreo = createWordFadeChoreo();
  const starburstFx = createStarburstFx();
  const titleParticlesFx = createTitleParticlesFx();
  const seamlessFx = createSeamlessTransitions();
  const snowPotFx = (typeof window !== 'undefined' && window.__fsvSnowPotFx) ? window.__fsvSnowPotFx : createSnowPotFx();
  const helpGuide = initHelpGuide({
    isIndoor: () => !!snowValley?.indoor,
    isMobile: () => !!isMobileMode,
    getPlayMode: () => (storyEngine.isEnabled() ? 'story' : 'free'),
    onOpenPouch: () => storyUI.openPouch?.(),
    onTriggerSnowPot: () => {
      if (snowPotFx?.openInteractive) snowPotFx.openInteractive();
      else snowPotFx?.open?.({ title: '雪夜花盆', subtitle: '雪粒从盆口升起 · 破框飘向冬夜' });
    },
    onTriggerTitleFx: () => titleParticlesFx.play(),
    onTriggerStarburst: () => starburstFx.play({ source: 'help-guide' }),
  });
  // 左上角《圣诞书》标题自由模式轻点即可随时重播「26 Particles 雪粒聚字」
  const brandLinkEl = document.querySelector('a.brand');
  if (brandLinkEl) {
    brandLinkEl.title = '轻点重播《圣诞书》雪粒聚字';
    brandLinkEl.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      titleParticlesFx.play();
    });
  }
  window.addEventListener('message', (ev) => {
    if (ev?.data?.type === 'fsv:trigger-starburst') {
      starburstFx.play();
    }
  });
  storyEngine.setHooks({
    showShortToast: storyUI.showShortToast,
    showSubtitle: storyUI.showSubtitle,
    showSequenceCard: storyUI.showSequenceCard,
    showEndingChoice: storyUI.showEndingChoice,
    showCustomChoice: storyUI.showCustomChoice,
    playStarburst: (opts) => starburstFx.play(opts),
    playWordFade: (nodeKey, opts = {}) => wordFadeChoreo.play(nodeKey, {
      ...opts,
      onAudioCue: (cue) => {
        if (cue === 'page_turn_soft') {
          window.__fsvAudio?.playPaperRustle?.(0.32);
        }
        opts.onAudioCue?.(cue);
      },
    }),
    onOpenLedgerLastPage: ({ pageIdx = 5 } = {}) => {
      if (window.__christmas?.setLedgerOpen) {
        window.__christmas.setLedgerOpen(true, { pageIdx });
        return true;
      }
      // 室外兜底：尚未进入木屋初始化 window.__christmas 时直接拉起 #ledger-modal 并握手直达第 5 开页
      const modal = document.getElementById('ledger-modal');
      const ifr = document.getElementById('ledger-iframe');
      if (!modal || !ifr) return false;
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      window.__ledgerBookOpen = true;
      window.__papercraftBookOpen = true;
      document.body.classList.add('is-ledger-open');
      modal.classList.add('is-visible');
      modal.setAttribute('aria-hidden', 'false');
      storyEngine.registerIframe?.(ifr);
      if (!window.__fsvFallbackLedgerBound) {
        window.__fsvFallbackLedgerBound = true;
        window.addEventListener('message', (ev) => {
          if (ev?.data?.type === 'fsv:ledger-ready') {
            window.__fsvFallbackLedgerReady = true;
            if (window.__ledgerBookOpen && Number.isInteger(window.__fsvFallbackPendingPage)) {
              const idx = window.__fsvFallbackPendingPage;
              window.__fsvFallbackPendingPage = null;
              try { ifr.contentWindow?.postMessage({ type: 'fsv:ledger-open-page', pageIdx: idx }, '*'); } catch (_) {}
            }
            if (window.__ledgerBookOpen) {
              try {
                ifr.contentWindow?.postMessage({
                  type: 'fsv:ledger-free-mode',
                  enabled: !storyEngine.isEnabled(),
                  unlockedArray: storyEngine.getState?.()?.bookPageUnlocked || null,
                }, '*');
              } catch (_) {}
              storyEngine.onLedgerOpened?.();
            }
          } else if (ev?.data?.type === 'fsv:close-ledger-book' && !window.__christmas?.setLedgerOpen) {
            window.__ledgerBookOpen = false;
            window.__papercraftBookOpen = false;
            document.body.classList.remove('is-ledger-open');
            modal.classList.remove('is-visible');
            modal.setAttribute('aria-hidden', 'true');
            storyEngine.onLedgerClosed?.();
          }
        });
      }
      const curSrc = ifr.getAttribute('src');
      const curSrcdoc = ifr.getAttribute('srcdoc');
      if (!curSrcdoc && (!curSrc || curSrc === 'about:blank')) {
        window.__fsvFallbackLedgerReady = false;
        window.__fsvFallbackPendingPage = pageIdx;
        if (window.__LEDGER_HTML) {
          ifr.removeAttribute('src');
          ifr.setAttribute('srcdoc', window.__LEDGER_HTML);
        } else {
          const base = ifr.getAttribute('data-src') || './ledger-book/index.html?v=20261224r50b5';
          const sep = base.includes('?') ? '&' : '?';
          const freeParam = !storyEngine.isEnabled() && !/[?&]demo=all\b/.test(base) ? '&demo=all' : '';
          ifr.setAttribute('src', `${base}${sep}page=${pageIdx}${freeParam}`);
        }
      } else if (window.__fsvFallbackLedgerReady) {
        try {
          ifr.contentWindow?.postMessage({
            type: 'fsv:ledger-free-mode',
            enabled: !storyEngine.isEnabled(),
            unlockedArray: storyEngine.getState?.()?.bookPageUnlocked || null,
          }, '*');
          ifr.contentWindow?.postMessage({ type: 'fsv:ledger-open-page', pageIdx }, '*');
        } catch (_) {}
        storyEngine.onLedgerOpened?.();
      } else {
        window.__fsvFallbackPendingPage = pageIdx;
      }
      return true;
    },
    onCloseLedgerModal: () => {
      if (window.__christmas?.setLedgerOpen) {
        window.__christmas.setLedgerOpen(false);
        return;
      }
      const modal = document.getElementById('ledger-modal');
      if (modal) {
        window.__ledgerBookOpen = false;
        window.__papercraftBookOpen = false;
        document.body.classList.remove('is-ledger-open');
        modal.classList.remove('is-visible');
        modal.setAttribute('aria-hidden', 'true');
        storyEngine.onLedgerClosed?.();
      }
    },
    onSnowReverse: (sec) => snowValley.triggerSnowReverse?.(sec),
    onAuroraBoost: (sec) => snowValley.triggerAuroraBoost?.(sec),
    onSetSnowMode: (mode, opts) => window.__merged?.setSnowMode?.(mode, opts),
    onSetPhase: (idx, opts) => window.__merged?.setManualPhase?.(idx, opts),
    onClockChime: () => {
      try {
        window.__christmas?.triggerMidnightChime?.();
      } catch (_) {}
    },
    onPapercraftFinale: (source) => {
      if (source === 'wax_seals') {
        const pFrame = document.getElementById('papercraft-iframe');
        try { pFrame?.contentWindow?.postMessage({ type: 'fsv-story-truth-done' }, '*'); } catch (_) {}
      }
    },
  });
  snowOverlayPass.bindSnow(snowValley.snowScene, snowValley.setSnowDepthInfo);
  markStage('snowValleyAndUi');

  // ── 室内外严格互斥裁剪列表（进屋后彻底隐藏大地形、森林、河水等，三角形立降 99.8%；绝不隐藏 camera 及其子物体）──
  const outdoorNodes = [];
  for (const ch of scene.children) {
    if (ch !== cabin.root && ch.name !== 'FirstSnowCabin' && ch !== camera) {
      outdoorNodes.push(ch);
    }
  }
  let lastIndoorFlag = null;
  // ── 河心小岛互动粒子圣诞树（5.2 万粒子）+ 高空 6 万粒子烟花 + 懒加载手势系统 ──
  const treePxScale = { value: (innerHeight * renderer.getPixelRatio() * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) };
  const updateTreePxScale = () => {
    treePxScale.value = (innerHeight * renderer.getPixelRatio() * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  };
  const islandTree = createIslandTree({
    pxScale: treePxScale,
    renderer,
    position: { x: ISL.x, z: ISL.z },
    deckY: islandDeckInfo.deckY,
    scale: 0.54,
    planterR: islandDeckInfo.planterR,
    heroAssets,
    lowSpec: initialResolvedTier === 'performance',
  });
  scene.add(islandTree.root);
  outdoorNodes.push(islandTree.root);
  // 河心平台圣诞树保持纯粒子树冠 + 彩灯/彩球/礼盒，不叠加实体插片树叶模型避免近看边缘穿帮
  U.uTreePos.value.set(ISL.x, islandDeckInfo.deckY, ISL.z);
  markStage('islandTree');

  // 轻量室外 WebAudio 烟花音效回退（优先复用室内 Audio，否则独立极简合成不报错）
  let fwAudioCtx = null;
  let fwNoiseBuf = null;
  const playOutdoorFireworkSound = (kind) => {
    const chAudio = window.__christmas?.audio;
    if (chAudio && typeof chAudio.playFireworkLaunch === 'function') {
      if (kind === 'launch') chAudio.playFireworkLaunch();
      else chAudio.playFireworkBurst();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!fwAudioCtx) {
        fwAudioCtx = new AC();
        const len = Math.floor(fwAudioCtx.sampleRate * 1.2);
        fwNoiseBuf = fwAudioCtx.createBuffer(1, len, fwAudioCtx.sampleRate);
        const ch = fwNoiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      }
      if (fwAudioCtx.state === 'suspended') fwAudioCtx.resume().catch(() => {});
      if (fwAudioCtx.state !== 'running') return;
      const now = fwAudioCtx.currentTime;
      if (kind === 'launch') {
        const o = fwAudioCtx.createOscillator(), g = fwAudioCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(540 + Math.random() * 140, now);
        o.frequency.exponentialRampToValueAtTime(1680 + Math.random() * 320, now + 0.55);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.025, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
        o.connect(g); g.connect(fwAudioCtx.destination);
        o.start(now); o.stop(now + 0.6);
      } else {
        const o = fwAudioCtx.createOscillator(), g = fwAudioCtx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(110 + Math.random() * 25, now);
        o.frequency.exponentialRampToValueAtTime(34, now + 0.42);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
        o.connect(g); g.connect(fwAudioCtx.destination);
        o.start(now); o.stop(now + 0.52);
        if (fwNoiseBuf) {
          const s = fwAudioCtx.createBufferSource(); s.buffer = fwNoiseBuf;
          const f = fwAudioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(720, now); f.frequency.exponentialRampToValueAtTime(220, now + 0.65);
          const ng = fwAudioCtx.createGain();
          ng.gain.setValueAtTime(0.0001, now); ng.gain.exponentialRampToValueAtTime(0.09, now + 0.02); ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
          s.connect(f); f.connect(ng); ng.connect(fwAudioCtx.destination);
          s.start(now, Math.random() * 0.4, 0.75); s.stop(now + 0.76);
        }
      }
    } catch (_) {}
  };

  const islandFireworks = createIslandFireworks({
    pxScale: treePxScale,
    anchor: { x: ISL.x, z: ISL.z },
    deckY: islandDeckInfo.deckY,
    forwardDir: HEAD,
    onLaunch: () => playOutdoorFireworkSound('launch'),
    onExplode: () => playOutdoorFireworkSound('burst'),
  });
  islandFireworks.points.userData.noRefr = true;
  scene.add(islandFireworks.points);
  outdoorNodes.push(islandFireworks.points);
  markStage('islandFireworks');

  // 圣诞树手势交互 HUD 与控制器（按 E 懒加载启停，支持全部 6 项手势 + G/T/Y 键鼠标完整替代）
  const treePromptEl = document.getElementById('tree-prompt');
  const gpPanel = document.getElementById('gesture-panel');
  const gpDot = document.getElementById('gp-dot');
  const gpStatus = document.getElementById('gp-status');
  const gpTheme = document.getElementById('gp-theme');
  const gpLiveIco = document.getElementById('gp-live-ico');
  const gpLiveName = document.getElementById('gp-live-name');
  const gpGuideRows = gpPanel ? [...gpPanel.querySelectorAll('#gp-guide li')] : [];
  const gestureVideo = document.getElementById('gesture-video');
  const gestureCanvas = document.getElementById('gesture-canvas');
  const gestureCtx = gestureCanvas ? gestureCanvas.getContext('2d') : null;
  const gpCamBadge = document.getElementById('gp-cam-badge');

  const heartChargeHudEl = document.getElementById('heart-charge-hud');
  const heartChargeLabelEl = document.getElementById('heart-charge-label');
  const hchRingPathEl = document.getElementById('hch-ring-path');
  const hchFillPathEl = document.getElementById('hch-fill-path');
  const heartFlashEl = document.getElementById('heart-flash-vignette');
  let heartFlashTimer = 0;
  let heartAudioCtx = null;

  function playHeartChord() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!heartAudioCtx) heartAudioCtx = new Ctx();
      if (heartAudioCtx.state === 'suspended') {
        heartAudioCtx.resume().catch(() => {});
      }
      if (heartAudioCtx.state !== 'running') return;
      const now = heartAudioCtx.currentTime;
      // 温暖清脆的心动双音和弦（Fmaj9: F4-A4-C5-E5-G5 -> C5-G5 晶莹泛音）
      const freqs = [349.23, 440.0, 523.25, 659.25, 783.99];
      freqs.forEach((f, idx) => {
        const t0 = now + idx * 0.045;
        const osc = heartAudioCtx.createOscillator();
        const shimmer = heartAudioCtx.createOscillator();
        const gain = heartAudioCtx.createGain();
        const sGain = heartAudioCtx.createGain();
        osc.type = 'sine';
        shimmer.type = 'triangle';
        osc.frequency.setValueAtTime(f, t0);
        shimmer.frequency.setValueAtTime(f * 2.0, t0);
        sGain.gain.value = 0.16;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.055 * (1 - idx * 0.08), t0 + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
        osc.connect(gain);
        shimmer.connect(sGain);
        sGain.connect(gain);
        gain.connect(heartAudioCtx.destination);
        osc.start(t0);
        shimmer.start(t0);
        osc.stop(t0 + 1.2);
        shimmer.stop(t0 + 1.2);
      });
    } catch (_) {}
  }

  function triggerHeartFlashGlow() {
    if (!heartFlashEl) return;
    heartFlashEl.classList.add('is-flashing');
    if (heartFlashTimer) clearTimeout(heartFlashTimer);
    heartFlashTimer = setTimeout(() => {
      heartFlashEl.classList.remove('is-flashing');
    }, 950);
  }

  function updateHeartChargeHUD(charge, mode, justTriggered) {
    const pct = Math.min(100, Math.max(0, Math.round(charge * 100)));
    if (hchRingPathEl) hchRingPathEl.style.strokeDashoffset = String(100 - pct);
    if (hchFillPathEl) {
      hchFillPathEl.style.opacity = (0.12 + charge * 0.88).toFixed(3);
      hchFillPathEl.style.transform = `scale(${(0.45 + charge * 0.55).toFixed(3)})`;
    }
    if (heartChargeLabelEl) {
      const modeTag = mode === 'two-hand' ? '双手比心' : (mode === 'single-hand' ? '单手比心' : '比心');
      heartChargeLabelEl.textContent = `🫶 正在感应${modeTag}... ${pct}%`;
    }
    if (heartChargeHudEl) {
      const showRing = charge > 0.1 && !justTriggered && charge < 0.999;
      heartChargeHudEl.classList.toggle('is-visible', showRing);
      heartChargeHudEl.setAttribute('aria-hidden', String(!showRing));
    }
    if (charge > 0.1) {
      highlightGesture('HEART');
      setCandidateUI('HEART', charge);
    }
  }

  function drawHandSkeletonOverlay(landmarks, heartHit, charge) {
    if (!gestureCtx || !gestureCanvas) return;
    const W = gestureCanvas.width;
    const H = gestureCanvas.height;
    gestureCtx.clearRect(0, 0, W, H);
    // 仅手机端在 2D Canvas 同步镜像绘制实时视频帧（兼容 X5 与 90° 虚拟横屏）；电脑端保持原生 <video> 渲染
    if (isMobileMode && gestureVideo && gestureVideo.readyState >= 2 && gestureVideo.videoWidth > 0) {
      try {
        gestureCtx.save();
        gestureCtx.translate(W, 0);
        gestureCtx.scale(-1, 1);
        gestureCtx.drawImage(gestureVideo, 0, 0, W, H);
        gestureCtx.restore();
      } catch (_) {}
    }
    if (!landmarks || landmarks.length === 0) {
      if (gpCamBadge) gpCamBadge.textContent = '双手骨骼追踪';
      return;
    }
    const isHeart = !!heartHit || charge > 0.12;
    if (gpCamBadge) {
      gpCamBadge.textContent = isHeart
        ? (heartHit?.mode === 'two-hand' ? '🫶 双手比心锁定' : '🫰 单手比心锁定')
        : `检测到 ${landmarks.length} 只手`;
    }

    // 若为双手比心，在两手食指尖与拇指尖之间绘制粉金心桥连线
    if (landmarks.length >= 2) {
      const a = landmarks[0], b = landmarks[1];
      gestureCtx.save();
      gestureCtx.strokeStyle = isHeart ? 'rgba(255, 132, 184, 0.92)' : 'rgba(130, 214, 255, 0.45)';
      gestureCtx.lineWidth = isHeart ? 2.2 : 1.2;
      gestureCtx.setLineDash([4, 3]);
      gestureCtx.beginPath();
      gestureCtx.moveTo((1 - a[8].x) * W, a[8].y * H);
      gestureCtx.lineTo((1 - b[8].x) * W, b[8].y * H);
      gestureCtx.moveTo((1 - a[4].x) * W, a[4].y * H);
      gestureCtx.lineTo((1 - b[4].x) * W, b[4].y * H);
      gestureCtx.stroke();
      gestureCtx.restore();
    }

    for (let h = 0; h < landmarks.length; h++) {
      const lm = landmarks[h];
      if (!lm || lm.length < 21) continue;
      gestureCtx.strokeStyle = isHeart ? 'rgba(255, 168, 206, 0.88)' : 'rgba(148, 224, 255, 0.78)';
      gestureCtx.lineWidth = 1.6;
      gestureCtx.beginPath();
      for (const [i, j] of HAND_CONNECTIONS) {
        gestureCtx.moveTo((1 - lm[i].x) * W, lm[i].y * H);
        gestureCtx.lineTo((1 - lm[j].x) * W, lm[j].y * H);
      }
      gestureCtx.stroke();

      for (let i = 0; i < 21; i++) {
        const isHeartTip = i === 4 || i === 8;
        const r = isHeartTip ? (isHeart ? 3.8 : 2.8) : 1.9;
        gestureCtx.fillStyle = isHeartTip && isHeart ? '#ff5c9c' : (h === 0 ? '#ffd68a' : '#7ae2ff');
        gestureCtx.beginPath();
        gestureCtx.arc((1 - lm[i].x) * W, lm[i].y * H, r, 0, Math.PI * 2);
        gestureCtx.fill();
      }
    }
  }

  let gestureActive = false;
  let gestureOpenedAt = 0;
  let gestureCtrl = null;
  let treeAimed = false;
  let treeNear = false;
  const fwShow = { on: false, next: 0 };
  const treeRaycaster = new THREE.Raycaster();
  const centerNDC = new THREE.Vector2(0, 0);
  const tmpToTree = new THREE.Vector3();
  const tmpCamFwd = new THREE.Vector3();

  const notifyTree = (msg) => {
    if (window.__merged?.toast) window.__merged.toast(msg);
  };
  const setGestureStatus = (kind, text) => {
    if (gpDot) gpDot.className = `gp-dot ${kind || ''}`;
    if (gpStatus) gpStatus.textContent = text;
  };
  const highlightGesture = (label) => {
    for (const r of gpGuideRows) r.classList.toggle('active', r.dataset.g === label);
  };
  const setCandidateUI = (label, charge = 0) => {
    const infoG = GESTURES[label] || GESTURES.NONE;
    if (gpLiveIco) gpLiveIco.textContent = infoG.icon || '✨';
    if (gpLiveName) {
      if (label === 'HEART' && charge > 0.1 && charge < 0.999) {
        gpLiveName.textContent = `🫶 感应比心 ${Math.round(charge * 100)}%`;
      } else {
        gpLiveName.textContent = infoG.name || '等待手势';
      }
    }
  };

  const nebulaMorphBarEl = document.getElementById('nebula-morph-bar');
  const nebulaShapeBtns = nebulaMorphBarEl ? [...nebulaMorphBarEl.querySelectorAll('.nmb-btn[data-shape]')] : [];
  const nebulaAutoCycleBtn = document.getElementById('nebula-autocycle-btn');
  const shyBannerEl = document.getElementById('shy-banner');
  let shyBannerTimer = 0;

  function showShyBanner(durationMs = 3600) {
    if (!shyBannerEl) return;
    shyBannerEl.classList.add('is-visible');
    shyBannerEl.setAttribute('aria-hidden', 'false');
    if (shyBannerTimer) clearTimeout(shyBannerTimer);
    shyBannerTimer = setTimeout(() => {
      shyBannerEl.classList.remove('is-visible');
      shyBannerEl.setAttribute('aria-hidden', 'true');
    }, durationMs);
  }

  function syncNebulaMorphUI() {
    const st = islandTree.getNebulaState();
    for (const btn of nebulaShapeBtns) {
      btn.classList.toggle('is-active', btn.dataset.shape === st.targetShape);
    }
    if (nebulaAutoCycleBtn) {
      nebulaAutoCycleBtn.classList.toggle('is-active', st.autoCycle);
      nebulaAutoCycleBtn.setAttribute('aria-pressed', String(st.autoCycle));
    }
  }

  const treeActions = {
    form() {
      islandTree.setFormTarget(1);
      highlightGesture('FIST');
      setCandidateUI('FIST');
      if (window.__story?.isEnabled?.()) window.__story.trigger('star_tree_gather', { keyPoint: 'star_tree', fallback: '✊ 聚拢成圣诞树' });
      else notifyTree('✊ 聚拢成圣诞树');
    },
    scatter() {
      islandTree.setFormTarget(0);
      highlightGesture('OPEN');
      setCandidateUI('OPEN');
      if (window.__story?.isEnabled?.()) window.__story.trigger('star_tree_scatter', { keyPoint: 'star_tree', fallback: '🖐️ 散开星云 · 鸟群环绕' });
      else notifyTree('🖐️ 散开星云 · 鸟群环绕');
      syncNebulaMorphUI();
    },
    toggleForm() {
      if (islandTree.formTarget > 0.5) treeActions.scatter();
      else treeActions.form();
    },
    setShape(shapeId, opts = {}) {
      const info = islandTree.setNebulaShape(shapeId, { autoScatter: true, ...opts });
      syncNebulaMorphUI();
      if (shapeId === 'shy') {
        highlightGesture('HEART');
        setCandidateUI('HEART');
        showShyBanner();
      } else if (!opts.silent) {
        if (window.__story?.isEnabled?.()) window.__story.trigger('star_tree_morph', { keyPoint: 'star_tree', fallback: `${info.icon} 星云形态：${info.label}` });
        else notifyTree(`${info.icon} 星云形态：${info.label}`);
      }
      return info;
    },
    cycleShape() {
      const info = islandTree.cycleNebulaShape();
      highlightGesture('MORPH');
      setCandidateUI('MORPH');
      syncNebulaMorphUI();
      if (info.id === 'shy') showShyBanner();
      else if (window.__story?.isEnabled?.()) window.__story.trigger('star_tree_morph', { keyPoint: 'star_tree', fallback: `${info.icon} 星云形态：${info.label}` });
      else notifyTree(`${info.icon} 星云形态：${info.label}`);
      return info;
    },
    heartShy(opts = {}) {
      const info = islandTree.triggerHeartShy(opts);
      highlightGesture('HEART');
      setCandidateUI('HEART', 1);
      syncNebulaMorphUI();
      if (!opts.silent) {
        playHeartChord();
        triggerHeartFlashGlow();
      }
      showShyBanner(opts.instant ? 8000 : 4200);
      return info;
    },
    nextTheme(instant = false) {
      const th = islandTree.nextTheme(instant);
      if (gpTheme) gpTheme.textContent = th.name;
      highlightGesture('ONE');
      setCandidateUI('ONE');
      notifyTree(`🎄 配色主题：${th.name}`);
      return th;
    },
    setTheme(idx, instant = false) {
      const th = islandTree.setThemeByIndex(idx, instant);
      if (gpTheme) gpTheme.textContent = th.name;
      return th;
    },
    toggleSnow() {
      const next = window.__merged?.toggleSnowForGesture?.() || 'heavy';
      highlightGesture('TWO');
      setCandidateUI('TWO');
      notifyTree(next === 'stopped' ? '❄️ 降雪已暂停' : '❄️ 漫天大雪开启');
      return next;
    },
    toggleFireworks() {
      fwShow.on = !fwShow.on;
      highlightGesture('THREE');
      setCandidateUI('THREE');
      if (fwShow.on) {
        islandFireworks.launch(3);
        fwShow.next = 2.4 + Math.random() * 1.4;
        notifyTree('🎆 烟花表演开始');
      } else {
        notifyTree('🎆 烟花表演结束');
      }
      return fwShow.on;
    },
  };

  function handleTreeGesture(label) {
    highlightGesture(label);
    setCandidateUI(label);
    switch (label) {
      case 'FIST': treeActions.form(); break;
      case 'OPEN': treeActions.scatter(); break;
      case 'MORPH': treeActions.cycleShape(); break;
      case 'HEART': treeActions.heartShy(); break;
      case 'ONE': treeActions.nextTheme(); break;
      case 'TWO': treeActions.toggleSnow(); break;
      case 'THREE': treeActions.toggleFireworks(); break;
      case 'RAISE_BOTH':
        triggerMeteorShower(5);
        auroraPulseBoost = Math.max(auroraPulseBoost, 1.35);
        notifyTree('🙌 双手托举感应！极光潮汐骤亮，5 颗许愿流星划过初雪夜空 ✨');
        break;
      case 'WAVE':
        teddyNpc.triggerWaveGreeting?.();
        notifyTree('👋 河心岛的泰迪熊看到了你的挥手，正开心举起铜提灯向你致意！');
        break;
      default: break;
    }
  }

  for (const btn of nebulaShapeBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      treeActions.setShape(btn.dataset.shape);
    });
  }
  nebulaAutoCycleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = islandTree.setNebulaAutoCycle(!islandTree.getNebulaState().autoCycle);
    if (next && islandTree.formTarget > 0.35) islandTree.setFormTarget(0);
    syncNebulaMorphUI();
    notifyTree(next ? '🔁 已开启星云 7 态自动轮播' : '已关闭星云形态自动轮播');
  });
  syncNebulaMorphUI();

  const handState = { present: false, x: 0.5, grabbing: false, smoothX: 0.5 };
  function handleTreeHand(h) {
    handState.present = !!h.present;
    if (h.present) {
      handState.smoothX += (h.x - handState.smoothX) * 0.35;
      handState.x = handState.smoothX;
    } else {
      handState.smoothX = 0.5;
      handState.grabbing = false;
    }
    const off = h.present ? (handState.x - 0.5) : 0;
    const absOff = Math.abs(off);
    // 迟滞死区（进入 0.085 / 退出 0.055），消除手微晃导致星云树反复抽动旋转
    if (!handState.grabbing && absOff > 0.085) handState.grabbing = true;
    else if (handState.grabbing && absOff < 0.055) handState.grabbing = false;
    if (h.present && handState.grabbing) {
      const boost = 1.45 + Math.min(2.4, (absOff - 0.05) * 4.8);
      islandTree.setSpinTarget(Math.sign(off), boost);
      highlightGesture('GRAB');
      setCandidateUI('GRAB');
    } else {
      islandTree.resetSpin();
      highlightGesture(h.stable || 'NONE');
    }
  }

  function ensureGestureController() {
    if (!gestureCtrl) {
      gestureCtrl = new GestureController({
        video: gestureVideo,
        onStatus: setGestureStatus,
        onGesture: handleTreeGesture,
        onCandidate: (cand, _st, charge) => setCandidateUI(cand, charge || 0),
        onHand: handleTreeHand,
        onHeartCharge: updateHeartChargeHUD,
        onLandmarks: drawHandSkeletonOverlay,
      });
    }
    return gestureCtrl;
  }

  function toggleGestureMode(forceState, { manual = false } = {}) {
    const targetOn = typeof forceState === 'boolean' ? forceState : !gestureActive;
    if (targetOn === gestureActive) return gestureActive;
    // 仅手机端启用 1200ms 防误关与退出全屏放行相机权限；电脑端保持原版即开即关
    if (isMobileMode && !targetOn && !manual && (performance.now() - gestureOpenedAt) < 1200) {
      return gestureActive;
    }
    gestureActive = targetOn;
    if (isMobileMode && gestureActive) {
      gestureOpenedAt = performance.now();
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        try {
          if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } catch (_) {}
      }
      if (gpPanel && gpPanel.parentElement !== document.body) {
        document.body.appendChild(gpPanel);
      }
    }
    if (gpPanel) {
      gpPanel.classList.toggle('is-visible', gestureActive);
      gpPanel.setAttribute('aria-hidden', String(!gestureActive));
    }
    if (gestureActive) {
      ensureGestureController().start();
      notifyTree('🖐️ 正在开启圣诞树手势互动');
    } else {
      if (gestureCtrl) gestureCtrl.stop();
      islandTree.resetSpin();
      gpPanel?.classList.remove('is-guide-open');
      notifyTree('已关闭圣诞树手势互动');
    }
    return gestureActive;
  }
  document.getElementById('gp-guide-toggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const opened = gpPanel?.classList.toggle('is-guide-open');
    e.currentTarget?.setAttribute('aria-expanded', String(!!opened));
    if (e.currentTarget) e.currentTarget.textContent = opened ? '收起' : '指南';
  });
  document.getElementById('gp-close-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleGestureMode(false, { manual: true });
  });

  // ── 河心小岛边缘：3D 纸艺守林小熊 NPC「泰迪 (Teddy)」与多轮童话对话系统 ──
  const teddyAng = islandDeckInfo.entryAngle + 0.44;
  const teddyR = 5.45;
  const teddyPos = new THREE.Vector3(
    ISL.x + Math.cos(teddyAng) * teddyR,
    islandDeckInfo.deckY,
    ISL.z + Math.sin(teddyAng) * teddyR
  );
  await tick('正在邀请守林小熊泰迪就位…', 0.93);
  const teddyNpc = createTeddyNPC({
    scene,
    position: teddyPos,
    heroAssets,
    onTreeMention: () => {
      islandTree.nudgeSpin(0.65);
      notifyTree('✨ 魔法圣诞树回应了泰迪的呼唤！');
    },
    onToast: notifyTree,
  });
  outdoorNodes.push(teddyNpc.root);
  // 为 3D 泰迪熊全部标准/物理材质接入 3 级 CSM 级联阴影
  teddyNpc.root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mt of mats) {
      if (mt && (mt.isMeshStandardMaterial || mt.isMeshPhysicalMaterial)) {
        csm.setupMaterial(mt);
      }
    }
  });
  window.__teddyNpc = teddyNpc;
  window.__dbg = window.__dbg || {};
  window.__dbg.teddy = teddyNpc;

  // ── Phase 4：河心岛 8 部件 cannon-es 真实物理可推倒雪人（撞击碎雪摊一地 + 一键复原）──
  const smAnchor = islandDeckInfo.snowmanAnchor || { x: ISL.x + 4.35, z: ISL.z + 3.65, yaw: 0 };
  const islandSnowman = createInteractiveSnowman({
    scene,
    position: { x: smAnchor.x, z: smAnchor.z },
    yaw: smAnchor.yaw,
    deckY: islandDeckInfo.deckY,
    islandCenter: ISL,
    deckR: islandDeckInfo.deckR,
    planterR: islandDeckInfo.planterR,
    entryAngle: islandDeckInfo.entryAngle,
    heroAssets,
    csm,
    onToast: notifyTree,
  });
  outdoorNodes.push(islandSnowman.root);
  window.__snowman = islandSnowman;
  markStage('teddyAndSnowman');

  // 《书里的人》延迟加载 3D 剧情世界（纸边、莉娜 16 骨五档老化手、年份老化联动、书外房间尾声）
  const story3D = createStory3DWorld({
    scene,
    camera,
    renderer,
    bridgeMidPos,
    bridgeStart: bridgeStartWorld,
    bridgeEnd: bridgeEndWorld,
    islandPos: ISL,
    islandDeckY: islandDeckInfo.deckY,
    cabin,
    cabinDoorWorld: cabin.doorWorld(),
    teddyNpc,
    islandSnowman,
    islandTree,
    onSkyAssistPitch: ({ active = false, deltaDeg = 8 } = {}) => {
      if (!active) {
        r17SkyPitchAssist.active = false;
        return;
      }
      const addRad = THREE.MathUtils.degToRad(Number(deltaDeg) || 8);
      r17SkyPitchAssist.goalPitch = clamp(Math.max(targetPitch, Math.min(0.42, targetPitch + addRad)), -1.2, 0.52);
      r17SkyPitchAssist.active = true;
    },
    onSnowScale: (s) => snowValley.setExternalSnowScale?.(s),
    lowSpec: initialResolvedTier === 'performance',
    storyEngine,
  });
  window.__story3D = story3D;
  window.__story3d = story3D;
  markStage('story3D');

  // 五阶段渐进故事 BGM + 拟真环境音效（零体积 WebAudio + 三轨滑块联动）
  const ambientAudio = createAmbientBgmAudio({ storyEngine });
  {
    const bindAudioSlider = (inputId, valId, channel) => {
      const el = document.getElementById(inputId);
      const valEl = document.getElementById(valId);
      const initPct = Math.round((ambientAudio.getMix()[channel] ?? 0.75) * 100);
      if (el) el.value = String(initPct);
      if (valEl) valEl.textContent = `${initPct}%`;
      el?.addEventListener('input', (e) => {
        e.stopPropagation();
        ambientAudio.unlock();
        const pct = clamp(Number(e.target.value) || 0, 0, 100);
        ambientAudio.setChannel(channel, pct / 100);
        if (valEl) valEl.textContent = `${Math.round(pct)}%`;
      });
    };
    bindAudioSlider('fsv-vol-master', 'fsv-vol-master-val', 'master');
    bindAudioSlider('fsv-vol-music', 'fsv-vol-music-val', 'music');
    bindAudioSlider('fsv-vol-sfx', 'fsv-vol-sfx-val', 'sfx');

    // 常驻静音开关（顶栏 + 手机右上角 >=44px 热区 + 记住用户选择）
    const muteBtn = document.getElementById('hud-mute-toggle');
    const syncMuteBtnUI = (isMuted) => {
      if (muteBtn) {
        muteBtn.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
        muteBtn.classList.toggle('is-muted', !!isMuted);
        muteBtn.title = isMuted ? '取消静音（恢复音乐与环境声）' : '静音（记住选择）';
        const lbl = muteBtn.querySelector('.mute-label');
        if (lbl) lbl.textContent = isMuted ? '已静音' : '声音';
      }
      window.__mobileControls?.setMuteUI?.(!!isMuted);
    };
    const handleToggleMute = () => {
      const nextMuted = ambientAudio.toggleMute();
      syncMuteBtnUI(nextMuted);
      if (!nextMuted && !window.FirstSnowLoader?.isVisible?.()) {
        ambientAudio.onEnterValley();
      }
      window.__merged?.toast?.(nextMuted ? '已静音（可在右上角随时恢复声音）' : '已恢复声音与山谷配乐');
      return nextMuted;
    };
    syncMuteBtnUI(ambientAudio.isMuted());
    muteBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      handleToggleMute();
    });
    window.addEventListener('fsv:audio-mute-change', (ev) => syncMuteBtnUI(!!ev?.detail?.muted));

    // 合书结局配乐切换试听（You and Me 完整版 vs 坂本龙一 Lawrence 完整版）
    const endingBgmBtn = document.getElementById('hud-ending-bgm-btn');
    const syncEndingBgmUI = () => {
      if (!endingBgmBtn) return;
      const pref = ambientAudio.getEndingBgmPreference?.() || 'you_and_me';
      endingBgmBtn.textContent = pref === 'lawrence'
        ? '合书曲：劳伦斯完整版 → 切 You and Me'
        : '合书曲：You and Me 完整版 → 切劳伦斯';
    };
    syncEndingBgmUI();
    endingBgmBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = ambientAudio.getEndingBgmPreference?.() || 'you_and_me';
      const next = ambientAudio.setEndingBgmPreference(cur === 'lawrence' ? 'you_and_me' : 'lawrence');
      syncEndingBgmUI();
      window.__merged?.toast?.(
        next === 'lawrence'
          ? '合书结局配乐已切换为：坂本龙一《Merry Christmas Mr. Lawrence》完整版'
          : '合书结局配乐已切换为：小濑村晶《You and Me》完整版'
      );
    });

    // Round 19：手动切歌（5 首探索/完整钢琴 + 4 张木屋黑胶）与三态循环模式 UI 同步
    const bgmTitleEl = document.getElementById('hud-bgm-title');
    const bgmPrevBtn = document.getElementById('hud-bgm-prev');
    const bgmNextBtn = document.getElementById('hud-bgm-next');
    const bgmLoopBtn = document.getElementById('hud-bgm-loop');
    const syncBgmPlayerUI = (detail = null) => {
      const info = detail || ambientAudio.getCurrentTrackInfo?.() || {};
      const lMode = detail?.loopMode || ambientAudio.getLoopMode?.() || 'list';
      const lLabel = detail?.loopLabel || ambientAudio.getLoopLabel?.() || '列表循环';
      const fullTitle = info.title || '小濑村晶 · You and Me';
      const shortTitle = info.shortTitle || fullTitle;
      if (bgmTitleEl) {
        bgmTitleEl.textContent = fullTitle;
        bgmTitleEl.title = `${fullTitle}（[ / ] 切歌 · L 切循环）`;
      }
      if (bgmLoopBtn) {
        const icon = lMode === 'single' ? '🔂' : (lMode === 'narrative' ? '🌬️' : '🔁');
        bgmLoopBtn.textContent = `${icon} ${lLabel}`;
        bgmLoopBtn.classList.toggle('is-single', lMode === 'single');
      }
      window.__mobileControls?.setMusicUI?.({
        title: fullTitle,
        shortTitle,
        loopMode: lMode,
        loopLabel: lLabel,
      });
    };
    syncBgmPlayerUI();
    window.addEventListener('fsv:audio-track-change', (ev) => syncBgmPlayerUI(ev?.detail || null));
    const handlePrevTrack = () => {
      const item = ambientAudio.prevTrack?.();
      syncBgmPlayerUI();
      if (item) window.__merged?.toast?.(`🎵 切歌：${item.title}`);
    };
    const handleNextTrack = () => {
      const item = ambientAudio.nextTrack?.();
      syncBgmPlayerUI();
      if (item) window.__merged?.toast?.(`🎵 切歌：${item.title}`);
    };
    const handleCycleLoop = () => {
      const nextMode = ambientAudio.cycleLoopMode?.() || 'list';
      const lLabel = ambientAudio.getLoopLabel?.() || '列表循环';
      syncBgmPlayerUI();
      const desc = nextMode === 'single'
        ? '单曲循环（锁定当前曲目无缝重播）'
        : (nextMode === 'narrative' ? '原版留白（按年份轮换并保留 20-40 秒风雪空档）' : '列表循环（9 首探索钢琴与黑胶顺序连播）');
      window.__merged?.toast?.(`🔁 播放模式：${lLabel} · ${desc}`);
    };
    bgmPrevBtn?.addEventListener('click', (e) => { e.stopPropagation(); handlePrevTrack(); });
    bgmNextBtn?.addEventListener('click', (e) => { e.stopPropagation(); handleNextTrack(); });
    bgmLoopBtn?.addEventListener('click', (e) => { e.stopPropagation(); handleCycleLoop(); });
    window.__fsvBgmActions = {
      prev: handlePrevTrack,
      next: handleNextTrack,
      cycleLoop: handleCycleLoop,
      toggleMute: handleToggleMute,
      isMuted: () => !!ambientAudio.isMuted(),
      syncUI: syncBgmPlayerUI,
    };
  }
  storyEngine.setHooks({
    onYearChanged: (year, _cfg, meta = {}) => {
      const prevYear = Number(meta?.prevYear) || Math.max(1, year - 1);
      story3D.applyYearAging(year);
      applyVegetationYear(year);
      ambientAudio.onYearAdvanced?.(year);
      snowValley.setNarrativeState?.({ year });
      if (year >= 2 && year <= 5) {
        // Round 17 动作 1：32x18 天空纸艺真翻卷 + 四拍神之手演出
        // C1 修复：严禁在翻页尚未收手前抢跑切入无限期 finale_hover（原 1.6s 定时器会打断第 4->5 年 10s 翻页、令全屏纸页复现并锁死手部抽搐）
        story3D.playR17TurnYear({
          fromYear: prevYear,
          toYear: year,
        });
      }
    },
    onR17TurnYear: (opts) => story3D.playR17TurnYear(opts),
    onR17StraightenTree: (opts) => story3D.playR17StraightenTree(opts),
    onR17RefuseCloseSky: (opts) => story3D.playR17RefuseCloseSky(opts),
    onR17ReconcilePeek: () => story3D.playR17ReconcilePeek(),
    onR17Finale: (opts) => story3D.playR17Finale(opts),
    onR17TapPaper: () => story3D.playR17TapPaper(),
    onTruthVisuals: () => {
      story3D.triggerTruthVisuals();
      snowValley.setNarrativeState?.({ truthRevealed: true });
    },
    onTruthSilence: () => ambientAudio.playLedgerCue?.('page4_truth_silence'),
    onEndingAudio: (kind, opts) => ambientAudio.playEndingCue?.(kind, opts),
    onBridgeFailVisual: (kind) => story3D.triggerBridgeEdgeFeedback(kind),
    onRidgeCrease: (sec) => story3D.revealRidgeCrease(sec),
    onEliasHandFlash: (sec) => story3D.flashEliasHand(sec),
    onLinaHandCue: (act, sec, opts) => story3D.playLinaHandCue(act, sec, opts),
    onOuterRoomEpilogue: (opts) => story3D.openOuterRoomEpilogue(opts),
    onOuterLifeCue: (kind) => ambientAudio.playOuterLifeCue?.(kind),
    onAudioRefusal: (active) => ambientAudio.setRefusalMute?.(active),
  });

  // ── Phase 4：木桥岸头 → 木屋门廊林间蜿蜒雪径小路（粗凿青石踏步石 + 指路牌风铃 + 4 盏暖光柱灯）──
  const cabinTrail = buildBridgeToCabinPath({
    scene,
    bridgeStart: bridgeStartWorld,
    cabinRootPos: cabin.root.position,
    cabinDoorWorld: cabin.doorWorld(),
    sampleGround: (x, z) => fine.sample(x, z),
    pbrSuite,
    csm,
    volumetricPass,
    heroAssets,
  });
  outdoorNodes.push(cabinTrail.root);
  window.__cabinTrail = cabinTrail;

  // ── 新玩法二：圣诞河岸许愿灯台 & 漂浮圣诞许愿河灯 (`wishing_stand.glb` + `wishing_lantern.glb`) ──
  const wishingLanterns = createWishingLanternSystem({
    scene,
    camera,
    heroAssets,
    csm,
    volumetricPass,
    bridgeStart: bridgeStartWorld,
    bridgeEnd: bridgeEndWorld,
    islandCenter: ISL,
    islandDeckInfo,
    meanderC,
    sampleGround: (x, z) => fine.sample(x, z),
    waterY: WATER_Y,
    onToast: notifyTree,
  });
  outdoorNodes.push(wishingLanterns.root);
  window.__wishingLanterns = wishingLanterns;

  // ── 新玩法一：搓雪球投掷交互 & 北欧橡木雪球补给站 (`snowball_station.glb`) ──
  const snowballGame = createSnowballGame({
    scene,
    camera,
    heroAssets,
    csm,
    volumetricPass,
    islandCenter: ISL,
    islandDeckInfo,
    bridgeStart: bridgeStartWorld,
    bridgeEnd: bridgeEndWorld,
    sampleGround: (x, z) => fine.sample(x, z),
    bridgeSurfaceQuery,
    islandDeckQuery,
    waterY: WATER_Y,
    islandSnowman,
    teddyNpc,
    islandTree,
    cabin,
    onWaterSplash: (pos, power) => wishingLanterns.nudgeBySplash(pos, 7.8, 0.8 + power * 0.55),
    onToast: notifyTree,
  });
  outdoorNodes.push(snowballGame.root);
  window.__snowballGame = snowballGame;

  // ── 候选 B：河心岛 3A 北欧圣诞许愿邮筒 & 圣诞明信片工作室 (`christmas_postbox.glb`) ──
  const pbAnc = islandDeckInfo.postboxAnchor || { x: ISL.x + 1.75, z: ISL.z + 5.2, yaw: Math.PI };
  let polaroidCamera = null;
  const christmasPostbox = createChristmasPostbox({
    scene,
    renderer,
    composer,
    heroAssets,
    csm,
    volumetricPass,
    position: { x: pbAnc.x, y: islandDeckInfo.deckY, z: pbAnc.z },
    yaw: pbAnc.yaw,
    getPolaroidPhotos: () => polaroidCamera?.getSavedPhotos?.() || [],
    onOpenPolaroid: () => polaroidCamera?.open?.(),
    onToast: notifyTree,
  });
  outdoorNodes.push(christmasPostbox.root);
  window.__christmasPostbox = christmasPostbox;

  // ── 候选 C：河心岛 3A 北欧冬日圣诞烟花发射站 (`firework_launcher.glb`) ──
  const fwAnc = islandDeckInfo.fireworkAnchor || { x: ISL.x + 4.95, z: ISL.z - 1.15, yaw: 1.4 };
  const fireworkStation = createFireworkStation({
    scene,
    heroAssets,
    csm,
    volumetricPass,
    islandFireworks,
    position: { x: fwAnc.x, y: islandDeckInfo.deckY, z: fwAnc.z },
    yaw: fwAnc.yaw,
    onToast: notifyTree,
  });
  outdoorNodes.push(fireworkStation.root);
  window.__fireworkStation = fireworkStation;

  // ── 室外雪地露营篝火与烤棉花糖（Round 58: 位于林间雪径中段开阔雪地，避让雪径路灯与麻绳护桩，自动贴地）──
  const cfPt = cabinTrail.curve.getPointAt(0.42);
  const cfTan = cabinTrail.curve.getTangentAt(0.42).setY(0).normalize();
  const cfRight = new THREE.Vector3(-cfTan.z, 0, cfTan.x);
  const cfX = cfPt.x + cfRight.x * 3.85;
  const cfZ = cfPt.z + cfRight.z * 3.85;
  const cfY = fine.sample(cfX, cfZ);
  const snowCampfire = createSnowCampfire({
    scene,
    heroAssets,
    csm,
    volumetricPass,
    position: { x: cfX, y: cfY, z: cfZ },
    onToast: notifyTree,
  });
  outdoorNodes.push(snowCampfire.root);
  window.__campfire = snowCampfire;

  // ── 室内外通用：胶片拍立得自由构图相机模式（按 K 开启，自动暂存并一键挂树 / 钉墙 / 邮筒寄明信片）──
  polaroidCamera = createPolaroidCamera({
    renderer,
    composer,
    onHangToTree: async (dataUrl, name) => {
      await islandTree.addPhotoFromDataUrl(dataUrl, name, true);
      syncPhotoUI();
      window.__story?.trigger?.('star_tree_upload', { keyPoint: 'star_tree' });
    },
    onPinToCabinWall: (dataUrl) => {
      cabin.ensureInterior?.();
      window.__christmas?.pinWallPolaroid?.(dataUrl);
    },
    onSendToPostbox: (dataUrl) => {
      christmasPostbox.openDialog({ photoDataUrl: dataUrl, source: 'polaroid' });
    },
    onToast: notifyTree,
  });
  window.__polaroidCamera = polaroidCamera;

  // 全室外 InstancedMesh 包围球安全护航（补齐未计算 boundingSphere 的踏步石/路灯/串灯/冰凌，根治转视角闪退掉建模）
  scene.traverse((o) => {
    if (o.isInstancedMesh) {
      try {
        if (!o.boundingBox) o.computeBoundingBox();
        if (!o.boundingSphere) o.computeBoundingSphere();
      } catch (_) {}
      if (!o.name || !o.name.startsWith('forest-chunk')) {
        o.frustumCulled = false;
      }
    }
  });

  // ── 跨场景彩蛋：5 颗高空流星雨 + 冰川空谷回声喊话（V 键）+ 午夜 00:00 初雪钟声 ──
  let auroraPulseBoost = 0;
  let echoCount = 0;
  let meteorTriggerCount = 0;
  let midnightChimeCount = 0;
  let lastClockT = snowValley.clockT;
  let lastMidnightAt = -999;

  const METEOR_MAX = 8;
  const meteorGroup = new THREE.Group();
  meteorGroup.name = 'aurora-meteor-shower';
  scene.add(meteorGroup);
  outdoorNodes.push(meteorGroup);
  const meteorMat = new THREE.MeshBasicMaterial({
    color: 0xd8f6ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const meteors = Array.from({ length: METEOR_MAX }, () => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 1.4, 28, 6), meteorMat.clone());
    mesh.visible = false;
    meteorGroup.add(mesh);
    return { active: false, mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, maxLife: 1.4 };
  });
  const _mUp = new THREE.Vector3(0, 1, 0);
  const _mDir = new THREE.Vector3();

  function triggerMeteorShower(count = 5) {
    meteorTriggerCount += 1;
    let spawned = 0;
    for (let i = 0; i < METEOR_MAX && spawned < count; i++) {
      const m = meteors[i];
      m.active = true;
      m.life = -spawned * 0.24;
      m.maxLife = 1.35 + Math.random() * 0.45;
      m.pos.set(
        ISL.x + (Math.random() - 0.5) * 260,
        145 + Math.random() * 65,
        ISL.z - 180 - Math.random() * 140,
      );
      m.vel.set(78 + Math.random() * 42, -48 - Math.random() * 18, 22 + Math.random() * 18);
      _mDir.copy(m.vel).normalize();
      m.mesh.quaternion.setFromUnitVectors(_mUp, _mDir);
      m.mesh.visible = false;
      spawned++;
    }
    return spawned;
  }

  // ── 第三刀（3A 前向渲染点光源池）：将室外全部动态/静态 PointLight 统一池化为固定 4 盏物理槽位 ──
  // 彻底砍掉全部 PBR 材质片元着色器里 ~30 次点光源循环（NUM_POINT_LIGHTS 恒定 = 4，0 次 WebGLProgram 重编译！）
  const OUTDOOR_LIGHT_POOL_SIZE = 4;
  function createOutdoorLightPool() {
    const virtualLights = [];
    const indoorRoot = window.__christmas?.root || null;
    const isUnderIndoor = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur === indoorRoot || cur === cabin.interior || cur.name === 'ChristmasInterior') return true;
        cur = cur.parent;
      }
      return false;
    };
    const toCollect = [];
    scene.traverse((obj) => {
      if (obj.isPointLight && obj.parent && !isUnderIndoor(obj)) {
        toCollect.push(obj);
      }
    });
    scene.updateMatrixWorld(true);
    for (const pl of toCollect) {
      const parent = pl.parent;
      const worldPos = new THREE.Vector3();
      pl.getWorldPosition(worldPos);
      parent.remove(pl); // 从场景图摘除，保留原对象引用供各子模块继续读写 position/intensity/color/visible
      virtualLights.push({
        light: pl,
        parent,
        worldPos,
        score: 0,
        assignedSlot: -1,
      });
    }

    const poolGroup = new THREE.Group();
    poolGroup.name = 'outdoor-pointlight-pool';
    const slots = [];
    for (let i = 0; i < OUTDOOR_LIGHT_POOL_SIZE; i++) {
      const pl = new THREE.PointLight(0xffb060, 0, 18, 1.5);
      pl.name = `outdoor-pool-slot-${i}`;
      pl.castShadow = false;
      poolGroup.add(pl);
      slots.push({ light: pl, owner: null, fade: 0 });
    }
    scene.add(poolGroup);
    outdoorNodes.push(poolGroup);

    const _toL = new THREE.Vector3();
    const _candidates = [];
    let lastActiveCount = 0;

    function isParentChainVisible(parent) {
      let cur = parent;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    }

    function update(focusPos, viewDir, dt = 0.016) {
      if (!poolGroup.visible) return;
      _candidates.length = 0;
      for (let i = 0; i < virtualLights.length; i++) {
        const vl = virtualLights[i];
        const src = vl.light;
        if (!src.visible || src.intensity <= 0.01 || !isParentChainVisible(vl.parent)) {
          vl.score = 0;
          continue;
        }
        vl.worldPos.copy(src.position).applyMatrix4(vl.parent.matrixWorld);
        _toL.subVectors(vl.worldPos, focusPos);
        const distSq = _toL.lengthSq();
        const dist = Math.sqrt(distSq);
        const effR = Math.max(src.distance || 14, 6);
        // 超出有效照距 + 35m 的远灯直接忽略（仍保留其自发光灯罩与体积光锥）
        if (dist > effR + 42) {
          vl.score = 0;
          continue;
        }
        let viewBias = 1.0;
        if (viewDir && dist > 1.0) {
          const dot = (_toL.x * viewDir.x + _toL.y * viewDir.y + _toL.z * viewDir.z) / dist;
          viewBias = dot > 0.05 ? 1.28 : 0.84;
        }
        const normD = dist / effR;
        let score = (src.intensity * viewBias) / (1.0 + normD * normD * 3.2 + dist * 0.08);
        if (vl.assignedSlot >= 0) score *= 1.14; // 滞回加权防等距边界来回跳变
        vl.score = score;
        _candidates.push(vl);
      }

      _candidates.sort((a, b) => b.score - a.score);
      const topN = Math.min(OUTDOOR_LIGHT_POOL_SIZE, _candidates.length);
      const chosenSet = new Set();
      for (let i = 0; i < topN; i++) chosenSet.add(_candidates[i]);

      // 先释放不再入选的旧槽位
      for (let s = 0; s < OUTDOOR_LIGHT_POOL_SIZE; s++) {
        const slot = slots[s];
        if (slot.owner && !chosenSet.has(slot.owner)) {
          slot.owner.assignedSlot = -1;
          slot.owner = null;
          slot.fade = 0;
        }
      }
      // 为新入选虚拟灯分配空闲槽位，已占用槽位的灯原地复用防闪烁
      for (let i = 0; i < topN; i++) {
        const vl = _candidates[i];
        if (vl.assignedSlot >= 0) continue;
        for (let s = 0; s < OUTDOOR_LIGHT_POOL_SIZE; s++) {
          if (!slots[s].owner) {
            slots[s].owner = vl;
            slots[s].fade = dt >= 0.5 ? 1.0 : 0.15;
            vl.assignedSlot = s;
            break;
          }
        }
      }

      const fadeStep = dt >= 0.5 ? 1.0 : Math.min(1.0, dt * 6.5);
      let active = 0;
      for (let s = 0; s < OUTDOOR_LIGHT_POOL_SIZE; s++) {
        const slot = slots[s];
        const pl = slot.light;
        if (slot.owner) {
          const src = slot.owner.light;
          slot.fade = Math.min(1.0, slot.fade + fadeStep);
          pl.position.copy(slot.owner.worldPos);
          pl.color.copy(src.color);
          pl.distance = src.distance;
          pl.decay = src.decay;
          pl.intensity = src.intensity * slot.fade;
          active++;
        } else {
          // 保持 visible=true 且 intensity=0，确保 NUM_POINT_LIGHTS 恒定为 4，绝不触发 Shader 重编译
          pl.intensity = 0;
        }
      }
      lastActiveCount = active;
    }

    return {
      group: poolGroup,
      update,
      getStats: () => ({
        pooledVirtualCount: virtualLights.length,
        physicalSlots: OUTDOOR_LIGHT_POOL_SIZE,
        activeSlots: lastActiveCount,
        scenePointLightsVisible: (() => {
          let c = 0;
          scene.traverse((o) => {
            if (!o.isPointLight) return;
            let v = true, cur = o;
            while (cur) { if (!cur.visible) { v = false; break; } cur = cur.parent; }
            if (v) c++;
          });
          return c;
        })(),
      }),
    };
  }
  const outdoorLightPool = createOutdoorLightPool();
  window.__dbg.outdoorLightPool = outdoorLightPool;
  markStage('trailGamesAndLightPool');

  function triggerEchoShout() {
    echoCount += 1;
    auroraPulseBoost = Math.max(auroraPulseBoost, 1.15);
    // WebAudio 冰川空谷延迟衰减回声合成
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        if (!window.__echoAudioCtx) window.__echoAudioCtx = new AC();
        const ctx = window.__echoAudioCtx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        if (ctx.state === 'running') {
          const now = ctx.currentTime;
          const echoes = [0, 0.42, 0.90, 1.45];
          echoes.forEach((delay, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            const amp = 0.085 * Math.pow(0.56, idx);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, now + delay);
            osc.frequency.exponentialRampToValueAtTime(392.0, now + delay + 0.34);
            g.gain.setValueAtTime(0.0005, now + delay);
            g.gain.linearRampToValueAtTime(amp, now + delay + 0.04);
            g.gain.exponentialRampToValueAtTime(0.0005, now + delay + 0.40);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(now + delay);
            osc.stop(now + delay + 0.42);
          });
        }
      }
    } catch (_) {}
    notifyTree(ridgeOrbit.active
      ? '📣 山脊呼喊在冰川雪谷间层层回荡，极光为你泛起一阵翠金波纹 ✨'
      : '📣 你的声音沿着冰川长河传向远方，极光微微亮起回应！');
    return echoCount;
  }

  function triggerMidnightEasterEgg() {
    midnightChimeCount += 1;
    auroraPulseBoost = Math.max(auroraPulseBoost, 1.45);
    window.__christmas?.triggerMidnightChime?.();
    islandFireworks?.launch?.(5, 'willow');
    triggerMeteorShower(5);
    notifyTree('🔔 午夜 00:00 初雪钟声敲响！全谷暖灯齐亮，河心圣诞树绽放金色礼花与流星雨 ✨');
    return midnightChimeCount;
  }

  // ── 本地导入照片挂上圣诞树 + 拍立得高清预览 + 室外左键点击相框/3D泰迪射线交互 ──
  const photoBarEl = document.getElementById('tree-photo-bar');
  const photoPrevBtn = document.getElementById('tree-photo-prev-btn');
  const photoPlayBtn = document.getElementById('tree-photo-play-btn');
  const photoNextBtn = document.getElementById('tree-photo-next-btn');
  const photoFocusCapsuleEl = document.getElementById('photo-focus-capsule');
  const photoUploadBtn = document.getElementById('tree-photo-upload-btn');
  const photoClearBtn = document.getElementById('tree-photo-clear-btn');
  const photoCountEl = document.getElementById('tree-photo-count');
  const photoInputEl = document.getElementById('tree-photo-input');
  const gpPhotoUploadBtn = document.getElementById('gp-photo-upload-btn');
  const gpPhotoClearBtn = document.getElementById('gp-photo-clear-btn');
  const photoPreviewModalEl = document.getElementById('photo-preview-modal');
  const photoPreviewImgEl = document.getElementById('photo-preview-img');
  const photoPreviewCapEl = document.getElementById('photo-preview-caption');
  const photoPreviewCloseEl = document.getElementById('photo-preview-close');
  let photoPreviewOpen = false;
  let hoveredPhotoObj = null;

  function syncPhotoUI() {
    const cnt = islandTree.getPhotos().length;
    const isNebula = islandTree.form < 0.42;
    const fs = islandTree.getFocusState();
    if (photoCountEl) photoCountEl.textContent = `已挂 ${cnt} 张`;
    if (photoClearBtn) photoClearBtn.style.display = cnt > 0 ? 'inline-block' : 'none';
    const showNav = cnt > 0 && isNebula;
    if (photoPrevBtn) photoPrevBtn.style.display = showNav ? 'inline-block' : 'none';
    if (photoPlayBtn) {
      photoPlayBtn.style.display = showNav ? 'inline-block' : 'none';
      photoPlayBtn.classList.toggle('is-active', fs.slideshow);
      photoPlayBtn.textContent = fs.slideshow ? '⏸ 暂停轮播' : '▶ 播放轮播';
    }
    if (photoNextBtn) photoNextBtn.style.display = showNav ? 'inline-block' : 'none';
    if (photoFocusCapsuleEl) {
      const capShow = fs.active && !snowValley.indoor && !ridgeOrbit.active && !photoPreviewOpen;
      photoFocusCapsuleEl.classList.toggle('is-visible', capShow);
      photoFocusCapsuleEl.setAttribute('aria-hidden', capShow ? 'false' : 'true');
      if (capShow) {
        photoFocusCapsuleEl.textContent = `✨ 纪念相册 · ${fs.index + 1} / ${fs.total}《${fs.name}》 · ← / → 切换 · Esc 放回星云`;
      }
    }
  }
  syncPhotoUI();

  function ensureNebulaForShowcase() {
    if (islandTree.formTarget > 0.35) {
      islandTree.setFormTarget(0);
    }
  }
  photoPrevBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    ensureNebulaForShowcase();
    islandTree.prevPhoto();
    syncPhotoUI();
  });
  photoNextBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    ensureNebulaForShowcase();
    islandTree.nextPhoto();
    syncPhotoUI();
  });
  photoPlayBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    ensureNebulaForShowcase();
    const on = islandTree.toggleSlideshow();
    syncPhotoUI();
    notifyTree(on ? '✨ 已开启星云纪念相册自动轮播' : '已暂停星云相册自动轮播');
  });

  function setPhotoPreviewOpen(open, photoObj = null) {
    photoPreviewOpen = !!open && !!photoObj;
    if (photoPreviewModalEl) {
      photoPreviewModalEl.classList.toggle('is-visible', photoPreviewOpen);
      photoPreviewModalEl.setAttribute('aria-hidden', photoPreviewOpen ? 'false' : 'true');
    }
    if (photoPreviewOpen && photoObj) {
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      if (photoPreviewImgEl) photoPreviewImgEl.src = photoObj.dataUrl;
      if (photoPreviewCapEl) photoPreviewCapEl.textContent = `✨ ${photoObj.name || '冬日记忆'}`;
    }
  }

  async function importPhotoFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && (!f.type || f.type.startsWith('image/')));
    if (!files.length) return 0;
    let added = 0;
    for (const file of files) {
      try {
        await islandTree.addPhotoFromFile(file);
        added++;
      } catch (err) {
        console.warn('[tree-photo] failed to load image:', err);
      }
    }
    syncPhotoUI();
    if (added > 0) {
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger('star_tree_upload', { keyPoint: 'star_tree', fallback: `📷 已将 ${added} 张照片装裱挂上河心圣诞树` });
      } else {
        notifyTree(`📷 已将 ${added} 张照片装裱挂上河心圣诞树（点击相框可放大，按 G 随星云悬浮）`);
      }
    }
    return added;
  }

  function triggerPhotoUpload() {
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
    if (photoInputEl) {
      photoInputEl.value = '';
      photoInputEl.click();
    }
  }

  photoUploadBtn?.addEventListener('click', (e) => { e.stopPropagation(); triggerPhotoUpload(); });
  gpPhotoUploadBtn?.addEventListener('click', (e) => { e.stopPropagation(); triggerPhotoUpload(); });
  const handleClearPhotos = (e) => {
    e?.stopPropagation?.();
    islandTree.clearPhotos();
    setPhotoPreviewOpen(false);
    syncPhotoUI();
    notifyTree('已清空圣诞树上的照片挂件');
  };
  photoClearBtn?.addEventListener('click', handleClearPhotos);
  gpPhotoClearBtn?.addEventListener('click', handleClearPhotos);
  photoInputEl?.addEventListener('change', (e) => { importPhotoFiles(e.target.files); });

  // ── 照片包：导出 / 导入（照片在 localStorage 里，换台电脑/发给别人需要随文件一起带走）──
  const photoExportBtn = document.getElementById('tree-photo-export-btn');
  const photoImportBtn = document.getElementById('tree-photo-import-btn');
  const photoPackInputEl = document.getElementById('tree-photo-pack-input');

  function downloadTextFile(filename, text) {
    try {
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
      return true;
    } catch (_) {
      return false;
    }
  }

  function exportTreePhotoPack() {
    const photos = islandTree.exportPhotos ? islandTree.exportPhotos() : [];
    if (!photos.length) {
      notifyTree('树上还没有照片可导出，先点「📷 上传照片 (P)」');
      return 0;
    }
    const pack = {
      format: 'snow-valley-tree-photos',
      version: 1,
      exportedAt: new Date().toISOString(),
      photos,
    };
    const ok = downloadTextFile('初雪山谷-圣诞树照片包.json', JSON.stringify(pack));
    if (ok) notifyTree(`📤 已导出 ${photos.length} 张照片的照片包：把它和 HTML 一起发给对方，对方打开后点「📥 导入照片包」即可看到`);
    return ok ? photos.length : 0;
  }

  async function importTreePhotoPackFile(file) {
    if (!file) return 0;
    let pack = null;
    try {
      pack = JSON.parse(await file.text());
    } catch (_) {
      notifyTree('❌ 照片包解析失败，请确认选的是导出的 .json 文件');
      return 0;
    }
    const added = islandTree.applyPhotoPack ? await islandTree.applyPhotoPack(pack, { replace: true }) : 0;
    syncPhotoUI();
    notifyTree(
      added > 0
        ? `📥 已导入 ${added} 张照片并挂上圣诞树（会记住，下次打开还在）`
        : '❌ 照片包里没有可用照片',
    );
    return added;
  }

  photoExportBtn?.addEventListener('click', (e) => { e.stopPropagation(); exportTreePhotoPack(); });
  photoImportBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
    if (photoPackInputEl) {
      photoPackInputEl.value = '';
      photoPackInputEl.click();
    }
  });
  photoPackInputEl?.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importTreePhotoPackFile(f);
  });

  // 自动化 / 内置分享版可用
  window.__treePhotos = {
    exportPack: exportTreePhotoPack,
    exportData: () => (islandTree.exportPhotos ? islandTree.exportPhotos() : []),
    importPack: importTreePhotoPackFile,
    count: () => (islandTree.getPhotos ? islandTree.getPhotos().length : 0),
  };
  photoPreviewCloseEl?.addEventListener('click', (e) => { e.stopPropagation(); setPhotoPreviewOpen(false); });
  photoPreviewModalEl?.addEventListener('click', (e) => { if (e.target === photoPreviewModalEl) setPhotoPreviewOpen(false); });

  // 键盘替代操控（G 聚散 / T 换配色 / Y 烟花 / P 上传照片 / 星云态 [ ] ← → 单张切换照片 / Esc 放回星云）
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && photoPreviewOpen) {
      e.preventDefault();
      e.stopPropagation();
      setPhotoPreviewOpen(false);
      return;
    }
    if (e.code === 'Escape' && gestureActive) {
      e.preventDefault();
      e.stopPropagation();
      toggleGestureMode(false);
      return;
    }
    if (e.code === 'Escape' && islandTree.getFocusState().active) {
      e.preventDefault();
      e.stopPropagation();
      islandTree.exitPhotoFocus();
      syncPhotoUI();
      notifyTree('已将照片轻轻放回星云轨道');
      return;
    }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (window.__isTypingTarget?.(e)) return;
    if (
      e.code === 'KeyK' &&
      !window.__wishDialogOpen &&
      !window.__postboxDialogOpen &&
      !window.__fireworkDialogOpen &&
      !window.__teddyDialogOpen &&
      !window.__bouquetModalOpen &&
      !window.__papercraftBookOpen &&
      !window.__ledgerBookOpen &&
      !window.__snowglobeModalOpen
    ) {
      e.preventDefault();
      e.stopPropagation();
      polaroidCamera.toggle();
      return;
    }
    if (snowValley.indoor || window.__teddyDialogOpen || window.__wishDialogOpen || window.__postboxDialogOpen || window.__fireworkDialogOpen || window.__polaroidDialogOpen || photoPreviewOpen) return;
    if (e.code === 'KeyV') {
      e.preventDefault();
      e.stopPropagation();
      triggerEchoShout();
      return;
    }
    if (e.code === 'KeyC' && islandSnowman.isNear()) {
      e.preventDefault();
      e.stopPropagation();
      islandSnowman.cycleOutfit();
      return;
    }
    const nearIsland = treeNear || Math.hypot(player.x - ISL.x, player.z - ISL.z) < 22;
    if (nearIsland && islandTree.form < 0.40 && islandTree.getPhotos().length > 0) {
      if (e.code === 'BracketLeft' || e.code === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        islandTree.prevPhoto();
        syncPhotoUI();
        return;
      }
      if (e.code === 'BracketRight' || e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        islandTree.nextPhoto();
        syncPhotoUI();
        return;
      }
    }
    if (e.code === 'KeyG') {
      treeActions.toggleForm();
    } else if (e.code === 'KeyM') {
      treeActions.cycleShape();
    } else if (e.code === 'KeyH') {
      treeActions.heartShy();
    } else if (e.code === 'KeyT') {
      treeActions.nextTheme();
    } else if (e.code === 'KeyY') {
      treeActions.toggleFireworks();
    } else if (e.code === 'KeyF' && !e.shiftKey && !ridgeOrbit.active) {
      e.preventDefault();
      e.stopPropagation();
      snowballGame.startCharge();
    } else if (e.code === 'KeyP' && !e.shiftKey) {
      // 室外靠近小岛圣诞树时按 P 直接弹出上传本地照片挂上圣诞树
      if (nearIsland) {
        e.preventDefault();
        e.stopPropagation();
        triggerPhotoUpload();
      }
    }
  }, true);
  addEventListener('keyup', (e) => {
    if (e.code === 'KeyF' && snowballGame.isCharging()) {
      e.preventDefault();
      e.stopPropagation();
      snowballGame.releaseCharge();
    }
  }, true);
  addEventListener('blur', () => snowballGame.cancelCharge());

  // 室外左键点击交互：点击圣诞树 3D 照片相框放大欣赏 / 点击 3D 憨豆泰迪开启对话
  const outdoorClickRay = new THREE.Raycaster();
  const outdoorClickNDC = new THREE.Vector2();
  let outdoorDownXY = null;
  window.addEventListener('pointerdown', (e) => {
    if (snowValley.indoor || ridgeOrbit.active || window.__teddyDialogOpen || window.__wishDialogOpen || window.__postboxDialogOpen || window.__fireworkDialogOpen || photoPreviewOpen || e.button !== 0) return;
    if (e.target?.closest?.('button, a, .control-dock, .topbar, .tree-photo-bar, .nebula-morph-bar, .gesture-panel, .teddy-dialog, .photo-preview-modal, #wishing-lantern-modal, #christmas-postbox-modal, #firework-station-modal, #mobile-hud, #campfire-roast-panel')) return;
    outdoorDownXY = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', (e) => {
    if (!outdoorDownXY || snowValley.indoor || ridgeOrbit.active || window.__teddyDialogOpen || window.__wishDialogOpen || window.__postboxDialogOpen || window.__fireworkDialogOpen || photoPreviewOpen || e.button !== 0) {
      outdoorDownXY = null;
      return;
    }
    const moved = Math.hypot(e.clientX - outdoorDownXY.x, e.clientY - outdoorDownXY.y);
    outdoorDownXY = null;
    if (!pointerLocked && moved > 12) return;
    if (pointerLocked) {
      outdoorClickNDC.set(0, 0);
    } else {
      outdoorClickNDC.set((e.clientX / (innerWidth || 1)) * 2 - 1, -(e.clientY / (innerHeight || 1)) * 2 + 1);
    }
    outdoorClickRay.setFromCamera(outdoorClickNDC, camera);
    // 1) 优先检测圣诞树上的 3D 照片相框（星云态首次点击飞到眼前聚焦，已聚焦再点击弹出高清大图）
    if (islandTree.photoHitMeshes.length > 0) {
      const pHits = outdoorClickRay.intersectObjects(islandTree.photoHitMeshes, false);
      if (pHits.length > 0 && pHits[0].distance < 26) {
        const pid = pHits[0].object.userData.photoId;
        const pObj = islandTree.getPhotoById(pid);
        if (pObj) {
          const fs = islandTree.getFocusState();
          if (islandTree.form < 0.40 && (!fs.active || fs.index !== pObj.index)) {
            islandTree.focusPhotoById(pid);
            syncPhotoUI();
          } else {
            setPhotoPreviewOpen(true, pObj);
          }
          return;
        }
      }
    }
    // 2) 检测河心小岛 3D 泰迪熊 NPC（距离 < 2.85m 左键点击直接交谈）
    const tHits = outdoorClickRay.intersectObject(teddyNpc.hitMesh, false);
    if (tHits.length > 0 && tHits[0].distance < 2.85) {
      teddyNpc.openDialog();
      return;
    }
    // 3) 检测河心岛 3A 湿雪结构物理雪人（距离 < 6.5m 左键点击按受击部位真实断裂倾倒或重堆）
    if (islandSnowman && islandSnowman.hitTargets.length > 0) {
      const sHits = outdoorClickRay.intersectObjects(islandSnowman.hitTargets, true);
      if (sHits.length > 0 && sHits[0].distance < 6.5) {
        islandSnowman.toggleInteract(player, sHits[0]);
        return;
      }
    }
    // 4) 检测北欧橡木雪球补给站（左键点击抓雪提示）
    if (snowballGame && snowballGame.stationHitMeshes.length > 0) {
      const bHits = outdoorClickRay.intersectObjects(snowballGame.stationHitMeshes, false);
      if (bHits.length > 0 && bHits[0].distance < 5.5) {
        snowballGame.interactStation();
        return;
      }
    }
    // 5) 检测河岸圣诞许愿灯台（左键点击打开圣诞放河灯许愿卡）
    if (wishingLanterns && wishingLanterns.standHitMesh) {
      const wHits = outdoorClickRay.intersectObject(wishingLanterns.standHitMesh, false);
      if (wHits.length > 0 && wHits[0].distance < 6.2) {
        wishingLanterns.openDialog();
        return;
      }
    }
    // 6) 检测河心岛圣诞许愿邮筒（左键点击打开圣诞明信片工作室）
    if (christmasPostbox && christmasPostbox.hitMesh) {
      const pbHits = outdoorClickRay.intersectObject(christmasPostbox.hitMesh, false);
      if (pbHits.length > 0 && pbHits[0].distance < 4.5) {
        christmasPostbox.openDialog();
        return;
      }
    }
    // 7) 检测河心岛圣诞烟花发射站（左键点击打开烟花点火面板）
    if (fireworkStation && fireworkStation.hitMesh) {
      const fwHits = outdoorClickRay.intersectObject(fireworkStation.hitMesh, false);
      if (fwHits.length > 0 && fwHits[0].distance < 5.0) {
        fireworkStation.openDialog();
        return;
      }
    }
    // 8) 检测雪地露营篝火（左键点击打开添柴/烤棉花糖浮层）
    if (snowCampfire && snowCampfire.hitMesh) {
      const cfHits = outdoorClickRay.intersectObject(snowCampfire.hitMesh, false);
      if (cfHits.length > 0 && cfHits[0].distance < 5.2) {
        snowCampfire.openPanel();
        return;
      }
    }
  });
  orbitEl.addEventListener('wheel', (e) => {
    if (ridgeOrbit.active || snowValley.indoor || !treeNear) return;
    islandTree.nudgeSpin(Math.sign(e.deltaY) * 0.28);
  }, { passive: true });

  let _lastIndoorTreeClean = false;
  let _lastPromptVisible = false;
  let _lastPromptText = '';
  let _lastShowPhotoBar = false;
  let _lastShowMorphBar = false;
  let _lastPhotoSig = '';
  function updateIslandTreeSystem(dt, t) {
    const isIn = snowValley.indoor;
    const scopeActive = !!(isIn && cabin.getTelescopeState?.()?.active);
    // 室内非望远镜态：首帧清理全部室外 HUD/状态后进入休眠，彻底节省 5.2 万粒子与室外 7 套互动模块的 CPU 负担
    if (isIn && !scopeActive) {
      U.uTreeGlow.value = 0;
      if (!_lastIndoorTreeClean) {
        _lastIndoorTreeClean = true;
        treeNear = false;
        treeAimed = false;
        hoveredPhotoObj = null;
        teddyNpc.update(dt, t, player, camera, { indoor: true, ridgeActive: false, dayFactor: 0 });
        islandSnowman.update(dt, t, player, false, true);
        snowballGame.update(dt, t, { playerPos: player, indoor: true, windStrength: 0 });
        wishingLanterns.update(dt, t, { playerPos: player, indoor: true, ridgeActive: false });
        christmasPostbox.update(dt, t, { playerPos: player, indoor: true, ridgeActive: false });
        fireworkStation.update(dt, t, { playerPos: player, indoor: true, ridgeActive: false });
        snowCampfire.update(dt, t, { playerPos: player, indoor: true, ridgeActive: false });
        if (photoBarEl) { photoBarEl.classList.remove('is-visible'); photoBarEl.setAttribute('aria-hidden', 'true'); }
        if (nebulaMorphBarEl) { nebulaMorphBarEl.classList.remove('is-visible'); nebulaMorphBarEl.setAttribute('aria-hidden', 'true'); }
        if (treePromptEl) treePromptEl.classList.remove('is-visible');
        _lastPromptVisible = false;
        _lastShowPhotoBar = false;
        _lastShowMorphBar = false;
        syncPhotoUI();
      }
      return;
    }
    _lastIndoorTreeClean = false;
    updateTreePxScale();
    // 获取当前昼夜光照系数（雪夜 0 → 正午 1）防正午爆白
    const dayF = clamp((U.uSunDir.value.y - 0.02) * 3.2, 0, 1);
    islandTree.update(dt, t, camera, dayF);

    if (fwShow.on && !isIn) {
      fwShow.next -= dt;
      if (fwShow.next <= 0) {
        islandFireworks.launch(Math.random() < 0.4 ? 2 : 1);
        fwShow.next = 1.6 + Math.random() * 2.4;
      }
    }
    islandFireworks.update(dt);

    // 同步树暖光晕与烟花闪光到《初雪山谷》地形/雪山着色器
    U.uTreeGlow.value = isIn ? 0 : islandTree.glowStrength;
    U.uTreeGlowColor.value.copy(islandTree.glowColor);
    U.uFireworkFlash.value.copy(islandFireworks.flash);

    // Round 46 P2: 室外远距河心模块智能降频（木屋门口/雪径远距时降低远景静止物理与微动画轮询，肉眼零差异省 CPU）
    const dIsl = Math.hypot(player.x - ISL.x, player.z - ISL.z);
    const farFromIsland = !isIn && !ridgeOrbit.active && dIsl > 55.0;
    const farStep4 = !farFromIsland || ((shotFrames & 3) === 0);
    const dtIsl = farFromIsland ? (dt * 4) : dt;

    // 更新河心小岛守林小熊泰迪 NPC（Billboard 面向、提灯暖光、头顶 <3.5m 气泡）
    if (farStep4 || teddyNpc.isDialogOpen?.()) {
      teddyNpc.update(farFromIsland ? dtIsl : dt, t, player, camera, {
        indoor: isIn,
        ridgeActive: ridgeOrbit.active,
        dayFactor: dayF,
      });
    }
    // 更新 Phase 4 物理雪人（远距 >48m 且静止站立时 8 帧轻巡检）+ 雪径风铃 + 雪球 + 河心 4 套互动装置
    const snowmanStandingFar = !isIn && dIsl > 48.0 && islandSnowman.getState?.()?.state === 'standing';
    if (!snowmanStandingFar || ((shotFrames & 7) === 0)) {
      islandSnowman.update(snowmanStandingFar ? (dt * 8) : dt, t, player, !!(keys.ShiftLeft || keys.ShiftRight), isIn);
    }
    cabinTrail.update(t, snowValley.weather?.wind ?? 1.0, player, isIn);
    snowballGame.update(dt, t, { playerPos: player, indoor: isIn, windStrength: snowValley.weather?.wind ?? 0.5 });
    if (farStep4) {
      wishingLanterns.update(dtIsl, t, { playerPos: player, indoor: isIn, ridgeActive: ridgeOrbit.active });
      christmasPostbox.update(dtIsl, t, { playerPos: player, indoor: isIn, ridgeActive: ridgeOrbit.active });
      fireworkStation.update(dtIsl, t, { playerPos: player, indoor: isIn, ridgeActive: ridgeOrbit.active });
      snowCampfire.update(dtIsl, t, { playerPos: player, indoor: isIn, ridgeActive: ridgeOrbit.active });
    }

    // 更新 5 颗高空许愿流星雨轨迹
    for (const m of meteors) {
      if (!m.active) continue;
      m.life += dt;
      if (m.life < 0) continue;
      if (m.life >= m.maxLife) {
        m.active = false;
        m.mesh.visible = false;
        continue;
      }
      m.mesh.visible = !isIn;
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      m.mesh.material.opacity = Math.sin((m.life / m.maxLife) * Math.PI) * 0.95;
    }

    // 靠近圣诞树 (< 10.5m) + 准星瞄准检测与 HUD 提示（靠近泰迪或正在交谈时让位给小熊气泡）
    if (isIn || ridgeOrbit.active || teddyNpc.isDialogOpen()) {
      treeNear = false;
      treeAimed = false;
    } else {
      const dTree = Math.hypot(player.x - ISL.x, player.z - ISL.z);
      treeNear = dTree < 10.5;
      if (treeNear && !teddyNpc.isNear()) {
        treeRaycaster.setFromCamera(centerNDC, camera);
        const hits = treeRaycaster.intersectObject(islandTree.hitMesh, false);
        if (hits.length > 0) {
          treeAimed = true;
        } else {
          camera.getWorldDirection(tmpCamFwd);
          tmpToTree.set(ISL.x - camera.position.x, islandDeckInfo.deckY + 3.6 - camera.position.y, ISL.z - camera.position.z).normalize();
          treeAimed = tmpCamFwd.dot(tmpToTree) > 0.78;
        }
      } else {
        treeAimed = false;
      }
    }
    // 悬停高亮圣诞树照片相框
    hoveredPhotoObj = null;
    if (!isIn && !ridgeOrbit.active && !photoPreviewOpen && !teddyNpc.isDialogOpen() && islandTree.photoHitMeshes.length > 0 && treeNear) {
      treeRaycaster.setFromCamera(centerNDC, camera);
      const ph = treeRaycaster.intersectObjects(islandTree.photoHitMeshes, false);
      if (ph.length > 0 && ph[0].distance < 20) {
        hoveredPhotoObj = islandTree.getPhotoById(ph[0].object.userData.photoId);
      }
    }
    islandTree.setHoveredPhoto(hoveredPhotoObj ? hoveredPhotoObj.id : null);

    // 靠近圣诞树时显示醒目的「上传照片 & 星云相册导航」工具条 + 星云 7 态形态胶囊栏（仅状态变化时操作 DOM）
    const showPhotoBar = !isIn && !ridgeOrbit.active && !teddyNpc.isDialogOpen() && !photoPreviewOpen && treeNear;
    if (photoBarEl && showPhotoBar !== _lastShowPhotoBar) {
      _lastShowPhotoBar = showPhotoBar;
      photoBarEl.classList.toggle('is-visible', showPhotoBar);
      photoBarEl.setAttribute('aria-hidden', showPhotoBar ? 'false' : 'true');
    }
    const showMorphBar = showPhotoBar && islandTree.form < 0.45 && !islandTree.getFocusState().active;
    if (nebulaMorphBarEl && showMorphBar !== _lastShowMorphBar) {
      _lastShowMorphBar = showMorphBar;
      nebulaMorphBarEl.classList.toggle('is-visible', showMorphBar);
      nebulaMorphBarEl.setAttribute('aria-hidden', showMorphBar ? 'false' : 'true');
    }
    const fsNow = islandTree.getFocusState();
    const nbNow = islandTree.getNebulaState();
    const photoSig = `${islandTree.getPhotos().length}|${islandTree.form < 0.42 ? 1 : 0}|${fsNow.active ? fsNow.index : -1}|${fsNow.slideshow ? 1 : 0}|${photoPreviewOpen ? 1 : 0}|${ridgeOrbit.active ? 1 : 0}|${nbNow.targetShape}|${nbNow.autoCycle ? 1 : 0}`;
    if (photoSig !== _lastPhotoSig) {
      _lastPhotoSig = photoSig;
      syncPhotoUI();
      syncNebulaMorphUI();
    }

    const anyOutdoorModal = teddyNpc.isDialogOpen() || wishingLanterns.isDialogOpen() || christmasPostbox.isDialogOpen() || fireworkStation.isDialogOpen();
    const snowmanNear = !isIn && !ridgeOrbit.active && !anyOutdoorModal && !teddyNpc.isNear() && islandSnowman.isNear();
    const postboxNear = !isIn && !ridgeOrbit.active && !anyOutdoorModal && !teddyNpc.isNear() && !snowmanNear && christmasPostbox.isNear();
    const fireworkNear = !isIn && !ridgeOrbit.active && !anyOutdoorModal && !teddyNpc.isNear() && !snowmanNear && !postboxNear && fireworkStation.isNear();
    const wishStandNear = !isIn && !ridgeOrbit.active && !anyOutdoorModal && !snowmanNear && !postboxNear && !fireworkNear && wishingLanterns.isNearStand();
    const campfireNear = !isIn && !ridgeOrbit.active && !anyOutdoorModal && !teddyNpc.isNear() && !snowmanNear && !postboxNear && !fireworkNear && !wishStandNear && snowCampfire.isNear();
    const stationNear = !isIn && !ridgeOrbit.active && !anyOutdoorModal && !teddyNpc.isNear() && !snowmanNear && !postboxNear && !fireworkNear && !wishStandNear && !campfireNear && !!snowballGame.getNearStation();
    const showPrompt = treeNear && treeAimed && !anyOutdoorModal;
    const nextPromptVis = snowmanNear || postboxNear || fireworkNear || wishStandNear || campfireNear || stationNear || showPrompt || !!hoveredPhotoObj;
    if (treePromptEl) {
      if (nextPromptVis !== _lastPromptVisible) {
        _lastPromptVisible = nextPromptVis;
        treePromptEl.classList.toggle('is-visible', nextPromptVis);
      }
      if (nextPromptVis) {
        let nextPromptTxt = '';
        if (hoveredPhotoObj) {
          nextPromptTxt = `左键 · 放大欣赏挂件照片《${hoveredPhotoObj.name}》`;
        } else if (snowmanNear) {
          const smSt = islandSnowman.getState().state;
          nextPromptTxt = smSt === 'collapsed'
            ? '按 E / 左键 · 重新堆好雪人并 DIY 换装'
            : (smSt === 'headless'
              ? '按 E · 重堆雪人并换装 · 左键再推可推倒残身'
              : '按 E / 左键 · 推倒雪人（击头可断颈） · 按 C 切换 4 套 DIY 造型');
        } else if (postboxNear) {
          nextPromptTxt = '📮 圣诞许愿邮筒 · 按 E / 左键抓拍雪谷风景制作圣诞明信片';
        } else if (fireworkNear) {
          nextPromptTxt = '🎆 圣诞烟花发射站 · 按 E / 左键装填礼花弹并点燃引信！🔥';
        } else if (wishStandNear) {
          nextPromptTxt = '🎄 圣诞河岸许愿灯台 · 按 E / 左键挑选 4 款圣诞河灯放流许愿 🔔';
        } else if (campfireNear) {
          nextPromptTxt = '🔥 雪地露营篝火 · 按 E / 左键添柴旺火并烤焦糖棉花糖 🍢';
        } else if (stationNear) {
          nextPromptTxt = '❄️ 雪球补给站 · 按住 F 蓄力搓雪球抛掷（可砸雪人、河面、圣诞树或木屋）';
        } else if (showPrompt) {
          nextPromptTxt = gestureActive
            ? '按 E 关闭手势互动 · 握拳聚树 / 张掌散开 / 双手托举流星雨 / 挥手泰迪回应'
            : '按 E 手势 · G 聚散 · T 配色 · P 挂照 · K 拍立得 · V 喊话回声 · F 抛雪球';
        }
        if (nextPromptTxt && nextPromptTxt !== _lastPromptText) {
          _lastPromptText = nextPromptTxt;
          treePromptEl.textContent = nextPromptTxt;
        }
      }
    }
    if (!isIn && crosshairEl && (pointerLocked || crosshairPreview || mobileControls?.enabled)) {
      crosshairEl.classList.toggle('is-hover', nextPromptVis);
    }
  }

  window.__islandTree = {
    tree: islandTree,
    fireworks: islandFireworks,
    themes: ISLAND_THEMES,
    actions: treeActions,
    onGesture: handleTreeGesture,
    onHand: handleTreeHand,
    toggleGesture: toggleGestureMode,
    importPhotoFiles,
    addPhotoDataUrl: async (url, name) => {
      const r = await islandTree.addPhotoFromDataUrl(url, name, true);
      syncPhotoUI();
      return r;
    },
    clearPhotos: () => handleClearPhotos(),
    focusPhoto: (idx = 0) => { const r = islandTree.focusPhoto(idx); syncPhotoUI(); return r; },
    nextPhoto: () => { const r = islandTree.nextPhoto(); syncPhotoUI(); return r; },
    prevPhoto: () => { const r = islandTree.prevPhoto(); syncPhotoUI(); return r; },
    exitPhotoFocus: () => { islandTree.exitPhotoFocus(); syncPhotoUI(); },
    toggleSlideshow: () => { const r = islandTree.toggleSlideshow(); syncPhotoUI(); return r; },
    getFocusState: () => islandTree.getFocusState(),
    openPhotoPreview: (idx = 0) => {
      const list = islandTree.getPhotos();
      if (list[idx]) setPhotoPreviewOpen(true, islandTree.getPhotoById(list[idx].id));
    },
    closePhotoPreview: () => setPhotoPreviewOpen(false),
    getPhotoState: () => ({
      count: islandTree.getPhotos().length,
      photos: islandTree.getPhotos(),
      previewOpen: photoPreviewOpen,
      barVisible: !!photoBarEl?.classList.contains('is-visible'),
    }),
    tryHandleKeyE: () => {
      if (christmasPostbox?.tryHandleKeyE?.()) return true;
      if (fireworkStation?.tryHandleKeyE?.()) return true;
      if (wishingLanterns?.tryHandleKeyE?.()) return true;
      if (snowCampfire?.tryHandleKeyE?.()) return true;
      if (teddyNpc?.tryHandleKeyE?.()) return true;
      if (islandSnowman?.isNear?.() && islandSnowman.toggleInteract(player, { preferRebuild: true })) return true;
      if (treeNear && (treeAimed || gestureActive)) {
        toggleGestureMode();
        return true;
      }
      return false;
    },
    getState: () => ({
      form: +islandTree.form.toFixed(3),
      formTarget: islandTree.formTarget,
      themeIndex: islandTree.themeIndex,
      themeName: islandTree.themeName,
      fireworksOn: fwShow.on,
      gestureActive,
      treeNear,
      treeAimed,
      photoCount: islandTree.getPhotos().length,
      promptText: treePromptEl?.textContent || '',
      promptVisible: !!treePromptEl?.classList.contains('is-visible'),
      panelVisible: !!gpPanel?.classList.contains('is-visible'),
      statusText: gpStatus?.textContent || '',
    }),
  };

  let activeCsmCascades = 3;
  const _lastFarCsmSun = new THREE.Vector3(9, 9, 9);
  let _csmDirtyAll = true;
  let _stillShadowFrames = 0;
  function syncCsmUniforms(isIn, { forceAll = false, skipMatrixUpdate = false } = {}) {
    const active = !isIn;
    csmActive = active;
    U.uCsmEnabled.value = active ? 1.0 : 0.0;
    const count = Math.min(csm.lights.length, Math.max(1, activeCsmCascades));
    // 严格保持 castShadow 仅随室内外/级联档位变化，绝不逐帧开关以免触发 WebGL 全场景 GLSL 重编
    for (let i = 0; i < csm.lights.length; i++) {
      const on = active && i < count;
      if (csm.lights[i].castShadow !== on) csm.lights[i].castShadow = on;
      if (csm.lights[i].visible !== on) csm.lights[i].visible = on;
    }
    if (!active) {
      _csmDirtyAll = true;
      return;
    }
    if (!skipMatrixUpdate || forceAll || _csmDirtyAll) {
      camera.updateMatrixWorld(true);
      csm.update();
      _lastFarCsmSun.copy(SUN_DIR);
      _csmDirtyAll = false;
      r51PerfStats.csmNearUpdates += 1;
    }
    const far = Math.min(camera.far, csm.maxFar);
    const b0 = (csm.breaks[0] || 0.08) * far;
    const b1 = (count === 2 ? 1.0 : (csm.breaks[1] || 0.30)) * far;
    const b2 = far;
    U.uCsmSplits.value.set(b0, b1, b2, far);
    if (csm.lights[0]?.shadow?.map?.texture) U.uCsmMap0.value = csm.lights[0].shadow.map.texture;
    if (csm.lights[1]?.shadow?.map?.texture) U.uCsmMap1.value = csm.lights[1].shadow.map.texture;
    const map2Light = csm.lights[Math.min(2, count - 1)];
    if (map2Light?.shadow?.map?.texture) U.uCsmMap2.value = map2Light.shadow.map.texture;
    U.uCsmMat0.value = csm.lights[0].shadow.matrix;
    U.uCsmMat1.value = csm.lights[1].shadow.matrix;
    U.uCsmMat2.value = map2Light.shadow.matrix;
  }

  let activeOutdoorVolumetric = QUALITY_PRESETS[initialResolvedTier]?.volumetrics?.outdoorEnabled !== false;
  let activeWindowShafts = QUALITY_PRESETS[initialResolvedTier]?.volumetrics?.windowShafts !== false;
  function syncPhase5Passes(isIn, tSec) {
    if (waterMat?.uniforms?.uCamNear) waterMat.uniforms.uCamNear.value = camera.near || OUTDOOR_NEAR;
    if (waterMat?.uniforms?.uCamFar) waterMat.uniforms.uCamFar.value = camera.far || OUTDOOR_FAR;
    ssrPass.setIndoor(isIn);
    ssrPass.setTime?.(tSec);
    ssrPass.setFallbackSky(U.uSkyZenith.value, U.uHorizonCold.value);
    const nightEm = isIn ? 0.0 : clamp((0.26 - SUN_DIR.y) * 3.8 + (fwShow?.on ? 1.0 : 0.0), 0.0, 1.0);
    ssrPass.setNightEmissive?.(nightEm);
    const presetSsrOn = !!qualityManager?.getPreset?.()?.ssr?.enabled;
    ssrPass.enabled = presetSsrOn && !(r54Enabled && ssrPass.shouldSkipSkyBypass?.());
    snowOverlayPass.setIndoor(isIn);
    volumetricPass.enabled = isIn ? activeWindowShafts : activeOutdoorVolumetric;
    volumetricPass.setIndoor(isIn);
    if (!volumetricPass.enabled) return;
    const st = window.__merged?.getState?.() || {};
    const phaseKey = st.phase || 'night';
    const snowMode = st.snowMode || 'fine';
    const snowIntMap = { stopped: 0.05, fine: 0.42, heavy: 0.85, blizzard: 1.25 };
    const snowInt = snowIntMap[snowMode] ?? 0.42;
    const fm = window.__christmas?.getFrostMetrics?.();
    const meltProgress = fm && typeof fm.meltProgress === 'number' ? fm.meltProgress : 0.0;
    const curtainProgress = window.__christmas?.getCurtainProgress?.() ?? 1.0;
    volumetricPass.updateEnvironment({
      time: tSec,
      phaseKey,
      sunDir: SUN_DIR,
      sunColor: U.uSunColor.value,
      windDir: WIND,
      snowIntensity: snowInt,
      meltProgress,
      curtainProgress,
    });
  }

  function syncIndoorN8AO(isIn) {
    try {
      const preset = qualityManager?.getPreset?.();
      if (!preset?.n8ao) return;
      const cfg = aoPass.configuration;
      cfg.aoRadius = isIn ? 1.15 : 1.45;
      // Round 54: 高画质由全场景 Cycles AO 托底关闭高开销实时 N8AO；电影级室内启用 Lightmap 后仅留轻量 4/1/iter1 采样（禁用 depthMips）
      const lmOn = !!(isIn && (window.__christmas?.lightmapRuntime?.isActive?.() || window.__christmas?.getLightmapTelemetry?.()?.active));
      if (!r54Enabled) {
        aoPass.enabled = preset.id !== 'performance';
        cfg.denoiseIterations = 2;
        cfg.depthMips = true;
        cfg.aoSamples = preset.id === 'cinematic' ? 6 : 5;
        cfg.denoiseSamples = 2;
        if (typeof preset.n8ao.intensity === 'number') cfg.intensity = preset.n8ao.intensity;
        return;
      }
      if (isIn && preset.id === 'high') {
        aoPass.enabled = false;
        return;
      }
      aoPass.enabled = !!preset.n8ao.enabled;
      cfg.aoSamples = preset.n8ao.aoSamples;
      cfg.denoiseSamples = preset.n8ao.denoiseSamples;
      cfg.denoiseIterations = preset.n8ao.denoiseIterations ?? 1;
      cfg.depthMips = false;
      cfg.depthAwareUpsampling = false;
      if (typeof preset.n8ao.intensity === 'number') {
        cfg.intensity = lmOn ? Math.min(preset.n8ao.intensity, 0.72) : preset.n8ao.intensity;
      }
    } catch (_) {}
  }

  let cabinTransitionVeil = null;
  let cabinVeilTimer = null;
  function pulseCabinTransitionVeil(goingIndoor) {
    if (qs.has('shot') || qs.get('fxPack') === '0') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    if (!cabinTransitionVeil) {
      cabinTransitionVeil = document.createElement('div');
      cabinTransitionVeil.id = 'cabin-transition-veil';
      cabinTransitionVeil.setAttribute('aria-hidden', 'true');
      document.body.appendChild(cabinTransitionVeil);
    }
    if (cabinVeilTimer) { clearTimeout(cabinVeilTimer); cabinVeilTimer = null; }
    cabinTransitionVeil.classList.toggle('is-outdoor', !goingIndoor);
    cabinTransitionVeil.classList.add('is-active');
    cabinVeilTimer = setTimeout(() => {
      cabinTransitionVeil?.classList.remove('is-active');
      cabinVeilTimer = null;
    }, 150);
  }

  function syncIndoorCulling(isIn) {
    const prevIndoor = lastIndoorFlag;
    if (isIn === lastIndoorFlag) return;
    lastIndoorFlag = isIn;
    if (typeof prevIndoor === 'boolean') {
      pulseCabinTransitionVeil(!!isIn);
    }
    document.body.classList.toggle('is-indoor', !!isIn);
    try { window.dispatchEvent(new CustomEvent('fsv:context-changed', { detail: { indoor: !!isIn } })); } catch (_) {}
    for (const node of outdoorNodes) {
      if (csm.lights.includes(node) || csm.lights.some((l) => l.target === node)) continue;
      node.visible = !isIn;
    }
    syncCsmUniforms(isIn, { forceAll: true });
    if (r53Enabled) {
      const wantNear = isIn ? INDOOR_NEAR : OUTDOOR_NEAR;
      const wantFar  = isIn ? INDOOR_FAR  : OUTDOOR_FAR;
      if (Math.abs(camera.near - wantNear) > 1e-4 || Math.abs(camera.far - wantFar) > 1e-2) {
        camera.near = wantNear;
        camera.far  = wantFar;
        camera.updateProjectionMatrix();
        if (!isIn) csm.updateFrustums?.();
      }
    }
    ssrPass.setIndoor(isIn);
    snowOverlayPass.setIndoor(isIn);
    volumetricPass.setIndoor(isIn);
    syncIndoorN8AO(isIn);
  }

  // ── 轻量性能监控浮层（按 P 键或 URL ?perf=1 显示）+ 集中式三档画质调度 ────────
  const perfHud = document.createElement('div');
  perfHud.id = 'perf-hud';
  document.body.appendChild(perfHud);
  let perfVisible = qs.has('perf');
  if (perfVisible) perfHud.classList.add('is-visible');
  addEventListener('keydown', (e) => {
    if (window.__isTypingTarget?.(e)) return;
    if ((e.code === 'F3' || (e.code === 'KeyP' && e.shiftKey)) && !e.repeat && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      perfVisible = !perfVisible;
      perfHud.classList.toggle('is-visible', perfVisible);
    }
  });

  let smoothFps = 60;
  let perfHudTimer = 0;
  const lastFrameRenderStats = { calls: 0, triangles: 0 };
  function renderComposerWithStats() {
    const prevAutoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.info.reset();
    composer.render();
    lastFrameRenderStats.calls = renderer.info.render.calls;
    lastFrameRenderStats.triangles = renderer.info.render.triangles;
    renderer.info.autoReset = prevAutoReset;
  }

  const _dbSize = new THREE.Vector2();
  const _savedVp = new THREE.Vector4();
  const _savedSc = new THREE.Vector4();

  // 统一同步 renderer / composer / refrRT / waterMat 分辨率（同时受 DPR 与总像素上限约束，防 4K/Retina 压垮核显）
  const initPresetCfg = QUALITY_PRESETS[initialResolvedTier] || QUALITY_PRESETS.high;
  const drsState = {
    samples: 0,
    dtSum: 0,
    cooldown: 0,
    severeLowSec: 0,
    lowSec: 0,
    fallbackStage: 0,
    downgradeCount: 0,
    lastFps: null,
    lastAction: null,
    cinematicLowHintShown: false,
  };
  let isAutoDowngradeApplying = false;
  let hasCompletedInitialQualityApply = false;
  let activeRefrScale = initPresetCfg.refrScale ?? 0.65;
  let activeUseRefraction = initPresetCfg.useRefraction !== false;
  let activeMaxPixels = isMobileResolutionBoost ? getMobileTierMaxPixels(initialResolvedTier) : (initPresetCfg.maxPixels || 2100000);
  let activeCsmSkip = initPresetCfg.csm?.updateSkip || 1;
  let activeTierId = initialResolvedTier;
  function syncRenderTargets() {
    const { w, h } = getViewportWH();
    const safariCap = isMobileResolutionBoost ? getMobileSafariCap(activeTierId) : 960000;
    const maxPx = hwDetect.isSafari ? Math.min(activeMaxPixels, safariCap) : activeMaxPixels;
    const cssPixels = Math.max(1, w * h);
    const pixelCapPr = Math.sqrt(maxPx / cssPixels);
    const pr = Math.max(0.5, Math.min(baseDpr * resScale, pixelCapPr));
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer.setSize(w, h, false);
    renderer.getDrawingBufferSize(_dbSize);
    const dbW = Math.max(1, _dbSize.x);
    const dbH = Math.max(1, _dbSize.y);
    if (activeUseRefraction) {
      refrRT.setSize(Math.max(1, (dbW * activeRefrScale) | 0), Math.max(1, (dbH * activeRefrScale) | 0));
    }
    dofPass.setSize(dbW, dbH);
    waterMat.uniforms.uResolution.value.set(dbW, dbH);
    waterMat.uniforms.uInvResolution.value.set(1 / dbW, 1 / dbH);
    updateTreePxScale();
  }

  // 零重载、零显存泄漏的三档画质热切换回调（保持编译期 3 槽位不重编 Shader，2 级档位挂起第 3 路阴影 Pass）
  function applyCsmQuality(csmCfg) {
    const nextCascades = csmCfg.cascades || 3;
    const nextSize = csmCfg.shadowMapSize || 2048;
    const nextFar = csmCfg.maxFar || 360;
    const nextFade = !!csmCfg.fade;

    activeCsmCascades = nextCascades;
    csm.maxFar = nextFar;
    csm.fade = nextFade;
    csm.shadowMapSize = nextSize;
    if (typeof csmCfg.lambda === 'number') csm.practicalModeLambda = csmCfg.lambda;
    else csm.practicalModeLambda = 0.62;
    U.uCsmTexelSize.value = 1.0 / nextSize;

    for (let i = 0; i < csm.lights.length; i++) {
      const lt = csm.lights[i];
      const needResize = lt.shadow.mapSize.width !== nextSize || lt.shadow.mapSize.height !== nextSize;
      if (needResize) {
        if (lt.shadow.map) {
          lt.shadow.map.dispose();
          lt.shadow.map = null;
        }
        if (lt.shadow.mapPass) {
          lt.shadow.mapPass.dispose();
          lt.shadow.mapPass = null;
        }
        lt.shadow.mapSize.set(nextSize, nextSize);
        lt.shadow.needsUpdate = true;
        if (i === 0) U.uCsmMap0.value = csmDummyTex;
        else if (i === 1) U.uCsmMap1.value = csmDummyTex;
        else if (i === 2) U.uCsmMap2.value = csmDummyTex;
      }
    }
    csm.updateFrustums();
    csm._updateUniforms?.();
    _stillShadowFrames = 0;
    syncCsmUniforms(!!lastIndoorFlag, { forceAll: true });
  }

  let userManuallyPickedQuality = !!(urlQuality || savedQuality || loaderPickedQuality);
  const qualityManager = createQualityManager({
    initialTier: loaderPickedQuality || urlQuality || null,
    defaultTier: hwDetect.tier,
    controlsRoot: document.getElementById('quality-controls'),
    onToast: (msg) => window.__merged?.toast?.(msg),
    onApply: (preset) => {
      // 1. 动态调整 DPR 上限、总像素上限、折射开关与渲染尺寸（移动端全档位 Retina 高清阶梯 + DRS 掉帧托底）
      activeTierId = preset.id;
      const effDprCap = isMobileResolutionBoost
        ? getMobileTierDprCap(preset.id)
        : preset.dprCap;
      baseDpr = Math.min(window.devicePixelRatio || 1, effDprCap);
      activeMaxPixels = isMobileResolutionBoost
        ? getMobileTierMaxPixels(preset.id)
        : (preset.maxPixels || 2100000);
      activeUseRefraction = !isMobileMode && (
        r54Enabled
          ? (preset.useRefraction !== false && (preset.id !== 'cinematic' || r57WaterEnabled))
          : (preset.id !== 'performance')
      );
      activeRefrScale = preset.refrScale || 0.75;
      activeCsmSkip = preset.csm?.updateSkip || 1;
      activeOutdoorVolumetric = !!(preset.volumetrics?.enabled && preset.volumetrics?.outdoorEnabled !== false);
      activeWindowShafts = !!(preset.volumetrics?.enabled && preset.volumetrics?.windowShafts !== false);
      if (waterMat?.uniforms?.uUseRefraction) {
        waterMat.uniforms.uUseRefraction.value = activeUseRefraction ? 1.0 : 0.0;
      }
      resScale = 1.0;
      drsState.samples = 0;
      drsState.dtSum = 0;
      drsState.severeLowSec = 0;
      drsState.lowSec = 0;
      if (!isAutoDowngradeApplying) {
        drsState.fallbackStage = 0;
        drsState.cinematicLowHintShown = false;
        // 仅运行期手动切档进入 15s 迟滞冷却；首次初始化不阻滞 3.5s 进场首轮护航
        drsState.cooldown = hasCompletedInitialQualityApply ? 15.0 : 0;
      }
      hasCompletedInitialQualityApply = true;
      const targetMsaa = (r53Enabled || hwDetect.isSafari || isMobileMode) ? 0 : (preset.id === 'cinematic' ? 4 : 0);
      if (composer.multisampling !== targetMsaa) {
        composer.multisampling = targetMsaa;
      }
      if (smaaPass) {
        setSmaaEnabled(r53Enabled && preset.smaa && !isMobileMode);
      }
      syncRenderTargets();

      // 2. 选择性半分辨率 SSR 参数与开关（?r57water=0 时电影级精确回退至 R56b1 SSR 参数）
      const effSsrCfg = (!r57WaterEnabled && preset.id === 'cinematic')
        ? { ...preset.ssr, scale: 0.5, steps: 12, binarySteps: 2, blurPasses: 1, temporalBlend: 0.0 }
        : preset.ssr;
      ssrPass.applyQualityConfig(effSsrCfg);

      // 3. 深度感知体积光参数（室外光锥 / 山口散射 / 室内窗光）
      volumetricPass.applyQualityConfig(preset.volumetrics);

      // 3.5 Round 52/54 写实电影景深三档参数（r54 默认关闭流畅档 DoF，r54=0 恢复 R53 流畅档开启）
      const effDofCfg = r52Enabled
        ? (r54Enabled ? preset.dof : { ...preset.dof, enabled: true })
        : { enabled: false };
      dofPass.applyQualityConfig(effDofCfg);

      // 4. CSM 级联数量、贴图尺寸与最大覆盖距离（零泄漏复用 3 盏灯）
      applyCsmQuality(preset.csm);

      // 5. N8AO 半分辨率与采样数热更新（室内启用 Lightmap 时由 syncIndoorN8AO 协同轻量化）
      aoPass.enabled = !!preset.n8ao.enabled;
      try {
        aoPass.configuration.halfRes = !!preset.n8ao.halfRes;
      } catch (_) {}
      syncIndoorN8AO(!!lastIndoorFlag);

      if (preset.bloom) {
        bloomEffect.intensity = preset.bloom.intensity;
        if (bloomEffect.luminanceMaterial) bloomEffect.luminanceMaterial.threshold = preset.bloom.threshold;
        if (bloomEffect.mipmapBlurPass) bloomEffect.mipmapBlurPass.radius = preset.bloom.radius;
      }
      if (preset.grade) {
        gradeEffect.uniforms.get('uCinematic').value = preset.grade.cinematicMix;
        gradeEffect.uniforms.get('uVignette').value = preset.grade.vignette;
        gradeEffect.uniforms.get('uGrain').value = preset.grade.grain;
        gradeEffect.uniforms.get('uContrast').value = preset.grade.contrast;
        gradeEffect.uniforms.get('uSat').value = preset.grade.sat;
        const caUni = gradeEffect.uniforms.get('uCA');
        if (caUni) caUni.value = preset.grade.ca || 0.0;
        const shUni = gradeEffect.uniforms.get('uSharpen');
        if (shUni) {
          shUni.value = isMobileResolutionBoost
            ? (preset.id === 'performance' ? 0.24 : (preset.id === 'high' ? 0.18 : 0.12))
            : 0.0;
        }
        const harmonyUni = gradeEffect.uniforms.get('uFilmHarmony');
        if (harmonyUni) harmonyUni.value = r52Enabled ? (preset.grade?.filmHarmony ?? 0.75) : 0.0;
      }
      if (U.uCinematicOptics) {
        U.uCinematicOptics.value = typeof preset.optics === 'number' ? preset.optics : 0.0;
        ssrPass.setCinematicOptics?.(U.uCinematicOptics.value);
      }
      if (!r52Enabled) {
        // R51 精确回退基线：电影混合、Bloom 阈值与 CSM practical lambda 恢复旧版数值
        gradeEffect.uniforms.get('uCinematic').value = preset.id === 'cinematic' ? 1.0 : 0.0;
        if (bloomEffect.luminanceMaterial) {
          bloomEffect.luminanceMaterial.threshold = preset.id === 'cinematic' ? 1.30 : (preset.id === 'high' ? 1.48 : 1.52);
        }
        csm.practicalModeLambda = preset.id === 'cinematic' ? 0.80 : 0.62;
        csm.updateFrustums?.();
      }
      if (terrainMat?.uniforms?.uGlintMaxDist) {
        terrainMat.uniforms.uGlintMaxDist.value = preset.id === 'cinematic' ? 34.0 : (preset.id === 'high' ? 24.0 : 15.0);
      }

      // 6. 飘雪密度倍率、雪花限径与雪线开关、5.2 万粒子圣诞树抽稀密度与室内空气微尘倍率
      snowValley.setPerfScale?.(preset.snowScale, {
        maxPointPx: preset.snowMaxPointPx,
        maxDriftPx: preset.snowDriftMaxPx,
        streaksEnabled: preset.snowStreaks,
        qualityTier: preset.id,
        isMobile: isMobileMode,
      });
      islandTree.setParticleDensity?.(preset.treeDensity ?? 1.0);
      window.__christmas?.setDustScale?.(preset.volumetrics.dustScale);
      window.__christmas?.setQualityTier?.(preset.id);
      story3D.setQualityTier?.(preset.id);
      heroAssets.setQualityTier?.(preset.id);

      // 同步加载页画质预选胶囊状态与手机抽屉三档高亮
      if (window.FirstSnowLoader?.setRecommendedQuality) {
        window.FirstSnowLoader.setRecommendedQuality(preset.id, userManuallyPickedQuality ? 'saved' : hwDetect.reason);
      }
      if (window.__mobileControls?.setQualityUI) {
        window.__mobileControls.setQualityUI(preset.id);
      }
    },
  });

  // 加载页画质胶囊点击 -> 实时同步至 qualityManager
  if (window.FirstSnowLoader?.onQualitySelect) {
    window.FirstSnowLoader.onQualitySelect((tier) => {
      userManuallyPickedQuality = true;
      qualityManager.setQuality(tier, { persist: true, silent: true });
    });
  }

  // 快捷键 Q 循环切换三档画质、I 切换拖拽视角方向、[ / ] 手动切歌、L 切换循环模式（不干扰输入与弹窗）
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (window.__isTypingTarget?.(e)) return;
    if (e.code === 'KeyQ') {
      userManuallyPickedQuality = true;
      qualityManager.cycleQuality({ persist: true, silent: false });
    } else if (e.code === 'KeyI' && !isMobileMode) {
      setDragLookMode(dragLookMode === 'intuitive' ? 'grab' : 'intuitive');
    } else if (e.code === 'BracketLeft') {
      window.__fsvBgmActions?.prev?.();
    } else if (e.code === 'BracketRight') {
      window.__fsvBgmActions?.next?.();
    } else if (e.code === 'KeyL') {
      window.__fsvBgmActions?.cycleLoop?.();
    }
  });
  document.getElementById('quality-controls')?.addEventListener('click', () => {
    userManuallyPickedQuality = true;
  }, true);

  let _lastSyncedVpW = 0;
  let _lastSyncedVpH = 0;
  let _lastVpCheckAt = 0;
  function handleViewportResize() {
    try { window.scrollTo(0, 0); } catch (_) {}
    const { w, h } = getViewportWH();
    if (w < 16 || h < 16) return;
    _lastSyncedVpW = w;
    _lastSyncedVpH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    csm.updateFrustums();
    syncRenderTargets();
  }
  addEventListener('resize', handleViewportResize);
  window.visualViewport?.addEventListener('resize', handleViewportResize);
  if (typeof ResizeObserver === 'function') {
    try {
      new ResizeObserver(() => handleViewportResize()).observe(document.documentElement);
    } catch (_) {}
  }
  addEventListener('orientationchange', () => {
    handleViewportResize();
    setTimeout(handleViewportResize, 80);
    setTimeout(handleViewportResize, 240);
    setTimeout(handleViewportResize, 500);
    setTimeout(handleViewportResize, 800);
  });
  document.addEventListener('fullscreenchange', () => {
    handleViewportResize();
    setTimeout(handleViewportResize, 80);
    setTimeout(handleViewportResize, 260);
    setTimeout(handleViewportResize, 560);
    setTimeout(handleViewportResize, 900);
  });
  document.addEventListener('webkitfullscreenchange', () => {
    handleViewportResize();
    setTimeout(handleViewportResize, 80);
    setTimeout(handleViewportResize, 260);
    setTimeout(handleViewportResize, 560);
    setTimeout(handleViewportResize, 900);
  });
  // 按持久化或默认画质档位初始化渲染管线（默认 high）
  qualityManager.init();
  markStage('qualityInit');

  // 提前初始化遥测状态变量（外层作用域），避免 await tick 期间调用 getQualityTelemetry() 触发 TDZ ReferenceError
  const FRAME_RING_LEN = 120;
  const frameMsRing = new Float32Array(FRAME_RING_LEN);
  const frameMsSorted = new Float32Array(FRAME_RING_LEN);
  let frameRingIdx = 0;
  let frameRingFilled = 0;
  let lastFrameStats = { p50: 16.7, p95: 16.7, p99: 16.7 };
  const longTaskStats = { count: 0, maxMs: 0 };
  let isIdleThrottled = false;
  let contextLostCount = 0;

  // 挂载三档画质 API 至 window.__merged（供 HUD 与自动化压测调用）
  if (window.__merged) {
    // Round 55：室内建筑高模异步就绪后无缝注册新橡木地板至 SSR
    window.__merged.registerIndoorFloorSSR = (floorMesh) => {
      if (floorMesh) ssrPass.registerReflector(floorMesh, 'wood_floor', 'indoor');
    };
    // Module A：河心小岛星云 7 态变形与比心害羞公开 API
    window.__merged.setNebulaShape = (shape, opts = {}) => {
      const info = treeActions.setShape(shape, opts);
      return { shape: info.id, label: info.label, state: islandTree.getNebulaState() };
    };
    window.__merged.triggerHeartGesture = (opts = {}) => {
      const info = treeActions.heartShy(opts);
      return { shape: info.id, label: info.label, state: islandTree.getNebulaState() };
    };
    window.__merged.getNebulaState = () => islandTree.getNebulaState();
    // Patch 3：开放关键点序列注入与手势遥测探针（供全链路自动化测试与可视化验证）
    window.__merged.simulateHandLandmarks = (result, ts = performance.now(), showPanel = true) => {
      if (showPanel && gpPanel) {
        gpPanel.classList.add('is-visible');
        gpPanel.setAttribute('aria-hidden', 'false');
      }
      const ctrl = ensureGestureController();
      return ctrl.ingestLandmarks(result, ts);
    };
    window.__merged.getGestureTelemetry = () => {
      const ctrl = ensureGestureController();
      return {
        stable: ctrl.stable,
        candidate: ctrl.candidate,
        heartCharge: +ctrl.heartCharge.toFixed(3),
        heartMode: ctrl.heartMode,
        heartLatched: ctrl.heartLatched,
        chargeHudVisible: !!heartChargeHudEl?.classList.contains('is-visible'),
        chargeText: heartChargeLabelEl?.textContent || '',
        shyBannerVisible: !!shyBannerEl?.classList.contains('is-visible'),
        panelVisible: !!gpPanel?.classList.contains('is-visible'),
      };
    };
    // Module B：木屋室内碎纸照片树手办公开 API
    window.__merged.openShredTreeInspect = (open = true) => window.__christmas?.setShredTreeInspect?.(open);
    window.__merged.getShredTreeState = () => window.__christmas?.shreddedTree?.getState?.() || null;

    // Phase 2：四时段真实 HDRI IBL 与木屋 Cycles Lightmap 诊断/A-B 切换 API
    window.__merged.setHdriMode = (mode) => iblSystem.setHdriMode(mode);
    window.__merged.getIblTelemetry = () => iblSystem.getIblTelemetry();
    window.__merged.setCabinLightmapEnabled = (on) => window.__christmas?.setLightmapEnabled?.(on);
    window.__merged.getCabinLightmapTelemetry = () => window.__christmas?.getLightmapTelemetry?.() || null;

    // Phase 3 & 4：高精英雄 GLB 资产热插拔 + 物理雪人 + 木桥至木屋林间雪径公开 API
    window.__merged.setHeroAssetMode = (mode) => heroAssets.setMode(mode);
    window.__merged.getHeroAssetTelemetry = () => heroAssets.getTelemetry();
    window.__merged.knockOverSnowman = (power = 1.08, opts = null) => islandSnowman.knockOver(opts?.pushDir || null, power, opts);
    window.__merged.rebuildSnowman = () => islandSnowman.rebuild();
    window.__merged.getSnowmanState = () => islandSnowman.getState();
    window.__merged.getCabinTrailInfo = () => ({
      totalLen: cabinTrail.totalLen,
      stoneCount: cabinTrail.stoneCount,
      lanternCount: cabinTrail.lanternCount,
    });
    window.__merged.throwSnowball = (opts) => snowballGame.throwSnowball(opts);
    window.__merged.getSnowballState = () => snowballGame.getState();
    window.__merged.getSnowballStations = () => snowballGame.getStationPositions();
    window.__merged.openWishDialog = () => wishingLanterns.openDialog();
    window.__merged.launchWishingLantern = (wish, opts) => {
      const it = wishingLanterns.launchLantern(wish, opts);
      return { id: it.id, wish: it.wish, state: wishingLanterns.getState() };
    };
    window.__merged.getWishingState = () => wishingLanterns.getState();
    window.__merged.selectVinylTrack = (idx) => window.__christmas?.selectGramophoneTrack?.(idx, { toggleIfSame: false });
    window.__merged.stopVinylTrack = () => window.__christmas?.stopGramophone?.();
    window.__merged.getGramophoneState = () => window.__christmas?.getGramophoneState?.() || null;
    window.__merged.openPostboxDialog = () => christmasPostbox.openDialog();
    window.__merged.getPostboxState = () => christmasPostbox.getState();
    window.__merged.openFireworkDialog = () => fireworkStation.openDialog();
    window.__merged.igniteFirework = (pattern) => fireworkStation.ignitePattern(pattern);
    window.__merged.getFireworkStationState = () => fireworkStation.getState();
    window.__merged.getCampfireState = () => snowCampfire.getState();
    window.__merged.togglePolaroidCamera = () => polaroidCamera.toggle();
    window.__merged.getPolaroidState = () => polaroidCamera.getState();
    window.__merged.triggerEchoShout = triggerEchoShout;
    window.__merged.triggerMeteorShower = triggerMeteorShower;
    window.__merged.triggerMidnightEasterEgg = triggerMidnightEasterEgg;
    window.__merged.whenAllHeroAssetsLoaded = () => heroAssets.whenAllLoaded?.() || Promise.resolve();
    window.__merged.getEasterEggCounts = () => ({ echoCount, meteorTriggerCount, midnightChimeCount });

    window.__merged.setQuality = (tier, opts = {}) => {
      if (opts.persist !== false) userManuallyPickedQuality = true;
      const preset = qualityManager.setQuality(tier, { persist: opts.persist !== false, silent: !!opts.silent });
      return preset.id;
    };
    window.__merged.getDragLookMode = () => dragLookMode;
    window.__merged.setDragLookMode = (mode, opts) => setDragLookMode(mode, opts);
    window.__merged.toggleDragLookMode = () => setDragLookMode(dragLookMode === 'intuitive' ? 'grab' : 'intuitive');
    window.__merged.getLookGuardTelemetry = () => ({
      pointerLocked,
      pointerLockSpikeDrops,
      dragLookSpikeDrops,
      dragLookActive: dragLook.active,
    });
    window.__merged.getQualityTelemetry = () => {
      const preset = qualityManager.getPreset();
      let persisted = null;
      try { persisted = window.localStorage?.getItem(QUALITY_STORAGE_KEY); } catch (_) {}
      return {
        tier: preset.id,
        label: preset.label,
        persistedTier: persisted,
        switchCount: qualityManager.getSwitchCount(),
        dpr: +renderer.getPixelRatio().toFixed(2),
        dprCap: isMobileResolutionBoost ? getMobileTierDprCap(preset.id) : preset.dprCap,
        resScale: +resScale.toFixed(2),
        drawingBuffer: { w: _dbSize.x, h: _dbSize.y },
        msaa: composer.multisampling,
        sharpen: +(gradeEffect.uniforms.get('uSharpen')?.value || 0).toFixed(2),
        renderPixels: _dbSize.x * _dbSize.y,
        maxPixels: hwDetect.isSafari ? Math.min(activeMaxPixels, isMobileResolutionBoost ? getMobileSafariCap(preset.id) : 960000) : activeMaxPixels,
        useRefraction: activeUseRefraction,
        refrScale: activeRefrScale,
        volumetricEnabled: volumetricPass.enabled,
        treeDensity: preset.treeDensity ?? 1.0,
        csmUpdateSkip: activeCsmSkip,
        terrainSegments: activeTerrainSeg,
        terrainVertices: terrainVertexCount,
        shadowBakeMode,
        idleThrottled: isIdleThrottled,
        contextLostCount,
        isSafari: !!hwDetect.isSafari,
        frameMs: computeFramePercentiles(),
        longTasks: { ...longTaskStats },
        indoor: !!snowValley.indoor,
        passOrder: composer.passes.map((p) => ({ name: p.name, enabled: p.enabled })),
        ssrBeforeBloomAndAgx: (() => {
          const iSsr = composer.passes.indexOf(ssrPass);
          const iVol = composer.passes.indexOf(volumetricPass);
          const iFin = composer.passes.indexOf(finalEffectPass);
          return iSsr >= 0 && iVol > iSsr && iFin > iVol;
        })(),
        ssr: ssrPass.getTelemetry(),
        volumetrics: volumetricPass.getTelemetry(),
        csm: {
          cascades: activeCsmCascades,
          shadowMapSize: csm.shadowMapSize,
          maxFar: csm.maxFar,
          fade: csm.fade,
          active: csmActive,
          lightsCastShadow: csm.lights.map((l) => l.castShadow),
        },
        n8ao: {
          enabled: aoPass.enabled,
          halfRes: aoPass.configuration?.halfRes,
          aoSamples: aoPass.configuration?.aoSamples,
          denoiseSamples: aoPass.configuration?.denoiseSamples,
        },
        snowScale: preset.snowScale,
        render: {
          calls: lastFrameRenderStats.calls || renderer.info.render.calls,
          triangles: lastFrameRenderStats.triangles || renderer.info.render.triangles,
        },
        memory: {
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
        },
        fps: +smoothFps.toFixed(1),
        drs: { ...drsState },
      };
    };
  }

  await tick('正在预编译冬夜光影着色器…', 0.95);

  // ── frame loop ────────────────────────────────────────────────────────────
  const fwd = new THREE.Vector3();
  let exposure = 1.1;
  const t0 = performance.now();
  let hidden = [];
  let _noRefrCache = [];
  let _noRefrSceneChildCount = -1;
  let _hidTreeForRefr = false;
  // P0/R57w2 极简水下折射 Pass：水下折射仅需河床/岸线/入水桥墩与岸石，跳过所有水上建筑、桥面装饰、护栏、空中粒子与相机子物体
  const REFR_SKIP_GROUP_NAMES = new Set([
    'FirstSnowCabin',
    'porch-christmas-tree-slot',
    'porch-nordic-sleigh-slot',
    'bridge-to-cabin-path',
    'bridge-decor-slot',
    'bridge-snow-drifts',
    'platform-railing-slot',
    'npc-teddy-bear-3d',
    'teddy-3d-rig',
    'snowball-game-root',
    'interactive-physics-snowman',
    'Story3DWorldRoot',
    'island-arch-slot',
    'island-sleigh-slot',
    'island-bench-slot',
    'christmas-postbox',
    'firework-station',
    'wishing-lanterns',
    'snow-campfire',
    'aurora-meteor-shower',
    'outdoor-pointlight-pool',
  ]);
  function setRefrPass(on){
    if (on){
      if (scene.children.length !== _noRefrSceneChildCount) {
        _noRefrSceneChildCount = scene.children.length;
        _noRefrCache = [];
        const seen = new Set();
        scene.traverse(o => {
          if ((o.userData && o.userData.noRefr) || (o.name && REFR_SKIP_GROUP_NAMES.has(o.name))) {
            if (!seen.has(o)) { seen.add(o); _noRefrCache.push(o); }
          }
        });
      }
      hidden.length = 0;
      for (let i = 0; i < _noRefrCache.length; i++) {
        const o = _noRefrCache[i];
        if (o.visible) { o.visible = false; hidden.push(o); }
      }
      // 跳过相机子物体（手部/呼气白雾）、小岛粒子树与天空穹顶
      for (let i = 0; i < camera.children.length; i++) {
        const ch = camera.children[i];
        if (ch.visible) { ch.visible = false; hidden.push(ch); }
      }
      // 折射 RT 跳过非水下小岛粒子树（water 倒影由 SSR 负责，水下无需重绘空中粒子树）
      _hidTreeForRefr = false;
      if (islandTree.root?.visible) {
        islandTree.root.visible = false;
        _hidTreeForRefr = true;
      }
      if (sky?.visible) {
        sky.visible = false;
        hidden.push(sky);
      }
      water.visible = false;
    } else {
      for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
      hidden.length = 0;
      if (_hidTreeForRefr && islandTree.root) {
        islandTree.root.visible = true;
        _hidTreeForRefr = false;
      }
      water.visible = true;
    }
  }

  // 严格隔离折射 Pass 状态：隐藏水面 → 清理缓冲 → 渲染折射 → 完整恢复 RT/viewport/scissor/autoClear/toneMapping
  function renderRefractionPass(){
    const prevRT = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevTone = renderer.toneMapping;
    const prevScissorTest = renderer.getScissorTest();
    renderer.getViewport(_savedVp);
    renderer.getScissor(_savedSc);

    setRefrPass(true);
    renderer.setRenderTarget(refrRT);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, refrRT.width, refrRT.height);
    renderer.autoClear = true;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.clear(true, true, true);
    renderer.render(scene, camera);

    setRefrPass(false);
    renderer.setRenderTarget(prevRT);
    renderer.setViewport(_savedVp);
    renderer.setScissor(_savedSc);
    renderer.setScissorTest(prevScissorTest);
    renderer.autoClear = prevAutoClear;
    renderer.toneMapping = prevTone;
  }

  // 方案二升级：两阶段视锥精准 KHR_parallel_shader_compile 异步预编译 + 单帧轻量预热
  // Round 51 首屏革命（重大更新 #1）：两段式多核并行渐进首屏架构
  // 1) 首帧仅让出生点正视野核心世界（地形/雪山/极光/河水/云杉林/木桥/河心平台与圣诞树/近岸许愿灯台）走 KHR_parallel_shader_compile 多核并行预编译 + 1 帧预热，
  //    暂缓出生点正背后 58m 的木屋(28 个 90KB CSM Shader)/背后雪径与篝火/42m+ 河心岛细小站点，将首屏冷编译 Program 数从 69 个直压至 ~24 个；
  // 2) 首帧就绪弹出「翻开圣诞书」后 60ms，立即在后台多核 compileAsync 分 3 组静默编译并秒速亮出剩余 8 组节点（玩家点进谷/转身前即 100% 就绪，零卡顿、零画质妥协）。
  let warmupFramesDone = 0;
  let _deferredCompileTargets = [];
  const isShotMode = qs.has('shot');
  const targetWarmupFrames = 1;
  const _progressiveMountGroups = (!noRender && !isShotMode) ? [
    [teddyNpc?.root, islandSnowman?.root, snowballGame?.root, christmasPostbox?.root, fireworkStation?.root].filter(Boolean),
    [cabinTrail?.root, snowCampfire?.root].filter(Boolean),
    [cabin?.root].filter(Boolean),
  ].filter((g) => g.length > 0) : [];
  let _progressiveMounted = _progressiveMountGroups.length === 0;
  function ensureAllProgressiveMounted() {
    if (_progressiveMounted) return;
    _progressiveMounted = true;
    for (const grp of _progressiveMountGroups) {
      for (const n of grp) {
        if (n && !n.visible && !snowValley?.indoor) n.visible = true;
      }
    }
    _stillShadowFrames = 0;
  }
  if (!noRender) {
    // 暂隐非首帧正视野的 8 组高变体对象（避免首帧 CSM 阴影贴图与 compileAsync 一次性爆破 45+ 个 90KB Shader）
    for (const grp of _progressiveMountGroups) {
      for (const n of grp) n.visible = false;
    }
    await tick('正在并行编译冬夜核心光影…', 0.95, { forceYield: false });
    camera.position.copy(player);
    fwd.set(Math.cos(yaw)*Math.cos(pitch), Math.sin(pitch), Math.sin(yaw)*Math.cos(pitch));
    camera.lookAt(player.x + fwd.x, player.y + fwd.y, player.z + fwd.z);
    camera.updateMatrixWorld(true);
    updateDayNight(snowValley.clockT * CYCLE);
    syncIndoorCulling(false);
    // 恢复暂隐状态（syncIndoorCulling 会把 outdoorNodes 全部设 visible=true）
    for (const grp of _progressiveMountGroups) {
      for (const n of grp) n.visible = false;
    }
    outdoorLightPool.update(camera.position, fwd, 1.0);
    if (typeof renderer.compileAsync === 'function' && !isShotMode) {
      try {
        scene.updateMatrixWorld(true);
        const _projScreen = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        const _initFrustum = new THREE.Frustum().setFromProjectionMatrix(_projScreen);
        const _tmpSphere = new THREE.Sphere();
        const _coreCompileList = [];
        const _seenMats = new Set();
        scene.traverseVisible((obj) => {
          if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return;
          if (!obj.material) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          let hasNewMat = false;
          for (const m of mats) {
            if (m && !_seenMats.has(m.uuid)) {
              hasNewMat = true;
              break;
            }
          }
          if (!hasNewMat) return;
          let inView = obj.frustumCulled === false || !obj.geometry;
          if (!inView) {
            if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
            const bs = obj.geometry.boundingSphere;
            if (!bs) {
              inView = true;
            } else {
              _tmpSphere.copy(bs).applyMatrix4(obj.matrixWorld);
              inView = _tmpSphere.radius > 45 || _initFrustum.intersectsSphere(_tmpSphere) || _tmpSphere.center.distanceToSquared(camera.position) < 35 * 35;
            }
          }
          if (!inView) {
            _deferredCompileTargets.push(obj);
            return;
          }
          for (const m of mats) { if (m) _seenMats.add(m.uuid); }
          _coreCompileList.push(obj);
        });
        const _coreProxy = {
          traverseVisible() {},
          traverse(cb) { for (let i = 0; i < _coreCompileList.length; i++) cb(_coreCompileList[i]); },
        };
        await Promise.race([
          renderer.compileAsync(_coreProxy, camera, scene),
          new Promise((r) => setTimeout(r, 1400)),
        ]);
      } catch (_) {}
    }
    markStage('compileAsync');
    await tick('正在预热首帧画面…', 0.98, { forceYield: false });
    for (let wf = 0; wf < targetWarmupFrames; wf++) {
      try {
        if (activeUseRefraction) {
          const prevShadowAuto = renderer.shadowMap.autoUpdate;
          renderer.shadowMap.autoUpdate = false;
          renderRefractionPass();
          renderer.shadowMap.autoUpdate = prevShadowAuto;
        }
        markStage('warm_afterRefr');
        syncCsmUniforms(false);
        syncPhase5Passes(false, 0.016 * wf);
        markStage('warm_beforeComposer');
        renderComposerWithStats();
        markStage('warm_afterComposer');
        if (csm.lights[0]?.shadow?.map?.texture) U.uCsmMap0.value = csm.lights[0].shadow.map.texture;
        if (csm.lights[1]?.shadow?.map?.texture) U.uCsmMap1.value = csm.lights[1].shadow.map.texture;
        const map2Lt = csm.lights[Math.min(2, Math.max(0, activeCsmCascades - 1))];
        if (map2Lt?.shadow?.map?.texture) U.uCsmMap2.value = map2Lt.shadow.map.texture;
      } catch (warmErr) {
        console.warn('[warmup] Postprocessing warmup failed, auto-downgrading to performance tier:', warmErr);
        try {
          aoPass.enabled = false;
          ssrPass.enabled = false;
          activeUseRefraction = false;
          qualityManager.setQuality('performance', { persist: false, silent: true });
          renderer.render(scene, camera);
        } catch (_) {}
        warmupFramesDone++;
        await tick('已自动适配兼容渲染模式…', 1.0);
        break;
      }
      warmupFramesDone++;
      await tick('正在预热首帧画面…', 0.96 + ((wf + 1) / targetWarmupFrames) * 0.04);
      markStage('warm_afterFinalTick');
    }
  }
  markStage('warmupAndCompile');
  startupTimings.totalLoadMs = Math.round(performance.now() - startupTimings.tStart);

  // 加载页展示期间挂起 3D 连续渲染，把 GPU 100% 让给加载动画；点击「进入」瞬间立即唤醒
  let lastT = performance.now();
  let loaderHolding = !!(
    !FAST_INIT_YIELD
    && !noRender
    && window.FirstSnowLoader
    && typeof window.FirstSnowLoader.isVisible === 'function'
    && window.FirstSnowLoader.isVisible()
  );

  // 方案三：进场前 5 秒低帧率自动保护看门狗（FPS Watchdog）
  const watchdog = {
    active: !FAST_INIT_YIELD && !noRender && !qs.has('noautoquality'),
    enteredAt: 0,
    samples: 0,
    dtSum: 0,
    triggered: false,
    action: null,
    measuredFps: null,
  };

  function wakeSceneFromLoader() {
    if (!loaderHolding && watchdog.enteredAt > 0) return;
    loaderHolding = false;
    lastT = performance.now();
    watchdog.enteredAt = lastT;
    watchdog.samples = 0;
    watchdog.dtSum = 0;
    // 确保玩家点进谷后最晚 1.5s 内全量渐进节点全部就绪
    window.setTimeout(() => ensureAllProgressiveMounted(), 1500);
    // 任务书：点击「翻开圣诞书 / 进入」后才解锁音频，进谷约 4 秒淡入主线探索 BGM
    ambientAudio.onEnterValley?.();
    if (!FAST_INIT_YIELD && !qs.has('shot')) {
      window.setTimeout(() => {
        titleParticlesFx.play();
      }, 320);
      window.setTimeout(() => {
        window.__story?.triggerOpening?.();
      }, 1200);
    }
  }
  if (window.FirstSnowLoader?.onDismiss) {
    window.FirstSnowLoader.onDismiss(wakeSceneFromLoader);
  }
  if (!loaderHolding) {
    watchdog.enteredAt = performance.now();
  }

  if (window.__merged) {
    window.__merged.getWalkBounds = () => ({ ...WALK_BOUNDS, clampCount: walkBoundsState.clampCount, lastClampedAt: walkBoundsState.lastClampedAt });
    window.__merged.getAutoDowngradeState = () => ({
      currentTier: qualityManager.getTier(),
      resScale: +resScale.toFixed(2),
      activeCsmCascades,
      bloomIntensity: bloomEffect.intensity,
      cooldown: +drsState.cooldown.toFixed(2),
      lowSec: +drsState.lowSec.toFixed(2),
      fallbackStage: drsState.fallbackStage,
      downgradeCount: drsState.downgradeCount,
      lastFps: drsState.lastFps,
      lastAction: drsState.lastAction,
      userManuallyPickedQuality,
      watchdog: { ...watchdog },
    });
    window.__merged.getStartupTelemetry = () => ({
      totalLoadMs: startupTimings.totalLoadMs,
      stagesMs: { ...startupTimings.stages },
      shadowBakeMode,
      terrainSegments: activeTerrainSeg,
      terrainVertices: terrainVertexCount,
      warmupFramesDone,
      targetWarmupFrames,
      detectedHardware: { ...hwDetect },
      initialResolvedTier,
      initialReason,
      loaderHolding,
      watchdog: { ...watchdog },
      drs: { ...drsState },
      currentQuality: qualityManager.getTier(),
      resScale: +resScale.toFixed(2),
      loaderState: window.FirstSnowLoader?.getState?.() || null,
    });
  }

  // Round 20: 室外可走雪谷软边界（完整包裹出生点/木屋/雪径/木桥/河心岛与全互动站，外侧留出 34~48m 自由雪地散步区，阻止跑上远山低模区）
  const WALK_BOUNDS = { cx: -6, cz: 124, rx: 92, rz: 58, maxElevationY: WATER_Y + 26 };
  const walkBoundsState = { lastToastAt: -99, lastClampedAt: 0, clampCount: 0 };

  function stepPlayerPhysics(dtStep) {
    const shPhys = window.__christmas?.getSharedState?.();
    if (cabin.getTelescopeState?.()?.active || shPhys?.shredTreeActive) return { ml: 0, speed: 0 };
    let mx = 0, mz = 0;
    if (keys.KeyW || keys.ArrowUp)   { mx += Math.cos(yaw); mz += Math.sin(yaw); }
    if (keys.KeyS || keys.ArrowDown) { mx -= Math.cos(yaw); mz -= Math.sin(yaw); }
    if (keys.KeyD || keys.ArrowRight){ mx -= Math.sin(yaw); mz += Math.cos(yaw); }
    if (keys.KeyA || keys.ArrowLeft) { mx += Math.sin(yaw); mz -= Math.cos(yaw); }
    const mJoy = mobileControls?.getMove?.();
    let joySprint = false;
    if (mJoy && (Math.abs(mJoy.x) > 0.04 || Math.abs(mJoy.y) > 0.04)) {
      mx += Math.cos(yaw) * mJoy.y - Math.sin(yaw) * mJoy.x;
      mz += Math.sin(yaw) * mJoy.y + Math.cos(yaw) * mJoy.x;
      joySprint = !!mJoy.sprint;
    }
    const ml = Math.hypot(mx, mz);
    let speed = 0;
    if (ml > 0 && !ridgeOrbit.active){
      const prevX = player.x;
      const prevZ = player.z;
      speed = (keys.ShiftLeft || keys.ShiftRight || joySprint) ? 8.0 : 3.6;
      const bqNow = bridgeSurfaceQuery(player.x, player.z);
      const dqNow = islandDeckQuery(player.x, player.z);
      const cpqNow = cabinPorchQuery(player.x, player.z);
      if (!snowValley.indoor && !bqNow && !dqNow && !cpqNow && terrainGroundAt(player.x, player.z) < WATER_Y - 0.05) speed *= 0.45;
      player.x += mx/ml*speed*dtStep;
      player.z += mz/ml*speed*dtStep;
      // 桥面护栏窄限位：仅在跨河桥段防止玩家侧滑掉下桥，中央通道与桥口衔接处 100% 畅通
      const dqAfter = islandDeckQuery(player.x, player.z);
      const bqAfter = bridgeSurfaceQuery(player.x, player.z);
      if (bqAfter && !dqAfter && bqAfter.u > 0.05 && bqAfter.u < 0.95) {
        const maxLat = bqAfter.halfW - 0.24;
        if (Math.abs(bqAfter.lat) > maxLat) {
          const clampedLat = clamp(bqAfter.lat, -maxLat, maxLat);
          player.x = bqAfter.centerX + bqAfter.perpX * clampedLat;
          player.z = bqAfter.centerZ + bqAfter.perpZ * clampedLat;
        }
      }
      // 河心木制观景平台外护栏与中心泥土树池碰撞（允许畅通进出木桥入口，并平滑绕树池散步）
      if (dqNow && !snowValley.indoor) {
        const dxI = player.x - dqNow.cx, dzI = player.z - dqNow.cz;
        const distI = Math.hypot(dxI, dzI);
        const dqCur = islandDeckQuery(player.x, player.z);
        const minPlanterDist = dqNow.planterR + 0.46;
        if (distI < minPlanterDist && distI > 1e-4) {
          player.x = dqNow.cx + (dxI / distI) * minPlanterDist;
          player.z = dqNow.cz + (dzI / distI) * minPlanterDist;
        }
        const angI = Math.atan2(dzI, dxI);
        const dEntry = Math.abs(Math.atan2(Math.sin(angI - islandDeckInfo.entryAngle), Math.cos(angI - islandDeckInfo.entryAngle)));
        const maxR = (dqCur ? dqCur.edgeDist : islandDeckInfo.deckR * Math.cos(Math.PI / 8)) - 0.55;
        if (dEntry >= 0.24 && distI > maxR && distI > 1e-4) {
          player.x = dqNow.cx + (dxI / distI) * maxR;
          player.z = dqNow.cz + (dzI / distI) * maxR;
        }
      }
      // 室外可走边界平滑包络钳制 + 海拔上限拦截（沿边界顺滑滑行，12s 冷却温和提示）
      if (!snowValley.indoor && !bqAfter && !dqAfter) {
        let clamped = false;
        const nx = (player.x - WALK_BOUNDS.cx) / WALK_BOUNDS.rx;
        const nz = (player.z - WALK_BOUNDS.cz) / WALK_BOUNDS.rz;
        const u = Math.hypot(nx, nz);
        if (u > 1.0) {
          const inv = 1.0 / u;
          player.x = WALK_BOUNDS.cx + (player.x - WALK_BOUNDS.cx) * inv;
          player.z = WALK_BOUNDS.cz + (player.z - WALK_BOUNDS.cz) * inv;
          clamped = true;
        }
        const newGroundY = terrainGroundAt(player.x, player.z);
        if (newGroundY > WALK_BOUNDS.maxElevationY) {
          const prevGroundY = terrainGroundAt(prevX, prevZ);
          if (prevGroundY <= WALK_BOUNDS.maxElevationY) {
            player.x = prevX;
            player.z = prevZ;
          } else {
            // 若已在高坡，向山谷中心平滑回拉
            player.x += (WALK_BOUNDS.cx - player.x) * 0.08;
            player.z += (WALK_BOUNDS.cz - player.z) * 0.08;
          }
          clamped = true;
        }
        if (clamped) {
          const nowS = performance.now() * 0.001;
          walkBoundsState.clampCount += 1;
          walkBoundsState.lastClampedAt = +nowS.toFixed(2);
          if ((nowS - walkBoundsState.lastToastAt) >= 12.0) {
            walkBoundsState.lastToastAt = nowS;
            window.__merged?.toast?.('远处风雪太深，还是留在山谷暖灯附近漫游吧');
          }
        }
      }
    }

    // gravity, landing, downhill ground-stick
    player.vy -= 22*dtStep;
    player.y += player.vy*dtStep;
    const floor = (snowValley.indoorFloor ?? groundAt(player.x, player.z)) + EYE;
    if (player.y <= floor){
      player.y = floor; player.vy = 0; player.grounded = true;
    } else if (player.grounded && player.vy <= 0 && player.y - floor < 0.7){
      player.y = floor; player.vy = 0;
    } else {
      player.grounded = false;
    }
    // 木桥坐标与桥中央停留剧情触发器（无需新增点击）
    const bqStory = !snowValley.indoor ? bridgeSurfaceQuery(player.x, player.z) : null;
    if (!stepPlayerPhysics._bridge) {
      stepPlayerPhysics._bridge = { onBridge: false, midStay: 0, lastCrossAt: -99, lastPauseAt: -99 };
    }
    const bs = stepPlayerPhysics._bridge;
    if (bqStory && bqStory.u > 0.14 && bqStory.u < 0.86) {
      const nowS = performance.now() * 0.001;
      if (!bs.onBridge && (nowS - bs.lastCrossAt) > 14) {
        bs.onBridge = true;
        bs.lastCrossAt = nowS;
        window.__story?.trigger?.('bridge_cross');
      }
      if (bqStory.u >= 0.36 && bqStory.u <= 0.64 && speed < 0.3) {
        bs.midStay += dtStep;
        if (bs.midStay >= 1.8 && (nowS - bs.lastPauseAt) > 16) {
          bs.lastPauseAt = nowS;
          bs.midStay = 0;
          window.__story?.trigger?.('bridge_pause');
        }
      } else {
        bs.midStay = Math.max(0, bs.midStay - dtStep * 1.5);
      }
    } else if (!bqStory) {
      bs.onBridge = false;
      bs.midStay = 0;
    }

    return { ml, speed };
  }
  window.__dbg.stepPlayerPhysics = stepPlayerPhysics;

  // ── 手机端横屏多点触控系统（仅检测为手机端时独立挂载；电脑端完全不加载移动 HUD，保持原版纯净体验） ────
  const mobileControls = isMobileMode ? createMobileControls({
    canvas: renderer.domElement,
    onLookDelta: (dx, dy) => {
      if (ridgeOrbit.active) return;
      const rdx = Number(dx) || 0;
      const rdy = Number(dy) || 0;
      if (Math.hypot(rdx, rdy) > 120) {
        dragLookSpikeDrops += 1;
        return;
      }
      const cdx = clamp(rdx, -48, 48);
      const cdy = clamp(rdy, -48, 48);
      rigLock = false;
      // 同向直觉滑动：往左滑视角左转、往右滑右转、往上滑抬头（与鼠标锁定完全一致）
      targetYaw += cdx * 0.0115 * lookSensitivity;
      targetPitch = clamp(targetPitch - cdy * 0.0092 * lookSensitivity, -1.42, 1.42);
      yawBase = targetYaw;
    },
    onInteract: () => {
      if (snowValley.indoor) {
        const hitAct = window.__christmas?.interactCenter?.();
        if (hitAct) return;
      }
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
    },
    onJump: () => {
      if (player.grounded) {
        player.vy = 7.4;
        player.grounded = false;
      }
    },
    onBreath: () => {
      renderer.domElement.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }));
    },
    onSnowballStart: () => snowballGame?.startCharge?.(),
    onSnowballRelease: () => { if (snowballGame?.isCharging?.()) snowballGame.releaseCharge(); },
    onEscape: () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    },
    onAction: (act) => {
      switch (act) {
        case 'tree-form': treeActions.toggleForm(); break;
        case 'tree-morph': treeActions.cycleShape(); break;
        case 'tree-heart': treeActions.heartShy(); break;
        case 'tree-theme': treeActions.nextTheme(); break;
        case 'tree-fw': treeActions.toggleFireworks(); break;
        case 'tree-gesture': toggleGestureMode(); break;
        case 'tree-photo': triggerPhotoUpload(); break;
        case 'polaroid': polaroidCamera.toggle(); break;
        case 'echo': triggerEchoShout(); break;
        case 'snowman-outfit': islandSnowman?.cycleOutfit?.(); break;
        case 'ridge': document.getElementById('ridge-free-button')?.click(); break;
        case 'exit-cabin': if (snowValley.indoor) snowValley.toggleDoor?.(); break;
        case 'quality':
          userManuallyPickedQuality = true;
          qualityManager.cycleQuality({ persist: true, silent: false });
          break;
        case 'quality:performance':
        case 'quality:high':
        case 'quality:cinematic': {
          const nextTier = act.slice(8);
          userManuallyPickedQuality = true;
          qualityManager.setQuality(nextTier, { persist: true, silent: false });
          break;
        }
        case 'bgm:prev': window.__fsvBgmActions?.prev?.(); break;
        case 'bgm:next': window.__fsvBgmActions?.next?.(); break;
        case 'bgm:loop': window.__fsvBgmActions?.cycleLoop?.(); break;
        case 'bgm:mute': window.__fsvBgmActions?.toggleMute?.(); break;
        default: break;
      }
    },
    isOverlayActive: () => {
      const sh = window.__christmas?.getSharedState?.();
      return !!(
        sh?.diaryOpen || sh?.snowglobeOpen || sh?.shredTreeActive || sh?.bouquetOpen
        || window.__teddyDialogOpen || window.__wishDialogOpen
        || window.__postboxDialogOpen || window.__fireworkDialogOpen
        || window.__polaroidDialogOpen || photoPreviewOpen
        || !!snowCampfire?.isPanelOpen?.() || !!window.__campfirePanelOpen
        || !!window.__storyModalOpen
      );
    },
    isTelescopeActive: () => !!cabin.getTelescopeState?.()?.active,
    isBackVisible: () => !!(
      ridgeOrbit.active
      || gestureActive
      || cabin.getTelescopeState?.()?.active
      || islandTree.getFocusState?.()?.active
    ),
    onTelescopeZoomDelta: (delta) => {
      const st = cabin.getTelescopeState?.();
      if (st?.active && typeof window.__christmas?.setTelescopeZoom === 'function') {
        window.__christmas.setTelescopeZoom((st.zoom || 1.8) + delta);
      }
    },
    getPromptState: () => {
      const p1 = document.getElementById('interact-prompt');
      if (p1 && p1.classList.contains('is-visible') && p1.textContent) return { text: p1.textContent };
      const p2 = document.getElementById('door-hint');
      if (p2 && p2.classList.contains('is-visible') && p2.textContent) return { text: p2.textContent };
      const p3 = document.getElementById('tree-prompt');
      if (p3 && p3.classList.contains('is-visible') && p3.textContent) return { text: p3.textContent };
      return { text: '' };
    },
  }) : null;
  window.__mobileControls = mobileControls;
  if (mobileControls?.setQualityUI) {
    mobileControls.setQualityUI(qualityManager.getTier());
  }
  window.__fsvBgmActions?.syncUI?.();
  if (mobileControls?.setMuteUI && window.__fsvBgmActions?.isMuted) {
    mobileControls.setMuteUI(window.__fsvBgmActions.isMuted());
  }

  // ── 帧时间分位数（P50 / P95 / P99，零 GC 环形缓冲）+ LongTask 监测（状态变量已在 getQualityTelemetry 前提前声明）─
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const ltObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          longTaskStats.count += 1;
          if (entry.duration > longTaskStats.maxMs) longTaskStats.maxMs = +entry.duration.toFixed(1);
        }
      });
      ltObs.observe({ type: 'longtask', buffered: true });
    } catch (_) {}
  }
  function recordFrameTime(ms) {
    frameMsRing[frameRingIdx] = ms;
    frameRingIdx = (frameRingIdx + 1) % FRAME_RING_LEN;
    if (frameRingFilled < FRAME_RING_LEN) frameRingFilled += 1;
  }
  function computeFramePercentiles() {
    if (frameRingFilled < 5) return lastFrameStats;
    const sub = frameMsSorted.subarray(0, frameRingFilled);
    for (let i = 0; i < frameRingFilled; i++) sub[i] = frameMsRing[i];
    sub.sort();
    const pick = (q) => +sub[Math.min(frameRingFilled - 1, Math.floor(frameRingFilled * q))].toFixed(1);
    lastFrameStats = { p50: pick(0.50), p95: pick(0.95), p99: pick(0.99) };
    return lastFrameStats;
  }

  // ── 静止节能降频（低配无操作 > 3s 平滑降 30fps 控温防降频）+ WebGL 上下文丢失自救 ──
  let lastUserInputAt = performance.now();
  let idleFrameToggle = false;
  let prevFrameIdleSkipped = false;
  const markUserActive = () => {
    lastUserInputAt = performance.now();
    isIdleThrottled = false;
  };
  for (const evName of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) {
    window.addEventListener(evName, markUserActive, { passive: true, capture: true });
  }
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLostCount += 1;
    if (qualityManager.getTier() !== 'performance') {
      qualityManager.setQuality('performance', { persist: false, silent: true });
    }
    resScale = Math.min(resScale, 0.72);
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    syncRenderTargets();
    window.__merged?.toast?.('显卡上下文已恢复，已自动切换流畅低载模式以保稳定');
  }, false);

  const _lastShadowCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  let _lastShadowYaw = 999;
  const _lastRefrCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  let _lastRefrYaw = 999;
  let _lastRefrPitch = 999;
  const uiLayerEl = document.querySelector('.ui-layer');
  const _scopeEyeW = new THREE.Vector3();
  const _scopeTargetW = new THREE.Vector3();
  let frames = 0, fpsT = performance.now();
  const fpsProbe = qs.has('fps');
  const shotOnce = qs.has('shot');
  let shotFrames = 0;
  let _lastMobileIndoorHoverAt = 0;
  let bobPhase = 0, bobAmp = 0;
  function syncCrosshairAndAim(nowMs) {
    const shUI = window.__christmas?.getSharedState?.();
    const modalActive = !!(
      (shUI && (shUI.diaryOpen || shUI.snowglobeOpen || shUI.telescopeActive || shUI.shredTreeActive || shUI.bouquetOpen))
      || window.__teddyDialogOpen || window.__wishDialogOpen
      || window.__postboxDialogOpen || window.__fireworkDialogOpen
      || window.__polaroidDialogOpen || window.__polaroidActive
      || photoPreviewOpen || !!window.__campfirePanelOpen
    );
    const loadVisible = !!(document.getElementById('load') && window.FirstSnowLoader?.isVisible?.());
    const mobileAimVisible = !!(mobileControls?.enabled && !loadVisible && !ridgeOrbit.active && !modalActive);
    const showCrosshair = ((pointerLocked || crosshairPreview) && !ridgeOrbit.active && !modalActive) || mobileAimVisible;
    if (crosshairEl) crosshairEl.classList.toggle('is-visible', showCrosshair);
    if (mobileAimVisible && snowValley.indoor && (nowMs - (_lastMobileIndoorHoverAt || 0)) > 110) {
      _lastMobileIndoorHoverAt = nowMs;
      window.__christmas?.refreshCenterHover?.();
    }
    return { modalActive, shUI };
  }

  // ── Round 52：电影级景深零 readPixels 场景感知自动对焦 ─────────────────────
  let dofFocusCur = 14.0, dofStrengthCur = r52Enabled ? 1.0 : 0.0, dofRangeCur = 1.0, dofNearCur = 1.0;
  let dofFocusOverride = null, dofStrengthOverride = null;
  const _dofRayRel = new THREE.Vector3();
  const DOF_PROBE_STEPS = [3, 6, 10, 15, 22, 32];
  const _dofLandmarks = [];
  let _dofLandmarksBuilt = false;
  function _buildDofLandmarks() {
    _dofLandmarksBuilt = true;
    _dofLandmarks.length = 0;
    const add = (x, z, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      _dofLandmarks.push({ x, y: Number.isFinite(y) ? y : groundAt(x, z), z });
    };
    add(CABIN_SITE.x, CABIN_SITE.z, groundAt(CABIN_SITE.x, CABIN_SITE.z) + 2.4);
    add(ISL.x, ISL.z, (islandDeckInfo?.deckY ?? 1.2) + 2.6);
    add(bridgeMidPos.x, bridgeMidPos.z, bridgeMidPos.y + 0.8);
    if (smAnchor) add(smAnchor.x, smAnchor.z, (islandDeckInfo?.deckY ?? 1.2) + 1.1);
    if (pbAnc) add(pbAnc.x, pbAnc.z, (islandDeckInfo?.deckY ?? 1.2) + 1.3);
    if (cabinTrail?.signPos) add(cabinTrail.signPos.x, cabinTrail.signPos.z, cabinTrail.signPos.y + 1.5);
  }
  function updateDofAutoFocus(dt, { indoor = false, scopeActive: scopeOn = false, shredActive = false, snap = false } = {}) {
    const suspended = !r52Enabled || isAnyOverlayOpen()
      || window.__papercraftBookOpen || window.__snowglobeModalOpen || window.__bouquetModalOpen || window.__snowPotModalOpen
      || window.__polaroidActive || scopeOn || shredActive
      || (seamlessFx?.getState?.()?.mode && seamlessFx.getState().mode !== 'idle');
    let targetFocus = 12.5, targetStrength = 1.0, targetRange = 1.0, targetNear = 1.0;
    if (suspended) {
      targetFocus = Math.max(2.8, Math.min(32.0, dofFocusCur));
      targetStrength = 0.0;
    } else if (indoor) {
      targetFocus = 3.8; targetStrength = 0.22; targetRange = 1.45; targetNear = 0.35;
    } else {
      if (!_dofLandmarksBuilt) _buildDofLandmarks();
      let bestHit = Infinity;
      for (let i = 0; i < _dofLandmarks.length; i++) {
        const lm = _dofLandmarks[i];
        _dofRayRel.set(lm.x - camera.position.x, lm.y - camera.position.y, lm.z - camera.position.z);
        const dist = _dofRayRel.length();
        if (dist < 2.5 || dist > 28.0) continue;
        if (_dofRayRel.dot(fwd) > 0.90 * dist && dist < bestHit) bestHit = dist;
      }
      if (bestHit < Infinity) {
        targetFocus = bestHit;
      } else {
        // 快速 6 步地形射线探测：沿前向视线求与雪地/山体的首个交点，否则回落 15m
        let prevT = 0;
        let prevRel = camera.position.y - fine.sample(camera.position.x, camera.position.z);
        let hitT = 0;
        for (let i = 0; i < DOF_PROBE_STEPS.length; i++) {
          const t = DOF_PROBE_STEPS[i];
          const px = camera.position.x + fwd.x * t;
          const pz = camera.position.z + fwd.z * t;
          const rel = (camera.position.y + fwd.y * t) - fine.sample(px, pz);
          if (rel <= 0) {
            const denom = prevRel - rel;
            hitT = denom > 1e-5 ? prevT + (t - prevT) * (prevRel / denom) : t;
            break;
          }
          prevT = t; prevRel = rel;
        }
          targetFocus = hitT > 0 ? hitT : 12.5;
        }
      // 近/站桥面时，顺山谷平视取 10.5–13.5m 甜点焦段，让木桥面与近灯笼整片锐利、远林雪山奶油般渐虚
      const bdx = camera.position.x - bridgeMidPos.x;
      const bdz = camera.position.z - bridgeMidPos.z;
      const nearBridge = (bdx * bdx + bdz * bdz) <= 16.0 * 16.0;
      if (!(nearBridge && fwd.y <= 0.20)) {
        targetFocus = Math.max(2.8, Math.min(24.0, targetFocus));
      }
      if (fwd.y > 0.20) {
        const skyK = sstep(0.20, 0.45, fwd.y);
        targetStrength = lerp(1.0, 0.14, skyK);
        targetFocus = Math.max(targetFocus, 36.0);
      } else if (nearBridge) {
        targetFocus = Math.max(10.5, Math.min(13.5, targetFocus));
      }
      targetRange = targetFocus < 9.5 ? 0.80 : 1.0;
      targetNear = 1.0;
    }
    const step = snap ? 1 : (1 - Math.exp(-6.0 * Math.max(0.001, dt || 0.016)));
    dofFocusCur += (targetFocus - dofFocusCur) * step;
    dofStrengthCur += (targetStrength - dofStrengthCur) * step;
    dofRangeCur += (targetRange - dofRangeCur) * step;
    dofNearCur += (targetNear - dofNearCur) * step;
    const effFocus = dofFocusOverride != null ? dofFocusOverride : dofFocusCur;
    const effStrength = dofStrengthOverride != null ? dofStrengthOverride : dofStrengthCur;
    const tierDofAllowed = !r54Enabled || (qualityManager?.getPreset?.()?.dof?.enabled !== false);
    dofPass.setRuntimeParams({
      focusDist: effFocus,
      strengthScale: effStrength,
      focusRangeScale: dofRangeCur,
      nearScale: dofNearCur,
      enabled: r52Enabled && tierDofAllowed && effStrength > 0.01,
    });
  }

  renderer.setAnimationLoop(() => {
    if (shotOnce && shotFrames > 0) return;
    // 手机触控 HUD 与屏幕中心瞄准点始终同步（即使主循环因弹窗/加载页/节能休眠也不延迟）
    const nowLoopTop = performance.now();
    if (isMobileMode && nowLoopTop - _lastVpCheckAt > 220) {
      _lastVpCheckAt = nowLoopTop;
      const curVp = getViewportWH();
      if (Math.abs(curVp.w - _lastSyncedVpW) >= 2 || Math.abs(curVp.h - _lastSyncedVpH) >= 2) {
        handleViewportResize();
      }
    }
    mobileControls?.update?.();
    const { modalActive: modalActiveTop, shUI } = syncCrosshairAndAim(nowLoopTop);
    // 立体书弹窗打开或切走浏览器标签页时彻底休眠主场景循环，零 CPU/GPU 后台争抢
    if ((window.__papercraftBookOpen || window.__snowglobeModalOpen || window.__bouquetModalOpen || window.__snowPotModalOpen || document.hidden) && !shotOnce) {
      lastT = performance.now();
      return;
    }
    // 加载页展示且已完成 3 帧预热时暂停后台 3D 连续渲染，零 GPU 争抢
    if (loaderHolding) {
      if (!document.getElementById('load') || !window.FirstSnowLoader?.isVisible?.()) {
        wakeSceneFromLoader();
      } else {
        lastT = performance.now();
        return;
      }
    }
    // 静止节能降频：流畅档且超过 9 秒无交互/移动/过场动画时跳过偶数帧，避免短暂停顿看风景误触发 30fps 降频
    const nowPre = performance.now();
    const mJoyIdle = mobileControls?.getMove?.();
    const r17Active = !!story3D.isR17Active?.();
    const canIdlePace = !shotOnce && !fpsProbe && !watchdog.active && !r17Active
      && qualityManager.getTier() === 'performance'
      && (nowPre - lastUserInputAt) > 9000
      && (!mJoyIdle || (Math.abs(mJoyIdle.x) < 0.04 && Math.abs(mJoyIdle.y) < 0.04))
      && !keys.KeyW && !keys.KeyS && !keys.KeyA && !keys.KeyD && !keys.ArrowUp && !keys.ArrowDown && !keys.ArrowLeft && !keys.ArrowRight;
    if (canIdlePace) {
      isIdleThrottled = true;
      idleFrameToggle = !idleFrameToggle;
      if (idleFrameToggle) {
        prevFrameIdleSkipped = true;
        return;
      }
    } else {
      isIdleThrottled = false;
    }
    shotFrames++;
    if (fpsProbe && ++frames % 120 === 0){
      const now2 = performance.now();
      console.log('FPS', (120000/(now2 - fpsT)).toFixed(1));
      fpsT = now2;
    }
    const now = performance.now();
    const t = (now - t0)/1000;
    const rawDt = Math.max(0.001, (now - lastT) / 1000);
    const dt = Math.min(rawDt, 0.05);
    const measureDt = Math.min(rawDt, 0.5);
    const skipPerfSample = isIdleThrottled || prevFrameIdleSkipped;
    prevFrameIdleSkipped = false;
    lastT = now;
    U.uTime.value = t;
    gradeEffect.uniforms.get('uT').value = t;
    seasonClock = snowValley.clockT * CYCLE;
    updateDayNight(seasonClock);
    snowValley.update(dt, t, now);
    story3D.update(dt, t, {
      playerPos: player,
      indoor: !!snowValley.indoor,
      telescopeActive: !!(snowValley.indoor && cabin.getTelescopeState?.()?.active),
    });
    // 午夜 00:00 顺时针跨零点「初雪钟声」自动彩蛋
    if (lastClockT > 0.92 && snowValley.clockT < 0.08 && (t - lastMidnightAt) > 15.0) {
      lastMidnightAt = t;
      triggerMidnightEasterEgg();
    }
    lastClockT = snowValley.clockT;
    if (auroraPulseBoost > 0) {
      auroraPulseBoost = Math.max(0, auroraPulseBoost - dt * 0.36);
      U.uAurora.value = Math.min(2.6, U.uAurora.value + auroraPulseBoost);
    }

    // 同步未锁定引导提示（准星与手机端瞄准点已在帧顶 syncCrosshairAndAim 完成同步）
    const modalActive = modalActiveTop;
    if (lockHintEl) {
      const immersive = !!uiLayerEl?.classList.contains('is-immersive');
      lockHintEl.classList.toggle('is-visible', !pointerLocked && !crosshairPreview && !ridgeOrbit.active && !modalActive && !immersive);
    }

    // 帧率无关指数阻尼平滑朝向（消除帧时间微抖导致的阶梯顿挫，且拖拽态同步高跟手）
    const touchLooking = !!(isMobileMode && mobileControls?.isLooking?.());
    if (touchLooking) cancelSkyPitchAssist();
    if (r17SkyPitchAssist.active && !modalActive && !ridgeOrbit.active) {
      targetPitch += (r17SkyPitchAssist.goalPitch - targetPitch) * (1 - Math.exp(-2.1 * dt));
      if (Math.abs(r17SkyPitchAssist.goalPitch - targetPitch) < 0.004) r17SkyPitchAssist.active = false;
    }
    const lookRate = (pointerLocked || touchLooking) ? 42 : (dragLook.active ? 30 : 14);
    const lookSmooth = 1 - Math.exp(-lookRate * dt);
    yaw   += (targetYaw - yaw) * lookSmooth;
    pitch += (targetPitch - pitch) * lookSmooth;

    // Round 17 动作 5：剧情模式室外发呆 >22 秒轻敲天空纸面提醒（R17 演出进行中绝不打断）
    if (!modalActive && !snowValley.indoor && !r17Active && (now - lastUserInputAt) > 22000) {
      const stIdle = storyEngine.getState?.();
      if (stIdle?.enabled && !stIdle.endingChoice) {
        storyEngine.triggerR17TapIfReady?.('idle_22s');
      }
    }

    // walk: WASD / arrows, shift to sprint, slower wading in the river
    const { ml, speed } = stepPlayerPhysics(dt);

    // 五阶段渐进 BGM 与拟真环境音效（脚步材质区分雪地咯吱 vs 木桥/木屋地板）
    ambientAudio.update(dt, {
      indoor: !!snowValley.indoor,
      onBridge: !!stepPlayerPhysics._bridge?.onBridge,
      moveSpeed: ml > 0 ? speed : 0,
      grounded: !!player.grounded,
      windStrength: snowValley.weather?.wind ?? 0.45,
    });

    // head bob while walking + idle breathing
    const moving = ml > 0 && player.grounded;
    bobAmp += ((moving ? 0.045 : 0) - bobAmp)*Math.min(dt*8, 1);
    bobPhase += speed*dt*2.2;
    const bobY = Math.sin(bobPhase)*bobAmp + Math.sin(t*0.45)*0.012;

    camera.position.set(player.x, player.y + bobY, player.z);
    fwd.set(Math.cos(yaw)*Math.cos(pitch), Math.sin(pitch), Math.sin(yaw)*Math.cos(pitch));
    camera.lookAt(camera.position.x + fwd.x, camera.position.y + fwd.y, camera.position.z + fwd.z);

    // ridge free camera overrides the first-person rig while it is active
    const scope = cabin.getTelescopeState?.();
    const scopeActive = !!(snowValley.indoor && scope && scope.active);
    const shredInspectActive = !!(snowValley.indoor && shUI && shUI.shredTreeActive);
    if (ridgeOrbit.active) {
      const r = ridgeOrbit;
      r.pitch = clamp(r.pitch, -0.55, 0.42);
      const cp = Math.cos(r.pitch);
      const cx = r.target.x + Math.cos(r.yaw) * cp * r.radius;
      const cz = r.target.z + Math.sin(r.yaw) * cp * r.radius;
      let cy = r.target.y + Math.sin(r.pitch) * r.radius;
      const minY = groundAt(cx, cz) + 2.4;
      if (cy < minY) cy = minY;
      camera.position.set(cx, cy, cz);
      camera.lookAt(r.target.x, r.target.y, r.target.z);
      camera.getWorldDirection(fwd);
      moteCenterU.value.set(cx, Math.max(cy, 3.0), cz);
    } else if (scopeActive) {
      // 望远镜实景眺望：动态精准对准天空圣诞老人驯鹿雪橇（零每帧 GC 分配）
      const eyeW = cabin.root.localToWorld(_scopeEyeW.set(1.85, 3.8, -3.4));
      const santaPos = window.__merged?.getSantaWorldPos?.();
      if (santaPos) _scopeTargetW.set(santaPos.x + 18, santaPos.y + 2, santaPos.z);
      else _scopeTargetW.set(12, 378, -460);
      const baseDir = _scopeTargetW.sub(eyeW).normalize();
      const zoomScale = 1.0 / Math.max(1.0, scope.zoom || 1.8);
      const baseYaw = Math.atan2(baseDir.z, baseDir.x) + scope.yawOffset * zoomScale + Math.sin(t * 0.65) * 0.0012 * zoomScale;
      const basePitch = Math.asin(clamp(baseDir.y, -0.78, 0.78)) + scope.pitchOffset * zoomScale + Math.cos(t * 0.52) * 0.0010 * zoomScale;
      camera.position.copy(eyeW);
      fwd.set(Math.cos(baseYaw) * Math.cos(basePitch), Math.sin(basePitch), Math.sin(baseYaw) * Math.cos(basePitch));
      camera.lookAt(eyeW.x + fwd.x, eyeW.y + fwd.y, eyeW.z + fwd.z);
      const desiredFov = clamp(scope.targetFov || 26, 6, 42);
      if (Math.abs(camera.fov - desiredFov) > 0.04) {
        camera.fov += (desiredFov - camera.fov) * Math.min(1, dt * 10);
        if (Math.abs(camera.fov - desiredFov) < 0.05) camera.fov = desiredFov;
        camera.updateProjectionMatrix();
      }
    } else if (shredInspectActive) {
      // Module B：碎纸照片树手办微距特写相机平滑推进（复用主渲染器与主相机，退出时无损还原原玩家位姿）
      const macroPose = window.__christmas?.getShredTreeMacroCamera?.();
      if (macroPose) {
        if (!window.__shredMacroCamInit) {
          window.__shredMacroCamPos = camera.position.clone();
          window.__shredMacroCamLook = camera.position.clone().add(fwd);
          window.__shredMacroCamInit = true;
        }
        const k = Math.min(1, dt * 7.5);
        window.__shredMacroCamPos.lerp(macroPose.pos, k);
        window.__shredMacroCamLook.lerp(macroPose.look, k);
        camera.position.copy(window.__shredMacroCamPos);
        camera.lookAt(window.__shredMacroCamLook);
        camera.getWorldDirection(fwd);
        const targetFov = macroPose.fov || 44;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov += (targetFov - camera.fov) * k;
          if (Math.abs(camera.fov - targetFov) < 0.08) camera.fov = targetFov;
          camera.updateProjectionMatrix();
        }
      }
    } else {
      window.__shredMacroCamInit = false;
      const seamlessHandled = seamlessFx.applyCamera(camera, fwd, dt);
      const needFovRestore = r52Enabled
        ? Math.abs(camera.fov - BASE_ROAM_FOV) > 0.05
        : camera.fov < BASE_ROAM_FOV - 0.2;
      if (!seamlessHandled && needFovRestore) {
        camera.fov += (BASE_ROAM_FOV - camera.fov) * Math.min(1, dt * 8);
        if (Math.abs(camera.fov - BASE_ROAM_FOV) < 0.15) camera.fov = BASE_ROAM_FOV;
        camera.updateProjectionMatrix();
      }
    }

    moteCenterU.value.set(player.x, Math.max(player.y, 3.0), player.z);
    updateIslandTreeSystem(dt, t);

    // 电影摄影机人眼自适应曝光 (Eye Adaptation)：跨越木屋门廊瞬间模拟瞳孔明暗过渡 + 仰望天穹自然收光圈
    const facing = Math.max(fwd.dot(SUN_DIR), 0);
    const useIndoorRender = snowValley.indoor && !scopeActive;
    if (typeof window.__prevIndoorExp !== 'boolean') window.__prevIndoorExp = useIndoorRender;
    if (window.__prevIndoorExp !== useIndoorRender) {
      window.__prevIndoorExp = useIndoorRender;
      // 室外雪夜进温暖木屋：瞳孔瞬间微过曝再收紧；暖木屋出漆黑雪夜：瞳孔短暂偏暗再逐渐适应星光
      if ((U.uCinematicOptics?.value ?? 0) > 0.5) {
        exposure = useIndoorRender ? Math.min(1.05, exposure + 0.16) : Math.max(0.55, exposure - 0.16);
      }
    }
    const skyPitchComp = (!useIndoorRender && (U.uCinematicOptics?.value ?? 0) > 0.5)
      ? (1.0 - clamp(fwd.y, -0.35, 0.75) * 0.14 * clamp(U.uSunDir.value.y * 2.5 + 0.2, 0.15, 1.0))
      : 1.0;
    const r17ShadowDark = useIndoorRender ? 0 : (story3D.getSkyShadowDarkness?.() || 0);
    const target = useIndoorRender
      ? 0.74
      : (exposureBase * skyPitchComp / (1 + 1.45*Math.pow(facing, 3))) * snowValley.exposureFactor * (1.0 - r17ShadowDark * 0.42);
    const adaptRate = useIndoorRender ? Math.min(1, dt * 3.8) : Math.min(1, dt * 2.4);
    exposure += (target - exposure) * adaptRate;
    gradeEffect.uniforms.get('uExposure').value = exposure;

    // pass 1: refraction source (临时挂起 shadowMap 更新避免重复渲染 3 级 CSM 阴影)
    syncIndoorCulling(useIndoorRender);
    if (!useIndoorRender) outdoorLightPool.update(camera.position, fwd, dt);
    cabin.root.visible = !scopeActive;
    if (!noRender && !window.__papercraftBookOpen && !window.__snowglobeModalOpen && !window.__bouquetModalOpen && !window.__snowPotModalOpen){
      const frameT0 = performance.now();
      if (!useIndoorRender) {
        // Round 46 P1: 折射 Pass 冰河冻结/仰天视锥早退 + 静置延帧（流畅档关闭；高画质动时奇帧刷新、静置每 4 帧刷新，零画面损失）
        const riverFrozen = (waterMat?.uniforms?.uIceOn?.value ?? 0) > 0.5;
        const skyLookAway = fwd.y > 0.36 && camera.position.y > 0.8;
        if (activeUseRefraction && !riverFrozen && !skyLookAway) {
          const baseRefrSkip = qualityManager.getPreset().refractionSkip || 1;
          const camStill =
            camera.position.distanceToSquared(_lastRefrCamPos) < 0.0005 &&
            Math.abs(yaw - _lastRefrYaw) < 0.002 &&
            Math.abs(pitch - _lastRefrPitch) < 0.002;
          // Round 57w3: 动相机隔帧更新极简折射深度缓冲（兼顾顺滑 55+ FPS 与无错位），静置降至每 16 帧刷新一次消除抖动
          const refrSkip = r57WaterEnabled
            ? ((camStill && shotFrames > 4) ? 16 : 2)
            : ((baseRefrSkip > 1 && camStill && shotFrames > 6) ? 4 : baseRefrSkip);
          const refrPhase = refrSkip > 1 ? 1 : 0;
          if (shotFrames % refrSkip === refrPhase || shotFrames <= 2) {
            const prevShadowAuto = renderer.shadowMap.autoUpdate;
            renderer.shadowMap.autoUpdate = false;
            renderRefractionPass();
            renderer.shadowMap.autoUpdate = prevShadowAuto;
            _lastRefrCamPos.copy(camera.position);
            _lastRefrYaw = yaw;
            _lastRefrPitch = pitch;
          }
        }
        // pass 2 准备：判定本帧是否跳过 CSM 阴影重绘（静止 4 帧彻底冻结；移动期错峰）
      }

      // pass 2: composer (RenderPass + CSM -> N8AO -> SSR -> Volumetric -> Bloom -> AgX) to screen
      syncPhase5Passes(useIndoorRender, t);
      let restoreShadowAuto = null;
      let skipShadowThisFrame = false;
      const freezeR17Shadows = r17Active && qualityManager.getTier() === 'performance';
      if (!useIndoorRender) {
        if (shotFrames > 4) {
          const camDistSq = camera.position.distanceToSquared(_lastShadowCamPos);
          const yawDiff = Math.abs(yaw - _lastShadowYaw);
          const sunMoved = SUN_DIR.distanceToSquared(_lastFarCsmSun) > 0.00008;
          const snowmanMoving = islandSnowman?.getState?.()?.state !== 'standing';
          const isSceneStill = camDistSq < 0.00025 && yawDiff < 0.012 && !sunMoved && !snowmanMoving && !fwShow.on && !r17Active;
          if (isSceneStill) _stillShadowFrames += 1;
          else _stillShadowFrames = 0;

          const camJumped = camDistSq > 1.4 || yawDiff > 0.72;
          skipShadowThisFrame = !camJumped && (_stillShadowFrames >= 4 || freezeR17Shadows || (activeCsmSkip > 1 && (shotFrames % activeCsmSkip !== 0)));
          if (skipShadowThisFrame) {
            restoreShadowAuto = renderer.shadowMap.autoUpdate;
            renderer.shadowMap.autoUpdate = false;
            if (_stillShadowFrames >= 4) r51PerfStats.csmFrozenFrames += 1;
            else r51PerfStats.csmFarSkipped += 1;
          } else {
            _lastShadowCamPos.copy(camera.position);
            _lastShadowYaw = yaw;
          }
        } else {
          _lastShadowCamPos.copy(camera.position);
          _lastShadowYaw = yaw;
        }
        syncCsmUniforms(false, { skipMatrixUpdate: skipShadowThisFrame });
      }
      if (!useIndoorRender) {
        iblSystem.updateLocalProbe?.(camera.position, r52Enabled);
      }
      updateDofAutoFocus(dt, { indoor: useIndoorRender, scopeActive, shredActive: shredInspectActive, snap: shotOnce });
      renderComposerWithStats();
      if (restoreShadowAuto !== null) renderer.shadowMap.autoUpdate = restoreShadowAuto;
      if (!useIndoorRender) {
        // 确保第 1 帧分配完 shadow.map 后立刻把真实贴图句柄同步给自定义 ShaderMaterial
        if (csm.lights[0]?.shadow?.map?.texture) U.uCsmMap0.value = csm.lights[0].shadow.map.texture;
        if (csm.lights[1]?.shadow?.map?.texture) U.uCsmMap1.value = csm.lights[1].shadow.map.texture;
        const map2Lt = csm.lights[Math.min(2, Math.max(0, activeCsmCascades - 1))];
        if (map2Lt?.shadow?.map?.texture) U.uCsmMap2.value = map2Lt.shadow.map.texture;
      }
      const frameMs = performance.now() - frameT0;

      if (!shotOnce && measureDt > 0.001) {
        if (!skipPerfSample) {
          recordFrameTime(measureDt * 1000);
          const instFps = 1 / Math.max(measureDt, 0.004);
          smoothFps += (instFps - smoothFps) * 0.08;
        }

        // Round 20: 3s 滑动低帧单向降档 + 15s 迟滞冷却 + 永不自动升档 + 流畅档兜底（不砍 Bloom）
        if (!document.hidden && !qs.has('noautoquality') && !skipPerfSample && watchdog.enteredAt > 0) {
          const sinceEnter = (now - watchdog.enteredAt) / 1000;
          if (sinceEnter >= 3.5) {
            if (watchdog.active) watchdog.active = false;
            if (drsState.cooldown > 0) {
              drsState.cooldown = Math.max(0, drsState.cooldown - measureDt);
            } else {
              drsState.samples += 1;
              drsState.dtSum += measureDt;
              // 每 1.0s 窗口评估一次 FPS，低帧连续累积满 3.0s 才触发一次降档/兜底，彻底杜绝瞬时抖动误判
              if ((drsState.dtSum >= 1.0 && drsState.samples >= 5) || (drsState.dtSum >= 1.5 && drsState.samples >= 2)) {
                const winSec = drsState.dtSum;
                const avgFps = drsState.samples / Math.max(0.08, winSec);
                drsState.lastFps = +avgFps.toFixed(1);
                watchdog.measuredFps = drsState.lastFps;
                drsState.samples = 0;
                drsState.dtSum = 0;

                const curTier = qualityManager.getTier();
                // 自动推荐档 <22 FPS 触发；用户手动选高画质/电影级仅严重卡顿 (<15 FPS) 才保护降档
                const isManualHigh = userManuallyPickedQuality && (curTier === 'cinematic' || curTier === 'high');
                const lowThreshold = curTier === 'performance' ? 20 : (isManualHigh ? 15 : 22);

                if (avgFps < lowThreshold) {
                  drsState.lowSec += winSec;
                  drsState.severeLowSec = drsState.lowSec;
                  if (drsState.lowSec >= 3.0) {
                    drsState.lowSec = 0;
                    drsState.severeLowSec = 0;
                    drsState.cooldown = 15.0;
                    if (curTier === 'cinematic' && userManuallyPickedQuality) {
                      // Round 22 P1: 用户手动选择电影级时绝不强制踢回高画质，仅弹一次轻提示
                      drsState.cooldown = 30.0;
                      drsState.lastAction = 'cinematic_manual_lowfps_hint';
                      watchdog.action = drsState.lastAction;
                      if (!drsState.cinematicLowHintShown) {
                        drsState.cinematicLowHintShown = true;
                        window.__merged?.toast?.(`当前电影级满血画质负载较高（${avgFps.toFixed(0)} FPS），已为您保留电影级；如需更流畅可按 Q 切至高画质`);
                      }
                    } else if (curTier === 'cinematic' || curTier === 'high') {
                      const nextTier = curTier === 'cinematic' ? 'high' : 'performance';
                      drsState.downgradeCount += 1;
                      drsState.lastAction = `downgrade:${curTier}->${nextTier}`;
                      watchdog.triggered = true;
                      watchdog.action = drsState.lastAction;
                      isAutoDowngradeApplying = true;
                      try {
                        qualityManager.setQuality(nextTier, { persist: false, silent: true });
                      } finally {
                        isAutoDowngradeApplying = false;
                      }
                      window.__merged?.toast?.(`检测到持续低帧（${avgFps.toFixed(0)} FPS），已自动降为${QUALITY_PRESETS[nextTier].label}模式以保流畅（可随时手动切回）`);
                    } else if (drsState.fallbackStage === 0) {
                      drsState.fallbackStage = 1;
                      drsState.downgradeCount += 1;
                      resScale = Math.min(resScale, 0.84);
                      syncRenderTargets();
                      drsState.lastAction = 'perf_fallback:resScale->0.84';
                      watchdog.triggered = true;
                      watchdog.action = drsState.lastAction;
                      window.__merged?.toast?.('检测到设备负载较高，已自动微调渲染分辨率以保流畅');
                    } else if (drsState.fallbackStage === 1) {
                      drsState.fallbackStage = 2;
                      drsState.downgradeCount += 1;
                      resScale = Math.min(resScale, 0.75);
                      syncRenderTargets();
                      if (activeCsmCascades > 1) {
                        activeCsmCascades = 1;
                        syncCsmUniforms(!!lastIndoorFlag);
                      }
                      drsState.lastAction = 'perf_fallback:resScale->0.75+csm1';
                      watchdog.triggered = true;
                      watchdog.action = drsState.lastAction;
                      window.__merged?.toast?.('已启用轻量化阴影与分辨率托底（保留辉光与暖灯氛围）');
                    }
                  }
                } else {
                  drsState.lowSec = Math.max(0, drsState.lowSec - winSec * 1.5);
                  drsState.severeLowSec = drsState.lowSec;
                }
              }
            }
          }
        }
      }

      if (perfVisible) {
        perfHudTimer += dt;
        if (perfHudTimer > 0.25) {
          perfHudTimer = 0;
          const qP = qualityManager.getPreset();
          const fp = computeFramePercentiles();
          const pxMP = ((_dbSize.x * _dbSize.y) / 1e6).toFixed(2);
          perfHud.textContent =
            `FPS: ${smoothFps.toFixed(1)} | P50/95/99: ${fp.p50}/${fp.p95}/${fp.p99} ms\n` +
            `Quality: ${qP.label} (${qP.id}) | DRS: ${Math.round(resScale * 100)}% | ${pxMP} MP\n` +
            `Indoor: ${snowValley.indoor ? 'YES' : 'NO'} | DPR: ${renderer.getPixelRatio().toFixed(2)} | LT: ${longTaskStats.count}`;
        }
      }
    }
  });

  // 室外首帧已由前序 targetWarmupFrames 预热完成；不再执行全场景同步 renderer.compile 阻塞主线程

  if (window.FirstSnowLoader && typeof window.FirstSnowLoader.complete === 'function') {
    window.FirstSnowLoader.complete();
  } else {
    const load = document.getElementById('load');
    if (load) {
      load.style.opacity = '0';
      setTimeout(() => load.remove(), 1400);
    }
  }

  // 首屏就绪后错峰启动：优先多核静默并行编译并亮出暂缓的 8 组节点（木屋/雪径/篝火/岛上交互站），再启动后台英雄 GLB 与次级 HDRI
  const startPostFirstScreenStreaming = async () => {
    if (!_progressiveMounted && _progressiveMountGroups.length > 0) {
      for (const grp of _progressiveMountGroups) {
        if (!noRender && typeof renderer.compileAsync === 'function') {
          const objs = [];
          const seenM = new Set();
          for (const rootNode of grp) {
            rootNode.traverse((o) => {
              if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
              const ms = Array.isArray(o.material) ? o.material : [o.material];
              let fresh = false;
              for (const m of ms) { if (m && !seenM.has(m.uuid)) { seenM.add(m.uuid); fresh = true; } }
              if (fresh) objs.push(o);
            });
          }
          if (objs.length > 0) {
            const pxy = { traverseVisible() {}, traverse(cb) { for (let i = 0; i < objs.length; i++) cb(objs[i]); } };
            try { await Promise.race([renderer.compileAsync(pxy, camera, scene), new Promise((r) => setTimeout(r, 420))]); } catch (_) {}
          }
        }
        for (const rootNode of grp) {
          if (rootNode && (!snowValley?.indoor || rootNode === cabin?.root)) rootNode.visible = true;
        }
        _stillShadowFrames = 0;
        await new Promise((r) => setTimeout(r, 24));
      }
      _progressiveMounted = true;
    }
    heroAssets.startOutdoorBackground?.();
    iblSystem.warmSecondaryIBLs?.();
    try {
      const upgradedPorch = await cabin.warmPorchWoodPBR?.();
      if (!noRender && typeof renderer.compileAsync === 'function' && !isShotMode) {
        const bgList = _deferredCompileTargets.slice();
        _deferredCompileTargets = [];
        if (upgradedPorch && cabin.root) {
          cabin.root.traverseVisible((o) => {
            if (o.isMesh && o.material) bgList.push(o);
          });
        }
        if (bgList.length > 0) {
          const CHUNK = 8;
          for (let ci = 0; ci < bgList.length; ci += CHUNK) {
            const slice = bgList.slice(ci, ci + CHUNK);
            const bgProxy = {
              traverseVisible() {},
              traverse(cb) { for (let i = 0; i < slice.length; i++) cb(slice[i]); },
            };
            await renderer.compileAsync(bgProxy, camera, scene);
            await new Promise((r) => setTimeout(r, 32));
          }
        }
      }
    } catch (_) {}
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => setTimeout(startPostFirstScreenStreaming, 60));
  } else {
    setTimeout(startPostFirstScreenStreaming, 60);
  }

  window.__mergedRender = () => {
    ensureAllProgressiveMounted();
    cabin.ensurePorchWoodPBRSync?.();
    const sc = cabin.getTelescopeState?.();
    const scOn = !!(snowValley.indoor && sc && sc.active);
    const shState = window.__christmas?.getSharedState?.();
    const shredOn = !!(snowValley.indoor && shState && shState.shredTreeActive);
    const useIn = snowValley.indoor && !scOn;
    if (scOn) {
      const eyeW = cabin.root.localToWorld(new THREE.Vector3(1.85, 3.8, -3.4));
      const santaPos = window.__merged?.getSantaWorldPos?.();
      const targetW = santaPos ? santaPos.clone().add(new THREE.Vector3(18, 2, 0)) : new THREE.Vector3(12, 378, -460);
      const baseDir = targetW.sub(eyeW).normalize();
      const zoomScale = 1.0 / Math.max(1.0, sc.zoom || 1.8);
      const baseYaw = Math.atan2(baseDir.z, baseDir.x) + sc.yawOffset * zoomScale;
      const basePitch = Math.asin(clamp(baseDir.y, -0.78, 0.78)) + sc.pitchOffset * zoomScale;
      camera.position.copy(eyeW);
      fwd.set(Math.cos(baseYaw) * Math.cos(basePitch), Math.sin(basePitch), Math.sin(baseYaw) * Math.cos(basePitch));
      camera.lookAt(eyeW.x + fwd.x, eyeW.y + fwd.y, eyeW.z + fwd.z);
      camera.fov = clamp(sc.targetFov || 26, 6, 42);
      camera.updateProjectionMatrix();
    } else if (shredOn) {
      const macroPose = window.__christmas?.getShredTreeMacroCamera?.();
      if (macroPose) {
        camera.position.copy(macroPose.pos);
        camera.lookAt(macroPose.look);
        camera.fov = macroPose.fov || 44;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
      }
    }
    syncIndoorCulling(useIn);
    if (!useIn) outdoorLightPool.update(camera.position, fwd, 1.0);
    cabin.root.visible = !scOn;
    const targetExp = useIn ? 0.74 : exposureBase * snowValley.exposureFactor;
    gradeEffect.uniforms.get('uExposure').value = targetExp;
    if (!useIn) {
      if (activeUseRefraction) {
        const prevShadowAuto = renderer.shadowMap.autoUpdate;
        renderer.shadowMap.autoUpdate = false;
        renderRefractionPass();
        renderer.shadowMap.autoUpdate = prevShadowAuto;
      }
      syncCsmUniforms(false);
    }
    if (!useIn) iblSystem.updateLocalProbe?.(camera.position, r52Enabled);
    syncPhase5Passes(useIn, (performance.now() - t0) / 1000);
    updateDofAutoFocus(1 / 60, { indoor: useIn, scopeActive: scOn, shredActive: shredOn, snap: true });
    renderComposerWithStats();
    // 若自定义 ShaderMaterial 首次渲染刚分配完 CSM 贴图，立刻同步句柄并再渲染一次确保截图 100% 带有 3 级 CSM 阴影！
    if (!useIn && U.uCsmMap0.value === csmDummyTex && csm.lights[0]?.shadow?.map?.texture) {
      syncCsmUniforms(false);
      renderComposerWithStats();
    }
  };
  window.__dbg.csm = csm;
  window.__dbg.scene = scene;
  window.__dbg.getR51PerfStats = () => ({ ...r51PerfStats, stillShadowFrames: _stillShadowFrames });
  window.__dbg.helpGuide = helpGuide;
  window.__dbg.ssrPass = ssrPass;
  window.__dbg.volumetricPass = volumetricPass;
  window.__dbg.qualityManager = qualityManager;
  window.__dbg.dofPass = dofPass;
  window.__dbg.r52 = {
    get enabled() { return r52Enabled; },
    setEnabled(v) {
      const on = !!v;
      r52Enabled = on;
      BASE_ROAM_FOV = on ? 45 : 55;
      if (U.uR52) U.uR52.value = on ? 1.0 : 0.0;
      iblSystem.updateLocalProbe?.(camera.position, on);
      const preset = qualityManager?.getPreset?.();
      const harmonyUni = gradeEffect.uniforms.get('uFilmHarmony');
      if (harmonyUni) harmonyUni.value = on ? (preset?.grade?.filmHarmony ?? 0.78) : 0.0;
      dofPass.applyQualityConfig(on ? (preset?.dof || { enabled: true }) : { enabled: false });
      dofPass.enabled = on;
      if (!on) dofStrengthCur = 0.0;
      if (preset) {
        if (on) {
          if (preset.grade) gradeEffect.uniforms.get('uCinematic').value = preset.grade.cinematicMix;
          if (bloomEffect.luminanceMaterial && preset.bloom) bloomEffect.luminanceMaterial.threshold = preset.bloom.threshold;
          if (preset.csm && typeof preset.csm.lambda === 'number') { csm.practicalModeLambda = preset.csm.lambda; csm.updateFrustums?.(); }
        } else {
          gradeEffect.uniforms.get('uCinematic').value = preset.id === 'cinematic' ? 1.0 : 0.0;
          if (bloomEffect.luminanceMaterial) {
            bloomEffect.luminanceMaterial.threshold = preset.id === 'cinematic' ? 1.30 : (preset.id === 'high' ? 1.48 : 1.52);
          }
          csm.practicalModeLambda = preset.id === 'cinematic' ? 0.80 : 0.62;
          csm.updateFrustums?.();
        }
      }
      const scNow = !!(snowValley.indoor && cabin.getTelescopeState?.()?.active);
      const shNow = !!(snowValley.indoor && window.__christmas?.getSharedState?.()?.shredTreeActive);
      const sfMode = seamlessFx?.getState?.()?.mode;
      if (!scNow && !shNow && (!sfMode || sfMode === 'idle')) {
        camera.fov = BASE_ROAM_FOV;
        camera.updateProjectionMatrix();
      }
      return r52Enabled;
    },
    setFocusOverride(d) {
      const n = Number(d);
      dofFocusOverride = (d == null || !Number.isFinite(n)) ? null : Math.max(0.05, n);
      return dofFocusOverride;
    },
    setStrengthOverride(s) {
      const n = Number(s);
      dofStrengthOverride = (s == null || !Number.isFinite(n)) ? null : Math.max(0, n);
      return dofStrengthOverride;
    },
    getTelemetry() {
      return {
        r52Enabled,
        r53Enabled,
        fov: +camera.fov.toFixed(2),
        cameraNear: camera.near,
        cameraFar: camera.far,
        smaaEnabled: !!smaaPass?.enabled,
        msaa: composer.multisampling,
        uR52: U.uR52?.value,
        uR53: U.uR53?.value,
        filmHarmony: gradeEffect.uniforms.get('uFilmHarmony')?.value,
        valleyCoreLightmapReady,
        hasProbeAtlas: U.uHasProbeAtlas?.value === 1.0,
        activeLocalProbeId: iblSystem.getState?.()?.activeLocalProbeId || null,
        localProbeCount: iblSystem.getState?.()?.localProbeCount || 0,
        dof: dofPass.getTelemetry(),
      };
    },
  };
  window.__dbg.r53 = {
    get enabled() { return r53Enabled; },
    setEnabled(v) {
      const on = !!v;
      r53Enabled = on;
      if (U.uR53) U.uR53.value = on ? 1.0 : 0.0;
      const isIn = !!lastIndoorFlag;
      camera.near = isIn ? INDOOR_NEAR : (on ? 0.22 : 0.06);
      camera.far  = isIn ? INDOOR_FAR  : (on ? 4200 : 16000);
      camera.updateProjectionMatrix();
      if (!isIn) csm.updateFrustums?.();
      const preset = qualityManager?.getPreset?.();
      if (smaaPass) setSmaaEnabled(on && preset?.smaa && !isMobileMode);
      return r53Enabled;
    },
    getTelemetry() {
      return {
        r53Enabled,
        uR53: U.uR53?.value,
        cameraNear: camera.near,
        cameraFar: camera.far,
        smaaEnabled: !!smaaPass?.enabled,
        msaa: composer.multisampling,
        ssrScale: ssrPass.scale,
      };
    },
  };
  window.__dbg.r54 = {
    get enabled() { return r54Enabled; },
    setEnabled(v) {
      const on = !!v;
      r54Enabled = on;
      if (U.uR54) U.uR54.value = on ? 1.0 : 0.0;
      ssrPass.setR54Enabled?.(on);
      const curTier = qualityManager?.getTier?.() || 'high';
      qualityManager?.setQuality?.(curTier, { persist: false, silent: true, force: true });
      return r54Enabled;
    },
    getTelemetry() {
      return {
        r54Enabled,
        uR54: U.uR54?.value,
        useRefraction: activeUseRefraction,
        terrainSegments: activeTerrainSeg,
        ssrEnabled: !!ssrPass.enabled,
        aoEnabled: !!aoPass.enabled,
        dofEnabled: !!dofPass.enabled,
        volScale: volumetricPass.volScale,
        valleyCoreLightmapReady,
        deckBridgeLightmapReady,
      };
    },
  };
  window.__dbg.r59Mtn = {
    get enabled() { return r59MtnEnabled; },
    setEnabled(v) {
      r59MtnEnabled = !!v;
      if (U.uR59Mtn) U.uR59Mtn.value = r59MtnEnabled ? 1.0 : 0.0;
      return r59MtnEnabled;
    },
  };
  window.__dbg.r57Water = {
    get enabled() { return r57WaterEnabled; },
    setEnabled(v) {
      const on = !!v;
      r57WaterEnabled = on;
      if (U.uR57Water) U.uR57Water.value = on ? 1.0 : 0.0;
      ssrPass.setR57WaterEnabled?.(on);
      const curTier = qualityManager?.getTier?.() || 'high';
      qualityManager?.setQuality?.(curTier, { persist: false, silent: true, force: true });
      return r57WaterEnabled;
    },
    getTelemetry() {
      return {
        r57WaterEnabled,
        uR57Water: U.uR57Water?.value,
        uCinematicOptics: U.uCinematicOptics?.value,
        useRefraction: activeUseRefraction,
        refrSize: [refrRT.width, refrRT.height],
        hasRefrDepth: !!refrRT.depthTexture,
        obstacles: waterObstaclesArr.map((v) => v.toArray().map((n) => +n.toFixed(2))),
        ssr: ssrPass.getTelemetry(),
      };
    },
  };
  window.__dbg.getPhase4Telemetry = () => ({
    rendererToneMapping: renderer.toneMapping,
    noDoubleToneMapping: renderer.toneMapping === THREE.NoToneMapping,
    toneMappingCurve: 'AgX (Three.js r0.170 Troy Sobotka + Punchy + Linear->sRGB)',
    exposure: +gradeEffect.uniforms.get('uExposure').value.toFixed(3),
    bloom: { threshold: bloomEffect.luminanceMaterial.threshold, intensity: bloomEffect.intensity },
    pbrSuite: pbrSuite.report,
    ibl: iblSystem.getState(),
    csm: {
      cascades: csm.cascades,
      shadowMapSize: csm.shadowMapSize,
      mode: csm.mode,
      practicalModeLambda: csm.practicalModeLambda,
      fade: csm.fade,
      maxFar: csm.maxFar,
      splitsMeters: U.uCsmSplits.value.toArray().map((v) => +v.toFixed(1)),
      active: csmActive,
      lightsCastShadow: csm.lights.map((l) => l.castShadow),
      shadowMapsReady: csm.lights.map((l) => !!l.shadow?.map?.texture),
    },
    renderStats: window.__dbg.getRenderStats(),
  });
  window.__dbg.renderer = renderer;
  window.__dbg.syncIndoorCulling = syncIndoorCulling;
  window.__dbg.stepPhase = (dt = 0.05) => {
    const now = performance.now();
    const tSec = (now - t0) / 1000;
    snowValley.update(dt, tSec, now);
    seasonClock = snowValley.clockT * CYCLE;
    updateDayNight(seasonClock);
    snowValley.update(dt, tSec + dt, now + dt * 1000);
    updateIslandTreeSystem(dt, tSec + dt);
  };
  window.__dbg.getQualityTier = () => qualityManager.getTier();
  window.__dbg.getExposure = () => gradeEffect.uniforms.get('uExposure').value;
  window.__dbg.isPointerLocked = () => pointerLocked || crosshairPreview;
  window.__dbg.setCrosshairPreview = (on) => {
    crosshairPreview = !!on;
    const sh = window.__christmas?.getSharedState?.();
    const modal = !!(sh && (sh.diaryOpen || sh.snowglobeOpen || sh.telescopeActive || sh.shredTreeActive || sh.bouquetOpen));
    if (crosshairEl) crosshairEl.classList.toggle('is-visible', (pointerLocked || crosshairPreview) && !ridgeOrbit.active && !modal);
    if (lockHintEl) lockHintEl.classList.toggle('is-visible', !pointerLocked && !crosshairPreview && !ridgeOrbit.active && !modal);
  };
  window.__dbg.waterUniforms = waterMat.uniforms;
  window.__dbg.island = {
    x: ISL.x, z: ISL.z, R: ISL.R,
    deckY: islandDeckInfo.deckY,
    deckR: islandDeckInfo.deckR,
    planterR: islandDeckInfo.planterR,
    entryAngle: islandDeckInfo.entryAngle,
    bridgeStart: bridgeStartWorld,
    bridgeEnd: bridgeEndWorld,
  };
  window.__dbg.groundAt = groundAt;
  window.__dbg.getGroundHeight = groundAt;
  window.__dbg.sampleTerrainHeight = bakedTerrain.sampleHeight;
  window.__dbg.sampleForestDensity = bakedTerrain.sampleForestDensity;
  window.__dbg.terrainMeta = bakedTerrain.meta;
  window.__dbg.terrainVertexCount = terrainVertexCount;
  // 钩住主场景 RenderPass 捕获真实 Draw Calls 与 Triangles（避免被后处理全屏 Pass 的 calls=1 覆盖）
  let lastMainPassStats = { calls: 0, triangles: 0 };
  const origRenderPassRender = mainRenderPass.render.bind(mainRenderPass);
  mainRenderPass.render = (r, ib, ob, dt, mask) => {
    origRenderPassRender(r, ib, ob, dt, mask);
    lastMainPassStats = { calls: r.info.render.calls, triangles: r.info.render.triangles };
  };

  window.__dbg.getRenderStats = () => ({
    calls: lastMainPassStats.calls || renderer.info.render.calls,
    triangles: lastMainPassStats.triangles || renderer.info.render.triangles,
    fps: +smoothFps.toFixed(1),
    vertices: terrainVertexCount,
  });
  window.__dbg.bridgeQuery = bridgeSurfaceQuery;
  window.__dbg.deckQuery = islandDeckQuery;
}

init().catch(e => {
  const errMsg = (e && e.message) ? e.message : String(e);
  console.error('[init] Fatal startup error:', e);
  const errEl = document.getElementById('err');
  if (errEl) errEl.textContent += 'init: ' + errMsg + '\n' + (e?.stack || '');
  if (window.FirstSnowLoader && typeof window.FirstSnowLoader.showError === 'function') {
    window.FirstSnowLoader.showError(errMsg);
  }
});
