import * as THREE from 'three';

/**
 * 3D 纸艺立体书核心引擎：
 * - 棉浆纸纹理法线 & 复古木桌纹理
 * - 双面真实厚度水彩插画切块构造器（正面插画 + 背面暖米白纸背 + 精准透明轮廓阴影）
 * - 铰链弹簧折纸展开/折叠运动 + 柔和 WebAudio 翻纸音效
 */

let sharedBumpTex = null;
const texLoader = new THREE.TextureLoader();

export function getPaperBumpTexture() {
  if (sharedBumpTex) return sharedBumpTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const v = 114 + Math.floor(rand() * 36);
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 22;
    const ang = (rand() - 0.5) * 0.65;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  sharedBumpTex = tex;
  return tex;
}

export function applyPaperGrain(ctx, w, h, alpha = 0.05) {
  ctx.save();
  let seed = 4291;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 1600; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.6 + rand() * 1.5;
    ctx.fillStyle = rand() > 0.5
      ? `rgba(255,250,240,${alpha})`
      : `rgba(42,30,20,${alpha * 0.8})`;
    ctx.fillRect(x, y, r, r);
  }
  ctx.restore();
}

export function createPaperMaterial(color, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.94,
    metalness: opts.metalness ?? 0.0,
    bumpMap: getPaperBumpTexture(),
    bumpScale: opts.bumpScale ?? 0.012,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
  });
  if (opts.map) {
    opts.map.colorSpace = THREE.SRGBColorSpace;
    mat.map = opts.map;
  }
  return mat;
}

export function createGoldFoilMaterial(color = 0xd8a84e) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.34,
    metalness: 0.56,
    bumpMap: getPaperBumpTexture(),
    bumpScale: 0.006,
    emissive: new THREE.Color(0x3a2608),
    emissiveIntensity: 0.22,
  });
}

/** 创建暖色复古实木桌板贴图 */
export function createWarmWoodDeskTexture() {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3b2619';
  ctx.fillRect(0, 0, w, h);

  // 拼接复古木板条与细腻年轮
  const plankH = 128;
  for (let p = 0; p < h / plankH; p++) {
    const y0 = p * plankH;
    const tone = p % 2 === 0 ? '#432c1d' : '#382417';
    ctx.fillStyle = tone;
    ctx.fillRect(0, y0, w, plankH - 3);

    // 柔和木纹纤维
    for (let i = 0; i < 42; i++) {
      const yy = y0 + (i / 42) * plankH;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(24, 14, 8, 0.24)' : 'rgba(116, 78, 48, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      for (let x = 0; x <= w; x += 64) {
        ctx.lineTo(x, yy + Math.sin(x * 0.008 + p * 1.9 + i * 0.4) * 3.5);
      }
      ctx.stroke();
    }
    // 木板拼缝阴影
    ctx.fillStyle = 'rgba(14, 8, 4, 0.62)';
    ctx.fillRect(0, y0 + plankH - 3, w, 3);
  }

  // 四周柔光暗角
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, 160, w * 0.5, h * 0.5, w * 0.68);
  vig.addColorStop(0, 'rgba(255, 220, 170, 0.08)');
  vig.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(10, 6, 4, 0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 加载高清透明纸艺切块纹理，自动设置 sRGB 与高各向异性
 */
export function loadCutoutTexture(url, onReady) {
  const tex = texLoader.load(url, (loaded) => {
    if (onReady) onReady(loaded);
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * 构建双面真实厚度纸艺插画切块（底边精确对齐 y = 0，绕 X 轴折痕立起）
 * - 正面：水彩纸艺插画 + 棉浆纸微凹凸 + alphaTest 精准模切阴影
 * - 背面：暖米白棉浆纸背衬（同轮廓，微距错层 0.022 营造真实厚卡纸质感）
 * - 底部可选折纸立脚小卡舌
 */
export function createCutoutStandee(url, width, aspect, opts = {}) {
  const height = width / aspect;
  const group = new THREE.Group();
  const thickness = opts.thickness ?? 0.022;
  const tex = loadCutoutTexture(url);

  const frontGeo = new THREE.PlaneGeometry(width, height);
  if (opts.anchorBottom !== false) {
    frontGeo.translate(0, height * 0.5, 0);
  }

  const frontMat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: opts.alphaTest ?? 0.38,
    roughness: opts.roughness ?? 0.91,
    metalness: 0.0,
    bumpMap: getPaperBumpTexture(),
    bumpScale: 0.008,
    side: THREE.FrontSide,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
  });

  // 背面暖米白纸背：用同一张 PNG 作为 map 但偏暖米白压低对比，或使用 alphaMap 保留剪影
  const backMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: new THREE.Color(0xefe6d4),
    alphaTest: opts.alphaTest ?? 0.38,
    roughness: 0.96,
    metalness: 0.0,
    bumpMap: getPaperBumpTexture(),
    bumpScale: 0.012,
    side: THREE.BackSide,
  });
  // 让背面呈现温润素雅的米白水彩背纸效果（利用 onBeforeCompile 将漫反射颜色柔和融合至米白）
  backMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        diffuseColor.a *= sampledDiffuseColor.a;
        diffuseColor.rgb = mix(vec3(0.92, 0.88, 0.80), sampledDiffuseColor.rgb, 0.14);
      #endif`
    );
  };

  const frontMesh = new THREE.Mesh(frontGeo, frontMat);
  frontMesh.position.z = thickness * 0.5;
  frontMesh.castShadow = opts.castShadow ?? true;
  frontMesh.receiveShadow = opts.receiveShadow ?? true;

  const backMesh = new THREE.Mesh(frontGeo, backMat);
  backMesh.position.z = -thickness * 0.5;
  backMesh.castShadow = false;
  backMesh.receiveShadow = opts.receiveShadow ?? true;

  group.add(frontMesh, backMesh);

  // 可选：后方微缩折纸三角形支撑背片（增强真实立体书手工机构感）
  if (opts.backStrut) {
    const strutH = Math.min(height * 0.34, 0.58);
    const strutD = strutH * 0.65;
    const strutGeo = new THREE.BufferGeometry();
    const verts = new Float32Array([
      0, 0, -thickness * 0.5,
      0, strutH, -thickness * 0.5,
      0, 0, -thickness * 0.5 - strutD,
    ]);
    strutGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    strutGeo.computeVertexNormals();
    const strutMat = createPaperMaterial(0xede3cf, { side: THREE.DoubleSide, roughness: 0.96 });
    const strut = new THREE.Mesh(strutGeo, strutMat);
    strut.castShadow = true;
    strut.receiveShadow = true;
    group.add(strut);
  }

  group.userData = { width, height };
  return group;
}

/** 注册可折叠 Pop-up 节点，随 openT (0..1) 沿底边枢轴平贴折叠或弹性立起 */
export function registerPopUp(spread, obj, config = {}) {
  const entry = {
    obj,
    type: config.type ?? 'stand', // 'stand' | 'float'
    baseY: obj.position.y,
    baseX: obj.position.x,
    baseZ: obj.position.z,
    baseRotX: obj.rotation.x,
    baseRotY: obj.rotation.y,
    baseRotZ: obj.rotation.z,
    delay: config.delay ?? 0,
    overshoot: config.overshoot ?? 0.09,
    swayAmp: config.swayAmp ?? 0,
    swaySpeed: config.swaySpeed ?? 1.2,
    swayPhase: config.swayPhase ?? 0,
    floatHeight: config.floatHeight ?? 1.4,
  };
  spread.popups.push(entry);
  return entry;
}

/** 带纸片回弹阻尼的缓动曲线 */
function easePaperSpring(t, overshoot = 0.09) {
  const c = Math.max(0, Math.min(1, t));
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  const inv = 1 - c;
  return 1 - inv * inv * inv + Math.sin(c * Math.PI * 1.15) * overshoot * inv;
}

export function updateSpreadPopUps(spread, openT, elapsed) {
  for (const p of spread.popups) {
    const localT = Math.max(0, Math.min(1, (openT - p.delay) / Math.max(0.18, 1 - p.delay)));
    const e = easePaperSpring(localT, p.overshoot);
    const sway = p.swayAmp > 0 ? Math.sin(elapsed * p.swaySpeed + p.swayPhase) * p.swayAmp * localT : 0;

    if (p.type === 'stand') {
      // 从向后平贴在书页 (-PI/2) 绕底边 y=0 弹起至直立
      p.obj.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.495, p.baseRotX, e);
      p.obj.rotation.z = p.baseRotZ + sway;
      p.obj.position.y = p.baseY + (1 - localT) * 0.012;
    } else if (p.type === 'float') {
      // 高空悬空层（如圣诞老人雪橇）：随展开从书页平贴弹起升空，并在高空柔和漂浮
      p.obj.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.49, p.baseRotX, e);
      const hoverY = Math.sin(elapsed * 1.45 + p.swayPhase) * 0.07 * localT;
      const hoverX = Math.sin(elapsed * 0.65 + p.swayPhase) * 0.22 * localT;
      p.obj.position.y = THREE.MathUtils.lerp(0.04, p.baseY, e) + hoverY;
      p.obj.position.x = p.baseX + hoverX;
      p.obj.rotation.z = p.baseRotZ + Math.cos(elapsed * 1.15) * 0.025 * localT;
    }
  }
}

/** 柔和 WebAudio 翻纸沙沙声引擎（频谱 < 1.5 kHz，温润不刺耳） */
export class PaperSoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playPageTurn(heavy = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = heavy ? 0.34 : 0.26;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      const t = i / bufLen;
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t * 0.35, 1.3);
      data[i] = (last * 2.4 + white * 0.22) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 500 : 760, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 310 : 440, now + dur);
    filter.Q.value = 1.1;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1420;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.16, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }
}
