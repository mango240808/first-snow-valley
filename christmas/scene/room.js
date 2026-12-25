import * as THREE from "../../vendor/three.module.min.js";
import { buildCabinVaseBouquet, loadSavedBouquetRecipe, getSmoothVaseProfilePoints, getVaseInnerRadius } from "../../bouquet-flowers.js?v=20261225r56b1";
import {
  box,
  bevelBox,
  cylinder,
  torus,
  lathe,
  sphere,
  tube,
  plane,
  group,
  setInteractive,
  createGlowSprite,
  contactShadowDecal,
  snapToLocalY,
} from "./primitives.js";

const R55_ROOM_REBUILD = !(typeof window !== "undefined" && /[?&]r55=0(?:&|$)/.test(window.location.search || ""));

export const ROOM_SPEC = R55_ROOM_REBUILD
  ? {
      W: 7.80,       // Round 55 扩建：X: [-3.90, +3.90] (45.2㎡)
      D: 5.80,       // Z: [-2.90, +2.90]
      EAVE_H: 2.90,  // 侧墙檐口净高
      RIDGE_H: 4.55, // 中央屋脊净高（容积 2.21×）
      RUG_TOP_Y: 0.0072, // 严守 table.js 红线零变动！
    }
  : {
      W: 5.84,       // 旧版回滚基准
      D: 4.40,
      EAVE_H: 2.48,
      RIDGE_H: 3.46,
      RUG_TOP_Y: 0.0072,
    };

// Round 45: 按统一物理米制尺寸为室内墙面/护墙板/山墙/吊顶生成等比例无缝 UV（杜绝四面墙拉伸与山墙错位）
function applyWorldPlanarUV(mesh, tileW, tileH, { axis = "auto", offsetU = 0, offsetV = 0 } = {}) {
  const geo = mesh?.geometry;
  if (!geo || !geo.attributes?.position) return mesh;
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  let uv = geo.attributes.uv;
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    geo.setAttribute("uv", uv);
  }
  const tw = Math.max(0.05, tileW);
  const th = Math.max(0.05, tileH);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let u, v;
    if (axis === "xy") {
      u = x / tw + offsetU;
      v = y / th + offsetV;
    } else if (axis === "zy") {
      u = z / tw + offsetU;
      v = y / th + offsetV;
    } else if (axis === "xz") {
      u = x / tw + offsetU;
      v = z / th + offsetV;
    } else {
      const nx = nrm ? Math.abs(nrm.getX(i)) : 0;
      const ny = nrm ? Math.abs(nrm.getY(i)) : 0;
      const nz = nrm ? Math.abs(nrm.getZ(i)) : 1;
      if (nx >= ny && nx >= nz) {
        u = z / tw + offsetU;
        v = y / th + offsetV;
      } else if (ny >= nx && ny >= nz) {
        u = x / tw + offsetU;
        v = z / th + offsetV;
      } else {
        u = x / tw + offsetU;
        v = y / th + offsetV;
      }
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return mesh;
}

// Round 48: 真实 3D 圆木凹凸剖面墙体生成器（节距 0.21m 严丝合缝对齐 1.26m / 6 根原木贴图，支持真窗洞/门洞镂空 + 灰泥深沟与墙角/檐口建筑阴角 AO）
function createSculptedLogWall(spanW, wallH, wallT, material, {
  tileW = 1.60,
  tileH = 1.26,
  logPitch = 0.21,
  protrude = 0.017,
  sideAxis = "xy", // "xy" 面向 ±Z，"zy" 面向 ±X
  inwardSign = 1,  // 室内面朝向（+1 或 -1）
  yStart = 0.88,   // 0..0.92 有护墙板，从 0.88 起步平滑过渡到圆木剖面
  openings = [],   // 局域坐标下的真开洞矩形 [{ x0, x1, y0, y1 }]
} = {}) {
  const segX = openings.length > 0 ? Math.max(40, Math.round(spanW / 0.12)) : Math.max(18, Math.round(spanW / 0.28));
  const segsPerLog = 5;
  const numLogs = Math.ceil((wallH - yStart) / logPitch);
  const segY = Math.max(18, numLogs * segsPerLog + 4);

  const geo = new THREE.PlaneGeometry(spanW, wallH, segX, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const colors = new Float32Array(pos.count * 3);

  const inOpening = (lx, ly, margin = 0) => {
    for (const op of openings) {
      if (lx > op.x0 + margin && lx < op.x1 - margin && ly > op.y0 + margin && ly < op.y1 - margin) return true;
    }
    return false;
  };

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i); // -spanW/2 .. +spanW/2
    const ly = pos.getY(i) + wallH * 0.5; // 0 .. wallH
    let dz = 0;
    let grooveAO = 1.0;

    if (ly >= yStart) {
      const logPhase = ((ly / logPitch) % 1 + 1) % 1;
      if (logPhase < 0.11 || logPhase > 0.89) {
        dz = -0.0035;
        grooveAO = 0.68;
      } else {
        const u = (logPhase - 0.11) / 0.78;
        const arch = Math.sin(u * Math.PI);
        dz = Math.pow(arch, 0.78) * protrude;
        grooveAO = 0.72 + 0.28 * Math.pow(arch, 0.45);
      }
    }

    // 墙角（左右 0.58m）、屋檐顶角（顶部 0.34m）与护墙板腰线交界处烘焙真实建筑阴角 AO
    const distCorner = (spanW * 0.5) - Math.abs(lx);
    const cornerAO = 0.62 + 0.38 * Math.min(1.0, distCorner / 0.58);
    const topAO = 0.68 + 0.32 * Math.min(1.0, Math.max(0, wallH - ly) / 0.34);
    const waistAO = ly >= yStart ? (0.78 + 0.22 * Math.min(1.0, (ly - yStart) / 0.14)) : 0.82;
    const ao = Math.max(0.42, Math.min(1.0, grooveAO * cornerAO * topAO * waistAO));

    // 若顶点落入窗/门洞内，向墙外深退以杜绝任何穿帮
    if (inOpening(lx, ly, -0.02)) dz = -0.075;

    pos.setZ(i, dz);
    uv.setXY(i, lx / tileW, ly / tileH);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.99;
    colors[i * 3 + 2] = ao * 0.97;
  }

  // 真开洞：剔除中心落入窗/门洞内部的三角形，避免任何遮挡外景或视差盒
  if (openings.length > 0 && geo.index) {
    const srcIdx = geo.index.array;
    const kept = [];
    for (let t = 0; t < srcIdx.length; t += 3) {
      const a = srcIdx[t], b = srcIdx[t + 1], c = srcIdx[t + 2];
      const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3 + wallH * 0.5;
      if (inOpening(cx, cy, 0.015)) continue;
      kept.push(a, b, c);
    }
    geo.setIndex(kept);
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  if (sideAxis === "xy") {
    mesh.rotation.y = inwardSign > 0 ? 0 : Math.PI;
  } else {
    mesh.rotation.y = inwardSign > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  return mesh;
}

// 为开启 vertexColors 的普通建筑面（山墙、吊顶、护墙板）自动注入建筑阴角 AO 顶点色
function applyBuildingVertexAO(mesh, {
  cornerSpan = 0.52,
  topSpan = 0.32,
  bottomSpan = 0.16,
  minCorner = 0.68,
  minTop = 0.74,
  minBottom = 0.72,
  uniformBase = 1.0,
} = {}) {
  const geo = mesh?.geometry;
  if (!geo || !geo.attributes?.position) return mesh;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const dxMax = Math.max(0.01, bb.max.x - bb.min.x);
  const dyMax = Math.max(0.01, bb.max.y - bb.min.y);
  const dzMax = Math.max(0.01, bb.max.z - bb.min.z);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const dX = Math.min(x - bb.min.x, bb.max.x - x);
    const dZ = Math.min(z - bb.min.z, bb.max.z - z);
    const edgeHoriz = dxMax >= dzMax ? dX : dZ;
    const cAO = minCorner + (1 - minCorner) * Math.min(1, edgeHoriz / Math.max(0.05, cornerSpan));
    const tAO = dyMax > 0.12 ? (minTop + (1 - minTop) * Math.min(1, (bb.max.y - y) / Math.max(0.05, topSpan))) : 1.0;
    const bAO = dyMax > 0.12 ? (minBottom + (1 - minBottom) * Math.min(1, (y - bb.min.y) / Math.max(0.05, bottomSpan))) : 1.0;
    const ao = Math.max(0.45, Math.min(1.0, uniformBase * cAO * tAO * bAO));
    cols[i * 3] = ao;
    cols[i * 3 + 1] = ao;
    cols[i * 3 + 2] = ao;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return mesh;
}

function createWainscotMesh(w, h, d, material, x, y, z, tileW, tileH, axis) {
  const segW = axis === "xy" ? Math.max(6, Math.round(w / 0.55)) : 1;
  const segD = axis === "zy" ? Math.max(6, Math.round(d / 0.55)) : 1;
  const geo = new THREE.BoxGeometry(w, h, d, segW, 4, segD);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  applyWorldPlanarUV(mesh, tileW, tileH, { axis });
  applyBuildingVertexAO(mesh, { cornerSpan: 0.48, topSpan: 0.14, bottomSpan: 0.18, minCorner: 0.68, minTop: 0.78, minBottom: 0.66 });
  return mesh;
}

function createDeepWindow(materials, w = 0.96, h = 1.18, extraSillDepth = 0) {
  const win = group("deep-window");
  const frameGrp = group("deep-window-frame");
  frameGrp.userData.noBatch = true;
  win.add(frameGrp);
  const depth = 0.20;
  const frameT = 0.068;
  // 双层阶梯式厚重实木窗套线脚（R55/R56 挂载 cabin_interior_arch.glb 后由厚墙实木窗套接管并自动隐藏此兜底框，杜绝双框重影！）
  frameGrp.add(bevelBox(w + frameT * 2.2, frameT, depth, 0.008, materials.darkOak, 0, h / 2 + frameT / 2, 0.01));
  frameGrp.add(bevelBox(w + frameT * 3.1, 0.052, 0.055, 0.008, materials.timberBeam, 0, h / 2 + frameT + 0.022, 0.088)); // 上楣挑檐线脚
  const sillD = depth + 0.09 + extraSillDepth;
  const sillZ = 0.036 + extraSillDepth * 0.5;
  const sillMesh = bevelBox(w + frameT * 3.0, 0.062, sillD, 0.009, materials.darkOak, 0, -h / 2 - 0.031, sillZ);
  sillMesh.name = "window-sill";
  frameGrp.add(sillMesh);
  // 窗台下方左右实木托木牛腿
  for (const bx of [-w * 0.40, w * 0.40]) {
    frameGrp.add(bevelBox(0.058, 0.085, 0.095, 0.006, materials.timberBeam, bx, -h / 2 - 0.095, 0.075, { cast: false }));
  }
  frameGrp.add(bevelBox(frameT, h, depth, 0.008, materials.darkOak, -w / 2 - frameT / 2, 0, 0.01));
  frameGrp.add(bevelBox(frameT, h, depth, 0.008, materials.darkOak, w / 2 + frameT / 2, 0, 0.01));
  // 外圈二级阶梯装饰压条（贴在原木内墙前，制造 3.5cm 真实阴影落差）
  frameGrp.add(bevelBox(0.042, h + frameT * 1.6, 0.032, 0.005, materials.timberBeam, -w / 2 - frameT - 0.018, 0, 0.086, { cast: false }));
  frameGrp.add(bevelBox(0.042, h + frameT * 1.6, 0.032, 0.005, materials.timberBeam, w / 2 + frameT + 0.018, 0, 0.086, { cast: false }));

  // 立体倒角六格窗棂
  frameGrp.add(bevelBox(0.030, h, 0.040, 0.004, materials.darkOak, 0, 0, -0.014));
  frameGrp.add(bevelBox(w, 0.028, 0.040, 0.004, materials.darkOak, 0, h * 0.16, -0.014));
  frameGrp.add(bevelBox(w, 0.028, 0.040, 0.004, materials.darkOak, 0, -h * 0.18, -0.014));
  // 黄铜窗扣与侧边黄铜合页
  win.add(bevelBox(0.022, 0.075, 0.022, 0.003, materials.brass, 0.024, -0.07, 0.016, { cast: false }));
  win.add(cylinder(0.008, 0.008, 0.048, materials.brass, 0.046, -0.07, 0.024, 10, { cast: false }).rotateZ(Math.PI / 2));
  for (const hy of [-h * 0.32, h * 0.32]) {
    frameGrp.add(bevelBox(0.016, 0.068, 0.014, 0.002, materials.brass, -w / 2 + 0.012, hy, 0.014, { cast: false }));
    frameGrp.add(bevelBox(0.016, 0.068, 0.014, 0.002, materials.brass, w / 2 - 0.012, hy, 0.014, { cast: false }));
  }

  // Round 48: 三层冬夜极光雪松视差窗箱（彻底告别 128×160 死灰纸板假窗与几何三角树！）
  if (!createDeepWindow._parallaxMats) {
    // 1) 远景层：512×640 深邃午夜宝蓝极光星空与月照覆雪远山
    const bgC = document.createElement("canvas");
    bgC.width = 512; bgC.height = 640;
    const bctx = bgC.getContext("2d");
    const skyG = bctx.createLinearGradient(0, 0, 0, 640);
    skyG.addColorStop(0.0, "#040b18");
    skyG.addColorStop(0.32, "#08192e");
    skyG.addColorStop(0.65, "#0d2944");
    skyG.addColorStop(1.0, "#14304a");
    bctx.fillStyle = skyG;
    bctx.fillRect(0, 0, 512, 640);

    // 柔美翡翠绿与孔雀青极光竖向光幕（与大极光窗外一致色温）
    for (let k = 0; k < 7; k++) {
      const gx = 55 + k * 68;
      const gy = 110 + Math.sin(k * 1.25) * 48;
      const curtainG = bctx.createLinearGradient(gx, gy - 90, gx + 16, gy + 190);
      curtainG.addColorStop(0.0, "rgba(70, 210, 195, 0.0)");
      curtainG.addColorStop(0.35, k % 2 === 0 ? "rgba(62, 232, 178, 0.34)" : "rgba(88, 192, 248, 0.26)");
      curtainG.addColorStop(0.75, "rgba(42, 186, 158, 0.16)");
      curtainG.addColorStop(1.0, "rgba(10, 28, 46, 0.0)");
      bctx.save();
      bctx.translate(gx, gy);
      bctx.rotate(-0.14 + Math.sin(k * 0.9) * 0.08);
      bctx.fillStyle = curtainG;
      bctx.beginPath();
      bctx.ellipse(0, 40, 48 + (k % 3) * 14, 155, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    }
    // 清朗寒夜繁星
    for (let s = 0; s < 96; s++) {
      const sx = (s * 89 + 23) % 496 + 8;
      const sy = (s * 53 + 17) % 350 + 10;
      const sr = (s % 5 === 0) ? 1.8 : 1.05;
      bctx.fillStyle = `rgba(228, 244, 255, ${0.26 + (s % 5) * 0.14})`;
      bctx.beginPath(); bctx.arc(sx, sy, sr, 0, Math.PI * 2); bctx.fill();
    }
    // 起伏远山雪脊轮廓（柔和冷蓝层次，零僵硬锯齿线）
    bctx.fillStyle = "#0b1a2c";
    bctx.beginPath();
    bctx.moveTo(0, 640); bctx.lineTo(0, 438);
    bctx.bezierCurveTo(68, 396, 128, 362, 194, 394);
    bctx.bezierCurveTo(268, 326, 338, 314, 412, 368);
    bctx.bezierCurveTo(458, 344, 490, 352, 512, 362);
    bctx.lineTo(512, 640); bctx.closePath(); bctx.fill();
    // 远景冷蓝雪谷底色
    const snowG = bctx.createLinearGradient(0, 470, 0, 640);
    snowG.addColorStop(0, "rgba(24, 52, 78, 0.78)");
    snowG.addColorStop(1, "rgba(44, 78, 108, 0.92)");
    bctx.fillStyle = snowG;
    bctx.fillRect(0, 495, 512, 145);

    const bgTex = new THREE.CanvasTexture(bgC);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgMat = new THREE.MeshBasicMaterial({ map: bgTex });

    // 2) 中景层：写实不规则羽枝冷杉林剪影 + 月光覆雪簇 + 飘雪微粒（彻底杜绝几何等腰三角形！）
    const fgC = document.createElement("canvas");
    fgC.width = 512; fgC.height = 640;
    const fctx = fgC.getContext("2d");
    fctx.clearRect(0, 0, 512, 640);
    let prng = 4802;
    const pr = () => ((prng = (prng * 16807) % 2147483647) / 2147483647);
    const drawOrganicFir = (tx, baseY, hTree, maxR, tone, snowAlpha) => {
      // 细树干
      fctx.fillStyle = tone;
      fctx.fillRect(tx - 4, baseY - hTree * 0.94, 8, hTree * 0.94);
      // 18 层错落不规则下垂针叶羽枝簇
      const tiers = 18;
      for (let t = 0; t < tiers; t++) {
        const u = t / (tiers - 1);
        const y = baseY - hTree * (0.06 + u * 0.91);
        const rad = maxR * Math.pow(1.0 - u * 0.86, 0.92) * (0.84 + pr() * 0.32);
        const boughs = 3 + Math.floor((1 - u) * 4);
        for (let b = 0; b < boughs; b++) {
          const side = b % 2 === 0 ? 1 : -1;
          const bx = tx + side * (rad * (0.22 + pr() * 0.72));
          const by = y + (1 - u) * 14 * (0.3 + pr() * 0.7);
          const rx = rad * (0.28 + pr() * 0.24);
          const ry = 7 + (1 - u) * 10 * (0.6 + pr() * 0.6);
          fctx.fillStyle = tone;
          fctx.beginPath();
          fctx.ellipse(bx, by, rx, ry, side * (0.22 + pr() * 0.26), 0, Math.PI * 2);
          fctx.fill();
          // 细针羽刺边缘
          for (let n = 0; n < 4; n++) {
            const nx = bx + (pr() - 0.5) * rx * 1.6;
            const ny = by + (pr() - 0.5) * ry * 1.2;
            fctx.beginPath();
            fctx.ellipse(nx, ny, rx * 0.45, ry * 0.38, side * 0.4, 0, Math.PI * 2);
            fctx.fill();
          }
          // 枝梢柔和冷月积雪光斑（克制不死白）
          if (pr() < 0.72) {
            fctx.fillStyle = `rgba(176, 214, 242, ${snowAlpha * (0.55 + pr() * 0.45)})`;
            fctx.beginPath();
            fctx.ellipse(bx, by - ry * 0.32, rx * 0.68, ry * 0.32, side * 0.18, 0, Math.PI * 2);
            fctx.fill();
          }
        }
      }
      // 细尖塔顶梢
      fctx.fillStyle = tone;
      fctx.beginPath();
      fctx.moveTo(tx, baseY - hTree - 12);
      fctx.lineTo(tx - 10, baseY - hTree + 24);
      fctx.lineTo(tx + 10, baseY - hTree + 24);
      fctx.closePath(); fctx.fill();
    };
    // 远林暗蓝层
    drawOrganicFir(165, 650, 290, 58, "#0a1c2e", 0.22);
    drawOrganicFir(325, 650, 325, 64, "#0a1c2e", 0.22);
    drawOrganicFir(250, 655, 225, 48, "#0c2236", 0.18);
    // 近林深黑蓝前景框架树
    drawOrganicFir(56, 660, 440, 88, "#050f19", 0.28);
    drawOrganicFir(456, 660, 465, 92, "#050f19", 0.28);
    // 细碎飘雪星点
    for (let i = 0; i < 82; i++) {
      const sx = (i * 71 + 19) % 496 + 8;
      const sy = (i * 97 + 11) % 610 + 14;
      fctx.fillStyle = `rgba(218, 240, 255, ${0.20 + (i % 4) * 0.12})`;
      fctx.beginPath(); fctx.arc(sx, sy, 1.3 + (i % 3) * 0.85, 0, Math.PI * 2); fctx.fill();
    }
    const fgTex = new THREE.CanvasTexture(fgC);
    fgTex.colorSpace = THREE.SRGBColorSpace;
    const fgMat = new THREE.MeshBasicMaterial({ map: fgTex, transparent: true, depthWrite: false });

    // 3) 仅窗角极窄一圈淡冰晶霜边（中心全清透，绝不发灰！）
    const frC = document.createElement("canvas");
    frC.width = 256; frC.height = 320;
    const frctx = frC.getContext("2d");
    const frG = frctx.createRadialGradient(128, 160, 72, 128, 160, 195);
    frG.addColorStop(0.0, "rgba(210, 236, 255, 0.0)");
    frG.addColorStop(0.76, "rgba(196, 228, 252, 0.03)");
    frG.addColorStop(1.0, "rgba(205, 234, 255, 0.22)");
    frctx.fillStyle = frG;
    frctx.fillRect(0, 0, 256, 320);
    const frTex = new THREE.CanvasTexture(frC);
    frTex.colorSpace = THREE.SRGBColorSpace;
    const frostMat = new THREE.MeshBasicMaterial({ map: frTex, transparent: true, depthWrite: false });

    // 4) 清透低反射冬夜玻璃（取代会洗白夜色的高 envMapIntensity 反射板）
    const nightGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x9ac6e4,
      roughness: 0.12,
      metalness: 0.0,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
      envMap: materials.clearGlass?.envMap || null,
      envMapIntensity: 0.22,
    });

    createDeepWindow._parallaxMats = { bgMat, fgMat, frostMat, nightGlassMat };
  }

  const { bgMat, fgMat, frostMat, nightGlassMat } = createDeepWindow._parallaxMats;
  const nightBack = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.01, h + 0.01), bgMat);
  nightBack.position.z = -0.054;
  nightBack.userData.noBatch = true;
  win.add(nightBack);

  const pineLayer = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fgMat);
  pineLayer.position.z = -0.032;
  pineLayer.renderOrder = 1;
  pineLayer.userData.noBatch = true;
  win.add(pineLayer);

  const frostPane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), frostMat);
  frostPane.position.z = -0.016;
  frostPane.renderOrder = 2;
  frostPane.userData.noBatch = true;
  win.add(frostPane);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), nightGlassMat);
  glass.position.z = -0.010;
  glass.renderOrder = 3;
  glass.userData.noBatch = true;
  win.add(glass);
  return win;
}

function createEntryDoor(materials, heroAssets = null) {
  const door = group("entry-door");
  const w = 1.02, h = 2.10;
  // 双层阶梯厚实木门套与深凹企口镶板门扇（彻底消除平板门廉价感）
  door.add(bevelBox(w + 0.22, 0.11, 0.18, 0.01, materials.darkOak, 0, h + 0.055, 0.01));
  door.add(bevelBox(w + 0.32, 0.055, 0.06, 0.008, materials.timberBeam, 0, h + 0.125, 0.085));
  door.add(bevelBox(0.095, h, 0.18, 0.01, materials.darkOak, -w / 2 - 0.048, h / 2, 0.01));
  door.add(bevelBox(0.095, h, 0.18, 0.01, materials.darkOak, w / 2 + 0.048, h / 2, 0.01));
  door.add(bevelBox(0.046, h + 0.12, 0.036, 0.005, materials.timberBeam, -w / 2 - 0.11, h / 2 + 0.03, 0.082, { cast: false }));
  door.add(bevelBox(0.046, h + 0.12, 0.036, 0.005, materials.timberBeam, w / 2 + 0.11, h / 2 + 0.03, 0.082, { cast: false }));
  door.add(bevelBox(w, h, 0.068, 0.008, materials.timberBeam, 0, h / 2, -0.01));
  // 上下双立体木框镶板与 Z 字支撑斜横木
  door.add(bevelBox(w - 0.12, 0.11, 0.036, 0.006, materials.darkOak, 0, 1.88, 0.036));
  door.add(bevelBox(w - 0.12, 0.12, 0.036, 0.006, materials.darkOak, 0, 1.12, 0.036));
  door.add(bevelBox(w - 0.12, 0.12, 0.036, 0.006, materials.darkOak, 0, 0.24, 0.036));
  for (const sx of [-0.36, 0.36]) {
    door.add(bevelBox(0.085, h - 0.18, 0.032, 0.005, materials.darkOak, sx, h / 2, 0.034));
  }
  for (const hy of [0.45, 1.65]) {
    door.add(box(0.24, 0.048, 0.018, materials.wroughtIron, -w / 2 + 0.14, hy, 0.048));
    // 黄铜合页销轴
    door.add(cylinder(0.010, 0.010, 0.09, materials.brass, -w / 2 + 0.015, hy, 0.050, 10, { cast: false }));
  }
  // 黄铜锁芯背板与复古门把手
  door.add(bevelBox(0.058, 0.18, 0.012, 0.002, materials.brass, w / 2 - 0.12, 1.00, 0.036, { cast: false }));
  const knob = lathe([[0.012, 0], [0.014, 0.04], [0.032, 0.065], [0.022, 0.085], [0.002, 0.09]], materials.brass, 16);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(w / 2 - 0.12, 1.02, 0.040);
  door.add(knob);
  const wreathProc = group("door-wreath-proc");
  wreathProc.userData.noBatch = true;
  wreathProc.userData.noLightmap = true;
  const wreath = torus(0.22, 0.045, materials.forestFabric, 0, 1.62, 0.065, 7, 24);
  wreathProc.add(wreath);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    wreathProc.add(sphere(0.016, materials.ornamentRed, Math.cos(a) * 0.21, 1.62 + Math.sin(a) * 0.21, 0.11, { cast: false }));
  }
  const wreathGlb = group("door-wreath-glb");
  wreathGlb.position.set(0, 1.62, 0.068);
  wreathGlb.userData.noBatch = true;
  wreathGlb.userData.noLightmap = true;
  wreathGlb.visible = false;
  door.add(wreathProc, wreathGlb);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("cabin_wreath", {
      proceduralGroup: wreathProc,
      glbGroup: wreathGlb,
      attachRoot: false,
      onLoaded: (root) => {
        if (!root || wreathGlb.children.length > 0) return;
        const c = root.clone(true);
        const b3 = new THREE.Box3().setFromObject(c);
        const cen = b3.getCenter(new THREE.Vector3());
        const sz = b3.getSize(new THREE.Vector3());
        const sc = 0.50 / Math.max(0.1, Math.max(sz.x, sz.y));
        c.scale.setScalar(sc);
        c.position.set(-cen.x * sc, -cen.y * sc, -cen.z * sc + 0.025);
        c.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        wreathGlb.add(c);
      },
    });
  }
  return door;
}

// 门口木质衣帽钩（挂厚针织围巾与古铜小提灯 · Round 48 支持 3A Blender 高模 entry_coat_rack.glb 无缝热挂载）
function createCoatRackAndMat(materials, textures, heroAssets = null) {
  const grp = group("entry-coat-rack");
  const proc = group("coat-rack-proc");
  proc.userData.noBatch = true;
  proc.userData.noLightmap = true;
  const glb = group("coat-rack-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  grp.add(proc, glb);

  proc.add(bevelBox(0.68, 0.11, 0.026, 0.006, materials.darkOak, 0, 0, 0));
  for (let i = 0; i < 4; i++) {
    const hx = -0.24 + i * 0.16;
    const hook = tube([[hx, -0.01, 0.01], [hx, -0.045, 0.055], [hx, -0.015, 0.08]], 0.006, materials.wroughtIron, 10, 6);
    proc.add(hook);
  }
  // 挂着的针织格纹围巾（兜底）
  const scarf = tube(
    [[-0.08, -0.02, 0.07], [-0.11, -0.22, 0.08], [-0.07, -0.45, 0.075], [-0.09, -0.62, 0.065]],
    0.032, materials.plaid, 16, 8,
  );
  scarf.scale.set(1.2, 1.0, 0.45);
  proc.add(scarf);
  const miniLan = group();
  miniLan.position.set(0.24, -0.18, 0.085);
  miniLan.add(lathe([[0.045, 0], [0.04, 0.015], [0.032, 0.11], [0.012, 0.14]], materials.wroughtIron, 14));
  const mGlass = cylinder(0.03, 0.03, 0.08, materials.frostedGlass, 0, 0.06, 0, 14, { cast: false });
  mGlass.userData.noBatch = true;
  miniLan.add(mGlass);
  proc.add(miniLan);

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("entry_coat_rack", {
      proceduralGroup: proc,
      glbGroup: glb,
      attachRoot: true,
      onLoaded: (root) => {
        root.traverse((obj) => {
          if (!obj.isMesh || !obj.material) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            const mn = (m.name || "").toLowerCase();
            if (mn.includes("scarf")) {
              m.roughness = 0.94;
              m.metalness = 0.0;
              m.envMapIntensity = 0.16;
              m.needsUpdate = true;
            } else if (mn.includes("walnut")) {
              m.roughness = Math.max(0.64, m.roughness ?? 0.72);
              m.envMapIntensity = 0.28;
              m.needsUpdate = true;
            } else if (mn.includes("iron")) {
              m.color?.setHex(0x1e1b18);
              m.metalness = 0.62;
              m.roughness = 0.52;
              m.envMapIntensity = 0.24;
              m.needsUpdate = true;
            } else if (mn.includes("brass")) {
              m.color?.setHex(0xb48440);
              m.metalness = 0.84;
              m.roughness = 0.36;
              m.envMapIntensity = 0.44;
              m.needsUpdate = true;
            }
          }
        });
        if (!glb.getObjectByName("entry-lantern-halo")) {
          const halo = createGlowSprite(textures.glow, 0xffb347, 0.26, 0.44);
          halo.name = "entry-lantern-halo";
          halo.position.set(0.24, -0.156, 0.098);
          glb.add(halo);
        }
      },
    });
  }
  return grp;
}

function createChandelier(materials, textures, heroAssets = null) {
  const ch = group("iron-chandelier");
  const proc = group("chandelier-procedural");
  const glb = group("chandelier-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  ch.add(proc, glb);

  // 从屋脊垂下的锻铁链条（程序化回退容器，顶链直抵脊檩底面 Y=3.32m）
  for (let i = 0; i < 10; i++) {
    const link = torus(0.028, 0.007, materials.wroughtIron, 0, 1.08 - i * 0.055, 0, 6, 12);
    link.rotation.y = (i % 2) * (Math.PI / 2);
    proc.add(link);
  }
  const ringR = 0.44;
  const ring = torus(ringR, 0.018, materials.wroughtIron, 0, 0.18, 0, 10, 36);
  ring.rotation.x = Math.PI / 2;
  proc.add(ring);

  // 锻铁吊灯环身缠绕真实 Alpha 松针簇枝片（InstancedMesh）与饱满冬青红果
  const chFrondGeo = new THREE.PlaneGeometry(0.11, 0.14);
  const chFrondCount = 64;
  const chFronds = new THREE.InstancedMesh(chFrondGeo, materials.needleMat, chFrondCount);
  const cm4 = new THREE.Matrix4(), cq = new THREE.Quaternion(), cp = new THREE.Vector3(), cs = new THREE.Vector3();
  for (let i = 0; i < chFrondCount; i++) {
    const a = (i / chFrondCount) * Math.PI * 2;
    const alt = (i % 2 ? 1 : -1);
    const rOff = ringR + alt * 0.022 + ((i * 7) % 5) * 0.004;
    cp.set(Math.cos(a) * rOff, 0.172 + ((i % 3) - 1) * 0.018, Math.sin(a) * rOff);
    cq.setFromEuler(new THREE.Euler(0.55 + (i % 4) * 0.18, -a + Math.PI / 2 + alt * 0.35, alt * 0.42));
    cs.setScalar(0.82 + (i % 5) * 0.08);
    cm4.compose(cp, cq, cs);
    chFronds.setMatrixAt(i, cm4);
  }
  chFronds.instanceMatrix.needsUpdate = true;
  chFronds.computeBoundingBox();
  proc.add(chFronds);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.12;
    proc.add(sphere(0.013, materials.ornamentRed, Math.cos(a) * (ringR + 0.032), 0.168 + (i % 2) * 0.014, Math.sin(a) * (ringR + 0.032), { cast: false, ws: 8, hs: 6 }));
  }

  const hub = sphere(0.038, materials.wroughtIron, 0, 0.56, 0);
  proc.add(hub);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    proc.add(tube(
      [[0, 0.55, 0], [Math.cos(a) * ringR * 0.5, 0.37, Math.sin(a) * ringR * 0.5], [Math.cos(a) * ringR, 0.18, Math.sin(a) * ringR]],
      0.007, materials.wroughtIron, 10, 6, { cast: false },
    ));
  }

  // 直接把开关绑定在吊灯本体，避免横梁下方悬垂孤立细线
  setInteractive(ch, "toggle-chandelier");

  const glows = [];
  const bulbs = [];
  const shades = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lx = Math.cos(a) * ringR;
    const lz = Math.sin(a) * ringR;
    const cup = lathe([[0.01, 0], [0.052, 0.015], [0.045, 0.032], [0.022, 0.04]], materials.brass, 16);
    cup.position.set(lx, 0.19, lz);
    proc.add(cup);
    proc.add(cylinder(0.016, 0.018, 0.09, materials.wax, lx, 0.27, lz, 12, { cast: false }));

    const shadeMat = materials.frostedGlass.clone();
    const shade = lathe([[0.038, 0], [0.056, 0.04], [0.052, 0.11], [0.042, 0.145]], shadeMat, 18, { cast: false });
    shade.position.set(lx, 0.22, lz);
    shade.userData.noBatch = true;
    proc.add(shade);
    shades.push(shadeMat);

    const bulb = sphere(0.016, materials.filamentGlow, lx, 0.315, lz, { cast: false, receive: false });
    bulb.userData.noBatch = true;
    proc.add(bulb);
    bulbs.push(bulb);

    const sprite = createGlowSprite(textures.glow, 0xffc670, 0.22, 0.42);
    sprite.position.set(lx, 0.315, lz);
    proc.add(sprite);
    glows.push(sprite);
  }

  // P0 双层锻铁蜡烛大吊灯 GLB 绑定（10 支烛火光晕合批为 1 个 Points，总计仅 3 Draw Calls）
  let glbFlamesMesh = null;
  let glbHaloPoints = null;
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("iron_chandelier", {
      proceduralGroup: proc,
      glbGroup: glb,
      attachRoot: true,
      onLoaded: (root, meta) => {
        glbFlamesMesh = root.getObjectByName("Chandelier_Flames_Glow") || null;
        if (!glbHaloPoints && Array.isArray(meta?.flamePositions) && meta.flamePositions.length > 0) {
          const posArr = new Float32Array(meta.flamePositions.length * 3);
          meta.flamePositions.forEach((p, idx) => {
            posArr[idx * 3] = p[0];
            posArr[idx * 3 + 1] = p[1];
            posArr[idx * 3 + 2] = p[2];
          });
          const pGeo = new THREE.BufferGeometry();
          pGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
          const pMat = new THREE.PointsMaterial({
            map: textures.glow,
            color: 0xffc670,
            size: 0.24,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.46,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          glbHaloPoints = new THREE.Points(pGeo, pMat);
          glbHaloPoints.name = "chandelier-glb-flame-halos";
          glbHaloPoints.userData.noBatch = true;
          glb.add(glbHaloPoints);
        }
      },
    });
  }
  return {
    group: ch,
    glows,
    bulbs,
    shades,
    setGlbLightOn(on) {
      if (glbFlamesMesh) glbFlamesMesh.visible = !!on;
      if (glbHaloPoints) glbHaloPoints.visible = !!on;
    },
    pulseGlbHalos(elapsed) {
      if (glbHaloPoints && glbHaloPoints.visible) {
        glbHaloPoints.material.opacity = 0.44 + Math.sin(elapsed * 5.2) * 0.05;
      }
    },
  };
}

function createWallSconce(materials, textures) {
  const s = group("wall-sconce");
  const proc = group("wall-sconce-procedural");
  const glb = group("wall-sconce-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  s.add(proc, glb);

  proc.add(bevelBox(0.11, 0.22, 0.024, 0.006, materials.wroughtIron, 0, 0, 0));
  proc.add(tube([[0, -0.02, 0.01], [0, -0.06, 0.11], [0, 0.03, 0.16]], 0.008, materials.wroughtIron, 14, 6));
  const cup = lathe([[0.01, 0], [0.045, 0.018], [0.032, 0.035]], materials.brass, 14);
  cup.position.set(0, 0.03, 0.16);
  proc.add(cup);
  const shade = lathe([[0.035, 0], [0.055, 0.05], [0.045, 0.13]], materials.frostedGlass, 16, { cast: false });
  shade.position.set(0, 0.055, 0.16);
  shade.userData.noBatch = true;
  proc.add(shade);
  const bulb = sphere(0.015, materials.filamentGlow, 0, 0.125, 0.16, { cast: false, receive: false });
  bulb.userData.noBatch = true;
  proc.add(bulb);
  const sprite = createGlowSprite(textures.glow, 0xffbe68, 0.20, 0.38);
  sprite.position.set(0, 0.125, 0.16);
  proc.add(sprite);
  setInteractive(s, "toggle-chandelier");

  s.userData._sconceProc = proc;
  s.userData._sconceGlb = glb;
  s.userData._sconceProcBulb = bulb;
  s.userData._sconceProcSprite = sprite;
  s.userData._sconceGlbFlame = null;
  s.userData._sconceGlbSprite = null;
  return s;
}

// 复古黑胶留声机 + 实木边柜 + 唱片封套 + 漂浮暖金音符粒子（Phase 3 双容器 Hero GLB 热替换，完整保留黑胶旋转、唱臂落针与音符粒子）
function createGramophoneCabinet(materials, textures, heroAssets = null) {
  const cab = group("gramophone-station");
  cab.userData.noBatch = true;
  cab.userData.noLightmap = true;
  const procStatic = group("gramophone-procedural");
  cab.add(procStatic);

  // 边柜（高 0.78m）
  for (const [lx, lz] of [[-0.26, -0.17], [0.26, -0.17], [-0.26, 0.17], [0.26, 0.17]]) {
    procStatic.add(cylinder(0.022, 0.016, 0.16, materials.timberBeam, lx, 0.08, lz, 10));
  }
  procStatic.add(bevelBox(0.62, 0.56, 0.42, 0.008, materials.darkOak, 0, 0.44, 0));
  procStatic.add(bevelBox(0.66, 0.04, 0.46, 0.008, materials.woodFloor, 0, 0.74, 0));
  // 柜门铜拉手
  procStatic.add(sphere(0.015, materials.brass, -0.05, 0.46, 0.225));
  procStatic.add(sphere(0.015, materials.brass, 0.05, 0.46, 0.225));

  // 留声机静态本体（置于边柜顶面 y = 0.76）
  const gramoStatic = group("vintage-gramophone-static");
  gramoStatic.position.set(0.02, 0.76, 0);
  gramoStatic.add(bevelBox(0.32, 0.11, 0.32, 0.008, materials.timberBeam, 0, 0.055, 0));
  // 黄铜弯曲大喇叭管与喇叭口 (Tube + Lathe)
  gramoStatic.add(tube([[-0.11, 0.10, -0.11], [-0.14, 0.22, -0.14], [-0.08, 0.34, -0.10], [-0.01, 0.37, -0.02]], 0.016, materials.brass, 18, 10));
  const horn = lathe(
    [[0.016, 0], [0.028, 0.05], [0.062, 0.12], [0.125, 0.20], [0.165, 0.24]],
    materials.gold, 24, { openEnded: true },
  );
  horn.material = materials.gold.clone();
  horn.material.side = THREE.DoubleSide;
  horn.position.set(-0.01, 0.37, -0.02);
  horn.rotation.set(1.18, 0.15, -0.2);
  gramoStatic.add(horn);
  procStatic.add(gramoStatic);

  // Phase 3 Hero GLB 精雕胡桃木边柜 + 10 瓣花纹黄铜喇叭留声机容器
  const glbBody = group("gramophone-glb-hero");
  glbBody.userData.noBatch = true;
  glbBody.userData.noLightmap = true;
  glbBody.visible = false;
  cab.add(glbBody);

  // 动态机构层（旋转黑胶盘 + 可摆动唱臂 + 音符粒子：根据程序化 / GLB 顶面标高自动贴合，杜绝悬浮穿模）
  const gramo = group("vintage-gramophone");
  gramo.position.set(0.02, 0.76, 0);
  const platter = group("vinyl-platter");
  platter.userData.dynamic = true;
  platter.position.set(0, 0.128, 0.01);
  platter.add(cylinder(0.135, 0.138, 0.012, materials.brass, 0, 0, 0, 28));
  const vinylMat = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.26, metalness: 0.25 });
  platter.add(cylinder(0.128, 0.128, 0.006, vinylMat, 0, 0.009, 0, 32));
  const platterLabelMat = new THREE.MeshStandardMaterial({ color: 0xb82428, roughness: 0.56, metalness: 0.08 });
  const platterLabel = cylinder(0.042, 0.042, 0.007, platterLabelMat, 0, 0.010, 0, 20);
  platterLabel.name = "vinyl-platter-label";
  platter.add(platterLabel);
  platter.add(cylinder(0.005, 0.005, 0.025, materials.brass, 0, 0.016, 0, 8));
  gramo.add(platter);

  // 可摆动唱臂
  const toneArm = group("tone-arm");
  toneArm.userData.dynamic = true;
  toneArm.position.set(0.13, 0.142, -0.11);
  toneArm.add(cylinder(0.016, 0.02, 0.055, materials.brass, 0, 0.015, 0, 12));
  toneArm.add(tube([[0, 0.04, 0], [-0.03, 0.045, 0.08], [-0.075, 0.025, 0.15]], 0.0045, materials.brass, 14, 6));
  toneArm.add(bevelBox(0.022, 0.016, 0.032, 0.003, materials.gold, -0.075, 0.018, 0.155));
  gramo.add(toneArm);

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("vintage_gramophone", {
      proceduralGroup: procStatic,
      glbGroup: glbBody,
      onModeChange: (mode) => {
        const isGlb = mode === "glb";
        platter.position.set(0, isGlb ? 0.026 : 0.128, 0.01);
        toneArm.position.set(0.12, isGlb ? 0.038 : 0.142, -0.10);
      },
    });
  }

  // 播放时飘出的微光音符粒子
  const noteCount = 16;
  const nPos = new Float32Array(noteCount * 3);
  const nSeeds = [];
  for (let i = 0; i < noteCount; i++) {
    nSeeds.push(i / noteCount);
    nPos[i * 3] = 0; nPos[i * 3 + 1] = 0.46; nPos[i * 3 + 2] = 0.12;
  }
  const nGeo = new THREE.BufferGeometry();
  nGeo.setAttribute("position", new THREE.BufferAttribute(nPos, 3));
  const notes = new THREE.Points(
    nGeo,
    new THREE.PointsMaterial({
      map: textures.glow,
      color: 0xffd27a,
      size: 0.055,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  notes.userData.noBatch = true;
  gramo.add(notes);

  cab.add(gramo);
  setInteractive(cab, "gramophone");

  return { group: cab, platter, platterLabelMat, toneArm, nGeo, notes, nSeeds };
}

// ── 新玩法三：核桃木圣诞黑胶唱片箱 & 4 张独立可点击抽拉圣诞黑胶封套 (`vinyl_record_crate.glb`) ──
const VINYL_COVER_KEYS = [
  "cover_01_fuyuzora",
  "cover_02_bird",
  "cover_03_hoshi",
  "cover_04_ego",
];
const VINYL_COVER_VER = "v20261224r47";

function getRoomVinylCoverUrl(idx) {
  const key = VINYL_COVER_KEYS[idx];
  if (!key) return "";
  if (typeof window !== "undefined" && window.__FSV_VINYL_COVERS && window.__FSV_VINYL_COVERS[key]) {
    return window.__FSV_VINYL_COVERS[key];
  }
  return `./assets/vinyl/${key}.webp?v=${VINYL_COVER_VER}`;
}

function makeVinylCoverTexture(title, subtitle, bgHex, accentHex, iconType) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  // 首帧零闪烁复古纸套底图
  ctx.fillStyle = "#e6d8bc";
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = bgHex;
  ctx.fillRect(14, 14, 484, 484);
  ctx.strokeStyle = "#d9b05c";
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 464);
  ctx.fillStyle = accentHex;
  ctx.fillRect(26, 386, 460, 100);
  ctx.fillStyle = "#fff5e0";
  ctx.font = "bold 44px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(title, 256, 112);
  ctx.font = "24px sans-serif";
  ctx.fillStyle = "#f2dcb4";
  ctx.fillText(subtitle, 256, 444);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  // 异步载入真实专辑高清封面（离线单文件直读 data URL，线上带版本串）
  const coverUrl = getRoomVinylCoverUrl(iconType);
  if (coverUrl && typeof Image !== "undefined") {
    const img = new Image();
    img.decoding = "async";
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        // 复古米黄硬卡纸封套外边 + 居中满铺高清专辑封面
        ctx.fillStyle = "#dfd2b8";
        ctx.fillRect(0, 0, 512, 512);
        const pad = 12;
        const inner = 512 - pad * 2;
        ctx.drawImage(img, pad, pad, inner, inner);
        // 极轻的黑胶压痕圆环微影与纸封套边缘做旧
        ctx.save();
        ctx.strokeStyle = "rgba(255, 246, 228, 0.14)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(256, 256, 218, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(26, 18, 12, 0.34)";
        ctx.lineWidth = 3;
        ctx.strokeRect(pad, pad, inner, inner);
        // 左侧书脊微微高光折痕
        const spineGrad = ctx.createLinearGradient(0, 0, 26, 0);
        spineGrad.addColorStop(0, "rgba(255, 248, 232, 0.24)");
        spineGrad.addColorStop(0.55, "rgba(0, 0, 0, 0.14)");
        spineGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = spineGrad;
        ctx.fillRect(pad, pad, 26, inner);
        ctx.restore();
        tex.needsUpdate = true;
      } catch (_) {}
    };
    img.src = coverUrl;
  }
  return tex;
}

function makeVinylLabelTexture(idx, fallbackHex = 0xb82428) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const drawChrome = () => {
    // 外圈典雅金细环 + 居中黑胶转盘轴孔
    ctx.strokeStyle = "rgba(248, 234, 206, 0.72)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#161210";
    ctx.beginPath();
    ctx.arc(128, 128, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(244, 226, 192, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  ctx.fillStyle = `#${(fallbackHex >>> 0).toString(16).padStart(6, "0")}`;
  ctx.fillRect(0, 0, 256, 256);
  drawChrome();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const coverUrl = getRoomVinylCoverUrl(idx);
  if (coverUrl && typeof Image !== "undefined") {
    const img = new Image();
    img.decoding = "async";
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        ctx.clearRect(0, 0, 256, 256);
        ctx.save();
        ctx.beginPath();
        ctx.arc(128, 128, 125, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, 0, 0, 256, 256);
        // 柔和纸标暗角
        const vig = ctx.createRadialGradient(128, 128, 40, 128, 128, 126);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(18,12,8,0.28)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, 256, 256);
        ctx.restore();
        drawChrome();
        tex.needsUpdate = true;
      } catch (_) {}
    };
    img.src = coverUrl;
  }
  return tex;
}

function createVinylRecordCrate(materials, heroAssets = null) {
  const root = group("vinyl-record-crate");
  root.userData.noBatch = true;
  root.userData.noLightmap = true;

  const glbWrap = group("vinyl-crate-glb");
  glbWrap.userData.noBatch = true;
  glbWrap.userData.noLightmap = true;
  const procWrap = group("vinyl-crate-proc");
  procWrap.userData.noBatch = true;
  procWrap.userData.noLightmap = true;
  root.add(glbWrap, procWrap);

  const albumDefs = [
    { idx: 0, title: "FUYUZORA",  sub: "松下優也 · 冬空",             bg: "#7d181e", acc: "#4d0e12", label: 0xb82428 },
    { idx: 1, title: "BIRD",      sub: "松下優也 · Bird",             bg: "#175436", acc: "#0e3823", label: 0x1d7a4a },
    { idx: 2, title: "HOSHI",     sub: "supercell · 星が瞬く夜に",    bg: "#16355e", acc: "#0d213d", label: 0x25589c },
    { idx: 3, title: "EGO",       sub: "小林未郁 · EGO",              bg: "#9c7022", acc: "#6b4b12", label: 0xd89d28 },
  ];
  const coverTextures = albumDefs.map((def, i) => makeVinylCoverTexture(def.title, def.sub, def.bg, def.acc, i));
  const labelTextures = albumDefs.map((def, i) => makeVinylLabelTexture(i, def.label));

  // 1) GLB 5 部件装配（Crate_Body + Record_Sleeve_0..3，支持后台异步热挂载，每张封套可独立悬停抽拉 + 点击切歌）
  const glbSlot = heroAssets?.getSlot?.("vinyl_record_crate") || null;
  const hasGlb = !!(glbSlot && glbSlot.loaded && glbSlot.root);
  const glbSleeveAnims = [];

  const mountVinylCrateGlb = (glbRoot) => {
    if (!glbRoot || glbWrap.children.length > 0) return;
    const cratePart = glbRoot.getObjectByName("Crate_Body");
    if (cratePart) {
      const clonedCrate = cratePart.clone(true);
      clonedCrate.userData.noBatch = true;
      clonedCrate.userData.noLightmap = true;
      glbWrap.add(clonedCrate);
    }
    for (let i = 0; i < 4; i++) {
      const srcSleeve = glbRoot.getObjectByName(`Record_Sleeve_${i}`);
      if (!srcSleeve) continue;
      const pivot = group(`vinyl-sleeve-glb-pivot-${i}`);
      pivot.userData.noBatch = true;
      pivot.userData.noLightmap = true;
      const cloned = srcSleeve.clone(true);
      cloned.userData.noBatch = true;
      cloned.userData.noLightmap = true;
      // 独立克隆材质以允许单个封套高亮而不影响整个箱体
      cloned.traverse((o) => {
        if (o.isMesh && o.material && !Array.isArray(o.material)) {
          o.material = o.material.clone();
        }
      });
      pivot.add(cloned);
      // 在封套正面贴一张清晰复古插画唱片封面贴片（精确贴合封套前表面，赋予清晰北欧文字与插画细节）
      const coverTex = coverTextures[i];
      const coverMat = new THREE.MeshStandardMaterial({
        map: coverTex,
        roughness: 0.72,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      // 用局部包围盒算出封套正面中心，精准贴合封套前表面零间隙
      cloned.updateMatrixWorld(true);
      const b3 = new THREE.Box3().setFromObject(cloned);
      const bSize = b3.getSize(new THREE.Vector3());
      const bCen = b3.getCenter(new THREE.Vector3());
      const artH = Math.min(0.275, bSize.y * 0.88);
      const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(artH, artH), coverMat);
      // 封套占左侧约 0.30m，探出黑胶盘占右侧，因此封面贴片中心对齐左半主封套面
      artPlane.position.set(b3.min.x + artH * 0.54, bCen.y, bCen.z + 0.0068);
      artPlane.rotation.x = -(0.09 + i * 0.01);
      artPlane.castShadow = false;
      artPlane.receiveShadow = true;
      artPlane.userData.noBatch = true;
      artPlane.userData.noLightmap = true;
      pivot.add(artPlane);

      setInteractive(pivot, `vinyl-record-${i}`);
      glbWrap.add(pivot);
      glbSleeveAnims.push({ idx: i, pivot, baseY: 0, curLift: 0 });
    }
  };
  if (hasGlb) mountVinylCrateGlb(glbSlot.root);

  // 2) 程序化兜底黑胶唱片箱（支持 procedural ↔ glb 无损热切换）
  const procSleeveAnims = [];
  {
    const crateBox = bevelBox(0.365, 0.23, 0.345, 0.006, materials.darkOak, 0, 0.115, 0);
    procWrap.add(crateBox);
    const vinylBlack = new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.22, metalness: 0.20 });
    const slotZs = [-0.11, -0.036, 0.038, 0.112];
    const lifts = [0.075, 0.050, 0.025, 0.002];
    for (let i = 0; i < 4; i++) {
      const def = albumDefs[i];
      const pivot = group(`vinyl-sleeve-proc-pivot-${i}`);
      pivot.userData.noBatch = true;
      pivot.userData.noLightmap = true;
      const coverMat = new THREE.MeshStandardMaterial({
        map: coverTextures[i],
        roughness: 0.74,
      });
      const jacket = bevelBox(0.30, 0.30, 0.010, 0.002, coverMat, -0.022, 0.17 + lifts[i], slotZs[i]);
      jacket.rotation.x = -0.095 - i * 0.01;
      const disc = cylinder(0.14, 0.14, 0.004, vinylBlack, 0.072, 0.17 + lifts[i], slotZs[i], 24);
      disc.rotation.x = Math.PI / 2 - 0.095 - i * 0.01;
      const lbl = cylinder(0.046, 0.046, 0.005, new THREE.MeshStandardMaterial({ map: labelTextures[i], color: 0xffffff, roughness: 0.55 }), 0.072, 0.17 + lifts[i], slotZs[i], 20);
      lbl.rotation.x = Math.PI / 2 - 0.095 - i * 0.01;
      pivot.add(jacket, disc, lbl);
      setInteractive(pivot, `vinyl-record-${i}`);
      procWrap.add(pivot);
      procSleeveAnims.push({ idx: i, pivot, baseY: 0, curLift: 0 });
    }
  }

  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("vinyl_record_crate", {
      proceduralGroup: procWrap,
      glbGroup: glbWrap,
      attachRoot: false,
      onLoaded: (r) => mountVinylCrateGlb(r),
    });
  } else {
    glbWrap.visible = hasGlb;
    procWrap.visible = !hasGlb;
  }

  let hoveredIdx = -1;
  let playingIdx = -1;

  return {
    group: root,
    hasGlb,
    albumDefs,
    labelTextures,
    setHovered(idx) {
      hoveredIdx = typeof idx === "number" ? idx : -1;
    },
    setPlaying(idx) {
      playingIdx = typeof idx === "number" ? idx : -1;
    },
    update(dt) {
      const k = Math.min(1, dt * 10.0);
      for (const list of [glbSleeveAnims, procSleeveAnims]) {
        for (const item of list) {
          const targetLift = item.idx === hoveredIdx ? 0.048 : (item.idx === playingIdx ? 0.024 : 0.0);
          item.curLift += (targetLift - item.curLift) * k;
          item.pivot.position.y = item.baseY + item.curLift;
        }
      }
    },
    getState: () => ({
      hasGlb,
      hoveredIdx,
      playingIdx,
      sleeveCount: 4,
    }),
  };
}

// 窗边黄铜观星望远镜（P0 Blender 车削黄铜折射镜 + 北欧油润橡木三脚架 Hero GLB，支持 A/B 回退）
function createBrassTelescope(materials, heroAssets = null) {
  const tel = group("brass-telescope");
  const proc = group("telescope-procedural");
  const glb = group("telescope-glb");
  glb.userData.noBatch = true;
  glb.userData.noLightmap = true;
  glb.visible = false;
  tel.add(proc, glb);

  // 木质三脚架腿（3 条斜撑，底端精确在 y = 0）
  const apexY = 1.18;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35;
    const fx = Math.cos(a) * 0.36;
    const fz = Math.sin(a) * 0.36;
    proc.add(tube([[fx, 0, fz], [fx * 0.5, apexY * 0.52, fz * 0.5], [0, apexY, 0]], 0.014, materials.darkOak, 8, 8));
    proc.add(cylinder(0.016, 0.012, 0.04, materials.brass, fx, 0.02, fz, 10));
  }
  // 俯仰黄铜云台与调焦旋钮
  proc.add(lathe([[0.045, 0], [0.04, 0.04], [0.026, 0.09]], materials.brass, 16).translateY(apexY - 0.02));
  const tubeGrp = group("telescope-tube");
  tubeGrp.position.set(0, apexY + 0.11, 0);
  tubeGrp.rotation.x = 0.24; // 仰视窗外极光与雪峰
  const mainBarrel = lathe(
    [[0.020, -0.34], [0.024, -0.26], [0.032, -0.24], [0.038, 0.18], [0.048, 0.38], [0.044, 0.40]],
    materials.brass, 22,
  );
  mainBarrel.rotation.x = -Math.PI / 2;
  tubeGrp.add(mainBarrel);
  // 镜头玻璃与寻星镜
  const lens = cylinder(0.042, 0.042, 0.008, materials.clearGlass, 0, 0, -0.39, 18, { cast: false });
  lens.rotation.x = Math.PI / 2;
  lens.userData.noBatch = true;
  tubeGrp.add(lens);
  const finder = cylinder(0.010, 0.012, 0.22, materials.gold, 0.036, 0.048, -0.04, 12);
  finder.rotation.x = Math.PI / 2;
  tubeGrp.add(finder);
  const knob = cylinder(0.014, 0.014, 0.055, materials.gold, 0.038, -0.01, 0.20, 12);
  knob.rotation.z = Math.PI / 2;
  tubeGrp.add(knob);

  proc.add(tubeGrp);
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("brass_telescope", {
      proceduralGroup: proc,
      glbGroup: glb,
      attachRoot: true,
    });
  }
  setInteractive(tel, "telescope");
  return tel;
}

function createBuiltInBookcase(materials, textures) {
  const bc = group("builtin-bookcase");
  // 顶天立地的深色实木满墙书柜（5 层隔板 + 140 本红/绿/棕/蓝/烫金脊背精装旧书 InstancedMesh 合批）
  const w = 2.02, h = 2.38, d = 0.34;
  const bcBack = createWainscotMesh(w, h, 0.03, materials.wainscotGreen, 0, h / 2, 0.015, 0.88, 0.92, "xy");
  bc.add(bcBack);
  bc.add(bevelBox(0.068, h, d, 0.006, materials.darkOak, -w / 2 + 0.034, h / 2, d / 2));
  bc.add(bevelBox(0.068, h, d, 0.006, materials.darkOak, w / 2 - 0.034, h / 2, d / 2));
  bc.add(bevelBox(0.042, h - 0.14, d - 0.04, 0.004, materials.darkOak, 0, h / 2, d / 2)); // 中立柱强化书柜建筑骨架
  bc.add(bevelBox(w + 0.10, 0.08, d + 0.05, 0.008, materials.darkOak, 0, h - 0.04, d / 2 + 0.012));
  bc.add(bevelBox(w, 0.09, d, 0.006, materials.darkOak, 0, 0.045, d / 2));

  const shelfYs = [0.46, 0.86, 1.26, 1.66, 2.02];
  for (const sy of shelfYs) {
    bc.add(bevelBox(w - 0.12, 0.034, d - 0.03, 0.004, materials.darkOak, 0, sy, d / 2));
  }

  // Round 45: 单 InstancedMesh + 16 槽古典精装书脊图集 + 分面书页切口 + 关 castShadow（P6 零损提帧，删除旧 goldBands 假金条）
  const maxBooks = 148;
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const slotArr = new Float32Array(maxBooks);
  bookGeo.setAttribute("aBookSlot", new THREE.InstancedBufferAttribute(slotArr, 1));
  const books = new THREE.InstancedMesh(bookGeo, materials.bookAtlasMat, maxBooks);
  books.castShadow = false;
  books.receiveShadow = true;
  // 确定性伪随机打散 16 本北欧精装书脊，确保相邻两本绝不重复且书柜色彩韵律自然协调
  const slotSeq = [0, 3, 1, 8, 2, 13, 6, 4, 11, 9, 5, 14, 7, 10, 12, 15];
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();
  let idx = 0;
  let lastSlot = -1;

  for (let row = 0; row < shelfYs.length; row++) {
    const baseY = shelfYs[row] + 0.017;
    // 左半格与右半格分开满排精装旧书
    const bays = [[-w / 2 + 0.09, -0.04], [0.05, w / 2 - 0.10]];
    for (let bi = 0; bi < bays.length; bi++) {
      let cursor = bays[bi][0];
      const rightLimit = (row === 1 && bi === 1) ? 0.56 : (row === 2 && bi === 1) ? 0.62 : bays[bi][1];
      while (cursor < rightLimit - 0.035 && idx < maxBooks - 6) {
        const bw = 0.028 + ((idx * 31) % 18) / 1000;
        const bh = 0.215 + ((idx * 17) % 12) / 100;
        const bd = 0.165 + ((idx * 13) % 5) / 100;
        const lean = (idx % 11 === 0 && cursor > bays[bi][0] + 0.22 && cursor < rightLimit - 0.08) ? 0.13 : 0;
        // 微微参差前后进深，打破齐平塑料感
        const zOff = (((idx * 23) % 7) - 3) * 0.004;
        pos.set(cursor + bw / 2 + lean * 0.05, baseY + bh / 2, d / 2 + 0.025 + zOff);
        quat.setFromEuler(new THREE.Euler(0, ((idx % 5) - 2) * 0.02, lean));
        scl.set(bw, bh, bd);
        mat4.compose(pos, quat, scl);
        books.setMatrixAt(idx, mat4);

        let slot = slotSeq[(idx * 7 + row * 5 + bi * 3) % 16];
        if (slot === lastSlot) slot = (slot + 5) % 16;
        lastSlot = slot;
        slotArr[idx] = slot;

        // 极克制做旧暖度/明暗微调（保留书脊原汁原味的皮革色与烫金）
        const shade = 0.88 + ((idx * 19) % 17) * 0.01;
        const warm = 1.0 + (((idx * 11) % 5) - 2) * 0.018;
        col.setRGB(shade * warm, shade, shade / warm);
        books.setColorAt(idx, col);
        cursor += bw + 0.0035 + (lean ? 0.042 : 0);
        idx++;
      }
    }
  }
  books.count = idx;
  books.instanceMatrix.needsUpdate = true;
  books.instanceColor.needsUpdate = true;
  bookGeo.attributes.aBookSlot.needsUpdate = true;
  books.computeBoundingBox();
  bc.add(books);

  const pot = lathe([[0.055, 0], [0.088, 0.06], [0.075, 0.14], [0.045, 0.19], [0.054, 0.21]], materials.ceramicTerracotta, 20);
  pot.position.set(0.76, shelfYs[1] + 0.017, d / 2 + 0.02);
  bc.add(pot);

  const vase = lathe([[0.04, 0], [0.065, 0.08], [0.032, 0.18], [0.042, 0.23]], materials.ceramicWarm, 20);
  vase.position.set(0.78, shelfYs[2] + 0.017, d / 2 + 0.02);
  bc.add(vase);

  return bc;
}

export function createRoom(materials, textures, heroAssets = null) {
  const { W, D, EAVE_H, RIDGE_H } = ROOM_SPEC;
  const hw = W / 2, hd = D / 2;
  const room = group("nordic-room");
  // Round 55: 程序化壳体全部归入 procShell（必须标 noBatch 防止被 batchStaticMeshes 抽成不可隐藏的幽灵网格！）
  const procShell = group("room-procedural-shell");
  procShell.userData.noBatch = true;
  room.add(procShell);
  const archGlbHost = group("room-interior-arch-glb");
  archGlbHost.userData.noBatch = true;
  room.add(archGlbHost);

  // 1. 实木橡木地板（顶面精确在 y = 0.000；标记为选择性 SSR 反射体且保留独立网格不被合批）
  const floor = box(W + 0.24, 0.10, D + 0.24, materials.woodFloor, 0, -0.05, 0, { cast: false });
  floor.name = "cabin-wood-floor";
  floor.receiveShadow = true;
  floor.userData.noBatch = true;
  floor.userData.ssrReflective = true;
  floor.userData.ssrKind = "wood_floor";
  procShell.add(floor);

  // 2. 7 mm 真实物理厚度编织羊毛地毯（倒角圆边 + 80 束短流苏）
  const rugGroup = group("wool-rug");
  const rugW = R55_ROOM_REBUILD ? 3.60 : 3.10;
  const rugD = R55_ROOM_REBUILD ? 2.60 : 2.25;
  const rugBody = bevelBox(rugW, 0.007, rugD, 0.003, materials.rug, 0.05, 0.0037, 0.22, { cast: false, segments: 2 });
  rugBody.receiveShadow = true;
  rugGroup.add(rugBody);
  const fringeGeo = new THREE.BoxGeometry(0.048, 0.0025, 0.009);
  const fringeCount = 80;
  const fringes = new THREE.InstancedMesh(fringeGeo, materials.linenCream, fringeCount);
  fringes.receiveShadow = true;
  const fm = new THREE.Matrix4(), fq = new THREE.Quaternion(), fp = new THREE.Vector3(), fs = new THREE.Vector3();
  for (let i = 0; i < fringeCount; i++) {
    const side = i < fringeCount / 2 ? -1 : 1;
    const u = (i % (fringeCount / 2)) / (fringeCount / 2 - 1);
    const jitter = Math.sin(i * 12.7) * 0.012;
    const fz = 0.22 - (rugD * 0.48) + u * (rugD * 0.96) + jitter * 0.6;
    const fx = 0.05 + side * (rugW * 0.5 + 0.024 + Math.abs(jitter) * 0.3);
    fp.set(fx, 0.0022, fz);
    fq.setFromEuler(new THREE.Euler(0, Math.sin(i * 9.3) * 0.22, 0));
    fs.set(0.85 + Math.abs(Math.cos(i * 5.1)) * 0.35, 1.0, 0.9);
    fm.compose(fp, fq, fs);
    fringes.setMatrixAt(i, fm);
  }
  fringes.instanceMatrix.needsUpdate = true;
  fringes.computeBoundingBox();
  rugGroup.add(fringes);
  // 地毯周边柔和接地接触暗影（略宽于地毯 12 cm，消除悬浮感）
  rugGroup.add(contactShadowDecal(rugW + 0.22, rugD + 0.20, materials.contactShadow, 0.05, 0.22, 0.0014, 0.56));
  procShell.add(rugGroup);

  // 门口擦鞋垫（真实 8 mm 厚度）+ 接地暗影
  const doorMat = bevelBox(0.92, 0.008, 0.54, 0.003, materials.darkOak, 0, 0.004, hd - 0.36, { cast: false });
  doorMat.receiveShadow = true;
  room.add(doorMat);
  room.add(contactShadowDecal(1.02, 0.64, materials.contactShadow, 0, hd - 0.36, 0.0015, 0.62));

  // 3. Round 48: 四面真实 3D 圆木凹凸剖面内墙（兜底 / ?r55=0 回滚壳体）
  const wallT = 0.12;
  const wallH = EAVE_H + 0.08;
  const logTileW = 1.60, logTileH = 1.26;
  const backBlockerMat = new THREE.MeshBasicMaterial({ color: 0x0b0806 });
  const wBack = createSculptedLogWall(W + 0.16, wallH, wallT, materials.spruceWall, {
    tileW: logTileW, tileH: logTileH, sideAxis: "xy", inwardSign: 1,
    openings: [R55_ROOM_REBUILD ? { x0: 0.92, x1: 3.02, y0: 0.86, y1: 2.42 } : { x0: 1.70 - 0.78, x1: 1.70 + 0.78, y0: 1.58 - 0.71, y1: 1.58 + 0.71 }],
  });
  wBack.position.set(0, wallH / 2, -hd);
  const wFront = createSculptedLogWall(W + 0.16, wallH, wallT, materials.spruceWall, {
    tileW: logTileW, tileH: logTileH, sideAxis: "xy", inwardSign: -1,
    openings: R55_ROOM_REBUILD
      ? [
          { x0: -3.14, x1: -2.10, y0: 0.96, y1: 2.20 },
          { x0:  2.10, x1:  3.14, y0: 0.96, y1: 2.20 },
          { x0: -0.57, x1:  0.57, y0: -0.05, y1: 2.20 },
        ]
      : [
          { x0: -2.05 - 0.48, x1: -2.05 + 0.48, y0: 1.50 - 0.58, y1: 1.50 + 0.58 },
          { x0: 2.05 - 0.48, x1: 2.05 + 0.48, y0: 1.50 - 0.58, y1: 1.50 + 0.58 },
          { x0: -0.50, x1: 0.50, y0: -0.05, y1: 2.10 },
        ],
  });
  wFront.position.set(0, wallH / 2, hd);
  const wLeft = createSculptedLogWall(D + 0.16, wallH, wallT, materials.spruceWall, { tileW: logTileW, tileH: logTileH, sideAxis: "zy", inwardSign: 1 });
  wLeft.position.set(-hw, wallH / 2, 0);
  const wRight = createSculptedLogWall(D + 0.16, wallH, wallT, materials.spruceWall, {
    tileW: logTileW, tileH: logTileH, sideAxis: "zy", inwardSign: -1,
    openings: [{ x0: 0.35 - 0.52, x1: 0.35 + 0.52, y0: 0.96, y1: 2.20 }],
  });
  wRight.position.set(hw, wallH / 2, 0);
  procShell.add(wBack, wFront, wLeft, wRight);
  // 墙背极轻量不透光挡板（位于圆木墙外侧 36cm，保证大窗和侧窗外景不透天光）
  procShell.add(
    box(W + 0.96, wallH, 0.04, backBlockerMat, 0, wallH / 2, -hd - 0.38, { cast: false, receive: false }),
    box(W + 0.96, wallH, 0.04, backBlockerMat, 0, wallH / 2, hd + 0.38, { cast: false, receive: false }),
    box(0.04, wallH, D + 0.96, backBlockerMat, -hw - 0.38, wallH / 2, 0, { cast: false, receive: false }),
    box(0.04, wallH, D + 0.96, backBlockerMat, hw + 0.38, wallH / 2, 0, { cast: false, receive: false }),
  );

  // ── 左右山墙实心 ExtrudeGeometry 封堵（双侧补全等比 UV 与建筑阴角 AO 顶点色）+ 正人字双坡实木内吊顶 + 不透光挡光罩 ──
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-hd - 0.12, EAVE_H - 0.06);
  gableShape.lineTo(hd + 0.12, EAVE_H - 0.06);
  gableShape.lineTo(0, RIDGE_H + 0.08);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.12, bevelEnabled: false });
  gableGeo.translate(0, 0, -0.06);
  const leftGable = applyBuildingVertexAO(
    applyWorldPlanarUV(new THREE.Mesh(gableGeo.clone(), materials.spruceWall), logTileW, logTileH, { axis: "xy" }),
    { cornerSpan: 0.72, topSpan: 0.42, bottomSpan: 0.18, minCorner: 0.62, minTop: 0.62, minBottom: 0.80 },
  );
  leftGable.rotation.y = Math.PI / 2;
  leftGable.position.x = -hw - 0.04;
  leftGable.receiveShadow = true;
  const rightGable = applyBuildingVertexAO(
    applyWorldPlanarUV(new THREE.Mesh(gableGeo.clone(), materials.spruceWall), logTileW, logTileH, { axis: "xy" }),
    { cornerSpan: 0.72, topSpan: 0.42, bottomSpan: 0.18, minCorner: 0.62, minTop: 0.62, minBottom: 0.80 },
  );
  rightGable.rotation.y = -Math.PI / 2;
  rightGable.position.x = hw + 0.04;
  rightGable.receiveShadow = true;
  procShell.add(leftGable, rightGable);

  // 正人字双坡实木内吊顶（带檐口与屋脊阴角压暗）
  const slopeRise = RIDGE_H - EAVE_H;
  const slopeRun = hd;
  const slopeLen = Math.hypot(slopeRise, slopeRun) + 0.28; // 向檐口与屋脊各重叠延伸 14 cm
  const slopeAngle = Math.atan2(slopeRise, slopeRun);
  const roofMidY = (EAVE_H + RIDGE_H) / 2 + 0.04;

  const ceilMat = materials.spruceWall.clone();
  ceilMat.color.setHex(0x826248);
  ceilMat.side = THREE.DoubleSide;
  ceilMat.vertexColors = false;

  const roofBack = applyWorldPlanarUV(box(W + 0.36, 0.09, slopeLen, ceilMat, 0, roofMidY, -slopeRun / 2, { cast: false }), logTileW, logTileH, { axis: "xz" });
  roofBack.rotation.x = -slopeAngle; // z=0 屋脊高，z=-hd 后檐低
  const roofFront = applyWorldPlanarUV(box(W + 0.36, 0.09, slopeLen, ceilMat, 0, roofMidY, slopeRun / 2, { cast: false }), logTileW, logTileH, { axis: "xz" });
  roofFront.rotation.x = slopeAngle; // z=0 屋脊高，z=+hd 前檐低
  procShell.add(roofBack, roofFront);

  // 外侧完全不透光黑色封闭挡光外壳（双保险，100% 杜绝仰视漏天空/极光，始终保留在 room 防止漏天！）
  const blackoutMat = new THREE.MeshBasicMaterial({ color: 0x070504, side: THREE.DoubleSide });
  const shieldBack = box(W + 0.96, 0.04, slopeLen + 0.36, blackoutMat, 0, roofMidY + 0.24, -slopeRun / 2, { cast: false, receive: false });
  shieldBack.rotation.x = -slopeAngle;
  const shieldFront = box(W + 0.96, 0.04, slopeLen + 0.36, blackoutMat, 0, roofMidY + 0.24, slopeRun / 2, { cast: false, receive: false });
  shieldFront.rotation.x = slopeAngle;
  room.add(shieldBack, shieldFront);

  // 4. 真实实木人字屋架（兜底壳体，归入 procShell）
  procShell.add(bevelBox(W + 0.16, 0.18, 0.16, 0.01, materials.timberBeam, 0, RIDGE_H - 0.05, 0));
  for (const tx of [-1.75, 1.75]) {
    procShell.add(bevelBox(0.14, 0.15, D + 0.04, 0.01, materials.timberBeam, tx, EAVE_H - 0.04, 0));
    procShell.add(bevelBox(0.12, slopeRise - 0.06, 0.12, 0.008, materials.timberBeam, tx, EAVE_H + slopeRise / 2 - 0.04, 0));
    const rafB = bevelBox(0.12, 0.13, slopeLen - 0.16, 0.008, materials.timberBeam, tx, roofMidY - 0.08, -slopeRun / 2);
    rafB.rotation.x = -slopeAngle;
    const rafF = bevelBox(0.12, 0.13, slopeLen - 0.16, 0.008, materials.timberBeam, tx, roofMidY - 0.08, slopeRun / 2);
    rafF.rotation.x = slopeAngle;
    procShell.add(rafB, rafF);
    procShell.add(bevelBox(0.156, 0.19, 0.22, 0.004, materials.wroughtIron, tx, EAVE_H - 0.04, 0, { cast: false }));
    procShell.add(bevelBox(0.156, 0.16, 0.18, 0.004, materials.wroughtIron, tx, RIDGE_H - 0.12, 0, { cast: false }));
    procShell.add(cylinder(0.011, 0.011, D - 0.36, materials.wroughtIron, tx, EAVE_H - 0.135, 0, 8, { cast: false }).rotateX(Math.PI / 2));
    procShell.add(cylinder(0.022, 0.022, 0.16, materials.brass, tx, EAVE_H - 0.135, 0, 8, { cast: false }).rotateX(Math.PI / 2));
    for (const side of [-1, 1]) {
      const brace = bevelBox(0.085, 0.095, 0.72, 0.006, materials.timberBeam, tx, EAVE_H + 0.28, side * 0.44);
      brace.rotation.x = side * 0.72;
      procShell.add(brace);
      procShell.add(sphere(0.011, materials.brass, tx + side * 0.08, EAVE_H - 0.04, 0.07, { cast: false, ws: 8, hs: 6 }));
      procShell.add(sphere(0.011, materials.brass, tx + side * 0.08, EAVE_H - 0.04, -0.07, { cast: false, ws: 8, hs: 6 }));
    }
  }
  for (const rx of [-2.45, -0.85, 0.95, 2.45]) {
    const rB = box(0.065, 0.075, slopeLen - 0.18, materials.darkOak, rx, roofMidY - 0.045, -slopeRun / 2, { cast: false });
    rB.rotation.x = -slopeAngle;
    const rF = box(0.065, 0.075, slopeLen - 0.18, materials.darkOak, rx, roofMidY - 0.045, slopeRun / 2, { cast: false });
    rF.rotation.x = slopeAngle;
    procShell.add(rB, rF);
  }
  for (const cx of [-hw + 0.075, hw - 0.075]) {
    for (const cz of [-hd + 0.075, hd - 0.075]) {
      procShell.add(bevelBox(0.15, EAVE_H, 0.15, 0.01, materials.timberBeam, cx, EAVE_H / 2, cz));
      const sx = cx < 0 ? 1 : -1;
      const sz = cz < 0 ? 1 : -1;
      for (let ny = 1.04; ny < EAVE_H - 0.14; ny += 0.21) {
        procShell.add(bevelBox(0.19, 0.14, 0.12, 0.022, materials.timberBeam, cx + sx * 0.04, ny, cz + sz * 0.01, { cast: false }));
        procShell.add(bevelBox(0.12, 0.14, 0.19, 0.022, materials.timberBeam, cx + sx * 0.01, ny + 0.105, cz + sz * 0.04, { cast: false }));
      }
    }
  }

  // 复古祖母墨绿手刷企口护墙板（归入 procShell）
  const wainH = 0.92;
  const wainTileW = 0.88;
  procShell.add(createWainscotMesh(W - 0.28, wainH, 0.026, materials.wainscotGreen, 0, wainH / 2, -hd + 0.014, wainTileW, wainH, "xy"));
  procShell.add(bevelBox(W - 0.28, 0.048, 0.062, 0.006, materials.timberBeam, 0, wainH + 0.022, -hd + 0.028, { cast: false }));
  procShell.add(createWainscotMesh(0.026, wainH, D - 0.28, materials.wainscotGreen, -hw + 0.014, wainH / 2, 0, wainTileW, wainH, "zy"));
  procShell.add(bevelBox(0.062, 0.048, D - 0.28, 0.006, materials.timberBeam, -hw + 0.028, wainH + 0.022, 0, { cast: false }));
  procShell.add(createWainscotMesh(0.026, wainH, D - 0.28, materials.wainscotGreen, hw - 0.014, wainH / 2, 0, wainTileW, wainH, "zy"));
  procShell.add(bevelBox(0.062, 0.048, D - 0.28, 0.006, materials.timberBeam, hw - 0.028, wainH + 0.022, 0, { cast: false }));
  procShell.add(createWainscotMesh(2.1, wainH, 0.026, materials.wainscotGreen, -1.78, wainH / 2, hd - 0.014, wainTileW, wainH, "xy"));
  procShell.add(createWainscotMesh(2.1, wainH, 0.026, materials.wainscotGreen, 1.78, wainH / 2, hd - 0.014, wainTileW, wainH, "xy"));
  procShell.add(bevelBox(2.1, 0.048, 0.062, 0.006, materials.timberBeam, -1.78, wainH + 0.022, hd - 0.028, { cast: false }));
  procShell.add(bevelBox(2.1, 0.048, 0.062, 0.006, materials.timberBeam, 1.78, wainH + 0.022, hd - 0.028, { cast: false }));
  procShell.add(bevelBox(W - 0.28, 0.11, 0.032, 0.004, materials.timberBeam, 0, 0.055, -hd + 0.024, { cast: false }));
  for (let sx = -2.4; sx <= 2.45; sx += 0.60) {
    if (Math.abs(sx + 0.35) < 0.96) continue;
    procShell.add(bevelBox(0.032, wainH - 0.12, 0.016, 0.003, materials.darkOak, sx, wainH * 0.52, -hd + 0.028, { cast: false }));
  }
  for (let sz = -1.75; sz <= 1.80; sz += 0.58) {
    procShell.add(bevelBox(0.016, wainH - 0.12, 0.032, 0.003, materials.darkOak, -hw + 0.028, wainH * 0.52, sz, { cast: false }));
    procShell.add(bevelBox(0.016, wainH - 0.12, 0.032, 0.003, materials.darkOak, hw - 0.028, wainH * 0.52, sz, { cast: false }));
  }
  procShell.add(bevelBox(0.032, 0.11, D - 0.28, 0.004, materials.timberBeam, -hw + 0.024, 0.055, 0, { cast: false }));
  procShell.add(bevelBox(0.032, 0.11, D - 0.28, 0.004, materials.timberBeam, hw - 0.024, 0.055, 0, { cast: false }));
  procShell.add(bevelBox(W - 0.28, 0.09, 0.07, 0.006, materials.timberBeam, 0, EAVE_H - 0.045, -hd + 0.035, { cast: false }));
  procShell.add(bevelBox(W - 0.28, 0.09, 0.07, 0.006, materials.timberBeam, 0, EAVE_H - 0.045, hd - 0.035, { cast: false }));

  // 5. 入口木门、前/侧深凹六格窗视差景箱（外景视差玻璃保留可见以提供真实极光冷杉夜窗景，仅在 R55 下退进 34cm 真窗洞内！）
  const entryDoor = createEntryDoor(materials, heroAssets);
  entryDoor.position.set(0, 0, hd - 0.03);
  entryDoor.rotation.y = Math.PI;
  procShell.add(entryDoor);

  const coatRack = createCoatRackAndMat(materials, textures, heroAssets);
  coatRack.position.set(R55_ROOM_REBUILD ? -1.35 : -1.02, R55_ROOM_REBUILD ? 1.66 : 1.62, hd - 0.04);
  coatRack.rotation.y = Math.PI;
  room.add(coatRack);

  const frontWinXs = R55_ROOM_REBUILD ? [-2.62, 2.62] : [-2.05, 2.05];
  const winCenterY = R55_ROOM_REBUILD ? 1.58 : 1.50;
  const deepWindows = [];
  for (const wx of frontWinXs) {
    const fw = createDeepWindow(materials, R55_ROOM_REBUILD ? 1.04 : 0.96, R55_ROOM_REBUILD ? 1.24 : 1.18);
    fw.position.set(wx, winCenterY, R55_ROOM_REBUILD ? (hd + 0.17) : (hd - 0.03));
    fw.rotation.y = Math.PI;
    fw.userData.isWindowBackdrop = true;
    room.add(fw);
    deepWindows.push(fw);
  }
  const sideWin = createDeepWindow(materials, R55_ROOM_REBUILD ? 1.04 : 0.96, R55_ROOM_REBUILD ? 1.24 : 1.18, 0.09);
  sideWin.name = "right-side-window";
  sideWin.position.set(R55_ROOM_REBUILD ? (hw + 0.17) : (hw - 0.03), winCenterY, 0.35);
  sideWin.rotation.y = -Math.PI / 2;
  sideWin.userData.isWindowBackdrop = true;
  room.add(sideWin);
  deepWindows.push(sideWin);

  // ── 窗台独立治愈交互组：复古窄口通透玻璃花瓶（含 bouquetSlotGroup）+ 微摊开布面《雪谷花影相册》──
  // 东窗实木窗台在 cabin_interior_arch.glb 中室内可见面为 X ∈ [3.630, 3.900]（27cm 深），顶面标高 Y = 0.9625m
  sideWin.updateMatrixWorld(true);
  const sillMeshObj = sideWin.getObjectByName("window-sill");
  const SILL_TOP_Y = R55_ROOM_REBUILD ? 0.9625 : (sillMeshObj ? new THREE.Box3().setFromObject(sillMeshObj).max.y : 0.910);
  const SILL_VASE_X = R55_ROOM_REBUILD ? (hw - 0.145) : 2.742;   // 3.755m：距东墙内面 7.7cm 净空，距窗台前沿 5.7cm
  const SILL_ALBUM_X = R55_ROOM_REBUILD ? (hw - 0.152) : 2.742;  // 3.748m：书脊与页边距东墙 8.3cm 净空，距窗台前沿 4.9cm
  const bouquetSet = group("windowsill-bouquet-set");
  bouquetSet.userData.noBatch = true;
  bouquetSet.userData.noLightmap = true;

  // 1) 复古窄口双壁通透玻璃花瓶（44点平滑曲线双壁 + 卷唇口 + 凹面弯月清水体 + bouquetSlotGroup 挂点）
  const vaseGroup = group("windowsill-glass-vase");
  vaseGroup.position.set(SILL_VASE_X, SILL_TOP_Y, 0.14);
  const vaseGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf4f9,
    roughness: 0.05,
    metalness: 0.02,
    transmission: 0.78,
    transparent: true,
    opacity: 0.56,
    thickness: 0.018,
    ior: 1.50,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const smoothVasePts = getSmoothVaseProfilePoints(THREE, { wallThickness: 0.0028, baseThickness: 0.011 });
  const vaseGeo = new THREE.LatheGeometry(smoothVasePts, 48);
  vaseGeo.computeVertexNormals();
  const vaseMesh = new THREE.Mesh(vaseGeo, vaseGlassMat);
  vaseMesh.castShadow = false;
  vaseMesh.receiveShadow = false;
  vaseMesh.renderOrder = 4;
  vaseMesh.userData.noBatch = true;
  vaseGroup.add(vaseMesh);

  // 贴合瓶腹内壁的凹面弯月清水体（Meniscus）+ 液面微高光细环
  const waterPts = [];
  waterPts.push(new THREE.Vector2(0.0006, 0.0135));
  for (let wi = 0; wi <= 14; wi++) {
    const wy = 0.014 + (wi / 14) * (0.092 - 0.014);
    const wr = Math.max(0.010, getVaseInnerRadius(wy) - 0.0014);
    waterPts.push(new THREE.Vector2(wr, wy));
  }
  const topR = Math.max(0.010, getVaseInnerRadius(0.092) - 0.0014);
  // 真实毛细凹面弯月顶：边缘略上爬，中心微凹 2.2mm
  waterPts.push(new THREE.Vector2(topR * 0.94, 0.0938));
  waterPts.push(new THREE.Vector2(topR * 0.65, 0.0912));
  waterPts.push(new THREE.Vector2(topR * 0.28, 0.0906));
  waterPts.push(new THREE.Vector2(0.0006, 0.0905));
  const waterGeo = new THREE.LatheGeometry(waterPts, 36);
  waterGeo.computeVertexNormals();
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0xb7d5e4,
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.34,
    clearcoat: 0.85,
    ior: 1.33,
    depthWrite: false,
  });
  const waterCyl = new THREE.Mesh(waterGeo, waterMat);
  waterCyl.renderOrder = 3;
  waterCyl.userData.noBatch = true;
  vaseGroup.add(waterCyl);

  const meniscusRing = torus(topR * 0.96, 0.0009, new THREE.MeshStandardMaterial({
    color: 0xe6f4fb,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.55,
  }), 0, 0.0932, 0, 8, 32, { cast: false });
  meniscusRing.rotation.x = Math.PI / 2;
  meniscusRing.renderOrder = 3;
  meniscusRing.userData.noBatch = true;
  vaseGroup.add(meniscusRing);

  // 瓶颈精致拉丝黄铜束口细环
  const neckRing = torus(0.0242, 0.0022, materials.brass, 0, 0.194, 0, 12, 32, { cast: false });
  neckRing.rotation.x = Math.PI / 2;
  vaseGroup.add(neckRing);

  // 预留挂点（与瓶底 y=0 对齐，确保花茎样条 1:1 遵循瓶腹/瓶颈/瓶口硬收束约束）
  const bouquetSlotGroup = group("bouquetSlotGroup");
  bouquetSlotGroup.position.set(0, 0, 0);
  bouquetSlotGroup.userData.noBatch = true;
  vaseGroup.add(bouquetSlotGroup);
  // 花瓶严格贴地校准 + 瓶底接触暗影
  vaseGroup.updateMatrixWorld(true);
  const vaseSnapBox = new THREE.Box3().setFromObject(vaseMesh);
  vaseGroup.position.y += SILL_TOP_Y - vaseSnapBox.min.y - 0.0004;
  bouquetSet.add(vaseGroup);
  bouquetSet.add(contactShadowDecal(0.145, 0.145, materials.contactShadow, SILL_VASE_X, 0.14, SILL_TOP_Y + 0.0008, 0.58));

  // 2) 旁置精装微摊开布面《雪谷花影相册》（深普鲁士蓝亚麻烫金封面 + 拱弧宣纸翻页 + 蓝晒压花标本 + 丝带书签）
  const albumGroup = group("windowsill-flower-album");
  albumGroup.position.set(SILL_ALBUM_X, SILL_TOP_Y, 0.52);
  albumGroup.rotation.y = -Math.PI / 2 + 0.12;

  const makeLinenCoverTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#1b334e";
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      g.fillStyle = y % 6 === 0 ? "rgba(255,250,238,0.05)" : "rgba(6,12,20,0.09)";
      g.fillRect(0, y, 256, 1);
    }
    for (let x = 0; x < 256; x += 4) {
      g.fillStyle = x % 8 === 0 ? "rgba(255,250,238,0.04)" : "rgba(6,12,20,0.07)";
      g.fillRect(x, 0, 1, 256);
    }
    // 烫金装帧双线边饰
    g.strokeStyle = "rgba(218, 186, 122, 0.72)";
    g.lineWidth = 3;
    g.strokeRect(16, 16, 224, 224);
    g.lineWidth = 1.2;
    g.strokeRect(23, 23, 210, 210);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const makeAlbumSpreadTex = (side) => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 320;
    const g = c.getContext("2d");
    const bg = g.createLinearGradient(0, 0, 256, 0);
    if (side === "left") {
      bg.addColorStop(0, "#ede2cd");
      bg.addColorStop(0.84, "#e6d8be");
      bg.addColorStop(1, "#baa78b"); // 书脊内缝自然投影
    } else {
      bg.addColorStop(0, "#baa78b");
      bg.addColorStop(0.16, "#e6d8be");
      bg.addColorStop(1, "#efe5d2");
    }
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 320);

    // 柔和宣纸斑点
    g.fillStyle = "rgba(128, 102, 74, 0.06)";
    for (let i = 0; i < 180; i++) {
      const px = (i * 73) % 256;
      const py = (i * 131) % 320;
      g.fillRect(px, py, 2, 2);
    }

    if (side === "left") {
      // 左页：植物学手记排印线 + 淡褐压花线描
      g.strokeStyle = "rgba(116, 88, 62, 0.34)";
      g.lineWidth = 1.2;
      g.strokeRect(22, 24, 200, 272);
      g.fillStyle = "rgba(86, 62, 42, 0.78)";
      g.font = '600 18px Georgia, "Noto Serif SC", serif';
      g.fillText("雪谷花影录", 40, 62);
      g.fillStyle = "rgba(116, 90, 64, 0.56)";
      g.font = 'italic 11px Georgia, serif';
      g.fillText("HERBARIUM · DEC.", 40, 82);
      g.strokeStyle = "rgba(118, 92, 66, 0.36)";
      g.lineWidth = 1.4;
      for (let ln = 0; ln < 6; ln++) {
        const ly = 116 + ln * 24;
        g.beginPath();
        g.moveTo(40, ly);
        g.lineTo(ln === 5 ? 136 : 196, ly);
        g.stroke();
      }
      // 角落小朱红印章
      g.strokeStyle = "rgba(154, 48, 42, 0.65)";
      g.lineWidth = 1.6;
      g.strokeRect(166, 242, 34, 34);
      g.fillStyle = "rgba(154, 48, 42, 0.72)";
      g.font = '600 13px "Noto Serif SC", serif';
      g.fillText("花影", 170, 264);
    } else {
      // 右页：普鲁士蓝晒标本框 + 白色雪绒花压花
      g.fillStyle = "#16395c";
      g.fillRect(36, 36, 184, 224);
      g.strokeStyle = "rgba(214, 182, 120, 0.72)";
      g.lineWidth = 1.6;
      g.strokeRect(32, 32, 192, 232);
      // 蓝晒白花枝剪影
      g.save();
      g.strokeStyle = "rgba(232, 242, 252, 0.85)";
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(128, 242);
      g.quadraticCurveTo(122, 180, 128, 122);
      g.stroke();
      g.translate(128, 118);
      for (let p = 0; p < 8; p++) {
        g.save();
        g.rotate((p / 8) * Math.PI * 2);
        g.fillStyle = "rgba(240, 248, 255, 0.86)";
        g.beginPath();
        g.ellipse(0, -24, 6.5, 22, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.fillStyle = "#f2dfa2";
      g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.fill();
      g.restore();
      g.fillStyle = "rgba(96, 72, 48, 0.72)";
      g.font = 'italic 11px Georgia, serif';
      g.textAlign = "center";
      g.fillText("Leontopodium · Snow", 128, 286);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 构建微拱书页曲面几何体（呈现真实装订中缝弧度）
  const createArchedPageMesh = (side, mat) => {
    const w = 0.080;
    const d = 0.106;
    const geo = new THREE.PlaneGeometry(w, d, 12, 2);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i); // -w/2 .. +w/2
      const u = side === "left" ? (w * 0.5 - x) / w : (x + w * 0.5) / w; // 0=spine, 1=outer edge
      const archY = Math.sin(u * Math.PI) * 0.0058 + u * 0.0012;
      p.setY(i, archY);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(side === "left" ? -0.042 : 0.042, 0.0115, 0);
    mesh.rotation.z = side === "left" ? 0.032 : -0.032;
    return mesh;
  };

  const clothMat = new THREE.MeshStandardMaterial({
    map: makeLinenCoverTex(),
    roughness: 0.88,
    metalness: 0.06,
  });
  const albumCoverL = bevelBox(0.088, 0.006, 0.118, 0.0018, clothMat, -0.046, 0.0042, 0, { cast: false });
  albumCoverL.rotation.z = 0.042;
  const albumCoverR = bevelBox(0.088, 0.006, 0.118, 0.0018, clothMat, 0.046, 0.0042, 0, { cast: false });
  albumCoverR.rotation.z = -0.042;
  const albumSpine = box(0.016, 0.008, 0.118, clothMat, 0, 0.004, 0, { cast: false });

  // 书页叠层块（柔和泛黄侧切边）
  const pageBlockMat = new THREE.MeshStandardMaterial({ color: 0xd8cab0, roughness: 0.92 });
  const blockL = box(0.080, 0.0052, 0.106, pageBlockMat, -0.042, 0.0085, 0, { cast: false });
  blockL.rotation.z = 0.038;
  const blockR = box(0.080, 0.0052, 0.106, pageBlockMat, 0.042, 0.0085, 0, { cast: false });
  blockR.rotation.z = -0.038;

  // 顶层拱弧图文书页
  const pageMatL = new THREE.MeshStandardMaterial({ map: makeAlbumSpreadTex("left"), roughness: 0.90, side: THREE.DoubleSide });
  const pageMatR = new THREE.MeshStandardMaterial({ map: makeAlbumSpreadTex("right"), roughness: 0.88, side: THREE.DoubleSide });
  const archedL = createArchedPageMesh("left", pageMatL);
  const archedR = createArchedPageMesh("right", pageMatR);

  // 酒红丝绒书签带（从中缝轻垂出下页脚）
  const bookmarkMat = new THREE.MeshStandardMaterial({ color: 0x7b2932, roughness: 0.65, side: THREE.DoubleSide });
  const bookmark = plane(0.008, 0.042, bookmarkMat, 0.006, 0.012, 0.068, { cast: false });
  bookmark.rotation.x = -Math.PI / 2 + 0.14;
  bookmark.rotation.z = -0.22;

  albumGroup.add(albumCoverL, albumCoverR, albumSpine, blockL, blockR, archedL, archedR, bookmark);
  // 最终旋转/缩放设定完毕后，用世界包围盒最低点（Box3.min.y）强制贴合窗台顶面，确保缝隙 <= 0.5mm
  albumGroup.updateMatrixWorld(true);
  const albumSnapBox = new THREE.Box3().setFromObject(albumGroup);
  albumGroup.position.y += SILL_TOP_Y - albumSnapBox.min.y - 0.0005;
  bouquetSet.add(albumGroup);
  // 紧贴窗台顶面的柔和接触阴影贴花，彻底消除视觉悬浮感
  bouquetSet.add(contactShadowDecal(0.165, 0.225, materials.contactShadow, SILL_ALBUM_X, 0.52, SILL_TOP_Y + 0.0008, 0.64));

  setInteractive(bouquetSet, "open-bouquet-studio");
  room.add(bouquetSet);

  let currentVaseBouquet = null;
  function setVaseBouquet(recipe) {
    if (currentVaseBouquet) {
      bouquetSlotGroup.remove(currentVaseBouquet.group);
      currentVaseBouquet.dispose();
      currentVaseBouquet = null;
    }
    if (recipe && Array.isArray(recipe.stems) && recipe.stems.length > 0) {
      currentVaseBouquet = buildCabinVaseBouquet(THREE, recipe);
      bouquetSlotGroup.add(currentVaseBouquet.group);
    }
  }
  const initialSavedBouquet = loadSavedBouquetRecipe();
  if (initialSavedBouquet && initialSavedBouquet.stems.length > 0) {
    setVaseBouquet(initialSavedBouquet);
  } else {
    // Batch 56-4A: 首次入屋未自定义时，东窗玻璃花瓶默认盛开一束 5 枝真 3D 初雪冬日花束（玩家去工坊扎花即刻替换）
    setVaseBouquet({
      stems: ["burgundy_orchid", "cream_hollyhock", "blush_lily", "frost_edelweiss", "fir_red_berry"],
      wrapStyle: "cotton",
    });
  }

  // 右墙前段挂复古木框「1889 初雪山谷铜版水彩地形测绘图」（真实山谷高程测绘 + 复古胡桃木框与黄铜角件）
  const mapFrame = group("valley-map");
  mapFrame.add(bevelBox(0.80, 0.62, 0.038, 0.006, materials.darkOak, 0, 0, 0));
  mapFrame.add(bevelBox(0.73, 0.55, 0.012, 0.003, materials.gold, 0, 0, 0.015, { cast: false }));
  mapFrame.add(plane(0.70, 0.525, materials.valleyMap, 0, 0, 0.023));
  mapFrame.position.set(hw - 0.03, R55_ROOM_REBUILD ? 1.62 : 1.56, R55_ROOM_REBUILD ? 1.82 : 1.48);
  mapFrame.rotation.y = -Math.PI / 2;
  room.add(mapFrame);

  // 6. 顶部双层锻铁圆环蜡烛吊灯（R55 挑高至 4.55m 脊檩，底环稳悬 Y=2.76m，零穿模零挡视线）
  const chandelier = createChandelier(materials, textures, heroAssets);
  chandelier.group.position.set(0.05, R55_ROOM_REBUILD ? 2.72 : 2.24, 0.0);
  if (R55_ROOM_REBUILD) chandelier.group.scale.setScalar(1.16);
  room.add(chandelier.group);

  // 左壁灯位于壁炉左后墙，右壁灯置于西墙留声机上方
  const sconceL = createWallSconce(materials, textures);
  sconceL.position.set(R55_ROOM_REBUILD ? -1.92 : -1.38, R55_ROOM_REBUILD ? 1.86 : 1.72, -hd + 0.04);
  room.add(sconceL);
  const sconceR = createWallSconce(materials, textures);
  sconceR.position.set(-hw + 0.05, R55_ROOM_REBUILD ? 1.86 : 1.78, R55_ROOM_REBUILD ? -0.88 : -0.32);
  sconceR.rotation.y = Math.PI / 2;
  room.add(sconceR);
  const sconces = [sconceL, sconceR];
  if (heroAssets && typeof heroAssets.bindSlot === "function") {
    heroAssets.bindSlot("wall_sconce", {
      attachRoot: false,
      onLoaded: (root, meta) => {
        const fp = Array.isArray(meta?.flamePosition) ? meta.flamePosition : [0, 0.184, 0.175];
        for (const sc of sconces) {
          const glbGrp = sc.userData._sconceGlb;
          if (!glbGrp || glbGrp.children.length > 0) continue;
          const clone = root.clone(true);
          glbGrp.add(clone);
          sc.userData._sconceGlbFlame = clone.getObjectByName("Sconce_Flame_Glow") || null;
          const sp = createGlowSprite(textures.glow, 0xffbe68, 0.22, 0.42);
          sp.position.set(fp[0], fp[1], fp[2]);
          glbGrp.add(sp);
          sc.userData._sconceGlbSprite = sp;
        }
      },
      onModeChange: (mode) => {
        const useGlb = mode === "glb";
        for (const sc of sconces) {
          if (sc.userData._sconceProc) sc.userData._sconceProc.visible = !useGlb;
          if (sc.userData._sconceGlb) sc.userData._sconceGlb.visible = useGlb;
        }
      },
    });
  }

  // 7. 西墙嵌入式实木书架（兜底壳归入 procShell；R55 下由厚实体 cabin_interior_arch.glb 的 2.20m 满书大书柜接管）+ 复古黑胶留声机边柜
  const bookcase = createBuiltInBookcase(materials, textures);
  bookcase.position.set(-hw + 0.04, 0, R55_ROOM_REBUILD ? 0.80 : 0.98);
  bookcase.rotation.y = Math.PI / 2;
  procShell.add(bookcase);
  snapToLocalY(bookcase, 0, procShell);
  procShell.add(contactShadowDecal(0.56, 1.82, materials.contactShadow, -hw + 0.22, R55_ROOM_REBUILD ? 0.80 : 0.98, 0.0018, 0.72));

  const gramX = R55_ROOM_REBUILD ? (-hw + 0.42) : (-hw + 0.34);
  const gramZ = R55_ROOM_REBUILD ? -0.88 : -0.50;
  const gramophone = createGramophoneCabinet(materials, textures, heroAssets);
  gramophone.group.position.set(gramX, 0, gramZ);
  gramophone.group.rotation.y = Math.PI / 2;
  room.add(gramophone.group);
  room.add(contactShadowDecal(0.62, 0.84, materials.contactShadow, gramX, gramZ, 0.0018, 0.74));

  // 新玩法三：核桃木圣诞黑胶唱片箱
  const vinylCrate = createVinylRecordCrate(materials, heroAssets);
  if (gramophone.platterLabelMat && vinylCrate.labelTextures?.[0]) {
    gramophone.platterLabelMat.map = vinylCrate.labelTextures[0];
    gramophone.platterLabelMat.color.setHex(0xffffff);
    gramophone.platterLabelMat.needsUpdate = true;
  }
  const crateX = R55_ROOM_REBUILD ? -3.00 : -2.02;
  const crateZ = R55_ROOM_REBUILD ? -0.16 : 0.08;
  vinylCrate.group.position.set(crateX, 0, crateZ);
  vinylCrate.group.rotation.y = Math.PI * 0.36;
  room.add(vinylCrate.group);
  room.add(contactShadowDecal(0.52, 0.50, materials.contactShadow, crateX, crateZ, 0.0018, 0.72));

  const telX = R55_ROOM_REBUILD ? 1.92 : 1.62;
  const telZ = R55_ROOM_REBUILD ? -2.02 : -1.42;
  const telescope = createBrassTelescope(materials, heroAssets);
  telescope.position.set(telX, 0, telZ);
  telescope.rotation.y = -0.14;
  room.add(telescope);
  room.add(contactShadowDecal(0.86, 0.86, materials.contactShadow, telX, telZ, 0.0018, 0.54));

  let archGlbFloorMesh = null;
  function attachInteriorArchGLB(glbScene, envMap = null) {
    if (!glbScene || !R55_ROOM_REBUILD) return null;
    while (archGlbHost.children.length > 0) archGlbHost.remove(archGlbHost.children[0]);
    glbScene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = true;
      o.frustumCulled = true;
      if (o.geometry?.attributes?.uv1) {
        o.userData.hasLightmapUV = true;
      }
      if (/Int_OakFloor/i.test(o.name || "")) {
        o.name = "cabin-wood-floor";
        o.userData.noBatch = true;
        o.userData.ssrReflective = true;
        o.userData.ssrKind = "wood_floor";
        archGlbFloorMesh = o;
      }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (envMap && !m.envMap) m.envMap = envMap;
        const mn = (m.name || "").toLowerCase();
        if (mn.includes("floor")) m.envMapIntensity = 0.52;
        else if (mn.includes("brass")) m.envMapIntensity = 0.85;
        else if (mn.includes("iron")) {
          // 压沉桁架锻铁夹板环境反射，呈现厚重黑锻铁与亮黄铜铆钉的鲜明对比
          m.color?.setHex?.(0x1f2329);
          m.roughness = 0.52;
          m.envMapIntensity = 0.24;
        }
        else if (mn.includes("mantel_art")) {
          // 为壁炉上方鎏金雪谷油画叠加柔和画廊暖微光，在雪夜炉火下层次分明不融入石面
          if (m.map) m.emissiveMap = m.map;
          m.emissive = new THREE.Color(0xffe6c4);
          m.emissiveIntensity = 0.34;
          m.envMapIntensity = 0.28;
        }
        else m.envMapIntensity = 0.30;
        m.needsUpdate = true;
      }
    });
    archGlbHost.add(glbScene);
    procShell.visible = false;
    // 隐藏程序化深窗冗余木框/木窗台/牛腿（由 Cycles 烘焙的 cabin_interior_arch.glb 厚墙实木窗套独家呈现，0 重叠重影）
    for (const dw of deepWindows) {
      const fg = dw.getObjectByName("deep-window-frame");
      if (fg) fg.visible = false;
    }
    return archGlbFloorMesh;
  }

  let gramPlaying = false;
  let armLerp = 0;
  let chandelierOn = true;

  return {
    group: room,
    procShell,
    archGlbHost,
    attachInteriorArchGLB,
    getArchFloorMesh: () => archGlbFloorMesh,
    bouquetSlotGroup,
    setVaseBouquet,
    getBouquetPropRefs: () => ({
      bouquetSet,
      vaseGroup,
      albumGroup,
      bouquetSlotGroup,
      sideWin,
      sillMeshObj,
      sillTopY: SILL_TOP_Y,
      mapFrame,
    }),
    anchors: {
      chandelier: new THREE.Vector3(0.05, R55_ROOM_REBUILD ? 3.06 : 2.58, 0.0),
      sconceL: new THREE.Vector3(R55_ROOM_REBUILD ? -1.92 : -1.38, 1.88, -hd + 0.24),
      sconceR: new THREE.Vector3(-hw + 0.24, 1.88, R55_ROOM_REBUILD ? -0.88 : -0.32),
      telescopeEye: new THREE.Vector3(telX, 1.34, telZ + 0.18),
    },
    setGramophonePlaying(on, trackMeta = null) {
      gramPlaying = !!on;
      if (trackMeta && typeof trackMeta.index === "number") {
        vinylCrate.setPlaying(gramPlaying ? trackMeta.index : -1);
        if (gramophone.platterLabelMat) {
          const lblTex = vinylCrate.labelTextures?.[trackMeta.index];
          if (lblTex) {
            gramophone.platterLabelMat.map = lblTex;
            gramophone.platterLabelMat.color.setHex(0xffffff);
            gramophone.platterLabelMat.needsUpdate = true;
          } else if (trackMeta.labelColor) {
            gramophone.platterLabelMat.map = null;
            gramophone.platterLabelMat.color.setHex(trackMeta.labelColor);
            gramophone.platterLabelMat.needsUpdate = true;
          }
        }
        if (trackMeta.noteColor && gramophone.notes?.material) {
          gramophone.notes.material.color.setHex(trackMeta.noteColor);
        }
      } else if (!gramPlaying) {
        vinylCrate.setPlaying(-1);
      }
    },
    setHoveredVinyl(idx) {
      vinylCrate.setHovered(idx);
    },
    getVinylCrateState() {
      return vinylCrate.getState();
    },
    setChandelierOn(on) {
      chandelierOn = !!on;
      for (const b of chandelier.bulbs) b.visible = chandelierOn;
      for (const g of chandelier.glows) g.visible = chandelierOn;
      for (const sm of chandelier.shades) sm.emissiveIntensity = chandelierOn ? 0.85 : 0.0;
      chandelier.setGlbLightOn(chandelierOn);
      for (const sc of sconces) {
        if (sc.userData._sconceProcBulb) sc.userData._sconceProcBulb.visible = chandelierOn;
        if (sc.userData._sconceProcSprite) sc.userData._sconceProcSprite.visible = chandelierOn;
        if (sc.userData._sconceGlbFlame) sc.userData._sconceGlbFlame.visible = chandelierOn;
        if (sc.userData._sconceGlbSprite) sc.userData._sconceGlbSprite.visible = chandelierOn;
      }
    },
    update(dt, elapsed) {
      if (chandelierOn) {
        for (let i = 0; i < chandelier.glows.length; i++) {
          chandelier.glows[i].material.opacity = 0.38 + Math.sin(elapsed * 4.5 + i * 1.1) * 0.05;
        }
        chandelier.pulseGlbHalos(elapsed);
        for (let i = 0; i < sconces.length; i++) {
          const sp = sconces[i].userData._sconceGlbSprite;
          if (sp && sp.visible) sp.material.opacity = 0.40 + Math.sin(elapsed * 4.8 + i * 1.7) * 0.05;
        }
      }
      // 留声机黑胶旋转、唱臂平滑落针与暖金微光音符漂浮 + 唱片箱抽拉动画
      vinylCrate.update(dt);
      armLerp += ((gramPlaying ? 1 : 0) - armLerp) * Math.min(1, dt * 4.0);
      gramophone.toneArm.rotation.y = -0.35 + armLerp * 0.42;
      if (gramPlaying) {
        gramophone.platter.rotation.y -= dt * 1.85;
      }
      gramophone.notes.material.opacity = armLerp * 0.48;
      if (armLerp > 0.02) {
        const arr = gramophone.nGeo.attributes.position.array;
        for (let i = 0; i < gramophone.nSeeds.length; i++) {
          const ph = (gramophone.nSeeds[i] + elapsed * 0.26) % 1;
          arr[i * 3] = -0.02 + Math.sin(elapsed * 2.1 + i * 1.9) * 0.12 * ph;
          arr[i * 3 + 1] = 0.44 + ph * 0.55;
          arr[i * 3 + 2] = 0.10 + Math.cos(elapsed * 1.7 + i * 2.4) * 0.10 * ph;
        }
        gramophone.nGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}
