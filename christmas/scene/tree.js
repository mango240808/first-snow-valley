import * as THREE from "../../vendor/three.module.min.js";
import {
  bevelBox,
  cylinder,
  torus,
  lathe,
  tube,
  group,
  setInteractive,
  createStarGeometry,
  createGlowSprite,
  snapToLocalY,
} from "./primitives.js";

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let v = s;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

function createGiftBox(materials, w, h, d, bodyMat, ribbonMat) {
  const g = group("tree-gift");
  g.add(bevelBox(w, h, d, 0.006, bodyMat, 0, h / 2, 0));
  g.add(bevelBox(0.026, h + 0.004, d + 0.008, 0.003, ribbonMat, 0, h / 2 + 0.002, 0, { cast: false }));
  g.add(bevelBox(w + 0.008, h + 0.004, 0.026, 0.003, ribbonMat, 0, h / 2 + 0.002, 0, { cast: false }));
  const b1 = torus(0.032, 0.009, ribbonMat, -0.024, h + 0.022, 0, 6, 16);
  b1.rotation.y = 0.25;
  const b2 = torus(0.032, 0.009, ribbonMat, 0.024, h + 0.022, 0, 6, 16);
  b2.rotation.y = -0.25;
  g.add(b1, b2);
  return g;
}

export function createTree(materials, textures, heroAssets = null) {
  const R55_TREE = !(typeof window !== "undefined" && /[?&]r55=0(?:&|$)/.test(window.location.search || ""));
  const tree = group("christmas-tree");
  // Round 55: 扩建 45.2㎡ 后移至开阔左后角（与西墙、北墙及大壁炉均保留 >= 0.70m 呼吸空间，树姿更挺拔丰茂）
  if (R55_TREE) {
    tree.position.set(-2.98, 0.032, -1.96);
    tree.scale.set(0.95, 1.12, 0.95);
  } else {
    tree.position.set(-2.22, 0.032, -1.52);
    tree.scale.set(0.80, 0.94, 0.80);
  }

  // 1. 织物树裙（真实 2.4 cm 厚度，精确贴地 y = 0）
  const skirt = cylinder(0.66, 0.74, 0.024, materials.crimsonFabric, 0, 0.012, 0, 32, { cast: false });
  skirt.receiveShadow = true;
  tree.add(skirt);
  const skirtRim = torus(0.70, 0.012, materials.gold, 0, 0.016, 0, 6, 36);
  skirtRim.rotation.x = Math.PI / 2;
  tree.add(skirtRim);

  // 2. 真实锥度树干 (LatheGeometry)
  const trunk = lathe(
    [[0.072, 0], [0.056, 0.16], [0.044, 0.85], [0.026, 1.65], [0.008, 2.22]],
    materials.pineBark, 12,
  );
  tree.add(trunk);

  // 3. 多层放射状微下垂枝干骨架 (InstancedMesh)
  const rand = makeRng(2026);
  const branchGeo = new THREE.CylinderGeometry(0.005, 0.014, 1, 6);
  branchGeo.translate(0, 0.5, 0);
  const branchCount = 72;
  const branches = new THREE.InstancedMesh(branchGeo, materials.pineBark, branchCount);
  branches.castShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const limbList = [];
  let bi = 0;

  const whorls = 11;
  for (let w = 0; w < whorls && bi < branchCount; w++) {
    const t = w / (whorls - 1);
    const y = 0.30 + t * 1.78;
    const maxLen = 0.68 * Math.pow(1 - t * 0.86, 0.92);
    const n = w > 7 ? 5 : 7;
    const az0 = w * 0.85;
    for (let k = 0; k < n && bi < branchCount; k++) {
      const a = az0 + (k / n) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const len = maxLen * (0.85 + rand() * 0.28);
      const droop = 0.28 + (1 - t) * 0.24;
      const dir = new THREE.Vector3(Math.cos(a), -droop, Math.sin(a)).normalize();
      p.set(0, y, 0);
      q.setFromUnitVectors(up, dir);
      s.set(1 - t * 0.4, len, 1 - t * 0.4);
      m4.compose(p, q, s);
      branches.setMatrixAt(bi++, m4);
      limbList.push({ y, a, len, dir, t });
    }
  }
  branches.count = bi;
  branches.instanceMatrix.needsUpdate = true;
  branches.computeBoundingBox();
  tree.add(branches);

  // 4. 带透明通道的写实松针簇枝片 (InstancedMesh, 540 片立体交错)
  const frondGeo = new THREE.PlaneGeometry(0.26, 0.34, 2, 2);
  // 给枝片微弯弧度，消除纸片平板感
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fx = fPos.getX(i), fy = fPos.getY(i);
    fPos.setZ(i, -0.025 * (fx * fx * 22 + fy * fy * 6));
  }
  frondGeo.translate(0, 0.16, 0);
  frondGeo.computeVertexNormals();

  const frondCount = 920;
  const fronds = new THREE.InstancedMesh(frondGeo, materials.needleMat, frondCount);
  fronds.castShadow = true;
  fronds.receiveShadow = true;
  const col = new THREE.Color();
  let fi = 0;
  for (const limb of limbList) {
    const perLimb = Math.max(7, Math.round(16 * (1 - limb.t * 0.48)));
    for (let j = 0; j < perLimb && fi < frondCount; j++) {
      const u = 0.14 + (j / perLimb) * 0.90;
      p.copy(limb.dir).multiplyScalar(limb.len * u);
      p.y += limb.y + (rand() - 0.5) * 0.06;
      const fanDir = limb.dir.clone();
      fanDir.x += (rand() - 0.5) * 0.78;
      fanDir.z += (rand() - 0.5) * 0.78;
      fanDir.y += (rand() - 0.38) * 0.52;
      fanDir.normalize();
      q.setFromUnitVectors(up, fanDir);
      const roll = new THREE.Quaternion().setFromAxisAngle(up, (rand() - 0.5) * 1.8);
      q.multiply(roll);
      const sc = (0.84 + rand() * 0.58) * (1.02 - limb.t * 0.32);
      s.set(sc, sc * (0.88 + rand() * 0.32), sc);
      m4.compose(p, q, s);
      fronds.setMatrixAt(fi, m4);
      // 树冠内芯深冷杉墨绿（强层次暗影），外缘青翠承接炉火暖光绝不枯黄
      const shade = 0.36 + u * 0.58 + limb.t * 0.10;
      col.setRGB(shade * 0.38, shade * 1.02, shade * 0.62);
      fronds.setColorAt(fi, col);
      fi++;
    }
  }
  fronds.count = fi;
  fronds.instanceMatrix.needsUpdate = true;
  fronds.instanceColor.needsUpdate = true;
  fronds.computeBoundingBox();
  setInteractive(fronds, "toggle-tree-lights");
  tree.add(fronds);

  // 5. 螺旋缠绕真实曲线电线 (TubeGeometry) + 180 颗三档模式闪烁灯珠 (InstancedMesh, 支持常亮暖光/柔和呼吸/彩色欢快闪烁)
  const wirePts = [];
  const bulbPts = [];
  const wireSteps = 180;
  for (let i = 0; i < wireSteps; i++) {
    const t = i / (wireSteps - 1);
    const y = 0.28 + t * 1.84;
    const ang = t * Math.PI * 18;
    const r = 0.68 * Math.pow(1 - t * 0.86, 0.92) + 0.045;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    if (i % 3 === 0) wirePts.push([x, y, z]);
    bulbPts.push([x, y, z]);
  }
  tree.add(tube(wirePts, 0.004, materials.wroughtIron, 120, 5, { cast: false }));

  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0145, 8, 6), bulbMat, bulbPts.length);
  const bulbColor = new THREE.Color();
  const festivePal = [
    new THREE.Color(2.6, 1.55, 0.52), // 暖金
    new THREE.Color(2.5, 0.36, 0.32), // 圣诞红
    new THREE.Color(0.38, 2.25, 0.85), // 翡翠绿
    new THREE.Color(0.55, 1.75, 2.65), // 冰雪蓝
    new THREE.Color(2.45, 0.88, 1.75), // 糖果粉
  ];
  const glowArr = [];
  for (let i = 0; i < bulbPts.length; i++) {
    const [bx, by, bz] = bulbPts[i];
    m4.makeTranslation(bx, by, bz);
    bulbs.setMatrixAt(i, m4);
    bulbs.setColorAt(i, festivePal[0]);
    glowArr.push(bx, by, bz);
  }
  bulbs.instanceMatrix.needsUpdate = true;
  if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
  bulbs.computeBoundingBox();
  setInteractive(bulbs, "toggle-tree-lights");
  tree.add(bulbs);

  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute("position", new THREE.Float32BufferAttribute(glowArr, 3));
  const glowMat = new THREE.PointsMaterial({
    map: textures.glow,
    color: 0xffc66e,
    size: 0.12,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const lightGlow = new THREE.Points(glowGeo, glowMat);
  lightGlow.userData.noBatch = true;
  tree.add(lightGlow);

  // 6. 车削金属/吹制玻璃质感圣诞挂球 (LatheGeometry + InstancedMesh)
  const ornProfile = [
    [0.002, -0.032], [0.022, -0.024], [0.032, -0.005], [0.030, 0.016],
    [0.016, 0.028], [0.009, 0.034], [0.009, 0.041], [0.002, 0.042],
  ];
  const ornGeo = lathe(ornProfile, materials.ornamentGold, 14).geometry;
  const ornMats = [materials.ornamentRed, materials.ornamentGold, materials.ornamentSilver];
  for (let c = 0; c < 3; c++) {
    const cnt = 20;
    const mesh = new THREE.InstancedMesh(ornGeo, ornMats[c], cnt);
    mesh.castShadow = false;
    for (let i = 0; i < cnt; i++) {
      const t = 0.06 + rand() * 0.82;
      const y = 0.34 + t * 1.72;
      const r = 0.64 * Math.pow(1 - t * 0.86, 0.92) + 0.03;
      const a = rand() * Math.PI * 2;
      const sc = 0.78 + rand() * 0.48;
      p.set(Math.cos(a) * r, y, Math.sin(a) * r);
      q.identity();
      s.setScalar(sc);
      m4.compose(p, q, s);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    tree.add(mesh);
  }

  // 6b. 垂坠鎏金珠链环绕挂饰（140 颗 InstancedMesh，零 Draw Call 负担增强 3A 层次）
  const beadCount = 140;
  const beadMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0115, 7, 5), materials.gold, beadCount);
  for (let i = 0; i < beadCount; i++) {
    const t = i / (beadCount - 1);
    const y = 0.36 + t * 1.72 + Math.sin(t * Math.PI * 14) * 0.045;
    const ang = t * Math.PI * 12 + 0.85;
    const r = 0.67 * Math.pow(1 - t * 0.86, 0.92) + 0.04;
    p.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    q.identity();
    s.setScalar(0.95);
    m4.compose(p, q, s);
    beadMesh.setMatrixAt(i, m4);
  }
  beadMesh.instanceMatrix.needsUpdate = true;
  beadMesh.computeBoundingBox();
  tree.add(beadMesh);

  // 7. 树底堆成小山的 9 个北欧写实礼盒（优先使用 P0 Blender 5 款精模 InstancedMesh 合批：45 Draw Calls -> 5）
  const giftSpecs = [
    [0.44, 0.40, 0.25, 0.17, 0.21, 0.25, materials.crimsonFabric, materials.gold, 0.024, 1], // 宽方松绿麻绳（底层承托）
    [0.06, 0.56, 0.22, 0.15, 0.19, -0.18, materials.linenCream, materials.crimsonFabric, 0.024, 2], // 北欧格纹吊牌
    [-0.38, 0.46, 0.24, 0.20, 0.20, 0.42, materials.forestFabric, materials.gold, 0.024, 4], // 扁平牛皮纸（底层承托）
    [0.56, 0.06, 0.19, 0.14, 0.17, -0.32, materials.leather, materials.gold, 0.024, 0], // 高挺酒红金缎
    [-0.18, 0.62, 0.16, 0.12, 0.15, 0.15, materials.plaid, materials.gold, 0.024, 3], // 藏蓝星纹圆盒
    [0.26, 0.58, 0.15, 0.13, 0.15, -0.40, materials.forestFabric, materials.crimsonFabric, 0.024, 0], // 酒红金缎小盒
    [0.50, -0.24, 0.20, 0.16, 0.18, 0.30, materials.crimsonFabric, materials.creamWool, 0.024, 2], // 北欧格纹
    // 二层叠放小礼盒（精准落在底层礼盒盒顶，形成丰盈小山层次）
    [0.43, 0.39, 0.14, 0.11, 0.13, -0.22, materials.linenCream, materials.crimsonFabric, 0.024 + 0.17, 3, 0],
    [-0.37, 0.45, 0.13, 0.11, 0.13, 0.12, materials.crimsonFabric, materials.gold, 0.024 + 0.20, 2, 2],
  ];
  const nordicKit = heroAssets?.getNordicGiftKit?.({ indoor: true, withSnow: false });
  if (nordicKit && nordicKit.material && nordicKit.variants?.length >= 5) {
    const giftCluster = group("tree-gift");
    const counts = new Array(5).fill(0);
    for (const sp of giftSpecs) counts[sp[9] % 5]++;
    const cursors = new Array(5).fill(0);
    const instList = [];
    for (let vi = 0; vi < 5; vi++) {
      const v = nordicKit.variants[vi];
      const im = new THREE.InstancedMesh(v.geometry, nordicKit.material, Math.max(1, counts[vi]));
      im.name = `indoor-nordic-gift-${vi + 1}`;
      im.count = counts[vi];
      im.castShadow = false;
      im.receiveShadow = true;
      im.userData.noBatch = true;
      im.userData.noLightmap = true;
      giftCluster.add(im);
      instList.push(im);
    }
    const baseTopY = new Array(giftSpecs.length).fill(0.024);
    const gm4 = new THREE.Matrix4();
    const gpos = new THREE.Vector3();
    const gq = new THREE.Quaternion();
    const gs = new THREE.Vector3();
    const geul = new THREE.Euler();

    for (let i = 0; i < giftSpecs.length; i++) {
      const [gx, gz, w, h, d, ry, _bm, _rm, baseY, variantIdx, stackOnIdx] = giftSpecs[i];
      const vi = variantIdx % 5;
      const v = nordicKit.variants[vi];
      const foot = (w + d) * 0.5;
      const srcFoot = Math.max(0.24, (v.size.x + v.size.z) * 0.5);
      const uScale = Math.max(0.32, Math.min(0.68, (foot / srcFoot) * 0.96));
      const yPos = typeof stackOnIdx === "number" ? baseTopY[stackOnIdx] : baseY;
      baseTopY[i] = yPos + v.bodyHeight * uScale;
      gpos.set(gx, yPos, gz);
      geul.set(0, ry, 0);
      gq.setFromEuler(geul);
      gs.setScalar(uScale);
      gm4.compose(gpos, gq, gs);
      instList[vi].setMatrixAt(cursors[vi]++, gm4);
    }
    for (const im of instList) {
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingBox();
      im.computeBoundingSphere();
    }
    setInteractive(giftCluster, "table-gift");
    tree.add(giftCluster);
  } else {
    for (const [gx, gz, w, h, d, ry, bm, rm, baseY] of giftSpecs) {
      const gb = createGiftBox(materials, w, h, d, bm, rm);
      gb.position.set(gx, baseY, gz);
      gb.rotation.y = ry;
      setInteractive(gb, "table-gift");
      tree.add(gb);
      snapToLocalY(gb, baseY, tree);
    }
  }

  // 8. 树顶双层八芒倒角拉丝黄铜星（Round 48: 彻底根除树顶星大号 Sprite 方形光晕穿帮，改用双层交错立体星 + 小巧纯圆暖光晕）
  const topper = group("tree-topper");
  topper.position.set(0, 2.26, 0);
  const starOuter = new THREE.Mesh(createStarGeometry(5, 0.125, 0.050, 0.024), materials.gold);
  starOuter.castShadow = true;
  const starInner = new THREE.Mesh(createStarGeometry(5, 0.078, 0.032, 0.030), materials.brass);
  starInner.rotation.z = Math.PI / 5;
  const starCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.65), toneMapped: false }),
  );
  topper.add(starOuter, starInner, starCore);
  const starGlow = createGlowSprite(textures.glow, 0xffcc68, 0.28, 0.34);
  starGlow.position.z = 0.018;
  topper.add(starGlow);
  setInteractive(topper, "tree-star");
  tree.add(topper);

  let starFlash = 0;
  let lightBoost = 0;
  let lightsOn = true;
  // 0: 常亮暖光 / 1: 柔和呼吸 / 2: 彩色欢快闪烁
  const LIGHT_MODES = ["常亮暖光", "柔和呼吸", "彩色欢快闪烁"];
  let lightMode = 2; // 默认彩色欢快暖光交替闪烁，营造浓郁圣诞童话氛围
  let colorUpdateAcc = 0;

  return {
    group: tree,
    anchor: tree.position.clone().add(new THREE.Vector3(0, 1.5, 0)),
    setLightsOn(on) {
      lightsOn = !!on;
      lightGlow.visible = lightsOn;
      starGlow.visible = lightsOn;
    },
    cycleLightMode() {
      lightsOn = true;
      lightGlow.visible = true;
      starGlow.visible = true;
      lightMode = (lightMode + 1) % LIGHT_MODES.length;
      lightBoost = 0.85;
      colorUpdateAcc = 1;
      return { mode: lightMode, name: LIGHT_MODES[lightMode] };
    },
    getLightMode() {
      return { mode: lightMode, name: LIGHT_MODES[lightMode], on: lightsOn };
    },
    triggerStar() {
      starFlash = 1.5;
      lightBoost = 1.2;
    },
    flashLights() {
      lightBoost = 1.1;
    },
    update(dt, elapsed) {
      if (starFlash > 0) starFlash = Math.max(0, starFlash - dt);
      if (lightBoost > 0) lightBoost = Math.max(0, lightBoost - dt * 0.85);
      const flash = starFlash > 0 ? Math.sin((starFlash / 1.5) * Math.PI) : 0;
      topper.scale.setScalar((1 + Math.sin(elapsed * 2.1) * 0.02) * (1 + flash * 0.32));
      topper.rotation.y = Math.sin(elapsed * 0.35) * 0.1;

      colorUpdateAcc += dt;
      if (lightsOn) {
        starGlow.material.opacity = 0.28 + Math.sin(elapsed * 2.6) * 0.05 + flash * 0.26;
        if (colorUpdateAcc >= 0.05) {
          colorUpdateAcc = 0;
          for (let i = 0; i < bulbPts.length; i++) {
            if (lightMode === 0) {
              const s = 1.0 + lightBoost * 0.42 + Math.sin(elapsed * 2.2 + i * 0.3) * 0.06;
              bulbColor.setRGB(2.6 * s, 1.58 * s, 0.58 * s);
            } else if (lightMode === 1) {
              const b = 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(elapsed * 2.0 - i * 0.09));
              const s = b * (1.1 + lightBoost * 0.4);
              bulbColor.setRGB(2.7 * s, 1.52 * s, 0.52 * s);
            } else {
              const baseC = festivePal[i % festivePal.length];
              const tw = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(elapsed * 4.6 + i * 1.37));
              const s = tw * (1.05 + lightBoost * 0.45);
              bulbColor.setRGB(baseC.r * s, baseC.g * s, baseC.b * s);
            }
            bulbs.setColorAt(i, bulbColor);
          }
          if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
        }
        glowMat.color.setHex(lightMode === 2 ? 0xffd28e : 0xffc66e);
        glowMat.opacity = (lightMode === 1 ? 0.38 + 0.14 * Math.sin(elapsed * 2.0) : 0.48) + lightBoost * 0.14;
      } else {
        if (colorUpdateAcc >= 0.15) {
          colorUpdateAcc = 0;
          bulbColor.setRGB(0.22, 0.18, 0.15);
          for (let i = 0; i < bulbPts.length; i++) bulbs.setColorAt(i, bulbColor);
          if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
        }
      }
    },
  };
}
