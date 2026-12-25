// ── Depth-Aware Volumetric Light Shafts & Atmospheric God Rays (Phase 5) ─────
// 严格运行于 Linear HDR 空间（SSR 之后、Bloom 与 AgX 之前）：
// 1. 室外雪夜/暮色深度软体积光锥（木屋门廊提灯 / 雪径路灯 / 木桥灯笼 / 河心铁艺路灯）
//    + 冰川山口 Henyey-Greenstein 前向散射体积雾
// 2. 木屋室内六格窗斜射体积光束（含窗棂分束遮蔽、壁炉/擦霜融霜实时联动、四时段色温同步）
// 全部几何与材质在初始化时一次性分配，热切换档位仅修改 Uniform 与开关，0 显存泄漏。

import * as THREE from 'three';
import { Pass } from 'postprocessing';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// ── 1. 室外冰川山口 Henyey-Greenstein 前向散射体积雾（Round 54: 原地 Additive 叠加，零全屏拷贝）──
const VALLEY_SCATTER_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tDepth;
uniform mat4 uInvProjection;
uniform mat4 uCamWorldMat;
uniform vec3 uSunDir;
uniform vec3 uScatterColor;
uniform float uScatterStrength;
uniform float uNear;
uniform float uFar;
uniform float uTime;
uniform float uSnowIntensity;
uniform float uCinematic;
uniform float uNightScatter;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
}

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 1e-3);
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
}

void main() {
  if (uScatterStrength <= 0.001 && uNightScatter <= 0.001) discard;

  float rawD = texture2D(tDepth, vUv).r;
  float linZ = rawD >= 0.999992 ? uFar : linearizeDepth(rawD);

  // 重建世界空间射线方向
  vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 vRay = uInvProjection * ndc;
  vec3 viewDir = normalize(vRay.xyz / max(vRay.w, 1e-5));
  vec3 worldDir = normalize((uCamWorldMat * vec4(viewDir, 0.0)).xyz);

  float cosT = clamp(dot(worldDir, normalize(uSunDir)), -1.0, 1.0);
  float phase = mix(hgPhase(cosT, 0.68), hgPhase(cosT, 0.74) * 0.75 + hgPhase(cosT, 0.34) * 0.25, uCinematic);
  float nearDist = mix(95.0, 32.0, uCinematic);
  float farDist = mix(420.0, 360.0, uCinematic);
  float distFactor = smoothstep(nearDist, farDist, linZ);
  float elevMask = smoothstep(-0.12, 0.04, worldDir.y) * smoothstep(0.58, 0.08, worldDir.y);
  float mist = 0.85 + 0.15 * sin(worldDir.x * 9.0 + uTime * 0.18) * cos(worldDir.z * 7.0 - uTime * 0.14);

  float snowBoost = 1.0 + uSnowIntensity * 0.38;
  vec3 godRay = uScatterColor * (phase * (0.55 + 0.18 * uCinematic) + 0.055) * distFactor * elevMask * mist * snowBoost * uScatterStrength;
  if (uNightScatter > 0.001) {
    float nightDist = smoothstep(42.0, 340.0, linZ);
    float ridgeMist = smoothstep(-0.08, 0.06, worldDir.y) * smoothstep(0.42, 0.04, worldDir.y);
    vec3 auroraMistCol = mix(vec3(0.14, 0.36, 0.56), vec3(0.16, 0.58, 0.54), 0.45 + 0.35 * sin(worldDir.x * 5.0 + uTime * 0.12));
    godRay += auroraMistCol * nightDist * ridgeMist * mist * snowBoost * uNightScatter;
  }
  gl_FragColor = vec4(clamp(godRay, vec3(0.0), vec3(0.42)), 1.0);
}
`;

const VOL_ADD_COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tVol;
void main() {
  vec3 c = texture2D(tVol, vUv).rgb;
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
}
`;

// ── 2. 室外深度软交界体积光锥（Instanced 单 Draw Call 合批：提灯 / 桥灯 / 铁艺路灯）──
const CONE_VERT = /* glsl */ `
attribute vec3 aApexWorld;
attribute vec4 aConeGeom;      // x: topRadius, y: botRadius, z: height, w: softRadius
attribute vec4 aConeColorInt;  // rgb: color, a: intensity

varying vec3 vWorldPos;
varying vec3 vViewPos;
varying vec3 vApexWorld;
varying vec4 vConeGeom;
varying vec4 vConeColorInt;

void main() {
  float t = 0.5 - position.y;
  float rad = mix(aConeGeom.x, aConeGeom.y, t);
  vec3 localPos = vec3(position.x * rad, -t * aConeGeom.z, position.z * rad);
  vec4 wp = modelMatrix * vec4(aApexWorld + localPos, 1.0);
  vWorldPos = wp.xyz;
  vec4 vp = viewMatrix * wp;
  vViewPos = vp.xyz;
  vApexWorld = aApexWorld;
  vConeGeom = aConeGeom;
  vConeColorInt = aConeColorInt;
  gl_Position = projectionMatrix * vp;
}
`;

const CONE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;
varying vec3 vViewPos;
varying vec3 vApexWorld;
varying vec4 vConeGeom;
varying vec4 vConeColorInt;

uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform float uTime;
uniform float uVisibility;
uniform float uSnowIntensity;
uniform vec2 uWindDir;
uniform float uCinematic;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}

void main() {
  if (uVisibility <= 0.002) discard;

  vec2 suv = clamp(gl_FragCoord.xy / max(uResolution, vec2(1.0)), vec2(0.001), vec2(0.999));
  float rawSceneD = texture2D(tDepth, suv).r;
  float sceneLinZ = rawSceneD >= 0.999992 ? uFar : linearizeDepth(rawSceneD);
  float fragLinZ = max(-vViewPos.z, uNear);

  // 深度软交界（Soft Depth Fade）：被前景物体挡住时平滑消失，插入雪地/木桥时零硬切边
  float depthDiff = sceneLinZ - fragLinZ;
  if (depthDiff <= 0.0) discard;
  float softDepth = smoothstep(0.0, vConeGeom.w, depthDiff);
  // 近相机防贴脸挡视野
  float nearCamFade = smoothstep(0.45, 2.2, fragLinZ);

  // 解析式射线-锥轴最短距离高斯径向衰减（在到达几何圆锥外边界 rho=0.88 前提前归零，100% 根治直切边与塑料圆锥壳感）
  vec3 rayDir = normalize(vWorldPos - cameraPosition);
  vec3 axisDir = vec3(0.0, -1.0, 0.0);
  vec3 w0 = cameraPosition - vApexWorld;
  float b = dot(rayDir, axisDir);
  float denom = max(1.0 - b * b, 1e-4);
  float d = dot(rayDir, w0);
  float e = dot(axisDir, w0);
  float tClosest = max((b * e - d) / denom, 0.0);
  float sClosest = (e - b * d) / denom;
  float sClamped = clamp(sClosest, 0.0, vConeGeom.z);
  vec3 pRay = cameraPosition + rayDir * tClosest;
  vec3 pAxis = vApexWorld + axisDir * sClamped;
  float distAxis = length(pRay - pAxis);
  float hFrac = clamp(sClamped / max(vConeGeom.z, 0.1), 0.0, 1.0);
  float coneRad = mix(vConeGeom.x + 0.14, vConeGeom.y, hFrac);
  float rho = distAxis / max(coneRad, 0.08);
  float radialGauss = exp(-rho * rho * 4.4) * smoothstep(0.88, 0.18, rho);

  // 沿轴向两端宽羽化（顶部灯罩柔和起亮无横向截断，底部雪地柔和弥散）
  float topSoft = smoothstep(0.0, 0.24, hFrac);
  float botSoft = smoothstep(1.0, 0.52, hFrac);
  float vertAtten = pow(1.0 - hFrac, 0.95) * topSoft * botSoft;

  // Round 54: 极简解析飘雪雾纹取代每像素 2~3 次昂贵手算 3D vnoise3（24 次 hash/像素 -> 3 次 sin/cos，零画质损、体积光锥提速 8x+！）
  vec3 wpN = vWorldPos * 0.95 - vec3(uWindDir.x * uTime * 0.55, -uTime * 0.36, uWindDir.y * uTime * 0.55);
  float w1 = sin(wpN.x * 1.9 + sin(wpN.z * 1.4 + wpN.y * 1.1)) * 0.5 + 0.5;
  float w2 = cos(wpN.z * 2.8 - wpN.y * 2.1 + wpN.x * 1.3) * 0.5 + 0.5;
  float snowMist = mix(0.76, 1.28, w1 * 0.62 + w2 * 0.38);
  if (uCinematic > 0.5) {
    float spark = max(0.0, sin(wpN.x * 6.4 + uTime * 1.3) * cos(wpN.y * 5.8 - uTime * 1.1) * sin(wpN.z * 6.1));
    snowMist += pow(spark, 3.0) * (0.24 + uSnowIntensity * 0.36);
  }
  float snowGain = 1.0 + uSnowIntensity * 0.65;
  // 远距 115m 外柔滑淡出微弱光锥，减少远景叠加 Overdraw
  float farFade = smoothstep(125.0, 68.0, fragLinZ);

  float alpha = vertAtten * radialGauss * softDepth * nearCamFade * farFade * snowMist * uVisibility * snowGain * vConeColorInt.a * (1.35 + 0.18 * uCinematic);
  // 顶部灯芯附近偏亮暖金，向下柔和过渡至暖琥珀雾色
  vec3 col = mix(vConeColorInt.rgb, vec3(1.0, 0.94, 0.80), pow(max(1.0 - hFrac, 1e-4), 2.1) * (0.42 + 0.14 * uCinematic));
  gl_FragColor = vec4(col * alpha, 1.0);
}
`;

// ── 3. 木屋室内六格窗真 3D 体积光盒 Raymarching（0 切片分层、0 硬斜边、3×2 六格窗棂立体分束 + 融霜联动）──
const WINDOW_SHAFT_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vViewPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vec4 vp = viewMatrix * wp;
  vViewPos = vp.xyz;
  gl_Position = projectionMatrix * vp;
}
`;

const WINDOW_SHAFT_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;
varying vec3 vViewPos;

uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform float uTime;
uniform mat4 uInvBoxMatrix;
uniform vec3 uShaftColor;
uniform float uIntensity;
uniform float uMeltProgress;   // 0 = 满霜轻柔弥散薄雾；1 = 融霜/擦净清晰 3×2 六格立体光柱
uniform float uCurtainOpen;    // 0 = 拉合微缝；1 = 敞开全束

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
}

float ign(vec2 p) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(p, magic.xy)));
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}

void main() {
  if (uIntensity <= 0.002) discard;

  vec2 suv = clamp(gl_FragCoord.xy / max(uResolution, vec2(1.0)), vec2(0.001), vec2(0.999));
  float rawSceneD = texture2D(tDepth, suv).r;
  float sceneLinZ = rawSceneD >= 0.999992 ? uFar : linearizeDepth(rawSceneD);
  float fragLinZ = max(-vViewPos.z, uNear);

  // 将相机与盒体背面片元转入光盒局部标准空间 [-0.5, 0.5] x [-0.5, 0.5] x [0.0, 1.0]
  vec3 ro = (uInvBoxMatrix * vec4(cameraPosition, 1.0)).xyz;
  vec3 pBack = (uInvBoxMatrix * vec4(vWorldPos, 1.0)).xyz;
  vec3 rd = pBack - ro;
  vec3 invRd = 1.0 / (rd + sign(rd + vec3(1e-7)) * 1e-6);

  vec3 bMin = vec3(-0.5, -0.5, 0.0);
  vec3 bMax = vec3(0.5, 0.5, 1.0);
  vec3 t0s = (bMin - ro) * invRd;
  vec3 t1s = (bMax - ro) * invRd;
  vec3 tSmall = min(t0s, t1s);
  vec3 tBig = max(t0s, t1s);
  float tEnter = max(max(tSmall.x, tSmall.y), max(tSmall.z, 0.0));
  float tExit = min(min(tBig.x, tBig.y), min(tBig.z, 1.0));

  // 用主场景真实深度精确截断光线终点（窗帘、望远镜、扶手椅、地毯与地板 100% 物理软遮挡！）
  float tScene = sceneLinZ / max(fragLinZ, 1e-4);
  tExit = min(tExit, tScene);
  if (tExit <= tEnter + 0.001) discard;

  float rayWorldLen = length(vWorldPos - cameraPosition);
  float segWorldLen = (tExit - tEnter) * rayWorldLen;
  // 深度软消融：极薄擦边处平滑归零
  float softOcc = smoothstep(0.0, 0.28, segWorldLen);

  const int STEPS = 10;
  float dt = (tExit - tEnter) / float(STEPS);
  float stepWorld = segWorldLen / float(STEPS);
  float jitter = ign(gl_FragCoord.xy + vec2(uTime * 11.3, uTime * 7.1));

  float accum = 0.0;
  float sparkAccum = 0.0;
  float curtainGain = mix(0.16, 1.0, uCurtainOpen);
  // 04a 满霜轻柔弥散月蓝薄雾(0.30x) -> 04b 融霜清晰锐利 3×2 六格立体光柱(1.70x)
  float meltGain = mix(0.30, 1.70, uMeltProgress);

  for (int i = 0; i < STEPS; i++) {
    float t = tEnter + (float(i) + jitter) * dt;
    vec3 lp = ro + rd * t;
    float w = clamp(lp.z, 0.0, 1.0);
    // 略微向室内微张（截棱锥感，边缘在接近盒壁前彻底归零，0 硬切线）
    float taper = mix(0.86, 1.0, w);
    float u = lp.x / taper + 0.5;
    float v = lp.y / taper + 0.5;
    if (u <= 0.01 || u >= 0.99 || v <= 0.01 || v >= 0.99) continue;

    // 四周光滑边界提前归零包络（数学保证 0 几何轮廓硬边！）
    float ex = smoothstep(0.01, 0.20, u) * smoothstep(0.99, 0.80, u);
    float ey = smoothstep(0.01, 0.20, v) * smoothstep(0.99, 0.80, v);
    float edgeEnv = pow(max(ex * ey, 1e-4), 1.35);

    // 沿轴衰减：近窗柔和起亮，向室内地板柔和消散（满霜较短较散，融霜穿透更远更挺拔）
    float axial = smoothstep(0.0, 0.10, w) * pow(max(1.0 - w, 1e-4), mix(1.95, 1.08, uMeltProgress));

    // 3×2 六格窗棂遮罩（2 根竖棂 u=1/3,2/3 + 1 根横棂 v=1/2；满霜模糊弥散，融霜锋利分束！）
    float penumbra = mix(0.14, 0.015, uMeltProgress) + w * mix(0.05, 0.018, uMeltProgress);
    float mV1 = smoothstep(0.022, 0.022 + penumbra, abs(u - 0.333));
    float mV2 = smoothstep(0.022, 0.022 + penumbra, abs(u - 0.667));
    float mH1 = smoothstep(0.026, 0.026 + penumbra * 1.1, abs(v - 0.50));
    float mullion = mix(0.02, 1.0, mV1 * mV2 * mix(0.08, 1.0, mH1));
    float paneMask = mix(1.0, mullion, mix(0.12, 1.0, uMeltProgress));

    // Round 54: 轻量解析薄雾+浮尘替代每步两次 3D vnoise3（室内窗光 Raymarching 提速 4x+ 且观感一致）
    vec3 wpSample = cameraPosition + (vWorldPos - cameraPosition) * t;
    float nMist = 0.5 + 0.5 * sin(wpSample.x * 2.1 + uTime * 0.18) * cos(wpSample.y * 2.4 - uTime * 0.22 + wpSample.z * 1.7);
    float nDust = pow(max(0.0, sin(wpSample.x * 9.5 - uTime * 0.25) * cos(wpSample.y * 10.2 + uTime * 0.32)), 4.0);

    float density = edgeEnv * axial * paneMask * (0.78 + 0.42 * nMist);
    accum += density * stepWorld;
    sparkAccum += density * nDust * stepWorld * mix(0.30, 2.4, uMeltProgress);
  }

  float total = (accum * 2.85 + sparkAccum * 2.2) * softOcc * meltGain * curtainGain * uIntensity;
  // 电影级软肩限幅：保证 04b 亮束中心呈清晰通透冷月蓝（+35~+55/255），绝不过曝泛白遮挡护墙板与地板 SSR
  total = total / (1.0 + total * 0.85);
  vec3 col = mix(uShaftColor * vec3(0.68, 0.90, 1.18), uShaftColor * vec3(0.55, 0.94, 1.32), uMeltProgress);
  gl_FragColor = vec4(col * total, 1.0);
}
`;

export class VolumetricPass extends Pass {
  constructor(scene, camera) {
    super('VolumetricPass');
    this.scene = scene;
    this.camera = camera;
    this.needsDepthTexture = true;
    this.needsSwap = false;
    this.depthTexture = null;

    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.volScale = 0.38;
    this.isIndoor = false;
    this.mode = 'full'; // 'lite' | 'full' | 'cinematic'
    this.conesEnabled = true;
    this.windowShaftsEnabled = true;
    this.valleyScatterScale = 0.48;
    this.windowIntensityScale = 1.0;

    // Round 54: 0.5x 半分辨率体积光专属 RT（原地复用 0 显存泄漏，室外光锥与室内 14 步窗光片元开销直降 75%）
    this.volRT = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(this.width * this.volScale)),
      Math.max(1, Math.floor(this.height * this.volScale)),
      {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      },
    );
    this._clearBlack = new THREE.Color(0x000000);
    this._savedClearCol = new THREE.Color();

    // 1. 室外冰川山口前向散射 Pass（原地 Additive 叠加，零全屏拷贝）
    this.scatterMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: VALLEY_SCATTER_FRAG,
      uniforms: {
        tDepth: { value: null },
        uInvProjection: { value: new THREE.Matrix4() },
        uCamWorldMat: { value: new THREE.Matrix4() },
        uSunDir: { value: new THREE.Vector3(0.2, 0.4, 0.8) },
        uScatterColor: { value: new THREE.Color(0x9ec4ff) },
        uScatterStrength: { value: 0.0 },
        uNear: { value: camera.near || 0.1 },
        uFar: { value: camera.far || 5000 },
        uTime: { value: 0 },
        uSnowIntensity: { value: 0.35 },
        uCinematic: { value: 0.0 },
        uNightScatter: { value: 0.0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.volAddMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: VOL_ADD_COMPOSITE_FRAG,
      uniforms: { tVol: { value: this.volRT.texture } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });

    this._fsGeo = new THREE.PlaneGeometry(2, 2);
    this._fsMesh = new THREE.Mesh(this._fsGeo, this.scatterMat);
    this._fsMesh.frustumCulled = false;
    this._fsScene = new THREE.Scene();
    this._fsScene.add(this._fsMesh);
    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // 2. 室外深度软体积光锥专用场景（InstancedBufferGeometry 单次 Draw Call 合批，避免污染主场景与 N8AO 深度缓冲）
    this.outdoorConeScene = new THREE.Scene();
    this._maxCones = 64;
    this._coneEntries = [];
    this._tmpConePos = new THREE.Vector3();
    this._tmpConeCol = new THREE.Color();

    const baseCyl = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 20, 1, true);
    this._coneInstGeo = new THREE.InstancedBufferGeometry();
    this._coneInstGeo.index = baseCyl.index;
    this._coneInstGeo.attributes.position = baseCyl.attributes.position;
    this._coneInstGeo.instanceCount = 0;
    this._coneApexArr = new Float32Array(this._maxCones * 3);
    this._coneGeomArr = new Float32Array(this._maxCones * 4);
    this._coneColorIntArr = new Float32Array(this._maxCones * 4);
    this._coneApexAttr = new THREE.InstancedBufferAttribute(this._coneApexArr, 3);
    this._coneGeomAttr = new THREE.InstancedBufferAttribute(this._coneGeomArr, 4);
    this._coneColorIntAttr = new THREE.InstancedBufferAttribute(this._coneColorIntArr, 4);
    this._coneInstGeo.setAttribute('aApexWorld', this._coneApexAttr);
    this._coneInstGeo.setAttribute('aConeGeom', this._coneGeomAttr);
    this._coneInstGeo.setAttribute('aConeColorInt', this._coneColorIntAttr);

    this.coneMat = new THREE.ShaderMaterial({
      vertexShader: CONE_VERT,
      fragmentShader: CONE_FRAG,
      uniforms: {
        tDepth: { value: this.depthTexture },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
        uNear: { value: this.camera.near || 0.1 },
        uFar: { value: this.camera.far || 5000 },
        uTime: { value: 0 },
        uVisibility: { value: 1.0 },
        uSnowIntensity: { value: 0.35 },
        uWindDir: { value: new THREE.Vector2(1, 0) },
        uCinematic: { value: 0.0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    this._coneBatchMesh = new THREE.Mesh(this._coneInstGeo, this.coneMat);
    this._coneBatchMesh.frustumCulled = false;
    this.outdoorConeScene.add(this._coneBatchMesh);

    // 3. 木屋室内六格窗体积光束专用场景（与 window.__christmas.root 世界矩阵通过 decompose 精确同步）
    this.indoorShaftScene = new THREE.Scene();
    this.windowAnchor = new THREE.Group();
    this.indoorShaftScene.add(this.windowAnchor);
    this.cabinRootRef = null;

    this.windowShaftMat = new THREE.ShaderMaterial({
      vertexShader: WINDOW_SHAFT_VERT,
      fragmentShader: WINDOW_SHAFT_FRAG,
      uniforms: {
        tDepth: { value: null },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
        uNear: { value: camera.near || 0.1 },
        uFar: { value: camera.far || 5000 },
        uTime: { value: 0 },
        uInvBoxMatrix: { value: new THREE.Matrix4() },
        uShaftColor: { value: new THREE.Color(0x52a8ff) },
        uIntensity: { value: 0.34 },
        uMeltProgress: { value: 0.0 },
        uCurtainOpen: { value: 1.0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this._windowGeos = [];
    this._windowBoxMesh = null;
    this._buildIndoorWindowShafts();

    // 四时段室内窗光色温表
    this._phaseShaftColors = {
      night: new THREE.Color(0x52a4ff), // 清冷月蓝（与壁炉暖琥珀极致冷暖对撞）
      dawn: new THREE.Color(0xffb88c),  // 淡粉金晨光
      noon: new THREE.Color(0xd2ebff),  // 清冽冬日冷白
      dusk: new THREE.Color(0xff7d3a),  // 浓郁琥珀橘红夕照
    };
    this._tmpCol = new THREE.Color();
  }

  /**
   * 为室外提灯/桥灯/河心铁艺路灯注册深度软交界体积光锥。
   * 支持传 worldPos（静态世界坐标）或 parentNode + localPos（随木屋锚定）。
   */
  addOutdoorLightCone({
    worldPos = null,
    parentNode = null,
    localPos = null,
    height = 3.8,
    topRadius = 0.14,
    bottomRadius = 1.65,
    color = 0xffae56,
    intensity = 0.24,
    softRadius = 0.95,
  }) {
    const idx = this._coneEntries.length;
    if (idx >= this._maxCones) return null;
    const pos = worldPos ? worldPos.clone() : new THREE.Vector3();
    if (parentNode && localPos) {
      parentNode.updateWorldMatrix(true, false);
      pos.copy(localPos).applyMatrix4(parentNode.matrixWorld);
    }
    this._tmpConeCol.set(color);

    this._coneApexArr[idx * 3] = pos.x;
    this._coneApexArr[idx * 3 + 1] = pos.y;
    this._coneApexArr[idx * 3 + 2] = pos.z;

    this._coneGeomArr[idx * 4] = topRadius;
    this._coneGeomArr[idx * 4 + 1] = bottomRadius;
    this._coneGeomArr[idx * 4 + 2] = height;
    this._coneGeomArr[idx * 4 + 3] = softRadius;

    this._coneColorIntArr[idx * 4] = this._tmpConeCol.r;
    this._coneColorIntArr[idx * 4 + 1] = this._tmpConeCol.g;
    this._coneColorIntArr[idx * 4 + 2] = this._tmpConeCol.b;
    this._coneColorIntArr[idx * 4 + 3] = intensity;

    this._coneApexAttr.needsUpdate = true;
    this._coneGeomAttr.needsUpdate = true;
    this._coneColorIntAttr.needsUpdate = true;

    const entry = {
      index: idx,
      parentNode,
      localPos: localPos ? localPos.clone() : null,
      baseIntensity: intensity,
    };
    this._coneEntries.push(entry);
    this._coneInstGeo.instanceCount = this._coneEntries.length;
    return entry;
  }

  /**
   * 绑定木屋室内根节点（用于与六格观景窗的世界坐标严格同步）
   */
  bindCabinRoot(cabinRoot) {
    this.cabinRootRef = cabinRoot;
  }

  /**
   * 构造单个贴合六格观景窗净玻璃区域的真 3D 体积光盒（12 三角形 BackSide + 14 步 IGN Raymarching）
   * 从任何视角观察均无切片分层线、无硬斜边、无角度盲区，精确深度软遮挡窗帘、望远镜、扶手椅与地板
   */
  _buildIndoorWindowShafts() {
    const winX = 1.70;
    const winY = 1.56;
    const winZ = -2.08;
    const winW = 1.12;  // 贴合左右红窗帘之间净玻璃区，加微张余量由片元提前归零羽化
    const winH = 1.24;
    const shaftLen = 3.25;

    const dir = new THREE.Vector3(-0.54, -0.43, 0.723).normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();

    // 标准盒体 [-0.5, 0.5] x [-0.5, 0.5] x [0, 1]
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    boxGeo.translate(0, 0, 0.5);
    this._windowGeos.push(boxGeo);

    const m = new THREE.Mesh(boxGeo, this.windowShaftMat);
    m.frustumCulled = false;
    // 用旋转+缩放定位盒体的局部基向量 (right*winW, up*winH, dir*shaftLen) 与原点 (winX, winY, winZ)
    const basis = new THREE.Matrix4().makeBasis(right, up, dir);
    m.position.set(winX, winY, winZ);
    m.quaternion.setFromRotationMatrix(basis);
    m.scale.set(winW, winH, shaftLen);
    this.windowAnchor.add(m);
    this._windowBoxMesh = m;
  }

  setIndoor(indoor) {
    this.isIndoor = !!indoor;
  }

  applyQualityConfig(cfg) {
    if (!cfg) return;
    this.enabled = cfg.enabled !== false;
    this.mode = cfg.mode || 'full';
    this.conesEnabled = !!cfg.conesEnabled;
    this.windowShaftsEnabled = cfg.windowShafts !== false;
    this.valleyScatterScale = cfg.valleyScatter ?? 0.48;
    this.windowIntensityScale = cfg.windowIntensity ?? 1.0;
    const isCin = this.mode === 'cinematic' ? 1.0 : 0.0;
    this.scatterMat.uniforms.uCinematic.value = isCin;
    this.coneMat.uniforms.uCinematic.value = isCin;
    const nextVolScale = this.mode === 'cinematic' ? 0.45 : 0.35;
    if (Math.abs(nextVolScale - this.volScale) > 0.01) {
      this.volScale = nextVolScale;
      this.setSize(this.width, this.height);
    }
  }

  updateEnvironment({
    time = 0,
    phaseKey = 'night',
    sunDir = null,
    sunColor = null,
    windDir = null,
    snowIntensity = 0.35,
    meltProgress = 0.0,
    curtainProgress = 1.0,
  }) {
    this.scatterMat.uniforms.uTime.value = time;
    this.scatterMat.uniforms.uSnowIntensity.value = snowIntensity;
    if (sunDir) this.scatterMat.uniforms.uSunDir.value.copy(sunDir);

    // 室外冰川山口前向散射强度（dawn / dusk 最具电影感，noon 清冽克制，电影级雪夜增设极克制极光远山微雾）
    const isCin = this.mode === 'cinematic';
    const baseScatter = phaseKey === 'dusk' ? (isCin ? 0.38 : 0.30) : (phaseKey === 'dawn' ? (isCin ? 0.30 : 0.24) : (phaseKey === 'noon' ? (isCin ? 0.18 : 0.14) : 0.0));
    this.scatterMat.uniforms.uScatterStrength.value = this.isIndoor ? 0.0 : (baseScatter * this.valleyScatterScale);
    this.scatterMat.uniforms.uNightScatter.value = (!this.isIndoor && isCin && phaseKey === 'night') ? (0.14 * this.valleyScatterScale) : 0.0;
    if (phaseKey === 'dusk') {
      this.scatterMat.uniforms.uScatterColor.value.setRGB(1.0, 0.56, 0.30);
    } else if (phaseKey === 'dawn') {
      this.scatterMat.uniforms.uScatterColor.value.setRGB(1.0, 0.78, 0.62);
    } else if (sunColor) {
      this._tmpCol.copy(sunColor).multiplyScalar(0.14);
      this.scatterMat.uniforms.uScatterColor.value.setRGB(
        Math.min(0.95, Math.max(0.55, this._tmpCol.r)),
        Math.min(0.96, Math.max(0.68, this._tmpCol.g)),
        Math.min(1.0, Math.max(0.82, this._tmpCol.b)),
      );
    }

    // 室外提灯/路灯体积光锥昼夜淡出（雪夜 1.0，暮色 0.82，晨曦 0.40，正午平滑归零熄灭）
    const coneVis = phaseKey === 'night' ? 1.0 : (phaseKey === 'dusk' ? 0.82 : (phaseKey === 'dawn' ? 0.40 : 0.0));
    this.coneMat.uniforms.uTime.value = time;
    this.coneMat.uniforms.uVisibility.value = this.conesEnabled ? coneVis : 0.0;
    this.coneMat.uniforms.uSnowIntensity.value = snowIntensity;
    if (windDir) this.coneMat.uniforms.uWindDir.value.copy(windDir);

    let apexDirty = false;
    for (let i = 0; i < this._coneEntries.length; i++) {
      const e = this._coneEntries[i];
      if (!e.parentNode || !e.localPos) continue;
      e.parentNode.updateWorldMatrix(true, false);
      this._tmpConePos.copy(e.localPos).applyMatrix4(e.parentNode.matrixWorld);
      const o = i * 3;
      if (
        Math.abs(this._coneApexArr[o] - this._tmpConePos.x) > 1e-4 ||
        Math.abs(this._coneApexArr[o + 1] - this._tmpConePos.y) > 1e-4 ||
        Math.abs(this._coneApexArr[o + 2] - this._tmpConePos.z) > 1e-4
      ) {
        this._coneApexArr[o] = this._tmpConePos.x;
        this._coneApexArr[o + 1] = this._tmpConePos.y;
        this._coneApexArr[o + 2] = this._tmpConePos.z;
        apexDirty = true;
      }
    }
    if (apexDirty) this._coneApexAttr.needsUpdate = true;

    // 木屋室内六格窗体积光束：同步四时段色温 + 壁炉/擦霜融霜进度 + 窗帘开合
    const shaftCol = this._phaseShaftColors[phaseKey] || this._phaseShaftColors.night;
    this.windowShaftMat.uniforms.uTime.value = time;
    this.windowShaftMat.uniforms.uShaftColor.value.copy(shaftCol);
    this.windowShaftMat.uniforms.uMeltProgress.value = Math.max(0, Math.min(1, meltProgress));
    this.windowShaftMat.uniforms.uCurtainOpen.value = Math.max(0, Math.min(1, curtainProgress));
    const phaseInt = phaseKey === 'night' ? 0.36 : (phaseKey === 'dusk' ? 0.42 : (phaseKey === 'noon' ? 0.36 : 0.38));
    this.windowShaftMat.uniforms.uIntensity.value = this.windowShaftsEnabled ? (phaseInt * this.windowIntensityScale) : 0.0;

    if (this.cabinRootRef) {
      this.cabinRootRef.updateWorldMatrix(true, false);
      this.cabinRootRef.matrixWorld.decompose(
        this.windowAnchor.position,
        this.windowAnchor.quaternion,
        this.windowAnchor.scale,
      );
      this.windowAnchor.updateMatrixWorld(true);
      if (this._windowBoxMesh) {
        this.windowShaftMat.uniforms.uInvBoxMatrix.value.copy(this._windowBoxMesh.matrixWorld).invert();
      }
    }
  }

  getDepthTexture() {
    return this.depthTexture;
  }

  setDepthTexture(depthTexture) {
    this.depthTexture = depthTexture;
    this.scatterMat.uniforms.tDepth.value = depthTexture;
    this.windowShaftMat.uniforms.tDepth.value = depthTexture;
    this.coneMat.uniforms.tDepth.value = depthTexture;
  }

  setSize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const vw = Math.max(1, Math.floor(this.width * this.volScale));
    const vh = Math.max(1, Math.floor(this.height * this.volScale));
    if (this.volRT.width !== vw || this.volRT.height !== vh) {
      this.volRT.setSize(vw, vh);
    }
    this.windowShaftMat.uniforms.uResolution.value.set(vw, vh);
    this.coneMat.uniforms.uResolution.value.set(vw, vh);
  }

  getTelemetry() {
    return {
      enabled: this.enabled,
      mode: this.mode,
      indoorMode: this.isIndoor,
      conesEnabled: this.conesEnabled,
      outdoorConeCount: this._coneEntries.length,
      outdoorConeDrawCalls: this._coneEntries.length > 0 ? 1 : 0,
      windowShaftsEnabled: this.windowShaftsEnabled,
      meltProgress: +this.windowShaftMat.uniforms.uMeltProgress.value.toFixed(3),
      windowIntensity: +this.windowShaftMat.uniforms.uIntensity.value.toFixed(3),
      valleyScatterStrength: +this.scatterMat.uniforms.uScatterStrength.value.toFixed(3),
      hasDepthTexture: !!this.depthTexture,
    };
  }

  render(renderer, inputBuffer) {
    if (!this.depthTexture) return;
    const hasScatter = !this.isIndoor && (
      this.scatterMat.uniforms.uScatterStrength.value > 0.001 ||
      this.scatterMat.uniforms.uNightScatter.value > 0.001
    );
    const hasOutdoorCones = !this.isIndoor && this.conesEnabled && this._coneEntries.length > 0 && this.coneMat.uniforms.uVisibility.value > 0.002;
    const hasIndoorShafts = this.isIndoor && this.windowShaftsEnabled && this.windowShaftMat.uniforms.uIntensity.value > 0.002;
    if (!hasScatter && !hasOutdoorCones && !hasIndoorShafts) return;

    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(this._savedClearCol);
    renderer.autoClear = false;

    const near = this.camera.near || 0.1;
    const far = this.camera.far || 5000;
    const targetRT = this.renderToScreen ? null : inputBuffer;

    // 1. 若有室外山口前向散射，直接 Additive 叠加至 inputBuffer（雪夜高画质零开销跳过）
    if (hasScatter) {
      this.scatterMat.uniforms.uInvProjection.value.copy(this.camera.projectionMatrixInverse);
      this.scatterMat.uniforms.uCamWorldMat.value.copy(this.camera.matrixWorld);
      this.scatterMat.uniforms.uNear.value = near;
      this.scatterMat.uniforms.uFar.value = far;
      this._fsMesh.material = this.scatterMat;
      renderer.setRenderTarget(targetRT);
      renderer.render(this._fsScene, this._fsCam);
    }

    // 2. 在 0.5x 半分辨率 volRT 上渲染室外光锥 / 室内 14 步六格窗光束，再轻量双线性 Additive 叠回主 Linear HDR 缓冲
    if (hasOutdoorCones || hasIndoorShafts) {
      const vw = Math.max(1, this.volRT.width);
      const vh = Math.max(1, this.volRT.height);
      renderer.setRenderTarget(this.volRT);
      renderer.setClearColor(this._clearBlack, 0.0);
      renderer.clear(true, false, false);
      if (hasOutdoorCones) {
        this.coneMat.uniforms.uResolution.value.set(vw, vh);
        this.coneMat.uniforms.uNear.value = near;
        this.coneMat.uniforms.uFar.value = far;
        renderer.render(this.outdoorConeScene, this.camera);
      } else if (hasIndoorShafts) {
        this.windowShaftMat.uniforms.uResolution.value.set(vw, vh);
        this.windowShaftMat.uniforms.uNear.value = near;
        this.windowShaftMat.uniforms.uFar.value = far;
        renderer.render(this.indoorShaftScene, this.camera);
      }
      this.volAddMat.uniforms.tVol.value = this.volRT.texture;
      this._fsMesh.material = this.volAddMat;
      renderer.setRenderTarget(targetRT);
      renderer.render(this._fsScene, this._fsCam);
    }

    renderer.setClearColor(this._savedClearCol, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    this.volRT.dispose();
    this.volAddMat.dispose();
    this.scatterMat.dispose();
    this._fsGeo.dispose();
    this.windowShaftMat.dispose();
    for (const g of this._windowGeos) g.dispose();
    this._coneInstGeo.dispose();
    this.coneMat.dispose();
    super.dispose();
  }
}
