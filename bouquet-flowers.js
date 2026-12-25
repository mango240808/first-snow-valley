// 《圣诞书 · 初雪山谷》雪夜电子插花 · 8 种真 3D 植物学实体花冠 + 绿叶骨架 + 手抓双层花纸 + 丝绒燕尾缎带
// 纯原生 Canvas 2D + Three.js + Blender 3D 植物学花冠资产库，100% 离线，零外部库依赖
import { GLTFLoader } from "./vendor/GLTFLoader.js";

export const BOUQUET_STORAGE_KEY = "fsv_cabin_bouquet_v1";

export const WRAP_STYLES = [
  { id: "none", label: "裸束扎", paperColor: null, innerColor: null, ribbonColor: "#7e333b" },
  { id: "pearl", label: "浅香槟纸", paperColor: "#e4d7c1", sheenColor: "#f3eadb", innerColor: "#f7f3eb", ribbonColor: "#8c3d48" },
  { id: "cotton", label: "暖牛皮棉纸", paperColor: "#d3bc9f", sheenColor: "#e6d5bd", innerColor: "#f5efe3", ribbonColor: "#6d2930" },
];

export const FLOWER_CATALOG = [
  {
    id: "burgundy_orchid",
    name: "深酒红洋兰",
    latin: "Phalaenopsis · Velvet",
    note: "炉火边最沉静的丝绒酒红",
    bgTop: "#171114",
    bgBot: "#26181e",
    accent: "#9e2d44",
    stemTint: "#324930",
    hotspot: { x: 0.50, y: 0.44, r: 0.30 },
  },
  {
    id: "coral_zinnia",
    name: "珊瑚粉百日草",
    latin: "Zinnia · Coral Film",
    note: "暖调胶片里的重瓣珊瑚光",
    bgTop: "#1d1514",
    bgBot: "#2f1e1c",
    accent: "#dc7462",
    stemTint: "#3e5638",
    hotspot: { x: 0.50, y: 0.43, r: 0.28 },
  },
  {
    id: "pale_sakura",
    name: "淡粉樱枝",
    latin: "Prunus · Winter Blush",
    note: "雪夜提前醒来的几朵浅樱",
    bgTop: "#15161e",
    bgBot: "#25222e",
    accent: "#eec5cc",
    stemTint: "#5a4236",
    hotspot: { x: 0.50, y: 0.44, r: 0.30 },
  },
  {
    id: "cream_hollyhock",
    name: "奶白蜀葵",
    latin: "Alcea · Warm Cream",
    note: "旧棉纸般温柔的褶皱花杯",
    bgTop: "#191714",
    bgBot: "#2a241d",
    accent: "#f1e8d6",
    stemTint: "#41573b",
    hotspot: { x: 0.50, y: 0.44, r: 0.29 },
  },
  {
    id: "blush_lily",
    name: "柔粉百合",
    latin: "Lilium · Soft Rose",
    note: "舒展反卷的冬夜清香",
    bgTop: "#171319",
    bgBot: "#271e27",
    accent: "#e5a6b2",
    stemTint: "#354d32",
    hotspot: { x: 0.50, y: 0.44, r: 0.30 },
  },
  {
    id: "warm_narcissus",
    name: "暖黄水仙",
    latin: "Narcissus · Candlelight",
    note: "窗台微光里的暖金小盏",
    bgTop: "#171712",
    bgBot: "#272419",
    accent: "#ebd27d",
    stemTint: "#3c5437",
    hotspot: { x: 0.50, y: 0.44, r: 0.28 },
  },
  {
    id: "frost_edelweiss",
    name: "冷白雪绒花",
    latin: "Leontopodium · Snow",
    note: "雪峰寒风里不谢的绒星",
    bgTop: "#101821",
    bgBot: "#1b2937",
    accent: "#e8eef2",
    stemTint: "#4a5e50",
    hotspot: { x: 0.50, y: 0.44, r: 0.28 },
  },
  {
    id: "fir_red_berry",
    name: "冷杉红浆果",
    latin: "Abies · Winter Berry",
    note: "带霜松针与一串暖红冬青",
    bgTop: "#101815",
    bgBot: "#192620",
    accent: "#b83232",
    stemTint: "#284434",
    hotspot: { x: 0.50, y: 0.45, r: 0.30 },
  },
];

const FLOWER_PHOTO_VER = "20261223r39";
const _cutoutCache = new Map();
const _cardCache = new Map();
const _cardOverrideCache = new Map();
const _builtInImgLoaded = new Set();
const _texCache = new WeakMap();
const _headGeoCache = new WeakMap(); // THREE -> Map<flowerId, BufferGeometry>

function getOfflineFlowerAssets() {
  try {
    if (typeof window !== "undefined") {
      if (window.__FSV_FLOWER_ASSETS) return window.__FSV_FLOWER_ASSETS;
      if (window.parent && window.parent !== window && window.parent.__FSV_FLOWER_ASSETS) {
        return window.parent.__FSV_FLOWER_ASSETS;
      }
    }
  } catch (_) {}
  return null;
}

export function getBuiltInFlowerPhotoUrl(id) {
  const inline = getOfflineFlowerAssets();
  if (inline && typeof inline[id] === "string" && inline[id]) return inline[id];
  return `./assets/flowers/${id}.webp?v=${FLOWER_PHOTO_VER}`;
}

export function getBuiltInFlowerCutoutUrl(id) {
  const inline = getOfflineFlowerAssets();
  const key = `${id}_cutout`;
  if (inline && typeof inline[key] === "string" && inline[key]) return inline[key];
  return `./assets/flowers/${id}_cutout.webp?v=${FLOWER_PHOTO_VER}`;
}

// Batch 56-4A: 8 种冬日花材 Blender 真 3D 植物学多瓣花冠 GLB 单例懒加载器（支持离线 base64 内联与线上相对路径）
let _flowers3dPromise = null;
let _flowers3dMap = null;
const _flowers3dListeners = new Set();

function decodeBase64ToBuf(b64) {
  const clean = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function ensure3DFlowerLibrary(THREE) {
  if (_flowers3dMap) return Promise.resolve(_flowers3dMap);
  if (_flowers3dPromise) return _flowers3dPromise;
  const loader = new GLTFLoader();
  const inline = getOfflineFlowerAssets();
  const inlineB64 = inline && typeof inline.flowers3dGlb === "string" ? inline.flowers3dGlb : null;
  const parseFromGltf = (gltf) => {
    const map = new Map();
    for (const child of (gltf.scene.children || [])) {
      if (!child?.name?.startsWith("flower_")) continue;
      const fid = child.name.slice("flower_".length);
      child.traverse((obj) => {
        if (!obj.isMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          m.side = THREE.DoubleSide;
          if (obj.geometry?.attributes?.color) m.vertexColors = true;
          if (m.color) m.color.setHex(0xffffff);
          if (m.normalScale) m.normalScale.set(0.85, 0.85);
          m.needsUpdate = true;
        }
      });
      map.set(fid, child);
    }
    _flowers3dMap = map;
    for (const cb of _flowers3dListeners) {
      try { cb(map); } catch (_) {}
    }
    _flowers3dListeners.clear();
    return map;
  };
  _flowers3dPromise = new Promise((resolve) => {
    if (inlineB64) {
      try {
        loader.parse(decodeBase64ToBuf(inlineB64), "", (gltf) => resolve(parseFromGltf(gltf)), () => resolve(null));
        return;
      } catch (_) {}
    }
    loader.load(
      "./assets/flowers/bouquet_flowers_3d.glb?v=20261225r56b1",
      (gltf) => resolve(parseFromGltf(gltf)),
      undefined,
      () => resolve(null),
    );
  });
  return _flowers3dPromise;
}

function mount3DBotanicalHead(THREE, flowerId, headPivot, {
  headSize = 0.22,
  isVase = false,
  seed = 0.5,
  sharedSpring = null,
  sharedFlutter = null,
  sharedTime = null,
  pTip = null,
  baseHeight = 0.84,
  disposables = [],
} = {}) {
  // 1) 0ms 即刻显示真 3D 实体多瓣花冠兜底（绝无任何一帧 2D 十字纸片！）
  const fallbackGeo = buildFlowerHeadGeometry(THREE, flowerId);
  const fallbackMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpringBend: { value: sharedSpring || new THREE.Vector2(0, 0) },
      uFlutter: sharedFlutter || { value: 0.0 },
      uTime: sharedTime || { value: 0.0 },
      uSeed: { value: seed },
      uTipAnchor: { value: pTip ? pTip.clone() : new THREE.Vector3() },
      uRefHeight: { value: baseHeight },
      uEnvMode: { value: isVase ? 1.0 : 0.0 },
      uExposure: { value: isVase ? 1.06 : 1.12 },
    },
    vertexShader: PETAL_3D_VERT,
    fragmentShader: PETAL_3D_FRAG,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const fallbackMesh = new THREE.Mesh(fallbackGeo, fallbackMat);
  const fbScale = (headSize / 0.30);
  fallbackMesh.scale.setScalar(fbScale);
  fallbackMesh.rotation.z = (seed - 0.5) * 0.5;
  fallbackMesh.renderOrder = 2;
  fallbackMesh.userData.isBloomHead = true;
  fallbackMesh.userData.is3DFlowerHead = true;
  fallbackMesh.userData.noBatch = true;
  headPivot.add(fallbackMesh);
  disposables.push(fallbackMat);

  let disposed = false;
  disposables.push({ dispose: () => { disposed = true; } });

  const upgradeToGlb = (map) => {
    if (disposed || !map || !headPivot.parent) return;
    const tpl = map.get(flowerId);
    if (!tpl) return;
    const clone = tpl.clone(true);
    clone.traverse((node) => {
      if (!node.isMesh) return;
      const srcMats = Array.isArray(node.material) ? node.material : [node.material];
      const clonedMats = srcMats.map((sm) => {
        const cm = sm.clone();
        cm.side = THREE.DoubleSide;
        if (node.geometry?.attributes?.color) cm.vertexColors = true;
        if (isVase) {
          cm.emissive = new THREE.Color(0x302218);
          cm.emissiveIntensity = 0.24;
          cm.envMapIntensity = 1.15;
        } else {
          cm.emissive = new THREE.Color(0x1f1916);
          cm.emissiveIntensity = 0.20;
          cm.envMapIntensity = 1.25;
        }
        disposables.push(cm);
        return cm;
      });
      node.material = Array.isArray(node.material) ? clonedMats : clonedMats[0];
      node.renderOrder = 2;
      node.userData.isBloomHead = true;
      node.userData.is3DFlowerHead = true;
      node.userData.is3DGlbFlower = true;
      node.userData.noBatch = true;
    });
    const glbScale = headSize / 0.22;
    clone.scale.setScalar(glbScale);
    clone.rotation.set(0, 0, (seed - 0.5) * 0.55);
    clone.userData.isBloomHead = true;
    clone.userData.is3DFlowerHead = true;
    clone.userData.is3DGlbFlower = true;
    clone.userData.noBatch = true;
    fallbackMesh.visible = false;
    headPivot.add(clone);
  };

  if (_flowers3dMap) {
    upgradeToGlb(_flowers3dMap);
  } else {
    _flowers3dListeners.add(upgradeToGlb);
    ensure3DFlowerLibrary(THREE);
  }
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ── 轻量 2D 抠图（保留给飞入动画兜底 & 离屏暗房渲染完成前的首帧占位） ──
function drawLeaf2D(g, x, y, len, wid, angle, colA, colB) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const grad = g.createLinearGradient(0, 0, len, 0);
  grad.addColorStop(0, colA);
  grad.addColorStop(1, colB);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.28, -wid, len * 0.72, -wid * 0.72, len, 0);
  g.bezierCurveTo(len * 0.72, wid * 0.72, len * 0.28, wid, 0, 0);
  g.closePath();
  g.fill();
  g.restore();
}

function drawVeinedPetal2D(g, rx, ry, colInner, colMid, colEdge, veinCol = "rgba(255,250,242,0.22)") {
  const grad = g.createRadialGradient(0, ry * 0.25, 4, 0, -ry * 0.12, Math.max(rx, ry) * 1.15);
  grad.addColorStop(0, colInner);
  grad.addColorStop(0.58, colMid);
  grad.addColorStop(1, colEdge);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, ry * 0.55);
  g.bezierCurveTo(-rx * 1.05, ry * 0.15, -rx * 0.92, -ry * 0.85, 0, -ry);
  g.bezierCurveTo(rx * 0.92, -ry * 0.85, rx * 1.05, ry * 0.15, 0, ry * 0.55);
  g.closePath();
  g.fill();
  g.strokeStyle = veinCol;
  g.lineWidth = 1.2;
  for (let v = -1; v <= 1; v++) {
    g.beginPath();
    g.moveTo(0, ry * 0.4);
    g.quadraticCurveTo(v * rx * 0.25, -ry * 0.15, v * rx * 0.34, -ry * 0.76);
    g.stroke();
  }
}

function paintFlower2DFallback(g, id) {
  const cx = 256;
  const cy = 224;
  if (id === "burgundy_orchid") {
    for (const [bx, by, bs, rot] of [[cx - 10, cy + 8, 0.95, -0.15], [cx + 34, cy - 48, 0.76, 0.24]]) {
      g.save();
      g.translate(bx, by);
      g.rotate(rot);
      g.scale(bs, bs);
      for (const ang of [-Math.PI / 2, -Math.PI / 2 + 2.15, -Math.PI / 2 - 2.15]) {
        g.save(); g.rotate(ang); g.translate(0, -34);
        drawVeinedPetal2D(g, 24, 42, "#511122", "#7e1e36", "#a83850");
        g.restore();
      }
      for (const side of [-1, 1]) {
        g.save(); g.rotate(side * 1.12); g.translate(0, -36);
        drawVeinedPetal2D(g, 38, 44, "#440e1c", "#8e243e", "#bf4e66");
        g.restore();
      }
      const lip = g.createRadialGradient(0, 6, 3, 0, 12, 22);
      lip.addColorStop(0, "#ebd082");
      lip.addColorStop(0.55, "#9c3e32");
      lip.addColorStop(1, "#4e1120");
      g.fillStyle = lip;
      g.beginPath(); g.ellipse(0, 10, 14, 18, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    return;
  }
  if (id === "coral_zinnia") {
    g.save(); g.translate(cx, cy);
    for (const L of [
      { n: 16, r: 58, rx: 14, ry: 34, c0: "#9c3832", c1: "#d66454", c2: "#f19b84" },
      { n: 13, r: 42, rx: 12, ry: 26, c0: "#b2433a", c1: "#e27561", c2: "#f7b39d" },
      { n: 10, r: 28, rx: 10, ry: 19, c0: "#c45042", c1: "#ec8970", c2: "#fad0b6" },
    ]) {
      for (let i = 0; i < L.n; i++) {
        g.save(); g.rotate((i / L.n) * Math.PI * 2); g.translate(0, -L.r * 0.62);
        drawVeinedPetal2D(g, L.rx, L.ry, L.c0, L.c1, L.c2);
        g.restore();
      }
    }
    g.fillStyle = "#8a5224"; g.beginPath(); g.arc(0, 0, 19, 0, Math.PI * 2); g.fill();
    g.restore();
    return;
  }
  if (id === "pale_sakura") {
    for (const [bx, by, bs] of [[cx - 46, cy - 16, 0.88], [cx + 46, cy - 24, 0.84], [cx, cy - 52, 0.96], [cx + 12, cy + 28, 0.72]]) {
      g.save(); g.translate(bx, by); g.scale(bs, bs);
      for (let i = 0; i < 5; i++) {
        g.save(); g.rotate((i / 5) * Math.PI * 2 - Math.PI / 2); g.translate(0, -24);
        drawVeinedPetal2D(g, 19, 27, "#d98c9d", "#f3ced6", "#fbf0f2");
        g.restore();
      }
      g.fillStyle = "#b7586c"; g.beginPath(); g.arc(0, 0, 5.5, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    return;
  }
  if (id === "cream_hollyhock") {
    for (const [bx, by, bs] of [[cx - 10, cy + 4, 0.96], [cx + 28, cy - 64, 0.72]]) {
      g.save(); g.translate(bx, by); g.scale(bs, bs);
      for (let i = 0; i < 5; i++) {
        g.save(); g.rotate((i / 5) * Math.PI * 2 - Math.PI / 2); g.translate(0, -34);
        drawVeinedPetal2D(g, 36, 44, "#d8c39b", "#f0e7d5", "#faf6ec");
        g.restore();
      }
      g.fillStyle = "#d9b766"; g.beginPath(); g.arc(0, 0, 15, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    return;
  }
  if (id === "blush_lily") {
    g.save(); g.translate(cx, cy);
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate((i / 6) * Math.PI * 2 - Math.PI / 2); g.translate(0, -48);
      drawVeinedPetal2D(g, 24, 56, "#c26c80", "#e6a9b6", "#f8e4e8");
      g.restore();
    }
    g.restore();
    return;
  }
  if (id === "warm_narcissus") {
    for (const [bx, by, bs] of [[cx - 14, cy + 4, 0.94], [cx + 34, cy - 42, 0.78]]) {
      g.save(); g.translate(bx, by); g.scale(bs, bs);
      for (let i = 0; i < 6; i++) {
        g.save(); g.rotate((i / 6) * Math.PI * 2); g.translate(0, -34);
        drawVeinedPetal2D(g, 21, 38, "#e6dba8", "#f6f0dc", "#fcf9ef");
        g.restore();
      }
      g.fillStyle = "#ebb238"; g.beginPath(); g.arc(0, 0, 19, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    return;
  }
  if (id === "frost_edelweiss") {
    for (const [bx, by, bs] of [[cx, cy - 10, 0.98], [cx - 50, cy + 20, 0.65], [cx + 50, cy + 12, 0.62]]) {
      g.save(); g.translate(bx, by); g.scale(bs, bs);
      for (let i = 0; i < 9; i++) {
        g.save(); g.rotate((i / 9) * Math.PI * 2); g.translate(0, -34);
        drawVeinedPetal2D(g, 13, 40, "#bcc6ce", "#dfe6eb", "#f4f7f9");
        g.restore();
      }
      g.fillStyle = "#d9bc68"; g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    return;
  }
  // fir_red_berry
  for (let i = 0; i < 16; i++) {
    const u = i / 15;
    const py = 330 - u * 200;
    drawLeaf2D(g, cx, py, 64, 10, -2.5, "#1f3c2d", "#3f654e");
    drawLeaf2D(g, cx, py, 64, 10, -0.6, "#1f3c2d", "#3f654e");
  }
  for (const [bx, by, br] of [[cx - 24, cy, 12], [cx - 8, cy - 14, 11], [cx + 22, cy + 24, 12], [cx + 12, cy - 52, 11]]) {
    g.fillStyle = "#b82528"; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
  }
}

export function getFlowerCutoutCanvas(id) {
  if (_cutoutCache.has(id)) return _cutoutCache.get(id);
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 512);
  paintFlower2DFallback(g, id);
  _cutoutCache.set(id, c);
  return c;
}

export function setFlowerCardUrlOverride(id, dataUrl) {
  if (id && dataUrl) _cardOverrideCache.set(id, dataUrl);
}

export function getFlowerAlbumCardUrl(id) {
  // 优先使用外部覆写或 Cycles 光追棚拍暗房植物写真（assets/flowers/<id>.webp）
  if (_cardOverrideCache.has(id)) return _cardOverrideCache.get(id);
  const isBuiltIn = FLOWER_CATALOG.some((f) => f.id === id);
  if (isBuiltIn) {
    return getBuiltInFlowerPhotoUrl(id);
  }
  if (_cardCache.has(id)) return _cardCache.get(id);
  const spec = FLOWER_CATALOG.find((f) => f.id === id) || FLOWER_CATALOG[0];
  const w = 420;
  const h = 520;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");

  const bg = g.createLinearGradient(0, 0, w * 0.4, h);
  bg.addColorStop(0, spec.bgTop);
  bg.addColorStop(1, spec.bgBot);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const spot = g.createRadialGradient(w * 0.50, h * 0.44, 16, w * 0.50, h * 0.44, w * 0.52);
  spot.addColorStop(0, "rgba(255, 240, 214, 0.16)");
  spot.addColorStop(1, "rgba(0, 0, 0, 0)");
  g.fillStyle = spot;
  g.fillRect(0, 0, w, h);

  const cutout = getFlowerCutoutCanvas(id);
  g.drawImage(cutout, 18, 42, 384, 384);

  const vig = g.createRadialGradient(w * 0.5, h * 0.46, w * 0.24, w * 0.5, h * 0.48, w * 0.78);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(6,4,3,0.56)");
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);

  // 注意：不再在图片底部写死文字，彻底避免图片裁剪导致的拉丁名截断和与下方元信息重复
  const url = c.toDataURL("image/png");
  _cardCache.set(id, url);
  return url;
}

// ── 用户自传抠图花朵内存注册表（支持离线 dataURL 持久化） ──
const _customFlowerCanvases = new Map();
const _customFlowerDataUrls = new Map();
const _texCacheMaps = new Set();

export function isCustomFlowerId(id) {
  return typeof id === "string" && id.startsWith("custom_");
}

export function registerCustomFlower(id, cutoutCanvas, compactDataUrl = "") {
  if (!id || !cutoutCanvas) return;
  _customFlowerCanvases.set(id, cutoutCanvas);
  if (compactDataUrl) _customFlowerDataUrls.set(id, compactDataUrl);
  for (const map of _texCacheMaps) {
    if (map.has(id)) {
      map.get(id).dispose?.();
      map.delete(id);
    }
  }
}

export function getCustomFlowerDataUrl(id) {
  return _customFlowerDataUrls.get(id) || "";
}

export function getFlowerCutoutForFly(id) {
  if (_customFlowerCanvases.has(id)) return _customFlowerCanvases.get(id);
  return getFlowerCutoutCanvas(id);
}

export function getFlowerCutoutUrlForFly(id) {
  if (_customFlowerCanvases.has(id)) {
    return _customFlowerCanvases.get(id).toDataURL("image/png");
  }
  if (FLOWER_CATALOG.some((f) => f.id === id)) {
    return getBuiltInFlowerCutoutUrl(id);
  }
  return getFlowerCutoutCanvas(id).toDataURL("image/png");
}

function hydrateBuiltInCutoutCanvas(id, targetCanvas) {
  if (_builtInImgLoaded.has(id) || typeof Image === "undefined") return;
  _builtInImgLoaded.add(id);
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    const g = targetCanvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    g.drawImage(img, 0, 0, targetCanvas.width, targetCanvas.height);
    for (const map of _texCacheMaps) {
      for (const tex of map.values()) {
        if (tex.image === targetCanvas) tex.needsUpdate = true;
      }
    }
  };
  img.onerror = () => {
    _builtInImgLoaded.delete(id);
  };
  img.src = getBuiltInFlowerCutoutUrl(id);
}

function createCanvasFromDataUrl(dataUrl) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const img = new Image();
  img.onload = () => {
    const g = c.getContext("2d");
    g.clearRect(0, 0, 256, 256);
    g.drawImage(img, 0, 0, 256, 256);
    for (const map of _texCacheMaps) {
      for (const tex of map.values()) {
        if (tex.image === c) tex.needsUpdate = true;
      }
    }
  };
  img.src = dataUrl;
  return c;
}

export function getFlowerThreeTexture(THREE, id) {
  let map = _texCache.get(THREE);
  if (!map) {
    map = new Map();
    _texCache.set(THREE, map);
    _texCacheMaps.add(map);
  }
  if (map.has(id)) return map.get(id);
  let srcCanvas = _customFlowerCanvases.get(id);
  if (!srcCanvas && _customFlowerDataUrls.has(id)) {
    srcCanvas = createCanvasFromDataUrl(_customFlowerDataUrls.get(id));
    _customFlowerCanvases.set(id, srcCanvas);
  }
  if (!srcCanvas) {
    srcCanvas = getFlowerCutoutCanvas(id);
    if (FLOWER_CATALOG.some((f) => f.id === id)) {
      hydrateBuiltInCutoutCanvas(id, srcCanvas);
    }
  }
  const tex = new THREE.CanvasTexture(srcCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  map.set(id, tex);
  return tex;
}

// ── 窗台窄口玻璃花瓶外廓与内壁安全半径（平滑曲线单一真相源，兼容原审计红线） ──
export const VASE_PROFILE = [
  [0.001, 0.000],
  [0.036, 0.001],
  [0.041, 0.008],
  [0.049, 0.034],
  [0.054, 0.072],
  [0.053, 0.106],
  [0.042, 0.136],
  [0.029, 0.162],
  [0.022, 0.182],
  [0.0235, 0.198],
  [0.0265, 0.210],
  [0.0252, 0.214],
];

// 生成 44 点平滑花瓶双壁闭合旋转剖面（外壁 → 卷唇口 → 内壁 → 加厚玻璃底），彻底消除多边形棱角
export function getSmoothVaseProfilePoints(THREE, { wallThickness = 0.0028, baseThickness = 0.011 } = {}) {
  const outerCtrl = VASE_PROFILE.map(([r, y]) => new THREE.Vector2(r, y));
  const outerCurve = new THREE.SplineCurve(outerCtrl);
  const outerSamples = outerCurve.getPoints(38);
  // 确保底部中心贴紧 y=0
  outerSamples[0].set(0.0005, 0.0);

  const lipTop = outerSamples[outerSamples.length - 1];
  const innerSamples = [];
  // 卷唇圆角过渡（外缘 -> 顶峰 -> 内缘）
  innerSamples.push(new THREE.Vector2(lipTop.x - wallThickness * 0.45, lipTop.y + 0.0014));
  innerSamples.push(new THREE.Vector2(Math.max(0.014, lipTop.x - wallThickness), lipTop.y - 0.0006));

  // 自上而下沿内壁采样回瓶底
  for (let i = outerSamples.length - 2; i >= 3; i--) {
    const p = outerSamples[i];
    if (p.y <= baseThickness + 0.004) continue;
    const thick = p.y < 0.045 ? wallThickness * 1.35 : wallThickness;
    const ir = Math.max(0.012, p.x - thick);
    innerSamples.push(new THREE.Vector2(ir, p.y));
  }
  // 实心加厚玻璃底面内凹弧
  innerSamples.push(new THREE.Vector2(0.024, baseThickness + 0.002));
  innerSamples.push(new THREE.Vector2(0.0005, baseThickness));

  return [...outerSamples, ...innerSamples];
}

export function getVaseOuterRadius(y) {
  if (y <= VASE_PROFILE[0][1]) return VASE_PROFILE[0][0];
  const last = VASE_PROFILE[VASE_PROFILE.length - 1];
  if (y >= last[1]) return last[0];
  for (let i = 0; i < VASE_PROFILE.length - 1; i++) {
    const [r0, y0] = VASE_PROFILE[i];
    const [r1, y1] = VASE_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / Math.max(1e-6, y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return last[0];
}

export function getVaseInnerRadius(y) {
  return Math.max(0.008, getVaseOuterRadius(y) - 0.0028);
}

// ============================================================================
// 真 3D 程序化立体花冠构建库（带顶点色渐变、边缘柔卷、花萼、雄蕊与浆果）
// 坐标系：花冠基部（花托连接点）在原点 (0,0,0)，正面花面朝向 +Z，茎沿 -Y 接入
// ============================================================================

function mergePartGeometries(THREE, parts) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of parts) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const sssAttr = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of parts) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const col = g.attributes.color;
    const sss = g.attributes.aSss;
    const count = pos.count;
    for (let i = 0; i < count; i++) {
      const vi = (vOffset + i) * 3;
      positions[vi] = pos.getX(i);
      positions[vi + 1] = pos.getY(i);
      positions[vi + 2] = pos.getZ(i);
      normals[vi] = norm ? norm.getX(i) : 0;
      normals[vi + 1] = norm ? norm.getY(i) : 0;
      normals[vi + 2] = norm ? norm.getZ(i) : 1;
      colors[vi] = col ? col.getX(i) : 1;
      colors[vi + 1] = col ? col.getY(i) : 1;
      colors[vi + 2] = col ? col.getZ(i) : 1;
      sssAttr[vOffset + i] = sss ? sss.getX(i) : 0.45;
    }
    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) {
        indices[iOffset + i] = idxArr[i] + vOffset;
      }
      iOffset += idxArr.length;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += count;
    }
    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("aSss", new THREE.BufferAttribute(sssAttr, 1));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function stampColorAndSss(THREE, geo, colorFn, sssFn) {
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const sss = new Float32Array(pos.count);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    colorFn(i, pos.getX(i), pos.getY(i), pos.getZ(i), tmp);
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
    sss[i] = sssFn ? sssFn(i, pos.getX(i), pos.getY(i), pos.getZ(i)) : 0.45;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.setAttribute("aSss", new THREE.BufferAttribute(sss, 1));
  return geo;
}

// 通用雕刻 3D 植物花瓣（基部在原点，沿 +Y 生长，+Z 朝前，带横纵弧度、反卷、波浪缘与脉纹微隆）
function makeSculptedPetal(THREE, {
  length = 0.14,
  width = 0.08,
  segU = 6,
  segV = 7,
  cupDepth = 0.022,
  tipCurl = -0.018,
  basePitch = 0.35,
  ruffleAmp = 0.0,
  ruffleFreq = 4.0,
  notchDepth = 0.0,
  tipPointiness = 0.72,
  roundness = 0.72,
  colBase = "#521426",
  colMid = "#8c223c",
  colTip = "#be4a62",
  sssStrength = 0.72,
} = {}) {
  const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const c0 = new THREE.Color(colBase);
  const c1 = new THREE.Color(colMid);
  const c2 = new THREE.Color(colTip);
  const cols = new Float32Array(pos.count * 3);
  const sss = new Float32Array(pos.count);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) * 2 - 1; // -1..1
    const v = uv.getY(i);         // 0..1 (base -> tip)
    const au = Math.abs(u);

    // 花瓣轮廓宽度曲线（支持高圆润度匙形/蝶翼瓣与修长尖瓣）
    const wProfile = Math.pow(Math.sin(Math.pow(v, tipPointiness) * Math.PI), roundness);
    const x = u * (width * 0.5) * Math.max(0.08 * (1 - v), wProfile);

    // 樱花尖端微缺口或圆瓣顶缘弧收
    let y = v * length;
    if (roundness < 0.56 && v > 0.72) {
      // 圆润蝶翼/匙形瓣顶端弧线修圆，避免尖棱角
      const tipT = (v - 0.72) / 0.28;
      y -= (u * u) * length * 0.14 * tipT;
    }
    if (notchDepth > 0 && v > 0.75) {
      const tipBand = (v - 0.75) / 0.25;
      y -= (1 - Math.min(1, au * 2.4)) * notchDepth * length * tipBand;
    }

    // 纵向杯弧 + 尖端优雅反卷 + 横向兜杯 + 边缘荷叶波浪 + 中肋微隆
    const archZ = Math.sin(v * Math.PI * 0.88) * cupDepth + Math.pow(v, 2.3) * tipCurl;
    const crossCup = (u * u) * width * 0.18 * Math.sin(v * Math.PI);
    const midrib = (1 - Math.min(1, au * 3.5)) * width * 0.045 * Math.sin(v * Math.PI);
    const ruffle = ruffleAmp > 0
      ? Math.sin(u * Math.PI * ruffleFreq + v * 2.0) * ruffleAmp * Math.pow(v, 1.5) * (0.35 + 0.65 * au)
      : 0;
    const z = archZ + crossCup - midrib + ruffle;

    pos.setXYZ(i, x, y, z);

    // 基部暗喉 -> 中部主色 -> 尖端/边缘微亮薄透
    if (v < 0.45) {
      tmp.copy(c0).lerp(c1, v / 0.45);
    } else {
      tmp.copy(c1).lerp(c2, (v - 0.45) / 0.55);
    }
    // 细微花脉明暗起伏
    const vein = 0.96 + 0.04 * Math.cos(u * Math.PI * 5.0);
    tmp.multiplyScalar(vein);
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
    sss[i] = sssStrength * (0.28 + 0.72 * Math.max(v, au * 0.85));
  }

  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.setAttribute("aSss", new THREE.BufferAttribute(sss, 1));
  // 默认绕 X 轴向前展开（花冠面朝 +Z）
  geo.rotateX(basePitch);
  geo.computeVertexNormals();
  return geo;
}

// 通用绿色立体花托/萼片底（消除花底黑洞穿帮）
function addCalyxParts(THREE, parts, { radius = 0.022, height = 0.032, sepals = 5, col = "#355331", zOffset = -0.012 } = {}) {
  const cup = new THREE.ConeGeometry(radius, height, 7, 1, false);
  cup.rotateX(-Math.PI * 0.5);
  cup.translate(0, 0, zOffset - height * 0.35);
  const c0 = new THREE.Color("#233a20");
  const c1 = new THREE.Color(col);
  stampColorAndSss(THREE, cup, (_, x, y, z, out) => {
    out.copy(c0).lerp(c1, THREE.MathUtils.clamp((z - (zOffset - height)) / height, 0, 1));
  }, () => 0.16);
  parts.push(cup);

  for (let i = 0; i < sepals; i++) {
    const a = (i / sepals) * Math.PI * 2 + 0.25;
    const sep = makeSculptedPetal(THREE, {
      length: radius * 2.1,
      width: radius * 0.85,
      segU: 2,
      segV: 3,
      cupDepth: -radius * 0.28,
      tipCurl: -radius * 0.35,
      basePitch: 0.72,
      tipPointiness: 0.55,
      colBase: "#243b21",
      colMid: col,
      colTip: "#4d7044",
      sssStrength: 0.24,
    });
    sep.rotateZ(a);
    sep.translate(0, 0, zOffset);
    parts.push(sep);
  }
}

function transformAndPush(parts, geo, { rx = 0, ry = 0, rz = 0, tx = 0, ty = 0, tz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  if (tx || ty || tz) geo.translate(tx, ty, tz);
  geo.computeVertexNormals();
  parts.push(geo);
}

// ── 8 种专属 3D 植物花冠几何体（归一化视觉直径约 0.34~0.40 单位，供工坊/窗台按比例缩放） ──
function buildFlowerHeadGeometry(THREE, flowerId) {
  let cache = _headGeoCache.get(THREE);
  if (!cache) {
    cache = new Map();
    _headGeoCache.set(THREE, cache);
  }
  if (cache.has(flowerId)) return cache.get(flowerId);

  const parts = [];

  if (flowerId === "burgundy_orchid") {
    // 主花 + 侧上副花（真实蝴蝶兰花序）
    const blooms = [
      { tx: -0.012, ty: -0.015, tz: 0.012, rx: -0.06, ry: -0.10, rz: -0.12, sc: 1.0 },
      { tx: 0.088, ty: 0.082, tz: -0.024, rx: -0.14, ry: 0.22, rz: 0.18, sc: 0.74 },
    ];
    for (const b of blooms) {
      const sub = [];
      addCalyxParts(THREE, sub, { radius: 0.018, height: 0.028, sepals: 3, col: "#354c30", zOffset: -0.016 });
      // 后三萼片（优雅微圆卵形）
      for (const ang of [0, 2.14, -2.14]) {
        const p = makeSculptedPetal(THREE, {
          length: 0.122, width: 0.072, segU: 6, segV: 7,
          cupDepth: 0.018, tipCurl: -0.022, basePitch: 0.22, tipPointiness: 0.80, roundness: 0.52,
          colBase: "#3b0a18", colMid: "#6f1630", colTip: "#a0304a", sssStrength: 0.76,
        });
        p.rotateZ(ang);
        p.translate(0, 0, -0.006);
        sub.push(p);
      }
      // 两侧宽圆蝶翼花瓣（高细分柔圆弧缘）
      for (const side of [-1, 1]) {
        const p = makeSculptedPetal(THREE, {
          length: 0.136, width: 0.126, segU: 7, segV: 7,
          cupDepth: 0.026, tipCurl: -0.020, basePitch: 0.34, ruffleAmp: 0.005, ruffleFreq: 3.0,
          tipPointiness: 0.88, roundness: 0.44,
          colBase: "#3a0916", colMid: "#821d38", colTip: "#be4862", sssStrength: 0.82,
        });
        p.rotateZ(side * 1.18);
        p.translate(0, 0.004, 0.004);
        sub.push(p);
      }
      // 中央暖金丝绒唇瓣（三裂圆润立体舌）
      const lip = makeSculptedPetal(THREE, {
        length: 0.068, width: 0.056, segU: 5, segV: 5,
        cupDepth: 0.024, tipCurl: 0.012, basePitch: 0.76, tipPointiness: 0.84, roundness: 0.48,
        colBase: "#f2cf78", colMid: "#b5523c", colTip: "#591122", sssStrength: 0.58,
      });
      lip.rotateZ(Math.PI);
      lip.translate(0, 0.006, 0.016);
      sub.push(lip);

      // 蕊柱小珠
      const colBulb = new THREE.SphereGeometry(0.015, 7, 6);
      colBulb.scale(0.95, 1.15, 1.0);
      colBulb.translate(0, 0.005, 0.020);
      stampColorAndSss(THREE, colBulb, (_, __, y, ___, out) => {
        out.set(y > 0.006 ? "#f6dda0" : "#c77d48");
      }, () => 0.35);
      sub.push(colBulb);

      const mergedSub = mergePartGeometries(THREE, sub);
      transformAndPush(parts, mergedSub, {
        rx: b.rx, ry: b.ry, rz: b.rz, tx: b.tx, ty: b.ty, tz: b.tz, sx: b.sc, sy: b.sc, sz: b.sc,
      });
    }
  } else if (flowerId === "coral_zinnia") {
    // 4 层重瓣珊瑚粉百日草（42 枚立体匙形卷瓣 + 凸起金蕊花盘）
    addCalyxParts(THREE, parts, { radius: 0.030, height: 0.036, sepals: 6, col: "#3c5834", zOffset: -0.016 });
    const layers = [
      { n: 14, len: 0.146, wid: 0.044, pitch: 0.24, z: -0.004, c0: "#942f2a", c1: "#d45d4d", c2: "#f09981", curl: -0.024 },
      { n: 12, len: 0.118, wid: 0.040, pitch: 0.44, z: 0.006, c0: "#a63a32", c1: "#e06e5a", c2: "#f6b097", curl: -0.014 },
      { n: 10, len: 0.088, wid: 0.034, pitch: 0.68, z: 0.016, c0: "#ba473a", c1: "#ea8169", c2: "#fac8ac", curl: -0.005 },
      { n: 6, len: 0.056, wid: 0.026, pitch: 0.96, z: 0.024, c0: "#cc5c42", c1: "#f19b78", c2: "#fce0bc", curl: 0.004 },
    ];
    layers.forEach((L, li) => {
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * Math.PI * 2 + li * 0.29;
        const p = makeSculptedPetal(THREE, {
          length: L.len, width: L.wid, segU: 4, segV: 5,
          cupDepth: 0.014, tipCurl: L.curl, basePitch: L.pitch, tipPointiness: 0.78, roundness: 0.48,
          colBase: L.c0, colMid: L.c1, colTip: L.c2, sssStrength: 0.74,
        });
        p.rotateZ(a);
        p.translate(0, 0, L.z);
        parts.push(p);
      }
    });
    // 中心凸起焦糖花盘 + 环绕小金蕊
    const dome = new THREE.SphereGeometry(0.038, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58);
    dome.rotateX(Math.PI * 0.5);
    dome.translate(0, 0, 0.014);
    stampColorAndSss(THREE, dome, (_, x, y, z, out) => {
      const r = Math.hypot(x, y) / 0.038;
      out.set(r < 0.52 ? "#59351c" : "#d9993c");
    }, () => 0.25);
    parts.push(dome);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const dot = new THREE.SphereGeometry(0.0075, 5, 4);
      dot.translate(Math.cos(a) * 0.032, Math.sin(a) * 0.032, 0.036);
      stampColorAndSss(THREE, dot, (_, __, ___, ____, out) => out.set("#fbe094"), () => 0.45);
      parts.push(dot);
    }
  } else if (flowerId === "pale_sakura") {
    // 细褐分枝 + 4 朵朝向各异的 5 瓣樱花（带樱花缺口与细金雄蕊）+ 2 枚未绽粉苞
    const twigSpecs = [
      [new THREE.Vector3(0, -0.05, -0.02), new THREE.Vector3(-0.075, 0.045, -0.01)],
      [new THREE.Vector3(0, -0.03, -0.015), new THREE.Vector3(0.082, 0.062, -0.015)],
      [new THREE.Vector3(0, -0.02, -0.01), new THREE.Vector3(0.008, 0.115, 0.0)],
    ];
    for (const [a, b] of twigSpecs) {
      const curve = new THREE.LineCurve3(a, b);
      const tg = new THREE.TubeGeometry(curve, 5, 0.0055, 5, false);
      stampColorAndSss(THREE, tg, (_, __, ___, ____, out) => out.set("#573d31"), () => 0.08);
      parts.push(tg);
    }
    const blossoms = [
      { tx: 0.006, ty: 0.102, tz: 0.012, rx: -0.10, ry: 0.04, rz: 0.12, sc: 0.94 },
      { tx: -0.078, ty: 0.034, tz: 0.004, rx: -0.14, ry: -0.34, rz: -0.25, sc: 0.86 },
      { tx: 0.082, ty: 0.048, tz: 0.002, rx: -0.12, ry: 0.36, rz: 0.22, sc: 0.82 },
      { tx: -0.008, ty: -0.024, tz: 0.028, rx: 0.18, ry: -0.08, rz: 0.38, sc: 0.78 },
    ];
    for (const bl of blossoms) {
      const sub = [];
      addCalyxParts(THREE, sub, { radius: 0.012, height: 0.022, sepals: 5, col: "#6d3b42", zOffset: -0.010 });
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const p = makeSculptedPetal(THREE, {
          length: 0.082, width: 0.056, segU: 4, segV: 4,
          cupDepth: 0.016, tipCurl: -0.006, basePitch: 0.42, notchDepth: 0.16,
          colBase: "#d67d92", colMid: "#f4cfd8", colTip: "#fdf4f6", sssStrength: 0.85,
        });
        p.rotateZ(ang);
        sub.push(p);
      }
      // 7 根立起细金雄蕊
      for (let k = 0; k < 7; k++) {
        const ka = (k / 7) * Math.PI * 2;
        const anther = new THREE.SphereGeometry(0.0055, 5, 4);
        anther.translate(Math.cos(ka) * 0.018, Math.sin(ka) * 0.018, 0.026);
        stampColorAndSss(THREE, anther, (_, __, ___, ____, out) => out.set("#f2cf7e"), () => 0.4);
        sub.push(anther);
      }
      const center = new THREE.SphereGeometry(0.010, 6, 5);
      center.translate(0, 0, 0.012);
      stampColorAndSss(THREE, center, (_, __, ___, ____, out) => out.set("#b34d64"), () => 0.3);
      sub.push(center);

      const m = mergePartGeometries(THREE, sub);
      transformAndPush(parts, m, {
        rx: bl.rx, ry: bl.ry, rz: bl.rz, tx: bl.tx, ty: bl.ty, tz: bl.tz, sx: bl.sc, sy: bl.sc, sz: bl.sc,
      });
    }
    // 2 颗小樱花苞
    for (const [bx, by, bz] of [[-0.048, 0.095, -0.006], [0.056, -0.018, 0.004]]) {
      const bud = new THREE.SphereGeometry(0.018, 7, 6);
      bud.scale(0.85, 1.25, 0.85);
      bud.translate(bx, by, bz);
      stampColorAndSss(THREE, bud, (_, __, y, ___, out) => out.set(y > by ? "#f1bbc7" : "#c5687d"), () => 0.65);
      parts.push(bud);
    }
  } else if (flowerId === "cream_hollyhock") {
    // 2 朵丝绸荷叶边褶皱大花杯（旧棉纸暖白 + 鹅黄雌雄蕊柱）
    const cups = [
      { tx: -0.012, ty: -0.012, tz: 0.010, rx: -0.08, ry: -0.08, rz: -0.10, sc: 1.02 },
      { tx: 0.068, ty: 0.098, tz: -0.026, rx: -0.22, ry: 0.24, rz: 0.20, sc: 0.72 },
    ];
    for (const cp of cups) {
      const sub = [];
      addCalyxParts(THREE, sub, { radius: 0.024, height: 0.032, sepals: 5, col: "#445e3c", zOffset: -0.014 });
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + 0.14;
        const p = makeSculptedPetal(THREE, {
          length: 0.138, width: 0.128, segU: 6, segV: 5,
          cupDepth: 0.036, tipCurl: -0.010, basePitch: 0.56,
          ruffleAmp: 0.014, ruffleFreq: 4.5, tipPointiness: 0.82,
          colBase: "#d6ba78", colMid: "#efe6d3", colTip: "#fbf8f0", sssStrength: 0.86,
        });
        p.rotateZ(ang);
        sub.push(p);
      }
      // 立体中心花蕊柱
      const col = new THREE.CylinderGeometry(0.010, 0.018, 0.056, 7, 1);
      col.rotateX(Math.PI * 0.5);
      col.translate(0, 0, 0.032);
      stampColorAndSss(THREE, col, (_, __, ___, z, out) => {
        out.set(z > 0.04 ? "#f0d484" : "#c8a354");
      }, () => 0.42);
      sub.push(col);

      const m = mergePartGeometries(THREE, sub);
      transformAndPush(parts, m, {
        rx: cp.rx, ry: cp.ry, rz: cp.rz, tx: cp.tx, ty: cp.ty, tz: cp.tz, sx: cp.sc, sy: cp.sc, sz: cp.sc,
      });
    }
  } else if (flowerId === "blush_lily") {
    // 6 枚舒展优雅反卷尖瓣（3 内 3 外）+ 6 根弧弯焦糖花药雄蕊
    addCalyxParts(THREE, parts, { radius: 0.018, height: 0.042, sepals: 3, col: "#3c5938", zOffset: -0.022 });
    for (let i = 0; i < 6; i++) {
      const inner = i % 2 === 1;
      const ang = (i / 6) * Math.PI * 2;
      const p = makeSculptedPetal(THREE, {
        length: inner ? 0.168 : 0.176,
        width: inner ? 0.072 : 0.062,
        segU: 4, segV: 6,
        cupDepth: 0.034, tipCurl: -0.052, basePitch: inner ? 0.62 : 0.54,
        ruffleAmp: 0.005, ruffleFreq: 3.0, tipPointiness: 0.58,
        colBase: "#b5566e", colMid: "#e6a4b3", colTip: "#f8e8ec", sssStrength: 0.84,
      });
      p.rotateZ(ang);
      p.translate(0, 0, inner ? 0.006 : 0.0);
      parts.push(p);
    }
    // 6 根修长雄蕊丝 + 红褐花药
    for (let k = 0; k < 6; k++) {
      const ka = (k / 6) * Math.PI * 2 + 0.32;
      const ex = Math.cos(ka) * 0.056;
      const ey = Math.sin(ka) * 0.056;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0, 0.008),
        new THREE.Vector3(ex * 0.45, ey * 0.45, 0.064),
        new THREE.Vector3(ex, ey, 0.098),
      );
      const fil = new THREE.TubeGeometry(curve, 6, 0.0026, 4, false);
      stampColorAndSss(THREE, fil, (_, __, ___, ____, out) => out.set("#e2e5cf"), () => 0.4);
      parts.push(fil);

      const anther = new THREE.SphereGeometry(0.010, 6, 5);
      anther.scale(1.65, 0.62, 0.62);
      anther.rotateZ(ka + Math.PI * 0.5);
      anther.translate(ex, ey, 0.100);
      stampColorAndSss(THREE, anther, (_, __, ___, ____, out) => out.set("#7d381e"), () => 0.22);
      parts.push(anther);
    }
  } else if (flowerId === "warm_narcissus") {
    // 2 朵暖金小盏水仙（6 枚象牙白星瓣 + 独立立体波浪边暖金副冠杯）
    const heads = [
      { tx: -0.016, ty: -0.014, tz: 0.012, rx: -0.08, ry: -0.14, rz: -0.12, sc: 0.98 },
      { tx: 0.078, ty: 0.072, tz: -0.022, rx: -0.18, ry: 0.28, rz: 0.24, sc: 0.78 },
    ];
    for (const h of heads) {
      const sub = [];
      addCalyxParts(THREE, sub, { radius: 0.016, height: 0.032, sepals: 3, col: "#4c5c3b", zOffset: -0.016 });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const p = makeSculptedPetal(THREE, {
          length: 0.118, width: 0.056, segU: 4, segV: 4,
          cupDepth: 0.012, tipCurl: -0.012, basePitch: 0.24 + (i % 2) * 0.07, tipPointiness: 0.62,
          colBase: "#e8dca6", colMid: "#f6f0dc", colTip: "#fdfbf2", sssStrength: 0.84,
        });
        p.rotateZ(ang);
        sub.push(p);
      }
      // 立体暖金副冠杯（带微褶杯沿）
      const cup = new THREE.CylinderGeometry(0.038, 0.020, 0.044, 14, 3, true);
      const cp = cup.attributes.position;
      for (let vi = 0; vi < cp.count; vi++) {
        const x = cp.getX(vi);
        const y = cp.getY(vi);
        const z = cp.getZ(vi);
        const topRatio = (y + 0.022) / 0.044;
        const a = Math.atan2(z, x);
        const wave = 1 + Math.sin(a * 7.0) * 0.12 * topRatio;
        cp.setXYZ(vi, x * wave, y, z * wave);
      }
      cup.rotateX(Math.PI * 0.5);
      cup.translate(0, 0, 0.024);
      cup.computeVertexNormals();
      stampColorAndSss(THREE, cup, (_, __, ___, z, out) => {
        const t = THREE.MathUtils.clamp((z - 0.002) / 0.044, 0, 1);
        out.set("#bf6214").lerp(new THREE.Color("#f5c644"), t);
      }, () => 0.68);
      sub.push(cup);

      const core = new THREE.SphereGeometry(0.015, 6, 5);
      core.translate(0, 0, 0.016);
      stampColorAndSss(THREE, core, (_, __, ___, ____, out) => out.set("#e29622"), () => 0.4);
      sub.push(core);

      const m = mergePartGeometries(THREE, sub);
      transformAndPush(parts, m, {
        rx: h.rx, ry: h.ry, rz: h.rz, tx: h.tx, ty: h.ty, tz: h.tz, sx: h.sc, sy: h.sc, sz: h.sc,
      });
    }
  } else if (flowerId === "frost_edelweiss") {
    // 1 主星 + 2 侧星冷白雪绒花（绒白星状苞片 + 鹅黄绒球花心）
    const stars = [
      { tx: 0.0, ty: 0.024, tz: 0.010, rx: -0.06, ry: 0.0, rz: 0.0, sc: 1.0 },
      { tx: -0.088, ty: -0.022, tz: -0.014, rx: -0.14, ry: -0.36, rz: -0.22, sc: 0.66 },
      { tx: 0.086, ty: -0.010, tz: -0.016, rx: -0.12, ry: 0.34, rz: 0.20, sc: 0.64 },
    ];
    for (const st of stars) {
      const sub = [];
      addCalyxParts(THREE, sub, { radius: 0.016, height: 0.024, sepals: 5, col: "#546958", zOffset: -0.012 });
      const nBracts = 10;
      for (let i = 0; i < nBracts; i++) {
        const ang = (i / nBracts) * Math.PI * 2 + (i % 2) * 0.09;
        const p = makeSculptedPetal(THREE, {
          length: 0.118 * (i % 2 === 0 ? 1.04 : 0.84),
          width: 0.036,
          segU: 3, segV: 4,
          cupDepth: 0.014, tipCurl: -0.018, basePitch: 0.22 + (i % 2) * 0.16,
          tipPointiness: 0.56,
          colBase: "#adb9c2", colMid: "#dde5eb", colTip: "#f5f8fa", sssStrength: 0.66,
        });
        p.rotateZ(ang);
        sub.push(p);
      }
      // 7 颗立体绒黄管状花球
      for (let k = 0; k < 7; k++) {
        const ka = (k / 6) * Math.PI * 2;
        const kr = k === 0 ? 0 : 0.021;
        const ball = new THREE.SphereGeometry(k === 0 ? 0.016 : 0.013, 6, 5);
        ball.translate(Math.cos(ka) * kr, Math.sin(ka) * kr, 0.018 + (k === 0 ? 0.006 : 0));
        stampColorAndSss(THREE, ball, (_, __, ___, ____, out) => {
          out.set(k % 2 === 0 ? "#e2c36c" : "#c5a147");
        }, () => 0.38);
        sub.push(ball);
      }
      const m = mergePartGeometries(THREE, sub);
      transformAndPush(parts, m, {
        rx: st.rx, ry: st.ry, rz: st.rz, tx: st.tx, ty: st.ty, tz: st.tz, sx: st.sc, sy: st.sc, sz: st.sc,
      });
    }
  } else {
    // fir_red_berry: 立体冷杉松枝 + 辐射霜梢松针簇 + 饱满光泽冬青红浆果
    const branchGeo = new THREE.CylinderGeometry(0.005, 0.009, 0.26, 6, 1);
    branchGeo.translate(0, 0.04, 0);
    stampColorAndSss(THREE, branchGeo, (_, __, ___, ____, out) => out.set("#4a3a2c"), () => 0.05);
    parts.push(branchGeo);

    // 32 枚辐射松针小羽片（围绕主枝 360° 立体排布，带霜梢银白尖）
    for (let i = 0; i < 32; i++) {
      const u = i / 31;
      const py = -0.075 + u * 0.245;
      const ang = i * 2.39996;
      const len = (0.075 + Math.sin(u * Math.PI) * 0.065) * (0.9 + (i % 3) * 0.08);
      const frosted = i % 3 === 0;
      const needle = makeSculptedPetal(THREE, {
        length: len, width: 0.024, segU: 2, segV: 3,
        cupDepth: 0.008, tipCurl: -0.008, basePitch: 0.58 + u * 0.25, tipPointiness: 0.48,
        colBase: "#1c3626",
        colMid: frosted ? "#39614a" : "#274a35",
        colTip: frosted ? "#d5e4eb" : "#446e52",
        sssStrength: 0.34,
      });
      // 先转成围绕 Y 轴朝外伸展
      needle.rotateX(Math.PI * 0.35);
      needle.rotateY(ang);
      needle.translate(0, py, 0);
      parts.push(needle);
    }

    // 9 颗饱满冬青红浆果（立体圆润带微小高亮果皮色阶）
    const berries = [
      [-0.038, 0.036, 0.034, 0.021], [-0.012, 0.054, 0.042, 0.019], [-0.028, 0.012, 0.042, 0.018],
      [0.038, -0.004, 0.032, 0.021], [0.054, 0.018, 0.018, 0.018], [0.022, -0.024, 0.038, 0.018],
      [-0.008, 0.112, 0.026, 0.019], [0.018, 0.098, 0.028, 0.018], [0.004, 0.078, -0.032, 0.019],
    ];
    for (const [bx, by, bz, br] of berries) {
      const b = new THREE.SphereGeometry(br, 9, 7);
      b.translate(bx, by, bz);
      stampColorAndSss(THREE, b, (_, x, y, z, out) => {
        const top = THREE.MathUtils.clamp((y - by + br) / (2 * br), 0, 1);
        out.set("#6e1014").lerp(new THREE.Color("#d93236"), 0.45 + 0.55 * top);
      }, () => 0.48);
      parts.push(b);
    }
  }

  const merged = mergePartGeometries(THREE, parts);
  cache.set(flowerId, merged);
  return merged;
}

// ── 真 3D 花瓣/绿茎着色器（支持二阶弹簧弯曲 + 工坊暖棚 / 木屋窗台双态真实光照 + 次表面透光 SSS） ──
const STEM_BEND_VERT = /* glsl */ `
  uniform vec2 uSpringBend;
  uniform float uFlutter;
  uniform float uTime;
  uniform float uSeed;
  uniform float uRefHeight;
  varying float vH;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vec3 p = position;
    float h = clamp(p.y / max(0.05, uRefHeight), 0.0, 1.25);
    vH = h;
    float w2 = h * h;
    float microSway = sin(uTime * 1.45 + uSeed * 6.2831) * uFlutter * w2;
    p.x += (uSpringBend.x + microSway) * w2;
    p.z += uSpringBend.y * w2;
    float bendMag = length(uSpringBend);
    p.y -= bendMag * bendMag * 0.10 * w2;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const STEM_BEND_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uStemColor;
  uniform float uEnvMode; // 0 = studio, 1 = cabin windowsill
  varying float vH;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L1 = uEnvMode > 0.5 ? normalize(vec3(-0.78, 0.46, 0.34)) : normalize(vec3(0.50, 0.72, 0.56));
    vec3 L2 = uEnvMode > 0.5 ? normalize(vec3(0.86, 0.34, -0.18)) : normalize(vec3(-0.62, 0.42, -0.58));
    float d1 = clamp(dot(N, L1) * 0.5 + 0.5, 0.0, 1.0);
    float d2 = clamp(dot(N, L2) * 0.5 + 0.5, 0.0, 1.0);
    float rim = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.8);

    vec3 baseCol = uStemColor;
    vec3 lightStudio = mix(vec3(0.46, 0.44, 0.40), vec3(1.14, 1.08, 0.98), d1) + vec3(0.22, 0.26, 0.30) * d2;
    vec3 lightCabin = mix(vec3(0.28, 0.24, 0.22), vec3(1.16, 0.88, 0.62), d1) + vec3(0.32, 0.46, 0.68) * d2;
    vec3 col = baseCol * mix(lightStudio, lightCabin, uEnvMode) * mix(0.84, 1.08, clamp(vH, 0.0, 1.0));
    col += baseCol * rim * mix(vec3(0.24, 0.22, 0.18), vec3(0.28, 0.42, 0.62), uEnvMode) * 0.55;
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const PETAL_3D_VERT = /* glsl */ `
  attribute float aSss;
  uniform vec2 uSpringBend;
  uniform float uFlutter;
  uniform float uTime;
  uniform float uSeed;
  uniform vec3 uTipAnchor;
  uniform float uRefHeight;
  varying vec3 vColor;
  varying float vSss;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vColor = color;
    vSss = aSss;
    vec3 p = position;
    float h = clamp(uTipAnchor.y / max(0.05, uRefHeight), 0.0, 1.25);
    float w2 = h * h;
    float microSway = sin(uTime * 1.45 + uSeed * 6.2831) * uFlutter * w2;
    // 花冠局部呼吸微颤
    float localBreathe = sin(uTime * 2.1 + uSeed * 12.56 + p.y * 8.0) * 0.0025 * uFlutter * 40.0;
    p.z += localBreathe;

    vec3 worldOffset = vec3(
      (uSpringBend.x + microSway) * w2,
      -dot(uSpringBend, uSpringBend) * 0.10 * w2,
      uSpringBend.y * w2
    );
    vec4 wp = modelMatrix * vec4(p, 1.0) + vec4(worldOffset, 0.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PETAL_3D_FRAG = /* glsl */ `
  precision highp float;
  uniform float uEnvMode; // 0 = studio warm softbox, 1 = cabin windowsill fireplace + winter window
  uniform float uExposure;
  varying vec3 vColor;
  varying float vSss;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.4);

    // 双态光源方向与色温
    vec3 Lkey = uEnvMode > 0.5 ? normalize(vec3(-0.76, 0.44, 0.36)) : normalize(vec3(0.48, 0.72, 0.58));
    vec3 Lrim = uEnvMode > 0.5 ? normalize(vec3(0.88, 0.36, -0.14)) : normalize(vec3(-0.62, 0.48, -0.62));
    vec3 Ckey = uEnvMode > 0.5 ? vec3(1.18, 0.88, 0.64) : vec3(1.12, 1.05, 0.96);
    vec3 Crim = uEnvMode > 0.5 ? vec3(0.46, 0.66, 0.96) : vec3(0.44, 0.50, 0.58);
    vec3 Camb = uEnvMode > 0.5 ? vec3(0.30, 0.27, 0.30) : vec3(0.44, 0.41, 0.38);

    // 柔和 Wrap Diffuse 呈现花瓣丝绒柔光
    float wrapKey = clamp((dot(N, Lkey) + 0.45) / 1.45, 0.0, 1.0);
    float wrapRim = clamp((dot(N, Lrim) + 0.35) / 1.35, 0.0, 1.0);

    // 次表面透光 SSS（背光穿过薄花瓣时的暖/冷透亮）
    float sssBack = pow(clamp(dot(V, -Lrim), 0.0, 1.0), 2.4) * 0.68 + pow(clamp(dot(V, -Lkey), 0.0, 1.0), 2.2) * 0.45;
    vec3 sssTint = mix(vColor, vColor * vec3(1.18, 1.06, 0.96) + vec3(0.08, 0.05, 0.03), 0.5);
    vec3 sssGlow = sssTint * vSss * (sssBack * (uEnvMode > 0.5 ? Crim * 1.15 : Ckey * 0.72) + fresnel * 0.24);

    // 花瓣丝绒微高光（柔和不油腻）
    vec3 H = normalize(Lkey + V);
    float spec = pow(max(dot(N, H), 0.0), 22.0) * (1.0 - vSss * 0.45) * 0.22;

    vec3 lit = vColor * (Camb + Ckey * wrapKey * 0.88 + Crim * wrapRim * 0.38) + sssGlow + Ckey * spec;
    // 花瓣边缘丝绒微亮边
    lit += mix(vColor, vec3(1.0), 0.32) * fresnel * (uEnvMode > 0.5 ? 0.16 : 0.12);

    lit *= uExposure;
    // 柔和 Filmic 曲线防止亮白花瓣过曝失细节
    lit = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
    vec3 srgb = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(srgb, 1.0);
  }
`;

// 自定义上传照片花朵兜杯着色器（同步双态光照，消除贴纸违和感）
const FLOWER_HEAD_VERT = /* glsl */ `
  uniform vec2 uSpringBend;
  uniform float uCupCurl;
  uniform float uFlutter;
  uniform float uTime;
  uniform float uSeed;
  uniform vec3 uTipAnchor;
  uniform float uRefHeight;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 p = position;
    float cx = uv.x - 0.5;
    float cy = uv.y - 0.5;
    float r2 = cx * cx + cy * cy;
    p.z += r2 * 2.2 * uCupCurl;

    float h = clamp(uTipAnchor.y / max(0.05, uRefHeight), 0.0, 1.25);
    float w2 = h * h;
    float microSway = sin(uTime * 1.45 + uSeed * 6.2831) * uFlutter * w2;
    vec3 worldOffset = vec3((uSpringBend.x + microSway) * w2, -dot(uSpringBend, uSpringBend) * 0.10 * w2, uSpringBend.y * w2);

    vec4 wp = modelMatrix * vec4(p, 1.0) + vec4(worldOffset, 0.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FLOWER_HEAD_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uUvMinY;
  uniform float uTintWarm;
  uniform float uEnvMode;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vec2 sampleUv = vec2(vUv.x, mix(uUvMinY, 1.0, vUv.y));
    vec4 tex = texture2D(uMap, sampleUv);
    if (tex.a < 0.32) discard;
    vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
    vec3 L = uEnvMode > 0.5 ? normalize(vec3(-0.72, 0.45, 0.38)) : normalize(vec3(0.45, 0.72, 0.55));
    float diff = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
    // 暗房摄影花冠图自带丰富丝绒明暗，轻柔立体受光并严格执行 toneMapping + sRGB 色彩空间编码
    float shade = mix(0.92, 1.08, vUv.y) * mix(0.88, 1.08, diff);
    vec3 envTint = uEnvMode > 0.5 ? vec3(1.06, 0.96, 0.88) : vec3(1.02, 1.00, 0.98);
    vec3 col = tex.rgb * shade * mix(vec3(1.0), envTint, uTintWarm);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const WRAP_PAPER_VERT = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WRAP_PAPER_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uBaseColor;
  uniform vec3 uSheenColor;
  uniform float uOpacity;
  uniform float uIsInner;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(vec3(0.52, 0.74, 0.58));
    float ndl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.2);

    // 手工棉纸/硫酸纸多频不对称褶皱 + 纸张细纤维肌理
    float fold = 0.88 + 0.08 * sin(vUv.x * 16.5 + vUv.y * 2.8) + 0.04 * sin(vUv.x * 37.0 - vUv.y * 5.2);
    float fiber = 0.965 + 0.035 * sin(vUv.x * 128.0 + sin(vUv.y * 42.0)) * cos(vUv.y * 112.0);
    float topFade = smoothstep(0.0, 0.14, vUv.y);

    vec3 baseSrgb = pow(max(uBaseColor, vec3(0.0)), vec3(1.0 / 2.2));
    vec3 sheenSrgb = pow(max(uSheenColor, vec3(0.0)), vec3(1.0 / 2.2));
    vec3 col = mix(baseSrgb * fold * fiber * mix(0.84, 1.06, ndl), sheenSrgb, fresnel * (uIsInner > 0.5 ? 0.44 : 0.28));
    col = min(col, vec3(0.93, 0.89, 0.83));
    float alpha = clamp(uOpacity * mix(0.86, 1.0, topFade) + fresnel * 0.14, 0.34, 0.72);
    gl_FragColor = vec4(col, alpha);
  }
`;

// 供离屏暗房写真直接复用的 3D 单枝花材构建器（含真 3D 立体花冠 + 绿茎 + 对生绿叶）
export function create3DFlowerShowcaseUnit(THREE, flowerId) {
  const grp = new THREE.Group();
  const disposables = [];
  const spec = FLOWER_CATALOG.find((f) => f.id === flowerId);
  const stemColor = spec?.stemTint || "#334d30";

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.015, -0.34, -0.01),
    new THREE.Vector3(0.012, -0.16, 0.008),
    new THREE.Vector3(0.0, 0.02, 0.0),
  ]);
  const stemGeo = new THREE.TubeGeometry(curve, 16, 0.009, 8, false);
  const stemMat = new THREE.MeshStandardMaterial({ color: stemColor, roughness: 0.76, metalness: 0.0 });
  const stemMesh = new THREE.Mesh(stemGeo, stemMat);
  grp.add(stemMesh);
  disposables.push(stemGeo, stemMat);

  // 对生 2 片真实弧度叶片（冷杉自带针叶不重复加阔叶）
  if (flowerId !== "fir_red_berry") {
    const leafGeo = createCurvedLeafGeometry(THREE, 0.135, 0.048, 0.026);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x355331, roughness: 0.74, metalness: 0.0, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const lf = new THREE.Mesh(leafGeo, leafMat);
      lf.position.set(side * 0.006, -0.15 + side * 0.032, 0.004);
      lf.rotation.set(0.55, side * 0.92, -side * 0.38);
      grp.add(lf);
    }
    disposables.push(leafGeo, leafMat);
  }

  const headGeo = buildFlowerHeadGeometry(THREE, flowerId);
  const headMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpringBend: { value: new THREE.Vector2(0, 0) },
      uFlutter: { value: 0.0 },
      uTime: { value: 0.0 },
      uSeed: { value: 0.25 },
      uTipAnchor: { value: new THREE.Vector3(0, 0.02, 0) },
      uRefHeight: { value: 0.84 },
      uEnvMode: { value: 0.0 },
      uExposure: { value: 1.12 },
    },
    vertexShader: PETAL_3D_VERT,
    fragmentShader: PETAL_3D_FRAG,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.set(0, 0.03, 0.01);
  headMesh.rotation.set(-0.14, 0.12, 0.0);
  headMesh.scale.setScalar(1.22);
  grp.add(headMesh);
  disposables.push(headMat);

  return {
    group: grp,
    dispose: () => {
      for (const d of disposables) d.dispose?.();
    },
  };
}

// 螺旋束扎算法（三层穹顶式错落排布：内圈最高、中圈低 15%~22%、外圈低 30%~38% 并伏于花纸前口）
export function computeSpiralStemPose(index, totalCount) {
  const golden = 2.399963229728653;
  const t = totalCount <= 1 ? 0 : index / Math.max(1, totalCount - 1);
  const ringRatio = totalCount <= 1 ? 0 : Math.sqrt(index / Math.max(1, totalCount));
  const theta = index * golden;

  let tier = 0;
  let heightScale = 0.98;
  let spreadFactor = 0.16;
  let tilt = 0.08;
  if (totalCount <= 2) {
    tier = index === 0 ? 0 : 1;
    heightScale = index === 0 ? 0.98 : 0.80;
    spreadFactor = index === 0 ? 0.12 : 0.34;
    tilt = index === 0 ? 0.08 : 0.26;
  } else if (t < 0.26) {
    tier = 0;
    const u = t / 0.26;
    heightScale = 1.00 - u * 0.05;
    spreadFactor = 0.10 + u * 0.20;
    tilt = 0.06 + u * 0.12;
  } else if (t < 0.62) {
    tier = 1;
    const u = (t - 0.26) / 0.36;
    heightScale = 0.83 - u * 0.07;
    spreadFactor = 0.38 + u * 0.28;
    tilt = 0.24 + u * 0.16;
  } else {
    tier = 2;
    const u = (t - 0.62) / 0.38;
    heightScale = 0.68 - u * 0.09;
    spreadFactor = 0.72 + u * 0.28;
    tilt = 0.44 + u * 0.18;
  }

  const widthScale = (tier === 0 ? 1.06 : tier === 1 ? 1.00 : 0.94) + ((index * 17) % 5 - 2) * 0.025;
  const waistRadius = 0.004 + ringRatio * 0.010;
  const cutStagger = (((index * 31) % 7) / 6 - 0.5) * 0.006;
  return {
    tier,
    theta,
    tilt,
    ringRatio,
    spreadFactor,
    heightScale,
    widthScale,
    waistX: Math.cos(theta) * waistRadius,
    waistZ: Math.sin(theta) * waistRadius,
    cutStagger,
    bowCurve: 0.04 + ringRatio * 0.05,
    cupCurl: 0.065 + ((index % 3) * 0.018),
    seed: ((index + 1) * 0.371) % 1,
  };
}

// 带中脉折痕与柔和反卷的 3D 植物绿叶几何体
function createCurvedLeafGeometry(THREE, length = 0.14, width = 0.050, arch = 0.028) {
  const geo = new THREE.PlaneGeometry(width, length, 4, 8);
  geo.translate(0, length * 0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const v = Math.max(0, Math.min(1, y / Math.max(1e-4, length)));
    const u = x / Math.max(1e-4, width * 0.5);
    const profile = Math.sin(Math.pow(v, 0.74) * Math.PI);
    const nx = x * profile;
    // V 字中脉折痕 + 纵向舒展垂弧
    const vFold = Math.abs(u) * width * 0.18 * Math.sin(v * Math.PI);
    const bendZ = Math.sin(v * Math.PI * 0.82) * arch - v * v * arch * 0.72;
    p.setXYZ(i, nx, y, bendZ + vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

// 银霜尤加利（Eucalyptus）圆叶配枝构建器（提升花束骨架层次感）
function createEucalyptusSprig(THREE, { length = 0.36, pairs = 5, scale = 1.0 } = {}) {
  const parts = [];
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.018 * scale, length * 0.45, 0.012 * scale),
    new THREE.Vector3(-0.010 * scale, length, 0.026 * scale),
  ]);
  const stem = new THREE.TubeGeometry(curve, 10, 0.0032 * scale, 5, false);
  stampColorAndSss(THREE, stem, (_, __, ___, ____, out) => out.set("#445d4d"), () => 0.15);
  parts.push(stem);

  for (let i = 0; i < pairs; i++) {
    const u = 0.24 + (i / Math.max(1, pairs - 1)) * 0.72;
    const pt = curve.getPoint(u);
    const leafR = (0.026 - u * 0.010) * scale;
    for (const side of [-1, 1]) {
      const lg = new THREE.CircleGeometry(leafR, 9);
      lg.scale(0.86, 1.08, 1.0);
      // 轻度兜杯
      const lp = lg.attributes.position;
      for (let vi = 0; vi < lp.count; vi++) {
        const lx = lp.getX(vi);
        const ly = lp.getY(vi);
        lp.setZ(vi, (lx * lx + ly * ly) / Math.max(1e-4, leafR) * 0.18);
      }
      lg.rotateX(0.45 + u * 0.35);
      lg.rotateY(side * 0.85);
      lg.rotateZ(side * 0.45);
      lg.translate(pt.x + side * leafR * 0.82, pt.y, pt.z);
      stampColorAndSss(THREE, lg, (_, __, ___, ____, out) => {
        out.set(i % 2 === 0 ? "#668478" : "#58766a");
      }, () => 0.38);
      parts.push(lg);
    }
  }
  return mergePartGeometries(THREE, parts);
}

// 工坊 3D 螺旋花枝：束腰下方整齐并拢深绿茎束 + 束腰上方真 3D 立体花冠 + 多片绿叶与尤加利配叶
export function createFlowerStemMesh(THREE, flowerId, pose, { baseHeight = 0.84, baseWidth = 0.45 } = {}) {
  const custom = isCustomFlowerId(flowerId);
  const spec = FLOWER_CATALOG.find((f) => f.id === flowerId);
  const DEEP_STEM_PALETTE = ["#2a4325", "#2f4b29", "#34522d", "#395631"];
  const stemHex = spec?.stemTint === "#5a4236"
    ? "#4a382c"
    : DEEP_STEM_PALETTE[Math.floor(pose.seed * DEEP_STEM_PALETTE.length) % DEEP_STEM_PALETTE.length];

  const tipY = baseHeight * pose.heightScale;
  const spreadR = (0.045 + (pose.spreadFactor ?? pose.ringRatio) * 0.30) * (baseHeight / 0.84);
  const cosT = Math.cos(pose.theta);
  const sinT = Math.sin(pose.theta);
  // 侧向轻微 S 形有机弯曲偏移
  const sideX = -sinT * (pose.seed - 0.5) * 0.042;
  const sideZ = cosT * (pose.seed - 0.5) * 0.042;

  const pBot = new THREE.Vector3(pose.waistX * 0.90, -0.34 + (pose.cutStagger || 0), pose.waistZ * 0.90);
  const pWaist = new THREE.Vector3(pose.waistX, 0.0, pose.waistZ);
  const pMid = new THREE.Vector3(
    pose.waistX + cosT * spreadR * 0.44 + sideX,
    tipY * 0.48,
    pose.waistZ + sinT * spreadR * 0.44 + sideZ,
  );
  const pTip = new THREE.Vector3(
    pose.waistX + cosT * spreadR,
    tipY,
    pose.waistZ + sinT * spreadR,
  );

  const curve = new THREE.CatmullRomCurve3([pBot, pWaist, pMid, pTip]);
  const stemGeo = new THREE.TubeGeometry(curve, 24, 0.0088, 7, false);

  const sharedSpring = new THREE.Vector2(0, 0);
  const sharedTime = { value: 0 };
  const sharedFlutter = { value: 0.016 };

  const stemMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpringBend: { value: sharedSpring },
      uFlutter: sharedFlutter,
      uTime: sharedTime,
      uSeed: { value: pose.seed },
      uRefHeight: { value: baseHeight },
      uStemColor: { value: new THREE.Color(stemHex) },
      uEnvMode: { value: 0.0 },
    },
    vertexShader: STEM_BEND_VERT,
    fragmentShader: STEM_BEND_FRAG,
    side: THREE.FrontSide,
    transparent: false,
    depthWrite: true,
  });
  const stemMesh = new THREE.Mesh(stemGeo, stemMat);
  stemMesh.renderOrder = 1;
  stemMesh.userData.isStudioStem = true;
  stemMesh.userData.noBatch = true;

  const headPivot = new THREE.Group();
  headPivot.position.copy(pTip);
  headPivot.rotation.order = "YXZ";
  headPivot.rotation.y = -pose.theta + Math.PI * 0.5;
  // 让内圈花微仰迎光，外圈花优雅外倾呈花艺穹顶
  headPivot.rotation.x = -0.58 + (pose.tier || 0) * 0.24 + pose.ringRatio * 0.14;
  headPivot.userData.isBloomHead = true;

  const extraDisposables = [];

  if (custom) {
    // 自定义上传照片花朵保留兜杯曲面（同步光照，单面+轻交错）
    const headSize = baseWidth * pose.widthScale * 0.90;
    const headGeo = new THREE.PlaneGeometry(headSize, headSize, 12, 12);
    const headMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: getFlowerThreeTexture(THREE, flowerId) },
        uUvMinY: { value: 0.0 },
        uSpringBend: { value: sharedSpring },
        uCupCurl: { value: pose.cupCurl },
        uFlutter: sharedFlutter,
        uTime: sharedTime,
        uSeed: { value: pose.seed },
        uTipAnchor: { value: pTip.clone() },
        uRefHeight: { value: baseHeight },
        uTintWarm: { value: 0.16 },
        uEnvMode: { value: 0.0 },
      },
      vertexShader: FLOWER_HEAD_VERT,
      fragmentShader: FLOWER_HEAD_FRAG,
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
    });
    const mainHead = new THREE.Mesh(headGeo, headMat);
    mainHead.renderOrder = 2;
    mainHead.userData.isBloomHead = true;
    mainHead.userData.noBatch = true;
    const crossHead = new THREE.Mesh(headGeo, headMat);
    crossHead.rotation.y = Math.PI * 0.44;
    crossHead.scale.set(0.84, 0.94, 0.84);
    crossHead.renderOrder = 2;
    crossHead.userData.isBloomHead = true;
    crossHead.userData.noBatch = true;
    headPivot.add(mainHead, crossHead);
    extraDisposables.push(headGeo, headMat);
  } else {
    // Batch 56-4A: 内置 8 种冬日花材全面升级为 Blender 真 3D 植物学多瓣立体花冠（彻底替代 2D 十字贴片）
    const headSize = baseWidth * pose.widthScale * 0.94;
    mount3DBotanicalHead(THREE, flowerId, headPivot, {
      headSize,
      isVase: false,
      seed: pose.seed,
      sharedSpring,
      sharedFlutter,
      sharedTime,
      pTip,
      baseHeight,
      disposables: extraDisposables,
    });
  }

  const pivot = new THREE.Group();
  pivot.add(stemMesh, headPivot);

  // 丰富的绿叶与薄霜尤加利衬底骨架（每枝对生 2 片弧形深绿叶，外圈再加尤加利配枝）
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x304d2a,
    roughness: 0.74,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const leafGeo = createCurvedLeafGeometry(THREE, 0.165, 0.058, 0.034);
  extraDisposables.push(leafGeo, leafMat);

  const leafCount = (pose.tier ?? 1) >= 1 ? 2 : 1;
  for (let li = 0; li < leafCount; li++) {
    const u = li === 0 ? 0.72 : 0.58;
    const leafPos = curve.getPoint(u);
    const side = li === 0 ? (pose.seed > 0.5 ? 1 : -1) : (pose.seed > 0.5 ? -1 : 1);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.copy(leafPos);
    leaf.rotation.order = "YXZ";
    leaf.rotation.y = -pose.theta + Math.PI * 0.5 + side * 0.68;
    leaf.rotation.x = 0.62 + pose.ringRatio * 0.30 + li * 0.14;
    leaf.scale.setScalar(li === 0 ? 1.0 : 0.84);
    leaf.renderOrder = 2;
    leaf.userData.noBatch = true;
    pivot.add(leaf);
  }

  // 每 3 枝外/中圈自动配一枝薄霜银叶尤加利，拉出花艺松弛空气感
  if ((pose.tier ?? 1) >= 1 && Math.floor(pose.seed * 100) % 3 === 0) {
    const eucGeo = createEucalyptusSprig(THREE, { length: 0.34, pairs: 5, scale: 1.0 });
    const eucMat = new THREE.ShaderMaterial({
      uniforms: {
        uSpringBend: { value: sharedSpring },
        uFlutter: sharedFlutter,
        uTime: sharedTime,
        uSeed: { value: (pose.seed + 0.37) % 1 },
        uTipAnchor: { value: curve.getPoint(0.66) },
        uRefHeight: { value: baseHeight },
        uEnvMode: { value: 0.0 },
        uExposure: { value: 1.04 },
      },
      vertexShader: PETAL_3D_VERT,
      fragmentShader: PETAL_3D_FRAG,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const euc = new THREE.Mesh(eucGeo, eucMat);
    euc.position.copy(curve.getPoint(0.56));
    euc.rotation.order = "YXZ";
    euc.rotation.y = -pose.theta + Math.PI * 0.5 + 0.38;
    euc.rotation.x = 0.38 + pose.ringRatio * 0.25;
    euc.renderOrder = 2;
    euc.userData.noBatch = true;
    pivot.add(euc);
    extraDisposables.push(eucGeo, eucMat);
  }

  const uniforms = {
    uSpringBend: { value: sharedSpring },
    uTime: sharedTime,
    uFlutter: sharedFlutter,
  };

  return {
    pivot,
    uniforms,
    dispose: () => {
      stemGeo.dispose();
      stemMat.dispose();
      for (const d of extraDisposables) d.dispose?.();
    },
  };
}

// ── 扁平丝绒缎带 + 立体扭转蝴蝶结 + V 字燕尾剪口缎带尾（告别 TorusGeometry 甜甜圈） ──
function createFlatRibbonLoopGeometry(THREE, { loopLen = 0.068, loopWidth = 0.024, loopHeight = 0.032, side = 1, scale = 1.0 } = {}) {
  const segU = 22;
  const segV = 4;
  const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 along loop
    const v = uv.getY(i) - 0.5; // -0.5..0.5 ribbon width
    const t = u * Math.PI * 2;
    // 水滴状丝绒蝴蝶结耳中心曲线
    const rx = side * Math.sin(t * 0.5) * loopLen * (0.85 + 0.25 * Math.sin(t)) * scale;
    const ry = Math.sin(t) * loopHeight * 0.52 * scale;
    const rz = Math.sin(t * 0.5) * 0.016 * scale;
    // 在结根部收窄、耳腹舒展成丝绒宽带，并带轻微立体折叠
    const pinch = 0.38 + 0.62 * Math.sin(u * Math.PI);
    const w = v * loopWidth * pinch * scale;
    const foldZ = Math.abs(v) * 0.005 * scale * Math.sin(u * Math.PI);
    pos.setXYZ(i, rx, ry + w * 0.85, rz + w * 0.32 + foldZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSwallowtailRibbonGeometry(THREE, { width = 0.022, length = 0.165, side = 1, scale = 1.0 } = {}) {
  const segU = 6;
  const segV = 12;
  const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) * 2 - 1; // -1..1 width
    const v = 1.0 - uv.getY(i);   // 0 (knot top) -> 1 (tail bottom)
    const expand = 0.65 + 0.45 * v;
    const xBase = u * width * 0.5 * expand * scale;
    // 末端精准 V 字燕尾剪口
    const vCut = (1.0 - Math.abs(u)) * 0.16 * Math.pow(v, 3.0);
    const y = -(v - vCut) * length * scale;
    // 柔和 S 形垂飘曲线 + 丝绒纵褶
    const swayX = side * (Math.sin(v * 2.4) * 0.016 + v * 0.018) * scale;
    const waveZ = (Math.sin(v * 3.8 + side * 0.5) * 0.010 + (1 - u * u) * 0.003) * scale;
    pos.setXYZ(i, xBase + swayX, y, waveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildRibbonBow(THREE, ribbonColor, { ringRadius = 0.032, bandHeight = 0.020, y = 0.0, scale = 1.0 } = {}) {
  const grp = new THREE.Group();
  const disposables = [];
  const ribMat = new THREE.MeshPhysicalMaterial({
    color: ribbonColor,
    roughness: 0.52,
    metalness: 0.04,
    sheen: 0.85,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(ribbonColor).lerp(new THREE.Color("#f5e6d8"), 0.38),
    side: THREE.DoubleSide,
  });
  disposables.push(ribMat);

  // 1) 紧贴束腰/瓶颈的扁平丝绒缎带环（带轻柔波纹压褶）
  const bandGeo = new THREE.CylinderGeometry(ringRadius * 1.02, ringRadius * 1.06, bandHeight * scale, 28, 3, true);
  const bp = bandGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const bx = bp.getX(i);
    const by = bp.getY(i);
    const bz = bp.getZ(i);
    const a = Math.atan2(bz, bx);
    const pinch = 1.0 - 0.04 * Math.cos(by / Math.max(1e-4, bandHeight * scale) * Math.PI);
    const ripple = 1.0 + 0.018 * Math.sin(a * 6.0);
    bp.setXYZ(i, bx * pinch * ripple, by, bz * pinch * ripple);
  }
  bandGeo.computeVertexNormals();
  const band = new THREE.Mesh(bandGeo, ribMat);
  band.position.y = y;
  band.userData.noBatch = true;
  grp.add(band);
  disposables.push(bandGeo);

  // 2) 中央方枕形丝绒结
  const knotGeo = new THREE.BoxGeometry(0.020 * scale, 0.024 * scale, 0.014 * scale, 3, 3, 2);
  const kp = knotGeo.attributes.position;
  for (let i = 0; i < kp.count; i++) {
    const kx = kp.getX(i);
    const ky = kp.getY(i);
    const kz = kp.getZ(i);
    const pinchX = 1.0 - 0.16 * Math.abs(ky) / Math.max(1e-4, 0.012 * scale);
    kp.setXYZ(i, kx * pinchX, ky, kz * (1.0 + 0.18 * (1 - Math.abs(kx) / Math.max(1e-4, 0.010 * scale))));
  }
  knotGeo.computeVertexNormals();
  const knot = new THREE.Mesh(knotGeo, ribMat);
  knot.position.set(0, y, ringRadius + 0.005 * scale);
  grp.add(knot);
  disposables.push(knotGeo);

  // 3) 左右两翼扭转扁平缎带耳 + V 字燕尾丝绒飘带
  for (const side of [-1, 1]) {
    const lpGeo = createFlatRibbonLoopGeometry(THREE, {
      loopLen: 0.068,
      loopWidth: 0.025,
      loopHeight: 0.036,
      side,
      scale,
    });
    const lp = new THREE.Mesh(lpGeo, ribMat);
    lp.position.set(side * 0.005 * scale, y + 0.003 * scale, ringRadius + 0.006 * scale);
    lp.rotation.set(0.10, -side * 0.22, side * 0.16);
    grp.add(lp);
    disposables.push(lpGeo);

    const tailGeo = createSwallowtailRibbonGeometry(THREE, {
      width: 0.022,
      length: side < 0 ? 0.162 : 0.146,
      side,
      scale,
    });
    const tail = new THREE.Mesh(tailGeo, ribMat);
    tail.position.set(side * 0.010 * scale, y - 0.006 * scale, ringRadius + 0.008 * scale);
    tail.rotation.z = side * 0.11;
    grp.add(tail);
    disposables.push(tailGeo);
  }

  return { group: grp, disposables };
}

// 非对称手抓褶皱花纸片构造器（叠加多频随机相折痕 + 顶部自然翻折角）
function buildFoldedPaperSheetGeometry(THREE, {
  centerAngle = Math.PI,
  arcSpan = 1.55,
  yBottom = -0.095,
  yTop = 0.84,
  radiusWaist = 0.028,
  radiusBottom = 0.062,
  radiusTop = 0.39,
  foldFreq = 4.0,
  foldAmp = 0.024,
  flareOut = 0.0,
  scallopAmp = 0.052,
  asymSkew = 0.0,
  phase = 0.0,
  scale = 1.0,
} = {}) {
  const segU = 22;
  const segV = 16;
  const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const centeredU = u - 0.5;
    const angle = centerAngle + centeredU * arcSpan;

    // 非对称自然斜角纸峰（模拟花艺师对角折纸）
    const peakOffset = centeredU - asymSkew;
    const scallop = (Math.cos(peakOffset * Math.PI * 1.15) * scallopAmp + Math.sin(u * Math.PI * 3.0 + phase) * 0.012) * Math.pow(v, 1.45);
    const y = (yBottom + (yTop - yBottom) * v + scallop) * scale;

    let r;
    if (y < 0) {
      const s = Math.min(1, Math.abs(y) / Math.max(0.02, Math.abs(yBottom) * scale));
      r = (radiusWaist + (radiusBottom - radiusWaist) * Math.pow(s, 0.84)) * scale;
      r += (Math.sin(u * Math.PI * (foldFreq + 1.2) + phase) * 0.009 + Math.sin(u * Math.PI * 9.0) * 0.003) * s * scale;
    } else {
      const h = Math.min(1, y / Math.max(0.05, yTop * scale));
      const curveR = radiusWaist + (radiusTop - radiusWaist) * Math.pow(h, 0.86) + flareOut * Math.pow(h, 2.0);
      // 双频非对称手抓折痕：主深折 + 细纸折
      const crease = (
        Math.sin(u * Math.PI * foldFreq + h * 1.6 + phase) * foldAmp
        + Math.sin(u * Math.PI * (foldFreq * 2.35) - h * 2.1 + phase * 1.7) * (foldAmp * 0.36)
      ) * Math.pow(h, 0.78);
      r = (curveR + crease) * scale;
    }

    const x = Math.sin(angle) * r;
    const z = Math.cos(angle) * r;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 工坊双层手抓褶皱花纸（外层暖棉/香槟艺术纸 + 内层半透雾白硫酸纸衬边 + 丝绒燕尾蝴蝶结）
export function createBouquetWrapGroup(THREE, wrapStyleId, { scale = 1.0 } = {}) {
  const style = WRAP_STYLES.find((w) => w.id === wrapStyleId) || WRAP_STYLES[0];
  const grp = new THREE.Group();
  grp.name = "bouquet-wrap-group";
  if (style.id === "none") return { group: grp, dispose: () => {} };

  const disposables = [];
  const baseOpacity = style.id === "pearl" ? 0.54 : 0.62;

  const makeSheetMat = (opacityMul = 1.0, isInner = false) => new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(isInner ? (style.innerColor || "#f6f2e8") : style.paperColor) },
      uSheenColor: { value: new THREE.Color(isInner ? "#fffcf6" : style.sheenColor) },
      uOpacity: { value: (isInner ? 0.44 : baseOpacity) * opacityMul },
      uIsInner: { value: isInner ? 1.0 : 0.0 },
    },
    vertexShader: WRAP_PAPER_VERT,
    fragmentShader: WRAP_PAPER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  // 5 片外层高低错落非对称褶皱花纸 + 3 片半透硫酸纸内衬露边
  const sheetSpecs = [
    // 外层后中主纸峰（略偏左角呈手工对折感）
    { centerAngle: Math.PI + 0.08, arcSpan: 1.44, yBottom: -0.095, yTop: 0.86, radiusWaist: 0.030, radiusBottom: 0.062, radiusTop: 0.37, foldFreq: 3.6, foldAmp: 0.028, scallopAmp: 0.068, asymSkew: -0.12, phase: 0.4, renderOrder: 0, opMul: 1.06, inner: false },
    // 外层后左扇面
    { centerAngle: Math.PI + 0.72, arcSpan: 1.48, yBottom: -0.100, yTop: 0.78, radiusWaist: 0.031, radiusBottom: 0.065, radiusTop: 0.39, foldFreq: 3.2, foldAmp: 0.025, scallopAmp: 0.052, asymSkew: 0.14, phase: 1.3, renderOrder: 0, opMul: 1.00, inner: false },
    // 外层后右扇面
    { centerAngle: Math.PI - 0.66, arcSpan: 1.48, yBottom: -0.100, yTop: 0.80, radiusWaist: 0.031, radiusBottom: 0.065, radiusTop: 0.39, foldFreq: 3.4, foldAmp: 0.026, scallopAmp: 0.056, asymSkew: -0.10, phase: 2.2, renderOrder: 0, opMul: 1.00, inner: false },
    // 半透雾白硫酸纸内衬（后背隐约探出柔白纸边）
    { centerAngle: Math.PI - 0.24, arcSpan: 1.56, yBottom: -0.072, yTop: 0.81, radiusWaist: 0.026, radiusBottom: 0.052, radiusTop: 0.34, foldFreq: 4.4, foldAmp: 0.022, scallopAmp: 0.048, asymSkew: 0.08, phase: 0.9, renderOrder: 0, opMul: 0.96, inner: true },
    { centerAngle: Math.PI + 0.42, arcSpan: 1.42, yBottom: -0.072, yTop: 0.75, radiusWaist: 0.026, radiusBottom: 0.052, radiusTop: 0.35, foldFreq: 4.0, foldAmp: 0.020, scallopAmp: 0.040, asymSkew: -0.08, phase: 2.7, renderOrder: 0, opMul: 0.92, inner: true },
    // 前左/右低领 V 字外翻托花外层
    { centerAngle: -0.96, arcSpan: 1.36, yBottom: -0.108, yTop: 0.45, radiusWaist: 0.030, radiusBottom: 0.066, radiusTop: 0.32, foldFreq: 3.1, foldAmp: 0.020, flareOut: 0.072, scallopAmp: 0.028, asymSkew: -0.08, phase: 1.8, renderOrder: 3, opMul: 0.94, inner: false },
    { centerAngle: 0.96, arcSpan: 1.36, yBottom: -0.108, yTop: 0.42, radiusWaist: 0.030, radiusBottom: 0.066, radiusTop: 0.33, foldFreq: 3.3, foldAmp: 0.020, flareOut: 0.072, scallopAmp: 0.026, asymSkew: 0.08, phase: 3.1, renderOrder: 3, opMul: 0.94, inner: false },
    // 前领半透硫酸纸柔衬
    { centerAngle: 0.0, arcSpan: 1.52, yBottom: -0.078, yTop: 0.34, radiusWaist: 0.027, radiusBottom: 0.054, radiusTop: 0.27, foldFreq: 4.6, foldAmp: 0.016, flareOut: 0.055, scallopAmp: 0.016, asymSkew: 0.0, phase: 0.6, renderOrder: 3, opMul: 0.88, inner: true },
  ];

  for (let i = 0; i < sheetSpecs.length; i++) {
    const sp = sheetSpecs[i];
    const geo = buildFoldedPaperSheetGeometry(THREE, { ...sp, scale });
    const mat = makeSheetMat(sp.opMul, sp.inner);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `bouquet-wrap-sheet-${i}`;
    mesh.renderOrder = sp.renderOrder;
    mesh.userData.noBatch = true;
    grp.add(mesh);
    disposables.push(geo, mat);
  }

  // 扁平丝绒束腰带 + 燕尾蝴蝶结（renderOrder = 4 最前层）
  const bow = buildRibbonBow(THREE, style.ribbonColor, {
    ringRadius: 0.033 * scale,
    bandHeight: 0.022,
    y: 0.0,
    scale,
  });
  bow.group.traverse((obj) => {
    if (obj.isMesh) obj.renderOrder = 4;
  });
  grp.add(bow.group);
  disposables.push(...bow.disposables);

  return {
    group: grp,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

// ── 木屋窗台窄口玻璃花瓶插花构建器（真 3D 立体花冠 + 木屋双光源真实融合 + 尤加利与瓶口叶领 + 瓶颈丝绒燕尾结）──
export function buildCabinVaseBouquet(THREE, recipe) {
  const root = new THREE.Group();
  root.name = "cabin-custom-bouquet";
  root.userData.noBatch = true;
  if (!recipe || !Array.isArray(recipe.stems) || recipe.stems.length === 0) {
    return { group: root, dispose: () => {} };
  }
  const disposables = [];
  const stems = recipe.stems.slice(0, 14);
  const stemMeshes = [];
  const DEEP_VASE_STEMS = [0x2a4325, 0x2f4b29, 0x34522d, 0x395631];

  stems.forEach((flowerId, idx) => {
    const pose = computeSpiralStemPose(idx, stems.length);
    const custom = isCustomFlowerId(flowerId);
    const spec = FLOWER_CATALOG.find((f) => f.id === flowerId);
    const stemColorHex = spec?.stemTint === "#5a4236"
      ? 0x4a382c
      : DEEP_VASE_STEMS[idx % DEEP_VASE_STEMS.length];

    const cosT = Math.cos(pose.theta);
    const sinT = Math.sin(pose.theta);
    const ring = pose.ringRatio;

    const rBot = (0.004 + ring * 0.014);
    const pBot = new THREE.Vector3(-cosT * rBot, 0.014, -sinT * rBot);
    const rBelly = (0.003 + ring * 0.012);
    const pBelly = new THREE.Vector3(-cosT * rBelly * 0.4, 0.095, -sinT * rBelly * 0.4);
    const rNeckIn = Math.min(getVaseInnerRadius(0.150) * 0.48, 0.003 + ring * 0.007);
    const pNeckIn = new THREE.Vector3(cosT * rNeckIn * 0.6, 0.150, sinT * rNeckIn * 0.6);
    const rNeck = Math.min(getVaseInnerRadius(0.182) * 0.48, 0.002 + ring * 0.0068);
    const pNeck = new THREE.Vector3(cosT * rNeck, 0.182, sinT * rNeck);
    const rRim = Math.min(getVaseInnerRadius(0.214) * 0.50, 0.003 + ring * 0.0082);
    const pRim = new THREE.Vector3(cosT * rRim, 0.214, sinT * rRim);

    const tierDrop = pose.tier === 0 ? 0.0 : pose.tier === 1 ? 0.036 : 0.068;
    const tipY = 0.348 - tierDrop - ring * 0.014;
    const tipR = 0.016 + (pose.spreadFactor ?? ring) * 0.068;
    const pMidOut = new THREE.Vector3(
      cosT * (rRim + tipR * 0.48),
      0.232 + (tipY - 0.232) * 0.46,
      sinT * (rRim + tipR * 0.48),
    );
    const pTip = new THREE.Vector3(cosT * tipR, tipY, sinT * tipR);

    const curve = new THREE.CatmullRomCurve3([pBot, pBelly, pNeckIn, pNeck, pRim, pMidOut, pTip]);
    const stemGeo = new THREE.TubeGeometry(curve, 28, 0.00175, 7, false);

    // 几何硬钳位安全网：确保瓶底至瓶口段 0 顶点越出玻璃内壁
    const posAttr = stemGeo.attributes.position;
    for (let vi = 0; vi < posAttr.count; vi++) {
      const vx = posAttr.getX(vi);
      const vy = posAttr.getY(vi);
      const vz = posAttr.getZ(vi);
      if (vy >= 0.005 && vy <= 0.216) {
        const maxR = getVaseInnerRadius(vy) * 0.58;
        const curR = Math.hypot(vx, vz);
        if (curR > maxR && curR > 1e-6) {
          const s = maxR / curR;
          posAttr.setXYZ(vi, vx * s, vy, vz * s);
        }
      }
    }
    stemGeo.computeVertexNormals();

    const stemMat = new THREE.MeshStandardMaterial({
      color: stemColorHex,
      roughness: 0.78,
      metalness: 0.0,
      transparent: false,
      depthWrite: true,
    });
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.name = `vase-stem-${idx}`;
    stemMesh.userData.isVaseStem = true;
    stemMesh.userData.noBatch = true;
    root.add(stemMesh);
    stemMeshes.push(stemMesh);
    disposables.push(stemGeo, stemMat);

    const headPivot = new THREE.Group();
    headPivot.position.copy(pTip);
    headPivot.rotation.order = "YXZ";
    headPivot.rotation.y = -pose.theta + Math.PI * 0.5;
    headPivot.rotation.x = -0.52 + (pose.tier || 0) * 0.22 + ring * 0.14;

    if (custom) {
      const headSize = 0.138 * pose.widthScale;
      const headGeo = new THREE.PlaneGeometry(headSize, headSize, 8, 8);
      const headMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: getFlowerThreeTexture(THREE, flowerId) },
          uUvMinY: { value: 0.0 },
          uSpringBend: { value: new THREE.Vector2(0, 0) },
          uCupCurl: { value: 0.016 },
          uFlutter: { value: 0.0 },
          uTime: { value: 0.0 },
          uSeed: { value: pose.seed },
          uTipAnchor: { value: pTip.clone() },
          uRefHeight: { value: 0.35 },
          uTintWarm: { value: 0.34 },
          uEnvMode: { value: 1.0 },
        },
        vertexShader: FLOWER_HEAD_VERT,
        fragmentShader: FLOWER_HEAD_FRAG,
        side: THREE.DoubleSide,
        transparent: false,
        depthWrite: true,
      });
      const mainHead = new THREE.Mesh(headGeo, headMat);
      mainHead.userData.noBatch = true;
      const crossHead = new THREE.Mesh(headGeo, headMat);
      crossHead.rotation.y = Math.PI * 0.45;
      crossHead.scale.set(0.84, 0.94, 0.84);
      crossHead.userData.noBatch = true;
      headPivot.add(mainHead, crossHead);
      disposables.push(headGeo, headMat);
    } else {
      // Batch 56-4A: 木屋东窗玻璃花瓶插花全面升级为 Blender 真 3D 植物学多瓣花冠（360° 俯仰侧视皆为实体鲜花！）
      const headSize = 0.112 * pose.widthScale;
      mount3DBotanicalHead(THREE, flowerId, headPivot, {
        headSize,
        isVase: true,
        seed: pose.seed,
        pTip,
        baseHeight: 0.35,
        disposables,
      });
    }

    root.add(headPivot);
  });

  // 瓶口深绿衬叶领 + 3 枝银霜尤加利配叶（只生长于瓶口上方 y >= 0.218，绝不侵入瓶内）
  const collarGroup = new THREE.Group();
  collarGroup.name = "vase-rim-foliage";
  const collarLeafGeo = createCurvedLeafGeometry(THREE, 0.078, 0.034, 0.022);
  const collarLeafMat = new THREE.MeshStandardMaterial({
    color: 0x2d4827,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  for (let li = 0; li < 7; li++) {
    const a = (li / 7) * Math.PI * 2 + 0.28;
    const lf = new THREE.Mesh(collarLeafGeo, collarLeafMat);
    lf.position.set(Math.cos(a) * 0.017, 0.218 + (li % 2) * 0.008, Math.sin(a) * 0.017);
    lf.rotation.order = "YXZ";
    lf.rotation.y = -a + Math.PI * 0.5;
    lf.rotation.x = 0.80 + (li % 2) * 0.16;
    lf.scale.setScalar(0.92 + (li % 3) * 0.09);
    lf.userData.noBatch = true;
    collarGroup.add(lf);
  }
  const eucGeo = createEucalyptusSprig(THREE, { length: 0.118, pairs: 4, scale: 0.36 });
  const eucMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpringBend: { value: new THREE.Vector2(0, 0) },
      uFlutter: { value: 0.0 },
      uTime: { value: 0.0 },
      uSeed: { value: 0.42 },
      uTipAnchor: { value: new THREE.Vector3(0, 0.24, 0) },
      uRefHeight: { value: 0.35 },
      uEnvMode: { value: 1.0 },
      uExposure: { value: 0.94 },
    },
    vertexShader: PETAL_3D_VERT,
    fragmentShader: PETAL_3D_FRAG,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  for (let ei = 0; ei < 3; ei++) {
    const a = (ei / 3) * Math.PI * 2 + 0.65;
    const sp = new THREE.Mesh(eucGeo, eucMat);
    sp.position.set(Math.cos(a) * 0.014, 0.220, Math.sin(a) * 0.014);
    sp.rotation.order = "YXZ";
    sp.rotation.y = -a + Math.PI * 0.5;
    sp.rotation.x = 0.54;
    sp.userData.noBatch = true;
    collarGroup.add(sp);
  }
  root.add(collarGroup);
  disposables.push(collarLeafGeo, collarLeafMat, eucGeo, eucMat);

  // 拆纸插水、保留瓶颈丝绒燕尾蝴蝶结
  if (recipe.wrapStyle && recipe.wrapStyle !== "none") {
    const style = WRAP_STYLES.find((w) => w.id === recipe.wrapStyle);
    if (style) {
      const neckBow = buildRibbonBow(THREE, style.ribbonColor, {
        ringRadius: 0.0238,
        bandHeight: 0.018,
        y: 0.186,
        scale: 0.38,
      });
      neckBow.group.name = "vase-neck-ribbon";
      neckBow.group.rotation.y = -Math.PI * 0.5;
      root.add(neckBow.group);
      disposables.push(...neckBow.disposables);
    }
  }

  root.userData.stemMeshes = stemMeshes;
  return {
    group: root,
    dispose: () => {
      for (const d of disposables) d.dispose?.();
    },
  };
}

export function loadSavedBouquetRecipe() {
  try {
    const raw = window.localStorage.getItem(BOUQUET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.stems)) return null;
    const customMap = parsed.customFlowers && typeof parsed.customFlowers === "object" ? parsed.customFlowers : {};
    for (const [cid, dataUrl] of Object.entries(customMap)) {
      if (isCustomFlowerId(cid) && typeof dataUrl === "string" && dataUrl.startsWith("data:image/")) {
        _customFlowerDataUrls.set(cid, dataUrl);
      }
    }
    const validBuiltIn = new Set(FLOWER_CATALOG.map((f) => f.id));
    const stems = parsed.stems
      .filter((id) => validBuiltIn.has(id) || (isCustomFlowerId(id) && (_customFlowerCanvases.has(id) || _customFlowerDataUrls.has(id))))
      .slice(0, 14);
    const wrapStyle = WRAP_STYLES.some((w) => w.id === parsed.wrapStyle) ? parsed.wrapStyle : "none";
    return { stems, wrapStyle };
  } catch (_) {
    return null;
  }
}

export function saveBouquetRecipe(recipe) {
  try {
    if (!recipe || !Array.isArray(recipe.stems) || recipe.stems.length === 0) {
      window.localStorage.removeItem(BOUQUET_STORAGE_KEY);
      return;
    }
    const stems = recipe.stems.slice(0, 14);
    const customFlowers = {};
    let totalBytes = 0;
    const MAX_CUSTOM_BYTES = 1_400_000;
    for (const id of stems) {
      if (isCustomFlowerId(id) && !customFlowers[id]) {
        const du = _customFlowerDataUrls.get(id);
        if (du && totalBytes + du.length <= MAX_CUSTOM_BYTES) {
          customFlowers[id] = du;
          totalBytes += du.length;
        }
      }
    }
    const payload = JSON.stringify({
      stems,
      wrapStyle: recipe.wrapStyle || "none",
      customFlowers,
      updatedAt: Date.now(),
    });
    window.localStorage.setItem(BOUQUET_STORAGE_KEY, payload);
  } catch (_) {
    try {
      const validBuiltIn = new Set(FLOWER_CATALOG.map((f) => f.id));
      const fallbackStems = (recipe?.stems || []).filter((id) => validBuiltIn.has(id)).slice(0, 14);
      window.localStorage.setItem(BOUQUET_STORAGE_KEY, JSON.stringify({
        stems: fallbackStems,
        wrapStyle: recipe?.wrapStyle || "none",
        updatedAt: Date.now(),
      }));
    } catch (__) {}
  }
}
