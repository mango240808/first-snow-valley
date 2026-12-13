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
// 单级 CSM 9-tap PCF 软阴影采样（结合法线偏移防 Shadow Acne 且严控 Peter Panning）
float sampleCsmOne(sampler2D smap, mat4 smat, vec3 wp, vec3 N, float normalBias, float depthBias){
  vec4 sc = smat * vec4(wp + N * normalBias, 1.0);
  sc.xyz /= max(sc.w, 1e-5);
  if (sc.x <= 0.002 || sc.x >= 0.998 || sc.y <= 0.002 || sc.y >= 0.998 || sc.z <= 0.0 || sc.z >= 0.9995) {
    return 1.0;
  }
  float curD = sc.z - depthBias;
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
    float c0 = sampleCsmOne(uCsmMap0, uCsmMat0, wp, N, 0.045, 0.00035);
    float fade0 = smoothstep(s0 * 0.84, s0, viewZ);
    if (fade0 > 0.001) {
      float c1 = sampleCsmOne(uCsmMap1, uCsmMat1, wp, N, 0.11, 0.00065);
      sh = mix(c0, c1, fade0);
    } else {
      sh = c0;
    }
  } else if (viewZ < s1) {
    float c1 = sampleCsmOne(uCsmMap1, uCsmMat1, wp, N, 0.11, 0.00065);
    float fade1 = smoothstep(s1 * 0.84, s1, viewZ);
    if (fade1 > 0.001) {
      float c2 = sampleCsmOne(uCsmMap2, uCsmMat2, wp, N, 0.26, 0.0011);
      sh = mix(c1, c2, fade1);
    } else {
      sh = c1;
    }
  } else {
    float c2 = sampleCsmOne(uCsmMap2, uCsmMat2, wp, N, 0.26, 0.0011);
    float fadeEnd = smoothstep(s2 * 0.84, s2, viewZ);
    sh = mix(c2, 1.0, fadeEnd);
  }
  return sh;
}
float regionMask(vec2 uv){
  vec2 e = abs(uv - 0.5);
  return 1.0 - smoothstep(0.44, 0.5, max(e.x, e.y));
}
float groundH(vec2 xz){
  vec2 uvf = mapUV(uRegFine, xz);   float mf = regionMask(uvf);
  vec2 uvc = mapUV(uRegCoarse, xz); float mc = regionMask(uvc);
  float hc = texture2D(uMapCoarse, clamp(uvc, 0.0, 1.0)).r;
  float hf = texture2D(uMapFine,   clamp(uvf, 0.0, 1.0)).r;
  return mix(mix(0.0, hc, mc), hf, mf);
}
float visFrom(vec4 t){
  return t.g*uVisW.x + t.b*uVisW.y + max(1.0 - uVisW.x - uVisW.y, 0.0);
}
float sunVis(vec2 xz){
  vec2 uvf = mapUV(uRegFine, xz);   float mf = regionMask(uvf);
  vec2 uvc = mapUV(uRegCoarse, xz); float mc = regionMask(uvc);
  float vc = visFrom(texture2D(uMapCoarse, clamp(uvc, 0.0, 1.0)));
  float vf = visFrom(texture2D(uMapFine,   clamp(uvf, 0.0, 1.0)));
  return mix(mix(1.0, vc, mc), vf*vc, mf);
}
float cloudShadow(vec2 xz){
  float n = fbm(xz*0.00062 + uTime*vec2(0.0046, 0.0013));
  return 0.45 + 0.55*smoothstep(0.30, 0.66, n);
}
float gust(vec2 xz){
  return fbm3(xz*0.05 - uWindDir*uTime*0.85);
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
  float cl = fbm(uv*6.0 + 3.0);
  float lanes = smoothstep(0.25, 0.55, fbm(uv*11.0 + 31.0));
  col += vec3(0.50, 0.60, 0.85) * band * (0.04 + 0.18*safePow(cl, 1.6)) * (0.35 + 0.65*lanes);
  return col;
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
    col += starField(d) * nightF * smoothstep(0.0, 0.12, y) * 0.85;
    // 北欧极光山口天穹背光辉光（仅作用于远方地平线天穹，绝不染绿前景雪山材质，彻底告别纯黑死幕）
    float passGlow = exp(-max(y, 0.0) * 5.2) * (0.45 + 0.55 * smoothstep(-0.35, 0.75, -d.z));
    vec3 skyNightGlow = mix(vec3(0.022, 0.044, 0.095), vec3(0.036, 0.088, 0.145), uAurora * 0.72);
    col += skyNightGlow * passGlow * nightF * 1.15;
  }
  col = mix(col, uHorizonCold*0.65, smoothstep(0.0, -0.10, y));
  if (y > 0.012){
    vec2 cp = d.xz / (y + 0.09);
    float cir = fbm(cp*1.5 + vec2(uTime*0.0025, 0.0));
    cir = safePow(smoothstep(0.46, 0.86, cir), 1.5) * smoothstep(0.012, 0.10, y) * exp(-y*2.4);
    col = mix(col, mix(uHorizonCold*1.15, uHorizonWarm*1.35, warmside), cir*0.5);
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

  col = mix(col, hazeCol, clamp(f, 0.0, 0.68));
  col = mix(col, mistCol, clamp(mist, 0.0, 1.0) * mix(0.42, 0.58, duskF));
  return col;
}
vec3 litSurface(vec3 albedo, vec3 N, vec3 wp, vec3 vd, float specAmt, float rough, float ao){
  float csmVis = sampleCSM(wp, N);
  float sv = sunVis(wp.xz) * cloudShadow(wp.xz) * csmVis;
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 col = albedo * uSunColor * ndl * sv;
  // 电影级冷暖光过渡：背光面沉入清澈冷天光，迎向低阳侧叠加柔和暖地平反光
  vec3 skyFill = mix(uGroundBounce, uSkyZenith * 1.12, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  float warmFacing = max(dot(N, normalize(vec3(uSunDir.x, 0.22, uSunDir.z))), 0.0);
  float shadowMask = 1.0 - ndl * sv;
  vec3 amb = skyFill * (1.0 + shadowMask * 0.16);
  amb += uHorizonWarm * 0.14 * warmFacing;
  // 纯粹冷蓝夜空月光/星光漫反射（接入 CSM 月光柔和实时阴影，0 绿色染色）
  float nightM = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);
  if (nightM > 0.001){
    vec3 moonDir = normalize(vec3(-0.42, 0.62, 0.66));
    float moonNdl = max(dot(N, moonDir), 0.0);
    float moonShadow = mix(0.32, 1.0, csmVis);
    amb += vec3(0.068, 0.105, 0.185) * nightM * clamp(N.y * 0.55 + 0.45, 0.0, 1.0);
    col += albedo * vec3(0.16, 0.25, 0.40) * moonNdl * moonShadow * nightM * ao;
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
  vWp = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
void main(){
  vec3 p = position;
  vec3 wN = normalize(mat3(modelMatrix) * normal);
  vec3 wp0 = (modelMatrix * vec4(p, 1.0)).xyz;
  // 严格保持 CPU-GPU 地形顶点高度一致性 (< 1 mm)：仅叠加近景实时脚印凹陷，不做全局大尺度顶点偏移
  if (uWinter > 0.5){
    vec2 tuv = clamp(mapUV(uTrackReg, wp0.xz), 0.001, 0.999);
    vec2 trk = texture2D(uTracks, tuv).rg;
    p.y -= trk.r * 0.135 - trk.g * 0.040;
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

float microH(vec2 p){
  float peb = 1.0 - vor(p*17.0);
  float fine = vnoise(p*45.0);
  float crack = smoothstep(0.0, 0.12, vorEdge(p*2.6));
  return peb*0.55 + fine*0.25 + crack*0.20;
}

// 宏观风吹雪浪高度场（波长 4~10m，在片元法线层塑造饱满厚雪起伏，保持 CPU-GPU 顶点 0 偏差）
float snowDriftH(vec2 p, vec2 wDir){
  vec2 perp = vec2(-wDir.y, wDir.x);
  float warp = fbm3(p * 0.075 + 2.3) * 4.4;
  float ridge = sin(dot(p, wDir) * 0.68 + warp) * 0.50;
  float crossW = sin(dot(p, perp) * 0.92 + fbm3(p * 0.12 - 1.7) * 3.2) * 0.22;
  float pillow = (fbm3(p * 0.17 + 7.4) - 0.5) * 0.65;
  return ridge + crossW + pillow;
}

// 近景绵密雪粒绒感高度场（波长 0.3~0.8m，柔滑细腻不显粗砂纸）
float snowGrainH(vec2 p){
  float g1 = vnoise(p * 2.8) * 0.48;
  float g2 = vnoise(p * 6.8 + vec2(4.1, 2.7)) * 0.34;
  float g3 = vnoise(p * 15.2 + vec2(9.3, 6.4)) * 0.18;
  return g1 + g2 + g3;
}

// 高效刀刻山脊 Ridged 噪声与陡崖三平面花岗岩层理/微裂隙高度场（消除垂直崖壁 UV 拉伸）
float ridgedFast(vec2 p){
  float n1 = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
  float n2 = 1.0 - abs(vnoise(p * 2.13 + vec2(7.4, 3.9)) * 2.0 - 1.0);
  return n1 * n1 * 0.64 + n2 * n2 * 0.36;
}
float graniteStrata2D(vec2 uv){
  // 自然褶皱层理 + 高频花岗岩断口（带轻微倾角避免机械水平扫描线）
  float warp = fbm3(uv * 0.032 + vec2(2.4, -1.9)) * 7.5;
  float strata = 0.5 + 0.5 * sin(uv.y * 0.24 + uv.x * 0.045 + warp);
  float ridge = ridgedFast(uv * 0.065 + vec2(1.7, -2.3));
  float crack = smoothstep(0.0, 0.22, vorEdge(uv * 0.13 + vec2(warp * 0.08)));
  return clamp(strata * 0.34 + ridge * 0.46 + crack * 0.20, 0.0, 1.0);
}
float triplanarRockH(vec3 wp, vec3 aw){
  float hx = graniteStrata2D(vec2(wp.z, wp.y));
  float hy = graniteStrata2D(wp.xz);
  float hz = graniteStrata2D(vec2(wp.x, wp.y));
  return hx * aw.x + hy * aw.y + hz * aw.z;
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

  // 1) 精确半像素对齐采样 1024² Linear 烘焙宏观法线（float32 Scharr）与物理侵蚀 RGBA Splatmap
  vec2 tUV = terrainTexUV(vWp.xz);
  vec3 macroN = safeNorm(texture2D(uNormalMacro, tUV).rgb * 2.0 - 1.0);
  vec4 splat = texture2D(uSplatMap, tUV);
  float splatSnow = splat.r;
  float splatRock = splat.g;
  float splatWet  = splat.b;

  // 域边缘安全过渡：域内主导 Scharr 宏观地质法线（清晰展现树枝状水力冲沟与热力倒石堆）
  vec2 domUV = (vWp.xz - uTerrainOrigin) / max(uTerrainSize, vec2(1.0)) + 0.5;
  float inDom = 1.0 - smoothstep(0.47, 0.50, max(abs(domUV.x - 0.5), abs(domUV.y - 0.5)));
  vec3 baseN = safeNorm(mix(normalize(vN), macroN, inDom));
  vec3 N = baseN;

  vec2 uvw = vWp.xz;
  float nearW = 1.0 - smoothstep(4.0, 26.0, dist);
  float snowNearW = 1.0 - smoothstep(12.0, 56.0, dist);
  float rockDetailFade = smoothstep(980.0, 26.0, dist);

  // 近景微视差偏移（平坦向上的雪面/河岸）
  if (nearW > 0.01 && baseN.y > 0.65 && vd.y < -0.02){
    vec2 stp = vd.xz / max(0.30, -vd.y) * 0.042 * nearW;
    float hh = (uWinter > 0.5) ? snowGrainH(uvw) : microH(uvw);
    uvw += stp * (1.0 - hh);
    hh = (uWinter > 0.5) ? snowGrainH(uvw) : microH(uvw);
    uvw += stp * (1.0 - hh) * 0.5;
  }

  float slope = clamp(1.0 - baseN.y, 0.0, 1.0);
  float relH = vWp.y - uWaterY;

  // 2) 陡崖三平面投影（Triplanar Mapping + 扫描 PBR rock/albedo, normal_gl, orm）：彻底消除垂直崖壁拉伸与绘画感
  vec3 aw = vec3(safePow(abs(baseN.x), 4.0), safePow(abs(baseN.y), 4.0), safePow(abs(baseN.z), 4.0));
  aw /= max(aw.x + aw.y + aw.z, 1e-4);
  float steepW = smoothstep(0.74, 0.54, baseN.y);

  float rockScale = 0.085;
  vec3 rAlbX = texture2D(uPbrRockAlbedo, vWp.zy * rockScale).rgb;
  vec3 rAlbY = texture2D(uPbrRockAlbedo, vWp.xz * rockScale).rgb;
  vec3 rAlbZ = texture2D(uPbrRockAlbedo, vWp.xy * rockScale).rgb;
  vec3 pbrRockAlb = rAlbX * aw.x + rAlbY * aw.y + rAlbZ * aw.z;

  vec3 rOrmX = texture2D(uPbrRockOrm, vWp.zy * rockScale).rgb;
  vec3 rOrmY = texture2D(uPbrRockOrm, vWp.xz * rockScale).rgb;
  vec3 rOrmZ = texture2D(uPbrRockOrm, vWp.xy * rockScale).rgb;
  vec3 pbrRockOrm = rOrmX * aw.x + rOrmY * aw.y + rOrmZ * aw.z;

  vec3 rNorX = texture2D(uPbrRockNormal, vWp.zy * rockScale).rgb * 2.0 - 1.0;
  vec3 rNorY = texture2D(uPbrRockNormal, vWp.xz * rockScale).rgb * 2.0 - 1.0;
  vec3 rNorZ = texture2D(uPbrRockNormal, vWp.xy * rockScale).rgb * 2.0 - 1.0;
  vec3 pbrRockNDelta = vec3(0.0, rNorX.y, rNorX.x) * aw.x + vec3(rNorY.x, 0.0, -rNorY.y) * aw.y + vec3(rNorZ.x, rNorZ.y, 0.0) * aw.z;

  float rockH0 = mix(triplanarRockH(vWp, aw), clamp(dot(pbrRockAlb, vec3(0.35, 0.40, 0.25)) * 2.6, 0.0, 1.0), 0.45);
  float rdetX = fbm3(vWp.zy * 0.088 + vec2(1.3, -0.7));
  float rdetY = fbm3(vWp.xz * 0.088);
  float rdetZ = fbm3(vWp.xy * 0.088 + vec2(-1.1, 2.2));
  float rdet = mix(rdetY, rdetX * aw.x + rdetY * aw.y + rdetZ * aw.z, steepW);
  float rCrack = mix(
    vorEdge(vWp.xz * 0.14),
    vorEdge(vWp.zy * 0.14) * aw.x + vorEdge(vWp.xz * 0.14) * aw.y + vorEdge(vWp.xy * 0.14) * aw.z,
    steepW
  );
  float rockWarp = fbm3(vec2((vWp.x - vWp.z) * 0.012 + vWp.y * 0.016, (vWp.x + vWp.z) * 0.010 - vWp.y * 0.011));

  vec3 procRockCol = mix(vec3(0.036, 0.046, 0.068), vec3(0.175, 0.198, 0.238), clamp(rdet * 0.50 + rockH0 * 0.54, 0.0, 1.0));
  vec3 rockCol = mix(procRockCol, pbrRockAlb * vec3(0.88, 0.94, 1.06), 0.68);
  rockCol *= 0.72 + 0.42 * rockWarp;
  rockCol *= 0.74 + 0.32 * smoothstep(0.0, 0.18, rCrack);

  float peb = 1.0 - vor(uvw * 17.0);
  float cracks = 1.0 - smoothstep(0.0, 0.10, vorEdge(uvw * 2.6));
  vec3 siltCol = mix(vec3(0.14, 0.15, 0.18), vec3(0.25, 0.26, 0.29), vnoise(uvw * 6.5));
  siltCol = mix(siltCol, vec3(0.20, 0.22, 0.26), smoothstep(0.42, 0.82, peb) * 0.48);

  // 3) 扫描雪面 PBR 双尺度平铺（近景 0.22 细腻雪纹 + 中景 0.055 破除重复）+ Height-Lerp 岩雪嵌缝
  vec2 wDirN = safeNorm(vec3(uWindDir.x, 0.0, uWindDir.y)).xz;
  float drift0 = snowDriftH(uvw, wDirN);
  float grain0 = snowGrainH(uvw);

  vec3 pbrSnowAlbNear = texture2D(uPbrSnowAlbedo, uvw * 0.22).rgb;
  vec3 pbrSnowAlbMid  = texture2D(uPbrSnowAlbedo, uvw * 0.055 + vec2(0.37, 0.19)).rgb;
  vec3 pbrSnowAlb = mix(pbrSnowAlbMid, pbrSnowAlbNear, snowNearW * 0.72);
  vec3 pbrSnowOrmNear = texture2D(uPbrSnowOrm, uvw * 0.22).rgb;
  vec3 pbrSnowOrmMid  = texture2D(uPbrSnowOrm, uvw * 0.055 + vec2(0.37, 0.19)).rgb;
  vec3 pbrSnowOrm = mix(pbrSnowOrmMid, pbrSnowOrmNear, snowNearW * 0.72);
  vec3 pbrSnowNorNear = texture2D(uPbrSnowNormal, uvw * 0.22).rgb * 2.0 - 1.0;
  vec3 pbrSnowNorMid  = texture2D(uPbrSnowNormal, uvw * 0.055 + vec2(0.37, 0.19)).rgb * 2.0 - 1.0;

  float snowWeight = splatSnow;
  float shoreKeep = smoothstep(0.08, 0.36, relH + (vnoise(uvw * 0.9) - 0.5) * 0.14);
  float valleyFlat = shoreKeep * (1.0 - smoothstep(18.0, 62.0, relH)) * smoothstep(0.26, 0.12, slope);
  snowWeight = clamp(max(snowWeight, valleyFlat * 0.94) - splatRock * 0.34 * (1.0 - valleyFlat), 0.0, 1.0);
  if (uWinter <= 0.5) {
    float summerLine = 260.0 + uSnowUp * 0.45 + 90.0 * (rockWarp - 0.5);
    snowWeight *= smoothstep(summerLine, summerLine + 80.0, relH);
  }
  float snowMicroH = clamp(0.48 + drift0 * 0.24 + (1.0 - rockH0) * 0.28, 0.0, 1.0);
  float contrast = mix(0.15, 0.072, steepW);
  float snowM = heightLerpMask(rockH0, snowMicroH, snowWeight, contrast);
  snowM = mix(snowM, 1.0, valleyFlat * 0.94);
  snowM *= shoreKeep;

  float wetEdge = uWinter > 0.5 ? (0.14 + 0.16 * vnoise(uvw * 1.1)) : (0.28 + 0.28 * vnoise(uvw * 1.2));
  float wetM = clamp(max(splatWet * 0.88, 1.0 - smoothstep(0.02, wetEdge + 0.14, relH)), 0.0, 1.0);
  float rockM = clamp(max(splatRock, steepW) * (1.0 - snowM * 0.84), 0.0, 1.0);

  vec3 alb = mix(rockCol, siltCol, wetM * (1.0 - steepW * 0.8));
  alb *= 1.0 - 0.28 * wetM * (1.0 - snowM * 0.72);

  // AgX 友好雪地线性反照率：融合扫描雪面 PBR Albedo 与风吹雪浪冷暖过渡
  vec3 snowTone = mix(vec3(0.50, 0.58, 0.72), vec3(0.72, 0.77, 0.85), clamp(drift0 * 0.55 + 0.50, 0.0, 1.0));
  vec3 snowCol = snowTone * mix(vec3(1.0), pbrSnowAlb * 1.12, 0.65);
  snowCol *= 0.985 + 0.03 * grain0 * snowNearW;
  float snowLip = smoothstep(0.24, 0.50, snowM) * (1.0 - smoothstep(0.60, 0.86, snowM));
  snowCol += vec3(0.04, 0.055, 0.075) * snowLip * (1.0 - valleyFlat);
  alb = mix(alb, snowCol, snowM);

  // 4) UDN / Whiteout 法线融合（宏观 Scharr + 扫描 PBR normal_gl + 雪浪微法线）+ Specular AA
  if (snowM > 0.02){
    float driftFade = smoothstep(260.0, 14.0, dist);
    float dE = 0.30;
    float dX = snowDriftH(uvw + vec2(dE, 0.0), wDirN);
    float dZ = snowDriftH(uvw + vec2(0.0, dE), wDirN);
    vec3 driftDet = safeNorm(vec3(-(dX - drift0) / dE * 0.52 * snowM * driftFade, 1.0, -(dZ - drift0) / dE * 0.52 * snowM * driftFade));
    N = blendWhiteoutY(N, driftDet);

    vec3 pbrSN = mix(pbrSnowNorMid * 0.55, pbrSnowNorNear, snowNearW);
    float pbrSFade = smoothstep(240.0, 8.0, dist) * snowM * 0.64;
    vec3 scanSnowDet = safeNorm(vec3(pbrSN.x * pbrSFade, 1.0, -pbrSN.y * pbrSFade));
    N = blendWhiteoutY(N, scanSnowDet);
  }

  // 陡崖三平面高频微法线（融合扫描 PBR rock normal_gl 与解析层理梯度 + Whiteout 融合）
  if (snowM < 0.96 && rockDetailFade > 0.01){
    float re = mix(0.32, 1.15, smoothstep(45.0, 320.0, dist));
    float rx = triplanarRockH(vWp + vec3(re, 0.0, 0.0), aw);
    float ry = triplanarRockH(vWp + vec3(0.0, re, 0.0), aw);
    float rz = triplanarRockH(vWp + vec3(0.0, 0.0, re), aw);
    vec3 rockGrad = vec3(rx - rockH0, ry - rockH0, rz - rockH0) / re;
    vec3 tangGrad = rockGrad - baseN * dot(rockGrad, baseN);
    float rockStr = clamp(rockM * 0.85 + steepW * 0.55, 0.0, 1.0) * (1.0 - snowM * 0.78) * rockDetailFade;
    vec3 rockDetN = safeNorm(vec3(
      (-tangGrad.x * 0.45 + pbrRockNDelta.x * 0.78) * rockStr,
      1.0,
      (-tangGrad.z * 0.45 + pbrRockNDelta.z * 0.78) * rockStr
    ));
    N = blendWhiteoutY(N, rockDetN);
  }

  // 局部凹缝、ORM 物理 AO 与水力冲沟 Cavity AO
  float pbrAO = mix(pbrRockOrm.r, pbrSnowOrm.r, snowM);
  float ao = 1.0 - 0.22 * cracks * nearW * (1.0 - snowM) - 0.14 * (1.0 - peb) * nearW * wetM;
  float gullyCavity = mix(0.76 + 0.26 * rockH0, 0.82 + 0.20 * clamp(drift0 * 0.5 + 0.5, 0.0, 1.0), snowM);
  float erosionRelief = 1.0 - 0.24 * splatSnow * splatRock * (1.0 - valleyFlat) * (1.0 - rockH0);
  ao *= gullyCavity * erosionRelief * mix(0.78, 1.06, pbrAO);

  // ORM 物理粗糙度 + Geometric Specular AA 抗闪烁
  float farAntiAlias = smoothstep(260.0, 1100.0, dist);
  float pbrRough = mix(pbrRockOrm.g, pbrSnowOrm.g, snowM);
  float specAmt = mix(0.04 + wetM * 0.44 + snowM * 0.045, 0.02, farAntiAlias * (1.0 - wetM));
  float rough = mix(pbrRough, 0.26, wetM * (1.0 - snowM * 0.7));
  rough = geometricSpecularAA(N, mix(rough, max(rough, 0.90), farAntiAlias));

  // 高精度近景互动脚印（1cm/px 深度凹陷 + 外圈雪边隆起）
  if (uWinter > 0.5){
    vec2 tuv = clamp(mapUV(uTrackReg, vWp.xz), 0.001, 0.999);
    vec2 trk = texture2D(uTracks, tuv).rg;
    float track = trk.r;
    float rim = trk.g;
    if (track > 0.002 || rim > 0.002) {
      float texel = 1.0 / 2048.0;
      vec2 tR = texture2D(uTracks, clamp(tuv + vec2(texel, 0.0), 0.001, 0.999)).rg;
      vec2 tL = texture2D(uTracks, clamp(tuv - vec2(texel, 0.0), 0.001, 0.999)).rg;
      vec2 tU = texture2D(uTracks, clamp(tuv + vec2(0.0, texel), 0.001, 0.999)).rg;
      vec2 tD = texture2D(uTracks, clamp(tuv - vec2(0.0, texel), 0.001, 0.999)).rg;
      float hR = tR.g * 0.50 - tR.r;
      float hL = tL.g * 0.50 - tL.r;
      float hU = tU.g * 0.50 - tU.r;
      float hD = tD.g * 0.50 - tD.r;
      vec3 trkDet = safeNorm(vec3((hL - hR) * 4.8, 1.0, (hD - hU) * 4.8));
      N = blendWhiteoutY(N, trkDet);
    }
    alb *= 1.0 - min(track * 2.2, 0.46);
    alb = mix(alb, vec3(0.36, 0.52, 0.80), min(track * 1.95, 0.56));
    alb += vec3(0.11, 0.12, 0.14) * min(rim * 1.85, 0.62);
    ao *= 1.0 - min(track * 0.64, 0.48);
    rough = min(1.0, rough + track * 0.26 - rim * 0.10);
  }
  vec3 col = litSurface(alb, N, vWp, vd, specAmt, rough, ao);

  // 5) 厚雪光学模型：Wrap Diffuse 柔化明暗交界 + 冰川蓝次表面散射 (SSS) + 距离滤波雪晶微闪 (Snow Glint)
  float svHere = sunVis(vWp.xz);
  float ndlRaw = max(dot(N, uSunDir), 0.0);
  float wrapSun = max(0.0, (dot(N, uSunDir) + 0.50) / 1.50);
  float wrapFill = max(0.0, wrapSun - ndlRaw) * snowM;
  col += alb * uSunColor * svHere * wrapFill * 0.13 * ao;

  float rimSnow = safePow(1.0 - max(dot(N, -vd), 0.0), 2.8);
  float backIce = (1.0 - ndlRaw * svHere);
  vec3 snowSSS = vec3(0.34, 0.56, 0.92) * (0.048 + 0.105 * rimSnow + 0.060 * backIce) * (0.35 + 0.65 * wrapSun) * snowM;
  col += snowSSS * (uSkyZenith * 1.18 + uSunColor * 0.014 * svHere);

  float sparkM = max(snowM, wetM * 0.18) * smoothstep(46.0, 4.0, dist);
  if (sparkM > 0.003){
    vec3 hv = safeNorm(uSunDir - vd);
    vec2 spFine = vWp.xz * 54.0 + hv.xz * 14.0 + vec2(vd.y * 11.0, -vd.x * 9.0);
    vec2 spBroad = vWp.xz * 24.0 - hv.xz * 8.0 + vec2(vd.z * 7.0, vd.y * 6.0);
    float g1 = smoothstep(0.985, 0.997, hash12(floor(spFine))) * smoothstep(34.0, 3.0, dist);
    float g2 = smoothstep(0.990, 0.998, hash12(floor(spBroad))) * 0.55;
    float glint = (g1 + g2) * sparkM;
    float nightS = clamp((0.02 - uSunDir.y) * 9.0, 0.0, 1.0);
    vec3 glintCol = mix(uSunColor * (0.26 + 0.74 * svHere), vec3(0.45, 0.80, 0.96) * 1.70, nightS);
    col += glintCol * glint * 0.58;
  }

  // 正午高光软膝压缩：进一步压稳肩部曲线，确保强日光下树枝状冲沟与雪坡明暗层次毕现
  float noonSoft = clamp(uSunDir.y * 2.4, 0.0, 1.0) * snowM;
  col = mix(col, col / (1.0 + col * 0.42), noonSoft);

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
uniform vec2 uResolution;
uniform vec2 uInvResolution;
uniform float uIceOn;
uniform float uUseRefraction;

float wH(vec2 p, float t){
  float h = 0.0;
  h += vnoise(p*vec2(1.1, 2.6) + vec2(-t*1.35, t*0.18))*0.034;
  h += vnoise(p*vec2(2.6, 6.0) + vec2(-t*2.30, -t*0.32))*0.016;
  h += vnoise(p*vec2(5.6, 12.0) + vec2(-t*3.60, t*0.55))*0.008;
  h += vnoise(p*vec2(10.0, 22.0) + vec2(-t*5.20, t*0.90))*0.0045;
  h += vnoise(p*0.45 + vec2(-t*0.50, 0.0))*0.050;
  return h;
}

void main(){
  float t = uTime;
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec2 p = vWp.xz;

  float depth0 = max(uWaterY - groundH(p), 0.0);
  float sv = sunVis(p) * cloudShadow(p);

  // bed gradient along the flow → rapids get choppier water and whitewater
  float gA = groundH(p + vec2(2.0, 0.0));
  float gB = groundH(p - vec2(2.0, 0.0));
  float rapid = smoothstep(0.10, 0.45, abs(gA - gB)*0.5) * smoothstep(0.60, 0.12, depth0);

  float e = 0.045;
  float h0 = wH(p, t);
  float hx = wH(p + vec2(e, 0.0), t);
  float hz = wH(p + vec2(0.0, e), t);
  float nscale = (1.0 + rapid*1.4)/(1.0 + dist*0.010);
  vec3 N = safeNorm(vec3(-(hx - h0)/e*nscale, 1.0, -(hz - h0)/e*nscale));

  // capillary ripples: break up the specular and the refraction offset
  float fE = 0.055;
  float f0 = wH(p*3.4, t*1.4);
  float fx = wH(p*3.4 + vec2(fE, 0.0), t*1.4);
  float fz = wH(p*3.4 + vec2(0.0, fE), t*1.4);
  vec3 fN = safeNorm(vec3(-(fx - f0)/fE*0.6, 1.0, -(fz - f0)/fE*0.6));
  N = safeNorm(N + (fN - vec3(0.0, 1.0, 0.0)) * (0.5/(1.0 + dist*0.03)));

  // screen-space refraction of the real riverbed（流畅档走无折射冰川菲涅尔近似，省去全场景折射 Pass）
  vec3 refr;
  if (uUseRefraction > 0.5) {
    vec2 invRes = (uInvResolution.x > 0.0 && uInvResolution.y > 0.0)
      ? uInvResolution
      : (1.0 / max(uResolution, vec2(1.0)));
    vec2 suv = clamp(gl_FragCoord.xy * invRes, vec2(0.002), vec2(0.998));
    vec2 ruv = suv + N.xz * 0.055 * clamp(depth0*2.0, 0.08, 1.0) / (1.0 + dist*0.06);
    ruv = clamp(ruv, vec2(0.002), vec2(0.998));
    refr = sanitizeColor(texture2D(tRefr, ruv).rgb, 6.0);
  } else {
    float shallow = clamp(1.0 - depth0 * 0.42, 0.0, 1.0);
    vec3 bedTint = mix(vec3(0.06, 0.16, 0.23), vec3(0.18, 0.30, 0.36), shallow);
    refr = bedTint * (0.45 + uSkyZenith * 0.72 + uSunColor * 0.24 * sv);
  }

  vec3 rdir = refract(vd, vec3(0.0, 1.0, 0.0), 0.752);
  if (dot(rdir, rdir) < 1e-4) rdir = vec3(0.0, -1.0, 0.0);
  float depth = max(uWaterY - groundH(p + N.xz*depth0*1.5), 0.02);
  float path = depth / (max(0.30, -rdir.y) + 1e-5);

  // caustics on the bed：显式钳制 vor 结果，彻底消除 1.0 - vor < 0 引起的 pow 负数 NaN 爆屏
  vec2 cuv = (p + N.xz*depth*2.0)*1.05;
  float v1 = clamp(1.0 - vor(cuv*2.0 + vec2(-t*0.9, t*0.25)), 0.0, 1.0);
  float v2 = clamp(1.0 - vor(cuv*3.1 + vec2(-t*1.3, -t*0.30)), 0.0, 1.0);
  float ca = safePow(v1, 5.0) + safePow(v2, 5.0);
  refr *= 1.0 + clamp(ca, 0.0, 2.0) * sv * 1.2 * exp(-depth*1.8);

  // glacial water: fast red absorption + suspended rock-flour scattering
  vec3 trans = exp(-path * vec3(0.62, 0.18, 0.14) * 1.5);
  float scA = 1.0 - exp(-path*0.30);
  vec3 sunAmb = uSunColor*0.10*sv + uSkyZenith*0.55;
  vec3 under = refr * trans + vec3(0.07, 0.38, 0.36) * scA * sunAmb;

  // reflection: sky, with coarse heightfield march so mountains darken it
  vec3 rd = safeNorm(reflect(vd, N));
  rd.y = max(rd.y, 0.02);
  vec3 refl = sanitizeColor(skyRadiance(rd), 5.0);
  if (rd.y < 0.32){
    float tt = 25.0; vec3 hp = vWp; float hit = 0.0;
    for (int i = 0; i < 5; i++){
      hp = vWp + rd*tt;
      if (hp.y < groundH(hp.xz)){ hit = 1.0; break; }
      tt *= 2.3;
    }
    if (hit > 0.5){
      vec3 mcol = vec3(0.30, 0.295, 0.29) * (uSkyZenith*0.9 + uSunColor*0.22*sunVis(hp.xz));
      refl = mix(refl, applyAtmo(mcol, hp), 0.85);
    }
  }
  float ndv = clamp(dot(N, -vd), 0.0, 1.0);
  float fres = 0.02 + 0.98*safePow(1.0 - ndv, 5.0);
  // 冰封/河面菲涅尔月光银蓝反光 + 克制极光天光映色（告别雪夜水面死黑）
  float nightW = clamp((0.04 - uSunDir.y) * 8.0, 0.0, 1.0);
  vec3 moonWaterDir = normalize(vec3(-0.42, 0.48, 0.76));
  vec3 mhv = safeNorm(moonWaterDir - vd);
  float moonSpec = safePow(clamp(dot(N, mhv), 0.0, 1.0), 110.0) * 0.55 + safePow(clamp(dot(N, mhv), 0.0, 1.0), 18.0) * 0.12;
  vec3 nightWaterGlow = vec3(0.065, 0.115, 0.215) * nightW * (0.42 + 0.58 * fres) + vec3(0.28, 0.42, 0.66) * moonSpec * nightW;
  vec3 auroraRefl = vec3(0.018, 0.064, 0.058) * uAurora * (0.55 + 0.45 * sin(vWp.x * 0.035 + uTime * 0.32));
  vec3 col = mix(under + vec3(0.012, 0.022, 0.044) * nightW, refl + auroraRefl + nightWaterGlow, clamp(fres * 0.85 + 0.15 * nightW, 0.0, 1.0));

  // sun glitter（安全半程向量与安全幂次，防止掠射角产生 NaN 或过曝）
  vec3 hv = safeNorm(uSunDir - vd);
  float ndh = clamp(dot(N, hv), 0.0, 1.0);
  vec3 glitter = uSunColor * sv * (safePow(ndh, 750.0)*1.4 + safePow(ndh, 260.0)*0.26 + safePow(ndh, 90.0)*0.06);
  col += clamp(glitter, vec3(0.0), vec3(3.5));

  // foam: shorelines, gravel-bar margins, fast streaks
  float foamN = fbm(vec2(p.x*0.35 + t*1.2, p.y*1.3));
  float shore = smoothstep(0.16, 0.03, depth0);
  float streak = smoothstep(0.55, 0.80, fbm(vec2(p.x*0.10 + t*0.55, p.y*0.9)));
  float rapidN = smoothstep(0.35, 0.75, fbm(vec2(p.x*0.7 + t*2.8, p.y*2.2)));
  float foam = clamp(shore*(0.55 + 0.45*foamN)
             + streak*smoothstep(0.5, 0.15, depth0)*0.5
             + rapid*rapidN*0.9, 0.0, 1.0);
  vec3 foamCol = vec3(0.88, 0.93, 0.98) * (uSunColor * 0.12 * sv + uSkyZenith * 0.68 + vec3(0.055, 0.085, 0.145) * nightW);
  // ── 冰川流动河水（方案 B：严格由 uIceOn 控制，默认保持清澈流动冰川河水 + 实时折射/焦散/涟漪/泡沫 + CSM 阴影）──
  float csmRiver = sampleCSM(vWp, vec3(0.0, 1.0, 0.0));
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
    float frostNoise = fbm(p * 0.095 + vec2(2.1, -1.7)) + (iceOrmTop.g - 0.45) * 0.42;
    float frostPatch = smoothstep(0.58, 0.84, frostNoise);
    float rawIceRough = clamp(mix(min(iceOrmTop.g * 0.32, 0.14), 0.88, frostPatch), 0.05, 0.92);
    float iceRough = geometricSpecularAA(iceN, rawIceRough);
    float iceGloss = 1.0 - iceRough;

    // Schlick Fresnel (F0 = 0.02 冰/水物理菲涅尔项)
    float ndvIce = clamp(dot(iceN, -vd), 0.0, 1.0);
    float fresIce = 0.02 + 0.98 * safePow(1.0 - ndvIce, 5.0);

    // 纯物理厚冰下冰川河水透射底色（深冷剔透黑冰，彻底去除暖棕底色，让 SSR 烟花与圣诞树彩色倒影极度鲜明）
    float deepCrackLum = smoothstep(0.48, 0.84, dot(iceAlbDeep, vec3(0.33)));
    float topCrackLum  = smoothstep(0.56, 0.88, dot(iceAlbTop, vec3(0.33)));
    vec3 subGlacialWater = mix(vec3(0.026, 0.062, 0.125), vec3(0.006, 0.020, 0.052), smoothstep(0.06, 1.65, depth0));
    // 厚冰内部柔和气泡与次级视差裂纹折射纵深
    vec3 clearIceAlb = mix(subGlacialWater, iceAlbTop * vec3(0.14, 0.25, 0.42), 0.36);
    clearIceAlb += vec3(0.06, 0.14, 0.24) * deepCrackLum * (0.30 + 0.50 * iceGloss);
    clearIceAlb += vec3(0.12, 0.20, 0.32) * topCrackLum * 0.32;
    // 表层哑光霜雪斑块高反照率（与深冷透明冰形成鲜明漫反射 vs 镜面粗糙度对比）
    vec3 frostAlb = vec3(0.62, 0.70, 0.82) * mix(0.88, 1.06, iceOrmTop.r);
    vec3 iceBase = mix(clearIceAlb, frostAlb, frostPatch * 0.86);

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
    vec3 waterLit = col * mix(0.46, 1.0, csmRiver);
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

  vec3 aw = pow(abs(N), vec3(3.0)); aw /= (aw.x + aw.y + aw.z);
  float det = fbm(vWp.zy*1.4 + vSeed)*aw.x + fbm(vWp.xz*1.4 + vSeed)*aw.y + fbm(vWp.xy*1.4 + vSeed)*aw.z;
  float hue = hash12(vec2(vSeed, vSeed*1.7));
  vec3 alb = mix(vec3(0.30, 0.29, 0.28), vec3(0.46, 0.43, 0.39), det);
  alb = mix(alb, vec3(0.38, 0.33, 0.27), hue*0.35);
  alb *= 0.85 + 0.3*vnoise(vWp.xz*8.0 + vSeed);
  alb *= mix(1.0, 0.72, smoothstep(0.4, 1.5, vScale));

  // lichen patches on dry tops
  float relH = vWp.y - uWaterY;
  float lich = smoothstep(0.60, 0.68, vnoise(vWp.xz*3.0 + vSeed*5.0)) * smoothstep(0.3, 0.9, relH) * max(N.y, 0.0);
  vec3 lichCol = mix(vec3(0.48, 0.48, 0.18), vec3(0.58, 0.34, 0.12), hash12(vec2(vSeed*3.0, 1.0)));
  alb = mix(alb, lichCol, lich*0.22*smoothstep(120.0, 20.0, dist));

  // moss collar near the waterline
  float mossM = smoothstep(0.7, 0.10, relH) * smoothstep(0.2, 0.7, N.y) * smoothstep(0.55, 0.8, vnoise(vWp.xz*2.0 + vSeed));
  alb = mix(alb, vec3(0.07, 0.15, 0.05), mossM*0.6);

  // wet/dry transition band
  float wetM = 1.0 - smoothstep(0.02, 0.30 + 0.25*vnoise(vWp.xz*2.5), relH);
  wetM = clamp(wetM + (vWp.y < uWaterY + 0.02 ? 1.0 : 0.0), 0.0, 1.0);
  alb *= 1.0 - 0.50*wetM;

  // polish detail normal
  vec3 dN = normalize(N + 0.25*vec3(vnoise(vWp.yz*14.0) - 0.5, vnoise(vWp.xz*14.0) - 0.5, vnoise(vWp.xy*14.0) - 0.5));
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
void main(){
  float scale = aParam.x, yaw = aParam.y, seed = aParam.z, tilt = aParam.w;
  vSeed = seed;
  float cy = cos(yaw), sy = sin(yaw);
  vec3 lp = position;
  lp.y += (vnoise(lp.xz*3.0 + seed)*0.5 - 0.25)*0.06;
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
void main(){
  vec3 toP = vWp - cameraPosition;
  float dist = length(toP);
  vec3 vd = toP / max(dist, 0.001);
  vec3 N = normalize(vNrm);
  vec2 p = vWp.xz*3.0 + vSeed;
  float crack = 1.0 - smoothstep(0.0, 0.09, vorEdge(p*1.4));
  float bub = smoothstep(0.75, 0.95, vnoise(p*9.0));
  float fres = pow(1.0 - max(dot(N, -vd), 0.0), 3.0);
  float sv = sunVis(vWp.xz) * cloudShadow(vWp.xz);

  vec3 base = uSkyZenith*1.1 + uSunColor*0.05*sv;
  vec3 col = base * vec3(0.75, 0.88, 1.0) * 0.55;
  col += vec3(0.85, 0.93, 1.0) * crack * (uSkyZenith*0.8 + uSunColor*0.10*sv);
  col += vec3(1.0) * bub * uSkyZenith * 0.4;
  col += skyRadiance(reflect(vd, N)) * (0.04 + 0.5*fres);
  vec3 hv = normalize(uSunDir - vd);
  col += uSunColor * sv * pow(max(dot(N, hv), 0.0), 600.0) * 2.0;

  float alpha = clamp(0.45 + 0.35*fres + 0.25*crack, 0.0, 0.92);
  col = applyAtmo(col, vWp);
  gl_FragColor = vec4(col, alpha);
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

  // evergreen palette: 北欧冰川雪谷深墨绿偏冷蓝针叶，融入山谷薄雾拉出宏伟尺度感
  vec3 deep = vec3(0.013, 0.036, 0.036);
  vec3 mid  = vec3(0.030, 0.068, 0.056);
  vec3 lit  = vec3(0.066, 0.118, 0.072);
  vec3 alb = mix(deep, mid, vOcc);
  alb = mix(alb, lit, smoothstep(0.55, 1.0, t)*0.42);               // new growth on frond tips
  alb = mix(alb, alb*vec3(1.2, 1.32, 0.78) + vec3(0.015, 0.025, 0.0),
            clamp(uGreen, 0.0, 1.0)*0.45);                           // spring flush
  alb *= 0.80 + 0.42*fract(vLeaf.x*7.0 + vLeaf.z);                   // per-frond variation
  alb *= 0.72 + 0.28*m;                                             // self-shadow within the spray

  // winter: 有机厚雪层压在朝上松枝表面，雪层下保留深邃墨绿针叶与树冠内部阴影层次
  float winter = max(max(1.0 - smoothstep(0.0, 1.05, uSeasonT), smoothstep(3.05, 3.95, uSeasonT)), uWinter);
  float clump = fbm(vWp.xz * 0.92 + vLeaf.x * 7.0);
  float underBranchMask = gl_FrontFacing ? 1.0 : 0.32; // 仰视枝底露深邃墨绿针叶
  float snow = winter * underBranchMask * smoothstep(0.14, 0.56, N.y + (clump - 0.46) * 0.30) * (0.24 + 0.76 * vOcc);
  snow = clamp(snow * 1.12, 0.0, 0.92);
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
