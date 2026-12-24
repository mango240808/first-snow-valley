/**
 * 《边角账》Papercraft 3D 立体纸艺场景（前半部：封面 / 序页 / 第一~三开页）
 * Round 12 精绘版：
 * - 优先使用 cutouts/ 透明 WebP 手绘纸艺切图 + paperkit-3d.js imageCard()（自带卡纸厚度、纸纤维、切边投影与牛皮纸背）
 * - 叠合柔和光晕贴花（makeSoftGlowHalo / makeGroundWarmDecal，对齐原 8.5 分立体书）
 * - 未放入切图时自动无缝回退至程序化厚卡纸剪影（0 报错），完整保留 6 大机关、动态叠字与全部回调
 */

import * as THREE from '../vendor/three.module.min.js';
import { makeCard, hinge, paperMaterial } from './lib/paperkit-3d.js';
import { FlapSpring } from './lib/paper-motion.js';
import { makeLedgerImageCard, makeSoftGlowHalo, makeGroundWarmDecal } from './ledger-cutouts.js';
import { createCurtainPetalsFX, createBranchSnowRipplesFX } from './ledger-poetic-fx.js?v=20261224r50b4';

export const BOOK_HALF_W = 5.4;
export const BOOK_H = 6.2;

/**
 * 全书唯一书页微拱曲面高度函数（x ∈ [-BOOK_HALF_W, +BOOK_HALF_W]）
 * 书脊 x=0 处微凹为 0，页心 |x|≈2.7 处柔和拱起 +0.15，页外缘 |x|=5.4 回落至 +0.04
 */
export function samplePageArchY(x) {
  const u = Math.min(1, Math.abs(x) / BOOK_HALF_W);
  return Math.sin(u * Math.PI) * 0.145 + u * 0.035;
}

/**
 * 为任意 3D 机关对象及其子网格打上可交互标记，供 main.js Raycaster 直触拾取
 */
export function tagInteractive(obj, payload) {
  if (!obj) return obj;
  obj.userData.ledgerInteractive = payload;
  obj.traverse((o) => {
    o.userData.ledgerInteractive = payload;
  });
  return obj;
}

/**
 * 贴合书页微拱曲面的手绘地景/地板/冰河/地毯切图贴片（零悬空、零穿模、开启 polygonOffset 防闪烁）
 */
export function makeCurvedGroundPatch(cutouts, key, {
  width = 4.0,
  depth = null,
  x = 0,
  z = 0,
  yOffset = 0.028,
  yaw = 0,
  flipX = false,
  opacity = 1.0,
  alphaTest = 0.22,
  segX = 20,
  segZ = 4,
  renderOrder = 1,
} = {}) {
  const img = cutouts?.get?.(key);
  if (!img) return null;
  const aspect = cutouts.getAspect(key) || 1;
  const finalDepth = depth ?? (width / aspect);

  const geo = new THREE.PlaneGeometry(width, finalDepth, segX, segZ);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const ly = pos.getY(i);
    const worldX = x + lx * cosY - ly * sinY;
    pos.setZ(i, samplePageArchY(worldX) + yOffset);
    if (flipX) uv.setX(i, 1 - uv.getX(i));
  }
  pos.needsUpdate = true;
  if (flipX) uv.needsUpdate = true;
  geo.computeVertexNormals();

  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const isSemi = opacity < 0.995;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.95,
    metalness: 0,
    transparent: isSemi,
    opacity,
    alphaTest: isSemi ? 0.03 : alphaTest,
    depthWrite: !isSemi,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(-Math.PI / 2, yaw, 0);
  mesh.position.set(x, 0, z);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = renderOrder;
  return mesh;
}

function matteMat(color, opts = {}) {
  return paperMaterial({
    color,
    normalMap: opts.normalMap || null,
    normalScale: opts.normalScale ?? 0.32,
    map: opts.map || null,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    emissive: opts.emissive || null,
    emissiveIntensity: opts.emissiveIntensity ?? 0.7,
    alphaTest: opts.alphaTest || 0,
  });
}

function addShadowMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** 创建带纸纹/深褐切边的纸艺剪影卡纸（无切图时的回退几何） */
function buildCutoutCard(pts, paper, {
  base = '#475c61',
  accent = null,
  thickness = 0.055,
  pxPerUnit = 72,
  seed = 1,
  back = 'kraft',
  drawDetail = null,
} = {}) {
  return makeCard(pts, {
    paper,
    thickness,
    pxPerUnit,
    seed,
    back,
    ink: '#362a21',
    edgeWidth: 0.04,
    contact: { amount: 0.12, height: 0.30 },
    paint(P) {
      P.fill(base);
      if (P.g && P.box) {
        const g = P.g;
        const { x0, y0, x1, y1 } = P.box;
        const h = Math.max(0.01, y1 - y0);
        const w = Math.max(0.01, x1 - x0);
        P.clip();
        // 水彩顶暖底深渐变晕染
        const wash = g.createLinearGradient(0, y1, 0, y0);
        wash.addColorStop(0, 'rgba(255, 246, 228, 0.22)');
        wash.addColorStop(0.55, 'rgba(255, 240, 215, 0.04)');
        wash.addColorStop(1, 'rgba(42, 28, 18, 0.24)');
        g.fillStyle = wash;
        g.fillRect(x0, y0, w, h);
        // 细腻冷压纸纤维微痕
        const rng = P.r || Math.random;
        g.strokeStyle = 'rgba(255, 248, 232, 0.09)';
        g.lineWidth = Math.max(0.008, h * 0.004);
        for (let i = 0; i < 18; i++) {
          const fx = x0 + rng() * w;
          const fy = y0 + rng() * h;
          const len = (0.04 + rng() * 0.12) * w;
          const ang = (rng() - 0.5) * 0.55;
          g.beginPath();
          g.moveTo(fx, fy);
          g.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
          g.stroke();
        }
        g.restore();
      }
      if (accent) {
        P.layer(pts.map(([x, y]) => [x * 0.86, y * 0.88 + 0.08]), accent, {
          shadow: 0.45,
          lip: 0.65,
          shade: 0.35,
        });
      }
      if (drawDetail) drawDetail(P);
    },
  });
}

function pinePts(w = 1.0, h = 2.0) {
  return [
    [-w * 0.14, 0], [-w * 0.14, h * 0.18],
    [-w * 0.52, h * 0.20], [-w * 0.24, h * 0.44],
    [-w * 0.44, h * 0.46], [-w * 0.18, h * 0.72],
    [-w * 0.32, h * 0.74], [0, h],
    [w * 0.32, h * 0.74], [w * 0.18, h * 0.72],
    [w * 0.44, h * 0.46], [w * 0.24, h * 0.44],
    [w * 0.52, h * 0.20], [w * 0.14, h * 0.18],
    [w * 0.14, 0],
  ];
}

function makeFacelessFigure(paper, {
  height = 1.4,
  coat = '#c9beab',
  scarf = null,
  leaning = false,
  child = false,
  holdingBaby = false,
  seed = 11,
} = {}) {
  const w = child ? height * 0.34 : height * 0.40;
  const h = height;
  const leanX = leaning ? w * 0.22 : 0;
  const pts = [
    [-w * 0.36, 0], [-w * 0.44, h * 0.56], [-w * 0.32 + leanX * 0.6, h * 0.74],
    [-w * 0.22 + leanX, h * 0.80], [-w * 0.24 + leanX, h * 0.92], [0 + leanX, h],
    [w * 0.24 + leanX, h * 0.92], [w * 0.22 + leanX, h * 0.79], [w * 0.38 + leanX * 0.5, h * 0.66],
    [w * 0.44, h * 0.46], [w * 0.34, 0],
  ];
  return buildCutoutCard(pts, paper, {
    base: coat,
    thickness: 0.048,
    pxPerUnit: 84,
    seed,
    drawDetail(P) {
      if (scarf) {
        P.layer([
          [-w * 0.34 + leanX * 0.6, h * 0.70], [w * 0.34 + leanX * 0.5, h * 0.70],
          [w * 0.28 + leanX * 0.4, h * 0.79], [-w * 0.28 + leanX * 0.6, h * 0.79],
        ], scarf, { shadow: 0.55, lip: 0.5 });
        P.layer([
          [-w * 0.32 + leanX * 0.6, h * 0.71], [-w * 0.54 + leanX * 0.5, h * 0.54],
          [-w * 0.40 + leanX * 0.5, h * 0.50], [-w * 0.20 + leanX * 0.6, h * 0.69],
        ], scarf, { shadow: 0.45, lip: 0.4 });
      }
      if (holdingBaby) {
        P.layer([
          [-w * 0.04, h * 0.48], [w * 0.38, h * 0.56],
          [w * 0.34, h * 0.71], [-w * 0.08, h * 0.64],
        ], '#ecd9bc', { shadow: 0.45, lip: 0.5 });
      }
    },
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// 第 0 页 · 封面（合上的灰布面旧账本 + 斜缝线翘起线头 + 右下深蓝布补丁）
// ═══════════════════════════════════════════════════════════════════════════════
export function buildCoverScene({ textures }) {
  const root = new THREE.Group();
  root.name = 'page_cover';

  const clothMat = matteMat('#e2ded6', {
    map: textures.grey_cloth_cover_albedo,
    normalMap: textures.grey_cloth_cover_normal,
    normalScale: 0.55,
  });
  const pagesSideMat = matteMat('#f2eadc', {
    map: textures.ledger_page_cream_albedo,
    normalMap: textures.ledger_page_cream_normal,
    normalScale: 0.32,
  });

  const bookPivot = new THREE.Group();
  bookPivot.rotation.y = -0.26;
  bookPivot.scale.setScalar(1.14);
  root.add(bookPivot);

  addShadowMesh(bookPivot, new THREE.BoxGeometry(5.8, 0.72, 6.8), pagesSideMat, [0.06, 0.36, 0]);
  addShadowMesh(bookPivot, new THREE.BoxGeometry(6.08, 0.14, 7.08), clothMat, [0, 0.76, 0]);
  addShadowMesh(bookPivot, new THREE.BoxGeometry(6.08, 0.14, 7.08), clothMat, [0, 0.07, 0]);
  // 立体弧形手工布面书脊 + 5 组锁线压槽筋
  const spineArc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 7.08, 18, 1, false, Math.PI * 0.5, Math.PI), clothMat);
  spineArc.rotation.x = Math.PI / 2;
  spineArc.position.set(-2.96, 0.42, 0);
  spineArc.castShadow = true;
  spineArc.receiveShadow = true;
  bookPivot.add(spineArc);

  const spineCordMat = matteMat('#9c866e');
  for (let k = -2; k <= 2; k++) {
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.024, 6, 16, Math.PI), spineCordMat);
    cord.rotation.y = Math.PI * 0.5;
    cord.position.set(-2.96, 0.42, k * 1.22);
    bookPivot.add(cord);
  }
  // 封面压凹内框线（手工精装质感）
  const debossMat = matteMat('#46423d');
  addShadowMesh(bookPivot, new THREE.BoxGeometry(0.05, 0.03, 7.02), debossMat, [-2.46, 0.836, 0]);
  addShadowMesh(bookPivot, new THREE.BoxGeometry(4.92, 0.015, 0.03), debossMat, [0.22, 0.835, -3.14]);
  addShadowMesh(bookPivot, new THREE.BoxGeometry(4.92, 0.015, 0.03), debossMat, [0.22, 0.835, 3.14]);
  addShadowMesh(bookPivot, new THREE.BoxGeometry(0.03, 0.015, 6.28), debossMat, [2.68, 0.835, 0]);

  // 2 枚右下/右上暗旧黄铜书角护片
  const brassCornerMat = new THREE.MeshStandardMaterial({ color: '#7a5c38', roughness: 0.52, metalness: 0.58 });
  for (const cz of [-3.30, 3.30]) {
    addShadowMesh(bookPivot, new THREE.BoxGeometry(0.56, 0.16, 0.48), brassCornerMat, [2.78, 0.76, cz]);
  }

  // 斜向手工缝线（从书脊上方斜穿至右下角，不齐针脚 + 翘起未剪线头）
  const threadMat = matteMat('#a48c74');
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.035), threadMat);
    st.position.set(-2.2 + t * 3.15, 0.845, -3.3 + t * 6.4);
    st.rotation.y = -0.45 + Math.sin(i * 1.9) * 0.08;
    st.castShadow = true;
    bookPivot.add(st);
  }
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.95, 0.845, 3.05),
    new THREE.Vector3(1.38, 0.90, 2.75),
    new THREE.Vector3(1.62, 1.05, 2.38),
    new THREE.Vector3(1.52, 1.18, 2.15),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.022, 6, false), threadMat);
  tailMesh.castShadow = true;
  bookPivot.add(tailMesh);

  // 右下角深蓝粗织布补丁
  const patchMat = new THREE.MeshStandardMaterial({
    map: textures.blue_cloth_patch,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.96,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.65), patchMat);
  patch.rotation.set(-Math.PI / 2, 0, 0.06);
  patch.position.set(1.85, 0.842, 1.88);
  patch.receiveShadow = true;
  bookPivot.add(patch);

  // 桌角虚化参照物：深蓝立体书一角 + 暖黄台灯柔光贴花（0 刺眼过曝）
  addShadowMesh(root, new THREE.BoxGeometry(3.2, 0.48, 3.8), matteMat('#243857'), [-5.4, 0.24, -1.6], [0, 0.34, 0]);
  addShadowMesh(root, new THREE.CylinderGeometry(0.55, 0.62, 0.9, 12), matteMat('#5b462e'), [-5.6, 0.45, -4.4]);
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.65, 10), new THREE.MeshBasicMaterial({ color: '#ffd28a' }));
  flame.position.set(-5.6, 0.98, -4.4);
  root.add(flame);

  const lampHalo = makeSoftGlowHalo(3.4, 0xffd188, 0.50);
  lampHalo.position.set(-5.6, 1.12, -4.2);
  const lampDecal = makeGroundWarmDecal(6.2, 0xffc670, 0.20);
  lampDecal.position.set(-4.2, 0.03, -2.5);
  root.add(lampHalo, lampDecal);

  return {
    root,
    isClosedCover: true,
    onEnter() {},
    update(dt, t) {
      bookPivot.position.y = Math.sin(t * 0.9) * 0.008;
      tailMesh.rotation.z = Math.sin(t * 1.4) * 0.03;
      lampHalo.material.opacity = 0.46 + Math.sin(t * 1.7) * 0.04;
    },
    setProgress() {},
    getProgress: () => 0,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 序页 · 没画完的路（四层纸景逐层 0.25s 错峰立起 + 拉条红线硬停断桥）
// ═══════════════════════════════════════════════════════════════════════════════
export function buildPrologueSpread({ paper, textures, cutouts, callbacks }) {
  const root = new THREE.Group();
  root.name = 'page_prologue';

  const springs = [];
  const hinges = [];
  function addPopPiece(obj, { x = 0, z = 0, yaw = 0, delay = 0, size = 0.5 } = {}) {
    const sp = new FlapSpring({ size });
    const h = hinge(obj, { at: new THREE.Vector3(x, samplePageArchY(x) + 0.012, z), yaw, open: 0, size, delay, spring: sp });
    root.add(h.group);
    hinges.push({ h, delay, target: 1 });
    springs.push(sp);
    return h;
  }

  // 融雪冰河（优先铺设 2 段错落手绘撕纸碎冰河岸，精准贴合书页拱度并避开下方账面手写字）
  const riverSegA = makeCurvedGroundPatch(cutouts, 'env_river_ice_bank', {
    width: 3.55, x: -1.16, z: -0.92, yaw: -1.32, yOffset: 0.026, renderOrder: 1,
  });
  const riverSegB = makeCurvedGroundPatch(cutouts, 'env_river_ice_bank', {
    width: 3.05, x: -0.78, z: 0.78, yaw: -1.48, yOffset: 0.036, flipX: true, renderOrder: 2,
  });
  if (riverSegA && riverSegB) {
    root.add(riverSegA, riverSegB);
  } else {
    const riverShape = new THREE.Shape();
    riverShape.moveTo(-2.4, -2.5);
    riverShape.quadraticCurveTo(-1.3, -1.0, -1.7, 0.3);
    riverShape.quadraticCurveTo(-2.1, 1.5, -1.1, 2.5);
    riverShape.lineTo(-0.05, 2.5);
    riverShape.quadraticCurveTo(-0.85, 1.3, -0.42, 0.1);
    riverShape.quadraticCurveTo(-0.1, -1.1, -1.25, -2.5);
    riverShape.closePath();
    const river = new THREE.Mesh(
      new THREE.ShapeGeometry(riverShape),
      matteMat('#87a6c0', { normalMap: textures.cardstock_cutout_normal, normalScale: 0.28 })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.y = samplePageArchY(-1.2) + 0.028;
    river.receiveShadow = true;
    root.add(river);
  }

  // Layer 1（前景压角，delay 0.0s）：左右角深色松林框景，严守避让中下部账面文字与右页留白
  const fgCornerL = makeLedgerImageCard(cutouts, 'env_fg_pine_corner', { height: 1.72, paper, thickness: 0.055, rim: 0 });
  const fgCornerR = makeLedgerImageCard(cutouts, 'env_fg_pine_corner', { height: 1.66, paper, thickness: 0.055, flipX: true, rim: 0 });
  if (fgCornerL && fgCornerR) {
    addPopPiece(fgCornerL, { x: -4.45, z: 1.55, yaw: 0.14, delay: 0.0, size: 0.42 });
    addPopPiece(fgCornerR, { x: 4.46, z: 1.62, yaw: -0.14, delay: 0.05, size: 0.42 });
  } else {
    const fgLeftPines = makeLedgerImageCard(cutouts, 's1_pine_trio', { height: 1.98, paper, thickness: 0.055, rim: 0 });
    const fgRightPines = makeLedgerImageCard(cutouts, 's1_pine_trio', { height: 1.82, paper, thickness: 0.055, flipX: true, rim: 0 });
    if (fgLeftPines && fgRightPines) {
      addPopPiece(fgLeftPines, { x: -3.28, z: 1.92, yaw: 0.08, delay: 0.0, size: 0.42 });
      addPopPiece(fgRightPines, { x: 3.38, z: 1.90, yaw: -0.08, delay: 0.05, size: 0.42 });
    } else {
      addPopPiece(buildCutoutCard([[-2.4, 0], [-2.2, 0.55], [-0.9, 0.72], [0.2, 0.45], [0.8, 0]], paper, { base: '#d9dfe6', seed: 11 }), { x: -2.8, z: 2.05, delay: 0.0, size: 0.35 });
      addPopPiece(buildCutoutCard([[-1.8, 0], [-1.1, 0.52], [0.3, 0.66], [1.6, 0.38], [1.9, 0]], paper, { base: '#d9dfe6', seed: 12 }), { x: 2.8, z: 2.05, delay: 0.05, size: 0.35 });
      [[-4.2, 1.85, 0.9, 1.65], [-3.4, 1.95, 0.78, 1.38], [3.6, 1.85, 0.95, 1.72], [4.3, 1.92, 0.75, 1.32]].forEach(([px, pz, pw, ph], i) => {
        addPopPiece(buildCutoutCard(pinePts(pw, ph), paper, { base: '#2c3d41', accent: '#3d5155', seed: 20 + i }), { x: px, z: pz, delay: 0.06 + i * 0.03, size: 0.4 });
      });
    }
  }

  // Layer 2（中景主机关，delay 0.25s）：左半段断桥对齐书脊 + 左桥头雪石灌木点缀
  const bridgeCut = makeLedgerImageCard(cutouts, 's1_bridge_left_broken', { height: 1.88, paper, thickness: 0.068, rim: 0 });
  if (bridgeCut) {
    addPopPiece(bridgeCut, { x: -1.62, z: 0.25, delay: 0.25, size: 0.6 });
  } else {
    const bridgeGroup = new THREE.Group();
    const woodMat = matteMat('#9d7752', { normalMap: textures.cardstock_cutout_normal, normalScale: 0.36 });
    addShadowMesh(bridgeGroup, new THREE.BoxGeometry(2.85, 0.08, 1.15), woodMat, [-1.42, 0.82, 0], [0, 0, 0.14]);
    addShadowMesh(bridgeGroup, new THREE.BoxGeometry(0.11, 0.10, 1.17), matteMat('#f2eadb'), [-0.01, 1.02, 0], [0, 0, 0.14]);
    addShadowMesh(bridgeGroup, new THREE.BoxGeometry(0.14, 0.95, 0.14), woodMat, [-0.95, 0.45, 0.48]);
    addShadowMesh(bridgeGroup, new THREE.BoxGeometry(0.14, 0.95, 0.14), woodMat, [-0.95, 0.45, -0.48]);
    for (const rz of [-0.54, 0.54]) {
      addShadowMesh(bridgeGroup, new THREE.BoxGeometry(2.85, 0.06, 0.05), woodMat, [-1.42, 1.28, rz], [0, 0, 0.14]);
      for (let k = 0; k < 4; k++) {
        addShadowMesh(bridgeGroup, new THREE.BoxGeometry(0.06, 0.56, 0.05), woodMat, [-2.65 + k * 0.82, 0.91 + k * 0.11, rz]);
      }
    }
    addPopPiece(bridgeGroup, { x: -0.02, z: 0.25, delay: 0.25, size: 0.6 });
  }
  const bridgeShrub = makeLedgerImageCard(cutouts, 'env_snow_shrubs_rocks', { height: 0.84, paper, thickness: 0.048, rim: 0 });
  if (bridgeShrub) {
    addPopPiece(bridgeShrub, { x: -3.52, z: 0.58, yaw: 0.08, delay: 0.18, size: 0.38 });
  }

  // Layer 3（中远景，delay 0.46–0.58s）：层叠雪丘 + 左右岸松林 + 右岸未画完暖光小木屋（右页中下部严守留白）
  const leftSnowRidge = makeLedgerImageCard(cutouts, 'env_snow_hill_wide', { height: 1.32, paper, thickness: 0.055, rim: 0 });
  if (leftSnowRidge) {
    addPopPiece(leftSnowRidge, { x: -2.42, z: -1.24, delay: 0.46, size: 0.54 });
  }
  const rightFarRidge = makeLedgerImageCard(cutouts, 'env_snow_hill_wide', { height: 1.08, paper, thickness: 0.052, flipX: true, rim: 0 });
  if (rightFarRidge) {
    addPopPiece(rightFarRidge, { x: 2.38, z: -1.46, delay: 0.52, size: 0.52 });
  }

  const backPinesL = makeLedgerImageCard(cutouts, 's1_pine_trio', { height: 2.04, paper, thickness: 0.055, flipX: true, rim: 0 });
  const backPinesR = makeLedgerImageCard(cutouts, 's1_pine_trio', { height: 1.48, paper, thickness: 0.05, rim: 0 });
  if (backPinesL && backPinesR) {
    addPopPiece(backPinesL, { x: -3.72, z: -0.64, delay: 0.48, size: 0.48 });
    addPopPiece(backPinesR, { x: 1.65, z: -0.90, delay: 0.50, size: 0.45 });
  } else {
    [[-3.9, -0.35, 1.05, 1.95], [-2.95, -0.45, 0.85, 1.55], [2.4, -0.55, 0.72, 1.3]].forEach(([px, pz, pw, ph], i) => {
      addPopPiece(buildCutoutCard(pinePts(pw, ph), paper, { base: '#2c3d41', accent: '#445a60', seed: 40 + i }), { x: px, z: pz, delay: 0.48 + i * 0.04, size: 0.48 });
    });
  }

  const cabinCut = makeLedgerImageCard(cutouts, 's1_cabin_unfinished', {
    height: 1.94, paper, thickness: 0.06, opacity: 0.90, transparent: true, emissive: '#ffbe66', emissiveIntensity: 0.14, rim: 0,
  });
  let cabinHalo = null;
  if (cabinCut) {
    const cg = new THREE.Group();
    cg.add(cabinCut);
    cabinHalo = makeSoftGlowHalo(2.35, 0xffcc72, 0.46);
    cabinHalo.position.set(0, 0.82, 0.22);
    const cgWarm = makeGroundWarmDecal(3.4, 0xffc46e, 0.22);
    cgWarm.position.set(0, 0.03, 0.45);
    cg.add(cabinHalo, cgWarm);
    addPopPiece(cg, { x: 3.38, z: -0.74, yaw: -0.18, delay: 0.54, size: 0.52 });
  } else {
    const cabinGroup = new THREE.Group();
    const semiCabinMat = new THREE.MeshStandardMaterial({
      color: '#efe5d0', map: textures.translucent_tissue_albedo, normalMap: textures.translucent_tissue_normal,
      transparent: true, opacity: 0.82, roughness: 0.95, metalness: 0,
      emissive: new THREE.Color('#ffbe66'), emissiveIntensity: 0.28, side: THREE.DoubleSide,
    });
    const cabinRoofMat = matteMat('#cfd8e0', { normalMap: textures.cardstock_cutout_normal });
    addShadowMesh(cabinGroup, new THREE.BoxGeometry(1.18, 0.88, 0.92), semiCabinMat, [0, 0.44, 0]);
    addShadowMesh(cabinGroup, new THREE.BoxGeometry(0.84, 0.06, 1.04), cabinRoofMat, [-0.32, 1.05, 0], [0, 0, 0.62]);
    addShadowMesh(cabinGroup, new THREE.BoxGeometry(0.84, 0.06, 1.04), cabinRoofMat, [0.32, 1.05, 0], [0, 0, -0.62]);
    const winMat = new THREE.MeshBasicMaterial({ color: '#ffd993' });
    const win1 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.28), winMat);
    win1.position.set(-0.22, 0.44, 0.47);
    const win2 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.28), winMat);
    win2.position.set(0.22, 0.44, 0.47);
    cabinHalo = makeSoftGlowHalo(1.8, 0xffcc72, 0.42);
    cabinHalo.position.set(0, 0.52, 0.62);
    cabinGroup.add(win1, win2, cabinHalo);
    addPopPiece(cabinGroup, { x: 3.15, z: -0.62, yaw: -0.25, delay: 0.54, size: 0.52 });
  }

  // Layer 4（最远景，delay 0.75s）：半透柔光极光纸带 + 手绘雪山远景切图（Z 错开 >= 0.28 防闪烁）
  const auroraRibbon = makeLedgerImageCard(cutouts, 'env_aurora_ribbon_extra', {
    height: 1.85, paper, thickness: 0.035, transparent: true, opacity: 0.84, depthWrite: false, castShadow: false,
    emissive: '#68b29b', emissiveIntensity: 0.16, rim: 0,
  });
  let auroraFloat = null;
  if (auroraRibbon) {
    auroraFloat = new THREE.Group();
    auroraRibbon.position.set(0, 1.48, 0);
    auroraFloat.add(auroraRibbon);
    addPopPiece(auroraFloat, { x: 0.18, z: -2.38, delay: 0.82, size: 0.76 });
  }
  const mtnCut = makeLedgerImageCard(cutouts, 's1_mountains_aurora', { height: 3.22, paper, thickness: 0.072, maxPx: 768, rim: 0 });
  if (mtnCut) {
    addPopPiece(mtnCut, { x: 0.0, z: -2.10, delay: 0.75, size: 0.72 });
  } else {
    addPopPiece(buildCutoutCard([[-4.6, 0], [-3.1, 2.35], [-1.8, 1.45], [-0.4, 1.95], [0.4, 0]], paper, { base: '#687f96', accent: '#edf2f7', seed: 61 }), { x: -0.3, z: -1.78, delay: 0.75, size: 0.68 });
    addPopPiece(buildCutoutCard([[-0.3, 0], [1.2, 1.85], [2.4, 1.35], [3.6, 2.25], [4.6, 0]], paper, { base: '#5d748c', accent: '#edf2f7', seed: 62 }), { x: 0.3, z: -1.78, delay: 0.80, size: 0.68 });
    addPopPiece(buildCutoutCard([[-4.2, 2.1], [-2.5, 2.75], [-0.6, 2.35], [1.4, 2.9], [3.8, 2.45], [3.8, 2.08], [1.4, 2.48], [-0.6, 1.98], [-2.5, 2.35], [-4.2, 1.82]], paper, { base: '#76a4a8', accent: '#9cc2be', seed: 71 }), { x: 0, z: -2.28, delay: 0.85, size: 0.72 });
    addPopPiece(buildCutoutCard([[-3.4, 1.88], [-1.3, 2.38], [0.9, 2.55], [3.2, 2.22], [3.2, 1.92], [0.9, 2.24], [-1.3, 2.06], [-3.4, 1.62]], paper, { base: '#dfb182', accent: '#f2cda3', seed: 72 }), { x: 0.2, z: -2.14, delay: 0.90, size: 0.72 });
  }

  // 红线（沿拱起雪地小路伸向断桥中央，progress 0..1 对应入口到断口；超过 0.98 绷紧震动）
  const threadMat = matteMat('#8f2d36');
  const fullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.95, 0.08 + samplePageArchY(-4.95), 0.70),
    new THREE.Vector3(-3.95, 0.14 + samplePageArchY(-3.95), 0.58),
    new THREE.Vector3(-2.85, 0.56 + samplePageArchY(-2.85), 0.36),
    new THREE.Vector3(-1.45, 0.88 + samplePageArchY(-1.45), 0.28),
    new THREE.Vector3(-0.02, 1.07 + samplePageArchY(-0.02), 0.26),
  ]);
  let threadMesh = null;
  let progress = 0;
  let hardStopTimer = 0;
  let hardStopTriggered = false;
  let extraPullCount = 0;
  let vibIntensity = 0;

  function rebuildThread(p, vibY = 0) {
    if (threadMesh) { root.remove(threadMesh); threadMesh.geometry.dispose(); }
    const clamped = Math.max(0.08, Math.min(1.0, p));
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const u = (i / 24) * clamped;
      const v = fullCurve.getPoint(u);
      const vib = vibY * Math.sin(u * Math.PI * 3);
      pts.push(new THREE.Vector3(v.x, v.y + vib, v.z + vib * 0.45));
    }
    threadMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.036, 6, false), threadMat);
    threadMesh.castShadow = true;
    root.add(threadMesh);
  }
  rebuildThread(0.10, 0);

  const tabMesh = new THREE.Group();
  tabMesh.position.set(5.55, samplePageArchY(5.4) + 0.035, 0.35);
  addShadowMesh(tabMesh, new THREE.BoxGeometry(0.98, 0.055, 0.74), matteMat('#e2d4ba'));
  addShadowMesh(tabMesh, new THREE.BoxGeometry(0.56, 0.02, 0.08), threadMat, [0.12, 0.035, 0]);
  tagInteractive(tabMesh, { type: 'tab', pageIndex: 0 });
  root.add(tabMesh);

  return {
    root,
    onEnter(wasSeen) {
      hinges.forEach((item) => { item.h.reset(0); item.h.set(1, item.delay); });
      if (wasSeen) {
        progress = 1.0;
        hardStopTriggered = true;
        rebuildThread(1.0, 0);
      } else {
        progress = 0.08;
        hardStopTimer = 0;
        hardStopTriggered = false;
        extraPullCount = 0;
        rebuildThread(progress, 0);
      }
    },
    setProgress(p, { isHardPull = false } = {}) {
      const prev = progress;
      progress = Math.max(0, Math.min(1, p));
      tabMesh.position.x = 5.45 + progress * 0.78;
      if (progress >= 0.98) {
        vibIntensity = 1.0;
        if (isHardPull && hardStopTriggered && prev >= 0.98) {
          extraPullCount++;
          callbacks.onHardPull?.(extraPullCount);
        }
      } else {
        vibIntensity = 0;
      }
      rebuildThread(progress, 0);
    },
    getProgress: () => progress,
    update(dt, t) {
      hinges.forEach((item) => item.h.update(dt));
      if (cabinHalo) cabinHalo.material.opacity = 0.42 + Math.sin(t * 1.4) * 0.05;
      if (auroraFloat) auroraFloat.position.y = Math.sin(t * 0.7) * 0.04;
      if (progress >= 0.98) {
        hardStopTimer += dt;
        const vib = Math.sin(t * 48) * 0.025 * Math.max(0.25, vibIntensity);
        vibIntensity = Math.max(0.22, vibIntensity - dt * 1.1);
        rebuildThread(1.0, vib);
        if (!hardStopTriggered && hardStopTimer >= 1.5) {
          hardStopTriggered = true;
          callbacks.onComplete?.();
        }
      }
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 第一开页 · 样品（盒式折装订作坊剖面 + 拉条滑入纸偶 + 翻转价格牌 + 拉不出绷紧）
// ═══════════════════════════════════════════════════════════════════════════════
export function buildSpread1Sample({ paper, textures, cutouts, callbacks }) {
  const root = new THREE.Group();
  root.name = 'page_spread1';

  const workshop = new THREE.Group();
  const wallMat = matteMat('#dfd2bc', { normalMap: textures.cardstock_cutout_normal, normalScale: 0.35 });

  // 手绘木板作坊地板贴片（贴合书页拱度，z ∈ [-1.64, +0.92]，彻底取代纯褐几何板并留出 z > +1.25 账面写字区）
  const wsFloorPatch = makeCurvedGroundPatch(cutouts, 'env_workshop_floor', {
    width: 6.45, depth: 2.56, x: -0.08, z: -0.36, yOffset: 0.022, renderOrder: 1,
  });
  if (wsFloorPatch) {
    workshop.add(wsFloorPatch);
  } else {
    const floorMat = matteMat('#bfa88c', { normalMap: textures.cardstock_cutout_normal, normalScale: 0.35 });
    addShadowMesh(workshop, new THREE.BoxGeometry(6.4, 0.06, 2.5), floorMat, [0, 0.04, -0.36]);
  }

  // V 型暖米色纸艺后墙（作为三面盒式折的柔和背板投影衬底）
  addShadowMesh(workshop, new THREE.BoxGeometry(3.85, 2.68, 0.07), wallMat, [-1.80, 1.38 + samplePageArchY(-1.80), -1.96], [0, 0.32, 0]);
  addShadowMesh(workshop, new THREE.BoxGeometry(3.85, 2.68, 0.07), wallMat, [1.80, 1.38 + samplePageArchY(1.80), -1.96], [0, -0.32, 0]);

  // 左侧手绘围合侧墙（矮书柜/卷纸/装订锤/线轴架，与右后侧架子围合出 90°-110° 温馨作坊腔体）
  const leftWallCut = makeLedgerImageCard(cutouts, 'env_workshop_left_wall', { height: 2.38, paper, thickness: 0.062, rim: 0 });
  if (leftWallCut) {
    leftWallCut.position.set(-2.68, samplePageArchY(-2.68) + 0.022, -0.68);
    leftWallCut.rotation.y = 0.46;
    workshop.add(leftWallCut);
  }

  const tableCut = makeLedgerImageCard(cutouts, 's2_workshop_table', { height: 2.15, paper, thickness: 0.068, rim: 0 });
  const shelfCut = makeLedgerImageCard(cutouts, 's2_workshop_shelf', { height: 2.25, paper, thickness: 0.06, rim: 0 });
  const linaCut = makeLedgerImageCard(cutouts, 's2_lina_young', { height: 2.44, paper, thickness: 0.055, rim: 0 });
  const eliasCut = makeLedgerImageCard(cutouts, 's2_elias_tiny', { height: 0.86, paper, thickness: 0.044, rim: 0 });
  const tagCut = makeLedgerImageCard(cutouts, 's2_price_tag', { height: 0.78, paper, thickness: 0.036, back: 'kraft', rim: 0 });

  let tinyElias = null;
  let spoolPos = new THREE.Vector3(0.45, 1.56, 0.05);
  const priceTagPivot = new THREE.Group();

  if (tableCut && shelfCut && linaCut && eliasCut && tagCut) {
    shelfCut.position.set(1.68, samplePageArchY(1.68) + 0.24, -1.50);
    shelfCut.rotation.y = -0.26;
    workshop.add(shelfCut);

    tableCut.position.set(0.06, samplePageArchY(0.06) + 0.024, -0.20);
    workshop.add(tableCut);

    linaCut.position.set(-2.06, samplePageArchY(-2.06) + 0.024, 0.16);
    linaCut.rotation.y = 0.24;
    workshop.add(linaCut);

    tinyElias = eliasCut;
    workshop.add(tinyElias);

    // 桌沿挂绳价格牌（翻 180° 至空白牛皮背面）
    priceTagPivot.position.set(-0.62, samplePageArchY(-0.62) + 1.02, 0.72);
    tagCut.position.set(0, -0.68, 0);
    priceTagPivot.add(tagCut);
    workshop.add(priceTagPivot);

    // 柔和台灯光晕贴花照亮工作台中心深蓝小立体书
    const deskHalo = makeSoftGlowHalo(3.8, 0xffd186, 0.36);
    deskHalo.position.set(0.05, 1.75, 0.16);
    const deskDecal = makeGroundWarmDecal(5.4, 0xffc670, 0.20);
    deskDecal.position.set(0.05, samplePageArchY(0.05) + 0.048, 0.10);
    workshop.add(deskHalo, deskDecal);

    spoolPos.set(0.75, samplePageArchY(0.75) + 1.70, -0.14);
  } else {
    // 回退至程序化厚卡纸作坊
    const woodMat = matteMat('#8c6745', { normalMap: textures.cardstock_cutout_normal, normalScale: 0.38 });
    addShadowMesh(workshop, new THREE.BoxGeometry(1.35, 0.08, 0.42), woodMat, [-2.55, 1.78, -1.35], [0, 0.36, 0]);
    addShadowMesh(workshop, new THREE.BoxGeometry(1.35, 0.08, 0.42), woodMat, [2.55, 1.78, -1.35], [0, -0.36, 0]);
    for (let i = 0; i < 4; i++) {
      addShadowMesh(workshop, new THREE.BoxGeometry(0.14, 0.44, 0.3), matteMat(i % 2 ? '#5d6b75' : '#8d5b4c'), [-2.85 + i * 0.16, 2.04, -1.25], [0, 0.36, 0]);
      addShadowMesh(workshop, new THREE.BoxGeometry(0.14, 0.44, 0.3), matteMat(i % 2 ? '#78624d' : '#324863'), [2.25 + i * 0.16, 2.04, -1.25], [0, -0.36, 0]);
    }
    addShadowMesh(workshop, new THREE.BoxGeometry(3.2, 0.11, 1.75), woodMat, [0, 0.98, 0.22]);
    for (const [lx, lz] of [[-1.42, -0.52], [1.42, -0.52], [-1.42, 0.96], [1.42, 0.96]]) {
      addShadowMesh(workshop, new THREE.BoxGeometry(0.14, 0.94, 0.14), woodMat, [lx, 0.49, lz]);
    }
    addShadowMesh(workshop, new THREE.BoxGeometry(0.62, 0.16, 0.48), matteMat('#ece4d4'), [-1.1, 1.11, 0.45], [0, 0.14, 0]);
    addShadowMesh(workshop, new THREE.CylinderGeometry(0.12, 0.12, 0.28, 12), matteMat('#8f2d36'), [-0.55, 1.17, 0.65]);
    addShadowMesh(workshop, new THREE.CylinderGeometry(0.15, 0.15, 0.04, 12), woodMat, [-0.55, 1.32, 0.65]);
    addShadowMesh(workshop, new THREE.CylinderGeometry(0.15, 0.15, 0.04, 12), woodMat, [-0.55, 1.04, 0.65]);
    addShadowMesh(workshop, new THREE.CylinderGeometry(0.14, 0.16, 0.26, 10), matteMat('#c9ba9e'), [-1.18, 1.16, -0.14]);
    const sampleBook = new THREE.Group();
    sampleBook.position.set(0.42, 1.05, 0.18);
    addShadowMesh(sampleBook, new THREE.BoxGeometry(1.45, 0.06, 1.02), matteMat('#233856'), [0, 0.03, 0]);
    addShadowMesh(sampleBook, new THREE.BoxGeometry(1.36, 0.05, 0.94), matteMat('#efe7d6'), [0, 0.07, 0]);
    const miniTree = buildCutoutCard(pinePts(0.45, 0.78), paper, { base: '#d9e0e5', accent: '#3d5852', seed: 105 });
    miniTree.position.set(0.08, 0.10, -0.12);
    sampleBook.add(miniTree);
    workshop.add(sampleBook);

    const youngLina = makeFacelessFigure(paper, { height: 1.95, coat: '#c8bc9e', scarf: '#8f2d36', leaning: true, seed: 112 });
    youngLina.position.set(-0.68, 0.10, -0.78);
    youngLina.rotation.y = 0.28;
    workshop.add(youngLina);

    tinyElias = makeFacelessFigure(paper, { height: 0.44, coat: '#52657a', child: true, seed: 115 });
    workshop.add(tinyElias);

    priceTagPivot.position.set(-0.22, 0.95, 1.12);
    const tagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.03), [
      matteMat('#ebe0ca'), matteMat('#ebe0ca'), matteMat('#ebe0ca'), matteMat('#ebe0ca'), matteMat('#ebe0ca'), matteMat('#e2d6be'),
    ]);
    tagMesh.position.y = -0.28;
    tagMesh.castShadow = true;
    priceTagPivot.add(tagMesh);
    workshop.add(priceTagPivot);
    spoolPos.set(-0.55, 1.16, 0.65);
  }

  const redMat = matteMat('#8f2d36');
  let threadMesh = null;
  function updateRedThread(eliasPos) {
    if (threadMesh) { workshop.remove(threadMesh); threadMesh.geometry.dispose(); }
    const mid = new THREE.Vector3((eliasPos.x + spoolPos.x) * 0.5, Math.max(eliasPos.y, spoolPos.y) + 0.06, (eliasPos.z + spoolPos.z) * 0.5 + 0.14);
    const c = new THREE.CatmullRomCurve3([spoolPos, mid, new THREE.Vector3(eliasPos.x, eliasPos.y + 0.08, eliasPos.z)]);
    threadMesh = new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.024, 6, false), redMat);
    workshop.add(threadMesh);
  }

  const sp = new FlapSpring({ size: 0.54 });
  const wsHinge = hinge(workshop, { at: new THREE.Vector3(0, 0.012, 0), open: 0, size: 0.54, spring: sp });
  root.add(wsHinge.group);

  const tabMesh = new THREE.Group();
  tabMesh.position.set(5.55, samplePageArchY(5.4) + 0.035, 0.4);
  addShadowMesh(tabMesh, new THREE.BoxGeometry(0.96, 0.055, 0.72), matteMat('#e2d4ba'));
  addShadowMesh(tabMesh, new THREE.BoxGeometry(0.54, 0.02, 0.08), redMat, [0.12, 0.035, 0]);
  tagInteractive(tabMesh, { type: 'tab', pageIndex: 1 });
  root.add(tabMesh);

  let progress = 0;
  let completed = false;
  let tagRotTarget = 0;
  let shakeTime = 0;

  function applyEliasPos(p) {
    const startX = tableCut ? 2.52 : 2.05;
    const endX = tableCut ? 0.04 : 0.45;
    const startY = tableCut ? 0.92 : 1.06;
    const endY = tableCut ? 1.48 : 1.14;
    const startZ = tableCut ? 0.65 : 0.62;
    const endZ = tableCut ? 0.04 : 0.24;
    const ex = THREE.MathUtils.lerp(startX, endX, p);
    const ey = THREE.MathUtils.lerp(startY, endY, p) + samplePageArchY(ex) * 0.65;
    const ez = THREE.MathUtils.lerp(startZ, endZ, p);
    tinyElias.position.set(ex, ey, ez);
    updateRedThread(tinyElias.position);
  }
  applyEliasPos(0);

  return {
    root,
    onEnter(wasSeen, doneBefore) {
      wsHinge.reset(0);
      wsHinge.set(1, 0.08);
      completed = !!doneBefore;
      progress = completed ? 1 : 0;
      tagRotTarget = completed ? Math.PI : 0;
      applyEliasPos(progress);
    },
    setProgress(p, { tryingPullOut = false } = {}) {
      if (completed && (tryingPullOut || p < 0.85)) {
        shakeTime = 0.45;
        callbacks.onTryPullOut?.();
        return;
      }
      progress = Math.max(0, Math.min(1, p));
      tabMesh.position.x = 5.45 + progress * 0.75;
      applyEliasPos(progress);
      if (progress >= 0.96 && !completed) {
        completed = true;
        tagRotTarget = Math.PI;
        callbacks.onComplete?.();
      }
    },
    getProgress: () => progress,
    update(dt, t) {
      wsHinge.update(dt);
      priceTagPivot.rotation.y = THREE.MathUtils.lerp(priceTagPivot.rotation.y, tagRotTarget, Math.min(1, dt * 8));
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        workshop.position.x = Math.sin(t * 54) * 0.06 * (shakeTime / 0.45);
      } else {
        workshop.position.x = 0;
      }
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 第二开页 · 窗帘（木屋大窗剖面 + 转盘控制蕾丝帘开合与婚纱剪影 40–60% 重合）
// ═══════════════════════════════════════════════════════════════════════════════
// 程序化手绘木屋木地板 + 复古酒红花纹编织地毯（精准贴合书页微拱曲面，兜底修复空贴图）
function makeProceduralCabinRugFloorPatch({ width = 5.85, depth = 2.38, x = -0.18, z = -0.44 } = {}) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 384;
  const g = c.getContext('2d');
  // 边缘微羽化椭圆木地板基底
  g.clearRect(0, 0, 768, 384);
  g.save();
  g.beginPath();
  g.roundRect(18, 16, 732, 352, 26);
  g.clip();

  // 温润老松木宽地板条
  const planks = 9;
  const ph = 384 / planks;
  for (let i = 0; i < planks; i++) {
    const shadeShift = ((i * 37) % 15) - 7;
    g.fillStyle = `rgb(${128 + shadeShift}, ${90 + Math.round(shadeShift * 0.7)}, ${58 + Math.round(shadeShift * 0.5)})`;
    g.fillRect(0, i * ph, 768, ph);
    g.fillStyle = 'rgba(42, 24, 12, 0.42)';
    g.fillRect(0, i * ph, 768, 2);
    // 细木纹
    g.strokeStyle = 'rgba(66, 38, 18, 0.18)';
    g.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) {
      const yy = i * ph + 8 + k * 9;
      g.beginPath();
      g.moveTo(0, yy);
      g.bezierCurveTo(220, yy + 3, 520, yy - 3, 768, yy + 1);
      g.stroke();
    }
  }

  // 中央手绘复古酒红织花地毯（带米白穗边与菱形北欧织纹）
  const rx = 186, ry = 88, rw = 360, rh = 208;
  g.fillStyle = 'rgba(26, 14, 8, 0.28)';
  g.fillRect(rx + 6, ry + 6, rw, rh);
  // 流苏穗边
  g.strokeStyle = '#e7d9bf';
  g.lineWidth = 2.2;
  for (let fy = ry + 6; fy <= ry + rh - 6; fy += 8) {
    g.beginPath();
    g.moveTo(rx - 14, fy); g.lineTo(rx, fy);
    g.moveTo(rx + rw, fy); g.lineTo(rx + rw + 14, fy);
    g.stroke();
  }
  g.fillStyle = '#7c282b';
  g.fillRect(rx, ry, rw, rh);
  g.strokeStyle = '#dfcaa4';
  g.lineWidth = 4;
  g.strokeRect(rx + 12, ry + 12, rw - 24, rh - 24);
  g.strokeStyle = '#33485c';
  g.lineWidth = 2.5;
  g.strokeRect(rx + 22, ry + 22, rw - 44, rh - 44);
  // 地毯中央暖金菱形织花
  g.strokeStyle = '#e6cea0';
  g.lineWidth = 2;
  for (let ci = 0; ci < 3; ci++) {
    const cx = rx + 82 + ci * 98;
    const cy = ry + rh * 0.5;
    g.beginPath();
    g.moveTo(cx, cy - 38); g.lineTo(cx + 34, cy); g.lineTo(cx, cy + 38); g.lineTo(cx - 34, cy);
    g.closePath();
    g.fillStyle = ci === 1 ? 'rgba(182, 134, 72, 0.42)' : 'rgba(56, 78, 98, 0.42)';
    g.fill();
    g.stroke();
  }
  // 边缘轻柔纸切边描线
  g.restore();
  g.strokeStyle = 'rgba(66, 44, 26, 0.55)';
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(18, 16, 732, 352, 26);
  g.stroke();

  const geo = new THREE.PlaneGeometry(width, depth, 20, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    pos.setZ(i, samplePageArchY(x + lx) + 0.022);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.94, metalness: 0, alphaTest: 0.15,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0, z);
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}

export function buildSpread2Curtain({ paper, textures, cutouts, callbacks }) {
  const root = new THREE.Group();
  root.name = 'page_spread2';

  const popHinges = [];
  function addCabinPop(obj, { x = 0, z = 0, yaw = 0, delay = 0, size = 0.56 } = {}) {
    const sp = new FlapSpring({ size });
    const h = hinge(obj, { at: new THREE.Vector3(x, samplePageArchY(x) + 0.022, z), yaw, open: 0, size, delay, spring: sp });
    root.add(h.group);
    popHinges.push({ h, delay });
    return h;
  }

  // 1) 手绘木地板编织花地毯（贴合书页拱度；若切图为空则自动启用精美手绘编织花毯程序化纹理）
  const cabinRugFloor = makeCurvedGroundPatch(cutouts, 'env_cabin_rug_floor', {
    width: 5.85, depth: 2.38, x: -0.18, z: -0.44, yOffset: 0.022, renderOrder: 1,
  }) || makeProceduralCabinRugFloorPatch({ width: 5.85, depth: 2.38, x: -0.18, z: -0.44 });
  root.add(cabinRugFloor);

  // 2) 独立手绘水彩纸艺完整木屋剖面壳 + 左侧围合木墙（按各自折痕轴独立弹出，彻底杜绝绕 z=0 掀翻穿模）
  const cabinShellCut = makeLedgerImageCard(cutouts, 's3_cabin_shell', {
    height: 3.42, paper, thickness: 0.08, maxPx: 840, rim: 0,
  });
  const cabinSidewallCut = makeLedgerImageCard(cutouts, 'env_cabin_left_sidewall', {
    height: 2.32, paper, thickness: 0.06, rim: 0,
  });
  if (cabinSidewallCut) {
    addCabinPop(cabinSidewallCut, { x: -2.92, z: -0.78, yaw: 0.52, delay: 0.02, size: 0.42 });
  }

  const curtainLeftCut = makeLedgerImageCard(cutouts, 's3_lace_curtain', {
    height: 1.82, paper, thickness: 0.02, transparent: true, opacity: 0.92, depthWrite: false, castShadow: false, rim: 0,
  });
  const curtainRightCut = makeLedgerImageCard(cutouts, 's3_lace_curtain', {
    height: 1.82, paper, thickness: 0.02, flipX: true, transparent: true, opacity: 0.90, depthWrite: false, castShadow: false, rim: 0,
  });
  const dressCut = makeLedgerImageCard(cutouts, 's3_wedding_dress', {
    height: 1.72, paper, thickness: 0.02, transparent: true, opacity: 0.0, depthWrite: false, castShadow: false,
    emissive: '#ffdca4', emissiveIntensity: 0.08, rim: 0,
  });
  const carpCut = makeLedgerImageCard(cutouts, 's3_carpenter_amber', { height: 1.52, paper, thickness: 0.05, rim: 0 });
  const motherCut = makeLedgerImageCard(cutouts, 's3_mother_baby_amber', { height: 1.48, paper, thickness: 0.05, rim: 0 });
  const socksCut = makeLedgerImageCard(cutouts, 's3_table_socks', { height: 1.02, paper, thickness: 0.048, rim: 0 });

  let dressHalo = null;
  let curtainLeft = null;
  let curtainRight = null;
  let dressMats = [];
  let curtainRightMats = [];

  // 木屋外壳与窗帘共挂于 z = -1.55 后墙折痕轴（零穿页、随弹起精准落位）
  const backWallGroup = new THREE.Group();
  if (cabinShellCut && curtainLeftCut && dressCut && carpCut && motherCut && socksCut) {
    cabinShellCut.position.set(0, 0, 0);
    backWallGroup.add(cabinShellCut);

    const winY = 0.24;
    dressCut.position.set(0.96, winY, 0.23);
    dressCut.traverse((o) => { if (o.isMesh && o.material) dressMats.push(...(Array.isArray(o.material) ? o.material : [o.material])); });
    dressHalo = makeSoftGlowHalo(1.5, 0xffe4b0, 0.0);
    dressHalo.position.set(1.00, winY + 0.86, 0.30);
    backWallGroup.add(dressCut, dressHalo);

    curtainLeftCut.position.set(0.90, winY + 0.02, 0.43);
    curtainLeft = curtainLeftCut;
    tagInteractive(curtainLeftCut, { type: 'curtain', pageIndex: 2 });
    backWallGroup.add(curtainLeftCut);

    if (curtainRightCut) {
      curtainRightCut.position.set(1.60, winY + 0.02, 0.49);
      curtainRight = curtainRightCut;
      tagInteractive(curtainRightCut, { type: 'curtain', pageIndex: 2 });
      curtainRightCut.traverse((o) => { if (o.isMesh && o.material) curtainRightMats.push(...(Array.isArray(o.material) ? o.material : [o.material])); });
      backWallGroup.add(curtainRightCut);
    }

    addCabinPop(backWallGroup, { x: -0.10, z: -1.55, delay: 0.0, size: 0.44 });
    addCabinPop(motherCut, { x: -0.74, z: -1.16, delay: 0.05, size: 0.36 });
    addCabinPop(carpCut, { x: -1.86, z: -0.84, delay: 0.07, size: 0.36 });
    addCabinPop(socksCut, { x: -0.52, z: -0.22, delay: 0.09, size: 0.32 });
  } else {
    addShadowMesh(backWallGroup, new THREE.PlaneGeometry(3.1, 2.2), matteMat('#243857'), [1.35, 1.54, 0]);
    const curtainMat = new THREE.MeshStandardMaterial({
      map: textures.lace_curtain_alpha, transparent: true, opacity: 0.92, roughness: 0.96, metalness: 0, side: THREE.DoubleSide,
    });
    curtainLeft = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.18), curtainMat);
    curtainLeft.position.set(1.35, 1.46, 0.40);
    backWallGroup.add(curtainLeft);
    addCabinPop(backWallGroup, { x: -0.10, z: -1.55, delay: 0.02, size: 0.52 });
  }

  // 克制温润的室内暖灯光
  const warmSilHalo = makeSoftGlowHalo(2.6, 0xffc66c, 0.22);
  warmSilHalo.position.set(-1.35, 1.55, -0.85);
  const warmFloorDecal = makeGroundWarmDecal(4.2, 0xffbe68, 0.20);
  warmFloorDecal.position.set(-1.15, samplePageArchY(-1.15) + 0.048, -0.10);
  const interiorLamp = new THREE.PointLight('#ffbd6a', 1.45, 5.6, 1.8);
  interiorLamp.position.set(-1.35, 1.95, -0.55);
  root.add(warmSilHalo, warmFloorDecal, interiorLamp);

  // 3) 右侧页边手绘缝线纸转盘（贴合书页拱度，挂 3D 直触交互标记）
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(4.48, samplePageArchY(4.48) + 0.036, 0.28);
  const wheelImg = cutouts?.get?.('s3_rotary_wheel');
  if (wheelImg) {
    const wTex = new THREE.Texture(wheelImg);
    wTex.colorSpace = THREE.SRGBColorSpace;
    wTex.needsUpdate = true;
    const wheelPlane = new THREE.Mesh(
      new THREE.CircleGeometry(1.46, 36),
      new THREE.MeshStandardMaterial({ map: wTex, transparent: true, alphaTest: 0.25, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
    );
    wheelPlane.rotation.x = -Math.PI / 2;
    wheelPlane.position.y = 0.03;
    wheelPlane.receiveShadow = true;
    wheelGroup.add(wheelPlane);
  } else {
    const wheelDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.06, 32), matteMat('#dfd2bc', { normalMap: textures.cardstock_cutout_normal }));
    wheelDisc.castShadow = true;
    wheelDisc.receiveShadow = true;
    wheelGroup.add(wheelDisc);
    wheelGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.068, 12, 1, false, 0, Math.PI * 0.55), matteMat('#273b56')));
  }
  const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 12), matteMat('#b99048'));
  rivet.position.y = 0.045;
  wheelGroup.add(rivet);
  tagInteractive(wheelGroup, { type: 'wheel', pageIndex: 2 });
  root.add(wheelGroup);

  // 诗意特效 1：婚纱蕾丝窗帘拉开时涌出漫天 3D 翻飞花瓣雨（InstancedMesh 240 片，零 GC）
  const curtainPetalsFX = createCurtainPetalsFX({ samplePageArchY });
  root.add(curtainPetalsFX.group);

  let progress = 0;
  let lastBurstProgress = 0;
  let overlapTimer = 0;
  let overlapTriggered = false;
  let fullOpenTriggered = false;

  function applyCurtain(p, { allowBurst = true } = {}) {
    const prevP = progress;
    progress = Math.max(0, Math.min(1, p));
    wheelGroup.rotation.y = -progress * Math.PI * 1.15;

    if (curtainLeft) {
      const lx = THREE.MathUtils.lerp(0.92, 0.58, progress);
      const lsx = THREE.MathUtils.lerp(1.12, 0.50, progress);
      curtainLeft.position.x = lx;
      curtainLeft.scale.x = lsx;
    }
    if (curtainRight) {
      const rx = THREE.MathUtils.lerp(1.58, 1.98, progress);
      const rsx = THREE.MathUtils.lerp(1.12, 0.38, progress);
      curtainRight.position.x = rx;
      curtainRight.scale.x = rsx;
      curtainRightMats.forEach((m) => { m.opacity = THREE.MathUtils.lerp(0.90, 0.50, progress); });
    }

    // 越过 0.40 婚纱重影区、完全拉开或再次大幅拨动窗帘时，从窗帘缝隙喷涌立体花瓣雨
    if (allowBurst) {
      const crossedOverlap = prevP < 0.40 && progress >= 0.40;
      const crossedFull = prevP < 0.88 && progress >= 0.88;
      const reStirred = progress >= 0.35 && Math.abs(progress - lastBurstProgress) >= 0.16;
      if (crossedFull) {
        lastBurstProgress = progress;
        curtainPetalsFX.burst(185, 1.12);
      } else if (crossedOverlap) {
        lastBurstProgress = progress;
        curtainPetalsFX.burst(130, 0.96);
      } else if (reStirred) {
        lastBurstProgress = progress;
        curtainPetalsFX.burst(85, 0.88);
      }
    }

    // 婚纱剪影只在 32%–68% 区间伴随半开窗帘蕾丝弧边柔和浮现重合一瞬，全闭/全开时隐去，绝不刺眼过曝
    const distFromMid = Math.abs(progress - 0.5);
    const overlapFactor = Math.max(0, 1 - distFromMid / 0.20);
    const smoothOverlap = overlapFactor * overlapFactor * (3 - 2 * overlapFactor);
    dressMats.forEach((m) => {
      m.opacity = smoothOverlap * 0.64;
      if (m.emissive) m.emissiveIntensity = smoothOverlap * 0.14;
    });
    if (dressHalo) dressHalo.material.opacity = smoothOverlap * 0.16;

    interiorLamp.intensity = 1.25 + progress * 0.55;
    warmSilHalo.material.opacity = 0.18 + progress * 0.12;
  }
  applyCurtain(0, { allowBurst: false });

  return {
    root,
    onEnter(wasSeen, doneBefore) {
      popHinges.forEach((item) => { item.h.reset(0); item.h.set(1, item.delay); });
      overlapTimer = 0;
      overlapTriggered = !!doneBefore;
      fullOpenTriggered = !!doneBefore;
      curtainPetalsFX.reset();
      lastBurstProgress = doneBefore ? 1 : 0;
      applyCurtain(doneBefore ? 1 : 0, { allowBurst: false });
      if (doneBefore) curtainPetalsFX.burst(110, 0.92);
    },
    setProgress(p) {
      applyCurtain(p, { allowBurst: true });
      if (progress >= 0.94 && !fullOpenTriggered) {
        fullOpenTriggered = true;
        callbacks.onFullyOpen?.();
      }
    },
    triggerPetalGust(count = 140, strength = 1.0) {
      curtainPetalsFX.burst(count, strength);
    },
    getFxStats: () => curtainPetalsFX.getStats(),
    getProgress: () => progress,
    update(dt, t = 0) {
      popHinges.forEach((item) => item.h.update(dt));
      // 蕾丝窗帘随微风轻柔布褶摆动（幅度克制，不穿模）
      const breeze = 0.014 + progress * 0.022;
      if (curtainLeft) curtainLeft.rotation.z = Math.sin(t * 1.85) * breeze;
      if (curtainRight) curtainRight.rotation.z = -Math.sin(t * 1.92 + 0.7) * breeze;
      curtainPetalsFX.update(dt, t);
      if (!overlapTriggered && progress >= 0.40 && progress <= 0.60) {
        overlapTimer += dt;
        if (overlapTimer >= 1.0) {
          overlapTriggered = true;
          callbacks.onWeddingOverlap?.();
        }
      } else {
        overlapTimer = Math.max(0, overlapTimer - dt * 0.5);
      }
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 第三开页 · 桥头那盏灯（V 折断桥红线粗缝 + 左钩亮灯家人 + 右钩拖放纸灯掉落 3 次）
// ═══════════════════════════════════════════════════════════════════════════════
export function buildSpread3Lantern({ paper, textures, cutouts, callbacks }) {
  const root = new THREE.Group();
  root.name = 'page_spread3';

  // 2 层错落手绘撕纸碎冰河岸铺满中缝桥下冰河（贴合书页拱度并避开下方文案与划改区）
  const iceSegA = makeCurvedGroundPatch(cutouts, 'env_river_ice_bank', {
    width: 3.65, x: -0.14, z: -0.92, yaw: -1.42, yOffset: 0.024, renderOrder: 1,
  });
  const iceSegB = makeCurvedGroundPatch(cutouts, 'env_river_ice_bank', {
    width: 3.15, x: 0.18, z: 0.58, yaw: -1.62, yOffset: 0.036, flipX: true, renderOrder: 2,
  });
  if (iceSegA && iceSegB) {
    root.add(iceSegA, iceSegB);
  } else {
    const riverColors = ['#7c9bb5', '#a3bed3', '#cddce8'];
    for (let i = 0; i < 3; i++) {
      const rs = new THREE.Shape();
      const w = 2.05 - i * 0.32;
      rs.moveTo(-w * 0.9, -2.25);
      rs.quadraticCurveTo(-w * 1.15, -0.7, -w * 0.75, 0.5);
      rs.quadraticCurveTo(-w * 1.1, 1.5, -w * 0.65, 2.35);
      rs.lineTo(w * 0.85, 2.35);
      rs.quadraticCurveTo(w * 1.15, 1.2, w * 0.72, -0.1);
      rs.quadraticCurveTo(w * 1.05, -1.3, w * 0.65, -2.25);
      rs.closePath();
      const ice = new THREE.Mesh(
        new THREE.ShapeGeometry(rs),
        matteMat(riverColors[i], { normalMap: textures.cardstock_cutout_normal })
      );
      ice.rotation.x = -Math.PI / 2;
      ice.position.set(0.1 + i * 0.14, 0.025 + i * 0.016, 0.05);
      ice.receiveShadow = true;
      root.add(ice);
    }
  }

  const bridgeRoot = new THREE.Group();
  const redThreadMat = matteMat('#8f2d36');
  const postMat = matteMat('#4d3929');

  const brLCut = makeLedgerImageCard(cutouts, 's4_bridge_left', { height: 2.32, paper, thickness: 0.072, rim: 0 });
  const brRCut = makeLedgerImageCard(cutouts, 's4_bridge_right', { height: 2.32, paper, thickness: 0.072, rim: 0 });
  const postFamCut = makeLedgerImageCard(cutouts, 's4_post_family_lit', { height: 2.42, paper, thickness: 0.056, rim: 0 });
  const unlitCut = makeLedgerImageCard(cutouts, 's4_lantern_unlit', { height: 0.94, paper, thickness: 0.044, rim: 0 });

  const litLantern = new THREE.Group();
  const hookPos = new THREE.Vector3(-0.22, 1.54, 0.86);

  if (brLCut && brRCut && postFamCut) {
    // 两岸后景雪丘与桥头雪石灌木（按 Z 轴错开 >= 0.35）
    const hillL = makeLedgerImageCard(cutouts, 'env_snow_hill_wide', { height: 1.30, paper, thickness: 0.052, rim: 0 });
    const hillR = makeLedgerImageCard(cutouts, 'env_snow_hill_wide', { height: 1.34, paper, thickness: 0.052, flipX: true, rim: 0 });
    if (hillL) { hillL.position.set(-2.85, samplePageArchY(-2.85) + 0.02, -1.36); bridgeRoot.add(hillL); }
    if (hillR) { hillR.position.set(2.88, samplePageArchY(2.88) + 0.02, -1.38); bridgeRoot.add(hillR); }

    const shrubL = makeLedgerImageCard(cutouts, 'env_snow_shrubs_rocks', { height: 0.86, paper, thickness: 0.048, rim: 0 });
    const shrubR = makeLedgerImageCard(cutouts, 'env_snow_shrubs_rocks', { height: 0.82, paper, thickness: 0.048, flipX: true, rim: 0 });
    if (shrubL) { shrubL.position.set(-3.62, samplePageArchY(-3.62) + 0.02, 0.28); bridgeRoot.add(shrubL); }
    if (shrubR) { shrubR.position.set(3.48, samplePageArchY(3.48) + 0.02, 0.18); bridgeRoot.add(shrubR); }

    brLCut.position.set(-1.95, samplePageArchY(-1.95) + 0.02, 0.0);
    brRCut.position.set(1.95, samplePageArchY(1.95) + 0.02, 0.0);
    bridgeRoot.add(brLCut, brRCut);

    // 中央断口交叉粗缝红线
    [
      [[-0.36, 1.62, 0.18], [0.38, 1.46, -0.14]],
      [[-0.32, 1.52, -0.14], [0.36, 1.64, 0.18]],
      [[-0.28, 1.92, 0.14], [0.32, 1.88, -0.14]],
    ].forEach(([a, b]) => {
      bridgeRoot.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 8, 0.028, 6, false), redThreadMat));
    });

    postFamCut.position.set(-3.24, samplePageArchY(-3.24) + 0.02, 0.88);
    bridgeRoot.add(postFamCut);

    litLantern.position.set(-3.04, samplePageArchY(-3.04) + 1.72, 0.98);
    const lHalo = makeSoftGlowHalo(2.05, 0xffcd74, 0.54);
    const lDecal = makeGroundWarmDecal(3.2, 0xffbe64, 0.25);
    lDecal.position.set(-0.22, -1.65, 0.05);
    litLantern.add(lHalo, lDecal);
    const warmLight = new THREE.PointLight('#ffb95c', 2.2, 5.2, 1.6);
    litLantern.add(warmLight);
    bridgeRoot.add(litLantern);

    const flankL = makeLedgerImageCard(cutouts, 's1_pine_trio', { height: 1.72, paper, thickness: 0.052, rim: 0 });
    const flankR = makeLedgerImageCard(cutouts, 's1_pine_trio', { height: 1.85, paper, thickness: 0.052, flipX: true, rim: 0 });
    if (flankL) { flankL.position.set(-4.10, samplePageArchY(-4.10) + 0.02, -0.82); bridgeRoot.add(flankL); }
    if (flankR) { flankR.position.set(4.06, samplePageArchY(4.06) + 0.02, -0.82); bridgeRoot.add(flankR); }

    // 前景左右压角松林（彻底避开左下工整手抄文案与右下「他不是故意的。」划改区）
    const cornerL = makeLedgerImageCard(cutouts, 'env_fg_pine_corner', { height: 1.60, paper, thickness: 0.052, rim: 0 });
    const cornerR = makeLedgerImageCard(cutouts, 'env_fg_pine_corner', { height: 1.60, paper, thickness: 0.052, flipX: true, rim: 0 });
    if (cornerL) {
      cornerL.position.set(-4.55, samplePageArchY(-4.55) + 0.015, 1.48);
      cornerL.rotation.y = 0.14;
      bridgeRoot.add(cornerL);
    }
    if (cornerR) {
      cornerR.position.set(4.55, samplePageArchY(4.55) + 0.015, 1.48);
      cornerR.rotation.y = -0.14;
      bridgeRoot.add(cornerR);
    }
  } else {
    const woodMat = matteMat('#8c6745', { normalMap: textures.cardstock_cutout_normal, normalScale: 0.42 });
    const snowPlankMat = matteMat('#dce4ec');
    const newRopeMat = matteMat('#d7c3a3');
    const oldRopeMat = matteMat('#5b4a3e');

    const leftSpan = new THREE.Group();
    leftSpan.position.set(-1.65, 0.92, 0);
    leftSpan.rotation.z = 0.34;
    addShadowMesh(leftSpan, new THREE.BoxGeometry(3.1, 0.12, 1.38), woodMat);
    addShadowMesh(leftSpan, new THREE.BoxGeometry(2.9, 0.04, 1.18), snowPlankMat, [0, 0.075, 0]);
    addShadowMesh(leftSpan, new THREE.BoxGeometry(3.0, 0.05, 0.05), newRopeMat, [0, 0.56, 0.64]);
    addShadowMesh(leftSpan, new THREE.BoxGeometry(3.0, 0.05, 0.05), oldRopeMat, [0, 0.56, -0.64]);
    for (let k = -1; k <= 1; k++) {
      addShadowMesh(leftSpan, new THREE.BoxGeometry(0.08, 0.62, 0.08), woodMat, [k * 1.15, 0.30, 0.64]);
      addShadowMesh(leftSpan, new THREE.BoxGeometry(0.08, 0.62, 0.08), woodMat, [k * 1.15, 0.30, -0.64]);
    }
    bridgeRoot.add(leftSpan);

    const rightSpan = new THREE.Group();
    rightSpan.position.set(1.85, 0.92, 0);
    rightSpan.rotation.z = -0.34;
    addShadowMesh(rightSpan, new THREE.BoxGeometry(3.1, 0.12, 1.38), woodMat);
    addShadowMesh(rightSpan, new THREE.BoxGeometry(2.9, 0.04, 1.18), snowPlankMat, [0, 0.075, 0]);
    addShadowMesh(rightSpan, new THREE.BoxGeometry(3.0, 0.05, 0.05), newRopeMat, [0, 0.56, 0.64]);
    addShadowMesh(rightSpan, new THREE.BoxGeometry(3.0, 0.05, 0.05), oldRopeMat, [0, 0.56, -0.64]);
    for (let k = -1; k <= 1; k++) {
      addShadowMesh(rightSpan, new THREE.BoxGeometry(0.08, 0.62, 0.08), woodMat, [k * 1.15, 0.30, 0.64]);
      addShadowMesh(rightSpan, new THREE.BoxGeometry(0.08, 0.62, 0.08), woodMat, [k * 1.15, 0.30, -0.64]);
    }
    bridgeRoot.add(rightSpan);

    [
      [[-0.36, 1.62, 0.58], [0.46, 1.48, -0.45]],
      [[-0.32, 1.54, -0.52], [0.48, 1.62, 0.54]],
      [[-0.25, 1.42, 0.20], [0.35, 1.44, -0.22]],
      [[-0.28, 1.98, 0.62], [0.42, 1.96, -0.60]],
    ].forEach(([a, b]) => {
      bridgeRoot.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 8, 0.028, 6, false), redThreadMat));
    });

    addShadowMesh(bridgeRoot, new THREE.BoxGeometry(0.14, 2.35, 0.14), postMat, [-3.15, 1.18, 0.42]);
    addShadowMesh(bridgeRoot, new THREE.BoxGeometry(0.65, 0.09, 0.09), postMat, [-2.85, 2.25, 0.42]);

    litLantern.position.set(-2.62, 1.72, 0.42);
    addShadowMesh(litLantern, new THREE.BoxGeometry(0.46, 0.58, 0.46), matteMat('#473322'));
    litLantern.add(new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.46, 0.48), new THREE.MeshBasicMaterial({ color: '#ffcb74' })));
    litLantern.add(makeSoftGlowHalo(1.8, 0xffcd74, 0.48));
    litLantern.add(new THREE.PointLight('#ffb95c', 2.4, 5.2, 1.6));
    bridgeRoot.add(litLantern);

    const adult = makeFacelessFigure(paper, { height: 1.05, coat: '#3c2e24', seed: 311 });
    adult.position.set(-3.35, 0.08, 0.85);
    const kid = makeFacelessFigure(paper, { height: 0.68, coat: '#4c3a2d', child: true, seed: 312 });
    kid.position.set(-2.85, 0.08, 0.92);
    bridgeRoot.add(adult, kid);

    [[-4.35, -0.5, 0.8, 1.4], [-3.85, 1.45, 0.72, 1.25], [3.65, -0.45, 0.9, 1.6], [4.15, 1.35, 0.72, 1.25]].forEach(([px, pz, pw, ph], i) => {
      const p = buildCutoutCard(pinePts(pw, ph), paper, { base: '#344953', accent: '#d8e3ec', seed: 320 + i });
      p.position.set(px, 0.04, pz);
      bridgeRoot.add(p);
    });
  }

  // 右侧空钩
  addShadowMesh(bridgeRoot, new THREE.TorusGeometry(0.12, 0.025, 8, 16, Math.PI * 1.4), postMat, [hookPos.x, hookPos.y, hookPos.z]);

  // 可直接点击的未亮小纸灯（附加透明大碰撞球便于 3D 直触，且避开右下划改字区）
  const unlitLantern = new THREE.Group();
  if (unlitCut) {
    unlitCut.position.set(0, -0.42, 0);
    unlitLantern.add(unlitCut);
  } else {
    addShadowMesh(unlitLantern, new THREE.BoxGeometry(0.36, 0.48, 0.36), matteMat('#b9b4aa', { normalMap: textures.cardstock_cutout_normal }));
    addShadowMesh(unlitLantern, new THREE.ConeGeometry(0.28, 0.2, 4), matteMat('#5b5650'), [0, 0.32, 0], [0, Math.PI / 4, 0]);
  }
  const lanternHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 10, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  unlitLantern.add(lanternHitMesh);
  tagInteractive(unlitLantern, { type: 'lantern', pageIndex: 3 });

  const homePos = new THREE.Vector3(3.45, samplePageArchY(3.45) + 0.48, 1.38);
  unlitLantern.position.copy(homePos);
  root.add(unlitLantern);

  const confetti = [];
  const confMat = matteMat('#ece7dc', { doubleSide: true });
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.11), confMat);
    m.visible = false;
    root.add(m);
    confetti.push({ m, vx: 0, vy: 0, vz: 0, vr: 0, life: 0 });
  }

  const sp = new FlapSpring({ size: 0.56 });
  const bHinge = hinge(bridgeRoot, { at: new THREE.Vector3(0, 0.012, 0), open: 0, size: 0.56, spring: sp });
  root.add(bHinge.group);

  // 诗意特效 2：寒枝轻颤飞雪 + 蓝伞星雨适配桥灯垂丝挂星雪 + 统一 18 槽冰河同心圆涟漪池
  const snowRipplesFX = createBranchSnowRipplesFX({ samplePageArchY });
  root.add(snowRipplesFX.group);

  // 第 3 页夜空透明射线点击热区（点击夜空即可重播桥头垂丝星雪与河面涟漪）
  const skyHitPlane3 = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 2.8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  );
  skyHitPlane3.position.set(0, 2.45, -0.68);
  tagInteractive(skyHitPlane3, { type: 'page3_sky', pageIndex: 3 });
  root.add(skyHitPlane3);

  let mode = 'idle';
  let phaseTimer = 0;
  let idleTimer = 0;
  let failCount = 0;
  let snowBurstDone = false;
  let swayTimer = 0;

  function triggerWhitePaperFlakes() {
    if (snowBurstDone) return;
    snowBurstDone = true;
    confetti.forEach((c) => {
      c.m.visible = true;
      c.m.position.set(-0.35 + (Math.random() - 0.5) * 1.4, 2.2 + Math.random() * 0.6, 0.6 + (Math.random() - 0.5) * 0.9);
      c.vx = (Math.random() - 0.5) * 0.45;
      c.vy = -0.55 - Math.random() * 0.45;
      c.vz = (Math.random() - 0.5) * 0.35;
      c.vr = (Math.random() - 0.5) * 5;
      c.life = 2.6;
    });
  }

  return {
    root,
    onEnter(wasSeen, doneBefore, savedFails = 0) {
      bHinge.reset(0);
      bHinge.set(1, 0.08);
      failCount = savedFails || 0;
      idleTimer = 0;
      mode = doneBefore ? 'locked' : 'idle';
      unlitLantern.position.copy(homePos);
      unlitLantern.rotation.set(0, 0, 0);
      snowRipplesFX.reset();
      snowRipplesFX.startRound();
    },
    triggerSnowGust() {
      snowRipplesFX.triggerLanternGust();
    },
    getFxStats: () => snowRipplesFX.getStats(),
    attemptHang() {
      if (mode === 'hanging' || mode === 'falling') return;
      if (mode === 'locked') { swayTimer = 0.7; return; }
      if (failCount >= 2) {
        mode = 'locked';
        unlitLantern.position.copy(homePos);
        callbacks.onThirdStop?.();
        return;
      }
      mode = 'hanging';
      phaseTimer = 0;
      unlitLantern.position.set(hookPos.x, hookPos.y - 0.34, hookPos.z);
    },
    setProgress(p) {
      if (mode === 'locked') { swayTimer = 0.6; return; }
      if (mode === 'idle') {
        unlitLantern.position.lerpVectors(homePos, new THREE.Vector3(hookPos.x, hookPos.y - 0.34, hookPos.z), p);
        if (p >= 0.85) this.attemptHang();
      }
    },
    getProgress: () => (mode === 'locked' ? 1 : failCount / 3),
    update(dt, t) {
      bHinge.update(dt);
      litLantern.rotation.z = Math.sin(t * 1.6) * 0.03;

      if (mode === 'idle') {
        idleTimer += dt;
        if (idleTimer >= 20) {
          mode = 'locked';
          callbacks.onTimeoutStop?.();
        }
      } else if (mode === 'hanging') {
        phaseTimer += dt;
        unlitLantern.rotation.z = Math.sin(phaseTimer * 22) * 0.14;
        if (phaseTimer >= 0.6) {
          mode = 'falling';
          phaseTimer = 0;
          callbacks.onDropStart?.();
        }
      } else if (mode === 'falling') {
        phaseTimer += dt;
        unlitLantern.position.y = Math.max(0.24, (hookPos.y - 0.34) - phaseTimer * phaseTimer * 4.2);
        unlitLantern.rotation.z += dt * 2.4;
        if (unlitLantern.position.y <= 0.25) {
          failCount++;
          if (failCount === 1) triggerWhitePaperFlakes();
          snowRipplesFX.triggerLanternGust();
          callbacks.onDropped?.(failCount);
          mode = 'idle';
          idleTimer = 0;
          setTimeout(() => {
            if (mode === 'idle') {
              unlitLantern.position.copy(homePos);
              unlitLantern.rotation.set(0, 0, 0);
            }
          }, 850);
        }
      } else if (mode === 'locked' && swayTimer > 0) {
        swayTimer = Math.max(0, swayTimer - dt);
        unlitLantern.rotation.z = Math.sin(t * 14) * 0.12 * (swayTimer / 0.7);
      }

      for (const c of confetti) {
        if (!c.m.visible) continue;
        c.life -= dt;
        if (c.life <= 0) { c.m.visible = false; continue; }
        if (c.m.position.y > 0.06) {
          c.m.position.x += c.vx * dt;
          c.m.position.y += c.vy * dt;
          c.m.position.z += c.vz * dt;
          c.m.rotation.z += c.vr * dt;
        }
      }
      snowRipplesFX.update(dt, t);
    },
  };
}
