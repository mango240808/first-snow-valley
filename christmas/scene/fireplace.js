import * as THREE from "../../vendor/three.module.min.js";
import {
  box,
  bevelBox,
  cylinder,
  sphere,
  torus,
  lathe,
  tube,
  plane,
  group,
  setInteractive,
  createGlowSprite,
  contactShadowDecal,
  snapToLocalY,
} from "./primitives.js";

const FIRE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FIRE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.52;
    for (int i = 0; i < 4; i++) { v += noise(p) * a; p = p * 2.03 + vec2(4.6, 8.2); a *= 0.5; }
    return v;
  }
  void main() {
    vec2 uv = vUv;
    vec2 p = uv - 0.5;
    float t = uTime * 1.55 + uSeed * 9.0;
    float vert = 1.0 - uv.y;
    p.x += sin(uv.y * 12.0 - t * 2.2 + uSeed * 4.0) * 0.038 * vert + sin(uv.y * 23.0 + t * 3.1) * 0.015;
    float n = fbm(vec2(uv.x * 5.2 + uSeed, uv.y * 4.4 - t));
    float bodyW = 0.26 * pow(vert, 0.78) + 0.05;
    float body = (1.0 - smoothstep(bodyW * 0.55, bodyW, abs(p.x)))
               * smoothstep(0.02, 0.18, uv.y)
               * (1.0 - smoothstep(0.62 + n * 0.26, 0.98, uv.y));
    float tongues = smoothstep(0.18, 0.92, abs(sin(uv.x * 16.0 + uv.y * 14.0 + t * 3.4 + n * 3.2)) + n * 0.32);
    float coreW = 0.12 * pow(vert, 1.25);
    float core = (1.0 - smoothstep(coreW * 0.25, coreW, abs(p.x)))
               * smoothstep(0.04, 0.28, uv.y) * (1.0 - smoothstep(0.42, 0.74, uv.y));
    float alpha = (body * (0.24 + tongues * 0.72) + core * 0.60) * clamp(uIntensity, 0.35, 1.55);
    alpha *= smoothstep(0.0, 0.10, uv.y);
    if (alpha < 0.02) discard;

    // 克制 HDR 峰值，配合 Bloom 阈值 1.05 呈现柔和电影火晕而非死白过曝
    vec3 ember = vec3(0.95, 0.18, 0.02);
    vec3 amber = vec3(2.2, 0.65, 0.09);
    vec3 gold  = vec3(3.4, 1.75, 0.45);
    vec3 col = mix(ember, amber, body * 0.85);
    col = mix(col, gold, core * 0.88);
    col *= mix(0.65, 1.22, clamp((uIntensity - 0.4) / 1.1, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

// 碳化原木发光余烬着色器
const EMBER_LOG_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntensity;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
  }
  void main() {
    float crack = smoothstep(0.58, 0.86, vn(vUv * vec2(12.0, 26.0)) * 0.65 + vn(vUv * vec2(28.0, 54.0)) * 0.35);
    float pulse = 0.72 + 0.28 * sin(uTime * 3.1 + vUv.y * 8.0);
    vec3 charCol = vec3(0.05, 0.035, 0.03);
    vec3 glowCol = vec3(2.8, 0.55, 0.06) * crack * pulse * smoothstep(0.1, 0.6, vUv.x) * clamp(uIntensity, 0.5, 1.45);
    gl_FragColor = vec4(charCol + glowCol, 1.0);
  }
`;

// 炉边铸铁水壶壶嘴柔软卷曲白气着色器
const KETTLE_STEAM_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uStrength;
  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.3);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.52;
    for (int i = 0; i < 4; i++) { v += noise(p) * a; p = p * 2.04 + vec2(3.7, 5.1); a *= 0.5; }
    return v;
  }
  void main() {
    vec2 uv = vUv;
    float sway = sin(uv.y * 6.8 - uTime * 2.0) * 0.14 * uv.y;
    float dx = abs((uv.x - 0.5) - sway);
    // 底部从壶嘴细细升起再柔和扩散，彻底消除硬底边
    float plume = 1.0 - smoothstep(0.02 + uv.y * 0.04, 0.09 + uv.y * 0.28, dx);
    float n = fbm(vec2(uv.x * 3.8, uv.y * 4.2 - uTime * 0.95));
    float env = smoothstep(0.04, 0.28, uv.y) * (1.0 - smoothstep(0.54, 1.0, uv.y));
    float a = plume * env * smoothstep(0.20, 0.76, n) * clamp(uStrength, 0.0, 1.3) * 0.48;
    if (a < 0.01) discard;
    gl_FragColor = vec4(0.95, 0.96, 1.0, clamp(a, 0.0, 0.52));
  }
`;

// 连续平滑一体成型的针织圣诞袜（P1 Blender Fair Isle 粗毛线绞花圣诞袜 Hero GLB 热替换，完整保留摆动与彩纸喷涌）
function createKnitStocking(fabricMat, cuffMat, sideSign = 1) {
  const st = group("knit-stocking");
  const proc = group("knit-stocking-procedural");
  const glb = group("knit-stocking-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  st.add(proc, glb);

  // 从顶部平滑弯曲到脚跟再前翘到脚尖的一体连续曲线管（程序化回退）
  const curvePts = [
    [0.0, -0.02, 0.0],
    [0.0, -0.10, 0.005],
    [sideSign * 0.008, -0.185, 0.010],
    [sideSign * 0.036, -0.235, 0.014],
    [sideSign * 0.092, -0.250, 0.016],
  ];
  const sockTube = tube(curvePts, 0.044, fabricMat, 26, 16);
  sockTube.scale.set(1.0, 1.0, 0.64);
  proc.add(sockTube);
  // 浑圆脚尖撞色包头
  const toe = sphere(0.043, cuffMat, sideSign * 0.096, -0.250, 0.010, { ws: 14, hs: 10 });
  toe.scale.set(1.12, 0.96, 0.66);
  proc.add(toe);
  // 蓬松奶油白毛绒翻领袜口 + 顶部挂环（挂在花环下方，绝不穿模）
  const cuff = bevelBox(0.108, 0.052, 0.068, 0.018, cuffMat, 0, -0.022, 0.002, { segments: 3 });
  proc.add(cuff);
  const loop = torus(0.018, 0.004, cuffMat, -sideSign * 0.028, 0.014, -0.008, 6, 14, { cast: false });
  proc.add(loop);

  st.userData._sockProc = proc;
  st.userData._sockGlb = glb;
  st.userData._sockSide = sideSign;
  return st;
}

// 炉边锻铁吊架铸铁小水壶（Phase 3 双容器 Hero GLB 热替换，完整保留炉壁弯臂与实时蒸汽 Shader）
function createHearthKettle(materials, heroAssets = null) {
  const grp = group("hearth-cast-kettle");
  grp.userData.noBatch = true;
  grp.userData.noLightmap = true;
  // 锻铁侧壁弯臂支架
  grp.add(tube([[-0.28, 0.44, -0.06], [-0.20, 0.44, 0.02], [-0.10, 0.42, 0.06], [0.0, 0.36, 0.06]], 0.009, materials.wroughtIron, 16, 8));
  grp.add(cylinder(0.0045, 0.0045, 0.11, materials.wroughtIron, 0.0, 0.30, 0.06, 6, { cast: false }));
  // 铸铁水壶本体容器
  const kt = group("cast-iron-kettle-body");
  kt.position.set(0.0, 0.09, 0.06);
  const ktProc = group("kettle-procedural");
  ktProc.add(lathe(
    [[0.064, 0], [0.090, 0.030], [0.094, 0.078], [0.072, 0.120], [0.048, 0.134]],
    materials.castIron, 20,
  ));
  ktProc.add(lathe([[0.048, 0.132], [0.028, 0.148], [0.008, 0.158]], materials.castIron, 16));
  ktProc.add(sphere(0.012, materials.brass, 0, 0.166, 0, { cast: false }));
  // 弯曲壶嘴 + 拱形铁提梁
  ktProc.add(tube([[0.078, 0.056, 0.01], [0.118, 0.082, 0.02], [0.136, 0.128, 0.025], [0.144, 0.142, 0.026]], 0.010, materials.castIron, 14, 8));
  ktProc.add(tube([[-0.076, 0.114, 0], [-0.058, 0.195, 0], [0, 0.212, 0], [0.058, 0.195, 0], [0.076, 0.114, 0]], 0.006, materials.wroughtIron, 16, 6));
  kt.add(ktProc);

  const ktGlb = group("kettle-glb-hero");
  ktGlb.userData.noBatch = true;
  ktGlb.userData.noLightmap = true;
  ktGlb.visible = false;
  kt.add(ktGlb);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("hearth_kettle", {
      proceduralGroup: ktProc,
      glbGroup: ktGlb,
    });
  }

  // 壶嘴交叉三面 Shader 蒸汽片（宽大柔和，炉火旺时清晰可见白气袅袅）
  const steamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStrength: { value: 0.9 } },
    vertexShader: FIRE_VERT,
    fragmentShader: KETTLE_STEAM_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.36), steamMat);
    sp.position.set(0.150, 0.315, 0.026);
    sp.rotation.y = (i / 3) * Math.PI + 0.15;
    sp.renderOrder = 6;
    sp.userData.noBatch = true;
    kt.add(sp);
  }
  grp.add(kt);
  setInteractive(grp, "pour-kettle");
  return { group: grp, steamMat };
}

function createOpeningArch(w, h) {
  const r = w / 2;
  const s = h - r;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, s);
  shape.absarc(0, s, r, 0, Math.PI, false);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 24);
}

// 炉前圆形编织猫窝 + 蜷缩酣睡的毛绒橘猫（柔和呼吸、偶尔轻甩尾巴、点击抚摸发出温暖呼噜声）
function createSleepingCat(materials, textures, heroAssets = null) {
  const catRoot = group("fireplace-sleeping-cat");

  // 1) 圆形暖米色编织猫窝垫（加宽适配 Phase 4 v2 Voxel 精雕橘猫，精确贴地 y = 0，零边缘穿插）
  const cushion = cylinder(0.285, 0.305, 0.045, materials.creamWool, 0, 0.0225, 0, 28);
  cushion.receiveShadow = true;
  catRoot.add(cushion);
  const rim = torus(0.282, 0.044, materials.plaid, 0, 0.046, 0, 10, 28);
  rim.rotation.x = Math.PI / 2;
  catRoot.add(rim);

  // 程序化柔和奶油橘白毛绒纹理（压低高反差过曝，呈现温暖绒毛质感）
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#b5692c";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 26) {
    ctx.fillStyle = "rgba(112, 52, 16, 0.24)";
    ctx.beginPath();
    ctx.ellipse(128, y, 130, 8, 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 5500; i++) {
    ctx.fillStyle = i % 2 ? "rgba(236, 198, 152, 0.09)" : "rgba(88, 38, 12, 0.09)";
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 1.5);
  }
  const catTex = new THREE.CanvasTexture(c);
  catTex.colorSpace = THREE.SRGBColorSpace;
  catTex.wrapS = catTex.wrapT = THREE.RepeatWrapping;
  const catFurMat = new THREE.MeshPhysicalMaterial({
    map: catTex,
    roughness: 0.96,
    metalness: 0.0,
    sheen: 0.72,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color(0xdca26c),
  });
  const catBellyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7e7d2,
    roughness: 0.94,
    sheen: 0.92,
    sheenColor: new THREE.Color(0xffffff),
  });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xd98a88, roughness: 0.65 });
  const eyeLineMat = new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 0.9 });

  // 2) 蜷缩成团的橘猫本体（可随呼吸柔和起伏）
  const bodyGrp = group("cat-body-breath");
  bodyGrp.userData.dynamic = true;
  bodyGrp.position.set(0, 0.052, 0);

  const torso = sphere(0.145, catFurMat, -0.02, 0.072, -0.015, { ws: 20, hs: 16 });
  torso.scale.set(1.24, 0.72, 1.02);
  bodyGrp.add(torso);
  const hip = sphere(0.112, catFurMat, -0.10, 0.068, 0.035, { ws: 16, hs: 12 });
  hip.scale.set(1.06, 0.76, 1.0);
  bodyGrp.add(hip);
  // 白色小前爪垫在脸颊下
  const pawL = sphere(0.036, catBellyMat, 0.135, 0.026, 0.072, { ws: 12, hs: 10 });
  pawL.scale.set(1.25, 0.65, 0.85);
  const pawR = sphere(0.034, catBellyMat, 0.088, 0.024, 0.118, { ws: 12, hs: 10 });
  pawR.scale.set(1.2, 0.65, 0.85);
  bodyGrp.add(pawL, pawR);

  // 圆润猫头（轻轻枕在前爪上）
  const headGrp = group("cat-head");
  headGrp.userData.dynamic = true;
  headGrp.position.set(0.105, 0.082, 0.058);
  headGrp.rotation.set(0.12, 0.55, -0.16);
  const head = sphere(0.078, catFurMat, 0, 0, 0, { ws: 18, hs: 14 });
  head.scale.set(1.08, 0.92, 0.98);
  headGrp.add(head);
  const cheek = sphere(0.044, catBellyMat, 0, -0.018, 0.056, { ws: 12, hs: 10 });
  cheek.scale.set(1.22, 0.78, 0.72);
  headGrp.add(cheek);
  // 两只尖圆三角猫耳 + 粉内耳
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.054, 4), catFurMat);
    ear.position.set(sx * 0.048, 0.070, -0.008);
    ear.rotation.set(-0.1, sx * 0.25, -sx * 0.28);
    headGrp.add(ear);
    const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.034, 4), noseMat);
    earIn.position.set(sx * 0.048, 0.066, 0.004);
    earIn.rotation.set(-0.1, sx * 0.25, -sx * 0.28);
    headGrp.add(earIn);
    // 安心闭着的月牙笑眼
    const eyeArc = torus(0.013, 0.0024, eyeLineMat, sx * 0.028, 0.008, 0.068, 6, 12, { cast: false });
    eyeArc.rotation.z = Math.PI;
    eyeArc.scale.set(1.1, 0.65, 1);
    headGrp.add(eyeArc);
  }
  headGrp.add(sphere(0.009, noseMat, 0, -0.008, 0.079, { cast: false }));
  bodyGrp.add(headGrp);

  // 环绕身侧的可摆动毛绒猫尾
  const tailPivot = group("cat-tail");
  tailPivot.userData.dynamic = true;
  tailPivot.position.set(-0.15, 0.048, 0.05);
  const tailMesh = tube(
    [[0, 0, 0], [-0.04, 0.01, 0.08], [0.02, 0.015, 0.14], [0.10, 0.02, 0.145], [0.16, 0.028, 0.125]],
    0.024, catFurMat, 18, 10,
  );
  tailPivot.add(tailMesh);
  tailPivot.add(sphere(0.024, catBellyMat, 0.165, 0.028, 0.122, { cast: false }));
  bodyGrp.add(tailPivot);

  catRoot.add(bodyGrp);

  // Phase 3: 炉前酣睡橘猫 GLB 英雄槽位（精准落坐于 4.5cm 编织软垫顶面，共享呼噜光晕与 pet-cat 交互）
  const catGlbGrp = group("cat-glb-hero");
  catGlbGrp.userData.dynamic = true;
  catGlbGrp.userData.noBatch = true;
  catGlbGrp.userData.noLightmap = true;
  catGlbGrp.position.set(0, 0.044, 0);
  catGlbGrp.visible = false;
  catRoot.add(catGlbGrp);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("fireplace_cat", {
      proceduralGroup: bodyGrp,
      glbGroup: catGlbGrp,
    });
  }

  // 抚摸时飘出的温暖小光晕粒子
  const purrGlow = createGlowSprite(textures.glow, 0xffd28a, 0.28, 0.0);
  purrGlow.position.set(0.08, 0.26, 0.06);
  catRoot.add(purrGlow);

  setInteractive(catRoot, "pet-cat");
  return { group: catRoot, bodyGrp, catGlbGrp, headGrp, tailPivot, purrGlow };
}

// 圣诞袜点击喷涌的双层绚丽爆发：160 粒耀眼金色星火喷泉 + 120 片实体彩纸片与彩色糖果球（InstancedMesh，0 Draw Call 负担）
function createStockingConfetti(textures) {
  const grp = group("stocking-confetti-burst");
  grp.visible = false;
  grp.userData.noBatch = true;

  const N = 160;
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const origin = new Float32Array(N * 3);
  const phase = new Float32Array(N);
  const palette = [
    [1.0, 0.86, 0.24], // 鎏金星火
    [1.0, 0.22, 0.26], // 圣诞红糖果
    [0.24, 0.92, 0.46], // 冬青翠绿
    [1.0, 0.96, 0.84], // 奶油糖霜白
    [1.0, 0.52, 0.84], // 糖果玫瑰粉
    [0.42, 0.86, 1.0], // 冰晶雪蓝
  ];
  const sockXs = [-0.58, -0.20, 0.20, 0.58];
  let seed = 88421;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  for (let i = 0; i < N; i++) {
    const sx = sockXs[i % sockXs.length];
    origin[i * 3] = sx + (rnd() - 0.5) * 0.05;
    origin[i * 3 + 1] = 1.34;
    origin[i * 3 + 2] = 0.66;
    pos[i * 3] = origin[i * 3];
    pos[i * 3 + 1] = origin[i * 3 + 1];
    pos[i * 3 + 2] = origin[i * 3 + 2];
    const ang = (rnd() - 0.5) * 1.45;
    const spd = 0.36 + rnd() * 0.68;
    vel[i * 3] = Math.sin(ang) * spd * 0.72;
    vel[i * 3 + 1] = 0.68 + rnd() * 0.78;
    vel[i * 3 + 2] = 0.28 + rnd() * 0.46;
    const c = palette[i % palette.length];
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    phase[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.095,
    vertexColors: true,
    map: textures.glow,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = 7;
  pts.userData.noBatch = true;
  grp.add(pts);

  // 实体缤纷彩纸片（96 片旋转飞舞）+ 实体糖果球（32 颗红白绿金糖果）从 4 只袜口向上喷泉式涌出！
  const paperCount = 96;
  const paperGeo = new THREE.BoxGeometry(0.028, 0.018, 0.003);
  const paperMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const papers = new THREE.InstancedMesh(paperGeo, paperMat, paperCount);
  const paperColor = new THREE.Color();
  for (let i = 0; i < paperCount; i++) {
    const c = palette[i % palette.length];
    paperColor.setRGB(c[0] * 1.25, c[1] * 1.25, c[2] * 1.25);
    papers.setColorAt(i, paperColor);
  }
  if (papers.instanceColor) papers.instanceColor.needsUpdate = true;
  papers.frustumCulled = false;
  grp.add(papers);

  const candyCount = 32;
  const candyGeo = new THREE.SphereGeometry(0.017, 8, 6);
  const candyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const candies = new THREE.InstancedMesh(candyGeo, candyMat, candyCount);
  for (let i = 0; i < candyCount; i++) {
    const c = palette[(i * 2) % palette.length];
    paperColor.setRGB(c[0] * 1.3, c[1] * 1.3, c[2] * 1.3);
    candies.setColorAt(i, paperColor);
  }
  if (candies.instanceColor) candies.instanceColor.needsUpdate = true;
  candies.frustumCulled = false;
  grp.add(candies);

  return { group: grp, pts, geo, mat, papers, paperCount, candies, candyCount, origin, vel, phase, count: N };
}

function createBrassCandlesticks(materials, textures, heroAssets = null) {
  const holder = group("mantle-candles");
  const proc = group("mantle-candles-procedural");
  const glb = group("mantle-candles-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  holder.add(proc, glb);

  const flames = [];
  // 壁炉台两端各立一支修长暖白长杆烛台 + 伴生副烛（程序化回退容器）
  const specs = [
    { x: -0.76, z: 0.02, h: 0.21, ch: 0.16 },
    { x: -0.64, z: -0.02, h: 0.13, ch: 0.12 },
    { x: 0.64, z: -0.02, h: 0.13, ch: 0.12 },
    { x: 0.76, z: 0.02, h: 0.21, ch: 0.16 },
  ];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const unit = group();
    // 车削复古黄铜烛台
    const stand = lathe(
      [[0.048, 0], [0.042, 0.014], [0.016, 0.035], [0.011, sp.h * 0.55], [0.022, sp.h * 0.78], [0.014, sp.h * 0.88], [0.034, sp.h]],
      materials.brass, 20,
    );
    unit.add(stand);
    // 温润米黄蜡烛与圆润短蜡泪（严禁超出蜡烛顶面）
    unit.add(cylinder(0.018, 0.020, sp.ch, materials.wax, 0, sp.h + sp.ch / 2, 0, 14));
    for (let d = 0; d < 3; d++) {
      const a = d * 2.1 + i;
      const dLen = 0.022 + d * 0.008;
      const drip = cylinder(0.0032, 0.0022, dLen, materials.wax, Math.cos(a) * 0.0185, sp.h + sp.ch - dLen * 0.6, Math.sin(a) * 0.0185, 6, { cast: false });
      unit.add(drip);
    }
    // 饱满柔和泪滴形烛火（暖橙金双色层，无刺状竖线）+ 温暖火晕
    const flameY = sp.h + sp.ch + 0.002;
    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.45, 0.62, 0.14),
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
      depthWrite: false,
    });
    const flame = lathe(
      [[0.002, 0], [0.010, 0.008], [0.011, 0.016], [0.0075, 0.026], [0.0025, 0.035], [0.0006, 0.038]],
      outerMat, 14, { cast: false, receive: false },
    );
    flame.position.set(0, flameY, 0);
    flame.userData.noBatch = true;
    const glow = createGlowSprite(textures.glow, 0xff9d38, 0.19, 0.58);
    glow.position.set(0, flameY + 0.018, 0);
    glow.raycast = () => {};
    unit.add(flame, glow);
    unit.position.set(sp.x, 0, sp.z);
    setInteractive(flame, "candle");
    setInteractive(stand, "candle");
    proc.add(unit);
    flames.push({ flame, glow, jump: 0 });
  }

  // P1 融蜡复古黄铜三联烛台群 Hero GLB（壁炉台左右对称双托盘共 6 支烛火 + 单 Points 光晕，总计 5 Draw Calls / 0 阴影）
  const glbFlames = [];
  let glbHaloPoints = null;
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("mantel_candles", {
      proceduralGroup: proc,
      glbGroup: glb,
      attachRoot: false,
      onLoaded: (root, meta) => {
        if (glb.children.length > 0) return;
        const placements = [
          { x: -0.78, z: 0.0, ry: 0.22 },
          { x: 0.78, z: 0.0, ry: -0.34 },
        ];
        const haloCoords = [];
        const fLocal = Array.isArray(meta?.flamePositions) ? meta.flamePositions : [[0, 0.34, -0.018], [0.056, 0.268, 0.024], [-0.056, 0.215, 0.022]];
        for (const pl of placements) {
          const inst = root.clone(true);
          inst.position.set(pl.x, 0, pl.z);
          inst.rotation.y = pl.ry;
          setInteractive(inst, "candle");
          glb.add(inst);
          const flMesh = inst.getObjectByName("Candlesticks_Flames_Glow");
          if (flMesh) glbFlames.push({ mesh: flMesh, jump: 0 });
          const c = Math.cos(pl.ry), s = Math.sin(pl.ry);
          for (const fp of fLocal) {
            haloCoords.push(
              pl.x + fp[0] * c + fp[2] * s,
              fp[1],
              pl.z - fp[0] * s + fp[2] * c,
            );
          }
        }
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(haloCoords), 3));
        const pMat = new THREE.PointsMaterial({
          map: textures.glow,
          color: 0xffa642,
          size: 0.20,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        glbHaloPoints = new THREE.Points(pGeo, pMat);
        glbHaloPoints.name = "mantle-candles-glb-halos";
        glbHaloPoints.userData.noBatch = true;
        glbHaloPoints.raycast = () => {};
        glb.add(glbHaloPoints);
      },
    });
  }
  return {
    group: holder,
    flames,
    glbFlames,
    jumpGlb() {
      for (const gf of glbFlames) gf.jump = 1.1;
    },
    updateGlb(dt, elapsed) {
      let maxJump = 0;
      for (let i = 0; i < glbFlames.length; i++) {
        const gf = glbFlames[i];
        if (gf.jump > 0) gf.jump = Math.max(0, gf.jump - dt);
        maxJump = Math.max(maxJump, gf.jump);
        const j = gf.jump > 0 ? Math.sin(gf.jump * 24) * gf.jump * 0.14 : 0;
        const fl = Math.sin(elapsed * 11.2 + i * 2.5) * 0.035;
        gf.mesh.scale.set(1.0 + fl, 1.0 + fl * 1.3 + j, 1.0 + fl);
      }
      if (glbHaloPoints) {
        glbHaloPoints.material.opacity = Math.min(0.85, 0.54 + Math.sin(elapsed * 8.2) * 0.06 + maxJump * 0.16);
      }
    },
  };
}

function createVintageClock(materials, heroAssets = null) {
  const clk = group("mantle-clock");
  clk.userData.noBatch = true;
  clk.userData.noLightmap = true;
  const clkProc = group("mantle-clock-procedural");
  // 带倒角胡桃木机械摆钟外壳 + 下方钟摆视窗
  clkProc.add(bevelBox(0.24, 0.042, 0.13, 0.006, materials.darkOak, 0, 0.021, 0));
  clkProc.add(bevelBox(0.20, 0.29, 0.105, 0.01, materials.timberBeam, 0, 0.185, 0));
  clkProc.add(bevelBox(0.23, 0.026, 0.125, 0.006, materials.darkOak, 0, 0.34, 0));
  // 钟盘与黄铜表圈
  const bezel = lathe([[0.064, 0], [0.068, 0.014], [0.058, 0.022]], materials.brass, 24);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.245, 0.052);
  clkProc.add(bezel);
  const dial = cylinder(0.056, 0.056, 0.008, materials.linenCream, 0, 0.245, 0.058, 24, { cast: false });
  dial.rotation.x = Math.PI / 2;
  clkProc.add(dial);
  clkProc.add(box(0.092, 0.115, 0.012, new THREE.MeshStandardMaterial({ color: 0x0e0a08, roughness: 0.92 }), 0, 0.112, 0.051, { cast: false }));
  clkProc.add(bevelBox(0.105, 0.012, 0.018, 0.003, materials.brass, 0, 0.172, 0.055, { cast: false }));
  clkProc.add(bevelBox(0.105, 0.012, 0.018, 0.003, materials.brass, 0, 0.052, 0.055, { cast: false }));
  clk.add(clkProc);

  // Phase 3 Hero GLB 复古雕花拱顶胡桃木壁炉座钟（保留实时同步时针/分针与摆动黄铜钟摆）
  const clkGlb = group("mantle-clock-glb");
  clkGlb.userData.noBatch = true;
  clkGlb.userData.noLightmap = true;
  clkGlb.visible = false;
  clk.add(clkGlb);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("mantel_clock", {
      proceduralGroup: clkProc,
      glbGroup: clkGlb,
    });
  }

  // 精准校准的 512×512 描金双圈珐琅罗马数字表盘（外圈 60 格铁轨分钟刻度 + 内圈描金环，中心对齐 mantel_clock.glb 表盘圆心 y=0.196, z=0.049）
  const dialCvs = document.createElement("canvas");
  dialCvs.width = dialCvs.height = 512;
  const dctx = dialCvs.getContext("2d");
  if (dctx) {
    const cx = 256, cy = 256;
    const grd = dctx.createRadialGradient(cx, cy - 18, 22, cx, cy, 246);
    grd.addColorStop(0, "#fef9ec");
    grd.addColorStop(0.76, "#f3e5c7");
    grd.addColorStop(0.94, "#d7be92");
    grd.addColorStop(1, "#b49464");
    dctx.fillStyle = grd;
    dctx.beginPath();
    dctx.arc(cx, cy, 244, 0, Math.PI * 2);
    dctx.fill();
    // 外圈双描金边
    dctx.strokeStyle = "#8f6b2e";
    dctx.lineWidth = 7;
    dctx.stroke();
    dctx.strokeStyle = "rgba(143,107,46,0.55)";
    dctx.lineWidth = 2.5;
    dctx.beginPath();
    dctx.arc(cx, cy, 224, 0, Math.PI * 2);
    dctx.stroke();
    dctx.beginPath();
    dctx.arc(cx, cy, 198, 0, Math.PI * 2);
    dctx.stroke();
    // 60 格精细铁轨分钟刻度
    for (let m = 0; m < 60; m++) {
      const a = (m / 60) * Math.PI * 2 - Math.PI / 2;
      const isHr = m % 5 === 0;
      const r0 = isHr ? 190 : 200;
      const r1 = 223;
      dctx.strokeStyle = isHr ? "#22160d" : "rgba(56,38,22,0.62)";
      dctx.lineWidth = isHr ? 5.5 : 2.2;
      dctx.beginPath();
      dctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      dctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      dctx.stroke();
    }
    // 内装饰金环与柔和复古铭文
    dctx.strokeStyle = "rgba(143,107,46,0.42)";
    dctx.lineWidth = 2;
    dctx.beginPath();
    dctx.arc(cx, cy, 118, 0, Math.PI * 2);
    dctx.stroke();
    dctx.fillStyle = "rgba(92,66,38,0.68)";
    dctx.font = 'italic 600 18px Georgia, "Times New Roman", serif';
    dctx.textAlign = "center";
    dctx.textBaseline = "middle";
    dctx.fillText("VALLEY", cx, cy - 52);
    // 12 个粗衬线罗马数字
    const romans = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
    dctx.fillStyle = "#24170e";
    dctx.font = '700 34px Georgia, "Times New Roman", serif';
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
      dctx.fillText(romans[h], cx + Math.cos(a) * 156, cy + Math.sin(a) * 156);
    }
  }
  const dialFaceTex = new THREE.CanvasTexture(dialCvs);
  dialFaceTex.colorSpace = THREE.SRGBColorSpace;
  dialFaceTex.anisotropy = 4;
  const dialFaceMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.0435, 36),
    new THREE.MeshStandardMaterial({ map: dialFaceTex, roughness: 0.36, metalness: 0.05 }),
  );
  dialFaceMesh.name = "clock-enamel-dial";
  dialFaceMesh.position.set(0, 0.196, 0.0485);
  dialFaceMesh.userData.noBatch = true;
  dialFaceMesh.userData.noLightmap = true;
  clk.add(dialFaceMesh);

  // 宝玑式蓝钢烤漆指针（尖尾针身 + 镂空针眼 + 尾部配重）
  const bluedSteelMat = new THREE.MeshStandardMaterial({ color: 0x16243a, roughness: 0.28, metalness: 0.82 });
  const hourHand = group("clock-hour");
  hourHand.userData.dynamic = true;
  hourHand.position.set(0, 0.196, 0.0504);
  hourHand.add(box(0.0044, 0.017, 0.0018, bluedSteelMat, 0, 0.0085, 0, { cast: false }));
  hourHand.add(cylinder(0.0005, 0.0024, 0.010, bluedSteelMat, 0, 0.0215, 0, 6, { cast: false }));
  hourHand.add(box(0.0032, 0.005, 0.0016, bluedSteelMat, 0, -0.003, 0, { cast: false }));
  hourHand.rotation.z = -0.65;

  const minHand = group("clock-min");
  minHand.userData.dynamic = true;
  minHand.position.set(0, 0.196, 0.0520);
  minHand.add(box(0.0030, 0.025, 0.0016, bluedSteelMat, 0, 0.0125, 0, { cast: false }));
  minHand.add(cylinder(0.0004, 0.0018, 0.012, bluedSteelMat, 0, 0.0305, 0, 6, { cast: false }));
  minHand.add(box(0.0024, 0.007, 0.0014, bluedSteelMat, 0, -0.004, 0, { cast: false }));
  minHand.rotation.z = 1.15;

  const secondHand = group("clock-sec");
  secondHand.userData.dynamic = true;
  secondHand.position.set(0, 0.196, 0.0534);
  secondHand.add(box(0.0012, 0.039, 0.0012, materials.brass, 0, 0.0165, 0, { cast: false }));
  secondHand.add(sphere(0.0022, materials.brass, 0, -0.0065, 0, { cast: false, ws: 8, hs: 6 }));
  secondHand.rotation.z = 0;

  const centerPin = sphere(0.0034, materials.brass, 0, 0.196, 0.0542, { cast: false, ws: 10, hs: 8 });
  centerPin.userData.noBatch = true;

  // 微微拱起的防眩玻璃表镜（高光反光增添古董钟立体感）
  const glassDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.0445, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.24),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  );
  glassDome.rotation.x = Math.PI / 2;
  glassDome.position.set(0, 0.196, 0.024);
  glassDome.userData.noBatch = true;
  glassDome.userData.noLightmap = true;
  clk.add(hourHand, minHand, secondHand, centerPin, glassDome);

  const pendulum = group("clock-pendulum");
  pendulum.userData.dynamic = true;
  pendulum.position.set(0, 0.135, 0.047);
  pendulum.add(cylinder(0.0022, 0.0022, 0.058, materials.brass, 0, -0.029, 0, 8, { cast: false }));
  const bob = cylinder(0.013, 0.013, 0.006, materials.gold, 0, -0.060, 0, 16, { cast: false });
  bob.rotation.x = Math.PI / 2;
  pendulum.add(bob);
  clk.add(pendulum);

  setInteractive(clk, "clock-chime");
  return { group: clk, pendulum, hourHand, minHand, secondHand };
}

function createSnowGlobe(materials, heroAssets = null) {
  const globe = group("mantle-snowglobe");
  const proc = group("snowglobe-procedural");
  const glb = group("snowglobe-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  globe.add(proc, glb);

  const base = lathe([[0.082, 0], [0.078, 0.022], [0.066, 0.045], [0.070, 0.056]], materials.darkOak, 22);
  proc.add(base);
  proc.add(torus(0.068, 0.005, materials.brass, 0, 0.056, 0, 6, 22).rotateX(Math.PI / 2));
  const glass = sphere(0.082, materials.clearGlass, 0, 0.132, 0, { cast: false, receive: false });
  glass.userData.noBatch = true;
  proc.add(glass);
  // 内部雪地基座 + 微缩雪屋（摇晃时暖窗亮起）+ 微缩雪松
  proc.add(cylinder(0.056, 0.064, 0.018, materials.creamWool, 0, 0.065, 0, 18, { cast: false }));
  const miniCabin = group("mini-cabin");
  miniCabin.position.set(-0.016, 0.074, 0.004);
  miniCabin.add(box(0.034, 0.024, 0.028, materials.timberBeam, 0, 0.012, 0, { cast: false }));
  const miniRoof = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.022, 4), materials.creamWool);
  miniRoof.rotation.y = Math.PI / 4;
  miniRoof.position.set(0, 0.034, 0);
  miniCabin.add(miniRoof);
  const miniWinMat = new THREE.MeshStandardMaterial({
    color: 0xffd288,
    emissive: 0xff9a36,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const miniWin = box(0.012, 0.010, 0.030, miniWinMat, 0, 0.012, 0, { cast: false });
  miniWin.userData.noBatch = true;
  miniCabin.add(miniWin);
  proc.add(miniCabin);

  const miniTree = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.068, 7), materials.forestFabric);
  miniTree.position.set(0.024, 0.106, -0.008);
  proc.add(miniTree);

  // P1 雕花黑胡桃木水晶小屋雪球 Hero GLB（完整保留 48 粒 InstancedMesh 飘雪与摇晃暖窗亮起）
  let glbWinMat = null;
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("mantel_snowglobe", {
      proceduralGroup: proc,
      glbGroup: glb,
      attachRoot: true,
      onLoaded: (root) => {
        const glassMesh = root.getObjectByName("Snowglobe_Glass");
        if (glassMesh && glassMesh.material) {
          glassMesh.material.transparent = true;
          glassMesh.material.opacity = 0.24;
          glassMesh.material.roughness = 0.05;
          glassMesh.material.depthWrite = false;
          glassMesh.material.needsUpdate = true;
          glassMesh.renderOrder = 4;
        }
        const winMesh = root.getObjectByName("Snowglobe_Win_Glow");
        if (winMesh && winMesh.material) {
          glbWinMat = winMesh.material;
          glbWinMat.emissiveIntensity = 0.65;
        }
      },
    });
  }

  const flakes = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.0032, 5, 4),
    new THREE.MeshBasicMaterial({ color: 0xeaf8ff, toneMapped: false }),
    48,
  );
  const baseFlakes = [];
  for (let i = 0; i < 48; i++) {
    baseFlakes.push({
      angle: i * 1.37,
      r: 0.010 + ((i * 23) % 52) / 1000,
      restY: 0.076 + ((i * 11) % 32) / 1000, // 静止时沉淀在微缩屋顶与雪地基座附近
      peakY: 0.108 + ((i * 19) % 86) / 1000,
      speed: 0.65 + (i % 6) * 0.18,
      fallDelay: (i % 7) * 0.06,
    });
  }
  globe.add(flakes);
  setInteractive(globe, "snowglobe");
  return {
    group: globe,
    flakes,
    baseFlakes,
    miniWinMat,
    setGlbWinGlow(intensity) {
      if (glbWinMat) glbWinMat.emissiveIntensity = intensity;
    },
  };
}

function createBellows(materials, heroAssets = null) {
  const bel = group("fireplace-bellows");
  const proc = group("bellows-procedural");
  const glb = group("bellows-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  bel.add(proc, glb);
  // 锻铁皮革鼓风皮囊（斜倚在炉边工具架旁）
  const paddleGeo = bevelBox(0.15, 0.22, 0.018, 0.006, materials.darkOak).geometry;
  const frontP = new THREE.Mesh(paddleGeo, materials.darkOak);
  frontP.position.set(0, 0.14, 0.022);
  frontP.rotation.x = 0.08;
  const backP = new THREE.Mesh(paddleGeo, materials.darkOak);
  backP.position.set(0, 0.14, -0.022);
  backP.rotation.x = -0.08;
  proc.add(frontP, backP);
  proc.add(bevelBox(0.135, 0.19, 0.036, 0.006, materials.leather, 0, 0.14, 0));
  // 两个实木手柄 + 黄铜喷嘴
  proc.add(cylinder(0.011, 0.013, 0.11, materials.timberBeam, 0, 0.03, 0.026, 8));
  proc.add(cylinder(0.011, 0.013, 0.11, materials.timberBeam, 0, 0.03, -0.026, 8));
  proc.add(lathe([[0.020, 0], [0.012, 0.055], [0.007, 0.11]], materials.brass, 14).translateY(0.24));
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("hearth_bellows", { proceduralGroup: proc, glbGroup: glb });
  }
  setInteractive(bel, "add-firewood");
  return bel;
}

function createToolStand(materials, heroAssets = null) {
  const stand = group("fireplace-tools");
  const proc = group("tools-procedural");
  const glb = group("tools-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  stand.add(proc, glb);
  const base = lathe([[0.11, 0], [0.105, 0.016], [0.032, 0.035], [0.012, 0.06]], materials.wroughtIron, 18);
  proc.add(base);
  proc.add(cylinder(0.009, 0.011, 0.62, materials.wroughtIron, 0, 0.34, 0, 10));
  proc.add(torus(0.055, 0.007, materials.wroughtIron, 0, 0.62, 0, 6, 18).rotateX(Math.PI / 2));
  // 火钳 + 火铲
  for (const [ang, kind] of [[0.4, "poker"], [-0.5, "shovel"]]) {
    const x = Math.cos(ang) * 0.052, z = Math.sin(ang) * 0.052;
    proc.add(cylinder(0.005, 0.005, 0.54, materials.wroughtIron, x, 0.33, z, 8));
    proc.add(lathe([[0.012, 0], [0.016, 0.035], [0.008, 0.065]], materials.brass, 12).translateX(x).translateY(0.58).translateZ(z));
    if (kind === "shovel") {
      proc.add(bevelBox(0.075, 0.095, 0.012, 0.003, materials.wroughtIron, x, 0.08, z));
    }
  }
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("hearth_tools", { proceduralGroup: proc, glbGroup: glb });
  }
  setInteractive(stand, "add-firewood");
  return stand;
}

function createFirewoodBasket(materials, heroAssets = null) {
  const basket = group("firewood-basket");
  const proc = group("firewood-basket-procedural");
  const glb = group("firewood-basket-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  basket.add(proc, glb);
  const shell = lathe(
    [[0.16, 0], [0.22, 0.04], [0.25, 0.28], [0.24, 0.31]],
    materials.darkOak, 22, { openEnded: true },
  );
  proc.add(shell);
  proc.add(torus(0.245, 0.014, materials.timberBeam, 0, 0.31, 0, 6, 24).rotateX(Math.PI / 2));
  // 装满劈柴
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.11;
    const log = cylinder(0.042, 0.048, 0.38, i % 2 ? materials.pineBark : materials.timberBeam, Math.cos(a) * r, 0.22, Math.sin(a) * r, 7);
    log.rotation.set((i % 3 - 1) * 0.14, a, ((i + 1) % 3 - 1) * 0.12);
    proc.add(log);
  }
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("firewood_basket", { proceduralGroup: proc, glbGroup: glb });
  }
  setInteractive(basket, "add-firewood");
  return basket;
}

export function createFireplace(materials, textures, heroAssets = null) {
  const R55_HEARTH = !(typeof window !== "undefined" && /[?&]r55=0(?:&|$)/.test(window.location.search || ""));
  const fp = group("stone-fireplace");
  fp.position.set(R55_HEARTH ? -0.58 : -0.35, 0, R55_HEARTH ? -2.90 : -2.18);

  // Round 55: 扩建粗凿花岗岩拱门大壁炉（炉台高 0.14m，橡木壁炉台顶面精确 1.615m；当 cabin_interior_arch.glb 就绪时隐藏旧薄壁炉壳体与旧卡通画框）
  const hearthH = R55_HEARTH ? 0.14 : 0.10;
  const MANTLE_TOP_Y = R55_HEARTH ? 1.615 : 1.50;
  const DZ_ARCH = R55_HEARTH ? 0.14 : 0.0;
  const stoneBodyProc = group("hearth-stone-body-proc");
  stoneBodyProc.userData.noBatch = true;
  stoneBodyProc.userData.noLightmap = true;
  const stoneBodyGlb = group("hearth-stone-body-glb");
  stoneBodyGlb.userData.noBatch = true;
  stoneBodyGlb.userData.noLightmap = true;
  stoneBodyGlb.visible = false;
  fp.add(stoneBodyProc, stoneBodyGlb);

  // 1. 粗凿石砌烟囱胸墙内核（程序化回退容器，通顶至 y = 3.36）
  stoneBodyProc.add(bevelBox(1.86, hearthH, 0.72, 0.012, materials.stone, 0, hearthH / 2, 0.36));
  stoneBodyProc.add(box(1.56, 1.40, 0.42, materials.stone, 0, 0.70, 0.21));
  stoneBodyProc.add(box(1.30, 1.92, 0.36, materials.stone, 0, 2.36, 0.18));

  // 2. InstancedMesh 粗凿错缝倒角石块（程序化回退）
  const stoneGeo = bevelBox(1, 1, 1, 0.12, materials.stone).geometry;
  const stoneBlocks = new THREE.InstancedMesh(stoneGeo, materials.stone, 140);
  stoneBlocks.castShadow = true;
  stoneBlocks.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  let si = 0;
  let srng = 5151;
  const rnd = () => ((srng = (srng * 16807) % 2147483647) / 2147483647);

  for (let row = 0; row < 16 && si < 140; row++) {
    const y = 0.18 + row * 0.195;
    if (y > 3.22) break;
    const isUpper = y > 1.52;
    const halfW = isUpper ? 0.65 : 0.78;
    const frontZ = isUpper ? 0.36 : 0.42;
    let x = -halfW + (row % 2) * 0.09;
    while (x < halfW - 0.08 && si < 140) {
      const bw = 0.22 + rnd() * 0.14;
      const cx = x + bw / 2;
      if (y < 1.06 && Math.abs(cx) < 0.48) {
        x += bw + 0.015;
        continue;
      }
      const bh = 0.165 + rnd() * 0.024;
      const bd = 0.06 + rnd() * 0.035;
      p.set(cx, y, frontZ + bd * 0.3);
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.03));
      s.set(bw, bh, bd);
      m4.compose(p, q, s);
      stoneBlocks.setMatrixAt(si, m4);
      const shade = 0.80 + rnd() * 0.32;
      col.setRGB(shade, shade * 0.97, shade * 0.93);
      stoneBlocks.setColorAt(si, col);
      si++;
      x += bw + 0.014;
    }
  }
  stoneBlocks.count = si;
  stoneBlocks.instanceMatrix.needsUpdate = true;
  stoneBlocks.instanceColor.needsUpdate = true;
  stoneBlocks.computeBoundingBox();
  stoneBodyProc.add(stoneBlocks);

  // 3. 厚重倒角实木壁炉台（程序化回退，顶面精确 y = 1.500）
  stoneBodyProc.add(bevelBox(1.86, 0.11, 0.58, 0.012, materials.timberBeam, 0, MANTLE_TOP_Y - 0.055, 0.37));
  for (const cx of [-0.66, 0.66]) {
    stoneBodyProc.add(bevelBox(0.11, 0.22, 0.28, 0.01, materials.darkOak, cx, MANTLE_TOP_Y - 0.21, 0.43));
  }

  // 4. 复古烟熏耐火红砖炉膛内壁（真交错红砖砌筑+拱顶焦黑烟熏渐变，深凹进石拱内腔）
  const fbC = document.createElement("canvas");
  fbC.width = 256; fbC.height = 256;
  const fbc = fbC.getContext("2d");
  fbc.fillStyle = "#18100d";
  fbc.fillRect(0, 0, 256, 256);
  const brickRows = 12, brickCols = 4;
  const bh = 256 / brickRows, bw = 256 / brickCols;
  for (let r = 0; r < brickRows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= brickCols; c++) {
      const hsh = Math.sin(r * 19.3 + c * 7.1) * 0.5 + 0.5;
      const red = Math.round(78 + hsh * 32);
      const grn = Math.round(30 + hsh * 14);
      const blu = Math.round(20 + hsh * 10);
      fbc.fillStyle = `rgb(${red},${grn},${blu})`;
      fbc.fillRect(c * bw + off + 2.5, r * bh + 2.2, bw - 5, bh - 4.4);
    }
  }
  // 拱顶与四周自然焦黑炭熏渐变，把跳跃的火焰衬托得无比深邃立体
  const sootGrad = fbc.createLinearGradient(0, 0, 0, 256);
  sootGrad.addColorStop(0.0, "rgba(8, 5, 4, 0.90)");
  sootGrad.addColorStop(0.45, "rgba(12, 7, 5, 0.56)");
  sootGrad.addColorStop(0.82, "rgba(16, 10, 7, 0.20)");
  sootGrad.addColorStop(1.0, "rgba(10, 6, 4, 0.52)");
  fbc.fillStyle = sootGrad;
  fbc.fillRect(0, 0, 256, 256);
  const sideGrad = fbc.createRadialGradient(128, 172, 34, 128, 150, 150);
  sideGrad.addColorStop(0.0, "rgba(0, 0, 0, 0.0)");
  sideGrad.addColorStop(1.0, "rgba(6, 4, 3, 0.72)");
  fbc.fillStyle = sideGrad;
  fbc.fillRect(0, 0, 256, 256);
  const firebrickTex = new THREE.CanvasTexture(fbC);
  firebrickTex.colorSpace = THREE.SRGBColorSpace;
  const firebrickMat = new THREE.MeshStandardMaterial({
    map: firebrickTex,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const openingGeo = createOpeningArch(0.85, 0.89);
  const oPos = openingGeo.attributes.position;
  const oUv = openingGeo.attributes.uv;
  if (oPos && oUv) {
    for (let i = 0; i < oPos.count; i++) {
      oUv.setXY(i, (oPos.getX(i) + 0.425) / 0.85, oPos.getY(i) / 0.89);
    }
    oUv.needsUpdate = true;
  }
  const opening = new THREE.Mesh(openingGeo, firebrickMat);
  opening.position.set(0, hearthH + 0.005, 0.32);
  opening.userData.noBatch = true;
  fp.add(opening);

  // 炉口拱形复古红砖边饰 + 9 块立体拱券锁心石（仅程序化回退模式下显示；GLB 模式由真 11 块楔形石拱无缝接管）
  const brickTrimMat = materials.stone.clone();
  brickTrimMat.color.setHex(0x7c3428);
  brickTrimMat.roughness = 0.92;
  stoneBodyProc.add(bevelBox(1.88, 0.032, 0.74, 0.008, brickTrimMat, 0, hearthH + 0.004, 0.36, { cast: false }));
  for (let v = 0; v < 9; v++) {
    const a = (v / 8) * Math.PI;
    const isKey = v === 4;
    const vr = 0.455;
    const vx = Math.cos(a) * vr;
    const vy = hearthH + 0.50 + Math.sin(a) * vr;
    const vStone = bevelBox(isKey ? 0.13 : 0.11, isKey ? 0.16 : 0.125, isKey ? 0.095 : 0.075, 0.010, materials.stone, vx, vy, 0.435);
    vStone.rotation.z = a - Math.PI / 2;
    stoneBodyProc.add(vStone);
  }

  if (!R55_HEARTH && heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("hearth_stone_body", {
      proceduralGroup: stoneBodyProc,
      glbGroup: stoneBodyGlb,
      attachRoot: true,
      onLoaded: (root) => {
        root.traverse((obj) => {
          if (!obj.isMesh || !obj.material) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            const mn = (m.name || "").toLowerCase();
            if (mn.includes("granite") || mn.includes("arch") || mn.includes("mortar")) {
              if (m.color) m.color.multiplyScalar(0.84);
              m.roughness = Math.max(0.86, m.roughness ?? 0.9);
              m.envMapIntensity = 0.22;
              m.needsUpdate = true;
            } else if (mn.includes("oak")) {
              m.roughness = Math.max(0.68, m.roughness ?? 0.76);
              m.envMapIntensity = 0.28;
              m.needsUpdate = true;
            }
          }
        });
      },
      onModeChange: (mode) => {
        // GLB 模式下红砖炉膛背板退至 z=0.315 形成真深凹石拱炉膛；procedural 模式下回归 z=0.425 贴齐内核表面
        opening.position.z = mode === "glb" ? 0.315 : 0.425;
      },
    });
  }
  for (const ax of [-0.30, 0.30]) {
    fp.add(cylinder(0.016, 0.022, 0.24, materials.wroughtIron, ax, hearthH + 0.12, 0.53, 10));
    fp.add(sphere(0.028, materials.brass, ax, hearthH + 0.255, 0.53, { cast: false, ws: 12, hs: 8 }));
    fp.add(bevelBox(0.055, 0.028, 0.14, 0.004, materials.wroughtIron, ax, hearthH + 0.018, 0.50, { cast: false }));
  }

  // 锻铁格栅
  for (const gx of [-0.26, -0.09, 0.09, 0.26]) {
    fp.add(cylinder(0.008, 0.008, 0.18, materials.wroughtIron, gx, hearthH + 0.11, 0.49, 8, { cast: false }));
  }
  fp.add(box(0.64, 0.02, 0.02, materials.wroughtIron, 0, hearthH + 0.05, 0.49, { cast: false }));
  fp.add(box(0.64, 0.02, 0.02, materials.wroughtIron, 0, hearthH + 0.18, 0.49, { cast: false }));

  // 4b. Round 43: 拱形炉口正上方柴火烟熏焦黑渐变贴花（赋予壁炉岁月烟火真实感，边缘彻底羽化零硬边）
  {
    const sootC = document.createElement("canvas");
    sootC.width = 256; sootC.height = 192;
    const sCtx = sootC.getContext("2d");
    const sg = sCtx.createRadialGradient(128, 178, 10, 128, 138, 124);
    sg.addColorStop(0.0, "rgba(12, 8, 6, 0.72)");
    sg.addColorStop(0.38, "rgba(18, 12, 9, 0.44)");
    sg.addColorStop(0.72, "rgba(24, 16, 12, 0.14)");
    sg.addColorStop(1.0, "rgba(24, 16, 12, 0.0)");
    sCtx.fillStyle = sg;
    sCtx.fillRect(0, 0, 256, 192);
    const sootTex = new THREE.CanvasTexture(sootC);
    const sootMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 0.58),
      new THREE.MeshBasicMaterial({
        map: sootTex, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }),
    );
    sootMesh.position.set(0, hearthH + 1.08, 0.488);
    sootMesh.renderOrder = 2;
    sootMesh.userData.noBatch = true;
    sootMesh.userData.noLightmap = true;
    fp.add(sootMesh);
  }

  // 碳化发光余烬原木 + 真实凹凸立体炽红燃炭块与细木灰堆（替代扁平 BoxGeometry 炭床！）
  const hearthHit = group("hearth-fire-hit");
  const emberMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 1.0 } },
    vertexShader: FIRE_VERT,
    fragmentShader: EMBER_LOG_FRAG,
  });
  // 灰白细木灰底丘
  const ashMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.98, metalness: 0.0 });
  const ashMound = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.055, 16), ashMat);
  ashMound.scale.set(1.22, 1.0, 0.55);
  ashMound.position.set(0, hearthH + 0.028, 0.468);
  hearthHit.add(ashMound);
  // 28 块不规则发红余烬燃炭块（InstancedMesh 合批，零 Draw Call 负担）
  const coalChunkGeo = new THREE.DodecahedronGeometry(0.036, 0);
  const coalChunks = new THREE.InstancedMesh(coalChunkGeo, emberMat, 28);
  coalChunks.userData.noBatch = true;
  const cm4 = new THREE.Matrix4(), cq = new THREE.Quaternion(), cp = new THREE.Vector3(), cs = new THREE.Vector3();
  for (let c = 0; c < 28; c++) {
    const cx = (rnd() - 0.5) * 0.52;
    const cz = 0.44 + (rnd() - 0.5) * 0.14;
    const cy = hearthH + 0.045 + Math.max(0, 0.28 - Math.abs(cx)) * 0.12 + rnd() * 0.025;
    cp.set(cx, cy, cz);
    cq.setFromEuler(new THREE.Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28));
    cs.set(0.75 + rnd() * 0.75, 0.45 + rnd() * 0.45, 0.65 + rnd() * 0.65);
    cm4.compose(cp, cq, cs);
    coalChunks.setMatrixAt(c, cm4);
  }
  coalChunks.instanceMatrix.needsUpdate = true;
  hearthHit.add(coalChunks);
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.46, 10), emberMat);
    log.rotation.z = Math.PI / 2 + (i === 3 ? 0.32 : (i - 1) * 0.10);
    log.rotation.y = (i - 1.5) * 0.26;
    log.position.set((i - 1.5) * 0.06, hearthH + 0.095 + i * 0.028, 0.475);
    log.userData.noBatch = true;
    hearthHit.add(log);
  }
  setInteractive(hearthHit, "add-firewood");
  fp.add(hearthHit);

  // 三层交叉立体体积感火焰 Shader（消除扁平单面贴片感）
  const fireMats = [];
  const fireMeshes = [];
  const flameLayouts = [
    { w: 0.56, h: 0.52, x: -0.02, z: 0.475, ry: 0.0 },
    { w: 0.46, h: 0.45, x: 0.03, z: 0.495, ry: 0.34 },
    { w: 0.44, h: 0.42, x: -0.04, z: 0.498, ry: -0.34 },
  ];
  for (let l = 0; l < flameLayouts.length; l++) {
    const fl = flameLayouts[l];
    const fm = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSeed: { value: l * 0.71 + 0.2 }, uIntensity: { value: 1.0 } },
      vertexShader: FIRE_VERT,
      fragmentShader: FIRE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const fireMesh = plane(fl.w, fl.h, fm, fl.x, hearthH + 0.34, fl.z);
    fireMesh.rotation.y = fl.ry;
    fireMesh.renderOrder = 5;
    fireMesh.userData.noBatch = true;
    setInteractive(fireMesh, "add-firewood");
    fp.add(fireMesh);
    fireMats.push(fm);
    fireMeshes.push(fireMesh);
  }

  // 上升火星粒子（42 粒随热气流螺旋摇曳消散）
  const sparkCount = 42;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkSeeds = [];
  for (let i = 0; i < sparkCount; i++) {
    sparkSeeds.push(rnd());
    sparkPos[i * 3] = (rnd() - 0.5) * 0.36;
    sparkPos[i * 3 + 1] = hearthH + 0.14 + rnd() * 0.62;
    sparkPos[i * 3 + 2] = 0.47 + (rnd() - 0.5) * 0.10;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      color: 0xffa846,
      size: 0.026,
      map: textures.glow,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  sparks.userData.noBatch = true;
  fp.add(sparks);

  // 炉口左侧锻铁吊架铸铁小水壶（完整可见，炉火旺时壶嘴冒出清晰柔和白气）
  const hearthKettle = createHearthKettle(materials, heroAssets);
  hearthKettle.group.position.set(-0.26, hearthH + 0.13, 0.49);
  fp.add(hearthKettle.group);

  const fireGlow = createGlowSprite(textures.glow, 0xff9438, 0.62, 0.46);
  fireGlow.position.set(0, hearthH + 0.30, 0.54);
  fp.add(fireGlow);

  // 5. 壁炉台面装饰（全部用 snapToLocalY 精确贴合 MANTLE_TOP_Y = 1.500）
  // 真实蓬松松枝花环（细藤条 + 136 片 Alpha 松针簇 InstancedMesh + 红果簇 + 暖白串灯）
  const garlandCurve = [
    [-0.80, MANTLE_TOP_Y - 0.035, 0.662],
    [-0.40, MANTLE_TOP_Y - 0.095, 0.678],
    [0.0, MANTLE_TOP_Y - 0.042, 0.672],
    [0.40, MANTLE_TOP_Y - 0.095, 0.678],
    [0.80, MANTLE_TOP_Y - 0.035, 0.662],
  ];
  fp.add(tube(garlandCurve, 0.011, materials.pineBark, 32, 6));
  const garlandPath = new THREE.CatmullRomCurve3(garlandCurve.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])));
  const frondGeo = new THREE.PlaneGeometry(0.115, 0.155);
  const frondCount = 136;
  const garlandFronds = new THREE.InstancedMesh(frondGeo, materials.needleMat, frondCount);
  const gm4 = new THREE.Matrix4(), gq = new THREE.Quaternion(), gp = new THREE.Vector3(), gs = new THREE.Vector3();
  for (let i = 0; i < frondCount; i++) {
    const u = i / (frondCount - 1);
    const pt = garlandPath.getPoint(u);
    const ringA = i * 2.15;
    gp.set(
      pt.x + Math.cos(ringA) * 0.020,
      pt.y + Math.sin(ringA) * 0.026,
      pt.z + 0.018 + Math.abs(Math.cos(ringA * 0.7)) * 0.020,
    );
    gq.setFromEuler(new THREE.Euler(
      0.28 + Math.sin(i * 1.9) * 0.45,
      (u - 0.5) * 0.4 + Math.cos(i * 1.3) * 0.55,
      Math.sin(i * 2.7) * 0.95,
    ));
    gs.setScalar(0.75 + (i % 5) * 0.09);
    gm4.compose(gp, gq, gs);
    garlandFronds.setMatrixAt(i, gm4);
  }
  garlandFronds.instanceMatrix.needsUpdate = true;
  garlandFronds.computeBoundingBox();
  fp.add(garlandFronds);

  const mantleBulbs = [];
  const mantleGlows = [];
  for (let i = 0; i < 16; i++) {
    const u = (i + 0.5) / 16;
    const pt = garlandPath.getPoint(u);
    // 3 颗一组冬青红果簇
    if (i % 2 === 0) {
      for (const [ox, oy] of [[0, 0], [0.014, -0.008], [-0.012, -0.010]]) {
        fp.add(sphere(0.011, i % 4 === 0 ? materials.ornamentGold : materials.ornamentRed, pt.x + ox, pt.y - 0.008 + oy, pt.z + 0.044, { cast: false, ws: 8, hs: 6 }));
      }
    }
    // 暖白微型串灯珠
    const bMat = materials.fairyBulb.clone();
    const bulb = sphere(0.0075, bMat, pt.x, pt.y + 0.012, pt.z + 0.046, { cast: false, receive: false, ws: 8, hs: 6 });
    bulb.userData.noBatch = true;
    fp.add(bulb);
    mantleBulbs.push({ mat: bMat, phase: i * 0.9 });
    if (i % 3 === 1) {
      const mg = createGlowSprite(textures.glow, 0xffd084, 0.09, 0.30);
      mg.position.set(pt.x, pt.y + 0.012, pt.z + 0.052);
      fp.add(mg);
      mantleGlows.push({ sprite: mg, phase: i * 0.9 });
    }
  }

  // 4 只大小递增的针织圣诞袜（呼应剧情：一双比一双大，最小巴掌长是女儿的，最大一双还没织完插着竹织针）
  const stockings = [];
  const bambooNeedleMat = new THREE.MeshStandardMaterial({ color: 0xc9a368, roughness: 0.62, metalness: 0.05 });
  const sockSpecs = [
    { x: -0.58, mat: materials.crimsonFabric, side: 1, ry: 0.06, scale: 0.50, unfinished: false },
    { x: -0.22, mat: materials.forestFabric, side: 1, ry: 0.02, scale: 0.74, unfinished: false },
    { x:  0.18, mat: materials.crimsonFabric, side: -1, ry: -0.02, scale: 0.98, unfinished: false },
    { x:  0.58, mat: materials.forestFabric, side: -1, ry: -0.06, scale: 1.22, unfinished: true },
  ];
  for (let i = 0; i < sockSpecs.length; i++) {
    const sp = sockSpecs[i];
    const sock = createKnitStocking(sp.mat, materials.creamWool, sp.side);
    sock.userData.dynamic = true;
    sock.position.set(sp.x, MANTLE_TOP_Y - 0.165, 0.715);
    sock.rotation.y = sp.ry;
    sock.scale.setScalar(sp.scale);
    if (sp.unfinished) {
      // 最大一双未织完细节（程序化回退模式下显示；GLB 模式由专属 Stocking_Unfinished 高精节点接管，零穿帮）
      const knitExtras = group("stocking-unfinished-needles");
      knitExtras.userData.noBatch = true;
      const n1 = cylinder(0.0028, 0.0018, 0.22, bambooNeedleMat, 0.015, -0.22, 0.036, 8, { cast: false });
      n1.rotation.set(0.18, 0.12, 1.15);
      const n2 = cylinder(0.0028, 0.0018, 0.22, bambooNeedleMat, -0.015, -0.23, 0.040, 8, { cast: false });
      n2.rotation.set(-0.15, -0.10, -1.12);
      const yarnTail = tube(
        [[0.02, -0.22, 0.032], [0.05, -0.27, 0.044], [0.02, -0.32, 0.034], [0.045, -0.37, 0.038]],
        0.0042, sp.mat, 14, 6,
      );
      const yarnBallMini = sphere(0.022, sp.mat, 0.045, -0.38, 0.038, { ws: 10, hs: 8, cast: false });
      knitExtras.add(n1, n2, yarnTail, yarnBallMini);
      sock.add(knitExtras);
      sock.userData._unfinishedProcExtras = knitExtras;
      sock.userData._isUnfinished = true;
    }
    setInteractive(sock, "stocking-surprise");
    fp.add(sock);
    stockings.push({ mesh: sock, baseZ: 0, phase: i * 1.15 });
  }
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("knit_stocking", {
      attachRoot: false,
      onLoaded: (root) => {
        const rightPart = root.getObjectByName("Stocking_Right");
        const leftPart = root.getObjectByName("Stocking_Left");
        const unfinPart = root.getObjectByName("Stocking_Unfinished");
        for (const st of stockings) {
          const glbGrp = st.mesh.userData._sockGlb;
          if (!glbGrp) continue;
          const srcPart = (st.mesh.userData._isUnfinished && unfinPart)
            ? unfinPart
            : (st.mesh.userData._sockSide >= 0 ? rightPart : leftPart);
          if (srcPart) {
            while (glbGrp.children.length > 0) glbGrp.remove(glbGrp.children[0]);
            const clone = srcPart.clone(true);
            clone.position.set(0, 0, 0);
            glbGrp.add(clone);
          }
        }
      },
      onModeChange: (mode) => {
        const useGlb = mode === "glb";
        for (const st of stockings) {
          if (st.mesh.userData._sockProc) st.mesh.userData._sockProc.visible = !useGlb;
          if (st.mesh.userData._sockGlb) st.mesh.userData._sockGlb.visible = useGlb;
          if (st.mesh.userData._unfinishedProcExtras) st.mesh.userData._unfinishedProcExtras.visible = !useGlb;
        }
      },
    });
  }
  const stockingConfetti = createStockingConfetti(textures);
  fp.add(stockingConfetti.group);

  // 厚重复古雕花金框冬日雪谷油画（多层雕花金框 + 四角压花装饰 + 暖灯雪谷风景）
  const frame = group("mantle-painting");
  frame.userData.noBatch = true;
  frame.add(bevelBox(1.04, 0.76, 0.056, 0.012, materials.gold, 0, 0, 0));
  frame.add(bevelBox(0.96, 0.68, 0.060, 0.008, materials.darkOak, 0, 0, 0.004));
  frame.add(bevelBox(0.90, 0.62, 0.062, 0.006, materials.gold, 0, 0, 0.008));
  // 雕花四角复古金徽
  for (const [cx, cy] of [[-0.48, 0.34], [0.48, 0.34], [-0.48, -0.34], [0.48, -0.34]]) {
    frame.add(sphere(0.032, materials.gold, cx, cy, 0.034, { cast: false, ws: 10, hs: 8 }));
  }
  frame.add(plane(0.84, 0.56, materials.painting, 0, 0, 0.042));
  // Round 43: 画框顶部精致复古黄铜油画射灯（柔暖下照，烘托博物馆油画油彩质感）
  frame.add(bevelBox(0.09, 0.042, 0.026, 0.005, materials.brass, 0, 0.39, 0.025, { cast: false }));
  frame.add(tube([[0, 0.39, 0.032], [0, 0.425, 0.105], [0, 0.415, 0.158]], 0.0065, materials.brass, 10, 6, { cast: false }));
  const picLampHead = cylinder(0.018, 0.022, 0.28, materials.brass, 0, 0.412, 0.165, 14, { cast: false });
  picLampHead.rotation.z = Math.PI / 2;
  frame.add(picLampHead);
  const picGlow = createGlowSprite(textures.glow, 0xffd28c, 0.32, 0.26);
  picGlow.position.set(0, 0.382, 0.155);
  frame.add(picGlow);
  frame.position.set(0, 2.15, 0.458);
  fp.add(frame);

  const clock = createVintageClock(materials, heroAssets);
  // Batch 56-1 防穿模精校：R55 上部粗石烟囱前缘在 fp.z=0.55，台面延至 0.76；钟/球/烛台统一移至中前段零穿石体
  clock.group.position.set(R55_HEARTH ? -0.34 : -0.36, MANTLE_TOP_Y, R55_HEARTH ? 0.650 : 0.545);
  fp.add(clock.group);
  snapToLocalY(clock.group, MANTLE_TOP_Y, fp);

  const globe = createSnowGlobe(materials, heroAssets);
  globe.group.position.set(R55_HEARTH ? 0.34 : 0.36, MANTLE_TOP_Y, R55_HEARTH ? 0.658 : 0.555);
  fp.add(globe.group);

  const candles = createBrassCandlesticks(materials, textures, heroAssets);
  candles.group.position.set(0, MANTLE_TOP_Y, R55_HEARTH ? 0.655 : 0.545);
  fp.add(candles.group);

  // 炉前圆形编织窝与酣睡橘猫（Batch 56-1：前移至石台前缘 -2.02 外留 +6.8cm 净空，彻底消除嵌进石台 29.2cm 穿模）
  const catPosX = R55_HEARTH ? 0.36 : 0.38;
  const catPosZ = R55_HEARTH ? 1.46 : 1.00;
  const sleepingCat = createSleepingCat(materials, textures, heroAssets);
  sleepingCat.group.position.set(catPosX, 0, catPosZ);
  sleepingCat.group.rotation.y = -0.32;
  fp.add(sleepingCat.group);
  snapToLocalY(sleepingCat.group, 0, fp);
  fp.add(contactShadowDecal(0.62, 0.62, materials.contactShadow, catPosX, catPosZ, 0.0018, 0.68));

  // ── 新增室内互动 1：炉边烤栗子铸铁烤盘（Batch 56-1：贴齐炉口左前石台面，后缘避开粗石墩 0 穿模）──
  const chestnutGrp = group("hearth-chestnut-skillet");
  chestnutGrp.userData.noBatch = true;
  chestnutGrp.position.set(R55_HEARTH ? -0.34 : -0.56, hearthH, R55_HEARTH ? 0.82 : 0.66);
  if (R55_HEARTH) chestnutGrp.rotation.y = -0.18;
  const chestnutProc = group("chestnut-skillet-proc");
  const chestnutGlb = group("chestnut-skillet-glb");
  chestnutGlb.userData.noBatch = true;
  chestnutGlb.userData.noLightmap = true;
  chestnutGlb.visible = false;
  chestnutGrp.add(chestnutProc, chestnutGlb);

  const pan = cylinder(0.115, 0.098, 0.026, materials.castIron, 0, 0.013, 0, 18);
  const panHandle = box(0.022, 0.012, 0.14, materials.wroughtIron, -0.02, 0.022, 0.14);
  chestnutProc.add(pan, panHandle);
  const chestnutMat = new THREE.MeshStandardMaterial({
    color: 0x5c2b14,
    emissive: 0xff6218,
    emissiveIntensity: 0.0,
    roughness: 0.34,
  });
  const chestnuts = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.052;
    const nut = sphere(0.022, chestnutMat, Math.cos(a) * r, 0.028, Math.sin(a) * r, { ws: 10, hs: 8 });
    nut.scale.set(1.12, 0.85, 0.96);
    chestnutProc.add(nut);
    chestnuts.push({ mesh: nut, baseY: 0.028, phase: i * 1.1 });
  }
  let glbNutsMesh = null;
  let glbNutsBaseY = 0;
  let glbNutsMat = null;
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("hearth_chestnut_skillet", {
      proceduralGroup: chestnutProc,
      glbGroup: chestnutGlb,
      attachRoot: true,
      onLoaded: (root) => {
        const nm = root.getObjectByName("Skillet_Chestnuts");
        if (nm) {
          glbNutsMesh = nm;
          glbNutsBaseY = nm.position.y;
          nm.traverse((o) => {
            if (o.isMesh && o.material && !glbNutsMat) {
              o.material = o.material.clone();
              o.material.emissive = new THREE.Color(0xff5a14);
              o.material.emissiveIntensity = 0.0;
              glbNutsMat = o.material;
            }
          });
        }
      },
    });
  }
  setInteractive(chestnutGrp, "roast-chestnuts");
  fp.add(chestnutGrp);

  // ── 新增室内互动 2：橘猫身旁手绕粗毛线球（Batch 56-1 修复：改为局部空间居中，根治世界坐标 Box3 导致毛线球飞出 128m Bug）──
  const yarnBaseX = R55_HEARTH ? 0.90 : 0.72;
  const yarnBaseZ = R55_HEARTH ? 1.50 : 1.12;
  const yarnBall = group("cat-yarn-ball");
  yarnBall.position.set(yarnBaseX, 0.052, yarnBaseZ);
  yarnBall.userData.dynamic = true;
  yarnBall.userData.noBatch = true;
  const yarnProc = group("yarn-ball-proc");
  const yarnGlb = group("yarn-ball-glb");
  yarnGlb.userData.noBatch = true;
  yarnGlb.userData.noLightmap = true;
  yarnGlb.visible = false;
  const yarnMat = new THREE.MeshPhysicalMaterial({ color: 0xb82430, roughness: 0.92, sheen: 0.8, sheenColor: new THREE.Color(0xf2a090) });
  yarnProc.add(sphere(0.052, yarnMat, 0, 0, 0, { ws: 14, hs: 12 }));
  yarnBall.add(yarnProc, yarnGlb);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("cat_yarn_ball", {
      proceduralGroup: yarnProc,
      glbGroup: yarnGlb,
      attachRoot: true,
      onLoaded: (root) => {
        // 严格在 yarnGlb 局部坐标系下计算几何中心并居中至 (0,0,0)，避免世界偏移把球推到百米外！
        yarnGlb.updateMatrixWorld(true);
        const invParent = yarnGlb.matrixWorld.clone().invert();
        const localBox = new THREE.Box3();
        root.traverse((m) => {
          if (!m.isMesh || !m.geometry) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          const b = m.geometry.boundingBox.clone();
          b.applyMatrix4(invParent.clone().multiply(m.matrixWorld));
          localBox.union(b);
        });
        if (!localBox.isEmpty()) {
          const c = localBox.getCenter(new THREE.Vector3());
          root.position.sub(c);
        }
      },
    });
  }
  setInteractive(yarnBall, "play-yarn");
  fp.add(yarnBall);

  const fishDish = group("cat-fish-dish");
  fishDish.userData.noBatch = true;
  fishDish.position.set(R55_HEARTH ? -0.32 : 0.02, 0, R55_HEARTH ? 1.48 : 1.16);
  const fishProc = group("cat-fish-dish-proc");
  const fishGlb = group("cat-fish-dish-glb");
  fishGlb.userData.noBatch = true;
  fishGlb.userData.noLightmap = true;
  fishGlb.visible = false;
  fishDish.add(fishProc, fishGlb);
  fishProc.add(cylinder(0.082, 0.068, 0.018, materials.creamWool, 0, 0.009, 0, 16));
  const fishMat = new THREE.MeshStandardMaterial({ color: 0xc29058, roughness: 0.62 });
  for (const fx of [-0.026, 0.0, 0.026]) {
    const f = sphere(0.016, fishMat, fx, 0.022, 0, { ws: 8, hs: 6 });
    f.scale.set(0.55, 0.35, 1.85);
    fishProc.add(f);
  }
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("cat_fish_dish", {
      proceduralGroup: fishProc,
      glbGroup: fishGlb,
      attachRoot: true,
    });
  }
  setInteractive(fishDish, "feed-cat");
  fp.add(fishDish);

  // ── 新增室内互动 3：壁炉右侧墙面拍立得相片钉板（接收拍立得相机模式钉墙合影）──
  const wallPolaroidGroup = group("wall-polaroid-board");
  wallPolaroidGroup.userData.noBatch = true;
  wallPolaroidGroup.position.set(1.18, 1.56, 0.22);
  fp.add(wallPolaroidGroup);
  const pinnedWallPhotos = [];

  // 6. 炉旁地面：右侧锻铁工具架 + 鼓风皮囊 + 左侧编织劈柴筐（Batch 56-1 全量对齐 R55 粗石底座外侧，0 穿模）
  const toolsX = R55_HEARTH ? 1.26 : 1.06;
  const toolsZ = R55_HEARTH ? 0.58 : 0.48;
  const tools = createToolStand(materials, heroAssets);
  tools.position.set(toolsX, 0, toolsZ);
  fp.add(tools);
  snapToLocalY(tools, 0, fp);

  const bellows = createBellows(materials, heroAssets);
  bellows.position.set(R55_HEARTH ? 0.80 : 0.76, hearthH, R55_HEARTH ? 0.88 : 0.54);
  bellows.rotation.set(R55_HEARTH ? -0.06 : -0.22, R55_HEARTH ? -0.38 : -0.35, 0.10);
  fp.add(bellows);
  snapToLocalY(bellows, hearthH, fp);

  const basketX = R55_HEARTH ? -1.36 : -0.98;
  const basketZ = R55_HEARTH ? 0.96 : 0.96;
  const basket = createFirewoodBasket(materials, heroAssets);
  // 防穿模校准：移至壁炉石台左外侧洁净区（距左后圣诞树 > 10cm、距石台左缘 > 6cm，零穿模）
  basket.scale.setScalar(0.92);
  basket.position.set(basketX, 0, basketZ);
  fp.add(basket);
  snapToLocalY(basket, 0, fp);

  // 壁炉底座、劈柴篮与工具架接地接触暗影（Contact AO，0 悬浮感）
  fp.add(contactShadowDecal(2.12, 0.96, materials.contactShadow, 0, 0.42, 0.0018, 0.78));
  fp.add(contactShadowDecal(0.56, 0.56, materials.contactShadow, basketX, basketZ, 0.0018, 0.76));
  fp.add(contactShadowDecal(0.38, 0.38, materials.contactShadow, toolsX, toolsZ, 0.0018, 0.68));

  // 交互动画状态
  const flurry = { active: false, time: 0 };
  let fireLevel = 2; // 1 微火 / 2 常燃 / 3 旺火
  let fireIntensity = 1.0;
  let flareBoost = 0;
  let chimeBoost = 0;
  let stockingBurstTime = 99;
  let catPurrTimer = 0;
  let catWatchTimer = 0;
  let yarnRollT = 1.0;
  let chestnutRoastTimer = 0;
  let kettlePourTimer = 0;
  let syncedClockT = null; // 与室外四时段同步的 0..1 昼夜时钟
  const fMat = new THREE.Matrix4();
  const fPos = new THREE.Vector3();
  const fQuat = new THREE.Quaternion();
  const fScl = new THREE.Vector3();
  const fEuler = new THREE.Euler();
  const initGlobeY = globe.group.rotation.y;

  function updateGlobe(elapsed) {
    const dur = 4.2;
    const tNorm = flurry.active ? Math.min(1, flurry.time / dur) : 1.0;
    // 摇晃瞬间剧烈翻涌，随后缓慢飘落沉淀回迷你木屋顶
    const swirl = flurry.active ? Math.min(1, flurry.time / 0.18) * Math.pow(Math.max(0, 1 - tNorm), 1.45) : 0;
    const settle = flurry.active ? Math.max(0, 1 - Math.max(0, tNorm - 0.14) / 0.86) : 0;
    for (let i = 0; i < globe.baseFlakes.length; i++) {
      const b = globe.baseFlakes[i];
      const a = b.angle + elapsed * b.speed * (0.12 + swirl * 4.2);
      const lift = Math.max(0, Math.min(1, settle + b.fallDelay * 0.4 - 0.12 * (1 - settle)));
      const yBase = b.restY + (b.peakY - b.restY) * lift;
      const flutterY = swirl * Math.sin(i * 2.1 + flurry.time * 7.2) * 0.022 + Math.sin(elapsed * 1.6 + i) * 0.003 * (0.25 + lift);
      const rad = b.r * (0.72 + 0.34 * lift);
      fPos.set(Math.cos(a) * rad, Math.max(0.072, Math.min(0.195, yBase + flutterY)), Math.sin(a) * rad);
      fQuat.identity();
      fScl.setScalar(0.75 + swirl * 0.65);
      fMat.compose(fPos, fQuat, fScl);
      globe.flakes.setMatrixAt(i, fMat);
    }
    globe.flakes.instanceMatrix.needsUpdate = true;
    // 摇晃水晶球时微缩雪屋窗户亮起暖光
    globe.miniWinMat.emissiveIntensity = 0.45 + swirl * 2.6;
    globe.setGlbWinGlow(0.65 + swirl * 2.6);
  }
  updateGlobe(0);
  globe.flakes.computeBoundingBox();

  return {
    group: fp,
    setUseArchHearth(useArch) {
      const hideOld = !!(useArch && R55_HEARTH);
      stoneBodyProc.visible = !hideOld;
      stoneBodyGlb.visible = !hideOld && stoneBodyGlb.children.length > 0;
      opening.visible = !hideOld;
      frame.visible = !hideOld;
    },
    fireAnchor: fp.position.clone().add(new THREE.Vector3(0, 0.50, 0.58 + DZ_ARCH)),
    setFireLevel(level) {
      fireLevel = Math.max(1, Math.min(3, Math.round(level)));
    },
    setTimeOfDay(clockT) {
      if (typeof clockT === "number" && Number.isFinite(clockT)) {
        syncedClockT = ((clockT % 1) + 1) % 1;
      }
    },
    triggerAddLog() {
      flareBoost = 1.35;
    },
    chimeClock() {
      chimeBoost = 4.2;
    },
    shakeSnowGlobe() {
      flurry.active = true;
      flurry.time = 0;
    },
    getSnowGlobeState() {
      return { active: flurry.active, time: +flurry.time.toFixed(2) };
    },
    jumpCandles() {
      for (const f of candles.flames) f.jump = 1.1;
      candles.jumpGlb();
    },
    triggerStockings() {
      stockingBurstTime = 0;
      stockingConfetti.group.visible = true;
    },
    petCat() {
      catPurrTimer = 2.8;
    },
    playYarn() {
      yarnRollT = 0.0;
      catWatchTimer = 3.2;
      catPurrTimer = Math.max(catPurrTimer, 2.2);
    },
    feedCat() {
      catPurrTimer = 3.6;
      catWatchTimer = 2.4;
    },
    roastChestnuts() {
      chestnutRoastTimer = 4.5;
      flareBoost = Math.max(flareBoost, 0.75);
    },
    pourKettle() {
      kettlePourTimer = 2.6;
    },
    pinPolaroidPhoto(dataUrl) {
      if (!dataUrl) return pinnedWallPhotos.length;
      const img = new Image();
      img.onload = () => {
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        const idx = pinnedWallPhotos.length;
        const card = new THREE.Mesh(
          new THREE.PlaneGeometry(0.22, 0.26),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }),
        );
        const col = idx % 2;
        const row = Math.floor(idx / 2) % 3;
        card.position.set(col * 0.25, -row * 0.29, 0.012 + idx * 0.001);
        card.rotation.z = (idx % 2 === 0 ? -1 : 1) * (0.06 + (idx % 3) * 0.03);
        const pin = sphere(0.009, materials.brass, 0, 0.115, 0.008, { cast: false });
        card.add(pin);
        wallPolaroidGroup.add(card);
        pinnedWallPhotos.push(card);
      };
      img.src = dataUrl;
      return pinnedWallPhotos.length + 1;
    },
    getExtraState() {
      return {
        stockingActive: stockingBurstTime < 2.2,
        catPurring: catPurrTimer > 0,
        catWatchingYarn: catWatchTimer > 0,
        chestnutsRoasting: chestnutRoastTimer > 0,
        kettlePouring: kettlePourTimer > 0,
        wallPolaroidCount: pinnedWallPhotos.length,
      };
    },
    update(dt, elapsed) {
      if (flareBoost > 0) flareBoost = Math.max(0, flareBoost - dt * 1.1);
      const targetInt = (fireLevel === 3 ? 1.48 : fireLevel === 1 ? 0.48 : 1.0) + flareBoost * 0.55;
      fireIntensity += (targetInt - fireIntensity) * Math.min(1, dt * 3.2);

      emberMat.uniforms.uTime.value = elapsed;
      emberMat.uniforms.uIntensity.value = fireIntensity;
      for (let l = 0; l < fireMats.length; l++) {
        fireMats[l].uniforms.uTime.value = elapsed;
        fireMats[l].uniforms.uIntensity.value = fireIntensity;
        const scY = 0.68 + fireIntensity * 0.34;
        const scX = 0.82 + fireIntensity * 0.18;
        fireMeshes[l].scale.set(scX, scY, 1);
        fireMeshes[l].position.y = hearthH + 0.12 + 0.22 * scY;
      }
      fireGlow.material.opacity = (0.34 + Math.sin(elapsed * 8.2) * 0.05 + Math.sin(elapsed * 15.1) * 0.025) * fireIntensity;
      fireGlow.scale.setScalar(0.50 + fireIntensity * 0.18);

      // 炉边铸铁水壶壶嘴蒸汽随炉火旺度变化 + 续杯沸腾特效
      if (kettlePourTimer > 0) kettlePourTimer = Math.max(0, kettlePourTimer - dt);
      hearthKettle.steamMat.uniforms.uTime.value = elapsed;
      const targetKettleSteam = (fireLevel === 3 ? 1.15 : fireLevel === 2 ? 0.58 : 0.08) + (kettlePourTimer > 0 ? 0.95 : 0);
      hearthKettle.steamMat.uniforms.uStrength.value += (targetKettleSteam - hearthKettle.steamMat.uniforms.uStrength.value) * Math.min(1, dt * 2.6);

      // 烤栗子微光与轻跳动画（同步驱动程序化兜底与 P3-B GLB 板栗层）
      if (chestnutRoastTimer > 0) {
        chestnutRoastTimer = Math.max(0, chestnutRoastTimer - dt);
        const cr = Math.min(1, chestnutRoastTimer / 1.2);
        const emVal = cr * (0.95 + Math.sin(elapsed * 12) * 0.25);
        chestnutMat.emissiveIntensity = emVal;
        for (const c of chestnuts) {
          c.mesh.position.y = c.baseY + Math.max(0, Math.sin(elapsed * 16 + c.phase)) * 0.008 * cr;
        }
        if (glbNutsMat) glbNutsMat.emissiveIntensity = emVal * 0.85;
        if (glbNutsMesh) glbNutsMesh.position.y = glbNutsBaseY + Math.max(0, Math.sin(elapsed * 16)) * 0.006 * cr;
      } else {
        chestnutMat.emissiveIntensity = 0;
        if (glbNutsMat) glbNutsMat.emissiveIntensity = 0;
        if (glbNutsMesh) glbNutsMesh.position.y = glbNutsBaseY;
      }

      // 毛线球滚出弹回动画
      if (yarnRollT < 1.0) {
        yarnRollT = Math.min(1.0, yarnRollT + dt * 0.55);
        const arc = Math.sin(yarnRollT * Math.PI);
        yarnBall.position.set(yarnBaseX + arc * 0.34, 0.052 + Math.abs(Math.sin(yarnRollT * Math.PI * 3)) * 0.025, yarnBaseZ + arc * 0.36);
        yarnBall.rotation.x += dt * 11.0;
        yarnBall.rotation.z -= dt * 7.5;
      } else {
        yarnBall.position.set(yarnBaseX, 0.052, yarnBaseZ);
      }
      if (catWatchTimer > 0) catWatchTimer = Math.max(0, catWatchTimer - dt);

      // 壁炉横梁微型串灯轻柔呼吸闪烁
      for (let i = 0; i < mantleBulbs.length; i++) {
        const tw = 0.82 + 0.22 * Math.sin(elapsed * 2.8 + mantleBulbs[i].phase);
        mantleBulbs[i].mat.color.setRGB(2.4 * tw, 1.50 * tw, 0.58 * tw);
      }
      for (let i = 0; i < mantleGlows.length; i++) {
        mantleGlows[i].sprite.material.opacity = 0.28 + 0.10 * Math.sin(elapsed * 2.8 + mantleGlows[i].phase);
      }

      // 火星上升（42 粒随热气流螺旋摇曳并速度/高度随火候缩放）
      const sparkSpeed = 0.28 + fireIntensity * 0.36;
      const spArr = sparkGeo.attributes.position.array;
      for (let i = 0; i < sparkCount; i++) {
        const ph = (sparkSeeds[i] + elapsed * (sparkSpeed + sparkSeeds[i] * 0.30)) % 1;
        spArr[i * 3] = Math.sin(elapsed * 3.8 + i * 2.1) * (0.14 + fireIntensity * 0.06) * ph + (sparkSeeds[i] - 0.5) * 0.16 * (1 - ph);
        spArr[i * 3 + 1] = hearthH + 0.14 + ph * (0.48 + fireIntensity * 0.28);
        spArr[i * 3 + 2] = 0.47 + Math.cos(elapsed * 3.2 + i * 1.7) * 0.045 * ph;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparks.material.opacity = Math.min(1, 0.38 + fireIntensity * 0.52);

      // 机械摆钟钟摆与室外四时段实时同步指针
      if (chimeBoost > 0) chimeBoost = Math.max(0, chimeBoost - dt);
      const pendAmp = 0.16 + Math.min(1, chimeBoost / 2) * 0.24;
      const pendFreq = 3.2 + Math.min(1, chimeBoost / 2) * 2.4;
      clock.pendulum.rotation.z = Math.sin(elapsed * pendFreq) * pendAmp;
      const storyClk = typeof window !== "undefined" ? window.__story?.getClockDirective?.() : null;
      if (storyClk && storyClk.locked) {
        const secs = storyClk.seconds + (storyClk.jitter ? Math.sin(elapsed * 5.2) * 0.18 : 0);
        // 真实机械走时：11:47 时针精准停在 XI 与 XII 之间 78.3% 处（含分钟进位）
        const fracHour = (storyClk.hours % 12) + (storyClk.minutes / 60);
        clock.hourHand.rotation.z = -(fracHour / 12) * Math.PI * 2;
        clock.minHand.rotation.z = -(storyClk.minutes / 60) * Math.PI * 2;
        if (clock.secondHand) clock.secondHand.rotation.z = -(secs / 60) * Math.PI * 2;
      } else if (syncedClockT !== null) {
        // 与室外 24 小时时钟精确同步（syncedClockT ∈ [0, 1) 对应 00:00..24:00）
        const hours = (syncedClockT * 24) % 24;
        const mins = (hours - Math.floor(hours)) * 60;
        const secs = (mins - Math.floor(mins)) * 60;
        clock.hourHand.rotation.z = -((hours % 12) / 12) * Math.PI * 2;
        clock.minHand.rotation.z = -(mins / 60) * Math.PI * 2;
        if (clock.secondHand) clock.secondHand.rotation.z = -(secs / 60) * Math.PI * 2;
      } else {
        clock.minHand.rotation.z = 1.15 - elapsed * 0.012;
        clock.hourHand.rotation.z = -0.65 - elapsed * 0.001;
        if (clock.secondHand) clock.secondHand.rotation.z = -elapsed * 0.1;
      }

      for (let i = 0; i < candles.flames.length; i++) {
        const f = candles.flames[i];
        if (f.jump > 0) f.jump = Math.max(0, f.jump - dt);
        const j = f.jump > 0 ? Math.sin(f.jump * 24) * f.jump * 0.25 : 0;
        const fl = Math.sin(elapsed * 11.5 + i * 2.2) * 0.06;
        f.flame.scale.set(1.0 + fl, 1.0 + fl * 1.4 + j, 1.0 + fl);
        f.glow.material.opacity = 0.48 + Math.sin(elapsed * 8.0 + i) * 0.07;
      }
      candles.updateGlb(dt, elapsed);

      // 4 只圣诞袜弹性抖动 + 袜口喷涌双层彩色糖果、旋转实体彩纸片与耀眼金色星火喷泉
      if (stockingBurstTime < 2.2) {
        stockingBurstTime += dt;
        const bt = stockingBurstTime;
        const pNorm = Math.min(1, bt / 2.2);
        const shake = Math.exp(-bt * 2.2) * Math.sin(bt * 22.0) * 0.34;
        for (let i = 0; i < stockings.length; i++) {
          stockings[i].mesh.rotation.z = shake * (i % 2 === 0 ? 1 : -1);
          stockings[i].mesh.rotation.x = Math.abs(shake) * 0.35;
        }
        const cArr = stockingConfetti.geo.attributes.position.array;
        const fadeS = Math.max(0.01, 1 - Math.pow(pNorm, 2.2));
        for (let i = 0; i < stockingConfetti.count; i++) {
          const ph = stockingConfetti.phase[i];
          const t = Math.max(0, bt - ph * 0.16);
          const ox = stockingConfetti.origin[i * 3];
          const oy = stockingConfetti.origin[i * 3 + 1];
          const oz = stockingConfetti.origin[i * 3 + 2];
          const vx = stockingConfetti.vel[i * 3];
          const vy = stockingConfetti.vel[i * 3 + 1];
          const vz = stockingConfetti.vel[i * 3 + 2];
          const px = ox + vx * t + Math.sin(t * 7.5 + ph * 12.0) * 0.045 * t;
          const py = Math.max(0.10, oy + vy * t - 0.5 * 1.55 * t * t);
          const pz = oz + vz * t + Math.cos(t * 6.5 + ph * 9.0) * 0.035 * t;
          cArr[i * 3] = px; cArr[i * 3 + 1] = py; cArr[i * 3 + 2] = pz;
          if (i < stockingConfetti.paperCount) {
            fPos.set(px, py, pz);
            fEuler.set(t * 9.5 + i, t * 7.2 + ph * 6, t * 8.1);
            fQuat.setFromEuler(fEuler);
            fScl.setScalar(fadeS * (0.85 + ph * 0.5));
            fMat.compose(fPos, fQuat, fScl);
            stockingConfetti.papers.setMatrixAt(i, fMat);
          } else if (i < stockingConfetti.paperCount + stockingConfetti.candyCount) {
            const ci = i - stockingConfetti.paperCount;
            fPos.set(px, py, pz);
            fQuat.identity();
            fScl.setScalar(fadeS * (0.9 + ph * 0.35));
            fMat.compose(fPos, fQuat, fScl);
            stockingConfetti.candies.setMatrixAt(ci, fMat);
          }
        }
        stockingConfetti.geo.attributes.position.needsUpdate = true;
        stockingConfetti.papers.instanceMatrix.needsUpdate = true;
        stockingConfetti.candies.instanceMatrix.needsUpdate = true;
        stockingConfetti.mat.opacity = Math.sin(Math.min(1, bt / 0.08) * Math.PI * 0.5) * (1 - Math.pow(pNorm, 1.8));
        if (stockingBurstTime >= 2.2) {
          stockingConfetti.group.visible = false;
          for (const st of stockings) { st.mesh.rotation.z = 0; st.mesh.rotation.x = 0; }
        }
      } else {
        // 平时轻微受暖气流柔和微晃
        for (let i = 0; i < stockings.length; i++) {
          stockings[i].mesh.rotation.z = Math.sin(elapsed * 1.3 + stockings[i].phase) * 0.025;
        }
      }

      // 炉前酣睡橘猫：柔和呼吸起伏 + 偶尔轻轻甩动尾巴 + 抚摸满足摇尾与暖光呼噜
      if (catPurrTimer > 0) catPurrTimer = Math.max(0, catPurrTimer - dt);
      const purrBoost = Math.min(1, catPurrTimer / 0.8);
      const catBreath = Math.sin(elapsed * (2.2 + purrBoost * 2.4));
      sleepingCat.bodyGrp.scale.set(1 + catBreath * 0.022, 1 + catBreath * 0.036, 1 + catBreath * 0.022);
      if (sleepingCat.catGlbGrp && sleepingCat.catGlbGrp.visible) {
        sleepingCat.catGlbGrp.scale.set(1 + catBreath * 0.024, 1 + catBreath * 0.042, 1 + catBreath * 0.024);
        sleepingCat.catGlbGrp.rotation.y = purrBoost * Math.sin(elapsed * 9.0) * 0.045;
      }
      const tailFlick = Math.pow(Math.max(0, Math.sin(elapsed * 0.58)), 6) * Math.sin(elapsed * 6.2) * 0.28
        + (purrBoost + (catWatchTimer > 0 ? 0.8 : 0)) * Math.sin(elapsed * 9.5) * 0.24;
      sleepingCat.tailPivot.rotation.y = tailFlick;
      sleepingCat.headGrp.rotation.x = 0.12 - (purrBoost * 0.14 + (catWatchTimer > 0 ? 0.28 : 0)) + Math.sin(elapsed * 1.8) * 0.02;
      sleepingCat.headGrp.rotation.y = 0.55 + (catWatchTimer > 0 ? Math.sin(elapsed * 4.2) * 0.28 : 0);
      sleepingCat.purrGlow.material.opacity = Math.max(purrBoost, catWatchTimer > 0 ? 0.45 : 0) * (0.45 + 0.18 * Math.sin(elapsed * 9.0));

      if (flurry.active) {
        flurry.time += dt;
        const dec = Math.max(0, 1 - flurry.time / 4.2);
        globe.group.rotation.y = initGlobeY + Math.sin(flurry.time * 13) * 0.16 * Math.pow(dec, 2.2);
        if (flurry.time > 4.2) {
          flurry.active = false;
          globe.group.rotation.y = initGlobeY;
        }
      }
      updateGlobe(elapsed);
    },
  };
}
