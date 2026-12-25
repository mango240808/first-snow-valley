// ── Selective Half-Res Screen-Space Reflections Pass (Phase 5) ───────────────
// 零侵入选择性反射体 G-Buffer + IGN 抖动视空间射线步进 + 二分精修 + 粗糙度感知双边滤波
// 严格运行于 Linear HDR 空间（N8AO 之后、Volumetric / Bloom / AgX 之前），
// 内部 RenderTarget 全程原地复用（setSize），保证三档热切换 0 显存泄漏。

import * as THREE from 'three';
import { Pass } from 'postprocessing';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// ── 1a. 室外流动冰川河水选择性 G-Buffer 着色器（RG: octViewNormal, B: roughness, A: mask）──
const ICE_REFLECTOR_VERT = /* glsl */ `
varying vec3 vWp;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const ICE_REFLECTOR_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWp;
uniform sampler2D uPbrIceNormal;
uniform sampler2D uPbrIceOrm;
uniform sampler2D uWaterNormal;
uniform sampler2D uProcNoise;
uniform sampler2D uSceneDepth;
uniform vec2 uReflectorSize;
uniform vec2 uFullDepthInvSize;
uniform float uTime;
uniform float uNear;
uniform float uFar;
uniform float uR54;
uniform float uR57Water;
uniform float uCinematicOptics;

float r57Meander(float x) {
  return 40.0 * sin(x * 0.0042 + 1.3) + 15.0 * sin(x * 0.0126 + 0.4) + 6.0 * sin(x * 0.031);
}

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
}

vec2 octEncode(vec3 n) {
  n /= (abs(n.x) + abs(n.y) + abs(n.z) + 1e-5);
  if (n.z < 0.0) {
    vec2 s = vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
    n.xy = (1.0 - abs(n.yx)) * s;
  }
  return n.xy * 0.5 + 0.5;
}

void main() {
  vec2 suv = clamp(gl_FragCoord.xy / max(uReflectorSize, vec2(1.0)), vec2(0.001), vec2(0.999));
  // Round 53/54: 2x2 邻域最大深度核 + fwidth 屏幕斜率自适应容差 + 同步 polygonOffset，彻底根治远景水面半分辨率深度误剔断带
  vec2 hpx = uFullDepthInvSize * 0.5;
  float d00 = texture2D(uSceneDepth, clamp(suv - hpx, vec2(0.001), vec2(0.999))).r;
  float d10 = texture2D(uSceneDepth, clamp(suv + vec2(hpx.x, -hpx.y), vec2(0.001), vec2(0.999))).r;
  float d01 = texture2D(uSceneDepth, clamp(suv + vec2(-hpx.x, hpx.y), vec2(0.001), vec2(0.999))).r;
  float d11 = texture2D(uSceneDepth, clamp(suv + hpx, vec2(0.001), vec2(0.999))).r;
  float sceneD = max(max(d00, d10), max(d01, d11));
  float fragLinZ = linearizeDepth(gl_FragCoord.z);
  float sceneLinZ = linearizeDepth(sceneD);
  float dzPx = fwidth(fragLinZ);
  float depthTol = (uR54 > 0.5)
    ? clamp(max(0.22 + fragLinZ * 0.0060, dzPx * 1.85), 0.22, 95.0)
    : clamp(0.16 + fragLinZ * 0.0060, 0.16, 4.8);
  if (fragLinZ > sceneLinZ + depthTol) discard;

  // Round 46/57: 电影级与 waterFrag 100% 同源河道流向 + 阵风镜面斑块 + 3 层法线相位同步
  vec2 p = vWp.xz;
  float dist = length(vWp - cameraPosition);
  float cinWater = clamp((uCinematicOptics - 0.55) / 0.45, 0.0, 1.0) * uR57Water;
  vec3 worldN;
  float rough;
  if (cinWater > 0.01) {
    float mc = r57Meander(p.x);
    vec2 flowCoord = mix(p, vec2(p.x, p.y - mc), cinWater);
    float gust1 = texture2D(uProcNoise, p * 0.011 + vec2(-uTime * 0.0085, -uTime * 0.0022)).r;
    float gust2 = texture2D(uProcNoise, p * 0.024 + vec2(-uTime * 0.014, uTime * 0.004) + vec2(0.37, 0.19)).g;
    float windPatch = smoothstep(0.28, 0.74, gust1 * 0.65 + gust2 * 0.35);
    vec2 wn1 = texture2D(uWaterNormal, flowCoord * vec2(0.055, 0.115) + vec2(-uTime * 0.085, uTime * 0.014)).rg * 2.0 - 1.0;
    vec2 wn2 = texture2D(uWaterNormal, flowCoord * vec2(0.115, 0.215) + vec2(-uTime * 0.135, -uTime * 0.026) + vec2(0.37, 0.61)).rg * 2.0 - 1.0;
    vec2 wSlope = wn1 * 0.68 + wn2 * 0.46;
    if (dist < 105.0) {
      vec2 wn3 = texture2D(uWaterNormal, flowCoord * vec2(0.36, 0.62) + vec2(-uTime * 0.24, uTime * 0.045)).rg * 2.0 - 1.0;
      wSlope += wn3 * (0.48 * mix(0.36, 1.35, windPatch) / (1.0 + dist * 0.028));
    }
    float gustWaveScale = mix(0.76, 1.24, windPatch);
    // 同相位适度低通（0.40 倍率）：让 SSR 倒影波纹与 waterFrag 灵动水波 100% 咬合且远景不碎裂
    float nscale = (0.58 * gustWaveScale * 0.40) / (1.0 + dist * 0.014);
    worldN = normalize(vec3(wSlope.x * nscale, 1.0, wSlope.y * nscale));
    rough = clamp(mix(0.030, 0.155, windPatch) + dist * 0.00016, 0.028, 0.22);
  } else {
    float distFade = smoothstep(520.0, 14.0, dist);
    vec2 wn1 = texture2D(uWaterNormal, p * vec2(0.085, 0.145) + vec2(-uTime * 0.055, uTime * 0.012)).rg * 2.0 - 1.0;
    vec2 wn2 = texture2D(uWaterNormal, p * vec2(0.175, 0.290) + vec2(-uTime * 0.092, -uTime * 0.022)).rg * 2.0 - 1.0;
    vec2 wSlope = (wn1 * 0.65 + wn2 * 0.35) * (0.12 * distFade);
    worldN = normalize(vec3(wSlope.x, 1.0, wSlope.y));
    rough = mix(0.055, 0.11, clamp(dist / 460.0, 0.0, 1.0));
  }
  vec3 viewN = normalize(mat3(viewMatrix) * worldN);

  // Round 54: 废除假色 Fallback 后，SSR 在 85m..280m 丝滑淡出、无缝透出 waterFrag 全程 2000m+ 远山解析反射
  float mask = (uR54 > 0.5)
    ? clamp(smoothstep(280.0, 85.0, dist), 0.0, 1.0)
    : clamp(smoothstep(480.0, 120.0, dist), 0.0, 1.0);
  gl_FragColor = vec4(octEncode(viewN), rough, mask);
}
`;

// ── 1b. 木屋磨损实木地板选择性 G-Buffer 着色器 ───────────────────────────────
const FLOOR_REFLECTOR_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vWorldNormal;
void main() {
  vUv = uv;
  vLocalPos = position;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FLOOR_REFLECTOR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vWorldNormal;
uniform sampler2D uFloorNormal;
uniform sampler2D uFloorOrm;
uniform sampler2D uSceneDepth;
uniform vec2 uReflectorSize;
uniform vec2 uUvRepeat;

vec2 octEncode(vec3 n) {
  n /= (abs(n.x) + abs(n.y) + abs(n.z) + 1e-5);
  if (n.z < 0.0) {
    vec2 s = vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
    n.xy = (1.0 - abs(n.yx)) * s;
  }
  return n.xy * 0.5 + 0.5;
}

void main() {
  // 仅地板顶面参与倒影
  if (vWorldNormal.y < 0.6) discard;
  vec2 suv = clamp(gl_FragCoord.xy / max(uReflectorSize, vec2(1.0)), vec2(0.001), vec2(0.999));
  float sceneD = texture2D(uSceneDepth, suv).r;
  // 被羊毛地毯、茶几、扶手椅、壁炉底座遮挡的地板像素自动剔除
  if (gl_FragCoord.z > sceneD + 0.00055) discard;

  vec2 uvR = vUv * uUvRepeat;
  vec3 nTex = texture2D(uFloorNormal, uvR).rgb * 2.0 - 1.0;
  vec3 orm = texture2D(uFloorOrm, uvR).rgb;

  // 严格复刻 christmas/scene/materials.js 的常走动线磨损粗糙度分布（门口→茶几→壁炉油光）
  vec2 fp = vLocalPos.xz;
  float dEntry = length((fp - vec2(0.0, 1.55)) * vec2(1.15, 0.82));
  float dHearth = length((fp - vec2(-0.35, -1.05)) * vec2(0.85, 1.05));
  float dWalk = length((fp - vec2(-0.15, 0.25)) * vec2(0.68, 0.58));
  float wear = clamp(
    max(
      max(1.0 - smoothstep(0.35, 1.35, dEntry), 1.0 - smoothstep(0.45, 1.55, dHearth)),
      1.0 - smoothstep(0.50, 1.85, dWalk)
    ),
    0.0,
    1.0
  );
  float grooveKeep = smoothstep(0.76, 0.90, orm.g);
  float wornRough = mix(0.80, 0.34, wear);
  float rough = mix(clamp(orm.g * 0.42 + wornRough * 0.62, 0.30, 0.86), 0.92, grooveKeep);

  vec3 worldN = normalize(vec3(nTex.x * 0.36, 1.0, -nTex.y * 0.36));
  vec3 viewN = normalize(mat3(viewMatrix) * worldN);
  // 踩磨油光动线具有清晰柔和的壁炉暖火倒影，墙角与木板暗缝自然压低
  float mask = clamp((0.80 - rough) * 1.85, 0.0, 0.92) * (1.0 - grooveKeep * 0.85);
  gl_FragColor = vec4(octEncode(viewN), rough, mask);
}
`;

// ── 2. 视空间 IGN 抖动射线步进 + 二分精修 + 天空/极光/粒子倒影兜底 ──────────
const SSR_TRACE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tReflector;
uniform mat4 uProjection;
uniform mat4 uInvProjection;
uniform vec2 uTraceSize;
uniform float uMaxSteps;
uniform float uBinarySteps;
uniform float uMaxDist;
uniform float uThickness;
uniform float uFrameJitter;
uniform float uIndoor;
uniform float uMaxRough;
uniform float uR54;
uniform float uR57Water;
uniform float uCinematicOptics;
uniform float uNightEmissive;
uniform vec3 uFallbackSky;
uniform vec3 uFallbackHorizon;

vec3 safeNorm(vec3 v) {
  float l = length(v);
  return l > 1e-5 ? (v / l) : vec3(0.0, 1.0, 0.0);
}
float safePow(float a, float b) {
  return pow(max(a, 1e-4), b);
}
vec3 octDecode(vec2 e) {
  vec2 f = e * 2.0 - 1.0;
  vec3 n = vec3(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
  float t = clamp(-n.z, 0.0, 1.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.y += n.y >= 0.0 ? -t : t;
  return safeNorm(n);
}

float ign(vec2 pixel) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(pixel, magic.xy)));
}

vec3 viewPosFromDepth(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 vp = uInvProjection * ndc;
  return vp.xyz / max(vp.w, 1e-5);
}

vec3 projectToScreen(vec3 vp) {
  vec4 clip = uProjection * vec4(vp, 1.0);
  vec3 ndc = clip.xyz / max(abs(clip.w), 1e-5);
  return vec3(ndc.xy * 0.5 + 0.5, ndc.z * 0.5 + 0.5);
}

vec3 sanitizeHdr(vec3 c, float hi) {
  c.r = (c.r >= 0.0 && c.r <= 1e4) ? min(c.r, hi) : 0.0;
  c.g = (c.g >= 0.0 && c.g <= 1e4) ? min(c.g, hi) : 0.0;
  c.b = (c.b >= 0.0 && c.b <= 1e4) ? min(c.b, hi) : 0.0;
  return c;
}

float edgeVignette(vec2 uv) {
  vec2 d = min(uv, 1.0 - uv);
  float m = min(d.x, d.y);
  return smoothstep(0.0, 0.11, m);
}

void main() {
  vec4 refl = texture2D(tReflector, vUv);
  float mask = refl.a;
  // 非反射像素与高粗糙度区域首行早退，将射线步进严格限制在光滑冰面与木屋常走动线油光地板
  if (mask < 0.01 || refl.b > uMaxRough) {
    gl_FragColor = vec4(0.0);
    return;
  }

  float rawDepth = texture2D(tDepth, vUv).r;
  if (rawDepth >= 0.999992) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 viewPos = viewPosFromDepth(vUv, rawDepth);
  vec3 viewN = octDecode(refl.rg);
  float rough = refl.b;

  vec3 viewDir = safeNorm(viewPos);
  vec3 reflDir = safeNorm(reflect(viewDir, viewN));
  // 防止朝相机背后极度掠射导致的自相交伪影
  if (reflDir.z > 0.65) {
    if (uIndoor < 0.5 && uR54 > 0.5) {
      gl_FragColor = vec4(0.0);
    } else {
      vec3 fb = mix(uFallbackHorizon, uFallbackSky, clamp(reflDir.y * 0.8 + 0.2, 0.0, 1.0));
      gl_FragColor = vec4(fb, 0.18 * mask);
    }
    return;
  }

  float cinWater = (uIndoor < 0.5 && uR57Water > 0.5 && uCinematicOptics > 0.55) ? 1.0 : 0.0;
  // 起点沿法线与反射方向微小偏移防自相交（电影级收紧近距起跳，消除桥墩入水根部 0.5px 亮缝）
  vec3 rayStart = viewPos
    + viewN * (uIndoor > 0.5 ? 0.018 : (cinWater > 0.5 ? 0.028 : 0.065))
    + reflDir * (uIndoor > 0.5 ? 0.015 : (cinWater > 0.5 ? 0.022 : 0.05));
  float jitter = ign(gl_FragCoord.xy + vec2(uFrameJitter * 13.7, uFrameJitter * 7.3));

  int steps = int(uMaxSteps);
  int binSteps = int(uBinarySteps);
  float hit = 0.0;
  float hitT = 999.0;
  vec2 hitUv = vec2(0.0);
  float hitConfidence = 0.0;

  // 非线性步进：近景细密捕获桥栏/桥墩根部/壁炉，远景加速覆盖雪山、河心圣诞树、极光与高空烟花
  float prevT = 0.0;
  vec3 prevPos = rayStart;
  float bestSkyHit = 0.0;
  vec2 bestSkyUv = vec2(0.0);
  float bestEmissiveLuma = 0.0;
  vec3 bestEmissiveCol = vec3(0.0);
  float bestEmissiveEdge = 0.0;

  for (int i = 0; i < 48; i++) {
    if (i >= steps) break;
    float f0 = (float(i) + (cinWater > 0.5 ? 0.14 : 0.25) + (cinWater > 0.5 ? 0.86 : 0.75) * jitter) / max(uMaxSteps, 1.0);
    // 室内偏线性、室外二次曲线加速；电影级加密中近景采样捕获木桥栏杆/灯柱/岸树
    float linearMix = uIndoor > 0.5 ? 0.55 : (cinWater > 0.5 ? 0.14 : 0.22);
    float curT = uMaxDist * mix(f0 * f0, f0, linearMix);
    vec3 curPos = rayStart + reflDir * curT;
    if (curPos.z >= -0.08) break;

    vec3 scr = projectToScreen(curPos);
    if (scr.x < 0.001 || scr.x > 0.999 || scr.y < 0.001 || scr.y > 0.999) {
      break;
    }

    // 室外捕获 depthWrite=false 的透明高亮发光体（河心粒子圣诞树、绽放烟花、青绿极光）
    // Round 54: 步进循环内精简为单次硬件纹理采样（砍 75% 循环带宽，并仅在夜晚/暮色启用）
    if (uIndoor < 0.5 && scr.y > vUv.y + 0.008 && (uR54 < 0.5 || uNightEmissive > 0.02)) {
      vec3 scCol;
      if (uR54 > 0.5) {
        scCol = sanitizeHdr(texture2D(tColor, scr.xy).rgb, 10.0);
      } else {
        vec2 px = 1.6 / max(uTraceSize, vec2(1.0));
        vec3 c0 = sanitizeHdr(texture2D(tColor, scr.xy).rgb, 10.0);
        vec3 c1 = sanitizeHdr(texture2D(tColor, clamp(scr.xy + vec2(px.x, 0.0), vec2(0.002), vec2(0.998))).rgb, 10.0);
        vec3 c2 = sanitizeHdr(texture2D(tColor, clamp(scr.xy + vec2(0.0, px.y), vec2(0.002), vec2(0.998))).rgb, 10.0);
        vec3 c3 = sanitizeHdr(texture2D(tColor, clamp(scr.xy - vec2(px.x, 0.0), vec2(0.002), vec2(0.998))).rgb, 10.0);
        scCol = max(max(c0, c1), max(c2, c3)) * 0.72 + c0 * 0.28;
      }
      float scLum = dot(scCol, vec3(0.2126, 0.7152, 0.0722));
      float sat = max(scCol.r, max(scCol.g, scCol.b)) - min(scCol.r, min(scCol.g, scCol.b));
      float score = scLum + sat * 0.85;
      if (score > bestEmissiveLuma && (scLum > 0.16 || sat > 0.12)) {
        bestEmissiveLuma = score;
        bestEmissiveCol = scCol;
        bestEmissiveEdge = edgeVignette(scr.xy);
      }
    }

    float sampleD = texture2D(tDepth, scr.xy).r;
    if (sampleD >= 0.999985) {
      bestSkyHit = 1.0;
      bestSkyUv = scr.xy;
      prevT = curT;
      prevPos = curPos;
      continue;
    }

    vec3 sampleVp = viewPosFromDepth(scr.xy, sampleD);
    // View-Space 朝 -Z：sampleVp.z >= curPos.z 表示射线穿入几何体后方
    float depthDelta = sampleVp.z - curPos.z;
    float adaptiveThick = uThickness * (1.0 + abs(curPos.z) * (uIndoor > 0.5 ? 0.16 : 0.045));

    // 室外防冰面自相交守卫：电影级放行 0.18m~1.2m 的垂直桥墩根部命中，同时严防踩中水平水面自身
    bool selfIce = false;
    if (uIndoor < 0.5) {
      float minSelfT = (cinWater > 0.5) ? 0.18 : 1.2;
      float selfYTol = (cinWater > 0.5) ? 0.75 : 1.2;
      if (curT < minSelfT) {
        selfIce = true;
      } else if (texture2D(tReflector, scr.xy).a > 0.12 && abs(sampleVp.y - viewPos.y) < selfYTol) {
        selfIce = true;
      }
    }

    if (!selfIce && depthDelta > 0.0 && depthDelta < adaptiveThick) {
      // 二分精修定位精准交点，彻底消除阶梯与漏采样
      vec3 lo = prevPos;
      vec3 hi = curPos;
      vec2 refUv = scr.xy;
      for (int b = 0; b < 8; b++) {
        if (b >= binSteps) break;
        vec3 mid = 0.5 * (lo + hi);
        vec3 ms = projectToScreen(mid);
        if (ms.x < 0.001 || ms.x > 0.999 || ms.y < 0.001 || ms.y > 0.999) break;
        float md = texture2D(tDepth, ms.xy).r;
        vec3 mvp = viewPosFromDepth(ms.xy, md);
        if (mvp.z >= mid.z) {
          hi = mid;
          refUv = ms.xy;
        } else {
          lo = mid;
        }
      }
      // 防止命中自身反射面同高处导致回采自身
      float refD = texture2D(tDepth, refUv).r;
      vec3 refVp = viewPosFromDepth(refUv, refD);
      float finalDelta = abs(refVp.z - hi.z);
      bool refIsSelfIce = (uIndoor < 0.5 && texture2D(tReflector, refUv).a > 0.12 && abs(refVp.y - viewPos.y) < 1.2);
      if (!refIsSelfIce && finalDelta < adaptiveThick * 1.15) {
        hit = 1.0;
        hitT = curT;
        hitUv = refUv;
        float distFade = 1.0 - smoothstep(0.68, 1.0, curT / max(uMaxDist, 1.0));
        float edge = edgeVignette(hitUv);
        float facingFade = 1.0 - smoothstep(0.15, 0.72, reflDir.z);
        hitConfidence = clamp(edge * distFade * facingFade, 0.0, 1.0);
        break;
      }
    }
    prevT = curT;
    prevPos = curPos;
  }

  vec3 fallbackCol = mix(uFallbackHorizon, uFallbackSky, clamp(reflDir.y * 0.95 + 0.15, 0.0, 1.0));

  // 室外：对未被近景实体（木桥/桥墩 < 26m）遮挡的反射射线，沿精确反射方向做 GGX 微面元锥形发光体集光
  // Round 54: 仅在夜晚/暮色或烟花点亮时执行（正午直接跳过），且采样核由 9-tap 收紧为 5-tap 旋转菱形核（减 45%~100% 带宽）
  vec3 emissiveGather = vec3(0.0);
  float emissiveConf = 0.0;
  if (uIndoor < 0.5 && hitT > 26.0 && (uR54 < 0.5 || uNightEmissive > 0.02)) {
    float dLayers[3];
    dLayers[0] = 44.0;   // 河心粒子圣诞树距离段
    dLayers[1] = 104.0;  // 5 朵绽放高空烟花距离段
    dLayers[2] = 280.0;  // 远景极光与天穹段
    vec2 px = 1.0 / max(uTraceSize, vec2(1.0));
    int tapCount = (uR54 > 0.5) ? 5 : 9;
    for (int k = 0; k < 3; k++) {
      if (hit > 0.5 && dLayers[k] > hitT + 14.0) continue;
      vec3 pFar = rayStart + reflDir * dLayers[k];
      if (pFar.z >= -0.5) continue;
      vec3 fScr = projectToScreen(pFar);
      if (fScr.x <= 0.015 || fScr.x >= 0.985 || fScr.y <= vUv.y + 0.015 || fScr.y >= 0.985) continue;
      float eEdge = edgeVignette(fScr.xy);
      if (k == 2) {
        if (uR54 > 0.5) continue; // R54 远景天空极光由 waterFrag 全程精确解析渲染，绝不重复抓屏制造色差
        float fD = texture2D(tDepth, fScr.xy).r;
        if (bestSkyHit > 0.5 || fD > 0.88) {
          vec3 skyC = sanitizeHdr(texture2D(tColor, fScr.xy).rgb, 9.0);
          emissiveGather = max(emissiveGather, skyC);
          emissiveConf = max(emissiveConf, eEdge * 0.85);
        }
        continue;
      }
      float rad = k == 0 ? 3.2 : 5.2;
      vec3 peak = vec3(0.0);
      vec3 avgBright = vec3(0.0);
      float wBright = 0.0;
      for (int j = 0; j < 9; j++) {
        if (j >= tapCount) break;
        vec2 off = vec2(0.0);
        if (j == 1) off = vec2(rad, 0.0);
        else if (j == 2) off = vec2(-rad, 0.0);
        else if (j == 3) off = vec2(0.0, rad * 1.35);
        else if (j == 4) off = vec2(0.0, -rad * 1.35);
        else if (j == 5) off = vec2(rad * 0.72, rad * 0.95);
        else if (j == 6) off = vec2(-rad * 0.72, rad * 0.95);
        else if (j == 7) off = vec2(rad * 0.72, -rad * 0.95);
        else if (j == 8) off = vec2(-rad * 0.72, -rad * 0.95);
        vec2 suv = clamp(fScr.xy + off * px, vec2(0.002), vec2(0.998));
        vec3 sc = sanitizeHdr(texture2D(tColor, suv).rgb, 5.5);
        float sl = dot(sc, vec3(0.2126, 0.7152, 0.0722));
        float sat = max(sc.r, max(sc.g, sc.b)) - min(sc.r, min(sc.g, sc.b));
        float emW = smoothstep(0.26, 0.72, sl + sat * 1.45) * smoothstep(0.08, 0.24, sat);
        if (emW > 0.02) {
          peak = max(peak, sc * emW);
          avgBright += sc * emW;
          wBright += emW;
        }
      }
      if (wBright > 0.04) {
        vec3 layerCol = mix(avgBright / max(wBright, 1e-4), peak, 0.52) * (k == 0 ? 1.05 : 1.18);
        emissiveGather = max(emissiveGather, layerCol);
        emissiveConf = max(emissiveConf, clamp(eEdge * (0.55 + 0.45 * min(wBright * 0.35, 1.0)), 0.0, 1.0));
      }
    }
    if (bestEmissiveLuma > 0.22) {
      emissiveGather = max(emissiveGather, bestEmissiveCol * 1.05);
      emissiveConf = max(emissiveConf, bestEmissiveEdge * 0.85);
    }
  }

  if (hit > 0.5) {
    vec3 hitCol = sanitizeHdr(texture2D(tColor, hitUv).rgb, 10.0);
    if (uIndoor < 0.5 && emissiveConf > 0.02) {
      hitCol = max(hitCol, emissiveGather);
    }
    if (uIndoor < 0.5 && uR54 > 0.5) {
      // Round 54: 室外绝不混入静态假色 Fallback，纯按真实置信度输出，未命中自然透出 waterFrag 全程解析倒影，0 色差断层！
      float conf = clamp(max(hitConfidence, emissiveConf), 0.0, 1.0);
      gl_FragColor = vec4(sanitizeHdr(hitCol, 10.0), conf);
    } else {
      vec3 blended = mix(fallbackCol, hitCol, max(hitConfidence, emissiveConf));
      gl_FragColor = vec4(sanitizeHdr(blended, 10.0), clamp(0.42 + 0.58 * max(hitConfidence, emissiveConf), 0.0, 1.0));
    }
    return;
  }

  if (uIndoor < 0.5 && emissiveConf > 0.02) {
    if (uR54 > 0.5) {
      gl_FragColor = vec4(sanitizeHdr(emissiveGather, 10.0), clamp(emissiveConf * 0.92, 0.0, 0.96));
    } else {
      vec3 outCol = mix(fallbackCol, emissiveGather, clamp(emissiveConf * 0.96, 0.0, 0.98));
      gl_FragColor = vec4(sanitizeHdr(outCol, 10.0), clamp(0.48 + 0.52 * emissiveConf, 0.0, 1.0));
    }
    return;
  }

  // Round 54: 室外越界/未命中输出透明 alpha=0，100% 无缝交还给 waterFrag 全程解析远山+极光反射（室内保持原暖木兜底）
  if (uIndoor < 0.5 && uR54 > 0.5) {
    gl_FragColor = vec4(0.0);
  } else {
    gl_FragColor = vec4(sanitizeHdr(fallbackCol, 10.0), uIndoor > 0.5 ? 0.12 : 0.24);
  }
}
`;

// ── 3. 深度与粗糙度感知的可分离双边模糊 ─────────────────────────────────────
const SSR_BLUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tInput;
uniform sampler2D tReflector;
uniform sampler2D tDepth;
uniform vec2 uTexelDir;
uniform float uPassRadius;
uniform float uR54;

vec3 safeNorm(vec3 v) {
  float l = length(v);
  return l > 1e-5 ? (v / l) : vec3(0.0, 1.0, 0.0);
}
float safePow(float a, float b) {
  return pow(max(a, 1e-4), b);
}
vec3 sanitizeHdr(vec3 c, float hi) {
  c.r = (c.r >= 0.0 && c.r <= 1e4) ? min(c.r, hi) : 0.0;
  c.g = (c.g >= 0.0 && c.g <= 1e4) ? min(c.g, hi) : 0.0;
  c.b = (c.b >= 0.0 && c.b <= 1e4) ? min(c.b, hi) : 0.0;
  return c;
}
vec3 octDecode(vec2 e) {
  vec2 f = e * 2.0 - 1.0;
  vec3 n = vec3(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
  float t = clamp(-n.z, 0.0, 1.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.y += n.y >= 0.0 ? -t : t;
  return safeNorm(n);
}

void main() {
  vec4 cRefl = texture2D(tReflector, vUv);
  if (cRefl.a < 0.01) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec4 center = texture2D(tInput, vUv);
  center.rgb = sanitizeHdr(center.rgb, 10.0);
  center.a = (center.a >= 0.0 && center.a <= 1.0) ? center.a : 0.0;
  float rough = clamp(cRefl.b, 0.04, 0.95);
  float cDepth = texture2D(tDepth, vUv).r;
  vec3 cNorm = octDecode(cRefl.rg);

  // 粗糙度越高模糊核越宽（光洁深黑冰近镜面清脆锐利，微霜冰与磨损实木地板柔和拉丝）
  float spread = mix(0.35, 3.6, rough * rough) * uPassRadius;
  vec2 stepUv = uTexelDir * spread;

  // Round 54: 5-tap 预乘 Alpha 分离双边滤波核（省 50% 纹理采样且未命中透明像素绝不把命中边缘染黑）
  if (uR54 > 0.5) {
    float cW = 0.36;
    vec3 rgbSum = center.rgb * (cW * center.a);
    float rgbW = cW * center.a;
    float aSum = center.a * cW;
    float aW = cW;
    float w2[2];
    w2[0] = 0.22;
    w2[1] = 0.10;
    for (int i = 1; i <= 2; i++) {
      float fi = float(i);
      float gw = w2[i - 1];
      for (int s = -1; s <= 1; s += 2) {
        vec2 uv = clamp(vUv + stepUv * (fi * float(s)), vec2(0.001), vec2(0.999));
        vec4 nRefl = texture2D(tReflector, uv);
        if (nRefl.a < 0.01) continue;
        float nDepth = texture2D(tDepth, uv).r;
        vec3 nNorm = octDecode(nRefl.rg);
        float depthW = exp(-min(abs(cDepth - nDepth) * 650.0, 20.0));
        float normW = safePow(clamp(dot(cNorm, nNorm), 0.0, 1.0), 6.0);
        float w = gw * depthW * normW * clamp(nRefl.a, 0.0, 1.0);
        vec4 smp = texture2D(tInput, uv);
        smp.rgb = sanitizeHdr(smp.rgb, 10.0);
        smp.a = (smp.a >= 0.0 && smp.a <= 1.0) ? smp.a : 0.0;
        rgbSum += smp.rgb * (w * smp.a);
        rgbW += w * smp.a;
        aSum += smp.a * w;
        aW += w;
      }
    }
    vec3 outRgb = rgbW > 1e-4 ? (rgbSum / rgbW) : vec3(0.0);
    float outA = clamp(aSum / max(aW, 1e-4), 0.0, 1.0);
    gl_FragColor = vec4(sanitizeHdr(outRgb, 10.0), outA);
    return;
  }

  vec4 sum = center * 0.28;
  float wSum = 0.28;

  // 9-tap 对称双边滤波核
  float weights[4];
  weights[0] = 0.21;
  weights[1] = 0.15;
  weights[2] = 0.09;
  weights[3] = 0.05;

  for (int i = 1; i <= 4; i++) {
    float fi = float(i);
    float gw = weights[i - 1];
    for (int s = -1; s <= 1; s += 2) {
      vec2 uv = clamp(vUv + stepUv * (fi * float(s)), vec2(0.001), vec2(0.999));
      vec4 nRefl = texture2D(tReflector, uv);
      if (nRefl.a < 0.01) continue;
      float nDepth = texture2D(tDepth, uv).r;
      vec3 nNorm = octDecode(nRefl.rg);
      float depthW = exp(-min(abs(cDepth - nDepth) * 650.0, 20.0));
      float normW = safePow(clamp(dot(cNorm, nNorm), 0.0, 1.0), 6.0);
      float roughW = exp(-min(abs(rough - nRefl.b) * 8.0, 20.0));
      float w = gw * depthW * normW * roughW * clamp(nRefl.a, 0.0, 1.0);
      vec4 smp = texture2D(tInput, uv);
      smp.rgb = sanitizeHdr(smp.rgb, 10.0);
      smp.a = (smp.a >= 0.0 && smp.a <= 1.0) ? smp.a : 0.0;
      sum += smp * w;
      wSum += w;
    }
  }

  vec4 outVal = sum / max(wSum, 1e-4);
  gl_FragColor = vec4(sanitizeHdr(outVal.rgb, 10.0), clamp(outVal.a, 0.0, 1.0));
}
`;

// ── 3.5 Round 57: 电影级时域重投影 + 3x3 邻域防鬼影稳噪（消除半分辨率静态抖动颗粒）──
const SSR_TEMPORAL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tCurr;
uniform sampler2D tHistory;
uniform sampler2D tReflector;
uniform sampler2D tDepth;
uniform mat4 uInvProjection;
uniform mat4 uCamWorldMat;
uniform mat4 uPrevViewProj;
uniform vec2 uInvSize;
uniform float uTemporalBlend;
uniform float uHistoryValid;

vec3 sanitizeHdr(vec3 c, float hi) {
  c.r = (c.r >= 0.0 && c.r <= 1e4) ? min(c.r, hi) : 0.0;
  c.g = (c.g >= 0.0 && c.g <= 1e4) ? min(c.g, hi) : 0.0;
  c.b = (c.b >= 0.0 && c.b <= 1e4) ? min(c.b, hi) : 0.0;
  return c;
}

vec3 viewPosFromDepth(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 vp = uInvProjection * ndc;
  return vp.xyz / max(abs(vp.w), 1e-5);
}

void main() {
  vec4 curr = texture2D(tCurr, vUv);
  curr.rgb = sanitizeHdr(curr.rgb, 10.0);
  curr.a = clamp(curr.a, 0.0, 1.0);

  vec4 refl = texture2D(tReflector, vUv);
  if (refl.a < 0.01 || uHistoryValid < 0.5 || uTemporalBlend <= 0.005) {
    gl_FragColor = curr;
    return;
  }

  float rawDepth = texture2D(tDepth, vUv).r;
  if (rawDepth >= 0.99999) {
    gl_FragColor = curr;
    return;
  }

  vec3 viewPos = viewPosFromDepth(vUv, rawDepth);
  vec4 worldPos = uCamWorldMat * vec4(viewPos, 1.0);
  vec4 prevClip = uPrevViewProj * worldPos;
  if (prevClip.w <= 1e-4) {
    gl_FragColor = curr;
    return;
  }
  vec2 prevUv = (prevClip.xy / prevClip.w) * 0.5 + 0.5;
  if (prevUv.x < 0.004 || prevUv.x > 0.996 || prevUv.y < 0.004 || prevUv.y > 0.996) {
    gl_FragColor = curr;
    return;
  }

  // 3x3 邻域 AABB 夹紧（彻底防止水波流动/烟花/旋转树拖影鬼影）
  vec4 nMin = curr;
  vec4 nMax = curr;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      if (dx == 0 && dy == 0) continue;
      vec2 suv = clamp(vUv + vec2(float(dx), float(dy)) * uInvSize, vec2(0.001), vec2(0.999));
      vec4 smp = texture2D(tCurr, suv);
      smp.rgb = sanitizeHdr(smp.rgb, 10.0);
      smp.a = clamp(smp.a, 0.0, 1.0);
      nMin = min(nMin, smp);
      nMax = max(nMax, smp);
    }
  }

  vec4 hist = texture2D(tHistory, prevUv);
  hist.rgb = sanitizeHdr(hist.rgb, 10.0);
  hist.a = clamp(hist.a, 0.0, 1.0);
  vec4 clampedHist = clamp(hist, nMin, nMax);

  // 屏幕位移越大越偏向当前帧，静止或缓移时拉满平滑稳噪
  float velPx = length((vUv - prevUv) / max(uInvSize, vec2(1e-5)));
  float velFade = exp(-velPx * 0.14);
  float w = clamp(uTemporalBlend * velFade, 0.0, 0.78);
  vec4 outCol = mix(curr, clampedHist, w);
  gl_FragColor = vec4(sanitizeHdr(outCol.rgb, 10.0), clamp(outCol.a, 0.0, 1.0));
}
`;

// ── 4. Linear HDR 物理菲涅尔能量守恒合成 ─────────────────────────────────────
const SSR_COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tScene;
uniform sampler2D tSSR;
uniform sampler2D tReflector;
uniform sampler2D tDepth;
uniform mat4 uInvProjection;
uniform mat4 uCamWorldMat;
uniform float uWaterY;
uniform float uIndoor;
uniform float uIntensity;
uniform float uIndirectBounce;
uniform float uR54;
uniform float uR57Water;
uniform float uCinematicOptics;

vec3 safeNorm(vec3 v) {
  float l = length(v);
  return l > 1e-5 ? (v / l) : vec3(0.0, 1.0, 0.0);
}
float safePow(float a, float b) {
  return pow(max(a, 1e-4), b);
}
vec3 sanitizeHdr(vec3 c, float hi) {
  c.r = (c.r >= 0.0 && c.r <= 1e4) ? min(c.r, hi) : 0.0;
  c.g = (c.g >= 0.0 && c.g <= 1e4) ? min(c.g, hi) : 0.0;
  c.b = (c.b >= 0.0 && c.b <= 1e4) ? min(c.b, hi) : 0.0;
  return c;
}
vec3 octDecode(vec2 e) {
  vec2 f = e * 2.0 - 1.0;
  vec3 n = vec3(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
  float t = clamp(-n.z, 0.0, 1.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.y += n.y >= 0.0 ? -t : t;
  return safeNorm(n);
}

vec3 viewPosFromDepth(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 vp = uInvProjection * ndc;
  return vp.xyz / max(abs(vp.w), 1e-5);
}

void main() {
  vec4 base = texture2D(tScene, vUv);
  base.rgb = sanitizeHdr(base.rgb, 14.0);
  vec4 refl = texture2D(tReflector, vUv);
  float mask = clamp(refl.a, 0.0, 1.0);
  if (mask < 0.01 || uIntensity <= 0.001) {
    gl_FragColor = vec4(base.rgb, 1.0);
    return;
  }

  float rawDepth = texture2D(tDepth, vUv).r;
  if (rawDepth >= 0.999992) {
    gl_FragColor = vec4(base.rgb, 1.0);
    return;
  }

  vec4 ssr = texture2D(tSSR, vUv);
  ssr.rgb = sanitizeHdr(ssr.rgb, 10.0);
  ssr.a = (ssr.a >= 0.0 && ssr.a <= 1.0) ? ssr.a : 0.0;
  if (uIndoor < 0.5 && uR54 > 0.5 && ssr.a < 0.005) {
    gl_FragColor = vec4(base.rgb, 1.0);
    return;
  }
  vec3 viewPos = viewPosFromDepth(vUv, rawDepth);
  if (uIndoor < 0.5) {
    vec3 worldPos = (uCamWorldMat * vec4(viewPos, 1.0)).xyz;
    float linZ = max(-viewPos.z, 0.1);
    float yTolHi = 0.22 + linZ * 0.0048;
    float yTolLo = 0.04 + linZ * 0.0014;
    float waterBand = smoothstep(yTolHi, yTolLo, abs(worldPos.y - uWaterY));
    waterBand = (uR54 > 0.5)
      ? mix(waterBand, 1.0, smoothstep(55.0, 120.0, linZ))
      : mix(waterBand, 1.0, smoothstep(140.0, 290.0, linZ) * 0.85);
    mask *= waterBand;
    if (mask < 0.01) {
      gl_FragColor = vec4(base.rgb, 1.0);
      return;
    }
  }
  vec3 viewN = octDecode(refl.rg);
  float rough = clamp(refl.b, 0.04, 0.95);

  float ndv = clamp(dot(viewN, safeNorm(-viewPos)), 0.0, 1.0);
  float cinWater = (uIndoor < 0.5 && uR57Water > 0.5 && uCinematicOptics > 0.55) ? 1.0 : 0.0;
  float f0 = uIndoor > 0.5 ? 0.042 : (cinWater > 0.5 ? 0.020 : 0.045);
  float fresnel = f0 + (1.0 - f0) * safePow(1.0 - ndv, 5.0);
  float glossSq = (1.0 - rough) * (1.0 - rough);

  // 室外冰面在低俯角与雪夜呈现清晰璀璨的雪山/极光/圣诞树/烟花倒影；室内实木地板（已验收 PASS）保持原样
  vec3 col;
  if (uIndoor > 0.5) {
    float envBoost = 1.55;
    float ssrWeight = clamp((fresnel * 1.55 + 0.18) * glossSq * mask * ssr.a * envBoost * uIntensity, 0.0, 0.54);
    col = mix(base.rgb, max(ssr.rgb, base.rgb * 0.34), ssrWeight);
    if (uIndirectBounce > 0.001) {
      col += ssr.rgb * (uIndirectBounce * 0.22 * mask * ssr.a * (1.0 - rough * 0.50));
    }
  } else if (cinWater > 0.5) {
    // Round 57: 物理 F0=0.02 能量守恒合成（俯视清澈见底、掠射角镜面拉满、彻底根除夜间双叠死白过曝）
    float ssrWeight = clamp((fresnel * 1.08 + 0.055) * glossSq * mask * ssr.a * uIntensity, 0.0, 0.86);
    col = mix(base.rgb, ssr.rgb, ssrWeight);
    float hiLum = max(0.0, dot(ssr.rgb, vec3(0.2126, 0.7152, 0.0722)) - 0.38);
    float hiSat = max(ssr.r, max(ssr.g, ssr.b)) - min(ssr.r, min(ssr.g, ssr.b));
    col += ssr.rgb * clamp((hiLum * 0.075 * smoothstep(0.06, 0.24, hiSat) + hiSat * 0.11), 0.0, 0.20) * glossSq * mask * ssr.a * uIntensity;
    if (uIndirectBounce > 0.001) {
      col += ssr.rgb * (uIndirectBounce * 0.045 * mask * ssr.a * (1.0 - rough * 0.65));
    }
  } else {
    float ssrWeight = (uR54 > 0.5)
      ? clamp((fresnel * 1.32 + 0.24) * glossSq * mask * ssr.a * 1.05 * uIntensity, 0.0, 0.80)
      : clamp((fresnel * 1.40 + 0.28) * glossSq * mask * ssr.a * 1.18 * uIntensity, 0.0, 0.84);
    vec3 ssrEnergy = ssr.rgb * (uR54 > 0.5 ? 1.0 : 1.12);
    col = (uR54 > 0.5)
      ? mix(base.rgb, ssrEnergy, ssrWeight)
      : mix(base.rgb, max(ssrEnergy, base.rgb * 0.24), ssrWeight);
    // 保留高光发光体（圣诞树星尘、烟花、极光）在流动河水上的线性 HDR 镜面彩光，抑制无色白噪点
    float hiLum = max(0.0, dot(ssr.rgb, vec3(0.2126, 0.7152, 0.0722)) - 0.30);
    float hiSat = max(ssr.r, max(ssr.g, ssr.b)) - min(ssr.r, min(ssr.g, ssr.b));
    col += ssr.rgb * clamp((hiLum * 0.14 * smoothstep(0.05, 0.22, hiSat) + hiSat * 0.22), 0.0, 0.42) * glossSq * mask * ssr.a * uIntensity;
    if (uIndirectBounce > 0.001) {
      col += ssr.rgb * (uIndirectBounce * 0.18 * mask * ssr.a * (1.0 - rough * 0.55));
    }
  }
  gl_FragColor = vec4(sanitizeHdr(col, 14.0), 1.0);
}
`;

export class SSRPass extends Pass {
  constructor(scene, camera, { pbrSuite = null, waterNormalTex = null, procNoiseTex = null } = {}) {
    super('SSRPass');
    this.scene = scene;
    this.camera = camera;
    this.needsDepthTexture = true;
    this.needsSwap = true;
    this.depthTexture = null;

    this.fullWidth = Math.max(1, window.innerWidth);
    this.fullHeight = Math.max(1, window.innerHeight);
    this.scale = 0.5;
    this.blurPasses = 1;
    this.temporalBlend = 0.0;
    this.r57WaterEnabled = 1.0;
    this.cinematicOptics = 0.35;
    this.isIndoor = false;
    this.frameIndex = 0;
    this._historyIndex = 0;
    this._hasHistory = false;
    this._prevViewProj = new THREE.Matrix4();
    this._curViewProj = new THREE.Matrix4();
    this._prevCamPos = new THREE.Vector3(1e9, 1e9, 1e9);

    // 反射体引用表（室外与室内严格隔离）
    this.outdoorReflectors = [];
    this.indoorReflectors = [];

    const rtOpts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    const w = Math.max(1, Math.floor(this.fullWidth * this.scale));
    const h = Math.max(1, Math.floor(this.fullHeight * this.scale));

    // 常驻复用 RT：全程 setSize 调整尺寸，绝不重新分配造成显存泄漏（含 Round 57 双乒乓时域历史 RT）
    this.reflectorRT = new THREE.WebGLRenderTarget(w, h, {
      ...rtOpts,
      depthBuffer: true, // 保证多个反射体前后正确遮挡
    });
    this.traceRT = new THREE.WebGLRenderTarget(w, h, rtOpts);
    this.blurRTA = new THREE.WebGLRenderTarget(w, h, rtOpts);
    this.blurRTB = new THREE.WebGLRenderTarget(w, h, rtOpts);
    this.historyRTA = new THREE.WebGLRenderTarget(w, h, rtOpts);
    this.historyRTB = new THREE.WebGLRenderTarget(w, h, rtOpts);

    // 1x1 占位白/平法线贴图用于缺省安全保护
    const flatN = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    flatN.colorSpace = THREE.NoColorSpace;
    flatN.needsUpdate = true;
    const flatOrm = new THREE.DataTexture(new Uint8Array([255, 100, 0, 255]), 1, 1);
    flatOrm.colorSpace = THREE.NoColorSpace;
    flatOrm.needsUpdate = true;
    this._fallbackNormal = flatN;
    this._fallbackOrm = flatOrm;

    this.iceReflectorMat = new THREE.ShaderMaterial({
      vertexShader: ICE_REFLECTOR_VERT,
      fragmentShader: ICE_REFLECTOR_FRAG,
      uniforms: {
        uPbrIceNormal: { value: pbrSuite?.ice?.normal_gl || flatN },
        uPbrIceOrm: { value: pbrSuite?.ice?.orm || flatOrm },
        uWaterNormal: { value: waterNormalTex || pbrSuite?.ice?.normal_gl || flatN },
        uProcNoise: { value: procNoiseTex || flatOrm },
        uSceneDepth: { value: null },
        uReflectorSize: { value: new THREE.Vector2(w, h) },
        uFullDepthInvSize: { value: new THREE.Vector2(1 / this.fullWidth, 1 / this.fullHeight) },
        uTime: { value: 0.0 },
        uNear: { value: camera.near || 0.1 },
        uFar: { value: camera.far || 5000 },
        uR54: { value: 1.0 },
        uR57Water: { value: 1.0 },
        uCinematicOptics: { value: 0.35 },
      },
      depthTest: true,
      depthWrite: true,
      transparent: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.floorReflectorMat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_REFLECTOR_VERT,
      fragmentShader: FLOOR_REFLECTOR_FRAG,
      uniforms: {
        uFloorNormal: { value: pbrSuite?.wood_floor?.normal_gl || flatN },
        uFloorOrm: { value: pbrSuite?.wood_floor?.orm || flatOrm },
        uSceneDepth: { value: null },
        uReflectorSize: { value: new THREE.Vector2(w, h) },
        uUvRepeat: { value: new THREE.Vector2(2.8, 2.2) },
      },
      depthTest: true,
      depthWrite: true,
      transparent: false,
    });

    // 选择性反射体独立渲染小场景（只挂代理/或直接临时替换单网格材质用独立 Scene 渲染，0 污染主 Scene）
    this._reflScene = new THREE.Scene();
    this._reflProxies = new Map();

    this.traceMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: SSR_TRACE_FRAG,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        tReflector: { value: this.reflectorRT.texture },
        uProjection: { value: new THREE.Matrix4() },
        uInvProjection: { value: new THREE.Matrix4() },
        uTraceSize: { value: new THREE.Vector2(w, h) },
        uMaxSteps: { value: 24 },
        uBinarySteps: { value: 4 },
        uMaxDist: { value: 115.0 },
        uThickness: { value: 0.55 },
        uFrameJitter: { value: 0.0 },
        uIndoor: { value: 0.0 },
        uMaxRough: { value: 0.62 },
        uR54: { value: 1.0 },
        uR57Water: { value: 1.0 },
        uCinematicOptics: { value: 0.35 },
        uNightEmissive: { value: 1.0 },
        uFallbackSky: { value: new THREE.Color(0x09162d) },
        uFallbackHorizon: { value: new THREE.Color(0x162b4c) },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: SSR_BLUR_FRAG,
      uniforms: {
        tInput: { value: null },
        tReflector: { value: this.reflectorRT.texture },
        tDepth: { value: null },
        uTexelDir: { value: new THREE.Vector2(1 / w, 0) },
        uPassRadius: { value: 1.0 },
        uR54: { value: 1.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.temporalMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: SSR_TEMPORAL_FRAG,
      uniforms: {
        tCurr: { value: null },
        tHistory: { value: this.historyRTA.texture },
        tReflector: { value: this.reflectorRT.texture },
        tDepth: { value: null },
        uInvProjection: { value: new THREE.Matrix4() },
        uCamWorldMat: { value: new THREE.Matrix4() },
        uPrevViewProj: { value: new THREE.Matrix4() },
        uInvSize: { value: new THREE.Vector2(1 / w, 1 / h) },
        uTemporalBlend: { value: 0.0 },
        uHistoryValid: { value: 0.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: SSR_COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tSSR: { value: this.traceRT.texture },
        tReflector: { value: this.reflectorRT.texture },
        tDepth: { value: null },
        uInvProjection: { value: new THREE.Matrix4() },
        uCamWorldMat: { value: new THREE.Matrix4() },
        uWaterY: { value: 0.0 },
        uIndoor: { value: 0.0 },
        uIntensity: { value: 1.0 },
        uIndirectBounce: { value: 0.0 },
        uR54: { value: 1.0 },
        uR57Water: { value: 1.0 },
        uCinematicOptics: { value: 0.35 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this._fsGeo = new THREE.PlaneGeometry(2, 2);
    this._fsMesh = new THREE.Mesh(this._fsGeo, this.traceMat);
    this._fsMesh.frustumCulled = false;
    this._fsScene = new THREE.Scene();
    this._fsScene.add(this._fsMesh);
    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._clearCol = new THREE.Color(0x000000);
    this._savedClearCol = new THREE.Color();
    this._camFwd = new THREE.Vector3();
  }

  registerReflector(mesh, kind = 'ice', scope = 'outdoor') {
    if (!mesh) return;
    mesh.userData.ssrReflective = true;
    mesh.userData.ssrKind = kind;
    mesh.userData.ssrScope = scope;
    const list = scope === 'indoor' ? this.indoorReflectors : this.outdoorReflectors;
    if (!list.includes(mesh)) list.push(mesh);
    if (!this._reflProxies.has(mesh)) {
      const mat = kind === 'wood_floor' ? this.floorReflectorMat : this.iceReflectorMat;
      const proxy = new THREE.Mesh(mesh.geometry, mat);
      proxy.matrixAutoUpdate = false;
      proxy.frustumCulled = false;
      this._reflProxies.set(mesh, proxy);
    }
  }

  setIndoor(indoor) {
    const next = !!indoor;
    if (next !== this.isIndoor) this._hasHistory = false;
    this.isIndoor = next;
  }

  setR54Enabled(on) {
    const v = on ? 1.0 : 0.0;
    this.iceReflectorMat.uniforms.uR54.value = v;
    this.iceReflectorMat.polygonOffset = !!on;
    this.iceReflectorMat.polygonOffsetFactor = on ? -1 : 0;
    this.iceReflectorMat.polygonOffsetUnits = on ? -1 : 0;
    this.traceMat.uniforms.uR54.value = v;
    this.blurMat.uniforms.uR54.value = v;
    this.compositeMat.uniforms.uR54.value = v;
    this._hasHistory = false;
  }

  setR57WaterEnabled(on) {
    const v = on ? 1.0 : 0.0;
    this.r57WaterEnabled = v;
    this.iceReflectorMat.uniforms.uR57Water.value = v;
    this.traceMat.uniforms.uR57Water.value = v;
    this.compositeMat.uniforms.uR57Water.value = v;
    this._hasHistory = false;
  }

  setCinematicOptics(val) {
    const v = Number.isFinite(val) ? val : 0.0;
    if (Math.abs(v - this.cinematicOptics) > 0.05) this._hasHistory = false;
    this.cinematicOptics = v;
    this.iceReflectorMat.uniforms.uCinematicOptics.value = v;
    this.traceMat.uniforms.uCinematicOptics.value = v;
    this.compositeMat.uniforms.uCinematicOptics.value = v;
  }

  setNightEmissive(weight) {
    if (this.traceMat?.uniforms?.uNightEmissive) {
      this.traceMat.uniforms.uNightEmissive.value = Math.max(0, Math.min(1, Number(weight) || 0));
    }
  }

  shouldSkipSkyBypass() {
    if (!this.isIndoor && this.camera && this.camera.position.y > 1.0) {
      this.camera.getWorldDirection(this._camFwd);
      if (this._camFwd.y > 0.34) return true;
    }
    return false;
  }

  setTime(tSec) {
    if (this.iceReflectorMat?.uniforms?.uTime) {
      this.iceReflectorMat.uniforms.uTime.value = tSec || 0.0;
    }
  }

  setFallbackSky(zenithColor, horizonColor) {
    // 同时兼容 THREE.Color (.r/.g/.b) 与 THREE.Vector3 (.x/.y/.z)，杜绝 Color.copy(Vector3) 写入 NaN
    const applyCol = (dst, src, defR, defG, defB) => {
      if (!src) return;
      const r = Number.isFinite(src.r) ? src.r : (Number.isFinite(src.x) ? src.x : defR);
      const g = Number.isFinite(src.g) ? src.g : (Number.isFinite(src.y) ? src.y : defG);
      const b = Number.isFinite(src.b) ? src.b : (Number.isFinite(src.z) ? src.z : defB);
      dst.setRGB(r, g, b);
    };
    applyCol(this.traceMat.uniforms.uFallbackSky.value, zenithColor, 0.02, 0.04, 0.10);
    applyCol(this.traceMat.uniforms.uFallbackHorizon.value, horizonColor, 0.04, 0.07, 0.15);
  }

  applyQualityConfig(cfg) {
    if (!cfg) return;
    this.enabled = !!cfg.enabled;
    const nextScale = cfg.scale || 0.5;
    const scaleChanged = Math.abs(nextScale - this.scale) > 0.001;
    this.scale = nextScale;
    this.traceMat.uniforms.uMaxSteps.value = cfg.steps || 24;
    this.traceMat.uniforms.uBinarySteps.value = cfg.binarySteps || 4;
    this.traceMat.uniforms.uMaxRough.value = typeof cfg.maxRough === 'number' ? cfg.maxRough : 0.62;
    this.blurPasses = cfg.blurPasses ?? 1;
    this.temporalBlend = typeof cfg.temporalBlend === 'number' ? cfg.temporalBlend : 0.0;
    this.compositeMat.uniforms.uIndirectBounce.value = cfg.indirectBounce || 0.0;
    this._hasHistory = false;
    if (scaleChanged) this._resizeTargets();
  }

  getDepthTexture() {
    return this.depthTexture;
  }

  setDepthTexture(depthTexture) {
    this.depthTexture = depthTexture;
    this.iceReflectorMat.uniforms.uSceneDepth.value = depthTexture;
    this.floorReflectorMat.uniforms.uSceneDepth.value = depthTexture;
    this.traceMat.uniforms.tDepth.value = depthTexture;
    this.blurMat.uniforms.tDepth.value = depthTexture;
    this.temporalMat.uniforms.tDepth.value = depthTexture;
    this.compositeMat.uniforms.tDepth.value = depthTexture;
  }

  _resizeTargets() {
    const w = Math.max(1, Math.floor(this.fullWidth * this.scale));
    const h = Math.max(1, Math.floor(this.fullHeight * this.scale));
    this.reflectorRT.setSize(w, h);
    this.traceRT.setSize(w, h);
    this.blurRTA.setSize(w, h);
    this.blurRTB.setSize(w, h);
    this.historyRTA.setSize(w, h);
    this.historyRTB.setSize(w, h);
    this._hasHistory = false;
    this.iceReflectorMat.uniforms.uReflectorSize.value.set(w, h);
    this.iceReflectorMat.uniforms.uFullDepthInvSize.value.set(1 / Math.max(1, this.fullWidth), 1 / Math.max(1, this.fullHeight));
    this.floorReflectorMat.uniforms.uReflectorSize.value.set(w, h);
    this.traceMat.uniforms.uTraceSize.value.set(w, h);
    this.temporalMat.uniforms.uInvSize.value.set(1 / w, 1 / h);
  }

  setSize(width, height) {
    this.fullWidth = Math.max(1, width);
    this.fullHeight = Math.max(1, height);
    this._resizeTargets();
  }

  getTelemetry() {
    return {
      enabled: this.enabled,
      scale: this.scale,
      targetSize: [this.traceRT.width, this.traceRT.height],
      maxSteps: this.traceMat.uniforms.uMaxSteps.value,
      binarySteps: this.traceMat.uniforms.uBinarySteps.value,
      blurPasses: this.blurPasses,
      temporalBlend: this.temporalBlend,
      r57WaterEnabled: this.r57WaterEnabled > 0.5,
      historyActive: this._hasHistory,
      indoorMode: this.isIndoor,
      activeReflectors: (this.isIndoor ? this.indoorReflectors : this.outdoorReflectors).length,
      hasDepthTexture: !!this.depthTexture,
    };
  }

  render(renderer, inputBuffer, outputBuffer) {
    const activeList = this.isIndoor ? this.indoorReflectors : this.outdoorReflectors;
    // Round 46 P4: 室外仰望星空/天顶时冰河完全落出视锥下沿，直接 0 开销透传跳过全部 4 个 SSR 子 Pass
    let skyBypass = false;
    if (!this.isIndoor && this.camera && this.camera.position.y > 1.0) {
      this.camera.getWorldDirection(this._camFwd);
      if (this._camFwd.y > 0.34) skyBypass = true;
    }
    if (!this.depthTexture || activeList.length === 0 || skyBypass) {
      // 安全透传
      this.compositeMat.uniforms.tScene.value = inputBuffer.texture;
      this.compositeMat.uniforms.uIntensity.value = 0.0;
      this._fsMesh.material = this.compositeMat;
      renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
      renderer.render(this._fsScene, this._fsCam);
      return;
    }

    this.frameIndex = (this.frameIndex + 1) % 64;
    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(this._savedClearCol);

    // 1. 选择性反射体半分辨率 G-Buffer 渲染（仅渲染当前室内或室外标记 ssrReflective 的网格）
    this._reflScene.children.length = 0;
    let visibleCount = 0;
    for (const mesh of activeList) {
      if (!mesh.visible) continue;
      // 检查祖先链是否可见
      let vis = true;
      let p = mesh.parent;
      while (p) {
        if (!p.visible) { vis = false; break; }
        p = p.parent;
      }
      if (!vis) continue;
      mesh.updateWorldMatrix(true, false);
      const proxy = this._reflProxies.get(mesh);
      if (!proxy) continue;
      proxy.matrixWorld.copy(mesh.matrixWorld);
      this._reflScene.add(proxy);
      visibleCount += 1;
    }

    if (visibleCount === 0) {
      this.compositeMat.uniforms.tScene.value = inputBuffer.texture;
      this.compositeMat.uniforms.uIntensity.value = 0.0;
      this._fsMesh.material = this.compositeMat;
      renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
      renderer.render(this._fsScene, this._fsCam);
      return;
    }

    this.iceReflectorMat.uniforms.uNear.value = this.camera.near || 0.1;
    this.iceReflectorMat.uniforms.uFar.value = this.camera.far || 5000;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.reflectorRT);
    renderer.setClearColor(this._clearCol, 0.0);
    renderer.clear(true, true, false);
    renderer.render(this._reflScene, this.camera);

    // 2. 视空间 IGN 抖动射线步进 + 二分精修
    const proj = this.camera.projectionMatrix;
    const invProj = this.camera.projectionMatrixInverse;
    this.traceMat.uniforms.tColor.value = inputBuffer.texture;
    this.traceMat.uniforms.uProjection.value.copy(proj);
    this.traceMat.uniforms.uInvProjection.value.copy(invProj);
    this.traceMat.uniforms.uIndoor.value = this.isIndoor ? 1.0 : 0.0;
    this.traceMat.uniforms.uMaxDist.value = this.isIndoor ? 7.8 : 560.0;
    const isCinWater = !this.isIndoor && this.r57WaterEnabled > 0.5 && this.cinematicOptics > 0.55;
    this.traceMat.uniforms.uThickness.value = this.isIndoor ? 0.24 : (isCinWater ? 0.88 : 1.15);
    this.traceMat.uniforms.uFrameJitter.value = this.frameIndex;

    if (this.isIndoor) {
      this.traceMat.uniforms.uFallbackSky.value.setRGB(0.14, 0.075, 0.038);
      this.traceMat.uniforms.uFallbackHorizon.value.setRGB(0.24, 0.115, 0.048);
    }

    this._fsMesh.material = this.traceMat;
    renderer.setRenderTarget(this.traceRT);
    renderer.clear(true, false, false);
    renderer.render(this._fsScene, this._fsCam);

    // 3. 粗糙度与深度感知可分离双边模糊（高画质 1 轮，电影级 2 轮）
    let ssrFinalTex = this.traceRT.texture;
    const tw = Math.max(1, this.traceRT.width);
    const th = Math.max(1, this.traceRT.height);
    if (this.blurPasses > 0) {
      this._fsMesh.material = this.blurMat;
      let srcTex = this.traceRT.texture;
      for (let p = 0; p < this.blurPasses; p++) {
        const radiusScale = p === 0 ? 1.0 : 1.75;
        // 水平滤波
        this.blurMat.uniforms.tInput.value = srcTex;
        this.blurMat.uniforms.uTexelDir.value.set(1 / tw, 0);
        this.blurMat.uniforms.uPassRadius.value = radiusScale;
        renderer.setRenderTarget(this.blurRTA);
        renderer.render(this._fsScene, this._fsCam);
        // 垂直滤波
        this.blurMat.uniforms.tInput.value = this.blurRTA.texture;
        this.blurMat.uniforms.uTexelDir.value.set(0, 1 / th);
        renderer.setRenderTarget(this.blurRTB);
        renderer.render(this._fsScene, this._fsCam);
        srcTex = this.blurRTB.texture;
      }
      ssrFinalTex = srcTex;
    }

    // 3.5 Round 57: 电影级室外水面时域重投影 + 3x3 AABB 稳噪（相机瞬移 >6m 自动清空历史防拖影）
    if (isCinWater && this.temporalBlend > 0.005) {
      const camJump = this.camera.position.distanceToSquared(this._prevCamPos) > 36.0;
      const validHist = this._hasHistory && !camJump;
      const readHistRT = this._historyIndex === 0 ? this.historyRTA : this.historyRTB;
      const writeHistRT = this._historyIndex === 0 ? this.historyRTB : this.historyRTA;
      this.temporalMat.uniforms.tCurr.value = ssrFinalTex;
      this.temporalMat.uniforms.tHistory.value = readHistRT.texture;
      this.temporalMat.uniforms.uInvProjection.value.copy(invProj);
      this.temporalMat.uniforms.uCamWorldMat.value.copy(this.camera.matrixWorld);
      this.temporalMat.uniforms.uPrevViewProj.value.copy(this._prevViewProj);
      this.temporalMat.uniforms.uTemporalBlend.value = this.temporalBlend;
      this.temporalMat.uniforms.uHistoryValid.value = validHist ? 1.0 : 0.0;
      this._fsMesh.material = this.temporalMat;
      renderer.setRenderTarget(writeHistRT);
      renderer.render(this._fsScene, this._fsCam);
      ssrFinalTex = writeHistRT.texture;
      this._historyIndex = 1 - this._historyIndex;
      this._curViewProj.multiplyMatrices(proj, this.camera.matrixWorldInverse);
      this._prevViewProj.copy(this._curViewProj);
      this._prevCamPos.copy(this.camera.position);
      this._hasHistory = true;
    } else {
      this._hasHistory = false;
    }

    // 4. Linear HDR 物理菲涅尔合成（保留 HDR 能量给后续 Volumetric -> Bloom -> AgX）
    this.compositeMat.uniforms.tScene.value = inputBuffer.texture;
    this.compositeMat.uniforms.tSSR.value = ssrFinalTex;
    this.compositeMat.uniforms.uInvProjection.value.copy(invProj);
    this.compositeMat.uniforms.uCamWorldMat.value.copy(this.camera.matrixWorld);
    this.compositeMat.uniforms.uIndoor.value = this.isIndoor ? 1.0 : 0.0;
    this.compositeMat.uniforms.uIntensity.value = 1.0;

    this._fsMesh.material = this.compositeMat;
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this._fsScene, this._fsCam);

    renderer.setClearColor(this._savedClearCol, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    this.reflectorRT.dispose();
    this.traceRT.dispose();
    this.blurRTA.dispose();
    this.blurRTB.dispose();
    this.historyRTA.dispose();
    this.historyRTB.dispose();
    this.iceReflectorMat.dispose();
    this.floorReflectorMat.dispose();
    this.traceMat.dispose();
    this.blurMat.dispose();
    this.temporalMat.dispose();
    this.compositeMat.dispose();
    this._fsGeo.dispose();
    this._fallbackNormal.dispose();
    this._fallbackOrm.dispose();
    super.dispose();
  }
}
