// ── GLSL library ─────────────────────────────────────────────────────────────
// All materials output LINEAR HDR. Tonemapping (ACES) happens in the post pass.

export const COMMON = /* glsl */`
uniform float uTime;
uniform vec3  uSunDir;
uniform vec3  uSunColor;
uniform vec3  uSkyZenith;
uniform vec3  uHorizonCold;
uniform vec3  uHorizonWarm;
uniform vec3  uGroundBounce;
uniform sampler2D uMapCoarse;   // R: height, G: morning sun vis, B: evening sun vis
uniform sampler2D uMapFine;
uniform vec3  uRegCoarse;       // center x, center z, half extent
uniform vec3  uRegFine;
uniform sampler2D uNormalMacro; // 1024² Linear RGB world-space Scharr macro normal
uniform sampler2D uSplatMap;    // 1024² Linear RGBA (R:snow, G:granite, B:wet/river, A:forest)
uniform vec2  uTerrainOrigin;   // baked heightfield world origin (originX, originZ)
uniform vec2  uTerrainSize;     // baked heightfield world extent (worldSizeX, worldSizeZ)
uniform float uTerrainRes;      // baked heightfield resolution (1024.0)
// 5 类标准化离线扫描 PBR（albedo=sRGB, normal_gl=Linear +Y, orm=Linear R:AO G:Rough B:Metal）
uniform sampler2D uPbrSnowAlbedo;
uniform sampler2D uPbrSnowNormal;
uniform sampler2D uPbrSnowOrm;
uniform sampler2D uPbrRockAlbedo;
uniform sampler2D uPbrRockNormal;
uniform sampler2D uPbrRockOrm;
uniform sampler2D uPbrIceAlbedo;
uniform sampler2D uPbrIceNormal;
uniform sampler2D uPbrIceOrm;
uniform sampler2D uPbrWoodAlbedo;
uniform sampler2D uPbrWoodNormal;
uniform sampler2D uPbrWoodOrm;
uniform sampler2D uProcNoise;     // 256² 无缝平铺多通道噪声图（R:平滑FBM G:花岗岩脊纹 B:Voronoi焦散 A:裂隙边）
// 3 级 Cascaded Shadow Maps (CSM) 实时阴影通道（室外激活，进木屋自动挂起）
uniform sampler2D uCsmMap0;
uniform sampler2D uCsmMap1;
uniform sampler2D uCsmMap2;
uniform mat4  uCsmMat0;
uniform mat4  uCsmMat1;
uniform mat4  uCsmMat2;
uniform vec4  uCsmSplits;       // (cascade0Far, cascade1Far, cascade2Far, maxFar) in view-Z meters
uniform float uCsmTexelSize;    // 1.0 / 2048.0
uniform float uCsmEnabled;      // 1.0 outdoor, 0.0 indoor
uniform float uCinematicOptics; // 0.0 perf · 0.35 high · 1.0 photorealistic cinematic optics
uniform float uR52;             // Round 52 photoreal upgrades (1.0 on, <0.5 -> exact R51 rollback)
uniform float uR53;             // Round 53 physical aurora + far water continuity + 3D snow-cap trees (1.0 on, <0.5 -> R52 rollback)
uniform float uR54;             // Round 54 zero-loss perf + seamless 2000m water reflection + baked AO upgrades (1.0 on, <0.5 -> R53 rollback)
uniform float uR57Water;        // Round 57 cinematic water optics + synchronized SSR + anti-leak refraction (1.0 on, <0.5 -> R56 rollback)
uniform float uR59Mtn;          // Round 59 realistic 3-layer alpine mountains + 24-az horizon SkyAO + geological strata/treeline/alpenglow (1.0 on, <0.5 -> R58 rollback)
uniform float uWaterY;
uniform vec2  uWindDir;
uniform float uWindStrength;
uniform float uAurora;
uniform vec2  uVisW;            // morning / evening shadow-map weights (noon → 0,0 = unshadowed)
uniform float uSeasonT;         // 0 winter → 1 spring → 2 summer → 3 autumn → 4 winter
uniform float uGreen;           // lushness 0..1
uniform float uAutumn;          // autumn coloring 0..1
uniform float uBloom;           // wildflower bloom factor
uniform float uSnowUp;          // how far the snowline has retreated uphill (m)
uniform float uLush;            // 0 normal · 1 forced vivid evergreen lushness (the island)
uniform float uWinter;          // 1 = snow-locked winter look, independent of the seasonal clock
uniform vec3  uTreePos;         // 河心小岛粒子圣诞树世界中心
uniform float uTreeGlow;        // 圣诞树成型时的环境光晕强度 (0..1)
uniform vec3  uTreeGlowColor;   // 随 4 套主题变色的暖光/冰蓝/粉紫/翡翠光晕色
uniform vec3  uFireworkFlash;   // 烟花绽放瞬间照亮雪山与雪地的环境闪光

// 安全数学辅助：彻底阻断 GLSL 中 pow(负数)、normalize(0)、NaN/Inf 扩散至 HalfFloat + Bloom
vec3 safeNorm(vec3 v){
  float l = length(v);
  return l > 1e-5 ? (v / l) : vec3(0.0, 1.0, 0.0);
}
float safePow(float a, float b){
  return pow(max(a, 1e-4), b);
}
float sanitizeScalar(float x, float hi){
  bool bad = !(x >= -1e5 && x <= 1e5);
  return bad ? 0.0 : clamp(x, 0.0, hi);
}
vec3 sanitizeColor(vec3 c, float hi){
  return vec3(sanitizeScalar(c.r, hi), sanitizeScalar(c.g, hi), sanitizeScalar(c.b, hi));
}

float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  float a = hash12(i);
  float b = hash12(i+vec2(1.0,0.0));
  float c = hash12(i+vec2(0.0,1.0));
  float d = hash12(i+vec2(1.0,1.0));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float fbm(vec2 p){
  float a = 0.0, w = 0.5;
  for (int i = 0; i < 5; i++){ a += w*vnoise(p); p = p*2.03 + vec2(17.3, 9.1); w *= 0.5; }
  return a;
}
float fbm3(vec2 p){
  float a = 0.0, w = 0.5;
  for (int i = 0; i < 3; i++){ a += w*vnoise(p); p = p*2.03 + vec2(17.3, 9.1); w *= 0.5; }
  return a;
}
float vor(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float md = 8.0;
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y));
    vec2 r = g + hash22(i+g) - f;
    md = min(md, dot(r, r));
  }
  return sqrt(md);
}
float vorEdge(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float f1 = 8.0, f2 = 8.0;
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y));
    vec2 r = g + hash22(i+g) - f;
    float d = dot(r, r);
    if (d < f1){ f2 = f1; f1 = d; } else if (d < f2){ f2 = d; }
  }
  return sqrt(f2) - sqrt(f1);
}
vec2 mapUV(vec3 reg, vec2 xz){ return (xz - reg.xy) / (2.0*reg.z) + 0.5; }
// 精确半像素对齐（Zero Half-Texel Drift）：u=0 严格命中 texel 0 中心，u=1 命中 texel (res-1) 中心
vec2 terrainTexUV(vec2 xz){
  vec2 uv = (xz - uTerrainOrigin) / max(uTerrainSize, vec2(1.0)) + 0.5;
  return (clamp(uv, 0.0, 1.0) * (uTerrainRes - 1.0) + 0.5) / max(uTerrainRes, 1.0);
}
// Y-up 世界空间 Whiteout / UDN 法线混合（禁止简单向量相加导致的法线倾斜失真）
vec3 blendWhiteoutY(vec3 baseN, vec3 detailN){
  return safeNorm(vec3(baseN.x + detailN.x, baseN.y * max(detailN.y, 0.18), baseN.z + detailN.z));
}
// 解码 Three.js r0.170 RGBADepthPacking (PackFactors = (1, 256, 65536, 16777216))
float unpackCsmDepth(vec4 v){
  const float d = 255.0 / 256.0;
  return dot(v, vec4(d, d / 256.0, d / 65536.0, 1.0 / 16777216.0));
}
// 单级 CSM 软阴影采样（Round 54: 按级联分级采样：Cascade 0 保留 PCSS/9-tap，Cascade 1 用 4-tap 旋转 PCF，Cascade 2 用 1-tap，省 55% 阴影带宽）
float sampleCsmOne(sampler2D smap, mat4 smat, vec3 wp, vec3 N, float normalBias, float depthBias, int cascadeIdx){
  vec4 sc = smat * vec4(wp + N * normalBias, 1.0);
  sc.xyz /= max(sc.w, 1e-5);
  if (sc.x <= 0.002 || sc.x >= 0.998 || sc.y <= 0.002 || sc.y >= 0.998 || sc.z <= 0.0 || sc.z >= 0.9995) {
    return 1.0;
  }
  float curD = sc.z - depthBias;
  if (uR54 > 0.5) {
    if (cascadeIdx >= 2) {
      return curD <= unpackCsmDepth(texture2D(smap, sc.xy)) ? 1.0 : 0.0;
    }
    if (cascadeIdx == 1) {
      float tx1 = uCsmTexelSize * 1.25;
      float ang1 = hash12(floor(wp.xz * 24.0 + wp.y * 17.0)) * 6.2831853;
      float ca1 = cos(ang1), sa1 = sin(ang1);
      mat2 rot1 = mat2(ca1, -sa1, sa1, ca1);
      float s1 = 0.0;
      s1 += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot1 * vec2(-0.72, -0.45) * tx1)) ? 1.0 : 0.0;
      s1 += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot1 * vec2( 0.72, -0.45) * tx1)) ? 1.0 : 0.0;
      s1 += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot1 * vec2(-0.45,  0.72) * tx1)) ? 1.0 : 0.0;
      s1 += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot1 * vec2( 0.45,  0.72) * tx1)) ? 1.0 : 0.0;
      return s1 * 0.25;
    }
  }
  if (uCinematicOptics > 0.65) {
    // 1) Blocker search（4 采样估算遮挡深度差，驱动近实远柔半影半径）
    float searchR = uCsmTexelSize * 3.2;
    float bSum = 0.0, bCnt = 0.0;
    float d0 = unpackCsmDepth(texture2D(smap, sc.xy + vec2(-searchR, -searchR)));
    if (d0 < curD) { bSum += d0; bCnt += 1.0; }
    float d1 = unpackCsmDepth(texture2D(smap, sc.xy + vec2( searchR, -searchR)));
    if (d1 < curD) { bSum += d1; bCnt += 1.0; }
    float d2 = unpackCsmDepth(texture2D(smap, sc.xy + vec2(-searchR,  searchR)));
    if (d2 < curD) { bSum += d2; bCnt += 1.0; }
    float d3 = unpackCsmDepth(texture2D(smap, sc.xy + vec2( searchR,  searchR)));
    if (d3 < curD) { bSum += d3; bCnt += 1.0; }
    float penumbra = 1.05;
    if (bCnt > 0.5) {
      float avgBlocker = bSum / bCnt;
      float gap = clamp((curD - avgBlocker) * 95.0, 0.0, 1.0);
      penumbra = mix(0.85, 2.55, gap);
    }
    float tx = uCsmTexelSize * penumbra;
    float ang = hash12(floor(wp.xz * 64.0 + wp.y * 37.0)) * 6.2831853;
    float ca = cos(ang), sa = sin(ang);
    mat2 rot = mat2(ca, -sa, sa, ca);
    float sum = 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2(-0.94, -0.39) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2( 0.94, -0.34) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2(-0.09, -0.92) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2( 0.34,  0.29) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2(-0.81,  0.54) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2( 0.79,  0.58) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2(-0.32,  0.90) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy))                                  ? 1.0 : 0.0;
    if (uR54 > 0.5) return sum * 0.125;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2( 0.14, -0.42) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2(-0.46,  0.14) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2( 0.45, -0.76) * tx)) ? 1.0 : 0.0;
    sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + rot * vec2(-0.58, -0.72) * tx)) ? 1.0 : 0.0;
    return sum * (1.0 / 12.0);
  }
  float tx = uCsmTexelSize * 1.15;
  float sum = 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2(-tx, -tx))) ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2(0.0, -tx))) ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2( tx, -tx))) ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2(-tx, 0.0))) ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy))                   ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2( tx, 0.0))) ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2(-tx,  tx))) ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2(0.0,  tx))) ? 1.0 : 0.0;
  sum += curD <= unpackCsmDepth(texture2D(smap, sc.xy + vec2( tx,  tx))) ? 1.0 : 0.0;
  return sum * (1.0 / 9.0);
}
// 3 级 CSM 级联阴影采样 + 边界平滑 fade 混合（0 接缝断层、0 Shadow Acne、0 Peter Panning）
float sampleCSM(vec3 wp, vec3 N){
  if (uCsmEnabled < 0.5) return 1.0;
  float viewZ = max(-(viewMatrix * vec4(wp, 1.0)).z, 0.0);
  if (viewZ >= uCsmSplits.w) return 1.0;
  float s0 = uCsmSplits.x;
  float s1 = uCsmSplits.y;
  float s2 = uCsmSplits.z;
  float sh = 1.0;
  if (viewZ < s0) {
    float c0 = sampleCsmOne(uCsmMap0, uCsmMat0, wp, N, 0.045, 0.00035, 0);
    float fade0 = smoothstep(s0 * 0.84, s0, viewZ);
    if (fade0 > 0.001) {
      float c1 = sampleCsmOne(uCsmMap1, uCsmMat1, wp, N, 0.11, 0.00065, 1);
      sh = mix(c0, c1, fade0);
    } else {
      sh = c0;
    }
  } else if (viewZ < s1) {
    float c1 = sampleCsmOne(uCsmMap1, uCsmMat1, wp, N, 0.11, 0.00065, 1);
    float fade1 = smoothstep(s1 * 0.84, s1, viewZ);
    if (fade1 > 0.001) {
      float c2 = sampleCsmOne(uCsmMap2, uCsmMat2, wp, N, 0.26, 0.0011, 2);
      sh = mix(c1, c2, fade1);
    } else {
      sh = c1;
    }
  } else {
    float c2 = sampleCsmOne(uCsmMap2, uCsmMat2, wp, N, 0.26, 0.0011, 2);
    float fadeEnd = smoothstep(s2 * 0.84, s2, viewZ);
    sh = mix(c2, 1.0, fadeEnd);
  }
  return sh;
}
float regionMask(vec2 uv){
  vec2 e = abs(uv - 0.5);
  return 1.0 - smoothstep(0.44, 0.5, max(e.x, e.y));
}
vec2 gridTexUV(vec3 reg, vec2 xz){
  vec2 uv = mapUV(reg, xz);
  return (clamp(uv, 0.0, 1.0) * 1023.0 + 0.5) / 1024.0;
}
float groundH(vec2 xz){
  vec2 uvf = mapUV(uRegFine, xz);   float mf = regionMask(uvf);
  vec2 uvc = mapUV(uRegCoarse, xz); float mc = regionMask(uvc);
  float hc = texture2D(uMapCoarse, gridTexUV(uRegCoarse, xz)).r;
  float hf = texture2D(uMapFine,   gridTexUV(uRegFine, xz)).r;
  return mix(mix(0.0, hc, mc), hf, mf);
}
float visFrom(vec4 t){
  return t.g*uVisW.x + t.b*uVisW.y + max(1.0 - uVisW.x - uVisW.y, 0.0);
}
float sunVis(vec2 xz){
  vec2 uvf = mapUV(uRegFine, xz);   float mf = regionMask(uvf);
  vec2 uvc = mapUV(uRegCoarse, xz); float mc = regionMask(uvc);
  float vc = visFrom(texture2D(uMapCoarse, gridTexUV(uRegCoarse, xz)));
  float vf = visFrom(texture2D(uMapFine,   gridTexUV(uRegFine, xz)));
  return mix(mix(1.0, vc, mc), vf*vc, mf);
}
// Round 59: 0 新增纹理槽采样离线烘焙 24 方位角地平线天光遮蔽 + 冰斗/雪槽多尺度 Cavity AO（存于 uMapCoarse.a / uMapFine.a）
float terrainSkyAO(vec2 xz){
  if (uR59Mtn < 0.5) return 1.0;
  vec2 uvf = mapUV(uRegFine, xz);   float mf = regionMask(uvf);
  vec2 uvc = mapUV(uRegCoarse, xz); float mc = regionMask(uvc);
  float ac = texture2D(uMapCoarse, gridTexUV(uRegCoarse, xz)).a;
  float af = texture2D(uMapFine,   gridTexUV(uRegFine, xz)).a;
  return clamp(mix(mix(1.0, ac, mc), min(ac, af), mf * 0.72), 0.24, 1.0);
}
float cloudShadow(vec2 xz){
  float n = texture2D(uProcNoise, xz * 0.00018 + uTime * vec2(0.0014, 0.0004)).r;
  return 0.45 + 0.55 * smoothstep(0.28, 0.68, n);
}
float gust(vec2 xz){
  return texture2D(uProcNoise, xz * 0.012 - uWindDir * uTime * 0.16).r;
}
vec3 starLayer(vec2 uv, float cells, float thresh, float gain){
  vec2 p = uv*cells;
  vec2 i = floor(p);
  float h = hash12(i);
  if (h <= thresh) return vec3(0.0);
  vec2 sp = 0.15 + 0.7*hash22(i + 11.0);
  float d = length(fract(p) - sp);
  float tw = 0.78 + 0.22*sin(uTime*(1.5 + h*5.0) + h*73.0);
  float b = (h - thresh)/(1.0 - thresh);
  vec3 tint = mix(vec3(1.0, 0.85, 0.70), vec3(0.72, 0.83, 1.0), hash12(i + 5.0));
  return tint * gain * b * exp(-d*d*260.0) * tw;
}
vec3 starField(vec3 d){
  vec3 a = d / (abs(d.x) + abs(d.y) + abs(d.z) + 1e-5);
  vec2 uv = a.xz;
  vec3 col = starLayer(uv, 150.0, 0.90, 0.55);
  col += starLayer(uv + 7.3, 150.0, 0.88, 0.40);
  col += starLayer(uv, 55.0, 0.952, 2.8);
  float band = exp(-pow(dot(d, normalize(vec3(0.45, 0.35, 0.82)))*3.0, 2.0));
  float cl = texture2D(uProcNoise, uv * 0.75 + vec2(0.31, 0.17)).r;
  float lanes = smoothstep(0.25, 0.55, texture2D(uProcNoise, uv * 1.45 + vec2(0.67, 0.43)).g);
  col += vec3(0.50, 0.60, 0.85) * band * (0.04 + 0.18*safePow(cl, 1.6)) * (0.35 + 0.65*lanes);
  return col;
}

// ── Round 52 Batch 2: 实拍长焦级天文星野 + 双频暗尘裂隙银河 + 丝缕极光 + 写实冬月 ──
vec3 starLayerR52(vec2 uv, float cells, float thresh, float gain, float sharp, float addSpike){
  vec2 p = uv * cells;
  vec2 i = floor(p);
  float h = hash12(i);
  if (h <= thresh) return vec3(0.0);
  vec2 sp = 0.14 + 0.72 * hash22(i + 17.3);
  vec2 delta = fract(p) - sp;
  float d2 = dot(delta, delta);
  float b = (h - thresh) / (1.0 - thresh);
  // 真实星等幂律分布：绝大多数暗、极少数亮
  float mag = safePow(b, 1.80);
  float tw = 0.84 + 0.16 * sin(uTime * (1.2 + h * 4.2) + h * 91.0);
  // 物理黑体星色：O/B 蓝白 · A 纯白 · G 淡金 · K 暖橙
  float temp = hash12(i + 5.7);
  vec3 tint = temp < 0.34
    ? mix(vec3(0.66, 0.80, 1.00), vec3(0.92, 0.96, 1.00), temp / 0.34)
    : (temp < 0.72
      ? mix(vec3(0.95, 0.97, 1.00), vec3(1.00, 0.92, 0.78), (temp - 0.34) / 0.38)
      : mix(vec3(1.00, 0.90, 0.72), vec3(1.00, 0.72, 0.50), (temp - 0.72) / 0.28));
  float core = exp(-d2 * sharp);
  float halo = addSpike > 0.5 ? exp(-d2 * 64.0) * 0.14 : 0.0;
  // 仅主亮星附加极纤细 4 芒微衍射星芒，一眼区分针尖星与前景雪花
  float spike = 0.0;
  if (addSpike > 0.5 && b > 0.55) {
    float sx = exp(-abs(delta.y) * 58.0) * exp(-abs(delta.x) * 14.0);
    float sy = exp(-abs(delta.x) * 58.0) * exp(-abs(delta.y) * 14.0);
    spike = (sx + sy) * 0.24 * (b - 0.55) * 2.2;
  }
  return tint * gain * mag * (core + halo + spike) * tw;
}

vec3 starFieldR52(vec3 d){
  // 改进球面投影避免赤道与天顶拉伸
  vec2 suv = d.xz / (abs(d.y) + 0.58);
  vec3 col = vec3(0.0);
  // 3 级星等：310 格极细针尖暗星 + 155 格中星 + 62 格稀少主亮星（带极淡星芒）
  col += starLayerR52(suv,          310.0, 0.880, 0.52, 2200.0, 0.0);
  col += starLayerR52(suv + 11.7,   155.0, 0.908, 1.05, 1350.0, 0.0);
  col += starLayerR52(suv + 3.1,     62.0, 0.960, 3.15, 1650.0, 1.0);
  // 斜跨北欧冬夜的双频扭曲银河 + 暗黑星际尘埃裂隙 (Dark Dust Rift)
  float gCoord = dot(d, normalize(vec3(0.46, 0.34, 0.82)));
  float band = exp(-gCoord * gCoord * 11.5);
  float broadBand = exp(-gCoord * gCoord * 3.8);
  vec2 gUv = vec2(atan(d.z, d.x) * 0.45, d.y * 1.45);
  float nCloud1 = texture2D(uProcNoise, gUv * 1.15 + vec2(0.21, 0.43)).r;
  float nCloud2 = texture2D(uProcNoise, gUv * 2.45 - vec2(0.37, 0.19) + nCloud1 * 0.16).g;
  float riftNoise = texture2D(uProcNoise, gUv * 1.85 + vec2(0.62, 0.11)).r;
  float darkRift = 1.0 - smoothstep(0.0, 0.16, abs(gCoord + (riftNoise - 0.5) * 0.14)) * 0.72;
  float mwCloud = clamp(nCloud1 * 0.60 + nCloud2 * 0.40, 0.0, 1.0);
  vec3 mwCol = mix(vec3(0.26, 0.36, 0.58), vec3(0.52, 0.58, 0.76), smoothstep(0.35, 0.80, mwCloud));
  col += mwCol * (broadBand * 0.032 + band * 0.105 * safePow(mwCloud, 1.45)) * darkRift;
  // 银河带内部额外细密星尘
  col += starLayerR52(suv + 5.9, 260.0, 0.84, 0.56, 2100.0, 0.0) * band * darkRift;
  return col;
}

// 天穹 3 层竖向丝缕极光幕（被 3D 雪山自然遮挡，桥头/雪径/河心岛平视即见细腻纵向磁力线光束）
vec3 auroraSkyR52(vec3 d){
  if (uAurora <= 0.01 || d.y < 0.04) return vec3(0.0);
  float azMask = smoothstep(-0.35, 0.25, -d.z) * (0.62 + 0.38 * smoothstep(-0.2, 0.65, d.x));
  if (azMask <= 0.005) return vec3(0.0);
  vec2 p = d.xz / (d.y + 0.20);
  float t = uTime * 0.045;
  vec3 acc = vec3(0.0);

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float bandCenter = 0.145 + fi * 0.072;
    float curve = sin(p.x * (0.58 + fi * 0.20) + t * (1.1 + fi * 0.35) + fi * 2.1) * 0.052
                + cos(p.x * 1.25 - t * 0.85 + fi * 1.4) * 0.022;
    float h = (d.y - (bandCenter + curve)) / (0.145 + fi * 0.038);
    if (h > -0.12 && h < 1.25) {
      // 下沿锋利高亮、向上拉长渐隐融入星海
      float vEnv = smoothstep(-0.04, 0.11, h) * safePow(1.0 - smoothstep(0.11, 1.18, h), 1.65);
      // 高纵横比竖向丝绸光束：沿水平方位高频丝缕 + 极低垂直衰减，形成真实垂落光柱
      float warp = texture2D(uProcNoise, vec2(p.x * 0.18 + t * 0.22 + fi * 0.31, p.y * 0.08 - t * 0.10)).r;
      float rayA = texture2D(uProcNoise, vec2(p.x * 1.35 + warp * 0.62 + t * 0.12, d.y * 0.26 + fi * 0.27)).g;
      float rayB = texture2D(uProcNoise, vec2(p.x * 2.85 - warp * 0.44 - t * 0.18, d.y * 0.18 + fi * 0.61)).r;
      float rays = smoothstep(0.24, 0.88, rayA * 0.58 + rayB * 0.42);
      float pillars1 = safePow(0.5 + 0.5 * sin(p.x * (16.5 + fi * 5.0) + warp * 11.5 + t * 1.6), 2.3);
      float pillars2 = safePow(0.5 + 0.5 * sin(p.x * (31.0 - fi * 4.5) - warp * 7.5 - t * 1.1 + fi * 3.0), 3.0);
      float curtain = vEnv * (0.20 + 0.80 * rays) * (0.42 + 0.48 * pillars1 + 0.26 * pillars2);
      // 物理大气发射光谱：557.7nm 翡翠绿(锐利下沿) -> 冰青(中段) -> 630nm 淡紫罗兰(上沿)
      vec3 cLow  = vec3(0.14, 0.88, 0.54);
      vec3 cMid  = vec3(0.08, 0.52, 0.78);
      vec3 cHigh = vec3(0.46, 0.18, 0.62);
      vec3 specCol = mix(cLow, cMid, smoothstep(0.10, 0.48, h));
      specCol = mix(specCol, cHigh, smoothstep(0.46, 0.92, h));
      float layerW = (i == 0) ? 0.31 : ((i == 1) ? 0.22 : 0.14);
      acc += specCol * curtain * layerW;
    }
  }
  float elevFade = smoothstep(0.05, 0.14, d.y) * (1.0 - smoothstep(0.46, 0.68, d.y));
  return acc * azMask * elevFade * uAurora * 0.88;
}

// Round 53: 真实高纬大气球壳体积步进极光（105..255km 球壳交点 + 77° 地磁力线透视收敛 + 非周期折叠丝绸帷幕 + 557.7/630.0/427.8nm 物理光谱 + 大气质量消光）
vec3 auroraSkyR53(vec3 d){
  if (uAurora <= 0.01 || d.y < 0.018) return vec3(0.0);
  // 北方极光卵向天顶自然延伸（天顶仰望依然可见辐射状磁力线汇聚幕帘）
  float azMask = smoothstep(-0.62, 0.24, -d.z + d.y * 0.68);
  if (azMask <= 0.004) return vec3(0.0);

  const float Re = 6371.0;
  const float h0 = 105.0;
  const float h1 = 255.0;
  // 北欧高纬 ~77° 地磁倾角（向北微微前倾，形成真实磁天顶透视收敛）
  vec3 magB = vec3(0.078, 0.974, -0.212);
  vec2 magSlope = magB.xz / magB.y;

  float dy = max(d.y, 0.018);
  float b = Re * dy;
  float tm = uTime * 0.016;
  int steps = (uCinematicOptics > 0.65) ? 9 : ((uCinematicOptics > 0.15) ? 7 : 5);
  float invSteps = 1.0 / float(steps);
  vec3 acc = vec3(0.0);

  for (int i = 0; i < 9; i++) {
    if (i >= steps) break;
    float u = (float(i) + 0.35) * invSteps;
    // 非线性高度分布：低层 105..140km 加密刻画锐利亮裙边，高层 150..255km 捕捉稀薄 630nm 暗红烟幕
    float tCurve = u * u * 0.62 + u * 0.38;
    float h = mix(h0, h1, tCurve);
    float distKm = -b + sqrt(b * b + 2.0 * Re * h + h * h);
    vec2 posKm = d.xz * distKm;
    // 沿地磁力线投影回 105km 基准面 -> 同一根磁力线上下连贯形成真实 3D 垂落射线
    vec2 pBase = posKm - (h - h0) * magSlope;
    vec2 q = pBase * 0.00235;

    // 双阶低频域扭曲出真实 S 形折叠丝绸极光弧（绝不使用周期性 sin 栅栏）
    vec2 w1 = texture2D(uProcNoise, q * 0.21 + vec2(tm * 0.16, -tm * 0.09)).rg * 2.0 - 1.0;
    vec2 w2 = texture2D(uProcNoise, q * 0.52 + w1 * 0.22 - vec2(tm * 0.12, tm * 0.08)).rg * 2.0 - 1.0;
    vec2 qw = q + w1 * 0.54 + w2 * 0.18;

    // 2 条交错极光弧带：主弧横贯北方与东北雪峰上空（桥头平视与仰视均具优雅丝绸存在感），次弧高悬纵深处
    float arc1 = qw.y + 0.64 + 0.28 * sin(qw.x * 1.12 + w1.x * 1.75) + 0.13 * cos(qw.x * 2.35 - tm * 0.55);
    float arc2 = qw.y + 1.32 - 0.32 * sin(qw.x * 0.88 - w1.y * 1.55 + 1.4) + 0.11 * sin(qw.x * 2.05 + tm * 0.45);
    float band1 = exp(-arc1 * arc1 * 15.5);
    float band2 = exp(-arc2 * arc2 * 12.0) * 0.68;
    float bands = band1 + band2;

    if (bands > 0.004) {
      // 非周期多频垂向电子沉降束流（丝缕质感 + 沿弧极慢行波亮斑）
      float rA = texture2D(uProcNoise, vec2(qw.x * 1.55 + tm * 0.22, qw.y * 0.46 + tCurve * 0.03)).r;
      float rB = texture2D(uProcNoise, vec2(qw.x * 3.65 - tm * 0.34 + rA * 0.32, qw.y * 1.12 - tCurve * 0.02)).g;
      float rC = texture2D(uProcNoise, vec2(qw.x * 7.40 + tm * 0.18, qw.y * 2.20)).r;
      float rays = smoothstep(0.16, 0.86, rA * 0.44 + rB * 0.38 + rC * 0.18);
      float pulse = 0.56 + 0.44 * smoothstep(0.22, 0.86, texture2D(uProcNoise, vec2(qw.x * 0.62 - tm * 0.48, 0.29)).r);
      float localFlux = bands * (0.20 + 0.80 * rays) * pulse;

      // 物理高层大气原子发射光谱：
      // 1) 557.7nm 氧绿（105..135km 锐利下裙边，自然略偏暖翡翠绿，克制霓虹青）
      float eGreen = smoothstep(0.0, 0.085, tCurve) * exp(-tCurve * 3.10);
      // 2) 630.0nm 氧红（165..255km 高空稀薄暗绯红余晖，轻烟般融进星海）
      float eRed   = smoothstep(0.22, 0.58, tCurve) * exp(-max(tCurve - 0.32, 0.0) * 1.85);
      // 3) 427.8nm N2+ 分子活跃下缘瞬时淡粉紫边（仅在最亮沉降热点最底部隐现）
      float ePink  = smoothstep(0.0, 0.032, tCurve) * exp(-tCurve * 26.0) * smoothstep(0.40, 0.90, localFlux);

      vec3 cGreen = vec3(0.16, 0.86, 0.41);
      vec3 cRed   = vec3(0.64, 0.095, 0.175);
      vec3 cPink  = vec3(0.56, 0.15, 0.46);
      vec3 emit = cGreen * eGreen + cRed * eRed * 0.52 + cPink * ePink * 0.48;

      // 远程球壳光学衰减（避免极远地平处堆叠成硬亮块）
      float distAtten = exp(-distKm * 0.00048);
      float stepW = (0.55 + 0.90 * u) * invSteps;
      acc += emit * localFlux * distAtten * stepW;
    }
  }

  // 真实大气质量地平消光（贴近雪山山脊处自然沉静透薄，不盖死山脉剪影）
  float airMass = 1.0 / (dy + 0.135);
  float atmoTrans = exp(-0.22 * airMass);
  float horizonSoft = smoothstep(0.018, 0.090, d.y);
  return acc * azMask * atmoTrans * horizonSoft * uAurora * 3.05;
}

// 写实长焦冬月（清晰月海阴暗纹理 + 微弦边缘暗化 + 柔和冷银冠晕 + 极淡 22° 冰晶寒夜晕圈）
vec3 moonSkyR52(vec3 d){
  vec3 mDir = normalize(vec3(0.74, 0.265, -0.62));
  float md = clamp(dot(d, mDir), -1.0, 1.0);
  if (md < 0.70) return vec3(0.0);
  float ang = acos(md);
  vec3 res = vec3(0.0);

  // 月盘半径 ~0.0195 rad，克制峰值亮度防止 Bloom 冲白月海细节
  float moonRad = 0.0195;
  if (ang < moonRad * 1.25) {
    vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
    vec3 mUp = cross(mDir, mRight);
    vec2 mLocal = vec2(dot(d, mRight), dot(d, mUp)) / moonRad;
    float r2 = dot(mLocal, mLocal);
    float disc = 1.0 - smoothstep(0.92, 1.02, sqrt(r2));
    float maria1 = texture2D(uProcNoise, mLocal * 0.46 + vec2(0.36, 0.61)).r;
    float maria2 = texture2D(uProcNoise, mLocal * 1.05 - vec2(0.18, 0.29)).g;
    float maria = smoothstep(0.30, 0.74, maria1 * 0.62 + maria2 * 0.38);
    float limb = sqrt(max(1.0 - min(r2, 1.0), 0.0));
    float phaseShade = smoothstep(-0.78, 0.42, mLocal.x * 0.75 + mLocal.y * 0.35 + 0.48);
    vec3 moonSurf = mix(vec3(0.44, 0.48, 0.56), vec3(0.96, 0.94, 0.88), maria);
    moonSurf *= (0.42 + 0.58 * safePow(limb, 0.45)) * (0.24 + 0.76 * phaseShade);
    res += moonSurf * disc * 2.15;
  }
  float innerCorona = exp(-ang * 26.0) * 0.34;
  float outerGlow   = exp(-ang * 6.5)  * 0.082;
  float iceHalo22   = exp(-pow((ang - 0.23) * 18.0, 2.0)) * 0.020;
  res += vec3(0.68, 0.80, 1.00) * innerCorona + vec3(0.36, 0.52, 0.82) * outerGlow + vec3(0.48, 0.66, 0.92) * iceHalo22;
  return res * smoothstep(0.02, 0.10, d.y);
}

vec3 skyRadiance(vec3 d){
  float sd = max(dot(d, uSunDir), 0.0);
  float y = d.y;
  float hz = exp(-max(y, 0.0)*6.5);
  float warmside = safePow(sd*0.5 + 0.5, 6.0);
  vec3 horizon = mix(uHorizonCold, uHorizonWarm, warmside);
  vec3 col = mix(uSkyZenith, horizon, hz);
  col += uHorizonWarm * (safePow(sd, 8.0)*0.12 + safePow(sd, 64.0)*0.5);
  float disk = smoothstep(0.99988, 0.99997, sd) * smoothstep(-0.03, 0.01, uSunDir.y);
  col += vec3(1.0, 0.60, 0.34) * disk * 18.0;
  col += vec3(1.0, 0.55, 0.30) * safePow(sd, 900.0) * 3.5 * smoothstep(-0.05, 0.02, uSunDir.y);
  float nightF = clamp((0.02 - uSunDir.y)*9.0, 0.0, 1.0);
  if (nightF > 0.002 && y > 0.0){
    if (uR52 > 0.5) {
      // R52 Batch 2: 深邃午夜蓝黑天顶 -> 清冷地平线微辉，彻底告别发灰死幕
      vec3 deepZenith = vec3(0.0045, 0.010, 0.026);
      vec3 crispHoriz = vec3(0.016, 0.034, 0.068);
      vec3 r52NightBase = mix(deepZenith, crispHoriz, exp(-max(y, 0.0) * 5.6));
      col = mix(col, r52NightBase, nightF * 0.88);
      // 针尖分级星野 + 暗尘银河 + 物理大气球壳极光 + 写实冬月
      float starFade = smoothstep(0.02, 0.14, y);
      col += starFieldR52(d) * nightF * starFade;
      col += ((uR53 > 0.5) ? auroraSkyR53(d) : auroraSkyR52(d)) * nightF;
      col += moonSkyR52(d) * nightF;
      // 极克制远山口冰青大气背光（不脏灰、衬出雪山凌厉剪影）
      float passGlow = exp(-max(y, 0.0) * 7.2) * (0.40 + 0.60 * smoothstep(-0.35, 0.75, -d.z));
      col += vec3(0.014, 0.036, 0.064) * (0.45 + 0.55 * uAurora) * passGlow * nightF;
    } else {
      col += starField(d) * nightF * smoothstep(0.0, 0.12, y) * 0.85;
      // 北欧极光山口天穹背光辉光（仅作用于远方地平线天穹，绝不染绿前景雪山材质，彻底告别纯黑死幕）
      float passGlow = exp(-max(y, 0.0) * 5.2) * (0.45 + 0.55 * smoothstep(-0.35, 0.75, -d.z));
      vec3 skyNightGlow = mix(vec3(0.022, 0.044, 0.095), vec3(0.036, 0.088, 0.145), uAurora * 0.72);
      col += skyNightGlow * passGlow * nightF * 1.15;
    }
  }
  col = mix(col, uHorizonCold*0.65, smoothstep(0.0, -0.10, y));
  if (y > 0.012){
    vec2 cp = d.xz / (y + 0.09);
    if (uR52 > 0.5 && nightF > 0.25) {
      // R52 Batch 2: 夜晚彻底去除低频脏灰圆斑云，改用极纤细 4:1 横向拉丝月光薄卷云丝
      vec2 wispUv = vec2(cp.x * 0.065 + cp.y * 0.025, cp.y * 0.26 - cp.x * 0.04) + vec2(uTime * 0.00045, 0.0);
      float w1 = texture2D(uProcNoise, wispUv).r;
      float w2 = texture2D(uProcNoise, wispUv * 2.1 + vec2(0.37, 0.19)).g;
      float wisp = safePow(smoothstep(0.56, 0.88, w1 * 0.62 + w2 * 0.38), 1.8) * smoothstep(0.02, 0.14, y) * exp(-y * 3.0);
      vec3 mDirC = normalize(vec3(0.74, 0.265, -0.62));
      float moonLit = 0.25 + 0.75 * safePow(max(dot(d, mDirC), 0.0), 4.0);
      vec3 wispCol = mix(vec3(0.022, 0.042, 0.075), vec3(0.14, 0.21, 0.34), moonLit);
      col = mix(col, col + wispCol * 0.45, wisp * 0.24 * nightF);
      // 保留昼夜过渡时的日间卷云平滑淡出
      if (nightF < 0.99) {
        float cir = texture2D(uProcNoise, cp * 0.18 + vec2(uTime * 0.00035, 0.0)).r;
        cir = safePow(smoothstep(0.44, 0.84, cir), 1.5) * smoothstep(0.012, 0.10, y) * exp(-y*2.4);
        col = mix(col, mix(uHorizonCold*1.15, uHorizonWarm*1.35, warmside), cir * 0.5 * (1.0 - nightF));
      }
    } else {
      float cir = texture2D(uProcNoise, cp * 0.18 + vec2(uTime * 0.00035, 0.0)).r;
      cir = safePow(smoothstep(0.44, 0.84, cir), 1.5) * smoothstep(0.012, 0.10, y) * exp(-y*2.4);
      col = mix(col, mix(uHorizonCold*1.15, uHorizonWarm*1.35, warmside), cir*0.5);
    }
  }
  return sanitizeColor(col, 24.0);
}
vec3 applyAtmo(vec3 col, vec3 wp){
  vec3 dv = wp - cameraPosition;
  float dist = length(dv);
  vec3 vd = dv / max(dist, 0.001);
  float sunDot = max(dot(vd, uSunDir), 0.0);
  float sw = safePow(sunDot, 5.0);

  // 四时段物理大气透视色温分离：雪夜深靛蓝+山口极光微背照 · 暮色粉紫暖橙逆光 · 正午清冽冷白
  float nightF = clamp((0.03 - uSunDir.y) * 9.0, 0.0, 1.0);
  float duskF  = (1.0 - nightF) * (1.0 - smoothstep(0.14, 0.36, uSunDir.y));
  float noonF  = smoothstep(0.24, 0.48, uSunDir.y);

  // 指数距离大气透视（收轻雾浓度并自 35m 后渐起，保障河心岛望远山与木屋轮廓锐利清透）
  float distScale = mix(3.4e-5, 5.4e-5, duskF * 0.70 + nightF * 0.45);
  distScale *= mix(1.0, 0.68, noonF);
  float f = 1.0 - exp(-max(dist - 35.0, 0.0) * distScale);

  // 远景 U 形山口微弱极光背照：严格限于低海拔远山口薄雾，绝不涂绿高海拔雪山山顶！
  float altAboveWater = max(wp.y - uWaterY, 0.0);
  float lowPassOnly = smoothstep(210.0, 30.0, altAboveWater);
  float northFacing = smoothstep(-0.15, 0.85, -vd.z) * smoothstep(240.0, 920.0, dist) * lowPassOnly;
  vec3 nightHaze = vec3(0.024, 0.044, 0.094) + vec3(0.014, 0.048, 0.068) * uAurora * northFacing * 0.55;
  vec3 duskHaze  = mix(vec3(0.24, 0.20, 0.38), vec3(0.96, 0.45, 0.38), sw * 0.80 + 0.16);
  vec3 noonHaze  = mix(uHorizonCold * 0.90, vec3(0.70, 0.80, 0.92), 0.34 + sw * 0.22);

  vec3 hazeCol = mix(uHorizonCold * 0.9, uHorizonWarm * 1.1, sw);
  hazeCol = mix(hazeCol, duskHaze, duskF * 0.76);
  hazeCol = mix(hazeCol, noonHaze, noonF * 0.52);
  hazeCol = mix(hazeCol, nightHaze, nightF);

  // 解析式指数高度雾（自 45m 后轻柔渐起，保留远谷纵深同时杜绝小岛望远景发蒙）
  float ha = max(cameraPosition.y - uWaterY, 0.0);
  float hb = max(wp.y - uWaterY, 0.0);
  float fall = mix(0.036, 0.048, nightF + noonF * 0.35);
  float ea = exp(-ha * fall), eb = exp(-hb * fall);
  float denom = fall * (hb - ha);
  float avg = (abs(denom) < 1e-3) ? ea : (ea - eb) / denom;
  float mistDensity = mix(0.00042, 0.00092, duskF * 0.80 + nightF * 0.42);
  float mist = (1.0 - exp(-max(dist - 40.0, 0.0) * avg * mistDensity)) * smoothstep(45.0, 155.0, dist);
  float svm = sunVis(mix(cameraPosition.xz, wp.xz, 0.6));

  vec3 nightMist = vec3(0.026, 0.048, 0.102) + vec3(0.012, 0.040, 0.058) * uAurora * northFacing * 0.45;
  vec3 duskMist  = mix(vec3(0.32, 0.23, 0.44), vec3(1.14, 0.50, 0.40), sw * (0.38 + 0.62 * svm));
  vec3 noonMist  = mix(vec3(0.58, 0.70, 0.84), vec3(0.86, 0.92, 0.98), 0.35 + 0.45 * sw * svm);

  vec3 mistCol = mix(uHorizonCold * 0.88, uHorizonWarm * 1.25, sw * (0.25 + 0.75 * svm));
  mistCol = mix(mistCol, duskMist, duskF * 0.78);
  mistCol = mix(mistCol, noonMist, noonF * 0.55);
  mistCol = mix(mistCol, nightMist, nightF);

  // 电影级物理大气散射：Rayleigh 高海拔清透衰减 + Henyey-Greenstein Mie 前向散射光晕（写实长焦层次）
  if (uCinematicOptics > 0.01) {
    float gMie = 0.72;
    float cosTheta = dot(vd, uSunDir);
    float miePhase = (1.0 - gMie * gMie) / (4.0 * 3.14159 * safePow(max(1.0 + gMie * gMie - 2.0 * gMie * cosTheta, 0.06), 1.5));
    float mieGlow = clamp(miePhase * 0.16, 0.0, 0.85) * (1.0 - nightF) * smoothstep(30.0, 420.0, dist);
    vec3 mieCol = mix(uHorizonWarm * 1.15, vec3(1.0, 0.82, 0.62), duskF * 0.65);
    hazeCol += mieCol * mieGlow * uCinematicOptics * 0.42;
    // 远山山巅清冽 Rayleigh 蓝透视（避免发灰发糊）
    float ridgeClarity = smoothstep(80.0, 320.0, altAboveWater) * smoothstep(200.0, 1200.0, dist);
    hazeCol = mix(hazeCol, hazeCol * vec3(0.92, 0.97, 1.08), ridgeClarity * uCinematicOptics * 0.45);
  }

  // Round 59: 真实雪山多层空气透视分级——低谷缠绕轻柔层间冰蓝/柔金谷岚拉开前/中/远三层剪影，高海拔主峰突破云岚清透锐利
  if (uR59Mtn > 0.5) {
    // 1) 高海拔主峰空气更稀薄清澈：削减上层平庸灰雾，保留 2km 主峰的冷暖雕刻对比与锯齿天际线
    float peakThinAir = smoothstep(140.0, 520.0, altAboveWater);
    f *= mix(1.0, 0.66, peakThinAir);
    // 2) 中远山峦之间的层间冰川谷雾带（Inter-Ridge Valley Mist：自 320m 后渐起，保留近山麓松林清晰度同时拉开三层山峦空气深度）
    float bandAlt = smoothstep(8.0, 56.0, altAboveWater) * (1.0 - smoothstep(130.0, 300.0, altAboveWater));
    float bandDist = smoothstep(320.0, 1280.0, dist) * (1.0 - smoothstep(2600.0, 3400.0, dist) * 0.25);
    float bandWisp = 0.72 + 0.28 * texture2D(uProcNoise, wp.xz * 0.00055 + vec2(uTime * 0.0008, -0.17)).r;
    float valleyLayerMist = bandAlt * bandDist * bandWisp * mix(0.24, 0.33, duskF);
    vec3 layerMistCol = mix(
      mix(vec3(0.42, 0.56, 0.78), vec3(0.76, 0.84, 0.95), noonF * 0.65),
      mix(vec3(0.36, 0.27, 0.48), vec3(1.05, 0.56, 0.42), sw * 0.62 + 0.16),
      duskF
    );
    layerMistCol = mix(layerMistCol, vec3(0.032, 0.056, 0.112) + vec3(0.010, 0.032, 0.044) * uAurora * northFacing, nightF);
    // 远景整体空气蓝移（越远的雪山暗部被清冽 Rayleigh 钴蓝空气托起，呈现三层叠峦深度）
    vec3 alpineAirCol = mix(vec3(0.34, 0.52, 0.80), vec3(0.56, 0.70, 0.90), noonF * 0.55);
    hazeCol = mix(hazeCol, mix(alpineAirCol, hazeCol, 0.42), (1.0 - nightF) * (1.0 - duskF * 0.75) * smoothstep(320.0, 1850.0, dist) * 0.62);
    col = mix(col, hazeCol, clamp(f, 0.0, 0.62));
    col = mix(col, mistCol, clamp(mist, 0.0, 1.0) * mix(0.38, 0.52, duskF));
    col = mix(col, layerMistCol, clamp(valleyLayerMist, 0.0, 0.42));
  } else {
    col = mix(col, hazeCol, clamp(f, 0.0, 0.68));
    col = mix(col, mistCol, clamp(mist, 0.0, 1.0) * mix(0.42, 0.58, duskF));
  }

  // Round 52: all-tier zero-raymarch analytic Mie backlit air glow (perf tier included, damped on cinematic to avoid double-boost)
  if (uR52 > 0.5) {
    float r52SunAim = safePow(max(dot(vd, uSunDir), 0.0), 6.5);
    float r52DayDist = smoothstep(18.0, 260.0, dist);
    float r52DayW = (1.0 - nightF) * r52SunAim * r52DayDist;
    vec3 r52Golden = mix(vec3(1.00, 0.80, 0.52), vec3(1.00, 0.64, 0.36), clamp(duskF * 0.72 + noonF * 0.12, 0.0, 1.0));
    vec3 r52Glow = r52Golden * (0.060 + 0.040 * duskF) * r52DayW;

    vec3 r52MoonDir = normalize(vec3(-0.42, 0.48, 0.76));
    float r52MoonAim = safePow(max(dot(vd, r52MoonDir), 0.0), 5.0);
    float r52MoonW = nightF * r52MoonAim * smoothstep(18.0, 240.0, dist);
    vec3 r52Silver = mix(vec3(0.34, 0.46, 0.58), vec3(0.22, 0.46, 0.52), clamp(uAurora, 0.0, 1.0) * 0.55);
    r52Glow += r52Silver * r52MoonW * 0.075;

    float r52Veil = nightF * smoothstep(24.0, 140.0, dist) * exp(-altAboveWater * 0.045);
    vec3 r52VeilCol = mix(vec3(0.055, 0.085, 0.125), vec3(0.060, 0.130, 0.140), clamp(uAurora, 0.0, 1.0) * 0.5);
    r52Glow += r52VeilCol * r52Veil * 0.052;

    float r52CineDamp = mix(1.0, 0.48, clamp(uCinematicOptics, 0.0, 1.0));
    col += clamp(r52Glow, vec3(0.0), vec3(0.32)) * r52CineDamp;
  }
  return col;
}
// 电影级近景物理微接触阴影（沿主光方向做 6 步高度场微步进，消除 3D 石块/雪脊/脚印漂浮感）
float sampleContactShadow(vec3 wp, vec3 lDir, float distCam){
  if (uR52 > 0.5) {
    vec3 r52StepDir = safeNorm(vec3(lDir.x, max(lDir.y, 0.14), lDir.z));
    if (uCinematicOptics < 0.25) {
      // 性能档：近景 22m 内 3 步快速接触阴影
      if (distCam >= 22.0) return 1.0;
      float r52FadeP = smoothstep(22.0, 6.0, distCam);
      float r52OccP = 0.0;
      for (int i = 1; i <= 3; i++){
        float s = float(i) * 0.42;
        vec3 sp = wp + r52StepDir * s;
        float diffH = groundH(sp.xz) - sp.y;
        if (diffH > 0.015) {
          r52OccP = max(r52OccP, smoothstep(0.015, 0.24, diffH) * (1.0 - float(i) * 0.22));
        }
      }
      return 1.0 - r52OccP * 0.58 * r52FadeP;
    }
    // 高画质/电影档：5 步延伸至 68m，近景接地遮蔽略收紧
    if (distCam > 68.0) return 1.0;
    float r52Fade = smoothstep(68.0, 12.0, distCam) * uCinematicOptics;
    float r52Occ = 0.0;
    for (int i = 1; i <= 5; i++){
      float s = float(i) * 0.34;
      vec3 sp = wp + r52StepDir * s;
      float diffH = groundH(sp.xz) - sp.y;
      if (diffH > 0.015) {
        r52Occ = max(r52Occ, smoothstep(0.015, 0.24, diffH) * (1.0 - float(i) * 0.15));
      }
    }
    float r52Gain = mix(0.52, 0.58, smoothstep(30.0, 8.0, distCam));
    return 1.0 - r52Occ * r52Gain * r52Fade;
  }
  if (uCinematicOptics < 0.25 || distCam > 75.0) return 1.0;
  float fade = smoothstep(75.0, 12.0, distCam) * uCinematicOptics;
  vec3 stepDir = safeNorm(vec3(lDir.x, max(lDir.y, 0.14), lDir.z));
  float occ = 0.0;
  for (int i = 1; i <= 5; i++){
    float s = float(i) * 0.34;
    vec3 sp = wp + stepDir * s;
    float gh = groundH(sp.xz);
    float diffH = gh - sp.y;
    if (diffH > 0.015) {
      occ = max(occ, smoothstep(0.015, 0.24, diffH) * (1.0 - float(i) * 0.15));
    }
  }
  return 1.0 - occ * 0.52 * fade;
}
// Batch 56-2 + Round 59: 远山宏观 6 步手工展开指数高度场自阴影（全时段生效，正午斜阳/晨昏低阳/东北满月均投出锐利柔和的巨型山体投影；0 新增纹理槽）
float sampleMountainMacroShadow(vec3 wp, vec3 lDir, float distCam){
  float activeW = clamp(max(smoothstep(55.0, 165.0, distCam), smoothstep(12.0, 28.0, wp.y)), 0.0, 1.0);
  if (activeW <= 0.001) return 1.0;
  if (uR59Mtn > 0.5) {
    vec3 dir = safeNorm(vec3(lDir.x, max(lDir.y, 0.12), lDir.z));
    float occ = 0.0;
    if (uCinematicOptics < 0.25) {
      // 性能档 3 步快速宏观山影
      vec3 p0 = wp + dir * 55.0;
      occ = max(occ, smoothstep(0.6, 15.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, p0.xz)).r - p0.y) * 1.00);
      vec3 p1 = wp + dir * 185.0;
      occ = max(occ, smoothstep(1.2, 26.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, p1.xz)).r - p1.y) * 0.85);
      vec3 p2 = wp + dir * 490.0;
      occ = max(occ, smoothstep(2.0, 44.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, p2.xz)).r - p2.y) * 0.68);
      return mix(1.0, 1.0 - occ * 0.78, activeW);
    }
    // 高画质 / 电影级：6 步对数步进覆盖 32m..1080m 跨谷投射影，带真实距离半影衰减
    vec3 s0 = wp + dir * 32.0;
    occ = max(occ, smoothstep(0.4, 11.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, s0.xz)).r - s0.y) * 1.00);
    vec3 s1 = wp + dir * 82.0;
    occ = max(occ, smoothstep(0.7, 17.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, s1.xz)).r - s1.y) * 0.94);
    vec3 s2 = wp + dir * 180.0;
    occ = max(occ, smoothstep(1.1, 25.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, s2.xz)).r - s2.y) * 0.88);
    vec3 s3 = wp + dir * 360.0;
    occ = max(occ, smoothstep(1.6, 36.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, s3.xz)).r - s3.y) * 0.80);
    vec3 s4 = wp + dir * 660.0;
    occ = max(occ, smoothstep(2.4, 52.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, s4.xz)).r - s4.y) * 0.70);
    vec3 s5 = wp + dir * 1080.0;
    occ = max(occ, smoothstep(3.5, 74.0, texture2D(uMapCoarse, gridTexUV(uRegCoarse, s5.xz)).r - s5.y) * 0.58);
    return mix(1.0, 1.0 - occ * 0.84, activeW);
  }
  if (uCinematicOptics < 0.25) return 1.0;
  vec3 dir = safeNorm(vec3(lDir.x, max(lDir.y, 0.16), lDir.z));
  float occ = 0.0;
  vec3 sp0 = wp + dir * 42.0;
  float dh0 = texture2D(uMapCoarse, gridTexUV(uRegCoarse, sp0.xz)).r - sp0.y;
  occ = max(occ, smoothstep(0.5, 16.0, dh0) * 1.00);
  vec3 sp1 = wp + dir * 108.0;
  float dh1 = texture2D(uMapCoarse, gridTexUV(uRegCoarse, sp1.xz)).r - sp1.y;
  occ = max(occ, smoothstep(0.8, 22.0, dh1) * 0.86);
  vec3 sp2 = wp + dir * 245.0;
  float dh2 = texture2D(uMapCoarse, gridTexUV(uRegCoarse, sp2.xz)).r - sp2.y;
  occ = max(occ, smoothstep(1.2, 32.0, dh2) * 0.72);
  vec3 sp3 = wp + dir * 520.0;
  float dh3 = texture2D(uMapCoarse, gridTexUV(uRegCoarse, sp3.xz)).r - sp3.y;
  occ = max(occ, smoothstep(1.8, 46.0, dh3) * 0.56);
  return mix(1.0, 1.0 - occ * 0.72, activeW);
}
vec3 litSurface(vec3 albedo, vec3 N, vec3 wp, vec3 vd, float specAmt, float rough, float ao){
  float csmVis = sampleCSM(wp, N);
  float distCam = length(wp - cameraPosition);
  float nightM = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);
  // Round 59: 远山高海拔雪峰夜间受光平滑对齐天空实景东北冬月 (0.74, 0.265, -0.62)，山脊银边与实景月亮方向严格一致
  vec3 valleyMoonDir = normalize(vec3(-0.42, 0.62, 0.66));
  vec3 skyMoonDir    = normalize(vec3(0.74, 0.265, -0.62));
  float farMtnBlend  = (uR59Mtn > 0.5) ? clamp(max(smoothstep(70.0, 220.0, distCam), smoothstep(14.0, 48.0, wp.y)), 0.0, 1.0) : 0.0;
  vec3 moonDir       = safeNorm(mix(valleyMoonDir, skyMoonDir, farMtnBlend * 0.88));
  vec3 contactDir = nightM > 0.5 ? moonDir : uSunDir;
  float mtnShadow = sampleMountainMacroShadow(wp, contactDir, distCam);
  float skyAO = terrainSkyAO(wp.xz);
  float r52NightW = 0.0;
  float r52NightContact = 1.0;
  if (uR52 > 0.5) {
    r52NightW = clamp((0.06 - uSunDir.y) * 8.0, 0.0, 1.0);
    if (r52NightW > 0.01) {
      // R52: reuse the single contact-shadow march along blended night moonlight direction
      contactDir = normalize(mix(uSunDir, vec3(-0.42, 0.48, 0.76), r52NightW));
    }
    if (distCam < 38.0) {
      ao = mix(ao, pow(clamp(ao, 0.0, 1.0), 1.28), 0.55);
    }
  }
  float contactVis = sampleContactShadow(wp, contactDir, distCam);
  if (uR52 > 0.5 && r52NightW > 0.01) {
    r52NightContact = mix(1.0, contactVis, 0.75);
  }
  float sv = sunVis(wp.xz) * cloudShadow(wp.xz) * csmVis * contactVis * mtnShadow;
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 sunEffCol = uSunColor;
  // Round 59: 晨曦/暮色高海拔真实「日照金山 (Alpenglow)」——低太阳仰角穿过厚大气后将高山受光峰脊染成暖琥珀/玫瑰金暖晖
  if (uR59Mtn > 0.5 && nightM < 0.92) {
    float lowSunBand = (1.0 - smoothstep(0.18, 0.42, uSunDir.y)) * smoothstep(-0.04, 0.025, uSunDir.y);
    float alpenAlt = smoothstep(75.0, 360.0, wp.y);
    float alpenW = lowSunBand * alpenAlt;
    if (alpenW > 0.005) {
      vec3 alpenTint = mix(vec3(1.30, 0.80, 0.50), vec3(1.42, 0.64, 0.42), clamp((0.20 - uSunDir.y) * 4.5, 0.0, 1.0));
      sunEffCol *= mix(vec3(1.0), alpenTint, alpenW * 0.92);
    }
  }
  vec3 col = albedo * sunEffCol * ndl * sv;
  // 电影级冷暖光过渡：背光面沉入清澈冷钴天光（受 24-方位角离线 SkyAO 调制），高海拔雪峰背阴带次表面冰川蓝散射
  float mtnSkyShade = mix(1.0, mix(0.44, 1.08, skyAO), farMtnBlend);
  vec3 zenithCol = (uR59Mtn > 0.5)
    ? mix(uSkyZenith * 1.15, uSkyZenith * vec3(0.84, 1.00, 1.32), farMtnBlend * (1.0 - nightM) * 0.65)
    : uSkyZenith * 1.15;
  vec3 skyFill = mix(uGroundBounce * mix(1.0, 0.72, farMtnBlend), zenithCol, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * mtnSkyShade;
  float warmFacing = max(dot(N, normalize(vec3(uSunDir.x, 0.22, uSunDir.z))), 0.0);
  float shadowMask = 1.0 - ndl * sv;
  float highPeakW = smoothstep(18.0, 110.0, wp.y);
  // 压实背阴雪坡清冽阿尔卑斯钴蓝深度（正午不再灰白一团）
  float noonShadowDepth = (uR59Mtn > 0.5) ? (smoothstep(0.20, 0.48, uSunDir.y) * farMtnBlend) : 0.0;
  skyFill *= mix(1.0, 0.74 + 0.26 * skyAO, noonShadowDepth * shadowMask);
  vec3 glacialSss = mix(vec3(0.06, 0.16, 0.36), vec3(0.14, 0.34, 0.68), 1.0 - nightM) * shadowMask * highPeakW * mix(0.36, 0.48, farMtnBlend) * mtnSkyShade;
  vec3 amb = skyFill * (1.0 + shadowMask * mix(0.16, 0.08, farMtnBlend)) + glacialSss;
  amb += uHorizonWarm * mix(0.16, 0.11, farMtnBlend) * warmFacing * mtnSkyShade;
  amb *= mix(1.0, r52NightContact, r52NightW);
  // 纯粹冷蓝夜空月光/星光漫反射（接入 CSM + 远山宏观山脊自阴影 + SkyAO，拉出雪峰刀削银脊与极光冷辉）
  if (nightM > 0.001){
    float moonNdl = max(dot(N, moonDir), 0.0);
    float moonShadow = mix(0.18, 1.0, csmVis * contactVis * mtnShadow);
    // 实景月光勾边（面朝东北冬月的雪峰高脊泛起清冷银白月华）
    float lunarRim = (uR59Mtn > 0.5) ? (safePow(1.0 - max(dot(N, -vd), 0.0), 2.8) * max(dot(N, skyMoonDir) * 0.5 + 0.5, 0.0) * farMtnBlend * highPeakW) : 0.0;
    amb += vec3(0.064, 0.106, 0.202) * nightM * clamp(N.y * 0.55 + 0.45, 0.0, 1.0) * mtnSkyShade;
    // 极光物理天光反光：仅极克制映在高海拔向北白雪坡面，让天顶极光真正照亮雪脊
    if (uR59Mtn > 0.5 && uAurora > 0.05 && farMtnBlend > 0.05) {
      float auroraFace = clamp(N.y * 0.65 + max(-N.z, 0.0) * 0.55, 0.0, 1.0) * smoothstep(35.0, 260.0, wp.y);
      amb += vec3(0.018, 0.068, 0.056) * uAurora * auroraFace * farMtnBlend * nightM * mtnSkyShade;
    }
    col += albedo * vec3(0.22, 0.34, 0.54) * (moonNdl * moonShadow * mix(1.0, 1.62, farMtnBlend) + lunarRim * 0.68 * moonShadow) * nightM * ao * r52NightContact;
  }
  // 河心小岛互动圣诞树环境光晕（随 4 套主题变色，按物理照度仅在暮色/雪夜显现，正午强日光下不染黄雪面）+ 烟花闪光
  float treeNightW = clamp((0.26 - uSunDir.y) * 3.8, 0.0, 1.0);
  float dTree = length(wp.xz - uTreePos.xz);
  float treeHalo = exp(-dTree * 0.065) * uTreeGlow * treeNightW * (0.35 + 0.65 * clamp(N.y, 0.0, 1.0));
  col += albedo * uTreeGlowColor * treeHalo * 0.56 * ao;
  col += albedo * uFireworkFlash * (0.45 + 0.55 * clamp(N.y * 0.65 + 0.35, 0.0, 1.0)) * 2.85 * ao;
  col += albedo * amb * ao;
  if (specAmt > 0.001){
    float aaRough = clamp(rough, 0.04, 1.0);
    vec3 h = safeNorm(uSunDir - vd);
    float ndh = clamp(dot(N, h), 0.0, 1.0);
    float p = exp2(9.0*(1.0 - aaRough) + 1.0);
    float fres = 0.04 + 0.96*safePow(1.0 - clamp(dot(N, -vd), 0.0, 1.0), 5.0);
    col += uSunColor * sv * ndl * specAmt * fres * safePow(ndh, p) * (p + 8.0) * 0.036;
  }
  return sanitizeColor(col, 16.0);
}
`;

// ── Fragment-only Geometric Specular Anti-Aliasing (Kaplanyan / Toksvig) ─────
const FRAG_SPEC_AA = /* glsl */`
float geometricSpecularAA(vec3 N, float roughness){
  vec3 dndu = dFdx(N);
  vec3 dndv = dFdy(N);
  float variance = 0.25 * (dot(dndu, dndu) + dot(dndv, dndv));
  float kernelR2 = min(2.0 * variance, 0.22);
  return sqrt(clamp(roughness * roughness + kernelR2, 0.0025, 1.0));
}
`;

// ── Sky ──────────────────────────────────────────────────────────────────────
export const skyVert = /* glsl */`
varying vec3 vWp;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz;
  vec4 clip = projectionMatrix * viewMatrix * wp;
  gl_Position = vec4(clip.xy, clip.w * 0.999998, clip.w);
}
`;
export const skyFrag = (common) => /* glsl */`
${common}
varying vec3 vWp;
void main(){
  vec3 d = normalize(vWp - cameraPosition);
  gl_FragColor = vec4(skyRadiance(d), 1.0);
}
`;

// ── Terrain ──────────────────────────────────────────────────────────────────
export const terrainVert = (common) => /* glsl */`
${common}
varying vec3 vWp;
varying vec3 vN;
uniform sampler2D uTracks;
uniform vec3 uTrackReg;
uniform float uTrackDispEnable;
void main(){
  vec3 p = position;
  vec3 wN = normalize(mat3(modelMatrix) * normal);
  vec3 wp0 = (modelMatrix * vec4(p, 1.0)).xyz;
  // 严格保持 CPU-GPU 地形顶点高度一致性：自然收敛的厚雪踩踏下陷（-7.5cm）与外圈挤雪唇边（+2.4cm），移动流畅档关闭位移
  if (uWinter > 0.5 && uTrackDispEnable > 0.5){
    vec2 tuv = clamp(mapUV(uTrackReg, wp0.xz), 0.001, 0.999);
    vec2 trk = texture2D(uTracks, tuv).rg;
    p.y -= trk.r * 0.075 - trk.g * 0.024;
  }
  vWp = (modelMatrix * vec4(p, 1.0)).xyz;
  vN = wN;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;
export const terrainFrag = (common) => /* glsl */`
${common}
${FRAG_SPEC_AA}
varying vec3 vWp;
varying vec3 vN;
uniform vec2 uTrackA;
uniform vec2 uTrackB;
uniform sampler2D uTracks;
uniform vec3 uTrackReg;
uniform float uTrackTexel;
uniform float uTrackDispEnable;
uniform float uPaperIndent;
uniform float uGlintMaxDist;
// Round 52 Batch 2: 室外核心区 Cycles 光照图仅绑定在 terrainFrag（严守 WebGL2 16/16 纹理槽上限）
uniform sampler2D uValleyCoreMap;
uniform vec4      uValleyCoreBounds;
uniform float     uHasValleyCoreMap;
uniform float     uValleyCoreWarmPeak;

vec4 sampleValleyCore(vec2 xz){
  if (uHasValleyCoreMap < 0.5 || uValleyCoreBounds.z <= 0.0) return vec4(1.0, 0.0, 1.0, 0.0);
  vec2 uv = (xz - uValleyCoreBounds.xy) * uValleyCoreBounds.zw;
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return vec4(1.0, 0.0, 1.0, 0.0);
  float ex = smoothstep(0.0, 0.075, uv.x) * smoothstep(1.0, 0.925, uv.x);
  float ez = smoothstep(0.0, 0.085, uv.y) * smoothstep(1.0, 0.915, uv.y);
  vec3 s = texture2D(uValleyCoreMap, uv).rgb;
  return vec4(s, ex * ez);
}

// 3A 贴图化宏观风吹雪浪高度场（1 次硬件纹理采样取代 3 层 FBM 循环，零 ALU 瓶颈）
float snowDriftTex(vec2 p, vec2 wDir){
  vec4 n = texture2D(uProcNoise, p * 0.018 + vec2(0.13, 0.27));
  float ridge = sin(dot(p, wDir) * 0.62 + n.r * 4.2) * 0.48;
  float pillow = (n.g - 0.5) * 0.62 + (n.r - 0.5) * 0.34;
  return ridge + pillow;
}

// 生产级高度对比混合（Height-Lerp）：让白雪优先嵌满岩层缝隙与低洼冲沟，凸起花岗岩棱角锋利透出
float heightLerpMask(float hA, float hB, float weightB, float contrast){
  float w = clamp(weightB, 0.0, 1.0);
  float a = hA + (1.0 - w);
  float b = hB + w;
  float ma = max(a, b) - max(contrast, 0.02);
  float ba = max(a - ma, 0.0);
  float bb = max(b - ma, 0.0);
  return bb / max(ba + bb, 1e-4);
}

void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);

  // 1) 精确半像素对齐采样 2048² Linear 烘焙宏观法线（float32 Scharr）与物理侵蚀 RGBA Splatmap
  vec2 tUV = terrainTexUV(vWp.xz);
  vec3 macroN = safeNorm(texture2D(uNormalMacro, tUV).rgb * 2.0 - 1.0);
  vec4 splat = texture2D(uSplatMap, tUV);
  float splatSnow = splat.r;
  float splatRock = splat.g;
  float splatWet  = splat.b;
  float splatForest = splat.a;

  // 域边缘安全过渡：域内主导 Scharr 宏观地质法线（清晰展现树枝状水力冲沟与热力倒石堆）
  vec2 domUV = (vWp.xz - uTerrainOrigin) / max(uTerrainSize, vec2(1.0)) + 0.5;
  float inDom = 1.0 - smoothstep(0.47, 0.50, max(abs(domUV.x - 0.5), abs(domUV.y - 0.5)));
  vec3 baseN = safeNorm(mix(normalize(vN), macroN, inDom));
  vec3 N = baseN;

  vec2 uvw = vWp.xz;
  float nearW = 1.0 - smoothstep(4.0, 26.0, dist);
  float snowNearW = 1.0 - smoothstep(12.0, 56.0, dist);
  float slope = clamp(1.0 - baseN.y, 0.0, 1.0);
  float relH = vWp.y - uWaterY;
  float steepW = smoothstep(0.74, 0.54, baseN.y);

  // 近景轻量微视差偏移（单次贴图采样，彻底移除运行时 Voronoi 循环）
  vec4 microN0 = texture2D(uProcNoise, uvw * 0.24);
  if (nearW > 0.01 && baseN.y > 0.65 && vd.y < -0.02){
    vec2 stp = vd.xz / max(0.30, -vd.y) * 0.036 * nearW;
    float hh = (uWinter > 0.5) ? microN0.g : (microN0.b * 0.6 + microN0.g * 0.4);
    uvw += stp * (1.0 - hh);
  }

  vec2 wDirN = safeNorm(vec3(uWindDir.x, 0.0, uWindDir.y)).xz;
  float drift0 = snowDriftTex(uvw, wDirN);
  float grain0 = microN0.g;

  // 2) 提前计算雪/岩/湿岸权重：纯雪谷底跳过全部 9 次陡崖三平面采样，大幅降低片元带宽！
  float shoreKeep = uWinter > 0.5
    ? smoothstep(-0.02, 0.11, relH + (microN0.r - 0.5) * 0.05)
    : smoothstep(0.08, 0.36, relH + (microN0.r - 0.5) * 0.14);
  float valleyFlat = shoreKeep * (1.0 - smoothstep(18.0, 62.0, relH)) * smoothstep(0.26, 0.12, slope);
  float rockWarp = texture2D(uProcNoise, vec2((vWp.x - vWp.z) * 0.0022 + vWp.y * 0.0032, (vWp.x + vWp.z) * 0.0020)).r;

  float snowWeight = clamp(max(splatSnow, valleyFlat * 0.94) - splatRock * 0.34 * (1.0 - valleyFlat), 0.0, 1.0);
  if (uWinter <= 0.5) {
    float summerLine = 260.0 + uSnowUp * 0.45 + 90.0 * (rockWarp - 0.5);
    snowWeight *= smoothstep(summerLine, summerLine + 80.0, relH);
  }

  // 仅在有岩石/陡崖露出时采样扫描 PBR rock（Round 59: 中远山切换双频错角超宏观反平铺岩理，彻底杜绝百米崖壁11.7m格子平铺！）
  vec3 rockCol = vec3(0.11, 0.13, 0.17);
  vec3 pbrRockOrm = vec3(0.88, 0.86, 0.0);
  vec3 pbrRockNDelta = vec3(0.0);
  float rockH0 = 0.5;
  bool needRock = (valleyFlat < 0.92) || (shoreKeep < 0.98) || (snowWeight < 0.88);
  if (needRock) {
    float farRockBlend = (uR59Mtn > 0.5) ? smoothstep(75.0, 260.0, dist) : 0.0;
    float rockScale = 0.085;
    vec3 pbrRockAlb = vec3(0.20);
    vec4 rockProc;
    if (farRockBlend > 0.98) {
      // 远山零平铺：双频错角域扭曲地质噪声 + 宏观扫描岩纹理（92m 与 240m 双尺度，完全消除重复网格！）
      vec2 wWarp = texture2D(uProcNoise, vec2(vWp.x * 0.0021, vWp.z * 0.0021) + vec2(0.17, -0.23)).rg * 2.0 - 1.0;
      vec3 aw = vec3(safePow(abs(baseN.x), 3.0), safePow(abs(baseN.y), 3.0), safePow(abs(baseN.z), 3.0));
      aw /= max(aw.x + aw.y + aw.z, 1e-4);
      vec2 domP = (aw.x >= aw.z) ? vec2(vWp.z, vWp.y * 1.15) : vec2(vWp.x, vWp.y * 1.15);
      vec2 uvMacro1 = domP * 0.0115 + wWarp * 0.34;
      vec2 uvMacro2 = vec2(domP.x * 0.80 - domP.y * 0.60, domP.x * 0.60 + domP.y * 0.80) * 0.0046 - wWarp * 0.28 + vec2(0.41, 0.19);
      vec3 rA1 = texture2D(uPbrRockAlbedo, uvMacro1).rgb;
      vec3 rA2 = texture2D(uPbrRockAlbedo, uvMacro2).rgb;
      pbrRockAlb = mix(rA1, rA2, 0.52);
      pbrRockOrm = mix(texture2D(uPbrRockOrm, uvMacro1).rgb, texture2D(uPbrRockOrm, uvMacro2).rgb, 0.52);
      vec3 nM1 = texture2D(uPbrRockNormal, uvMacro1).rgb * 2.0 - 1.0;
      vec3 nM2 = texture2D(uPbrRockNormal, uvMacro2).rgb * 2.0 - 1.0;
      vec3 nMix = nM1 * 0.55 + nM2 * 0.45;
      pbrRockNDelta = (aw.x >= aw.z) ? vec3(0.0, nMix.y, nMix.x) : vec3(nMix.x, nMix.y, 0.0);
      rockProc = texture2D(uProcNoise, domP * 0.014 + wWarp * 0.42 + vec2(0.17, -0.09));
    } else if (steepW < 0.08) {
      vec2 ruv = vWp.xz * rockScale;
      pbrRockAlb = texture2D(uPbrRockAlbedo, ruv).rgb;
      pbrRockOrm = texture2D(uPbrRockOrm, ruv).rgb;
      vec3 rNorY = texture2D(uPbrRockNormal, ruv).rgb * 2.0 - 1.0;
      pbrRockNDelta = vec3(rNorY.x, 0.0, -rNorY.y);
      rockProc = texture2D(uProcNoise, vWp.xz * 0.024);
    } else {
      vec3 aw = vec3(safePow(abs(baseN.x), 4.0), safePow(abs(baseN.y), 4.0), safePow(abs(baseN.z), 4.0));
      aw /= max(aw.x + aw.y + aw.z, 1e-4);
      vec3 rAlbX = texture2D(uPbrRockAlbedo, vWp.zy * rockScale).rgb;
      vec3 rAlbY = texture2D(uPbrRockAlbedo, vWp.xz * rockScale).rgb;
      vec3 rAlbZ = texture2D(uPbrRockAlbedo, vWp.xy * rockScale).rgb;
      pbrRockAlb = rAlbX * aw.x + rAlbY * aw.y + rAlbZ * aw.z;

      vec3 rOrmX = texture2D(uPbrRockOrm, vWp.zy * rockScale).rgb;
      vec3 rOrmY = texture2D(uPbrRockOrm, vWp.xz * rockScale).rgb;
      vec3 rOrmZ = texture2D(uPbrRockOrm, vWp.xy * rockScale).rgb;
      pbrRockOrm = rOrmX * aw.x + rOrmY * aw.y + rOrmZ * aw.z;

      vec3 rNorX = texture2D(uPbrRockNormal, vWp.zy * rockScale).rgb * 2.0 - 1.0;
      vec3 rNorY = texture2D(uPbrRockNormal, vWp.xz * rockScale).rgb * 2.0 - 1.0;
      vec3 rNorZ = texture2D(uPbrRockNormal, vWp.xy * rockScale).rgb * 2.0 - 1.0;
      pbrRockNDelta = vec3(0.0, rNorX.y, rNorX.x) * aw.x + vec3(rNorY.x, 0.0, -rNorY.y) * aw.y + vec3(rNorZ.x, rNorZ.y, 0.0) * aw.z;

      vec2 domRockUV = (aw.x >= aw.z) ? vec2(vWp.z, vWp.y) : vec2(vWp.x, vWp.y);
      rockProc = texture2D(uProcNoise, domRockUV * 0.022 + vec2(0.17, -0.09));
      if (farRockBlend > 0.01) {
        vec2 uvM = domRockUV * 0.0115 + vec2(0.23, -0.17);
        pbrRockAlb = mix(pbrRockAlb, texture2D(uPbrRockAlbedo, uvM).rgb, farRockBlend);
        pbrRockOrm = mix(pbrRockOrm, texture2D(uPbrRockOrm, uvM).rgb, farRockBlend);
        vec3 nM = texture2D(uPbrRockNormal, uvM).rgb * 2.0 - 1.0;
        vec3 nMD = (aw.x >= aw.z) ? vec3(0.0, nM.y, nM.x) : vec3(nM.x, nM.y, 0.0);
        pbrRockNDelta = mix(pbrRockNDelta, nMD, farRockBlend);
      }
    }
    // Round 59 v2: 非周期冰蚀花岗岩断层与碎裂节理（彻底移除规则水平波浪横杠，仅留有机断裂岩纹与碎雪挂边）
    vec2 geoWarp = texture2D(uProcNoise, vec2(vWp.x * 0.0024 - vWp.z * 0.0018, vWp.y * 0.0032)).rg * 2.0 - 1.0;
    vec4 macroGeo = texture2D(uProcNoise, vec2((vWp.x + vWp.z) * 0.0038 + geoWarp.x * 0.35, vWp.y * 0.0062 + geoWarp.y * 0.28) + vec2(0.31, -0.19));
    vec4 mesoGeo  = texture2D(uProcNoise, vec2((vWp.x * 0.72 - vWp.z * 0.69) * 0.012, vWp.y * 0.015 + geoWarp.x * 0.22) + vec2(-0.17, 0.41));
    float vertJoint = smoothstep(0.18, 0.84, macroGeo.g * 0.56 + mesoGeo.b * 0.44);
    float ridgeFissure = smoothstep(0.14, 0.78, rockProc.a);
    float strata = (uR59Mtn > 0.5)
      ? clamp(macroGeo.r * 0.55 + mesoGeo.r * 0.45, 0.0, 1.0)
      : (0.5 + 0.5 * sin(vWp.y * 0.22 + (vWp.x + vWp.z) * 0.032 + rockWarp * 7.8 + macroGeo.r * 3.4));
    rockH0 = clamp(mix(strata * 0.28 + rockProc.g * 0.34 + ridgeFissure * 0.20 + vertJoint * 0.18, dot(pbrRockAlb, vec3(0.35, 0.40, 0.25)) * 2.65, 0.42), 0.0, 1.0);
    if (uR59Mtn > 0.5) {
      // 真实高寒花岗岩/板岩：深靛青岩缝 -> 冷钢青花岗岩体 -> 银灰霜岩棱（零暖棕脏泥、零平铺网格）
      vec3 graniteDark = vec3(0.052, 0.068, 0.102);
      vec3 graniteMid  = vec3(0.155, 0.186, 0.236);
      vec3 graniteHi   = vec3(0.285, 0.324, 0.386);
      float gVal = clamp(rockProc.r * 0.28 + rockH0 * 0.54 + mesoGeo.g * 0.18, 0.0, 1.0);
      vec3 procRockCol = mix(graniteDark, mix(graniteMid, graniteHi, smoothstep(0.42, 0.90, gVal)), smoothstep(0.08, 0.84, gVal));
      float pbrLum = dot(pbrRockAlb, vec3(0.299, 0.587, 0.114));
      vec3 coolScanRock = vec3(pbrLum * 0.82, pbrLum * 0.94, pbrLum * 1.14);
      rockCol = mix(procRockCol, coolScanRock * 1.15, mix(0.46, 0.26, farRockBlend));
      rockCol *= 0.68 + 0.48 * rockWarp;
      rockCol *= 0.68 + 0.42 * smoothstep(0.06, 0.44, rockProc.a);
      rockCol *= 0.82 + 0.34 * macroGeo.r;
      // 有机碎裂霜雪微点（非周期！杜绝水平条带感），仅点缀在陡岩细缝与微平台上
      float frostDust = smoothstep(0.56, 0.86, mesoGeo.r * 0.55 + rockH0 * 0.45) * smoothstep(0.35, 0.80, macroGeo.g) * steepW * 0.46;
      rockCol = mix(rockCol, vec3(0.60, 0.70, 0.84), frostDust);
    } else {
      vec3 procRockCol = mix(vec3(0.036, 0.048, 0.072), vec3(0.210, 0.240, 0.292), clamp(rockProc.r * 0.36 + rockH0 * 0.64, 0.0, 1.0));
      rockCol = mix(procRockCol, pbrRockAlb * vec3(0.84, 0.92, 1.08), 0.72);
      rockCol *= 0.62 + 0.56 * rockWarp;
      rockCol *= 0.62 + 0.48 * smoothstep(0.06, 0.42, rockProc.a);
      rockCol *= 0.80 + 0.36 * macroGeo.r;
      float frostEdge = smoothstep(0.54, 0.88, rockH0) * steepW * 0.38;
      rockCol = mix(rockCol, vec3(0.54, 0.66, 0.82), frostEdge);
    }
  }

  // Round 59 v3: 3D 陡崖抗拉伸岩雪融合——缓坡沿用 2048² 冲沟 Splatmap，陡壁(>38°)平滑切换含 Y 维度的真 3D 碎雪/岩架场，彻底杜绝任何垂直拉条！
  vec2 triWallUV = (abs(baseN.x) >= abs(baseN.z)) ? vec2(vWp.z, vWp.y * 1.15) : vec2(vWp.x, vWp.y * 1.15);
  float snowBreakMacro = texture2D(uProcNoise, triWallUV * 0.0052 + vec2(0.17, -0.31)).r;
  float snowBreakMeso  = texture2D(uProcNoise, vec2(triWallUV.x * 0.0145 - triWallUV.y * 0.011, triWallUV.y * 0.0165 + triWallUV.x * 0.009) + vec2(0.41, 0.23)).g;
  float snowBreakFine  = texture2D(uProcNoise, triWallUV * 0.036 + vec2(-0.29, 0.57)).b;
  float cliffAntiStretch = (uR59Mtn > 0.5) ? (smoothstep(0.80, 0.58, baseN.y) * smoothstep(75.0, 240.0, dist) * (1.0 - valleyFlat)) : 0.0;
  // 在陡峭崖壁上用 3D 世界坐标的物理坡度+碎雪架接管 2D XZ 俯视 Splatmap，彻底粉碎垂直拉伸白带
  float triSnowWeight = clamp(
    smoothstep(0.50, 0.84, baseN.y) * 0.92
    + (snowBreakMacro - 0.48) * 0.48
    + (snowBreakMeso - 0.50) * 0.36
    + (snowBreakFine - 0.50) * 0.22
    + smoothstep(220.0, 560.0, relH) * 0.14,
    0.0, 1.0
  );
  float blendedSnowWeight = mix(snowWeight, triSnowWeight, cliffAntiStretch * 0.88);
  float snowMicroH = (uR59Mtn > 0.5)
    ? clamp(0.32 + drift0 * 0.14 * smoothstep(240.0, 28.0, dist) + (1.0 - rockH0) * 0.24 + snowBreakMacro * 0.24 + snowBreakMeso * 0.18 + snowBreakFine * 0.10, 0.0, 1.0)
    : clamp(0.46 + drift0 * 0.24 + (1.0 - rockH0) * 0.34, 0.0, 1.0);
  float contrast = mix(0.14, 0.068, steepW);
  float effSnowWeight = (uR59Mtn > 0.5)
    ? clamp(blendedSnowWeight * 1.12 + (snowBreakMeso - 0.5) * 0.24 * (1.0 - valleyFlat) + (1.0 - steepW) * 0.14 * smoothstep(12.0, 95.0, relH) - splatRock * (1.0 - cliffAntiStretch * 0.72) * 0.16 * steepW, 0.0, 1.0)
    : snowWeight;
  float snowM = heightLerpMask(rockH0, snowMicroH, effSnowWeight, contrast);
  snowM = mix(snowM, 1.0, valleyFlat * 0.94);
  // 极陡峭壁（坡度 > 42°）保留凌厉冷青花岗岩裸岩，雪自然破碎挂于 3D 岩架与裂隙
  snowM *= 1.0 - smoothstep(0.68, 0.44, baseN.y) * mix(0.84, 0.68, uR59Mtn);
  snowM *= shoreKeep;

  // B 通道双海拔复用：低海拔(<6m)为河岸湿砾；高海拔(>155m)为冰斗冰川蓝冰露头
  float lowShoreMask = 1.0 - smoothstep(2.5, 8.5, relH);
  float wetEdge = uWinter > 0.5 ? (0.045 + 0.045 * microN0.r) : (0.28 + 0.28 * microN0.r);
  float splatWetEff = uWinter > 0.5 ? (splatWet * lowShoreMask * (1.0 - smoothstep(-0.01, 0.10, relH)) * 0.58) : (splatWet * lowShoreMask * 0.88);
  float wetM = clamp(max(splatWetEff, 1.0 - smoothstep(-0.02, wetEdge + 0.05, relH)), 0.0, 1.0);
  float glacierIceM = (uR59Mtn > 0.5) ? (splatWet * smoothstep(145.0, 260.0, relH) * (1.0 - steepW * 0.55)) : 0.0;
  float rockM = clamp(max(splatRock, steepW) * (1.0 - snowM * 0.84), 0.0, 1.0);

  // 3) 扫描雪面 PBR 按距离跳过近景层（远山 85% 像素省去 3 次纹理读取）
  vec3 pbrSnowAlb = vec3(0.82, 0.86, 0.92);
  vec3 pbrSnowOrm = vec3(0.92, 0.86, 0.0);
  vec3 pbrSnowNor = vec3(0.0, 0.0, 1.0);
  if (snowM > 0.01) {
    vec2 midUv = uvw * 0.055 + vec2(0.37, 0.19);
    pbrSnowAlb = texture2D(uPbrSnowAlbedo, midUv).rgb;
    pbrSnowOrm = texture2D(uPbrSnowOrm, midUv).rgb;
    pbrSnowNor = (texture2D(uPbrSnowNormal, midUv).rgb * 2.0 - 1.0) * 0.55;
    if (snowNearW > 0.02) {
      vec2 nearUv = uvw * 0.22;
      pbrSnowAlb = mix(pbrSnowAlb, texture2D(uPbrSnowAlbedo, nearUv).rgb, snowNearW * 0.72);
      pbrSnowOrm = mix(pbrSnowOrm, texture2D(uPbrSnowOrm, nearUv).rgb, snowNearW * 0.72);
      vec3 pbrSnowNorNear = texture2D(uPbrSnowNormal, nearUv).rgb * 2.0 - 1.0;
      pbrSnowNor = mix(pbrSnowNor, pbrSnowNorNear, snowNearW);
    }
  }

  float peb = microN0.b;
  float cracks = 1.0 - smoothstep(0.05, 0.35, microN0.a);
  vec3 siltCol = mix(vec3(0.14, 0.15, 0.18), vec3(0.25, 0.26, 0.29), microN0.g);
  siltCol = mix(siltCol, vec3(0.20, 0.22, 0.26), smoothstep(0.42, 0.82, peb) * 0.48);

  vec3 alb = mix(rockCol, siltCol, wetM * (1.0 - steepW * 0.8));
  alb *= 1.0 - 0.28 * wetM * (1.0 - snowM * 0.72);

  // AgX 友好雪地线性反照率：融合扫描雪面 PBR Albedo 与风吹雪浪冷暖过渡（远山 >220m 平滑淡出高频周期风纹，防大雪坡搓衣板）
  float nearDriftVis = drift0 * smoothstep(220.0, 24.0, dist);
  vec3 snowTone = mix(vec3(0.50, 0.58, 0.72), vec3(0.72, 0.77, 0.85), clamp(nearDriftVis * 0.55 + 0.50, 0.0, 1.0));
  vec3 snowCol = snowTone * mix(vec3(1.0), pbrSnowAlb * 1.12, 0.65);
  snowCol *= 0.985 + 0.03 * grain0 * snowNearW;
  // Round 59: 高海拔冰斗冰川蓝冰露头微着色（冷翡翠冰川青，带细密冰缝起伏）
  if (glacierIceM > 0.02) {
    float crev = texture2D(uProcNoise, vWp.xz * 0.016 + vec2(0.11, -0.23)).a;
    vec3 iceTint = mix(vec3(0.28, 0.49, 0.68), vec3(0.56, 0.74, 0.88), smoothstep(0.15, 0.75, crev));
    snowCol = mix(snowCol, iceTint, glacierIceM * 0.58);
  }
  float snowLip = smoothstep(0.24, 0.50, snowM) * (1.0 - smoothstep(0.60, 0.86, snowM));
  snowCol += vec3(0.04, 0.055, 0.075) * snowLip * (1.0 - valleyFlat);
  alb = mix(alb, snowCol, snowM);

  // Round 59 v2: 远景亚高山针叶林冠生态绒毯（自然衔接3D松林向上攀爬至林线带，消除山麓惨白空地！）
  float farForestTapestry = 0.0;
  if (uR59Mtn > 0.5 && dist > 95.0 && splatForest > 0.06 && relH > 2.0 && relH < 215.0) {
    float fDistW = smoothstep(95.0, 260.0, dist) * (1.0 - smoothstep(1950.0, 2850.0, dist) * 0.32);
    float fAltW  = smoothstep(2.0, 12.0, relH) * (1.0 - smoothstep(130.0, 200.0, relH));
    vec4 cN1 = texture2D(uProcNoise, vWp.xz * 0.028 + vec2(0.19, 0.43));
    vec4 cN2 = texture2D(uProcNoise, vWp.xz * 0.088 - vec2(0.31, 0.17));
    float canopyDots = smoothstep(0.22, 0.74, cN1.r * 0.52 + cN2.g * 0.48);
    float clumpMask = smoothstep(0.06, 0.46, splatForest) * (0.52 + 0.48 * smoothstep(0.20, 0.70, cN1.g));
    farForestTapestry = fDistW * fAltW * clumpMask * (0.42 + 0.58 * canopyDots) * (1.0 - steepW * 0.85);
    if (farForestTapestry > 0.01) {
      // 深墨北欧雪杉针叶林带 + 树冠顶覆初雪颗粒（自然浓密、不泛荧光绿）
      vec3 spruceDark = vec3(0.020, 0.044, 0.036);
      vec3 spruceSnowTop = vec3(0.24, 0.31, 0.37);
      vec3 canopyCol = mix(spruceDark, spruceSnowTop, smoothstep(0.60, 0.90, cN2.r) * 0.55);
      alb = mix(alb, canopyCol, clamp(farForestTapestry * 0.88, 0.0, 0.88));
      vec3 canopyN = safeNorm(vec3((cN2.r - 0.5) * 0.68 * farForestTapestry, 1.0, (cN2.g - 0.5) * 0.68 * farForestTapestry));
      N = blendWhiteoutY(N, canopyN);
    }
  }

  // 4) UDN / Whiteout 法线融合（近景风吹雪纹限 165m 防远山搓衣板 + 远峰大尺度非周期冰川风脊法线）+ Specular AA
  if (snowM > 0.02){
    if (dist < 165.0) {
      float driftFade = smoothstep(165.0, 14.0, dist);
      float dE = 0.45;
      float dX = snowDriftTex(uvw + vec2(dE, 0.0), wDirN);
      float dZ = snowDriftTex(uvw + vec2(0.0, dE), wDirN);
      vec3 driftDet = safeNorm(vec3(-(dX - drift0) / dE * 0.50 * snowM * driftFade, 1.0, -(dZ - drift0) / dE * 0.50 * snowM * driftFade));
      N = blendWhiteoutY(N, driftDet);
    }
    // 远山 50m–1500m 大尺度非周期冰川雪脊/风吹雪坡起伏法线（85m + 210m 错角扭曲，零周期条纹）
    if (dist > 45.0 && dist < 1550.0) {
      float farRidgeW = smoothstep(45.0, 140.0, dist) * smoothstep(1550.0, 320.0, dist) * snowM * (1.0 - valleyFlat * 0.85);
      if (farRidgeW > 0.01) {
        vec2 ruvA = vWp.xz * 0.0085 + vec2(0.13, -0.27);
        vec2 ruvB = vec2(vWp.x * 0.62 - vWp.z * 0.78, vWp.x * 0.78 + vWp.z * 0.62) * 0.0042 + vec2(-0.41, 0.19);
        vec2 gA = texture2D(uProcNoise, ruvA).rg * 2.0 - 1.0;
        vec2 gB = texture2D(uProcNoise, ruvB).ba * 2.0 - 1.0;
        vec2 macroSlope = (gA * 0.55 + gB * 0.45) * 0.24 * farRidgeW;
        N = blendWhiteoutY(N, safeNorm(vec3(macroSlope.x, 1.0, macroSlope.y)));
      }
    }

    if (dist < 280.0) {
      float pbrSFade = smoothstep(280.0, 8.0, dist) * snowM * 0.64;
      vec3 scanSnowDet = safeNorm(vec3(pbrSnowNor.x * pbrSFade, 1.0, -pbrSnowNor.y * pbrSFade));
      N = blendWhiteoutY(N, scanSnowDet);
    }
  }

  // 陡崖采用离线扫描 PBR rock normal_gl（远山平滑切换双频非周期宏观岩法线，消除 11.7m 平铺与横条纹）
  if (needRock && snowM < 0.96 && dist < 1650.0){
    float rockDetailFade = smoothstep(1650.0, 32.0, dist);
    float rockStr = clamp(rockM * 0.90 + steepW * 0.65, 0.0, 1.0) * (1.0 - snowM * 0.74) * rockDetailFade;
    float strataSlope = (uR59Mtn > 0.5)
      ? ((texture2D(uProcNoise, vec2(vWp.x * 0.0085, vWp.y * 0.012 + vWp.z * 0.0065)).g - 0.5) * 0.44 * steepW)
      : (cos(vWp.y * 0.22 + (vWp.x + vWp.z) * 0.032 + rockWarp * 6.8) * 0.38 * steepW);
    float nMul = (uR59Mtn > 0.5) ? mix(1.42, 0.95, smoothstep(90.0, 420.0, dist)) : 1.48;
    vec3 rockDetN = safeNorm(vec3(
      (pbrRockNDelta.x * nMul + baseN.x * strataSlope) * rockStr,
      1.0,
      (pbrRockNDelta.z * nMul + baseN.z * strataSlope) * rockStr
    ));
    N = blendWhiteoutY(N, rockDetN);
  }

  // 局部凹缝、ORM 物理 AO 与水力冲沟 Cavity AO（叠加远景针叶林冠自遮蔽）
  float pbrAO = mix(pbrRockOrm.r, pbrSnowOrm.r, snowM);
  float ao = 1.0 - 0.22 * cracks * nearW * (1.0 - snowM) - 0.14 * (1.0 - peb) * nearW * wetM;
  float gullyCavity = mix(0.76 + 0.26 * rockH0, 0.82 + 0.20 * clamp(nearDriftVis * 0.5 + 0.5, 0.0, 1.0), snowM);
  float erosionRelief = 1.0 - 0.24 * splatSnow * splatRock * (1.0 - valleyFlat) * (1.0 - rockH0);
  ao *= gullyCavity * erosionRelief * mix(0.78, 1.06, pbrAO);
  ao *= (1.0 - farForestTapestry * 0.28);

  // ORM 物理粗糙度 + Geometric Specular AA 抗闪烁
  float farAntiAlias = smoothstep(260.0, 1100.0, dist);
  float pbrRough = mix(pbrRockOrm.g, pbrSnowOrm.g, snowM);
  float specAmt = mix(0.04 + wetM * 0.44 + snowM * 0.045 + glacierIceM * 0.26, 0.02 + glacierIceM * 0.18, farAntiAlias * (1.0 - wetM));
  specAmt *= (1.0 - farForestTapestry * 0.85);
  float rough = mix(pbrRough, 0.26, wetM * (1.0 - snowM * 0.7));
  rough = mix(rough, 0.34, glacierIceM * 0.65);
  rough = mix(rough, 0.94, farForestTapestry);
  rough = geometricSpecularAA(N, mix(rough, max(rough, 0.90), farAntiAlias));

  // 高精度近景真 3D 立体踩雪（Steep POM 8 步视差遮蔽 + -7.5cm 下陷 / +2.4cm 挤雪唇边 + 克制冷蓝阴影 + 真相纸面压痕）
  float trackPitShadow = 0.0;
  float trackGlaze = 0.0;
  if (uWinter > 0.5){
    vec2 tuvBase = clamp(mapUV(uTrackReg, vWp.xz), 0.001, 0.999);
    vec2 trk0 = texture2D(uTracks, tuvBase).rg;
    vec2 tuv = tuvBase;
    float track = trk0.r;
    float rim = trk0.g;
    float texel = max(uTrackTexel, 1.0 / 2048.0);

    // 移动流畅档令 uTrackDispEnable = 0，直接跳过 8 步 POM 射线步进
    float pomFade = uTrackDispEnable * (1.0 - smoothstep(10.0, 22.0, dist)) * smoothstep(0.55, 0.85, baseN.y);
    if (pomFade > 0.01 && vd.y < -0.04) {
      // 检查附近是否有脚印，纯空白雪地直接跳过 POM 射线循环（零浪费性能）
      float probeStep = max(texel * 3.0, 0.0025);
      float nearProbe = trk0.r + trk0.g
        + texture2D(uTracks, clamp(tuvBase + vec2(probeStep, 0.0), 0.001, 0.999)).r
        + texture2D(uTracks, clamp(tuvBase - vec2(probeStep, 0.0), 0.001, 0.999)).r
        + texture2D(uTracks, clamp(tuvBase + vec2(0.0, probeStep), 0.001, 0.999)).r
        + texture2D(uTracks, clamp(tuvBase - vec2(0.0, probeStep), 0.001, 0.999)).r;
      if (nearProbe > 0.004) {
        float depthWorld = 0.085 * pomFade;
        vec2 uvScale = vec2(1.0 / max(uTrackReg.z * 2.0, 1.0));
        vec2 rayStepUV = (vd.xz / max(0.32, -vd.y)) * depthWorld * uvScale / 8.0;
        float curLayerH = 1.0;
        vec2 curUV = tuvBase;
        vec2 prevUV = tuvBase;
        float prevH = 1.0 - clamp(trk0.r - trk0.g * 0.30, 0.0, 1.0);
        for (int s = 1; s <= 8; s++) {
          curLayerH -= 0.125;
          curUV = clamp(curUV + rayStepUV, 0.001, 0.999);
          vec2 sTrk = texture2D(uTracks, curUV).rg;
          float surfH = 1.0 - clamp(sTrk.r - sTrk.g * 0.30, 0.0, 1.0);
          if (curLayerH <= surfH) {
            float afterD = surfH - curLayerH;
            float beforeD = (curLayerH + 0.125) - prevH;
            float w = clamp(afterD / max(afterD + beforeD, 1e-4), 0.0, 1.0);
            tuv = mix(curUV, prevUV, w);
            break;
          }
          prevUV = curUV;
          prevH = surfH;
        }
        vec2 trkHit = texture2D(uTracks, tuv).rg;
        track = trkHit.r;
        rim = trkHit.g;
      }
    }
    trackGlaze = track;

    if (track > 0.002 || rim > 0.002) {
      vec2 tR = texture2D(uTracks, clamp(tuv + vec2(texel, 0.0), 0.001, 0.999)).rg;
      vec2 tL = texture2D(uTracks, clamp(tuv - vec2(texel, 0.0), 0.001, 0.999)).rg;
      vec2 tU = texture2D(uTracks, clamp(tuv + vec2(0.0, texel), 0.001, 0.999)).rg;
      vec2 tD = texture2D(uTracks, clamp(tuv - vec2(0.0, texel), 0.001, 0.999)).rg;
      float hR = tR.g * 0.44 - tR.r * 1.08;
      float hL = tL.g * 0.44 - tL.r * 1.08;
      float hU = tU.g * 0.44 - tU.r * 1.08;
      float hD = tD.g * 0.44 - tD.r * 1.08;
      vec3 trkDet = safeNorm(vec3((hL - hR) * 6.8, 1.0, (hD - hU) * 6.8));
      N = blendWhiteoutY(N, trkDet);
      // 沿太阳/月光方向的简易自阴影探测（坑壁遮挡坑底形成立体自阴影）
      vec2 shUv = clamp(tuv + uSunDir.xz * texel * 4.0, 0.001, 0.999);
      float shRim = texture2D(uTracks, shUv).g;
      trackPitShadow = clamp(track * (0.55 + shRim * 0.85), 0.0, 0.78);
    }
    // 脚印内腔偏色收敛至克制冷蓝 vec3(0.46, 0.56, 0.70)（上限 0.36）；真相后平滑切入米白纸面压痕
    float pInd = clamp(uPaperIndent, 0.0, 1.0);
    vec3 pitTint = mix(vec3(0.46, 0.56, 0.70), vec3(0.84, 0.79, 0.70), pInd);
    alb *= 1.0 - min(track * mix(1.45, 0.88, pInd), mix(0.36, 0.24, pInd));
    alb = mix(alb, pitTint, min(track * mix(1.25, 1.45, pInd), mix(0.36, 0.52, pInd)));
    alb += mix(vec3(0.11, 0.12, 0.14), vec3(0.14, 0.12, 0.09), pInd) * min(rim * 1.80, 0.52);
    ao *= 1.0 - min(track * 0.58 + trackPitShadow * 0.30, 0.58);
    // 被踩实压紧的坑底带微弱压冰光泽，真相纸面压痕则转为哑光纸纤维质感
    rough = clamp(rough - track * 0.14 * (1.0 - pInd) + rim * 0.10 + pInd * track * 0.14, 0.38, 0.98);
    specAmt = max(specAmt, track * 0.12 * (1.0 - pInd * 0.85));
  }

  // Round 52: refrozen black-ice / packed melt glaze micro-surface contrast
  float glazeM = 0.0;
  if (uR52 > 0.5 && dist < 95.0) {
    float glazeFade = smoothstep(95.0, 8.0, dist);
    float flatLowSnow = snowM * (1.0 - steepW) * (1.0 - smoothstep(30.0, 85.0, relH));
    float shoreGlaze = wetM * (0.45 + 0.55 * smoothstep(0.85, 0.30, baseN.y));
    float trackWet = smoothstep(0.05, 0.42, trackGlaze);
    float microDip = smoothstep(0.56, 0.78, microN0.g) * (1.0 - steepW);
    float glazeCore = max(max(flatLowSnow * 0.62, shoreGlaze * 0.78), max(trackWet * 0.72, microDip * 0.34));
    glazeM = clamp(glazeCore * glazeFade, 0.0, 0.88);
  }
  if (glazeM > 0.01) {
    N = safeNorm(mix(N, baseN, glazeM * 0.68));
    alb *= mix(vec3(1.0), vec3(0.76, 0.82, 0.89), glazeM * 0.65);
    rough = mix(rough, 0.055 + 0.055 * (1.0 - microN0.r), glazeM);
    specAmt = max(specAmt, mix(specAmt, 0.72, glazeM));
  }
  // Round 52 Batch 2: 室外核心区 Cycles 离线烘焙地面接触 AO 与树冠遮蔽（手机 0 N8AO 开销即享物理接地暗影）
  vec4 valleyCore = vec4(1.0, 0.0, 1.0, 0.0);
  if (uR52 > 0.5 && uHasValleyCoreMap > 0.5) {
    valleyCore = sampleValleyCore(vWp.xz);
    if (valleyCore.a > 0.002) {
      float bakedContact = mix(0.42, 1.03, valleyCore.r);
      float bakedCanopy  = mix(0.68, 1.02, valleyCore.b);
      ao *= mix(1.0, bakedContact * bakedCanopy, valleyCore.a * 0.88);
    }
  }
  vec3 col = litSurface(alb, N, vWp, vd, specAmt, rough, ao);

  // Round 52 Batch 2: Cycles 暖灯 / 木屋窗光 / 圣诞树路径追踪地面间接暖光池
  if (uR52 > 0.5 && valleyCore.a > 0.002 && valleyCore.g > 0.005) {
    float nightOrDusk = clamp((0.22 - uSunDir.y) * 4.2, 0.0, 1.0);
    float warmEnergy = valleyCore.g * valleyCore.g * max(uValleyCoreWarmPeak, 0.35);
    vec3 warmPool = alb * vec3(1.0, 0.64, 0.28) * warmEnergy * (0.46 + 0.28 * glazeM) * nightOrDusk * valleyCore.a;
    col += sanitizeColor(warmPool, 1.4);
  }

  if (glazeM > 0.01) {
    float ndvGlaze = clamp(dot(N, -vd), 0.0, 1.0);
    float fresGlaze = 0.04 + 0.96 * safePow(1.0 - ndvGlaze, 5.0);
    vec3 rGlaze = reflect(vd, N);
    rGlaze.y = max(rGlaze.y, 0.02);
    vec3 glazeSky = sanitizeColor(skyRadiance(rGlaze), 6.0);
    float treeWarm = exp(-length(vWp.xz - uTreePos.xz) * 0.085) * uTreeGlow * clamp((0.30 - uSunDir.y) * 3.4, 0.0, 1.0);
    float coreWarmGlaze = valleyCore.a * valleyCore.g * valleyCore.g * max(uValleyCoreWarmPeak, 0.35);
    vec3 glazeBounce = mix(uHorizonWarm * 0.22 + vec3(0.05, 0.06, 0.075), uTreeGlowColor * 0.42, clamp(treeWarm * 0.85, 0.0, 0.72));
    glazeBounce += vec3(1.0, 0.66, 0.30) * coreWarmGlaze * 0.55;
    vec3 glazeRefl = fresGlaze * glazeM * glazeSky * 0.24 + glazeM * (0.18 + 0.82 * fresGlaze) * glazeBounce;
    col += sanitizeColor(glazeRefl, 2.2);
    if (uR52 > 0.5) {
      // R52: grazing lunar specular + soft warm lantern/tree-bounce sheen, strictly gated to glazeM icy crust
      float nightW = clamp((0.06 - uSunDir.y) * 8.0, 0.0, 1.0);
      vec3 r52MoonDirG = normalize(vec3(-0.42, 0.48, 0.76));
      float r52MoonGrazG = safePow(clamp(dot(N, safeNorm(r52MoonDirG - vd)), 0.0, 1.0), 96.0);
      vec3 r52GlazeAdd = vec3(0.55, 0.74, 1.0) * r52MoonGrazG * nightW * glazeM * 0.42;
      float r52DistToTreeG = length(vWp.xz - uTreePos.xz);
      r52GlazeAdd += uTreeGlowColor * uTreeGlow * glazeM * fresGlaze * 0.32 / (1.0 + r52DistToTreeG * 0.025);
      col += sanitizeColor(r52GlazeAdd, 1.6);
    }
  }

  // 5) 写实厚雪物理光学：Wrap Diffuse + 次表面散射 (SSS 冷蓝阴影透射 + 逆光暖透) + 微晶雪闪 (Micro-facet Glint BRDF)
  float svHere = sunVis(vWp.xz);
  float ndlRaw = max(dot(N, uSunDir), 0.0);
  float wrapSun = max(0.0, (dot(N, uSunDir) + 0.50) / 1.50);
  float wrapFill = max(0.0, wrapSun - ndlRaw) * snowM;
  col += alb * uSunColor * svHere * wrapFill * (0.13 + 0.07 * uCinematicOptics) * ao;

  float rimSnow = safePow(1.0 - max(dot(N, -vd), 0.0), 2.5);
  float backIce = (1.0 - ndlRaw * svHere);
  float sssMul = 1.22 + 0.78 * uCinematicOptics;
  vec3 snowSSS = vec3(0.22, 0.50, 0.96) * (0.062 + 0.148 * rimSnow + 0.096 * backIce) * (0.38 + 0.62 * wrapSun) * snowM * sssMul;
  col += snowSSS * (uSkyZenith * 1.35 + uSunColor * 0.022 * svHere);
  // 逆光薄雪边缘暖光前向次表面透射（晨曦/暮色/低阳下雪脊通透发光，电影级强化双瓣透脊）
  {
    float backScatter = safePow(clamp(dot(vd, uSunDir), 0.0, 1.0), 3.4) * (0.38 + 0.62 * rimSnow) * snowM;
    col += vec3(1.0, 0.80, 0.58) * uSunColor * backScatter * svHere * (0.075 + 0.115 * uCinematicOptics);
  }

  // Round 44/45: 稀疏物理冰晶微面元星点闪光（仅 24% 晶粒随机激活，电影级增加 34m 纵深与细腻冰棱微分光色散）
  float glintMaxD = max(uGlintMaxDist, 12.0);
  if (dist < glintMaxD) {
    float sparkM = max(snowM, wetM * 0.16) * smoothstep(glintMaxD, 1.6, dist);
    if (sparkM > 0.003) {
      float nightS = clamp((0.02 - uSunDir.y) * 9.0, 0.0, 1.0);
      vec3 glintLightDir = mix(uSunDir, normalize(vec3(-0.42, 0.62, 0.66)), nightS);
      vec3 hv = safeNorm(glintLightDir - vd);
      vec2 microCell = floor(vWp.xz * 78.0);
      float cellHash1 = hash12(microCell + vec2(3.1, 7.4));
      float cellOn1 = step(0.76, cellHash1);
      vec2 rndN = hash22(microCell) * 2.0 - 1.0;
      vec3 facetN = safeNorm(N + vec3(rndN.x * 0.46, 0.0, rndN.y * 0.46));
      float microHit = cellOn1 * safePow(clamp(dot(facetN, hv), 0.0, 1.0), 380.0);
      vec2 microCell2 = floor(vWp.xz * 46.0 + vec2(17.3, 9.1));
      float cellOn2 = step(0.78, hash12(microCell2 + vec2(11.7, 2.3)));
      vec2 rndN2 = hash22(microCell2) * 2.0 - 1.0;
      vec3 facetN2 = safeNorm(N + vec3(rndN2.x * 0.42, 0.0, rndN2.y * 0.42));
      float microHit2 = cellOn2 * safePow(clamp(dot(facetN2, hv), 0.0, 1.0), 340.0) * 0.62;
      float glint = (microHit + microHit2) * sparkM * (1.85 + 0.85 * uCinematicOptics);
      vec3 glintCol = mix(uSunColor * (0.42 + 0.85 * svHere), vec3(0.68, 0.90, 1.0) * 2.20, nightS);
      // 电影级雪晶冰棱微弱分光色散（按晶粒相位偏移冷青/浅金/微紫，还原真实寒冬晶粒钻石星闪）
      if (uCinematicOptics > 0.5) {
        float dispPh = fract(cellHash1 * 19.73);
        vec3 prismTint = mix(vec3(0.84, 0.96, 1.18), mix(vec3(1.14, 1.02, 0.86), vec3(1.06, 0.90, 1.16), smoothstep(0.5, 1.0, dispPh)), smoothstep(0.0, 0.5, dispPh));
        glintCol *= mix(vec3(1.0), prismTint, 0.52 * uCinematicOptics);
      }
      float nearTreeWarm = exp(-length(vWp.xz - uTreePos.xz) * 0.08) * uTreeGlow * nightS;
      glintCol = mix(glintCol, uTreeGlowColor * 2.35, clamp(nearTreeWarm * 0.82, 0.0, 0.82));
      col += glintCol * glint;
    }
  }

  // 正午高光软膝压缩：Round 59 改为仅柔护极高亮肩部(不压灰远山雪脊中调)，保留阳坡暖白与阴坡钴蓝高对比立体感
  float noonSoft = clamp(uSunDir.y * 2.4, 0.0, 1.0) * snowM;
  if (uR59Mtn > 0.5) {
    float farKeepContrast = smoothstep(55.0, 220.0, dist);
    float kSoft = mix(0.38, 0.20, farKeepContrast);
    col = mix(col, col / (1.0 + col * kSoft), noonSoft);
  } else {
    col = mix(col, col / (1.0 + col * 0.42), noonSoft);
  }

  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(sanitizeColor(col, 14.0), 1.0);
}
`;

// ── Water ────────────────────────────────────────────────────────────────────
export const waterVert = /* glsl */`
varying vec3 vWp;
void main(){
  vWp = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
export const waterFrag = (common) => /* glsl */`
${common}
${FRAG_SPEC_AA}
varying vec3 vWp;
uniform sampler2D tRefr;
uniform sampler2D tRefrDepth;
uniform sampler2D tWaterNormal;
uniform vec2 uResolution;
uniform vec2 uInvResolution;
uniform float uIceOn;
uniform float uUseRefraction;
uniform float uCamNear;
uniform float uCamFar;
uniform vec4 uWaterObstacles[4]; // xyz = world pos, w = radius (slot 0: island, slots 1..3: bridge piers)
// Round 52 Batch 2: 5 处局部 Cycles HDR 反射探针图集仅绑定在 waterFrag（总 13/16 纹理槽含 tRefrDepth，零超限）
uniform sampler2D uProbeAtlas;
uniform vec4      uProbePos[5];
uniform float     uHasProbeAtlas;
uniform float     uProbeAtlasScale;

// Round 57: 河道 S 弯解析中心线与切向导数（与 main.js meanderC 与 ssr-pass.js 100% 同源）
float r57Meander(float x){
  return 40.0 * sin(x * 0.0042 + 1.3) + 15.0 * sin(x * 0.0126 + 0.4) + 6.0 * sin(x * 0.031);
}
float r57MeanderSlope(float x){
  return 40.0 * 0.0042 * cos(x * 0.0042 + 1.3) + 15.0 * 0.0126 * cos(x * 0.0126 + 0.4) + 6.0 * 0.031 * cos(x * 0.031);
}
float r57LinDepth(float d){
  float z = d * 2.0 - 1.0;
  float n = max(uCamNear, 0.05);
  float f = max(uCamFar, n + 10.0);
  return (2.0 * n * f) / max(f + n - z * (f - n), 1e-4);
}
// Round 57: GGX 微表面高光分布 + Smith 几何项（配合 geometricSpecularAA 彻底根除远距噪闪）
float r57GgxSpec(vec3 N, vec3 V, vec3 L, float rough){
  float ndl = max(dot(N, L), 0.0);
  float ndv = max(dot(N, V), 1e-4);
  if (ndl <= 1e-4) return 0.0;
  vec3 H = safeNorm(L + V);
  float ndh = clamp(dot(N, H), 0.0, 1.0);
  float a = max(rough * rough, 0.0006);
  float a2 = a * a;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  float D = a2 / max(3.14159265 * denom * denom, 1e-5);
  float k = (rough + 1.0);
  k = (k * k) * 0.125;
  float gV = ndv / (ndv * (1.0 - k) + k);
  float gL = ndl / (ndl * (1.0 - k) + k);
  return (D * gV * gL) / max(4.0 * ndv * ndl, 1e-4) * ndl;
}

vec3 sampleProbeRow(int idx, vec3 reflDir){
  vec3 rd = safeNorm(reflDir);
  float u = fract(atan(rd.z, rd.x) * 0.15915494 + 0.5);
  float v = clamp(0.5 - asin(clamp(rd.y, -1.0, 1.0)) * 0.31830989, 0.015, 0.985);
  float atlasV = (float(idx) + v) * 0.2;
  return sanitizeColor(texture2D(uProbeAtlas, vec2(u, atlasV)).rgb * max(uProbeAtlasScale, 1.0), 8.0);
}
vec4 sampleLocalProbeAtlas(vec3 wp, vec3 reflDir){
  if (uHasProbeAtlas < 0.5) return vec4(0.0);
  float w0 = 0.0, w1 = 0.0;
  int i0 = 0, i1 = 1;
  float maxCov = 0.0;
  for (int i = 0; i < 5; i++) {
    vec4 pr = uProbePos[i];
    float rad = max(pr.w, 8.0);
    float d = length(wp.xz - pr.xz);
    float normD = d / rad;
    float w = exp(-normD * normD * 1.45);
    float cov = smoothstep(rad * 1.65, rad * 0.55, d);
    maxCov = max(maxCov, cov);
    if (w > w0) {
      w1 = w0; i1 = i0;
      w0 = w;  i0 = i;
    } else if (w > w1) {
      w1 = w;  i1 = i;
    }
  }
  if (maxCov <= 0.005 || (w0 + w1) <= 1e-5) return vec4(0.0);
  vec3 c0 = sampleProbeRow(i0, reflDir);
  vec3 c1 = (w1 > w0 * 0.04) ? sampleProbeRow(i1, reflDir) : c0;
  float blend = w1 / max(w0 + w1, 1e-5);
  return vec4(mix(c0, c1, blend), maxCov);
}

// Round 52/54: localized dark shore conifer silhouette band（R54 柔顺延展至 950m 填平中远景反射断带）
float r52BankConiferMask(vec3 rdir, float distW){
  if (uR52 < 0.5) return 0.0;
  float band = smoothstep(0.02, 0.055, rdir.y) * (1.0 - smoothstep(0.075, 0.16, rdir.y));
  if (band <= 0.001) return 0.0;
  float fade = (uR54 > 0.5)
    ? (smoothstep(950.0, 110.0, distW) * smoothstep(1.5, 9.0, distW))
    : (smoothstep(380.0, 60.0, distW) * smoothstep(1.5, 9.0, distW));
  if (fade <= 0.001) return 0.0;
  vec2 az = rdir.xz / max(length(rdir.xz), 1e-3);
  float crown = texture2D(uProcNoise, vec2((az.x * 0.82 + az.y * 0.57) * 0.9 + 0.13, rdir.y * 4.6 + az.y * 0.7)).g;
  float spire = texture2D(uProcNoise, vec2((az.y * 0.82 - az.x * 0.57) * 2.1 + 0.41, rdir.y * 9.5)).r;
  float crownMask = smoothstep(0.40, 0.72, crown * 0.68 + spire * 0.32 + band * 0.12);
  return clamp(band * crownMask * fade * 0.66, 0.0, 0.72);
}

// Round 52: soft elongated water-column reflection of the island tree (fallback for tiers without SSR)
vec3 r52TreeColumnRefl(vec3 rdir, float distW, float gloss){
  if (uR52 < 0.5 || uTreeGlow < 0.001) return vec3(0.0);
  vec3 r52CamMirror = vec3(cameraPosition.x, 2.0 * uWaterY - cameraPosition.y, cameraPosition.z);
  vec3 r52ToTreeM = uTreePos - r52CamMirror;
  float r52TreeDist = length(r52ToTreeM);
  if (r52TreeDist < 4.0) return vec3(0.0);
  vec2 r52TreeAz = normalize(r52ToTreeM.xz + vec2(1e-4));
  vec2 r52RdAz = rdir.xz / max(length(rdir.xz), 1e-4);
  float r52AzDot = clamp(dot(r52RdAz, r52TreeAz), 0.0, 1.0);
  float r52Perp = r52TreeDist * sqrt(max(1.0 - r52AzDot * r52AzDot, 0.0));
  float r52AzMask = exp(-r52Perp * r52Perp * 0.14);
  float r52TargetY = clamp(r52ToTreeM.y / r52TreeDist, 0.035, 0.40);
  float r52ColY = smoothstep(0.022, 0.055, rdir.y) * (1.0 - smoothstep(max(r52TargetY - 0.025, 0.07), r52TargetY + 0.12, rdir.y));
  if (r52AzMask < 0.01 || r52ColY < 0.01) return vec3(0.0);
  float r52StreakN = texture2D(uProcNoise, vec2(r52Perp * 0.32 + 0.17, rdir.y * 3.6 - uTime * 0.03)).g;
  float r52RippleN = texture2D(uProcNoise, vec2(r52Perp * 0.85 - uTime * 0.025, rdir.y * 1.4 + 0.53)).r;
  float r52Shimmer = mix(0.30, 1.0, smoothstep(0.28, 0.78, r52StreakN)) * mix(0.55, 1.0, smoothstep(0.25, 0.72, r52RippleN));
  float r52DistFade = smoothstep(340.0, 40.0, r52TreeDist) * smoothstep(1.5, 9.0, distW) * smoothstep(300.0, 45.0, distW);
  float r52NightW = clamp((0.26 - uSunDir.y) * 3.8, 0.0, 1.0);
  float r52GlowGate = 0.10 + 0.90 * r52NightW;
  float r52RoughFade = mix(0.30, 1.0, clamp(gloss, 0.0, 1.0));
  float r52Amp = r52AzMask * r52ColY * r52Shimmer * r52DistFade * r52GlowGate * r52RoughFade * uTreeGlow;
  vec3 r52TreeTint = mix(vec3(0.86, 0.66, 0.42), uTreeGlowColor, 0.72);
  return r52TreeTint * r52Amp * 0.30;
}

// Round 52: subtle warm amber bridge-lantern glow reflection column (anchored to bridge span endpoints)
vec3 r52LanternColumn(vec3 rdir, vec2 rdAz, vec3 camM, float lx, float ly, float lz, float distW, float seed){
  vec3 toL = vec3(lx, ly, lz) - camM;
  float dL = length(toL);
  if (dL < 3.0) return vec3(0.0);
  vec2 azL = normalize(toL.xz + vec2(1e-4));
  float azD = clamp(dot(rdAz, azL), 0.0, 1.0);
  float perp = dL * sqrt(max(1.0 - azD * azD, 0.0));
  float azMask = exp(-perp * perp * 0.22);
  float targetY = clamp(toL.y / dL, 0.03, 0.32);
  float colY = smoothstep(0.022, 0.055, rdir.y) * (1.0 - smoothstep(max(targetY - 0.022, 0.06), targetY + 0.10, rdir.y));
  if (azMask < 0.01 || colY < 0.01) return vec3(0.0);
  float shimmerN = texture2D(uProcNoise, vec2(perp * 0.44 + seed, rdir.y * 4.4 - uTime * 0.032)).g;
  float shimmer = mix(0.26, 1.0, smoothstep(0.30, 0.80, shimmerN));
  float distFade = smoothstep(320.0, 35.0, dL) * smoothstep(1.5, 8.0, distW);
  return vec3(1.0, 0.58, 0.26) * (azMask * colY * shimmer * distFade);
}
vec3 r52BridgeLanternRefl(vec3 rdir, float distW, float gloss, float frost){
  if (uR52 < 0.5) return vec3(0.0);
  vec3 camM = vec3(cameraPosition.x, 2.0 * uWaterY - cameraPosition.y, cameraPosition.z);
  vec2 rdAz = rdir.xz / max(length(rdir.xz), 1e-4);
  vec3 acc = r52LanternColumn(rdir, rdAz, camM, 6.055, 2.05, 132.259, distW, 0.0)
           + r52LanternColumn(rdir, rdAz, camM, 34.482, 4.40, 124.085, distW, 0.37)
           + r52LanternColumn(rdir, rdAz, camM, 20.27, 3.20, 128.17, distW, 0.71) * 0.65;
  float r52NightGate = clamp((0.26 - uSunDir.y) * 3.8, 0.0, 1.0);
  return acc * r52NightGate * mix(0.25, 1.0, clamp(gloss, 0.0, 1.0)) * (1.0 - frost * 0.78) * 0.20;
}

void main(){
  float t = uTime;
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec2 p = vWp.xz;
  // Round 57 电影级水面光学门控（流畅=0 / 高画质=0 / 电影级=1，?r57water=0 一键回退 R56）
  float cinWater = clamp((uCinematicOptics - 0.55) / 0.45, 0.0, 1.0) * uR57Water;

  float depth0 = max(uWaterY - groundH(p), 0.0);
  float sv = sunVis(p) * cloudShadow(p);

  // bed gradient along the flow → rapids get choppier water and whitewater
  float gA = groundH(p + vec2(2.0, 0.0));
  float gB = groundH(p - vec2(2.0, 0.0));
  float rapid = smoothstep(0.10, 0.45, abs(gA - gB)*0.5) * smoothstep(0.60, 0.12, depth0);

  // Round 57: 河道流向坐标 + 阵风镜面斑块（与 ssr-pass.js ICE_REFLECTOR_FRAG 100% 同源）
  float windPatch = 0.5;
  vec2 flowCoord = p;
  vec2 flowTan = vec2(1.0, 0.0);
  if (cinWater > 0.01) {
    float mc = r57Meander(p.x);
    float ms = r57MeanderSlope(p.x);
    flowTan = normalize(vec2(1.0, ms));
    flowCoord = mix(p, vec2(p.x, p.y - mc), cinWater);
    float gust1 = texture2D(uProcNoise, p * 0.011 + vec2(-t * 0.0085, -t * 0.0022)).r;
    float gust2 = texture2D(uProcNoise, p * 0.024 + vec2(-t * 0.014, t * 0.004) + vec2(0.37, 0.19)).g;
    windPatch = smoothstep(0.28, 0.74, gust1 * 0.65 + gust2 * 0.35);
  }

  // 3A 双层滚动法线贴图（电影级沿河道切线流动并按阵风镜面斑块与浅滩流速调制波幅）
  vec4 wn1 = texture2D(tWaterNormal, flowCoord * vec2(0.055, 0.115) + vec2(-t * 0.085, t * 0.014));
  vec4 wn2 = texture2D(tWaterNormal, flowCoord * vec2(0.115, 0.215) + vec2(-t * 0.135, -t * 0.026) + vec2(0.37, 0.61));
  vec2 wSlope = (wn1.rg * 2.0 - 1.0) * 0.68 + (wn2.rg * 2.0 - 1.0) * 0.46;
  if (dist < 105.0) {
    vec2 wn3 = texture2D(tWaterNormal, flowCoord * vec2(0.36, 0.62) + vec2(-t * 0.24, t * 0.045)).rg * 2.0 - 1.0;
    float capAmp = mix(1.0, mix(0.36, 1.35, windPatch), cinWater);
    wSlope += wn3 * (0.48 * capAmp / (1.0 + dist * 0.028));
  }

  // Round 57w2: 河心岛与 3 组木桥桥墩迎水环波 + 下游 Kelvin V 型分水尾流与中心湍流拉丝
  float wakeFoam = 0.0;
  vec2 wakeSlope = vec2(0.0);
  if (cinWater > 0.01 && dist < 140.0) {
    vec2 flowPerp = vec2(-flowTan.y, flowTan.x);
    float obsFade = smoothstep(140.0, 20.0, dist) * cinWater;
    for (int oi = 0; oi < 4; oi++) {
      vec4 obs = uWaterObstacles[oi];
      if (obs.w <= 0.1) continue;
      vec2 dObs = p - obs.xz;
      float rObs = length(dObs);
      float maxRange = obs.w * 7.5;
      if (rObs > maxRange || rObs < 0.05) continue;
      float sDown = dot(dObs, flowTan);
      float sLatSigned = dot(dObs, flowPerp);
      float sLat = abs(sLatSigned);
      // 迎水侧涌浪与细沫环（破冰石墩前缘清冽白浪）
      float ringDist = abs(rObs - obs.w * 1.12);
      float bowMask = smoothstep(obs.w * 0.65, -obs.w * 0.30, sDown) * exp(-ringDist * ringDist * 1.15);
      float bowWave = sin(ringDist * 8.2 - t * 4.0);
      wakeSlope += (dObs / max(rObs, 0.05)) * bowWave * bowMask * 0.48;
      wakeFoam += bowMask * (0.56 + 0.44 * wn1.a) * 1.18;
      // 下游 Kelvin V 型尾流（半张角 ~21° + 中心湍流尾迹细丝）
      if (sDown > -obs.w * 0.30 && sDown < maxRange) {
        float wakeCone = obs.w * 0.66 + max(sDown, 0.0) * 0.39;
        float armDist = abs(sLat - wakeCone);
        float armEnv = exp(-armDist * armDist * 0.68) * exp(-max(sDown, 0.0) / max(obs.w * 3.8, 3.8)) * smoothstep(-obs.w * 0.30, obs.w * 0.40, sDown);
        float ripple = sin(armDist * 6.0 - sDown * 1.75 - t * 4.6);
        wakeSlope += flowPerp * sign(sLatSigned) * ripple * armEnv * 0.54;
        wakeFoam += armEnv * (0.48 + 0.52 * wn2.a) * 0.96;
        // 桥墩后方低压涡旋拉丝泡沫
        float turbW = exp(-(sLat * sLat) / max(obs.w * obs.w * 0.52, 0.5)) * exp(-max(sDown, 0.0) / max(obs.w * 2.4, 2.2)) * smoothstep(obs.w * 0.15, obs.w * 0.95, sDown);
        float turbStreak = smoothstep(0.42, 0.78, wn2.a * 0.6 + wn1.a * 0.4);
        wakeFoam += turbW * turbStreak * 0.62;
      }
    }
    wakeSlope *= obsFade;
    wakeFoam = clamp(wakeFoam * obsFade, 0.0, 1.0);
  }

  // Round 57w3: 冬日静水浅湾极窄贴岸冰唇掩码（严格收束在近岸 22cm 内，绝不把大面河水涂白成雪坡）
  float thinIceMask = 0.0;
  float thinIceRim = 0.0;
  float shoreLap = 0.0;
  if (cinWater > 0.01 && depth0 < 0.36) {
    float lapWave = sin(t * 1.85 + flowCoord.x * 0.42 + wn1.a * 4.2) * 0.032;
    shoreLap = smoothstep(0.22, 0.01, max(depth0 + lapWave, 0.0)) * (0.52 + 0.48 * wn1.a);
    float shelfNoise = texture2D(uProcNoise, p * 0.24 + vec2(0.13, -0.27)).r * 0.55
                     + texture2D(uProcNoise, p * 0.62 + vec2(-0.31, 0.19)).a * 0.45;
    float calmBay = (1.0 - smoothstep(0.05, 0.24, rapid)) * (1.0 - windPatch * 0.42);
    float iceDepthW = smoothstep(0.24, 0.02, depth0) * calmBay * uWinter;
    thinIceMask = smoothstep(0.46, 0.78, iceDepthW + (shelfNoise - 0.50) * 0.48) * smoothstep(0.26, 0.04, depth0) * cinWater;
    thinIceRim = smoothstep(0.14, 0.52, thinIceMask) * (1.0 - smoothstep(0.56, 0.90, thinIceMask));
  }

  float gustWaveScale = mix(1.0, mix(0.76, 1.24, windPatch), cinWater);
  float shoreCalm = mix(1.0, mix(0.78, 1.0, smoothstep(0.05, 0.55, depth0)), cinWater);
  float nscale = ((0.58 + rapid * 0.68) * gustWaveScale * shoreCalm * (1.0 - thinIceMask * 0.55)) / (1.0 + dist * 0.010);
  vec2 finalSlope = wSlope * nscale + wakeSlope;
  vec3 N = safeNorm(vec3(finalSlope.x, 1.0, finalSlope.y));

  // screen-space refraction of the real riverbed
  // Round 57w3: 物理水下湿润压暗与冰川青蓝吸收，彻底告别发白磨砂水，同时去规整单频圆点河床
  float csmRiver = sampleCSM(vWp, vec3(0.0, 1.0, 0.0));
  float shallow = clamp(1.0 - depth0 * 0.52, 0.0, 1.0);
  vec2 bedP = p + N.xz * clamp(depth0 * 0.72, 0.04, 0.90);
  float pebA = texture2D(uProcNoise, bedP * 0.42).b;
  float pebB = texture2D(uProcNoise, vec2(bedP.x * 0.91 - bedP.y * 0.53, bedP.x * 0.53 + bedP.y * 0.91) * 0.85).g;
  float silt = texture2D(uProcNoise, bedP * 0.14 + vec2(0.31, -0.19)).r;
  float bedVar = mix(0.74, 1.18, pebA * 0.42 + pebB * 0.28 + silt * 0.30);
  vec3 deepBed = vec3(0.022, 0.095, 0.165);
  vec3 shallowBed = vec3(0.095, 0.165, 0.215) * bedVar;
  vec3 bedTint = mix(deepBed, shallowBed, shallow);
  float bedLit = mix(0.55, 1.0, csmRiver);
  vec3 analRefr = bedTint * (0.40 + uSkyZenith * 0.68 + uSunColor * 0.26 * sv * bedLit);

  vec3 refr = analRefr;
  float submergedThickness = -1.0;
  if (uUseRefraction > 0.5) {
    vec2 invRes = (uInvResolution.x > 0.0 && uInvResolution.y > 0.0)
      ? uInvResolution
      : (1.0 / max(uResolution, vec2(1.0)));
    vec2 suv = clamp(gl_FragCoord.xy * invRes, vec2(0.002), vec2(0.998));
    vec2 ruv = suv + N.xz * 0.045 * clamp(depth0 * 1.8, 0.06, 1.0) / (1.0 + dist * 0.055);
    ruv = clamp(ruv, vec2(0.002), vec2(0.998));
    if (cinWater > 0.01) {
      float waterLinZ = r57LinDepth(gl_FragCoord.z);
      float rawRD = texture2D(tRefrDepth, ruv).r;
      float refrLinZ = r57LinDepth(rawRD);
      float dThick = refrLinZ - waterLinZ;
      vec2 useUv = ruv;
      float valid = (rawRD < 0.99985 && dThick > 0.015) ? 1.0 : 0.0;
      if (valid < 0.5) {
        // 偏移采样命中水上桥体/岸坡时退回未扭曲屏幕坐标再验，彻底杜绝绿边/桥身透漏伪影
        float rawRD0 = texture2D(tRefrDepth, suv).r;
        float refrLinZ0 = r57LinDepth(rawRD0);
        float dThick0 = refrLinZ0 - waterLinZ;
        if (rawRD0 < 0.99985 && dThick0 > 0.015) {
          useUv = suv;
          dThick = dThick0;
          valid = 1.0;
        }
      }
      if (valid > 0.5) {
        // 实拍水下桥墩/河床需经物理湿润压暗与浅蓝滤色，防止白色雪岸地形把水底洗成惨白
        vec3 rawPhys = sanitizeColor(texture2D(tRefr, useUv).rgb, 4.0);
        float wetDarken = mix(0.46, 0.62, smoothstep(0.05, 0.95, dThick));
        vec3 physRefr = rawPhys * vec3(0.76, 0.90, 0.98) * wetDarken;
        float distTrust = smoothstep(115.0, 18.0, dist);
        refr = mix(analRefr, physRefr, distTrust * 0.72);
        submergedThickness = clamp(dThick, 0.02, 12.0);
      }
    } else {
      refr = sanitizeColor(texture2D(tRefr, ruv).rgb, 6.0);
    }
  }

  vec3 rdir = refract(vd, vec3(0.0, 1.0, 0.0), 0.752);
  if (dot(rdir, rdir) < 1e-4) rdir = vec3(0.0, -1.0, 0.0);
  float depth = max(uWaterY - groundH(p + N.xz*depth0*1.5), 0.02);
  float path = depth / (max(0.30, -rdir.y) + 1e-5);
  if (submergedThickness > 0.0 && cinWater > 0.01) {
    // 使用真实水下光程（例如桥墩入水侧比河床更近），让桥墩水下衰减极其真实
    path = mix(path, min(path, submergedThickness), smoothstep(110.0, 18.0, dist) * 0.85);
  }

  // 贴图化水底焦散（电影级克制精致光丝 + 受 CSM 阴影遮蔽 + 杜绝满屏发白蜂窝圆点）
  if (dist < 95.0 && sv > 0.02) {
    vec2 cuv = (p + N.xz * depth * 1.65) * 0.145;
    float caDepthFade = exp(-depth * 1.45) * smoothstep(95.0, 18.0, dist) * smoothstep(0.04, 0.22, depth0);
    float caShadow = mix(1.0, mix(0.28, 1.0, csmRiver), cinWater);
    if (cinWater > 0.01 && dist < 52.0) {
      vec2 disp = safeNorm(vec3(uSunDir.x, 0.0, uSunDir.z)).xz * 0.009 * smoothstep(52.0, 10.0, dist);
      float v1R = texture2D(uProcNoise, cuv - disp + vec2(-t * 0.058, t * 0.018)).b;
      float v1G = texture2D(uProcNoise, cuv        + vec2(-t * 0.058, t * 0.018)).b;
      float v1B = texture2D(uProcNoise, cuv + disp + vec2(-t * 0.058, t * 0.018)).b;
      float v2G = texture2D(uProcNoise, cuv * 1.63 + vec2(-t * 0.086, -t * 0.022) + vec2(0.41, 0.19)).b;
      vec3 caRgb = vec3(
        safePow(v1R, 7.0) + safePow(v2G, 7.0) * 0.90,
        safePow(v1G, 7.0) + safePow(v2G, 7.0),
        safePow(v1B, 7.0) + safePow(v2G, 7.0) * 1.08
      );
      refr *= vec3(1.0) + clamp(caRgb, vec3(0.0), vec3(1.4)) * sv * caShadow * 1.15 * caDepthFade;
    } else {
      float v1 = texture2D(uProcNoise, cuv + vec2(-t * 0.058, t * 0.018)).b;
      float v2 = texture2D(uProcNoise, cuv * 1.52 + vec2(-t * 0.086, -t * 0.022) + vec2(0.41, 0.19)).b;
      float ca = safePow(v1, 5.0) + safePow(v2, 5.0);
      float caBoost = (uUseRefraction > 0.5) ? 1.35 : 2.05;
      refr *= 1.0 + clamp(ca, 0.0, 2.2) * sv * caShadow * caBoost * caDepthFade;
    }
  }

  // glacial water: fast red absorption + suspended rock-flour scattering（电影级强化冰川青蓝液态水色，与白雪岸坡形成通透材质反差）
  float effPath = path + 0.18;
  vec3 trans = exp(-effPath * mix(vec3(0.62, 0.18, 0.14) * 1.5, vec3(1.12, 0.36, 0.24) * 1.35, cinWater));
  float scA = 1.0 - exp(-effPath * mix(0.34, 0.44, cinWater));
  vec3 sunAmb = uSunColor * 0.10 * sv * ((uR54 > 0.5) ? csmRiver : 1.0) + uSkyZenith * 0.55;
  vec3 under = refr * trans + mix(vec3(0.07, 0.38, 0.36), vec3(0.04, 0.26, 0.34), cinWater) * scA * sunAmb;

  // Round 57: 逆光波峰冰川翡翠次表面散射（Wave Crest SSS，赋予水体立体液态透光感）
  float nightW = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);
  vec3 moonWaterDir = normalize(vec3(-0.42, 0.48, 0.76));
  if (cinWater > 0.01) {
    float waveCrest = smoothstep(0.04, 0.36, length(finalSlope) + max(0.0, -dot(N.xz, vd.xz)) * 0.58)
                    * smoothstep(0.08, 0.52, depth0) * (1.0 - thinIceMask);
    float sunBack = safePow(clamp(dot(vd, uSunDir), 0.0, 1.0), 3.0) * sv * csmRiver;
    float moonBack = safePow(clamp(dot(vd, moonWaterDir), 0.0, 1.0), 3.0) * nightW * 0.32;
    vec3 sssTint = vec3(0.04, 0.44, 0.42);
    under += sssTint * waveCrest * (uSunColor * sunBack * 0.24 + vec3(0.28, 0.48, 0.72) * moonBack) * cinWater;
  }

  // reflection: sky + heightfield mountain reflection
  // Round 54/57: 全谷指数高度场反射 + 电影级 2 步二分精修与 Batch 56-2 同源陡崖花岗岩/雪坡着色
  vec3 rd = safeNorm(reflect(vd, N));
  rd.y = max(rd.y, 0.018);
  vec3 refl = sanitizeColor(skyRadiance(rd), 5.0);
  if (uR54 > 0.5) {
    float maxReflEl = (uR59Mtn > 0.5) ? 0.56 : 0.44;
    if (rd.y < maxReflEl) {
      float tt = 25.0; float prevT = 0.0; vec3 hp = vWp; float hit = 0.0;
      for (int i = 0; i < 6; i++){
        if (i == 5 && uR59Mtn < 0.5) break;
        hp = vWp + rd * tt;
        if (hp.y < groundH(hp.xz)){ hit = 1.0; break; }
        prevT = tt;
        tt *= (uR59Mtn > 0.5) ? 2.38 : 2.65;
      }
      if (hit > 0.5){
        if (cinWater > 0.01) {
          float loT = prevT;
          float hiT = tt;
          for (int b = 0; b < 2; b++) {
            float midT = 0.5 * (loT + hiT);
            vec3 mp = vWp + rd * midT;
            if (mp.y < groundH(mp.xz)) { hiT = midT; hp = mp; }
            else { loT = midT; }
          }
          float hC = groundH(hp.xz);
          float hX = groundH(hp.xz + vec2(12.0, 0.0));
          float hZ = groundH(hp.xz + vec2(0.0, 12.0));
          vec3 mN = safeNorm(vec3(hC - hX, 12.0, hC - hZ));
          float steepMt = smoothstep(0.68, 0.46, mN.y);
          float hSnow = smoothstep(10.0, 88.0, hp.y - uWaterY);
          float mtSnowM = clamp(hSnow * (1.0 - steepMt * 0.80), 0.0, 1.0);
          vec3 mtRock = mix(vec3(0.048, 0.068, 0.098), vec3(0.16, 0.20, 0.26), smoothstep(0.2, 0.85, mN.y));
          vec3 mtSnow = mix(vec3(0.42, 0.54, 0.72), vec3(0.76, 0.80, 0.88), clamp(dot(mN, uSunDir) * 0.5 + 0.5, 0.0, 1.0));
          vec3 baseMt = mix(mtRock, mtSnow, mtSnowM);
          if (uR59Mtn > 0.5) {
            float mtForest = smoothstep(8.0, 26.0, hp.y - uWaterY) * (1.0 - smoothstep(115.0, 175.0, hp.y - uWaterY)) * (1.0 - steepMt);
            baseMt = mix(baseMt, vec3(0.055, 0.095, 0.085), mtForest * 0.55);
          }
          float mNdl = max(dot(mN, uSunDir), 0.0);
          float mSkyAO = terrainSkyAO(hp.xz);
          vec3 mcol = baseMt * (uSkyZenith * 0.82 * mix(0.55, 1.05, mSkyAO) + uSunColor * (0.14 + 0.38 * mNdl) * sunVis(hp.xz) + vec3(0.022, 0.046, 0.075) * nightW);
          refl = mix(refl, applyAtmo(mcol, hp), 0.90);
        } else {
          float hSnow = smoothstep(14.0, 95.0, hp.y - uWaterY);
          vec3 baseMt = mix(vec3(0.14, 0.18, 0.24), vec3(0.45, 0.52, 0.64), hSnow);
          vec3 mcol = baseMt * (uSkyZenith * 0.85 + uSunColor * 0.22 * sunVis(hp.xz) + vec3(0.025, 0.042, 0.078) * clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0));
          refl = mix(refl, applyAtmo(mcol, hp), 0.86);
        }
      }
    }
  } else {
    float mtDistLimit = (uR53 > 0.5) ? 560.0 : 380.0;
    if (rd.y < 0.34 && dist < mtDistLimit){
      float tt = 30.0; vec3 hp = vWp; float hit = 0.0;
      for (int i = 0; i < 3; i++){
        hp = vWp + rd*tt;
        if (hp.y < groundH(hp.xz)){ hit = 1.0; break; }
        tt *= 3.0;
      }
      if (hit > 0.5){
        vec3 mcol = vec3(0.30, 0.295, 0.29) * (uSkyZenith*0.9 + uSunColor*0.22*sunVis(hp.xz));
        float mtFade = (uR53 > 0.5) ? smoothstep(560.0, 260.0, dist) : 1.0;
        refl = mix(refl, applyAtmo(mcol, hp), 0.85 * mtFade);
      }
    }
  }
  float ndv = clamp(dot(N, -vd), 0.0, 1.0);
  float fres = 0.02 + 0.98*safePow(1.0 - ndv, 5.0);

  // Round 57: 电影级微表面粗糙度（阵风镜面斑块 + Geometric Specular AA）
  float wRoughBase = mix(0.075, mix(0.028, 0.175, windPatch) + rapid * 0.14, cinWater);
  float wRough = (cinWater > 0.01) ? geometricSpecularAA(N, clamp(wRoughBase, 0.025, 0.42)) : wRoughBase;
  float wGloss = clamp(1.0 - wRough * 1.4, 0.25, 1.0);

  // 冰封/河面菲涅尔月光银蓝反光 + 克制极光天光映色（告别雪夜水面死黑）
  vec3 mhv = safeNorm(moonWaterDir - vd);
  float moonSpec = (cinWater > 0.01)
    ? (r57GgxSpec(N, -vd, moonWaterDir, max(wRough * 0.85, 0.032)) * 0.075 + safePow(clamp(dot(N, mhv), 0.0, 1.0), 22.0) * 0.09)
    : (safePow(clamp(dot(N, mhv), 0.0, 1.0), 110.0) * 0.55 + safePow(clamp(dot(N, mhv), 0.0, 1.0), 18.0) * 0.12);
  vec3 nightWaterGlow = vec3(0.065, 0.115, 0.215) * nightW * (0.42 + 0.58 * fres) + vec3(0.28, 0.42, 0.66) * clamp(moonSpec, 0.0, 2.2) * nightW;
  // Round 53: skyRadiance(rd) 已直接映射真实球壳极光倒影，仅叠加微弱漫射北天水韵，彻底去除假正弦绿条
  vec3 auroraRefl = (uR53 > 0.5)
    ? (vec3(0.008, 0.030, 0.020) * uAurora * nightW * smoothstep(-0.35, 0.55, -rd.z) * (0.65 + 0.35 * fres))
    : (vec3(0.018, 0.064, 0.058) * uAurora * (0.55 + 0.45 * sin(vWp.x * 0.035 + uTime * 0.32)));
  float shallowSheen = smoothstep(0.45, 0.0, depth0) * mix(0.14, 0.06, cinWater);
  if (uR52 > 0.5) {
    float r52BankW = r52BankConiferMask(rd, dist);
    float r52BankGraz = 1.0 - smoothstep(0.055, 0.19, rd.y);
    refl *= 1.0 - 0.52 * clamp(r52BankW, 0.0, 0.72) * r52BankGraz;
    vec3 r52BankCol = vec3(0.016, 0.025, 0.024) * (0.30 + uSkyZenith * 0.75 + uSunColor * 0.05 * sv) + vec3(0.012, 0.018, 0.026) * nightW;
    refl = mix(refl, r52BankCol, r52BankW);
    float r52WaterGloss = mix(clamp(1.0 - rapid * 0.45, 0.35, 1.0), wGloss, cinWater);
    float probeDistFade = (uR54 > 0.5) ? smoothstep(240.0, 140.0, dist) : (dist < 220.0 ? 1.0 : 0.0);
    if (probeDistFade > 0.005 && uHasProbeAtlas > 0.5 && nightW > 0.01) {
      vec4 locW = sampleLocalProbeAtlas(vWp, rd);
      if (locW.a > 0.01) {
        refl = mix(refl, locW.rgb * 1.15, locW.a * probeDistFade * nightW * 0.68);
      }
    }
    // 电影级中近景由 18 步 SSR 负责真实木桥灯笼/圣诞树倒影，温和收束兜底光柱防夜间双影过曝
    float colDedupe = mix(1.0, mix(0.48, 1.0, smoothstep(55.0, 160.0, dist)), cinWater);
    refl += r52TreeColumnRefl(rd, dist, r52WaterGloss) * 1.28 * colDedupe;
    refl += r52BridgeLanternRefl(rd, dist, r52WaterGloss, 0.0) * colDedupe;
  }
  float reflMixW = (cinWater > 0.01)
    ? clamp(fres * mix(0.96, 0.78, windPatch) + shallowSheen + 0.07 * nightW, 0.0, 0.96)
    : clamp(fres * 0.85 + shallowSheen + 0.15 * nightW, 0.0, 0.94);
  vec3 col = mix(under + vec3(0.012, 0.022, 0.044) * nightW, refl + auroraRefl + nightWaterGlow, reflMixW);

  // sun glitter（电影级升级物理 GGX + Geometric Specular AA；非电影级保持 R56 原公式）
  vec3 hv = safeNorm(uSunDir - vd);
  float ndh = clamp(dot(N, hv), 0.0, 1.0);
  vec3 glitter;
  if (cinWater > 0.01) {
    float ggxTight = r57GgxSpec(N, -vd, uSunDir, max(wRough * 0.58, 0.022)) * 0.058;
    float ggxSatin = r57GgxSpec(N, -vd, uSunDir, clamp(wRough * 1.45 + 0.055, 0.075, 0.32)) * (0.022 + 0.034 * windPatch);
    glitter = uSunColor * sv * csmRiver * (ggxTight + ggxSatin) * (0.35 + 0.65 * fres);
  } else {
    glitter = uSunColor * sv * ((uR54 > 0.5) ? csmRiver : 1.0) * (safePow(ndh, 750.0)*1.4 + safePow(ndh, 260.0)*0.26 + safePow(ndh, 90.0)*0.06);
  }
  col += clamp(glitter, vec3(0.0), vec3(3.5));

  // 贴图化泡沫（融合岸线拍岸呼吸沫 + 桥墩/河心岛分水尾流白沫）
  float foam = 0.0;
  if (depth0 < 0.60 || rapid > 0.02 || wakeFoam > 0.01) {
    float foamN = wn1.a;
    float shore = smoothstep(0.28, 0.015, depth0);
    float streak = smoothstep(0.54, 0.80, texture2D(uProcNoise, vec2(flowCoord.x * 0.026 + t * 0.075, flowCoord.y * 0.12)).r);
    float rapidN = smoothstep(0.34, 0.74, wn2.a);
    foam = clamp(shore*(0.58 + 0.42*foamN)
               + shoreLap * 0.48 * cinWater
               + streak*smoothstep(0.55, 0.12, depth0)*0.5
               + rapid*rapidN*0.9
               + wakeFoam * 0.96, 0.0, 1.0);
  }
  vec3 foamCol = vec3(0.88, 0.93, 0.98) * (uSunColor * 0.12 * sv * mix(1.0, csmRiver, cinWater) + uSkyZenith * 0.68 + vec3(0.055, 0.085, 0.145) * nightW);
  // Round 57w3: 冬日贴岸极窄半透明霜冰细唇（克制权重 <= 0.48，保留水岸明晰边界与冰川蓝绿主色调）
  if (thinIceMask > 0.01 && uIceOn < 0.5) {
    float frostSpark = smoothstep(0.64, 0.94, wn2.a) * (0.35 + 0.65 * sv);
    vec3 rimLight = uSunColor * 0.22 * sv * csmRiver + uSkyZenith * 0.72 + vec3(0.075, 0.125, 0.20) * nightW;
    vec3 thinIceCol = mix(vec3(0.42, 0.60, 0.76), vec3(0.76, 0.86, 0.94), thinIceMask * 0.55 + thinIceRim * 0.45) * rimLight;
    thinIceCol += vec3(0.20, 0.32, 0.46) * (thinIceRim * 0.85 + frostSpark * thinIceMask * 0.38) * (0.38 + 0.62 * fres) * (0.45 + sv + nightW * 0.60);
    col = mix(col, thinIceCol, thinIceMask * 0.48);
    foam *= (1.0 - thinIceMask * 0.45);
  }
  // ── 冰川流动河水（方案 B：严格由 uIceOn 控制，默认保持清澈流动冰川河水 + 实时折射/焦散/涟漪/泡沫 + CSM 阴影）──
  if (uIceOn > 0.5){
    vec2 iceUV = p * 0.16;
    vec3 iceAlbTop = texture2D(uPbrIceAlbedo, iceUV).rgb;
    vec3 iceOrmTop = texture2D(uPbrIceOrm, iceUV).rgb;
    vec3 iceNorTop = texture2D(uPbrIceNormal, iceUV).rgb * 2.0 - 1.0;

    // 双层视差深冰内部折射裂纹（沿折射视线偏移 ~0.22m 采样深层冰裂与气泡，呈现厚重透明冻河纵深）
    vec2 paraOff = (rdir.xz / max(-rdir.y, 0.28)) * 0.14;
    vec3 iceAlbDeep = texture2D(uPbrIceAlbedo, iceUV * 1.18 + paraOff + vec2(0.31, 0.17)).rgb;
    vec3 iceNorDeep = texture2D(uPbrIceNormal, iceUV * 0.68 - paraOff * 0.65).rgb * 2.0 - 1.0;

    float iceDistFade = smoothstep(220.0, 10.0, dist);
    vec3 iceN = safeNorm(vec3(
      (iceNorTop.x * 0.72 + iceNorDeep.x * 0.24) * iceDistFade,
      1.0,
      -(iceNorTop.y * 0.72 + iceNorDeep.y * 0.24) * iceDistFade
    ));
    iceN = blendWhiteoutY(iceN, safeNorm(vec3(N.x * 0.25, 1.0, N.z * 0.25)));

    // 物理粗糙度对比：光洁深蓝冻冰（0.05..0.14，约 74% 主冰道）vs 表层哑光霜雪斑块（0.76..0.90，与 SSRPass 严格对齐）
    float frostNoise = texture2D(uProcNoise, p * 0.025 + vec2(0.21, -0.17)).r + (iceOrmTop.g - 0.45) * 0.42;
    float frostPatch = smoothstep(0.58, 0.84, frostNoise);
    float rawIceRough = clamp(mix(min(iceOrmTop.g * 0.32, 0.14), 0.88, frostPatch), 0.05, 0.92);
    float iceRough = geometricSpecularAA(iceN, rawIceRough);
    float iceGloss = 1.0 - iceRough;

    // Schlick Fresnel (F0 = 0.02 冰/水物理菲涅尔项)
    float ndvIce = clamp(dot(iceN, -vd), 0.0, 1.0);
    float fresIce = 0.02 + 0.98 * safePow(1.0 - ndvIce, 5.0);

    // 纯物理厚冰下冰川河水透射底色（深冷剔透黑冰 + 双层视差冻冰气泡群 + 细锐应力裂纹 + 近岸厚冻雪冰棚过渡）
    float deepCrackLum = smoothstep(0.48, 0.84, dot(iceAlbDeep, vec3(0.33)));
    float topCrackLum  = smoothstep(0.56, 0.88, dot(iceAlbTop, vec3(0.33)));
    // 锐利细裂纹高光（增强厚冰冻结张力感）
    float stressCrack = smoothstep(0.70, 0.92, dot(iceAlbTop, vec3(0.33))) * 0.65
                      + smoothstep(0.68, 0.90, dot(iceAlbDeep, vec3(0.33))) * 0.45;
    // 双层视差冰封气泡群（浅层细白泡 + 深层冰蓝折射泡，仅近中景 90m 内采样）
    float iceBubbles = 0.0;
    if (dist < 90.0) {
      float bubFade = smoothstep(90.0, 10.0, dist);
      float b1 = smoothstep(0.78, 0.93, texture2D(uProcNoise, p * 0.68 + paraOff * 0.45).b);
      float b2 = smoothstep(0.80, 0.95, texture2D(uProcNoise, p * 1.24 + paraOff * 1.55 + vec2(0.43, 0.29)).b);
      iceBubbles = (b1 * 0.65 + b2 * 0.45) * bubFade * (1.0 - frostPatch * 0.7);
    }
    // 近岸浅水厚冻雪冰棚（depth0 < 0.44m 平滑过渡为磨砂岸雪，消除水岸黑边硬缝）
    float shoreShelf = smoothstep(0.44, 0.04, depth0);
    frostPatch = clamp(max(frostPatch, shoreShelf * 0.92), 0.0, 1.0);
    rawIceRough = clamp(mix(min(iceOrmTop.g * 0.32, 0.14), 0.88, frostPatch), 0.05, 0.92);
    iceRough = geometricSpecularAA(iceN, rawIceRough);
    iceGloss = 1.0 - iceRough;

    vec3 subGlacialWater = mix(vec3(0.026, 0.062, 0.125), vec3(0.006, 0.020, 0.052), smoothstep(0.06, 1.65, depth0));
    vec3 clearIceAlb = mix(subGlacialWater, iceAlbTop * vec3(0.14, 0.25, 0.42), 0.36);
    clearIceAlb += vec3(0.06, 0.14, 0.24) * deepCrackLum * (0.30 + 0.50 * iceGloss);
    clearIceAlb += vec3(0.12, 0.20, 0.32) * topCrackLum * 0.34;
    clearIceAlb += vec3(0.24, 0.38, 0.54) * stressCrack * 0.24;
    clearIceAlb += vec3(0.36, 0.52, 0.68) * iceBubbles * 0.38;
    // 表层哑光霜雪斑块与近岸冰棚高反照率
    vec3 frostAlb = mix(vec3(0.62, 0.70, 0.82), vec3(0.76, 0.82, 0.91), shoreShelf * 0.65) * mix(0.88, 1.06, iceOrmTop.r);
    vec3 iceBase = mix(clearIceAlb, frostAlb, frostPatch * 0.88);
    if (uR52 > 0.5) {
      // R52: deepen glassy clear-ice subsurface so it contrasts against matte white frost patches
      iceBase *= mix(vec3(1.0), vec3(0.74, 0.82, 0.90), iceGloss * 0.65);
    }

    float iceSv = sv * csmRiver;
    float iceNdl = max(dot(iceN, uSunDir), 0.0);
    // 真实物理直射/阴影能量配比：直射强光 + 阴影区冷蓝天空环境与遮蔽衰减，使木桥桁架、立柱与桥墩 CSM 阴影在冰面和霜雪上清晰锋利
    float shadowOcc = mix(0.48, 1.0, csmRiver);
    vec3 iceAmbTint = mix(vec3(0.46, 0.60, 0.86), vec3(0.74, 0.84, 1.0), csmRiver);
    vec3 iceLit = iceBase * (
      uSunColor * iceNdl * iceSv * 0.72 +
      uSkyZenith * iceAmbTint * 0.32 * iceOrmTop.r * shadowOcc
    );
    if (nightW > 0.001) {
      float mNdl = max(dot(iceN, moonWaterDir), 0.0);
      iceLit += iceBase * (vec3(0.038, 0.082, 0.175) + vec3(0.11, 0.20, 0.38) * mNdl * mix(0.35, 1.0, csmRiver)) * nightW;
    }
    float dTreeI = length(p - uTreePos.xz);
    float treeNightIce = clamp((0.26 - uSunDir.y) * 3.8, 0.0, 1.0);
    // 仅在哑光白霜斑块上保留圣诞树/烟花的漫反射微晕，光滑黑冰区完全交由实时 SSR 清晰呈现
    iceLit += uTreeGlowColor * exp(-dTreeI * 0.075) * uTreeGlow * treeNightIce * (0.02 + 0.16 * frostPatch);
    iceLit += uFireworkFlash * (0.06 + 0.28 * frostPatch) * 0.85;

    vec3 rdIce = safeNorm(reflect(vd, iceN));
    rdIce.y = max(rdIce.y, 0.02);
    // 阴影区上方被桥体/障碍遮挡，同步按 csmRiver 衰减天空镜面反射；霜雪区彻底抑制镜面反射保持哑光
    vec3 iceRefl = sanitizeColor(skyRadiance(rdIce), 4.5) * 0.46 * mix(0.22, 1.0, csmRiver);
    if (uR52 > 0.5) {
      float r52BankW = r52BankConiferMask(rdIce, dist) * (0.30 + 0.70 * iceGloss) * (1.0 - frostPatch * 0.66) * mix(0.25, 1.0, csmRiver);
      float r52BankGraz = 1.0 - smoothstep(0.055, 0.19, rdIce.y);
      float r52BankDark = clamp(r52BankW, 0.0, 0.85) * mix(0.45, 1.0, r52BankGraz);
      iceRefl *= 1.0 - 0.52 * r52BankDark;
      vec3 r52BankCol = vec3(0.016, 0.025, 0.024) * (0.28 + uSkyZenith * 0.72 + uSunColor * 0.05 * sv) + vec3(0.012, 0.018, 0.026) * nightW;
      iceRefl = mix(iceRefl, r52BankCol, clamp(r52BankW, 0.0, 0.85));
      if (uHasProbeAtlas > 0.5 && nightW > 0.01) {
        vec4 locIce = sampleLocalProbeAtlas(vWp, rdIce);
        if (locIce.a > 0.01) {
          float pBlend = locIce.a * nightW * (0.45 + 0.55 * iceGloss) * (1.0 - frostPatch * 0.68) * 0.74;
          iceRefl = mix(iceRefl, locIce.rgb * 1.15 * mix(0.32, 1.0, csmRiver), clamp(pBlend, 0.0, 0.82));
        }
      }
      vec3 r52TreeIce = r52TreeColumnRefl(rdIce, dist, iceGloss * (1.0 - frostPatch * 0.72));
      iceRefl += r52TreeIce * mix(0.35, 1.0, iceGloss) * (1.0 - frostPatch * 0.55) * 1.32;
      iceRefl += r52BridgeLanternRefl(rdIce, dist, iceGloss, frostPatch);
    }
    vec3 iceAurora = vec3(0.045, 0.165, 0.155) * uAurora * (0.55 + 0.45 * sin(vWp.x * 0.032 + uTime * 0.30)) * smoothstep(0.45, 0.05, rdIce.y);
    vec3 iceMoonRefl = vec3(0.24, 0.38, 0.62) * safePow(clamp(dot(iceN, safeNorm(moonWaterDir - vd)), 0.0, 1.0), mix(14.0, 140.0, iceGloss)) * nightW * iceGloss * mix(0.35, 1.0, csmRiver);
    vec3 iceSunSpec = uSunColor * iceSv * safePow(clamp(dot(iceN, hv), 0.0, 1.0), mix(24.0, 280.0, iceGloss)) * 0.42 * iceGloss * (1.0 - frostPatch);

    float matteSuppress = safePow(1.0 - frostPatch, 2.4);
    float reflWeight = clamp(fresIce * (0.18 + 0.72 * iceGloss) * matteSuppress, 0.0, 0.72);
    col = mix(iceLit, iceRefl + iceAurora + nightWaterGlow * 0.75, reflWeight) + iceMoonRefl + clamp(iceSunSpec, vec3(0.0), vec3(2.8));
    col += vec3(0.09, 0.13, 0.19) * topCrackLum * (0.16 + 0.84 * iceSv + 0.45 * nightW) * (1.0 - frostPatch * 0.6);
  } else {
    float dTreeW = length(p - uTreePos.xz);
    float treeNightW = clamp((0.26 - uSunDir.y) * 3.8, 0.0, 1.0);
    // Round 54: 物理修正 CSM 阴影作用域，仅温和压低天光遮蔽（直射水底与太阳波光已单独受 csmRiver 衰减），彻底消除 320m/420m CSM 远界水面跳亮断层
    vec3 waterLit = col * ((uR54 > 0.5) ? mix(0.86, 1.0, csmRiver) : mix(0.46, 1.0, csmRiver));
    waterLit += uTreeGlowColor * exp(-dTreeW * 0.068) * uTreeGlow * treeNightW * (0.04 + 0.14 * fres);
    waterLit += uFireworkFlash * (0.07 + 0.18 * fres);
    col = mix(waterLit, foamCol, foam * 0.72);
  }

  col = applyAtmo(col, vWp);
  col = sanitizeColor(col, 6.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Grass ────────────────────────────────────────────────────────────────────
export const grassVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam;   // scale, yaw, phase, hue
varying vec3 vWp;
varying vec3 vNrm;
varying float vT;
varying float vHue;
varying float vG;
void main(){
  float scale = aParam.x, yaw = aParam.y, phase = aParam.z;
  scale *= 1.0 + 0.45*uGreen + 0.9*uLush;     // lusher, taller in summer; tallest on the island
  vHue = aParam.w;
  float cy = cos(yaw), sy = sin(yaw);
  vec3 lp = vec3(position.x*cy, position.y, -position.x*sy);
  vec3 ln = normalize(vec3(normal.z*sy, normal.y, normal.z*cy));
  float g = gust(aOffset.xz);
  vG = g;
  float sway = sin(uTime*2.4 + phase + g*4.0);
  float bend = (0.10 + 1.0*g*g) * (0.65 + 0.35*sway);
  vec2 bdir = normalize(uWindDir + 0.35*vec2(sin(phase*7.0), cos(phase*3.0)));
  float t2 = position.y*position.y;
  vec3 wp = aOffset + lp*scale;
  wp.xz += bdir * bend * t2 * scale;
  wp.y  -= bend*bend * t2 * scale * 0.35;
  // high-frequency flutter, strongest in gusts, perpendicular to the bend
  float flut = sin(uTime*(9.0 + 7.0*fract(phase*0.13)) + phase*23.0) * (0.10 + 0.90*g*g);
  vec2 fdir = vec2(-bdir.y, bdir.x);
  wp.xz += fdir * flut * 0.035 * t2 * scale;
  wp.y  -= abs(flut) * 0.012 * t2 * scale;
  vWp = wp;
  vNrm = ln;
  vT = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const grassFrag = (common) => /* glsl */`
${common}
varying vec3 vWp;
varying vec3 vNrm;
varying float vT;
varying float vHue;
varying float vG;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec3 N = normalize(vNrm);
  if (!gl_FrontFacing) N = -N;
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.4));

  vec3 colA = mix(vec3(0.10, 0.14, 0.05), vec3(0.05, 0.17, 0.03), uGreen);
  colA = mix(colA, vec3(0.30, 0.18, 0.05), uAutumn);
  vec3 colB = mix(vec3(0.24, 0.21, 0.09), vec3(0.10, 0.24, 0.05), uGreen);
  colB = mix(colB, vec3(0.42, 0.26, 0.07), uAutumn);
  vec3 alb = mix(colA, colB, vHue);
  // the island stays vivid green whatever the season
  vec3 lush = mix(vec3(0.045, 0.20, 0.030), vec3(0.10, 0.34, 0.06), vHue);
  alb = mix(alb, lush, uLush);
  alb *= mix(0.45, 1.05, vT);

  float svRaw = sunVis(vWp.xz);
  float frost = (1.0 - smoothstep(0.15, 0.45, svRaw)) * smoothstep(0.55, 1.0, vT) * 0.55 * (1.0 - uLush*0.65);
  alb = mix(alb, vec3(0.58, 0.64, 0.72), 0.30*uLush*uWinter);
  alb = mix(alb, vec3(0.55, 0.60, 0.68), frost);

  float sv = svRaw * cloudShadow(vWp.xz);
  float ndl = max(dot(N, uSunDir), 0.0)*0.7 + 0.3;
  vec3 col = alb * uSunColor * ndl * sv;
  col += alb * mix(uGroundBounce, uSkyZenith*1.3, 0.75);
  float back = pow(max(dot(vd, uSunDir), 0.0), 4.0);
  col += alb * uSunColor * back * sv * (0.5 + 0.4*vT);
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Flowers ──────────────────────────────────────────────────────────────────
export const flowerVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam;   // scale, yaw, phase, type
varying vec2 vUv;
varying vec3 vWp;
varying float vType;
void main(){
  vUv = uv;
  vType = aParam.w;
  float scale = aParam.x, yaw = aParam.y, phase = aParam.z;
  scale *= uBloom;               // flowers bloom in late spring, vanish in winter
  float cy = cos(yaw), sy = sin(yaw);
  vec3 lp = vec3(position.x*cy + position.z*sy, position.y, -position.x*sy + position.z*cy);
  float g = gust(aOffset.xz);
  float bend = (0.06 + 0.5*g*g)*(0.6 + 0.4*sin(uTime*2.3 + phase));
  vec3 wp = aOffset + lp*scale;
  wp.xz += uWindDir * bend * position.y*position.y * scale;
  vWp = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const flowerFrag = (common) => /* glsl */`
${common}
varying vec2 vUv;
varying vec3 vWp;
varying float vType;
void main(){
  vec2 c = vUv*2.0 - 1.0;
  float r = length(c);
  float ang = atan(c.y, c.x);
  float petals = abs(cos(ang*2.5 + vType*7.0));
  float head = step(r, 0.35 + 0.55*petals);
  if (head < 0.5) discard;
  vec3 colW = vec3(0.85, 0.85, 0.80);
  vec3 colY = vec3(0.85, 0.70, 0.15);
  vec3 colP = vec3(0.55, 0.40, 0.75);
  vec3 alb = vType < 0.33 ? colW : (vType < 0.66 ? colY : colP);
  alb = mix(vec3(0.9, 0.8, 0.2), alb, smoothstep(0.0, 0.35, r));
  alb = mix(alb, vec3(0.74, 0.78, 0.84), 0.45*uWinter);
  float sv = sunVis(vWp.xz) * cloudShadow(vWp.xz);
  vec3 col = alb * (uSunColor*0.6*sv + uSkyZenith*0.7);
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Rocks (boulders + pebbles share, BOULDER define adds displacement) ──────
export const rockVert = (common, boulder) => /* glsl */`
${common}
${boulder ? '#define BOULDER' : ''}
attribute vec3 aOffset;
attribute vec4 aParam;   // scale, yaw, seed, flatten
varying vec3 vWp;
varying vec3 vNrm;
varying float vSeed;
varying float vScale;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, flat_ = aParam.w;
  vSeed = seed;
  vScale = scale;
  vec3 lp = position * vec3(1.0, flat_, 1.0);
  vec3 ln = normalize(normal / vec3(1.0, flat_, 1.0));
  #ifdef BOULDER
    float n = (vnoise(lp.xy*2.3 + seed) + vnoise(lp.yz*2.3 + seed*1.7) + vnoise(lp.zx*2.3 + seed*2.3))/3.0;
    float n2 = vnoise(lp.xz*5.0 + seed*3.1);
    lp *= 0.58 + 0.64*n + 0.16*n2;
    ln = normalize(mix(ln, normalize(lp), 0.7));
  #endif
  float cy = cos(yaw), sy = sin(yaw);
  vec3 rp = vec3(lp.x*cy + lp.z*sy, lp.y, -lp.x*sy + lp.z*cy);
  vec3 rn = vec3(ln.x*cy + ln.z*sy, ln.y, -ln.x*sy + ln.z*cy);
  vec3 wp = aOffset + rp*scale;
  vWp = wp;
  vNrm = rn;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const rockFrag = (common) => /* glsl */`
${common}
varying vec3 vWp;
varying vec3 vNrm;
varying float vSeed;
varying float vScale;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec3 N = normalize(vNrm);

  vec4 rn = texture2D(uProcNoise, vWp.xz * 0.22 + vec2(vSeed * 0.13, vSeed * 0.27));
  float det = rn.r * 0.62 + rn.g * 0.38;
  float hue = hash12(vec2(vSeed, vSeed*1.7));
  vec3 alb = mix(vec3(0.30, 0.29, 0.28), vec3(0.46, 0.43, 0.39), det);
  alb = mix(alb, vec3(0.38, 0.33, 0.27), hue*0.35);
  alb *= 0.85 + 0.3*rn.g;
  alb *= mix(1.0, 0.72, smoothstep(0.4, 1.5, vScale));

  // lichen patches on dry tops
  float relH = vWp.y - uWaterY;
  float lich = smoothstep(0.60, 0.68, rn.a) * smoothstep(0.3, 0.9, relH) * max(N.y, 0.0);
  vec3 lichCol = mix(vec3(0.48, 0.48, 0.18), vec3(0.58, 0.34, 0.12), hash12(vec2(vSeed*3.0, 1.0)));
  alb = mix(alb, lichCol, lich*0.22*smoothstep(120.0, 20.0, dist));

  // moss collar near the waterline
  float mossM = smoothstep(0.7, 0.10, relH) * smoothstep(0.2, 0.7, N.y) * smoothstep(0.55, 0.8, rn.r);
  alb = mix(alb, vec3(0.07, 0.15, 0.05), mossM*0.6);

  // wet/dry transition band
  float wetM = 1.0 - smoothstep(0.02, 0.30 + 0.25*rn.b, relH);
  wetM = clamp(wetM + (vWp.y < uWaterY + 0.02 ? 1.0 : 0.0), 0.0, 1.0);
  alb *= 1.0 - 0.50*wetM;

  // polish detail normal
  vec3 dN = normalize(N + 0.22*vec3(rn.g - 0.5, rn.r - 0.5, rn.b - 0.5));
  float specAmt = 0.08 + wetM*0.7;
  float rough = mix(0.7, 0.15, wetM);

  // 冬季岩石按重力方向 (N.y) 与风向偏置自然积雪；小岸石高于水线 12cm 轻覆厚雪彻底消除左岸黑斑
  if (uWinter > 0.5) {
    float windBias = dot(N.xz, normalize(uWindDir)) * 0.12;
    float smallPebbleCover = (1.0 - smoothstep(0.08, 0.22, vScale)) * smoothstep(0.08, 0.28, relH);
    float rockSnow = max(
      smoothstep(0.32, 0.72, N.y + windBias + (det - 0.5) * 0.22) * (1.0 - wetM) * smoothstep(0.06, 0.38, relH),
      smallPebbleCover * 0.92
    );
    alb = mix(alb, vec3(0.58, 0.65, 0.76), rockSnow * 0.94);
    rough = mix(rough, 0.78, rockSnow);
    specAmt = mix(specAmt, 0.06, rockSnow);
  }

  // offset shadow lookup so big stamped boulders don't self-darken
  vec3 wpS = vWp + vec3(uSunDir.x, 0.0, uSunDir.z)*vScale*1.8;
  float sv = sunVis(wpS.xz) * cloudShadow(vWp.xz);
  float ndl = max(dot(dN, uSunDir), 0.0);
  vec3 col = alb * uSunColor * ndl * sv;
  vec3 amb = mix(uGroundBounce, uSkyZenith*1.05, dN.y*0.5 + 0.5);
  // 补充与地形一致的夜间冷蓝月光漫反射，彻底根治雪夜岸边卵石变纯黑斑点的问题！
  float nightR = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);
  if (nightR > 0.001) {
    vec3 moonDirR = normalize(vec3(-0.42, 0.62, 0.66));
    float moonNR = max(dot(dN, moonDirR), 0.0);
    amb += vec3(0.068, 0.105, 0.185) * nightR * clamp(dN.y * 0.55 + 0.45, 0.0, 1.0);
    col += alb * vec3(0.16, 0.25, 0.40) * moonNR * nightR;
  }
  col += alb * amb * (0.55 + 0.45*max(dN.y, 0.0));
  vec3 hv = normalize(uSunDir - vd);
  float p = exp2(9.0*(1.0 - rough) + 1.0);
  float fres = 0.04 + 0.96*pow(1.0 - max(dot(dN, -vd), 0.0), 5.0);
  col += uSunColor * sv * ndl * specAmt * fres * pow(max(dot(dN, hv), 0.0), p) * (p + 8.0)*0.04;

  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Ice shelves ──────────────────────────────────────────────────────────────
export const iceVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam;   // scale, yaw, seed, tilt
varying vec3 vWp;
varying vec3 vNrm;
varying float vSeed;
varying float vRad;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, tilt = aParam.w;
  vSeed = seed;
  vRad = length(position.xz);
  float cy = cos(yaw), sy = sin(yaw);
  vec3 lp = position;
  lp.y += (vnoise(lp.xz*3.0 + seed)*0.5 - 0.25)*0.035;
  vec3 rp = vec3(lp.x*cy + lp.z*sy, lp.y + lp.x*tilt, -lp.x*sy + lp.z*cy);
  vec3 wp = aOffset + rp*scale;
  vWp = wp;
  vNrm = normalize(vec3(-tilt*cy, 1.0, tilt*sy));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const iceFrag = (common) => /* glsl */`
${common}
varying vec3 vWp;
varying vec3 vNrm;
varying float vSeed;
varying float vRad;
void main(){
  // 严格水体掩码：任何覆盖到干雪岸坡（groundH > uWaterY）上的片元平滑羽化剔除，彻底消除跨岸多边形穿帮
  float hBed = groundH(vWp.xz);
  float waterMask = smoothstep(0.015, -0.08, hBed - uWaterY);
  if (waterMask < 0.01) discard;

  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec3 N = normalize(vNrm);
  vec4 proc = texture2D(uProcNoise, vWp.xz * 0.34 + vec2(vSeed * 0.017, -vSeed * 0.013));
  float frostEdge = smoothstep(0.32, 0.84, proc.r);
  float edgeFade = smoothstep(1.0, 0.36, vRad + (frostEdge - 0.5) * 0.24);
  if (edgeFade < 0.01) discard;

  float crack = smoothstep(0.74, 0.96, 1.0 - proc.a) * 0.65;
  float bub = smoothstep(0.76, 0.95, proc.g);
  float fres = pow(1.0 - max(dot(N, -vd), 0.0), 3.0);
  float sv = sunVis(vWp.xz) * cloudShadow(vWp.xz);

  vec3 base = uSkyZenith*1.15 + uSunColor*0.06*sv;
  vec3 col = base * vec3(0.74, 0.88, 1.0) * 0.58;
  col += vec3(0.88, 0.95, 1.0) * (crack * 0.72 + frostEdge * 0.24) * (uSkyZenith*0.85 + uSunColor*0.12*sv);
  col += vec3(1.0) * bub * uSkyZenith * 0.35;
  float nearTree = exp(-length(vWp.xz - uTreePos.xz) * 0.065) * uTreeGlow;
  col += uTreeGlowColor * (0.24 + 0.48 * fres + 0.35 * crack) * nearTree;
  col += skyRadiance(reflect(vd, N)) * (0.06 + 0.52*fres);
  vec3 hv = normalize(uSunDir - vd);
  col += uSunColor * sv * pow(max(dot(N, hv), 0.0), 420.0) * 2.1;

  float alpha = clamp((0.36 + 0.32*fres + 0.22*crack + 0.14*frostEdge) * edgeFade * waterMask, 0.0, 0.82);
  if (alpha < 0.01) discard;
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, alpha);
}
`;

// ── 冰河贴地漂移冷雾带（Phase 2 河谷电影级空气纵深：近处自动淡出不糊脸，柔和随风流动）──
export const riverMistVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam; // x: width, y: height, z: seed, w: driftSpeed
varying vec2 vUv;
varying vec3 vWp;
varying float vSeed;
void main(){
  vUv = uv;
  vSeed = aParam.z;
  float drift = sin(uTime * 0.14 * aParam.w + aParam.z * 6.283) * 4.5;
  vec3 c = aOffset + vec3(drift * uWindDir.x, sin(uTime * 0.22 + aParam.z * 9.0) * 0.18, drift * uWindDir.y);
  // 水平朝向相机的 Y 轴圆柱公告牌（贴水面不倾倒）
  vec3 toCam = normalize(vec3(cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z) + vec3(1e-5, 0.0, 0.0));
  vec3 right = normalize(vec3(-toCam.z, 0.0, toCam.x));
  vec3 wp = c + right * ((uv.x - 0.5) * aParam.x) + vec3(0.0, uv.y * aParam.y, 0.0);
  vWp = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

export const riverMistFrag = (common) => /* glsl */`
${common}
varying vec2 vUv;
varying vec3 vWp;
varying float vSeed;
void main(){
  float dist = length(vWp - cameraPosition);
  // 近处 < 9m 自动淡出防糊脸；远处 > 220m 柔和消散
  float distMask = smoothstep(9.0, 26.0, dist) * (1.0 - smoothstep(140.0, 240.0, dist));
  if (distMask < 0.01) discard;

  // 椭圆柔和羽化 + 贴水面下浓上薄渐变
  float rx = abs(vUv.x - 0.5) * 2.0;
  float edgeX = 1.0 - smoothstep(0.18, 1.0, rx);
  float edgeY = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.28, 1.0, vUv.y));

  vec2 uv1 = vUv * vec2(2.2, 1.3) + vec2(uTime * 0.018 + vSeed * 0.37, -uTime * 0.008);
  vec2 uv2 = vUv * vec2(4.1, 2.4) + vec2(-uTime * 0.012 + vSeed * 0.71, uTime * 0.011);
  float n1 = texture2D(uProcNoise, uv1).r;
  float n2 = texture2D(uProcNoise, uv2).g;
  float wisp = smoothstep(0.26, 0.82, n1 * 0.62 + n2 * 0.38);

  float alpha = edgeX * edgeY * wisp * distMask * 0.30;
  if (alpha < 0.006) discard;

  float nightS = clamp((0.02 - uSunDir.y) * 9.0, 0.0, 1.0);
  vec3 mistCol = mix(
    mix(uHorizonCold, uHorizonWarm, 0.45) * 0.92 + uSunColor * 0.14,
    vec3(0.32, 0.46, 0.66) * (0.65 + uSkyZenith * 1.15),
    nightS
  );
  // 受河心圣诞树与木桥暖灯照耀时泛起柔和暖金雾晕
  float nearTree = exp(-length(vWp.xz - uTreePos.xz) * 0.042) * uTreeGlow;
  mistCol += uTreeGlowColor * nearTree * 0.42;
  mistCol = applyAtmo(mistCol, vWp);
  gl_FragColor = vec4(sanitizeColor(mistCol, 4.0), alpha);
}
`;

// ── Mist billboards ──────────────────────────────────────────────────────────
export const mistVert = (common) => /* glsl */`
${common}
attribute vec3 aCenter;
attribute vec4 aParam;   // sizeX, sizeY, seed, drift speed
varying vec2 vUv;
varying vec3 vWp;
varying float vSeed;
uniform vec2 uWrapX;     // x0, span
void main(){
  vUv = uv;
  vSeed = aParam.z;
  vec3 c = aCenter;
  c.x = uWrapX.x + mod(c.x - uWrapX.x + uWindDir.x*uTime*aParam.w, uWrapX.y);
  c.z += uWindDir.y*uTime*aParam.w*0.4;
  c.y += sin(uTime*0.05 + aParam.z*9.0)*1.5;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 off = (uv - 0.5) * vec2(aParam.x, aParam.y) * 2.0;
  vec3 wp = c + right*off.x + up*off.y;
  vWp = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const mistFrag = (common) => /* glsl */`
${common}
varying vec2 vUv;
varying vec3 vWp;
varying float vSeed;
uniform float uMistGain;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec2 c = vUv*2.0 - 1.0;
  float radial = smoothstep(1.0, 0.15, length(c));
  float n = fbm(vUv*vec2(3.0, 2.0) + vSeed*17.0 + vec2(uTime*0.016, uTime*0.005));
  float alpha = radial * smoothstep(0.25, 0.75, n);

  // heightfield-based soft clip so sheets never slice the terrain hard (pushed far back from island sightline)
  float gh = groundH(vWp.xz);
  alpha *= smoothstep(0.0, 5.0, vWp.y - gh);
  alpha *= smoothstep(110.0, 260.0, dist);

  float sv = sunVis(vWp.xz);
  float forward = pow(max(dot(vd, uSunDir), 0.0), 5.0);
  vec3 col = uSkyZenith*0.75 + uHorizonCold*0.25;
  col += uSunColor * 0.05 * sv * (0.22 + forward*1.6);
  col = mix(col, uHorizonWarm*1.1, forward*sv*0.35);
  gl_FragColor = vec4(col, alpha * uMistGain);
}
`;

// ── Drifting particles (pollen / snow crystals in sunbeams) ─────────────────
export const moteVert = (common) => /* glsl */`
${common}
attribute float aSeed;
varying float vLight;
varying float vSeed;
uniform vec3 uMoteCenter;
void main(){
  vSeed = aSeed;
  vec3 p = position;
  float t = uTime;
  p.x += uWindDir.x*t*0.55 + sin(t*0.5 + aSeed*13.0)*0.7;
  p.z += uWindDir.y*t*0.55 + cos(t*0.4 + aSeed*7.0)*0.7;
  p.y += sin(t*0.33 + aSeed*23.0)*0.5;
  vec3 box = vec3(120.0, 9.0, 120.0);
  p = mod(p - uMoteCenter + box*0.5, box) - box*0.5 + uMoteCenter;
  vec3 toP = p - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  float sv = sunVis(p.xz);
  float forward = pow(max(dot(vd, uSunDir), 0.0), 8.0);
  vLight = sv * (0.04 + forward*3.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(140.0 / max(dist, 1.0), 0.5, 5.0);
  gl_Position = projectionMatrix * mv;
}
`;
export const moteFrag = (common) => /* glsl */`
${common}
varying float vLight;
varying float vSeed;
void main(){
  vec2 c = gl_PointCoord*2.0 - 1.0;
  float a = smoothstep(1.0, 0.2, length(c));
  vec3 col = mix(vec3(1.0, 0.85, 0.6), vec3(0.9, 0.95, 1.0), step(0.7, vSeed)) * uSunColor * 0.25;
  float alpha = a * clamp(vLight, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col * vLight, alpha);
}
`;

// ── Insects ──────────────────────────────────────────────────────────────────
export const insectVert = (common) => /* glsl */`
${common}
attribute float aSeed;
varying float vGlow;
void main(){
  vec3 p = position;
  float t = uTime;
  float s = aSeed*43.7;
  p.x += sin(t*(2.0 + fract(s)*3.0) + s)*0.5 + sin(t*0.7 + s*2.0)*0.9;
  p.y += sin(t*(3.1 + fract(s*1.3)*2.0) + s*3.0)*0.30;
  p.z += cos(t*(2.4 + fract(s*0.7)*3.0) + s*5.0)*0.5;
  vec3 toP = p - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vGlow = pow(max(dot(vd, uSunDir), 0.0), 6.0) * sunVis(p.xz);
  gl_PointSize = clamp(60.0 / max(dist, 1.0), 1.0, 4.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
export const insectFrag = (common) => /* glsl */`
${common}
varying float vGlow;
void main(){
  vec2 c = gl_PointCoord*2.0 - 1.0;
  float a = smoothstep(1.0, 0.3, length(c));
  vec3 col = vec3(0.02, 0.02, 0.02) + uSunColor*0.12*vGlow;
  gl_FragColor = vec4(col, a*0.85);
}
`;

// ── Dew droplets ─────────────────────────────────────────────────────────────
export const dewVert = (common) => /* glsl */`
${common}
attribute float aSeed;
varying float vSpark;
void main(){
  vec3 p = position;
  float g = gust(p.xz);
  p.x += g*0.05; // droplets ride the blade tips
  vec3 toP = p - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  float forward = pow(max(dot(vd, uSunDir), 0.0), 24.0);
  vSpark = (0.10 + forward*8.0) * sunVis(p.xz) * smoothstep(28.0, 6.0, dist);
  gl_PointSize = clamp(50.0 / max(dist, 1.0), 0.5, 4.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
export const dewFrag = (common) => /* glsl */`
${common}
varying float vSpark;
void main(){
  vec2 c = gl_PointCoord*2.0 - 1.0;
  float a = smoothstep(1.0, 0.1, length(c));
  float alpha = a * clamp(vSpark, 0.0, 1.0);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(uSunColor * 0.4 * vSpark + uSkyZenith*0.3, alpha);
}
`;

// ── Driftwood / roots ────────────────────────────────────────────────────────
export const woodVert = /* glsl */`
varying vec3 vWp;
varying vec3 vNrm;
void main(){
  vWp = (modelMatrix * vec4(position, 1.0)).xyz;
  vNrm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
export const woodFrag = (common) => /* glsl */`
${common}
varying vec3 vWp;
varying vec3 vNrm;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec3 N = normalize(vNrm);
  float grain = fbm(vec2(vWp.x*1.5 + vWp.z*1.5, vWp.y*14.0));
  vec3 alb = mix(vec3(0.23, 0.17, 0.12), vec3(0.42, 0.34, 0.25), grain);
  alb = mix(alb, vec3(0.55, 0.52, 0.46), smoothstep(0.7, 0.9, grain)*0.5); // silvered weathering
  float relH = vWp.y - uWaterY;
  float wetM = 1.0 - smoothstep(0.02, 0.35, relH);
  alb *= 1.0 - 0.5*wetM;
  float rough = mix(0.8, 0.3, wetM);
  float spec = 0.06 + wetM*0.4;
  if (uWinter > 0.5) {
    float wSnow = smoothstep(0.42, 0.80, N.y + (grain - 0.5) * 0.18) * (1.0 - wetM);
    alb = mix(alb, vec3(0.86, 0.90, 0.96), wSnow * 0.88);
    rough = mix(rough, 0.76, wSnow);
    spec = mix(spec, 0.10, wSnow);
  }
  vec3 col = litSurface(alb, N, vWp, vd, spec, rough, 0.8);
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Rickety bridge: weathered planks, posts and rope rails ───────────────────
// Geometry is authored in world space (model matrix = identity). aWood.x is a
// per-piece grain seed; aWood.y is the kind: 0 plank/beam, 1 post, 2 rope.
export const bridgeVert = /* glsl */`
attribute vec2 aWood;
varying vec3 vWp;
varying vec3 vNrm;
varying vec2 vWood;
void main(){
  vWp = position;
  vNrm = normalize(normal);
  vWood = aWood;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;
export const bridgeFrag = (common) => /* glsl */`
${common}
${FRAG_SPEC_AA}
varying vec3 vWp;
varying vec3 vNrm;
varying vec2 vWood;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec3 N = normalize(vNrm);
  if (!gl_FrontFacing) N = -N;
  float seed = vWood.x;
  float kind = vWood.y;

  // 扫描 wood_log PBR 三平面融合（物理一致性木纹尺度 + ORM AO/Roughness + 三平面切线法线凹凸）
  vec3 baw = vec3(safePow(abs(N.x), 4.0), safePow(abs(N.y), 4.0), safePow(abs(N.z), 4.0));
  baw /= max(baw.x + baw.y + baw.z, 1e-4);
  vec2 bUV = vWp.xz * 0.56 * baw.y + vWp.zy * 0.56 * baw.x + vWp.xy * 0.56 * baw.z + vec2(seed * 0.17, seed * 0.09);
  vec3 wAlb = texture2D(uPbrWoodAlbedo, bUV).rgb;
  vec3 wOrm = texture2D(uPbrWoodOrm, bUV).rgb;
  vec3 wNor = texture2D(uPbrWoodNormal, bUV).rgb * 2.0 - 1.0;

  float grain = fbm(vec2((vWp.x + vWp.z)*1.6 + seed*7.0, vWp.y*9.5 + seed*3.0));
  float fibre = 0.5 + 0.5*sin((vWp.x*6.2 + vWp.z*6.2 + seed*40.0) + grain*5.0);
  // 校准硬件 sRGB->Linear 后的原木反照率，保留丰富暖棕木纹明暗层次，杜绝水岸背光发黑剪影
  vec3 woodLin = max(wAlb * 1.62, vec3(0.062, 0.040, 0.024));
  vec3 alb = mix(woodLin, mix(vec3(0.24, 0.16, 0.095), vec3(0.46, 0.34, 0.21), grain), 0.22);
  alb *= 0.86 + 0.28 * fibre;
  // 按三平面方向把切线法线映射到水平与垂直立面，清晰呈现立柱、横梁与桥板木纹凹凸
  float woodNFade = smoothstep(75.0, 3.0, dist);
  float nStr = 0.72 * woodNFade;
  vec3 nPerturb = vec3(0.0);
  nPerturb += vec3(wNor.x, 0.0, -wNor.y) * baw.y;
  nPerturb += vec3(0.0, -wNor.y, wNor.x) * baw.x;
  nPerturb += vec3(wNor.x, -wNor.y, 0.0) * baw.z;
  N = safeNorm(N + nPerturb * nStr);

  if (kind > 1.5){                         // rope rails — pale frayed cord
    alb = mix(vec3(0.42, 0.36, 0.24), vec3(0.60, 0.54, 0.41), fibre);
  }

  // damp + mossy near the waterline（适度保留湿润对比但避免木桩变死黑）
  float relH = vWp.y - uWaterY;
  float wetM = 1.0 - smoothstep(0.05, 0.65, relH);
  float moss = smoothstep(0.32, 0.0, relH)*smoothstep(0.48, 0.72, grain)*step(0.2, N.y);
  alb *= 1.0 - 0.24*wetM;
  alb = mix(alb, vec3(0.07, 0.17, 0.06), clamp(moss*0.65 + uLush*0.12*step(0.3,N.y)*smoothstep(1.5,0.2,relH), 0.0, 0.75));

  float rough = geometricSpecularAA(N, clamp(mix(wOrm.g, 0.32, wetM), 0.28, 0.92));
  float spec = (kind > 1.5 ? 0.025 : 0.08) + wetM*0.36;
  // 冬季栈桥与木桩顶面按重力方向自然积雪
  if (uWinter > 0.5) {
    float bSnow = smoothstep(0.55, 0.88, N.y + (grain - 0.5) * 0.25) * (1.0 - wetM * 0.85);
    alb = mix(alb, vec3(0.68, 0.74, 0.84), bSnow * (kind > 1.5 ? 0.55 : 0.72));
    rough = mix(rough, 0.78, bSnow);
  }
  vec3 col = litSurface(alb, N, vWp, vd, spec, rough, 0.92 * mix(0.72, 1.08, wOrm.r));
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Ferns: arching pinnate fronds clustered on the lush island ───────────────
export const fernVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam;   // scale, yaw, phase, hue
varying vec2 vUv;
varying vec3 vWp;
varying vec3 vNrm;
varying float vHue;
void main(){
  vUv = uv; vHue = aParam.w;
  float scale = aParam.x*(0.75 + 0.5*uGreen + 0.45*uLush);
  float yaw = aParam.y, phase = aParam.z;
  float arch = position.y*position.y;
  vec3 lp = vec3(position.x*(1.0 - 0.35*position.y), position.y, arch*0.6);  // taper + curl forward
  float cy = cos(yaw), sy = sin(yaw);
  vec3 rp = vec3(lp.x*cy + lp.z*sy, lp.y, -lp.x*sy + lp.z*cy);
  vec3 wp = aOffset + rp*scale;
  wp.y -= arch*0.5*scale;                  // the frond arches over and droops
  float g = gust(aOffset.xz);
  float sway = 0.05 + 0.5*g*g;
  wp.xz += normalize(uWindDir + 0.3*vec2(sin(phase*5.0), cos(phase*3.0)))
           * sway * position.y*position.y * scale * (0.7 + 0.3*sin(uTime*2.0 + phase));
  vNrm = normalize(vec3(-sy, 0.55, cy));
  vWp = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const fernFrag = (common) => /* glsl */`
${common}
varying vec2 vUv;
varying vec3 vWp;
varying vec3 vNrm;
varying float vHue;
void main(){
  // lanceolate frond: a rachis with pinnate leaflets, widest near the middle
  float t = vUv.y;
  float ax = abs(vUv.x - 0.5);
  float hw = 0.46*pow(sin(clamp(t, 0.001, 0.999)*3.14159), 0.7) + 0.015;
  if (ax > hw) discard;
  float comb = (t - 1.15*ax)/0.085;
  float barb = abs(fract(comb) - 0.5);
  float leaflet = smoothstep(0.5, 0.22, barb)*smoothstep(hw, hw*0.35, ax);
  float rachis = smoothstep(0.035, 0.0, ax)*smoothstep(1.0, 0.9, t);
  float m = max(rachis, leaflet);
  if (m < 0.34) discard;

  vec3 toP = vWp - cameraPosition;
  vec3 vd = toP / max(length(toP), 0.001);
  vec3 N = normalize(vNrm);
  if (!gl_FrontFacing) N = -N;

  vec3 alb = mix(vec3(0.035, 0.150, 0.028), vec3(0.105, 0.330, 0.065), vHue);
  alb *= mix(0.55, 1.05, t);               // darker at the crozier base
  alb = mix(alb, vec3(0.60, 0.66, 0.74), 0.34*uLush*uWinter);
  float sv = sunVis(vWp.xz)*cloudShadow(vWp.xz);
  float ndl = max(dot(N, uSunDir), 0.0)*0.7 + 0.3;
  vec3 col = alb*uSunColor*ndl*sv;
  col += alb*mix(uGroundBounce, uSkyZenith*1.25, 0.7);
  float back = pow(max(dot(vd, uSunDir), 0.0), 3.0);
  col += alb*uSunColor*back*sv*0.8;        // translucent backlit fronds
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Birds: circling silhouettes with wing flap ───────────────────────────────
export const birdVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam;   // orbit radius, angular speed, phase, scale
varying vec2 vUv;
varying vec3 vWp;
void main(){
  vUv = uv;
  float R = aParam.x, w = aParam.y, ph = aParam.z, sc = aParam.w;
  float a = ph + uTime*w;
  vec3 c = aOffset + vec3(cos(a)*R, sin(a*2.13 + ph)*5.0, sin(a)*R);
  vec3 lp = position;
  float flap = sin(uTime*(6.5 + fract(ph)*3.0) + ph*9.0);
  flap *= 0.25 + 0.75*smoothstep(0.35, 0.55, fract(uTime*0.05 + ph*0.37)); // glide phases
  lp.y += abs(lp.x)*flap*0.7;
  float hd = (w > 0.0) ? -a : 3.14159265 - a;   // face direction of travel
  float cy = cos(hd), sy = sin(hd);
  vec3 rp = vec3(lp.x*cy + lp.z*sy, lp.y, -lp.x*sy + lp.z*cy);
  vec3 wp = c + rp*sc;
  vWp = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const birdFrag = (common) => /* glsl */`
${common}
varying vec2 vUv;
varying vec3 vWp;
void main(){
  vec2 q = vUv - 0.5;
  float halfw = mix(0.42, 0.05, clamp(abs(q.x)*2.0, 0.0, 1.0));
  if (abs(q.y) > halfw*0.5) discard;
  vec3 toP = vWp - cameraPosition;
  vec3 vd = toP/max(length(toP), 0.001);
  vec3 col = vec3(0.035, 0.033, 0.035);
  col += uSunColor*0.03*pow(max(dot(vd, uSunDir), 0.0), 3.0);
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Fish-rise rings on calm pools ────────────────────────────────────────────
export const ringVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam;   // size, seed, cycle speed, _
varying vec2 vUv;
varying vec3 vWp;
varying float vPh;
varying float vAct;
void main(){
  vUv = uv;
  float seed = aParam.y, spd = aParam.z;
  float cyc = floor(uTime*spd + seed*7.0);
  vAct = step(hash12(vec2(cyc, seed*31.0)), 0.30);   // most cycles stay quiet
  vPh = fract(uTime*spd + seed*7.0);
  vec3 wp = aOffset + vec3((uv.x - 0.5)*aParam.x, 0.0, (uv.y - 0.5)*aParam.x);
  vWp = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const ringFrag = (common) => /* glsl */`
${common}
varying vec2 vUv;
varying vec3 vWp;
varying float vPh;
varying float vAct;
void main(){
  if (vAct < 0.5) discard;
  vec2 c = vUv*2.0 - 1.0;
  float r = length(c);
  float ring  = exp(-pow((r - vPh*0.95)*16.0, 2.0));
  float ring2 = exp(-pow((r - max(vPh - 0.18, 0.0)*0.95)*20.0, 2.0))*0.5;
  float plop  = exp(-r*r*40.0) * smoothstep(0.10, 0.02, vPh);
  float a = (ring + ring2)*(1.0 - vPh)*0.45 + plop*0.9;
  float sv = sunVis(vWp.xz);
  vec3 col = uSkyZenith*1.0 + uSunColor*0.12*sv;
  a *= smoothstep(160.0, 30.0, length(vWp - cameraPosition));
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0)*0.7);
}
`;

// ── Splash droplets at rapids, shorelines, wet boulders ─────────────────────
export const splashVert = (common) => /* glsl */`
${common}
attribute vec4 aParam;   // seed, rate, height, spread
varying float vA;
void main(){
  float seed = aParam.x;
  float cyc = floor(uTime*aParam.y + seed*17.0);
  float ph  = fract(uTime*aParam.y + seed*17.0);
  vec2 dir = normalize(hash22(vec2(seed*43.0, cyc)) - 0.5 + vec2(0.001));
  vec3 p = position;
  p.xz += dir * ph * aParam.w;
  p.y  += aParam.z * 4.0*ph*(1.0 - ph);
  vec3 toP = p - cameraPosition;
  float dist = length(toP);
  float sv = sunVis(p.xz);
  float back = pow(max(dot(toP/dist, uSunDir), 0.0), 4.0);
  vA = (1.0 - ph)*(1.0 - ph) * smoothstep(80.0, 14.0, dist) * (0.30 + 0.70*sv) * (0.5 + back*1.5);
  gl_PointSize = clamp(160.0*aParam.z*(1.0 - ph*0.5)/max(dist, 1.0), 0.5, 7.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
export const splashFrag = (common) => /* glsl */`
${common}
varying float vA;
void main(){
  vec2 c = gl_PointCoord*2.0 - 1.0;
  float a = smoothstep(1.0, 0.25, length(c)) * clamp(vA, 0.0, 1.0);
  if (a < 0.02) discard;
  vec3 col = uSkyZenith*1.2 + uSunColor*0.22;
  gl_FragColor = vec4(col, a);
}
`;

// ── Trees: 树干与树冠 100% 共享同一世界空间弯曲函数，彻底根治大风分离 Bug ──
const TREE_GROW = /* glsl */`
float treeGrow(float dly){
  float g = smoothstep(0.22 + dly*0.55, 1.15 + dly*0.45, uSeasonT)
          * (1.0 - smoothstep(3.45 + dly*0.25, 3.95, uSeasonT));
  return g;
}
vec3 computeTreeWorldPos(vec3 lp, vec3 instPos, float scale, float yaw, float seed, float g){
  // 1) 树干与树叶完全共享的轻微自然倾角
  float leanX = (fract(seed * 0.37) - 0.5) * 0.065;
  float leanZ = (fract(seed * 0.71) - 0.5) * 0.065;
  vec3 p = vec3(lp.x + leanX * lp.y, lp.y, lp.z + leanZ * lp.y);
  // 2) 先旋转到世界朝向再施加全局世界风场弯曲（绝不把世界风向按局部 yaw 旋转）
  float cy = cos(yaw), sy = sin(yaw);
  vec3 rp = vec3(p.x*cy + p.z*sy, p.y, -p.x*sy + p.z*cy) * scale * g;
  // 3) 统一高度二次弯曲公式：树干某高度处与同高度枝叶承受完全等量水平位移
  float bendFactor = pow(clamp(lp.y / 8.0, 0.0, 1.25), 2.0);
  float gw = gust(instPos.xz) * (0.35 + uWindStrength * 0.78);
  float wave = sin(uTime * 1.45 + dot(instPos.xz, vec2(0.052, 0.046)) + seed * 3.14159);
  vec2 windOffset = uWindDir * (gw * 0.36 + wave * 0.16 * (0.35 + uWindStrength * 0.65)) * bendFactor * scale * g;
  return instPos + rp + vec3(windOffset.x, 0.0, windOffset.y);
}
`;
export const treeWoodVert = (common) => /* glsl */`
${common}
${TREE_GROW}
attribute vec3 aOffset;
attribute vec4 aParam;   // scale, yaw, seed, stagger delay
varying vec3 vWp;
varying vec3 vNrm;
varying float vSeed;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, dly = aParam.w;
  float g = treeGrow(dly);
  vSeed = seed;
  float cy = cos(yaw), sy = sin(yaw);
  vec3 rn = vec3(normal.x*cy + normal.z*sy, normal.y, -normal.x*sy + normal.z*cy);
  vec3 wp = computeTreeWorldPos(position, aOffset, scale, yaw, seed, g);
  vWp = wp; vNrm = rn;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const treeWoodFrag = (common) => /* glsl */`
${common}
uniform vec3 uBarkA;
uniform vec3 uBarkB;
varying vec3 vWp;
varying vec3 vNrm;
varying float vSeed;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP/max(dist, 0.001);
  vec3 N = normalize(vNrm);
  float strp = vnoise(vec2(vWp.y*9.0 + vSeed, atan(N.x, N.z)*1.6));
  float barkFissure = vnoise(vec2(vWp.y*22.0 + vSeed*2.0, atan(N.x, N.z)*6.0));
  vec3 bark = mix(uBarkA, uBarkB, smoothstep(0.35, 0.75, strp));
  bark *= 0.78 + 0.36*barkFissure;
  // 树干与横枝朝上表面在冬季自然挂雪
  if (uWinter > 0.5) {
    float bSnow = smoothstep(0.35, 0.78, N.y + (strp - 0.5) * 0.25);
    bark = mix(bark, vec3(0.86, 0.90, 0.97), bSnow * 0.85);
  }
  vec3 col = litSurface(bark, N, vWp, vd, 0.025, 0.88, 0.72);
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, 1.0);
}
`;
export const treeLeafVert = (common) => /* glsl */`
${common}
${TREE_GROW}
attribute vec3 aOffset;
attribute vec4 aParam;
attribute vec3 aCardC;     // card center (collapse target)
attribute vec3 aSphereN;   // canopy-sphere shading normal
attribute vec4 aLeaf;      // hue rand, bud rand, shed rand, flutter phase
attribute float aOcc;      // 0 deep in the crown → 1 outer shell
varying vec3 vWp;
varying vec3 vNrm;
varying vec3 vSN;
varying vec2 vUv;
varying vec4 vLeaf;
varying float vOcc;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, dly = aParam.w;
  vLeaf = aLeaf; vUv = uv; vOcc = aOcc;
  float g = treeGrow(dly);
  float cy = cos(yaw), sy = sin(yaw);
  vec3 wn = vec3(normal.x*cy + normal.z*sy, normal.y, -normal.x*sy + normal.z*cy);
  // 与树干 100% 同步的刚体风弯位移
  vec3 wp = computeTreeWorldPos(position, aOffset, scale, yaw, seed, g);
  // 仅在法线方向叠加极微弱高频微颤（amplitude <= 0.015m），绝不影响枝干贴合度
  float flutter = sin(uTime*(3.2 + aLeaf.w*4.0) + aLeaf.w*40.0) * 0.014 * (0.35 + min(uWindStrength, 2.5) * 0.35) * uv.y;
  wp += wn * flutter * scale * g;
  vWp = wp;
  vNrm = wn;
  vSN  = vec3(aSphereN.x*cy + aSphereN.z*sy, aSphereN.y, -aSphereN.x*sy + aSphereN.z*cy);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const treeLeafFrag = (common) => /* glsl */`
${common}
varying vec3 vWp;
varying vec3 vNrm;
varying vec3 vSN;
varying vec2 vUv;
varying vec4 vLeaf;
varying float vOcc;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP/max(dist, 0.001);

  // ── procedural needle frond: a fishbone of paired needles angling up-and-out
  // from a central rachis, the whole spray tapering from a broad base to a point
  float t  = vUv.y;                    // 0 base → 1 tip of the spray
  float xc = vUv.x - 0.5;              // signed offset from the rachis
  float ax = abs(xc);
  float hw = 0.47*pow(max(1.0 - t, 0.0), 0.62);          // envelope half-width
  if (ax > hw) discard;

  // chevron coordinate: constant along a single needle → fract() makes the comb.
  // needles soften with distance so the comb dissolves into a solid frond (LOD)
  float jit = vnoise(vec2(t*7.0, vLeaf.w*23.0))*0.012;
  float slope = 1.55;
  float comb = (t - slope*ax)/0.070 + jit*30.0;          // needle index along rachis
  float barb = abs(fract(comb) - 0.5);                   // 0 at a needle centre
  float aaw  = clamp(dist*0.004, 0.02, 0.34);
  float needle = smoothstep(0.5, 0.5 - 0.16 - aaw, barb);
  needle *= smoothstep(hw, hw*0.55, ax) + 0.25;          // fuller near the rachis
  float stem = smoothstep(0.030, 0.0, ax)*smoothstep(1.0, 0.86, t);
  float dens = 0.62 + 0.5*vnoise(vUv*vec2(5.0, 16.0) + vLeaf.w*17.0);
  float m = clamp(max(stem, needle)*dens, 0.0, 1.0);
  if (m < 0.32) discard;

  vec3 N = normalize(vNrm);
  if (!gl_FrontFacing) N = -N;
  N = normalize(mix(N, normalize(vSN), 0.42));   // blend card normal with crown wrap

  // evergreen palette: 北欧冰川雪谷深墨绿偏冷蓝针叶（统一全谷深沉冷杉基调，去黄嫩感）
  vec3 deep = vec3(0.011, 0.032, 0.034);
  vec3 mid  = vec3(0.024, 0.056, 0.050);
  vec3 lit  = vec3(0.046, 0.088, 0.062);
  vec3 alb = mix(deep, mid, vOcc);
  alb = mix(alb, lit, smoothstep(0.55, 1.0, t)*0.36);               // subtle tip variation
  alb = mix(alb, alb*vec3(1.2, 1.32, 0.78) + vec3(0.015, 0.025, 0.0),
            clamp(uGreen, 0.0, 1.0)*0.45);                           // spring flush
  alb *= 0.80 + 0.42*fract(vLeaf.x*7.0 + vLeaf.z);                   // per-frond variation
  alb *= 0.72 + 0.28*m;                                             // self-shadow within the spray

  // winter: 有机厚雪层 + 高海拔雾凇渐变（relAlt > 20m 山坡冷杉逐渐挂霜，呈现垂直山地气候层次）
  float winter = max(max(1.0 - smoothstep(0.0, 1.05, uSeasonT), smoothstep(3.05, 3.95, uSeasonT)), uWinter);
  float clump = texture2D(uProcNoise, vWp.xz * 0.045 + vec2(vLeaf.x * 0.37, vLeaf.z * 0.29)).r;
  float underBranchMask = gl_FrontFacing ? 1.0 : 0.32; // 仰视枝底露深邃墨绿针叶
  float altRime = smoothstep(20.0, 56.0, vWp.y - uWaterY) * 0.42 * winter;
  float snow = winter * underBranchMask * smoothstep(0.14, 0.56, N.y + (clump - 0.46) * 0.30) * (0.24 + 0.76 * vOcc);
  snow = clamp(snow * 1.12 + altRime * (0.45 + 0.55 * vOcc), 0.0, 0.94);
  alb = mix(alb, vec3(0.88, 0.92, 0.98), snow);

  // 拉开树冠深处暗部与外层受光层次
  float crownAO = 0.16 + 0.84*vOcc;

  float sv  = sunVis(vWp.xz)*cloudShadow(vWp.xz)*sampleCSM(vWp, N);
  float ndl = max(dot(N, uSunDir), 0.0);
  float diff = mix(ndl, ndl*0.5 + 0.5, 0.52);                        // soft wrap diffuse
  vec3 col = alb*uSunColor*diff*crownAO*sv;
  vec3 skyFill = mix(uGroundBounce, uSkyZenith*1.15, N.y*0.5 + 0.5);
  col += alb*skyFill*crownAO;
  // 雪夜冷蓝月光/星光树冠补光：消除松林死黑，让深墨绿偏蓝针叶与枝面积雪层次清晰通透
  float nightT = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);
  if (nightT > 0.001){
    vec3 moonDirT = normalize(vec3(-0.42, 0.64, 0.64));
    float moonN = max(dot(N, moonDirT), 0.0) * 0.7 + 0.3;
    col += alb * vec3(0.16, 0.24, 0.38) * moonN * nightT * (0.42 + 0.58 * crownAO);
    col += vec3(0.016, 0.036, 0.044) * (1.0 - snow * 0.7) * nightT * crownAO;
  }
  // 枝面积雪冰蓝次表面散射
  col += vec3(0.34, 0.52, 0.80) * uSkyZenith * snow * (1.0 - ndl * sv) * 0.24 * crownAO;

  // transmission: thin needles glow when backlit by a low sun
  float trans = safePow(max(dot(vd, uSunDir), 0.0), 2.4);
  col += alb*uSunColor*trans*sv*(0.55 + 0.9*vOcc)*1.35*(1.0 - snow*0.7);

  // waxy cuticle sheen — a cool fresnel rim that reads as needle gloss
  float fres = safePow(1.0 - clamp(dot(N, -vd), 0.0, 1.0), 4.0);
  col += uSkyZenith*fres*0.16*crownAO*sv;

  col = applyAtmo(col, vWp);
  col = sanitizeColor(col, 6.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── Falling autumn leaves ────────────────────────────────────────────────────
export const leafVert = (common) => /* glsl */`
${common}
attribute float aSeed;
varying float vA;
varying float vSeed;
void main(){
  vSeed = aSeed;
  float w = smoothstep(2.95, 3.2, uSeasonT)*(1.0 - smoothstep(3.5, 3.78, uSeasonT));
  float ph = fract(uTime*0.12 + aSeed*13.0);
  vec3 p = position;
  p.y -= ph*ph*3.5 + ph*1.2;
  p.x += cos(ph*14.0 + aSeed*50.0)*0.5 + uWindDir.x*ph*2.2;
  p.z += sin(ph*12.0 + aSeed*60.0)*0.5 + uWindDir.y*ph*2.2;
  vec3 toP = p - cameraPosition;
  float dist = length(toP);
  vA = w*(1.0 - ph)*smoothstep(0.0, 0.07, ph)*smoothstep(110.0, 30.0, dist);
  gl_PointSize = clamp(110.0/max(dist, 1.0), 1.0, 5.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
export const leafFrag = (common) => /* glsl */`
${common}
varying float vA;
varying float vSeed;
void main(){
  vec2 c = gl_PointCoord*2.0 - 1.0;
  float a = smoothstep(1.0, 0.4, length(c))*clamp(vA, 0.0, 1.0);
  if (a < 0.02) discard;
  vec3 tint = mix(vec3(0.80, 0.50, 0.10), vec3(0.60, 0.16, 0.05), hash12(vec2(vSeed, 1.0)));
  vec3 col = tint*(uSunColor*0.10 + uSkyZenith*0.8);
  gl_FragColor = vec4(col, a);
}
`;

// ── 松林 InstancedMesh 同步风动 CSM 深度阴影着色器（树干 + 针叶镂空投射长阴影）──
export const treeWoodDepthVert = (common) => /* glsl */`
${common}
${TREE_GROW}
attribute vec3 aOffset;
attribute vec4 aParam;
varying vec2 vHighPrecisionZW;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, dly = aParam.w;
  float g = treeGrow(dly);
  vec3 wp = computeTreeWorldPos(position, aOffset, scale, yaw, seed, g);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vHighPrecisionZW = gl_Position.zw;
}
`;
export const treeLeafDepthVert = (common) => /* glsl */`
${common}
${TREE_GROW}
attribute vec3 aOffset;
attribute vec4 aParam;
attribute vec4 aLeaf;
varying vec2 vUv;
varying vec4 vLeaf;
varying vec2 vHighPrecisionZW;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, dly = aParam.w;
  vUv = uv; vLeaf = aLeaf;
  float g = treeGrow(dly);
  vec3 wp = computeTreeWorldPos(position, aOffset, scale, yaw, seed, g);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vHighPrecisionZW = gl_Position.zw;
}
`;
export const treeDepthFrag = /* glsl */`
#include <packing>
varying vec2 vHighPrecisionZW;
void main(){
  float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
  gl_FragColor = packDepthToRGBA(fragCoordZ);
}
`;
export const treeLeafDepthFrag = /* glsl */`
#include <packing>
varying vec2 vUv;
varying vec4 vLeaf;
varying vec2 vHighPrecisionZW;
void main(){
  float t = vUv.y;
  float ax = abs(vUv.x - 0.5);
  float hw = 0.47 * pow(max(1.0 - t, 0.0), 0.62);
  if (ax > hw) discard;
  float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
  gl_FragColor = packDepthToRGBA(fragCoordZ);
}
`;

// ── 写实北欧压雪冷杉 / 云杉 实例化 PBR 着色器（v5：真 MikkTSpace TANGENT + 2048² 针叶锐度补偿 + 独立 3D 体积雪帽分离）──
export const envTreeVert = (common) => /* glsl */`
${common}
${TREE_GROW}
attribute vec3 aOffset;
attribute vec4 aParam;
attribute vec3 aV4Attr;
attribute vec4 tangent;
uniform float uIsFoliageCard;
uniform float uHasV4Meta;
varying vec3 vWp;
varying vec3 vN;
varying vec4 vWorldTan;
varying vec2 vUv;
varying float vSeed;
varying float vLocalY;
varying vec3 vV4Attr;
varying vec2 vYawCS;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, dly = aParam.w;
  float g = treeGrow(dly);
  vUv = uv;
  vSeed = seed;
  vLocalY = position.y;
  vV4Attr = aV4Attr;
  vec3 wp = computeTreeWorldPos(position, aOffset, scale, yaw, seed, g);
  // 3A 分级枝梢微颤：由顶点色 G 通道驱动（树干 0、枝梢 1），树干稳固而针叶梢端随山风轻颤
  if (uIsFoliageCard > 0.5 && uHasV4Meta > 0.5) {
    float flW = aV4Attr.y * scale * g * (0.32 + uWindStrength * 0.68);
    float ph = uTime * 2.95 + wp.x * 0.85 + wp.z * 0.72 + seed * 6.283;
    float fWave = sin(ph) * 0.048 + sin(ph * 1.73 + 1.4) * 0.022;
    wp.xz += uWindDir * (fWave * flW);
    wp.y  += cos(ph * 1.35) * (0.020 * flW);
  }
  vWp = wp;
  float c = cos(yaw), s = sin(yaw);
  vYawCS = vec2(c, s);
  vN = normalize(vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c));
  vec3 wTan = vec3(tangent.x * c + tangent.z * s, tangent.y, -tangent.x * s + tangent.z * c);
  vWorldTan = vec4(wTan, tangent.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

export const envTreeFrag = (common) => /* glsl */`
${common}
uniform sampler2D uMap;
uniform sampler2D uNormalMap;
uniform sampler2D uOrmMap;
uniform float uIsFoliageCard;
uniform float uCrownHeightScale;
uniform float uHasV4Meta;
uniform float uIsV5Tree;
varying vec3 vWp;
varying vec3 vN;
varying vec4 vWorldTan;
varying vec2 vUv;
varying float vSeed;
varying float vLocalY;
varying vec3 vV4Attr;
varying vec2 vYawCS;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  // Round 53 v5: 近中景 2048² 针叶轻度负 Mipmap 锐度补偿，根根针叶纤毫毕现且远景无闪烁
  float mipBias = (uIsV5Tree > 0.5 && uIsFoliageCard > 0.5) ? mix(-0.68, -0.14, smoothstep(8.0, 72.0, dist)) : 0.0;
  vec4 texSample = (mipBias < -0.01) ? texture2D(uMap, vUv, mipBias) : texture2D(uMap, vUv);
  // 远景距离自适应保叶阈值：避免 WebGL Mipmap 下采样吃掉细松针边缘导致远山树冠发虚
  float alphaCut = (uIsV5Tree > 0.5)
    ? mix(0.32, 0.16, smoothstep(16.0, 120.0, dist))
    : mix(0.28, 0.14, smoothstep(14.0, 110.0, dist));
  if (uIsFoliageCard > 0.5 && texSample.a < alphaCut) discard;

  vec3 vd = toP / max(dist, 0.001);
  float nightM = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);

  // sRGB -> Linear 解码
  vec3 alb = pow(max(texSample.rgb, vec3(0.0001)), vec3(2.2));
  vec3 orm = texture2D(uOrmMap, vUv).rgb;
  float rough = clamp(mix(0.38, 0.94, orm.g), 0.34, 0.98);

  vec3 baseN = safeNorm(vN);
  // 双面叶片背面法线温和翻转，保留枝底冷峻阴影的同时不塌成死黑
  if (uIsFoliageCard > 0.5 && !gl_FrontFacing) baseN = safeNorm(mix(baseN, -baseN, 0.28));

  // Round 53: 优先使用真实 glTF MikkTSpace TANGENT 正交基底，彻底消除切线旋转错位；无 Tangent 时平滑回退
  vec3 T, B;
  if (dot(vWorldTan.xyz, vWorldTan.xyz) > 0.04) {
    T = safeNorm(vWorldTan.xyz - baseN * dot(baseN, vWorldTan.xyz));
    float handed = (vWorldTan.w < 0.0) ? -1.0 : 1.0;
    B = cross(baseN, T) * handed;
  } else {
    vec3 refAxis = abs(baseN.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(vYawCS.x, 0.0, -vYawCS.y);
    T = safeNorm(cross(refAxis, baseN));
    B = cross(baseN, T);
  }
  vec3 nSample = ((mipBias < -0.01) ? texture2D(uNormalMap, vUv, mipBias * 0.7).rgb : texture2D(uNormalMap, vUv).rgb) * 2.0 - 1.0;
  float nStr = uIsFoliageCard > 0.5 ? (uIsV5Tree > 0.5 ? 0.82 : 0.52) : 0.72;
  vec3 N = safeNorm(baseN + (T * nSample.x + B * nSample.y) * nStr);

  float h1 = hash12(vec2(vSeed, 3.17));
  float h2 = hash12(vec2(vSeed, 11.41));

  float ao = 1.0;
  float snowMask = 0.0;
  // Round 44: 高海拔雾凇渐变（>20m 山坡冷杉枝梢自然结白霜，拉开河谷与高坡气候层次）
  float altRime = smoothstep(20.0, 56.0, vWp.y - uWaterY) * 0.44;
  if (uIsFoliageCard > 0.5) {
    if (uIsV5Tree > 0.5) {
      // ── Round 53 v5 写实冷杉分支：校准 2048² 高模针叶线性反照率至真实北欧冷杉区间 [0.06..0.18]，杜绝暗部发黑、令每根针叶碧绿立体 ──
      vec3 linLift = pow(max(texSample.rgb, vec3(0.004)), vec3(1.25));
      // 区分深褐木枝梗与碧绿针叶：木梗保留暖红褐质感，针叶校准为清冽饱满的北欧冷杉松绿
      float isGreenNeedle = smoothstep(0.0, 0.14, texSample.g - texSample.r * 0.85);
      vec3 barkCol = linLift * vec3(1.45, 1.15, 0.92);
      vec3 needleCol = linLift * vec3(1.18, 1.88, 1.32) + vec3(0.012, 0.036, 0.022);
      // 借助 2048² 真实针叶棱脊法线在漫反射上刻出根根松针微浮雕层次（即使在树荫背光面也能一眼分辨每根松针！）
      float microRidge = clamp(0.76 + 0.34 * nSample.y + 0.24 * abs(nSample.x), 0.55, 1.35);
      vec3 needleBase = mix(barkCol, needleCol * microRidge, isGreenNeedle);
      float tipMicroFrost = smoothstep(0.62, 0.92, orm.b) * 0.36;
      snowMask = clamp(tipMicroFrost + altRime * (0.28 + 0.50 * vV4Attr.z), 0.0, 0.54);
      vec3 firTint = mix(vec3(0.86, 1.04, 0.96), vec3(1.02, 0.98, 0.86), h1);
      vec3 needleAlb = needleBase * firTint * (0.86 + 0.28 * h2);
      vec3 rimeAlb = vec3(0.78, 0.86, 0.95);
      alb = mix(needleAlb, rimeAlb, snowMask);

      // 温和融合 Cycles AO 与雪帽压顶内腔 AO（保层次、绝不死黑）
      float combinedAO = clamp(orm.r * 0.62 + clamp(vV4Attr.x, 0.38, 1.0) * 0.38, 0.0, 1.0);
      float treeWellAO = mix(0.84, 1.0, smoothstep(0.0, 1.2, vLocalY));
      float rawAO = mix(0.60, 1.12, combinedAO) * treeWellAO;
      ao = mix(rawAO, mix(0.70, 1.14, combinedAO), nightM * 0.65);
      if (!gl_FrontFacing) ao *= mix(0.92, 0.98, nightM);
    } else if (uHasV4Meta > 0.5) {
      // ── v4 写实冷杉分支（向下兼容）──
      float upCatch = smoothstep(-0.18, 0.34, baseN.y);
      snowMask = clamp(orm.b * vV4Attr.z * mix(0.62, 1.08, upCatch) + altRime * (0.45 + 0.55 * vV4Attr.y), 0.0, 1.0);
      vec3 firTint = mix(vec3(0.80, 0.96, 0.94), vec3(0.98, 0.92, 0.82), h1);
      vec3 needleAlb = alb * firTint * (0.78 + 0.28 * h2);
      vec3 snowAlb = mix(alb, vec3(0.82, 0.88, 0.94), 0.42) * (0.94 + 0.10 * h2);
      alb = mix(needleAlb, snowAlb, snowMask);

      float texAO = mix(0.42, 1.05, orm.r);
      float cavAO = clamp(vV4Attr.x, 0.28, 1.0);
      float treeWellAO = mix(0.74, 1.0, smoothstep(0.0, 1.6, vLocalY));
      float rawAO = clamp(texAO * mix(cavAO, 1.0, snowMask * 0.45) * treeWellAO, 0.26, 1.05);
      ao = mix(rawAO, mix(0.54, 1.06, rawAO), nightM * 0.72);
      if (!gl_FrontFacing) ao *= mix(0.86, 0.96, nightM);
    } else {
      // 向下兼容现役灌木 / 冬草丛
      float lum = dot(alb, vec3(0.30, 0.55, 0.15));
      snowMask = clamp(smoothstep(0.30, 0.58, lum) + altRime * 0.55, 0.0, 1.0);
      vec3 needleTint = mix(vec3(0.54, 0.72, 0.68), vec3(0.68, 0.76, 0.64), h1);
      alb = mix(alb * needleTint * (0.70 + 0.22 * h2), mix(alb, vec3(0.86, 0.92, 0.98), 0.35), snowMask);
      float hScale = max(uCrownHeightScale, 0.05);
      ao = mix(0.54, 1.04, orm.r) * mix(0.60, 1.04, clamp(vLocalY * hScale + 0.28, 0.0, 1.0));
      ao = mix(ao, mix(0.48, 1.02, ao), nightM * 0.5);
    }
  } else {
    // ── 3A 扫描纵裂冷杉树干 + 真实 3D 木质主枝骨架 + 树井接地深影与根部积雪 ──
    alb *= (0.78 + 0.24 * h2);
    float baseSnow = (1.0 - smoothstep(0.02, 0.42, vLocalY)) * 0.68;
    alb = mix(alb, vec3(0.66, 0.74, 0.86), baseSnow);
    float trunkCav = uHasV4Meta > 0.5 ? clamp(vV4Attr.x, 0.35, 1.0) : 1.0;
    float rootWellAO = mix(0.48, 1.0, smoothstep(0.0, 1.45, vLocalY));
    ao = mix(0.46, 1.02, orm.r) * trunkCav * rootWellAO;
    snowMask = baseSnow * 0.78;
  }

  vec3 col = litSurface(alb, N, vWp, vd, mix(0.04, 0.10, snowMask), rough, ao);

  // 冷杉细针逆光翠绿次表面散射 SSS + 树下雪地漫反射托光 + 蜡质针叶清冷月光边缘光
  if (uIsFoliageCard > 0.5) {
    float backLit = safePow(clamp(dot(vd, uSunDir), 0.0, 1.0), 2.5);
    float edgeW = uHasV4Meta > 0.5 ? (0.50 + 0.50 * vV4Attr.y) : 0.8;
    col += vec3(0.12, 0.32, 0.15) * backLit * (1.0 - snowMask) * edgeW * (uSunColor * 0.82 + uSkyZenith * 0.36);
    if (uHasV4Meta > 0.5 || uIsV5Tree > 0.5) {
      float underMask = (!gl_FrontFacing ? 1.0 : 0.42) * (1.0 - snowMask);
      // 强雪地向树冠底部反弹光 + 蜡质针叶切线微法线天光浮雕（正午/雪夜近看树下针叶碧绿立体、绝不死黑）
      float needleRelief = clamp(0.55 + 0.45 * N.y + 0.30 * dot(N, normalize(vec3(0.45, 0.72, 0.52))), 0.25, 1.35);
      col += alb * (uGroundBounce * 1.65 + uSkyZenith * 0.72) * underMask * needleRelief * (1.0 - nightM * 0.45) * 0.85;
      if (uIsV5Tree > 0.5) {
        // 日间/晨暮额外天光透射补绿，衬出 2048² 针叶根根细节
        col += alb * (uSkyZenith * 0.58 + uSunColor * 0.045) * needleRelief * (1.0 - nightM) * (1.0 - snowMask * 0.7) * ao;
      }
      // 雪夜清透冷月松针边缘光（结合真实针叶法线，让夜晚近看树叶依然一根根清晰立体）
      float rimLeaf = safePow(1.0 - max(dot(N, -vd), 0.0), 2.1);
      col += alb * (vec3(0.22, 0.36, 0.38) + vec3(0.16, 0.30, 0.34) * rimLeaf) * needleRelief * nightM * mix(0.72, 1.22, ao);
    }
  }

  // 枝梢微霜冷蓝天光 SSS 与近景雪晶星闪
  float rim = safePow(1.0 - max(dot(N, -vd), 0.0), 2.4);
  col += vec3(0.22, 0.46, 0.90) * (0.038 + 0.095 * rim) * snowMask * (uSkyZenith * 1.05 + vec3(0.05));
  if (snowMask > 0.25 && dist < 44.0) {
    float nightS = clamp((0.02 - uSunDir.y) * 9.0, 0.0, 1.0);
    vec3 lDir = mix(uSunDir, normalize(vec3(-0.42, 0.62, 0.66)), nightS);
    vec3 hv = safeNorm(lDir - vd);
    float sp = smoothstep(0.985, 0.998, hash12(floor(vWp.xz * 44.0 + vWp.y * 30.0 + hv.xz * 16.0)));
    col += mix(uSunColor * 0.65, vec3(0.64, 0.90, 1.0) * 1.55, nightS) * sp * snowMask * smoothstep(44.0, 3.0, dist);
  }

  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(sanitizeColor(col, 14.0), 1.0);
}
`;

// ── Round 53 Batch 2: 树木独立不透明 3D 体积枕雪网格着色器（复用地面同源扫描雪法线 + 同步枝梢风摆 + 薄雪边缘冷蓝 SSS + 冰晶星闪）──
export const envTreeSnowVert = (common) => /* glsl */`
${common}
${TREE_GROW}
attribute vec3 aOffset;
attribute vec4 aParam;
attribute vec3 aV4Attr;
varying vec3 vWp;
varying vec3 vN;
varying vec3 vV4Attr;
varying float vSeed;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, dly = aParam.w;
  float g = treeGrow(dly);
  vV4Attr = aV4Attr;
  vSeed = seed;
  vec3 wp = computeTreeWorldPos(position, aOffset, scale, yaw, seed, g);
  // 与对应松枝 100% 同频的枝梢微颤，保证 3D 厚雪瓣与针叶永不分离穿帮
  float flW = aV4Attr.y * scale * g * (0.32 + uWindStrength * 0.68);
  float ph = uTime * 2.95 + wp.x * 0.85 + wp.z * 0.72 + seed * 6.283;
  float fWave = sin(ph) * 0.048 + sin(ph * 1.73 + 1.4) * 0.022;
  wp.xz += uWindDir * (fWave * flW);
  wp.y  += cos(ph * 1.35) * (0.020 * flW);
  vWp = wp;
  float c = cos(yaw), s = sin(yaw);
  vN = normalize(vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

export const envTreeSnowFrag = (common) => /* glsl */`
${common}
varying vec3 vWp;
varying vec3 vN;
varying vec3 vV4Attr;
varying float vSeed;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  float nightM = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);

  vec3 baseN = safeNorm(vN);
  // 世界空间双频粉雪微法线（Round 54: 超过 78m 远山雪帽跳过 3 次高频雪法线采样，大幅降低远景森林带宽）
  vec2 snowUvXZ = vWp.xz * 1.05 + vec2(vSeed * 0.13, -vSeed * 0.09);
  float microFade = smoothstep(80.0, 2.0, dist);
  vec3 N = baseN;
  if (microFade > 0.01 || uR54 < 0.5) {
    vec2 snowUvSide = vec2(vWp.x + vWp.z, vWp.y) * 1.15;
    float topW = smoothstep(0.32, 0.78, abs(baseN.y));
    vec3 snTop  = texture2D(uPbrSnowNormal, snowUvXZ).rgb * 2.0 - 1.0;
    vec3 snSide = texture2D(uPbrSnowNormal, snowUvSide).rgb * 2.0 - 1.0;
    vec3 snFine = texture2D(uPbrSnowNormal, vWp.xz * 3.40 + vWp.y * 1.45).rgb * 2.0 - 1.0;
    vec3 sn = mix(snSide, snTop, topW) * 0.68 + snFine * 0.62;
    N = safeNorm(baseN + vec3(sn.x, sn.z * 0.42, sn.y) * (0.64 * microFade));
  }

  vec3 ormS = texture2D(uPbrSnowOrm, snowUvXZ).rgb;
  float powderN = texture2D(uProcNoise, vWp.xz * 2.15 + vec2(vWp.y * 1.35)).r;
  float powderFine = texture2D(uProcNoise, vWp.xz * 6.80 - vec2(vWp.y * 4.20)).g;
  float powderTex = powderN * 0.62 + powderFine * 0.38;
  float rough = clamp(mix(0.68, 0.94, ormS.g * 0.68 + powderTex * 0.32), 0.60, 0.95);
  // 枕雪底唇自带柔冷阴影 + 粉雪细微明暗颗粒（防正午高光冲白失去曲面立体感）
  float pillowAO = clamp(vV4Attr.x, 0.40, 1.0) * mix(0.78, 1.06, ormS.r * 0.52 + powderTex * 0.48);
  float ao = mix(pillowAO, mix(0.62, 1.06, pillowAO), nightM * 0.56);

  // 与冰川雪地一致的清净冷白雪反照率（底唇微偏冰青蓝、顶面克制防冲白）
  vec3 snowAlb = mix(vec3(0.58, 0.70, 0.86), vec3(0.82, 0.87, 0.93), smoothstep(0.35, 0.94, pillowAO));
  vec3 col = litSurface(snowAlb, N, vWp, vd, 0.09, rough, ao);

  // 蓬松枕雪边缘冷蓝次表面散射 SSS + 逆光薄雪边缘暖透射
  float rim = safePow(1.0 - max(dot(N, -vd), 0.0), 2.2);
  float edgeSSS = clamp(vV4Attr.z, 0.3, 1.0);
  col += vec3(0.22, 0.48, 0.92) * (0.045 + 0.125 * rim) * edgeSSS * (uSkyZenith * 1.18 + vec3(0.045));
  float backSun = safePow(clamp(dot(vd, uSunDir), 0.0, 1.0), 3.0) * (1.0 - nightM);
  col += vec3(1.0, 0.82, 0.62) * uSunColor * backSun * rim * edgeSSS * 0.10;

  // 雪夜月光塑形高光（让 3D 立体雪枕在夜晚也鼓鼓囊囊层次清晰！）
  if (nightM > 0.01) {
    vec3 mDir = normalize(vec3(0.62, 0.55, -0.56));
    float mDiff = max(dot(N, mDir), 0.0) * 0.65 + 0.35;
    col += snowAlb * vec3(0.085, 0.145, 0.245) * mDiff * nightM * ao;
  }

  // 近景 38m 内稀疏雪晶星点微闪
  if (dist < 38.0) {
    vec3 lDir = mix(uSunDir, normalize(vec3(0.62, 0.55, -0.56)), nightM);
    vec3 hv = safeNorm(lDir - vd);
    float sp = smoothstep(0.986, 0.998, hash12(floor(vWp.xz * 48.0 + vWp.y * 36.0 + hv.xz * 18.0)));
    col += mix(uSunColor * 0.72, vec3(0.68, 0.92, 1.0) * 1.65, nightM) * sp * smoothstep(38.0, 2.5, dist) * pillowAO;
  }

  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(sanitizeColor(col, 14.0), 1.0);
}
`;

export const envBoulderVert = (common) => /* glsl */`
${common}
attribute vec3 aOffset;
attribute vec4 aParam;
varying vec3 vWp;
varying vec3 vN;
varying vec2 vUv;
varying float vSeed;
varying float vLocalY;
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, flatY = aParam.w;
  vUv = uv;
  vSeed = seed;
  vLocalY = position.y;
  float c = cos(yaw), s = sin(yaw);
  vec3 p = position * vec3(scale, scale * max(0.55, flatY), scale);
  vec3 rp = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  vWp = aOffset + rp;
  vec3 rn = vec3(normal.x * c - normal.z * s, normal.y / max(0.55, flatY), normal.x * s + normal.z * c);
  vN = normalize(rn);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;

export const envBoulderFrag = (common) => /* glsl */`
${common}
uniform sampler2D uMap;
uniform sampler2D uNormalMap;
uniform sampler2D uOrmMap;
varying vec3 vWp;
varying vec3 vN;
varying vec2 vUv;
varying float vSeed;
varying float vLocalY;
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);

  vec3 texAlb = texture2D(uMap, vUv).rgb;
  vec3 alb = pow(max(texAlb, vec3(0.0001)), vec3(2.2));
  vec3 orm = texture2D(uOrmMap, vUv).rgb;
  float ao = mix(0.60, 1.05, orm.r);
  float rough = clamp(mix(0.68, 0.94, orm.g), 0.35, 0.98);

  vec3 nSample = texture2D(uNormalMap, vUv).rgb * 2.0 - 1.0;
  vec3 N = safeNorm(vN + vec3(nSample.x * 0.36, nSample.z * 0.14 - 0.14, nSample.y * 0.36));

  float h1 = hash12(vec2(vSeed, 7.13));
  float snowMask = smoothstep(0.35, 0.68, dot(alb, vec3(0.33, 0.34, 0.33))) * smoothstep(0.10, 0.62, N.y);

  // 巨石与浮木近景 10x 高频扫描岩理 & 粉雪细节叠加
  float bDetFade = 1.0 - smoothstep(10.0, 38.0, dist);
  if (bDetFade > 0.01) {
    vec2 rDetUv = vec2(vWp.x * 1.3 + vWp.y * 0.6, vWp.z * 1.3 - vWp.y * 0.5);
    vec3 rDetN = texture2D(uPbrRockNormal, rDetUv).rgb * 2.0 - 1.0;
    vec3 sDetN = texture2D(uPbrSnowNormal, vWp.xz * 1.5).rgb * 2.0 - 1.0;
    float rDetC = texture2D(uProcNoise, rDetUv * 2.4).a;
    vec3 detN = mix(vec3(rDetN.x, rDetN.z * 0.3, rDetN.y), vec3(sDetN.x, 0.0, sDetN.y), snowMask);
    N = safeNorm(N + detN * 0.44 * bDetFade);
    alb *= mix(1.0, 0.72 + 0.52 * rDetC, (1.0 - snowMask) * bDetFade);
  }
  // 靠近河水湿润发亮、底部厚雪接触柔化
  float wetShore = 1.0 - smoothstep(0.05, 0.65, vWp.y - uWaterY);
  alb *= mix(0.76 + 0.22 * h1, 0.94, snowMask);
  alb *= 1.0 - 0.32 * wetShore * (1.0 - snowMask);
  rough = mix(rough, 0.24, wetShore * (1.0 - snowMask));

  // 石底雪地接触裙边混合：石脚无缝融入积雪
  float baseSnowBlend = (1.0 - smoothstep(0.02, 0.28, vLocalY)) * smoothstep(0.18, 0.55, vWp.y - uWaterY) * 0.72;
  alb = mix(alb, vec3(0.64, 0.72, 0.84), baseSnowBlend);
  ao *= mix(0.68, 1.0, smoothstep(0.0, 0.32, vLocalY));

  vec3 col = litSurface(alb, N, vWp, vd, mix(0.04, 0.36, wetShore * (1.0 - snowMask)), rough, ao);
  col += vec3(0.24, 0.52, 0.92) * 0.055 * max(snowMask, baseSnowBlend) * (uSkyZenith * 1.15 + vec3(0.05));
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(sanitizeColor(col, 14.0), 1.0);
}
`;

// ── Post: ACES tonemap, adaptive exposure, vignette, grain ──────────────────
export const postVert = /* glsl */`
varying vec2 vUv;
void main(){
  vUv = position.xy*0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;
export const postFrag = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform float uExposure;
uniform float uT;
float phash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 aces(vec3 x){
  return clamp(x*(2.51*x + 0.03)/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0);
}
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  c *= uExposure;
  c = aces(c);
  c = pow(c, vec3(1.02, 1.0, 0.985));
  float r = length(vUv - 0.5);
  c *= 1.0 - 0.30*r*r;
  c += (phash(vUv*vec2(1913.0, 1021.0) + fract(uT)*7.0) - 0.5)*0.007;
  c = pow(max(c, vec3(0.0)), vec3(1.0/2.2));
  gl_FragColor = vec4(c, 1.0);
}
`;
