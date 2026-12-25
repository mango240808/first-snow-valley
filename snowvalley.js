// First Snow Valley feature layer: four phases, four snow modes, aurora,
// footprints, camera bookmarks, cabin door flow and the glass HUD.
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const PHASES = [
  {
    key: "night",
    name: "雪夜",
    time: "23:40",
    hour: 23 + 40 / 60,
    copy: "风从山谷深处吹来，木屋还亮着一盏暖灯。",
    t: 0.45,
    aurora: 1.0,
    exposure: 1.06,
    altitude: 1624,
    temperature: -12,
    wind: 1.2,
    visibility: 5.7,
  },
  {
    key: "dawn",
    name: "晨曦",
    time: "06:12",
    hour: 6 + 12 / 60,
    copy: "第一束光落在山脊，雪谷像刚刚醒来。",
    t: 0.06,
    aurora: 0.15,
    exposure: 1.14,
    altitude: 1821,
    temperature: -9,
    wind: 0.8,
    visibility: 8.8,
  },
  {
    key: "noon",
    name: "正午",
    time: "12:30",
    hour: 12 + 30 / 60,
    copy: "风雪短暂停歇，整座山谷浸在冰蓝色的天光里。",
    t: 0.16,
    aurora: 0.0,
    exposure: 0.9,
    altitude: 1823,
    temperature: -3,
    wind: 1.7,
    visibility: 9.6,
  },
  {
    key: "dusk",
    name: "暮色",
    time: "17:05",
    hour: 17 + 5 / 60,
    copy: "暮色把雪照成淡紫，木屋的窗先亮了起来。",
    t: 0.38,
    aurora: 0.35,
    exposure: 1.08,
    altitude: 1824,
    temperature: -6,
    wind: 1.5,
    visibility: 7.4,
  },
];

const SNOW_MODES = {
  stopped: { density: 0.0, wind: 0.08, speed: 0.25, size: 0.72, opacity: 0.15, streak: 0, label: "雪势：停雪" },
  fine: { density: 0.44, wind: 0.28, speed: 0.52, size: 0.92, opacity: 0.84, streak: 0, label: "雪势：细雪" },
  heavy: { density: 1.0, wind: 0.56, speed: 0.78, size: 1.24, opacity: 0.92, streak: 0.05, label: "雪势：大雪" },
  blizzard: { density: 1.0, wind: 2.25, speed: 1.32, size: 1.38, opacity: 0.96, streak: 0.32, label: "雪势：风雪" },
};

function buildAurora(THREE, scene) {
  // ── 电影级写实 3D 多层曲面极光光幕（4 层高空错落分布，真实空间视差与物理光谱）──
  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1 },
  };

  const vertexShader = /* glsl */ `
    attribute float aLayer;
    uniform float uTime;
    varying vec2 vUv;
    varying float vLayer;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    void main() {
      vUv = uv;
      vLayer = aLayer;
      vec3 p = position;
      // 太阳风低频波浪扰动（顶部比底部更柔和飘逸）
      float t = uTime * 0.18 + aLayer * 1.9;
      float flex = 0.28 + 0.72 * uv.y;
      float waveZ = sin(uv.x * 7.5 + t) * 28.0 + sin(uv.x * 13.0 - t * 1.3 + aLayer * 3.1) * 14.0;
      float waveY = cos(uv.x * 5.2 + t * 0.7) * 16.0 * (1.0 - uv.y * 0.4);
      p.z += waveZ * flex;
      p.y += waveY;

      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragmentShader = /* glsl */ `
    precision highp float;
    uniform float uTime;
    uniform float uIntensity;
    varying vec2 vUv;
    varying float vLayer;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.03 + vec2(13.7, 7.1);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      if (uIntensity <= 0.005) discard;
      float u = vUv.x;
      float v = vUv.y;
      float t = uTime * 0.08 + vLayer * 2.3;

      // 域扭曲垂直拉伸 fBm：模拟沿地磁力线倾泻的竖向丝绸光柱 (Vertical Striations)
      float warp = fbm(vec2(u * 4.5 + t * 0.45, v * 1.4 + vLayer));
      float drift = u * 18.0 + warp * 3.8 + t * 0.65;
      float rays1 = pow(0.5 + 0.5 * sin(drift * 4.2 + fbm(vec2(u * 14.0 - t * 0.3, v * 0.6)) * 5.0), 3.2);
      float rays2 = pow(0.5 + 0.5 * sin(drift * 9.5 - t * 0.9 + vLayer * 4.0), 5.0);
      float curtainNoise = fbm(vec2(u * 6.5 - t * 0.25, v * 1.6 + warp));
      float striations = (0.28 + 0.72 * rays1 + 0.35 * rays2) * (0.45 + 0.75 * curtainNoise);

      // 底部边缘带自然波浪起伏：0%..18% 锐利高亮，向上拉长渐隐融入星海
      float edgeWave = (fbm(vec2(u * 5.5 + t * 0.3, vLayer * 3.0)) - 0.5) * 0.14;
      float h = clamp((v - edgeWave) / (1.0 - edgeWave), 0.0, 1.0);
      float lowerEdge = smoothstep(0.0, 0.14, h);
      float upperFade = pow(1.0 - smoothstep(0.16, 1.0, h), 1.65);
      float verticalEnv = lowerEdge * upperFade;

      // 真实物理光谱高度渐变：
      // 0%..18% 557.7nm 氧线高亮翠绿 → 18%..65% 清透青绿/冰蓝 → 65%..100% 630.0nm 氧线淡紫罗兰/绯红
      vec3 colGreen  = vec3(0.22, 1.00, 0.61);
      vec3 colCyan   = vec3(0.10, 0.72, 0.86);
      vec3 colViolet = vec3(0.54, 0.20, 0.68);
      vec3 col = mix(colGreen, colCyan, smoothstep(0.12, 0.56, h));
      col = mix(col, colViolet, smoothstep(0.54, 0.94, h));

      // 左右两端柔化 + 视角切线柔化（消除纸片感与硬边）
      float horizEdge = smoothstep(0.0, 0.15, u) * smoothstep(1.0, 0.85, u);
      vec3 toWorld = vWorldPos - cameraPosition;
      float toLen = max(length(toWorld), 1e-4);
      vec3 rayDir = toWorld / toLen;
      vec3 viewDir = -rayDir;
      float facingSoft = pow(clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0), 0.45);
      float facingMask = 0.24 + 0.76 * facingSoft;

      // 仰角安全底线裁切：确保极光始终高悬于包括最高主峰在内的全部群峰之上，留出宽阔干净深蓝星空缝
      float skyGapMask = smoothstep(0.50, 0.62, rayDir.y);

      float breathe = 0.84 + 0.16 * sin(uTime * 0.35 + vLayer * 1.7 + u * 4.0);
      float layerWeight = 1.0 - vLayer * 0.14;
      float alpha = verticalEnv * striations * horizEdge * facingMask * skyGapMask * breathe * layerWeight * uIntensity;
      // 限制单层峰值，与 R52 Batch 2 天穹丝缕极光平滑衔接、避免抬头叠加死白
      vec3 finalCol = col * alpha * 0.70;
      if (alpha < 0.004) discard;
      gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.92));
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  // 构建单层 S 形弯折 3D 曲面条带几何
  function makeCurtainRibbon({ width, height, baseY, centerX, centerZ, curveAmp, curveFreq, rotY, layerIndex }) {
    const segU = 96;
    const segV = 16;
    const positions = [];
    const uvs = [];
    const layers = [];
    const indices = [];
    const cs = Math.cos(rotY), sn = Math.sin(rotY);

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const lx = (u - 0.5) * width;
        const lz = Math.sin((u - 0.5) * Math.PI * curveFreq + layerIndex * 1.4) * curveAmp
                 + Math.cos((u - 0.5) * Math.PI * 1.2) * (curveAmp * 0.35);
        // 顶部随地磁倾角轻微前倾，增强立体垂坠感
        const ly = baseY + v * height;
        const rx = lx * cs - (lz + v * 26.0) * sn;
        const rz = lx * sn + (lz + v * 26.0) * cs;
        positions.push(centerX + rx, ly, centerZ + rz);
        uvs.push(u, v);
        layers.push(layerIndex);
        if (iu < segU && iv < segV) {
          const a = iv * (segU + 1) + iu;
          const b = a + 1;
          const c = a + segU + 1;
          const d = c + 1;
          indices.push(a, b, c, b, d, c);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("aLayer", new THREE.Float32BufferAttribute(layers, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    mesh.userData.noRefr = true;
    return mesh;
  }

  const group = new THREE.Group();
  group.name = "aurora-3d-curtains";
  group.userData.noRefr = true;

  // 4 层错落分布于群山后方高空天穹（底边 1940m~2520m），与最高主峰尖顶之间留出干净深蓝星空缝
  const specs = [
    { width: 4800, height: 860,  baseY: 1940, centerX: -120, centerZ: -1750, curveAmp: 260, curveFreq: 2.1, rotY: -0.08, layerIndex: 0 },
    { width: 5600, height: 960,  baseY: 2180, centerX: 280,  centerZ: -2150, curveAmp: 310, curveFreq: 1.8, rotY:  0.12, layerIndex: 1 },
    { width: 6600, height: 1120, baseY: 2480, centerX: -320, centerZ: -2650, curveAmp: 360, curveFreq: 2.3, rotY: -0.15, layerIndex: 2 },
    { width: 5200, height: 900,  baseY: 2260, centerX: 640,  centerZ: -1950, curveAmp: 280, curveFreq: 2.0, rotY:  0.34, layerIndex: 3 },
  ];
  for (const sp of specs) group.add(makeCurtainRibbon(sp));

  scene.add(group);
  return { mesh: group, uniforms };
}

// ── Batch 56-2: 生成 256×128 4×2 真实微距多晶雪絮图集（0 网络体积，8 种自然不规则绒团与枝晶，告别单调圆盘）──
function createSnowflakeAtlasTex(THREE) {
  const w = 256, h = 128;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.clearRect(0, 0, w, h);
  let s = 918273;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const idx = row * 4 + col;
      const cx = col * 64 + 32;
      const cy = row * 64 + 32;
      g.save();
      g.translate(cx, cy);
      if (idx < 4) {
        // 0..3: 蓬松不规则多晶雪絮团（Fluffy Aggregate Clumps）
        const blobs = 5 + (idx % 3) * 2;
        for (let b = 0; b < blobs; b++) {
          const ang = (b / blobs) * Math.PI * 2 + rnd() * 0.8;
          const dist = b === 0 ? 0 : (4.5 + rnd() * 11.5);
          const bx = Math.cos(ang) * dist;
          const by = Math.sin(ang) * dist;
          const br = 8.5 + rnd() * 9.5;
          const rg = g.createRadialGradient(bx, by, 1.0, bx, by, br);
          rg.addColorStop(0.0, "rgba(255,255,255,0.94)");
          rg.addColorStop(0.45, "rgba(244,250,255,0.62)");
          rg.addColorStop(1.0, "rgba(225,240,255,0.0)");
          g.fillStyle = rg;
          g.beginPath();
          g.arc(bx, by, br, 0, Math.PI * 2);
          g.fill();
        }
      } else if (idx < 6) {
        // 4..5: 自然微缺损六角枝晶（Dendritic Crystal + Soft Rim）
        const rg = g.createRadialGradient(0, 0, 1, 0, 0, 22);
        rg.addColorStop(0, "rgba(255,255,255,0.90)");
        rg.addColorStop(0.45, "rgba(235,246,255,0.34)");
        rg.addColorStop(1, "rgba(220,238,255,0.0)");
        g.fillStyle = rg;
        g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();

        g.strokeStyle = "rgba(255,255,255,0.88)";
        g.lineCap = "round";
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + idx * 0.25;
          const armL = 16 + rnd() * 7;
          g.lineWidth = 2.0 + rnd() * 0.8;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(Math.cos(a) * armL, Math.sin(a) * armL);
          g.stroke();
          for (const t of [0.46, 0.74]) {
            const px = Math.cos(a) * armL * t;
            const py = Math.sin(a) * armL * t;
            const bl = armL * (0.34 - t * 0.14);
            g.lineWidth = 1.4;
            for (const sgn of [-1, 1]) {
              const ba = a + sgn * 0.92;
              g.beginPath();
              g.moveTo(px, py);
              g.lineTo(px + Math.cos(ba) * bl, py + Math.sin(ba) * bl);
              g.stroke();
            }
          }
        }
      } else {
        // 6..7: 细密干粉雪片 / 钻石尘微粒（Compact Soft Crystal）
        const rg = g.createRadialGradient(0, 0, 0.5, 0, 0, 18);
        rg.addColorStop(0.0, "rgba(255,255,255,1.0)");
        rg.addColorStop(0.32, "rgba(245,252,255,0.78)");
        rg.addColorStop(0.70, "rgba(225,242,255,0.18)");
        rg.addColorStop(1.0, "rgba(215,236,255,0.0)");
        g.fillStyle = rg;
        g.beginPath();
        g.ellipse(0, 0, 17, 13 + (idx - 6) * 3, idx * 0.7, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ── Batch 56-2 物理写实四层降雪系统（真实空气动力学质量谱 + 空间相干 3D Curl 阵风 + 8 态实拍雪絮图集 + 3D 翻滚 + 木屋/门廊避雪遮罩）──
function buildSnow(THREE, snowScene) {
  const count = 22000;
  const rng = (() => {
    let s = 778899;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  })();
  const flakeAtlasTex = createSnowflakeAtlasTex(THREE);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const layers = new Float32Array(count); // 0=近景柔焦雪絮, 1=中景湍流干雪, 2=远景风雪幕帘
  const flakeMeta = new Float32Array(count * 2); // x=图集子格 [0..7], y=质量阻力谱 (0=轻絮慢落, 1=细粉晶, 2=中粒干雪)
  for (let i = 0; i < count; i++) {
    const r = rng();
    const layer = r < 0.16 ? 0 : (r < 0.74 ? 1 : 2);
    layers[i] = layer;
    const span = layer === 0 ? 32 : (layer === 1 ? 110 : 205);
    const hSpan = layer === 0 ? 28 : (layer === 1 ? 96 : 165);
    positions[i * 3] = (rng() * 2 - 1) * span;
    positions[i * 3 + 1] = rng() * hSpan;
    positions[i * 3 + 2] = (rng() * 2 - 1) * span;
    seeds[i] = rng();
    const mt = rng();
    const massKind = mt < 0.28 ? 0 : (mt < 0.50 ? 1 : 2);
    const cellIdx = massKind === 0 ? Math.floor(rng() * 4) : (massKind === 1 ? (6 + Math.floor(rng() * 2)) : (4 + Math.floor(rng() * 2)));
    flakeMeta[i * 2] = cellIdx;
    flakeMeta[i * 2 + 1] = massKind;
    const baseSz = layer === 0
      ? (0.98 + rng() * 0.72)
      : (layer === 1 ? (0.50 + Math.pow(rng(), 1.45) * 0.62) : (0.30 + rng() * 0.30));
    sizes[i] = baseSz * (massKind === 0 ? 1.24 : (massKind === 1 ? 0.72 : 0.96));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aLayer", new THREE.BufferAttribute(layers, 1));
  geometry.setAttribute("aFlakeMeta", new THREE.BufferAttribute(flakeMeta, 2));
  geometry.setDrawRange(0, Math.floor(count * 0.45));

  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: 0.28 },
    uSpeed: { value: 0.52 },
    uGust: { value: 0 },
    uOpacity: { value: 0.84 },
    uPixelRatio: { value: 1 },
    uSize: { value: 0.92 },
    uMaxPointPx: { value: 16.0 },
    uCamPos: { value: new THREE.Vector3() },
    uWarmLightPos: { value: new THREE.Vector3(-52, 2.5, 118) },
    uWarmLightPos2: { value: new THREE.Vector3(0, 6.0, 95) },
    uWarmLightPos3: { value: new THREE.Vector3(-24, 3.0, 118) },
    uWarmScatter: { value: 1.0 },
    uFlakeAtlas: { value: flakeAtlasTex },
    uCabinPos: { value: new THREE.Vector3(9999, 0, 9999) },
    uCabinCosSin: { value: new THREE.Vector2(1, 0) }, // cos(-rotY), sin(-rotY)
    uSceneDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uNear: { value: 0.1 },
    uFar: { value: 5000.0 },
    uHasDepth: { value: 0.0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      precision highp float;
      attribute float aSeed;
      attribute float aSize;
      attribute float aLayer;
      attribute vec2 aFlakeMeta;
      uniform float uTime;
      uniform float uWind;
      uniform float uSpeed;
      uniform float uGust;
      uniform float uPixelRatio;
      uniform float uSize;
      uniform float uMaxPointPx;
      uniform vec3 uCamPos;
      uniform vec3 uWarmLightPos;
      uniform vec3 uWarmLightPos2;
      uniform vec3 uWarmLightPos3;
      uniform float uWarmScatter;
      uniform vec3 uCabinPos;
      uniform vec2 uCabinCosSin;
      varying float vAlpha;
      varying float vLayer;
      varying float vWarm;
      varying float vSpin;
      varying float vTumble;
      varying float vStretch;
      varying float vBokeh;
      varying float vSparkle;
      varying float vEyeDepth;
      varying float vCellIdx;

      // 空间相干 3D 伪旋度阵风场（相邻雪花同频飘旋、自然随风卷起而非各自乱抖）
      vec3 curlWindField(vec3 wp, float t) {
        vec3 q = wp * 0.055 + vec3(t * 0.24, -t * 0.09, t * 0.16);
        float a = sin(q.y * 1.7 + q.z * 1.1 + t * 0.45);
        float b = cos(q.x * 1.3 - q.y * 1.5 + t * 0.38);
        float c = sin(q.z * 1.4 + q.x * 1.2 - t * 0.52);
        return vec3(a * 0.65 + c * 0.35, (b - a) * 0.16, b * 0.68 - c * 0.32);
      }

      void main(){
        vLayer = aLayer;
        vCellIdx = aFlakeMeta.x;
        float massKind = aFlakeMeta.y;
        float span = aLayer < 0.5 ? 32.0 : (aLayer < 1.5 ? 110.0 : 205.0);
        float hSpan = aLayer < 0.5 ? 28.0 : (aLayer < 1.5 ? 96.0 : 165.0);

        // 真实空气动力学终端沉降速度（蓬松大雪絮 0.72x 慢漂、细钻石尘 0.58x 悬浮、中粒干雪 1.05x）
        float massMul = massKind < 0.5 ? 0.72 : (massKind < 1.5 ? 0.58 : 1.05);
        float fallBase = aLayer < 0.5 ? 1.55 : (aLayer < 1.5 ? 1.38 : 1.15);
        float fall = (fallBase + aSeed * 0.95) * massMul * uSpeed;

        vec3 p = uCamPos + position;
        p.y = uCamPos.y - 4.0 + mod(position.y - uTime * fall + hSpan, hSpan);

        // 贴近地表风切变边界层（高空风急、近地 0..3m 柔和减速）
        float hAbove = max(0.0, p.y - (uCamPos.y - 1.6));
        float shear = 0.62 + 0.38 * smoothstep(0.0, 6.5, hAbove);
        float windPush = (uWind + uGust * 1.35) * shear;
        float dragMul = massKind < 0.5 ? 1.28 : (massKind < 1.5 ? 1.12 : 0.86);

        // 主风向平流 + 空间相干 3D 旋度阵风 + 微弱个体落叶摆动（Flutter）
        float travel = uTime * (1.25 + aSeed * 0.95) * windPush * dragMul;
        p.x = uCamPos.x + mod(p.x - uCamPos.x + travel + span, span * 2.0) - span;
        p.z = uCamPos.z + mod(p.z - uCamPos.z + windPush * uTime * 0.52 * dragMul + span, span * 2.0) - span;
        vec3 curl = curlWindField(p, uTime);
        float curlAmp = (aLayer < 0.5 ? 0.95 : 1.85) * (0.45 + windPush * 0.55) * dragMul;
        p += curl * curlAmp;
        // 轻雪絮个体空气阻力微幅飘摆
        p.x += sin(uTime * (1.1 + aSeed * 1.1) + aSeed * 37.0) * 0.28 * dragMul;
        p.z += cos(uTime * (0.9 + aSeed * 0.9) + aSeed * 23.0) * 0.24 * dragMul;

        // 世界空间木屋屋顶 + 全宽门廊避雪遮罩（Shelter Occlusion：站在门廊檐下真正避雪，雪擦檐口外缘飘落！）
        vec2 relCab = p.xz - uCabinPos.xz;
        float clx = relCab.x * uCabinCosSin.x - relCab.y * uCabinCosSin.y;
        float clz = relCab.x * uCabinCosSin.y + relCab.y * uCabinCosSin.x;
        float cly = p.y - uCabinPos.y;
        float inRoofX = 1.0 - smoothstep(4.55, 4.92, abs(clx));
        float inRoofZ = smoothstep(-3.85, -3.45, clz) * (1.0 - smoothstep(5.45, 5.82, clz));
        float belowEave = 1.0 - smoothstep(3.15, 3.65, cly);
        float shelterMask = 1.0 - inRoofX * inRoofZ * belowEave;

        // 三点暖光源前向散射次表面染色（逆光看灯下雪花晶莹暖亮）
        vec3 viewDir = normalize(p - uCamPos);
        float fg1 = 0.55 + 0.45 * max(dot(viewDir, normalize(uWarmLightPos - uCamPos)), 0.0);
        float fg2 = 0.55 + 0.45 * max(dot(viewDir, normalize(uWarmLightPos2 - uCamPos)), 0.0);
        float w1 = exp(-length(p - uWarmLightPos) * 0.068) * fg1;
        float w2 = exp(-length(p - uWarmLightPos2) * 0.052) * 0.92 * fg2;
        float w3 = exp(-length(p - uWarmLightPos3) * 0.062) * 0.85;
        vWarm = clamp((w1 + w2 + w3) * uWarmScatter, 0.0, 1.20);

        vSpin = uTime * (0.85 + aSeed * 1.45) + aSeed * 6.283;
        vTumble = uTime * (1.6 + aSeed * 2.2) + aSeed * 19.0;
        vStretch = clamp((windPush - 0.85) * 0.45, 0.0, 0.85);
        vSparkle = (massKind > 0.5 && massKind < 1.5)
          ? pow(0.5 + 0.5 * sin(uTime * (5.2 + aSeed * 7.0) + aSeed * 61.0), 4.0)
          : (0.25 + 0.25 * sin(uTime * (2.4 + aSeed * 3.0) + aSeed * 41.0));

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.8);
        vEyeDepth = -mv.z;
        vBokeh = aLayer < 0.5 ? (1.0 - smoothstep(0.9, 2.2, dist)) : 0.0;
        float sizeMul = aLayer < 0.5 ? (148.0 + vBokeh * 34.0) : (aLayer < 1.5 ? 122.0 : 98.0);
        gl_PointSize = clamp(aSize * uSize * uPixelRatio * (sizeMul / dist), 1.2, min(14.0 + vBokeh * 4.0, uMaxPointPx) * uPixelRatio);
        float nearFade = aLayer < 0.5 ? smoothstep(0.65, 2.0, dist) : smoothstep(3.0, 14.0, dist);
        float farFade = aLayer < 0.5 ? (1.0 - smoothstep(24.0, 34.0, dist)) : (1.0 - smoothstep(175.0, 275.0, dist));
        float layerAlpha = aLayer < 0.5 ? mix(0.88, 0.50, vBokeh) : (aLayer < 1.5 ? 0.78 : 0.44);
        vAlpha = nearFade * farFade * layerAlpha * shelterMask;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uOpacity;
      uniform sampler2D uFlakeAtlas;
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uNear;
      uniform float uFar;
      uniform float uHasDepth;
      varying float vAlpha;
      varying float vLayer;
      varying float vWarm;
      varying float vSpin;
      varying float vTumble;
      varying float vStretch;
      varying float vBokeh;
      varying float vSparkle;
      varying float vEyeDepth;
      varying float vCellIdx;

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
      }
      void main(){
        if (vEyeDepth <= 0.05 || vAlpha < 0.008) discard;
        float depthVis = 1.0;
        if (uHasDepth > 0.5) {
          vec2 suv = clamp(gl_FragCoord.xy / max(uResolution, vec2(1.0)), vec2(0.001), vec2(0.999));
          float sceneLin = linearizeDepth(texture2D(uSceneDepth, suv).r);
          if (vEyeDepth > sceneLin + 0.12) discard;
          depthVis = smoothstep(sceneLin + 0.12, sceneLin - 0.35, vEyeDepth);
        }

        vec2 c = gl_PointCoord - 0.5;
        // 旋转 + 3D 翻滚透视压扁 + 强风动态拉伸
        float cs = cos(vSpin), sn = sin(vSpin);
        vec2 rc = mat2(cs, -sn, sn, cs) * c;
        float tumbleY = mix(0.56 + 0.44 * abs(cos(vTumble)), 1.0, vBokeh * 0.75);
        rc.y /= max(0.48, tumbleY);
        rc.x /= (1.0 + vStretch * (1.0 - vBokeh * 0.8) * 0.65);
        if (abs(rc.x) > 0.48 || abs(rc.y) > 0.48) discard;

        // 采样 4×2 真实微距雪絮图集（近景极近失焦时自动柔化为柔和雪雾光斑）
        float idx = floor(clamp(vCellIdx, 0.0, 7.0) + 0.01);
        float colI = mod(idx, 4.0);
        float rowI = floor(idx / 4.0);
        vec2 cellUv = (rc + 0.5);
        vec2 atlasUv = vec2((colI + clamp(cellUv.x, 0.02, 0.98)) * 0.25, (rowI + clamp(cellUv.y, 0.02, 0.98)) * 0.5);
        float texA = texture2D(uFlakeAtlas, atlasUv).a;
        float softDisk = smoothstep(0.48, 0.06, length(c));
        float shapeA = mix(texA, softDisk * 0.78, vBokeh * 0.65);
        if (shapeA < 0.02) discard;

        vec3 coldSnow = vec3(0.86, 0.93, 1.0) * (0.92 + vSparkle * 0.42);
        vec3 warmSnow = vec3(1.28, 0.94, 0.56) * (0.96 + vSparkle * 0.32);
        vec3 col = mix(coldSnow, warmSnow, clamp(vWarm, 0.0, 0.96));
        float a = shapeA * vAlpha * uOpacity * depthVis;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.userData.noRefr = true;
  snowScene.add(points);

  // ── 贴地低空风吹雪薄雾（Ground Spindrift：1,100 粒贴近雪坡与木桥滑行的冷冽吹雪丝）──
  const driftCount = 1100;
  const driftPos = new Float32Array(driftCount * 3);
  const driftSeed = new Float32Array(driftCount);
  for (let i = 0; i < driftCount; i++) {
    driftPos[i * 3] = (rng() * 2 - 1) * 46;
    driftPos[i * 3 + 1] = 0.08 + Math.pow(rng(), 1.8) * 1.65;
    driftPos[i * 3 + 2] = (rng() * 2 - 1) * 46;
    driftSeed[i] = rng();
  }
  const driftGeo = new THREE.BufferGeometry();
  driftGeo.setAttribute("position", new THREE.BufferAttribute(driftPos, 3));
  driftGeo.setAttribute("aSeed", new THREE.BufferAttribute(driftSeed, 1));
  const driftUniforms = {
    uTime: uniforms.uTime,
    uWind: uniforms.uWind,
    uGust: uniforms.uGust,
    uOpacity: uniforms.uOpacity,
    uPixelRatio: uniforms.uPixelRatio,
    uMaxDriftPx: { value: 24.0 },
    uCamPos: uniforms.uCamPos,
    uGroundY: { value: 0.5 },
    uWarmLightPos: uniforms.uWarmLightPos,
    uWarmLightPos2: uniforms.uWarmLightPos2,
    uWarmScatter: uniforms.uWarmScatter,
    uSceneDepth: uniforms.uSceneDepth,
    uResolution: uniforms.uResolution,
    uNear: uniforms.uNear,
    uFar: uniforms.uFar,
    uHasDepth: uniforms.uHasDepth,
  };
  const driftMat = new THREE.ShaderMaterial({
    uniforms: driftUniforms,
    vertexShader: `
      precision highp float;
      attribute float aSeed;
      uniform float uTime;
      uniform float uWind;
      uniform float uGust;
      uniform float uPixelRatio;
      uniform float uMaxDriftPx;
      uniform vec3 uCamPos;
      uniform float uGroundY;
      uniform vec3 uWarmLightPos;
      uniform vec3 uWarmLightPos2;
      uniform float uWarmScatter;
      varying float vAlpha;
      varying float vWarm;
      varying float vEyeDepth;
      void main() {
        float span = 42.0;
        float spd = (3.4 + aSeed * 5.2) * (0.45 + uWind * 1.15 + uGust * 1.6);
        vec3 p = uCamPos + position;
        p.x = uCamPos.x + mod(position.x + uTime * spd + span, span * 2.0) - span;
        p.z = uCamPos.z + mod(position.z + uTime * spd * 0.35 + sin(uTime * 0.9 + aSeed * 19.0) * 1.4 + span, span * 2.0) - span;
        p.y = uGroundY + position.y + sin(uTime * 2.1 + aSeed * 31.0) * 0.14;
        float w1 = exp(-length(p - uWarmLightPos) * 0.08);
        float w2 = exp(-length(p - uWarmLightPos2) * 0.065);
        vWarm = clamp((w1 + w2) * uWarmScatter, 0.0, 0.9);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 1.5);
        vEyeDepth = -mv.z;
        gl_PointSize = clamp((24.0 + aSeed * 26.0) * uPixelRatio * (18.0 / dist), 3.0, uMaxDriftPx * uPixelRatio);
        float edgeFade = smoothstep(2.2, 7.0, dist) * (1.0 - smoothstep(26.0, 42.0, dist));
        vAlpha = edgeFade * (0.14 + clamp(uWind + uGust, 0.0, 1.5) * 0.14);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uOpacity;
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uNear;
      uniform float uFar;
      uniform float uHasDepth;
      varying float vAlpha;
      varying float vWarm;
      varying float vEyeDepth;
      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
      }
      void main() {
        if (vEyeDepth <= 0.1) discard;
        float depthVis = 1.0;
        if (uHasDepth > 0.5) {
          vec2 suv = clamp(gl_FragCoord.xy / max(uResolution, vec2(1.0)), vec2(0.001), vec2(0.999));
          float sceneLin = linearizeDepth(texture2D(uSceneDepth, suv).r);
          if (vEyeDepth > sceneLin + 0.18) discard;
          depthVis = smoothstep(sceneLin + 0.18, sceneLin - 0.55, vEyeDepth);
        }
        vec2 c = (gl_PointCoord - 0.5) * vec2(1.0, 2.35);
        float d = length(c);
        if (d > 0.48) discard;
        float wisp = pow(smoothstep(0.48, 0.02, d), 1.6);
        vec3 col = mix(vec3(0.82, 0.90, 0.98), vec3(1.16, 0.88, 0.58), vWarm);
        float a = wisp * vAlpha * clamp(uOpacity, 0.15, 1.0) * depthVis;
        if (a < 0.005) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const spindrift = new THREE.Points(driftGeo, driftMat);
  spindrift.frustumCulled = false;
  spindrift.renderOrder = 2;
  spindrift.userData.noRefr = true;
  snowScene.add(spindrift);

  // wind streak lines for the blizzard mode (depth-occluded against scene depth texture)
  const lineCount = 1200;
  const base = [];
  for (let i = 0; i < lineCount; i++) {
    base.push({
      x: (rng() * 2 - 1) * 120,
      y: rng() * 110,
      z: (rng() * 2 - 1) * 120,
      length: 0.5 + rng() * 2.0,
      speed: 10 + rng() * 18,
    });
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lineCount * 6), 3));
  const lineUniforms = {
    uOpacity: { value: 0 },
    uSceneDepth: uniforms.uSceneDepth,
    uResolution: uniforms.uResolution,
    uNear: uniforms.uNear,
    uFar: uniforms.uFar,
    uHasDepth: uniforms.uHasDepth,
  };
  const lineMat = new THREE.ShaderMaterial({
    uniforms: lineUniforms,
    vertexShader: `
      varying float vEyeDepth;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vEyeDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uOpacity;
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uNear;
      uniform float uFar;
      uniform float uHasDepth;
      varying float vEyeDepth;
      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
      }
      void main() {
        if (uOpacity <= 0.004 || vEyeDepth <= 0.1) discard;
        if (uHasDepth > 0.5) {
          vec2 suv = clamp(gl_FragCoord.xy / max(uResolution, vec2(1.0)), vec2(0.001), vec2(0.999));
          float sceneLin = linearizeDepth(texture2D(uSceneDepth, suv).r);
          if (vEyeDepth > sceneLin + 0.10) discard;
        }
        gl_FragColor = vec4(0.74, 0.84, 0.96, uOpacity);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.frustumCulled = false;
  lines.userData.noRefr = true;
  snowScene.add(lines);

  return { points, uniforms, geometry, count, base, lines, lineMat, lineUniforms, lineGeo, spindrift, driftUniforms };
}

function makeGlowTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.25, "rgba(240,248,255,0.55)");
  g.addColorStop(1, "rgba(230,244,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function buildBreath(THREE, camera) {
  const count = 26;
  const positions = new Float32Array(count * 3);
  const rng = (() => {
    let s = 8866;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  })();
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rng() - 0.5) * 0.5;
    positions[i * 3 + 1] = (rng() - 0.5) * 0.2;
    positions[i * 3 + 2] = -1.2 - rng() * 0.7;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xe8f4ff,
    size: 0.16,
    map: makeGlowTexture(THREE),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geometry, material);
  points.visible = false;
  camera.add(points);
  return { points, material, start: -10 };
}

// ── 任务三：奇幻电影级写实圣诞老人与 6 只多关节奔跑驯鹿雕花雪橇（冷月轮廓边光 + 车灯暖光自着色 + 欧式曲面雪橇 + 写实解剖驯鹿）──
function buildSantaSleigh(THREE, scene, heroAssets = null) {
  const root = new THREE.Group();
  root.name = "sky-santa-sleigh";
  root.visible = false;
  root.userData.noRefr = true;
  const procGroup = new THREE.Group();
  procGroup.name = "sleigh-procedural";
  root.add(procGroup);
  const glbGroup = new THREE.Group();
  glbGroup.name = "sleigh-glb-hero";
  glbGroup.visible = false;
  root.add(glbGroup);

  const skyLitOpacityUniform = { value: 0.98 };
  const skyLitVert = `
    varying vec3 vWPos;
    varying vec3 vWNorm;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWPos = wp.xyz;
      vWNorm = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const skyLitFrag = `
    precision highp float;
    uniform vec3 uColor;
    uniform float uSpec;
    uniform float uWarm;
    uniform float uOpacity;
    varying vec3 vWPos;
    varying vec3 vWNorm;
    void main() {
      vec3 N = normalize(vWNorm);
      vec3 V = normalize(cameraPosition - vWPos);
      // 电影级夜空冷月主光 + 车头防风马灯暖琥珀补光 + 冷银蓝轮廓边光 (Rim Light)
      vec3 moonDir = normalize(vec3(-0.35, 0.72, 0.60));
      vec3 warmDir = normalize(vec3(0.55, 0.25, 0.75));
      float ndlM = max(dot(N, moonDir), 0.0);
      float ndlW = max(dot(N, warmDir), 0.0);
      float wrapM = ndlM * 0.62 + 0.38;
      vec3 col = uColor * (vec3(0.32, 0.40, 0.56) * wrapM + vec3(0.76, 0.86, 1.0) * ndlM * 0.52);
      col += uColor * vec3(1.12, 0.72, 0.34) * ndlW * (0.28 + uWarm * 0.38);
      // 高光与柔和月光轮廓边光，勾勒鹿角、绒毛与锻金卷草细节
      vec3 H = normalize(moonDir + V);
      float spec = pow(max(dot(N, H), 0.0), mix(14.0, 46.0, uSpec)) * uSpec * 0.75;
      float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
      col += vec3(0.58, 0.80, 1.0) * rim * 0.42 + vec3(1.0, 0.86, 0.62) * spec;
      gl_FragColor = vec4(col, uOpacity);
    }
  `;
  const makeSkyLitMat = (hex, spec = 0.25, warm = 0.4) => new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uSpec: { value: spec },
      uWarm: { value: warm },
      uOpacity: skyLitOpacityUniform,
    },
    vertexShader: skyLitVert,
    fragmentShader: skyLitFrag,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    fog: false,
  });

  const makeSkyGlowMat = (hex, opacity = 0.96, additive = false) => new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity,
    depthTest: true,
    depthWrite: !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: !additive,
    fog: false,
  });

  const sleighRedMat = makeSkyLitMat(0x8e1620, 0.68, 0.65);  // 深红暗木烤漆车厢
  const sleighTrimMat = makeSkyLitMat(0x521018, 0.45, 0.4);
  const sleighGoldMat = makeSkyLitMat(0xdeb254, 0.92, 0.75); // 锻金铸铁卷草滑轨与雕花
  const santaRedMat = makeSkyLitMat(0xb81c26, 0.22, 0.55);   // 深绯红厚重天鹅绒大衣
  const santaWhiteMat = makeSkyLitMat(0xf7efe0, 0.14, 0.45); // 暖白毛皮滚边与银白胡须
  const santaFaceMat = makeSkyLitMat(0xf0be9a, 0.18, 0.60);
  const leatherDarkMat = makeSkyLitMat(0x2d1b12, 0.42, 0.35); // 深棕皮手套与皮带
  const harnessRedMat = makeSkyLitMat(0x7c1820, 0.46, 0.45);  // 深红皮革挽具
  const sackMat = makeSkyLitMat(0x8a643c, 0.12, 0.45);        // 厚实麻布礼物袋
  const deerCoatMat = makeSkyLitMat(0x8d5d3b, 0.22, 0.45);    // 写实棕褐驯鹿毛皮
  const deerNeckMat = makeSkyLitMat(0xc8ad8c, 0.18, 0.45);    // 颈胸与腹部浅奶棕毛
  const hoofMat = makeSkyLitMat(0x221b18, 0.45, 0.2);
  const antlerMat = makeSkyLitMat(0xdecba8, 0.32, 0.4);       // 写实骨色分叉鹿角
  const lanternCoreMat = makeSkyGlowMat(0xffe698, 0.98, true);
  const lanternHaloMat = makeSkyGlowMat(0xffb848, 0.40, true);
  const reinMat = new THREE.LineBasicMaterial({
    color: 0x8c1c24, // 深红复古皮革缰绳
    transparent: true,
    opacity: 0.85,
    depthTest: true,
    depthWrite: false,
    fog: false,
  });

  // P0 合批辅助：将刚体容器内同材质的直接子 Mesh 烘焙局部变换并合批为单 Draw Call（不动子 Group 骨骼节点）
  function batchStaticGroup(container) {
    container.updateMatrixWorld(true);
    const byMat = new Map();
    const toRemove = [];
    for (let i = 0; i < container.children.length; i++) {
      const ch = container.children[i];
      if (!ch.isMesh || !ch.geometry || !ch.material || Array.isArray(ch.material)) continue;
      ch.updateMatrix();
      const g = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone();
      g.applyMatrix4(ch.matrix);
      if (!g.attributes.normal) g.computeVertexNormals();
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal') g.deleteAttribute(attrName);
      }
      let arr = byMat.get(ch.material);
      if (!arr) { arr = []; byMat.set(ch.material, arr); }
      arr.push(g);
      toRemove.push(ch);
    }
    if (toRemove.length <= byMat.size) {
      for (const arr of byMat.values()) for (const g of arr) g.dispose();
      return;
    }
    for (const ch of toRemove) {
      container.remove(ch);
      ch.geometry?.dispose?.();
    }
    for (const [mat, geos] of byMat.entries()) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (geos.length > 1) for (const g of geos) g.dispose();
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.userData.noRefr = true;
      container.add(m);
    }
  }

  // 1. 古典欧式锻金卷草雪橇（流线型曲线侧板 ExtrudeGeometry + 双卷草滑轨 + 防风马灯 + 麻布礼物袋）
  const sleigh = new THREE.Group();
  const addPart = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parentObj = sleigh) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parentObj.add(m);
    return m;
  };

  // 左右锻金卷草双撬板（前卷草昂扬 + 后卷尾 + 雕花斜撑柱）
  for (const sz of [-0.72, 0.72]) {
    const runnerPts = [
      new THREE.Vector3(-2.65, -0.34, sz),
      new THREE.Vector3(-2.35, -0.60, sz),
      new THREE.Vector3(0.95, -0.60, sz),
      new THREE.Vector3(2.15, -0.34, sz),
      new THREE.Vector3(2.68, 0.18, sz),
      new THREE.Vector3(2.38, 0.66, sz),
      new THREE.Vector3(1.94, 0.56, sz),
    ];
    const rCurve = new THREE.CatmullRomCurve3(runnerPts);
    sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 28, 0.082, 8, false), sleighGoldMat));
    // 三组优雅弯弧支架撑起车厢
    for (const [sx0, sx1] of [[-1.55, -1.35], [-0.15, -0.05], [1.18, 1.05]]) {
      const strutCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx0, -0.58, sz),
        new THREE.Vector3((sx0 + sx1) * 0.5, -0.26, sz * 0.94),
        new THREE.Vector3(sx1, 0.14, sz * 0.90),
      ]);
      sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 10, 0.052, 6, false), sleighGoldMat));
    }
    // 车头两侧精致古典防风铁艺马灯（铁艺灯笼四柱骨架 + 暖金透光灯芯 + 克制微晕，告别扁平大黄饼）
    const lanX = 1.62, lanY = 0.98, lanZ = sz * 1.16;
    addPart(new THREE.CylinderGeometry(0.11, 0.09, 0.28, 10), lanternCoreMat, lanX, lanY, lanZ);
    addPart(new THREE.SphereGeometry(0.28, 10, 8), lanternHaloMat, lanX, lanY, lanZ);
    addPart(new THREE.ConeGeometry(0.20, 0.17, 10), leatherDarkMat, lanX, lanY + 0.21, lanZ);
    addPart(new THREE.CylinderGeometry(0.16, 0.18, 0.07, 10), leatherDarkMat, lanX, lanY - 0.18, lanZ);
    for (let p = 0; p < 4; p++) {
      const pa = (p / 4) * Math.PI * 2 + Math.PI / 4;
      addPart(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), sleighGoldMat, lanX + Math.cos(pa) * 0.13, lanY, lanZ + Math.sin(pa) * 0.13);
    }
  }

  // 古典欧式天鹅曲线车厢两侧板（ExtrudeGeometry 优雅弧线）
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-1.95, 0.04);
  sideShape.lineTo(1.38, 0.04);
  sideShape.quadraticCurveTo(1.88, 0.16, 1.72, 0.78);
  sideShape.quadraticCurveTo(1.36, 1.08, 1.04, 0.76);
  sideShape.quadraticCurveTo(0.45, 0.56, -0.42, 0.88);
  sideShape.quadraticCurveTo(-1.35, 1.46, -2.06, 1.38);
  sideShape.quadraticCurveTo(-2.30, 0.96, -1.95, 0.04);
  const sideGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2,
  });
  sideGeo.translate(0, 0, -0.06);
  addPart(sideGeo, sleighRedMat, 0, 0, -0.66);
  addPart(sideGeo, sleighRedMat, 0, 0, 0.66);
  // 侧板顶部鎏金弧线装饰边条
  for (const sz of [-0.71, 0.71]) {
    const rimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.06, 1.38, sz),
      new THREE.Vector3(-1.12, 1.18, sz),
      new THREE.Vector3(-0.22, 0.78, sz),
      new THREE.Vector3(0.86, 0.72, sz),
      new THREE.Vector3(1.68, 0.84, sz),
    ]);
    sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 22, 0.056, 7, false), sleighGoldMat));
  }
  // 车底、前弧挡板、高雅靠背与暗金车座
  addPart(new THREE.BoxGeometry(3.25, 0.18, 1.32), sleighTrimMat, -0.26, 0.10, 0);
  addPart(new THREE.BoxGeometry(0.18, 0.86, 1.32), sleighRedMat, 1.54, 0.46, 0, 0, 0, -0.34);
  addPart(new THREE.BoxGeometry(0.22, 1.38, 1.34), sleighRedMat, -1.94, 0.72, 0, 0, 0, 0.24);
  addPart(new THREE.BoxGeometry(0.82, 0.24, 1.24), sleighTrimMat, 0.06, 0.56, 0);

  // 质感饱满的粗麻布礼物袋（前移避开尾迹遮挡 + 深棕捆绳 + 鼓囊褶皱 + 彩盒露角）
  const sack = addPart(new THREE.SphereGeometry(0.94, 14, 12), sackMat, -1.08, 1.24, 0);
  sack.scale.set(1.08, 1.18, 0.94);
  addPart(new THREE.SphereGeometry(0.56, 12, 10), sackMat, -1.36, 1.42, 0.28);
  addPart(new THREE.TorusGeometry(0.46, 0.075, 8, 16), leatherDarkMat, -1.04, 1.88, 0, Math.PI / 2, 0, 0);
  addPart(new THREE.ConeGeometry(0.52, 0.42, 10), sackMat, -1.04, 2.08, 0, 0, 0, Math.PI);
  addPart(new THREE.BoxGeometry(0.50, 0.46, 0.50), sleighGoldMat, -1.38, 1.90, 0.42, 0.2, 0.4, 0.15);
  addPart(new THREE.BoxGeometry(0.46, 0.44, 0.46), santaRedMat, -0.78, 1.94, -0.34, -0.15, 0.3, -0.2);

  // 写实成人比例圣诞老人（放大清晰度 + 脸颊/胡须/毛领色调分层 + 肩肘协同招手）
  const santaGroup = new THREE.Group();
  santaGroup.position.set(0.34, 0.92, 0);
  santaGroup.scale.setScalar(1.34);
  // 宽厚双肩与微鼓红大衣躯干
  const torso = addPart(new THREE.CapsuleGeometry(0.50, 0.74, 10, 16), santaRedMat, 0, 0.68, 0, 0, 0, 0, santaGroup);
  torso.scale.set(0.95, 1.0, 1.12);
  addPart(new THREE.CylinderGeometry(0.58, 0.66, 0.24, 14), santaWhiteMat, 0, 0.14, 0, 0, 0, 0, santaGroup);
  addPart(new THREE.BoxGeometry(0.18, 1.12, 0.20), santaWhiteMat, 0.45, 0.66, 0, 0, 0, 0, santaGroup);
  // 宽大毛皮披肩领口
  const furCape = addPart(new THREE.TorusGeometry(0.42, 0.14, 9, 18), santaWhiteMat, 0, 1.18, 0, Math.PI / 2, 0, 0, santaGroup);
  furCape.scale.set(1.0, 1.18, 0.88);
  // 黑色皮带 + 黄铜方扣
  addPart(new THREE.CylinderGeometry(0.54, 0.56, 0.16, 14), leatherDarkMat, 0, 0.54, 0, 0, 0, 0, santaGroup);
  addPart(new THREE.BoxGeometry(0.24, 0.24, 0.20), sleighGoldMat, 0.52, 0.54, 0, 0, 0, 0, santaGroup);

  // 左臂（深棕皮手套自然前伸紧握缰绳）
  addPart(new THREE.CapsuleGeometry(0.14, 0.44, 7, 10), santaRedMat, 0.26, 0.96, -0.52, 0.20, 0, -0.82, santaGroup);
  addPart(new THREE.CapsuleGeometry(0.12, 0.36, 7, 10), santaRedMat, 0.66, 0.76, -0.50, 0.15, 0, -1.25, santaGroup);
  addPart(new THREE.TorusGeometry(0.13, 0.045, 7, 12), santaWhiteMat, 0.86, 0.68, -0.48, 0, Math.PI / 2, 0, santaGroup);
  addPart(new THREE.SphereGeometry(0.14, 9, 8), leatherDarkMat, 0.98, 0.66, -0.48, 0, 0, 0, santaGroup);

  // 头部与自然垂顺银白大胡须 + 微皱后垂红毛皮帽（望远镜中自然侧头微笑致意）
  const santaHeadPivot = new THREE.Group();
  santaHeadPivot.position.set(0.04, 1.48, 0);
  const sHead = addPart(new THREE.SphereGeometry(0.36, 14, 12), santaFaceMat, 0, 0.04, 0, 0, 0, 0, santaHeadPivot);
  sHead.scale.set(1.04, 1.08, 0.96);
  // 鼻梁与温和微笑表情
  addPart(new THREE.SphereGeometry(0.075, 8, 6), santaFaceMat, 0.36, 0.03, 0, 0, 0, 0, santaHeadPivot);
  for (const sz of [-0.11, 0.11]) {
    addPart(new THREE.SphereGeometry(0.035, 7, 6), leatherDarkMat, 0.32, 0.12, sz, 0, 0, 0, santaHeadPivot);
    addPart(new THREE.CapsuleGeometry(0.035, 0.09, 5, 8), santaWhiteMat, 0.33, 0.20, sz, Math.PI / 2, 0, 0, santaHeadPivot);
  }
  // 丰盈层次化银白大胡须（唇上八字胡 + 胸前自然波浪垂髯 + 鬓角白发）
  for (const sz of [-0.14, 0.14]) {
    const must = addPart(new THREE.CapsuleGeometry(0.065, 0.16, 6, 8), santaWhiteMat, 0.34, -0.04, sz, 0.45 * Math.sign(sz), 0, 0.18, santaHeadPivot);
    must.rotation.x = Math.PI / 2 + sz * 1.4;
  }
  const beardMain = addPart(new THREE.SphereGeometry(0.34, 12, 10), santaWhiteMat, 0.24, -0.22, 0, 0, 0, 0, santaHeadPivot);
  beardMain.scale.set(0.95, 1.28, 1.05);
  const beardTip = addPart(new THREE.ConeGeometry(0.28, 0.56, 12), santaWhiteMat, 0.28, -0.54, 0, 0, 0, Math.PI + 0.10, santaHeadPivot);
  beardTip.scale.set(0.85, 1.0, 1.12);
  // 微皱后垂红毛皮帽（分段自然下垂）
  addPart(new THREE.TorusGeometry(0.35, 0.11, 9, 18), santaWhiteMat, 0, 0.28, 0, Math.PI / 2, 0, 0, santaHeadPivot);
  const hatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, 0.34, 0),
    new THREE.Vector3(-0.18, 0.72, 0.02),
    new THREE.Vector3(-0.56, 0.90, 0.04),
    new THREE.Vector3(-0.84, 0.68, 0.06),
  ]);
  // 渐缩圆锥帽筒 + 垂坠帽尾白绒球
  addPart(new THREE.ConeGeometry(0.34, 0.74, 12), santaRedMat, -0.18, 0.64, 0, 0, 0, 0.48, santaHeadPivot);
  sleigh.add; // noop guard
  santaHeadPivot.add(new THREE.Mesh(new THREE.TubeGeometry(hatCurve, 12, 0.11, 8, false), santaRedMat));
  addPart(new THREE.SphereGeometry(0.15, 10, 8), santaWhiteMat, -0.86, 0.64, 0.06, 0, 0, 0, santaHeadPivot);
  santaGroup.add(santaHeadPivot);

  // 右臂双关节骨骼（肩关节 santaRightArm + 肘关节 santaRightElbow，挥手时舒展自然！）
  const santaRightArm = new THREE.Group();
  santaRightArm.name = "santaRightArm";
  santaRightArm.position.set(0.06, 1.14, 0.52);
  addPart(new THREE.CapsuleGeometry(0.15, 0.42, 7, 10), santaRedMat, 0, 0.26, 0, 0, 0, 0, santaRightArm);
  const santaRightElbow = new THREE.Group();
  santaRightElbow.position.set(0, 0.52, 0);
  addPart(new THREE.CapsuleGeometry(0.13, 0.40, 7, 10), santaRedMat, 0, 0.24, 0, 0, 0, 0, santaRightElbow);
  addPart(new THREE.TorusGeometry(0.15, 0.055, 8, 14), santaWhiteMat, 0, 0.48, 0, Math.PI / 2, 0, 0, santaRightElbow);
  const rGlove = addPart(new THREE.SphereGeometry(0.16, 10, 8), leatherDarkMat, 0, 0.62, 0, 0, 0, 0, santaRightElbow);
  rGlove.scale.set(0.92, 1.18, 0.72);
  santaRightArm.add(santaRightElbow);
  santaRightArm.rotation.set(0.24, 0, -0.32);
  santaGroup.add(santaRightArm);

  sleigh.add(santaGroup);
  batchStaticGroup(santaRightElbow);
  batchStaticGroup(santaRightArm);
  batchStaticGroup(santaHeadPivot);
  batchStaticGroup(santaGroup);
  batchStaticGroup(sleigh);
  procGroup.add(sleigh);

  // 2. 写实解剖级 6 只成双奔跑驯鹿编队（分段流线躯干 + 真实多分支树枝鹿角 + 大腿/小腿/蹄部双关节凌空跨步！）
  const sharedThighGeo = new THREE.CylinderGeometry(0.095, 0.068, 0.52, 8);
  const sharedShinGeo = new THREE.CylinderGeometry(0.056, 0.042, 0.50, 7);
  const sharedHoofGeo = new THREE.CylinderGeometry(0.046, 0.058, 0.11, 7);
  const deerRigs = [];
  const rudolphMats = [];
  const makeRealisticDeer = (x, y, z, phase, isRudolph) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    // 肌肉流线躯干（饱满胸腔 + 收腰腹 + 圆润臀部）
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), deerCoatMat);
    chest.scale.set(1.25, 0.96, 0.80);
    chest.position.set(0.36, 0.06, 0);
    g.add(chest);
    const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.96, 8, 12), deerCoatMat);
    waist.rotation.z = Math.PI / 2;
    waist.position.set(-0.06, 0.02, 0);
    g.add(waist);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), deerCoatMat);
    rump.scale.set(1.18, 0.95, 0.78);
    rump.position.set(-0.56, 0.05, 0);
    g.add(rump);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), deerNeckMat);
    belly.scale.set(2.3, 0.56, 0.78);
    belly.position.set(-0.04, -0.18, 0);
    g.add(belly);
    // 翘起的白尾
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 7), santaWhiteMat);
    tail.position.set(-0.98, 0.24, 0);
    tail.rotation.z = 0.85;
    g.add(tail);

    // 深红皮革挽具 + 胸前黄铜铃铛串
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 7, 16), harnessRedMat);
    collar.position.set(0.62, 0.14, 0);
    collar.rotation.y = Math.PI / 2;
    collar.rotation.x = 0.24;
    g.add(collar);
    const saddleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.042, 6, 16), harnessRedMat);
    saddleStrap.position.set(0.02, 0.02, 0);
    saddleStrap.rotation.y = Math.PI / 2;
    g.add(saddleStrap);
    for (let b = -1; b <= 1; b++) {
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), sleighGoldMat);
      bell.position.set(0.76, -0.02 + Math.abs(b) * 0.08, b * 0.18);
      g.add(bell);
    }

    // 修长优雅的分节脖颈与微昂鹿首
    const neckGrp = new THREE.Group();
    neckGrp.position.set(0.66, 0.18, 0);
    const neckLower = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.30, 0.68, 10), deerNeckMat);
    neckLower.position.set(0.16, 0.30, 0);
    neckLower.rotation.z = -0.46;
    neckGrp.add(neckLower);
    const neckUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.48, 10), deerCoatMat);
    neckUpper.position.set(0.36, 0.68, 0);
    neckUpper.rotation.z = -0.28;
    neckGrp.add(neckUpper);
    // 写实鹿首与修长吻部 + 双耳
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), deerCoatMat);
    cranium.scale.set(1.22, 0.96, 0.84);
    cranium.position.set(0.52, 0.96, 0);
    neckGrp.add(cranium);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.145, 0.46, 9), deerNeckMat);
    snout.rotation.z = Math.PI / 2 + 0.18;
    snout.position.set(0.78, 0.90, 0);
    neckGrp.add(snout);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.26, 6), deerCoatMat);
      ear.position.set(0.38, 1.12, s * 0.16);
      ear.rotation.set(s * 0.55, 0, 0.52);
      neckGrp.add(ear);
      // 写实多分支树枝状对称鹿角（主弓向后上伸展 + 眉枝 + 3 根尖叉）
      const beamCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.46, 1.10, s * 0.10),
        new THREE.Vector3(0.34, 1.44, s * 0.26),
        new THREE.Vector3(0.42, 1.82, s * 0.38),
        new THREE.Vector3(0.68, 2.04, s * 0.34),
      ]);
      neckGrp.add(new THREE.Mesh(new THREE.TubeGeometry(beamCurve, 12, 0.036, 6, false), antlerMat));
      // 眉枝（向前伸出）
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.42, 1.24, s * 0.17),
        new THREE.Vector3(0.74, 1.38, s * 0.20),
        new THREE.Vector3(0.92, 1.50, s * 0.14),
      ]);
      neckGrp.add(new THREE.Mesh(new THREE.TubeGeometry(browCurve, 7, 0.026, 5, false), antlerMat));
      // 中叉 & 顶叉
      for (const [bx, by, bz, tx, ty, tz] of [
        [0.37, 1.56, s * 0.31, 0.62, 1.86, s * 0.46],
        [0.44, 1.78, s * 0.38, 0.40, 2.12, s * 0.48],
      ]) {
        const tineCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(bx, by, bz),
          new THREE.Vector3(tx, ty, tz),
        ]);
        neckGrp.add(new THREE.Mesh(new THREE.TubeGeometry(tineCurve, 4, 0.022, 5, false), antlerMat));
      }
    }
    if (isRudolph) {
      // 自然克制的温暖微红鲁道夫鼻尖（告别大红樱桃感）
      const noseMat = makeSkyGlowMat(0xff4c3b, 0.92, true);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 9, 8), noseMat);
      nose.position.set(1.02, 0.88, 0);
      neckGrp.add(nose);
      const noseGlowMat = makeSkyGlowMat(0xff6b52, 0.24, true);
      const noseGlow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), noseGlowMat);
      noseGlow.position.set(1.02, 0.88, 0);
      neckGrp.add(noseGlow);
      rudolphMats.push(noseMat, noseGlowMat);
    }
    g.add(neckGrp);

    // 四肢双关节骨骼（大腿 upper + 膝盖小腿 lower + 黑色蹄部），凌空飞奔极其生动！
    const limbs = [];
    const limbSpecs = [
      { name: "fl", x: 0.46, y: -0.12, z: 0.20, isFront: true, off: 0.0 },
      { name: "fr", x: 0.46, y: -0.12, z: -0.20, isFront: true, off: 0.42 },
      { name: "bl", x: -0.56, y: -0.10, z: 0.20, isFront: false, off: Math.PI + 0.15 },
      { name: "br", x: -0.56, y: -0.10, z: -0.20, isFront: false, off: Math.PI + 0.55 },
    ];
    for (const ls of limbSpecs) {
      const upper = new THREE.Group();
      upper.position.set(ls.x, ls.y, ls.z);
      const thigh = new THREE.Mesh(sharedThighGeo, deerCoatMat);
      thigh.position.y = -0.24;
      upper.add(thigh);
      const lower = new THREE.Group();
      lower.position.set(0, -0.48, 0);
      const shin = new THREE.Mesh(sharedShinGeo, deerCoatMat);
      shin.position.y = -0.24;
      lower.add(shin);
      const hoof = new THREE.Mesh(sharedHoofGeo, hoofMat);
      hoof.position.y = -0.51;
      lower.add(hoof);
      upper.add(lower);
      g.add(upper);
      limbs.push({ upper, lower, isFront: ls.isFront, off: ls.off });
    }
    batchStaticGroup(neckGrp);
    batchStaticGroup(g);
    procGroup.add(g);
    deerRigs.push({ group: g, neckGrp, limbs, phase, baseY: y });
    return g;
  };
  // 6 只驯鹿大幅错相，每一只都有独立灵动的凌空跃步姿态（绝不齐步雷同）
  const rowPhases = [0.0, 2.05, 4.15];
  for (let row = 0; row < 3; row++) {
    const rx = 5.0 + row * 3.75;
    const ry = 0.24 + row * 0.30;
    makeRealisticDeer(rx, ry, -0.96, rowPhases[row], row === 2);
    makeRealisticDeer(rx, ry, 0.96, rowPhases[row] + 1.12, false);
  }

  // 干净利落的双侧深棕皮革缰绳（沿鹿背弧线平滑自然垂坠，不杂乱穿插）
  for (const sz of [-0.92, 0.92]) {
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.38, 1.56, sz * 0.35),
      new THREE.Vector3(3.25, 0.96, sz * 0.85),
      new THREE.Vector3(5.60, 0.56, sz),
      new THREE.Vector3(9.35, 0.86, sz),
      new THREE.Vector3(13.10, 1.16, sz),
    ]);
    const rGeo = new THREE.BufferGeometry().setFromPoints(rCurve.getPoints(28));
    procGroup.add(new THREE.Line(rGeo, reinMat));
  }

  // Phase 3 / Batch 2 v3: 绑定巴洛克雕花红金圣诞老人 + 6 只奔跑驯鹿雪橇 Hero GLB（独立挥手右臂 + 3 排驯鹿错相凌空奔腾 + 双车头暖灯 + 鲁道夫发光红鼻）
  const glbMaterials = [];
  let glbWaveArm = null;
  const glbReindeerPairs = [];
  let mountedSleighSrcRoot = null;
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("santa_sleigh", {
      proceduralGroup: procGroup,
      glbGroup,
      attachRoot: false,
      onLoaded: (glbRoot, meta) => {
        if (!glbRoot || mountedSleighSrcRoot === glbRoot) return;
        mountedSleighSrcRoot = glbRoot;
        glbGroup.clear();
        glbMaterials.length = 0;
        glbReindeerPairs.length = 0;
        glbWaveArm = null;
        const wrap = new THREE.Group();
        wrap.name = "santa-sleigh-v3-rig";
        wrap.position.x = 1.4;
        glbGroup.add(wrap);

        const hullSrc = glbRoot.getObjectByName("Sleigh_Hull_And_Santa");
        const armSrc = glbRoot.getObjectByName("Santa_Wave_Arm");
        const lanSrc = glbRoot.getObjectByName("Sleigh_Lanterns_Glow");
        const rudSrc = glbRoot.getObjectByName("Rudolph_Nose_Glow");

        if (hullSrc) {
          wrap.add(hullSrc.clone(true));
          if (lanSrc) wrap.add(lanSrc.clone(true));
          if (armSrc) {
            const armPart = armSrc.clone(true);
            const ap = Array.isArray(meta?.armPivot) ? meta.armPivot : [-0.76, 1.88, 0.38];
            const armPivotGrp = new THREE.Group();
            armPivotGrp.name = "santa-glb-wave-arm";
            armPivotGrp.position.set(ap[0], ap[1], ap[2]);
            armPart.position.set(0, 0, 0);
            armPivotGrp.add(armPart);
            wrap.add(armPivotGrp);
            glbWaveArm = armPivotGrp;
          }
          const pairPivots = Array.isArray(meta?.pairPivots)
            ? meta.pairPivots
            : [[3.55, 1.18, 0], [6.85, 1.38, 0], [10.15, 1.56, 0]];
          for (let pi = 0; pi < 3; pi++) {
            const pSrc = glbRoot.getObjectByName(`Reindeer_Pair_${pi}`);
            if (!pSrc) continue;
            const pPart = pSrc.clone(true);
            const pp = pairPivots[pi] || [3.55 + pi * 3.3, 1.18 + pi * 0.19, 0];
            const pairPivot = new THREE.Group();
            pairPivot.name = `reindeer-glb-pair-${pi}`;
            pairPivot.position.set(pp[0], pp[1], pp[2]);
            pPart.position.set(0, 0, 0);
            pairPivot.add(pPart);
            if (pi === 2 && rudSrc) {
              const rudNose = rudSrc.clone(true);
              rudNose.position.set(0, 0, 0);
              pairPivot.add(rudNose);
              // 同步叠加鲁道夫柔和红鼻星芒光晕
              const rHalo = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), makeSkyGlowMat(0xff4c3b, 0.88, true));
              const rnGlobal = Array.isArray(meta?.rudolphNosePos) ? meta.rudolphNosePos : [12.1, 2.65, 0.88];
              rHalo.position.set(rnGlobal[0] - pp[0], rnGlobal[1] - pp[1], rnGlobal[2] - pp[2]);
              pairPivot.add(rHalo);
              rudolphMats.push(rHalo.material);
            }
            wrap.add(pairPivot);
            glbReindeerPairs.push({ group: pairPivot, baseY: pp[1], phase: pi * 2.05 });
          }
          // 车头双锻铁马灯暖光柔晕
          const lPos = Array.isArray(meta?.lanternPositions) ? meta.lanternPositions : [[0.78, 1.48, 1.04], [0.78, 1.48, -1.04]];
          for (const lp of lPos) {
            const lm = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), lanternHaloMat);
            lm.position.set(lp[0], lp[1], lp[2]);
            wrap.add(lm);
          }
        } else {
          // 兼容旧单网格雪橇回退
          const fallback = glbRoot.clone(true);
          fallback.position.x += 2.6;
          wrap.add(fallback);
        }

        wrap.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) {
            if (m && !glbMaterials.includes(m)) glbMaterials.push(m);
          }
        });
      },
    });
  }

  // 整体尺度 5.6，高空纯净星空与望远镜特写皆恢弘清晰
  root.scale.setScalar(5.6);
  scene.add(root);

  // 3. 丝滑细腻的金色银河星尘尾迹（460 颗细密微星尘 + 柔和暖金星河丝带，绝不出现白色大圆球且严禁遮挡礼物袋）
  const dustN = 460;
  const dustPos = new Float32Array(dustN * 3);
  const dustAge = new Float32Array(dustN);
  const dustSeed = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    dustAge[i] = 99;
    dustSeed[i] = ((i * 73 + 17) % 100) / 100;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("aAge", new THREE.BufferAttribute(dustAge, 1));
  dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(dustSeed, 1));
  const dustUniforms = {
    uOpacity: { value: 0 },
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
  };
  const dustMat = new THREE.ShaderMaterial({
    uniforms: dustUniforms,
    vertexShader: `
      precision highp float;
      attribute float aAge;
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vSeed;
      void main() {
        float life = clamp(1.0 - aAge / 4.8, 0.0, 1.0);
        float tw = 0.65 + 0.35 * sin(uTime * 6.4 + aSeed * 31.0);
        vAlpha = life * pow(life, 0.55) * tw;
        vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((3.8 + aSeed * 6.8) * life * uPixelRatio * (520.0 / max(-mv.z, 28.0)), 0.0, 18.0 * uPixelRatio);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vSeed;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        if (d > 0.5) discard;
        float core = exp(-d * d * 20.0);
        float halo = exp(-d * d * 5.2) * 0.38;
        float crossS = exp(-abs(q.x) * 26.0) * exp(-abs(q.y) * 5.0) + exp(-abs(q.y) * 26.0) * exp(-abs(q.x) * 5.0);
        float glow = core + halo + crossS * 0.85 * step(0.35, vSeed);
        float a = clamp(glow, 0.0, 1.25) * vAlpha * uOpacity;
        if (a < 0.005) discard;
        // 纯正浓郁暖金色银河星尘，在 4.8× 望远镜特写下璀璨金黄不发青白
        vec3 c = mix(vec3(1.0, 0.62, 0.10), vec3(1.0, 0.88, 0.36), smoothstep(0.25, 0.92, core + vSeed * 0.3));
        gl_FragColor = vec4(c * 1.85, a);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.userData.noRefr = true;
  scene.add(dustPoints);

  // 紧随雪橇后方的流动金色星河柔光尾带（强化室外与望远镜内的金色银河尾迹视觉辨识度）
  const ribbonMat = new THREE.ShaderMaterial({
    uniforms: { uTime: dustUniforms.uTime, uOpacity: dustUniforms.uOpacity },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uTime; uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        // vUv.x: 0 = 尾端渐隐, 1 = 紧贴雪橇车尾
        float along = pow(clamp(vUv.x, 0.0, 1.0), 1.65) * smoothstep(1.0, 0.90, vUv.x);
        float wave = sin(vUv.x * 14.0 - uTime * 3.2) * 0.14;
        float across = 1.0 - abs(vUv.y - 0.5 - wave) * 2.0;
        float core = pow(clamp(across, 0.0, 1.0), 2.2);
        float shimmer = 0.78 + 0.22 * sin(vUv.x * 26.0 - uTime * 5.0);
        vec3 col = mix(vec3(1.0, 0.62, 0.12), vec3(1.0, 0.88, 0.38), core * 0.7 + vUv.x * 0.3);
        float a = along * core * shimmer * uOpacity * 0.96;
        if (a < 0.005) discard;
        gl_FragColor = vec4(col * 1.85 * a, a);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const ribbonMesh = new THREE.Mesh(new THREE.PlaneGeometry(42, 4.6, 20, 1), ribbonMat);
  ribbonMesh.position.set(-24.0, 0.35, 0);
  ribbonMesh.userData.noRefr = true;
  root.add(ribbonMesh);

  let dustCursor = 0;
  let dustEmitAcc = 0;
  let overridePhase = null; // 调试抓拍用
  let telescopeMode = false;
  let telescopeU = 0.46;
  let wavingActive = false;
  let waveAmount = 0;
  const PERIOD = 32.0;

  // 高空黄金仰角航线（y = 540~620, z = -380..-405，仰角 ~51°，彻底高出所有雪山最高峰 10° 以上，背景永远是纯净星空+极光！）
  const evalArc = (u) => {
    const x = -320 + u * 640;
    const y = 540 + Math.sin(u * Math.PI) * 80;
    const z = -380 - Math.sin(u * Math.PI) * 25;
    return { x, y, z };
  };

  function seedTrailForU(uCenter) {
    for (let i = 0; i < dustN; i++) {
      const f = i / dustN;
      const u = Math.max(0.01, uCenter - f * 0.34);
      const p = evalArc(u);
      const s = dustSeed[i];
      const ribbonSpread = 3.5 + f * 15.0;
      dustPos[i * 3] = p.x - 22.0 + (s - 0.5) * ribbonSpread;
      dustPos[i * 3 + 1] = p.y - f * 14.0 + Math.sin(i * 2.1) * (2.6 + f * 7.5);
      dustPos[i * 3 + 2] = p.z + Math.cos(i * 1.7) * (2.8 + f * 6.5);
      dustAge[i] = f * 4.4;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.aAge.needsUpdate = true;
  }

  function update(dt, elapsed, nightVis, isIndoor, pixelRatio, scopeActive = false) {
    // 望远镜眺望时强制显示天空圣诞老人与金色尾迹（哪怕此前在木屋内或非深夜）
    const effectiveVis = scopeActive ? Math.max(0.95, nightVis) : nightVis;
    const show = scopeActive || (effectiveVis > 0.05 && !isIndoor);
    root.visible = show;
    dustPoints.visible = show;
    if (!show) return;

    let u;
    if (overridePhase !== null) {
      u = overridePhase;
    } else if (telescopeMode || scopeActive) {
      // 望远镜专属导演航线：放慢巡航速度（在视野正前方 0.38..0.64 优雅巡航）方便放大欣赏招手
      telescopeU += dt * 0.0085;
      if (telescopeU > 0.66) telescopeU = 0.36;
      u = telescopeU;
    } else {
      u = (elapsed % PERIOD) / PERIOD;
    }

    const cur = evalArc(u);
    const nxt = evalArc(Math.min(1, u + 0.008));
    root.position.set(cur.x, cur.y, cur.z);
    const dx = nxt.x - cur.x, dy = nxt.y - cur.y, dz = nxt.z - cur.z;
    const yaw = Math.atan2(-dz, dx);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    root.rotation.set(0, yaw, pitch);

    const edgeFade = scopeActive ? 1.0 : Math.min(1, u / 0.10) * Math.min(1, (1 - u) / 0.10);
    const vis = Math.max(0, edgeFade) * effectiveVis;
    skyLitOpacityUniform.value = 0.99 * vis;
    if (glbGroup.visible) {
      for (let i = 0; i < glbMaterials.length; i++) glbMaterials[i].opacity = 0.99 * vis;
      glbGroup.position.y = Math.sin(elapsed * 4.8) * 0.14;
      glbGroup.rotation.x = Math.sin(elapsed * 3.2) * 0.045 + ((wavingActive || scopeActive) ? -0.10 : 0);
      glbGroup.rotation.z = Math.cos(elapsed * 4.0) * 0.035;
      // 圣诞老人独立右臂向望远镜欢快挥手
      if (glbWaveArm) {
        const wAmp = 0.12 + waveAmount * 0.36;
        glbWaveArm.rotation.z = Math.sin(elapsed * 6.8) * wAmp;
        glbWaveArm.rotation.x = Math.cos(elapsed * 3.4) * (0.06 + waveAmount * 0.12);
      }
      // 3 排 6 只奔跑驯鹿错相凌空起伏与俯仰跃步
      for (let i = 0; i < glbReindeerPairs.length; i++) {
        const rp = glbReindeerPairs[i];
        const gp = elapsed * 5.6 + rp.phase;
        rp.group.position.y = rp.baseY + Math.sin(gp) * 0.24;
        rp.group.rotation.z = Math.cos(gp) * 0.11;
      }
    }
    lanternCoreMat.opacity = 0.98 * vis;
    lanternHaloMat.opacity = (0.38 + 0.12 * Math.sin(elapsed * 6.0)) * vis;
    for (const rm of rudolphMats) rm.opacity = (0.78 + 0.18 * Math.sin(elapsed * 7.5)) * vis;
    reinMat.opacity = 0.64 * vis;
    dustUniforms.uOpacity.value = (wavingActive ? 1.05 : 0.86) * vis;
    dustUniforms.uTime.value = elapsed;
    dustUniforms.uPixelRatio.value = pixelRatio;

    // 仅在程序化雪橇可见时更新其骨骼动画（GLB 加载隐藏 procGroup 后彻底零 CPU 开销）
    const targetWave = (wavingActive || scopeActive) ? 1.0 : 0.15;
    waveAmount += (targetWave - waveAmount) * Math.min(1, dt * 4.5);
    if (procGroup.visible) {
      if (waveAmount > 0.25) {
        santaHeadPivot.rotation.y = -1.28 * waveAmount + Math.sin(elapsed * 2.4) * 0.10 * waveAmount;
        santaHeadPivot.rotation.x = 0.10 * waveAmount;
        santaRightArm.rotation.x = 0.14 * waveAmount;
        santaRightArm.rotation.z = -0.28 * waveAmount + Math.sin(elapsed * 7.6) * 0.42 * waveAmount;
        santaRightElbow.rotation.z = Math.sin(elapsed * 7.6 - 0.55) * 0.48 * waveAmount;
      } else {
        santaHeadPivot.rotation.y = 0;
        santaHeadPivot.rotation.x = 0;
        santaRightArm.rotation.set(0.24, 0, -0.32 + Math.sin(elapsed * 2.5) * 0.08);
        santaRightElbow.rotation.z = 0.18;
      }

      // 6 只驯鹿写实双关节空中凌空跨步（Galloping）周期动画 + 躯干微俯仰起伏
      for (let i = 0; i < deerRigs.length; i++) {
        const dr = deerRigs[i];
        const gPhase = elapsed * 5.8 + dr.phase;
        dr.group.position.y = dr.baseY + Math.sin(gPhase) * 0.22;
        dr.group.rotation.z = Math.cos(gPhase) * 0.08;
        dr.neckGrp.rotation.z = -Math.cos(gPhase) * 0.07;
        for (let j = 0; j < dr.limbs.length; j++) {
          const lb = dr.limbs[j];
          const lp = gPhase + lb.off;
          const swing = Math.sin(lp);
          if (lb.isFront) {
            // 前腿：大幅舒展前伸、收回时小腿自然深屈膝
            lb.upper.rotation.z = swing * 0.95 + 0.16;
            lb.lower.rotation.z = -Math.max(0, -swing) * 1.32 - 0.14;
          } else {
            // 后腿：有力后蹬伸直、前摆时自然收屈
            lb.upper.rotation.z = swing * 0.88 - 0.14;
            lb.lower.rotation.z = Math.max(0, swing) * 1.05 + 0.12;
          }
        }
      }
    }

    // 实时发射华丽金色星尘银河尾迹（招手时额外洒下耀眼星尘）
    if (overridePhase !== null) {
      seedTrailForU(u);
    } else {
      for (let i = 0; i < dustN; i++) {
        if (dustAge[i] < 4.6) {
          dustAge[i] += dt;
          dustPos[i * 3 + 1] -= dt * 1.6;
        }
      }
      const emitStep = (wavingActive || scopeActive) ? 0.016 : 0.025;
      dustEmitAcc += dt;
      while (dustEmitAcc > emitStep) {
        dustEmitAcc -= emitStep;
        const idx = dustCursor;
        dustCursor = (dustCursor + 1) % dustN;
        const s = dustSeed[idx];
        const extraBurst = (wavingActive || scopeActive) ? 14.0 : 5.5;
        dustPos[idx * 3] = cur.x - 10.5 + (s - 0.5) * extraBurst;
        dustPos[idx * 3 + 1] = cur.y + (Math.sin(elapsed * 7.5 + idx) * (wavingActive ? 6.5 : 3.2));
        dustPos[idx * 3 + 2] = cur.z + (Math.cos(elapsed * 5.8 + idx) * (wavingActive ? 8.0 : 4.5));
        dustAge[idx] = 0;
      }
      dustGeo.attributes.position.needsUpdate = true;
      dustGeo.attributes.aAge.needsUpdate = true;
    }
  }

  return {
    root,
    santaRightArm,
    update,
    setTelescopeDirector: (active) => {
      telescopeMode = !!active;
      wavingActive = !!active;
      if (active) {
        // 立刻将雪橇调度至望远镜正前方黄金航道并铺满金色银河尾迹
        telescopeU = 0.48;
        seedTrailForU(telescopeU);
        const cur = evalArc(telescopeU);
        root.position.set(cur.x, cur.y, cur.z);
      }
    },
    setWaving: (active) => { wavingActive = !!active; },
    isWaving: () => wavingActive,
    setOverride: (u) => {
      overridePhase = (typeof u === "number") ? Math.max(0.05, Math.min(0.95, u)) : null;
      if (overridePhase !== null) seedTrailForU(overridePhase);
    },
    getPosition: () => root.position.clone(),
    getArmRotation: () => ({ x: +santaRightArm.rotation.x.toFixed(3), z: +santaRightArm.rotation.z.toFixed(3), waving: wavingActive }),
  };
}

// ── 任务三：高空随机流星雨点缀（4 条复用对象池，0 每帧 GC，depthTest: true）──
function buildShootingStars(THREE, scene) {
  const POOL = 4;
  const group = new THREE.Group();
  group.name = "sky-shooting-stars";
  group.userData.noRefr = true;

  const vert = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const frag = `
    precision highp float;
    uniform float uAlpha;
    varying vec2 vUv;
    void main() {
      // vUv.x: 0 = 细尾端, 1 = 明亮冷白/淡青星头; vUv.y: 0..1 横向宽度
      float along = pow(clamp(vUv.x, 0.0, 1.0), 2.2);
      float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
      float core = pow(clamp(across, 0.0, 1.0), 2.6);
      float headBoost = smoothstep(0.86, 1.0, vUv.x) * 1.5;
      vec3 tailCol = vec3(0.62, 0.88, 1.0);
      vec3 headCol = vec3(1.0, 0.99, 0.92);
      vec3 col = mix(tailCol, headCol, smoothstep(0.55, 0.98, vUv.x)) * (1.45 + headBoost);
      float a = along * core * uAlpha;
      if (a < 0.005) discard;
      gl_FragColor = vec4(col * a, a);
    }
  `;

  let mSeed = 918273;
  const mrnd = () => ((mSeed = (mSeed * 16807) % 2147483647) / 2147483647);

  const stars = [];
  for (let i = 0; i < POOL; i++) {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uAlpha: { value: 0 } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.userData.noRefr = true;
    group.add(mesh);
    stars.push({
      mesh,
      mat,
      active: false,
      age: 0,
      dur: 0.9,
      cooldown: 1.5 + i * 2.4,
      start: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      speed: 280,
      len: 85,
      width: 2.2,
    });
  }
  scene.add(group);

  const tmpPos = new THREE.Vector3();
  const tmpCamDir = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpM4 = new THREE.Matrix4();

  function spawnStar(st, fixedSpec = null) {
    st.active = true;
    st.age = fixedSpec ? fixedSpec.age : 0;
    st.dur = fixedSpec ? fixedSpec.dur : (0.65 + mrnd() * 0.52);
    if (fixedSpec) {
      st.start.set(fixedSpec.sx, fixedSpec.sy, fixedSpec.sz);
      st.dir.set(fixedSpec.dx, fixedSpec.dy, fixedSpec.dz).normalize();
      st.speed = fixedSpec.speed;
      st.len = fixedSpec.len;
      st.width = fixedSpec.width;
    } else {
      // 高仰角星空方位（保证位于山峰之上）
      const az = (mrnd() - 0.5) * 1.9;
      const dist = 1050 + mrnd() * 550;
      const sx = Math.sin(az) * dist;
      const sz = -Math.cos(az) * dist;
      const sy = 560 + mrnd() * 340;
      st.start.set(sx, sy, sz);
      st.dir.set((mrnd() > 0.5 ? 1 : -1) * (0.65 + mrnd() * 0.45), -(0.42 + mrnd() * 0.35), (mrnd() - 0.5) * 0.3).normalize();
      st.speed = 320 + mrnd() * 190;
      st.len = 95 + mrnd() * 75;
      st.width = 2.6 + mrnd() * 1.4;
    }
    st.mesh.visible = true;
  }

  let scopeMeteorTimer = 0;
  function update(dt, nightVis, isIndoor, camera, scopeActive = false, sleighPos = null) {
    const effectiveVis = scopeActive ? Math.max(0.98, nightVis) : nightVis;
    const show = scopeActive || (effectiveVis > 0.06 && !isIndoor);
    group.visible = show;
    if (!show) return;
    if (scopeActive && sleighPos) {
      scopeMeteorTimer -= dt;
      if (scopeMeteorTimer <= 0) {
        scopeMeteorTimer = 2.6;
        triggerTelescopeMeteors(sleighPos);
      }
    }
    for (let i = 0; i < POOL; i++) {
      const st = stars[i];
      if (!st.active) {
        st.cooldown -= dt;
        if (st.cooldown <= 0) spawnStar(st);
        continue;
      }
      st.age += dt;
      if (st.age >= st.dur) {
        st.active = false;
        st.mesh.visible = false;
        st.cooldown = scopeActive ? (1.2 + mrnd() * 1.4) : (4.0 + mrnd() * 5.0);
        continue;
      }
      const p = st.age / st.dur;
      const env = Math.sin(p * Math.PI);
      st.mat.uniforms.uAlpha.value = env * effectiveVis * (scopeActive ? 1.15 : 0.95);
      tmpPos.copy(st.start).addScaledVector(st.dir, st.speed * st.age);
      // 令条带长轴(+X)对齐流星飞行方向，法向始终朝向相机（Billboard Streak）
      tmpFwd.copy(st.dir);
      tmpCamDir.copy(camera.position).sub(tmpPos).normalize();
      tmpSide.crossVectors(tmpCamDir, tmpFwd).normalize();
      tmpUp.crossVectors(tmpFwd, tmpSide).normalize();
      tmpM4.makeBasis(tmpFwd, tmpSide, tmpUp);
      st.mesh.position.copy(tmpPos);
      st.mesh.quaternion.setFromRotationMatrix(tmpM4);
      st.mesh.scale.set(st.len * (0.45 + 0.65 * env), st.width, 1);
    }
  }

  function triggerTelescopeMeteors(sleighPos) {
    // 望远镜 4.6× 视锥内部必定伴随 3 颗璀璨明亮的长尾流星斜划过雪橇后上方与侧上方夜空
    const cx = sleighPos ? sleighPos.x : 0;
    const cy = sleighPos ? sleighPos.y : 620;
    const cz = sleighPos ? sleighPos.z : -405;
    spawnStar(stars[0], { sx: cx - 58, sy: cy + 44, sz: cz - 65, dx: 0.84, dy: -0.42, dz: 0.02, speed: 52, len: 56, width: 4.8, age: 0.35, dur: 2.2 });
    spawnStar(stars[1], { sx: cx + 62, sy: cy + 38, sz: cz - 80, dx: -0.82, dy: -0.44, dz: 0.02, speed: 48, len: 52, width: 4.4, age: 0.42, dur: 2.2 });
    spawnStar(stars[2], { sx: cx - 22, sy: cy - 16, sz: cz - 95, dx: 0.86, dy: -0.34, dz: 0.02, speed: 46, len: 48, width: 4.0, age: 0.25, dur: 2.4 });
  }

  function triggerShowcase() {
    // 调试验收：触发 3 颗斜划雪橇上方纯高空星海的璀璨流星
    spawnStar(stars[0], { sx: -135, sy: 670, sz: -475, dx: 0.82, dy: -0.42, dz: 0.02, speed: 75, len: 86, width: 5.2, age: 0.36, dur: 1.9 });
    spawnStar(stars[1], { sx: 145,  sy: 685, sz: -495, dx: -0.80, dy: -0.44, dz: 0.02, speed: 72, len: 80, width: 4.8, age: 0.40, dur: 1.9 });
    spawnStar(stars[2], { sx: -15,  sy: 715, sz: -515, dx: 0.78, dy: -0.48, dz: 0.02, speed: 68, len: 74, width: 4.4, age: 0.30, dur: 2.0 });
  }

  return { group, update, triggerShowcase, triggerTelescopeMeteors };
}

export function setupSnowValley(ctx) {
  const { THREE, scene, camera, renderer, U, terrainMat, fine, coarse, rig, cabin, keys, site } = ctx;

  const aurora = buildAurora(THREE, scene);
  const santaSleigh = buildSantaSleigh(THREE, scene, ctx.heroAssets || null);
  const shootingStars = buildShootingStars(THREE, scene);
  // 独立 snowScene：渲染于 SSRPass 之后，彻底杜绝飘雪粒子污染河面 SSR 反光
  const snowScene = new THREE.Scene();
  const snow = buildSnow(THREE, snowScene);
  const breath = buildBreath(THREE, camera);

  // ── 分级双通道脚印窗口（移动流畅 512 / 桌面流畅与高画质 1024 / 电影级 1536；预分配复用 scratch 零 GC 卡顿）──
  const TRACK_HALF = 12;
  let activeQualityTier = ctx.initialQualityTier || "high";
  let isMobileSnow = typeof ctx.isMobile === "boolean" ? ctx.isMobile : isMobileValley();
  function resolveTrackRes(tier, mob) {
    if (tier === "cinematic") return 1536;
    if (mob && tier === "performance") return 512;
    return 1024;
  }
  let TRACK_RES = resolveTrackRes(activeQualityTier, isMobileSnow);
  let trackTexel = (TRACK_HALF * 2) / TRACK_RES;
  let trackData = new Uint8Array(TRACK_RES * TRACK_RES * 2);
  let trackScratch = new Uint8Array(TRACK_RES * TRACK_RES * 2);
  let trackTexture = new THREE.DataTexture(trackData, TRACK_RES, TRACK_RES, THREE.RGFormat);
  trackTexture.magFilter = THREE.LinearFilter;
  trackTexture.minFilter = THREE.LinearFilter;
  trackTexture.wrapS = THREE.ClampToEdgeWrapping;
  trackTexture.wrapT = THREE.ClampToEdgeWrapping;
  trackTexture.needsUpdate = true;
  terrainMat.uniforms.uTracks.value = trackTexture;

  function alignToTrackTexel(v) {
    return Math.round(v / trackTexel) * trackTexel;
  }
  function syncTrackUniforms() {
    if (terrainMat.uniforms.uTrackTexel) terrainMat.uniforms.uTrackTexel.value = 1 / TRACK_RES;
    if (terrainMat.uniforms.uTrackDispEnable) {
      terrainMat.uniforms.uTrackDispEnable.value = (isMobileSnow && activeQualityTier === "performance") ? 0.0 : 1.0;
    }
    if (terrainMat.uniforms.uGlintMaxDist) {
      terrainMat.uniforms.uGlintMaxDist.value = activeQualityTier === "cinematic" ? 26.0 : 15.0;
    }
  }
  function applyTrackQuality(tier, mob) {
    if (tier) activeQualityTier = tier;
    if (typeof mob === "boolean") isMobileSnow = mob;
    const nextRes = resolveTrackRes(activeQualityTier, isMobileSnow);
    if (nextRes !== TRACK_RES) {
      const oldRes = TRACK_RES;
      const oldData = trackData;
      const oldTex = trackTexture;
      const nextData = new Uint8Array(nextRes * nextRes * 2);
      if (trackStampCount > 0) {
        const scale = oldRes / nextRes;
        for (let j = 0; j < nextRes; j++) {
          const sj = Math.min(oldRes - 1, Math.floor(j * scale));
          const srcRow = sj * oldRes;
          const dstRow = j * nextRes;
          for (let i = 0; i < nextRes; i++) {
            const si = Math.min(oldRes - 1, Math.floor(i * scale));
            const sIdx = (srcRow + si) * 2;
            const dIdx = (dstRow + i) * 2;
            nextData[dIdx] = oldData[sIdx];
            nextData[dIdx + 1] = oldData[sIdx + 1];
          }
        }
      }
      TRACK_RES = nextRes;
      trackTexel = (TRACK_HALF * 2) / TRACK_RES;
      trackData = nextData;
      trackScratch = new Uint8Array(TRACK_RES * TRACK_RES * 2);
      trackTexture = new THREE.DataTexture(trackData, TRACK_RES, TRACK_RES, THREE.RGFormat);
      trackTexture.magFilter = THREE.LinearFilter;
      trackTexture.minFilter = THREE.LinearFilter;
      trackTexture.wrapS = THREE.ClampToEdgeWrapping;
      trackTexture.wrapT = THREE.ClampToEdgeWrapping;
      trackTexture.needsUpdate = true;
      terrainMat.uniforms.uTracks.value = trackTexture;
      trackCenter.x = alignToTrackTexel(trackCenter.x);
      trackCenter.z = alignToTrackTexel(trackCenter.z);
      updateTrackReg();
      try { oldTex.dispose(); } catch (_) {}
    }
    syncTrackUniforms();
  }

  const trackCenter = { x: alignToTrackTexel(rig.player.x), z: alignToTrackTexel(rig.player.z) };
  let lastTrackX = rig.player.x;
  let lastTrackZ = rig.player.z;
  let lastTrackWorld = { x: rig.player.x, z: rig.player.z };
  let footSide = 1;
  let wasGrounded = true;
  let trackStampCount = 0;
  let trackFadeTimer = 0;
  let trackFadeSlice = 0;
  let trackPassDt = 0;
  let trackRngState = 135792468;
  let narrativeYear = 1;
  let truthRevealed = false;
  let paperIndentCur = 0.0;
  let paperIndentTarget = 0.0;
  syncTrackUniforms();

  function setNarrativeState(opts = {}) {
    if (!opts || typeof opts !== "object") return;
    if (typeof opts.year === "number" && Number.isFinite(opts.year)) {
      const nextYear = Math.max(1, Math.round(opts.year));
      if (nextYear !== narrativeYear && trackStampCount > 0) {
        // 翻年不清空轨迹，仅整体 ×0.52 变淡叠加留存旧年足迹
        for (let i = 0; i < trackData.length; i++) {
          if (trackData[i] > 0) trackData[i] = Math.floor(trackData[i] * 0.52);
        }
        trackTexture.needsUpdate = true;
      }
      narrativeYear = nextYear;
    }
    if (typeof opts.truthRevealed === "boolean") {
      truthRevealed = opts.truthRevealed;
      paperIndentTarget = truthRevealed ? 1.0 : 0.0;
    }
  }

  // ── 统一踏雪音效出口（走 ambient-bgm-audio.js 主 SFX 总线，受音量与静音统一控制，消除双声叠响）──
  function playSnowCrunch(heavy = false) {
    try {
      window.__fsvAudio?.playFootstep?.("snow", !!heavy);
    } catch (_) {}
  }
  window.addEventListener("pointerdown", () => {
    window.__christmas?.audio?.unlock?.();
  }, { passive: true });

  // ── 脚边碎雪飞溅微粒池（复用 36 粒 Points + 柔边圆形雪粉贴图，去除生硬方点）──
  const kickCount = 36;
  const kickPos = new Float32Array(kickCount * 3);
  const kickVel = new Float32Array(kickCount * 3);
  const kickLife = new Float32Array(kickCount);
  let kickCursor = 0;
  const kickGeo = new THREE.BufferGeometry();
  kickGeo.setAttribute("position", new THREE.BufferAttribute(kickPos, 3));
  const kickTex = makeGlowTexture(THREE);
  const kickMat = new THREE.PointsMaterial({
    color: 0xf0f7ff,
    map: kickTex,
    size: 0.088,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.78,
    alphaTest: 0.04,
    depthWrite: false,
  });
  const kickPoints = new THREE.Points(kickGeo, kickMat);
  kickPoints.frustumCulled = false;
  kickPoints.userData.noRefr = true;
  scene.add(kickPoints);

  function spawnStepSnow(wx, wy, wz, dxn, dzn, count = 7) {
    for (let k = 0; k < count; k++) {
      const idx = kickCursor++ % kickCount;
      kickPos[idx * 3] = wx + (Math.random() - 0.5) * 0.16;
      kickPos[idx * 3 + 1] = wy + 0.04;
      kickPos[idx * 3 + 2] = wz + (Math.random() - 0.5) * 0.16;
      kickVel[idx * 3] = -dxn * (0.4 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.6;
      kickVel[idx * 3 + 1] = 0.55 + Math.random() * 0.75;
      kickVel[idx * 3 + 2] = -dzn * (0.4 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.6;
      kickLife[idx] = 0.45 + Math.random() * 0.35;
    }
    kickGeo.attributes.position.needsUpdate = true;
  }

  function updateTrackReg() {
    terrainMat.uniforms.uTrackReg.value.set(trackCenter.x, trackCenter.z, TRACK_HALF);
  }
  function shiftTracks(dx, dz) {
    const sx = Math.round(dx / trackTexel);
    const sz = Math.round(dz / trackTexel);
    if (sx === 0 && sz === 0) return;
    // 复用预分配 trackScratch 双通道 RG 整行块拷贝，消除每次平移的堆分配卡顿
    trackScratch.fill(0);
    const srcX0 = Math.max(0, sx);
    const dstX0 = Math.max(0, -sx);
    const copyW = TRACK_RES - Math.abs(sx);
    if (copyW > 0) {
      for (let j = 0; j < TRACK_RES; j++) {
        const srcJ = j + sz;
        if (srcJ < 0 || srcJ >= TRACK_RES) continue;
        const srcOff = (srcJ * TRACK_RES + srcX0) * 2;
        const dstOff = (j * TRACK_RES + dstX0) * 2;
        trackScratch.set(trackData.subarray(srcOff, srcOff + copyW * 2), dstOff);
      }
    }
    trackData.set(trackScratch);
    trackCenter.x = alignToTrackTexel(trackCenter.x + sx * trackTexel);
    trackCenter.z = alignToTrackTexel(trackCenter.z + sz * trackTexel);
    updateTrackReg();
    trackTexture.needsUpdate = true;
  }
  function stampFootprint(wx, wz, fx, fz, side, scaleBoost = 1.0, playSound = true) {
    const u = (wx - (trackCenter.x - TRACK_HALF)) / (TRACK_HALF * 2);
    const v = (wz - (trackCenter.z - TRACK_HALF)) / (TRACK_HALF * 2);
    if (u < 0.03 || u > 0.97 || v < 0.03 || v > 0.97) return;
    const dirX = fx - lastTrackWorld.x;
    const dirZ = fz - lastTrackWorld.z;
    const len = Math.hypot(dirX, dirZ);
    const baseYaw = len > 0.02 ? Math.atan2(dirZ, dirX) : rig.getYaw();
    // 自然外八偏角（左脚略左偏、右脚略右偏 ~8°）
    const toeOut = baseYaw + side * 0.14;
    const dxn = Math.cos(toeOut);
    const dzn = Math.sin(toeOut);
    const px = -dzn;
    const pz = dxn;
    const spanWorld = 0.27 * scaleBoost;
    const spanPx = Math.max(8, Math.ceil(spanWorld / trackTexel) + 1);
    const ix = Math.round(u * TRACK_RES);
    const iz = Math.round(v * TRACK_RES);
    for (let j = -spanPx; j <= spanPx; j++) {
      for (let i = -spanPx; i <= spanPx; i++) {
        const wxOff = (i * trackTexel) / scaleBoost;
        const wzOff = (j * trackTexel) / scaleBoost;
        const along = wxOff * dxn + wzOff * dzn;
        const across = wxOff * px + wzOff * pz;
        // 精细冬靴鞋底轮廓：宽前掌 + 微收足弓 + 圆润后跟
        const foreR2 = ((along - 0.068) / 0.108) ** 2 + (across / 0.068) ** 2;
        const archR2 = ((along + 0.008) / 0.064) ** 2 + ((across - side * 0.008) / 0.044) ** 2;
        const heelR2 = ((along + 0.095) / 0.068) ** 2 + (across / 0.056) ** 2;
        const r2 = Math.min(foreR2, archR2, heelR2);
        if (r2 > 2.05) continue;
        const x0 = ix + i;
        const z0 = iz + j;
        if (x0 < 0 || z0 < 0 || x0 >= TRACK_RES || z0 >= TRACK_RES) continue;
        const baseIdx = (z0 * TRACK_RES + x0) * 2;
        if (r2 <= 1.0) {
          // R 通道：陡壁平底深靴印（更像真正陷入 20cm 厚粉雪的立体深坑，而非浅碟）
          const falloff = Math.pow(Math.max(0, 1.0 - r2), 0.52);
          const depth = (0.55 + 0.45 * falloff) * falloff * 255 * scaleBoost;
          const vR = trackData[baseIdx] + depth;
          trackData[baseIdx] = vR > 255 ? 255 : vR;
        } else {
          // G 通道：鞋印外圈被挤压推高的厚雪唇边（1.0 < r2 <= 2.05）
          const ringT = 1.0 - Math.abs((r2 - 1.42) / 0.58);
          if (ringT > 0) {
            const vG = trackData[baseIdx + 1] + ringT * ringT * 230 * scaleBoost;
            trackData[baseIdx + 1] = vG > 255 ? 255 : vG;
          }
        }
      }
    }
    trackStampCount++;
    trackTexture.needsUpdate = true;
    const gy = ctx.sample(wx, wz);
    spawnStepSnow(wx, gy, wz, dxn, dzn, scaleBoost > 1.1 ? 14 : 6);
    if (playSound) playSnowCrunch(scaleBoost > 1.1);
  }

  // ── HUD state ─────────────────────────────────────────────────────────────
  const el = {
    phaseTitle: document.getElementById("phase-title"),
    phaseCopy: document.getElementById("phase-copy"),
    clock: document.getElementById("clock"),
    toast: document.getElementById("toast"),
    frost: document.getElementById("frost"),
    fade: document.getElementById("fade"),
    doorHint: document.getElementById("door-hint"),
    uiLayer: document.querySelector(".ui-layer"),
    loading: document.getElementById("load"),
  };

  let toastTimer = 0;
  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.toast.classList.remove("is-visible"), 1800);
  }

  const weather = {
    density: SNOW_MODES.fine.density,
    wind: SNOW_MODES.fine.wind,
    speed: SNOW_MODES.fine.speed,
    size: SNOW_MODES.fine.size,
    opacity: SNOW_MODES.fine.opacity,
    streak: SNOW_MODES.fine.streak,
  };
  let snowMode = "fine";
  let perfSnowScale = 1.0;
  let externalSnowScale = 1.0; // Round 17: 翻天减半 (0.50) 与合书 8s 渐停 (1->0)
  let snowStreaksEnabled = true;
  function setExternalSnowScale(s = 1.0) {
    externalSnowScale = clamp(Number(s), 0.0, 1.0);
    return externalSnowScale;
  }
  function setPerfScale(s, opts = null) {
    perfSnowScale = clamp(s, 0.30, 1.35);
    if (opts && typeof opts === "object") {
      if (typeof opts.maxPointPx === "number" && snow.uniforms.uMaxPointPx) {
        snow.uniforms.uMaxPointPx.value = clamp(opts.maxPointPx, 6.0, 32.0);
      }
      if (typeof opts.maxDriftPx === "number" && snow.driftUniforms?.uMaxDriftPx) {
        snow.driftUniforms.uMaxDriftPx.value = clamp(opts.maxDriftPx, 8.0, 36.0);
      }
      if (typeof opts.streaksEnabled === "boolean") {
        snowStreaksEnabled = opts.streaksEnabled;
        if (snow.lines) snow.lines.visible = snowStreaksEnabled && weather.streak > 0.005;
      }
      if (opts.qualityTier || typeof opts.isMobile === "boolean") {
        applyTrackQuality(opts.qualityTier, opts.isMobile);
      }
    }
  }
  let gust = 0;
  // 严格均分四时段自动循环：每段 30s（20s 静谧停留 + 10s 丝滑正向过渡），一轮 120s（2 分钟），杜绝太阳倒放与忽快忽慢
  const SEG_SECONDS = 30;
  const HOLD_FRAC = 2 / 3;
  const CYCLE_SECONDS = SEG_SECONDS * PHASES.length;
  const DAY_SPAN = 0.5; // updateDayNight 内部以 0.5 为完整 24h 昼夜周期
  function lerpForwardClockT(tFrom, tTo, blend) {
    let delta = tTo - tFrom;
    if (delta < 0) delta += DAY_SPAN;
    return (tFrom + delta * blend) % DAY_SPAN;
  }
  function lerpForwardHours(hFrom, hTo, blend) {
    let delta = hTo - hFrom;
    if (delta < 0) delta += 24;
    return (hFrom + delta * blend) % 24;
  }
  function formatClockHHMM(hours) {
    const totalMin = Math.round((((hours % 24) + 24) % 24) * 60) % 1440;
    const hh = String(Math.floor(totalMin / 60)).padStart(2, "0");
    const mm = String(totalMin % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  let phaseOffset = 0;
  let currentElapsed = 0;
  let manualPhase = -1;
  let autoCycle = true;
  let lastPhaseIndex = 0;
  let snowReverseTimer = 0;
  let auroraBoostTimer = 0;
  {
    const qs = new URLSearchParams(location.search);
    if (qs.has("phase")) {
      const idx = clamp(parseInt(qs.get("phase"), 10) - 1, 0, 3);
      phaseOffset = idx * SEG_SECONDS;
      snowMode = "fine";
    } else if (
      typeof window !== "undefined"
      && (window.__FSV_ART_FLAGS?.uiPaperReduce !== false || window.__story?.isEnabled?.())
    ) {
      // 默认固定雪夜、停时段自动循环；玩家仍可通过底部书签随时手动切换时段或开启循环
      manualPhase = 0;
      autoCycle = false;
      lastPhaseIndex = 0;
    }
  }
  let phaseKey = "";
  let clockT = PHASES[0].t;
  let dayHours = PHASES[0].hour;
  let exposureFactor = 1;

  function computePhase(elapsed) {
    const cycle = (((elapsed + phaseOffset) % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
    const seg = cycle / SEG_SECONDS;
    const from = Math.floor(seg) % PHASES.length;
    const to = (from + 1) % PHASES.length;
    const local = seg - Math.floor(seg);
    const blend = local < HOLD_FRAC ? 0 : smooth(HOLD_FRAC, 1, local);
    return {
      from,
      to,
      blend,
      t: lerpForwardClockT(PHASES[from].t, PHASES[to].t, blend),
      hours: lerpForwardHours(PHASES[from].hour, PHASES[to].hour, blend),
      current: blend < 0.5 ? PHASES[from] : PHASES[to],
    };
  }
  {
    const p0 = computePhase(0);
    clockT = p0.t;
    dayHours = p0.hours;
  }

  function setSnowMode(mode, opts = {}) {
    if (!SNOW_MODES[mode]) return;
    snowMode = mode;
    if (!opts.silent) window.__story?.rememberSnowMode?.(mode);
    document.querySelectorAll("#snow-controls button").forEach((btn) => {
      const active = btn.dataset.snow === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (!opts.silent) toast(SNOW_MODES[mode].label);
  }

  function syncPhaseButtons(activeIndex) {
    document.querySelectorAll("#phase-controls button").forEach((btn) => {
      const idx = Number(btn.dataset.phase) - 1;
      const active = idx === activeIndex;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    const autoBtn = document.getElementById("auto-cycle-button");
    autoBtn.classList.toggle("active", autoCycle);
    autoBtn.setAttribute("aria-pressed", String(autoCycle));
  }

  function setManualPhase(idx, opts = {}) {
    let resolved = idx;
    if (typeof idx === "string") {
      resolved = PHASES.findIndex((p) => p.key === idx || p.name === idx);
    }
    resolved = Number(resolved);
    if (!Number.isInteger(resolved) || resolved < 0 || resolved >= PHASES.length) return;
    manualPhase = resolved;
    autoCycle = false;
    lastPhaseIndex = resolved;
    phaseOffset = resolved * SEG_SECONDS - (currentElapsed % CYCLE_SECONDS);
    syncPhaseButtons(resolved);
    if (!opts.silent) toast(`时段：${PHASES[resolved].name}`);
  }
  syncPhaseButtons(lastPhaseIndex);

  function setAutoCycle() {
    autoCycle = true;
    manualPhase = -1;
    phaseOffset = lastPhaseIndex * SEG_SECONDS - (currentElapsed % CYCLE_SECONDS);
    syncPhaseButtons(lastPhaseIndex);
    toast("时段：自动循环（2 分钟一轮）");
  }

  // ── camera bookmarks ───────────────────────────────────────────────────────
  const bookmarks = {
    valley: null,
    cabin: null,
    ridge: null,
  };
  function findRidge() {
    let best = null;
    // 优先在西侧山麓高脊寻找沿河谷轴线（东西向）纵向俯瞰的绝佳机位，尽览两侧雪峰夹峙的 U 形冰川谷与木屋/木桥/小岛
    for (let x = -280; x <= -150 && !best; x += 10) {
      for (let z = 140; z <= 260 && !best; z += 10) {
        const y = ctx.sample(x, z);
        const slope = Math.hypot(
          (ctx.sample(x + 4, z) - ctx.sample(x - 4, z)) / 8,
          (ctx.sample(x, z + 4) - ctx.sample(x, z - 4)) / 8,
        );
        if (y > 22 && y < 75 && slope < 0.60) best = { x, y, z };
      }
    }
    return best || { x: -215, y: Math.max(46, ctx.sample(-215, 165) + 12), z: 165 };
  }

  let tween = null;
  let ridgeFree = false;
  let prevView = "valley";
  function syncRidgeButton(active) {
    const btn = document.getElementById("ridge-free-button");
    if (!btn) return;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
    const span = btn.querySelector("span:last-child") || btn.querySelector("span");
    if (span) span.textContent = active ? "退出自由视角" : "山脊自由视角";
  }
  function syncViewButtons(view) {
    const paint = (btn, active) => {
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
      // 直接写内联样式：避免样式表里 active 规则被基础色覆盖导致白底白字
      btn.style.color = active ? "#24344f" : "";
      btn.style.background = active ? "rgba(249, 252, 255, 0.93)" : "";
      btn.style.boxShadow = active ? "0 3px 14px rgba(3, 13, 30, 0.18)" : "";
    };
    document.querySelectorAll("#view-controls button").forEach((btn) => {
      paint(btn, btn.dataset.view === view);
    });
  }
  function applyView(view) {
    // 切换室外取景前自动离开室内，避免室外木屋消失的状态错乱 bug
    if (cabin.isInside()) cabin.setInside(false);
    if (view === "ridge") {
      const r = findRidge();
      ridgeFree = true;
      rig.enterRidgeOrbit?.(r);
      syncViewButtons("ridge");
      syncRidgeButton(true);
      toast("取景：山脊 · 自由视角（拖动环视 / 滚轮缩放）");
      return;
    }
    if (view !== "valley" && view !== "cabin") return;
    ridgeFree = false;
    rig.exitRidgeOrbit?.();
    syncRidgeButton(false);
    prevView = view;
    let target;
    if (view === "valley") {
      target = { x: ctx.CAM.x, y: ctx.CAM.y, z: ctx.CAM.z, yaw: -0.28, pitch: -0.045 };
    } else {
      const p = cabin.outdoorSpawn();
      const d = cabin.doorWorld();
      target = {
        x: p.x,
        y: p.y + 0.2,
        z: p.z,
        yaw: Math.atan2(d.z - p.z, d.x - p.x),
        pitch: -0.02,
      };
    }
    syncViewButtons(view);
    toast("取景：" + (view === "valley" ? "山谷" : "木屋"));
    tween = {
      from: { x: rig.player.x, y: rig.player.y, z: rig.player.z, yaw: rig.getYaw(), pitch: rig.getPitch() },
      to: target,
      t: 0,
      duration: 1.1,
    };
    rig.lockLookUntil = true;
  }

  function triggerBreath() {
    breath.start = performance.now();
    breath.points.visible = true;
    breath.material.opacity = 0.72;
    breath.points.scale.setScalar(0.7);
    el.frost.classList.add("is-visible");
    window.setTimeout(() => el.frost.classList.remove("is-visible"), 360);
  }

  const isMobileValley = () => !!(
    (typeof window !== "undefined" && window.FirstSnowDevice?.isMobile)
    || document.body.classList.contains("is-mobile-touch")
  );
  // ── door flow ──────────────────────────────────────────────────────────────
  let doorBusy = false;
  let doorCooldownUntil = 0;
  function fadeTo(callback, goingIndoor = null) {
    if (doorBusy) return;
    doorBusy = true;
    const seamless = typeof window !== "undefined" ? window.__fsvSeamless : null;
    if (seamless && typeof seamless.startDoorTransition === "function" && typeof goingIndoor === "boolean") {
      const ok = seamless.startDoorTransition(goingIndoor, {
        doorPos: cabin.doorWorld?.(),
        onMidpoint: () => {
          try {
            callback();
          } catch (err) {
            console.error("[door-transition]", err);
          }
        },
        onDone: () => {
          doorBusy = false;
          if (isMobileValley()) doorCooldownUntil = performance.now() + 900;
        },
      });
      if (ok) return;
    }
    el.fade.style.opacity = "1";
    window.setTimeout(() => {
      try {
        callback();
      } catch (err) {
        console.error("[door-transition]", err);
      } finally {
        window.setTimeout(() => {
          el.fade.style.opacity = "0";
          doorBusy = false;
          if (isMobileValley()) doorCooldownUntil = performance.now() + 900;
        }, 180);
      }
    }, isMobileValley() ? 220 : 260);
  }
  function toggleDoor() {
    if (doorBusy || (isMobileValley() && performance.now() < doorCooldownUntil)) return;
    if (cabin.isInside()) {
      fadeTo(() => {
        cabin.setInside(false);
        const p = cabin.outdoorSpawn();
        rig.player.x = p.x;
        rig.player.y = ctx.sample(p.x, p.z) + 1.62;
        rig.player.z = p.z;
        rig.player.vy = 0;
        rig.player.grounded = true;
      }, false);
      toast("已出门");
    } else {
      fadeTo(() => {
        cabin.setInside(true);
        const p = cabin.indoorSpawn();
        rig.player.x = p.x;
        rig.player.y = p.y;
        rig.player.z = p.z;
        rig.player.vy = 0;
        rig.player.grounded = true;
      }, true);
      if (!isMobileValley()) {
        rig.requestLookLock?.();
      }
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger("cabin_enter", { fallback: "进入木屋" });
      } else {
        toast("进入木屋");
      }
    }
  }

  // ── input ──────────────────────────────────────────────────────────────────
  let pointerDown = false;
  let pointerStart = { x: 0, y: 0, time: 0 };
  let pointerPrev = { x: 0, y: 0, time: 0 };
  let pinchDist = 0;
  const doorRaycaster = new THREE.Raycaster();
  const doorNdc = new THREE.Vector2();
  function isClickOnCabinDoor(clientX, clientY) {
    if (cabin.isInside() || rig.isRidgeOrbit?.()) return false;
    const hitTarget = cabin.getDoorHitMesh?.();
    if (!hitTarget) return false;
    const door = cabin.doorWorld();
    if (Math.hypot(rig.player.x - door.x, rig.player.z - door.z) > 7.5) return false;
    const rect = canvas.getBoundingClientRect();
    const rw = Math.max(1, rect.width || window.innerWidth || 1);
    const rh = Math.max(1, rect.height || window.innerHeight || 1);
    let lx = clientX - rect.left;
    let ly = clientY - rect.top;
    let w = rw;
    let h = rh;
    if (window.__virtualLandscape && rh > rw + 20) {
      const rx = ly;
      const ry = rw - lx;
      lx = rx;
      ly = ry;
      w = rh;
      h = rw;
    }
    doorNdc.set((lx / w) * 2 - 1, -(ly / h) * 2 + 1);
    camera.updateMatrixWorld(true);
    hitTarget.updateMatrixWorld(true);
    doorRaycaster.setFromCamera(doorNdc, camera);
    const hits = doorRaycaster.intersectObject(hitTarget, false);
    return hits.length > 0 && hits[0].distance < 8.5;
  }
  const canvas = renderer.domElement;
  const UI_IGNORE_SEL = "button, a, input, textarea, select, .door-hint, .control-dock, .topbar, .diary-modal, .mobile-hud, .gesture-panel, .teddy-dialog, #campfire-roast-panel, #wishing-lantern-modal, #firework-station-modal, #christmas-postbox-modal, #polaroid-result-modal, #polaroid-viewfinder, #fsv-story-subtitle, #fsv-story-card, #fsv-story-ending, #fsv-story-journal, #fsv-story-pouch, #fsv-journal-fab, #fsv-outer-room-modal, .fsv-mini-modal, .fsv-bookmark-dock, .fsv-paper-note-wrap, .fsv-record-label";

  window.addEventListener("pointerdown", (e) => {
    if (e.target?.closest?.(UI_IGNORE_SEL)) return;
    pointerDown = true;
    pointerStart = { x: e.clientX, y: e.clientY, time: performance.now() };
    pointerPrev = { ...pointerStart };
  });
  window.addEventListener("pointermove", (e) => {
    if (rig.isPointerLocked?.()) {
      const spd = Math.hypot(e.movementX || 0, e.movementY || 0);
      if (spd > 28 && !cabin.isInside()) {
        gust = clamp(gust + 0.14 + Math.min(spd, 100) * 0.002, 0, 1.25);
      }
      return;
    }
    if (!pointerDown) return;
    const now = performance.now();
    const dx = e.clientX - pointerPrev.x;
    const dy = e.clientY - pointerPrev.y;
    const vel = Math.hypot(dx, dy) / Math.max(now - pointerPrev.time, 1);
    if (vel > 0.3) gust = clamp(gust + 0.18 + Math.abs(e.clientX / innerWidth - 0.5) * 0.14, 0, 1.25);
    pointerPrev = { x: e.clientX, y: e.clientY, time: now };
  });
  window.addEventListener("pointerup", (e) => {
    if (!pointerDown) return;
    pointerDown = false;
    if (e.target?.closest?.(UI_IGNORE_SEL)) return;
    const moved = Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y);
    const dur = performance.now() - pointerStart.time;
    const door = cabin.doorWorld();
    const doorDist = Math.hypot(rig.player.x - door.x, rig.player.z - door.z);
    const nearDoor = !cabin.isInside() && doorDist < (isMobileValley() ? 5.2 : 4.2);
    const hitDoorMesh = !cabin.isInside() && moved < 8 && (e.button === 0 || e.pointerType === "touch") && isClickOnCabinDoor(e.clientX, e.clientY);
    if ((nearDoor && moved < 8 && (e.button === 0 || e.pointerType === "touch")) || hitDoorMesh) {
      window.__lastClickEnteredCabin = performance.now();
      toggleDoor();
    } else if (!rig.isPointerLocked?.() && !cabin.isInside() && moved < 6 && dur < 450 && e.button === 2) {
      triggerBreath();
    }
  });
  canvas.addEventListener("contextmenu", (e) => {
    if (cabin.isInside() || rig.isRidgeOrbit?.()) return;
    e.preventDefault();
    triggerBreath();
  });
  window.addEventListener(
    "wheel",
    (e) => {
      if (rig.isRidgeOrbit?.()) return;
      if (cabin.getTelescopeState?.()?.active) return; // 望远镜模式交由 christmas/index.js 接管无级变焦
      if (e.target?.closest?.("button, a, .control-dock, .topbar, .diary-modal")) return;
      e.preventDefault();
      camera.fov = clamp(camera.fov + e.deltaY * 0.02, 40, 78);
      camera.updateProjectionMatrix();
    },
    { passive: false },
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      if (rig.isRidgeOrbit?.()) return;
      if (e.touches.length !== 2) return;
      const a = e.touches[0];
      const b = e.touches[1];
      const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      if (!pinchDist) {
        pinchDist = d;
        return;
      }
      camera.fov = clamp(camera.fov + (pinchDist - d) * 0.12, 40, 78);
      camera.updateProjectionMatrix();
      pinchDist = d;
    },
    { passive: false },
  );
  window.addEventListener("touchend", (e) => {
    if (e.touches.length < 2) pinchDist = 0;
  });
  canvas.addEventListener("dblclick", () => {
    if (cabin.isInside() && cabin.frostMat?.uniforms?.uWipe) {
      cabin.frostMat.uniforms.uWipe.value = 0.9;
      toast("FROST · WIPED");
    }
  });

  window.addEventListener("keydown", (e) => {
    if (window.__isTypingTarget?.(e)) return;
    const anyModalOpen = !!(
      window.__postboxDialogOpen
      || window.__wishDialogOpen
      || window.__fireworkDialogOpen
      || window.__teddyDialogOpen
      || window.__polaroidDialogOpen
      || window.__christmas?.hasActiveOverlay?.()
    );
    if (!e.shiftKey && !anyModalOpen && ["1", "2", "3", "4"].includes(e.key)) {
      setManualPhase(Number(e.key) - 1);
    }
    if (e.code === "KeyE" && !e.repeat) {
      if (cabin.isInside()) {
        if (window.__christmas?.hasActiveOverlay?.()) return;
        // 室内按 E：若十字准星正对可交互物件则优先触发互动，否则靠近门口出门
        const interacted = window.__christmas?.interactCenter?.();
        if (interacted) return;
      } else {
        // 室外交互按 E：邮筒 / 烟花台 / 许愿灯 / 篝火 / 泰迪 / 雪人 / 圣诞树手势
        if (window.__islandTree?.tryHandleKeyE?.()) return;
        if (anyModalOpen) return;
      }
      const door = cabin.doorWorld();
      const near =
        Math.hypot(rig.player.x - door.x, rig.player.z - door.z) <
        (cabin.isInside() ? 3.2 : (isMobileValley() ? 6.5 : 6.0));
      if (near) toggleDoor();
    }
    if (e.code === "KeyF" && !anyModalOpen && (e.shiftKey || cabin.isInside())) {
      const fs = document.getElementById("fullscreen-button");
      if (fs) fs.click();
    }
  });

  el.doorHint?.addEventListener("click", (e) => {
    e.stopPropagation();
    const door = cabin.doorWorld();
    const d = Math.hypot(rig.player.x - door.x, rig.player.z - door.z);
    if (d < (cabin.isInside() ? 3.4 : 6.8)) toggleDoor();
  });

  document.querySelectorAll("#snow-controls button").forEach((btn) => {
    btn.addEventListener("click", () => setSnowMode(btn.dataset.snow));
  });
  document.querySelectorAll("#view-controls button").forEach((btn) => {
    btn.addEventListener("click", () => applyView(btn.dataset.view));
  });
  const ridgeFreeButton = document.getElementById("ridge-free-button");
  function toggleRidgeFree() {
    if (ridgeFree) {
      const back = prevView || "valley";
      ridgeFree = false;
      rig.exitRidgeOrbit?.();
      syncRidgeButton(false);
      applyView(back);
      toast("退出山脊自由视角");
    } else {
      applyView("ridge");
    }
  }
  if (ridgeFreeButton) ridgeFreeButton.addEventListener("click", toggleRidgeFree);
  window.addEventListener("keydown", (e) => {
    if (window.__isTypingTarget?.(e)) return;
    if (e.code === "KeyR" && !e.repeat) {
      if (
        window.__postboxDialogOpen
        || window.__wishDialogOpen
        || window.__fireworkDialogOpen
        || window.__teddyDialogOpen
        || window.__polaroidDialogOpen
        || window.__christmas?.hasActiveOverlay?.()
      ) return;
      e.preventDefault();
      toggleRidgeFree();
    } else if (e.key === "Escape" && ridgeFree && !rig.wasLockJustReleased?.()) {
      e.preventDefault();
      toggleRidgeFree();
    }
  });
  document.querySelectorAll("#phase-controls button").forEach((btn) => {
    btn.addEventListener("click", () => setManualPhase(Number(btn.dataset.phase) - 1));
  });
  document.getElementById("auto-cycle-button").addEventListener("click", () => {
    if (!autoCycle) setAutoCycle();
  });
  document.getElementById("immersive-button").addEventListener("click", () => {
    el.uiLayer.classList.add("is-immersive");
    document.getElementById("immersive-button").setAttribute("aria-pressed", "true");
  });
  document.getElementById("exit-immersive-button").addEventListener("click", () => {
    el.uiLayer.classList.remove("is-immersive");
    document.getElementById("immersive-button").setAttribute("aria-pressed", "false");
  });
  document.getElementById("fullscreen-button").addEventListener("click", async () => {
    try {
      const inFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (!inFs) {
        const el = document.documentElement;
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
      setTimeout(() => window.dispatchEvent(new Event("resize")), 120);
      setTimeout(() => window.dispatchEvent(new Event("resize")), 420);
    } catch {
      toast("浏览器未允许全屏");
    }
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !rig.wasLockJustReleased?.() && el.uiLayer.classList.contains("is-immersive")) {
      el.uiLayer.classList.remove("is-immersive");
    }
  });

  // ── update loop ────────────────────────────────────────────────────────────
  let hudTick = 1.0;
  const hudCache = { clock: "", alt: "", temp: "", wind: "", vis: "" };
  const setHudText = (node, key, val) => {
    if (node && hudCache[key] !== val) {
      hudCache[key] = val;
      node.textContent = val;
    }
  };
  function update(dt, elapsed, now) {
    lockWinter();
    currentElapsed = elapsed;
    const phase =
      manualPhase >= 0
        ? {
            from: manualPhase,
            to: manualPhase,
            blend: 0,
            t: PHASES[manualPhase].t,
            hours: PHASES[manualPhase].hour,
            current: PHASES[manualPhase],
          }
        : computePhase(elapsed);
    clockT = phase.t;
    dayHours = phase.hours;
    exposureFactor = lerp(PHASES[phase.from].exposure, PHASES[phase.to].exposure, phase.blend);
    if (auroraBoostTimer > 0) auroraBoostTimer = Math.max(0, auroraBoostTimer - dt);
    if (snowReverseTimer > 0) snowReverseTimer = Math.max(0, snowReverseTimer - dt);
    const auroraInt = Math.min(1.45, lerp(PHASES[phase.from].aurora, PHASES[phase.to].aurora, phase.blend) + (auroraBoostTimer > 0 ? Math.min(1, auroraBoostTimer / 2.2) * 0.55 : 0));
    const scopeActive = !!(cabin.isInside() && cabin.getTelescopeState?.()?.active);
    const useR53Aurora = !!(U.uR53 && U.uR53.value > 0.5);
    aurora.uniforms.uTime.value = elapsed;
    aurora.uniforms.uIntensity.value = scopeActive ? Math.max(0.85, auroraInt) : auroraInt;
    // Round 53: 统一收敛至天穹大气球壳体积极光，默认停用旧 4 层 3D 透明网格避免双重打架与全屏 Overdraw
    aurora.mesh.visible = !useR53Aurora && (scopeActive || (auroraInt > 0.005 && !cabin.isInside()));
    if (U.uAurora) U.uAurora.value = (useR53Aurora && scopeActive) ? Math.max(1.05, auroraInt) : auroraInt;
    // 夜空冬日彩蛋：雪夜/暮色显现，望远镜模式下强制全亮可见并伴随招手与 3 颗流星
    const nightEggWeight = { night: 1.0, dusk: 0.65, dawn: 0.0, noon: 0.0 };
    const skyEggVis = lerp(nightEggWeight[PHASES[phase.from].key] ?? 0, nightEggWeight[PHASES[phase.to].key] ?? 0, phase.blend);
    santaSleigh.update(dt, elapsed, skyEggVis, cabin.isInside(), renderer.getPixelRatio(), scopeActive);
    shootingStars.update(dt, skyEggVis, cabin.isInside(), camera, scopeActive, santaSleigh.getPosition());

    if (phase.current.key !== phaseKey) {
      phaseKey = phase.current.key;
      lastPhaseIndex = PHASES.findIndex((p) => p.key === phaseKey);
      if (autoCycle) syncPhaseButtons(lastPhaseIndex);
      el.phaseTitle.textContent = phase.current.name;
      el.phaseCopy.textContent = phase.current.copy;
    }
    hudTick += dt;
    if (hudTick >= 0.25 || phase.current.key !== phaseKey) {
      hudTick = 0;
      const windBias = weather.wind * 0.08;
      const storyClk = window.__story?.getClockDirective?.();
      const hudTimeText = (storyClk?.locked && manualPhase === 0)
        ? storyClk.label
        : (phase.blend > 0.001 ? formatClockHHMM(dayHours) : phase.current.time);
      setHudText(el.clock, "clock", hudTimeText);
    }

    // weather easing
    const target = SNOW_MODES[snowMode];
    const ease = 1 - Math.exp(-dt * 1.7);
    weather.density = lerp(weather.density, target.density, ease);
    weather.wind = lerp(weather.wind, target.wind, ease);
    weather.speed = lerp(weather.speed, target.speed, ease);
    weather.size = lerp(weather.size, target.size, ease);
    weather.opacity = lerp(weather.opacity, target.opacity, ease);
    weather.streak = lerp(weather.streak, target.streak, ease);
    gust = Math.max(0, gust - dt * 1.05);

    const windStrength = weather.wind + gust * 1.1;
    if (U.uWindStrength) U.uWindStrength.value = windStrength;

    // Round 51 提帧：木屋室内非望远镜态跳过全部室外雪粒、风雪条纹、踢雪微粒与脚印画布重算
    const skipOutdoorSnow = cabin.isInside() && !scopeActive;
    if (skipOutdoorSnow) {
      if (snow.points) snow.points.visible = false;
      if (snow.lines) snow.lines.visible = false;
      if (snow.spindrift) snow.spindrift.visible = false;
      const movingIn = !tween && rig.player.grounded && Math.hypot(rig.player.x - lastTrackX, rig.player.z - lastTrackZ) > 0.68;
      if (movingIn) {
        window.__christmas?.audio?.playFloorCreak?.();
        lastTrackX = rig.player.x;
        lastTrackZ = rig.player.z;
      }
      wasGrounded = !!rig.player.grounded;
    } else {
      if (snow.points) snow.points.visible = true;
      snow.uniforms.uTime.value = elapsed;
      snow.uniforms.uWind.value = weather.wind + gust * 0.9;
      // 真相揭晓演出：雪花短暂逆升并缓缓停滞
      let effSnowSpeed = weather.speed;
      if (snowReverseTimer > 0) {
        const revNorm = Math.min(1, snowReverseTimer / 3.0);
        effSnowSpeed = lerp(0.05, -0.45, revNorm);
      }
      snow.uniforms.uSpeed.value = effSnowSpeed;
      snow.uniforms.uSize.value = weather.size;
      snow.uniforms.uOpacity.value = weather.opacity;
      snow.uniforms.uGust.value = gust;
      snow.uniforms.uPixelRatio.value = renderer.getPixelRatio();
      snow.uniforms.uCamPos.value.copy(camera.position);
      if (snow.uniforms.uCabinPos && cabin?.root) {
        snow.uniforms.uCabinPos.value.copy(cabin.root.position);
        const rot = cabin.root.rotation.y;
        snow.uniforms.uCabinCosSin.value.set(Math.cos(rot), Math.sin(rot));
      }
      if (snow.uniforms.uWarmLightPos) {
        snow.uniforms.uWarmLightPos.value.copy(cabin.doorWorld());
        snow.uniforms.uWarmLightPos.value.y += 1.8;
        if (ctx.islandPos) {
          snow.uniforms.uWarmLightPos2.value.set(ctx.islandPos.x, (ctx.islandDeckY ?? 3.2) + 3.2, ctx.islandPos.z);
        }
        if (ctx.bridgeMidPos) {
          snow.uniforms.uWarmLightPos3.value.set(ctx.bridgeMidPos.x, ctx.bridgeMidPos.y + 2.2, ctx.bridgeMidPos.z);
        }
        const dlNight = 1.0 - lerp(
          ({ night: 0, dawn: 0.45, noon: 1, dusk: 0.35 })[PHASES[phase.from].key] ?? 0,
          ({ night: 0, dawn: 0.45, noon: 1, dusk: 0.35 })[PHASES[phase.to].key] ?? 0,
          phase.blend,
        );
        snow.uniforms.uWarmScatter.value = Math.max(0, dlNight);
      }
      if (snow.driftUniforms) {
        const groundH = typeof ctx.sample === "function" ? ctx.sample(camera.position.x, camera.position.z) : 0.5;
        snow.driftUniforms.uGroundY.value = Math.max(0.05, groundH);
        snow.spindrift.visible = snowMode !== "stopped";
      }
      const effSnowScale = perfSnowScale * externalSnowScale;
      const drawCount = effSnowScale <= 0.005 ? 0 : Math.min(snow.count, Math.max(8, Math.floor(snow.count * weather.density * effSnowScale)));
      snow.geometry.setDrawRange(0, drawCount);
      if (snow.spindrift) snow.spindrift.visible = snowMode !== "stopped" && externalSnowScale > 0.05;

      const showStreaks = snowStreaksEnabled && weather.streak > 0.005;
      if (showStreaks) {
        const linePos = snow.lineGeo.attributes.position.array;
        const baseList = snow.base;
        const camX = camera.position.x, camY = camera.position.y + 2, camZ = camera.position.z;
        const windX = elapsed * (3 + weather.wind * 5);
        const streakSlope = 0.2 + weather.wind * 0.25;
        for (let i = 0; i < baseList.length; i++) {
          const flake = baseList[i];
          const o = i * 6;
          const x = ((flake.x + windX) % 240 + 240) % 240 - 120;
          const y = ((flake.y - elapsed * flake.speed) % 120 + 120) % 120;
          linePos[o] = camX + x;
          linePos[o + 1] = camY + y;
          linePos[o + 2] = camZ + flake.z;
          linePos[o + 3] = camX + x - flake.length * streakSlope;
          linePos[o + 4] = camY + y - flake.length * 0.86;
          linePos[o + 5] = camZ + flake.z + flake.length * 0.14;
        }
        snow.lineGeo.attributes.position.needsUpdate = true;
      }
      snow.lineUniforms.uOpacity.value = weather.streak;
      snow.lines.visible = showStreaks;

      // footprints（分级双通道靴印 + 跳跃落地双坑 + 统一踏雪音效与柔边雪粉 + 指数回雪与叙事联动）
      const justLanded = !wasGrounded && rig.player.grounded && !tween;
      wasGrounded = !!rig.player.grounded;
      if (justLanded && !rig.isOnBridge?.()) {
        const fx = rig.player.x, fz = rig.player.z, yw = rig.getYaw();
        stampFootprint(fx - Math.sin(yw) * 0.15, fz + Math.cos(yw) * 0.15, fx, fz, -1, 1.32, true);
        stampFootprint(fx + Math.sin(yw) * 0.15, fz - Math.cos(yw) * 0.15, fx, fz, 1, 1.32, false);
        lastTrackX = fx; lastTrackZ = fz; lastTrackWorld = { x: fx, z: fz };
      }
      const moving =
        !tween &&
        rig.player.grounded &&
        Math.hypot(rig.player.x - lastTrackX, rig.player.z - lastTrackZ) > 0.52;
      if (moving) {
        const fx = rig.player.x;
        const fz = rig.player.z;
        if (!rig.isOnBridge?.()) {
          footSide = -footSide;
          const yw = rig.getYaw();
          stampFootprint(fx - Math.sin(yw) * 0.14 * footSide, fz + Math.cos(yw) * 0.14 * footSide, fx, fz, footSide, 1.0, true);
        }
        lastTrackX = fx;
        lastTrackZ = fz;
        lastTrackWorld = { x: fx, z: fz };
      }
      // 更新脚边碎雪飞溅微粒
      let anyKick = false;
      for (let i = 0; i < kickCount; i++) {
        if (kickLife[i] > 0) {
          kickLife[i] -= dt;
          kickVel[i * 3 + 1] -= 3.6 * dt;
          kickPos[i * 3] += kickVel[i * 3] * dt;
          kickPos[i * 3 + 1] += kickVel[i * 3 + 1] * dt;
          kickPos[i * 3 + 2] += kickVel[i * 3 + 2] * dt;
          if (kickLife[i] <= 0) kickPos[i * 3 + 1] = -999;
          anyKick = true;
        }
      }
      if (anyKick) kickGeo.attributes.position.needsUpdate = true;

      // 真相后平滑切入米白纸面压痕
      if (Math.abs(paperIndentCur - paperIndentTarget) > 0.0005) {
        paperIndentCur = lerp(paperIndentCur, paperIndentTarget, Math.min(1, dt * 1.8));
        if (Math.abs(paperIndentCur - paperIndentTarget) <= 0.001) paperIndentCur = paperIndentTarget;
        if (terrainMat.uniforms.uPaperIndent) terrainMat.uniforms.uPaperIndent.value = paperIndentCur;
      }

      // 真指数回雪：trail *= exp(-refill * Δt) + 随机舍入防 uint8 低值截断卡死
      const baseRefillRate =
        snowMode === "stopped" ? 0 :
        snowMode === "blizzard" ? (3.91 / 32) :
        snowMode === "heavy" ? (3.91 / 65) :
        (3.91 / 105);
      const refillRate = baseRefillRate * (narrativeYear >= 5 ? 0.45 : 1.0);
      if (refillRate > 0 && trackStampCount > 0) {
        trackFadeTimer += dt;
        if (trackFadeTimer >= 0.16) {
          if (trackFadeSlice === 0) trackPassDt = trackFadeTimer;
          else trackPassDt += trackFadeTimer;
          trackFadeTimer = 0;
          const stepDt = Math.max(0.16, trackPassDt * 0.25);
          const factor = Math.exp(-refillRate * stepDt * 4.0);
          const chunk = trackData.length >> 2;
          const start = trackFadeSlice * chunk;
          const end = trackFadeSlice === 3 ? trackData.length : start + chunk;
          trackFadeSlice = (trackFadeSlice + 1) & 3;
          if (trackFadeSlice === 0) trackPassDt = 0;
          let changed = false;
          let rng = trackRngState;
          for (let i = start; i < end; i++) {
            const v = trackData[i];
            if (v > 0) {
              const exact = v * factor;
              const flo = exact | 0;
              const frac = exact - flo;
              rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
              const nextV = flo + ((((rng >>> 8) & 0xffff) / 65536) < frac ? 1 : 0);
              if (nextV !== v) {
                trackData[i] = nextV;
                changed = true;
              }
            }
          }
          trackRngState = rng;
          if (changed) trackTexture.needsUpdate = true;
        }
      }
      const shiftX = rig.player.x - trackCenter.x;
      const shiftZ = rig.player.z - trackCenter.z;
      const shiftThresh = TRACK_HALF * 0.28;
      if (Math.abs(shiftX) > TRACK_HALF || Math.abs(shiftZ) > TRACK_HALF) {
        trackData.fill(0);
        trackCenter.x = alignToTrackTexel(rig.player.x);
        trackCenter.z = alignToTrackTexel(rig.player.z);
        trackTexture.needsUpdate = true;
      } else if (Math.abs(shiftX) > shiftThresh || Math.abs(shiftZ) > shiftThresh) {
        shiftTracks(shiftX, shiftZ);
      }
      updateTrackReg();
    }

    // cabin（透传统一风场与室外四时段日照强度给室内窗光与窗帘）
    const phaseDaylightMap = { night: 0.0, dawn: 0.45, noon: 1.0, dusk: 0.35 };
    const dlFrom = phaseDaylightMap[PHASES[phase.from].key] ?? 0;
    const dlTo = phaseDaylightMap[PHASES[phase.to].key] ?? 0;
    const daylight = lerp(dlFrom, dlTo, phase.blend);
    cabin.update(dt, elapsed, rig.player, {
      wind: weather.wind,
      gust,
      daylight,
      clockT,
      dayHours,
      phaseFrom: PHASES[phase.from].key,
      phaseTo: PHASES[phase.to].key,
      phaseBlend: phase.blend,
      phaseKey: phase.blend >= 0.5 ? PHASES[phase.to].key : PHASES[phase.from].key,
    });
    const door = cabin.doorWorld();
    const doorDist = Math.hypot(rig.player.x - door.x, rig.player.z - door.z);
    const isMobDoor = isMobileValley();
    const inDoorNear = cabin.isInside() && doorDist < 2.8 && !window.__christmas?.hasActiveOverlay?.();
    const outDoorNear = !cabin.isInside() && doorDist < (isMobDoor ? 6.5 : 6.0);
    const nearDoor = outDoorNear || inDoorNear;
    if (nearDoor && el.doorHint) {
      const doorHintTxt = cabin.isInside()
        ? (isMobDoor ? "🚪 靠近大门 · 点此或「互动」走出木屋" : "按 E 或点此走出木屋")
        : (isMobDoor ? "🏠 靠近木屋 · 点此或「互动」进入木屋" : "按 E 或点击大门进入木屋");
      if (el.doorHint.textContent !== doorHintTxt) el.doorHint.textContent = doorHintTxt;
    }
    el.doorHint.classList.toggle("is-visible", nearDoor && !doorBusy);

    // camera bookmark tween
    if (tween) {
      tween.t += dt / tween.duration;
      const k = smooth(0, 1, clamp(tween.t, 0, 1));
      rig.player.x = lerp(tween.from.x, tween.to.x, k);
      rig.player.y = lerp(tween.from.y, tween.to.y, k);
      rig.player.z = lerp(tween.from.z, tween.to.z, k);
      rig.setYaw(lerp(tween.from.yaw, tween.to.yaw, k));
      rig.setPitch(lerp(tween.from.pitch, tween.to.pitch, k));
      if (tween.t >= 1) {
        rig.player.y = tween.to.y;
        rig.player.grounded = true;
        tween = null;
      }
    }
    if (!cabin.getTelescopeState?.()?.active && Math.abs(camera.fov - 55) > 0.01) {
      camera.fov = lerp(camera.fov, 55, dt * 0.12);
      camera.updateProjectionMatrix();
    }

    // breath
    const age = (now - breath.start) / 1000;
    if (age >= 0 && age <= 1.8) {
      const n = clamp(age / 1.8, 0, 1);
      breath.points.visible = true;
      breath.points.position.z = -n * 0.55;
      breath.points.position.y = n * 0.16;
      breath.points.scale.setScalar(0.75 + n * 1.9);
      breath.material.opacity = (1 - n) * 0.48;
    } else {
      breath.points.visible = false;
    }

    // atmosphere dims in heavy snow
    U.uHorizonCold.value.multiplyScalar(1 - weather.density * 0.08);
    U.uHorizonWarm.value.multiplyScalar(1 - weather.density * 0.06);
    U.uSunColor.value.multiplyScalar(1 - weather.density * 0.12);
  }

  // winter lock: called once by main after updateDayNight
  function lockWinter() {
    U.uSeasonT.value = 2.85;
    U.uGreen.value = 0;
    U.uAutumn.value = 0;
    U.uBloom.value = 0.25;
    U.uSnowUp.value = 430;
    U.uLush.value = 0;
    U.uWinter.value = 1.0;
    terrainMat.uniforms.uWinter.value = 1.0;
  }
  lockWinter();

  window.__merged = {
    getState: () => ({
      phase: phaseKey,
      clockT,
      dayHours: +dayHours.toFixed(2),
      cycleSeconds: CYCLE_SECONDS,
      segSeconds: SEG_SECONDS,
      snowMode,
      manualPhase,
      autoCycle,
      weather: { ...weather },
      indoor: cabin.isInside(),
      player: { x: rig.player.x, y: rig.player.y, z: rig.player.z },
      cabinRoot: cabin.root.position.toArray(),
      usingModel: cabin.usingModel,
      trackStamps: trackStampCount,
    }),
    cabin,
    sample: ctx.sample,
    bookmarks,
    applyView,
    setSnowMode,
    setExternalSnowScale,
    getExternalSnowScale: () => externalSnowScale,
    setManualPhase,
    triggerSnowReverse: (sec = 3.2) => { snowReverseTimer = Math.max(snowReverseTimer, sec); },
    triggerAuroraBoost: (sec = 4.5) => { auroraBoostTimer = Math.max(auroraBoostTimer, sec); },
    toggleSnowForGesture: () => {
      const next = snowMode === "stopped" ? "heavy" : "stopped";
      setSnowMode(next);
      return next;
    },
    toast,
    stampFootprint,
    setNarrativeState,
    getTrackCenter: () => ({ ...trackCenter, half: TRACK_HALF, res: TRACK_RES }),
    getSnowTrackStats: () => {
      let activePixels = 0, maxR = 0, maxG = 0, sumR = 0;
      for (let i = 0; i < trackData.length; i += 2) {
        const r = trackData[i], g = trackData[i + 1];
        if (r > 0 || g > 0) {
          activePixels++;
          if (r > maxR) maxR = r;
          if (g > maxG) maxG = g;
          sumR += r;
        }
      }
      return {
        res: TRACK_RES,
        half: TRACK_HALF,
        stamps: trackStampCount,
        activePixels,
        maxR,
        maxG,
        meanActiveR: activePixels > 0 ? +(sumR / activePixels).toFixed(2) : 0,
        narrativeYear,
        truthRevealed,
        paperIndent: +paperIndentCur.toFixed(3),
        dispEnabled: terrainMat.uniforms.uTrackDispEnable?.value ?? 1,
        glintMaxDist: terrainMat.uniforms.uGlintMaxDist?.value ?? 15,
      };
    },
    simulateSnowRefill: (seconds = 10) => {
      const baseRefillRate =
        snowMode === "stopped" ? 0 :
        snowMode === "blizzard" ? (3.91 / 32) :
        snowMode === "heavy" ? (3.91 / 65) :
        (3.91 / 105);
      const refillRate = baseRefillRate * (narrativeYear >= 5 ? 0.45 : 1.0);
      if (refillRate <= 0 || seconds <= 0) return false;
      const factor = Math.exp(-refillRate * seconds);
      let rng = trackRngState;
      for (let i = 0; i < trackData.length; i++) {
        const v = trackData[i];
        if (v > 0) {
          const exact = v * factor;
          const flo = exact | 0;
          const frac = exact - flo;
          rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
          trackData[i] = flo + ((((rng >>> 8) & 0xffff) / 65536) < frac ? 1 : 0);
        }
      }
      trackRngState = rng;
      trackTexture.needsUpdate = true;
      return true;
    },
    setSkyEasterEgg: (sleighPhase = null, triggerMeteors = false) => {
      santaSleigh.setOverride(sleighPhase);
      if (triggerMeteors) shootingStars.triggerShowcase();
      return { sleighPos: santaSleigh.getPosition().toArray() };
    },
    onTelescopeMode: (active) => {
      santaSleigh.setTelescopeDirector(!!active);
      if (active) {
        shootingStars.triggerTelescopeMeteors(santaSleigh.getPosition());
      }
    },
    getSantaWorldPos: () => santaSleigh.getPosition(),
    getSantaState: () => ({
      pos: santaSleigh.getPosition().toArray().map((n) => +n.toFixed(1)),
      visible: santaSleigh.root.visible,
      arm: santaSleigh.getArmRotation(),
    }),
    toggleDoor,
  };

  function setSnowDepthInfo(depthTex, width, height, near, far) {
    snow.uniforms.uSceneDepth.value = depthTex || null;
    snow.uniforms.uHasDepth.value = depthTex ? 1.0 : 0.0;
    snow.uniforms.uResolution.value.set(width || 1, height || 1);
    snow.uniforms.uNear.value = near || 0.1;
    snow.uniforms.uFar.value = far || 5000.0;
  }

  return {
    update,
    setPerfScale,
    setNarrativeState,
    setExternalSnowScale,
    getExternalSnowScale: () => externalSnowScale,
    snowScene,
    setSnowDepthInfo,
    getSnowFlakeStats: () => ({
      uMaxPointPx: snow.uniforms.uMaxPointPx?.value ?? null,
      uMaxDriftPx: snow.driftUniforms?.uMaxDriftPx?.value ?? null,
      uSize: snow.uniforms.uSize?.value ?? null,
    }),
    toggleDoor,
    triggerSnowReverse: (sec = 3.2) => { snowReverseTimer = Math.max(snowReverseTimer, sec); },
    triggerAuroraBoost: (sec = 4.5) => { auroraBoostTimer = Math.max(auroraBoostTimer, sec); },
    get weather() {
      return weather;
    },
    get clockT() {
      return clockT;
    },
    get exposureFactor() {
      return exposureFactor;
    },
    get indoor() {
      return cabin.isInside();
    },
    get indoorFloor() {
      return cabin.isInside() ? cabin.floorYWorld : null;
    },
  };
}
