import * as THREE from "three";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";
import { createChristmasInterior } from "./christmas/index.js?v=20261225r56b1";

// First Snow Cabin — exterior GLB (with procedural fallback) + Christmas interior,
// placed onto the glacial-valley heightfield. Personal study.

export function buildCabin({ THREE, scene, U, CAM, site, sample, model, camera, renderer, pbrSuite = null, csm = null, iblSystem = null, heroAssets = null, lowSpec = false, deferPorchWoodPBR = false, onIndoorReady = null }) {
  let _porchWoodWarmed = false;
  let _porchWoodWarmPromise = null;
  let _ensurePorchWoodPBRSyncImpl = null;
  let _warmPorchWoodPBRImpl = null;
  let x = site.x;
  let z = site.z;
  let groundY = sample(x, z);
  const slope = (px, pz) => {
    const e = 3;
    return Math.hypot(
      (sample(px + e, pz) - sample(px - e, pz)) / (2 * e),
      (sample(px, pz + e) - sample(px, pz - e)) / (2 * e),
    );
  };
  if (groundY < 0.2 || groundY > 9 || slope(x, z) > 0.14) {
    let best = null;
    for (let tx = -115; tx <= 35; tx += 2) {
      for (let tz = 35; tz <= 132; tz += 2) {
        const y = sample(tx, tz);
        if (y > 0.35 && y < 9 && slope(tx, tz) < 0.13 && Math.hypot(tx - CAM.x, tz - CAM.z) > 26) {
          const d = Math.hypot(tx - x, tz - z);
          if (!best || d < best.d) {
            best = { x: tx, z: tz, y, d };
          }
        }
      }
    }
    if (best) {
      x = best.x;
      z = best.z;
      groundY = best.y;
    }
  }

  const root = new THREE.Group();
  root.name = "FirstSnowCabin";
  root.position.set(x, groundY, z);
  root.rotation.y = Math.atan2(CAM.x - x, CAM.z - z);
  scene.add(root);

  const W = 6, H = 2.6, D = 4.5;
  const floorYLocal = 0.52;
  const R55_CABIN_UNIFIED = !(typeof window !== "undefined" && /[?&]r55=0(?:&|$)/.test(window.location.search || ""));
  const isR55Cabin = !!(R55_CABIN_UNIFIED && model?.scene && model.scene.getObjectByName("Ext_Hyper3D_PorchLantern"));

  const woodExt = new THREE.MeshStandardMaterial({ color: 0x4d2f1c, roughness: 0.92 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x241309, roughness: 0.9 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xdbe6ef, roughness: 0.98, emissive: 0x162438, emissiveIntensity: 0.06 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x40464f, roughness: 1, flatShading: true });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: 0x6e3d1c,
    emissive: 0xffa23f,
    emissiveIntensity: 3.6,
    roughness: 0.35,
  });

  // 旧程序化内饰已完全由圣诞室内替换，仅保留空占位组兼容外部探针（B3 清理：移除 52 个冗余 mesh 与 4 盏残留灯）
  const interior = new THREE.Group();
  interior.name = "cabin-interior";
  interior.visible = false;
  root.add(interior);

  // ── exterior shell ────────────────────────────────────────────────────────
  const exteriorShell = new THREE.Group();
  exteriorShell.name = "cabin-exterior-shell";
  root.add(exteriorShell);

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.4, D + 0.5), stoneMat);
  foundation.position.y = 0.2;
  exteriorShell.add(foundation);

  function wallPart(w, h, px, py, pz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), woodExt);
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    exteriorShell.add(m);
    return m;
  }

  // side walls
  wallPart(D, H, -W / 2, H / 2 + floorYLocal, 0);
  wallPart(D, H, W / 2, H / 2 + floorYLocal, 0);
  // back wall
  wallPart(W, H, 0, H / 2 + floorYLocal, -D / 2);
  // front wall: door hole + two window holes
  wallPart(1.02, H, -2.89, H / 2 + floorYLocal, D / 2);
  wallPart(1.02, H, 2.89, H / 2 + floorYLocal, D / 2);
  wallPart(0.2, H, -0.62, H / 2 + floorYLocal, D / 2);
  wallPart(0.2, H, 0.62, H / 2 + floorYLocal, D / 2);
  wallPart(6, 0.77, 0, H + floorYLocal - 0.385, D / 2);
  wallPart(2.88, 0.9, -1.96, 0.45 + floorYLocal, D / 2);
  wallPart(2.88, 0.9, 1.96, 0.45 + floorYLocal, D / 2);

  // warm window panes on the exterior front
  [-1.55, 1.55].forEach((wx) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), windowGlow);
    pane.position.set(wx, 1.62 + floorYLocal, D / 2 + 0.115);
    exteriorShell.add(pane);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.3, 0.06), woodDark);
    crossV.position.set(wx, 1.62 + floorYLocal, D / 2 + 0.13);
    exteriorShell.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.06), woodDark);
    crossH.position.set(wx, 1.62 + floorYLocal, D / 2 + 0.13);
    exteriorShell.add(crossH);
  });

  // gable roof
  [-0.62, 0.62].forEach((angle, i) => {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, 0.3, D / 2 + 0.3), woodDark);
    roof.position.set(0, H + floorYLocal + 0.42, i === 0 ? -D / 4 - 0.05 : D / 4 + 0.05);
    roof.rotation.x = angle;
    roof.castShadow = true;
    exteriorShell.add(roof);
    const snow = new THREE.Mesh(new THREE.BoxGeometry(W + 1.0, 0.28, D / 2 + 0.36), snowMat);
    snow.position.set(0, H + floorYLocal + 0.62, i === 0 ? -D / 4 - 0.05 : D / 4 + 0.05);
    snow.rotation.x = angle;
    exteriorShell.add(snow);
  });

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), stoneMat);
  chimney.position.set(2.05, H + floorYLocal + 0.7, -0.9);
  chimney.castShadow = true;
  exteriorShell.add(chimney);

  // Round 44: 有机多频风吹雪坡（替代硬椭圆 SphereGeometry 球体雪包，自然沿墙根贴地蔓延无硬缝）
  const buildOrganicDriftGeo = (sx, sy, sz, seed) => {
    const g = new THREE.PlaneGeometry(sx * 2.1, sz * 2.1, 20, 16);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const nx = x / (sx * 1.05);
      const nz = z / (sz * 1.05);
      const r2 = nx * nx + nz * nz;
      const dome = Math.max(0, 1.0 - r2);
      const smoothDome = dome * dome * (3.0 - 2.0 * dome);
      const ripple = 1.0 + 0.18 * Math.sin(nx * 4.2 + seed) * Math.cos(nz * 3.7 - seed) + 0.08 * Math.cos(nx * 7.8 + nz * 5.4);
      // 边缘沉入地面 2cm 杜绝悬浮黑缝，坡顶柔和起伏
      const y = smoothDome > 0.002 ? (sy * 1.15 * smoothDome * ripple - 0.02) : -0.025;
      pos.setY(i, y);
    }
    g.computeVertexNormals();
    return g;
  };
  const driftDefs = [
    [-2.8, 0.02, 2.25, 2.35, 0.34, 0.95, 0.7],
    [2.9,  0.02, 2.15, 2.55, 0.36, 1.05, 2.1],
    [0.0,  0.02, -2.65, 2.15, 0.32, 0.88, 3.8],
  ];
  driftDefs.forEach(([dx, dy, dz, sx, sy, sz, sd]) => {
    const drift = new THREE.Mesh(buildOrganicDriftGeo(sx, sy, sz, sd), snowMat);
    drift.position.set(dx, dy, dz);
    drift.castShadow = true;
    drift.receiveShadow = true;
    exteriorShell.add(drift);
  });

  // exterior door (swings open)
  const exteriorDoor = new THREE.Group();
  exteriorDoor.position.set(0, floorYLocal, D / 2 + 0.12);
  root.add(exteriorDoor);
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.5, 0, 0);
  exteriorDoor.add(doorPivot);
  const doorBoard = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.07), woodDark);
  doorBoard.position.set(-0.5, 1.05, 0);
  doorPivot.add(doorBoard);
  const doorHandle = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xd3a76c, metalness: 0.5, roughness: 0.3 }),
  );
  doorHandle.position.set(-0.86, 1.05, 0.06);
  doorPivot.add(doorHandle);

  // 专用室外木屋大门射线碰撞盒（零绘制开销、无论 GLB 或程序化外观均可被 3D 点击精准命中进屋）
  const doorHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 2.45, 0.72),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
  );
  doorHitMesh.name = "cabin-door-hitbox";
  doorHitMesh.position.set(0, floorYLocal + 1.18, isR55Cabin ? 3.35 : 3.05);
  doorHitMesh.userData.noBatch = true;
  root.add(doorHitMesh);

  // ── 北欧复古锻铁雪夜路灯（Lathe+Tube+六角镂空灯笼+顶雪帽+小冰凌+体积光锥+雪面暖光池）──
  const lanterns = [];
  const pathLampLights = [];
  const lampFilamentMats = [];
  const lampGlassMats = [];
  const lampHaloUniforms = [];
  const lampPoolMats = [];

  const lampIronMat = new THREE.MeshPhysicalMaterial({
    color: 0x242930, roughness: 0.28, metalness: 0.92, clearcoat: 0.28, clearcoatRoughness: 0.22, envMapIntensity: 2.15,
  });
  const lampBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99c4e, roughness: 0.22, metalness: 0.94, clearcoat: 0.35, clearcoatRoughness: 0.18, envMapIntensity: 2.25,
  });
  const lampStoneBaseMat = new THREE.MeshStandardMaterial({ color: 0x454b54, roughness: 0.92, metalness: 0.04 });
  const lampSnowCapMat = new THREE.MeshStandardMaterial({ color: 0xe2ecf6, roughness: 0.92, metalness: 0.0 });
  const lampIcicleMat = new THREE.MeshPhysicalMaterial({
    color: 0xebf8ff, emissive: 0x3b5878, emissiveIntensity: 0.35, roughness: 0.08, metalness: 0.04, transparent: true, opacity: 0.88, clearcoat: 1.0,
  });

  // 自定义柔和球形体积雪雾光晕着色器（完全对称环绕灯笼，无斜切错位感，严控亮度不炸 Bloom）
  const LAMP_HALO_VERT = /* glsl */`
    varying vec3 vN;
    varying vec3 vV;
    void main(){
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
      vV = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const LAMP_HALO_FRAG = /* glsl */`
    precision highp float;
    varying vec3 vN;
    varying vec3 vV;
    uniform float uIntensity;
    void main(){
      float ndv = max(dot(normalize(vN), normalize(vV)), 0.0);
      float glow = pow(ndv, 2.8);
      float a = glow * 0.42 * uIntensity;
      if (a < 0.004) discard;
      vec3 col = mix(vec3(1.0, 0.56, 0.18), vec3(1.45, 0.98, 0.52), glow);
      gl_FragColor = vec4(col, a);
    }
  `;

  // Round 44: 雪地暖光投射贴花纹理（提前羽化归零高斯柔边，彻底消除雪地矩形/硬圆斑块边缘）
  const poolCanvas = document.createElement("canvas");
  poolCanvas.width = 128; poolCanvas.height = 128;
  const pCtx = poolCanvas.getContext("2d");
  const pGrad = pCtx.createRadialGradient(64, 64, 2, 64, 64, 58);
  pGrad.addColorStop(0.0,  "rgba(255, 188, 104, 0.48)");
  pGrad.addColorStop(0.32, "rgba(255, 154, 72, 0.22)");
  pGrad.addColorStop(0.66, "rgba(255, 128, 48, 0.05)");
  pGrad.addColorStop(0.90, "rgba(255, 118, 40, 0.0)");
  pGrad.addColorStop(1.0,  "rgba(255, 118, 40, 0.0)");
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  poolTex.colorSpace = THREE.SRGBColorSpace;

  // 收集门廊提灯与雪径路灯局部锚点，供 Phase 5 深度感知体积光锥绑定
  const volumetricLightAnchors = [
    isR55Cabin
      ? { localPos: new THREE.Vector3(0.98, 2.46, 3.44), height: 2.35, topRadius: 0.14, bottomRadius: 1.32, intensity: 0.52, kind: "porch" }
      : { localPos: new THREE.Vector3(0.96, 2.08, 3.72), height: 2.35, topRadius: 0.16, bottomRadius: 1.38, intensity: 0.68, kind: "porch" },
  ];

  const lampPosts = isR55Cabin
    ? [
        { lx: 3.05, lz: 7.15, yaw: -0.42, hasLight: true },
        { lx: -2.85, lz: 9.25, yaw: 0.42, hasLight: true },
        { lx: 2.85, lz: 12.20, yaw: -0.25, hasLight: false },
        { lx: 3.95, lz: 16.50, yaw: -0.45, hasLight: false },
      ]
    : [
        { lx: 1.85, lz: 5.1, yaw: -0.35, hasLight: true },
        { lx: -2.55, lz: 8.4, yaw: 0.42, hasLight: true },
        { lx: 2.75, lz: 11.6, yaw: -0.25, hasLight: false },
        { lx: 3.95, lz: 16.2, yaw: -0.45, hasLight: false },
      ];

  // 合并所有 4 盏路灯的同材质静态几何（极低 Draw Call）
  const lampStaticBuckets = new Map();
  const pushLampGeo = (mat, geo, mat4) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    }
    g.applyMatrix4(mat4);
    let list = lampStaticBuckets.get(mat);
    if (!list) { list = []; lampStaticBuckets.set(mat, list); }
    list.push(g);
  };

  root.updateMatrixWorld(true);
  const invRootForLamps = root.matrixWorld.clone().invert();
  const tmpM4 = new THREE.Matrix4();
  const tmpObj = new THREE.Object3D();

  // 预生成可复用的精细路灯部件几何
  const postProfile = [
    new THREE.Vector2(0.115, 0.16),
    new THREE.Vector2(0.088, 0.36),
    new THREE.Vector2(0.068, 0.44),
    new THREE.Vector2(0.056, 1.32),
    new THREE.Vector2(0.074, 1.38),
    new THREE.Vector2(0.052, 1.44),
    new THREE.Vector2(0.044, 2.48),
    new THREE.Vector2(0.064, 2.56),
    new THREE.Vector2(0.036, 2.64),
  ];
  const postLatheGeo = new THREE.LatheGeometry(postProfile, 10);
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.52, 0),
    new THREE.Vector3(0.14, 2.84, 0),
    new THREE.Vector3(0.42, 2.94, 0),
    new THREE.Vector3(0.56, 2.74, 0),
  ]);
  const armTubeGeo = new THREE.TubeGeometry(armCurve, 18, 0.022, 7, false);
  const scrollCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.03, 2.18, 0),
    new THREE.Vector3(0.24, 2.38, 0),
    new THREE.Vector3(0.32, 2.62, 0),
    new THREE.Vector3(0.18, 2.68, 0),
  ]);
  const scrollTubeGeo = new THREE.TubeGeometry(scrollCurve, 14, 0.013, 6, false);
  const baseOctGeo = new THREE.CylinderGeometry(0.18, 0.23, 0.24, 8);
  const snowFootGeo = new THREE.CylinderGeometry(0.22, 0.36, 0.12, 10);
  const capTier1Geo = new THREE.CylinderGeometry(0.12, 0.24, 0.12, 6);
  const capTier2Geo = new THREE.ConeGeometry(0.13, 0.14, 6);
  const botCapGeo = new THREE.CylinderGeometry(0.13, 0.07, 0.08, 6);
  const snowCapGeo = new THREE.SphereGeometry(0.20, 10, 7);
  snowCapGeo.scale(1.12, 0.42, 1.12);
  const armSnowGeo = new THREE.SphereGeometry(0.12, 8, 6);
  armSnowGeo.scale(1.8, 0.36, 0.65);
  const strutGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.32, 5);
  const miniIcicleGeo = new THREE.ConeGeometry(0.017, 0.20, 6);
  miniIcicleGeo.rotateX(Math.PI);

  const lampKit = heroAssets?.getNordicLampKit?.();
  const useGlbStreetLamp = !!(lampKit && lampKit.bodyGeo && lampKit.bodyMat);

  // 合批 4 盏路灯的所有静态锻铁/石座/雪帽/冰凌几何（优先 P0 Blender 铸铁雕花路灯 3 次 InstancedMesh 合批！）
  const lampStaticGroup = new THREE.Group();
  lampStaticGroup.name = "nordic-street-lamps-batched";

  let glbBodyInst = null;
  let glbGlassInst = null;
  let glbFilInst = null;
  let sharedHaloInst = null;
  let sharedPoolInst = null;
  if (useGlbStreetLamp) {
    glbBodyInst = new THREE.InstancedMesh(lampKit.bodyGeo, lampKit.bodyMat, lampPosts.length);
    glbBodyInst.name = "nordic-street-lamp-glb-bodies";
    glbBodyInst.castShadow = true;
    glbBodyInst.receiveShadow = true;
    lampStaticGroup.add(glbBodyInst);

    const sharedGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: 0xffa442,
      emissiveIntensity: 1.65,
      roughness: 0.30,
      transparent: true,
      opacity: 0.78,
    });
    lampGlassMats.push(sharedGlassMat);
    if (lampKit.glassGeo) {
      glbGlassInst = new THREE.InstancedMesh(lampKit.glassGeo, sharedGlassMat, lampPosts.length);
      glbGlassInst.name = "nordic-street-lamp-glb-glass";
      glbGlassInst.castShadow = false;
      glbGlassInst.receiveShadow = false;
      lampStaticGroup.add(glbGlassInst);
    }

    const sharedFilMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0 });
    lampFilamentMats.push(sharedFilMat);
    if (lampKit.filamentGeo) {
      glbFilInst = new THREE.InstancedMesh(lampKit.filamentGeo, sharedFilMat, lampPosts.length);
      glbFilInst.name = "nordic-street-lamp-glb-filament";
      glbFilInst.castShadow = false;
      glbFilInst.receiveShadow = false;
      lampStaticGroup.add(glbFilInst);
    }

    // 4 盏路灯共用 1 个体积雪雾光晕 InstancedMesh + 1 个雪面暖光池 InstancedMesh（8 Draw Calls -> 2）
    const sharedHaloU = { uIntensity: { value: 1.0 } };
    lampHaloUniforms.push(sharedHaloU);
    const sharedHaloMat = new THREE.ShaderMaterial({
      uniforms: sharedHaloU,
      vertexShader: LAMP_HALO_VERT,
      fragmentShader: LAMP_HALO_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    sharedHaloInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.46, 16, 12), sharedHaloMat, lampPosts.length);
    sharedHaloInst.name = "nordic-street-lamp-halos";
    sharedHaloInst.userData.noRefr = true;
    lampStaticGroup.add(sharedHaloInst);

    const sharedPoolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    lampPoolMats.push(sharedPoolMat);
    const poolGeo = new THREE.PlaneGeometry(3.8, 3.8);
    poolGeo.rotateX(-Math.PI / 2);
    sharedPoolInst = new THREE.InstancedMesh(poolGeo, sharedPoolMat, lampPosts.length);
    sharedPoolInst.name = "nordic-street-lamp-pools";
    sharedPoolInst.userData.noRefr = true;
    lampStaticGroup.add(sharedPoolInst);
  }

  const lanOff = lampKit?.lanternLocalOffset || [0.56, 2.42, 0.0];
  lampPosts.forEach(({ lx, lz, yaw, hasLight }, lampIdx) => {
    // 精确采样世界地形高度，确保每一盏路灯底座 100% 严密贴地（0 悬空、0 掩埋）
    const wp = root.localToWorld(new THREE.Vector3(lx, 0, lz));
    const gy = sample(wp.x, wp.z);
    const localY = new THREE.Vector3(wp.x, gy, wp.z).applyMatrix4(invRootForLamps).y;

    const grp = new THREE.Group();
    grp.name = "nordic-street-lamp";
    grp.position.set(lx, localY, lz);
    grp.rotation.y = yaw;
    grp.updateMatrix();
    const baseM = grp.matrix.clone();

    const lanX = lanOff[0], lanY = lanOff[1];
    if (useGlbStreetLamp) {
      glbBodyInst.setMatrixAt(lampIdx, baseM);
      if (glbGlassInst) glbGlassInst.setMatrixAt(lampIdx, baseM);
      if (glbFilInst) glbFilInst.setMatrixAt(lampIdx, baseM);

      tmpObj.position.set(lanX, lanY - 0.04, 0);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      tmpM4.multiplyMatrices(baseM, tmpObj.matrix);
      sharedHaloInst.setMatrixAt(lampIdx, tmpM4);

      tmpObj.position.set(lanX, 0.08, 0);
      tmpObj.updateMatrix();
      tmpM4.multiplyMatrices(baseM, tmpObj.matrix);
      sharedPoolInst.setMatrixAt(lampIdx, tmpM4);
    } else {
      const addPart = (mat, geo, px, py, pz, rx = 0, ry = 0, rz = 0) => {
        tmpObj.position.set(px, py, pz);
        tmpObj.rotation.set(rx, ry, rz);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        tmpM4.multiplyMatrices(baseM, tmpObj.matrix);
        pushLampGeo(mat, geo, tmpM4);
      };

      // 石砌八角底座 + 底部积雪坡脚 + 锻铁变径柱身 + 卷草悬臂支架
      addPart(lampStoneBaseMat, baseOctGeo, 0, 0.10, 0);
      addPart(lampSnowCapMat, snowFootGeo, 0, 0.04, 0);
      addPart(lampIronMat, postLatheGeo, 0, 0, 0);
      addPart(lampIronMat, armTubeGeo, 0, 0, 0);
      addPart(lampIronMat, scrollTubeGeo, 0, 0, 0);
      addPart(lampBrassMat, new THREE.SphereGeometry(0.042, 8, 6), 0, 2.68, 0);

      // 六角镂空铁艺灯笼（悬于臂端 X=0.56, Y=2.42）+ 阶梯顶盖 + 顶雪帽 + 6 根小冰凌
      addPart(lampIronMat, capTier1Geo, lanX, lanY + 0.22, 0);
      addPart(lampIronMat, capTier2Geo, lanX, lanY + 0.34, 0);
      addPart(lampBrassMat, new THREE.SphereGeometry(0.026, 8, 6), lanX, lanY + 0.42, 0);
      addPart(lampIronMat, botCapGeo, lanX, lanY - 0.18, 0);
      addPart(lampSnowCapMat, snowCapGeo, lanX, lanY + 0.28, 0);
      addPart(lampSnowCapMat, armSnowGeo, 0.34, 2.94, 0);
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        addPart(lampIronMat, strutGeo, lanX + Math.cos(a) * 0.155, lanY, Math.sin(a) * 0.155);
        addPart(lampIcicleMat, miniIcicleGeo, lanX + Math.cos(a) * 0.22, lanY + 0.08, Math.sin(a) * 0.22);
      }

      // 磨砂微霜玻璃灯罩 + 内部暖光灯丝核（独立材质以联动四时段开关灯，正午彻底切为冷灰透明玻璃）
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffe4b8,
        emissive: 0xffa442,
        emissiveIntensity: 1.55,
        roughness: 0.32,
        transparent: true,
        opacity: 0.76,
      });
      lampGlassMats.push(glassMat);
      const glassPane = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.105, 0.28, 6), glassMat);
      glassPane.position.set(lanX, lanY, 0);
      grp.add(glassPane);

      const filMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0 });
      lampFilamentMats.push(filMat);
      const filament = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), filMat);
      filament.position.set(lanX, lanY + 0.01, 0);
      grp.add(filament);

      // 自定义 Shader 对称球形体积雪雾光晕（紧绕灯笼中心，彻底消除斜射错位）
      const haloU = { uIntensity: { value: 1.0 } };
      lampHaloUniforms.push(haloU);
      const haloMat = new THREE.ShaderMaterial({
        uniforms: haloU,
        vertexShader: LAMP_HALO_VERT,
        fragmentShader: LAMP_HALO_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const haloSphere = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), haloMat);
      haloSphere.position.set(lanX, lanY - 0.04, 0);
      haloSphere.userData.noRefr = true;
      grp.add(haloSphere);

      // 路灯正下方雪面琥珀色暖光池贴花（零阴影开销，精确与灯笼正下方同轴，羽化柔和无硬边）
      const poolMat = new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      lampPoolMats.push(poolMat);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lanX, 0.08, 0);
      pool.userData.noRefr = true;
      grp.add(pool);
    }

    if (hasLight) {
      const light = new THREE.PointLight(0xffac52, 7.5, 13, 2);
      light.position.set(lanX, lanY - 0.05, 0);
      grp.add(light);
      pathLampLights.push(light);
    }

    root.add(grp);
    lanterns.push(grp);
    // 记录该路灯灯笼在 cabin.root 局部坐标系下的精确位置，供深度软体积光锥锚定
    const lanLocal = new THREE.Vector3(lanX, lanY - 0.08, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    lanLocal.x += lx;
    lanLocal.y += localY;
    lanLocal.z += lz;
    volumetricLightAnchors.push({
      localPos: lanLocal,
      height: 3.65,
      topRadius: 0.14,
      bottomRadius: 1.65,
      intensity: 0.24,
      kind: "path-lamp",
    });
  });

  if (useGlbStreetLamp) {
    glbBodyInst.instanceMatrix.needsUpdate = true;
    glbBodyInst.computeBoundingBox();
    glbBodyInst.computeBoundingSphere();
    if (glbGlassInst) { glbGlassInst.instanceMatrix.needsUpdate = true; glbGlassInst.computeBoundingBox(); glbGlassInst.computeBoundingSphere(); }
    if (glbFilInst) { glbFilInst.instanceMatrix.needsUpdate = true; glbFilInst.computeBoundingBox(); glbFilInst.computeBoundingSphere(); }
    sharedHaloInst.instanceMatrix.needsUpdate = true;
    sharedHaloInst.computeBoundingBox();
    sharedHaloInst.computeBoundingSphere();
    sharedPoolInst.instanceMatrix.needsUpdate = true;
    sharedPoolInst.computeBoundingBox();
    sharedPoolInst.computeBoundingSphere();
  } else {
    for (const [mat, geos] of lampStaticBuckets.entries()) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = mat === lampIronMat || mat === lampStoneBaseMat;
      m.receiveShadow = true;
      lampStaticGroup.add(m);
    }
  }
  root.add(lampStaticGroup);

  // visibility state
  const state = { inside: false, doorTarget: 0, doorAngle: 0, flameT: 0 };
  interior.visible = false;

  const localPoint = new THREE.Vector3();
  const worldPoint = new THREE.Vector3();
  const _walkQueryLocal = new THREE.Vector3();
  let _wasOnPorchZone = null; // null | 'stairs' | 'porch'
  const _porchObstacles = [
    { x: -4.10, z: 5.12, r: 0.34 },
    { x: -1.55, z: 5.12, r: 0.34 },
    { x:  1.55, z: 5.12, r: 0.34 },
    { x:  4.10, z: 5.12, r: 0.34 },
    { x: -2.72, z: 4.62, r: 0.58 }, // 门廊左圣诞树
    { x: -3.32, z: 3.82, r: 0.52 }, // 门廊左柴堆
    { x:  3.16, z: 4.18, r: 0.58 }, // 门廊右长凳
    { x:  4.82, z: 7.35, r: 0.92 }, // 门口右雪橇
  ];

  // Batch 56-1: 室外三级宽踏步 + 全宽门廊甲板可走物理高度查询（接入 main.js groundAt 与木板脚步声）
  function queryExteriorWalkSurface(wx, wz) {
    if (state.inside || !isR55Cabin) return null;
    root.updateMatrixWorld(false);
    _walkQueryLocal.set(wx, groundY, wz);
    root.worldToLocal(_walkQueryLocal);
    const lx = _walkQueryLocal.x;
    const lz = _walkQueryLocal.z;
    // 1) 正门三级宽踏步：lx ∈ [-1.22, +1.22], lz ∈ [5.39, 6.24]，从地面 0.02m 平滑抬升至甲板 0.50m
    if (Math.abs(lx) <= 1.22 && lz >= 5.39 && lz <= 6.24) {
      const t = Math.max(0, Math.min(1, (6.24 - lz) / 0.85));
      const st = t * 3.0;
      const si = Math.min(2, Math.floor(st));
      const sf = st - si;
      const stepSmooth = (si + sf * sf * (3.0 - 2.0 * sf)) / 3.0;
      const hNorm = t * 0.78 + stepSmooth * 0.22;
      return { zone: "stairs", y: groundY + 0.02 + 0.48 * hNorm, lx, lz, t };
    }
    // 2) 全宽两翼通廊实木甲板：lx ∈ [-4.24, +4.24], lz ∈ [3.30, 5.39]，顶面精确 groundY + 0.50m
    if (Math.abs(lx) <= 4.24 && lz >= 3.30 && lz < 5.39) {
      return { zone: "porch", y: groundY + 0.50, lx, lz, t: 1.0 };
    }
    return null;
  }
  let modelExterior = null;
  let modelDoorPivot = null;
  let dedupedCount = 0;
  let extBeforeMeshes = 0;
  let extAfterMeshes = 0;
  const extGlassMats = [];
  let porchLight = null;
  let windowSpillLight = null;
  let extHemiLight = null;
  let extSunLight = null;
  let extFillLight = null;
  let chimneySmoke = null;
  let chimneySparks = null;
  let fairyGlowMat = null;
  let fairyBulbMat = null;
  let extTreeStarMat = null;
  let r55LanternBulbMat = null;
  const warmGlassCol = new THREE.Color(0xffbe72);
  const fireGlassCol = new THREE.Color(0xff7c2e);
  const curGlassCol = new THREE.Color();
  const nightSkyLightCol = new THREE.Color(0x5278a8);
  const daySkyLightCol = new THREE.Color(0xdcebff);
  const nightGndLightCol = new THREE.Color(0x1f2836);
  const dayGndLightCol = new THREE.Color(0x8fa0b2);
  const nightDirCol = new THREE.Color(0x7ca6d8);
  const dayDirCol = new THREE.Color(0xfff4e2);

  const extGlassTimeUniforms = [];

  // 生成 512² 室外双层视差窗户室内景深贴图（温暖壁炉火光、横梁、圣诞花环剪影与双侧亚麻窗帘）
  function createExteriorWindowTex() {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = s; c.height = s;
    const ctx = c.getContext("2d");
    // 1) 温暖室内纵深底光（壁炉低位琥珀火芯 -> 中层木墙暖金 -> 顶部深棕木梁）
    const bg = ctx.createLinearGradient(0, 0, 0, s);
    bg.addColorStop(0.0, "#3b2112");
    bg.addColorStop(0.32, "#78421e");
    bg.addColorStop(0.68, "#c97a36");
    bg.addColorStop(1.0, "#5c2e14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);
    // 2) 中央壁炉与圣诞灯暖光晕
    const g = ctx.createRadialGradient(s * 0.5, s * 0.62, s * 0.04, s * 0.5, s * 0.56, s * 0.62);
    g.addColorStop(0.0, "rgba(255, 248, 220, 0.96)");
    g.addColorStop(0.28, "rgba(255, 206, 128, 0.88)");
    g.addColorStop(0.62, "rgba(214, 124, 52, 0.45)");
    g.addColorStop(1.0, "rgba(52, 26, 14, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    // 3) 室内原木水平墙缝与顶部深色屋梁剪影
    ctx.fillStyle = "rgba(32, 16, 8, 0.32)";
    for (let y = 26; y < s; y += 44) {
      ctx.fillRect(0, y, s, 4);
    }
    ctx.fillStyle = "rgba(28, 14, 8, 0.58)";
    ctx.fillRect(0, 0, s, 42);
    // 4) 窗内悬挂的温暖圣诞花环与微光灯泡剪影
    ctx.save();
    ctx.strokeStyle = "rgba(26, 46, 26, 0.56)";
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.44, s * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    const fairyPts = [
      [0.37, 0.39], [0.43, 0.31], [0.52, 0.30], [0.60, 0.35],
      [0.63, 0.46], [0.57, 0.56], [0.46, 0.58], [0.38, 0.51],
      [0.26, 0.18], [0.38, 0.22], [0.50, 0.24], [0.62, 0.22], [0.74, 0.18],
    ];
    for (const [fx, fy] of fairyPts) {
      const lg = ctx.createRadialGradient(s * fx, s * fy, 1, s * fx, s * fy, 16);
      lg.addColorStop(0, "rgba(255, 250, 224, 0.98)");
      lg.addColorStop(0.4, "rgba(255, 206, 118, 0.55)");
      lg.addColorStop(1, "rgba(255, 176, 82, 0)");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(s * fx, s * fy, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // 5) 两侧厚亚麻窗帘柔暗褶皱剪影
    const sideL = ctx.createLinearGradient(0, 0, s * 0.26, 0);
    sideL.addColorStop(0, "rgba(26, 15, 10, 0.78)");
    sideL.addColorStop(0.55, "rgba(42, 24, 15, 0.36)");
    sideL.addColorStop(1, "rgba(26, 15, 10, 0)");
    ctx.fillStyle = sideL;
    ctx.fillRect(0, 0, s * 0.26, s);
    const sideR = ctx.createLinearGradient(s, 0, s * 0.74, 0);
    sideR.addColorStop(0, "rgba(26, 15, 10, 0.78)");
    sideR.addColorStop(0.55, "rgba(42, 24, 15, 0.36)");
    sideR.addColorStop(1, "rgba(26, 15, 10, 0)");
    ctx.fillStyle = sideR;
    ctx.fillRect(s * 0.74, 0, s * 0.26, s);
    // 6) 细腻木窗棂格投影（十字内格）
    ctx.fillStyle = "rgba(30, 16, 9, 0.42)";
    ctx.fillRect(s * 0.488, 0, s * 0.024, s);
    ctx.fillRect(0, s * 0.488, s, s * 0.024);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  // 生成 256² 无缝高频微细节法线 + 微粗糙度纹理（供原木近景纤维、石基颗粒、锻铁锤纹复用，零网络体积）
  function buildCabinDetailNormalTex(kind = "wood") {
    const s = 256;
    const c = document.createElement("canvas");
    c.width = s; c.height = s;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(s, s);
    const d = img.data;
    const hBuf = new Float32Array(s * s);
    const hash2 = (ix, iy, p, seed) => {
      const x = ((ix % p) + p) % p;
      const y = ((iy % p) + p) % p;
      let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
    };
    const vnoise = (u, v, px, py, seed) => {
      const fx = u * px, fy = v * py;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = hash2(ix, iy, px, seed), b = hash2(ix + 1, iy, px, seed);
      const c0 = hash2(ix, iy + 1, px, seed), d0 = hash2(ix + 1, iy + 1, px, seed);
      return (a + (b - a) * sx) + ((c0 + (d0 - c0) * sx) - (a + (b - a) * sx)) * sy;
    };
    for (let y = 0; y < s; y++) {
      const v = y / s;
      for (let x = 0; x < s; x++) {
        const u = x / s;
        let h = 0.5;
        if (kind === "wood") {
          const fiber = vnoise(u, v, 8, 64, 11) * 0.55 + vnoise(u, v, 16, 128, 29) * 0.30 + vnoise(u, v, 32, 32, 47) * 0.15;
          const pore = Math.pow(Math.max(0, 1.0 - Math.abs(vnoise(u, v, 12, 96, 61) - 0.5) * 3.8), 2.0);
          h = fiber * 0.85 - pore * 0.25;
        } else if (kind === "metal") {
          const hammer = vnoise(u, v, 14, 14, 71) * 0.55 + vnoise(u, v, 32, 32, 83) * 0.30 + vnoise(u, v, 64, 64, 97) * 0.15;
          h = hammer;
        } else {
          // stone / snow crystal grit
          const grit = vnoise(u, v, 20, 20, 101) * 0.45 + vnoise(u, v, 48, 48, 113) * 0.35 + vnoise(u, v, 96, 96, 127) * 0.20;
          h = grit;
        }
        hBuf[y * s + x] = h;
      }
    }
    const at = (x, y) => hBuf[(((y % s) + s) % s) * s + (((x % s) + s) % s)];
    const str = kind === "wood" ? 3.2 : (kind === "metal" ? 2.4 : 3.6);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * str;
        const dy = (at(x, y + 1) - at(x, y - 1)) * str;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1.0);
        const o = (y * s + x) * 4;
        d[o] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        d[o + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
        d[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        d[o + 3] = Math.round(Math.max(0, Math.min(1, hBuf[y * s + x])) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  const woodDetailNormTex = buildCabinDetailNormalTex("wood");
  const metalDetailNormTex = buildCabinDetailNormalTex("metal");
  const stoneDetailNormTex = buildCabinDetailNormalTex("stone");

  // Batch 56-2: 室外金属物理光影增强（深墨铸铁/氧化古铜底色 + 手锻锤纹微起伏 + 锐利冷银月光钢脊 + 近源暖金反射）
  function enhanceOutdoorMetalMat(mat, { warmRim = 0.55, lunarRim = 0.62, metalBoost = 1.65, roughMul = 0.84, darkenBase = 1.0 } = {}) {
    if (!mat || mat.userData?._b56MetalEnhanced) return;
    mat.userData = mat.userData || {};
    mat.userData._b56MetalEnhanced = true;
    mat.envMapIntensity = Math.max(mat.envMapIntensity || 1.0, metalBoost);
    if (darkenBase < 0.99 && mat.color) {
      mat.color.multiplyScalar(darkenBase);
    }
    if (!mat.metalnessMap && typeof mat.metalness === "number") {
      mat.metalness = Math.max(mat.metalness, 0.90);
    }
    if (mat.roughnessMap) {
      mat.roughness = Math.min(mat.roughness ?? 1.0, roughMul);
    } else if (typeof mat.roughness === "number") {
      mat.roughness = Math.max(0.20, Math.min(0.38, mat.roughness * roughMul));
    }
    const prevOBC = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => (prevKey ? prevKey() : "") + `_b56metal_${warmRim.toFixed(2)}_${lunarRim.toFixed(2)}`;
    mat.onBeforeCompile = (shader, r) => {
      if (typeof prevOBC === "function") prevOBC.call(mat, shader, r);
      shader.uniforms.uMetalHammerTex = { value: metalDetailNormTex };
      shader.uniforms.uMetalWarmRim = { value: warmRim };
      shader.uniforms.uMetalLunarRim = { value: lunarRim };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vMetWP;\nvarying vec3 vMetWN;")
        .replace(
          "#include <worldpos_vertex>",
          `#include <worldpos_vertex>
          {
            vec4 _mWp = vec4(transformed, 1.0);
            vec3 _mWn = objectNormal;
            #ifdef USE_INSTANCING
              _mWp = instanceMatrix * _mWp;
              _mWn = mat3(instanceMatrix) * _mWn;
            #endif
            vMetWP = (modelMatrix * _mWp).xyz;
            vMetWN = normalize(mat3(modelMatrix) * _mWn);
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uMetalHammerTex;\nuniform float uMetalWarmRim;\nuniform float uMetalLunarRim;\nvarying vec3 vMetWP;\nvarying vec3 vMetWN;")
        .replace(
          "#include <metalnessmap_fragment>",
          `#include <metalnessmap_fragment>
          float _mHit = texture2D(uMetalHammerTex, (vMetWP.xz + vMetWP.xy) * 6.5).a;
          float _isMet = smoothstep(0.35, 0.72, metalnessFactor);
          roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor + (_mHit - 0.5) * 0.20, 0.14, 0.62), _isMet);`,
        )
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
          if (_isMet > 0.05) {
            vec3 _mV = normalize(cameraPosition - vMetWP);
            vec3 _mN = normalize(vMetWN);
            float _mFres = pow(1.0 - clamp(abs(dot(_mN, _mV)), 0.0, 1.0), 3.6);
            // 冷银月光锋利金属高光脊线（赋予深黑铸铁路灯与锻铁提灯冷冽钢质感，不泛灰白）
            vec3 _mMoon = normalize(vec3(-0.42, 0.62, 0.66));
            vec3 _mH = normalize(_mMoon + _mV);
            float _mSpec = pow(max(dot(_mN, _mH), 0.0), mix(76.0, 24.0, roughnessFactor));
            reflectedLight.directSpecular += vec3(0.62, 0.78, 1.00) * (_mSpec * 0.88 + _mFres * 0.18) * uMetalLunarRim * _isMet;
            // 灯笼/门廊顶部高光暖金金属反光（仅留边缘掠射，保底色深邃乌黑）
            float _mUp = smoothstep(0.25, 0.95, _mN.y);
            reflectedLight.indirectSpecular += vec3(1.0, 0.68, 0.30) * (_mFres * 0.24 + _mUp * 0.07) * uMetalWarmRim * _isMet;
          }`,
        );
    };
    mat.needsUpdate = true;
  }

  // 为全部 4 盏室外铸铁雪夜路灯注入金属光影（不破坏石座/雪帽，靠 metalnessFactor 精准限定铁艺与黄铜部位！）
  if (useGlbStreetLamp && lampKit?.bodyMat) {
    const lmats = Array.isArray(lampKit.bodyMat) ? lampKit.bodyMat : [lampKit.bodyMat];
    for (const lm of lmats) {
      enhanceOutdoorMetalMat(lm, { warmRim: 0.68, lunarRim: 0.85, metalBoost: 1.55, roughMul: 0.76, darkenBase: 0.68 });
    }
  } else {
    enhanceOutdoorMetalMat(lampIronMat, { warmRim: 0.68, lunarRim: 0.85, metalBoost: 1.55, roughMul: 0.78, darkenBase: 0.78 });
    enhanceOutdoorMetalMat(lampBrassMat, { warmRim: 0.85, lunarRim: 0.75, metalBoost: 1.85, roughMul: 0.74 });
  }

  function createSoftSmokeTex() {
    const s = 128;
    const c = document.createElement("canvas");
    c.width = s; c.height = s;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, 4, s * 0.5, s * 0.5, s * 0.48);
    g.addColorStop(0, "rgba(225, 236, 248, 0.92)");
    g.addColorStop(0.42, "rgba(196, 212, 230, 0.42)");
    g.addColorStop(1, "rgba(180, 198, 220, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // ── 阶段 1 & 任务四：原木 PBR 套件（纯像素计算核，支持主线程同步与 Web Worker 零卡顿并行，像素按位一致）──
  function computeCabinWoodPBRPixels(mode, size) {
    const d = new Uint8ClampedArray(size * size * 4);
    const nd = new Uint8ClampedArray(size * size * 4);
    const rd = new Uint8ClampedArray(size * size * 4);
    const hBuf = new Float32Array(size * size);

    // 确定性 32 位整数位运算哈希（较 Math.sin 快 ~18×）
    const hash2 = (x, y, s) => {
      let h = (Math.imul((x | 0), 374761393) + Math.imul((y | 0), 668265263) + Math.imul((s * 131) | 0, 1274126177)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
    };
    const tileNoise = (u, v, px, py, s) => {
      const fx = u * px, fy = v * py;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const x0 = ((ix % px) + px) % px, x1 = (x0 + 1) % px;
      const y0 = ((iy % py) + py) % py, y1 = (y0 + 1) % py;
      const a = hash2(x0, y0, s), b = hash2(x1, y0, s);
      const c0 = hash2(x0, y1, s), d0 = hash2(x1, y1, s);
      return (a * (1 - sx) + b * sx) * (1 - sy) + (c0 * (1 - sx) + d0 * sx) * sy;
    };
    const tileFbm = (u, v, px, py, s) =>
      tileNoise(u, v, px, py, s) * 0.55 +
      tileNoise(u, v, px * 2, py * 2, s + 11) * 0.28 +
      tileNoise(u, v, px * 4, py * 4, s + 23) * 0.17;

    // 预设木结位置（用于 log / trim / deck）
    const knots = mode === "log"
      ? [
          [0.18, 0.14, 0.055, 0.026], [0.64, 0.36, 0.068, 0.030], [0.36, 0.62, 0.052, 0.024],
          [0.82, 0.84, 0.062, 0.028], [0.48, 0.19, 0.044, 0.021], [0.12, 0.78, 0.050, 0.024],
          [0.74, 0.56, 0.048, 0.022],
        ]
      : [
          [0.24, 0.28, 0.042, 0.020], [0.71, 0.64, 0.048, 0.022], [0.46, 0.82, 0.038, 0.018],
        ];

    // 色板（温暖做旧蜂蜜雪松 / 复古红棕橡木，提亮中灰阶避免雪夜 ACES 糊黑）
    const palettes = {
      log:     { hi: [192, 138, 86],  mid: [146, 94, 52],  lo: [72, 41, 20],  groov: [30, 17, 9],  rMin: 0.52, rMax: 0.94, str: 4.5 },
      log_end: { hi: [204, 156, 102], mid: [158, 108, 62], lo: [82, 48, 22],  groov: [34, 20, 10], rMin: 0.58, rMax: 0.95, str: 4.8 },
      trim:    { hi: [148, 102, 62],  mid: [106, 68, 38],  lo: [52, 30, 15],  groov: [26, 15, 8],  rMin: 0.54, rMax: 0.90, str: 3.6 },
      door:    { hi: [164, 106, 60],  mid: [118, 68, 36],  lo: [58, 30, 14],  groov: [26, 14, 7],  rMin: 0.46, rMax: 0.88, str: 3.8 },
      deck:    { hi: [176, 128, 84],  mid: [130, 88, 52],  lo: [66, 40, 21],  groov: [28, 16, 9],  rMin: 0.52, rMax: 0.92, str: 4.0 },
    };
    const pal = palettes[mode] || palettes.log;
    const plankCount = mode === "log" ? 4 : (mode === "door" ? 6 : (mode === "deck" ? 8 : 2));

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = y * size + x;
        let h = 0.5;
        let grain = 0.5;
        let groove = 0.0;
        let knotDark = 0.0;

        if (mode === "log_end") {
          // 原木端面切口：清晰同心圆年轮 + 放射状木心干裂纹 + 外圈深色树皮边
          const dx = u - 0.515, dy = v - 0.485;
          const r = Math.hypot(dx, dy) * 2.0; // 0..1 半径
          const ang = Math.atan2(dy, dx);
          const wobble = (tileFbm(u, v, 6, 6, 3) - 0.5) * 0.055 + Math.sin(ang * 3.0) * 0.018 + Math.cos(ang * 5.0 + 1.1) * 0.012;
          const rr = Math.max(0, r + wobble);
          const ringPhase = rr * 17.5;
          const ringWave = Math.pow(0.5 + 0.5 * Math.sin(ringPhase * Math.PI * 2), 1.65);
          const fineRing = 0.5 + 0.5 * Math.sin(ringPhase * Math.PI * 6 + tileNoise(u, v, 16, 16, 7) * 2.5);
          grain = ringWave * 0.72 + fineRing * 0.28;
          // 髓心偏暗 + 边材偏暖浅
          grain = grain * (0.72 + 0.34 * Math.min(1, rr * 1.15));
          // 6 条放射状木心干裂（checks）
          let crack = 0.0;
          const crackAngles = [0.22, 1.38, 2.41, -2.55, -1.32, -0.45];
          for (let ci = 0; ci < crackAngles.length; ci++) {
            let da = Math.abs(Math.atan2(Math.sin(ang - crackAngles[ci]), Math.cos(ang - crackAngles[ci])));
            const jitter = (tileNoise(rr * 2.0, ci * 0.3, 12, 4, 19) - 0.5) * 0.03;
            da = Math.abs(da + jitter);
            const cWidth = 0.018 * (1.0 - rr * 0.45) + 0.004;
            const cReach = ci % 2 === 0 ? 0.86 : 0.62;
            if (rr > 0.02 && rr < cReach) {
              const cm = Math.max(0, 1.0 - da / cWidth) * Math.min(1, (cReach - rr) * 6.0);
              crack = Math.max(crack, cm);
            }
          }
          // 外圈深色粗糙树皮边
          const bark = Math.max(0, Math.min(1, (rr - 0.87) / 0.09));
          groove = Math.max(crack * 0.92, bark * 0.78);
          const rayFiber = tileNoise(Math.cos(ang) * 0.5 + 0.5, Math.sin(ang) * 0.5 + 0.5, 48, 48, 31) * 0.14;
          h = Math.max(0, Math.min(1, 0.55 + (grain - 0.5) * 0.42 + rayFiber - crack * 0.52 - bark * 0.26));
        } else {
          // 沿长度方向（door 竖向、其余横向）延展的高清木质纤维年轮 + 木结 + 干裂 + 原木填缝
          const lu = mode === "door" ? v : u; // 沿长轴
          const lv = mode === "door" ? u : v; // 垂直于长轴（跨板/跨原木）
          const pPos = lv * plankCount;
          const pIdx = Math.floor(pPos);
          const pFrac = pPos - pIdx;
          const pSeed = pIdx * 17.3 + 5.1;

          // 木结对周围纤维的流线绕行扰动
          let knotPush = 0.0;
          for (let ki = 0; ki < knots.length; ki++) {
            const [kx, ky, rx, ry] = knots[ki];
            let ddx = lu - kx;
            if (ddx > 0.5) ddx -= 1; else if (ddx < -0.5) ddx += 1;
            let ddy = lv - ky;
            if (ddy > 0.5) ddy -= 1; else if (ddy < -0.5) ddy += 1;
            const d2 = (ddx * ddx) / (rx * rx) + (ddy * ddy) / (ry * ry);
            if (d2 < 9.0) {
              const pull = Math.exp(-d2 * 0.65);
              knotPush += (ddy / Math.max(ry, 0.01)) * pull * 0.22;
              if (d2 < 1.35) {
                const kr = Math.sqrt(d2);
                const kRing = 0.5 + 0.5 * Math.sin(kr * 16.0);
                knotDark = Math.max(knotDark, (1.0 - kr / 1.16) * (0.72 + 0.28 * kRing));
              }
            }
          }

          // 年轮纤维（沿长轴低频、跨轴高频，形成自然流畅的木纹）
          const flow = tileFbm(lu, lv, 3, 14, 2 + pSeed) * 0.95 + knotPush;
          const ring1 = Math.sin((lv * (mode === "log" ? 26.0 : 34.0) + flow * 5.2 + pIdx * 2.1) * Math.PI * 2);
          const ring2 = Math.sin((lv * 78.0 + tileNoise(lu, lv, 6, 28, 9 + pSeed) * 3.2) * Math.PI * 2);
          const streak = tileNoise(lu, lv, 10, 96, 17 + pSeed);
          const barkGrain = tileFbm(lu, lv, 12, 48, 29 + pSeed);

          grain = (ring1 * 0.34 + 0.5) * 0.56 + (ring2 * 0.35 + 0.5) * 0.22 + streak * 0.22;
          // 单根原木/单块木板之间的明暗与暖色调差异
          const plankTint = 0.86 + 0.26 * hash2(pIdx, 3.0, 41);
          grain = Math.max(0, Math.min(1, grain * plankTint));

          // 细微干裂木纹（checks，沿长轴的细黑凹槽）
          const checkNoise = tileNoise(lu, lv, 6, 72, 53 + pSeed);
          const checkMask = Math.max(0, (checkNoise - 0.86) / 0.14) * tileNoise(lu, lv, 4, 8, 61);

          // 原木拼缝 / 木板缝隙深暗沟槽 + 原木圆弧圆柱立体明暗
          const edgeDist = Math.min(pFrac, 1.0 - pFrac);
          const seamW = mode === "log" ? 0.068 : 0.026;
          const seam = Math.max(0, 1.0 - edgeDist / seamW);
          const logRound = mode === "log" ? Math.sin(pFrac * Math.PI) : (0.88 + 0.12 * Math.sin(pFrac * Math.PI));

          groove = Math.max(seam * seam * 0.94, checkMask * 0.72);
          h = 0.52 + (grain - 0.5) * 0.34 + (barkGrain - 0.5) * 0.14 + (logRound - 0.5) * (mode === "log" ? 0.36 : 0.08)
              - groove * 0.54 - knotDark * 0.16;
          h = Math.max(0, Math.min(1, h));
          // 让原木中间略亮、缝边自然压暗 AO
          grain *= (0.72 + 0.34 * logRound);
        }

        hBuf[idx] = h;
        // 三段式色阶插值 + 沟槽/木结压暗
        let rCol, gCol, bCol;
        if (grain > 0.5) {
          const t = (grain - 0.5) * 2.0;
          rCol = pal.mid[0] + (pal.hi[0] - pal.mid[0]) * t;
          gCol = pal.mid[1] + (pal.hi[1] - pal.mid[1]) * t;
          bCol = pal.mid[2] + (pal.hi[2] - pal.mid[2]) * t;
        } else {
          const t = grain * 2.0;
          rCol = pal.lo[0] + (pal.mid[0] - pal.lo[0]) * t;
          gCol = pal.lo[1] + (pal.mid[1] - pal.lo[1]) * t;
          bCol = pal.lo[2] + (pal.mid[2] - pal.lo[2]) * t;
        }
        const darkMix = Math.max(0, Math.min(1, groove * 0.90 + knotDark * 0.68));
        rCol = rCol * (1 - darkMix) + pal.groov[0] * darkMix;
        gCol = gCol * (1 - darkMix) + pal.groov[1] * darkMix;
        bCol = bCol * (1 - darkMix) + pal.groov[2] * darkMix;

        const o = idx * 4;
        d[o] = Math.max(0, Math.min(255, Math.round(rCol)));
        d[o + 1] = Math.max(0, Math.min(255, Math.round(gCol)));
        d[o + 2] = Math.max(0, Math.min(255, Math.round(bCol)));
        d[o + 3] = 255;

        // 强粗糙度反差：凸起光滑木纤维 0.52 带微光、凹陷沟槽/干裂 0.94 极粗糙
        const rv = Math.round(Math.max(0, Math.min(1, pal.rMax - (1 - darkMix) * grain * (pal.rMax - pal.rMin))) * 255);
        rd[o] = rv; rd[o + 1] = rv; rd[o + 2] = rv; rd[o + 3] = 255;
      }
    }

    // 3×3 Sobel 算子生成强立体凹凸法线
    const at = (x, y) => hBuf[((y + size) % size) * size + ((x + size) % size)];
    const str = pal.str;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
        const ml = at(x - 1, y),                        mr = at(x + 1, y);
        const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
        const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * str;
        const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * str;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1.0);
        const o = (y * size + x) * 4;
        nd[o] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        nd[o + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
        nd[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        nd[o + 3] = 255;
      }
    }
    return { d, nd, rd };
  }

  function wrapCabinWoodPBRBuffers(mode, size, dBuf, ndBuf, rdBuf) {
    const mkCanvas = (arr) => {
      const cv = document.createElement("canvas");
      cv.width = size; cv.height = size;
      cv.getContext("2d").putImageData(new ImageData(arr instanceof Uint8ClampedArray ? arr : new Uint8ClampedArray(arr), size, size), 0, 0);
      return cv;
    };
    const makeTex = (canvas, isColor) => {
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = mode === "log_end" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.wrapT = mode === "log_end" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
      return t;
    };
    return {
      map: makeTex(mkCanvas(dBuf), true),
      normalMap: makeTex(mkCanvas(ndBuf), false),
      roughnessMap: makeTex(mkCanvas(rdBuf), false),
    };
  }

  function buildCabinWoodPBR(mode) {
    const isMobCabin = typeof window !== "undefined" && !!window.FirstSnowDevice?.isMobile;
    const size = isMobCabin ? (lowSpec ? 256 : 512) : (lowSpec ? 512 : 1024);
    const { d, nd, rd } = computeCabinWoodPBRPixels(mode, size);
    return wrapCabinWoodPBRBuffers(mode, size, d, nd, rd);
  }

  function buildCabinWoodPBRAsync(mode) {
    const isMobCabin = typeof window !== "undefined" && !!window.FirstSnowDevice?.isMobile;
    const size = isMobCabin ? (lowSpec ? 256 : 512) : (lowSpec ? 512 : 1024);
    if (typeof Worker !== "function" || typeof Blob !== "function" || typeof URL?.createObjectURL !== "function") {
      return Promise.resolve(buildCabinWoodPBR(mode));
    }
    return new Promise((resolve) => {
      try {
        const src = `${computeCabinWoodPBRPixels.toString()}\nself.onmessage=(e)=>{const r=computeCabinWoodPBRPixels(e.data.mode,e.data.size);self.postMessage({d:r.d.buffer,nd:r.nd.buffer,rd:r.rd.buffer},[r.d.buffer,r.nd.buffer,r.rd.buffer]);};`;
        const blobUrl = URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
        const w = new Worker(blobUrl);
        const cleanup = () => {
          try { w.terminate(); } catch (_) {}
          try { URL.revokeObjectURL(blobUrl); } catch (_) {}
        };
        w.onmessage = (ev) => {
          cleanup();
          const { d, nd, rd } = ev.data || {};
          resolve(d && nd && rd ? wrapCabinWoodPBRBuffers(mode, size, d, nd, rd) : buildCabinWoodPBR(mode));
        };
        w.onerror = () => {
          cleanup();
          resolve(buildCabinWoodPBR(mode));
        };
        w.postMessage({ mode, size });
      } catch (_) {
        resolve(buildCabinWoodPBR(mode));
      }
    });
  }

  // 校正 cabin.glb 木材网格 UV：确保原木/梁柱/门廊木纹严格顺着长轴延展且按真实世界比例零拉伸；端面切口同心圆精准居中
  function fixCabinWoodMeshUV(mesh, mode) {
    const geo = mesh.geometry;
    if (!geo || !geo.attributes.position) return;
    const g = geo.clone();
    mesh.geometry = g;
    const pos = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const nrm = g.attributes.normal;
    const count = pos.count;
    const uvs = new Float32Array(count * 2);

    // 将顶点变换到 modelExterior 局部米制空间计算真实尺寸与朝向
    mesh.updateWorldMatrix(true, false);
    const invRoot = new THREE.Matrix4().copy(modelExterior.matrixWorld).invert();
    const toExt = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
    const nMat = new THREE.Matrix3().getNormalMatrix(toExt);
    const v = new THREE.Vector3();
    const wn = new THREE.Vector3();

    if (mode === "log_end") {
      // 计算端面真实包围盒，沿最大跨度的两个面轴做 [0.03, 0.97] 居中同心圆映射
      const minV = new THREE.Vector3(Infinity, Infinity, Infinity);
      const maxV = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      const pts = new Array(count);
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toExt);
        pts[i] = v.clone();
        minV.min(v); maxV.max(v);
      }
      const span = maxV.clone().sub(minV);
      // 找出最薄的轴（法向轴），其余两轴作为端面圆盘 UV
      const thinAxis = (span.x <= span.y && span.x <= span.z) ? 0 : ((span.y <= span.z) ? 1 : 2);
      const axA = thinAxis === 0 ? 1 : 0;
      const axB = thinAxis === 2 ? 1 : 2;
      const sA = Math.max(span.getComponent(axA), 1e-4);
      const sB = Math.max(span.getComponent(axB), 1e-4);
      const minA = minV.getComponent(axA), minB = minV.getComponent(axB);
      for (let i = 0; i < count; i++) {
        uvs[i * 2]     = 0.03 + ((pts[i].getComponent(axA) - minA) / sA) * 0.94;
        uvs[i * 2 + 1] = 0.03 + ((pts[i].getComponent(axB) - minB) / sB) * 0.94;
      }
    } else if (mode === "door") {
      // 门板保持竖向纹理，按真实米数均匀映射
      const tileU = 1.10, tileV = 1.80;
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toExt);
        wn.fromBufferAttribute(nrm, i).applyMatrix3(nMat).normalize();
        const ax = Math.abs(wn.x), ay = Math.abs(wn.y), az = Math.abs(wn.z);
        if (ay > ax && ay > az) {
          uvs[i * 2] = v.x / tileU; uvs[i * 2 + 1] = v.z / tileV;
        } else if (ax > az) {
          uvs[i * 2] = v.z / tileU; uvs[i * 2 + 1] = v.y / tileV;
        } else {
          uvs[i * 2] = v.x / tileU; uvs[i * 2 + 1] = v.y / tileV;
        }
      }
    } else {
      // log / trim / deck：根据法线与构件长轴做真实米制盒式投影，让木纹严格顺着原木/梁柱/甲板长轴延展
      const minV = new THREE.Vector3(Infinity, Infinity, Infinity);
      const maxV = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toExt);
        minV.min(v); maxV.max(v);
      }
      const span = maxV.clone().sub(minV);
      const isVertPost = span.y > Math.max(span.x, span.z) * 1.45;
      const tileAlong = mode === "log" ? 1.85 : (mode === "deck" ? 1.95 : 1.55);
      const tileCross = mode === "log" ? 0.92 : (mode === "deck" ? 1.15 : 0.72);
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toExt);
        wn.fromBufferAttribute(nrm, i).applyMatrix3(nMat).normalize();
        const ax = Math.abs(wn.x), ay = Math.abs(wn.y), az = Math.abs(wn.z);
        if (isVertPost) {
          // 竖立木柱：U 沿竖直 Y 轴，V 沿水平周长
          uvs[i * 2]     = v.y / tileAlong;
          uvs[i * 2 + 1] = (ax > az ? v.z : v.x) / tileCross;
        } else if (ay > ax && ay > az) {
          // 顶面/门廊甲板：长轴作为 U
          if (span.x >= span.z) {
            uvs[i * 2] = v.x / tileAlong; uvs[i * 2 + 1] = v.z / tileCross;
          } else {
            uvs[i * 2] = v.z / tileAlong; uvs[i * 2 + 1] = v.x / tileCross;
          }
        } else if (ax > az) {
          // 侧面（法向 X）：水平 Z 为原木长度方向 U，高度 Y 为 V
          uvs[i * 2] = v.z / tileAlong; uvs[i * 2 + 1] = v.y / tileCross;
        } else {
          // 前后面（法向 Z）：水平 X 为原木长度方向 U，高度 Y 为 V
          uvs[i * 2] = v.x / tileAlong; uvs[i * 2 + 1] = v.y / tileCross;
        }
      }
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  }

  function deriveCabinPBR(sourceTex, opts) {
    const img = sourceTex && sourceTex.image;
    if (!img || !img.width || !img.height) return null;
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(16, Math.round(img.width * scale));
    const h = Math.max(16, Math.round(img.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const src = ctx.getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      lum[i] = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
    }
    const strength = opts.strength ?? 2.6;
    const rMin = opts.roughMin ?? 0.58;
    const rMax = opts.roughMax ?? 0.94;

    const nC = document.createElement("canvas");
    nC.width = w; nC.height = h;
    const nCtx = nC.getContext("2d");
    const nImg = nCtx.createImageData(w, h);
    const nd = nImg.data;

    const rC = document.createElement("canvas");
    rC.width = w; rC.height = h;
    const rCtx = rC.getContext("2d");
    const rImg = rCtx.createImageData(w, h);
    const rd = rImg.data;

    const at = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
        const ml = at(x - 1, y),     mc = at(x, y),     mr = at(x + 1, y);
        const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
        const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
        const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1.0);
        const idx = (y * w + x) * 4;
        nd[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        nd[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
        nd[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        nd[idx + 3] = 255;
        const rv = Math.round(Math.max(0, Math.min(1, rMax - mc * (rMax - rMin))) * 255);
        rd[idx] = rv; rd[idx + 1] = rv; rd[idx + 2] = rv; rd[idx + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const wrap = (canvas) => {
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = sourceTex.wrapS;
      t.wrapT = sourceTex.wrapT;
      t.repeat.copy(sourceTex.repeat);
      t.offset.copy(sourceTex.offset);
      t.flipY = sourceTex.flipY;
      t.anisotropy = 8;
      t.needsUpdate = true;
      return t;
    };
    return { normalMap: wrap(nC), roughnessMap: wrap(rC) };
  }

  function injectCabinSnow(mat, snowStrength, allowBaseDrift = false, opts = {}) {
    if (!mat || mat.userData._snowInjected) return;
    mat.userData._snowInjected = true;
    const isWood = !!opts.isWood;
    const isStone = !!opts.isStone;
    const detailStr = typeof opts.detailStrength === "number" ? opts.detailStrength : (isWood ? 0.34 : (isStone ? 0.38 : 0.22));
    const detailScale = typeof opts.detailScale === "number" ? opts.detailScale : (isWood ? 5.6 : 4.2);
    const detailTex = isStone ? stoneDetailNormTex : woodDetailNormTex;
    const frostAmt = typeof opts.frost === "number" ? opts.frost : (isStone ? 0.42 : (isWood ? 0.28 : 0.20));
    const dampAmt = typeof opts.damp === "number" ? opts.damp : (isWood || isStone ? 1.0 : 0.35);

    const prevKey = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () =>
      (prevKey ? prevKey() : "") + `_cabinaaa_${snowStrength.toFixed(2)}_${allowBaseDrift ? 1 : 0}_${isWood ? "w" : (isStone ? "s" : "o")}`;

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCabinSnow = { value: snowStrength };
      shader.uniforms.uAllowBaseDrift = { value: allowBaseDrift ? 1.0 : 0.0 };
      shader.uniforms.uDetailTex = { value: detailTex };
      shader.uniforms.uDetailStr = { value: detailStr };
      shader.uniforms.uDetailScale = { value: detailScale };
      shader.uniforms.uFrostAmt = { value: frostAmt };
      shader.uniforms.uDampAmt = { value: dampAmt };
      shader.uniforms.uWoodVar = { value: isWood ? 1.0 : 0.0 };
      shader.uniforms.uOpticsRef = U?.uCinematicOptics || { value: 0.35 };
      shader.uniforms.uSunDirRef = U?.uSunDir || { value: new THREE.Vector3(0.2, 0.5, 0.8) };

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vCabinWP;
          varying vec3 vCabinWN;`,
        )
        .replace(
          "#include <worldpos_vertex>",
          `#include <worldpos_vertex>
          vCabinWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vCabinWN = normalize(mat3(modelMatrix) * objectNormal);`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform float uCabinSnow;
          uniform float uAllowBaseDrift;
          uniform sampler2D uDetailTex;
          uniform float uDetailStr;
          uniform float uDetailScale;
          uniform float uFrostAmt;
          uniform float uDampAmt;
          uniform float uWoodVar;
          uniform float uOpticsRef;
          uniform vec3 uSunDirRef;
          varying vec3 vCabinWP;
          varying vec3 vCabinWN;
          float _chash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float _cn(vec2 p){
            vec2 i = floor(p), f = fract(p);
            f = f*f*(3.0 - 2.0*f);
            return mix(mix(_chash(i), _chash(i+vec2(1,0)), f.x), mix(_chash(i+vec2(0,1)), _chash(i+vec2(1,1)), f.x), f.y);
          }`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float _locY = vCabinWP.y - ${(groundY).toFixed(3)};
          float _sn = _cn(vCabinWP.xz * 1.45) * 0.65 + _cn(vCabinWP.xz * 4.2 + 5.1) * 0.35;
          float _snFine = _cn(vCabinWP.xz * 11.5 + vCabinWP.y * 4.2);

          // 1) 四态气象基础：逐层原木自然色差 + 屋檐下微遮蔽 + 近地融雪潮湿暗化 (Damp Wood / Stone)
          if (uWoodVar > 0.5) {
            float _courseId = floor(_locY * 3.85);
            float _courseRnd = _chash(vec2(_courseId, floor((vCabinWP.x + vCabinWP.z) * 0.35)));
            float _logTint = 0.89 + 0.22 * _courseRnd;
            float _warmShift = (_courseRnd - 0.5) * 0.08;
            diffuseColor.rgb *= vec3(_logTint + _warmShift, _logTint, _logTint - _warmShift * 0.6);
          }
          float _groundDamp = (1.0 - smoothstep(0.08, 0.78, _locY)) * (0.55 + 0.45 * _sn);
          float _eaveDrip = smoothstep(2.35, 2.85, _locY) * (1.0 - smoothstep(2.95, 3.35, _locY)) * (1.0 - abs(vCabinWN.y)) * _snFine;
          float _dampMask = clamp(max(_groundDamp * 0.82, _eaveDrip * 0.55) * uDampAmt, 0.0, 0.78);
          diffuseColor.rgb *= mix(1.0, 0.66, _dampMask);

          // 2) 严格顶面积雪 (worldNormal.y > 0.68) + 迎风冰霜微边 (Frost Rim)
          float _snowMask = smoothstep(0.68, 0.88, vCabinWN.y + (_sn - 0.5) * 0.14) * uCabinSnow;
          float _baseDrift = uAllowBaseDrift * (1.0 - smoothstep(0.10, 0.46, _locY)) * smoothstep(0.12, 0.55, vCabinWN.y) * 0.62;
          _snowMask = clamp(max(_snowMask, _baseDrift * _sn), 0.0, 0.94);

          float _frostBand = smoothstep(0.18, 0.68, vCabinWN.y + (_snFine - 0.5) * 0.24) * (1.0 - _snowMask);
          float _frostMask = clamp(_frostBand * smoothstep(0.46, 0.86, _snFine) * uFrostAmt, 0.0, 0.52);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.85, 0.96), _frostMask);

          // 屋顶/窗台厚雪带次表面冷蓝阴影过渡（而非平白死灰）
          float _sunFace = clamp(dot(vCabinWN, uSunDirRef) * 0.5 + 0.5, 0.0, 1.0);
          vec3 _snowTint = mix(vec3(0.70, 0.80, 0.94), vec3(0.89, 0.93, 0.98), _sunFace * 0.65 + 0.35 * _sn);
          diffuseColor.rgb = mix(diffuseColor.rgb, _snowTint, _snowMask);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          vec2 _detUV = (abs(vCabinWN.y) > 0.65) ? vCabinWP.xz : vec2(vCabinWP.x + vCabinWP.z, vCabinWP.y);
          vec4 _detSample = texture2D(uDetailTex, _detUV * uDetailScale);
          // 湿木/融水区域显著降粗糙度以捕捉暖灯反光；微冰霜压低粗糙度产生霜晶高光；厚雪微哑光
          roughnessFactor = clamp(roughnessFactor + (_detSample.a - 0.5) * 0.14, 0.14, 0.98);
          roughnessFactor = mix(roughnessFactor, 0.27, _dampMask * (1.0 - _snowMask));
          roughnessFactor = mix(roughnessFactor, 0.20, _frostMask * 0.82);
          roughnessFactor = mix(roughnessFactor, 0.82, _snowMask);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          float _detFade = smoothstep(26.0, 2.2, length(vCabinWP - cameraPosition));
          if (_detFade > 0.01 && uDetailStr > 0.001) {
            vec3 _detN = (_detSample.rgb * 2.0 - 1.0);
            float _effDetStr = uDetailStr * _detFade * (1.0 - _snowMask * 0.72);
            vec3 _detWorld = (abs(vCabinWN.y) > 0.65)
              ? vec3(_detN.x, 0.0, _detN.y)
              : vec3(_detN.x * (1.0 - abs(vCabinWN.x)), _detN.y, _detN.x * abs(vCabinWN.x));
            vec3 _detView = normalize(mat3(viewMatrix) * (_detWorld + vec3(0.0, 0.0001, 0.0)));
            normal = normalize(normal + _detView * _effDetStr);
          }`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          // 屋顶/窗台积雪与冰霜表面微晶星芒闪烁（仅近中景受光照与视角激发）
          float _cabSpark = max(_snowMask, _frostMask * 0.65) * smoothstep(24.0, 1.5, length(vCabinWP - cameraPosition));
          if (_cabSpark > 0.01) {
            vec3 _cvd = normalize(vCabinWP - cameraPosition);
            vec3 _clight = (uSunDirRef.y > 0.02) ? uSunDirRef : normalize(vec3(-0.42, 0.62, 0.66));
            vec3 _chv = normalize(_clight - _cvd);
            vec2 _cCell = floor(vCabinWP.xz * 72.0 + vCabinWP.y * 28.0 + _chv.xz * 18.0);
            float _cGlint = smoothstep(0.988, 0.999, _chash(_cCell));
            totalEmissiveRadiance += vec3(0.68, 0.86, 1.0) * _cGlint * _cabSpark * (0.45 + 0.65 * uOpticsRef);
          }`,
        );
    };
    mat.needsUpdate = true;
  }

  if (model && model.scene) {
    modelExterior = model.scene;
    modelExterior.name = "cabin-exterior-model";
    modelExterior.position.y = 0;
    root.add(modelExterior);
    modelDoorPivot = modelExterior.getObjectByName("DoorPivot");
    exteriorShell.visible = false;
    exteriorDoor.visible = false;

    // 0) 检测是否为 Blender 5.3 Cycles 2K 烘焙的 3A 木屋（cabin_aaa.glb）
    let isAAACabin = false;
    const aaaPartTris = {};
    let aaaTotalTris = 0;
    modelExterior.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry;
      const tris = g.index ? Math.floor(g.index.count / 3) : Math.floor((g.attributes?.position?.count || 0) / 3);
      aaaTotalTris += tris;
      aaaPartTris[o.name || o.material?.name || "mesh"] = (aaaPartTris[o.name || o.material?.name || "mesh"] || 0) + tris;
      if (o.material && /^aaa_/i.test(o.material.name || "")) isAAACabin = true;
    });

    // 1) 清理坐标/缩放/包围盒完全重合的冗余栏杆节点（消除 Z-fighting 闪烁）
    modelExterior.updateMatrixWorld(true);
    const seenKeys = new Map();
    const toRemove = [];
    modelExterior.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      const p = o.position;
      const s = o.scale;
      const key = [
        o.parent?.uuid || "",
        Math.round(p.x * 1000), Math.round(p.y * 1000), Math.round(p.z * 1000),
        Math.round(s.x * 1000), Math.round(s.y * 1000), Math.round(s.z * 1000),
        Math.round(bb.min.x * 100), Math.round(bb.max.x * 100),
        Math.round(bb.min.y * 100), Math.round(bb.max.y * 100),
        Math.round(bb.min.z * 100), Math.round(bb.max.z * 100),
        o.material?.name || "",
      ].join("|");
      if (seenKeys.has(key)) toRemove.push(o);
      else seenKeys.set(key, o);
    });
    for (const dup of toRemove) {
      if (dup.parent) dup.parent.remove(dup);
      dedupedCount++;
    }

    // 2) 按需惰性生成原木 PBR 贴图（cabin_aaa.glb 零引用 door/deck 永不计算；门廊小摆件支持首屏后分拍补齐）
    const pbrCache = new Map();
    const fixedMats = new Set();
    const woodPBRCache = Object.create(null);
    const getWoodPBR = (mode) => {
      if (!mode) return null;
      if (mode === "log" && pbrSuite?.wood_log) return null;
      if (!Object.prototype.hasOwnProperty.call(woodPBRCache, mode)) {
        woodPBRCache[mode] = buildCabinWoodPBR(mode);
      }
      return woodPBRCache[mode];
    };
    const woodModeFor = (name) => {
      if (/log_end|wood_end/i.test(name)) return "log_end";
      if (/log_wood|wood_log/i.test(name)) return "log";
      if (/deck_wood|deck/i.test(name)) return "deck";
      if (/door_wood|door/i.test(name)) return "door";
      if (/trim_wood|trim/i.test(name)) return "trim";
      return null;
    };
    const matProfile = (name) => {
      if (/stone|mortar/i.test(name)) return { strength: 3.8, roughMin: 0.72, roughMax: 0.98, nScale: 1.15, snow: 0.78, baseDrift: true };
      if (/shingle/i.test(name)) return { strength: 3.4, roughMin: 0.65, roughMax: 0.96, nScale: 0.95, snow: 0.95, baseDrift: false };
      if (/log_end|wood_end/i.test(name)) return { strength: 4.8, roughMin: 0.58, roughMax: 0.95, nScale: 1.70, snow: 0.15, baseDrift: false };
      if (/log_wood|wood_log/i.test(name)) return { strength: 4.5, roughMin: 0.52, roughMax: 0.94, nScale: 1.60, snow: 0.35, baseDrift: false };
      if (/door/i.test(name)) return { strength: 3.8, roughMin: 0.46, roughMax: 0.88, nScale: 1.35, snow: 0.10, baseDrift: false };
      if (/deck/i.test(name)) return { strength: 4.0, roughMin: 0.52, roughMax: 0.92, nScale: 1.45, snow: 0.30, baseDrift: false };
      if (/trim/i.test(name)) return { strength: 3.6, roughMin: 0.54, roughMax: 0.90, nScale: 1.40, snow: 0.38, baseDrift: false };
      return { strength: 2.4, roughMin: 0.62, roughMax: 0.92, nScale: 0.85, snow: 0.50, baseDrift: false };
    };

    const extWinTex = createExteriorWindowTex();
    const smokeTex = createSoftSmokeTex();

    modelExterior.traverse((o) => {
      if (!o.isMesh) return;
      extBeforeMeshes++;
      // Round 54: 112K 面 cabin_aaa.glb 改由轻量 36 面轮廓 ShadowProxy 投射 CSM 阴影（直省 ~336K 阴影面，轮廓 0 差异）
      o.castShadow = !isAAACabin;
      o.receiveShadow = true;
      const m = o.material;
      if (!m) return;
      if (m.name === "glass") {
        // 3A 级双层物理视差玻璃窗：外层 IOR 1.52 真实玻璃环境反射 + 窗角冰霜粗糙度，内层双平面视差暖室景深与壁炉跳动火光
        const g = new THREE.MeshPhysicalMaterial({
          color: 0x261a14,
          map: extWinTex,
          emissive: new THREE.Color(0xffb868),
          emissiveMap: extWinTex,
          emissiveIntensity: 1.32,
          roughness: 0.075,
          metalness: 0.04,
          ior: 1.52,
          clearcoat: 1.0,
          clearcoatRoughness: 0.055,
          envMapIntensity: 1.75,
        });
        const winTimeU = { value: 0 };
        extGlassTimeUniforms.push(winTimeU);
        g.customProgramCacheKey = () => "cabin_parallax_glass_v1";
        g.onBeforeCompile = (shader) => {
          shader.uniforms.uWinTime = winTimeU;
          shader.uniforms.uFrostDet = { value: stoneDetailNormTex };
          shader.vertexShader = shader.vertexShader
            .replace(
              "#include <common>",
              `#include <common>
              varying vec3 vWinWP;
              varying vec3 vWinWN;
              varying vec2 vWinUv;`,
            )
            .replace(
              "#include <worldpos_vertex>",
              `#include <worldpos_vertex>
              vWinWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
              vWinWN = normalize(mat3(modelMatrix) * objectNormal);
              vWinUv = uv;`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              "#include <common>",
              `#include <common>
              uniform float uWinTime;
              uniform sampler2D uFrostDet;
              varying vec3 vWinWP;
              varying vec3 vWinWN;
              varying vec2 vWinUv;`,
            )
            .replace(
              "#include <roughnessmap_fragment>",
              `#include <roughnessmap_fragment>
              // 窗框四角冰霜结晶：边缘粗糙度升高并微蓝，中央保持通透镜面反射户外极光雪山
              vec2 _wEdge = abs(vWinUv - 0.5) * 2.0;
              float _wCorner = smoothstep(0.58, 1.02, max(_wEdge.x, _wEdge.y) + (_wEdge.x * _wEdge.y) * 0.35);
              float _wFrostN = texture2D(uFrostDet, vWinUv * 6.5).a;
              float _wFrostMask = clamp(_wCorner * smoothstep(0.28, 0.78, _wFrostN), 0.0, 0.85);
              roughnessFactor = mix(roughnessFactor, 0.62, _wFrostMask);`,
            )
            .replace(
              "#include <emissivemap_fragment>",
              `#include <emissivemap_fragment>
              #ifdef USE_EMISSIVEMAP
                // 双层视差室内映射（Parallax Interior Mapping）：走过窗前时室内壁炉与挂饰随视角自然位移
                vec3 _wN = normalize(vWinWN);
                vec3 _wUp = (abs(_wN.y) < 0.92) ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
                vec3 _wTan = normalize(cross(_wUp, _wN));
                vec3 _wBitan = cross(_wN, _wTan);
                vec3 _wToCam = normalize(cameraPosition - vWinWP);
                float _wNz = max(abs(dot(_wToCam, _wN)), 0.32);
                vec2 _wPar = clamp(vec2(dot(_wToCam, _wTan), dot(_wToCam, _wBitan)) / _wNz, -0.55, 0.55);
                vec2 _uvDeep = clamp(vWinUv - _wPar * 0.22, 0.02, 0.98);
                vec2 _uvMid  = clamp(vWinUv - _wPar * 0.07, 0.01, 0.99);
                vec3 _roomDeep = texture2D(emissiveMap, _uvDeep).rgb;
                vec3 _roomMid  = texture2D(emissiveMap, _uvMid).rgb;
                // 壁炉暖光在深景房间内微幅摇曳 + 外层玻璃菲涅尔压暗透射凸显室外反光
                float _hearthPulse = 0.93 + 0.07 * sin(uWinTime * 4.9 + vWinWP.x * 2.3) + 0.03 * sin(uWinTime * 11.3);
                float _wFres = pow(1.0 - clamp(abs(dot(_wToCam, _wN)), 0.0, 1.0), 3.6);
                vec3 _parRoom = mix(_roomMid, _roomDeep * vec3(1.08, 0.96, 0.84) * _hearthPulse, 0.66);
                // 霜花边缘柔化室内暖光并透出淡青冰晶微光（R55 保持窗心通透暖琥珀火光感）
                vec3 _frostGlow = mix(_parRoom, _parRoom * 0.68 + vec3(0.06, 0.10, 0.16), _wFrostMask * ${isR55Cabin ? "0.45" : "0.72"});
                totalEmissiveRadiance = emissive * _frostGlow * (1.0 - _wFres * ${isR55Cabin ? "0.34" : "0.48"});
              #endif`,
            );
        };
        g.name = "glass-glow";
        o.material = g;
        o.castShadow = false;
        extGlassMats.push(g);
        return;
      }
      if (isR55Cabin && o.name === "Ext_PorchLanternBulb") {
        r55LanternBulbMat = new THREE.MeshStandardMaterial({
          name: "ext_lantern_bulb",
          color: 0xffe4aa,
          emissive: 0xffa642,
          emissiveIntensity: 3.2,
          roughness: 0.18,
          metalness: 0.0,
        });
        o.material = r55LanternBulbMat;
        o.castShadow = false;
        o.receiveShadow = false;
        o.userData.noBatch = true;
        return;
      }
      if (isR55Cabin && o.geometry?.attributes?.color && m.name !== "glass" && m.name !== "aaa_icicles") {
        // 激活 Cycles OPTIX 烘焙至 COLOR_0 的建筑阴角/檐下/踏步接触 AO
        m.vertexColors = true;
      }
      if (isAAACabin && m.name === "aaa_icicles") {
        // Blender 5.3 雕塑挂冰凌（4,900 tris）：通透结晶物理冰材质 + 高光清漆
        const iceMat = new THREE.MeshPhysicalMaterial({
          name: "aaa_icicles",
          color: 0xdff4ff,
          emissive: 0x355476,
          emissiveIntensity: 0.24,
          roughness: 0.065,
          metalness: 0.02,
          ior: 1.31,
          transparent: true,
          opacity: 0.86,
          clearcoat: 1.0,
          clearcoatRoughness: 0.045,
          envMapIntensity: 1.55,
        });
        o.material = iceMat;
        o.castShadow = false;
        o.receiveShadow = true;
        return;
      }
      if (isAAACabin && /^aaa_/i.test(m.name || "")) {
        // 完整保留 Blender 5.3 Cycles 2K/1K 烘焙的 Albedo / Tangent Normal / ORM 与原始 UV 展开，严禁程序化覆写
        if (fixedMats.has(m.uuid)) return;
        fixedMats.add(m.uuid);
        const targetAniso = lowSpec ? 4 : Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 8);
        for (const tk of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) {
          if (!m[tk]) continue;
          m[tk].colorSpace = tk === "map" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          m[tk].anisotropy = targetAniso;
          m[tk].needsUpdate = true;
        }
        if (m.aoMap) {
          m.aoMap.channel = 0;
          m.aoMapIntensity = 0.78;
        }
        const mn = m.name.toLowerCase();
        if (isR55Cabin) {
          // Round 55：严控室外深烟熏木/粗石 IBL 反射与霜雪冲白，彻底与山谷雪夜/白昼光照统一
          if (mn.includes("log_end")) {
            m.normalScale = new THREE.Vector2(1.18, 1.18);
            m.envMapIntensity = 0.42;
            injectCabinSnow(m, 0.08, false, { isWood: true, detailStrength: 0.16, detailScale: 5.5, frost: 0.10, damp: 0.30 });
          } else if (mn.includes("chinking")) {
            m.normalScale = new THREE.Vector2(0.85, 0.85);
            m.envMapIntensity = 0.38;
            injectCabinSnow(m, 0.08, false, { isStone: true, detailStrength: 0.14, detailScale: 6.5, frost: 0.12, damp: 0.18 });
          } else if (mn.includes("iron") || mn.includes("brass")) {
            m.normalScale = new THREE.Vector2(0.95, 0.95);
            enhanceOutdoorMetalMat(m, {
              warmRim: mn.includes("brass") ? 0.78 : 0.62,
              lunarRim: 0.72,
              metalBoost: mn.includes("brass") ? 2.25 : 1.95,
              roughMul: 0.82,
            });
          } else if (mn.includes("logs")) {
            m.normalScale = new THREE.Vector2(1.22, 1.22);
            m.envMapIntensity = 0.44;
            injectCabinSnow(m, 0.18, false, { isWood: true, detailStrength: 0.18, detailScale: 6.0, frost: 0.14, damp: 0.65 });
          } else if (mn.includes("stone")) {
            m.normalScale = new THREE.Vector2(1.30, 1.30);
            m.envMapIntensity = 0.46;
            injectCabinSnow(m, 0.30, true, { isStone: true, detailStrength: 0.24, detailScale: 4.8, frost: 0.22, damp: 0.82 });
          } else if (mn.includes("shingles")) {
            m.normalScale = new THREE.Vector2(1.24, 1.24);
            m.envMapIntensity = 0.42;
            injectCabinSnow(m, 0.26, false, { isWood: true, detailStrength: 0.18, detailScale: 5.2, frost: 0.18, damp: 0.40 });
          } else if (mn.includes("door")) {
            m.normalScale = new THREE.Vector2(1.12, 1.12);
            m.envMapIntensity = 0.46;
            injectCabinSnow(m, 0.05, false, { isWood: true, detailStrength: 0.14, detailScale: 6.0, frost: 0.08, damp: 0.22 });
          } else if (mn.includes("snow")) {
            m.normalScale = new THREE.Vector2(0.95, 0.95);
            m.envMapIntensity = 0.72;
            injectCabinSnow(m, 0.42, false, { isStone: true, detailStrength: 0.18, detailScale: 7.5, frost: 0.22, damp: 0.0 });
          }
          m.needsUpdate = true;
          return;
        }
        if (mn.includes("log_end")) {
          m.normalScale = new THREE.Vector2(1.28, 1.28);
          m.envMapIntensity = 0.78;
          injectCabinSnow(m, 0.12, false, { isWood: true, detailStrength: 0.22, detailScale: 5.5, frost: 0.18, damp: 0.35 });
        } else if (mn.includes("chinking")) {
          m.normalScale = new THREE.Vector2(0.85, 0.85);
          m.envMapIntensity = 0.72;
          injectCabinSnow(m, 0.14, false, { isStone: true, detailStrength: 0.18, detailScale: 6.5, frost: 0.22, damp: 0.20 });
        } else if (mn.includes("iron") || mn.includes("brass")) {
          m.normalScale = new THREE.Vector2(0.92, 0.92);
          m.envMapIntensity = mn.includes("brass") ? 1.15 : 0.95;
        } else if (mn.includes("logs")) {
          m.normalScale = new THREE.Vector2(1.25, 1.25);
          m.envMapIntensity = 0.85;
          injectCabinSnow(m, 0.26, false, { isWood: true, detailStrength: 0.22, detailScale: 6.2, frost: 0.24, damp: 0.72 });
        } else if (mn.includes("stone")) {
          m.normalScale = new THREE.Vector2(1.32, 1.32);
          m.envMapIntensity = 0.82;
          injectCabinSnow(m, 0.42, true, { isStone: true, detailStrength: 0.30, detailScale: 4.8, frost: 0.36, damp: 0.85 });
        } else if (mn.includes("shingles")) {
          m.normalScale = new THREE.Vector2(1.28, 1.28);
          m.envMapIntensity = 0.80;
          injectCabinSnow(m, 0.36, false, { isWood: true, detailStrength: 0.22, detailScale: 5.2, frost: 0.30, damp: 0.45 });
        } else if (mn.includes("door")) {
          m.normalScale = new THREE.Vector2(1.18, 1.18);
          m.envMapIntensity = 0.90;
          injectCabinSnow(m, 0.08, false, { isWood: true, detailStrength: 0.16, detailScale: 6.0, frost: 0.14, damp: 0.25 });
        } else if (mn.includes("snow")) {
          m.normalScale = new THREE.Vector2(1.05, 1.05);
          m.envMapIntensity = 0.95;
          // 为 Blender 雕塑厚雪檐叠加近景冰晶微闪点与冷蓝次表面散射阴影
          injectCabinSnow(m, 0.52, false, { isStone: true, detailStrength: 0.22, detailScale: 7.5, frost: 0.32, damp: 0.0 });
        }
        m.needsUpdate = true;
        return;
      }
      if (isR55Cabin) {
        // 保护 Hyper3D 提灯与原生精雕门环自带贴图与 UV；为 Hyper3D 锻铁提灯注入强金属质感与暖/冷高光
        if (!fixedMats.has(m.uuid)) {
          fixedMats.add(m.uuid);
          const targetAniso = lowSpec ? 4 : Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 8);
          for (const tk of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) {
            if (!m[tk]) continue;
            m[tk].anisotropy = targetAniso;
          }
          const isHyperLantern = /Hyper3D_PorchLantern/i.test(o.name || "") || /Hyper3D_PorchLantern/i.test(o.parent?.name || "");
          if (isHyperLantern) {
            m.metalness = Math.max(m.metalness ?? 0.85, 0.88);
            enhanceOutdoorMetalMat(m, { warmRim: 0.92, lunarRim: 0.76, metalBoost: 2.30, roughMul: 0.76 });
          } else {
            if (typeof m.envMapIntensity === "number") m.envMapIntensity = Math.min(m.envMapIntensity, 0.65);
          }
          m.needsUpdate = true;
        }
        return;
      }
      const wMode = woodModeFor(m.name || "");
      if (wMode) {
        // 对每个木质网格校正真实世界比例 UV（顺长轴无拉伸 / 端面切口同心圆居中）
        fixCabinWoodMeshUV(o, wMode);
      }
      if (fixedMats.has(m.uuid)) return;
      fixedMats.add(m.uuid);
      const prof = matProfile(m.name || "");
      if (wMode === "log" && pbrSuite?.wood_log) {
        // 接入标准离线扫描 wood_log PBR（albedo=sRGB, normal_gl=Linear +Y, orm=Linear R:AO G:Rough B:Metal）
        const wl = pbrSuite.wood_log.cloneWithRepeat(1.45, 1.45);
        wl.orm.channel = 0;
        m.color.setHex(0xffffff);
        m.map = wl.albedo;
        m.normalMap = wl.normal_gl;
        m.normalScale = new THREE.Vector2(1.45, 1.45);
        m.roughnessMap = wl.orm;
        m.aoMap = wl.orm;
        m.aoMapIntensity = 0.72;
        m.metalnessMap = wl.orm;
        m.roughness = 1.0;
        m.metalness = 0.04;
        m.envMapIntensity = 0.78;
        m.needsUpdate = true;
      } else if (wMode) {
        const set = getWoodPBR(wMode);
        m.color.setHex(0xffffff);
        m.map = set.map;
        m.normalMap = set.normalMap;
        m.normalScale = new THREE.Vector2(prof.nScale, prof.nScale);
        m.roughnessMap = set.roughnessMap;
        m.roughness = 1.0;
        m.metalness = 0.02;
        m.envMapIntensity = 0.85;
        m.needsUpdate = true;
      } else if (m.map) {
        m.map.anisotropy = 8;
        const badNormal = m.normalMap && m.normalMap.source === m.map.source;
        if (badNormal || !m.roughnessMap) {
          const cacheKey = (m.map.source?.uuid || m.map.uuid) + "_" + prof.strength;
          let pbr = pbrCache.get(cacheKey);
          if (!pbr) {
            pbr = deriveCabinPBR(m.map, prof);
            if (pbr) pbrCache.set(cacheKey, pbr);
          }
          if (pbr) {
            m.normalMap = pbr.normalMap;
            m.normalScale = new THREE.Vector2(prof.nScale, prof.nScale);
            m.roughnessMap = pbr.roughnessMap;
            m.roughness = 1.0;
          } else if (badNormal) {
            m.normalMap = null;
          }
        }
      }
      if (!/iron|reveal/i.test(m.name || "")) {
        const isStoneMat = /stone|mortar|chimney/i.test(m.name || "");
        injectCabinSnow(m, prof.snow, !!prof.baseDrift, {
          isWood: !!wMode,
          isStone: isStoneMat,
          detailStrength: wMode ? 0.36 : (isStoneMat ? 0.42 : 0.24),
          detailScale: wMode ? 5.8 : (isStoneMat ? 4.4 : 3.6),
          frost: isStoneMat ? 0.44 : (wMode ? 0.30 : 0.22),
          damp: (wMode || isStoneMat) ? 1.0 : 0.35,
        });
      }
    });

    // 3) 屋檐挂冰凌 + 有机厚雪檐 + 石基座积雪坡脚 + 烟囱防雪铁罩 + 门廊生活陈设
    const extBox = new THREE.Box3().setFromObject(modelExterior);
    const localMin = root.worldToLocal(extBox.min.clone());
    const localMax = root.worldToLocal(extBox.max.clone());
    const eaveY = localMin.y + (localMax.y - localMin.y) * 0.56;

    // Round 54/55: 为 cabin_aaa.glb 生成精准轮廓轻量 ShadowProxy，从室外 3 级 CSM 中减去高模阴影面
    if (isAAACabin) {
      const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      const proxyGroup = new THREE.Group();
      proxyGroup.name = "cabin-aaa-shadow-proxy";
      proxyGroup.userData.noBatch = true;
      proxyGroup.userData.noRefr = true;
      const proxyMeshes = [];
      if (isR55Cabin) {
        const wallBox = new THREE.Mesh(new THREE.BoxGeometry(8.48, 3.45, 6.48), proxyMat);
        wallBox.position.set(0, 1.725, 0);
        const shape = new THREE.Shape();
        shape.moveTo(-4.15, 0);
        shape.lineTo(4.15, 0);
        shape.lineTo(0, 2.05);
        shape.closePath();
        const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 9.75, bevelEnabled: false });
        roofGeo.translate(0, 0, -9.75 * 0.5);
        roofGeo.rotateY(Math.PI * 0.5);
        const roofMesh = new THREE.Mesh(roofGeo, proxyMat);
        roofMesh.position.set(0, 3.25, 0);
        const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(8.90, 0.45, 2.35), proxyMat);
        porchRoof.position.set(0, 3.12, 4.35);
        const chimneyProxy = new THREE.Mesh(new THREE.BoxGeometry(1.18, 6.80, 0.92), proxyMat);
        chimneyProxy.position.set(-0.58, 3.50, -3.38);
        proxyMeshes.push(wallBox, roofMesh, porchRoof, chimneyProxy);
      } else {
        const cx = (localMin.x + localMax.x) * 0.5;
        const cz = (localMin.z + localMax.z) * 0.5;
        const wx = Math.max(2.0, (localMax.x - localMin.x) * 0.88);
        const wz = Math.max(2.0, (localMax.z - localMin.z) * 0.86);
        const wallH = Math.max(1.2, eaveY - localMin.y + 0.15);
        const roofH = Math.max(0.8, localMax.y - eaveY - 0.15);
        const wallBox = new THREE.Mesh(new THREE.BoxGeometry(wx, wallH, wz), proxyMat);
        wallBox.position.set(cx, localMin.y + wallH * 0.5, cz);
        const ridgeAlongX = wx >= wz;
        const rw = (localMax.x - localMin.x) * 0.98;
        const rd = (localMax.z - localMin.z) * 0.96;
        const shape = new THREE.Shape();
        const halfSpan = (ridgeAlongX ? rd : rw) * 0.5;
        shape.moveTo(-halfSpan, 0);
        shape.lineTo(halfSpan, 0);
        shape.lineTo(0, roofH);
        shape.closePath();
        const ridgeLen = ridgeAlongX ? rw : rd;
        const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: ridgeLen, bevelEnabled: false });
        roofGeo.translate(0, 0, -ridgeLen * 0.5);
        if (ridgeAlongX) roofGeo.rotateY(Math.PI * 0.5);
        const roofMesh = new THREE.Mesh(roofGeo, proxyMat);
        roofMesh.position.set(cx, eaveY, cz);
        const chimneyProxy = new THREE.Mesh(new THREE.BoxGeometry(0.92, roofH + 1.15, 0.92), proxyMat);
        chimneyProxy.position.set(cx - wx * 0.24, eaveY + roofH * 0.45, cz - wz * 0.18);
        proxyMeshes.push(wallBox, roofMesh, chimneyProxy);
      }
      for (const pm of proxyMeshes) {
        pm.castShadow = true;
        pm.receiveShadow = false;
        pm.userData.noBatch = true;
        pm.userData.noRefr = true;
        proxyGroup.add(pm);
      }
      root.add(proxyGroup);
    }

    // 3a) 共用室外北欧精修全 PBR 材质（消灭门廊所有纯色无贴图塑料块；交互首屏可延迟至就绪后分拍补齐）
    const trimPbr = deferPorchWoodPBR ? null : getWoodPBR("trim");
    const endPbr = deferPorchWoodPBR ? null : getWoodPBR("log_end");
    const ironExtMat = new THREE.MeshStandardMaterial({
      color: 0x262a31, roughness: 0.42, metalness: 0.86,
      normalMap: metalDetailNormTex, normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: metalDetailNormTex, envMapIntensity: 1.15,
    });
    const brassExtMat = new THREE.MeshStandardMaterial({
      color: 0xc99c4e, roughness: 0.30, metalness: 0.90,
      normalMap: metalDetailNormTex, normalScale: new THREE.Vector2(0.28, 0.28),
      envMapIntensity: 1.30,
    });
    const oakExtMat = new THREE.MeshStandardMaterial({
      color: 0xe6d6c4, map: trimPbr?.map || null, normalMap: trimPbr?.normalMap || woodDetailNormTex,
      normalScale: new THREE.Vector2(1.25, 1.25), roughnessMap: trimPbr?.roughnessMap || null,
      roughness: trimPbr ? 1.0 : 0.78, metalness: 0.02, envMapIntensity: 0.85,
    });
    const barkExtMat = new THREE.MeshStandardMaterial({
      color: 0xb89678, map: trimPbr?.map || null, normalMap: woodDetailNormTex,
      normalScale: new THREE.Vector2(1.45, 1.45), roughness: 0.92, metalness: 0.0,
    });
    const cutWoodMat = new THREE.MeshStandardMaterial({
      color: 0xf2dfc6, map: endPbr?.map || null, normalMap: endPbr?.normalMap || woodDetailNormTex,
      normalScale: new THREE.Vector2(1.25, 1.25), roughnessMap: endPbr?.roughnessMap || null,
      roughness: endPbr ? 1.0 : 0.84, metalness: 0.0,
    });
    const applyTrimPbrToPorch = (tPbr) => {
      if (!tPbr) return;
      oakExtMat.map = tPbr.map;
      oakExtMat.normalMap = tPbr.normalMap;
      oakExtMat.roughnessMap = tPbr.roughnessMap;
      oakExtMat.roughness = 1.0;
      oakExtMat.needsUpdate = true;
      barkExtMat.map = tPbr.map;
      barkExtMat.needsUpdate = true;
    };
    const applyEndPbrToPorch = (ePbr) => {
      if (!ePbr) return;
      cutWoodMat.map = ePbr.map;
      cutWoodMat.normalMap = ePbr.normalMap;
      cutWoodMat.roughnessMap = ePbr.roughnessMap;
      cutWoodMat.roughness = 1.0;
      cutWoodMat.needsUpdate = true;
    };
    if (!deferPorchWoodPBR) {
      _porchWoodWarmed = true;
    } else {
      _ensurePorchWoodPBRSyncImpl = () => {
        if (_porchWoodWarmed) return false;
        _porchWoodWarmed = true;
        applyTrimPbrToPorch(getWoodPBR("trim"));
        applyEndPbrToPorch(getWoodPBR("log_end"));
        return true;
      };
      _warmPorchWoodPBRImpl = () => {
        if (_porchWoodWarmed) return Promise.resolve(false);
        if (_porchWoodWarmPromise) return _porchWoodWarmPromise;
        _porchWoodWarmPromise = (async () => {
          const [tPbr, ePbr] = await Promise.all([
            Object.prototype.hasOwnProperty.call(woodPBRCache, "trim") ? woodPBRCache.trim : buildCabinWoodPBRAsync("trim"),
            Object.prototype.hasOwnProperty.call(woodPBRCache, "log_end") ? woodPBRCache.log_end : buildCabinWoodPBRAsync("log_end"),
          ]);
          if (!_porchWoodWarmed) {
            if (!Object.prototype.hasOwnProperty.call(woodPBRCache, "trim")) woodPBRCache.trim = tPbr;
            if (!Object.prototype.hasOwnProperty.call(woodPBRCache, "log_end")) woodPBRCache.log_end = ePbr;
            applyTrimPbrToPorch(woodPBRCache.trim);
            applyEndPbrToPorch(woodPBRCache.log_end);
            _porchWoodWarmed = true;
          }
          return true;
        })();
        return _porchWoodWarmPromise;
      };
    }
    const pineExtMat = new THREE.MeshStandardMaterial({
      color: 0x224a2e, roughness: 0.84, normalMap: woodDetailNormTex, normalScale: new THREE.Vector2(0.75, 0.75),
    });
    const redExtMat = new THREE.MeshStandardMaterial({
      color: 0x942424, roughness: 0.64, normalMap: woodDetailNormTex, normalScale: new THREE.Vector2(0.35, 0.35),
    });
    const matExtMat = new THREE.MeshStandardMaterial({
      color: 0x6b5039, roughness: 0.95, normalMap: stoneDetailNormTex, normalScale: new THREE.Vector2(1.15, 1.15),
    });
    const snowDriftExtMat = new THREE.MeshStandardMaterial({
      color: 0xdce7f3, roughness: 0.86, metalness: 0.0,
      map: pbrSuite?.snow?.albedo || null,
      normalMap: pbrSuite?.snow?.normal_gl || stoneDetailNormTex,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: pbrSuite?.snow?.orm || null,
    });
    injectCabinSnow(oakExtMat, 0.55, false, { isWood: true, damp: 0.85 });
    injectCabinSnow(barkExtMat, 0.65, false, { isWood: true, damp: 0.9 });
    injectCabinSnow(snowDriftExtMat, 0.95, true, { isStone: true, detailScale: 6.5, detailStrength: 0.25, frost: 0.35, damp: 0.0 });

    const addExt = (mesh, px, py, pz, rx = 0, ry = 0, rz = 0, cast = true, recv = true) => {
      mesh.position.set(px, py, pz);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = cast;
      mesh.receiveShadow = recv;
      modelExterior.add(mesh);
      return mesh;
    };

    // 3b) 外部石砌烟囱顶（R55 同轴石烟囱 X=-0.58, Z=-3.38, Y=6.95 已内置精雕铁帽；旧版补程序化铁帽）
    const chX = isR55Cabin ? -0.58 : 1.50;
    const chZ = isR55Cabin ? -3.38 : -0.95;
    const chTopY = isR55Cabin ? 6.95 : 6.24;
    if (!isR55Cabin) {
      addExt(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.96), ironExtMat), chX, chTopY, chZ);
      for (const [sx, sz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) {
        addExt(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.36, 6), ironExtMat), chX + sx, chTopY + 0.18, chZ + sz);
      }
      const chCap = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.28, 4), ironExtMat);
      addExt(chCap, chX, chTopY + 0.44, chZ, 0, Math.PI / 4, 0);
    }

    // 3c) 烟囱动态炊烟粒子 + 偶发上升火星（实时联动室内壁炉 3 档火候）
    const smCount = 52;
    const smPos = new Float32Array(smCount * 3);
    const smSeeds = [];
    for (let i = 0; i < smCount; i++) {
      smSeeds.push(i / smCount);
      smPos[i * 3] = chX;
      smPos[i * 3 + 1] = chTopY + 0.25 + (i / smCount) * 5.2;
      smPos[i * 3 + 2] = chZ;
    }
    const smGeo = new THREE.BufferGeometry();
    smGeo.setAttribute("position", new THREE.BufferAttribute(smPos, 3));
    const smMat = new THREE.PointsMaterial({
      map: smokeTex,
      color: 0xd4e2f2,
      size: 1.55,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    chimneySmoke = new THREE.Points(smGeo, smMat);
    chimneySmoke.name = "cabin-chimney-smoke";
    chimneySmoke.userData.noBatch = true;
    chimneySmoke.userData.seeds = smSeeds;
    chimneySmoke.userData.origin = { x: chX, y: chTopY + 0.28, z: chZ };
    modelExterior.add(chimneySmoke);

    const spCount = 14;
    const spPos = new Float32Array(spCount * 3);
    const spSeeds = [];
    for (let i = 0; i < spCount; i++) {
      spSeeds.push((i * 0.618) % 1);
      spPos[i * 3] = chX;
      spPos[i * 3 + 1] = chTopY + 0.3;
      spPos[i * 3 + 2] = chZ;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3));
    const spMat = new THREE.PointsMaterial({
      map: smokeTex,
      color: 0xffa648,
      size: 0.22,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    chimneySparks = new THREE.Points(spGeo, spMat);
    chimneySparks.name = "cabin-chimney-sparks";
    chimneySparks.userData.noBatch = true;
    chimneySparks.userData.seeds = spSeeds;
    chimneySparks.userData.origin = { x: chX, y: chTopY + 0.30, z: chZ };
    modelExterior.add(chimneySparks);

    // 3d) 紧贴门廊屋檐前缘的微起伏自然雪檐 + 低矮不规则贴墙雪裙（杜绝光滑椭球“大面包”雪堆和转角错位）
    function makeSnowRoll(len, r) {
      const g = new THREE.CylinderGeometry(r, r * 0.82, len, 10, 20);
      g.rotateZ(Math.PI / 2);
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const px = pa.getX(i), py = pa.getY(i), pz = pa.getZ(i);
        const w = Math.sin(px * 2.4) * 0.022 + Math.cos(px * 5.7) * 0.012;
        pa.setXYZ(i, px, py * 0.62 + w, pz * 0.92);
      }
      g.computeVertexNormals();
      return new THREE.Mesh(g, snowDriftExtMat);
    }
    if (!isAAACabin) {
      addExt(makeSnowRoll(6.55, 0.085), 0, 2.61, 3.66, 0, 0, 0, false, true);
      addExt(makeSnowRoll(7.75, 0.095), 0, 2.72, -3.10, 0, 0, 0, false, true);
    }

    // 紧贴石基座四边墙根的粗糙不规则雪坡裙边（高度极克制，与地形自然融合）
    function makeRoughSnowSkirt(w, h, d, seed) {
      const g = new THREE.BoxGeometry(w, h, d, 14, 4, 6);
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        let px = pa.getX(i), py = pa.getY(i), pz = pa.getZ(i);
        const topF = (py + h / 2) / h;
        const n = Math.sin(px * 2.3 + seed) * Math.cos(pz * 3.1 + seed) * 0.055 + Math.sin(px * 6.1 + pz * 4.5) * 0.022;
        // 顶部向墙边收窄成自然坡面
        pz *= 1.0 - topF * 0.45;
        py += n * topF;
        pa.setXYZ(i, px, py, pz);
      }
      g.computeVertexNormals();
      return new THREE.Mesh(g, snowDriftExtMat);
    }
    if (isR55Cabin) {
      addExt(makeRoughSnowSkirt(9.2, 0.24, 0.68, 1.2), 0, 0.11, -3.52, 0, 0, 0, false, true);
      addExt(makeRoughSnowSkirt(0.68, 0.24, 7.6, 2.7), -4.52, 0.11, 0.10, 0, 0, 0, false, true);
      addExt(makeRoughSnowSkirt(0.68, 0.24, 7.6, 4.1), 4.52, 0.11, 0.10, 0, 0, 0, false, true);
    } else {
      addExt(makeRoughSnowSkirt(7.8, 0.24, 0.68, 1.2), 0, 0.11, -3.12, 0, 0, 0, false, true);
      addExt(makeRoughSnowSkirt(0.65, 0.24, 5.8, 2.7), -4.02, 0.11, -0.1, 0, 0, 0, false, true);
      addExt(makeRoughSnowSkirt(0.65, 0.24, 5.8, 4.1), 4.02, 0.11, -0.1, 0, 0, 0, false, true);
    }

    // 3e) 门廊生活化陈设（精准落在甲板顶面 Y = 0.50，避开门中轴通道 X ∈ [-0.85, +0.85]）
    const DECK_Y = 0.50;
    // ① 门廊壁挂锻铁暖光提灯（R55 已在 GLB 内置 Hyper3D 锻铁提灯，仅叠一缕极柔暖雾光晕）
    if (isR55Cabin) {
      const porchHalo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: smokeTex,
        color: 0xffba64,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      porchHalo.position.set(0.98, 2.50, 3.40);
      porchHalo.scale.setScalar(0.46);
      porchHalo.userData.noBatch = true;
      modelExterior.add(porchHalo);
    } else {
      addExt(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.04), ironExtMat), 0.96, 2.04, 2.92);
      addExt(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.24), ironExtMat), 0.96, 2.11, 3.04);
      addExt(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 6), ironExtMat), 0.96, 2.03, 3.14);
      addExt(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.16, 8), ironExtMat), 0.96, 1.90, 3.14);
      const lanternCoreMat = new THREE.MeshStandardMaterial({
        color: 0xffe4aa,
        emissive: 0xffa642,
        emissiveIntensity: 3.2,
        roughness: 0.2,
      });
      const porchLanternCore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.040, 0.12, 10), lanternCoreMat);
      porchLanternCore.userData.noBatch = true;
      addExt(porchLanternCore, 0.96, 1.91, 3.14, 0, 0, 0, false, false);
      const porchHalo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: smokeTex,
        color: 0xffba64,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      porchHalo.position.set(0.96, 1.91, 3.14);
      porchHalo.scale.setScalar(0.55);
      porchHalo.userData.noBatch = true;
      modelExterior.add(porchHalo);
    }

    // ② 门廊左侧屋檐下整齐码放的劈柴堆（带顶部薄积雪）
    const pileX = isR55Cabin ? -3.32 : -2.35;
    const pileZ = isR55Cabin ? 3.82 : 3.20;
    addExt(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.34), oakExtMat), pileX, DECK_Y + 0.02, pileZ);
    const logRows = [5, 4, 3];
    let prng = 3031;
    const prnd = () => ((prng = (prng * 16807) % 2147483647) / 2147483647);
    logRows.forEach((cnt, r) => {
      for (let i = 0; i < cnt; i++) {
        const lx = pileX + (i - (cnt - 1) / 2) * 0.165 + (prnd() - 0.5) * 0.014;
        const ly = DECK_Y + 0.095 + r * 0.125;
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.42, 7), barkExtMat);
        addExt(log, lx, ly, pileZ + (prnd() - 0.5) * 0.03, Math.PI / 2, (prnd() - 0.5) * 0.08, 0);
        const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.425, 7), cutWoodMat);
        addExt(endCap, lx, ly, pileZ + (prnd() - 0.5) * 0.03, Math.PI / 2, 0, 0, false, true);
      }
    });
    const pileSnow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 7), snowDriftExtMat);
    pileSnow.scale.set(1.25, 0.22, 0.62);
    addExt(pileSnow, pileX, DECK_Y + 0.43, pileZ, 0, 0, 0, false, true);

    // ③ 门廊右侧实木长凳
    const bX = isR55Cabin ? 3.16 : 2.16;
    const bZ = isR55Cabin ? 4.18 : 3.32;
    addExt(new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.055, 0.38), oakExtMat), bX, DECK_Y + 0.44, bZ);
    for (const [lx, lz] of [[-0.44, -0.13], [0.44, -0.13], [-0.44, 0.13], [0.44, 0.13]]) {
      addExt(new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.42, 0.065), oakExtMat), bX + lx, DECK_Y + 0.21, bZ + lz);
    }
    addExt(new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.045), oakExtMat), bX, DECK_Y + 0.15, bZ);

    // ④ 倚在右前外墙的老式木滑雪板与竹杖
    const skiBaseX = isR55Cabin ? 3.88 : 2.98;
    const skiBaseZ = isR55Cabin ? 3.68 : 3.16;
    for (const sx of [-0.075, 0.075]) {
      addExt(new THREE.Mesh(new THREE.BoxGeometry(0.095, 1.54, 0.022), redExtMat), skiBaseX + sx, DECK_Y + 0.76, skiBaseZ, -0.14, 0.08, 0.02);
      addExt(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1.24, 6), cutWoodMat), skiBaseX + 0.16 + sx * 0.4, DECK_Y + 0.61, skiBaseZ + 0.02, -0.13, 0, 0.04);
    }

    // ⑤ 门口编织踏雪门垫
    addExt(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.016, 0.54), matExtMat), 0, DECK_Y + 0.008, isR55Cabin ? 3.88 : 3.30, 0, 0, 0, false, true);

    // ⑥ 正门外侧松枝圣诞花环 + ⑥b 旧建筑程序化细部（R55 已在 GLB 一体精雕并挂于 DoorPivot 随门旋转）
    if (!isR55Cabin) {
      const wreath = new THREE.Group();
      wreath.name = "door-christmas-wreath";
      wreath.position.set(0, 1.78, 2.965);
      wreath.userData.noBatch = true;

      const wreathProc = new THREE.Group();
      wreathProc.name = "door-wreath-procedural";
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.062, 10, 28), pineExtMat);
      ring.castShadow = true;
      wreathProc.add(ring);
      // 立体松针层次外圈
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.042, 8, 22), pineExtMat);
      ring2.position.z = 0.022;
      wreathProc.add(ring2);
      // 红丝带蝴蝶结与垂带
      const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.019, 6, 14), redExtMat);
      bowL.position.set(-0.052, -0.24, 0.045);
      bowL.rotation.z = 0.35;
      const bowR = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.019, 6, 14), redExtMat);
      bowR.position.set(0.052, -0.24, 0.045);
      bowR.rotation.z = -0.35;
      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.13, 0.014), redExtMat);
      tailL.position.set(-0.035, -0.33, 0.040);
      tailL.rotation.z = -0.18;
      const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.13, 0.014), redExtMat);
      tailR.position.set(0.035, -0.33, 0.040);
      tailR.rotation.z = 0.18;
      wreathProc.add(bowL, bowR, tailL, tailR);
      // 金珠与冬青红果装饰（略带柔和自发光便于雪夜辨识）
      const berryGoldMat = brassExtMat.clone();
      berryGoldMat.emissive = new THREE.Color(0x5a3a10);
      berryGoldMat.emissiveIntensity = 0.45;
      for (let b = 0; b < 8; b++) {
        const a = (b / 8) * Math.PI * 2 + 0.2;
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), b % 2 ? berryGoldMat : redExtMat);
        berry.position.set(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0.062);
        wreathProc.add(berry);
      }
      wreath.add(wreathProc);

      // Phase 3 Hero GLB 花环容器（minY=0 底部对齐至 -0.35m，与门面精准贴合）
      const wreathGlb = new THREE.Group();
      wreathGlb.name = "door-wreath-glb";
      wreathGlb.position.set(0, -0.36, 0.072);
      wreathGlb.userData.noBatch = true;
      wreathGlb.visible = false;
      wreath.add(wreathGlb);
      if (heroAssets && typeof heroAssets.bindSlot === "function") {
        heroAssets.bindSlot("cabin_wreath", {
          proceduralGroup: wreathProc,
          glbGroup: wreathGlb,
        });
      }

      // 门板右侧复古黄铜门把手与锁板（始终保留）
      const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.018), brassExtMat);
      lockPlate.position.set(0.36, -0.44, 0.012);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.15, 10), brassExtMat);
      handle.position.set(0.36, -0.44, 0.042);
      wreath.add(lockPlate, handle);
      modelExterior.add(wreath);

      // ⑥b 3A 建筑榫卯与锻铁细节升级（旧版程序化补充）
      for (const px of [-3.12, -1.02, 1.02, 3.12]) {
        addExt(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), ironExtMat), px, DECK_Y + 0.06, 3.56);
        addExt(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.26), ironExtMat), px, DECK_Y + 2.02, 3.56);
        for (const bx of [-1, 1]) {
          if ((px < -3.0 && bx < 0) || (px > 3.0 && bx > 0)) continue;
          addExt(
            new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.08), oakExtMat),
            px + bx * 0.22, DECK_Y + 1.84, 3.56,
            0, 0, bx * 0.78,
          );
        }
      }
      for (let r = 0; r < 13; r++) {
        const rx = -3.18 + (r / 12) * 6.36;
        addExt(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.34), oakExtMat), rx, 2.51, 3.58, 0.22, 0, 0);
      }
      for (const wx of [-2.05, 2.05]) {
        addExt(new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.16), oakExtMat), wx, 1.12, 2.96);
        addExt(new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.05, 0.12), snowDriftExtMat), wx, 1.175, 2.98, 0, 0, 0, false, true);
        for (const side of [-1, 1]) {
          const sx = wx + side * 0.68;
          addExt(new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.18, 0.042), oakExtMat), sx, 1.72, 2.94);
          for (const hy of [-0.36, 0.36]) {
            addExt(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.052), ironExtMat), sx - side * 0.04, 1.72 + hy, 2.945);
          }
        }
      }
      addExt(new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.09, 1.06), ironExtMat), chX, chTopY - 0.08, chZ);
      addExt(new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.84), ironExtMat), chX, chTopY + 0.18, chZ);
    }

    // ⑦ 浓郁圣诞盛装：屋檐/栏杆/立柱/窗台松枝花环 + 180 颗呼吸圣诞串灯 + 2.15m 户外圣诞树与礼盒 + 复古驯鹿雪橇
    {
      const garlandPineMat = new THREE.MeshStandardMaterial({ color: 0x163222, roughness: 0.94, metalness: 0.0 });
      const garlandWireMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.85, metalness: 0.35 });
      const ribbonRedMat = new THREE.MeshStandardMaterial({ color: 0x7a171c, roughness: 0.78, emissive: 0x1c0304, emissiveIntensity: 0.14 });
      const goldOrnMat = new THREE.MeshStandardMaterial({ color: 0xd4a44a, roughness: 0.28, metalness: 0.9, emissive: 0x3b2406, emissiveIntensity: 0.26 });
      const sleighWoodMat = new THREE.MeshStandardMaterial({ color: 0x7b1d1b, roughness: 0.52, metalness: 0.1 });

      const bulbPositions = [];
      const bulbColors = [];
      const festivalPalette = [
        new THREE.Color(0xffd692), // 暖白金
        new THREE.Color(0xffb454), // 琥珀暖金
        new THREE.Color(0xffe6b8), // 烛光暖白
        new THREE.Color(0xd9483b), // 柔和圣诞绛红
        new THREE.Color(0xffca74), // 暖黄金
      ];

      // 7a) 门廊前檐波浪形细藤绳 + InstancedMesh 真实深冷杉针叶松簇 + 小铜铃 + 暖金呼吸串灯
      const sprigMatrices = [];
      const sprigM4 = new THREE.Matrix4();
      const sprigPos = new THREE.Vector3();
      const sprigQuat = new THREE.Quaternion();
      const sprigEuler = new THREE.Euler();
      const sprigScale = new THREE.Vector3();
      const swagSpans = isR55Cabin
        ? [
            [-4.32, -2.96, 2.86, 2.62, 5.42],
            [-2.96, -1.60, 2.86, 2.62, 5.42],
            [1.60, 2.96, 2.86, 2.62, 5.42],
            [2.96, 4.32, 2.86, 2.62, 5.42],
          ]
        : Array.from({ length: 5 }, (_, s) => [
            -3.22 + (s / 5) * 6.44,
            -3.22 + ((s + 1) / 5) * 6.44,
            2.54,
            2.28,
            3.64,
          ]);
      swagSpans.forEach(([x0, x1, yHi, yLo, zEave], s) => {
        const xm = (x0 + x1) * 0.5;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(x0, yHi, zEave),
          new THREE.Vector3(xm, yLo, zEave + 0.03),
          new THREE.Vector3(x1, yHi, zEave),
        ]);
        addExt(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.011, 6, false), garlandWireMat), 0, 0, 0, 0, 0, 0, false, false);
        for (let k = 0; k < 28; k++) {
          const u = k / 27;
          const pt = curve.getPoint(u);
          const seed = s * 37 + k * 13;
          sprigPos.set(
            pt.x + Math.sin(seed * 1.7) * 0.025,
            pt.y + Math.cos(seed * 2.3) * 0.028,
            pt.z + Math.sin(seed * 3.1) * 0.025,
          );
          sprigEuler.set(
            (Math.sin(seed * 4.1) * 0.75),
            (Math.cos(seed * 2.9) * 1.4),
            (Math.sin(seed * 5.3) * 0.9),
          );
          sprigQuat.setFromEuler(sprigEuler);
          const sc = 0.78 + (seed % 7) * 0.065;
          sprigScale.set(sc, sc * 1.15, sc * 0.85);
          sprigM4.compose(sprigPos, sprigQuat, sprigScale);
          sprigMatrices.push(sprigM4.clone());
        }
        addExt(new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 5), goldOrnMat), xm, yLo - 0.06, zEave + 0.06, 0, 0, 0, false, false);
        for (let b = 0; b <= 9; b++) {
          const pt = curve.getPoint(b / 9);
          bulbPositions.push(pt.x, pt.y - 0.032, pt.z + 0.045);
          bulbColors.push(festivalPalette[(s * 11 + b) % festivalPalette.length]);
        }
      });
      if (isR55Cabin) {
        // 中央双坡人字门头斜檐暖金呼吸串灯
        for (let i = 0; i <= 16; i++) {
          const u = i / 16;
          const lx = -1.62 + u * 3.24;
          const gableT = 1.0 - Math.abs(u - 0.5) * 2.0;
          const ly = 2.90 + gableT * 0.94;
          bulbPositions.push(lx, ly, 5.50);
          bulbColors.push(festivalPalette[(i * 3) % festivalPalette.length]);
        }
      }
      if (sprigMatrices.length > 0) {
        const sprigGeo = new THREE.ConeGeometry(0.036, 0.13, 5);
        const sprigInst = new THREE.InstancedMesh(sprigGeo, garlandPineMat, sprigMatrices.length);
        sprigInst.name = "cabin-porch-pine-sprigs";
        for (let i = 0; i < sprigMatrices.length; i++) sprigInst.setMatrixAt(i, sprigMatrices[i]);
        sprigInst.instanceMatrix.needsUpdate = true;
        sprigInst.castShadow = false;
        sprigInst.receiveShadow = true;
        sprigInst.userData.noBatch = true;
        modelExterior.add(sprigInst);
      }
      // 主屋正前斜坡屋檐灯串（双坡轮廓灯光，雪夜极具辨识度）
      for (let i = 0; i <= 26; i++) {
        const u = i / 26;
        const lx = isR55Cabin ? (-4.68 + u * 9.36) : (-3.85 + u * 7.70);
        const ridgeT = 1.0 - Math.abs(u - 0.5) * 2.0;
        const ly = isR55Cabin ? (3.28 + ridgeT * 2.15) : (2.76 + ridgeT * 1.95);
        bulbPositions.push(lx, ly, isR55Cabin ? 3.56 : 3.16);
        bulbColors.push(festivalPalette[i % festivalPalette.length]);
      }

      // 7b) 门廊立柱保留精致暖金呼吸灯珠
      const postXs = isR55Cabin ? [-4.10, -1.55, 1.55, 4.10] : [-3.12, -1.02, 1.02, 3.12];
      const postZ = isR55Cabin ? 5.12 : 3.56;
      const postRad = isR55Cabin ? 0.135 : 0.105;
      for (const px of postXs) {
        for (let k = 1; k < 10; k += 2) {
          const t = k / 10;
          const a = t * Math.PI * 4.5;
          bulbPositions.push(px + Math.cos(a) * postRad, DECK_Y + 0.25 + t * (isR55Cabin ? 2.02 : 1.78), postZ + Math.sin(a) * postRad);
          bulbColors.push(festivalPalette[(k + Math.abs(Math.round(px))) % festivalPalette.length]);
        }
      }

      // 7c) 门廊左侧覆雪户外圣诞树 + 顶星 + 红金礼盒堆
      const tx = isR55Cabin ? -2.72 : -2.22;
      const tz = isR55Cabin ? 4.62 : 3.92;
      const porchTreeRoot = new THREE.Group();
      porchTreeRoot.name = "porch-christmas-tree-slot";
      porchTreeRoot.position.set(tx, DECK_Y, tz);
      porchTreeRoot.userData.noBatch = true;
      modelExterior.add(porchTreeRoot);

      const porchTreeProc = new THREE.Group();
      porchTreeProc.name = "porch-christmas-tree-procedural";
      porchTreeProc.userData.noBatch = true;
      const addPorchTreeProc = (mesh, ox, oy, oz, rx = 0, ry = 0, rz = 0, cast = true, recv = true) => {
        mesh.position.set(ox, oy, oz);
        mesh.rotation.set(rx, ry, rz);
        mesh.castShadow = cast;
        mesh.receiveShadow = recv;
        mesh.userData.noBatch = true;
        porchTreeProc.add(mesh);
      };
      addPorchTreeProc(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.24, 10), oakExtMat), 0, 0.12, 0);
      addPorchTreeProc(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.068, 1.56, 8), barkExtMat), 0, 0.94, 0);
      const tiers = 6;
      for (let ti = 0; ti < tiers; ti++) {
        const u = ti / (tiers - 1);
        const tyLocal = 0.48 + u * 1.24;
        const rad = 0.56 * (1.0 - u * 0.72);
        const branches = 7 - Math.floor(u * 2);
        for (let b = 0; b < branches; b++) {
          const ang = (b / branches) * Math.PI * 2 + ti * 0.7;
          const bx = Math.cos(ang) * rad * 0.52;
          const bz = Math.sin(ang) * rad * 0.52;
          const br = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.36, rad * 0.95, 6), garlandPineMat);
          addPorchTreeProc(br, bx, tyLocal, bz, Math.sin(ang) * 0.85, ang, -Math.cos(ang) * 0.85);
          const bs = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.22, 6, 5), snowDriftExtMat);
          bs.scale.set(1.2, 0.42, 1.2);
          addPorchTreeProc(bs, bx, tyLocal + 0.07, bz, 0, 0, 0, false, true);
          if ((ti + b) % 2 === 0) {
            addPorchTreeProc(new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 5), b % 2 ? goldOrnMat : ribbonRedMat),
              Math.cos(ang) * rad * 0.85, tyLocal - 0.03, Math.sin(ang) * rad * 0.85, 0, 0, 0, false, false);
          }
          // 璀璨圣诞串灯灯珠环绕树冠保留，与 3A 树体完美融合
          bulbPositions.push(tx + Math.cos(ang + 0.28) * rad * 0.92, DECK_Y + tyLocal, tz + Math.sin(ang + 0.28) * rad * 0.92);
          bulbColors.push(festivalPalette[(ti * 5 + b) % festivalPalette.length]);
        }
      }
      extTreeStarMat = new THREE.MeshStandardMaterial({
        color: 0xffe082, emissive: 0xffb838, emissiveIntensity: 2.2, roughness: 0.22, metalness: 0.65,
      });
      const starMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), extTreeStarMat);
      starMesh.scale.set(1.0, 1.32, 0.36);
      addPorchTreeProc(starMesh, 0, 1.90, 0, 0, 0, 0, false, false);

      // 树脚 3 件兜底礼盒（GLB 已内置 3 件精雕蝴蝶结礼盒，切换时整体替换）
      const treeFootGifts = [
        { x: 0.42, z: 0.24, w: 0.28, h: 0.22, d: 0.24, ry: 0.25, m: ribbonRedMat, r: goldOrnMat },
        { x: -0.36, z: 0.32, w: 0.24, h: 0.26, d: 0.24, ry: -0.32, m: garlandPineMat, r: ribbonRedMat },
        { x: 0.08, z: 0.44, w: 0.22, h: 0.16, d: 0.20, ry: 0.12, m: goldOrnMat, r: ribbonRedMat },
      ];
      for (const g of treeFootGifts) {
        addPorchTreeProc(new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, g.d), g.m), g.x, g.h * 0.5, g.z, 0, g.ry, 0);
        addPorchTreeProc(new THREE.Mesh(new THREE.BoxGeometry(0.032, g.h + 0.01, g.d + 0.014), g.r), g.x, g.h * 0.5, g.z, 0, g.ry, 0, false, false);
        addPorchTreeProc(new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.014, g.h + 0.01, 0.032), g.r), g.x, g.h * 0.5, g.z, 0, g.ry, 0, false, false);
      }
      porchTreeRoot.add(porchTreeProc);

      const porchTreeGlb = new THREE.Group();
      porchTreeGlb.name = "porch-christmas-tree-glb";
      porchTreeGlb.userData.noBatch = true;
      porchTreeGlb.visible = false;
      porchTreeRoot.add(porchTreeGlb);
      if (heroAssets && typeof heroAssets.bindSlot === "function") {
        heroAssets.bindSlot("porch_christmas_tree", {
          proceduralGroup: porchTreeProc,
          glbGroup: porchTreeGlb,
          onLoaded: (rootObj) => {
            rootObj.traverse((c) => {
              if (!c.isMesh) return;
              const mats = Array.isArray(c.material) ? c.material : [c.material];
              for (const m of mats) {
                if (!m) continue;
                if (/star[_]?glow|gold[_]?star/i.test(c.name || '') || /star[_]?glow|gold[_]?star/i.test(m.name || '')) {
                  m.emissive = new THREE.Color(0xffc048);
                  m.emissiveIntensity = 1.8;
                  extTreeStarMat = m;
                }
              }
            });
          },
        });
      }

      // 门廊右侧长凳旁礼盒（保留）
      const benchGifts = isR55Cabin
        ? [
            { x: 2.35, z: 4.22, w: 0.28, h: 0.22, d: 0.26, ry: -0.18, m: ribbonRedMat, r: goldOrnMat },
            { x: 2.66, z: 4.44, w: 0.20, h: 0.16, d: 0.20, ry: 0.42, m: garlandPineMat, r: goldOrnMat },
          ]
        : [
            { x: 1.55, z: 3.36, w: 0.28, h: 0.22, d: 0.26, ry: -0.18, m: ribbonRedMat, r: goldOrnMat },
            { x: 1.88, z: 3.55, w: 0.20, h: 0.16, d: 0.20, ry: 0.42, m: garlandPineMat, r: goldOrnMat },
          ];
      for (const g of benchGifts) {
        addExt(new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, g.d), g.m), g.x, DECK_Y + g.h * 0.5, g.z, 0, g.ry, 0);
        addExt(new THREE.Mesh(new THREE.BoxGeometry(0.032, g.h + 0.01, g.d + 0.014), g.r), g.x, DECK_Y + g.h * 0.5, g.z, 0, g.ry, 0, false, false);
        addExt(new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.014, g.h + 0.01, 0.032), g.r), g.x, DECK_Y + g.h * 0.5, g.z, 0, g.ry, 0, false, false);
      }

      // 7d) 门前右侧雪地复古红木圣诞雪橇（避开新门廊与右前路灯）
      const slX = isR55Cabin ? 4.82 : 3.25;
      const slZ = isR55Cabin ? 7.35 : 5.55;
      const slW = root.localToWorld(new THREE.Vector3(slX, 0, slZ));
      const slLocalY = new THREE.Vector3(slW.x, sample(slW.x, slW.z), slW.z).applyMatrix4(invRootForLamps).y;
      const slYaw = -0.82;

      const porchSleighRoot = new THREE.Group();
      porchSleighRoot.name = "porch-nordic-sleigh-slot";
      porchSleighRoot.position.set(slX, slLocalY, slZ);
      porchSleighRoot.rotation.y = slYaw;
      porchSleighRoot.userData.noBatch = true;
      modelExterior.add(porchSleighRoot);

      const porchSleighProc = new THREE.Group();
      porchSleighProc.name = "porch-nordic-sleigh-procedural";
      porchSleighProc.userData.noBatch = true;
      const addSlProc = (mesh, ox, oy, oz, rx = 0, ry = 0, rz = 0) => {
        mesh.position.set(ox, oy, oz);
        mesh.rotation.set(rx, ry, rz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.noBatch = true;
        porchSleighProc.add(mesh);
      };
      for (const sx of [-0.42, 0.42]) {
        const runnerPts = [
          new THREE.Vector3(0, 0.05, -0.78),
          new THREE.Vector3(0, 0.05, 0.45),
          new THREE.Vector3(0, 0.22, 0.86),
          new THREE.Vector3(0, 0.46, 0.72),
        ];
        addSlProc(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(runnerPts), 16, 0.026, 6, false), brassExtMat), sx, 0, 0);
        addSlProc(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), ironExtMat), sx, 0.19, -0.42);
        addSlProc(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), ironExtMat), sx, 0.19, 0.28);
      }
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 1.35), sleighWoodMat), 0, 0.34, -0.05);
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 1.28), sleighWoodMat), -0.44, 0.54, -0.06);
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 1.28), sleighWoodMat), 0.44, 0.54, -0.06);
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.48, 0.08), sleighWoodMat), 0, 0.60, -0.68);
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.24, 0.06), goldOrnMat), 0, 0.48, 0.58);
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.34), ribbonRedMat), -0.14, 0.54, -0.22, 0, 0.2, 0);
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.30), garlandPineMat), 0.18, 0.52, -0.12, 0, -0.28, 0);
      addSlProc(new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.24, 0.28), goldOrnMat), 0.0, 0.50, 0.22, 0, 0.15, 0);
      porchSleighRoot.add(porchSleighProc);

      const porchSleighGlb = new THREE.Group();
      porchSleighGlb.name = "porch-nordic-sleigh-glb";
      porchSleighGlb.userData.noBatch = true;
      porchSleighGlb.visible = false;
      porchSleighRoot.add(porchSleighGlb);
      if (heroAssets && typeof heroAssets.bindSlot === "function") {
        heroAssets.bindSlot("porch_nordic_sleigh", {
          proceduralGroup: porchSleighProc,
          glbGroup: porchSleighGlb,
          onLoaded: (rootObj) => {
            rootObj.traverse((c) => {
              if (!c.isMesh) return;
              const mats = Array.isArray(c.material) ? c.material : [c.material];
              for (const m of mats) {
                if (!m) continue;
                if (/lantern[_]?glow/i.test(c.name || '') || /lantern[_]?glow/i.test(m.name || '')) {
                  m.emissive = new THREE.Color(0xffb446);
                  m.emissiveIntensity = 3.0;
                }
              }
            });
          },
        });
      }

      // 7e) InstancedMesh 璀璨圣诞串灯灯珠 + 柔和呼吸辉光 Points（仅 2 个 Draw Call！）
      const bCount = bulbPositions.length / 3;
      if (bCount > 0) {
        fairyBulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.024, 6, 5), fairyBulbMat, bCount);
        bulbs.name = "cabin-christmas-string-lights";
        const bm4 = new THREE.Matrix4();
        for (let i = 0; i < bCount; i++) {
          bm4.makeTranslation(bulbPositions[i * 3], bulbPositions[i * 3 + 1], bulbPositions[i * 3 + 2]);
          bulbs.setMatrixAt(i, bm4);
          bulbs.setColorAt(i, bulbColors[i]);
        }
        bulbs.instanceMatrix.needsUpdate = true;
        bulbs.instanceColor.needsUpdate = true;
        bulbs.computeBoundingBox();
        modelExterior.add(bulbs);

        const gGeo = new THREE.BufferGeometry();
        gGeo.setAttribute("position", new THREE.Float32BufferAttribute(bulbPositions, 3));
        const gCol = new Float32Array(bCount * 3);
        for (let i = 0; i < bCount; i++) {
          gCol[i * 3] = bulbColors[i].r;
          gCol[i * 3 + 1] = bulbColors[i].g;
          gCol[i * 3 + 2] = bulbColors[i].b;
        }
        gGeo.setAttribute("color", new THREE.BufferAttribute(gCol, 3));
        fairyGlowMat = new THREE.PointsMaterial({
          map: smokeTex,
          vertexColors: true,
          size: 0.26,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.58,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        const fairyGlow = new THREE.Points(gGeo, fairyGlowMat);
        fairyGlow.userData.noBatch = true;
        modelExterior.add(fairyGlow);
      }
    }

    // 3f) 屋檐晶莹冰凌实例化群（仅旧版 cabin.glb 启用；3A 木屋已内置 4,900 tris Blender 雕塑冰溜子 Cabin_Icicles）
    if (!isAAACabin) {
    const icicleCount = 76;
    const icicleGeo = new THREE.ConeGeometry(0.024, 0.36, 7);
    icicleGeo.rotateX(Math.PI);
    const icicleMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f6ff,
      emissive: 0x3b5878,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.04,
      transparent: true,
      opacity: 0.84,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const icicles = new THREE.InstancedMesh(icicleGeo, icicleMat, icicleCount);
    icicles.name = "cabin-eave-icicles";
    const dummy = new THREE.Object3D();
    let irng = 41321;
    const rand = () => ((irng = (irng * 16807) % 2147483647) / 2147483647);
    const frontN = 46;
    for (let i = 0; i < icicleCount; i++) {
      const isFrontPorch = i < frontN;
      const u = isFrontPorch ? i / (frontN - 1) : (i - frontN) / (icicleCount - frontN - 1);
      const ix = isFrontPorch
        ? (-3.18 + u * 6.36 + (rand() - 0.5) * 0.08)
        : (-3.68 + u * 7.36 + (rand() - 0.5) * 0.08);
      const iz = isFrontPorch ? 3.67 : -3.11;
      const baseY = isFrontPorch ? 2.57 : 2.69;
      const cluster = 0.72 + 0.42 * Math.abs(Math.sin(u * Math.PI * 5.0));
      const lenS = (0.55 + rand() * 0.95) * cluster;
      dummy.position.set(ix, baseY - 0.17 * lenS, iz);
      dummy.scale.set(0.68 + rand() * 0.58, lenS, 0.68 + rand() * 0.58);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
      dummy.updateMatrix();
      icicles.setMatrixAt(i, dummy.matrix);
    }
    icicles.instanceMatrix.needsUpdate = true;
    icicles.computeBoundingBox();
    modelExterior.add(icicles);
    }

    // 4) 按材质合批 DoorPivot 之外的所有静态木屋网格与新添装饰，将 ~410 Draw Call 压到 <=18
    modelExterior.updateMatrixWorld(true);
    const invExt = modelExterior.matrixWorld.clone().invert();
    const isDoorNode = (obj) => {
      let cur = obj;
      while (cur && cur !== modelExterior) {
        if (cur === modelDoorPivot || cur.name === "DoorPivot" || cur.userData?.noBatch) return true;
        cur = cur.parent;
      }
      return false;
    };
    const extBuckets = new Map();
    modelExterior.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.material || Array.isArray(o.material)) return;
      if (isDoorNode(o)) return;
      const m = o.material;
      const hasCol = !!o.geometry.attributes.color;
      const key = `${m.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}|${hasCol ? 1 : 0}`;
      let list = extBuckets.get(key);
      if (!list) { list = []; extBuckets.set(key, list); }
      list.push(o);
    });
    const relExt = new THREE.Matrix4();
    const extBatchGroup = new THREE.Group();
    extBatchGroup.name = "cabin-ext-batched";
    for (const list of extBuckets.values()) {
      if (list.length < 2) continue;
      const geos = [];
      const valid = [];
      for (const mesh of list) {
        const src = mesh.geometry;
        if (!src.attributes || !src.attributes.position) continue;
        const g = src.index ? src.toNonIndexed() : src.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        for (const attr of Object.keys(g.attributes)) {
          if (attr !== "position" && attr !== "normal" && attr !== "uv" && attr !== "color") g.deleteAttribute(attr);
        }
        relExt.multiplyMatrices(invExt, mesh.matrixWorld);
        g.applyMatrix4(relExt);
        geos.push(g);
        valid.push(mesh);
      }
      if (geos.length < 2) { geos.forEach((g) => g.dispose()); continue; }
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const s0 = valid[0];
      const combined = new THREE.Mesh(merged, s0.material);
      combined.castShadow = s0.castShadow;
      combined.receiveShadow = s0.receiveShadow;
      extBatchGroup.add(combined);
      for (const old of valid) {
        if (old.parent) old.parent.remove(old);
      }
    }
    if (extBatchGroup.children.length > 0) modelExterior.add(extBatchGroup);
    modelExterior.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) extAfterMeshes++; });
    try {
      window.__CABIN_AAA_INFO = { isAAACabin, isR55Cabin, totalTris: aaaTotalTris, parts: aaaPartTris, extBeforeMeshes, extAfterMeshes, hasDoorPivot: !!modelDoorPivot };
    } catch (_) {}

    // Round 55：拆除室外 3 盏独立棚拍无影灯，100% 接入全山谷 CSM + probe_cabin.hdr + 大气雾（保留 ?r55=0 回滚）
    if (!isR55Cabin) {
      extHemiLight = new THREE.HemisphereLight(0x5c84b6, 0x263142, csm ? 0.45 : 0.72);
      modelExterior.add(extHemiLight);

      extSunLight = new THREE.DirectionalLight(0x88b2e2, csm ? 0.22 : 0.85);
      extSunLight.position.set(10, 14, 15);
      extSunLight.target.position.set(0, 2.2, 0);
      modelExterior.add(extSunLight, extSunLight.target);

      extFillLight = new THREE.DirectionalLight(0xd2e6ff, csm ? 0.18 : 0.35);
      extFillLight.position.set(14, 6, 4);
      extFillLight.target.position.set(0, 2.2, 0);
      modelExterior.add(extFillLight, extFillLight.target);
    }

    // 将 3 级 CSM 注册到木屋外部及路灯所有标准 PBR 材质（链式保留原有积雪 onBeforeCompile）
    if (csm) {
      const seenCsm = new Set();
      const bindCsm = (obj) => {
        if (!obj) return;
        obj.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const mt of mats) {
            if (!mt || seenCsm.has(mt.uuid)) continue;
            if (mt.isMeshStandardMaterial || mt.isMeshPhysicalMaterial) {
              seenCsm.add(mt.uuid);
              csm.setupMaterial(mt);
              mt.needsUpdate = true;
            }
          }
        });
      };
      bindCsm(modelExterior);
      bindCsm(lampStaticGroup);
    }

    // 门廊壁挂提灯暖光 + 窗外雪地暖光溢出（R55 精准锚定 Hyper3D 提灯与左前深窗，光强克制不过曝）
    porchLight = new THREE.PointLight(0xffad58, isR55Cabin ? 12.0 : 25, isR55Cabin ? 15 : 21, 1.85);
    porchLight.position.set(isR55Cabin ? 0.98 : 0.96, isR55Cabin ? 2.48 : 1.98, isR55Cabin ? 3.60 : 3.45);
    modelExterior.add(porchLight);

    windowSpillLight = new THREE.PointLight(0xff9e44, isR55Cabin ? 10.5 : 21, isR55Cabin ? 15 : 19, 1.85);
    windowSpillLight.position.set(isR55Cabin ? -2.62 : -1.85, isR55Cabin ? 1.92 : 1.85, isR55Cabin ? 3.95 : 3.85);
    modelExterior.add(windowSpillLight);

    // Round 44/55：木屋外墙墙脚有机贴地风吹雪坡
    {
      const skSnowPBR = pbrSuite?.snow ? pbrSuite.snow.cloneWithRepeat(2.0, 2.0) : null;
      const skirtSnowMat = new THREE.MeshStandardMaterial({
        color: 0xb6c8e0,
        map: skSnowPBR ? skSnowPBR.albedo : null,
        normalMap: skSnowPBR ? skSnowPBR.normal_gl : null,
        normalScale: new THREE.Vector2(0.72, 0.72),
        roughnessMap: skSnowPBR ? skSnowPBR.orm : null,
        roughness: 0.92,
        metalness: 0.0,
      });
      if (csm) {
        try { csm.setupMaterial(skirtSnowMat); } catch (_) {}
      }
      const drifts = isR55Cabin
        ? [
            [-4.45, 0.0, 3.65, 1.45, 0.24, 1.15, 1.1],
            [4.45,  0.0, 3.65, 1.40, 0.22, 1.10, 2.4],
            [-4.65, 0.0, 0.20, 0.95, 0.28, 3.25, 3.7],
            [4.65,  0.0, 0.20, 0.95, 0.26, 3.25, 4.9],
            [-2.35, 0.0, -3.72, 2.55, 0.30, 1.05, 6.2],
            [2.35,  0.0, -3.72, 2.55, 0.28, 1.05, 7.5],
          ]
        : [
            [-3.45, 0.0, 2.55, 1.45, 0.24, 0.85, 1.1],
            [3.40,  0.0, 2.55, 1.38, 0.22, 0.82, 2.4],
            [-4.05, 0.0, 0.15, 0.92, 0.28, 2.65, 3.7],
            [4.05,  0.0, 0.15, 0.92, 0.26, 2.65, 4.9],
            [-1.95, 0.0, -3.45, 2.25, 0.30, 1.05, 6.2],
            [1.95,  0.0, -3.45, 2.25, 0.28, 1.05, 7.5],
          ];
      for (const [dx, dy, dz, sx, sy, sz, sd] of drifts) {
        const m = new THREE.Mesh(buildOrganicDriftGeo(sx, sy, sz, sd), skirtSnowMat);
        m.position.set(dx, dy, dz);
        m.receiveShadow = true;
        m.castShadow = false;
        modelExterior.add(m);
      }
    }
  }

  // —— 北欧写实木屋室内（1:1 真实物理净空，全档位按需懒构建：仅靠近木屋 <24m 或进屋时瞬间挂载并拉起室内 GLB 与 indoor HDRI）——
  let christmas = null;
  function ensureChristmasInterior() {
    if (christmas) return christmas;
    iblSystem?.ensureSlot?.("indoor");
    heroAssets?.startIndoorBackground?.();
    christmas = createChristmasInterior({
      THREE,
      parent: root,
      floorY: floorYLocal,
      camera,
      renderer,
      pbrSuite,
      indoorEnvMap: iblSystem?.getIndoorEnvTexture?.() || null,
      heroAssets,
      lowSpec,
    });
    if (typeof window !== "undefined") window.__christmas = christmas;
    if (typeof onIndoorReady === "function") {
      try { onIndoorReady(christmas); } catch (_) {}
    }
    return christmas;
  }
  interior.visible = false;

  function setInside(value) {
    state.inside = !!value;
    interior.visible = false;
    const ch = state.inside ? ensureChristmasInterior() : christmas;
    ch?.setVisible?.(state.inside);
    // 修复出门后程序化壳子与 GLB 模型同时显示的双木屋重影 bug
    const showProceduralExterior = !state.inside && !modelExterior;
    exteriorShell.visible = showProceduralExterior;
    exteriorDoor.visible = showProceduralExterior;
    if (modelExterior) modelExterior.visible = !state.inside;
    lampStaticGroup.visible = !state.inside;
    for (const ln of lanterns) ln.visible = !state.inside;
    state.doorTarget = state.inside ? -2.0 : 0;
  }

  function update(dt, elapsed, player, windInfo) {
    state.flameT += dt;
    state.doorAngle += (state.doorTarget - state.doorAngle) * Math.min(dt * 5, 1);
    doorPivot.rotation.y = state.doorAngle;
    if (modelDoorPivot) modelDoorPivot.rotation.y = state.doorAngle;
    if (!christmas && player && Math.hypot(player.x - x, player.z - z) < 24) {
      ensureChristmasInterior();
    }
    christmas?.updateOutdoorAudio?.(dt, windInfo);
    christmas?.update?.(dt, elapsed, windInfo);

    // ── 内外状态实时联动（室外窗户暖光色温/亮暗 + 雪地暖光溢出 + 室外天光昼夜自适应 + 烟囱炊烟）──
    if (!state.inside && modelExterior) {
      const sh = christmas?.getSharedState?.() || { fireLevel: 2, curtainsOpen: true, lights: { chandelier: true, lamp: true, tree: true } };
      const daylight = Math.max(0, Math.min(1, windInfo?.daylight ?? 0));
      const nightLampFade = 1.0 - daylight * 0.82; // 正午压低暖光灯，避免雪地发黄
      const lightSum = (sh.lights.chandelier ? 0.56 : 0) + (sh.lights.lamp ? 0.24 : 0) + (sh.lights.tree ? 0.20 : 0);
      const fireW = sh.fireLevel === 3 ? 0.62 : sh.fireLevel === 1 ? 0.14 : 0.34;
      const curtainMul = sh.curtainsOpen ? 1.0 : 0.22;
      const flicker = 1.0 + (Math.sin(elapsed * 5.2) * 0.06 + Math.sin(elapsed * 11.7) * 0.03) * (fireW / (lightSum + fireW + 0.01));
      const glassIntensity = Math.max(0.08, (lightSum * 1.35 + fireW * 1.15) * (isR55Cabin ? 1.24 : 1.0) * curtainMul * flicker * (1.0 - daylight * 0.45));
      const warmMix = lightSum / Math.max(0.05, lightSum + fireW);
      curGlassCol.copy(fireGlassCol).lerp(warmGlassCol, warmMix);
      for (const gm of extGlassMats) {
        gm.emissive.copy(curGlassCol);
        gm.emissiveIntensity = glassIntensity;
      }
      for (const tu of extGlassTimeUniforms) {
        tu.value = elapsed;
      }
      if (extHemiLight) {
        extHemiLight.color.copy(nightSkyLightCol).lerp(daySkyLightCol, daylight);
        extHemiLight.groundColor.copy(nightGndLightCol).lerp(dayGndLightCol, daylight);
        extHemiLight.intensity = 0.75 + daylight * 2.35;
      }
      if (extSunLight) {
        extSunLight.color.copy(nightDirCol).lerp(dayDirCol, daylight);
        extSunLight.intensity = 0.85 + daylight * 3.10;
      }
      if (extFillLight) {
        extFillLight.intensity = 0.32 + daylight * 1.95;
      }
      if (windowSpillLight) {
        windowSpillLight.color.copy(curGlassCol);
        windowSpillLight.intensity = Math.max(0.5, glassIntensity * (isR55Cabin ? 9.2 : 14.0) * nightLampFade);
      }
      if (porchLight) {
        const basePorch = isR55Cabin ? 11.2 : 16.5;
        porchLight.intensity = (basePorch + Math.sin(elapsed * 3.1) * 0.9 + glassIntensity * 1.6) * nightLampFade;
      }
      if (r55LanternBulbMat) {
        r55LanternBulbMat.emissiveIntensity = Math.max(0.15, 3.2 * Math.max(0, 1.0 - daylight * 1.25));
      }
      for (const pl of pathLampLights) {
        pl.intensity = 7.5 * nightLampFade;
      }
      // 路灯灯笼、对称球形体积雪雾光晕与雪面暖光池随四时段自动开关（正午彻底熄灯为冷灰微霜玻璃）
      const lampOnFactor = Math.max(0, 1.0 - daylight * 1.25);
      const snowMistBoost = 1.0 + Math.min(1.5, (windInfo?.wind || 0.4) * 0.35);
      for (const gm of lampGlassMats) {
        gm.emissiveIntensity = 1.65 * lampOnFactor;
        gm.color.setRGB(
          0.62 + 0.38 * lampOnFactor,
          0.70 + 0.19 * lampOnFactor,
          0.78 - 0.06 * lampOnFactor,
        );
        gm.opacity = 0.45 + 0.34 * lampOnFactor;
      }
      for (const fm of lampFilamentMats) {
        fm.color.setRGB(
          0.22 + 0.78 * lampOnFactor,
          0.24 + 0.67 * lampOnFactor,
          0.26 + 0.43 * lampOnFactor,
        );
      }
      for (const hu of lampHaloUniforms) {
        hu.uIntensity.value = lampOnFactor * snowMistBoost;
      }
      for (const pm of lampPoolMats) {
        pm.opacity = 0.38 * lampOnFactor;
      }
      // 户外圣诞串灯与圣诞树顶星呼吸辉光（雪夜璀璨如星光倾泻，正午自然压暗）
      const xmasPulse = 0.86 + 0.14 * Math.sin(elapsed * 2.6);
      if (fairyGlowMat) {
        fairyGlowMat.opacity = 0.62 * lampOnFactor * xmasPulse;
      }
      if (fairyBulbMat) {
        const bMul = 0.35 + 1.25 * lampOnFactor * xmasPulse;
        fairyBulbMat.color.setRGB(bMul, bMul, bMul);
      }
      if (extTreeStarMat) {
        extTreeStarMat.emissiveIntensity = 0.3 + 2.1 * lampOnFactor * xmasPulse;
      }

      // 烟囱炊烟粒子（随炉火 1/2/3 档调节浓度、速度、飘散高度 + 风场偏折）
      const windPush = windInfo ? Math.min(2.6, Math.max(0.25, (windInfo.wind || 0.5) + (windInfo.gust || 0))) : 0.65;
      if (chimneySmoke) {
        const speed = sh.fireLevel === 3 ? 0.42 : sh.fireLevel === 1 ? 0.18 : 0.28;
        const heightSpan = sh.fireLevel === 3 ? 6.4 : sh.fireLevel === 1 ? 3.2 : 4.8;
        chimneySmoke.material.opacity = sh.fireLevel === 3 ? 0.56 : sh.fireLevel === 1 ? 0.16 : 0.34;
        chimneySmoke.material.size = sh.fireLevel === 3 ? 1.95 : sh.fireLevel === 1 ? 1.15 : 1.55;
        const arr = chimneySmoke.geometry.attributes.position.array;
        const seeds = chimneySmoke.userData.seeds;
        const org = chimneySmoke.userData.origin;
        for (let i = 0; i < seeds.length; i++) {
          const ph = (seeds[i] + elapsed * speed) % 1;
          const drift = ph * ph * (1.2 + windPush * 1.55);
          arr[i * 3] = org.x + drift + Math.sin(elapsed * 1.2 + i * 1.9) * 0.35 * ph;
          arr[i * 3 + 1] = org.y + ph * heightSpan;
          arr[i * 3 + 2] = org.z - drift * 0.42 + Math.cos(elapsed * 0.9 + i * 2.3) * 0.28 * ph;
        }
        chimneySmoke.geometry.attributes.position.needsUpdate = true;
      }
      if (chimneySparks) {
        chimneySparks.visible = sh.fireLevel >= 2;
        if (chimneySparks.visible) {
          chimneySparks.material.opacity = sh.fireLevel === 3 ? 0.85 : 0.36;
          const sSpeed = sh.fireLevel === 3 ? 0.85 : 0.52;
          const sArr = chimneySparks.geometry.attributes.position.array;
          const sSeeds = chimneySparks.userData.seeds;
          const org = chimneySparks.userData.origin;
          for (let i = 0; i < sSeeds.length; i++) {
            const ph = (sSeeds[i] + elapsed * sSpeed) % 1;
            sArr[i * 3] = org.x + ph * (0.45 + windPush * 0.65) + Math.sin(elapsed * 5.2 + i * 3.1) * 0.22;
            sArr[i * 3 + 1] = org.y + ph * (sh.fireLevel === 3 ? 3.2 : 1.7);
            sArr[i * 3 + 2] = org.z - ph * 0.25 + Math.cos(elapsed * 4.5 + i * 2.7) * 0.18;
          }
          chimneySparks.geometry.attributes.position.needsUpdate = true;
        }
      }
    }

    if (player) {
      localPoint.set(player.x, player.y, player.z);
      root.worldToLocal(localPoint);
      if (state.inside) {
        if (isR55Cabin) {
          // 严格对齐 R55 7.80m × 5.80m 木屋大空间净空（含 45 cm 相机防穿墙余量）
          localPoint.x = Math.max(-3.42, Math.min(3.42, localPoint.x));
          localPoint.z = Math.max(-2.36, Math.min(2.46, localPoint.z));
        } else {
          // 严格对齐 5.84m × 4.40m 北欧木屋室内净空（含 32 cm 相机防穿墙余量）
          localPoint.x = Math.max(-2.55, Math.min(2.55, localPoint.x));
          localPoint.z = Math.max(-1.75, Math.min(1.85, localPoint.z));
        }
      } else if (isR55Cabin) {
        // Batch 56-1: 室外精细分区域物理碰撞（主屋实墙 + 背烟囱 + 门廊三面栏杆 + 三级台阶左右扶手 + 门廊摆件，彻底杜绝穿台阶/钻地基）
        const onPorchNow = _wasOnPorchZone === "porch" || ((player.y - groundY) > 0.34 && localPoint.z >= 3.30 && localPoint.z <= 5.42 && Math.abs(localPoint.x) <= 4.26);
        const onStairsNow = _wasOnPorchZone === "stairs" || (Math.abs(localPoint.x) <= 1.14 && localPoint.z > 5.32 && localPoint.z <= 6.26);

        // 1) 主屋四面实体墙与背侧石烟囱硬碰撞（门廊上走到大门前 lz=3.42 自然停在门外 18cm）
        const pushOutBox = (minX, maxX, minZ, maxZ) => {
          if (localPoint.x > minX && localPoint.x < maxX && localPoint.z > minZ && localPoint.z < maxZ) {
            const dl = maxX - localPoint.x;
            const dr = localPoint.x - minX;
            const db = maxZ - localPoint.z;
            const df = localPoint.z - minZ;
            const m = Math.min(dl, dr, db, df);
            if (m === dl) localPoint.x = maxX;
            else if (m === dr) localPoint.x = minX;
            else if (m === db) localPoint.z = maxZ;
            else localPoint.z = minZ;
          }
        };
        pushOutBox(-4.56, 4.56, -3.66, 3.44);
        pushOutBox(-1.42, 0.24, -3.96, -3.18); // 背侧同轴花岗岩烟囱基座

        // 2) 门廊栏杆与三级台阶实体侧帮分态阻挡
        if (onPorchNow && localPoint.z < 5.44) {
          // 在门廊甲板上：左右围栏钳制在 ±3.96；前围栏仅放行中央踏步口 |lx| <= 1.02
          if (localPoint.x < -3.96) localPoint.x = -3.96;
          if (localPoint.x >  3.96) localPoint.x =  3.96;
          if (localPoint.z > 5.14 && Math.abs(localPoint.x) > 1.02) {
            localPoint.z = 5.14;
          }
        } else if (onStairsNow && localPoint.z >= 5.20 && localPoint.z <= 6.28) {
          // 正在三级台阶上：左右台阶扶手侧墙钳制在 ±1.06，前后自由上下
          if (localPoint.x < -1.06) localPoint.x = -1.06;
          if (localPoint.x >  1.06) localPoint.x =  1.06;
        } else {
          // 在门廊外雪地：禁止穿进门廊底座或从侧面横穿三级台阶（仅正中踏步口 |lx|<=1.06, lz>=5.34 开放上台阶）
          const enteringStairsFront = Math.abs(localPoint.x) <= 1.06 && localPoint.z >= 5.34;
          if (!enteringStairsFront) {
            // 台阶左右翼墙硬阻挡：从侧面企图穿台阶时强制外推至 ±1.56，绝不推入台阶内侧
            if (localPoint.z >= 5.34 && localPoint.z <= 6.28 && Math.abs(localPoint.x) > 1.06 && Math.abs(localPoint.x) < 1.56) {
              localPoint.x = Math.sign(localPoint.x || 1) * 1.56;
            }
            pushOutBox(-4.62, 4.62, 3.30, 5.62);
          }
        }

        // 3) 门廊立柱、圣诞树、柴堆、长凳与门口雪橇软碰撞推挤
        for (const ob of _porchObstacles) {
          const dx = localPoint.x - ob.x;
          const dz = localPoint.z - ob.z;
          const dist = Math.hypot(dx, dz);
          if (dist < ob.r && dist > 1e-4) {
            localPoint.x = ob.x + (dx / dist) * ob.r;
            localPoint.z = ob.z + (dz / dist) * ob.r;
          }
        }

        // 记录本帧所处可走区域，用于下一帧精确判定护栏内外侧
        if (Math.abs(localPoint.x) <= 4.18 && localPoint.z >= 3.36 && localPoint.z < 5.39) {
          _wasOnPorchZone = "porch";
        } else if (Math.abs(localPoint.x) <= 1.14 && localPoint.z >= 5.39 && localPoint.z <= 6.24) {
          _wasOnPorchZone = "stairs";
        } else {
          _wasOnPorchZone = null;
        }
      } else {
        const hx = 4.45;
        const minZ = -5.40;
        const maxZ = 5.40;
        if (
          Math.abs(localPoint.x) < hx + 0.4 &&
          localPoint.z > minZ &&
          localPoint.z < maxZ
        ) {
          const throughDoor = localPoint.z > 0 && Math.abs(localPoint.x) < 1.55;
          if (!throughDoor) {
            const dl = hx + 0.4 - localPoint.x;
            const dr = hx + 0.4 + localPoint.x;
            const db = maxZ - localPoint.z;
            const df = localPoint.z - minZ;
            const m = Math.min(dl, dr, db, df);
            if (m === dl) localPoint.x = hx + 0.4;
            else if (m === dr) localPoint.x = -hx - 0.4;
            else if (m === db) localPoint.z = maxZ;
            else localPoint.z = minZ;
          }
        }
      }
      worldPoint.copy(localPoint);
      root.localToWorld(worldPoint);
      player.x = worldPoint.x;
      player.z = worldPoint.z;
    }
  }

  const api = {
    root,
    interior,
    state,
    update,
    setInside,
    isInside: () => state.inside,
    usingModel: !!modelExterior,
    extBatchStats: { before: extBeforeMeshes, after: extAfterMeshes, deduped: dedupedCount },
    getSharedState: () => christmas?.getSharedState?.() || { fireLevel: 2, curtainsOpen: true, lights: { chandelier: true, lamp: true, tree: true } },
    getTelescopeState: () => christmas?.getTelescopeState?.() || { active: false },
    isInteriorBuilt: () => !!christmas,
    ensureInterior: ensureChristmasInterior,
    warmPorchWoodPBR: () => (_warmPorchWoodPBRImpl ? _warmPorchWoodPBRImpl() : Promise.resolve(false)),
    ensurePorchWoodPBRSync: () => (_ensurePorchWoodPBRSyncImpl ? _ensurePorchWoodPBRSyncImpl() : false),
    isPorchWoodWarmed: () => _porchWoodWarmed,
    getVolumetricLightAnchors: () => volumetricLightAnchors,
    queryExteriorWalkSurface,
    floorYWorld: groundY + floorYLocal,
    outdoorSpawn: () => root.localToWorld(new THREE.Vector3(0, 1.6, isR55Cabin ? 7.65 : 5.6)),
    indoorSpawn: () => root.localToWorld(new THREE.Vector3(0.35, floorYLocal + 1.55, isR55Cabin ? 2.32 : 1.72)),
    doorWorld: () => root.localToWorld(new THREE.Vector3(0, floorYLocal, isR55Cabin ? 3.24 : 2.95)),
    getDoorHitMesh: () => doorHitMesh,
    windowSpawns: (isR55Cabin ? [-2.62, 2.62] : [-1.55, 1.55]).map((wx) => () =>
      root.localToWorld(new THREE.Vector3(wx, floorYLocal + 1.62, D / 2 - 0.4)),
    ),
  };
  return api;
}
