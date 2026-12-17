import * as THREE from 'three';

/**
 * 候选 C：北欧冬日圣诞烟花发射站 (`firework_launcher.glb`)
 * - 安放于河心岛开阔水岸边（自动避障，0 穿模），自带跳动炭火盆光晕与上升火星粒子
 * - 靠近按 E 或左键点击打开圣诞烟花点火面板，可手选 5 种高空礼花图案并点燃引信从炮筒升空：
 *   1. heart     ❤️ 圣诞璀璨爱心
 *   2. star      ⭐ 伯利恒八芒金星
 *   3. tree      🎄 圣诞冷杉树金冠
 *   4. crossette ❄️ 冰晶十字裂星
 *   5. salvo     🎇 五筒齐射庆典（连续点亮 5 根炮筒发射缤纷礼花）
 */

const FIREWORK_PATTERNS = [
  { id: 'heart',     icon: '❤️', name: '圣诞璀璨爱心', desc: '绯红与玫瑰金双层爱心绽放', accent: '#e0425a' },
  { id: 'star',      icon: '⭐', name: '伯利恒金星',   desc: '金耀星芒划破极光夜空',     accent: '#e5ac34' },
  { id: 'tree',      icon: '🎄', name: '圣诞树金冠',   desc: '翠绿冷杉轮廓 + 顶星闪耀',   accent: '#28a85e' },
  { id: 'crossette', icon: '❄️', name: '冰晶十字裂星', desc: '高空二次爆裂四散雪星',     accent: '#4da8f0' },
  { id: 'salvo',     icon: '🎇', name: '五筒齐射庆典', desc: '5 根礼花筒连环轰鸣齐发！', accent: '#d87628' },
];

function playFuseAudio(isSalvo = false) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__fwStationAudioCtx) window.__fwStationAudioCtx = new AC();
    const ctx = window.__fwStationAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // 引信“滋滋”燃烧声 + 炮筒“咚”点火出膛低频声
    const len = Math.floor(ctx.sampleRate * 0.42);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * (0.4 + 0.6 * Math.sin((i / len) * Math.PI));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 3400;
    hp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
    src.connect(hp);
    hp.connect(g);
    g.connect(ctx.destination);
    src.start(now);

    const thumpCount = isSalvo ? 5 : 1;
    for (let k = 0; k < thumpCount; k++) {
      const t0 = now + 0.24 + k * 0.16;
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t0);
      osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.18);
      og.gain.setValueAtTime(0.001, t0);
      og.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    }
  } catch (_) {}
}

/** 程序化烟花发射架兜底（用于 procedural A/B 热切换） */
function buildProceduralLauncher(csm) {
  const g = new THREE.Group();
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x4d3320, roughness: 0.86 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a844, roughness: 0.30, metalness: 0.86 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff8024,
    emissive: 0xff5a12,
    emissiveIntensity: 3.6,
    roughness: 0.4,
  });
  const cols = [0xa82022, 0x1c6838, 0x1e3f78, 0x1e3f78, 0xa82022];
  if (csm) {
    for (const m of [oakMat, brassMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.24), oakMat);
  rail.position.y = 0.88;
  rail.castShadow = true;
  g.add(rail);
  for (const sx of [-0.56, 0.56]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.0, 0.26), oakMat);
    leg.position.set(sx, 0.50, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  for (let i = 0; i < 5; i++) {
    const m = new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.45 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.80, 12), m);
    tube.position.set(-0.38 + i * 0.19, 0.74, 0);
    tube.castShadow = true;
    g.add(tube);
  }
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), emberMat);
  ember.position.set(0.76, 1.04, 0);
  g.add(ember);
  return g;
}

export function createFireworkStation({
  scene,
  heroAssets = null,
  csm = null,
  volumetricPass = null,
  islandFireworks,
  position,
  yaw = 0,
  onToast = null,
}) {
  const root = new THREE.Group();
  root.name = 'firework-station-root';
  root.position.set(position.x, position.y, position.z);
  root.rotation.y = yaw;
  scene.add(root);

  const glbGroup = new THREE.Group();
  glbGroup.name = 'firework-launcher-glb';
  const procGroup = new THREE.Group();
  procGroup.name = 'firework-launcher-proc';
  root.add(glbGroup, procGroup);

  let mountedLauncherSrcRoot = null;
  const mountLauncherGlb = (glbRoot) => {
    if (!glbRoot || mountedLauncherSrcRoot === glbRoot) return;
    mountedLauncherSrcRoot = glbRoot;
    glbGroup.clear();
    glbGroup.add(glbRoot.clone(true));
  };
  const slotRec = heroAssets?.getSlot?.('firework_launcher') || null;
  const hasGlb = !!(slotRec && slotRec.loaded && slotRec.root);
  if (hasGlb) mountLauncherGlb(slotRec.root);
  procGroup.add(buildProceduralLauncher(csm));

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('firework_launcher', {
      proceduralGroup: procGroup,
      glbGroup,
      attachRoot: false,
      onLoaded: (r) => mountLauncherGlb(r),
    });
  } else {
    glbGroup.visible = hasGlb;
    procGroup.visible = !hasGlb;
  }

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.48, 0.92),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(0, 0.74, 0);
  hitMesh.name = 'firework-station-hit';
  root.add(hitMesh);

  // 右侧炭火盆暖红摇曳火光 + 点火瞬间炮口闪光
  const emberLight = new THREE.PointLight(0xff7222, 4.2, 11.5, 1.55);
  emberLight.position.set(0.76, 1.08, 0.02);
  root.add(emberLight);

  const muzzleLight = new THREE.PointLight(0xffe098, 0.0, 14.0, 1.4);
  muzzleLight.position.set(0, 1.28, 0);
  root.add(muzzleLight);

  if (volumetricPass && typeof volumetricPass.addOutdoorLightCone === 'function') {
    root.updateMatrixWorld(true);
    const emberWorld = new THREE.Vector3(0.76, 1.20, 0.02).applyMatrix4(root.matrixWorld);
    volumetricPass.addOutdoorLightCone({
      worldPos: emberWorld,
      height: 1.10,
      topRadius: 0.09,
      bottomRadius: 0.58,
      color: 0xff8c38,
      intensity: 0.18,
      softRadius: 0.54,
    });
  }

  // 炭火盆常驻火星 + 炮口点火火花池（36 颗 InstancedMesh 零泄漏）
  const MAX_EMBERS = 36;
  const emberGeo = new THREE.OctahedronGeometry(0.024, 0);
  const emberMat = new THREE.MeshBasicMaterial({
    color: 0xffb84c,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const emberInst = new THREE.InstancedMesh(emberGeo, emberMat, MAX_EMBERS);
  emberInst.frustumCulled = false;
  root.add(emberInst);
  const embers = [];
  for (let i = 0; i < MAX_EMBERS; i++) {
    embers.push({
      active: i < 12,
      ambient: i < 12,
      x: 0.76, y: 1.06 + (i % 12) * 0.06, z: 0.02,
      vx: 0, vy: 0.35 + (i % 5) * 0.12, vz: 0,
      life: (i % 12) * 0.12, maxLife: 1.4, scale: 0.65,
    });
  }
  const _em4 = new THREE.Matrix4();
  const _eq = new THREE.Quaternion();
  const _ep = new THREE.Vector3();
  const _es = new THREE.Vector3();
  let burstCursor = 12;

  function spawnMuzzleSparks(tubeIndex = 2) {
    const tx = -0.38 + tubeIndex * 0.19;
    for (let k = 0; k < 12; k++) {
      const e = embers[burstCursor];
      burstCursor = 12 + ((burstCursor - 12 + 1) % (MAX_EMBERS - 12));
      e.active = true;
      e.ambient = false;
      e.x = tx + (Math.random() - 0.5) * 0.08;
      e.y = 1.18;
      e.z = (Math.random() - 0.5) * 0.08;
      const a = Math.random() * Math.PI * 2;
      const spd = 0.7 + Math.random() * 1.6;
      e.vx = Math.cos(a) * spd;
      e.vy = 2.6 + Math.random() * 2.4;
      e.vz = Math.sin(a) * spd;
      e.life = 0;
      e.maxLife = 0.55 + Math.random() * 0.35;
      e.scale = 1.15 + Math.random() * 0.65;
    }
    muzzleFlash = 1.0;
  }

  // ── 圣诞烟花点火面板 UI ──
  let dialogOpen = false;
  let nearStation = false;
  let selectedPattern = 'tree';
  let launchedCount = 0;
  let muzzleFlash = 0;
  let lastPattern = null;

  const modalEl = document.createElement('div');
  modalEl.id = 'firework-station-modal';
  modalEl.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:46', 'display:none', 'align-items:center', 'justify-content:center',
    'background:rgba(6,12,24,0.56)', 'backdrop-filter:blur(6px)',
  ].join(';');
  const isMobFw = !!(typeof window !== 'undefined' && window.FirstSnowDevice?.isMobile);
  modalEl.innerHTML = isMobFw
    ? `
    <div style="width:min(480px,93%);max-height:92%;overflow-y:auto;padding:14px 16px;border-radius:18px;background:linear-gradient(155deg,rgba(28,16,18,0.95),rgba(14,20,38,0.95));border:1px solid rgba(255,196,112,0.46);box-shadow:0 24px 64px rgba(0,0,0,0.58);color:#fff2dc;font-family:inherit;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
        <div style="font-size:15.5px;font-weight:700;letter-spacing:0.4px;">🎆 北欧圣诞烟花发射站</div>
        <button type="button" id="fw-close-btn" style="background:none;border:none;color:rgba(255,240,214,0.75);font-size:19px;cursor:pointer;padding:2px 6px;">✕</button>
      </div>
      <div style="font-size:11.5px;line-height:1.45;color:rgba(255,236,208,0.82);margin-bottom:8px;">
        从木桶中装填圣诞礼花弹，用炭火盆点燃引信，看缤纷礼花从发射筒直冲初雪极光夜空！
      </div>
      <div id="fw-pattern-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:10px;"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" id="fw-cancel-btn" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:12.5px;cursor:pointer;">暂不发射</button>
        <button type="button" id="fw-ignite-btn" style="padding:7px 16px;border-radius:10px;border:1px solid rgba(255,204,112,0.78);background:linear-gradient(135deg,#c2242c,#e58b24);color:#fffaf0;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 4px 16px rgba(229,139,36,0.42);">🔥 点燃引信发射！</button>
      </div>
    </div>
  `
    : `
    <div style="width:min(480px,93vw);padding:22px 24px 20px;border-radius:20px;background:linear-gradient(155deg,rgba(28,16,18,0.95),rgba(14,20,38,0.95));border:1px solid rgba(255,196,112,0.46);box-shadow:0 24px 64px rgba(0,0,0,0.58);color:#fff2dc;font-family:inherit;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div style="font-size:17px;font-weight:700;letter-spacing:0.4px;">🎆 北欧圣诞烟花发射站</div>
        <button type="button" id="fw-close-btn" style="background:none;border:none;color:rgba(255,240,214,0.75);font-size:20px;cursor:pointer;padding:2px 6px;">✕</button>
      </div>
      <div style="font-size:12.5px;line-height:1.55;color:rgba(255,236,208,0.82);margin-bottom:12px;">
        从木桶中装填圣诞礼花弹，用炭火盆点燃引信，看缤纷礼花从发射筒直冲初雪极光夜空！
      </div>
      <div id="fw-pattern-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:16px;"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;">
        <button type="button" id="fw-cancel-btn" style="padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:13px;cursor:pointer;">暂不发射</button>
        <button type="button" id="fw-ignite-btn" style="padding:8px 18px;border-radius:10px;border:1px solid rgba(255,204,112,0.78);background:linear-gradient(135deg,#c2242c,#e58b24);color:#fffaf0;font-size:13.5px;font-weight:600;cursor:pointer;box-shadow:0 4px 16px rgba(229,139,36,0.42);">🔥 点燃引信发射！</button>
      </div>
    </div>
  `;
  document.body.appendChild(modalEl);

  const patternGridEl = modalEl.querySelector('#fw-pattern-grid');
  const closeBtn = modalEl.querySelector('#fw-close-btn');
  const cancelBtn = modalEl.querySelector('#fw-cancel-btn');
  const igniteBtn = modalEl.querySelector('#fw-ignite-btn');

  const patternButtons = new Map();
  function syncPatternButtons() {
    for (const p of FIREWORK_PATTERNS) {
      const btn = patternButtons.get(p.id);
      if (!btn) continue;
      const active = p.id === selectedPattern;
      btn.style.borderColor = active ? p.accent : 'rgba(255,222,168,0.22)';
      btn.style.background = active ? 'rgba(255,186,92,0.20)' : 'rgba(255,255,255,0.05)';
      btn.style.boxShadow = active ? `0 0 0 1px ${p.accent}, 0 6px 14px rgba(0,0,0,0.26)` : 'none';
    }
  }
  for (const p of FIREWORK_PATTERNS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.pattern = p.id;
    btn.style.cssText = [
      'text-align:left', 'padding:9px 11px', 'border-radius:12px', 'cursor:pointer',
      'border:1px solid rgba(255,222,168,0.22)', 'background:rgba(255,255,255,0.05)',
      'color:#fff3df', 'display:flex', 'flex-direction:column', 'gap:2px', 'transition:all 0.15s ease',
      p.id === 'salvo' ? 'grid-column:span 2' : '',
    ].join(';');
    btn.innerHTML = `<span style="font-size:13.5px;font-weight:600;">${p.icon} ${p.name}</span><span style="font-size:11.5px;opacity:0.78;">${p.desc}</span>`;
    btn.addEventListener('click', () => {
      selectedPattern = p.id;
      syncPatternButtons();
    });
    patternGridEl.appendChild(btn);
    patternButtons.set(p.id, btn);
  }
  syncPatternButtons();

  function setDialogOpen(open) {
    const next = !!open;
    if (next === dialogOpen) return;
    dialogOpen = next;
    window.__fireworkDialogOpen = dialogOpen;
    modalEl.style.display = dialogOpen ? 'flex' : 'none';
    if (dialogOpen) {
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      syncPatternButtons();
    }
  }

  function ignitePattern(patternId = null, { silent = false } = {}) {
    const pid = FIREWORK_PATTERNS.some((p) => p.id === patternId) ? patternId : selectedPattern;
    const pMeta = FIREWORK_PATTERNS.find((p) => p.id === pid) || FIREWORK_PATTERNS[0];
    lastPattern = pid;
    launchedCount += (pid === 'salvo' ? 5 : 1);

    root.updateMatrixWorld(true);
    const tubeWorld = (idx) => new THREE.Vector3(-0.38 + idx * 0.19, 1.24, 0).applyMatrix4(root.matrixWorld);

    if (pid === 'salvo') {
      const seq = ['heart', 'tree', 'star', 'crossette', 'peony'];
      for (let i = 0; i < 5; i++) {
        spawnMuzzleSparks(i);
        islandFireworks?.launchFromOrigin?.({
          origin: tubeWorld(i),
          type: seq[i],
          delay: i * 0.20,
          latSpread: (i - 2) * 7.5,
        });
      }
    } else {
      const tIdx = launchedCount % 5;
      spawnMuzzleSparks(tIdx);
      islandFireworks?.launchFromOrigin?.({
        origin: tubeWorld(tIdx),
        type: pid,
        delay: 0.08,
        latSpread: (tIdx - 2) * 3.5,
      });
    }

    if (!silent) {
      playFuseAudio(pid === 'salvo');
      const fb = `🔥 引信点燃！${pMeta.icon} 「${pMeta.name}」直冲极光夜空，抬头欣赏吧！`;
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger('fireworks', { keyPoint: 'fireworks', fallback: fb });
        const stYear = window.__story.getState?.()?.year || 1;
        if (stYear >= 4 && launchedCount >= 7) {
          setTimeout(() => {
            window.__story?.triggerYear4FireworkMiscount?.();
          }, 1100);
        }
      } else if (typeof onToast === 'function') {
        onToast(fb);
      }
    }
    return { pattern: pid, launchedCount };
  }

  closeBtn?.addEventListener('click', () => setDialogOpen(false));
  cancelBtn?.addEventListener('click', () => setDialogOpen(false));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) setDialogOpen(false); });
  igniteBtn?.addEventListener('click', () => {
    setDialogOpen(false);
    ignitePattern(selectedPattern);
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && dialogOpen) {
      e.preventDefault();
      e.stopPropagation();
      setDialogOpen(false);
    }
  }, true);

  function update(dt, elapsed, { playerPos, indoor = false, ridgeActive = false } = {}) {
    const dtC = Math.min(dt, 0.05);
    emberLight.intensity = 3.8 + 0.85 * Math.sin(elapsed * 7.6) + 0.45 * Math.cos(elapsed * 14.2);

    if (muzzleFlash > 0) {
      muzzleFlash = Math.max(0, muzzleFlash - dtC * 3.2);
      muzzleLight.intensity = muzzleFlash * 12.0;
    } else {
      muzzleLight.intensity = 0;
    }

    if (indoor) {
      nearStation = false;
      if (dialogOpen) setDialogOpen(false);
      return;
    }

    nearStation = !!(playerPos && !ridgeActive && Math.hypot(playerPos.x - position.x, playerPos.z - position.z) < 2.85);

    for (let i = 0; i < MAX_EMBERS; i++) {
      const e = embers[i];
      if (!e.active) {
        _em4.compose(_ep.set(0, -999, 0), _eq.identity(), _es.set(0, 0, 0));
        emberInst.setMatrixAt(i, _em4);
        continue;
      }
      e.life += dtC;
      if (e.life >= e.maxLife) {
        if (e.ambient) {
          e.life = 0;
          e.x = 0.76 + (Math.random() - 0.5) * 0.09;
          e.y = 1.04;
          e.z = 0.02 + (Math.random() - 0.5) * 0.09;
          e.vx = (Math.random() - 0.5) * 0.14;
          e.vy = 0.42 + Math.random() * 0.35;
          e.vz = (Math.random() - 0.5) * 0.14;
          e.maxLife = 0.9 + Math.random() * 0.8;
        } else {
          e.active = false;
          _em4.compose(_ep.set(0, -999, 0), _eq.identity(), _es.set(0, 0, 0));
          emberInst.setMatrixAt(i, _em4);
          continue;
        }
      }
      if (!e.ambient) e.vy -= 5.8 * dtC;
      e.x += e.vx * dtC + (e.ambient ? Math.sin(elapsed * 5 + i) * 0.06 * dtC : 0);
      e.y += e.vy * dtC;
      e.z += e.vz * dtC;
      const fade = Math.sin((e.life / e.maxLife) * Math.PI);
      const sc = e.scale * fade;
      _em4.compose(_ep.set(e.x, e.y, e.z), _eq.identity(), _es.set(sc, sc, sc));
      emberInst.setMatrixAt(i, _em4);
    }
    emberInst.instanceMatrix.needsUpdate = true;
  }

  return {
    root,
    hitMesh,
    position: root.position,
    openDialog: () => setDialogOpen(true),
    closeDialog: () => setDialogOpen(false),
    isDialogOpen: () => dialogOpen,
    isNear: () => nearStation,
    tryHandleKeyE: () => {
      if (dialogOpen) return true;
      if (nearStation) {
        setDialogOpen(true);
        return true;
      }
      return false;
    },
    ignitePattern,
    update,
    getState: () => ({
      pos: [+position.x.toFixed(2), +position.y.toFixed(2), +position.z.toFixed(2)],
      hasGlb,
      nearStation,
      dialogOpen,
      selectedPattern,
      lastPattern,
      launchedCount,
    }),
  };
}
