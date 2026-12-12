// 河心小岛高空烟花表演系统（完整移植自 Soft1919/gesture-christmas-tree）
// 60,000 粒子 + 8 种烟花样式（牡丹/菊花/柳枝/双层/棕榈/十字分裂/爱心/五角星）+ 爆炸雪山闪光 + 音效回调
import * as THREE from 'three';

const MAX = 60000;

export function createIslandFireworks({ pxScale, anchor, deckY = 3.2, forwardDir, onLaunch, onExplode }) {
  const pos = new Float32Array(MAX * 3);
  const vel = new Float32Array(MAX * 3);
  const base = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const total = new Float32Array(MAX);
  const size = new Float32Array(MAX);
  const kind = new Uint8Array(MAX); // 0空闲 1火花 2余烬 3闪烁火花 4十字分裂 5棕榈光束
  const grav = new Float32Array(MAX);
  const dragK = new Float32Array(MAX);
  let cursor = 0;

  const g = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aPos);
  g.setAttribute('aColor', aCol);
  g.setAttribute('aSize', aSize);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uPx: pxScale },
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aSize;
      uniform float uPx; varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float zDist = max(-mv.z, 1.0);
        gl_PointSize = aSize <= 0.0 ? 0.0 : clamp(aSize * uPx / zDist, 1.2, 16.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * exp(-d * d * 4.8), 1.0);
      }`,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.userData.noRefr = true;

  // 发射基准坐标系：沿河心小岛后方水岸朝雪山前方开阔夜空展开，避免穿入山体或遮挡木屋
  const fwd = new THREE.Vector2(forwardDir?.x ?? 0.96, forwardDir?.z ?? -0.28).normalize();
  const right = new THREE.Vector2(-fwd.y, fwd.x);
  const ax = anchor?.x ?? 42;
  const az = anchor?.z ?? 122;

  const rockets = [];
  const flash = new THREE.Color(0, 0, 0);
  const flashes = [];
  const c = new THREE.Color();

  function spawn(x, y, z, vx, vy, vz, color, l, s, k, gr, dr) {
    const i = cursor;
    cursor = (cursor + 1) % MAX;
    const i3 = i * 3;
    pos[i3] = x; pos[i3 + 1] = y; pos[i3 + 2] = z;
    vel[i3] = vx; vel[i3 + 1] = vy; vel[i3 + 2] = vz;
    base[i3] = color.r; base[i3 + 1] = color.g; base[i3 + 2] = color.b;
    life[i] = total[i] = l;
    size[i] = s;
    kind[i] = k;
    grav[i] = gr;
    dragK[i] = dr;
  }

  const PALETTE = [
    [1.0, 0.08, 0.06], [1.0, 0.52, 0.02], [1.0, 0.86, 0.14], [0.14, 1.0, 0.28],
    [0.04, 0.86, 1.0], [0.20, 0.42, 1.0], [0.78, 0.16, 1.0], [1.0, 0.16, 0.58],
  ];

  function heartPoint(t) {
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [x / 17, y / 17 + 0.15];
  }
  function starPoint(t) {
    const k = (t / (Math.PI * 2)) * 10;
    const i = Math.floor(k) % 10, f = k - Math.floor(k);
    const v = (j) => {
      const r = j % 2 === 0 ? 1 : 0.42;
      const a = (j / 10) * Math.PI * 2 + Math.PI / 2;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const p0 = v(i), p1 = v((i + 1) % 10);
    return [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f];
  }
  function treePoint(t) {
    // 圣诞冷杉树轮廓（对称三层树冠 + 树干）
    const verts = [
      [0.0, 1.05], [0.36, 0.56], [0.18, 0.56], [0.58, 0.08], [0.28, 0.08],
      [0.82, -0.46], [0.16, -0.46], [0.16, -0.86], [-0.16, -0.86], [-0.16, -0.46],
      [-0.82, -0.46], [-0.28, 0.08], [-0.58, 0.08], [-0.18, 0.56], [-0.36, 0.56],
    ];
    const segs = verts.length;
    const k = ((t / (Math.PI * 2)) % 1 + 1) % 1 * segs;
    const i = Math.floor(k) % segs, f = k - Math.floor(k);
    const p0 = verts[i], p1 = verts[(i + 1) % segs];
    return [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f];
  }

  function explode(r) {
    const type = r.type;
    const pick = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const pick2 = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const setColor = (src, mul) => c.setRGB(src[0] * mul, src[1] * mul, src[2] * mul);
    if (onExplode) onExplode(type);

    if (type === 'tree') {
      const n = 280, speed = 18.5;
      for (let k = 0; k < n; k++) {
        const t = (k / n) * Math.PI * 2;
        const [lx, ly] = treePoint(t);
        const sp = speed * (0.96 + Math.random() * 0.08);
        const vx = right.x * lx * sp;
        const vz = right.y * lx * sp;
        // 树干暖棕金，树冠翠绿点缀彩灯
        if (ly < -0.48 && Math.abs(lx) < 0.22) {
          c.setRGB(1.9, 1.15, 0.45);
        } else if (k % 11 === 0) {
          c.setRGB(2.4, 0.32, 0.28);
        } else if (k % 13 === 0) {
          c.setRGB(2.4, 2.0, 0.42);
        } else {
          c.setRGB(0.28, 2.25, 0.68);
        }
        spawn(r.x, r.y, r.z, vx, ly * sp, vz, c, 2.05 + Math.random() * 0.45, 0.46, 1, 1.5, 2.4);
      }
      // 树顶伯利恒金星闪耀点缀
      for (let k = 0; k < 56; k++) {
        const a = (k / 56) * Math.PI * 2;
        const sp = 3.2 + (k % 2 === 0 ? 3.0 : 1.0);
        c.setRGB(2.5, 2.1, 0.55);
        spawn(r.x, r.y + 1.12 * 10.5, r.z, right.x * Math.cos(a) * sp, Math.sin(a) * sp, right.y * Math.cos(a) * sp, c, 1.65, 0.42, 3, 1.2, 2.4);
      }
      flashes.push({ color: new THREE.Color(0.35, 1.2, 0.55), t: 0 });
    } else if (type === 'heart' || type === 'star') {
      // 图案平面面向河心小岛与木桥观看方向（沿 right 轴横向展开）
      const tilt = (Math.random() - 0.5) * 0.45, roll = (Math.random() - 0.5) * 0.35;
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const n = 260, speed = 17 + Math.random() * 4;
      for (let k = 0; k < n; k++) {
        const t = (k / n) * Math.PI * 2;
        let [lx, ly] = type === 'heart' ? heartPoint(t) : starPoint(t);
        [lx, ly] = [lx * cr - ly * sr, lx * sr + ly * cr];
        const sp = speed * (0.97 + Math.random() * 0.06);
        const vx = (right.x * lx + fwd.x * (lx * tilt)) * sp;
        const vz = (right.y * lx + fwd.y * (lx * tilt)) * sp;
        setColor(pick, 2.2);
        spawn(r.x, r.y, r.z, vx, ly * sp, vz, c, 1.85 + Math.random() * 0.4, 0.44, 1, 1.7, 2.5);
      }
      for (let k = 0; k < 64; k++) {
        const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = 5 + Math.random() * 3.5;
        setColor(pick2, 1.9);
        spawn(r.x, r.y, r.z, Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp, c, 1.3, 0.34, 3, 2, 2.5);
      }
    } else if (type === 'palm') {
      const n = 12 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k++) {
        const th = (k / n) * Math.PI * 2 + Math.random() * 0.2, up = 0.25 + Math.random() * 0.55;
        const h = Math.sqrt(1 - up * up), sp = 18 + Math.random() * 4;
        c.setRGB(2.1, 1.32, 0.48);
        spawn(r.x, r.y, r.z, Math.cos(th) * h * sp, up * sp, Math.sin(th) * h * sp, c, 2.7 + Math.random() * 0.6, 0.85, 5, 4.4, 1.55);
      }
    } else if (type === 'crossette') {
      const n = 42;
      for (let k = 0; k < n; k++) {
        const yy = 1 - ((k + 0.5) / n) * 2, rr = Math.sqrt(1 - yy * yy), th = k * 2.39996323;
        const sp = 16 + Math.random() * 2.5;
        setColor(pick, 2.2);
        spawn(r.x, r.y, r.z, Math.cos(th) * rr * sp, yy * sp, Math.sin(th) * rr * sp, c, 0.55 + Math.random() * 0.1, 0.52, 4, 2, 2.1);
      }
    } else {
      const n = type === 'willow' ? 270 : type === 'chrys' ? 350 : 310;
      const speed = type === 'willow' ? 16 : 20 + Math.random() * 4.5;
      for (let k = 0; k < n; k++) {
        const yy = 1 - ((k + 0.5) / n) * 2, rr = Math.sqrt(1 - yy * yy), th = k * 2.39996323 + Math.random() * 0.15;
        const dx = Math.cos(th) * rr, dy = yy, dz = Math.sin(th) * rr;
        const sp = speed * (0.88 + Math.random() * 0.12);
        const inner = type === 'double' && k % 2 === 0;
        const src = inner ? pick2 : pick;
        if (type === 'willow') c.setRGB(1.5, 0.94, 0.35);
        else setColor(src, 2.2);
        const l = type === 'willow' ? 3.2 + Math.random() * 0.8 : 1.7 + Math.random() * 0.6;
        const glitter = type === 'chrys' || Math.random() < 0.14;
        const f = inner ? 0.56 : 1;
        spawn(r.x, r.y, r.z, dx * sp * f, dy * sp * f, dz * sp * f,
          c, l, 0.42 + Math.random() * 0.14, glitter ? 3 : 1, type === 'willow' ? 3.4 : 2.5, type === 'willow' ? 2.1 : 2.5);
      }
    }
    c.setRGB(2.4, 2.2, 1.9);
    for (let k = 0; k < 26; k++) {
      spawn(r.x, r.y, r.z, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, c, 0.20, 1.8, 2, 0, 1);
    }
    const fc = type === 'palm' || type === 'willow' ? [1.0, 0.68, 0.28] : pick;
    flashes.push({ color: new THREE.Color(fc[0], fc[1], fc[2]).lerp(new THREE.Color(1, 0.95, 0.85), 0.35), t: 0 });
  }

  function splitCrossette(i) {
    const i3 = i * 3;
    const vx = vel[i3], vy = vel[i3 + 1], vz = vel[i3 + 2];
    const L = Math.hypot(vx, vy, vz) || 1;
    const ax0 = [vx / L, vy / L, vz / L];
    let ux = -ax0[1], uy = ax0[0], uz = 0;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul;
    const wx = ax0[1] * uz - ax0[2] * uy, wy = ax0[2] * ux - ax0[0] * uz, wz = ax0[0] * uy - ax0[1] * ux;
    const px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];
    c.setRGB(2.0, 1.9, 1.6);
    for (let k = 0; k < 8; k++) spawn(px, py, pz, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, c, 0.12, 0.75, 2, 0, 1);
    const rot = Math.random() * Math.PI * 0.5;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const arms = [[cr, sr], [-cr, -sr], [-sr, cr], [sr, -cr]];
    for (const [a1, a2] of arms) {
      const dx = ux * a1 + wx * a2, dy = uy * a1 + wy * a2, dz = uz * a1 + wz * a2;
      for (let k = 0; k < 6; k++) {
        const spread = 0.16;
        const jx = dx + (Math.random() - 0.5) * spread, jy = dy + (Math.random() - 0.5) * spread, jz = dz + (Math.random() - 0.5) * spread;
        const sp = 7 + Math.random() * 3.8;
        const hot = k === 0 ? 1.25 : 1.0;
        c.setRGB(base[i3] * hot, base[i3 + 1] * hot, base[i3 + 2] * hot);
        spawn(px, py, pz, jx * sp + vx * 0.25, jy * sp + vy * 0.25, jz * sp + vz * 0.25, c,
          0.95 + Math.random() * 0.5, k === 0 ? 0.36 : 0.24 + Math.random() * 0.08, Math.random() < 0.3 ? 3 : 1, 2.2, 2.7);
      }
    }
  }

  const TYPES = ['peony', 'chrys', 'willow', 'double', 'palm', 'crossette', 'heart', 'star', 'tree'];

  return {
    points,
    flash,
    launchFromOrigin({ origin, type = 'tree', delay = 0.05, latSpread = 0 } = {}) {
      const ox = origin?.x ?? ax;
      const oy = origin?.y ?? (deckY + 1.2);
      const oz = origin?.z ?? az;
      // 从炮筒倾斜飞向河心岛前方高空极光区（约 1.15s 后在高空绽放，视野完美居中）
      const vx = fwd.x * 18.0 + right.x * latSpread;
      const vz = fwd.y * 18.0 + right.y * latSpread;
      rockets.push({
        x: ox, y: oy, z: oz,
        vx, vy: 36 + Math.random() * 5, vz,
        fuse: 1.08 + Math.random() * 0.20,
        delay,
        launchedSound: false,
        type: type || 'tree',
      });
    },
    launch(count = 3, forceType) {
      for (let k = 0; k < count; k++) {
        // 从河心小岛后方开阔水岸升空，在雪山前方、极光下方的高空炸开
        const flip = k % 2 === 0 ? -1 : 1;
        const lat = flip * (18 + Math.random() * 36);
        const depth = 46 + Math.random() * 44;
        const sx = ax + fwd.x * depth + right.x * lat;
        const sz = az + fwd.y * depth + right.y * lat;
        rockets.push({
          x: sx, y: deckY + 2.0, z: sz,
          vx: (Math.random() - 0.5) * 3.0, vy: 38 + Math.random() * 8, vz: (Math.random() - 0.5) * 3.0,
          fuse: 0.95 + Math.random() * 0.45,
          delay: k * 0.28 + Math.random() * 0.12,
          launchedSound: false,
          type: forceType || TYPES[Math.floor(Math.random() * TYPES.length)],
        });
      }
    },
    // 直接在指定高空分阶段绽放（先放金柳枝/棕榈拉出垂坠余烬拖尾，再绽放牡丹/爱心/五角星与强雪山闪光）
    burstShowcase(stage = 'all') {
      const earlySpecs = [
        { lat: 18,  depth: 60, h: 48, type: 'willow' },
        { lat: -26, depth: 66, h: 44, type: 'palm' },
      ];
      const peakSpecs = [
        { lat: -10, depth: 56, h: 46, type: 'peony' },
        { lat: 28,  depth: 58, h: 38, type: 'star' },
        { lat: 2,   depth: 50, h: 34, type: 'heart' },
      ];
      const list = stage === 'early' ? earlySpecs : (stage === 'peak' ? peakSpecs : [...earlySpecs, ...peakSpecs]);
      for (const s of list) {
        explode({
          x: ax + fwd.x * s.depth + right.x * s.lat,
          y: deckY + s.h,
          z: az + fwd.y * s.depth + right.y * s.lat,
          type: s.type,
        });
      }
    },
    update(dt) {
      dt = Math.min(dt, 1 / 30);
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        if (r.delay > 0) { r.delay -= dt; continue; }
        if (!r.launchedSound) {
          r.launchedSound = true;
          if (onLaunch) onLaunch();
        }
        r.x += r.vx * dt + Math.sin(r.fuse * 30) * 0.02;
        r.y += r.vy * dt;
        r.z += r.vz * dt;
        r.vy -= 9 * dt;
        r.fuse -= dt;
        c.setRGB(1.7, 1.15, 0.62);
        spawn(r.x, r.y, r.z, 0, 0, 0, c, 0.12, 0.62, 2, 0, 1);
        c.setRGB(1.0, 0.62, 0.32);
        for (let k = 0; k < 2; k++) {
          spawn(r.x, r.y, r.z, (Math.random() - 0.5) * 1.5, -1 - Math.random() * 2, (Math.random() - 0.5) * 1.5, c, 0.4 + Math.random() * 0.4, 0.25, 2, 3, 1.5);
        }
        if (r.fuse <= 0) { explode(r); rockets.splice(i, 1); }
      }

      for (let i = 0; i < MAX; i++) {
        if (kind[i] === 0) continue;
        life[i] -= dt;
        const i3 = i * 3;
        if (life[i] <= 0) {
          if (kind[i] === 4) splitCrossette(i);
          kind[i] = 0; size[i] = 0; col[i3] = col[i3 + 1] = col[i3 + 2] = 0;
          continue;
        }
        const dr = Math.exp(-dt * dragK[i]);
        vel[i3] *= dr; vel[i3 + 1] = vel[i3 + 1] * dr - grav[i] * dt; vel[i3 + 2] *= dr;
        pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;

        const k = life[i] / total[i];
        const age = 1 - k;
        let bright = Math.pow(k, 1.55);
        if (kind[i] === 3 && age > 0.45) bright *= Math.random() < 0.35 ? 2.2 : 0.08;
        const hot = Math.max(0, 1 - age / 0.07);
        const cool = Math.max(0, age - 0.6) / 0.4;
        let r = base[i3], gg = base[i3 + 1], b = base[i3 + 2];
        r += (1.8 - r) * hot; gg += (1.7 - gg) * hot; b += (1.5 - b) * hot;
        gg *= 1 - cool * 0.25; b *= 1 - cool * 0.35;
        col[i3] = r * bright; col[i3 + 1] = gg * bright; col[i3 + 2] = b * bright;

        if (kind[i] === 5 && age < 0.9) {
          c.setRGB(base[i3] * 0.62, base[i3 + 1] * 0.52, base[i3 + 2] * 0.42);
          for (let q = 0; q < 2; q++) {
            spawn(pos[i3] + (Math.random() - 0.5) * 0.3, pos[i3 + 1], pos[i3 + 2] + (Math.random() - 0.5) * 0.3, 0, -0.4, 0, c, 0.6 + Math.random() * 0.5, 0.46, 2, 1.5, 3);
          }
        }
        if ((kind[i] === 1 || kind[i] === 3 || kind[i] === 4) && age < 0.8 && Math.random() < 0.55) {
          c.setRGB(base[i3] * 0.58, base[i3 + 1] * 0.52, base[i3 + 2] * 0.46);
          spawn(pos[i3], pos[i3 + 1], pos[i3 + 2], vel[i3] * 0.05, vel[i3 + 1] * 0.05 - 0.3, vel[i3 + 2] * 0.05, c,
            0.35 + Math.random() * 0.35, size[i] * 0.72, 2, 1.2, 3);
        }
      }
      aPos.needsUpdate = aCol.needsUpdate = aSize.needsUpdate = true;

      flash.setRGB(0, 0, 0);
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.t += dt;
        const e = Math.exp(-f.t * 2.3) * 0.42;
        if (e < 0.001) { flashes.splice(i, 1); continue; }
        flash.r += f.color.r * e; flash.g += f.color.g * e; flash.b += f.color.b * e;
      }
    },
  };
}
