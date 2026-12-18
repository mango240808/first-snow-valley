import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  Effect,
  BlendFunction,
} from 'postprocessing';

/* ============================================================================
 * 冬日极光水晶球 · Snow Globe - Winter Dream
 * 100% 离线 Three.js + Postprocessing Bloom + 实时冰霜玻璃擦拭 Shader + 360° 轨道观赏
 * ============================================================================ */

const canvas = document.getElementById('globe-canvas');
const frostOverlayEl = document.getElementById('frost-overlay');
const frostCenterEl = document.getElementById('frost-center');
const topHintEl = document.getElementById('top-hint');

// ── 1. 渲染器与场景初始化 ─────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
const getViewportWH = () => {
  const rect = document.documentElement.getBoundingClientRect();
  const rawW = Math.max(1, Math.round(rect.width || window.innerWidth || document.documentElement.clientWidth || 1));
  const rawH = Math.max(1, Math.round(rect.height || window.innerHeight || document.documentElement.clientHeight || 1));
  if (window.__sgVirtualLandscape && rawH > rawW + 20) {
    return { w: rawH, h: rawW };
  }
  return { w: rawW, h: rawH };
};
const isSgSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent || '');
const computeSgDpr = (w, h) => {
  const maxPx = isSgSafari ? 1150000 : 1450000;
  const cssPx = Math.max(1, w * h);
  const pixelCapPr = Math.sqrt(maxPx / cssPx);
  return Math.max(1.0, Math.min(window.devicePixelRatio || 1, 2.0, pixelCapPr));
};
const vpInit = getViewportWH();
renderer.setPixelRatio(computeSgDpr(vpInit.w, vpInit.h));
renderer.setSize(vpInit.w, vpInit.h, false);
canvas.style.touchAction = 'none';
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x051226);
scene.fog = new THREE.FogExp2(0x0b2142, 0.022);

const camera = new THREE.PerspectiveCamera(40, vpInit.w / vpInit.h, 0.1, 160);

// ── 2. 离线高清 PMREM 窗景 + 极光双环境反射贴图（赋予玻璃球、彩球与巴洛克鎏金雕花真实电影级反射） ─
function buildStudioEnvMap() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(28, 48, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vPos;
      void main() { vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      varying vec3 vPos;
      float windowPanel(vec3 d, vec3 axis) {
        vec3 upRef = vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(upRef, axis));
        vec3 up = normalize(cross(axis, right));
        float z = dot(d, axis);
        if (z < 0.55) return 0.0;
        vec2 uv = vec2(dot(d, right), dot(d, up)) / max(0.35, z);
        float frame = smoothstep(0.34, 0.25, abs(uv.x)) * smoothstep(0.30, 0.21, abs(uv.y));
        float mull = smoothstep(0.015, 0.032, abs(uv.x)) * smoothstep(0.015, 0.032, abs(uv.y));
        return frame * mull * smoothstep(0.55, 0.85, z);
      }
      void main() {
        float y = vPos.y;
        vec3 col = mix(vec3(0.06, 0.13, 0.25), vec3(0.025, 0.10, 0.24), smoothstep(-0.25, 0.65, y));
        // 底部积雪微蓝暖反光（照亮鎏金底座下缘与木屋屋檐）
        col += vec3(0.24, 0.34, 0.48) * smoothstep(0.05, -0.75, y) * 0.72;
        // 流动翡翠极光反射幕带
        float aur = exp(-pow((y - 0.34) * 4.5, 2.0)) * (0.55 + 0.45 * sin(vPos.x * 5.0 + vPos.z * 3.0));
        col += vec3(0.16, 0.92, 0.82) * aur * 1.05;
        // 左侧与右侧对称弧形四格冬夜窗景柔光箱（直接映射到玻璃穹顶与金属彩球）
        float winL = windowPanel(vPos, normalize(vec3(-0.68, 0.42, 0.60)));
        float winR = windowPanel(vPos, normalize(vec3(0.66, 0.46, 0.58)));
        col += vec3(1.85, 2.15, 2.55) * (winL * 0.92 + winR * 1.08);
        // 顶部清透月光高光点
        col += vec3(1.1, 1.45, 1.95) * pow(max(0.0, dot(vPos, normalize(vec3(0.08, 0.96, 0.24)))), 14.0);
        // 柔和前暖补光（点亮巴洛克鎏金卷草）
        col += vec3(1.15, 0.76, 0.36) * pow(max(0.0, dot(vPos, normalize(vec3(0.25, -0.08, 0.96)))), 10.0) * 0.65;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const rt = pmrem.fromScene(envScene, 0.025);
  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return rt.texture;
}
scene.environment = buildStudioEnvMap();
scene.environmentIntensity = 1.18;

// ── 3. 电影级 6 路混合实时光影布局（2048 软阴影月光 + 极光背光 + 球内暖窗/星光 + 鎏金补光） ─
const hemiLight = new THREE.HemisphereLight(0x94d2ff, 0x162b4a, 0.72);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xd8eeff, 1.62);
keyLight.position.set(4.8, 7.6, 5.4);
keyLight.castShadow = true;
const sgQs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const sgModeParam = (sgQs?.get('mode') || '').toLowerCase();
let sgParentDevice = null;
try {
  if (window.parent && window.parent !== window && window.parent.FirstSnowDevice) {
    sgParentDevice = window.parent.FirstSnowDevice;
  }
} catch (_) {}
const isMobileSG = sgModeParam === 'desktop' || sgQs?.get('desktop') === '1' || sgQs?.get('mobile') === '0' || (sgParentDevice && sgParentDevice.isDesktop)
  ? false
  : (
    sgModeParam === 'mobile' || sgQs?.get('mobile') === '1' || (sgParentDevice && sgParentDevice.isMobile)
    || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
    || Math.min(window.innerWidth, window.innerHeight) < 640
  );
keyLight.shadow.mapSize.set(isMobileSG ? 1024 : 2048, isMobileSG ? 1024 : 2048);
keyLight.shadow.camera.near = 1.5;
keyLight.shadow.camera.far = 24;
const dCam = 4.6;
keyLight.shadow.camera.left = -dCam;
keyLight.shadow.camera.right = dCam;
keyLight.shadow.camera.top = dCam;
keyLight.shadow.camera.bottom = -dCam;
keyLight.shadow.bias = -0.00035;
keyLight.shadow.normalBias = 0.014;
keyLight.shadow.radius = 3.5;
scene.add(keyLight);

const auroraRimLight = new THREE.DirectionalLight(0x46ffe4, 1.05);
auroraRimLight.position.set(-5.8, 4.8, -5.2);
scene.add(auroraRimLight);

const backWarmFill = new THREE.DirectionalLight(0x9ac6ff, 0.65);
backWarmFill.position.set(3.2, 3.6, -6.0);
scene.add(backWarmFill);

const pedestalFillLight = new THREE.PointLight(0xffc070, 1.65, 6.8, 1.6);
pedestalFillLight.position.set(0.45, -0.78, 2.45);
scene.add(pedestalFillLight);

const warmBaseBounce = new THREE.PointLight(0xffb45a, 1.35, 7.5, 1.5);
warmBaseBounce.position.set(0.35, 1.55, 0.65);
scene.add(warmBaseBounce);

// ── 4. 程序化高精度贴图工具（巴洛克雕花底座、结晶雪花、柔光粒子、雾团） ─────────
function createSoftGlowTex(inner = 'rgba(255,255,255,1)', mid = 'rgba(180,232,255,0.45)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createCrystalFlakeTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.translate(64, 64);
  ctx.strokeStyle = 'rgba(232, 248, 255, 0.96)';
  ctx.shadowColor = 'rgba(130, 215, 255, 0.9)';
  ctx.shadowBlur = 8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -50);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    for (const [y, len] of [[-18, 11], [-32, 15], [-43, 9]]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-len * 0.72, y - len * 0.72);
      ctx.moveTo(0, y);
      ctx.lineTo(len * 0.72, y - len * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createOrnateBaseMaps() {
  const W = 1024;
  const H = 256;
  const cAlb = document.createElement('canvas');
  cAlb.width = W; cAlb.height = H;
  const ctxA = cAlb.getContext('2d');

  const cBmp = document.createElement('canvas');
  cBmp.width = W; cBmp.height = H;
  const ctxB = cBmp.getContext('2d');

  // 暗红胡桃木木纹底色
  const woodGrad = ctxA.createLinearGradient(0, 0, 0, H);
  woodGrad.addColorStop(0, '#4b2114');
  woodGrad.addColorStop(0.24, '#7a3721');
  woodGrad.addColorStop(0.50, '#8f4328');
  woodGrad.addColorStop(0.76, '#642c19');
  woodGrad.addColorStop(1, '#36160d');
  ctxA.fillStyle = woodGrad;
  ctxA.fillRect(0, 0, W, H);

  for (let i = 0; i < 180; i++) {
    const y = (i / 180) * H;
    ctxA.fillStyle = i % 2 === 0 ? 'rgba(32,12,6,0.12)' : 'rgba(180,108,68,0.08)';
    ctxA.fillRect(0, y, W, 1.5);
  }

  ctxB.fillStyle = '#383838';
  ctxB.fillRect(0, 0, W, H);

  // 上下金色镶边线条
  for (const y of [44, 56, 200, 212]) {
    ctxA.fillStyle = '#e7bd72';
    ctxA.fillRect(0, y, W, 4);
    ctxB.fillStyle = '#d8d8d8';
    ctxB.fillRect(0, y, W, 5);
  }

  // 巴洛克鎏金卷草浮雕循环纹样（12 组对称 S 型卷草 + 菱形星徽）
  const repeats = 12;
  const segW = W / repeats;
  for (let r = 0; r < repeats; r++) {
    const ox = r * segW;
    const drawScroll = (ctx, strokeCol, width) => {
      ctx.save();
      ctx.translate(ox, H * 0.5);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';

      // 左旋与右旋对称 S 卷草
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(segW * 0.5, 0);
        ctx.bezierCurveTo(
          segW * (0.5 + dir * 0.16), -46,
          segW * (0.5 + dir * 0.42), -44,
          segW * (0.5 + dir * 0.40), -10
        );
        ctx.bezierCurveTo(
          segW * (0.5 + dir * 0.38), 18,
          segW * (0.5 + dir * 0.18), 14,
          segW * (0.5 + dir * 0.24), -8
        );
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(segW * 0.5, 0);
        ctx.bezierCurveTo(
          segW * (0.5 + dir * 0.16), 46,
          segW * (0.5 + dir * 0.42), 44,
          segW * (0.5 + dir * 0.40), 10
        );
        ctx.stroke();
      }

      // 中心巴洛克叶徽
      ctx.fillStyle = strokeCol;
      ctx.beginPath();
      ctx.moveTo(segW * 0.5, -24);
      ctx.quadraticCurveTo(segW * 0.58, 0, segW * 0.5, 24);
      ctx.quadraticCurveTo(segW * 0.42, 0, segW * 0.5, -24);
      ctx.fill();
      ctx.restore();
    };
    drawScroll(ctxA, '#2e1008', 11);
    drawScroll(ctxA, '#f0c97e', 6.5);
    drawScroll(ctxA, '#fff0c4', 2.2);
    drawScroll(ctxB, '#f5f5f5', 9.5);
  }

  const map = new THREE.CanvasTexture(cAlb);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBmp);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;
  return { map, bumpMap };
}

const softGlowTex = createSoftGlowTex();
const warmGlowTex = createSoftGlowTex('rgba(255,244,200,1)', 'rgba(255,178,76,0.52)');
const crystalFlakeTex = createCrystalFlakeTex();

// ── 5. 极光星空穹顶 + 远景蓝雾雪松林 + 绵软雪地 ─────────────────────────────────
const auroraUniforms = { uTime: { value: 0 } };
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(72, 48, 32),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: auroraUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.02 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 zenith = vec3(0.015, 0.055, 0.16);
        vec3 midSky = vec3(0.045, 0.17, 0.38);
        vec3 horizon = vec3(0.16, 0.36, 0.62);
        vec3 col = mix(horizon, midSky, smoothstep(0.45, 0.68, h));
        col = mix(col, zenith, smoothstep(0.62, 0.96, h));

        // 流动的极光幕带（青绿 + 孔雀蓝，还原视频中梦幻极光夜空）
        if (d.y > -0.02) {
          float ang = atan(d.z, d.x);
          float band1 = fbm(vec2(ang * 2.3 + uTime * 0.055, d.y * 3.8 - uTime * 0.04));
          float band2 = fbm(vec2(ang * 4.1 - uTime * 0.04, d.y * 5.2 + uTime * 0.03));
          float curtain = smoothstep(0.42, 0.80, band1 * 0.68 + band2 * 0.45);
          float vMask = smoothstep(0.02, 0.24, d.y) * smoothstep(0.78, 0.22, d.y);
          float rays = 0.65 + 0.35 * sin(ang * 18.0 + band2 * 6.0 + uTime * 0.6);
          vec3 aurCol = mix(vec3(0.10, 0.92, 0.72), vec3(0.24, 0.64, 1.0), band2);
          col += aurCol * curtain * vMask * rays * 0.72;
        }

        // 闪烁繁星
        vec2 starUv = vec2(atan(d.z, d.x) * 42.0, asin(clamp(d.y, -1.0, 1.0)) * 42.0);
        vec2 cell = floor(starUv);
        vec2 f = fract(starUv) - 0.5;
        float rnd = hash(cell);
        if (rnd > 0.965 && d.y > 0.04) {
          float dist = length(f);
          float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 40.0);
          float star = smoothstep(0.18, 0.0, dist) * twinkle * smoothstep(0.04, 0.22, d.y);
          col += vec3(0.85, 0.94, 1.0) * star * 1.15;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
);
scene.add(skyDome);

// 绵软远景雪原地形（居中下沉承托高精雕花木桌，外围缓缓隆起形成阿尔卑斯冰川雪谷）
const groundGeo = new THREE.PlaneGeometry(120, 120, 96, 96);
groundGeo.rotateX(-Math.PI / 2);
{
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const ripple = Math.sin(x * 0.28) * Math.cos(z * 0.25) * 0.32 + Math.sin((x + z) * 0.12) * 0.45;
    const farRise = Math.max(0, (r - 13.5) * 0.22);
    pos.setY(i, -2.92 + ripple * Math.min(1, r / 7.0) + farRise);
  }
  groundGeo.computeVertexNormals();
}
const snowGroundMat = new THREE.MeshStandardMaterial({
  color: 0xc8e2fb,
  roughness: 0.78,
  metalness: 0.06,
});
const groundMesh = new THREE.Mesh(groundGeo, snowGroundMat);
groundMesh.receiveShadow = true;
scene.add(groundMesh);

// 远景 360° 阿尔卑斯覆雪山峰环带（赋予任意视角电影级景深与天际线轮廓）
{
  // 高精 28×10 细分阿尔卑斯褶皱雪峰（自然山脊刃脊 + 坡度/海拔混合雪线顶点着色，彻底告别 7 边圆锥）
  const mtnGroup = new THREE.Group();
  const peakMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04,
  });
  const rockCol = new THREE.Color(0x132a4b);
  const slopeCol = new THREE.Color(0x284e7c);
  const snowCol = new THREE.Color(0xbce0fb);
  const tmpCol = new THREE.Color();

  function buildAlpinePeakGeo(rad, h, seed) {
    const geo = new THREE.ConeGeometry(rad, h, 28, 10, true);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const yNorm = (vy + h * 0.5) / h; // 0(bottom) .. 1(peak)
      const ang = Math.atan2(vz, vx);
      const ridge1 = Math.abs(Math.sin(ang * 3.0 + seed * 1.7 + yNorm * 1.1));
      const ridge2 = Math.sin(ang * 7.0 - seed * 2.3 + yNorm * 2.6) * 0.5 + 0.5;
      const ridge3 = Math.cos(ang * 11.0 + seed * 4.1 - yNorm * 3.4) * 0.5 + 0.5;
      const radialMul = 1.0 + (ridge1 * 0.24 + ridge2 * 0.14 + ridge3 * 0.06 - 0.20) * (1.0 - yNorm * 0.72);
      const nx = vx * radialMul;
      const nz = vz * radialMul;
      const ny = vy + (ridge1 - 0.5) * 0.55 * yNorm * (1.0 - yNorm * 0.5);
      pos.setXYZ(i, nx, ny, nz);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const yNorm = (pos.getY(i) + h * 0.5) / h;
      const up = Math.max(0, nrm.getY(i));
      const snowMix = THREE.MathUtils.clamp((yNorm - 0.36) * 1.85 + (up - 0.38) * 0.85, 0, 1);
      tmpCol.copy(rockCol).lerp(slopeCol, THREE.MathUtils.clamp(yNorm * 1.1, 0, 1)).lerp(snowCol, snowMix * snowMix);
      cols[i * 3] = tmpCol.r;
      cols[i * 3 + 1] = tmpCol.g;
      cols[i * 3 + 2] = tmpCol.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return geo;
  }

  const peakCount = 24;
  for (let i = 0; i < peakCount; i++) {
    const ang = (i / peakCount) * Math.PI * 2 + (i % 3) * 0.06;
    const dist = 36 + (i % 4) * 5.2;
    const h = 11.8 + ((i * 29) % 10) * 1.48;
    const rad = 7.6 + ((i * 17) % 5) * 1.45;
    const peakGeo = buildAlpinePeakGeo(rad, h, i * 1.37 + 0.5);
    const peakMesh = new THREE.Mesh(peakGeo, peakMat);
    peakMesh.position.set(Math.cos(ang) * dist, -2.3 + h * 0.45, Math.sin(ang) * dist);
    peakMesh.rotation.y = ang * 1.9;
    mtnGroup.add(peakMesh);
  }
  scene.add(mtnGroup);
}

// 远景环绕高精多分支雪松林（合并 6 层辐射下垂松枝瓣 + 厚雪覆瓣 + 实木树干，单棵 ~2000 面，仅 3 Draw Calls）
{
  function mergeNonIndexedGeos(list) {
    let totalVerts = 0;
    const prepared = list.map((g) => {
      const ni = g.index ? g.toNonIndexed() : g.clone();
      if (!ni.attributes.normal) ni.computeVertexNormals();
      totalVerts += ni.attributes.position.count;
      return ni;
    });
    const pos = new Float32Array(totalVerts * 3);
    const nrm = new Float32Array(totalVerts * 3);
    const col = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of prepared) {
      const cnt = g.attributes.position.count;
      pos.set(g.attributes.position.array, offset * 3);
      nrm.set(g.attributes.normal.array, offset * 3);
      if (g.attributes.color) {
        col.set(g.attributes.color.array, offset * 3);
      } else {
        for (let k = 0; k < cnt * 3; k++) col[offset * 3 + k] = 1.0;
      }
      offset += cnt;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }

  function colorizeGeo(geo, fn) {
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      fn(pos.getX(i), pos.getY(i), pos.getZ(i), c);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return geo;
  }

  // 构建一棵高精北欧覆雪冷杉（树干 + 6 层交错辐射松枝簇 + 蓬松覆雪枝瓣）
  function buildHighPolyPineGeometries() {
    const trunkGeos = [];
    const foliageGeos = [];
    const snowGeos = [];

    // 1) 真实圆柱渐细树干（带自然根部外扩）
    const trunk = new THREE.CylinderGeometry(0.08, 0.23, 2.3, 12, 4);
    trunk.translate(0, 1.15, 0);
    {
      const p = trunk.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const rootFlare = y < 0.55 ? 1.0 + Math.pow(1.0 - y / 0.55, 2) * 0.32 : 1.0;
        p.setX(i, p.getX(i) * rootFlare);
        p.setZ(i, p.getZ(i) * rootFlare);
      }
      trunk.computeVertexNormals();
    }
    trunkGeos.push(colorizeGeo(trunk, (_x, y, _z, c) => {
      c.setHex(0x2a1c14).multiplyScalar(0.75 + Math.min(1, y / 2.2) * 0.35);
    }));

    // 2) 6 层辐射松枝簇 + 枝梢蓬松雪帽
    const layers = [
      { y: 1.08, r: 1.52, h: 1.18, boughs: 9, droop: 0.36, snowThk: 0.24 },
      { y: 1.98, r: 1.32, h: 1.08, boughs: 8, droop: 0.32, snowThk: 0.23 },
      { y: 2.82, r: 1.10, h: 0.96, boughs: 8, droop: 0.28, snowThk: 0.22 },
      { y: 3.58, r: 0.88, h: 0.84, boughs: 7, droop: 0.24, snowThk: 0.20 },
      { y: 4.24, r: 0.64, h: 0.72, boughs: 6, droop: 0.19, snowThk: 0.18 },
      { y: 4.82, r: 0.42, h: 0.62, boughs: 5, droop: 0.14, snowThk: 0.16 },
    ];
    const _m = new THREE.Matrix4();
    const _q = new THREE.Quaternion();
    const _e = new THREE.Euler();
    const _p = new THREE.Vector3();
    const _s = new THREE.Vector3();

    const innerPine = new THREE.Color(0x071a2b);
    const outerPine = new THREE.Color(0x18485e);
    const tipPine = new THREE.Color(0x276278);

    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      // 每层中心厚实针叶裙摆（18 边波形锯齿轮廓，无硬直圆锥感）
      const skirt = new THREE.ConeGeometry(L.r * 0.82, L.h, 18, 3);
      {
        const sp = skirt.attributes.position;
        for (let i = 0; i < sp.count; i++) {
          const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
          const ang = Math.atan2(z, x);
          const yFrac = (y + L.h * 0.5) / L.h; // 0 bottom .. 1 top
          const frill = 1.0 + Math.sin(ang * L.boughs + li * 1.4) * 0.18 * (1.0 - yFrac)
            + Math.cos(ang * (L.boughs * 2) - li) * 0.06 * (1.0 - yFrac);
          const sag = (1.0 - yFrac) * L.droop * (0.55 + 0.45 * Math.sin(ang * L.boughs + li * 1.4));
          sp.setXYZ(i, x * frill, y - sag * 0.45, z * frill);
        }
        skirt.computeVertexNormals();
      }
      skirt.translate(0, L.y + L.h * 0.35, 0);
      foliageGeos.push(colorizeGeo(skirt, (x, y, z, c) => {
        const rr = Math.min(1, Math.hypot(x, z) / Math.max(0.2, L.r));
        c.copy(innerPine).lerp(outerPine, rr).lerp(tipPine, Math.max(0, rr - 0.65) * 1.2);
      }));

      // 放射状独立下垂大松枝（每根枝条为有机压扁针叶束 + 顶面蓬松覆雪瓣）
      for (let bi = 0; bi < L.boughs; bi++) {
        const ang = (bi / L.boughs) * Math.PI * 2 + li * 0.52 + ((bi * 7 + li * 3) % 5) * 0.04;
        const bLen = L.r * (0.76 + ((bi * 13 + li * 5) % 4) * 0.09);
        const bRad = L.r * 0.25;

        const bough = new THREE.ConeGeometry(bRad, bLen, 7, 2);
        bough.rotateZ(-Math.PI * 0.5); // 尖端沿 +X 伸出
        bough.translate(bLen * 0.42, 0, 0);
        // 微微向上弯翘的北欧云杉枝梢 + 压扁截面
        {
          const bp = bough.attributes.position;
          for (let i = 0; i < bp.count; i++) {
            const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
            const t = Math.max(0, Math.min(1, x / Math.max(0.1, bLen)));
            const arcY = -Math.sin(t * Math.PI * 0.85) * L.droop * 0.65 + t * t * 0.12;
            bp.setXYZ(i, x, y * 0.56 + arcY, z * 1.18);
          }
          bough.computeVertexNormals();
        }
        _e.set(0, -ang, -0.18 - L.droop * 0.32, 'YXZ');
        _q.setFromEuler(_e);
        _p.set(Math.cos(ang) * (L.r * 0.16), L.y + 0.12, Math.sin(ang) * (L.r * 0.16));
        _s.set(1, 1, 1);
        _m.compose(_p, _q, _s);
        bough.applyMatrix4(_m);
        foliageGeos.push(colorizeGeo(bough, (x, _y, z, c) => {
          const rr = Math.min(1, Math.hypot(x, z) / Math.max(0.25, L.r));
          c.copy(innerPine).lerp(outerPine, 0.35 + rr * 0.65).lerp(tipPine, Math.max(0, rr - 0.55));
        }));

        // 覆盖在松枝上表面的蓬松白雪垫
        const snowPad = new THREE.SphereGeometry(bRad * 0.82, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62);
        snowPad.scale(bLen / (bRad * 1.75), L.snowThk / (bRad * 0.82), 1.15);
        snowPad.translate(bLen * 0.46, bRad * 0.32, 0);
        snowPad.applyMatrix4(_m);
        snowGeos.push(colorizeGeo(snowPad, (x, y, z, c) => {
          const rr = Math.min(1, Math.hypot(x, z) / Math.max(0.25, L.r));
          c.setRGB(0.82 + rr * 0.14, 0.90 + rr * 0.08, 0.98);
        }));
      }
    }

    // 3) 树顶纤细雪冠尖梢
    const spire = new THREE.ConeGeometry(0.28, 0.92, 12, 3);
    spire.translate(0, 5.55, 0);
    foliageGeos.push(colorizeGeo(spire, (_x, y, _z, c) => {
      c.copy(outerPine).lerp(tipPine, Math.min(1, (y - 5.1) / 0.9));
    }));
    const spireSnow = new THREE.ConeGeometry(0.24, 0.56, 12, 2);
    spireSnow.translate(0, 5.76, 0);
    snowGeos.push(colorizeGeo(spireSnow, (_x, _y, _z, c) => { c.setRGB(0.92, 0.96, 1.0); }));

    return {
      trunkGeo: mergeNonIndexedGeos(trunkGeos),
      foliageGeo: mergeNonIndexedGeos(foliageGeos),
      snowGeo: mergeNonIndexedGeos(snowGeos),
    };
  }

  const treeCount = 96;
  const { trunkGeo, foliageGeo, snowGeo } = buildHighPolyPineGeometries();
  const trunkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 });
  const pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.03 });
  const snowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.05 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const foliageInst = new THREE.InstancedMesh(foliageGeo, pineMat, treeCount);
  const snowInst = new THREE.InstancedMesh(snowGeo, snowMat, treeCount);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eu = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const tint = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2 + (i % 5) * 0.045;
    const rad = 13.8 + (i % 8) * 2.55;
    const sc = 0.74 + ((i * 23) % 10) * 0.115;
    const baseY = -2.55 + Math.max(0, (rad - 13.2) * 0.20);
    p.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
    const tiltX = (((i * 19) % 11) - 5) * 0.012;
    const tiltZ = (((i * 29) % 11) - 5) * 0.012;
    eu.set(tiltX, ang * 1.7 + (i % 7) * 0.9, tiltZ, 'YXZ');
    q.setFromEuler(eu);
    s.set(sc * (0.86 + (i % 3) * 0.08), sc * (0.94 + (i % 4) * 0.05), sc * (0.86 + ((i + 1) % 3) * 0.08));
    m4.compose(p, q, s);
    trunkInst.setMatrixAt(i, m4);
    foliageInst.setMatrixAt(i, m4);
    snowInst.setMatrixAt(i, m4);
    const shade = 0.84 + ((i * 37) % 10) * 0.032;
    tint.setRGB(shade, shade * 1.03, shade * 1.06);
    foliageInst.setColorAt(i, tint);
  }
  for (const inst of [trunkInst, foliageInst, snowInst]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
    inst.frustumCulled = false;
    scene.add(inst);
  }
}

// 远方山谷暖灯星点（360° 环视可见雪林深处点点冬夜暖窗灯火）
{
  const glowCount = 26;
  const villageLights = new THREE.Group();
  for (let i = 0; i < glowCount; i++) {
    const a = (i / glowCount) * Math.PI * 2 + 0.15;
    const r = 18.5 + (i % 5) * 3.4;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        color: i % 3 === 0 ? 0xffb85c : 0xffd788,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    sp.position.set(Math.cos(a) * r, -1.1 + (i % 4) * 0.45 + Math.max(0, (r - 15) * 0.14), Math.sin(a) * r);
    const sc = 0.55 + (i % 3) * 0.32;
    sp.scale.set(sc, sc, 1);
    villageLights.add(sp);
  }
  scene.add(villageLights);
}

// 飘荡的冬夜蓝雾团（烘托雕花木桌外围与雪原的梦幻雪雾）
const mistSprites = [];
const mistTex = createSoftGlowTex('rgba(165,214,255,0.24)', 'rgba(98,164,230,0.09)');
for (let i = 0; i < 16; i++) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.46,
    })
  );
  const ang = (i / 16) * Math.PI * 2;
  const r = 5.4 + (i % 4) * 2.2;
  sp.position.set(Math.cos(ang) * r, -1.65 + (i % 3) * 0.35, Math.sin(ang) * r);
  const sc = 6.0 + (i % 3) * 2.4;
  sp.scale.set(sc * 1.4, sc * 0.55, 1);
  scene.add(sp);
  mistSprites.push({ sp, baseX: sp.position.x, phase: i * 0.9 });
}

// ── 5B. 水晶球周边高精 Blender 5.3.0 雕花木桌与 360° 圣诞静物场景 (`winter_stage.glb`) ─
const stageRoot = new THREE.Group();
scene.add(stageRoot);

// 桌面三支复古黄铜烛台的实时动态摇曳暖光（真实照亮水晶球侧面、红釉马克杯与松枝花环）
const stageCandleLightL = new THREE.PointLight(0xff9c3e, 3.4, 8.5, 1.55);
stageCandleLightL.position.set(-2.52, -0.18, -0.62);
stageRoot.add(stageCandleLightL);

const stageCandleLightR = new THREE.PointLight(0xffa448, 2.4, 7.5, 1.6);
stageCandleLightR.position.set(2.48, -0.45, -1.08);
stageRoot.add(stageCandleLightR);

const stageFlameHalos = [];
for (const [fx, fy, fz, sc] of [
  [-2.38, -0.24, -0.88, 0.52],
  [-2.82, -0.60, -0.34, 0.44],
  [ 2.48, -0.46, -1.08, 0.48],
]) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: 0xffb64e,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  sp.position.set(fx, fy, fz);
  sp.scale.set(sc, sc, 1);
  stageRoot.add(sp);
  stageFlameHalos.push({ sp, baseScale: sc, phase: fx * 2.1 + fz });
}

let stageLoaded = false;
let stageFlameMat = null;
let stageFairyMat = null;
{
  const stageLoader = new GLTFLoader();
  stageLoader.setMeshoptDecoder(MeshoptDecoder);
  stageLoader.load(
    './winter_stage.glb?v=20261214b',
    (gltf) => {
      const stg = gltf.scene;
      stageFlameMat = new THREE.MeshStandardMaterial({
        color: 0xfff0b0,
        emissive: 0xff9a24,
        emissiveIntensity: 3.4,
        roughness: 0.18,
        toneMapped: false,
      });
      stageFairyMat = new THREE.MeshStandardMaterial({
        color: 0xfff5d4,
        emissive: 0xffc656,
        emissiveIntensity: 2.9,
        roughness: 0.16,
        toneMapped: false,
      });
      stg.traverse((obj) => {
        if (!obj.isMesh) return;
        const n = obj.name || '';
        if (n.includes('FlameGlow')) {
          obj.material = stageFlameMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
          return;
        }
        if (n.includes('FairyGlow')) {
          obj.material = stageFairyMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
          return;
        }
        obj.castShadow = !n.includes('Tabletop');
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material.envMapIntensity = n.includes('Props') ? 1.45 : 1.15;
          obj.material.needsUpdate = true;
        }
      });
      stageRoot.add(stg);
      stageLoaded = true;
    },
    undefined,
    (err) => {
      console.warn('[snow-globe] stage GLB load skipped:', err);
    }
  );
}

// ── 6. 水晶球主体组（Blender 5.3.0 精模 GLB + 实时焦散光环 + 烟囱微烟 + 绯红丝带 + 双层物理玻璃穹顶） ─
const globeRoot = new THREE.Group();
scene.add(globeRoot);

// 实时地面接触软影 + 水晶球折射焦散光环（铺设于底座脚下雪面）
const causticUniforms = { uTime: auroraUniforms.uTime };
const causticPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(5.6, 5.6),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: causticUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        // 底座下方柔暗接触阴影（增加扎实落地感）
        float contact = smoothstep(0.62, 0.30, r) * 0.58;
        // 水晶球折射投射在四周雪面上的冰蓝与暖金焦散波纹环
        float ring = exp(-pow((r - 0.68) * 7.2, 2.0));
        float wave = 0.55 + 0.45 * sin(ang * 7.0 + uTime * 0.85) * cos(ang * 4.0 - uTime * 0.55);
        float warmPatch = smoothstep(0.15, 0.95, cos(ang - 0.85)) * ring * 0.45;
        vec3 causticCol = mix(vec3(0.36, 0.82, 1.0), vec3(1.0, 0.78, 0.42), warmPatch);
        float causticAlpha = ring * wave * 0.30;
        vec3 col = mix(vec3(0.02, 0.05, 0.11), causticCol, causticAlpha / max(0.001, contact + causticAlpha));
        float alpha = clamp(contact + causticAlpha, 0.0, 0.72) * smoothstep(1.0, 0.84, r);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
);
causticPlane.rotation.x = -Math.PI / 2;
causticPlane.position.y = -1.505;
causticPlane.renderOrder = 1;
globeRoot.add(causticPlane);

// 双容器：procModelGroup（首帧瞬时占位/离线兜底） vs glbModelGroup（Blender 5.3.0 精雕概念图实模）
const procModelGroup = new THREE.Group();
const glbModelGroup = new THREE.Group();
glbModelGroup.visible = false;
globeRoot.add(procModelGroup, glbModelGroup);

// 6A) 雕花暗红胡桃木鎏金卷草底座（兜底容器）
const baseMaps = createOrnateBaseMaps();
const baseProfile = [
  new THREE.Vector2(0.01, -1.52),
  new THREE.Vector2(1.42, -1.52),
  new THREE.Vector2(1.48, -1.45),
  new THREE.Vector2(1.43, -1.36),
  new THREE.Vector2(1.30, -1.30),
  new THREE.Vector2(1.33, -1.04),
  new THREE.Vector2(1.36, -0.92),
  new THREE.Vector2(1.26, -0.84),
  new THREE.Vector2(1.18, -0.78),
  new THREE.Vector2(1.22, -0.72),
  new THREE.Vector2(1.10, -0.68),
];
const baseGeo = new THREE.LatheGeometry(baseProfile, 72);
const baseMat = new THREE.MeshStandardMaterial({
  map: baseMaps.map,
  bumpMap: baseMaps.bumpMap,
  bumpScale: 0.032,
  roughness: 0.38,
  metalness: 0.34,
});
const baseMesh = new THREE.Mesh(baseGeo, baseMat);
baseMesh.castShadow = true;
baseMesh.receiveShadow = true;
procModelGroup.add(baseMesh);

// 上下古铜鎏金饰圈（兜底容器）
const goldTrimMat = new THREE.MeshStandardMaterial({
  color: 0xe6bc6c,
  roughness: 0.26,
  metalness: 0.88,
});
for (const [rad, tube, y] of [
  [1.22, 0.026, -0.75],
  [1.35, 0.024, -0.92],
  [1.35, 0.024, -1.28],
  [1.46, 0.022, -1.46],
]) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, tube, 14, 72), goldTrimMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  procModelGroup.add(ring);
}

// 6B) 从底座两侧优雅垂坠飘动的绯红丝带（概念图双侧柔滑红绸带，随风轻摆）
const ribbonGeo = new THREE.PlaneGeometry(3.4, 0.34, 40, 4);
const ribbonPosBase = new Float32Array(ribbonGeo.attributes.position.array);
const ribbonMat = new THREE.MeshPhysicalMaterial({
  color: 0xb61630,
  roughness: 0.34,
  metalness: 0.08,
  sheen: 0.85,
  sheenColor: new THREE.Color(0xff526c),
  sheenRoughness: 0.38,
  side: THREE.DoubleSide,
});
const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
ribbonMesh.position.set(-2.32, -1.44, 0.42);
ribbonMesh.rotation.set(-Math.PI * 0.43, 0.16, -0.14);
ribbonMesh.castShadow = true;
ribbonMesh.receiveShadow = true;
globeRoot.add(ribbonMesh);

// 底座右后方探出的覆雪松枝（兜底容器；GLB 加载后改用精雕霜雪松枝与双松果）
{
  const branchGrp = new THREE.Group();
  branchGrp.position.set(1.42, -1.46, -0.35);
  branchGrp.rotation.set(0.1, -0.45, -0.14);
  const pineDark = new THREE.MeshStandardMaterial({ color: 0x1e4d3a, roughness: 0.82 });
  const snowWhite = new THREE.MeshStandardMaterial({ color: 0xf0f8ff, roughness: 0.72 });
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.14 - t * 0.06, 0.34, 6), pineDark);
    tuft.position.set(t * 0.92, Math.sin(t * 2.5) * 0.05, (i % 2 ? 1 : -1) * 0.08);
    tuft.rotation.set((i % 2 ? 0.3 : -0.3), 0, -Math.PI * 0.42);
    branchGrp.add(tuft);
    const frost = new THREE.Mesh(new THREE.SphereGeometry(0.065 - t * 0.025, 6, 5), snowWhite);
    frost.scale.set(1.3, 0.45, 1.1);
    frost.position.set(t * 0.92, 0.055, (i % 2 ? 1 : -1) * 0.06);
    branchGrp.add(frost);
  }
  procModelGroup.add(branchGrp);
}

// 6C) 球内微缩世界（兜底容器：GLB 异步加载完成后无缝切入 Blender 5.3.0 精雕雪国世界）
const insideGroup = new THREE.Group();
procModelGroup.add(insideGroup);

// 球内共享实时动效容器（无论 GLB 还是兜底均持续运行：树顶星光晕、球内暖灯、烟囱炊烟、650 粒飘雪）
const globeFxGroup = new THREE.Group();
globeRoot.add(globeFxGroup);

// 球内多路暖色实时灯光（照亮精雕木屋前廊、背面石烟囱暖窗、圣诞树彩球与雪坡）
const glbCabinFrontLight = new THREE.PointLight(0xffa43c, 2.8, 3.0, 1.65);
glbCabinFrontLight.position.set(0.36, -0.15, 0.48);
globeFxGroup.add(glbCabinFrontLight);

const glbCabinBackLight = new THREE.PointLight(0xff9c38, 2.2, 2.6, 1.65);
glbCabinBackLight.position.set(0.54, -0.14, -0.46);
globeFxGroup.add(glbCabinBackLight);

const glbTreeLight = new THREE.PointLight(0xffc45c, 2.45, 3.5, 1.55);
glbTreeLight.position.set(-0.50, 0.42, 0.14);
globeFxGroup.add(glbTreeLight);

// 球内桥头微缩路灯暖光源 + 球顶极光冷蓝塑形光（冷暖撞色雕刻微缩雪坡立体感）
const glbLampLight = new THREE.PointLight(0xffb448, 1.55, 2.35, 1.65);
glbLampLight.position.set(0.04, -0.02, 0.40);
globeFxGroup.add(glbLampLight);

const glbAuroraCoolFill = new THREE.PointLight(0x6ecaff, 1.18, 4.0, 1.45);
glbAuroraCoolFill.position.set(-0.68, 1.24, -0.58);
globeFxGroup.add(glbAuroraCoolFill);

const glbStarHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: warmGlowTex, color: 0xffe088, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 })
);
glbStarHalo.position.set(-0.50, 1.14, -0.06);
glbStarHalo.scale.set(0.58, 0.58, 1);
globeFxGroup.add(glbStarHalo);

// 木屋石砌烟囱袅袅炊烟（严格对齐概念图烟囱顶口，柔和上升消散）
const smokeTex = createSoftGlowTex('rgba(225,240,255,0.42)', 'rgba(180,212,245,0.14)');
const chimneySmokePuffs = [];
const CHIMNEY_ORIGIN = new THREE.Vector3(0.58, 0.58, -0.34);
for (let i = 0; i < 14; i++) {
  const sm = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: smokeTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.0,
    })
  );
  globeFxGroup.add(sm);
  chimneySmokePuffs.push({ sp: sm, phase: i / 14, driftX: (i % 2 ? 1 : -1) * 0.05 });
}

// 异步加载 Blender 5.3.0 精雕概念图实模 (`winter_snowglobe.glb`)
let glbLoaded = false;
let glbGlowMat = null;
{
  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  gltfLoader.load(
    './winter_snowglobe.glb?v=20261218r17',
    (gltf) => {
      const model = gltf.scene;
      glbGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfff4c6,
        emissive: 0xffae34,
        emissiveIntensity: 2.85,
        roughness: 0.18,
        metalness: 0.12,
        toneMapped: false,
      });
      model.traverse((obj) => {
        if (!obj.isMesh) return;
        const n = obj.name || '';
        if (n.includes('GlassDome')) {
          obj.visible = false; // 交由下方双层物理光学穹顶 + 弧形窗格反射着色器渲染
          return;
        }
        if (n.includes('Glow')) {
          obj.material = glbGlowMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
          return;
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          const mn = m.name || '';
          const isFoliage = /foliage|sprig/i.test(n) || /foliage|sprig/i.test(mn) || (m.alphaTest || 0) > 0;
          if (isFoliage) {
            m.side = THREE.DoubleSide;
            m.alphaTest = Math.min(0.24, Math.max(0.18, m.alphaTest || 0.24));
            m.transparent = false;
            m.depthWrite = true;
            m.envMapIntensity = 0.85;
          } else if (/ice/i.test(mn)) {
            m.roughness = 0.08;
            m.envMapIntensity = 2.05;
          } else {
            m.envMapIntensity = n.includes('Pedestal') ? 1.65 : 1.24;
          }
          m.needsUpdate = true;
        }
      });
      glbModelGroup.add(model);
      glbModelGroup.visible = true;
      procModelGroup.visible = false;
      glbLoaded = true;
    },
    undefined,
    (err) => {
      console.warn('[snow-globe] GLB fallback to procedural:', err);
    }
  );
}

// 球内厚雪底座丘陵
const innerSnowGeo = new THREE.CylinderGeometry(1.34, 1.12, 0.24, 48, 4);
{
  const pos = innerSnowGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0.04) {
      const hill = Math.sin(x * 2.4) * 0.035 + Math.cos(z * 2.6) * 0.03 + Math.exp(-(x * x + z * z) * 0.7) * 0.055;
      pos.setY(i, y + hill);
    }
  }
  innerSnowGeo.computeVertexNormals();
}
const innerSnowMat = new THREE.MeshStandardMaterial({
  color: 0xf4f9ff,
  roughness: 0.68,
  metalness: 0.04,
});
const innerSnowMesh = new THREE.Mesh(innerSnowGeo, innerSnowMat);
innerSnowMesh.position.y = -0.62;
innerSnowMesh.receiveShadow = true;
insideGroup.add(innerSnowMesh);

// ── 球内英雄圣诞树（左中 C 位：7 层蓬松覆雪枝叶 + 耀眼金星 + 48 颗动态彩灯 + 反射彩球） ──
const treeGroup = new THREE.Group();
treeGroup.position.set(-0.24, -0.50, -0.02);
insideGroup.add(treeGroup);

const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b2b18, roughness: 0.9 });
const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 0.34, 10), trunkMat);
trunk.position.y = 0.16;
treeGroup.add(trunk);

const pineTierMat = new THREE.MeshStandardMaterial({ color: 0x164a32, roughness: 0.82 });
const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.65 });
const tierSpecs = [
  { y: 0.34, r: 0.56, h: 0.36 },
  { y: 0.56, r: 0.49, h: 0.34 },
  { y: 0.77, r: 0.42, h: 0.32 },
  { y: 0.97, r: 0.34, h: 0.30 },
  { y: 1.16, r: 0.26, h: 0.27 },
  { y: 1.33, r: 0.18, h: 0.24 },
  { y: 1.48, r: 0.11, h: 0.20 },
];
for (let tIdx = 0; tIdx < tierSpecs.length; tIdx++) {
  const { y, r, h } = tierSpecs[tIdx];
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), pineTierMat);
  cone.position.y = y;
  cone.rotation.y = tIdx * 0.45;
  cone.castShadow = true;
  treeGroup.add(cone);
  // 蓬松雪檐与枝梢雪点
  const snowCone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, h * 0.42, 14), snowCapMat);
  snowCone.position.y = y + h * 0.28;
  snowCone.rotation.y = tIdx * 0.45 + 0.2;
  treeGroup.add(snowCone);
}

// 树顶耀眼 3D 五角金星（Bloom 发光焦点）
function createStarGeometry(outerR = 0.13, innerR = 0.056, depth = 0.04) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  geo.center();
  return geo;
}
const starMat = new THREE.MeshStandardMaterial({
  color: 0xffe484,
  emissive: 0xffb830,
  emissiveIntensity: 2.6,
  roughness: 0.2,
  metalness: 0.5,
  toneMapped: false,
});
const starMesh = new THREE.Mesh(createStarGeometry(0.135, 0.058, 0.036), starMat);
starMesh.position.y = 1.66;
treeGroup.add(starMesh);

const starHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: warmGlowTex, color: 0xffd26a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 })
);
starHalo.position.set(0, 1.66, 0);
starHalo.scale.set(0.62, 0.62, 1);
treeGroup.add(starHalo);

const treeWarmLight = new THREE.PointLight(0xffb54a, 2.2, 3.6, 1.6);
treeWarmLight.position.set(-0.22, 0.45, 0.12);
insideGroup.add(treeWarmLight);

// 圣诞树反射彩球 & 闪烁串灯珠（48 颗灯珠 + 30 颗金属球）
const fairyLights = [];
const baublePalette = [0xe42c3b, 0xf2c24f, 0xd8ecff, 0x3ec68c];
const baubleMats = baublePalette.map(
  (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.16, metalness: 0.85 })
);
const baubleGeo = new THREE.SphereGeometry(0.032, 10, 8);
const bulbGeo = new THREE.SphereGeometry(0.018, 8, 6);
const bulbColors = [0xffe08a, 0xff9b4a, 0xff6258, 0x9cf0ff, 0xffeeb4];

for (let i = 0; i < 48; i++) {
  const u = i / 47;
  const ang = u * Math.PI * 11.5;
  const y = 0.26 + u * 1.26;
  const rad = (0.54 * (1 - u * 0.83)) + 0.02;
  const colHex = bulbColors[i % bulbColors.length];
  const mat = new THREE.MeshBasicMaterial({ color: colHex, toneMapped: false });
  const bulb = new THREE.Mesh(bulbGeo, mat);
  bulb.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
  treeGroup.add(bulb);
  fairyLights.push({ mesh: bulb, mat, baseCol: new THREE.Color(colHex), phase: i * 0.77 });

  if (i % 2 === 0 && i < 44) {
    const ba = ang + 0.55;
    const bRad = rad * 0.96;
    const bauble = new THREE.Mesh(baubleGeo, baubleMats[(i >> 1) % baubleMats.length]);
    bauble.position.set(Math.cos(ba) * bRad, y - 0.02, Math.sin(ba) * bRad);
    treeGroup.add(bauble);
  }
}

// 树下彩色礼盒与金色丝带 + 左前木栅栏
{
  const giftDefs = [
    { x: -0.45, z: 0.36, w: 0.16, h: 0.14, d: 0.14, col: 0xd7283c, rib: 0xf4cf6b, ry: 0.32 },
    { x: -0.22, z: 0.44, w: 0.19, h: 0.13, d: 0.15, col: 0xe6b54a, rib: 0xc92236, ry: -0.18 },
    { x: -0.02, z: 0.42, w: 0.13, h: 0.15, d: 0.13, col: 0x2b7e58, rib: 0xf4d87c, ry: 0.48 },
    { x: -0.60, z: 0.14, w: 0.15, h: 0.12, d: 0.15, col: 0xc7364c, rib: 0xffffff, ry: -0.42 },
    { x: -0.34, z: -0.44, w: 0.17, h: 0.14, d: 0.14, col: 0x2f5da8, rib: 0xf5d47a, ry: 0.25 },
  ];
  for (const g of giftDefs) {
    const grp = new THREE.Group();
    const boxM = new THREE.MeshStandardMaterial({ color: g.col, roughness: 0.48, metalness: 0.08 });
    const ribM = new THREE.MeshStandardMaterial({ color: g.rib, roughness: 0.28, metalness: 0.65 });
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, g.d), boxM));
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.008, g.h + 0.008, g.d * 0.18), ribM));
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(g.w * 0.18, g.h + 0.008, g.d + 0.008), ribM));
    grp.position.set(g.x, -0.49 + g.h * 0.5, g.z);
    grp.rotation.y = g.ry;
    insideGroup.add(grp);
  }

  // 微缩木栅栏（环绕左前雪地，还原视频细节）
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2b, roughness: 0.85 });
  for (let i = 0; i < 6; i++) {
    const a = 2.08 + i * 0.16;
    const r = 0.96;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.022), fenceMat);
    post.position.set(Math.cos(a) * r, -0.43, Math.sin(a) * r);
    post.rotation.y = -a + Math.PI / 2;
    insideGroup.add(post);
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.011, 6, 16, 0.82), fenceMat);
  rail.rotation.x = Math.PI / 2;
  rail.rotation.z = 2.07;
  rail.position.y = -0.40;
  insideGroup.add(rail);
}

// ── 球内温馨阿尔卑斯雪顶木屋（右侧 C 位，四面皆有温暖发光窗格，360° 无死角） ──
{
  const house = new THREE.Group();
  house.position.set(0.46, -0.49, 0.16);
  house.rotation.y = -0.34;
  insideGroup.add(house);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9b653d, roughness: 0.84 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.86 });
  const roofWoodMat = new THREE.MeshStandardMaterial({ color: 0x6c3e22, roughness: 0.82 });
  const glowWinMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b8,
    emissive: 0xffa634,
    emissiveIntensity: 2.35,
    roughness: 0.2,
    toneMapped: false,
  });

  // 墙体 + 石基座
  const stoneBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.08, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x7f7872, roughness: 0.92 })
  );
  stoneBase.position.y = 0.04;
  house.add(stoneBase);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.36, 0.52), wallMat);
  body.position.y = 0.25;
  body.castShadow = true;
  house.add(body);

  // 四角深木立柱
  for (const sx of [-0.30, 0.30]) {
    for (const sz of [-0.26, 0.26]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.38, 0.045), timberMat);
      col.position.set(sx, 0.25, sz);
      house.add(col);
    }
  }

  // 人字形厚雪屋顶（双坡木瓦 + 蓬松圆润厚雪毯）
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.31, 0);
  gableShape.lineTo(0.31, 0);
  gableShape.lineTo(0, 0.26);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.52, bevelEnabled: false });
  gableGeo.center();
  const gable = new THREE.Mesh(gableGeo, wallMat);
  gable.position.y = 0.56;
  house.add(gable);

  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.036, 0.64), roofWoodMat);
    slope.position.set(side * 0.19, 0.55, 0);
    slope.rotation.z = -side * 0.72;
    house.add(slope);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.068, 0.66), snowCapMat);
    snowRoof.position.set(side * 0.20, 0.585, 0);
    snowRoof.rotation.z = -side * 0.72;
    house.add(snowRoof);
  }
  const ridgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.66, 10), snowCapMat);
  ridgeSnow.rotation.x = Math.PI / 2;
  ridgeSnow.position.set(0, 0.72, 0);
  house.add(ridgeSnow);

  // 石砌烟囱 + 顶部雪帽
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.28, 0.11),
    new THREE.MeshStandardMaterial({ color: 0x7a6960, roughness: 0.92 })
  );
  chimney.position.set(0.16, 0.72, -0.10);
  house.add(chimney);
  const chimSnow = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.04, 0.135), snowCapMat);
  chimSnow.position.set(0.16, 0.87, -0.10);
  house.add(chimSnow);

  // 木门 + 门廊小拱窗 + 暖光壁灯
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.03), timberMat);
  door.position.set(0, 0.16, 0.262);
  house.add(door);
  const doorWin = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.08, 0.036), glowWinMat);
  doorWin.position.set(0, 0.21, 0.263);
  house.add(doorWin);

  // 添加带十字木棂的暖光窗函数（前后左右四面布置，360° 旋转观赏极其迷人）
  function addGlowingWindow(x, y, z, ry = 0, w = 0.115, h = 0.115) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = ry;
    wg.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.024, h + 0.024, 0.018), timberMat));
    wg.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.024), glowWinMat));
    wg.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, 0.012, 0.028), timberMat));
    wg.add(new THREE.Mesh(new THREE.BoxGeometry(0.012, h + 0.008, 0.028), timberMat));
    house.add(wg);
  }
  // 正面双窗 + 山墙阁楼窗
  addGlowingWindow(-0.18, 0.24, 0.264, 0, 0.11, 0.12);
  addGlowingWindow(0.18, 0.24, 0.264, 0, 0.11, 0.12);
  addGlowingWindow(0, 0.51, 0.264, 0, 0.085, 0.085);
  // 背面双窗（还原视频 00:08 旋转到木屋背面时的温馨暖窗）
  addGlowingWindow(-0.15, 0.24, -0.264, Math.PI, 0.12, 0.12);
  addGlowingWindow(0.15, 0.24, -0.264, Math.PI, 0.12, 0.12);
  // 左右侧墙窗
  addGlowingWindow(0.304, 0.24, 0.02, Math.PI / 2, 0.13, 0.12);
  addGlowingWindow(-0.304, 0.24, 0.02, -Math.PI / 2, 0.13, 0.12);

  // 木屋暖光溢出点光源
  const cabinSpill = new THREE.PointLight(0xff9c3b, 2.6, 2.8, 1.7);
  cabinSpill.position.set(0.0, 0.26, 0.42);
  house.add(cabinSpill);
  const cabinBackSpill = new THREE.PointLight(0xffa446, 1.5, 2.2, 1.7);
  cabinBackSpill.position.set(0.0, 0.26, -0.40);
  house.add(cabinBackSpill);
}

// 球内 3 棵环绕陪衬微缩雪松（让侧面与背面构图饱满）
for (const [tx, tz, sc] of [
  [-0.78, -0.22, 0.56],
  [0.14, -0.68, 0.62],
  [0.74, -0.38, 0.46],
]) {
  const mini = new THREE.Group();
  mini.position.set(tx, -0.50, tz);
  mini.scale.setScalar(sc);
  for (let k = 0; k < 4; k++) {
    const r = 0.34 - k * 0.07;
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, 0.34, 9), pineTierMat);
    c.position.y = 0.18 + k * 0.22;
    mini.add(c);
    const s = new THREE.Mesh(new THREE.ConeGeometry(r * 0.9, 0.14, 9), snowCapMat);
    s.position.y = 0.28 + k * 0.22;
    mini.add(s);
  }
  insideGroup.add(mini);
}

// 6D) 收藏级双层物理水晶玻璃穹顶（内壁凹面内反射 + 外壁清漆物理玻璃 + 边缘色散 Fresnel 与双弧形窗格高光）
const GLOBE_R = 1.62;
const GLOBE_CENTER_Y = 0.30;

const glassInnerMat = new THREE.MeshPhysicalMaterial({
  color: 0xdff2ff,
  roughness: 0.045,
  metalness: 0.0,
  ior: 1.52,
  transparent: true,
  opacity: 0.085,
  clearcoat: 0.85,
  clearcoatRoughness: 0.04,
  reflectivity: 0.9,
  envMapIntensity: 1.48,
  side: THREE.BackSide,
  depthWrite: false,
});
const glassInnerSphere = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R - 0.036, 56, 40), glassInnerMat);
glassInnerSphere.position.y = GLOBE_CENTER_Y;
glassInnerSphere.renderOrder = 5;
globeRoot.add(glassInnerSphere);

const glassOuterMat = new THREE.MeshPhysicalMaterial({
  color: 0xf0f8ff,
  roughness: 0.018,
  metalness: 0.0,
  transmission: 0.0,
  ior: 1.52,
  transparent: true,
  opacity: 0.15,
  clearcoat: 1.0,
  clearcoatRoughness: 0.012,
  reflectivity: 1.0,
  iridescence: 0.22,
  iridescenceIOR: 1.33,
  envMapIntensity: 2.38,
  depthWrite: false,
});
const glassSphere = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R, 64, 48), glassOuterMat);
glassSphere.position.y = GLOBE_CENTER_Y;
glassSphere.renderOrder = 6;
globeRoot.add(glassSphere);

// 光学铅晶玻璃 Fresnel 色散边缘 + 液体透镜厚壁双高光 + 极光冷光/底座暖光双色内反射
const glassRimMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: auroraUniforms.uTime },
  vertexShader: `
    varying vec3 vNormalW;
    varying vec3 vViewDir;
    varying vec3 vLocalPos;
    void main() {
      vLocalPos = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vNormalW = normalize(mat3(modelMatrix) * normal);
      vViewDir = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vNormalW;
    varying vec3 vViewDir;
    varying vec3 vLocalPos;
    float curvedWindow(vec3 rDir, vec3 axis, vec2 halfSz) {
      vec3 upRef = vec3(0.0, 1.0, 0.0);
      vec3 winRight = normalize(cross(upRef, axis));
      vec3 winUp = normalize(cross(axis, winRight));
      float projZ = dot(rDir, axis);
      vec2 winUv = vec2(dot(rDir, winRight), dot(rDir, winUp)) / max(0.35, projZ);
      float mullion = smoothstep(0.010, 0.022, abs(winUv.x)) * smoothstep(0.010, 0.022, abs(winUv.y));
      float winSoft = smoothstep(halfSz.x + 0.045, halfSz.x - 0.02, abs(winUv.x))
                    * smoothstep(halfSz.y + 0.045, halfSz.y - 0.02, abs(winUv.y))
                    * smoothstep(0.60, 0.87, projZ);
      return winSoft * mullion;
    }
    void main() {
      vec3 N = normalize(vNormalW);
      vec3 V = normalize(vViewDir);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float invNdv = 1.0 - ndv;
      float fresnel = pow(invNdv, 3.0);
      float rimOuter = smoothstep(0.60, 0.985, invNdv);
      // 厚壁水晶透镜双层内折射窄环（模拟玻璃壁厚与球内清液折射边界）
      float wallBand = exp(-pow((invNdv - 0.78) * 10.5, 2.0)) * 0.42;
      // 柔和 RGB 色散边缘（铅晶球体典型冰青-琥珀色散微晕）
      vec3 dispCol = vec3(
        pow(invNdv, 3.4) * 0.78,
        pow(invNdv, 2.9) * 0.94,
        pow(invNdv, 2.4) * 1.12
      );

      vec3 rDir = reflect(-V, N);
      float winL = curvedWindow(rDir, normalize(vec3(-0.62, 0.44, 0.65)), vec2(0.24, 0.22)) * 0.56;
      float winR = curvedWindow(rDir, normalize(vec3(0.58, 0.46, 0.67)), vec2(0.21, 0.19)) * 0.46;
      // 顶部极光清辉弧光带 + 底部底座/木屋暖金折射返光
      float topArc = pow(max(0.0, dot(rDir, normalize(vec3(-0.08, 0.94, 0.32)))), 24.0) * 0.62;
      float auroraShimmer = 0.88 + 0.12 * sin(uTime * 0.9 + vLocalPos.x * 3.0);
      float bottomWarm = smoothstep(-0.12, -0.78, vLocalPos.y) * (fresnel * 0.48 + wallBand * 0.35);

      vec3 col = dispCol * vec3(0.46, 0.88, 1.0) * 0.72 * auroraShimmer
               + vec3(0.86, 0.97, 1.0) * (rimOuter * 0.54 + wallBand * 0.42)
               + vec3(0.92, 0.97, 1.0) * (winL + winR + topArc)
               + vec3(1.0, 0.76, 0.40) * bottomWarm;
      float alpha = clamp(fresnel * 0.84 + wallBand * 0.45 + winL + winR + topArc + bottomWarm, 0.0, 0.94);
      gl_FragColor = vec4(col, alpha);
    }
  `,
});
const glassRim = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R + 0.006, 64, 48), glassRimMat);
glassRim.position.y = GLOBE_CENTER_Y;
glassRim.renderOrder = 7;
globeRoot.add(glassRim);

// ── 7. 球内真实流体物理飘雪 + 璀璨金粉星芒 + 球外高密度三级降雪 & 萤火微尘 ──────
let snowMode = 'light'; // 'light' | 'medium' | 'blizzard'
let shakeBoost = 0.0;
let fluidSwirlOmega = 1.65; // 球内流体角动量涡旋（rad/s，受粘滞阻力自然衰减，摇晃或快速旋转时注入！）
let globeTiltVelZ = 0.0;
let globeTiltAngleZ = 0.0;

// 球内微缩景观物理表面高度包络（雪坡 + 左侧圣诞树冠 + 右侧阿尔卑斯木屋屋顶），用于真实沉降堆积碰撞
function getDioramaSurfaceY(x, z) {
  let floorY = -0.49
    + 0.08 * Math.exp(-((x + 0.45) ** 2 + (z + 0.05) ** 2) * 1.6)
    + 0.06 * Math.exp(-((x - 0.50) ** 2 + (z + 0.12) ** 2) * 1.8);
  // 左侧圣诞树锥形树冠包络（中心 x=-0.50, z=-0.06）
  const dTree = Math.hypot(x + 0.50, z + 0.06);
  if (dTree < 0.56) {
    const treeH = -0.48 + 1.56 * (1.0 - dTree / 0.56);
    if (treeH > floorY) floorY = treeH;
  }
  // 右侧阿尔卑斯木屋双坡雪顶包络（中心 x=0.44, z=-0.04）
  const dxH = Math.abs(x - 0.44);
  const dzH = Math.abs(z + 0.04);
  if (dxH < 0.42 && dzH < 0.40) {
    const roofH = -0.49 + 0.86 - dxH * 0.85;
    if (roofH > floorY) floorY = roofH;
  }
  return floorY;
}

// 7A) 球内 1,400 粒真实物理雪花（重力/浮力/流体粘滞阻力/涡旋离心/球面内壁弹性反弹/自然沉降堆积）
const INNER_SNOW_COUNT = 1400;
const innerSnowPos = new Float32Array(INNER_SNOW_COUNT * 3);
const innerSnowVel = new Float32Array(INNER_SNOW_COUNT * 3);
const innerSnowMass = new Float32Array(INNER_SNOW_COUNT);    // 决定终端沉降速度 v_term
const innerSnowSeed = new Float32Array(INNER_SNOW_COUNT);
const innerSnowSettled = new Uint8Array(INNER_SNOW_COUNT);   // 0=悬浮飘飞, 1=已沉降堆积在表面
const innerSnowSize = new Float32Array(INNER_SNOW_COUNT);
const innerSnowCol = new Float32Array(INNER_SNOW_COUNT * 3);

function initPhysicsParticle(i, posArr, velArr, massArr, seedArr, settledArr, sizeArr, colArr, isGlitter = false) {
  const maxR = GLOBE_R - 0.11;
  const u = Math.random();
  const v = Math.random();
  const theta = u * Math.PI * 2;
  const phi = Math.acos(2 * v - 1);
  const r = Math.cbrt(Math.random()) * maxR;
  let x = r * Math.sin(phi) * Math.cos(theta);
  let y = GLOBE_CENTER_Y + r * Math.cos(phi);
  let z = r * Math.sin(phi) * Math.sin(theta);
  const surfY = getDioramaSurfaceY(x, z);
  if (y < surfY + 0.03) y = surfY + 0.05 + Math.random() * 0.85;
  posArr[i * 3] = x;
  posArr[i * 3 + 1] = y;
  posArr[i * 3 + 2] = z;
  // 开场自带优雅涡旋初速度（像刚轻轻摇过的水晶球，随即自然物理旋落）
  velArr[i * 3] = -z * 0.72 + (Math.random() - 0.5) * 0.25;
  velArr[i * 3 + 1] = (Math.random() - 0.35) * 0.35;
  velArr[i * 3 + 2] = x * 0.72 + (Math.random() - 0.5) * 0.25;
  massArr[i] = isGlitter ? (0.45 + Math.random() * 0.55) : (0.55 + Math.random() * 0.95);
  seedArr[i] = Math.random() * Math.PI * 2;
  settledArr[i] = 0;
  sizeArr[i] = isGlitter ? (0.048 + Math.random() * 0.068) : (0.042 + Math.random() * 0.058);
  if (isGlitter) {
    const goldPick = Math.random();
    if (goldPick < 0.55) { colArr[i * 3] = 1.0; colArr[i * 3 + 1] = 0.86; colArr[i * 3 + 2] = 0.45; }
    else if (goldPick < 0.85) { colArr[i * 3] = 0.62; colArr[i * 3 + 1] = 0.92; colArr[i * 3 + 2] = 1.0; }
    else { colArr[i * 3] = 1.0; colArr[i * 3 + 1] = 0.98; colArr[i * 3 + 2] = 0.92; }
  } else {
    const tint = 0.88 + Math.random() * 0.12;
    colArr[i * 3] = tint * 0.96;
    colArr[i * 3 + 1] = tint * 0.99;
    colArr[i * 3 + 2] = 1.0;
  }
}

for (let i = 0; i < INNER_SNOW_COUNT; i++) {
  initPhysicsParticle(i, innerSnowPos, innerSnowVel, innerSnowMass, innerSnowSeed, innerSnowSettled, innerSnowSize, innerSnowCol, false);
}

const innerSnowGeoPts = new THREE.BufferGeometry();
innerSnowGeoPts.setAttribute('position', new THREE.BufferAttribute(innerSnowPos, 3));
innerSnowGeoPts.setAttribute('aSize', new THREE.BufferAttribute(innerSnowSize, 1));
innerSnowGeoPts.setAttribute('aColor', new THREE.BufferAttribute(innerSnowCol, 3));
innerSnowGeoPts.setAttribute('aSeed', new THREE.BufferAttribute(innerSnowSeed, 1));

const innerSnowShaderMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: auroraUniforms.uTime,
    uTex: { value: softGlowTex },
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute float aSize;
    attribute vec3 aColor;
    attribute float aSeed;
    uniform float uTime;
    uniform float uPixelRatio;
    varying vec3 vCol;
    varying float vTw;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float tw = 0.72 + 0.28 * sin(uTime * 3.4 + aSeed * 5.0);
      vTw = tw;
      vCol = aColor * (0.95 + 0.35 * tw);
      gl_PointSize = clamp(aSize * 290.0 * uPixelRatio / max(0.8, -mv.z), 2.0, 26.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D uTex;
    varying vec3 vCol;
    varying float vTw;
    void main() {
      vec4 t = texture2D(uTex, gl_PointCoord);
      float a = t.a * (0.85 + 0.15 * vTw);
      if (a < 0.02) discard;
      gl_FragColor = vec4(vCol * 1.02, a * 0.92);
    }
  `,
});
const innerSnowPts = new THREE.Points(innerSnowGeoPts, innerSnowShaderMat);
innerSnowPts.renderOrder = 5;
globeFxGroup.add(innerSnowPts);

// 7A-2) 球内 420 粒璀璨金粉 & 冰晶星芒亮片（高对比闪烁星辉，同样遵循真实球腔流体物理！）
const INNER_GLITTER_COUNT = 420;
const glitterPos = new Float32Array(INNER_GLITTER_COUNT * 3);
const glitterVel = new Float32Array(INNER_GLITTER_COUNT * 3);
const glitterMass = new Float32Array(INNER_GLITTER_COUNT);
const glitterSeed = new Float32Array(INNER_GLITTER_COUNT);
const glitterSettled = new Uint8Array(INNER_GLITTER_COUNT);
const glitterSize = new Float32Array(INNER_GLITTER_COUNT);
const glitterCol = new Float32Array(INNER_GLITTER_COUNT * 3);
for (let i = 0; i < INNER_GLITTER_COUNT; i++) {
  initPhysicsParticle(i, glitterPos, glitterVel, glitterMass, glitterSeed, glitterSettled, glitterSize, glitterCol, true);
}
const glitterGeo = new THREE.BufferGeometry();
glitterGeo.setAttribute('position', new THREE.BufferAttribute(glitterPos, 3));
glitterGeo.setAttribute('aSize', new THREE.BufferAttribute(glitterSize, 1));
glitterGeo.setAttribute('aColor', new THREE.BufferAttribute(glitterCol, 3));
glitterGeo.setAttribute('aSeed', new THREE.BufferAttribute(glitterSeed, 1));

const glitterMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: auroraUniforms.uTime,
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute float aSize;
    attribute vec3 aColor;
    attribute float aSeed;
    uniform float uTime;
    uniform float uPixelRatio;
    varying vec3 vCol;
    varying float vSpark;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float flash = pow(max(0.0, sin(uTime * (4.2 + fract(aSeed) * 3.8) + aSeed * 12.0)), 6.0);
      vSpark = 0.42 + flash * 1.65;
      vCol = aColor * (1.05 + flash * 1.45);
      gl_PointSize = clamp(aSize * (280.0 + flash * 150.0) * uPixelRatio / max(0.8, -mv.z), 2.5, 34.0);
    }
  `,
  fragmentShader: `
    varying vec3 vCol;
    varying float vSpark;
    void main() {
      vec2 q = (gl_PointCoord - 0.5) * 2.0;
      float r = length(q);
      if (r > 1.0) discard;
      // 锐利 4 向十字星芒 + 璀璨中心针点
      float core = exp(-r * r * 11.0);
      float crossH = exp(-abs(q.y) * 14.0) * exp(-abs(q.x) * 2.6);
      float crossV = exp(-abs(q.x) * 14.0) * exp(-abs(q.y) * 2.6);
      float a = clamp(core * 1.1 + (crossH + crossV) * 0.65, 0.0, 1.0) * (1.0 - r);
      gl_FragColor = vec4(vCol * vSpark, a);
    }
  `,
});
const innerGlitterPts = new THREE.Points(glitterGeo, glitterMat);
innerGlitterPts.renderOrder = 5;
globeFxGroup.add(innerGlitterPts);

// 7B) 外部全屏 3D 高密度降雪（最高 4,200 粒，通过 drawRange 与风速实时切换轻/中/暴雪）
const EXT_SNOW_MAX = 4200;
const extSnowPos = new Float32Array(EXT_SNOW_MAX * 3);
const extSnowMeta = new Float32Array(EXT_SNOW_MAX * 3); // fallSpeed, phase, sway
for (let i = 0; i < EXT_SNOW_MAX; i++) {
  extSnowPos[i * 3] = (Math.random() - 0.5) * 28;
  extSnowPos[i * 3 + 1] = (Math.random() - 0.3) * 15;
  extSnowPos[i * 3 + 2] = (Math.random() - 0.5) * 22;
  extSnowMeta[i * 3] = 0.65 + Math.random() * 1.25;
  extSnowMeta[i * 3 + 1] = Math.random() * 6.28;
  extSnowMeta[i * 3 + 2] = 0.4 + Math.random() * 1.0;
}
const extSnowGeo = new THREE.BufferGeometry();
extSnowGeo.setAttribute('position', new THREE.BufferAttribute(extSnowPos, 3));
const extSnowMat = new THREE.PointsMaterial({
  map: softGlowTex,
  color: 0xeef8ff,
  size: 0.125,
  transparent: true,
  opacity: 0.90,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const extSnowPts = new THREE.Points(extSnowGeo, extSnowMat);
scene.add(extSnowPts);

// 7C) 前景大颗结晶雪花（46 枚虚化旋转六角雪花，显著提升景深粒子丰盈度）
const BIG_FLAKE_COUNT = 46;
const bigFlakes = [];
for (let i = 0; i < BIG_FLAKE_COUNT; i++) {
  const mat = new THREE.SpriteMaterial({
    map: crystalFlakeTex,
    color: i % 4 === 0 ? 0xffeec8 : 0xdaf2ff,
    transparent: true,
    opacity: 0.48 + (i % 3) * 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sp = new THREE.Sprite(mat);
  sp.position.set(
    (Math.random() - 0.5) * 14,
    (Math.random() - 0.35) * 8.2,
    (Math.random() < 0.5 ? 1 : -1) * (2.6 + Math.random() * 4.2)
  );
  const sc = 0.22 + Math.random() * 0.48;
  sp.scale.set(sc, sc, 1);
  scene.add(sp);
  bigFlakes.push({ sp, speed: 0.24 + Math.random() * 0.34, spin: (Math.random() - 0.5) * 0.78, phase: Math.random() * 6.28 });
}

// 7D) 环绕雕花木桌与水晶球升腾的 240 粒暖金 & 翡翠极光星尘萤火
const AMBIENT_SPARK_COUNT = 240;
const ambPos = new Float32Array(AMBIENT_SPARK_COUNT * 3);
const ambSeed = new Float32Array(AMBIENT_SPARK_COUNT * 3);
const ambCol = new Float32Array(AMBIENT_SPARK_COUNT * 3);
for (let i = 0; i < AMBIENT_SPARK_COUNT; i++) {
  const ang = Math.random() * Math.PI * 2;
  const rad = 2.0 + Math.random() * 4.8;
  ambPos[i * 3] = Math.cos(ang) * rad;
  ambPos[i * 3 + 1] = -1.45 + Math.random() * 3.8;
  ambPos[i * 3 + 2] = Math.sin(ang) * rad;
  ambSeed[i * 3] = ang;
  ambSeed[i * 3 + 1] = rad;
  ambSeed[i * 3 + 2] = Math.random() * Math.PI * 2;
  if (i % 3 === 0) { ambCol[i * 3] = 1.0; ambCol[i * 3 + 1] = 0.80; ambCol[i * 3 + 2] = 0.38; }
  else if (i % 3 === 1) { ambCol[i * 3] = 0.32; ambCol[i * 3 + 1] = 0.96; ambCol[i * 3 + 2] = 0.86; }
  else { ambCol[i * 3] = 0.78; ambCol[i * 3 + 1] = 0.93; ambCol[i * 3 + 2] = 1.0; }
}
const ambGeo = new THREE.BufferGeometry();
ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
ambGeo.setAttribute('color', new THREE.BufferAttribute(ambCol, 3));
const ambMat = new THREE.PointsMaterial({
  map: softGlowTex,
  size: 0.145,
  vertexColors: true,
  transparent: true,
  opacity: 0.82,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const ambPts = new THREE.Points(ambGeo, ambMat);
scene.add(ambPts);

const SNOW_PRESETS = {
  light:    { label: '轻雪', count: 1150, windX: 0.42, speedMul: 0.90, size: 0.120, innerConvect: 0.08 },
  medium:   { label: '中雪', count: 2600, windX: 1.65, speedMul: 1.50, size: 0.138, innerConvect: 0.28 },
  blizzard: { label: '暴雪', count: 4200, windX: 5.10, speedMul: 2.65, size: 0.168, innerConvect: 0.68 },
};
let curSnowCfg = { ...SNOW_PRESETS.light };

function setSnowMode(mode) {
  if (!SNOW_PRESETS[mode]) return;
  snowMode = mode;
  document.getElementById('snow-mode-label').textContent = SNOW_PRESETS[mode].label;
  document.querySelectorAll('.sp-item[data-snow]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.snow === mode);
  });
  if (mode === 'blizzard') triggerGlobeShake(1.45);
  else if (mode === 'medium') triggerGlobeShake(0.65);
}
setSnowMode('light');

function wakeAndImpulseParticles(posArr, velArr, settledArr, count, power, spinDir = 1) {
  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const x = posArr[idx];
    const y = posArr[idx + 1];
    const z = posArr[idx + 2];
    // 解除沉降静止态，赋予真实流体上扬涡旋 + 随机湍流脉冲
    if (settledArr[i] === 1) {
      settledArr[i] = 0;
      posArr[idx + 1] = y + 0.025;
    }
    const rXZ = Math.hypot(x, z) + 0.05;
    const tangX = (-z / rXZ) * spinDir;
    const tangZ = (x / rXZ) * spinDir;
    const updraft = (0.75 + Math.random() * 1.45) * power * (1.0 - Math.min(0.7, (y - GLOBE_CENTER_Y + 0.6) / 2.2));
    velArr[idx]     += tangX * (0.95 + Math.random() * 0.9) * power + (Math.random() - 0.5) * 1.15 * power;
    velArr[idx + 1] += updraft;
    velArr[idx + 2] += tangZ * (0.95 + Math.random() * 0.9) * power + (Math.random() - 0.5) * 1.15 * power;
  }
}

function triggerGlobeShake(power = 1.0) {
  shakeBoost = Math.min(2.6, shakeBoost + power);
  const spinDir = Math.random() < 0.5 ? 1 : -1;
  fluidSwirlOmega = THREE.MathUtils.clamp(fluidSwirlOmega + spinDir * (2.4 * power), -5.2, 5.2);
  globeTiltVelZ += spinDir * 2.4 * power;
  wakeAndImpulseParticles(innerSnowPos, innerSnowVel, innerSnowSettled, INNER_SNOW_COUNT, power, spinDir);
  wakeAndImpulseParticles(glitterPos, glitterVel, glitterSettled, INNER_GLITTER_COUNT, power * 1.12, spinDir);
  playChimeShimmer();
}

// ── 8. 升级版真冰晶折射结霜玻璃 Post-Processing Shader（高清 512×288 遮罩 + 蕨类霜花 + 16 采样散景） ─
const FROST_W = 512;
const FROST_H = 288;
const frostCanvas = document.createElement('canvas');
frostCanvas.width = FROST_W;
frostCanvas.height = FROST_H;
const frostCtx = frostCanvas.getContext('2d', { willReadFrequently: true });

// 预绘 1024×1024 复合冰晶纹理（R=冰花主枝、G=细腻冰砂颗粒、B=微晶法线斜率、A=总霜花权重）
const frostCrystalCanvas = document.createElement('canvas');
frostCrystalCanvas.width = 1024;
frostCrystalCanvas.height = 1024;
{
  const fctx = frostCrystalCanvas.getContext('2d');
  fctx.clearRect(0, 0, 1024, 1024);
  let seed = 1225;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // 底层细腻冰砂点阵
  for (let i = 0; i < 4200; i++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    const r = 0.6 + rnd() * 2.2;
    fctx.fillStyle = `rgba(190, 232, 255, ${0.06 + rnd() * 0.18})`;
    fctx.fillRect(x, y, r, r);
  }

  // 递归蕨类窗霜枝杈（真实冬夜窗户边缘的冰晶羽毛纹）
  const drawFernBranch = (x, y, ang, len, depth) => {
    if (depth <= 0 || len < 6) return;
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    fctx.beginPath();
    fctx.moveTo(x, y);
    fctx.lineTo(ex, ey);
    fctx.lineWidth = Math.max(0.7, depth * 0.85);
    fctx.strokeStyle = `rgba(175, 226, 255, ${0.14 + depth * 0.11})`;
    fctx.stroke();
    const steps = 3;
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 0.4);
      const bx = x + (ex - x) * t;
      const by = y + (ey - y) * t;
      drawFernBranch(bx, by, ang + 0.58 + (rnd() - 0.5) * 0.18, len * (0.48 - t * 0.12), depth - 1);
      drawFernBranch(bx, by, ang - 0.58 + (rnd() - 0.5) * 0.18, len * (0.48 - t * 0.12), depth - 1);
    }
  };
  for (let i = 0; i < 28; i++) {
    drawFernBranch(rnd() * 1024, rnd() * 1024, rnd() * Math.PI * 2, 54 + rnd() * 72, 3);
  }

  // 精致六角雪花冰晶
  for (let i = 0; i < 96; i++) {
    const cx = rnd() * 1024;
    const cy = rnd() * 1024;
    const rad = 16 + rnd() * 44;
    fctx.save();
    fctx.translate(cx, cy);
    fctx.rotate(rnd() * Math.PI);
    fctx.strokeStyle = `rgba(165, 224, 255, ${0.28 + rnd() * 0.42})`;
    fctx.lineWidth = 1.2 + rnd() * 1.1;
    for (let k = 0; k < 6; k++) {
      fctx.rotate(Math.PI / 3);
      fctx.beginPath();
      fctx.moveTo(0, 0);
      fctx.lineTo(0, -rad);
      fctx.moveTo(0, -rad * 0.44);
      fctx.lineTo(-rad * 0.24, -rad * 0.68);
      fctx.moveTo(0, -rad * 0.44);
      fctx.lineTo(rad * 0.24, -rad * 0.68);
      fctx.moveTo(0, -rad * 0.72);
      fctx.lineTo(-rad * 0.15, -rad * 0.87);
      fctx.moveTo(0, -rad * 0.72);
      fctx.lineTo(rad * 0.15, -rad * 0.87);
      fctx.stroke();
    }
    fctx.restore();
  }
}
const frostCrystalTex = new THREE.CanvasTexture(frostCrystalCanvas);
frostCrystalTex.wrapS = frostCrystalTex.wrapT = THREE.RepeatWrapping;

const frostMaskTex = new THREE.CanvasTexture(frostCanvas);
frostMaskTex.minFilter = THREE.LinearFilter;
frostMaskTex.magFilter = THREE.LinearFilter;

let frostGlobalOpacity = 1.0;
let frostState = 'frozen'; // 'frozen' | 'melting' | 'clear' | 'refrosting'
let frostWipedRatio = 0.0;
let frostSampleCounter = 0;

function resetFrostCanvas() {
  frostCtx.globalCompositeOperation = 'source-over';
  frostCtx.fillStyle = '#ffffff';
  frostCtx.fillRect(0, 0, FROST_W, FROST_H);
  frostMaskTex.needsUpdate = true;
  frostWipedRatio = 0.0;
}
resetFrostCanvas();

function mapGlobePoint(clientX, clientY) {
  const rawW = Math.max(1, window.innerWidth);
  const rawH = Math.max(1, window.innerHeight);
  if (window.__sgVirtualLandscape && rawH > rawW + 20) {
    return { x: clientY, y: rawW - clientX, w: rawH, h: rawW };
  }
  return { x: clientX, y: clientY, w: rawW, h: rawH };
}

function wipeFrostAt(clientX, clientY, radiusPx = 30) {
  if (frostState !== 'frozen') return;
  const m = mapGlobePoint(clientX, clientY);
  const x = (m.x / m.w) * FROST_W;
  const y = (m.y / m.h) * FROST_H;
  const r = (radiusPx / m.h) * FROST_H * 2.2;

  frostCtx.save();
  frostCtx.globalCompositeOperation = 'destination-out';
  const g = frostCtx.createRadialGradient(x, y, r * 0.15, x, y, r);
  g.addColorStop(0, 'rgba(0,0,0,0.88)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.48)');
  g.addColorStop(1, 'rgba(0,0,0,0.0)');
  frostCtx.fillStyle = g;
  frostCtx.beginPath();
  frostCtx.arc(x, y, r, 0, Math.PI * 2);
  frostCtx.fill();
  frostCtx.restore();
  frostMaskTex.needsUpdate = true;

  frostCenterEl.classList.add('is-fading');

  // 定期采样擦拭覆盖率，达到 ~24% 自动丝滑融尽全屏冰霜
  frostSampleCounter++;
  if (frostSampleCounter % 6 === 0) {
    const data = frostCtx.getImageData(0, 0, FROST_W, FROST_H).data;
    let cleared = 0;
    const total = FROST_W * FROST_H;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] < 120) cleared++;
    }
    frostWipedRatio = (cleared * 4) / total;
    if (frostWipedRatio >= 0.24) {
      frostState = 'melting';
      frostOverlayEl.classList.remove('is-active');
      topHintEl.classList.add('is-visible');
      setTimeout(() => topHintEl.classList.remove('is-visible'), 6000);
      playChimeShimmer();
    }
  }
}

function triggerRefrost() {
  resetFrostCanvas();
  frostState = 'refrosting';
  frostOverlayEl.classList.add('is-active');
  frostCenterEl.classList.remove('is-fading');
  topHintEl.classList.remove('is-visible');
  playChimeShimmer(true);
}

class FrostGlassEffect extends Effect {
  constructor() {
    super(
      'FrostGlassEffect',
      /* glsl */ `
      uniform sampler2D uFrostMask;
      uniform sampler2D uFrostCrystal;
      uniform float uFrostGlobal;
      uniform float uTime;

      float fhash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float fnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(fhash(i), fhash(i + vec2(1.0, 0.0)), f.x),
          mix(fhash(i + vec2(0.0, 1.0)), fhash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float maskRaw = texture2D(uFrostMask, uv).a * uFrostGlobal;
        if (maskRaw < 0.004) {
          outputColor = inputColor;
          return;
        }

        // 有机冰晶融化边缘扰动（多频噪点 + 蕨类结晶边界，杜绝圆形生硬擦痕）
        vec2 aspectUv = vec2(uv.x * (resolution.x / max(1.0, resolution.y)), uv.y);
        vec4 crys1 = texture2D(uFrostCrystal, aspectUv * 0.92);
        vec4 crys2 = texture2D(uFrostCrystal, aspectUv * 1.68 + vec2(0.37, 0.21));
        float crystalPat = clamp(crys1.a * 0.82 + crys2.a * 0.62, 0.0, 1.0);
        float n = fnoise(uv * vec2(22.0, 13.0) + vec2(0.0, 0.2));
        float nFine = fnoise(uv * vec2(84.0, 52.0));
        float edgeBias = smoothstep(0.16, 0.78, length((uv - 0.5) * vec2(1.12, 1.0)));

        // 中心稍薄透出柔美暖光，四周结霜更厚重
        float frostField = maskRaw * (0.86 + edgeBias * 0.26) + (n - 0.5) * 0.24 * maskRaw + (crystalPat - 0.35) * 0.12 * maskRaw;
        float frost = smoothstep(0.05, 0.90, clamp(frostField, 0.0, 1.0));

        // 冰晶法线 UV 折射扭曲（模拟厚冰层凹凸折射）
        vec2 refrOffset = vec2(crys1.a - crys2.a, nFine - 0.5) * 0.014 * frost;

        // 16 采样黄金角散景毛玻璃模糊（隐约透出内部温暖木屋与璀璨圣诞树）
        vec2 texel = 1.0 / resolution;
        float blurR = (8.0 + frost * 28.0);
        vec3 blurred = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          float fi = float(i);
          float ang = fi * 2.39996 + n * 1.8;
          float rad = sqrt((fi + 0.5) / 16.0) * blurR;
          vec2 jitter = (vec2(fnoise(uv * 48.0 + fi), fnoise(uv * 48.0 - fi)) - 0.5) * 5.0 * frost;
          vec2 sampleUv = clamp(uv + refrOffset + (vec2(cos(ang), sin(ang)) * rad + jitter) * texel, vec2(0.002), vec2(0.998));
          blurred += texture2D(inputBuffer, sampleUv).rgb;
        }
        blurred /= 16.0;

        // 精致冰蓝毛玻璃底色 + 中心温暖星光透射
        vec3 icyBase = mix(blurred * vec3(0.74, 0.90, 1.12), vec3(0.09, 0.26, 0.52), 0.32 + edgeBias * 0.32);
        float warmLuma = max(blurred.r - blurred.b * 0.52, 0.0);
        icyBase += vec3(1.0, 0.68, 0.32) * warmLuma * 0.58;

        // 蕨类霜花 + 六角冰晶细腻闪烁微晶光泽
        float microGlint = pow(max(0.0, sin(uTime * 2.1 + uv.x * 54.0 + uv.y * 41.0 + nFine * 12.0)), 8.0);
        icyBase += vec3(0.56, 0.86, 1.0) * crystalPat * (0.48 + edgeBias * 0.65);
        icyBase += vec3(0.88, 0.97, 1.0) * microGlint * (crystalPat * 0.85 + 0.18) * (0.35 + edgeBias * 0.65);

        // 擦拭边缘湿润融水折射高光环（Wet Melt Rim）
        float meltRim = smoothstep(0.04, 0.34, frost) * smoothstep(0.82, 0.34, frost);
        icyBase += vec3(0.72, 0.92, 1.0) * meltRim * (0.44 + 0.25 * nFine);

        vec3 finalRgb = mix(inputColor.rgb, icyBase, frost);
        outputColor = vec4(finalRgb, inputColor.a);
      }
      `,
      {
        blendFunction: BlendFunction.NORMAL,
        uniforms: new Map([
          ['uFrostMask', new THREE.Uniform(frostMaskTex)],
          ['uFrostCrystal', new THREE.Uniform(frostCrystalTex)],
          ['uFrostGlobal', new THREE.Uniform(1.0)],
          ['uTime', auroraUniforms.uTime],
        ]),
      }
    );
  }
}

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const lastSceneRender = { calls: 0, triangles: 0 };
const _origSgRenderPass = renderPass.render.bind(renderPass);
renderPass.render = (ren, inputBuffer, outputBuffer, deltaTime, stencilTest) => {
  const prevAutoReset = ren.info.autoReset;
  ren.info.autoReset = false;
  ren.info.reset();
  _origSgRenderPass(ren, inputBuffer, outputBuffer, deltaTime, stencilTest);
  lastSceneRender.calls = ren.info.render.calls;
  lastSceneRender.triangles = ren.info.render.triangles;
  ren.info.autoReset = prevAutoReset;
};
const bloomEffect = new BloomEffect({
  luminanceThreshold: 1.06,
  luminanceSmoothing: 0.26,
  intensity: 0.52,
  mipmapBlur: true,
  radius: 0.58,
});
const frostEffect = new FrostGlassEffect();
const effectPass = new EffectPass(camera, bloomEffect, frostEffect);
composer.addPass(renderPass);
composer.addPass(effectPass);

// ── 9. 丝滑 360° 轨道视角控制 + 擦霜 / 摇雪球交互 ──────────────────────────────
const orbit = {
  theta: 0.0,
  phi: 1.44,
  radius: 6.45,
  targetTheta: 0.0,
  targetPhi: 1.44,
  targetRadius: 6.45,
  targetY: 0.08,
  dragging: false,
  lastX: 0,
  lastY: 0,
  autoRotate: true,
  lastInteractTs: 0,
};

function updateCameraFromOrbit(dt) {
  if (orbit.autoRotate && !orbit.dragging && frostState === 'clear' && performance.now() - orbit.lastInteractTs > 4200) {
    orbit.targetTheta += dt * 0.09;
  }
  const damp = 1 - Math.exp(-dt * 7.5);
  orbit.theta += (orbit.targetTheta - orbit.theta) * damp;
  orbit.phi += (orbit.targetPhi - orbit.phi) * damp;
  orbit.radius += (orbit.targetRadius - orbit.radius) * damp;

  const sinP = Math.sin(orbit.phi);
  camera.position.set(
    orbit.radius * sinP * Math.sin(orbit.theta),
    orbit.targetY + orbit.radius * Math.cos(orbit.phi),
    orbit.radius * sinP * Math.cos(orbit.theta)
  );
  camera.lookAt(0, orbit.targetY, 0);
}

// 指针事件：结霜态滑动即擦霜；清晰态支持单指高灵敏 360° 环绕 + 双指捏合缩放
let lastWipeX = -1;
let lastWipeY = -1;
const activePointers = new Map();
let pinchLastDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  ensureAudioReady();
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (frostState === 'frozen') {
    wipeFrostAt(e.clientX, e.clientY, 36);
    lastWipeX = e.clientX;
    lastWipeY = e.clientY;
    return;
  }
  if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    pinchLastDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    orbit.dragging = false;
    return;
  }
  orbit.dragging = true;
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
  orbit.lastInteractTs = performance.now();
  try { canvas.setPointerCapture?.(e.pointerId); } catch (_) {}
});

canvas.addEventListener('pointermove', (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (frostState === 'frozen') {
    // 鼠标经过或手指滑动均可自然融化冰霜（还原视频 00:04 体验）
    if (lastWipeX >= 0) {
      const dist = Math.hypot(e.clientX - lastWipeX, e.clientY - lastWipeY);
      const steps = Math.min(8, Math.max(1, Math.ceil(dist / 14)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        wipeFrostAt(lastWipeX + (e.clientX - lastWipeX) * t, lastWipeY + (e.clientY - lastWipeY) * t, 34);
      }
    } else {
      wipeFrostAt(e.clientX, e.clientY, 34);
    }
    lastWipeX = e.clientX;
    lastWipeY = e.clientY;
    return;
  }
  if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchLastDist > 0) {
      orbit.targetRadius = THREE.MathUtils.clamp(orbit.targetRadius - (d - pinchLastDist) * 0.018, 3.85, 9.6);
      orbit.lastInteractTs = performance.now();
    }
    pinchLastDist = d;
    return;
  }
  if (!orbit.dragging) return;
  const dsx = e.clientX - orbit.lastX;
  const dsy = e.clientY - orbit.lastY;
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
  const isVL = !!(window.__sgVirtualLandscape && window.innerHeight > window.innerWidth + 20);
  const dx = isVL ? dsy : dsx;
  const dy = isVL ? -dsx : dsy;
  const isTouch = e.pointerType === 'touch';
  const sensX = isTouch ? 0.0125 : 0.0072;
  const sensY = isTouch ? 0.0092 : 0.0055;
  orbit.targetTheta -= dx * sensX;
  orbit.targetPhi = THREE.MathUtils.clamp(orbit.targetPhi - dy * sensY, 0.56, 1.66);
  orbit.lastInteractTs = performance.now();
  // 快速环绕拖拽时向球腔流体注入真实角动量扰动（轻微扬起沉降积雪）
  if (Math.abs(dx) > 6) {
    const dir = Math.sign(-dx);
    fluidSwirlOmega = THREE.MathUtils.clamp(fluidSwirlOmega + dir * Math.min(0.45, Math.abs(dx) * 0.012), -4.5, 4.5);
    if (Math.abs(dx) > 16) {
      wakeAndImpulseParticles(innerSnowPos, innerSnowVel, innerSnowSettled, INNER_SNOW_COUNT, 0.22, dir);
      wakeAndImpulseParticles(glitterPos, glitterVel, glitterSettled, INNER_GLITTER_COUNT, 0.26, dir);
    }
  }
});

const endDrag = (e) => {
  if (e && typeof e.pointerId === 'number') activePointers.delete(e.pointerId);
  if (activePointers.size < 2) pinchLastDist = 0;
  if (activePointers.size === 0) orbit.dragging = false;
  lastWipeX = -1;
  lastWipeY = -1;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => { lastWipeX = -1; lastWipeY = -1; });

canvas.addEventListener('wheel', (e) => {
  if (frostState !== 'clear') return;
  e.preventDefault();
  orbit.targetRadius = THREE.MathUtils.clamp(orbit.targetRadius + e.deltaY * 0.0036, 3.85, 9.6);
  orbit.lastInteractTs = performance.now();
}, { passive: false });

canvas.addEventListener('dblclick', () => {
  if (frostState === 'frozen') {
    frostState = 'melting';
    frostOverlayEl.classList.remove('is-active');
    playChimeShimmer();
  } else {
    triggerGlobeShake(1.25);
  }
});

// ── 10. 零依赖 Web Audio 圣诞八音盒 & 钢琴弦乐播放器 ───────────────────────────
const TRACKS = [
  {
    name: 'Snow Globe - Winter Dream (八音盒版)',
    durationSec: 144,
    bpm: 88,
    // 柔美冬日大调旋律 (MIDI 音高)
    melody: [72, 76, 79, 84, 83, 79, 76, 74, 72, 74, 76, 79, 81, 79, 76, 74, 79, 84, 86, 84, 81, 79, 76, 72, 74, 77, 79, 76, 74, 72, 72, 0],
    bass:   [48, 55, 52, 55, 50, 57, 55, 50, 48, 55, 57, 52, 53, 57, 55, 50],
  },
  {
    name: 'Aurora Lullaby - 极光摇篮曲',
    durationSec: 128,
    bpm: 78,
    melody: [76, 79, 83, 81, 79, 76, 74, 76, 79, 84, 83, 79, 76, 74, 72, 0, 74, 79, 81, 83, 84, 81, 79, 76, 74, 76, 79, 74, 72, 0, 72, 0],
    bass:   [52, 59, 57, 52, 48, 55, 50, 55, 53, 57, 55, 50, 48, 52, 55, 48],
  },
  {
    name: 'Starlit Bells - 星夜雪铃',
    durationSec: 136,
    bpm: 96,
    melody: [79, 79, 81, 79, 84, 83, 0, 79, 79, 81, 79, 86, 84, 0, 79, 79, 91, 88, 84, 83, 81, 0, 89, 89, 88, 84, 86, 84, 0, 0, 0, 0],
    bass:   [48, 55, 52, 55, 50, 55, 53, 55, 48, 52, 55, 57, 53, 55, 48, 48],
  },
];

let audioCtx = null;
let masterGain = null;
let musicPlaying = false;
let musicMuted = false;
let trackIdx = 0;
let musicElapsed = 0;
let noteAccum = 0;
let noteStep = 0;

function ensureAudioReady() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = musicMuted ? 0 : 0.34;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function playMusicBoxNote(midi, dur = 1.15, vol = 0.24, isPad = false) {
  if (!audioCtx || !masterGain || midi <= 0) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  const f = midiToFreq(midi);

  osc.type = isPad ? 'triangle' : 'sine';
  osc2.type = 'sine';
  osc.frequency.setValueAtTime(f, now);
  osc2.frequency.setValueAtTime(f * (isPad ? 1.5 : 2.0), now);

  const g2 = audioCtx.createGain();
  g2.gain.value = isPad ? 0.14 : 0.22;

  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(vol, now + (isPad ? 0.12 : 0.014));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(g);
  osc2.connect(g2);
  g2.connect(g);
  g.connect(masterGain);

  osc.start(now);
  osc2.start(now);
  osc.stop(now + dur + 0.05);
  osc2.stop(now + dur + 0.05);
}

function playChimeShimmer(freeze = false) {
  if (!ensureAudioReady() || musicMuted) return;
  const notes = freeze ? [88, 84, 79, 76] : [76, 79, 84, 88, 91];
  notes.forEach((n, idx) => {
    setTimeout(() => playMusicBoxNote(n, 0.85, 0.14, false), idx * 55);
  });
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const mcPlayBtn = document.getElementById('mc-play-btn');
const mcPlayIcon = document.getElementById('mc-play-icon');
const mcDiscEl = document.getElementById('mc-disc');
const mcTitleEl = document.getElementById('mc-title');
const mcTimeEl = document.getElementById('mc-time');
const mcBarFill = document.getElementById('mc-bar-fill');
const mcBarWrap = document.getElementById('mc-bar-wrap');
const mcNextBtn = document.getElementById('mc-next-btn');
const mcMuteBtn = document.getElementById('mc-mute-btn');

function syncMusicUI() {
  const tr = TRACKS[trackIdx];
  mcTitleEl.textContent = `播放: ${tr.name}`;
  mcPlayIcon.textContent = musicPlaying ? '⏸' : '▶';
  mcDiscEl.classList.toggle('is-spinning', musicPlaying);
  mcMuteBtn.textContent = musicMuted ? '🔇' : '🔊';
  mcTimeEl.textContent = `${fmtTime(musicElapsed)} / ${fmtTime(tr.durationSec)}`;
  mcBarFill.style.width = `${Math.min(100, (musicElapsed / tr.durationSec) * 100).toFixed(2)}%`;
}
syncMusicUI();

mcPlayBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  ensureAudioReady();
  musicPlaying = !musicPlaying;
  syncMusicUI();
});

mcNextBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  ensureAudioReady();
  trackIdx = (trackIdx + 1) % TRACKS.length;
  musicElapsed = 0;
  noteStep = 0;
  musicPlaying = true;
  syncMusicUI();
});

mcMuteBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  ensureAudioReady();
  musicMuted = !musicMuted;
  if (masterGain) masterGain.gain.value = musicMuted ? 0 : 0.34;
  syncMusicUI();
});

mcBarWrap.addEventListener('click', (e) => {
  e.stopPropagation();
  const rect = mcBarWrap.getBoundingClientRect();
  const frac = THREE.MathUtils.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
  musicElapsed = frac * TRACKS[trackIdx].durationSec;
  syncMusicUI();
});

// ── 11. 右下角菜单控件绑定（轻雪/中雪/暴雪 + 摇晃雪球 + 再次凝霜） ───────────────
const btnSnowMode = document.getElementById('btn-snow-mode');
const snowPopover = document.getElementById('snow-popover');
const btnRefrost = document.getElementById('btn-refrost');
const btnShakeGlobe = document.getElementById('btn-shake-globe');

function setPopoverOpen(open) {
  snowPopover.classList.toggle('is-open', open);
  snowPopover.setAttribute('aria-hidden', open ? 'false' : 'true');
  btnSnowMode.setAttribute('aria-expanded', open ? 'true' : 'false');
}

btnSnowMode.addEventListener('click', (e) => {
  e.stopPropagation();
  setPopoverOpen(!snowPopover.classList.contains('is-open'));
});

document.querySelectorAll('.sp-item[data-snow]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setSnowMode(btn.dataset.snow);
    setPopoverOpen(false);
  });
});

// ── 《书里的人》跨页面剧情状态同步（主窗口单一事实源 + 本地只读兜底） ──
let sgStoryState = (() => {
  try {
    const raw = window.localStorage?.getItem('fsv_story_state_v1');
    if (raw) {
      const p = JSON.parse(raw);
      return { phase: p.phase || 'early', enabled: p.enabled !== false, truthPlayed: !!p.truthPlayed };
    }
  } catch (_) {}
  return { phase: 'early', enabled: true, truthPlayed: false };
})();

let sgToastTimer = null;
function showGlobeStoryToast(msg) {
  if (!msg) return;
  let el = document.getElementById('sg-story-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sg-story-toast';
    el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:80;max-width:min(520px,90vw);padding:10px 18px;border-radius:14px;background:rgba(10,16,30,0.82);border:1px solid rgba(232,202,148,0.38);color:#f4ede0;font-size:13.5px;line-height:1.65;text-align:center;backdrop-filter:blur(8px);pointer-events:none;opacity:0;transition:opacity 0.28s ease;';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity = '1';
  if (sgToastTimer) clearTimeout(sgToastTimer);
  sgToastTimer = setTimeout(() => { el.style.opacity = '0'; }, 4200);
}

btnShakeGlobe.addEventListener('click', (e) => {
  e.stopPropagation();
  triggerGlobeShake(1.3);
  setPopoverOpen(false);
  if (sgStoryState.enabled) {
    if (isEmbeddedIframe && window.parent) {
      try { window.parent.postMessage({ type: 'fsv-story-crystal-shake' }, '*'); } catch (_) {}
    } else if (sgStoryState.phase !== 'truth_ready') {
      showGlobeStoryToast('水晶球里雪花飘起，又慢慢落下。莉娜说：“别摇了，雪要落稳。”');
    }
  }
});

btnRefrost.addEventListener('click', (e) => {
  e.stopPropagation();
  setPopoverOpen(false);
  triggerRefrost();
});

window.addEventListener('click', () => setPopoverOpen(false));

// ── 11B. 左上角退出 / 返回按钮与 Esc 快捷键（兼容弹窗内关闭 & 独立页返回主谷） ─
const btnExitGlobe = document.getElementById('btn-exit-globe');
const exitGlobeLabel = document.getElementById('exit-globe-label');
const isEmbeddedIframe = (() => {
  try { return window.self !== window.top; } catch (_) { return true; }
})();
if (exitGlobeLabel) {
  exitGlobeLabel.textContent = isEmbeddedIframe ? '返回木屋' : '返回山谷';
}
const btnSgFs = document.getElementById('btn-sg-fullscreen');
if (!isEmbeddedIframe && isMobileSG) {
  document.body.classList.add('is-sg-mobile-standalone');
}
const sgUA = navigator.userAgent || '';
const isWeChatSG = /MicroMessenger/i.test(sgUA);
const isQQSG = /MQQBrowser|QQBrowser/i.test(sgUA) && !isWeChatSG;
const isIOSSG = /iPhone|iPad|iPod/i.test(sgUA);
const isGlobeFsNow = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const SVG_SG_ENTER = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
const SVG_SG_EXIT = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';
function syncSgFsBtn() {
  if (!btnSgFs) return;
  const on = isGlobeFsNow() || !!window.__sgVirtualLandscape;
  btnSgFs.innerHTML = on ? `${SVG_SG_EXIT}` : `${SVG_SG_ENTER}`;
  btnSgFs.title = on ? '退出横屏 / 全屏' : '切换全屏横屏';
  btnSgFs.setAttribute('aria-label', btnSgFs.title);
}
syncSgFsBtn();
document.addEventListener('fullscreenchange', syncSgFsBtn);
document.addEventListener('webkitfullscreenchange', syncSgFsBtn);
function applyGlobeVL(enable) {
  const r = document.documentElement.getBoundingClientRect();
  const pw = Math.max(1, Math.round(r.width || window.innerWidth || document.documentElement.clientWidth || 1));
  const ph = Math.max(1, Math.round(r.height || window.innerHeight || document.documentElement.clientHeight || 1));
  const can = !!enable && !isEmbeddedIframe && ph > pw + 20;
  window.__sgVirtualLandscape = can;
  if (can) {
    document.documentElement.style.setProperty('--vl-w', `${ph}px`);
    document.documentElement.style.setProperty('--vl-h', `${pw}px`);
    document.body.classList.add('is-virtual-landscape');
  } else {
    document.documentElement.style.removeProperty('--vl-w');
    document.documentElement.style.removeProperty('--vl-h');
    document.body.classList.remove('is-virtual-landscape');
  }
  syncSgFsBtn();
  handleGlobeResize();
  return can;
}
btnSgFs?.addEventListener('click', async (e) => {
  e.stopPropagation();
  const inFs = isGlobeFsNow();
  if (window.__sgVirtualLandscape || inFs) {
    if (window.__sgVirtualLandscape) applyGlobeVL(false);
    if (inFs) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (_) {}
    }
    setTimeout(handleGlobeResize, 120);
    setTimeout(handleGlobeResize, 420);
    return;
  }
  if (isWeChatSG || isIOSSG) {
    applyGlobeVL(true);
    return;
  }
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) await (isQQSG ? el.requestFullscreen() : el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen()));
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    try { await screen.orientation?.lock?.('landscape'); } catch (_) {}
  } catch (_) {}
  setTimeout(() => {
    const r = document.documentElement.getBoundingClientRect();
    const pw = Math.round(r.width || window.innerWidth || 1);
    const ph = Math.round(r.height || window.innerHeight || 1);
    if (ph > pw + 40 && !window.__sgVirtualLandscape) applyGlobeVL(true);
    handleGlobeResize();
  }, isQQSG ? 480 : 240);
});
function handleExitGlobe() {
  if (musicPlaying) {
    musicPlaying = false;
    syncMusicUI();
  }
  if (isEmbeddedIframe && window.parent) {
    try { window.parent.postMessage({ type: 'snowglobe-close' }, '*'); } catch (_) {}
  } else if (window.history.length > 1 && document.referrer && document.referrer.includes('first-snow-valley')) {
    window.history.back();
  } else {
    window.location.href = '../index.html';
  }
}
btnExitGlobe?.addEventListener('click', (e) => {
  e.stopPropagation();
  handleExitGlobe();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    handleExitGlobe();
  }
});

// ── 12. 主渲染循环 ───────────────────────────────────────────────────────────
let lastTs = performance.now();
let elapsed = 0;
let paused = false;

window.addEventListener('message', (ev) => {
  if (ev.data?.type === 'snowglobe-visibility') {
    paused = !ev.data.visible;
    if (paused && musicPlaying) {
      musicPlaying = false;
      syncMusicUI();
    }
    if (ev.data.visible && isEmbeddedIframe && window.parent) {
      try { window.parent.postMessage({ type: 'fsv-story-hello' }, '*'); } catch (_) {}
    }
  } else if (ev.data?.type === 'fsv-story-state' && ev.data.state) {
    sgStoryState = { ...sgStoryState, ...ev.data.state };
  } else if (ev.data?.type === 'fsv-story-crystal-reply') {
    if (ev.data.phase) sgStoryState.phase = ev.data.phase;
    if (!ev.data.triggeredTruth && ev.data.text) {
      showGlobeStoryToast(ev.data.text);
    }
  }
});
if (isEmbeddedIframe && window.parent) {
  try { window.parent.postMessage({ type: 'fsv-story-hello' }, '*'); } catch (_) {}
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  if (paused) return;

  elapsed += dt;
  auroraUniforms.uTime.value = elapsed;

  // 冰霜状态机平滑过渡
  if (frostState === 'melting') {
    frostGlobalOpacity = Math.max(0, frostGlobalOpacity - dt * 1.15);
    if (frostGlobalOpacity <= 0.005) {
      frostGlobalOpacity = 0;
      frostState = 'clear';
    }
  } else if (frostState === 'refrosting') {
    frostGlobalOpacity = Math.min(1, frostGlobalOpacity + dt * 1.65);
    if (frostGlobalOpacity >= 0.995) {
      frostGlobalOpacity = 1.0;
      frostState = 'frozen';
    }
  }
  frostEffect.uniforms.get('uFrostGlobal').value = frostGlobalOpacity;

  // 平滑插值降雪预设参数
  const targetCfg = SNOW_PRESETS[snowMode];
  const lerpK = 1 - Math.exp(-dt * 3.0);
  curSnowCfg.windX += (targetCfg.windX - curSnowCfg.windX) * lerpK;
  curSnowCfg.speedMul += (targetCfg.speedMul - curSnowCfg.speedMul) * lerpK;
  curSnowCfg.size += (targetCfg.size - curSnowCfg.size) * lerpK;
  curSnowCfg.innerConvect += (targetCfg.innerConvect - curSnowCfg.innerConvect) * lerpK;
  curSnowCfg.count += (targetCfg.count - curSnowCfg.count) * lerpK;
  extSnowMat.size = curSnowCfg.size;
  extSnowGeo.setDrawRange(0, Math.round(curSnowCfg.count));

  // 摇雪弹簧阻尼晃动 + 流体角动量指数粘滞衰减
  if (shakeBoost > 0.001) {
    shakeBoost = Math.max(0, shakeBoost - dt * 0.72);
  }
  const springAcc = -48.0 * globeTiltAngleZ - 5.2 * globeTiltVelZ;
  globeTiltVelZ += springAcc * dt;
  globeTiltAngleZ = THREE.MathUtils.clamp(globeTiltAngleZ + globeTiltVelZ * dt, -0.11, 0.11);
  globeRoot.rotation.z = globeTiltAngleZ;
  // 流体涡旋随粘滞阻力衰减（暴雪模式下保留适度内旋流）
  const minSwirl = curSnowCfg.innerConvect * 0.9;
  const swirlDecay = Math.exp(-dt * 0.26);
  fluidSwirlOmega *= swirlDecay;
  if (Math.abs(fluidSwirlOmega) < minSwirl && minSwirl > 0.12) {
    fluidSwirlOmega += Math.sign(fluidSwirlOmega || 1) * (minSwirl - Math.abs(fluidSwirlOmega)) * dt * 1.4;
  }

  // 桌面烛火与松枝花环暖灯实时摇曳
  const cFlickL = 0.90 + Math.sin(elapsed * 8.4) * 0.09 + Math.cos(elapsed * 14.2) * 0.05;
  const cFlickR = 0.92 + Math.cos(elapsed * 7.6 + 1.2) * 0.08;
  stageCandleLightL.intensity = 3.35 * cFlickL;
  stageCandleLightR.intensity = 2.35 * cFlickR;
  if (stageFlameMat) stageFlameMat.emissiveIntensity = 3.25 * cFlickL;
  if (stageFairyMat) stageFairyMat.emissiveIntensity = 2.55 + Math.sin(elapsed * 3.2) * 0.55;
  for (let i = 0; i < stageFlameHalos.length; i++) {
    const h = stageFlameHalos[i];
    const f = 0.92 + Math.sin(elapsed * 9.0 + h.phase) * 0.12;
    h.sp.scale.set(h.baseScale * f, h.baseScale * f, 1);
  }

  // 绯红丝带随风柔软波动
  {
    const pos = ribbonGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = ribbonPosBase[i * 3];
      const by = ribbonPosBase[i * 3 + 1];
      const tailFactor = THREE.MathUtils.clamp((1.7 - bx) / 3.4, 0, 1);
      const wave = Math.sin(bx * 2.2 - elapsed * 2.4) * 0.14 * tailFactor
        + Math.cos(bx * 4.0 - elapsed * 3.1) * 0.04 * tailFactor;
      pos.setZ(i, wave);
      pos.setY(i, by + Math.sin(bx * 1.6 - elapsed * 1.8) * 0.06 * tailFactor);
    }
    pos.needsUpdate = true;
    ribbonGeo.computeVertexNormals();
  }

  // 圣诞树星顶呼吸、GLB 暖窗微颤 & 烟囱袅袅微烟
  starMesh.rotation.y = Math.sin(elapsed * 0.8) * 0.18;
  const starScale = 0.58 + Math.sin(elapsed * 2.6) * 0.06;
  starHalo.scale.set(starScale, starScale, 1);
  glbStarHalo.scale.set(starScale * 0.96, starScale * 0.96, 1);
  const warmPulse = Math.sin(elapsed * 3.1) * 0.16 + Math.cos(elapsed * 5.7) * 0.08;
  treeWarmLight.intensity = 2.05 + warmPulse;
  glbTreeLight.intensity = 2.35 + warmPulse * 1.1;
  glbCabinFrontLight.intensity = 2.75 + Math.sin(elapsed * 4.2 + 0.7) * 0.22;
  glbCabinBackLight.intensity = 2.15 + Math.cos(elapsed * 3.8) * 0.18;
  if (glbGlowMat) glbGlowMat.emissiveIntensity = 2.65 + warmPulse * 0.85;
  for (let i = 0; i < fairyLights.length; i++) {
    const fl = fairyLights[i];
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 3.2 + fl.phase);
    fl.mat.color.copy(fl.baseCol).multiplyScalar(0.65 + pulse * 1.15);
  }
  for (let i = 0; i < chimneySmokePuffs.length; i++) {
    const puff = chimneySmokePuffs[i];
    const cyc = (elapsed * 0.22 + puff.phase) % 1.0;
    puff.sp.position.set(
      CHIMNEY_ORIGIN.x + Math.sin(elapsed * 1.1 + i) * 0.055 * cyc + puff.driftX * cyc,
      CHIMNEY_ORIGIN.y + cyc * 0.74,
      CHIMNEY_ORIGIN.z + Math.cos(elapsed * 0.9 + i) * 0.045 * cyc
    );
    const sc = 0.11 + cyc * 0.26;
    puff.sp.scale.set(sc, sc * 0.92, 1);
    puff.sp.material.opacity = Math.sin(cyc * Math.PI) * 0.34;
  }

  // 球内 3D 球腔流体物理引擎（真实重力-浮力 / 粘滞阻力 / 涡旋角动量 / 球壁弹性碰撞 / 微缩景观表面沉降堆积）
  let physSettledSnow = 0;
  let physActiveSnow = 0;
  const stepSphereFluidPhysics = (posArr, velArr, massArr, seedArr, settledArr, count, isGlitter) => {
    const R_INNER = GLOBE_R - 0.105;
    const gEff = isGlitter ? 0.24 : 0.34;    // 净重力（重力减流体浮力，金粉略轻缓落）
    const dragK = isGlitter ? 2.45 : 2.15;   // 水/甘油介质粘滞阻力系数
    const convect = curSnowCfg.innerConvect;
    const omega = fluidSwirlOmega;
    const absOmega = Math.abs(omega);

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      let x = posArr[idx];
      let y = posArr[idx + 1];
      let z = posArr[idx + 2];

      if (settledArr[i] === 1) {
        // 静置沉降状态：当涡旋剪切力或暴雪热对流足够大时，按真实物理阈值重新卷起扬雪
        if (absOmega > 1.05 || convect > 0.22) {
          const liftProb = (Math.max(0, absOmega - 0.9) * 0.45 + convect * 0.65) * dt;
          if (Math.random() < liftProb) {
            settledArr[i] = 0;
            velArr[idx] = -z * omega * 0.55 + (Math.random() - 0.5) * 0.28;
            velArr[idx + 1] = 0.45 + Math.random() * 0.65;
            velArr[idx + 2] = x * omega * 0.55 + (Math.random() - 0.5) * 0.28;
            y += 0.025;
            posArr[idx + 1] = y;
          }
        }
        if (settledArr[i] === 1) {
          if (!isGlitter) physSettledSnow++;
          continue;
        }
      }

      if (!isGlitter) physActiveSnow++;
      const seed = seedArr[i];
      const mass = massArr[i];
      let vx = velArr[idx];
      let vy = velArr[idx + 1];
      let vz = velArr[idx + 2];

      // 1) 球腔内局部流体目标速度场：刚体涡旋 (ω × r) + 中心微热对流上升 + 温和飘摆涡流
      const rXZ = Math.hypot(x, z);
      const vFluidX = -z * omega * 0.68 + Math.sin(elapsed * 1.35 + y * 2.1 + seed) * (0.08 + convect * 0.14);
      const vFluidZ =  x * omega * 0.68 + Math.cos(elapsed * 1.18 + y * 1.9 + seed) * (0.08 + convect * 0.14);
      // 涡旋强烈时中心区域产生微弱回流上托（Ekman 二次环流）
      const ekmanUp = absOmega * 0.14 * Math.exp(-rXZ * rXZ * 1.3) + convect * 0.22 * Math.sin(elapsed * 0.9 + seed);

      // 2) 流体粘滞阻力 + 净重力 + 轻微离心扩散
      const ax = (vFluidX - vx) * dragK + (x * omega * omega * 0.012);
      const ay = (ekmanUp - vy) * dragK - gEff * mass;
      const az = (vFluidZ - vz) * dragK + (z * omega * omega * 0.012);

      vx += ax * dt;
      vy += ay * dt;
      vz += az * dt;

      x += vx * dt;
      y += vy * dt;
      z += vz * dt;

      // 3) 精确球面玻璃内壁弹性碰撞（绝不穿球、不瞬间瞬移）
      const dy = y - GLOBE_CENTER_Y;
      const d = Math.hypot(x, dy, z);
      if (d > R_INNER) {
        const invD = 1.0 / d;
        const nx = x * invD;
        const ny = dy * invD;
        const nz = z * invD;
        x = nx * R_INNER;
        y = GLOBE_CENTER_Y + ny * R_INNER;
        z = nz * R_INNER;
        const vn = vx * nx + vy * ny + vz * nz;
        if (vn > 0) {
          // 球壁法向反射（恢复系数 0.28）并保留切向滑移
          vx -= 1.28 * vn * nx;
          vy -= 1.28 * vn * ny;
          vz -= 1.28 * vn * nz;
        }
      }

      // 4) 下底面雪坡 / 木屋屋顶 / 圣诞树冠真实物理沉降碰撞
      const floorY = getDioramaSurfaceY(x, z);
      if (y <= floorY + 0.018) {
        y = floorY + 0.018;
        const horizSpd = Math.hypot(vx, vz);
        if (vy < 0 && Math.abs(vy) < 0.34 && horizSpd < 0.45 && absOmega < 0.95 && convect < 0.18) {
          // 能量耗尽，自然停驻堆积在表面！
          settledArr[i] = 1;
          vx = vy = vz = 0;
        } else {
          // 仍有流体剪切力：沿表面轻弹滑移
          vy = Math.abs(vy) * 0.22 + absOmega * 0.08;
          vx *= 0.72;
          vz *= 0.72;
        }
      }

      posArr[idx] = x;
      posArr[idx + 1] = y;
      posArr[idx + 2] = z;
      velArr[idx] = vx;
      velArr[idx + 1] = vy;
      velArr[idx + 2] = vz;
    }
  };
  stepSphereFluidPhysics(innerSnowPos, innerSnowVel, innerSnowMass, innerSnowSeed, innerSnowSettled, INNER_SNOW_COUNT, false);
  innerSnowGeoPts.attributes.position.needsUpdate = true;
  stepSphereFluidPhysics(glitterPos, glitterVel, glitterMass, glitterSeed, glitterSettled, INNER_GLITTER_COUNT, true);
  glitterGeo.attributes.position.needsUpdate = true;

  // 环绕桌面与水晶球的极光暖金萤火微尘
  {
    const ap = ambGeo.attributes.position;
    for (let i = 0; i < AMBIENT_SPARK_COUNT; i++) {
      const idx = i * 3;
      const baseA = ambSeed[idx];
      const rad = ambSeed[idx + 1];
      const ph = ambSeed[idx + 2];
      const ang = baseA + elapsed * (0.08 + (i % 5) * 0.015);
      let y = ap.array[idx + 1] + (0.14 + (i % 4) * 0.05) * dt;
      if (y > 2.65) y = -1.42;
      ap.array[idx] = Math.cos(ang) * (rad + Math.sin(elapsed * 0.7 + ph) * 0.24);
      ap.array[idx + 1] = y;
      ap.array[idx + 2] = Math.sin(ang) * (rad + Math.cos(elapsed * 0.6 + ph) * 0.24);
    }
    ap.needsUpdate = true;
  }

  // 外部全屏 3D 降雪循环
  {
    const pos = extSnowGeo.attributes.position;
    const activeCount = Math.round(curSnowCfg.count);
    for (let i = 0; i < activeCount; i++) {
      const idx = i * 3;
      const fall = extSnowMeta[idx] * curSnowCfg.speedMul;
      const phase = extSnowMeta[idx + 1];
      const sway = extSnowMeta[idx + 2];
      let x = pos.array[idx] + (curSnowCfg.windX + Math.sin(elapsed * 1.3 + phase) * sway * 0.35) * dt;
      let y = pos.array[idx + 1] - fall * dt;
      let z = pos.array[idx + 2] + Math.cos(elapsed * 0.9 + phase) * sway * 0.18 * dt;
      if (y < -2.6) y = 8.8;
      if (x > 13.5) x = -13.5;
      if (x < -13.5) x = 13.5;
      pos.array[idx] = x;
      pos.array[idx + 1] = y;
      pos.array[idx + 2] = z;
    }
    pos.needsUpdate = true;
  }

  // 前景结晶大雪花
  for (const bf of bigFlakes) {
    bf.sp.position.y -= bf.speed * (0.7 + curSnowCfg.speedMul * 0.35) * dt;
    bf.sp.position.x += (curSnowCfg.windX * 0.32 + Math.sin(elapsed + bf.phase) * 0.16) * dt;
    bf.sp.material.rotation += bf.spin * dt;
    if (bf.sp.position.y < -3.4) bf.sp.position.y = 4.4;
    if (bf.sp.position.x > 6.8) bf.sp.position.x = -6.8;
  }

  // 底部蓝雾微漂
  for (const m of mistSprites) {
    m.sp.position.x = m.baseX + Math.sin(elapsed * 0.22 + m.phase) * 0.65;
  }

  // 音乐播放器音序驱动
  if (musicPlaying) {
    const tr = TRACKS[trackIdx];
    musicElapsed += dt;
    if (musicElapsed >= tr.durationSec) {
      musicElapsed = 0;
      trackIdx = (trackIdx + 1) % TRACKS.length;
      noteStep = 0;
    }
    const stepDur = 60 / tr.bpm / 2;
    noteAccum += dt;
    if (noteAccum >= stepDur) {
      noteAccum -= stepDur;
      const melNote = tr.melody[noteStep % tr.melody.length];
      if (melNote > 0) playMusicBoxNote(melNote, stepDur * 2.8, 0.20, false);
      if (noteStep % 2 === 0) {
        const bassNote = tr.bass[(noteStep >> 1) % tr.bass.length];
        if (bassNote > 0) playMusicBoxNote(bassNote, stepDur * 4.5, 0.12, true);
      }
      noteStep++;
    }
    syncMusicUI();
  }

  updateCameraFromOrbit(dt);
  composer.render(dt);
}

function handleGlobeResize() {
  try { window.scrollTo(0, 0); } catch (_) {}
  const r = document.documentElement.getBoundingClientRect();
  const pw = Math.round(r.width || window.innerWidth || 1);
  const ph = Math.round(r.height || window.innerHeight || 1);
  if (pw > ph + 20 && window.__sgVirtualLandscape) {
    window.__sgVirtualLandscape = false;
    document.body.classList.remove('is-virtual-landscape');
    document.documentElement.style.removeProperty('--vl-w');
    document.documentElement.style.removeProperty('--vl-h');
  } else if (window.__sgVirtualLandscape && ph > pw + 20) {
    document.documentElement.style.setProperty('--vl-w', `${ph}px`);
    document.documentElement.style.setProperty('--vl-h', `${pw}px`);
  }
  const { w, h } = getViewportWH();
  if (w < 16 || h < 16) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(computeSgDpr(w, h));
  renderer.setSize(w, h, false);
  composer.setSize(w, h, false);
}
if (typeof ResizeObserver === 'function') {
  try { new ResizeObserver(() => handleGlobeResize()).observe(document.documentElement); } catch (_) {}
}
window.addEventListener('resize', handleGlobeResize);
window.visualViewport?.addEventListener('resize', handleGlobeResize);
window.addEventListener('orientationchange', () => {
  handleGlobeResize();
  setTimeout(handleGlobeResize, 80);
  setTimeout(handleGlobeResize, 240);
  setTimeout(handleGlobeResize, 480);
});
document.addEventListener('fullscreenchange', () => {
  handleGlobeResize();
  setTimeout(handleGlobeResize, 80);
  setTimeout(handleGlobeResize, 260);
});
document.addEventListener('webkitfullscreenchange', () => {
  handleGlobeResize();
  setTimeout(handleGlobeResize, 80);
  setTimeout(handleGlobeResize, 260);
});

// 调试与自动化测试探针
window.__snowGlobe = {
  getState: () => {
    let settled = 0;
    for (let i = 0; i < INNER_SNOW_COUNT; i++) if (innerSnowSettled[i] === 1) settled++;
    return {
      glbLoaded,
      stageLoaded,
      shadowMapSize: keyLight.shadow.mapSize.x,
      frostState,
      frostGlobalOpacity: +frostGlobalOpacity.toFixed(3),
      frostWipedRatio: +frostWipedRatio.toFixed(3),
      snowMode,
      musicPlaying,
      trackName: TRACKS[trackIdx].name,
      orbitTheta: +orbit.theta.toFixed(3),
      orbitPhi: +orbit.phi.toFixed(3),
      particles: {
        innerSnow: INNER_SNOW_COUNT,
        innerGlitter: INNER_GLITTER_COUNT,
        extSnowMax: EXT_SNOW_MAX,
        bigFlakes: BIG_FLAKE_COUNT,
        ambientSparks: AMBIENT_SPARK_COUNT,
      },
      physics: {
        settledCount: settled,
        activeCount: INNER_SNOW_COUNT - settled,
        swirlOmega: +fluidSwirlOmega.toFixed(3),
      },
      exitButtonPresent: !!document.getElementById('btn-exit-globe'),
      pixelRatio: +renderer.getPixelRatio().toFixed(2),
      drawingBuffer: (() => {
        const s = new THREE.Vector2();
        renderer.getDrawingBufferSize(s);
        return { w: s.x, h: s.y };
      })(),
      renderCalls: lastSceneRender.calls || renderer.info.render.calls,
      triangles: lastSceneRender.triangles || renderer.info.render.triangles,
    };
  },
  setSnowMode,
  triggerRefrost,
  triggerGlobeShake,
  clearFrostInstant: () => {
    frostGlobalOpacity = 0;
    frostState = 'clear';
    frostOverlayEl.classList.remove('is-active');
    frostEffect.uniforms.get('uFrostGlobal').value = 0;
  },
  wipeFrostAt,
  setOrbit: (theta, phi = 1.44, radius = 6.45) => {
    orbit.theta = orbit.targetTheta = theta;
    orbit.phi = orbit.targetPhi = phi;
    orbit.radius = orbit.targetRadius = radius;
    orbit.lastInteractTs = performance.now();
  },
};

requestAnimationFrame(animate);
