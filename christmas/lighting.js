import * as THREE from "../vendor/three.module.min.js";

export function createLighting(scene, anchors, textures, { lowSpec = false } = {}) {
  const group = new THREE.Group();
  group.name = "nordic-lighting";

  const R55_LIGHT = !(typeof window !== "undefined" && /[?&]r55=0(?:&|$)/.test(window.location.search || ""));

  // 适度压低无源环境光但保留暗部可读层次，彻底避免右侧墙面死黑
  const ambient = new THREE.AmbientLight(0x465d75, R55_LIGHT ? 0.22 : 0.15);
  group.add(ambient);

  const hemisphere = new THREE.HemisphereLight(0x7cc4ea, 0x3b2212, R55_LIGHT ? 0.44 : 0.38);
  group.add(hemisphere);

  // 核心投射阴影主光 1（冷光源 7500K）：窗外清冷月蓝/极光天光斜射地板与右侧阅读角（R55 对齐 2.10m 新极光大窗）
  const windowLight = new THREE.DirectionalLight(0x6ecbff, R55_LIGHT ? 3.55 : 3.25);
  windowLight.position.set(R55_LIGHT ? 2.85 : 2.55, R55_LIGHT ? 2.72 : 2.38, R55_LIGHT ? -3.15 : -2.35);
  windowLight.target.position.set(-0.15, 0.28, 0.75);
  windowLight.castShadow = true;
  windowLight.shadow.mapSize.set(lowSpec ? 512 : 1024, lowSpec ? 512 : 1024);
  windowLight.shadow.camera.near = 0.25;
  windowLight.shadow.camera.far = R55_LIGHT ? 10.6 : 8.4;
  windowLight.shadow.camera.left = R55_LIGHT ? -4.2 : -3.2;
  windowLight.shadow.camera.right = R55_LIGHT ? 4.2 : 3.2;
  windowLight.shadow.camera.top = R55_LIGHT ? 3.4 : 2.6;
  windowLight.shadow.camera.bottom = R55_LIGHT ? -2.6 : -2.2;
  windowLight.shadow.bias = -0.00035;
  windowLight.shadow.normalBias = 0.018;
  windowLight.shadow.radius = 3.8;
  windowLight.shadow.autoUpdate = false;
  windowLight.shadow.needsUpdate = true;
  group.add(windowLight, windowLight.target);

  // 窗洞冷月蓝天光局部溢射补光（R55 收束半径 5.8m，优雅停留在北极光窗周遭不染蓝西墙书柜）
  const windowBounce = new THREE.PointLight(0x5ebcf2, R55_LIGHT ? 11.5 : 13.5, R55_LIGHT ? 5.8 : 6.2, 1.95);
  windowBounce.position.set(R55_LIGHT ? 1.97 : 1.65, R55_LIGHT ? 1.64 : 1.56, R55_LIGHT ? -2.28 : -1.55);
  group.add(windowBounce);

  // 核心投射阴影主光 2（暖光源 2200K）：壁炉主火光（R55 扩展覆盖 45.2㎡ 大厅）
  const baseFire = R55_LIGHT ? 92 : 76;
  const baseFireFill = R55_LIGHT ? 20.0 : 15.0;
  const fireSpotBase = anchors.fire.clone().add(new THREE.Vector3(0.0, 0.44, 0.16));
  const fireSpot = new THREE.SpotLight(0xff7422, baseFire, R55_LIGHT ? 12.2 : 9.2, 1.32, 0.78, 2.0);
  fireSpot.position.copy(fireSpotBase);
  fireSpot.target.position.set(0.05, 0.36, 0.65);
  fireSpot.castShadow = true;
  fireSpot.shadow.mapSize.set(lowSpec ? 1024 : 1536, lowSpec ? 1024 : 1536);
  fireSpot.shadow.camera.near = 0.2;
  fireSpot.shadow.camera.far = R55_LIGHT ? 10.5 : 7.8;
  fireSpot.shadow.bias = -0.00025;
  fireSpot.shadow.normalBias = 0.015;
  fireSpot.shadow.radius = 4.6;
  fireSpot.shadow.autoUpdate = false;
  fireSpot.shadow.needsUpdate = true;
  group.add(fireSpot, fireSpot.target);

  const fireFillBase = anchors.fire.clone();
  const fireFill = new THREE.PointLight(0xff6a1c, baseFireFill, R55_LIGHT ? 7.8 : 5.8, 2.0);
  fireFill.position.copy(fireFillBase);
  group.add(fireFill);

  // 顶部锻铁吊灯受控暖光（R55 挑高至 3.06m 柔和照亮 45.2㎡ 粗木大桁架与西墙大书柜）
  const chandelierLight = new THREE.PointLight(0xffbe6c, R55_LIGHT ? 26.0 : 16.5, R55_LIGHT ? 11.2 : 7.6, 1.85);
  chandelierLight.position.copy(anchors.chandelier);
  group.add(chandelierLight);

  // Round 45: 室内空气微尘全面 GPU Vertex Shader 化（预分配 220 粒：普通档按 drawRange 绘 130 粒，电影级释放全部 220 粒，每帧 0 CPU 上传！）
  const dustCount = 220;
  const dPos = new Float32Array(dustCount * 3);
  const dCol = new Float32Array(dustCount * 3);
  const dSeed = new Float32Array(dustCount);
  let drng = 7711;
  const rnd = () => ((drng = (drng * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < dustCount; i++) {
    // 76% 紧密聚焦在六格窗斜射冷月光束包络内，24% 点缀于壁炉暖光前，形成清晰丁达尔微尘层次
    const inMoon = i < dustCount * 0.76;
    let x, y, z;
    if (inMoon) {
      const tShaft = 0.06 + rnd() * 0.86;
      const spreadX = (rnd() - 0.5) * (1.20 + tShaft * 0.40);
      const spreadY = (rnd() - 0.5) * (0.98 + tShaft * 0.30);
      x = 1.70 - 0.46 * (tShaft * 3.55) + spreadX * 0.68;
      y = Math.max(0.24, 1.58 - 0.37 * (tShaft * 3.55) + spreadY * 0.52);
      z = -2.14 + 0.805 * (tShaft * 3.55) + spreadX * 0.34;
    } else {
      x = -1.65 + rnd() * 1.55;
      y = 0.42 + rnd() * 1.52;
      z = -1.78 + rnd() * 1.72;
    }
    dPos[i * 3] = x;
    dPos[i * 3 + 1] = y;
    dPos[i * 3 + 2] = z;
    if (inMoon) {
      dCol[i * 3] = 0.56; dCol[i * 3 + 1] = 0.88; dCol[i * 3 + 2] = 1.0;
    } else {
      dCol[i * 3] = 0.86; dCol[i * 3 + 1] = 0.60; dCol[i * 3 + 2] = 0.34;
    }
    dSeed[i] = rnd();
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute("color", new THREE.BufferAttribute(dCol, 3));
  dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(dSeed, 1));
  dustGeo.setDrawRange(0, 130);
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.30 },
      uSize: { value: 28.0 },
      uMap: { value: textures?.glow || null },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uSize;
      void main() {
        float s = aSeed;
        vec3 p = position;
        p.x += sin(uTime * (0.22 + s * 0.14) + s * 23.0) * 0.18;
        p.y += cos(uTime * (0.19 + s * 0.12) + s * 17.0) * 0.14 + sin(uTime * 0.42 + s * 9.0) * 0.04;
        p.z += sin(uTime * (0.25 + s * 0.11) + s * 31.0) * 0.15;
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float distZ = max(-mvPos.z, 0.25);
        gl_PointSize = clamp(uSize / distZ, 1.4, 8.2);
        vColor = color;
        float nearFade = smoothstep(0.38, 1.22, distZ);
        vTwinkle = (0.76 + 0.24 * sin(uTime * (1.2 + s * 1.4) + s * 41.0)) * nearFade;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uOpacity;
      uniform sampler2D uMap;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * uOpacity * vTwinkle;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor * tex.rgb, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.userData.noBatch = true;
  group.add(dust);

  // ── Round 43: 六格窗棂冷月/极光地板投影 Gobo + 3 层极柔和体积月光光束（随窗帘与四时段动态同步！） ──
  const goboCanvas = document.createElement("canvas");
  goboCanvas.width = 256; goboCanvas.height = 256;
  const gCtx = goboCanvas.getContext("2d");
  gCtx.clearRect(0, 0, 256, 256);
  // 整体柔和矩形外羽化遮罩（防止投影边缘出现硬切直线）
  gCtx.fillStyle = "rgba(255, 255, 255, 0.92)";
  const padX = 28, padY = 26, paneW = 92, paneH = 62, barX = 14, barY = 12;
  const drawSoftPane = (px, py, pw, ph) => {
    const gr = gCtx.createRadialGradient(px + pw * 0.5, py + ph * 0.5, Math.min(pw, ph) * 0.1, px + pw * 0.5, py + ph * 0.5, Math.max(pw, ph) * 0.68);
    gr.addColorStop(0.0, "rgba(255, 255, 255, 0.92)");
    gr.addColorStop(0.76, "rgba(235, 248, 255, 0.72)");
    gr.addColorStop(1.0, "rgba(210, 238, 255, 0.0)");
    gCtx.fillStyle = gr;
    gCtx.fillRect(px, py, pw, ph);
  };
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      drawSoftPane(padX + col * (paneW + barX), padY + row * (paneH + barY), paneW, paneH);
    }
  }
  const goboTex = new THREE.CanvasTexture(goboCanvas);
  const goboMat = new THREE.MeshBasicMaterial({
    map: goboTex,
    color: 0x72c6ff,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const windowGoboFloor = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 2.05), goboMat);
  windowGoboFloor.name = "window-moon-gobo-floor";
  windowGoboFloor.rotation.x = -Math.PI / 2;
  windowGoboFloor.rotation.z = -0.34;
  windowGoboFloor.position.set(1.02, 0.010, -0.38);
  windowGoboFloor.renderOrder = 2;
  windowGoboFloor.userData.noBatch = true;
  windowGoboFloor.userData.noLightmap = true;
  group.add(windowGoboFloor);

  // 3 层倾斜柔和体积冷月光束（Fresnel 羽化 + 窗棂条纹，零硬边不遮挡视线）
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x7acbff) },
      uOpacity: { value: 0.075 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vFresnel;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vec3 vDir = normalize(-mvPos.xyz);
        vec3 nDir = normalize(normalMatrix * normal);
        vFresnel = pow(abs(dot(vDir, nDir)), 1.35);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying float vFresnel;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      void main() {
        // 沿光线传播方向渐隐（从窗洞 vUv.y=1 向地面 vUv.y=0 平滑衰减）
        float along = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
        float edge = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
        // 柔和双窗棂条纹暗影
        float mullion = 1.0 - 0.34 * exp(-pow((vUv.x - 0.50) / 0.042, 2.0));
        float drift = 0.90 + 0.10 * sin(vUv.x * 11.0 + vUv.y * 4.0 + uTime * 0.35);
        float a = along * edge * mullion * drift * vFresnel * uOpacity;
        if (a < 0.002) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const moonShaftGroup = new THREE.Group();
  moonShaftGroup.name = "window-moon-shafts";
  moonShaftGroup.userData.noBatch = true;
  moonShaftGroup.userData.noLightmap = true;
  const shaftSrc = new THREE.Vector3(1.70, 1.62, -2.02);
  const shaftDst = new THREE.Vector3(0.95, 0.18, -0.25);
  const shaftMid = shaftSrc.clone().lerp(shaftDst, 0.5);
  const shaftLen = shaftSrc.distanceTo(shaftDst);
  const shaftDir = shaftDst.clone().sub(shaftSrc).normalize();
  const shaftQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), shaftDir);
  for (let s = 0; s < 3; s++) {
    const planeW = 1.38 - s * 0.12;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(planeW, shaftLen), shaftMat);
    m.position.copy(shaftMid);
    m.position.x += (s - 1) * 0.06;
    m.position.y += (s - 1) * 0.05;
    m.quaternion.copy(shaftQuat);
    m.rotateY((s - 1) * 0.22);
    m.renderOrder = 3;
    m.userData.noBatch = true;
    moonShaftGroup.add(m);
  }
  group.add(moonShaftGroup);

  scene.add(group);

  let soundBoost = 0;
  let targetSoundBoost = 0;
  let warmBoost = 0;
  let daylight = 0;
  let fireLevel = 2; // 1 微火 / 2 常燃 / 3 旺火
  let fireLevelSmooth = 1.0;
  let fireFlare = 0;
  let chandelierOn = true;
  let chandelierSmooth = 1.0;
  let lampOn = true;
  let lampSmooth = 1.0;
  let treeLightsOn = true;
  let treeSmooth = 1.0;
  let curtainsOpen = true;
  let curtainSmooth = 1.0;
  let dustDensityScale = 1.0;
  let windowMeltBoost = 0.0;
  let lightmapRuntime = null;
  let qualityTier = lowSpec ? "performance" : "high";
  let isCinematic = false;
  let indoorShadowFrame = 0;
  let lastWinShadowCurtain = -1;
  let winShadowWarmup = 4;
  let phaseFromKey = "night";
  let phaseToKey = "night";
  let phaseBlendVal = 1.0;
  const nightWinCol = new THREE.Color(0x6bbbe0);
  const dayWinCol = new THREE.Color(0xd2ecff);
  const PHASE_GI_WIN_TINTS = {
    night: new THREE.Color(0x4ea4ff),
    dawn: new THREE.Color(0xffad82),
    noon: new THREE.Color(0xe6f2ff),
    dusk: new THREE.Color(0xff8447),
  };
  const liveWinGiTint = new THREE.Color(0x4ea4ff);

  return {
    group,
    fireSpot,
    fireFill,
    setLightmapRuntime(rt) {
      lightmapRuntime = rt || null;
    },
    setPhaseBlend(fromKey, toKey, blend = 1.0) {
      if (PHASE_GI_WIN_TINTS[fromKey]) phaseFromKey = fromKey;
      if (PHASE_GI_WIN_TINTS[toKey]) phaseToKey = toKey;
      phaseBlendVal = Math.max(0, Math.min(1, Number(blend) || 0));
    },
    setQualityTier(tier) {
      qualityTier = tier || "high";
      isCinematic = qualityTier === "cinematic";
      fireSpot.shadow.radius = isCinematic ? 5.6 : 4.6;
      windowLight.shadow.needsUpdate = true;
      fireSpot.shadow.needsUpdate = true;
      winShadowWarmup = Math.max(winShadowWarmup, 2);
      const baseCount = isCinematic ? dustCount : 130;
      const count = Math.min(dustCount, Math.max(24, Math.floor(baseCount * Math.min(1.0, dustDensityScale))));
      dustGeo.setDrawRange(0, count);
    },
    setDustScale(scale) {
      dustDensityScale = Math.max(0.35, Math.min(1.75, scale || 1.0));
      const baseCount = isCinematic ? dustCount : 130;
      const count = Math.min(dustCount, Math.max(24, Math.floor(baseCount * Math.min(1.0, dustDensityScale))));
      dustGeo.setDrawRange(0, count);
    },
    setWindowMeltBoost(melt) {
      windowMeltBoost = Math.max(0, Math.min(1, melt || 0));
    },
    setFireSound(active) {
      targetSoundBoost = active ? 0.16 : 0;
    },
    setFireLevel(level) {
      fireLevel = Math.max(1, Math.min(3, Math.round(level)));
    },
    setFireFlare() {
      fireFlare = 0.55;
    },
    setChandelierOn(on) {
      chandelierOn = !!on;
    },
    setLampOn(on) {
      lampOn = !!on;
    },
    setTreeLightsOn(on) {
      treeLightsOn = !!on;
    },
    setCurtainsOpen(open) {
      curtainsOpen = !!open;
    },
    setWarmBoost(v) {
      warmBoost = v;
    },
    setDaylight(v) {
      daylight = Math.max(0, Math.min(1, v));
    },
    update(dt, elapsed) {
      soundBoost += (targetSoundBoost - soundBoost) * Math.min(1, dt * 3.0);
      if (fireFlare > 0) fireFlare = Math.max(0, fireFlare - dt * 0.65);

      const targetFireMul = fireLevel === 3 ? 1.52 : fireLevel === 1 ? 0.42 : 1.0;
      fireLevelSmooth += (targetFireMul - fireLevelSmooth) * Math.min(1, dt * 3.0);
      chandelierSmooth += ((chandelierOn ? 1 : 0) - chandelierSmooth) * Math.min(1, dt * 7.0);
      lampSmooth += ((lampOn ? 1 : 0) - lampSmooth) * Math.min(1, dt * 7.0);
      treeSmooth += ((treeLightsOn ? 1 : 0) - treeSmooth) * Math.min(1, dt * 7.0);
      curtainSmooth += ((curtainsOpen ? 1 : 0.22) - curtainSmooth) * Math.min(1, dt * 4.2);

      // 多层低频噪声驱动壁炉主光呼吸 + 微小三维位置抖动（真实火光投影跳动）
      const slow = Math.sin(elapsed * 2.7) * 0.095 + Math.cos(elapsed * 1.45 + 0.8) * 0.055;
      const fast = Math.sin(elapsed * 11.4 + 1.5) * 0.038;
      const flutter = Math.sin(elapsed * 19.6 + Math.sin(elapsed * 4.2) * 2.1) * 0.022;
      const fireMul = fireLevelSmooth + fireFlare;
      const jitterAmp = 0.65 + fireLevelSmooth * 0.42;
      const jx = (Math.sin(elapsed * 4.1) * 0.022 + Math.sin(elapsed * 9.7 + 1.2) * 0.010) * jitterAmp;
      const jy = (Math.cos(elapsed * 5.3 + 0.5) * 0.018 + Math.sin(elapsed * 12.1) * 0.007) * jitterAmp;
      const jz = (Math.sin(elapsed * 3.6 + 2.1) * 0.016 + Math.cos(elapsed * 8.4) * 0.006) * jitterAmp;
      fireSpot.position.set(fireSpotBase.x + jx, fireSpotBase.y + jy, fireSpotBase.z + jz);
      fireFill.position.set(fireFillBase.x + jx * 0.75, fireFillBase.y + jy * 0.75, fireFillBase.z + jz * 0.75);

      const lmActive = !!(lightmapRuntime && lightmapRuntime.isActive());

      fireSpot.intensity = baseFire * fireMul * (1 + slow + fast + flutter) * (1 + soundBoost) * (1 + warmBoost * 0.28);
      // 启用 Cycles Lightmap 后适度下调冗余假间接补光，避免画面发灰过曝，呈现虚幻 5 级冷暖层次
      fireFill.intensity = baseFireFill * (lmActive ? 0.46 : 1.0) * fireMul * (0.92 + slow * 0.65 + fast * 0.5) * (1 + soundBoost * 0.8);
      // 旺火色温略偏亮金，微火偏深赤橙；电影级引入真实火势黑体色温微漂移（瞬峰偏金 2600K，低谷沉赤橙 1950K）
      const hueShift = fireLevel === 3 ? 0.009 : fireLevel === 1 ? -0.008 : 0.0;
      const flameDyn = slow + fast + flutter;
      const cinTempDrift = isCinematic ? flameDyn * 0.048 : 0.0;
      const cinLightBoost = isCinematic ? flameDyn * 0.035 : 0.0;
      fireSpot.color.setHSL(0.068 + hueShift + cinTempDrift + Math.sin(elapsed * 3.2) * 0.004, 0.90, Math.min(0.62, Math.max(0.48, 0.55 + cinLightBoost)));

      // 吊灯主补光略带台灯与树灯的微弱环境权重（R55 挑高大厅适度提升暖金漫射，温润照亮 2.2m 西墙大书柜与大桁架）
      const auxWarm = 0.14 * lampSmooth + 0.10 * treeSmooth;
      const chanBase = R55_LIGHT ? 14.5 : 10.8;
      chandelierLight.intensity = (chanBase * chandelierSmooth + 4.8 * auxWarm + warmBoost * 5.0 + Math.sin(elapsed * 1.4) * 0.35) * (lmActive ? 0.86 : 1.0);

      // 窗口冷光（7500K 清冷月蓝/极光）随室外四时段与窗帘开合实时联动
      const cFrom = PHASE_GI_WIN_TINTS[phaseFromKey] || PHASE_GI_WIN_TINTS.night;
      const cTo = PHASE_GI_WIN_TINTS[phaseToKey] || PHASE_GI_WIN_TINTS.night;
      liveWinGiTint.copy(cFrom).lerp(cTo, phaseBlendVal);
      windowLight.color.copy(nightWinCol).lerp(dayWinCol, daylight).lerp(liveWinGiTint, 0.28);
      windowLight.intensity = ((R55_LIGHT ? 2.85 : 3.25) + daylight * 1.65) * curtainSmooth * (isCinematic ? 1.14 : 1.0);
      windowBounce.color.copy(nightWinCol).lerp(dayWinCol, daylight * 0.7).lerp(liveWinGiTint, 0.32);
      windowBounce.intensity = ((R55_LIGHT ? 8.2 : 11.8) + daylight * 4.2 + Math.sin(elapsed * 0.7) * 0.45) * curtainSmooth * (lmActive ? 0.38 : 1.0) * (isCinematic ? 1.16 : 1.0);
      const lightFrac = 0.38 + 0.26 * chandelierSmooth + 0.12 * lampSmooth + 0.08 * treeSmooth + 0.12 * curtainSmooth;
      ambient.intensity = lmActive ? 0.026 : 0.105;
      hemisphere.intensity = (lmActive ? (0.075 + daylight * 0.06) : (0.28 + daylight * 0.20)) * lightFrac;

      if (lightmapRuntime) {
        lightmapRuntime.updateDynamicGI({
          fireWeight: fireMul * (R55_LIGHT ? 1.14 : 0.98) * (1.0 + slow * 0.72 + fast * 0.35) * (1 + soundBoost * 0.45) * (1 + warmBoost * 0.22),
          winWeight: ((R55_LIGHT ? 0.58 : 0.92) + daylight * 0.48 + windowMeltBoost * 0.22) * curtainSmooth,
          winTint: liveWinGiTint,
          chandelierWeight: chandelierSmooth * (R55_LIGHT ? 0.86 : 0.62) + lampSmooth * 0.16 + treeSmooth * 0.10,
          aoStrength: 0.90,
        });
      }

      // 六格窗棂冷月地板投影 Gobo 与极克制体积月光束随窗帘开合、擦霜进度与室外时段平滑联动（绝不发灰雾遮视线）
      const moonBeamFactor = Math.max(0, (curtainSmooth - 0.18) / 0.82) * (0.78 + windowMeltBoost * 0.30 + daylight * 0.20) * (isCinematic ? 1.18 : 1.0);
      goboMat.color.copy(nightWinCol).lerp(dayWinCol, daylight * 0.72).lerp(liveWinGiTint, 0.36);
      goboMat.opacity = 0.16 * moonBeamFactor;
      windowGoboFloor.visible = goboMat.opacity > 0.006;
      shaftMat.uniforms.uColor.value.copy(goboMat.color);
      shaftMat.uniforms.uOpacity.value = (lowSpec ? 0.018 : (isCinematic ? 0.034 : 0.028)) * moonBeamFactor;
      shaftMat.uniforms.uTime.value = elapsed;
      moonShaftGroup.visible = shaftMat.uniforms.uOpacity.value > 0.003;

      // 空气浮尘全 GPU 顶点着色器驱动（0 CPU 缓冲上传，细密自然浮尘尺寸，绝不糊脸成雪花）
      dustMat.uniforms.uTime.value = elapsed;
      dustMat.uniforms.uOpacity.value = (0.18 + windowMeltBoost * 0.36) * Math.min(1.35, dustDensityScale) * (0.45 + 0.55 * curtainSmooth);
      dustMat.uniforms.uSize.value = (7.2 + windowMeltBoost * 4.2) * (isCinematic ? 1.08 : 1.0);

      // Round 46 P3 + Round 54: 室内静止窗光按需重绘；壁炉火光仅做 ±2cm 微晃，每 4 帧刷新一次阴影（加旺火立即刷），电影级直省 75% 室内阴影 Pass
      indoorShadowFrame = (indoorShadowFrame + 1) | 0;
      if (winShadowWarmup > 0 || Math.abs(curtainSmooth - lastWinShadowCurtain) > 0.015) {
        windowLight.shadow.needsUpdate = true;
        lastWinShadowCurtain = curtainSmooth;
        if (winShadowWarmup > 0) winShadowWarmup--;
      }
      if ((indoorShadowFrame & 3) === 0 || fireFlare > 0.08) {
        fireSpot.shadow.needsUpdate = true;
      }
    },
  };
}
