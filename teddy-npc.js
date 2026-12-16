import * as THREE from 'three';

/**
 * 河心小岛 3D 软萌毛绒守林小熊 NPC「泰迪 (Teddy)」
 * Q 萌软糯毛绒公仔比例：
 * - 高频柔软焦糖棕毛绒 PBR（Albedo + 细腻绒毛 Sobel Normal + Roughness）+ MeshPhysicalMaterial sheen 柔毛边光
 * - 圆嘟嘟大头 + 鼓鼓肉脸颊 + 渐变淡暖粉腮红 + 半圆厚实小耳朵（浅焦糖内耳）
 * - 又大又圆漆黑晶亮玻璃豆豆眼（自带双亮白高光反光点）+ 奶油色圆嘴套 + 倒三角绒布鼻 + 温柔微笑缝线
 * - 圆滚滚梨形胖肚（浅米奶油肚皮）+ 短圆厚实小短手与小短腿（脚底浅米色肉垫与三颗小趾垫）
 * - 蓬松红白粗针围巾 + 胸前可爱红蝴蝶结 + 歪戴圣诞红白针织帽（超大蓬松白绒球）+ 右手复古暖光铜小提灯
 * 串联：星云圣诞树单张写真聚焦相册 ↔ 木屋《守灯人手记》立体书 ↔ 望远镜写实圣诞老人招手彩蛋
 */

const DIALOG_GREETING =
  '（圆滚滚地歪了歪脑袋，轻轻晃动着手里暖暖的铜提灯）……你好呀，旅行者！我是守灯小熊泰迪。今晚河心小岛的星云特别温柔，想听听这里的秘密吗？';

const DIALOG_OPTIONS = [
  {
    id: 'tree',
    label: '“这棵星云圣诞树和纪念相册是怎么回事？”',
    reply:
      '它是我种下的魔法星云雪松！对着它按 G（或手势握拳/张掌）就能在圣诞树与宇宙星云间变幻；散开成星云时，按 [ / ] 或 ← / →（或点击悬浮相框），每一张鎏金纪念照片都会顺着星光弧线飞到你眼前单独特写展示哦！你也可以点「上传照片」挂上自己的回忆！',
    mood: 'sway',
    tag: '🎄 提示：按 G 散开星云 · ← / → 或点击相框可逐张飞到眼前特写 · 支持本地上传照片',
  },
  {
    id: 'book',
    label: '“木屋里有什么特别的东西吗？”',
    reply:
      '木屋暖烘烘的，茶几上不仅有旋转木马音乐盒、发条弹跳白兔盒和胡桃夹子士兵，还放着一本深蓝烫金的《守灯人手记》！翻开它就能走进 3D 手绘纸艺立体书世界，壁炉边还有一只爱打呼噜的小橘猫和藏着惊喜的圣诞袜呢！',
    mood: 'excited',
    tag: '📖 提示：按 E 进入木屋，探索茶几圣诞游乐场、抚摸壁炉橘猫、翻开《守灯人手记》',
  },
  {
    id: 'telescope',
    label: '“听说木屋望远镜能看到夜空惊喜？”',
    reply:
      '嘘——这是我最喜欢的冬至夜秘密！走进木屋，点击窗边那架黄铜观星望远镜，滚动滚轮（或按 W/S）放大夜空……驾着六只奔跑驯鹿雕花雪橇的圣诞老人发现你后，会转过头热情向你挥手，身后还会划过璀璨流星哦！',
    mood: 'wave',
    tag: '🔭 提示：木屋窗边点击望远镜 → 滚轮 / W S 放大，近距离欣赏圣诞老人招手与流星！',
  },
  {
    id: 'pinecone',
    label: '“送你一颗雪谷松果！”',
    reply:
      '（开心地蹦了两下，晃着圆滚滚的小肚子高举小短手向你挥手）呜哇！谢谢你的松果！这下冬至夜壁炉的引火柴有着落啦。愿初雪山谷的极光与暖灯陪伴你整个冬天！',
    mood: 'hug',
    tag: '🌰 软萌泰迪开心地收下了你的松果！',
  },
];

/** 轻量 WebAudio 合成小熊软萌咕哝声 / 欢快小铃铛 */
function playTeddyVoice(kind = 'greet') {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__teddyAudioCtx) window.__teddyAudioCtx = new AC();
    const ctx = window.__teddyAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    if (kind === 'greet' || kind === 'sway') {
      const freqs = kind === 'greet' ? [260, 312] : [278, 330];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.12);
        osc.frequency.exponentialRampToValueAtTime(f * 1.14, now + idx * 0.12 + 0.095);
        gain.gain.setValueAtTime(0.001, now + idx * 0.12);
        gain.gain.linearRampToValueAtTime(0.085, now + idx * 0.12 + 0.022);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.125);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.14);
      });
    } else {
      const notes = kind === 'hug' ? [523.25, 659.25, 783.99, 1046.5] : [493.88, 587.33, 739.99];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.08);
        gain.gain.setValueAtTime(0.001, now + idx * 0.08);
        gain.gain.linearRampToValueAtTime(0.075, now + idx * 0.08 + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.26);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.28);
      });
    }
  } catch (_) {}
}

/** 从 Canvas 经 3×3 Sobel 实时派生法线 + 粗糙度贴图（纯离线） */
function buildPlushPBR(size, drawFn, { repeat = [3, 3], normalStrength = 1.6, roughMin = 0.88, roughMax = 0.99 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  drawFn(ctx, size);

  const src = ctx.getImageData(0, 0, size, size).data;
  const lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    lum[i] = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
  }

  const nC = document.createElement('canvas');
  nC.width = nC.height = size;
  const nCtx = nC.getContext('2d');
  const nImg = nCtx.createImageData(size, size);
  const nd = nImg.data;

  const rC = document.createElement('canvas');
  rC.width = rC.height = size;
  const rCtx = rC.getContext('2d');
  const rImg = rCtx.createImageData(size, size);
  const rd = rImg.data;

  const at = (x, y) => lum[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
      const ml = at(x - 1, y),     mc = at(x, y),     mr = at(x + 1, y);
      const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * normalStrength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * normalStrength;
      const inv = 1 / Math.hypot(dx, dy, 1.0);
      const idx = (y * size + x) * 4;
      nd[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;

      const rv = Math.round((roughMax - mc * (roughMax - roughMin)) * 255);
      rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
      rd[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const mkTex = (canvas, linear) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  return {
    map: mkTex(c, false),
    normalMap: mkTex(nC, true),
    roughnessMap: mkTex(rC, true),
  };
}

/** 绘制 512px 温暖细腻的蓬松泰迪毛绒纹理（高频柔软短毛纤维，毫无僵硬条纹） */
function drawPlushFur(ctx, S, baseHex, darkHex, midHex, lightHex, count = 24000) {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  let seed = 202612;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // 柔和绒毛云团底色过渡
  for (let i = 0; i < 420; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 10 + rnd() * 24;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rnd() > 0.5 ? 'rgba(255, 224, 186, 0.08)' : 'rgba(62, 32, 14, 0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 数万根微弯柔软短毛簇（呈自然放射与轻微顺毛方向）
  ctx.lineCap = 'round';
  const palette = [darkHex, baseHex, midHex, lightHex];
  for (let i = 0; i < count; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const len = 4.5 + rnd() * 7.5;
    const ang = Math.PI * 0.5 + (rnd() - 0.5) * 1.45;
    const cx = x + Math.cos(ang) * len * 0.55 + (rnd() - 0.5) * 2.4;
    const cy = y + Math.sin(ang) * len * 0.55;
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    const col = palette[(rnd() * palette.length) | 0];
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.26 + rnd() * 0.42;
    ctx.lineWidth = 1.0 + rnd() * 1.45;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;
}

/** 绘制粗针针织红白围巾纹理 */
function drawCozyScarf(ctx, S) {
  const bands = 8;
  const bh = S / bands;
  for (let i = 0; i < bands; i++) {
    const isRed = i % 2 === 0;
    ctx.fillStyle = isRed ? '#c6232d' : '#fbf3e4';
    ctx.fillRect(0, i * bh, S, bh);
    // 粗针编织罗纹
    ctx.fillStyle = isRed ? 'rgba(84, 10, 16, 0.24)' : 'rgba(176, 152, 128, 0.22)';
    for (let x = 0; x < S; x += 12) {
      ctx.fillRect(x, i * bh, 4, bh);
    }
    ctx.fillStyle = isRed ? 'rgba(255, 160, 155, 0.16)' : 'rgba(255, 255, 255, 0.35)';
    for (let x = 4; x < S; x += 12) {
      ctx.fillRect(x, i * bh, 2, bh);
    }
  }
}

/** 绘制粗针圣诞红针织帽纹理 */
function drawSantaHatKnit(ctx, S) {
  ctx.fillStyle = '#9e1922';
  ctx.fillRect(0, 0, S, S);
  const cell = 14;
  ctx.lineCap = 'round';
  for (let y = 0; y < S; y += cell) {
    for (let x = 0; x < S; x += cell) {
      const cx = x + cell * 0.5;
      const cy = y + cell * 0.5;
      ctx.lineWidth = cell * 0.34;
      ctx.strokeStyle = '#c8242f';
      ctx.beginPath();
      ctx.moveTo(x + cell * 0.16, y + cell * 0.14);
      ctx.quadraticCurveTo(x + cell * 0.28, cy + cell * 0.1, cx, y + cell * 0.88);
      ctx.moveTo(x + cell * 0.84, y + cell * 0.14);
      ctx.quadraticCurveTo(x + cell * 0.72, cy + cell * 0.1, cx, y + cell * 0.88);
      ctx.stroke();

      ctx.lineWidth = cell * 0.12;
      ctx.strokeStyle = '#ee5b64';
      ctx.beginPath();
      ctx.moveTo(x + cell * 0.22, y + cell * 0.2);
      ctx.lineTo(cx - cell * 0.08, cy + cell * 0.18);
      ctx.moveTo(x + cell * 0.78, y + cell * 0.2);
      ctx.lineTo(cx + cell * 0.08, cy + cell * 0.18);
      ctx.stroke();
    }
  }
}

/** 柔和径向渐变纹理（光晕 / 腮红 / 接触阴影） */
function makeRadialCanvasTex(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  for (const [t, col] of stops) rg.addColorStop(t, col);
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 构造圆润软萌 Q 萌毛绒 3D 泰迪熊公仔（双脚严密踩平 y = 0，总高含超大帽顶绒球约 1.24 m） */
function buildTeddy3DMesh() {
  // 1. 细腻温暖焦糖棕毛绒 PBR + 浅奶油肚皮/嘴套/肉垫毛绒 PBR
  const furPBR = buildPlushPBR(
    512,
    (ctx, s) => drawPlushFur(ctx, s, '#a66b3c', '#7c4b24', '#bc7e4c', '#d89f6d', 26000),
    { repeat: [3.2, 3.2], normalStrength: 1.45, roughMin: 0.88, roughMax: 0.99 },
  );
  const creamPBR = buildPlushPBR(
    256,
    (ctx, s) => drawPlushFur(ctx, s, '#f2dcbe', '#d8bc97', '#f7e6ce', '#fff4e3', 9000),
    { repeat: [2.4, 2.4], normalStrength: 1.1, roughMin: 0.88, roughMax: 0.98 },
  );
  const scarfPBR = buildPlushPBR(256, drawCozyScarf, {
    repeat: [2.2, 2.0], normalStrength: 1.55, roughMin: 0.86, roughMax: 0.98,
  });
  const hatPBR = buildPlushPBR(256, drawSantaHatKnit, {
    repeat: [2.8, 2.2], normalStrength: 1.7, roughMin: 0.86, roughMax: 0.98,
  });

  // 温暖焦糖棕毛绒主体（sheen 1.0 带来真毛绒公仔的柔光毛边）
  const furMat = new THREE.MeshPhysicalMaterial({
    map: furPBR.map,
    normalMap: furPBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: furPBR.roughnessMap,
    color: 0xffffff,
    emissive: new THREE.Color(0x3a200e),
    emissiveIntensity: 0.24,
    roughness: 0.93,
    metalness: 0.0,
    sheen: 1.0,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xf8d2a4),
  });

  // 奶油色圆润嘴套 / 肚皮 / 脚掌肉垫
  const creamFurMat = new THREE.MeshPhysicalMaterial({
    map: creamPBR.map,
    normalMap: creamPBR.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: creamPBR.roughnessMap,
    color: 0xffffff,
    emissive: new THREE.Color(0x523e28),
    emissiveIntensity: 0.22,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.95,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(0xfff6e8),
  });

  // 内耳浅焦糖柔和凹陷色
  const innerEarMat = new THREE.MeshPhysicalMaterial({
    normalMap: creamPBR.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    color: 0xdca87c,
    emissive: new THREE.Color(0x4a2c18),
    emissiveIntensity: 0.2,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.9,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xffdfc2),
  });

  // 漆黑晶亮玻璃豆豆眼（高清漆镜面反光）
  const glassEyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x090707,
    roughness: 0.04,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
  });
  // 豆豆眼双亮白高光点（不依赖环境角度也能永保水灵灵大眼）
  const eyeSpecMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });

  // 深棕绒布鼻 + 温柔微笑手工缝线
  const noseMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2012,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.65,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0x7c4e36),
  });
  const smileStitchMat = new THREE.MeshStandardMaterial({
    color: 0x2c160b,
    roughness: 0.88,
    metalness: 0.0,
  });

  // 淡暖粉色渐变腮红（透明柔边贴面，毫无生硬红块）
  const blushTex = makeRadialCanvasTex([
    [0.0, 'rgba(244, 126, 134, 0.72)'],
    [0.45, 'rgba(244, 136, 142, 0.38)'],
    [0.82, 'rgba(244, 146, 152, 0.08)'],
    [1.0, 'rgba(244, 146, 152, 0.0)'],
  ]);
  const blushMat = new THREE.MeshBasicMaterial({
    map: blushTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.86,
  });

  // 红白粗针围巾 + 胸前大红绒面蝴蝶结 + 圣诞红针织帽 + 蓬松纯白毛线球
  const scarfMat = new THREE.MeshPhysicalMaterial({
    map: scarfPBR.map,
    normalMap: scarfPBR.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: scarfPBR.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.95,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(0xffd6d2),
  });
  const bowRedMat = new THREE.MeshPhysicalMaterial({
    normalMap: creamPBR.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0xc9202c,
    emissive: new THREE.Color(0x3a080c),
    emissiveIntensity: 0.22,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 1.0,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xff9c9c),
  });
  const santaHatMat = new THREE.MeshPhysicalMaterial({
    map: hatPBR.map,
    normalMap: hatPBR.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: hatPBR.roughnessMap,
    emissive: new THREE.Color(0x36080c),
    emissiveIntensity: 0.2,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.95,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color(0xffaaa4),
  });
  const fluffyWhiteMat = new THREE.MeshPhysicalMaterial({
    map: creamPBR.map,
    normalMap: creamPBR.normalMap,
    normalScale: new THREE.Vector2(0.62, 0.62),
    color: 0xffffff,
    emissive: new THREE.Color(0x3d3832),
    emissiveIntensity: 0.26,
    roughness: 0.95,
    metalness: 0.0,
    sheen: 1.0,
    sheenRoughness: 0.56,
    sheenColor: new THREE.Color(0xffffff),
  });

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd49a42, metalness: 0.86, roughness: 0.26 });
  const lanternGlassMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.3, 1.62, 0.72),
    toneMapped: false,
  });

  const bearPivot = new THREE.Group();
  bearPivot.name = 'teddy-3d-rig';

  const mk = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, parent = bearPivot) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    // 毛绒公仔柔和曲面关闭方向光自阴影接收，彻底杜绝交接面 shadow acne 黑斑与竖条纹伪影
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };

  // ==================== 1) 短圆厚实的绒毛小短腿 + 脚底浅米色肉垫与三颗小趾垫（严密踩平 y = 0） ====================
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.145, 0, 0.01);

    // 短圆胖乎乎的小腿根
    const thigh = mk(new THREE.SphereGeometry(0.105, 18, 14), furMat, 0, 0.145, -0.01, 0, 0, 0, leg);
    thigh.scale.set(0.96, 1.18, 0.98);

    // 圆墩墩毛绒小脚掌（底部精确贴合 y = 0）
    const foot = mk(new THREE.SphereGeometry(0.102, 18, 14), furMat, 0, 0.078, 0.068, 0, sx * 0.14, 0, leg);
    foot.scale.set(0.94, 0.76, 1.24);

    // 脚掌前端朝前的可爱浅米肉垫 + 3 颗小肉球脚趾（坐姿/站姿微翘感都超萌）
    const pawPad = mk(new THREE.SphereGeometry(0.056, 14, 10), creamFurMat, sx * 0.008, 0.068, 0.172, -0.18, sx * 0.14, 0, leg);
    pawPad.scale.set(1.0, 0.84, 0.34);
    for (let t = -1; t <= 1; t++) {
      const toe = mk(
        new THREE.SphereGeometry(0.020, 10, 8),
        creamFurMat,
        sx * 0.008 + t * 0.032,
        0.114 - Math.abs(t) * 0.011,
        0.168 - Math.abs(t) * 0.006,
        0, 0, 0, leg,
      );
      toe.scale.set(0.95, 1.05, 0.55);
    }

    bearPivot.add(leg);
  }

  // ==================== 2) 圆滚滚梨形胖乎乎躯干 + 浅米奶油小肚皮 ====================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.18, 0);

  // 梨形肉感小肚子（LatheGeometry 平滑轮廓：下腹鼓圆、肩部柔收）
  const torsoPts = [
    new THREE.Vector2(0.005, 0.0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.255, 0.095),
    new THREE.Vector2(0.278, 0.185),
    new THREE.Vector2(0.256, 0.285),
    new THREE.Vector2(0.205, 0.365),
    new THREE.Vector2(0.145, 0.415),
    new THREE.Vector2(0.005, 0.435),
  ];
  const bodyMesh = mk(new THREE.LatheGeometry(torsoPts, 28), furMat, 0, 0, 0, 0, 0, 0, torsoGroup);
  bodyMesh.scale.set(1.02, 1.0, 0.96);

  // 浅米奶油色毛绒小肚皮贴片（高细分圆润前凸交角，彻底消除低角度切面锯齿）
  const bellyPatch = mk(new THREE.SphereGeometry(0.194, 32, 24), creamFurMat, 0, 0.196, 0.148, 0, 0, 0, torsoGroup);
  bellyPatch.scale.set(0.84, 0.90, 0.72);

  // 背后一颗圆滚滚的小尾巴球
  mk(new THREE.SphereGeometry(0.068, 12, 10), furMat, 0, 0.11, -0.255, 0, 0, 0, torsoGroup);

  bearPivot.add(torsoGroup);

  // ==================== 3) 蓬松红白粗针围巾 + 胸前可爱红蝴蝶结 ====================
  const scarfRing = mk(new THREE.TorusGeometry(0.162, 0.056, 16, 30), scarfMat, 0, 0.405, 0.012, Math.PI / 2 + 0.06, 0, 0, torsoGroup);
  scarfRing.scale.set(1.08, 1.02, 0.94);

  // 围巾一侧短萌垂带（围绕自身局部原点生成再定位于胸腹外侧，避免 scale.z 压缩世界 Z 导致埋进肚子！）
  const scarfTailGrp = new THREE.Group();
  scarfTailGrp.position.set(0.142, 0.375, 0.215);
  const scarfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.015, 0.015, -0.025),
    new THREE.Vector3(0.020, -0.075, 0.042),
    new THREE.Vector3(0.026, -0.155, 0.056),
  ]);
  const scarfTailGeo = new THREE.TubeGeometry(scarfCurve, 14, 0.032, 10, false);
  scarfTailGeo.scale(1.15, 1.0, 0.55);
  mk(scarfTailGeo, scarfMat, 0, 0, 0, 0, 0, 0, scarfTailGrp);
  for (let f = -2; f <= 2; f++) {
    mk(new THREE.CylinderGeometry(0.0044, 0.0038, 0.032, 6), fluffyWhiteMat, 0.026 * 1.15 + f * 0.011, -0.175, 0.056 * 0.55, 0.06, 0, f * 0.06, scarfTailGrp);
  }
  torsoGroup.add(scarfTailGrp);

  // 胸前立体大红蝴蝶结（正中温暖饱满，完全外露不嵌腹）
  const bowGrp = new THREE.Group();
  bowGrp.position.set(-0.015, 0.378, 0.218);
  bowGrp.rotation.x = 0.12;
  mk(new THREE.SphereGeometry(0.030, 12, 10), bowRedMat, 0, 0, 0.012, 0, 0, 0, bowGrp);
  for (const sx of [-1, 1]) {
    const wing = mk(new THREE.SphereGeometry(0.056, 14, 12), bowRedMat, sx * 0.058, 0.008, 0.0, 0, sx * -0.25, sx * 0.18, bowGrp);
    wing.scale.set(1.22, 0.78, 0.48);
    const rib = mk(new THREE.CapsuleGeometry(0.014, 0.062, 6, 8), bowRedMat, sx * 0.032, -0.056, 0.006, 0.1, 0, sx * 0.34, bowGrp);
    rib.scale.set(1.1, 1.0, 0.45);
  }
  torsoGroup.add(bowGrp);

  // ==================== 4) 圆嘟嘟大头 + 鼓鼓肉脸颊 + 渐变淡粉腮红 + 黑亮玻璃豆豆眼 + 圣诞帽大绒球 ====================
  const headPivot = new THREE.Group();
  headPivot.name = 'teddy-head';
  headPivot.position.set(0, 0.43, 0.015);

  // 主头颅：放大 Q 萌圆嘟嘟头身比，下颊略宽软糯梨形
  const headMain = mk(new THREE.SphereGeometry(0.275, 28, 22), furMat, 0, 0.225, 0, 0, 0, 0, headPivot);
  headMain.scale.set(1.08, 0.97, 0.98);

  // 左右微鼓的肉肉小脸颊（自然融合头颊下部，拉出软萌幼态轮廓）
  for (const sx of [-1, 1]) {
    const cheek = mk(new THREE.SphereGeometry(0.145, 18, 14), furMat, sx * 0.155, 0.152, 0.095, 0, 0, 0, headPivot);
    cheek.scale.set(1.06, 0.86, 0.92);

    // 淡暖粉色渐变腮红（微贴脸颊外表面）
    const blush = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.088), blushMat);
    blush.position.set(sx * 0.172, 0.162, 0.214);
    blush.rotation.y = sx * 0.48;
    blush.rotation.x = 0.08;
    headPivot.add(blush);
  }

  // 两只圆润厚实的半圆小耳朵 + 浅焦糖色凹陷内耳
  for (const sx of [-1, 1]) {
    const ear = mk(new THREE.SphereGeometry(0.088, 18, 14), furMat, sx * 0.225, 0.415, -0.015, 0, 0, sx * -0.28, headPivot);
    ear.scale.set(1.02, 0.96, 0.56);
    const earIn = mk(new THREE.SphereGeometry(0.056, 14, 10), innerEarMat, sx * 0.222, 0.410, 0.024, 0, 0, sx * -0.28, headPivot);
    earIn.scale.set(1.0, 0.94, 0.30);
  }

  // 奶油色圆润小嘴套 + 棕色小巧倒三角绒布鼻 + 温柔上扬微笑缝线嘴角
  const muzzle = mk(new THREE.SphereGeometry(0.104, 20, 16), creamFurMat, 0, 0.152, 0.222, 0, 0, 0, headPivot);
  muzzle.scale.set(1.20, 0.86, 0.78);

  // 圆润倒三角绒布小鼻子（ExtrudeGeometry 带细腻倒角）
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.028, 0.014);
  noseShape.quadraticCurveTo(0, 0.024, 0.028, 0.014);
  noseShape.quadraticCurveTo(0.032, -0.002, 0.006, -0.020);
  noseShape.quadraticCurveTo(0, -0.025, -0.006, -0.020);
  noseShape.quadraticCurveTo(-0.032, -0.002, -0.028, 0.014);
  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 4,
  });
  noseGeo.center();
  mk(noseGeo, noseMat, 0, 0.184, 0.296, 0.06, 0, 0, headPivot);

  // 温柔上扬微笑缝线（中竖短线 + 左右优雅弯曲上扬的 w 形微笑）
  const midLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.166, 0.298),
    new THREE.Vector3(0, 0.136, 0.300),
  ]);
  mk(new THREE.TubeGeometry(midLipCurve, 6, 0.0046, 8, false), smileStitchMat, 0, 0, 0, 0, 0, 0, headPivot);
  for (const sx of [-1, 1]) {
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.136, 0.300),
      new THREE.Vector3(sx * 0.024, 0.123, 0.297),
      new THREE.Vector3(sx * 0.052, 0.138, 0.285),
    ]);
    mk(new THREE.TubeGeometry(smileCurve, 12, 0.0046, 8, false), smileStitchMat, 0, 0, 0, 0, 0, 0, headPivot);
  }

  // 又大又圆、自带双高光反光点的黑亮玻璃豆豆眼（严禁大白眼！）
  for (const sx of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(sx * 0.114, 0.236, 0.232);
    eyeGrp.rotation.y = sx * 0.26;
    eyeGrp.rotation.x = -0.05;

    const eyeball = mk(new THREE.SphereGeometry(0.036, 18, 16), glassEyeMat, 0, 0, 0, 0, 0, 0, eyeGrp);
    eyeball.scale.set(1.0, 1.08, 0.78);
    eyeball.castShadow = false;

    // 左上方大高光点 + 右下方星点副高光（让眼神水汪汪超治愈）
    const hiMain = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 8), eyeSpecMat);
    hiMain.position.set(-0.011, 0.013, 0.024);
    hiMain.scale.set(1.0, 1.0, 0.45);
    eyeGrp.add(hiMain);

    const hiSub = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 6), eyeSpecMat);
    hiSub.position.set(0.011, -0.012, 0.025);
    hiSub.scale.set(1.0, 1.0, 0.45);
    eyeGrp.add(hiSub);

    headPivot.add(eyeGrp);
  }

  // 温暖柔和面部正面补光（让焦糖绒毛、淡粉腮红、奶油嘴套与黑亮大眼在雪夜中立体治愈）
  const faceFillLight = new THREE.PointLight(0xffe6c4, 2.35, 3.0, 1.6);
  faceFillLight.position.set(0.04, 0.26, 0.68);
  headPivot.add(faceFillLight);

  // 歪戴圣诞针织帽：厚实蓬松纯白毛线帽檐 + 柔和弯曲圣诞红帽身 + 顶部超大蓬松白色毛线绒球！
  const hatGrp = new THREE.Group();
  hatGrp.position.set(-0.025, 0.415, -0.01);
  hatGrp.rotation.set(-0.06, 0.10, 0.24);

  // 蓬松白毛线翻边帽檐（圆环 + 几圈微错位小绒团增加毛茸茸厚度）
  const hatBrim = mk(new THREE.TorusGeometry(0.188, 0.052, 14, 28), fluffyWhiteMat, 0, 0.01, 0, Math.PI / 2, 0, 0, hatGrp);
  hatBrim.scale.set(1.04, 0.98, 0.92);

  // 微弯软垂圣诞红针织帽尖（沿自然曲线的变径帽身）
  const hatBody = mk(new THREE.ConeGeometry(0.185, 0.30, 22, 6), santaHatMat, -0.012, 0.16, -0.01, -0.08, 0, 0.14, hatGrp);
  hatBody.scale.set(1.0, 1.0, 0.95);
  const hatTip = mk(new THREE.ConeGeometry(0.082, 0.15, 16), santaHatMat, -0.072, 0.295, -0.026, -0.14, 0, 0.62, hatGrp);
  hatTip.scale.set(1.0, 1.0, 0.95);

  // 超大蓬松白色毛线大绒球（主体大球 + 6 颗叠层小绒簇营造真实毛球轮廓）
  const pomGrp = new THREE.Group();
  pomGrp.position.set(-0.132, 0.348, -0.036);
  mk(new THREE.SphereGeometry(0.074, 16, 14), fluffyWhiteMat, 0, 0, 0, 0, 0, 0, pomGrp);
  const pomOffsets = [
    [0.034, 0.022, 0.018], [-0.032, 0.020, 0.022], [0.012, 0.038, -0.020],
    [-0.024, -0.028, 0.026], [0.030, -0.020, -0.024], [0.0, 0.010, -0.038],
  ];
  for (const [px, py, pz] of pomOffsets) {
    mk(new THREE.SphereGeometry(0.044, 10, 8), fluffyWhiteMat, px, py, pz, 0, 0, 0, pomGrp);
  }
  hatGrp.add(pomGrp);
  headPivot.add(hatGrp);

  torsoGroup.add(headPivot);

  // ==================== 5) 右手（小熊自身右手 -X）：圆润小短手提着精致复古暖光铜小提灯 ====================
  const rightArmPivot = new THREE.Group();
  rightArmPivot.name = 'teddy-lantern-arm';
  rightArmPivot.position.set(-0.235, 0.325, 0.035);

  const rArm = mk(new THREE.CapsuleGeometry(0.072, 0.14, 10, 16), furMat, -0.042, -0.095, 0.035, -0.26, 0, -0.32, rightArmPivot);
  rArm.scale.set(1.0, 1.0, 0.96);
  const rPawPad = mk(new THREE.SphereGeometry(0.044, 12, 10), creamFurMat, -0.088, -0.195, 0.078, 0, 0, 0, rightArmPivot);
  rPawPad.scale.set(0.95, 0.9, 0.55);

  // 挂在右手里的精致复古迷你黄铜提灯（独立微摆枢轴）
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(-0.098, -0.225, 0.085);
  mk(new THREE.TorusGeometry(0.030, 0.005, 8, 16), brassMat, 0, -0.012, 0, 0, Math.PI / 2, 0, lanternPivot);
  mk(new THREE.ConeGeometry(0.068, 0.052, 14), brassMat, 0, -0.062, 0, 0, 0, 0, lanternPivot);
  const glassCyl = mk(new THREE.CylinderGeometry(0.044, 0.040, 0.112, 14), lanternGlassMat, 0, -0.140, 0, 0, 0, 0, lanternPivot);
  glassCyl.castShadow = false;
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + Math.PI / 4;
    mk(new THREE.CylinderGeometry(0.0042, 0.0042, 0.122, 6), brassMat, Math.cos(a) * 0.050, -0.140, Math.sin(a) * 0.050, 0, 0, 0, lanternPivot);
  }
  mk(new THREE.CylinderGeometry(0.058, 0.068, 0.028, 14), brassMat, 0, -0.210, 0, 0, 0, 0, lanternPivot);

  // 提灯柔和暖金光晕 Sprite + 小范围局部暖点光
  const glowTex = makeRadialCanvasTex([
    [0.0, 'rgba(255, 242, 192, 0.94)'],
    [0.34, 'rgba(255, 194, 96, 0.46)'],
    [1.0, 'rgba(255, 162, 64, 0.0)'],
  ]);
  const lanternGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd482,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lanternGlow = new THREE.Sprite(lanternGlowMat);
  lanternGlow.position.set(0, -0.14, 0);
  lanternGlow.scale.set(0.52, 0.52, 1);
  lanternPivot.add(lanternGlow);

  const lanternLight = new THREE.PointLight(0xffb658, 4.0, 5.0, 1.8);
  lanternLight.position.set(0, -0.14, 0.06);
  lanternPivot.add(lanternLight);

  rightArmPivot.add(lanternPivot);
  torsoGroup.add(rightArmPivot);

  // ==================== 6) 左手（小熊自身左手 +X）：圆墩墩独立招手小短手 ====================
  const leftArmPivot = new THREE.Group();
  leftArmPivot.name = 'teddy-wave-arm';
  leftArmPivot.position.set(0.235, 0.335, 0.03);
  const lArm = mk(new THREE.CapsuleGeometry(0.072, 0.14, 10, 16), furMat, 0.042, -0.095, 0.025, -0.12, 0, 0.30, leftArmPivot);
  lArm.scale.set(1.0, 1.0, 0.96);
  const lPawPad = mk(new THREE.SphereGeometry(0.045, 12, 10), creamFurMat, 0.088, -0.192, 0.064, 0, 0, 0, leftArmPivot);
  lPawPad.scale.set(0.95, 0.9, 0.52);
  torsoGroup.add(leftArmPivot);

  // ==================== 7) 接地柔和接触暗影 + 提灯地面暖光池（严密贴合木甲板 y = 0.006） ====================
  const shadowTex = makeRadialCanvasTex([
    [0.0, 'rgba(8, 5, 3, 0.72)'],
    [0.52, 'rgba(10, 6, 4, 0.32)'],
    [0.92, 'rgba(10, 6, 4, 0.0)'],
  ]);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.78),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.78 }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.006, 0.02);

  const groundPoolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xffbc66,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const groundPool = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.68), groundPoolMat);
  groundPool.rotation.x = -Math.PI / 2;
  groundPool.position.set(-0.28, 0.010, 0.16);

  // 整体缩放到约 1.24 m 软萌迎客公仔身高（含头顶超大蓬松白绒球）
  bearPivot.scale.setScalar(0.96);

  return {
    bearPivot,
    torsoGroup,
    headPivot,
    lanternArmPivot: rightArmPivot,
    waveArmPivot: leftArmPivot,
    lanternPivot,
    lanternGlow,
    lanternGlowMat,
    lanternLight,
    contactShadow,
    groundPool,
    groundPoolMat,
  };
}

export function createTeddyNPC({
  scene,
  position,
  onTreeMention,
  onToast,
  heroAssets = null,
}) {
  const root = new THREE.Group();
  root.name = 'npc-teddy-bear-3d';
  root.position.copy(position);
  scene.add(root);

  const rig3d = buildTeddy3DMesh();
  root.add(rig3d.contactShadow, rig3d.groundPool, rig3d.bearPivot);

  // Phase 3: 双容器高精 AI .glb 英雄槽位（保留独立暖光铜提灯、接地光池与呼吸/欢呼律动）
  const glbPivot = new THREE.Group();
  glbPivot.name = 'teddy-glb-hero';
  glbPivot.visible = false;
  const glbLanternHolder = new THREE.Group();
  glbLanternHolder.name = 'teddy-glb-lantern-holder';
  // 匹配 Round 5 新泰迪自然微张右手掌坐标（环扣贴靠右手外前缘、与熊腿保持 ~12cm 干净间隙）
  glbLanternHolder.position.set(-0.415, 0.372, 0.088);
  const glbLanternClone = rig3d.lanternPivot.clone(true);
  glbLanternClone.position.set(0, 0, 0);
  glbLanternClone.scale.setScalar(0.92);
  let glbLanternLight = null;
  let glbLanternGlow = null;
  glbLanternClone.traverse((o) => {
    if (o.isPointLight) glbLanternLight = o;
    if (o.isSprite) glbLanternGlow = o;
  });
  glbLanternHolder.add(glbLanternClone);
  glbPivot.add(glbLanternHolder);
  root.add(glbPivot);

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('teddy_npc', {
      proceduralGroup: rig3d.bearPivot,
      glbGroup: glbPivot,
    });
  }

  // 射线点击命中体（支持左键点击 3D 小熊或按 E 直接触发对话）
  const hitMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.38, 0.78, 6, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(0, 0.68, 0);
  hitMesh.userData.isTeddyNpc = true;
  root.add(hitMesh);

  /* ==================== 头顶气泡与多轮暖调剧情对话框 UI ==================== */
  const bubbleEl = document.getElementById('teddy-bubble');
  const dialogEl = document.getElementById('teddy-dialog');
  const portraitEl = document.getElementById('teddy-portrait');
  const textEl = document.getElementById('teddy-text');
  const tipEl = document.getElementById('teddy-tip');
  const optsEl = document.getElementById('teddy-options');
  const closeBtn = document.getElementById('teddy-close');

  let isNear = false;
  let dialogOpen = false;
  let currentMood = 'greet';
  let moodTimer = 0;
  let currentYaw = 0;
  let waveBlend = 0;
  const visitedOpts = new Set();
  const projVec = new THREE.Vector3();

  function triggerMood(mood) {
    currentMood = mood;
    moodTimer = 1.85;
    if (portraitEl) {
      portraitEl.classList.remove('mood-greet', 'mood-excited', 'mood-sway', 'mood-hug', 'mood-wave');
      void portraitEl.offsetWidth;
      portraitEl.classList.add(`mood-${mood}`);
    }
  }

  function getActiveOptions() {
    const storyData = window.__story?.getTeddyDialogData?.();
    if (storyData && Array.isArray(storyData.options) && storyData.options.length > 0) {
      return storyData.options;
    }
    return DIALOG_OPTIONS;
  }

  function renderOptions() {
    if (!optsEl) return;
    optsEl.innerHTML = '';
    const activeOpts = getActiveOptions();
    for (const opt of activeOpts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'teddy-opt-btn' + (visitedOpts.has(opt.id) ? ' is-visited' : '');
      btn.dataset.optId = opt.id;
      btn.innerHTML = `<span class="opt-mark">${visitedOpts.has(opt.id) ? '✓' : '▸'}</span><span>${opt.label}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectOption(opt.id);
      });
      optsEl.appendChild(btn);
    }
    const st = window.__story?.getState?.();
    if (st?.enabled && (st.phase === 'truth' || st.phase === 'ending')) {
      const endBtn = document.createElement('button');
      endBtn.type = 'button';
      endBtn.className = 'teddy-opt-btn';
      endBtn.dataset.optId = '__open_ending__';
      endBtn.innerHTML = `<span class="opt-mark">✦</span><span>翻开最后一页 · 亲手决定</span>`;
      endBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setDialogOpen(false);
        window.__story?.openEndingChoice?.({ source: 'teddy' });
      });
      optsEl.appendChild(endBtn);
    }
  }

  function selectOption(optId) {
    const activeOpts = getActiveOptions();
    const opt = activeOpts.find((o) => o.id === optId);
    if (!opt) return;
    visitedOpts.add(opt.id);
    window.__story?.markKeyPoint?.('teddy');
    if (textEl) {
      textEl.style.whiteSpace = 'pre-line';
      textEl.textContent = opt.reply;
    }
    if (tipEl) {
      tipEl.textContent = opt.tag || '';
      tipEl.classList.toggle('is-visible', !!opt.tag);
    }
    triggerMood(opt.mood || 'greet');
    playTeddyVoice(opt.mood || 'greet');
    renderOptions();

    if (opt.triggersTruth && window.__story?.triggerTruthReveal) {
      setDialogOpen(false);
      window.__story.triggerTruthReveal({ source: 'teddy', leadText: opt.reply });
      return;
    }
    if (opt.togglesLantern && window.__story?.toggleLantern) {
      window.__story.toggleLantern();
      renderOptions();
    }
    if ((opt.id === 'tree' || opt.id === 'valley') && typeof onTreeMention === 'function') {
      onTreeMention();
    } else if (opt.id === 'pinecone') {
      window.__story?.collectMemory?.('pinecone', '送给泰迪的雪谷松果');
      window.__story?.recordAttitude?.('joke', { trust: 1 });
      if (typeof onToast === 'function' && !window.__story?.isEnabled?.()) {
        onToast('🌰 你送给了守林小熊泰迪一颗松果！');
      }
    } else if (opt.id === 'book' && typeof onToast === 'function') {
      onToast('📖 线索已更新：木屋茶几上放着《初雪山谷的守灯人手记》');
    } else if (opt.id === 'telescope' && typeof onToast === 'function' && !window.__story?.isEnabled?.()) {
      onToast('🔭 线索已更新：用木屋窗边望远镜放大看夜空，会有圣诞老人向你招手！');
    }
  }

  function setDialogOpen(open) {
    const next = !!open;
    if (next === dialogOpen) return;
    dialogOpen = next;
    window.__teddyDialogOpen = next;
    if (dialogEl) {
      dialogEl.classList.toggle('is-visible', next);
      dialogEl.setAttribute('aria-hidden', next ? 'false' : 'true');
    }
    if (next) {
      window.__story?.markKeyPoint?.('teddy');
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      if (bubbleEl) bubbleEl.classList.remove('is-visible');
      const storyData = window.__story?.getTeddyDialogData?.();
      if (textEl) {
        textEl.style.whiteSpace = 'pre-line';
        textEl.textContent = storyData?.greeting || DIALOG_GREETING;
      }
      if (tipEl) {
        tipEl.textContent = storyData?.question
          ? `✦ ${storyData.question}`
          : '✨ 河心小岛 · 软萌守林小熊泰迪正晃着圆肚子向你挥手';
        tipEl.classList.add('is-visible');
      }
      renderOptions();
      triggerMood('greet');
      playTeddyVoice('greet');
    }
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setDialogOpen(false);
    });
  }
  if (dialogEl) {
    dialogEl.addEventListener('click', (e) => {
      if (e.target === dialogEl) setDialogOpen(false);
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && dialogOpen) {
      e.preventDefault();
      e.stopPropagation();
      setDialogOpen(false);
    }
  }, true);

  function update(dt, elapsed, player, camera, { indoor, ridgeActive, dayFactor }) {
    root.visible = !indoor;
    if (indoor) {
      if (dialogOpen) setDialogOpen(false);
      if (bubbleEl) bubbleEl.classList.remove('is-visible');
      isNear = false;
      return;
    }

    const dist = Math.hypot(player.x - root.position.x, player.z - root.position.z);
    isNear = dist < 2.25 && !ridgeActive;

    // 1) 玩家走近 (< 4.6m) 时圆滚滚转向玩家；远处温柔面向河心圣诞树入口方向
    const targetYaw = dist < 4.6
      ? Math.atan2(camera.position.x - root.position.x, camera.position.z - root.position.z)
      : Math.atan2(-root.position.x + 25, -root.position.z + 130);
    let diff = targetYaw - currentYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    currentYaw += diff * Math.min(1, dt * 4.8);
    root.rotation.y = currentYaw;

    // 2) 软萌可爱骨骼微动作：胖肚皮呼吸起伏、每隔几秒呆萌歪头、靠近时开心左右轻晃圆身体并高举小短手招手
    const wantWave = (isNear || dialogOpen || moodTimer > 0) ? 1.0 : 0.0;
    waveBlend += (wantWave - waveBlend) * Math.min(1, dt * 5.2);

    const breath = Math.sin(elapsed * 2.3);
    rig3d.torsoGroup.scale.set(1 + breath * 0.018, 1 + breath * 0.022, 1 + breath * 0.018);

    // 靠近时开心左右轻晃圆身体
    const happySway = Math.sin(elapsed * 3.4) * 0.085 * waveBlend + Math.sin(elapsed * 1.2) * 0.02;
    rig3d.torsoGroup.rotation.z = happySway;

    // 每隔 ~4.5 秒呆萌平滑歪一下小脑袋（带短暂停顿）
    const tiltCycle = Math.sin(elapsed * 0.72);
    const cuteTilt = Math.sign(tiltCycle) * Math.pow(Math.abs(tiltCycle), 3.0) * 0.16;
    let headTiltZ = cuteTilt - happySway * 0.45;
    let headNodX = Math.sin(elapsed * 1.6) * 0.045;
    let bounceY = Math.abs(Math.sin(elapsed * 3.4)) * 0.024 * waveBlend;

    if (moodTimer > 0) {
      moodTimer = Math.max(0, moodTimer - dt);
      const p = moodTimer / 1.85;
      if (currentMood === 'hug' || currentMood === 'excited') {
        bounceY += Math.abs(Math.sin(elapsed * 11.2)) * 0.095 * p;
        headTiltZ = Math.sin(elapsed * 6.8) * 0.16 * p;
      } else {
        headNodX = Math.sin(elapsed * 5.0) * 0.10 * p;
      }
    }
    rig3d.bearPivot.position.y = bounceY;
    rig3d.headPivot.rotation.set(headNodX, Math.sin(elapsed * 0.9) * 0.09, headTiltZ);

    // 右手（-X）轻晃精致暖光铜小提灯
    rig3d.lanternArmPivot.rotation.x = -0.10 + Math.sin(elapsed * 1.9) * 0.07;
    rig3d.lanternPivot.rotation.z = Math.sin(elapsed * 2.4 + 0.5) * 0.11;
    rig3d.lanternPivot.rotation.x = Math.cos(elapsed * 1.9) * 0.06;

    // 左手（+X）在走近或对话时开心高举小短手挥手招手！
    const waveOsc = Math.sin(elapsed * 7.8) * 0.34 * waveBlend;
    rig3d.waveArmPivot.rotation.z = 0.12 + waveBlend * 2.15 + waveOsc;
    rig3d.waveArmPivot.rotation.x = -0.08 - waveBlend * 0.22;

    // 3) 铜提灯暖光随昼夜与火焰柔和摇曳（同时驱动 GLB 英雄态呼吸弹跳与提灯微晃）
    const nightBoost = THREE.MathUtils.lerp(1.0, 0.34, dayFactor || 0);
    const flicker = 0.89 + Math.sin(elapsed * 5.2) * 0.07 + Math.cos(elapsed * 8.7) * 0.04;
    rig3d.lanternGlowMat.opacity = 0.82 * flicker * nightBoost;
    const gs = 0.50 + (flicker - 0.89) * 0.34;
    rig3d.lanternGlow.scale.set(gs, gs, 1);
    rig3d.lanternLight.intensity = 4.2 * flicker * nightBoost;
    rig3d.groundPoolMat.opacity = 0.36 * flicker * nightBoost;
    if (glbPivot.visible) {
      glbPivot.position.y = bounceY;
      glbPivot.scale.set(1 + breath * 0.015, 1 + breath * 0.022, 1 + breath * 0.015);
      glbPivot.rotation.set(headNodX * 0.35, Math.sin(elapsed * 0.9) * 0.05, happySway * 0.85 + cuteTilt * 0.25);
      glbLanternClone.rotation.z = Math.sin(elapsed * 2.4 + 0.5) * 0.12;
      glbLanternClone.rotation.x = Math.cos(elapsed * 1.9) * 0.07;
      if (glbLanternLight) glbLanternLight.intensity = 4.2 * flicker * nightBoost;
      if (glbLanternGlow) glbLanternGlow.scale.set(gs, gs, 1);
    }

    // 4) 头顶交互气泡投影（贴近帽顶大绒球上方且严格避开顶部气象 HUD 栏，绝不叠字也不挡脸）
    if (bubbleEl) {
      if (isNear && !dialogOpen) {
        projVec.set(root.position.x, root.position.y + 1.38, root.position.z);
        projVec.project(camera);
        const inFront = projVec.z >= -1 && projVec.z <= 1;
        if (inFront) {
          const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
          bubbleEl.style.left = `${Math.max(150, Math.min(window.innerWidth - 150, sx))}px`;
          bubbleEl.style.top = `${Math.max(92, Math.min(window.innerHeight - 130, sy))}px`;
          bubbleEl.classList.add('is-visible');
        } else {
          bubbleEl.classList.remove('is-visible');
        }
      } else {
        bubbleEl.classList.remove('is-visible');
      }
    }
  }

  function tryHandleKeyE() {
    if (dialogOpen) {
      setDialogOpen(false);
      return true;
    }
    if (isNear) {
      setDialogOpen(true);
      return true;
    }
    return false;
  }

  return {
    root,
    hitMesh,
    position: root.position,
    update,
    tryHandleKeyE,
    openDialog: () => setDialogOpen(true),
    closeDialog: () => setDialogOpen(false),
    triggerWaveGreeting: () => {
      currentMood = 'excited';
      moodTimer = 2.6;
      waveBlend = 1.0;
    },
    selectOption,
    isNear: () => isNear,
    isDialogOpen: () => dialogOpen,
    getState: () => ({
      pos: { x: +root.position.x.toFixed(2), y: +root.position.y.toFixed(2), z: +root.position.z.toFixed(2) },
      is3DModel: true,
      cutePlushStyle: true,
      isNear,
      dialogOpen,
      waveBlend: +waveBlend.toFixed(2),
      visited: [...visitedOpts],
      bubbleVisible: !!bubbleEl?.classList.contains('is-visible'),
    }),
  };
}
