import * as THREE from 'three';

/**
 * 3A 室外雪地篝火与烤棉花糖互动系统 (`campfire-marshmallow.js` + `snow_campfire.glb`)
 * - 接入 Blender 5.3.0 精雕 3A 资产 `snow_campfire.glb`（石圈火塘 + 焦黑炭木柴垛 + HDR 炽热炭床 + 覆雪原木凳 + 棉花糖补给树桩红铁罐 + 双叉烤棉花糖长签）
 * - 完整支持 `glb <-> procedural` 双容器热切换
 * - 靠近按 E 或左键点击打开烤棉花糖浮层：
 *   1. 「🪵 添柴旺火」：火焰腾起 + 木柴噼啪音效 + 加快炙烤速度
 *   2. 「🍢 烤棉花糖」：3D 精雕双叉烤签伸向篝火，棉花糖实时由雪白 → 焦糖金黄 → 烤焦冒小烟彩蛋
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
        g.gain.setValueAtTime(kind === 'stoke' ? 0.055 : 0.032, t0);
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
        og.gain.setValueAtTime(0.042, now);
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

function buildProceduralCampfireBase(csm) {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b515c, roughness: 0.92, metalness: 0.04 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.88 });
  const logMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.88 });
  const charMat = new THREE.MeshStandardMaterial({
    color: 0x26140c,
    emissive: 0xff4c10,
    emissiveIntensity: 1.85,
    roughness: 0.78,
  });
  if (csm) {
    for (const m of [stoneMat, snowMat, logMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 0.64 + (i % 2) * 0.04;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15 + (i % 3) * 0.025, 0), stoneMat);
    st.position.set(Math.cos(a) * r, 0.08, Math.sin(a) * r);
    st.scale.set(1.15, 0.72, 1.05);
    st.castShadow = false;
    st.receiveShadow = true;
    g.add(st);
  }
  const ashBed = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.06, 14), charMat);
  ashBed.position.y = 0.03;
  g.add(ashBed);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.74, 8), logMat);
    log.position.set(Math.cos(a) * 0.14, 0.24, Math.sin(a) * 0.14);
    log.rotation.z = Math.cos(a) * 0.56;
    log.rotation.x = -Math.sin(a) * 0.56;
    log.castShadow = false;
    g.add(log);
  }
  const bench = new THREE.Group();
  bench.position.set(0, 0, -1.55);
  const benchLog = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 1.55, 10), logMat);
  benchLog.rotation.z = Math.PI / 2;
  benchLog.position.y = 0.34;
  benchLog.castShadow = false;
  benchLog.receiveShadow = true;
  const benchSnow = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 0.22), snowMat);
  benchSnow.position.set(0, 0.51, 0);
  bench.add(benchLog, benchSnow);
  g.add(bench);
  return g;
}

export function createSnowCampfire({
  scene,
  heroAssets = null,
  csm = null,
  volumetricPass = null,
  position,
  onToast = null,
}) {
  const root = new THREE.Group();
  root.name = 'snow-campfire-root';
  root.position.set(position.x, position.y, position.z);
  scene.add(root);

  // ── 1. 3A 精雕篝火套件双容器 (`snow_campfire.glb` <-> 程序化兜底) ──
  const glbBaseGroup = new THREE.Group();
  glbBaseGroup.name = 'campfire-glb-base';
  const procBaseGroup = new THREE.Group();
  procBaseGroup.name = 'campfire-proc-base';
  root.add(glbBaseGroup, procBaseGroup);

  const slotRec = heroAssets?.getSlot?.('snow_campfire') || null;
  let hasGlb = !!(slotRec && slotRec.loaded && slotRec.root);

  const marshMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ef,
    roughness: 0.72,
    metalness: 0.02,
    emissive: 0x3a1404,
    emissiveIntensity: 0.0,
  });

  // 3D 烤棉花糖长签容器（优先挂载 Blender 精雕双叉烤签 + 3 颗饱满枕形棉花糖）
  const skewerPivot = new THREE.Group();
  skewerPivot.position.set(0.28, 0.56, -0.96);
  skewerPivot.visible = false;
  root.add(skewerPivot);

  const skewerGlbWrap = new THREE.Group();
  const skewerProcWrap = new THREE.Group();
  skewerPivot.add(skewerGlbWrap, skewerProcWrap);

  let glbMounted = false;
  function mountCampfireGlbParts(force = false) {
    if ((glbMounted && !force) || !heroAssets?.clonePart) return false;
    const basePart = heroAssets.clonePart('snow_campfire', 'Campfire_Base');
    const emberPart = heroAssets.clonePart('snow_campfire', 'Campfire_EmbersGlow');
    if (!basePart) return false;
    glbMounted = true;
    hasGlb = true;
    glbBaseGroup.clear();
    skewerGlbWrap.clear();
    glbBaseGroup.add(basePart);
    if (emberPart) glbBaseGroup.add(emberPart);

    const skPart = heroAssets.clonePart('snow_campfire', 'Campfire_Skewer');
    const msPart = heroAssets.clonePart('snow_campfire', 'Campfire_Marshmallows');
    if (skPart) skewerGlbWrap.add(skPart);
    if (msPart) {
      msPart.traverse((o) => {
        if (o.isMesh) {
          o.material = marshMat;
          o.castShadow = false;
        }
      });
      skewerGlbWrap.add(msPart);
    }
    return true;
  }
  if (hasGlb) mountCampfireGlbParts();

  procBaseGroup.add(buildProceduralCampfireBase(csm));
  {
    const stickMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.82 });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.96, 7), stickMat);
    stick.rotation.x = Math.PI / 2;
    stick.position.z = 0.46;
    const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.064, 12), marshMat);
    m1.rotation.x = Math.PI / 2;
    m1.position.z = 0.84;
    const m2 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.062, 12), marshMat);
    m2.rotation.x = Math.PI / 2;
    m2.position.z = 0.92;
    skewerProcWrap.add(stick, m1, m2);
  }

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('snow_campfire', {
      proceduralGroup: procBaseGroup,
      glbGroup: glbBaseGroup,
      attachRoot: false,
      onLoaded: () => {
        mountCampfireGlbParts(true);
        skewerGlbWrap.visible = true;
        skewerProcWrap.visible = false;
      },
      onModeChange: (mode) => {
        if (mode === 'glb' && !glbMounted) mountCampfireGlbParts();
        const useG = mode === 'glb' && hasGlb;
        skewerGlbWrap.visible = useG;
        skewerProcWrap.visible = !useG;
      },
    });
  } else {
    glbBaseGroup.visible = hasGlb;
    procBaseGroup.visible = !hasGlb;
    skewerGlbWrap.visible = hasGlb;
    skewerProcWrap.visible = !hasGlb;
  }

  // ── 2. 柔美 GLSL 有机扰动火焰（告别硬边几何圆锥）+ 暖红摇曳火光 + 体积光锥 ──
  const flameUniforms = {
    uTime: { value: 0 },
    uLevel: { value: 1.0 },
  };
  const flameShaderMat = new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uLevel;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 6.2 + p.y * 5.2 + position.x * 4.0) * 0.065 * uv.y * uv.y;
        float swayZ = cos(uTime * 5.1 + p.y * 4.6) * 0.055 * uv.y * uv.y;
        p.x += sway * uLevel;
        p.z += swayZ * uLevel;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uLevel;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.04; a *= 0.5; }
        return v;
      }
      void main() {
        vec2 uv = vUv;
        float x = (uv.x - 0.5) * 2.0;
        float y = uv.y;
        float n = fbm(vec2(x * 2.4, y * 3.6 - uTime * 3.1));
        float shape = (1.0 - y * 0.92) * (1.0 - smoothstep(0.18, 0.95, abs(x) / max(0.08, 1.0 - y * 0.72)));
        float tongue = shape + (n - 0.42) * (0.45 + 0.35 * y);
        float alpha = smoothstep(0.16, 0.62, tongue) * smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.74, 1.0, y));
        if (alpha < 0.01) discard;
        vec3 outerC = vec3(1.0, 0.24, 0.03);
        vec3 midC   = vec3(1.0, 0.56, 0.10);
        vec3 coreC  = vec3(1.0, 0.92, 0.55);
        float core = smoothstep(0.36, 0.85, tongue) * (1.0 - y * 0.68);
        vec3 col = mix(outerC, midC, smoothstep(0.15, 0.55, tongue));
        col = mix(col, coreC, core);
        gl_FragColor = vec4(col * (1.15 + 0.25 * uLevel), alpha * 0.88);
      }
    `,
  });
  const flameGroup = new THREE.Group();
  flameGroup.position.y = 0.12;
  const flamePlaneGeo = new THREE.PlaneGeometry(0.68, 0.88, 6, 12);
  flamePlaneGeo.translate(0, 0.44, 0);
  for (let i = 0; i < 3; i++) {
    const fp = new THREE.Mesh(flamePlaneGeo, flameShaderMat);
    fp.rotation.y = (i / 3) * Math.PI;
    fp.scale.set(i === 0 ? 1.0 : 0.88, i === 0 ? 1.04 : 0.92, 1.0);
    flameGroup.add(fp);
  }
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

  // ── 3. 上升火星粒子池 + 烤焦小烟粒子 ──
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

  // 棉花糖烤焦时飘出的小灰烟雾团
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xb8bcc4,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const smokePuffs = Array.from({ length: 4 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), smokeMat);
    m.visible = false;
    m.position.set(0.24, 0.58 + i * 0.14, -0.08);
    root.add(m);
    return m;
  });

  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.20, 1.25, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 0.58;
  hitMesh.name = 'snow-campfire-hit';
  root.add(hitMesh);

  // ── 4. 互动状态与磨砂控制浮层 ──
  let nearCampfire = false;
  let fireLevel = 1.0;
  let roasting = false;
  let roastProgress = 0.0;
  let roastedCount = 0;
  let stokedCount = 0;
  let toastStageNotified = 0;

  const isMobCamp = !!(typeof window !== 'undefined' && window.FirstSnowDevice?.isMobile);
  const panelEl = document.createElement('div');
  panelEl.id = 'campfire-roast-panel';
  panelEl.style.cssText = (isMobCamp
    ? [
        'position:fixed', 'left:50%', 'bottom:max(18px,env(safe-area-inset-bottom))', 'transform:translateX(-50%)', 'z-index:38',
        'display:none', 'flex-direction:column', 'gap:8px', 'width:min(336px,calc(100% - 24px))', 'max-height:90%', 'overflow-y:auto',
        'padding:13px 15px',
        'border-radius:5px', 'background:linear-gradient(180deg,rgba(35,24,18,0.95),rgba(22,15,11,0.96))',
        'border:1px solid rgba(214,179,126,0.40)', 'outline:1px solid rgba(214,179,126,0.14)', 'outline-offset:-4px',
        'box-shadow:0 16px 40px rgba(4,2,1,0.62)',
        'color:#f3e7d3', 'font-family:"Songti SC","STSong","Noto Serif SC",Georgia,serif',
      ]
    : [
        'position:fixed', 'left:50%', 'bottom:86px', 'transform:translateX(-50%)', 'z-index:38',
        'display:none', 'flex-direction:column', 'gap:9px', 'min-width:320px', 'padding:15px 18px',
        'border-radius:5px', 'background:linear-gradient(180deg,rgba(35,24,18,0.95),rgba(22,15,11,0.96))',
        'border:1px solid rgba(214,179,126,0.40)', 'outline:1px solid rgba(214,179,126,0.14)', 'outline-offset:-4px',
        'box-shadow:0 16px 40px rgba(4,2,1,0.62)',
        'color:#f3e7d3', 'font-family:"Songti SC","STSong","Noto Serif SC",Georgia,serif',
      ]
  ).join(';');
  panelEl.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span style="display:inline-flex;align-items:center;gap:8px;font-size:14.5px;font-weight:600;letter-spacing:0.1em;color:#f5e8d0;">
        <span style="width:7px;height:7px;border-radius:50%;background:#d4863a;box-shadow:0 0 8px rgba(212,134,58,0.65);"></span>
        <span>林间雪夜篝火 · 慢烤棉花糖</span>
      </span>
      <button type="button" id="cf-close-btn" aria-label="收起篝火面板" style="background:none;border:1px solid rgba(214,179,126,0.26);border-radius:3px;color:rgba(242,226,200,0.80);font-size:14px;cursor:pointer;padding:2px 7px;">✕</button>
    </div>
    <div style="height:6px;border-radius:3px;background:rgba(214,179,126,0.16);border:1px solid rgba(214,179,126,0.24);overflow:hidden;">
      <div id="cf-roast-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#f5ebd8,#d99a44,#8f3e1c);transition:width 0.1s linear;"></div>
    </div>
    <div id="cf-roast-status" style="font-size:12px;color:rgba(226,208,180,0.82);letter-spacing:0.05em;">准备就绪 · 伸出烤叉烤一串焦糖棉花糖吧</div>
    <div style="display:flex;gap:8px;">
      <button type="button" id="cf-stoke-btn" style="flex:1;padding:8px 10px;border-radius:3px;border:1px solid rgba(214,179,126,0.36);background:rgba(46,33,24,0.88);color:#efe2cb;font-size:12.5px;letter-spacing:0.08em;cursor:pointer;font-family:inherit;">添柴旺火</button>
      <button type="button" id="cf-roast-btn" style="flex:1.25;padding:8px 10px;border-radius:3px;border:1px solid rgba(226,184,132,0.56);background:linear-gradient(180deg,#983236,#742024);color:#fdf2df;font-size:12.5px;font-weight:600;letter-spacing:0.08em;cursor:pointer;font-family:inherit;">开始烤棉花糖</button>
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
      roastBtn.textContent = roasting ? '趁热品尝' : '开始烤棉花糖';
    }
    if (statusEl) {
      if (!roasting) {
        statusEl.textContent = `已烤好 ${roastedCount} 串 · 添柴可加快炙烤速度`;
      } else if (roastProgress < 0.55) {
        statusEl.textContent = '慢火烘烤中，棉花糖渐渐蓬松变软…';
      } else if (roastProgress < 0.90) {
        statusEl.textContent = '焦糖金黄恰到好处，点「趁热品尝」口感最佳';
      } else {
        statusEl.textContent = '边缘微焦冒出轻烟，快收回来尝尝焦香彩蛋';
      }
    }
  }

  function setPanelOpen(open) {
    panelOpen = !!open;
    window.__campfirePanelOpen = panelOpen;
    if (!panelOpen) {
      roasting = false;
      skewerPivot.visible = false;
      smokePuffs.forEach((m) => { m.visible = false; });
    } else if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
    syncPanelUI();
  }

  function stokeFire() {
    fireLevel = Math.min(1.85, fireLevel + 0.42);
    stokedCount += 1;
    playCampfireAudio('stoke');
    const fallback = '🪵 添了一把干松木，篝火噼啪作响蹿高了一截！';
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('campfire_wood', { fallback });
    } else if (typeof onToast === 'function') {
      onToast(fallback);
    }
    syncPanelUI();
  }

  function toggleRoast() {
    if (!roasting) {
      roasting = true;
      roastProgress = 0.0;
      toastStageNotified = 0;
      skewerPivot.visible = true;
      skewerPivot.scale.setScalar(1.0);
      marshMat.color.copy(_cWhite);
      marshMat.roughness = 0.72;
      marshMat.emissiveIntensity = 0.0;
      playCampfireAudio('crackle');
      if (typeof onToast === 'function') {
        onToast('🍢 把精雕双叉棉花糖伸向篝火，慢慢烤成焦糖金黄吧…');
      }
    } else {
      roasting = false;
      skewerPivot.visible = false;
      smokePuffs.forEach((m) => { m.visible = false; });
      roastedCount += 1;
      playCampfireAudio('done');
      // Round 14B：记录第 1 年棉花糖焦度，供第 5 年由莉娜亲口回响
      const donenessTier = roastProgress >= 0.90 ? 'charred' : (roastProgress >= 0.52 ? 'golden' : 'pale');
      window.__story?.recordPlayerMemory?.('marshmallowDoneness', donenessTier);
      if (roastProgress >= 0.90) {
        const fb = '💨 咔嚓！微微烤焦冒小烟的棉花糖别有一番露营风味！';
        if (window.__story?.isEnabled?.()) window.__story.trigger('campfire_burnt', { fallback: fb });
        else if (typeof onToast === 'function') onToast(fb);
      } else {
        const fb = roastProgress >= 0.52
          ? '✨ 外酥里嫩的焦糖金黄烤棉花糖入口即化，全身都暖了起来！'
          : '🍡 温温软软的半熟烤棉花糖，带着松木清香！';
        if (window.__story?.isEnabled?.()) window.__story.trigger('campfire_roast', { fallback: fb });
        else if (typeof onToast === 'function') onToast(fb);
      }
    }
    syncPanelUI();
  }

  stokeBtn?.addEventListener('click', stokeFire);
  roastBtn?.addEventListener('click', toggleRoast);
  closeBtn?.addEventListener('click', () => setPanelOpen(false));
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Escape' || e.key === 'Escape') && panelOpen) {
      e.preventDefault();
      e.stopPropagation();
      setPanelOpen(false);
    }
  }, true);

  function update(dt, elapsed, { playerPos, indoor = false, ridgeActive = false } = {}) {
    const dtC = Math.min(dt, 0.05);
    fireLevel = Math.max(1.0, fireLevel - dtC * 0.045);

    const flicker = 0.86 + Math.sin(elapsed * 9.5) * 0.12 + Math.cos(elapsed * 16.3) * 0.08;
    flameUniforms.uTime.value = elapsed;
    flameUniforms.uLevel.value = fireLevel;
    flameGroup.scale.set(
      0.92 + fireLevel * 0.16,
      (0.88 + fireLevel * 0.34) * flicker,
      0.92 + fireLevel * 0.16,
    );
    fireLight.intensity = 5.6 * fireLevel * flicker;

    if (indoor) {
      nearCampfire = false;
      if (panelOpen) setPanelOpen(false);
      return;
    }

    nearCampfire = !!(playerPos && !ridgeActive && Math.hypot(playerPos.x - position.x, playerPos.z - position.z) < 3.2);
    if (panelOpen && playerPos && Math.hypot(playerPos.x - position.x, playerPos.z - position.z) > 6.8) {
      setPanelOpen(false);
    }

    if (roasting) {
      roastProgress = Math.min(1.0, roastProgress + dtC * (0.14 * fireLevel));
      skewerPivot.rotation.y = -0.26 + Math.sin(elapsed * 1.7) * 0.06;
      skewerPivot.rotation.z = Math.sin(elapsed * 2.2) * 0.12;
      skewerPivot.rotation.x = 0.12 + Math.sin(elapsed * 1.6) * 0.04;
      if (roastProgress <= 0.72) {
        const k = roastProgress / 0.72;
        marshMat.color.lerpColors(_cWhite, _cGold, k);
        marshMat.roughness = 0.72 - k * 0.24; // 焦糖表皮微脆光泽
        marshMat.emissiveIntensity = k * 0.28;
        skewerPivot.scale.setScalar(1.0 + k * 0.10); // 烘烤受热微微蓬松膨大
      } else {
        const k = (roastProgress - 0.72) / 0.28;
        marshMat.color.lerpColors(_cGold, _cChar, k);
        marshMat.roughness = 0.48 + k * 0.42;
        marshMat.emissiveIntensity = 0.28 * (1.0 - k * 0.65);
        skewerPivot.scale.setScalar(1.10 - k * 0.04);
      }
      if (roastProgress >= 0.86) {
        smokeMat.opacity = Math.min(0.45, (roastProgress - 0.86) * 3.2);
        smokePuffs.forEach((m, i) => {
          m.visible = true;
          const cyc = (elapsed * 0.9 + i * 0.25) % 1.0;
          m.position.set(0.06 + Math.sin(elapsed * 3 + i) * 0.05, 0.56 + cyc * 0.55, -0.10 + Math.cos(elapsed * 2.5 + i) * 0.04);
          m.scale.setScalar(0.6 + cyc * 1.4);
        });
      }
      if (roastProgress >= 0.56 && toastStageNotified < 1) {
        toastStageNotified = 1;
        playCampfireAudio('crackle');
      }
      if (roastProgress >= 0.90 && toastStageNotified < 2) {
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
      hasGlb,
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
