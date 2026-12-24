import * as THREE from 'three';

/**
 * 新玩法一：搓雪球投掷交互 & 北欧橡木雪球补给站 (`snowball_station.glb`)
 * - 室外任意位置按住 F 蓄力搓雪球（松开 F 抛掷），或点击雪球补给站抓雪快速体验
 * - 100% 预分配对象池（16 飞球 + 120 粒子 InstancedMesh + 10 河面涟漪环 + 12 融化雪印贴花），0 运行时显存泄漏
 * - 5 类物理命中反馈：砸倒 8 部件 cannon-es 物理雪人 / 砸木屋外墙留融化雪印 / 砸冰川河面激起水花涟漪 / 砸圣诞树抖落金粉 / 砸泰迪触发软萌彩蛋
 */

function playSnowballAudio(kind = 'throw', strength = 1.0) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__snowballAudioCtx) window.__snowballAudioCtx = new AC();
    const ctx = window.__snowballAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (kind === 'throw') {
      const len = Math.floor(ctx.sampleRate * 0.14);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI);
        d[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520 + strength * 360, now);
      bp.frequency.exponentialRampToValueAtTime(1600, now + 0.12);
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.085, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    } else if (kind === 'splat' || kind === 'cabin') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'cabin' ? 185 : 128, now);
      osc.frequency.exponentialRampToValueAtTime(46, now + 0.14);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(Math.min(0.14, 0.08 * strength), now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);

      const len = Math.floor(ctx.sampleRate * 0.16);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.3));
      const n = ctx.createBufferSource();
      n.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1250;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.065, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now);
    } else if (kind === 'splash') {
      // 清脆冰水滴“噗通”声
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.095);
      osc.frequency.exponentialRampToValueAtTime(310, now + 0.18);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (kind === 'bell' || kind === 'snowman') {
      const notes = kind === 'snowman' ? [523.25, 659.25, 783.99] : [783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        g.gain.setValueAtTime(0.001, now + i * 0.055);
        g.gain.linearRampToValueAtTime(0.065, now + i * 0.055 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.30);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.32);
      });
    } else if (kind === 'scoop') {
      const len = Math.floor(ctx.sampleRate * 0.18);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI);
        d[i] = (Math.random() * 2 - 1) * env * 0.8;
      }
      const n = ctx.createBufferSource();
      n.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 0.7;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.06, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now);
    }
  } catch (_) {}
}

/** 创建带轻微不规则凹凸纹理的雪球几何 */
function createPackedSnowballGeo(radius = 0.095) {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const bump = 1.0 + 0.075 * Math.sin(x * 38 + y * 29) * Math.cos(z * 34 - x * 21);
    pos.setXYZ(i, x * bump, y * bump, z * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 程序化雪球补给木桶兜底（用于 procedural A/B 热切换或 GLB 缺失回退） */
function buildProceduralStation(csm) {
  const g = new THREE.Group();
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x4c301c, roughness: 0.86 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.48, metalness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef5fc, roughness: 0.86 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffa030,
    emissiveIntensity: 2.6,
    roughness: 0.25,
  });
  if (csm) {
    for (const m of [oakMat, ironMat, snowMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.29, 0.76, 16), oakMat);
  barrel.position.y = 0.38;
  barrel.castShadow = false;
  barrel.receiveShadow = true;
  g.add(barrel);
  for (const hy of [0.12, 0.38, 0.66]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.018, 6, 18), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  }
  const ballGeo = createPackedSnowballGeo(0.075);
  const pile = [
    [0, 0.84, 0], [0.12, 0.78, 0.06], [-0.12, 0.78, 0.06],
    [0.06, 0.78, -0.12], [-0.08, 0.78, -0.10], [0, 0.96, 0],
  ];
  for (const [bx, by, bz] of pile) {
    const b = new THREE.Mesh(ballGeo, snowMat);
    b.position.set(bx, by, bz);
    b.castShadow = false;
    g.add(b);
  }
  const lan = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), glowMat);
  lan.position.set(-0.46, 0.56, 0);
  g.add(lan);
  return g;
}

/** 创建有机融化雪印贴花几何 */
function createSplatDecalGeo() {
  const geo = new THREE.CircleGeometry(0.24, 18);
  const pos = geo.attributes.position;
  for (let i = 1; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const a = Math.atan2(y, x);
    const lobe = 0.82 + 0.24 * Math.sin(a * 3.0 + 0.5) + 0.14 * Math.cos(a * 5.0 - 0.9);
    pos.setXY(i, x * lobe, y * lobe);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSnowballGame({
  scene,
  camera,
  heroAssets = null,
  csm = null,
  volumetricPass = null,
  islandCenter,
  islandDeckInfo,
  bridgeStart,
  bridgeEnd,
  sampleGround,
  bridgeSurfaceQuery,
  islandDeckQuery,
  waterY = 0.0,
  islandSnowman = null,
  teddyNpc = null,
  islandTree = null,
  cabin = null,
  onWaterSplash = null,
  onToast = null,
}) {
  const root = new THREE.Group();
  root.name = 'snowball-game-root';
  scene.add(root);

  // ── 1. 布置两座 3A 北欧橡木雪球补给站（河心岛入口对称位 + 木桥岸头雪径口）──
  const stationSlot = new THREE.Group();
  stationSlot.name = 'snowball-station-slot';
  const stationGlbGroup = new THREE.Group();
  stationGlbGroup.name = 'snowball-station-glb';
  const stationProcGroup = new THREE.Group();
  stationProcGroup.name = 'snowball-station-proc';
  stationSlot.add(stationGlbGroup, stationProcGroup);
  root.add(stationSlot);

  const glbSlot = heroAssets?.getSlot?.('snowball_station') || null;
  const hasGlb = !!(glbSlot && glbSlot.loaded && glbSlot.root);

  // 计算河心岛上完全避开泰迪、雪人、雪橇、长椅与拐杖糖的开阔位置
  const iX = islandCenter.x, iZ = islandCenter.z;
  const deckY = islandDeckInfo.deckY;
  const entryA = islandDeckInfo.entryAngle;
  const occupied = [
    { x: iX + 4.35, z: iZ + 3.65, r: 1.8 }, // 雪人
    { x: iX - 3.0, z: iZ + 3.4, r: 1.9 },   // 装饰雪橇
    { x: iX + 0.6, z: iZ + 5.2, r: 1.8 },   // 长椅与邮筒
    { x: iX + Math.cos(entryA + 0.44) * 5.45, z: iZ + Math.sin(entryA + 0.44) * 5.45, r: 1.8 }, // 泰迪熊
  ];
  let islandStationPos = new THREE.Vector3(iX + Math.cos(entryA - 0.50) * 5.35, deckY, iZ + Math.sin(entryA - 0.50) * 5.35);
  for (const candOff of [-0.48, -0.62, -0.38, -0.78, 0.78, 1.05]) {
    const a = entryA + candOff;
    const cx = iX + Math.cos(a) * 5.35;
    const cz = iZ + Math.sin(a) * 5.35;
    const clear = occupied.every((o) => Math.hypot(cx - o.x, cz - o.z) > o.r);
    if (clear) {
      islandStationPos.set(cx, deckY, cz);
      break;
    }
  }
  const islandStationYaw = Math.atan2(iX - islandStationPos.x, iZ - islandStationPos.z) + Math.PI;

  // 第二座补给站：木桥岸头右侧开阔雪地（与左侧指路牌形成门户对称，紧贴地面 0 悬空）
  const brDirX = (bridgeEnd.x - bridgeStart.x);
  const brDirZ = (bridgeEnd.z - bridgeStart.z);
  const brLen = Math.hypot(brDirX, brDirZ) || 1;
  const brFwdX = brDirX / brLen, brFwdZ = brDirZ / brLen;
  const brRightX = -brFwdZ, brRightZ = brFwdX;
  const shoreX = bridgeStart.x + brRightX * 2.55 - brFwdX * 1.45;
  const shoreZ = bridgeStart.z + brRightZ * 2.55 - brFwdZ * 1.45;
  const shoreY = sampleGround(shoreX, shoreZ);
  const shoreStationPos = new THREE.Vector3(shoreX, shoreY - 0.015, shoreZ);
  const shoreStationYaw = Math.atan2(-brRightX, -brRightZ) + Math.PI;

  const stationDefs = [
    { id: 'island', label: '河心岛雪球补给站', pos: islandStationPos, yaw: islandStationYaw },
    { id: 'shore',  label: '桥头雪球补给站',   pos: shoreStationPos,  yaw: shoreStationYaw },
  ];

  const stationHitMeshes = [];
  const stationLights = [];
  const hitCylGeo = new THREE.CylinderGeometry(0.56, 0.56, 1.15, 10);
  const hitCylMat = new THREE.MeshBasicMaterial({ visible: false });

  for (const st of stationDefs) {
    const proc = buildProceduralStation(csm);
    proc.position.copy(st.pos);
    proc.rotation.y = st.yaw;
    stationProcGroup.add(proc);

    // 隐形点击碰撞体
    const hit = new THREE.Mesh(hitCylGeo, hitCylMat);
    hit.position.set(st.pos.x, st.pos.y + 0.56, st.pos.z);
    hit.userData.stationId = st.id;
    root.add(hit);
    stationHitMeshes.push(hit);

    // 补给桶左侧挂灯暖光点光源 + 体积光锥
    const lx = st.pos.x - Math.cos(st.yaw) * 0.52;
    const lz = st.pos.z + Math.sin(st.yaw) * 0.52;
    const ly = st.pos.y + 0.54;
    const pl = new THREE.PointLight(0xffa442, 3.6, 10.5, 1.6);
    pl.position.set(lx, ly, lz);
    root.add(pl);
    stationLights.push({ light: pl, phase: st.id === 'island' ? 0.4 : 2.3 });

    if (volumetricPass && typeof volumetricPass.addOutdoorLightCone === 'function') {
      volumetricPass.addOutdoorLightCone({
        worldPos: new THREE.Vector3(lx, ly + 0.08, lz),
        height: 1.05,
        topRadius: 0.08,
        bottomRadius: 0.62,
        color: 0xffb460,
        intensity: 0.18,
        softRadius: 0.55,
      });
    }
  }

  let mountedStationSrcRoot = null;
  const mountStationsGlb = (glbRoot) => {
    if (!glbRoot || mountedStationSrcRoot === glbRoot) return;
    mountedStationSrcRoot = glbRoot;
    stationGlbGroup.clear();
    for (const st of stationDefs) {
      const cloned = glbRoot.clone(true);
      cloned.position.copy(st.pos);
      cloned.rotation.y = st.yaw;
      stationGlbGroup.add(cloned);
    }
  };
  if (hasGlb) mountStationsGlb(glbSlot.root);

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('snowball_station', {
      proceduralGroup: stationProcGroup,
      glbGroup: stationGlbGroup,
      attachRoot: false,
      onLoaded: (r) => mountStationsGlb(r),
    });
  } else {
    stationGlbGroup.visible = hasGlb;
    stationProcGroup.visible = !hasGlb;
  }

  // ── 2. 第一人称蓄力手持雪球 + 极简磨砂玻璃蓄力条 HUD ──
  const snowballGeo = createPackedSnowballGeo(0.095);
  const snowballMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f7ff,
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xd2e8ff),
  });
  if (csm) {
    try { csm.setupMaterial(snowballMat); } catch (_) {}
  }

  const heldSnowball = new THREE.Mesh(snowballGeo, snowballMat);
  heldSnowball.name = 'fp-held-snowball';
  heldSnowball.visible = false;
  heldSnowball.position.set(0.34, -0.26, -0.58);
  camera.add(heldSnowball);

  // 动态创建磨砂冰蓝蓄力条 HUD（零侵入 index.html）
  const hudEl = document.createElement('div');
  hudEl.id = 'snowball-charge-hud';
  hudEl.style.cssText = [
    'position:fixed', 'left:50%', 'bottom:118px', 'transform:translateX(-50%) translateY(8px)',
    'z-index:26', 'pointer-events:none', 'opacity:0', 'transition:opacity 0.16s ease, transform 0.16s ease',
    'padding:8px 16px', 'border-radius:999px', 'background:rgba(12,24,42,0.72)',
    'backdrop-filter:blur(10px)', 'border:1px solid rgba(186,222,255,0.38)',
    'box-shadow:0 8px 24px rgba(0,0,0,0.32)', 'color:#e8f4ff', 'font-size:13px',
    'display:flex', 'align-items:center', 'gap:10px', 'white-space:nowrap',
  ].join(';');
  hudEl.innerHTML =
    '<span>❄️ 蓄力搓雪球</span>' +
    '<div style="width:118px;height:6px;border-radius:99px;background:rgba(255,255,255,0.16);overflow:hidden;">' +
      '<div id="snowball-charge-fill" style="width:0%;height:100%;border-radius:99px;background:linear-gradient(90deg,#9bd4ff,#ffffff);transition:width 0.04s linear;"></div>' +
    '</div>' +
    '<span style="opacity:0.78;font-size:12px;">松开 F 投掷</span>';
  document.body.appendChild(hudEl);
  const chargeFillEl = hudEl.querySelector('#snowball-charge-fill');

  // ── 3. 零分配对象池：16 飞球 + 120 粒子 + 10 水面涟漪 + 12 融化雪印贴花 ──
  const MAX_BALLS = 16;
  const balls = [];
  for (let i = 0; i < MAX_BALLS; i++) {
    const mesh = new THREE.Mesh(snowballGeo, snowballMat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.visible = false;
    root.add(mesh);
    balls.push({
      mesh,
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      age: 0,
      power: 0.5,
      trailTimer: 0,
    });
  }

  // 120 颗多色撞击粒子池（雪花碎块 / 冰河水花 / 圣诞树金粉）
  const MAX_PARTS = 120;
  const partGeo = new THREE.DodecahedronGeometry(0.044, 0);
  const partMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.05,
  });
  const partInst = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTS);
  partInst.visible = false;
  partInst.frustumCulled = false;
  root.add(partInst);
  const parts = [];
  for (let i = 0; i < MAX_PARTS; i++) {
    parts.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, scale: 1 });
  }
  const _pm4 = new THREE.Matrix4();
  const _pq = new THREE.Quaternion();
  const _pp = new THREE.Vector3();
  const _ps = new THREE.Vector3();
  const _pcol = new THREE.Color();
  let partCursor = 0;

  function spawnBurst(pos, count = 22, { speed = 3.6, colorHex = 0xeff6ff, upBoost = 1.6, scale = 1.0, life = 0.9 } = {}) {
    _pcol.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const p = parts[partCursor];
      partCursor = (partCursor + 1) % MAX_PARTS;
      const a = Math.random() * Math.PI * 2;
      const spd = (0.28 + Math.random() * 0.85) * speed;
      p.active = true;
      p.x = pos.x + (Math.random() - 0.5) * 0.14;
      p.y = pos.y + (Math.random() - 0.5) * 0.14;
      p.z = pos.z + (Math.random() - 0.5) * 0.14;
      p.vx = Math.cos(a) * spd;
      p.vy = upBoost * (0.45 + Math.random() * 0.95);
      p.vz = Math.sin(a) * spd;
      p.life = 0;
      p.maxLife = life * (0.65 + Math.random() * 0.55);
      p.scale = scale * (0.55 + Math.random() * 0.95);
      partInst.setColorAt(partCursor === 0 ? MAX_PARTS - 1 : partCursor - 1, _pcol);
    }
    if (partInst.instanceColor) partInst.instanceColor.needsUpdate = true;
    partInst.visible = true;
  }

  // 10 个河面扩散涟漪环
  const MAX_RIPPLES = 10;
  const rippleGeo = new THREE.RingGeometry(0.18, 0.25, 28);
  rippleGeo.rotateX(-Math.PI / 2);
  const ripples = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xd8f0ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    root.add(mesh);
    ripples.push({ mesh, mat, active: false, age: 0, maxAge: 1.45 });
  }
  let rippleCursor = 0;
  function spawnRipple(x, z) {
    for (let k = 0; k < 2; k++) {
      const rp = ripples[rippleCursor];
      rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
      rp.active = true;
      rp.age = -k * 0.18;
      rp.maxAge = 1.45;
      rp.mesh.position.set(x, waterY + 0.035, z);
      rp.mesh.scale.setScalar(0.35);
      rp.mesh.visible = true;
      rp.mat.opacity = 0;
    }
  }

  // 12 个木屋外墙/窗户融化雪印贴花
  const MAX_DECALS = 12;
  const decalGeo = createSplatDecalGeo();
  const decals = [];
  for (let i = 0; i < MAX_DECALS; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf0f6ff,
      roughness: 0.86,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    const mesh = new THREE.Mesh(decalGeo, mat);
    mesh.visible = false;
    root.add(mesh);
    decals.push({ mesh, mat, active: false, age: 0, maxAge: 16.0, baseScale: 1.0 });
  }
  let decalCursor = 0;
  const _nrmQ = new THREE.Quaternion();
  const _zAxis = new THREE.Vector3(0, 0, 1);
  function spawnWallDecal(hitPoint, outwardNormal) {
    const dc = decals[decalCursor];
    decalCursor = (decalCursor + 1) % MAX_DECALS;
    dc.active = true;
    dc.age = 0;
    dc.baseScale = 0.85 + Math.random() * 0.45;
    dc.mesh.position.copy(hitPoint).addScaledVector(outwardNormal, 0.03);
    _nrmQ.setFromUnitVectors(_zAxis, outwardNormal);
    dc.mesh.quaternion.copy(_nrmQ);
    dc.mesh.rotateZ(Math.random() * Math.PI * 2);
    dc.mesh.scale.setScalar(dc.baseScale);
    dc.mat.opacity = 0.92;
    dc.mesh.visible = true;
  }

  // ── 4. 统计与投掷逻辑 ──
  const stats = {
    totalThrown: 0,
    hits: { snowman: 0, teddy: 0, tree: 0, cabin: 0, water: 0, ground: 0 },
  };
  let charging = false;
  let chargeTime = 0;
  let nearStation = null;
  let teddyJiggle = 0;
  let ballCursor = 0;

  const _camFwd = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _spawnPos = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _cabinLocal = new THREE.Vector3();
  const _cabinLocalPrev = new THREE.Vector3();
  const _cabinNrm = new THREE.Vector3();

  function throwSnowball({ power = 0.55, origin = null, dir = null } = {}) {
    const b = balls[ballCursor];
    ballCursor = (ballCursor + 1) % MAX_BALLS;
    const pClamped = Math.max(0.15, Math.min(1.0, power));

    if (origin && dir) {
      b.pos.set(origin.x, origin.y, origin.z);
      _dir.set(dir.x, dir.y, dir.z).normalize();
    } else {
      camera.getWorldDirection(_camFwd).normalize();
      _camRight.crossVectors(_camFwd, camera.up).normalize();
      _camUp.crossVectors(_camRight, _camFwd).normalize();
      _spawnPos.copy(camera.position)
        .addScaledVector(_camFwd, 0.65)
        .addScaledVector(_camRight, 0.24)
        .addScaledVector(_camUp, -0.14);
      b.pos.copy(_spawnPos);
      // 略微向上抬角 5.5° 让抛物线手感自然顺滑
      _dir.copy(_camFwd).addScaledVector(_camUp, 0.095).normalize();
    }

    const speed = 15.5 + pClamped * 18.5;
    b.vel.copy(_dir).multiplyScalar(speed);
    b.spin.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    b.active = true;
    b.age = 0;
    b.power = pClamped;
    b.trailTimer = 0;
    b.mesh.position.copy(b.pos);
    b.mesh.scale.setScalar(0.88 + pClamped * 0.28);
    b.mesh.visible = true;

    stats.totalThrown += 1;
    playSnowballAudio('throw', pClamped);
    return true;
  }

  function startCharge() {
    if (charging) return;
    charging = true;
    chargeTime = 0;
    heldSnowball.visible = true;
    hudEl.style.opacity = '1';
    hudEl.style.transform = 'translateX(-50%) translateY(0px)';
    playSnowballAudio('scoop', 0.8);
  }

  function releaseCharge() {
    if (!charging) return false;
    const p = Math.min(1.0, 0.25 + chargeTime * 0.85);
    charging = false;
    chargeTime = 0;
    heldSnowball.visible = false;
    hudEl.style.opacity = '0';
    hudEl.style.transform = 'translateX(-50%) translateY(8px)';
    return throwSnowball({ power: p });
  }

  function cancelCharge() {
    if (!charging) return;
    charging = false;
    chargeTime = 0;
    heldSnowball.visible = false;
    hudEl.style.opacity = '0';
  }

  function interactStation() {
    playSnowballAudio('scoop', 1.1);
    const fallback = '❄️ 从补给桶抓起满满一把松软雪球！按住 F 蓄力抛掷（可砸雪人、河面、圣诞树或木屋）';
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('snowball_pick', { fallback });
    } else if (typeof onToast === 'function') {
      onToast(fallback);
    }
    // 点击补给桶直接顺手抛出一颗或提示，这里给个轻盈小抛体验
    return true;
  }

  // ── 5. 每帧物理模拟与 5 类目标命中判定 ──
  const _prevPos = new THREE.Vector3();
  const _invCabin = new THREE.Matrix4();
  const _cabinNrmMat = new THREE.Matrix3();

  function update(dt, elapsed, { playerPos, indoor = false, windStrength = 0.5 } = {}) {
    const dtC = Math.min(dt, 0.05);

    // 挂灯微弱摇曳呼吸感
    for (const sl of stationLights) {
      sl.light.intensity = 3.4 + 0.45 * Math.sin(elapsed * 4.8 + sl.phase) + 0.22 * Math.sin(elapsed * 11.3 + sl.phase);
    }

    if (indoor) {
      cancelCharge();
      nearStation = null;
      return;
    }

    // 近身补给站检测
    nearStation = null;
    if (playerPos) {
      for (const st of stationDefs) {
        if (Math.hypot(playerPos.x - st.pos.x, playerPos.z - st.pos.z) < 2.8) {
          nearStation = st;
          break;
        }
      }
    }

    // 蓄力手持雪球动画
    if (charging) {
      chargeTime = Math.min(1.05, chargeTime + dtC);
      const pct = Math.min(100, Math.round((chargeTime / 0.95) * 100));
      if (chargeFillEl) chargeFillEl.style.width = `${pct}%`;
      const s = 0.72 + (pct / 100) * 0.44;
      const shake = (pct / 100) * 0.008;
      heldSnowball.scale.setScalar(s);
      heldSnowball.position.set(
        0.34 - (pct / 100) * 0.05 + Math.sin(elapsed * 32) * shake,
        -0.25 + (pct / 100) * 0.04 + Math.cos(elapsed * 28) * shake,
        -0.56 + (pct / 100) * 0.06,
      );
      heldSnowball.rotation.x += dtC * 5.2;
      heldSnowball.rotation.y += dtC * 3.8;
    }

    // 泰迪被砸中后的呆萌摇晃复位
    if (teddyJiggle > 0 && teddyNpc?.root) {
      teddyJiggle = Math.max(0, teddyJiggle - dtC * 2.2);
      teddyNpc.root.rotation.z = Math.sin(teddyJiggle * 26) * 0.16 * teddyJiggle;
    }

    // 预计算木屋世界逆矩阵用于精准外墙/窗户碰撞
    let hasCabinInv = false;
    if (cabin?.root) {
      cabin.root.updateWorldMatrix(true, false);
      _invCabin.copy(cabin.root.matrixWorld).invert();
      _cabinNrmMat.getNormalMatrix(cabin.root.matrixWorld);
      hasCabinInv = true;
    }

    // 步进所有飞行中的雪球
    for (let i = 0; i < MAX_BALLS; i++) {
      const b = balls[i];
      if (!b.active) continue;
      b.age += dtC;
      if (b.age > 5.5) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      _prevPos.copy(b.pos);
      // 重力 + 山谷微风偏移
      b.vel.y -= 13.8 * dtC;
      b.vel.x -= windStrength * 0.45 * dtC;
      b.pos.addScaledVector(b.vel, dtC);
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += b.spin.x * dtC;
      b.mesh.rotation.y += b.spin.y * dtC;
      b.mesh.rotation.z += b.spin.z * dtC;

      // 飞行途中细腻雪尘尾迹
      b.trailTimer += dtC;
      if (b.trailTimer > 0.045) {
        b.trailTimer = 0;
        spawnBurst(b.pos, 1, { speed: 0.35, colorHex: 0xe6f2ff, upBoost: 0.25, scale: 0.42, life: 0.35 });
      }

      let hit = false;

      // 目标 1：河心岛 8 部件真实物理雪人
      if (islandSnowman && !hit) {
        const smPos = islandSnowman.position;
        const dx = b.pos.x - smPos.x;
        const dy = b.pos.y - (smPos.y + 0.98);
        const dz = b.pos.z - smPos.z;
        if (dx * dx + dz * dz < 0.78 * 0.78 && Math.abs(dy) < 1.08) {
          hit = true;
          stats.hits.snowman += 1;
          const smSt = islandSnowman.getState().state;
          if (smSt === 'standing' || smSt === 'headless') {
            islandSnowman.knockOver(b.vel, 1.02 + b.power * 0.45, { hitHeight: b.pos.y });
            playSnowballAudio('snowman', 1.15);
            const afterSt = islandSnowman.getState().state;
            const fallback = afterSt === 'headless'
              ? '正中雪人脑袋！雪人断颈掉头砸碎在甲板上'
              : '正中雪人！湿雪结构受创前倾崩塌成满地碎雪块';
            if (window.__story?.isEnabled?.()) {
              window.__story.trigger('snowball_hit_snowman', { keyPoint: 'snowman', fallback });
            } else if (typeof onToast === 'function') {
              onToast(fallback);
            }
          } else {
            playSnowballAudio('splat', 1.0);
          }
          spawnBurst(b.pos, 32, { speed: 4.5, colorHex: 0xf4f9ff, upBoost: 2.2, scale: 1.1, life: 1.0 });
        }
      }

      // 目标 2：河心岛 3D 泰迪熊 NPC
      if (teddyNpc && !hit) {
        const tp = teddyNpc.position;
        const dx = b.pos.x - tp.x;
        const dy = b.pos.y - (tp.y + 0.65);
        const dz = b.pos.z - tp.z;
        if (dx * dx + dz * dz < 0.65 * 0.65 && Math.abs(dy) < 0.72) {
          hit = true;
          stats.hits.teddy += 1;
          teddyJiggle = 1.0;
          spawnBurst(b.pos, 22, { speed: 3.2, colorHex: 0xf4f8ff, upBoost: 1.8, scale: 0.9 });
          playSnowballAudio('bell', 0.9);
          const fallback = '🐻 泰迪抱着毛绒耳朵缩头：“哎呀！冰凉冰凉的，别砸我的红鼻头呀！”';
          if (window.__story?.isEnabled?.()) {
            window.__story.trigger('snowball_hit_teddy', { fallback });
          } else if (typeof onToast === 'function') {
            onToast(fallback);
          }
        }
      }

      // 目标 3：河心星云圣诞树
      if (islandTree && !hit) {
        const dx = b.pos.x - iX;
        const dz = b.pos.z - iZ;
        const relY = b.pos.y - deckY;
        const coneR = Math.max(0.45, 2.35 * (1.0 - relY / 7.4));
        if (relY > 0.45 && relY < 7.2 && Math.hypot(dx, dz) < coneR) {
          hit = true;
          stats.hits.tree += 1;
          islandTree.nudgeSpin?.(1.15);
          spawnBurst(b.pos, 28, { speed: 3.8, colorHex: 0xffd878, upBoost: 2.0, scale: 0.95, life: 1.15 });
          playSnowballAudio('bell', 1.05);
          const fallback = '🎄 雪球晃动了星云圣诞树，抖落漫天金色星尘！';
          if (window.__story?.isEnabled?.()) {
            window.__story.trigger('snowball_hit_tree', { fallback });
          } else if (typeof onToast === 'function') {
            onToast(fallback);
          }
        }
      }

      // 目标 4：极光木屋外墙与窗户（留下缓缓融化的白色雪印贴花）
      if (hasCabinInv && !hit) {
        _cabinLocal.copy(b.pos).applyMatrix4(_invCabin);
        if (Math.abs(_cabinLocal.x) < 3.45 && Math.abs(_cabinLocal.z) < 2.85 && _cabinLocal.y > 0.15 && _cabinLocal.y < 4.55) {
          hit = true;
          stats.hits.cabin += 1;
          _cabinLocalPrev.copy(_prevPos).applyMatrix4(_invCabin);
          // 依据局部坐标占比决定最近外墙面法线
          const rx = Math.abs(_cabinLocalPrev.x) / 3.45;
          const rz = Math.abs(_cabinLocalPrev.z) / 2.85;
          if (rx > rz) {
            _cabinNrm.set(_cabinLocalPrev.x >= 0 ? 1 : -1, 0, 0);
          } else {
            _cabinNrm.set(0, 0, _cabinLocalPrev.z >= 0 ? 1 : -1);
          }
          _cabinNrm.applyMatrix3(_cabinNrmMat).normalize();
          spawnWallDecal(b.pos, _cabinNrm);
          spawnBurst(b.pos, 24, { speed: 3.4, colorHex: 0xf2f8ff, upBoost: 1.4, scale: 0.95 });
          playSnowballAudio('cabin', 1.1);
          const fallback = '🏡 啪叽！一团松软的雪花贴在了木屋墙面上！';
          if (window.__story?.isEnabled?.()) {
            window.__story.trigger('snowball_hit_cabin', { fallback });
          } else if (typeof onToast === 'function') {
            onToast(fallback);
          }
        }
      }

      // 目标 5：冰川河面 / 木桥 / 河心甲板 / 雪谷地形
      if (!hit) {
        const bq = bridgeSurfaceQuery ? bridgeSurfaceQuery(b.pos.x, b.pos.z) : null;
        const dq = islandDeckQuery ? islandDeckQuery(b.pos.x, b.pos.z) : null;
        const gy = sampleGround ? sampleGround(b.pos.x, b.pos.z) : 0;

        if (dq && b.pos.y <= dq.y + 0.08 && _prevPos.y >= dq.y - 0.15) {
          hit = true;
          stats.hits.ground += 1;
          b.pos.y = dq.y + 0.06;
          spawnBurst(b.pos, 22, { speed: 3.1, colorHex: 0xf0f6ff, upBoost: 1.5, scale: 0.9 });
          playSnowballAudio('splat', 0.95);
        } else if (bq && b.pos.y <= bq.y + 0.08 && _prevPos.y >= bq.y - 0.15) {
          hit = true;
          stats.hits.ground += 1;
          b.pos.y = bq.y + 0.06;
          spawnBurst(b.pos, 22, { speed: 3.1, colorHex: 0xf0f6ff, upBoost: 1.5, scale: 0.9 });
          playSnowballAudio('splat', 0.95);
        } else if (gy < waterY - 0.05 && b.pos.y <= waterY + 0.04) {
          // 命中冰川河水！激起水花 + 扩散涟漪环
          hit = true;
          stats.hits.water += 1;
          b.pos.y = waterY + 0.04;
          spawnRipple(b.pos.x, b.pos.z);
          spawnBurst(b.pos, 28, { speed: 2.8, colorHex: 0xbce6ff, upBoost: 3.3, scale: 0.85, life: 0.95 });
          playSnowballAudio('splash', 1.1);
          if (window.__story?.isEnabled?.()) {
            window.__story.trigger('snowball_hit_water');
          }
          if (typeof onWaterSplash === 'function') {
            onWaterSplash(b.pos, b.power);
          }
        } else if (b.pos.y <= gy + 0.06) {
          hit = true;
          stats.hits.ground += 1;
          b.pos.y = gy + 0.05;
          spawnBurst(b.pos, 24, { speed: 3.2, colorHex: 0xf2f8ff, upBoost: 1.7, scale: 0.95 });
          playSnowballAudio('splat', 0.9);
        }
      }

      if (hit) {
        b.active = false;
        b.mesh.visible = false;
      }
    }

    // 更新撞击粒子池
    if (partInst.visible) {
      let alive = 0;
      for (let i = 0; i < MAX_PARTS; i++) {
        const p = parts[i];
        if (!p.active) {
          _pm4.compose(_pp.set(0, -999, 0), _pq.identity(), _ps.set(0, 0, 0));
          partInst.setMatrixAt(i, _pm4);
          continue;
        }
        p.life += dtC;
        if (p.life >= p.maxLife) {
          p.active = false;
          _pm4.compose(_pp.set(0, -999, 0), _pq.identity(), _ps.set(0, 0, 0));
          partInst.setMatrixAt(i, _pm4);
          continue;
        }
        alive++;
        p.vy -= 9.6 * dtC;
        p.x += p.vx * dtC;
        p.y += p.vy * dtC;
        p.z += p.vz * dtC;
        const fade = 1.0 - (p.life / p.maxLife);
        const s = p.scale * fade;
        _pm4.compose(_pp.set(p.x, p.y, p.z), _pq.identity(), _ps.set(s, s, s));
        partInst.setMatrixAt(i, _pm4);
      }
      partInst.instanceMatrix.needsUpdate = true;
      if (alive === 0) partInst.visible = false;
    }

    // 更新冰川河面扩散涟漪
    for (const rp of ripples) {
      if (!rp.active) continue;
      rp.age += dtC;
      if (rp.age < 0) continue;
      if (rp.age >= rp.maxAge) {
        rp.active = false;
        rp.mesh.visible = false;
        continue;
      }
      const u = rp.age / rp.maxAge;
      const ease = 1 - Math.pow(1 - u, 2.2);
      rp.mesh.scale.setScalar(0.45 + ease * 5.4);
      rp.mat.opacity = (1 - u) * 0.62;
    }

    // 更新木屋外墙融化雪印贴花
    for (const dc of decals) {
      if (!dc.active) continue;
      dc.age += dtC;
      if (dc.age >= dc.maxAge) {
        dc.active = false;
        dc.mesh.visible = false;
        continue;
      }
      if (dc.age > dc.maxAge * 0.55) {
        const meltU = (dc.age - dc.maxAge * 0.55) / (dc.maxAge * 0.45);
        dc.mat.opacity = (1 - meltU) * 0.92;
        dc.mesh.scale.setScalar(dc.baseScale * (1 - meltU * 0.45));
      }
    }
  }

  return {
    root,
    stationHitMeshes,
    startCharge,
    releaseCharge,
    cancelCharge,
    throwSnowball,
    interactStation,
    update,
    isCharging: () => charging,
    getNearStation: () => nearStation,
    getStationPositions: () => stationDefs.map((s) => ({
      id: s.id,
      label: s.label,
      pos: [+s.pos.x.toFixed(2), +s.pos.y.toFixed(2), +s.pos.z.toFixed(2)],
    })),
    getState: () => ({
      totalThrown: stats.totalThrown,
      hits: { ...stats.hits },
      activeBalls: balls.filter((b) => b.active).length,
      activeDecals: decals.filter((d) => d.active).length,
      activeRipples: ripples.filter((r) => r.active).length,
      charging,
      charge: +Math.min(1, chargeTime / 0.95).toFixed(2),
      nearStation: nearStation ? nearStation.id : null,
      hasGlb,
      stationCount: stationDefs.length,
    }),
  };
}
