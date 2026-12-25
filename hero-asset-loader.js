import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/decoders/meshopt_decoder.module.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

/**
 * Phase 3: Offline Zero-CORS Hero GLB Asset Loader, AgX/PBR Material Calibrator
 * & Hot-Swap A/B Registry (`glb` <-> `procedural`).
 *
 * - Uses embedded self-contained `MeshoptDecoder` (~29 KB, zero WASM fetch, 100% file:// safe)
 * - Consumes `window.__HERO_GLB_ASSETS` in single-file mode or `./assets/models/hero/manifest.json` in HTTP mode
 * - Calibrates AI/sculpted materials for AgX HDR + CSM + Phase 2 indoor HDRI (eliminates plastic glare)
 */

function base64ToArrayBuffer(b64) {
  const clean = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64;
  const bin = atob(clean);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function configureTexture(tex, isColor, maxAniso) {
  if (!tex) return;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
}

function upgradeToPhysicalWithSheen(src, {
  sheen = 0.68,
  sheenRoughness = 0.74,
  sheenColor = 0xe8c49e,
  minRoughness = 0.84,
  maxMetalness = 0.0,
  envMap = null,
  envMapIntensity = 0.38,
}) {
  const mat = new THREE.MeshPhysicalMaterial({
    name: src.name || 'hero-physical',
    color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
    map: src.map || null,
    normalMap: src.normalMap || null,
    normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: src.roughnessMap || null,
    metalnessMap: maxMetalness > 0.01 ? (src.metalnessMap || null) : null,
    aoMap: src.aoMap || null,
    aoMapIntensity: src.aoMapIntensity ?? 0.8,
    vertexColors: !!src.vertexColors,
    emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: src.emissiveMap || null,
    emissiveIntensity: src.emissiveMap ? (src.emissiveIntensity ?? 1.0) : 0.0,
    roughness: Math.max(minRoughness, src.roughness ?? 0.88),
    metalness: Math.min(maxMetalness, src.metalness ?? 0.0),
    sheen,
    sheenRoughness,
    sheenColor: new THREE.Color(sheenColor),
    side: src.side ?? THREE.FrontSide,
    alphaTest: src.alphaTest || 0,
    alphaMap: src.alphaMap || null,
    transparent: !!src.transparent,
    opacity: src.opacity ?? 1.0,
    depthWrite: src.depthWrite ?? true,
    envMap: envMap || src.envMap || null,
    envMapIntensity,
  });
  return mat;
}

export function calibrateHeroGLB(sceneRoot, {
  preset = 'painted_wood',
  isIndoor = false,
  maxAniso = 8,
  csm = null,
  indoorEnvMap = null,
  castShadow = true,
  receiveShadow = true,
  groundOffsetY = 0.0,
  preserveLayout = false,
} = {}) {
  let triangles = 0;
  let meshCount = 0;
  const textureUuids = new Set();

  sceneRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    meshCount++;
    const geo = obj.geometry;
    if (geo.index) triangles += Math.floor(geo.index.count / 3);
    else if (geo.attributes?.position) triangles += Math.floor(geo.attributes.position.count / 3);
    // Meshopt 解码后重算精确包围盒/包围球，杜绝边缘视锥误裁导致物体突然“闪没/掉面”
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const isGlowPart = /(_glow|emissive|glass|filament|flame|bulb)/i.test(obj.name || '')
      || (Array.isArray(obj.material) ? obj.material : [obj.material]).some((m) => /(_glow|emissive|glass|filament|flame|bulb)/i.test(m?.name || ''));
    obj.castShadow = isGlowPart ? false : castShadow;
    obj.receiveShadow = isGlowPart ? false : receiveShadow;
    obj.userData = obj.userData || {};
    obj.userData.isGlowPart = isGlowPart;
    obj.userData.noBatch = true;
    obj.userData.noLightmap = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const nextMats = mats.map((src) => {
      if (!src) return src;
      configureTexture(src.map, true, maxAniso);
      configureTexture(src.emissiveMap, true, maxAniso);
      configureTexture(src.normalMap, false, maxAniso);
      configureTexture(src.roughnessMap, false, maxAniso);
      configureTexture(src.metalnessMap, false, maxAniso);
      configureTexture(src.aoMap, false, maxAniso);
      for (const t of [src.map, src.emissiveMap, src.normalMap, src.roughnessMap, src.metalnessMap, src.aoMap]) {
        if (t?.uuid) textureUuids.add(t.uuid);
      }

      if (isGlowPart) {
        if (preset === 'sleigh_hero') {
          src.fog = false;
          src.transparent = true;
          src.opacity = 0.99;
        }
        src.needsUpdate = true;
        return src;
      }

      let outMat = src;
      if (preset === 'plush') {
        if (/eye|gloss/i.test(src.name || '')) {
          // Preserve glossy jet-black glass button eyes (low roughness + clearcoat, zero matte sheen)
          outMat = new THREE.MeshPhysicalMaterial({
            name: src.name || 'hero-plush-eye',
            color: src.color ? src.color.clone() : new THREE.Color(0x0b0909),
            map: src.map || null,
            roughness: Math.max(0.08, Math.min(0.20, src.roughness ?? 0.14)),
            metalness: Math.min(0.08, src.metalness ?? 0.04),
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            reflectivity: 1.0,
            side: src.side ?? THREE.FrontSide,
            envMap: isIndoor ? indoorEnvMap : (src.envMap || null),
            envMapIntensity: isIndoor ? 0.95 : 1.1,
          });
          src.dispose?.();
        } else {
          outMat = upgradeToPhysicalWithSheen(src, {
            sheen: 0.74,
            sheenRoughness: 0.72,
            sheenColor: 0xe8bc8c,
            minRoughness: 0.86,
            maxMetalness: 0.0,
            envMap: isIndoor ? indoorEnvMap : null,
            envMapIntensity: isIndoor ? 0.34 : 0.44,
          });
          // Preserve soft knitted fleece texture without harsh plastic highlights
          if (outMat.normalScale) outMat.normalScale.set(0.82, 0.82);
          src.dispose?.();
        }
      } else if (preset === 'fur') {
        outMat = upgradeToPhysicalWithSheen(src, {
          sheen: 0.68,
          sheenRoughness: 0.76,
          sheenColor: 0xe6a86e,
          minRoughness: 0.88,
          maxMetalness: 0.0,
          envMap: indoorEnvMap,
          envMapIntensity: 0.30,
        });
        src.dispose?.();
      } else if (preset === 'furniture_fabric') {
        // Round 48: 压去沙发与单人扶手椅惨白过曝与塑料光泽，还原深暖哑光北欧粗纺羊毛与老橡木质感
        outMat = upgradeToPhysicalWithSheen(src, {
          sheen: 0.56,
          sheenRoughness: 0.80,
          sheenColor: 0xcab498,
          minRoughness: 0.88,
          maxMetalness: 0.02,
          envMap: indoorEnvMap,
          envMapIntensity: 0.16,
        });
        if (outMat.color) outMat.color.multiplyScalar(0.76);
        if (outMat.normalScale) outMat.normalScale.set(1.08, 1.08);
        src.dispose?.();
      } else if (preset === 'painted_wood') {
        // Batch 56-4B: 全屋彩绘木器/陶瓷/书册统一 R56 低饱和包浆色阶 + 增强接触 AO 立体深度
        if (outMat.roughnessMap) {
          outMat.roughness = 1.0;
          outMat.metalness = outMat.metalnessMap ? 1.0 : Math.min(0.68, outMat.metalness ?? 0.08);
          outMat.aoMapIntensity = 0.88;
        } else {
          outMat.roughness = Math.max(0.30, Math.min(0.84, outMat.roughness ?? 0.54));
          outMat.metalness = Math.min(0.68, outMat.metalness ?? 0.08);
        }
        if (isIndoor && outMat.color) outMat.color.multiplyScalar(0.90);
        if (isIndoor && indoorEnvMap) outMat.envMap = indoorEnvMap;
        outMat.envMapIntensity = 0.86;
      } else if (preset === 'antique_brass_wood') {
        // Batch 56-4B: 精准区分发光亚麻灯罩、氧化黄铜/红铜/锻铁金属件与手刮做旧老木家具，全面对齐 R56 写实质感！
        const matHint = `${obj.name || ''} ${src.name || ''}`;
        const isShade = /shade/i.test(matHint);
        const isPureMetal = !isShade && /(horn|brass|copper|gold|iron|rivet|arm|platter|metal|kettle|lens|tube|ring|trim)/i.test(matHint)
          && !/(wood|oak|walnut|cab|box|gramo|base|knob)/i.test(matHint);
        if (isShade) {
          outMat.side = THREE.DoubleSide;
          outMat.roughness = Math.max(0.76, outMat.roughness ?? 0.82);
          outMat.metalness = 0.0;
          outMat.envMapIntensity = 0.35;
        } else if (isPureMetal) {
          outMat.roughness = outMat.roughnessMap ? 0.96 : Math.max(0.24, Math.min(0.44, outMat.roughness ?? 0.34));
          outMat.metalness = outMat.metalnessMap ? 1.0 : Math.max(0.86, outMat.metalness ?? 0.90);
          if (/lamp.*brass|desk.*brass/i.test(matHint) && outMat.color) {
            outMat.color.multiplyScalar(0.64);
          }
          outMat.envMapIntensity = /lamp.*brass|desk.*brass/i.test(matHint) ? 1.05 : 1.38;
        } else {
          outMat.roughness = outMat.roughnessMap ? 1.0 : Math.max(0.62, outMat.roughness ?? 0.72);
          outMat.metalness = outMat.metalnessMap ? 1.0 : Math.min(0.14, outMat.metalness ?? 0.08);
          outMat.aoMapIntensity = 0.94;
          if (outMat.color) outMat.color.multiply(new THREE.Color(0.76, 0.66, 0.58));
          outMat.envMapIntensity = 0.34;
        }
        if (isIndoor && indoorEnvMap) outMat.envMap = indoorEnvMap;
      } else if (preset === 'wrought_iron') {
        // Batch 56-2 & 56-4B: 室外/室内锻铁统一高金属度 + 锋利冷暖高光反差（室内吊灯/壁灯/炉具/烤栗子锅同步拉升金属光影！）
        if (outMat.roughnessMap) {
          outMat.roughness = isIndoor ? 0.90 : 0.86;
          outMat.metalness = outMat.metalnessMap ? 1.0 : (isIndoor ? 0.90 : 0.92);
          outMat.aoMapIntensity = 0.86;
        } else {
          outMat.roughness = isIndoor ? Math.max(0.24, Math.min(0.48, outMat.roughness ?? 0.34)) : Math.max(0.22, Math.min(0.42, outMat.roughness ?? 0.30));
          outMat.metalness = isIndoor ? 0.90 : 0.92;
        }
        if (isIndoor && indoorEnvMap) outMat.envMap = indoorEnvMap;
        outMat.envMapIntensity = isIndoor ? 1.38 : 2.15;
      } else if (preset === 'foliage_festive') {
        outMat = upgradeToPhysicalWithSheen(src, {
          sheen: 0.45,
          sheenRoughness: 0.72,
          sheenColor: 0xd8a898,
          minRoughness: 0.52,
          maxMetalness: 0.85,
          envMap: isIndoor ? indoorEnvMap : null,
          envMapIntensity: 0.56,
        });
        outMat.side = THREE.DoubleSide;
        src.dispose?.();
      } else if (preset === 'snow_hero') {
        const isSnowAccent = /(coal|eye|button|berry|buckle|brass)/i.test(src.name || '');
        const isAlphaSprig = (src.alphaTest || 0) > 0 || /(pine|bough|foliage|sprig|holly)/i.test(src.name || '');
        if (isSnowAccent) {
          outMat = new THREE.MeshStandardMaterial({
            name: src.name || 'snow-hero-accent',
            color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
            map: src.map || null,
            normalMap: src.normalMap || null,
            normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(1, 1),
            roughnessMap: src.roughnessMap || null,
            metalnessMap: src.metalnessMap || null,
            aoMap: src.aoMap || null,
            aoMapIntensity: src.aoMapIntensity ?? 0.78,
            roughness: src.roughnessMap ? 1.0 : Math.max(0.24, Math.min(0.68, src.roughness ?? 0.38)),
            metalness: src.metalnessMap ? 1.0 : Math.min(0.88, src.metalness ?? 0.08),
            side: src.side ?? THREE.FrontSide,
            envMapIntensity: 0.72,
          });
        } else {
          outMat = upgradeToPhysicalWithSheen(src, {
            sheen: isAlphaSprig ? 0.24 : 0.38,
            sheenRoughness: 0.78,
            sheenColor: isAlphaSprig ? 0xcde4d2 : 0xdcecff,
            minRoughness: isAlphaSprig ? 0.58 : 0.72,
            maxMetalness: 0.04,
            envMap: null,
            envMapIntensity: 0.46,
          });
          if (isAlphaSprig) {
            outMat.side = THREE.DoubleSide;
            if (!outMat.alphaTest) outMat.alphaTest = 0.42;
            outMat.transparent = false;
            outMat.depthWrite = true;
          }
        }
        src.dispose?.();
      } else if (preset === 'porch_festive_hero') {
        const mn = (outMat.name || '').toLowerCase();
        const isAlphaSprig = (outMat.alphaTest || 0) > 0 || /(foliage|sprig|pine_card)/i.test(mn);
        const isMetalPart = /(iron|brass|gold|metal|runner|trim|scroll|bell|lantern)/i.test(mn) && !/(wood|snow|pine|velvet|gift|ribbon)/i.test(mn);
        if (outMat.roughnessMap) {
          outMat.roughness = isMetalPart ? 0.84 : 1.0;
          outMat.metalness = outMat.metalnessMap ? 1.0 : (isMetalPart ? 0.92 : Math.min(0.95, outMat.metalness ?? 0.08));
          outMat.aoMapIntensity = 0.78;
        } else {
          outMat.roughness = isMetalPart ? Math.max(0.20, Math.min(0.38, outMat.roughness ?? 0.28)) : Math.max(0.10, Math.min(0.94, outMat.roughness ?? 0.42));
          outMat.metalness = isMetalPart ? 0.92 : Math.min(0.95, outMat.metalness ?? 0.08);
        }
        if (isAlphaSprig) {
          outMat.side = THREE.DoubleSide;
          outMat.alphaTest = Math.max(0.42, outMat.alphaTest || 0);
          outMat.transparent = false;
          outMat.depthWrite = true;
          outMat.envMapIntensity = 0.52;
        } else {
          outMat.envMapIntensity = isMetalPart ? 2.05 : 0.92;
        }
      } else if (preset === 'timber_stone_iron') {
        const mn = (outMat.name || '').toLowerCase();
        const isAlphaSprig = (outMat.alphaTest || 0) > 0 || /(foliage|sprig|pine|garland|holly)/i.test(mn);
        const isMetalOrEnamel = /(enamel|brass|iron|metal|bell|chime|bronze|copper|hoop|cast|postbox)/i.test(mn);
        if (outMat.roughnessMap) {
          outMat.roughness = (!isIndoor && isMetalOrEnamel) ? 0.86 : 1.0;
          outMat.metalness = outMat.metalnessMap ? 1.0 : (isMetalOrEnamel ? 0.90 : Math.min(0.92, outMat.metalness ?? 0.12));
          outMat.aoMapIntensity = 0.78;
        } else {
          outMat.roughness = isMetalOrEnamel ? Math.max(0.20, Math.min(0.42, outMat.roughness ?? 0.30)) : Math.max(0.24, Math.min(0.92, outMat.roughness ?? 0.72));
          outMat.metalness = isMetalOrEnamel ? 0.90 : Math.min(0.92, outMat.metalness ?? 0.12);
        }
        if (isAlphaSprig) {
          outMat.side = THREE.DoubleSide;
          outMat.alphaTest = 0.42;
          outMat.transparent = false;
          outMat.depthWrite = true;
          outMat.envMapIntensity = 0.52;
        } else {
          if (isIndoor && indoorEnvMap) outMat.envMap = indoorEnvMap;
          outMat.envMapIntensity = isIndoor ? (isMetalOrEnamel ? 0.78 : 0.26) : (isMetalOrEnamel ? 1.95 : 0.68);
          outMat.side = THREE.FrontSide;
        }
      } else if (preset === 'gift_wrap') {
        // Cycles-baked 1K WebP PBR atlas: keep maps authoritative (matte paper 0.80-0.92 vs satin ribbon 0.28-0.34 & gold foil stars 0.85 metal)
        outMat.roughness = 1.0;
        outMat.metalness = 1.0;
        outMat.aoMapIntensity = 0.72;
        outMat.side = THREE.DoubleSide;
        if (outMat.normalScale) outMat.normalScale.set(0.92, 0.92);
        if (isIndoor && indoorEnvMap) outMat.envMap = indoorEnvMap;
        outMat.envMapIntensity = isIndoor ? 0.65 : 0.78;
      } else if (preset === 'sleigh_hero') {
        // High-altitude night sky sleigh: disable fog + warm moon/lantern self-illumination so it reads clearly in telescope
        outMat.fog = false;
        outMat.roughness = Math.max(0.35, Math.min(0.85, outMat.roughness ?? 0.58));
        outMat.metalness = Math.min(0.45, outMat.metalness ?? 0.15);
        outMat.envMapIntensity = 1.25;
        if (outMat.map) {
          outMat.emissiveMap = outMat.map;
          outMat.emissive = new THREE.Color(0xd8c8b6);
          outMat.emissiveIntensity = 0.62;
        } else {
          outMat.emissive = new THREE.Color(0x553b28);
          outMat.emissiveIntensity = 0.45;
        }
        outMat.transparent = true;
        outMat.opacity = 0.99;
        outMat.side = THREE.DoubleSide;
      }

      if (!isIndoor && preset !== 'sleigh_hero' && csm && typeof csm.setupMaterial === 'function') {
        try { csm.setupMaterial(outMat); } catch (_) {}
      }
      // Round 54: 修复 upgradeToPhysicalWithSheen / 部分 glTF 导出遗漏 vertexColors 导致 Cycles 烘焙 COLOR_0 接触 AO 失效的问题
      if (geo.attributes?.color && !isGlowPart && outMat && typeof outMat.vertexColors === 'boolean') {
        outMat.vertexColors = true;
      }
      outMat.needsUpdate = true;
      return outMat;
    });

    obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
  });

  // Strict grounding check: align Box3 min.y strictly to groundOffsetY (skip for modular keepParts kits with custom local origins)
  sceneRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(sceneRoot);
  if (!preserveLayout && !box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    sceneRoot.position.x -= center.x;
    sceneRoot.position.z -= center.z;
    sceneRoot.position.y += (groundOffsetY - box.min.y);
    sceneRoot.updateMatrixWorld(true);
  }
  const finalBox = new THREE.Box3().setFromObject(sceneRoot);
  const size = finalBox.getSize(new THREE.Vector3());

  return {
    meshCount,
    triangles,
    textureCount: textureUuids.size,
    minY: +(finalBox.min.y || 0).toFixed(4),
    sizeXYZ: [+size.x.toFixed(3), +size.y.toFixed(3), +size.z.toFixed(3)],
  };
}

export async function createHeroAssetSystem({
  renderer,
  csm = null,
  indoorEnvMap = null,
  getIndoorEnvMap = null,
  basePath = './assets/models/hero',
  onProgress = null,
  startupBudgetMs = 3500,
  deferBackgroundStart = false,
  initialQualityTier = 'high',
} = {}) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const loader = new GLTFLoader();
  if (MeshoptDecoder && MeshoptDecoder.ready) {
    await MeshoptDecoder.ready;
  }
  loader.setMeshoptDecoder(MeshoptDecoder);

  const injected = typeof window !== 'undefined' ? window.__HERO_GLB_ASSETS : null;
  let manifest = null;
  let inlineFiles = null;
  let loadSource = 'none';

  if (injected && injected.manifest) {
    manifest = injected.manifest;
    inlineFiles = injected.files || {};
    loadSource = 'inline_single_file';
  } else {
    try {
      const resp = await fetch(`${basePath}/manifest.json?v=20261225r56b1`);
      if (resp.ok) {
        manifest = await resp.json();
        loadSource = 'http_meshopt_webp';
      }
    } catch (_) {}
  }

  const slotData = {};
  const lodCache = new Map(); // `${slotId}:${lod}` -> slot record
  const lodPending = new Map(); // `${slotId}:${lod}` -> Promise<slot record>
  const registeredSlots = new Map();
  let currentMode = 'glb'; // 'glb' | 'procedural'
  let currentQualityTier = initialQualityTier === 'performance' ? 'performance' : (initialQualityTier || 'high');
  let switchCount = 0;

  function getDesiredLodForSlot(cfg) {
    if (!cfg?.lod0File || loadSource === 'inline_single_file') return 'lod1';
    return currentQualityTier === 'performance' ? 'lod1' : 'lod0';
  }

  function mountSlotRecord(slotId, rec) {
    if (!rec || !rec.loaded || !rec.root) return;
    slotData[slotId] = rec;
    const regs = registeredSlots.get(slotId);
    if (!regs || !regs.length) return;
    regs.forEach((reg, idx) => {
      if (reg.attachRoot !== false && reg.glbGroup) {
        if (reg.mountedRoot && reg.mountedRoot.parent === reg.glbGroup) {
          reg.glbGroup.remove(reg.mountedRoot);
        }
        const instanceRoot = idx === 0 ? rec.root : rec.root.clone(true);
        if (!reg.glbGroup.children.includes(instanceRoot)) {
          reg.glbGroup.add(instanceRoot);
        }
        reg.mountedRoot = instanceRoot;
        if (CINEMATIC_RESTORED_SHADOW_SLOTS.has(slotId)) {
          applySlotShadowPolicy(instanceRoot, slotId, currentQualityTier);
        }
      }
      reg.hasGlb = !!(reg.glbGroup || reg.attachRoot === false);
      if (typeof reg.onLoaded === 'function') {
        try { reg.onLoaded(reg.mountedRoot || rec.root, rec.meta, rec.lodTier); } catch (cbErr) { console.warn(`[hero-asset-loader] onLoaded '${slotId}' error:`, cbErr); }
      }
      applySlotMode(reg);
    });
  }

  const slotEntries = Object.entries(manifest?.slots || {}).filter(([, cfg]) => cfg && cfg.enabled !== false);
  const INDOOR_SLOT_IDS = new Set([
    'fireplace_cat', 'nordic_armchair', 'nutcracker', 'nordic_sofa',
    'vintage_gramophone', 'mantel_clock', 'hearth_kettle', 'vinyl_record_crate',
    'iron_chandelier', 'wall_sconce', 'brass_telescope',
    'mini_carousel', 'cookies_and_milk', 'cocoa_mug',
    'knit_stocking', 'mantel_candles', 'mantel_snowglobe',
    'jack_in_box', 'open_diary_book',
    'hearth_tools', 'hearth_bellows', 'firewood_basket',
    'hearth_chestnut_skillet', 'cat_fish_dish', 'cat_yarn_ball',
    'hearth_stone_body', 'entry_coat_rack',
    'coffee_table', 'floor_lamp', 'shearling_slippers', 'copper_kettle', 'desk_lamp',
  ]);
  // 纯室内槽位放入后台错峰懒加载（杜绝增加首屏阻塞；支持 bindSlot 热挂载与 onLoaded 回调）
  const DEFERRED_INDOOR_SLOTS = new Set([
    'fireplace_cat', 'nordic_armchair', 'nutcracker', 'nordic_sofa',
    'vintage_gramophone', 'mantel_clock', 'hearth_kettle', 'vinyl_record_crate',
    'iron_chandelier', 'wall_sconce', 'brass_telescope',
    'mini_carousel', 'cookies_and_milk', 'cocoa_mug',
    'knit_stocking', 'mantel_candles', 'mantel_snowglobe',
    'jack_in_box', 'open_diary_book',
    'hearth_tools', 'hearth_bellows', 'firewood_basket',
    'hearth_chestnut_skillet', 'cat_fish_dish', 'cat_yarn_ball',
    'hearth_stone_body', 'entry_coat_rack',
    'coffee_table', 'floor_lamp', 'shearling_slippers', 'copper_kettle', 'desk_lamp',
  ]);
  const ALWAYS_NO_SHADOW_SLOT_IDS = new Set([
    'santa_sleigh', 'iron_chandelier', 'wall_sconce', 'entry_coat_rack',
    'mini_carousel', 'cookies_and_milk', 'cocoa_mug',
    'knit_stocking', 'mantel_candles',
    'jack_in_box', 'open_diary_book',
    'hearth_tools', 'hearth_bellows', 'firewood_basket',
    'hearth_chestnut_skillet', 'cat_fish_dish', 'cat_yarn_ball',
    'shearling_slippers', 'copper_kettle', 'desk_lamp',
    'wishing_lantern', 'wishing_lantern_lotus',
    'wishing_lantern_chalet', 'wishing_lantern_dome',
  ]);
  // Round 20 为 performance/high 精简的室外英雄件阴影；Round 22 P1/P2 在电影级 (cinematic) 档满血恢复
  const CINEMATIC_RESTORED_SHADOW_SLOTS = new Set([
    'cabin_wreath', 'bridge_module_kit', 'platform_railing_kit',
    'nordic_christmas_arch', 'wishing_stand',
    'snowball_station', 'snow_campfire', 'gift_boxes_nordic_set',
    'trail_signpost', 'porch_christmas_tree', 'porch_nordic_sleigh',
    'firework_launcher', 'christmas_postbox', 'island_snowman',
    'nordic_bench', 'bridge_abutment_kit', 'cabin_path_kit',
  ]);
  function shouldSlotCastShadow(slotId, tier = currentQualityTier) {
    if (ALWAYS_NO_SHADOW_SLOT_IDS.has(slotId)) return false;
    if (CINEMATIC_RESTORED_SHADOW_SLOTS.has(slotId)) return tier === 'cinematic';
    return true;
  }
  function applySlotShadowPolicy(root, slotId, tier = currentQualityTier) {
    if (!root) return;
    const allow = shouldSlotCastShadow(slotId, tier);
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.userData?.isGlowPart) {
        obj.castShadow = false;
        return;
      }
      obj.castShadow = allow;
    });
  }

  async function loadSlotLod(slotId, cfg, requestedLod) {
    const effectiveLod = (cfg?.lod0File && loadSource !== 'inline_single_file' && requestedLod === 'lod0') ? 'lod0' : 'lod1';
    const cacheKey = `${slotId}:${effectiveLod}`;
    const cached = lodCache.get(cacheKey);
    if (cached?.loaded) return cached;
    if (lodPending.has(cacheKey)) return lodPending.get(cacheKey);

    const task = (async () => {
      const t0 = performance.now();
      try {
        let gltf = null;
        if (inlineFiles && inlineFiles[slotId]) {
          const buf = base64ToArrayBuffer(inlineFiles[slotId]);
          gltf = await loader.parseAsync(buf, '');
        } else {
          const targetFile = effectiveLod === 'lod0' ? cfg.lod0File : cfg.file;
          const url = `${basePath}/${targetFile}?v=20261225r56b1`;
          let buf = null;
          let lastErr = null;
          for (let attempt = 0; attempt < 2; attempt++) {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
            try {
              const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
              if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
              buf = await resp.arrayBuffer();
              if (timer) clearTimeout(timer);
              break;
            } catch (e) {
              if (timer) clearTimeout(timer);
              lastErr = e;
              if (attempt === 0) await new Promise((r) => setTimeout(r, 350));
            }
          }
          if (!buf) throw lastErr || new Error(`Timeout loading ${url}`);
          gltf = await loader.parseAsync(buf, '');
        }
        const root = gltf.scene || gltf.scenes?.[0];
        if (!root) throw new Error('Empty GLTF scene');

        const isIndoor = INDOOR_SLOT_IDS.has(slotId);
        const castShadow = shouldSlotCastShadow(slotId, currentQualityTier);
        const receiveShadow = slotId !== 'santa_sleigh';

        const resolvedIndoorEnv = isIndoor
          ? (typeof getIndoorEnvMap === 'function' ? (getIndoorEnvMap() || indoorEnvMap) : indoorEnvMap)
          : indoorEnvMap;

        const stats = calibrateHeroGLB(root, {
          preset: cfg.preset || 'painted_wood',
          isIndoor,
          maxAniso,
          csm,
          indoorEnvMap: resolvedIndoorEnv,
          castShadow,
          receiveShadow,
          groundOffsetY: cfg.groundOffsetY || 0.0,
          preserveLayout: !!(cfg.keepParts || cfg.preserveLayout),
        });

        const rec = {
          loaded: true,
          root,
          meta: cfg,
          stats,
          lodTier: effectiveLod,
          loadMs: +(performance.now() - t0).toFixed(1),
          error: null,
        };
        lodCache.set(cacheKey, rec);
        return rec;
      } catch (err) {
        console.warn(`[hero-asset-loader] Failed loading slot '${slotId}' (${effectiveLod}), will use procedural fallback:`, err);
        return {
          loaded: false,
          root: null,
          meta: cfg,
          stats: null,
          lodTier: effectiveLod,
          loadMs: +(performance.now() - t0).toFixed(1),
          error: String(err?.message || err),
        };
      } finally {
        lodPending.delete(cacheKey);
      }
    })();

    lodPending.set(cacheKey, task);
    return task;
  }

  async function loadSingleSlot(slotId, cfg) {
    const targetLod = getDesiredLodForSlot(cfg);
    if (slotData[slotId]?.loaded && slotData[slotId]?.lodTier === targetLod) return;
    const rec = await loadSlotLod(slotId, cfg, targetLod);
    if (rec?.loaded) {
      const latestDesired = getDesiredLodForSlot(cfg);
      if (latestDesired === rec.lodTier || !slotData[slotId]?.loaded) {
        mountSlotRecord(slotId, rec);
      }
      // If quality tier changed mid-flight, seamlessly catch up to latest desired LOD
      if (latestDesired !== rec.lodTier) {
        loadSlotLod(slotId, cfg, latestDesired).then((nextRec) => {
          if (nextRec?.loaded && getDesiredLodForSlot(cfg) === nextRec.lodTier) {
            mountSlotRecord(slotId, nextRec);
          }
        }).catch(() => {});
      }
    } else if (!slotData[slotId]?.loaded) {
      slotData[slotId] = rec;
    }
  }

  // 分批限流并发加载（后台批次间让出渲染呼吸间隙，根治进谷前 10 秒 1500ms 解码掉帧卡顿）
  async function loadBatchList(entries, concurrency = 4, progressCb = null, yieldMs = 0) {
    let done = 0;
    const total = entries.length;
    for (let i = 0; i < entries.length; i += concurrency) {
      const slice = entries.slice(i, i + concurrency);
      await Promise.all(slice.map(([id, cfg]) => loadSingleSlot(id, cfg).finally(() => {
        done++;
        if (typeof progressCb === 'function') {
          try { progressCb(done, total); } catch (_) {}
        }
      })));
      if (yieldMs > 0) {
        await new Promise((r) => {
          if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => setTimeout(r, yieldMs), { timeout: yieldMs + 120 });
          } else {
            setTimeout(r, yieldMs);
          }
        });
      } else {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }

  // HTTP 网址模式：首屏仅同步阻塞 2 件必须同步消费的轻量件（北欧路灯 330KB + 礼盒套装 403KB = 733KB）；
  // 其余全部室外热插拔件（优先拱门/路标/木桥/护栏）与 25 件纯室内 GLB 严禁在 init() 期间抢跑
  const PRIORITY_OUTDOOR_SLOTS = new Set([
    'nordic_street_lamp',
    'gift_boxes_nordic_set',
  ]);
  const HOTSWAP_OUTDOOR_FIRST = [
    'nordic_christmas_arch',
    'porch_christmas_tree',
    'porch_nordic_sleigh',
    'nordic_bench',
    'trail_signpost',
    'bridge_module_kit',
    'bridge_abutment_kit',
    'platform_railing_kit',
    'cabin_path_kit',
  ];
  const priorityEntries = loadSource === 'http_meshopt_webp'
    ? slotEntries.filter(([id]) => PRIORITY_OUTDOOR_SLOTS.has(id))
    : slotEntries;
  const bgOutdoorRaw = loadSource === 'http_meshopt_webp'
    ? slotEntries.filter(([id]) => !PRIORITY_OUTDOOR_SLOTS.has(id) && !DEFERRED_INDOOR_SLOTS.has(id))
    : [];
  const bgOutdoorEntries = [
    ...HOTSWAP_OUTDOOR_FIRST.map((id) => bgOutdoorRaw.find(([k]) => k === id)).filter(Boolean),
    ...bgOutdoorRaw.filter(([id]) => !HOTSWAP_OUTDOOR_FIRST.includes(id)),
  ];
  const deferredEntries = loadSource === 'http_meshopt_webp'
    ? slotEntries.filter(([id]) => DEFERRED_INDOOR_SLOTS.has(id))
    : [];

  const priorityPromise = loadBatchList(priorityEntries, 2, onProgress);
  if (loadSource === 'http_meshopt_webp' && startupBudgetMs > 0) {
    await Promise.race([
      priorityPromise,
      new Promise((resolve) => setTimeout(resolve, startupBudgetMs)),
    ]);
  } else {
    await priorityPromise;
  }

  let outdoorBgPromise = null;
  let indoorBgPromise = null;

  function startOutdoorBackground() {
    if (outdoorBgPromise) return outdoorBgPromise;
    if (bgOutdoorEntries.length === 0) {
      outdoorBgPromise = priorityPromise;
      return outdoorBgPromise;
    }
    outdoorBgPromise = priorityPromise.then(() => loadBatchList(bgOutdoorEntries, 2, null, 110));
    return outdoorBgPromise;
  }

  function startIndoorBackground() {
    if (indoorBgPromise) return indoorBgPromise;
    if (deferredEntries.length === 0) {
      indoorBgPromise = startOutdoorBackground();
      return indoorBgPromise;
    }
    indoorBgPromise = priorityPromise.then(() => loadBatchList(deferredEntries, 2, null, 95));
    return indoorBgPromise;
  }

  if (!deferBackgroundStart && loadSource === 'http_meshopt_webp' && (bgOutdoorEntries.length > 0 || deferredEntries.length > 0)) {
    const startLegacyBg = () => startOutdoorBackground().then(() => startIndoorBackground());
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(startLegacyBg, { timeout: 600 });
    } else {
      setTimeout(startLegacyBg, 120);
    }
  }

  function whenAllLoaded() {
    if (loadSource !== 'http_meshopt_webp') return priorityPromise;
    return Promise.all([startOutdoorBackground(), startIndoorBackground()]).then(() => {});
  }

  function bindSlot(slotId, { proceduralGroup, glbGroup, onModeChange, onLoaded, attachRoot = true } = {}) {
    // Round 48 关键修复：自动豁免全部 proceduralGroup 脱离静态合批，根治 20 处低模兜底件被焊死成永久“塑料幽灵”（如大门绿塑料甜甜圈）
    if (proceduralGroup) {
      proceduralGroup.userData = proceduralGroup.userData || {};
      proceduralGroup.userData.noBatch = true;
      proceduralGroup.userData.noLightmap = true;
    }
    if (glbGroup) {
      glbGroup.userData = glbGroup.userData || {};
      glbGroup.userData.noBatch = true;
      glbGroup.userData.noLightmap = true;
    }
    const rec = slotData[slotId];
    const hasGlb = !!(rec && rec.loaded && rec.root && (glbGroup || attachRoot === false));
    const existingList = registeredSlots.get(slotId) || [];
    const instanceIndex = existingList.length;
    let mountedRoot = null;
    if (attachRoot && hasGlb && glbGroup) {
      const instanceRoot = instanceIndex === 0 ? rec.root : rec.root.clone(true);
      if (!glbGroup.children.includes(instanceRoot)) {
        glbGroup.add(instanceRoot);
      }
      mountedRoot = instanceRoot;
      if (CINEMATIC_RESTORED_SHADOW_SLOTS.has(slotId)) {
        applySlotShadowPolicy(instanceRoot, slotId, currentQualityTier);
      }
    }
    const entry = { slotId, proceduralGroup, glbGroup, hasGlb, mountedRoot, onModeChange, onLoaded, attachRoot };
    existingList.push(entry);
    registeredSlots.set(slotId, existingList);
    if (hasGlb && typeof onLoaded === 'function') {
      try { onLoaded(mountedRoot || rec.root, rec.meta, rec.lodTier); } catch (cbErr) { console.warn(`[hero-asset-loader] onLoaded '${slotId}' error:`, cbErr); }
    }
    applySlotMode(entry);
    return {
      loaded: hasGlb,
      root: hasGlb ? (mountedRoot || rec.root) : null,
      meta: rec?.meta || null,
      stats: rec?.stats || null,
      lodTier: rec?.lodTier || null,
    };
  }

  function setQualityTier(tier) {
    currentQualityTier = tier === 'performance' ? 'performance' : (tier || 'high');
    // 动态同步室外英雄件阴影投射（cinematic 恢复完整英雄阴影，high/performance 维持 R20 轻量预算）
    for (const [slotId, rec] of Object.entries(slotData)) {
      if (rec?.loaded && rec.root && CINEMATIC_RESTORED_SHADOW_SLOTS.has(slotId)) {
        applySlotShadowPolicy(rec.root, slotId, currentQualityTier);
      }
    }
    for (const [slotId, regs] of registeredSlots.entries()) {
      if (!CINEMATIC_RESTORED_SHADOW_SLOTS.has(slotId)) continue;
      for (const reg of regs) {
        if (reg?.mountedRoot) {
          applySlotShadowPolicy(reg.mountedRoot, slotId, currentQualityTier);
        }
      }
    }
    if (loadSource === 'inline_single_file') return currentQualityTier;
    for (const [slotId, cfg] of slotEntries) {
      if (!cfg?.lod0File) continue;
      const activeRec = slotData[slotId];
      if (!activeRec?.loaded) continue; // Not yet loaded; background loader will pick up currentQualityTier
      const desiredLod = getDesiredLodForSlot(cfg);
      if (activeRec.lodTier === desiredLod) continue;
      const cached = lodCache.get(`${slotId}:${desiredLod}`);
      if (cached?.loaded) {
        mountSlotRecord(slotId, cached);
      } else {
        loadSlotLod(slotId, cfg, desiredLod).then((rec) => {
          if (rec?.loaded && getDesiredLodForSlot(cfg) === rec.lodTier) {
            mountSlotRecord(slotId, rec);
          }
        }).catch(() => {});
      }
    }
    return currentQualityTier;
  }

  function clonePart(slotId, partName) {
    const rec = slotData[slotId];
    if (!rec || !rec.loaded || !rec.root) return null;
    const found = rec.root.getObjectByName(partName);
    if (!found) return null;
    const cloned = found.clone(true);
    cloned.position.set(0, 0, 0);
    cloned.rotation.set(0, 0, 0);
    cloned.scale.set(1, 1, 1);
    return cloned;
  }

  // P0 室内外共用北欧写实圣诞礼盒套装缓存（5 款盒体 + 可选室外薄雪顶，全部共享唯一 1K WebP PBR 图集材质）
  let _nordicGiftCache = null;
  function getNordicGiftKit({ indoor = false, withSnow = false } = {}) {
    const rec = slotData.gift_boxes_nordic_set;
    if (!rec || !rec.loaded || !rec.root) return null;
    if (!_nordicGiftCache) {
      const PAIRS = [
        { key: 'burgundy_gold', boxName: 'GiftBox_01_BurgundyGold', snowName: 'GiftSnow_01', bodyHeight: 0.42 },
        { key: 'pine_twine', boxName: 'GiftBox_02_PineTwine', snowName: 'GiftSnow_02', bodyHeight: 0.29 },
        { key: 'nordic_plaid', boxName: 'GiftBox_03_NordicPlaid', snowName: 'GiftSnow_03', bodyHeight: 0.30 },
        { key: 'navy_star_round', boxName: 'GiftBox_04_NavyStarRound', snowName: 'GiftSnow_04', bodyHeight: 0.255 },
        { key: 'kraft_grosgrain', boxName: 'GiftBox_05_KraftGrosgrain', snowName: 'GiftSnow_05', bodyHeight: 0.18 },
      ];
      const findMesh = (name) => {
        const node = rec.root.getObjectByName(name);
        if (!node) return null;
        if (node.isMesh) return node;
        let hit = null;
        node.traverse((c) => { if (!hit && c.isMesh) hit = c; });
        return hit;
      };
      const normalizeGeo = (srcGeo) => {
        const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        for (const k of Object.keys(g.attributes)) {
          if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        }
        return g;
      };

      let outdoorMat = null;
      const cleanVariants = [];
      const snowVariants = [];
      const tmpBox = new THREE.Box3();
      const tmpSize = new THREE.Vector3();

      for (const p of PAIRS) {
        const bMesh = findMesh(p.boxName);
        if (!bMesh || !bMesh.geometry) continue;
        if (!outdoorMat) outdoorMat = Array.isArray(bMesh.material) ? bMesh.material[0] : bMesh.material;
        const cleanGeo = bMesh.geometry.clone();
        cleanGeo.computeBoundingBox();
        tmpBox.copy(cleanGeo.boundingBox);
        tmpBox.getSize(tmpSize);
        const minY = tmpBox.min.y;
        if (Math.abs(minY) > 1e-4) {
          cleanGeo.translate(0, -minY, 0);
          cleanGeo.computeBoundingBox();
        }
        cleanGeo.computeBoundingSphere();
        const sizeVec = tmpSize.clone();
        cleanVariants.push({
          key: p.key,
          name: p.boxName,
          geometry: cleanGeo,
          size: sizeVec,
          bodyHeight: p.bodyHeight,
        });

        // Build snow-dusted merged geometry (box + snow cap share the exact same single atlas material -> 1 draw call!)
        const sMesh = findMesh(p.snowName);
        let mergedSnowGeo = cleanGeo;
        if (sMesh && sMesh.geometry) {
          const g1 = normalizeGeo(cleanGeo);
          const g2 = normalizeGeo(sMesh.geometry);
          if (Math.abs(minY) > 1e-4) g2.translate(0, -minY, 0);
          const mGeo = mergeGeometries([g1, g2], false);
          g1.dispose();
          g2.dispose();
          if (mGeo) {
            mGeo.computeBoundingBox();
            mGeo.computeBoundingSphere();
            mergedSnowGeo = mGeo;
          }
        }
        snowVariants.push({
          key: p.key,
          name: `${p.boxName}_Snow`,
          geometry: mergedSnowGeo,
          size: sizeVec,
          bodyHeight: p.bodyHeight,
        });
      }

      // Clean indoor material sharing exact same textures + indoorEnvMap, without outdoor CSM hook
      const indoorMat = outdoorMat
        ? new THREE.MeshStandardMaterial({
            name: 'GiftBoxSet_IndoorPBR',
            color: outdoorMat.color ? outdoorMat.color.clone() : new THREE.Color(0xffffff),
            map: outdoorMat.map || null,
            normalMap: outdoorMat.normalMap || null,
            normalScale: new THREE.Vector2(0.92, 0.92),
            roughnessMap: outdoorMat.roughnessMap || null,
            metalnessMap: outdoorMat.metalnessMap || null,
            aoMap: outdoorMat.aoMap || null,
            aoMapIntensity: 0.72,
            roughness: 1.0,
            metalness: 1.0,
            envMap: indoorEnvMap || null,
            envMapIntensity: 0.68,
            side: THREE.DoubleSide,
          })
        : null;

      _nordicGiftCache = { outdoorMat, indoorMat, cleanVariants, snowVariants };
      if (!registeredSlots.has('gift_boxes_nordic_set')) {
        registeredSlots.set('gift_boxes_nordic_set', [{
          slotId: 'gift_boxes_nordic_set',
          proceduralGroup: null,
          glbGroup: null,
          hasGlb: true,
          attachRoot: false,
        }]);
      }
    }
    return {
      material: indoor ? _nordicGiftCache.indoorMat : _nordicGiftCache.outdoorMat,
      variants: withSnow ? _nordicGiftCache.snowVariants : _nordicGiftCache.cleanVariants,
    };
  }

  function hasAnyMesh(obj) {
    if (!obj) return false;
    let found = false;
    obj.traverse((c) => { if (!found && (c.isMesh || c.isInstancedMesh)) found = true; });
    return found;
  }

  function applySlotMode(entry) {
    const glbHasContent = !entry.glbGroup || hasAnyMesh(entry.glbGroup);
    const useGlb = currentMode === 'glb' && entry.hasGlb && glbHasContent;
    if (entry.proceduralGroup) entry.proceduralGroup.visible = !useGlb;
    if (entry.glbGroup) entry.glbGroup.visible = useGlb;
    if (typeof entry.onModeChange === 'function') {
      entry.onModeChange(useGlb ? 'glb' : 'procedural');
    }
  }

  function setMode(mode) {
    const next = mode === 'procedural' ? 'procedural' : 'glb';
    if (next !== currentMode) {
      currentMode = next;
      switchCount++;
      for (const regs of registeredSlots.values()) {
        for (const entry of regs) applySlotMode(entry);
      }
    }
    return currentMode;
  }

  function getTelemetry() {
    const slots = {};
    let loadedCount = 0;
    let activeGlbCount = 0;
    let totalTris = 0;
    let totalKB = 0;

    const allIds = new Set([...Object.keys(slotData), ...registeredSlots.keys()]);
    for (const id of allIds) {
      const rec = slotData[id];
      const regs = registeredSlots.get(id);
      const reg = regs && regs.length ? regs[0] : null;
      const loaded = !!(rec && rec.loaded);
      const activeKind = (currentMode === 'glb' && loaded && regs?.some((r) => r?.hasGlb)) ? 'glb' : 'procedural';
      const slotSizeKB = rec?.lodTier === 'lod0'
        ? (rec?.meta?.lod0SizeKB ?? rec?.meta?.sizeKB ?? 0)
        : (rec?.meta?.sizeKB || 0);
      if (loaded) {
        loadedCount++;
        totalTris += rec.stats?.triangles || 0;
        totalKB += slotSizeKB;
      }
      if (activeKind === 'glb') activeGlbCount++;
      slots[id] = {
        loaded,
        bound: !!reg,
        activeKind,
        lodTier: rec?.lodTier || (rec?.meta?.lod0File ? getDesiredLodForSlot(rec.meta) : 'lod1'),
        hasDualLod: !!rec?.meta?.lod0File,
        source: rec?.meta?.source || 'none',
        compression: rec?.meta?.compression || 'none',
        sizeKB: slotSizeKB,
        rawMB: rec?.meta?.rawBytes ? +(rec.meta.rawBytes / 1048576).toFixed(2) : 0,
        triangles: rec?.stats?.triangles || 0,
        meshCount: rec?.stats?.meshCount || 0,
        textureCount: rec?.stats?.textureCount || 0,
        minY: rec?.stats?.minY ?? null,
        sizeXYZ: rec?.stats?.sizeXYZ || null,
        loadMs: rec?.loadMs ?? 0,
        error: rec?.error || null,
      };
    }

    return {
      mode: currentMode,
      qualityTier: currentQualityTier,
      loadSource,
      decoder: 'MeshoptDecoder (embedded zero-CORS)',
      switchCount,
      loadedCount,
      activeGlbCount,
      totalLoadedTriangles: totalTris,
      totalLoadedKB: +totalKB.toFixed(1),
      slots,
    };
  }

  // P0 全谷复用北欧铸铁雕花冬季路灯套件缓存（供木屋路灯与雪径路灯 InstancedMesh 共享）
  let _nordicLampCache = null;
  function getNordicLampKit() {
    const rec = slotData.nordic_street_lamp;
    if (!rec || !rec.loaded || !rec.root) return null;
    if (!_nordicLampCache) {
      const findMesh = (name) => {
        const node = rec.root.getObjectByName(name);
        if (!node) return null;
        if (node.isMesh) return node;
        let hit = null;
        node.traverse((c) => { if (!hit && c.isMesh) hit = c; });
        return hit;
      };
      const bodyM = findMesh('Lamp_Post_Body');
      const glassM = findMesh('Lamp_Glass_Glow');
      const filM = findMesh('Lamp_Filament_Glow');
      if (!bodyM?.geometry) return null;
      _nordicLampCache = {
        bodyGeo: bodyM.geometry,
        bodyMat: Array.isArray(bodyM.material) ? bodyM.material[0] : bodyM.material,
        glassGeo: glassM?.geometry || null,
        filamentGeo: filM?.geometry || null,
        lanternLocalOffset: rec.meta?.lanternLocalOffset || [0.56, 2.42, 0.0],
      };
      if (!registeredSlots.has('nordic_street_lamp')) {
        registeredSlots.set('nordic_street_lamp', [{
          slotId: 'nordic_street_lamp',
          proceduralGroup: null,
          glbGroup: null,
          hasGlb: true,
          attachRoot: false,
        }]);
      }
    }
    return _nordicLampCache;
  }

  return {
    bindSlot,
    clonePart,
    getNordicGiftKit,
    getNordicLampKit,
    setMode,
    getMode: () => currentMode,
    setQualityTier,
    getQualityTier: () => currentQualityTier,
    getSlot: (id) => slotData[id] || null,
    startOutdoorBackground,
    startIndoorBackground,
    whenAllLoaded,
    getTelemetry,
  };
}
