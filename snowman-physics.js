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
        o.castShadow = true;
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
    for (const ex of [-0.08, 0.08]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), coalMat);
      e.position.set(ex, 0.05, 0.21);
      g.add(e);
    }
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

  // 撞击生成的“雪摊一地”雪滩池（最多 5 处主雪滩 + 外围散落小雪堆）
  const splatPool = [];
  for (let i = 0; i < 6; i++) {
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

  // ── 2. 120 颗带重力的碎雪块/雪尘爆发系统（InstancedMesh 零 Draw Call 压力）──
  const CHUNK_COUNT = 110;
  const chunkGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const chunkInst = new THREE.InstancedMesh(chunkGeo, snowSplatMat, CHUNK_COUNT);
  chunkInst.castShadow = true;
  chunkInst.receiveShadow = true;
  chunkInst.visible = false;
  chunkInst.frustumCulled = false;
  root.add(chunkInst);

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
      cloned.position.set(0, 0, 0);
      cloned.quaternion.identity();
      cloned.scale.set(1, 1, 1);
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

  // 注册进 heroAssets 双容器系统（attachRoot: false，由本模块管理 8 个独立刚体包装）
  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('island_snowman', {
      proceduralGroup: procRootGroup,
      glbGroup: glbRootGroup,
      attachRoot: false,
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

  // ── 堆雪人 DIY 换装方案（每次重堆轮换：复古礼帽 / 圣诞红帽 / 泰迪同款围巾+举手 / 极光冰蓝欢呼）──
  const OUTFITS = [
    { id: 'classic', label: '🎩 复古绅士礼帽 + 绯红围巾', hatTint: 0xffffff, scarfTint: 0xffffff, armLift: 0.0 },
    { id: 'santa',   label: '🎅 圣诞红绒帽 + 泰迪同款格纹围巾', hatTint: 0xe63838, scarfTint: 0xd99b44, armLift: 0.22 },
    { id: 'teddy',   label: '🧣 泰迪琥珀围巾 + 树枝举手欢迎姿势', hatTint: 0x8c5c32, scarfTint: 0xe8b24c, armLift: 0.72 },
    { id: 'aurora',  label: '❄️ 极光冰蓝绒帽 + 银白围巾双臂欢呼', hatTint: 0x6cb8ff, scarfTint: 0xd8f0ff, armLift: 0.92 },
  ];
  let outfitIndex = 0;

  function applySnowmanOutfit(idx) {
    outfitIndex = ((idx % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    const outfit = OUTFITS[outfitIndex];
    const tintGroup = (grp, hex) => {
      if (!grp) return;
      grp.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m && m.color) {
            if (!m.userData.__origHex) m.userData.__origHex = m.color.getHex();
            if (hex === 0xffffff) m.color.setHex(m.userData.__origHex);
            else m.color.setHex(hex).lerp(new THREE.Color(m.userData.__origHex), 0.22);
          }
        });
      });
    };
    const liftQuatL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -outfit.armLift));
    const liftQuatR = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, outfit.armLift));
    for (const p of parts) {
      if (p.name === 'Snowman_Hat') {
        tintGroup(p.wrapperGlb, outfit.hatTint);
        tintGroup(p.wrapperProc, outfit.hatTint);
      } else if (p.name === 'Snowman_Scarf') {
        tintGroup(p.wrapperGlb, outfit.scarfTint);
        tintGroup(p.wrapperProc, outfit.scarfTint);
      } else if (p.name === 'Snowman_ArmL') {
        if (!p._baseRestQuat) p._baseRestQuat = p.restWorldQuat.clone();
        p.restWorldQuat.copy(p._baseRestQuat).multiply(liftQuatL);
      } else if (p.name === 'Snowman_ArmR') {
        if (!p._baseRestQuat) p._baseRestQuat = p.restWorldQuat.clone();
        p.restWorldQuat.copy(p._baseRestQuat).multiply(liftQuatR);
      }
    }
    return outfit;
  }

  function triggerPartSplat(pObj, impactVel = 2.6) {
    if (pObj.splatted) return;
    pObj.splatted = true;
    splatCount++;
    const bx = pObj.body.position.x;
    const bz = pObj.body.position.z;
    spawnSplat(bx, bz, pObj.spec.splatR, pObj.spec.splatH);
    // 额外在旁边飞溅一摊次级碎雪
    const offA = Math.random() * Math.PI * 2;
    spawnSplat(
      bx + Math.cos(offA) * (pObj.spec.splatR * 0.55),
      bz + Math.sin(offA) * (pObj.spec.splatR * 0.55),
      pObj.spec.splatR * 0.56,
      pObj.spec.splatH * 0.65,
    );
    spawnSnowChunks(bx, deckY + 0.25, bz, 30, Math.min(4.6, 2.0 + impactVel * 0.55));
    // 减速阻尼让压扁雪球温柔融入雪滩
    pObj.body.velocity.scale(0.32, pObj.body.velocity);
    pObj.body.angularVelocity.scale(0.32, pObj.body.angularVelocity);
    const now = performance.now();
    if (now - lastImpactSoundAt > 90) {
      lastImpactSoundAt = now;
      playSnowmanAudio('splat', Math.min(1.4, 0.7 + impactVel * 0.16));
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
      p.squash = 0;
      p.wrapperGlb.scale.set(1, 1, 1);
      p.wrapperProc.scale.set(1, 1, 1);
      p.body.wakeUp();
      const spread = (i - 3.5) * 0.28 + (Math.random() - 0.5) * 0.45;
      const spd = (3.4 + Math.random() * 1.6) * p.spec.pushMul * power;
      const upVel = (p.spec.isSnowball ? 1.55 : 2.95) * (0.75 + Math.random() * 0.45) * power;
      p.body.velocity.set(
        dir.x * spd + side.x * spread * 1.4,
        upVel,
        dir.z * spd + side.z * spread * 1.4,
      );
      p.body.angularVelocity.set(
        (Math.random() - 0.5) * 7.5,
        (Math.random() - 0.5) * 6.5,
        (Math.random() - 0.5) * 7.5,
      );
    }

    // 推倒瞬间立刻爆发一团雪尘 + 底座碎雪滩
    spawnSnowChunks(position.x, deckY + 1.05, position.z, 34, 3.6);
    playSnowmanAudio('thud', 1.15);
    if (typeof onToast === 'function') {
      onToast('⛄ 雪人被推倒散落一地！靠近按 E / 点击可重新堆好雪人');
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
    if (typeof onToast === 'function') {
      onToast(`✨ 雪人重新堆好并 DIY 换装：${outfit.label}！`);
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
          const pushDir = new THREE.Vector3(position.x - playerPos.x, 0, position.z - playerPos.z);
          knockOver(pushDir, isSprinting ? 1.32 : 0.95);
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
  }

  return {
    root,
    hitTargets,
    position: new THREE.Vector3(position.x, deckY, position.z),
    knockOver,
    rebuild,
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
