import * as THREE from "../../vendor/three.module.min.js";
import {
  box,
  bevelBox,
  cylinder,
  sphere,
  torus,
  lathe,
  tube,
  pillowMesh,
  group,
  setInteractive,
  createStarGeometry,
  createGlowSprite,
  contactShadowDecal,
  snapToLocalY,
} from "./primitives.js";
import { ROOM_SPEC } from "./room.js?v=20261218r16";
import { createShreddedPhotoTree } from "./shredded-photo-tree.js";

const STAR_BURST_VERT = /* glsl */ `
  precision highp float;
  uniform float uProgress;
  uniform float uPixelRatio;
  attribute vec3 aDirection;
  attribute float aSize;
  attribute float aPhase;
  varying float vAlpha;
  void main() {
    float p = clamp(uProgress, 0.0, 1.0);
    float sw = p * (3.2 + aPhase * 2.0);
    vec3 off = aDirection * (p * (0.32 + aPhase * 0.34));
    float cs = cos(sw), sn = sin(sw);
    off.xz = mat2(cs, -sn, sn, cs) * off.xz;
    off.y += p * (0.32 + aPhase * 0.55);
    vec4 mv = modelViewMatrix * vec4(position + off, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (1.0 - p * 0.62) * (88.0 / max(0.25, -mv.z));
    vAlpha = smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.6, 1.0, p));
  }
`;

const STAR_BURST_FRAG = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float core = smoothstep(0.5, 0.03, length(p));
    float a = core * 0.85 * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(mix(vec3(2.4, 1.1, 0.3), vec3(4.6, 3.2, 1.2), core), a);
  }
`;

// 热可可杯口自定义 GLSL 柔软卷曲渐隐热气着色器
const COCOA_STEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBoost;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(uv.y * 6.5 - uTime * (1.8 + uBoost * 0.6)) * 0.016 * uv.y;
    p.x += wave;
    p.z += cos(uv.y * 5.2 - uTime * 1.5) * 0.012 * uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const COCOA_STEAM_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBoost;
  uniform float uSeed;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.7);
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
    for (int i = 0; i < 4; i++) { v += noise(p) * a; p = p * 2.04 + vec2(2.7, 4.3); a *= 0.5; }
    return v;
  }
  void main() {
    vec2 uv = vUv;
    float t = uTime * (0.68 + uBoost * 0.28) + uSeed * 4.0;
    float curl = sin(uv.y * 7.8 - t * 2.2 + uSeed * 3.1) * (0.08 + 0.14 * uv.y);
    float dx = abs((uv.x - 0.5) - curl);
    float width = 0.14 + uv.y * 0.26;
    float ribbon = 1.0 - smoothstep(width * 0.30, width, dx);
    float n = fbm(vec2(uv.x * 3.4 + uSeed, uv.y * 4.0 - t * 1.15));
    float env = smoothstep(0.0, 0.14, uv.y) * (1.0 - smoothstep(0.56, 1.0, uv.y));
    float a = ribbon * env * smoothstep(0.16, 0.72, n) * (0.48 + uBoost * 0.22);
    if (a < 0.01) discard;
    vec3 col = mix(vec3(0.95, 0.91, 0.86), vec3(1.0, 0.98, 0.95), uv.y);
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.68));
  }
`;

// 车削北欧实木椅/桌腿
function createTurnedLeg(height, rTop, rBot, material) {
  const pts = [
    [rBot, 0],
    [rBot * 1.18, height * 0.14],
    [rBot * 0.92, height * 0.28],
    [rTop * 0.88, height * 0.72],
    [rTop * 1.08, height * 0.86],
    [rTop, height],
  ];
  return lathe(pts, material, 14);
}

// 垂坠针织格纹毛毯（有机平滑弯曲网格，搭在沙发或扶手椅扶手上）
function createDrapedThrow(material) {
  const cols = 10, rows = 18;
  const pos = [], uvs = [], idx = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    // 沿扶手外侧垂下 → 跨过扶手顶 → 搭到坐垫边缘
    let y, x;
    if (v < 0.45) {
      const t = v / 0.45;
      x = 0.06 + Math.sin(t * Math.PI) * 0.025;
      y = 0.16 + t * 0.46;
    } else if (v < 0.65) {
      const t = (v - 0.45) / 0.2;
      x = 0.06 - t * 0.18;
      y = 0.62 + Math.sin(t * Math.PI) * 0.025;
    } else {
      const t = (v - 0.65) / 0.35;
      x = -0.12 - t * 0.14;
      y = 0.62 - t * 0.16;
    }
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const z = (u - 0.5) * 0.54;
      const ripple = Math.sin(u * Math.PI * 5 + v * 3) * 0.012;
      pos.push(x + ripple, y, z);
      uvs.push(u, v);
      if (r < rows && c < cols) {
        const a = r * (cols + 1) + c, b = a + 1, cc = a + cols + 1, d = cc + 1;
        idx.push(a, cc, b, b, cc, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 北欧实木框架双人沙发
function createNordicSofa(materials) {
  const sofa = group("nordic-sofa");
  const w = 1.66, d = 0.78;
  // 4 根车削实木腿
  for (const [lx, lz] of [[-0.72, -0.28], [0.72, -0.28], [-0.72, 0.28], [0.72, 0.28]]) {
    const leg = createTurnedLeg(0.22, 0.028, 0.018, materials.darkOak);
    leg.position.set(lx, 0, lz);
    sofa.add(leg);
  }
  // 实木框架底座与两侧实木扶手
  sofa.add(bevelBox(w, 0.075, d, 0.01, materials.darkOak, 0, 0.255, 0));
  for (const sx of [-1, 1]) {
    sofa.add(bevelBox(0.085, 0.36, d - 0.04, 0.014, materials.darkOak, sx * (w / 2 - 0.04), 0.45, 0));
  }
  // 两块饱满软包坐垫与两块靠背垫
  for (const cx of [-0.37, 0.37]) {
    sofa.add(bevelBox(0.72, 0.14, 0.64, 0.032, materials.sofaFabric, cx, 0.36, 0.04));
    const back = bevelBox(0.72, 0.44, 0.14, 0.032, materials.sofaFabric, cx, 0.62, -0.26);
    back.rotation.x = -0.14;
    sofa.add(back);
  }
  // 实木背框
  sofa.add(bevelBox(w, 0.46, 0.045, 0.008, materials.darkOak, 0, 0.56, -0.36));

  // 3 个有机褶皱抱枕
  const p1 = pillowMesh(0.34, 0.30, 0.11, materials.linenCream);
  p1.position.set(-0.46, 0.56, -0.11);
  p1.rotation.set(-0.18, 0.22, 0.08);
  const p2 = pillowMesh(0.32, 0.28, 0.11, materials.crimsonFabric);
  p2.position.set(0.42, 0.55, -0.11);
  p2.rotation.set(-0.16, -0.24, -0.06);
  const p3 = pillowMesh(0.28, 0.24, 0.10, materials.plaid);
  p3.position.set(0.02, 0.54, -0.14);
  p3.rotation.set(-0.22, 0.05, 0.02);
  sofa.add(p1, p2, p3);

  // 搭在右扶手上的针织格纹毛毯
  const throwBlanket = createDrapedThrow(materials.plaid);
  throwBlanket.position.set(w / 2 - 0.02, 0, 0.05);
  sofa.add(throwBlanket);

  return sofa;
}

// 扶手椅专属平滑垂坠针织毛毯（完整包裹在右扶手外侧上方，零穿插木扶手、平滑柔和垂褶）
function createArmchairBlanket(material) {
  const cols = 12, rows = 20;
  const pos = [], uvs = [], idx = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    let x, y;
    // 扶手木板中心 x = 0.34, 宽 0.065 (范围 [0.307, 0.373]), 顶面 y = 0.58
    if (v < 0.50) {
      // 扶手外侧自然垂落（严格位于 x >= 0.388 外侧，绝不穿进木扶手）
      const t = v / 0.50;
      x = 0.398 - t * 0.008 + Math.sin(t * Math.PI) * 0.010;
      y = 0.16 + t * 0.425;
    } else if (v < 0.70) {
      // 柔和拱起跨过扶手顶面 (y = 0.595)
      const t = (v - 0.50) / 0.20;
      x = 0.390 - t * 0.095;
      y = 0.585 + Math.sin(t * Math.PI) * 0.018;
    } else {
      // 垂搭到坐垫边缘
      const t = (v - 0.70) / 0.30;
      x = 0.295 - t * 0.065;
      y = 0.585 - t * 0.145;
    }
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const z = (u - 0.5) * 0.38;
      // 细腻平滑的垂褶波动（极小振幅避免硬锯齿）
      const gentleFold = Math.sin(u * Math.PI * 3.0 + v * 1.4) * 0.006 * (1 - Math.abs(v - 0.5) * 0.4);
      pos.push(x + gentleFold, y, z);
      uvs.push(u, v);
      if (r < rows && c < cols) {
        const a = r * (cols + 1) + c, b = a + 1, cc = a + cols + 1, d = cc + 1;
        idx.push(a, cc, b, b, cc, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 北欧实木框架格子布艺单人扶手椅（MeshPhysicalMaterial 绒面光泽 + 温暖抱枕 + 平滑羊毛毯）
function createLoungeChair(materials) {
  const ch = group("nordic-armchair");
  for (const [lx, lz] of [[-0.31, -0.28], [0.31, -0.28], [-0.31, 0.26], [0.31, 0.26]]) {
    const leg = createTurnedLeg(0.24, 0.025, 0.017, materials.darkOak);
    leg.position.set(lx, 0, lz);
    ch.add(leg);
  }
  ch.add(bevelBox(0.72, 0.065, 0.66, 0.01, materials.darkOak, 0, 0.27, 0));
  for (const sx of [-1, 1]) {
    ch.add(bevelBox(0.065, 0.30, 0.62, 0.012, materials.darkOak, sx * 0.34, 0.43, 0));
  }
  ch.add(bevelBox(0.60, 0.13, 0.56, 0.032, materials.plaid, 0, 0.365, 0.03, { segments: 3 }));
  const back = bevelBox(0.60, 0.44, 0.12, 0.032, materials.plaid, 0, 0.61, -0.23, { segments: 3 });
  back.rotation.x = -0.18;
  ch.add(back);
  const pil = pillowMesh(0.32, 0.26, 0.11, materials.creamWool);
  pil.position.set(0.01, 0.55, -0.09);
  pil.rotation.set(-0.22, 0.12, 0.05);
  ch.add(pil);
  // 贴合扶手外侧平滑垂坠的暖米针织毛毯（零穿插、零锯齿）
  const shawl = createArmchairBlanket(materials.creamWool);
  ch.add(shawl);
  return ch;
}

// 地毯边缘翻毛皮羊羔毛家居拖鞋（一对自然微斜摆放）
function createShearlingSlippers(materials) {
  const pair = group("shearling-slippers");
  for (const [sx, sz, rotY] of [[-0.075, 0.0, 0.14], [0.078, 0.035, -0.18]]) {
    const sl = group();
    // 深棕微厚防滑橡胶底
    sl.add(bevelBox(0.092, 0.014, 0.235, 0.006, materials.charredWood, 0, 0.007, 0));
    // 翻毛皮包头鞋身
    const upper = sphere(0.048, materials.suedeSlipper, 0, 0.034, -0.028, { ws: 14, hs: 10 });
    upper.scale.set(0.98, 0.76, 1.85);
    sl.add(upper);
    // 蓬松奶油白羊羔毛翻口鞋领 + 暖绒内垫
    const collar = torus(0.044, 0.014, materials.creamWool, 0, 0.042, 0.035, 8, 18, { cast: false });
    collar.rotation.x = Math.PI / 2 - 0.18;
    collar.scale.set(1.02, 1.32, 1.0);
    sl.add(collar);
    sl.add(bevelBox(0.072, 0.012, 0.17, 0.004, materials.creamWool, 0, 0.017, 0.012, { cast: false }));
    sl.position.set(sx, 0, sz);
    sl.rotation.y = rotY;
    pair.add(sl);
  }
  return pair;
}

// 立体层次松果（用于茶几叙事点缀）
function createPineCone(materials, scale = 1.0) {
  const pc = group("pine-cone");
  for (let tier = 0; tier < 5; tier++) {
    const y = 0.008 + tier * 0.011;
    const rad = [0.013, 0.019, 0.018, 0.013, 0.007][tier];
    const cnt = tier === 4 ? 4 : 6;
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * Math.PI * 2 + tier * 0.55;
      const sc = bevelBox(0.011, 0.013, 0.006, 0.002, materials.pineCone, Math.cos(a) * rad, y, Math.sin(a) * rad, { cast: false });
      sc.rotation.set(0.38, -a + Math.PI / 2, 0);
      pc.add(sc);
    }
  }
  pc.scale.setScalar(scale);
  return pc;
}

// 复古黄铜圆框阅读眼镜（优雅置于《守灯人手记》旁）
function createBrassGlasses(materials) {
  const gl = group("brass-glasses");
  const rimR = 0.022;
  for (const sx of [-1, 1]) {
    const rim = torus(rimR, 0.0022, materials.brass, sx * 0.028, 0.014, 0, 8, 22, { cast: false });
    rim.rotation.x = Math.PI / 2 - 0.14;
    gl.add(rim);
    const lens = cylinder(rimR - 0.001, rimR - 0.001, 0.0015, materials.clearGlass, sx * 0.028, 0.014, 0, 18, { cast: false });
    lens.rotation.x = -0.14;
    lens.userData.noBatch = true;
    gl.add(lens);
  }
  // 拱形鼻梁与一对半展开细铜镜腿
  gl.add(tube([[-0.007, 0.015, 0], [0, 0.020, -0.002], [0.007, 0.015, 0]], 0.0018, materials.brass, 8, 6, { cast: false }));
  gl.add(tube([[-0.050, 0.015, 0], [-0.058, 0.012, 0.058], [-0.044, 0.006, 0.115]], 0.0017, materials.brass, 12, 6, { cast: false }));
  gl.add(tube([[0.050, 0.015, 0], [0.056, 0.012, 0.056], [0.036, 0.006, 0.112]], 0.0017, materials.brass, 12, 6, { cast: false }));
  return gl;
}

// 复古黄铜褶皱布艺灯罩暖光落地灯（真实波浪褶皱灯罩，可独立开关）
function createFloorLamp(materials, textures) {
  const lamp = group("floor-lamp");
  lamp.add(lathe([[0.17, 0], [0.16, 0.018], [0.05, 0.04], [0.015, 0.08]], materials.brass, 22));
  lamp.add(cylinder(0.012, 0.015, 1.38, materials.brass, 0, 0.76, 0, 12));
  const shadeMat = materials.linenCream.clone();
  shadeMat.side = THREE.DoubleSide;
  shadeMat.color.setHex(0xf3dfbe);
  shadeMat.emissive = new THREE.Color(0x6e3610);
  shadeMat.emissiveIntensity = 0.42;
  // 构建 32 褶波浪复古褶皱布艺灯罩
  const segR = 64, segH = 8;
  const sPos = [], sUv = [], sIdx = [];
  for (let iy = 0; iy <= segH; iy++) {
    const v = iy / segH;
    const baseR = 0.225 * (1 - v) + 0.125 * v;
    const y = v * 0.31;
    for (let ix = 0; ix <= segR; ix++) {
      const u = ix / segR;
      const a = u * Math.PI * 2;
      const pleat = Math.sin(a * 28) * 0.010 * (1 - v * 0.35);
      const r = baseR + pleat;
      sPos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      sUv.push(u * 4, v);
      if (iy < segH && ix < segR) {
        const a0 = iy * (segR + 1) + ix, b0 = a0 + 1, c0 = a0 + segR + 1, d0 = c0 + 1;
        sIdx.push(a0, c0, b0, b0, c0, d0);
      }
    }
  }
  const shadeGeo = new THREE.BufferGeometry();
  shadeGeo.setAttribute("position", new THREE.Float32BufferAttribute(sPos, 3));
  shadeGeo.setAttribute("uv", new THREE.Float32BufferAttribute(sUv, 2));
  shadeGeo.setIndex(sIdx);
  shadeGeo.computeVertexNormals();
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.position.y = 1.35;
  shade.userData.noBatch = true;
  lamp.add(shade);
  lamp.add(torus(0.225, 0.006, materials.gold, 0, 1.35, 0, 6, 32).rotateX(Math.PI / 2));
  lamp.add(torus(0.125, 0.005, materials.gold, 0, 1.66, 0, 6, 28).rotateX(Math.PI / 2));
  const bulb = sphere(0.032, materials.filamentGlow, 0, 1.46, 0, { cast: false, receive: false });
  bulb.userData.noBatch = true;
  lamp.add(bulb);
  const glow = createGlowSprite(textures.glow, 0xffc670, 0.30, 0.48);
  glow.position.set(0, 1.46, 0);
  lamp.add(glow);
  setInteractive(lamp, "toggle-lamp");
  return { lamp, shadeMat, bulb, glow };
}

// 复古铜壶（茶几热饮角）
function createCopperKettle(materials) {
  const kt = group("copper-kettle");
  const copperMat = materials.brass.clone();
  copperMat.color.setHex(0xc87444);
  copperMat.roughness = 0.28;
  copperMat.metalness = 0.88;
  // 车削圆润铜壶身 + 壶盖顶珠
  kt.add(lathe(
    [[0.058, 0], [0.072, 0.025], [0.074, 0.068], [0.056, 0.112], [0.042, 0.128], [0.046, 0.138]],
    copperMat, 22,
  ));
  kt.add(lathe([[0.042, 0.135], [0.022, 0.152], [0.008, 0.162]], copperMat, 18));
  kt.add(sphere(0.011, materials.darkOak, 0, 0.170, 0, { cast: false }));
  // 弯曲壶嘴与拱形提梁
  kt.add(tube([[0.064, 0.048, 0], [0.098, 0.072, 0], [0.114, 0.118, 0], [0.122, 0.132, 0]], 0.009, copperMat, 14, 8));
  kt.add(tube([[-0.062, 0.115, 0], [-0.048, 0.205, 0], [0, 0.222, 0], [0.048, 0.205, 0], [0.062, 0.115, 0]], 0.006, materials.wroughtIron, 18, 6));
  setInteractive(kt, "drink-cocoa");
  return kt;
}

// 桌面复古黄铜暖光小台灯（典雅米白亚麻罩，与茶几器物和谐统一）
function createDeskLamp(materials, textures) {
  const dl = group("desk-lamp");
  dl.add(lathe([[0.056, 0], [0.052, 0.014], [0.022, 0.030], [0.011, 0.048]], materials.brass, 20));
  dl.add(cylinder(0.009, 0.011, 0.23, materials.brass, 0, 0.155, 0, 12));
  const shadeMat = materials.linenCream.clone();
  shadeMat.roughness = 0.72;
  shadeMat.metalness = 0.02;
  shadeMat.side = THREE.DoubleSide;
  shadeMat.emissive = new THREE.Color(0x6e3a12);
  shadeMat.emissiveIntensity = 0.48;
  const shade = lathe([[0.092, 0], [0.082, 0.055], [0.058, 0.115]], shadeMat, 22, { openEnded: true });
  shade.position.y = 0.215;
  shade.userData.noBatch = true;
  dl.add(shade);
  const bulb = sphere(0.018, materials.filamentGlow, 0, 0.255, 0, { cast: false, receive: false });
  bulb.userData.noBatch = true;
  dl.add(bulb);
  const glow = createGlowSprite(textures.glow, 0xffcb78, 0.22, 0.48);
  glow.position.set(0, 0.255, 0);
  dl.add(glow);
  setInteractive(dl, "toggle-lamp");
  return { group: dl, shadeMat, bulb, glow };
}

// 榫卯结构厚重实木茶几（加宽至 1.38m × 0.80m 从容承载微型圣诞游乐场，顶面精确在 TABLE_TOP_Y = 0.455）
function createCoffeeTableBase(materials) {
  const tbl = group("coffee-table-base");
  const w = 1.38, d = 0.80, topH = 0.046;
  // 4 根车削桌腿
  for (const [lx, lz] of [[-0.58, -0.31], [0.58, -0.31], [-0.58, 0.31], [0.58, 0.31]]) {
    const leg = createTurnedLeg(0.41, 0.032, 0.022, materials.darkOak);
    leg.position.set(lx, 0, lz);
    tbl.add(leg);
  }
  // 榫卯围裙框
  tbl.add(box(1.14, 0.048, 0.03, materials.timberBeam, 0, 0.385, 0.31));
  tbl.add(box(1.14, 0.048, 0.03, materials.timberBeam, 0, 0.385, -0.31));
  tbl.add(box(0.03, 0.048, 0.60, materials.timberBeam, -0.58, 0.385, 0));
  tbl.add(box(0.03, 0.048, 0.60, materials.timberBeam, 0.58, 0.385, 0));
  // 下层实木置物板 (顶面 y = 0.156) + 2 本平叠精装画册
  tbl.add(bevelBox(1.14, 0.026, 0.58, 0.005, materials.darkOak, 0, 0.143, 0));
  const album1 = bevelBox(0.28, 0.028, 0.21, 0.004, materials.crimsonFabric, -0.22, 0.170, 0.02);
  album1.rotation.y = 0.12;
  const album2 = bevelBox(0.24, 0.024, 0.18, 0.004, materials.forestFabric, -0.21, 0.196, 0.01);
  album2.rotation.y = -0.08;
  tbl.add(album1, album2);

  // 倒角厚实木台面（中心 0.432, 厚 0.046 → 顶面精确 0.455）+ 两侧面包板端头拼接条 + 四角黄铜嵌片
  const top = bevelBox(w, topH, d, 0.008, materials.woodFloor, 0, 0.432, 0);
  top.receiveShadow = true;
  tbl.add(top);
  for (const sx of [-1, 1]) {
    tbl.add(bevelBox(0.065, topH + 0.002, d + 0.006, 0.006, materials.darkOak, sx * (w / 2 - 0.032), 0.432, 0, { cast: false }));
    for (const sz of [-1, 1]) {
      tbl.add(bevelBox(0.038, 0.004, 0.038, 0.001, materials.brass, sx * (w / 2 - 0.055), 0.454, sz * (d / 2 - 0.055), { cast: false }));
    }
  }
  return tbl;
}

// 1) 车削釉面陶瓷热可可杯 + 可逐步下降的可可液面 + 自定义 GLSL 柔软卷曲热气（支持热杯/凉杯双杯对照，对应剧情「两杯可可，一杯冒着气，一杯凉了」）
function createCocoaMug(materials, heroAssets = null, { cooled = false } = {}) {
  const mug = group(cooled ? "cocoa-mug-cold" : "cocoa-mug");
  const cupProc = group(cooled ? "cocoa-cup-cold-procedural" : "cocoa-cup-procedural");
  const cupGlb = group(cooled ? "cocoa-cup-cold-glb" : "cocoa-cup-glb");
  cupGlb.userData.noBatch = true;
  cupGlb.userData.noLightmap = true;
  cupGlb.visible = false;
  mug.add(cupProc, cupGlb);

  const cupMat = cooled
    ? Object.assign(materials.ceramicWarm.clone(), { color: new THREE.Color(0xd7d9df) })
    : materials.ceramicWarm;
  const cup = lathe(
    [[0.038, 0], [0.044, 0.015], [0.048, 0.065], [0.045, 0.098], [0.041, 0.102], [0.038, 0.095]],
    cupMat, 22,
  );
  cupProc.add(cup);
  cupProc.add(tube([[0.044, 0.078, 0], [0.072, 0.072, 0], [0.074, 0.042, 0], [0.044, 0.026, 0]], 0.0065, cupMat, 14, 7));

  const liquidGroup = group(cooled ? "cocoa-liquid-cold-group" : "cocoa-liquid-group");
  liquidGroup.userData.dynamic = true;
  liquidGroup.position.y = cooled ? 0.082 : 0.088;
  const liqProc = group("cocoa-liquid-procedural");
  const liqGlb = group("cocoa-liquid-glb");
  liqGlb.userData.noBatch = true;
  liqGlb.userData.noLightmap = true;
  liqGlb.visible = false;
  liquidGroup.add(liqProc, liqGlb);

  const liqMat = cooled
    ? Object.assign(materials.cocoa.clone(), { color: new THREE.Color(0x28170e), roughness: 0.42 })
    : materials.cocoa;
  liqProc.add(cylinder(0.0405, 0.0405, 0.006, liqMat, 0, 0, 0, 20, { cast: false }));
  if (!cooled) {
    for (const [mx, mz, ry] of [[-0.012, 0.008, 0.4], [0.014, -0.006, 1.2], [0.0, -0.014, -0.5]]) {
      const mm = bevelBox(0.015, 0.011, 0.015, 0.0045, materials.creamWool, mx, 0.005, mz, { cast: false, segments: 2 });
      mm.rotation.set(0.14, ry, 0.08);
      liqProc.add(mm);
    }
  } else {
    // 凉掉的那杯（程序化回退模式）：杯沿斜搭一把静置的小黄铜勺；GLB 模式下由专属 CocoaMug_Cup_Cold 一体雕塑勺接管
    const spoon = group("cocoa-cold-spoon");
    spoon.userData.noBatch = true;
    const handle = cylinder(0.0022, 0.0018, 0.115, materials.brass, 0.016, 0.078, 0.0, 8, { cast: false });
    handle.rotation.z = -0.34;
    const bowl = sphere(0.0085, materials.brass, -0.002, 0.025, 0.0, { ws: 8, hs: 6, cast: false });
    bowl.scale.set(1.0, 1.4, 0.45);
    spoon.add(handle, bowl);
    cupProc.add(spoon);
  }
  mug.add(liquidGroup);

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("cocoa_mug", {
      attachRoot: false,
      onLoaded: (root) => {
        const cupPart = root.getObjectByName(cooled ? "CocoaMug_Cup_Cold" : "CocoaMug_Cup") || root.getObjectByName("CocoaMug_Cup");
        const liqPart = root.getObjectByName(cooled ? "CocoaMug_Liquid_Cold" : "CocoaMug_Liquid") || root.getObjectByName("CocoaMug_Liquid");
        if (cupPart && cupGlb.children.length === 0) {
          const cClone = cupPart.clone(true);
          cClone.position.set(0, 0, 0);
          cupGlb.add(cClone);
        }
        if (liqPart && liqGlb.children.length === 0) {
          const lClone = liqPart.clone(true);
          lClone.position.set(0, 0, 0);
          liqGlb.add(lClone);
        }
      },
      onModeChange: (mode) => {
        const useGlb = mode === "glb";
        cupProc.visible = !useGlb;
        liqProc.visible = !useGlb;
        cupGlb.visible = useGlb;
        liqGlb.visible = useGlb;
      },
    });
  }

  const steamMats = [];
  if (!cooled) {
    // 自定义 Shader 柔软卷曲半透明热气（仅冒着热气的那一杯）
    for (let i = 0; i < 3; i++) {
      const sm = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uBoost: { value: 0.55 }, uSeed: { value: i * 1.7 + 0.3 } },
        vertexShader: COCOA_STEAM_VERT,
        fragmentShader: COCOA_STEAM_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.34, 4, 16), sm);
      sp.position.set(0, 0.255, 0);
      sp.rotation.y = (i / 3) * Math.PI;
      sp.renderOrder = 6;
      sp.userData.noBatch = true;
      mug.add(sp);
      steamMats.push(sm);
    }
  }
  setInteractive(mug, "drink-cocoa");
  return { mug, liquidGroup, steamMats };
}

// 2) 深蓝烫金精装《初雪山谷的守灯人手记》（P2 Blender 立体纸艺书 Hero GLB，保留翻页与 3D 立体书入口）
function createOpenBook(materials, heroAssets = null) {
  const bk = group("open-book");
  const bookProc = group("open-book-procedural");
  const bookGlb = group("open-book-glb");
  bookGlb.userData.noBatch = true;
  bookGlb.userData.noLightmap = true;
  bookGlb.visible = false;
  bk.add(bookProc, bookGlb);

  const deepBlueCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0x162b52,
    roughness: 0.68,
    metalness: 0.06,
    sheen: 0.72,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x4b74b8),
  });
  const coverL = bevelBox(0.215, 0.013, 0.275, 0.003, deepBlueCoverMat, -0.109, 0.0065, 0);
  coverL.rotation.z = 0.04;
  const coverR = bevelBox(0.215, 0.013, 0.275, 0.003, deepBlueCoverMat, 0.109, 0.0065, 0);
  coverR.rotation.z = -0.04;
  const spine = box(0.026, 0.020, 0.275, deepBlueCoverMat, 0, 0.010, 0);
  // 醒目外露深蓝精装烫金边框饰条 + 四角烫金书角
  const goldTrimL = box(0.20, 0.0028, 0.007, materials.gold, -0.109, 0.0138, 0.128);
  const goldTrimR = box(0.20, 0.0028, 0.007, materials.gold, 0.109, 0.0138, 0.128);
  const goldTrimL2 = box(0.20, 0.0028, 0.007, materials.gold, -0.109, 0.0138, -0.128);
  const goldTrimR2 = box(0.20, 0.0028, 0.007, materials.gold, 0.109, 0.0138, -0.128);
  const goldEdgeL = box(0.007, 0.0028, 0.256, materials.gold, -0.206, 0.0175, 0);
  const goldEdgeR = box(0.007, 0.0028, 0.256, materials.gold, 0.206, 0.0175, 0);
  const goldSpineBand = box(0.028, 0.022, 0.032, materials.gold, 0, 0.011, 0);
  bookProc.add(coverL, coverR, spine, goldTrimL, goldTrimR, goldTrimL2, goldTrimR2, goldEdgeL, goldEdgeR, goldSpineBand);

  // 弧形弯曲书页 + 可翻动单页
  for (const side of [-1, 1]) {
    const segs = 10;
    const pGeo = new THREE.PlaneGeometry(0.17, 0.225, segs, 1);
    pGeo.rotateX(-Math.PI / 2);
    const pos = pGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const u = side > 0 ? (px + 0.085) / 0.17 : (0.085 - px) / 0.17;
      const arch = Math.sin(u * Math.PI) * 0.022 + 0.015;
      pos.setY(i, arch);
    }
    pGeo.computeVertexNormals();
    const page = new THREE.Mesh(pGeo, materials.paper);
    page.position.x = side * 0.088;
    page.castShadow = true;
    page.receiveShadow = true;
    bookProc.add(page);
  }
  const flipPivot = group("book-flip-page");
  flipPivot.userData.dynamic = true;
  flipPivot.position.set(0, 0.026, 0);
  const flipMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.22), materials.paper);
  flipMesh.rotation.x = -Math.PI / 2;
  flipMesh.position.x = 0.082;
  flipMesh.material = materials.paper.clone();
  flipMesh.material.side = THREE.DoubleSide;
  flipMesh.userData.noBatch = true;
  flipPivot.add(flipMesh);
  flipPivot.visible = false;
  bk.add(flipPivot);

  // 书页中央立起的精致 3D 微缩折纸立体书结构（程序化回退）
  const miniPop = group("book-mini-popup");
  miniPop.position.set(0, 0.024, 0);
  const paperWhite = new THREE.MeshStandardMaterial({ color: 0xf7f0e2, roughness: 0.85, side: THREE.DoubleSide });
  const mtnShape = new THREE.Shape();
  mtnShape.moveTo(-0.088, 0); mtnShape.lineTo(-0.042, 0.068); mtnShape.lineTo(-0.008, 0.032);
  mtnShape.lineTo(0.036, 0.076); mtnShape.lineTo(0.088, 0); mtnShape.closePath();
  const mtnFold = new THREE.Mesh(new THREE.ShapeGeometry(mtnShape), paperWhite);
  mtnFold.position.set(0, 0, -0.042);
  miniPop.add(mtnFold);
  miniPop.add(bevelBox(0.044, 0.032, 0.036, 0.002, materials.darkOak, -0.012, 0.016, 0.006, { cast: false }));
  const miniRoof = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.028, 4), paperWhite);
  miniRoof.rotation.y = Math.PI / 4;
  miniRoof.position.set(-0.012, 0.044, 0.006);
  miniPop.add(miniRoof);
  miniPop.add(box(0.014, 0.012, 0.038, materials.filamentGlow, -0.012, 0.017, 0.006, { cast: false }));
  const miniPine = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.056, 7), materials.forestFabric);
  miniPine.position.set(0.036, 0.028, 0.012);
  miniPop.add(miniPine);
  bookProc.add(miniPop);

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("open_diary_book", {
      proceduralGroup: bookProc,
      glbGroup: bookGlb,
      attachRoot: true,
    });
  }

  setInteractive(bk, "open-diary");
  return { group: bk, flipPivot };
}

// 3A) 迷你圣诞旋转木马音乐盒（红白条纹圆顶蓬 + 暖光顶灯 + 4 匹精致小木马绕柱旋转上下起伏）
function createMiniCarousel(materials, textures, heroAssets = null) {
  const root = group("mini-carousel");
  const baseProc = group("carousel-base-procedural");
  const baseGlb = group("carousel-base-glb");
  baseGlb.userData.noBatch = true;
  baseGlb.userData.noLightmap = true;
  baseGlb.visible = false;
  root.add(baseProc, baseGlb);

  // 深红+鎏金雕花八音盒底座（程序化回退容器）
  baseProc.add(lathe([[0.125, 0], [0.120, 0.018], [0.108, 0.036], [0.114, 0.044]], materials.crimsonFabric, 28));
  baseProc.add(torus(0.116, 0.006, materials.gold, 0, 0.044, 0, 6, 28).rotateX(Math.PI / 2));
  baseProc.add(cylinder(0.104, 0.106, 0.008, materials.creamWool, 0, 0.046, 0, 26, { cast: false }));

  // 旋转主体（中柱 + 红白条纹圆顶蓬 + 4 匹起伏小木马）
  const spinner = group("carousel-spinner");
  spinner.userData.dynamic = true;
  spinner.position.y = 0.048;
  const spinProc = group("carousel-spinner-procedural");
  const spinGlb = group("carousel-spinner-glb");
  spinGlb.userData.noBatch = true;
  spinGlb.userData.noLightmap = true;
  spinGlb.visible = false;
  spinner.add(spinProc, spinGlb);

  // 中央鎏金立柱
  spinProc.add(cylinder(0.014, 0.018, 0.165, materials.gold, 0, 0.082, 0, 14));

  // 红白条纹圆顶蓬（Canvas 条纹纹理）
  const tc = document.createElement("canvas");
  tc.width = 256; tc.height = 128;
  const tg = tc.getContext("2d");
  for (let i = 0; i < 12; i++) {
    tg.fillStyle = i % 2 === 0 ? "#a81c26" : "#f7efe0";
    tg.fillRect((i / 12) * 256, 0, 256 / 12 + 1, 128);
  }
  tg.fillStyle = "#d9ad4c";
  tg.fillRect(0, 114, 256, 14);
  const canopyTex = new THREE.CanvasTexture(tc);
  canopyTex.colorSpace = THREE.SRGBColorSpace;
  const canopyMat = new THREE.MeshPhysicalMaterial({ map: canopyTex, roughness: 0.45, clearcoat: 0.35 });
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.124, 0.072, 24), canopyMat);
  canopy.position.y = 0.188;
  canopy.castShadow = false;
  spinProc.add(canopy);
  spinProc.add(torus(0.122, 0.006, materials.gold, 0, 0.153, 0, 6, 28).rotateX(Math.PI / 2));
  // 顶珠与暖光微灯
  spinProc.add(sphere(0.015, materials.gold, 0, 0.230, 0, { cast: false }));
  const topGlow = createGlowSprite(textures.glow, 0xffd27a, 0.18, 0.56);
  topGlow.position.set(0, 0.145, 0);
  spinner.add(topGlow);

  // 4 根黄铜细立柱 + 4 匹精致立体小木马
  const horseColors = [0xf7f2e8, 0xd8a66c, 0xf2e4cc, 0xb87a4a];
  const saddleMats = [materials.crimsonFabric, materials.forestFabric, materials.gold, materials.crimsonFabric];
  const horses = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const rx = Math.cos(a) * 0.078, rz = Math.sin(a) * 0.078;
    spinProc.add(cylinder(0.0032, 0.0032, 0.152, materials.brass, rx, 0.076, rz, 8, { cast: false }));

    const hGrp = group(`carousel-horse-${i}`);
    hGrp.userData.dynamic = true;
    hGrp.position.set(rx, 0.068, rz);
    hGrp.rotation.y = -a; // 沿切线方向奔跑
    const hMat = new THREE.MeshStandardMaterial({ color: horseColors[i], roughness: 0.42, metalness: 0.05 });
    // 马身（胶囊形）、马鞍、昂起马颈与马头、四肢与蓬松马尾
    const hBody = sphere(0.017, hMat, 0, 0, 0, { ws: 12, hs: 10, cast: false });
    hBody.scale.set(0.76, 0.78, 1.55);
    hGrp.add(hBody);
    hGrp.add(bevelBox(0.028, 0.008, 0.022, 0.002, saddleMats[i], 0, 0.012, 0, { cast: false }));
    const neck = cylinder(0.007, 0.010, 0.026, hMat, 0, 0.017, 0.022, 8, { cast: false });
    neck.rotation.x = 0.35;
    hGrp.add(neck);
    const head = sphere(0.009, hMat, 0, 0.028, 0.032, { ws: 8, hs: 6, cast: false });
    head.scale.set(0.75, 0.82, 1.35);
    hGrp.add(head);
    const tail = cylinder(0.004, 0.002, 0.022, materials.gold, 0, -0.004, -0.028, 6, { cast: false });
    tail.rotation.x = -0.45;
    hGrp.add(tail);
    for (const [lx, lz, rotX] of [[-0.007, 0.015, -0.35], [0.007, 0.015, 0.25], [-0.007, -0.015, 0.30], [0.007, -0.015, -0.25]]) {
      const leg = cylinder(0.0032, 0.0024, 0.026, hMat, lx, -0.018, lz, 6, { cast: false });
      leg.rotation.x = rotX;
      hGrp.add(leg);
    }
    spinProc.add(hGrp);
    horses.push({ mesh: hGrp, phase: i * (Math.PI / 2), baseY: 0.068 });
  }
  root.add(spinner);

  // P1 复古红金雕花迷你旋转木马 GLB 热挂载（48 散件 -> 6 Mesh，完整保留旋转与 4 匹木马高低起伏相位！）
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("mini_carousel", {
      attachRoot: false,
      onLoaded: (glbRoot) => {
        const bPart = glbRoot.getObjectByName("Carousel_Base");
        const cPart = glbRoot.getObjectByName("Carousel_Canopy");
        if (bPart && !baseGlb.children.includes(bPart)) {
          bPart.position.set(0, 0, 0);
          baseGlb.add(bPart);
        }
        if (cPart && !spinGlb.children.includes(cPart)) {
          cPart.position.set(0, 0, 0);
          spinGlb.add(cPart);
        }
        for (let i = 0; i < 4; i++) {
          const hp = glbRoot.getObjectByName(`Carousel_Horse_${i}`);
          if (hp && !spinGlb.children.includes(hp)) {
            hp.position.y = Math.max(0.052, hp.position.y - 0.048);
            spinGlb.add(hp);
            horses.push({ mesh: hp, phase: i * (Math.PI / 2), baseY: hp.position.y });
          }
        }
      },
      onModeChange: (mode) => {
        const useGlb = mode === "glb";
        baseProc.visible = !useGlb;
        spinProc.visible = !useGlb;
        baseGlb.visible = useGlb;
        spinGlb.visible = useGlb;
      },
    });
  }

  setInteractive(root, "carousel");
  return { root, spinner, horses, topGlow };
}

// 3B) 发条惊喜弹跳盒（P2 Blender 深红鎏金木盒 + 弹簧绒毛白兔 Hero GLB，完整保留上发条、弹盖与白兔弹性晃动）
function createJackInTheBox(materials, heroAssets = null) {
  const root = group("jack-in-the-box");
  const boxProc = group("jack-box-procedural");
  const boxGlb = group("jack-box-glb");
  boxGlb.userData.noBatch = true;
  boxGlb.userData.noLightmap = true;
  boxGlb.visible = false;
  root.add(boxProc, boxGlb);

  // 绘制带金色麋鹿与圣诞树纹饰的深红复古木盒贴图（程序化回退）
  const bc = document.createElement("canvas");
  bc.width = bc.height = 256;
  const g = bc.getContext("2d");
  g.fillStyle = "#8a1a24";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#e0b65a";
  g.lineWidth = 10;
  g.strokeRect(14, 14, 228, 228);
  g.lineWidth = 3;
  g.strokeRect(26, 26, 204, 204);
  g.fillStyle = "#e6be62";
  g.beginPath(); g.moveTo(128, 52); g.lineTo(172, 118); g.lineTo(84, 118); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(128, 92); g.lineTo(186, 166); g.lineTo(70, 166); g.closePath(); g.fill();
  g.fillRect(118, 166, 20, 32);
  for (const [sx, sy] of [[56, 56], [200, 56], [56, 200], [200, 200]]) {
    g.beginPath(); g.arc(sx, sy, 6, 0, Math.PI * 2); g.fill();
  }
  const boxTex = new THREE.CanvasTexture(bc);
  boxTex.colorSpace = THREE.SRGBColorSpace;
  const boxMat = new THREE.MeshPhysicalMaterial({
    map: boxTex,
    emissive: new THREE.Color(0x3a0c10),
    emissiveIntensity: 0.42,
    roughness: 0.42,
    clearcoat: 0.35,
  });

  const S = 0.128, t = 0.010;
  boxProc.add(bevelBox(S, t, S, 0.002, boxMat, 0, t / 2, 0));
  boxProc.add(bevelBox(S, S - t, t, 0.002, boxMat, 0, S / 2, S / 2 - t / 2));
  boxProc.add(bevelBox(S, S - t, t, 0.002, boxMat, 0, S / 2, -S / 2 + t / 2));
  boxProc.add(bevelBox(t, S - t, S - t * 2, 0.002, boxMat, -S / 2 + t / 2, S / 2, 0));
  boxProc.add(bevelBox(t, S - t, S - t * 2, 0.002, boxMat, S / 2 - t / 2, S / 2, 0));
  boxProc.add(box(S - t * 2, 0.004, S - t * 2, materials.charredWood, 0, t + 0.002, 0, { cast: false }));

  // 侧面可快速旋转的黄铜发条摇把
  const crank = group("jack-crank");
  crank.userData.dynamic = true;
  crank.position.set(S / 2, S * 0.52, 0);
  const crankProc = group("jack-crank-procedural");
  const crankGlb = group("jack-crank-glb");
  crankGlb.userData.noBatch = true;
  crankGlb.userData.noLightmap = true;
  crankGlb.visible = false;
  const shaft = cylinder(0.0045, 0.0045, 0.036, materials.brass, 0.018, 0, 0, 8, { cast: false });
  shaft.rotation.z = Math.PI / 2;
  const arm = cylinder(0.004, 0.004, 0.034, materials.brass, 0.036, -0.017, 0, 8, { cast: false });
  const knob = sphere(0.010, materials.gold, 0.036, -0.034, 0, { cast: false });
  crankProc.add(shaft, arm, knob);
  crank.add(crankProc, crankGlb);
  root.add(crank);

  // 铰链顶盖（绕后缘 z = -S/2 向后弹开 112°）
  const lidPivot = group("jack-lid");
  lidPivot.userData.dynamic = true;
  lidPivot.position.set(0, S, -S / 2);
  const lidProc = group("jack-lid-procedural");
  const lidGlb = group("jack-lid-glb");
  lidGlb.userData.noBatch = true;
  lidGlb.userData.noLightmap = true;
  lidGlb.visible = false;
  lidProc.add(bevelBox(S + 0.008, 0.014, S + 0.008, 0.003, boxMat, 0, 0.007, S / 2));
  lidProc.add(bevelBox(0.026, 0.012, 0.012, 0.002, materials.gold, 0, 0.006, S + 0.004, { cast: false }));
  lidPivot.add(lidProc, lidGlb);
  root.add(lidPivot);

  // 盒内可弹跳蹦出的软萌弹簧白兔
  const bunnyPivot = group("jack-bunny");
  bunnyPivot.userData.dynamic = true;
  bunnyPivot.position.set(0, 0.022, 0);
  const springProc = group("jack-spring-procedural");
  const springGlb = group("jack-spring-glb");
  springGlb.userData.noBatch = true;
  springGlb.userData.noLightmap = true;
  springGlb.visible = false;
  const springPts = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const a = u * Math.PI * 8;
    springPts.push([Math.cos(a) * 0.018, u * 0.115, Math.sin(a) * 0.018]);
  }
  springProc.add(tube(springPts, 0.0032, materials.gold, 32, 6, { cast: false }));
  bunnyPivot.add(springProc, springGlb);

  const bunnyHead = group("jack-bunny-head");
  bunnyHead.position.set(0, 0.145, 0);
  const bunnyProc = group("jack-bunny-procedural");
  const bunnyGlb = group("jack-bunny-glb");
  bunnyGlb.userData.noBatch = true;
  bunnyGlb.userData.noLightmap = true;
  bunnyGlb.visible = false;
  const whitePlush = new THREE.MeshPhysicalMaterial({
    color: 0xfbf8f2, roughness: 0.90, sheen: 0.95, sheenColor: new THREE.Color(0xffffff),
  });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf2a4ad, roughness: 0.72 });
  const eyeBlack = new THREE.MeshPhysicalMaterial({ color: 0x101014, roughness: 0.08, clearcoat: 1.0 });

  const collar = torus(0.032, 0.010, materials.crimsonFabric, 0, -0.032, 0, 8, 18, { cast: false });
  collar.rotation.x = Math.PI / 2;
  bunnyProc.add(collar);
  bunnyProc.add(sphere(0.010, materials.gold, 0, -0.028, 0.036, { cast: false }));
  const headMesh = sphere(0.042, whitePlush, 0, 0.005, 0, { ws: 16, hs: 14 });
  headMesh.scale.set(1.06, 0.96, 0.96);
  bunnyProc.add(headMesh);
  const paperEarMat = new THREE.MeshStandardMaterial({ color: 0xf1e7d2, roughness: 0.92, flatShading: true });
  const paperCreaseMat = new THREE.MeshStandardMaterial({ color: 0xd3c1a4, roughness: 0.94, flatShading: true });
  for (const sx of [-1, 1]) {
    const earGeo = new THREE.OctahedronGeometry(0.017, 0);
    const ear = new THREE.Mesh(earGeo, paperEarMat);
    ear.position.set(sx * 0.020, 0.068, -0.004);
    ear.scale.set(0.72, 2.35, 0.38);
    ear.rotation.z = sx === -1 ? 0.16 : -0.34;
    ear.rotation.x = sx === 1 ? 0.22 : 0.04;
    bunnyProc.add(ear);
    const crease = box(0.0024, 0.052, 0.002, paperCreaseMat, sx * 0.020, 0.066, 0.0025, { cast: false });
    crease.rotation.copy(ear.rotation);
    bunnyProc.add(crease);
    bunnyProc.add(sphere(0.0075, eyeBlack, sx * 0.017, 0.012, 0.036, { cast: false }));
    bunnyProc.add(sphere(0.0022, materials.icing, sx * 0.015, 0.015, 0.042, { cast: false }));
    const blush = sphere(0.009, pinkMat, sx * 0.027, -0.002, 0.031, { cast: false });
    blush.scale.set(1.1, 0.65, 0.4);
    bunnyProc.add(blush);
  }
  bunnyProc.add(sphere(0.006, pinkMat, 0, 0.002, 0.041, { cast: false }));
  bunnyHead.add(bunnyProc, bunnyGlb);
  bunnyPivot.add(bunnyHead);
  bunnyPivot.scale.set(0.75, 0.08, 0.75);
  bunnyPivot.visible = false;
  root.add(bunnyPivot);

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("jack_in_box", {
      attachRoot: false,
      onLoaded: (glbRoot) => {
        const pairs = [
          ["Jack_Box", boxGlb],
          ["Jack_Crank", crankGlb],
          ["Jack_Lid", lidGlb],
          ["Jack_Spring", springGlb],
          ["Jack_Bunny", bunnyGlb],
        ];
        for (const [partName, targetGrp] of pairs) {
          const part = glbRoot.getObjectByName(partName);
          if (part && !targetGrp.children.includes(part)) {
            part.position.set(0, 0, 0);
            targetGrp.add(part);
          }
        }
      },
      onModeChange: (mode) => {
        const useGlb = mode === "glb";
        boxProc.visible = !useGlb;
        crankProc.visible = !useGlb;
        lidProc.visible = !useGlb;
        springProc.visible = !useGlb;
        bunnyProc.visible = !useGlb;
        boxGlb.visible = useGlb;
        crankGlb.visible = useGlb;
        lidGlb.visible = useGlb;
        springGlb.visible = useGlb;
        bunnyGlb.visible = useGlb;
      },
    });
  }

  setInteractive(root, "jack-in-box");
  return { root, crank, lidPivot, bunnyPivot, bunnyHead };
}

// 3C) 精致木质胡桃夹子士兵（红军装 + 黑高帽 + 金权杖 + 可开合下巴 + 举手行军礼 + 交替踏步）
function createNutcrackerSoldier(materials, heroAssets = null) {
  const nut = group("nutcracker-soldier");
  nut.userData.dynamic = true;
  nut.userData.noBatch = true;
  const procBody = group("nutcracker-procedural");
  nut.add(procBody);
  // 深绿鎏金圆底座
  procBody.add(cylinder(0.048, 0.052, 0.018, materials.forestFabric, 0, 0.009, 0, 20));
  procBody.add(torus(0.050, 0.0035, materials.gold, 0, 0.018, 0, 6, 20).rotateX(Math.PI / 2));

  // 可交替踏步的双腿与黑漆军靴
  const legL = group("nut-leg-l"); legL.userData.dynamic = true; legL.position.set(-0.017, 0.018, 0);
  legL.add(cylinder(0.011, 0.012, 0.036, materials.charredWood, 0, 0.018, 0, 10));
  legL.add(cylinder(0.010, 0.011, 0.042, materials.linenCream, 0, 0.056, 0, 10));
  const legR = group("nut-leg-r"); legR.userData.dynamic = true; legR.position.set(0.017, 0.018, 0);
  legR.add(cylinder(0.011, 0.012, 0.036, materials.charredWood, 0, 0.018, 0, 10));
  legR.add(cylinder(0.010, 0.011, 0.042, materials.linenCream, 0, 0.056, 0, 10));
  procBody.add(legL, legR);

  // 红军装上身 + 金肩章 + 黑腰带金扣 + 双排金纽扣（适度提亮暗部暖反射，正面行军礼极清晰）
  const redCoatMat = materials.crimsonFabric.clone();
  redCoatMat.color.setHex(0xb4242c);
  redCoatMat.emissive = new THREE.Color(0x3a0a0e);
  redCoatMat.emissiveIntensity = 0.38;
  const faceWoodMat = materials.linenCream.clone();
  faceWoodMat.color.setHex(0xf3dec4);
  faceWoodMat.emissive = new THREE.Color(0x4a3522);
  faceWoodMat.emissiveIntensity = 0.28;
  procBody.add(cylinder(0.030, 0.033, 0.088, redCoatMat, 0, 0.136, 0, 16));
  procBody.add(cylinder(0.034, 0.034, 0.014, materials.charredWood, 0, 0.106, 0, 16, { cast: false }));
  procBody.add(bevelBox(0.018, 0.016, 0.008, 0.002, materials.gold, 0, 0.106, 0.033, { cast: false }));
  for (let i = 0; i < 3; i++) {
    procBody.add(box(0.034, 0.004, 0.004, materials.gold, 0, 0.128 + i * 0.018, 0.031, { cast: false }));
  }
  for (const sx of [-1, 1]) {
    procBody.add(sphere(0.014, materials.gold, sx * 0.034, 0.172, 0, { cast: false }));
  }

  // 左臂自然垂落
  procBody.add(cylinder(0.009, 0.010, 0.068, redCoatMat, -0.040, 0.138, 0, 10));
  procBody.add(sphere(0.009, faceWoodMat, -0.040, 0.100, 0, { cast: false }));

  // 右臂（独立枢纽，手持金色小权杖，点击举臂行军礼！）
  const rightArm = group("nut-right-arm");
  rightArm.userData.dynamic = true;
  rightArm.position.set(0.040, 0.170, 0);
  rightArm.add(cylinder(0.009, 0.010, 0.068, redCoatMat, 0, -0.032, 0, 10));
  rightArm.add(sphere(0.009, faceWoodMat, 0, -0.070, 0, { cast: false }));
  // 金色小权杖
  rightArm.add(cylinder(0.0032, 0.0032, 0.135, materials.gold, 0.004, -0.040, 0.022, 8, { cast: false }));
  rightArm.add(sphere(0.010, materials.gold, 0.004, 0.028, 0.022, { cast: false }));
  procBody.add(rightArm);

  // 头部 + 可咔哒开合的下巴与白胡须 + 黑色毛绒高帽 + 兼容 Shift+3 圣诞帽
  const head = group("nutcracker-head");
  head.userData.dynamic = true;
  head.position.set(0, 0.184, 0);
  head.add(cylinder(0.026, 0.026, 0.046, faceWoodMat, 0, 0.024, 0, 16));
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.2 });
  for (const sx of [-1, 1]) {
    head.add(sphere(0.0045, eyeMat, sx * 0.010, 0.032, 0.025, { cast: false }));
    head.add(bevelBox(0.012, 0.0035, 0.004, 0.001, materials.creamWool, sx * 0.012, 0.019, 0.026, { cast: false }));
  }
  // 独立可开合下巴 + 蓬松白胡须
  const jaw = group("nut-jaw");
  jaw.userData.dynamic = true;
  jaw.position.set(0, 0.012, 0.016);
  jaw.add(bevelBox(0.024, 0.014, 0.018, 0.002, materials.linenCream, 0, -0.004, 0.004, { cast: false }));
  jaw.add(bevelBox(0.020, 0.008, 0.004, 0.001, materials.icing, 0, -0.001, 0.014, { cast: false })); // 露出的白牙齿
  jaw.add(bevelBox(0.024, 0.028, 0.010, 0.003, materials.creamWool, 0, -0.020, 0.009, { cast: false })); // 白胡须
  head.add(jaw);
  // 标志性黑色毛绒高帽 + 金帽徽
  head.add(cylinder(0.032, 0.027, 0.068, materials.charredWood, 0, 0.076, 0, 18));
  head.add(torus(0.028, 0.004, materials.gold, 0, 0.048, 0, 6, 18).rotateX(Math.PI / 2));
  head.add(sphere(0.008, materials.gold, 0, 0.076, 0.030, { cast: false }));

  const hat = group("santa-hat");
  hat.userData.dynamic = true;
  hat.visible = false;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.082, 14), materials.crimsonFabric);
  cone.position.set(0.006, 0.118, 0);
  cone.rotation.z = -0.18;
  hat.add(cone, torus(0.030, 0.006, materials.creamWool, 0, 0.082, 0, 6, 16).rotateX(Math.PI / 2), sphere(0.011, materials.creamWool, 0.022, 0.156, 0, { cast: false }));
  head.add(hat);
  procBody.add(head);

  // Phase 3: 胡桃夹子 GLB 英雄槽位（共享 nutcracker 点击热区与踏步行军礼动效）
  const glbBody = group("nutcracker-glb-hero");
  glbBody.userData.dynamic = true;
  glbBody.userData.noBatch = true;
  glbBody.userData.noLightmap = true;
  glbBody.visible = false;
  nut.add(glbBody);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("nutcracker", {
      proceduralGroup: procBody,
      glbGroup: glbBody,
    });
  }

  setInteractive(nut, "nutcracker");
  return { nut, head, jaw, rightArm, legL, legR, hat, glbBody };
}

// 3D) 圣诞姜饼曲奇金边白瓷实体圆盘 & 清晰纯白温牛奶杯配真实红白条纹吸管（P1 Blender 精模 31 散件 -> 2 Mesh）
function createCookiesAndMilk(materials, heroAssets = null) {
  const grp = group("cookies-and-milk");
  const proc = group("cookies-milk-procedural");
  const glb = group("cookies-milk-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  grp.add(proc, glb);

  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbf7ee,
    emissive: new THREE.Color(0x40362a),
    emissiveIntensity: 0.22,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  // 实心白瓷盘底 + 微翘盘沿 + 鎏金圆边（彻底消除盘底镂空透明穿帮！）
  proc.add(cylinder(0.096, 0.070, 0.009, porcelainMat, 0, 0.0045, 0, 28, { cast: false }));
  const rim = lathe([[0.072, 0.004], [0.102, 0.008], [0.108, 0.017], [0.098, 0.018], [0.072, 0.009]], porcelainMat, 28, { cast: false });
  proc.add(rim);
  proc.add(torus(0.104, 0.003, materials.gold, 0, 0.017, 0, 6, 28).rotateX(Math.PI / 2));

  // 1) 经典姜饼人曲奇（带糖霜扣子与微笑）
  const gMan = group();
  gMan.position.set(-0.036, 0.015, -0.012);
  gMan.rotation.y = 0.42;
  gMan.add(cylinder(0.015, 0.015, 0.008, materials.cookie, 0, 0, -0.022, 12, { cast: false }));
  gMan.add(bevelBox(0.025, 0.008, 0.030, 0.002, materials.cookie, 0, 0, 0.003, { cast: false }));
  gMan.add(bevelBox(0.048, 0.007, 0.011, 0.002, materials.cookie, 0, 0, -0.002, { cast: false }));
  gMan.add(bevelBox(0.011, 0.007, 0.022, 0.002, materials.cookie, -0.009, 0, 0.024, { cast: false }));
  gMan.add(bevelBox(0.011, 0.007, 0.022, 0.002, materials.cookie, 0.009, 0, 0.024, { cast: false }));
  gMan.add(sphere(0.003, materials.icing, 0, 0.005, -0.002, { cast: false, ws: 6, hs: 5 }));
  gMan.add(sphere(0.003, materials.icing, 0, 0.005, 0.008, { cast: false, ws: 6, hs: 5 }));
  proc.add(gMan);

  // 2) 绿糖霜圣诞树曲奇
  const treeCk = group();
  treeCk.position.set(0.034, 0.014, -0.018);
  treeCk.rotation.y = -0.35;
  const tShape = new THREE.Shape();
  tShape.moveTo(0, -0.028); tShape.lineTo(0.024, 0.022); tShape.lineTo(-0.024, 0.022); tShape.closePath();
  const tGeo = new THREE.ExtrudeGeometry(tShape, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 });
  tGeo.rotateX(Math.PI / 2);
  treeCk.add(new THREE.Mesh(tGeo, materials.cookie));
  const tIce = new THREE.Mesh(tGeo, materials.forestFabric);
  tIce.scale.set(0.76, 0.4, 0.76);
  tIce.position.y = 0.0035;
  treeCk.add(tIce);
  treeCk.add(sphere(0.0032, materials.ornamentRed, 0, 0.006, 0.004, { cast: false }));
  treeCk.add(sphere(0.0032, materials.gold, -0.006, 0.006, -0.008, { cast: false }));
  proc.add(treeCk);

  // 3) 真实立体五角星糖霜曲奇（createStarGeometry，彻底告别白色六边形）
  const starCkGeo = createStarGeometry(5, 0.030, 0.013, 0.007);
  starCkGeo.rotateX(Math.PI / 2);
  const starCk = new THREE.Mesh(starCkGeo, materials.cookie);
  starCk.position.set(0.006, 0.016, 0.036);
  const starIceGeo = createStarGeometry(5, 0.021, 0.009, 0.003);
  starIceGeo.rotateX(Math.PI / 2);
  const starIc = new THREE.Mesh(starIceGeo, materials.icing);
  starIc.position.set(0.006, 0.021, 0.036);
  proc.add(starCk, starIc);

  // 4) 清透玻璃温牛奶杯（温润纯白牛奶 + 精致透明杯壁高光）+ 真实几何分段红白条纹弯曲吸管！
  const milkGrp = group("milk-glass");
  milkGrp.position.set(0.148, 0, 0.036);
  const milkMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfff6e8),
    emissiveIntensity: 0.42, // 纯白温牛奶通透鲜明，不受冷蓝窗光染灰
    roughness: 0.14,
    clearcoat: 0.72,
  });
  const crystalGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
    depthWrite: false,
  });
  milkGrp.add(cylinder(0.029, 0.026, 0.076, milkMat, 0, 0.044, 0, 22, { cast: false }));
  const glassCup = cylinder(0.033, 0.029, 0.098, crystalGlassMat, 0, 0.049, 0, 24, { cast: false, openEnded: true });
  glassCup.userData.noBatch = true;
  milkGrp.add(glassCup);
  milkGrp.add(torus(0.033, 0.0018, crystalGlassMat, 0, 0.098, 0, 6, 24).rotateX(Math.PI / 2));
  // 真实红白交替分段几何吸管（每 1.1cm 红白交替，100% 清晰锐利绝不 UV 糊成棕色！）
  const strawRed = new THREE.MeshStandardMaterial({ color: 0xd61e28, emissive: 0x52080c, emissiveIntensity: 0.35, roughness: 0.35 });
  const strawWht = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x44403c, emissiveIntensity: 0.30, roughness: 0.35 });
  const strawCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.004, 0.055, 0),
    new THREE.Vector3(0.008, 0.104, 0),
    new THREE.Vector3(0.018, 0.130, 0.004),
    new THREE.Vector3(0.048, 0.136, 0.008),
  ]);
  const segCount = 12;
  const upVec = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < segCount; i++) {
    const p0 = strawCurve.getPoint(i / segCount);
    const p1 = strawCurve.getPoint((i + 1) / segCount);
    const dir = p1.clone().sub(p0);
    const len = dir.length();
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0044, 0.0044, len * 1.06, 10),
      i % 2 === 0 ? strawRed : strawWht,
    );
    seg.position.copy(p0).add(p1).multiplyScalar(0.5);
    seg.quaternion.setFromUnitVectors(upVec, dir.normalize());
    milkGrp.add(seg);
  }
  proc.add(milkGrp);

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("cookies_and_milk", {
      proceduralGroup: proc,
      glbGroup: glb,
      attachRoot: true,
    });
  }

  setInteractive(grp, "cookies");
  return grp;
}

function createStarlight(textures) {
  const count = 110;
  const pos = new Float32Array(count * 3);
  const dir = new Float32Array(count * 3);
  const ph = new Float32Array(count);
  const sz = new Float32Array(count);
  let s = 313;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    pos[i * 3] = (rnd() - 0.5) * 0.04;
    pos[i * 3 + 1] = 0.02;
    pos[i * 3 + 2] = (rnd() - 0.5) * 0.04;
    dir[i * 3] = Math.cos(a) * (0.5 + rnd() * 0.7);
    dir[i * 3 + 1] = 0.25 + rnd() * 0.9;
    dir[i * 3 + 2] = Math.sin(a) * (0.5 + rnd() * 0.7);
    ph[i] = rnd();
    sz[i] = 4.0 + rnd() * 8.0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aDirection", new THREE.BufferAttribute(dir, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sz, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uProgress: { value: 1 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } },
    vertexShader: STAR_BURST_VERT,
    fragmentShader: STAR_BURST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(0.05, 0.50, 0.05);
  pts.visible = false;
  pts.userData.noBatch = true;
  return { pts, mat };
}

export function createTable(materials, textures, opts = {}) {
  const lounge = group("lounge-and-table");

  // 1. 北欧实木框架双人沙发（Phase 3 双容器 Hero GLB 热替换，精确落在 7 mm 地毯顶面）+ 接地接触阴影
  const sofaSlot = group("nordic-sofa-slot");
  sofaSlot.userData.noBatch = true;
  sofaSlot.userData.noLightmap = true;
  sofaSlot.position.set(0.05, ROOM_SPEC.RUG_TOP_Y, 1.18);
  sofaSlot.rotation.y = Math.PI; // 面向壁炉
  const sofa = createNordicSofa(materials);
  sofa.userData.noBatch = true;
  sofaSlot.add(sofa);
  snapToLocalY(sofa, 0, sofaSlot);
  const sofaGlb = group("nordic-sofa-glb");
  sofaGlb.userData.noBatch = true;
  sofaGlb.userData.noLightmap = true;
  sofaGlb.visible = false;
  sofaSlot.add(sofaGlb);
  if (opts.heroAssets && typeof opts.heroAssets.bindSlot === "function") {
    opts.heroAssets.bindSlot("nordic_sofa", {
      proceduralGroup: sofa,
      glbGroup: sofaGlb,
    });
  }
  lounge.add(sofaSlot);
  lounge.add(contactShadowDecal(1.88, 0.96, materials.contactShadow, 0.05, 1.18, ROOM_SPEC.RUG_TOP_Y + 0.0014, 0.72));

  // 2. 北欧格子布艺单人扶手椅（Phase 3 双容器热替换槽位）+ 翻毛皮家居拖鞋 + 落地灯（右前侧阅读角）
  const chairSlot = group("nordic-armchair-slot");
  chairSlot.userData.noBatch = true;
  chairSlot.userData.noLightmap = true;
  chairSlot.position.set(1.94, 0, 0.52);
  chairSlot.rotation.y = -2.18;
  const chair = createLoungeChair(materials);
  chair.userData.noBatch = true;
  chairSlot.add(chair);
  snapToLocalY(chair, 0, chairSlot);
  const chairGlb = group("nordic-armchair-glb");
  chairGlb.userData.noBatch = true;
  chairGlb.userData.noLightmap = true;
  chairGlb.visible = false;
  chairSlot.add(chairGlb);
  if (opts.heroAssets && typeof opts.heroAssets.bindSlot === "function") {
    opts.heroAssets.bindSlot("nordic_armchair", {
      proceduralGroup: chair,
      glbGroup: chairGlb,
    });
  }
  lounge.add(chairSlot);
  lounge.add(contactShadowDecal(0.94, 0.88, materials.contactShadow, 1.94, 0.52, 0.0018, 0.74));

  // Batch 56-4B: 翻毛皮羊羔毛家居拖鞋接入双容器 Hero GLB 热替换槽位
  const slippersSlot = group("shearling-slippers-slot");
  slippersSlot.userData.noBatch = true;
  slippersSlot.userData.noLightmap = true;
  slippersSlot.position.set(1.38, ROOM_SPEC.RUG_TOP_Y, 0.78);
  slippersSlot.rotation.y = -2.35;
  const slippers = createShearlingSlippers(materials);
  slippers.userData.noBatch = true;
  slippersSlot.add(slippers);
  snapToLocalY(slippers, 0, slippersSlot);
  const slippersGlb = group("shearling-slippers-glb");
  slippersGlb.userData.noBatch = true;
  slippersGlb.userData.noLightmap = true;
  slippersGlb.visible = false;
  slippersSlot.add(slippersGlb);
  if (opts.heroAssets && typeof opts.heroAssets.bindSlot === "function") {
    opts.heroAssets.bindSlot("shearling_slippers", { proceduralGroup: slippers, glbGroup: slippersGlb });
  }
  lounge.add(slippersSlot);
  lounge.add(contactShadowDecal(0.36, 0.32, materials.contactShadow, 1.38, 0.78, ROOM_SPEC.RUG_TOP_Y + 0.0014, 0.62));

  // Batch 56-4B: 复古黄铜褶皱亚麻落地灯接入双容器 Hero GLB 热替换槽位（同步保持开关灯发光联动！）
  const floorLampObj = createFloorLamp(materials, textures);
  floorLampObj.lamp.userData.noBatch = true;
  const floorLampGlb = group("floor-lamp-glb");
  floorLampGlb.userData.noBatch = true;
  floorLampGlb.userData.noLightmap = true;
  floorLampGlb.visible = false;
  setInteractive(floorLampGlb, "toggle-lamp");
  const floorLampProcWrap = group("floor-lamp-proc-wrap");
  floorLampProcWrap.userData.noBatch = true;
  while (floorLampObj.lamp.children.length > 0) {
    const ch = floorLampObj.lamp.children[0];
    if (ch === floorLampObj.bulb || ch === floorLampObj.glow) break;
    floorLampProcWrap.add(ch);
  }
  floorLampObj.lamp.add(floorLampProcWrap, floorLampGlb);
  let floorLampGlbShadeMat = null;
  if (opts.heroAssets && typeof opts.heroAssets.bindSlot === "function") {
    opts.heroAssets.bindSlot("floor_lamp", {
      proceduralGroup: floorLampProcWrap,
      glbGroup: floorLampGlb,
      onLoaded: (root) => {
        setInteractive(root, "toggle-lamp");
        root.traverse((o) => {
          if (o.isMesh && /shade/i.test(`${o.name} ${o.material?.name || ""}`)) {
            floorLampGlbShadeMat = o.material;
            if (floorLampGlbShadeMat) {
              floorLampGlbShadeMat.emissiveIntensity = 0.45;
            }
          }
        });
      },
    });
  }
  floorLampObj.lamp.position.set(2.38, 0, -0.22);
  lounge.add(floorLampObj.lamp);
  snapToLocalY(floorLampObj.lamp, 0, lounge);
  lounge.add(contactShadowDecal(0.46, 0.46, materials.contactShadow, 2.38, -0.22, 0.0018, 0.68));

  // 3. 榫卯厚重实木茶几（Batch 56-4B: 接入精雕老橡木+锻铁角码 Hero GLB 双容器槽位，顶面严锁 TABLE_TOP_Y = 0.455）
  const tableGrp = group("coffee-table");
  tableGrp.position.set(0.05, ROOM_SPEC.RUG_TOP_Y, 0.05);
  const tableBaseProc = createCoffeeTableBase(materials);
  tableBaseProc.userData.noBatch = true;
  const tableBaseGlb = group("coffee-table-base-glb");
  tableBaseGlb.userData.noBatch = true;
  tableBaseGlb.userData.noLightmap = true;
  tableBaseGlb.visible = false;
  tableGrp.add(tableBaseProc, tableBaseGlb);
  if (opts.heroAssets && typeof opts.heroAssets.bindSlot === "function") {
    opts.heroAssets.bindSlot("coffee_table", { proceduralGroup: tableBaseProc, glbGroup: tableBaseGlb });
  }

  const TABLE_TOP_Y = 0.455;

  // 左后：迷你圣诞旋转木马音乐盒（P1 红白圆顶蓬 + 4 匹起伏雕花小木马 Hero GLB）
  const carousel = createMiniCarousel(materials, textures, opts.heroAssets || null);
  carousel.root.position.set(-0.46, TABLE_TOP_Y, -0.18);
  tableGrp.add(carousel.root);

  // 中后：发条惊喜弹跳盒（P2 Hero GLB，防穿模微调至 x=-0.04，与碎纸照片树手办留足 6cm 净空）
  const jackBox = createJackInTheBox(materials, opts.heroAssets || null);
  jackBox.root.position.set(-0.04, TABLE_TOP_Y, -0.22);
  jackBox.root.rotation.y = 0.06;
  tableGrp.add(jackBox.root);

  // 右后：精致木质胡桃夹子士兵（微右移至 0.50 为中右 C+ 位「碎纸照片树手办」留出充裕净空，0 穿模）
  const nutSoldier = createNutcrackerSoldier(materials, opts.heroAssets || null);
  nutSoldier.nut.position.set(0.50, TABLE_TOP_Y, -0.20);
  nutSoldier.nut.rotation.y = -0.35;
  tableGrp.add(nutSoldier.nut);
  // 严格贴合茶几台面（两个容器各自底面均归零至 y = 0）
  nutSoldier.nut.position.y = TABLE_TOP_Y;

  // 中右偏后 C+ 位：微缩「碎纸照片树手办」（直接精确落坐于茶几实木台面 TABLE_TOP_Y = 0.455，0 浮空、0 穿模）
  const shreddedTree = createShreddedPhotoTree({
    materials,
    textures,
    audio: opts.audio || null,
    onStateChange: opts.onShredTreeStateChange || null,
    onToast: opts.onToast || null,
  });
  shreddedTree.group.position.set(0.22, TABLE_TOP_Y, -0.15);
  shreddedTree.group.rotation.y = -0.10;
  tableGrp.add(shreddedTree.group);

  // 左前：姜饼曲奇金边瓷盘 & 红白吸管温牛奶杯 + 旁置热气袅袅的雪花浮雕热可可杯（P1 Hero GLB）
  const cookiesMilk = createCookiesAndMilk(materials, opts.heroAssets || null);
  cookiesMilk.position.set(-0.485, TABLE_TOP_Y, 0.17);
  cookiesMilk.rotation.y = 0.14;
  tableGrp.add(cookiesMilk);

  const { mug, liquidGroup, steamMats } = createCocoaMug(materials, opts.heroAssets || null, { cooled: false });
  // 防穿模校准：并排两杯可可——右杯冒着热气，左后偏侧那杯已经凉了（无热气 + 小铜勺）
  mug.position.set(-0.18, TABLE_TOP_Y, -0.045);
  tableGrp.add(mug);

  const coldMugObj = createCocoaMug(materials, opts.heroAssets || null, { cooled: true });
  coldMugObj.mug.position.set(-0.31, TABLE_TOP_Y, -0.10);
  coldMugObj.mug.rotation.y = 2.4;
  coldMugObj.mug.scale.setScalar(0.94);
  tableGrp.add(coldMugObj.mug);

  // 中前 C 位：深蓝烫金精装《初雪山谷的守灯人手记》（P2 Hero GLB，点击无缝开启 3D 纸艺立体书，0 穿模）
  const bookObj = createOpenBook(materials, opts.heroAssets || null);
  bookObj.group.position.set(-0.02, TABLE_TOP_Y, 0.20);
  bookObj.group.rotation.y = 0.04;
  tableGrp.add(bookObj.group);

  // 右前暖灯旁：灰布面旧账本《边角账》（程序化高精亚麻粗布纹理 + 压印题签 + 发黄叠页纹 + 酒红斜缝线 + 右下深蓝布补丁）
  const createLedgerBookPbrTextures = () => {
    const covC = document.createElement("canvas");
    covC.width = 512;
    covC.height = 512;
    const ctx = covC.getContext("2d");

    // 1. 粗织灰亚麻布底色 + 经纬织纹
    ctx.fillStyle = "#6c7179";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? "rgba(255,248,236,0.065)" : "rgba(24,26,30,0.085)";
      ctx.fillRect(0, y, 512, 1.5);
    }
    for (let x = 0; x < 512; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? "rgba(255,248,236,0.055)" : "rgba(20,22,26,0.075)";
      ctx.fillRect(x, 0, 1.5, 512);
    }
    // 细微磨边与暖灯岁月泛黄晕染
    const edgeGrad = ctx.createRadialGradient(256, 256, 120, 256, 256, 350);
    edgeGrad.addColorStop(0, "rgba(255,245,228,0.04)");
    edgeGrad.addColorStop(0.75, "rgba(70,56,42,0.08)");
    edgeGrad.addColorStop(1, "rgba(38,32,26,0.28)");
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, 512, 512);
    // 书脊左侧压痕沟槽
    const spineGrad = ctx.createLinearGradient(0, 0, 48, 0);
    spineGrad.addColorStop(0, "rgba(24,22,20,0.34)");
    spineGrad.addColorStop(0.55, "rgba(24,22,20,0.08)");
    spineGrad.addColorStop(0.75, "rgba(255,248,236,0.09)");
    spineGrad.addColorStop(1, "rgba(24,22,20,0)");
    ctx.fillStyle = spineGrad;
    ctx.fillRect(0, 0, 48, 512);

    // 2. 压印题签条《边角账》（偏中上竖排旧棉纸签）
    ctx.save();
    ctx.fillStyle = "rgba(28,22,18,0.26)";
    ctx.fillRect(194, 70, 128, 224);
    ctx.fillStyle = "#ebe0ca";
    ctx.fillRect(192, 68, 126, 222);
    ctx.strokeStyle = "#8a7256";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(199, 75, 112, 208);
    ctx.strokeStyle = "rgba(138,114,86,0.52)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(205, 81, 100, 196);
    ctx.fillStyle = "#2b2018";
    ctx.font = '600 40px "Songti SC","STSong","Noto Serif SC",Georgia,serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const titleChars = ["边", "角", "账"];
    titleChars.forEach((ch, idx) => {
      ctx.fillText(ch, 255, 126 + idx * 54);
    });
    // 题签左下小红印
    ctx.strokeStyle = "rgba(155,46,42,0.78)";
    ctx.lineWidth = 2;
    ctx.strokeRect(216, 246, 22, 22);
    ctx.fillStyle = "rgba(155,46,42,0.78)";
    ctx.font = '600 13px "Songti SC","STSong",serif';
    ctx.fillText("记", 227, 258);
    ctx.restore();

    // 3. 酒红斜向手工缝线（带针孔暗影）
    ctx.save();
    ctx.strokeStyle = "rgba(32,12,14,0.45)";
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.moveTo(116, 26);
    ctx.lineTo(276, 488);
    ctx.stroke();
    ctx.strokeStyle = "#9b303a";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(114, 24);
    ctx.lineTo(274, 486);
    ctx.stroke();
    ctx.restore();

    // 4. 右下角深蓝斜纹布补丁 + 四周手缝锁边线
    ctx.save();
    ctx.fillStyle = "rgba(18,16,14,0.34)";
    ctx.fillRect(326, 338, 152, 134);
    ctx.fillStyle = "#263b57";
    ctx.fillRect(322, 334, 152, 134);
    ctx.strokeStyle = "rgba(255,250,240,0.08)";
    ctx.lineWidth = 1.5;
    for (let d = -140; d < 280; d += 7) {
      ctx.beginPath();
      ctx.moveTo(322 + Math.max(0, d), 334 + Math.max(0, -d));
      ctx.lineTo(322 + Math.min(152, d + 134), 334 + Math.min(134, 134 - Math.max(0, d + 134 - 152)));
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(228,214,190,0.68)";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 6]);
    ctx.strokeRect(328, 340, 140, 122);
    ctx.restore();

    // 封面凹凸贴图（亚麻织纹 + 题签凹边 + 补丁台阶）
    const bumpC = document.createElement("canvas");
    bumpC.width = 512;
    bumpC.height = 512;
    const bctx = bumpC.getContext("2d");
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      bctx.fillStyle = y % 6 === 0 ? "#969696" : "#6c6c6c";
      bctx.fillRect(0, y, 512, 1.5);
    }
    for (let x = 0; x < 512; x += 3) {
      bctx.fillStyle = x % 6 === 0 ? "rgba(220,220,220,0.35)" : "rgba(50,50,50,0.35)";
      bctx.fillRect(x, 0, 1.5, 512);
    }
    bctx.fillStyle = "#626262";
    bctx.fillRect(192, 68, 126, 222);
    bctx.fillStyle = "#a8a8a8";
    bctx.fillRect(322, 334, 152, 134);

    // 叠页侧边发黄纹理 + 凹凸
    const pageC = document.createElement("canvas");
    pageC.width = 256;
    pageC.height = 256;
    const pctx = pageC.getContext("2d");
    pctx.fillStyle = "#e2d5bc";
    pctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      const shade = y % 8 === 0 ? "rgba(116,92,62,0.32)" : "rgba(255,248,232,0.28)";
      pctx.fillStyle = shade;
      pctx.fillRect(0, y, 256, 1.6);
    }
    const pageEdgeGrad = pctx.createLinearGradient(0, 0, 0, 256);
    pageEdgeGrad.addColorStop(0, "rgba(92,70,46,0.22)");
    pageEdgeGrad.addColorStop(0.5, "rgba(255,246,226,0.06)");
    pageEdgeGrad.addColorStop(1, "rgba(84,62,40,0.24)");
    pctx.fillStyle = pageEdgeGrad;
    pctx.fillRect(0, 0, 256, 256);

    const coverMap = new THREE.CanvasTexture(covC);
    coverMap.colorSpace = THREE.SRGBColorSpace;
    coverMap.anisotropy = 8;
    const coverBump = new THREE.CanvasTexture(bumpC);
    coverBump.anisotropy = 4;
    const pagesMap = new THREE.CanvasTexture(pageC);
    pagesMap.colorSpace = THREE.SRGBColorSpace;
    pagesMap.anisotropy = 4;
    return { coverMap, coverBump, pagesMap };
  };

  const ledgerTex = createLedgerBookPbrTextures();
  const ledgerBook = group("ledger-cloth-book");
  const ledgerClothBaseMat = new THREE.MeshStandardMaterial({
    color: 0x6b7078,
    bumpMap: ledgerTex.coverBump,
    bumpScale: 0.0022,
    roughness: 0.94,
    metalness: 0,
  });
  const ledgerTopCoverMat = new THREE.MeshStandardMaterial({
    map: ledgerTex.coverMap,
    bumpMap: ledgerTex.coverBump,
    bumpScale: 0.0028,
    roughness: 0.92,
    metalness: 0,
  });
  const ledgerPagesMat = new THREE.MeshStandardMaterial({
    map: ledgerTex.pagesMap,
    bumpMap: ledgerTex.pagesMap,
    bumpScale: 0.0018,
    roughness: 0.95,
    metalness: 0,
  });
  const ledgerPatchMat = new THREE.MeshStandardMaterial({ color: 0x263b57, roughness: 0.93, metalness: 0 });
  const ledgerThreadMat = new THREE.MeshStandardMaterial({ color: 0x9b303a, roughness: 0.88, metalness: 0 });

  // 书芯叠页 + 上下亚麻封面 + 书脊凸筋
  ledgerBook.add(bevelBox(0.184, 0.024, 0.224, 0.0018, ledgerPagesMat, 0.002, 0.0125, 0));
  ledgerBook.add(bevelBox(0.192, 0.0045, 0.232, 0.001, ledgerClothBaseMat, 0, 0.0024, 0));
  ledgerBook.add(bevelBox(0.192, 0.0045, 0.232, 0.001, ledgerClothBaseMat, 0, 0.0265, 0));
  // 顶面高精亚麻纹理与压印题签薄层（严格贴合上封面，避免侧边 UV 拉伸）
  const ledgerCoverPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.188, 0.228), ledgerTopCoverMat);
  ledgerCoverPlate.rotation.x = -Math.PI / 2;
  ledgerCoverPlate.position.set(0, 0.0291, 0);
  ledgerCoverPlate.receiveShadow = true;
  ledgerBook.add(ledgerCoverPlate);
  // 书脊包布 + 3 道装订凸筋
  ledgerBook.add(box(0.010, 0.029, 0.232, ledgerClothBaseMat, -0.094, 0.0145, 0));
  for (const rz of [-0.072, 0, 0.072]) {
    ledgerBook.add(box(0.012, 0.030, 0.006, ledgerClothBaseMat, -0.095, 0.0145, rz, { cast: false }));
  }
  // 物理微凸斜向手工缝线与右下深蓝布补丁（近景受暖灯斜照可见真实立体厚度）
  const seamDiag = box(0.0032, 0.0014, 0.218, ledgerThreadMat, -0.020, 0.0298, 0);
  seamDiag.rotation.y = 0.34;
  ledgerBook.add(seamDiag);
  ledgerBook.add(box(0.056, 0.0015, 0.052, ledgerPatchMat, 0.056, 0.0298, 0.068));

  ledgerBook.position.set(0.355, TABLE_TOP_Y, 0.265);
  ledgerBook.rotation.y = -0.18;
  setInteractive(ledgerBook, "open-ledger-book");
  tableGrp.add(ledgerBook);
  snapToLocalY(ledgerBook, TABLE_TOP_Y, tableGrp);

  // 复古黄铜圆框眼镜 + 2 颗松果点缀（精准错开碎纸照片树、台灯与右前《边角账》）
  const glasses = createBrassGlasses(materials);
  glasses.position.set(0.42, TABLE_TOP_Y, 0.03);
  glasses.rotation.y = -0.45;
  tableGrp.add(glasses);
  snapToLocalY(glasses, TABLE_TOP_Y, tableGrp);

  for (const [px, pz, sc, rx, ry] of [
    [-0.22, -0.25, 0.96, 0.18, 0.4],
    [-0.14, -0.29, 0.86, 0.92, 1.8],
  ]) {
    const pc = createPineCone(materials, sc);
    pc.position.set(px, TABLE_TOP_Y, pz);
    pc.rotation.set(rx, ry, 0);
    tableGrp.add(pc);
    snapToLocalY(pc, TABLE_TOP_Y, tableGrp);
  }

  // 右前：复古暖光小台灯（Batch 56-4B 接入双容器 Hero GLB 槽位，保持开关灯同步！）
  const deskLamp = createDeskLamp(materials, textures);
  deskLamp.group.userData.noBatch = true;
  const deskLampProcWrap = group("desk-lamp-proc-wrap");
  deskLampProcWrap.userData.noBatch = true;
  while (deskLamp.group.children.length > 0) {
    const ch = deskLamp.group.children[0];
    if (ch === deskLamp.bulb || ch === deskLamp.glow) break;
    deskLampProcWrap.add(ch);
  }
  const deskLampGlb = group("desk-lamp-glb");
  deskLampGlb.userData.noBatch = true;
  deskLampGlb.userData.noLightmap = true;
  deskLampGlb.visible = false;
  setInteractive(deskLampGlb, "toggle-lamp");
  deskLamp.group.add(deskLampProcWrap, deskLampGlb);
  let deskLampGlbShadeMat = null;
  if (opts.heroAssets && typeof opts.heroAssets.bindSlot === "function") {
    opts.heroAssets.bindSlot("desk_lamp", {
      proceduralGroup: deskLampProcWrap,
      glbGroup: deskLampGlb,
      onLoaded: (root) => {
        setInteractive(root, "toggle-lamp");
        root.traverse((o) => {
          if (o.isMesh && /shade/i.test(`${o.name} ${o.material?.name || ""}`)) {
            deskLampGlbShadeMat = o.material;
            if (deskLampGlbShadeMat) {
              deskLampGlbShadeMat.emissiveIntensity = 0.50;
            }
          }
        });
      },
    });
  }
  deskLamp.group.position.set(0.59, TABLE_TOP_Y, 0.02);
  tableGrp.add(deskLamp.group);
  snapToLocalY(deskLamp.group, TABLE_TOP_Y, tableGrp);

  // 下层实木置物板右侧：手锻锤纹红铜壶（Batch 56-4B 接入双容器 Hero GLB 槽位）
  const kettleSlot = group("copper-kettle-slot");
  kettleSlot.userData.noBatch = true;
  kettleSlot.userData.noLightmap = true;
  kettleSlot.position.set(0.28, 0.156, 0.02);
  kettleSlot.rotation.y = 0.55;
  const kettle = createCopperKettle(materials);
  kettle.userData.noBatch = true;
  kettleSlot.add(kettle);
  snapToLocalY(kettle, 0, kettleSlot);
  const kettleGlb = group("copper-kettle-glb");
  kettleGlb.userData.noBatch = true;
  kettleGlb.userData.noLightmap = true;
  kettleGlb.visible = false;
  setInteractive(kettleGlb, "drink-cocoa");
  kettleSlot.add(kettleGlb);
  if (opts.heroAssets && typeof opts.heroAssets.bindSlot === "function") {
    opts.heroAssets.bindSlot("copper_kettle", {
      proceduralGroup: kettle,
      glbGroup: kettleGlb,
      onLoaded: (root) => setInteractive(root, "drink-cocoa"),
    });
  }
  tableGrp.add(kettleSlot);

  // 桌角小礼盒（优先采用 P0 北欧格纹丝绒吊牌精模，6 Draw Calls -> 1，点击弹跳绽放星光）
  const smallGift = group("table-gift");
  const giftLid = group("table-gift-lid");
  giftLid.userData.dynamic = true;
  let tableGiftBaseY = 0.070;
  const tableGiftKit = opts.heroAssets?.getNordicGiftKit?.({ indoor: true, withSnow: false });
  if (tableGiftKit && tableGiftKit.material && tableGiftKit.variants?.[2]) {
    const tv = tableGiftKit.variants[2]; // 03 号红白北欧格纹 + 丝绒结 + 牛皮吊牌
    const gMesh = new THREE.Mesh(tv.geometry, tableGiftKit.material);
    gMesh.name = "table-nordic-gift-mesh";
    gMesh.scale.setScalar(0.32);
    gMesh.castShadow = false;
    gMesh.receiveShadow = true;
    gMesh.userData.noBatch = true;
    gMesh.userData.noLightmap = true;
    tableGiftBaseY = 0.0;
    giftLid.position.set(0, 0, 0);
    giftLid.add(gMesh);
    smallGift.add(giftLid);
  } else {
    smallGift.add(bevelBox(0.105, 0.068, 0.105, 0.004, materials.forestFabric, 0, 0.034, 0));
    smallGift.add(box(0.017, 0.070, 0.109, materials.gold, 0, 0.035, 0, { cast: false }));
    smallGift.add(box(0.109, 0.070, 0.017, materials.gold, 0, 0.035, 0, { cast: false }));
    giftLid.position.set(0, 0.070, 0);
    giftLid.add(bevelBox(0.112, 0.016, 0.112, 0.003, materials.forestFabric, 0, 0.008, 0));
    giftLid.add(box(0.018, 0.018, 0.116, materials.gold, 0, 0.009, 0, { cast: false }));
    giftLid.add(box(0.116, 0.018, 0.018, materials.gold, 0, 0.009, 0, { cast: false }));
    smallGift.add(giftLid);
  }
  smallGift.position.set(0.59, TABLE_TOP_Y, 0.27);
  smallGift.rotation.y = 0.24;
  setInteractive(smallGift, "table-gift");
  tableGrp.add(smallGift);
  snapToLocalY(smallGift, TABLE_TOP_Y, tableGrp);

  lounge.add(tableGrp);
  snapToLocalY(tableGrp, ROOM_SPEC.RUG_TOP_Y, lounge);
  // 茶几整体 + 四脚柔和接地接触暗影
  lounge.add(contactShadowDecal(1.56, 0.96, materials.contactShadow, 0.05, 0.05, ROOM_SPEC.RUG_TOP_Y + 0.0014, 0.72));

  const starlight = createStarlight(textures);
  lounge.add(starlight.pts);

  const COCOA_LEVELS = [0.088, 0.068, 0.048, 0.028];
  const state = {
    musicOn: false,
    carouselOn: true, // 默认轻柔转动旋转木马，点击可启停并联动八音盒
    carouselSpeed: 0.85,
    jackPhase: "closed", // "closed" | "winding" | "open" | "closing"
    jackTimer: 0,
    jackPopSpring: 0,
    lampOn: true,
    nodTime: 2,
    candleJump: 0,
    cocoaBoost: 0,
    cocoaSips: 0,
    cocoaTargetY: COCOA_LEVELS[0],
    cocoaRefillTimer: 0,
    fireHeatLevel: 2,
    flipTime: 2,
    starProgress: 1,
    starActive: false,
  };
  const baseHeadX = nutSoldier.head.rotation.x;

  return {
    group: lounge,
    tableGroup: tableGrp,
    shreddedTree,
    anchors: {
      floorLamp: floorLampObj.lamp.position.clone().add(new THREE.Vector3(0, 1.44, 0)),
      lantern: new THREE.Vector3(0.05 + 0.54, ROOM_SPEC.RUG_TOP_Y + TABLE_TOP_Y + 0.25, 0.05 + 0.12),
    },
    setLampOn(on) {
      state.lampOn = !!on;
      floorLampObj.bulb.visible = state.lampOn;
      floorLampObj.glow.visible = state.lampOn;
      floorLampObj.shadeMat.emissiveIntensity = state.lampOn ? 0.42 : 0.0;
      if (floorLampGlbShadeMat) floorLampGlbShadeMat.emissiveIntensity = state.lampOn ? 0.45 : 0.0;
      deskLamp.bulb.visible = state.lampOn;
      deskLamp.glow.visible = state.lampOn;
      deskLamp.shadeMat.emissiveIntensity = state.lampOn ? 0.48 : 0.0;
      if (deskLampGlbShadeMat) deskLampGlbShadeMat.emissiveIntensity = state.lampOn ? 0.50 : 0.0;
    },
    setFireHeat(level) {
      state.fireHeatLevel = Math.max(1, Math.min(3, Math.round(level)));
    },
    sipCocoa() {
      state.cocoaBoost = 3.2;
      let refilled = false;
      if (state.cocoaSips >= 3) {
        state.cocoaSips = 0;
        state.cocoaTargetY = COCOA_LEVELS[0];
        state.cocoaRefillTimer = 0;
        refilled = true;
      } else {
        state.cocoaSips += 1;
        state.cocoaTargetY = COCOA_LEVELS[state.cocoaSips];
        state.cocoaRefillTimer = state.cocoaSips >= 3 ? 2.4 : 0;
      }
      return { sips: state.cocoaSips, refilled, targetY: state.cocoaTargetY };
    },
    refillCocoa() {
      state.cocoaSips = 0;
      state.cocoaTargetY = COCOA_LEVELS[0];
      state.cocoaRefillTimer = 0;
      state.cocoaBoost = 4.2;
      return { sips: 0, refilled: true, targetY: state.cocoaTargetY };
    },
    getCocoaState() {
      return {
        sips: state.cocoaSips,
        liquidY: +liquidGroup.position.y.toFixed(4),
        targetY: state.cocoaTargetY,
      };
    },
    flipDiaryPage() {
      state.flipTime = 0;
      bookObj.flipPivot.visible = true;
    },
    setMusicBox(active) {
      state.musicOn = !!active;
      state.carouselOn = !!active;
    },
    toggleCarousel() {
      state.carouselOn = !state.carouselOn;
      state.musicOn = state.carouselOn;
      return state.carouselOn;
    },
    toggleJackInBox(immediateOpen = false) {
      if (immediateOpen) {
        state.jackPhase = "open";
        state.jackTimer = 0.25;
        jackBox.bunnyPivot.visible = true;
        return true;
      }
      if (state.jackPhase === "closed" || state.jackPhase === "closing") {
        state.jackPhase = "winding";
        state.jackTimer = 0;
        return true;
      } else {
        state.jackPhase = "closing";
        state.jackTimer = 0;
        return false;
      }
    },
    getPlaygroundState() {
      return {
        carouselOn: state.carouselOn,
        jackPhase: state.jackPhase,
        jackOpen: state.jackPhase === "open" || state.jackPhase === "winding",
      };
    },
    setHat(visible) { nutSoldier.hat.visible = !!visible; },
    nodNutcracker() { state.nodTime = 0; },
    jumpCandle() { state.candleJump = 1.1; },
    triggerStarlight() {
      state.starProgress = 0;
      state.starActive = true;
      starlight.pts.visible = true;
    },
    setPixelRatio(pr) {
      starlight.mat.uniforms.uPixelRatio.value = pr;
    },
    update(dt, elapsed, cam = null) {
      shreddedTree.update(dt, elapsed, cam);
      // 1) 迷你圣诞旋转木马平滑启停 + 4 匹小木马优雅上下起伏
      const targetSpd = state.carouselOn ? 1.18 : 0;
      state.carouselSpeed += (targetSpd - state.carouselSpeed) * Math.min(1, dt * 3.0);
      carousel.spinner.rotation.y += state.carouselSpeed * dt;
      for (let i = 0; i < carousel.horses.length; i++) {
        const h = carousel.horses[i];
        const bob = state.carouselSpeed > 0.02 ? Math.sin(elapsed * 3.2 + h.phase) * 0.016 : 0;
        h.mesh.position.y = (h.baseY ?? 0.068) + bob;
      }
      carousel.topGlow.material.opacity = state.carouselOn ? (0.48 + Math.sin(elapsed * 4.5) * 0.08) : 0.16;

      // 2) 发条惊喜弹跳盒状态机：上发条旋转 → 盖子猛然弹开 → 弹簧白兔颤巍巍蹦出 → 点击按回盒内
      if (state.jackPhase === "winding") {
        state.jackTimer += dt;
        jackBox.crank.rotation.x += dt * 15.0;
        jackBox.lidPivot.rotation.x = Math.sin(state.jackTimer * 28.0) * 0.04;
        if (state.jackTimer >= 0.48) {
          state.jackPhase = "open";
          state.jackTimer = 0;
          jackBox.bunnyPivot.visible = true;
        }
      } else if (state.jackPhase === "open") {
        state.jackTimer += dt;
        const t = state.jackTimer;
        const openK = Math.min(1, t / 0.18);
        jackBox.lidPivot.rotation.x = -1.96 * openK;
        // 阻尼弹簧过冲弹跳（蹦出后微微颤巍巍晃动！）
        const springY = 1.0 - Math.exp(-t * 5.2) * Math.cos(t * 16.5);
        const swayZ = Math.exp(-t * 2.4) * Math.sin(t * 13.0) * 0.24 + Math.sin(elapsed * 2.8) * 0.05;
        const swayX = Math.exp(-t * 2.8) * Math.cos(t * 11.0) * 0.16;
        jackBox.bunnyPivot.visible = true;
        jackBox.bunnyPivot.scale.set(0.95 + 0.08 * Math.exp(-t * 4), Math.max(0.15, springY), 0.95 + 0.08 * Math.exp(-t * 4));
        jackBox.bunnyPivot.rotation.set(swayX, 0, swayZ);
      } else if (state.jackPhase === "closing") {
        state.jackTimer += dt;
        const k = Math.min(1, state.jackTimer / 0.26);
        jackBox.lidPivot.rotation.x = -1.96 * (1 - k);
        jackBox.bunnyPivot.scale.set(0.85, Math.max(0.08, 1 - k * 0.92), 0.85);
        jackBox.bunnyPivot.rotation.set(0, 0, 0);
        if (k >= 1) {
          state.jackPhase = "closed";
          jackBox.lidPivot.rotation.x = 0;
          jackBox.bunnyPivot.visible = false;
        }
      } else {
        jackBox.lidPivot.rotation.x = 0;
        jackBox.bunnyPivot.visible = false;
      }

      // 3) 热可可液面平滑升降（喝完 3 口自动续满）+ 自定义 Shader 柔软卷曲热气
      if (state.cocoaRefillTimer > 0) {
        state.cocoaRefillTimer -= dt;
        if (state.cocoaRefillTimer <= 0) {
          state.cocoaSips = 0;
          state.cocoaTargetY = COCOA_LEVELS[0];
          state.cocoaBoost = 2.6;
        }
      }
      liquidGroup.position.y += (state.cocoaTargetY - liquidGroup.position.y) * Math.min(1, dt * 5.2);
      if (state.cocoaBoost > 0) state.cocoaBoost = Math.max(0, state.cocoaBoost - dt);
      const fireHeatBonus = state.fireHeatLevel === 3 ? 0.52 : state.fireHeatLevel === 2 ? 0.22 : 0.0;
      const steamBoost = 0.28 + fireHeatBonus + Math.min(1, state.cocoaBoost / 1.5) * 0.95;
      for (let i = 0; i < steamMats.length; i++) {
        steamMats[i].uniforms.uTime.value = elapsed;
        steamMats[i].uniforms.uBoost.value = steamBoost;
      }

      // 4) 手账本翻页动画
      if (state.flipTime < 0.75) {
        state.flipTime += dt;
        const t = Math.min(1, state.flipTime / 0.75);
        bookObj.flipPivot.rotation.z = t * Math.PI;
        if (t >= 1) bookObj.flipPivot.visible = false;
      }

      // 5) 胡桃夹子士兵：下巴咔哒开合 + 举右臂持权杖行军礼 + 轻快交替踏步（同时兼容 GLB 英雄态）
      if (state.nodTime < 1.6) {
        state.nodTime += dt;
        const env = Math.sin(Math.min(1, state.nodTime / 1.6) * Math.PI);
        nutSoldier.head.rotation.x = baseHeadX + Math.sin(state.nodTime * 7.5) * 0.14 * env;
        nutSoldier.jaw.position.y = 0.012 - Math.abs(Math.sin(state.nodTime * 15.0)) * 0.008 * env;
        nutSoldier.rightArm.rotation.x = -1.15 * env;
        nutSoldier.legL.position.y = 0.018 + Math.max(0, Math.sin(state.nodTime * 11.0)) * 0.014 * env;
        nutSoldier.legR.position.y = 0.018 + Math.max(0, -Math.sin(state.nodTime * 11.0)) * 0.014 * env;
        if (nutSoldier.glbBody && nutSoldier.glbBody.visible) {
          nutSoldier.glbBody.position.y = Math.abs(Math.sin(state.nodTime * 11.0)) * 0.018 * env;
          nutSoldier.glbBody.rotation.x = Math.sin(state.nodTime * 7.5) * 0.12 * env;
          nutSoldier.glbBody.rotation.z = Math.sin(state.nodTime * 11.0) * 0.08 * env;
        }
      } else {
        nutSoldier.head.rotation.x = baseHeadX;
        nutSoldier.jaw.position.y = 0.012;
        nutSoldier.rightArm.rotation.x = 0;
        nutSoldier.legL.position.y = 0.018;
        nutSoldier.legR.position.y = 0.018;
        if (nutSoldier.glbBody) {
          nutSoldier.glbBody.position.y = 0;
          nutSoldier.glbBody.rotation.set(0, 0, 0);
        }
      }

      // 6) 星光粒子爆发 + 礼盒盖弹开 / 精模欢快轻跃
      if (state.starActive) {
        state.starProgress += dt / 1.5;
        starlight.mat.uniforms.uProgress.value = state.starProgress;
        const lidLift = Math.sin(Math.min(1, state.starProgress * 1.35) * Math.PI);
        giftLid.position.y = tableGiftBaseY + lidLift * 0.044;
        giftLid.rotation.x = -lidLift * (tableGiftBaseY > 0 ? 0.35 : 0.18);
        if (state.starProgress >= 1) {
          state.starActive = false;
          starlight.pts.visible = false;
          giftLid.position.y = tableGiftBaseY;
          giftLid.rotation.x = 0;
        }
      }
    },
  };
}
