import * as THREE from 'three';

/**
 * 候选 B：河心岛 3A 北欧圣诞许愿邮筒 & 圣诞明信片工作室 (`christmas_postbox.glb`)
 * - 替换河心岛原有简陋邮筒为精雕落漆深红铸铁圣诞邮筒（含暖光马车挂灯与松枝花环红结）
 * - 靠近按 E 或左键点击打开「圣诞明信片工作室」，实时抓拍当前 3D 雪谷画面合成复古圣诞明信片
 * - 点击「📮 投递并打开微信」：播放投信铃声与信封落入动画 + 本地保存高清 PNG 明信片 + 直接通过 `weixin://` 打开微信（仅打开微信，不自动发送任何消息）
 */

function playPostboxAudio(kind = 'post') {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__postboxAudioCtx) window.__postboxAudioCtx = new AC();
    const ctx = window.__postboxAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (kind === 'post') {
      // 1) 黄铜投信口轻叩金属“咔嗒”声
      const clack = ctx.createOscillator();
      const cg = ctx.createGain();
      clack.type = 'triangle';
      clack.frequency.setValueAtTime(320, now);
      clack.frequency.exponentialRampToValueAtTime(110, now + 0.08);
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.10, now + 0.01);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      clack.connect(cg);
      cg.connect(ctx.destination);
      clack.start(now);
      clack.stop(now + 0.12);

      // 2) 温暖圣诞邮铃四音和弦
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const t0 = now + 0.09 + idx * 0.075;
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.068, t0 + 0.016);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.58);
      });
    } else if (kind === 'shutter') {
      const len = Math.floor(ctx.sampleRate * 0.08);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      src.connect(hp);
      hp.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    }
  } catch (_) {}
}

/** 程序化北欧圣诞邮筒兜底（用于 procedural A/B 热切换） */
function buildProceduralPostbox(csm) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.86 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0x9b181b, roughness: 0.44, metalness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a844, roughness: 0.30, metalness: 0.88 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xedf4ff, roughness: 0.88 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffe6a6,
    emissive: 0xffa434,
    emissiveIntensity: 3.0,
    roughness: 0.25,
  });
  if (csm) {
    for (const m of [woodMat, redMat, brassMat, snowMat]) {
      try { csm.setupMaterial(m); } catch (_) {}
    }
  }
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.82, 0.15), woodMat);
  post.position.y = 0.41;
  post.castShadow = true;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.32), redMat);
  box.position.y = 1.10;
  box.castShadow = true;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 12, 1, false, 0, Math.PI), redMat);
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.position.y = 1.38;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.03), brassMat);
  slot.position.set(0, 1.28, 0.17);
  const snow = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.36), snowMat);
  snow.position.y = 1.54;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.09), glowMat);
  lamp.position.set(0.38, 1.14, 0);
  g.add(post, box, roof, slot, snow, lamp);
  return g;
}

/** 将抓拍到的 3D 场景画面合成复古北欧圣诞明信片 PNG（1200 x 800） */
function renderPostcardCanvas(targetCanvas, photoImg, { toText, msgText, fromText, dateStr }) {
  const W = 1200, H = 800;
  targetCanvas.width = W;
  targetCanvas.height = H;
  const ctx = targetCanvas.getContext('2d');

  // 1. 复古羊皮卡纸底色 + 细腻纹理噪点
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#f8f0df');
  bgGrad.addColorStop(1, '#ede0c6');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 红绿双色复古航空信封斜纹边框
  const stripeW = 24;
  ctx.save();
  for (let i = -H; i < W + H; i += stripeW * 2) {
    ctx.fillStyle = ((i / (stripeW * 2)) % 2 === 0) ? '#9e1f24' : '#1f5938';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW - 18, 16);
    ctx.lineTo(i - 18, 16);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(i, H);
    ctx.lineTo(i + stripeW, H);
    ctx.lineTo(i + stripeW + 18, H - 16);
    ctx.lineTo(i + 18, H - 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 内框烫金双线
  ctx.strokeStyle = '#c49844';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = 'rgba(196,152,68,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // 2. 左侧实时 3D 雪谷明信片风景照（680 x 540）
  const px = 58, py = 64, pw = 680, ph = 540;
  ctx.save();
  ctx.fillStyle = '#152236';
  ctx.shadowColor = 'rgba(28,18,8,0.22)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillRect(px - 8, py - 8, pw + 16, ph + 16);
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 8, py - 8, pw + 16, ph + 16);

  if (photoImg && photoImg.width > 0 && photoImg.height > 0) {
    // Cover-fit 裁剪
    const srcRatio = photoImg.width / photoImg.height;
    const dstRatio = pw / ph;
    let sx = 0, sy = 0, sw = photoImg.width, sh = photoImg.height;
    if (srcRatio > dstRatio) {
      sw = photoImg.height * dstRatio;
      sx = (photoImg.width - sw) * 0.5;
    } else {
      sh = photoImg.width / dstRatio;
      sy = (photoImg.height - sh) * 0.5;
    }
    ctx.drawImage(photoImg, sx, sy, sw, sh, px, py, pw, ph);
  } else {
    const sky = ctx.createLinearGradient(px, py, px, py + ph);
    sky.addColorStop(0, '#0e1d36');
    sky.addColorStop(0.55, '#1d3c5c');
    sky.addColorStop(1, '#d8e6f4');
    ctx.fillStyle = sky;
    ctx.fillRect(px, py, pw, ph);
  }

  // 照片底部复古手写题记
  ctx.fillStyle = '#5c4128';
  ctx.font = 'italic 24px Georgia, "Songti SC", serif';
  ctx.fillText('Greetings from First Snow Valley · 初雪山谷冬至纪念', px, py + ph + 54);
  ctx.fillStyle = '#8b6d4c';
  ctx.font = '18px Georgia, sans-serif';
  ctx.fillText(`POSTMARKED ${dateStr} · 68°N AURORA VALLEY`, px, py + ph + 86);

  // 3. 右侧复古明信片邮票、邮戳与书信区
  const rx = 776;
  // 分隔竖线
  ctx.strokeStyle = 'rgba(138,104,64,0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(758, 62);
  ctx.lineTo(758, H - 62);
  ctx.stroke();

  // 右上角圣诞邮票
  const sx0 = W - 168, sy0 = 62, sw0 = 108, sh0 = 126;
  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(sx0, sy0, sw0, sh0);
  ctx.strokeStyle = '#b48a42';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(sx0, sy0, sw0, sh0);
  ctx.setLineDash([]);
  ctx.fillStyle = '#8d191e';
  ctx.fillRect(sx0 + 10, sy0 + 10, sw0 - 20, sh0 - 20);
  ctx.fillStyle = '#f8dea0';
  ctx.font = 'bold 34px serif';
  ctx.textAlign = 'center';
  ctx.fillText('🎄', sx0 + sw0 * 0.5, sy0 + 66);
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText('NORTH POLE', sx0 + sw0 * 0.5, sy0 + 96);
  ctx.font = '11px Georgia, serif';
  ctx.fillText('25¢ XMAS', sx0 + sw0 * 0.5, sy0 + 112);

  // 圆形复古邮戳（跨过邮票左沿）
  ctx.save();
  ctx.translate(sx0 - 26, sy0 + 68);
  ctx.rotate(-0.18);
  ctx.strokeStyle = 'rgba(130,36,36,0.62)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(130,36,36,0.72)';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('SNOW VALLEY', 0, -10);
  ctx.fillText('MERRY XMAS', 0, 5);
  ctx.font = '10px Georgia, serif';
  ctx.fillText(dateStr, 0, 20);
  ctx.restore();

  // 书信文本区
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7d5b3a';
  ctx.font = 'bold 20px Georgia, "Microsoft YaHei", sans-serif';
  ctx.fillText('POSTCARD · 圣诞明信片', rx, 98);

  ctx.fillStyle = '#3b2414';
  ctx.font = 'bold 24px "Microsoft YaHei", Georgia, serif';
  ctx.fillText(`致：${(toText || '亲爱的朋友').trim()}`, rx, 232);

  // 复古书写横线
  ctx.strokeStyle = 'rgba(146,112,72,0.28)';
  ctx.lineWidth = 1.5;
  for (let l = 0; l < 7; l++) {
    const ly = 286 + l * 54;
    ctx.beginPath();
    ctx.moveTo(rx, ly);
    ctx.lineTo(W - 60, ly);
    ctx.stroke();
  }

  // 自动换行书写正文（每行最多 ~15 个中文字符宽）
  ctx.fillStyle = '#2d1c10';
  ctx.font = '23px "Microsoft YaHei", "PingFang SC", serif';
  const msg = (msgText || '愿初雪山谷的极光与暖灯，照亮你的整个圣诞冬夜！').trim();
  const maxW = W - 62 - rx;
  let line = '';
  let lineIdx = 0;
  for (const ch of msg) {
    if (ch === '\n') {
      ctx.fillText(line, rx, 276 + lineIdx * 54);
      line = '';
      lineIdx++;
      if (lineIdx >= 6) break;
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line.length > 0) {
      ctx.fillText(line, rx, 276 + lineIdx * 54);
      line = ch;
      lineIdx++;
      if (lineIdx >= 6) break;
    } else {
      line = test;
    }
  }
  if (line && lineIdx < 6) {
    ctx.fillText(line, rx, 276 + lineIdx * 54);
  }

  // 右下角署名
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5a3922';
  ctx.font = 'bold 22px "Microsoft YaHei", Georgia, serif';
  ctx.fillText(`—— ${(fromText || '初雪山谷旅人').trim()}`, W - 62, H - 84);
  ctx.textAlign = 'left';
}

export function createChristmasPostbox({
  scene,
  renderer,
  composer = null,
  heroAssets = null,
  csm = null,
  volumetricPass = null,
  position,
  yaw = 0,
  getPolaroidPhotos = null,
  onOpenPolaroid = null,
  onToast = null,
}) {
  const root = new THREE.Group();
  root.name = 'christmas-postbox-root';
  root.position.set(position.x, position.y, position.z);
  root.rotation.y = yaw;
  scene.add(root);

  const glbGroup = new THREE.Group();
  glbGroup.name = 'christmas-postbox-glb';
  const procGroup = new THREE.Group();
  procGroup.name = 'christmas-postbox-proc';
  root.add(glbGroup, procGroup);

  const mountPostboxGlb = (glbRoot) => {
    if (!glbRoot) return;
    glbGroup.clear();
    glbGroup.add(glbRoot.clone(true));
  };
  const slotRec = heroAssets?.getSlot?.('christmas_postbox') || null;
  const hasGlb = !!(slotRec && slotRec.loaded && slotRec.root);
  if (hasGlb) mountPostboxGlb(slotRec.root);
  procGroup.add(buildProceduralPostbox(csm));

  if (heroAssets && typeof heroAssets.bindSlot === 'function') {
    heroAssets.bindSlot('christmas_postbox', {
      proceduralGroup: procGroup,
      glbGroup,
      attachRoot: false,
      onLoaded: (r) => mountPostboxGlb(r),
    });
  } else {
    glbGroup.visible = hasGlb;
    procGroup.visible = !hasGlb;
  }

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.72, 0.85),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(0, 0.86, 0);
  hitMesh.name = 'christmas-postbox-hit';
  root.add(hitMesh);

  // 邮筒右侧暖光马车挂灯光源 + 体积光锥
  const lampLight = new THREE.PointLight(0xffac48, 3.8, 10.5, 1.55);
  lampLight.position.set(0.40, 1.15, 0.04);
  root.add(lampLight);

  if (volumetricPass && typeof volumetricPass.addOutdoorLightCone === 'function') {
    root.updateMatrixWorld(true);
    const lampWorld = new THREE.Vector3(0.40, 1.24, 0.04).applyMatrix4(root.matrixWorld);
    volumetricPass.addOutdoorLightCone({
      worldPos: lampWorld,
      height: 1.15,
      topRadius: 0.08,
      bottomRadius: 0.62,
      color: 0xffba64,
      intensity: 0.20,
      softRadius: 0.56,
    });
  }

  // 投信瞬间发光小信封动画网格（投入邮筒口）
  const envMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.012, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xfff3dc,
      emissive: 0xffc668,
      emissiveIntensity: 1.4,
      roughness: 0.6,
    }),
  );
  envMesh.visible = false;
  root.add(envMesh);
  let envAnimT = 1.0;

  // ── 圣诞明信片工作室 Modal UI ──
  let dialogOpen = false;
  let nearPostbox = false;
  let postedCount = 0;
  let wechatOpenCount = 0;
  let lastWechatUrl = null;
  let capturedPhotoImg = null;
  let photoSource = 'preset'; // 'preset' | 'live' | 'polaroid' | 'upload'
  let selectedPhotoId = null;
  let uploadedCount = 0;

  const DEFAULT_POSTBOX_PHOTO_URL = (typeof window !== 'undefined' && window.__FSV_PHOTO_ASSETS?.postboxDefault)
    ? window.__FSV_PHOTO_ASSETS.postboxDefault
    : './assets/photos/postbox_default.webp?v=20261223r38';

  function loadDefaultPostboxPhoto() {
    setPhotoFromDataUrl(DEFAULT_POSTBOX_PHOTO_URL, 'preset', 'default_snowpeak', '雪峰云海');
  }

  const isMobilePostbox = !!(
    typeof window !== 'undefined' && window.FirstSnowDevice
      ? window.FirstSnowDevice.isMobile
      : (typeof document !== 'undefined' && document.body?.classList?.contains('is-mobile-touch'))
  );

  const modalEl = document.createElement('div');
  modalEl.id = 'christmas-postbox-modal';
  modalEl.className = 'fsv-craft-overlay';
  modalEl.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:960', 'display:none', 'align-items:center', 'justify-content:center',
    'background:rgba(12,9,7,0.76)', 'padding:14px',
  ].join(';');
  const pbCardStyle = isMobilePostbox
    ? 'width:min(860px,95%);max-height:92%;overflow-y:auto;padding:18px 20px;border-radius:6px;background:linear-gradient(180deg,#231a14 0%,#17110d 100%);border:1px solid rgba(214,179,126,0.38);outline:1px solid rgba(214,179,126,0.14);outline-offset:-5px;box-shadow:0 24px 64px rgba(4,2,1,0.72),inset 0 1px 0 rgba(255,232,194,0.10);color:#f3e7d3;font-family:"Songti SC","STSong","Noto Serif SC",Georgia,serif;'
    : 'width:min(860px,95vw);max-height:92vh;overflow-y:auto;padding:22px 24px;border-radius:6px;background:linear-gradient(180deg,#231a14 0%,#17110d 100%);border:1px solid rgba(214,179,126,0.38);outline:1px solid rgba(214,179,126,0.14);outline-offset:-5px;box-shadow:0 24px 64px rgba(4,2,1,0.72),inset 0 1px 0 rgba(255,232,194,0.10);color:#f3e7d3;font-family:"Songti SC","STSong","Noto Serif SC",Georgia,serif;';
  modalEl.innerHTML = `
    <div class="fsv-craft-card" style="${pbCardStyle}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;padding-bottom:9px;border-bottom:1px solid rgba(214,179,126,0.22);">
        <div style="display:inline-flex;align-items:center;gap:9px;font-size:17px;font-weight:600;letter-spacing:0.12em;color:#f5e8d0;">
          <span style="width:7px;height:7px;border-radius:50%;background:#a83735;box-shadow:0 0 8px rgba(186,66,60,0.6);"></span>
          <span>初雪山谷 · 圣诞许愿邮筒明信片</span>
        </div>
        <button type="button" id="postbox-close-btn" aria-label="关闭明信片弹窗" style="background:none;border:1px solid rgba(214,179,126,0.26);border-radius:3px;color:rgba(242,226,200,0.82);font-size:15px;cursor:pointer;padding:3px 9px;line-height:1.2;">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:minmax(0,1.28fr) minmax(0,1fr);gap:18px;align-items:start;">
        <div>
          <canvas id="postbox-preview-canvas" width="1200" height="800" style="width:100%;height:auto;border-radius:4px;border:1px solid rgba(214,179,126,0.38);box-shadow:0 12px 30px rgba(4,2,1,0.52);display:block;"></canvas>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-top:9px;">
            <span id="postbox-source-badge" style="font-size:11.5px;color:rgba(226,208,180,0.76);letter-spacing:0.04em;">当前配图：雪谷实景 · 1200×800 明信片</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" id="postbox-upload-btn" style="padding:5px 11px;border-radius:3px;border:1px solid rgba(214,179,126,0.38);background:rgba(52,38,28,0.88);color:#efe2cb;font-size:12px;letter-spacing:0.06em;cursor:pointer;font-family:inherit;">上传本地照片</button>
              <button type="button" id="postbox-go-polaroid-btn" style="padding:5px 11px;border-radius:3px;border:1px solid rgba(214,179,126,0.34);background:rgba(42,30,22,0.84);color:#e6d5b8;font-size:12px;letter-spacing:0.06em;cursor:pointer;font-family:inherit;">自由拍立得</button>
              <button type="button" id="postbox-retake-btn" style="padding:5px 10px;border-radius:3px;border:1px solid rgba(214,179,126,0.28);background:rgba(36,26,19,0.78);color:#dfccb0;font-size:12px;letter-spacing:0.06em;cursor:pointer;font-family:inherit;">拍当前视角</button>
              <input type="file" id="postbox-upload-input" accept="image/*" style="display:none;" />
            </div>
          </div>
          <div style="margin-top:10px;padding:9px 11px;border-radius:4px;background:rgba(16,11,8,0.76);border:1px solid rgba(214,179,126,0.22);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <span style="font-size:12px;font-weight:600;color:#e6cfa9;letter-spacing:0.08em;">拍立得暂存相册（点击即可选作明信片配图）</span>
              <span id="postbox-stash-count" style="font-size:11px;color:rgba(224,204,174,0.72);">0 张</span>
            </div>
            <div id="postbox-stash-strip" style="display:flex;gap:8px;overflow-x:auto;padding-bottom:3px;min-height:58px;align-items:center;"></div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:11px;">
          <div>
            <label style="display:block;font-size:12px;color:rgba(226,204,172,0.86);letter-spacing:0.1em;margin-bottom:4px;">收件人</label>
            <input id="postbox-to-input" type="text" maxlength="16" value="亲爱的你"
              style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:3px;border:1px solid rgba(214,179,126,0.34);background:rgba(15,10,7,0.82);color:#f7ecda;font-size:13.5px;font-family:inherit;outline:none;" />
          </div>
          <div>
            <label style="display:block;font-size:12px;color:rgba(226,204,172,0.86);letter-spacing:0.1em;margin-bottom:4px;">圣诞祝福语</label>
            <textarea id="postbox-msg-input" rows="4" maxlength="86"
              style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:3px;border:1px solid rgba(214,179,126,0.34);background:rgba(15,10,7,0.82);color:#f7ecda;font-size:13.5px;font-family:inherit;line-height:1.58;resize:none;outline:none;">在初雪山谷的河心岛寄出一缕极光和炉火暖意，愿你这个冬天平安喜乐、圣诞快乐！</textarea>
          </div>
          <div>
            <label style="display:block;font-size:12px;color:rgba(226,204,172,0.86);letter-spacing:0.1em;margin-bottom:4px;">落款署名</label>
            <input id="postbox-from-input" type="text" maxlength="16" value="初雪山谷旅人"
              style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:3px;border:1px solid rgba(214,179,126,0.34);background:rgba(15,10,7,0.82);color:#f7ecda;font-size:13.5px;font-family:inherit;outline:none;" />
          </div>
          <div id="postbox-tip-box" style="font-size:11.5px;line-height:1.55;color:rgba(224,204,174,0.78);padding:7px 10px;border-radius:3px;background:rgba(214,179,126,0.06);border-left:2px solid rgba(168,55,53,0.55);">
            点击「寄出并打开微信」将保存高清明信片并为你唤起微信客户端，不会自动发送任何内容。
          </div>
          <div id="postbox-longpress-wrap" style="display:none;padding:8px;border-radius:4px;background:rgba(36,54,42,0.42);border:1px solid rgba(142,184,154,0.42);text-align:center;">
            <div style="font-size:11.5px;color:#d8eadc;margin-bottom:6px;">长按下方明信片即可直接「发送给朋友」或「保存图片」</div>
            <img id="postbox-longpress-img" alt="圣诞明信片（长按发微信）" style="width:100%;max-height:160px;object-fit:contain;border-radius:3px;display:block;margin:0 auto;-webkit-touch-callout:default;user-select:auto;" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:4px;">
            <button type="button" id="postbox-save-btn" style="padding:8px 14px;border-radius:3px;border:1px solid rgba(214,179,126,0.36);background:linear-gradient(180deg,rgba(48,34,24,0.92),rgba(30,21,15,0.94));color:#f1e3ca;font-size:12.5px;letter-spacing:0.08em;cursor:pointer;font-family:inherit;">保存明信片</button>
            <button type="button" id="postbox-share-btn" style="display:none;padding:8px 14px;border-radius:3px;border:1px solid rgba(214,179,126,0.44);background:rgba(46,60,78,0.88);color:#eef3f8;font-size:12.5px;letter-spacing:0.08em;font-weight:600;cursor:pointer;font-family:inherit;">直接分享发微信</button>
            <a id="postbox-wechat-btn" href="weixin://" target="_top" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none;padding:8px 16px;border-radius:3px;border:1px solid rgba(226,184,132,0.52);background:linear-gradient(180deg,#983236,#742024);color:#fdf2df;font-size:13px;font-weight:600;letter-spacing:0.1em;cursor:pointer;box-shadow:0 5px 16px rgba(14,5,3,0.46);font-family:inherit;">寄出并打开微信</a>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modalEl);

  const previewCanvas = modalEl.querySelector('#postbox-preview-canvas');
  const toInput = modalEl.querySelector('#postbox-to-input');
  const msgInput = modalEl.querySelector('#postbox-msg-input');
  const fromInput = modalEl.querySelector('#postbox-from-input');
  const closeBtn = modalEl.querySelector('#postbox-close-btn');
  const retakeBtn = modalEl.querySelector('#postbox-retake-btn');
  const uploadBtn = modalEl.querySelector('#postbox-upload-btn');
  const uploadInput = modalEl.querySelector('#postbox-upload-input');
  const goPolaroidBtn = modalEl.querySelector('#postbox-go-polaroid-btn');
  const sourceBadgeEl = modalEl.querySelector('#postbox-source-badge');
  const stashCountEl = modalEl.querySelector('#postbox-stash-count');
  const stashStripEl = modalEl.querySelector('#postbox-stash-strip');
  const saveBtn = modalEl.querySelector('#postbox-save-btn');
  const shareBtn = modalEl.querySelector('#postbox-share-btn');
  const wechatBtn = modalEl.querySelector('#postbox-wechat-btn');
  const tipBoxEl = modalEl.querySelector('#postbox-tip-box');
  const longpressWrapEl = modalEl.querySelector('#postbox-longpress-wrap');
  const longpressImgEl = modalEl.querySelector('#postbox-longpress-img');
  if (shareBtn && isMobilePostbox && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    shareBtn.style.display = 'inline-flex';
  }
  if (!isMobilePostbox) {
    if (saveBtn) saveBtn.textContent = '仅保存图片';
    if (wechatBtn) wechatBtn.textContent = '寄出并打开微信';
    if (tipBoxEl) tipBoxEl.textContent = '点击「寄出并打开微信」后将保存高清明信片并仅为你唤起微信客户端，不会自动发送任何内容。';
  }

  // 投递后顶部提供「请求打开微信」横/竖屏通用直达提示条（weixin:// + Android Intent 互为兜底，且附带保存键）
  const wechatJumpBar = document.createElement('div');
  wechatJumpBar.id = 'postbox-wechat-jump-bar';
  wechatJumpBar.style.cssText = [
    'position:fixed', 'left:50%', 'top:max(8px,env(safe-area-inset-top))', 'transform:translateX(-50%)',
    'z-index:62', 'display:none', 'align-items:center', 'gap:8px', 'flex-wrap:wrap', 'justify-content:center',
    'padding:7px 14px', 'border-radius:4px', 'max-width:calc(100% - 16px)',
    'background:rgba(24,17,13,0.95)', 'border:1px solid rgba(214,179,126,0.48)', 'color:#f2e4cc',
    'font-size:12px', 'font-family:"Songti SC","STSong","Noto Serif SC",Georgia,serif',
    'box-shadow:0 12px 32px rgba(4,2,1,0.62)',
  ].join(';');
  wechatJumpBar.innerHTML = `
    <span style="font-weight:600;color:#efe0c4;letter-spacing:0.08em;">请求打开微信</span>
    <a id="postbox-wechat-direct-link" href="weixin://" target="_top" style="padding:4px 11px;border-radius:3px;border:1px solid rgba(226,184,132,0.52);background:linear-gradient(180deg,#983236,#742024);color:#fdf2df;font-weight:600;text-decoration:none;letter-spacing:0.06em;">允许打开微信</a>
    <a id="postbox-wechat-intent-link" href="intent://#Intent;scheme=weixin;package=com.tencent.mm;end" target="_top" style="display:none;padding:4px 10px;border-radius:3px;background:rgba(52,38,28,0.88);border:1px solid rgba(214,179,126,0.38);color:#efe2cb;font-weight:600;text-decoration:none;">备用打开</a>
    <button type="button" id="postbox-bar-save-btn" style="padding:4px 10px;border-radius:3px;background:rgba(42,30,22,0.86);border:1px solid rgba(214,179,126,0.32);color:#e6d5b8;font-size:11.5px;cursor:pointer;font-family:inherit;">保存</button>
    <button type="button" id="postbox-wechat-bar-close" style="background:none;border:none;color:rgba(232,214,186,0.75);font-size:14px;cursor:pointer;padding:0 3px;">✕</button>
  `;
  document.body.appendChild(wechatJumpBar);
  let wechatBarTimer = null;
  wechatJumpBar.querySelector('#postbox-wechat-bar-close')?.addEventListener('click', () => {
    wechatJumpBar.style.display = 'none';
  });
  wechatJumpBar.querySelector('#postbox-bar-save-btn')?.addEventListener('click', () => {
    downloadPostcardPng();
    if (typeof onToast === 'function') onToast('💾 明信片已保存为高清图片！');
  });
  function showWeChatJumpBanner() {
    wechatJumpBar.style.display = 'flex';
    if (wechatBarTimer) clearTimeout(wechatBarTimer);
    wechatBarTimer = setTimeout(() => { wechatJumpBar.style.display = 'none'; }, 14000);
  }

  function setPhotoFromDataUrl(dataUrl, srcKind = 'polaroid', photoId = null, label = '') {
    if (!dataUrl || typeof dataUrl !== 'string') return;
    const img = new Image();
    img.onload = () => {
      capturedPhotoImg = img;
      photoSource = srcKind;
      selectedPhotoId = photoId;
      if (sourceBadgeEl) {
        const tag = srcKind === 'upload'
          ? `本地上传${label ? `（${label}）` : ''}`
          : (srcKind === 'polaroid'
            ? `拍立得暂存${label ? ` · ${label}` : ''}`
            : (srcKind === 'preset' ? `河心邮筒纪念照${label ? ` · ${label}` : ''}` : '邮筒现场视角'));
        sourceBadgeEl.textContent = `当前配图：${tag} · 1200×800 明信片`;
      }
      renderStashStrip();
      redrawPreview();
    };
    img.src = dataUrl;
  }

  function renderStashStrip() {
    if (!stashStripEl) return;
    const list = typeof getPolaroidPhotos === 'function' ? (getPolaroidPhotos() || []) : [];
    if (stashCountEl) stashCountEl.textContent = `${list.length + 1} 张`;
    stashStripEl.innerHTML = '';

    // 永远首位保留内置雪峰云海纪念照，方便随时切回
    {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      const isSel = photoSource === 'preset';
      pBtn.style.cssText = [
        'flex:0 0 auto', 'padding:2px', 'border-radius:8px', 'cursor:pointer', 'background:rgba(255,255,255,0.06)',
        `border:2px solid ${isSel ? '#ffd26a' : 'rgba(255,220,162,0.28)'}`,
        isSel ? 'box-shadow:0 0 10px rgba(255,210,106,0.52)' : '',
      ].join(';');
      pBtn.title = '雪峰云海（邮筒默认纪念照）';
      const pThumb = document.createElement('img');
      pThumb.src = DEFAULT_POSTBOX_PHOTO_URL;
      pThumb.alt = '雪峰云海纪念照';
      pThumb.style.cssText = 'width:76px;height:50px;object-fit:cover;border-radius:5px;display:block;';
      pBtn.appendChild(pThumb);
      pBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        loadDefaultPostboxPhoto();
      });
      stashStripEl.appendChild(pBtn);
    }

    if (list.length === 0) {
      const tip = document.createElement('div');
      tip.style.cssText = 'font-size:11.5px;color:rgba(255,232,196,0.68);line-height:1.45;';
      tip.textContent = '已默认载入「雪峰云海」纪念照；也可点击「自由拍立得」或「上传本地照片」换图。';
      stashStripEl.appendChild(tip);
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSel = photoSource === 'polaroid' && selectedPhotoId === item.id;
      btn.style.cssText = [
        'flex:0 0 auto', 'padding:2px', 'border-radius:8px', 'cursor:pointer', 'background:rgba(255,255,255,0.06)',
        `border:2px solid ${isSel ? '#ffd26a' : 'rgba(255,220,162,0.22)'}`,
        isSel ? 'box-shadow:0 0 10px rgba(255,210,106,0.52)' : '',
      ].join(';');
      btn.title = `${item.title || '拍立得照片'} (${item.date || ''})`;
      const thumb = document.createElement('img');
      thumb.src = item.rawUrl || item.polaroidUrl;
      thumb.alt = item.title || '拍立得暂存图';
      thumb.style.cssText = 'width:76px;height:50px;object-fit:cover;border-radius:5px;display:block;';
      btn.appendChild(thumb);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setPhotoFromDataUrl(item.rawUrl || item.polaroidUrl, 'polaroid', item.id, item.title);
      });
      stashStripEl.appendChild(btn);
    }
  }

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }

  function redrawPreview() {
    renderPostcardCanvas(previewCanvas, capturedPhotoImg, {
      toText: toInput?.value,
      msgText: msgInput?.value,
      fromText: fromInput?.value,
      dateStr: getTodayStr(),
    });
  }

  function captureSceneSnapshot() {
    try {
      // 强制渲染一帧最新 WebGL 缓冲，确保 toDataURL 不为黑屏
      if (composer && typeof composer.render === 'function') {
        composer.render();
      }
      const dataUrl = renderer?.domElement?.toDataURL?.('image/jpeg', 0.90);
      if (dataUrl && dataUrl.length > 100) {
        setPhotoFromDataUrl(dataUrl, 'live', null, '');
      } else {
        redrawPreview();
      }
    } catch (_) {
      redrawPreview();
    }
  }

  function dataUrlToBlobSync(dataUrl) {
    const parts = dataUrl.split(',');
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/png';
    const bin = atob(parts[1]);
    const len = bin.length;
    const u8 = new Uint8Array(len);
    for (let i = 0; i < len; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: mime });
  }

  function downloadPostcardPng() {
    redrawPreview();
    try {
      const dataUrl = previewCanvas.toDataURL('image/png');
      const blob = dataUrlToBlobSync(dataUrl);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `初雪山谷-圣诞明信片-${Date.now().toString().slice(-4)}.png`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(blobUrl); }, 1500);
      return dataUrl;
    } catch (_) {
      return null;
    }
  }

  const postboxUA = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const isWeChatInApp = /MicroMessenger/i.test(postboxUA);
  const isAndroidUA = /Android/i.test(postboxUA);
  const isDomesticMobileBrowser = /MQQBrowser|QQBrowser|UCBrowser|Quark|HuaweiBrowser|MiuiBrowser|HeyTapBrowser|VivoBrowser/i.test(postboxUA);
  const WECHAT_SCHEME = 'weixin://';
  const WECHAT_ANDROID_INTENT = 'intent://#Intent;scheme=weixin;package=com.tencent.mm;end';
  // Chrome/Edge Android 下 intent:// 是官方最稳直启协议；iOS / QQ浏览器 / 国产浏览器原生 <a href="weixin://"> 放行率最高
  const primaryWeChatHref = (isAndroidUA && !isDomesticMobileBrowser) ? WECHAT_ANDROID_INTENT : WECHAT_SCHEME;
  const fallbackWeChatHref = (primaryWeChatHref === WECHAT_ANDROID_INTENT) ? WECHAT_SCHEME : WECHAT_ANDROID_INTENT;

  if (wechatBtn) {
    if (isWeChatInApp) {
      wechatBtn.textContent = '🖼️ 生成长按转发图';
      wechatBtn.setAttribute('href', '#');
      if (tipBoxEl) tipBoxEl.textContent = '当前已在微信内：点「🖼️ 生成长按转发图」后长按明信片即可直接发给微信好友或保存到相册。';
    } else {
      wechatBtn.setAttribute('href', primaryWeChatHref);
    }
  }
  const directWechatLink = wechatJumpBar.querySelector('#postbox-wechat-direct-link');
  const intentWechatLink = wechatJumpBar.querySelector('#postbox-wechat-intent-link');
  if (directWechatLink) {
    directWechatLink.setAttribute('href', WECHAT_SCHEME);
  }
  if (intentWechatLink && isAndroidUA) {
    intentWechatLink.style.display = 'inline-flex';
    intentWechatLink.setAttribute('href', WECHAT_ANDROID_INTENT);
  }

  function tryCopyPostcardToClipboard() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.write && typeof ClipboardItem === 'function') {
        const dataUrl = previewCanvas.toDataURL('image/png');
        const blob = dataUrlToBlobSync(dataUrl);
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {});
      }
    } catch (_) {}
  }

  function showLongpressPostcardPreview() {
    redrawPreview();
    try {
      const dataUrl = previewCanvas.toDataURL('image/png');
      if (longpressImgEl) longpressImgEl.src = dataUrl;
      if (longpressWrapEl) longpressWrapEl.style.display = 'block';
    } catch (_) {}
  }

  let pendingCloseOnLeave = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pendingCloseOnLeave) {
      pendingCloseOnLeave = false;
      setDialogOpen(false);
    }
  });

  function exitNativeFullscreenForExternalApp() {
    // 关键修复：Android / QQ 浏览器在 HTML5 全屏态（document.fullscreenElement）下会静默屏蔽「请求打开微信」系统弹窗！
    // 退出原生全屏后（虚拟横屏 / 物理横屏仍保持横屏不变），横屏下也能 100% 正常弹出系统「请求打开微信」确认框
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        return true;
      }
      if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
        return true;
      }
    } catch (_) {}
    return false;
  }

  /** 切换到本地微信客户端：原生 <a> 直达，若当前处于原生全屏则先退出全屏放行系统「请求打开微信」弹窗 */
  function openWeChatAppOnly({ fromNativeAnchor = false } = {}) {
    const schemeUrl = primaryWeChatHref;
    wechatOpenCount += 1;
    lastWechatUrl = schemeUrl;
    if (typeof window.__onWeChatOpenAttempt === 'function') {
      window.__onWeChatOpenAttempt(schemeUrl);
      return schemeUrl;
    }
    if (isWeChatInApp) return schemeUrl;
    const wasFs = exitNativeFullscreenForExternalApp();
    if (fromNativeAnchor) {
      // 若点击瞬间刚退出全屏，延迟 180ms 再补发一次深链，确保浏览器退出全屏后顺利弹出「请求打开微信」提示
      if (wasFs) {
        setTimeout(() => {
          if (!document.hidden) {
            try { window.location.href = schemeUrl; } catch (_) {}
          }
        }, 180);
      }
      return schemeUrl;
    }
    const launch = () => {
      try {
        window.location.href = schemeUrl;
      } catch (_) {
        try { window.location.href = fallbackWeChatHref; } catch (__) {}
      }
    };
    if (wasFs) setTimeout(launch, 160);
    else launch();
    return schemeUrl;
  }

  function postAndOpenWeChat({ silent = false, fromNativeAnchor = false } = {}) {
    postedCount += 1;
    envAnimT = 0.0;
    envMesh.visible = true;
    if (!silent) playPostboxAudio('post');
    if (!isMobilePostbox) {
      // 电脑端恢复修改前原版逻辑：保存高清明信片 + 唤起微信客户端 + 关闭弹窗
      downloadPostcardPng();
      openWeChatAppOnly({ fromNativeAnchor });
      setDialogOpen(false);
      if (!silent && typeof onToast === 'function') {
        onToast('📮 明信片已保存，正在为你打开微信客户端（需手动选择好友发送）！');
      }
      return { postedCount, wechatUrl: lastWechatUrl };
    }
    if (isWeChatInApp) {
      showLongpressPostcardPreview();
      if (!silent && typeof onToast === 'function') {
        onToast('💬 已生成明信片！长按下方图片即可直接「发送给朋友」或保存');
      }
      return { postedCount, wechatUrl: lastWechatUrl };
    }
    // 仅做轻量非导航操作（复制图片到剪贴板），绝不触发同步下载或立即隐藏正在跳转的 <a>！
    tryCopyPostcardToClipboard();
    pendingCloseOnLeave = true;
    openWeChatAppOnly({ fromNativeAnchor });
    if (!silent) {
      showWeChatJumpBanner();
      if (typeof onToast === 'function') {
        onToast('💬 正在拉起微信（若系统弹窗询问请点「允许」；如被拦截可点顶部「备用切微信」或「保存图片」）');
      }
    }
    setTimeout(() => {
      if (!pendingCloseOnLeave) return;
      pendingCloseOnLeave = false;
      if (!document.hidden && dialogOpen) {
        showLongpressPostcardPreview();
      }
    }, 1800);
    return { postedCount, wechatUrl: lastWechatUrl };
  }

  async function sharePostcardNative() {
    redrawPreview();
    try {
      const dataUrl = previewCanvas.toDataURL('image/png');
      const blob = dataUrlToBlobSync(dataUrl);
      const file = new File([blob], '初雪山谷-圣诞明信片.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: '初雪山谷 · 圣诞明信片',
          text: (msgInput?.value || '圣诞快乐！').trim(),
          files: [file],
        });
        postedCount += 1;
        envAnimT = 0.0;
        envMesh.visible = true;
        setDialogOpen(false);
        playPostboxAudio('post');
        return true;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
    }
    postAndOpenWeChat();
    return false;
  }

  function setDialogOpen(open, opts = {}) {
    const next = !!open;
    if (next === dialogOpen && !opts?.photoDataUrl) return;
    dialogOpen = next;
    window.__postboxDialogOpen = dialogOpen;
    modalEl.style.display = dialogOpen ? 'flex' : 'none';
    if (dialogOpen) {
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      // 手机横屏全屏打开邮筒时，预先退出原生全屏（保持横屏视觉不变），确保后续点击「打开微信」立即弹出浏览器原生「请求打开微信」提示！
      if (document.body.classList.contains('is-mobile-touch')) {
        exitNativeFullscreenForExternalApp();
      }
      renderStashStrip();
      const stashList = typeof getPolaroidPhotos === 'function' ? (getPolaroidPhotos() || []) : [];
      if (opts?.photoDataUrl) {
        const hit = stashList.find((x) => x.rawUrl === opts.photoDataUrl || x.polaroidUrl === opts.photoDataUrl);
        setPhotoFromDataUrl(opts.photoDataUrl, hit ? 'polaroid' : (opts.source || 'polaroid'), hit?.id || null, hit?.title || '刚拍的拍立得');
      } else if (!capturedPhotoImg) {
        // 默认直接载入内置雪峰云海实拍纪念照（若后续有拍立得可在下方相册条一键切换）
        loadDefaultPostboxPhoto();
      } else {
        redrawPreview();
      }
      if (window.__story?.isEnabled?.()) {
        window.__story.trigger('mailbox_open', { keyPoint: 'mailbox' });
      }
    } else {
      window.__fsvReleaseOverlayInteraction?.();
    }
  }

  toInput?.addEventListener('input', redrawPreview);
  msgInput?.addEventListener('input', redrawPreview);
  fromInput?.addEventListener('input', redrawPreview);
  closeBtn?.addEventListener('click', () => setDialogOpen(false));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) setDialogOpen(false); });
  uploadBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    uploadInput?.click();
  });
  uploadInput?.addEventListener('change', (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        uploadedCount += 1;
        setPhotoFromDataUrl(reader.result, 'upload', null, file.name.slice(0, 14));
        if (typeof onToast === 'function') onToast('🖼️ 已将本地照片载入圣诞明信片！');
      }
    };
    reader.readAsDataURL(file);
    uploadInput.value = '';
  });
  goPolaroidBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setDialogOpen(false);
    if (typeof onOpenPolaroid === 'function') {
      onOpenPolaroid();
    }
  });
  window.addEventListener('fsv-polaroid-stash-updated', () => {
    if (dialogOpen) renderStashStrip();
  });
  retakeBtn?.addEventListener('click', () => {
    playPostboxAudio('shutter');
    const prev = modalEl.style.display;
    modalEl.style.display = 'none';
    requestAnimationFrame(() => {
      captureSceneSnapshot();
      modalEl.style.display = prev;
    });
  });
  saveBtn?.addEventListener('click', () => {
    downloadPostcardPng();
    playPostboxAudio('post');
    postedCount += 1;
    envAnimT = 0.0;
    envMesh.visible = true;
    setDialogOpen(false);
    const fb = '💾 圣诞明信片已保存为高清图片，并投入了河心岛圣诞邮筒！';
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('mailbox_send', { keyPoint: 'mailbox', fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
  });
  shareBtn?.addEventListener('click', () => { sharePostcardNative(); });
  wechatBtn?.addEventListener('click', (e) => {
    if (isWeChatInApp || typeof window.__onWeChatOpenAttempt === 'function') {
      e.preventDefault();
    }
    postAndOpenWeChat({ fromNativeAnchor: !isWeChatInApp && typeof window.__onWeChatOpenAttempt !== 'function' });
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && dialogOpen) {
      e.preventDefault();
      e.stopPropagation();
      setDialogOpen(false);
    }
  }, true);

  function update(dt, elapsed, { playerPos, indoor = false, ridgeActive = false } = {}) {
    const dtC = Math.min(dt, 0.05);
    lampLight.intensity = 3.5 + 0.48 * Math.sin(elapsed * 5.2 + 0.8) + 0.22 * Math.sin(elapsed * 11.4);

    if (indoor) {
      nearPostbox = false;
      if (dialogOpen) setDialogOpen(false);
      return;
    }

    nearPostbox = !!(playerPos && !ridgeActive && Math.hypot(playerPos.x - position.x, playerPos.z - position.z) < 2.65);

    // 投递信封滑入邮筒槽口动画
    if (envAnimT < 1.0) {
      envAnimT = Math.min(1.0, envAnimT + dtC * 1.45);
      const ease = 1 - Math.pow(1 - envAnimT, 3);
      envMesh.position.set(0, 1.32 + Math.sin(envAnimT * Math.PI) * 0.06, 0.42 - ease * 0.34);
      envMesh.rotation.x = -0.18 + ease * 0.25;
      if (envAnimT >= 1.0) envMesh.visible = false;
    }
  }

  return {
    root,
    hitMesh,
    position: root.position,
    openDialog: (opts) => setDialogOpen(true, opts),
    closeDialog: () => setDialogOpen(false),
    setPhotoFromDataUrl,
    isDialogOpen: () => dialogOpen,
    isNear: () => nearPostbox,
    postAndOpenWeChat,
    getPreviewDataUrl: () => {
      redrawPreview();
      return previewCanvas.toDataURL('image/png');
    },
    tryHandleKeyE: () => {
      if (dialogOpen) return true;
      if (nearPostbox) {
        setDialogOpen(true);
        return true;
      }
      return false;
    },
    update,
    getState: () => ({
      pos: [+position.x.toFixed(2), +position.y.toFixed(2), +position.z.toFixed(2)],
      hasGlb,
      nearPostbox,
      dialogOpen,
      postedCount,
      wechatOpenCount,
      lastWechatUrl,
      photoSource,
      selectedPhotoId,
      uploadedCount,
      stashedCount: typeof getPolaroidPhotos === 'function' ? (getPolaroidPhotos()?.length || 0) : 0,
    }),
  };
}
