import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/**
 * 河心岛 3A 写实湿雪结构物理雪人系统（Round 42 重构）
 * - 三段可断裂湿雪粘结骨架（脚踝冻粘剪断 + 腰部/颈部可断裂 LockConstraint）
 *   推倒时不再“一块一块乱弹飞”，而是：整体沉重前倾 → 颈断头滑 → 腰断扑地 → 零弹跳撞地当场崩碎为 Blender 5.3 Voronoi 湿雪块！
 * - 支持分部位真实受击响应：击打头部/帽子可只断颈掉头（headless 状态），身体稳立微晃；推击躯干/冲撞则整尊倾倒坍塌并原地留下斜断茬残雪底座 Base_Stump。
 * - 6 节物理链式软体围巾（DistanceConstraint + Catmull-Rom 织物带动态蒙皮），随倒塌真实滑落搭垂雪堆。
 * - 无损兼容 `glb <-> procedural` 双容器、4 套 DIY 换装、一键分层有机复原与 `file://` 单文件零 CORS 运行。
 */

const PART_SPECS = [
  { name: 'Snowman_Base',  mass: 22.0, radius: 0.44, shape: 'sphere', isSnowball: true,  tier: 'base',  moundScale: 1.05 },
  { name: 'Snowman_Torso', mass: 12.5, radius: 0.34, shape: 'sphere', isSnowball: true,  tier: 'torso', moundScale: 0.86 },
  { name: 'Snowman_Head',  mass: 5.8,  radius: 0.23, shape: 'sphere', isSnowball: true,  tier: 'head',  moundScale: 0.62 },
  { name: 'Snowman_Hat',   mass: 0.55, radius: 0.18, shape: 'box',    half: [0.22, 0.14, 0.22], isSnowball: false, attachTo: 'Snowman_Head' },
  { name: 'Snowman_Scarf', mass: 0.45, radius: 0.22, shape: 'box',    half: [0.22, 0.12, 0.22], isSnowball: false, attachTo: 'Snowman_Torso' },
  { name: 'Snowman_Nose',  mass: 0.22, radius: 0.05, shape: 'box',    half: [0.045, 0.045, 0.105], isSnowball: false, attachTo: 'Snowman_Head' },
  { name: 'Snowman_ArmL',  mass: 0.48, radius: 0.11, shape: 'box',    half: [0.28, 0.06, 0.05], isSnowball: false, attachTo: 'Snowman_Torso' },
  { name: 'Snowman_ArmR',  mass: 0.48, radius: 0.11, shape: 'box',    half: [0.28, 0.06, 0.05], isSnowball: false, attachTo: 'Snowman_Torso' },
];

const CHUNK_GROUPS = {
  base:  ['Base_Chunk_0', 'Base_Chunk_1', 'Base_Chunk_2', 'Base_Chunk_3', 'Base_Chunk_4', 'Base_Chunk_5'],
  torso: ['Torso_Chunk_0', 'Torso_Chunk_1', 'Torso_Chunk_2', 'Torso_Chunk_3', 'Torso_Chunk_4', 'Torso_Chunk_5', 'Torso_Chunk_6'],
  head:  ['Head_Chunk_0', 'Head_Chunk_1', 'Head_Chunk_2', 'Head_Chunk_3', 'Head_Chunk_4'],
};

const SCARF_COLORS = {
  classic: { main: 0x9e1b20, trim: 0x7a1216, emissive: 0x000000, emissiveIntensity: 0.0 },
  santa:   { main: 0x1b6634, trim: 0xcc1824, emissive: 0x000000, emissiveIntensity: 0.0 },
  teddy:   { main: 0xdfa23c, trim: 0x7c4824, emissive: 0x000000, emissiveIntensity: 0.0 },
  aurora:  { main: 0x5ab8f5, trim: 0xeef5fc, emissive: 0x1c68b8, emissiveIntensity: 0.35 },
};

/** 3 阶段分层真实湿雪物理音效：粘结脆断 / 沉重撞地坍塌 / 干木配饰轻碰 / 温暖重堆 */
function playSnowmanAudio(kind = 'crumble', strength = 1.0) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__snowmanAudioCtx) window.__snowmanAudioCtx = new AC();
    const ctx = window.__snowmanAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const s = Math.max(0.25, Math.min(1.5, strength));

    if (kind === 'crack') {
      // 湿雪冰晶粘结剪断“咔嚓”短促高频脆裂声
      const len = Math.floor(ctx.sampleRate * 0.11);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (len * 0.22));
        const grit = (i % 7 < 2) ? 1.25 : 0.7;
        d[i] = (Math.random() * 2 - 1) * env * grit;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2150, now);
      bp.frequency.exponentialRampToValueAtTime(980, now + 0.09);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11 * s, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination);
      src.start(now);
    } else if (kind === 'crumble' || kind === 'thud' || kind === 'splat') {
      // 沉重湿雪砸地低频闷响（62~95Hz 非弹性吸收）+ 散雪哗啦滑落宽带摩擦
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'thud' ? 96 : 82, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(Math.min(0.20, 0.125 * s), now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.27);

      const dur = kind === 'crumble' ? 0.34 : 0.22;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.sin(Math.min(1, t * 5.0) * Math.PI * 0.5) * Math.exp(-t * 3.1);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(780, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + dur);
      bp.Q.value = 0.72;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(Math.min(0.15, 0.092 * s), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp); bp.connect(ng); ng.connect(ctx.destination);
      noise.start(now);
    } else if (kind === 'prop') {
      // 树枝/礼帽轻碰木甲板的清脆短响
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.065);
      g.gain.setValueAtTime(0.042 * s, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.07);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.08);
    } else if (kind === 'rebuild') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.085);
        g.gain.setValueAtTime(0.001, now + idx * 0.085);
        g.gain.linearRampToValueAtTime(0.06, now + idx * 0.085 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.085 + 0.28);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + idx * 0.085); osc.stop(now + idx * 0.085 + 0.30);
      });
    }
  } catch (_) {}
}

/** 兜底程序化不规则休止角雪堆（当 GLB 尚未加载完成时使用） */
function createFallbackSnowMoundGeometry(seed = 1) {
  const geo = new THREE.CylinderGeometry(0.18, 0.96, 0.22, 22, 5, false);
  geo.translate(0, 0.11, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const lobe = 1.0 + 0.16 * Math.sin(a * 3 + seed) + 0.09 * Math.cos(a * 5 - seed * 1.4);
    const dome = Math.pow(Math.max(0, 1 - r * r * 0.92), 1.35);
    x *= lobe; z *= lobe;
    y = y * (0.1 + 0.9 * dome) * (1 + 0.18 * Math.sin(x * 5 + seed) * Math.cos(z * 4.5));
    pos.setXYZ(i, x, Math.max(0, y), z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 兜底程序化不规则湿雪碎块几何 */
function createFallbackChunkGeometry(radius = 0.16, seed = 1) {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.82 + 0.28 * Math.sin(x * 13 + seed * 2.1) * Math.cos(y * 11 - seed) + 0.14 * Math.sin(z * 17 + seed);
    pos.setXYZ(i, x * k, y * k * 0.86, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 构造 8 部件程序化雪人兜底（用于 procedural A/B 切换或 GLB 缺失回退） */
function buildProceduralSnowmanParts(csm) {
  const snowMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf2fa,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.36,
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

/** 根据射线命中的对象向上回溯雪人部件名 */
function resolveSnowmanPartName(obj) {
  let cur = obj;
  while (cur) {
    const n = cur.name || '';
    if (n.startsWith('Snowman_')) {
      return n.replace(/_(glb|proc)_wrap$/, '');
    }
    cur = cur.parent;
  }
  return null;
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

  const glbSlot = heroAssets?.getSlot?.('island_snowman') || null;
  const hasGlb = !!(glbSlot && glbSlot.loaded && glbSlot.root);
  const procMap = buildProceduralSnowmanParts(csm);

  const standMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(position.x, deckY, position.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    new THREE.Vector3(1, 1, 1),
  );
  const standQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

  // 共享湿雪材质（兜底碎块 / 底座围裙 / 碎雪屑）
  const wetSnowMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef5fc,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.38,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xd4e9ff),
  });
  if (csm) {
    try { csm.setupMaterial(wetSnowMat); } catch (_) {}
  }

  // 底座贴地柔和圆润积雪围裙（站立时自然贴合木板，不出现硬多边形棱角）
  const baseApronGeo = new THREE.CylinderGeometry(0.46, 0.62, 0.075, 36, 4, false);
  baseApronGeo.translate(0, 0.0375, 0);
  {
    const pAttr = baseApronGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      let x = pAttr.getX(i), y = pAttr.getY(i), z = pAttr.getZ(i);
      const r = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      const lobe = 1.0 + 0.06 * Math.sin(a * 3.0 + 0.7) + 0.035 * Math.cos(a * 5.0 - 1.2);
      x *= lobe; z *= lobe;
      const dome = Math.pow(Math.max(0, 1.0 - (r / 0.64) * (r / 0.64)), 1.25);
      pAttr.setXYZ(i, x, y * (0.04 + 0.96 * dome), z);
    }
    baseApronGeo.computeVertexNormals();
  }
  const baseApron = new THREE.Mesh(baseApronGeo, wetSnowMat);
  baseApron.position.set(position.x, deckY + 0.002, position.z);
  baseApron.receiveShadow = true;
  root.add(baseApron);

  // 脚底柔和径向接触阴影贴花
  {
    const csCanvas = document.createElement('canvas');
    csCanvas.width = csCanvas.height = 64;
    const csCtx = csCanvas.getContext('2d');
    const cg = csCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
    cg.addColorStop(0.0, 'rgba(10, 18, 34, 0.54)');
    cg.addColorStop(0.58, 'rgba(12, 22, 40, 0.25)');
    cg.addColorStop(1.0, 'rgba(12, 22, 40, 0.0)');
    csCtx.fillStyle = cg;
    csCtx.fillRect(0, 0, 64, 64);
    const csTex = new THREE.CanvasTexture(csCanvas);
    const csMat = new THREE.MeshBasicMaterial({
      map: csTex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.62).rotateX(-Math.PI / 2), csMat);
    contactShadow.name = 'snowman-contact-shadow';
    contactShadow.position.set(position.x, deckY + 0.005, position.z);
    contactShadow.renderOrder = 1;
    root.add(contactShadow);
  }

  // ── 1. 初始化 cannon-es 非弹性湿雪物理世界（restitution=0.02 零弹跳 + 高摩擦 0.78） ──
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -11.4, 0),
    allowSleep: true,
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 10;

  const snowPhysMat = new CANNON.Material('wetSnow');
  const propPhysMat = new CANNON.Material('snowmanProp');
  const woodPhysMat = new CANNON.Material('deckWood');
  world.addContactMaterial(new CANNON.ContactMaterial(snowPhysMat, woodPhysMat, {
    friction: 0.78,
    restitution: 0.02, // 真实湿雪砸木板几乎完全不弹跳！
    contactEquationStiffness: 1e6,
    contactEquationRelaxation: 4,
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(snowPhysMat, snowPhysMat, {
    friction: 0.82,
    restitution: 0.01, // 湿雪块互相堆叠黏滞不乱滚
    contactEquationStiffness: 8e5,
    contactEquationRelaxation: 4,
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(propPhysMat, woodPhysMat, {
    friction: 0.62,
    restitution: 0.14,
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(propPhysMat, snowPhysMat, {
    friction: 0.70,
    restitution: 0.04,
  }));

  // 静态甲板平面
  const deckBody = new CANNON.Body({ mass: 0, material: woodPhysMat });
  deckBody.addShape(new CANNON.Plane());
  deckBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  deckBody.position.set(0, deckY, 0);
  world.addBody(deckBody);

  // 中央树池与外圈八角护栏碰撞体
  if (islandCenter) {
    const planterBody = new CANNON.Body({ mass: 0, material: woodPhysMat });
    planterBody.addShape(new CANNON.Cylinder(planterR + 0.24, planterR + 0.24, 1.4, 12));
    planterBody.position.set(islandCenter.x, deckY + 0.7, islandCenter.z);
    world.addBody(planterBody);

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

  // ── 2. 绑定 8 个完整雪人部件 + 记录相对依附偏移（配件随母球一起倾倒、母球破裂才释放） ──
  const glbRootGroup = new THREE.Group();
  glbRootGroup.name = 'snowman-glb-parts';
  const procRootGroup = new THREE.Group();
  procRootGroup.name = 'snowman-proc-parts';
  const fractureGroup = new THREE.Group();
  fractureGroup.name = 'snowman-fracture-layer';
  root.add(glbRootGroup, procRootGroup, fractureGroup);

  const parts = [];
  const partsByName = new Map();
  const hitTargets = [];

  for (const spec of PART_SPECS) {
    const glbNode = hasGlb ? glbSlot.root.getObjectByName(spec.name) : null;
    const procNode = procMap.get(spec.name);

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

    const restWorldPos = restLocalPos.clone().applyMatrix4(standMatrix);
    const restWorldQuat = standQuat.clone().multiply(restLocalQuat);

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
      const isCoreBody = spec.isSnowball;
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

    const shape = spec.shape === 'sphere'
      ? new CANNON.Sphere(spec.radius)
      : new CANNON.Box(new CANNON.Vec3(spec.half[0], spec.half[1], spec.half[2]));
    const body = new CANNON.Body({
      mass: spec.mass,
      material: spec.isSnowball ? snowPhysMat : propPhysMat,
      shape,
      linearDamping: spec.isSnowball ? 0.30 : 0.22,
      angularDamping: spec.isSnowball ? 0.48 : 0.34,
      sleepSpeedLimit: 0.14,
      sleepTimeLimit: 1.2,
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
      restLocalPos,
      restLocalQuat,
      restWorldPos,
      restWorldQuat,
      fractured: false,
      released: false,       // 配件是否已从母体雪球释放进入自由刚体
      attachOffsetPos: new THREE.Vector3(),
      attachOffsetQuat: new THREE.Quaternion(),
      rebuildStartPos: new THREE.Vector3(),
      rebuildStartQuat: new THREE.Quaternion(),
    };

    if (spec.isSnowball) {
      body.addEventListener('collide', (ev) => {
        if ((state !== 'collapsed' && state !== 'headless') || pObj.fractured) return;
        // 仅在真正砸中木甲板时破碎（严防与半空碎块互撞提前凌空碎裂！）
        if (ev.body !== deckBody) return;
        const impactVel = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        if (impactVel > 1.15 || (collapseElapsed > 0.36 && pObj.body.position.y < deckY + spec.radius + 0.14)) {
          fractureSnowball(pObj, impactVel);
        }
      });
    } else {
      body.addEventListener('collide', (ev) => {
        if (!pObj.released || ev.body !== deckBody) return;
        const v = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        const now = performance.now();
        if (v > 0.85 && now - lastPropSoundAt > 110) {
          lastPropSoundAt = now;
          playSnowmanAudio('prop', Math.min(1.0, v * 0.25));
        }
      });
    }

    parts.push(pObj);
    partsByName.set(spec.name, pObj);
  }

  // 计算每个配件相对于母球（Head / Torso）的精确局部相对位姿
  for (const p of parts) {
    if (!p.spec.attachTo) continue;
    const host = partsByName.get(p.spec.attachTo);
    if (!host) continue;
    const invHostQ = host.restWorldQuat.clone().invert();
    p.attachOffsetPos.copy(p.restWorldPos).sub(host.restWorldPos).applyQuaternion(invHostQ);
    p.attachOffsetQuat.copy(invHostQ).multiply(p.restWorldQuat);
  }

  // ── 3. 加载 Blender 5.3 Voronoi 湿雪预碎裂块 + 残雪底座 Base_Stump + 坍塌雪床池 ──
  const fractureChunks = { base: [], torso: [], head: [] };
  const allChunkRecords = [];
  let baseStumpMesh = null;
  let baseStumpActive = false;
  let baseStumpBody = null;
  let fractureGlbLoaded = false;

  // 坍塌粗粝休止角雪床池（最多 4 处，随 Base/Torso/Head 崩塌在碎雪块下方有机隆起）
  const moundPool = [];
  for (let i = 0; i < 4; i++) {
    const holder = new THREE.Group();
    const fallbackMound = new THREE.Mesh(createFallbackSnowMoundGeometry(2.1 + i * 1.7), wetSnowMat);
    fallbackMound.receiveShadow = true;
    fallbackMound.castShadow = false;
    fallbackMound.userData._fallbackMound = true;
    holder.add(fallbackMound);
    holder.visible = false;
    fractureGroup.add(holder);
    moundPool.push({
      mesh: holder,
      active: false,
      grow: 0,
      targetScaleXZ: 1.0,
      targetScaleY: 1.0,
      x: position.x,
      z: position.z,
      yaw: i * 1.4,
    });
  }

  function spawnCollapsedMound(wx, wz, scaleXZ = 0.85, scaleY = 0.92) {
    const slot = moundPool.find((m) => !m.active) || moundPool[0];
    slot.active = true;
    slot.grow = 0.05;
    slot.targetScaleXZ = scaleXZ;
    slot.targetScaleY = scaleY;
    slot.x = wx;
    slot.z = wz;
    slot.yaw = Math.random() * Math.PI * 2;
    slot.mesh.position.set(wx, deckY + 0.002, wz);
    slot.mesh.rotation.y = slot.yaw;
    slot.mesh.scale.set(scaleXZ * 0.25, scaleY * 0.20, scaleXZ * 0.25);
    slot.mesh.visible = true;
  }

  // 初始化 18 块 Voronoi 碎雪块刚体池（先用程序化几何占位，GLB 到达后热替换为高精度 Voronoi 网格）
  const tierParentPos = {
    base:  partsByName.get('Snowman_Base').restLocalPos,
    torso: partsByName.get('Snowman_Torso').restLocalPos,
    head:  partsByName.get('Snowman_Head').restLocalPos,
  };
  const fallbackOffsets = {
    base:  [[0.18, 0.05, 0.19], [-0.19, 0.07, 0.16], [0.21, 0.06, -0.15], [-0.18, 0.08, -0.17], [0.0, 0.24, 0.03], [0.02, 0.04, -0.02]],
    torso: [[0.15, 0.06, 0.14], [-0.15, 0.05, 0.13], [0.15, 0.06, -0.12], [-0.14, 0.02, -0.12], [0.02, -0.12, 0.11], [-0.02, -0.11, -0.11], [0.0, 0.18, 0.01]],
    head:  [[0.09, 0.04, 0.08], [-0.09, 0.03, 0.08], [0.07, 0.01, -0.09], [-0.08, 0.04, -0.07], [0.0, -0.10, 0.02]],
  };

  for (const tier of ['base', 'torso', 'head']) {
    const names = CHUNK_GROUPS[tier];
    const defaultR = tier === 'base' ? 0.17 : (tier === 'torso' ? 0.145 : 0.105);
    names.forEach((cname, idx) => {
      const wrap = new THREE.Group();
      wrap.name = `${cname}_phys_wrap`;
      wrap.visible = false;
      const fb = new THREE.Mesh(createFallbackChunkGeometry(defaultR, idx * 3.1 + tier.length), wetSnowMat);
      fb.castShadow = true;
      fb.receiveShadow = true;
      fb.userData._fallbackChunk = true;
      wrap.add(fb);
      fractureGroup.add(wrap);

      const mass = tier === 'base' ? 2.4 : (tier === 'torso' ? 1.55 : 0.85);
      const half = defaultR * 0.78;
      const body = new CANNON.Body({
        mass,
        material: snowPhysMat,
        shape: new CANNON.Box(new CANNON.Vec3(half, half * 0.84, half)),
        linearDamping: 0.36,
        angularDamping: 0.56, // 棱角湿雪块落地迅速摩擦滚停，绝不满场弹滚！
        sleepSpeedLimit: 0.16,
        sleepTimeLimit: 0.9,
      });
      body._isFractureChunk = true;
      body.collisionResponse = false;
      body.type = CANNON.Body.KINEMATIC;
      body.position.set(0, -50, 0);
      body.sleep();
      world.addBody(body);

      const off = fallbackOffsets[tier][idx] || [0, 0, 0];
      const rec = {
        name: cname,
        tier,
        wrap,
        body,
        mass,
        halfExtents: new THREE.Vector3(half, half * 0.84, half),
        localOffsetFromParent: new THREE.Vector3(off[0], off[1], off[2]),
        active: false,
        rebuildStartPos: new THREE.Vector3(),
        rebuildStartQuat: new THREE.Quaternion(),
      };
      fractureChunks[tier].push(rec);
      allChunkRecords.push(rec);
    });
  }

  // 原地残雪底座容器（Base_Stump）
  const stumpHolder = new THREE.Group();
  stumpHolder.name = 'snowman-base-stump';
  stumpHolder.position.set(position.x, deckY, position.z);
  stumpHolder.quaternion.copy(standQuat);
  stumpHolder.visible = false;
  {
    const fbStump = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.34, 16), wetSnowMat);
    fbStump.position.y = 0.17;
    fbStump.castShadow = true;
    fbStump.receiveShadow = true;
    fbStump.userData._fallbackStump = true;
    stumpHolder.add(fbStump);
  }
  fractureGroup.add(stumpHolder);

  // 残雪底座静态碰撞体（倒塌时启用，防止雪块和围巾穿透底座）
  baseStumpBody = new CANNON.Body({ mass: 0, material: snowPhysMat });
  baseStumpBody.addShape(new CANNON.Cylinder(0.36, 0.46, 0.32, 10));
  baseStumpBody.position.set(position.x, -50, position.z);
  baseStumpBody.collisionResponse = false;
  world.addBody(baseStumpBody);

  // 挂载 Blender 5.3 预碎裂 GLB（snowman_fracture_chunks）
  function attachFractureGlb(glbRoot) {
    if (!glbRoot) return;
    fractureGlbLoaded = true;
    glbRoot.updateMatrixWorld(true);

    // 1) 替换原地残雪底座 Base_Stump
    const stumpNode = glbRoot.getObjectByName('Base_Stump');
    if (stumpNode) {
      for (let i = stumpHolder.children.length - 1; i >= 0; i--) {
        stumpHolder.remove(stumpHolder.children[i]);
      }
      const cloned = stumpNode.clone(true);
      cloned.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material) {
            o.material.vertexColors = true;
            o.material.needsUpdate = true;
          }
        }
      });
      stumpHolder.add(cloned);
      baseStumpMesh = cloned;
    }

    // 2) 替换坍塌雪床 Snow_Mound_Collapsed
    const moundNode = glbRoot.getObjectByName('Snow_Mound_Collapsed');
    if (moundNode) {
      for (const slot of moundPool) {
        for (let i = slot.mesh.children.length - 1; i >= 0; i--) {
          slot.mesh.remove(slot.mesh.children[i]);
        }
        const cloned = moundNode.clone(true);
        cloned.position.set(0, 0, 0);
        cloned.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
            if (o.material) {
              o.material.vertexColors = true;
              o.material.needsUpdate = true;
            }
          }
        });
        slot.mesh.add(cloned);
      }
    }

    // 3) 替换全部 18 块 Voronoi 碎雪块几何与精准碰撞盒尺寸
    const _box = new THREE.Box3();
    const _sz = new THREE.Vector3();
    for (const rec of allChunkRecords) {
      const node = glbRoot.getObjectByName(rec.name);
      if (!node) continue;
      for (let i = rec.wrap.children.length - 1; i >= 0; i--) {
        rec.wrap.remove(rec.wrap.children[i]);
      }
      const cloned = node.clone(true);
      // 记录块质心相对其母球（Base/Torso/Head）在雪人局部空间中的精确偏移
      const pRef = tierParentPos[rec.tier];
      rec.localOffsetFromParent.copy(node.position).sub(pRef);
      cloned.position.set(0, 0, 0);
      cloned.quaternion.identity();
      cloned.scale.set(1, 1, 1);
      cloned.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material) {
            o.material.vertexColors = true;
            o.material.needsUpdate = true;
          }
        }
      });
      rec.wrap.add(cloned);

      // 按真实网格包围盒更新刚体碰撞盒尺寸（略收 12% 保证紧贴堆叠不浮空）
      _box.setFromObject(cloned);
      _box.getSize(_sz);
      const hx = Math.max(0.055, _sz.x * 0.42);
      const hy = Math.max(0.050, _sz.y * 0.42);
      const hz = Math.max(0.055, _sz.z * 0.42);
      rec.halfExtents.set(hx, hy, hz);
      rec.body.shapes.length = 0;
      rec.body.shapeOffsets.length = 0;
      rec.body.shapeOrientations.length = 0;
      rec.body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
      rec.body.updateMassProperties();
      rec.body.updateBoundingRadius();
    }
  }

  // ── 4. 6 节物理链式软体围巾（DistanceConstraint + 双面厚织物动态蒙皮带） ──
  const SCARF_NODES = 6;
  const SCARF_STEP = 0.155;
  const SCARF_SEGMENTS = 18;
  const scarfBodies = [];
  const scarfConstraints = [];
  for (let i = 0; i < SCARF_NODES; i++) {
    const sb = new CANNON.Body({
      mass: 0.085,
      material: propPhysMat,
      shape: new CANNON.Sphere(0.038),
      linearDamping: 0.58,
      angularDamping: 0.65,
      sleepSpeedLimit: 0.12,
      sleepTimeLimit: 1.0,
    });
    sb.collisionResponse = false;
    sb.type = CANNON.Body.KINEMATIC;
    sb.position.set(0, -50, 0);
    sb.sleep();
    world.addBody(sb);
    scarfBodies.push(sb);
    if (i > 0) {
      const c = new CANNON.DistanceConstraint(scarfBodies[i - 1], sb, SCARF_STEP, 1e4);
      scarfConstraints.push(c);
    }
  }

  // 构造饱满 3D 截面加厚针织软体围巾网格（闭合 6 棱管状扁带，消除纸片单薄感！）
  const SCARF_RING_VERTS = 6;
  const scarfVertCount = (SCARF_SEGMENTS + 1) * SCARF_RING_VERTS;
  const scarfPositions = new Float32Array(scarfVertCount * 3);
  const scarfIndices = [];
  for (let s = 0; s < SCARF_SEGMENTS; s++) {
    for (let k = 0; k < SCARF_RING_VERTS; k++) {
      const a = s * SCARF_RING_VERTS + k;
      const b = s * SCARF_RING_VERTS + ((k + 1) % SCARF_RING_VERTS);
      const c = (s + 1) * SCARF_RING_VERTS + k;
      const d = (s + 1) * SCARF_RING_VERTS + ((k + 1) % SCARF_RING_VERTS);
      scarfIndices.push(a, c, b, b, c, d);
    }
  }
  const scarfGeo = new THREE.BufferGeometry();
  scarfGeo.setAttribute('position', new THREE.BufferAttribute(scarfPositions, 3));
  scarfGeo.setIndex(scarfIndices);
  const scarfMat = new THREE.MeshStandardMaterial({
    color: SCARF_COLORS.classic.main,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  if (csm) { try { csm.setupMaterial(scarfMat); } catch (_) {} }
  const scarfSoftMesh = new THREE.Mesh(scarfGeo, scarfMat);
  scarfSoftMesh.name = 'snowman-soft-scarf';
  scarfSoftMesh.visible = false;
  scarfSoftMesh.castShadow = true;
  scarfSoftMesh.receiveShadow = true;
  scarfSoftMesh.frustumCulled = false;
  fractureGroup.add(scarfSoftMesh);

  let softScarfActive = false;
  let softScarfAnchored = false; // headless 时首节优雅搭在雪人肩颈上垂落胸前！
  let scarfConstraintsAdded = false;
  const _scarfPts = Array.from({ length: SCARF_NODES }, () => new THREE.Vector3());
  const _scarfCurve = new THREE.CatmullRomCurve3(_scarfPts);
  const _sPos = new THREE.Vector3();
  const _sTan = new THREE.Vector3();
  const _sSide = new THREE.Vector3();
  const _sNorm = new THREE.Vector3();
  const _sUp = new THREE.Vector3(0, 1, 0);

  function syncScarfColor(oid) {
    const c = SCARF_COLORS[oid] || SCARF_COLORS.classic;
    scarfMat.color.setHex(c.main);
    scarfMat.emissive.setHex(c.emissive);
    scarfMat.emissiveIntensity = c.emissiveIntensity;
  }

  function activateSoftScarf(neckWorldPos, dirVec, linVel, anchorToNeck = false) {
    if (softScarfActive) {
      if (!anchorToNeck && softScarfAnchored) {
        // 从 headless 转入全塌时，释放挂在颈上的围巾首节！
        softScarfAnchored = false;
        scarfBodies[0].type = CANNON.Body.DYNAMIC;
        scarfBodies[0].mass = 0.085;
        scarfBodies[0].updateMassProperties();
        scarfBodies[0].wakeUp();
      }
      return;
    }
    softScarfActive = true;
    softScarfAnchored = !!anchorToNeck;
    syncScarfColor(OUTFITS[outfitIndex]?.id || 'classic');

    // 隐藏原硬壳围巾网格
    const scarfPart = partsByName.get('Snowman_Scarf');
    if (scarfPart) {
      scarfPart.wrapperGlb.visible = false;
      scarfPart.wrapperProc.visible = false;
      scarfPart.body.collisionResponse = false;
      scarfPart.body.type = CANNON.Body.KINEMATIC;
      scarfPart.body.position.set(0, -50, 0);
      scarfPart.body.sleep();
    }

    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(standQuat);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(standQuat);
    for (let i = 0; i < SCARF_NODES; i++) {
      const sb = scarfBodies[i];
      const isPin = (i === 0 && softScarfAnchored);
      sb.type = isPin ? CANNON.Body.KINEMATIC : CANNON.Body.DYNAMIC;
      sb.mass = isPin ? 0 : 0.085;
      sb.updateMassProperties();
      sb.collisionResponse = !isPin;
      let px, py, pz;
      if (i < 3) {
        const ang = -0.85 + i * 1.15;
        px = neckWorldPos.x + (right.x * Math.sin(ang) + fwd.x * Math.cos(ang)) * 0.24;
        py = neckWorldPos.y + 0.01 - i * 0.03;
        pz = neckWorldPos.z + (right.z * Math.sin(ang) + fwd.z * Math.cos(ang)) * 0.24;
      } else {
        const drop = i - 2;
        px = neckWorldPos.x + fwd.x * 0.28 - right.x * 0.10;
        py = Math.max(deckY + 0.08, neckWorldPos.y - drop * 0.155);
        pz = neckWorldPos.z + fwd.z * 0.28 - right.z * 0.10;
      }
      sb.position.set(px, py, pz);
      sb.velocity.set(
        isPin ? 0 : ((linVel ? linVel.x * 0.35 : 0) + (dirVec ? dirVec.x * 0.38 : 0)),
        isPin ? 0 : Math.min(0.15, linVel ? linVel.y * 0.18 : 0),
        isPin ? 0 : ((linVel ? linVel.z * 0.35 : 0) + (dirVec ? dirVec.z * 0.38 : 0)),
      );
      sb.angularVelocity.set(0, 0, 0);
      if (!isPin) sb.wakeUp();
    }
    if (!scarfConstraintsAdded) {
      scarfConstraints.forEach((c) => world.addConstraint(c));
      scarfConstraintsAdded = true;
    }
    scarfSoftMesh.visible = true;
    updateSoftScarfMesh();
  }

  function deactivateSoftScarf() {
    softScarfActive = false;
    softScarfAnchored = false;
    scarfSoftMesh.visible = false;
    if (scarfConstraintsAdded) {
      scarfConstraints.forEach((c) => world.removeConstraint(c));
      scarfConstraintsAdded = false;
    }
    for (const sb of scarfBodies) {
      sb.collisionResponse = false;
      sb.type = CANNON.Body.KINEMATIC;
      sb.position.set(0, -50, 0);
      sb.velocity.set(0, 0, 0);
      sb.sleep();
    }
    const scarfPart = partsByName.get('Snowman_Scarf');
    if (scarfPart) {
      scarfPart.wrapperGlb.visible = true;
      scarfPart.wrapperProc.visible = true;
    }
  }

  function updateSoftScarfMesh() {
    if (!softScarfActive) return;
    for (let i = 0; i < SCARF_NODES; i++) {
      const p = scarfBodies[i].position;
      _scarfPts[i].set(p.x, Math.max(deckY + 0.032, p.y), p.z);
    }
    const posAttr = scarfGeo.attributes.position;
    const halfW = 0.072;
    const halfT = 0.024; // 饱满厚实的针织厚度
    for (let s = 0; s <= SCARF_SEGMENTS; s++) {
      const t = s / SCARF_SEGMENTS;
      _scarfCurve.getPoint(t, _sPos);
      _scarfCurve.getTangent(t, _sTan).normalize();
      _sSide.crossVectors(_sTan, _sUp);
      if (_sSide.lengthSq() < 1e-4) _sSide.set(1, 0, 0);
      else _sSide.normalize();
      _sNorm.crossVectors(_sSide, _sTan).normalize();
      const baseIdx = s * SCARF_RING_VERTS;
      for (let k = 0; k < SCARF_RING_VERTS; k++) {
        const ang = (k / SCARF_RING_VERTS) * Math.PI * 2;
        const ox = Math.cos(ang) * halfW;
        const oy = Math.sin(ang) * halfT;
        const vx = _sPos.x + _sSide.x * ox + _sNorm.x * oy;
        const vy = Math.max(deckY + 0.012, _sPos.y + _sSide.y * ox + _sNorm.y * oy);
        const vz = _sPos.z + _sSide.z * ox + _sNorm.z * oy;
        posAttr.setXYZ(baseIdx + k, vx, vy, vz);
      }
    }
    posAttr.needsUpdate = true;
    scarfGeo.computeVertexNormals();
  }

  // ── 5. 细碎雪屑颗粒 + 贴地漫开粉雪雾团（柔和克制，不盖住 Voronoi 碎雪块本体！） ──
  const DUST_COUNT = 120;
  const dustGeo = new THREE.DodecahedronGeometry(0.036, 0);
  const dustInst = new THREE.InstancedMesh(dustGeo, wetSnowMat, DUST_COUNT);
  dustInst.castShadow = false;
  dustInst.receiveShadow = true;
  dustInst.visible = false;
  dustInst.frustumCulled = false;
  root.add(dustInst);

  const dustItems = Array.from({ length: DUST_COUNT }, () => ({
    active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0, scale: 1, settled: false,
  }));
  const _cm4 = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cp = new THREE.Vector3(), _cs = new THREE.Vector3();

  function spawnSnowCrumbs(wx, wy, wz, count = 20, speed = 1.65, dirVec = null) {
    let n = 0;
    for (let i = 0; i < DUST_COUNT && n < count; i++) {
      const c = dustItems[i];
      if (c.active && !c.settled) continue;
      c.active = true;
      c.settled = false;
      const a = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.75) * speed;
      c.x = wx + (Math.random() - 0.5) * 0.28;
      c.y = Math.max(deckY + 0.05, wy + (Math.random() - 0.35) * 0.22);
      c.z = wz + (Math.random() - 0.5) * 0.28;
      c.vx = Math.cos(a) * spd + (dirVec ? dirVec.x * speed * 0.45 : 0);
      c.vy = 0.45 + Math.random() * 1.15; // 克制低抛，像真实掰碎落雪，不乱飞上天
      c.vz = Math.sin(a) * spd + (dirVec ? dirVec.z * speed * 0.45 : 0);
      c.rx = Math.random() * 6.28; c.ry = Math.random() * 6.28; c.rz = Math.random() * 6.28;
      c.vrx = (Math.random() - 0.5) * 6; c.vry = (Math.random() - 0.5) * 6; c.vrz = (Math.random() - 0.5) * 6;
      c.scale = 0.45 + Math.random() * 1.05;
      n++;
    }
    dustInst.visible = true;
  }

  const puffCanvas = document.createElement('canvas');
  puffCanvas.width = puffCanvas.height = 64;
  const pctx = puffCanvas.getContext('2d');
  const pg = pctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  pg.addColorStop(0.0, 'rgba(246, 251, 255, 0.78)');
  pg.addColorStop(0.48, 'rgba(224, 238, 252, 0.36)');
  pg.addColorStop(1.0, 'rgba(210, 228, 248, 0.0)');
  pctx.fillStyle = pg; pctx.fillRect(0, 0, 64, 64);
  const puffTex = new THREE.CanvasTexture(puffCanvas);
  puffTex.colorSpace = THREE.SRGBColorSpace;

  const PUFF_COUNT = 54;
  const puffPositions = new Float32Array(PUFF_COUNT * 3);
  const puffGeo = new THREE.BufferGeometry();
  puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPositions, 3));
  const puffMat = new THREE.PointsMaterial({
    map: puffTex, color: 0xf4f9ff, size: 0.62, transparent: true, opacity: 0.0, depthWrite: false, sizeAttenuation: true,
  });
  const puffPoints = new THREE.Points(puffGeo, puffMat);
  puffPoints.visible = false;
  puffPoints.frustumCulled = false;
  root.add(puffPoints);
  const puffs = Array.from({ length: PUFF_COUNT }, () => ({
    active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1.3,
  }));
  let puffCursor = 0;

  function spawnSnowPuffs(wx, wy, wz, count = 16, dirVec = null, speed = 1.35) {
    for (let k = 0; k < count; k++) {
      const pf = puffs[puffCursor];
      puffCursor = (puffCursor + 1) % PUFF_COUNT;
      const a = Math.random() * Math.PI * 2;
      const r = 0.06 + Math.random() * 0.28;
      pf.active = true; pf.life = 0; pf.maxLife = 0.85 + Math.random() * 0.85;
      pf.x = wx + Math.cos(a) * r;
      pf.y = Math.max(deckY + 0.10, wy + (Math.random() - 0.35) * 0.30);
      pf.z = wz + Math.sin(a) * r;
      pf.vx = Math.cos(a) * (0.28 + Math.random() * speed) + (dirVec ? dirVec.x * speed * 0.5 : 0);
      pf.vy = 0.28 + Math.random() * 0.95;
      pf.vz = Math.sin(a) * (0.28 + Math.random() * speed) + (dirVec ? dirVec.z * speed * 0.5 : 0);
    }
    puffPoints.visible = true;
  }

  // ── 6. 注册进 heroAssets 双容器系统（主雪人 + 预碎裂块 GLB） ──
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
          cloned.traverse((o) => { if (o.isMesh) o.castShadow = pObj.spec.isSnowball; });
          pObj.wrapperGlb.add(cloned);
          pObj.origGlbChildren = [cloned];
          if (!hitTargets.includes(pObj.wrapperGlb)) hitTargets.push(pObj.wrapperGlb);
        }
      },
    });
    heroAssets.bindSlot('snowman_fracture_chunks', {
      proceduralGroup: null,
      glbGroup: null,
      attachRoot: false,
      onLoaded: (glbRoot) => attachFractureGlb(glbRoot),
    });
  } else {
    glbRootGroup.visible = hasGlb;
    procRootGroup.visible = !hasGlb;
  }

  // ── 7. 4 套实体 3D DIY 换装造型（与旧版 100% 兼容） ──
  const OUTFITS = [
    { id: 'classic', label: '复古绅士礼帽 + 绯红针织围巾', armLift: 0.0 },
    { id: 'santa',   label: '圣诞红绒垂尾帽 + 圣诞格纹围巾', armLift: 0.24 },
    { id: 'teddy',   label: '泰迪同款暖棕贝雷帽 + 琥珀格纹围巾 + 提灯举手', armLift: 0.72 },
    { id: 'aurora',  label: '极光冰晶雪花皇冠 + 冰蓝微光围巾 + 双臂欢呼', armLift: 0.96 },
  ];
  let outfitIndex = 0;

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
    const santa = new THREE.Group(); santa.name = 'diy-hat-santa';
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.056, 10, 20), diyHatMats.santaFur);
    brim.rotation.x = Math.PI / 2; brim.position.y = -0.11;
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.34, 16), diyHatMats.santaRed);
    cone1.position.set(0.02, 0.04, -0.01); cone1.rotation.z = -0.22;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.24, 12), diyHatMats.santaRed);
    tail.position.set(0.16, 0.13, -0.02); tail.rotation.z = -1.22;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), diyHatMats.santaFur);
    pom.position.set(0.26, 0.08, -0.02);
    santa.add(brim, cone1, tail, pom); santa.visible = false; out.santa = santa;

    const teddy = new THREE.Group(); teddy.name = 'diy-hat-teddy';
    const beretBand = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.06, 18), diyHatMats.teddyAmber);
    beretBand.position.y = -0.10;
    const beretTop = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), diyHatMats.teddyBrown);
    beretTop.scale.set(1.12, 0.56, 1.08); beretTop.position.set(-0.02, -0.01, 0); beretTop.rotation.z = 0.16;
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), diyHatMats.teddyBrown); earL.position.set(-0.18, 0.11, 0.02);
    const earR = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), diyHatMats.teddyBrown); earR.position.set(0.16, 0.13, 0.02);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), diyHatMats.gold); pin.position.set(0, 0.13, 0);
    teddy.add(beretBand, beretTop, earL, earR, pin); teddy.visible = false; out.teddy = teddy;

    const aurora = new THREE.Group(); aurora.name = 'diy-hat-aurora';
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.026, 8, 20), diyHatMats.gold);
    band.rotation.x = Math.PI / 2; band.position.y = -0.10; aurora.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.038, i % 2 === 0 ? 0.24 : 0.16, 5), diyHatMats.iceCrown);
      spike.position.set(Math.cos(a) * 0.19, -0.01 + (i % 2 === 0 ? 0.04 : 0), Math.sin(a) * 0.19);
      aurora.add(spike);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), diyHatMats.iceCrown);
    gem.position.set(0, 0.09, 0.20); aurora.add(gem); aurora.visible = false; out.aurora = aurora;

    Object.values(out).forEach((g) => g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }));
    return out;
  }

  function buildDiyScarfVariants() {
    const out = {};
    const mkScarf = (matMain, matTrim, withBow = false) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.068, 10, 20), matMain); ring.rotation.x = Math.PI / 2;
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.032, 8, 20), matTrim); stripe.rotation.x = Math.PI / 2; stripe.position.y = -0.025;
      const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.055), matMain); tail1.position.set(-0.15, -0.22, 0.24); tail1.rotation.z = -0.14;
      const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.050), matTrim); tail2.position.set(0.12, -0.18, 0.23); tail2.rotation.z = 0.18;
      g.add(ring, stripe, tail1, tail2);
      if (withBow) {
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), diyHatMats.gold);
        knot.position.set(0, -0.02, 0.29); g.add(knot);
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
    const g = new THREE.Group(); g.name = 'diy-arm-lantern';
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.055, 6), diyHatMats.gold); top.position.set(0.22, -0.08, 0);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.11, 6), diyHatMats.lanternGlow); core.position.set(0.22, -0.15, 0);
    g.add(top, core); g.visible = false;
    return g;
  }

  for (const p of parts) {
    p.origGlbChildren = [...p.wrapperGlb.children];
    p.origProcChildren = [...p.wrapperProc.children];
    if (p.spec.name === 'Snowman_Hat') {
      p.diyGlb = buildDiyHatVariants(); p.diyProc = buildDiyHatVariants();
      Object.values(p.diyGlb).forEach((v) => p.wrapperGlb.add(v));
      Object.values(p.diyProc).forEach((v) => p.wrapperProc.add(v));
    } else if (p.spec.name === 'Snowman_Scarf') {
      p.diyGlb = buildDiyScarfVariants(); p.diyProc = buildDiyScarfVariants();
      Object.values(p.diyGlb).forEach((v) => p.wrapperGlb.add(v));
      Object.values(p.diyProc).forEach((v) => p.wrapperProc.add(v));
    } else if (p.spec.name === 'Snowman_ArmR') {
      p.lanternGlb = buildMiniLanternProp(); p.lanternProc = buildMiniLanternProp();
      p.wrapperGlb.add(p.lanternGlb); p.wrapperProc.add(p.lanternProc);
    }
  }

  function applySnowmanOutfit(idx) {
    outfitIndex = ((idx % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    const outfit = OUTFITS[outfitIndex];
    const oid = outfit.id;
    syncScarfColor(oid);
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
        const host = partsByName.get('Snowman_Torso');
        if (host) p.attachOffsetQuat.copy(host.restWorldQuat.clone().invert()).multiply(p.restWorldQuat);
        if (state === 'standing') {
          p.wrapperGlb.quaternion.copy(p.restWorldQuat);
          p.wrapperProc.quaternion.copy(p.restWorldQuat);
          p.body.quaternion.set(p.restWorldQuat.x, p.restWorldQuat.y, p.restWorldQuat.z, p.restWorldQuat.w);
        }
      } else if (pname === 'Snowman_ArmR') {
        if (!p._baseRestQuat) p._baseRestQuat = p.restWorldQuat.clone();
        p.restWorldQuat.copy(p._baseRestQuat).multiply(liftQuatR);
        const host = partsByName.get('Snowman_Torso');
        if (host) p.attachOffsetQuat.copy(host.restWorldQuat.clone().invert()).multiply(p.restWorldQuat);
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
    spawnSnowPuffs(position.x, deckY + 1.35, position.z, 14, null, 1.1);
    playSnowmanAudio('rebuild', 0.85);
    const fb = `雪人换装完成：${outfit.label}`;
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('snowman_outfit', { keyPoint: 'snowman', fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
    return outfit;
  }

  // ── 8. 三段结构粘结约束与真实链式断裂状态机 ──
  // state: 'standing' | 'headless' | 'collapsed' | 'rebuilding'
  let state = 'standing';
  let collapseElapsed = 0;
  let rebuildT = 0;
  let knockCount = 0;
  let fracturedCount = 0;
  let lastImpactSoundAt = 0;
  let lastPropSoundAt = 0;
  let nearSnowman = false;
  let pushDirCurr = new THREE.Vector3(0, 0, 1);
  let pushPowerCurr = 1.0;

  let neckJoint = null;
  let waistJoint = null;
  let neckBroken = false;
  let waistBroken = false;
  let ankleBroken = false;
  let bodyWobbleT = 0;
  let bodyWobbleAxis = new THREE.Vector3(1, 0, 0);

  function clearStructuralJoints() {
    if (neckJoint) { world.removeConstraint(neckJoint); neckJoint = null; }
    if (waistJoint) { world.removeConstraint(waistJoint); waistJoint = null; }
  }

  function releaseAttachedProps(hostName, impulseScale = 0.35) {
    const host = partsByName.get(hostName);
    if (!host) return;
    const hv = host.body.velocity;
    const hw = host.body.angularVelocity;
    for (const p of parts) {
      if (p.spec.attachTo !== hostName || p.released) continue;
      if (p.spec.name === 'Snowman_Scarf' && softScarfActive) {
        p.released = true;
        continue;
      }
      p.released = true;
      p.body.type = CANNON.Body.DYNAMIC;
      p.body.mass = p.spec.mass;
      p.body.updateMassProperties();
      p.body.collisionResponse = true;
      p.body.position.set(p.wrapperGlb.position.x, p.wrapperGlb.position.y, p.wrapperGlb.position.z);
      p.body.quaternion.set(p.wrapperGlb.quaternion.x, p.wrapperGlb.quaternion.y, p.wrapperGlb.quaternion.z, p.wrapperGlb.quaternion.w);
      // 仅继承母球残余速度 + 极小脱手滚落（绝不向上弹飞！）
      p.body.velocity.set(
        hv.x * 0.65 + (Math.random() - 0.5) * impulseScale,
        Math.min(0.45, Math.max(-0.5, hv.y * 0.40) + 0.12),
        hv.z * 0.65 + (Math.random() - 0.5) * impulseScale,
      );
      p.body.angularVelocity.set(
        hw.x * 0.55 + (Math.random() - 0.5) * 2.4,
        hw.y * 0.55 + (Math.random() - 0.5) * 2.2,
        hw.z * 0.55 + (Math.random() - 0.5) * 2.4,
      );
      p.body.wakeUp();
    }
  }

  function syncAttachedProps(hostObj) {
    const hostPos = hostObj.wrapperGlb.position;
    const hostQuat = hostObj.wrapperGlb.quaternion;
    for (const p of parts) {
      if (p.spec.attachTo !== hostObj.spec.name || p.released) continue;
      if (p.spec.name === 'Snowman_Scarf' && softScarfActive) continue;
      _tmpV.copy(p.attachOffsetPos).applyQuaternion(hostQuat).add(hostPos);
      _tmpQ.copy(hostQuat).multiply(p.attachOffsetQuat);
      p.wrapperGlb.position.copy(_tmpV);
      p.wrapperGlb.quaternion.copy(_tmpQ);
      p.wrapperProc.position.copy(_tmpV);
      p.wrapperProc.quaternion.copy(_tmpQ);
    }
  }

  /** 将某个完好雪球当场替换为对应的 Voronoi 湿雪块刚体群 + 坍塌雪床 */
  function fractureSnowball(pObj, impactVel = 2.2) {
    if (pObj.fractured || !pObj.spec.isSnowball) return;
    pObj.fractured = true;
    fracturedCount++;

    const tier = pObj.spec.tier;
    const bx = pObj.body.position.x;
    const by = pObj.body.position.y;
    const bz = pObj.body.position.z;
    const bQuat = new THREE.Quaternion(pObj.body.quaternion.x, pObj.body.quaternion.y, pObj.body.quaternion.z, pObj.body.quaternion.w);
    const bv = pObj.body.velocity.clone();

    // 1) 隐藏完整圆球并移出物理碰撞
    pObj.wrapperGlb.visible = false;
    pObj.wrapperProc.visible = false;
    pObj.body.collisionResponse = false;
    pObj.body.type = CANNON.Body.KINEMATIC;
    pObj.body.position.set(0, -60, 0);
    pObj.body.sleep();

    // 若断裂的是底座，原地激活斜断茬残雪墩 Base_Stump！
    if (tier === 'base' && !baseStumpActive) {
      baseStumpActive = true;
      // 残雪墩沿推倒方向朝向微调，让断茬迎着倾倒斜裂
      const stumpYaw = Math.atan2(pushDirCurr.x, pushDirCurr.z);
      stumpHolder.rotation.set(0, stumpYaw, 0);
      stumpHolder.visible = true;
      baseStumpBody.position.set(position.x, deckY + 0.16, position.z);
      baseStumpBody.collisionResponse = true;
    }

    // 若释放依附在该雪球上的配饰
    releaseAttachedProps(pObj.spec.name, 0.55);

    // 2) 在该雪球精确世界位姿上激活全部 Voronoi 湿雪块刚体（顺惯性避开残雪墩，杜绝穿透弹飞上天！）
    const list = fractureChunks[tier] || [];
    const _wOff = new THREE.Vector3();
    for (let i = 0; i < list.length; i++) {
      const rec = list[i];
      rec.active = true;
      _wOff.copy(rec.localOffsetFromParent).applyQuaternion(bQuat);
      // 底座碎块稍微向前移开残雪墩边缘 0.24m，避免与静态 Base_Stump 重叠被解算器弹出天际
      const baseShiftX = tier === 'base' ? pushDirCurr.x * 0.24 : 0;
      const baseShiftZ = tier === 'base' ? pushDirCurr.z * 0.24 : 0;
      const wx = bx + _wOff.x + baseShiftX;
      const minY = tier === 'base' ? (deckY + 0.36 + rec.halfExtents.y) : (deckY + rec.halfExtents.y + 0.02);
      const wy = Math.max(minY, by + _wOff.y);
      const wz = bz + _wOff.z + baseShiftZ;

      rec.body.type = CANNON.Body.DYNAMIC;
      rec.body.mass = rec.mass;
      rec.body.updateMassProperties();
      rec.body.collisionResponse = true;
      rec.body.position.set(wx, wy, wz);
      rec.body.quaternion.set(bQuat.x, bQuat.y, bQuat.z, bQuat.w);

      // 破碎耗能：保留温和水平惯性，绝不向上弹出！
      const outDir = _wOff.clone().setY(0);
      if (outDir.lengthSq() > 1e-5) outDir.normalize();
      else outDir.set(Math.cos(i * 1.3), 0, Math.sin(i * 1.3));
      const spreadSpd = 0.24 + Math.random() * 0.40;
      rec.body.velocity.set(
        bv.x * 0.36 + outDir.x * spreadSpd + pushDirCurr.x * 0.28,
        Math.min(0.18, Math.max(-0.85, bv.y * 0.12)),
        bv.z * 0.36 + outDir.z * spreadSpd + pushDirCurr.z * 0.28,
      );
      rec.body.angularVelocity.set(
        (Math.random() - 0.5) * 2.6,
        (Math.random() - 0.5) * 2.0,
        (Math.random() - 0.5) * 2.6,
      );
      rec.body.wakeUp();
      rec.wrap.position.set(wx, wy, wz);
      rec.wrap.quaternion.copy(bQuat);
      rec.wrap.visible = true;
    }

    // 3) 底部隆起粗粝休止角崩塌雪床 + 克制细雪屑与贴地粉雪雾
    const moundX = tier === 'base' ? position.x + pushDirCurr.x * 0.36 : bx;
    const moundZ = tier === 'base' ? position.z + pushDirCurr.z * 0.36 : bz;
    spawnCollapsedMound(moundX, moundZ, pObj.spec.moundScale * 0.72, pObj.spec.moundScale * 0.85);
    spawnSnowCrumbs(bx, Math.max(deckY + 0.16, by), bz, tier === 'head' ? 18 : 28, Math.min(2.2, 1.1 + impactVel * 0.25), pushDirCurr);
    spawnSnowPuffs(bx, deckY + 0.24, bz, tier === 'head' ? 12 : 18, pushDirCurr, 1.3);

    const now = performance.now();
    if (now - lastImpactSoundAt > 95) {
      lastImpactSoundAt = now;
      playSnowmanAudio('crumble', Math.min(1.4, 0.72 + impactVel * 0.18));
    }
  }

  function breakNeckBond(extraImpulse = 0.45, anchorScarf = false) {
    if (neckBroken) return;
    neckBroken = true;
    if (neckJoint) { world.removeConstraint(neckJoint); neckJoint = null; }
    const head = partsByName.get('Snowman_Head');
    const torso = partsByName.get('Snowman_Torso');
    if (head && !head.fractured) {
      head.body.wakeUp();
      head.body.velocity.x += pushDirCurr.x * extraImpulse;
      head.body.velocity.z += pushDirCurr.z * extraImpulse;
      head.body.angularVelocity.x += pushDirCurr.z * 3.2;
      head.body.angularVelocity.z -= pushDirCurr.x * 3.2;
      spawnSnowCrumbs(head.body.position.x, head.body.position.y - 0.16, head.body.position.z, 12, 1.1, pushDirCurr);
      // 颈断瞬间激活 6 节软体围巾（headless 时首节优雅搭在雪人肩颈上垂落胸口！）
      const neckPos = new THREE.Vector3(
        torso ? torso.wrapperGlb.position.x : position.x,
        (torso ? torso.wrapperGlb.position.y : deckY + 1.04) + 0.24,
        torso ? torso.wrapperGlb.position.z : position.z,
      );
      activateSoftScarf(neckPos, pushDirCurr, head.body.velocity, anchorScarf);
    }
    playSnowmanAudio('crack', 0.95);
  }

  function breakWaistBond() {
    if (waistBroken) return;
    waistBroken = true;
    if (waistJoint) { world.removeConstraint(waistJoint); waistJoint = null; }
    const torso = partsByName.get('Snowman_Torso');
    if (torso && !torso.fractured) {
      torso.body.wakeUp();
      spawnSnowCrumbs(torso.body.position.x, torso.body.position.y - 0.24, torso.body.position.z, 16, 1.25, pushDirCurr);
    }
    playSnowmanAudio('crack', 1.15);
  }

  /**
   * 推倒 / 撞击雪人（支持分部位真实结构响应）
   * @param {THREE.Vector3|null} pushDir 水平推力方向
   * @param {number} power 力度（约 0.7 ~ 1.6）
   * @param {object} opts { hitPart?: string, hitHeight?: number, forceFull?: boolean }
   */
  function knockOver(pushDir = null, power = 1.0, opts = null) {
    if (state === 'rebuilding' || state === 'collapsed') return false;

    // 计算规范化水平推进方向
    const dir = new THREE.Vector3();
    if (pushDir && ((pushDir.x || 0) * (pushDir.x || 0) + (pushDir.z || 0) * (pushDir.z || 0)) > 1e-4) {
      dir.set(pushDir.x || 0, 0, pushDir.z || 0).normalize();
    } else {
      dir.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
    }
    pushDirCurr.copy(dir);
    pushPowerCurr = Math.max(0.65, Math.min(1.65, power));

    const hitPart = opts?.hitPart || null;
    const hitHeight = typeof opts?.hitHeight === 'number' ? opts.hitHeight : null;
    const isHeadHit = !opts?.forceFull && state === 'standing' && (
      hitPart === 'Snowman_Head' || hitPart === 'Snowman_Hat' || hitPart === 'Snowman_Nose'
      || (hitHeight !== null && hitHeight > deckY + 1.24)
    ) && pushPowerCurr < 1.38;

    const base = partsByName.get('Snowman_Base');
    const torso = partsByName.get('Snowman_Torso');
    const head = partsByName.get('Snowman_Head');

    // ── 分支 A：精准打头 → 仅断颈滚落碎头，下半身稳立微晃（headless）──
    if (isHeadHit && head && torso && base) {
      state = 'headless';
      collapseElapsed = 0;
      knockCount++;
      neckBroken = false;
      waistBroken = false;
      ankleBroken = false;
      bodyWobbleT = 0.55;
      bodyWobbleAxis.set(dir.z, 0, -dir.x).normalize();

      // 保持 Base 与 Torso 冻结站立
      for (const p of [base, torso]) {
        p.body.type = CANNON.Body.STATIC;
        p.body.mass = 0;
        p.body.updateMassProperties();
      }
      // 仅唤醒 Head 沿切线滑滚坠落（零上弹！）
      head.body.type = CANNON.Body.DYNAMIC;
      head.body.mass = head.spec.mass;
      head.body.updateMassProperties();
      head.body.collisionResponse = true;
      head.body.position.set(head.restWorldPos.x, head.restWorldPos.y, head.restWorldPos.z);
      head.body.quaternion.set(head.restWorldQuat.x, head.restWorldQuat.y, head.restWorldQuat.z, head.restWorldQuat.w);
      const headSpd = 1.45 * pushPowerCurr;
      head.body.velocity.set(dir.x * headSpd, 0.22, dir.z * headSpd);
      head.body.angularVelocity.set(dir.z * 5.2, (Math.random() - 0.5) * 1.4, -dir.x * 5.2);
      head.body.wakeUp();
      breakNeckBond(0.25, true);

      const fb = '雪人的脑袋从脖子上滑落砸碎了！再推一次会彻底推塌，靠近按 E 可重堆';
      if (typeof onToast === 'function') onToast(fb);
      return true;
    }

    // ── 分支 B：完整倾倒链式坍塌（或从 headless 继续推倒残余身躯）──
    const fromHeadless = (state === 'headless');
    state = 'collapsed';
    collapseElapsed = 0;
    if (!fromHeadless) {
      knockCount++;
      fracturedCount = 0;
      neckBroken = false;
    }
    waistBroken = false;
    ankleBroken = false;
    clearStructuralJoints();
    if (fromHeadless && softScarfActive) {
      activateSoftScarf(position, dir, null, false);
    }

    // 启用三大雪球的动态结构刚体并挂载真实腰/颈粘结约束（先整体前倾失稳再逐级脆断！）
    const activeSnowballs = fromHeadless ? [base, torso] : [base, torso, head];
    for (const p of activeSnowballs) {
      if (!p || p.fractured) continue;
      p.body.type = CANNON.Body.DYNAMIC;
      p.body.mass = p.spec.mass;
      p.body.updateMassProperties();
      p.body.collisionResponse = true;
      p.body.position.set(p.restWorldPos.x, p.restWorldPos.y, p.restWorldPos.z);
      p.body.quaternion.set(p.restWorldQuat.x, p.restWorldQuat.y, p.restWorldQuat.z, p.restWorldQuat.w);
      p.body.velocity.set(0, 0, 0);
      p.body.angularVelocity.set(0, 0, 0);
      p.body.wakeUp();
    }

    // 构建腰部与颈部可断裂粘结约束，让雪人在前 0.22s 像真实重雪雕一样整体倾斜倒下
    if (base && torso && !base.fractured && !torso.fractured) {
      waistJoint = new CANNON.LockConstraint(base.body, torso.body, { maxForce: 1e5 });
      world.addConstraint(waistJoint);
    }
    if (!fromHeadless && torso && head && !torso.fractured && !head.fractured) {
      neckJoint = new CANNON.LockConstraint(torso.body, head.body, { maxForce: 6e4 });
      world.addConstraint(neckJoint);
    }

    // 施加真实倾覆力矩：底部滞后、躯干水平受推、头部因惯性绕底缘整体前倾（零向上弹飞速度！）
    const tipOmega = 2.65 * pushPowerCurr;
    const tipAxisX = dir.z;
    const tipAxisZ = -dir.x;
    if (base && !base.fractured) {
      base.body.velocity.set(dir.x * 0.42 * pushPowerCurr, 0, dir.z * 0.42 * pushPowerCurr);
      base.body.angularVelocity.set(tipAxisX * tipOmega * 0.72, 0, tipAxisZ * tipOmega * 0.72);
    }
    if (torso && !torso.fractured) {
      torso.body.velocity.set(dir.x * 1.55 * pushPowerCurr, 0.04, dir.z * 1.55 * pushPowerCurr);
      torso.body.angularVelocity.set(tipAxisX * tipOmega, (Math.random() - 0.5) * 0.6, tipAxisZ * tipOmega);
    }
    if (!fromHeadless && head && !head.fractured) {
      head.body.velocity.set(dir.x * 2.15 * pushPowerCurr, 0.06, dir.z * 2.15 * pushPowerCurr);
      head.body.angularVelocity.set(tipAxisX * tipOmega * 1.15, (Math.random() - 0.5) * 0.8, tipAxisZ * tipOmega * 1.15);
    }

    // 推击瞬间只有轻微雪尘与低沉受推闷响（真正的碎雪坍塌留到撞地那一刻！）
    spawnSnowPuffs(position.x, deckY + 1.05, position.z, 12, dir, 1.1);
    playSnowmanAudio('thud', 0.92 * pushPowerCurr);

    const fb = '雪人沉重倾斜、逐节脆断塌成满地湿雪块！靠近按 E / 点击可重堆换装';
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('snowman_knock', { keyPoint: 'snowman', fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
    return true;
  }

  function rebuild() {
    if (state !== 'collapsed' && state !== 'headless') return false;
    state = 'rebuilding';
    rebuildT = 0;
    clearStructuralJoints();

    const outfit = applySnowmanOutfit(outfitIndex + 1);

    // 记录当前所有未碎部件与激活碎块的起点位置，准备自下而上有序堆砌归位
    for (const p of parts) {
      p.body.sleep();
      p.body.collisionResponse = false;
      p.body.type = CANNON.Body.KINEMATIC;
      if (p.fractured) {
        // 已碎雪球从地面崩塌处有机膨胀升起
        p.rebuildStartPos.set(position.x + pushDirCurr.x * 0.45, deckY + 0.16, position.z + pushDirCurr.z * 0.45);
        p.rebuildStartQuat.copy(p.restWorldQuat);
        p.wrapperGlb.visible = true;
        p.wrapperProc.visible = true;
        p.wrapperGlb.scale.setScalar(0.05);
        p.wrapperProc.scale.setScalar(0.05);
      } else {
        p.rebuildStartPos.copy(p.wrapperGlb.position);
        p.rebuildStartQuat.copy(p.wrapperGlb.quaternion);
        p.wrapperGlb.visible = true;
        p.wrapperProc.visible = true;
      }
    }
    for (const rec of allChunkRecords) {
      rec.body.sleep();
      rec.body.collisionResponse = false;
      rec.body.type = CANNON.Body.KINEMATIC;
      rec.rebuildStartPos.copy(rec.wrap.position);
      rec.rebuildStartQuat.copy(rec.wrap.quaternion);
    }
    baseStumpBody.position.set(position.x, -50, position.z);
    baseStumpBody.collisionResponse = false;
    deactivateSoftScarf();

    playSnowmanAudio('rebuild', 1.0);
    const fb = `雪人重新堆好并换上新装：${outfit.label}`;
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('snowman_rebuild', { keyPoint: 'snowman', fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
    return true;
  }

  function toggleInteract(playerPos, hitInfo = null) {
    if (state === 'standing' || state === 'headless') {
      // 如果已经掉头且玩家点击底座或直接按 E 靠近且想重堆：点头部已空，若在 headless 且非雪球打击默认推倒剩余身躯；若传入 wantRebuild 则直接重堆
      if (state === 'headless' && hitInfo?.preferRebuild) {
        return rebuild();
      }
      const dir = playerPos
        ? new THREE.Vector3(position.x - playerPos.x, 0, position.z - playerPos.z)
        : null;
      const hitPart = hitInfo?.object ? resolveSnowmanPartName(hitInfo.object) : (hitInfo?.hitPart || null);
      const hitHeight = hitInfo?.point ? hitInfo.point.y : null;
      return knockOver(dir, 1.04, { hitPart, hitHeight });
    }
    if (state === 'collapsed') {
      return rebuild();
    }
    return false;
  }

  // ── 9. 每帧物理步进与视觉同步（站立及静止 5.5s 后零 CPU 占用） ──
  const _tmpV = new THREE.Vector3();
  const _tmpQ = new THREE.Quaternion();
  const _tmpUp = new THREE.Vector3();
  const _tmpPushDir = new THREE.Vector3();
  const _playerPrev = new THREE.Vector3();
  let _hasPrevPlayer = false;

  function getBodyTiltRad(body) {
    _tmpQ.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    _tmpUp.set(0, 1, 0).applyQuaternion(_tmpQ);
    return Math.acos(Math.max(-1, Math.min(1, _tmpUp.y)));
  }

  function update(dt, elapsed, playerPos = null, isSprinting = false, indoor = false) {
    const dtC = Math.min(dt, 0.05);

    // 玩家冲刺/走路撞击雪人检测
    if (playerPos && !indoor) {
      const dist = Math.hypot(playerPos.x - position.x, playerPos.z - position.z);
      nearSnowman = dist < 3.6;

      if ((state === 'standing' || state === 'headless') && _hasPrevPlayer) {
        const moveDx = playerPos.x - _playerPrev.x;
        const moveDz = playerPos.z - _playerPrev.z;
        const moveSpd = Math.hypot(moveDx, moveDz) / Math.max(dtC, 0.008);
        const hitRadius = isSprinting ? 1.22 : 0.94;
        if (dist < hitRadius && moveSpd > 1.75) {
          _tmpPushDir.set(position.x - playerPos.x, 0, position.z - playerPos.z);
          knockOver(_tmpPushDir, isSprinting ? 1.38 : 0.96, { forceFull: true });
        }
      }
      _playerPrev.set(playerPos.x, playerPos.y, playerPos.z);
      _hasPrevPlayer = true;
    } else {
      nearSnowman = false;
    }

    if (state === 'collapsed' || state === 'headless') {
      collapseElapsed += dtC;
      // 最多步进 5.8 秒后全量休眠
      if (collapseElapsed < 5.8) {
        world.step(1 / 60, dtC, 4);
      }

      const base = partsByName.get('Snowman_Base');
      const torso = partsByName.get('Snowman_Torso');
      const head = partsByName.get('Snowman_Head');

      // headless 状态下让留存的下半身呈现真实的弹性阻尼微晃
      if (state === 'headless' && bodyWobbleT > 0) {
        bodyWobbleT = Math.max(0, bodyWobbleT - dtC);
        const wAng = Math.sin(bodyWobbleT * 26.0) * 0.065 * (bodyWobbleT / 0.55);
        _tmpQ.setFromAxisAngle(bodyWobbleAxis, wAng);
        if (torso && !torso.fractured) {
          torso.wrapperGlb.quaternion.copy(_tmpQ).multiply(torso.restWorldQuat);
          torso.wrapperProc.quaternion.copy(torso.wrapperGlb.quaternion);
          syncAttachedProps(torso);
        }
      }

      // collapsed 状态下监测结构倾角 → 依次触发真实逐级脆断！
      if (state === 'collapsed') {
        const torsoTilt = (torso && !torso.fractured) ? getBodyTiltRad(torso.body) : 1.5;
        const baseTilt = (base && !base.fractured) ? getBodyTiltRad(base.body) : 1.5;

        // 1) 倾角 > 16° 或 0.16s：颈部率先受剪力脆断
        if (!neckBroken && (torsoTilt > 0.28 || collapseElapsed > 0.16)) {
          breakNeckBond(0.55 * pushPowerCurr);
        }
        // 2) 倾角 > 28° 或 0.28s：腰部粘结脆断
        if (!waistBroken && (torsoTilt > 0.48 || collapseElapsed > 0.28)) {
          breakWaistBond();
        }
        // 3) 底座倾角 > 26° 或 0.34s：脚踝处剪断 → 原地留 Base_Stump 残茬，上半截碎成 6 块 Voronoi 湿雪块垮塌！
        if (!ankleBroken && base && !base.fractured && (baseTilt > 0.44 || collapseElapsed > 0.34)) {
          ankleBroken = true;
          fractureSnowball(base, 1.95 * pushPowerCurr);
        }
      }

      // 同步未破碎雪球与已释放配饰，并执行贴地兜底破碎判定
      for (const p of parts) {
        if (p.fractured) continue;
        if (p.spec.isSnowball) {
          if (state === 'headless' && p.spec.name !== 'Snowman_Head') continue;
          // 兜底：若躯干或头部倾倒后低至贴地（或翻滚超过 0.72s），立刻碎裂成 Voronoi 湿雪块堆
          if ((collapseElapsed > 0.42 && p.body.position.y < deckY + p.spec.radius + 0.14) || collapseElapsed > 1.05) {
            fractureSnowball(p, 2.0);
            continue;
          }
          p.wrapperGlb.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
          p.wrapperGlb.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
          p.wrapperProc.position.copy(p.wrapperGlb.position);
          p.wrapperProc.quaternion.copy(p.wrapperGlb.quaternion);
          syncAttachedProps(p);
        } else if (p.released) {
          if (p.spec.name === 'Snowman_Scarf' && softScarfActive) continue;
          p.wrapperGlb.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
          p.wrapperGlb.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
          p.wrapperProc.position.copy(p.wrapperGlb.position);
          p.wrapperProc.quaternion.copy(p.wrapperGlb.quaternion);
        }
      }

      // 同步 18 块 Voronoi 湿雪块位姿（并加严防穿透弹飞的速度硬钳制）
      for (const rec of allChunkRecords) {
        if (!rec.active) continue;
        const v = rec.body.velocity;
        if (v.y > 0.55) v.y = 0.55;
        const hSpd = Math.hypot(v.x, v.z);
        if (hSpd > 2.35) {
          const s = 2.35 / hSpd;
          v.x *= s; v.z *= s;
        }
        rec.wrap.position.set(rec.body.position.x, rec.body.position.y, rec.body.position.z);
        rec.wrap.quaternion.set(rec.body.quaternion.x, rec.body.quaternion.y, rec.body.quaternion.z, rec.body.quaternion.w);
      }

      // 更新 6 节软体围巾实时织物蒙皮
      if (softScarfActive && collapseElapsed < 5.8) {
        updateSoftScarfMesh();
      }

      // 坍塌粗粝雪床平滑隆起
      for (const m of moundPool) {
        if (!m.active || m.grow >= 1) continue;
        m.grow = Math.min(1, m.grow + dtC * 3.0);
        const k = 1 - Math.pow(1 - m.grow, 3);
        m.mesh.scale.set(m.targetScaleXZ * (0.25 + 0.75 * k), m.targetScaleY * (0.20 + 0.80 * k), m.targetScaleXZ * (0.25 + 0.75 * k));
      }
    } else if (state === 'rebuilding') {
      // 有机分层复原：先收拢地面碎块聚合成底座(0~0.48) → 叠躯干(0.24~0.72) → 落头戴帽系围巾(0.48~1.0)
      rebuildT += dtC / 1.25;
      const t = Math.min(1, rebuildT);

      // 碎雪块迅速向各自母球归位并缩融消失
      const chunkT = Math.min(1, t / 0.58);
      const chunkEase = chunkT * chunkT * (3 - 2 * chunkT);
      for (const rec of allChunkRecords) {
        if (!rec.active) continue;
        const host = partsByName.get(rec.tier === 'base' ? 'Snowman_Base' : (rec.tier === 'torso' ? 'Snowman_Torso' : 'Snowman_Head'));
        const target = host ? host.restWorldPos : new THREE.Vector3(position.x, deckY + 0.5, position.z);
        _tmpV.lerpVectors(rec.rebuildStartPos, target, chunkEase);
        _tmpV.y += Math.sin(chunkT * Math.PI) * 0.25;
        rec.wrap.position.copy(_tmpV);
        rec.wrap.scale.setScalar(Math.max(0.001, 1 - chunkEase));
        if (chunkT >= 1) {
          rec.active = false;
          rec.wrap.visible = false;
          rec.wrap.scale.setScalar(1);
        }
      }

      // 残雪墩与雪床柔和收缩融入底座
      if (baseStumpActive) {
        const invS = Math.max(0.001, 1 - Math.min(1, t / 0.45));
        stumpHolder.scale.set(1, invS, 1);
        if (t >= 0.45) {
          baseStumpActive = false;
          stumpHolder.visible = false;
          stumpHolder.scale.setScalar(1);
        }
      }
      for (const m of moundPool) {
        if (!m.active) continue;
        const inv = Math.max(0.001, 1 - t);
        m.mesh.scale.set(m.targetScaleXZ * inv, m.targetScaleY * inv, m.targetScaleXZ * inv);
        if (t >= 1) { m.active = false; m.mesh.visible = false; }
      }

      // 8 部件自下而上依次成形落座
      const phaseWindows = {
        Snowman_Base: [0.05, 0.52],
        Snowman_Torso: [0.25, 0.72],
        Snowman_ArmL: [0.35, 0.78],
        Snowman_ArmR: [0.35, 0.78],
        Snowman_Scarf: [0.42, 0.84],
        Snowman_Head: [0.46, 0.88],
        Snowman_Nose: [0.56, 0.94],
        Snowman_Hat: [0.62, 1.00],
      };
      for (const p of parts) {
        const [t0, t1] = phaseWindows[p.spec.name] || [0.1, 0.9];
        const lt = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
        const ease = lt * lt * (3 - 2 * lt);
        const arc = Math.sin(lt * Math.PI) * 0.36;
        _tmpV.lerpVectors(p.rebuildStartPos, p.restWorldPos, ease);
        _tmpV.y += arc;
        _tmpQ.copy(p.rebuildStartQuat).slerp(p.restWorldQuat, ease);
        p.wrapperGlb.position.copy(_tmpV);
        p.wrapperGlb.quaternion.copy(_tmpQ);
        p.wrapperProc.position.copy(_tmpV);
        p.wrapperProc.quaternion.copy(_tmpQ);
        const sc = p.fractured ? Math.max(0.02, ease) : 1.0;
        p.wrapperGlb.scale.setScalar(sc);
        p.wrapperProc.scale.setScalar(sc);
      }

      if (t >= 1) {
        state = 'standing';
        fracturedCount = 0;
        neckBroken = false;
        waistBroken = false;
        ankleBroken = false;
        for (const p of parts) {
          p.fractured = false;
          p.released = false;
          p.wrapperGlb.visible = true;
          p.wrapperProc.visible = true;
          p.wrapperGlb.position.copy(p.restWorldPos);
          p.wrapperGlb.quaternion.copy(p.restWorldQuat);
          p.wrapperGlb.scale.set(1, 1, 1);
          p.wrapperProc.position.copy(p.restWorldPos);
          p.wrapperProc.quaternion.copy(p.restWorldQuat);
          p.wrapperProc.scale.set(1, 1, 1);
          p.body.type = CANNON.Body.DYNAMIC;
          p.body.mass = p.spec.mass;
          p.body.updateMassProperties();
          p.body.collisionResponse = true;
          p.body.position.set(p.restWorldPos.x, p.restWorldPos.y, p.restWorldPos.z);
          p.body.quaternion.set(p.restWorldQuat.x, p.restWorldQuat.y, p.restWorldQuat.z, p.restWorldQuat.w);
          p.body.velocity.set(0, 0, 0);
          p.body.angularVelocity.set(0, 0, 0);
          p.body.sleep();
        }
        dustInst.visible = false;
        for (const c of dustItems) c.active = false;
      }
    }

    // 更新细碎雪屑颗粒
    if (dustInst.visible) {
      let anyMoving = false;
      for (let i = 0; i < DUST_COUNT; i++) {
        const c = dustItems[i];
        if (!c.active) {
          _cm4.compose(_cp.set(0, -999, 0), _cq.identity(), _cs.set(0, 0, 0));
          dustInst.setMatrixAt(i, _cm4);
          continue;
        }
        if (!c.settled) {
          anyMoving = true;
          c.vy -= 11.4 * dtC;
          c.x += c.vx * dtC; c.y += c.vy * dtC; c.z += c.vz * dtC;
          c.rx += c.vrx * dtC; c.ry += c.vry * dtC; c.rz += c.vrz * dtC;
          const floorY = deckY + 0.022 * c.scale;
          if (c.y <= floorY) {
            c.y = floorY;
            c.vy *= -0.05; // 几乎零弹跳
            c.vx *= 0.25; c.vz *= 0.25;
            if (Math.abs(c.vy) < 0.14 && Math.hypot(c.vx, c.vz) < 0.15) c.settled = true;
          }
        }
        _cp.set(c.x, c.y, c.z);
        _ce.set(c.rx, c.ry, c.rz);
        _cq.setFromEuler(_ce);
        _cs.set(c.scale, c.settled ? c.scale * 0.58 : c.scale, c.scale);
        _cm4.compose(_cp, _cq, _cs);
        dustInst.setMatrixAt(i, _cm4);
      }
      if (anyMoving || state === 'rebuilding') dustInst.instanceMatrix.needsUpdate = true;
    }

    // 更新粉雪微雾
    if (puffPoints.visible) {
      let alivePuffs = 0, maxAlpha = 0;
      for (let i = 0; i < PUFF_COUNT; i++) {
        const pf = puffs[i];
        if (!pf.active) { puffPositions[i * 3 + 1] = -999; continue; }
        pf.life += dtC;
        if (pf.life >= pf.maxLife) { pf.active = false; puffPositions[i * 3 + 1] = -999; continue; }
        alivePuffs++;
        const damp = Math.exp(-dtC * 2.1);
        pf.vx *= damp; pf.vz *= damp;
        pf.vy = pf.vy * Math.exp(-dtC * 1.6) - 0.52 * dtC;
        pf.x += pf.vx * dtC;
        pf.y = Math.max(deckY + 0.07, pf.y + pf.vy * dtC);
        pf.z += pf.vz * dtC;
        puffPositions[i * 3] = pf.x; puffPositions[i * 3 + 1] = pf.y; puffPositions[i * 3 + 2] = pf.z;
        const a = Math.sin((pf.life / pf.maxLife) * Math.PI);
        if (a > maxAlpha) maxAlpha = a;
      }
      puffGeo.attributes.position.needsUpdate = true;
      puffMat.opacity = maxAlpha * 0.54;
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
      phase: state,
      partCount: parts.length,
      hasGlb,
      fractureGlbLoaded,
      knockCount,
      fracturedCount,
      activeChunks: allChunkRecords.filter((r) => r.active).length,
      baseStumpActive,
      softScarfActive,
      neckBroken,
      waistBroken,
      ankleBroken,
      activeMounds: moundPool.filter((m) => m.active).length,
      nearSnowman,
      outfitIndex,
      outfitId: OUTFITS[outfitIndex].id,
      outfitLabel: OUTFITS[outfitIndex].label,
    }),
  };
}
