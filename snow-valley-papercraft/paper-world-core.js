import * as THREE from 'three';

/**
 * 初雪山谷 · 3D 纸艺漫游世界核心引擎（终极绘本打磨版）
 * - 通透暖调灯光 + 柔和冷蓝紫着色阴影（移除刺眼点光源，仅用柔光光晕贴花）
 * - 100% 统一手绘水彩纸艺风格：pop-pine-tall + pop-pine-bushy 十字插接雪松
 * - 真盒式折叠圣诞木屋（无透视正视图原木/暖窗贴图 + 双坡厚雪顶 + 奶白纸烟）
 * - 长焦俯拍移轴景深（Tilt-Shift Macro DOF）+ 240Hz 阻尼弹簧过冲 + 轻柔纸声
 */

const texLoader = new THREE.TextureLoader();

/* ==================== 1. 通透暖调纸艺着色阴影（柔和冷蓝紫阴影渗色 + 书角光影纸签 3 套配方） ==================== */
export const PAPER_LIGHT = {
  wrap: { value: 0.5 },
  leak: { value: new THREE.Color('#7f93c9') }, // 清澈梦幻的冷蓝紫阴影，绝不灰黑
  trans: { value: 0.28 },
  transTint: { value: new THREE.Color('#ffdeb8') },
};

export const PAPER_LIGHT_THEMES = [
  {
    id: 'indigo',
    label: '雪夜靛蓝',
    icon: '🌙',
    keyColor: 0xfff4e2,
    keyIntensity: 1.46,
    keyOffset: [18, 28, 14],
    hemiSky: 0xf5f6ff,
    hemiGround: 0x8292bf,
    hemiIntensity: 1.18,
    fillColor: 0xffe0b8,
    fillIntensity: 0.42,
    shadowLeak: '#7f93c9',
    transTint: '#ffdeb8',
    bgHex: 0x28385c,
    fogHex: 0x2d3e64,
    note: '清澈冷蓝紫纸艺投影配温润暖白主光，还原经典雪夜绘本印刷感。',
  },
  {
    id: 'amber',
    label: '烛火金暮',
    icon: '🕯️',
    keyColor: 0xffd7a0,
    keyIntensity: 1.54,
    keyOffset: [22, 19, 16],
    hemiSky: 0xffe6cc,
    hemiGround: 0x9c7b9e,
    hemiIntensity: 1.08,
    fillColor: 0xffc688,
    fillIntensity: 0.52,
    shadowLeak: '#9a7ba6',
    transTint: '#ffc67e',
    bgHex: 0x352746,
    fogHex: 0x3d2d4e,
    note: '低角度暖金黄昏侧光拖出修长紫褐暖影，宛如炉火与夕暮映照手工书页。',
  },
  {
    id: 'aurora',
    label: '极光翠夜',
    icon: '✨',
    keyColor: 0xdffcf2,
    keyIntensity: 1.38,
    keyOffset: [-16, 25, 16],
    hemiSky: 0xbaf2e6,
    hemiGround: 0x527d96,
    hemiIntensity: 1.16,
    fillColor: 0x9cebd8,
    fillIntensity: 0.46,
    shadowLeak: '#52879a',
    transTint: '#b8f8e4',
    bgHex: 0x163344,
    fogHex: 0x1a3b4d,
    note: '翡翠极光与银青月色自西侧斜切，雪地落满深青靛彩影，如梦似幻。',
  },
];

let _activeLightThemeIdx = 0;
export function getActiveLightTheme() {
  return PAPER_LIGHT_THEMES[_activeLightThemeIdx] || PAPER_LIGHT_THEMES[0];
}

export function applyPaperLightTheme(themeIdOrIdx, { keyLight, hemi, warmFill, scene } = {}) {
  let idx = _activeLightThemeIdx;
  if (typeof themeIdOrIdx === 'number') {
    idx = ((themeIdOrIdx % PAPER_LIGHT_THEMES.length) + PAPER_LIGHT_THEMES.length) % PAPER_LIGHT_THEMES.length;
  } else if (typeof themeIdOrIdx === 'string') {
    const found = PAPER_LIGHT_THEMES.findIndex((t) => t.id === themeIdOrIdx);
    if (found >= 0) idx = found;
  }
  _activeLightThemeIdx = idx;
  const th = PAPER_LIGHT_THEMES[idx];
  PAPER_LIGHT.leak.value.set(th.shadowLeak);
  PAPER_LIGHT.transTint.value.set(th.transTint);
  if (keyLight) {
    keyLight.color.setHex(th.keyColor);
    keyLight.intensity = th.keyIntensity;
  }
  if (hemi) {
    hemi.color.setHex(th.hemiSky);
    hemi.groundColor.setHex(th.hemiGround);
    hemi.intensity = th.hemiIntensity;
  }
  if (warmFill) {
    warmFill.color.setHex(th.fillColor);
    warmFill.intensity = th.fillIntensity;
  }
  if (scene?.fog) {
    scene.fog.color.setHex(th.fogHex);
  }
  return th;
}

/* ==================== 1b. 支线手绘厚卡纸热覆写双通道引擎（零 404 + 离线单文件兼容） ==================== */
const _routeOverrideTargets = new Map();
const _routeOverrideCache = new Map();
let _routeManifestChecked = false;
let _routeFilesMap = null;

export function registerRouteCutoutSlot(slotName, mat, { onApplied = null } = {}) {
  if (!slotName || !mat) return;
  if (!_routeOverrideTargets.has(slotName)) _routeOverrideTargets.set(slotName, []);
  const rec = { mat, onApplied };
  _routeOverrideTargets.get(slotName).push(rec);
  if (_routeOverrideCache.has(slotName)) {
    const tex = _routeOverrideCache.get(slotName);
    mat.map = tex;
    mat.needsUpdate = true;
    if (typeof onApplied === 'function') {
      try { onApplied(tex, mat); } catch (_) {}
    }
  } else if (_routeFilesMap && _routeFilesMap[slotName]) {
    _loadRouteOverrideSlot(slotName, _routeFilesMap[slotName]);
  }
}

function _loadRouteOverrideSlot(slotName, fileRel) {
  if (!fileRel || _routeOverrideCache.has(slotName)) return;
  const url = fileRel.startsWith('data:') || fileRel.startsWith('./')
    ? fileRel
    : `./assets/cutouts/routes/${fileRel}`;
  texLoader.load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = paperLowSpec ? 1 : 8;
    tex.needsUpdate = true;
    _routeOverrideCache.set(slotName, tex);
    const list = _routeOverrideTargets.get(slotName) || [];
    for (const rec of list) {
      rec.mat.map = tex;
      rec.mat.needsUpdate = true;
      if (typeof rec.onApplied === 'function') {
        try { rec.onApplied(tex, rec.mat); } catch (_) {}
      }
    }
  });
}

export function checkRouteCutoutOverrides() {
  if (_routeManifestChecked || typeof window === 'undefined') return;
  _routeManifestChecked = true;
  const memMap = window.__PAPERCRAFT_ROUTE_OVERRIDES;
  if (memMap && typeof memMap === 'object') {
    _routeFilesMap = memMap;
    for (const [k, v] of Object.entries(memMap)) _loadRouteOverrideSlot(k, v);
    return;
  }
  if (window.location && window.location.protocol === 'file:') return;
  fetch('./assets/cutouts/routes/manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && data.files && Object.keys(data.files).length > 0) {
        _routeFilesMap = data.files;
        for (const [k, v] of Object.entries(data.files)) _loadRouteOverrideSlot(k, v);
      }
    })
    .catch(() => {});
}

/** 带细褐切边纸片厚度 + 热覆写槽位的手绘厚卡纸立片（自动同步双面/背纸） */
export function makeRouteCutoutCard(slotName, fallbackTex, width, height, {
  thickness = 0.042,
  emissive = 0x26221c,
  emissiveIntensity = 0.24,
  anchorBottom = true,
  alphaTest = 0.35,
  doubleSidedArt = false,
} = {}) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, height);
  if (anchorBottom) geo.translate(0, height * 0.5, 0);

  const frontMat = createPaperMat({
    map: fallbackTex,
    alphaTest,
    side: doubleSidedArt ? THREE.DoubleSide : THREE.FrontSide,
    emissive,
    emissiveIntensity,
  });
  const front = new THREE.Mesh(geo, frontMat);
  front.position.z = thickness * 0.5;
  front.castShadow = true;
  front.receiveShadow = true;
  g.add(front);

  const rimMat = createPaperMat({
    map: fallbackTex,
    alphaTest,
    side: THREE.DoubleSide,
    color: 0xe9dfd0,
    emissive: 0x3b2c1e,
    emissiveIntensity: 0.14,
  });
  const rim = new THREE.Mesh(geo, rimMat);
  rim.scale.set(1.012, 1.008, 1);
  g.add(rim);

  let backMat = null;
  if (!doubleSidedArt) {
    backMat = createPaperMat({
      map: fallbackTex,
      alphaTest,
      side: THREE.BackSide,
      isBackPaper: true,
    });
    const back = new THREE.Mesh(geo, backMat);
    back.position.z = -thickness * 0.5;
    back.receiveShadow = true;
    g.add(back);
  }

  if (slotName) {
    registerRouteCutoutSlot(slotName, frontMat);
    registerRouteCutoutSlot(slotName, rimMat);
    if (backMat) registerRouteCutoutSlot(slotName, backMat);
  }
  g.userData.frontMat = frontMat;
  return g;
}

const LAMBERT_PAPER_PARS = /* glsl */ `
varying vec3 vViewPosition;
uniform float uPaperWrap;
uniform vec3 uPaperLeak;
uniform float uPaperTrans;
uniform vec3 uPaperTransTint;
float gPaperShadow = 1.0;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert(
  const in IncidentLight directLight,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in LambertMaterial material,
  inout ReflectedLight reflectedLight
) {
  float nl = dot(geometryNormal, directLight.direction);
  float front = saturate((nl + uPaperWrap) / (1.0 + uPaperWrap));
  vec3 irradiance = front * directLight.color * mix(uPaperLeak, vec3(1.0), gPaperShadow);
  float back = saturate((-nl + 0.14) / 1.14);
  irradiance += back * uPaperTrans * uPaperTransTint * directLight.color * gPaperShadow;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
  gPaperShadow = 1.0;
}
void RE_IndirectDiffuse_Lambert(
  const in vec3 irradiance,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in LambertMaterial material,
  inout ReflectedLight reflectedLight
) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`;

let patchedLightsBegin = null;
function getPaperLightsBeginChunk() {
  if (patchedLightsBegin) return patchedLightsBegin;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const key = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
  const at = src.indexOf(key);
  if (at < 0) {
    patchedLightsBegin = src;
    return src;
  }
  const end = src.indexOf(';', at) + 1;
  const call = src.slice(at + 'directLight.color *= '.length, end);
  patchedLightsBegin = src.slice(0, at) + 'gPaperShadow = ' + call + '\n' + src.slice(end);
  return patchedLightsBegin;
}

let paperLowSpec = false;
export function setPaperLowSpec(flag) {
  paperLowSpec = !!flag;
}
export function isPaperLowSpec() {
  return paperLowSpec;
}

let sharedPaperFibre = null;
export function getPaperFibreTextures() {
  if (sharedPaperFibre) return sharedPaperFibre;
  const size = paperLowSpec ? 128 : 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let seed = 202612;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  for (let i = 0; i < d.length; i += 4) {
    const v = 120 + Math.floor(rand() * 26);
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 24;
    const ang = (rand() - 0.5) * Math.PI;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.11)' : 'rgba(65,58,74,0.08)';
    ctx.lineWidth = 0.8 + rand() * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const srcData = ctx.getImageData(0, 0, size, size).data;
  const nc = document.createElement('canvas');
  nc.width = size; nc.height = size;
  const nctx = nc.getContext('2d');
  const nimg = nctx.createImageData(size, size);
  const nd = nimg.data;
  const at = (x, y) => srcData[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  const str = 2.2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
      const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
      let nx = -gx * str, ny = -gy * str, nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const p = (y * size + x) * 4;
      nd[p] = Math.round((nx * 0.5 + 0.5) * 255);
      nd[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nd[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nd[p + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(3, 3);

  // 同步生成 300g 水彩冷压棉浆纸粗糙度贴图（roughness 严格位于 0.84 ~ 0.94，零塑料反光）
  const rc = document.createElement('canvas');
  rc.width = size; rc.height = size;
  const rctx = rc.getContext('2d');
  const rimg = rctx.createImageData(size, size);
  const rd = rimg.data;
  for (let i = 0; i < srcData.length; i += 4) {
    const grain = srcData[i] / 255; // ~0.47..0.58
    const rv = Math.round((0.84 + (grain - 0.42) * 0.42) * 255);
    const clamped = Math.max(214, Math.min(242, rv));
    rd[i] = rd[i + 1] = rd[i + 2] = clamped;
    rd[i + 3] = 255;
  }
  rctx.putImageData(rimg, 0, 0);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);

  sharedPaperFibre = { normalMap, roughnessMap };
  return sharedPaperFibre;
}

export function createPaperMat({
  color = 0xffffff,
  map = null,
  alphaTest = 0,
  side = THREE.FrontSide,
  emissive = null,
  emissiveIntensity = 0,
  normalScale = 0.45,
  transparent = false,
  opacity = 1,
  isBackPaper = false,
} = {}) {
  if (map && paperLowSpec && map.anisotropy > 1) {
    map.anisotropy = 1;
  }
  const { normalMap } = getPaperFibreTextures();
  const mat = new THREE.MeshLambertMaterial({
    color,
    map,
    normalMap,
    side,
    transparent,
    opacity,
    ...(alphaTest > 0 ? { alphaTest } : {}),
  });
  mat.normalScale.set(normalScale, normalScale);
  if (emissive) {
    mat.emissive.set(emissive);
    mat.emissiveIntensity = emissiveIntensity;
  }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperWrap = PAPER_LIGHT.wrap;
    shader.uniforms.uPaperLeak = PAPER_LIGHT.leak;
    shader.uniforms.uPaperTrans = PAPER_LIGHT.trans;
    shader.uniforms.uPaperTransTint = PAPER_LIGHT.transTint;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', LAMBERT_PAPER_PARS)
      .replace('#include <lights_fragment_begin>', getPaperLightsBeginChunk());
    if (isBackPaper) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv );
          diffuseColor.a *= sampledDiffuseColor.a;
          diffuseColor.rgb = mix(vec3(0.95, 0.91, 0.84), sampledDiffuseColor.rgb, 0.14);
        #endif`
      );
    }
  };
  mat.customProgramCacheKey = () =>
    `papercraft-v2-${alphaTest > 0 ? 'cut' : 'solid'}-${isBackPaper ? 'back' : 'front'}`;
  return mat;
}

/* ==================== 2. 柔美暖光晕贴花（替代刺眼 PointLight） ==================== */
let sharedGlowTex = null;
export function getGlowTexture() {
  if (sharedGlowTex) return sharedGlowTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
  g.addColorStop(0.32, 'rgba(255, 196, 108, 0.48)');
  g.addColorStop(0.68, 'rgba(255, 166, 76, 0.14)');
  g.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedGlowTex = new THREE.CanvasTexture(c);
  sharedGlowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedGlowTex;
}

/** 构造克制温润的暖光光晕 Sprite（用于窗格、路灯、营火、泰迪提灯） */
export function makeSoftGlowHalo(size = 1.6, color = 0xffcf7a, opacity = 0.52) {
  const mat = new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  return s;
}

/** 构造贴地柔光贴花（营火/路灯/木屋门前淡淡暖影，0 过曝） */
export function makeGroundWarmDecal(size = 3.2, color = 0xffc672, opacity = 0.24) {
  const mat = new THREE.MeshBasicMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  return m;
}

/* ==================== 3. 240Hz 阻尼弹簧过冲 ==================== */
export class Spring {
  constructor({ value = 0, hz = 2.4, zeta = 0.47 } = {}) {
    this.x = value;
    this.v = 0;
    this.target = value;
    this.hz = hz;
    this.zeta = zeta;
  }

  step(dt) {
    const w = 2 * Math.PI * this.hz;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -2 * this.zeta * w * this.v - w * w * (this.x - this.target);
      this.v += a * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

/* ==================== 4. 统一奶油白模切双面手绘水彩立片（含自动重试与离线绘本兜底，杜绝透明未加载） ==================== */
const textureCache = new Map();
const textureStatus = new Map();

function buildCutoutFallbackCanvas(url) {
  const c = document.createElement('canvas');
  const isSleigh = url.includes('santa-sleigh');
  const isTeddy = url.includes('teddy-bear');
  c.width = isSleigh ? 512 : 320;
  c.height = isSleigh ? 220 : 420;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  if (isTeddy) {
    // 奶油模切外轮廓 + 暖棕毛绒泰迪熊与暖光铜提灯手绘水彩兜底
    ctx.fillStyle = '#faf5ea';
    ctx.beginPath(); ctx.ellipse(160, 225, 118, 175, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8b5a34';
    ctx.beginPath(); ctx.arc(105, 88, 34, 0, Math.PI * 2); ctx.arc(215, 88, 34, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(160, 138, 72, 64, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(160, 274, 82, 96, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c4262b';
    ctx.fillRect(96, 188, 128, 30);
    ctx.fillStyle = '#f2c568';
    ctx.beginPath(); ctx.arc(236, 232, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(136, 130, 8, 0, Math.PI * 2); ctx.arc(184, 130, 8, 0, Math.PI * 2); ctx.fill();
  } else if (isSleigh) {
    // 奶油纸边 + 红金圣诞雪橇与驯鹿剪影兜底
    ctx.fillStyle = '#faf5ea';
    ctx.beginPath(); ctx.roundRect(14, 24, 484, 170, 56); ctx.fill();
    ctx.fillStyle = '#b82428';
    ctx.beginPath(); ctx.roundRect(56, 78, 155, 76, 18); ctx.fill();
    ctx.strokeStyle = '#e5b84b'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(42, 166); ctx.lineTo(222, 166); ctx.stroke();
    ctx.fillStyle = '#8c562c';
    for (const rx of [295, 395]) {
      ctx.beginPath(); ctx.ellipse(rx, 116, 42, 26, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(rx + 36, 82, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e63030';
    ctx.beginPath(); ctx.arc(446, 84, 7, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#f8f2e6';
    ctx.beginPath(); ctx.roundRect(24, 24, c.width - 48, c.height - 48, 28); ctx.fill();
  }
  return c;
}

export function getCutoutLoadStatus() {
  const out = {};
  for (const [k, v] of textureStatus.entries()) out[k] = v;
  return out;
}

export function loadCutoutTex(url) {
  if (textureCache.has(url)) return textureCache.get(url);
  textureStatus.set(url, 'loading');
  // 先用透明占位画布创建 Texture，加载成功立刻替换为高清手绘水彩 PNG；若网络失败自动重试 2 次并优雅降级至手绘纸艺兜底
  const placeholder = document.createElement('canvas');
  placeholder.width = 4; placeholder.height = 4;
  const tex = new THREE.Texture(placeholder);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = paperLowSpec ? 1 : 8;
  textureCache.set(url, tex);

  let attempts = 0;
  const tryLoad = () => {
    attempts += 1;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
      textureStatus.set(url, 'loaded');
    };
    img.onerror = () => {
      if (attempts < 3) {
        setTimeout(tryLoad, attempts * 320);
      } else {
        tex.image = buildCutoutFallbackCanvas(url);
        tex.needsUpdate = true;
        textureStatus.set(url, 'fallback');
      }
    };
    const sep = url.includes('?') ? '&' : '?';
    img.src = attempts === 1 ? url : `${url}${sep}retry=${attempts}`;
  };
  tryLoad();
  return tex;
}

export function makeCutoutStandee(url, width, aspect, opts = {}) {
  const height = width / aspect;
  const thickness = opts.thickness ?? 0.055;
  const tex = loadCutoutTex(url);

  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, height);
  if (opts.anchorBottom !== false) {
    geo.translate(0, height * 0.5, 0);
  }

  // 通透水彩纸面自发光微托，保持绘本清透色泽
  const frontMat = createPaperMat({
    map: tex,
    alphaTest: opts.alphaTest ?? 0.36,
    side: THREE.FrontSide,
    normalScale: 0.32,
    emissive: opts.emissive ?? 0x262428,
    emissiveIntensity: opts.emissiveIntensity ?? 0.24,
  });

  const coreMat = createPaperMat({
    map: tex,
    color: 0xc8bba6,
    alphaTest: opts.alphaTest ?? 0.36,
    side: THREE.DoubleSide,
    isBackPaper: true,
  });

  const backMat = createPaperMat({
    map: tex,
    alphaTest: opts.alphaTest ?? 0.36,
    side: THREE.BackSide,
    isBackPaper: true,
  });

  const front = new THREE.Mesh(geo, frontMat);
  front.position.z = thickness * 0.5;
  front.castShadow = opts.castShadow ?? true;
  front.receiveShadow = opts.receiveShadow ?? true;

  const core = new THREE.Mesh(geo, coreMat);
  core.position.z = 0;
  core.scale.set(1.005, 1.004, 1);

  const back = new THREE.Mesh(geo, backMat);
  back.position.z = -thickness * 0.5;
  back.receiveShadow = opts.receiveShadow ?? true;

  g.add(front, core, back);
  g.userData = { width, height };
  return g;
}

/* ==================== 5. 真手绘十字插接（Slotted Cross）积雪雪松 ==================== */
/**
 * 彻底替换代码三角树！使用真实手绘 pop-pine-tall.png & pop-pine-bushy.png
 * 做成 90° 十字插接立体雪松，全员统一手绘水彩风 + 奶油白模切纸边！
 */
export function makeSlottedPine(height = 4.2, seed = 0, variant = 'auto') {
  const tallTex = loadCutoutTex('./assets/cutouts/pop-pine-tall.png');
  const bushyTex = loadCutoutTex('./assets/cutouts/pop-pine-bushy.png');
  const tallAspect = 0.5668;
  const bushyAspect = 0.7661;

  const pick =
    variant === 'tall'
      ? [tallTex, tallAspect, tallTex, tallAspect]
      : variant === 'bushy'
      ? [bushyTex, bushyAspect, bushyTex, bushyAspect]
      : variant === 'mixed'
      ? [bushyTex, bushyAspect, tallTex, tallAspect]
      : seed % 3 === 0
      ? [tallTex, tallAspect, tallTex, tallAspect]
      : seed % 3 === 1
      ? [bushyTex, bushyAspect, bushyTex, bushyAspect]
      : [bushyTex, bushyAspect, tallTex, tallAspect];

  const [texA, aspA, texB, aspB] = pick;
  const g = new THREE.Group();

  const buildBlade = (tex, asp) => {
    const w = height * asp;
    const geo = new THREE.PlaneGeometry(w, height);
    geo.translate(0, height * 0.5, 0);
    const mat = createPaperMat({
      map: tex,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      normalScale: 0.34,
      emissive: 0x22262c,
      emissiveIntensity: 0.22,
    });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const bladeA = buildBlade(texA, aspA);
  const bladeB = buildBlade(texB, aspB);
  bladeB.rotation.y = Math.PI * 0.5;
  g.add(bladeA, bladeB);
  g.rotation.y = (seed * 0.87) % Math.PI;
  return g;
}

/* ==================== 6. 远景矮雪丘纸片（遮挡远山底边，无缝融合雪地） ==================== */
let snowHillTex = null;
function getSnowHillTexture() {
  if (snowHillTex) return snowHillTex;
  const w = 1024, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const traceHill = (dy = 0) => {
    ctx.beginPath();
    ctx.moveTo(12, h);
    ctx.lineTo(12, h * 0.62 + dy);
    ctx.bezierCurveTo(w * 0.16, h * 0.18 + dy, w * 0.3, h * 0.52 + dy, w * 0.48, h * 0.28 + dy);
    ctx.bezierCurveTo(w * 0.64, h * 0.08 + dy, w * 0.8, h * 0.48 + dy, w - 12, h * 0.42 + dy);
    ctx.lineTo(w - 12, h);
    ctx.closePath();
  };

  // 外圈奶油白模切纸边 + 极柔和淡雪蓝轮廓线（绝不发黑生硬）
  traceHill(-6);
  ctx.fillStyle = '#faf7f1';
  ctx.fill();
  ctx.strokeStyle = 'rgba(178, 192, 218, 0.35)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 内部水彩淡奶白与冷蓝雪丘柔影
  traceHill(0);
  const g = ctx.createLinearGradient(0, h * 0.12, 0, h);
  g.addColorStop(0, '#fdfbf7');
  g.addColorStop(0.55, '#f2f3f7');
  g.addColorStop(1, '#dde4f2');
  ctx.fillStyle = g;
  ctx.fill();

  snowHillTex = new THREE.CanvasTexture(c);
  snowHillTex.colorSpace = THREE.SRGBColorSpace;
  snowHillTex.anisotropy = 8;
  return snowHillTex;
}

export function makeSnowHillCutout(width = 24, height = 5.4) {
  const geo = new THREE.PlaneGeometry(width, height);
  geo.translate(0, height * 0.5, 0);
  const mat = createPaperMat({
    map: getSnowHillTexture(),
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    normalScale: 0.35,
    emissive: 0x2a2d36,
    emissiveIntensity: 0.2,
  });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

/* ==================== 7. 真盒式折叠圣诞木屋（手绘水彩暖木色调 + 柔光窗晕，0 刺眼点光） ==================== */
function makeOrthoCabinWallTexture({ isFront = false, isSide = false }) {
  const w = 512, h = 384;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#8b6242';
  ctx.fillRect(0, 0, w, h);
  const rows = 9;
  const rh = h / rows;
  for (let i = 0; i < rows; i++) {
    const y0 = i * rh;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + rh);
    g.addColorStop(0, '#a87a52');
    g.addColorStop(0.5, '#8c6240');
    g.addColorStop(0.88, '#6a472c');
    g.addColorStop(1, '#4c311d');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, rh);
    ctx.strokeStyle = 'rgba(48, 28, 14, 0.24)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(0, y0 + 10 + k * 11);
      ctx.bezierCurveTo(w * 0.33, y0 + 6 + k * 12, w * 0.66, y0 + 14 + k * 10, w, y0 + 10 + k * 11);
      ctx.stroke();
    }
  }

  for (const sx of [16, w - 16]) {
    for (let i = 0; i < rows; i++) {
      ctx.fillStyle = '#b98b62';
      ctx.strokeStyle = '#482e1c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sx, i * rh + rh * 0.5, rh * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  const drawWarmWindow = (wx, wy, ww, wh) => {
    ctx.fillStyle = '#523622';
    ctx.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
    const wg = ctx.createRadialGradient(wx + ww * 0.5, wy + wh * 0.55, 8, wx + ww * 0.5, wy + wh * 0.5, ww * 0.72);
    wg.addColorStop(0, '#fff5c8');
    wg.addColorStop(0.58, '#f8c566');
    wg.addColorStop(1, '#d48636');
    ctx.fillStyle = wg;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = '#533521';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy); ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.36); ctx.lineTo(wx + ww, wy + wh * 0.36);
    ctx.moveTo(wx, wy + wh * 0.68); ctx.lineTo(wx + ww, wy + wh * 0.68);
    ctx.stroke();
    ctx.fillStyle = '#f6f3ec';
    ctx.beginPath();
    ctx.ellipse(wx + ww * 0.5, wy + wh + 6, ww * 0.56, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  if (isFront) {
    drawWarmWindow(62, 118, 96, 128);
    drawWarmWindow(w - 158, 118, 96, 128);
    const dx = w * 0.5 - 52, dy = 112, dw = 104, dh = h - 112;
    ctx.fillStyle = '#4a2f1d';
    ctx.fillRect(dx - 8, dy - 8, dw + 16, dh + 8);
    ctx.fillStyle = '#7c5334';
    ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = '#52341f';
    ctx.lineWidth = 2.6;
    for (let px = dx + 22; px < dx + dw; px += 22) {
      ctx.beginPath(); ctx.moveTo(px, dy); ctx.lineTo(px, dy + dh); ctx.stroke();
    }
    ctx.strokeStyle = '#2f6344';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(w * 0.5, dy + 86, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#cc3832';
    ctx.beginPath();
    ctx.arc(w * 0.5, dy + 60, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#2d5c40';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(32, 62);
    ctx.quadraticCurveTo(w * 0.28, 96, w * 0.5, 62);
    ctx.quadraticCurveTo(w * 0.72, 96, w - 32, 62);
    ctx.stroke();
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const lx = 40 + u * (w - 80);
      const ly = 64 + Math.abs(Math.sin(u * Math.PI * 2)) * 22;
      ctx.fillStyle = i % 3 === 0 ? '#ffe794' : i % 3 === 1 ? '#ffa64a' : '#e0483e';
      ctx.beginPath();
      ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isSide) {
    drawWarmWindow(105, 118, 108, 128);
    drawWarmWindow(298, 118, 108, 128);
  } else {
    drawWarmWindow(w * 0.5 - 56, 118, 112, 128);
  }

  // 外缘淡淡奶油纸边线 + 底部柔影
  ctx.strokeStyle = '#d9ccb8';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, w - 5, h - 5);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeSnowRoofTexture() {
  const w = 512, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#fdfbf7');
  g.addColorStop(0.55, '#f2f4f8');
  g.addColorStop(1, '#dce5f2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(182, 200, 228, 0.2)' : 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse((i * 89) % w, (i * 117) % h, 95, 36, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#c5ccdc';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeStoneChimneyTexture() {
  const w = 256, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6c6662';
  ctx.fillRect(0, 0, w, h);
  const tones = ['#9d948a', '#857e78', '#ada295', '#777374', '#b4a99a'];
  let idx = 0;
  for (let row = 0; row < 6; row++) {
    const y = row * 42;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      ctx.fillStyle = tones[idx++ % tones.length];
      ctx.fillRect(col * 64 + off + 3, y + 3, 58, 36);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeBoxFoldedCabin(scale = 1.0) {
  const root = new THREE.Group();
  const W = 4.6, H = 2.65, D = 3.8, GABLE_H = 1.75;

  const frontMat = createPaperMat({ map: makeOrthoCabinWallTexture({ isFront: true }), normalScale: 0.38, emissive: 0x262018, emissiveIntensity: 0.22 });
  const sideMat = createPaperMat({ map: makeOrthoCabinWallTexture({ isSide: true }), normalScale: 0.38, emissive: 0x262018, emissiveIntensity: 0.22 });
  const backMat = createPaperMat({ map: makeOrthoCabinWallTexture({}), normalScale: 0.38 });
  const roofMat = createPaperMat({ map: makeSnowRoofTexture(), normalScale: 0.42, emissive: 0x242630, emissiveIntensity: 0.16 });
  const roofUnderMat = createPaperMat({ color: 0x6b4a30 });
  const stoneMat = createPaperMat({ map: makeStoneChimneyTexture(), normalScale: 0.5 });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(W, H, D),
    [sideMat, sideMat, roofUnderMat, roofUnderMat, frontMat, backMat]
  );
  body.position.y = H * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W * 0.5, 0);
  gableShape.lineTo(W * 0.5, 0);
  gableShape.lineTo(0, GABLE_H);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D - 0.04, bevelEnabled: false });
  gableGeo.translate(0, 0, -(D - 0.04) * 0.5);
  const gable = new THREE.Mesh(gableGeo, createPaperMat({ color: 0x8b6242 }));
  gable.position.y = H;
  gable.castShadow = true;
  gable.receiveShadow = true;
  root.add(gable);

  const atticFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.78, 0.08), createPaperMat({ color: 0x4f321e }));
  atticFrame.position.set(0, H + 0.68, D * 0.5 - 0.01);
  const atticGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.62, 0.1),
    createPaperMat({ color: 0xffe8a8, emissive: 0xffb348, emissiveIntensity: 0.9 })
  );
  atticGlow.position.set(0, H + 0.68, D * 0.5);
  root.add(atticFrame, atticGlow);

  const slopeLen = Math.hypot(W * 0.5 + 0.48, GABLE_H + 0.25);
  const slopeAng = Math.atan2(GABLE_H, W * 0.5);
  const roofPanelGeo = new THREE.BoxGeometry(slopeLen, 0.16, D + 0.98);
  const roofL = new THREE.Mesh(roofPanelGeo, [roofMat, roofMat, roofMat, roofUnderMat, roofMat, roofMat]);
  roofL.position.set(-(W * 0.25 + 0.12), H + GABLE_H * 0.52, 0);
  roofL.rotation.z = slopeAng;
  roofL.castShadow = true;
  roofL.receiveShadow = true;

  const roofR = new THREE.Mesh(roofPanelGeo, [roofMat, roofMat, roofMat, roofUnderMat, roofMat, roofMat]);
  roofR.position.set(W * 0.25 + 0.12, H + GABLE_H * 0.52, 0);
  roofR.rotation.z = -slopeAng;
  roofR.castShadow = true;
  roofR.receiveShadow = true;
  root.add(roofL, roofR);

  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.22, 1.18), createPaperMat({ color: 0x946a47 }));
  porchDeck.position.set(0, 0.11, D * 0.5 + 0.56);
  porchDeck.castShadow = true;
  porchDeck.receiveShadow = true;
  root.add(porchDeck);

  // 克制柔和的窗格与门廊暖光晕贴花（彻底无刺眼点光源！）
  const halos = [];
  const winHaloL = makeSoftGlowHalo(1.8, 0xffcc72, 0.45);
  winHaloL.position.set(-1.35, 1.35, D * 0.5 + 0.18);
  const winHaloR = makeSoftGlowHalo(1.8, 0xffcc72, 0.45);
  winHaloR.position.set(1.35, 1.35, D * 0.5 + 0.18);
  const porchHalo = makeSoftGlowHalo(1.4, 0xffd788, 0.52);
  porchHalo.position.set(-0.78, 1.98, D * 0.5 + 0.35);
  const atticHalo = makeSoftGlowHalo(1.3, 0xffd27a, 0.38);
  atticHalo.position.set(0, H + 0.68, D * 0.5 + 0.22);
  const groundWarm = makeGroundWarmDecal(5.4, 0xffc66e, 0.2);
  groundWarm.position.set(0, 0.03, D * 0.5 + 1.45);
  root.add(winHaloL, winHaloR, porchHalo, atticHalo, groundWarm);
  halos.push(winHaloL, winHaloR, porchHalo, atticHalo);

  // 石砌烟囱 + 奶白纸片炊烟
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.55, 0.68), stoneMat);
  chimney.position.set(-1.18, H + GABLE_H * 0.85, -0.35);
  chimney.castShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.82), createPaperMat({ color: 0xf8f6f0 }));
  chimneyCap.position.set(-1.18, H + GABLE_H * 0.85 + 0.82, -0.35);
  root.add(chimney, chimneyCap);

  const puffs = [];
  const puffMat = createPaperMat({
    color: 0xfdfaf4,
    emissive: 0x5c6278,
    emissiveIntensity: 0.48,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.26 + i * 0.04, 10), puffMat);
    p.position.set(-1.18, H + GABLE_H + 1.05 + i * 0.42, -0.35);
    root.add(p);
    puffs.push(p);
  }

  root.scale.setScalar(scale);
  root.userData.update = (elapsed, openRatio) => {
    const o = Math.max(0, openRatio);
    const fl = 0.92 + Math.sin(elapsed * 3.0) * 0.08;
    halos.forEach((h, i) => { h.material.opacity = (i === 2 ? 0.52 : 0.4) * fl * o; });
    groundWarm.material.opacity = 0.2 * fl * o;
    puffs.forEach((p, idx) => {
      const cycle = (elapsed * 0.42 + idx * 0.2) % 1;
      p.position.y = H + GABLE_H + 0.95 + cycle * 2.1;
      p.position.x = -1.18 + Math.sin(elapsed * 1.1 + idx * 1.3) * 0.28 + cycle * 0.55;
      const s = Math.sin(cycle * Math.PI) * (0.7 + cycle * 0.65) * o;
      p.scale.setScalar(Math.max(0.01, s));
      p.rotation.z = elapsed * 0.6 + idx;
    });
  };
  return root;
}

/* ==================== 8. 长焦俯拍移轴景深后处理 ==================== */
export class TiltShiftPipeline {
  constructor(renderer, { mode = 'high' } = {}) {
    this.renderer = renderer;
    this.mode = mode; // 'high' (12-tap) | 'lite' (6-tap) | 'bypass' (direct render, 0 RT pass)
    const size = new THREE.Vector2();
    renderer.getSize(size);
    const pr = renderer.getPixelRatio();
    this.rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(size.x * pr)),
      Math.max(1, Math.floor(size.y * pr)),
      { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat }
    );

    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene = new THREE.Scene();

    this.uniforms = {
      tDiffuse: { value: this.rt.texture },
      uResolution: { value: new THREE.Vector2(size.x * pr, size.y * pr) },
      uFocusY: { value: 0.48 },
      uFocusWidth: { value: 0.17 },
      uBlurMax: { value: 4.5 },
      uVignette: { value: 0.2 },
      uSampleCount: { value: mode === 'lite' ? 6 : 12 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uFocusY;
        uniform float uFocusWidth;
        uniform float uBlurMax;
        uniform float uVignette;
        uniform float uSampleCount;
        varying vec2 vUv;

        void main() {
          float dist = max(0.0, abs(vUv.y - uFocusY) - uFocusWidth);
          float blurAmt = smoothstep(0.0, 0.34, dist);
          float rad = blurAmt * uBlurMax;
          vec2 texel = 1.0 / max(uResolution, vec2(1.0));

          vec3 col = texture2D(tDiffuse, vUv).rgb;
          if (rad > 0.25) {
            vec3 acc = col * 1.4;
            float wSum = 1.4;
            for (int i = 0; i < 12; i++) {
              if (float(i) >= uSampleCount) break;
              float a = float(i) * 2.3999632;
              float r = (i < 5 ? 0.52 : 1.0) * rad;
              vec2 off = vec2(cos(a), sin(a)) * r * texel;
              vec3 s = texture2D(tDiffuse, clamp(vUv + off, vec2(0.002), vec2(0.998))).rgb;
              float w = 1.0 + max(0.0, dot(s, vec3(0.3, 0.5, 0.2)) - 0.85) * 0.65;
              acc += s * w;
              wSum += w;
            }
            col = acc / wSum;
          }

          vec2 d = vUv - 0.5;
          float vig = 1.0 - dot(d, d) * uVignette * 1.65;
          col *= vig;
          float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.015;
          gl_FragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  }

  setMode(mode) {
    this.mode = (mode === 'bypass' || mode === 'lite') ? mode : 'high';
    this.uniforms.uSampleCount.value = this.mode === 'lite' ? 6 : 12;
  }

  resize(w, h) {
    const pr = this.renderer.getPixelRatio();
    const rw = Math.max(1, Math.floor(w * pr));
    const rh = Math.max(1, Math.floor(h * pr));
    this.rt.setSize(rw, rh);
    this.uniforms.uResolution.value.set(rw, rh);
  }

  render(scene, camera) {
    if (this.mode === 'bypass') {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      this.lastSceneRender = {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      };
      return;
    }
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(scene, camera);
    this.lastSceneRender = {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.orthoCam);
  }
}

/* ==================== 9. 柔和 WebAudio 翻纸脆响 ==================== */
export class PaperFoley {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastPopTime = 0;
    this._fireTimer = null;
    this._fireIntensity = 0;
    this._fireActive = false;
  }

  _ctx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  // 厚卡纸折痕翻折声（Cardstock Crease Fold）
  playCreaseFold(opening = true) {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = opening ? 0.34 : 0.28;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + w * 0.045;
      b1 = 0.95 * b1 + w * 0.095;
      b2 = 0.78 * b2 + w * 0.24;
      const t = i / len;
      const env = Math.sin(Math.min(1, t * 5.2) * Math.PI * 0.5) * Math.pow(1 - t, 1.35);
      // 模拟折痕卡纸两段轻微脆折瞬态
      const snap1 = Math.exp(-Math.pow((t - 0.14) * 28, 2)) * 0.75;
      const snap2 = Math.exp(-Math.pow((t - 0.58) * 22, 2)) * 0.55;
      data[i] = (b0 + b1 + b2 * 0.8 + w * 0.18) * (env + snap1 + snap2) * 0.9;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(opening ? 480 : 960, now);
    bp.frequency.exponentialRampToValueAtTime(opening ? 1180 : 440, now + dur * 0.82);
    bp.Q.value = 1.15;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2100;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp); bp.connect(lp); lp.connect(gain); gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.03);
  }

  // 纸艺拉条滑动摩擦声（Paper Tab Slide）
  playPullTabSlide(level = 1) {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.22;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lpState = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lpState = lpState * 0.82 + w * 0.18;
      const t = i / len;
      const env = Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.sin(t * Math.PI * 10));
      data[i] = (lpState * 1.9 + w * 0.22) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const baseFreq = 820 + level * 140;
    bp.frequency.setValueAtTime(baseFreq, now);
    bp.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, now + dur * 0.75);
    bp.Q.value = 1.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp); bp.connect(gain); gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // 柔和微缩壁炉噼啪声（退出木屋自动淡出静音）
  setFireplaceCrackle(active, intensity = 0.65) {
    this._fireActive = !!active;
    this._fireIntensity = Math.max(0.2, Math.min(1.5, intensity));
    if (!this._fireActive) {
      if (this._fireTimer) {
        clearTimeout(this._fireTimer);
        this._fireTimer = null;
      }
      return;
    }
    if (this._fireTimer) return;
    const schedule = () => {
      if (!this._fireActive) {
        this._fireTimer = null;
        return;
      }
      if (this.enabled && this.ctx && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        const dur = 0.028 + Math.random() * 0.025;
        const len = Math.max(16, Math.floor(this.ctx.sampleRate * dur));
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, 3.2);
          d[i] = (Math.random() * 2 - 1) * env;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 1400 + Math.random() * 2200;
        hp.Q.value = 2.4;
        const g = this.ctx.createGain();
        g.gain.value = (0.008 + Math.random() * 0.011) * this._fireIntensity;
        src.connect(hp); hp.connect(g); g.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + dur + 0.01);
      }
      const nextMs = Math.max(180, (340 + Math.random() * 520) / this._fireIntensity);
      this._fireTimer = setTimeout(schedule, nextMs);
    };
    this._fireTimer = setTimeout(schedule, 180);
  }

  playPopUp(pitchScale = 1.0) {
    const nowMs = performance.now();
    if (nowMs - this.lastPopTime < 95) return;
    this.lastPopTime = nowMs;
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.16;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.14 * w) / 1.14;
      const t = i / len;
      const env = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * Math.pow(1 - t, 1.8);
      data[i] = (last * 2.1 + w * 0.35) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680 * pitchScale, now);
    bp.frequency.exponentialRampToValueAtTime(1150 * pitchScale, now + dur * 0.5);
    bp.Q.value = 1.4;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1520;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp); bp.connect(lp); lp.connect(gain); gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  playChime(happy = false) {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = happy ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 493.88, 587.33];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.065, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.34);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.36);
    });
  }

  // 右墙立体纸艺挂钟温暖双音报时钟鸣（E5 -> C5 泛音）
  playClockChime() {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pairs = [
      { f: 659.25, dt: 0.0, dur: 0.62 },
      { f: 523.25, dt: 0.24, dur: 0.85 },
    ];
    for (const p of pairs) {
      const t = now + p.dt;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();
      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(p.f, t);
      overtone.frequency.setValueAtTime(p.f * 2.0, t);
      og.gain.value = 0.22;
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + p.dur);
      osc.connect(g);
      overtone.connect(og);
      og.connect(g);
      g.connect(ctx.destination);
      osc.start(t); overtone.start(t);
      osc.stop(t + p.dur + 0.04); overtone.stop(t + p.dur + 0.04);
    }
  }

  // 厚卡纸物理卡槽磁吸限位“咔哒”脆响（Analog Pull-Tab Detent Click）
  playDetentClick(level = 1) {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.055;
    const len = Math.max(32, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.exp(-t * 28) * Math.sin(Math.min(1, t * 18) * Math.PI * 0.5);
      d[i] = (Math.random() * 2 - 1) * env * 1.4;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1050 + level * 220;
    bp.Q.value = 2.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp); bp.connect(gain); gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.01);
  }

  // 麻绳索道木滑轮轻柔咔嗒滚轮声（Route 1 缆车启程）
  playCablePulley() {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.16;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210 + i * 24, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.09);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.12);
    }
  }

  // 纸格风车翼呼啸破风声（Route 1 旋转风车）
  playWindmillWhoosh() {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.72;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const env = Math.sin(u * Math.PI) * (0.65 + 0.35 * Math.sin(u * Math.PI * 6));
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(760, now + 0.36);
    bp.frequency.exponentialRampToValueAtTime(280, now + dur);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp); bp.connect(g); g.connect(ctx.destination);
    src.start(now); src.stop(now + dur + 0.02);
  }

  // 山脊铜钟三段衰减空谷回声（Route 1 回声铜钟亭）
  playEchoBell() {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const echoes = [
      { dt: 0.0, amp: 0.085, dur: 1.35 },
      { dt: 0.46, amp: 0.044, dur: 1.05 },
      { dt: 0.96, amp: 0.022, dur: 0.85 },
    ];
    for (const ec of echoes) {
      const t = now + ec.dt;
      for (const [ratio, mul] of [[1.0, 1.0], [2.01, 0.36], [2.98, 0.14]]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = ratio === 1.0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(440 * ratio, t);
        g.gain.setValueAtTime(0.0006, t);
        g.gain.linearRampToValueAtTime(ec.amp * mul, t + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0005, t + ec.dur);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t); osc.stop(t + ec.dur + 0.04);
      }
    }
  }

  // 水晶冰棱柱八音盒清脆音阶（Route 2 冰窟八音盒）
  playIcicleNote(freq = 659.25) {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [ratio, mul] of [[1.0, 1.0], [2.0, 0.28], [3.01, 0.10]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = ratio === 1.0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * ratio, now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.068 * mul, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 0.78);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.82);
    }
  }

  // 地下暗河放纸灯柔和入水轻响（Route 2 放河灯）
  playWaterPlop() {
    const ctx = this._ctx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.11);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.18);
  }
}
