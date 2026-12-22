import * as THREE from 'three';

/**
 * 新玩法二（多款升级版）：圣诞河岸许愿灯台 & 4 款圣诞漂浮许愿河灯
 * - `wishing_stand.glb`：河岸圣诞松枝彩灯许愿灯台（古铜圣诞铃、心愿签竹篮、放灯滑道）
 * - 4 款独立 3A 精雕圣诞河灯自由选择：
 *   1. star   (`wishing_lantern.glb`)        🌟 伯利恒金星方灯
 *   2. lotus  (`wishing_lantern_lotus.glb`)  🪷 绯红鎏金莲花灯
 *   3. chalet (`wishing_lantern_chalet.glb`) 🏠 雪顶北欧小木屋灯
 *   4. dome   (`wishing_lantern_dome.glb`)   🔔 午夜星空穹顶铃灯
 * - 沿真实冰川河道 `meanderC(x)` 顺流漂远，自动绕行河心岛，支持雪球浪花推灯联动
 */

const PRESET_WISHES = [
  '圣诞快乐，愿初雪山谷暖灯常亮 🎄',
  '愿漫天极光带走今年所有烦恼 ✨',
  '岁岁常欢愉，年年皆胜意 🕯️',
  '与所爱之人共赏今冬第一场雪 ❄️',
  '愿新的一年平安喜乐、万事顺遂 🌟',
  '祝圣诞老人和泰迪熊圣诞快乐 🎁',
];

const LANTERN_VARIANTS = [
  {
    key: 'star',
    slotId: 'wishing_lantern',
    icon: '🌟',
    name: '伯利恒金星方灯',
    desc: '雕花雪花木格 · 经典暖金',
    lightColor: 0xffa43c,
    wakeColor: 0xffd798,
    accent: '#e09b38',
  },
  {
    key: 'lotus',
    slotId: 'wishing_lantern_lotus',
    icon: '🪷',
    name: '绯红鎏金莲花灯',
    desc: '磨砂红瓣金边 · 柔光绯红',
    lightColor: 0xff6248,
    wakeColor: 0xffa690,
    accent: '#d64548',
  },
  {
    key: 'chalet',
    slotId: 'wishing_lantern_chalet',
    icon: '🏠',
    name: '雪顶小木屋灯',
    desc: '圆木烟囱暖窗 · 壁炉橙光',
    lightColor: 0xff9230,
    wakeColor: 0xffcf88,
    accent: '#d27a2e',
  },
  {
    key: 'dome',
    slotId: 'wishing_lantern_dome',
    icon: '🔔',
    name: '星空穹顶铃灯',
    desc: '午夜彩玻雪橇铃 · 星辉蓝金',
    lightColor: 0x7cb8ff,
    wakeColor: 0xaad6ff,
    accent: '#4d8ce0',
  },
];

function playWishingAudio(kind = 'bell') {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__wishAudioCtx) window.__wishAudioCtx = new AC();
    const ctx = window.__wishAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (kind === 'bell') {
      const partials = [
        { f: 587.33, g: 0.11, d: 1.95 },
        { f: 1174.66, g: 0.065, d: 1.45 },
        { f: 1479.98, g: 0.042, d: 1.15 },
        { f: 2217.46, g: 0.025, d: 0.82 },
        { f: 2959.96, g: 0.015, d: 0.55 },
      ];
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.f, now);
        osc.frequency.exponentialRampToValueAtTime(p.f * 0.996, now + p.d);
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(p.g, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + p.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + p.d + 0.05);
      }
    }

    if (kind === 'bell' || kind === 'water') {
      const delay = kind === 'bell' ? 0.22 : 0.0;
      const len = Math.floor(ctx.sampleRate * 0.32);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI) * Math.exp(-i / (len * 0.55));
        d[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, now + delay);
      bp.frequency.exponentialRampToValueAtTime(340, now + delay + 0.30);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.065, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.31);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(now + delay);
    }
  } catch (_) {}
}

/** 程序化多款圣诞许愿河灯兜底（用于 procedural A/B 热切换或 GLB 缺失回退） */
function buildProceduralLantern(csm, variantKey = 'star') {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.84 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb21822, roughness: 0.42 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xdfa83c, roughness: 0.28, metalness: 0.88 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b4622, roughness: 0.82 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xecf4ff, roughness: 0.88 });
  const paperColor = variantKey === 'lotus' ? 0xff7058 : variantKey === 'dome' ? 0x6ba6ff : 0xffe8b6;
  const emitColor = variantKey === 'lotus' ? 0xff4630 : variantKey === 'dome' ? 0x4c8dff : 0xffa638;
  const paperMat = new THREE.MeshStandardMaterial({
    color: paperColor,
    emissive: emitColor,
    emissiveIntensity: 2.35,
    roughness: 0.52,
  });
  if (csm) {
    for (const m of [woodMat, redMat, goldMat, pineMat, snowMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  const raft = new THREE.Mesh(
    variantKey === 'dome' ? new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14) : new THREE.BoxGeometry(0.42, 0.04, 0.42),
    woodMat,
  );
  raft.position.y = 0.02;
  g.add(raft);

  if (variantKey === 'lotus') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pet = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.19, 5), paperMat);
      pet.position.set(Math.cos(a) * 0.11, 0.14, Math.sin(a) * 0.11);
      pet.rotation.z = -Math.cos(a) * 0.45;
      pet.rotation.x = Math.sin(a) * 0.45;
      g.add(pet);
    }
  } else if (variantKey === 'chalet') {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.20, 0.28), woodMat);
    cabin.position.y = 0.14;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.16, 4), snowMat);
    roof.position.y = 0.31;
    roof.rotation.y = Math.PI / 4;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.16), paperMat);
    win.position.y = 0.14;
    g.add(cabin, roof, win);
  } else if (variantKey === 'dome') {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 6), paperMat);
    cyl.position.y = 0.16;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), paperMat);
    dome.position.y = 0.27;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), goldMat);
    bell.position.y = 0.42;
    g.add(cyl, dome, bell);
  } else {
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 7, 16), pineMat);
    wreath.rotation.x = Math.PI / 2;
    wreath.position.y = 0.055;
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.04), redMat);
    bow.position.set(0, 0.07, 0.175);
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.30, 0.22), paperMat);
    paper.position.y = 0.21;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldMat);
    star.position.y = 0.45;
    g.add(wreath, bow, paper, star);
  }
  return g;
}

/** 程序化河岸圣诞许愿灯台兜底 */
function buildProceduralStand(csm) {
  const g = new THREE.Group();
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x4c3422, roughness: 0.86 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1a4620, roughness: 0.84 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb01a22, roughness: 0.52 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a844, roughness: 0.32, metalness: 0.86 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xff9f34,
    emissiveIntensity: 2.4,
    roughness: 0.55,
  });
  if (csm) {
    for (const m of [oakMat, pineMat, redMat, brassMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.64), oakMat);
  top.position.y = 0.78;
  top.castShadow = false;
  top.receiveShadow = true;
  g.add(top);
  for (const sx of [-0.48, 0.48]) {
    for (const sz of [-0.24, 0.24]) {
      const isPost = sx > 0 && sz < 0;
      const h = isPost ? 1.62 : 0.76;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.085, h, 0.085), oakMat);
      leg.position.set(sx, h * 0.5, sz);
      leg.castShadow = false;
      g.add(leg);
    }
  }
  const garland = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.09, 0.08), pineMat);
  garland.position.set(0, 0.72, 0.33);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.06), redMat);
  bow.position.set(0, 0.73, 0.36);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 12), brassMat);
  bell.position.set(0.46, 1.36, 0.02);
  const sample = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 0.16), glowMat);
  sample.position.set(-0.06, 0.89, -0.14);
  g.add(garland, bow, bell, sample);
  return g;
}

export function createWishingLanternSystem({
  scene,
  camera,
  heroAssets = null,
  csm = null,
  volumetricPass = null,
  bridgeStart,
  bridgeEnd,
  islandCenter,
  islandDeckInfo,
  meanderC,
  sampleGround,
  waterY = 0.0,
  onToast = null,
  onDialogToggle = null,
}) {
  const root = new THREE.Group();
  root.name = 'wishing-lanterns-root';
  scene.add(root);

  const standSlotRoot = new THREE.Group();
  standSlotRoot.name = 'wishing-stand-slot';
  const standGlbGroup = new THREE.Group();
  standGlbGroup.name = 'wishing-stand-glb';
  const standProcGroup = new THREE.Group();
  standProcGroup.name = 'wishing-stand-proc';
  standSlotRoot.add(standGlbGroup, standProcGroup);
  root.add(standSlotRoot);

  const standSlotData = heroAssets?.getSlot?.('wishing_stand') || null;
  const hasStandGlb = !!(standSlotData && standSlotData.loaded && standSlotData.root);

  // 为 4 款圣诞河灯各自建立 GLB / Procedural 双容器，100% 接入 heroAssets A/B 热切换
  const variantContainers = {};
  const variantMetaByKey = {};
  for (const v of LANTERN_VARIANTS) {
    variantMetaByKey[v.key] = v;
    const slotRec = heroAssets?.getSlot?.(v.slotId) || null;
    const hasGlb = !!(slotRec && slotRec.loaded && slotRec.root);
    const glbGroup = new THREE.Group();
    glbGroup.name = `wishing-lantern-${v.key}-glb`;
    const procGroup = new THREE.Group();
    procGroup.name = `wishing-lantern-${v.key}-proc`;
    root.add(glbGroup, procGroup);
    variantContainers[v.key] = {
      meta: v,
      hasGlb,
      srcRoot: hasGlb ? slotRec.root : null,
      glbGroup,
      procGroup,
    };
  }

  // ── 1. 自动搜索木桥岸头左侧水岸最佳平缓落位 ──
  const brDx = bridgeEnd.x - bridgeStart.x;
  const brDz = bridgeEnd.z - bridgeStart.z;
  const brLen = Math.hypot(brDx, brDz) || 1;
  const brFwdX = brDx / brLen, brFwdZ = brDz / brLen;
  const brRightX = -brFwdZ, brRightZ = brFwdX;

  let standX = bridgeStart.x - brRightX * 4.4;
  let standZ = bridgeStart.z - brRightZ * 4.4;
  let standY = sampleGround(standX, standZ);
  for (let step = 0; step < 26; step++) {
    const cx = bridgeStart.x - brRightX * 4.4 + brFwdX * (step * 0.45 - 1.2);
    const cz = bridgeStart.z - brRightZ * 4.4 + brFwdZ * (step * 0.45 - 1.2);
    const h = sampleGround(cx, cz);
    const hAhead = sampleGround(cx + brFwdX * 2.8, cz + brFwdZ * 2.8);
    if (h >= waterY + 0.14 && h <= waterY + 0.52 && hAhead < waterY - 0.10) {
      standX = cx;
      standZ = cz;
      standY = h;
      break;
    }
  }
  const standPos = new THREE.Vector3(standX, standY - 0.02, standZ);
  const standYaw = Math.atan2(brFwdX, brFwdZ);

  let launchX = standX + brFwdX * 2.6;
  let launchZ = standZ + brFwdZ * 2.6;
  for (let d = 1.6; d <= 9.0; d += 0.5) {
    const tx = standX + brFwdX * d;
    const tz = standZ + brFwdZ * d;
    if (sampleGround(tx, tz) < waterY - 0.18) {
      launchX = tx + brFwdX * 0.8;
      launchZ = tz + brFwdZ * 0.8;
      break;
    }
  }
  const launchWaterPos = new THREE.Vector3(launchX, waterY, launchZ);

  let mountedStandSrcRoot = null;
  const mountStandGlb = (glbRoot) => {
    if (!glbRoot || mountedStandSrcRoot === glbRoot) return;
    mountedStandSrcRoot = glbRoot;
    standGlbGroup.clear();
    const clonedStand = glbRoot.clone(true);
    clonedStand.position.copy(standPos);
    clonedStand.rotation.y = standYaw;
    standGlbGroup.add(clonedStand);
  };
  if (hasStandGlb) mountStandGlb(standSlotData.root);
  const procStand = buildProceduralStand(csm);
  procStand.position.copy(standPos);
  procStand.rotation.y = standYaw;
  standProcGroup.add(procStand);

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('wishing_stand', {
      proceduralGroup: standProcGroup,
      glbGroup: standGlbGroup,
      attachRoot: false,
      onLoaded: (r) => mountStandGlb(r),
    });
  } else {
    standGlbGroup.visible = hasStandGlb;
    standProcGroup.visible = !hasStandGlb;
  }

  const standHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 1.75, 1.05),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  standHitMesh.position.set(standPos.x, standPos.y + 0.86, standPos.z);
  standHitMesh.rotation.y = standYaw;
  standHitMesh.name = 'wishing-stand-hit';
  root.add(standHitMesh);

  const standLight = new THREE.PointLight(0xffaa48, 4.6, 13.5, 1.5);
  standLight.position.set(standPos.x, standPos.y + 1.18, standPos.z);
  root.add(standLight);
  if (volumetricPass && typeof volumetricPass.addOutdoorLightCone === 'function') {
    volumetricPass.addOutdoorLightCone({
      worldPos: new THREE.Vector3(standPos.x, standPos.y + 1.32, standPos.z),
      height: 1.45,
      topRadius: 0.14,
      bottomRadius: 0.92,
      color: 0xffb862,
      intensity: 0.20,
      softRadius: 0.72,
    });
  }

  // ── 2. 漂浮圣诞许愿河灯对象池（14 盏，每盏零分配预挂载 4 款形态）──
  const MAX_LANTERNS = 14;
  const lanterns = [];

  const dynamicLights = [];
  for (let i = 0; i < 4; i++) {
    const pl = new THREE.PointLight(0xffa43c, 0, 12.5, 1.6);
    pl.visible = false;
    root.add(pl);
    dynamicLights.push(pl);
  }

  const ringGeo = new THREE.RingGeometry(0.26, 0.34, 24);
  ringGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < MAX_LANTERNS; i++) {
    const variants = {};
    for (const v of LANTERN_VARIANTS) {
      const vc = variantContainers[v.key];
      const glbWrap = new THREE.Group();
      glbWrap.visible = false;
      if (vc.hasGlb && vc.srcRoot) {
        glbWrap.add(vc.srcRoot.clone(true));
      }
      vc.glbGroup.add(glbWrap);

      const procWrap = new THREE.Group();
      procWrap.visible = false;
      procWrap.add(buildProceduralLantern(csm, v.key));
      vc.procGroup.add(procWrap);

      variants[v.key] = { glbWrap, procWrap };
    }

    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xffd798,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const wakeMesh = new THREE.Mesh(ringGeo, wakeMat);
    wakeMesh.visible = false;
    root.add(wakeMesh);

    lanterns.push({
      id: i,
      active: false,
      variantKey: 'star',
      variants,
      wakeMesh,
      wakeMat,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      yaw: 0,
      spinVel: 0,
      bobPhase: i * 1.37,
      bobAmpBoost: 0,
      tiltX: 0,
      tiltZ: 0,
      laneOffset: 0,
      age: 0,
      slideT: 1,
      slideStart: new THREE.Vector3(),
      slideEnd: new THREE.Vector3(),
      wish: '',
      isUserLaunched: false,
    });
  }

  for (const v of LANTERN_VARIANTS) {
    const vc = variantContainers[v.key];
    if (heroAssets && typeof heroAssets.bindSlot === 'function') {
      heroAssets.bindSlot(v.slotId, {
        proceduralGroup: vc.procGroup,
        glbGroup: vc.glbGroup,
        attachRoot: false,
        onLoaded: (glbRoot) => {
          if (!glbRoot) return;
          vc.hasGlb = true;
          vc.srcRoot = glbRoot;
          for (const item of lanterns) {
            const wrap = item.variants[v.key]?.glbWrap;
            if (wrap) {
              wrap.clear();
              wrap.add(glbRoot.clone(true));
            }
          }
        },
      });
    } else {
      vc.glbGroup.visible = vc.hasGlb;
      vc.procGroup.visible = !vc.hasGlb;
    }
  }

  function applyItemVariantVisibility(item) {
    for (const v of LANTERN_VARIANTS) {
      const show = item.active && item.variantKey === v.key;
      item.variants[v.key].glbWrap.visible = show;
      item.variants[v.key].procWrap.visible = show;
    }
    const meta = variantMetaByKey[item.variantKey] || LANTERN_VARIANTS[0];
    item.wakeMat.color.setHex(meta.wakeColor);
  }

  // ── 3. 金色圣诞许愿星尘粒子池 ──
  const MAX_SPARKS = 80;
  const sparkGeo = new THREE.OctahedronGeometry(0.032, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffdf8a,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparkInst.visible = false;
  sparkInst.frustumCulled = false;
  root.add(sparkInst);
  const sparks = [];
  for (let i = 0; i < MAX_SPARKS; i++) {
    sparks.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1.5, scale: 1 });
  }
  let sparkCursor = 0;
  const _sm4 = new THREE.Matrix4();
  const _sq = new THREE.Quaternion();
  const _sp = new THREE.Vector3();
  const _ss = new THREE.Vector3();

  function spawnSparkles(pos, count = 18) {
    for (let i = 0; i < count; i++) {
      const sp = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const a = Math.random() * Math.PI * 2;
      const r = 0.08 + Math.random() * 0.28;
      sp.active = true;
      sp.x = pos.x + Math.cos(a) * r;
      sp.y = pos.y + 0.18 + Math.random() * 0.25;
      sp.z = pos.z + Math.sin(a) * r;
      sp.vx = Math.cos(a) * (0.18 + Math.random() * 0.35);
      sp.vy = 0.65 + Math.random() * 0.95;
      sp.vz = Math.sin(a) * (0.18 + Math.random() * 0.35);
      sp.life = 0;
      sp.maxLife = 1.2 + Math.random() * 1.1;
      sp.scale = 0.55 + Math.random() * 0.95;
    }
    sparkInst.visible = true;
  }

  // ── 4. 漂浮心愿签屏幕投影气泡 + 多款圣诞河灯选择许愿弹窗 UI ──
  const wishTagEl = document.createElement('div');
  wishTagEl.id = 'wishing-lantern-tag';
  wishTagEl.style.cssText = [
    'position:fixed', 'left:0', 'top:0', 'transform:translate(-50%,-100%)',
    'z-index:24', 'pointer-events:none', 'opacity:0', 'transition:opacity 0.22s ease',
    'padding:6px 13px', 'border-radius:999px', 'background:rgba(24,14,10,0.74)',
    'backdrop-filter:blur(8px)', 'border:1px solid rgba(255,208,128,0.45)',
    'color:#ffeed0', 'font-size:12.5px', 'white-space:nowrap',
    'box-shadow:0 6px 20px rgba(0,0,0,0.34)',
  ].join(';');
  document.body.appendChild(wishTagEl);

  let dialogOpen = false;
  let selectedVariantKey = 'star';

  const modalEl = document.createElement('div');
  modalEl.id = 'wishing-lantern-modal';
  modalEl.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:45', 'display:none', 'align-items:center', 'justify-content:center',
    'background:rgba(6,12,24,0.52)', 'backdrop-filter:blur(6px)',
  ].join(';');
  const isMobWish = !!(typeof window !== 'undefined' && window.FirstSnowDevice?.isMobile);
  modalEl.innerHTML = isMobWish
    ? `
    <div style="width:min(490px,93%);max-height:92%;overflow-y:auto;padding:14px 16px;border-radius:18px;background:linear-gradient(160deg,rgba(26,18,16,0.95),rgba(14,22,36,0.95));border:1px solid rgba(245,198,118,0.42);box-shadow:0 24px 64px rgba(0,0,0,0.58);color:#fff2dc;font-family:inherit;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
        <div style="font-size:15.5px;font-weight:700;letter-spacing:0.4px;">🎄 圣诞河岸许愿灯台</div>
        <button type="button" id="wish-close-btn" style="background:none;border:none;color:rgba(255,240,214,0.7);font-size:19px;cursor:pointer;padding:2px 6px;">✕</button>
      </div>
      <div style="font-size:11.5px;line-height:1.45;color:rgba(255,236,208,0.82);margin-bottom:8px;">
        挑选一款喜欢的圣诞许愿河灯，写下冬日心愿，敲响铜铃推入冰川长河。
      </div>
      <div style="font-size:11.5px;color:rgba(255,222,165,0.85);margin-bottom:5px;font-weight:600;">选择河灯样式（4 款精雕圣诞河灯）</div>
      <div id="wish-variant-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:8px;"></div>
      <input id="wish-text-input" type="text" maxlength="28" placeholder="写下你的圣诞心愿（最多 28 字）…"
        style="width:100%;box-sizing:border-box;padding:8px 12px;border-radius:10px;border:1px solid rgba(245,198,118,0.45);background:rgba(10,16,28,0.72);color:#fff6e6;font-size:13px;outline:none;margin-bottom:8px;" />
      <div id="wish-preset-chips" style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" id="wish-cancel-btn" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:12.5px;cursor:pointer;">稍后再放</button>
        <button type="button" id="wish-launch-btn" style="padding:7px 16px;border-radius:10px;border:1px solid rgba(255,214,132,0.7);background:linear-gradient(135deg,#b82028,#d98a2b);color:#fffaf0;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 4px 16px rgba(217,138,43,0.38);">🔔 敲铃放圣诞河灯</button>
      </div>
    </div>
  `
    : `
    <div style="width:min(490px,93vw);padding:22px 24px 20px;border-radius:20px;background:linear-gradient(160deg,rgba(26,18,16,0.94),rgba(14,22,36,0.94));border:1px solid rgba(245,198,118,0.42);box-shadow:0 24px 64px rgba(0,0,0,0.58);color:#fff2dc;font-family:inherit;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div style="font-size:17px;font-weight:700;letter-spacing:0.4px;">🎄 圣诞河岸许愿灯台</div>
        <button type="button" id="wish-close-btn" style="background:none;border:none;color:rgba(255,240,214,0.7);font-size:20px;cursor:pointer;padding:2px 6px;">✕</button>
      </div>
      <div style="font-size:12.5px;line-height:1.55;color:rgba(255,236,208,0.82);margin-bottom:10px;">
        挑选一款喜欢的圣诞许愿河灯，写下冬日心愿，敲响铜铃推入冰川长河。
      </div>
      <div style="font-size:12px;color:rgba(255,222,165,0.85);margin-bottom:6px;font-weight:600;">选择河灯样式（4 款精雕圣诞河灯）</div>
      <div id="wish-variant-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px;"></div>
      <input id="wish-text-input" type="text" maxlength="28" placeholder="写下你的圣诞心愿（最多 28 字）…"
        style="width:100%;box-sizing:border-box;padding:10px 14px;border-radius:12px;border:1px solid rgba(245,198,118,0.45);background:rgba(10,16,28,0.72);color:#fff6e6;font-size:14px;outline:none;margin-bottom:10px;" />
      <div id="wish-preset-chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;">
        <button type="button" id="wish-cancel-btn" style="padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:13px;cursor:pointer;">稍后再放</button>
        <button type="button" id="wish-launch-btn" style="padding:8px 18px;border-radius:10px;border:1px solid rgba(255,214,132,0.7);background:linear-gradient(135deg,#b82028,#d98a2b);color:#fffaf0;font-size:13.5px;font-weight:600;cursor:pointer;box-shadow:0 4px 16px rgba(217,138,43,0.38);">🔔 敲铃放圣诞河灯</button>
      </div>
    </div>
  `;
  document.body.appendChild(modalEl);

  const wishVariantGridEl = modalEl.querySelector('#wish-variant-grid');
  const wishInputEl = modalEl.querySelector('#wish-text-input');
  const wishChipsEl = modalEl.querySelector('#wish-preset-chips');
  const wishLaunchBtn = modalEl.querySelector('#wish-launch-btn');
  const wishCancelBtn = modalEl.querySelector('#wish-cancel-btn');
  const wishCloseBtn = modalEl.querySelector('#wish-close-btn');

  const variantButtons = new Map();
  function syncVariantButtons() {
    for (const [k, btn] of variantButtons.entries()) {
      const meta = variantMetaByKey[k];
      const active = k === selectedVariantKey;
      btn.style.borderColor = active ? meta.accent : 'rgba(255,226,178,0.22)';
      btn.style.background = active ? 'rgba(245,190,104,0.20)' : 'rgba(255,255,255,0.05)';
      btn.style.boxShadow = active ? `0 0 0 1px ${meta.accent}, 0 6px 16px rgba(0,0,0,0.28)` : 'none';
    }
  }
  for (const v of LANTERN_VARIANTS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.variant = v.key;
    btn.style.cssText = [
      'text-align:left', 'padding:8px 10px', 'border-radius:12px', 'cursor:pointer',
      'border:1px solid rgba(255,226,178,0.22)', 'background:rgba(255,255,255,0.05)',
      'color:#fff3df', 'transition:all 0.15s ease', 'display:flex', 'flex-direction:column', 'gap:2px',
    ].join(';');
    btn.innerHTML = `<span style="font-size:13px;font-weight:600;">${v.icon} ${v.name}</span><span style="font-size:11px;opacity:0.76;">${v.desc}</span>`;
    btn.addEventListener('click', () => {
      selectedVariantKey = v.key;
      syncVariantButtons();
    });
    wishVariantGridEl.appendChild(btn);
    variantButtons.set(v.key, btn);
  }
  syncVariantButtons();

  for (const text of PRESET_WISHES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = text;
    chip.style.cssText = 'padding:5px 10px;border-radius:999px;border:1px solid rgba(245,198,118,0.32);background:rgba(245,198,118,0.12);color:#ffebd0;font-size:12px;cursor:pointer;';
    chip.addEventListener('click', () => {
      if (wishInputEl) {
        wishInputEl.value = text;
        wishInputEl.focus();
      }
    });
    wishChipsEl.appendChild(chip);
  }

  function setDialogOpen(open) {
    const next = !!open;
    if (next === dialogOpen) return;
    dialogOpen = next;
    window.__wishDialogOpen = dialogOpen;
    modalEl.style.display = dialogOpen ? 'flex' : 'none';
    if (dialogOpen) {
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      syncVariantButtons();
      if (wishInputEl) {
        if (!wishInputEl.value.trim()) {
          wishInputEl.value = PRESET_WISHES[launchedCount % PRESET_WISHES.length];
        }
        setTimeout(() => { wishInputEl.focus(); wishInputEl.select(); }, 30);
      }
    } else {
      window.__fsvReleaseOverlayInteraction?.();
    }
    if (typeof onDialogToggle === 'function') onDialogToggle(dialogOpen);
  }

  wishCloseBtn?.addEventListener('click', () => setDialogOpen(false));
  wishCancelBtn?.addEventListener('click', () => setDialogOpen(false));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) setDialogOpen(false); });
  wishLaunchBtn?.addEventListener('click', () => {
    const txt = (wishInputEl?.value || '').trim() || PRESET_WISHES[0];
    setDialogOpen(false);
    launchLantern(txt, { user: true, variant: selectedVariantKey });
  });
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Escape' || e.key === 'Escape') && dialogOpen) {
      e.preventDefault();
      e.stopPropagation();
      setDialogOpen(false);
    }
  }, true);
  wishInputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const txt = wishInputEl.value.trim() || PRESET_WISHES[0];
      setDialogOpen(false);
      launchLantern(txt, { user: true, variant: selectedVariantKey });
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setDialogOpen(false);
    }
  });

  // ── 5. 放灯核心与顺流漂浮物理 ──
  let cursor = 0;
  let launchedCount = 0;
  let splashNudges = 0;
  let nearStand = false;
  let bellSwing = 0;

  function launchLantern(wishText = '', { user = true, variant = null, startPos = null, skipSlide = false, silent = false } = {}) {
    const item = lanterns[cursor];
    cursor = (cursor + 1) % MAX_LANTERNS;

    const vKey = (variant && variantMetaByKey[variant]) ? variant : selectedVariantKey;
    const vMeta = variantMetaByKey[vKey] || LANTERN_VARIANTS[0];
    const cleanWish = (wishText || '').trim() || PRESET_WISHES[launchedCount % PRESET_WISHES.length];

    item.active = true;
    item.variantKey = vKey;
    item.age = 0;
    item.wish = cleanWish;
    item.isUserLaunched = !!user;
    item.bobAmpBoost = user ? 0.055 : 0.0;
    item.tiltX = 0;
    item.tiltZ = 0;
    item.spinVel = (Math.random() - 0.5) * 0.45;
    item.yaw = Math.random() * Math.PI * 2;

    if (startPos) {
      item.pos.set(startPos.x, waterY, startPos.z);
      item.slideT = 1.0;
      item.laneOffset = startPos.z - (meanderC ? meanderC(startPos.x) : startPos.z);
    } else if (skipSlide) {
      item.pos.set(launchWaterPos.x, waterY, launchWaterPos.z);
      item.slideT = 1.0;
      item.laneOffset = (Math.random() - 0.5) * 14.0;
    } else {
      item.slideStart.set(standPos.x + brFwdX * 0.72, standPos.y + 0.14, standPos.z + brFwdZ * 0.72);
      item.slideEnd.set(
        launchWaterPos.x + (Math.random() - 0.5) * 1.1,
        waterY,
        launchWaterPos.z + (Math.random() - 0.5) * 1.1,
      );
      item.pos.copy(item.slideStart);
      item.slideT = 0.0;
      item.laneOffset = (cursor % 2 === 0 ? -1 : 1) * (5.5 + (cursor % 4) * 3.8);
    }

    item.vel.set(1.15, 0, 0);
    const vw = item.variants[vKey];
    vw.glbWrap.position.copy(item.pos);
    vw.procWrap.position.copy(item.pos);
    applyItemVariantVisibility(item);
    item.wakeMesh.visible = true;

    if (user) {
      launchedCount += 1;
      bellSwing = 1.0;
      spawnSparkles(item.slideT < 1 ? item.slideEnd : item.pos, 24);
      if (!silent) {
        playWishingAudio('bell');
        const fallback = `🔔 圣诞铜铃响起！${vMeta.icon} ${vMeta.name} 载着「${cleanWish}」缓缓漂向长河 ✨`;
        if (window.__story?.isEnabled?.()) {
          window.__story.trigger('wish_lantern', { keyPoint: 'wish_lantern', customWish: cleanWish, fallback });
        } else if (typeof onToast === 'function') {
          onToast(fallback);
        }
      }
    }
    return item;
  }

  // 开场预放 4 盏不同款式的圣诞河灯温柔漂流（4 款齐齐亮相！）
  {
    const seedSpecs = [
      { x: launchWaterPos.x + 7.5,  z: launchWaterPos.z - 8.2, variant: 'star' },
      { x: launchWaterPos.x + 15.5, z: launchWaterPos.z - 16.0, variant: 'lotus' },
      { x: launchWaterPos.x + 26.0, z: (meanderC ? meanderC(launchWaterPos.x + 26.0) : launchWaterPos.z) + 15.0, variant: 'chalet' },
      { x: launchWaterPos.x + 42.0, z: (meanderC ? meanderC(launchWaterPos.x + 42.0) : launchWaterPos.z) - 9.0, variant: 'dome' },
    ];
    for (let i = 0; i < seedSpecs.length; i++) {
      const sx = seedSpecs[i].x;
      let sz = seedSpecs[i].z;
      if (islandCenter) {
        const dIsl = Math.hypot(sx - islandCenter.x, sz - islandCenter.z);
        if (dIsl < (islandDeckInfo?.deckR || 8.4) + 3.5) {
          sz = islandCenter.z + ((sz >= islandCenter.z ? 1 : -1) * ((islandDeckInfo?.deckR || 8.4) + 4.2));
        }
      }
      if (sampleGround(sx, sz) < waterY - 0.15) {
        launchLantern(PRESET_WISHES[i], { user: false, variant: seedSpecs[i].variant, startPos: { x: sx, z: sz }, silent: true });
      }
    }
  }

  function nudgeBySplash(worldPos, radius = 8.5, strength = 1.0) {
    let affected = 0;
    for (const item of lanterns) {
      if (!item.active || item.slideT < 0.55) continue;
      const dx = item.pos.x - worldPos.x;
      const dz = item.pos.z - worldPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        const falloff = 1.0 - dist / radius;
        const nx = dist > 1e-3 ? dx / dist : 1.0;
        const nz = dist > 1e-3 ? dz / dist : 0.0;
        item.vel.x += nx * 2.4 * falloff * strength;
        item.vel.z += nz * 2.4 * falloff * strength;
        item.bobAmpBoost = Math.min(0.14, item.bobAmpBoost + 0.095 * falloff * strength);
        item.spinVel += (Math.random() > 0.5 ? 1 : -1) * 2.8 * falloff;
        spawnSparkles(item.pos, 14);
        affected++;
      }
    }
    if (affected > 0) {
      splashNudges += affected;
      if (typeof onToast === 'function') {
        onToast('🌊 雪球激起的浪花轻轻推晃了圣诞许愿河灯，漾开满河金色星尘！');
      }
    }
    return affected;
  }

  // ── 6. 每帧更新 ──
  const _proj = new THREE.Vector3();
  const _camDir = new THREE.Vector3();
  const _toLan = new THREE.Vector3();
  const _sortedByDist = [];

  function update(dt, elapsed, { playerPos, indoor = false, ridgeActive = false } = {}) {
    const dtC = Math.min(dt, 0.05);
    standLight.intensity = 4.3 + 0.45 * Math.sin(elapsed * 4.2) + 0.25 * Math.sin(elapsed * 9.7);
    if (bellSwing > 0) bellSwing = Math.max(0, bellSwing - dtC * 0.9);

    if (indoor) {
      nearStand = false;
      wishTagEl.style.opacity = '0';
      if (dialogOpen) setDialogOpen(false);
      return;
    }

    nearStand = !!(playerPos && Math.hypot(playerPos.x - standPos.x, playerPos.z - standPos.z) < 3.4);

    _sortedByDist.length = 0;
    const islR = (islandDeckInfo?.deckR || 8.4) + 2.8;

    for (const item of lanterns) {
      if (!item.active) continue;
      item.age += dtC;

      if (item.slideT < 1.0) {
        item.slideT = Math.min(1.0, item.slideT + dtC / 0.75);
        const ease = 1 - Math.pow(1 - item.slideT, 3);
        item.pos.lerpVectors(item.slideStart, item.slideEnd, ease);
        item.pos.y += Math.sin(item.slideT * Math.PI) * 0.14;
      } else {
        const mcNow = meanderC ? meanderC(item.pos.x) : item.pos.z;
        const mcNext = meanderC ? meanderC(item.pos.x + 2.0) : item.pos.z;
        const slopeZ = (mcNext - mcNow) * 0.5;
        const targetZ = mcNow + item.laneOffset;
        const flowSpeed = 1.05 + (item.id % 3) * 0.14;
        const desVx = flowSpeed;
        const desVz = slopeZ * flowSpeed + Math.max(-0.85, Math.min(0.85, (targetZ - item.pos.z) * 0.22));

        item.vel.x += (desVx - item.vel.x) * Math.min(1, dtC * 1.4);
        item.vel.z += (desVz - item.vel.z) * Math.min(1, dtC * 1.4);

        if (islandCenter) {
          const dxI = item.pos.x - islandCenter.x;
          const dzI = item.pos.z - islandCenter.z;
          const dI = Math.hypot(dxI, dzI);
          if (dI < islR && dI > 0.01) {
            const push = (islR - dI) * 2.2;
            item.vel.x += (dxI / dI) * push * dtC;
            item.vel.z += (dzI / dI) * push * dtC;
          }
        }

        const nextX = item.pos.x + item.vel.x * dtC;
        const nextZ = item.pos.z + item.vel.z * dtC;
        if (sampleGround && sampleGround(nextX, nextZ) > waterY - 0.10) {
          const toCenterZ = Math.sign(mcNow - item.pos.z) || 1;
          item.vel.z += toCenterZ * 1.4 * dtC;
          item.laneOffset *= 0.92;
        }

        item.pos.x += item.vel.x * dtC;
        item.pos.z += item.vel.z * dtC;

        if (item.pos.x > (islandCenter ? islandCenter.x : 0) + 165) {
          if (!item.isUserLaunched) {
            const resetX = launchWaterPos.x - 16;
            const resetMc = meanderC ? meanderC(resetX) : launchWaterPos.z;
            item.pos.set(resetX, waterY, resetMc + item.laneOffset * 0.5);
            item.age = 0;
          } else {
            item.active = false;
            applyItemVariantVisibility(item);
            item.wakeMesh.visible = false;
            continue;
          }
        }
      }

      item.bobAmpBoost = Math.max(0, item.bobAmpBoost - dtC * 0.06);
      const bob = Math.sin(elapsed * 2.1 + item.bobPhase) * (0.022 + item.bobAmpBoost)
        + Math.cos(elapsed * 3.4 + item.bobPhase * 1.3) * 0.010;
      const targetPitch = Math.sin(elapsed * 1.85 + item.bobPhase) * (0.048 + item.bobAmpBoost * 1.8);
      const targetRoll = Math.cos(elapsed * 1.55 + item.bobPhase * 0.7) * (0.048 + item.bobAmpBoost * 1.8);
      item.tiltX += (targetPitch - item.tiltX) * Math.min(1, dtC * 5.0);
      item.tiltZ += (targetRoll - item.tiltZ) * Math.min(1, dtC * 5.0);

      item.spinVel *= Math.exp(-dtC * 1.1);
      item.yaw += (0.12 + item.spinVel) * dtC;

      const wy = item.slideT < 1.0 ? item.pos.y : (waterY - 0.012 + bob);
      const vw = item.variants[item.variantKey];
      vw.glbWrap.position.set(item.pos.x, wy, item.pos.z);
      vw.glbWrap.rotation.set(item.tiltX, item.yaw, item.tiltZ);
      vw.procWrap.position.copy(vw.glbWrap.position);
      vw.procWrap.rotation.copy(vw.glbWrap.rotation);

      const wakePhase = (elapsed * 0.55 + item.bobPhase * 0.25) % 1.0;
      item.wakeMesh.position.set(item.pos.x, waterY + 0.022, item.pos.z);
      item.wakeMesh.scale.setScalar(0.85 + wakePhase * 1.45);
      item.wakeMat.opacity = item.slideT >= 0.95 ? (Math.sin(wakePhase * Math.PI) * 0.34) : 0.0;

      if (playerPos) {
        const dSq = (item.pos.x - playerPos.x) ** 2 + (item.pos.z - playerPos.z) ** 2;
        _sortedByDist.push({ item, dSq });
      }
    }

    _sortedByDist.sort((a, b) => a.dSq - b.dSq);
    for (let i = 0; i < dynamicLights.length; i++) {
      const dl = dynamicLights[i];
      if (i < _sortedByDist.length && _sortedByDist[i].dSq < 55 * 55) {
        const it = _sortedByDist[i].item;
        const meta = variantMetaByKey[it.variantKey] || LANTERN_VARIANTS[0];
        dl.visible = true;
        dl.color.setHex(meta.lightColor);
        dl.position.set(it.pos.x, waterY + 0.36, it.pos.z);
        dl.intensity = 3.2 + 0.45 * Math.sin(elapsed * 6.4 + it.bobPhase);
      } else {
        dl.visible = false;
      }
    }

    let focusItem = null;
    if (!dialogOpen && !ridgeActive && _sortedByDist.length > 0) {
      camera.getWorldDirection(_camDir);
      let bestScore = 0.88;
      for (const rec of _sortedByDist) {
        if (rec.dSq > 18 * 18) break;
        const it = rec.item;
        _toLan.set(it.pos.x - camera.position.x, (waterY + 0.35) - camera.position.y, it.pos.z - camera.position.z).normalize();
        const dot = _camDir.dot(_toLan);
        if (dot > bestScore) {
          bestScore = dot;
          focusItem = it;
        }
      }
    }
    if (focusItem) {
      _proj.set(focusItem.pos.x, waterY + 0.72, focusItem.pos.z).project(camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        const sx = (_proj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-_proj.y * 0.5 + 0.5) * window.innerHeight;
        const fm = variantMetaByKey[focusItem.variantKey] || LANTERN_VARIANTS[0];
        wishTagEl.textContent = `${fm.icon} 「${focusItem.wish}」`;
        wishTagEl.style.left = `${Math.max(120, Math.min(window.innerWidth - 120, sx))}px`;
        wishTagEl.style.top = `${Math.max(76, Math.min(window.innerHeight - 90, sy))}px`;
        wishTagEl.style.opacity = '1';
      } else {
        wishTagEl.style.opacity = '0';
      }
    } else {
      wishTagEl.style.opacity = '0';
    }

    if (sparkInst.visible) {
      let alive = 0;
      for (let i = 0; i < MAX_SPARKS; i++) {
        const sp = sparks[i];
        if (!sp.active) {
          _sm4.compose(_sp.set(0, -999, 0), _sq.identity(), _ss.set(0, 0, 0));
          sparkInst.setMatrixAt(i, _sm4);
          continue;
        }
        sp.life += dtC;
        if (sp.life >= sp.maxLife) {
          sp.active = false;
          _sm4.compose(_sp.set(0, -999, 0), _sq.identity(), _ss.set(0, 0, 0));
          sparkInst.setMatrixAt(i, _sm4);
          continue;
        }
        alive++;
        sp.x += sp.vx * dtC + Math.sin(elapsed * 4 + i) * 0.08 * dtC;
        sp.y += sp.vy * dtC;
        sp.z += sp.vz * dtC;
        sp.vy *= Math.exp(-dtC * 0.55);
        const fade = Math.sin((sp.life / sp.maxLife) * Math.PI);
        const sc = sp.scale * fade;
        _sm4.compose(_sp.set(sp.x, sp.y, sp.z), _sq.identity(), _ss.set(sc, sc, sc));
        sparkInst.setMatrixAt(i, _sm4);
      }
      sparkInst.instanceMatrix.needsUpdate = true;
      if (alive === 0) sparkInst.visible = false;
    }
  }

  return {
    root,
    standHitMesh,
    standPos,
    launchWaterPos,
    openDialog: () => setDialogOpen(true),
    closeDialog: () => setDialogOpen(false),
    isDialogOpen: () => dialogOpen,
    isNearStand: () => nearStand,
    setSelectedVariant: (key) => {
      if (variantMetaByKey[key]) {
        selectedVariantKey = key;
        syncVariantButtons();
      }
      return selectedVariantKey;
    },
    tryHandleKeyE: () => {
      if (dialogOpen) return true;
      if (nearStand) {
        setDialogOpen(true);
        return true;
      }
      return false;
    },
    launchLantern,
    nudgeBySplash,
    update,
    getState: () => ({
      standPos: [+standPos.x.toFixed(2), +standPos.y.toFixed(2), +standPos.z.toFixed(2)],
      launchWaterPos: [+launchWaterPos.x.toFixed(2), +launchWaterPos.y.toFixed(2), +launchWaterPos.z.toFixed(2)],
      hasStandGlb,
      hasLanternGlb: Object.values(variantContainers).every((vc) => vc.hasGlb),
      variants: LANTERN_VARIANTS.map((v) => ({
        key: v.key,
        name: v.name,
        loaded: variantContainers[v.key].hasGlb,
      })),
      selectedVariant: selectedVariantKey,
      activeLanterns: lanterns.filter((l) => l.active).length,
      launchedCount,
      splashNudges,
      dialogOpen,
      nearStand,
      lanternPositions: lanterns
        .filter((l) => l.active)
        .map((l) => ({
          id: l.id,
          variant: l.variantKey,
          pos: [+l.pos.x.toFixed(2), +l.pos.y.toFixed(2), +l.pos.z.toFixed(2)],
          wish: l.wish,
          user: l.isUserLaunched,
        })),
    }),
  };
}
