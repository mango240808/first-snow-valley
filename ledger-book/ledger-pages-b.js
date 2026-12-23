/**
 * 《边角账》Papercraft 3D 立体纸艺场景（后半部：第四开页 / 第五开页 / 封底）
 * Round 12 精绘版：
 * - 优先使用 cutouts/ 透明 WebP 手绘纸艺切图 + paperkit-3d.js imageCard() + 柔和光晕贴花
 * - 未放入切图时自动无缝回退至程序化厚卡纸剪影（0 报错），完整保留隧道透字、泰迪耳动、5 槽位、签名与双结局
 */

import * as THREE from '../vendor/three.module.min.js';
import { makeCard, hinge, paperMaterial } from './lib/paperkit-3d.js';
import { FlapSpring } from './lib/paper-motion.js';
import { createBackCoverNoteTexture } from './ledger-typography.js?v=20261222r26';
import { makeLedgerImageCard, makeSoftGlowHalo, makeGroundWarmDecal, getGlowTexture } from './ledger-cutouts.js';
import { samplePageArchY, makeCurvedGroundPatch, tagInteractive } from './ledger-pages-a.js?v=20261223r38';
import { createStarsMoonRiverFX } from './ledger-poetic-fx.js?v=20261222r32';

function matteMat(color, opts = {}) {
  return paperMaterial({
    color,
    normalMap: opts.normalMap || null,
    normalScale: opts.normalScale ?? 0.32,
    map: opts.map || null,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    emissive: opts.emissive || null,
    emissiveIntensity: opts.emissiveIntensity ?? 0.7,
    alphaTest: opts.alphaTest || 0,
  });
}

function addShadowMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildCutoutCard(pts, paper, { base = '#2c3b3e', accent = null, thickness = 0.055, pxPerUnit = 72, seed = 1, drawDetail = null } = {}) {
  return makeCard(pts, {
    paper, thickness, pxPerUnit, seed, back: 'kraft', ink: '#261e19', edgeWidth: 0.045, contact: { amount: 0.16, height: 0.35 },
    paint(P) {
      P.fill(base);
      if (P.g && P.box) {
        const g = P.g;
        const { x0, y0, x1, y1 } = P.box;
        const h = Math.max(0.01, y1 - y0);
        const w = Math.max(0.01, x1 - x0);
        P.clip();
        const wash = g.createLinearGradient(0, y1, 0, y0);
        wash.addColorStop(0, 'rgba(255, 245, 224, 0.20)');
        wash.addColorStop(0.55, 'rgba(240, 226, 200, 0.04)');
        wash.addColorStop(1, 'rgba(34, 22, 14, 0.26)');
        g.fillStyle = wash;
        g.fillRect(x0, y0, w, h);
        const rng = P.r || Math.random;
        g.strokeStyle = 'rgba(255, 248, 232, 0.09)';
        g.lineWidth = Math.max(0.008, h * 0.004);
        for (let i = 0; i < 16; i++) {
          const fx = x0 + rng() * w;
          const fy = y0 + rng() * h;
          const len = (0.04 + rng() * 0.12) * w;
          const ang = (rng() - 0.5) * 0.55;
          g.beginPath();
          g.moveTo(fx, fy);
          g.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
          g.stroke();
        }
        g.restore();
      }
      if (accent) P.layer(pts.map(([x, y]) => [x * 0.88, y * 0.90 + 0.06]), accent, { shadow: 0.45, lip: 0.6 });
      if (drawDetail) drawDetail(P);
    },
  });
}

function pinePts(w = 1.0, h = 2.0) {
  return [
    [-w * 0.14, 0], [-w * 0.14, h * 0.18],
    [-w * 0.52, h * 0.20], [-w * 0.24, h * 0.44],
    [-w * 0.44, h * 0.46], [-w * 0.18, h * 0.72],
    [-w * 0.32, h * 0.74], [0, h],
    [w * 0.32, h * 0.74], [w * 0.18, h * 0.72],
    [w * 0.44, h * 0.46], [w * 0.24, h * 0.44],
    [w * 0.52, h * 0.20], [w * 0.14, h * 0.18],
    [w * 0.14, 0],
  ];
}

// ═══════════════════════════════════════════════════════════════════════════════
// 第四开页 · 没打开的那年（刻意扁平暗沉 + 三层向内隧道框 + 露棉未缝完泰迪 + 提灯扫纸背）
// ═══════════════════════════════════════════════════════════════════════════════
export function buildSpread4Unopened({ paper, textures, cutouts, callbacks }) {
  const root = new THREE.Group();
  root.name = 'page_spread4';

  const tunnelCut = makeLedgerImageCard(cutouts, 's5_tunnel_frame', { height: 2.95, paper, thickness: 0.10, maxPx: 760, rim: 0 });
  const doorCut = makeLedgerImageCard(cutouts, 's5_closed_door', { height: 2.34, paper, thickness: 0.052, rim: 0 });
  const teddyCut = makeLedgerImageCard(cutouts, 's5_teddy_unfinished', { height: 1.28, paper, thickness: 0.056, rim: 0 });
  const handLanternCut = makeLedgerImageCard(cutouts, 's5_hand_lantern', { height: 1.35, paper, thickness: 0.044, castShadow: true, rim: 0 });

  // 门缝底部细长暖黄透光条 + 向门前延伸的梯形柔和暖光倒影纹理
  const spillCanvas = document.createElement('canvas');
  spillCanvas.width = 256; spillCanvas.height = 256;
  const sctx = spillCanvas.getContext('2d');
  sctx.clearRect(0, 0, 256, 256);
  // 梯形柔和走廊光倒影
  sctx.save();
  sctx.beginPath();
  sctx.moveTo(76, 10);
  sctx.lineTo(180, 10);
  sctx.lineTo(246, 248);
  sctx.lineTo(10, 248);
  sctx.closePath();
  const sGrad = sctx.createLinearGradient(128, 10, 128, 248);
  sGrad.addColorStop(0, 'rgba(255, 214, 134, 0.72)');
  sGrad.addColorStop(0.18, 'rgba(255, 198, 106, 0.44)');
  sGrad.addColorStop(0.58, 'rgba(238, 174, 82, 0.16)');
  sGrad.addColorStop(1, 'rgba(238, 174, 82, 0)');
  sctx.fillStyle = sGrad;
  sctx.fill();
  // 门底极细高光透光缝
  const barGrad = sctx.createLinearGradient(68, 0, 188, 0);
  barGrad.addColorStop(0, 'rgba(255, 224, 154, 0)');
  barGrad.addColorStop(0.15, 'rgba(255, 236, 178, 0.96)');
  barGrad.addColorStop(0.5, 'rgba(255, 246, 206, 1.0)');
  barGrad.addColorStop(0.85, 'rgba(255, 236, 178, 0.96)');
  barGrad.addColorStop(1, 'rgba(255, 224, 154, 0)');
  sctx.fillStyle = barGrad;
  sctx.fillRect(68, 8, 120, 12);
  sctx.restore();
  const doorSpillTex = new THREE.CanvasTexture(spillCanvas);
  doorSpillTex.colorSpace = THREE.SRGBColorSpace;

  const tunnelGroup = new THREE.Group();
  tunnelGroup.position.set(1.36, samplePageArchY(1.36) + 0.024, 0.06);

  let doorSpillMat = null;
  if (tunnelCut && doorCut) {
    // 刻意保持低矮半平贴角度（与前后页高立立体感形成强烈情绪反差）
    doorCut.position.set(0, 0.055, -0.52);
    doorCut.rotation.x = -1.14;
    tunnelCut.position.set(0, 0.135, -0.26);
    tunnelCut.rotation.x = -1.14;
    tunnelGroup.add(doorCut, tunnelCut);

    // 门缝底部细暖光条 + 向前铺开的梯形柔和走廊暖光倒影（替换原先圆糊黄斑）
    doorSpillMat = new THREE.MeshBasicMaterial({
      map: doorSpillTex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const doorSpillMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.48), doorSpillMat);
    doorSpillMesh.rotation.x = -Math.PI / 2;
    doorSpillMesh.position.set(0, 0.042, 0.56);
    doorSpillMesh.renderOrder = 3;
    tunnelGroup.add(doorSpillMesh);
  } else {
    const frameColors = ['#69645d', '#4f4c48', '#373534'];
    for (let i = 0; i < 3; i++) {
      const outerW = 2.35 - i * 0.18;
      const outerH = 2.85 - i * 0.22;
      const holeW = 1.65 - i * 0.28;
      const holeH = 2.15 - i * 0.34;
      const s = new THREE.Shape();
      s.moveTo(-outerW / 2, -outerH / 2);
      s.lineTo(outerW / 2, -outerH / 2);
      s.lineTo(outerW / 2, outerH / 2);
      s.lineTo(-outerW / 2, outerH / 2);
      s.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-holeW / 2, -holeH / 2);
      hole.lineTo(holeW / 2, -holeH / 2);
      hole.lineTo(holeW / 2, holeH * 0.15);
      hole.absarc(0, holeH * 0.15, holeW / 2, 0, Math.PI, false);
      hole.closePath();
      s.holes.push(hole);

      const frame = new THREE.Mesh(
        new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }),
        matteMat(frameColors[i], { normalMap: textures.cardstock_cutout_normal })
      );
      frame.rotation.x = -Math.PI / 2;
      frame.position.y = 0.22 - i * 0.085;
      frame.castShadow = true;
      frame.receiveShadow = true;
      tunnelGroup.add(frame);
    }
    addShadowMesh(tunnelGroup, new THREE.BoxGeometry(0.95, 0.05, 1.35), matteMat('#2a221c'), [0, 0.015, -0.05]);
    const doorSlit = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.07), new THREE.MeshBasicMaterial({ color: '#ffcb74' }));
    doorSlit.rotation.x = -Math.PI / 2;
    doorSlit.position.set(0, 0.048, 0.58);
    tunnelGroup.add(doorSlit);
  }
  const doorGlow = new THREE.PointLight('#ffb95c', 0.95, 2.8, 2.0);
  doorGlow.position.set(0, 0.24, 0.45);
  tunnelGroup.add(doorGlow);
  root.add(tunnelGroup);

  // 泰迪左侧与前方紧贴书页曲面铺入散落白棉花团、银色缝衣针、酒红棉线与旧木纽扣（精准避开底部 z≈2.38 泰迪旁小字）
  const sewingMain = makeCurvedGroundPatch(cutouts, 'env_p5_sewing_cotton_mess', {
    width: 1.98, x: 2.52, z: 1.24, yOffset: 0.030, yaw: 0.14, renderOrder: 2,
  });
  if (sewingMain) root.add(sewingMain);
  const sewingSide = makeCurvedGroundPatch(cutouts, 'env_p5_sewing_cotton_mess', {
    width: 1.22, x: 4.46, z: 0.68, yOffset: 0.028, yaw: -0.58, flipX: true, renderOrder: 2,
  });
  if (sewingSide) root.add(sewingSide);

  // 右下页角：没缝完的泰迪熊（受照时轻动一次，精准贴合书页拱度且与小字完全错开）
  const teddyGroup = new THREE.Group();
  teddyGroup.position.set(3.68, samplePageArchY(3.68) + 0.055, 1.48);
  teddyGroup.rotation.y = -0.24;
  const looseEarPivot = new THREE.Group();

  if (teddyCut) {
    teddyCut.rotation.x = -0.78;
    looseEarPivot.add(teddyCut);
    teddyGroup.add(looseEarPivot);
  } else {
    const bearMat = matteMat('#8a6f54', { normalMap: textures.grey_cloth_cover_normal, normalScale: 0.5 });
    const cottonMat = matteMat('#eae2d4');
    addShadowMesh(teddyGroup, new THREE.BoxGeometry(0.72, 0.22, 0.85), bearMat, [0, 0.08, 0.15]);
    addShadowMesh(teddyGroup, new THREE.CylinderGeometry(0.32, 0.34, 0.24, 12), bearMat, [0, 0.14, -0.45]);
    addShadowMesh(teddyGroup, new THREE.DodecahedronGeometry(0.18, 0), cottonMat, [0.02, 0.20, 0.18]);
    addShadowMesh(teddyGroup, new THREE.DodecahedronGeometry(0.13, 0), cottonMat, [-0.10, 0.18, 0.28]);
    addShadowMesh(teddyGroup, new THREE.CylinderGeometry(0.11, 0.11, 0.10, 10), bearMat, [0.28, 0.16, -0.66]);
    looseEarPivot.position.set(-0.28, 0.16, -0.62);
    addShadowMesh(looseEarPivot, new THREE.CylinderGeometry(0.11, 0.11, 0.10, 10), bearMat, [-0.10, -0.02, -0.06], [0, 0, 0.42]);
    teddyGroup.add(looseEarPivot);
    addShadowMesh(teddyGroup, new THREE.CylinderGeometry(0.015, 0.008, 0.65, 6), matteMat('#b8bdc2'), [-0.72, 0.04, 0.45], [Math.PI / 2, 0, 0.65]);
    teddyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0.03, 0.62), new THREE.Vector3(-1.12, 0.04, 0.32), new THREE.Vector3(-0.72, 0.03, 0.08),
    ]), 14, 0.016, 6, false), matteMat('#8f2d36')));
  }
  root.add(teddyGroup);

  // 复古手提油灯实体立片（默认静置在左页外缘，随指针或自动扫纸背平滑移动照亮墨块）
  const REST_LANTERN_X = -4.38;
  const REST_LANTERN_Z = 1.82;
  const lanternProp = new THREE.Group();
  lanternProp.visible = true;
  if (handLanternCut) {
    handLanternCut.position.set(0, 0, 0);
    lanternProp.add(handLanternCut);
  }
  const lPropHalo = makeSoftGlowHalo(2.35, 0xffcd74, 0.48);
  lPropHalo.position.set(0, 0.64, 0.14);
  const lPropDecal = makeGroundWarmDecal(2.65, 0xffbe64, 0.24);
  lPropDecal.position.set(0, 0.02, 0.05);
  lanternProp.add(lPropHalo, lPropDecal);
  lanternProp.position.set(REST_LANTERN_X, samplePageArchY(REST_LANTERN_X) + 0.03, REST_LANTERN_Z);
  root.add(lanternProp);

  const lanternLight = new THREE.PointLight('#ffc875', 1.15, 5.4, 1.5);
  lanternLight.position.set(REST_LANTERN_X, samplePageArchY(REST_LANTERN_X) + 1.05, REST_LANTERN_Z);
  root.add(lanternLight);

  let lanternUV = null;
  let lanternTargetX = REST_LANTERN_X;
  let lanternTargetZ = REST_LANTERN_Z;
  let lanternTargetLift = 0.03;
  let smoothedLanternVx = 0;
  let lastSyncUvX = -1;
  let lastSyncUvY = -1;
  let lastSyncTime = -1;
  let lineAccum = [0, 0, 0];
  let revealed = [false, false, false];
  let teddyLit = false;
  let earTwitchTime = 0;
  let earTwitched = false;
  let isReopen = false;
  let autoSweepTimer = -1;

  const lineCenters = [
    { x: 0.26, y: 0.41 },
    { x: 0.26, y: 0.57 },
    { x: 0.26, y: 0.73 },
  ];
  const teddyCenter = { x: 0.82, y: 0.72 };

  return {
    root,
    exposureOffset: -1.0,
    onEnter(wasSeen, savedRevealed, savedTeddyLit) {
      isReopen = !!wasSeen;
      autoSweepTimer = -1;
      earTwitchTime = 0;
      earTwitched = isReopen || !!savedTeddyLit;
      teddyLit = !!savedTeddyLit;
      if (isReopen || (Array.isArray(savedRevealed) && savedRevealed.every(Boolean))) {
        revealed = [true, true, true];
        lineAccum = [0.8, 0.8, 0.8];
      } else {
        revealed = Array.isArray(savedRevealed) ? [...savedRevealed] : [false, false, false];
        lineAccum = revealed.map((v) => (v ? 0.8 : 0));
      }
      lanternUV = null;
      lanternTargetX = REST_LANTERN_X;
      lanternTargetZ = REST_LANTERN_Z;
      lanternTargetLift = 0.03;
      smoothedLanternVx = 0;
      lastSyncUvX = -1;
      lastSyncUvY = -1;
      lastSyncTime = -1;
      const restY = samplePageArchY(REST_LANTERN_X);
      lanternProp.visible = true;
      lanternProp.position.set(REST_LANTERN_X, restY + 0.03, REST_LANTERN_Z);
      lanternProp.rotation.z = 0;
      lanternLight.intensity = 1.15;
      lanternLight.position.set(REST_LANTERN_X, restY + 1.05, REST_LANTERN_Z);
      callbacks.onTypographySync?.({
        revealedLines: [...revealed],
        lineProgress: lineAccum.map((v) => v / 0.8),
        teddyLit,
        lanternUV: null,
        allRevealed: revealed.every(Boolean),
      });
    },
    setLanternUV(uv) {
      lanternUV = uv;
      if (!uv) {
        lanternTargetX = REST_LANTERN_X;
        lanternTargetZ = REST_LANTERN_Z;
        lanternTargetLift = 0.03;
        lanternLight.intensity = 1.15;
      } else {
        const lx = (uv.x - 0.5) * 10.4;
        const lz = (uv.y - 0.5) * 5.8;
        lanternTargetX = THREE.MathUtils.clamp(lx, -4.95, 4.95);
        lanternTargetZ = THREE.MathUtils.clamp(lz, -2.65, 2.55);
        lanternTargetLift = 0.24;
        lanternLight.intensity = 2.75;
        lanternProp.visible = true;
      }
    },
    startAutoSweep() { autoSweepTimer = 0; },
    getProgress: () => revealed.filter(Boolean).length / 3,
    update(dt, t = 0) {
      if (autoSweepTimer >= 0) {
        autoSweepTimer += dt;
        const u = Math.min(1, autoSweepTimer / 6.0);
        let sx = 0.26, sy = 0.41;
        if (u < 0.28) { sx = 0.16 + (u / 0.28) * 0.22; sy = 0.41; }
        else if (u < 0.56) { sx = 0.16 + ((u - 0.28) / 0.28) * 0.22; sy = 0.57; }
        else if (u < 0.84) { sx = 0.16 + ((u - 0.56) / 0.28) * 0.22; sy = 0.73; }
        else { sx = THREE.MathUtils.lerp(0.35, 0.82, (u - 0.84) / 0.16); sy = 0.72; }
        this.setLanternUV({ x: sx, y: sy });
        if (u >= 1) autoSweepTimer = -1;
      }

      // 实体小提灯平滑跟随光斑移动 + 低通平滑摆角（杜绝 dt 抖动引起的提灯手高频抽搐）
      const safeDt = Math.max(0.012, Math.min(0.05, dt || 0.016));
      const ease = 1 - Math.exp(-safeDt * 11.0);
      const prevX = lanternProp.position.x;
      const curX = THREE.MathUtils.lerp(prevX, lanternTargetX, ease);
      const curZ = THREE.MathUtils.lerp(lanternProp.position.z, lanternTargetZ, ease);
      const curY = THREE.MathUtils.lerp(lanternProp.position.y, samplePageArchY(curX) + lanternTargetLift, ease);
      lanternProp.position.set(curX, curY, curZ);
      const instVx = THREE.MathUtils.clamp((curX - prevX) / safeDt, -5.0, 5.0);
      smoothedLanternVx = THREE.MathUtils.lerp(smoothedLanternVx, instVx, 1 - Math.exp(-safeDt * 7.5));
      lanternProp.rotation.z = THREE.MathUtils.lerp(
        lanternProp.rotation.z,
        THREE.MathUtils.clamp(-smoothedLanternVx * 0.022, -0.11, 0.11),
        1 - Math.exp(-safeDt * 8.0)
      );
      lanternLight.position.set(curX, curY + 0.96, curZ);
      lPropHalo.material.opacity = (lanternUV ? 0.54 : 0.40) + Math.sin(t * 2.1) * 0.05;
      if (doorSpillMat) {
        doorSpillMat.opacity = 0.84 + Math.sin(t * 1.45) * 0.06;
      }

      let stateChanged = false;
      if (lanternUV) {
        for (let i = 0; i < 3; i++) {
          if (revealed[i]) continue;
          if (i > 0 && !revealed[i - 1]) continue;
          if (Math.hypot(lanternUV.x - lineCenters[i].x, lanternUV.y - lineCenters[i].y) < 0.22) {
            const prevB = Math.floor((lineAccum[i] / 0.8) * 20);
            lineAccum[i] = Math.min(0.8, lineAccum[i] + safeDt);
            if (Math.floor((lineAccum[i] / 0.8) * 20) !== prevB) stateChanged = true;
            if (lineAccum[i] >= 0.8) {
              revealed[i] = true;
              stateChanged = true;
              callbacks.onLineRevealed?.(i, revealed.every(Boolean));
            }
          }
        }
        const td = Math.hypot(lanternUV.x - teddyCenter.x, lanternUV.y - teddyCenter.y);
        if (td < 0.18 && !teddyLit) {
          teddyLit = true;
          stateChanged = true;
          if (!isReopen && !earTwitched) {
            earTwitched = true;
            earTwitchTime = 0.65;
          }
          callbacks.onTeddyLit?.();
        }
      }

      if (earTwitchTime > 0) {
        earTwitchTime = Math.max(0, earTwitchTime - safeDt);
        looseEarPivot.rotation.z = Math.sin((0.65 - earTwitchTime) * 14) * (teddyCut ? 0.12 : 0.35) * (earTwitchTime / 0.65);
      } else {
        looseEarPivot.rotation.z = 0;
      }

      // 节流同步叠字与光斑（仅状态推进或光斑位移 > 0.004 且间隔 >= 28ms 时刷新，杜绝无意义全帧重绘）
      if (lanternUV) {
        const uvMoved = Math.hypot(lanternUV.x - lastSyncUvX, lanternUV.y - lastSyncUvY) > 0.004;
        const timeReady = (t - lastSyncTime) >= 0.028 || lastSyncTime < 0;
        if (stateChanged || (uvMoved && timeReady)) {
          lastSyncUvX = lanternUV.x;
          lastSyncUvY = lanternUV.y;
          lastSyncTime = t;
          callbacks.onTypographySync?.({
            revealedLines: [...revealed],
            lineProgress: lineAccum.map((v) => v / 0.8),
            teddyLit,
            lanternUV,
            allRevealed: revealed.every(Boolean),
          });
        }
      }
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 第五开页 · 最后一行（层叠低饱和绿紫极光 + 圣诞树 + 纯白人形纸框 + 5 物件插槽）
// ═══════════════════════════════════════════════════════════════════════════════
export function buildSpread5LastLine({ paper, textures, cutouts }) {
  const root = new THREE.Group();
  root.name = 'page_spread5';

  const popGroup = new THREE.Group();
  root.add(popGroup);

  const hinges = [];
  function addPop(obj, { x = 0, z = 0, yaw = 0, delay = 0, size = 0.6 } = {}) {
    const sp = new FlapSpring({ size });
    const h = hinge(obj, { at: new THREE.Vector3(x, samplePageArchY(x) + 0.012, z), yaw, open: 0, size, delay, spring: sp });
    popGroup.add(h.group);
    hinges.push(h);
    return h;
  }

  const auroraCut = makeLedgerImageCard(cutouts, 's6_aurora_sky_mtns', { height: 2.98, paper, thickness: 0.072, maxPx: 820, rim: 0 });
  const auroraExtraGreen = makeLedgerImageCard(cutouts, 'env_aurora_ribbon_extra', {
    height: 1.44, paper, thickness: 0.032, transparent: true, opacity: 0.84, depthWrite: false, castShadow: false,
    emissive: '#6cc8a8', emissiveIntensity: 0.24, rim: 0,
  });
  const auroraExtraViolet = makeLedgerImageCard(cutouts, 'env_aurora_ribbon_extra', {
    height: 1.24, paper, thickness: 0.028, flipX: true, transparent: true, opacity: 0.72, depthWrite: false, castShadow: false,
    emissive: '#9480c4', emissiveIntensity: 0.22, rim: 0,
  });
  const treeCut = makeLedgerImageCard(cutouts, 's6_xmas_tree', { height: 2.78, paper, thickness: 0.062, rim: 0 });
  const outlineCut = makeLedgerImageCard(cutouts, 's6_human_outline', { height: 2.15, paper, thickness: 0.082, rim: 0 });

  // ── 左页丰满化装饰（100% 保护左页 3 行手写字区 z ∈ [-1.35, +0.35] & x ∈ [-4.75, -1.05]）──
  // 1) 左页靠书脊内缘：立体撕纸阶梯边 + 压干红莓松针书签（自然衔接左页账面与右页立体雪谷）
  const tornEdgePatch = makeCurvedGroundPatch(cutouts, 'env_p6_torn_ledger_edge', {
    width: 1.44, depth: 3.85, x: -0.34, z: -0.18, yOffset: 0.028, renderOrder: 2,
  });
  if (tornEdgePatch) root.add(tornEdgePatch);

  // 书脊下端垂出一截酒红丝带书签尾（精准衔接 env_p6_torn_ledger_edge 自带丝带下端，浑然一体）
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, samplePageArchY(-0.46) + 0.026, 1.48),
    new THREE.Vector3(-0.44, samplePageArchY(-0.44) + 0.028, 2.28),
    new THREE.Vector3(-0.34, samplePageArchY(-0.34) + 0.024, 3.06),
    new THREE.Vector3(-0.20, -0.08, 3.68),
  ]);
  const ribbonMat = matteMat('#6f1b24', { doubleSide: true });
  const ribbonTail = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 18, 0.036, 6, false), ribbonMat);
  ribbonTail.scale.set(1.5, 0.24, 1);
  ribbonTail.castShadow = true;
  root.add(ribbonTail);

  // 2) 左页左下外角：复古沾墨蘸水笔 + 玻璃墨水瓶（z ∈ [+0.62, +2.78]，彻底避开上方 3 行手写字）
  const quillInkPatch = makeCurvedGroundPatch(cutouts, 'env_p6_quill_inkwell_snow', {
    width: 2.12, x: -3.72, z: 1.72, yOffset: 0.032, yaw: 0.08, renderOrder: 2,
  });
  if (quillInkPatch) root.add(quillInkPatch);

  // 3) 左页左上 2700K 暖黄台灯斜射柔光晕与专属暖灯（冷暖呼应且严控不过曝、保左页第一行清晰）
  const leftLampDecal = makeGroundWarmDecal(5.4, 0xffcc7c, 0.12);
  leftLampDecal.position.set(-3.15, samplePageArchY(-3.15) + 0.045, -1.25);
  const leftLampLight = new THREE.PointLight('#ffc876', 0.85, 7.2, 1.7);
  leftLampLight.position.set(-4.35, 2.55, -1.75);
  root.add(leftLampDecal, leftLampLight);

  // ── 右页后景：放大铺满星夜双层极光雪山 + 18 颗极细微闪米白纸星点 ──
  const auroraGroup = new THREE.Group();
  let auroraGreenNode = null;
  let auroraVioletNode = null;
  const starGeo = new THREE.BufferGeometry();
  const starCount = 18;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = 0.45 + ((i * 1.73) % 4.45);
    starPos[i * 3 + 1] = 1.92 + ((i * 0.59) % 1.48);
    starPos[i * 3 + 2] = -2.02 + ((i % 4) * 0.14);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    map: getGlowTexture(),
    color: '#fff6e0',
    size: 0.16,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  auroraGroup.add(starPoints);

  if (auroraCut) {
    auroraCut.position.set(2.62, samplePageArchY(2.62) + 0.015, -2.22);
    const aurHalo = makeSoftGlowHalo(4.8, 0x86c6ad, 0.22);
    aurHalo.position.set(2.62, 2.18, -1.98);
    auroraGroup.add(auroraCut, aurHalo);
    if (auroraExtraGreen) {
      auroraExtraGreen.position.set(2.55, samplePageArchY(2.55) + 1.46, -1.96);
      auroraGreenNode = auroraExtraGreen;
      auroraGroup.add(auroraExtraGreen);
    }
    if (auroraExtraViolet) {
      auroraExtraViolet.position.set(2.85, samplePageArchY(2.85) + 1.18, -1.72);
      auroraVioletNode = auroraExtraViolet;
      auroraGroup.add(auroraExtraViolet);
    }
    addPop(auroraGroup, { x: 0, z: 0, delay: 0.12, size: 0.72 });
  } else {
    addPop(buildCutoutCard([[-2.4, 0], [-2.4, 3.1], [2.4, 3.1], [2.4, 0]], paper, { base: '#344c6e', seed: 501 }), { x: 2.55, z: -2.25, delay: 0.05, size: 0.72 });
    const auroraGreen = buildCutoutCard([[-2.7, 2.0], [-1.3, 2.85], [0.4, 2.45], [2.2, 2.95], [2.6, 2.35], [2.6, 1.88], [0.4, 1.98], [-1.3, 2.25], [-2.7, 1.62]], paper, { base: '#6ca68a', accent: '#93c4a6', seed: 505 });
    const auroraViolet = buildCutoutCard([[-1.8, 1.65], [0.2, 2.15], [2.3, 2.35], [2.5, 1.85], [0.2, 1.72], [-1.8, 1.32]], paper, { base: '#8779ad', accent: '#a99bc9', seed: 506 });
    auroraGreen.position.set(2.4, 0.1, -2.02);
    auroraViolet.position.set(2.5, 0.05, -1.86);
    auroraGroup.add(auroraGreen, auroraViolet);
    addPop(auroraGroup, { x: 0, z: 0, delay: 0.15, size: 0.7 });
    addPop(buildCutoutCard([[-2.5, 0], [-1.6, 1.95], [-0.4, 1.25], [0.9, 2.05], [2.3, 1.4], [2.5, 0]], paper, { base: '#58718c', accent: '#edf3f8', seed: 511 }), { x: 2.55, z: -1.42, delay: 0.22, size: 0.65 });
  }

  // 右页 2 层错落雪丘 + 微缩压角小雪松（不挡圣诞树与人形框）+ 两侧雪石灌木
  const rSnowHillBack = makeLedgerImageCard(cutouts, 'env_snow_hill_wide', { height: 1.24, paper, thickness: 0.052, rim: 0 });
  if (rSnowHillBack) addPop(rSnowHillBack, { x: 2.36, z: -1.44, delay: 0.16, size: 0.54 });
  const rSnowHillMid = makeLedgerImageCard(cutouts, 'env_snow_hill_wide', { height: 1.02, paper, thickness: 0.050, flipX: true, rim: 0 });
  if (rSnowHillMid) addPop(rSnowHillMid, { x: 3.28, z: -0.96, delay: 0.20, size: 0.50 });

  const rCornerPineL = makeLedgerImageCard(cutouts, 'env_fg_pine_corner', { height: 1.24, paper, thickness: 0.048, rim: 0 });
  const rCornerPineR = makeLedgerImageCard(cutouts, 'env_fg_pine_corner', { height: 1.48, paper, thickness: 0.052, flipX: true, rim: 0 });
  if (rCornerPineL) addPop(rCornerPineL, { x: 0.58, z: -1.16, yaw: 0.16, delay: 0.22, size: 0.44 });
  if (rCornerPineR) addPop(rCornerPineR, { x: 4.74, z: -0.58, yaw: -0.18, delay: 0.24, size: 0.46 });

  const rShrubL = makeLedgerImageCard(cutouts, 'env_snow_shrubs_rocks', { height: 0.74, paper, thickness: 0.046, rim: 0 });
  const rShrubR = makeLedgerImageCard(cutouts, 'env_snow_shrubs_rocks', { height: 0.78, paper, thickness: 0.046, flipX: true, rim: 0 });
  if (rShrubL) addPop(rShrubL, { x: 0.76, z: -0.22, yaw: 0.10, delay: 0.25, size: 0.40 });
  if (rShrubR) addPop(rShrubR, { x: 4.48, z: 0.08, yaw: -0.12, delay: 0.26, size: 0.40 });

  // 人形框脚下起伏雪坡插槽底座（贴合书页拱度，z ∈ [-0.40, +1.52]，严守 z > +1.68 清晰露出右页大字）
  const moundPatch = makeCurvedGroundPatch(cutouts, 'env_snow_mound_slots', {
    width: 4.32, depth: 1.92, x: 2.66, z: 0.56, yOffset: 0.025, renderOrder: 1,
  });
  if (moundPatch) {
    popGroup.add(moundPatch);
  }

  // 圣诞树 + 暖金星光光晕 + 翻页结局多挂的一盏暖灯
  const treeGroup = new THREE.Group();
  if (treeCut) {
    treeGroup.add(treeCut);
  } else {
    treeGroup.add(buildCutoutCard(pinePts(1.95, 2.55), paper, {
      base: '#45715c', accent: '#638f76', seed: 515,
      drawDetail(P) {
        [[-0.28, 0.65, '#8f2d36'], [0.26, 0.82, '#e5a752'], [-0.15, 1.25, '#e5a752'], [0.2, 1.48, '#8f2d36'], [0, 2.32, '#f0d89d']].forEach(([dx, dy, c]) => {
          P.layer([[dx - 0.09, dy - 0.09], [dx + 0.09, dy - 0.09], [dx + 0.09, dy + 0.09], [dx - 0.09, dy + 0.09]], c, { shadow: 0.4, lip: 0.45 });
        });
      },
    }));
  }
  const starHalo = makeSoftGlowHalo(1.15, 0xffe08a, 0.56);
  starHalo.position.set(0, treeCut ? 2.52 : 2.38, 0.16);
  treeGroup.add(starHalo);

  const extraLamp = new THREE.Group();
  extraLamp.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshBasicMaterial({ color: '#ffd580' })));
  extraLamp.add(makeSoftGlowHalo(1.1, 0xffd076, 0.62));
  extraLamp.position.set(0.32, 1.25, 0.22);
  extraLamp.visible = false;
  treeGroup.add(extraLamp);
  addPop(treeGroup, { x: 1.42, z: -0.78, delay: 0.28, size: 0.62 });

  // 树下纯白空白的人形轮廓纸框（描名后内部显现名字笔迹）
  const outlineGroup = new THREE.Group();
  if (outlineCut) {
    outlineGroup.add(outlineCut);
  } else {
    const framePts = [[-0.78, 0], [-0.72, 0.85], [-0.46, 1.15], [-0.36, 1.45], [-0.28, 1.72], [0, 1.88], [0.28, 1.72], [0.36, 1.45], [0.46, 1.15], [0.72, 0.85], [0.78, 0]];
    outlineGroup.add(buildCutoutCard(framePts, paper, { base: '#f4eee2', thickness: 0.09, seed: 521 }));
  }
  const sigCanvas = document.createElement('canvas');
  sigCanvas.width = 256; sigCanvas.height = 320;
  const sigTex = new THREE.CanvasTexture(sigCanvas);
  sigTex.colorSpace = THREE.SRGBColorSpace;
  const sigPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.38), new THREE.MeshBasicMaterial({ map: sigTex, transparent: true }));
  sigPlane.position.set(0, outlineCut ? 1.04 : 0.86, 0.056);
  outlineGroup.add(sigPlane);
  const outlineHinge = addPop(outlineGroup, { x: 2.88, z: -0.15, delay: 0.36, size: 0.56 });

  // 5 个雪坡插槽摆件（精准落位在 env_snow_mound_slots 起伏雪坡上，全贴合 samplePageArchY）
  const slotAnchors = {
    wish_tag: [0.94, 0.038, 0.82],
    polaroid: [4.16, 0.038, 0.56],
    pinecone: [2.42, 0.038, 1.12],
    postcard: [1.54, 0.038, 1.32],
    snowball_confetti: [3.56, 0.038, 1.22],
  };
  const slotCutKeys = {
    wish_tag: ['s6_river_lantern', 0.66],
    polaroid: ['s6_polaroid', 0.82],
    pinecone: ['s6_pinecone', 0.60],
    postcard: ['s6_postcard', 0.58],
    snowball_confetti: ['s6_snowball', 0.56],
  };
  const itemColors = { wish_tag: '#e5a752', polaroid: '#efe8da', pinecone: '#6e4e34', postcard: '#d8c5a3', snowball_confetti: '#dce5ee' };
  const slotMeshes = {};

  Object.entries(slotAnchors).forEach(([id, [sx, sy, sz]]) => {
    const baseY = samplePageArchY(sx) + sy;
    if (!moundPatch) {
      addShadowMesh(popGroup, new THREE.BoxGeometry(0.56, 0.025, 0.14), matteMat('#b9ad97'), [sx, baseY, sz]);
    }
    const g = new THREE.Group();
    g.position.set(sx, baseY + 0.008, sz);
    const [ck, ch] = slotCutKeys[id];
    const cut = makeLedgerImageCard(cutouts, ck, { height: ch, paper, thickness: 0.048, rim: 0 });
    if (cut) {
      g.add(cut);
      if (id === 'wish_tag') {
        const rh = makeSoftGlowHalo(1.15, 0xffd178, 0.52);
        rh.position.set(0, ch * 0.52, 0.14);
        const rd = makeGroundWarmDecal(1.6, 0xffc068, 0.25);
        g.add(rh, rd);
      }
    } else if (id === 'wish_tag') {
      addShadowMesh(g, new THREE.BoxGeometry(0.32, 0.42, 0.32), matteMat('#4d3927'), [0, 0.21, 0]);
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.34), new THREE.MeshBasicMaterial({ color: '#ffd37c' })));
    } else if (id === 'polaroid') {
      addShadowMesh(g, new THREE.BoxGeometry(0.62, 0.74, 0.05), matteMat('#f3ecde'), [0, 0.38, 0], [0, -0.22, -0.06]);
      addShadowMesh(g, new THREE.BoxGeometry(0.50, 0.48, 0.06), matteMat('#3c5269'), [0, 0.44, 0], [0, -0.22, -0.06]);
    } else if (id === 'pinecone') {
      addShadowMesh(g, new THREE.ConeGeometry(0.22, 0.48, 7), matteMat(itemColors[id]), [0, 0.24, 0]);
    } else if (id === 'postcard') {
      addShadowMesh(g, new THREE.BoxGeometry(0.68, 0.48, 0.04), matteMat(itemColors[id]), [0, 0.24, 0], [0, 0.18, 0]);
    } else {
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.24, 1), matteMat(itemColors[id]), [0, 0.22, 0]);
    }
    g.scale.setScalar(cut ? 1.18 : 1.32);
    g.visible = false;
    popGroup.add(g);
    slotMeshes[id] = g;
  });

  const newSnowCard = buildCutoutCard([[-4.8, 0], [-2.2, 0.85], [0.5, 0.65], [3.2, 0.92], [4.8, 0]], paper, { base: '#e5ecf2', seed: 535 });
  const newSnowHinge = hinge(newSnowCard, { at: new THREE.Vector3(0, 0.04, 1.95), open: 0, size: 0.45 });
  newSnowHinge.group.visible = false;
  popGroup.add(newSnowHinge.group);

  // 诗意特效 3：流星汇星带、新月带径向斥力场沉入深靛河水（翻入即温柔显现，落笔签名 / 20s 陪伴 / 轻点夜空可重播完整序列，合书平滑淡隐）
  const starsMoonFX = createStarsMoonRiverFX({ samplePageArchY });
  root.add(starsMoonFX.group);
  const skyHitPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 3.1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  );
  // 置于远山雪丘与极光之前（z = -0.55），覆盖整个右页夜空区，避免被前景山体遮挡射线命中
  skyHitPlane.position.set(2.45, 2.35, -0.55);
  tagInteractive(skyHitPlane, { type: 'night_sky', pageIndex: 5 });
  root.add(skyHitPlane);

  let flattenMode = null;
  let flattenProgress = 0;

  function drawSignature(signed) {
    const ctx = sigCanvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 320);
    if (!signed) { sigTex.needsUpdate = true; return; }
    ctx.strokeStyle = '#33251b';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(64, 178);
    ctx.bezierCurveTo(84, 152, 108, 198, 128, 168);
    ctx.bezierCurveTo(146, 146, 166, 192, 192, 164);
    ctx.stroke();
    ctx.font = '26px "STKaiti", "KaiTi", Georgia, serif';
    ctx.fillStyle = '#2d2118';
    ctx.textAlign = 'center';
    ctx.fillText('埃利亚斯', 128, 142);
    sigTex.needsUpdate = true;
  }

  return {
    root,
    onEnter(placedItems = [], signed = false) {
      flattenMode = null;
      flattenProgress = 0;
      auroraGroup.visible = true;
      extraLamp.visible = false;
      newSnowHinge.reset(0);
      newSnowHinge.group.visible = false;
      starsMoonFX.reset();
      starsMoonFX.trigger();
      hinges.forEach((h) => { h.reset(0); h.set(1, h.delay); });
      this.syncPlaced(placedItems);
      drawSignature(signed);
    },
    syncPlaced(placedItems = []) {
      Object.entries(slotMeshes).forEach(([id, mesh]) => { mesh.visible = placedItems.includes(id); });
    },
    setSigned(signed) { drawSignature(signed); },
    triggerStarsMoon() { starsMoonFX.trigger(); },
    fadeOutStarsMoon() { starsMoonFX.fadeOutForClose(); },
    getFxStats: () => starsMoonFX.getStats(),
    playEndingAnimation(choice) {
      flattenMode = choice;
      flattenProgress = 0;
      if (choice === 'close') {
        auroraGroup.visible = false;
        starsMoonFX.fadeOutForClose();
        hinges.forEach((h) => { if (h !== outlineHinge) h.set(0.08, 0); });
      } else if (choice === 'turn_page') {
        extraLamp.visible = true;
        newSnowHinge.group.visible = true;
        newSnowHinge.set(1, 0);
      }
    },
    getProgress: () => 0,
    update(dt, t) {
      hinges.forEach((h) => h.update(dt));
      newSnowHinge.update(dt);
      starsMoonFX.update(dt, t);
      starHalo.material.opacity = 0.50 + Math.sin(t * 1.8) * 0.06;
      if (auroraGreenNode) {
        auroraGreenNode.position.y = samplePageArchY(2.55) + 1.74 + Math.sin(t * 0.72) * 0.045;
      }
      if (auroraVioletNode) {
        auroraVioletNode.position.y = samplePageArchY(2.85) + 1.38 + Math.sin(t * 0.88 + 1.7) * 0.04;
      }
      starMat.opacity = 0.62 + Math.sin(t * 1.9) * 0.14;
      if (flattenMode) flattenProgress = Math.min(1, flattenProgress + dt * 0.65);
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 封底（手工粗麻锁线书脊 + 半合灰布夹着 16 层错落剪纸睡谷山脊 + 窗台晨光微尘 + 微卷女儿纸条）
// ═══════════════════════════════════════════════════════════════════════════════
export function buildBackCoverScene({ textures, noteLines }) {
  const root = new THREE.Group();
  root.name = 'page_back_cover';

  const clothMat = matteMat('#9e978d', {
    map: textures.grey_cloth_cover_albedo,
    normalMap: textures.grey_cloth_cover_normal,
    normalScale: 0.50,
  });
  const insetPaperMat = matteMat('#e2d6be', {
    map: textures.ledger_page_cream_albedo,
    normalMap: textures.ledger_page_cream_normal,
    normalScale: 0.34,
  });
  const linenCordMat = matteMat('#c5b293');

  const book = new THREE.Group();
  book.rotation.y = -0.26;
  book.position.set(-0.25, 0.0, 0.18);
  book.scale.setScalar(1.16);
  root.add(book);

  // 底部灰布厚硬壳
  addShadowMesh(book, new THREE.BoxGeometry(6.92, 0.14, 5.52), clothMat, [0, 0.07, 0]);

  // 16 层错落锯齿剪纸睡谷山脊与微拱书页（前缘露出起伏水彩雪山与松林剖面，告别硬板纸箱感）
  const valleyPalette = [
    '#dfd4be', '#c7d3dc', '#7c96a8', '#466173', '#2e4756', '#5c788b',
    '#b8c7d2', '#e5dac4', '#8ba3b4', '#3c5566', '#678294', '#d4c9b2',
    '#9bb1c0', '#314957', '#cfd8df', '#eae0cc',
  ];
  function buildMountainSliceGeo(seedIdx, width = 6.56, depth = 5.18) {
    const s = new THREE.Shape();
    const hw = width * 0.5;
    const hd = depth * 0.5;
    // 后缘与左右直边，前缘（面向镜头 +Z 侧）裁成起伏剪纸山谷脊线
    s.moveTo(-hw, -hd);
    s.lineTo(hw, -hd);
    s.lineTo(hw, hd - 0.18);
    const segs = 22;
    for (let k = segs; k >= 0; k--) {
      const u = k / segs;
      const x = -hw + u * width;
      const valleyDip = Math.sin(u * Math.PI) * 0.36; // 中央山谷凹进、两侧山峰探出
      const ridgeWave = Math.sin(u * 13.0 + seedIdx * 1.45) * 0.12
        + Math.cos(u * 23.0 - seedIdx * 2.1) * 0.065;
      const edgeZ = hd - valleyDip + ridgeWave - (seedIdx % 3) * 0.05;
      s.lineTo(x, edgeZ);
    }
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.042, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    return geo;
  }

  for (let i = 0; i < 16; i++) {
    const sliceGeo = buildMountainSliceGeo(i);
    const sliceMat = matteMat(valleyPalette[i % valleyPalette.length], {
      normalMap: textures.ledger_page_cream_normal,
      normalScale: 0.30,
    });
    const m = addShadowMesh(
      book,
      sliceGeo,
      sliceMat,
      [0.06 + ((i % 3) - 1) * 0.02, 0.17 + i * 0.066, 0.04 + (i % 2) * 0.02],
      [0.015 * (i / 15), 0, Math.sin(i * 0.85) * 0.008]
    );
    m.receiveShadow = true;
  }

  // 外露手工粗麻锁线弧形书脊（4 组交叉麻绳缝迹）
  const spineBlock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 5.52, 18, 1, false, Math.PI * 0.5, Math.PI),
    clothMat
  );
  spineBlock.rotation.x = Math.PI / 2;
  spineBlock.position.set(-3.36, 0.69, 0);
  spineBlock.scale.set(0.45, 1.0, 1.0);
  spineBlock.castShadow = true;
  spineBlock.receiveShadow = true;
  book.add(spineBlock);

  for (let k = -2; k <= 2; k++) {
    const zPos = k * 0.96;
    const stitchBand = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 6, 16, Math.PI), linenCordMat);
    stitchBand.rotation.y = Math.PI * 0.5;
    stitchBand.scale.set(1.0, 1.0, 0.48);
    stitchBand.position.set(-3.36, 0.69, zPos);
    book.add(stitchBand);
    // 交叉手缝粗麻线
    if (k < 2) {
      const crossCurve = new THREE.LineCurve3(
        new THREE.Vector3(-3.65, 0.52, zPos),
        new THREE.Vector3(-3.66, 0.88, zPos + 0.96)
      );
      book.add(new THREE.Mesh(new THREE.TubeGeometry(crossCurve, 4, 0.014, 5, false), linenCordMat));
    }
  }

  // 半合微掀上封壳（夹着睡谷剖面，带有手工压凹旧麻纸面框）
  const topPivot = new THREE.Group();
  topPivot.position.set(-3.36, 1.28, 0);
  topPivot.rotation.z = 0.092;
  addShadowMesh(topPivot, new THREE.BoxGeometry(6.92, 0.14, 5.52), clothMat, [3.46, 0, 0]);
  // 顶面压凹旧棉纸镶板（呼应手工缝装典藏感）
  addShadowMesh(topPivot, new THREE.BoxGeometry(5.65, 0.022, 4.55), insetPaperMat, [3.55, 0.074, 0]);
  // 垂出的深红绒布书签带尾
  const bookmarkRibbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.018, 1.15),
    matteMat('#7b2229', { doubleSide: true })
  );
  bookmarkRibbon.position.set(1.65, -1.18, 3.02);
  bookmarkRibbon.rotation.y = -0.18;
  topPivot.add(bookmarkRibbon);

  // 女儿留下的微卷手写便条（纯正向微翘曲面 + 羽化柔影，彻底零穿模）
  const noteTex = createBackCoverNoteTexture(noteLines, { maxAnisotropy: 16 });
  const noteGeo = new THREE.PlaneGeometry(3.08, 1.98, 14, 10);
  const np = noteGeo.attributes.position;
  for (let i = 0; i < np.count; i++) {
    const nx = np.getX(i);
    const ny = np.getY(i);
    const u = (nx + 1.54) / 3.08; // 0..1 left -> right
    const v = (0.99 - ny) / 1.98; // 0..1 top -> bottom
    // 严格非负微翘：纸边柔和浮起、右下角优雅微卷，绝不下凹穿入书壳
    const curl = Math.pow(Math.max(0, u * 0.85 + v * 0.45 - 0.35), 2.0) * 0.24;
    const arch = Math.sin(u * Math.PI) * 0.018 + Math.sin(v * Math.PI) * 0.012;
    np.setZ(i, curl + arch);
  }
  noteGeo.computeVertexNormals();
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128; shCanvas.height = 96;
  const sg = shCanvas.getContext('2d');
  const sGrad = sg.createRadialGradient(64, 48, 18, 64, 48, 62);
  sGrad.addColorStop(0, 'rgba(38, 24, 14, 0.34)');
  sGrad.addColorStop(0.72, 'rgba(38, 24, 14, 0.16)');
  sGrad.addColorStop(1, 'rgba(38, 24, 14, 0)');
  sg.fillStyle = sGrad;
  sg.fillRect(0, 0, 128, 96);
  const noteShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.38, 2.26),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false })
  );
  noteShadow.rotation.set(-Math.PI / 2, 0, 0.06);
  noteShadow.position.set(3.60, 0.092, -0.09);
  const noteFlap = new THREE.Mesh(
    noteGeo,
    new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.94, metalness: 0, side: THREE.DoubleSide })
  );
  noteFlap.rotation.set(-Math.PI / 2, 0, 0.06);
  noteFlap.position.set(3.56, 0.118, -0.14);
  noteFlap.castShadow = true;
  noteFlap.receiveShadow = true;
  topPivot.add(noteShadow, noteFlap);
  book.add(topPivot);

  // 右侧斜切窗台清晨暖金日光光池与柔和光束
  const morningDecal = makeGroundWarmDecal(9.8, 0xffd99c, 0.26);
  morningDecal.position.set(3.6, 0.03, 0.55);
  const sunShaftHalo = makeSoftGlowHalo(6.2, 0xffe2a8, 0.28);
  sunShaftHalo.position.set(4.8, 1.95, -0.65);
  root.add(morningDecal, sunShaftHalo);

  // 清晨斜光里的浮游暖金微尘
  const dustGeo = new THREE.BufferGeometry();
  const dustCount = 56;
  const pos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    pos[i * 3] = 0.2 + Math.random() * 5.6;
    pos[i * 3 + 1] = 0.35 + Math.random() * 3.0;
    pos[i * 3 + 2] = -2.2 + Math.random() * 4.6;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      map: getGlowTexture(),
      color: '#ffe3a8',
      size: 0.16,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  root.add(dust);

  return {
    root,
    isClosedCover: true,
    onEnter(showNote = true) {
      noteFlap.visible = !!showNote;
      noteShadow.visible = !!showNote;
    },
    setProgress() {},
    getProgress: () => 1,
    update(dt, t) {
      sunShaftHalo.material.opacity = 0.24 + Math.sin(t * 1.1) * 0.04;
      const p = dustGeo.attributes.position;
      for (let i = 0; i < dustCount; i++) {
        p.setY(i, p.getY(i) + Math.sin(t * 0.7 + i) * dt * 0.055);
        p.setX(i, p.getX(i) - dt * 0.035);
        if (p.getX(i) < -1.2) p.setX(i, 5.4);
      }
      p.needsUpdate = true;
    },
  };
}
