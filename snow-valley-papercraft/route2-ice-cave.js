import * as THREE from 'three';
import {
  createPaperMat,
  makeSoftGlowHalo,
  makeGroundWarmDecal,
  registerRouteCutoutSlot,
} from './paper-world-core.js';

/**
 * 路线 2 · 冰窟隧道书与水晶八音盒秘境 (`route2-ice-cave.js`)
 * 100% 沿用现有立体书纯 papercraft 手绘水彩纸艺风格：
 * 1. 桥头结冰浅滩「冰面活页（Lift-the-Flap）」：带折痕虚线与右侧纸拉耳，点击翻开切入地下隧道书
 * 2. 6 层蓝白水彩模切卡纸拱门（Tunnel Book 强景深视差 + 奶油裁切厚纸边 + 洞底暖金出口光）
 * 3. 洞顶 8 根半透明冰蓝折纸冰棱柱水晶八音盒（支持单根点击弹奏 C5..C6 + 一键演奏《Jingle Bells》触发极光折射）
 * 4. 左侧覆雪树根暖窝：手绘蜷睡雪白北极狐 & 雪鸮 + 暖光纸艺提灯（点击唤醒摇尾眨眼）
 * 5. 洞底冰川暗河与暖光纸折许愿河灯放流
 */

export const ICICLE_NOTES = [
  { name: 'Do (C5)', freq: 523.25 },
  { name: 'Re (D5)', freq: 587.33 },
  { name: 'Mi (E5)', freq: 659.25 },
  { name: 'Fa (F5)', freq: 698.46 },
  { name: 'Sol (G5)', freq: 783.99 },
  { name: 'La (A5)', freq: 880.00 },
  { name: 'Si (B5)', freq: 987.77 },
  { name: 'Do (C6)', freq: 1046.50 },
];

// 《Jingle Bells》八音盒自动演奏简谱
const JINGLE_BELLS_SEQ = [
  [2, 0.00], [2, 0.24], [2, 0.48],
  [2, 0.92], [2, 1.16], [2, 1.40],
  [2, 1.84], [4, 2.08], [0, 2.34], [1, 2.58], [2, 2.86],
];

/* ==================== 1. 手绘水彩纸艺贴图生成器 ==================== */
function makeIceFlapTex() {
  const w = 512, h = 384;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f5f1e8';
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#c8dff0');
  g.addColorStop(0.5, '#9ec4e2');
  g.addColorStop(1, '#7ea8cf');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(18, 18, w - 36, h - 36, 26);
  ctx.fill();

  // 水彩冰裂与覆雪边缘
  ctx.strokeStyle = 'rgba(255, 253, 248, 0.80)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(64, 90); ctx.lineTo(190, 155); ctx.lineTo(310, 120); ctx.lineTo(440, 210);
  ctx.moveTo(190, 155); ctx.lineTo(160, 290);
  ctx.moveTo(310, 120); ctx.lineTo(345, 285);
  ctx.stroke();

  // 顶部翻折虚线（Lift-the-Flap 特征）
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = '#587194';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 34); ctx.lineTo(w - 28, 34);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#253752';
  ctx.font = 'bold 32px "Kaiti SC", "STKaiti", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦ 掀开冰面活页 · 冰窟秘境 ✦', w * 0.5, h * 0.53);
  ctx.font = '22px "Kaiti SC", "STKaiti", serif';
  ctx.fillStyle = '#385072';
  ctx.fillText('点击拉耳翻开地下隧道书', w * 0.5, h * 0.68);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeTunnelArchTex(layerIdx, totalLayers = 6) {
  const w = 1024, h = 640;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const t = layerIdx / Math.max(1, totalLayers - 1);
  const topCol = ['#eef4fa', '#dce9f6', '#c3d9ef', '#a6c4e3', '#88aed4', '#6d94be'][layerIdx] || '#b8d2ea';
  const botCol = ['#d4e2f2', '#bad0e8', '#9ebad9', '#81a2c8', '#688ab4', '#50729d'][layerIdx] || '#8fb0d4';

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;

  ctx.beginPath();
  ctx.rect(0, 0, w, h);

  const rx = THREE.MathUtils.lerp(425, 178, t);
  const ry = THREE.MathUtils.lerp(248, 134, t);
  const cy = THREE.MathUtils.lerp(368, 392, t);
  const cx = w * 0.5 + Math.sin(layerIdx * 1.3) * 16;

  ctx.moveTo(cx - rx, h);
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * Math.PI;
    const jitter = 1.0 + 0.045 * Math.sin(i * 2.7 + layerIdx * 1.9);
    ctx.lineTo(cx + Math.cos(a) * rx * jitter, cy + Math.sin(a) * ry * jitter);
  }
  ctx.lineTo(cx + rx, h);
  ctx.closePath();
  ctx.fill('evenodd');

  // 水彩岩层肌理与奶油白模切厚纸边
  ctx.strokeStyle = 'rgba(72, 102, 146, 0.28)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * Math.PI;
    const jitter = 1.0 + 0.045 * Math.sin(i * 2.7 + layerIdx * 1.9);
    const px = cx + Math.cos(a) * (rx + 18) * jitter;
    const py = cy + Math.sin(a) * (ry + 18) * jitter;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  ctx.strokeStyle = '#f8f5ec';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * Math.PI;
    const jitter = 1.0 + 0.045 * Math.sin(i * 2.7 + layerIdx * 1.9);
    const px = cx + Math.cos(a) * rx * jitter;
    const py = cy + Math.sin(a) * ry * jitter;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // 洞顶边缘装饰性水彩小冰棱剪影
  ctx.fillStyle = 'rgba(222, 242, 255, 0.88)';
  for (let k = -2; k <= 2; k++) {
    if (k === 0 && layerIdx < 3) continue;
    const ix = cx + k * (rx * 0.34);
    const iy = cy - ry * (0.92 - Math.abs(k) * 0.12);
    const ih = 30 + ((layerIdx * 17 + Math.abs(k) * 19) % 44);
    ctx.beginPath();
    ctx.moveTo(ix - 12, iy);
    ctx.lineTo(ix + 12, iy);
    ctx.lineTo(ix, iy + ih);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeCaveFloorStreamTex() {
  const w = 1024, h = 1024;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#cfdced');
  bg.addColorStop(0.25, '#eef2f6');
  bg.addColorStop(0.75, '#eef2f6');
  bg.addColorStop(1, '#cfdced');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const traceStream = () => {
    ctx.beginPath();
    ctx.moveTo(w * 0.52, h);
    ctx.bezierCurveTo(w * 0.34, h * 0.72, w * 0.68, h * 0.42, w * 0.50, 0);
  };
  traceStream();
  ctx.strokeStyle = 'rgba(252, 250, 245, 0.92)';
  ctx.lineWidth = 235;
  ctx.stroke();

  traceStream();
  const sg = ctx.createLinearGradient(0, h, 0, 0);
  sg.addColorStop(0, '#4682b4');
  sg.addColorStop(0.55, '#68a4d2');
  sg.addColorStop(1, '#bfe0f5');
  ctx.strokeStyle = sg;
  ctx.lineWidth = 188;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 250, 232, 0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 18; i++) {
    const ry = 80 + i * 52;
    const rx = w * 0.5 + Math.sin(i * 0.65) * 48;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 36 + (i % 3) * 14, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeFoxAndOwlStandeeTex() {
  const w = 512, h = 448;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // 奶油模切纸边
  ctx.fillStyle = '#faf5ea';
  ctx.beginPath();
  ctx.ellipse(250, 265, 206, 152, 0, 0, Math.PI * 2);
  ctx.fill();

  // 覆雪树根洞
  ctx.fillStyle = '#6b4d35';
  ctx.beginPath();
  ctx.moveTo(58, 396);
  ctx.quadraticCurveTo(78, 118, 224, 90);
  ctx.quadraticCurveTo(324, 105, 348, 396);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2d221c';
  ctx.beginPath();
  ctx.ellipse(215, 286, 112, 102, 0, 0, Math.PI * 2);
  ctx.fill();

  // 树根顶积雪
  ctx.fillStyle = '#f8f6f0';
  ctx.beginPath();
  ctx.ellipse(208, 104, 72, 22, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // 雪鸮
  ctx.fillStyle = '#f7f5ee';
  ctx.beginPath(); ctx.ellipse(156, 224, 32, 42, -0.08, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(162, 182, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#382a1e';
  ctx.beginPath(); ctx.arc(154, 180, 3.8, 0, Math.PI * 2); ctx.arc(170, 180, 3.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d69c3e';
  ctx.beginPath(); ctx.moveTo(162, 184); ctx.lineTo(157, 194); ctx.lineTo(167, 194); ctx.closePath(); ctx.fill();

  // 蜷睡雪白北极狐
  ctx.fillStyle = '#fcfaf4';
  ctx.beginPath(); ctx.ellipse(238, 326, 92, 48, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#edf1f7';
  ctx.beginPath(); ctx.ellipse(222, 358, 76, 24, 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fcfaf4';
  ctx.beginPath(); ctx.ellipse(298, 312, 40, 32, 0.12, 0, Math.PI * 2); ctx.fill();
  for (const [ex, ey] of [[282, 282], [312, 284]]) {
    ctx.beginPath(); ctx.moveTo(ex - 12, ey + 18); ctx.lineTo(ex, ey - 14); ctx.lineTo(ex + 12, ey + 18); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#3b3330';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(290, 312, 7, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(312, 312, 7, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.fillStyle = '#2d2624';
  ctx.beginPath(); ctx.arc(305, 324, 5, 0, Math.PI * 2); ctx.fill();

  // 暖光铜提灯
  ctx.fillStyle = '#6c4d2e';
  ctx.fillRect(386, 284, 46, 68);
  ctx.fillStyle = '#ffe594';
  ctx.fillRect(394, 294, 30, 48);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeCaveBackdropTex() {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(w * 0.5, h * 0.58, 28, w * 0.5, h * 0.58, 430);
  g.addColorStop(0, '#fff2c8');
  g.addColorStop(0.28, '#bce0f6');
  g.addColorStop(0.65, '#4b739f');
  g.addColorStop(1, '#1d3154');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIceCrystalCluster(scale = 1.0) {
  const g = new THREE.Group();
  const matMain = createPaperMat({ color: 0xd4eefc, emissive: 0x3b78b0, emissiveIntensity: 0.38 });
  const matDeep = createPaperMat({ color: 0x9cd4f5, emissive: 0x265e96, emissiveIntensity: 0.45 });
  const snowMat = createPaperMat({ color: 0xf6f8fc });
  // 底部霜雪底座 + 5 根六棱削尖水晶柱（棱柱身 + 锥尖顶）
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 0.18, 7), snowMat);
  mound.position.y = 0.09;
  g.add(mound);
  const specs = [
    [0, 0, 0.22, 1.38, 0.04, 0.02, matMain],
    [-0.32, 0.12, 0.16, 0.98, 0.28, 0.08, matDeep],
    [0.30, -0.08, 0.18, 1.12, -0.24, -0.06, matMain],
    [-0.12, -0.26, 0.13, 0.74, 0.14, -0.26, matDeep],
    [0.18, 0.24, 0.12, 0.66, -0.18, 0.22, matMain],
  ];
  for (const [x, z, r, h, tiltZ, tiltX, mMat] of specs) {
    const shard = new THREE.Group();
    const shaftH = h * 0.72;
    const tipH = h * 0.28;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r, shaftH, 6), mMat);
    shaft.position.y = shaftH * 0.5;
    shaft.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.88, tipH, 6), mMat);
    tip.position.y = shaftH + tipH * 0.5;
    tip.castShadow = true;
    shard.add(shaft, tip);
    shard.position.set(x, 0.06, z);
    shard.rotation.set(tiltX, 0, tiltZ);
    g.add(shard);
  }
  g.scale.setScalar(scale);
  return g;
}

function makeOrigamiLantern() {
  const g = new THREE.Group();
  const baseMat = createPaperMat({ color: 0xb8824a });
  const outerPetalMat = createPaperMat({ color: 0xfff4d6, emissive: 0xffb848, emissiveIntensity: 0.95, side: THREE.DoubleSide });
  const innerPetalMat = createPaperMat({ color: 0xffdf94, emissive: 0xff9e32, emissiveIntensity: 1.35, side: THREE.DoubleSide });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.07, 8), baseMat);
  base.position.y = 0.035;
  g.add(base);
  // 双层错角八瓣折纸莲花河灯
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.lineTo(0.16, 0.16);
  petalShape.lineTo(0, 0.42);
  petalShape.lineTo(-0.16, 0.16);
  petalShape.closePath();
  const petalGeo = new THREE.ShapeGeometry(petalShape);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const outer = new THREE.Mesh(petalGeo, outerPetalMat);
    outer.position.set(Math.sin(a) * 0.22, 0.07, Math.cos(a) * 0.22);
    outer.rotation.y = a;
    outer.rotation.x = 0.48;
    g.add(outer);

    const a2 = a + Math.PI / 6;
    const inner = new THREE.Mesh(petalGeo, innerPetalMat);
    inner.scale.setScalar(0.76);
    inner.position.set(Math.sin(a2) * 0.14, 0.09, Math.cos(a2) * 0.14);
    inner.rotation.y = a2;
    inner.rotation.x = 0.22;
    g.add(inner);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), innerPetalMat);
  core.position.y = 0.20;
  const halo = makeSoftGlowHalo(1.55, 0xffd27a, 0.65);
  halo.position.y = 0.34;
  g.add(core, halo);
  return g;
}

/* ==================== 2. 主构建入口：路线 2 冰窟隧道书 ==================== */
export function buildRoute2IceCave(scene, manager, pathCenterX) {
  const root = new THREE.Group();
  root.name = 'papercraft-route2-ice-cave';
  scene.add(root);

  const interactiveMeshes = [];
  const registerHit = (obj, actionId, payload = null) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData = child.userData || {};
        child.userData.route2Action = actionId;
        if (payload !== null) child.userData.route2Payload = payload;
        interactiveMeshes.push(child);
      }
    });
  };

  // ── A. 主干道桥头结冰浅滩：可掀开的「冰面活页（Lift-the-Flap）」──
  const flapZ = -45.2;
  const flapX = pathCenterX(flapZ) - 3.65;
  const flapWrap = new THREE.Group();
  flapWrap.position.set(flapX, 0.05, flapZ);
  root.add(flapWrap);

  const flapHinge = new THREE.Group();
  flapHinge.position.set(0, 0, -1.25);
  flapWrap.add(flapHinge);

  const flapGeo = new THREE.BoxGeometry(3.5, 0.08, 2.5);
  flapGeo.translate(0, 0, 1.25);
  const flapMat = createPaperMat({ map: makeIceFlapTex(), emissive: 0x1c2c42, emissiveIntensity: 0.28 });
  const flapCard = new THREE.Mesh(flapGeo, flapMat);
  flapCard.receiveShadow = true;
  flapCard.castShadow = true;
  flapHinge.add(flapCard);

  const pullEar = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.07, 0.72),
    createPaperMat({ color: 0xf7f2e6, emissive: 0x2c3648, emissiveIntensity: 0.25 }),
  );
  pullEar.position.set(1.92, 0.02, 1.65);
  flapHinge.add(pullEar);

  const flapHalo = makeSoftGlowHalo(2.6, 0x9ce2ff, 0.54);
  flapHalo.position.set(0, 0.45, 0.1);
  flapWrap.add(flapHalo);
  registerHit(flapWrap, 'enter-route2');

  // ── B. 地下隧道书剧场舞台（安置在左侧 x = -42 净空区，0 遮挡主谷与路线 1）──
  const caveOrigin = new THREE.Vector3(-42.0, 0.0, -56.0);
  const caveGroup = new THREE.Group();
  caveGroup.position.copy(caveOrigin);
  root.add(caveGroup);

  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 24),
    createPaperMat({ map: makeCaveFloorStreamTex(), emissive: 0x16263d, emissiveIntensity: 0.25 }),
  );
  floorMesh.rotation.x = -Math.PI * 0.5;
  floorMesh.position.set(0, 0.02, -8.5);
  floorMesh.receiveShadow = true;
  registerHit(floorMesh, 'launch-lantern');
  caveGroup.add(floorMesh);

  // 6 层隧道书蓝白水彩拱门
  const archMats = [];
  for (let i = 0; i < 6; i++) {
    const tex = makeTunnelArchTex(i, 6);
    const mat = createPaperMat({
      map: tex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      emissive: 0x1b304f,
      emissiveIntensity: 0.22 + i * 0.04,
    });
    archMats.push(mat);
    const w = 18.8 - i * 0.9;
    const h = 11.4 - i * 0.45;
    const arch = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    arch.position.set(0, h * 0.5 - 0.1, -i * 2.85);
    arch.castShadow = i < 3;
    arch.receiveShadow = true;
    caveGroup.add(arch);
  }

  // 洞底暖金出口背景板 + 两侧前景冰晶簇
  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    createPaperMat({ map: makeCaveBackdropTex(), emissive: 0x3b4d6b, emissiveIntensity: 0.45 }),
  );
  backWall.position.set(0, 4.8, -17.4);
  caveGroup.add(backWall);

  const crL = makeIceCrystalCluster(1.1);
  crL.position.set(-5.8, 0, -1.2);
  const crR = makeIceCrystalCluster(1.0);
  crR.position.set(4.8, 0, -3.6);
  const crFar = makeIceCrystalCluster(0.85);
  crFar.position.set(3.4, 0, -9.2);
  caveGroup.add(crL, crR, crFar);

  const auroraGlow = makeSoftGlowHalo(14.5, 0x7df5d4, 0.0);
  auroraGlow.position.set(0, 5.4, -10.2);
  caveGroup.add(auroraGlow);

  // ── C. 8 根半透明冰蓝折纸冰棱柱水晶八音盒 ──
  const icicles = [];
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const x = THREE.MathUtils.lerp(-4.9, 4.9, u);
    const len = 2.65 - Math.abs(u - 0.5) * 1.15 + (i % 2) * 0.22;
    const pivot = new THREE.Group();
    pivot.position.set(x, 7.65 - Math.abs(u - 0.5) * 0.65, -3.2 - (i % 2) * 0.6);

    const mat = createPaperMat({
      color: 0xbce6ff,
      emissive: 0x3a88c8,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.90,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, len, 5), mat);
    cone.rotation.x = Math.PI;
    cone.position.y = -len * 0.5;
    cone.castShadow = true;
    const glow = makeSoftGlowHalo(1.5, 0x9ceeff, 0.25);
    glow.position.y = -len * 0.6;
    pivot.add(cone, glow);
    registerHit(pivot, 'icicle', i);
    caveGroup.add(pivot);
    icicles.push({ pivot, mat, glow, ringT: 0, baseColor: new THREE.Color(0x3a88c8) });
  }

  // ── D. 左侧树根暖窝：雪白北极狐 & 雪鸮 + 暖光纸艺提灯（接入独立手绘厚卡纸分层立片热覆写）──
  const nookGroup = new THREE.Group();
  nookGroup.position.set(-4.1, 0.05, -4.4);
  nookGroup.rotation.y = 0.28;
  const nookCard = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 4.2),
    createPaperMat({
      map: makeFoxAndOwlStandeeTex(),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      emissive: 0x2c2620,
      emissiveIntensity: 0.30,
    }),
  );
  nookCard.position.y = 2.1;
  nookCard.castShadow = true;

  // 手绘厚卡纸双分层立片（北极狐前景层 + 雪鸮枝头后景层 + 洞顶冰棱风铃装饰），切图就绪后自动亮出取代程序化插画
  const foxCardMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x2e2822, emissiveIntensity: 0.30 });
  const foxCardMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.6), foxCardMat);
  foxCardMesh.position.set(0.35, 1.32, 0.28);
  foxCardMesh.castShadow = true;
  foxCardMesh.visible = false;
  registerRouteCutoutSlot('arctic_fox', foxCardMat, { onApplied: () => { foxCardMesh.visible = true; nookCard.visible = false; } });

  const owlCardMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x2e2822, emissiveIntensity: 0.30 });
  const owlCardMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.5), owlCardMat);
  owlCardMesh.position.set(-1.15, 2.95, 0.08);
  owlCardMesh.castShadow = true;
  owlCardMesh.visible = false;
  registerRouteCutoutSlot('snow_owl', owlCardMat, { onApplied: () => { owlCardMesh.visible = true; } });

  const chimeCardMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x3b78b8, emissiveIntensity: 0.44 });
  const chimeCardMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 2.3), chimeCardMat);
  chimeCardMesh.position.set(0, 7.2, -2.5);
  chimeCardMesh.visible = false;
  registerRouteCutoutSlot('icicle_chime', chimeCardMat, { onApplied: () => { chimeCardMesh.visible = true; } });
  caveGroup.add(chimeCardMesh);

  const nookLanternHalo = makeSoftGlowHalo(2.3, 0xffcf72, 0.62);
  nookLanternHalo.position.set(1.45, 1.35, 0.16);
  const nookGround = makeGroundWarmDecal(4.2, 0xffc66e, 0.26);
  nookGroup.add(nookCard, foxCardMesh, owlCardMesh, nookLanternHalo, nookGround);
  registerHit(nookGroup, 'fox-owl');
  caveGroup.add(nookGroup);

  // ── E. 地下暗河暖光纸折河灯漂流队列 ──
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.4, 0.06, 1.6),
    new THREE.Vector3(-1.3, 0.06, -3.5),
    new THREE.Vector3(1.4, 0.06, -9.5),
    new THREE.Vector3(0.0, 0.06, -15.8),
  ]);
  const lanterns = [];
  for (let i = 0; i < 3; i++) {
    const l = makeOrigamiLantern();
    caveGroup.add(l);
    lanterns.push({ mesh: l, u: 0.14 + i * 0.28, speed: 0.042 + i * 0.004 });
  }

  // ── F. 机关状态与驱动 API ──
  let flapOpenT = 0;
  let flapTarget = 0;
  let foxWakeT = 0;
  let auroraBoostT = 0;
  let autoMelodyTimer = -1;
  let autoMelodyIdx = 0;
  let playedNotes = 0;
  let foxWakes = 0;
  let launchedLanterns = 0;
  let onAutoNoteCb = null;

  function strikeIcicle(idx) {
    const i = ((idx % 8) + 8) % 8;
    icicles[i].ringT = 1.4;
    playedNotes += 1;
    if (playedNotes > 0 && playedNotes % 6 === 0) {
      auroraBoostT = 4.2;
    }
    return ICICLE_NOTES[i];
  }

  function playJingleBells(onNote = null) {
    autoMelodyTimer = 0;
    autoMelodyIdx = 0;
    onAutoNoteCb = onNote;
    auroraBoostT = 5.5;
  }

  function wakeFoxAndOwl() {
    foxWakeT = 2.4;
    foxWakes += 1;
    return foxWakes;
  }

  function launchCaveLantern() {
    launchedLanterns += 1;
    const l = makeOrigamiLantern();
    caveGroup.add(l);
    lanterns.push({ mesh: l, u: 0.02, speed: 0.055 });
    if (lanterns.length > 9) {
      const old = lanterns.shift();
      caveGroup.remove(old.mesh);
    }
    return launchedLanterns;
  }

  function update(dt, elapsed) {
    flapOpenT += (flapTarget - flapOpenT) * Math.min(1, dt * 6.5);
    flapHinge.rotation.x = -flapOpenT * Math.PI * 0.64;
    flapHalo.material.opacity = (0.42 + Math.sin(elapsed * 3.2) * 0.12) * (1 - flapOpenT * 0.6);

    for (let i = 0; i < icicles.length; i++) {
      const ic = icicles[i];
      if (ic.ringT > 0) {
        ic.ringT = Math.max(0, ic.ringT - dt);
        const p = ic.ringT / 1.4;
        ic.pivot.rotation.z = Math.sin(elapsed * 22 + i) * 0.11 * p;
        ic.mat.emissive.setHex(0xffda84).lerp(ic.baseColor, 1 - p);
        ic.mat.emissiveIntensity = 0.42 + p * 1.45;
        ic.glow.material.opacity = 0.25 + p * 0.68;
      } else {
        ic.pivot.rotation.z = Math.sin(elapsed * 1.2 + i) * 0.012;
        ic.mat.emissive.copy(ic.baseColor);
        ic.mat.emissiveIntensity = 0.42;
        ic.glow.material.opacity = 0.22 + Math.sin(elapsed * 2.4 + i) * 0.05;
      }
    }

    if (autoMelodyTimer >= 0) {
      autoMelodyTimer += dt;
      while (autoMelodyIdx < JINGLE_BELLS_SEQ.length && autoMelodyTimer >= JINGLE_BELLS_SEQ[autoMelodyIdx][1]) {
        const noteIdx = JINGLE_BELLS_SEQ[autoMelodyIdx][0];
        const info = strikeIcicle(noteIdx);
        if (typeof onAutoNoteCb === 'function') onAutoNoteCb(info, noteIdx);
        autoMelodyIdx += 1;
      }
      if (autoMelodyIdx >= JINGLE_BELLS_SEQ.length) {
        autoMelodyTimer = -1;
      }
    }

    if (auroraBoostT > 0) {
      auroraBoostT = Math.max(0, auroraBoostT - dt);
      const a = Math.min(1, auroraBoostT / 1.4);
      auroraGlow.material.opacity = a * (0.48 + Math.sin(elapsed * 4.2) * 0.10);
      archMats.forEach((m, i) => {
        m.emissiveIntensity = 0.22 + i * 0.04 + a * 0.26;
      });
    } else {
      auroraGlow.material.opacity = 0.08 + Math.sin(elapsed * 1.6) * 0.03;
    }

    if (foxWakeT > 0) {
      foxWakeT = Math.max(0, foxWakeT - dt);
      const p = foxWakeT / 2.4;
      nookGroup.rotation.z = Math.sin(elapsed * 10.0) * 0.075 * p;
      nookCard.position.y = 2.1 + Math.abs(Math.sin(elapsed * 9.0)) * 0.16 * p;
    } else {
      nookGroup.rotation.z = 0;
      nookCard.position.y = 2.1;
    }

    for (const l of lanterns) {
      l.u = (l.u + l.speed * dt) % 1.0;
      const p = streamCurve.getPointAt(l.u);
      l.mesh.position.set(p.x, p.y + Math.sin(elapsed * 3.0 + l.u * 12) * 0.04, p.z);
      l.mesh.rotation.y = elapsed * 0.45 + l.u * 6.0;
    }
  }

  return {
    root,
    caveGroup,
    flapWrap,
    caveOrigin,
    flapPos: new THREE.Vector3(flapX, 0, flapZ),
    interactiveMeshes,
    setFlapOpen: (open) => { flapTarget = open ? 1 : 0; },
    setFlapAnalog: (t) => {
      const clamped = THREE.MathUtils.clamp(Number(t) || 0, 0, 1);
      flapTarget = clamped;
      flapOpenT = clamped;
      flapHinge.rotation.x = -flapOpenT * Math.PI * 0.64;
      return flapOpenT;
    },
    getFlapAnalog: () => flapOpenT,
    strikeIcicle,
    playJingleBells,
    wakeFoxAndOwl,
    launchCaveLantern,
    getState: () => ({
      flapOpen: flapTarget > 0.5,
      playedNotes,
      foxWakes,
      launchedLanterns,
      activeLanterns: lanterns.length,
      auroraActive: auroraBoostT > 0.05,
    }),
    update,
  };
}
