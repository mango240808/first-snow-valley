// 河心小岛互动粒子圣诞树核心模块（完整移植自 Soft1919/gesture-christmas-tree）
// 含：5.2 万粒子螺旋聚散树 + 树皮粒子 + 520 闪烁彩灯 + 双螺旋彗星光带 + 树顶发光大星星
//   + 实例化彩球/拐杖糖/小金星/散开礼盒 + 12 个带蝴蝶结与接触阴影的树下礼盒
import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { ISLAND_THEMES } from './island-themes.js';
import { createNebulaMorphLibrary, NEBULA_SHAPES, NEBULA_SHAPE_IDS, NEBULA_SHAPE_MAP } from './nebula-morph.js';

export const TREE = { bottom: 1.15, top: 13.2, radius: 5.4, starY: 13.95 };
const TIERS = 7;
const SOFT_EDGE = true;

// ── Patch 1: 双模式程序化星云纹理（高锐度十字星芒 4-Point Starburst + 多倍频 FBM 软雾斑）──
let _starburstTexCache = null;
let _nebulaPuffTexCache = null;

function _hash2D(ix, iy) {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function _valueNoise2D(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = _hash2D(ix, iy);
  const b = _hash2D(ix + 1, iy);
  const c = _hash2D(ix, iy + 1);
  const d = _hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function _fbm2D(x, y) {
  let v = 0, amp = 0.52, freq = 1.0;
  for (let o = 0; o < 4; o++) {
    v += amp * _valueNoise2D(x * freq + o * 13.7, y * freq - o * 9.3);
    freq *= 2.04;
    amp *= 0.48;
  }
  return v;
}

// 纹理 A：R=柔和星核晕, G=高锐度十字星芒(4-Point Starburst), B=高能中心锐点
function getStarburstTexture() {
  if (_starburstTexCache) return _starburstTexCache;
  const S = 96;
  const data = new Uint8Array(S * S * 4);
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const x = ((px + 0.5) / S - 0.5) * 2.0;
      const y = ((py + 0.5) / S - 0.5) * 2.0;
      const r2 = x * x + y * y;
      const r = Math.sqrt(r2);
      const edgeFade = Math.max(0, 1 - Math.pow(Math.min(1, r), 3.0));
      // 柔和核心与外晕
      const core = Math.exp(-r2 * 16.0);
      const halo = Math.exp(-r2 * 4.4) * 0.42 * Math.max(0, 1 - r);
      // 高锐度 4-Point 十字星芒 + 轻微 45° 副芒
      const ax = Math.abs(x), ay = Math.abs(y);
      const spikeH = Math.exp(-ay * 28.0) * Math.exp(-ax * 3.1);
      const spikeV = Math.exp(-ax * 28.0) * Math.exp(-ay * 3.1);
      const d1 = Math.abs(x + y) * 0.70710678;
      const d2 = Math.abs(x - y) * 0.70710678;
      const diag = (Math.exp(-d1 * 34.0) * Math.exp(-d2 * 5.8) + Math.exp(-d2 * 34.0) * Math.exp(-d1 * 5.8)) * 0.24;
      const starburst = Math.min(1.0, (spikeH + spikeV + diag) * edgeFade);
      const pinpoint = Math.exp(-r2 * 46.0);
      const idx = (py * S + px) * 4;
      data[idx]     = Math.min(255, Math.round(Math.min(1.0, (core + halo) * edgeFade) * 255));
      data[idx + 1] = Math.min(255, Math.round(starburst * 255));
      data[idx + 2] = Math.min(255, Math.round(Math.min(1.0, pinpoint) * 255));
      data[idx + 3] = Math.min(255, Math.round(Math.min(1.0, Math.max(core + halo, starburst) * edgeFade) * 255));
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _starburstTexCache = tex;
  return tex;
}

// 纹理 B：有机多倍频 FBM 软雾斑（Procedural Nebula Puff）
function getNebulaPuffTexture() {
  if (_nebulaPuffTexCache) return _nebulaPuffTexCache;
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const x = ((px + 0.5) / S - 0.5) * 2.0;
      const y = ((py + 0.5) / S - 0.5) * 2.0;
      const r2 = x * x + y * y;
      let val = 0;
      let wisp = 0;
      if (r2 < 1.0) {
        const radial = Math.pow(1.0 - r2, 1.95);
        const core = Math.exp(-r2 * 3.4);
        const n1 = _fbm2D(x * 2.4 + 4.1, y * 2.4 + 2.7);
        const n2 = _fbm2D(x * 4.2 - n1 * 1.4, y * 4.2 + n1 * 1.3);
        const organic = 0.42 + 0.78 * n1 * (0.65 + 0.55 * n2);
        val = Math.min(1.0, (core * 0.55 + radial * 0.68) * organic);
        wisp = Math.min(1.0, radial * Math.pow(n2, 1.25) * 1.2);
      }
      const idx = (py * S + px) * 4;
      const bVal = Math.min(255, Math.round(val * 255));
      const bWisp = Math.min(255, Math.round(wisp * 255));
      data[idx]     = bVal;
      data[idx + 1] = bWisp;
      data[idx + 2] = bVal;
      data[idx + 3] = bVal;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _nebulaPuffTexCache = tex;
  return tex;
}

function createRandom(seed = 2024) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 零外部依赖圆角盒几何（等价替代 RoundedBoxGeometry，适配离线 r0.170）
function createRoundedBoxGeometry(width, height, depth, segments = 2, radius = 0.035) {
  const r = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  const seg = Math.max(1, segments * 2);
  const geo = new THREE.BoxGeometry(width, height, depth, seg, seg, seg);
  const pos = geo.attributes.position;
  const hx = width * 0.5 - r;
  const hy = height * 0.5 - r;
  const hz = depth * 0.5 - r;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    c.set(
      Math.max(-hx, Math.min(hx, v.x)),
      Math.max(-hy, Math.min(hy, v.y)),
      Math.max(-hz, Math.min(hz, v.z)),
    );
    v.sub(c);
    const len = v.length();
    if (len > 1e-6) {
      v.multiplyScalar(r / len).add(c);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function envelope(t) {
  const u = (t * TIERS) % 1;
  const tier = 0.8 + 0.2 * (1 - u);
  return TREE.radius * Math.pow(1 - t, 0.92) * tier + 0.12;
}

const MORPH_GLSL = /* glsl */ `
uniform float uForm;
uniform float uTime;
attribute vec3 aScatter;
attribute float aDelay;
varying float vE;
vec3 morph(vec3 tp, vec3 sp, float seed) {
  float e = uForm * uForm * (3.0 - 2.0 * uForm);
  vE = e;
  float rT = length(tp.xz); float aT = atan(tp.z, tp.x);
  float rS = length(sp.xz); float aS = atan(sp.z, sp.x);
  // 星云差速旋涡流场：内圈快、外圈慢，在散开与过渡时形成真实宇宙螺旋星云
  float vortexRate = 0.56 / (1.0 + rS * 0.13);
  float swirlA = uTime * vortexRate * (1.0 - e);
  float d = mod(aT - aS + 3.14159265, 6.2831853) - 3.14159265;
  float a = aS + swirlA + d * e + (1.0 - e) * e * 2.6;
  float r = mix(rS, rT, e);
  float bob = sin(uTime * 0.52 + seed * 20.0 + rS * 0.25) * 0.52 * (1.0 - e);
  float y = mix(sp.y, tp.y, e) + sin(e * 3.14159) * 0.65 + bob;
  vec3 p3 = vec3(cos(a) * r, y, sin(a) * r);
  float sway = e * (tp.y / 13.0) * 0.035;
  p3.x += sin(uTime * 1.1 + tp.y * 0.5 + rT) * sway;
  p3.z += cos(uTime * 0.9 + tp.y * 0.4) * sway;
  return p3;
}
`;

function morphCPU(out, tp, sp, seed, form, time) {
  const e = form * form * (3 - 2 * form);
  const rT = Math.hypot(tp.x, tp.z), aT = Math.atan2(tp.z, tp.x);
  const rS = Math.hypot(sp.x, sp.z), aS = Math.atan2(sp.z, sp.x);
  const vortexRate = 0.56 / (1.0 + rS * 0.13);
  const swirlA = time * vortexRate * (1.0 - e);
  let d = aT - aS + Math.PI;
  d = d - Math.floor(d / (Math.PI * 2)) * Math.PI * 2 - Math.PI;
  const a = aS + swirlA + d * e + (1 - e) * e * 2.6;
  const r = rS + (rT - rS) * e;
  const bob = Math.sin(time * 0.52 + seed * 20 + rS * 0.25) * 0.52 * (1 - e);
  const y = sp.y + (tp.y - sp.y) * e + Math.sin(e * Math.PI) * 0.65 + bob;
  out.set(Math.cos(a) * r, y, Math.sin(a) * r);
  return e;
}

// 散开星云位置：环绕河心小岛平台的立体星云（保证实体道具与粒子不钻入木板与水面下方）
function scatterPoint(rand, out, maxR = 24) {
  const u = rand() * 2 - 1;
  const th = rand() * Math.PI * 2;
  const k = Math.sqrt(1 - u * u);
  let rad;
  if (rand() < 0.24) rad = 2.0 + 7.5 * Math.pow(rand(), 0.8);
  else rad = 5.5 + (maxR - 5.5) * Math.pow(rand(), 0.72);
  rad = Math.min(rad, maxR);
  const x = Math.cos(th) * k * rad;
  const z = Math.sin(th) * k * rad;
  let y = 7.4 + u * rad * 0.62;
  if (y < 1.1) y = 1.1 + Math.abs(y - 1.1) * 0.35;
  return out.set(x, y, z);
}

function buildBranches(rand) {
  const branches = [];
  const WHORLS = 46;
  for (let w = 0; w < WHORLS; w++) {
    const t = (w + rand() * 0.6) / WHORLS;
    const y = TREE.bottom + t * (TREE.top - TREE.bottom);
    const R = envelope(t);
    const nb = Math.round(5 + 11 * (1 - t));
    const off = rand() * Math.PI * 2;
    for (let b = 0; b < nb; b++) {
      const ang = off + (b / nb) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const g = rand();
      const len = R * (g < 0.1 ? 0.55 + rand() * 0.2 : g > 0.9 ? 1.02 + rand() * 0.14 : 0.74 + rand() * 0.3);
      branches.push({ t, y, ang, len, droop: 0.18 + 0.25 * (1 - t) + rand() * 0.08 });
    }
  }
  return branches;
}

function branchPoint(br, s, out) {
  const r = 0.12 + s * br.len;
  const y = br.y + s * br.len * 0.32 - s * s * br.len * br.droop;
  return out.set(Math.cos(br.ang) * r, y, Math.sin(br.ang) * r);
}

function createFoliage(rand, branches, pxScale, scale, lowSpec = false) {
  const COUNT = lowSpec ? 32000 : 52000;
  const sizeBoost = lowSpec ? 1.14 : 1.0;
  const pos = new Float32Array(COUNT * 3);
  const sc = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const size = new Float32Array(COUNT);
  const delay = new Float32Array(COUNT);
  const glow = new Float32Array(COUNT);
  const normal = new Float32Array(COUNT * 3);
  const totalLen = branches.reduce((s, b) => s + b.len, 0);
  const v = new THREE.Vector3(), tmp = new THREE.Vector3();
  const dark = new THREE.Color(0.008, 0.038, 0.020);
  const mid = new THREE.Color(0.028, 0.138, 0.062);
  const tip = new THREE.Color(0.105, 0.325, 0.142);
  const snow = new THREE.Color(0.82, 0.90, 0.98);
  const c = new THREE.Color();
  let i = 0;
  for (const br of branches) {
    const n = Math.round((br.len / totalLen) * COUNT * 0.85);
    for (let k = 0; k < n && i < COUNT; k++, i++) {
      const s = Math.pow(rand(), 0.6);
      branchPoint(br, s, v);
      const spread = 0.12 + 0.34 * s;
      const ang = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * spread;
      tmp.set(-Math.sin(br.ang), 0, Math.cos(br.ang));
      v.addScaledVector(tmp, Math.cos(ang) * rr);
      v.y += Math.sin(ang) * rr * 0.6;
      const i3 = i * 3;
      pos[i3] = v.x; pos[i3 + 1] = v.y; pos[i3 + 2] = v.z;
      const outer = s;
      c.copy(dark).lerp(mid, Math.min(1, outer * 1.4)).lerp(tip, Math.max(0, outer - 0.55) * 1.6);
      c.multiplyScalar(0.82 + rand() * 0.42);
      c.offsetHSL((rand() - 0.5) * 0.03, 0, 0);
      if (s > 0.55 && Math.sin(ang) > 0.5 && rand() < 0.08 + br.t * 0.06) c.copy(snow).multiplyScalar(0.48 + rand() * 0.25);
      col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
      size[i] = (0.055 + rand() * 0.06) * scale * sizeBoost;
      const h = Math.hypot(v.x, v.z) + 1e-4;
      normal[i3] = v.x / h; normal[i3 + 1] = 0.35; normal[i3 + 2] = v.z / h;
      scatterPoint(rand, tmp, 22);
      sc[i3] = tmp.x; sc[i3 + 1] = tmp.y; sc[i3 + 2] = tmp.z;
      delay[i] = br.t * 0.75 + rand() * 0.25;
      glow[i] = rand() < 0.09 ? 1.0 + rand() * 1.2 : 0.08 + rand() * 0.22;
    }
  }
  const TRUNK_N = lowSpec ? 1800 : 3000;
  const STRAY_N = SOFT_EDGE ? (lowSpec ? 1500 : 2600) : 0;
  for (; i < COUNT - TRUNK_N - STRAY_N; i++) {
    const t = rand();
    const y = TREE.bottom + t * (TREE.top - TREE.bottom);
    const r = rand() * envelope(t) * 0.55;
    const a = rand() * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const i3 = i * 3;
    pos[i3] = ca * r; pos[i3 + 1] = y; pos[i3 + 2] = sa * r;
    c.copy(dark).multiplyScalar(0.65 + rand() * 0.5);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    size[i] = (0.1 + rand() * 0.08) * scale * sizeBoost;
    normal[i3] = ca; normal[i3 + 1] = 0.3; normal[i3 + 2] = sa;
    scatterPoint(rand, tmp, 22);
    sc[i3] = tmp.x; sc[i3 + 1] = tmp.y; sc[i3 + 2] = tmp.z;
    delay[i] = t * 0.75 + rand() * 0.25;
    glow[i] = 0.15 + rand() * 0.3;
  }
  for (let k = 0; k < STRAY_N; k++, i++) {
    const t = Math.pow(rand(), 0.85) * 0.97;
    const y = TREE.bottom + t * (TREE.top - TREE.bottom) + (rand() - 0.5) * 0.4;
    const out = Math.pow(rand(), 2.2);
    const r = envelope(t) * (0.96 + out * 0.2);
    const a = rand() * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const i3 = i * 3;
    pos[i3] = ca * r; pos[i3 + 1] = y - out * 0.25; pos[i3 + 2] = sa * r;
    c.copy(mid).lerp(tip, rand() * 0.6).multiplyScalar(0.75 - out * 0.35 + rand() * 0.2);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    size[i] = (0.045 + rand() * 0.04) * (1 - out * 0.4) * scale * sizeBoost;
    normal[i3] = ca; normal[i3 + 1] = 0.35; normal[i3 + 2] = sa;
    scatterPoint(rand, tmp, 22);
    sc[i3] = tmp.x; sc[i3 + 1] = tmp.y; sc[i3 + 2] = tmp.z;
    delay[i] = rand();
    glow[i] = rand() < 0.08 ? 1.0 + rand() * 1.2 : 0.06 + rand() * 0.2;
  }
  // 树皮粒子：扎根至中央泥土树池表面
  const bark = new THREE.Color(0.085, 0.048, 0.026);
  for (; i < COUNT; i++) {
    const h = rand();
    const y = 0.42 + h * 2.15;
    const r = (0.50 - 0.18 * h) * (0.92 + rand() * 0.1);
    const a = rand() * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const i3 = i * 3;
    pos[i3] = ca * r; pos[i3 + 1] = y; pos[i3 + 2] = sa * r;
    c.copy(bark).multiplyScalar(0.72 + rand() * 0.68);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    size[i] = (0.07 + rand() * 0.05) * scale * sizeBoost;
    normal[i3] = ca; normal[i3 + 1] = 0.0; normal[i3 + 2] = sa;
    scatterPoint(rand, tmp, 22);
    sc[i3] = tmp.x; sc[i3 + 1] = tmp.y; sc[i3 + 2] = tmp.z;
    delay[i] = h * 0.15 + rand() * 0.1;
    glow[i] = 0.06 + rand() * 0.15;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aScatter', new THREE.BufferAttribute(sc, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));
  g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  g.setAttribute('aNormal', new THREE.BufferAttribute(normal, 3));

  // Module A：GPU 双缓冲星云形态变形属性（零每帧 CPU 粒子遍历，与星云变形层共享同一 BufferGeometry）
  const morphLib = createNebulaMorphLibrary(COUNT);
  const initSwarm = morphLib.getShape('swarm');
  const targetPosA = new Float32Array(initSwarm.pos);
  const targetPosB = new Float32Array(initSwarm.pos);
  const targetColA = new Float32Array(initSwarm.col);
  const targetColB = new Float32Array(initSwarm.col);
  const morphSeed  = morphLib.createMorphSeedAttribute();

  const attrPosA = new THREE.BufferAttribute(targetPosA, 3);
  const attrPosB = new THREE.BufferAttribute(targetPosB, 3);
  const attrColA = new THREE.BufferAttribute(targetColA, 3);
  const attrColB = new THREE.BufferAttribute(targetColB, 3);
  attrPosA.setUsage(THREE.DynamicDrawUsage);
  attrPosB.setUsage(THREE.DynamicDrawUsage);
  attrColA.setUsage(THREE.DynamicDrawUsage);
  attrColB.setUsage(THREE.DynamicDrawUsage);

  g.setAttribute('aTargetPosA', attrPosA);
  g.setAttribute('aTargetPosB', attrPosB);
  g.setAttribute('aTargetColA', attrColA);
  g.setAttribute('aTargetColB', attrColB);
  g.setAttribute('aMorphSeed', new THREE.BufferAttribute(morphSeed, 4));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uForm: { value: 1 }, uTime: { value: 0 }, uPx: pxScale,
      uDensity: { value: 1.0 },
      uDaylight: { value: 0 },
      uAuroraMix: { value: 1.0 },
      uDust: { value: new THREE.Color('#ffd28a') },
      uKeyDir: { value: new THREE.Vector3(0.55, 0.45, 0.7).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.5, 0.33, -1).normalize() },
    },
    vertexShader: /* glsl */ `
      ${MORPH_GLSL}
      attribute vec3 aColor; attribute float aSize; attribute float aGlow; attribute vec3 aNormal;
      uniform float uPx; uniform float uDensity; uniform float uDaylight; uniform float uAuroraMix; uniform vec3 uDust; uniform vec3 uKeyDir; uniform vec3 uMoonDir;
      varying vec3 vColor;
      varying float vStar;
      varying float vForm;
      void main() {
        if (uDensity < 0.999 && fract(aDelay * 47.31) > uDensity) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vForm = 0.0;
          return;
        }
        vec3 p = morph(position, aScatter, aDelay);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vec3 N = normalize(mat3(modelMatrix) * aNormal);
        float key = max(dot(N, uKeyDir), 0.0);
        float rim = pow(max(dot(N, uMoonDir), 0.0), 2.2);
        float y01 = clamp((position.y - 1.0) / 12.0, 0.0, 1.0);
        float dayMul = mix(1.0, 1.35, uDaylight);
        // 提高树冠明暗与高光对比度：压深背光阴影、拉亮迎光针叶与月光轮廓边
        float tipGlint = smoothstep(0.65, 1.45, aGlow) * 0.42;
        vec3 lit = aColor * (0.36 + key * 1.48 + y01 * 0.22 + tipGlint) * dayMul + vec3(0.09, 0.14, 0.24) * rim * 1.05;
        lit += vec3(0.12, 0.064, 0.018) * pow(1.0 - y01, 2.8) * (1.0 - uDaylight * 0.55);
        // ⑦ LeiBox 灵感：零增粒子冬夜极光光谱流动（青绿->冰青->微紫沿针叶梢轻拂，绝不掩盖暖金主调）
        float nightW = (1.0 - uDaylight) * uAuroraMix;
        if (nightW > 0.02) {
          float ang = atan(position.z, position.x);
          float aurWave = 0.5 + 0.5 * sin(ang * 2.0 + y01 * 6.5 - uTime * 0.85);
          float aurBand = pow(aurWave, 2.4) * smoothstep(0.18, 0.92, y01) * (0.45 + 0.55 * rim);
          vec3 aurSpec = mix(vec3(0.18, 0.92, 0.62), vec3(0.14, 0.72, 0.92), smoothstep(0.2, 0.72, y01));
          aurSpec = mix(aurSpec, vec3(0.58, 0.30, 0.82), smoothstep(0.68, 1.0, y01));
          lit += aurSpec * aurBand * 0.19 * nightW;
        }
        // 散开星云态：克制优雅的蓝紫 / 暖金 / 星云粉柔光星尘，彻底杜绝过曝死白与硬边纸屑噪点
        float pick = fract(aDelay * 91.7);
        vec3 nebBlue = vec3(0.38, 0.62, 1.0);
        vec3 nebPink = vec3(0.88, 0.44, 0.82);
        vec3 tone = pick < 0.42 ? uDust : pick < 0.68 ? nebBlue : pick < 0.86 ? nebPink : vec3(1.0, 0.92, 0.78);
        float bright = (0.18 + aGlow * 0.24) * (pick < 0.16 ? 1.55 : 0.78) * mix(1.0, 0.55, uDaylight);
        vec3 dust = tone * bright * (0.65 + 0.35 * sin(uTime * (1.6 + pick * 2.2) + aDelay * 40.0));
        vColor = mix(dust, lit, vE);
        vStar = (1.0 - vE) * step(0.84, pick);
        vForm = vE;
        float sz = aSize;
        float zDist = max(-mv.z, 0.8);
        // 不透明深度松针仅用于成型树态；散开星云态平滑收缩至 0 退场，彻底由纯 Additive 星云与星尘层接管（杜绝一切黑点/N8AO 黑斑）
        float treeVis = smoothstep(0.18, 0.62, vE);
        float densBoost = mix(1.0, 1.24, 1.0 - uDensity);
        gl_PointSize = clamp(sz * densBoost * uPx / zDist, 1.0, 22.0) * treeVis;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vStar;
      varying float vForm;
      void main() {
        if (vForm < 0.16) discard;
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        if (d > 0.5) discard;
        float core = pow(clamp(1.0 - d * 1.14, 0.0, 1.0), 0.72);
        vec3 colC = pow(max(vColor, vec3(0.0005)), vec3(1.10)) * 1.24;
        gl_FragColor = vec4(colC * (0.28 + 0.78 * core), 1.0);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;

  // 共享同一 5.2 万粒子 BufferGeometry 的纯 AdditiveBlending GPU 鸟群流场 + 7 态星云变形层
  // （0 显存翻倍、0 N8AO 深度黑斑、线性 HDR Overdrive 1.6~2.8 + 4-Point 十字星芒 + 抗雾衰减 fogFactor *= 0.2）
  const starburstTex = getStarburstTexture();
  const morphMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uForm:        { value: 1 },
      uTime:        { value: 0 },
      uPx:          pxScale,
      uDensity:     { value: 1.0 },
      uDaylight:    { value: 0 },
      uScale:       { value: scale },
      uMorphT:      { value: 1 },
      uSwarmWeight: { value: 1 },
      uHeartWeight: { value: 0 },
      uShyWeight:   { value: 0 },
      uFocusDim:    { value: 0 },
      uThemeTint:   { value: new THREE.Color('#ffd28a') },
      uStarTex:     { value: starburstTex },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTargetPosA;
      attribute vec3 aTargetPosB;
      attribute vec3 aTargetColA;
      attribute vec3 aTargetColB;
      attribute vec4 aMorphSeed;
      attribute float aSize;
      attribute float aGlow;
      attribute float aDelay;

      uniform float uForm;
      uniform float uTime;
      uniform float uPx;
      uniform float uDensity;
      uniform float uDaylight;
      uniform float uScale;
      uniform float uMorphT;
      uniform float uSwarmWeight;
      uniform float uHeartWeight;
      uniform float uShyWeight;
      uniform float uFocusDim;
      uniform vec3  uThemeTint;

      varying vec3  vColor;
      varying float vAlpha;
      varying float vStar;
      varying float vHdrBoost;
      varying vec2  vVelDir;
      varying float vStreak;

      // 解析近似 3D Curl Noise 旋度场（∇ × ψ）：由 3 通道平滑相位势函数直接求解析偏导，零采样循环
      vec3 curlNoise3D(vec3 p, float t) {
        vec3 q1 = p * 0.21 + vec3(t * 0.36, -t * 0.24, t * 0.28);
        vec3 q2 = p * 0.37 + vec3(-t * 0.28, t * 0.31, -t * 0.22);
        float dPz_dy = -0.21 * sin(q1.x) * sin(q1.y) + 0.185 * cos(q2.y);
        float dPy_dz =  0.21 * cos(q1.z) * cos(q1.x);
        float dPx_dz = -0.21 * sin(q1.y) * sin(q1.z) + 0.185 * cos(q2.z);
        float dPz_dx =  0.21 * cos(q1.x) * cos(q1.y);
        float dPy_dx = -0.21 * sin(q1.z) * sin(q1.x) + 0.185 * cos(q2.x);
        float dPx_dy =  0.21 * cos(q1.y) * cos(q1.z);
        return vec3(dPz_dy - dPy_dz, dPx_dz - dPz_dx, dPy_dx - dPx_dy);
      }

      // GPU 三股交错领航流（Multi-Lane Orbital Ribbons）+ 3D Curl 涡流扰动 + 切向速度矢量
      void evalMurmuration(vec3 baseP, vec4 seed, float t, out vec3 outPos, out float speedMag, out vec3 velVec) {
        float lane = seed.y; // 0 / 1 / 2
        float lanePhase = lane * 2.0943951;
        float r0 = max(length(baseP.xz), 4.2);
        float a0 = atan(baseP.z, baseP.x);
        float dirSign = (lane > 0.5 && lane < 1.5) ? -1.0 : 1.0;
        float angVel = dirSign * (0.48 + 0.12 * lane) / (0.85 + r0 * 0.055);
        float ang = a0 + t * angVel;

        // 3D 利萨如/螺旋环轨：保持清晰的三股交错丝带弧度
        float ribWave = sin(ang * 2.0 + t * (0.55 + lane * 0.14) + lanePhase);
        float ribWave2 = cos(ang * 3.0 - t * 0.42 + seed.z * 0.25);
        float rad = max(5.0, r0 + ribWave * (1.25 + 0.35 * lane) + ribWave2 * 0.42);
        float tiltY = sin(ang + t * 0.34 + lanePhase) * (2.2 + lane * 0.55)
                    + cos(ang * 2.0 - t * 0.48 + lanePhase) * 0.85;
        vec3 orbital = vec3(cos(ang) * rad, max(5.6, baseP.y + tiltY * 0.48), sin(ang) * rad);

        // 叠加适度解析 3D Curl 涡流场，保留三股鸟群流线轮廓同时富有翻卷律动
        vec3 curl = curlNoise3D(orbital, t + lane * 1.7);
        outPos = orbital + curl * (1.55 + 0.55 * seed.w);
        outPos.y = max(5.4, outPos.y); // 高悬于木拱门横梁上方，不压地景

        // 切向速度矢量与模长（用于调制星芒尺寸、拉丝方向与 HDR 尾辉）
        float tanSpd = abs(angVel) * rad;
        vec3 tangent = vec3(-sin(ang) * dirSign, cos(ang + t * 0.34 + lanePhase) * 0.28, cos(ang) * dirSign);
        velVec = normalize(tangent + curl * 0.35 + vec3(1e-4, 0.0, 0.0));
        speedMag = clamp((tanSpd + length(curl) * 3.4) * 0.18, 0.25, 1.75);
      }

      void main() {
        float formE = uForm * uForm * (3.0 - 2.0 * uForm);
        float nebulaVis = 1.0 - smoothstep(0.14, 0.72, formE);
        if (nebulaVis < 0.004 || (uDensity < 0.999 && fract(aDelay * 47.31) > uDensity)) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vColor = vec3(0.0);
          vStar = 0.0;
          vHdrBoost = 1.0;
          vVelDir = vec2(1.0, 0.0);
          vStreak = 0.0;
          return;
        }

        // 1) 鸟群波浪式飞迁过渡（Staggered Arc Morph Kinematics）
        float staggerStart = aMorphSeed.x * 0.42;
        float localT = smoothstep(staggerStart, staggerStart + 0.58, uMorphT);
        float sT = localT * localT * localT * (localT * (localT * 6.0 - 15.0) + 10.0);
        float flyArc = sin(localT * 3.14159265);

        vec3 baseMorphPos = mix(aTargetPosA, aTargetPosB, sT);
        vec3 baseMorphCol = mix(aTargetColA, aTargetColB, sT);

        // 飞行中段垂直弧线拱起 + 放大 Curl 涡流，呈现发光鸟群分波次翻飞列队
        if (flyArc > 0.001) {
          vec3 dAB = aTargetPosB - aTargetPosA;
          vec3 perp = normalize(cross(dAB + vec3(0.01, 0.15, 0.02), vec3(0.0, 1.0, 0.0)) + vec3(0.001, 0.0, 0.0));
          float sideSign = (aMorphSeed.y > 0.5 && aMorphSeed.y < 1.5) ? -1.0 : 1.0;
          vec3 arcCurl = curlNoise3D(baseMorphPos * 0.9, uTime * 1.4 + aMorphSeed.z);
          baseMorphPos += (perp * sideSign * (2.6 * aMorphSeed.w) + vec3(0.0, 2.1 * aMorphSeed.w, 0.0) + arcCurl * 4.5) * flyArc;
        }

        // 2) 鸟群环绕流场混合
        vec3 swarmPos;
        float speedMag;
        vec3 swarmVel;
        evalMurmuration(baseMorphPos, aMorphSeed, uTime, swarmPos, speedMag, swarmVel);
        vec3 nebulaPos = mix(baseMorphPos, swarmPos, uSwarmWeight);

        // 3) 具象雕塑专属生命微动（72 BPM 双峰心跳 / 害羞娇羞左右微晃 + 腮红呼吸 + 小爱心浮荡）
        float sculptWeight = 1.0 - uSwarmWeight;
        if (sculptWeight > 0.01) {
          float breathe = sin(uTime * 1.45 + aMorphSeed.z) * 0.075 * sculptWeight * (1.0 - flyArc);
          nebulaPos.y += breathe;

          if (uHeartWeight > 0.01) {
            float beatPh = fract(uTime * 1.2) * 6.2831853;
            float b1 = pow(max(sin(beatPh), 0.0), 6.0);
            float b2 = pow(max(sin(beatPh - 0.58), 0.0), 8.0) * 0.58;
            float heartScale = 1.0 + (b1 + b2) * 0.095 * uHeartWeight;
            vec3 hc = vec3(0.0, 12.2, 0.0);
            nebulaPos = hc + (nebulaPos - hc) * heartScale;
          }

          if (uShyWeight > 0.01) {
            vec3 sc = vec3(0.0, 12.5, 0.0);
            vec3 rel = nebulaPos - sc;
            float shrink = 1.0 - 0.065 * uShyWeight * (0.5 + 0.5 * sin(uTime * 2.2));
            float wiggle = sin(uTime * 3.1) * 0.095 * uShyWeight;
            float cw = cos(wiggle), sw = sin(wiggle);
            rel.xy = mat2(cw, -sw, sw, cw) * (rel.xy * shrink);
            float outerHeart = smoothstep(5.0, 6.2, length(rel.xy));
            rel.y += sin(uTime * 2.4 + aMorphSeed.z * 2.0) * 0.42 * outerHeart * uShyWeight;
            nebulaPos = sc + rel;
          }
        }

        // 4) 树态 <-> 星云形态平滑衔接
        vec3 finalPos = mix(nebulaPos, position, formE);
        finalPos.y = max(1.8, finalPos.y);

        vec4 mv = modelViewMatrix * vec4(finalPos, 1.0);
        gl_Position = projectionMatrix * mv;

        // 屏幕空间切向飞行方向（供 swarm 态流光拉丝）
        vec3 velView = mat3(modelViewMatrix) * swarmVel;
        vec2 vd = velView.xy;
        float vdLen = length(vd);
        vVelDir = vdLen > 1e-4 ? (vd / vdLen) : vec2(1.0, 0.0);
        vStreak = uSwarmWeight * smoothstep(0.55, 1.45, speedMag) * 0.65;

        // 5) 线性 HDR 辉光与抗雾衰减（fogFactor *= 0.2，桥头远眺仍极具冲击力）
        float zDist = max(-mv.z, 1.0);
        float rawFog = 1.0 - exp(-zDist * 0.0048);
        float fogAtten = 1.0 - rawFog * 0.2;

        float tw = 0.72 + 0.28 * sin(uTime * (2.2 + aDelay * 2.8) + aMorphSeed.z * 4.0);
        float pickStar = fract(aDelay * 73.1 + aMorphSeed.x * 19.3);
        float isHeroStar = step(0.84, pickStar);
        vStar = isHeroStar * (0.45 + 0.55 * uSwarmWeight);

        // 区分主体图案与真正低能量外围尘晕：修复原 colLum 误把小熊焦糖毛、爱心深粉、圣诞帽深红判作外围压暗的问题！
        float maxChan = max(baseMorphCol.r, max(baseMorphCol.g, baseMorphCol.b));
        float isPeripheral = smoothstep(0.26, 0.11, maxChan) * sculptWeight;
        float peripheralDim = mix(1.0, 0.42, isPeripheral);
        float sculptBrightBoost = mix(1.0, 1.82, sculptWeight) * peripheralDim;

        vec3 swarmCol = mix(baseMorphCol, uThemeTint, 0.14) * (0.98 + 0.72 * speedMag);
        vec3 sculptCol = baseMorphCol * (0.96 + 0.24 * tw) * sculptBrightBoost;
        if (uShyWeight > 0.01) {
          // 放大害羞粉嫩腮红与漂浮小爱心的色彩饱和与通透度
          float cheekMask = smoothstep(0.42, 0.85, baseMorphCol.r - baseMorphCol.g * 0.62);
          float blushPulse = 0.96 + 0.28 * (0.5 + 0.5 * sin(uTime * 2.6));
          sculptCol = mix(sculptCol, sculptCol * vec3(1.32, 0.80, 0.96) * blushPulse, cheekMask * uShyWeight * 0.82);
        }
        vec3 colOut = mix(sculptCol, swarmCol, uSwarmWeight);
        // 提高粒子整体色彩饱和度与明暗对比度（暗部更深邃、高光更通透，小熊/爱心轮廓立显）
        float lumaC = dot(colOut, vec3(0.299, 0.587, 0.114));
        colOut = mix(vec3(lumaC), colOut, mix(1.24, 1.36, sculptWeight));
        colOut = pow(max(colOut, vec3(0.0005)), vec3(1.12)) * mix(1.16, 1.30, sculptWeight);
        colOut *= (1.0 + flyArc * 0.36);

        // AgX HDR 线性 Overdrive（1.78 ~ 3.15）：亮星与具象轮廓稳定跨过 BloomEffect 阈值 1.25
        float hdrDrive = mix(1.78, 3.15, clamp(isHeroStar * 0.68 + smoothstep(0.72, 1.60, speedMag) * 0.35 * uSwarmWeight + sculptWeight * 0.36, 0.0, 1.0));
        vHdrBoost = hdrDrive;

        float dayMul = mix(1.0, 0.58, uDaylight);
        float focusMul = 1.0 - uFocusDim * 0.48;
        vColor = colOut * dayMul * focusMul * fogAtten;

        // 提高具象形态（小熊/爱心/Merry/圣诞帽/雪橇/害羞）单粒能量与清晰度，微增 9% 显眼度但不喧宾夺主
        float baseEnergy = mix(0.188, 0.146, uSwarmWeight) * mix(1.0, 1.62, isHeroStar);
        vAlpha = nebulaVis * baseEnergy * (0.82 + 0.18 * tw) * focusMul * peripheralDim;

        // 动态点径：具象形态主体显著放大 1.62× 且上限提至 12px，远看近看都极其清晰醒目
        float sculptSizeBoost = mix(1.0, 1.62, sculptWeight) * mix(1.0, 0.72, isPeripheral);
        float swarmSizeBoost = (1.34 + 0.60 * speedMag) * mix(1.0, 2.40, isHeroStar);
        float szBase = (aSize / max(uScale, 0.1)) * mix(1.24 * sculptSizeBoost, swarmSizeBoost, uSwarmWeight);
        float rawPx = szBase * uScale * uPx / zDist;
        float minPx = mix(2.5, 2.6, uSwarmWeight);
        float maxPx = mix(12.0 * mix(1.0, 1.60, isHeroStar), 44.0, uSwarmWeight);
        float densBoost = mix(1.0, 1.20, 1.0 - uDensity);
        gl_PointSize = clamp(rawPx * densBoost, minPx, maxPx) * smoothstep(0.7, 2.2, zDist);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uStarTex;
      varying vec3  vColor;
      varying float vAlpha;
      varying float vStar;
      varying float vHdrBoost;
      varying vec2  vVelDir;
      varying float vStreak;
      void main() {
        if (vAlpha < 0.002) discard;
        vec2 uv = gl_PointCoord;
        vec2 q = uv - 0.5;
        // 鸟群高速切向飞行拉丝感（沿屏幕速度方向轻微拉伸核晕）
        if (vStreak > 0.02) {
          vec2 perp = vec2(-vVelDir.y, vVelDir.x);
          float along = dot(q, vVelDir);
          float across = dot(q, perp);
          vec2 stretched = vVelDir * (along / (1.0 + vStreak)) + perp * (across * (1.0 + vStreak * 0.55));
          uv = clamp(stretched + 0.5, vec2(0.0), vec2(1.0));
        }
        vec4 s = texture2D(uStarTex, uv);
        float coreHalo = s.r;
        float starburst = s.g * vStar;
        float pinpoint = s.b;
        float shape = coreHalo * 0.76 + starburst * 1.42 + pinpoint * 0.88;
        if (shape < 0.008) discard;
        // 线性 HDR 输出（收紧外晕、拉锐核心针点与十字星芒，对比度更锐利通透）
        float peakDrive = mix(1.0, vHdrBoost, clamp(pinpoint * 0.78 + starburst * 0.70, 0.0, 1.0));
        vec3 rgb = vColor * shape * vAlpha * peakDrive;
        float cap = mix(0.84, 3.15, clamp(pinpoint * 0.85 + starburst * 0.72, 0.0, 1.0));
        gl_FragColor = vec4(min(rgb, vec3(cap)), 1.0);
      }`,
  });

  const nebulaMorphPoints = new THREE.Points(g, morphMat);
  nebulaMorphPoints.frustumCulled = false;
  nebulaMorphPoints.renderOrder = 3;
  nebulaMorphPoints.visible = false;

  return {
    foliage: pts,
    nebulaMorphPoints,
    morphMat,
    morphLib,
    attrPosA,
    attrPosB,
    attrColA,
    attrColB,
    targetPosA,
    targetPosB,
    targetColA,
    targetColB,
  };
}

// 多层星云尘埃云团粒子（2000 颗大尺寸柔和径向渐变半透明云团，散开成 3 旋臂星云、聚拢为环树星雾光晕）
// 多层星云尘埃云团粒子（Patch 1：扩容至 2,800 颗大尺寸有机 FBM 软雾斑粒子，清晰螺旋星云色带 + 缓慢自转呼吸 + 抗雾衰减）
function createNebulaClouds(rand, pxScale, scale) {
  const COUNT = 2800;
  const pos = new Float32Array(COUNT * 3);
  const sc = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const size = new Float32Array(COUNT);
  const delay = new Float32Array(COUNT);

  // Patch 1 指定深空四色星云带：深空靛蓝 / 星云紫 / 冰川青 / 核心香槟金
  const cIndigo = new THREE.Color('#2d46ff');
  const cPurple = new THREE.Color('#a855f7');
  const cCyan   = new THREE.Color('#22d3ee');
  const cGold   = new THREE.Color('#ffd166');
  const pal = [cIndigo, cPurple, cCyan, cGold];
  const c = new THREE.Color();

  for (let i = 0; i < COUNT; i++) {
    // 聚拢成树态：贴合树冠外缘的梦幻星雾光晕
    const t = Math.pow(rand(), 0.92);
    const yT = TREE.bottom + t * (TREE.top - TREE.bottom);
    const rT = envelope(t) * (0.72 + rand() * 0.52);
    const aT = rand() * Math.PI * 2;
    pos.set([Math.cos(aT) * rT, yT, Math.sin(aT) * rT], i * 3);

    // 散开星云态：3 条高悬于木拱门上方的立体螺旋星云色带（内核心香槟金、中星云紫/深空靛蓝、外冰川青）
    const arm = i % 3;
    const u = Math.pow(rand(), 0.74);
    const rS = 2.4 + u * 18.2;
    const spiralTwist = arm * ((Math.PI * 2) / 3) + u * 4.55 + (rand() - 0.5) * (0.58 + u * 0.65);
    const yS = 11.4 + (rand() - 0.5) * (3.6 + (1.0 - u) * 5.2) + Math.sin(spiralTwist * 1.5) * 1.85;
    sc.set([Math.cos(spiralTwist) * rS, Math.max(5.8, yS), Math.sin(spiralTwist) * rS], i * 3);

    if (u < 0.24) {
      c.copy(cGold).lerp(arm === 0 ? cPurple : cCyan, rand() * 0.28);
    } else if (arm === 0) {
      c.copy(cIndigo).lerp(cPurple, 0.25 + rand() * 0.35);
    } else if (arm === 1) {
      c.copy(cPurple).lerp(cGold, rand() * 0.22);
    } else {
      c.copy(cCyan).lerp(cIndigo, 0.2 + rand() * 0.35);
    }
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = (1.15 + rand() * 1.95) * scale;
    delay[i] = rand();
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aScatter', new THREE.BufferAttribute(sc, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));

  const puffTex = getNebulaPuffTexture();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uForm:         { value: 1 },
      uTime:         { value: 0 },
      uPx:           pxScale,
      uDaylight:     { value: 0 },
      uSculptWeight: { value: 0 },
      uThemeTint:    { value: new THREE.Color('#ffd166') },
      uPuffTex:      { value: puffTex },
    },
    vertexShader: /* glsl */ `
      ${MORPH_GLSL}
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPx;
      uniform float uDaylight;
      uniform float uSculptWeight;
      uniform vec3 uThemeTint;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRot;
      void main() {
        vec3 p = morph(position, aScatter, aDelay);
        // 散开星云态缓慢自转呼吸（三层星云体积感）
        float nebAmt = 1.0 - vE;
        if (nebAmt > 0.01) {
          float spinAng = uTime * (0.075 + 0.035 * fract(aDelay * 7.0)) * nebAmt;
          float cs = cos(spinAng), sn = sin(spinAng);
          float breathe = 1.0 + 0.055 * sin(uTime * 0.65 + aDelay * 6.2831) * nebAmt;
          p.xz = mat2(cs, -sn, sn, cs) * (p.xz * breathe);
          p.y += sin(uTime * 0.55 + aDelay * 12.5) * 0.35 * nebAmt;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float zDist = max(-mv.z, 1.4);
        // 抗雾衰减 fogFactor *= 0.2（远眺依然保有浓厚星云色带）
        float rawFog = 1.0 - exp(-zDist * 0.0048);
        float fogAtten = 1.0 - rawFog * 0.2;

        float pulse = 0.80 + 0.20 * sin(uTime * (0.85 + aDelay * 1.4) + aDelay * 24.0);
        float dayDim = mix(1.0, 0.38, uDaylight);
        // 切换至具象形态时云团深度降暗至 30%，形成深邃暗底，彻底凸显小熊/爱心/Merry 等立体雕塑！
        float sculptDim = mix(1.0, 0.30, uSculptWeight);
        vec3 vividCloud = pow(max(aColor, vec3(0.001)), vec3(1.12)) * 1.42;
        vColor = mix(vividCloud, mix(aColor, uThemeTint, 0.55), vE) * fogAtten;
        vAlpha = mix(0.052, 0.026, vE) * pulse * dayDim * sculptDim;
        vRot = aDelay * 6.2831853 + uTime * (0.09 + 0.08 * fract(aDelay * 17.3));

        float sz = aSize * mix(2.75, 0.72, vE);
        gl_PointSize = clamp(sz * uPx / zDist, 10.0, mix(118.0, 28.0, vE)) * smoothstep(0.9, 3.2, zDist);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPuffTex;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRot;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float cs = cos(vRot), sn = sin(vRot);
        vec2 rUv = mat2(cs, -sn, sn, cs) * q + 0.5;
        if (rUv.x < 0.0 || rUv.x > 1.0 || rUv.y < 0.0 || rUv.y > 1.0) discard;
        vec4 pf = texture2D(uPuffTex, rUv);
        float cloud = pf.r * 0.76 + pf.g * 0.34;
        if (cloud < 0.01) discard;
        gl_FragColor = vec4(min(vColor * cloud * vAlpha, vec3(0.28)), 1.0);
      }`,
  });

  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  return pts;
}

// 纯 AdditiveBlending + depthWrite: false 星云星尘与高锐度十字星芒粒子层（HDR 1.6~2.8 驱动 Bloom + 抗雾衰减）
function createNebulaSparkles(rand, pxScale, scale) {
  const COUNT = 7200;
  const pos = new Float32Array(COUNT * 3);
  const sc = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const size = new Float32Array(COUNT);
  const delay = new Float32Array(COUNT);
  const pal = [
    new THREE.Color('#ffd166'), // 核心香槟金
    new THREE.Color('#2d46ff'), // 深空靛蓝
    new THREE.Color('#a855f7'), // 星云紫
    new THREE.Color('#fff5dc'), // 璀璨星白
    new THREE.Color('#22d3ee'), // 冰川青
  ];
  const c = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    const t = Math.pow(rand(), 0.9);
    const yT = TREE.bottom + t * (TREE.top - TREE.bottom);
    const rT = envelope(t) * (0.35 + rand() * 0.65);
    const aT = rand() * Math.PI * 2;
    pos.set([Math.cos(aT) * rT, yT, Math.sin(aT) * rT], i * 3);

    const arm = i % 3;
    const u = Math.pow(rand(), 0.78);
    const rS = 2.6 + u * 20.5;
    const ang = arm * ((Math.PI * 2) / 3) + u * 4.8 + (rand() - 0.5) * (0.9 + u * 0.9);
    const yS = 10.8 + (rand() - 0.5) * (4.2 + (1.0 - u) * 6.0) + Math.sin(ang * 1.4) * 1.6;
    sc.set([Math.cos(ang) * rS, Math.max(5.6, yS), Math.sin(ang) * rS], i * 3);

    const pIdx = u < 0.24 ? 0 : (arm === 0 ? 1 : arm === 1 ? 2 : 4);
    c.copy(pal[pIdx]).lerp(pal[3], rand() < 0.30 ? 0.68 : 0.18);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = (0.18 + rand() * 0.34) * scale;
    delay[i] = rand();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aScatter', new THREE.BufferAttribute(sc, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));
  const starburstTex = getStarburstTexture();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uForm:         { value: 1 },
      uTime:         { value: 0 },
      uPx:           pxScale,
      uDaylight:     { value: 0 },
      uSculptWeight: { value: 0 },
      uStarTex:      { value: starburstTex },
    },
    vertexShader: /* glsl */ `
      ${MORPH_GLSL}
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPx;
      uniform float uDaylight;
      uniform float uSculptWeight;
      varying vec3 vColor;
      varying float vStar;
      varying float vAlpha;
      void main() {
        vec3 p = morph(position, aScatter, aDelay);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float zDist = max(-mv.z, 0.9);
        float rawFog = 1.0 - exp(-zDist * 0.0048);
        float fogAtten = 1.0 - rawFog * 0.2;

        float scatterVis = 1.0 - smoothstep(0.18, 0.82, vE);
        float tw = 0.55 + 0.45 * sin(uTime * (2.0 + aDelay * 3.2) + aDelay * 45.0);
        // 具象形态下外围散星压低至 34%，避免抢镜并最大化主体图案对比度
        float sculptDim = mix(1.0, 0.34, uSculptWeight);
        vStar = step(0.66, fract(aDelay * 73.1));
        float hdrDrive = mix(1.68, 2.85, vStar * tw);
        vColor = pow(max(aColor, vec3(0.001)), vec3(1.10)) * (0.50 + 0.75 * tw) * hdrDrive * mix(1.0, 0.52, uDaylight) * fogAtten;
        vAlpha = scatterVis * (0.36 + 0.44 * tw) * sculptDim;
        float maxSz = mix(12.0, 26.0, vStar);
        gl_PointSize = clamp(aSize * uPx / zDist, 2.2, maxSz) * scatterVis * smoothstep(0.8, 2.6, zDist);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uStarTex;
      varying vec3 vColor;
      varying float vStar;
      varying float vAlpha;
      void main() {
        vec4 s = texture2D(uStarTex, gl_PointCoord);
        float shape = s.r * 0.72 + s.g * vStar * 1.25 + s.b * 0.55;
        float g = shape * vAlpha;
        if (g < 0.004) discard;
        gl_FragColor = vec4(min(vColor * g, vec3(2.4)), 1.0);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  return pts;
}

function createFairyLights(rand, branches, pxScale, scale) {
  const COUNT = 520;
  const pos = new Float32Array(COUNT * 3), sc = new Float32Array(COUNT * 3);
  const delay = new Float32Array(COUNT), phase = new Float32Array(COUNT), pick = new Float32Array(COUNT);
  const v = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    const br = branches[Math.floor(rand() * branches.length)];
    branchPoint(br, 0.75 + rand() * 0.25, v);
    v.y += 0.06;
    pos.set([v.x, v.y, v.z], i * 3);
    scatterPoint(rand, v, 21); sc.set([v.x, v.y, v.z], i * 3);
    delay[i] = br.t * 0.75 + rand() * 0.25;
    phase[i] = rand() * 100;
    pick[i] = Math.floor(rand() * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aScatter', new THREE.BufferAttribute(sc, 3));
  g.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  g.setAttribute('aPick', new THREE.BufferAttribute(pick, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uForm: { value: 1 }, uTime: { value: 0 }, uPx: pxScale, uDaylight: { value: 0 },
      uScale: { value: scale },
      uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() },
    },
    vertexShader: /* glsl */ `
      ${MORPH_GLSL}
      attribute float aPhase; attribute float aPick;
      uniform float uPx; uniform float uDaylight; uniform float uScale;
      uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
      varying vec3 vColor;
      void main() {
        vec3 p = morph(position, aScatter, aDelay);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vec3 c = aPick < 0.5 ? uC0 : aPick < 1.5 ? uC1 : aPick < 2.5 ? uC2 : uC3;
        float tw = 0.50 + 0.50 * sin(uTime * (1.5 + fract(aPhase) * 2.5) + aPhase);
        float dayDim = mix(1.0, 0.55, uDaylight);
        vColor = c * (0.16 + tw * 1.36) * mix(0.30, 1.0, vE) * dayDim;
        float zDist = max(-mv.z, 0.8);
        gl_PointSize = clamp(0.37 * uScale * uPx / zDist, 2.1, mix(10.5, 18.5, vE)) * smoothstep(0.6, 2.4, zDist);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = exp(-d * d * 11.4) * 1.54 + exp(-d * d * 2.6) * 0.24;
        gl_FragColor = vec4(vColor * a, 1.0);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

function createSpiral(rand, pxScale, scale) {
  const PER = 1500, STRANDS = 2;
  const COUNT = PER * STRANDS;
  const pos = new Float32Array(COUNT * 3), s = new Float32Array(COUNT), strand = new Float32Array(COUNT), jit = new Float32Array(COUNT * 3);
  for (let k = 0; k < STRANDS; k++) {
    for (let i = 0; i < PER; i++) {
      const idx = k * PER + i;
      s[idx] = i / PER;
      strand[idx] = k;
      jit.set([(rand() - 0.5), (rand() - 0.5), rand()], idx * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  g.setAttribute('aStrand', new THREE.BufferAttribute(strand, 1));
  g.setAttribute('aJit', new THREE.BufferAttribute(jit, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uReveal: { value: 1.08 }, uSpread: { value: 1 }, uPx: pxScale,
      uDaylight: { value: 0 }, uScale: { value: scale },
      uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() },
      uBottom: { value: TREE.bottom - 0.1 }, uTop: { value: TREE.top + 0.1 }, uR: { value: TREE.radius },
    },
    vertexShader: /* glsl */ `
      attribute float aS; attribute float aStrand; attribute vec3 aJit;
      uniform float uTime; uniform float uReveal; uniform float uSpread; uniform float uPx;
      uniform float uDaylight; uniform float uScale;
      uniform vec3 uColA; uniform vec3 uColB;
      uniform float uBottom; uniform float uTop; uniform float uR;
      varying vec3 vColor; varying float vA;
      const float TURNS = 4.6;
      void main() {
        float s = aS;
        float y = mix(uBottom, uTop, s);
        float env = (uR * pow(1.0 - s, 0.92) * 0.98 + 0.55) * uSpread;
        float ang = s * TURNS * 6.2831853 + aStrand * 3.14159265 - uTime * 0.12;
        float flow = fract(s * 3.0 - uTime * 0.16 + aStrand * 0.5);
        float head = pow(flow, 7.0);
        float r = env + aJit.x * 0.14;
        vec3 p = vec3(cos(ang) * r, y + aJit.y * 0.14, sin(ang) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float ends = smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.94, s);
        float reveal = smoothstep(uReveal, uReveal - 0.06, s);
        vec3 base = aStrand < 0.5 ? uColA : uColB;
        float dayDim = mix(1.0, 0.45, uDaylight);
        vColor = mix(base, vec3(1.0, 0.98, 0.92), head * 0.68) * (0.04 + head * 1.94) * dayDim;
        vA = ends * reveal;
        float zDist = max(-mv.z, 0.8);
        gl_PointSize = clamp((0.16 + head * 0.22) * uScale * uPx / zDist, 1.4, 16.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = exp(-d * d * 6.4);
        gl_FragColor = vec4(vColor * a * vA, 1.0);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

function starShape(outer, inner) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sh.closePath();
  return sh;
}

function createTopStar(envMap) {
  const group = new THREE.Group();
  const geo = new THREE.ExtrudeGeometry(starShape(0.95, 0.4), {
    depth: 0.22, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 4, curveSegments: 1,
  });
  geo.center();
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#ffc25a', metalness: 0.62, roughness: 0.28,
    emissive: '#ffa63a', emissiveIntensity: 1.15, clearcoat: 0.6, envMap, envMapIntensity: 1.0,
  });
  const star = new THREE.Mesh(geo, mat);
  group.add(star);

  const haloMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffb04a') }, uAmp: { value: 0.42 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAmp;
      varying vec2 vUv;
      void main() {
        float r = length((vUv - 0.5) * 2.0);
        float glow = exp(-r * r * 6.0) * 0.55 + exp(-r * 3.5) * 0.14;
        gl_FragColor = vec4(uColor * glow * uAmp * smoothstep(1.0, 0.55, r), 1.0);
      }`,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), haloMat);
  halo.renderOrder = 4;
  group.add(halo);
  const light = new THREE.PointLight('#ffa850', 8, 18, 1.5);
  group.add(light);
  group.position.y = TREE.starY;
  return { group, star, halo, haloMat, light, mat };
}

function candyCaneTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, 64, 256);
  g.fillStyle = '#c4141f';
  for (let y = -64; y < 320; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 24); g.lineTo(64, y + 38); g.lineTo(0, y + 14); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function createOrnaments(rand, branches, envMap) {
  const hiddenPoint = () => new THREE.Vector3((rand() - 0.5) * 0.6, TREE.bottom + 1 + rand() * 8, (rand() - 0.5) * 0.6);
  const items = [];
  const v = new THREE.Vector3();
  const pickTip = (minT, maxT, sMin) => {
    let br;
    do { br = branches[Math.floor(rand() * branches.length)]; } while (br.t < minT || br.t > maxT);
    branchPoint(br, sMin + rand() * (0.98 - sMin), v);
    return { pos: v.clone(), br };
  };

  const BALLS = 150, BALLS_X = 90;
  // Round 54: 240 颗圣诞彩球由 24x16 (720面) 精简为 10x8 (160面)，64 根拐杖糖由 36x8 精简为 14x6，立砍 16 万高昂 MeshPhysicalMaterial 三角面且圆润度零差异
  const ballGeo = new THREE.SphereGeometry(1, 10, 8);
  const ballMat = new THREE.MeshPhysicalMaterial({
    metalness: 0.84, roughness: 0.18, clearcoat: 0.65, clearcoatRoughness: 0.12, envMap, envMapIntensity: 1.35,
  });
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, BALLS + BALLS_X);
  const capGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.32, 10);
  capGeo.translate(0, 1.05, 0);
  const capMat = new THREE.MeshStandardMaterial({ color: '#d8b36a', metalness: 0.95, roughness: 0.3, envMap, envMapIntensity: 1.1 });
  const caps = new THREE.InstancedMesh(capGeo, capMat, BALLS + BALLS_X);
  for (let i = 0; i < BALLS; i++) {
    const { pos, br } = pickTip(0.02, 0.9, 0.78);
    pos.y -= 0.22;
    items.push({
      mesh: balls, also: caps, index: i, tp: pos, sp: scatterPoint(rand, new THREE.Vector3(), 15),
      delay: br.t * 0.75 + rand() * 0.25, scale: (0.2 + rand() * 0.16) * (1.15 - br.t * 0.45),
      rotY: rand() * Math.PI * 2, kind: 'ball', colorSlot: Math.floor(rand() * 5),
    });
  }
  for (let i = BALLS; i < BALLS + BALLS_X; i++) {
    items.push({
      mesh: balls, also: caps, index: i, tp: hiddenPoint(), sp: scatterPoint(rand, new THREE.Vector3(), 15),
      delay: rand(), scale: 0.22 + rand() * 0.2, rotY: rand() * Math.PI * 2,
      kind: 'ball', colorSlot: Math.floor(rand() * 5), extra: true,
    });
  }

  const CANES = 34, CANES_X = 30;
  const path = new THREE.CurvePath();
  path.add(new THREE.LineCurve3(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0.55, 0)));
  path.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(0, 1.05, 0), new THREE.Vector3(0.38, 1.0, 0)));
  path.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.38, 1.0, 0), new THREE.Vector3(0.62, 0.95, 0), new THREE.Vector3(0.6, 0.62, 0)));
  const caneGeo = new THREE.TubeGeometry(path, 14, 0.085, 6, false);
  const caneTex = candyCaneTexture();
  caneTex.repeat.set(1, 3);
  const caneMat = new THREE.MeshPhysicalMaterial({ map: caneTex, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.15, envMap, envMapIntensity: 0.8 });
  const canes = new THREE.InstancedMesh(caneGeo, caneMat, CANES + CANES_X);
  for (let i = 0; i < CANES; i++) {
    const { pos, br } = pickTip(0.05, 0.75, 0.8);
    items.push({
      mesh: canes, index: i, tp: pos, sp: scatterPoint(rand, new THREE.Vector3(), 15),
      delay: br.t * 0.75 + rand() * 0.25, scale: 0.42 + rand() * 0.12,
      rotY: -br.ang + Math.PI / 2 + (rand() - 0.5) * 0.6, kind: 'cane',
    });
  }
  for (let i = CANES; i < CANES + CANES_X; i++) {
    items.push({
      mesh: canes, index: i, tp: hiddenPoint(), sp: scatterPoint(rand, new THREE.Vector3(), 15),
      delay: rand(), scale: 0.45 + rand() * 0.15, rotY: rand() * Math.PI * 2, kind: 'cane', extra: true,
    });
  }

  const STARS = 44, STARS_X = 40;
  const sGeo = new THREE.ExtrudeGeometry(starShape(1, 0.45), {
    depth: 0.25, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2, curveSegments: 1,
  });
  sGeo.center();
  const sMat = new THREE.MeshPhysicalMaterial({
    color: '#f1c75b', metalness: 0.95, roughness: 0.25, emissive: '#7a4f10', emissiveIntensity: 0.52, envMap, envMapIntensity: 1.3,
  });
  const stars = new THREE.InstancedMesh(sGeo, sMat, STARS + STARS_X);
  for (let i = 0; i < STARS; i++) {
    const { pos, br } = pickTip(0.08, 0.85, 0.85);
    items.push({
      mesh: stars, index: i, tp: pos, sp: scatterPoint(rand, new THREE.Vector3(), 15),
      delay: br.t * 0.75 + rand() * 0.25, scale: 0.22 + rand() * 0.08, rotY: -br.ang + Math.PI / 2, kind: 'star',
    });
  }
  for (let i = STARS; i < STARS + STARS_X; i++) {
    items.push({
      mesh: stars, index: i, tp: hiddenPoint(), sp: scatterPoint(rand, new THREE.Vector3(), 15),
      delay: rand(), scale: 0.26 + rand() * 0.12, rotY: rand() * Math.PI * 2, kind: 'star', extra: true,
    });
  }

  const GIFTS_X = 36;
  const gBoxGeo = createRoundedBoxGeometry(1, 0.8, 1, 2, 0.04);
  const gBoxMat = new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.3, envMap, envMapIntensity: 0.7 });
  const gBoxes = new THREE.InstancedMesh(gBoxGeo, gBoxMat, GIFTS_X);
  const ribParts = [new THREE.BoxGeometry(1.03, 0.83, 0.16), new THREE.BoxGeometry(0.16, 0.83, 1.03)];
  const gRibGeo = mergeGeometries(ribParts, false);
  ribParts.forEach((g) => g.dispose());
  const gRibMat = new THREE.MeshPhysicalMaterial({ color: '#e2c062', metalness: 0.5, roughness: 0.3, sheen: 1, sheenColor: new THREE.Color('#ffe9a8'), envMap, envMapIntensity: 0.9 });
  const gRibs = new THREE.InstancedMesh(gRibGeo, gRibMat, GIFTS_X);
  const giftColors = ['#9e1b24', '#13492f', '#1e2d5a', '#d3a548', '#7c1630', '#ece6da', '#5a1d6b', '#0f3a5c'];
  for (let i = 0; i < GIFTS_X; i++) {
    gBoxes.setColorAt(i, new THREE.Color(giftColors[Math.floor(rand() * giftColors.length)]));
    items.push({
      mesh: gBoxes, also: gRibs, index: i, tp: hiddenPoint(), sp: scatterPoint(rand, new THREE.Vector3(), 15),
      delay: rand(), scale: 0.45 + rand() * 0.35, rotY: rand() * Math.PI * 2, kind: 'gift', extra: true,
    });
  }

  const meshes = [balls, caps, canes, stars, gBoxes, gRibs];
  const _ornCullSphere = new THREE.Sphere(new THREE.Vector3(0, 8.5, 0), 28.0);
  meshes.forEach((m) => {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.geometry.boundingSphere = _ornCullSphere;
    m.frustumCulled = true;
  });
  return { items, meshes, balls };
}

function giftPaper(base, accent, pattern) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  g.fillStyle = accent; g.strokeStyle = accent;
  if (pattern === 'stripe') {
    g.lineWidth = 14;
    for (let x = -S; x < S * 2; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + S, S); g.stroke(); }
  } else if (pattern === 'dots') {
    for (let y = 0; y < S; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < S + 16; x += 32) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
  } else if (pattern === 'stars') {
    const star = (cx, cy, r) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      g.fill();
    };
    for (let y = 20; y < S; y += 56) for (let x = (y / 56) % 2 ? 46 : 18; x < S; x += 56) star(x, y, 9);
  } else if (pattern === 'plaid') {
    g.globalAlpha = 0.35; g.lineWidth = 18;
    for (let x = 0; x < S; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(S, x); g.stroke(); }
    g.globalAlpha = 0.6; g.lineWidth = 3;
    for (let x = 22; x < S; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(S, x); g.stroke(); }
    g.globalAlpha = 1;
  }
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 14; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function contactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(0,0,0,0.78)');
  rg.addColorStop(0.5, 'rgba(0,0,0,0.36)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function bowGeometry() {
  const parts = [];
  for (const sx of [-1, 1]) {
    const loop = new THREE.TorusGeometry(0.17, 0.045, 8, 22);
    loop.scale(1, 0.62, 0.55);
    loop.rotateZ(sx * 0.5);
    loop.translate(sx * 0.16, 0.08, 0);
    parts.push(loop);
    const tail = new THREE.BoxGeometry(0.07, 0.24, 0.018, 1, 4, 1);
    const p = tail.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) + Math.pow(p.getY(k) + 0.12, 2) * 0.8);
    tail.rotateZ(sx * 0.55);
    tail.translate(sx * 0.08, -0.02, 0.06);
    parts.push(tail);
  }
  const knot = new THREE.SphereGeometry(0.065, 10, 8);
  knot.scale(1.2, 0.85, 1);
  knot.translate(0, 0.04, 0);
  parts.push(knot);
  const merged = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g.toNonIndexed(); }), false);
  parts.forEach((g) => g.dispose());
  merged.computeVertexNormals();
  return merged;
}

// 12 个带蝴蝶结、室外薄雪顶与接触阴影的树下礼盒（优先使用 P0 Blender 5 款精模 InstancedMesh 合批：60 Draw Calls -> 6）
function createGifts(rand, scale, planterR, envMap, heroAssets = null) {
  const group = new THREE.Group();
  const specs = [
    { box: '#8f1520', acc: '#b52a33', pat: 'stripe', ribbon: '#d8b45c', w: 1.4, h: 1.00, d: 1.2, x: 2.9, z: 2.4, variant: 0 },
    { box: '#123f2a', acc: '#d7c07a', pat: 'stars', ribbon: '#b71f2a', w: 1.1, h: 0.82, d: 1.1, x: 4.3, z: 0.4, variant: 1 },
    { box: '#e9e2d4', acc: '#b9283a', pat: 'dots', ribbon: '#a51c26', w: 1.0, h: 1.28, d: 1.0, x: -3.2, z: 2.3, variant: 2 },
    { box: '#1b2850', acc: '#d7b866', pat: 'stars', ribbon: '#d8b45c', w: 1.5, h: 0.72, d: 1.1, x: -1.1, z: 4.0, variant: 3 },
    { box: '#c99a43', acc: '#e7c878', pat: 'plaid', ribbon: '#8f1520', w: 0.8, h: 0.68, d: 0.8, x: 1.1, z: 4.2, variant: 4 },
    { box: '#6d1329', acc: '#2b5c3f', pat: 'plaid', ribbon: '#efe7d6', w: 1.15, h: 0.90, d: 1.1, x: -4.4, z: 0.2, variant: 2 },
    { box: '#234f3e', acc: '#c2343c', pat: 'stripe', ribbon: '#e6c66f', w: 0.9, h: 0.60, d: 1.3, x: 1.8, z: -3.8, variant: 1 },
    { box: '#a8202a', acc: '#f0e6d2', pat: 'dots', ribbon: '#efe7d6', w: 1.25, h: 0.95, d: 1.0, x: -2.4, z: -3.5, variant: 0 },
    { box: '#efe9dc', acc: '#1f5a3a', pat: 'stripe', ribbon: '#1f5a3a', w: 0.75, h: 0.55, d: 0.75, x: 5.0, z: 2.2, variant: 3 },
    { box: '#5a1d6b', acc: '#e2c46e', pat: 'stars', ribbon: '#e2c46e', w: 0.95, h: 0.75, d: 0.85, x: -4.9, z: 2.5, variant: 4 },
    { box: '#0f3a5c', acc: '#efe7d6', pat: 'dots', ribbon: '#c8323a', w: 0.78, h: 1.08, d: 0.78, x: 3.9, z: -2.4, variant: 0 },
    { box: '#b8862f', acc: '#8f1520', pat: 'plaid', ribbon: '#8f1520', w: 0.70, h: 0.52, d: 0.90, x: -0.2, z: 5.1, variant: 1 },
  ];
  const shadowTex = contactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, color: '#000000', opacity: 0.85 });
  shadowMat.polygonOffset = true;
  shadowMat.polygonOffsetFactor = -2;
  const gifts = [];
  const minLocalR = (planterR + 0.52) / scale; // 确保所有 12 个礼盒位于条石树池外圈的平整木甲板上
  const maxLocalR = 5.95 / scale;
  const deckLocalY = -0.04 / scale;

  const nordicKit = heroAssets?.getNordicGiftKit?.({ indoor: false, withSnow: true });
  const useNordicGlb = !!(nordicKit && nordicKit.material && nordicKit.variants?.length >= 5);
  const instMeshes = [];
  let sharedShadowMat = null;

  if (useNordicGlb) {
    // 5 款北欧写实精模（盒体 + 立体结 + 室外薄雪顶共享 1K WebP PBR 图集）实例化合批
    const counts = new Array(5).fill(0);
    for (const s of specs) counts[s.variant % 5]++;
    const cursors = new Array(5).fill(0);
    for (let vi = 0; vi < 5; vi++) {
      const v = nordicKit.variants[vi];
      const im = new THREE.InstancedMesh(v.geometry, nordicKit.material, Math.max(1, counts[vi]));
      im.name = `island-nordic-gift-${vi + 1}`;
      im.count = counts[vi];
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.userData.noRefr = true;
      group.add(im);
      instMeshes.push(im);
    }

    // 12 个礼盒接触阴影合批为 1 个 InstancedMesh（12 Draw Calls -> 1）
    sharedShadowMat = shadowMat.clone();
    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    const shadowInst = new THREE.InstancedMesh(shGeo, sharedShadowMat, specs.length);
    shadowInst.name = 'island-gifts-contact-shadows';
    shadowInst.frustumCulled = false;
    const sm4 = new THREE.Matrix4();
    const spos = new THREE.Vector3();
    const squat = new THREE.Quaternion();
    const sscale = new THREE.Vector3();

    for (let si = 0; si < specs.length; si++) {
      const s = specs[si];
      let gx = s.x, gz = s.z;
      const dist = Math.hypot(gx, gz) || 1;
      const boxPad = Math.hypot(s.w, s.d) * 0.52;
      const targetMin = minLocalR + boxPad;
      const targetMax = maxLocalR - boxPad;
      if (dist < targetMin) {
        gx = (gx / dist) * targetMin;
        gz = (gz / dist) * targetMin;
      } else if (dist > targetMax) {
        gx = (gx / dist) * targetMax;
        gz = (gz / dist) * targetMax;
      }

      const vi = s.variant % 5;
      const v = nordicKit.variants[vi];
      const instIdx = cursors[vi]++;
      // 等比缩放保留立体蝴蝶结与圆筒盒真实比例（无压扁拉伸畸变）
      const targetFoot = (s.w + s.d) * 0.5;
      const srcFoot = Math.max(0.24, (v.size.x + v.size.z) * 0.5);
      const baseScale = THREE.MathUtils.clamp((targetFoot / srcFoot) * 0.94, 1.95, 3.35);

      spos.set(gx, deckLocalY + 0.012 / scale, gz);
      sscale.set(v.size.x * baseScale * 1.65, 1, v.size.z * baseScale * 1.65);
      sm4.compose(spos, squat, sscale);
      shadowInst.setMatrixAt(si, sm4);

      const rotY = rand() * Math.PI * 2;
      gifts.push({
        instMesh: instMeshes[vi],
        instIdx,
        baseScale,
        tp: new THREE.Vector3(gx, deckLocalY, gz),
        sp: scatterPoint(rand, new THREE.Vector3(), 15),
        delay: rand() * 0.25,
        rotY,
        spin: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5),
        ang: new THREE.Vector3(),
      });
    }
    shadowInst.instanceMatrix.needsUpdate = true;
    group.add(shadowInst);
  } else {
    const bow = bowGeometry();
    for (const s of specs) {
      let gx = s.x, gz = s.z;
      const dist = Math.hypot(gx, gz) || 1;
      const boxPad = Math.hypot(s.w, s.d) * 0.52;
      const targetMin = minLocalR + boxPad;
      const targetMax = maxLocalR - boxPad;
      if (dist < targetMin) {
        gx = (gx / dist) * targetMin;
        gz = (gz / dist) * targetMin;
      } else if (dist > targetMax) {
        gx = (gx / dist) * targetMax;
        gz = (gz / dist) * targetMax;
      }

      const g = new THREE.Group();
      const paper = giftPaper(s.box, s.acc, s.pat);
      paper.repeat.set(Math.max(1, s.w), Math.max(1, s.h));
      const boxMat = new THREE.MeshPhysicalMaterial({ map: paper, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5, envMap, envMapIntensity: 0.65 });
      const ribMat = new THREE.MeshPhysicalMaterial({ color: s.ribbon, roughness: 0.32, metalness: 0.18, sheen: 1, sheenColor: new THREE.Color(s.ribbon), sheenRoughness: 0.3, clearcoat: 0.6, envMap, envMapIntensity: 1.0 });
      const box = new THREE.Mesh(createRoundedBoxGeometry(s.w, s.h, s.d, 2, 0.035), boxMat);
      box.position.y = s.h / 2;
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);
      const r1 = new THREE.Mesh(createRoundedBoxGeometry(s.w + 0.025, s.h + 0.025, 0.15, 1, 0.01), ribMat);
      r1.position.y = s.h / 2;
      const r2 = new THREE.Mesh(createRoundedBoxGeometry(0.15, s.h + 0.025, s.d + 0.025, 1, 0.01), ribMat);
      r2.position.y = s.h / 2;
      g.add(r1, r2);
      const b = new THREE.Mesh(bow, ribMat);
      b.position.y = s.h + 0.02;
      b.scale.setScalar(Math.min(1.25, 0.8 + s.w * 0.25));
      b.rotation.y = rand() * 0.6 - 0.3;
      g.add(b);
      group.add(g);

      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat.clone());
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(gx, deckLocalY + 0.012 / scale, gz);
      shadow.scale.set(s.w * 1.85, s.d * 1.85, 1);
      group.add(shadow);

      const rotY = rand() * Math.PI;
      gifts.push({
        g, shadow,
        tp: new THREE.Vector3(gx, deckLocalY, gz),
        sp: scatterPoint(rand, new THREE.Vector3(), 15),
        delay: rand() * 0.25,
        rotY,
        spin: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5),
        ang: new THREE.Vector3(),
      });
    }
  }

  // 树底柔和接触阴影（落在木平台与树池周边）
  const treeShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat.clone());
  treeShadow.rotation.x = -Math.PI / 2;
  treeShadow.position.y = deckLocalY + 0.008 / scale;
  treeShadow.scale.set(11.5, 11.5, 1);
  group.add(treeShadow);
  return { group, gifts, treeShadow, instMeshes, sharedShadowMat, usingNordicGlb: useNordicGlb };
}

function createTrunk() {
  const geo = new THREE.CylinderGeometry(0.30, 0.48, 2.4, 16, 4);
  geo.translate(0, 1.45, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#3b2418', roughness: 0.94, metalness: 0, transparent: true, opacity: 1 });
  return new THREE.Mesh(geo, mat);
}

// 为金属彩球与礼盒生成轻量化暖光环境反射贴图（PMREM）
function createTreeEnvMap(renderer) {
  if (!renderer) return null;
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(10, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; void main(){ float h = normalize(vP).y;
        vec3 c = mix(vec3(0.14,0.16,0.22), vec3(0.04,0.08,0.18), smoothstep(-0.2, 0.8, h));
        c = mix(vec3(0.32,0.34,0.40), c, smoothstep(-0.6, -0.05, h));
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  env.add(sky);
  const addLamp = (color, intensity, x, y, z, s) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(s, 12, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }),
    );
    m.position.set(x, y, z);
    env.add(m);
  };
  addLamp('#ffd9a0', 8, 5, 4, 5, 1.1);
  addLamp('#ffb060', 5, -6, 1, 3, 0.8);
  addLamp('#a8c4ff', 4, -4, 5, -6, 1.3);
  addLamp('#ffffff', 6, 2, 8, -2, 0.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.02).texture;
  pmrem.dispose();
  return tex;
}

export function createIslandTree({ pxScale, renderer, position, deckY, scale = 0.58, planterR = 2.35, heroAssets = null, lowSpec = false }) {
  const rand = createRandom(2024);
  const envMap = createTreeEnvMap(renderer);
  const root = new THREE.Group();
  root.name = 'island-gesture-christmas-tree';
  root.userData.noRefr = true;
  root.position.set(position.x, deckY + 0.04, position.z);
  root.scale.setScalar(scale);

  // 树本体旋转组（绕竖直轴旋转，礼盒随树旋转或独立于平台？原版礼盒在 group 内同步随树旋转）
  const group = new THREE.Group();
  root.add(group);

  const branches = buildBranches(rand);
  const foliagePack = createFoliage(rand, branches, pxScale, scale, lowSpec);
  const foliage = foliagePack.foliage;
  const nebulaMorphPoints = foliagePack.nebulaMorphPoints;
  const nebula = createNebulaClouds(rand, pxScale, scale);
  const nebulaSparkles = createNebulaSparkles(rand, pxScale, scale);
  const lights = createFairyLights(rand, branches, pxScale, scale);
  const spiral = createSpiral(rand, pxScale, scale);
  const topStar = createTopStar(envMap);
  const ornaments = createOrnaments(rand, branches, envMap);
  const gifts = createGifts(rand, scale, planterR, envMap, heroAssets);
  const trunk = createTrunk();
  const innerGlow = new THREE.PointLight('#ffb35c', 18, 22, 1.4);
  innerGlow.position.set(0, 5.0, 0);

  // 比心害羞专属粉金星尘涟漪环（收到比心手势或触发 shy 时在小岛上空轻盈扩散，1 Draw Call）
  const shyRippleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uProgress: { value: 1.0 }, uTime: { value: 0.0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uProgress; uniform float uTime;
      varying vec2 vUv;
      void main() {
        if (uProgress >= 0.999) discard;
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float radius = mix(0.08, 0.95, uProgress);
        float ring1 = exp(-pow((r - radius) * 14.0, 2.0));
        float ring2 = exp(-pow((r - radius * 0.72) * 18.0, 2.0)) * 0.55;
        float sparkle = 0.65 + 0.35 * sin(ang * 14.0 + uTime * 4.0);
        float fade = smoothstep(0.0, 0.10, uProgress) * (1.0 - smoothstep(0.55, 1.0, uProgress));
        vec3 col = mix(vec3(1.0, 0.45, 0.68), vec3(1.0, 0.80, 0.60), ring2);
        float a = (ring1 + ring2) * sparkle * fade * 0.38;
        if (a < 0.004) discard;
        gl_FragColor = vec4(min(col * a, vec3(0.45)), 1.0);
      }`,
  });
  const shyRippleMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), shyRippleMat);
  shyRippleMesh.rotation.x = -Math.PI / 2;
  shyRippleMesh.position.set(0, 12.2, 0);
  shyRippleMesh.visible = false;
  shyRippleMesh.renderOrder = 5;
  let shyRippleProg = 1.0;

  // ── 3D 圣诞拍立得/鎏金照片挂件系统（纯本地离线，支持多图导入、localStorage 持久化、星云同步悬浮与点击放大）──
  const PHOTO_STORAGE_KEY = 'snow-valley-tree-photos-v1';
  const photoGroup = new THREE.Group();
  photoGroup.name = 'tree-photo-ornaments';
  const photoItems = [];
  const photoHitMeshes = [];
  let hoveredPhotoId = null;
  // ── 单张写真聚焦展示状态（Photo Focus Showcase）──
  let focusedIndex = -1;
  let slideshowOn = false;
  let slideshowTimer = 0;
  let focusDimBlend = 0; // 0 = 正常星云, 1 = 单张照片特写聚焦（退让其余照片与星云干扰）

  // 纯离线 Canvas 手绘 3 张《初雪山谷》默认纪念明信片（未上传本地照片时作为开箱即用演示，上传后自动替换）
  function makeDefaultPostcardDataUrl(kind) {
    const S = 512;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    if (kind === 0) {
      // 明信片 1：雪夜冰川守灯木屋
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, '#071428'); g.addColorStop(0.55, '#13314d'); g.addColorStop(1, '#26445f');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      // 翡翠紫罗兰极光带
      const ag = ctx.createLinearGradient(40, 60, 460, 210);
      ag.addColorStop(0, 'rgba(64,242,168,0)'); ag.addColorStop(0.4, 'rgba(72,248,176,0.58)');
      ag.addColorStop(0.7, 'rgba(154,102,245,0.48)'); ag.addColorStop(1, 'rgba(64,242,168,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.moveTo(0, 150); ctx.bezierCurveTo(160, 50, 320, 220, S, 90); ctx.lineTo(S, 200); ctx.bezierCurveTo(320, 280, 160, 140, 0, 220); ctx.fill();
      // 锯齿雪山
      ctx.fillStyle = '#dce8f6';
      ctx.beginPath(); ctx.moveTo(0, 360); ctx.lineTo(120, 195); ctx.lineTo(220, 290); ctx.lineTo(355, 165); ctx.lineTo(S, 330); ctx.lineTo(S, S); ctx.lineTo(0, S); ctx.fill();
      ctx.fillStyle = '#5f7c9b';
      ctx.beginPath(); ctx.moveTo(120, 195); ctx.lineTo(168, 340); ctx.lineTo(220, 290); ctx.fill();
      ctx.beginPath(); ctx.moveTo(355, 165); ctx.lineTo(410, 340); ctx.lineTo(S, 330); ctx.fill();
      // 厚雪坡与暖光守灯木屋
      ctx.fillStyle = '#e7f0fa'; ctx.fillRect(0, 360, S, 152);
      ctx.fillStyle = '#5c361e'; ctx.fillRect(190, 315, 132, 82);
      ctx.fillStyle = '#f5f8fc'; ctx.beginPath(); ctx.moveTo(170, 320); ctx.lineTo(256, 255); ctx.lineTo(342, 320); ctx.closePath(); ctx.fill();
      // 暖光窗
      ctx.fillStyle = '#ffcb68'; ctx.shadowColor = '#ffa438'; ctx.shadowBlur = 24;
      ctx.fillRect(212, 338, 34, 34); ctx.fillRect(268, 338, 34, 34);
      ctx.shadowBlur = 0;
    } else if (kind === 1) {
      // 明信片 2：河心小岛星云圣诞树
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, '#0a0f26'); g.addColorStop(0.6, '#1a234a'); g.addColorStop(1, '#263856');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      // 梦幻星云柔光
      const ng = ctx.createRadialGradient(256, 230, 12, 256, 230, 210);
      ng.addColorStop(0, 'rgba(255,212,120,0.68)'); ng.addColorStop(0.45, 'rgba(182,92,235,0.34)'); ng.addColorStop(1, 'rgba(60,110,255,0)');
      ctx.fillStyle = ng; ctx.fillRect(0, 0, S, S);
      // 冰河与八角木平台
      ctx.fillStyle = '#7b4a26'; ctx.fillRect(96, 392, 320, 42);
      // 金星圣诞树
      ctx.fillStyle = '#18543a';
      ctx.beginPath(); ctx.moveTo(256, 118); ctx.lineTo(368, 392); ctx.lineTo(144, 392); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 42; i++) {
        const t = i / 42;
        const y = 148 + t * 228;
        const x = 256 + Math.sin(i * 2.1) * (t * 92);
        ctx.fillStyle = i % 3 === 0 ? '#ffd872' : (i % 3 === 1 ? '#ff5864' : '#7ae6ff');
        ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffe284'; ctx.shadowColor = '#ffb444'; ctx.shadowBlur = 22;
      ctx.beginPath(); ctx.arc(256, 112, 16, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else {
      // 明信片 3：午夜驯鹿雪橇与极光流星
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, '#050c1e'); g.addColorStop(0.55, '#0f2844'); g.addColorStop(1, '#1d3c56');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      const ag = ctx.createLinearGradient(0, 120, S, 260);
      ag.addColorStop(0, 'rgba(54,236,158,0.12)'); ag.addColorStop(0.5, 'rgba(72,248,184,0.62)'); ag.addColorStop(1, 'rgba(148,88,240,0.45)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.moveTo(0, 180); ctx.quadraticCurveTo(256, 60, S, 160); ctx.lineTo(S, 280); ctx.quadraticCurveTo(256, 190, 0, 290); ctx.fill();
      // 金色银河尾迹与红金雪橇剪影
      const tg = ctx.createLinearGradient(45, 250, 320, 225);
      tg.addColorStop(0, 'rgba(255,204,92,0)'); tg.addColorStop(1, 'rgba(255,214,108,0.88)');
      ctx.strokeStyle = tg; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(45, 265); ctx.quadraticCurveTo(185, 210, 325, 228); ctx.stroke();
      ctx.fillStyle = '#c8222a'; ctx.fillRect(285, 212, 66, 26);
      ctx.fillStyle = '#e8be62'; ctx.fillRect(278, 240, 82, 6);
      ctx.fillStyle = '#8c5a38';
      for (let d = 0; d < 3; d++) ctx.fillRect(372 + d * 36, 208 - d * 6, 24, 16);
      // 璀璨流星
      ctx.strokeStyle = 'rgba(220,248,255,0.92)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(96, 84); ctx.lineTo(205, 148); ctx.stroke();
      ctx.fillStyle = '#d8e8f6';
      ctx.beginPath(); ctx.moveTo(0, 415); ctx.lineTo(145, 315); ctx.lineTo(275, 385); ctx.lineTo(410, 305); ctx.lineTo(S, 400); ctx.lineTo(S, S); ctx.lineTo(0, S); ctx.fill();
    }
    // 繁星与暖金底标
    ctx.fillStyle = 'rgba(255,250,235,0.85)';
    for (let i = 0; i < 36; i++) {
      ctx.beginPath(); ctx.arc(((i * 97 + kind * 53) % 490) + 10, ((i * 61 + kind * 37) % 210) + 12, 1.4 + (i % 3) * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(10,16,28,0.52)';
    ctx.fillRect(0, S - 58, S, 58);
    ctx.fillStyle = '#ffefc8';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    const titles = ['初雪山谷 · 雪夜守灯木屋', '初雪山谷 · 河心星云圣诞树', '初雪山谷 · 午夜驯鹿极光'];
    ctx.fillText(titles[kind], S / 2, S - 22);
    return { name: titles[kind], dataUrl: c.toDataURL('image/jpeg', 0.88) };
  }

  // 单张聚焦特写时围绕相框旋转的柔和金色星尘光晕环（贴合拍立得外框 + 旋转星尘粒子 + 暖金辉光）
  const focusHaloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uTime; uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        // 略微纵向椭圆化，完美包覆竖版拍立得相框外沿
        vec2 ep = vec2(p.x * 1.06, p.y * 0.94);
        float r = length(ep);
        if (r > 1.0) discard;
        float ang = atan(ep.y, ep.x);
        // 双层旋转暖金光环（位于相框外围 r = 0.62..0.84，不被相框遮挡）
        float ring1 = exp(-pow((r - 0.66) * 8.5, 2.0));
        float ring2 = exp(-pow((r - 0.80) * 10.0, 2.0)) * 0.55;
        float rays = 0.68 + 0.32 * sin(ang * 10.0 - uTime * 2.0) * sin(ang * 4.0 + uTime * 1.3);
        // 沿双椭圆轨道缓慢公转闪烁的金色星尘光点
        float dust = 0.0;
        for (int i = 0; i < 16; i++) {
          float fi = float(i);
          float sp = (mod(fi, 2.0) < 0.5) ? 0.42 : -0.34;
          float a0 = fi * 0.392699 + uTime * sp;
          float rad = (mod(fi, 2.0) < 0.5) ? (0.64 + 0.06 * sin(fi * 3.1 + uTime)) : (0.79 + 0.05 * cos(fi * 2.7 - uTime * 1.2));
          vec2 dp = vec2(cos(a0), sin(a0)) * rad;
          float d = length(ep - dp);
          float tw = 0.55 + 0.45 * sin(uTime * 3.6 + fi * 2.13);
          dust += exp(-d * d * 240.0) * tw * 1.15;
          dust += exp(-d * d * 42.0) * tw * 0.16;
        }
        // 外围柔和暖金柔光背晕
        float soft = exp(-pow(max(0.0, r - 0.42) * 2.8, 2.0)) * 0.34;
        float a = ((ring1 + ring2) * rays * 0.72 + dust + soft) * uOpacity;
        if (a < 0.005) discard;
        vec3 c = mix(vec3(1.0, 0.76, 0.30), vec3(1.0, 0.96, 0.80), clamp(ring1 + dust, 0.0, 1.0));
        gl_FragColor = vec4(c * 1.45 * a, a);
      }
    `,
  });
  const focusHalo = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 6.4), focusHaloMat);
  focusHalo.visible = false;
  focusHalo.renderOrder = 5;
  photoGroup.add(focusHalo);

  const frameCardMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbf5e8,
    emissive: new THREE.Color(0xfff1d6),
    emissiveIntensity: 0.45,
    roughness: 0.46,
    metalness: 0.02,
    clearcoat: 0.35,
    envMap,
    envMapIntensity: 0.85,
  });
  const frameGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6be5c,
    emissive: 0x9a6b18,
    emissiveIntensity: 0.65,
    metalness: 0.86,
    roughness: 0.24,
    envMap,
    envMapIntensity: 1.25,
  });
  const frameRibbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xc21e28,
    emissive: 0x520b10,
    emissiveIntensity: 0.35,
    roughness: 0.48,
    sheen: 0.85,
    sheenColor: new THREE.Color(0xff9a9e),
  });
  // 大尺寸高辨识度 3D 拍立得鎏金相框（远近清晰可读，星云中犹如漂浮的金色记忆相片）
  const frameCardGeo = createRoundedBoxGeometry(2.15, 2.58, 0.095, 2, 0.035);
  const frameRimGeo = createRoundedBoxGeometry(1.86, 1.86, 0.115, 1, 0.018);
  const framePhotoGeo = new THREE.PlaneGeometry(1.72, 1.72);
  const frameRingGeo = new THREE.TorusGeometry(0.21, 0.036, 8, 18);

  function createPhotoTextureFromDataUrl(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const S = 512;
        const c = document.createElement('canvas');
        c.width = c.height = S;
        const ctx = c.getContext('2d');
        const side = Math.min(img.width || S, img.height || S);
        const sx = ((img.width || S) - side) * 0.5;
        const sy = ((img.height || S) - side) * 0.5;
        ctx.fillStyle = '#1b1a20';
        ctx.fillRect(0, 0, S, S);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, S, S);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        let compactUrl = dataUrl;
        try { compactUrl = c.toDataURL('image/jpeg', 0.86); } catch (_) {}
        resolve({ tex, compactUrl });
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  function persistPhotos() {
    try {
      const payload = photoItems.slice(-16).map((p) => ({ name: p.name, dataUrl: p.dataUrl }));
      window.localStorage?.setItem(PHOTO_STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  async function addPhotoFromDataUrl(dataUrl, name = '冬日记忆', persist = true, isDefault = false) {
    // 当用户首次上传真实本地照片时，自动清理内置默认演示明信片
    if (!isDefault && photoItems.length > 0 && photoItems.every((p) => p.isDefault)) {
      clearPhotos(false);
    }
    const { tex, compactUrl } = await createPhotoTextureFromDataUrl(dataUrl);
    const idx = photoItems.length;
    const id = `photo-${Date.now()}-${idx}`;

    // 黄金角螺旋均匀挂在圣诞树外层枝头
    const golden = 2.3999632;
    const t = 0.16 + ((idx * 0.37) % 0.62);
    const yT = TREE.bottom + t * (TREE.top - TREE.bottom);
    const angT = idx * golden + 0.55;
    const rT = envelope(t) * 1.07 + 0.24;
    const tp = new THREE.Vector3(Math.cos(angT) * rT, yT, Math.sin(angT) * rT);

    // 散开成星云时的优美外圈独立悬浮轨道（左前、中上、右前三点品字形展开，位于挂件外侧，绝不互相遮挡）
    const slotAngles = [2.18, 1.56, 0.94];
    const slotRadii = [8.5, 8.1, 8.6];
    const slotHeights = [4.9, 7.1, 5.1];
    const angS = slotAngles[idx % 3] + Math.floor(idx / 3) * 1.35;
    const rS = slotRadii[idx % 3] + Math.floor(idx / 3) * 1.1;
    const yS = slotHeights[idx % 3] + Math.floor(idx / 3) * 0.9;
    const sp = new THREE.Vector3(Math.cos(angS) * rS, yS, Math.sin(angS) * rS);

    const frame = new THREE.Group();
    frame.name = `tree-photo-frame-${idx}`;

    const card = new THREE.Mesh(frameCardGeo, frameCardMat);
    const goldRimMat = frameGoldMat.clone();
    const rim = new THREE.Mesh(frameRimGeo, goldRimMat);
    rim.position.y = 0.16;

    const picMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const picFront = new THREE.Mesh(framePhotoGeo, picMat);
    picFront.position.set(0, 0.16, 0.062);
    const picBack = new THREE.Mesh(framePhotoGeo, picMat);
    picBack.position.set(0, 0.16, -0.062);
    picBack.rotation.y = Math.PI;

    const ribbonRing = new THREE.Mesh(frameRingGeo, frameRibbonMat);
    ribbonRing.position.set(0, 1.36, 0);

    const hitPlane = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 2.75, 0.28),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitPlane.userData.photoId = id;
    hitPlane.userData.photoIndex = idx;

    frame.add(card, rim, picFront, picBack, ribbonRing, hitPlane);
    frame.traverse((o) => { if (o.isMesh) o.renderOrder = 6; });
    photoGroup.add(frame);
    photoHitMeshes.push(hitPlane);

    const item = {
      id,
      index: idx,
      name,
      dataUrl: compactUrl,
      tex,
      picMat,
      goldRimMat,
      frame,
      hitPlane,
      tp,
      sp,
      rotY: -angT + Math.PI * 0.5,
      seed: (idx * 0.271) % 1,
      hoverScale: 1.0,
      focusBlend: 0,
      isDefault: !!isDefault,
    };
    photoItems.push(item);
    if (persist && !isDefault) persistPhotos();
    return { id, index: idx, name, count: photoItems.length };
  }

  function addPhotoFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        addPhotoFromDataUrl(String(reader.result), file?.name || '冬日记忆', true, false)
          .then(resolve)
          .catch(reject);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function clearPhotos(restoreDefaults = false) {
    for (const it of photoItems) {
      photoGroup.remove(it.frame);
      it.tex.dispose();
      it.picMat.dispose();
      it.goldRimMat.dispose();
    }
    photoItems.length = 0;
    photoHitMeshes.length = 0;
    hoveredPhotoId = null;
    focusedIndex = -1;
    slideshowOn = false;
    focusHalo.visible = false;
    try { window.localStorage?.removeItem(PHOTO_STORAGE_KEY); } catch (_) {}
    if (restoreDefaults) seedDefaultPostcards();
  }

  function seedDefaultPostcards() {
    if (photoItems.length > 0) return;
    for (let k = 0; k < 3; k++) {
      const card = makeDefaultPostcardDataUrl(k);
      addPhotoFromDataUrl(card.dataUrl, card.name, false, true).catch(() => {});
    }
  }

  function exportPhotos() {
    return photoItems.slice(-16).map((p) => ({ name: p.name, dataUrl: p.dataUrl }));
  }

  async function applyPhotoPack(pack, { replace = true } = {}) {
    const list = Array.isArray(pack) ? pack : pack && Array.isArray(pack.photos) ? pack.photos : [];
    if (!list.length) return 0;
    if (replace) clearPhotos(false);
    let added = 0;
    for (const entry of list.slice(0, 16)) {
      const dataUrl = typeof entry === 'string' ? entry : entry && entry.dataUrl;
      if (typeof dataUrl !== 'string' || !dataUrl) continue;
      try {
        await addPhotoFromDataUrl(dataUrl, (entry && entry.name) || '冬日记忆', false, false);
        added++;
      } catch (_) {}
    }
    if (added > 0) persistPhotos();
    return added;
  }

  let loadedSaved = 0;
  try {
    const raw = window.localStorage?.getItem(PHOTO_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved)) {
        for (const entry of saved.slice(0, 16)) {
          if (entry && typeof entry.dataUrl === 'string') {
            loadedSaved++;
            addPhotoFromDataUrl(entry.dataUrl, entry.name || '冬日记忆', false, false).catch(() => {});
          }
        }
      }
    }
  } catch (_) {}
  // ── 内置照片包：分享版 HTML 把照片烘进来，收件人打开即可看到（无需导入）──
  if (loadedSaved === 0) {
    const preset = Array.isArray(window.__TREE_PHOTOS_PRESET) ? window.__TREE_PHOTOS_PRESET : null;
    if (preset && preset.length) {
      for (const entry of preset.slice(0, 16)) {
        const dataUrl = typeof entry === 'string' ? entry : entry && entry.dataUrl;
        if (typeof dataUrl !== 'string' || !dataUrl) continue;
        loadedSaved++;
        addPhotoFromDataUrl(dataUrl, (entry && entry.name) || '冬日记忆', false, false).catch(() => {});
      }
      if (loadedSaved > 0) setTimeout(persistPhotos, 1500);
    }
  }
  if (loadedSaved === 0) {
    // Round 51 首屏革命：将 3 张 512px 默认明信片 Canvas 生成与 JPEG 编码延后至首帧就绪后的空闲片，消除首屏同步卡顿
    const deferSeed = () => {
      if (photoItems.length === 0) seedDefaultPostcards();
    };
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(deferSeed, { timeout: 1400 });
    } else {
      setTimeout(deferSeed, 650);
    }
  }

  group.add(trunk, foliage, nebulaMorphPoints, nebula, nebulaSparkles, ...ornaments.meshes, lights, spiral, topStar.group, gifts.group, photoGroup, innerGlow, shyRippleMesh);

  // ⑦ LeiBox 灵感 · 河心圣诞树周边冰面极光与暖金星树倒影贴面（严格仅 1 Draw Call / 2 tris）
  const auroraIceReflMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uForm: { value: 1 },
      uDaylight: { value: 0 },
      uEnabled: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform float uForm;
      uniform float uDaylight;
      uniform float uEnabled;
      void main() {
        if (uEnabled < 0.5) discard;
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0 || r < 0.22) discard;
        float ang = atan(p.y, p.x);
        float ringEnv = smoothstep(0.22, 0.42, r) * smoothstep(1.0, 0.36, r);
        float ripple = 0.65 + 0.35 * sin(r * 24.0 - uTime * 1.35 + sin(ang * 5.0) * 1.2);
        float aurBand = pow(0.5 + 0.5 * sin(ang * 3.0 + r * 4.5 - uTime * 0.65), 2.2);
        vec3 warmTreeRefl = vec3(1.0, 0.78, 0.42) * smoothstep(0.76, 0.28, r) * (0.55 + 0.45 * uForm);
        vec3 aurCol = mix(vec3(0.18, 0.92, 0.62), vec3(0.16, 0.68, 0.92), smoothstep(0.32, 0.85, r));
        vec3 col = (warmTreeRefl * 0.22 + aurCol * aurBand * 0.18) * ringEnv * ripple * (1.0 - uDaylight * 0.82);
        float a = clamp(length(col) * 1.45, 0.0, 0.42);
        if (a < 0.008) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const auroraIceReflMesh = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 24.0), auroraIceReflMat);
  auroraIceReflMesh.name = 'island-tree-aurora-ice-reflection';
  auroraIceReflMesh.rotation.x = -Math.PI / 2;
  auroraIceReflMesh.position.y = 0.05;
  auroraIceReflMesh.renderOrder = 1;
  root.add(auroraIceReflMesh);

  // 隐形交互检测命中体（供准星中心射线瞄准检测）
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 5.2, 14.2, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 7.0;
  hitMesh.userData.isIslandTree = true;
  root.add(hitMesh);

  // 默认进入世界时已聚合成型态 (form = 1)
  let form = 1;
  let formTarget = 1;
  let themeIndex = 0;
  const themeColors = { orn: [], lights: [], spiralA: new THREE.Color(), spiralB: new THREE.Color(), dust: new THREE.Color(), star: new THREE.Color() };
  const themeTarget = { orn: [], lights: [], spiralA: new THREE.Color(), spiralB: new THREE.Color(), dust: new THREE.Color(), star: new THREE.Color() };
  for (let i = 0; i < 5; i++) { themeColors.orn.push(new THREE.Color()); themeTarget.orn.push(new THREE.Color()); }
  for (let i = 0; i < 4; i++) { themeColors.lights.push(new THREE.Color()); themeTarget.lights.push(new THREE.Color()); }

  function setTheme(theme, instant = false) {
    theme.ornaments.forEach((c, i) => themeTarget.orn[i].set(c));
    theme.lights.forEach((c, i) => themeTarget.lights[i].set(c));
    themeTarget.spiralA.set(theme.spiral[0]); themeTarget.spiralB.set(theme.spiral[1]);
    themeTarget.dust.set(theme.dust); themeTarget.star.set(theme.star);
    if (instant) blendTheme(1);
  }

  const tmpC = new THREE.Color();
  const glowColor = new THREE.Color('#ffad58');
  const tmpThemeC = new THREE.Color();
  function blendTheme(k) {
    themeColors.orn.forEach((c, i) => c.lerp(themeTarget.orn[i], k));
    themeColors.lights.forEach((c, i) => c.lerp(themeTarget.lights[i], k));
    themeColors.spiralA.lerp(themeTarget.spiralA, k); themeColors.spiralB.lerp(themeTarget.spiralB, k);
    themeColors.dust.lerp(themeTarget.dust, k); themeColors.star.lerp(themeTarget.star, k);
    const lu = lights.material.uniforms;
    [lu.uC0, lu.uC1, lu.uC2, lu.uC3].forEach((u, i) => u.value.copy(themeColors.lights[i]));
    spiral.material.uniforms.uColA.value.copy(themeColors.spiralA);
    spiral.material.uniforms.uColB.value.copy(themeColors.spiralB);
    foliage.material.uniforms.uDust.value.copy(themeColors.dust);
    foliagePack.morphMat.uniforms.uThemeTint.value.copy(themeColors.dust).lerp(themeColors.spiralA, 0.35);
    nebula.material.uniforms.uThemeTint.value.copy(themeColors.spiralA).lerp(themeColors.dust, 0.5);
    topStar.haloMat.uniforms.uColor.value.copy(themeColors.star);
    for (const it of ornaments.items) {
      if (it.kind !== 'ball') continue;
      tmpC.copy(themeColors.orn[it.colorSlot]);
      ornaments.balls.setColorAt(it.index, tmpC);
    }
    if (ornaments.balls.instanceColor) ornaments.balls.instanceColor.needsUpdate = true;
    glowColor.copy(themeColors.lights[1]).lerp(tmpThemeC.copy(themeColors.spiralA), 0.45);
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qs = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0), tumble = new THREE.Euler(), invQ = new THREE.Quaternion();
  // 预分配复用临时变量（Zero Per-Frame GC）
  const _localCam = new THREE.Vector3();
  const _focusTargetLocal = new THREE.Vector3();
  const _camFwdW = new THREE.Vector3();
  const _camUpW = new THREE.Vector3();
  const _camRightW = new THREE.Vector3();
  const _focusWorldPos = new THREE.Vector3();
  const _repelVec = new THREE.Vector3();
  const _bezMid = new THREE.Vector3();
  const _orbitPos = new THREE.Vector3();
  const _targetQ = new THREE.Quaternion();
  const _orbitEuler = new THREE.Euler();
  const _orbitQ = new THREE.Quaternion();
  const _lookM = new THREE.Matrix4();
  const _upY = new THREE.Vector3(0, 1, 0);

  let revealT = 1.08;
  const SPIN = 0.20;
  const spin = { angle: 0, vel: SPIN, dir: 1, target: SPIN };

  // ── Module A：星云 7 态 Ping-Pong 双缓冲变形状态机 ─────────────────────────
  const MORPH_DURATION = 1.4;
  let currentShape = 'swarm';
  let targetShape = 'swarm';
  let morphProgress = 1.0;
  let swarmWeight = 1.0;
  let heartWeight = 0.0;
  let shyWeight = 0.0;
  let nebulaAutoCycle = false;
  let nebulaCycleTimer = 0;
  const AUTO_CYCLE_ORDER = ['swarm', 'merry', 'heart', 'bear', 'hat', 'sleigh', 'shy'];

  function setNebulaShape(shapeId, { instant = false, autoScatter = false } = {}) {
    const nextId = NEBULA_SHAPE_MAP[shapeId] ? shapeId : 'swarm';
    if (autoScatter && formTarget > 0.35) {
      formTarget = 0;
    }
    const nextData = foliagePack.morphLib.getShape(nextId);
    if (instant) {
      foliagePack.targetPosA.set(nextData.pos);
      foliagePack.targetPosB.set(nextData.pos);
      foliagePack.targetColA.set(nextData.col);
      foliagePack.targetColB.set(nextData.col);
      foliagePack.attrPosA.needsUpdate = true;
      foliagePack.attrPosB.needsUpdate = true;
      foliagePack.attrColA.needsUpdate = true;
      foliagePack.attrColB.needsUpdate = true;
      currentShape = nextId;
      targetShape = nextId;
      morphProgress = 1.0;
      swarmWeight = nextId === 'swarm' ? 1.0 : 0.0;
      heartWeight = nextId === 'heart' ? 1.0 : 0.0;
      shyWeight = nextId === 'shy' ? 1.0 : 0.0;
      if (nextId === 'shy') {
        shyRippleProg = 0.25;
        shyRippleMesh.visible = true;
      }
      return NEBULA_SHAPE_MAP[nextId];
    }

    if (nextId === targetShape && morphProgress >= 0.999) {
      if (nextId === 'shy') {
        shyRippleProg = 0.0;
        shyRippleMesh.visible = true;
      }
      return NEBULA_SHAPE_MAP[nextId];
    }

    // Ping-Pong 拷贝：将当前终点写入 A 缓冲，新目标写入 B 缓冲
    const prevData = foliagePack.morphLib.getShape(targetShape);
    foliagePack.targetPosA.set(prevData.pos);
    foliagePack.targetColA.set(prevData.col);
    foliagePack.targetPosB.set(nextData.pos);
    foliagePack.targetColB.set(nextData.col);
    foliagePack.attrPosA.needsUpdate = true;
    foliagePack.attrPosB.needsUpdate = true;
    foliagePack.attrColA.needsUpdate = true;
    foliagePack.attrColB.needsUpdate = true;

    currentShape = targetShape;
    targetShape = nextId;
    morphProgress = 0.0;
    nebulaCycleTimer = 0;
    if (nextId === 'shy') {
      shyRippleProg = 0.0;
      shyRippleMesh.visible = true;
    }
    return NEBULA_SHAPE_MAP[nextId];
  }

  function cycleNebulaShape() {
    const idx = AUTO_CYCLE_ORDER.indexOf(targetShape);
    const next = AUTO_CYCLE_ORDER[(idx + 1) % AUTO_CYCLE_ORDER.length];
    return setNebulaShape(next, { autoScatter: true });
  }

  function triggerHeartShy({ instant = false } = {}) {
    if (formTarget > 0.35) {
      if (instant) form = formTarget = 0;
      else formTarget = 0;
    }
    const info = setNebulaShape('shy', { instant, autoScatter: true });
    shyRippleProg = instant ? 0.22 : 0.0;
    shyRippleMesh.visible = true;
    return info;
  }

  let baseParticleDensity = 1.0;
  // Round 54: 缓存 URL leibox2 开关避免每帧 new URLSearchParams 分配 GC，并为 5.2 万粒子与星云启用精确包围球视锥裁剪（背对河心岛 0 顶点发射）
  const _lb2UrlDisabled = (() => {
    if (typeof window === 'undefined') return false;
    try {
      const p = new URLSearchParams(window.location.search || '').get('leibox2');
      return p === '0' || p === 'false' || p === 'off';
    } catch (_) {
      return false;
    }
  })();
  const _treeCullSphere = new THREE.Sphere(new THREE.Vector3(0, 8.5, 0), 28.0);
  for (const ptObj of [foliage, nebulaMorphPoints, nebula, nebulaSparkles, lights, spiral]) {
    if (ptObj?.geometry) {
      ptObj.geometry.boundingSphere = _treeCullSphere;
      ptObj.frustumCulled = true;
    }
  }

  function update(dt, time, camera, daylight = 0) {
    const rate = 1.05;
    form += Math.sign(formTarget - form) * Math.min(Math.abs(formTarget - form), rate * dt);
    blendTheme(1 - Math.exp(-dt * 3.2));

    // 自动形态轮播（仅星云态启用时推进）
    if (nebulaAutoCycle && form < 0.35) {
      nebulaCycleTimer += dt;
      if (nebulaCycleTimer >= 6.5) {
        nebulaCycleTimer = 0;
        cycleNebulaShape();
      }
    }

    // 推进 Ping-Pong 形态变形进度与语义权重
    if (morphProgress < 1.0) {
      morphProgress = Math.min(1.0, morphProgress + dt / MORPH_DURATION);
      if (morphProgress >= 1.0) currentShape = targetShape;
    }
    const tgtSwarm = targetShape === 'swarm' ? 1.0 : 0.0;
    const tgtHeart = targetShape === 'heart' ? 1.0 : 0.0;
    const tgtShy   = targetShape === 'shy'   ? 1.0 : 0.0;
    const wLerp = 1 - Math.exp(-dt * 3.6);
    swarmWeight += (tgtSwarm - swarmWeight) * wLerp;
    heartWeight += (tgtHeart - heartWeight) * wLerp;
    shyWeight   += (tgtShy   - shyWeight)   * wLerp;
    const sculptVis = (1.0 - swarmWeight) * (1.0 - THREE.MathUtils.smoothstep(form, 0.15, 0.65));

    // 粉金星尘涟漪更新
    if (shyRippleProg < 1.0) {
      shyRippleProg = Math.min(1.0, shyRippleProg + dt * 0.62);
      shyRippleMat.uniforms.uProgress.value = shyRippleProg;
      shyRippleMat.uniforms.uTime.value = time;
      shyRippleMesh.visible = shyRippleProg < 0.995;
    } else {
      shyRippleMesh.visible = false;
    }

    // 自转 vs 具象雕塑智能对准观者（确保 Merry Christmas / 小熊 / 害羞表情正面可读，不背对玩家）
    const shouldFaceViewer = form < 0.48 && !!NEBULA_SHAPE_MAP[targetShape]?.orientToViewer && !!camera;
    if (shouldFaceViewer) {
      const targetYaw = Math.atan2(camera.position.x - root.position.x, camera.position.z - root.position.z);
      let dYaw = targetYaw - spin.angle;
      dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
      spin.angle += dYaw * Math.min(1, dt * 4.2);
      spin.vel *= Math.max(0, 1 - dt * 5.0);
    } else {
      spin.vel += (spin.target - spin.vel) * (1 - Math.exp(-dt * 2.8));
      spin.angle += spin.vel * dt;
    }
    group.rotation.y = spin.angle;
    // Round 17 动作 2：支持圣诞树受撞微倾与莉娜扶正（柔性弹簧阻尼归位）
    if (Math.abs(treeTiltTarget - treeTiltRad) > 1e-4 || Math.abs(treeTiltVel) > 1e-4) {
      const stiffness = 22.0;
      const damping = 7.4;
      const acc = (treeTiltTarget - treeTiltRad) * stiffness - treeTiltVel * damping;
      treeTiltVel += acc * Math.min(0.05, dt);
      treeTiltRad += treeTiltVel * Math.min(0.05, dt);
    }
    group.rotation.z = treeTiltRad;

    // Round 19 P1: 5.2 万粒子圣诞树远景距离自适应抽稀（28m 内 100% 满密度，超过 68m 平滑抽稀至 0.42x，显著降低室外远眺 Overdraw）
    if (camera) {
      const dxC = camera.position.x - root.position.x;
      const dzC = camera.position.z - root.position.z;
      const distCam = Math.hypot(dxC, dzC);
      const distFactor = distCam <= 28 ? 1.0 : (distCam >= 68 ? 0.42 : 1.0 - ((distCam - 28) / 40) * 0.58);
      const effDens = Math.max(0.32, Math.min(1.0, baseParticleDensity * distFactor));
      if (foliage.material?.uniforms?.uDensity) foliage.material.uniforms.uDensity.value = effDens;
      if (foliagePack.morphMat?.uniforms?.uDensity) foliagePack.morphMat.uniforms.uDensity.value = effDens;
    }

    // 星云完全展开时：全程保留所有彩球/拐杖糖/小星星挂件、12 个蝴蝶结礼盒与树顶大金星，编入三层倾斜星环优雅环绕星云主体
    const pureNebulaStage = form < 0.38 && focusDimBlend < 0.05;
    foliage.visible = form > 0.16;
    nebulaMorphPoints.visible = form < 0.85;
    nebula.visible = true;
    nebulaSparkles.visible = form < 0.96;
    lights.visible = form >= 0.35;
    spiral.visible = form >= 0.35;
    for (const m of ornaments.meshes) m.visible = true;
    gifts.group.visible = true;
    photoGroup.visible = !pureNebulaStage || focusDimBlend >= 0.05 || focusedIndex >= 0;
    const lb2On = _lb2UrlDisabled
      ? 0.0
      : (typeof window !== 'undefined' && typeof window.__FSV_LEIBOX2_ENABLED === 'boolean'
        ? (window.__FSV_LEIBOX2_ENABLED ? 1.0 : 0.0)
        : 1.0);
    if (foliage.material?.uniforms?.uAuroraMix) {
      foliage.material.uniforms.uAuroraMix.value = lb2On;
    }
    auroraIceReflMat.uniforms.uTime.value = time;
    auroraIceReflMat.uniforms.uForm.value = form;
    auroraIceReflMat.uniforms.uDaylight.value = daylight;
    auroraIceReflMat.uniforms.uEnabled.value = lb2On;
    auroraIceReflMesh.visible = lb2On > 0.5;

    for (const mat of [foliage.material, nebula.material, nebulaSparkles.material, lights.material]) {
      mat.uniforms.uForm.value = form;
      mat.uniforms.uTime.value = time;
      mat.uniforms.uDaylight.value = daylight;
    }
    const sculptRatio = 1.0 - swarmWeight;
    nebula.material.uniforms.uSculptWeight.value = sculptRatio;
    nebulaSparkles.material.uniforms.uSculptWeight.value = sculptRatio;
    const mu = foliagePack.morphMat.uniforms;
    mu.uForm.value = form;
    mu.uTime.value = time;
    mu.uDaylight.value = daylight;
    mu.uMorphT.value = morphProgress;
    mu.uSwarmWeight.value = swarmWeight;
    mu.uHeartWeight.value = heartWeight;
    mu.uShyWeight.value = shyWeight;

    spiral.material.uniforms.uTime.value = time;
    spiral.material.uniforms.uDaylight.value = daylight;
    spiral.material.uniforms.uSpread.value = 1.0 + (1.0 - form) * 0.85;
    revealT = Math.min(1.08, revealT + dt * 0.45);
    spiral.material.uniforms.uReveal.value = revealT;

    // 提前计算特写聚焦态与黄金目标位置，供挂件/礼盒避让与相框飞行共用
    if (form > 0.45 && focusedIndex >= 0) {
      focusedIndex = -1;
      slideshowOn = false;
    }
    if (slideshowOn && focusedIndex >= 0 && photoItems.length > 1 && form < 0.35) {
      slideshowTimer += dt;
      if (slideshowTimer >= 4.2) {
        slideshowTimer = 0;
        focusedIndex = (focusedIndex + 1) % photoItems.length;
      }
    }
    const focusActive = focusedIndex >= 0 && focusedIndex < photoItems.length && form < 0.38;
    focusDimBlend += ((focusActive ? 1 : 0) - focusDimBlend) * Math.min(1, dt * 4.5);
    mu.uFocusDim.value = focusDimBlend;

    if (camera) {
      photoGroup.updateWorldMatrix(true, false);
      _localCam.copy(camera.position);
      photoGroup.worldToLocal(_localCam);
      // 摄像机正前方 2.08 m 偏上 +0.28 m 处黄金中上位特写（彻底避开底部 3 层 UI 导航条与页码胶囊）
      camera.getWorldDirection(_camFwdW);
      _camUpW.set(0, 1, 0).applyQuaternion(camera.quaternion);
      _camRightW.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _focusWorldPos
        .copy(camera.position)
        .addScaledVector(_camFwdW, 2.08)
        .addScaledVector(_camUpW, 0.28 + Math.sin(time * 1.9) * 0.022);
      _focusTargetLocal.copy(_focusWorldPos);
      photoGroup.worldToLocal(_focusTargetLocal);
    }

    const eSmooth = form * form * (3 - 2 * form);
    const orbitBlend = 1 - eSmooth;
    for (const it of ornaments.items) {
      // 三层错角倾斜行星光环轨道（彩球/拐杖糖/小金星/礼盒在星云模式保留并优雅环绕星云主体）
      const ringLayer = it.kind === 'gift' ? 2 : ((it.kind === 'cane' || it.kind === 'star') ? 1 : (it.index % 3));
      const baseRingR = ringLayer === 0 ? (6.4 + it.delay * 2.0) : (ringLayer === 1 ? (8.3 + it.delay * 2.2) : (10.2 + it.delay * 2.6));
      const ringTilt = ringLayer === 0 ? 0.25 : (ringLayer === 1 ? -0.22 : 0.17);
      const ringSpd = ringLayer === 0 ? 0.28 : (ringLayer === 1 ? -0.21 : 0.16);
      const orbAng = it.rotY + it.delay * Math.PI * 2 + time * ringSpd;
      const expandR = baseRingR * (1 + sculptVis * orbitBlend * 0.30);
      const ox = Math.cos(orbAng) * expandR;
      const oz = Math.sin(orbAng) * expandR;
      const oy = Math.max(
        2.1,
        (ringLayer === 0 ? 5.8 : (ringLayer === 1 ? 7.6 : 6.6))
          + Math.sin(orbAng + ringLayer * 1.35) * expandR * Math.sin(ringTilt)
          + Math.sin(time * 0.85 + it.delay * 18.0) * 0.42
      );
      const swirlArc = Math.sin(eSmooth * Math.PI) * 1.15;
      const rT = Math.hypot(it.tp.x, it.tp.z), aT = Math.atan2(it.tp.z, it.tp.x);
      let dAng = aT - orbAng + Math.PI;
      dAng = dAng - Math.floor(dAng / (Math.PI * 2)) * Math.PI * 2 - Math.PI;
      const curA = orbAng + dAng * eSmooth + (1 - eSmooth) * eSmooth * 2.2;
      const curR = expandR + (rT - expandR) * eSmooth;
      pv.set(Math.cos(curA) * curR, oy + (it.tp.y - oy) * eSmooth + swirlArc, Math.sin(curA) * curR);
      const e = eSmooth;

      if (camera && focusDimBlend > 0.02 && e < 0.5) {
        _repelVec.copy(pv).sub(_focusTargetLocal);
        const d = _repelVec.length();
        if (d < 5.2) {
          if (d < 0.01) _repelVec.set(1, 0.2, 0);
          else _repelVec.divideScalar(d);
          pv.addScaledVector(_repelVec, (5.2 - d) * 1.15 * focusDimBlend);
        }
      }
      if (it.kind === 'ball' && !it.extra) {
        q.setFromAxisAngle(yAxis, it.rotY + time * 0.35 * orbitBlend);
      } else {
        tumble.set(time * 0.65 + it.delay * 9, it.rotY + time * 0.55, time * 0.38);
        qs.setFromEuler(tumble);
        q.setFromAxisAngle(yAxis, it.rotY).slerp(qs, orbitBlend);
      }
      const focusShrink = (1 - focusDimBlend * orbitBlend * 0.22) * (1 - sculptVis * orbitBlend * 0.26);
      const baseOrnScale = it.extra
        ? Math.max(0.0001, it.scale * Math.pow(orbitBlend, 0.55) * 0.94)
        : it.scale * (0.86 + 0.14 * e);
      sv.setScalar(baseOrnScale * focusShrink);
      m4.compose(pv, q, sv);
      it.mesh.setMatrixAt(it.index, m4);
      if (it.also) it.also.setMatrixAt(it.index, m4);
    }
    for (const m of ornaments.meshes) m.instanceMatrix.needsUpdate = true;

    const trunkK = THREE.MathUtils.smoothstep(form, 0.82, 1.0);
    trunk.material.opacity = trunkK;
    trunk.material.depthWrite = trunkK > 0.95;
    trunk.visible = trunkK > 0.005;

    for (let gi = 0; gi < gifts.gifts.length; gi++) {
      const gft = gifts.gifts[gi];
      // 12 个树下精美礼盒在星云模式升空组成中低层倾斜光环，环绕星云缓慢自转
      const gAng0 = (gi / gifts.gifts.length) * Math.PI * 2;
      const gOrbAng = gAng0 + time * (0.22 + (gi % 2) * 0.04);
      const gRingR = (7.2 + (gi % 3) * 1.15) * (1 + sculptVis * orbitBlend * 0.28);
      const gOrbY = Math.max(
        2.3,
        4.6 + Math.sin(gOrbAng + 0.55) * 1.75 + Math.cos(time * 0.72 + gi * 1.35) * 0.38
      );
      const rT = Math.hypot(gft.tp.x, gft.tp.z), aT = Math.atan2(gft.tp.z, gft.tp.x);
      let dAng = aT - gOrbAng + Math.PI;
      dAng = dAng - Math.floor(dAng / (Math.PI * 2)) * Math.PI * 2 - Math.PI;
      const curA = gOrbAng + dAng * eSmooth + (1 - eSmooth) * eSmooth * 2.1;
      const curR = gRingR + (rT - gRingR) * eSmooth;
      pv.set(
        Math.cos(curA) * curR,
        gOrbY + (gft.tp.y - gOrbY) * eSmooth + Math.sin(eSmooth * Math.PI) * 1.1,
        Math.sin(curA) * curR,
      );
      const e = eSmooth;
      if (camera && focusDimBlend > 0.02 && e < 0.5) {
        _repelVec.copy(pv).sub(_focusTargetLocal);
        const d = _repelVec.length();
        if (d < 6.0) {
          if (d < 0.01) _repelVec.set(1, -0.3, 0);
          else _repelVec.divideScalar(d);
          pv.addScaledVector(_repelVec, (6.0 - d) * 1.35 * focusDimBlend);
        }
      }
      const tumbleK = orbitBlend;
      gft.ang.addScaledVector(gft.spin, dt * 0.75 * tumbleK);
      const animScale = (0.90 + 0.10 * e) * (1 - focusDimBlend * tumbleK * 0.22) * (1 - sculptVis * tumbleK * 0.22);
      if (gft.instMesh) {
        tumble.set(gft.ang.x * tumbleK, gft.rotY + gft.ang.y * tumbleK, gft.ang.z * tumbleK);
        q.setFromEuler(tumble);
        sv.setScalar(gft.baseScale * animScale);
        m4.compose(pv, q, sv);
        gft.instMesh.setMatrixAt(gft.instIdx, m4);
      } else {
        gft.g.position.copy(pv);
        gft.g.rotation.set(gft.ang.x * tumbleK, gft.rotY + gft.ang.y * tumbleK, gft.ang.z * tumbleK);
        gft.g.scale.setScalar(animScale);
        gft.shadow.material.opacity = 0.82 * Math.pow(e, 4);
      }
    }
    if (gifts.instMeshes?.length) {
      for (const im of gifts.instMeshes) im.instanceMatrix.needsUpdate = true;
      if (gifts.sharedShadowMat) gifts.sharedShadowMat.opacity = 0.82 * Math.pow(eSmooth, 4);
    }
    gifts.treeShadow.material.opacity = 0.65 * THREE.MathUtils.smoothstep(form, 0.6, 1.0);

    // 聚焦特写或具象点云雕塑态时，柔和压低背景星云大雾团与杂散星尘干扰，让主角绝对清晰
    const focusDimFactor = 1.0 - focusDimBlend * 0.42;
    nebula.material.uniforms.uDaylight.value = Math.min(1, daylight + focusDimBlend * 0.38 + sculptVis * 0.65);
    nebulaSparkles.material.uniforms.uDaylight.value = Math.min(1, daylight + focusDimBlend * 0.42 + sculptVis * 0.72);
    lights.material.uniforms.uDaylight.value = Math.min(1, daylight + focusDimBlend * 0.35 + sculptVis * 0.68);
    topStar.group.visible = true;

    let focusedFrameRef = null;
    for (let i = 0; i < photoItems.length; i++) {
      const p = photoItems[i];
      const e = morphCPU(_orbitPos, p.tp, p.sp, p.seed, form, time);
      const isFocused = focusActive && i === focusedIndex;
      p.focusBlend += ((isFocused ? 1 : 0) - p.focusBlend) * Math.min(1, dt * 4.8);
      const fb = p.focusBlend;

      if (camera && fb > 0.002) {
        // 二次贝塞尔平滑弧线飞行（带优雅上拱与轻盈侧弧，绝不生硬直线瞬移）
        const tB = fb * fb * (3 - 2 * fb);
        _bezMid.copy(_orbitPos).lerp(_focusTargetLocal, 0.5);
        _bezMid.y += 1.85 * Math.sin(tB * Math.PI);
        const invT = 1 - tB;
        p.frame.position.set(
          invT * invT * _orbitPos.x + 2 * invT * tB * _bezMid.x + tB * tB * _focusTargetLocal.x,
          invT * invT * _orbitPos.y + 2 * invT * tB * _bezMid.y + tB * tB * _focusTargetLocal.y,
          invT * invT * _orbitPos.z + 2 * invT * tB * _bezMid.z + tB * tB * _focusTargetLocal.z,
        );
      } else {
        // 其余未选中照片在聚焦或具象雕塑展示时退让至外缘，避免遮挡文字与雕塑
        if ((focusDimBlend > 0.01 || sculptVis > 0.02) && e < 0.45) {
          _orbitPos.multiplyScalar(1 + focusDimBlend * 0.24 + sculptVis * 0.42);
        }
        p.frame.position.copy(_orbitPos);
      }

      const isHover = hoveredPhotoId === p.id;
      const baseScale = (isHover ? 1.20 : 1.0) * (1.24 - 0.24 * e) * (1.0 - (1 - fb) * focusDimBlend * 0.26) * (1.0 - (1 - fb) * sculptVis * 0.48);
      // 镜头前 2.08m 黄金中上位尺度（完整展示顶部与底部手写标题，下方留出宽敞空间不压胶囊 UI）
      const focusScale = 0.56;
      const targetS = THREE.MathUtils.lerp(baseScale, focusScale, fb);
      p.hoverScale += (targetS - p.hoverScale) * Math.min(1, dt * 9.0);
      p.frame.scale.setScalar(p.hoverScale);
      p.goldRimMat.emissiveIntensity = isFocused ? 1.35 : (isHover ? 1.25 : (0.52 + (1 - e) * 0.35) * focusDimFactor);

      const swayZ = Math.sin(time * 1.5 + i * 1.4) * (0.045 * e + 0.05 * (1 - e) * (1 - fb * 0.7));
      if (camera && e < 0.45) {
        const faceYaw = Math.atan2(_localCam.x - p.frame.position.x, _localCam.z - p.frame.position.z);
        _orbitEuler.set(Math.cos(time * 1.0 + i) * 0.04, faceYaw + Math.sin(time * 0.6 + i) * 0.06, swayZ);
        _orbitQ.setFromEuler(_orbitEuler);
        if (fb > 0.01) {
          // 精确垂直面向摄像机 + 极优雅的微幅呼吸浮摆
          _lookM.lookAt(_localCam, p.frame.position, _upY);
          _targetQ.setFromRotationMatrix(_lookM);
          p.frame.quaternion.copy(_orbitQ).slerp(_targetQ, fb);
          p.frame.rotateZ(Math.sin(time * 1.4) * 0.025 * fb);
        } else {
          p.frame.quaternion.copy(_orbitQ);
        }
      } else {
        const outYaw = Math.atan2(p.frame.position.x, p.frame.position.z);
        p.frame.rotation.set(0, outYaw, swayZ);
      }

      if (isFocused) focusedFrameRef = p.frame;
    }

    // 聚焦特写四周柔和旋转的金色星尘光晕环
    if (focusedFrameRef && focusDimBlend > 0.05 && camera) {
      focusHalo.visible = true;
      focusHalo.position.copy(focusedFrameRef.position);
      focusHalo.quaternion.copy(focusedFrameRef.quaternion);
      focusHalo.translateZ(-0.12);
      focusHalo.scale.setScalar(0.68 * (0.90 + 0.10 * focusDimBlend));
      focusHaloMat.uniforms.uTime.value = time;
      focusHaloMat.uniforms.uOpacity.value = 0.98 * focusDimBlend;
    } else {
      focusHalo.visible = false;
    }

    // 树顶大星星始终保留：树态坐镇树冠，星云态升至星云冠顶轻盈环绕自转并保持柔和暖金星晕
    const nightBoost = 1.0 - daylight * 0.45;
    const starVisK = THREE.MathUtils.smoothstep(form, 0.35, 0.85);
    const crownOrbitR = 1.55 * orbitBlend;
    topStar.group.position.set(
      Math.cos(time * 0.38) * crownOrbitR,
      TREE.starY + (0.55 + Math.sin(time * 1.1) * 0.28) * orbitBlend,
      Math.sin(time * 0.38) * crownOrbitR,
    );
    topStar.star.rotation.y = Math.sin(time * 0.8) * 0.35 + time * 0.55 * orbitBlend;
    topStar.haloMat.uniforms.uAmp.value = 0.42 * nightBoost * (0.56 + 0.44 * starVisK);
    topStar.light.intensity = (6.5 * starVisK + 2.0 * (1 - starVisK)) * nightBoost;
    topStar.light.color.copy(themeColors.star);
    topStar.mat.emissive.copy(themeColors.star);
    topStar.mat.emissiveIntensity = 1.35 * nightBoost;

    if (camera) {
      group.getWorldQuaternion(invQ).invert();
      topStar.group.quaternion.copy(invQ).multiply(camera.quaternion);
    }

    const lit = THREE.MathUtils.smoothstep(form, 0.45, 1.0);
    innerGlow.intensity = (20 * lit + 1.4 * (1 - lit)) * nightBoost;
    innerGlow.color.copy(glowColor);
  }

  const _topStarWorldVec = new THREE.Vector3();
  let treeTiltRad = 0;
  let treeTiltTarget = 0;
  let treeTiltVel = 0;

  setTheme(ISLAND_THEMES[0], true);
  // 首帧立刻同步初始矩阵
  update(0.016, 0, null, 0);

  return {
    root,
    group,
    hitMesh,
    starGroup: topStar.group,
    getTopStarWorldPosition(out = _topStarWorldVec) {
      root.updateMatrixWorld(true);
      topStar.group.getWorldPosition(out);
      return out;
    },
    knockTreeTilt(angleRad = 0.22) {
      treeTiltTarget = THREE.MathUtils.clamp(Number(angleRad) || 0.22, -0.38, 0.38);
      treeTiltVel = Math.sign(treeTiltTarget || 1) * 0.65;
      return treeTiltTarget;
    },
    setTreeTilt(angleRad = 0, { immediate = false } = {}) {
      const clamped = THREE.MathUtils.clamp(Number(angleRad) || 0, -0.38, 0.38);
      treeTiltTarget = clamped;
      if (immediate) {
        treeTiltRad = clamped;
        treeTiltVel = 0;
        group.rotation.z = clamped;
      }
      return treeTiltTarget;
    },
    getTreeTiltState() {
      return { tiltRad: +treeTiltRad.toFixed(4), targetRad: +treeTiltTarget.toFixed(4) };
    },
    get form() { return form; },
    get formTarget() { return formTarget; },
    get themeIndex() { return themeIndex; },
    get themeName() { return ISLAND_THEMES[themeIndex].name; },
    get glowColor() { return glowColor; },
    get glowStrength() { return THREE.MathUtils.smoothstep(form, 0.45, 1.0); },
    setFormTarget(v) { formTarget = v; },
    setFormImmediate(v) { form = formTarget = v; },
    setThemeByIndex(idx, instant = false) {
      themeIndex = ((idx % ISLAND_THEMES.length) + ISLAND_THEMES.length) % ISLAND_THEMES.length;
      setTheme(ISLAND_THEMES[themeIndex], instant);
      return ISLAND_THEMES[themeIndex];
    },
    nextTheme(instant = false) {
      return this.setThemeByIndex(themeIndex + 1, instant);
    },
    setSpinTarget(dir, boost = 1.0) {
      if (dir !== 0) spin.dir = Math.sign(dir);
      spin.target = spin.dir * SPIN * boost;
    },
    nudgeSpin(deltaRad) {
      spin.angle += deltaRad;
      if (Math.abs(deltaRad) > 0.002) {
        spin.dir = Math.sign(deltaRad);
        spin.vel = spin.dir * Math.min(2.2, Math.abs(deltaRad) * 8);
        spin.target = spin.dir * SPIN;
      }
    },
    resetSpin() {
      spin.target = spin.dir * SPIN;
    },
    photoHitMeshes,
    PHOTO_STORAGE_KEY,
    exportPhotos,
    applyPhotoPack,
    addPhotoFromFile,
    addPhotoFromDataUrl,
    clearPhotos,
    setHoveredPhoto(id) { hoveredPhotoId = id || null; },
    focusPhoto(index) {
      if (photoItems.length === 0) return -1;
      const n = photoItems.length;
      focusedIndex = ((index % n) + n) % n;
      slideshowTimer = 0;
      return focusedIndex;
    },
    focusPhotoById(id) {
      const idx = photoItems.findIndex((p) => p.id === id);
      if (idx < 0) return -1;
      focusedIndex = idx;
      slideshowTimer = 0;
      return focusedIndex;
    },
    nextPhoto() {
      if (photoItems.length === 0) return -1;
      focusedIndex = focusedIndex < 0 ? 0 : (focusedIndex + 1) % photoItems.length;
      slideshowTimer = 0;
      return focusedIndex;
    },
    prevPhoto() {
      if (photoItems.length === 0) return -1;
      const n = photoItems.length;
      focusedIndex = focusedIndex < 0 ? n - 1 : (focusedIndex - 1 + n) % n;
      slideshowTimer = 0;
      return focusedIndex;
    },
    exitPhotoFocus() {
      focusedIndex = -1;
      slideshowOn = false;
      slideshowTimer = 0;
    },
    toggleSlideshow() {
      if (photoItems.length === 0) return false;
      slideshowOn = !slideshowOn;
      if (slideshowOn && focusedIndex < 0) focusedIndex = 0;
      slideshowTimer = 0;
      return slideshowOn;
    },
    getFocusState() {
      const cur = (focusedIndex >= 0 && focusedIndex < photoItems.length) ? photoItems[focusedIndex] : null;
      return {
        active: !!cur && form < 0.45,
        index: focusedIndex,
        total: photoItems.length,
        name: cur ? cur.name : '',
        slideshow: slideshowOn,
        focusBlend: cur ? +cur.focusBlend.toFixed(2) : 0,
      };
    },
    getPhotos() {
      return photoItems.map((p) => ({
        id: p.id,
        index: p.index,
        name: p.name,
        dataUrl: p.dataUrl,
        worldPos: p.frame.getWorldPosition(new THREE.Vector3()).toArray().map((n) => +n.toFixed(2)),
      }));
    },
    getPhotoById(id) {
      return photoItems.find((p) => p.id === id) || null;
    },
    // Module A：7 态星云鸟群变形与比心害羞公开 API
    nebulaShapes: NEBULA_SHAPES,
    nebulaShapeIds: NEBULA_SHAPE_IDS,
    setNebulaShape,
    cycleNebulaShape,
    triggerHeartShy,
    setNebulaAutoCycle(on) {
      nebulaAutoCycle = !!on;
      nebulaCycleTimer = 0;
      return nebulaAutoCycle;
    },
    getNebulaState() {
      return {
        currentShape,
        targetShape,
        morphProgress: +morphProgress.toFixed(3),
        swarmWeight: +swarmWeight.toFixed(3),
        heartWeight: +heartWeight.toFixed(3),
        shyWeight: +shyWeight.toFixed(3),
        autoCycle: nebulaAutoCycle,
        form: +form.toFixed(3),
        timingsMs: foliagePack.morphLib.getTimings(),
        hasMorphAttributes: !!(
          foliage.geometry.attributes.aTargetPosA &&
          foliage.geometry.attributes.aTargetPosB &&
          foliage.geometry.attributes.aTargetColA &&
          foliage.geometry.attributes.aTargetColB &&
          foliage.geometry.attributes.aMorphSeed
        ),
      };
    },
    setParticleDensity(d) {
      const clamped = Math.max(0.35, Math.min(1.0, Number(d) || 1.0));
      baseParticleDensity = clamped;
      if (foliage.material?.uniforms?.uDensity) foliage.material.uniforms.uDensity.value = clamped;
      if (foliagePack.morphMat?.uniforms?.uDensity) foliagePack.morphMat.uniforms.uDensity.value = clamped;
      return clamped;
    },
    update,
  };
}
