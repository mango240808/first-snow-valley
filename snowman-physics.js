import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/**
 * 河心岛 8 部件真实物理推倒雪人系统（cannon-es 刚体 + 撞击碎雪摊一地 + 一键螺旋复原）
 * - 直接复用 Blender 5.3.0 导出的 8 独立子网格 `island_snowman.glb`
 *   (Snowman_Base / Torso / Head / Nose / Hat / Scarf / ArmL / ArmR)
 * - 无损兼容 `glb <-> procedural` 双容器热切换与 `file://` 单文件零 CORS 运行
 * - 平时物理世界完全休眠零开销，推倒瞬间激活真实刚体碰撞，静止 4s 后自动休眠
 */

const PART_SPECS = [
  { name: 'Snowman_Base',  mass: 18.0, radius: 0.45, shape: 'sphere', isSnowball: true,  splatR: 1.15, splatH: 0.16, pushMul: 0.58 },
  { name: 'Snowman_Torso', mass: 11.0, radius: 0.34, shape: 'sphere', isSnowball: true,  splatR: 0.94, splatH: 0.13, pushMul: 0.92 },
  { name: 'Snowman_Head',  mass: 5.5,  radius: 0.23, shape: 'sphere', isSnowball: true,  splatR: 0.72, splatH: 0.10, pushMul: 1.24 },
  { name: 'Snowman_Hat',   mass: 0.8,  radius: 0.19, shape: 'box',    half: [0.24, 0.16, 0.24], isSnowball: false, pushMul: 1.48 },
  { name: 'Snowman_Scarf', mass: 0.7,  radius: 0.22, shape: 'box',    half: [0.24, 0.18, 0.22], isSnowball: false, pushMul: 1.05 },
  { name: 'Snowman_Nose',  mass: 0.35, radius: 0.06, shape: 'box',    half: [0.05, 0.05, 0.11], isSnowball: false, pushMul: 1.38 },
  { name: 'Snowman_ArmL',  mass: 0.65, radius: 0.12, shape: 'box',    half: [0.28, 0.10, 0.06], isSnowball: false, pushMul: 1.18 },
  { name: 'Snowman_ArmR',  mass: 0.65, radius: 0.12, shape: 'box',    half: [0.28, 0.10, 0.06], isSnowball: false, pushMul: 1.18 },
];

/** 轻量 WebAudio 合成雪球闷响/碎雪摊开与复原清脆铃音 */
function playSnowmanAudio(kind = 'thud', strength = 1.0) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__snowmanAudioCtx) window.__snowmanAudioCtx = new AC();
    const ctx = window.__snowmanAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    if (kind === 'thud' || kind === 'splat') {
      // 低频蓬松闷响 + 短促白噪声压雪“噗嗤”
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'splat' ? 112 : 148, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.19);
      const amp = Math.min(0.18, 0.09 * strength);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);

      // 碎雪砂砾噪声
      const len = Math.floor(ctx.sampleRate * 0.24);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.34));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'splat' ? 920 : 1450;
      bp.Q.value = 0.85;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(Math.min(0.14, 0.075 * strength), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
    } else if (kind === 'rebuild') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.075);
        g.gain.setValueAtTime(0.001, now + idx * 0.075);
        g.gain.linearRampToValueAtTime(0.065, now + idx * 0.075 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.075 + 0.26);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.075);
        osc.stop(now + idx * 0.075 + 0.28);
      });
    }
  } catch (_) {}
}

/** 构造不规则有机厚积雪滩几何（带柔和边缘起伏，模拟雪球拍碎摊平木甲板） */
function createSnowSplatGeometry(seed = 1) {
  const geo = new THREE.CylinderGeometry(1.0, 1.08, 1.0, 24, 5, false);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    // 多叶瓣不规则飞溅轮廓
    const lobe = 1.0
      + 0.22 * Math.sin(a * 3.0 + seed * 1.7)
      + 0.14 * Math.cos(a * 5.0 - seed * 2.3)
      + 0.08 * Math.sin(a * 7.0 + seed * 4.1);
    const radialNorm = Math.min(1.0, r);
    // 中心丰厚、外缘平缓摊薄贴平甲板
    const dome = Math.pow(Math.max(0.0, 1.0 - radialNorm * radialNorm * 0.86), 1.35);
    const lump = 1.0 + 0.18 * Math.sin(x * 5.2 + seed) * Math.cos(z * 4.8 - seed * 1.3);
    x *= lobe;
    z *= lobe;
    y = y * (0.08 + 0.92 * dome) * lump;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 构造 8 部件程序化雪人兜底（用于 procedural A/B 切换或 GLB 缺失回退） */
function buildProceduralSnowmanParts(csm) {
  const snowMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf2fa,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0xd8eaff),
  });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.88, metalness: 0.05 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0x9e1b20, roughness: 0.78 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe26218, roughness: 0.58 });
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x4c3624, roughness: 0.86 });
  if (csm) {
    for (const m of [snowMat, coalMat, redMat, orangeMat, oakMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }

  const mkPart = (name, loc, buildFn) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(loc[0], loc[1], loc[2]);
    buildFn(g);
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = (name === 'Snowman_Base' || name === 'Snowman_Torso' || name === 'Snowman_Head');
        o.receiveShadow = true;
      }
    });
    return g;
  };

  const map = new Map();
  map.set('Snowman_Base', mkPart('Snowman_Base', [0, 0.44, 0], (g) => {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), snowMat));
    for (const by of [0.10, -0.08]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), coalMat);
      b.position.set(0, by, 0.43);
      g.add(b);
    }
  }));
  map.set('Snowman_Torso', mkPart('Snowman_Torso', [0, 1.04, 0], (g) => {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), snowMat));
    for (const by of [0.09, -0.09]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), coalMat);
      b.position.set(0, by, 0.32);
      g.add(b);
    }
  }));
  map.set('Snowman_Head', mkPart('Snowman_Head', [0, 1.50, 0], (g) => {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), snowMat));
    const btnMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.48 });
    // 两颗深棕纽扣眼（右眼微斜松动 + 垂落黑棉线，呼应剧情）
    const eyeL = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.010, 14), btnMat);
    eyeL.rotation.x = Math.PI / 2;
    eyeL.position.set(-0.082, 0.05, 0.215);
    const eyeR = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.010, 14), btnMat);
    eyeR.rotation.set(Math.PI / 2 + 0.30, 0.22, 0.28);
    eyeR.position.set(0.084, 0.044, 0.228);
    const looseThread = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, 0.055, 6), coalMat);
    looseThread.position.set(0.088, 0.015, 0.232);
    looseThread.rotation.z = 0.20;
    g.add(eyeL, eyeR, looseThread);
  }));
  map.set('Snowman_Nose', mkPart('Snowman_Nose', [0.02, 1.50, 0.30], (g) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.22, 10), orangeMat);
    c.rotation.x = Math.PI / 2;
    g.add(c);
  }));
  map.set('Snowman_Hat', mkPart('Snowman_Hat', [-0.02, 1.82, 0], (g) => {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.035, 18), coalMat);
    brim.position.y = -0.14;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.28, 18), coalMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.18, 0.065, 18), redMat);
    band.position.y = -0.08;
    g.add(brim, crown, band);
  }));
  map.set('Snowman_Scarf', mkPart('Snowman_Scarf', [0, 1.31, 0], (g) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.058, 10, 18), redMat);
    ring.rotation.x = Math.PI / 2;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.045), redMat);
    tail.position.set(-0.15, -0.22, 0.22);
    tail.rotation.z = -0.12;
    g.add(ring, tail);
  }));
  map.set('Snowman_ArmL', mkPart('Snowman_ArmL', [-0.56, 1.24, 0], (g) => {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.62, 7), oakMat);
    a.rotation.z = 1.15;
    g.add(a);
  }));
  map.set('Snowman_ArmR', mkPart('Snowman_ArmR', [0.56, 1.24, 0], (g) => {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.62, 7), oakMat);
    a.rotation.z = -1.15;
    g.add(a);
  }));
  return map;
}

export function createInteractiveSnowman({
  scene,
  position,
  yaw = 0,
  deckY,
  islandCenter,
  deckR = 8.4,
  planterR = 2.35,
  entryAngle = Math.PI,
  heroAssets = null,
  csm = null,
  onToast = null,
}) {
  const root = new THREE.Group();
  root.name = 'interactive-physics-snowman';
  scene.add(root);

  // ── 1. 准备 8 个独立部件的双容器（GLB + Procedural）并记录初始站立局部变换 ──
  const glbSlot = heroAssets?.getSlot?.('island_snowman') || null;
  const hasGlb = !!(glbSlot && glbSlot.loaded && glbSlot.root);
  const procMap = buildProceduralSnowmanParts(csm);

  const standMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(position.x, deckY, position.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    new THREE.Vector3(1, 1, 1),
  );
  const standQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

  // 底座贴地积雪围裙（雪人站立时微显，推倒后与新生成的大面积雪滩融为一体）
  const snowSplatMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef5fc,
    roughness: 0.80,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xd6ebff),
  });
  if (csm) {
    try { csm.setupMaterial(snowSplatMat); } catch (_) {}
  }

  const baseApron = new THREE.Mesh(createSnowSplatGeometry(1.1), snowSplatMat);
  baseApron.scale.set(0.76, 0.09, 0.76);
  baseApron.position.set(position.x, deckY + 0.002, position.z);
  baseApron.receiveShadow = true;
  root.add(baseApron);

  // Round 20 P1: 雪人脚底柔和径向接触阴影贴花（替代细碎配件 15 路冗余 CSM 阴影，接地更自然）
  {
    const csCanvas = document.createElement('canvas');
    csCanvas.width = csCanvas.height = 64;
    const csCtx = csCanvas.getContext('2d');
    const cg = csCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
    cg.addColorStop(0.0, 'rgba(10, 18, 34, 0.56)');
    cg.addColorStop(0.58, 'rgba(12, 22, 40, 0.28)');
    cg.addColorStop(1.0, 'rgba(12, 22, 40, 0.0)');
    csCtx.fillStyle = cg;
    csCtx.fillRect(0, 0, 64, 64);
    const csTex = new THREE.CanvasTexture(csCanvas);
    const csMat = new THREE.MeshBasicMaterial({
      map: csTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 1.58).rotateX(-Math.PI / 2), csMat);
    contactShadow.name = 'snowman-contact-shadow';
    contactShadow.position.set(position.x, deckY + 0.005, position.z);
    contactShadow.renderOrder = 1;
    root.add(contactShadow);
  }

  // 撞击生成的“雪摊一地”雪滩池（最多 10 处主/次级碎雪滩，模拟雪球炸碎满地散雪）
  const splatPool = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(createSnowSplatGeometry(2.3 + i * 1.9), snowSplatMat);
    m.visible = false;
    m.receiveShadow = true;
    m.castShadow = false;
    root.add(m);
    splatPool.push({
      mesh: m,
      active: false,
      grow: 0,
      targetR: 1.0,
      targetH: 0.14,
      x: position.x,
      z: position.z,
      yaw: i * 1.1,
    });
  }

  // ── 2. 180 颗带重力碎雪块 + 72 团柔和粉雪烟雾爆散系统（推倒与落地瞬间呈现真实打散飞雪感）──
  const CHUNK_COUNT = 180;
  const chunkGeo = new THREE.DodecahedronGeometry(0.056, 0);
  const chunkInst = new THREE.InstancedMesh(chunkGeo, snowSplatMat, CHUNK_COUNT);
  chunkInst.castShadow = false;
  chunkInst.receiveShadow = true;
  chunkInst.visible = false;
  chunkInst.frustumCulled = false;
  root.add(chunkInst);

  // 柔和粉雪烟雾气团贴图 & 粒子系统
  const puffCanvas = document.createElement('canvas');
  puffCanvas.width = puffCanvas.height = 64;
  const pctx = puffCanvas.getContext('2d');
  const pg = pctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  pg.addColorStop(0.0, 'rgba(248, 252, 255, 0.92)');
  pg.addColorStop(0.45, 'rgba(225, 238, 252, 0.52)');
  pg.addColorStop(1.0, 'rgba(210, 228, 248, 0.0)');
  pctx.fillStyle = pg;
  pctx.fillRect(0, 0, 64, 64);
  const puffTex = new THREE.CanvasTexture(puffCanvas);
  puffTex.colorSpace = THREE.SRGBColorSpace;

  const PUFF_COUNT = 72;
  const puffPositions = new Float32Array(PUFF_COUNT * 3);
  const puffGeo = new THREE.BufferGeometry();
  puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPositions, 3));
  const puffMat = new THREE.PointsMaterial({
    map: puffTex,
    color: 0xf4f9ff,
    size: 0.72,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const puffPoints = new THREE.Points(puffGeo, puffMat);
  puffPoints.visible = false;
  puffPoints.frustumCulled = false;
  root.add(puffPoints);
  const puffs = Array.from({ length: PUFF_COUNT }, () => ({
    active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1.5,
  }));
  let puffCursor = 0;

  function spawnSnowPuffs(wx, wy, wz, count = 24, dirVec = null, speed = 2.6) {
    for (let k = 0; k < count; k++) {
      const pf = puffs[puffCursor];
      puffCursor = (puffCursor + 1) % PUFF_COUNT;
      const a = Math.random() * Math.PI * 2;
      const r = 0.08 + Math.random() * 0.34;
      pf.active = true;
      pf.life = 0;
      pf.maxLife = 0.95 + Math.random() * 0.95;
      pf.x = wx + Math.cos(a) * r;
      pf.y = Math.max(deckY + 0.14, wy + (Math.random() - 0.35) * 0.45);
      pf.z = wz + Math.sin(a) * r;
      const biasX = dirVec ? dirVec.x * speed * 0.65 : 0;
      const biasZ = dirVec ? dirVec.z * speed * 0.65 : 0;
      pf.vx = Math.cos(a) * (0.45 + Math.random() * speed) + biasX;
      pf.vy = 0.55 + Math.random() * 2.1;
      pf.vz = Math.sin(a) * (0.45 + Math.random() * speed) + biasZ;
    }
    puffPoints.visible = true;
  }

  const chunks = [];
  for (let i = 0; i < CHUNK_COUNT; i++) {
    chunks.push({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      vrx: 0, vry: 0, vrz: 0,
      scale: 1.0,
      age: 0,
      settled: false,
    });
  }
  const _cm4 = new THREE.Matrix4();
  const _cq = new THREE.Quaternion();
  const _ce = new THREE.Euler();
  const _cp = new THREE.Vector3();
  const _cs = new THREE.Vector3();

  function spawnSnowChunks(wx, wy, wz, count = 28, burstSpeed = 3.2) {
    let spawned = 0;
    for (let i = 0; i < CHUNK_COUNT && spawned < count; i++) {
      const ch = chunks[i];
      if (ch.active && !ch.settled) continue;
      ch.active = true;
      ch.settled = false;
      ch.age = 0;
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.95) * burstSpeed;
      ch.x = wx + (Math.random() - 0.5) * 0.35;
      ch.y = Math.max(deckY + 0.08, wy + (Math.random() - 0.3) * 0.25);
      ch.z = wz + (Math.random() - 0.5) * 0.35;
      ch.vx = Math.cos(a) * spd;
      ch.vy = 1.4 + Math.random() * 3.1;
      ch.vz = Math.sin(a) * spd;
      ch.rx = Math.random() * 6.28;
      ch.ry = Math.random() * 6.28;
      ch.rz = Math.random() * 6.28;
      ch.vrx = (Math.random() - 0.5) * 9;
      ch.vry = (Math.random() - 0.5) * 9;
      ch.vrz = (Math.random() - 0.5) * 9;
      ch.scale = 0.55 + Math.random() * 1.15;
      spawned++;
    }
    chunkInst.visible = true;
  }

  function spawnSplat(wx, wz, targetR, targetH) {
    const slot = splatPool.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.grow = 0.08;
    slot.targetR = targetR;
    slot.targetH = targetH;
    slot.x = wx;
    slot.z = wz;
    slot.yaw = Math.random() * Math.PI * 2;
    slot.mesh.position.set(wx, deckY + 0.004, wz);
    slot.mesh.rotation.y = slot.yaw;
    slot.mesh.scale.set(targetR * 0.15, targetH * 0.15, targetR * 0.15);
    slot.mesh.visible = true;
  }

  // ── 3. 初始化 cannon-es 物理世界 + 河心八角甲板/护栏/树池静态碰撞体 ──
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -13.2, 0),
    allowSleep: true,
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 8;

  const snowPhysMat = new CANNON.Material('snow');
  const woodPhysMat = new CANNON.Material('deckWood');
  world.addContactMaterial(new CANNON.ContactMaterial(snowPhysMat, woodPhysMat, {
    friction: 0.58,
    restitution: 0.22,
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(snowPhysMat, snowPhysMat, {
    friction: 0.45,
    restitution: 0.16,
  }));

  // 静态甲板平面（y = deckY）
  const deckBody = new CANNON.Body({ mass: 0, material: woodPhysMat });
  deckBody.addShape(new CANNON.Plane());
  deckBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  deckBody.position.set(0, deckY, 0);
  world.addBody(deckBody);

  // 中央条石树池静态圆柱
  if (islandCenter) {
    const planterBody = new CANNON.Body({ mass: 0, material: woodPhysMat });
    planterBody.addShape(new CANNON.Cylinder(planterR + 0.24, planterR + 0.24, 1.4, 12));
    planterBody.position.set(islandCenter.x, deckY + 0.7, islandCenter.z);
    world.addBody(planterBody);

    // 外圈 7 面八角护栏墙，防止散落雪球飞出河心平台
    const apothem = deckR * Math.cos(Math.PI / 8);
    const edgeLen = 2 * deckR * Math.sin(Math.PI / 8);
    for (let k = 1; k < 8; k++) {
      const midA = entryAngle + k * (Math.PI / 4);
      const wx = islandCenter.x + Math.cos(midA) * (apothem - 0.15);
      const wz = islandCenter.z + Math.sin(midA) * (apothem - 0.15);
      const wall = new CANNON.Body({ mass: 0, material: woodPhysMat });
      wall.addShape(new CANNON.Box(new CANNON.Vec3(0.22, 0.9, edgeLen * 0.52)));
      wall.position.set(wx, deckY + 0.75, wz);
      wall.quaternion.setFromEuler(0, -midA, 0);
      world.addBody(wall);
    }
  }

  // ── 4. 绑定 8 个独立刚体部件与视觉双容器 ──
  const glbRootGroup = new THREE.Group();
  glbRootGroup.name = 'snowman-glb-parts';
  const procRootGroup = new THREE.Group();
  procRootGroup.name = 'snowman-proc-parts';
  root.add(glbRootGroup, procRootGroup);

  const parts = [];
  const hitTargets = [];

  for (const spec of PART_SPECS) {
    const glbNode = hasGlb ? glbSlot.root.getObjectByName(spec.name) : null;
    const procNode = procMap.get(spec.name);

    // 读取局部原始质心位置（保留 Blender 导出时的质心坐标）
    const restLocalPos = new THREE.Vector3();
    const restLocalQuat = new THREE.Quaternion();
    if (glbNode) {
      glbNode.updateMatrixWorld(true);
      restLocalPos.copy(glbNode.position);
      restLocalQuat.copy(glbNode.quaternion);
    } else if (procNode) {
      restLocalPos.copy(procNode.position);
      restLocalQuat.copy(procNode.quaternion);
    }

    // 转换到世界坐标
    const restWorldPos = restLocalPos.clone().applyMatrix4(standMatrix);
    const restWorldQuat = standQuat.clone().multiply(restLocalQuat);

    // 创建独立可视化包装容器（GLB 部件与程序化部件同步跟随刚体位姿）
    const wrapperGlb = new THREE.Group();
    wrapperGlb.name = `${spec.name}_glb_wrap`;
    wrapperGlb.position.copy(restWorldPos);
    wrapperGlb.quaternion.copy(restWorldQuat);
    if (glbNode) {
      const cloned = glbNode.clone(true);
      cloned.userData = cloned.userData || {};
      cloned.userData._snowmanLodMesh = true;
      cloned.position.set(0, 0, 0);
      cloned.quaternion.identity();
      cloned.scale.set(1, 1, 1);
      const isCoreBody = spec.name === 'Snowman_Base' || spec.name === 'Snowman_Torso' || spec.name === 'Snowman_Head';
      cloned.traverse((o) => { if (o.isMesh) o.castShadow = isCoreBody; });
      wrapperGlb.add(cloned);
      hitTargets.push(wrapperGlb);
    }
    glbRootGroup.add(wrapperGlb);

    const wrapperProc = new THREE.Group();
    wrapperProc.name = `${spec.name}_proc_wrap`;
    wrapperProc.position.copy(restWorldPos);
    wrapperProc.quaternion.copy(restWorldQuat);
    if (procNode) {
      procNode.position.set(0, 0, 0);
      procNode.quaternion.identity();
      wrapperProc.add(procNode);
      hitTargets.push(wrapperProc);
    }
    procRootGroup.add(wrapperProc);

    // cannon-es 刚体
    const shape = spec.shape === 'sphere'
      ? new CANNON.Sphere(spec.radius)
      : new CANNON.Box(new CANNON.Vec3(spec.half[0], spec.half[1], spec.half[2]));
    const body = new CANNON.Body({
      mass: spec.mass,
      material: snowPhysMat,
      shape,
      linearDamping: 0.24,
      angularDamping: 0.32,
      sleepSpeedLimit: 0.18,
      sleepTimeLimit: 1.4,
    });
    body.position.set(restWorldPos.x, restWorldPos.y, restWorldPos.z);
    body.quaternion.set(restWorldQuat.x, restWorldQuat.y, restWorldQuat.z, restWorldQuat.w);
    body.sleep();
    world.addBody(body);

    const pObj = {
      spec,
      body,
      wrapperGlb,
      wrapperProc,
      restWorldPos,
      restWorldQuat,
      splatted: false,
      squash: 0,
      rebuildStartPos: new THREE.Vector3(),
      rebuildStartQuat: new THREE.Quaternion(),
    };

    // 监听雪球落地撞击事件 → 触发“雪摊一地”雪滩与碎雪飞溅！
    if (spec.isSnowball) {
      body.addEventListener('collide', (ev) => {
        if (state !== 'collapsed' || pObj.splatted) return;
        if (ev.body !== deckBody) return;
        const impactVel = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        if (impactVel > 1.35 || collapseElapsed > 0.42) {
          triggerPartSplat(pObj, impactVel);
        }
      });
    }

    parts.push(pObj);
  }

  // 注册进 heroAssets 双容器系统（attachRoot: false，支持后台流式到达后热挂载 8 部件精模）
  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('island_snowman', {
      proceduralGroup: procRootGroup,
      glbGroup: glbRootGroup,
      attachRoot: false,
      onLoaded: (glbRoot) => {
        if (!glbRoot) return;
        const oid = OUTFITS[outfitIndex]?.id || 'classic';
        for (const pObj of parts) {
          const glbNode = glbRoot.getObjectByName(pObj.spec.name);
          if (!glbNode) continue;
          // 支持双档 LOD 热切换：清除旧 LOD 节点后挂载新 LOD（保留 wrapperGlb 上 DIY 换装子节点）
          for (let i = pObj.wrapperGlb.children.length - 1; i >= 0; i--) {
            if (pObj.wrapperGlb.children[i].userData?._snowmanLodMesh || pObj.wrapperGlb.children[i].name === pObj.spec.name) {
              pObj.wrapperGlb.remove(pObj.wrapperGlb.children[i]);
            }
          }
          const cloned = glbNode.clone(true);
          cloned.userData = cloned.userData || {};
          cloned.userData._snowmanLodMesh = true;
          cloned.position.set(0, 0, 0);
          cloned.quaternion.identity();
          cloned.scale.set(1, 1, 1);
          if (pObj.spec.name === 'Snowman_Hat' || pObj.spec.name === 'Snowman_Scarf') {
            cloned.visible = (oid === 'classic');
          }
          const isCoreBody = pObj.spec.name === 'Snowman_Base' || pObj.spec.name === 'Snowman_Torso' || pObj.spec.name === 'Snowman_Head';
          cloned.traverse((o) => { if (o.isMesh) o.castShadow = isCoreBody; });
          pObj.wrapperGlb.add(cloned);
          pObj.origGlbChildren = [cloned];
          if (!hitTargets.includes(pObj.wrapperGlb)) hitTargets.push(pObj.wrapperGlb);
        }
      },
    });
  } else {
    glbRootGroup.visible = hasGlb;
    procRootGroup.visible = !hasGlb;
  }

  // ── 5. 状态机：standing / collapsed / rebuilding ──
  let state = 'standing'; // 'standing' | 'collapsed' | 'rebuilding'
  let collapseElapsed = 0;
  let rebuildT = 0;
  let knockCount = 0;
  let splatCount = 0;
  let lastImpactSoundAt = 0;
  let nearSnowman = false;

  // ── 堆雪人 4 套实体 3D DIY 换装造型（同时兼容 GLB 与程序化模式，物理撞飞时配饰同步飞散！）──
  const OUTFITS = [
    { id: 'classic', label: '🎩 复古绅士礼帽 + 绯红针织围巾', armLift: 0.0 },
    { id: 'santa',   label: '🎅 圣诞红绒垂尾帽 + 圣诞格纹围巾', armLift: 0.24 },
    { id: 'teddy',   label: '🧸 泰迪同款暖棕贝雷帽 + 琥珀格纹围巾 + 提灯举手', armLift: 0.72 },
    { id: 'aurora',  label: '❄️ 极光冰晶雪花皇冠 + 冰蓝微光围巾 + 双臂欢呼', armLift: 0.96 },
  ];
  let outfitIndex = 0;

  // 为雪人帽子 / 围巾 / 手臂挂载实体 3D 换装部件（每套均有完全不同的 3D 廓形与颜色，清晰可见！）
  const diyHatMats = {
    santaRed: new THREE.MeshStandardMaterial({ color: 0xcc1824, roughness: 0.72 }),
    santaFur: new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.92 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe6b442, roughness: 0.24, metalness: 0.90 }),
    green: new THREE.MeshStandardMaterial({ color: 0x1b6634, roughness: 0.76 }),
    teddyBrown: new THREE.MeshStandardMaterial({ color: 0x7c4824, roughness: 0.84 }),
    teddyAmber: new THREE.MeshStandardMaterial({ color: 0xdfa23c, roughness: 0.78 }),
    iceCrown: new THREE.MeshStandardMaterial({ color: 0x8ad8ff, emissive: 0x3ba8ff, emissiveIntensity: 1.6, roughness: 0.18, metalness: 0.35 }),
    iceScarf: new THREE.MeshStandardMaterial({ color: 0x5ab8f5, emissive: 0x1c68b8, emissiveIntensity: 0.45, roughness: 0.74 }),
    lanternGlow: new THREE.MeshStandardMaterial({ color: 0xffe8a4, emissive: 0xffa634, emissiveIntensity: 2.8, roughness: 0.25 }),
  };
  if (csm) {
    for (const m of [diyHatMats.santaRed, diyHatMats.santaFur, diyHatMats.gold, diyHatMats.green, diyHatMats.teddyBrown, diyHatMats.teddyAmber]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }

  function buildDiyHatVariants() {
    const out = {};
    // 1) 圣诞老人垂尾红绒帽 + 雪白绒球帽沿
    const santa = new THREE.Group();
    santa.name = 'diy-hat-santa';
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.056, 10, 20), diyHatMats.santaFur);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = -0.11;
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.34, 16), diyHatMats.santaRed);
    cone1.position.set(0.02, 0.04, -0.01);
    cone1.rotation.z = -0.22;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.24, 12), diyHatMats.santaRed);
    tail.position.set(0.16, 0.13, -0.02);
    tail.rotation.z = -1.22;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), diyHatMats.santaFur);
    pom.position.set(0.26, 0.08, -0.02);
    santa.add(brim, cone1, tail, pom);
    santa.visible = false;
    out.santa = santa;

    // 2) 泰迪熊同款复古暖棕贝雷帽 + 金色小绒球 + 小熊圆耳徽章
    const teddy = new THREE.Group();
    teddy.name = 'diy-hat-teddy';
    const beretBand = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.06, 18), diyHatMats.teddyAmber);
    beretBand.position.y = -0.10;
    const beretTop = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), diyHatMats.teddyBrown);
    beretTop.scale.set(1.12, 0.56, 1.08);
    beretTop.position.set(-0.02, -0.01, 0);
    beretTop.rotation.z = 0.16;
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), diyHatMats.teddyBrown);
    earL.position.set(-0.18, 0.11, 0.02);
    const earR = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), diyHatMats.teddyBrown);
    earR.position.set(0.16, 0.13, 0.02);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), diyHatMats.gold);
    pin.position.set(0, 0.13, 0);
    teddy.add(beretBand, beretTop, earL, earR, pin);
    teddy.visible = false;
    out.teddy = teddy;

    // 3) 极光冰雪王子六芒冰晶皇冠
    const aurora = new THREE.Group();
    aurora.name = 'diy-hat-aurora';
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.026, 8, 20), diyHatMats.gold);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.10;
    aurora.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.038, i % 2 === 0 ? 0.24 : 0.16, 5), diyHatMats.iceCrown);
      spike.position.set(Math.cos(a) * 0.19, -0.01 + (i % 2 === 0 ? 0.04 : 0), Math.sin(a) * 0.19);
      aurora.add(spike);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), diyHatMats.iceCrown);
    gem.position.set(0, 0.09, 0.20);
    aurora.add(gem);
    aurora.visible = false;
    out.aurora = aurora;

    Object.values(out).forEach((g) => g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }));
    return out;
  }

  function buildDiyScarfVariants() {
    const out = {};
    const mkScarf = (matMain, matTrim, withBow = false) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.068, 10, 20), matMain);
      ring.rotation.x = Math.PI / 2;
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.032, 8, 20), matTrim);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = -0.025;
      const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.055), matMain);
      tail1.position.set(-0.15, -0.22, 0.24);
      tail1.rotation.z = -0.14;
      const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.050), matTrim);
      tail2.position.set(0.12, -0.18, 0.23);
      tail2.rotation.z = 0.18;
      g.add(ring, stripe, tail1, tail2);
      if (withBow) {
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), diyHatMats.gold);
        knot.position.set(0, -0.02, 0.29);
        g.add(knot);
      }
      g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      g.visible = false;
      return g;
    };
    out.santa = mkScarf(diyHatMats.green, diyHatMats.santaRed, true);
    out.teddy = mkScarf(diyHatMats.teddyAmber, diyHatMats.teddyBrown, true);
    out.aurora = mkScarf(diyHatMats.iceScarf, diyHatMats.santaFur, false);
    return out;
  }

  function buildMiniLanternProp() {
    const g = new THREE.Group();
    g.name = 'diy-arm-lantern';
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.055, 6), diyHatMats.gold);
    top.position.set(0.22, -0.08, 0);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.11, 6), diyHatMats.lanternGlow);
    core.position.set(0.22, -0.15, 0);
    g.add(top, core);
    g.visible = false;
    return g;
  }

  // 在 8 个物理部件上挂接实体 3D 换装部件并记住原始 GLB/Proc 子节点引用
  for (const p of parts) {
    p.origGlbChildren = [...p.wrapperGlb.children];
    p.origProcChildren = [...p.wrapperProc.children];
    if (p.spec.name === 'Snowman_Hat') {
      p.diyGlb = buildDiyHatVariants();
      p.diyProc = buildDiyHatVariants();
      Object.values(p.diyGlb).forEach((v) => p.wrapperGlb.add(v));
      Object.values(p.diyProc).forEach((v) => p.wrapperProc.add(v));
    } else if (p.spec.name === 'Snowman_Scarf') {
      p.diyGlb = buildDiyScarfVariants();
      p.diyProc = buildDiyScarfVariants();
      Object.values(p.diyGlb).forEach((v) => p.wrapperGlb.add(v));
      Object.values(p.diyProc).forEach((v) => p.wrapperProc.add(v));
    } else if (p.spec.name === 'Snowman_ArmR') {
      p.lanternGlb = buildMiniLanternProp();
      p.lanternProc = buildMiniLanternProp();
      p.wrapperGlb.add(p.lanternGlb);
      p.wrapperProc.add(p.lanternProc);
    }
  }

  function applySnowmanOutfit(idx) {
    outfitIndex = ((idx % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    const outfit = OUTFITS[outfitIndex];
    const oid = outfit.id;
    const liftQuatL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -outfit.armLift));
    const liftQuatR = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, outfit.armLift));

    for (const p of parts) {
      const pname = p.spec.name;
      if (pname === 'Snowman_Hat' || pname === 'Snowman_Scarf') {
        const showOrig = oid === 'classic';
        p.origGlbChildren.forEach((c) => { c.visible = showOrig; });
        p.origProcChildren.forEach((c) => { c.visible = showOrig; });
        for (const k of ['santa', 'teddy', 'aurora']) {
          if (p.diyGlb?.[k]) p.diyGlb[k].visible = (oid === k);
          if (p.diyProc?.[k]) p.diyProc[k].visible = (oid === k);
        }
      } else if (pname === 'Snowman_ArmL') {
        if (!p._baseRestQuat) p._baseRestQuat = p.restWorldQuat.clone();
        p.restWorldQuat.copy(p._baseRestQuat).multiply(liftQuatL);
        if (state === 'standing') {
          p.wrapperGlb.quaternion.copy(p.restWorldQuat);
          p.wrapperProc.quaternion.copy(p.restWorldQuat);
          p.body.quaternion.set(p.restWorldQuat.x, p.restWorldQuat.y, p.restWorldQuat.z, p.restWorldQuat.w);
        }
      } else if (pname === 'Snowman_ArmR') {
        if (!p._baseRestQuat) p._baseRestQuat = p.restWorldQuat.clone();
        p.restWorldQuat.copy(p._baseRestQuat).multiply(liftQuatR);
        if (p.lanternGlb) p.lanternGlb.visible = (oid === 'teddy');
        if (p.lanternProc) p.lanternProc.visible = (oid === 'teddy');
        if (state === 'standing') {
          p.wrapperGlb.quaternion.copy(p.restWorldQuat);
          p.wrapperProc.quaternion.copy(p.restWorldQuat);
          p.body.quaternion.set(p.restWorldQuat.x, p.restWorldQuat.y, p.restWorldQuat.z, p.restWorldQuat.w);
        }
      }
    }
    return outfit;
  }

  function cycleOutfit() {
    const outfit = applySnowmanOutfit(outfitIndex + 1);
    spawnSnowPuffs(position.x, deckY + 1.35, position.z, 16, null, 1.4);
    playSnowmanAudio('rebuild', 0.9);
    const fb = `✨ 雪人 DIY 换装：${outfit.label}！`;
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('snowman_outfit', { keyPoint: 'snowman', fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
    return outfit;
  }

  function triggerPartSplat(pObj, impactVel = 2.6) {
    if (pObj.splatted) return;
    pObj.splatted = true;
    pObj.squash = 0.52; // 落地瞬间立刻崩裂坍塌（真实碎雪感而非整球弹滚）
    splatCount++;
    const bx = pObj.body.position.x;
    const bz = pObj.body.position.z;
    spawnSplat(bx, bz, pObj.spec.splatR * 1.12, pObj.spec.splatH * 1.05);
    // 额外向周围炸开 2 摊次级碎雪与大量飞溅碎雪块 + 粉雪烟雾
    for (let s = 0; s < 2; s++) {
      const offA = Math.random() * Math.PI * 2;
      spawnSplat(
        bx + Math.cos(offA) * (pObj.spec.splatR * (0.48 + s * 0.25)),
        bz + Math.sin(offA) * (pObj.spec.splatR * (0.48 + s * 0.25)),
        pObj.spec.splatR * (0.62 - s * 0.14),
        pObj.spec.splatH * 0.68,
      );
    }
    spawnSnowChunks(bx, deckY + 0.26, bz, 44, Math.min(5.2, 2.4 + impactVel * 0.65));
    spawnSnowPuffs(bx, deckY + 0.32, bz, 22, null, 2.6);
    pObj.body.velocity.scale(0.24, pObj.body.velocity);
    pObj.body.angularVelocity.scale(0.24, pObj.body.angularVelocity);
    const now = performance.now();
    if (now - lastImpactSoundAt > 80) {
      lastImpactSoundAt = now;
      playSnowmanAudio('splat', Math.min(1.5, 0.8 + impactVel * 0.18));
    }
  }

  function knockOver(pushDir = null, power = 1.0) {
    if (state !== 'standing') return false;
    state = 'collapsed';
    collapseElapsed = 0;
    splatCount = 0;
    knockCount++;

    // 计算推倒方向（默认远离当前方向或斜向平台空地）
    const dir = new THREE.Vector3();
    if (pushDir && pushDir.lengthSq() > 1e-4) {
      dir.copy(pushDir).setY(0).normalize();
    } else {
      dir.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
    }
    const side = new THREE.Vector3(-dir.z, 0, dir.x);

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.splatted = false;
      p.squash = p.spec.isSnowball ? 0.14 : 0; // 受击瞬间微崩裂
      p.wrapperGlb.scale.set(1, 1, 1);
      p.wrapperProc.scale.set(1, 1, 1);
      p.body.wakeUp();
      const spread = (i - 3.5) * 0.34 + (Math.random() - 0.5) * 0.52;
      const spd = (3.6 + Math.random() * 1.9) * p.spec.pushMul * power;
      const upVel = (p.spec.isSnowball ? 1.75 : 3.25) * (0.75 + Math.random() * 0.45) * power;
      p.body.velocity.set(
        dir.x * spd + side.x * spread * 1.5,
        upVel,
        dir.z * spd + side.z * spread * 1.5,
      );
      p.body.angularVelocity.set(
        (Math.random() - 0.5) * 8.5,
        (Math.random() - 0.5) * 7.5,
        (Math.random() - 0.5) * 8.5,
      );
    }

    // 推倒瞬间立刻爆发高密度碎雪块 + 粉雪气团烟雾 + 原地炸开底座碎雪滩！
    spawnSplat(position.x + dir.x * 0.35, position.z + dir.z * 0.35, 1.05, 0.14);
    spawnSnowChunks(position.x, deckY + 1.08, position.z, 64, 4.4);
    spawnSnowPuffs(position.x, deckY + 1.15, position.z, 34, dir, 3.2);
    playSnowmanAudio('thud', 1.3);
    const fb = '⛄ 雪人“噗嗤”炸散成满地碎雪！靠近按 E / 点击重堆并自动换装';
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('snowman_knock', { keyPoint: 'snowman', fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
    return true;
  }

  function rebuild() {
    if (state !== 'collapsed') return false;
    state = 'rebuilding';
    rebuildT = 0;
    const outfit = applySnowmanOutfit(outfitIndex + 1);
    for (const p of parts) {
      p.body.sleep();
      p.rebuildStartPos.copy(p.wrapperGlb.position);
      p.rebuildStartQuat.copy(p.wrapperGlb.quaternion);
    }
    playSnowmanAudio('rebuild', 1.0);
    const fb = `✨ 雪人重新堆好并 DIY 换装：${outfit.label}！`;
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('snowman_rebuild', { keyPoint: 'snowman', fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
    return true;
  }

  function toggleInteract(playerPos) {
    if (state === 'standing') {
      const dir = playerPos
        ? new THREE.Vector3(position.x - playerPos.x, 0, position.z - playerPos.z)
        : null;
      return knockOver(dir, 1.08);
    }
    if (state === 'collapsed') {
      return rebuild();
    }
    return false;
  }

  // ── 6. 每帧更新（仅推倒/复原期运行物理与粒子，平时零消耗）──
  const _tmpV = new THREE.Vector3();
  const _tmpQ = new THREE.Quaternion();
  const _tmpPushDir = new THREE.Vector3();
  const _playerPrev = new THREE.Vector3();
  let _hasPrevPlayer = false;

  function update(dt, elapsed, playerPos = null, isSprinting = false, indoor = false) {
    const dtC = Math.min(dt, 0.05);

    // 玩家近身/冲刺撞击检测
    if (playerPos && !indoor) {
      const dist = Math.hypot(playerPos.x - position.x, playerPos.z - position.z);
      nearSnowman = dist < 3.6;

      if (state === 'standing' && _hasPrevPlayer) {
        const moveDx = playerPos.x - _playerPrev.x;
        const moveDz = playerPos.z - _playerPrev.z;
        const moveSpd = Math.hypot(moveDx, moveDz) / Math.max(dtC, 0.008);
        const hitRadius = isSprinting ? 1.25 : 0.96;
        if (dist < hitRadius && moveSpd > 1.8) {
          _tmpPushDir.set(position.x - playerPos.x, 0, position.z - playerPos.z);
          knockOver(_tmpPushDir, isSprinting ? 1.32 : 0.95);
        }
      }
      _playerPrev.set(playerPos.x, playerPos.y, playerPos.z);
      _hasPrevPlayer = true;
    } else {
      nearSnowman = false;
    }

    if (state === 'collapsed') {
      collapseElapsed += dtC;
      // 最多步进 7 秒后完全休眠，保证长时停留 0 CPU 占用
      if (collapseElapsed < 7.0) {
        world.step(1 / 60, dtC, 3);
      }

      for (const p of parts) {
        // 兜底触发：若雪球翻滚贴近甲板 0.7s 后仍未触发碰撞回调，自动碎裂摊开
        if (p.spec.isSnowball && !p.splatted && collapseElapsed > 0.65 && p.body.position.y < deckY + p.spec.radius + 0.16) {
          triggerPartSplat(p, 2.2);
        }

        // 同步刚体位姿到视觉容器
        const bx = p.body.position.x;
        const by = p.body.position.y;
        const bz = p.body.position.z;
        p.wrapperGlb.position.set(bx, by, bz);
        p.wrapperGlb.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        p.wrapperProc.position.copy(p.wrapperGlb.position);
        p.wrapperProc.quaternion.copy(p.wrapperGlb.quaternion);

        // 落地碎裂的雪球柔和压扁融入雪滩
        if (p.splatted && p.squash < 1) {
          p.squash = Math.min(1, p.squash + dtC * 2.4);
          const sXZ = 1.0 + p.squash * 0.42;
          const sY = Math.max(0.24, 1.0 - p.squash * 0.74);
          p.wrapperGlb.scale.set(sXZ, sY, sXZ);
          p.wrapperProc.scale.set(sXZ, sY, sXZ);
          // 压扁时同步贴合木甲板
          const sinkY = deckY + p.spec.radius * sY * 0.58;
          p.wrapperGlb.position.y = Math.min(p.wrapperGlb.position.y, sinkY);
          p.wrapperProc.position.y = p.wrapperGlb.position.y;
        }
      }

      // 雪滩平滑向四周摊开
      for (const sp of splatPool) {
        if (!sp.active || sp.grow >= 1) continue;
        sp.grow = Math.min(1, sp.grow + dtC * 2.8);
        const k = 1 - Math.pow(1 - sp.grow, 3);
        sp.mesh.scale.set(sp.targetR * k, sp.targetH * (0.35 + 0.65 * k), sp.targetR * k);
      }
    } else if (state === 'rebuilding') {
      rebuildT += dtC / 1.15;
      const t = Math.min(1, rebuildT);
      const ease = t * t * (3 - 2 * t);
      const arc = Math.sin(t * Math.PI) * 0.55;

      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        _tmpV.lerpVectors(p.rebuildStartPos, p.restWorldPos, ease);
        _tmpV.y += arc * (0.5 + i * 0.08);
        _tmpQ.copy(p.rebuildStartQuat).slerp(p.restWorldQuat, ease);
        p.wrapperGlb.position.copy(_tmpV);
        p.wrapperGlb.quaternion.copy(_tmpQ);
        p.wrapperProc.position.copy(_tmpV);
        p.wrapperProc.quaternion.copy(_tmpQ);
        const sc = 0.25 + 0.75 * ease;
        p.wrapperGlb.scale.setScalar(p.splatted ? sc : 1);
        p.wrapperProc.scale.setScalar(p.splatted ? sc : 1);
      }
      // 雪滩收缩消失
      for (const sp of splatPool) {
        if (!sp.active) continue;
        const inv = Math.max(0.001, 1 - ease);
        sp.mesh.scale.set(sp.targetR * inv, sp.targetH * inv, sp.targetR * inv);
        if (t >= 1) {
          sp.active = false;
          sp.mesh.visible = false;
        }
      }

      if (t >= 1) {
        state = 'standing';
        splatCount = 0;
        for (const p of parts) {
          p.splatted = false;
          p.squash = 0;
          p.wrapperGlb.position.copy(p.restWorldPos);
          p.wrapperGlb.quaternion.copy(p.restWorldQuat);
          p.wrapperGlb.scale.set(1, 1, 1);
          p.wrapperProc.position.copy(p.restWorldPos);
          p.wrapperProc.quaternion.copy(p.restWorldQuat);
          p.wrapperProc.scale.set(1, 1, 1);
          p.body.position.set(p.restWorldPos.x, p.restWorldPos.y, p.restWorldPos.z);
          p.body.quaternion.set(p.restWorldQuat.x, p.restWorldQuat.y, p.restWorldQuat.z, p.restWorldQuat.w);
          p.body.velocity.set(0, 0, 0);
          p.body.angularVelocity.set(0, 0, 0);
          p.body.sleep();
        }
        chunkInst.visible = false;
        for (const ch of chunks) ch.active = false;
      }
    }

    // 更新碎雪块重力抛物线与甲板停落
    if (chunkInst.visible) {
      let anyMoving = false;
      for (let i = 0; i < CHUNK_COUNT; i++) {
        const ch = chunks[i];
        if (!ch.active) {
          _cs.set(0, 0, 0);
          _cm4.compose(_cp.set(0, -999, 0), _cq.identity(), _cs);
          chunkInst.setMatrixAt(i, _cm4);
          continue;
        }
        if (!ch.settled) {
          anyMoving = true;
          ch.age += dtC;
          ch.vy -= 11.8 * dtC;
          ch.x += ch.vx * dtC;
          ch.y += ch.vy * dtC;
          ch.z += ch.vz * dtC;
          ch.rx += ch.vrx * dtC;
          ch.ry += ch.vry * dtC;
          ch.rz += ch.vrz * dtC;
          const floorY = deckY + 0.032 * ch.scale;
          if (ch.y <= floorY) {
            ch.y = floorY;
            ch.vy *= -0.18;
            ch.vx *= 0.42;
            ch.vz *= 0.42;
            if (Math.abs(ch.vy) < 0.25 && Math.hypot(ch.vx, ch.vz) < 0.25) {
              ch.settled = true;
            }
          }
        }
        _cp.set(ch.x, ch.y, ch.z);
        _ce.set(ch.rx, ch.ry, ch.rz);
        _cq.setFromEuler(_ce);
        _cs.set(ch.scale * 1.15, ch.settled ? ch.scale * 0.45 : ch.scale, ch.scale * 1.15);
        _cm4.compose(_cp, _cq, _cs);
        chunkInst.setMatrixAt(i, _cm4);
      }
      if (anyMoving || state === 'rebuilding') {
        chunkInst.instanceMatrix.needsUpdate = true;
      }
    }

    // 更新粉雪爆散烟雾云团（随微风飘散柔和淡出）
    if (puffPoints.visible) {
      let alivePuffs = 0;
      let maxAlpha = 0;
      for (let i = 0; i < PUFF_COUNT; i++) {
        const pf = puffs[i];
        if (!pf.active) {
          puffPositions[i * 3 + 1] = -999;
          continue;
        }
        pf.life += dtC;
        if (pf.life >= pf.maxLife) {
          pf.active = false;
          puffPositions[i * 3 + 1] = -999;
          continue;
        }
        alivePuffs++;
        const damp = Math.exp(-dtC * 1.85);
        pf.vx *= damp;
        pf.vz *= damp;
        pf.vy = pf.vy * Math.exp(-dtC * 1.4) - 0.55 * dtC;
        pf.x += pf.vx * dtC;
        pf.y = Math.max(deckY + 0.08, pf.y + pf.vy * dtC);
        pf.z += pf.vz * dtC;
        puffPositions[i * 3] = pf.x;
        puffPositions[i * 3 + 1] = pf.y;
        puffPositions[i * 3 + 2] = pf.z;
        const a = Math.sin((pf.life / pf.maxLife) * Math.PI);
        if (a > maxAlpha) maxAlpha = a;
      }
      puffGeo.attributes.position.needsUpdate = true;
      puffMat.opacity = maxAlpha * 0.68;
      if (alivePuffs === 0) puffPoints.visible = false;
    }
  }

  return {
    root,
    hitTargets,
    position: new THREE.Vector3(position.x, deckY, position.z),
    knockOver,
    rebuild,
    cycleOutfit,
    applyOutfit: applySnowmanOutfit,
    toggleInteract,
    update,
    isNear: () => nearSnowman,
    getState: () => ({
      state,
      partCount: parts.length,
      hasGlb,
      knockCount,
      splatCount,
      activeSplats: splatPool.filter((s) => s.active).length,
      nearSnowman,
      outfitIndex,
      outfitId: OUTFITS[outfitIndex].id,
      outfitLabel: OUTFITS[outfitIndex].label,
    }),
  };
}
