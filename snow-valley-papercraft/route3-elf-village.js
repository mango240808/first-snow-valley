import * as THREE from 'three';
import {
  createPaperMat,
  makeSoftGlowHalo,
  makeGroundWarmDecal,
  makeSlottedPine,
  makeSnowHillCutout,
  registerRouteCutoutSlot,
} from './paper-world-core.js';

/**
 * 路线 3 · 糖果拱桥与圣诞精灵工坊小镇 (`route3-elf-village.js`)
 * 100% 沿用现有立体书纯 papercraft 手绘水彩纸艺风格（棉浆哑光纸面 + 奶油模切纸边 + 折痕弹簧 + 暖金柔光晕）：
 * 1. 衔接河心岛北侧的红白条纹拐杖糖拱桥（点击或自导航直达小镇广场）
 * 2. 中央剖面圣诞玩具工坊（敞开式盒折剖面 + 拉条驱动礼物传送带 + 旋转胡桃夹子工作台 + 跳跳小丑发条礼盒）
 * 3. 左侧北极星纸艺邮局（点击邮筒折出并放飞沿大弧线滑翔的发光折纸飞机）
 * 4. 右侧覆雪驯鹿暖棚（投喂纸艺干草点亮领头驯鹿红鼻子并联动空中圣诞雪橇欢呼）
 * 5. 背景极光雪山折页 + 手绘十字插接雪松群 + 暖光纸艺街灯
 */

/* ==================== 1. 手绘水彩纸艺贴图生成器 ==================== */
function makeCandyStripeTex() {
  const w = 512, h = 128;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c83c3c';
  for (let x = -h; x < w + h; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 22, 0);
    ctx.lineTo(x + 22 - h * 0.55, h);
    ctx.lineTo(x - h * 0.55, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#f5efe2';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function makeWorkshopBackWallTex() {
  const w = 1024, h = 640;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#7c5337');
  bg.addColorStop(1, '#583723');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(42, 24, 14, 0.45)';
  ctx.lineWidth = 4;
  for (let y = 56; y < h; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // 二层阁楼木栏杆与玩具盒剪影
  ctx.fillStyle = '#4b2d1b';
  ctx.fillRect(28, 126, w - 56, 22);
  ctx.fillStyle = '#6c4529';
  for (let x = 56; x < w - 56; x += 44) {
    ctx.fillRect(x, 76, 12, 54);
  }
  ctx.fillRect(28, 72, w - 56, 12);

  // 墙面手绘齿轮与玩具设计草图
  ctx.strokeStyle = '#e5b864';
  ctx.lineWidth = 8;
  for (const [gx, gy, gr] of [[210, 290, 56], [302, 248, 34], [800, 275, 50]]) {
    ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(gx, gy, gr * 0.35, 0, Math.PI * 2); ctx.stroke();
  }

  // 中央透雪夜拱窗
  ctx.fillStyle = '#20365c';
  ctx.beginPath();
  ctx.roundRect(420, 178, 184, 210, [92, 92, 8, 8]);
  ctx.fill();
  ctx.strokeStyle = '#f4ead8';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(512, 178); ctx.lineTo(512, 388);
  ctx.moveTo(420, 286); ctx.lineTo(604, 286);
  ctx.stroke();

  // 顶部松枝花环与彩球
  ctx.strokeStyle = '#3c6e47';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(36, 48);
  ctx.quadraticCurveTo(w * 0.25, 108, w * 0.5, 56);
  ctx.quadraticCurveTo(w * 0.75, 108, w - 36, 48);
  ctx.stroke();
  for (const [bx, by, col] of [[240, 86, '#d8433c'], [512, 60, '#f0c45c'], [780, 86, '#d8433c']]) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
  }

  ctx.strokeStyle = '#faf4e6';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, w - 18, h - 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makePostOfficeFrontTex() {
  const w = 512, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#a83434';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f6efe2';
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // 糖果装饰边柱
  ctx.fillStyle = '#f4eee2';
  ctx.fillRect(22, 22, 18, h - 44);
  ctx.fillRect(w - 40, 22, 18, h - 44);

  // 烫金招牌
  ctx.fillStyle = '#25344f';
  ctx.fillRect(58, 46, 396, 84);
  ctx.strokeStyle = '#e7be62';
  ctx.lineWidth = 5;
  ctx.strokeRect(64, 52, 384, 72);
  ctx.fillStyle = '#fce5a2';
  ctx.font = 'bold 34px "Kaiti SC", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ 北极星纸艺邮局 ★', w * 0.5, 89);

  // 暖光木格窗 + 拱门
  const wg = ctx.createRadialGradient(146, 252, 12, 146, 252, 95);
  wg.addColorStop(0, '#fff7cf');
  wg.addColorStop(1, '#efb852');
  ctx.fillStyle = wg;
  ctx.fillRect(72, 178, 148, 148);
  ctx.strokeStyle = '#f8f3e6';
  ctx.lineWidth = 8;
  ctx.strokeRect(72, 178, 148, 148);
  ctx.beginPath();
  ctx.moveTo(146, 178); ctx.lineTo(146, 326);
  ctx.moveTo(72, 252); ctx.lineTo(220, 252);
  ctx.stroke();

  ctx.fillStyle = '#5c3824';
  ctx.beginPath();
  ctx.roundRect(278, 210, 152, 290, [76, 76, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = '#e6bd64';
  ctx.lineWidth = 6;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeReindeerStandeeTex(noseLit = false) {
  const w = 512, h = 448;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#faf5ea';
  ctx.beginPath();
  ctx.roundRect(44, 42, 424, 378, 86);
  ctx.fill();

  const drawDeer = (cx, cy, scale, isLeader) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#5c3c24';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 26, -78);
      ctx.lineTo(dir * 54, -142);
      ctx.moveTo(dir * 42, -116);
      ctx.lineTo(dir * 72, -124);
      ctx.moveTo(dir * 38, -104);
      ctx.lineTo(dir * 18, -138);
      ctx.stroke();
    }
    ctx.fillStyle = isLeader ? '#9b673f' : '#855734';
    ctx.beginPath(); ctx.ellipse(0, 56, 74, 88, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c83a36';
    ctx.fillRect(-52, 12, 104, 24);
    ctx.fillStyle = '#f2c85b';
    ctx.beginPath(); ctx.arc(0, 38, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isLeader ? '#ab7448' : '#92633d';
    ctx.beginPath(); ctx.ellipse(0, -34, 52, 48, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241a15';
    ctx.beginPath(); ctx.arc(-18, -42, 6, 0, Math.PI * 2); ctx.arc(18, -42, 6, 0, Math.PI * 2); ctx.fill();
    if (isLeader) {
      if (noseLit) {
        const ng = ctx.createRadialGradient(0, -16, 4, 0, -16, 42);
        ng.addColorStop(0, '#ff6a5c');
        ng.addColorStop(0.5, 'rgba(255, 72, 54, 0.58)');
        ng.addColorStop(1, 'rgba(255, 72, 54, 0)');
        ctx.fillStyle = ng;
        ctx.beginPath(); ctx.arc(0, -16, 42, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = noseLit ? '#ff3b30' : '#b8322c';
      ctx.beginPath(); ctx.arc(0, -16, 13, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#3b261b';
      ctx.beginPath(); ctx.arc(0, -16, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  drawDeer(175, 255, 0.86, false);
  drawDeer(332, 245, 1.0, true);

  ctx.fillStyle = '#d9b45a';
  ctx.fillRect(68, 344, 376, 54);
  ctx.strokeStyle = '#6f4c2b';
  ctx.lineWidth = 8;
  ctx.strokeRect(68, 344, 376, 54);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeVillageBackdropTex() {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#182848');
  bg.addColorStop(0.52, '#2d476c');
  bg.addColorStop(1, '#68799e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const curtains = [
    { y: 145, col: 'rgba(104, 224, 174, 0.42)', amp: 44 },
    { y: 112, col: 'rgba(182, 136, 228, 0.34)', amp: 36 },
    { y: 195, col: 'rgba(130, 238, 194, 0.30)', amp: 50 },
  ];
  for (const ct of curtains) {
    ctx.fillStyle = ct.col;
    ctx.beginPath();
    ctx.moveTo(0, ct.y);
    for (let x = 0; x <= w; x += 32) {
      ctx.lineTo(x, ct.y + Math.sin(x * 0.008 + ct.y) * ct.amp);
    }
    ctx.lineTo(w, ct.y - 88);
    ctx.lineTo(0, ct.y - 88);
    ctx.closePath();
    ctx.fill();
  }

  let seed = 9031;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle = `rgba(255, 250, 232, ${0.45 + rnd() * 0.55})`;
    ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h * 0.72, 1.0 + rnd() * 2.0, 0, Math.PI * 2); ctx.fill();
  }

  const drawRange = (pts, fillLight, fillShade) => {
    ctx.fillStyle = fillLight;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fillShade;
    for (let i = 1; i < pts.length - 1; i += 2) {
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      ctx.lineTo(pts[i][0] + 24, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#f6f2e8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
  };
  drawRange([[0, 390], [170, 218], [330, 355], [520, 250], [700, 355], [850, 200], [1024, 345]], '#dce5f2', '#95a7c7');
  drawRange([[0, 445], [140, 325], [295, 425], [460, 315], [640, 420], [810, 305], [1024, 415]], '#f2f0ea', '#b2c0d8');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makePaperAirplane() {
  const g = new THREE.Group();
  const mat = createPaperMat({
    color: 0xfff8e6,
    emissive: 0xffd27a,
    emissiveIntensity: 0.82,
    side: THREE.DoubleSide,
  });
  const leftGeo = new THREE.BufferGeometry();
  leftGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0.95,   -0.68, 0.08, -0.55,   0, 0.02, -0.42,
  ]), 3));
  leftGeo.computeVertexNormals();
  const rightGeo = new THREE.BufferGeometry();
  rightGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0.95,   0, 0.02, -0.42,   0.68, 0.08, -0.55,
  ]), 3));
  rightGeo.computeVertexNormals();
  const keelGeo = new THREE.BufferGeometry();
  keelGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0.95,   0, -0.22, -0.48,   0, 0.02, -0.42,
  ]), 3));
  keelGeo.computeVertexNormals();

  g.add(new THREE.Mesh(leftGeo, mat), new THREE.Mesh(rightGeo, mat), new THREE.Mesh(keelGeo, mat));
  const halo = makeSoftGlowHalo(1.8, 0xffe094, 0.68);
  g.add(halo);
  return g;
}

function makeVillageLantern() {
  const g = new THREE.Group();
  const postMat = createPaperMat({ color: 0x4f3523 });
  const lampMat = createPaperMat({ color: 0xffe6a0, emissive: 0xffb346, emissiveIntensity: 1.25 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.2, 0.10), postMat);
  post.position.y = 1.1; post.castShadow = true;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), lampMat);
  lamp.position.y = 2.34;
  const halo = makeSoftGlowHalo(1.5, 0xffd27a, 0.56);
  halo.position.set(0, 2.34, 0.12);
  g.add(post, lamp, halo);
  return g;
}

/* ==================== 2. 主构建入口：路线 3 精灵工坊小镇 ==================== */
export function buildRoute3ElfVillage(scene, manager, pathCenterX) {
  const root = new THREE.Group();
  root.name = 'papercraft-route3-elf-village';
  scene.add(root);

  const interactiveMeshes = [];
  const registerHit = (obj, actionId) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData = child.userData || {};
        child.userData.route3Action = actionId;
        interactiveMeshes.push(child);
      }
    });
  };

  // 小镇广场锚定在河心岛北侧延展净空区 (x = 0, z = -128)，不干扰主谷远山与路线 1/2
  const villageOrigin = new THREE.Vector3(0.0, 0.0, -128.0);
  const villageGroup = new THREE.Group();
  villageGroup.position.copy(villageOrigin);
  root.add(villageGroup);

  // ── A. 红白拐杖糖拱桥（前景跨越冰河通向小镇广场）──
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-2.5, 0, 14.5);
  bridgeGroup.rotation.y = 0.22;
  villageGroup.add(bridgeGroup);

  const candyMat = createPaperMat({ map: makeCandyStripeTex(), emissive: 0x2a1414, emissiveIntensity: 0.22 });
  const deckMat = createPaperMat({ color: 0x9b6d46 });
  for (let i = 0; i < 11; i++) {
    const u = i / 10;
    const z = THREE.MathUtils.lerp(5.8, -5.8, u);
    const y = Math.sin(u * Math.PI) * 1.45 + 0.16;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.08), deckMat);
    plank.position.set(0, y, z);
    plank.rotation.x = -Math.cos(u * Math.PI) * 0.22;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }
  for (const side of [-1, 1]) {
    const railPts = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      railPts.push(new THREE.Vector3(side * 1.72, Math.sin(u * Math.PI) * 1.45 + 1.02, THREE.MathUtils.lerp(5.8, -5.8, u)));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const railMesh = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 24, 0.13, 8, false), candyMat);
    railMesh.castShadow = true;
    bridgeGroup.add(railMesh);
    for (let i = 0; i <= 4; i++) {
      const p = railCurve.getPointAt(i / 4);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.98, 8), candyMat);
      post.position.set(p.x, p.y - 0.49, p.z);
      bridgeGroup.add(post);
    }
  }
  registerHit(bridgeGroup, 'enter-route3');

  // 小镇雪地与冰河折纸底座
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(18.5, 19.5, 0.32, 32),
    createPaperMat({ color: 0xf4f2ec, emissive: 0x1a2236, emissiveIntensity: 0.18 }),
  );
  plaza.position.set(0, -0.14, 1.5);
  plaza.receiveShadow = true;
  villageGroup.add(plaza);

  const riverStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 6.2),
    createPaperMat({ color: 0x9ac4e2, emissive: 0x1b3352, emissiveIntensity: 0.22 }),
  );
  riverStrip.rotation.x = -Math.PI * 0.5;
  riverStrip.position.set(0, 0.04, 14.2);
  villageGroup.add(riverStrip);

  // ── B. 中央 · 剖面圣诞玩具工坊（拉条传送带 + 胡桃夹子台 + 跳跳小丑礼盒）──
  const workshop = new THREE.Group();
  workshop.position.set(0, 0.02, -1.5);
  villageGroup.add(workshop);

  const wallMat = createPaperMat({ map: makeWorkshopBackWallTex(), emissive: 0x2c1b10, emissiveIntensity: 0.26 });
  const sideWoodMat = createPaperMat({ color: 0x6f482e });
  const roofMat = createPaperMat({ color: 0xf5f2eb });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.2, 0.28), wallMat);
  backWall.position.set(0, 3.1, -3.2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.2, 6.4), sideWoodMat);
  leftWall.position.set(-5.16, 3.1, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.2, 6.4), sideWoodMat);
  rightWall.position.set(5.16, 3.1, 0);
  const floorWood = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.24, 6.4), createPaperMat({ color: 0x8d5e3b }));
  floorWood.position.set(0, 0.12, 0);

  const roofL = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.26, 7.4), roofMat);
  roofL.position.set(-2.78, 7.25, 0);
  roofL.rotation.z = 0.42;
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.26, 7.4), roofMat);
  roofR.position.set(2.78, 7.25, 0);
  roofR.rotation.z = -0.42;
  // 工坊屋脊梁 + 糖果红金檐口装饰 + 山墙复古大挂钟 + 砖帽覆雪烟囱 + 四角拐杖糖柱
  const goldTrimMat = createPaperMat({ color: 0xe6be63, emissive: 0x3a280a, emissiveIntensity: 0.25 });
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 7.6), createPaperMat({ color: 0xb9342d }));
  ridgeBeam.position.set(0, 8.58, 0);
  const clockDial = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.14, 16), createPaperMat({ color: 0xfff4dc, emissive: 0x453216, emissiveIntensity: 0.32 }));
  clockDial.rotation.x = Math.PI * 0.5;
  clockDial.position.set(0, 7.42, 3.32);
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.08, 6, 18), goldTrimMat);
  clockRim.position.set(0, 7.42, 3.36);
  const clockHandH = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.06), createPaperMat({ color: 0x2a1d14 }));
  clockHandH.position.set(0.10, 7.52, 3.42);
  clockHandH.rotation.z = -0.55;
  const clockHandM = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.06), createPaperMat({ color: 0xb9342d }));
  clockHandM.position.set(-0.14, 7.56, 3.43);
  clockHandM.rotation.z = 0.72;
  for (const sx of [-5.28, 5.28]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 6.2, 10), candyMat);
    col.position.set(sx, 3.1, 3.18);
    workshop.add(col);
  }
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.85, 0.96), createPaperMat({ color: 0x996552 }));
  chimney.position.set(-2.4, 8.2, -1.4);
  const chimSnow = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 1.18), roofMat);
  chimSnow.position.set(-2.4, 9.18, -1.4);
  const wsHalo = makeSoftGlowHalo(7.8, 0xffcc75, 0.50);
  wsHalo.position.set(0, 3.3, -1.0);
  // 手绘厚卡纸玩具工坊山墙牌匾饰片（切图就绪后自动贴装增强层次，保留完整 3D 剖面盒折舞台）
  const wsFacadeMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x2c1b10, emissiveIntensity: 0.26 });
  const wsFacade = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.8), wsFacadeMat);
  wsFacade.position.set(0, 7.3, 3.48);
  wsFacade.visible = false;
  registerRouteCutoutSlot('workshop_front', wsFacadeMat, { onApplied: () => { wsFacade.visible = true; } });
  workshop.add(backWall, leftWall, rightWall, floorWood, roofL, roofR, ridgeBeam, clockDial, clockRim, clockHandH, clockHandM, chimney, chimSnow, wsHalo, wsFacade);

  // B1. 拉条驱动的礼物传送带（增加木质侧护板、双滚轴与十字蝴蝶结礼盒）
  const conveyorGroup = new THREE.Group();
  conveyorGroup.position.set(-2.1, 0.95, 0.55);
  const beltBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.26, 1.38), createPaperMat({ color: 0x3b4858 }));
  const beltRailF = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.16, 0.10), sideWoodMat);
  beltRailF.position.set(0, 0.12, 0.72);
  const beltRailB = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.16, 0.10), sideWoodMat);
  beltRailB.position.set(0, 0.12, -0.72);
  conveyorGroup.add(beltBase, beltRailF, beltRailB);
  const giftColors = [0xd6413a, 0x3c7d52, 0xe8b94f, 0x4d7cb8];
  const beltGifts = [];
  const ribMat = createPaperMat({ color: 0xf8e29c });
  for (let i = 0; i < 4; i++) {
    const gift = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.72), createPaperMat({ color: giftColors[i] }));
    const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.71, 0.14), ribMat);
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.71, 0.76), ribMat);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 5, 10), ribMat);
    bow.position.y = 0.42;
    gift.add(box, ribA, ribB, bow);
    gift.position.y = 0.48;
    conveyorGroup.add(gift);
    beltGifts.push({ mesh: gift, u: i / 4 });
  }
  const pullTab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.48), createPaperMat({ color: 0xf7efe0, emissive: 0x5c3e18, emissiveIntensity: 0.36 }));
  pullTab.position.set(2.68, 0, 0);
  conveyorGroup.add(pullTab);
  registerHit(conveyorGroup, 'conveyor');
  workshop.add(conveyorGroup);

  // B2. 旋转胡桃夹子装配台（精细分件胡桃夹子士兵：黑靴、军装、肩章、白须与金徽礼帽）
  const nutcrackerTable = new THREE.Group();
  nutcrackerTable.position.set(2.55, 0.24, -0.55);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 0.78, 12), createPaperMat({ color: 0x804b31 }));
  pedestal.position.y = 0.39;
  const turntable = new THREE.Group();
  turntable.position.y = 0.82;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.12, 16), goldTrimMat);
  const bootMat = createPaperMat({ color: 0x1d2028 });
  const ncCoatMat = createPaperMat({ color: 0xc93834 });
  const ncWhiteMat = createPaperMat({ color: 0xf7f4ec });
  for (const sx of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.46, 8), bootMat);
    leg.position.set(sx, 0.28, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.56, 8), ncCoatMat);
    arm.position.set(sx * 2.5, 0.84, 0);
    arm.rotation.z = sx > 0 ? -0.18 : 0.18;
    const ep = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), goldTrimMat);
    ep.position.set(sx * 2.35, 1.12, 0);
    turntable.add(leg, arm, ep);
  }
  const ncBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.72, 10), ncCoatMat);
  ncBody.position.y = 0.84;
  const ncBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 0.11, 10), bootMat);
  ncBelt.position.y = 0.64;
  const ncBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), goldTrimMat);
  ncBuckle.position.set(0, 0.64, 0.30);
  const ncHead = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), createPaperMat({ color: 0xf3d4b4 }));
  ncHead.position.y = 1.40;
  const ncBeard = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 8), ncWhiteMat);
  ncBeard.rotation.x = Math.PI;
  ncBeard.position.set(0, 1.20, 0.20);
  const ncHat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.48, 10), createPaperMat({ color: 0x24334d }));
  ncHat.position.y = 1.80;
  const ncHatBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), goldTrimMat);
  ncHatBadge.position.set(0, 1.82, 0.27);
  turntable.add(disc, ncBody, ncBelt, ncBuckle, ncHead, ncBeard, ncHat, ncHatBadge);
  // 手绘厚卡纸胡桃夹子士兵双面切卡（切图就绪后替代几何小人，保持转台旋转！）
  const ncCardMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x2a1c14, emissiveIntensity: 0.26 });
  const ncCard = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.25), ncCardMat);
  ncCard.position.set(0, 1.18, 0);
  ncCard.castShadow = true;
  ncCard.visible = false;
  registerRouteCutoutSlot('nutcracker', ncCardMat, {
    onApplied: () => {
      ncCard.visible = true;
      for (const ch of turntable.children) {
        if (ch !== disc && ch !== ncCard) ch.visible = false;
      }
    },
  });
  turntable.add(ncCard);
  nutcrackerTable.add(pedestal, turntable);
  registerHit(nutcrackerTable, 'nutcracker');
  workshop.add(nutcrackerTable);

  // B3. 跳跳小丑发条礼盒（Jack-in-the-Box）
  const jackBox = new THREE.Group();
  jackBox.position.set(2.35, 0.24, 1.78);
  const jCrate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), createPaperMat({ color: 0x3b6e9c }));
  jCrate.position.y = 0.525;
  const jLidHinge = new THREE.Group();
  jLidHinge.position.set(0, 1.05, -0.525);
  const jLid = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 1.08), createPaperMat({ color: 0xe8b954 }));
  jLid.position.set(0, 0.06, 0.525);
  jLidHinge.add(jLid);
  const jClown = new THREE.Group();
  jClown.position.set(0, 0.52, 0);
  const jSpring = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 1.1, 8), createPaperMat({ color: 0xd9c282 }));
  jSpring.position.y = 0.55;
  const jHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), createPaperMat({ color: 0xfdf5e6 }));
  jHead.position.y = 1.25;
  const jCap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 8), createPaperMat({ color: 0xd9453e }));
  jCap.position.y = 1.72;
  jClown.add(jSpring, jHead, jCap);
  const jackCardMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x2e2016, emissiveIntensity: 0.28 });
  const jackCard = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.05), jackCardMat);
  jackCard.position.set(0, 1.12, 0.06);
  jackCard.visible = false;
  registerRouteCutoutSlot('jack_box', jackCardMat, {
    onApplied: () => {
      jackCard.visible = true;
      jSpring.visible = jHead.visible = jCap.visible = false;
    },
  });
  jClown.add(jackCard);
  jClown.scale.setScalar(0.01);
  jackBox.add(jCrate, jLidHinge, jClown);
  registerHit(jackBox, 'jack-in-box');
  workshop.add(jackBox);

  // ── C. 左侧 · 北极星纸艺邮局与发光折纸飞机 ──
  const postOffice = new THREE.Group();
  postOffice.position.set(-9.4, 0.02, 2.2);
  postOffice.rotation.y = 0.34;
  const poBodyMat = createPaperMat({ map: makePostOfficeFrontTex(), emissive: 0x2b1616, emissiveIntensity: 0.24 });
  const poBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 4.0), poBodyMat);
  poBody.position.y = 2.2;
  poBody.castShadow = true;
  const poCutMat = createPaperMat({ alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x2b1616, emissiveIntensity: 0.26 });
  const poCut = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.4), poCutMat);
  poCut.position.set(0, 2.7, 2.06);
  poCut.visible = false;
  registerRouteCutoutSlot('post_office', poCutMat, { onApplied: () => { poCut.visible = true; } });
  const poRoof = new THREE.Mesh(new THREE.ConeGeometry(3.55, 2.2, 4), roofMat);
  poRoof.position.y = 5.45;
  poRoof.rotation.y = Math.PI * 0.25;
  const poBox = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 1.55, 10), createPaperMat({ color: 0xc22e2b }));
  poBox.position.set(2.8, 0.78, 1.6);
  const poHalo = makeSoftGlowHalo(3.4, 0xffd17a, 0.50);
  poHalo.position.set(0, 2.5, 2.2);
  postOffice.add(poBody, poCut, poRoof, poBox, poHalo);
  registerHit(postOffice, 'paper-plane');
  villageGroup.add(postOffice);

  const planeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-6.8, 2.4, 3.8),
    new THREE.Vector3(-4.5, 8.2, -2.0),
    new THREE.Vector3(2.8, 10.2, -5.2),
    new THREE.Vector3(9.4, 7.4, 2.2),
    new THREE.Vector3(0.0, 5.6, 13.5),
    new THREE.Vector3(-6.8, 2.4, 3.8),
  ]);
  const paperPlane = makePaperAirplane();
  paperPlane.visible = false;
  villageGroup.add(paperPlane);

  // ── D. 右侧 · 覆雪驯鹿暖棚 ──
  const barn = new THREE.Group();
  barn.position.set(9.4, 0.02, 2.4);
  barn.rotation.y = -0.34;
  const barnBack = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.8, 0.28), createPaperMat({ color: 0x69452c }));
  barnBack.position.set(0, 1.9, -1.6);
  const barnRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 4.2), roofMat);
  barnRoof.position.set(0, 4.05, -0.2);
  barnRoof.rotation.x = 0.16;
  const deerTexOff = makeReindeerStandeeTex(false);
  const deerTexOn = makeReindeerStandeeTex(true);
  const deerMat = createPaperMat({ map: deerTexOff, alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x261a12, emissiveIntensity: 0.24 });
  let deerHasOverride = false;
  registerRouteCutoutSlot('reindeer_barn', deerMat, { onApplied: () => { deerHasOverride = true; } });
  const deerCard = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.2), deerMat);
  deerCard.position.set(0, 2.0, 0.3);
  const deerNoseHalo = makeSoftGlowHalo(1.6, 0xff4d42, 0.0);
  deerNoseHalo.position.set(0.68, 2.15, 0.45);
  const barnDecal = makeGroundWarmDecal(4.6, 0xffbd66, 0.24);
  barn.add(barnBack, barnRoof, deerCard, deerNoseHalo, barnDecal);
  registerHit(barn, 'feed-reindeer');
  villageGroup.add(barn);

  // ── E. 极光雪山折页背板 + 十字插接雪松 + 暖光街灯 ──
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 22),
    createPaperMat({ map: makeVillageBackdropTex(), emissive: 0x243450, emissiveIntensity: 0.34, side: THREE.DoubleSide }),
  );
  backdrop.position.set(0, 10.6, -15.5);
  villageGroup.add(backdrop);

  const hill = makeSnowHillCutout(38, 5.2);
  hill.position.set(0, 0, -11.5);
  villageGroup.add(hill);

  const pineCoords = [
    [-13.5, 0, 1.0, 4.2], [-11.5, 0, -6.5, 4.6], [-5.2, 0, -7.8, 3.8],
    [6.5, 0, -7.2, 4.2], [13.2, 0, -3.5, 4.5], [14.2, 0, 5.8, 3.8],
    [-11.8, 0, 12.2, 3.5], [4.6, 0, 11.4, 3.2],
  ];
  pineCoords.forEach(([px, py, pz, ph], idx) => {
    const p = makeSlottedPine(ph, 120 + idx);
    p.position.set(px, py, pz);
    villageGroup.add(p);
  });

  for (const [lx, lz] of [[-5.8, 4.2], [5.8, 4.0]]) {
    const lan = makeVillageLantern();
    lan.position.set(lx, 0, lz);
    villageGroup.add(lan);
  }

  // ── F. 机关状态与驱动 API ──
  let conveyorBoostT = 0;
  let conveyorU = 0;
  let nutcrackerSpinT = 0;
  let jackPopped = false;
  let jackSpringT = 0;
  let planeFlightT = -1;
  let reindeerFedT = 0;
  const counts = { conveyor: 0, nutcracker: 0, jack: 0, plane: 0, reindeer: 0 };

  function pullConveyor() {
    conveyorBoostT = 3.2;
    counts.conveyor += 1;
    return counts.conveyor;
  }
  function spinNutcracker() {
    nutcrackerSpinT = 3.0;
    counts.nutcracker += 1;
    return counts.nutcracker;
  }
  function toggleJackInBox() {
    jackPopped = !jackPopped;
    counts.jack += 1;
    return jackPopped;
  }
  function launchPaperPlane() {
    planeFlightT = 0;
    paperPlane.visible = true;
    counts.plane += 1;
    return counts.plane;
  }
  function feedReindeer() {
    reindeerFedT = 4.5;
    if (!deerHasOverride) {
      deerMat.map = deerTexOn;
      deerMat.needsUpdate = true;
    }
    counts.reindeer += 1;
    return counts.reindeer;
  }

  function update(dt, elapsed) {
    const beltSpeed = conveyorBoostT > 0 ? 0.52 : 0.10;
    if (conveyorBoostT > 0) conveyorBoostT = Math.max(0, conveyorBoostT - dt);
    conveyorU = (conveyorU + beltSpeed * dt) % 1.0;
    for (const g of beltGifts) {
      const u = (g.u + conveyorU) % 1.0;
      g.mesh.position.x = THREE.MathUtils.lerp(-1.95, 1.95, u);
      g.mesh.position.y = 0.48 + Math.sin(u * Math.PI * 8) * (conveyorBoostT > 0 ? 0.06 : 0.015);
    }
    pullTab.position.x = 2.68 + Math.sin(conveyorBoostT * 3.0) * (conveyorBoostT > 0 ? 0.48 : 0);

    const ncSpeed = nutcrackerSpinT > 0 ? 4.2 : 0.45;
    if (nutcrackerSpinT > 0) nutcrackerSpinT = Math.max(0, nutcrackerSpinT - dt);
    turntable.rotation.y += ncSpeed * dt;

    const targetJ = jackPopped ? 1 : 0;
    jackSpringT += (targetJ - jackSpringT) * Math.min(1, dt * 9.5);
    jLidHinge.rotation.x = -jackSpringT * Math.PI * 0.72;
    jClown.scale.setScalar(Math.max(0.01, jackSpringT));
    jClown.rotation.z = jackPopped ? Math.sin(elapsed * 8.5) * 0.14 : 0;

    if (planeFlightT >= 0) {
      planeFlightT += dt / 4.2;
      if (planeFlightT >= 1.0) {
        planeFlightT = -1;
        paperPlane.visible = false;
      } else {
        const p = planeCurve.getPointAt(planeFlightT);
        const nxt = planeCurve.getPointAt(Math.min(0.999, planeFlightT + 0.015));
        paperPlane.position.copy(p);
        paperPlane.lookAt(nxt);
        paperPlane.rotation.z += Math.sin(planeFlightT * Math.PI * 4) * 0.25;
      }
    }

    if (reindeerFedT > 0) {
      reindeerFedT = Math.max(0, reindeerFedT - dt);
      deerNoseHalo.material.opacity = 0.65 + Math.sin(elapsed * 9.0) * 0.20;
      deerCard.rotation.z = Math.sin(elapsed * 7.5) * 0.06;
      if (reindeerFedT === 0 && !deerHasOverride) {
        deerMat.map = deerTexOff;
        deerMat.needsUpdate = true;
      }
    } else {
      deerNoseHalo.material.opacity = 0.0;
      deerCard.rotation.z = 0;
    }
  }

  return {
    root,
    villageOrigin,
    interactiveMeshes,
    pullConveyor,
    spinNutcracker,
    toggleJackInBox,
    launchPaperPlane,
    feedReindeer,
    getState: () => ({
      conveyorActive: conveyorBoostT > 0,
      jackPopped,
      planeFlying: planeFlightT >= 0,
      reindeerLit: reindeerFedT > 0,
      counts: { ...counts },
    }),
    update,
  };
}
