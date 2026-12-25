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

  // 为烤棉花糖生成柔和焦斑/细糖粒微纹贴图，让烘烤变色带有真实焦糖烤痕层次
  const marshTexCanvas = document.createElement('canvas');
  marshTexCanvas.width = 128;
  marshTexCanvas.height = 128;
  const mctx = marshTexCanvas.getContext('2d');
  if (mctx) {
    mctx.fillStyle = '#fff9f0';
    mctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 220; i++) {
      const rx = (i * 53 + 17) % 128;
      const ry = (i * 89 + 31) % 128;
      const rr = 3 + (i % 7) * 1.4;
      const g = mctx.createRadialGradient(rx, ry, 0, rx, ry, rr);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(210,168,120,0.13)' : 'rgba(255,255,255,0.12)');
      g.addColorStop(1, 'rgba(255,250,242,0.0)');
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.arc(rx, ry, rr, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  const marshTex = new THREE.CanvasTexture(marshTexCanvas);
  marshTex.colorSpace = THREE.SRGBColorSpace;
  marshTex.wrapS = THREE.RepeatWrapping;
  marshTex.wrapT = THREE.RepeatWrapping;

  const marshMat = new THREE.MeshStandardMaterial({
    map: marshTex,
    color: 0xfff8ef,
    roughness: 0.74,
    metalness: 0.02,
    emissive: 0x421604,
    emissiveIntensity: 0.0,
  });

  // 3D 烤棉花糖长签容器（Round 58: 精准悬于火焰侧上方黄金暖区，与偏置铸铁吊锅保持安全净空且在视野正中清晰可见！）
  const skewerPivot = new THREE.Group();
  skewerPivot.position.set(0.68, 0.62, -0.58);
  skewerPivot.visible = false;
  root.add(skewerPivot);

  const skewerGlbWrap = new THREE.Group();
  const skewerProcWrap = new THREE.Group();
  skewerPivot.add(skewerGlbWrap, skewerProcWrap);

  let glbMounted = false;
  let emberMats = [];
  function tuneCampfireMaterials(obj) {
    obj.traverse((o) => {
      if (!o.isMesh) return;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        const mn = (m.name || '').toLowerCase();
        if (mn.includes('enamel')) {
          // 纠偏复古红/墨绿搪瓷漆：低金属度油亮釉面（不被通用金属预设染成镀铬镜面）
          m.metalness = 0.14;
          m.roughness = 0.22;
          m.envMapIntensity = 0.85;
          m.needsUpdate = true;
        } else if (mn.includes('wroughtiron')) {
          // 手锻黑铸铁吊锅/三脚架/铁链：深墨沉稳锻铁 + 锐利冷钢/暖火高光
          m.color?.setHex?.(0x181b20);
          m.metalness = 0.86;
          m.roughness = 0.35;
          m.envMapIntensity = 0.96;
          m.needsUpdate = true;
        } else if (mn.includes('brass')) {
          m.metalness = 0.90;
          m.roughness = 0.27;
          m.envMapIntensity = 1.28;
          m.needsUpdate = true;
        } else if (mn.includes('skewersteel')) {
          m.metalness = 0.92;
          m.roughness = 0.25;
          m.envMapIntensity = 1.18;
          m.needsUpdate = true;
        } else if (mn.includes('snowcap')) {
          m.metalness = 0.0;
          m.roughness = 0.88;
          m.envMapIntensity = 0.55;
          m.needsUpdate = true;
        } else if (mn.includes('blanket')) {
          m.metalness = 0.0;
          m.roughness = 0.94;
          m.envMapIntensity = 0.32;
          m.needsUpdate = true;
        } else if (mn.includes('ashground') || mn.includes('charred')) {
          m.metalness = 0.0;
          m.roughness = 0.95;
          m.envMapIntensity = 0.28;
          m.needsUpdate = true;
        }
      }
    });
  }

  function mountCampfireGlbParts(force = false) {
    if ((glbMounted && !force) || !heroAssets?.clonePart) return false;
    const basePart = heroAssets.clonePart('snow_campfire', 'Campfire_Base');
    const emberPart = heroAssets.clonePart('snow_campfire', 'Campfire_EmbersGlow');
    if (!basePart) return false;
    glbMounted = true;
    hasGlb = true;
    glbBaseGroup.clear();
    skewerGlbWrap.clear();
    emberMats = [];
    tuneCampfireMaterials(basePart);
    glbBaseGroup.add(basePart);
    if (emberPart) {
      emberPart.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;
        o.receiveShadow = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (let i = 0; i < mats.length; i++) {
          if (!mats[i]) continue;
          const clonedMat = mats[i].clone();
          clonedMat.emissiveIntensity = 4.8;
          clonedMat.toneMapped = true;
          if (Array.isArray(o.material)) o.material[i] = clonedMat;
          else o.material = clonedMat;
          emberMats.push(clonedMat);
        }
      });
      glbBaseGroup.add(emberPart);
    }

    const skPart = heroAssets.clonePart('snow_campfire', 'Campfire_Skewer');
    const msPart = heroAssets.clonePart('snow_campfire', 'Campfire_Marshmallows');
    if (skPart) {
      tuneCampfireMaterials(skPart);
      skewerGlbWrap.add(skPart);
    }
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

  // ── 2. Round 58: 层次分明的黑体色温 GLSL 有机立体篝火（4 瓣外焰 + 2 瓣炽亮内芯）+ 暖橘摇曳火光 ──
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
        float bend = uv.y * uv.y;
        float sway = sin(uTime * 6.8 + p.y * 5.6 + position.x * 4.5) * 0.068 * bend
                   + sin(uTime * 11.4 + p.y * 9.0) * 0.018 * bend;
        float swayZ = cos(uTime * 5.6 + p.y * 4.9) * 0.056 * bend;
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
        float v = 0.0, a = 0.52;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.05; a *= 0.49; }
        return v;
      }
      void main() {
        vec2 uv = vUv;
        float x = (uv.x - 0.5) * 2.0;
        float y = uv.y;
        float n1 = fbm(vec2(x * 2.6, y * 3.8 - uTime * 3.6));
        float n2 = fbm(vec2(x * 5.2 + 1.7, y * 6.4 - uTime * 5.4));
        float taper = max(0.09, 1.0 - pow(y, 0.85) * 0.82);
        float shape = (1.0 - y * 0.90) * (1.0 - smoothstep(0.14, 0.94, abs(x) / taper));
        float tongue = shape + (n1 - 0.44) * (0.48 + 0.36 * y) + (n2 - 0.50) * 0.16 * y;
        float alpha = smoothstep(0.18, 0.60, tongue) * smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.76, 1.0, y));
        if (alpha < 0.01) discard;
        // 真实松木篝火黑体渐变：外沿深赤橘 -> 中段饱满炽橘 -> 核心亮暖金（告别发白惨淡雾片）
        vec3 deepRed = vec3(0.95, 0.14, 0.01);
        vec3 midOrg  = vec3(1.00, 0.44, 0.05);
        vec3 hotGold = vec3(1.00, 0.84, 0.34);
        float core = smoothstep(0.42, 0.88, tongue) * (1.0 - y * 0.72);
        vec3 col = mix(deepRed, midOrg, smoothstep(0.16, 0.56, tongue));
        col = mix(col, hotGold, core);
        gl_FragColor = vec4(col * (1.28 + 0.28 * uLevel), alpha * 0.84);
      }
    `,
  });
  const flameGroup = new THREE.Group();
  flameGroup.position.set(0.0, 0.11, 0.0);
  const flamePlaneGeo = new THREE.PlaneGeometry(0.56, 0.72, 6, 12);
  flamePlaneGeo.translate(0, 0.36, 0);
  for (let i = 0; i < 4; i++) {
    const fp = new THREE.Mesh(flamePlaneGeo, flameShaderMat);
    fp.rotation.y = (i / 4) * Math.PI + (i % 2) * 0.14;
    const scX = i === 0 ? 1.04 : (0.86 + (i % 2) * 0.10);
    const scY = i === 0 ? 1.06 : (0.88 + ((i + 1) % 2) * 0.12);
    fp.scale.set(scX, scY, 1.0);
    flameGroup.add(fp);
  }
  for (let j = 0; j < 2; j++) {
    const inner = new THREE.Mesh(flamePlaneGeo, flameShaderMat);
    inner.rotation.y = (j * 0.5 + 0.25) * Math.PI;
    inner.scale.set(0.62, 0.72, 0.62);
    flameGroup.add(inner);
  }
  root.add(flameGroup);

  const fireLight = new THREE.PointLight(0xff7e22, 6.8, 17.0, 1.5);
  fireLight.position.set(0, 0.78, 0);
  root.add(fireLight);

  if (volumetricPass && typeof volumetricPass.addOutdoorLightCone === 'function') {
    volumetricPass.addOutdoorLightCone({
      worldPos: new THREE.Vector3(position.x, position.y + 1.15, position.z),
      height: 1.55,
      topRadius: 0.22,
      bottomRadius: 1.25,
      color: 0xff8a2c,
      intensity: 0.24,
      softRadius: 0.82,
    });
  }

  // ── 3. Round 58: 柔和发光圆点上升火星粒子池（彻底告别大块硬菱形八面体！）+ 柔雾烤焦轻烟 ──
  const sparkTexCanvas = document.createElement('canvas');
  sparkTexCanvas.width = 64;
  sparkTexCanvas.height = 64;
  const sctx = sparkTexCanvas.getContext('2d');
  if (sctx) {
    const sg = sctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    sg.addColorStop(0.0, 'rgba(255, 250, 215, 1.0)');
    sg.addColorStop(0.28, 'rgba(255, 175, 58, 0.92)');
    sg.addColorStop(0.62, 'rgba(255, 86, 16, 0.35)');
    sg.addColorStop(1.0, 'rgba(255, 45, 0, 0.0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 64, 64);
  }
  const sparkTex = new THREE.CanvasTexture(sparkTexCanvas);
  sparkTex.colorSpace = THREE.SRGBColorSpace;

  const SPARK_N = 36;
  const spPos = new Float32Array(SPARK_N * 3);
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const spMat = new THREE.PointsMaterial({
    map: sparkTex,
    color: 0xffbe60,
    size: 0.068,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const spPoints = new THREE.Points(spGeo, spMat);
  spPoints.frustumCulled = false;
  root.add(spPoints);
  const sparks = Array.from({ length: SPARK_N }, (_, i) => ({
    x: 0, y: 0.16 + (i % 9) * 0.22, z: 0,
    vx: (Math.random() - 0.5) * 0.24, vy: 0.62 + Math.random() * 0.78, vz: (Math.random() - 0.5) * 0.24,
    life: (i / SPARK_N) * 1.6, maxLife: 1.1 + Math.random() * 1.1,
  }));

  // 棉花糖烤焦时飘出的柔和羽化轻烟 Sprite
  const smokeCanvas = document.createElement('canvas');
  smokeCanvas.width = 64;
  smokeCanvas.height = 64;
  const smctx = smokeCanvas.getContext('2d');
  if (smctx) {
    const g = smctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(210, 214, 222, 0.75)');
    g.addColorStop(0.55, 'rgba(182, 188, 198, 0.30)');
    g.addColorStop(1.0, 'rgba(160, 168, 180, 0.0)');
    smctx.fillStyle = g;
    smctx.fillRect(0, 0, 64, 64);
  }
  const smokeTex = new THREE.CanvasTexture(smokeCanvas);
  const smokeMat = new THREE.SpriteMaterial({
    map: smokeTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const smokePuffs = Array.from({ length: 4 }, (_, i) => {
    const m = new THREE.Sprite(smokeMat);
    m.visible = false;
    m.scale.setScalar(0.16);
    m.position.set(0.28, 0.48 + i * 0.12, 0.12);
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
    fireLight.intensity = 6.2 * fireLevel * flicker;
    if (emberMats.length > 0) {
      const emPulse = (3.8 + fireLevel * 2.4) * (0.88 + Math.sin(elapsed * 4.2) * 0.12 + Math.cos(elapsed * 8.7) * 0.06);
      for (let i = 0; i < emberMats.length; i++) emberMats[i].emissiveIntensity = emPulse;
    }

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
      // 精准对准火焰侧上方炙烤暖区，轻缓旋转烤叉让两颗棉花糖均匀受热，避开铸铁吊锅零穿模
      skewerPivot.rotation.y = -0.54 + Math.sin(elapsed * 1.4) * 0.045;
      skewerPivot.rotation.z = Math.sin(elapsed * 1.9) * 0.16;
      skewerPivot.rotation.x = 0.04 + Math.sin(elapsed * 1.6) * 0.030;
      if (roastProgress <= 0.72) {
        const k = roastProgress / 0.72;
        marshMat.color.lerpColors(_cWhite, _cGold, k);
        marshMat.roughness = 0.74 - k * 0.28; // 焦糖表皮微脆光泽
        marshMat.emissiveIntensity = k * 0.30;
        skewerPivot.scale.setScalar(1.0 + k * 0.09); // 烘烤受热微微蓬松膨大
      } else {
        const k = (roastProgress - 0.72) / 0.28;
        marshMat.color.lerpColors(_cGold, _cChar, k);
        marshMat.roughness = 0.46 + k * 0.44;
        marshMat.emissiveIntensity = 0.30 * (1.0 - k * 0.65);
        skewerPivot.scale.setScalar(1.09 - k * 0.03);
      }
      if (roastProgress >= 0.86) {
        smokeMat.opacity = Math.min(0.48, (roastProgress - 0.86) * 3.4);
        smokePuffs.forEach((m, i) => {
          m.visible = true;
          const cyc = (elapsed * 0.85 + i * 0.25) % 1.0;
          m.position.set(0.28 + Math.sin(elapsed * 2.8 + i) * 0.05, 0.48 + cyc * 0.58, 0.11 + Math.cos(elapsed * 2.4 + i) * 0.04);
          m.scale.setScalar(0.11 + cyc * 0.22);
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

    const posArr = spGeo.attributes.position.array;
    for (let i = 0; i < SPARK_N; i++) {
      const sp = sparks[i];
      sp.life += dtC;
      if (sp.life >= sp.maxLife) {
        sp.life = 0;
        sp.x = (Math.random() - 0.5) * 0.26;
        sp.y = 0.16;
        sp.z = (Math.random() - 0.5) * 0.26;
        sp.vx = (Math.random() - 0.5) * 0.28;
        sp.vy = (0.72 + Math.random() * 0.88) * fireLevel;
        sp.vz = (Math.random() - 0.5) * 0.28;
        sp.maxLife = 1.0 + Math.random() * 1.1;
      }
      sp.x += (sp.vx + Math.sin(elapsed * 4.2 + i * 1.3) * 0.14) * dtC;
      sp.y += sp.vy * dtC;
      sp.z += (sp.vz + Math.cos(elapsed * 3.7 + i * 1.7) * 0.12) * dtC;
      posArr[i * 3] = sp.x;
      posArr[i * 3 + 1] = sp.y;
      posArr[i * 3 + 2] = sp.z;
    }
    spGeo.attributes.position.needsUpdate = true;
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
