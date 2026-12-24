import * as THREE from 'three';
import {
  createPaperMat,
  makeSoftGlowHalo,
  makeGroundWarmDecal,
  registerRouteCutoutSlot,
} from './paper-world-core.js';

/**
 * 路线 4 · 折纸小船冰河环岛漂流线 (`route4-boat-cruise.js`)
 * 100% 沿用现有立体书纯 papercraft 手绘水彩纸艺风格：
 * 1. 桥头东岸木栈道码头 + 停泊的奶白烫金折纸小帆船（点击登船启航）
 * 2. 沿真实冰川河道穿行木桥拱洞、环绕河心八角圣诞岛一整圈（低仰角宏微视角）
 * 3. 航行中随时撒放船尾暖光纸折许愿河灯，在水面拖出摇曳光带
 * 4. 河岸浮冰手绘双企鹅（点击滑冰转圈）+ 浮冰河狸（点击拍尾溅水花）+ 覆雪芦苇丛
 */

/* ==================== 1. 手绘水彩纸艺贴图生成器 ==================== */
function makeOrigamiSailTex() {
  const w = 256, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#fffdf7');
  g.addColorStop(0.6, '#f6efe0');
  g.addColorStop(1, '#e8dcc4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // 烫金细边与雪花纹
  ctx.strokeStyle = '#d9ab50';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.strokeStyle = 'rgba(217, 171, 80, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.moveTo(w * 0.45, h * 0.58);
    ctx.lineTo(w * 0.45 + Math.cos(a) * 34, h * 0.58 + Math.sin(a) * 34);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePenguinsStandeeTex() {
  const w = 384, h = 320;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // 奶油白模切纸边
  ctx.fillStyle = '#faf5ea';
  ctx.beginPath();
  ctx.roundRect(42, 46, 300, 242, 68);
  ctx.fill();

  const drawPenguin = (cx, cy, s, flip = 1) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s * flip, s);
    // 蓝灰脊背
    ctx.fillStyle = '#3d4f68';
    ctx.beginPath(); ctx.ellipse(0, 12, 40, 62, 0, 0, Math.PI * 2); ctx.fill();
    // 奶白肚皮
    ctx.fillStyle = '#fdfaf2';
    ctx.beginPath(); ctx.ellipse(8, 22, 26, 46, 0, 0, Math.PI * 2); ctx.fill();
    // 翅膀
    ctx.fillStyle = '#324259';
    ctx.beginPath(); ctx.ellipse(-28, 16, 12, 34, 0.35, 0, Math.PI * 2); ctx.fill();
    // 圆头与小眼
    ctx.fillStyle = '#3d4f68';
    ctx.beginPath(); ctx.arc(2, -46, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(10, -48, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e222a';
    ctx.beginPath(); ctx.arc(12, -48, 3, 0, Math.PI * 2); ctx.fill();
    // 橘黄小嘴与脚丫
    ctx.fillStyle = '#e59436';
    ctx.beginPath(); ctx.moveTo(22, -48); ctx.lineTo(42, -42); ctx.lineTo(22, -36); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-6, 74, 14, 6, 0, 0, Math.PI * 2); ctx.ellipse(16, 74, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    // 小红围巾
    ctx.fillStyle = '#c83c38';
    ctx.fillRect(-18, -26, 40, 11);
    ctx.restore();
  };
  drawPenguin(135, 198, 0.92, 1);
  drawPenguin(248, 188, 1.05, -1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBeaverStandeeTex() {
  const w = 384, h = 320;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#faf5ea';
  ctx.beginPath();
  ctx.ellipse(192, 182, 134, 112, 0, 0, Math.PI * 2);
  ctx.fill();

  // 扁平网纹尾巴
  ctx.fillStyle = '#5a3d2a';
  ctx.beginPath(); ctx.ellipse(274, 240, 44, 18, -0.25, 0, Math.PI * 2); ctx.fill();
  // 圆滚滚暖棕身体
  ctx.fillStyle = '#8b5b36';
  ctx.beginPath(); ctx.ellipse(186, 206, 68, 62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b48258';
  ctx.beginPath(); ctx.ellipse(162, 214, 38, 44, 0, 0, Math.PI * 2); ctx.fill();
  // 圆头、小圆耳与可爱大门牙
  ctx.fillStyle = '#94623c';
  ctx.beginPath(); ctx.arc(178, 128, 44, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(146, 94, 12, 0, Math.PI * 2); ctx.arc(208, 94, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241812';
  ctx.beginPath(); ctx.arc(162, 122, 5, 0, Math.PI * 2); ctx.arc(192, 122, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(174, 136, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(166, 144, 7, 13);
  ctx.fillRect(175, 144, 7, 13);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeReedsStandeeTex() {
  const w = 256, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  const stalks = [
    [68, 240, 42, 74, '#9b8359'],
    [104, 240, 88, 48, '#8a724a'],
    [136, 240, 142, 42, '#a48d62'],
    [172, 240, 198, 66, '#8e7750'],
    [194, 240, 224, 102, '#a18b64'],
  ];
  for (const [x0, y0, x1, y1, col] of stalks) {
    ctx.strokeStyle = '#faf5ea';
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) * 0.5, y0 - 70, x1, y1); ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) * 0.5, y0 - 70, x1, y1); ctx.stroke();
    // 香蒲绒穗 + 顶雪
    ctx.fillStyle = '#6c492d';
    ctx.beginPath(); ctx.ellipse(x1, y1 + 14, 9, 22, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbf8f2';
    ctx.beginPath(); ctx.ellipse(x1, y1 - 4, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeOrigamiBoat() {
  const g = new THREE.Group();
  const hullMat = createPaperMat({ color: 0xf8f3e6, emissive: 0x26221c, emissiveIntensity: 0.22, side: THREE.DoubleSide });
  const deckMat = createPaperMat({ color: 0x9c6e46 });
  const goldMat = createPaperMat({ color: 0xe6bc62, emissive: 0x45320e, emissiveIntensity: 0.26 });
  const redTrimMat = createPaperMat({ color: 0xb9342d });
  const sailMat = createPaperMat({ map: makeOrigamiSailTex(), emissive: 0x262018, emissiveIntensity: 0.24, side: THREE.DoubleSide });

  // 双层折纸船壳（外折船底 + 镂空船舷围边 + 内嵌木甲板与坐凳，告别实心方块）
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.56);
  hullShape.lineTo(0.80, 0.30);
  hullShape.lineTo(0.64, -1.22);
  hullShape.lineTo(0, -1.48);
  hullShape.lineTo(-0.64, -1.22);
  hullShape.lineTo(-0.80, 0.30);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 1 });
  hullGeo.rotateX(Math.PI * 0.5);
  hullGeo.translate(0, 0.28, 0);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // 抬高折纸船舷（外高内凹）+ 内嵌木甲板与两条木坐凳
  const rimPts = [
    new THREE.Vector3(0, 0.54, 1.58),
    new THREE.Vector3(0.82, 0.48, 0.30),
    new THREE.Vector3(0.66, 0.50, -1.24),
    new THREE.Vector3(0, 0.56, -1.50),
    new THREE.Vector3(-0.66, 0.50, -1.24),
    new THREE.Vector3(-0.82, 0.48, 0.30),
  ];
  const rimCurve = new THREE.CatmullRomCurve3(rimPts, true);
  const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 30, 0.048, 6, true), goldMat);
  const redBand = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 30, 0.032, 6, true), redTrimMat);
  redBand.position.y = -0.10;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 2.05), deckMat);
  deck.position.set(0, 0.32, -0.10);
  for (const bz of [-0.62, 0.52]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.26), deckMat);
    bench.position.set(0, 0.42, bz);
    g.add(bench);
  }
  // 船尾木舵 + 船头鎏金小提灯
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.36), deckMat);
  rudder.position.set(0, 0.24, -1.56);
  const bowLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), createPaperMat({ color: 0xffe6a0, emissive: 0xffb346, emissiveIntensity: 1.25 }));
  bowLamp.position.set(0, 0.68, 1.52);
  g.add(rim, redBand, deck, rudder, bowLamp);

  // 中央折纸桅杆 + 水平帆桁 + 鼓风微弧折纸主帆/前帆 + 纤细斜拉索 + 金三角旗
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 2.48, 8), createPaperMat({ color: 0x7c5534 }));
  mast.position.set(0, 1.48, 0.10);
  mast.castShadow = true;
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.28, 6), createPaperMat({ color: 0x7c5534 }));
  boom.rotation.x = Math.PI * 0.5;
  boom.position.set(0.02, 0.62, -0.52);

  const mainSailShape = new THREE.Shape();
  mainSailShape.moveTo(0, 0);
  mainSailShape.lineTo(1.22, 0);
  mainSailShape.quadraticCurveTo(0.76, 1.05, 0, 2.02);
  mainSailShape.closePath();
  const mainSailGeo = new THREE.ShapeGeometry(mainSailShape, 8);
  mainSailGeo.rotateY(Math.PI * 0.5);
  const mainSail = new THREE.Mesh(mainSailGeo, sailMat);
  mainSail.position.set(0.04, 0.62, 0.08);
  mainSail.castShadow = true;

  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(-1.02, 0);
  jibShape.quadraticCurveTo(-0.52, 0.85, 0, 1.56);
  jibShape.closePath();
  const jibGeo = new THREE.ShapeGeometry(jibShape, 8);
  jibGeo.rotateY(Math.PI * 0.5);
  const jibSail = new THREE.Mesh(jibGeo, sailMat);
  jibSail.position.set(-0.02, 0.66, 0.14);
  jibSail.castShadow = true;

  const stayRope = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0, 2.56, 0.10), new THREE.Vector3(0, 0.56, 1.52)), 4, 0.014, 5, false),
    goldMat,
  );
  const flag = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 3), goldMat);
  flag.rotation.x = -Math.PI * 0.5;
  flag.position.set(0, 2.68, -0.08);

  const bowGlow = makeSoftGlowHalo(1.75, 0xffe08a, 0.56);
  bowGlow.position.set(0, 0.72, 1.42);

  // 船身双侧手绘厚卡纸浮雕切卡饰片（切图就绪后贴于 3D 折纸船体两侧增绘本肌理）
  const boatSideArtMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x262018, emissiveIntensity: 0.24 });
  const boatSideL = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.7), boatSideArtMat);
  boatSideL.rotation.y = Math.PI * 0.5;
  boatSideL.position.set(-0.68, 1.38, 0.04);
  boatSideL.visible = false;
  const boatSideR = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.7), boatSideArtMat);
  boatSideR.rotation.y = -Math.PI * 0.5;
  boatSideR.position.set(0.68, 1.38, 0.04);
  boatSideR.visible = false;
  registerRouteCutoutSlot('origami_boat', boatSideArtMat, { onApplied: () => { boatSideL.visible = true; boatSideR.visible = true; } });

  g.add(mast, boom, mainSail, jibSail, stayRope, flag, bowGlow, boatSideL, boatSideR);
  return g;
}

function makeWaterLantern() {
  const g = new THREE.Group();
  const baseMat = createPaperMat({ color: 0xc2925a });
  const wallMat = createPaperMat({ color: 0xfff0c2, emissive: 0xffb848, emissiveIntensity: 1.2, side: THREE.DoubleSide });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.06, 8), baseMat);
  base.position.y = 0.03;
  g.add(base);
  const pShape = new THREE.Shape();
  pShape.moveTo(0, 0); pShape.lineTo(0.14, 0.14); pShape.lineTo(0, 0.36); pShape.lineTo(-0.14, 0.14); pShape.closePath();
  const pGeo = new THREE.ShapeGeometry(pShape);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(pGeo, wallMat);
    p.position.set(Math.sin(a) * 0.20, 0.06, Math.cos(a) * 0.20);
    p.rotation.y = a;
    p.rotation.x = 0.42;
    g.add(p);
  }
  const halo = makeSoftGlowHalo(1.45, 0xffd27a, 0.62);
  halo.position.y = 0.30;
  g.add(halo);
  return g;
}

/* ==================== 2. 主构建入口：路线 4 折纸小船冰河环岛漂流 ==================== */
export function buildRoute4BoatCruise(scene, manager, { islandX, islandZ }) {
  const root = new THREE.Group();
  root.name = 'papercraft-route4-boat-cruise';
  scene.add(root);

  const interactiveMeshes = [];
  const registerHit = (obj, actionId) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData = child.userData || {};
        child.userData.route4Action = actionId;
        interactiveMeshes.push(child);
      }
    });
  };

  // ── A. 桥头东岸原木栈道码头（位于主木桥引桥右侧浅滩）──
  const pierPos = new THREE.Vector3(islandX + 5.2, 0.04, -48.6);
  const pierGroup = new THREE.Group();
  pierGroup.position.copy(pierPos);
  pierGroup.rotation.y = -0.18;
  const woodMat = createPaperMat({ color: 0x8d6342 });
  const darkWood = createPaperMat({ color: 0x5c3e26 });
  const snowMat = createPaperMat({ color: 0xf7f4ec });

  for (let i = 0; i < 6; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.10, 0.44), woodMat);
    plank.position.set(0, 0.22, -i * 0.52);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pierGroup.add(plank);
  }
  for (const sx of [-1.15, 1.15]) {
    for (const sz of [0, -2.55]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.18), darkWood);
      post.position.set(sx, 0.36, sz);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.22), snowMat);
      cap.position.set(sx, 0.80, sz);
      pierGroup.add(post, cap);
    }
  }
  const pierHalo = makeSoftGlowHalo(2.2, 0xffd584, 0.52);
  pierHalo.position.set(0, 0.9, -2.4);
  const pierDecal = makeGroundWarmDecal(3.6, 0xffc66e, 0.22);
  pierGroup.add(pierHalo, pierDecal);
  registerHit(pierGroup, 'enter-route4');
  root.add(pierGroup);

  // ── B. 环岛冰川河道闭合巡游样条（从码头出发 -> 穿过主木桥中央拱洞 -> 绕河心岛一周 -> 回码头）──
  const riverLoop = new THREE.CatmullRomCurve3([
    new THREE.Vector3(islandX + 4.8, 0.06, -52.8),   // 0.00 码头离岸
    new THREE.Vector3(islandX + 0.0, 0.06, -57.2),   // 0.14 穿行木桥桥洞下方
    new THREE.Vector3(islandX - 9.2, 0.06, -63.0),   // 0.28 西河道与双企鹅浮冰
    new THREE.Vector3(islandX - 13.6, 0.06, -77.5),  // 0.44 圣诞岛西侧低仰视
    new THREE.Vector3(islandX - 7.5, 0.06, -90.6),   // 0.58 圣诞岛北侧与极光雪山
    new THREE.Vector3(islandX + 6.8, 0.06, -90.4),   // 0.72 圣诞岛东北弯道
    new THREE.Vector3(islandX + 13.4, 0.06, -77.2),  // 0.84 圣诞岛东侧与泰迪呼应
    new THREE.Vector3(islandX + 9.6, 0.06, -62.5),   // 0.93 河狸浮冰弯道
  ], true);

  // ── C. 奶白烫金折纸小帆船 ──
  const boat = makeOrigamiBoat();
  registerHit(boat, 'enter-route4');
  const initPos = riverLoop.getPointAt(0.0);
  boat.position.copy(initPos);
  boat.lookAt(riverLoop.getPointAt(0.02));
  root.add(boat);

  // ── D. 河岸浮冰双企鹅 & 河狸 & 覆雪芦苇丛 ──
  const floeMat = createPaperMat({ color: 0xeaf2f8, emissive: 0x20344c, emissiveIntensity: 0.22 });
  const penguinGroup = new THREE.Group();
  const pFloe = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.18, 8), floeMat);
  pFloe.position.y = 0.09;
  const pCardMat = createPaperMat({ map: makePenguinsStandeeTex(), alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x222834, emissiveIntensity: 0.26 });
  registerRouteCutoutSlot('penguins', pCardMat);
  const pCard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.65, 2.2),
    pCardMat,
  );
  pCard.position.y = 1.24;
  pCard.castShadow = true;
  penguinGroup.add(pFloe, pCard);
  registerHit(penguinGroup, 'penguins');
  const penguinEntry = manager.add(penguinGroup, {
    x: islandX - 11.8, y: 0, z: -64.2, rotY: 0.45,
    triggerAhead: 36, foldBehind: 36, hz: 2.4, zeta: 0.44, keepOpen: true, tag: 'route4-penguins',
  });

  const beaverGroup = new THREE.Group();
  const bFloe = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.18, 7), floeMat);
  bFloe.position.y = 0.09;
  const bCardMat = createPaperMat({ map: makeBeaverStandeeTex(), alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x26201a, emissiveIntensity: 0.26 });
  registerRouteCutoutSlot('beaver', bCardMat);
  const bCard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 2.15),
    bCardMat,
  );
  bCard.position.y = 1.20;
  bCard.castShadow = true;
  beaverGroup.add(bFloe, bCard);
  registerHit(beaverGroup, 'beaver');
  const beaverEntry = manager.add(beaverGroup, {
    x: islandX + 11.8, y: 0, z: -63.8, rotY: -0.52,
    triggerAhead: 36, foldBehind: 36, hz: 2.4, zeta: 0.44, keepOpen: true, tag: 'route4-beaver',
  });

  // 沿岸 6 簇覆雪水彩芦苇丛
  const reedTex = makeReedsStandeeTex();
  const reedMat = createPaperMat({ map: reedTex, alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x22201c, emissiveIntensity: 0.22 });
  const reedSpots = [
    [islandX - 6.2, -51.0, 0.25],
    [islandX + 8.6, -53.2, -0.35],
    [islandX - 15.2, -73.0, 0.65],
    [islandX + 15.4, -74.0, -0.60],
    [islandX - 9.8, -92.5, 0.15],
    [islandX + 9.2, -92.2, -0.20],
  ];
  reedSpots.forEach(([rx, rz, rot], i) => {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), reedMat);
    rMesh.position.y = 1.1;
    manager.add(rMesh, {
      x: rx, y: 0, z: rz, rotY: rot,
      triggerAhead: 36, foldBehind: 36, hz: 2.5 + i * 0.05, zeta: 0.46, keepOpen: true, tag: 'route4-reeds',
    });
  });

  // ── E. 船尾暖光纸灯漂流光带 ──
  const trailLanterns = [];
  for (let i = 0; i < 4; i++) {
    const lm = makeWaterLantern();
    const u0 = (0.86 + i * 0.03) % 1.0;
    lm.position.copy(riverLoop.getPointAt(u0));
    root.add(lm);
    trailLanterns.push({ mesh: lm, u: u0 });
  }

  // ── F. 漂流状态与驱动 API ──
  let boatU = 0.0;
  let sailing = false;
  let speedMul = 1.0;
  let penguinSpinT = 0;
  let beaverSplashT = 0;
  let droppedLanterns = 0;
  let penguinClicks = 0;
  let beaverClicks = 0;

  function dropTailLantern() {
    droppedLanterns += 1;
    const lm = makeWaterLantern();
    const uDrop = (boatU - 0.025 + 1.0) % 1.0;
    lm.position.copy(riverLoop.getPointAt(uDrop));
    root.add(lm);
    trailLanterns.push({ mesh: lm, u: uDrop });
    if (trailLanterns.length > 14) {
      const old = trailLanterns.shift();
      root.remove(old.mesh);
    }
    return droppedLanterns;
  }

  function triggerPenguins() {
    penguinSpinT = 2.4;
    penguinClicks += 1;
    return penguinClicks;
  }

  function triggerBeaver() {
    beaverSplashT = 2.2;
    beaverClicks += 1;
    return beaverClicks;
  }

  function setBoatU(u) {
    boatU = ((u % 1.0) + 1.0) % 1.0;
    const p = riverLoop.getPointAt(boatU);
    const nxt = riverLoop.getPointAt((boatU + 0.015) % 1.0);
    boat.position.copy(p);
    boat.lookAt(nxt);
  }

  function update(dt, elapsed, isActive = false, steerDir = 0) {
    if (isActive) {
      const baseSpd = sailing ? 0.052 * speedMul : 0.0;
      const manualSpd = steerDir * 0.085;
      boatU = ((boatU + (baseSpd + manualSpd) * dt) % 1.0 + 1.0) % 1.0;
    }
    const p = riverLoop.getPointAt(boatU);
    const nxt = riverLoop.getPointAt((boatU + 0.015) % 1.0);
    boat.position.set(p.x, p.y + Math.sin(elapsed * 2.8) * 0.055, p.z);
    boat.lookAt(nxt.x, p.y, nxt.z);
    boat.rotation.z += Math.sin(elapsed * 2.1) * 0.045;

    // 船尾纸灯随缓慢水波轻漂
    for (let i = 0; i < trailLanterns.length; i++) {
      const tl = trailLanterns[i];
      tl.u = (tl.u + 0.008 * dt) % 1.0;
      const lp = riverLoop.getPointAt(tl.u);
      tl.mesh.position.set(lp.x, lp.y + Math.sin(elapsed * 3.0 + i) * 0.04, lp.z);
      tl.mesh.rotation.y = elapsed * 0.5 + i;
    }

    if (penguinSpinT > 0) {
      penguinSpinT = Math.max(0, penguinSpinT - dt);
      const k = penguinSpinT / 2.4;
      pCard.rotation.y = (1 - k) * Math.PI * 4;
      pCard.position.y = 1.24 + Math.abs(Math.sin(elapsed * 12)) * 0.34 * k;
    } else {
      pCard.rotation.y = 0;
      pCard.position.y = 1.24;
    }

    if (beaverSplashT > 0) {
      beaverSplashT = Math.max(0, beaverSplashT - dt);
      const k = beaverSplashT / 2.2;
      bCard.rotation.z = Math.sin(elapsed * 14) * 0.16 * k;
      bCard.position.y = 1.20 + Math.abs(Math.sin(elapsed * 11)) * 0.25 * k;
    } else {
      bCard.rotation.z = 0;
      bCard.position.y = 1.20;
    }
  }

  return {
    root,
    boat,
    pierPos,
    riverLoop,
    interactiveMeshes,
    penguinEntry,
    beaverEntry,
    setSailing: (on) => { sailing = !!on; },
    toggleSailing: () => { sailing = !sailing; return sailing; },
    setSpeedMul: (m) => { speedMul = THREE.MathUtils.clamp(m, 0.5, 2.2); },
    setBoatU,
    getBoatPos: () => boat.position.clone(),
    getBoatDir: () => riverLoop.getTangentAt(boatU),
    dropTailLantern,
    triggerPenguins,
    triggerBeaver,
    getState: () => ({
      boatU: +boatU.toFixed(3),
      sailing,
      droppedLanterns,
      activeLanterns: trailLanterns.length,
      penguinClicks,
      beaverClicks,
    }),
    update,
  };
}
