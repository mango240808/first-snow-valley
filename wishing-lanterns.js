import * as THREE from 'three';

/**
 * 新玩法二：圣诞河岸许愿灯台 & 漂浮圣诞许愿河灯 (`wishing_stand.glb` + `wishing_lantern.glb`)
 * - 河岸桥头布设圣诞松枝彩灯许愿灯台（含古铜圣诞铃、心愿签竹篮与木质滑道）
 * - 靠近按 E / 左键点击打开冬日许愿卡，可手写心愿或一键选择圣诞祝福，敲响铜铃推灯入河
 * - 河灯沿真实冰川河道 `meanderC(x)` 顺流漂远，自动绕行河心岛，自带暖金烛光、水波摇曳、涟漪尾迹与 SSR 倒影
 * - 玩法联动：雪球砸入河面激起浪花时会推动附近河灯摇晃偏航并绽放金色星尘
 */

const PRESET_WISHES = [
  '圣诞快乐，愿初雪山谷暖灯常亮 🎄',
  '愿漫天极光带走今年所有烦恼 ✨',
  '岁岁常欢愉，年年皆胜意 🕯️',
  '与所爱之人共赏今冬第一场雪 ❄️',
  '愿新的一年平安喜乐、万事顺遂 🌟',
  '祝圣诞老人和泰迪熊圣诞快乐 🎁',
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
      // 复古黄铜圣诞许愿铃：多层金属泛音列 + 温暖衰减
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
      // 河灯轻触冰川河水的柔和涟漪水声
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

/** 程序化圣诞许愿河灯兜底（用于 procedural A/B 热切换或 GLB 缺失回退） */
function buildProceduralLantern(csm) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.84 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb21822, roughness: 0.42 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xdfa83c, roughness: 0.28, metalness: 0.88 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b4622, roughness: 0.82 });
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xffe8b6,
    emissive: 0xffa638,
    emissiveIntensity: 2.35,
    roughness: 0.58,
  });
  if (csm) {
    for (const m of [woodMat, redMat, goldMat, pineMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  const raft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), woodMat);
  raft.position.y = 0.02;
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 7, 16), pineMat);
  wreath.rotation.x = Math.PI / 2;
  wreath.position.y = 0.055;
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.04), redMat);
  bow.position.set(0, 0.07, 0.175);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.30, 0.22), paperMat);
  paper.position.y = 0.21;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldMat);
  star.position.y = 0.45;
  g.add(raft, wreath, bow, paper, star);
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
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  for (const sx of [-0.48, 0.48]) {
    for (const sz of [-0.24, 0.24]) {
      const isPost = sx > 0 && sz < 0;
      const h = isPost ? 1.62 : 0.76;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.085, h, 0.085), oakMat);
      leg.position.set(sx, h * 0.5, sz);
      leg.castShadow = true;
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

  const lanternsSlotRoot = new THREE.Group();
  lanternsSlotRoot.name = 'wishing-lanterns-pool-slot';
  const lanternsGlbGroup = new THREE.Group();
  lanternsGlbGroup.name = 'wishing-lanterns-glb';
  const lanternsProcGroup = new THREE.Group();
  lanternsProcGroup.name = 'wishing-lanterns-proc';
  lanternsSlotRoot.add(lanternsGlbGroup, lanternsProcGroup);
  root.add(lanternsSlotRoot);

  const standSlotData = heroAssets?.getSlot?.('wishing_stand') || null;
  const hasStandGlb = !!(standSlotData && standSlotData.loaded && standSlotData.root);
  const lanternSlotData = heroAssets?.getSlot?.('wishing_lantern') || null;
  const hasLanternGlb = !!(lanternSlotData && lanternSlotData.loaded && lanternSlotData.root);

  // ── 1. 自动搜索木桥岸头左侧水岸最佳平缓落位（滑道直面开阔冰川河面）──
  const brDx = bridgeEnd.x - bridgeStart.x;
  const brDz = bridgeEnd.z - bridgeStart.z;
  const brLen = Math.hypot(brDx, brDz) || 1;
  const brFwdX = brDx / brLen, brFwdZ = brDz / brLen;
  const brRightX = -brFwdZ, brRightZ = brFwdX; // +right is snowball station; -right is wishing stand!

  // 沿着桥头左侧偏移 4.2m 向水岸微步进，找到水面边缘 (ground ~ +0.18..+0.42)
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
  // 局部 +Z（滑道与正面圣诞花环）面向河水方向
  const standYaw = Math.atan2(brFwdX, brFwdZ);

  // 计算河灯入水落点（滑道前方开阔河水）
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

  if (hasStandGlb) {
    const clonedStand = standSlotData.root.clone(true);
    clonedStand.position.copy(standPos);
    clonedStand.rotation.y = standYaw;
    standGlbGroup.add(clonedStand);
  }
  const procStand = buildProceduralStand(csm);
  procStand.position.copy(standPos);
  procStand.rotation.y = standYaw;
  standProcGroup.add(procStand);

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('wishing_stand', {
      proceduralGroup: standProcGroup,
      glbGroup: standGlbGroup,
      attachRoot: false,
    });
  } else {
    standGlbGroup.visible = hasStandGlb;
    standProcGroup.visible = !hasStandGlb;
  }

  // 灯台隐形交互碰撞盒 + 桌面样板灯与圣诞彩灯暖光 + 体积光锥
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

  // ── 2. 漂浮圣诞许愿河灯对象池（14 盏零泄漏复用 + 4 盏共享动态暖光池 + 水波涟漪尾迹）──
  const MAX_LANTERNS = 14;
  const lanterns = [];

  // 共享 4 盏动态点光源（自动绑定到距玩家最近的 4 盏漂浮河灯，兼顾温暖氛围与高帧率）
  const dynamicLights = [];
  for (let i = 0; i < 4; i++) {
    const pl = new THREE.PointLight(0xffa43c, 0, 12.0, 1.65);
    pl.visible = false;
    root.add(pl);
    dynamicLights.push(pl);
  }

  // 河灯周围柔和金色水波涟漪环（每盏灯自带 1 圈脉动微光环）
  const ringGeo = new THREE.RingGeometry(0.26, 0.34, 24);
  ringGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < MAX_LANTERNS; i++) {
    const glbWrap = new THREE.Group();
    glbWrap.visible = false;
    if (hasLanternGlb) {
      const m = lanternSlotData.root.clone(true);
      glbWrap.add(m);
    }
    lanternsGlbGroup.add(glbWrap);

    const procWrap = new THREE.Group();
    procWrap.visible = false;
    procWrap.add(buildProceduralLantern(csm));
    lanternsProcGroup.add(procWrap);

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
      glbWrap,
      procWrap,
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

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('wishing_lantern', {
      proceduralGroup: lanternsProcGroup,
      glbGroup: lanternsGlbGroup,
      attachRoot: false,
    });
  } else {
    lanternsGlbGroup.visible = hasLanternGlb;
    lanternsProcGroup.visible = !hasLanternGlb;
  }

  // ── 3. 金色圣诞许愿星尘粒子池（放灯与雪球浪花推灯时升起）──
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

  // ── 4. 漂浮心愿签屏幕投影气泡 + 磨砂圣诞许愿弹窗 UI ──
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
  const modalEl = document.createElement('div');
  modalEl.id = 'wishing-lantern-modal';
  modalEl.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:45', 'display:none', 'align-items:center', 'justify-content:center',
    'background:rgba(6,12,24,0.52)', 'backdrop-filter:blur(6px)',
  ].join(';');
  modalEl.innerHTML = `
    <div style="width:min(440px,92vw);padding:22px 24px 20px;border-radius:20px;background:linear-gradient(160deg,rgba(26,18,16,0.92),rgba(14,22,36,0.92));border:1px solid rgba(245,198,118,0.42);box-shadow:0 24px 64px rgba(0,0,0,0.55);color:#fff2dc;font-family:inherit;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <div style="font-size:17px;font-weight:700;letter-spacing:0.4px;">🎄 圣诞河岸许愿灯台</div>
        <button type="button" id="wish-close-btn" style="background:none;border:none;color:rgba(255,240,214,0.7);font-size:20px;cursor:pointer;padding:2px 6px;">✕</button>
      </div>
      <div style="font-size:13px;line-height:1.6;color:rgba(255,236,208,0.82);margin-bottom:12px;">
        写下一句冬日圣诞心愿，敲响铜铃，把点亮的伯利恒金星河灯推入冰川长河，看它载着暖光缓缓漂远。
      </div>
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

  const wishInputEl = modalEl.querySelector('#wish-text-input');
  const wishChipsEl = modalEl.querySelector('#wish-preset-chips');
  const wishLaunchBtn = modalEl.querySelector('#wish-launch-btn');
  const wishCancelBtn = modalEl.querySelector('#wish-cancel-btn');
  const wishCloseBtn = modalEl.querySelector('#wish-close-btn');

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
      if (wishInputEl) {
        if (!wishInputEl.value.trim()) {
          wishInputEl.value = PRESET_WISHES[launchedCount % PRESET_WISHES.length];
        }
        setTimeout(() => { wishInputEl.focus(); wishInputEl.select(); }, 30);
      }
    }
    if (typeof onDialogToggle === 'function') onDialogToggle(dialogOpen);
  }

  wishCloseBtn?.addEventListener('click', () => setDialogOpen(false));
  wishCancelBtn?.addEventListener('click', () => setDialogOpen(false));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) setDialogOpen(false); });
  wishLaunchBtn?.addEventListener('click', () => {
    const txt = (wishInputEl?.value || '').trim() || PRESET_WISHES[0];
    setDialogOpen(false);
    launchLantern(txt, { user: true });
  });
  wishInputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const txt = wishInputEl.value.trim() || PRESET_WISHES[0];
      setDialogOpen(false);
      launchLantern(txt, { user: true });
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

  function launchLantern(wishText = '', { user = true, startPos = null, skipSlide = false, silent = false } = {}) {
    const item = lanterns[cursor];
    cursor = (cursor + 1) % MAX_LANTERNS;

    const cleanWish = (wishText || '').trim() || PRESET_WISHES[launchedCount % PRESET_WISHES.length];
    item.active = true;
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
      // 从木质滑道末端轻柔滑入开阔冰川河水
      item.slideStart.set(standPos.x + brFwdX * 0.72, standPos.y + 0.14, standPos.z + brFwdZ * 0.72);
      item.slideEnd.set(
        launchWaterPos.x + (Math.random() - 0.5) * 1.1,
        waterY,
        launchWaterPos.z + (Math.random() - 0.5) * 1.1,
      );
      item.pos.copy(item.slideStart);
      item.slideT = 0.0;
      // 目标漂流航道偏移，优雅错开桥墩和河心岛
      item.laneOffset = (cursor % 2 === 0 ? -1 : 1) * (5.5 + (cursor % 4) * 3.8);
    }

    item.vel.set(1.15, 0, 0);
    item.glbWrap.position.copy(item.pos);
    item.procWrap.position.copy(item.pos);
    item.glbWrap.visible = true;
    item.procWrap.visible = true;
    item.wakeMesh.visible = true;

    if (user) {
      launchedCount += 1;
      bellSwing = 1.0;
      spawnSparkles(item.slideT < 1 ? item.slideEnd : item.pos, 24);
      if (!silent) {
        playWishingAudio('bell');
        if (typeof onToast === 'function') {
          onToast(`🔔 圣诞铜铃响起！河灯载着「${cleanWish}」缓缓漂向长河 ✨`);
        }
      }
    }
    return item;
  }

  // 预放 3 盏氛围圣诞许愿河灯在河道温柔漂流（含 1 盏贴近木桥水岸走廊，开场即见点点圣诞灯影）
  {
    const seedSpecs = [
      { x: launchWaterPos.x + 8.5, z: launchWaterPos.z - 8.5 },
      { x: launchWaterPos.x + 22.0, z: (meanderC ? meanderC(launchWaterPos.x + 22.0) : launchWaterPos.z) + 18.0 },
      { x: launchWaterPos.x + 44.0, z: (meanderC ? meanderC(launchWaterPos.x + 44.0) : launchWaterPos.z) - 8.0 },
    ];
    for (let i = 0; i < seedSpecs.length; i++) {
      const sx = seedSpecs[i].x;
      let sz = seedSpecs[i].z;
      // 确保落在深水区且避开河心岛
      if (islandCenter) {
        const dIsl = Math.hypot(sx - islandCenter.x, sz - islandCenter.z);
        if (dIsl < (islandDeckInfo?.deckR || 8.4) + 3.5) {
          sz = islandCenter.z + ((sz >= islandCenter.z ? 1 : -1) * ((islandDeckInfo?.deckR || 8.4) + 4.2));
        }
      }
      if (sampleGround(sx, sz) < waterY - 0.15) {
        launchLantern(PRESET_WISHES[i], { user: false, startPos: { x: sx, z: sz }, silent: true });
      }
    }
  }

  // 雪球砸入河面时触发的浪花推灯联动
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

  // ── 6. 每帧更新（漂流、避岛、波浪摇晃、动态暖光池、星尘、投影心愿签）──
  const _proj = new THREE.Vector3();
  const _camDir = new THREE.Vector3();
  const _toLan = new THREE.Vector3();
  const _sortedByDist = [];

  function update(dt, elapsed, { playerPos, indoor = false, ridgeActive = false } = {}) {
    const dtC = Math.min(dt, 0.05);

    // 灯台暖光柔和呼吸
    standLight.intensity = 4.3 + 0.45 * Math.sin(elapsed * 4.2) + 0.25 * Math.sin(elapsed * 9.7);
    if (bellSwing > 0) bellSwing = Math.max(0, bellSwing - dtC * 0.9);

    if (indoor) {
      nearStand = false;
      wishTagEl.style.opacity = '0';
      if (dialogOpen) setDialogOpen(false);
      return;
    }

    nearStand = !!(playerPos && Math.hypot(playerPos.x - standPos.x, playerPos.z - standPos.z) < 3.4);

    // 步进全部漂浮中的圣诞许愿河灯
    _sortedByDist.length = 0;
    const islR = (islandDeckInfo?.deckR || 8.4) + 2.8;

    for (const item of lanterns) {
      if (!item.active) continue;
      item.age += dtC;

      if (item.slideT < 1.0) {
        // 0.75 秒顺滑道入水动画
        item.slideT = Math.min(1.0, item.slideT + dtC / 0.75);
        const ease = 1 - Math.pow(1 - item.slideT, 3);
        item.pos.lerpVectors(item.slideStart, item.slideEnd, ease);
        item.pos.y += Math.sin(item.slideT * Math.PI) * 0.14;
      } else {
        // 沿真实河道 meanderC(x) 顺流向 +X 缓慢漂浮
        const mcNow = meanderC ? meanderC(item.pos.x) : item.pos.z;
        const mcNext = meanderC ? meanderC(item.pos.x + 2.0) : item.pos.z;
        const slopeZ = (mcNext - mcNow) * 0.5;
        const targetZ = mcNow + item.laneOffset;
        const flowSpeed = 1.05 + (item.id % 3) * 0.14;
        const desVx = flowSpeed;
        const desVz = slopeZ * flowSpeed + Math.max(-0.85, Math.min(0.85, (targetZ - item.pos.z) * 0.22));

        // 柔性加速度追踪河水流速（允许被雪球浪花推偏后再缓缓回正）
        item.vel.x += (desVx - item.vel.x) * Math.min(1, dtC * 1.4);
        item.vel.z += (desVz - item.vel.z) * Math.min(1, dtC * 1.4);

        // 平滑绕行河心岛，防止穿入木甲板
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

        // 避开浅滩岸线：若前方水深不足则自动向河道中心回拢
        const nextX = item.pos.x + item.vel.x * dtC;
        const nextZ = item.pos.z + item.vel.z * dtC;
        if (sampleGround && sampleGround(nextX, nextZ) > waterY - 0.10) {
          const toCenterZ = Math.sign(mcNow - item.pos.z) || 1;
          item.vel.z += toCenterZ * 1.4 * dtC;
          item.laneOffset *= 0.92;
        }

        item.pos.x += item.vel.x * dtC;
        item.pos.z += item.vel.z * dtC;

        // 漂出远方视野（下游 > 165m）则无缝回到上游继续循环（氛围灯）或优雅淡出回收
        if (item.pos.x > (islandCenter ? islandCenter.x : 0) + 165) {
          if (!item.isUserLaunched) {
            const resetX = launchWaterPos.x - 16;
            const resetMc = meanderC ? meanderC(resetX) : launchWaterPos.z;
            item.pos.set(resetX, waterY, resetMc + item.laneOffset * 0.5);
            item.age = 0;
          } else {
            item.active = false;
            item.glbWrap.visible = false;
            item.procWrap.visible = false;
            item.wakeMesh.visible = false;
            continue;
          }
        }
      }

      // 水波起伏 + 浪花摇摆阻尼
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
      item.glbWrap.position.set(item.pos.x, wy, item.pos.z);
      item.glbWrap.rotation.set(item.tiltX, item.yaw, item.tiltZ);
      item.procWrap.position.copy(item.glbWrap.position);
      item.procWrap.rotation.copy(item.glbWrap.rotation);

      // 柔和脉动水波涟漪光环
      const wakePhase = (elapsed * 0.55 + item.bobPhase * 0.25) % 1.0;
      item.wakeMesh.position.set(item.pos.x, waterY + 0.022, item.pos.z);
      item.wakeMesh.scale.setScalar(0.85 + wakePhase * 1.45);
      item.wakeMat.opacity = item.slideT >= 0.95 ? (Math.sin(wakePhase * Math.PI) * 0.34) : 0.0;

      if (playerPos) {
        const dSq = (item.pos.x - playerPos.x) ** 2 + (item.pos.z - playerPos.z) ** 2;
        _sortedByDist.push({ item, dSq });
      }
    }

    // 把 4 盏共享动态暖光点光源分配给距玩家最近的 4 盏漂浮河灯
    _sortedByDist.sort((a, b) => a.dSq - b.dSq);
    for (let i = 0; i < dynamicLights.length; i++) {
      const dl = dynamicLights[i];
      if (i < _sortedByDist.length && _sortedByDist[i].dSq < 55 * 55) {
        const it = _sortedByDist[i].item;
        dl.visible = true;
        dl.position.set(it.pos.x, waterY + 0.36, it.pos.z);
        dl.intensity = 3.2 + 0.45 * Math.sin(elapsed * 6.4 + it.bobPhase);
      } else {
        dl.visible = false;
      }
    }

    // 凝视 18m 内的漂浮河灯时，温柔浮现它承载的圣诞心愿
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
        wishTagEl.textContent = `🏮 「${focusItem.wish}」`;
        wishTagEl.style.left = `${Math.max(120, Math.min(window.innerWidth - 120, sx))}px`;
        wishTagEl.style.top = `${Math.max(76, Math.min(window.innerHeight - 90, sy))}px`;
        wishTagEl.style.opacity = '1';
      } else {
        wishTagEl.style.opacity = '0';
      }
    } else {
      wishTagEl.style.opacity = '0';
    }

    // 更新金色星尘粒子池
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
    tryHandleKeyE: () => {
      if (dialogOpen) {
        setDialogOpen(false);
        return true;
      }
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
      hasLanternGlb,
      activeLanterns: lanterns.filter((l) => l.active).length,
      launchedCount,
      splashNudges,
      dialogOpen,
      nearStand,
      lanternPositions: lanterns
        .filter((l) => l.active)
        .map((l) => ({
          id: l.id,
          pos: [+l.pos.x.toFixed(2), +l.pos.y.toFixed(2), +l.pos.z.toFixed(2)],
          wish: l.wish,
          user: l.isUserLaunched,
        })),
    }),
  };
}
