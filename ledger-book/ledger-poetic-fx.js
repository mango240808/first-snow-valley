/**
 * 《边角账》三大诗意动态视觉特效模块（v20261222r28）
 * 1. Spread 2 窗帘：拉开蕾丝窗帘涌出漫天 3D 翻飞花瓣雨（InstancedMesh，零 GC，落于书页拱面并避开文字区）
 * 2. Spread 3 桥头那盏灯：左上寒枝轻颤 + 寒风微雪 + 六角雪花坠河荡开 2-3 圈银白细线同心圆涟漪
 * 3. Spread 5 最后一行：斜向流星汇成暖银星带 + 暖金银新月穿带拨星沉入深靛河水 + 微星泡余韵
 * 严格使用复古纸艺暖冬色板，严禁荧光色、严禁 backdrop-filter、切页自动休眠。
 */
import * as THREE from '../vendor/three.module.min.js';

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

// ── 共享程序化贴图工具（轻量一次性生成，无外部网络依赖）──────────────────────────
function makeSoftDotTexture(size = 64, inner = 'rgba(248,243,232,1)', mid = 'rgba(235,226,208,0.45)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = size * 0.5;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.42, mid);
  grad.addColorStop(1, 'rgba(235,226,208,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSixPointSnowflakeTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  g.translate(cx, cy);
  g.strokeStyle = 'rgba(246, 241, 230, 0.95)';
  g.fillStyle = 'rgba(246, 241, 230, 0.92)';
  g.lineCap = 'round';

  // 柔和纸白微晕
  const glow = g.createRadialGradient(0, 0, 2, 0, 0, size * 0.44);
  glow.addColorStop(0, 'rgba(246, 241, 230, 0.32)');
  glow.addColorStop(1, 'rgba(246, 241, 230, 0)');
  g.fillStyle = glow;
  g.beginPath();
  g.arc(0, 0, size * 0.44, 0, Math.PI * 2);
  g.fill();

  const armLen = size * 0.38;
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((i * Math.PI) / 3);
    g.lineWidth = 3.0;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -armLen);
    g.stroke();

    g.lineWidth = 2.0;
    for (const frac of [0.46, 0.72]) {
      const y = -armLen * frac;
      const bLen = armLen * (frac === 0.46 ? 0.24 : 0.16);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(-bLen * 0.78, y - bLen * 0.65);
      g.moveTo(0, y);
      g.lineTo(bLen * 0.78, y - bLen * 0.65);
      g.stroke();
    }
    g.restore();
  }
  g.beginPath();
  g.arc(0, 0, 3.6, 0, Math.PI * 2);
  g.fillStyle = 'rgba(250, 246, 238, 0.98)';
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeThinRingTexture(size = 192) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2;
  const r = size * 0.42;
  // 极细深蓝灰底衬（确保在浅冰面与浅纸页上同心圆依然清晰可辨）
  g.strokeStyle = 'rgba(42, 60, 82, 0.52)';
  g.lineWidth = 7.5;
  g.beginPath();
  g.arc(cx, cx, r, 0, Math.PI * 2);
  g.stroke();
  // 外柔晕
  g.strokeStyle = 'rgba(208, 226, 242, 0.45)';
  g.lineWidth = 5.0;
  g.beginPath();
  g.arc(cx, cx, r, 0, Math.PI * 2);
  g.stroke();
  // 银白细线主环
  g.strokeStyle = 'rgba(246, 250, 255, 0.98)';
  g.lineWidth = 3.0;
  g.beginPath();
  g.arc(cx, cx, r, 0, Math.PI * 2);
  g.stroke();
  // 内层柔细回波环
  g.strokeStyle = 'rgba(224, 238, 250, 0.56)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(cx, cx, r * 0.72, 0, Math.PI * 2);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWinterBranchTexture() {
  const w = 512;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.lineCap = 'round';
  g.lineJoin = 'round';

  function drawTwig(x0, y0, x1, y1, cx, cy, width, color) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(cx, cy, x1, y1);
    g.stroke();
  }

  const inkDark = 'rgba(16, 24, 40, 0.92)';
  const inkMid = 'rgba(28, 40, 62, 0.80)';
  const snowRim = 'rgba(232, 238, 244, 0.42)';

  // 主寒枝（从左上角斜向右下探出）
  drawTwig(0, 18, 368, 178, 172, 74, 10.5, inkDark);
  drawTwig(0, 14, 360, 173, 170, 69, 3.2, snowRim);
  // 副分枝
  drawTwig(92, 52, 286, 44, 194, 32, 5.2, inkDark);
  drawTwig(156, 78, 438, 118, 294, 82, 4.4, inkMid);
  drawTwig(216, 104, 392, 244, 312, 162, 4.2, inkMid);
  drawTwig(58, 38, 188, 198, 116, 126, 4.8, inkDark);
  drawTwig(132, 134, 246, 272, 188, 206, 2.8, inkMid);
  drawTwig(274, 138, 478, 214, 380, 168, 2.6, inkMid);
  drawTwig(310, 92, 452, 58, 384, 66, 2.2, inkMid);
  drawTwig(116, 120, 64, 254, 88, 186, 2.5, inkMid);

  // 枝梢细雪点（与参考图呼应的挂雪枝意象）
  const buds = [
    [120, 56], [164, 72], [204, 48], [244, 96], [286, 116], [334, 152],
    [366, 176], [412, 112], [380, 224], [156, 162], [216, 238], [448, 204],
  ];
  g.fillStyle = 'rgba(242, 237, 228, 0.74)';
  for (const [bx, by] of buds) {
    g.beginPath();
    g.arc(bx, by, 3.2, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFivePointStarTexture(size = 96) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  g.translate(cx, cy);

  const halo = g.createRadialGradient(0, 0, 1, 0, 0, size * 0.45);
  halo.addColorStop(0, 'rgba(248, 239, 216, 0.65)');
  halo.addColorStop(0.5, 'rgba(232, 221, 194, 0.18)');
  halo.addColorStop(1, 'rgba(232, 221, 194, 0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(0, 0, size * 0.45, 0, Math.PI * 2);
  g.fill();

  const outerR = size * 0.36;
  const innerR = size * 0.15;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = 'rgba(250, 244, 228, 0.96)';
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrescentMoonTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // 柔和暖金银外晕（克制不过曝）
  const halo = g.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.48);
  halo.addColorStop(0, 'rgba(244, 228, 190, 0.34)');
  halo.addColorStop(0.55, 'rgba(218, 206, 178, 0.12)');
  halo.addColorStop(1, 'rgba(218, 206, 178, 0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, size, size);

  // 离屏绘制精致弯月
  const mc = document.createElement('canvas');
  mc.width = mc.height = size;
  const mg = mc.getContext('2d');
  const moonGrad = mg.createLinearGradient(cx - 60, cy - 60, cx + 60, cy + 60);
  moonGrad.addColorStop(0, '#F7EED7');
  moonGrad.addColorStop(0.52, '#E9D6A9');
  moonGrad.addColorStop(1, '#D8C496');

  mg.fillStyle = moonGrad;
  mg.beginPath();
  mg.arc(cx, cy, size * 0.30, 0, Math.PI * 2);
  mg.fill();

  mg.globalCompositeOperation = 'destination-out';
  mg.beginPath();
  mg.arc(cx - size * 0.11, cy - size * 0.09, size * 0.255, 0, Math.PI * 2);
  mg.fill();

  g.drawImage(mc, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── 1. 第二开页 · 蕾丝窗帘旋转花瓣雨（InstancedMesh 220 片 + 微亮花尘）───────────
export function createCurtainPetalsFX({ samplePageArchY }) {
  const group = new THREE.Group();
  group.name = 'fx_spread2_curtain_petals';

  const PETAL_COUNT = 240;
  // 曲面花瓣几何（微拱水滴形，2×3 分段极轻量）
  const geo = new THREE.PlaneGeometry(0.115, 0.155, 2, 3);
  const posAttr = geo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const ny = (y + 0.0775) / 0.155; // 0(尖底) -> 1(圆顶)
    const pinch = ny < 0.35 ? 0.52 + (ny / 0.35) * 0.48 : (ny > 0.78 ? 1 - ((ny - 0.78) / 0.22) * 0.34 : 1.0);
    posAttr.setX(i, x * pinch);
    // 柔微翘曲杯状弧度
    const cup = (x * x) * 14.0 + (ny - 0.5) * (ny - 0.5) * 0.06;
    posAttr.setZ(i, cup);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, PETAL_COUNT);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;

  // 复古婚纱暖冬色板（绝无荧光色）
  const palette = ['#F6EFE2', '#F6EFE2', '#D9A5A0', '#D9A5A0', '#E2C799', '#EFE0C8'];
  for (let i = 0; i < PETAL_COUNT; i++) {
    _tmpColor.set(palette[i % palette.length]);
    // 极轻度明暗自然差异
    _tmpColor.offsetHSL(0, (Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.04);
    mesh.setColorAt(i, _tmpColor);
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);

  // 极少量微亮暖花尘（36 粒）
  const DUST_COUNT = 36;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustVel = new Float32Array(DUST_COUNT * 3);
  const dustLife = new Float32Array(DUST_COUNT);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: makeSoftDotTexture(48, 'rgba(248,236,208,0.95)', 'rgba(226,199,153,0.4)'),
    size: 0.095,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 5;
  group.add(dustPoints);

  // 零 GC 状态数组
  const state = new Uint8Array(PETAL_COUNT); // 0=idle, 1=airborne, 2=settled
  const px = new Float32Array(PETAL_COUNT);
  const py = new Float32Array(PETAL_COUNT);
  const pz = new Float32Array(PETAL_COUNT);
  const vx = new Float32Array(PETAL_COUNT);
  const vy = new Float32Array(PETAL_COUNT);
  const vz = new Float32Array(PETAL_COUNT);
  const rx = new Float32Array(PETAL_COUNT);
  const ry = new Float32Array(PETAL_COUNT);
  const rz = new Float32Array(PETAL_COUNT);
  const vr1 = new Float32Array(PETAL_COUNT);
  const vr2 = new Float32Array(PETAL_COUNT);
  const pScale = new Float32Array(PETAL_COUNT);
  const pPhase = new Float32Array(PETAL_COUNT);
  const pAge = new Float32Array(PETAL_COUNT);
  const pMaxAge = new Float32Array(PETAL_COUNT);
  let cursor = 0;
  let burstQueue = 0;
  let emitAccum = 0;
  let totalBurstCount = 0;

  function spawnOne(i, strength = 1.0) {
    state[i] = 1;
    // 从窗帘缝隙（x≈0.55..1.72, y≈0.62..1.92, z≈-1.10）倾泻而出
    px[i] = 1.12 + (Math.random() - 0.5) * 1.05;
    py[i] = 0.65 + Math.random() * 1.32;
    pz[i] = -1.12 + (Math.random() - 0.5) * 0.22;

    const spreadAngle = (Math.random() - 0.5) * 1.45;
    const speed = (0.75 + Math.random() * 1.25) * strength;
    vx[i] = Math.sin(spreadAngle) * speed * 1.25 - 0.18;
    vy[i] = 0.24 + Math.random() * 0.72 * strength;
    vz[i] = Math.cos(spreadAngle) * speed * 1.15 + 0.35;

    rx[i] = Math.random() * Math.PI * 2;
    ry[i] = Math.random() * Math.PI * 2;
    rz[i] = Math.random() * Math.PI * 2;
    vr1[i] = (Math.random() - 0.5) * 5.2;
    vr2[i] = (Math.random() - 0.5) * 4.4;
    pScale[i] = 0.72 + Math.random() * 0.62;
    pPhase[i] = Math.random() * Math.PI * 2;
    pAge[i] = 0;
    pMaxAge[i] = 7.5 + Math.random() * 5.5;
  }

  function spawnDust() {
    for (let i = 0; i < DUST_COUNT; i++) {
      dustPos[i * 3] = 1.12 + (Math.random() - 0.5) * 1.1;
      dustPos[i * 3 + 1] = 0.6 + Math.random() * 1.35;
      dustPos[i * 3 + 2] = -1.05 + (Math.random() - 0.5) * 0.3;
      dustVel[i * 3] = (Math.random() - 0.5) * 0.65;
      dustVel[i * 3 + 1] = 0.08 + Math.random() * 0.32;
      dustVel[i * 3 + 2] = 0.45 + Math.random() * 0.75;
      dustLife[i] = 1.6 + Math.random() * 2.2;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  function burst(count = 140, strength = 1.0) {
    totalBurstCount++;
    const immediate = Math.min(count, 42);
    for (let k = 0; k < immediate; k++) {
      spawnOne(cursor, strength);
      cursor = (cursor + 1) % PETAL_COUNT;
    }
    burstQueue = Math.min(PETAL_COUNT, burstQueue + Math.max(0, count - immediate));
    spawnDust();
  }

  function reset() {
    burstQueue = 0;
    emitAccum = 0;
    for (let i = 0; i < PETAL_COUNT; i++) {
      state[i] = 0;
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < DUST_COUNT; i++) {
      dustLife[i] = 0;
      dustPos[i * 3 + 1] = -99;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  function update(dt, t) {
    const safeDt = Math.min(dt, 0.05);
    if (burstQueue > 0) {
      emitAccum += safeDt * 135;
      const toEmit = Math.min(burstQueue, Math.floor(emitAccum));
      if (toEmit > 0) {
        emitAccum -= toEmit;
        burstQueue -= toEmit;
        for (let k = 0; k < toEmit; k++) {
          spawnOne(cursor, 0.92 + Math.random() * 0.25);
          cursor = (cursor + 1) % PETAL_COUNT;
        }
      }
    }

    let dirty = false;
    let activeCount = 0;
    const drag = Math.exp(-1.15 * safeDt);

    for (let i = 0; i < PETAL_COUNT; i++) {
      const st = state[i];
      if (st === 0) continue;
      dirty = true;
      pAge[i] += safeDt;

      if (st === 1) {
        activeCount++;
        const ph = pPhase[i];
        // 微风涡旋与空气阻力
        const swirlX = Math.sin(t * 2.1 + ph + py[i] * 1.4) * 0.42;
        const swirlZ = Math.cos(t * 1.6 + ph * 1.3) * 0.28;
        vx[i] = vx[i] * drag + swirlX * safeDt;
        vz[i] = vz[i] * drag + swirlZ * safeDt;
        vy[i] = Math.max(-0.62, (vy[i] - 0.85 * safeDt) * Math.exp(-0.55 * safeDt));

        px[i] += vx[i] * safeDt;
        py[i] += vy[i] * safeDt;
        pz[i] += vz[i] * safeDt;

        rx[i] += vr1[i] * safeDt;
        ry[i] += vr2[i] * safeDt;
        rz[i] += (vr1[i] * 0.55) * safeDt;

        // 严格避开底部手写正文区（z > 1.38 时温和折返/提早消隐）
        const floorY = samplePageArchY(px[i]) + 0.022 + (i % 5) * 0.0025;
        if (py[i] <= floorY) {
          if (px[i] >= -4.2 && px[i] <= 4.1 && pz[i] >= -1.15 && pz[i] <= 1.38) {
            state[i] = 2;
            py[i] = floorY;
            rx[i] = -Math.PI / 2 + (Math.random() - 0.5) * 0.14;
            ry[i] = (Math.random() - 0.5) * 0.14;
            pAge[i] = 0;
          } else {
            state[i] = 0;
            _dummy.scale.setScalar(0);
            _dummy.updateMatrix();
            mesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
        }
        _dummy.position.set(px[i], py[i], pz[i]);
        _dummy.rotation.set(rx[i], ry[i], rz[i]);
        _dummy.scale.setScalar(pScale[i]);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      } else if (st === 2) {
        activeCount++;
        const fadeStart = pMaxAge[i] - 1.6;
        let s = pScale[i];
        if (pAge[i] > fadeStart) {
          const u = Math.max(0, 1 - (pAge[i] - fadeStart) / 1.6);
          s *= u;
          if (u <= 0.01) {
            state[i] = 0;
            s = 0;
          }
        }
        _dummy.position.set(px[i], py[i], pz[i]);
        _dummy.rotation.set(rx[i], ry[i], rz[i]);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;

    let dustDirty = false;
    for (let i = 0; i < DUST_COUNT; i++) {
      if (dustLife[i] <= 0) continue;
      dustDirty = true;
      dustLife[i] -= safeDt;
      if (dustLife[i] <= 0) {
        dustPos[i * 3 + 1] = -99;
      } else {
        dustPos[i * 3] += dustVel[i * 3] * safeDt;
        dustPos[i * 3 + 1] += (dustVel[i * 3 + 1] - 0.08) * safeDt;
        dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * safeDt;
      }
    }
    if (dustDirty) dustGeo.attributes.position.needsUpdate = true;
    return activeCount;
  }

  return {
    group,
    burst,
    reset,
    update,
    getStats: () => {
      let airborne = 0;
      let settled = 0;
      for (let i = 0; i < PETAL_COUNT; i++) {
        if (state[i] === 1) airborne++;
        else if (state[i] === 2) settled++;
      }
      return { total: PETAL_COUNT, airborne, settled, totalBurstCount };
    },
  };
}

// ── 2. 第三开页 · 寒枝飞雪坠河荡开同心圆涟漪 ────────────────────────────────────
export function createBranchSnowRipplesFX({ samplePageArchY }) {
  const group = new THREE.Group();
  group.name = 'fx_spread3_snow_ripples';

  // (A) 左上角暗影剪影寒枝（微颤）
  const branchTex = makeWinterBranchTexture();
  const branchMat = new THREE.MeshBasicMaterial({
    map: branchTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const branchPivot = new THREE.Group();
  branchPivot.position.set(-4.65, 3.25, -1.52);
  const branchPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 2.44), branchMat);
  branchPlane.position.set(1.48, -1.06, 0);
  branchPlane.renderOrder = 3;
  branchPivot.add(branchPlane);
  group.add(branchPivot);

  // (B) 密集微细雪点随寒风斜飘（220 粒 Points，1 Draw Call）
  const DUST_N = 220;
  const dPos = new Float32Array(DUST_N * 3);
  const dVel = new Float32Array(DUST_N * 3);
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const dMat = new THREE.PointsMaterial({
    map: makeSoftDotTexture(48, 'rgba(244,240,232,0.96)', 'rgba(214,224,234,0.38)'),
    size: 0.088,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(dGeo, dMat);
  snowPoints.frustumCulled = false;
  snowPoints.renderOrder = 4;
  group.add(snowPoints);

  function initDustParticle(i, fromTop = false) {
    dPos[i * 3] = -4.6 + Math.random() * 8.6;
    dPos[i * 3 + 1] = fromTop ? (2.6 + Math.random() * 1.4) : (0.35 + Math.random() * 3.4);
    dPos[i * 3 + 2] = -1.65 + Math.random() * 2.85;
    dVel[i * 3] = 0.65 + Math.random() * 0.75;
    dVel[i * 3 + 1] = -(0.45 + Math.random() * 0.55);
    dVel[i * 3 + 2] = 0.12 + Math.random() * 0.24;
  }
  for (let i = 0; i < DUST_N; i++) initDustParticle(i, false);

  // (C) 6 朵精致六角雪花缓缓飘坠至冰河面（InstancedMesh 1 Draw Call）
  const FLAKE_N = 6;
  const flakeGeo = new THREE.PlaneGeometry(0.32, 0.32);
  const flakeMat = new THREE.MeshBasicMaterial({
    map: makeSixPointSnowflakeTexture(128),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flakeMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, FLAKE_N);
  flakeMesh.frustumCulled = false;
  flakeMesh.renderOrder = 5;
  group.add(flakeMesh);

  const flakes = Array.from({ length: FLAKE_N }, () => ({
    active: false,
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0,
    rot: 0, vrot: 0,
    scale: 1,
    delay: 0,
  }));

  // (D) 冰河同心圆涟漪（最多 18 圈独立 Mesh 池，精确控制单圈 opacity 淡出，但总 Draw Call 极低；或用 ShaderMaterial InstancedMesh 实现 1 Draw Call！）
  // 用轻量 InstancedBufferAttribute (aAlpha) + ShaderMaterial -> 全部 18 圈仅 1 Draw Call！
  const RIPPLE_N = 18;
  const ringTex = makeThinRingTexture(192);
  const rippleGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const rippleAlphas = new Float32Array(RIPPLE_N);
  rippleGeo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(rippleAlphas, 1));
  const rippleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: ringTex },
      uTint: { value: new THREE.Color('#EEF5FC') },
    },
    vertexShader: `
      attribute float aAlpha;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * vAlpha;
        if (a < 0.008) discard;
        gl_FragColor = vec4(tex.rgb * uTint, a);
      }
    `,
  });
  const rippleMesh = new THREE.InstancedMesh(rippleGeo, rippleMat, RIPPLE_N);
  rippleMesh.frustumCulled = false;
  rippleMesh.renderOrder = 7;
  group.add(rippleMesh);

  const ripples = Array.from({ length: RIPPLE_N }, () => ({
    active: false,
    x: 0, z: 0,
    age: 0,
    delay: 0,
    dur: 2.2,
    maxScale: 1.05,
  }));
  let rippleCursor = 0;

  let gustEnergy = 1.0;
  let cycleTimer = 0;
  let rippleSpawnCount = 0;

  // (E) Batch 4 · 蓝伞星雨适配「桥头垂丝挂星雪」：直接并入现有 18 槽 RIPPLE_N 涟漪池（绝不另起第二套涟漪池）
  const STREAMER_N = 9;
  const streamerAnchors = [
    [-2.58, 2.38, 0.42, 0.56],
    [-2.14, 2.52, 0.12, 0.64],
    [-1.62, 2.74, -0.18, 0.70],
    [-1.08, 2.66, 0.34, 0.62],
    [-0.52, 2.82, 0.58, 0.68],
    [0.06, 2.78, 0.22, 0.72],
    [0.64, 2.68, 0.64, 0.60],
    [1.18, 2.58, 0.14, 0.66],
    [1.72, 2.46, 0.48, 0.54],
  ];
  const streamerLinePos = new Float32Array(STREAMER_N * 6);
  const streamerLineGeo = new THREE.BufferGeometry();
  streamerLineGeo.setAttribute('position', new THREE.BufferAttribute(streamerLinePos, 3));
  const streamerLineMat = new THREE.LineBasicMaterial({
    color: '#e5d6b6',
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const streamerLines = new THREE.LineSegments(streamerLineGeo, streamerLineMat);
  streamerLines.frustumCulled = false;
  streamerLines.renderOrder = 4;
  group.add(streamerLines);

  const starDropGeo = new THREE.PlaneGeometry(0.19, 0.19);
  const starDropMat = new THREE.MeshBasicMaterial({
    map: makeFivePointStarTexture(96),
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const starDropMesh = new THREE.InstancedMesh(starDropGeo, starDropMat, STREAMER_N);
  starDropMesh.frustumCulled = false;
  starDropMesh.renderOrder = 6;
  group.add(starDropMesh);

  const starDrops = streamerAnchors.map(([ax, topY, az, wireLen], i) => {
    _tmpColor.set(i % 3 === 0 ? '#eedbb0' : '#eef5fc');
    starDropMesh.setColorAt(i, _tmpColor);
    return {
      ax, topY, az, wireLen,
      state: 'hang', // 'hang' | 'fall'
      x: ax, y: topY - wireLen, z: az,
      vy: 0,
      wait: 0.35 + i * 0.48,
      phase: i * 1.17,
      rot: i * 0.65,
      scale: 0.74 + (i % 3) * 0.16,
    };
  });
  if (starDropMesh.instanceColor) starDropMesh.instanceColor.needsUpdate = true;

  // 触水放射微水花（共享 1 个 Points 池 = 1 Draw Call，还原蓝伞星雨落水瞬间细微放射溅花）
  const SPLASH_N = 54;
  const spPos = new Float32Array(SPLASH_N * 3);
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const spMat = new THREE.PointsMaterial({
    map: makeSoftDotTexture(48, 'rgba(246,250,255,0.95)', 'rgba(196,218,238,0.34)'),
    size: 0.072,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  const splashPoints = new THREE.Points(spGeo, spMat);
  splashPoints.frustumCulled = false;
  splashPoints.renderOrder = 8;
  group.add(splashPoints);

  const splashes = Array.from({ length: SPLASH_N }, () => ({
    active: false, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.36,
  }));
  let splashCursor = 0;
  let starDropCount = 0;

  function spawnMicroSplash(x, y, z) {
    for (let k = 0; k < 6; k++) {
      const s = splashes[splashCursor];
      splashCursor = (splashCursor + 1) % SPLASH_N;
      const ang = (k / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 0.28 + Math.random() * 0.26;
      s.active = true;
      s.x = x;
      s.y = y + 0.02;
      s.z = z;
      s.vx = Math.cos(ang) * spd;
      s.vy = 0.46 + Math.random() * 0.28;
      s.vz = Math.sin(ang) * spd * 0.7;
      s.age = 0;
      s.life = 0.30 + Math.random() * 0.14;
    }
  }

  function releaseStarShower(stagger = 0.16) {
    for (let i = 0; i < STREAMER_N; i++) {
      const sd = starDrops[i];
      if (sd.state === 'hang') {
        sd.wait = Math.min(sd.wait, 0.05 + i * stagger);
      }
    }
  }

  function spawnConcentricRipple(x, z, ringCount = 3, maxScale = 1.15) {
    // 限制在冰河区（绝不侵入下方 z > 1.25 的手写与划改文字区）
    const rx = THREE.MathUtils.clamp(x, -2.25, 2.25);
    const rz = THREE.MathUtils.clamp(z, -0.85, 1.12);
    rippleSpawnCount++;
    for (let k = 0; k < ringCount; k++) {
      const r = ripples[rippleCursor];
      rippleCursor = (rippleCursor + 1) % RIPPLE_N;
      r.active = true;
      r.x = rx;
      r.z = rz;
      r.age = 0;
      r.delay = k * 0.28;
      r.dur = 2.0 + k * 0.35;
      r.maxScale = maxScale * (0.85 + k * 0.22);
    }
  }

  function scheduleSnowflakes(count = 5, baseDelay = 0.6) {
    // 落点分散在冰河视野中段，清晰避开底部文案
    const targets = [
      [-1.05, 0.45], [0.18, 0.72], [1.28, 0.32],
      [-0.38, -0.18], [0.85, 0.88], [-1.52, 0.82],
    ];
    for (let i = 0; i < Math.min(count, FLAKE_N); i++) {
      const f = flakes[i];
      const [tx, tz] = targets[i % targets.length];
      f.active = true;
      f.x = tx - 0.85 + (Math.random() - 0.5) * 0.35;
      f.y = 2.55 + Math.random() * 0.75;
      f.z = tz;
      f.vx = 0.28 + Math.random() * 0.14;
      f.vy = -(0.52 + Math.random() * 0.18);
      f.rot = Math.random() * Math.PI * 2;
      f.vrot = (Math.random() - 0.5) * 1.4;
      f.scale = 0.78 + Math.random() * 0.42;
      f.delay = baseDelay + i * 0.52;
    }
  }

  function startRound() {
    gustEnergy = 1.0;
    cycleTimer = 0;
    scheduleSnowflakes(5, 0.7);
    releaseStarShower(0.24);
    spawnConcentricRipple(-0.92, 0.36, 3, 1.42);
  }

  function triggerLanternGust() {
    gustEnergy = Math.min(1.25, gustEnergy + 0.85);
    releaseStarShower(0.11);
    spawnConcentricRipple(1.12 + (Math.random() - 0.5) * 0.45, 0.48 + (Math.random() - 0.5) * 0.25, 3, 1.52);
    spawnConcentricRipple(-0.88 + (Math.random() - 0.5) * 0.45, 0.38 + (Math.random() - 0.5) * 0.25, 3, 1.38);
    // 补一两朵随风飘坠的六角雪花
    const idleFlake = flakes.find((f) => !f.active);
    if (idleFlake) {
      idleFlake.active = true;
      idleFlake.x = -0.4 + Math.random() * 1.6;
      idleFlake.y = 2.35;
      idleFlake.z = 0.25 + Math.random() * 0.65;
      idleFlake.vx = 0.22;
      idleFlake.vy = -0.62;
      idleFlake.rot = 0;
      idleFlake.vrot = 1.1;
      idleFlake.scale = 0.96;
      idleFlake.delay = 0.08;
    }
  }

  function reset() {
    for (const f of flakes) f.active = false;
    for (const r of ripples) r.active = false;
    for (let i = 0; i < STREAMER_N; i++) {
      const sd = starDrops[i];
      sd.state = 'hang';
      sd.x = sd.ax;
      sd.y = sd.topY - sd.wireLen;
      sd.z = sd.az;
      sd.vy = 0;
      sd.wait = 0.25 + i * 0.38;
    }
    for (let i = 0; i < SPLASH_N; i++) {
      splashes[i].active = false;
      spPos[i * 3 + 1] = -99;
    }
    spGeo.attributes.position.needsUpdate = true;
    rippleAlphas.fill(0);
    rippleGeo.attributes.aAlpha.needsUpdate = true;
    for (let i = 0; i < FLAKE_N; i++) {
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      flakeMesh.setMatrixAt(i, _dummy.matrix);
    }
    flakeMesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt, t) {
    const safeDt = Math.min(dt, 0.05);
    cycleTimer += safeDt;
    gustEnergy = Math.max(0.24, gustEnergy - safeDt * 0.22);

    // 每隔 ~11 秒柔和续演一轮雪花触水涟漪，保持长看有生机
    if (cycleTimer > 11.5) {
      cycleTimer = 0;
      scheduleSnowflakes(3, 0.2);
    }

    // 寒枝微颤
    branchPivot.rotation.z = Math.sin(t * 2.4) * 0.018 * (0.6 + gustEnergy) + Math.sin(t * 6.3) * 0.008 * gustEnergy;

    // 密集微细雪点斜飘
    const windMul = 0.45 + gustEnergy * 1.15;
    for (let i = 0; i < DUST_N; i++) {
      dPos[i * 3] += dVel[i * 3] * windMul * safeDt;
      dPos[i * 3 + 1] += dVel[i * 3 + 1] * (0.65 + gustEnergy * 0.55) * safeDt;
      dPos[i * 3 + 2] += dVel[i * 3 + 2] * safeDt;
      if (dPos[i * 3 + 1] < 0.14 || dPos[i * 3] > 4.6) {
        initDustParticle(i, true);
      }
    }
    dGeo.attributes.position.needsUpdate = true;
    dMat.opacity = 0.42 + gustEnergy * 0.36;

    // 六角雪花缓缓飘坠至冰河面
    for (let i = 0; i < FLAKE_N; i++) {
      const f = flakes[i];
      if (!f.active) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        flakeMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      if (f.delay > 0) {
        f.delay -= safeDt;
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        flakeMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      f.x += (f.vx * (0.4 + gustEnergy * 0.4) + Math.sin(t * 1.9 + i) * 0.14) * safeDt;
      f.y += f.vy * safeDt;
      f.rot += f.vrot * safeDt;

      const waterY = samplePageArchY(f.x) + 0.028;
      if (f.y <= waterY) {
        f.active = false;
        spawnConcentricRipple(f.x, f.z, 3, 1.12);
        _dummy.scale.setScalar(0);
      } else {
        _dummy.position.set(f.x, f.y, f.z);
        _dummy.rotation.set(-0.22, 0, f.rot);
        _dummy.scale.setScalar(f.scale);
      }
      _dummy.updateMatrix();
      flakeMesh.setMatrixAt(i, _dummy.matrix);
    }
    flakeMesh.instanceMatrix.needsUpdate = true;

    // (E) 桥头垂丝挂星雪逐颗滴落冰河 → 触水直接并入现有 18 槽 spawnConcentricRipple 涟漪池 + 放射微水花
    for (let i = 0; i < STREAMER_N; i++) {
      const sd = starDrops[i];
      const sway = Math.sin(t * 1.85 + sd.phase) * 0.055 * (0.7 + gustEnergy * 0.5);
      const wireBotX = sd.ax + sway;
      const wireBotY = sd.topY - sd.wireLen;
      const li = i * 6;
      streamerLinePos[li] = sd.ax;
      streamerLinePos[li + 1] = sd.topY;
      streamerLinePos[li + 2] = sd.az;
      streamerLinePos[li + 3] = wireBotX;
      streamerLinePos[li + 4] = wireBotY;
      streamerLinePos[li + 5] = sd.az;

      if (sd.state === 'hang') {
        sd.x = wireBotX;
        sd.y = wireBotY;
        sd.z = sd.az;
        sd.wait -= safeDt;
        if (sd.wait <= 0) {
          sd.state = 'fall';
          sd.vy = -0.35;
        }
      } else {
        sd.vy -= 2.15 * safeDt;
        sd.y += sd.vy * safeDt;
        sd.x += Math.sin(t * 3.1 + sd.phase) * 0.08 * safeDt;
        sd.rot += 1.6 * safeDt;
        const waterY = samplePageArchY(sd.x) + 0.032;
        if (sd.y <= waterY) {
          starDropCount++;
          // 直接复用现有 18 槽 RIPPLE_N 涟漪池，零新增第二套涟漪系统
          spawnConcentricRipple(sd.x, sd.z, 3, 1.24);
          spawnMicroSplash(sd.x, waterY, sd.z);
          sd.state = 'hang';
          sd.x = wireBotX;
          sd.y = wireBotY;
          sd.vy = 0;
          sd.wait = 1.6 + (i % 4) * 0.65 + Math.random() * 1.1;
        }
      }
      _dummy.position.set(sd.x, sd.y, sd.z);
      _dummy.rotation.set(-0.24, 0, sd.rot + Math.sin(t * 2.1 + sd.phase) * 0.12);
      const pulse = sd.state === 'hang' ? (0.86 + 0.14 * Math.sin(t * 3.2 + sd.phase)) : 1.08;
      _dummy.scale.setScalar(sd.scale * pulse);
      _dummy.updateMatrix();
      starDropMesh.setMatrixAt(i, _dummy.matrix);
    }
    streamerLineGeo.attributes.position.needsUpdate = true;
    starDropMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < SPLASH_N; i++) {
      const s = splashes[i];
      if (!s.active) {
        spPos[i * 3 + 1] = -99;
        continue;
      }
      s.age += safeDt;
      if (s.age >= s.life) {
        s.active = false;
        spPos[i * 3 + 1] = -99;
        continue;
      }
      s.vy -= 2.4 * safeDt;
      s.x += s.vx * safeDt;
      s.y += s.vy * safeDt;
      s.z += s.vz * safeDt;
      spPos[i * 3] = s.x;
      spPos[i * 3 + 1] = s.y;
      spPos[i * 3 + 2] = s.z;
    }
    spGeo.attributes.position.needsUpdate = true;

    // 冰河同心圆涟漪平滑扩散淡出
    let activeRipples = 0;
    for (let i = 0; i < RIPPLE_N; i++) {
      const r = ripples[i];
      if (!r.active) {
        rippleAlphas[i] = 0;
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        rippleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      if (r.delay > 0) {
        r.delay -= safeDt;
        rippleAlphas[i] = 0;
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        rippleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      activeRipples++;
      r.age += safeDt;
      const u = r.age / r.dur;
      if (u >= 1) {
        r.active = false;
        rippleAlphas[i] = 0;
        _dummy.scale.setScalar(0);
      } else {
        const ease = 1 - Math.pow(1 - u, 2.2);
        const s = 0.16 + ease * r.maxScale;
        const alpha = Math.sin(Math.min(1, u * 4.0) * (Math.PI / 2)) * Math.pow(1 - u, 1.35) * 0.94;
        rippleAlphas[i] = alpha;
        _dummy.position.set(r.x, samplePageArchY(r.x) + 0.055, r.z);
        _dummy.rotation.set(-Math.PI / 2, 0, 0);
        _dummy.scale.setScalar(s);
      }
      _dummy.updateMatrix();
      rippleMesh.setMatrixAt(i, _dummy.matrix);
    }
    rippleMesh.instanceMatrix.needsUpdate = true;
    rippleGeo.attributes.aAlpha.needsUpdate = true;
    return activeRipples;
  }

  return {
    group,
    startRound,
    triggerLanternGust,
    reset,
    update,
    getStats: () => ({
      activeFlakes: flakes.filter((f) => f.active).length,
      activeRipples: ripples.filter((r) => r.active).length,
      ripplePoolSize: RIPPLE_N,
      mergedIntoExistingRipplePool: true,
      streamerCount: STREAMER_N,
      starDropCount,
      rippleSpawnCount,
    }),
  };
}

// ── 3. 第五开页 · 流星汇星带、新月沉星河 ────────────────────────────────────────
export function createStarsMoonRiverFX({ samplePageArchY }) {
  const group = new THREE.Group();
  group.name = 'fx_spread5_stars_moon_river';

  // 放在右页夜空开阔走廊（z = -0.62，位于后景雪丘之前、前景人形框之后，彻底无遮挡且不挡左页与底部文字）
  const PLANE_Z = -0.62;
  const RIBBON_Y = 2.02;
  const MOON_X = 3.32;

  // (A) 斜向流星雨（LineSegments 28 条细长流星，1 Draw Call）
  const METEOR_N = 28;
  const meteorPos = new Float32Array(METEOR_N * 6);
  const meteorGeo = new THREE.BufferGeometry();
  meteorGeo.setAttribute('position', new THREE.BufferAttribute(meteorPos, 3));
  const meteorMat = new THREE.LineBasicMaterial({
    color: '#EFE6D4',
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });
  const meteorLines = new THREE.LineSegments(meteorGeo, meteorMat);
  meteorLines.frustumCulled = false;
  meteorLines.renderOrder = 3;
  group.add(meteorLines);

  const meteors = Array.from({ length: METEOR_N }, (_, i) => ({
    startDelay: (i / METEOR_N) * 2.1 + Math.random() * 0.25,
    x0: -0.95 + (i / METEOR_N) * 5.2 + (Math.random() - 0.5) * 0.4,
    y0: 3.45 + Math.random() * 0.65,
    dx: 0.72 + Math.random() * 0.32,
    dy: -(1.95 + Math.random() * 0.35),
    dur: 0.72 + Math.random() * 0.36,
    tail: 0.24 + Math.random() * 0.14,
  }));

  // (B) 暖银星光缎带（84 颗五角微星，1 Draw Call）
  const STAR_N = 84;
  const starTex = makeFivePointStarTexture(96);
  const starGeo = new THREE.PlaneGeometry(0.18, 0.18);
  const starMat = new THREE.MeshBasicMaterial({
    map: starTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const starMesh = new THREE.InstancedMesh(starGeo, starMat, STAR_N);
  starMesh.frustumCulled = false;
  starMesh.renderOrder = 4;
  group.add(starMesh);

  const stars = Array.from({ length: STAR_N }, (_, i) => {
    const u = i / (STAR_N - 1);
    const bx = 0.45 + u * 4.45;
    const by = RIBBON_Y + Math.sin(u * Math.PI * 3.0) * 0.09 + (Math.random() - 0.5) * 0.16;
    const col = i % 3 === 0 ? '#E6D5B4' : '#F2EBDC';
    _tmpColor.set(col);
    starMesh.setColorAt(i, _tmpColor);
    return {
      bx,
      by,
      bz: PLANE_Z + (Math.random() - 0.5) * 0.08,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
      baseScale: 0.62 + Math.random() * 0.88,
      phase: Math.random() * Math.PI * 2,
      appearAt: 0.45 + u * 2.0 + Math.random() * 0.22,
    };
  });
  if (starMesh.instanceColor) starMesh.instanceColor.needsUpdate = true;

  // (C) 暖金银新月（1 Draw Call，depthTest:false 确保在极光/山脊前清晰浮现）
  const moonMat = new THREE.MeshBasicMaterial({
    map: makeCrescentMoonTexture(256),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.42), moonMat);
  moonMesh.position.set(MOON_X, 2.85, PLANE_Z + 0.12);
  moonMesh.renderOrder = 12;
  group.add(moonMesh);

  // (D) 沉河微星泡光点（28 粒 Points，1 Draw Call）
  const BUBBLE_N = 28;
  const bPos = new Float32Array(BUBBLE_N * 3);
  const bPhase = new Float32Array(BUBBLE_N);
  const bSpeed = new Float32Array(BUBBLE_N);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  const bMat = new THREE.PointsMaterial({
    map: makeSoftDotTexture(48, 'rgba(246,238,214,0.95)', 'rgba(182,208,232,0.42)'),
    size: 0.085,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bubblePoints = new THREE.Points(bGeo, bMat);
  bubblePoints.frustumCulled = false;
  bubblePoints.renderOrder = 5;
  group.add(bubblePoints);

  for (let i = 0; i < BUBBLE_N; i++) {
    bPhase[i] = Math.random() * Math.PI * 2;
    bSpeed[i] = 0.14 + Math.random() * 0.22;
    bPos[i * 3] = MOON_X + (Math.random() - 0.5) * 1.6;
    bPos[i * 3 + 1] = 0.28 + Math.random() * 0.95;
    bPos[i * 3 + 2] = PLANE_Z + 0.08;
  }

  let running = false;
  let seqTime = 0;
  let masterOpacity = 0;
  let fadingOut = false;
  let playCount = 0;

  function trigger() {
    running = true;
    fadingOut = false;
    seqTime = 0;
    masterOpacity = 1;
    playCount++;
    for (let i = 0; i < STAR_N; i++) {
      stars[i].ox = 0;
      stars[i].oy = 0;
      stars[i].vx = 0;
      stars[i].vy = 0;
    }
    group.visible = true;
  }

  function fadeOutForClose() {
    fadingOut = true;
  }

  function reset() {
    running = false;
    fadingOut = false;
    seqTime = 0;
    masterOpacity = 0;
    group.visible = false;
    moonMat.opacity = 0;
    bMat.opacity = 0;
    meteorMat.opacity = 0;
    starMat.opacity = 0;
  }
  reset();

  function update(dt, t) {
    if (!running && masterOpacity <= 0) return;
    const safeDt = Math.min(dt, 0.05);
    seqTime += safeDt;

    if (fadingOut) {
      masterOpacity = Math.max(0, masterOpacity - safeDt * 1.85);
      if (masterOpacity <= 0.005) {
        reset();
        return;
      }
    }

    // 1) 斜向流星雨（0s ~ 3.4s 主落，之后偶有微弱余星）
    let mActive = 0;
    for (let i = 0; i < METEOR_N; i++) {
      const m = meteors[i];
      const local = seqTime - m.startDelay;
      const idx = i * 6;
      if (local >= 0 && local <= m.dur) {
        mActive++;
        const u = local / m.dur;
        const headU = Math.min(1, u);
        const tailU = Math.max(0, u - m.tail);
        meteorPos[idx] = m.x0 + m.dx * tailU;
        meteorPos[idx + 1] = m.y0 + m.dy * tailU;
        meteorPos[idx + 2] = PLANE_Z - 0.02;
        meteorPos[idx + 3] = m.x0 + m.dx * headU;
        meteorPos[idx + 4] = m.y0 + m.dy * headU;
        meteorPos[idx + 5] = PLANE_Z - 0.02;
      } else {
        meteorPos[idx] = meteorPos[idx + 3] = 0;
        meteorPos[idx + 1] = meteorPos[idx + 4] = -99;
        meteorPos[idx + 2] = meteorPos[idx + 5] = PLANE_Z;
      }
    }
    meteorGeo.attributes.position.needsUpdate = true;
    meteorMat.opacity = (mActive > 0 ? 0.78 : 0) * masterOpacity;

    // 2) 新月缓降（0.35s 现身 -> 穿过星带施加径向斥力拨开星粒 -> 沉入河底微漾，星带弹簧回弹合拢）
    let moonY = 2.85;
    let moonAlpha = 0;
    let moonActive = false;
    if (seqTime >= 0.35) {
      moonActive = true;
      const mu = Math.min(1, (seqTime - 0.35) / 3.1);
      const ease = 1 - Math.pow(1 - mu, 2.35);
      const riverRestY = samplePageArchY(MOON_X) + 1.18;
      moonY = THREE.MathUtils.lerp(2.85, riverRestY, ease) + Math.sin(t * 1.4) * 0.035 * ease;
      moonAlpha = Math.min(1, (seqTime - 0.35) / 0.55) * 0.98;
    }
    moonMesh.position.set(MOON_X, moonY, PLANE_Z + 0.12);
    moonMesh.rotation.z = -0.18 + Math.sin(t * 0.85) * 0.04;
    moonMat.opacity = moonAlpha * masterOpacity;

    // 3) 暖银星光缎带呼吸起伏 + 新月平滑径向斥力场 + 弹簧阻尼恢复力（月沉河底后星带温柔合拢回弹）
    const REPEL_RADIUS = 1.08;
    const REPEL_FORCE = 16.5;
    const SPRING_K = 6.2;
    const DAMPING = Math.exp(-3.6 * safeDt);
    starMat.opacity = 0.92 * masterOpacity;
    for (let i = 0; i < STAR_N; i++) {
      const s = stars[i];
      const appear = THREE.MathUtils.clamp((seqTime - s.appearAt) / 0.55, 0, 1);
      if (appear <= 0) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        starMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const waveY = Math.sin(t * 1.65 + s.bx * 1.35 + s.phase) * 0.058;
      const curX = s.bx + s.ox;
      const curY = s.by + waveY + s.oy;

      // 径向斥力（仅当新月在斥力半径内时推开星粒让出月影通道）
      if (moonActive) {
        const rx = curX - MOON_X;
        const ry = curY - moonY;
        const distSq = rx * rx + ry * ry;
        if (distSq < REPEL_RADIUS * REPEL_RADIUS) {
          const dist = Math.max(0.06, Math.sqrt(distSq));
          const falloff = 1 - dist / REPEL_RADIUS;
          const f = falloff * falloff * REPEL_FORCE;
          s.vx += (rx / dist) * f * safeDt;
          s.vy += (ry / dist) * f * 0.85 * safeDt;
        }
      }

      // 弹簧恢复力 + 阻尼（新月沉底离开星带后，星粒缓缓合拢回弹至原星带）
      s.vx += (-SPRING_K * s.ox) * safeDt;
      s.vy += (-SPRING_K * s.oy) * safeDt;
      s.vx *= DAMPING;
      s.vy *= DAMPING;
      s.ox = THREE.MathUtils.clamp(s.ox + s.vx * safeDt, -1.25, 1.25);
      s.oy = THREE.MathUtils.clamp(s.oy + s.vy * safeDt, -0.85, 0.85);

      const pulse = 0.78 + Math.sin(t * 2.4 + s.phase) * 0.22;
      _dummy.position.set(s.bx + s.ox, s.by + waveY + s.oy, s.bz);
      _dummy.rotation.set(0, 0, Math.sin(t * 0.7 + s.phase) * 0.22);
      _dummy.scale.setScalar(s.baseScale * appear * pulse);
      _dummy.updateMatrix();
      starMesh.setMatrixAt(i, _dummy.matrix);
    }
    starMesh.instanceMatrix.needsUpdate = true;

    // 4) 新月沉河后的微星泡上浮（seqTime >= 2.6s）
    const bubbleFade = THREE.MathUtils.clamp((seqTime - 2.6) / 1.1, 0, 1);
    bMat.opacity = bubbleFade * 0.72 * masterOpacity;
    if (bubbleFade > 0) {
      for (let i = 0; i < BUBBLE_N; i++) {
        bPos[i * 3] += Math.sin(t * 1.4 + bPhase[i]) * 0.08 * safeDt;
        bPos[i * 3 + 1] += bSpeed[i] * safeDt;
        if (bPos[i * 3 + 1] > RIBBON_Y - 0.15) {
          bPos[i * 3] = MOON_X + (Math.random() - 0.5) * 1.55;
          bPos[i * 3 + 1] = samplePageArchY(MOON_X) + 0.24;
        }
      }
      bGeo.attributes.position.needsUpdate = true;
    }
  }

  return {
    group,
    trigger,
    fadeOutForClose,
    reset,
    update,
    getStats: () => ({
      running,
      seqTime: Number(seqTime.toFixed(2)),
      masterOpacity: Number(masterOpacity.toFixed(2)),
      moonY: Number(moonMesh.position.y.toFixed(2)),
      moonOpacity: Number(moonMat.opacity.toFixed(2)),
      playCount,
    }),
  };
}
