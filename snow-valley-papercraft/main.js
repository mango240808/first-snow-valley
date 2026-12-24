import * as THREE from 'three';
import {
  TiltShiftPipeline,
  PaperFoley,
  getCutoutLoadStatus,
  setPaperLowSpec,
  PAPER_LIGHT_THEMES,
  getActiveLightTheme,
  applyPaperLightTheme,
} from './paper-world-core.js';
import {
  WORLD_Z_START,
  WORLD_Z_END,
  ISLAND_X,
  ISLAND_Z,
  pathCenterX,
  getWalkSurfaceY,
  createPaperTraveler,
  createSnowScrollGround,
  PopUpStageManager,
  populateFullWorld,
} from './world-stage.js?v=20261225r51b6';

const canvas = document.getElementById('world-canvas');
const zoneSubEl = document.getElementById('zone-sub');
const btnSound = document.getElementById('btn-sound');
const btnLightTheme = document.getElementById('btn-light-theme');
const stampFlyBannerEl = document.getElementById('stamp-fly-banner');
const sfbTextEl = document.getElementById('sfb-text');
const r5SignerInputEl = document.getElementById('r5-signer-input');
const btnToggleBar = document.getElementById('btn-toggle-bar');
const btnClose = document.getElementById('btn-close-book');
const pageTurnVeilEl = document.getElementById('page-turn-veil');
const chapterBannerEl = document.getElementById('chapter-banner');
const cbKickerEl = document.getElementById('cb-kicker');
const cbTitleEl = document.getElementById('cb-title');
const cbSubEl = document.getElementById('cb-sub');
const btnWalkHold = document.getElementById('btn-walk-hold');
const btnAutoWalk = document.getElementById('btn-auto-walk');
const stopBtns = [...document.querySelectorAll('.j-stop[data-z]')];

const teddyHintEl = document.getElementById('teddy-hint');
const teddyBubbleEl = document.getElementById('teddy-pop-bubble');
const tpbTextEl = document.getElementById('tpb-text');
const tpbOptionsEl = document.getElementById('tpb-options');
const tpbCloseBtn = document.getElementById('tpb-close');

// 剖面木屋纸艺内景 HUD 元素
const bottomBarEl = document.querySelector('.bottom-bar');
const btnEnterCabin = document.getElementById('btn-enter-cabin');
const btnCloseCabin = document.getElementById('btn-close-cabin');
const cabinHintEl = document.getElementById('cabin-hint');
const portalHintEl = document.getElementById('portal-hint');
const cabinHoverTagEl = document.getElementById('cabin-hover-tag');
const cabinNoteBubbleEl = document.getElementById('cabin-note-bubble');
const cnbTitleEl = document.getElementById('cnb-title');
const cnbTextEl = document.getElementById('cnb-text');
const cnbCloseBtn = document.getElementById('cnb-close');
const cabinInteriorBarEl = document.getElementById('cabin-interior-bar');
const btnPullTab = document.getElementById('btn-pull-tab');
const btnWindowVolvelle = document.getElementById('btn-window-volvelle');
const btnPaperTree = document.getElementById('btn-paper-tree');
const btnPaperCat = document.getElementById('btn-paper-cat');
const btnHangingLantern = document.getElementById('btn-hanging-lantern');

const foley = new PaperFoley();

/* ==================== 1. 低配硬件自适应 + 渲染器与通透暖调绘本布光 ==================== */
function detectPapercraftLowSpec() {
  try {
    const q = new URLSearchParams(window.location.search).get('quality');
    if (q === 'performance') return true;
    if (q === 'high' || q === 'cinematic') return false;
    const saved = window.localStorage?.getItem('fsv_quality_tier');
    if (saved === 'performance') return true;
    if (saved === 'high' || saved === 'cinematic') return false;
  } catch (_) {}
  const ua = navigator.userAgent || '';
  const cores = navigator.hardwareConcurrency || 4;
  const memGB = navigator.deviceMemory || 8;
  const isMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua) || Math.min(window.innerWidth, window.innerHeight) < 640;
  return isMobile || cores <= 4 || memGB <= 4;
}
const isLowSpec = detectPapercraftLowSpec();
setPaperLowSpec(isLowSpec);

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  tiltShift?.setMode?.('bypass');
}, false);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
let pcDprCap = 1.75;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pcDprCap));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const tiltShift = new TiltShiftPipeline(renderer, { mode: isLowSpec ? 'lite' : 'high' });

const scene = new THREE.Scene();
// 柔和通透的冬日暮蓝星空背景（不再沉闷发黑）
scene.background = new THREE.Color(0x28385c);
scene.fog = new THREE.FogExp2(0x2d3e64, 0.0058);

const camera = new THREE.PerspectiveCamera(23, window.innerWidth / window.innerHeight, 0.4, 220);

// 通透暖白主光 + 梦幻冷蓝紫半球环境光（让淡奶白雪地清澈通透、阴影柔和冷蓝紫）
const hemi = new THREE.HemisphereLight(0xf5f6ff, 0x8292bf, 1.18);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xfff4e2, 1.46);
keyLight.castShadow = true;
const keyShadowSize = isLowSpec ? 1024 : 2048;
keyLight.shadow.mapSize.set(keyShadowSize, keyShadowSize);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 96;
const shSize = 28;
keyLight.shadow.camera.left = -shSize;
keyLight.shadow.camera.right = shSize;
keyLight.shadow.camera.top = shSize;
keyLight.shadow.camera.bottom = -shSize;
keyLight.shadow.bias = -0.00045;
keyLight.shadow.normalBias = 0.03;
scene.add(keyLight);
scene.add(keyLight.target);

const warmFill = new THREE.DirectionalLight(0xffe0b8, 0.42);
warmFill.position.set(-18, 14, 18);
scene.add(warmFill);

/* ==================== 2. 淡奶白雪地卷轴、手绘小旅人与三层高密度世界 ==================== */
const ground = createSnowScrollGround();
scene.add(ground);

const traveler = createPaperTraveler();
scene.add(traveler);

const stageMgr = new PopUpStageManager(scene, foley);
const { teddy, skyFX, cabin, exteriorProps, route1, route2, route3, route4, route5, stagePortals } = populateFullWorld(scene, stageMgr, { lowSpec: isLowSpec });
if (!isLowSpec) cabin.ctrl.warmUpTextures(renderer);

// 路线 1 · 北岭星穹缆车与观星台状态机（INACTIVE / BOARDING / EXPLORE / RETURNING）
const ridgeBarEl = document.getElementById('ridge-bar');
const btnRoute1Enter = document.getElementById('btn-route1-enter');
const btnR1Windmill = document.getElementById('btn-r1-windmill');
const btnR1Volvelle = document.getElementById('btn-r1-volvelle');
const btnR1Bell = document.getElementById('btn-r1-bell');
const btnR1Return = document.getElementById('btn-r1-return');

const route1FSM = {
  state: 'INACTIVE', // 'INACTIVE' | 'BOARDING' | 'EXPLORE' | 'RETURNING'
  rideT: 0.14,
  walkU: 0.35, // 0..1 沿山脊雪道（风车塔 <-> 观星台 <-> 回声铜钟亭）
  volvelleDragging: false,
  volvelleDragStartX: 0,
  volvelleDragStartAngle: 0,
  volvelleDragMoved: false,
};
const iceFlapDrag = {
  active: false,
  startY: 0,
  moved: false,
  progress: 0,
};
let stampFlyTimer = null;
function awardBranchStamp(stampId, sourceName = '') {
  if (!route5 || !stampId) return null;
  const res = route5.unlockStamp(stampId);
  if (res?.newlyUnlocked) {
    foley.playChime(res.complete);
    syncRoute5UI();
    postToStoryParent({ type: 'fsv-story-wax-seals', count: res.count });
    if (stampFlyBannerEl && sfbTextEl) {
      sfbTextEl.textContent = res.complete
        ? `✦ 五枚雪花蜡印全部集齐！可翻至书背开启极光大秀并导出署名藏书票 ✦`
        : `${sourceName ? `${sourceName} · ` : ''}折纸信物归位 · 已盖下第 ${res.count} / ${res.total} 枚雪花蜡印`;
      stampFlyBannerEl.classList.remove('is-hidden');
      if (stampFlyTimer) clearTimeout(stampFlyTimer);
      stampFlyTimer = setTimeout(() => {
        stampFlyBannerEl.classList.add('is-hidden');
        stampFlyTimer = null;
      }, 3400);
    }
  }
  return res;
}
let _activeLightThemeId = 'indigo';
function setLightThemeMode(idOrIdx, { silent = false } = {}) {
  const th = applyPaperLightTheme(idOrIdx, { keyLight, hemi, warmFill, scene });
  _activeLightThemeId = th.id;
  _r1TargetBg.setHex(th.bgHex);
  if (btnLightTheme) {
    const ic = btnLightTheme.querySelector('.icon');
    const lb = btnLightTheme.querySelector('.label');
    if (ic) ic.textContent = th.icon;
    if (lb) lb.textContent = th.label;
  }
  if (!silent) {
    foley.playDetentClick(1);
    showCabinNote(`${th.icon} 光影纸签 · ${th.label}`, th.note);
  }
  return th;
}
btnLightTheme?.addEventListener('click', (e) => {
  e.stopPropagation();
  const curIdx = PAPER_LIGHT_THEMES.findIndex((t) => t.id === _activeLightThemeId);
  setLightThemeMode((curIdx + 1) % PAPER_LIGHT_THEMES.length);
});
if (r5SignerInputEl) {
  try {
    const savedS = window.localStorage?.getItem('fsv_exlibris_signer');
    if (savedS) r5SignerInputEl.value = savedS;
  } catch (_) {}
  r5SignerInputEl.addEventListener('input', (e) => {
    e.stopPropagation();
    route5?.setSignerName?.(r5SignerInputEl.value);
  });
  r5SignerInputEl.addEventListener('keydown', (e) => e.stopPropagation());
}
const _r1SkyBgColor = new THREE.Color(0x28385c);
const _r1TargetBg = new THREE.Color(0x28385c);

// ── 《书里的人》跨窗口剧情状态同步（单文件 srcdoc 安全：主窗口单一事实源 + postMessage） ──
const isEmbeddedBook = (() => {
  try { return window.self !== window.top; } catch (_) { return true; }
})();
let pcStoryState = (() => {
  try {
    const raw = window.localStorage?.getItem('fsv_story_state_v1');
    if (raw) {
      const p = JSON.parse(raw);
      return { phase: p.phase || 'early', enabled: p.enabled !== false, truthPlayed: !!p.truthPlayed, waxSeals: Number(p.waxSeals) || 0 };
    }
  } catch (_) {}
  return { phase: 'early', enabled: true, truthPlayed: false, waxSeals: 0 };
})();
let pcPendingFinaleNote = false;
let pcBridgeMidShown = false;

function postToStoryParent(msg) {
  if (!isEmbeddedBook || !window.parent) return;
  try { window.parent.postMessage(msg, '*'); } catch (_) {}
}

// ── 阶段切入仪式感：5 段主谷章节定义 + 翻页幕布 + 烫金题卡 + 统一子模式清理 ──
const DEFAULT_ZONE_CHAPTERS = [
  { kicker: '第一幕 · MAIN VALLEY', title: '林间初雪小径', sub: '点击营火添柴 · 沿蜿蜒雪径前行', bgHex: 0x28385c },
  { kicker: '第二幕 · MAIN VALLEY', title: '圣诞盒式木屋', sub: '按 E 或点木屋掀开剖面内景 · 右侧可登北岭缆车', bgHex: 0x303656 },
  { kicker: '第三幕 · MAIN VALLEY', title: '实体折纸木桁架桥', sub: '桥头掀冰页进冰窟 · 东岸码头登折纸小船', bgHex: 0x22385e },
  { kicker: '第四幕 · MAIN VALLEY', title: '河心圣诞平台 & 泰迪', sub: '与守林小熊交谈放烟花 · 北侧通往精灵工坊', bgHex: 0x2c3459 },
  { kicker: '第五幕 · MAIN VALLEY', title: '极光雪山与驯鹿雪橇', sub: '点击雪橇飞掠 · 翻至书背集齐藏书票印章', bgHex: 0x1d3154 },
];

function getZoneChapter(zi) {
  const base = DEFAULT_ZONE_CHAPTERS[zi];
  if (!base || !pcStoryState.enabled) return base;
  const storyChapters = [
    { kicker: '第一幕 · 《初雪》', title: '林间初雪', sub: '雪落下来的时候，路就短了。' },
    { kicker: '第二幕 · 《灯》', title: '盒式木屋', sub: '窗子亮着。两杯可可，一杯冒着气，一杯凉了。' },
    { kicker: '第三幕 · 《桥》', title: '折纸木桥', sub: '有些路，走一半就够了。' },
    { kicker: '第四幕 · 《守灯人》', title: '河心平台与泰迪', sub: '他提着灯，站在岛边。雪地上没有他的脚印。' },
    {
      kicker: '第五幕 · 《远山》',
      title: '极光雪山',
      sub: pcStoryState.phase === 'truth_ready' ? '最后一页空着，等你写。' : '山在那里，不会跑。跑的是时间。',
    },
  ];
  return { ...base, ...storyChapters[zi] };
}

let chapterBannerTimer = 0;
let _pageTurnTimer = null;
function triggerStageTransition(kicker, title, sub, { pageTurn = false } = {}) {
  if (cbKickerEl) cbKickerEl.textContent = kicker || 'CHAPTER';
  if (cbTitleEl) cbTitleEl.textContent = title || '';
  if (cbSubEl) cbSubEl.textContent = sub || '';
  if (chapterBannerEl) chapterBannerEl.classList.remove('is-hidden');
  chapterBannerTimer = 2.4;
  if (pageTurn && pageTurnVeilEl) {
    pageTurnVeilEl.classList.add('is-active');
    if (_pageTurnTimer) clearTimeout(_pageTurnTimer);
    _pageTurnTimer = setTimeout(() => {
      pageTurnVeilEl.classList.remove('is-active');
      _pageTurnTimer = null;
    }, 240);
  }
}

function restoreExteriorHeader() {
  lastZoneIdx = -1;
  const zi = getZoneIdx(player.z);
  if (zoneSubEl) zoneSubEl.textContent = getZoneLabel(player.z);
  stopBtns.forEach((b, i) => b.classList.toggle('is-active', i === zi));
  const zc = getZoneChapter(zi);
  if (zc) _r1TargetBg.setHex(zc.bgHex);
}

function clearPortalAndCabinHints() {
  activeNearPortal = null;
  if (portalHintEl) portalHintEl.classList.add('is-hidden');
  if (cabinHintEl) cabinHintEl.classList.add('is-hidden');
  if (btnEnterCabin) btnEnterCabin.classList.add('is-hidden');
}

function isInAnySubMode() {
  return cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM
    || route1FSM.state !== 'INACTIVE'
    || route2FSM.state !== 'INACTIVE'
    || route3FSM.state !== 'INACTIVE'
    || route4FSM.state !== 'INACTIVE'
    || route5FSM.state !== 'INACTIVE'
    || teddyDialogOpen;
}

function syncTopCloseBookBtn() {
  if (!btnClose) return;
  const span = btnClose.querySelector('span') || btnClose;
  if (paperMobile.enabled && isInAnySubMode()) {
    span.textContent = '↩ 返回主谷';
  } else {
    const isEmb = (() => { try { return window.self !== window.top; } catch (_) { return true; } })();
    span.textContent = isEmb ? '合上书本 / 返回木屋' : '合上书本 / 返回木屋';
  }
}

function exitCurrentSubMode() {
  if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) { exitCabin(); return true; }
  if (route1FSM.state !== 'INACTIVE') { exitRoute1(); return true; }
  if (route2FSM.state !== 'INACTIVE') { exitRoute2(); return true; }
  if (route3FSM.state !== 'INACTIVE') { exitRoute3(); return true; }
  if (route4FSM.state !== 'INACTIVE') { exitRoute4(); return true; }
  if (route5FSM.state !== 'INACTIVE') { exitRoute5(); return true; }
  if (teddyDialogOpen) { setTeddyDialog(false); return true; }
  return false;
}

function leaveAllSubModes(except = '') {
  clearPortalAndCabinHints();
  if (except !== 'cabin' && cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) exitCabin({ instant: true });
  if (except !== 'route1' && route1FSM.state !== 'INACTIVE') exitRoute1({ instant: true });
  if (except !== 'route2' && route2FSM.state !== 'INACTIVE') exitRoute2({ instant: true });
  if (except !== 'route3' && route3FSM.state !== 'INACTIVE') exitRoute3({ instant: true });
  if (except !== 'route4' && route4FSM.state !== 'INACTIVE') exitRoute4({ instant: true });
  if (except !== 'route5' && route5FSM.state !== 'INACTIVE') exitRoute5({ instant: true });
  if (teddyDialogOpen) setTeddyDialog(false);
  if (Math.abs(camera.fov - 23) > 0.05) {
    camera.fov = 23;
    camera.updateProjectionMatrix();
  }
  tiltShift.uniforms.uBlurMax.value = 4.5;
  autoWalk = false;
  holdForward = false;
  player.targetZ = null;
  if (btnAutoWalk) {
    btnAutoWalk.classList.remove('is-on');
    btnAutoWalk.textContent = '自动漫步';
  }
}

function syncRoute1UI() {
  const onRidge = route1FSM.state !== 'INACTIVE';
  if (onRidge) clearPortalAndCabinHints();
  if (ridgeBarEl) ridgeBarEl.classList.toggle('is-hidden', route1FSM.state !== 'EXPLORE');
  if (bottomBarEl && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && route2FSM.state === 'INACTIVE' && route3FSM.state === 'INACTIVE' && route4FSM.state === 'INACTIVE' && route5FSM.state === 'INACTIVE') {
    bottomBarEl.classList.toggle('is-cabin-hidden', onRidge);
  }
  if (btnRoute1Enter) btnRoute1Enter.classList.toggle('is-active', onRidge);
  if (btnR1Volvelle && route1) {
    btnR1Volvelle.textContent = `🔭 星空转盘：${route1.getCurrentSkyMode().label}`;
  }
  if (onRidge && zoneSubEl) {
    zoneSubEl.textContent = route1FSM.state === 'BOARDING'
      ? '支线 1 · 乘红金折纸缆车登上北岭'
      : `支线 1 · 北岭星穹观星台（${route1.getCurrentSkyMode().label}）`;
  }
  syncCabinUI();
}

function enterRoute1({ instant = false } = {}) {
  if (!route1) return;
  if (!instant && route1FSM.state !== 'INACTIVE') {
    clearPortalAndCabinHints();
    return;
  }
  leaveAllSubModes('route1');

  route1.forceOpenRidgeLandmarks();
  foley.playCablePulley();
  if (instant) {
    route1FSM.state = 'EXPLORE';
    route1FSM.rideT = 0.94;
    route1.setCableT(0.94);
    route1FSM.walkU = 0.42;
    const p = route1.ridgePathCurve.getPointAt(route1FSM.walkU);
    player.x = p.x; player.y = p.y; player.z = p.z;
    traveler.position.copy(p);
    stageMgr.update(0.016, clock.elapsedTime, -26, { instant: true, silent: true });
    syncStageVisibility();
    syncRoute1Camera(true, 0.016);
  } else {
    route1FSM.state = 'BOARDING';
    route1FSM.rideT = 0.14;
    route1.setCableT(0.14);
    syncStageVisibility();
    triggerStageTransition('支线一 · NORTH RIDGE', '北岭星穹缆车与观星台', '红金吊厢攀升中 · 拨风车 / 转星盘 / 敲铜钟', { pageTurn: true });
    if (pcStoryState.enabled) {
      showCabinNote('支线 · 缆车观星台', '吊厢升起，山谷变小。星星排得很整齐。铜钟敲响，声音传得很远。');
    } else {
      showCabinNote('🚡 北岭星穹缆车启程', '红金折纸吊厢顺着麻绳缓缓攀升，前方旋转风车与星空观星台正从折痕弹起！');
    }
  }
  syncRoute1UI();
}

function exitRoute1({ instant = false } = {}) {
  if (route1FSM.state === 'INACTIVE') return;
  hideCabinNote();
  if (instant) {
    route1FSM.state = 'INACTIVE';
    route1FSM.rideT = 0.14;
    route1.setCableT(0.14);
    player.z = -25.2;
    player.lat = 0;
    player.x = pathCenterX(player.z);
    player.y = getWalkSurfaceY(player.z);
    traveler.position.set(player.x, player.y, player.z);
    syncStageVisibility();
    restoreExteriorHeader();
    syncCameraAndLight(true);
  } else {
    route1FSM.state = 'RETURNING';
    foley.playCablePulley();
    showCabinNote('🚡 乘缆车返回初雪主谷', '顺着麻绳索道滑降，回到温暖的圣诞木屋雪径…');
  }
  syncRoute1UI();
}

function handleRoute1Action(actionId) {
  if (!route1) return null;
  if (actionId === 'enter-route1') {
    if (route1FSM.state === 'INACTIVE') enterRoute1();
    return route1.getState();
  }
  if (actionId === 'ride-gondola') {
    if (route1FSM.state === 'INACTIVE') enterRoute1();
    else if (route1FSM.state === 'EXPLORE') exitRoute1();
    return route1.getState();
  }
  if (actionId === 'windmill') {
    const cnt = route1.triggerWindmill();
    foley.playWindmillWhoosh();
    snowBoostTimer = Math.max(snowBoostTimer, 3.8);
    showCabinNote('🌬️ 旋转木格纸风车塔', '轻拨四叶镂空纸翼，风车呼啸提速，顺着山风吹落一阵细密纸艺雪花！');
    return cnt;
  }
  if (actionId === 'observatory') {
    const mode = route1.triggerSkyVolvelle();
    foley.playDetentClick(2);
    foley.playChime(mode.id === 'meteor');
    _r1TargetBg.setHex(mode.bgHex);
    syncRoute1UI();
    awardBranchStamp('sleigh', '北岭观星台');
    showCabinNote(`🔭 星空转盘 · ${mode.label}`, mode.note);
    return mode;
  }
  if (actionId === 'bell') {
    const cnt = route1.triggerEchoBell();
    foley.playEchoBell();
    awardBranchStamp('sleigh', '北岭回声铜钟');
    showCabinNote('🔔 雪顶回声铜钟亭', '古铜钟轻荡，三层烫金纸艺声波在山谷间逐层荡开，传来悠远空谷回声…');
    return cnt;
  }
  return null;
}

function syncRoute1Camera(instant = false, dt = 0.016) {
  const k = instant ? 1 : 1 - Math.exp(-dt * 4.5);
  let targetX = 24.5, targetY = 4.6, targetZ = -31.5;
  let camOffX = -3.5, camOffY = 14.8, camOffZ = 28.5;
  if (route1FSM.state === 'BOARDING' || route1FSM.state === 'RETURNING') {
    const gp = route1.getGondolaPos();
    targetX = THREE.MathUtils.lerp(gp.x + 2.5, 22.0, 0.35);
    targetY = gp.y - 0.3;
    targetZ = gp.z - 2.0;
    camOffX = -2.0; camOffY = 12.2; camOffZ = 25.0;
  } else {
    const rp = route1.ridgePathCurve.getPointAt(route1FSM.walkU);
    targetX = THREE.MathUtils.lerp(24.8, rp.x, 0.45);
    targetY = rp.y + 1.0;
    targetZ = THREE.MathUtils.lerp(-32.2, rp.z - 1.5, 0.35);
    camOffX = -2.8; camOffY = 15.6; camOffZ = 31.5;
  }
  camCurX = THREE.MathUtils.lerp(camCurX, targetX, k);
  camCurY = THREE.MathUtils.lerp(camCurY, targetY, k);
  camCurZ = THREE.MathUtils.lerp(camCurZ, targetZ, k);
  camera.position.set(camCurX + camOffX, camCurY + camOffY, camCurZ + camOffZ);
  camera.lookAt(camCurX, camCurY + 0.8, camCurZ - 1.8);
  keyLight.position.set(camCurX + 14, 30, camCurZ + 16);
  keyLight.target.position.set(camCurX, 3.0, camCurZ - 2);
  keyLight.target.updateMatrixWorld();
}

btnRoute1Enter?.addEventListener('click', (e) => { e.stopPropagation(); enterRoute1(); });
btnR1Windmill?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute1Action('windmill'); });
btnR1Volvelle?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute1Action('observatory'); });
btnR1Bell?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute1Action('bell'); });
btnR1Return?.addEventListener('click', (e) => { e.stopPropagation(); exitRoute1(); });

// 路线 2 · 冰窟隧道书与水晶八音盒秘境状态机（INACTIVE / EXPLORE）
const caveBarEl = document.getElementById('cave-bar');
const btnRoute2Enter = document.getElementById('btn-route2-enter');
const btnR2Melody = document.getElementById('btn-r2-melody');
const btnR2Fox = document.getElementById('btn-r2-fox');
const btnR2Lantern = document.getElementById('btn-r2-lantern');
const btnR2Return = document.getElementById('btn-r2-return');

const route2FSM = {
  state: 'INACTIVE', // 'INACTIVE' | 'EXPLORE'
  parallaxX: 0,
  parallaxY: 0,
};

function syncRoute2UI() {
  const inCave = route2FSM.state !== 'INACTIVE';
  if (caveBarEl) caveBarEl.classList.toggle('is-hidden', !inCave);
  if (bottomBarEl && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && route1FSM.state === 'INACTIVE' && route3FSM.state === 'INACTIVE' && route4FSM.state === 'INACTIVE' && route5FSM.state === 'INACTIVE') {
    bottomBarEl.classList.toggle('is-cabin-hidden', inCave);
  }
  if (btnRoute2Enter) btnRoute2Enter.classList.toggle('is-active', inCave);
  if (inCave && zoneSubEl) {
    zoneSubEl.textContent = '支线 2 · 冰窟隧道书与水晶八音盒秘境';
  }
  syncCabinUI();
}

function syncRoute2Camera(instant = false, dt = 0.016) {
  if (!route2) return;
  const k = instant ? 1 : 1 - Math.exp(-dt * 5.0);
  const co = route2.caveOrigin;
  const tx = co.x + route2FSM.parallaxX * 1.4;
  const ty = co.y + 3.6 + route2FSM.parallaxY * 0.65;
  const tz = co.z - 8.5;
  camCurX = THREE.MathUtils.lerp(camCurX, tx, k);
  camCurY = THREE.MathUtils.lerp(camCurY, ty, k);
  camCurZ = THREE.MathUtils.lerp(camCurZ, tz, k);
  camera.position.set(co.x + route2FSM.parallaxX * 2.2, co.y + 4.8 + route2FSM.parallaxY * 0.9, co.z + 13.8);
  camera.lookAt(camCurX, camCurY, camCurZ);
  keyLight.position.set(co.x + 8, 22, co.z + 12);
  keyLight.target.position.set(co.x, 2.5, co.z - 6);
  keyLight.target.updateMatrixWorld();
}

function enterRoute2({ instant = false } = {}) {
  if (!route2) return;
  leaveAllSubModes('route2');

  route2FSM.state = 'EXPLORE';
  route2.setFlapOpen(true);
  _r1TargetBg.setHex(0x192944);
  foley.playCreaseFold(true);
  syncStageVisibility();
  syncRoute2Camera(true, 0.016);
  if (!instant) {
    triggerStageTransition('支线二 · TUNNEL BOOK', '冰窟隧道书与水晶八音盒', '轻点 8 根冰棱奏乐 · 唤醒北极狐 · 暗河放纸灯', { pageTurn: true });
    if (pcStoryState.enabled) {
      showCabinNote('支线 · 冰窟隧道书', '冰页薄得透光，下面是河水和倒影。冰棱能奏乐，北极狐醒来望着他。');
    } else {
      showCabinNote('🧊 冰面活页掀开 · 冰窟隧道书', '六层蓝白剪纸冰拱层层展开，试着轻点洞顶 8 根冰棱柱奏响水晶八音盒吧！');
    }
  }
  syncRoute2UI();
}

function exitRoute2({ instant = false } = {}) {
  if (route2FSM.state === 'INACTIVE') return;
  hideCabinNote();
  route2FSM.state = 'INACTIVE';
  route2.setFlapOpen(false);
  player.z = -45.0;
  player.lat = 0;
  player.x = pathCenterX(player.z);
  player.y = getWalkSurfaceY(player.z);
  traveler.position.set(player.x, player.y, player.z);
  syncStageVisibility();
  restoreExteriorHeader();
  if (!instant) {
    foley.playCreaseFold(false);
    stageMgr.replayStaggerFold(player.z, 26);
    triggerStageTransition('返回主谷 · MAIN VALLEY', '实体折纸木桁架桥', '已合上冰面活页，回到主谷雪径', { pageTurn: true });
  }
  syncCameraAndLight(true);
  syncRoute2UI();
}

function handleRoute2Action(actionId, payload = null) {
  if (!route2) return null;
  if (actionId === 'enter-route2') {
    if (route2FSM.state === 'INACTIVE') enterRoute2();
    else exitRoute2();
    return route2.getState();
  }
  if (actionId === 'icicle') {
    const note = route2.strikeIcicle(Number(payload) || 0);
    foley.playIcicleNote(note.freq);
    showCabinNote(`🧊 水晶冰棱 · ${note.name}`, '半透明折纸冰棱清脆震颤，折射出淡金色水晶八音盒光晕！');
    return note;
  }
  if (actionId === 'melody') {
    route2.playJingleBells((note) => foley.playIcicleNote(note.freq));
    awardBranchStamp('campfire', '冰窟水晶八音盒');
    showCabinNote('🎵 冰窟水晶八音盒 ·《Jingle Bells》', '八根冰棱柱自动依次鸣响，整座六层冰窟被柔和翠绿极光折射点亮！');
    return true;
  }
  if (actionId === 'fox-owl') {
    const cnt = route2.wakeFoxAndOwl();
    foley.playChime(false);
    showCabinNote('🦊 树根暖窝 · 北极狐与雪鸮', '蜷睡的雪白北极狐被轻轻唤醒，晃动蓬松大尾巴，一旁的雪鸮也歪头眨眼致意！');
    return cnt;
  }
  if (actionId === 'launch-lantern') {
    const cnt = route2.launchCaveLantern();
    foley.playWaterPlop();
    awardBranchStamp('campfire', '冰窟暗河纸灯');
    if (pcStoryState.enabled) {
      showCabinNote('支线 · 暗河纸灯', '纸灯漂进暗河，顺着折痕漂向光亮。');
    } else {
      showCabinNote('🏮 地下暗河放纸灯', '一盏暖光纸折许愿河灯落入冰川暗河，顺着蜿蜒水波漂向远方洞口暖光！');
    }
    return cnt;
  }
  return null;
}

btnRoute2Enter?.addEventListener('click', (e) => { e.stopPropagation(); enterRoute2(); });
btnR2Melody?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute2Action('melody'); });
btnR2Fox?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute2Action('fox-owl'); });
btnR2Lantern?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute2Action('launch-lantern'); });
btnR2Return?.addEventListener('click', (e) => { e.stopPropagation(); exitRoute2(); });

// 路线 3 · 糖果拱桥与圣诞精灵工坊小镇状态机（INACTIVE / EXPLORE）
const villageBarEl = document.getElementById('village-bar');
const btnRoute3Enter = document.getElementById('btn-route3-enter');
const btnR3Conveyor = document.getElementById('btn-r3-conveyor');
const btnR3Nutcracker = document.getElementById('btn-r3-nutcracker');
const btnR3Jack = document.getElementById('btn-r3-jack');
const btnR3Plane = document.getElementById('btn-r3-plane');
const btnR3Reindeer = document.getElementById('btn-r3-reindeer');
const btnR3Return = document.getElementById('btn-r3-return');

const route3FSM = {
  state: 'INACTIVE', // 'INACTIVE' | 'EXPLORE'
  parallaxX: 0,
  parallaxY: 0,
};

function syncRoute3UI() {
  const inVillage = route3FSM.state !== 'INACTIVE';
  if (villageBarEl) villageBarEl.classList.toggle('is-hidden', !inVillage);
  if (bottomBarEl && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && route1FSM.state === 'INACTIVE' && route2FSM.state === 'INACTIVE' && route4FSM.state === 'INACTIVE' && route5FSM.state === 'INACTIVE') {
    bottomBarEl.classList.toggle('is-cabin-hidden', inVillage);
  }
  if (btnRoute3Enter) btnRoute3Enter.classList.toggle('is-active', inVillage);
  if (inVillage && zoneSubEl) {
    zoneSubEl.textContent = '支线 3 · 糖果拱桥与圣诞精灵工坊小镇';
  }
  syncCabinUI();
}

function syncRoute3Camera(instant = false, dt = 0.016) {
  if (!route3) return;
  const k = instant ? 1 : 1 - Math.exp(-dt * 4.8);
  const vo = route3.villageOrigin;
  const tx = vo.x + route3FSM.parallaxX * 2.2;
  const ty = vo.y + 3.4 + route3FSM.parallaxY * 0.85;
  const tz = vo.z + 1.0;
  camCurX = THREE.MathUtils.lerp(camCurX, tx, k);
  camCurY = THREE.MathUtils.lerp(camCurY, ty, k);
  camCurZ = THREE.MathUtils.lerp(camCurZ, tz, k);
  camera.position.set(vo.x + route3FSM.parallaxX * 3.4, vo.y + 12.2 + route3FSM.parallaxY * 1.1, vo.z + 30.5);
  camera.lookAt(camCurX, camCurY, camCurZ);
  keyLight.position.set(vo.x + 12, 26, vo.z + 20);
  keyLight.target.position.set(vo.x, 2.2, vo.z);
  keyLight.target.updateMatrixWorld();
}

function enterRoute3({ instant = false } = {}) {
  if (!route3) return;
  leaveAllSubModes('route3');

  route3FSM.state = 'EXPLORE';
  _r1TargetBg.setHex(0x1f3052);
  foley.playCreaseFold(true);
  // 访问 villageOrigin 会触发懒构建，随后立即同步舞台可见性与机位，彻底消除 1 帧闪屏
  syncRoute3Camera(true, 0.016);
  syncStageVisibility();
  if (!instant) {
    triggerStageTransition('支线三 · ELF WORKSHOP', '糖果拱桥与圣诞精灵工坊', '拉传送带 / 旋胡桃夹子 / 放纸飞机 / 喂红鼻驯鹿', { pageTurn: true });
    if (pcStoryState.enabled) {
      showCabinNote('支线 · 精灵工坊', '礼物一个个滑过去。纸飞机飞得很远，消失在页边。驯鹿的红鼻亮起来。');
    } else {
      showCabinNote('🎁 糖果拱桥 · 圣诞精灵工坊小镇', '跨过红白拐杖糖拱桥，剖面玩具工坊、北极星纸艺邮局与驯鹿暖棚齐齐在极光下展开！');
    }
  }
  syncRoute3UI();
}

function exitRoute3({ instant = false } = {}) {
  if (route3FSM.state === 'INACTIVE') return;
  hideCabinNote();
  route3FSM.state = 'INACTIVE';
  player.z = -84.0;
  player.lat = 2.0;
  player.x = pathCenterX(player.z) + player.lat;
  player.y = getWalkSurfaceY(player.z);
  traveler.position.set(player.x, player.y, player.z);
  syncStageVisibility();
  restoreExteriorHeader();
  if (!instant) {
    foley.playCreaseFold(false);
    stageMgr.replayStaggerFold(player.z, 26);
    triggerStageTransition('返回主谷 · MAIN VALLEY', '河心圣诞平台 & 泰迪', '已跨回糖果桥，回到河心圣诞岛', { pageTurn: true });
  }
  syncCameraAndLight(true);
  syncRoute3UI();
}

function handleRoute3Action(actionId) {
  if (!route3) return null;
  if (actionId === 'enter-route3') {
    if (route3FSM.state === 'INACTIVE') enterRoute3();
    else exitRoute3();
    return route3.getState();
  }
  if (actionId === 'conveyor') {
    const cnt = route3.pullConveyor();
    foley.playPullTabSlide(1.4);
    showCabinNote('⚙️ 精灵工坊 · 礼物传送带', '拉动右侧纸条拉手，红绿金圣诞礼盒沿着传送带叮当疾驰打包！');
    return cnt;
  }
  if (actionId === 'nutcracker') {
    const cnt = route3.spinNutcracker();
    foley.playDetentClick(2);
    showCabinNote('💂 胡桃夹子装配台', '鎏金转盘飞快旋转，纸艺胡桃夹子士兵挺起胸膛向你行了个圣诞礼！');
    return cnt;
  }
  if (actionId === 'jack-in-box') {
    const popped = route3.toggleJackInBox();
    foley.playPopUp(popped ? 1.3 : 0.8);
    showCabinNote(
      popped ? '🤡 跳跳小丑发条礼盒 · 弹出！' : '📦 跳跳小丑礼盒 · 收回',
      popped ? '“啪嗒！”发条盒盖弹开，戴小红帽的折纸小丑摇摇晃晃蹦了出来！' : '轻轻合上盒盖，小丑乖乖缩回等待下一次惊喜。',
    );
    return popped;
  }
  if (actionId === 'paper-plane') {
    const cnt = route3.launchPaperPlane();
    foley.playWindmillWhoosh();
    awardBranchStamp('teddy', '北极星纸艺邮局');
    showCabinNote('✈️ 北极星邮局 · 发光折纸飞机', '一架泛着暖金微光的折纸飞机从红邮筒腾空而起，绕着极光雪山小镇滑翔了一大圈！');
    return cnt;
  }
  if (actionId === 'feed-reindeer') {
    const cnt = route3.feedReindeer();
    foley.playChime(true);
    skyFX.triggerSleighFlyby?.();
    awardBranchStamp('teddy', '驯鹿暖棚');
    showCabinNote('🦌 驯鹿暖棚 · 红鼻子点亮！', '投喂一束金黄纸艺干草，领头驯鹿的红鼻子瞬间亮起暖光，远处的圣诞雪橇也联动起飞欢呼！');
    return cnt;
  }
  return null;
}

btnRoute3Enter?.addEventListener('click', (e) => { e.stopPropagation(); enterRoute3(); });
btnR3Conveyor?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute3Action('conveyor'); });
btnR3Nutcracker?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute3Action('nutcracker'); });
btnR3Jack?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute3Action('jack-in-box'); });
btnR3Plane?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute3Action('paper-plane'); });
btnR3Reindeer?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute3Action('feed-reindeer'); });
btnR3Return?.addEventListener('click', (e) => { e.stopPropagation(); exitRoute3(); });

// 路线 4 · 折纸小船冰河环岛漂流状态机（INACTIVE / EXPLORE）
const boatBarEl = document.getElementById('boat-bar');
const btnRoute4Enter = document.getElementById('btn-route4-enter');
const btnR4Sail = document.getElementById('btn-r4-sail');
const btnR4Lantern = document.getElementById('btn-r4-lantern');
const btnR4Penguins = document.getElementById('btn-r4-penguins');
const btnR4Beaver = document.getElementById('btn-r4-beaver');
const btnR4Return = document.getElementById('btn-r4-return');

const route4FSM = {
  state: 'INACTIVE', // 'INACTIVE' | 'EXPLORE'
};

function syncRoute4UI() {
  const onBoat = route4FSM.state !== 'INACTIVE';
  if (boatBarEl) boatBarEl.classList.toggle('is-hidden', !onBoat);
  if (bottomBarEl && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && route1FSM.state === 'INACTIVE' && route2FSM.state === 'INACTIVE' && route3FSM.state === 'INACTIVE' && route5FSM.state === 'INACTIVE') {
    bottomBarEl.classList.toggle('is-cabin-hidden', onBoat);
  }
  if (btnRoute4Enter) btnRoute4Enter.classList.toggle('is-active', onBoat);
  if (btnR4Sail && route4) {
    btnR4Sail.textContent = route4.getState().sailing ? '⏸ 暂停漂流' : '▶ 继续漂流';
  }
  if (onBoat && zoneSubEl) {
    zoneSubEl.textContent = '支线 4 · 折纸小船冰河环岛漂流线';
  }
}

function syncRoute4Camera(instant = false, dt = 0.016) {
  if (!route4) return;
  const k = instant ? 1 : 1 - Math.exp(-dt * 4.5);
  const bp = route4.getBoatPos();
  // 沿河心岛外侧法向拉出并抬高至 y=16.8，彻底避开木桥栏杆与南岸树冠，360° 环岛全程无遮挡
  const outX = bp.x - ISLAND_X;
  const outZ = bp.z - ISLAND_Z;
  const outLen = Math.hypot(outX, outZ) || 1;
  const desiredCamX = bp.x + (outX / outLen) * 14.5 + 3.2;
  const desiredCamZ = bp.z + (outZ / outLen) * 16.5 + 6.0;
  const tx = THREE.MathUtils.lerp(bp.x, ISLAND_X, 0.34);
  const ty = bp.y + 2.0;
  const tz = THREE.MathUtils.lerp(bp.z, ISLAND_Z, 0.34);
  camCurX = THREE.MathUtils.lerp(camCurX, tx, k);
  camCurY = THREE.MathUtils.lerp(camCurY, ty, k);
  camCurZ = THREE.MathUtils.lerp(camCurZ, tz, k);
  if (instant) {
    camera.position.set(desiredCamX, 16.8, desiredCamZ);
  } else {
    camera.position.lerp(_tmpCamPos.set(desiredCamX, 16.8, desiredCamZ), k);
  }
  camera.lookAt(camCurX, camCurY, camCurZ);
  keyLight.position.set(camCurX + 16, 28, camCurZ + 14);
  keyLight.target.position.set(camCurX, 0.5, camCurZ);
  keyLight.target.updateMatrixWorld();
}

function enterRoute4({ instant = false } = {}) {
  if (!route4) return;
  leaveAllSubModes('route4');

  route4FSM.state = 'EXPLORE';
  route4.setSailing(true);
  route5?.unlockStamp?.('bridge');
  _r1TargetBg.setHex(0x20355b);
  foley.playWaterPlop();
  stageMgr.update(0.016, clock.elapsedTime, -74, { instant: true, silent: true });
  syncStageVisibility();
  syncRoute4Camera(true, 0.016);
  if (!instant) {
    triggerStageTransition('支线四 · ORIGAMI BOAT', '折纸小船冰河环岛漂流', 'W/S 控速巡航 · 船尾撒河灯 · 点击浮冰企鹅与河狸', { pageTurn: true });
    if (pcStoryState.enabled) {
      showCabinNote('支线 · 折纸小船', '小船停在码头边，船头积着雪。灯亮着，人不在。船尾撒下河灯，一盏一盏。');
    } else {
      showCabinNote('⛵ 折纸小船启航 · 环岛冰河漂流', '登船顺着冰蓝河道穿过木桥拱洞、环绕河心圣诞岛！随时点击船尾撒放暖光河灯！');
    }
  }
  syncRoute4UI();
}

function exitRoute4({ instant = false } = {}) {
  if (route4FSM.state === 'INACTIVE') return;
  hideCabinNote();
  route4FSM.state = 'INACTIVE';
  route4.setSailing(false);
  route4.setBoatU(0.0);
  player.z = -46.2;
  player.lat = 0;
  player.x = pathCenterX(player.z);
  player.y = getWalkSurfaceY(player.z);
  traveler.position.set(player.x, player.y, player.z);
  syncStageVisibility();
  restoreExteriorHeader();
  if (!instant) {
    foley.playWaterPlop();
    stageMgr.replayStaggerFold(player.z, 26);
    triggerStageTransition('返回主谷 · MAIN VALLEY', '实体折纸木桁架桥', '折纸小船已稳稳靠泊桥头码头', { pageTurn: true });
  }
  syncCameraAndLight(true);
  syncRoute4UI();
}

function handleRoute4Action(actionId) {
  if (!route4) return null;
  if (actionId === 'enter-route4') {
    if (route4FSM.state === 'INACTIVE') enterRoute4();
    else exitRoute4();
    return route4.getState();
  }
  if (actionId === 'toggle-sail') {
    const on = route4.toggleSailing();
    syncRoute4UI();
    return on;
  }
  if (actionId === 'drop-lantern') {
    const cnt = route4.dropTailLantern();
    foley.playWaterPlop();
    awardBranchStamp('bridge', '折纸小船漂流');
    showCabinNote('🏮 船尾暖光纸灯', `第 ${cnt} 盏折纸许愿河灯顺波飘在船尾，在冰蓝河面拖出一串温暖星光！`);
    return cnt;
  }
  if (actionId === 'penguins') {
    const cnt = route4.triggerPenguins();
    foley.playChime(true);
    showCabinNote('🐧 浮冰双企鹅', '两只戴小红围巾的纸艺小企鹅在浮冰上齐声转圈滑冰，向你的帆船拍翼致意！');
    return cnt;
  }
  if (actionId === 'beaver') {
    const cnt = route4.triggerBeaver();
    foley.playWaterPlop();
    showCabinNote('🦫 河岸小河狸', '暖棕小河狸啪嗒拍打尾巴溅起纸艺水花，欢迎你环岛巡游！');
    return cnt;
  }
  return null;
}

btnRoute4Enter?.addEventListener('click', (e) => { e.stopPropagation(); enterRoute4(); });
btnR4Sail?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute4Action('toggle-sail'); });
btnR4Lantern?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute4Action('drop-lantern'); });
btnR4Penguins?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute4Action('penguins'); });
btnR4Beaver?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute4Action('beaver'); });
btnR4Return?.addEventListener('click', (e) => { e.stopPropagation(); exitRoute4(); });

// 路线 5 · 书页背面烫金藏书票星图收集线状态机（INACTIVE / EXPLORE）
const exlibrisBarEl = document.getElementById('exlibris-bar');
const btnRoute5Enter = document.getElementById('btn-route5-enter');
const btnR5Next = document.getElementById('btn-r5-next');
const btnR5All = document.getElementById('btn-r5-all');
const btnR5Export = document.getElementById('btn-r5-export');
const btnR5Return = document.getElementById('btn-r5-return');
const btnR5LastPage = document.getElementById('btn-r5-lastpage');
const r5ProgressTipEl = document.getElementById('r5-progress-tip');

const route5FSM = {
  state: 'INACTIVE', // 'INACTIVE' | 'EXPLORE'
  parallaxX: 0,
  parallaxY: 0,
};

function syncRoute5UI() {
  const onBack = route5FSM.state !== 'INACTIVE';
  if (exlibrisBarEl) exlibrisBarEl.classList.toggle('is-hidden', !onBack);
  if (btnR5LastPage) {
    const canEnd = !!(pcStoryState.enabled && (pcStoryState.phase === 'truth' || pcStoryState.phase === 'ending'));
    btnR5LastPage.classList.toggle('is-hidden', !canEnd);
  }
  if (bottomBarEl && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && route1FSM.state === 'INACTIVE' && route2FSM.state === 'INACTIVE' && route3FSM.state === 'INACTIVE' && route4FSM.state === 'INACTIVE') {
    bottomBarEl.classList.toggle('is-cabin-hidden', onBack);
  }
  if (btnRoute5Enter) btnRoute5Enter.classList.toggle('is-active', onBack);
  if (route5) {
    const st = route5.getState();
    if (r5ProgressTipEl) {
      r5ProgressTipEl.textContent = st.finaleUnlocked
        ? '✦ 已集齐 5/5 枚雪花蜡封印章！中央极光纸艺大秀已盛大绽放 ✦'
        : `雪花蜡封印章 ${st.count} / ${st.total} · 点击星图蜡印或主谷地标收集`;
    }
    if (onBack && zoneSubEl) {
      zoneSubEl.textContent = `支线 5 · 书页背面烫金藏书票星图（${st.count}/${st.total}）`;
    }
  }
  syncCabinUI();
}

function syncRoute5Camera(instant = false, dt = 0.016) {
  if (!route5) return;
  const k = instant ? 1 : 1 - Math.exp(-dt * 4.8);
  const bo = route5.bookOrigin;
  const tx = bo.x + route5FSM.parallaxX * 1.6;
  const ty = bo.y + 0.8 + route5FSM.parallaxY * 0.5;
  const tz = bo.z - 0.6;
  camCurX = THREE.MathUtils.lerp(camCurX, tx, k);
  camCurY = THREE.MathUtils.lerp(camCurY, ty, k);
  camCurZ = THREE.MathUtils.lerp(camCurZ, tz, k);
  camera.position.set(bo.x + route5FSM.parallaxX * 2.8, bo.y + 18.8 + route5FSM.parallaxY * 0.8, bo.z + 24.5);
  camera.lookAt(camCurX, camCurY, camCurZ);
  keyLight.position.set(bo.x + 12, 26, bo.z + 16);
  keyLight.target.position.set(bo.x, 0.5, bo.z);
  keyLight.target.updateMatrixWorld();
}

function enterRoute5({ instant = false } = {}) {
  if (!route5) return;
  leaveAllSubModes('route5');

  route5FSM.state = 'EXPLORE';
  _r1TargetBg.setHex(0x131d36);
  foley.playCreaseFold(true);
  syncRoute5Camera(true, 0.016);
  syncStageVisibility();
  if (!instant) {
    const st = route5.getState();
    triggerStageTransition('支线五 · EX-LIBRIS', '书页背面 · 烫金藏书票星图', `已集齐 ${st.count}/${st.total} 枚雪花蜡印 · 集满解锁极光烟花冠`, { pageTurn: true });
    if (pcStoryState.enabled) {
      showCabinNote('支线 · 藏书票星图', '翻到书页背面，星图展开，蜡印一枚枚亮起。');
    } else {
      showCabinNote(
        '✨ 书页背面 · 烫金藏书票星图',
        `当前已集齐 ${st.count}/${st.total} 枚金色雪花蜡封印章！轻点星图上的 5 处蜡印解锁终极极光纸艺大秀！`,
      );
    }
  }
  syncRoute5UI();
}

function exitRoute5({ instant = false } = {}) {
  if (route5FSM.state === 'INACTIVE') return;
  hideCabinNote();
  route5FSM.state = 'INACTIVE';
  syncStageVisibility();
  restoreExteriorHeader();
  if (!instant) {
    foley.playCreaseFold(false);
    triggerStageTransition('翻回正面 · MAIN VALLEY', '初雪山谷立体书', '已翻回正面主谷，继续雪径漫游', { pageTurn: true });
  }
  syncCameraAndLight(true);
  syncRoute5UI();
}

const STAMP_STORY_LINES = {
  1: ['第一枚蜡印', '第一枚蜡印落下。书页轻轻响了一声。'],
  2: ['第二枚蜡印', '第二枚蜡印落下。木屋的灯晃了晃。'],
  3: ['第三枚蜡印', '第三枚蜡印落下。桥下的河水慢了一瞬。'],
  4: ['第四枚蜡印', '第四枚蜡印落下。圣诞树的星星亮了，亮得很慢。'],
  5: ['第五枚蜡印', '第五枚蜡印落下。整本书轻轻晃了一下。'],
};

function handleRoute5Action(actionId, payload = null) {
  if (!route5) return null;
  if (actionId === 'stamp') {
    const res = route5.unlockStamp(payload);
    if (res.unlocked) {
      foley.playDetentClick(2);
      if (res.complete) foley.playChime(true);
      syncRoute5UI();
      postToStoryParent({ type: 'fsv-story-wax-seals', count: res.count });
      if (pcStoryState.enabled) {
        const pair = STAMP_STORY_LINES[res.count] || [`第 ${res.count} 枚蜡印`, res.stamp.hint];
        showCabinNote(pair[0], pair[1]);
        if (res.complete) {
          pcPendingFinaleNote = true;
          if (!isEmbeddedBook) {
            setTimeout(() => {
              if (pcPendingFinaleNote) {
                pcPendingFinaleNote = false;
                showCabinNote('🎆 终极极光纸艺大秀解锁！', '五枚金色雪花蜡封印章全部点亮！中央极光烟花冠盛大绽放，随时可导出专属纪念藏书票！');
              }
            }, 900);
          }
        }
      } else {
        showCabinNote(
          res.complete ? '🎆 终极极光纸艺大秀解锁！' : `${res.stamp.label} · 已盖章 (${res.count}/${res.total})`,
          res.complete ? '五枚金色雪花蜡封印章全部点亮！中央极光烟花冠盛大绽放，点击下方导出专属纪念藏书票！' : res.stamp.hint,
        );
      }
    }
    return res;
  }
  if (actionId === 'next-stamp') {
    const st = route5.getState();
    const order = ['campfire', 'cabin', 'bridge', 'teddy', 'sleigh'];
    const nextId = order.find((id) => !st.collected.includes(id)) || 'sleigh';
    return handleRoute5Action('stamp', nextId);
  }
  if (actionId === 'all-stamps' || actionId === 'finale') {
    const res = route5.unlockAllStamps();
    foley.playChime(true);
    syncRoute5UI();
    postToStoryParent({ type: 'fsv-story-wax-seals', count: res.count || 5 });
    if (pcStoryState.enabled && !pcStoryState.truthPlayed) {
      pcPendingFinaleNote = true;
      showCabinNote('第五枚蜡印', '第五枚蜡印落下。整本书轻轻晃了一下。');
    } else {
      showCabinNote('🎆 五枚雪花蜡印全部点亮！', '中央烫金罗盘与翠绿折纸极光烟花冠已盛大弹起，随时可导出专属纪念电子藏书票！');
    }
    return res;
  }
  if (actionId === 'export') {
    const customSigner = r5SignerInputEl ? r5SignerInputEl.value : null;
    const exp = route5.exportExLibrisPng({ triggerDownload: payload !== false, signer: customSigner });
    foley.playChime(false);
    showCabinNote('📜 守灯人电子藏书票已生成', `已为您生成带「${route5.getSignerName?.() || '守灯人'}」落款的高清午夜蓝烫金藏书票 PNG！`);
    return exp;
  }
  return null;
}

btnRoute5Enter?.addEventListener('click', (e) => { e.stopPropagation(); enterRoute5(); });
btnR5Next?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute5Action('next-stamp'); });
btnR5All?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute5Action('all-stamps'); });
btnR5Export?.addEventListener('click', (e) => { e.stopPropagation(); handleRoute5Action('export', true); });
btnR5LastPage?.addEventListener('click', (e) => {
  e.stopPropagation();
  postToStoryParent({ type: 'fsv-story-open-ending', source: 'papercraft_exlibris' });
});
btnR5Return?.addEventListener('click', (e) => { e.stopPropagation(); exitRoute5(); });

// 立体书外景新增可交互机关控制（营火/花环路灯/森林小动物/圣诞树礼盒/圣诞雪橇）
let exteriorInteractCount = 0;
function triggerExteriorProp(kind) {
  exteriorInteractCount += 1;
  if (kind === 'campfire') {
    exteriorProps?.campfire?.trigger?.();
    route5?.unlockStamp?.('campfire');
    foley.playPopUp(1.1);
    if (pcStoryState.enabled) showCabinNote('《初雪》· 营火', '火苗跳起来，知更鸟叫了一声。');
    else showCabinNote('🔥 雪谷路边营火', '添上一根松木柴，橘红纸艺火舌蹿高，木标上的知更鸟欢快鸣叫起来！');
  } else if (kind === 'lantern-cart') {
    exteriorProps?.lanternCart?.trigger?.();
    foley.playChime(true);
    if (pcStoryState.enabled) showCabinNote('《初雪》· 推车贺卡', '推车里藏着贺卡：“圣诞快乐。明年见。”');
    else showCabinNote('🏮 复古花环礼品推车', '暖金纸艺灯笼随风轻晃，车厢里藏着寄往初雪山谷的冬日祝福贺卡！');
  } else if (kind === 'forest-animals') {
    exteriorProps?.forestAnimals?.trigger?.();
    foley.playChime(false);
    if (pcStoryState.enabled) showCabinNote('《初雪》· 林间小动物', '小动物跃起，又落回雪地。它们只记得圣诞夜。');
    else showCabinNote('🦌 林间小动物聚会', '铃铛驯鹿、小松鼠和雪兔齐齐弹簧雀跃，挂在鹿角上的金铃叮当作响！');
  } else if (kind === 'christmas-tree') {
    teddy.sparkleTree?.();
    teddy.bounceGifts?.();
    skyFX.launchFireworks();
    route5?.unlockStamp?.('teddy');
    foley.playChime(true);
    if (pcStoryState.enabled) showCabinNote('《守灯人》· 星愿圣诞树', '纸烟花升空。天空的边缘有一道淡淡的折痕。');
    else showCabinNote('🎄 河心星愿圣诞树', '树顶金星耀眼旋转，树下礼盒齐声弹跳，夜空绽放绚丽纸艺彩星烟花！');
  } else if (kind === 'santa-sleigh') {
    skyFX.triggerSleighFlyby?.();
    teddy.celebrate?.();
    route5?.unlockStamp?.('sleigh');
    foley.playChime(true);
    if (pcStoryState.enabled) showCabinNote('《远山》· 驯鹿雪橇', '雪橇绕山飞掠，星屑落在他肩上，许久不化。');
    else showCabinNote('🛷 圣诞老人驯鹿雪橇', '叮叮当！圣诞老人驾着驯鹿雪橇凌空绕飞，洒下满天极光星屑与礼花！');
  } else if (kind === 'snow-burst') {
    snowBoostTimer = 6.0;
    foley.playPopUp(1.3);
    if (pcStoryState.enabled) showCabinNote('《初雪》· 漫天纸雪', '雪落下来的时候，路就短了。');
    else showCabinNote('❄️ 漫天初雪飘飞', '山谷扬起一阵蓬松的纸艺大雪，雪花伴着极光温柔落下！');
  }
  return exteriorInteractCount;
}

const snowCount = isLowSpec ? 120 : 220;
const snowPos = new Float32Array(snowCount * 3);
const snowSpeed = new Float32Array(snowCount);
for (let i = 0; i < snowCount; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 38;
  snowPos[i * 3 + 1] = Math.random() * 16 + 0.5;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 40;
  snowSpeed[i] = 0.85 + Math.random() * 1.15;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPoints = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({ color: 0xfbf9f4, size: 0.16, transparent: true, opacity: 0.82, depthWrite: false })
);
scene.add(snowPoints);

/* ==================== 3. 轻巧泰迪右上方偏侧纸艺气泡对话系统 ==================== */
const TEDDY_GREETING =
  '（摇摇提灯）你好呀旅行者！我是守林小熊泰迪。一路走来，折纸雪谷是不是很奇妙？';

const TEDDY_CHOICES = [
  {
    id: 'book',
    label: '📖 聊起《守灯人手记》',
    reply: '木屋炉火、木桥灯笼、圣诞树和极光雪橇，全都藏在这本立体手记的纸折痕里哦！',
  },
  {
    id: 'tree',
    label: '🎄 河心圣诞树的魔法',
    reply: '这是我种下的魔法雪松！回到雪谷外面对着它握拳✊或张掌🖐️，星尘会随你聚散哦！',
  },
  {
    id: 'pinecone',
    label: '🌰 送泰迪一颗松果！',
    reply: '（开心地抱紧拐杖）呜！谢谢你的松果！看——冬夜烟花为你点亮啦，冬至快乐！',
  },
];

let teddyDialogOpen = false;
let teddyNear = false;
let snowBoostTimer = 0;
const visitedChoices = new Set();
const projVec = new THREE.Vector3();

function getActivePaperTeddyChoices() {
  if (!pcStoryState.enabled) return TEDDY_CHOICES;
  const list = [
    {
      id: 'book',
      label: '📖 聊起这本手记',
      reply: '“手记是她写的。”泰迪说，“字越写越大，怕看不清。”',
    },
    {
      id: 'tree',
      label: '🎄 河心圣诞树的魔法',
      reply: '“树散开的时候，照片就飞起来。”泰迪说，“那是她一生的冬天。”',
    },
    {
      id: 'pinecone',
      label: '🌰 送泰迪一颗松果',
      reply: '纸烟花展开，落下来变成纸屑一样的雪。“明年还来吗？”他问。',
    },
  ];
  if (pcStoryState.phase === 'truth' || pcStoryState.phase === 'ending') {
    list.push({
      id: '__last_page__',
      label: '✦ 翻开最后一页',
      reply: '“她翻到最后一页了。合上，还是再翻一页，你说了算。”',
      opensEnding: true,
    });
  }
  return list;
}

function renderTeddyOptions() {
  tpbOptionsEl.innerHTML = '';
  for (const ch of getActivePaperTeddyChoices()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tpb-opt' + (visitedChoices.has(ch.id) ? ' is-done' : '');
    btn.textContent = (visitedChoices.has(ch.id) ? '✓ ' : '▸ ') + ch.label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectTeddyChoice(ch.id);
    });
    tpbOptionsEl.appendChild(btn);
  }
}

function selectTeddyChoice(id) {
  const ch = getActivePaperTeddyChoices().find((c) => c.id === id);
  if (!ch) return;
  visitedChoices.add(ch.id);
  tpbTextEl.textContent = ch.reply;
  teddy.celebrate();
  skyFX.launchFireworks();
  snowBoostTimer = 3.2;
  foley.playChime(id === 'pinecone');
  renderTeddyOptions();
  if (ch.opensEnding) {
    setTeddyDialog(false);
    postToStoryParent({ type: 'fsv-story-open-ending', source: 'papercraft_teddy' });
  }
}

function setTeddyDialog(open) {
  teddyDialogOpen = !!open;
  if (teddyDialogOpen) hideCabinNote();
  teddyBubbleEl.classList.toggle('is-hidden', !teddyDialogOpen);
  if (teddyDialogOpen) {
    autoWalk = false;
    btnAutoWalk.classList.remove('is-on');
    btnAutoWalk.textContent = '自动漫步';
    tpbTextEl.textContent = pcStoryState.enabled
      ? '“你来了。”泰迪说，“她翻到这一页了。”'
      : TEDDY_GREETING;
    renderTeddyOptions();
    teddy.celebrate();
    foley.playChime(false);
  }
}

tpbCloseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setTeddyDialog(false);
});

/* ==================== 4. 流畅弹性操控与点击行走 ==================== */
const player = {
  z: WORLD_Z_START,
  lat: 0,
  x: pathCenterX(WORLD_Z_START),
  y: getWalkSurfaceY(WORLD_Z_START),
  walkPhase: 0,
  targetZ: null,
  targetLat: null,
};
let activeNearPortal = null;

function getBranchLatBounds(z) {
  // 分段放宽独立岔路的横向走廊，让小旅人可以顺着每条专属岔路走到入口前交互
  if (z < -19 && z > -33) return { min: -5.8, max: 12.6 };  // 左通木屋门前，右通支线1北岭缆车站门前
  if (z <= -40 && z >= -51) return { min: -6.4, max: 7.4 }; // 左通支线2冰窟活页，右通支线4折纸小船码头
  if (z < -46 && z > -70) return { min: -1.05, max: 1.05 }; // 实体木桥段护栏保护
  if (z <= -70 && z >= -87) return { min: -8.8, max: 8.8 }; // 河心圣诞平台：西通支线5星门，东通支线3糖果拱门
  return { min: -2.6, max: 2.6 };
}

function enterPortalById(id) {
  if (id === 'route1') enterRoute1();
  else if (id === 'route2') enterRoute2();
  else if (id === 'route3') enterRoute3();
  else if (id === 'route4') enterRoute4();
  else if (id === 'route5') enterRoute5();
}

portalHintEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (
    cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM
    || route1FSM.state !== 'INACTIVE'
    || route2FSM.state !== 'INACTIVE'
    || route3FSM.state !== 'INACTIVE'
    || route4FSM.state !== 'INACTIVE'
    || route5FSM.state !== 'INACTIVE'
  ) {
    clearPortalAndCabinHints();
    return;
  }
  if (activeNearPortal) enterPortalById(activeNearPortal.id);
});

const keys = new Set();
let holdForward = false;
let autoWalk = false;

// ── 立体书手机端横屏虚拟摇杆与触控交互状态（仅触屏或 ?mobile=1 激活）──
const paperMobile = {
  enabled: false,
  moveX: 0,
  moveY: 0,
  joyPointerId: null,
  landscapeDismissed: false,
  joyZone: null,
  joyBase: null,
  joyKnob: null,
  interactBtn: null,
  interactIco: null,
  interactLbl: null,
  backBtn: null,
  rotateOverlay: null,
};

const _tmpPropW = new THREE.Vector3();
function findNearestExteriorProp() {
  const candidates = [];
  if (exteriorProps) {
    const map = [
      ['campfire', 'campfire', '🔥', '添柴', 9.5],
      ['lanternCart', 'lantern-cart', '🏮', '灯车', 9.5],
      ['forestAnimals', 'forest-animals', '🦌', '逗鹿', 9.5],
    ];
    for (const [key, kind, ico, lbl, rad] of map) {
      const p = exteriorProps[key];
      if (!p?.obj || (p.entry?.spring?.x ?? 1) <= 0.25) continue;
      p.obj.getWorldPosition(_tmpPropW);
      const d = Math.hypot(player.x - _tmpPropW.x, player.z - _tmpPropW.z);
      if (d <= rad) candidates.push({ kind, ico, lbl, d });
    }
  }
  if (teddy?.xmasTree) {
    teddy.xmasTree.getWorldPosition(_tmpPropW);
    const d = Math.hypot(player.x - _tmpPropW.x, player.z - _tmpPropW.z);
    if (d <= 10.5) candidates.push({ kind: 'christmas-tree', ico: '🎄', lbl: '点亮树', d });
  }
  if (skyFX?.sleighObj && (skyFX.sleighEntry?.spring?.x ?? 0) > 0.25 && player.z < -76) {
    candidates.push({ kind: 'santa-sleigh', ico: '🛷', lbl: '唤雪橇', d: 9.8 });
  }
  candidates.sort((a, b) => a.d - b.d);
  return candidates[0] || null;
}

function bindMobileTap(el, handler) {
  if (!el) return;
  let downId = null;
  let sx = 0;
  let sy = 0;
  let lastFireAt = 0;
  const invoke = (e) => {
    const now = performance.now();
    if (now - lastFireAt < 340) return;
    lastFireAt = now;
    handler(e);
  };
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    downId = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    el.classList.add('is-pressed');
    try { el.setPointerCapture?.(e.pointerId); } catch (_) {}
  });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== downId) return;
    e.stopPropagation();
    e.preventDefault();
    downId = null;
    el.classList.remove('is-pressed');
    if (Math.hypot(e.clientX - sx, e.clientY - sy) < 30) {
      invoke(e);
    }
  });
  const cancel = (e) => {
    if (downId !== null && (!e || e.pointerId === downId)) {
      downId = null;
      el.classList.remove('is-pressed');
    }
  };
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('lostpointercapture', () => { downId = null; el.classList.remove('is-pressed'); });
  // 兜底保留原生 click（兼容自动化测试 el.click()，340ms 内自动去重不双触发）
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    invoke(e);
  });
}

function triggerPaperMobileInteract() {
  if (activeNearPortal) {
    enterPortalById(activeNearPortal.id);
    return activeNearPortal.id;
  }
  if (cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && (cabinFSM.near || cabinFSM.hovered || getZoneIdx(player.z) === 1)) {
    enterCabin();
    return 'cabin';
  }
  if (teddyNear && !teddyDialogOpen) {
    setTeddyDialog(true);
    return 'teddy';
  }
  const nearProp = findNearestExteriorProp();
  if (nearProp) {
    triggerExteriorProp(nearProp.kind);
    return nearProp.kind;
  }
  // 空白路段点击互动：触发一阵纸艺初雪飘飞彩蛋，彻底杜绝无响应“假死”
  triggerExteriorProp('snow-burst');
  return 'snow-burst';
}

function setupPaperMobileControls() {
  const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const modeParam = (qs?.get('mode') || '').toLowerCase();
  let parentDevice = null;
  try {
    if (window.parent && window.parent !== window && window.parent.FirstSnowDevice) {
      parentDevice = window.parent.FirstSnowDevice;
    }
  } catch (_) {}
  const forceDesktop = modeParam === 'desktop' || qs?.get('desktop') === '1' || qs?.get('mobile') === '0' || (parentDevice && parentDevice.isDesktop);
  if (forceDesktop) return;
  const forceMobile = modeParam === 'mobile' || qs?.get('mobile') === '1' || (parentDevice && parentDevice.isMobile);
  const isTouch = forceMobile
    || window.matchMedia?.('(pointer: coarse)')?.matches
    || ('ontouchstart' in window && navigator.maxTouchPoints > 0)
    || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  if (!isTouch) return;

  paperMobile.enabled = true;
  document.body.classList.add('is-pc-mobile');

  const hud = document.createElement('div');
  hud.id = 'pc-mobile-hud';
  hud.className = 'pc-mobile-hud';
  hud.innerHTML = `
    <div class="pc-m-rotate" id="pc-m-rotate" aria-hidden="true">
      <div class="pc-m-rotate-card">
        <div class="pc-m-rotate-ico">📖↻</div>
        <div class="pc-m-rotate-title">建议横屏翻阅纸艺立体书</div>
        <div class="pc-m-rotate-sub">左手摇杆沿雪径与北岭漫步 · 右手点击触发纸艺机关与支线入口</div>
        <div class="pc-m-rotate-btns">
          <button type="button" class="pc-m-rbtn is-primary" id="pc-m-btn-land">↻ 一键横屏全屏</button>
          <button type="button" class="pc-m-rbtn" id="pc-m-btn-keep">继续当前方向</button>
        </div>
      </div>
    </div>
    <div class="pc-m-joy-zone" id="pc-m-joy-zone" aria-label="立体书漫步摇杆">
      <div class="pc-m-joy-base" id="pc-m-joy-base">
        <div class="pc-m-joy-ring"></div>
        <div class="pc-m-joy-knob" id="pc-m-joy-knob"></div>
      </div>
    </div>
    <div class="pc-m-actions">
      <button type="button" class="pc-m-back-btn" id="pc-m-back-btn" title="返回 / 退出当前支线 (Esc)">↩</button>
      <button type="button" class="pc-m-interact-btn" id="pc-m-interact-btn" aria-label="立体书互动">
        <span class="pc-m-ia-ico" id="pc-m-ia-ico">✨</span>
        <span class="pc-m-ia-lbl" id="pc-m-ia-lbl">互动</span>
      </button>
    </div>
  `;
  document.body.appendChild(hud);

  paperMobile.rotateOverlay = hud.querySelector('#pc-m-rotate');
  paperMobile.joyZone = hud.querySelector('#pc-m-joy-zone');
  paperMobile.joyBase = hud.querySelector('#pc-m-joy-base');
  paperMobile.joyKnob = hud.querySelector('#pc-m-joy-knob');
  paperMobile.interactBtn = hud.querySelector('#pc-m-interact-btn');
  paperMobile.interactIco = hud.querySelector('#pc-m-ia-ico');
  paperMobile.interactLbl = hud.querySelector('#pc-m-ia-lbl');
  paperMobile.backBtn = hud.querySelector('#pc-m-back-btn');

  const isEmbedded = (() => { try { return window.self !== window.top; } catch (_) { return true; } })();
  const pcUA = navigator.userAgent || '';
  const isWeChatPC = /MicroMessenger/i.test(pcUA);
  const isQQPC = /MQQBrowser|QQBrowser/i.test(pcUA) && !isWeChatPC;
  const isIOSPC = /iPhone|iPad|iPod/i.test(pcUA);
  const isPaperFsNow = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const getPaperRawWH = () => {
    const r = document.documentElement.getBoundingClientRect();
    return {
      pw: Math.max(1, Math.round(r.width || window.innerWidth || document.documentElement.clientWidth || 1)),
      ph: Math.max(1, Math.round(r.height || window.innerHeight || document.documentElement.clientHeight || 1)),
    };
  };
  paperMobile.virtualLandscape = false;
  const applyPaperVL = (enable) => {
    const { pw, ph } = getPaperRawWH();
    const can = !!enable && !isEmbedded && ph > pw + 20;
    paperMobile.virtualLandscape = can;
    window.__pcVirtualLandscape = can;
    if (can) {
      document.documentElement.style.setProperty('--vl-w', `${ph}px`);
      document.documentElement.style.setProperty('--vl-h', `${pw}px`);
      document.body.classList.add('is-virtual-landscape');
    } else {
      document.documentElement.style.removeProperty('--vl-w');
      document.documentElement.style.removeProperty('--vl-h');
      document.body.classList.remove('is-virtual-landscape');
    }
    window.dispatchEvent(new Event('resize'));
    return can;
  };
  paperMobile.setVirtualLandscape = applyPaperVL;

  // 独立页打开时，在顶栏补一颗紧凑全屏/横屏 SVG 切换键（永不缺字，微信/QQ浏览器兼容）
  if (!isEmbedded) {
    const topAct = document.querySelector('.top-actions');
    if (topAct && !document.getElementById('btn-pc-vl')) {
      const SVG_PC_ENTER = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
      const SVG_PC_EXIT = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';
      const vlBtn = document.createElement('button');
      vlBtn.id = 'btn-pc-vl';
      vlBtn.type = 'button';
      vlBtn.className = 'pill-btn ghost';
      const syncPcVlBtn = () => {
        const on = paperMobile.virtualLandscape || isPaperFsNow();
        vlBtn.innerHTML = on ? `${SVG_PC_EXIT}<span>退出</span>` : `${SVG_PC_ENTER}<span>横屏</span>`;
        vlBtn.title = on ? '退出横屏 / 全屏' : '切换横屏 / 全屏（微信与 QQ 浏览器兼容）';
      };
      syncPcVlBtn();
      paperMobile.syncVlBtn = syncPcVlBtn;
      topAct.insertBefore(vlBtn, topAct.firstChild);
      vlBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (paperMobile.virtualLandscape || isPaperFsNow()) {
          if (paperMobile.virtualLandscape) applyPaperVL(false);
          if (isPaperFsNow()) {
            try {
              if (document.exitFullscreen) await document.exitFullscreen();
              else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
            } catch (_) {}
          }
          syncPcVlBtn();
          return;
        }
        if (isWeChatPC || isIOSPC) {
          applyPaperVL(true);
          syncPcVlBtn();
          return;
        }
        try {
          if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
          else if (document.documentElement.webkitRequestFullscreen) document.documentElement.webkitRequestFullscreen();
        } catch (_) {}
        try { await screen.orientation?.lock?.('landscape'); } catch (_) {}
        syncPcVlBtn();
        setTimeout(() => {
          const { pw, ph } = getPaperRawWH();
          if (ph > pw + 40 && !paperMobile.virtualLandscape) applyPaperVL(true);
          syncPcVlBtn();
          window.dispatchEvent(new Event('resize'));
        }, isQQPC ? 480 : 240);
      });
    }
  }

  const syncOrient = () => {
    const { pw, ph } = getPaperRawWH();
    if (pw > ph + 20 && paperMobile.virtualLandscape) applyPaperVL(false);
    else if (paperMobile.virtualLandscape && ph > pw + 20) {
      document.documentElement.style.setProperty('--vl-w', `${ph}px`);
      document.documentElement.style.setProperty('--vl-h', `${pw}px`);
    }
    const isPortrait = ph > pw + 40 && !paperMobile.virtualLandscape;
    const show = isPortrait && !paperMobile.landscapeDismissed && !isEmbedded && !forceMobile;
    paperMobile.rotateOverlay?.classList.toggle('is-visible', show);
    paperMobile.rotateOverlay?.setAttribute('aria-hidden', String(!show));
    paperMobile.syncVlBtn?.();
  };
  syncOrient();
  window.addEventListener('resize', syncOrient);
  window.addEventListener('orientationchange', syncOrient);
  document.addEventListener('fullscreenchange', syncOrient);
  document.addEventListener('webkitfullscreenchange', syncOrient);

  hud.querySelector('#pc-m-btn-land')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    paperMobile.landscapeDismissed = true;
    if (isWeChatPC || isIOSPC) {
      applyPaperVL(true);
      syncOrient();
      return;
    }
    try {
      if (!isPaperFsNow()) {
        if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
        else if (document.documentElement.webkitRequestFullscreen) document.documentElement.webkitRequestFullscreen();
      }
    } catch (_) {}
    try { await screen.orientation?.lock?.('landscape'); } catch (_) {}
    setTimeout(() => {
      const { pw, ph } = getPaperRawWH();
      if (ph > pw + 40 && !paperMobile.virtualLandscape) applyPaperVL(true);
      syncOrient();
      window.dispatchEvent(new Event('resize'));
    }, isQQPC ? 480 : 240);
    syncOrient();
  });
  hud.querySelector('#pc-m-btn-keep')?.addEventListener('click', (e) => {
    e.stopPropagation();
    paperMobile.landscapeDismissed = true;
    syncOrient();
  });

  const JOY_R = 33;
  let ox = 0, oy = 0;
  const setJoy = (nx, ny) => {
    paperMobile.moveX = THREE.MathUtils.clamp(nx, -1, 1);
    paperMobile.moveY = THREE.MathUtils.clamp(ny, -1, 1);
    if (paperMobile.joyKnob) {
      paperMobile.joyKnob.style.transform = `translate(${(paperMobile.moveX * JOY_R).toFixed(1)}px, ${(-paperMobile.moveY * JOY_R).toFixed(1)}px)`;
    }
  };
  const resetJoy = () => {
    paperMobile.joyPointerId = null;
    paperMobile.joyBase?.classList.remove('is-active');
    setJoy(0, 0);
  };
  const applyJoyPt = (cx, cy) => {
    const dsx = cx - ox, dsy = cy - oy;
    const dx = paperMobile.virtualLandscape ? dsy : dsx;
    const dy = paperMobile.virtualLandscape ? -dsx : dsy;
    const d = Math.hypot(dx, dy);
    const c = Math.min(JOY_R, d);
    const a = Math.atan2(dy, dx);
    if (d > 6) {
      player.targetZ = null;
      player.targetLat = null;
      setJoy((Math.cos(a) * c) / JOY_R, (-Math.sin(a) * c) / JOY_R);
    } else {
      setJoy(0, 0);
    }
  };
  paperMobile.joyZone.addEventListener('pointerdown', (e) => {
    if (paperMobile.joyPointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();
    paperMobile.joyPointerId = e.pointerId;
    paperMobile.joyZone.setPointerCapture?.(e.pointerId);
    const r = paperMobile.joyBase.getBoundingClientRect();
    ox = r.left + r.width * 0.5;
    oy = r.top + r.height * 0.5;
    paperMobile.joyBase.classList.add('is-active');
    applyJoyPt(e.clientX, e.clientY);
  });
  paperMobile.joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== paperMobile.joyPointerId) return;
    e.preventDefault();
    e.stopPropagation();
    applyJoyPt(e.clientX, e.clientY);
  });
  const endJoy = (e) => {
    if (e.pointerId !== paperMobile.joyPointerId) return;
    e.stopPropagation();
    resetJoy();
  };
  paperMobile.joyZone.addEventListener('pointerup', endJoy);
  paperMobile.joyZone.addEventListener('pointercancel', endJoy);
  paperMobile.joyZone.addEventListener('lostpointercapture', () => { if (paperMobile.joyPointerId !== null) resetJoy(); });

  // 使用独立 pointerId 的 pointerdown/pointerup（+ click 去重兜底），确保左手推摇杆时右手点交互/返回 100% 灵敏不吞触控
  bindMobileTap(paperMobile.interactBtn, () => {
    triggerPaperMobileInteract();
  });
  bindMobileTap(paperMobile.backBtn, () => {
    if (!exitCurrentSubMode()) {
      closeWorld();
    }
  });

  paperMobile.setJoy = setJoy;
  paperMobile.resetJoy = resetJoy;
}

function updatePaperMobileUI() {
  if (!paperMobile.enabled) return;
  const canWalk = (
    (cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM
      && route1FSM.state === 'INACTIVE'
      && route2FSM.state === 'INACTIVE'
      && route3FSM.state === 'INACTIVE'
      && route4FSM.state === 'INACTIVE'
      && route5FSM.state === 'INACTIVE'
      && !teddyDialogOpen)
    || route1FSM.state === 'EXPLORE'
    || route4FSM.state === 'EXPLORE'
  );
  paperMobile.joyZone?.classList.toggle('is-hidden', !canWalk);
  document.body.classList.toggle('is-pc-submode-static', !canWalk);
  if (!canWalk && (paperMobile.moveX !== 0 || paperMobile.moveY !== 0)) {
    paperMobile.resetJoy?.();
  }

  const inMain = cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM
    && route1FSM.state === 'INACTIVE'
    && route2FSM.state === 'INACTIVE'
    && route3FSM.state === 'INACTIVE'
    && route4FSM.state === 'INACTIVE'
    && route5FSM.state === 'INACTIVE';
  paperMobile.interactBtn?.classList.toggle('is-hidden', !inMain || teddyDialogOpen);
  if (paperMobile.backBtn) {
    const inSub = !inMain || teddyDialogOpen;
    paperMobile.backBtn.classList.toggle('is-in-sub', inSub);
    const desiredBackText = inSub ? '↩ 返回' : '↩';
    if (paperMobile.backBtn.textContent !== desiredBackText) {
      paperMobile.backBtn.textContent = desiredBackText;
    }
  }

  if (inMain && !teddyDialogOpen) {
    if (activeNearPortal) {
      const map = {
        route1: ['🚡', '坐缆车'],
        route2: ['🧊', '进冰窟'],
        route3: ['🎁', '进工坊'],
        route4: ['⛵', '乘小船'],
        route5: ['✨', '藏书票'],
      };
      const [ico, lbl] = map[activeNearPortal.id] || ['✨', '进入'];
      if (paperMobile.interactIco) paperMobile.interactIco.textContent = ico;
      if (paperMobile.interactLbl) paperMobile.interactLbl.textContent = lbl;
      paperMobile.interactBtn?.classList.add('is-highlighted');
    } else if (cabinFSM.near) {
      if (paperMobile.interactIco) paperMobile.interactIco.textContent = '🏠';
      if (paperMobile.interactLbl) paperMobile.interactLbl.textContent = '进木屋';
      paperMobile.interactBtn?.classList.add('is-highlighted');
    } else if (teddyNear) {
      if (paperMobile.interactIco) paperMobile.interactIco.textContent = '🏮';
      if (paperMobile.interactLbl) paperMobile.interactLbl.textContent = '问好';
      paperMobile.interactBtn?.classList.add('is-highlighted');
    } else {
      const nearProp = findNearestExteriorProp();
      if (nearProp) {
        if (paperMobile.interactIco) paperMobile.interactIco.textContent = nearProp.ico;
        if (paperMobile.interactLbl) paperMobile.interactLbl.textContent = nearProp.lbl;
        paperMobile.interactBtn?.classList.add('is-highlighted');
      } else {
        if (paperMobile.interactIco) paperMobile.interactIco.textContent = '❄️';
        if (paperMobile.interactLbl) paperMobile.interactLbl.textContent = '飘雪';
        paperMobile.interactBtn?.classList.remove('is-highlighted');
      }
    }
  }
}
setupPaperMobileControls();

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function getZoneLabel(z) {
  if (z > -20) return '第 1 段 · 初雪林间小径';
  if (z > -46) return '第 2 段 · 圣诞盒式木屋门前';
  if (z > -69) return '第 3 段 · 实体折纸木桁架桥';
  if (z > -84) return '第 4 段 · 河心圣诞平台 & 小熊泰迪';
  return '第 5 段 · 极光雪山与驯鹿雪橇';
}

function getZoneIdx(z) {
  if (z > -20) return 0;
  if (z > -46) return 1;
  if (z > -69) return 2;
  if (z > -84) return 3;
  return 4;
}

function closeWorld() {
  leaveAllSubModes();
  foley.setFireplaceCrackle(false);
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'close-papercraft' }, '*');
      window.parent.postMessage({ type: 'close-papercraft-book' }, '*');
      return;
    }
  } catch (_) {}
  if (window.history.length > 1 && document.referrer && document.referrer.includes('first-snow-valley')) {
    window.history.back();
  } else {
    window.location.href = '../index.html';
  }
}

/* ==================== 4B. 确定性五态剖面木屋状态机、微距运镜与机关交互 ==================== */
const CABIN_STATES = {
  EXTERIOR_ROAM: 'EXTERIOR_ROAM',
  OPENING_FACADE: 'OPENING_FACADE',
  INTERIOR_DIORAMA: 'INTERIOR_DIORAMA',
  INTERIOR_NOTE: 'INTERIOR_NOTE',
  CLOSING_FACADE: 'CLOSING_FACADE',
};

const cabinFSM = {
  state: CABIN_STATES.EXTERIOR_ROAM,
  openT: 0,
  openDur: 1.25,
  closeDur: 1.05,
  near: false,
  hovered: false,
  yawRad: 0,
  pitchRad: 0,
  targetYawRad: 0,
  targetPitchRad: 0,
  zoom: 1.0,
  targetZoom: 1.0,
  noteText: '',
  noteTimer: 0,
  savedPose: null,
  manualFreeze: false,
  pullDragging: false,
  pullDragStartX: 0,
  pullDragStartVal: 0.57,
  pullLastTickVal: 0.57,
  pullDragMoved: false,
  hoverActionId: null,
};

const _tmpCamPos = new THREE.Vector3();
const _tmpCamLook = new THREE.Vector3();
const _tmpLocalPos = new THREE.Vector3();
const _tmpLocalLook = new THREE.Vector3();
const _tmpScaleOne = new THREE.Vector3(1, 1, 1);

function computeCabinHeroCamera(outPos, outLook, yawRad = 0, pitchRad = 0, zoom = 1.0) {
  cabin.entry.hinge.updateMatrixWorld(true);
  const m = cabin.ctrl.root.matrixWorld;
  // 木屋局部坐标中心：宽 4.6、高 2.65、深 3.8（scale=1.12）
  const cx = 0.0;
  const cy = 1.44;
  const cz = -0.25;
  const dist = 10.6 * THREE.MathUtils.clamp(zoom, 0.80, 1.18);
  const clampedYaw = THREE.MathUtils.clamp(yawRad, -0.384, 0.384);     // ±22°
  const clampedPitch = THREE.MathUtils.clamp(pitchRad, -0.209, 0.209); // ±12°
  const elev = 0.09 + clampedPitch;

  _tmpLocalLook.set(cx, cy, cz);
  _tmpLocalPos.set(
    cx + Math.sin(clampedYaw) * Math.cos(elev) * dist,
    cy + Math.sin(elev) * dist + 0.36,
    cz + Math.cos(clampedYaw) * Math.cos(elev) * dist
  );
  outPos.copy(_tmpLocalPos).applyMatrix4(m);
  outLook.copy(_tmpLocalLook).applyMatrix4(m);
}

function showCabinNote(title, text) {
  if (teddyDialogOpen) setTeddyDialog(false);
  cabinFSM.noteText = text || '';
  if (cnbTitleEl) cnbTitleEl.textContent = title || '✂️ 守灯人纸艺批注';
  if (cnbTextEl) cnbTextEl.textContent = cabinFSM.noteText;
  if (cabinNoteBubbleEl) cabinNoteBubbleEl.classList.toggle('is-hidden', !cabinFSM.noteText);
  if (cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA && cabinFSM.noteText) {
    cabinFSM.state = CABIN_STATES.INTERIOR_NOTE;
  }
  cabinFSM.noteTimer = 6.5;
}

function hideCabinNote() {
  cabinFSM.noteText = '';
  cabinFSM.noteTimer = 0;
  if (cabinNoteBubbleEl) cabinNoteBubbleEl.classList.add('is-hidden');
  if (cabinFSM.state === CABIN_STATES.INTERIOR_NOTE) {
    cabinFSM.state = CABIN_STATES.INTERIOR_DIORAMA;
  }
}

function updateHoverTagUI(actionId, clientX = null, clientY = null) {
  const prev = cabinFSM.hoverActionId;
  const label = cabin.ctrl.setHoverAction(actionId);
  cabinFSM.hoverActionId = actionId || null;
  if (!cabinHoverTagEl) return label;
  if (!actionId || !label || (cabinFSM.state !== CABIN_STATES.INTERIOR_DIORAMA && cabinFSM.state !== CABIN_STATES.INTERIOR_NOTE)) {
    cabinHoverTagEl.classList.add('is-hidden');
    cabinHoverTagEl.setAttribute('aria-hidden', 'true');
    return '';
  }
  cabinHoverTagEl.textContent = `✦ ${label}`;
  cabinHoverTagEl.classList.remove('is-hidden');
  cabinHoverTagEl.setAttribute('aria-hidden', 'false');
  const px = clientX !== null ? clientX : window.innerWidth * 0.56;
  const py = clientY !== null ? clientY : window.innerHeight * 0.44;
  const clampedX = THREE.MathUtils.clamp(px + 14, 16, window.innerWidth - 210);
  const clampedY = THREE.MathUtils.clamp(py - 34, 62, window.innerHeight - 96);
  cabinHoverTagEl.style.left = `${clampedX}px`;
  cabinHoverTagEl.style.top = `${clampedY}px`;
  return label;
}

function syncLanternButtonUI() {
  if (!btnHangingLantern) return;
  const on = cabin.ctrl.getInteriorState().lanternOn;
  btnHangingLantern.textContent = on ? '🏮 提灯：亮' : '🕯️ 炉火夜读';
  btnHangingLantern.classList.toggle('is-night-mode', !on);
}

function syncCabinUI() {
  const inInterior = cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM;
  const inMainRoam = !inInterior
    && route1FSM.state === 'INACTIVE'
    && route2FSM.state === 'INACTIVE'
    && route3FSM.state === 'INACTIVE'
    && route4FSM.state === 'INACTIVE'
    && route5FSM.state === 'INACTIVE';
  const nearOrDesktopHover = paperMobile.enabled
    ? cabinFSM.near
    : (cabinFSM.near || cabinFSM.hovered || getZoneIdx(player.z) === 1);
  const showEnter = inMainRoam && nearOrDesktopHover && !teddyDialogOpen;
  if (btnEnterCabin) btnEnterCabin.classList.toggle('is-hidden', !showEnter);
  if (btnCloseCabin) btnCloseCabin.classList.toggle('is-hidden', !inInterior);
  if (cabinInteriorBarEl) {
    const showDock = cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA || cabinFSM.state === CABIN_STATES.INTERIOR_NOTE;
    cabinInteriorBarEl.classList.toggle('is-hidden', !showDock);
  }
  if (bottomBarEl) bottomBarEl.classList.toggle('is-cabin-hidden', !inMainRoam);
  if (cabinHintEl) {
    const showHint = inMainRoam && nearOrDesktopHover && !teddyDialogOpen;
    cabinHintEl.classList.toggle('is-hidden', !showHint);
    if (showHint && paperMobile.enabled) {
      const mobTxt = '🏠 靠近木屋 · 点此或「进木屋」掀开内景';
      if (cabinHintEl.textContent !== mobTxt) cabinHintEl.textContent = mobTxt;
    }
  }
  if (!inInterior) {
    updateHoverTagUI(null);
  }
  syncLanternButtonUI();
  syncTopCloseBookBtn();
}

function enterCabin({ instant = false } = {}) {
  if (cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA || cabinFSM.state === CABIN_STATES.OPENING_FACADE) {
    if (instant) setCabinOpenProgress(1.0);
    return;
  }
  if (route1FSM.state !== 'INACTIVE') exitRoute1({ instant: true });
  if (route2FSM.state !== 'INACTIVE') exitRoute2({ instant: true });
  if (route3FSM.state !== 'INACTIVE') exitRoute3({ instant: true });
  if (route4FSM.state !== 'INACTIVE') exitRoute4({ instant: true });
  if (route5FSM.state !== 'INACTIVE') exitRoute5({ instant: true });
  awardBranchStamp('cabin', '守灯人木屋');
  if (teddyDialogOpen) setTeddyDialog(false);
  autoWalk = false;
  holdForward = false;
  player.targetZ = null;
  btnAutoWalk.classList.remove('is-on');
  btnAutoWalk.textContent = '自动漫步';

  // 确保木屋本身已从书页立起并保持开启
  cabin.entry.keepOpen = true;
  cabin.entry.forceOpen = true;
  cabin.entry.spring.target = 1;
  cabin.entry.spring.x = 1;
  cabin.entry.spring.v = 0;
  cabin.entry.hinge.rotation.x = 0;
  cabin.entry.hinge.visible = true;
  cabin.entry.hinge.updateMatrixWorld(true);

  // 保存外部漫游相机位姿
  if (!cabinFSM.savedPose) {
    cabinFSM.savedPose = {
      pos: camera.position.clone(),
      look: new THREE.Vector3(camCurX, camCurY + (player.z < -68 ? 4.85 : 1.4), camCurZ - 1.5),
      fov: camera.fov,
      blurMax: tiltShift.uniforms.uBlurMax.value,
    };
  }

  cabinFSM.manualFreeze = false;
  cabinFSM.yawRad = cabinFSM.targetYawRad = 0;
  cabinFSM.pitchRad = cabinFSM.targetPitchRad = 0;
  cabinFSM.zoom = cabinFSM.targetZoom = 1.0;

  foley.playCreaseFold(true);
  foley.setFireplaceCrackle(true, 0.72);

  if (instant) {
    cabinFSM.openT = 1.0;
    cabinFSM.state = CABIN_STATES.INTERIOR_DIORAMA;
    cabin.ctrl.setOpenProgress(1.0, clock.elapsedTime);
    applyCabinCameraBlend(1.0);
  } else {
    cabinFSM.state = CABIN_STATES.OPENING_FACADE;
    if (pcStoryState.enabled) {
      triggerStageTransition('第二幕 · 《灯》', '盒式木屋', '窗子亮着。两杯可可，一杯冒着气，一杯凉了。', { pageTurn: false });
      showCabinNote('《灯》· 盒式木屋', '木屋像书一样打开。壁炉、袜子、椅子、猫，一样不少。只是没有人。');
    } else {
      triggerStageTransition('剖面剧场 · CUTAWAY CABIN', '守灯人圣诞木屋内景', '拖拽壁炉拉条 / 转窗外夜色 / 点星树与小橘猫', { pageTurn: false });
    }
  }
  syncCabinUI();
}

function exitCabin({ instant = false } = {}) {
  if (cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM) return;
  hideCabinNote();
  updateHoverTagUI(null);
  cabinFSM.pullDragging = false;
  cabinFSM.manualFreeze = false;
  foley.playCreaseFold(false);
  foley.setFireplaceCrackle(false);

  if (instant) {
    cabinFSM.openT = 0.0;
    cabinFSM.state = CABIN_STATES.EXTERIOR_ROAM;
    cabin.ctrl.setOpenProgress(0.0, clock.elapsedTime);
    cabin.entry.keepOpen = false;
    cabin.entry.forceOpen = false;
    if (cabinFSM.savedPose) {
      camera.position.copy(cabinFSM.savedPose.pos);
      camera.fov = cabinFSM.savedPose.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(cabinFSM.savedPose.look);
      tiltShift.uniforms.uBlurMax.value = cabinFSM.savedPose.blurMax;
      cabinFSM.savedPose = null;
    } else {
      syncCameraAndLight(true);
    }
    restoreExteriorHeader();
  } else {
    cabinFSM.state = CABIN_STATES.CLOSING_FACADE;
  }
  syncCabinUI();
}

function applyCabinCameraBlend(t) {
  const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  computeCabinHeroCamera(_tmpCamPos, _tmpCamLook, cabinFSM.yawRad, cabinFSM.pitchRad, cabinFSM.zoom);
  const sp = cabinFSM.savedPose || {
    pos: new THREE.Vector3(camCurX + 9.0, camCurY + 22.6, camCurZ + 32.5),
    look: new THREE.Vector3(camCurX, camCurY + 1.4, camCurZ - 1.5),
    fov: 23,
    blurMax: 4.5,
  };
  camera.position.lerpVectors(sp.pos, _tmpCamPos, ease);
  const lookBlend = _tmpLocalLook.lerpVectors(sp.look, _tmpCamLook, ease);
  camera.fov = THREE.MathUtils.lerp(sp.fov, 29.0, ease);
  camera.updateProjectionMatrix();
  camera.lookAt(lookBlend);
  tiltShift.uniforms.uBlurMax.value = THREE.MathUtils.lerp(sp.blurMax, 0.95, ease);
  // 同步外部主光聚焦木屋剖面，保证柔和外阴影与室内壁炉光和谐交融
  keyLight.position.set(cabin.pos.x + 14, 26, cabin.pos.z + 18);
  keyLight.target.position.set(cabin.pos.x, 1.5, cabin.pos.z);
  keyLight.target.updateMatrixWorld();
}

function setCabinOpenProgress(t) {
  const clamped = THREE.MathUtils.clamp(Number(t) || 0, 0, 1);
  if (!cabinFSM.savedPose && clamped > 0) {
    cabinFSM.savedPose = {
      pos: camera.position.clone(),
      look: new THREE.Vector3(camCurX, camCurY + (player.z < -68 ? 4.85 : 1.4), camCurZ - 1.5),
      fov: camera.fov,
      blurMax: tiltShift.uniforms.uBlurMax.value,
    };
  }
  cabin.entry.keepOpen = clamped > 0;
  cabin.entry.forceOpen = clamped > 0;
  if (clamped > 0) {
    cabin.entry.spring.target = 1;
    cabin.entry.spring.x = 1;
    cabin.entry.spring.v = 0;
    cabin.entry.hinge.rotation.x = 0;
    cabin.entry.hinge.visible = true;
    cabin.entry.hinge.updateMatrixWorld(true);
  }
  cabinFSM.openT = clamped;
  cabinFSM.manualFreeze = clamped > 0 && clamped < 1;
  if (clamped <= 0.001) {
    cabinFSM.state = CABIN_STATES.EXTERIOR_ROAM;
    cabinFSM.manualFreeze = false;
    foley.setFireplaceCrackle(false);
  } else if (clamped >= 0.999) {
    cabinFSM.state = CABIN_STATES.INTERIOR_DIORAMA;
    cabinFSM.manualFreeze = false;
  } else {
    cabinFSM.state = CABIN_STATES.OPENING_FACADE;
  }
  cabin.ctrl.setOpenProgress(clamped, clock.elapsedTime);
  applyCabinCameraBlend(clamped);
  syncCabinUI();
}

function handleInteriorAction(actionId) {
  if (actionId === 'pull-tab') {
    const r = cabin.ctrl.triggerPullTab();
    foley.playPullTabSlide(r.level);
    foley.playDetentClick(r.level);
    foley.setFireplaceCrackle(true, 0.45 + r.level * 0.45);
    if (pcStoryState.enabled) showCabinNote('《灯》· 调火', '火苗随纸条升降。');
    else showCabinNote(`🔥 壁炉添柴纸条 · ${r.label}`, r.note);
    return r;
  }
  if (actionId === 'window-volvelle') {
    const r = cabin.ctrl.triggerWindowVolvelle();
    foley.playPullTabSlide(1.4);
    foley.playChime(false);
    if (pcStoryState.enabled) showCabinNote('《灯》· 夜色转盘', '窗外一格格变暗。最后一格，星星排得很整齐。');
    else showCabinNote(`🌌 六格窗夜色转盘 · ${r.label}`, r.note);
    return r;
  }
  if (actionId === 'paper-tree') {
    const r = cabin.ctrl.triggerTreeLights();
    foley.playChime(r.on);
    showCabinNote(r.on ? '🎄 十字插接纸艺圣诞树 · 点亮' : '🎄 十字插接纸艺圣诞树 · 静谧', r.note);
    return r;
  }
  if (actionId === 'orange-cat') {
    const r = cabin.ctrl.triggerCat();
    foley.playChime(true);
    if (pcStoryState.enabled) showCabinNote('《灯》· 小橘猫', '猫睁开眼睛，呼噜声很轻。');
    else showCabinNote('🐈 炉前纸艺小橘猫', r.note);
    return r;
  }
  if (actionId === 'tea-table') {
    const r = cabin.ctrl.triggerTeaTable();
    foley.playPopUp(1.3);
    if (pcStoryState.enabled) showCabinNote('《灯》· 茶几', '可可不烫。微缩树的叶子是碎纸。');
    else showCabinNote('☕ 守灯人的圆茶几 · 微缩碎纸树', r.note);
    return r;
  }
  if (actionId === 'wall-clock') {
    const r = cabin.ctrl.triggerClock();
    foley.playClockChime();
    if (pcStoryState.enabled) showCabinNote('《灯》· 挂钟', '钟停在十一点四十七分。');
    else showCabinNote('🕰️ 右墙纸艺摆钟 · 23:40', r.note);
    return r;
  }
  if (actionId === 'stockings') {
    const r = cabin.ctrl.triggerStockings();
    foley.playPopUp(1.18);
    foley.playChime(true);
    if (pcStoryState.enabled) showCabinNote('《灯》· 针织袜', '袜子一双比一双大。最小的一双，只有巴掌长。');
    else showCabinNote('🧦 壁炉台圣诞袜彩蛋', r.note);
    return r;
  }
  if (actionId === 'hanging-lantern') {
    const r = cabin.ctrl.toggleLantern();
    foley.playDetentClick(r.lanternOn ? 2 : 0);
    syncLanternButtonUI();
    showCabinNote(`🏮 垂挂提灯 · ${r.modeLabel}`, r.note);
    return r;
  }
  return null;
}

btnEnterCabin?.addEventListener('click', (e) => { e.stopPropagation(); enterCabin(); });
cabinHintEl?.addEventListener('click', (e) => { e.stopPropagation(); enterCabin(); });
btnCloseCabin?.addEventListener('click', (e) => { e.stopPropagation(); exitCabin(); });
cnbCloseBtn?.addEventListener('click', (e) => { e.stopPropagation(); hideCabinNote(); });
btnPullTab?.addEventListener('click', (e) => { e.stopPropagation(); handleInteriorAction('pull-tab'); });
btnWindowVolvelle?.addEventListener('click', (e) => { e.stopPropagation(); handleInteriorAction('window-volvelle'); });
btnPaperTree?.addEventListener('click', (e) => { e.stopPropagation(); handleInteriorAction('paper-tree'); });
btnPaperCat?.addEventListener('click', (e) => { e.stopPropagation(); handleInteriorAction('orange-cat'); });
btnHangingLantern?.addEventListener('click', (e) => { e.stopPropagation(); handleInteriorAction('hanging-lantern'); });

window.addEventListener('keydown', (e) => {
  const ae = document.activeElement;
  if (e.isComposing || (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable) && e.key !== 'Escape')) return;
  if (e.key === 'Escape') {
    // 分层 Esc：1) 木屋剖面内景优先合上 2) 路线 1 北岭山脊返回主山谷 3) 关闭整本立体书
    if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) {
      e.preventDefault();
      e.stopPropagation();
      exitCabin();
      return;
    }
    if (route1FSM.state !== 'INACTIVE') {
      e.preventDefault();
      e.stopPropagation();
      exitRoute1();
      return;
    }
    if (route2FSM.state !== 'INACTIVE') {
      e.preventDefault();
      e.stopPropagation();
      exitRoute2();
      return;
    }
    if (route3FSM.state !== 'INACTIVE') {
      e.preventDefault();
      e.stopPropagation();
      exitRoute3();
      return;
    }
    if (route4FSM.state !== 'INACTIVE') {
      e.preventDefault();
      e.stopPropagation();
      exitRoute4();
      return;
    }
    if (route5FSM.state !== 'INACTIVE') {
      e.preventDefault();
      e.stopPropagation();
      exitRoute5();
      return;
    }
    if (teddyDialogOpen) { setTeddyDialog(false); return; }
    closeWorld();
    return;
  }
  if (e.code === 'KeyE' && !e.repeat) {
    if (cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA || cabinFSM.state === CABIN_STATES.INTERIOR_NOTE) {
      exitCabin();
      return;
    }
    if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM || route1FSM.state !== 'INACTIVE' || route2FSM.state !== 'INACTIVE' || route3FSM.state !== 'INACTIVE' || route4FSM.state !== 'INACTIVE' || route5FSM.state !== 'INACTIVE') return;
    if (teddyDialogOpen) { setTeddyDialog(false); return; }
    if (activeNearPortal) { enterPortalById(activeNearPortal.id); return; }
    if (cabinFSM.near || cabinFSM.hovered || getZoneIdx(player.z) === 1) { enterCabin(); return; }
    if (teddyNear) { setTeddyDialog(true); return; }
  }
  if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) return;
  keys.add(e.code);
  if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    player.targetZ = null;
    player.targetLat = null;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

btnClose.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!exitCurrentSubMode()) {
    closeWorld();
  }
});
syncTopCloseBookBtn();
let userBarHidden = !!paperMobile.enabled;
function setMobileDirHidden(hidden) {
  userBarHidden = !!hidden;
  bottomBarEl?.classList.toggle('is-user-hidden', userBarHidden);
  const lbl = btnToggleBar?.querySelector('.label');
  if (lbl) lbl.textContent = paperMobile.enabled ? (userBarHidden ? '目录' : '收起') : (userBarHidden ? '显底栏' : '藏底栏');
}
if (userBarHidden) setMobileDirHidden(true);
btnToggleBar?.addEventListener('click', (e) => {
  e.stopPropagation();
  setMobileDirHidden(!userBarHidden);
});
if (paperMobile.enabled) {
  document.querySelectorAll('.j-stop').forEach((b) => {
    b.addEventListener('click', () => setMobileDirHidden(true));
  });
}
btnSound.addEventListener('click', () => {
  foley.enabled = !foley.enabled;
  if (!foley.enabled) foley.setFireplaceCrackle(false);
  btnSound.classList.toggle('muted', !foley.enabled);
  btnSound.querySelector('.icon').textContent = foley.enabled ? '🔊' : '🔇';
});

btnWalkHold.addEventListener('pointerdown', () => { holdForward = true; player.targetZ = null; });
window.addEventListener('pointerup', () => {
  holdForward = false;
  if (cabinFSM.pullDragging) {
    cabinFSM.pullDragging = false;
    if (cabinFSM.pullDragMoved) {
      const snapped = cabin.ctrl.releasePullTabAnalog();
      foley.playDetentClick(snapped.level);
      foley.setFireplaceCrackle(true, 0.45 + snapped.level * 0.45);
      showCabinNote(`🔥 壁炉添柴纸条 · ${snapped.label}`, snapped.note);
    }
  }
  if (route1FSM.volvelleDragging) {
    route1FSM.volvelleDragging = false;
    if (route1FSM.volvelleDragMoved && route1) {
      const mode = route1.snapVolvelleFromDrag();
      foley.playDetentClick(2);
      _r1TargetBg.setHex(mode.bgHex);
      syncRoute1UI();
      awardBranchStamp('sleigh', '北岭星空转盘');
      showCabinNote(`🔭 拨转星空转盘 · ${mode.label}`, mode.note);
    }
  }
  if (iceFlapDrag.active) {
    iceFlapDrag.active = false;
    if (iceFlapDrag.moved && route2) {
      if (iceFlapDrag.progress >= 0.48) {
        enterRoute2();
      } else {
        route2.setFlapOpen(false);
        foley.playCreaseFold(false);
      }
      iceFlapDrag.progress = 0;
    }
  }
});

btnAutoWalk.addEventListener('click', () => {
  if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) return;
  autoWalk = !autoWalk;
  btnAutoWalk.classList.toggle('is-on', autoWalk);
  btnAutoWalk.textContent = autoWalk ? '⏸ 暂停漫步' : '自动漫步';
});

stopBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const wasInSub = cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM
      || route1FSM.state !== 'INACTIVE' || route2FSM.state !== 'INACTIVE'
      || route3FSM.state !== 'INACTIVE' || route4FSM.state !== 'INACTIVE'
      || route5FSM.state !== 'INACTIVE';
    leaveAllSubModes();
    const tz = Number(btn.dataset.z);
    if (Number.isFinite(tz)) {
      player.targetZ = THREE.MathUtils.clamp(tz, WORLD_Z_END, WORLD_Z_START);
      const zi = getZoneIdx(player.targetZ);
      const zc = ZONE_CHAPTERS[zi];
      if (zc) {
        _r1TargetBg.setHex(zc.bgHex);
        triggerStageTransition(zc.kicker, zc.title, zc.sub, { pageTurn: wasInSub || Math.abs(player.targetZ - player.z) > 22 });
      }
      foley.playCreaseFold(true);
    }
  });
});

const mapPaperPointer = (clientX, clientY) => {
  const rawW = window.innerWidth || 1;
  const rawH = window.innerHeight || 1;
  if (window.__pcVirtualLandscape && rawH > rawW + 20) {
    return { x: clientY, y: rawW - clientX, w: rawH, h: rawW };
  }
  return { x: clientX, y: clientY, w: rawW, h: rawH };
};

canvas.addEventListener('pointerdown', (e) => {
  const m = mapPaperPointer(e.clientX, e.clientY);
  ndc.x = (m.x / m.w) * 2 - 1;
  ndc.y = -(m.y / m.h) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);

  // 1) 木屋内景：壁炉添柴纸条无级拖拽
  if (cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA || cabinFSM.state === CABIN_STATES.INTERIOR_NOTE) {
    const hits = raycaster.intersectObjects(cabin.ctrl.interactiveMeshes, false);
    if (hits.length > 0 && hits[0].object.userData?.cabinInteract === 'pull-tab') {
      cabinFSM.pullDragging = true;
      cabinFSM.pullDragStartX = m.x;
      cabinFSM.pullDragStartVal = cabin.ctrl.getPullAnalogValue();
      cabinFSM.pullLastTickVal = cabinFSM.pullDragStartVal;
      cabinFSM.pullDragMoved = false;
    }
    return;
  }
  // 2) 支线 1 北岭：3D 星空转盘画布直接拨转
  if (route1FSM.state === 'EXPLORE' && route1) {
    const r1Hits = raycaster.intersectObjects(route1.interactiveMeshes, false);
    if (r1Hits.length > 0 && r1Hits[0].object.userData?.route1Action === 'observatory') {
      route1FSM.volvelleDragging = true;
      route1FSM.volvelleDragStartX = m.x;
      route1FSM.volvelleDragStartAngle = route1.getVolvelleAngle();
      route1FSM.volvelleDragMoved = false;
    }
    return;
  }
  // 3) 主谷漫游：桥头冰面活页直接向上掀拉进入冰窟隧道书
  if (cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && !isInAnySubMode() && route2) {
    const r2Hits = raycaster.intersectObjects(route2.interactiveMeshes, false);
    if (r2Hits.length > 0 && r2Hits[0].object.userData?.route2Action === 'enter-route2') {
      iceFlapDrag.active = true;
      iceFlapDrag.startY = m.y;
      iceFlapDrag.moved = false;
      iceFlapDrag.progress = route2.getFlapAnalog();
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  const m = mapPaperPointer(e.clientX, e.clientY);
  const nx = (m.x / m.w) * 2 - 1;
  const ny = -(m.y / m.h) * 2 + 1;

  if (cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA || cabinFSM.state === CABIN_STATES.INTERIOR_NOTE) {
    // Patch C：壁炉拉条连续无级拖拽（向左拉出增大火势、向右推回减小火势）
    if (cabinFSM.pullDragging) {
      const dx = cabinFSM.pullDragStartX - m.x; // 左拖为正
      if (Math.abs(dx) > 8) {
        cabinFSM.pullDragMoved = true;
        const nextVal = THREE.MathUtils.clamp(cabinFSM.pullDragStartVal + dx / 130, 0.0, 1.0);
        cabin.ctrl.setPullTabAnalog(nextVal, true);
        if (Math.abs(nextVal - cabinFSM.pullLastTickVal) > 0.16) {
          cabinFSM.pullLastTickVal = nextVal;
          foley.playPullTabSlide(nextVal * 2.0);
        }
        canvas.style.cursor = 'ew-resize';
        updateHoverTagUI('pull-tab', e.clientX, e.clientY);
        return;
      }
    }
    // 柔和鼠标微视差轨道（yaw ±22°, pitch ±12°）
    cabinFSM.targetYawRad = THREE.MathUtils.clamp(nx * 0.35, -0.384, 0.384);
    cabinFSM.targetPitchRad = THREE.MathUtils.clamp(ny * 0.19, -0.209, 0.209);
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(cabin.ctrl.interactiveMeshes, false);
    const hitAction = hits.length > 0 ? (hits[0].object.userData?.cabinInteract || null) : null;
    updateHoverTagUI(hitAction, e.clientX, e.clientY);
    canvas.style.cursor = hitAction ? (hitAction === 'pull-tab' ? 'ew-resize' : 'pointer') : 'grab';
    return;
  }

  if (route1FSM.volvelleDragging && route1FSM.state === 'EXPLORE' && route1) {
    const dx = m.x - route1FSM.volvelleDragStartX;
    if (Math.abs(dx) > 6) {
      route1FSM.volvelleDragMoved = true;
      const nextAng = route1FSM.volvelleDragStartAngle + dx * 0.015;
      const r = route1.setVolvelleAngle(nextAng);
      if (r.changed) {
        foley.playDetentClick(2);
        _r1TargetBg.setHex(r.mode.bgHex);
        syncRoute1UI();
      }
      canvas.style.cursor = 'grabbing';
      return;
    }
  }

  if (iceFlapDrag.active && route2 && route2FSM.state === 'INACTIVE') {
    const dy = iceFlapDrag.startY - m.y; // 向上拖拉为正
    if (Math.abs(dy) > 6) {
      iceFlapDrag.moved = true;
      iceFlapDrag.progress = THREE.MathUtils.clamp(dy / 120, 0, 1);
      route2.setFlapAnalog(iceFlapDrag.progress);
      canvas.style.cursor = 'ns-resize';
      return;
    }
  }

  if (route2FSM.state === 'EXPLORE') {
    route2FSM.parallaxX = THREE.MathUtils.clamp(nx, -1, 1);
    route2FSM.parallaxY = THREE.MathUtils.clamp(ny, -1, 1);
    return;
  }

  if (route3FSM.state === 'EXPLORE') {
    route3FSM.parallaxX = THREE.MathUtils.clamp(nx, -1, 1);
    route3FSM.parallaxY = THREE.MathUtils.clamp(ny, -1, 1);
    return;
  }

  if (route5FSM.state === 'EXPLORE') {
    route5FSM.parallaxX = THREE.MathUtils.clamp(nx, -1, 1);
    route5FSM.parallaxY = THREE.MathUtils.clamp(ny, -1, 1);
    return;
  }

  if (!paperMobile.enabled && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && !isInAnySubMode() && cabin.entry.spring.x > 0.15) {
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, camera);
    const hitCabin = raycaster.intersectObjects([cabin.ctrl.exteriorHitBox, cabin.ctrl.root], true).length > 0;
    if (hitCabin !== cabinFSM.hovered) {
      cabinFSM.hovered = hitCabin;
      cabin.ctrl.setHover(cabinFSM.hovered || cabinFSM.near);
      syncCabinUI();
    }
  }
});

canvas.addEventListener('wheel', (e) => {
  if (cabinFSM.state !== CABIN_STATES.INTERIOR_DIORAMA && cabinFSM.state !== CABIN_STATES.INTERIOR_NOTE) return;
  e.preventDefault();
  cabinFSM.targetZoom = THREE.MathUtils.clamp(cabinFSM.targetZoom + Math.sign(e.deltaY) * 0.055, 0.80, 1.18);
}, { passive: false });

canvas.addEventListener('click', (e) => {
  const m = mapPaperPointer(e.clientX, e.clientY);
  ndc.x = (m.x / m.w) * 2 - 1;
  ndc.y = -(m.y / m.h) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);

  // 内部纸艺微缩剧场点击机关交互
  if (cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA || cabinFSM.state === CABIN_STATES.INTERIOR_NOTE) {
    if (cabinFSM.pullDragMoved) {
      cabinFSM.pullDragMoved = false;
      return;
    }
    const hits = raycaster.intersectObjects(cabin.ctrl.interactiveMeshes, false);
    if (hits.length > 0) {
      const actionId = hits[0].object.userData?.cabinInteract;
      if (actionId) handleInteriorAction(actionId);
    }
    return;
  }
  if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) return;

  // 路线 1 北岭山脊模式下点击 3D 风车 / 观星台 / 回声铜钟 / 缆车直接互动
  if (route1FSM.state === 'EXPLORE' && route1) {
    if (route1FSM.volvelleDragMoved) {
      route1FSM.volvelleDragMoved = false;
      return;
    }
    const r1Hits = raycaster.intersectObjects(route1.interactiveMeshes, false);
    if (r1Hits.length > 0) {
      const act = r1Hits[0].object.userData?.route1Action;
      if (act) {
        handleRoute1Action(act);
        return;
      }
    }
    return;
  }
  if (route1FSM.state !== 'INACTIVE') return;

  // 路线 2 冰窟隧道书模式下点击 8 根冰棱柱 / 北极狐树洞 / 地下暗河水面直接互动
  if (route2FSM.state === 'EXPLORE' && route2) {
    const r2Hits = raycaster.intersectObjects(route2.interactiveMeshes, false);
    if (r2Hits.length > 0) {
      const act = r2Hits[0].object.userData?.route2Action;
      const payload = r2Hits[0].object.userData?.route2Payload ?? null;
      if (act && act !== 'enter-route2') {
        handleRoute2Action(act, payload);
        return;
      }
    }
    return;
  }

  // 路线 3 圣诞精灵工坊小镇模式下点击传送带 / 胡桃夹子 / 小丑盒 / 北极星邮局 / 驯鹿暖棚直接互动
  if (route3FSM.state === 'EXPLORE' && route3) {
    const r3Hits = raycaster.intersectObjects(route3.interactiveMeshes, false);
    if (r3Hits.length > 0) {
      const act = r3Hits[0].object.userData?.route3Action;
      if (act && act !== 'enter-route3') {
        handleRoute3Action(act);
        return;
      }
    }
    return;
  }

  // 路线 4 折纸小船漂流模式下点击浮冰双企鹅 / 河狸 / 小船直接互动
  if (route4FSM.state === 'EXPLORE' && route4) {
    const r4Hits = raycaster.intersectObjects(route4.interactiveMeshes, false);
    if (r4Hits.length > 0) {
      const act = r4Hits[0].object.userData?.route4Action;
      if (act === 'penguins' || act === 'beaver') {
        handleRoute4Action(act);
        return;
      }
      if (act === 'enter-route4') {
        handleRoute4Action('drop-lantern');
        return;
      }
    }
    return;
  }

  // 路线 5 书页背面烫金藏书票星图模式下点击 5 枚蜡封印章或中央罗盘
  if (route5FSM.state === 'EXPLORE' && route5) {
    const r5Hits = raycaster.intersectObjects(route5.interactiveMeshes, false);
    if (r5Hits.length > 0) {
      const act = r5Hits[0].object.userData?.route5Action;
      const payload = r5Hits[0].object.userData?.route5Payload ?? null;
      if (act) {
        handleRoute5Action(act, payload);
        return;
      }
    }
    return;
  }

  // 外部漫游点击：0) 路线 1 北岭岔路指路牌 + 路线 2 桥头冰面活页 + 路线 4 桥头码头折纸小船
  if (route1) {
    const r1EntryHits = raycaster.intersectObjects(route1.interactiveMeshes, false);
    if (r1EntryHits.length > 0) {
      const act = r1EntryHits[0].object.userData?.route1Action;
      if (act === 'enter-route1' || act === 'ride-gondola') {
        enterRoute1();
        return;
      }
    }
  }
  if (route2) {
    const r2EntryHits = raycaster.intersectObjects(route2.interactiveMeshes, false);
    if (r2EntryHits.length > 0 && r2EntryHits[0].object.userData?.route2Action === 'enter-route2') {
      enterRoute2();
      return;
    }
  }
  if (route4) {
    const r4EntryHits = raycaster.intersectObjects(route4.interactiveMeshes, false);
    if (r4EntryHits.length > 0 && r4EntryHits[0].object.userData?.route4Action === 'enter-route4') {
      enterRoute4();
      return;
    }
  }
  if (stagePortals?.interactiveMeshes?.length) {
    const pHits = raycaster.intersectObjects(stagePortals.interactiveMeshes, false);
    if (pHits.length > 0) {
      const pid = pHits[0].object.userData?.portalRoute;
      if (pid) {
        enterPortalById(pid);
        return;
      }
    }
  }

  // 外部漫游点击：1) 守林小熊泰迪 2) 圣诞老人雪橇 3) 河心圣诞树与礼盒 4) 营火/礼品车/森林小动物 5) 圣诞木屋 6) 雪地行走
  const teddyHits = raycaster.intersectObject(teddy.card, true);
  if (teddyHits.length > 0 && teddy.entry.spring.x > 0.35) {
    setTeddyDialog(!teddyDialogOpen);
    return;
  }

  if (skyFX.sleighObj && skyFX.sleighEntry?.spring?.x > 0.25) {
    const sleighHits = raycaster.intersectObject(skyFX.sleighObj, true);
    if (sleighHits.length > 0) {
      triggerExteriorProp('santa-sleigh');
      return;
    }
  }

  if (teddy.xmasTree) {
    const treeHits = raycaster.intersectObjects([teddy.xmasTree, ...(teddy.giftBoxes || [])], true);
    if (treeHits.length > 0) {
      triggerExteriorProp('christmas-tree');
      return;
    }
  }

  if (exteriorProps) {
    for (const [key, prop] of Object.entries(exteriorProps)) {
      if (!prop?.obj || prop.entry?.spring?.x <= 0.25) continue;
      if (raycaster.intersectObject(prop.obj, true).length > 0) {
        const mapKey = key === 'lanternCart' ? 'lantern-cart' : (key === 'forestAnimals' ? 'forest-animals' : 'campfire');
        triggerExteriorProp(mapKey);
        return;
      }
    }
  }

  const cabinHits = raycaster.intersectObjects([cabin.ctrl.exteriorHitBox, cabin.ctrl.root], true);
  if (cabinHits.length > 0 && cabin.entry.spring.x > 0.15) {
    enterCabin();
    return;
  }

  const hits = raycaster.intersectObject(ground, false);
  if (hits.length > 0) {
    const tz = THREE.MathUtils.clamp(hits[0].point.z, WORLD_Z_END, WORLD_Z_START + 2);
    const bounds = getBranchLatBounds(tz);
    player.targetZ = tz;
    player.targetLat = THREE.MathUtils.clamp(hits[0].point.x - pathCenterX(tz), bounds.min, bounds.max);
  }
});

const handlePaperResize = () => {
  try { window.scrollTo(0, 0); } catch (_) {}
  const rect = document.documentElement.getBoundingClientRect();
  const rawW = Math.max(1, Math.round(rect.width || window.innerWidth || document.documentElement.clientWidth || 1));
  const rawH = Math.max(1, Math.round(rect.height || window.innerHeight || document.documentElement.clientHeight || 1));
  const w = (window.__pcVirtualLandscape && rawH > rawW + 20) ? rawH : rawW;
  const h = (window.__pcVirtualLandscape && rawH > rawW + 20) ? rawW : rawH;
  if (w < 16 || h < 16) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  tiltShift.resize(w, h);
};
if (typeof ResizeObserver === 'function') {
  try { new ResizeObserver(() => handlePaperResize()).observe(document.documentElement); } catch (_) {}
}
window.addEventListener('resize', handlePaperResize);
window.visualViewport?.addEventListener('resize', handlePaperResize);
window.addEventListener('orientationchange', () => {
  handlePaperResize();
  setTimeout(handlePaperResize, 80);
  setTimeout(handlePaperResize, 240);
  setTimeout(handlePaperResize, 480);
});
document.addEventListener('fullscreenchange', () => {
  handlePaperResize();
  setTimeout(handlePaperResize, 120);
  setTimeout(handlePaperResize, 320);
});

/* ==================== 5. 初始同步与主循环 ==================== */
stageMgr.update(0.016, 0, player.z, { instant: true, silent: true });

const clock = new THREE.Clock();
let camCurX = player.x;
let camCurY = player.y;
let camCurZ = player.z;
let lastZoneIdx = -1;

function syncCameraAndLight(instant = false, dt = 0.016) {
  const k = instant ? 1 : 1 - Math.exp(-dt * 5.0);
  const inIslandView = player.z < -68;
  const inSleighView = player.z < -83;
  const targetLookX = inIslandView ? ISLAND_X + 0.5 : player.x * 0.72;
  const targetLookZ = inSleighView ? ISLAND_Z - 6.8 : (inIslandView ? ISLAND_Z - 3.6 : player.z - 5.2);
  const targetCamOffX = inIslandView ? 6.4 : 9.0;
  const targetCamOffY = inSleighView ? 18.2 : (inIslandView ? 20.6 : 22.6);
  const targetCamOffZ = inSleighView ? 51.0 : (inIslandView ? 47.5 : 32.5);

  camCurX = THREE.MathUtils.lerp(camCurX, targetLookX, k);
  camCurY = THREE.MathUtils.lerp(camCurY, player.y, k);
  camCurZ = THREE.MathUtils.lerp(camCurZ, targetLookZ, k);

  // 点击远距站点快进巡航时相机轻抬俯瞰弧线再优雅落焦，强化场景切换空间感
  const jumpLift = player.targetZ !== null ? Math.min(4.2, Math.abs(player.targetZ - player.z) * 0.12) : 0;
  camera.position.set(camCurX + targetCamOffX, camCurY + targetCamOffY + jumpLift, camCurZ + targetCamOffZ);
  camera.lookAt(camCurX, camCurY + (inSleighView ? 6.2 : (inIslandView ? 5.2 : 1.4)), camCurZ - 1.5);

  const ltOff = getActiveLightTheme().keyOffset || [18, 28, 14];
  keyLight.position.set(camCurX + ltOff[0], ltOff[1], camCurZ + ltOff[2]);
  keyLight.target.position.set(camCurX, 0, camCurZ - 2);
  keyLight.target.updateMatrixWorld();
}

function updateTeddyBubblePos() {
  const dist = Math.hypot(player.x - teddy.pos.x, player.z - teddy.pos.z);
  teddyNear = dist < 7.2 && teddy.entry.spring.x > 0.6;
  if (!teddyNear && teddyDialogOpen && dist > 14) setTeddyDialog(false);

  // 精准锚定在泰迪右上方偏侧（高悬于底部导航栏之上，绝不压挡泰迪全身、底部按钮或中央圣诞树！）
  projVec.set(teddy.pos.x, teddy.pos.y + 3.2, teddy.pos.z);
  projVec.project(camera);
  const teddyScreenX = (projVec.x * 0.5 + 0.5) * window.innerWidth;
  const teddyScreenY = (-projVec.y * 0.5 + 0.5) * window.innerHeight;

  const bubbleLeft = THREE.MathUtils.clamp(teddyScreenX + 34, window.innerWidth * 0.64, window.innerWidth - 306);
  const bubbleTop = THREE.MathUtils.clamp(teddyScreenY - 190, 74, window.innerHeight - 360);
  teddyBubbleEl.style.left = `${bubbleLeft}px`;
  teddyBubbleEl.style.top = `${bubbleTop}px`;

  teddyHintEl.style.left = `${THREE.MathUtils.clamp(teddyScreenX, 140, window.innerWidth - 140)}px`;
  teddyHintEl.style.top = `${Math.max(82, teddyScreenY - 18)}px`;
  teddyHintEl.classList.toggle('is-hidden', !teddyNear || teddyDialogOpen || cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM);

  // 同步外部木屋靠近提示纸签与门廊暖灯高亮
  const distCabin = Math.hypot(player.x - cabin.pos.x, player.z - cabin.pos.z);
  const nextCabinNear = distCabin < 9.5 && cabin.entry.spring.x > 0.65;
  if (nextCabinNear !== cabinFSM.near) {
    cabinFSM.near = nextCabinNear;
    cabin.ctrl.setHover(cabinFSM.hovered || cabinFSM.near);
    syncCabinUI();
  }
  if (cabinHintEl && (cabinFSM.near || cabinFSM.hovered) && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM) {
    projVec.set(cabin.pos.x, 4.6, cabin.pos.z);
    projVec.project(camera);
    const cx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
    const cy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
    cabinHintEl.style.left = `${THREE.MathUtils.clamp(cx, 175, window.innerWidth - 175)}px`;
    cabinHintEl.style.top = `${THREE.MathUtils.clamp(cy - 12, 84, window.innerHeight - 160)}px`;
  }

  // 同步 5 条支线入口近距纸签提示（仅在主谷自由漫游态显示，登上缆车/进入任意支线后立即彻底隐藏）
  const inMainRoam = cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM
    && route1FSM.state === 'INACTIVE'
    && route2FSM.state === 'INACTIVE'
    && route3FSM.state === 'INACTIVE'
    && route4FSM.state === 'INACTIVE'
    && route5FSM.state === 'INACTIVE';
  let bestPortal = null;
  let bestDist = Infinity;
  if (stagePortals?.entries && inMainRoam && !teddyDialogOpen) {
    for (const p of stagePortals.entries) {
      const d = Math.hypot(player.x - p.pos.x, player.z - p.pos.z);
      if (d < p.radius && d < bestDist) {
        bestDist = d;
        bestPortal = p;
      }
    }
  }
  activeNearPortal = bestPortal;
  if (portalHintEl) {
    portalHintEl.classList.toggle('is-hidden', !bestPortal);
    if (bestPortal) {
      if (portalHintEl.textContent !== bestPortal.label) portalHintEl.textContent = bestPortal.label;
      projVec.set(bestPortal.pos.x, bestPortal.pos.y + 3.4, bestPortal.pos.z);
      projVec.project(camera);
      const px = (projVec.x * 0.5 + 0.5) * window.innerWidth;
      const py = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
      portalHintEl.style.left = `${THREE.MathUtils.clamp(px, 195, window.innerWidth - 195)}px`;
      portalHintEl.style.top = `${THREE.MathUtils.clamp(py - 12, 84, window.innerHeight - 160)}px`;
    }
  }
}

syncCameraAndLight(true);

// ── 性能核心：按当前所处舞台动态剔除非可见支线与主谷（零画面妥协，Draw Call 减半）──
function syncStageVisibility() {
  const inIsolatedStage = route2FSM.state === 'EXPLORE' || route3FSM.state === 'EXPLORE' || route5FSM.state === 'EXPLORE';
  const showMainValley = !inIsolatedStage;
  ground.visible = showMainValley;
  stageMgr.setVisible(showMainValley);
  traveler.visible = showMainValley;
  snowPoints.visible = showMainValley || route3FSM.state === 'EXPLORE';
  if (route1) {
    route1.root.visible = showMainValley;
    // 缆车北岭雪山大背板仅在进入路线 1 时显示，平时彻底隐藏防止遮挡主谷木桥与河心平台
    route1.setBackdropVisible?.(route1FSM.state !== 'INACTIVE');
  }
  if (route2) {
    if (route2.flapWrap) route2.flapWrap.visible = showMainValley;
    if (route2.caveGroup) route2.caveGroup.visible = route2FSM.state === 'EXPLORE';
  }
  if (route3?.built) route3.root.visible = route3FSM.state === 'EXPLORE';
  if (route4) route4.root.visible = showMainValley;
  if (route5?.built) route5.root.visible = route5FSM.state === 'EXPLORE';
}
syncStageVisibility();

// ── 性能核心：合上立体书或切后台标签页时彻底暂停 WebGL rAF 循环，不与主 3D 场景抢显卡 ──
let bookRenderPaused = false;
let rafHandle = 0;
function setBookRenderPaused(paused) {
  const next = !!paused;
  if (next === bookRenderPaused) return;
  bookRenderPaused = next;
  if (bookRenderPaused) {
    if (rafHandle) {
      cancelAnimationFrame(rafHandle);
      rafHandle = 0;
    }
    foley.setFireplaceCrackle(false);
  } else {
    clock.getDelta();
    if (!rafHandle) rafHandle = requestAnimationFrame(animate);
  }
}
window.addEventListener('message', (e) => {
  const d = e?.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'papercraft-visibility') {
    setBookRenderPaused(!d.visible);
    if (d.visible) {
      postToStoryParent({ type: 'fsv-story-hello' });
      postToStoryParent({ type: 'fsv-story-papercraft-visit' });
    }
  } else if (d.type === 'fsv-story-state' && d.state) {
    pcStoryState = { ...pcStoryState, ...d.state };
    syncRoute5UI();
    if (teddyDialogOpen) renderTeddyOptions();
  } else if (d.type === 'fsv-story-truth-done') {
    pcStoryState.phase = 'truth';
    pcStoryState.truthPlayed = true;
    syncRoute5UI();
    if (pcPendingFinaleNote) {
      pcPendingFinaleNote = false;
      showCabinNote('🎆 终极极光纸艺大秀解锁！', '五枚金色雪花蜡封印章全部点亮！中央极光烟花冠盛大绽放，随时可导出专属纪念藏书票！');
    }
  }
});
postToStoryParent({ type: 'fsv-story-hello' });
postToStoryParent({ type: 'fsv-story-papercraft-visit' });
document.addEventListener('visibilitychange', () => {
  setBookRenderPaused(document.hidden);
});

let pcFrameCounter = 0;
const _pcLastShadowCam = new THREE.Vector3(1e9, 1e9, 1e9);
const _pcDrs = { samples: 0, dtSum: 0, cooldown: 0 };

function animate() {
  rafHandle = 0;
  if (bookRenderPaused) return;
  rafHandle = requestAnimationFrame(animate);
  pcFrameCounter += 1;
  syncStageVisibility();
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const inExterior = cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM && route1FSM.state === 'INACTIVE' && route2FSM.state === 'INACTIVE' && route3FSM.state === 'INACTIVE' && route4FSM.state === 'INACTIVE' && route5FSM.state === 'INACTIVE';

  let fwd = 0;
  let strafe = 0;
  if (inExterior) {
    if (keys.has('KeyW') || keys.has('ArrowUp') || holdForward || autoWalk) fwd += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
    if (paperMobile.enabled && Math.abs(paperMobile.moveY) > 0.08) fwd += paperMobile.moveY;

    if (fwd === 0 && player.targetZ !== null) {
      const diff = player.targetZ - player.z;
      if (Math.abs(diff) < 0.25) player.targetZ = null;
      else fwd = diff < 0 ? 1 : -1;
    }

    if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
    if (paperMobile.enabled && Math.abs(paperMobile.moveX) > 0.08) strafe += paperMobile.moveX;
    fwd = THREE.MathUtils.clamp(fwd, -1, 1);
    strafe = THREE.MathUtils.clamp(strafe, -1, 1);

    const targetDiff = player.targetZ !== null ? Math.abs(player.targetZ - player.z) : 0;
    const moveSpeed = (player.targetZ !== null && targetDiff > 3.5)
      ? THREE.MathUtils.clamp(targetDiff * 2.1, 9.0, 26.0)
      : 6.5;
    if (fwd !== 0) {
      player.z = THREE.MathUtils.clamp(player.z - fwd * moveSpeed * dt, WORLD_Z_END, WORLD_Z_START + 2);
      if (autoWalk && player.z <= WORLD_Z_END + 0.3) {
        autoWalk = false;
        btnAutoWalk.classList.remove('is-on');
        btnAutoWalk.textContent = '自动漫步';
      }
    }

    let desiredLat = player.lat;
    const inPlatform = player.z <= -70;
    const bounds = getBranchLatBounds(player.z);
    if (strafe !== 0) {
      desiredLat = THREE.MathUtils.clamp(desiredLat + strafe * 4.4 * dt, bounds.min, bounds.max);
    } else if (player.targetLat !== null) {
      const clampedT = THREE.MathUtils.clamp(player.targetLat, bounds.min, bounds.max);
      const lDiff = clampedT - desiredLat;
      if (Math.abs(lDiff) < 0.16) {
        desiredLat = clampedT;
        player.targetLat = null;
      } else {
        desiredLat += Math.sign(lDiff) * Math.min(Math.abs(lDiff), 4.8 * dt);
      }
    } else if (fwd !== 0) {
      const targetAutoLat = inPlatform ? 2.5 : 0;
      desiredLat = THREE.MathUtils.lerp(desiredLat, targetAutoLat, 1 - Math.exp(-dt * 2.4));
    }
    desiredLat = THREE.MathUtils.clamp(desiredLat, bounds.min, bounds.max);
    player.lat = desiredLat;
    player.x = pathCenterX(player.z) + player.lat;
    const dPlanter = Math.hypot(player.x - ISLAND_X, player.z - ISLAND_Z);
    if (dPlanter < 2.85) {
      const pushX = player.x >= ISLAND_X ? 1 : -1;
      player.x = ISLAND_X + pushX * Math.sqrt(Math.max(0.1, 2.85 * 2.85 - (player.z - ISLAND_Z) ** 2));
      player.lat = player.x - pathCenterX(player.z);
    }
    player.y = getWalkSurfaceY(player.z);
    if (stagePortals?.starMesh) stagePortals.starMesh.rotation.y = elapsed * 1.1;
  }

  // 弹性一蹦一跳 + 3D 纸模小旅人摆臂转向步态 + 走近动物自动纸片雀跃回应
  const isMoving = inExterior && (Math.abs(fwd) > 0.01 || Math.abs(strafe) > 0.01);
  if (isMoving) player.walkPhase += dt * 11.2;
  traveler.position.set(player.x, player.y, player.z);
  const pv = traveler.userData.pivot;
  const headingYaw = isMoving ? Math.atan2(strafe * 0.85, Math.abs(fwd) + 0.35) : 0;
  traveler.userData.updatePose?.(player.walkPhase, isMoving ? 1 : 0, headingYaw, dt, elapsed);
  if (isMoving) {
    const hop = Math.pow(Math.abs(Math.sin(player.walkPhase)), 0.82);
    pv.position.y = hop * 0.24;
    pv.rotation.z = Math.sin(player.walkPhase) * 0.095;
    pv.scale.set(1 + (1 - hop) * 0.035, 0.96 + hop * 0.06, 1);
  } else {
    pv.position.y = THREE.MathUtils.lerp(pv.position.y, 0, 1 - Math.exp(-dt * 10));
    pv.rotation.z = Math.sin(elapsed * 2.0) * 0.022;
    pv.scale.lerp(_tmpScaleOne, 1 - Math.exp(-dt * 10));
  }

  // 玩法 ③：立体小旅人走近森林小动物 / 营火知更鸟 / 河心泰迪自动触发纸片弹性晃动回应（12s 冷却）
  if (inExterior && isMoving) {
    if (!window.__pcProxCooldown) window.__pcProxCooldown = { animals: -99, camp: -99, teddy: -99 };
    const pcCd = window.__pcProxCooldown;
    const animPos = exteriorProps?.forestAnimals?.pos;
    if (animPos && Math.hypot(player.x - animPos.x, player.z - animPos.z) < 5.8 && (elapsed - pcCd.animals) > 12) {
      pcCd.animals = elapsed;
      exteriorProps.forestAnimals.trigger?.();
      foley.playPopUp(1.28);
    }
    const campPos = exteriorProps?.campfire?.pos;
    if (campPos && Math.hypot(player.x - campPos.x, player.z - campPos.z) < 5.2 && (elapsed - pcCd.camp) > 12) {
      pcCd.camp = elapsed;
      exteriorProps.campfire.trigger?.();
      foley.playPopUp(1.08);
    }
    if (teddy?.pos && Math.hypot(player.x - teddy.pos.x, player.z - teddy.pos.z) < 6.4 && (elapsed - pcCd.teddy) > 14) {
      pcCd.teddy = elapsed;
      teddy.celebrate?.();
      foley.playChime(false);
    }
  }

  // 推进路线 1 · 北岭星穹缆车与观星台状态机（仅主谷或路线 1 可见时推进动画）
  if (route1) {
    _r1SkyBgColor.lerp(_r1TargetBg, Math.min(1, dt * 2.4));
    scene.background.copy(_r1SkyBgColor);
    scene.fog.color.copy(_r1SkyBgColor);
    if (route1.root.visible) route1.update(dt, elapsed);

    if (route1FSM.state === 'BOARDING') {
      route1FSM.rideT = Math.min(0.94, route1FSM.rideT + dt * 0.32);
      route1.setCableT(route1FSM.rideT);
      const gp = route1.getGondolaPos();
      traveler.position.set(gp.x, gp.y - 1.55, gp.z);
      syncRoute1Camera(false, dt);
      if (route1FSM.rideT >= 0.939) {
        route1FSM.state = 'EXPLORE';
        route1FSM.walkU = 0.25;
        syncRoute1UI();
      }
    } else if (route1FSM.state === 'EXPLORE') {
      let ridgeMove = 0;
      if (keys.has('KeyD') || keys.has('ArrowRight') || keys.has('KeyW') || keys.has('ArrowUp')) ridgeMove += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft') || keys.has('KeyS') || keys.has('ArrowDown')) ridgeMove -= 1;
      if (paperMobile.enabled && (Math.abs(paperMobile.moveX) > 0.08 || Math.abs(paperMobile.moveY) > 0.08)) {
        ridgeMove += Math.abs(paperMobile.moveX) >= Math.abs(paperMobile.moveY) ? paperMobile.moveX : paperMobile.moveY;
      }
      ridgeMove = THREE.MathUtils.clamp(ridgeMove, -1, 1);
      if (ridgeMove !== 0) {
        route1FSM.walkU = THREE.MathUtils.clamp(route1FSM.walkU + ridgeMove * dt * 0.34, 0.02, 0.98);
        player.walkPhase += dt * 11.2;
      }
      const rp = route1.ridgePathCurve.getPointAt(route1FSM.walkU);
      traveler.position.copy(rp);
      if (ridgeMove !== 0) {
        const hop = Math.pow(Math.abs(Math.sin(player.walkPhase)), 0.82);
        pv.position.y = hop * 0.24;
        pv.rotation.z = Math.sin(player.walkPhase) * 0.10;
      }
      syncRoute1Camera(false, dt);
      if (cabinFSM.noteTimer > 0) {
        cabinFSM.noteTimer -= dt;
        if (cabinFSM.noteTimer <= 0) hideCabinNote();
      }
    } else if (route1FSM.state === 'RETURNING') {
      route1FSM.rideT = Math.max(0.14, route1FSM.rideT - dt * 0.42);
      route1.setCableT(route1FSM.rideT);
      const gp = route1.getGondolaPos();
      traveler.position.set(gp.x, gp.y - 1.55, gp.z);
      syncRoute1Camera(false, dt);
      if (route1FSM.rideT <= 0.142) {
        exitRoute1({ instant: true });
      }
    }
  }

  // 推进路线 2 · 冰窟隧道书与水晶八音盒（仅进入冰窟时跑全套动画，平时 0 开销）
  if (route2 && route2FSM.state === 'EXPLORE') {
    route2.update(dt, elapsed);
    syncRoute2Camera(false, dt);
    if (cabinFSM.noteTimer > 0) {
      cabinFSM.noteTimer -= dt;
      if (cabinFSM.noteTimer <= 0) hideCabinNote();
    }
  }

  // 推进路线 3 · 糖果拱桥与圣诞精灵工坊小镇（仅进入小镇时更新）
  if (route3 && route3FSM.state === 'EXPLORE') {
    route3.update(dt, elapsed);
    syncRoute3Camera(false, dt);
    if (cabinFSM.noteTimer > 0) {
      cabinFSM.noteTimer -= dt;
      if (cabinFSM.noteTimer <= 0) hideCabinNote();
    }
  }

  // 推进路线 4 · 折纸小船冰河环岛漂流（仅主谷可见时更新）
  if (route4 && route4.root.visible) {
    const boatActive = route4FSM.state === 'EXPLORE';
    let steerDir = 0;
    if (boatActive) {
      if (keys.has('KeyW') || keys.has('ArrowUp') || keys.has('KeyD') || keys.has('ArrowRight')) steerDir += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown') || keys.has('KeyA') || keys.has('ArrowLeft')) steerDir -= 1;
      if (paperMobile.enabled && (Math.abs(paperMobile.moveY) > 0.08 || Math.abs(paperMobile.moveX) > 0.08)) {
        steerDir += Math.abs(paperMobile.moveY) >= Math.abs(paperMobile.moveX) ? paperMobile.moveY : paperMobile.moveX;
      }
      steerDir = THREE.MathUtils.clamp(steerDir, -1, 1);
    }
    route4.update(dt, elapsed, boatActive, steerDir);
    if (boatActive) {
      const bp = route4.getBoatPos();
      traveler.position.set(bp.x, bp.y + 0.38, bp.z);
      syncRoute4Camera(false, dt);
      if (cabinFSM.noteTimer > 0) {
        cabinFSM.noteTimer -= dt;
        if (cabinFSM.noteTimer <= 0) hideCabinNote();
      }
    }
  }

  // 推进路线 5 · 书页背面烫金藏书票星图（仅翻到书背时更新）
  if (route5 && route5FSM.state === 'EXPLORE') {
    route5.update(dt, elapsed);
    syncRoute5Camera(false, dt);
    if (cabinFSM.noteTimer > 0) {
      cabinFSM.noteTimer -= dt;
      if (cabinFSM.noteTimer <= 0) hideCabinNote();
    }
  }

  // 主谷漫游经过木屋或木桥自动盖下对应蜡封印章
  if (inExterior && route5) {
    if (player.z < -48 && player.z > -69) {
      route5.unlockStamp('bridge');
      if (pcStoryState.enabled && !pcBridgeMidShown && player.z < -55 && player.z > -62) {
        pcBridgeMidShown = true;
        showCabinNote('《桥》· 桥中央', '脚印走到桥中央，停了。桥的另一端，雪面完整。纸偶小孩站在桥中央，望着对岸。');
      }
    }
  }

  if (stageMgr.group.visible) {
    stageMgr.update(dt, elapsed, route4FSM.state === 'EXPLORE' ? -74 : (route1FSM.state === 'INACTIVE' ? player.z : -26));
    skyFX.updateFireworks(dt);
  }

  // 推进木屋 5 态机械剖面 FSM 与微视差运镜
  if (cabinFSM.state === CABIN_STATES.OPENING_FACADE && !cabinFSM.manualFreeze) {
    cabinFSM.openT = Math.min(1.0, cabinFSM.openT + dt / cabinFSM.openDur);
    cabin.ctrl.update(dt, elapsed, cabin.entry.spring.x);
    cabin.ctrl.setOpenProgress(cabinFSM.openT, elapsed);
    applyCabinCameraBlend(cabinFSM.openT);
    if (cabinFSM.openT >= 0.999) {
      cabinFSM.openT = 1.0;
      cabinFSM.state = CABIN_STATES.INTERIOR_DIORAMA;
      syncCabinUI();
    }
  } else if (cabinFSM.state === CABIN_STATES.INTERIOR_DIORAMA || cabinFSM.state === CABIN_STATES.INTERIOR_NOTE) {
    const kOrb = 1 - Math.exp(-dt * 6.5);
    cabinFSM.yawRad += (cabinFSM.targetYawRad - cabinFSM.yawRad) * kOrb;
    cabinFSM.pitchRad += (cabinFSM.targetPitchRad - cabinFSM.pitchRad) * kOrb;
    cabinFSM.zoom += (cabinFSM.targetZoom - cabinFSM.zoom) * kOrb;
    cabin.ctrl.update(dt, elapsed, 1.0);
    applyCabinCameraBlend(1.0);
    if (cabinFSM.noteTimer > 0) {
      cabinFSM.noteTimer -= dt;
      if (cabinFSM.noteTimer <= 0) hideCabinNote();
    }
  } else if (cabinFSM.state === CABIN_STATES.CLOSING_FACADE) {
    cabinFSM.openT = Math.max(0.0, cabinFSM.openT - dt / cabinFSM.closeDur);
    cabin.ctrl.update(dt, elapsed, cabin.entry.spring.x);
    cabin.ctrl.setOpenProgress(cabinFSM.openT, elapsed);
    applyCabinCameraBlend(cabinFSM.openT);
    if (cabinFSM.openT <= 0.001) {
      cabinFSM.openT = 0.0;
      cabinFSM.state = CABIN_STATES.EXTERIOR_ROAM;
      cabin.entry.keepOpen = false;
      cabin.entry.forceOpen = false;
      cabinFSM.savedPose = null;
      syncCabinUI();
    }
  } else if (cabinFSM.manualFreeze) {
    cabin.ctrl.update(dt, elapsed, 1.0);
    applyCabinCameraBlend(cabinFSM.openT);
  }

  if (snowPoints.visible) {
    if (snowBoostTimer > 0) snowBoostTimer = Math.max(0, snowBoostTimer - dt);
    const snowMul = snowBoostTimer > 0 ? 2.1 : 1.0;
    const sp = snowGeo.attributes.position;
    for (let i = 0; i < snowCount; i++) {
      let sy = sp.getY(i) - snowSpeed[i] * snowMul * dt;
      if (sy < 0.2) sy = 16.2;
      sp.setY(i, sy);
      sp.setX(i, sp.getX(i) + Math.sin(elapsed * 0.9 + i) * 0.014 * snowMul);
    }
    sp.needsUpdate = true;
    snowPoints.position.set(camCurX, 0, camCurZ);
  }

  if (chapterBannerTimer > 0) {
    chapterBannerTimer -= dt;
    if (chapterBannerTimer <= 0 && chapterBannerEl) {
      chapterBannerEl.classList.add('is-hidden');
    }
  }

  if (inExterior) {
    const zi = getZoneIdx(player.z);
    if (zi !== lastZoneIdx) {
      const prevZi = lastZoneIdx;
      lastZoneIdx = zi;
      zoneSubEl.textContent = getZoneLabel(player.z);
      stopBtns.forEach((b, i) => b.classList.toggle('is-active', i === zi));
      const zc = getZoneChapter(zi);
      if (zc) {
        _r1TargetBg.setHex(zc.bgHex);
        if (prevZi >= 0 && chapterBannerTimer <= 0.2) {
          triggerStageTransition(zc.kicker, zc.title, zc.sub, { pageTurn: false });
        }
      }
    }
    syncCameraAndLight(false, dt);
    if (cabinFSM.noteTimer > 0) {
      cabinFSM.noteTimer -= dt;
      if (cabinFSM.noteTimer <= 0) hideCabinNote();
    }
    updateTeddyBubblePos();
  }
  // Round 51 提帧：全端镜头静止 >= 6 帧彻底冻结阴影贴图重绘，低配运动期间亦隔帧刷新阴影
  let restoreShadow = null;
  if (pcFrameCounter > 4 && cabinFSM.state === CABIN_STATES.EXTERIOR_ROAM) {
    const camMovedSq = camera.position.distanceToSquared(_pcLastShadowCam);
    if (camMovedSq < 0.001 && !player.moving) {
      window.__pcShadowStillFrames = (window.__pcShadowStillFrames || 0) + 1;
    } else {
      window.__pcShadowStillFrames = 0;
    }
    const shouldSkipShadow = window.__pcShadowStillFrames >= 6 || (isLowSpec && camMovedSq <= 0.16 && (pcFrameCounter & 1) === 1);
    if (shouldSkipShadow) {
      restoreShadow = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
    } else {
      _pcLastShadowCam.copy(camera.position);
    }
  }
  updatePaperMobileUI();
  tiltShift.render(scene, camera);
  if (restoreShadow !== null) renderer.shadowMap.autoUpdate = restoreShadow;

  // 立体书运行时低帧自保：若持续 < 24 fps 自动逐级降载 TiltShift（high -> lite -> bypass）并微调 DPR
  if (_pcDrs.cooldown > 0) {
    _pcDrs.cooldown = Math.max(0, _pcDrs.cooldown - dt);
  } else {
    _pcDrs.samples += 1;
    _pcDrs.dtSum += dt;
    if (_pcDrs.dtSum >= 2.0 && _pcDrs.samples >= 20) {
      const avgFps = _pcDrs.samples / Math.max(0.1, _pcDrs.dtSum);
      _pcDrs.samples = 0;
      _pcDrs.dtSum = 0;
      if (avgFps < 24) {
        if (tiltShift.mode === 'high') {
          tiltShift.setMode('lite');
          _pcDrs.cooldown = 3.0;
        } else if (tiltShift.mode === 'lite') {
          tiltShift.setMode('bypass');
          _pcDrs.cooldown = 3.0;
        } else if (pcDprCap > 0.86) {
          pcDprCap = 0.85;
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pcDprCap));
          tiltShift.resize(window.innerWidth, window.innerHeight);
          _pcDrs.cooldown = 4.0;
        }
      }
    }
  }
}

animate();

// 暴露纸艺木屋内景调试与 QA 契约 API（window.__papercraftCabin）
window.__papercraftCabin = {
  enter: (opts = {}) => { enterCabin(opts); return window.__papercraftCabin.getState(); },
  exit: (opts = {}) => { exitCabin(opts); return window.__papercraftCabin.getState(); },
  setOpenProgress: (t) => { setCabinOpenProgress(t); return window.__papercraftCabin.getState(); },
  setCameraOrbit: (yawDeg = 0, pitchDeg = 0, zoom = 1.0) => {
    cabinFSM.yawRad = cabinFSM.targetYawRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(yawDeg, -22, 22));
    cabinFSM.pitchRad = cabinFSM.targetPitchRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(pitchDeg, -12, 12));
    cabinFSM.zoom = cabinFSM.targetZoom = THREE.MathUtils.clamp(zoom, 0.80, 1.18);
    if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) applyCabinCameraBlend(cabinFSM.openT);
    return window.__papercraftCabin.getState();
  },
  triggerPullTab: () => handleInteriorAction('pull-tab'),
  setPullTabAnalog: (v) => {
    const r = cabin.ctrl.setPullTabAnalog(v, false);
    foley.setFireplaceCrackle(true, 0.35 + Number(v) * 1.0);
    return r;
  },
  toggleLantern: (forceState = null) => {
    const r = cabin.ctrl.toggleLantern(forceState);
    foley.playDetentClick(r.lanternOn ? 2 : 0);
    syncLanternButtonUI();
    showCabinNote(`🏮 垂挂提灯 · ${r.modeLabel}`, r.note);
    return r;
  },
  triggerWindowVolvelle: () => handleInteriorAction('window-volvelle'),
  triggerTreeLights: () => handleInteriorAction('paper-tree'),
  triggerCat: () => handleInteriorAction('orange-cat'),
  triggerTeaTable: () => handleInteriorAction('tea-table'),
  triggerClock: () => handleInteriorAction('wall-clock'),
  triggerStockings: () => handleInteriorAction('stockings'),
  setHoverAction: (id, screenX = null, screenY = null) => updateHoverTagUI(id, screenX, screenY),
  renderOnce: (stepDt = 0.016) => {
    cabin.ctrl.update(stepDt, clock.elapsedTime, 1.0);
    if (cabinFSM.state !== CABIN_STATES.EXTERIOR_ROAM) applyCabinCameraBlend(cabinFSM.openT);
    tiltShift.render(scene, camera);
  },
  getState: () => ({
    state: cabinFSM.state,
    ...cabin.ctrl.getInteriorState(),
    yawDeg: +THREE.MathUtils.radToDeg(cabinFSM.yawRad).toFixed(2),
    pitchDeg: +THREE.MathUtils.radToDeg(cabinFSM.pitchRad).toFixed(2),
    zoom: +cabinFSM.zoom.toFixed(3),
    noteText: cabinFSM.noteText,
    memory: {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
    },
    render: {
      calls: tiltShift.lastSceneRender?.calls ?? renderer.info.render.calls,
      triangles: tiltShift.lastSceneRender?.triangles ?? renderer.info.render.triangles,
    },
  }),
};

window.__papercraft = {
  ready: true,
  cabin: window.__papercraftCabin,
  setLightTheme: (idOrIdx) => setLightThemeMode(idOrIdx, { silent: true }),
  getLightTheme: () => getActiveLightTheme(),
  setSignerName: (name) => {
    if (r5SignerInputEl) r5SignerInputEl.value = name;
    return route5?.setSignerName?.(name);
  },
  replayStaggerFold: () => stageMgr.replayStaggerFold(player.z, 26),
};

window.__papercraftPerf = {
  getState: () => ({
    isLowSpec,
    tiltShiftMode: tiltShift.mode,
    keyShadowSize,
    pixelRatio: +renderer.getPixelRatio().toFixed(2),
    snowCount,
    route3Built: !!route3?.built,
    route5Built: !!route5?.built,
    instancedBatches: stageMgr.instancedBatches.length,
    chapterVisible: !!(chapterBannerEl && !chapterBannerEl.classList.contains('is-hidden')),
    userBarHidden,
    render: tiltShift.lastSceneRender || { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
    memory: {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
    },
  }),
  setTiltShiftMode: (m) => { tiltShift.setMode(m); return tiltShift.mode; },
};

// 底部 3 个外景快捷互动按钮（召唤雪橇 / 放纸艺烟花 / 漫天飘雪）
document.getElementById('btn-paper-sleigh')?.addEventListener('click', (e) => {
  e.stopPropagation();
  triggerExteriorProp('santa-sleigh');
});
document.getElementById('btn-paper-fw')?.addEventListener('click', (e) => {
  e.stopPropagation();
  triggerExteriorProp('christmas-tree');
});
document.getElementById('btn-paper-snow')?.addEventListener('click', (e) => {
  e.stopPropagation();
  triggerExteriorProp('snow-burst');
});

window.__paperRoute1 = {
  enter: (opts = {}) => { enterRoute1(opts); return window.__paperRoute1.getState(); },
  exit: (opts = {}) => { exitRoute1(opts); return window.__paperRoute1.getState(); },
  setProgress: (u) => {
    if (route1FSM.state !== 'EXPLORE') enterRoute1({ instant: true });
    route1FSM.walkU = THREE.MathUtils.clamp(Number(u) || 0, 0.02, 0.98);
    const rp = route1.ridgePathCurve.getPointAt(route1FSM.walkU);
    traveler.position.copy(rp);
    syncRoute1Camera(true, 0.016);
    return window.__paperRoute1.getState();
  },
  spinWindmill: () => handleRoute1Action('windmill'),
  cycleSky: () => handleRoute1Action('observatory'),
  ringBell: () => handleRoute1Action('bell'),
  getState: () => ({
    state: route1FSM.state,
    walkU: +route1FSM.walkU.toFixed(2),
    ...(route1 ? route1.getState() : {}),
  }),
};

window.__paperRoute2 = {
  enter: (opts = {}) => { enterRoute2(opts); return window.__paperRoute2.getState(); },
  exit: (opts = {}) => { exitRoute2(opts); return window.__paperRoute2.getState(); },
  strikeIcicle: (i = 0) => handleRoute2Action('icicle', i),
  playMelody: () => handleRoute2Action('melody'),
  wakeFox: () => handleRoute2Action('fox-owl'),
  launchLantern: () => handleRoute2Action('launch-lantern'),
  getState: () => ({
    state: route2FSM.state,
    ...(route2 ? route2.getState() : {}),
  }),
};

window.__paperRoute3 = {
  enter: (opts = {}) => { enterRoute3(opts); return window.__paperRoute3.getState(); },
  exit: (opts = {}) => { exitRoute3(opts); return window.__paperRoute3.getState(); },
  pullConveyor: () => handleRoute3Action('conveyor'),
  spinNutcracker: () => handleRoute3Action('nutcracker'),
  toggleJack: () => handleRoute3Action('jack-in-box'),
  launchPlane: () => handleRoute3Action('paper-plane'),
  feedReindeer: () => handleRoute3Action('feed-reindeer'),
  getState: () => ({
    state: route3FSM.state,
    ...(route3 ? route3.getState() : {}),
  }),
};

window.__paperRoute4 = {
  enter: (opts = {}) => { enterRoute4(opts); return window.__paperRoute4.getState(); },
  exit: (opts = {}) => { exitRoute4(opts); return window.__paperRoute4.getState(); },
  setBoatU: (u) => {
    if (route4FSM.state !== 'EXPLORE') enterRoute4({ instant: true });
    route4.setBoatU(Number(u) || 0);
    const bp = route4.getBoatPos();
    traveler.position.set(bp.x, bp.y + 0.38, bp.z);
    syncRoute4Camera(true, 0.016);
    return window.__paperRoute4.getState();
  },
  toggleSail: () => handleRoute4Action('toggle-sail'),
  dropLantern: () => handleRoute4Action('drop-lantern'),
  triggerPenguins: () => handleRoute4Action('penguins'),
  triggerBeaver: () => handleRoute4Action('beaver'),
  getState: () => ({
    state: route4FSM.state,
    ...(route4 ? route4.getState() : {}),
  }),
};

window.__paperRoute5 = {
  enter: (opts = {}) => { enterRoute5(opts); return window.__paperRoute5.getState(); },
  exit: (opts = {}) => { exitRoute5(opts); return window.__paperRoute5.getState(); },
  unlockStamp: (id) => handleRoute5Action('stamp', id),
  unlockNext: () => handleRoute5Action('next-stamp'),
  unlockAll: () => handleRoute5Action('all-stamps'),
  exportPng: (download = false) => handleRoute5Action('export', download),
  getState: () => ({
    state: route5FSM.state,
    ...(route5 ? route5.getState() : {}),
  }),
};

window.__paperWorld = {
  setZ: (z, { instant = false, lat = null } = {}) => {
    player.z = THREE.MathUtils.clamp(z, WORLD_Z_END, WORLD_Z_START + 2);
    player.lat = lat !== null ? lat : (player.z <= -70 ? 2.2 : 0);
    player.x = pathCenterX(player.z) + player.lat;
    player.y = getWalkSurfaceY(player.z);
    player.targetZ = null;
    traveler.position.set(player.x, player.y, player.z);
    stageMgr.update(0.016, clock.elapsedTime, player.z, { instant, silent: true });
    if (instant) syncCameraAndLight(true);
    updateTeddyBubblePos();
  },
  openTeddyDialog: () => setTeddyDialog(true),
  closeTeddyDialog: () => setTeddyDialog(false),
  selectTeddyChoice,
  triggerExteriorProp,
  getState: () => {
    const st = stageMgr.getAllStats();
    return {
      z: +player.z.toFixed(2),
      x: +player.x.toFixed(2),
      y: +player.y.toFixed(2),
      zone: getZoneLabel(player.z),
      zoneSubText: zoneSubEl?.textContent || '',
      nearPortal: activeNearPortal ? activeNearPortal.id : null,
      route1BackdropVisible: !!route1?.backdropGroup?.visible,
      portalCount: stagePortals?.entries?.length || 0,
      totalItems: st.totalItems,
      poppedItems: st.poppedItems,
      poppedTags: st.poppedTags,
      teddySpring: +(teddy.entry?.spring?.x || 0).toFixed(2),
      sleighSpring: +(skyFX.sleighEntry?.spring?.x || 0).toFixed(2),
      cutoutStatus: getCutoutLoadStatus(),
      exteriorInteractCount,
      teddyNear,
      teddyDialogOpen,
      visitedChoices: [...visitedChoices],
    };
  },
};

window.__papercraftMobile = {
  setJoystick: (x, y) => paperMobile.setJoy?.(x, y),
  getState: () => ({
    enabled: paperMobile.enabled,
    moveX: +paperMobile.moveX.toFixed(2),
    moveY: +paperMobile.moveY.toFixed(2),
    joyVisible: !!(paperMobile.joyZone && !paperMobile.joyZone.classList.contains('is-hidden')),
    interactVisible: !!(paperMobile.interactBtn && !paperMobile.interactBtn.classList.contains('is-hidden')),
    interactLabel: paperMobile.interactLbl?.textContent || '',
  }),
};
