import * as THREE from "../vendor/three.module.min.js";
import { box, bevelBox, cylinder, sphere, torus, group, setInteractive } from "./scene/primitives.js";

const R55_WIN_REBUILD = !(typeof window !== "undefined" && /[?&]r55=0(?:&|$)/.test(window.location.search || ""));

// Round 55: 严丝合缝对齐 45.2㎡ 厚墙北极光全景大窗（2.10m × 1.56m，沉入 0.34m 实墙深窗龛中轴 z = -3.07）
const WIN = R55_WIN_REBUILD
  ? {
      x: 1.97,
      y: 1.64,
      w: 2.10,
      h: 1.56,
      z: -3.07,
    }
  : {
      x: 1.70,
      y: 1.58,
      w: 1.58,
      h: 1.44,
      z: -2.185,
    };

const AURORA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uDaylight;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.54;
    for (int i = 0; i < 4; i++) { v += noise(p) * a; p = p * 2.03 + vec2(7.1, 3.7); a *= 0.5; }
    return v;
  }
  void main() {
    vec2 uv = vUv;
    vec3 nightTop = vec3(0.015, 0.04, 0.095);
    vec3 nightHor = vec3(0.06, 0.18, 0.22);
    vec3 dayTop = vec3(0.24, 0.44, 0.68);
    vec3 dayHor = vec3(0.68, 0.78, 0.88);
    vec3 skyTop = mix(nightTop, dayTop, uDaylight);
    vec3 skyHor = mix(nightHor, dayHor, uDaylight);
    vec3 col = mix(skyHor, skyTop, smoothstep(0.15, 0.92, uv.y));

    // 同步室外 3D 极光物理光谱（抬高 baseLine 至 0.46 确保与远山之间留出干净深蓝星空缝）
    float flow = uTime * 0.04;
    float warp = fbm(vec2(uv.x * 4.2 + flow, uv.y * 1.8));
    float baseLine = 0.46 + sin(uv.x * 4.6 + warp * 2.2) * 0.065;
    float h = clamp((uv.y - baseLine) / 0.50, 0.0, 1.0);
    float env = smoothstep(0.0, 0.16, h) * pow(1.0 - smoothstep(0.18, 1.0, h), 1.55);
    float rays = pow(0.5 + 0.5 * sin(uv.x * 46.0 + warp * 8.0 + uTime * 0.12), 3.4);
    float fineRays = pow(0.5 + 0.5 * sin(uv.x * 92.0 - uTime * 0.16 + warp * 5.0), 5.0);
    float stria = (0.30 + 0.70 * rays + 0.30 * fineRays) * (0.5 + 0.6 * fbm(vec2(uv.x * 7.0 - flow, uv.y * 1.4)));
    vec3 cGreen = vec3(0.22, 1.00, 0.61);
    vec3 cCyan  = vec3(0.10, 0.72, 0.86);
    vec3 cViol  = vec3(0.54, 0.20, 0.68);
    vec3 aurCol = mix(cGreen, cCyan, smoothstep(0.12, 0.56, h));
    aurCol = mix(aurCol, cViol, smoothstep(0.54, 0.94, h));
    col += aurCol * env * stria * (1.0 - uDaylight) * 0.92;

    // 窗外夜空彩蛋：随机高空流星划痕 + 远空隐约飞过的驯鹿雪橇微光星尘
    float nightMask = 1.0 - uDaylight;
    if (nightMask > 0.05) {
      // 周期性随机流星（每 6.5 秒划过一颗，持续 ~0.9 秒）
      float mCycle = floor(uTime / 6.5);
      float mLocal = fract(uTime / 6.5);
      if (mLocal < 0.15) {
        float mp = mLocal / 0.15;
        vec2 mStart = vec2(0.18 + hash21(vec2(mCycle, 1.7)) * 0.65, 0.68 + hash21(vec2(mCycle, 3.1)) * 0.24);
        vec2 mDir = normalize(vec2(hash21(vec2(mCycle, 5.3)) > 0.5 ? 0.78 : -0.78, -0.55));
        vec2 mHead = mStart + mDir * mp * 0.38;
        vec2 rel = uv - mHead;
        float proj = dot(rel, -mDir);
        float perp = abs(rel.x * mDir.y - rel.y * mDir.x);
        float streak = smoothstep(0.0055, 0.0, perp) * smoothstep(0.16, 0.0, proj) * step(0.0, proj) * sin(mp * 3.14159);
        col += vec3(0.82, 0.95, 1.0) * streak * nightMask * 1.25;
      }
      // 窗外夜空清晰划过的写实圣诞老人与驯鹿雪橇编队 + 金色银河星尘尾迹（与室外 32 秒航线同步）
      float sU = fract((uTime + 11.5) / 32.0);
      vec2 sPos = vec2(-0.14 + sU * 1.28, 0.62 + sin(sU * 3.14159) * 0.13);
      vec2 sRel = uv - sPos;
      float sFade = smoothstep(0.0, 0.10, sU) * smoothstep(1.0, 0.90, sU);
      // 清晰剪影：车厢 + 圣诞老人轮廓 + 前方 3 组奔跑驯鹿
      float sleighBody = smoothstep(0.018, 0.006, abs(sRel.y + 0.002)) * step(-0.042, sRel.x) * step(sRel.x, 0.004);
      float santaSil = smoothstep(0.014, 0.004, length(sRel - vec2(-0.016, 0.016)));
      float deer1 = smoothstep(0.012, 0.003, length((sRel - vec2(0.032, 0.006)) * vec2(0.85, 1.6)));
      float deer2 = smoothstep(0.012, 0.003, length((sRel - vec2(0.062, 0.010)) * vec2(0.85, 1.6)));
      float deer3 = smoothstep(0.012, 0.003, length((sRel - vec2(0.092, 0.014)) * vec2(0.85, 1.6)));
      float teamSil = clamp(sleighBody + santaSil + deer1 + deer2 + deer3, 0.0, 1.0);
      // 车头小暖灯 + 鲁道夫温柔红鼻 + 华丽金色银河尾迹
      float lanternDot = smoothstep(0.010, 0.0, length(sRel - vec2(0.004, 0.006)));
      float noseDot = smoothstep(0.009, 0.0, length(sRel - vec2(0.106, 0.016)));
      float tailWave = sin(sRel.x * 42.0 - uTime * 3.8) * 0.007;
      float tailMask = smoothstep(0.022, 0.0, abs(sRel.y - tailWave)) * smoothstep(-0.24, -0.02, sRel.x) * step(sRel.x, 0.01);
      float sparkle = smoothstep(0.72, 0.98, sin(sRel.x * 160.0 + uTime * 4.0) * cos(sRel.y * 220.0));
      col = mix(col, vec3(0.06, 0.09, 0.14), teamSil * 0.78 * sFade * nightMask);
      col += vec3(0.85, 0.18, 0.18) * santaSil * 0.42 * sFade * nightMask;
      col += vec3(1.0, 0.84, 0.48) * tailMask * (0.34 + sparkle * 0.45) * sFade * nightMask;
      col += vec3(1.0, 0.82, 0.42) * lanternDot * 0.85 * sFade * nightMask;
      col += vec3(1.0, 0.30, 0.24) * noseDot * 0.72 * sFade * nightMask;
    }

    // 远山剪影：多层次锯齿冰川雪峰 + 月光照亮的冷白雪脊 + 背阴深蓝岩坡
    float mtFar = 0.33 + sin(uv.x * 5.4 + 0.7) * 0.055 + abs(sin(uv.x * 11.2 + 0.3)) * 0.035 + sin(uv.x * 24.0) * 0.010;
    if (uv.y < mtFar) {
      float slopeN = cos(uv.x * 5.4 + 0.7) * 0.5 + cos(uv.x * 11.2 + 0.3) * 0.5;
      float snowMask = smoothstep(mtFar - 0.14, mtFar - 0.01, uv.y) * smoothstep(-0.2, 0.65, slopeN + fbm(uv * 18.0) * 0.35);
      vec3 rockNight = vec3(0.05, 0.10, 0.16);
      vec3 snowNight = vec3(0.28, 0.45, 0.60);
      vec3 mtCol = mix(mix(rockNight, snowNight, snowMask), mix(vec3(0.45, 0.56, 0.68), vec3(0.86, 0.92, 0.97), snowMask), uDaylight);
      col = mix(col, mtCol, smoothstep(mtFar, mtFar - 0.012, uv.y));
    }
    // 窗外中景厚雪河谷坡与清晰反光的弯曲冰封河道
    if (uv.y < 0.21) {
      float valleySnow = smoothstep(0.21, 0.18, uv.y);
      vec3 gndCol = mix(vec3(0.11, 0.20, 0.29), vec3(0.76, 0.85, 0.92), uDaylight);
      col = mix(col, gndCol, valleySnow);
      // 蜿蜒冰封河道（反射极光青绿与冷月光高光）
      float riverCenter = 0.48 + sin(uv.y * 16.0) * 0.16 - (0.21 - uv.y) * 0.55;
      float riverHalfW = 0.055 + (0.21 - uv.y) * 0.42;
      float inRiver = 1.0 - smoothstep(riverHalfW * 0.65, riverHalfW, abs(uv.x - riverCenter));
      vec3 iceCol = mix(vec3(0.10, 0.28, 0.36) + aurCol * 0.16, vec3(0.56, 0.76, 0.88), uDaylight);
      float iceSheen = smoothstep(0.55, 0.95, fbm(vec2(uv.x * 26.0, uv.y * 42.0))) * 0.18;
      col = mix(col, iceCol + vec3(0.22, 0.48, 0.58) * iceSheen, inRiver * valleySnow * 0.88);
    }
    // 近岸松林剪影（两侧围合，留出中央河心圣诞岛视野）
    float sideMask = smoothstep(0.18, 0.36, abs(uv.x - 0.44));
    float pine = (0.13 + hash21(vec2(floor(uv.x * 32.0), 4.0)) * 0.065 * max(0.0, 1.0 - abs(fract(uv.x * 32.0) - 0.5) * 2.1)) * (0.45 + 0.55 * sideMask);
    if (uv.y < pine) {
      col = mix(col, mix(vec3(0.025, 0.065, 0.075), vec3(0.14, 0.24, 0.23), uDaylight), 0.92);
    }
    // 河心柔边覆雪小岛丘（自然弧面融入冰面，彻底告别硬切棕色矩形块）+ 多层剪影发光圣诞树 + 冰面暖金倒影
    vec2 islPos = uv - vec2(0.42, 0.122);
    float mound = smoothstep(1.0, 0.18, length(vec2(islPos.x / 0.088, (islPos.y + 0.010) / 0.024)));
    vec3 moundSnow = mix(vec3(0.24, 0.36, 0.46), vec3(0.84, 0.90, 0.96), uDaylight) + vec3(0.26, 0.18, 0.08) * (0.4 + 0.6 * nightMask);
    col = mix(col, moundSnow, mound * smoothstep(-0.024, 0.002, islPos.y) * 0.92);
    // 三层松枝剪影轮廓的精致圣诞树
    float ty = islPos.y;
    if (ty > 0.0 && ty < 0.145) {
      float tier = fract((ty / 0.145) * 3.0);
      float envW = (1.0 - ty / 0.145) * 0.040 * (0.72 + 0.38 * (1.0 - tier));
      if (abs(islPos.x) < envW) {
        float lights = smoothstep(0.76, 0.98, sin(ty * 240.0 + uTime * 2.2) * cos(islPos.x * 310.0 - uTime * 1.5));
        vec3 pineCol = mix(vec3(0.04, 0.12, 0.09), vec3(0.14, 0.26, 0.20), uDaylight);
        vec3 bulbCol = mix(vec3(1.0, 0.76, 0.32), vec3(1.0, 0.42, 0.30), step(0.5, hash21(floor(islPos * 120.0))));
        col = mix(col, pineCol + bulbCol * lights * (0.55 + 0.65 * nightMask), 0.95);
      }
    }
    // 克制的树顶星芒与柔和冰面暖光倒影
    float starCore = smoothstep(0.011, 0.0, length(uv - vec2(0.42, 0.272)));
    float starCross = smoothstep(0.003, 0.0, abs(uv.x - 0.42)) * smoothstep(0.024, 0.0, abs(uv.y - 0.272))
                    + smoothstep(0.003, 0.0, abs(uv.y - 0.272)) * smoothstep(0.020, 0.0, abs(uv.x - 0.42));
    float islHalo = smoothstep(0.14, 0.0, length((uv - vec2(0.42, 0.15)) * vec2(1.0, 1.5)));
    float iceRipple = 0.62 + 0.38 * sin(uv.y * 195.0 + uTime * 2.2 + sin(uv.x * 48.0) * 1.4);
    float iceRefl = smoothstep(0.088, 0.0, length((uv - vec2(0.42, 0.064)) * vec2(1.05, 2.15))) * iceRipple;
    float aurIceRefl = smoothstep(0.14, 0.0, length((uv - vec2(0.42, 0.072)) * vec2(0.85, 2.4))) * (0.55 + 0.45 * sin(uv.y * 140.0 - uTime * 1.6));
    col += vec3(1.0, 0.84, 0.48) * (starCore * 0.88 + starCross * 0.38 + islHalo * 0.22 + iceRefl * 0.34) * (0.35 + 0.65 * nightMask);
    col += mix(cGreen, cCyan, 0.55) * aurIceRefl * 0.16 * nightMask;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const SNOW_VERT = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uWind;
  attribute float aPhase;
  attribute float aSize;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    float fall = mod(p.y - uTime * (0.045 + aPhase * 0.025 + uWind * 0.018), 1.38);
    p.y = ${ (WIN.y - WIN.h / 2 + 0.03).toFixed(3) } + fall;
    float drift = mod((p.x - ${WIN.x.toFixed(3)}) + uTime * (0.04 + uWind * 0.16) + sin(uTime * 0.7 + aPhase * 15.0) * 0.03 + 0.74, 1.48) - 0.74;
    p.x = ${WIN.x.toFixed(3)} + drift;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (5.2 / max(1.8, -mv.z));
    vAlpha = smoothstep(0.02, 0.18, fall) * smoothstep(1.38, 1.18, fall);
  }
`;

const SNOW_FRAG = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  uniform float uOpacity;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.08, d) * vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(0.86, 0.95, 1.0, a);
  }
`;

function createDrapedCurtain(width, height, material) {
  const cols = 18, rows = 26;
  const pos = [], uvs = [], idx = [];
  for (let y = 0; y <= rows; y++) {
    const v = y / rows;
    const fold = (0.022 + 0.020 * v) * Math.sin(v * 5.8);
    for (let x = 0; x <= cols; x++) {
      const u = x / cols;
      // 多频自然不规则布料柔褶（减弱正弦波深槽，避免两侧冷暖光打出均匀条纹）
      const rawWave = Math.sin(u * Math.PI * 3.2 + 0.4) * 0.011
        + Math.sin(u * Math.PI * 6.8 + v * 0.9 + 1.3) * 0.006
        + Math.cos(u * Math.PI * 10.5 - v * 0.6) * 0.003;
      const wave = Math.max(0.0, rawWave * (0.85 + v * 0.35) + fold * 0.45 + 0.022);
      const pinch = 1.0 - 0.14 * Math.pow(Math.sin(v * Math.PI), 6);
      pos.push((u - 0.5) * width * pinch, (1 - v) * height, wave);
      uvs.push(u, 1 - v);
      if (x < cols && y < rows) {
        const a = y * (cols + 1) + x, b = a + 1, c = a + cols + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  const base = new Float32Array(pos);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.curtainBase = base;
  mesh.userData.curtainHeight = height;
  mesh.userData.noBatch = true;
  return mesh;
}

export function createOutside(materials, textures, heroAssets = null) {
  const out = group("aurora-window");

  // 1. 窗外极光雪夜背景
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDaylight: { value: 0 } },
    vertexShader: AURORA_VERT,
    fragmentShader: AURORA_FRAG,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.h), skyMat);
  sky.position.set(WIN.x, WIN.y, WIN.z);
  sky.userData.noBatch = true;
  out.add(sky);

  // 2. 深凹实木窗框（R55 下由 cabin_interior_arch.glb 的 36cm 真厚实木窗龛接管，此处隐藏旧薄框，花环稳挂于深窗洞室内缘零穿墙）
  const fg = group("aurora-window-frame");
  fg.position.set(WIN.x, WIN.y, R55_WIN_REBUILD ? -2.86 : (WIN.z + 0.068));
  const fT = 0.072, fD = 0.14;
  if (!R55_WIN_REBUILD) {
    fg.add(bevelBox(WIN.w + fT * 2.0, fT, fD, 0.008, materials.darkOak, 0, WIN.h / 2 + fT / 2, 0));
    fg.add(bevelBox(WIN.w + fT * 1.9, 0.058, fD + 0.025, 0.008, materials.darkOak, 0, -WIN.h / 2 - 0.029, 0.012));
    fg.add(bevelBox(fT, WIN.h, fD, 0.008, materials.darkOak, -WIN.w / 2 - fT / 2, 0, 0));
    fg.add(bevelBox(fT, WIN.h, fD, 0.008, materials.darkOak, WIN.w / 2 + fT / 2, 0, 0));
    fg.add(box(0.032, WIN.h, 0.038, materials.darkOak, 0, 0, -0.01));
    fg.add(box(WIN.w, 0.028, 0.038, materials.darkOak, 0, WIN.h * 0.16, -0.01));
    fg.add(box(WIN.w, 0.028, 0.038, materials.darkOak, 0, -WIN.h * 0.18, -0.01));
    fg.add(bevelBox(0.024, 0.085, 0.024, 0.003, materials.brass, 0.026, -0.08, 0.016, { cast: false }));
    fg.add(cylinder(0.008, 0.008, 0.052, materials.brass, 0.050, -0.08, 0.024, 10, { cast: false }).rotateZ(Math.PI / 2));
    for (const hy of [-WIN.h * 0.33, WIN.h * 0.33]) {
      fg.add(bevelBox(0.018, 0.075, 0.016, 0.002, materials.brass, -WIN.w / 2 + 0.012, hy, 0.014, { cast: false }));
      fg.add(bevelBox(0.018, 0.075, 0.016, 0.002, materials.brass, WIN.w / 2 - 0.012, hy, 0.014, { cast: false }));
    }
  }
  // 窗心垂挂高精 3A 真松针圣诞花环（优先挂载 14.5k 面 Hyper3D cabin_wreath.glb，零额外包体成本，保留程序化兜底）
  const winWreath = group("window-center-wreath");
  winWreath.position.set(0, WIN.h * 0.16, 0.042);
  winWreath.add(cylinder(0.005, 0.005, WIN.h * 0.34, materials.crimsonFabric, 0, WIN.h * 0.17, -0.006, 8, { cast: false }));

  const wreathProc = group("window-wreath-proc");
  const darkPineMat = new THREE.MeshStandardMaterial({ color: 0x163222, roughness: 0.94, metalness: 0.0 });
  wreathProc.add(torus(0.19, 0.030, darkPineMat, 0, 0, 0, 8, 24));
  const twigCount = 22;
  const twigGeo = new THREE.PlaneGeometry(0.095, 0.125);
  const twigInst = new THREE.InstancedMesh(twigGeo, materials.needleMat, twigCount);
  const tm4 = new THREE.Matrix4();
  const tpos = new THREE.Vector3();
  const tquat = new THREE.Quaternion();
  const tscale = new THREE.Vector3(1, 1, 1);
  const teul = new THREE.Euler();
  for (let i = 0; i < twigCount; i++) {
    const a = (i / twigCount) * Math.PI * 2;
    tpos.set(Math.cos(a) * 0.195, Math.sin(a) * 0.195, 0.022 + (i % 2) * 0.008);
    teul.set(0.25, (i % 3 - 1) * 0.35, a + Math.PI / 2 + (i % 2 ? 0.3 : -0.3));
    tquat.setFromEuler(teul);
    tm4.compose(tpos, tquat, tscale);
    twigInst.setMatrixAt(i, tm4);
  }
  twigInst.instanceMatrix.needsUpdate = true;
  twigInst.castShadow = false;
  twigInst.receiveShadow = true;
  twigInst.userData.noBatch = true;
  wreathProc.add(twigInst);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.15;
    wreathProc.add(sphere(0.014, i % 3 === 0 ? materials.ornamentGold : materials.ornamentRed, Math.cos(a) * 0.195, Math.sin(a) * 0.195, 0.036, { cast: false, ws: 8, hs: 6 }));
  }
  const bowL = torus(0.040, 0.012, materials.crimsonFabric, -0.036, 0.195, 0.034, 6, 14, { cast: false });
  bowL.rotation.z = 0.4;
  const bowR = torus(0.040, 0.012, materials.crimsonFabric, 0.036, 0.195, 0.034, 6, 14, { cast: false });
  bowR.rotation.z = -0.4;
  wreathProc.add(bowL, bowR, sphere(0.016, materials.crimsonFabric, 0, 0.190, 0.042, { cast: false }));

  const wreathGlb = group("window-wreath-glb");
  wreathGlb.userData.noBatch = true;
  wreathGlb.userData.noLightmap = true;
  wreathGlb.visible = false;
  winWreath.add(wreathProc, wreathGlb);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("cabin_wreath", {
      proceduralGroup: wreathProc,
      glbGroup: wreathGlb,
      attachRoot: false,
      onLoaded: (root) => {
        if (!root || wreathGlb.children.length > 0) return;
        const c = root.clone(true);
        const b3 = new THREE.Box3().setFromObject(c);
        const cen = b3.getCenter(new THREE.Vector3());
        const sz = b3.getSize(new THREE.Vector3());
        const sc = 0.46 / Math.max(0.1, Math.max(sz.x, sz.y));
        c.scale.setScalar(sc);
        c.position.set(-cen.x * sc, -cen.y * sc, -cen.z * sc + 0.018);
        c.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        wreathGlb.add(c);
      },
    });
  }
  fg.add(winWreath);
  out.add(fg);

  // 可动态擦除与自动再凝结的双缓冲冰晶窗霜（512² Canvas：连贯轨迹融化 + 融水冷蓝折射边 + 实时微水珠 + 晶格缓慢再凝结）
  const frostSize = 512;
  const frostCanvas = document.createElement("canvas");
  frostCanvas.width = frostSize;
  frostCanvas.height = frostSize;
  const fCtx = frostCanvas.getContext("2d");

  const baseFrostCanvas = document.createElement("canvas");
  baseFrostCanvas.width = frostSize;
  baseFrostCanvas.height = frostSize;
  const bfCtx = baseFrostCanvas.getContext("2d");

  // 独立融化掩码层（白=已融化透明区，用于精确驱动边缘冷蓝折射与沿晶格缓慢再凝结）
  const meltMaskCanvas = document.createElement("canvas");
  meltMaskCanvas.width = frostSize;
  meltMaskCanvas.height = frostSize;
  const mmCtx = meltMaskCanvas.getContext("2d");

  // 生成自然边缘浓霜 + 细腻六向羽状冰花晶格模板
  const grad = bfCtx.createRadialGradient(
    frostSize * 0.5, frostSize * 0.5, frostSize * 0.18,
    frostSize * 0.5, frostSize * 0.5, frostSize * 0.70,
  );
  grad.addColorStop(0.0, "rgba(210, 234, 250, 0.16)");
  grad.addColorStop(0.52, "rgba(218, 240, 253, 0.38)");
  grad.addColorStop(0.82, "rgba(230, 246, 255, 0.74)");
  grad.addColorStop(1.0, "rgba(242, 251, 255, 0.94)");
  bfCtx.fillStyle = grad;
  bfCtx.fillRect(0, 0, frostSize, frostSize);

  let fSeed = 7731;
  const fRnd = () => ((fSeed = (fSeed * 16807) % 2147483647) / 2147483647);
  // 边缘柔和云雾冰霜斑
  for (let i = 0; i < 110; i++) {
    const edge = i % 4;
    let sx, sy;
    if (edge === 0) { sx = fRnd() * frostSize; sy = fRnd() * 68; }
    else if (edge === 1) { sx = fRnd() * frostSize; sy = frostSize - fRnd() * 68; }
    else if (edge === 2) { sx = fRnd() * 68; sy = fRnd() * frostSize; }
    else { sx = frostSize - fRnd() * 68; sy = fRnd() * frostSize; }
    const rad = 18 + fRnd() * 38;
    const rg = bfCtx.createRadialGradient(sx, sy, 2, sx, sy, rad);
    rg.addColorStop(0, `rgba(238, 250, 255, ${0.18 + fRnd() * 0.16})`);
    rg.addColorStop(1, "rgba(238, 250, 255, 0)");
    bfCtx.fillStyle = rg;
    bfCtx.beginPath();
    bfCtx.arc(sx, sy, rad, 0, Math.PI * 2);
    bfCtx.fill();
  }
  // 窗角细腻分形霜花羽枝（纤细半透明冰针，提升微距晶格真实感）
  const drawFrostFern = (ox, oy, ang, len, depth) => {
    if (depth <= 0 || len < 5) return;
    const ex = ox + Math.cos(ang) * len;
    const ey = oy + Math.sin(ang) * len;
    bfCtx.strokeStyle = `rgba(242, 252, 255, ${0.14 + depth * 0.08})`;
    bfCtx.lineWidth = Math.max(0.6, depth * 0.52);
    bfCtx.beginPath();
    bfCtx.moveTo(ox, oy);
    bfCtx.lineTo(ex, ey);
    bfCtx.stroke();
    const mx = (ox + ex) * 0.55;
    const my = (oy + ey) * 0.55;
    drawFrostFern(mx, my, ang + 0.52, len * 0.56, depth - 1);
    drawFrostFern(mx, my, ang - 0.52, len * 0.56, depth - 1);
    drawFrostFern(ex, ey, ang + (fRnd() - 0.5) * 0.28, len * 0.66, depth - 1);
  };
  bfCtx.lineCap = "round";
  for (let c = 0; c < 18; c++) {
    const side = c % 4;
    let cx, cy, baseA;
    if (side === 0) { cx = fRnd() * frostSize; cy = 4; baseA = Math.PI * 0.5 + (fRnd() - 0.5) * 0.8; }
    else if (side === 1) { cx = fRnd() * frostSize; cy = frostSize - 4; baseA = -Math.PI * 0.5 + (fRnd() - 0.5) * 0.8; }
    else if (side === 2) { cx = 4; cy = fRnd() * frostSize; baseA = (fRnd() - 0.5) * 0.8; }
    else { cx = frostSize - 4; cy = fRnd() * frostSize; baseA = Math.PI + (fRnd() - 0.5) * 0.8; }
    drawFrostFern(cx, cy, baseA, 28 + fRnd() * 34, 3);
  }
  fCtx.drawImage(baseFrostCanvas, 0, 0);

  // 零 GC 实时融霜滑落微水珠池（上限 24 滴）
  const MAX_LIVE_DROPS = 24;
  const ldActive = new Uint8Array(MAX_LIVE_DROPS);
  const ldX = new Float32Array(MAX_LIVE_DROPS);
  const ldY = new Float32Array(MAX_LIVE_DROPS);
  const ldVy = new Float32Array(MAX_LIVE_DROPS);
  const ldR = new Float32Array(MAX_LIVE_DROPS);
  const ldLife = new Float32Array(MAX_LIVE_DROPS);
  let ldCursor = 0;
  let frostDirty = false;
  let hasActiveMelt = false;
  let lastWipeX = -1;
  let lastWipeY = -1;
  let lastWipeAt = -999;
  let sinceLastWipe = 999;
  let refrostPulseTimer = 0;
  let refrostEventCount = 0;

  function isLeibox2On() {
    if (typeof window === "undefined") return true;
    try {
      const p = new URLSearchParams(window.location.search || "").get("leibox2");
      if (p === "0" || p === "false" || p === "off") return false;
    } catch (_) {}
    if (typeof window.__FSV_LEIBOX2_ENABLED === "boolean") return window.__FSV_LEIBOX2_ENABLED;
    return true;
  }

  function spawnMeltDrop(px, py) {
    if (!isLeibox2On()) return;
    const idx = ldCursor % MAX_LIVE_DROPS;
    ldCursor++;
    ldActive[idx] = 1;
    ldX[idx] = px + (Math.random() - 0.5) * 26;
    ldY[idx] = py + 12 + Math.random() * 14;
    ldVy[idx] = 18 + Math.random() * 24;
    ldR[idx] = 2.0 + Math.random() * 2.1;
    ldLife[idx] = 1.6 + Math.random() * 1.4;
  }

  function composeFrostCanvas() {
    fCtx.globalCompositeOperation = "source-over";
    fCtx.clearRect(0, 0, frostSize, frostSize);
    fCtx.drawImage(baseFrostCanvas, 0, 0);
    // 用融化掩码抠出清晰透窗洞口
    fCtx.globalCompositeOperation = "destination-out";
    fCtx.drawImage(meltMaskCanvas, 0, 0);
    // 在洞口外缘叠加极薄冰晶融水亮边 + 实时下滑微水珠
    fCtx.globalCompositeOperation = "source-over";
    for (let i = 0; i < MAX_LIVE_DROPS; i++) {
      if (!ldActive[i]) continue;
      const x = ldX[i], y = ldY[i], r = ldR[i];
      const alpha = Math.min(1, ldLife[i] * 0.75) * 0.78;
      // 细微水痕尾
      fCtx.strokeStyle = `rgba(218, 245, 255, ${alpha * 0.42})`;
      fCtx.lineWidth = Math.max(0.8, r * 0.45);
      fCtx.beginPath();
      fCtx.moveTo(x, y - r * 3.8);
      fCtx.lineTo(x, y);
      fCtx.stroke();
      // 水珠主体 + 亮白针尖高光
      fCtx.fillStyle = `rgba(215, 244, 255, ${alpha * 0.65})`;
      fCtx.beginPath();
      fCtx.ellipse(x, y, r * 0.88, r * 1.22, 0, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.96})`;
      fCtx.beginPath();
      fCtx.arc(x - r * 0.25, y - r * 0.35, Math.max(0.7, r * 0.28), 0, Math.PI * 2);
      fCtx.fill();
    }
    frostTex.needsUpdate = true;
    frostDirty = false;
  }

  function stampMeltBrush(px, py, radius = 42, strength = 0.92) {
    mmCtx.save();
    mmCtx.globalCompositeOperation = "source-over";
    const brush = mmCtx.createRadialGradient(px, py, radius * 0.14, px, py, radius);
    brush.addColorStop(0, `rgba(255,255,255,${strength})`);
    brush.addColorStop(0.55, `rgba(255,255,255,${strength * 0.56})`);
    brush.addColorStop(1, "rgba(255,255,255,0)");
    mmCtx.fillStyle = brush;
    mmCtx.beginPath();
    mmCtx.arc(px, py, radius, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.restore();
    hasActiveMelt = true;
    frostDirty = true;
  }

  const frostTex = new THREE.CanvasTexture(frostCanvas);
  frostTex.colorSpace = THREE.SRGBColorSpace;
  frostTex.needsUpdate = true;
  // 使用清冷自发光微调 + 哑光冰晶材质，避免反射壁炉橙光发棕
  const dynamicFrostMat = new THREE.MeshBasicMaterial({
    color: 0xdff2ff,
    map: frostTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w - 0.02, WIN.h - 0.02), dynamicFrostMat);
  glass.name = "frost-window-glass";
  glass.position.set(WIN.x, WIN.y, R55_WIN_REBUILD ? -2.965 : (WIN.z + 0.055));
  glass.renderOrder = 2;
  glass.userData.noBatch = true;
  setInteractive(glass, "window-frost");
  out.add(glass);

  // 2b. 玻璃下沿融霜冷凝小露珠层（清晰可见的清冷透明冰蓝水滴 + 纤细月牙高光 + 滑落透明泪痕）
  const dropW = 512, dropH = 224;
  const dropCanvas = document.createElement("canvas");
  dropCanvas.width = dropW;
  dropCanvas.height = dropH;
  const dCtx = dropCanvas.getContext("2d");
  dCtx.clearRect(0, 0, dropW, dropH);
  // 下沿柔和淡冰蓝潮气薄雾
  const mistG = dCtx.createLinearGradient(0, 0, 0, dropH);
  mistG.addColorStop(0.0, "rgba(195, 230, 250, 0.0)");
  mistG.addColorStop(0.55, "rgba(205, 236, 252, 0.14)");
  mistG.addColorStop(1.0, "rgba(222, 245, 255, 0.34)");
  dCtx.fillStyle = mistG;
  dCtx.fillRect(0, 0, dropW, dropH);
  let dSeed = 4219;
  const dRnd = () => ((dSeed = (dSeed * 16807) % 2147483647) / 2147483647);
  // 清晰柔美的融霜滑落水痕 + 末梢垂珠
  for (let i = 0; i < 16; i++) {
    const sx = 20 + dRnd() * (dropW - 40);
    const sy = 24 + dRnd() * (dropH * 0.38);
    const len = 42 + dRnd() * (dropH - sy - 16);
    const sg = dCtx.createLinearGradient(sx, sy, sx, sy + len);
    sg.addColorStop(0, "rgba(215, 242, 255, 0.0)");
    sg.addColorStop(0.65, "rgba(225, 246, 255, 0.42)");
    sg.addColorStop(1, "rgba(248, 253, 255, 0.82)");
    dCtx.strokeStyle = sg;
    dCtx.lineWidth = 1.4 + dRnd() * 1.1;
    dCtx.beginPath();
    dCtx.moveTo(sx, sy);
    const ex = sx + (dRnd() - 0.5) * 5;
    dCtx.quadraticCurveTo(sx + (dRnd() - 0.5) * 6, sy + len * 0.5, ex, sy + len);
    dCtx.stroke();
    // 水痕底端挂着一颗晶莹垂滴
    dCtx.fillStyle = "rgba(242, 252, 255, 0.82)";
    dCtx.beginPath();
    dCtx.ellipse(ex, sy + len + 2, 2.8, 3.6, 0, 0, Math.PI * 2);
    dCtx.fill();
  }
  // 大小错落的清冷透明冷凝露珠（半透明冰蓝球体 + 深蓝底缘折射 + 顶部亮白针尖高光，特写清晰可见）
  for (let i = 0; i < 130; i++) {
    const u = dRnd();
    const vy = Math.pow(dRnd(), 0.48);
    const x = 14 + u * (dropW - 28);
    const y = 26 + vy * (dropH - 34);
    const r = 2.2 + dRnd() * (2.6 + vy * 3.4);
    // 折射底弧暗影
    dCtx.strokeStyle = "rgba(12, 38, 64, 0.50)";
    dCtx.lineWidth = 1.2;
    dCtx.beginPath();
    dCtx.arc(x, y + 0.7, r, 0.12 * Math.PI, 0.88 * Math.PI);
    dCtx.stroke();
    // 晶莹冰蓝半透明水珠体
    const dg = dCtx.createRadialGradient(x - r * 0.28, y - r * 0.30, r * 0.1, x, y, r * 1.08);
    dg.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    dg.addColorStop(0.28, "rgba(218, 244, 255, 0.62)");
    dg.addColorStop(0.75, "rgba(150, 212, 246, 0.24)");
    dg.addColorStop(1, "rgba(150, 212, 246, 0.0)");
    dCtx.fillStyle = dg;
    dCtx.beginPath();
    dCtx.ellipse(x, y, r * 0.90, r * 1.12, 0, 0, Math.PI * 2);
    dCtx.fill();
    // 顶部高亮反光月牙点
    dCtx.fillStyle = "rgba(255, 255, 255, 0.95)";
    dCtx.beginPath();
    dCtx.arc(x - r * 0.28, y - r * 0.32, Math.max(0.9, r * 0.26), 0, Math.PI * 2);
    dCtx.fill();
  }
  const dropTex = new THREE.CanvasTexture(dropCanvas);
  dropTex.colorSpace = THREE.SRGBColorSpace;
  dropTex.anisotropy = 4;
  dropTex.needsUpdate = true;
  const condensationMat = new THREE.MeshBasicMaterial({
    map: dropTex,
    color: 0xe6f6ff,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const condH = 0.50;
  const condensationMesh = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w - 0.04, condH), condensationMat);
  condensationMesh.name = "window-condensation-drops";
  condensationMesh.position.set(WIN.x, WIN.y - WIN.h / 2 + condH / 2 + 0.012, R55_WIN_REBUILD ? -2.961 : (WIN.z + 0.059));
  condensationMesh.renderOrder = 3;
  condensationMesh.userData.noBatch = true;
  out.add(condensationMesh);

  // 3. 窗外飘雪粒子（玻璃外侧 WIN.z + 0.02..0.045）
  const snowCount = 720;
  const sPos = new Float32Array(snowCount * 3);
  const sPhase = new Float32Array(snowCount);
  const sSize = new Float32Array(snowCount);
  let srng = 937;
  const rnd = () => ((srng = (srng * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < snowCount; i++) {
    sPos[i * 3] = WIN.x + (rnd() - 0.5) * (WIN.w - 0.1);
    sPos[i * 3 + 1] = WIN.y - WIN.h / 2 + rnd() * WIN.h;
    sPos[i * 3 + 2] = WIN.z + 0.018 + rnd() * 0.024;
    sPhase[i] = rnd();
    sSize[i] = 0.85 + Math.pow(rnd(), 1.6) * 2.1; // 错落细腻雪花大小，告别单一圆点
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute("aPhase", new THREE.BufferAttribute(sPhase, 1));
  sGeo.setAttribute("aSize", new THREE.BufferAttribute(sSize, 1));
  sGeo.setDrawRange(0, 420);
  const sMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uOpacity: { value: 0.72 },
      uWind: { value: 0.35 },
    },
    vertexShader: SNOW_VERT,
    fragmentShader: SNOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const snow = new THREE.Points(sGeo, sMat);
  snow.renderOrder = 3;
  snow.userData.noBatch = true;
  out.add(snow);

  // 4. 锻铁罗马杆 + 金属吊环 + 两侧自然垂坠厚麻布窗帘（R55 紧贴 2.10m 深窗套上沿、跨度 2.66m）
  const rodY = WIN.y + WIN.h / 2 + (R55_WIN_REBUILD ? 0.11 : 0.13);
  const rodZ = R55_WIN_REBUILD ? -2.74 : (WIN.z + 0.215);
  const rodW = R55_WIN_REBUILD ? 2.66 : 2.02;
  const rod = cylinder(0.016, 0.016, rodW, materials.wroughtIron, WIN.x, rodY, rodZ, 12);
  rod.rotation.z = Math.PI / 2;
  out.add(rod);
  out.add(sphere(0.032, materials.brass, WIN.x - rodW / 2 - 0.02, rodY, rodZ));
  out.add(sphere(0.032, materials.brass, WIN.x + rodW / 2 + 0.02, rodY, rodZ));

  // 吊环
  for (const side of [-1, 1]) {
    for (let r = 0; r < 5; r++) {
      const rx = WIN.x + side * (WIN.w / 2 - 0.08 + r * 0.065);
      const ring = torus(0.026, 0.004, materials.brass, rx, rodY - 0.008, rodZ, 6, 14);
      ring.rotation.y = Math.PI / 2;
      out.add(ring);
    }
  }

  const curtains = [];
  const cH = rodY - 0.06; // 垂到离地板 6 cm
  const leftOpenX = WIN.x - WIN.w / 2 - (R55_WIN_REBUILD ? 0.14 : 0.02);
  const leftClosedX = WIN.x - WIN.w * 0.24;
  const rightOpenX = WIN.x + WIN.w / 2 + (R55_WIN_REBUILD ? 0.14 : 0.02);
  const rightClosedX = WIN.x + WIN.w * 0.24;

  // 双容器深勃艮第丝绒垂褶窗帘：优先挂载 Blender 5.3 雕塑级束带垂褶窗帘 cabin_curtains.glb，保留程序化兜底
  const leftWrap = group("curtain-left-wrap");
  leftWrap.position.set(leftOpenX, 0.06, rodZ - 0.02);
  leftWrap.userData.noBatch = true;
  const leftC = createDrapedCurtain(0.46, cH, materials.curtainFabric);
  leftC.name = "curtain-left";
  const leftGlb = group("curtain-left-glb");
  leftGlb.userData.noBatch = true;
  leftGlb.userData.noLightmap = true;
  leftGlb.visible = false;
  leftWrap.add(leftC, leftGlb);
  setInteractive(leftWrap, "toggle-curtains");
  out.add(leftWrap);
  curtains.push({ mesh: leftC, wrap: leftWrap, glb: leftGlb, phase: 0.0, openX: leftOpenX, closedX: leftClosedX, side: -1 });

  const rightWrap = group("curtain-right-wrap");
  rightWrap.position.set(rightOpenX, 0.06, rodZ - 0.02);
  rightWrap.userData.noBatch = true;
  const rightC = createDrapedCurtain(0.44, cH, materials.curtainFabric);
  rightC.name = "curtain-right";
  const rightGlb = group("curtain-right-glb");
  rightGlb.userData.noBatch = true;
  rightGlb.userData.noLightmap = true;
  rightGlb.visible = false;
  rightWrap.add(rightC, rightGlb);
  setInteractive(rightWrap, "toggle-curtains");
  out.add(rightWrap);
  curtains.push({ mesh: rightC, wrap: rightWrap, glb: rightGlb, phase: 1.8, openX: rightOpenX, closedX: rightClosedX, side: 1 });

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    const enhanceVelvetGlb = (node) => {
      node.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        const mn = (o.material?.name || "").toLowerCase();
        if (mn.includes("velvet") || mn.includes("curtain")) {
          const velMat = new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            color: 0xffffff,
            normalMap: textures.linen.normalMap,
            normalScale: new THREE.Vector2(0.42, 0.42),
            roughness: 0.80,
            metalness: 0.0,
            sheen: 0.78,
            sheenRoughness: 0.58,
            sheenColor: new THREE.Color(0x9e2b36),
            side: THREE.DoubleSide,
            envMap: materials.curtainFabric.envMap || null,
            envMapIntensity: 0.22,
          });
          o.material = velMat;
        }
      });
    };
    heroAssets.bindSlot("cabin_curtains", {
      attachRoot: false,
      onLoaded: (root) => {
        if (!root) return;
        const lNode = root.getObjectByName("Curtain_Left");
        const rNode = root.getObjectByName("Curtain_Right");
        if (lNode && leftGlb.children.length === 0) {
          const cl = lNode.clone(true);
          cl.position.set(0, -0.025, 0);
          enhanceVelvetGlb(cl);
          leftGlb.add(cl);
        }
        if (rNode && rightGlb.children.length === 0) {
          const cr = rNode.clone(true);
          cr.position.set(0, -0.025, 0);
          enhanceVelvetGlb(cr);
          rightGlb.add(cr);
        }
      },
      onModeChange: (mode) => {
        const useGlb = mode === "glb" && leftGlb.children.length > 0;
        leftC.visible = !useGlb;
        rightC.visible = !useGlb;
        leftGlb.visible = useGlb;
        rightGlb.visible = useGlb;
      },
    });
  }

  let curtainsOpen = true;
  let curtainProgress = 1.0; // 1 = 完全拉开, 0 = 完全合上
  let wipeCount = 0;
  let refrostTimer = 0;
  let fireHeatLevel = 2; // 1 微火 / 2 常燃 / 3 旺火（联动加快窗霜融化与冷凝水珠）
  let meltTimer = 0;
  let meltProgress = 0.18; // 0 = 满霜, 1 = 融清

  function applyHeatMelt(amount) {
    meltProgress = Math.min(1.0, meltProgress + amount);
    // 从中央向外平滑消融冰霜（边缘仍保留自然浪漫霜边）
    const rad = frostSize * (0.28 + meltProgress * 0.24);
    stampMeltBrush(frostSize * 0.5, frostSize * 0.48, rad, Math.min(0.45, amount * 2.0));
    composeFrostCanvas();
  }

  return {
    group: out,
    windowAnchor: new THREE.Vector3(WIN.x, WIN.y, WIN.z + 0.25),
    wipeFrost(uvX, uvY) {
      const px = Math.max(0, Math.min(frostSize, uvX * frostSize));
      const py = Math.max(0, Math.min(frostSize, (1 - uvY) * frostSize));
      const now = performance.now();
      // 连贯笔刷插值：与上一落点在 240ms 内连续拖动时补点，杜绝断珠
      if (lastWipeX >= 0 && (now - lastWipeAt) < 240) {
        const dist = Math.hypot(px - lastWipeX, py - lastWipeY);
        const steps = Math.min(14, Math.max(1, Math.ceil(dist / 14)));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          stampMeltBrush(lastWipeX + (px - lastWipeX) * t, lastWipeY + (py - lastWipeY) * t, 42, 0.86);
        }
      } else {
        stampMeltBrush(px, py, 44, 0.94);
      }
      if (wipeCount % 2 === 0) spawnMeltDrop(px, py);
      lastWipeX = px;
      lastWipeY = py;
      lastWipeAt = now;
      sinceLastWipe = 0;
      composeFrostCanvas();
      wipeCount += 1;
      meltProgress = Math.min(1.0, meltProgress + 0.055);
      return wipeCount;
    },
    endWipeStroke() {
      lastWipeX = -1;
      lastWipeY = -1;
    },
    setFireHeat(level, pulse = false) {
      fireHeatLevel = Math.max(1, Math.min(3, Math.round(level)));
      // 添柴瞬间热浪扑面，立即推进一次明显融霜
      if (pulse) applyHeatMelt(fireHeatLevel === 3 ? 0.16 : 0.08);
    },
    getFrostMetrics() {
      let liveDrops = 0;
      for (let i = 0; i < MAX_LIVE_DROPS; i++) if (ldActive[i]) liveDrops++;
      return {
        fireHeatLevel,
        meltProgress: +meltProgress.toFixed(3),
        frostOpacity: +dynamicFrostMat.opacity.toFixed(3),
        condensationOpacity: +condensationMat.opacity.toFixed(3),
        wipeCount,
        liveDrops,
        sinceLastWipe: +sinceLastWipe.toFixed(2),
        refrostEventCount,
      };
    },
    setCurtainsOpen(open) {
      curtainsOpen = !!open;
    },
    getCurtainsOpen() {
      return curtainsOpen;
    },
    getCurtainProgress() {
      return curtainProgress;
    },
    setSnowDensity(high) {
      sGeo.setDrawRange(0, high ? snowCount : 420);
      sMat.uniforms.uOpacity.value = high ? 0.92 : 0.72;
    },
    setPixelRatio(pr) {
      sMat.uniforms.uPixelRatio.value = pr;
    },
    setDaylight(v) {
      skyMat.uniforms.uDaylight.value = v;
    },
    update(dt, elapsed, windInfo) {
      const wStr = windInfo ? Math.min(3.5, Math.max(0.08, windInfo.wind + (windInfo.gust || 0))) : 0.35;
      skyMat.uniforms.uTime.value = elapsed;
      sMat.uniforms.uTime.value = elapsed;
      sMat.uniforms.uWind.value = wStr;

      // 窗帘平滑拉合动画
      const targetOpen = curtainsOpen ? 1.0 : 0.0;
      curtainProgress += (targetOpen - curtainProgress) * Math.min(1, dt * 4.2);

      // 实时下滑融霜微水珠更新（零 GC，≤24 滴）
      let anyDropMoved = false;
      for (let i = 0; i < MAX_LIVE_DROPS; i++) {
        if (!ldActive[i]) continue;
        ldLife[i] -= dt;
        ldY[i] += ldVy[i] * dt;
        ldVy[i] = Math.min(82, ldVy[i] + 24 * dt);
        anyDropMoved = true;
        if (ldLife[i] <= 0 || ldY[i] >= frostSize - 4) {
          ldActive[i] = 0;
        }
      }
      if (anyDropMoved) frostDirty = true;

      // LeiBox 冰霜机制：移开指针 2.4s 后从边缘沿分形晶格缓慢重新凝结（与壁炉 1-3 档火候物理联动）
      sinceLastWipe += dt;
      if (hasActiveMelt && sinceLastWipe > 2.4 && isLeibox2On()) {
        refrostPulseTimer += dt;
        const refrostInterval = fireHeatLevel === 1 ? 0.42 : (fireHeatLevel === 2 ? 0.72 : 1.35);
        if (refrostPulseTimer >= refrostInterval) {
          refrostPulseTimer = 0;
          refrostEventCount += 1;
          const decayAlpha = fireHeatLevel === 1 ? 0.055 : (fireHeatLevel === 2 ? 0.032 : 0.016);
          mmCtx.save();
          mmCtx.globalCompositeOperation = "destination-out";
          mmCtx.fillStyle = `rgba(0,0,0,${decayAlpha})`;
          mmCtx.fillRect(0, 0, frostSize, frostSize);
          mmCtx.restore();
          meltProgress = Math.max(0.08, meltProgress - decayAlpha * 0.45);
          frostDirty = true;
        }
      }

      // 旺火壁炉慢速热融联动（与用户手擦凝结自然平衡）
      if (fireHeatLevel >= 3) {
        meltTimer += dt;
        if (meltTimer >= 1.4) {
          meltTimer = 0;
          applyHeatMelt(0.032);
        }
      } else if (fireHeatLevel === 1) {
        refrostTimer += dt;
        if (refrostTimer >= 2.2) {
          refrostTimer = 0;
          meltProgress = Math.max(0.0, meltProgress - 0.02);
        }
      }

      if (frostDirty) {
        composeFrostCanvas();
      }
      const targetFrostOp = Math.max(0.42, 0.88 - meltProgress * 0.34);
      dynamicFrostMat.opacity += (targetFrostOp - dynamicFrostMat.opacity) * Math.min(1, dt * 2.4);
      const targetCondOp = Math.min(0.94, 0.50 + meltProgress * 0.32 + (fireHeatLevel === 3 ? 0.14 : 0));
      condensationMat.opacity += (targetCondOp - condensationMat.opacity) * Math.min(1, dt * 2.4);

      const amp = 0.006 + Math.min(wStr, 2.5) * 0.010;
      for (const { mesh, wrap, glb, phase, openX, closedX } of curtains) {
        wrap.position.x = closedX + (openX - closedX) * curtainProgress;
        const sxCurtain = 1.68 - 0.68 * curtainProgress;
        if (glb && glb.visible) {
          glb.scale.set(sxCurtain, 1.0, 1.0);
          // 柔和微风轻微摇曳（零每帧顶点遍历，性能更高）
          glb.rotation.y = Math.sin(elapsed * 1.15 + phase) * amp * 1.4;
          glb.rotation.x = Math.cos(elapsed * 0.85 + phase) * amp * 0.55;
        } else {
          mesh.scale.x = 1.84 - 0.84 * curtainProgress;
          const pos = mesh.geometry.attributes.position;
          const base = mesh.userData.curtainBase;
          const h = mesh.userData.curtainHeight;
          for (let i = 0; i < pos.count; i++) {
            const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
            const drop = Math.max(0, Math.min(1, 1 - by / h));
            const flex = drop * drop;
            const sx = Math.sin(elapsed * 1.25 + by * 1.6 + phase) * amp * flex;
            const sz = (Math.sin(elapsed * 1.6 + bx * 4.2 + by * 1.3 + phase) * 0.5 + 0.5) * amp * 1.15 * flex;
            pos.setXYZ(i, bx + sx, by, Math.max(0.0, bz + sz));
          }
          pos.needsUpdate = true;
        }
      }
    },
  };
}
