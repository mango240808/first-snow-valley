import * as THREE from 'three';
import {
  createPaperMat,
  getGlowTexture,
  loadCutoutTex,
  makeSoftGlowHalo,
  makeGroundWarmDecal,
  Spring,
  makeCutoutStandee,
  makeSlottedPine,
  makeSnowHillCutout,
  registerRouteCutoutSlot,
  checkRouteCutoutOverrides,
} from './paper-world-core.js';
import { createInteractiveCutawayCabin } from './cabin-interior.js';
import { buildRoute1Ridge } from './route1-ridge.js';
import { buildRoute2IceCave } from './route2-ice-cave.js';
import { buildRoute3ElfVillage } from './route3-elf-village.js';
import { buildRoute4BoatCruise } from './route4-boat-cruise.js';
import { buildRoute5ExLibris } from './route5-exlibris.js';

/**
 * 初雪山谷 3D 纸艺漫游世界 · 终极三层高密度绘本微缩地景
 * - 全员统一手绘水彩风格 + 奶油白模切纸边
 * - 0 刺眼点光源，仅用窗格/路灯/营火/提灯微弱柔光晕贴花
 * - 6 种环境小道具铺满路边与河岸 + 矮雪丘纸片无缝遮挡远山底边
 */

export const WORLD_Z_START = 4;
export const WORLD_Z_END = -92;

export const BRIDGE_Z_START = -47;
export const BRIDGE_Z_END = -69.5;
export const ISLAND_Z = -79;
export const ISLAND_R = 8.4;
export const ISLAND_DECK_Y = 1.45;

export function pathCenterX(z) {
  if (z <= BRIDGE_Z_START + 2 && z >= -96) {
    const tIn = THREE.MathUtils.smoothstep(z, BRIDGE_Z_START - 4, BRIDGE_Z_START + 2);
    const raw = Math.sin(z * 0.065) * 3.1 + Math.sin(z * 0.028 + 0.7) * 1.4;
    return THREE.MathUtils.lerp(-1.1, raw, tIn);
  }
  return Math.sin(z * 0.065) * 3.1 + Math.sin(z * 0.028 + 0.7) * 1.4;
}

export const ISLAND_X = pathCenterX(ISLAND_Z);

export function getWalkSurfaceY(z) {
  if (z <= BRIDGE_Z_END && z >= ISLAND_Z - ISLAND_R - 1.5) return ISLAND_DECK_Y;
  if (z < BRIDGE_Z_START && z > BRIDGE_Z_END) {
    const u = (BRIDGE_Z_START - z) / (BRIDGE_Z_START - BRIDGE_Z_END);
    const baseSlope = THREE.MathUtils.lerp(0, ISLAND_DECK_Y, THREE.MathUtils.smoothstep(u, 0.0, 1.0));
    const arch = Math.sin(u * Math.PI) * 0.85;
    return baseSlope + arch;
  }
  return 0;
}

/* ==================== 3D 立体多片纸模小旅人主角（papercraft Law 8：多片盒折立面 + 摆臂提灯 + 飘动围巾 + 行走转向） ==================== */
export function createPaperTraveler() {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  const bodyTurn = new THREE.Group();

  // 1) 正反分层厚卡纸主体（无缝热覆写 routes/traveler_front.png，兜底沿用 pop-traveller.png）
  const frontTex = loadCutoutTex('./assets/cutouts/pop-traveller.png');
  const frontMat = createPaperMat({
    map: frontTex,
    alphaTest: 0.36,
    side: THREE.FrontSide,
    emissive: 0x2a2520,
    emissiveIntensity: 0.25,
  });
  const backMat = createPaperMat({
    map: frontTex,
    alphaTest: 0.36,
    side: THREE.BackSide,
    isBackPaper: true,
  });
  registerRouteCutoutSlot('traveler_front', frontMat);
  registerRouteCutoutSlot('traveler_front', backMat);

  const cardW = 1.18, cardH = 1.68;
  const cardGeo = new THREE.PlaneGeometry(cardW, cardH);
  cardGeo.translate(0, cardH * 0.5, 0);
  const frontCard = new THREE.Mesh(cardGeo, frontMat);
  frontCard.position.z = 0.14;
  frontCard.castShadow = true;
  frontCard.receiveShadow = true;

  // 2) 3D 盒折斗篷体量（侧面与背面 4 折毛呢卡纸，告别单面扁平纸片）
  const coatMat = createPaperMat({ color: 0x9b643c, emissive: 0x26180d, emissiveIntensity: 0.18 });
  const coatDarkMat = createPaperMat({ color: 0x734627 });
  const scarfMat = createPaperMat({ color: 0xc23532, emissive: 0x2a0c0c, emissiveIntensity: 0.2 });
  const creamMat = createPaperMat({ color: 0xf7f2e6 });
  const hatMat = createPaperMat({ color: 0xb6322f });

  const cloakCore = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 0.88, 6), coatMat);
  cloakCore.position.set(0, 0.56, -0.04);
  cloakCore.scale.set(1.02, 1.0, 0.72);
  cloakCore.castShadow = true;
  cloakCore.receiveShadow = true;

  const cloakBackCard = new THREE.Mesh(cardGeo, backMat);
  cloakBackCard.position.z = -0.18;
  cloakBackCard.scale.set(0.84, 0.96, 1);

  // 3) 立体卡纸小圆头 + 歪戴折纸毛球帽（从背侧与 45° 侧视角都饱满可读）
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.21, 0.24, 10), createPaperMat({ color: 0xf3d7bc }));
  head.position.set(0, 1.16, -0.02);
  head.castShadow = true;
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 7), hatMat);
  hatCone.position.set(-0.04, 1.44, -0.04);
  hatCone.rotation.z = 0.22;
  hatCone.castShadow = true;
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.08, 10), creamMat);
  hatBrim.position.set(0, 1.27, -0.02);
  const pom = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 1), creamMat);
  pom.position.set(-0.12, 1.65, -0.06);

  // 4) 飘动红白围巾尾 + 独立摆动左/右折纸臂与右手提灯
  const scarfTailPivot = new THREE.Group();
  scarfTailPivot.position.set(0.06, 0.98, -0.18);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.04), scarfMat);
  scarfTail.position.set(0, -0.20, -0.04);
  scarfTail.rotation.x = 0.28;
  scarfTail.castShadow = true;
  scarfTailPivot.add(scarfTail);

  const armLPivot = new THREE.Group();
  armLPivot.position.set(-0.34, 0.92, 0.02);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.08), coatDarkMat);
  armL.position.set(0, -0.18, 0);
  armL.castShadow = true;
  armLPivot.add(armL);

  const armRPivot = new THREE.Group();
  armRPivot.position.set(0.35, 0.92, 0.04);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.40, 0.08), coatDarkMat);
  armR.position.set(0, -0.17, 0);
  armR.castShadow = true;
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(0.04, -0.38, 0.08);
  const lanternBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.07, 0.18, 6),
    createPaperMat({ color: 0xffe6a4, emissive: 0xffb348, emissiveIntensity: 1.25 }),
  );
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.08, 6), createPaperMat({ color: 0x4e3522 }));
  lanternCap.position.y = 0.12;
  const lanternHalo = makeSoftGlowHalo(0.95, 0xffd27a, 0.56);
  lanternPivot.add(lanternBody, lanternCap, lanternHalo);
  armRPivot.add(armR, lanternPivot);

  // 5) 双小靴子（交替迈步）
  const legLPivot = new THREE.Group();
  legLPivot.position.set(-0.13, 0.24, 0);
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.18), coatDarkMat);
  bootL.position.set(0, -0.11, 0.03);
  legLPivot.add(bootL);
  const legRPivot = new THREE.Group();
  legRPivot.position.set(0.13, 0.24, 0);
  const bootR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.18), coatDarkMat);
  bootR.position.set(0, -0.11, 0.03);
  legRPivot.add(bootR);

  bodyTurn.add(frontCard, cloakBackCard, cloakCore, head, hatCone, hatBrim, pom, scarfTailPivot, armLPivot, armRPivot, legLPivot, legRPivot);

  // 奶油纸艺小圆底座 + 柔和接触暗影圈
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.5, 0.028, 18),
    createPaperMat({ color: 0xf4eee2 })
  );
  base.position.y = 0.014;
  base.receiveShadow = true;

  pivot.add(bodyTurn);
  group.add(base, pivot);

  let smoothYaw = 0;
  function updatePose(walkPhase, speedRatio, headingYaw = 0, dt = 0.016, elapsed = 0) {
    const s = Math.max(0, Math.min(1, speedRatio));
    // 转向平滑插值（保持面向观察者不背身全黑，左右摆转 ±0.52 rad 展示 3D 纸模立体感）
    const clampedYaw = THREE.MathUtils.clamp(headingYaw, -0.55, 0.55);
    smoothYaw += (clampedYaw - smoothYaw) * Math.min(1, dt * 8.5);
    bodyTurn.rotation.y = smoothYaw;
    const stride = Math.sin(walkPhase);
    armLPivot.rotation.x = stride * 0.42 * s;
    armRPivot.rotation.x = -stride * 0.28 * s - 0.18;
    lanternPivot.rotation.z = -stride * 0.18 * s + Math.sin(elapsed * 2.4) * 0.06;
    legLPivot.rotation.x = -stride * 0.44 * s;
    legRPivot.rotation.x = stride * 0.44 * s;
    scarfTailPivot.rotation.x = 0.22 + s * 0.46 + Math.sin(elapsed * 5.2 + walkPhase) * 0.12;
    scarfTailPivot.rotation.z = Math.cos(elapsed * 3.1) * 0.10;
    lanternHalo.material.opacity = 0.48 + Math.sin(elapsed * 4.5) * 0.12;
  }

  group.userData = { pivot, bodyTurn, updatePose };
  return group;
}

/* ==================== 淡奶白色通透水彩雪地与冰河长卷 ==================== */
export function createSnowScrollGround() {
  const width = 112;
  const zMin = -170;
  const zMax = 32;
  const length = zMax - zMin;

  const cw = 1024, ch = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');

  // 提亮为温润淡奶白色水彩雪纸（柔和冷蓝边缘晕染）
  const bg = ctx.createLinearGradient(0, 0, cw, 0);
  bg.addColorStop(0, '#dfe5f2');
  bg.addColorStop(0.22, '#f1efe9');
  bg.addColorStop(0.5, '#faf7f1');
  bg.addColorStop(0.78, '#f1efe9');
  bg.addColorStop(1, '#dfe5f2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);

  const worldToCanvas = (x, z) => [
    ((x + width * 0.5) / width) * cw,
    ((z - zMin) / (zMax - zMin)) * ch,
  ];

  // 细腻淡冷蓝水彩雪丘柔影
  let seed = 7711;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 200; i++) {
    const rx = rand() * cw;
    const ry = rand() * ch;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(178, 194, 224, 0.14)' : 'rgba(255, 253, 248, 0.45)';
    ctx.beginPath();
    ctx.ellipse(rx, ry, 42 + rand() * 92, 18 + rand() * 46, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 清透水彩冰蓝色封冻河面（z ∈ [-47, -96]）
  const [, riverTopY] = worldToCanvas(0, -96);
  const [, riverBotY] = worldToCanvas(0, -47);
  const riverGrad = ctx.createLinearGradient(0, riverTopY, 0, riverBotY);
  riverGrad.addColorStop(0, '#8fb8dc');
  riverGrad.addColorStop(0.5, '#b8d7f0');
  riverGrad.addColorStop(1, '#94bce0');
  ctx.fillStyle = riverGrad;
  ctx.beginPath();
  ctx.moveTo(0, riverTopY + 12);
  ctx.bezierCurveTo(cw * 0.35, riverTopY - 20, cw * 0.65, riverTopY + 24, cw, riverTopY - 8);
  ctx.lineTo(cw, riverBotY + 6);
  ctx.bezierCurveTo(cw * 0.65, riverBotY + 30, cw * 0.35, riverBotY - 16, 0, riverBotY + 12);
  ctx.closePath();
  ctx.fill();

  // 河岸蓬松雪边与冰裂高光
  ctx.strokeStyle = 'rgba(252, 250, 245, 0.85)';
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 36; i++) {
    const ry = riverTopY + 22 + rand() * (riverBotY - riverTopY - 44);
    const rx = rand() * cw;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + 48 + rand() * 90, ry + (rand() - 0.5) * 28);
    ctx.stroke();
  }

  // 蜿蜒暖奶白踩雪小径 + 柔和淡紫蓝踩雪边
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const traceShorePath = () => {
    ctx.beginPath();
    for (let z = 24; z >= BRIDGE_Z_START; z -= 1.0) {
      const [px, py] = worldToCanvas(pathCenterX(z), z);
      if (z === 24) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  };
  traceShorePath();
  ctx.strokeStyle = 'rgba(164, 178, 212, 0.36)';
  ctx.lineWidth = 40;
  ctx.stroke();

  traceShorePath();
  ctx.strokeStyle = '#fffdf8';
  ctx.lineWidth = 28;
  ctx.stroke();

  // 一串清浅可爱的小脚印
  ctx.fillStyle = 'rgba(138, 156, 196, 0.45)';
  let stepIdx = 0;
  for (let z = 12; z >= BRIDGE_Z_START + 0.8; z -= 1.35) {
    const cx = pathCenterX(z);
    const side = (stepIdx++ % 2 === 0 ? -1 : 1) * 0.46;
    const [fx, fy] = worldToCanvas(cx + side, z);
    ctx.beginPath();
    ctx.ellipse(fx, fy, 2.8, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 各阶段独立分岔雪径（让木屋、支线1缆车、支线2冰窟、支线4码头各自拥有清晰的独立道路）
  const drawBranchRoad = (pts, edgeColor, coreColor, widthPx = 22) => {
    const trace = () => {
      ctx.beginPath();
      pts.forEach(([x, z], idx) => {
        const [px, py] = worldToCanvas(x, z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
    };
    trace();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = widthPx + 10;
    ctx.stroke();
    trace();
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = widthPx;
    ctx.stroke();
  };
  // 1) 木屋门前暖木分岔道（向左）
  drawBranchRoad(
    [[pathCenterX(-26.5), -26.5], [pathCenterX(-27.2) - 2.6, -27.2], [pathCenterX(-28.5) - 5.0, -28.0]],
    'rgba(186, 150, 108, 0.42)', '#fffaf0', 18,
  );
  // 2) 支线 1 · 北岭星穹缆车独立东行岔路（向右直抵缆车站）
  drawBranchRoad(
    [[pathCenterX(-24.8), -24.8], [pathCenterX(-24.6) + 4.4, -24.6], [10.6, -24.2]],
    'rgba(196, 128, 92, 0.44)', '#fdf6ea', 18,
  );
  // 3) 支线 2 · 冰窟隧道书独立西行冰径（向左直抵冰面活页）
  drawBranchRoad(
    [[pathCenterX(-44.0), -44.0], [pathCenterX(-44.6) - 2.1, -44.6], [pathCenterX(-45.2) - 4.0, -45.2]],
    'rgba(116, 176, 224, 0.55)', '#edf7ff', 17,
  );
  // 4) 支线 4 · 折纸小船码头独立东行栈道（向右直抵桥东河岸码头）
  drawBranchRoad(
    [[pathCenterX(-45.4), -45.4], [ISLAND_X + 2.8, -46.6], [ISLAND_X + 5.2, -48.2]],
    'rgba(168, 134, 96, 0.48)', '#f8f2e4', 17,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const geo = new THREE.PlaneGeometry(width, length, 24, 64);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, createPaperMat({ map: tex, normalScale: 0.42 }));
  mesh.position.set(0, 0, (zMin + zMax) * 0.5);
  mesh.receiveShadow = true;
  return mesh;
}

/* ==================== 折痕弹起管理器（支持普通立片与 InstancedMesh 合批实例化） ==================== */
const _imMat = new THREE.Matrix4();
const _imPos = new THREE.Vector3();
const _imQuat = new THREE.Quaternion();
const _imEul = new THREE.Euler(0, 0, 0, 'YXZ');
const _imScl = new THREE.Vector3();
const _imZeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

function buildCrossPlaneGeo(width, height) {
  const hw = width * 0.5;
  const pos = new Float32Array([
    // Blade A (XY plane)
    -hw, 0, 0,   hw, 0, 0,   hw, height, 0,  -hw, height, 0,
    // Blade B (ZY plane, rotated 90 deg)
    0, 0, -hw,   0, 0, hw,   0, height, hw,   0, height, -hw,
  ]);
  const nrm = new Float32Array([
    0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,
    1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
  ]);
  const uv = new Float32Array([
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,  0, 1,
  ]);
  const idx = [
    0, 1, 2,  0, 2, 3,
    4, 5, 6,  4, 6, 7,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

export class PopUpStageManager {
  constructor(scene, foley) {
    this.scene = scene;
    this.foley = foley;
    this.items = [];
    this.instancedBatches = [];
    this.group = new THREE.Group();
    this.group.name = 'papercraft-main-stage';
    this.scene.add(this.group);
  }

  setVisible(visible) {
    this.group.visible = !!visible;
  }

  /** papercraft Law 10：切回主谷或切章节时，令可视窗口内立片按距离错峰弹性过冲轻折弹起 */
  replayStaggerFold(centerZ = 0, span = 24) {
    for (const it of this.items) {
      if (Math.abs(it.z - centerZ) <= span && it.spring.x > 0.45) {
        const distNorm = Math.min(1, Math.abs(it.z - centerZ) / Math.max(1, span));
        it.spring.x = 0.48 + distNorm * 0.24;
        it.spring.v = 2.6 - distNorm * 1.1;
      }
    }
    for (const batch of this.instancedBatches) {
      for (const it of batch.items) {
        if (Math.abs(it.z - centerZ) <= span && it.spring.x > 0.45) {
          const distNorm = Math.min(1, Math.abs(it.z - centerZ) / Math.max(1, span));
          it.spring.x = 0.52 + distNorm * 0.22;
          it.spring.v = 2.4 - distNorm * 0.9;
        }
      }
    }
  }

  addInstancedBatch(geometry, material, instances, { castShadow = true, receiveShadow = true, tag = 'instanced' } = {}) {
    if (!instances || instances.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = false;
    for (let i = 0; i < instances.length; i++) {
      mesh.setMatrixAt(i, _imZeroMat);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.group.add(mesh);

    const items = instances.map((cfg) => ({
      x: cfg.x,
      y: cfg.y || 0,
      z: cfg.z,
      rotY: cfg.rotY || 0,
      scaleX: cfg.scaleX ?? cfg.scale ?? 1,
      scaleY: cfg.scaleY ?? cfg.scale ?? 1,
      scaleZ: cfg.scaleZ ?? cfg.scale ?? 1,
      triggerAhead: cfg.triggerAhead ?? 18,
      foldBehind: cfg.foldBehind ?? 4.5,
      keepOpen: !!cfg.keepOpen,
      swayAmp: cfg.swayAmp || 0,
      swaySpeed: cfg.swaySpeed || 1.5,
      swayPhase: cfg.x * 0.7 + cfg.z * 0.3,
      pitchScale: cfg.pitchScale || 1.0,
      spring: new Spring({ value: 0, hz: cfg.hz || 2.3, zeta: cfg.zeta || 0.46 }),
      wasOpen: false,
      lastHidden: true,
      tag: cfg.tag || tag,
    }));
    this.instancedBatches.push({ mesh, items });
    return mesh;
  }

  add(obj, {
    x = 0,
    y = 0,
    z = 0,
    rotY = 0,
    triggerAhead = 19,
    foldBehind = 18,
    hz = 2.4,
    zeta = 0.47,
    pitchScale = 1.0,
    keepOpen = false,
    mode = 'hinge',
    swayAmp = 0,
    swaySpeed = 1.6,
    onUpdate = null,
    tag = '',
  } = {}) {
    const hinge = new THREE.Group();
    hinge.position.set(x, y, z);
    hinge.rotation.y = rotY;
    hinge.add(obj);
    this.group.add(hinge);

    const spring = new Spring({ value: 0, hz, zeta });
    const entry = {
      hinge, obj, spring, baseY: y, z,
      triggerAhead, foldBehind, pitchScale, keepOpen, mode,
      swayAmp, swaySpeed, swayPhase: x * 0.7 + z * 0.3,
      onUpdate, tag, wasOpen: false,
    };
    this.items.push(entry);
    if (mode === 'hinge') hinge.rotation.x = -Math.PI * 0.495;
    else if (mode === 'rise') hinge.scale.y = 0.01;
    return entry;
  }

  update(dt, elapsed, playerZ, { instant = false, silent = false } = {}) {
    let poppedCount = 0;
    for (const it of this.items) {
      const aheadDist = playerZ - it.z;
      const shouldOpen =
        !!it.forceOpen ||
        (aheadDist >= -it.foldBehind && aheadDist <= it.triggerAhead) ||
        (it.keepOpen && aheadDist <= it.triggerAhead);

      it.spring.target = shouldOpen ? 1 : 0;

      if (shouldOpen && !it.wasOpen) {
        it.wasOpen = true;
        if (!silent && !instant) this.foley.playPopUp(it.pitchScale);
      } else if (!shouldOpen && it.wasOpen) {
        it.wasOpen = false;
      }

      if (instant) {
        it.spring.x = it.spring.target;
        it.spring.v = 0;
      } else {
        it.spring.step(dt);
      }

      const v = it.spring.x;
      if (v > 0.65) poppedCount++;

      if (it.mode === 'hinge') {
        it.hinge.rotation.x = (v - 1) * (Math.PI * 0.495);
        if (it.swayAmp > 0) {
          it.obj.rotation.z = Math.sin(elapsed * it.swaySpeed + it.swayPhase) * it.swayAmp * Math.max(0, v);
        }
      } else if (it.mode === 'rise') {
        it.hinge.scale.y = Math.max(0.01, v);
      } else if (it.mode === 'hang') {
        it.hinge.position.y = it.baseY + (1 - v) * 8.5;
        it.obj.rotation.z = Math.sin(elapsed * it.swaySpeed + it.swayPhase) * it.swayAmp * Math.max(0, v);
      }

      it.hinge.visible = v > 0.015;
      if (it.onUpdate) it.onUpdate(elapsed, v);
      if (it.obj.userData && typeof it.obj.userData.update === 'function') {
        it.obj.userData.update(elapsed, v);
      }
    }

    // 推进所有 InstancedMesh 合批植物与灌木的独立折痕弹起与微风摇曳（零 GC，省去 ~100 Draw Calls）
    for (const batch of this.instancedBatches) {
      let dirty = false;
      const { mesh, items } = batch;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const aheadDist = playerZ - it.z;
        const shouldOpen =
          (aheadDist >= -it.foldBehind && aheadDist <= it.triggerAhead) ||
          (it.keepOpen && aheadDist <= it.triggerAhead);
        it.spring.target = shouldOpen ? 1 : 0;

        if (shouldOpen && !it.wasOpen) {
          it.wasOpen = true;
          if (!silent && !instant) this.foley.playPopUp(it.pitchScale);
        } else if (!shouldOpen && it.wasOpen) {
          it.wasOpen = false;
        }

        const prevX = it.spring.x;
        if (instant) {
          it.spring.x = it.spring.target;
          it.spring.v = 0;
        } else {
          it.spring.step(dt);
        }

        const v = it.spring.x;
        if (v > 0.65) poppedCount++;

        if (v <= 0.015) {
          if (!it.lastHidden || instant) {
            mesh.setMatrixAt(i, _imZeroMat);
            it.lastHidden = true;
            dirty = true;
          }
          continue;
        }

        const moving = instant || it.lastHidden || Math.abs(v - prevX) > 1e-4 || it.swayAmp > 0;
        if (moving) {
          const rotX = (v - 1) * (Math.PI * 0.495);
          const rotZ = it.swayAmp > 0 ? Math.sin(elapsed * it.swaySpeed + it.swayPhase) * it.swayAmp * Math.max(0, v) : 0;
          _imPos.set(it.x, it.y, it.z);
          _imEul.set(rotX, it.rotY, rotZ);
          _imQuat.setFromEuler(_imEul);
          _imScl.set(it.scaleX, it.scaleY, it.scaleZ);
          _imMat.compose(_imPos, _imQuat, _imScl);
          mesh.setMatrixAt(i, _imMat);
          it.lastHidden = false;
          dirty = true;
        }
      }
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
    }

    return poppedCount;
  }

  getAllStats() {
    let total = this.items.length;
    let popped = 0;
    const tags = new Set();
    for (const it of this.items) {
      if (it.spring.x > 0.65) {
        popped++;
        if (it.tag) tags.add(it.tag);
      }
    }
    for (const b of this.instancedBatches) {
      total += b.items.length;
      for (const it of b.items) {
        if (it.spring.x > 0.65) {
          popped++;
          if (it.tag) tags.add(it.tag);
        }
      }
    }
    return { totalItems: total, poppedItems: popped, poppedTags: [...tags] };
  }
}

/* ==================== 实体折纸木桁架桥 + 河心八角木平台 + 手绘圣诞树 ==================== */
function makeWoodDeckTex(isOctagon = false) {
  const w = 512, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9c7350';
  ctx.fillRect(0, 0, w, h);
  const step = isOctagon ? 32 : 28;
  for (let y = 0; y < h; y += step) {
    ctx.fillStyle = (Math.floor(y / step) % 2 === 0) ? '#aa7f5a' : '#8f6745';
    ctx.fillRect(0, y, w, step - 3);
    ctx.fillStyle = '#5e4028';
    ctx.fillRect(0, y + step - 3, w, 3);
  }
  if (!isOctagon) {
    ctx.fillStyle = 'rgba(250, 248, 242, 0.78)';
    ctx.fillRect(0, 0, 38, h);
    ctx.fillRect(w - 38, 0, 38, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildPaperTimberBridge(scene, manager) {
  const bx = ISLAND_X;
  const bridgeGroup = new THREE.Group();
  const woodMat = createPaperMat({ map: makeWoodDeckTex(false), normalScale: 0.42 });
  const darkWood = createPaperMat({ color: 0x6b4a30 });
  const snowMat = createPaperMat({ color: 0xf8f6f0 });
  const pineMat = createPaperMat({ color: 0x356b52 });
  const redMat = createPaperMat({ color: 0xd03b35 });
  const lampMat = createPaperMat({ color: 0xffe8a6, emissive: 0xffb346, emissiveIntensity: 1.3 });

  const segs = 18;
  const dz = (BRIDGE_Z_START - BRIDGE_Z_END) / segs;
  const deckW = 3.5;
  for (let i = 0; i < segs; i++) {
    const zMid = BRIDGE_Z_START - (i + 0.5) * dz;
    const zA = BRIDGE_Z_START - i * dz;
    const zB = BRIDGE_Z_START - (i + 1) * dz;
    const yA = getWalkSurfaceY(zA);
    const yB = getWalkSurfaceY(zB);
    const yMid = (yA + yB) * 0.5;
    const pitch = Math.atan2(yB - yA, dz);
    const len = Math.hypot(dz, yB - yA) + 0.08;

    const plank = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.2, len), woodMat);
    plank.position.set(bx, yMid - 0.1, zMid);
    plank.rotation.x = pitch;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }

  for (const frac of [0.16, 0.40, 0.64, 0.86]) {
    const pz = THREE.MathUtils.lerp(BRIDGE_Z_START, BRIDGE_Z_END, frac);
    const py = getWalkSurfaceY(pz);
    for (const sx of [-1.42, 1.42]) {
      const pile = new THREE.Mesh(new THREE.BoxGeometry(0.32, py + 0.2, 0.32), darkWood);
      pile.position.set(bx + sx, (py - 0.1) * 0.5, pz);
      pile.castShadow = true;
      bridgeGroup.add(pile);
      const baseSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, 0.14, 10), snowMat);
      baseSnow.position.set(bx + sx, 0.07, pz);
      bridgeGroup.add(baseSnow);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(deckW + 0.25, 0.22, 0.26), darkWood);
    crossBeam.position.set(bx, py - 0.28, pz);
    bridgeGroup.add(crossBeam);
  }

  scene.add(bridgeGroup);

  const railSections = 4;
  const secLen = (BRIDGE_Z_START - BRIDGE_Z_END) / railSections;
  for (let s = 0; s < railSections; s++) {
    const zStart = BRIDGE_Z_START - s * secLen;
    const zEnd = zStart - secLen;
    const zMid = (zStart + zEnd) * 0.5;
    const yMid = getWalkSurfaceY(zMid);
    const slopeAng = Math.atan2(getWalkSurfaceY(zEnd) - getWalkSurfaceY(zStart), secLen);

    for (const side of [-1, 1]) {
      const railUnit = new THREE.Group();
      const postH = 1.38;
      for (const lz of [-secLen * 0.44, secLen * 0.44]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, postH, 0.18), darkWood);
        post.position.set(0, postH * 0.5, lz);
        post.castShadow = true;
        railUnit.add(post);
      }
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, secLen), woodMat);
      topBar.position.set(0, postH - 0.08, 0);
      topBar.rotation.x = slopeAng;
      topBar.castShadow = true;
      railUnit.add(topBar);

      const snowCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, secLen * 0.94), snowMat);
      snowCap.position.set(0, postH + 0.02, 0);
      snowCap.rotation.x = slopeAng;
      railUnit.add(snowCap);

      for (const ang of [0.62, -0.62]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, secLen * 0.92), darkWood);
        brace.position.set(0, postH * 0.46, 0);
        brace.rotation.x = ang;
        railUnit.add(brace);
      }

      const garland = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 6, 12), pineMat);
      garland.rotation.y = Math.PI / 2;
      garland.position.set(side * 0.11, postH * 0.62, 0);
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), redMat);
      bow.position.set(side * 0.14, postH * 0.85, 0);
      railUnit.add(garland, bow);

      if (s === 0 || s === 2 || s === 3) {
        const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), lampMat);
        lantern.position.set(0, postH + 0.22, -secLen * 0.44);
        const halo = makeSoftGlowHalo(1.1, 0xffd584, 0.48);
        halo.position.set(0, postH + 0.24, -secLen * 0.44);
        railUnit.add(lantern, halo);
      }

      manager.add(railUnit, {
        x: bx + side * (deckW * 0.5 - 0.1),
        y: yMid,
        z: zMid,
        triggerAhead: 17,
        foldBehind: 26,
        hz: 2.5,
        zeta: 0.46,
        pitchScale: 1.05 + s * 0.08,
        keepOpen: true,
        tag: 'bridge-rail',
      });
    }
  }
}

function buildChristmasIsland(scene, manager) {
  const ix = ISLAND_X;
  const iz = ISLAND_Z;
  const deckY = ISLAND_DECK_Y;

  const deckMat = createPaperMat({ map: makeWoodDeckTex(true), normalScale: 0.42 });
  const darkWood = createPaperMat({ color: 0x6b4a30 });
  const snowMat = createPaperMat({ color: 0xf8f6f0 });
  const stoneMat = createPaperMat({ color: 0x89847f });
  const soilMat = createPaperMat({ color: 0x523724 });
  const lampMat = createPaperMat({ color: 0xffe8a6, emissive: 0xffb346, emissiveIntensity: 1.35 });

  const islandBase = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R + 0.2, 0.34, 8), deckMat);
  deck.position.set(ix, deckY - 0.17, iz);
  deck.rotation.y = Math.PI / 8;
  deck.castShadow = true;
  deck.receiveShadow = true;
  islandBase.add(deck);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = ix + Math.cos(a) * (ISLAND_R - 0.55);
    const pz = iz + Math.sin(a) * (ISLAND_R - 0.55);
    const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, deckY + 0.1, 8), darkWood);
    pile.position.set(px, deckY * 0.5, pz);
    pile.castShadow = true;
    islandBase.add(pile);
  }

  const planterR = 2.45;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(planterR + 0.25, planterR + 0.35, 0.42, 16), stoneMat);
  rim.position.set(ix, deckY + 0.21, iz);
  rim.castShadow = true;
  rim.receiveShadow = true;
  const woodCap = new THREE.Mesh(new THREE.TorusGeometry(planterR + 0.12, 0.11, 8, 24), darkWood);
  woodCap.rotation.x = Math.PI / 2;
  woodCap.position.set(ix, deckY + 0.44, iz);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(planterR, planterR, 0.44, 16), soilMat);
  soil.position.set(ix, deckY + 0.22, iz);
  soil.receiveShadow = true;
  islandBase.add(rim, woodCap, soil);
  scene.add(islandBase);

  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const a2 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const aMid = (a1 + a2) * 0.5;
    if (Math.sin(aMid) > 0.82) continue;

    const rRail = ISLAND_R - 0.45;
    const mx = ix + Math.cos(aMid) * rRail;
    const mz = iz + Math.sin(aMid) * rRail;
    const segW = 2 * rRail * Math.sin(Math.PI / 8);

    const railG = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.14, 0.18), deckMat);
    bar.position.y = 1.15;
    bar.castShadow = true;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.1, 0.14), darkWood);
    bar2.position.y = 0.58;
    const capSnow = new THREE.Mesh(new THREE.BoxGeometry(segW * 0.92, 0.08, 0.2), snowMat);
    capSnow.position.y = 1.24;
    railG.add(bar, bar2, capSnow);

    for (const sx of [-segW * 0.46, 0, segW * 0.46]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.22, 0.16), darkWood);
      p.position.set(sx, 0.61, 0);
      p.castShadow = true;
      railG.add(p);
    }
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), lampMat);
    orb.position.set(segW * 0.46, 1.42, 0);
    const orbHalo = makeSoftGlowHalo(0.95, 0xffd584, 0.44);
    orbHalo.position.set(segW * 0.46, 1.44, 0);
    railG.add(orb, orbHalo);

    manager.add(railG, {
      x: mx, y: deckY, z: mz, rotY: -aMid + Math.PI / 2,
      triggerAhead: 20, foldBehind: 30, hz: 2.4, zeta: 0.46, keepOpen: true, tag: 'island-rail',
    });
  }

  // 中央泥土树池：巨型手绘水彩十字插接圣诞雪松（pop-pine-bushy + pop-pine-tall 混插）+ 彩球 + 顶星 + 柔光晕
  const xmasTree = new THREE.Group();
  const basePine = makeSlottedPine(7.5, 5, 'mixed');
  xmasTree.add(basePine);

  const redBall = createPaperMat({ color: 0xda3b38, emissive: 0x521210, emissiveIntensity: 0.35 });
  const goldBall = createPaperMat({ color: 0xf5ce6a, emissive: 0x805612, emissiveIntensity: 0.55 });
  const warmBulb = createPaperMat({ color: 0xfff2b8, emissive: 0xffbc4c, emissiveIntensity: 1.45 });
  for (let i = 0; i < 28; i++) {
    const t = i / 28;
    const ty = 1.45 + t * 5.0;
    const rad = (1 - t * 0.78) * 1.98;
    const ang = i * 2.35;
    const mat = i % 3 === 0 ? warmBulb : i % 3 === 1 ? redBall : goldBall;
    const b = new THREE.Mesh(new THREE.SphereGeometry(i % 3 === 0 ? 0.11 : 0.16, 10, 10), mat);
    b.position.set(Math.cos(ang) * rad, ty, Math.sin(ang) * rad);
    xmasTree.add(b);
  }

  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 0.68 : 0.28;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 1 });
  starGeo.translate(0, 0, -0.06);
  const topStar = new THREE.Mesh(
    starGeo,
    createPaperMat({ color: 0xffe284, emissive: 0xffb83c, emissiveIntensity: 1.15 })
  );
  topStar.position.y = 7.62;
  const starHalo = makeSoftGlowHalo(2.8, 0xffe08a, 0.52);
  starHalo.position.y = 7.62;
  xmasTree.add(topStar, starHalo);

  manager.add(xmasTree, {
    x: ix, y: deckY + 0.36, z: iz,
    triggerAhead: 23, foldBehind: 30, hz: 1.9, zeta: 0.45, pitchScale: 0.72, keepOpen: true,
    onUpdate: (t, v) => {
      topStar.rotation.y = t * 0.9;
      starHalo.material.opacity = (0.45 + Math.sin(t * 2.8) * 0.1) * Math.max(0, v);
    },
    tag: 'christmas-tree',
  });

  // 树下彩色丝带礼盒（支持点击弹跳开盒喷星尘！）
  const giftBoxes = [];
  const giftDefs = [
    [-2.9, 1.8, 0xcc3c38, 0xf6d884, 0.92],
    [-3.4, -0.8, 0x2e6498, 0xf6d884, 0.85],
    [1.4, -3.1, 0x317556, 0xf0c96e, 1.0],
    [-1.4, -3.2, 0xdca03e, 0xb83230, 0.82],
    [3.1, -1.2, 0xa23f60, 0xf6ebd2, 0.88],
    [-1.8, 2.8, 0x38785b, 0xd93c3a, 0.76],
  ];
  giftDefs.forEach(([gx, gz, col, rib, sz], i) => {
    const gBox = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), createPaperMat({ color: col }));
    box.position.y = sz * 0.5; box.castShadow = true;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(sz + 0.04, sz + 0.04, sz * 0.22), createPaperMat({ color: rib }));
    r1.position.y = sz * 0.5;
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(sz * 0.22, sz + 0.04, sz + 0.04), createPaperMat({ color: rib }));
    r2.position.y = sz * 0.5;
    gBox.add(box, r1, r2);
    gBox.userData = { bounceT: 0, idx: i };
    manager.add(gBox, {
      x: ix + gx, y: deckY, z: iz + gz, rotY: i * 0.55,
      triggerAhead: 32 - i * 0.4, foldBehind: 32, hz: 2.6 + i * 0.1, zeta: 0.44, keepOpen: true,
      onUpdate: (t, v) => {
        if (gBox.userData.bounceT > 0) {
          gBox.userData.bounceT = Math.max(0, gBox.userData.bounceT - 0.016);
          const p = gBox.userData.bounceT / 1.2;
          gBox.position.y = Math.abs(Math.sin(t * 14)) * 0.42 * p;
          gBox.rotation.y = i * 0.55 + Math.sin(t * 12) * 0.35 * p;
        } else {
          gBox.position.y = 0;
        }
      },
      tag: 'gift-box',
    });
    giftBoxes.push(gBox);
  });

  // 守林小熊 NPC「泰迪 (Teddy)」站在平台右侧迎宾位（提前 46m 从折痕弹起，更大更醒目且永不缺失！）
  const teddyPos = new THREE.Vector3(ix + 3.45, deckY, iz + 2.85);
  const teddyCard = makeCutoutStandee('./assets/cutouts/npc-teddy-bear.png', 2.95, 0.7026, {
    emissive: 0x382e24,
    emissiveIntensity: 0.34,
  });
  const teddyHalo = makeSoftGlowHalo(1.85, 0xffd47e, 0.64);
  teddyHalo.position.set(0.72, 1.85, 0.18);
  const teddyFootGlow = makeGroundWarmDecal(2.6, 0xffc66c, 0.26);
  teddyCard.add(teddyHalo, teddyFootGlow);

  let teddyMoodTimer = 0;
  let treeStarBoost = 0;
  const teddyEntry = manager.add(teddyCard, {
    x: teddyPos.x, y: teddyPos.y, z: teddyPos.z, rotY: -0.22,
    triggerAhead: 46, foldBehind: 36, hz: 2.3, zeta: 0.44, pitchScale: 1.15, keepOpen: true,
    onUpdate: (t, v) => {
      const o = Math.max(0, v);
      teddyHalo.material.opacity = (0.52 + Math.sin(t * 4.5) * 0.12) * o;
      teddyFootGlow.material.opacity = 0.26 * o;
      if (treeStarBoost > 0) {
        treeStarBoost = Math.max(0, treeStarBoost - 0.016);
        topStar.scale.setScalar(1.0 + Math.sin(t * 14) * 0.18 * (treeStarBoost / 2.2));
      } else {
        topStar.scale.setScalar(1.0);
      }
      if (teddyMoodTimer > 0) {
        teddyMoodTimer = Math.max(0, teddyMoodTimer - 0.016);
        const p = teddyMoodTimer / 1.8;
        teddyCard.rotation.z = Math.sin(t * 10.5) * 0.14 * p;
        teddyCard.position.y = Math.abs(Math.sin(t * 11.5)) * 0.36 * p;
      } else {
        teddyCard.rotation.z = Math.sin(t * 2.1) * 0.035 * o;
        teddyCard.position.y = 0;
      }
    },
    tag: 'npc-teddy',
  });

  return {
    pos: teddyPos,
    card: teddyCard,
    entry: teddyEntry,
    xmasTree,
    giftBoxes,
    celebrate: () => { teddyMoodTimer = 1.8; },
    sparkleTree: () => { treeStarBoost = 2.2; },
    bounceGifts: () => { giftBoxes.forEach((g) => { g.userData.bounceT = 1.2; }); },
  };
}

/* ==================== 远景极光雪山 + 矮雪丘遮底 + 悬垂驯鹿雪橇 + 彩星烟花 ==================== */
function buildAuroraAndSleigh(scene, manager) {
  // 1) 远景极光雪山折片
  const mtnNear = makeCutoutStandee('./assets/cutouts/pop-mountains-aurora.png', 30, 1.924, {
    castShadow: false,
    emissive: 0x263854,
    emissiveIntensity: 0.32,
  });
  manager.add(mtnNear, {
    x: ISLAND_X, y: 0, z: -104,
    triggerAhead: 30, foldBehind: 40, hz: 1.65, zeta: 0.5, pitchScale: 0.65, keepOpen: true,
    tag: 'aurora-mountains',
  });

  // 2) 极光雪山正前方垫上 3 片紧密重叠的手绘奶白矮雪丘纸片，严密无缝遮挡远山底边！
  const hills = [
    { x: ISLAND_X - 10.2, z: -98.2, w: 25, h: 4.5 },
    { x: ISLAND_X + 0.2, z: -99.2, w: 29, h: 5.0 },
    { x: ISLAND_X + 10.6, z: -98.0, w: 25, h: 4.4 },
  ];
  hills.forEach((hl, i) => {
    const hillMesh = makeSnowHillCutout(hl.w, hl.h);
    manager.add(hillMesh, {
      x: hl.x, y: 0, z: hl.z,
      triggerAhead: 29, foldBehind: 40, hz: 1.9 + i * 0.1, zeta: 0.5, keepOpen: true,
      tag: 'snow-hill',
    });
  });

  // 3) 高空悬垂圣诞老人驯鹿雪橇吊饰（调优高度与提前量：走上木桥即平稳降落入画，支持点击凌空绕飞撒星！）
  const sleighWrap = new THREE.Group();
  const sleigh = makeCutoutStandee('./assets/cutouts/pop-santa-sleigh.png', 13.8, 2.8687, {
    anchorBottom: false,
    castShadow: false,
    emissive: 0x42382c,
    emissiveIntensity: 0.45,
  });
  const sleighHalo = makeSoftGlowHalo(4.2, 0xffe296, 0.46);
  sleighHalo.position.set(0, 0.2, 0.2);
  sleighWrap.add(sleigh, sleighHalo);

  const wireMat = createPaperMat({ color: 0xf7f2e8, transparent: true, opacity: 0.34, side: THREE.DoubleSide });
  for (const wx of [-3.2, 3.0]) {
    const wire = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 14), wireMat);
    wire.position.set(wx, 7.2, -0.05);
    sleighWrap.add(wire);
  }

  let sleighFlybyT = 0;
  const sleighEntry = manager.add(sleighWrap, {
    x: ISLAND_X + 0.3, y: 7.4, z: -89.5,
    mode: 'hang', triggerAhead: 56, foldBehind: 44, hz: 1.55, zeta: 0.50,
    swayAmp: 0.04, swaySpeed: 1.25, keepOpen: true,
    onUpdate: (t, v) => {
      const o = Math.max(0, v);
      let glideX = Math.sin(t * 0.55) * 2.1 * o;
      let glideY = Math.sin(t * 1.1) * 0.35 * o;
      if (sleighFlybyT > 0) {
        sleighFlybyT = Math.max(0, sleighFlybyT - 0.016);
        const p = 1 - sleighFlybyT / 2.6;
        glideX += Math.sin(p * Math.PI * 2) * 5.8;
        glideY += Math.sin(p * Math.PI) * 1.6;
        sleighHalo.material.opacity = 0.85 * o;
      } else {
        sleighHalo.material.opacity = (0.38 + Math.sin(t * 3.0) * 0.1) * o;
      }
      sleighWrap.position.set(glideX, glideY, 0);
    },
    tag: 'santa-sleigh',
  });

  // 4) 泰迪对话庆祝 3D 纸艺彩星烟花爆发粒子（柔和星芒光点，璀璨可辨）
  const fwCount = 240;
  const fwPos = new Float32Array(fwCount * 3);
  const fwVel = new Float32Array(fwCount * 3);
  const fwCol = new Float32Array(fwCount * 3);
  const palette = [
    new THREE.Color(0xffe17d),
    new THREE.Color(0xff7d6b),
    new THREE.Color(0x7be8ff),
    new THREE.Color(0x8ff5b2),
    new THREE.Color(0xf6b5ff),
  ];
  for (let i = 0; i < fwCount; i++) {
    const c = palette[i % palette.length];
    fwCol[i * 3] = c.r; fwCol[i * 3 + 1] = c.g; fwCol[i * 3 + 2] = c.b;
  }
  const fwGeo = new THREE.BufferGeometry();
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
  fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3));
  const fwMat = new THREE.PointsMaterial({
    map: getGlowTexture(),
    size: 1.35,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(fwGeo, fwMat));

  let fwAge = 99;
  function launchFireworks() {
    fwAge = 0;
    const pos = fwGeo.attributes.position;
    for (let i = 0; i < fwCount; i++) {
      const burstX = ISLAND_X + (i < fwCount / 2 ? -3.6 : 3.2);
      const burstY = 8.4 + (i < fwCount / 2 ? 0.6 : 1.4);
      const burstZ = ISLAND_Z - 5.5;
      pos.setXYZ(i, burstX, burstY, burstZ);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 2.4 + Math.random() * 4.4;
      fwVel[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      fwVel[i * 3 + 1] = Math.cos(phi) * spd + 1.5;
      fwVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
    }
    pos.needsUpdate = true;
  }

  function updateFireworks(dt) {
    if (fwAge > 3.2) { fwMat.opacity = 0; return; }
    fwAge += dt;
    const pos = fwGeo.attributes.position;
    for (let i = 0; i < fwCount; i++) {
      fwVel[i * 3 + 1] -= 3.0 * dt;
      pos.setXYZ(
        i,
        pos.getX(i) + fwVel[i * 3] * dt,
        pos.getY(i) + fwVel[i * 3 + 1] * dt,
        pos.getZ(i) + fwVel[i * 3 + 2] * dt
      );
    }
    pos.needsUpdate = true;
    fwMat.opacity = Math.max(0, 1 - fwAge / 3.0);
  }

  return {
    launchFireworks,
    updateFireworks,
    sleighObj: sleighWrap,
    sleighEntry,
    triggerSleighFlyby: () => {
      sleighFlybyT = 2.6;
      launchFireworks();
    },
  };
}

/* ==================== 装配三层高密度微缩童话世界 ==================== */
export function populateFullWorld(scene, manager, { lowSpec = false } = {}) {
  checkRouteCutoutOverrides();
  const rng = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // 核心叙事地标坐标与视线避让区
  const campZ = -6.8, campX = pathCenterX(campZ) + 4.3;
  const cartZ = -15.5, cartX = pathCenterX(cartZ) - 3.6;
  const cabinZ = -28.5, cabinX = pathCenterX(cabinZ) - 5.4;
  const animZ = -33.5, animX = pathCenterX(animZ) + 4.6;

  const landmarks = [
    { x: campX, z: campZ, r: 5.2 },
    { x: cartX, z: cartZ, r: 4.8 },
    { x: cabinX, z: cabinZ, r: 7.2 },
    { x: animX, z: animZ, r: 5.2 },
  ];

  const isBlockedByLandmark = (x, z) => {
    for (const lm of landmarks) {
      if (Math.hypot(x - lm.x, z - lm.z) < lm.r) return true;
      const dx = x - lm.x, dz = z - lm.z;
      // 相机位于右前上方 (+9, +22.6, +32.5)，拉宽右前斜向视线通道避免高树冠遮挡主角地标
      if (dz > -0.5 && dz < 11.5 && dx > -2.5 && dx < 6.5) return true;
    }
    return false;
  };

  // 【近景层】沿蜿蜒雪路与河岸高密度铺满 6 种手绘环境小道具（木栅栏/冬青丛/雪石堆/松果雪堆/柴火垛/蕨类丛）
  const PROPS = {
    fence: { url: './assets/cutouts/prop-fence.png', aspect: 2.3807 },
    hollyBush: { url: './assets/cutouts/prop-holly-bush.png', aspect: 1.5021 },
    snowRocks: { url: './assets/cutouts/prop-snow-rocks.png', aspect: 2.165 },
    pinecone: { url: './assets/cutouts/prop-pinecone-mound.png', aspect: 2.3966 },
    firewood: { url: './assets/cutouts/prop-firewood.png', aspect: 1.7024 },
    hollyFern: { url: './assets/cutouts/prop-holly-fern.png', aspect: 2.0507 },
  };

  // 1) 路边覆雪木栅栏（沿雪径两侧分段错落立起，营造浓厚童话乡间雪径感）
  const fencePlacements = [
    { z: 1.5, side: -1, rotY: 0.14 },
    { z: -2.2, side: -1, rotY: 0.1 },
    { z: -11.2, side: 1, rotY: -0.18 },
    { z: -19.8, side: -1, rotY: 0.15 },
    { z: -23.0, side: 1, rotY: -0.14 },
    { z: -38.5, side: -1, rotY: 0.12 },
    { z: -42.5, side: -1, rotY: 0.08 },
    { z: -41.5, side: 1, rotY: -0.1 },
  ];
  fencePlacements.forEach((fp, i) => {
    const mesh = makeCutoutStandee(PROPS.fence.url, 3.25, PROPS.fence.aspect, { thickness: 0.04 });
    manager.add(mesh, {
      x: pathCenterX(fp.z) + fp.side * 2.85,
      z: fp.z,
      rotY: fp.rotY,
      triggerAhead: 17, foldBehind: fp.side > 0 ? 4.2 : 6.0, hz: 2.6, zeta: 0.45, pitchScale: 1.1 + i * 0.03,
      tag: 'prop-fence',
    });
  });

  // 2) 路边高密度冬青灌木丛、松果矮雪堆与冬青蕨丛（InstancedMesh 按种合批为 3 次 Draw Call，右侧路过即合页防挡视野）
  const foliageBuckets = {
    hollyBush: [],
    pinecone: [],
    hollyFern: [],
  };
  let pid = 100;
  for (let z = 5; z >= -45; z -= 2.65) {
    const cx = pathCenterX(z);
    for (const side of [-1, 1]) {
      const off = (side > 0 ? 2.85 : 2.4) + rng(pid++) * 2.2;
      const px = cx + side * off;
      const pz = z + (rng(pid++) - 0.5) * 1.1;
      if (Math.hypot(px - cabinX, pz - cabinZ) < 4.8) continue;
      if (Math.hypot(px - campX, pz - campZ) < 2.8) continue;
      if (Math.hypot(px - animX, pz - animZ) < 2.8) continue;

      const roll = rng(pid++);
      const key = roll < 0.34 ? 'hollyBush' : roll < 0.66 ? 'pinecone' : 'hollyFern';
      const w = roll < 0.34 ? (1.45 + rng(pid++) * 0.55) : (1.55 + rng(pid++) * 0.65);
      foliageBuckets[key].push({
        x: px, z: pz,
        rotY: (rng(pid++) - 0.5) * 0.35,
        scale: w,
        triggerAhead: 16.5,
        foldBehind: side > 0 ? 3.2 : 4.6,
        hz: 2.7 + rng(pid++) * 0.4,
        zeta: 0.44,
        pitchScale: 1.18 + rng(pid++) * 0.25,
        tag: 'prop-foliage',
      });
    }
  }
  for (const [key, list] of Object.entries(foliageBuckets)) {
    const spec = PROPS[key];
    const unitH = 1.0 / spec.aspect;
    const geo = new THREE.PlaneGeometry(1.0, unitH);
    geo.translate(0, unitH * 0.5, 0);
    const mat = createPaperMat({
      map: loadCutoutTex(spec.url),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      normalScale: 0.36,
      emissive: 0x22262c,
      emissiveIntensity: 0.22,
    });
    manager.addInstancedBatch(geo, mat, list, { castShadow: true, receiveShadow: true, tag: 'prop-foliage' });
  }

  // 3) 木屋门前两侧与营火旁的覆雪柴火垛
  const firewoodSpots = [
    { x: cabinX + 3.2, z: cabinZ + 2.3, w: 1.55, rotY: 0.32 },
    { x: cabinX - 2.6, z: cabinZ + 3.2, w: 1.4, rotY: 0.48 },
    { x: campX - 2.2, z: campZ + 1.6, w: 1.35, rotY: -0.2 },
  ];
  firewoodSpots.forEach((fw) => {
    const m = makeCutoutStandee(PROPS.firewood.url, fw.w, PROPS.firewood.aspect, { thickness: 0.04 });
    manager.add(m, {
      x: fw.x, z: fw.z, rotY: fw.rotY,
      triggerAhead: 17, foldBehind: 17, hz: 2.55, zeta: 0.45, tag: 'prop-firewood',
    });
  });

  // 4) 河岸两侧与木桥引桥旁的覆雪雪石堆 + 红果冬青丛（丰满河岸过渡！）
  const bankRocks = [
    { x: ISLAND_X - 4.4, z: -46.2, w: 2.5 },
    { x: ISLAND_X + 4.3, z: -46.0, w: 2.7 },
    { x: ISLAND_X - 8.6, z: -47.2, w: 2.9 },
    { x: ISLAND_X + 8.8, z: -46.8, w: 2.6 },
    { x: ISLAND_X - 12.2, z: -48.0, w: 2.4 },
    { x: ISLAND_X + 12.6, z: -47.6, w: 2.8 },
    { x: ISLAND_X - 11.2, z: -93.5, w: 2.8 },
    { x: ISLAND_X + 11.5, z: -93.2, w: 3.0 },
  ];
  bankRocks.forEach((rk, i) => {
    const m = makeCutoutStandee(PROPS.snowRocks.url, rk.w, PROPS.snowRocks.aspect, { thickness: 0.04 });
    manager.add(m, {
      x: rk.x, z: rk.z, rotY: (i % 2 === 0 ? 0.12 : -0.14),
      triggerAhead: 20, foldBehind: 24, hz: 2.5, zeta: 0.46, keepOpen: rk.z < -70, tag: 'prop-rocks',
    });
  });

  // 【中景层】高密度手绘水彩十字插接雪松林（InstancedMesh 合批为 2 次 Draw Call，右侧前景树降高外移并早合页，彻底消除遮挡！）
  const pineTallList = [];
  const pineBushyList = [];
  let idx = 1;
  for (let z = 9; z >= -45; z -= 2.55) {
    const cx = pathCenterX(z);
    for (const side of [-1, 1]) {
      // 近林与中林双层错落排布
      for (const layer of [0, 1]) {
        const isRightNear = side > 0 && layer === 0;
        const offset = isRightNear
          ? (5.2 + rng(idx++) * 3.8)
          : (layer === 0 ? (3.8 + rng(idx++) * 3.8) : (8.4 + rng(idx++) * 7.2));
        const x = cx + side * offset;
        const tz = z + (rng(idx++) - 0.5) * 1.6;
        if (isBlockedByLandmark(x, tz)) continue;
        const h = isRightNear
          ? (2.4 + rng(idx++) * 1.25)
          : (layer === 0 ? (3.1 + rng(idx++) * 1.9) : (4.1 + rng(idx++) * 2.4));
        const item = {
          x, z: tz,
          rotY: (idx * 0.87) % Math.PI,
          scale: h,
          triggerAhead: 18.5,
          foldBehind: isRightNear ? 2.8 : (side > 0 ? 4.0 : 5.2),
          hz: 2.1 + rng(idx++) * 0.55,
          zeta: 0.46,
          pitchScale: 0.85 + rng(idx++) * 0.35,
          swayAmp: 0.015,
          swaySpeed: 1.4 + rng(idx++) * 0.6,
          tag: 'pine',
        };
        if (idx % 2 === 0) pineTallList.push(item);
        else pineBushyList.push(item);
      }
    }
  }

  // 对岸雪林手绘雪松群（并入同一对 InstancedMesh，烘托远景极光雪山且 0 新增 Draw Call）
  for (let i = 0; i < 18; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = ISLAND_X + side * (9.2 + rng(500 + i) * 14);
    const z = -93.5 - rng(600 + i) * 6.5;
    const item = {
      x, z,
      rotY: ((i + 20) * 0.87) % Math.PI,
      scale: 3.6 + rng(700 + i) * 2.5,
      triggerAhead: 28,
      foldBehind: 42,
      keepOpen: true,
      swayAmp: 0.01,
      swaySpeed: 1.3,
      tag: 'pine-far',
    };
    if (i % 2 === 0) pineTallList.push(item);
    else pineBushyList.push(item);
  }

  const pineTallMat = createPaperMat({
    map: loadCutoutTex('./assets/cutouts/pop-pine-tall.png'),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    normalScale: 0.34,
    emissive: 0x22262c,
    emissiveIntensity: 0.22,
  });
  const pineBushyMat = createPaperMat({
    map: loadCutoutTex('./assets/cutouts/pop-pine-bushy.png'),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    normalScale: 0.34,
    emissive: 0x22262c,
    emissiveIntensity: 0.22,
  });
  manager.addInstancedBatch(buildCrossPlaneGeo(0.5668, 1.0), pineTallMat, pineTallList, { castShadow: true, receiveShadow: true, tag: 'pine' });
  manager.addInstancedBatch(buildCrossPlaneGeo(0.7661, 1.0), pineBushyMat, pineBushyList, { castShadow: true, receiveShadow: true, tag: 'pine' });

  // 核心手绘水彩叙事地标（统一改为柔光晕贴花，0 刺眼点光源！）
  // 1) 雪谷营火与知更鸟指路木标（支持点击添火！）
  const camp = makeCutoutStandee('./assets/cutouts/pop-campfire-signpost.png', 4.7, 1.2957, {
    emissive: 0x2e2620, emissiveIntensity: 0.28,
  });
  const campHalo = makeSoftGlowHalo(2.3, 0xffaa4c, 0.56);
  campHalo.position.set(0.08, 1.05, 0.16);
  const campGround = makeGroundWarmDecal(4.4, 0xffae52, 0.24);
  camp.add(campHalo, campGround);
  let campBoostT = 0;
  const campEntry = manager.add(camp, {
    x: campX, z: campZ, rotY: -0.22,
    triggerAhead: 22, foldBehind: 18, hz: 2.45, zeta: 0.45, pitchScale: 1.05,
    onUpdate: (t, v) => {
      const o = Math.max(0, v);
      if (campBoostT > 0) campBoostT = Math.max(0, campBoostT - 0.016);
      const boost = 1.0 + (campBoostT / 2.0) * 0.85;
      const fl = (0.9 + Math.sin(t * 7.0) * 0.1) * boost;
      campHalo.material.opacity = Math.min(0.95, 0.56 * fl * o);
      campHalo.scale.setScalar(2.3 * (0.95 + boost * 0.14));
      campGround.material.opacity = Math.min(0.55, 0.24 * fl * o);
    },
    tag: 'campfire',
  });

  // 2) 复古花环路灯与冬日礼品推车（支持点击摇晃亮灯！）
  const cart = makeCutoutStandee('./assets/cutouts/pop-lantern-cart.png', 3.85, 0.9689, {
    emissive: 0x2c2722, emissiveIntensity: 0.28,
  });
  const cartHalo = makeSoftGlowHalo(1.6, 0xffd582, 0.54);
  cartHalo.position.set(-0.74, 3.15, 0.16);
  const cartGround = makeGroundWarmDecal(3.4, 0xffc86e, 0.2);
  cart.add(cartHalo, cartGround);
  let cartRingT = 0;
  const cartEntry = manager.add(cart, {
    x: cartX, z: cartZ, rotY: 0.2,
    triggerAhead: 22, foldBehind: 18, hz: 2.3, zeta: 0.46, pitchScale: 0.95,
    onUpdate: (t, v) => {
      const o = Math.max(0, v);
      if (cartRingT > 0) {
        cartRingT = Math.max(0, cartRingT - 0.016);
        cart.rotation.z = Math.sin(t * 14) * 0.09 * (cartRingT / 1.6);
      } else {
        cart.rotation.z = 0;
      }
      const boost = cartRingT > 0 ? 1.55 : 1.0;
      cartHalo.material.opacity = Math.min(0.95, (0.48 + Math.sin(t * 3.4) * 0.08) * boost * o);
      cartGround.material.opacity = Math.min(0.45, 0.2 * boost * o);
    },
    tag: 'lantern-cart',
  });

  // 3) 真实盒式折叠覆雪圣诞木屋（升级为可剖面掀开的 5 层纸艺微缩娃娃屋）
  const cabinCtrl = createInteractiveCutawayCabin(1.12, { lowSpec });
  const cabinEntry = manager.add(cabinCtrl.root, {
    x: cabinX, z: cabinZ, rotY: 0.42,
    triggerAhead: 22, foldBehind: 18, hz: 1.95, zeta: 0.48, pitchScale: 0.78,
    tag: 'box-cabin',
  });

  // 4) 树洞旁的铃铛驯鹿、雪兔与松鼠（支持点击弹簧雀跃！）
  const animals = makeCutoutStandee('./assets/cutouts/pop-forest-animals.png', 4.45, 1.2357, {
    emissive: 0x2c2a2e, emissiveIntensity: 0.28,
  });
  let animalsHopT = 0;
  const animalsEntry = manager.add(animals, {
    x: animX, z: animZ, rotY: -0.24,
    triggerAhead: 22, foldBehind: 18, hz: 2.5, zeta: 0.45, pitchScale: 1.12,
    swayAmp: 0.012, swaySpeed: 1.7,
    onUpdate: (t) => {
      if (animalsHopT > 0) {
        animalsHopT = Math.max(0, animalsHopT - 0.016);
        const p = animalsHopT / 1.6;
        animals.position.y = Math.abs(Math.sin(t * 13)) * 0.45 * p;
      } else {
        animals.position.y = 0;
      }
    },
    tag: 'forest-animals',
  });

  // 5) 实体折纸木桁架桥
  buildPaperTimberBridge(scene, manager);

  // 6) 河心八角纸艺木平台 + 手绘十字插接圣诞树 + 礼盒 + 守林小熊泰迪
  const teddy = buildChristmasIsland(scene, manager);

  // 7) 远景极光雪山 + 矮雪丘遮底 + 悬垂驯鹿雪橇 + 彩星烟花
  const skyFX = buildAuroraAndSleigh(scene, manager);

  // 8) 路线 1 支线：北岭星穹缆车与观星台线（木屋右侧折页岔路）
  const route1 = buildRoute1Ridge(scene, manager, pathCenterX);

  // 9) 路线 2 支线：冰窟隧道书与水晶八音盒秘境（桥头冰面活页）
  const route2 = buildRoute2IceCave(scene, manager, pathCenterX);

  // 10) 路线 3 支线：按需懒构建（首次进入时才生成纹理与网格，省去启动耗时与常驻显存）
  let _r3Inst = null;
  const ensureRoute3 = () => {
    if (!_r3Inst) _r3Inst = buildRoute3ElfVillage(scene, manager, pathCenterX);
    return _r3Inst;
  };
  const route3 = {
    get built() { return !!_r3Inst; },
    get root() { return ensureRoute3().root; },
    get villageOrigin() { return ensureRoute3().villageOrigin; },
    get interactiveMeshes() { return _r3Inst ? _r3Inst.interactiveMeshes : []; },
    pullConveyor: () => ensureRoute3().pullConveyor(),
    spinNutcracker: () => ensureRoute3().spinNutcracker(),
    toggleJackInBox: () => ensureRoute3().toggleJackInBox(),
    launchPaperPlane: () => ensureRoute3().launchPaperPlane(),
    feedReindeer: () => ensureRoute3().feedReindeer(),
    getState: () => _r3Inst ? _r3Inst.getState() : { conveyorActive: false, jackPopped: false, planeFlying: false, reindeerLit: false, counts: { conveyor: 0, nutcracker: 0, jack: 0, plane: 0, reindeer: 0 } },
    update: (dt, elapsed) => { if (_r3Inst) _r3Inst.update(dt, elapsed); },
  };

  // 11) 路线 4 支线：折纸小船冰河环岛漂流线（桥头码头登舟环绕圣诞岛）
  const route4 = buildRoute4BoatCruise(scene, manager, { islandX: ISLAND_X, islandZ: ISLAND_Z });

  // 12) 路线 5 支线：书页背面藏书票星图（按需懒构建 + 预收集印章缓冲队列）
  let _r5Inst = null;
  const _pendingStamps = new Set();
  const ensureRoute5 = () => {
    if (!_r5Inst) {
      _r5Inst = buildRoute5ExLibris(scene);
      for (const sid of _pendingStamps) _r5Inst.unlockStamp(sid);
    }
    return _r5Inst;
  };
  const route5 = {
    get built() { return !!_r5Inst; },
    get root() { return ensureRoute5().root; },
    get bookOrigin() { return ensureRoute5().bookOrigin; },
    get interactiveMeshes() { return _r5Inst ? _r5Inst.interactiveMeshes : []; },
    unlockStamp: (id) => {
      if (!_r5Inst) {
        const newly = !_pendingStamps.has(id);
        _pendingStamps.add(id);
        return { unlocked: true, newlyUnlocked: newly, stamp: { id, label: id, hint: '' }, count: _pendingStamps.size, total: 5, complete: _pendingStamps.size >= 5 };
      }
      return _r5Inst.unlockStamp(id);
    },
    unlockAllStamps: () => ensureRoute5().unlockAllStamps(),
    setSignerName: (name) => ensureRoute5().setSignerName(name),
    getSignerName: () => (_r5Inst ? _r5Inst.getSignerName() : '守灯人'),
    exportExLibrisPng: (opts) => ensureRoute5().exportExLibrisPng(opts),
    getState: () => _r5Inst ? _r5Inst.getState() : { collected: [..._pendingStamps], count: _pendingStamps.size, total: 5, finaleUnlocked: _pendingStamps.size >= 5, exportCount: 0 },
    update: (dt, elapsed) => { if (_r5Inst) _r5Inst.update(dt, elapsed); },
  };

  // 13) 为所有 5 条支线构建独立分岔道路踏步 & 3D 纸艺入口拱门（让小旅人沿专属岔路直抵每个阶段入口交互）
  const portalGroup = new THREE.Group();
  portalGroup.name = 'papercraft-stage-portals';
  manager.group.add(portalGroup);
  const portalInteractiveMeshes = [];
  const registerPortalHit = (obj, portalId) => {
    obj.traverse((c) => {
      if (c.isMesh) {
        c.userData = c.userData || {};
        c.userData.portalRoute = portalId;
        portalInteractiveMeshes.push(c);
      }
    });
  };
  const makePortalBoardTex = (title, sub, bgHex, borderHex, textHex) => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 192;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 172);
    ctx.fillStyle = textHex;
    ctx.font = 'bold 54px "Songti SC", "SimSun", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 78);
    ctx.font = '28px "Songti SC", "SimSun", serif';
    ctx.fillStyle = borderHex;
    ctx.fillText(sub, 256, 138);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const makeRoadPlanks = (x0, z0, x1, z1, y, count, colorHex, stripeHex = null) => {
    const g = new THREE.Group();
    const dx = x1 - x0, dz = z1 - z0;
    const ang = Math.atan2(dx, dz);
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const mat = createPaperMat({ color: (stripeHex && i % 2 === 1) ? stripeHex : colorHex });
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.10, 0.68), mat);
      plank.position.set(x0 + dx * u, y, z0 + dz * u);
      plank.rotation.y = ang;
      plank.receiveShadow = true;
      g.add(plank);
    }
    return g;
  };

  // A) 支线 1 东向覆雪木阶踏步（主路 -> 缆车站）
  portalGroup.add(makeRoadPlanks(pathCenterX(-24.8) + 1.8, -24.7, 9.2, -24.2, 0.05, 6, 0xc9a377, 0xf2ebe0));
  // B) 支线 2 西向冰蓝晶石步阶（桥南主路 -> 冰面活页）
  portalGroup.add(makeRoadPlanks(pathCenterX(-44.4) - 1.4, -44.4, pathCenterX(-45.2) - 3.6, -45.1, 0.05, 4, 0x9ed2f2, 0xeaf6ff));
  // C) 支线 4 东向河岸跳板（桥头东侧 -> 折纸小船码头）
  portalGroup.add(makeRoadPlanks(pathCenterX(-45.6) + 1.4, -45.8, ISLAND_X + 4.4, -47.9, 0.06, 5, 0x9d734b, 0xb88b5f));

  // D) 支线 3 · 河心岛东侧「糖果岔路桥 + 红白拐杖糖入口拱门」
  const r3PortalPos = new THREE.Vector3(ISLAND_X + 8.6, ISLAND_DECK_Y, ISLAND_Z - 0.8);
  portalGroup.add(makeRoadPlanks(ISLAND_X + 5.0, ISLAND_Z - 0.4, r3PortalPos.x - 0.6, r3PortalPos.z, ISLAND_DECK_Y - 0.02, 5, 0xd84646, 0xfdf8ee));
  const r3Gate = new THREE.Group();
  r3Gate.position.copy(r3PortalPos);
  r3Gate.rotation.y = -Math.PI * 0.42;
  const candyRed = createPaperMat({ color: 0xd13c3c, emissive: 0x3b1212, emissiveIntensity: 0.22 });
  const candyWhite = createPaperMat({ color: 0xfbf7ee });
  for (const side of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.75, 10), side < 0 ? candyRed : candyWhite);
    col.position.set(side * 1.12, 1.38, 0);
    col.castShadow = true;
    r3Gate.add(col);
  }
  const r3Arch = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.16, 8, 18, Math.PI), candyRed);
  r3Arch.position.set(0, 2.7, 0);
  r3Gate.add(r3Arch);
  const r3Sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.82, 0.09),
    createPaperMat({ map: makePortalBoardTex('🎁 精灵工坊', '点击 / 按 E 过糖果桥 ↗', '#fff6e6', '#c83b3b', '#4d1f18'), emissive: 0x2e1a12, emissiveIntensity: 0.25 }),
  );
  r3Sign.position.set(0, 2.85, 0.14);
  r3Gate.add(r3Sign);
  const r3Halo = makeSoftGlowHalo(2.4, 0xffcc70, 0.52);
  r3Halo.position.set(0, 2.3, 0.25);
  r3Gate.add(r3Halo);
  registerPortalHit(r3Gate, 'route3');
  portalGroup.add(r3Gate);

  // E) 支线 5 · 河心岛西侧「烫金星轨栈道 + 午夜蓝藏书票星门」
  const r5PortalPos = new THREE.Vector3(ISLAND_X - 8.6, ISLAND_DECK_Y, ISLAND_Z - 0.8);
  portalGroup.add(makeRoadPlanks(ISLAND_X - 5.0, ISLAND_Z - 0.4, r5PortalPos.x + 0.6, r5PortalPos.z, ISLAND_DECK_Y - 0.02, 5, 0x253963, 0xd9b15f));
  const r5Gate = new THREE.Group();
  r5Gate.position.copy(r5PortalPos);
  r5Gate.rotation.y = Math.PI * 0.42;
  const starBlue = createPaperMat({ color: 0x1e2f56, emissive: 0x101d3b, emissiveIntensity: 0.32 });
  const foilGold = createPaperMat({ color: 0xe6be63, emissive: 0x6b4d12, emissiveIntensity: 0.35 });
  for (const side of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.75, 0.26), starBlue);
    col.position.set(side * 1.15, 1.38, 0);
    col.castShadow = true;
    r5Gate.add(col);
  }
  const r5Beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.32), foilGold);
  r5Beam.position.set(0, 2.78, 0);
  r5Gate.add(r5Beam);
  const r5Star = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), foilGold);
  r5Star.position.set(0, 3.32, 0);
  r5Gate.add(r5Star);
  const r5Sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.42, 0.82, 0.09),
    createPaperMat({ map: makePortalBoardTex('✨ 藏书票星图', '点击 / 按 E 翻至书背 ↙', '#182647', '#e8c166', '#fff2c8'), emissive: 0x1a2645, emissiveIntensity: 0.32 }),
  );
  r5Sign.position.set(0, 2.38, 0.14);
  r5Gate.add(r5Sign);
  const r5Halo = makeSoftGlowHalo(2.5, 0xf6d57a, 0.54);
  r5Halo.position.set(0, 2.4, 0.25);
  r5Gate.add(r5Halo);
  registerPortalHit(r5Gate, 'route5');
  portalGroup.add(r5Gate);

  const stagePortals = {
    group: portalGroup,
    interactiveMeshes: portalInteractiveMeshes,
    starMesh: r5Star,
    entries: [
      { id: 'route1', pos: new THREE.Vector3(9.6, 0, -24.2), radius: 5.6, label: '🚡 按 E 或点击 · 乘红金缆车登北岭星穹观星台' },
      { id: 'route2', pos: route2.flapPos.clone(), radius: 5.6, label: '🧊 按 E 或点击 · 掀开冰面活页进入冰窟隧道书' },
      { id: 'route4', pos: route4.pierPos.clone(), radius: 5.8, label: '⛵ 按 E 或点击 · 登折纸帆船开启冰河环岛漂流' },
      { id: 'route3', pos: r3PortalPos.clone(), radius: 5.6, label: '🎁 按 E 或点击 · 跨过糖果拱门进入圣诞精灵工坊' },
      { id: 'route5', pos: r5PortalPos.clone(), radius: 5.6, label: '✨ 按 E 或点击 · 穿过星门翻至书背烫金藏书票星图' },
    ],
  };

  return {
    teddy,
    skyFX,
    route1,
    route2,
    route3,
    route4,
    route5,
    stagePortals,
    exteriorProps: {
      campfire: { obj: camp, entry: campEntry, pos: new THREE.Vector3(campX, 0, campZ), trigger: () => { campBoostT = 2.0; } },
      lanternCart: { obj: cart, entry: cartEntry, pos: new THREE.Vector3(cartX, 0, cartZ), trigger: () => { cartRingT = 1.6; } },
      forestAnimals: { obj: animals, entry: animalsEntry, pos: new THREE.Vector3(animX, 0, animZ), trigger: () => { animalsHopT = 1.6; } },
    },
    cabin: {
      ctrl: cabinCtrl,
      entry: cabinEntry,
      pos: new THREE.Vector3(cabinX, 0, cabinZ),
      rotY: 0.42,
    },
  };
}
