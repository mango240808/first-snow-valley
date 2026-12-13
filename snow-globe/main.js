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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x051226);
scene.fog = new THREE.FogExp2(0x0b2142, 0.022);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 160);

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

const keyLight = new THREE.DirectionalLight(0xd8eeff, 1.75);
keyLight.position.set(4.8, 7.6, 5.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1.5;
keyLight.shadow.camera.far = 22;
const dCam = 3.1;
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

// 绵软雪地地形（中央微拱承托水晶球底座）
const groundGeo = new THREE.PlaneGeometry(90, 90, 88, 88);
groundGeo.rotateX(-Math.PI / 2);
{
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const mound = Math.exp(-r * r * 0.055) * 0.28;
    const ripple = Math.sin(x * 0.38) * Math.cos(z * 0.34) * 0.22 + Math.sin((x + z) * 0.16) * 0.35;
    const farRise = Math.max(0, (r - 12) * 0.16);
    pos.setY(i, -1.78 + mound + ripple * Math.min(1, r / 4.5) + farRise);
  }
  groundGeo.computeVertexNormals();
}
const snowGroundMat = new THREE.MeshStandardMaterial({
  color: 0xd9ecff,
  roughness: 0.78,
  metalness: 0.05,
});
const groundMesh = new THREE.Mesh(groundGeo, snowGroundMat);
groundMesh.receiveShadow = true;
scene.add(groundMesh);

// 远景环绕雪松剪影林（InstancedMesh 零压力营造森林纵深感）
{
  const treeCount = 72;
  const coneGeo = new THREE.ConeGeometry(1.15, 5.4, 7);
  coneGeo.translate(0, 2.7, 0);
  const treeMat = new THREE.MeshStandardMaterial({
    color: 0x0f2a4c,
    roughness: 0.92,
    metalness: 0.0,
  });
  const forest = new THREE.InstancedMesh(coneGeo, treeMat, treeCount);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.07;
    const rad = 14.5 + (i % 7) * 2.4;
    const sc = 0.75 + ((i * 19) % 10) * 0.11;
    p.set(Math.cos(ang) * rad, -1.6 + Math.max(0, (rad - 12) * 0.14), Math.sin(ang) * rad);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang * 1.7);
    s.set(sc * 0.85, sc, sc * 0.85);
    m4.compose(p, q, s);
    forest.setMatrixAt(i, m4);
  }
  forest.instanceMatrix.needsUpdate = true;
  scene.add(forest);
}

// 飘荡的冬夜蓝雾团（烘托视频中水晶球脚下的梦幻雪雾）
const mistSprites = [];
const mistTex = createSoftGlowTex('rgba(165,214,255,0.26)', 'rgba(98,164,230,0.11)');
for (let i = 0; i < 14; i++) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );
  const ang = (i / 14) * Math.PI * 2;
  const r = 3.2 + (i % 4) * 1.8;
  sp.position.set(Math.cos(ang) * r, -1.15 + (i % 3) * 0.25, Math.sin(ang) * r - 1.2);
  const sc = 5.5 + (i % 3) * 2.2;
  sp.scale.set(sc * 1.4, sc * 0.55, 1);
  scene.add(sp);
  mistSprites.push({ sp, baseX: sp.position.x, phase: i * 0.9 });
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

const glbTreeLight = new THREE.PointLight(0xffc45c, 2.4, 3.4, 1.55);
glbTreeLight.position.set(-0.50, 0.42, 0.14);
globeFxGroup.add(glbTreeLight);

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
    './winter_snowglobe.glb?v=20261214a',
    (gltf) => {
      const model = gltf.scene;
      glbGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfff4c6,
        emissive: 0xffae34,
        emissiveIntensity: 2.75,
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
        if (obj.material) {
          obj.material.envMapIntensity = n.includes('Pedestal') ? 1.55 : 1.18;
          obj.material.needsUpdate = true;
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

// 6D) 水晶玻璃球穹顶（物理通透玻璃 + 冰蓝 Fresnel 边缘高光 + 经典右上角弧形窗格反射！）
const GLOBE_R = 1.62;
const GLOBE_CENTER_Y = 0.30;

const glassOuterMat = new THREE.MeshPhysicalMaterial({
  color: 0xedf7ff,
  roughness: 0.025,
  metalness: 0.0,
  transmission: 0.0,
  ior: 1.48,
  transparent: true,
  opacity: 0.14,
  clearcoat: 1.0,
  clearcoatRoughness: 0.015,
  reflectivity: 1.0,
  envMapIntensity: 2.15,
  depthWrite: false,
});
const glassSphere = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R, 64, 48), glassOuterMat);
glassSphere.position.y = GLOBE_CENTER_Y;
glassSphere.renderOrder = 6;
globeRoot.add(glassSphere);

// 玻璃边缘 Fresnel 极光冰蓝光晕 + 左右双侧弧形四格窗影高光（1:1 复刻概念图透亮水晶质感）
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
      float mullion = smoothstep(0.011, 0.024, abs(winUv.x)) * smoothstep(0.011, 0.024, abs(winUv.y));
      float winSoft = smoothstep(halfSz.x + 0.05, halfSz.x - 0.02, abs(winUv.x))
                    * smoothstep(halfSz.y + 0.05, halfSz.y - 0.02, abs(winUv.y))
                    * smoothstep(0.60, 0.86, projZ);
      return winSoft * mullion;
    }
    void main() {
      vec3 N = normalize(vNormalW);
      vec3 V = normalize(vViewDir);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fresnel = pow(1.0 - ndv, 3.0);
      float rimEdge = smoothstep(0.58, 0.985, 1.0 - ndv);

      vec3 rDir = reflect(-V, N);
      // 左侧柔和主四格窗格反射 + 右侧次弧形窗格反射（随相机 360° 视角自然跟转）
      float winL = curvedWindow(rDir, normalize(vec3(-0.62, 0.44, 0.65)), vec2(0.24, 0.22)) * 0.52;
      float winR = curvedWindow(rDir, normalize(vec3(0.58, 0.46, 0.67)), vec2(0.22, 0.20)) * 0.46;
      // 顶部圆弧清透高光带
      float topArc = pow(max(0.0, dot(rDir, normalize(vec3(0.0, 0.94, 0.34)))), 22.0) * 0.55;
      // 底部微暖内反射光晕
      float bottomWarm = smoothstep(-0.15, -0.75, vLocalPos.y) * fresnel * 0.36;

      vec3 col = vec3(0.42, 0.86, 1.0) * fresnel * 0.72
               + vec3(0.84, 0.97, 1.0) * rimEdge * 0.52
               + vec3(0.88, 0.96, 1.0) * (winL + winR + topArc)
               + vec3(1.0, 0.78, 0.44) * bottomWarm;
      float alpha = clamp(fresnel * 0.86 + winL + winR + topArc + bottomWarm, 0.0, 0.94);
      gl_FragColor = vec4(col, alpha);
    }
  `,
});
const glassRim = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R + 0.006, 64, 48), glassRimMat);
glassRim.position.y = GLOBE_CENTER_Y;
glassRim.renderOrder = 7;
globeRoot.add(glassRim);

// ── 7. 球内微光飘雪 + 球外三级降雪（轻雪 / 中雪 / 暴雪 + 前景结晶雪花） ─────────
let snowMode = 'light'; // 'light' | 'medium' | 'blizzard'
let shakeBoost = 0.0;

// 7A) 球内 650 粒柔光飘雪（严格约束在球体内部）
const INNER_SNOW_COUNT = 650;
const innerSnowPos = new Float32Array(INNER_SNOW_COUNT * 3);
const innerSnowVel = new Float32Array(INNER_SNOW_COUNT * 3);
const innerSnowSeed = new Float32Array(INNER_SNOW_COUNT);
for (let i = 0; i < INNER_SNOW_COUNT; i++) {
  const u = Math.random();
  const v = Math.random();
  const theta = u * Math.PI * 2;
  const phi = Math.acos(2 * v - 1);
  const r = Math.cbrt(Math.random()) * (GLOBE_R - 0.14);
  innerSnowPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  innerSnowPos[i * 3 + 1] = GLOBE_CENTER_Y + r * Math.cos(phi);
  innerSnowPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  innerSnowVel[i * 3] = (Math.random() - 0.5) * 0.16;
  innerSnowVel[i * 3 + 1] = -(0.12 + Math.random() * 0.22);
  innerSnowVel[i * 3 + 2] = (Math.random() - 0.5) * 0.16;
  innerSnowSeed[i] = Math.random() * 6.28;
}
const innerSnowGeoPts = new THREE.BufferGeometry();
innerSnowGeoPts.setAttribute('position', new THREE.BufferAttribute(innerSnowPos, 3));
const innerSnowPtsMat = new THREE.PointsMaterial({
  map: softGlowTex,
  color: 0xffffff,
  size: 0.068,
  transparent: true,
  opacity: 0.92,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const innerSnowPts = new THREE.Points(innerSnowGeoPts, innerSnowPtsMat);
innerSnowPts.renderOrder = 5;
globeFxGroup.add(innerSnowPts);

// 7B) 外部全屏 3D 降雪（最高 2800 粒，通过 drawRange 与风速实时切换轻/中/暴雪）
const EXT_SNOW_MAX = 2800;
const extSnowPos = new Float32Array(EXT_SNOW_MAX * 3);
const extSnowMeta = new Float32Array(EXT_SNOW_MAX * 3); // fallSpeed, phase, sway
for (let i = 0; i < EXT_SNOW_MAX; i++) {
  extSnowPos[i * 3] = (Math.random() - 0.5) * 26;
  extSnowPos[i * 3 + 1] = (Math.random() - 0.3) * 14;
  extSnowPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
  extSnowMeta[i * 3] = 0.65 + Math.random() * 1.1;
  extSnowMeta[i * 3 + 1] = Math.random() * 6.28;
  extSnowMeta[i * 3 + 2] = 0.4 + Math.random() * 0.9;
}
const extSnowGeo = new THREE.BufferGeometry();
extSnowGeo.setAttribute('position', new THREE.BufferAttribute(extSnowPos, 3));
const extSnowMat = new THREE.PointsMaterial({
  map: softGlowTex,
  color: 0xeaf6ff,
  size: 0.11,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const extSnowPts = new THREE.Points(extSnowGeo, extSnowMat);
scene.add(extSnowPts);

// 7C) 前景大颗结晶雪花（虚化旋转大雪花，提升画面精致层次）
const BIG_FLAKE_COUNT = 26;
const bigFlakes = [];
for (let i = 0; i < BIG_FLAKE_COUNT; i++) {
  const mat = new THREE.SpriteMaterial({
    map: crystalFlakeTex,
    color: 0xdaf2ff,
    transparent: true,
    opacity: 0.48 + (i % 3) * 0.15,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sp = new THREE.Sprite(mat);
  sp.position.set(
    (Math.random() - 0.5) * 12,
    (Math.random() - 0.35) * 7.5,
    (Math.random() < 0.5 ? 1 : -1) * (2.6 + Math.random() * 3.2)
  );
  const sc = 0.24 + Math.random() * 0.44;
  sp.scale.set(sc, sc, 1);
  scene.add(sp);
  bigFlakes.push({ sp, speed: 0.24 + Math.random() * 0.32, spin: (Math.random() - 0.5) * 0.7, phase: Math.random() * 6.28 });
}

const SNOW_PRESETS = {
  light:    { label: '轻雪', count: 520,  windX: 0.35, speedMul: 0.85, size: 0.105, innerMul: 0.85 },
  medium:   { label: '中雪', count: 1450, windX: 1.55, speedMul: 1.45, size: 0.125, innerMul: 1.35 },
  blizzard: { label: '暴雪', count: 2800, windX: 4.85, speedMul: 2.55, size: 0.155, innerMul: 2.25 },
};
let curSnowCfg = { ...SNOW_PRESETS.light };

function setSnowMode(mode) {
  if (!SNOW_PRESETS[mode]) return;
  snowMode = mode;
  document.getElementById('snow-mode-label').textContent = SNOW_PRESETS[mode].label;
  document.querySelectorAll('.sp-item[data-snow]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.snow === mode);
  });
  if (mode === 'blizzard') triggerGlobeShake(1.1);
}
setSnowMode('light');

function triggerGlobeShake(power = 1.0) {
  shakeBoost = Math.min(2.2, shakeBoost + power);
  for (let i = 0; i < INNER_SNOW_COUNT; i++) {
    const idx = i * 3;
    innerSnowVel[idx] += (Math.random() - 0.5) * 1.6 * power;
    innerSnowVel[idx + 1] += (0.55 + Math.random() * 1.15) * power;
    innerSnowVel[idx + 2] += (Math.random() - 0.5) * 1.6 * power;
  }
  playChimeShimmer();
}

// ── 8. 实时冰霜玻璃擦拭 Post-Processing Shader（完全还原视频 00:02-00:05 体验） ─
const FROST_W = 256;
const FROST_H = 144;
const frostCanvas = document.createElement('canvas');
frostCanvas.width = FROST_W;
frostCanvas.height = FROST_H;
const frostCtx = frostCanvas.getContext('2d', { willReadFrequently: true });

// 预绘边缘结晶雪花冰纹图（纯蓝白结晶质感）
const frostCrystalCanvas = document.createElement('canvas');
frostCrystalCanvas.width = 512;
frostCrystalCanvas.height = 512;
{
  const fctx = frostCrystalCanvas.getContext('2d');
  fctx.clearRect(0, 0, 512, 512);
  let seed = 1225;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 68; i++) {
    const cx = rnd() * 512;
    const cy = rnd() * 512;
    const rad = 14 + rnd() * 34;
    fctx.save();
    fctx.translate(cx, cy);
    fctx.rotate(rnd() * Math.PI);
    fctx.strokeStyle = `rgba(110, 198, 255, ${0.32 + rnd() * 0.45})`;
    fctx.lineWidth = 1.4 + rnd() * 1.2;
    for (let k = 0; k < 6; k++) {
      fctx.rotate(Math.PI / 3);
      fctx.beginPath();
      fctx.moveTo(0, 0);
      fctx.lineTo(0, -rad);
      fctx.moveTo(0, -rad * 0.48);
      fctx.lineTo(-rad * 0.24, -rad * 0.72);
      fctx.moveTo(0, -rad * 0.48);
      fctx.lineTo(rad * 0.24, -rad * 0.72);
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

function wipeFrostAt(clientX, clientY, radiusPx = 30) {
  if (frostState !== 'frozen') return;
  const x = (clientX / Math.max(1, window.innerWidth)) * FROST_W;
  const y = (clientY / Math.max(1, window.innerHeight)) * FROST_H;
  const r = (radiusPx / Math.max(1, window.innerHeight)) * FROST_H * 2.2;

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

        // 有机冰晶融化边缘扰动（擦除边缘呈现细腻冰花羽化感）
        float n = fnoise(uv * vec2(18.0, 11.0) + vec2(0.0, 0.2));
        float frost = smoothstep(0.06, 0.92, clamp(maskRaw + (n - 0.5) * 0.22 * maskRaw, 0.0, 1.0));

        // 12 采样黄金角毛玻璃散景模糊（透过冰霜隐约看见温暖发光的圣诞树与木屋！）
        vec2 texel = 1.0 / resolution;
        float blurR = (10.0 + frost * 26.0);
        vec3 blurred = vec3(0.0);
        float wSum = 0.0;
        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float ang = fi * 2.39996 + n * 1.4;
          float rad = sqrt((fi + 0.5) / 12.0) * blurR;
          vec2 jitter = (vec2(fnoise(uv * 42.0 + fi), fnoise(uv * 42.0 - fi)) - 0.5) * 6.0 * frost;
          vec2 sampleUv = clamp(uv + (vec2(cos(ang), sin(ang)) * rad + jitter) * texel, vec2(0.002), vec2(0.998));
          blurred += texture2D(inputBuffer, sampleUv).rgb;
          wSum += 1.0;
        }
        blurred /= wSum;

        // 冰蓝寒霜色调 + 边缘结晶雪花纹路
        vec2 aspectUv = vec2(uv.x * (resolution.x / max(1.0, resolution.y)), uv.y);
        vec4 crys1 = texture2D(uFrostCrystal, aspectUv * 1.15);
        vec4 crys2 = texture2D(uFrostCrystal, aspectUv * 1.85 + vec2(0.37, 0.21));
        float crystalPat = clamp(crys1.a * 0.78 + crys2.a * 0.55, 0.0, 1.0);
        float edgeBias = smoothstep(0.18, 0.72, length((uv - 0.5) * vec2(1.15, 1.0)));

        vec3 icyBase = mix(blurred * vec3(0.68, 0.88, 1.14), vec3(0.07, 0.24, 0.50), 0.42 + edgeBias * 0.26);
        // 温暖中心透光（让圣诞树与木屋的橙金辉光穿透毛玻璃）
        float warmLuma = max(blurred.r - blurred.b * 0.55, 0.0);
        icyBase += vec3(0.95, 0.62, 0.28) * warmLuma * 0.46;

        // 冰晶雪花高光
        float sparkle = 0.85 + 0.15 * sin(uTime * 2.4 + uv.x * 24.0 + uv.y * 19.0);
        icyBase += vec3(0.42, 0.78, 1.0) * crystalPat * (0.45 + edgeBias * 0.55) * sparkle;

        // 融化边缘冰晶高亮描边
        float meltRim = smoothstep(0.08, 0.42, frost) * smoothstep(0.86, 0.42, frost);
        icyBase += vec3(0.55, 0.86, 1.0) * meltRim * 0.34;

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
const bloomEffect = new BloomEffect({
  luminanceThreshold: 0.9,
  luminanceSmoothing: 0.25,
  intensity: 0.68,
  mipmapBlur: true,
  radius: 0.64,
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

// 指针事件：结霜态滑动即擦霜（悬停移动也可擦，与视频中鼠标直接划开冰霜一致！）
let lastWipeX = -1;
let lastWipeY = -1;

canvas.addEventListener('pointerdown', (e) => {
  ensureAudioReady();
  if (frostState === 'frozen') {
    wipeFrostAt(e.clientX, e.clientY, 36);
    lastWipeX = e.clientX;
    lastWipeY = e.clientY;
    return;
  }
  orbit.dragging = true;
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
  orbit.lastInteractTs = performance.now();
  canvas.setPointerCapture?.(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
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
  if (!orbit.dragging) return;
  const dx = e.clientX - orbit.lastX;
  const dy = e.clientY - orbit.lastY;
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
  orbit.targetTheta -= dx * 0.0072;
  orbit.targetPhi = THREE.MathUtils.clamp(orbit.targetPhi - dy * 0.0055, 0.72, 1.72);
  orbit.lastInteractTs = performance.now();
});

const endDrag = () => {
  orbit.dragging = false;
  lastWipeX = -1;
  lastWipeY = -1;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => { lastWipeX = -1; lastWipeY = -1; });

canvas.addEventListener('wheel', (e) => {
  if (frostState !== 'clear') return;
  e.preventDefault();
  orbit.targetRadius = THREE.MathUtils.clamp(orbit.targetRadius + e.deltaY * 0.0036, 4.1, 9.2);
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

btnShakeGlobe.addEventListener('click', (e) => {
  e.stopPropagation();
  triggerGlobeShake(1.3);
  setPopoverOpen(false);
});

btnRefrost.addEventListener('click', (e) => {
  e.stopPropagation();
  setPopoverOpen(false);
  triggerRefrost();
});

window.addEventListener('click', () => setPopoverOpen(false));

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
  }
});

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
  curSnowCfg.innerMul += (targetCfg.innerMul - curSnowCfg.innerMul) * lerpK;
  curSnowCfg.count += (targetCfg.count - curSnowCfg.count) * lerpK;
  extSnowMat.size = curSnowCfg.size;
  extSnowGeo.setDrawRange(0, Math.round(curSnowCfg.count));

  // 摇雪衰减与轻微球体晃动反馈
  if (shakeBoost > 0.001) {
    shakeBoost = Math.max(0, shakeBoost - dt * 0.72);
    globeRoot.rotation.z = Math.sin(elapsed * 26.0) * 0.045 * Math.min(1, shakeBoost);
  } else {
    globeRoot.rotation.z *= 0.9;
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

  // 球内雪花物理循环
  {
    const pos = innerSnowGeoPts.attributes.position;
    const maxR = GLOBE_R - 0.13;
    const spd = curSnowCfg.innerMul + shakeBoost * 1.6;
    for (let i = 0; i < INNER_SNOW_COUNT; i++) {
      const idx = i * 3;
      const seed = innerSnowSeed[i];
      innerSnowVel[idx] += (Math.sin(elapsed * 1.4 + seed) * 0.12 - innerSnowVel[idx]) * dt * 1.8;
      innerSnowVel[idx + 1] += (-(0.16 + (i % 5) * 0.04) * curSnowCfg.innerMul - innerSnowVel[idx + 1]) * dt * 1.4;
      innerSnowVel[idx + 2] += (Math.cos(elapsed * 1.2 + seed) * 0.12 - innerSnowVel[idx + 2]) * dt * 1.8;

      let x = pos.array[idx] + innerSnowVel[idx] * dt * (0.7 + spd * 0.35);
      let y = pos.array[idx + 1] + innerSnowVel[idx + 1] * dt;
      let z = pos.array[idx + 2] + innerSnowVel[idx + 2] * dt * (0.7 + spd * 0.35);

      const dy = y - GLOBE_CENTER_Y;
      const d = Math.hypot(x, dy, z);
      if (d > maxR || y < -0.46) {
        // 重新从球顶随机飘落
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * (maxR * 0.78);
        x = Math.cos(a) * rr;
        z = Math.sin(a) * rr;
        y = GLOBE_CENTER_Y + Math.sqrt(Math.max(0.05, maxR * maxR - rr * rr)) * (0.72 + Math.random() * 0.25);
      }
      pos.array[idx] = x;
      pos.array[idx + 1] = y;
      pos.array[idx + 2] = z;
    }
    pos.needsUpdate = true;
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

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// 调试与自动化测试探针
window.__snowGlobe = {
  getState: () => ({
    glbLoaded,
    shadowMapSize: keyLight.shadow.mapSize.x,
    frostState,
    frostGlobalOpacity: +frostGlobalOpacity.toFixed(3),
    frostWipedRatio: +frostWipedRatio.toFixed(3),
    snowMode,
    musicPlaying,
    trackName: TRACKS[trackIdx].name,
    orbitTheta: +orbit.theta.toFixed(3),
    orbitPhi: +orbit.phi.toFixed(3),
    renderCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  }),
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
