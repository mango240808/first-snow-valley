import * as THREE from 'three';
import {
  createPaperMat,
  makeSoftGlowHalo,
  getGlowTexture,
} from './paper-world-core.js';

/**
 * 路线 5 · 书页背面 · 烫金藏书票星图收集线 (`route5-exlibris.js`)
 * 100% 沿用现有立体书纯 papercraft 手绘水彩与压纹烫金棉纸风格：
 * 1. 深午夜蓝压纹棉纸双页星图（镶嵌烫金星座连线、四角星芒与下方羊皮纸藏书票框）
 * 2. 5 枚发光金色雪花蜡封印章（营火余烬 / 圣诞木屋 / 木桁架桥 / 提灯泰迪 / 极光雪橇），支持在主谷联动解锁或星图寻迹盖章
 * 3. 中央多层烫金罗盘玫瑰 + 集齐 5 枚蜡印后从折痕盛大弹起的翠绿烫金折纸极光烟花大秀
 * 4. 支持一键生成并下载带当日日期与收集印记的专属高清 PNG 电子藏书票
 */

export const STAMP_DEFS = [
  { id: 'campfire', label: '🔥 营火余烬印章', pos: [-6.8, 3.6],  hint: '点亮初雪小径旁的温暖营火与知更鸟木标' },
  { id: 'cabin',    label: '🏠 守灯木屋印章', pos: [-7.2, -1.6], hint: '推开覆雪盒折圣诞木屋，守护冬夜炉火' },
  { id: 'bridge',   label: '🌉 木桁架桥印章', pos: [-2.8, 1.4],  hint: '跨过覆雪实体木桥或乘折纸船穿行桥洞' },
  { id: 'teddy',    label: '🧸 提灯泰迪印章', pos: [4.2, 1.8],   hint: '在河心圣诞岛与守林小熊泰迪交谈' },
  { id: 'sleigh',   label: '🛷 极光雪橇印章', pos: [7.0, -2.4],  hint: '召唤高空驯鹿雪橇划破冰川极光夜空' },
];

/* ==================== 1. 午夜蓝烫金星图与电子藏书票画布 ==================== */
function drawExLibrisSpreadCanvas(collectedSet, { highRes = false, signerName = '守灯人' } = {}) {
  const w = highRes ? 1440 : 1024;
  const h = highRes ? 960 : 680;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  // 深午夜蓝压纹棉纸基底
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, w * 0.65);
  bg.addColorStop(0, '#22355c');
  bg.addColorStop(0.55, '#172546');
  bg.addColorStop(1, '#0f1a33');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 细腻纸纤维压纹
  let seed = 5519;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255, 246, 218, 0.045)' : 'rgba(6, 10, 24, 0.08)';
    ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 1.5);
  }

  // 中央书脊折痕暗影
  const spine = ctx.createLinearGradient(w * 0.5 - 24, 0, w * 0.5 + 24, 0);
  spine.addColorStop(0, 'rgba(6, 10, 22, 0)');
  spine.addColorStop(0.5, 'rgba(4, 8, 18, 0.52)');
  spine.addColorStop(1, 'rgba(6, 10, 22, 0)');
  ctx.fillStyle = spine;
  ctx.fillRect(w * 0.5 - 24, 0, 48, h);

  // 烫金双层装帧边框与四角星芒扇纹
  const pad = Math.round(w * 0.036);
  ctx.strokeStyle = '#e5be68';
  ctx.lineWidth = highRes ? 4 : 3;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.strokeStyle = 'rgba(232, 194, 110, 0.55)';
  ctx.lineWidth = highRes ? 2 : 1.5;
  ctx.strokeRect(pad + 10, pad + 10, w - (pad + 10) * 2, h - (pad + 10) * 2);

  // 星图同心轨圆与经纬射线
  const cx = w * 0.5, cy = h * 0.44;
  ctx.strokeStyle = 'rgba(232, 198, 118, 0.34)';
  ctx.lineWidth = 1.6;
  for (const r of [h * 0.16, h * 0.28, h * 0.40, h * 0.54]) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * h * 0.12, cy + Math.sin(a) * h * 0.12);
    ctx.lineTo(cx + Math.cos(a) * w * 0.44, cy + Math.sin(a) * w * 0.44);
    ctx.stroke();
  }

  // 5 处印章连向中央罗盘的烫金星座线（已集齐的连线加粗发光！）
  const worldToUv = (wx, wz) => [
    ((wx + 12) / 24) * w,
    ((wz + 8) / 16) * h,
  ];
  STAMP_DEFS.forEach((st) => {
    const [sx, sy] = worldToUv(st.pos[0], st.pos[1]);
    const lit = collectedSet.has(st.id);
    ctx.save();
    ctx.strokeStyle = lit ? '#ffe28e' : 'rgba(220, 186, 110, 0.28)';
    ctx.lineWidth = lit ? (highRes ? 4.5 : 3.2) : 1.5;
    if (!lit) ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.restore();

    // 印章底圈
    ctx.strokeStyle = lit ? '#ffe496' : 'rgba(220, 188, 116, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(sx, sy, highRes ? 46 : 34, 0, Math.PI * 2); ctx.stroke();

    if (highRes) {
      ctx.fillStyle = lit ? '#fce49e' : 'rgba(238, 224, 192, 0.55)';
      ctx.font = 'bold 22px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.label, sx, sy + 76);
    }
  });

  // 细密鎏金星点
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(255, 240, 190, ${0.28 + rnd() * 0.65})`;
    ctx.beginPath(); ctx.arc(pad + rnd() * (w - pad * 2), pad + rnd() * (h - pad * 2), 1 + rnd() * 2.2, 0, Math.PI * 2); ctx.fill();
  }

  // 下方复古羊皮纸藏书票名牌框
  const bw = w * 0.30, bh = h * 0.16;
  const bx = cx - bw * 0.5, by = h * 0.76;
  ctx.fillStyle = '#efe2c6';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill();
  ctx.strokeStyle = '#d9ac50';
  ctx.lineWidth = highRes ? 4 : 3;
  ctx.stroke();

  const count = collectedSet.size;
  const nowStr = new Date().toISOString().slice(0, 10);
  const cleanSigner = String(signerName || '守灯人').trim().slice(0, 14) || '守灯人';
  ctx.fillStyle = '#3a2414';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${highRes ? 28 : 20}px "Songti SC", "STSong", serif`;
  ctx.fillText(`EX LIBRIS · ${cleanSigner}`, cx, by + bh * 0.34);
  ctx.font = `${highRes ? 20 : 14}px "Kaiti SC", "STKaiti", serif`;
  ctx.fillStyle = '#6c4926';
  ctx.fillText(`圣诞书 · 蜡印 ${count} / 5 · ${nowStr}`, cx, by + bh * 0.70);

  if (highRes && count === 5) {
    ctx.fillStyle = '#ffe59c';
    ctx.font = 'bold 34px "Songti SC", serif';
    ctx.fillText(`✦ ${cleanSigner} · 极光全印章纪念藏书票 ✦`, cx, pad + 56);
  }

  return c;
}

function makeWaxSealTex(lit = false) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const cx = s * 0.5, cy = s * 0.5;
  const g = ctx.createRadialGradient(cx - 22, cy - 22, 14, cx, cy, 118);
  if (lit) {
    g.addColorStop(0, '#fff0ad');
    g.addColorStop(0.55, '#dfa83e');
    g.addColorStop(1, '#9e6b1a');
  } else {
    g.addColorStop(0, '#6e7b94');
    g.addColorStop(0.6, '#43506b');
    g.addColorStop(1, '#26314a');
  }
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, 116, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = lit ? '#fff5c8' : '#7b8aa8';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, 94, 0, Math.PI * 2); ctx.stroke();

  // 浮雕六瓣雪花印纹
  ctx.strokeStyle = lit ? '#7a4d0e' : '#2a354e';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAuroraPetalTex() {
  const w = 256, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const g = ctx.createLinearGradient(0, h, 0, 0);
  g.addColorStop(0, '#1d3c5e');
  g.addColorStop(0.45, '#2b8a7e');
  g.addColorStop(0.82, '#6ae0b2');
  g.addColorStop(1, '#f4d982');
  ctx.fillStyle = g;

  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.quadraticCurveTo(w * 0.08, h * 0.62, w * 0.24, h * 0.14);
  ctx.quadraticCurveTo(w * 0.5, 10, w * 0.76, h * 0.14);
  ctx.quadraticCurveTo(w * 0.92, h * 0.62, w * 0.5, h);
  ctx.closePath();
  ctx.fill();

  // 烫金星芒与纸边线
  ctx.strokeStyle = '#f5da88';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  for (const [sx, sy, sr] of [[128, 120, 7], [92, 220, 5], [164, 260, 6], [128, 340, 5]]) {
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ==================== 2. 主构建入口：路线 5 书页背面藏书票星图 ==================== */
export function buildRoute5ExLibris(scene) {
  const root = new THREE.Group();
  root.name = 'papercraft-route5-exlibris';
  scene.add(root);

  // 安置在独立东侧净空区 (x = +48, z = -88)，0 干扰主谷与其他支线
  const bookOrigin = new THREE.Vector3(48.0, 0.0, -88.0);
  const spreadGroup = new THREE.Group();
  spreadGroup.position.copy(bookOrigin);
  root.add(spreadGroup);

  const interactiveMeshes = [];
  const registerHit = (obj, actionId, payload = null) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData = child.userData || {};
        child.userData.route5Action = actionId;
        if (payload !== null) child.userData.route5Payload = payload;
        interactiveMeshes.push(child);
      }
    });
  };

  const collected = new Set();

  // ── A. 深午夜蓝压纹烫金双页硬壳书背 ──
  const spreadCanvas = drawExLibrisSpreadCanvas(collected);
  const spreadTex = new THREE.CanvasTexture(spreadCanvas);
  spreadTex.colorSpace = THREE.SRGBColorSpace;
  spreadTex.anisotropy = 8;

  const coverBase = new THREE.Mesh(
    new THREE.BoxGeometry(24.6, 0.42, 16.6),
    createPaperMat({ color: 0x16223d }),
  );
  coverBase.position.y = 0.21;
  coverBase.receiveShadow = true;
  spreadGroup.add(coverBase);

  const pageTop = new THREE.Mesh(
    new THREE.PlaneGeometry(24.0, 16.0),
    createPaperMat({ map: spreadTex, emissive: 0x1c2640, emissiveIntensity: 0.34 }),
  );
  pageTop.rotation.x = -Math.PI * 0.5;
  pageTop.position.y = 0.43;
  pageTop.receiveShadow = true;
  spreadGroup.add(pageTop);

  // ── B. 5 枚 3D 浮雕雪花蜡封印章 + 对应微缩纸艺地标立片 ──
  const sealTexOff = makeWaxSealTex(false);
  const sealTexOn = makeWaxSealTex(true);
  const sealEntries = new Map();

  STAMP_DEFS.forEach((def) => {
    const slot = new THREE.Group();
    slot.position.set(def.pos[0], 0.44, def.pos[1]);

    const sealMat = createPaperMat({
      map: sealTexOff,
      emissive: 0x262e42,
      emissiveIntensity: 0.25,
    });
    const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.22, 20), sealMat);
    sealDisc.position.y = 0.11;
    sealDisc.castShadow = true;
    slot.add(sealDisc);

    // 微缩折纸地标标志（集齐该印章时从蜡印上方弹出微缩金标）
    const miniProp = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      createPaperMat({ color: 0xffe492, emissive: 0xffb844, emissiveIntensity: 0.9 }),
    );
    miniProp.position.y = 0.92;
    miniProp.scale.setScalar(0.01);
    slot.add(miniProp);

    const halo = makeSoftGlowHalo(2.8, 0xffd47a, 0.12);
    halo.position.y = 0.42;
    slot.add(halo);

    registerHit(slot, 'stamp', def.id);
    spreadGroup.add(slot);
    sealEntries.set(def.id, { def, slot, sealDisc, sealMat, miniProp, halo, popT: 0 });
  });

  // ── C. 中央多层烫金罗盘玫瑰 + 集齐 5 印后盛大弹起的折纸极光烟花冠 ──
  const centerGroup = new THREE.Group();
  centerGroup.position.set(0, 0.45, -1.0);
  spreadGroup.add(centerGroup);

  const goldMat = createPaperMat({ color: 0xe8be62, emissive: 0x5c3e0e, emissiveIntensity: 0.35 });
  const compassRing = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 2.95, 0.10, 24), createPaperMat({ color: 0x1a2b4d }));
  compassRing.position.y = 0.05;
  centerGroup.add(compassRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, i % 2 === 0 ? 3.2 : 2.1, 4), goldMat);
    tip.rotation.z = -Math.PI * 0.5;
    tip.rotation.y = a;
    tip.position.set(Math.cos(a) * (i % 2 === 0 ? 1.55 : 1.05), 0.14, -Math.sin(a) * (i % 2 === 0 ? 1.55 : 1.05));
    centerGroup.add(tip);
  }
  registerHit(centerGroup, 'finale');

  // 放射状折纸极光烟花冠（集齐 5 枚印章后盛大弹开！）
  const crownPivot = new THREE.Group();
  crownPivot.position.y = 0.18;
  const petalTex = makeAuroraPetalTex();
  const petalMat = createPaperMat({
    map: petalTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    emissive: 0x266b5c,
    emissiveIntensity: 0.45,
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const pGeo = new THREE.PlaneGeometry(2.2, 5.4);
    pGeo.translate(0, 2.7, 0);
    const petal = new THREE.Mesh(pGeo, petalMat);
    petal.rotation.y = a;
    petal.rotation.x = 0.42 + (i % 2) * 0.22;
    petal.castShadow = true;
    crownPivot.add(petal);
  }
  crownPivot.scale.setScalar(0.01);
  centerGroup.add(crownPivot);

  // 星海金色星尘漂浮粒子（集齐后绽放）
  const dustN = 120;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    const a = (i / dustN) * Math.PI * 2 * 3;
    const r = 1.2 + (i % 15) * 0.52;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = 0.8 + (i % 9) * 0.72;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: getGlowTexture(),
    color: 0xffe494,
    size: 0.72,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  centerGroup.add(dustPoints);

  // ── D. 状态与收集 API（支持自定义藏书票署名）──
  let finaleOpenT = 0;
  let finaleUnlocked = false;
  let exportCount = 0;
  let signerName = (() => {
    try { return window.localStorage?.getItem('fsv_exlibris_signer') || '守灯人'; } catch (_) { return '守灯人'; }
  })();

  function redrawSpreadTexture() {
    const nextCanvas = drawExLibrisSpreadCanvas(collected, { signerName });
    spreadTex.image = nextCanvas;
    spreadTex.needsUpdate = true;
  }

  function setSignerName(name) {
    const next = String(name || '').trim().slice(0, 14) || '守灯人';
    signerName = next;
    try { window.localStorage?.setItem('fsv_exlibris_signer', next); } catch (_) {}
    redrawSpreadTexture();
    return signerName;
  }

  function unlockStamp(stampId) {
    const rec = sealEntries.get(stampId);
    if (!rec) return { unlocked: false, newlyUnlocked: false, count: collected.size, complete: finaleUnlocked };
    const newly = !collected.has(stampId);
    if (newly) {
      collected.add(stampId);
      rec.sealMat.map = sealTexOn;
      rec.sealMat.emissive.setHex(0x8c6014);
      rec.sealMat.emissiveIntensity = 0.55;
      rec.sealMat.needsUpdate = true;
      rec.halo.material.opacity = 0.72;
      redrawSpreadTexture();
      if (collected.size === STAMP_DEFS.length) {
        finaleUnlocked = true;
      }
    }
    return {
      unlocked: true,
      newlyUnlocked: newly,
      stamp: rec.def,
      count: collected.size,
      total: STAMP_DEFS.length,
      complete: finaleUnlocked,
    };
  }

  function unlockAllStamps() {
    let anyNew = false;
    for (const def of STAMP_DEFS) {
      const r = unlockStamp(def.id);
      if (r.newlyUnlocked) anyNew = true;
    }
    return { anyNew, count: collected.size, complete: finaleUnlocked };
  }

  function exportExLibrisPng({ triggerDownload = true, signer = null } = {}) {
    exportCount += 1;
    const useSigner = signer !== null ? setSignerName(signer) : signerName;
    const hiCanvas = drawExLibrisSpreadCanvas(collected, { highRes: true, signerName: useSigner });
    const dataUrl = hiCanvas.toDataURL('image/png');
    if (triggerDownload) {
      try {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `first-snow-valley-exlibris-${new Date().toISOString().slice(0, 10)}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (_) {}
    }
    return { dataUrl, length: dataUrl.length, exportCount };
  }

  function update(dt, elapsed) {
    for (const [id, rec] of sealEntries.entries()) {
      const isLit = collected.has(id);
      const target = isLit ? 1 : 0;
      rec.popT += (target - rec.popT) * Math.min(1, dt * 6.5);
      rec.miniProp.scale.setScalar(Math.max(0.01, rec.popT));
      if (isLit) {
        rec.miniProp.rotation.y = elapsed * 1.4;
        rec.miniProp.position.y = 0.92 + Math.sin(elapsed * 2.8 + rec.def.pos[0]) * 0.14;
        rec.halo.material.opacity = 0.58 + Math.sin(elapsed * 3.2) * 0.14;
      }
    }

    const crownTarget = finaleUnlocked ? 1 : 0;
    finaleOpenT += (crownTarget - finaleOpenT) * Math.min(1, dt * 3.6);
    crownPivot.scale.setScalar(Math.max(0.01, finaleOpenT));
    if (finaleOpenT > 0.02) {
      crownPivot.rotation.y = elapsed * 0.32;
      dustPoints.rotation.y = -elapsed * 0.24;
      dustMat.opacity = finaleOpenT * (0.68 + Math.sin(elapsed * 3.5) * 0.16);
    }
  }

  return {
    root,
    bookOrigin,
    interactiveMeshes,
    unlockStamp,
    unlockAllStamps,
    setSignerName,
    getSignerName: () => signerName,
    exportExLibrisPng,
    getState: () => ({
      collected: [...collected],
      count: collected.size,
      total: STAMP_DEFS.length,
      finaleUnlocked,
      exportCount,
      signerName,
    }),
    update,
  };
}
