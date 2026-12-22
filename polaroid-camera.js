/**
 * 胶片拍立得自由构图相机模式 (`polaroid-camera.js`)
 * - 室内外随时按 K 键进入复古拍立得取景器（三分构图线 + 曝光刻度 + 日期水印）
 * - 点击快门 / 按空格键拍下当前 3D 实时画面，自动冲洗生成经典白边拍立得相纸（带日期与手写题记）
 * - 支持一键：
 *   1. 🎄 挂上河心星云圣诞树（直接调用 `islandTree.addPhotoFromDataUrl` 飞上浮空相框）
 *   2. 🏠 钉在木屋墙面地图旁（实时贴上木屋室内墙面拍立得展板）
 *   3. 💾 保存高清拍立得 PNG 至本地
 */

function playShutterSound() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window.__polaroidAudioCtx) window.__polaroidAudioCtx = new AC();
    const ctx = window.__polaroidAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // 机械快门“咔嚓” + 胶片吐纸电机轻声
    const len = Math.floor(ctx.sampleRate * 0.065);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(hp);
    hp.connect(g);
    g.connect(ctx.destination);
    src.start(now);

    const whirr = ctx.createOscillator();
    const wg = ctx.createGain();
    whirr.type = 'sawtooth';
    whirr.frequency.setValueAtTime(220, now + 0.08);
    whirr.frequency.linearRampToValueAtTime(290, now + 0.42);
    wg.gain.setValueAtTime(0.001, now + 0.08);
    wg.gain.linearRampToValueAtTime(0.025, now + 0.14);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    whirr.connect(wg);
    wg.connect(ctx.destination);
    whirr.start(now + 0.08);
    whirr.stop(now + 0.48);
  } catch (_) {}
}

export function createPolaroidCamera({
  renderer,
  composer = null,
  onHangToTree = null,
  onPinToCabinWall = null,
  onSendToPostbox = null,
  onToast = null,
}) {
  let active = false;
  let lastDataUrl = null;
  let lastRawUrl = null;
  let shotCount = 0;
  let hungCount = 0;
  let pinnedCount = 0;

  // 拍立得照片暂存库（自动暂存最近 16 张，支持随时去圣诞邮筒挑图寄出，并持久化到 localStorage）
  const STASH_KEY = 'fsv_polaroid_stash_v1';
  const MAX_STASH = 16;
  let savedPhotos = [];
  try {
    const raw = window.localStorage?.getItem(STASH_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        savedPhotos = arr.filter((x) => x && typeof x.rawUrl === 'string' && x.rawUrl.startsWith('data:image/')).slice(0, MAX_STASH);
      }
    }
  } catch (_) {}

  function persistStash() {
    try {
      // 优先完整保存；若 localStorage 接近上限则逐条截断最旧照片确保不丢最新照片
      let list = savedPhotos.slice(0, MAX_STASH);
      while (list.length > 0) {
        try {
          window.localStorage?.setItem(STASH_KEY, JSON.stringify(list));
          break;
        } catch (_) {
          list = list.slice(0, list.length - 1);
        }
      }
    } catch (_) {}
  }

  function stashPhoto(rawUrl, polaroidUrl, title) {
    const item = {
      id: `pol_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      rawUrl,
      polaroidUrl,
      title: title || `初雪山谷留念 #${shotCount}`,
      date: getDateStamp(),
      createdAt: Date.now(),
    };
    savedPhotos.unshift(item);
    if (savedPhotos.length > MAX_STASH) savedPhotos.length = MAX_STASH;
    persistStash();
    window.dispatchEvent(new CustomEvent('fsv-polaroid-stash-updated', { detail: { count: savedPhotos.length } }));
    return item;
  }

  // 1) 取景器 HUD 覆盖层（pointer-events:none，允许自由移动视角构图，底部控制条可点击）
  const vfEl = document.createElement('div');
  vfEl.id = 'polaroid-viewfinder';
  vfEl.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:44', 'display:none', 'pointer-events:none',
    'box-shadow:inset 0 0 0 26px rgba(8,10,14,0.58)',
  ].join(';');
  vfEl.innerHTML = `
    <div style="position:absolute;inset:34px;border:1.5px solid rgba(255,244,218,0.55);border-radius:10px;">
      <div style="position:absolute;left:33.3%;top:0;bottom:0;width:1px;background:rgba(255,244,218,0.20);"></div>
      <div style="position:absolute;left:66.6%;top:0;bottom:0;width:1px;background:rgba(255,244,218,0.20);"></div>
      <div style="position:absolute;top:33.3%;left:0;right:0;height:1px;background:rgba(255,244,218,0.20);"></div>
      <div style="position:absolute;top:66.6%;left:0;right:0;height:1px;background:rgba(255,244,218,0.20);"></div>
      <div style="position:absolute;top:14px;left:18px;font:600 12px/1.4 monospace;color:#ffecc8;text-shadow:0 1px 4px rgba(0,0,0,0.8);">POLAROID 600 · ISO 400 · FIRST SNOW VALLEY</div>
      <div id="polaroid-date-hud" style="position:absolute;top:14px;right:18px;font:600 12px/1.4 monospace;color:#ffb464;text-shadow:0 1px 4px rgba(0,0,0,0.8);"></div>
    </div>
    <div style="position:absolute;left:50%;bottom:44px;transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:12px;padding:10px 18px;border-radius:999px;background:rgba(14,18,28,0.84);backdrop-filter:blur(8px);border:1px solid rgba(255,220,162,0.42);">
      <button type="button" id="polaroid-shoot-btn" style="padding:8px 18px;border-radius:999px;border:1px solid rgba(255,226,160,0.8);background:linear-gradient(135deg,#c2242c,#e08b26);color:#fff;font-size:13.5px;font-weight:700;cursor:pointer;">📸 按下快门（Space）</button>
      <button type="button" id="polaroid-exit-btn" style="padding:8px 14px;border-radius:999px;border:1px solid rgba(255,255,255,0.24);background:rgba(255,255,255,0.10);color:#eef4fc;font-size:13px;cursor:pointer;">退出相机（Esc / K）</button>
    </div>
  `;
  document.body.appendChild(vfEl);

  // 2) 冲洗预览弹窗（带经典白边拍立得相纸预览 + 挂树/钉墙/保存按钮）
  const previewModal = document.createElement('div');
  previewModal.id = 'polaroid-result-modal';
  previewModal.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:47', 'display:none', 'align-items:center', 'justify-content:center',
    'background:rgba(6,10,18,0.66)', 'backdrop-filter:blur(8px)', 'padding:16px',
  ].join(';');
  const isMobPol = !!(typeof window !== 'undefined' && window.FirstSnowDevice?.isMobile);
  previewModal.innerHTML = isMobPol
    ? `
    <div style="width:min(420px,92%);max-height:92%;overflow-y:auto;padding:12px 14px;border-radius:18px;background:linear-gradient(155deg,rgba(28,18,16,0.96),rgba(14,20,34,0.96));border:1px solid rgba(245,198,118,0.45);box-shadow:0 24px 64px rgba(0,0,0,0.62);color:#fff2dc;font-family:inherit;display:flex;flex-direction:column;align-items:center;gap:8px;">
      <div style="width:100%;display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:14.5px;font-weight:700;">📷 胶片拍立得已冲洗完成</span>
        <button type="button" id="polaroid-res-close" style="background:none;border:none;color:rgba(255,240,214,0.75);font-size:18px;cursor:pointer;">✕</button>
      </div>
      <img id="polaroid-res-img" alt="拍立得合影" style="width:auto;max-width:78%;max-height:148px;object-fit:contain;border-radius:6px;box-shadow:0 12px 32px rgba(0,0,0,0.52);display:block;" />
      <div style="width:100%;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button type="button" id="polaroid-hang-tree" style="padding:7px 8px;border-radius:10px;border:1px solid rgba(255,212,130,0.7);background:linear-gradient(135deg,#b82028,#d98a2b);color:#fff;font-size:12px;font-weight:600;cursor:pointer;">🎄 挂上圣诞树</button>
        <button type="button" id="polaroid-pin-wall" style="padding:7px 8px;border-radius:10px;border:1px solid rgba(154,210,255,0.55);background:rgba(70,136,214,0.28);color:#eef6ff;font-size:12px;font-weight:600;cursor:pointer;">🏠 钉上木屋墙面</button>
      </div>
      <button type="button" id="polaroid-send-postbox" style="width:100%;padding:7px 10px;border-radius:10px;border:1px solid rgba(118,236,158,0.65);background:linear-gradient(135deg,#07a855,#18b86a);color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(7,168,85,0.34);">📮 已暂存至相册 · 立即用这张寄明信片</button>
      <div style="width:100%;display:flex;gap:6px;justify-content:space-between;">
        <button type="button" id="polaroid-retake" style="flex:1;padding:6px 8px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:12px;cursor:pointer;">🔄 重新构图</button>
        <button type="button" id="polaroid-download" style="flex:1;padding:6px 8px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:12px;cursor:pointer;">💾 保存本地</button>
      </div>
    </div>
  `
    : `
    <div style="width:min(420px,92vw);padding:18px 20px;border-radius:20px;background:linear-gradient(155deg,rgba(28,18,16,0.96),rgba(14,20,34,0.96));border:1px solid rgba(245,198,118,0.45);box-shadow:0 24px 64px rgba(0,0,0,0.62);color:#fff2dc;font-family:inherit;display:flex;flex-direction:column;align-items:center;gap:12px;">
      <div style="width:100%;display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:16px;font-weight:700;">📷 胶片拍立得已冲洗完成</span>
        <button type="button" id="polaroid-res-close" style="background:none;border:none;color:rgba(255,240,214,0.75);font-size:19px;cursor:pointer;">✕</button>
      </div>
      <img id="polaroid-res-img" alt="拍立得合影" style="width:min(310px,78vw);height:auto;border-radius:6px;box-shadow:0 12px 32px rgba(0,0,0,0.52);display:block;" />
      <div style="width:100%;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" id="polaroid-hang-tree" style="padding:9px 10px;border-radius:10px;border:1px solid rgba(255,212,130,0.7);background:linear-gradient(135deg,#b82028,#d98a2b);color:#fff;font-size:13px;font-weight:600;cursor:pointer;">🎄 挂上圣诞树</button>
        <button type="button" id="polaroid-pin-wall" style="padding:9px 10px;border-radius:10px;border:1px solid rgba(154,210,255,0.55);background:rgba(70,136,214,0.28);color:#eef6ff;font-size:13px;font-weight:600;cursor:pointer;">🏠 钉上木屋墙面</button>
      </div>
      <button type="button" id="polaroid-send-postbox" style="width:100%;padding:9px 12px;border-radius:10px;border:1px solid rgba(118,236,158,0.65);background:linear-gradient(135deg,#07a855,#18b86a);color:#ffffff;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(7,168,85,0.34);">📮 已暂存至相册 · 立即用这张寄明信片</button>
      <div style="width:100%;display:flex;gap:8px;justify-content:space-between;">
        <button type="button" id="polaroid-retake" style="flex:1;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:12.5px;cursor:pointer;">🔄 重新构图</button>
        <button type="button" id="polaroid-download" style="flex:1;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e8eef8;font-size:12.5px;cursor:pointer;">💾 保存本地</button>
      </div>
    </div>
  `;
  document.body.appendChild(previewModal);

  const dateHudEl = vfEl.querySelector('#polaroid-date-hud');
  const shootBtn = vfEl.querySelector('#polaroid-shoot-btn');
  const exitBtn = vfEl.querySelector('#polaroid-exit-btn');
  const resImg = previewModal.querySelector('#polaroid-res-img');
  const resClose = previewModal.querySelector('#polaroid-res-close');
  const hangBtn = previewModal.querySelector('#polaroid-hang-tree');
  const pinBtn = previewModal.querySelector('#polaroid-pin-wall');
  const sendPostboxBtn = previewModal.querySelector('#polaroid-send-postbox');
  const retakeBtn = previewModal.querySelector('#polaroid-retake');
  const dlBtn = previewModal.querySelector('#polaroid-download');

  let previewOpen = false;

  function getDateStamp() {
    const d = new Date();
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }

  function setActive(next) {
    active = !!next;
    window.__polaroidActive = active;
    vfEl.style.display = active ? 'block' : 'none';
    if (active) {
      if (dateHudEl) dateHudEl.textContent = `DATE ${getDateStamp()}`;
      if (typeof onToast === 'function') {
        onToast('📷 已进入胶片拍立得相机模式！自由移动视角构图，按 Space 或点击快门拍照');
      }
    }
  }

  function setPreviewOpen(open) {
    previewOpen = !!open;
    window.__polaroidDialogOpen = previewOpen;
    previewModal.style.display = previewOpen ? 'flex' : 'none';
    if (previewOpen && document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    } else if (!previewOpen) {
      window.__fsvReleaseOverlayInteraction?.();
    }
  }

  function composePolaroidFromCanvas(srcCanvas) {
    const out = document.createElement('canvas');
    out.width = 760;
    out.height = 900;
    const ctx = out.getContext('2d');

    // 经典温暖拍立得相纸白边
    ctx.fillStyle = '#faf6ee';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.strokeStyle = 'rgba(180,165,142,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, out.width - 4, out.height - 4);

    // 680 x 680 方形胶片画面（Cover-fit 居中裁剪）
    const px = 40, py = 44, ps = 680;
    const sw = srcCanvas.width || 1280, sh = srcCanvas.height || 720;
    const sq = Math.min(sw, sh);
    const sx = (sw - sq) * 0.5, sy = (sh - sq) * 0.5;
    ctx.drawImage(srcCanvas, sx, sy, sq, sq, px, py, ps, ps);

    // 轻微胶片暖色调暗角
    const vig = ctx.createRadialGradient(px + ps * 0.5, py + ps * 0.5, ps * 0.28, px + ps * 0.5, py + ps * 0.5, ps * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(22,12,4,0.26)');
    ctx.fillStyle = vig;
    ctx.fillRect(px, py, ps, ps);

    // 胶片右下角橙红日期水印
    const stamp = getDateStamp();
    ctx.fillStyle = 'rgba(255,158,64,0.92)';
    ctx.font = 'bold 26px "Courier New", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(stamp, px + ps - 18, py + ps - 18);

    // 底部白边手写题记
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4a3522';
    ctx.font = 'italic 28px Georgia, "Microsoft YaHei", serif';
    ctx.fillText(`First Snow Valley · 初雪山谷留念 #${shotCount + 1}`, out.width * 0.5, 804);
    ctx.fillStyle = '#8b7156';
    ctx.font = '18px Georgia, sans-serif';
    ctx.fillText(`POLAROID MEMORIES · ${stamp}`, out.width * 0.5, 844);

    // 右下角冬日手盖邮戳 + 齿孔邮票纸边细节
    ctx.save();
    ctx.translate(out.width - 98, 814);
    ctx.rotate(-0.18);
    ctx.strokeStyle = 'rgba(156, 46, 36, 0.56)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(156, 46, 36, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px "Noto Serif SC", Georgia, serif';
    ctx.fillText('初雪山谷', 0, -6);
    ctx.font = '500 10px Georgia, serif';
    ctx.fillText('冬日邮戳', 0, 11);
    ctx.restore();

    // 真实透明半圆齿孔外边（拍立得分享卡支持齿孔邮票边）
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    const holeR = 6;
    const pitch = 20;
    for (let x = 10; x < out.width; x += pitch) {
      ctx.beginPath(); ctx.arc(x, 0, holeR, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, out.height, holeR, 0, Math.PI * 2); ctx.fill();
    }
    for (let y = 10; y < out.height; y += pitch) {
      ctx.beginPath(); ctx.arc(0, y, holeR, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(out.width, y, holeR, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    return out.toDataURL('image/png');
  }

  function composeRawLandscapeFromCanvas(srcCanvas) {
    const out = document.createElement('canvas');
    out.width = 960;
    out.height = 640;
    const ctx = out.getContext('2d');
    const sw = srcCanvas.width || 1280;
    const sh = srcCanvas.height || 720;
    const targetAspect = out.width / out.height;
    const srcAspect = sw / sh;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (srcAspect > targetAspect) {
      cw = sh * targetAspect;
      sx = (sw - cw) * 0.5;
    } else {
      ch = sw / targetAspect;
      sy = (sh - ch) * 0.5;
    }
    ctx.drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.88);
  }

  function snap() {
    playShutterSound();
    if (composer && typeof composer.render === 'function') {
      try { composer.render(); } catch (_) {}
    }
    const canvas = renderer?.domElement;
    if (!canvas) return null;
    lastDataUrl = composePolaroidFromCanvas(canvas);
    lastRawUrl = composeRawLandscapeFromCanvas(canvas);
    shotCount += 1;
    stashPhoto(lastRawUrl, lastDataUrl, `雪谷留念 #${savedPhotos.length + 1}`);
    if (resImg) resImg.src = lastDataUrl;
    setActive(false);
    setPreviewOpen(true);
    const fb = `📷 照片已自动暂存至拍立得相册（共 ${savedPhotos.length} 张），随时可在圣诞邮筒选用寄出`;
    if (window.__story?.isEnabled?.()) {
      window.__story.trigger('polaroid', { fallback: fb });
    } else if (typeof onToast === 'function') {
      onToast(fb);
    }
    return lastDataUrl;
  }

  shootBtn?.addEventListener('click', () => snap());
  exitBtn?.addEventListener('click', () => setActive(false));
  resClose?.addEventListener('click', () => setPreviewOpen(false));
  previewModal.addEventListener('click', (e) => { if (e.target === previewModal) setPreviewOpen(false); });

  hangBtn?.addEventListener('click', async () => {
    if (!lastDataUrl) return;
    hungCount += 1;
    setPreviewOpen(false);
    if (typeof onHangToTree === 'function') {
      await onHangToTree(lastDataUrl, `拍立得合影_${shotCount}`);
    }
    if (typeof onToast === 'function') {
      onToast('🎄 拍立得合影已挂上河心星云圣诞树的浮空相框！');
    }
  });

  pinBtn?.addEventListener('click', () => {
    if (!lastDataUrl) return;
    pinnedCount += 1;
    setPreviewOpen(false);
    if (typeof onPinToCabinWall === 'function') {
      onPinToCabinWall(lastDataUrl);
    }
    if (typeof onToast === 'function') {
      onToast('🏠 拍立得合影已用黄铜图钉钉在木屋墙面地图旁！');
    }
  });

  sendPostboxBtn?.addEventListener('click', () => {
    const pic = lastRawUrl || lastDataUrl;
    if (!pic) return;
    setPreviewOpen(false);
    if (typeof onSendToPostbox === 'function') {
      onSendToPostbox(pic);
    }
  });

  retakeBtn?.addEventListener('click', () => {
    setPreviewOpen(false);
    setActive(true);
  });

  dlBtn?.addEventListener('click', () => {
    if (!lastDataUrl) return;
    const a = document.createElement('a');
    a.href = lastDataUrl;
    a.download = `初雪山谷-拍立得-${shotCount}.png`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 400);
  });

  window.addEventListener('keydown', (e) => {
    if (window.__isTypingTarget?.(e)) return;
    if (active && e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      snap();
    } else if (e.code === 'Escape' && (active || previewOpen)) {
      e.preventDefault();
      e.stopPropagation();
      setActive(false);
      setPreviewOpen(false);
    }
  }, true);

  return {
    toggle: () => {
      if (previewOpen) setPreviewOpen(false);
      else setActive(!active);
    },
    open: () => setActive(true),
    close: () => { setActive(false); setPreviewOpen(false); },
    snap,
    hangLastToTree: async () => {
      if (!lastDataUrl) snap();
      if (lastDataUrl && typeof onHangToTree === 'function') {
        hungCount += 1;
        await onHangToTree(lastDataUrl, `拍立得合影_${shotCount}`);
        setPreviewOpen(false);
      }
      return hungCount;
    },
    pinLastToCabinWall: () => {
      if (!lastDataUrl) snap();
      if (lastDataUrl && typeof onPinToCabinWall === 'function') {
        pinnedCount += 1;
        onPinToCabinWall(lastDataUrl);
        setPreviewOpen(false);
      }
      return pinnedCount;
    },
    isActive: () => active,
    isPreviewOpen: () => previewOpen,
    getSavedPhotos: () => savedPhotos.slice(),
    clearSavedPhotos: () => {
      savedPhotos = [];
      try { window.localStorage?.removeItem(STASH_KEY); } catch (_) {}
      window.dispatchEvent(new CustomEvent('fsv-polaroid-stash-updated', { detail: { count: 0 } }));
    },
    getState: () => ({
      active,
      previewOpen,
      shotCount,
      hungCount,
      pinnedCount,
      stashedCount: savedPhotos.length,
      hasPhoto: !!lastDataUrl,
    }),
  };
}
