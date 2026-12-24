import * as THREE from 'three';
import {
  createPaperMat,
  getPaperFibreTextures,
  getGlowTexture,
  makeSoftGlowHalo,
  makeGroundWarmDecal,
  registerRouteCutoutSlot,
} from './paper-world-core.js';

/**
 * 初雪山谷立体书 · 可交互剖面木屋与实体折纸机械内景（Robert Sabuda 纸艺工程风格）
 * - 100% 纯前端离线手绘水彩模切厚卡纸美学（300g 冷压棉浆纸法线+粗糙度，0 塑料反光，0 外部 CDN）
 * - 外壳双开合页前门折（116°）+ 门廊地毯前掀折片（88°）+ 屋顶前坡与山墙上掀机构（42°）
 * - 严格 5 层 Z 轴景深纸剧场（相邻层间距 >= 0.035，杜绝 Z-Fighting）：
 *   Layer 0: 镂空六格窗后方硫酸纸极光雪山背板与飘雪
 *   Layer 1: 三面盒折内墙（真实镂空六格窗背墙 / 石砌壁炉左墙 / 满墙书架右墙 + 折纸粘贴舌片 + Crease AO）
 *   Layer 2: 三层叠加纸艺壁炉（石炉框 + 可抬升纸木柴 + 3 层错相位剪纸火苗）+ 90° 十字插接纸艺圣诞树
 *   Layer 3: 复古格子布扶手椅 + 脚凳 + 圆茶几（热可可剪纸蒸汽/手记本/微缩碎纸照片树彩蛋）+ 炉前蜷睡小橘猫
 *   Layer 4: 顶部阻尼摇摆纸艺彩旗与松枝花环 + 墙角提灯 + 实体壁炉抽拉纸条 + 六格窗夜色转盘
 */

export const CABIN_DIMS = {
  W: 4.6,
  H: 2.65,
  D: 3.8,
  GABLE_H: 1.75,
};

const WINDOW_MODES = [
  { id: 'aurora', label: '极光翠幕', coolColor: 0x62e6cc, coolIntensity: 1.35, vellumEmissive: 0x389488, note: '窗外硫酸纸透进清冽的翡翠极光，与壁炉暖琥珀光映成冬夜童话。' },
  { id: 'blizzard', label: '星雪纷飞', coolColor: 0x8cc6ff, coolIntensity: 1.15, vellumEmissive: 0x456b9c, note: '细碎剪纸雪花扑在描图纸窗格上，屋里的热可可显得格外温暖。' },
  { id: 'twilight', label: '暮蓝月色', coolColor: 0xa49eff, coolIntensity: 0.95, vellumEmissive: 0x4e4b8a, note: '冰川雪峰浸在紫蓝月色里，远处隐约传来守灯人的风铃声。' },
];

const PULL_TAB_NAMES = ['微弱余烬', '温暖炉火', '热烈柴火'];

/* ==================== 1. 离屏水彩手绘工具与双通道资产覆写槽 ==================== */
const _texCache = new Map();
const _overrideSlotTargets = new Map();
const _overrideTexCache = new Map();
let _overrideFilesMap = null;
let _manifestChecked = false;
let _overrideLoader = null;

function applyOverrideToMats(slotName, fileRel, mats) {
  if (!slotName || !fileRel || !mats || !mats.length) return;
  const bindTex = (tex) => {
    for (const m of mats) {
      m.map = tex;
      m.userData = m.userData || {};
      m.userData.hasExternalOverride = true;
      m.needsUpdate = true;
    }
  };
  const cached = _overrideTexCache.get(slotName);
  if (cached) {
    bindTex(cached);
    return;
  }
  const url = fileRel.startsWith('data:') || fileRel.startsWith('./')
    ? fileRel
    : `./assets/cutouts/interior/${fileRel}`;
  if (!_overrideLoader) _overrideLoader = new THREE.TextureLoader();
  _overrideLoader.load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    _overrideTexCache.set(slotName, tex);
    const allMats = _overrideSlotTargets.get(slotName) || mats;
    for (const m of allMats) {
      m.map = tex;
      m.userData = m.userData || {};
      m.userData.hasExternalOverride = true;
      m.needsUpdate = true;
    }
  });
}

function registerOverrideSlot(slotName, mat) {
  if (!slotName || !mat) return;
  if (!_overrideSlotTargets.has(slotName)) _overrideSlotTargets.set(slotName, []);
  _overrideSlotTargets.get(slotName).push(mat);
  if (_overrideFilesMap && _overrideFilesMap[slotName]) {
    applyOverrideToMats(slotName, _overrideFilesMap[slotName], [mat]);
  }
}

export function checkInteriorAssetOverrides() {
  if (_manifestChecked || typeof window === 'undefined') return;
  _manifestChecked = true;
  const memMap = window.__PAPERCRAFT_INTERIOR_OVERRIDES;
  if (memMap && typeof memMap === 'object') {
    applyOverrideFiles(memMap);
    return;
  }
  if (window.location && window.location.protocol === 'file:') return;
  fetch('./assets/cutouts/interior/manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && data.files && Object.keys(data.files).length > 0) {
        applyOverrideFiles(data.files);
      }
    })
    .catch(() => {});
}

function applyOverrideFiles(filesMap) {
  if (!filesMap || typeof filesMap !== 'object') return;
  _overrideFilesMap = filesMap;
  for (const [slot, fileRel] of Object.entries(filesMap)) {
    const mats = _overrideSlotTargets.get(slot);
    if (mats && mats.length && fileRel) {
      applyOverrideToMats(slot, fileRel, mats);
    }
  }
}

function makeCanvasTex(key, w, h, drawFn) {
  if (_texCache.has(key)) return _texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _texCache.set(key, tex);
  return tex;
}

function paintWatercolorPaperBase(ctx, w, h, topHex, botHex, creaseAO = true) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, topHex);
  g.addColorStop(1, botHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // 细微水彩晕染云斑
  let s = (w * 37 + h * 17) | 0;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 248, 232, 0.08)' : 'rgba(72, 46, 26, 0.06)';
    ctx.beginPath();
    ctx.ellipse(rnd() * w, rnd() * h, w * (0.08 + rnd() * 0.14), h * (0.06 + rnd() * 0.12), rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (creaseAO) {
    const botGrad = ctx.createLinearGradient(0, h - 54, 0, h);
    botGrad.addColorStop(0, 'rgba(38, 22, 12, 0)');
    botGrad.addColorStop(1, 'rgba(38, 22, 12, 0.34)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h - 54, w, 54);
    const lGrad = ctx.createLinearGradient(0, 0, 38, 0);
    lGrad.addColorStop(0, 'rgba(36, 20, 10, 0.28)');
    lGrad.addColorStop(1, 'rgba(36, 20, 10, 0)');
    ctx.fillStyle = lGrad;
    ctx.fillRect(0, 0, 38, h);
    const rGrad = ctx.createLinearGradient(w - 38, 0, w, 0);
    rGrad.addColorStop(0, 'rgba(36, 20, 10, 0)');
    rGrad.addColorStop(1, 'rgba(36, 20, 10, 0.28)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(w - 38, 0, 38, h);
  }
}

/* ==================== 2. 高精 300g 水彩厚卡纸材质与模切立片工厂 ==================== */
export function createCardstockMaterial({
  map = null,
  color = 0xffffff,
  alphaTest = 0,
  side = THREE.FrontSide,
  transparent = false,
  opacity = 1.0,
  emissive = 0x000000,
  emissiveIntensity = 0.0,
  normalScale = 0.42,
  roughness = 0.90,
  bendUniform = null,
  polygonOffset = false,
  polygonOffsetFactor = 0,
  polygonOffsetUnits = 0,
  backlitStrength = 0.0,
  backlitColor = 0xffcf88,
  watercolorLeak = 0.28,
} = {}) {
  const { normalMap, roughnessMap } = getPaperFibreTextures();
  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap,
    roughness,
    metalness: 0.0,
    side,
    transparent,
    opacity,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
    ...(alphaTest > 0 ? { alphaTest } : {}),
  });
  if (emissive) {
    mat.emissive.set(emissive);
    mat.emissiveIntensity = emissiveIntensity;
  }
  const hasLeak = watercolorLeak > 0.001;
  if (bendUniform || backlitStrength > 0 || hasLeak) {
    const bUni = bendUniform || { value: 0.0 };
    const blCol = new THREE.Color(backlitColor);
    const leakUni = { value: watercolorLeak };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uPaperBend = bUni;
      shader.uniforms.uBacklitStrength = { value: backlitStrength };
      shader.uniforms.uBacklitColor = { value: blCol };
      shader.uniforms.uWatercolorLeak = leakUni;
      if (bendUniform) {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uPaperBend;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            if (abs(uPaperBend) > 0.0005) {
              float bendArc = sin(clamp(uv.y, 0.0, 1.0) * 3.14159265);
              transformed.z += bendArc * uPaperBend * 0.22;
            }`
          );
      }
      if (backlitStrength > 0 || hasLeak) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          '#include <common>\nuniform float uBacklitStrength;\nuniform vec3 uBacklitColor;\nuniform float uWatercolorLeak;'
        );
      }
      if (backlitStrength > 0) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * uBacklitColor * uBacklitStrength;`
        );
      }
      if (hasLeak) {
        // Patch A：水彩阴影渗色（暖赭 / 淡紫灰微弱环境提亮，杜绝死黑闷角，还原手绘绘本通透感）
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.06, 0.94, 0.92) * uWatercolorLeak;`
        );
      }
    };
    mat.customProgramCacheKey = () =>
      `cardstock-v4-${bendUniform ? 'bend' : 'flat'}-${backlitStrength > 0 ? 'bl' : 'no'}-${hasLeak ? 'lk' : 'nl'}-${alphaTest > 0 ? 'cut' : 'sol'}`;
  }
  return mat;
}

/**
 * 统一模切厚卡纸立片工厂：正面水彩插画 + 多层奶油白裁切厚边（含视角菲涅尔白芯高光）+ 素雅背纸 + 顶点微弯支持
 */
export function createCardstockCutout(canvasOrTex, width, height, thickness = 0.042, opts = {}) {
  const tex = canvasOrTex instanceof THREE.Texture
    ? canvasOrTex
    : (() => {
        const t = new THREE.CanvasTexture(canvasOrTex);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
      })();

  const segX = opts.segX ?? 3;
  const segY = opts.segY ?? 4;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  if (opts.anchorBottom !== false) {
    geo.translate(0, height * 0.5, 0);
  }

  const bendUniform = opts.bendUniform || { value: 0.0 };
  const alphaTest = opts.alphaTest ?? 0.36;

  const frontMat = createCardstockMaterial({
    map: tex,
    alphaTest,
    side: THREE.FrontSide,
    emissive: opts.emissive ?? 0x261a10,
    emissiveIntensity: opts.emissiveIntensity ?? 0.16,
    normalScale: opts.normalScale ?? 0.42,
    roughness: opts.roughness ?? 0.90,
    bendUniform,
    polygonOffset: opts.polygonOffset ?? false,
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
    backlitStrength: opts.backlitStrength ?? 0.0,
    backlitColor: opts.backlitColor ?? 0xffc672,
    watercolorLeak: opts.watercolorLeak ?? 0.28,
  });

  // 奶油白厚纸切边核心层（微放大 1.012 + 视角菲涅尔高光，斜视清晰呈现 1.5~2mm 白卡纸裁切边）
  const coreMat = createCardstockMaterial({
    map: tex,
    color: 0xf7f0e2,
    alphaTest,
    side: THREE.DoubleSide,
    emissive: 0x483e30,
    emissiveIntensity: 0.26,
    normalScale: 0.22,
    roughness: 0.92,
    bendUniform,
    watercolorLeak: 0.30,
  });
  coreMat.onBeforeCompile = ((prevCompile) => (shader) => {
    if (prevCompile) prevCompile(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv );
          diffuseColor.a *= sampledDiffuseColor.a;
          diffuseColor.rgb = vec3(0.965, 0.94, 0.885);
        #endif`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float coreRim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2) * 0.28;
        reflectedLight.indirectDiffuse += vec3(0.98, 0.95, 0.88) * coreRim;`
      );
  })(coreMat.onBeforeCompile);
  coreMat.customProgramCacheKey = () => `cardstock-white-core-rim-${bendUniform ? 'b' : 'f'}`;

  // 背面素雅米白/牛皮纸背衬
  const backMat = createCardstockMaterial({
    map: tex,
    color: 0xefe5d2,
    alphaTest,
    side: THREE.BackSide,
    emissive: 0x1e1812,
    emissiveIntensity: 0.12,
    normalScale: 0.45,
    roughness: 0.92,
    bendUniform,
  });
  backMat.onBeforeCompile = ((prevCompile) => (shader) => {
    if (prevCompile) prevCompile(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        diffuseColor.a *= sampledDiffuseColor.a;
        diffuseColor.rgb = mix(vec3(0.92, 0.87, 0.78), sampledDiffuseColor.rgb, 0.12);
      #endif`
    );
  })(backMat.onBeforeCompile);
  backMat.customProgramCacheKey = () => `cardstock-back-${bendUniform ? 'b' : 'f'}`;

  if (opts.slotName) {
    registerOverrideSlot(opts.slotName, frontMat);
    registerOverrideSlot(opts.slotName, coreMat);
    registerOverrideSlot(opts.slotName, backMat);
  }

  const grp = new THREE.Group();
  const front = new THREE.Mesh(geo, frontMat);
  front.position.z = thickness * 0.5;
  front.castShadow = opts.castShadow ?? true;
  front.receiveShadow = opts.receiveShadow ?? true;
  if (opts.renderOrder !== undefined) front.renderOrder = opts.renderOrder;

  const core1 = new THREE.Mesh(geo, coreMat);
  core1.position.z = thickness * 0.16;
  core1.scale.set(1.011, 1.008, 1);
  if (opts.renderOrder !== undefined) core1.renderOrder = opts.renderOrder;

  const core2 = new THREE.Mesh(geo, coreMat);
  core2.position.z = -thickness * 0.16;
  core2.scale.set(1.011, 1.008, 1);
  if (opts.renderOrder !== undefined) core2.renderOrder = opts.renderOrder;

  const back = new THREE.Mesh(geo, backMat);
  back.position.z = -thickness * 0.5;
  back.castShadow = opts.castShadow ?? true;
  back.receiveShadow = opts.receiveShadow ?? true;
  if (opts.renderOrder !== undefined) back.renderOrder = opts.renderOrder;

  grp.add(front, core1, core2, back);
  grp.userData = { width, height, thickness, bendUniform, frontMat, front };
  return grp;
}

/* ==================== 3. 室内外手绘水彩纹理绘制器 ==================== */
function drawInkStroke(ctx, x0, y0, x1, y1, color = '#3c2516', lw = 2.4) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function makeGatefoldDoorTex(side) {
  return makeCanvasTex(`gatefold-ext-${side}`, 384, 420, (ctx, w, h) => {
    paintWatercolorPaperBase(ctx, w, h, '#9e7049', '#7b5234', false);
    const rows = 9;
    const rh = h / rows;
    for (let i = 0; i < rows; i++) {
      const y0 = i * rh;
      const g = ctx.createLinearGradient(0, y0, 0, y0 + rh);
      g.addColorStop(0, '#b08057');
      g.addColorStop(0.55, '#8f633f');
      g.addColorStop(0.92, '#69452a');
      g.addColorStop(1, '#4c301c');
      ctx.fillStyle = g;
      ctx.fillRect(0, y0, w, rh);
    }
    // 外缘原木端头
    const endX = side === 'left' ? 18 : w - 18;
    for (let i = 0; i < rows; i++) {
      ctx.fillStyle = '#bc8f66';
      ctx.strokeStyle = '#4a2e1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(endX, i * rh + rh * 0.5, rh * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // 暖光窗格
    const wx = side === 'left' ? 66 : w - 196;
    const wy = 132, ww = 130, wh = 138;
    ctx.fillStyle = '#4e331f';
    ctx.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
    const wg = ctx.createRadialGradient(wx + ww * 0.5, wy + wh * 0.55, 8, wx + ww * 0.5, wy + wh * 0.5, ww * 0.72);
    wg.addColorStop(0, '#fff7cc');
    wg.addColorStop(0.58, '#f8c462');
    wg.addColorStop(1, '#d18232');
    ctx.fillStyle = wg;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = '#4f321e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy); ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.38); ctx.lineTo(wx + ww, wy + wh * 0.38);
    ctx.moveTo(wx, wy + wh * 0.72); ctx.lineTo(wx + ww, wy + wh * 0.72);
    ctx.stroke();
    ctx.fillStyle = '#f6f3ec';
    ctx.beginPath();
    ctx.ellipse(wx + ww * 0.5, wy + wh + 7, ww * 0.56, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // 中缝半扇圣诞大门 + 半边松枝花环（双门合拢即成完整大门与花环）
    const dw = 84, dh = h - 122;
    const dx = side === 'left' ? w - dw : 0;
    const dy = 122;
    ctx.fillStyle = '#482d1a';
    ctx.fillRect(dx - (side === 'left' ? 8 : 0), dy - 8, dw + 8, dh + 8);
    ctx.fillStyle = '#7c5132';
    ctx.fillRect(dx, dy, dw, dh);
    for (let px = dx + 22; px < dx + dw; px += 22) drawInkStroke(ctx, px, dy, px, dy + dh, '#51331e', 2.4);
    ctx.strokeStyle = '#2d6142';
    ctx.lineWidth = 14;
    ctx.beginPath();
    if (side === 'left') ctx.arc(w, dy + 92, 30, Math.PI * 0.5, Math.PI * 1.5);
    else ctx.arc(0, dy + 92, 30, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#d13a34';
    ctx.beginPath();
    ctx.arc(side === 'left' ? w - 6 : 6, dy + 64, 8, 0, Math.PI * 2);
    ctx.fill();

    // 屋檐松枝彩灯花环
    ctx.strokeStyle = '#2b5d3f';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(16, 62);
    ctx.quadraticCurveTo(w * 0.5, 102, w - 16, 62);
    ctx.stroke();
    for (let i = 0; i <= 7; i++) {
      const u = i / 7;
      ctx.fillStyle = i % 3 === 0 ? '#ffe794' : i % 3 === 1 ? '#ffa64a' : '#e0483e';
      ctx.beginPath();
      ctx.arc(24 + u * (w - 48), 68 + Math.sin(u * Math.PI) * 20, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // 奶油白纸边线
    ctx.strokeStyle = '#efe5d4';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  });
}

function makeGatefoldBackTex(side) {
  return makeCanvasTex(`gatefold-int-${side}`, 384, 420, (ctx, w, h) => {
    paintWatercolorPaperBase(ctx, w, h, '#e8d5b5', '#c8a87e', true);
    // 室内木护墙板与温馨挂饰（前墙展开后作为剧场两翼护板）
    ctx.fillStyle = '#9a6d48';
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    for (let x = 24; x < w; x += 36) drawInkStroke(ctx, x, h * 0.62, x, h, 'rgba(62,38,20,0.34)', 2);
    drawInkStroke(ctx, 0, h * 0.62, w, h * 0.62, '#5a3a22', 6);
    if (side === 'left') {
      // 挂衣钩与手绘红色围巾
      ctx.fillStyle = '#6c462b';
      ctx.fillRect(72, 132, 210, 18);
      ctx.fillStyle = '#c83e36';
      ctx.beginPath();
      ctx.moveTo(124, 146); ctx.quadraticCurveTo(106, 220, 128, 286);
      ctx.lineTo(154, 282); ctx.quadraticCurveTo(138, 218, 148, 146); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f6df98'; ctx.lineWidth = 3;
      for (let y = 178; y < 276; y += 26) drawInkStroke(ctx, 118, y, 148, y, '#f6df98', 3);
      // 手绘小画框
      ctx.fillStyle = '#684428'; ctx.fillRect(216, 170, 96, 112);
      ctx.fillStyle = '#2d4670'; ctx.fillRect(226, 180, 76, 92);
      ctx.fillStyle = '#8ef0d0'; ctx.beginPath(); ctx.moveTo(226, 214); ctx.quadraticCurveTo(264, 194, 302, 218); ctx.lineTo(302, 232); ctx.quadraticCurveTo(264, 210, 226, 228); ctx.fill();
      ctx.fillStyle = '#f2f5fa'; ctx.beginPath(); ctx.moveTo(226, 272); ctx.lineTo(256, 234); ctx.lineTo(280, 256); ctx.lineTo(302, 238); ctx.lineTo(302, 272); ctx.fill();
    } else {
      // 右翼：挂墙冬青小花环与《守灯人手记》贴士纸卡
      ctx.strokeStyle = '#2d6344'; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.arc(192, 148, 44, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#d13e38';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(192 + Math.cos(a) * 44, 148 + Math.sin(a) * 44, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#fbf4e3'; ctx.fillRect(92, 214, 200, 76);
      ctx.strokeStyle = '#7c5330'; ctx.lineWidth = 2.5; ctx.strokeRect(92, 214, 200, 76);
      ctx.fillStyle = '#4a2e1a'; ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('初雪守灯屋', 192, 246);
      ctx.font = '15px Georgia, serif';
      ctx.fillText('拉动纸条 · 轻点家具', 192, 274);
    }
    ctx.strokeStyle = '#f5ede0';
    ctx.lineWidth = 7;
    ctx.strokeRect(3.5, 3.5, w - 7, h - 7);
  });
}

function makeFloorAndRugTex() {
  return makeCanvasTex('cabin-floor-wood', 512, 512, (ctx, w, h) => {
    paintWatercolorPaperBase(ctx, w, h, '#b58458', '#8d603b', true);
    const rows = 12;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.fillStyle = r % 2 === 0 ? 'rgba(255, 232, 195, 0.12)' : 'rgba(54, 30, 14, 0.10)';
      ctx.fillRect(0, y, w, rh);
      drawInkStroke(ctx, 0, y, w, y, 'rgba(64, 38, 18, 0.34)', 1.8);
      const off = (r % 2) * 86;
      for (let x = off; x < w; x += 172) drawInkStroke(ctx, x, y, x, y + rh, 'rgba(64, 38, 18, 0.28)', 1.6);
    }
    ctx.strokeStyle = '#efe5d4';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  });
}

function makeEntryRugApronTex() {
  return makeCanvasTex('cabin-entry-rug', 512, 256, (ctx, w, h) => {
    paintWatercolorPaperBase(ctx, w, h, '#e8dcc8', '#d4c3a7', false);
    // 手绘水彩门廊石阶 + 编织羊毛小毯
    ctx.fillStyle = '#99928b';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.roundRect(18 + i * 80, 12, 72, 232, 12);
      ctx.fillStyle = i % 2 === 0 ? '#a8a095' : '#948d84';
      ctx.fill();
      ctx.strokeStyle = '#5e564e'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.fillStyle = '#a63632';
    ctx.fillRect(96, 36, 320, 184);
    ctx.strokeStyle = '#f2d38a'; ctx.lineWidth = 6; ctx.strokeRect(112, 52, 288, 152);
    ctx.strokeStyle = '#2c5848'; ctx.lineWidth = 4; ctx.strokeRect(128, 68, 256, 120);
    ctx.fillStyle = '#f6df9e';
    ctx.beginPath();
    ctx.moveTo(256, 86); ctx.lineTo(318, 128); ctx.lineTo(256, 170); ctx.lineTo(194, 128); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f7efe0'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
  });
}

function makePersianRugCutoutTex() {
  return makeCanvasTex('cabin-persian-rug', 512, 340, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 两侧奶油白穗须
    ctx.strokeStyle = '#f2e8d4';
    ctx.lineWidth = 4;
    for (let y = 32; y <= h - 32; y += 12) {
      drawInkStroke(ctx, 8, y, 36, y, '#efe3cc', 3.5);
      drawInkStroke(ctx, w - 36, y, w - 8, y, '#efe3cc', 3.5);
    }
    ctx.fillStyle = '#9e2e2c';
    ctx.beginPath(); ctx.roundRect(34, 20, w - 68, h - 40, 10); ctx.fill();
    ctx.strokeStyle = '#f4dfb4'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = '#d9a44b'; ctx.lineWidth = 5; ctx.strokeRect(54, 38, w - 108, h - 76);
    ctx.fillStyle = '#253d5b'; ctx.fillRect(74, 56, w - 148, h - 112);
    ctx.strokeStyle = '#e8c474'; ctx.lineWidth = 4; ctx.strokeRect(74, 56, w - 148, h - 112);
    // 中央水彩菱形纹章
    ctx.fillStyle = '#c44b3b';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 76); ctx.lineTo(w * 0.72, h * 0.5); ctx.lineTo(w * 0.5, h - 76); ctx.lineTo(w * 0.28, h * 0.5); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f6df9e'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = '#f6df9e';
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 22, 0, Math.PI * 2); ctx.fill();
  });
}

function makeInteriorWoodPlankTex(key, w, h) {
  return makeCanvasTex(key, w, h, (ctx, cw, ch) => {
    paintWatercolorPaperBase(ctx, cw, ch, '#d4aa7c', '#b48354', true);
    const rows = 8;
    const rh = ch / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * rh;
      const g = ctx.createLinearGradient(0, y, 0, y + rh);
      g.addColorStop(0, 'rgba(255, 240, 212, 0.14)');
      g.addColorStop(0.85, 'rgba(84, 50, 24, 0.08)');
      g.addColorStop(1, 'rgba(64, 36, 16, 0.30)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, cw, rh);
    }
    ctx.strokeStyle = '#f2e8d6';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, cw - 4, ch - 4);
  });
}

function makeLeftFireplaceWallTex() {
  return makeCanvasTex('cabin-int-wall-left', 512, 384, (ctx, w, h) => {
    paintWatercolorPaperBase(ctx, w, h, '#cfa276', '#a8784d', true);
    for (let y = 48; y < h; y += 48) drawInkStroke(ctx, 0, y, w, y, 'rgba(68, 40, 20, 0.28)', 2);
    // 左侧石砌壁炉背景凸起烟道与水彩护墙
    ctx.fillStyle = '#92887d';
    ctx.fillRect(156, 0, 200, h);
    const stones = ['#aca296', '#948b81', '#bdb2a4', '#857d76'];
    let k = 0;
    for (let row = 0; row < 9; row++) {
      const sy = row * 44;
      const off = (row % 2) * 24;
      for (let sx = 156 - off; sx < 356; sx += 52) {
        const bx = Math.max(160, sx + 3);
        const bw = Math.min(352, sx + 49) - bx;
        if (bw > 8) {
          ctx.fillStyle = stones[k++ % stones.length];
          ctx.beginPath(); ctx.roundRect(bx, sy + 4, bw, 36, 5); ctx.fill();
          ctx.strokeStyle = '#5d544c'; ctx.lineWidth = 1.6; ctx.stroke();
        }
      }
    }
    // 挂在炉台上的两只圣诞袜与冬青枝
    ctx.fillStyle = '#5c3920'; ctx.fillRect(142, 164, 228, 22);
    const drawStocking = (sx, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(sx, 186, 28, 46, 8);
      ctx.roundRect(sx, 218, 44, 22, 10);
      ctx.fill();
      ctx.strokeStyle = '#3f2416'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#f8f2e4'; ctx.fillRect(sx - 3, 184, 34, 13);
    };
    drawStocking(178, '#c83b36');
    drawStocking(288, '#2d6847');
    // 墙面右侧挂着的守灯人油画小框
    ctx.fillStyle = '#5a3820'; ctx.fillRect(392, 92, 86, 104);
    ctx.fillStyle = '#e7d8be'; ctx.fillRect(402, 102, 66, 84);
    ctx.fillStyle = '#3c5f8a'; ctx.fillRect(408, 108, 54, 42);
    ctx.fillStyle = '#f7f4ec'; ctx.fillRect(408, 150, 54, 30);
    ctx.strokeStyle = '#f2e8d6'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  });
}

function makeRightBookshelfWallTex() {
  return makeCanvasTex('cabin-int-wall-right', 512, 384, (ctx, w, h) => {
    paintWatercolorPaperBase(ctx, w, h, '#d2a67a', '#ae7e52', true);
    for (let y = 48; y < h; y += 48) drawInkStroke(ctx, 0, y, w, y, 'rgba(68, 40, 20, 0.26)', 2);
    // 满墙手绘木质书架
    const bx = 56, by = 44, bw = 270, bh = 310;
    ctx.fillStyle = '#6c4529'; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#472c18'; ctx.fillRect(bx + 14, by + 14, bw - 28, bh - 28);
    const bookPalette = ['#c63e36', '#2e6549', '#385c8a', '#d49a3a', '#8c4b6e', '#d97642', '#e4d5b6'];
    let bi = 0;
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = by + 18 + shelf * 72;
      ctx.fillStyle = '#7e5232'; ctx.fillRect(bx + 10, sy + 58, bw - 20, 12);
      let cx = bx + 20;
      while (cx < bx + bw - 34) {
        const tw = 14 + ((bi * 7) % 14);
        const th = 38 + ((bi * 11) % 17);
        ctx.fillStyle = bookPalette[bi++ % bookPalette.length];
        ctx.fillRect(cx, sy + 58 - th, tw, th);
        ctx.strokeStyle = '#331e10'; ctx.lineWidth = 1.4; ctx.strokeRect(cx, sy + 58 - th, tw, th);
        ctx.fillStyle = 'rgba(255, 232, 168, 0.65)';
        ctx.fillRect(cx + 2, sy + 58 - th + 8, tw - 4, 3);
        cx += tw + 3;
      }
    }
    // 书架旁手绘雪山挂画与挂钟
    ctx.fillStyle = '#5e3c22'; ctx.fillRect(356, 72, 118, 92);
    ctx.fillStyle = '#243c64'; ctx.fillRect(366, 82, 98, 72);
    ctx.fillStyle = '#70e2c2';
    ctx.beginPath(); ctx.moveTo(366, 112); ctx.quadraticCurveTo(415, 90, 464, 116); ctx.lineTo(464, 126); ctx.quadraticCurveTo(415, 102, 366, 122); ctx.fill();
    ctx.fillStyle = '#f5f4ee';
    ctx.beginPath(); ctx.moveTo(366, 154); ctx.lineTo(398, 120); ctx.lineTo(426, 138); ctx.lineTo(450, 114); ctx.lineTo(464, 154); ctx.fill();
    // 复古圆挂钟
    ctx.fillStyle = '#623d22'; ctx.beginPath(); ctx.arc(414, 224, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbf3e0'; ctx.beginPath(); ctx.arc(414, 224, 26, 0, Math.PI * 2); ctx.fill();
    drawInkStroke(ctx, 414, 224, 414, 206, '#3b2414', 2.8);
    drawInkStroke(ctx, 414, 224, 428, 228, '#3b2414', 2.2);
    ctx.strokeStyle = '#f2e8d6'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  });
}

function makeWindowBackdropTex(modeId) {
  return makeCanvasTex(`cabin-win-bg-${modeId}`, 384, 320, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (modeId === 'aurora') {
      g.addColorStop(0, '#122848');
      g.addColorStop(0.55, '#1f5a76');
      g.addColorStop(1, '#9ac6e2');
    } else if (modeId === 'blizzard') {
      g.addColorStop(0, '#22385c');
      g.addColorStop(0.55, '#4c73a4');
      g.addColorStop(1, '#c8dcf2');
    } else {
      g.addColorStop(0, '#1e1f4a');
      g.addColorStop(0.55, '#464586');
      g.addColorStop(1, '#9e98cf');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 极光水彩彩带 / 月亮
    if (modeId === 'aurora') {
      const ag = ctx.createLinearGradient(0, 28, w, 132);
      ag.addColorStop(0, 'rgba(90, 245, 198, 0.08)');
      ag.addColorStop(0.38, 'rgba(108, 255, 212, 0.78)');
      ag.addColorStop(0.72, 'rgba(128, 196, 255, 0.65)');
      ag.addColorStop(1, 'rgba(170, 130, 255, 0.12)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(0, 92);
      ctx.bezierCurveTo(96, 24, 240, 128, w, 58);
      ctx.lineTo(w, 120);
      ctx.bezierCurveTo(240, 178, 96, 84, 0, 138);
      ctx.closePath();
      ctx.fill();
    } else if (modeId === 'twilight') {
      ctx.fillStyle = '#fff5d2';
      ctx.beginPath(); ctx.arc(w * 0.72, 74, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 245, 210, 0.22)';
      ctx.beginPath(); ctx.arc(w * 0.72, 74, 48, 0, Math.PI * 2); ctx.fill();
    }
    // 星点
    ctx.fillStyle = 'rgba(255, 252, 240, 0.85)';
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 73) % (w - 16)) + 8;
      const sy = ((i * 47) % 140) + 12;
      ctx.beginPath(); ctx.arc(sx, sy, (i % 3 === 0 ? 2.2 : 1.3), 0, Math.PI * 2); ctx.fill();
    }
    // 纸艺剪影雪山（克制高光留白，杜绝窗洞冲白过曝）
    ctx.fillStyle = '#3d5a84';
    ctx.beginPath();
    ctx.moveTo(0, h); ctx.lineTo(0, 212); ctx.lineTo(78, 146); ctx.lineTo(154, 196);
    ctx.lineTo(246, 126); ctx.lineTo(324, 188); ctx.lineTo(w, 152); ctx.lineTo(w, h); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cad9ea';
    ctx.beginPath();
    ctx.moveTo(0, h); ctx.lineTo(0, 232); ctx.lineTo(94, 184); ctx.lineTo(176, 224);
    ctx.lineTo(268, 172); ctx.lineTo(w, 212); ctx.lineTo(w, h); ctx.closePath();
    ctx.fill();
  });
}

function makeFireplaceArchCutoutTex() {
  return makeCanvasTex('cabin-cutout-fireplace', 384, 384, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 奶油白模切外轮廓 + 手绘石砌壁炉外框（中央炉膛镂空！）
    ctx.save();
    ctx.fillStyle = '#f6efe0';
    ctx.beginPath();
    ctx.roundRect(24, 30, w - 48, h - 34, 14);
    ctx.fill();
    // 挖空拱形炉膛
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(106, h);
    ctx.lineTo(106, 208);
    ctx.arc(w * 0.5, 208, w * 0.5 - 106, Math.PI, 0, false);
    ctx.lineTo(w - 106, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 在保留区绘制手绘水彩石块与木壁炉台
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(32, 38, w - 64, h - 42, 10);
    ctx.moveTo(100, h);
    ctx.lineTo(100, 208);
    ctx.arc(w * 0.5, 208, w * 0.5 - 100, Math.PI, 0, false);
    ctx.lineTo(w - 100, h);
    ctx.closePath();
    ctx.clip('evenodd');

    ctx.fillStyle = '#8b8075';
    ctx.fillRect(32, 38, w - 64, h - 42);
    const stones = ['#ada192', '#95897d', '#c0b4a4', '#82776e', '#b5a695'];
    let idx = 0;
    for (let r = 0; r < 8; r++) {
      const y = 76 + r * 40;
      const off = (r % 2) * 24;
      for (let x = 24 - off; x < w - 24; x += 56) {
        ctx.fillStyle = stones[idx++ % stones.length];
        ctx.beginPath(); ctx.roundRect(x + 3, y + 3, 50, 34, 6); ctx.fill();
        ctx.strokeStyle = '#534942'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    ctx.restore();

    // 顶部胡桃木壁炉台与小蜡烛/松枝装饰
    ctx.fillStyle = '#6b4326';
    ctx.beginPath(); ctx.roundRect(18, 42, w - 36, 36, 8); ctx.fill();
    ctx.strokeStyle = '#3b2212'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#2d6342'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(42, 76); ctx.quadraticCurveTo(w * 0.5, 102, w - 42, 76); ctx.stroke();
    // 拱门内缘手绘砖石框线
    ctx.strokeStyle = '#47392e'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(104, h); ctx.lineTo(104, 208);
    ctx.arc(w * 0.5, 208, w * 0.5 - 104, Math.PI, 0, false);
    ctx.lineTo(w - 104, h);
    ctx.stroke();
  });
}

function makeFirewoodCutoutTex() {
  return makeCanvasTex('cabin-cutout-logs', 256, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const drawLog = (x, y, rw, rh, rot, col) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = '#f6efe0';
      ctx.beginPath(); ctx.roundRect(-rw * 0.5 - 5, -rh * 0.5 - 5, rw + 10, rh + 10, 12); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.roundRect(-rw * 0.5, -rh * 0.5, rw, rh, 10); ctx.fill();
      ctx.strokeStyle = '#3a2112'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = '#c89c6c';
      ctx.beginPath(); ctx.ellipse(rw * 0.44, 0, 10, rh * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawLog(128, 122, 164, 34, -0.06, '#6e4527');
    drawLog(116, 94, 146, 30, 0.16, '#845432');
    drawLog(144, 92, 142, 28, -0.18, '#5a361e');
  });
}

function makeFlameLayerCutoutTex(tier) {
  return makeCanvasTex(`cabin-cutout-flame-${tier}`, 220, 260, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cols = tier === 0
      ? ['#e84a27', '#ff8c2c']
      : tier === 1
      ? ['#ff7e24', '#ffc247']
      : ['#ffb836', '#fff2a6'];
    const sc = tier === 0 ? 1.0 : tier === 1 ? 0.82 : 0.62;
    const drawFlame = (pad, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h - 10);
      ctx.bezierCurveTo(w * 0.12 - pad, h - 22, w * (0.18 - sc * 0.04) - pad, h * 0.44, w * 0.5, h * (1 - sc * 0.88) - pad);
      ctx.bezierCurveTo(w * (0.82 + sc * 0.04) + pad, h * 0.44, w * 0.88 + pad, h - 22, w * 0.5, h - 10);
      ctx.closePath();
      ctx.fill();
    };
    drawFlame(7, '#fbf3e2'); // 细腻奶油白模切纸边
    const g = ctx.createLinearGradient(0, h, 0, h * 0.12);
    g.addColorStop(0, cols[0]);
    g.addColorStop(1, cols[1]);
    drawFlame(0, g);
    ctx.strokeStyle = '#9c3214';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  });
}

function makePaperTreeCutoutTex(lit = false) {
  return makeCanvasTex(`cabin-cutout-tree-${lit ? 'lit' : 'dim'}`, 320, 420, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const traceTree = (pad) => {
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 26 - pad);
      ctx.lineTo(w * 0.68 + pad, 132);
      ctx.lineTo(w * 0.60 + pad, 126);
      ctx.lineTo(w * 0.78 + pad, 224);
      ctx.lineTo(w * 0.68 + pad, 218);
      ctx.lineTo(w * 0.88 + pad, 336);
      ctx.lineTo(w * 0.58 + pad, 336);
      ctx.lineTo(w * 0.58 + pad, 396 + pad);
      ctx.lineTo(w * 0.42 - pad, 396 + pad);
      ctx.lineTo(w * 0.42 - pad, 336);
      ctx.lineTo(w * 0.12 - pad, 336);
      ctx.lineTo(w * 0.32 - pad, 218);
      ctx.lineTo(w * 0.22 - pad, 224);
      ctx.lineTo(w * 0.40 - pad, 126);
      ctx.lineTo(w * 0.32 - pad, 132);
      ctx.closePath();
    };
    ctx.fillStyle = '#f7f0e2';
    traceTree(8);
    ctx.fill();

    // 树干
    ctx.fillStyle = '#754b2c';
    ctx.fillRect(w * 0.42, 332, w * 0.16, 64);
    ctx.strokeStyle = '#3e2514'; ctx.lineWidth = 2.5; ctx.strokeRect(w * 0.42, 332, w * 0.16, 64);

    // 三层松针水彩绿
    const tg = ctx.createLinearGradient(0, 34, 0, 340);
    tg.addColorStop(0, '#44825c');
    tg.addColorStop(0.55, '#2d6344');
    tg.addColorStop(1, '#1f4933');
    ctx.fillStyle = tg;
    traceTree(0);
    ctx.fill();
    ctx.strokeStyle = '#1b3a29'; ctx.lineWidth = 3; ctx.stroke();

    // 红色波浪彩带
    ctx.strokeStyle = '#d14038'; ctx.lineWidth = 6;
    for (const [y, span] of [[118, 48], [198, 78], [288, 108]]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - span, y);
      ctx.quadraticCurveTo(w * 0.5, y + 22, w * 0.5 + span, y);
      ctx.stroke();
    }
    // 烫金彩球与星灯
    const orbs = [
      [160, 96], [134, 152], [186, 162], [116, 228], [164, 242], [206, 222],
      [96, 304], [148, 312], [196, 300], [228, 314],
    ];
    orbs.forEach(([ox, oy], i) => {
      if (lit) {
        const hg = ctx.createRadialGradient(ox, oy, 2, ox, oy, 18);
        hg.addColorStop(0, 'rgba(255, 244, 180, 0.95)');
        hg.addColorStop(1, 'rgba(255, 200, 90, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(ox, oy, 18, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = i % 2 === 0 ? '#f6d268' : '#e04c42';
      ctx.beginPath(); ctx.arc(ox, oy, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5c3b18'; ctx.lineWidth = 1.6; ctx.stroke();
    });
    // 树顶烫金五角星
    ctx.fillStyle = lit ? '#fff5b8' : '#e6be5a';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 22 : 9.5;
      const a = -Math.PI * 0.5 + (i / 10) * Math.PI * 2;
      const px = w * 0.5 + Math.cos(a) * r;
      const py = 28 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7d561c'; ctx.lineWidth = 2; ctx.stroke();
  });
}

function makeArmchairCutoutTex() {
  return makeCanvasTex('cabin-cutout-armchair', 320, 320, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 奶油白模切外廓
    ctx.fillStyle = '#f7f0e2';
    ctx.beginPath();
    ctx.roundRect(42, 34, w - 84, 212, 34);
    ctx.roundRect(22, 136, w - 44, 118, 24);
    ctx.fillRect(54, 246, 26, 60);
    ctx.fillRect(w - 80, 246, 26, 60);
    ctx.fill();

    // 木质椅腿
    ctx.fillStyle = '#613c22';
    ctx.fillRect(60, 244, 18, 56);
    ctx.fillRect(w - 78, 244, 18, 56);

    // 复古苏格兰格子布靠背与坐垫
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(50, 42, w - 100, 198, 28);
    ctx.roundRect(30, 142, w - 60, 106, 20);
    ctx.clip();
    ctx.fillStyle = '#a43632';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(38, 84, 62, 0.52)';
    for (let x = 20; x < w; x += 38) ctx.fillRect(x, 0, 14, h);
    for (let y = 20; y < h; y += 38) ctx.fillRect(0, y, w, 14);
    ctx.strokeStyle = 'rgba(246, 218, 142, 0.72)';
    ctx.lineWidth = 2.2;
    for (let x = 39; x < w; x += 38) drawInkStroke(ctx, x, 0, x, h, 'rgba(246,218,142,0.72)', 2.2);
    for (let y = 39; y < h; y += 38) drawInkStroke(ctx, 0, y, w, y, 'rgba(246,218,142,0.72)', 2.2);
    ctx.restore();

    // 坐垫、扶手与手绘墨线轮廓
    ctx.strokeStyle = '#3f2216'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.roundRect(50, 42, w - 100, 198, 28); ctx.stroke();
    ctx.fillStyle = '#b9443d';
    ctx.beginPath(); ctx.roundRect(66, 174, w - 132, 54, 14); ctx.fill(); ctx.stroke();
    // 奶油羊毛小抱枕
    ctx.fillStyle = '#f6ead2';
    ctx.beginPath(); ctx.roundRect(116, 118, 86, 62, 16); ctx.fill(); ctx.stroke();
  });
}

function makeFootstoolCutoutTex() {
  return makeCanvasTex('cabin-cutout-footstool', 200, 130, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f7f0e2';
    ctx.beginPath(); ctx.roundRect(18, 22, w - 36, 56, 18); ctx.fill();
    ctx.fillRect(36, 72, 22, 46); ctx.fillRect(w - 58, 72, 22, 46);
    ctx.fillStyle = '#623d22';
    ctx.fillRect(42, 70, 14, 42); ctx.fillRect(w - 56, 70, 14, 42);
    ctx.fillStyle = '#a43632';
    ctx.beginPath(); ctx.roundRect(24, 28, w - 48, 44, 14); ctx.fill();
    ctx.strokeStyle = '#f4d98c'; ctx.lineWidth = 3;
    drawInkStroke(ctx, 28, 50, w - 28, 50, '#f4d98c', 3);
    ctx.strokeStyle = '#3e2216'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.roundRect(24, 28, w - 48, 44, 14); ctx.stroke();
  });
}

function makeTeaTableCutoutTex() {
  return makeCanvasTex('cabin-cutout-table', 340, 290, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 奶油白模切廓形（含圆茶几 + 热可可杯 + 手记本 + 微缩碎纸照片树纸艺轮廓彩蛋）
    ctx.fillStyle = '#f7f0e2';
    ctx.beginPath();
    ctx.roundRect(22, 134, w - 44, 42, 14);
    ctx.fillRect(62, 170, 26, 112);
    ctx.fillRect(w - 88, 170, 26, 112);
    ctx.fillRect(156, 170, 28, 108);
    // 桌面物品模切外廓
    ctx.roundRect(46, 92, 56, 52, 12);   // 可可杯
    ctx.roundRect(114, 114, 96, 30, 8);  // 翻开的手记本
    ctx.arc(258, 86, 46, 0, Math.PI * 2); // 微缩碎纸照片树树冠
    ctx.fillRect(236, 122, 44, 24);
    ctx.fill();

    // 1) 微缩「碎纸照片树手办」纸艺彩蛋（与主场景 Module B 梦幻联动！）
    ctx.fillStyle = '#5a3820'; ctx.fillRect(242, 126, 32, 14); // 胡桃木底座
    ctx.fillStyle = '#e2ba62'; ctx.fillRect(248, 131, 20, 4);  // 迷你黄铜碎纸槽
    ctx.fillStyle = '#472a18'; ctx.fillRect(255, 92, 6, 36);   // 树干
    const leafCols = ['#ff6b6b', '#ffaa3b', '#ffe066', '#4ecdc4', '#5c8dff', '#ff8fb1'];
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt(i / 26) * 34;
      ctx.fillStyle = leafCols[i % leafCols.length];
      ctx.save();
      ctx.translate(258 + Math.cos(a) * r, 82 + Math.sin(a) * r * 0.88);
      ctx.rotate(a);
      ctx.fillRect(-5, -4, 10, 8);
      ctx.restore();
    }

    // 2) 两只陶瓷热可可杯（呼应批注：两杯可可，一杯冒着气，一杯凉了）
    ctx.fillStyle = '#c84238';
    ctx.beginPath(); ctx.roundRect(42, 102, 34, 34, 7); ctx.fill();
    ctx.strokeStyle = '#3d2214'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(76, 118, 7, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    ctx.fillStyle = '#f9f4ea'; ctx.fillRect(46, 114, 26, 7);
    // 第二只稍小的已凉可可杯（浅青灰釉 + 杯沿小勺，无热气）
    ctx.fillStyle = '#8b99ab';
    ctx.beginPath(); ctx.roundRect(84, 110, 26, 26, 6); ctx.fill();
    ctx.strokeStyle = '#3d2214'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.strokeStyle = '#c89b48'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(98, 112); ctx.lineTo(106, 98); ctx.stroke();

    // 3) 翻开的《守灯人手记》迷你书本
    ctx.fillStyle = '#7c4c26'; ctx.fillRect(118, 126, 88, 14);
    ctx.fillStyle = '#fbf5e4';
    ctx.beginPath(); ctx.moveTo(122, 126); ctx.quadraticCurveTo(144, 112, 162, 126);
    ctx.quadraticCurveTo(180, 112, 202, 126); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 2; ctx.stroke();

    // 4) 圆木茶几主体
    ctx.fillStyle = '#6c4527';
    ctx.fillRect(68, 168, 16, 108);
    ctx.fillRect(w - 84, 168, 16, 108);
    ctx.fillRect(162, 168, 16, 102);
    ctx.fillStyle = '#9c6c44';
    ctx.beginPath(); ctx.roundRect(28, 140, w - 56, 30, 10); ctx.fill();
    ctx.strokeStyle = '#3e2414'; ctx.lineWidth = 3; ctx.stroke();
    // 白色蕾丝桌布边
    ctx.fillStyle = '#f8f2e4';
    ctx.beginPath();
    ctx.moveTo(64, 168);
    for (let x = 64; x <= w - 64; x += 22) ctx.quadraticCurveTo(x + 11, 184, x + 22, 168);
    ctx.closePath(); ctx.fill();
  });
}

function makeOrangeCatCutoutTex() {
  return makeCanvasTex('cabin-cutout-cat', 240, 170, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 奶油白模切廓形
    ctx.fillStyle = '#f7f0e2';
    ctx.beginPath();
    ctx.ellipse(116, 112, 74, 44, 0, 0, Math.PI * 2);
    ctx.arc(78, 86, 36, 0, Math.PI * 2);
    ctx.fill();
    // 猫耳模切
    ctx.beginPath(); ctx.moveTo(50, 74); ctx.lineTo(54, 38); ctx.lineTo(76, 62); ctx.fill();
    ctx.beginPath(); ctx.moveTo(82, 60); ctx.lineTo(100, 38); ctx.lineTo(106, 72); ctx.fill();

    // 暖橘水彩猫身 + 虎斑条纹
    const cg = ctx.createRadialGradient(108, 104, 10, 116, 112, 72);
    cg.addColorStop(0, '#f6b25e');
    cg.addColorStop(1, '#d97a32');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(116, 112, 66, 37, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a2812'; ctx.lineWidth = 2.6; ctx.stroke();

    // 猫头与两只三角耳
    ctx.fillStyle = '#f2a44c';
    ctx.beginPath(); ctx.moveTo(56, 74); ctx.lineTo(58, 46); ctx.lineTo(74, 64); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(82, 64); ctx.lineTo(96, 46); ctx.lineTo(100, 74); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(78, 86, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 虎斑纹 & 甜美眯眯睡眼 & 粉鼻腮红
    ctx.strokeStyle = '#9c4c18'; ctx.lineWidth = 3.2;
    for (const bx of [118, 136, 152]) {
      ctx.beginPath(); ctx.moveTo(bx, 78); ctx.quadraticCurveTo(bx + 6, 98, bx - 2, 114); ctx.stroke();
    }
    ctx.strokeStyle = '#3b2010'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(67, 88, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(89, 88, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.fillStyle = '#e8788a';
    ctx.beginPath(); ctx.arc(78, 94, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 132, 148, 0.45)';
    ctx.beginPath(); ctx.arc(60, 96, 6, 0, Math.PI * 2); ctx.arc(96, 96, 6, 0, Math.PI * 2); ctx.fill();
  });
}

function makeCatTailCutoutTex() {
  return makeCanvasTex('cabin-cutout-cat-tail', 120, 120, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#f7f0e2'; ctx.lineWidth = 24; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(18, 102); ctx.quadraticCurveTo(86, 90, 92, 26); ctx.stroke();
    ctx.strokeStyle = '#e6903e'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(18, 102); ctx.quadraticCurveTo(86, 90, 92, 26); ctx.stroke();
    ctx.strokeStyle = '#9e4c18'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(58, 80); ctx.lineTo(66, 92); ctx.moveTo(78, 56); ctx.lineTo(90, 62); ctx.stroke();
  });
}

function makeBuntingGarlandCutoutTex() {
  return makeCanvasTex('cabin-cutout-bunting', 512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 顶部松枝与三角形复古纸艺彩旗
    ctx.strokeStyle = '#f7f0e2'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(14, 24); ctx.quadraticCurveTo(w * 0.5, 62, w - 14, 24); ctx.stroke();
    ctx.strokeStyle = '#2c6142'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(14, 24); ctx.quadraticCurveTo(w * 0.5, 62, w - 14, 24); ctx.stroke();
    const flagCols = ['#cc3d36', '#e6b852', '#35664b', '#416998', '#d97642'];
    for (let i = 0; i < 9; i++) {
      const u = (i + 0.5) / 9;
      const fx = 28 + u * (w - 56);
      const fy = 26 + Math.sin(u * Math.PI) * 20;
      ctx.fillStyle = '#f7f0e2';
      ctx.beginPath(); ctx.moveTo(fx - 22, fy - 2); ctx.lineTo(fx + 22, fy - 2); ctx.lineTo(fx, fy + 56); ctx.closePath(); ctx.fill();
      ctx.fillStyle = flagCols[i % flagCols.length];
      ctx.beginPath(); ctx.moveTo(fx - 17, fy + 2); ctx.lineTo(fx + 17, fy + 2); ctx.lineTo(fx, fy + 48); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3f2616'; ctx.lineWidth = 2; ctx.stroke();
    }
  });
}

function makeHangingLanternCutoutTex() {
  return makeCanvasTex('cabin-cutout-lantern', 160, 220, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f7f0e2';
    ctx.beginPath(); ctx.roundRect(30, 56, 100, 128, 18); ctx.fill();
    ctx.fillRect(74, 6, 12, 56);
    ctx.strokeStyle = '#4c3422'; ctx.lineWidth = 5;
    drawInkStroke(ctx, 80, 10, 80, 62, '#4c3422', 5);
    ctx.fillStyle = '#4c3422';
    ctx.beginPath(); ctx.moveTo(34, 72); ctx.lineTo(80, 48); ctx.lineTo(126, 72); ctx.closePath(); ctx.fill();
    const lg = ctx.createRadialGradient(80, 118, 6, 80, 118, 44);
    lg.addColorStop(0, '#fff7cc'); lg.addColorStop(0.65, '#ffc968'); lg.addColorStop(1, '#db8432');
    ctx.fillStyle = lg;
    ctx.fillRect(42, 72, 76, 92);
    ctx.strokeStyle = '#4c3422'; ctx.lineWidth = 5; ctx.strokeRect(42, 72, 76, 92);
    drawInkStroke(ctx, 80, 72, 80, 164, '#4c3422', 3.5);
    ctx.fillStyle = '#4c3422'; ctx.fillRect(36, 164, 88, 14);
  });
}

function makePullTabTex() {
  return makeCanvasTex('cabin-pull-tab', 256, 112, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f7efe0';
    ctx.beginPath(); ctx.roundRect(6, 12, w - 12, h - 24, 24); ctx.fill();
    ctx.strokeStyle = '#8d5b30'; ctx.lineWidth = 4; ctx.stroke();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = 'rgba(148, 92, 44, 0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(16, 22, w - 32, h - 44, 16); ctx.stroke();
    ctx.setLineDash([]);
    // 手绘红箭头 + 压印字样
    ctx.fillStyle = '#c83e36';
    ctx.beginPath();
    ctx.moveTo(32, h * 0.5); ctx.lineTo(62, 34); ctx.lineTo(62, 47); ctx.lineTo(92, 47);
    ctx.lineTo(92, 65); ctx.lineTo(62, 65); ctx.lineTo(62, 78); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#472a16';
    ctx.font = 'bold 26px "Songti SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('拉·添柴', 168, 65);
  });
}

function makeVolvelleWheelTex() {
  return makeCanvasTex('cabin-volvelle-wheel', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5, cy = h * 0.5;
    // 花边纸艺转盘外轮廓
    ctx.fillStyle = '#f6edd9';
    ctx.beginPath();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const r = i % 2 === 0 ? 120 : 108;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#926736'; ctx.lineWidth = 4; ctx.stroke();
    // 三扇区天色图标
    const sectors = ['#389a8c', '#4c73a4', '#4e4b8a'];
    sectors.forEach((col, i) => {
      const a0 = i * (Math.PI * 2 / 3);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 92, a0, a0 + Math.PI * 2 / 3); ctx.closePath(); ctx.fill();
    });
    // 中央黄铜按钉
    ctx.fillStyle = '#e5bd64';
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6c4918'; ctx.lineWidth = 3; ctx.stroke();
  });
}

function makeSteamWispTex() {
  return makeCanvasTex('cabin-steam-wisp', 96, 144, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.88)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h - 14);
    ctx.bezierCurveTo(w * 0.2, h * 0.72, w * 0.82, h * 0.48, w * 0.46, 18);
    ctx.stroke();
  });
}

function makeSnowRoofCardTex() {
  return makeCanvasTex('cabin-cutaway-roof', 512, 512, (ctx, w, h) => {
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
    ctx.strokeStyle = '#c5ccdc'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, w - 6, h - 6);
  });
}

function makeStoneChimneyCardTex() {
  return makeCanvasTex('cabin-cutaway-chimney', 256, 256, (ctx, w, h) => {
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
  });
}

function makeExteriorSideWallTex() {
  return makeCanvasTex('cabin-ext-side', 512, 384, (ctx, w, h) => {
    paintWatercolorPaperBase(ctx, w, h, '#9e7049', '#774f32', false);
    const rows = 9, rh = h / rows;
    for (let i = 0; i < rows; i++) {
      const y0 = i * rh;
      const g = ctx.createLinearGradient(0, y0, 0, y0 + rh);
      g.addColorStop(0, '#ab7d54'); g.addColorStop(0.55, '#8c613e'); g.addColorStop(1, '#50341e');
      ctx.fillStyle = g; ctx.fillRect(0, y0, w, rh);
    }
    for (const wx of [105, 298]) {
      ctx.fillStyle = '#523622'; ctx.fillRect(wx - 10, 108, 128, 148);
      const wg = ctx.createRadialGradient(wx + 54, 184, 8, wx + 54, 182, 78);
      wg.addColorStop(0, '#fff5c8'); wg.addColorStop(0.6, '#f8c566'); wg.addColorStop(1, '#d48636');
      ctx.fillStyle = wg; ctx.fillRect(wx, 118, 108, 128);
      ctx.strokeStyle = '#533521'; ctx.lineWidth = 6;
      drawInkStroke(ctx, wx + 54, 118, wx + 54, 246, '#533521', 6);
      drawInkStroke(ctx, wx, 164, wx + 108, 164, '#533521', 6);
      drawInkStroke(ctx, wx, 206, wx + 108, 206, '#533521', 6);
    }
    ctx.strokeStyle = '#d9ccb8'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  });
}

// ── Patch A/B 新增程序化水彩贴图（窗格冷光地板投射斑 / 水彩接触阴影 / 立体挂钟与摆锤 / 圣诞袜与隐藏礼物）──
function makeWindowFloorDecalTex() {
  return makeCanvasTex('cabin-window-floor-decal', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const padX = 24, padY = 20;
    const gw = w - padX * 2, gh = h - padY * 2;
    const cols = 3, rows = 2;
    const cw = (gw - 22) / cols, ch = (gh - 18) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = padX + c * (cw + 11);
        const y = padY + r * (ch + 18);
        const g = ctx.createRadialGradient(x + cw * 0.5, y + ch * 0.5, 4, x + cw * 0.5, y + ch * 0.5, cw * 0.9);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
        g.addColorStop(0.7, 'rgba(230, 245, 255, 0.55)');
        g.addColorStop(1, 'rgba(200, 230, 255, 0.0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 8); ctx.fill();
      }
    }
  });
}

function makeContactShadowDecalTex() {
  return makeCanvasTex('cabin-contact-shadow', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.48);
    g.addColorStop(0, 'rgba(54, 30, 16, 0.56)');
    g.addColorStop(0.55, 'rgba(66, 38, 22, 0.28)');
    g.addColorStop(1, 'rgba(66, 38, 22, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeWallClockCutoutTex() {
  return makeCanvasTex('cabin-cutout-clock', 220, 260, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5, cy = 104;
    ctx.fillStyle = '#f7f0e2';
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.roundRect(cx - 46, cy + 48, 92, 92, 16);
    ctx.fill();
    ctx.fillStyle = '#6c4324';
    ctx.beginPath(); ctx.roundRect(cx - 38, cy + 46, 76, 86, 12); ctx.fill();
    ctx.strokeStyle = '#3b2212'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#472a16';
    ctx.beginPath(); ctx.roundRect(cx - 24, cy + 58, 48, 62, 8); ctx.fill();
    ctx.fillStyle = '#7c4c28';
    ctx.beginPath(); ctx.arc(cx, cy, 72, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3b2212'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = '#fbf3e0';
    ctx.beginPath(); ctx.arc(cx, cy, 56, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b98b4a'; ctx.lineWidth = 2.5; ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.strokeStyle = '#4c301a';
      ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 43, cy + Math.sin(a) * 43);
      ctx.lineTo(cx + Math.cos(a) * 51, cy + Math.sin(a) * 51);
      ctx.stroke();
    }
    // 指针（精确 11:47 剧情定格时刻 + 细黄铜秒针）
    const hrA = ((11 + 47 / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    const mnA = (47 / 60) * Math.PI * 2 - Math.PI / 2;
    drawInkStroke(ctx, cx, cy, cx + Math.cos(hrA) * 28, cy + Math.sin(hrA) * 28, '#362012', 4.2);
    drawInkStroke(ctx, cx, cy, cx + Math.cos(mnA) * 42, cy + Math.sin(mnA) * 42, '#8c2c24', 3.0);
    drawInkStroke(ctx, cx, cy, cx, cy - 44, '#c89838', 1.4);
    ctx.fillStyle = '#d9a443';
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
  });
}

function makeClockPendulumTex() {
  return makeCanvasTex('cabin-cutout-pendulum', 80, 140, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    ctx.fillStyle = '#f7f0e2';
    ctx.fillRect(cx - 7, 4, 14, 92);
    ctx.beginPath(); ctx.arc(cx, 108, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b98838';
    ctx.fillRect(cx - 3.5, 6, 7, 88);
    const g = ctx.createRadialGradient(cx - 5, 102, 3, cx, 108, 22);
    g.addColorStop(0, '#fff2b0'); g.addColorStop(0.65, '#e2b14c'); g.addColorStop(1, '#9c6c22');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, 108, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c3c14'; ctx.lineWidth = 2.4; ctx.stroke();
  });
}

function makeStockingCutoutTex(variant) {
  return makeCanvasTex(`cabin-cutout-stocking-${variant}`, 160, 210, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const isUnfinished = variant === 'unfinished';
    const mainCol = variant === 'red' ? '#c83b36' : '#2e6b48';
    const trimCol = variant === 'red' ? '#f6d884' : '#d64c42';
    ctx.fillStyle = '#f7f0e2';
    ctx.beginPath();
    ctx.roundRect(38, 20, 74, isUnfinished ? 104 : 118, 18);
    if (!isUnfinished) ctx.roundRect(38, 108, 106, 62, 26);
    ctx.fill();
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.roundRect(46, 30, 58, isUnfinished ? 90 : 104, 14);
    if (!isUnfinished) ctx.roundRect(46, 116, 90, 46, 22);
    ctx.fill();
    ctx.strokeStyle = '#3b2112'; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.fillStyle = trimCol;
    ctx.fillRect(48, 86, 54, 14);
    // 奶油绒毛袜口
    ctx.fillStyle = '#fbf5e8';
    ctx.beginPath(); ctx.roundRect(38, 22, 74, 28, 12); ctx.fill();
    ctx.strokeStyle = '#6c4a2e'; ctx.lineWidth = 2.4; ctx.stroke();
    if (isUnfinished) {
      // 未织完截断口：交叉竹织针 + 垂落毛线球
      ctx.strokeStyle = '#c89e5a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(20, 136); ctx.lineTo(136, 108); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(24, 108); ctx.lineTo(132, 138); ctx.stroke();
      ctx.strokeStyle = '#c83b36'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(76, 122); ctx.quadraticCurveTo(92, 152, 74, 174); ctx.stroke();
      ctx.fillStyle = '#c83b36';
      ctx.beginPath(); ctx.arc(74, 182, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3b2112'; ctx.lineWidth = 2; ctx.stroke();
    }
  });
}

function makeMiniGiftCutoutTex(kind) {
  return makeCanvasTex(`cabin-cutout-gift-${kind}`, 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5, cy = h * 0.5;
    if (kind === 'candy') {
      // 模切红白拐杖糖
      ctx.strokeStyle = '#f7f0e2'; ctx.lineWidth = 30; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx + 12, h - 18); ctx.lineTo(cx + 12, 48); ctx.arc(cx - 8, 48, 20, 0, Math.PI, true); ctx.stroke();
      ctx.strokeStyle = '#fdf8ef'; ctx.lineWidth = 18;
      ctx.beginPath(); ctx.moveTo(cx + 12, h - 18); ctx.lineTo(cx + 12, 48); ctx.arc(cx - 8, 48, 20, 0, Math.PI, true); ctx.stroke();
      ctx.strokeStyle = '#d13a34'; ctx.lineWidth = 18; ctx.setLineDash([12, 12]);
      ctx.beginPath(); ctx.moveTo(cx + 12, h - 18); ctx.lineTo(cx + 12, 48); ctx.arc(cx - 8, 48, 20, 0, Math.PI, true); ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // 烫金小星星
      const traceStar = (rOut, rIn) => {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? rOut : rIn;
          const a = -Math.PI * 0.5 + (i / 10) * Math.PI * 2;
          const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };
      ctx.fillStyle = '#f7f0e2'; traceStar(52, 24); ctx.fill();
      ctx.fillStyle = '#f6cc56'; traceStar(44, 19); ctx.fill();
      ctx.strokeStyle = '#7c5218'; ctx.lineWidth = 3; ctx.stroke();
    }
  });
}

/* ==================== 4. 构造双层剖面木屋与 5 层可动纸艺内景 ==================== */
function easeOutBack(x) {
  const t = Math.max(0, Math.min(1, x));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function smoothWindow(t, start, end) {
  return Math.max(0, Math.min(1, (t - start) / Math.max(0.001, end - start)));
}

export function createInteractiveCutawayCabin(scale = 1.12, { lowSpec = false } = {}) {
  checkInteriorAssetOverrides();
  const root = new THREE.Group();
  root.name = 'interactive-cutaway-cabin';
  const { W, H, D, GABLE_H } = CABIN_DIMS;

  const interactiveMeshes = [];
  const hoverTargets = new Map();
  const actionLabels = new Map();
  const registerInteract = (obj, actionId, label) => {
    actionLabels.set(actionId, label);
    if (!hoverTargets.has(actionId)) {
      hoverTargets.set(actionId, {
        obj,
        baseScale: obj.scale.clone(),
        hoverAmt: 0,
        mats: [],
      });
    }
    const entry = hoverTargets.get(actionId);
    obj.traverse((c) => {
      if (c.isMesh) {
        c.userData.cabinInteract = actionId;
        c.userData.cabinInteractLabel = label;
        interactiveMeshes.push(c);
        const m = c.material;
        if (m && m.emissive && !entry.mats.some((x) => x.mat === m)) {
          entry.mats.push({ mat: m, baseEmissive: m.emissiveIntensity ?? 0 });
        }
      }
    });
  };

  // ── A. 外壳基础静态结构（背墙外板、左右外墙、后半屋顶、烟囱与门廊底板）──
  const sideExtMat = createPaperMat({ map: makeExteriorSideWallTex(), normalScale: 0.38, emissive: 0x262018, emissiveIntensity: 0.22 });
  const roofMat = createPaperMat({ map: makeSnowRoofCardTex(), normalScale: 0.42, emissive: 0x242630, emissiveIntensity: 0.16 });
  const roofUnderMat = createPaperMat({ color: 0x6b4a30 });
  const stoneMat = createPaperMat({ map: makeStoneChimneyCardTex(), normalScale: 0.5 });
  const woodTrimMat = createPaperMat({ color: 0x6b472b });

  // 底座地板外托（y = 0..0.06）
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.06, D + 0.04), woodTrimMat);
  basePlate.position.set(0, 0.03, 0);
  basePlate.receiveShadow = true;
  root.add(basePlate);

  // 左右与后外墙（仅朝外表面，内部中空让 5 层内景完全独立）
  const extBack = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sideExtMat);
  extBack.position.set(0, H * 0.5, -D * 0.5 - 0.02);
  extBack.rotation.y = Math.PI;
  extBack.castShadow = true;
  root.add(extBack);

  const extLeft = new THREE.Mesh(new THREE.PlaneGeometry(D, H), sideExtMat);
  extLeft.position.set(-W * 0.5 - 0.02, H * 0.5, 0);
  extLeft.rotation.y = -Math.PI * 0.5;
  extLeft.castShadow = true;
  root.add(extLeft);

  const extRight = new THREE.Mesh(new THREE.PlaneGeometry(D, H), sideExtMat);
  extRight.position.set(W * 0.5 + 0.02, H * 0.5, 0);
  extRight.rotation.y = Math.PI * 0.5;
  extRight.castShadow = true;
  root.add(extRight);

  // 后半山墙（固定）
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W * 0.5, 0);
  gableShape.lineTo(W * 0.5, 0);
  gableShape.lineTo(0, GABLE_H);
  gableShape.closePath();
  const rearGableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D * 0.42, bevelEnabled: false });
  rearGableGeo.translate(0, 0, -D * 0.5);
  const rearGable = new THREE.Mesh(rearGableGeo, createPaperMat({ color: 0x8b6242 }));
  rearGable.position.y = H;
  rearGable.castShadow = true;
  root.add(rearGable);

  // 后半固定屋顶坡面
  const slopeLen = Math.hypot(W * 0.5 + 0.48, GABLE_H + 0.25);
  const slopeAng = Math.atan2(GABLE_H, W * 0.5);
  const rearRoofD = D * 0.46 + 0.48;
  const frontRoofD = D * 0.54 + 0.50;
  const rearRoofGeo = new THREE.BoxGeometry(slopeLen, 0.16, rearRoofD);

  const rearRoofL = new THREE.Mesh(rearRoofGeo, [roofMat, roofMat, roofMat, roofUnderMat, roofMat, roofMat]);
  rearRoofL.position.set(-(W * 0.25 + 0.12), H + GABLE_H * 0.52, -D * 0.5 - 0.48 + rearRoofD * 0.5);
  rearRoofL.rotation.z = slopeAng;
  rearRoofL.castShadow = true;
  rearRoofL.receiveShadow = true;

  const rearRoofR = new THREE.Mesh(rearRoofGeo, [roofMat, roofMat, roofMat, roofUnderMat, roofMat, roofMat]);
  rearRoofR.position.set(W * 0.25 + 0.12, H + GABLE_H * 0.52, -D * 0.5 - 0.48 + rearRoofD * 0.5);
  rearRoofR.rotation.z = -slopeAng;
  rearRoofR.castShadow = true;
  rearRoofR.receiveShadow = true;
  root.add(rearRoofL, rearRoofR);

  // ── B. 外壳剖面开启机构 1：屋顶前坡 + 阁楼山墙上掀机构（Hinged Roof Lift, 42°）──
  const roofHingeZ = -D * 0.5 - 0.48 + rearRoofD; // ≈ -0.18
  const roofHingeY = H + GABLE_H + 0.06;
  const roofLiftPivot = new THREE.Group();
  roofLiftPivot.name = 'cabin-roof-lift-pivot';
  roofLiftPivot.position.set(0, roofHingeY, roofHingeZ);
  root.add(roofLiftPivot);

  const frontRoofGeo = new THREE.BoxGeometry(slopeLen, 0.16, frontRoofD);
  const frontRoofL = new THREE.Mesh(frontRoofGeo, [roofMat, roofMat, roofMat, roofUnderMat, roofMat, roofMat]);
  frontRoofL.position.set(-(W * 0.25 + 0.12), H + GABLE_H * 0.52 - roofHingeY, frontRoofD * 0.5);
  frontRoofL.rotation.z = slopeAng;
  frontRoofL.castShadow = true;

  const frontRoofR = new THREE.Mesh(frontRoofGeo, [roofMat, roofMat, roofMat, roofUnderMat, roofMat, roofMat]);
  frontRoofR.position.set(W * 0.25 + 0.12, H + GABLE_H * 0.52 - roofHingeY, frontRoofD * 0.5);
  frontRoofR.rotation.z = -slopeAng;
  frontRoofR.castShadow = true;

  // 前三角阁楼山墙板（随前屋顶同步上掀）
  const frontGableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.09, bevelEnabled: false });
  const frontGable = new THREE.Mesh(frontGableGeo, createPaperMat({ color: 0x8b6242, side: THREE.DoubleSide }));
  frontGable.position.set(0, H - roofHingeY, D * 0.5 - 0.09 - roofHingeZ);
  const atticFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.78, 0.08), createPaperMat({ color: 0x4f321e }));
  atticFrame.position.set(0, H + 0.68 - roofHingeY, D * 0.5 - 0.01 - roofHingeZ);
  const atticGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.62, 0.1),
    createPaperMat({ color: 0xffe8a8, emissive: 0xffb348, emissiveIntensity: 0.9 })
  );
  atticGlow.position.set(0, H + 0.68 - roofHingeY, D * 0.5 - roofHingeZ);
  roofLiftPivot.add(frontRoofL, frontRoofR, frontGable, atticFrame, atticGlow);

  // ── C. 外壳剖面开启机构 2：前立面双开合页门折（Gatefold Front Facade, 116°）──
  const halfW = W * 0.5;
  const doorThick = 0.06;

  const buildGatefoldWing = (side) => {
    const pivot = new THREE.Group();
    pivot.name = `cabin-gatefold-${side}`;
    const isLeft = side === 'left';
    // 枢轴严格对齐左右侧立面外缘折痕线，杜绝绕中心旋转穿模
    pivot.position.set(isLeft ? -halfW : halfW, 0.04, D * 0.5);
    const extMat = createPaperMat({ map: makeGatefoldDoorTex(side), normalScale: 0.38, emissive: 0x262018, emissiveIntensity: 0.22 });
    const intMat = createCardstockMaterial({ map: makeGatefoldBackTex(side), normalScale: 0.42, roughness: 0.90 });
    const edgeMat = createPaperMat({ color: 0xf4ecdc });
    const wingGeo = new THREE.BoxGeometry(halfW, H - 0.02, doorThick);
    // 局部偏移使折痕落在 x = 0
    wingGeo.translate(isLeft ? halfW * 0.5 : -halfW * 0.5, (H - 0.02) * 0.5, 0);
    const wingMesh = new THREE.Mesh(wingGeo, [edgeMat, edgeMat, edgeMat, edgeMat, extMat, intMat]);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    pivot.add(wingMesh);
    return { pivot, mesh: wingMesh };
  };

  const gateLeft = buildGatefoldWing('left');
  const gateRight = buildGatefoldWing('right');
  root.add(gateLeft.pivot, gateRight.pivot);

  // 门廊台阶底板 + 前掀地毯延伸折片（打开时沿门槛折痕铺展在门廊上）
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.20, 1.24), createPaperMat({ color: 0x946a47 }));
  porchDeck.position.set(0, 0.10, D * 0.5 + 0.62);
  porchDeck.castShadow = true;
  porchDeck.receiveShadow = true;
  root.add(porchDeck);

  const apronPivot = new THREE.Group();
  apronPivot.position.set(0, 0.215, D * 0.5 + 0.03);
  const apronMat = createCardstockMaterial({ map: makeEntryRugApronTex(), side: THREE.DoubleSide, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const apronGeo = new THREE.PlaneGeometry(W - 0.36, 1.12);
  apronGeo.translate(0, 0.56, 0);
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.receiveShadow = true;
  apronPivot.add(apronMesh);
  root.add(apronPivot);

  // 外部柔和光晕与烟囱（保持原版外部视觉 100% 完整）
  const halos = [];
  const winHaloL = makeSoftGlowHalo(1.8, 0xffcc72, 0.45);
  winHaloL.position.set(-1.35, 1.35, D * 0.5 + 0.18);
  const winHaloR = makeSoftGlowHalo(1.8, 0xffcc72, 0.45);
  winHaloR.position.set(1.35, 1.35, D * 0.5 + 0.18);
  const porchHalo = makeSoftGlowHalo(1.4, 0xffd788, 0.52);
  porchHalo.position.set(-0.78, 1.98, D * 0.5 + 0.35);
  const atticHalo = makeSoftGlowHalo(1.3, 0xffd27a, 0.38);
  atticHalo.position.set(0, H + 0.68, D * 0.5 + 0.22);
  const groundWarm = makeGroundWarmDecal(5.4, 0xffc66e, 0.22);
  groundWarm.position.set(0, 0.03, D * 0.5 + 1.45);
  root.add(winHaloL, winHaloR, porchHalo, atticHalo, groundWarm);
  halos.push(winHaloL, winHaloR, porchHalo, atticHalo);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.55, 0.68), stoneMat);
  chimney.position.set(-1.18, H + GABLE_H * 0.85, -0.58);
  chimney.castShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.82), createPaperMat({ color: 0xf8f6f0 }));
  chimneyCap.position.set(-1.18, H + GABLE_H * 0.85 + 0.82, -0.58);
  root.add(chimney, chimneyCap);

  const puffs = [];
  const puffMat = createPaperMat({ color: 0xfdfaf4, emissive: 0x5c6278, emissiveIntensity: 0.48, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.26 + i * 0.04, 10), puffMat);
    p.position.set(-1.18, H + GABLE_H + 1.05 + i * 0.42, -0.58);
    root.add(p);
    puffs.push(p);
  }

  // ── D. 内部 5 层景深纸剧场（Strict Z-Depth Strata，相邻层间隔 >= 0.035）──
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'cabin-cutaway-interior';
  root.add(interiorGroup);

  // 地板（y = 0.065）
  const floorMat = createCardstockMaterial({ map: makeFloorAndRugTex(), roughness: 0.90 });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.14, D - 0.14), floorMat);
  floorMesh.rotation.x = -Math.PI * 0.5;
  floorMesh.position.set(0, 0.068, 0);
  floorMesh.receiveShadow = true;
  interiorGroup.add(floorMesh);

  // 暖绒波斯地毯压纹贴片（Layer 3 底层，y = 0.095，与地板间距 0.027 + polygonOffset）
  const persianRugMat = createCardstockMaterial({
    map: makePersianRugCutoutTex(),
    alphaTest: 0.2,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const persianRug = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 1.72), persianRugMat);
  persianRug.rotation.x = -Math.PI * 0.5;
  persianRug.position.set(-0.22, 0.095, 0.16);
  persianRug.receiveShadow = true;
  persianRug.renderOrder = 2;
  interiorGroup.add(persianRug);

  // Patch A：后墙六格窗下方斜向冷光地板投射斑（随 WINDOW_MODES 与 openT 实时联动）
  const windowFloorDecalTex = makeWindowFloorDecalTex();
  const windowFloorDecalMat = new THREE.MeshBasicMaterial({
    map: windowFloorDecalTex,
    color: WINDOW_MODES[0].coolColor,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const windowFloorDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.25), windowFloorDecalMat);
  windowFloorDecal.rotation.x = -Math.PI * 0.5;
  windowFloorDecal.position.set(0.06, 0.104, -0.78);
  windowFloorDecal.renderOrder = 3;
  interiorGroup.add(windowFloorDecal);

  // Patch A：纸片家具底部水彩暖棕接触阴影贴片（彻底消除微距斜视悬浮感）
  const contactShadowTex = makeContactShadowDecalTex();
  const contactShadowDecals = [];
  const addContactShadow = (x, z, w, d, stagger = 0.10, y = 0.102) => {
    const mat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI * 0.5;
    m.position.set(x, y, z);
    m.renderOrder = 3;
    interiorGroup.add(m);
    contactShadowDecals.push({ mesh: m, mat, stagger });
    return m;
  };
  addContactShadow(-1.32, -1.24, 1.62, 0.72, 0.06, 0.082); // 壁炉底影
  addContactShadow(1.24, -1.12, 1.24, 1.12, 0.08, 0.082);  // 十字插接圣诞树底影
  addContactShadow(-1.04, -0.14, 1.12, 0.72, 0.10, 0.102); // 扶手椅底影
  addContactShadow(-0.56, 0.22, 0.64, 0.44, 0.115, 0.102); // 脚凳底影
  addContactShadow(0.38, -0.04, 1.22, 0.70, 0.11, 0.102);  // 圆茶几底影
  addContactShadow(-0.22, 0.62, 0.84, 0.48, 0.13, 0.102);  // 小橘猫底影

  // === LAYER 1: 三面盒折内墙（Parallel Box-Fold Shell，沿底部折痕 82° -> 90° 竖立）===
  const backWallPivot = new THREE.Group();
  backWallPivot.position.set(0, 0.068, -1.78);
  interiorGroup.add(backWallPivot);

  const plankMat = createCardstockMaterial({ map: makeInteriorWoodPlankTex('back-wall-plank', 512, 384), roughness: 0.90 });
  const wallH = H - 0.08;
  const wallW = W - 0.16;
  // 真实镂空六格窗洞：窗口区 x ∈ [-0.68, 0.68], y ∈ [0.88, 2.02]
  const winW = 1.36, winH = 1.14, winY0 = 0.88;
  const sideStripW = (wallW - winW) * 0.5;
  const addBackPanel = (pw, ph, px, py) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), plankMat);
    m.position.set(px, py, 0);
    m.receiveShadow = true;
    backWallPivot.add(m);
  };
  addBackPanel(wallW, winY0, 0, winY0 * 0.5);                                // 窗下墙板
  addBackPanel(wallW, wallH - (winY0 + winH), 0, winY0 + winH + (wallH - winY0 - winH) * 0.5); // 窗上墙板
  addBackPanel(sideStripW, winH, -(winW + sideStripW) * 0.5, winY0 + winH * 0.5); // 窗左墙板
  addBackPanel(sideStripW, winH, (winW + sideStripW) * 0.5, winY0 + winH * 0.5);  // 窗右墙板

  // 实体凸起木质六格窗框与窗棂（Extruded Mullions）
  const mullionMat = createCardstockMaterial({ color: 0x5c3a22, roughness: 0.88 });
  const winFrameGrp = new THREE.Group();
  winFrameGrp.position.set(0, winY0 + winH * 0.5, 0.025);
  const addBar = (bw, bh, bd, bx, by) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mullionMat);
    bar.position.set(bx, by, 0);
    bar.castShadow = true;
    winFrameGrp.add(bar);
  };
  addBar(winW + 0.12, 0.08, 0.06, 0, winH * 0.5);
  addBar(winW + 0.12, 0.09, 0.09, 0, -winH * 0.5); // 窗台
  addBar(0.08, winH + 0.08, 0.06, -winW * 0.5, 0);
  addBar(0.08, winH + 0.08, 0.06, winW * 0.5, 0);
  addBar(0.045, winH, 0.04, -winW * 0.165, 0); // 竖棂 1
  addBar(0.045, winH, 0.04, winW * 0.165, 0);  // 竖棂 2
  addBar(winW, 0.045, 0.04, 0, 0.02);          // 横棂
  backWallPivot.add(winFrameGrp);

  // 角落可见折纸粘贴舌片（Paper Glue Tabs）
  const glueTabMat = createCardstockMaterial({ color: 0xeadec8, roughness: 0.94, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const tabGeo = new THREE.PlaneGeometry(0.18, 0.42);
    const tab = new THREE.Mesh(tabGeo, glueTabMat);
    tab.position.set(sx * (wallW * 0.5 - 0.08), 0.32, 0.025);
    tab.rotation.y = sx * -0.42;
    backWallPivot.add(tab);
  }

  // 顶部裸露木梁（Layered Relief）
  const beam = new THREE.Mesh(new THREE.BoxGeometry(wallW, 0.14, 0.12), mullionMat);
  beam.position.set(0, wallH - 0.07, 0.06);
  backWallPivot.add(beam);

  // === LAYER 0: 窗外远景背板（Patch A：改为不受室内点光源二次照亮的自发光水彩画板，根治窗洞冲白过曝）===
  const winBackdropTextures = WINDOW_MODES.map((m) => makeWindowBackdropTex(m.id));
  const winBackdropMat = new THREE.MeshBasicMaterial({
    map: winBackdropTextures[0],
    color: 0xdce6f0,
  });
  const winBackdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(winW + 0.14, winH + 0.14), winBackdropMat);
  winBackdropMesh.position.set(0, winY0 + winH * 0.5, -0.09);
  winBackdropMesh.renderOrder = 1;
  backWallPivot.add(winBackdropMesh);

  // 半透明硫酸纸/描图纸（Patch A：收敛透明度与自发光，透出清晰极光/雪山轮廓）
  const vellumMat = new THREE.MeshStandardMaterial({
    color: 0xd2e8f8,
    emissive: 0x389488,
    emissiveIntensity: 0.10,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const vellumMesh = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), vellumMat);
  vellumMesh.position.set(0, winY0 + winH * 0.5, -0.035);
  vellumMesh.renderOrder = 2;
  backWallPivot.add(vellumMesh);
  registerInteract(vellumMesh, 'window-volvelle', '转动六格窗夜色转盘');

  // 窗外慢速飘落的纸剪雪花（在硫酸纸与远景背板之间的夹层 zLocal = -0.062）
  const winSnowCount = 24;
  const winSnowPos = new Float32Array(winSnowCount * 3);
  const winSnowSpd = new Float32Array(winSnowCount);
  for (let i = 0; i < winSnowCount; i++) {
    winSnowPos[i * 3] = (Math.random() - 0.5) * (winW - 0.12);
    winSnowPos[i * 3 + 1] = winY0 + Math.random() * winH;
    winSnowPos[i * 3 + 2] = -0.062;
    winSnowSpd[i] = 0.18 + Math.random() * 0.25;
  }
  const winSnowGeo = new THREE.BufferGeometry();
  winSnowGeo.setAttribute('position', new THREE.BufferAttribute(winSnowPos, 3));
  const winSnowPoints = new THREE.Points(
    winSnowGeo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.85, depthWrite: false })
  );
  winSnowPoints.renderOrder = 2;
  backWallPivot.add(winSnowPoints);

  // 六格窗夜色转盘（Window Volvelle Wheel，露出于窗右侧边缘供点击旋转）
  const volvelleWheel = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 24),
    createCardstockMaterial({ map: makeVolvelleWheelTex(), alphaTest: 0.3, roughness: 0.90 })
  );
  volvelleWheel.position.set(winW * 0.5 + 0.18, winY0 + winH * 0.5, 0.045);
  volvelleWheel.renderOrder = 3;
  backWallPivot.add(volvelleWheel);
  registerInteract(volvelleWheel, 'window-volvelle', '转动六格窗夜色转盘');

  // 左侧石壁炉墙 & 右侧书架墙（Parallel Box-Fold 左右内墙）
  const leftWallPivot = new THREE.Group();
  leftWallPivot.position.set(-2.18, 0.068, 0);
  const leftWallMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(D - 0.20, wallH),
    createCardstockMaterial({ map: makeLeftFireplaceWallTex(), roughness: 0.90 })
  );
  leftWallMesh.position.set(0, wallH * 0.5, 0);
  leftWallMesh.rotation.y = Math.PI * 0.5;
  leftWallMesh.receiveShadow = true;
  leftWallPivot.add(leftWallMesh);
  interiorGroup.add(leftWallPivot);

  const rightWallPivot = new THREE.Group();
  rightWallPivot.position.set(2.18, 0.068, 0);
  const rightWallMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(D - 0.20, wallH),
    createCardstockMaterial({ map: makeRightBookshelfWallTex(), roughness: 0.90 })
  );
  rightWallMesh.position.set(0, wallH * 0.5, 0);
  rightWallMesh.rotation.y = -Math.PI * 0.5;
  rightWallMesh.receiveShadow = true;
  rightWallPivot.add(rightWallMesh);

  // Patch B：右墙立体浮雕纸艺挂钟 + 实时摆动纸艺黄铜摆锤（Layer 1 浮雕层，x = -0.055 朝向室内）
  const clockFaceTex = makeWallClockCutoutTex();
  const clockPendulumTex = makeClockPendulumTex();
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-0.06, 1.48, 0.72);
  clockGroup.rotation.y = -Math.PI * 0.5;
  const clockBody = createCardstockCutout(clockFaceTex, 0.56, 0.66, 0.036, {
    anchorBottom: false, renderOrder: 4,
  });
  clockBody.traverse((ch) => {
    if (ch.isMesh && ch.material) registerRouteCutoutSlot('wall_clock', ch.material);
  });
  const clockPendulumPivot = new THREE.Group();
  clockPendulumPivot.position.set(0, -0.08, 0.034);
  const clockPendulum = createCardstockCutout(clockPendulumTex, 0.18, 0.34, 0.020, {
    anchorBottom: false, castShadow: false, renderOrder: 5,
  });
  clockPendulum.position.y = -0.15;
  clockPendulumPivot.add(clockPendulum);
  clockGroup.add(clockBody, clockPendulumPivot);
  rightWallPivot.add(clockGroup);
  registerInteract(clockGroup, 'wall-clock', '拨动右墙纸艺摆钟');

  interiorGroup.add(rightWallPivot);

  // 辅助：创建 V-Fold 独立弹起立片（带纸质支撑肋条与动态弯曲 uniform）
  const popUpItems = [];
  const strutMat = createCardstockMaterial({ color: 0xe8dcc4, roughness: 0.94, side: THREE.DoubleSide });
  const addVFoldPopUp = (content, { x, y = 0.072, z, rotY = 0, stagger = 0.08, addStrut = true, strutH = 0.55 }) => {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = rotY;
    const pivot = new THREE.Group();
    pivot.add(content);
    if (addStrut) {
      const strut = new THREE.Mesh(new THREE.PlaneGeometry(0.14, strutH), strutMat);
      strut.position.set(0, strutH * 0.45, -0.14);
      strut.rotation.x = 0.38;
      pivot.add(strut);
    }
    holder.add(pivot);
    interiorGroup.add(holder);
    const bendUniforms = [];
    content.traverse((c) => {
      if (c.userData?.bendUniform) bendUniforms.push(c.userData.bendUniform);
    });
    if (content.userData?.bendUniform) bendUniforms.push(content.userData.bendUniform);
    popUpItems.push({ pivot, stagger, bendUniforms });
    return { holder, pivot };
  };

  // === LAYER 2: 中后景核心景片（壁炉三层叠片 z = -1.26 & 十字插接圣诞树 z = -1.12）===
  const fpGroup = new THREE.Group();
  const fpBend = { value: 0 };
  const fpArch = createCardstockCutout(makeFireplaceArchCutoutTex(), 1.56, 1.56, 0.048, {
    slotName: 'fireplace', bendUniform: fpBend, renderOrder: 4,
  });
  // 中层纸木柴（+0.075，拉动纸条时机械抬升！）
  const fpLogs = createCardstockCutout(makeFirewoodCutoutTex(), 0.72, 0.45, 0.036, {
    slotName: 'logs', bendUniform: fpBend, renderOrder: 5,
  });
  fpLogs.position.set(0, 0.04, 0.075);

  // 内层 3 片错相位暖橙剪纸火苗（间距 0.04，带背光透射与摇曳）
  const flameLayers = [0, 1, 2].map((tier) => {
    const fl = createCardstockCutout(makeFlameLayerCutoutTex(tier), 0.58, 0.68, 0.022, {
      emissive: tier === 2 ? 0xffdd78 : 0xff7e26,
      emissiveIntensity: 0.75 + tier * 0.22,
      backlitStrength: 0.65,
      backlitColor: 0xffb84d,
      castShadow: false,
      renderOrder: 6 + tier,
    });
    fl.position.set((tier - 1) * 0.045, 0.14, 0.135 + tier * 0.042);
    return fl;
  });
  fpGroup.add(fpArch, fpLogs, ...flameLayers);

  // Patch B：左墙壁炉台 4 只大小递增的立体模切圣诞袜（最小巴掌长 -> 最大未织完带竹针）+ 袜口内藏可弹出拐杖糖与烫金小星星
  const stockingTexRed = makeStockingCutoutTex('red');
  const stockingTexGreen = makeStockingCutoutTex('green');
  const stockingTexUnfinished = makeStockingCutoutTex('unfinished');
  const candyGiftTex = makeMiniGiftCutoutTex('candy');
  const starGiftTex = makeMiniGiftCutoutTex('star');
  const stockingsGroup = new THREE.Group();
  stockingsGroup.position.set(0, 1.24, 0.068);

  const buildStockingPair = (xPos, tex, giftTex, scaleVal = 1.0) => {
    const swPivot = new THREE.Group();
    swPivot.position.set(xPos, 0, 0);
    swPivot.scale.setScalar(scaleVal);
    const sock = createCardstockCutout(tex, 0.30, 0.40, 0.026, {
      anchorBottom: false, renderOrder: 7,
    });
    sock.position.y = -0.18;
    const gift = createCardstockCutout(giftTex, 0.22, 0.22, 0.020, {
      anchorBottom: false, castShadow: false, emissive: 0x3b2c12, emissiveIntensity: 0.22, renderOrder: 6,
    });
    gift.position.set(0, -0.05, -0.018);
    gift.scale.setScalar(0.01);
    gift.visible = false;
    swPivot.add(gift, sock);
    stockingsGroup.add(swPivot);
    return { pivot: swPivot, gift };
  };
  const stocking1 = buildStockingPair(-0.56, stockingTexRed, candyGiftTex, 0.54);
  const stockingL = buildStockingPair(-0.20, stockingTexGreen, candyGiftTex, 0.76);
  const stockingR = buildStockingPair( 0.18, stockingTexRed, starGiftTex, 0.98);
  const stocking4 = buildStockingPair( 0.56, stockingTexUnfinished, starGiftTex, 1.18);
  const paperStockings = [stocking1, stockingL, stockingR, stocking4];
  fpGroup.add(stockingsGroup);

  fpGroup.userData.bendUniform = fpBend;
  addVFoldPopUp(fpGroup, { x: -1.32, z: -1.26, rotY: 0.24, stagger: 0.06, strutH: 0.72 });
  registerInteract(fpArch, 'pull-tab', '抽拉壁炉添柴纸条');
  registerInteract(fpLogs, 'pull-tab', '抽拉壁炉添柴纸条');
  registerInteract(stockingsGroup, 'stockings', '轻点圣诞袜弹出小礼物');

  // 纸艺迷你圣诞树（双片 90° 十字交叉插接 Cross-Slot 结构 + 可点击点亮烫金星灯）
  const treeGroup = new THREE.Group();
  const treeBend = { value: 0 };
  const treeTexDim = makePaperTreeCutoutTex(false);
  const treeTexLit = makePaperTreeCutoutTex(true);
  const treeBladeA = createCardstockCutout(treeTexLit, 1.38, 1.82, 0.040, {
    slotName: 'tree', bendUniform: treeBend, emissive: 0x382a12, emissiveIntensity: 0.28, renderOrder: 6,
  });
  const treeBladeB = createCardstockCutout(treeTexLit, 1.38, 1.82, 0.040, {
    slotName: 'tree', bendUniform: treeBend, emissive: 0x382a12, emissiveIntensity: 0.28, renderOrder: 6,
  });
  treeBladeB.rotation.y = Math.PI * 0.5;
  const treeStarHalo = makeSoftGlowHalo(0.55, 0xffdf80, 0.65);
  treeStarHalo.position.set(0, 1.72, 0);
  treeGroup.add(treeBladeA, treeBladeB, treeStarHalo);
  treeGroup.userData.bendUniform = treeBend;
  addVFoldPopUp(treeGroup, { x: 1.24, z: -1.12, rotY: -0.22, stagger: 0.08, addStrut: false });
  registerInteract(treeGroup, 'paper-tree', '点亮 / 切换纸艺圣诞树星灯');

  // === LAYER 3: 中前景家具与彩蛋（z = -0.14 ~ +0.58，间距 >= 0.16）===
  const chairBend = { value: 0 };
  const armchair = createCardstockCutout(makeArmchairCutoutTex(), 1.06, 1.06, 0.044, {
    slotName: 'armchair', bendUniform: chairBend, renderOrder: 8,
  });
  addVFoldPopUp(armchair, { x: -1.04, z: -0.14, rotY: 0.44, stagger: 0.10, strutH: 0.48 });

  const stoolBend = { value: 0 };
  const footstool = createCardstockCutout(makeFootstoolCutoutTex(), 0.58, 0.38, 0.036, {
    slotName: 'footstool', bendUniform: stoolBend, renderOrder: 9,
  });
  addVFoldPopUp(footstool, { x: -0.56, z: 0.22, rotY: 0.36, stagger: 0.115, strutH: 0.24 });

  // 圆茶几（含热可可杯、手记本与微缩碎纸照片树纸艺轮廓）+ 3 片剪纸卷云蒸汽
  const tableGroup = new THREE.Group();
  const tableBend = { value: 0 };
  const teaTable = createCardstockCutout(makeTeaTableCutoutTex(), 1.18, 1.00, 0.044, {
    slotName: 'table', bendUniform: tableBend, renderOrder: 9,
  });
  tableGroup.add(teaTable);
  const steamMat = new THREE.MeshBasicMaterial({
    map: makeSteamWispTex(),
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const steamWisps = [0, 1, 2].map((i) => {
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.24), steamMat);
    sp.position.set(-0.34 + (i - 1) * 0.045, 0.72 + i * 0.10, 0.04 + i * 0.015);
    sp.renderOrder = 11;
    tableGroup.add(sp);
    return sp;
  });

  // Patch B：茶几「微缩碎纸照片树」20 片彩色飘纸彩蛋（单 InstancedMesh，Zero Per-Frame GC）+ 手记本小翻页
  const CONFETTI_COUNT = 20;
  const confettiGeo = new THREE.PlaneGeometry(0.036, 0.050);
  const confettiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
  confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confettiMesh.renderOrder = 12;
  confettiMesh.visible = false;
  const confettiPalette = [0xff6b6b, 0xffaa3b, 0xffe066, 0x4ecdc4, 0x5c8dff, 0xff8fb1];
  const confettiSeeds = new Float32Array(CONFETTI_COUNT * 4);
  const _cCol = new THREE.Color();
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    _cCol.setHex(confettiPalette[i % confettiPalette.length]);
    confettiMesh.setColorAt(i, _cCol);
    confettiSeeds[i * 4]     = (i / CONFETTI_COUNT) * Math.PI * 2 + (i % 3) * 0.35; // angle
    confettiSeeds[i * 4 + 1] = 0.14 + (i % 5) * 0.055;                              // radius
    confettiSeeds[i * 4 + 2] = 0.18 + (i % 4) * 0.065;                              // lift
    confettiSeeds[i * 4 + 3] = (i % 2 === 0 ? 1 : -1) * (4.2 + (i % 5) * 1.1);      // spin
  }
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  tableGroup.add(confettiMesh);

  // 桌上迷你《守灯人手记》小翻页折片
  const diaryPagePivot = new THREE.Group();
  diaryPagePivot.position.set(-0.02, 0.56, 0.048);
  const diaryPageGeo = new THREE.PlaneGeometry(0.14, 0.085);
  diaryPageGeo.translate(0.07, 0.042, 0);
  const diaryPageMesh = new THREE.Mesh(
    diaryPageGeo,
    createCardstockMaterial({ color: 0xfbf4e2, side: THREE.DoubleSide, roughness: 0.90 })
  );
  diaryPageMesh.renderOrder = 11;
  diaryPagePivot.add(diaryPageMesh);
  tableGroup.add(diaryPagePivot);

  tableGroup.userData.bendUniform = tableBend;
  addVFoldPopUp(tableGroup, { x: 0.38, z: -0.04, rotY: -0.14, stagger: 0.11, strutH: 0.42 });
  registerInteract(tableGroup, 'tea-table', '轻点圆茶几 · 微缩碎纸树飘纸');

  // 壁炉前蜷睡的纸艺小橘猫（附独立摇摆尾巴立片）
  const catGroup = new THREE.Group();
  const catBend = { value: 0 };
  const catBody = createCardstockCutout(makeOrangeCatCutoutTex(), 0.76, 0.54, 0.038, {
    slotName: 'cat', bendUniform: catBend, renderOrder: 10,
  });
  const catTailPivot = new THREE.Group();
  catTailPivot.position.set(0.24, 0.16, 0.038);
  const catTail = createCardstockCutout(makeCatTailCutoutTex(), 0.28, 0.28, 0.022, {
    anchorBottom: true, castShadow: false, renderOrder: 11,
  });
  catTailPivot.add(catTail);
  catGroup.add(catBody, catTailPivot);
  catGroup.userData.bendUniform = catBend;
  addVFoldPopUp(catGroup, { x: -0.22, z: 0.62, rotY: 0.14, stagger: 0.13, strutH: 0.24 });
  registerInteract(catGroup, 'orange-cat', '轻抚炉前小橘猫');

  // === LAYER 4: 前景框景（顶部阻尼摆动彩旗花环 + 墙角提灯 + 实体壁炉拉条）===
  const buntingPivot = new THREE.Group();
  buntingPivot.position.set(0, H - 0.14, 1.38);
  const buntingMesh = createCardstockCutout(makeBuntingGarlandCutoutTex(), W - 0.36, 0.78, 0.028, {
    slotName: 'bunting', anchorBottom: false, castShadow: false, renderOrder: 12,
  });
  buntingMesh.position.y = -0.36;
  buntingPivot.add(buntingMesh);
  interiorGroup.add(buntingPivot);

  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(1.78, H - 0.18, 1.12);
  const lanternCard = createCardstockCutout(makeHangingLanternCutoutTex(), 0.44, 0.62, 0.032, {
    slotName: 'lantern',
    anchorBottom: false,
    emissive: 0xffa842,
    emissiveIntensity: 0.42,
    backlitStrength: 0.52,
    backlitColor: 0xffd27a,
    castShadow: false,
    renderOrder: 12,
  });
  lanternCard.position.y = -0.31;
  const lanternHalo = makeSoftGlowHalo(0.75, 0xffcf78, 0.45);
  lanternHalo.position.set(0, -0.34, 0.06);
  lanternPivot.add(lanternCard, lanternHalo);
  interiorGroup.add(lanternPivot);
  registerInteract(lanternPivot, 'hanging-lantern', '开关垂挂提灯 · 炉火夜读');

  // 实体纸艺壁炉拉条（Interactive Pull-Tab，从左侧纸槽伸出，带手绘红箭头压印提示）
  const pullTabSlot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.12), mullionMat);
  pullTabSlot.position.set(-W * 0.5 - 0.02, 0.94, 1.02);
  interiorGroup.add(pullTabSlot);

  const pullTabGroup = new THREE.Group();
  pullTabGroup.position.set(-W * 0.5 - 0.34, 0.94, 1.02);
  const pullTabCard = createCardstockCutout(makePullTabTex(), 0.78, 0.34, 0.034, {
    anchorBottom: false,
    emissive: 0x3b2c1a,
    emissiveIntensity: 0.22,
    renderOrder: 13,
  });
  pullTabGroup.add(pullTabCard);
  interiorGroup.add(pullTabGroup);
  registerInteract(pullTabGroup, 'pull-tab', '拖拽或点击壁炉添柴纸条');

  // ── E. 室内微缩纸剧场光影（壁炉暖琥珀投影点光 + 提灯右翼暖补光 + 窗洞柔化冷青光 + 暖金微尘）──
  const hearthLight = new THREE.PointLight(0xff963c, 0.0, 12.8, 1.42);
  hearthLight.position.set(-1.12, 0.78, -0.96);
  hearthLight.castShadow = false;
  const hearthMapSz = lowSpec ? 512 : 1024;
  hearthLight.shadow.mapSize.set(hearthMapSz, hearthMapSz);
  hearthLight.shadow.camera.near = 0.2;
  hearthLight.shadow.camera.far = 8.5;
  hearthLight.shadow.bias = -0.0022;
  hearthLight.shadow.normalBias = 0.028;
  hearthLight.shadow.radius = 3.2;
  interiorGroup.add(hearthLight);

  // 柔和炉火前漫射补光（确保厚卡纸白边与水彩插画层次清晰不死黑）
  const interiorWarmFill = new THREE.PointLight(0xffd29c, 0.0, 11.5, 1.42);
  interiorWarmFill.position.set(0.35, 1.85, 1.05);
  interiorGroup.add(interiorWarmFill);

  // Patch A/C：右前景垂挂提灯联动暖黄补光（照亮右侧满墙书架书脊、挂钟与十字插接圣诞树暗面）
  const lanternLight = new THREE.PointLight(0xffd48c, 0.0, 7.8, 1.45);
  lanternLight.position.set(1.62, 2.02, 0.90);
  interiorGroup.add(lanternLight);

  // Patch A：前移窗洞冷光至 z = -1.08 并柔化，彻底避免背板二次过曝
  const windowCoolLight = new THREE.PointLight(0x62e6cc, 0.0, 8.2, 1.65);
  windowCoolLight.position.set(0.0, 1.52, -1.08);
  interiorGroup.add(windowCoolLight);

  // 暖金空气微尘粒子（36 粒，0 每帧 GC）
  const dustCount = 36;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const dx = (Math.random() - 0.5) * 3.6;
    const dy = 0.35 + Math.random() * 1.95;
    const dz = (Math.random() - 0.5) * 2.6;
    dustPos[i * 3] = dustBase[i * 3] = dx;
    dustPos[i * 3 + 1] = dustBase[i * 3 + 1] = dy;
    dustPos[i * 3 + 2] = dustBase[i * 3 + 2] = dz;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffdf9a,
    map: getGlowTexture(),
    size: 0.095,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.renderOrder = 14;
  interiorGroup.add(dustPoints);

  // 隐形外部整体点击命中盒（覆盖木屋主体、双坡屋檐、石烟囱与前门廊，确保点击木屋任意部位均能命中）
  const exteriorHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(W + 1.3, H + GABLE_H + 1.1, D + 2.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  exteriorHitBox.position.set(0, (H + GABLE_H + 0.9) * 0.5, 0.55);
  root.add(exteriorHitBox);

  root.scale.setScalar(scale);

  // ── F. 机械开合与机关交互驱动状态（Zero Per-Frame GC 复用对象）──
  const PULL_DETENTS = [0.15, 0.57, 0.99];
  let openProgress = 0;
  let lastOpenProgress = 0;
  let hoverBoost = 0;
  let activeHoverAction = null;
  let pullTabLevel = 1;          // 0=微弱余烬, 1=温暖炉火, 2=热烈柴火
  let pullTabAnim = PULL_DETENTS[1];
  let pullAnalogDragging = false;
  let pullAnalogTarget = PULL_DETENTS[1];
  let windowModeIdx = 0;
  let volvelleAngle = 0;
  let volvelleTargetAngle = 0;
  let treeLightsOn = true;
  let lanternOn = true;
  let lanternBlend = 1.0;
  let catPurrTimer = 0;
  let tableBounceTimer = 0;
  let confettiTimer = 0;
  let clockChimeTimer = 0;
  let stockingsTimer = 0;
  let swingAngle = 0;
  let swingVel = 0;
  let lanternExtraAngle = 0;
  let lanternExtraVel = 0;

  const _cfM4 = new THREE.Matrix4();
  const _cfPos = new THREE.Vector3();
  const _cfQuat = new THREE.Quaternion();
  const _cfScl = new THREE.Vector3();
  const _cfEul = new THREE.Euler();

  function applyKinematics(t, elapsed = 0) {
    const openT = Math.max(0, Math.min(1, t));
    openProgress = openT;

    // 1) 外壳双开合页门折（0° -> 116°）+ 门廊地毯前掀（0° -> 88°）+ 屋顶上掀（0° -> 42°）
    const facadeEase = easeOutBack(smoothWindow(openT, 0.0, 0.82));
    const gateAngle = Math.min(2.12, facadeEase * 2.02); // ~116°
    gateLeft.pivot.rotation.y = -gateAngle;
    gateRight.pivot.rotation.y = gateAngle;

    const roofEase = easeOutBack(smoothWindow(openT, 0.06, 0.86));
    roofLiftPivot.rotation.x = -Math.min(0.78, roofEase * 0.733); // 42°

    const apronEase = Math.min(1, smoothWindow(openT, 0.04, 0.65));
    apronPivot.rotation.x = apronEase * (Math.PI * 0.49); // 88° 轻铺于门廊上
    apronPivot.visible = openT > 0.02;

    // 2) 内部三面盒折墙体（由折叠倾角 82° -> 竖直 90°）
    interiorGroup.visible = openT > 0.015;
    const shellP = Math.min(1.03, easeOutBack(smoothWindow(openT, 0.12, 0.72)));
    const shellFoldRad = (1 - Math.min(1, shellP)) * 0.92;
    backWallPivot.rotation.x = shellFoldRad;
    leftWallPivot.rotation.z = -shellFoldRad * 0.55;
    rightWallPivot.rotation.z = shellFoldRad * 0.55;

    // 3) 内部 5 层 V-Fold 独立景片按深度错峰由平面弹起 + 纸面微弯弹性 sin(bend)
    for (const item of popUpItems) {
      const localT = smoothWindow(openT, 0.16 + item.stagger, 0.74 + item.stagger);
      const springT = localT <= 0 ? 0 : easeOutBack(localT);
      const clampedT = Math.max(0, Math.min(1.06, springT));
      item.pivot.rotation.x = -(1 - clampedT) * (Math.PI * 0.495);
      item.pivot.visible = localT > 0.01;
      // 弹起中段呈现纸张弯曲弧度，落位后归零平直
      const bendVal = Math.sin(Math.min(1, localT) * Math.PI) * 0.55;
      for (const bu of item.bendUniforms) bu.value = bendVal;
    }

    // 4) 前景彩旗与提灯随开合伸展
    const fgT = smoothWindow(openT, 0.48, 0.96);
    buntingPivot.scale.setScalar(Math.max(0.01, fgT));
    buntingPivot.visible = fgT > 0.02;
    lanternPivot.scale.setScalar(Math.max(0.01, fgT));
    lanternPivot.visible = fgT > 0.02;

    // 5) 实体壁炉拉条位置（未打开时缩回壁炉侧槽；支持连续无级拖拽与 3 档磁吸）
    const tabVis = smoothWindow(openT, 0.55, 0.98);
    pullTabGroup.visible = tabVis > 0.05;
    pullTabSlot.visible = tabVis > 0.05;
    const targetPull = pullAnalogDragging ? pullAnalogTarget : PULL_DETENTS[pullTabLevel];
    pullTabGroup.position.x = -W * 0.5 - 0.16 - pullTabAnim * 0.42 * tabVis;

    // 接触阴影贴片与窗格地板冷光斑同步显隐
    for (const cs of contactShadowDecals) {
      const localT = smoothWindow(openT, 0.16 + cs.stagger, 0.74 + cs.stagger);
      cs.mat.opacity = localT * 0.52;
      cs.mesh.visible = localT > 0.02;
    }
    const wm = WINDOW_MODES[windowModeIdx];
    windowFloorDecalMat.color.setHex(wm.coolColor);
    windowFloorDecalMat.opacity = smoothWindow(openT, 0.25, 0.85) * (lanternOn ? 0.18 : 0.28);
    windowFloorDecal.visible = openT > 0.2;

    // 壁炉木柴随拉条连续抬升，3 层火苗错相位摇曳窜高
    const fireBoost = 0.55 + pullTabAnim * 0.92;
    fpLogs.position.y = 0.03 + pullTabAnim * 0.085;
    flameLayers.forEach((fl, idx) => {
      const flick = 0.92 + Math.sin(elapsed * (6.2 + idx * 1.9) + idx * 2.1) * 0.11;
      fl.scale.set(0.84 + pullTabAnim * 0.34, (0.68 + pullTabAnim * 0.64) * flick, 1);
      fl.rotation.z = Math.sin(elapsed * (4.1 + idx * 1.4) + idx) * 0.085;
    });

    // 圣诞树星灯开关与微闪烁（已覆写手绘厚卡纸切图时仅调自发光亮度，不再覆盖手绘贴图！）
    const hasCustomTree = !!treeBladeA.userData.frontMat?.userData?.hasExternalOverride;
    if (hasCustomTree) {
      const targetEm = treeLightsOn ? 0.34 : 0.06;
      if (Math.abs(treeBladeA.userData.frontMat.emissiveIntensity - targetEm) > 0.01) {
        treeBladeA.userData.frontMat.emissiveIntensity = targetEm;
        treeBladeB.userData.frontMat.emissiveIntensity = targetEm;
      }
    } else {
      const treeTex = treeLightsOn ? treeTexLit : treeTexDim;
      if (treeBladeA.userData.frontMat.map !== treeTex) {
        treeBladeA.userData.frontMat.map = treeTex;
        treeBladeB.userData.frontMat.map = treeTex;
        treeBladeA.userData.frontMat.emissiveIntensity = treeLightsOn ? 0.34 : 0.08;
        treeBladeB.userData.frontMat.emissiveIntensity = treeLightsOn ? 0.34 : 0.08;
        treeBladeA.userData.frontMat.needsUpdate = true;
        treeBladeB.userData.frontMat.needsUpdate = true;
      }
    }
    const treeTwinkle = treeLightsOn ? (0.55 + Math.sin(elapsed * 4.4) * 0.18) * openT : 0;
    treeStarHalo.material.opacity = treeTwinkle;

    // 右墙纸艺挂钟摆锤（正常周期 1.4s；点击后短时加速摇摆阻尼恢复）
    const clockBoost = clockChimeTimer > 0 ? 1 + clockChimeTimer * 0.48 : 1.0;
    const clockAmp = clockChimeTimer > 0 ? 0.26 + clockChimeTimer * 0.06 : 0.20;
    clockPendulumPivot.rotation.z = Math.sin(elapsed * ((Math.PI * 2) / 1.4) * clockBoost) * clockAmp;

    // 左墙壁炉台圣诞袜摇摆与隐藏小礼物机械弹出（停留 3.2s 后缓缓缩回）
    const sockPop = stockingsTimer > 0
      ? Math.min(1, stockingsTimer > 2.75 ? (3.2 - stockingsTimer) / 0.45 : (stockingsTimer < 0.55 ? stockingsTimer / 0.55 : 1.0))
      : 0;
    const sockRock = stockingsTimer > 0 ? Math.sin(elapsed * 11.0) * 0.14 * Math.min(1, stockingsTimer / 1.4) : Math.sin(elapsed * 1.5) * 0.025;
    paperStockings.forEach((st, idx) => {
      st.pivot.rotation.z = sockRock * (idx % 2 === 0 ? 1 : -0.92);
      const g = st.gift;
      g.visible = sockPop > 0.02;
      if (g.visible) {
        const sc = 0.25 + sockPop * 0.75;
        g.scale.setScalar(sc);
        g.position.y = -0.04 + sockPop * 0.24;
        g.rotation.z = (idx % 2 === 0 ? -0.18 : 0.16) * sockPop + Math.sin(elapsed * 4.2 + idx) * 0.06;
      }
    });

    // 小橘猫摇尾与满足弹跳
    const tailFreq = catPurrTimer > 0 ? 11.5 : 2.2;
    const tailAmp = catPurrTimer > 0 ? 0.42 : 0.12;
    catTailPivot.rotation.z = Math.sin(elapsed * tailFreq) * tailAmp;
    catBody.scale.y = catPurrTimer > 0 ? 1 + Math.abs(Math.sin(elapsed * 9.0)) * 0.06 : 1.0;

    // 茶几轻点微弹 + 迷你《守灯人手记》小翻页 + 20 片微缩碎纸树彩纸屑旋散飘落
    if (tableBounceTimer > 0) {
      teaTable.scale.y = 1 + Math.sin(tableBounceTimer * 18) * 0.045 * tableBounceTimer;
      diaryPagePivot.rotation.y = -Math.sin(tableBounceTimer * Math.PI) * 2.1;
    } else {
      teaTable.scale.y = 1;
      diaryPagePivot.rotation.y = -0.15;
    }
    if (confettiTimer > 0 && openT > 0.3) {
      confettiMesh.visible = true;
      const p = 1.0 - Math.max(0, Math.min(1, confettiTimer / 1.8)); // 0 -> 1
      const arc = Math.sin(p * Math.PI); // 旋起 -> 缓缓飘回树冠
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const i4 = i * 4;
        const ang = confettiSeeds[i4] + p * 3.4;
        const rad = confettiSeeds[i4 + 1] * arc;
        const lift = confettiSeeds[i4 + 2] * Math.pow(arc, 0.78);
        const spin = confettiSeeds[i4 + 3] * p;
        // 以茶几右侧微缩照片树树冠 (x=0.31, y=0.72, z=0.045) 为中心旋散
        _cfPos.set(0.31 + Math.cos(ang) * rad, 0.72 + lift, 0.055 + Math.sin(ang) * rad * 0.55);
        _cfEul.set(spin * 0.9, spin * 1.1, spin * 0.7);
        _cfQuat.setFromEuler(_cfEul);
        const sc = 0.55 + arc * 0.65;
        _cfScl.set(sc, sc, sc);
        _cfM4.compose(_cfPos, _cfQuat, _cfScl);
        confettiMesh.setMatrixAt(i, _cfM4);
      }
      confettiMesh.instanceMatrix.needsUpdate = true;
    } else {
      confettiMesh.visible = false;
    }

    // Patch A + Patch C：室内水彩均衡曝光（壁炉暖光 + 垂挂提灯右翼暖光 + 柔化冷青窗光 + 炉火夜读模式）
    const fireNoise = 0.92 + Math.sin(elapsed * 7.5) * 0.05 + Math.cos(elapsed * 13.2) * 0.03;
    const lightFade = smoothWindow(openT, 0.15, 0.85);
    hearthLight.castShadow = lightFade > 0.05;
    const fillNightScale = 0.65 + 0.35 * lanternBlend; // 关闭提灯压暗 35%，呈现静谧炉火夜读剧场
    hearthLight.intensity = lightFade * (lanternOn ? 9.2 : 10.6) * fireBoost * fireNoise;
    interiorWarmFill.intensity = lightFade * (3.25 + pullTabAnim * 0.75) * fillNightScale;
    lanternLight.intensity = lightFade * 4.8 * lanternBlend * (0.94 + Math.sin(elapsed * 3.1) * 0.06);
    windowCoolLight.color.setHex(wm.coolColor);
    windowCoolLight.intensity = lightFade * wm.coolIntensity * (lanternOn ? 0.85 : 1.08);
    lanternHalo.material.opacity = lightFade * lanternBlend * (0.48 + Math.sin(elapsed * 3.1) * 0.08);
    lanternCard.userData.frontMat.emissiveIntensity = 0.06 + 0.44 * lanternBlend;
    dustMat.opacity = lightFade * 0.56;

    return targetPull;
  }

  function update(dt, elapsed, popRatio = 1) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const targetPull = pullAnalogDragging ? pullAnalogTarget : PULL_DETENTS[pullTabLevel];
    pullTabAnim += (targetPull - pullTabAnim) * (1 - Math.exp(-safeDt * (pullAnalogDragging ? 26.0 : 10.0)));
    lanternBlend += ((lanternOn ? 1 : 0) - lanternBlend) * (1 - Math.exp(-safeDt * 7.5));
    volvelleAngle += (volvelleTargetAngle - volvelleAngle) * (1 - Math.exp(-safeDt * 8.0));
    volvelleWheel.rotation.z = volvelleAngle;
    if (catPurrTimer > 0) catPurrTimer = Math.max(0, catPurrTimer - safeDt);
    if (tableBounceTimer > 0) tableBounceTimer = Math.max(0, tableBounceTimer - safeDt);
    if (confettiTimer > 0) confettiTimer = Math.max(0, confettiTimer - safeDt);
    if (clockChimeTimer > 0) clockChimeTimer = Math.max(0, clockChimeTimer - safeDt);
    if (stockingsTimer > 0) stockingsTimer = Math.max(0, stockingsTimer - safeDt);

    // 3D 悬停平滑反馈（微幅弹起 1.045x + 奶油暖金自发光微增 +0.16）
    const kHov = 1 - Math.exp(-safeDt * 12.0);
    for (const [actId, info] of hoverTargets.entries()) {
      const want = activeHoverAction === actId && openProgress > 0.85 ? 1 : 0;
      info.hoverAmt += (want - info.hoverAmt) * kHov;
      if (actId !== 'hanging-lantern' && actId !== 'pull-tab') {
        const sMul = 1.0 + info.hoverAmt * 0.045;
        info.obj.scale.set(info.baseScale.x * sMul, info.baseScale.y * sMul, info.baseScale.z * sMul);
      }
      for (const mEntry of info.mats) {
        if (actId !== 'paper-tree' && actId !== 'hanging-lantern') {
          mEntry.mat.emissiveIntensity = mEntry.baseEmissive + info.hoverAmt * 0.16;
        }
      }
    }

    // 顶部彩旗与提灯的阻尼弹簧摆动（受开合速度与点击冲量驱动）
    const openVel = (openProgress - lastOpenProgress) / safeDt;
    lastOpenProgress = openProgress;
    swingVel += (-swingAngle * 22.0 - swingVel * 3.8 + openVel * 0.45) * safeDt;
    swingAngle += swingVel * safeDt;
    lanternExtraVel += (-lanternExtraAngle * 24.0 - lanternExtraVel * 3.2) * safeDt;
    lanternExtraAngle += lanternExtraVel * safeDt;
    const idleSway = Math.sin(elapsed * 1.65) * 0.025;
    buntingPivot.rotation.x = THREE.MathUtils.clamp(swingAngle + idleSway, -0.35, 0.35);
    lanternPivot.rotation.z = THREE.MathUtils.clamp(-swingAngle * 0.85 + lanternExtraAngle + Math.cos(elapsed * 1.9) * 0.035, -0.45, 0.45);

    applyKinematics(openProgress, elapsed);

    // 外部暖窗光晕（关闭时常规显示 + 悬停高亮；打开剖面后平滑隐退让位给内部剧场）
    const extVis = Math.max(0, popRatio) * (1 - smoothWindow(openProgress, 0.05, 0.45));
    const fl = 0.92 + Math.sin(elapsed * 3.0) * 0.08;
    const hb = 1 + hoverBoost * 0.65;
    halos.forEach((h, i) => {
      h.material.opacity = (i === 2 ? 0.52 : 0.40) * fl * hb * extVis;
    });
    groundWarm.material.opacity = 0.22 * fl * hb * Math.max(0, popRatio);

    // 烟囱奶白纸烟
    puffs.forEach((p, idx) => {
      const cycle = (elapsed * 0.42 + idx * 0.2) % 1;
      p.position.y = H + GABLE_H + 0.95 + cycle * 2.1;
      p.position.x = -1.18 + Math.sin(elapsed * 1.1 + idx * 1.3) * 0.28 + cycle * 0.55;
      const s = Math.sin(cycle * Math.PI) * (0.7 + cycle * 0.65) * Math.max(0, popRatio);
      p.scale.setScalar(Math.max(0.01, s));
      p.rotation.z = elapsed * 0.6 + idx;
    });

    // 室内活动微粒：硫酸纸窗外雪花、热可可剪纸蒸汽、暖金空气纸尘
    if (openProgress > 0.05) {
      const snowSpeedMul = windowModeIdx === 1 ? 2.4 : 1.0;
      const ws = winSnowGeo.attributes.position;
      for (let i = 0; i < winSnowCount; i++) {
        let ny = ws.getY(i) - winSnowSpd[i] * snowSpeedMul * safeDt;
        if (ny < winY0) ny = winY0 + winH;
        ws.setY(i, ny);
        ws.setX(i, ws.getX(i) + Math.sin(elapsed * 1.8 + i) * 0.0025 * snowSpeedMul);
      }
      ws.needsUpdate = true;

      steamWisps.forEach((sp, i) => {
        const cyc = (elapsed * 0.36 + i * 0.33) % 1;
        sp.position.y = 0.64 + cyc * 0.38;
        sp.position.x = -0.34 + Math.sin(elapsed * 2.2 + i * 2.1) * 0.045;
        sp.scale.setScalar(0.65 + Math.sin(cyc * Math.PI) * 0.45);
        sp.rotation.z = Math.sin(elapsed * 1.8 + i) * 0.16;
      });

      const dp = dustGeo.attributes.position;
      for (let i = 0; i < dustCount; i++) {
        const i3 = i * 3;
        dp.setXYZ(
          i,
          dustBase[i3] + Math.sin(elapsed * 0.65 + i * 1.7) * 0.12,
          dustBase[i3 + 1] + Math.cos(elapsed * 0.52 + i * 1.3) * 0.08,
          dustBase[i3 + 2] + Math.sin(elapsed * 0.58 + i * 2.1) * 0.10
        );
      }
      dp.needsUpdate = true;
    }
  }

  function _pullNote(lvl) {
    return lvl === 2
      ? '拉动壁炉添柴纸条：纸柴升起，三层剪纸火苗熊熊跃动，整座纸艺木屋暖意洋洋！'
      : lvl === 1
      ? '壁炉保持温暖中火，扶手椅与圣诞树的剪影温柔地映在原木纸墙上。'
      : '炉火调成微弱余烬，更能看清窗外硫酸纸透入的雪夜微光。';
  }

  function triggerPullTab() {
    pullAnalogDragging = false;
    pullTabLevel = (pullTabLevel + 1) % 3;
    pullAnalogTarget = PULL_DETENTS[pullTabLevel];
    return {
      level: pullTabLevel,
      label: PULL_TAB_NAMES[pullTabLevel],
      value: pullAnalogTarget,
      note: _pullNote(pullTabLevel),
    };
  }

  // Patch C：壁炉拉条连续无级拖拽 + 3 档物理卡槽磁吸
  function setPullTabAnalog(v, isDragging = false) {
    const clamped = Math.max(0, Math.min(1, Number(v) || 0));
    pullAnalogDragging = !!isDragging;
    pullAnalogTarget = clamped;
    if (!isDragging) {
      pullTabAnim = clamped;
      // 同步计算最接近的档位标签
      let nearest = 0, bestD = 99;
      PULL_DETENTS.forEach((d, i) => {
        const dist = Math.abs(clamped - d);
        if (dist < bestD) { bestD = dist; nearest = i; }
      });
      pullTabLevel = nearest;
      applyKinematics(openProgress, 0);
    }
    return { value: +clamped.toFixed(3), level: pullTabLevel, label: PULL_TAB_NAMES[pullTabLevel] };
  }

  function releasePullTabAnalog() {
    pullAnalogDragging = false;
    let nearest = 0, bestD = 99;
    PULL_DETENTS.forEach((d, i) => {
      const dist = Math.abs(pullAnalogTarget - d);
      if (dist < bestD) { bestD = dist; nearest = i; }
    });
    pullTabLevel = nearest;
    pullAnalogTarget = PULL_DETENTS[nearest];
    return {
      level: pullTabLevel,
      label: PULL_TAB_NAMES[pullTabLevel],
      snappedValue: pullAnalogTarget,
      note: _pullNote(pullTabLevel),
    };
  }

  function triggerWindowVolvelle() {
    windowModeIdx = (windowModeIdx + 1) % WINDOW_MODES.length;
    volvelleTargetAngle -= (Math.PI * 2) / 3;
    const mode = WINDOW_MODES[windowModeIdx];
    winBackdropMat.map = winBackdropTextures[windowModeIdx];
    winBackdropMat.needsUpdate = true;
    vellumMat.emissive.setHex(mode.vellumEmissive);
    return { mode: mode.id, label: mode.label, note: mode.note };
  }

  function triggerTreeLights() {
    treeLightsOn = !treeLightsOn;
    return {
      on: treeLightsOn,
      note: treeLightsOn
        ? '十字插接纸艺圣诞树点亮啦！烫金星灯在卡纸树冠间闪烁微光。'
        : '圣诞树星灯已轻轻熄灭，只留壁炉与窗光的静谧光影。',
    };
  }

  function triggerCat() {
    catPurrTimer = 3.2;
    return {
      happy: true,
      note: '（呼噜呼噜～）炉前纸艺小橘猫开心地甩甩尾巴：“壁炉前面最暖和，欢迎住进守灯人的纸艺小屋！”',
    };
  }

  function triggerTeaTable() {
    tableBounceTimer = 1.0;
    confettiTimer = 1.8;
    return {
      confettiActive: true,
      note: '轻点圆茶几：微缩“碎纸照片树手办”扬起二十片缤纷彩纸屑旋舞回落，《守灯人手记》也轻轻翻开一页！',
    };
  }

  function triggerClock() {
    clockChimeTimer = 2.6;
    return {
      chiming: true,
      note: '咚——当！右墙纸艺摆钟敲响 23:40 雪夜报时，黄铜纸摆欢快地晃动起来。',
    };
  }

  function triggerStockings() {
    stockingsTimer = 3.2;
    return {
      popped: true,
      note: '壁炉台上的红绿模切圣诞袜轻轻摇晃，从袜口弹出了藏好的手绘拐杖糖与烫金小星星！',
    };
  }

  function toggleLantern(forceState = null) {
    lanternOn = typeof forceState === 'boolean' ? forceState : !lanternOn;
    lanternExtraVel += 1.65;
    return {
      lanternOn,
      modeLabel: lanternOn ? '温暖满室' : '炉火夜读',
      note: lanternOn
        ? '垂挂纸艺提灯重新点亮，暖黄灯晕铺满整面水彩书架与十字星树。'
        : '轻点熄灭垂挂提灯，木屋进入静谧的「炉火夜读」剧场模式，壁炉暖光与窗外极光交相辉映。',
    };
  }

  function setHoverAction(actionId) {
    activeHoverAction = actionId || null;
    return activeHoverAction ? (actionLabels.get(activeHoverAction) || '') : '';
  }

  // 兼容旧版 PopUpStageManager 的 userData.update 钩子
  root.userData.update = (elapsed, popRatio) => {
    update(0.016, elapsed, popRatio);
  };

  // 预上传全部水彩贴图至 GPU，杜绝交互切换首帧掉帧与延迟上传计数波动
  function warmUpTextures(renderer) {
    if (!renderer || typeof renderer.initTexture !== 'function') return;
    for (const tex of winBackdropTextures) renderer.initTexture(tex);
    [
      treeTexDim, treeTexLit, windowFloorDecalTex, contactShadowTex,
      clockFaceTex, clockPendulumTex, stockingTexRed, stockingTexGreen,
      candyGiftTex, starGiftTex,
    ].forEach((t) => renderer.initTexture(t));
  }

  return {
    root,
    exteriorHitBox,
    interactiveMeshes,
    warmUpTextures,
    setHover: (v) => { hoverBoost = v ? 1 : 0; },
    setHoverAction,
    getActionLabel: (id) => actionLabels.get(id) || '',
    setOpenProgress: (t, elapsed = 0) => applyKinematics(t, elapsed),
    getOpenProgress: () => openProgress,
    getPullAnalogValue: () => pullTabAnim,
    setPullTabAnalog,
    releasePullTabAnalog,
    update,
    triggerPullTab,
    triggerWindowVolvelle,
    triggerTreeLights,
    triggerCat,
    triggerTeaTable,
    triggerClock,
    triggerStockings,
    toggleLantern,
    getInteriorState: () => ({
      openProgress: +openProgress.toFixed(3),
      pullTabLevel,
      pullTabLabel: PULL_TAB_NAMES[pullTabLevel],
      pullAnalogValue: +pullTabAnim.toFixed(3),
      windowMode: WINDOW_MODES[windowModeIdx].id,
      windowLabel: WINDOW_MODES[windowModeIdx].label,
      treeLightsOn,
      lanternOn,
      catHappy: catPurrTimer > 0,
      confettiActive: confettiTimer > 0,
      clockChiming: clockChimeTimer > 0,
      stockingsPopped: stockingsTimer > 0,
      hoverAction: activeHoverAction,
      overrideAppliedCount: _overrideTexCache.size,
    }),
  };
}
