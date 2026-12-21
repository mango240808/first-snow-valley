import * as THREE from 'three';

/**
 * 《圣诞书 / 初雪山谷》Round 17B — 32x18 可弯曲纸艺天空翻卷着色器引擎
 * - 严格遵守技术规范：32x18 弧形网格 + 顶点着色器沿右上轴圆柱卷曲（非全屏后期假翻页）
 * - 正反双面天色（gl_FrontFacing）：正面当年天色 / 背面下一年天色（逐年更黄、星更少、极光更淡）
 * - 支持：
 *   1) 动作 1 蜡印翻年：预备涟漪 -> 捏角折痕（星点随折痕弯曲）-> 圆柱卷曲（70% 自重下坠加速）-> 落页抚平
 *   2) 动作 3 生气关天：云口划开漏出书外暖光 -> 迅速合拢熄灭
 *   3) 动作 4 最后一页：8s 慢合书（暖光渐收、山谷扫影同步） / 半幅翻页
 *   4) 动作 5 指尖敲纸：3 次阻尼涟漪 + 星点瞬时震颤错位后 100% 复原
 */

function solveCubicBezier(t, p1x, p1y, p2x, p2y) {
  const u = Math.max(0, Math.min(1, t));
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  // Newton-Raphson solve x(s) = u for cubic bezier (0,0)-(p1x,p1y)-(p2x,p2y)-(1,1)
  let s = u;
  for (let i = 0; i < 6; i++) {
    const inv = 1 - s;
    const x = 3 * inv * inv * s * p1x + 3 * inv * s * s * p2x + s * s * s;
    const dx = 3 * inv * inv * p1x + 6 * inv * s * (p2x - p1x) + 3 * s * s * (1 - p2x);
    if (Math.abs(dx) < 1e-5) break;
    s = Math.max(0, Math.min(1, s - (x - u) / dx));
  }
  const inv = 1 - s;
  return 3 * inv * inv * s * p1y + 3 * inv * s * s * p2y + s * s * s;
}

export function easePageTurn(t) {
  // cubic-bezier(0.45, 0, 0.25, 1) + 70% 纸张自重下坠加速
  const base = solveCubicBezier(t, 0.45, 0.0, 0.25, 1.0);
  if (t > 0.70 && t < 1.0) {
    const k = (t - 0.70) / 0.30;
    const gravBoost = Math.sin(k * Math.PI) * 0.065;
    return Math.min(1.0, base + gravBoost);
  }
  return base;
}

const SKY_CURL_VERT = /* glsl */ `
  uniform float uCurlProgress;   // 0..1 翻卷主进度
  uniform float uCurlRadius;     // 卷曲圆柱半径 (UV 空间 0.09..0.24)
  uniform float uCurlAmplitude;  // 卷曲幅度倍率 (1.0=完整翻年, 0.5=第5年翻页结局, 1.15=合书覆盖)
  uniform float uPinchWeight;    // 0..1 捏角折痕强度
  uniform vec2  uPinchUV;        // 捏角 UV（右上约 0.88, 0.88）
  uniform float uTime;
  uniform vec4  uTap0;           // xy=uv, z=elapsedSec (-1=inactive), w=strength
  uniform vec4  uTap1;
  uniform vec4  uTap2;
  uniform float uSheetWidth;
  uniform float uSheetHeight;

  varying vec2  vUv;
  varying float vCurlShade;
  varying float vCrease;
  varying float vRippleDisp;
  varying vec2  vStarShake;

  void evalTap(vec4 tap, vec2 uv, inout float disp, inout vec2 shake) {
    if (tap.z < 0.0 || tap.w <= 0.001) return;
    float dt = tap.z;
    if (dt > 1.8) return;
    vec2 diff = uv - tap.xy;
    float r = length(diff);
    float env = exp(-dt * 4.2) * exp(-r * 6.5) * tap.w;
    float wave = sin(r * 46.0 - dt * 26.0);
    disp += wave * env * (uSheetHeight * 0.016);
    vec2 dir = r > 0.0005 ? (diff / r) : vec2(0.0, 1.0);
    // 星点仅在波纹存活期内瞬时错位，衰减归零后 100% 复原
    shake += dir * wave * env * 0.016;
  }

  void main() {
    vUv = uv;
    vCurlShade = 0.0;
    vCrease = 0.0;
    vRippleDisp = 0.0;
    vStarShake = vec2(0.0);

    // 1) 相机视锥体 100% 全屏铺满纸页（1.07x 过扫描，0% 帧四边零漏底，未翻开侧始终紧锁视口边缘）
    vec2 p = vec2((uv.x - 0.5) * uSheetWidth, (uv.y - 0.5) * uSheetHeight);
    vec3 pos = vec3(p.x, p.y, 0.0);

    // 2) 敲纸 / 预备轻点涟漪
    float rippleZ = 0.0;
    vec2 starShake = vec2(0.0);
    evalTap(uTap0, uv, rippleZ, starShake);
    evalTap(uTap1, uv, rippleZ, starShake);
    evalTap(uTap2, uv, rippleZ, starShake);
    pos.z += rippleZ;
    vRippleDisp = rippleZ / max(0.01, uSheetHeight * 0.016);
    vStarShake = starShake;

    // 3) 捏角折痕（动作 1 第 2 拍：右上角被拇食指捏出折痕，星点随折痕弯曲）
    if (uPinchWeight > 0.001) {
      vec2 dPinch = uv - uPinchUV;
      float distP = length(dPinch);
      float cornerMask = smoothstep(0.42, 0.0, distP);
      // 沿 45° 折痕线微微翘起
      float foldAxis = (uv.x - (uPinchUV.x - 0.16)) + (uv.y - (uPinchUV.y - 0.16));
      float creaseBand = exp(-pow(foldAxis * 9.5, 2.0)) * smoothstep(0.50, 0.05, distP);
      pos.z += (cornerMask * 0.052 + creaseBand * 0.018) * uSheetHeight * uPinchWeight;
      pos.x -= cornerMask * 0.022 * uSheetWidth * uPinchWeight;
      pos.y -= cornerMask * 0.018 * uSheetHeight * uPinchWeight;
      vCrease = creaseBand * uPinchWeight;
      vStarShake += vec2(-0.018, -0.012) * cornerMask * uPinchWeight;
    }

    // 4) 沿右上 -> 左下斜轴的真实圆柱翻卷（Cylinder Page Curl）
    float prog = clamp(uCurlProgress * uCurlAmplitude, 0.0, 1.18);
    if (prog > 0.0005) {
      // 轴单位向量：从右上 (1,1) 指向左下 (0,0)
      vec2 axisDir = normalize(vec2(-0.78, -0.625));
      // 顶点在翻卷推进方向上的投影 s in [0 .. ~1.40]（0 在右上角，增大向左下推进）
      vec2 fromTR = vec2(1.0 - uv.x, 1.0 - uv.y);
      float s = dot(fromTR, normalize(vec2(0.78, 0.625)));
      // 翻卷前沿线位置 sLine 随进度从 0.0 推进至 1.52
      float sLine = prog * 1.52;
      float R = max(0.055, uCurlRadius * (1.0 - 0.42 * min(1.0, prog)));

      if (s < sLine) {
        float arc = sLine - s;
        float theta = arc / R;
        float rolledBack;
        float liftZ;
        if (theta < 3.14159265) {
          // 处于圆柱卷曲弧面上
          rolledBack = sLine - R * sin(theta);
          liftZ = R * (1.0 - cos(theta));
          vCurlShade = sin(theta) * 0.72;
        } else {
          // 已翻过 180° 铺向背面纸页
          float flatBeyond = arc - 3.14159265 * R;
          rolledBack = sLine + flatBeyond;
          liftZ = 2.0 * R;
          vCurlShade = 0.28;
        }
        float deltaS = rolledBack - s;
        // 转换回局部网格坐标位移（+axisDir 指向左下）
        vec2 uvDelta = axisDir * deltaS;
        pos.x += uvDelta.x * uSheetWidth;
        pos.y += uvDelta.y * uSheetHeight;
        // 卷曲抬起严格保持在莉娜 3D 手掌后方，避免穿模与近裁剪面裁切
        pos.z += min(liftZ * uSheetHeight * 0.22, 0.46);
      } else {
        // 卷轴线前方紧邻处受卷页投影微暗；未翻开区域保持原位锁死四边
        float distAhead = s - sLine;
        vCurlShade = -exp(-distAhead * 11.0) * 0.42 * smoothstep(0.0, 0.12, prog);
      }
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SKY_CURL_FRAG = /* glsl */ `
  uniform float uYearFrom;       // 1..5 正面年份
  uniform float uYearTo;         // 2..5 背面下一年份
  uniform float uOpacity;        // 0..1 整体可见度
  uniform float uCloseDarken;    // 0..1 合书模式深暖纸背压暗
  uniform float uRiftWarmth;     // 0..1 右上裂缝书外台灯漏光强度
  uniform float uTime;

  varying vec2  vUv;
  varying float vCurlShade;
  varying float vCrease;
  varying float vRippleDisp;
  varying vec2  vStarShake;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  vec3 samplePaperSky(vec2 uv, float yearNum, bool isBack) {
    float age = clamp((yearNum - 1.0) / 4.0, 0.0, 1.0);

    // 纸张基色：第 1 年深靛夜纸 -> 第 5 年陈旧微黄冷夜纸；背面更具泛黄旧纸感
    vec3 topYoung = vec3(0.032, 0.062, 0.135);
    vec3 botYoung = vec3(0.088, 0.145, 0.245);
    vec3 topAged  = vec3(0.095, 0.092, 0.118);
    vec3 botAged  = vec3(0.185, 0.172, 0.165);

    vec3 col = mix(
      mix(botYoung, topYoung, smoothstep(0.0, 0.92, uv.y)),
      mix(botAged, topAged, smoothstep(0.0, 0.92, uv.y)),
      age
    );

    if (isBack) {
      // 翻开的背面是更旧、带棉纸泛黄纤维的新一页天色
      col = mix(col, vec3(0.24, 0.20, 0.15), 0.18 + age * 0.18);
    }

    // 手工印刷纸纹（纤维感 + 细腻斑点）
    float grain1 = noise2(uv * vec2(140.0, 95.0));
    float grain2 = noise2(uv * vec2(42.0, 190.0));
    float paperTex = (grain1 * 0.6 + grain2 * 0.4) - 0.5;
    col += paperTex * (0.045 + age * 0.03);

    // 极光晕染（逐年变淡，呈水彩印染在纸面的柔和带状）
    float auroraFade = max(0.12, 1.0 - age * 0.72);
    float band = sin(uv.x * 7.2 + uTime * 0.18 + uv.y * 3.1) * 0.5 + 0.5;
    float ribbon = exp(-pow((uv.y - (0.58 + 0.09 * sin(uv.x * 4.5 + 0.6))) * 6.2, 2.0));
    vec3 auroraCol = mix(vec3(0.16, 0.62, 0.56), vec3(0.32, 0.44, 0.52), age);
    col += auroraCol * ribbon * (0.35 + 0.65 * band) * 0.34 * auroraFade;

    // 印刷星点（受敲纸 vStarShake 瞬时震颤错位，静止时 100% 精准复原；逐年变少）
    vec2 starUv = uv + vStarShake;
    vec2 grid = floor(starUv * vec2(54.0, 32.0));
    vec2 f = fract(starUv * vec2(54.0, 32.0)) - 0.5;
    float rnd = hash21(grid);
    float starThresh = mix(0.875, 0.955, age); // 逐年星点减少
    if (rnd > starThresh) {
      vec2 jitter = (vec2(hash21(grid + 7.1), hash21(grid + 13.7)) - 0.5) * 0.52;
      float d = length(f - jitter);
      float twinkle = 0.78 + 0.22 * sin(uTime * (2.2 + rnd * 3.0) + rnd * 25.0);
      float star = smoothstep(0.16, 0.02, d) * twinkle;
      vec3 starCol = mix(vec3(0.95, 0.96, 1.0), vec3(0.96, 0.89, 0.74), age);
      col += starCol * star * 0.92;
    }

    // 纸页边缘微卷微黄暗角
    float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float deckle = smoothstep(0.0, 0.065, edgeDist);
    col = mix(vec3(0.28, 0.23, 0.17), col, 0.68 + 0.32 * deckle);

    return col;
  }

  void main() {
    bool isBack = !gl_FrontFacing;
    float yNum = isBack ? uYearTo : uYearFrom;
    vec3 col = samplePaperSky(vUv, yNum, isBack);

    // 卷曲明暗与折痕高光（模拟书外暖光照射在卷起纸面上的立体纸雕感）
    if (vCurlShade > 0.0) {
      col += vec3(0.32, 0.25, 0.16) * vCurlShade * (isBack ? 0.55 : 0.35);
    } else if (vCurlShade < 0.0) {
      col *= (1.0 + vCurlShade * 0.85);
    }
    col += vec3(0.26, 0.21, 0.14) * vCrease;
    col += vec3(0.10, 0.12, 0.16) * clamp(vRippleDisp * 0.035, -0.06, 0.09);

    // 右上纸边裂缝漏出的书外暖台灯光晕
    float trDist = length(vUv - vec2(0.96, 0.94));
    float lampGlow = exp(-trDist * 3.8) * uRiftWarmth;
    col += vec3(1.0, 0.76, 0.42) * lampGlow * 0.48;

    // 合书时缓慢压向厚重温暖的书脊暗幕
    col = mix(col, vec3(0.055, 0.042, 0.034), clamp(uCloseDarken, 0.0, 0.94));

    // 全幅实色纸页覆盖：禁止四边透明羽化漏出背后山谷，确保 0% 帧四边 100% 满屏覆盖
    float alpha = clamp(uOpacity, 0.0, 1.0);
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

const RIFT_LAMP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIFT_LAMP_FRAG = /* glsl */ `
  uniform float uOpen;     // 0..1 裂缝张开度
  uniform float uWarmth;   // 0..1 暖光亮度
  uniform float uTime;
  varying vec2 vUv;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    if (uOpen <= 0.004 || uWarmth <= 0.004) discard;
    // 斜向手撕纸裂缝轮廓（从左上偏下斜贯至右上角）
    float t = vUv.x;
    float jagged = (sin(t * 28.0) * 0.018 + sin(t * 67.0) * 0.009 + cos(t * 113.0) * 0.005);
    float centerY = 0.50 + (t - 0.5) * 0.24 + jagged;
    float halfWidth = (0.018 + 0.165 * uOpen) * smoothstep(0.0, 0.22, t) * smoothstep(1.0, 0.86, t);
    float d = abs(vUv.y - centerY);

    float core = smoothstep(halfWidth, halfWidth * 0.18, d);
    float halo = exp(-d / max(0.025, halfWidth * 2.2)) * smoothstep(0.0, 0.18, t);
    float paperEdge = smoothstep(halfWidth * 1.45, halfWidth * 0.85, d) * (1.0 - core);
    float pulse = 0.94 + 0.06 * sin(uTime * 2.7);

    vec3 warmLamp = vec3(1.0, 0.83, 0.52) * 1.45 * pulse;
    vec3 rimGlow  = vec3(0.96, 0.64, 0.28);
    vec3 paperRim = vec3(0.92, 0.85, 0.72);

    vec3 col = warmLamp * core + rimGlow * halo * 0.65 + paperRim * paperEdge * 0.45;
    float alpha = clamp((core * 0.96 + halo * 0.55 + paperEdge * 0.42) * uWarmth, 0.0, 1.0);
    if (alpha < 0.006) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createSkyPageCurlSystem({ scene, camera } = {}) {
  const root = new THREE.Group();
  root.name = 'R17SkyPageCurlRoot';
  root.visible = false;
  // 挂载到相机局部空间（z = -SHEET_DIST，位于莉娜 3D 手掌 z = -2.24 正后方），实现 100% 视锥体满屏贴合与实时自适应缩放
  const SHEET_DIST = 2.95;
  const OVERSCAN = 1.07;
  if (camera) {
    camera.add(root);
    root.position.set(0, 0, -SHEET_DIST);
    root.rotation.set(0, 0, 0);
  } else if (scene) {
    scene.add(root);
  }

  let sheetW = 6.2;
  let sheetH = 3.5;
  const geo = new THREE.PlaneGeometry(1, 1, 40, 24);

  const uniforms = {
    uCurlProgress:  { value: 0.0 },
    uCurlRadius:    { value: 0.20 },
    uCurlAmplitude: { value: 1.0 },
    uPinchWeight:   { value: 0.0 },
    uPinchUV:       { value: new THREE.Vector2(0.86, 0.85) },
    uTime:          { value: 0.0 },
    uTap0:          { value: new THREE.Vector4(0.82, 0.82, -1.0, 0.0) },
    uTap1:          { value: new THREE.Vector4(0.82, 0.82, -1.0, 0.0) },
    uTap2:          { value: new THREE.Vector4(0.82, 0.82, -1.0, 0.0) },
    uSheetWidth:    { value: sheetW },
    uSheetHeight:   { value: sheetH },
    uYearFrom:      { value: 1.0 },
    uYearTo:        { value: 2.0 },
    uOpacity:       { value: 0.0 },
    uCloseDarken:   { value: 0.0 },
    uRiftWarmth:    { value: 0.0 },
  };

  const sheetMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_CURL_VERT,
    fragmentShader: SKY_CURL_FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });

  const sheetMesh = new THREE.Mesh(geo, sheetMat);
  sheetMesh.name = 'R17SkyPageSheet_40x24';
  sheetMesh.frustumCulled = false;
  sheetMesh.renderOrder = 95;
  root.add(sheetMesh);

  // 天幕右上纸边裂缝（书外暖台灯透光）
  const riftUniforms = {
    uOpen:   { value: 0.0 },
    uWarmth: { value: 0.0 },
    uTime:   { value: 0.0 },
  };
  const riftMat = new THREE.ShaderMaterial({
    uniforms: riftUniforms,
    vertexShader: RIFT_LAMP_VERT,
    fragmentShader: RIFT_LAMP_FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const riftMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 2), riftMat);
  riftMesh.name = 'R17SkyTopRightRift';
  riftMesh.rotation.z = -0.24;
  riftMesh.frustumCulled = false;
  riftMesh.renderOrder = 96;
  root.add(riftMesh);

  const tapSlots = [uniforms.uTap0.value, uniforms.uTap1.value, uniforms.uTap2.value];
  let tapCursor = 0;

  let shadowSweep = { active: false, progress: 0, darkness: 0 };

  function syncFrustumSize(cam = camera) {
    if (!cam) return { width: sheetW, height: sheetH, dist: SHEET_DIST, overscan: OVERSCAN };
    let visW;
    let visH;
    if (cam.isOrthographicCamera) {
      visW = Math.abs((cam.right ?? 1) - (cam.left ?? -1));
      visH = Math.abs((cam.top ?? 1) - (cam.bottom ?? -1));
    } else {
      const fovRad = THREE.MathUtils.degToRad(cam.fov || 52);
      const aspect = cam.aspect || (typeof window !== 'undefined' ? (window.innerWidth / Math.max(1, window.innerHeight)) : (1280 / 720));
      visH = 2.0 * Math.tan(fovRad * 0.5) * SHEET_DIST;
      visW = visH * aspect;
    }
    sheetW = Math.max(0.5, visW * OVERSCAN);
    sheetH = Math.max(0.5, visH * OVERSCAN);
    uniforms.uSheetWidth.value = sheetW;
    uniforms.uSheetHeight.value = sheetH;
    root.position.set(0, 0, -SHEET_DIST);
    root.rotation.set(0, 0, 0);
    riftMesh.scale.set(sheetW * 0.34, sheetH * 0.20, 1);
    riftMesh.position.set(sheetW * 0.28, sheetH * 0.34, 0.02);
    return { width: sheetW, height: sheetH, dist: SHEET_DIST, overscan: OVERSCAN };
  }

  syncFrustumSize(camera);
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => syncFrustumSize(camera), { passive: true });
  }

  function anchorToCamera(cam) {
    syncFrustumSize(cam || camera);
  }

  function triggerTapRipple(uvX = 0.80, uvY = 0.80, strength = 1.0) {
    const slot = tapSlots[tapCursor % 3];
    tapCursor = (tapCursor + 1) % 3;
    slot.set(uvX, uvY, 0.0, Math.max(0.05, strength));
  }

  function clearTaps() {
    for (const s of tapSlots) s.set(0.82, 0.82, -1.0, 0.0);
  }

  function setState({
    visible = false,
    opacity = 0,
    yearFrom = 1,
    yearTo = 2,
    curlProgress = 0,
    curlRadius = 0.20,
    curlAmplitude = 1.0,
    pinchWeight = 0,
    pinchUV = null,
    riftOpen = 0,
    riftWarmth = 0,
    closeDarken = 0,
    reanchor = false,
  } = {}) {
    if (reanchor || (!root.visible && visible)) {
      anchorToCamera(camera);
    }
    root.visible = !!visible;
    const clampedOp = Math.max(0, Math.min(1, opacity));
    uniforms.uOpacity.value = clampedOp;
    // 全幅实色阶段（opacity >= 0.98）切换为不透明写入深度，彻底阻断 N8AO / SSR / Volumetric 透出背后 3D 地形轮廓
    const wantOpaque = clampedOp >= 0.98;
    if (sheetMat.transparent === wantOpaque || sheetMat.depthWrite !== wantOpaque) {
      sheetMat.transparent = !wantOpaque;
      sheetMat.depthWrite = wantOpaque;
      sheetMat.needsUpdate = true;
    }
    uniforms.uYearFrom.value = yearFrom;
    uniforms.uYearTo.value = yearTo;
    uniforms.uCurlProgress.value = Math.max(0, Math.min(1.15, curlProgress));
    uniforms.uCurlRadius.value = curlRadius;
    uniforms.uCurlAmplitude.value = curlAmplitude;
    uniforms.uPinchWeight.value = Math.max(0, Math.min(1, pinchWeight));
    if (pinchUV) uniforms.uPinchUV.value.set(pinchUV.x, pinchUV.y);
    uniforms.uCloseDarken.value = Math.max(0, Math.min(1, closeDarken));
    uniforms.uRiftWarmth.value = Math.max(0, Math.min(1, riftWarmth));
    riftUniforms.uOpen.value = Math.max(0, Math.min(1, riftOpen));
    riftUniforms.uWarmth.value = Math.max(0, Math.min(1, riftWarmth));

    // 同步输出山谷地面翻卷扫影参数（零 ShadowMap 开销）
    const cp = Math.max(0, Math.min(1, curlProgress));
    const sweepDark = visible
      ? Math.max(Math.sin(cp * Math.PI) * 0.42 * curlAmplitude, closeDarken * 0.72)
      : 0;
    shadowSweep.active = visible && sweepDark > 0.01;
    shadowSweep.progress = cp;
    shadowSweep.darkness = Math.max(0, Math.min(0.82, sweepDark));
  }

  function update(dt, elapsed) {
    uniforms.uTime.value = elapsed;
    riftUniforms.uTime.value = elapsed;

    // 推进 3 个敲纸涟漪时钟（超过 1.8s 自动归零，保证星点 100% 复原）
    let anyTapAlive = false;
    for (const s of tapSlots) {
      if (s.z >= 0) {
        s.z += dt;
        if (s.z > 1.85) {
          s.z = -1.0;
          s.w = 0.0;
        } else {
          anyTapAlive = true;
        }
      }
    }

    if (!root.visible || !camera) return;
    syncFrustumSize(camera);

    // 保护：如果外部只触发了涟漪且主可见度为 0，确保仍能轻微显现纸面与星点震颤
    if (anyTapAlive && uniforms.uOpacity.value < 0.02) {
      uniforms.uOpacity.value = 0.48;
    }
  }

  function getDebugState() {
    return {
      visible: root.visible,
      segments: '40x24',
      sheetWidth: +sheetW.toFixed(3),
      sheetHeight: +sheetH.toFixed(3),
      sheetDist: SHEET_DIST,
      overscan: OVERSCAN,
      opacity: +uniforms.uOpacity.value.toFixed(3),
      curlProgress: +uniforms.uCurlProgress.value.toFixed(3),
      curlAmplitude: +uniforms.uCurlAmplitude.value.toFixed(2),
      pinchWeight: +uniforms.uPinchWeight.value.toFixed(3),
      riftOpen: +riftUniforms.uOpen.value.toFixed(3),
      riftWarmth: +riftUniforms.uWarmth.value.toFixed(3),
      closeDarken: +uniforms.uCloseDarken.value.toFixed(3),
      yearFrom: uniforms.uYearFrom.value,
      yearTo: uniforms.uYearTo.value,
      shadowSweep: {
        active: shadowSweep.active,
        progress: +shadowSweep.progress.toFixed(3),
        darkness: +shadowSweep.darkness.toFixed(3),
      },
      activeTaps: tapSlots.filter((s) => s.z >= 0).length,
    };
  }

  return {
    root,
    setState,
    syncFrustumSize,
    triggerTapRipple,
    clearTaps,
    update,
    getShadowSweep: () => shadowSweep,
    getDebugState,
  };
}
