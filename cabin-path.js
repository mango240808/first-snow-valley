import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

/**
 * 木桥岸头 → 木屋门廊前阶的林间蜿蜒雪径小路（全贴地 0 悬空 + 低 Draw Call 合批）
 * 包含：
 * 1. 柔和蓝白踩实雪径带（沿地形微浮 2.4cm，边缘羽化自然融入山谷积雪）
 * 2. 38 块错落嵌入雪中的冰川粗凿青石踏步石（InstancedMesh）
 * 3. 弯道原木护桩（带雪帽）+ 垂坠麻绳
 * 4. 桥头木质双箭指路牌（← 暖炉木屋 / 星云圣诞岛 →）+ 微风摇曳铜风铃
 * 5. 4 盏低矮锻铁暖光雪径柱灯（自动注册 volumetricPass 体积光锥与 CSM 阴影）
 */

function makePathAlphaTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.50, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.82, 'rgba(255,255,255,0.68)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // 细微雪辙噪点
  for (let i = 0; i < 650; i++) {
    const x = 18 + Math.random() * 92;
    const y = Math.random() * 128;
    ctx.fillStyle = i % 2 ? 'rgba(200,220,245,0.16)' : 'rgba(130,160,198,0.12)';
    ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

function makeSignboardTexture(text, arrow = 'left') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  // 做旧深松木底纹
  ctx.fillStyle = '#4a311f';
  ctx.fillRect(0, 0, 512, 128);
  for (let y = 0; y < 128; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(28,16,8,0.22)' : 'rgba(116,80,48,0.14)';
    ctx.fillRect(0, y, 512, 3);
  }
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#f8ecd4';
  ctx.font = 'bold 42px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = arrow === 'left' ? `←  ${text}` : `${text}  →`;
  ctx.fillText(label, 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function computeCabinPathControl2D(bridgeStart, cabinRootPos, cabinDoorWorld) {
  const frontDir = new THREE.Vector2(
    cabinDoorWorld.x - cabinRootPos.x,
    cabinDoorWorld.z - cabinRootPos.z,
  );
  if (frontDir.lengthSq() < 1e-4) frontDir.set(1, 0);
  frontDir.normalize();
  const cabinEntry = new THREE.Vector2(
    cabinDoorWorld.x + frontDir.x * 3.55,
    cabinDoorWorld.z + frontDir.y * 3.55,
  );
  const start2 = new THREE.Vector2(bridgeStart.x, bridgeStart.z);
  const dVec = cabinEntry.clone().sub(start2);
  const perp = new THREE.Vector2(-dVec.y, dVec.x).normalize();
  const ctrl2D = [
    start2.clone(),
    start2.clone().lerp(cabinEntry, 0.24).addScaledVector(perp, 2.2),
    start2.clone().lerp(cabinEntry, 0.56).addScaledVector(perp, -2.8),
    start2.clone().lerp(cabinEntry, 0.84).addScaledVector(perp, -0.8),
    cabinEntry.clone(),
  ];
  return { frontDir, cabinEntry, start2, ctrl2D };
}

export function buildBridgeToCabinPath({
  scene,
  bridgeStart,
  cabinRootPos,
  cabinDoorWorld,
  sampleGround,
  pbrSuite = null,
  csm = null,
  volumetricPass = null,
  heroAssets = null,
}) {
  const root = new THREE.Group();
  root.name = 'bridge-to-cabin-path';
  scene.add(root);

  // 复用共享 S 弯控制点函数，确保小路与主场景植被距离场严丝合缝
  const { frontDir, cabinEntry, start2, ctrl2D } = computeCabinPathControl2D(
    bridgeStart,
    cabinRootPos,
    cabinDoorWorld,
  );

  const ctrl3D = ctrl2D.map((p) => new THREE.Vector3(p.x, sampleGround(p.x, p.y), p.y));
  const curve = new THREE.CatmullRomCurve3(ctrl3D, false, 'catmullrom', 0.45);
  const totalLen = curve.getLength();

  // ── 1. 踩实微蓝雪径带（紧贴地形 + 羽化透明边缘）──
  const SEGS = Math.max(48, Math.round(totalLen * 1.4));
  const PATH_HALF_W = 1.28;
  const rPos = [];
  const rUv = [];
  const rIdx = [];
  const _pt = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= SEGS; i++) {
    const u = i / SEGS;
    curve.getPointAt(u, _pt);
    curve.getTangentAt(u, _tan).setY(0).normalize();
    _right.crossVectors(_up, _tan).normalize();
    const wMod = PATH_HALF_W * (0.94 + 0.12 * Math.sin(u * Math.PI * 5.0));
    for (let j = 0; j < 2; j++) {
      const side = j === 0 ? -1 : 1;
      const vx = _pt.x + _right.x * side * wMod;
      const vz = _pt.z + _right.z * side * wMod;
      const vy = sampleGround(vx, vz) + 0.028;
      rPos.push(vx, vy, vz);
      rUv.push(j, u * (totalLen / 3.2));
    }
    if (i < SEGS) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      rIdx.push(a, c, b, b, c, d);
    }
  }
  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
  ribbonGeo.setIndex(rIdx);
  ribbonGeo.computeVertexNormals();

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xc5daf0,
    roughness: 0.68,
    metalness: 0.02,
    alphaMap: makePathAlphaTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  if (csm) {
    try { csm.setupMaterial(ribbonMat); } catch (_) {}
  }
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.receiveShadow = true;
  ribbonMesh.renderOrder = 1;
  root.add(ribbonMesh);

  // ── 2. Instanced 冰川粗凿青石踏步石 + 路缘护桩（Round 22 P2 升级为 3A `cabin_path_kit.glb` InstancedMesh 双容器热切换）──
  const pathKitProcGroup = new THREE.Group();
  pathKitProcGroup.name = 'cabin-path-kit-procedural';
  const pathKitGlbGroup = new THREE.Group();
  pathKitGlbGroup.name = 'cabin-path-kit-glb';
  pathKitGlbGroup.visible = false;
  root.add(pathKitProcGroup, pathKitGlbGroup);

  const stoneCount = Math.max(24, Math.min(54, Math.round(totalLen / 1.48)));
  const baseStoneGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.12, 7, 1);
  // 给踏步石增加手工凿面不规则棱角
  const spAttr = baseStoneGeo.attributes.position;
  for (let i = 0; i < spAttr.count; i++) {
    const sx = spAttr.getX(i), sy = spAttr.getY(i), sz = spAttr.getZ(i);
    const ang = Math.atan2(sz, sx);
    const jag = 0.88 + 0.20 * Math.sin(ang * 3.0 + 0.7) + 0.08 * Math.cos(ang * 5.0);
    spAttr.setXYZ(i, sx * jag, sy, sz * jag * 0.84);
  }
  baseStoneGeo.computeVertexNormals();

  const rockPBR = pbrSuite?.rock ? pbrSuite.rock.cloneWithRepeat(1.4, 1.4) : null;
  const stoneMat = new THREE.MeshStandardMaterial({
    map: rockPBR ? rockPBR.albedo : null,
    normalMap: rockPBR ? rockPBR.normal_gl : null,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: rockPBR ? rockPBR.orm : null,
    color: rockPBR ? 0xaab6c4 : 0x5c6672,
    roughness: 0.88,
    metalness: 0.04,
  });
  if (csm) {
    try { csm.setupMaterial(stoneMat); } catch (_) {}
  }

  const stones = new THREE.InstancedMesh(baseStoneGeo, stoneMat, stoneCount);
  stones.castShadow = true;
  stones.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eu = new THREE.Euler();
  const vPos = new THREE.Vector3();
  const vScl = new THREE.Vector3();
  let seed = 20261212;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const stoneMatricesA = [];
  const stoneMatricesB = [];
  for (let i = 0; i < stoneCount; i++) {
    const u = 0.03 + (i / (stoneCount - 1)) * 0.94;
    curve.getPointAt(u, _pt);
    curve.getTangentAt(u, _tan).setY(0).normalize();
    _right.crossVectors(_up, _tan).normalize();
    const zig = (i % 2 === 0 ? -1 : 1) * (0.16 + rnd() * 0.20);
    const sx = _pt.x + _right.x * zig;
    const sz = _pt.z + _right.z * zig;
    const sy = sampleGround(sx, sz);
    const hdx = sampleGround(sx + 0.35, sz) - sampleGround(sx - 0.35, sz);
    const hdz = sampleGround(sx, sz + 0.35) - sampleGround(sx, sz - 0.35);
    vPos.set(sx, sy + 0.015, sz);
    eu.set(
      Math.atan2(hdz, 0.7) * 0.75 + (rnd() - 0.5) * 0.06,
      Math.atan2(_tan.x, _tan.z) + (rnd() - 0.5) * 0.55,
      -Math.atan2(hdx, 0.7) * 0.75 + (rnd() - 0.5) * 0.06,
    );
    q.setFromEuler(eu);
    vScl.set(0.85 + rnd() * 0.42, 0.85 + rnd() * 0.30, 0.78 + rnd() * 0.38);
    m4.compose(vPos, q, vScl);
    stones.setMatrixAt(i, m4);
    if (i % 2 === 0) stoneMatricesA.push(m4.clone());
    else stoneMatricesB.push(m4.clone());
  }
  stones.instanceMatrix.needsUpdate = true;
  stones.computeBoundingBox();
  pathKitProcGroup.add(stones);

  // ── 3. 合批：路缘风化原木护桩 + 垂坠麻绳 + 4 盏锻铁雪径柱灯 ──
  const woodGeos = [];
  const postProcWoodGeos = [];
  const postProcSnowGeos = [];
  const ironGeos = [];
  const snowGeos = [];
  const ropeGeos = [];
  const pushG = (arr, geo, px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    q.setFromEuler(eu.set(rx, ry, rz));
    m4.compose(vPos.set(px, py, pz), q, vScl.set(sx, sy, sz));
    g.applyMatrix4(m4);
    arr.push(g);
  };

  // 沿小路两侧布置风化原木矮桩与麻绳
  const postU = [0.10, 0.24, 0.38, 0.52, 0.66, 0.80, 0.92];
  const prevTop = { '-1': null, '1': null };
  const postMatrices = [];
  for (let idx = 0; idx < postU.length; idx++) {
    const u = postU[idx];
    curve.getPointAt(u, _pt);
    curve.getTangentAt(u, _tan).setY(0).normalize();
    _right.crossVectors(_up, _tan).normalize();
    for (const side of [-1, 1]) {
      const px = _pt.x + _right.x * side * 1.48;
      const pz = _pt.z + _right.z * side * 1.48;
      const py = sampleGround(px, pz);
      const h = 0.86 + (idx % 2) * 0.08;
      const tiltX = (rnd() - 0.5) * 0.04;
      const tiltZ = (rnd() - 0.5) * 0.04;
      pushG(postProcWoodGeos, new THREE.CylinderGeometry(0.058, 0.072, h, 8), px, py + h * 0.5 - 0.06, pz, tiltX, 0, tiltZ);
      pushG(postProcSnowGeos, new THREE.SphereGeometry(0.085, 7, 5), px, py + h - 0.04, pz, 0, 0, 0, 1.15, 0.45, 1.15);
      // 记录 3A PathPost_Oak 实例矩阵（铁环朝向小路切线方向方便牵麻绳）
      const postYaw = Math.atan2(_tan.x, _tan.z) + (side > 0 ? 0 : Math.PI);
      q.setFromEuler(eu.set(tiltX, postYaw, tiltZ));
      vPos.set(px, py, pz);
      vScl.set(1.0, h / 0.90, 1.0);
      postMatrices.push(new THREE.Matrix4().compose(vPos, q, vScl));

      const topPt = new THREE.Vector3(px, py + h - 0.16, pz);
      // 每隔一段牵一条自然垂坠麻绳
      if (prevTop[side] && idx % 2 === 1) {
        const mid = prevTop[side].clone().lerp(topPt, 0.5);
        mid.y -= 0.20;
        const rCurve = new THREE.CatmullRomCurve3([prevTop[side], mid, topPt]);
        pushG(ropeGeos, new THREE.TubeGeometry(rCurve, 10, 0.014, 5, false), 0, 0, 0);
      }
      prevTop[side] = topPt;
    }
  }

  // 挂载 3A `cabin_path_kit.glb`（PathStone_A / PathStone_B / PathPost_Oak InstancedMesh 合批）
  const mountCabinPathKit = (glbRoot) => {
    if (!glbRoot) return;
    pathKitGlbGroup.clear();
    const buildInstancedPart = (partName, matrices, castShadow = true) => {
      if (!matrices.length) return;
      const node = glbRoot.getObjectByName(partName);
      if (!node) return;
      const subMeshes = [];
      node.traverse((c) => {
        if (c.isMesh && c.geometry) subMeshes.push(c);
      });
      for (const sm of subMeshes) {
        const im = new THREE.InstancedMesh(sm.geometry, sm.material, matrices.length);
        im.name = `inst_${partName}_${sm.name || 'mesh'}`;
        im.castShadow = castShadow && sm.castShadow;
        im.receiveShadow = true;
        for (let i = 0; i < matrices.length; i++) im.setMatrixAt(i, matrices[i]);
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingBox();
        im.computeBoundingSphere();
        pathKitGlbGroup.add(im);
      }
    };
    buildInstancedPart('PathStone_A', stoneMatricesA, true);
    buildInstancedPart('PathStone_B', stoneMatricesB, true);
    buildInstancedPart('PathPost_Oak', postMatrices, true);
  };
  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('cabin_path_kit', {
      proceduralGroup: pathKitProcGroup,
      glbGroup: pathKitGlbGroup,
      attachRoot: false,
      onLoaded: (r) => mountCabinPathKit(r),
    });
  }

  // 4 盏雪径暖光柱灯（优先复用全谷 P0 北欧铸铁雕花路灯 InstancedMesh 合批：3 Draw Calls 搞定全部 4 盏！）
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe4aa,
    emissive: 0xffa43c,
    emissiveIntensity: 2.2,
    roughness: 0.26,
    transparent: true,
    opacity: 0.80,
  });
  const lanternFilMat = new THREE.MeshBasicMaterial({ color: 0xffebb8 });
  const trailLanternPositions = [];
  const lanternUs = [0.16, 0.42, 0.68, 0.88];
  const lampKit = heroAssets?.getNordicLampKit?.();
  const useGlbTrailLamp = !!(lampKit && lampKit.bodyGeo && lampKit.bodyMat);
  const trailLampScale = 0.78;
  const lanOff = lampKit?.lanternLocalOffset || [0.56, 2.42, 0.0];

  let trailBodyInst = null;
  let trailGlassInst = null;
  let trailFilInst = null;
  if (useGlbTrailLamp) {
    trailBodyInst = new THREE.InstancedMesh(lampKit.bodyGeo, lampKit.bodyMat, lanternUs.length);
    trailBodyInst.name = 'trail-nordic-lamps-bodies';
    trailBodyInst.castShadow = true;
    trailBodyInst.receiveShadow = true;
    root.add(trailBodyInst);
    if (lampKit.glassGeo) {
      trailGlassInst = new THREE.InstancedMesh(lampKit.glassGeo, lanternGlassMat, lanternUs.length);
      trailGlassInst.name = 'trail-nordic-lamps-glass';
      trailGlassInst.castShadow = false;
      trailGlassInst.receiveShadow = false;
      root.add(trailGlassInst);
    }
    if (lampKit.filamentGeo) {
      trailFilInst = new THREE.InstancedMesh(lampKit.filamentGeo, lanternFilMat, lanternUs.length);
      trailFilInst.name = 'trail-nordic-lamps-filament';
      trailFilInst.castShadow = false;
      trailFilInst.receiveShadow = false;
      root.add(trailFilInst);
    }
  }

  lanternUs.forEach((u, idx) => {
    curve.getPointAt(u, _pt);
    curve.getTangentAt(u, _tan).setY(0).normalize();
    _right.crossVectors(_up, _tan).normalize();
    const side = idx % 2 === 0 ? 1 : -1;
    const lx = _pt.x + _right.x * side * 1.56;
    const lz = _pt.z + _right.z * side * 1.56;
    const ly = sampleGround(lx, lz);
    let armX, armZ, lampY;

    if (useGlbTrailLamp) {
      // 令路灯卷草悬臂（局部 +X）严格朝向雪径中心内侧
      const inX = -_right.x * side;
      const inZ = -_right.z * side;
      const lampYaw = Math.atan2(-inZ, inX);
      q.setFromEuler(eu.set(0, lampYaw, 0));
      m4.compose(vPos.set(lx, ly - 0.02, lz), q, vScl.setScalar(trailLampScale));
      trailBodyInst.setMatrixAt(idx, m4);
      if (trailGlassInst) trailGlassInst.setMatrixAt(idx, m4);
      if (trailFilInst) trailFilInst.setMatrixAt(idx, m4);

      armX = lx + inX * (lanOff[0] * trailLampScale);
      armZ = lz + inZ * (lanOff[0] * trailLampScale);
      lampY = ly - 0.02 + lanOff[1] * trailLampScale;
    } else {
      const poleH = 1.65;
      pushG(woodGeos, new THREE.CylinderGeometry(0.065, 0.085, poleH, 8), lx, ly + poleH * 0.5 - 0.05, lz);
      pushG(ironGeos, new THREE.BoxGeometry(0.18, 0.08, 0.18), lx, ly + 0.03, lz);
      // 锻铁斜挑灯臂指向小路内侧
      armX = lx - _right.x * side * 0.26;
      armZ = lz - _right.z * side * 0.26;
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, ly + poleH - 0.06, lz),
        new THREE.Vector3((lx + armX) * 0.5, ly + poleH + 0.14, (lz + armZ) * 0.5),
        new THREE.Vector3(armX, ly + poleH - 0.02, armZ),
      ]);
      pushG(ironGeos, new THREE.TubeGeometry(armCurve, 8, 0.015, 6, false), 0, 0, 0);
      lampY = ly + poleH - 0.18;
      pushG(ironGeos, new THREE.ConeGeometry(0.14, 0.11, 6), armX, lampY + 0.15, armZ);
      pushG(snowGeos, new THREE.SphereGeometry(0.095, 7, 5), armX, lampY + 0.20, armZ, 0, 0, 0, 1.1, 0.42, 1.1);
      pushG(ironGeos, new THREE.CylinderGeometry(0.075, 0.095, 0.05, 6), armX, lampY - 0.12, armZ);

      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.19, 8), lanternGlassMat);
      glass.position.set(armX, lampY, armZ);
      root.add(glass);
    }

    const pl = new THREE.PointLight(0xffac52, 5.2, 14, 1.5);
    pl.position.set(armX, lampY, armZ);
    root.add(pl);
    trailLanternPositions.push(new THREE.Vector3(armX, lampY, armZ));

    if (volumetricPass && typeof volumetricPass.addOutdoorLightCone === 'function') {
      volumetricPass.addOutdoorLightCone({
        worldPos: new THREE.Vector3(armX, lampY, armZ),
        height: useGlbTrailLamp ? 2.45 : 2.1,
        topRadius: 0.14,
        bottomRadius: 1.38,
        color: 0xffb868,
        intensity: 0.24,
        softRadius: 0.85,
      });
    }
  });
  if (useGlbTrailLamp) {
    trailBodyInst.instanceMatrix.needsUpdate = true;
    trailBodyInst.computeBoundingBox();
    trailBodyInst.computeBoundingSphere();
    if (trailGlassInst) { trailGlassInst.instanceMatrix.needsUpdate = true; trailGlassInst.computeBoundingBox(); trailGlassInst.computeBoundingSphere(); }
    if (trailFilInst) { trailFilInst.instanceMatrix.needsUpdate = true; trailFilInst.computeBoundingBox(); trailFilInst.computeBoundingSphere(); }
  }

  // ── 4. 桥头木质双箭指路牌（← 暖炉木屋 / 星云圣诞岛 →）+ 微风摇曳铜风铃 ──
  curve.getPointAt(0.08, _pt);
  curve.getTangentAt(0.08, _tan).setY(0).normalize();
  _right.crossVectors(_up, _tan).normalize();
  const signX = _pt.x - _right.x * 1.72;
  const signZ = _pt.z - _right.z * 1.72;
  const signY = sampleGround(signX, signZ);
  const signYaw = Math.atan2(_tan.x, _tan.z) + Math.PI * 0.5;

  const signGroup = new THREE.Group();
  signGroup.name = 'nordic-trail-signpost';
  signGroup.position.set(signX, signY, signZ);
  signGroup.rotation.y = signYaw;

  const signProc = new THREE.Group();
  signProc.name = 'signpost-procedural';
  const signGlb = new THREE.Group();
  signGlb.name = 'signpost-glb';
  signGlb.visible = false;
  signGroup.add(signProc, signGlb);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x4c3422, roughness: 0.86 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b056, roughness: 0.28, metalness: 0.88 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6f0fa, roughness: 0.86 });
  if (csm) {
    for (const m of [postMat, brassMat, snowMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 2.38, 10), postMat);
  sPost.position.y = 1.14;
  sPost.castShadow = true;
  sPost.receiveShadow = true;
  signProc.add(sPost);
  const sCap = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), snowMat);
  sCap.scale.set(1.2, 0.45, 1.2);
  sCap.position.y = 2.34;
  signProc.add(sCap);

  const boardCabinMat = new THREE.MeshStandardMaterial({ map: makeSignboardTexture('暖炉木屋', 'left'), roughness: 0.74 });
  const boardIslandMat = new THREE.MeshStandardMaterial({ map: makeSignboardTexture('星云圣诞岛', 'right'), roughness: 0.74 });
  if (csm) {
    try { csm.setupMaterial(boardCabinMat); csm.setupMaterial(boardIslandMat); } catch (_) {}
  }
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.036), [postMat, postMat, postMat, postMat, boardCabinMat, boardCabinMat]);
  b1.position.set(-0.22, 1.98, 0.07);
  b1.rotation.y = 0.14;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.036), [postMat, postMat, postMat, postMat, boardIslandMat, boardIslandMat]);
  b2.position.set(0.24, 1.66, -0.07);
  b2.rotation.y = -0.18;
  b2.castShadow = true;
  signProc.add(b1, b2);

  // 挂在指路牌下的铜风铃（随风微摇，P2 Hero GLB 完整保留摆动与风铃音效）
  const chimePivot = new THREE.Group();
  chimePivot.name = 'signpost-chime-pivot';
  chimePivot.position.set(-0.56, 1.84, 0.12);
  const chimeProc = new THREE.Group();
  chimeProc.name = 'signpost-chime-procedural';
  const chimeGlb = new THREE.Group();
  chimeGlb.name = 'signpost-chime-glb';
  chimeGlb.visible = false;
  const bellCap = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.075, 10), brassMat);
  bellCap.position.y = -0.06;
  const bellClapper = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), brassMat);
  bellClapper.position.y = -0.14;
  chimeProc.add(bellCap, bellClapper);
  chimePivot.add(chimeProc, chimeGlb);
  signGroup.add(chimePivot);

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('trail_signpost', {
      attachRoot: false,
      onLoaded: (glbRoot) => {
        const bodyPart = glbRoot.getObjectByName('Signpost_Body');
        const chimePart = glbRoot.getObjectByName('Signpost_Chime');
        if (bodyPart) {
          signGlb.clear();
          const bClone = bodyPart.clone(true);
          bClone.position.set(0, 0, 0);
          signGlb.add(bClone);
        }
        if (chimePart) {
          chimeGlb.clear();
          const cClone = chimePart.clone(true);
          cClone.position.set(0, 0, 0);
          chimeGlb.add(cClone);
        }
      },
      onModeChange: (mode) => {
        const useGlb = mode === 'glb';
        signProc.visible = !useGlb;
        chimeProc.visible = !useGlb;
        signGlb.visible = useGlb;
        chimeGlb.visible = useGlb;
      },
    });
  }
  root.add(signGroup);

  // 合批输出静态几何
  const addMerged = (geos, mat, cast = true, targetGroup = root) => {
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    if (csm) {
      try { csm.setupMaterial(mat); } catch (_) {}
    }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    targetGroup.add(mesh);
  };

  addMerged(postProcWoodGeos, new THREE.MeshStandardMaterial({ color: 0x523925, roughness: 0.88 }), true, pathKitProcGroup);
  addMerged(postProcSnowGeos, new THREE.MeshStandardMaterial({ color: 0xe8f1fa, roughness: 0.88 }), false, pathKitProcGroup);
  addMerged(woodGeos, new THREE.MeshStandardMaterial({ color: 0x523925, roughness: 0.88 }), true);
  addMerged(ironGeos, new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.44, metalness: 0.86 }), true);
  addMerged(snowGeos, new THREE.MeshStandardMaterial({ color: 0xe8f1fa, roughness: 0.88 }), false);
  addMerged(ropeGeos, new THREE.MeshStandardMaterial({ color: 0x8f7450, roughness: 0.94 }), false);

  let lastChimeAt = 0;
  let chimeCount = 0;
  function playWindChimeAudio(strength = 1.0) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window.__chimeAudioCtx) window.__chimeAudioCtx = new AC();
      const ctx = window.__chimeAudioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const freqs = [1174.66, 1396.91, 1760.0, 2093.0];
      const count = strength > 1.2 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const f = freqs[(chimeCount + i) % freqs.length] * (0.99 + Math.random() * 0.02);
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.0006, t0);
        g.gain.linearRampToValueAtTime(Math.min(0.055, 0.032 * strength), t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 1.15);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 1.2);
      }
      chimeCount += 1;
    } catch (_) {}
  }

  return {
    root,
    curve,
    signPos: new THREE.Vector3(signX, signY, signZ),
    totalLen: +totalLen.toFixed(1),
    stoneCount,
    lanternCount: trailLanternPositions.length,
    ringWindChime: (strength = 1.0) => {
      playWindChimeAudio(strength);
      return chimeCount;
    },
    getChimeCount: () => chimeCount,
    update(elapsed, windStrength = 1.0, playerPos = null, indoor = false) {
      const nearSign = !!(playerPos && !indoor && Math.hypot(playerPos.x - signX, playerPos.z - signZ) < 4.8);
      const boost = nearSign ? 1.45 : 1.0;
      const sway = Math.sin(elapsed * 2.6) * 0.10 * Math.min(2.4, (0.55 + windStrength * 0.45) * boost);
      chimePivot.rotation.z = sway;
      chimePivot.rotation.x = Math.cos(elapsed * 2.1) * 0.05 * boost;
      if (!indoor && (nearSign || windStrength > 1.35)) {
        const minGap = nearSign ? 3.2 : 7.5;
        if (elapsed - lastChimeAt > minGap) {
          lastChimeAt = elapsed;
          playWindChimeAudio(nearSign ? 1.15 : windStrength * 0.75);
        }
      }
    },
  };
}
