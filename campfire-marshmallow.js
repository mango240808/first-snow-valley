import * as THREE from 'three';

/**
 * 室外雪地篝火与烤棉花糖互动系统 (`campfire-marshmallow.js`)
 * - 位于通往木屋雪径旁林间空地：石圈堆砌、炭化松木柴垛、跳动火光与火星粒子、原木长凳
 * - 靠近按 E 或左键点击可打开/切换烤棉花糖模式：
 *   1. 点击「🔥 添一把干柴」让火焰腾起并响起木柴噼啪声
 *   2. 点击「🍢 伸向炉火烤棉花糖」：3D 长柄烤叉伸向火舌，棉花糖随炙烤时间从雪白 → 焦糖金黄 → 微焦冒烟彩蛋
 */

function playCampfireAudio(kind = 'crackle') {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__campfireAudioCtx) window.__campfireAudioCtx = new AC();
    const ctx = window.__campfireAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (kind === 'crackle' || kind === 'stoke') {
      const pops = kind === 'stoke' ? 6 : 3;
      for (let p = 0; p < pops; p++) {
        const t0 = now + p * 0.065 + Math.random() * 0.03;
        const len = Math.floor(ctx.sampleRate * 0.045);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400 + Math.random() * 1800;
        bp.Q.value = 1.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(kind === 'stoke' ? 0.11 : 0.06, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.044);
        src.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        src.start(t0);
      }
      if (kind === 'stoke') {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(115, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.25);
        og.gain.setValueAtTime(0.08, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(og);
        og.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      }
    } else if (kind === 'done') {
      const notes = [587.33, 739.99, 880.0];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const t0 = now + idx * 0.07;
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.07, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.38);
      });
    }
  } catch (_) {}
}

export function createSnowCampfire({
  scene,
  csm = null,
  volumetricPass = null,
  position,
  onToast = null,
}) {
  const root = new THREE.Group();
  root.name = 'snow-campfire-root';
  root.position.set(position.x, position.y, position.z);
  scene.add(root);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b515c, roughness: 0.92, metalness: 0.04 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 });
  const logMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.88 });
  const charMat = new THREE.MeshStandardMaterial({
    color: 0x26140c,
    emissive: 0xff4c10,
    emissiveIntensity: 1.85,
    roughness: 0.78,
  });
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.82 });
  if (csm) {
    for (const m of [stoneMat, snowMat, logMat, stickMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }

  // 1. 12 块环状露营石圈 + 积雪外沿
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 0.64 + (i % 2) * 0.04;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15 + (i % 3) * 0.025, 0), stoneMat);
    st.position.set(Math.cos(a) * r, 0.08, Math.sin(a) * r);
    st.scale.set(1.15, 0.72, 1.05);
    st.rotation.set(i * 0.4, a, i * 0.25);
    st.castShadow = true;
    st.receiveShadow = true;
    root.add(st);
  }
  const ashBed = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.06, 14), charMat);
  ashBed.position.y = 0.03;
  root.add(ashBed);

  // 2. 交叉架起的 5 根篝火松木柴
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.74, 8), logMat);
    log.position.set(Math.cos(a) * 0.14, 0.24, Math.sin(a) * 0.14);
    log.rotation.z = Math.cos(a) * 0.56;
    log.rotation.x = -Math.sin(a) * 0.56;
    log.castShadow = true;
    root.add(log);
  }

  // 3. 旁侧原木长凳（带薄雪）
  const bench = new THREE.Group();
  bench.position.set(0, 0, 1.55);
  const benchLog = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 1.55, 10), logMat);
  benchLog.rotation.z = Math.PI / 2;
  benchLog.position.y = 0.34;
  benchLog.castShadow = true;
  benchLog.receiveShadow = true;
  const benchSnow = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 0.22), snowMat);
  benchSnow.position.set(0, 0.51, 0);
  bench.add(benchLog, benchSnow);
  for (const sx of [-0.56, 0.56]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.28, 7), logMat);
    leg.position.set(sx, 0.14, 0);
    bench.add(leg);
  }
  root.add(bench);

  // 4. 三层交错篝火火焰锥 + 炽热火光
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff6b1a,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffe07a,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameGroup = new THREE.Group();
  flameGroup.position.y = 0.16;
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 9), flameOuterMat);
  flameOuter.position.y = 0.34;
  const flameMid = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.56, 8), flameOuterMat);
  flameMid.position.set(0.06, 0.26, -0.04);
  flameMid.rotation.z = -0.14;
  const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), flameCoreMat);
  flameCore.position.y = 0.22;
  flameGroup.add(flameOuter, flameMid, flameCore);
  root.add(flameGroup);

  const fireLight = new THREE.PointLight(0xff8428, 6.2, 16.0, 1.5);
  fireLight.position.set(0, 0.85, 0);
  root.add(fireLight);

  if (volumetricPass && typeof volumetricPass.addOutdoorLightCone === 'function') {
    volumetricPass.addOutdoorLightCone({
      worldPos: new THREE.Vector3(position.x, position.y + 1.15, position.z),
      height: 1.55,
      topRadius: 0.22,
      bottomRadius: 1.25,
      color: 0xff9238,
      intensity: 0.24,
      softRadius: 0.82,
    });
  }

  // 5. 3D 烤棉花糖长木叉（平时斜靠原木凳，烤制时伸入篝火上方并实时变焦糖色！）
  const skewerPivot = new THREE.Group();
  skewerPivot.position.set(0.32, 0.44, 0.92);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.92, 7), stickMat);
  stick.rotation.x = Math.PI / 2;
  stick.position.z = -0.42;
  const marshMat = new THREE.MeshStandardMaterial({ color: 0xfff8ef, roughness: 0.72 });
  const marsh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.064, 12), marshMat);
  marsh1.rotation.x = Math.PI / 2;
  marsh1.position.z = -0.82;
  const marsh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.062, 12), marshMat);
  marsh2.rotation.x = Math.PI / 2;
  marsh2.position.z = -0.74;
  skewerPivot.add(stick, marsh1, marsh2);
  skewerPivot.visible = false;
  root.add(skewerPivot);

  // 6. 上升火星粒子池（28 颗 InstancedMesh）
  const SPARK_N = 28;
  const spGeo = new THREE.OctahedronGeometry(0.022, 0);
  const spMat = new THREE.MeshBasicMaterial({
    color: 0xffb848,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const spInst = new THREE.InstancedMesh(spGeo, spMat, SPARK_N);
  spInst.frustumCulled = false;
  root.add(spInst);
  const sparks = Array.from({ length: SPARK_N }, (_, i) => ({
    x: 0, y: 0.2 + (i % 7) * 0.22, z: 0,
    vx: (Math.random() - 0.5) * 0.25, vy: 0.65 + Math.random() * 0.75, vz: (Math.random() - 0.5) * 0.25,
    life: (i / SPARK_N) * 1.5, maxLife: 1.2 + Math.random() * 0.9, scale: 0.7 + Math.random() * 0.6,
  }));
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.92, 1.15, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 0.55;
  hitMesh.name = 'snow-campfire-hit';
  root.add(hitMesh);

  // ── 互动状态与简洁磨砂控制浮层 ──
  let nearCampfire = false;
  let fireLevel = 1.0; // 1.0..1.85
  let roasting = false;
  let roastProgress = 0.0; // 0 = 雪白, 0.55..0.88 = 完美焦糖金黄, >0.95 = 微微烤焦彩蛋
  let roastedCount = 0;
  let stokedCount = 0;
  let toastStageNotified = 0;

  const panelEl = document.createElement('div');
  panelEl.id = 'campfire-roast-panel';
  panelEl.style.cssText = [
    'position:fixed', 'left:50%', 'bottom:86px', 'transform:translateX(-50%)', 'z-index:38',
    'display:none', 'flex-direction:column', 'gap:8px', 'min-width:296px', 'padding:14px 16px',
    'border-radius:16px', 'background:rgba(24,14,10,0.88)', 'backdrop-filter:blur(10px)',
    'border:1px solid rgba(255,186,98,0.45)', 'box-shadow:0 14px 36px rgba(0,0,0,0.48)',
    'color:#ffeed6', 'font-family:inherit',
  ].join(';');
  panelEl.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span style="font-size:14px;font-weight:700;">🔥 雪地露营篝火 · 烤棉花糖</span>
      <button type="button" id="cf-close-btn" style="background:none;border:none;color:rgba(255,236,204,0.75);font-size:16px;cursor:pointer;">✕</button>
    </div>
    <div style="height:8px;border-radius:999px;background:rgba(255,255,255,0.12);overflow:hidden;">
      <div id="cf-roast-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#fff6e8,#f2b852,#9a4518);transition:width 0.1s linear;"></div>
    </div>
    <div id="cf-roast-status" style="font-size:12px;color:rgba(255,232,196,0.82);">准备就绪 · 伸出烤叉烤一串焦糖棉花糖吧！</div>
    <div style="display:flex;gap:8px;">
      <button type="button" id="cf-stoke-btn" style="flex:1;padding:7px 10px;border-radius:10px;border:1px solid rgba(255,184,96,0.42);background:rgba(255,148,54,0.18);color:#ffebd0;font-size:12.5px;cursor:pointer;">🪵 添柴旺火</button>
      <button type="button" id="cf-roast-btn" style="flex:1.25;padding:7px 10px;border-radius:10px;border:1px solid rgba(255,214,132,0.72);background:linear-gradient(135deg,#c2421c,#e08e28);color:#fffaf0;font-size:12.5px;font-weight:600;cursor:pointer;">🍢 开始烤棉花糖</button>
    </div>
  `;
  document.body.appendChild(panelEl);

  const barEl = panelEl.querySelector('#cf-roast-bar');
  const statusEl = panelEl.querySelector('#cf-roast-status');
  const stokeBtn = panelEl.querySelector('#cf-stoke-btn');
  const roastBtn = panelEl.querySelector('#cf-roast-btn');
  const closeBtn = panelEl.querySelector('#cf-close-btn');
  let panelOpen = false;

  const _cWhite = new THREE.Color(0xfff8ef);
  const _cGold = new THREE.Color(0xd9923b);
  const _cChar = new THREE.Color(0x3a2012);

  function syncPanelUI() {
    panelEl.style.display = panelOpen ? 'flex' : 'none';
    if (barEl) barEl.style.width = `${Math.min(100, Math.round(roastProgress * 100))}%`;
    if (roastBtn) {
      roastBtn.textContent = roasting ? '😋 趁热品尝！' : '🍢 开始烤棉花糖';
    }
    if (statusEl) {
      if (!roasting) {
        statusEl.textContent = `已烤好 ${roastedCount} 串 · 添柴可加快炙烤速度`;
      } else if (roastProgress < 0.55) {
        statusEl.textContent = '🔥 正在慢火烘烤中，棉花糖渐渐蓬松变软…';
      } else if (roastProgress < 0.92) {
        statusEl.textContent = '✨ 完美焦糖金黄！现在点击「趁热品尝」口感最佳！';
      } else {
        statusEl.textContent = '💨 哎呀有点烤焦冒小烟啦！快收回来尝尝焦香彩蛋！';
      }
    }
  }

  function setPanelOpen(open) {
    panelOpen = !!open;
    if (!panelOpen) {
      roasting = false;
      skewerPivot.visible = false;
    } else if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
    syncPanelUI();
  }

  function stokeFire() {
    fireLevel = Math.min(1.85, fireLevel + 0.42);
    stokedCount += 1;
    playCampfireAudio('stoke');
    if (typeof onToast === 'function') {
      onToast('🪵 添了一把干松木，篝火噼啪作响蹿高了一截！');
    }
    syncPanelUI();
  }

  function toggleRoast() {
    if (!roasting) {
      roasting = true;
      roastProgress = 0.0;
      toastStageNotified = 0;
      skewerPivot.visible = true;
      marshMat.color.copy(_cWhite);
      playCampfireAudio('crackle');
      if (typeof onToast === 'function') {
        onToast('🍢 把白胖胖的棉花糖伸向雪地篝火，慢慢烤成焦糖金黄吧…');
      }
    } else {
      roasting = false;
      skewerPivot.visible = false;
      roastedCount += 1;
      playCampfireAudio('done');
      if (typeof onToast === 'function') {
        if (roastProgress >= 0.92) {
          onToast('💨 咔嚓！微微烤焦冒小烟的棉花糖别有一番露营风味！');
        } else if (roastProgress >= 0.52) {
          onToast('✨ 外酥里嫩的焦糖金黄烤棉花糖入口即化，全身都暖了起来！');
        } else {
          onToast('🍡 温温软软的半熟烤棉花糖，带着松木清香！');
        }
      }
    }
    syncPanelUI();
  }

  stokeBtn?.addEventListener('click', stokeFire);
  roastBtn?.addEventListener('click', toggleRoast);
  closeBtn?.addEventListener('click', () => setPanelOpen(false));

  function update(dt, elapsed, { playerPos, indoor = false, ridgeActive = false } = {}) {
    const dtC = Math.min(dt, 0.05);
    fireLevel = Math.max(1.0, fireLevel - dtC * 0.045);

    const flicker = 0.86 + Math.sin(elapsed * 9.5) * 0.12 + Math.cos(elapsed * 16.3) * 0.08;
    flameGroup.scale.set(
      0.92 + fireLevel * 0.16,
      (0.85 + fireLevel * 0.35) * flicker,
      0.92 + fireLevel * 0.16,
    );
    flameGroup.rotation.y = elapsed * 1.4;
    fireLight.intensity = 5.4 * fireLevel * flicker;

    if (indoor) {
      nearCampfire = false;
      if (panelOpen) setPanelOpen(false);
      return;
    }

    nearCampfire = !!(playerPos && !ridgeActive && Math.hypot(playerPos.x - position.x, playerPos.z - position.z) < 3.1);
    if (panelOpen && playerPos && Math.hypot(playerPos.x - position.x, playerPos.z - position.z) > 6.5) {
      setPanelOpen(false);
    }

    if (roasting) {
      roastProgress = Math.min(1.0, roastProgress + dtC * (0.14 * fireLevel));
      skewerPivot.rotation.z = Math.sin(elapsed * 2.2) * 0.08;
      skewerPivot.rotation.x = -0.14 + Math.sin(elapsed * 1.6) * 0.04;
      if (roastProgress <= 0.72) {
        marshMat.color.lerpColors(_cWhite, _cGold, roastProgress / 0.72);
      } else {
        marshMat.color.lerpColors(_cGold, _cChar, (roastProgress - 0.72) / 0.28);
      }
      if (roastProgress >= 0.56 && toastStageNotified < 1) {
        toastStageNotified = 1;
        playCampfireAudio('crackle');
      }
      if (roastProgress >= 0.92 && toastStageNotified < 2) {
        toastStageNotified = 2;
        playCampfireAudio('crackle');
      }
      syncPanelUI();
    }

    for (let i = 0; i < SPARK_N; i++) {
      const sp = sparks[i];
      sp.life += dtC;
      if (sp.life >= sp.maxLife) {
        sp.life = 0;
        sp.x = (Math.random() - 0.5) * 0.28;
        sp.y = 0.22;
        sp.z = (Math.random() - 0.5) * 0.28;
        sp.vx = (Math.random() - 0.5) * 0.32;
        sp.vy = (0.75 + Math.random() * 0.85) * fireLevel;
        sp.vz = (Math.random() - 0.5) * 0.32;
        sp.maxLife = 1.0 + Math.random() * 0.9;
      }
      sp.x += (sp.vx + Math.sin(elapsed * 4.5 + i) * 0.14) * dtC;
      sp.y += sp.vy * dtC;
      sp.z += sp.vz * dtC;
      const sc = sp.scale * Math.sin((sp.life / sp.maxLife) * Math.PI);
      _m4.compose(_p.set(sp.x, sp.y, sp.z), _q.identity(), _s.set(sc, sc, sc));
      spInst.setMatrixAt(i, _m4);
    }
    spInst.instanceMatrix.needsUpdate = true;
  }

  return {
    root,
    hitMesh,
    position: root.position,
    openPanel: () => setPanelOpen(true),
    closePanel: () => setPanelOpen(false),
    isPanelOpen: () => panelOpen,
    isNear: () => nearCampfire,
    stokeFire,
    toggleRoast,
    tryHandleKeyE: () => {
      if (panelOpen) {
        setPanelOpen(false);
        return true;
      }
      if (nearCampfire) {
        setPanelOpen(true);
        return true;
      }
      return false;
    },
    update,
    getState: () => ({
      pos: [+position.x.toFixed(2), +position.y.toFixed(2), +position.z.toFixed(2)],
      nearCampfire,
      panelOpen,
      roasting,
      roastProgress: +roastProgress.toFixed(2),
      roastedCount,
      stokedCount,
      fireLevel: +fireLevel.toFixed(2),
    }),
  };
}
