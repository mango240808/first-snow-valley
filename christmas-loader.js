/* ==========================================================================
 * 初雪山谷 · 圣诞像素风交互加载页 (christmas-loader.js)
 * 纯离线零依赖 · 支持方案二（默认：圣诞老人送礼物 + 6种无文字像素礼物）& 方案一（雪球追小熊）
 * ========================================================================== */
(function () {
  'use strict';

  const loadEl = document.getElementById('load');
  if (document.body) document.body.classList.add('is-loading');
  const canvas = document.getElementById('xmas-loader-canvas');
  if (!loadEl || !canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const qs = new URLSearchParams(window.location.search);
  const INSTANT_EXIT = qs.has('shot') || qs.has('norender');

  // ── 加载页前置设备检测：明确独立区分「手机端」与「电脑端」，检测后再进入对应场景 ──
  function detectDeviceProfile() {
    const modeParam = (qs.get('mode') || '').toLowerCase();
    if (modeParam === 'desktop' || qs.get('desktop') === '1' || qs.get('mobile') === '0') {
      return { mode: 'desktop', isMobile: false, isDesktop: true, reason: 'url' };
    }
    if (modeParam === 'mobile' || qs.get('mobile') === '1') {
      return { mode: 'mobile', isMobile: true, isDesktop: false, reason: 'url' };
    }
    const ua = navigator.userAgent || '';
    const isDesktopOS = /Windows NT|Macintosh|X11|CrOS/i.test(ua) && !/Mobile|Android|iPhone|iPad|iPod/i.test(ua);
    const isMobileUA = !isDesktopOS && /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|MicroMessenger|MQQBrowser|QQBrowser/i.test(ua);
    const hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    const coarse = !!window.matchMedia?.('(pointer: coarse)')?.matches;
    const isMobile = isMobileUA || (!isDesktopOS && coarse && hasTouch && Math.min(window.screen?.width || 9999, window.screen?.height || 9999) <= 920);
    return {
      mode: isMobile ? 'mobile' : 'desktop',
      isMobile,
      isDesktop: !isMobile,
      reason: isMobileUA ? 'ua' : (coarse ? 'coarse-pointer' : 'desktop'),
    };
  }
  const deviceProfile = detectDeviceProfile();
  window.__FSV_DEVICE_MODE = deviceProfile.mode;
  window.FirstSnowDevice = {
    mode: deviceProfile.mode,
    isMobile: deviceProfile.isMobile,
    isDesktop: deviceProfile.isDesktop,
    reason: deviceProfile.reason,
    switchMode(targetMode) {
      const next = targetMode === 'mobile' ? 'mobile' : 'desktop';
      const u = new URL(window.location.href);
      u.searchParams.delete('mobile');
      u.searchParams.delete('desktop');
      u.searchParams.set('mode', next);
      window.location.href = u.toString();
    },
  };
  document.documentElement.classList.toggle('fsv-mode-mobile', deviceProfile.isMobile);
  document.documentElement.classList.toggle('fsv-mode-desktop', deviceProfile.isDesktop);
  document.body?.classList?.toggle('fsv-mode-mobile', deviceProfile.isMobile);
  document.body?.classList?.toggle('fsv-mode-desktop', deviceProfile.isDesktop);

  const deviceBadgeBtn = document.getElementById('xl-device-badge');
  if (deviceBadgeBtn) {
    deviceBadgeBtn.textContent = deviceProfile.isMobile ? '手机端' : '电脑端';
    deviceBadgeBtn.title = deviceProfile.isMobile
      ? '已检测为手机端独立体验（点此可切换至电脑端）'
      : '已检测为电脑端原版体验（点此可切换至手机端）';
    deviceBadgeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.FirstSnowDevice.switchMode(deviceProfile.isMobile ? 'desktop' : 'mobile');
    });
  }

  const W = 640;
  const H = 300;
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  // ── 全屏像素背景画布（将加载页大片纯色背景化为与加载进度条 1:1 联动的双主题像素全景世界）──
  const bgCanvas = document.getElementById('xmas-loader-bg-canvas');
  const bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
  const BW = 320;
  const BH = 180;
  if (bgCanvas && bgCtx) {
    bgCanvas.width = BW;
    bgCanvas.height = BH;
    bgCtx.imageSmoothingEnabled = false;
  }
  const milestoneEls = [...document.querySelectorAll('#xl-bg-milestones .xl-ms')];
  const MILESTONE_THRESH = [0.02, 0.24, 0.56, 0.70, 0.84, 0.91];
  const bgStars = Array.from({ length: 78 }, (_, i) => ({
    x: ((i * 53 + 17) % (BW - 6)) + 3,
    y: ((i * 29 + 7) % 88) + 4,
    s: i % 9 === 0 ? 2 : 1,
    p: (i * 0.37) % 1.0,
    ph: i * 1.13,
  }));
  const bgSnow = Array.from({ length: 84 }, (_, i) => ({
    x: (i * 41 + 11) % BW,
    y: (i * 23 + 5) % BH,
    vy: 8 + (i % 5) * 4,
    vx: -3 - (i % 3) * 2,
    s: i % 6 === 0 ? 2 : 1,
    ph: i * 0.7,
  }));
  const bgPinesLeft = [
    { x: 10, y: 146, h: 24, at: 0.62 }, { x: 24, y: 152, h: 30, at: 0.65 },
    { x: 38, y: 144, h: 20, at: 0.68 }, { x: 52, y: 156, h: 28, at: 0.71 },
    { x: 66, y: 148, h: 22, at: 0.74 }, { x: 80, y: 162, h: 26, at: 0.76 },
    { x: 18, y: 168, h: 34, at: 0.78 }, { x: 44, y: 170, h: 30, at: 0.80 },
  ];
  const bgPinesRight = [
    { x: 242, y: 154, h: 24, at: 0.63 }, { x: 256, y: 146, h: 22, at: 0.66 },
    { x: 270, y: 158, h: 30, at: 0.69 }, { x: 286, y: 148, h: 26, at: 0.72 },
    { x: 300, y: 156, h: 32, at: 0.75 }, { x: 312, y: 166, h: 28, at: 0.77 },
    { x: 260, y: 170, h: 34, at: 0.79 }, { x: 292, y: 172, h: 32, at: 0.81 },
  ];
  let bgFrameToggle = 0;

  function bpx(x, y, w, h, col) {
    bgCtx.fillStyle = col;
    bgCtx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawBgPixelPine(x, y, h, grow, isBear) {
    if (grow <= 0.02) return;
    const sc = Math.min(1, grow);
    const th = Math.max(4, Math.round(h * sc));
    const trunkH = Math.max(2, Math.round(th * 0.18));
    bpx(x - 1, y - trunkH, 2, trunkH, '#4b301f');
    const cDark = isBear ? '#1d3b3e' : '#133229';
    const cMid  = isBear ? '#2b5554' : '#1d4c3b';
    const cSnow = isBear ? '#f2eef9' : '#dfeeff';
    const layers = 4;
    for (let l = 0; l < layers; l++) {
      const t = l / layers;
      const ly = y - trunkH - Math.round(t * (th - trunkH) * 0.82);
      const lh = Math.max(3, Math.round((th - trunkH) * 0.36));
      const halfW = Math.max(2, Math.round((th * 0.36) * (1 - t * 0.68)));
      for (let row = 0; row < lh; row++) {
        const rw = Math.max(1, Math.round(halfW * (1 - row / lh)));
        bpx(x - rw, ly - row, rw * 2, 1, row < lh * 0.45 ? cDark : cMid);
      }
      // 枝背覆雪高光
      const sw = Math.max(1, Math.round(halfW * 0.72));
      bpx(x - sw, ly - lh + 1, sw * 2, 1, cSnow);
      if (sw > 2) bpx(x - sw + 1, ly - lh + 2, (sw - 1) * 2, 1, cSnow);
    }
  }

  function drawBgPixelMountain(peakX, peakY, baseW, baseY, colLit, colShade, snowH, reveal) {
    if (reveal <= 0.01) return;
    const curPeakY = Math.round(baseY - (baseY - peakY) * Math.min(1, reveal));
    const totalH = Math.max(1, baseY - curPeakY);
    for (let row = 0; row < totalH; row += 2) {
      const f = row / totalH;
      const hw = Math.max(1, Math.round(baseW * 0.5 * f));
      const y = curPeakY + row;
      const isSnow = row < snowH * Math.min(1, reveal);
      // 左侧受冷月/霞光亮面，右侧阴影面
      bpx(peakX - hw, y, hw, 2, isSnow ? '#e8f3ff' : colLit);
      bpx(peakX, y, Math.max(1, hw), 2, isSnow ? '#bed6f2' : colShade);
    }
  }

  function drawBgPixelCabin(x, y, t, lit, isBear) {
    // 暖光雪地晕影
    if (lit) {
      bgCtx.fillStyle = isBear ? 'rgba(255, 178, 92, 0.22)' : 'rgba(255, 186, 86, 0.24)';
      bgCtx.fillRect(x - 16, y - 4, 42, 12);
    }
    // 墙体
    bpx(x - 10, y - 12, 20, 12, '#6b3e24');
    for (let r = 0; r < 12; r += 3) bpx(x - 10, y - 12 + r, 20, 1, '#4f2b17');
    // 烟囱与袅袅像素白烟
    bpx(x + 4, y - 22, 4, 9, '#6e5c55');
    bpx(x + 3, y - 23, 6, 2, '#eef6ff');
    if (lit) {
      for (let s = 0; s < 4; s++) {
        const ph = (t * 0.8 + s * 0.25) % 1;
        const sx = x + 5 + Math.round(Math.sin(ph * 5 + s) * 3) + Math.round(ph * 4);
        const sy = y - 25 - Math.round(ph * 18);
        const sz = ph > 0.6 ? 3 : 2;
        bgCtx.fillStyle = `rgba(232, 242, 255, ${(0.55 * (1 - ph)).toFixed(2)})`;
        bgCtx.fillRect(sx, sy, sz, sz);
      }
    }
    // 双坡厚雪屋顶
    for (let row = 0; row < 9; row++) {
      const hw = 13 - row;
      bpx(x - hw, y - 12 - row, hw * 2, 1, row > 5 ? '#ffffff' : '#dcecff');
    }
    // 暖亮木窗与红门
    bpx(x - 2, y - 7, 4, 7, '#9e2530');
    const winCol = lit ? ((Math.sin(t * 6) > -0.6) ? '#ffd66b' : '#ffb948') : '#243554';
    bpx(x - 8, y - 9, 4, 4, winCol);
    bpx(x + 4, y - 9, 4, 4, winCol);
    if (lit) {
      bpx(x - 6, y - 9, 1, 4, '#6b3e24');
      bpx(x + 6, y - 9, 1, 4, '#6b3e24');
    }
  }

  function drawBgPixelChristmasTree(x, y, t, lit) {
    bpx(x - 2, y - 5, 4, 5, '#4b2d1b');
    const tiers = [
      { dy: 5, w: 12, h: 8 },
      { dy: 11, w: 10, h: 8 },
      { dy: 17, w: 8, h: 7 },
      { dy: 22, w: 5, h: 6 },
    ];
    for (const tr of tiers) {
      for (let r = 0; r < tr.h; r++) {
        const rw = Math.max(1, Math.round(tr.w * (1 - r / tr.h)));
        bpx(x - rw, y - tr.dy - r, rw * 2, 1, r < 2 ? '#16422c' : '#246642');
      }
      bpx(x - Math.round(tr.w * 0.65), y - tr.dy - tr.h + 1, Math.round(tr.w * 1.3), 1, '#e6f2ff');
    }
    if (lit) {
      // 顶星十字芒
      const pulse = Math.sin(t * 5) > 0;
      bpx(x - 1, y - 30, 2, 2, '#ffe478');
      if (pulse) {
        bpx(x - 2, y - 29, 4, 1, '#fff8c8');
        bpx(x, y - 31, 1, 4, '#fff8c8');
      }
      const bulbs = [
        [-6, -8, '#ff5c6e'], [5, -9, '#ffd35a'], [-2, -12, '#62e5ff'],
        [4, -15, '#ff6884'], [-5, -16, '#7af5b0'], [1, -20, '#ffd35a'], [-2, -23, '#ff5c6e'],
      ];
      for (let i = 0; i < bulbs.length; i++) {
        const [bx, by, col] = bulbs[i];
        const on = Math.sin(t * 4.5 + i * 1.3) > -0.35;
        bpx(x + bx, y + by, 2, 2, on ? col : '#264f3b');
      }
    }
  }

  function drawBgPixelSnowman(x, y, t) {
    bpx(x - 4, y - 6, 8, 6, '#e6f1ff');
    bpx(x - 3, y - 11, 6, 5, '#ffffff');
    bpx(x - 3, y - 7, 6, 2, '#d63646'); // 红围巾
    bpx(x + 2, y - 6, 2, 3, '#b52433');
    bpx(x - 2, y - 10, 1, 1, '#231824');
    bpx(x + 1, y - 10, 1, 1, '#231824');
    bpx(x, y - 9, 2, 1, '#f08a24'); // 胡萝卜鼻
    // 小树枝手微摆
    const lift = Math.sin(t * 3.2) > 0 ? 1 : 0;
    bpx(x - 6, y - 8 - lift, 2, 1, '#5d3a24');
    bpx(x + 4, y - 8 + lift, 2, 1, '#5d3a24');
  }

  function updateMilestonesUI(p) {
    if (!milestoneEls.length) return;
    let activeIdx = 0;
    for (let i = 0; i < MILESTONE_THRESH.length; i++) {
      if (p >= MILESTONE_THRESH[i]) activeIdx = i;
    }
    const isBear = state.mode === 1;
    const isSki = state.mode === 3;
    const labels = isSki
      ? ['冬夜雪坡', '冲坡扬雪', '松枝披雪', '星尘跃顶', '顶星破晓', '红夜圣诞']
      : (isBear
        ? ['暮冬星霞', '滑雪雪坡', '小熊脚印', '松林雪人', '暖炉木屋', '圣诞树灯']
        : ['星夜极光', '冰川雪峰', '冰河薄雾', '冷杉松林', '木桥木屋', '河心圣诞树']);
    for (let i = 0; i < milestoneEls.length; i++) {
      const el = milestoneEls[i];
      const done = p >= (MILESTONE_THRESH[i + 1] ?? 0.985);
      const act = !done && i === activeIdx;
      el.classList.toggle('is-done', done);
      el.classList.toggle('is-active', act);
      const txtNode = el.lastChild;
      if (txtNode && txtNode.nodeType === 3 && txtNode.nodeValue !== labels[i]) {
        txtNode.nodeValue = labels[i];
      }
    }
  }

  function drawFullscreenPixelBackdrop(p, t) {
    if (!bgCtx) return;
    const isBear = state.mode === 1;
    const isSki = state.mode === 3;
    const skiRed = isSki ? (state.ski?.redBlend || 0) : 0;
    const mixHex = (a, b, f) => {
      const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      const r = Math.round(((pa >> 16) & 255) * (1 - f) + ((pb >> 16) & 255) * f);
      const g = Math.round(((pa >> 8) & 255) * (1 - f) + ((pb >> 8) & 255) * f);
      const bl = Math.round((pa & 255) * (1 - f) + (pb & 255) * f);
      return `rgb(${r},${g},${bl})`;
    };
    // 1) 全屏像素天空梯度（滑雪点树面：钴蓝冬夜 -> 圣诞复古酒红平滑翻涌；圣诞面：深冬星夜；小熊面：暮冬紫蓝）
    const skiBlueBands = ['#071b4a', '#0c2766', '#123584', '#1844a2', '#2052bd', '#2a62cf'];
    const skiRedBands  = ['#3c0910', '#500d16', '#65121d', '#7a1724', '#8e1d2b', '#a02433'];
    const skyBands = isSki
      ? skiBlueBands.map((c, idx) => skiRed > 0.01 ? mixHex(c, skiRedBands[idx], skiRed) : c)
      : (isBear
        ? ['#140d21', '#1d1431', '#281c42', '#392652', '#4c325b', '#5e3f60']
        : ['#040c1d', '#07142d', '#0b1e3f', '#102850', '#163360', '#1d3e6d']);
    const bandH = Math.ceil(112 / skyBands.length);
    for (let i = 0; i < skyBands.length; i++) {
      bpx(0, i * bandH, BW, bandH + 1, skyBands[i]);
    }

    // 2) 随进度点亮星夜像素星星 + 弯月（右上卡片外缘清晰可见）
    const starShow = Math.max(0.18, Math.min(1, p / 0.28));
    for (let i = 0; i < bgStars.length; i++) {
      const st = bgStars[i];
      if (st.p > starShow) continue;
      const tw = 0.45 + 0.55 * Math.sin(t * 2.4 + st.ph);
      bgCtx.fillStyle = isBear
        ? `rgba(255, 234, 212, ${tw.toFixed(2)})`
        : `rgba(232, 246, 255, ${tw.toFixed(2)})`;
      bgCtx.fillRect(st.x, st.y, st.s, st.s);
    }
    // 右上角像素弯月
    const moonX = isBear ? 34 : 284;
    const moonY = 22;
    bpx(moonX - 5, moonY - 5, 10, 10, isBear ? '#ffe7b8' : '#fff4cf');
    bpx(moonX - 2, moonY - 6, 8, 8, skyBands[1]);

    // 3) 0.18–0.56 极光天光丝带（圣诞面：青绿紫极光；小熊面：暖金粉紫暮霞云带）
    const skyFx = Math.max(0, Math.min(1, (p - 0.14) / 0.36));
    if (skyFx > 0.02) {
      const spanX = Math.round(BW * skyFx);
      for (let x = 0; x < spanX; x += 3) {
        const w1 = Math.sin(x * 0.032 + t * 0.75) * 9 + Math.cos(x * 0.018 - t * 0.4) * 5;
        const y1 = (isBear ? 46 : 30) + Math.round(w1);
        bgCtx.fillStyle = isBear ? 'rgba(246, 162, 138, 0.18)' : 'rgba(62, 232, 186, 0.20)';
        bgCtx.fillRect(x, y1, 3, 9);
        bgCtx.fillStyle = isBear ? 'rgba(182, 128, 224, 0.14)' : 'rgba(136, 114, 246, 0.16)';
        bgCtx.fillRect(x, y1 - 5, 3, 6);
      }
    }

    // 4) 0.22–0.62 雕刻冰川雪峰山脊（左右两翼大片留白区缓缓隆起！）
    const mtnReveal = Math.max(0, Math.min(1, (p - 0.18) / 0.38));
    if (mtnReveal > 0.01) {
      if (!isBear) {
        drawBgPixelMountain(46,  64, 116, 138, '#284a76', '#162d4f', 24, mtnReveal);
        drawBgPixelMountain(276, 56, 124, 138, '#2c517e', '#183154', 28, mtnReveal);
        drawBgPixelMountain(158, 72, 136, 138, '#214068', '#132744', 20, mtnReveal * 0.92);
        drawBgPixelMountain(14,  88, 72,  140, '#345c8a', '#1d3a5e', 18, mtnReveal);
        drawBgPixelMountain(306, 84, 76,  140, '#345c8a', '#1d3a5e', 18, mtnReveal);
      } else {
        drawBgPixelMountain(38,  72, 128, 142, '#4c3e68', '#2e2444', 24, mtnReveal);
        drawBgPixelMountain(282, 66, 122, 142, '#534370', '#33284b', 26, mtnReveal);
        drawBgPixelMountain(164, 84, 140, 142, '#3d3156', '#261d39', 16, mtnReveal);
      }
    }

    // 5) 0.50–0.68 冰川雪原与像素冰封蓝河 / 滑雪雪坡
    const groundReveal = Math.max(0, Math.min(1, (p - 0.44) / 0.22));
    const groundY = Math.round(BH - 52 * Math.max(0.28, groundReveal));
    const gColA = isSki ? (skiRed > 0.01 ? mixHex('#dcebff', '#cfe9dc', skiRed) : '#dcebff') : (isBear ? '#d6d4ec' : '#c6dcf4');
    const gColTop = isSki ? (skiRed > 0.01 ? mixHex('#f5faff', '#e4f6ec', skiRed) : '#f5faff') : (isBear ? '#efeafd' : '#eaf4ff');
    const gColB = isSki ? (skiRed > 0.01 ? mixHex('#c4dcf6', '#b8dac9', skiRed) : '#c4dcf6') : (isBear ? '#c0bedb' : '#b2cce8');
    bpx(0, groundY, BW, BH - groundY, gColA);
    bpx(0, groundY, BW, 4, gColTop);
    bpx(0, groundY + 18, BW, BH - groundY - 18, gColB);

    if (!isBear && p > 0.54) {
      // 圣诞面：中下沿蜿蜒像素冰封蓝河 + 星光倒影
      const rivFade = Math.min(1, (p - 0.54) / 0.14);
      const rivW = Math.round(BW * rivFade);
      bpx(0, groundY + 12, rivW, 13, '#1f4f7f');
      bpx(0, groundY + 14, rivW, 3, '#3b77ab');
      for (let rx = 8; rx < rivW - 8; rx += 18) {
        const sh = Math.round(Math.sin(t * 2.2 + rx * 0.2) * 3);
        bpx(rx + sh, groundY + 17, 6, 1, '#9ad0ff');
      }
      // 山谷薄雾
      if (p > 0.64) {
        bgCtx.fillStyle = 'rgba(214, 236, 255, 0.14)';
        const fogShift = Math.round(Math.sin(t * 0.6) * 8);
        bgCtx.fillRect(0 + fogShift, groundY - 6, 94, 5);
        bgCtx.fillRect(220 - fogShift, groundY - 5, 100, 5);
      }
    } else if (isBear && p > 0.42) {
      // 小熊面：卡片左侧滑雪陡坡 + 逐个印出的像素小熊梅花脚印
      const pawCount = Math.floor(Math.min(1, (p - 0.42) / 0.36) * 14);
      for (let k = 0; k < pawCount; k++) {
        const px0 = 14 + k * 21;
        const py0 = groundY + 10 + (k % 2) * 5;
        bpx(px0, py0, 3, 2, '#8b84a8');
        bpx(px0 + 1, py0 - 2, 1, 1, '#8b84a8');
      }
    }

    // 6) 0.62–0.82 左右两翼大块空白处长出覆雪像素冷杉林！
    for (const tr of bgPinesLeft) {
      if (p >= tr.at) drawBgPixelPine(tr.x, tr.y, tr.h, (p - tr.at) / 0.08, isBear);
    }
    for (const tr of bgPinesRight) {
      if (p >= tr.at) drawBgPixelPine(tr.x, tr.y, tr.h, (p - tr.at) / 0.08, isBear);
    }

    // 7) 0.78–0.96 关键地标建筑依次亮灯（左侧暖炉木屋 / 右侧河心圣诞树 / 路灯 / 雪人）
    if (!isBear) {
      if (p >= 0.78) {
        // 左侧雪岸暖炉木屋 + 跨河像素拱桥
        drawBgPixelCabin(46, groundY + 11, t, p >= 0.85, false);
        // 路灯暖点
        bpx(74, groundY + 2, 1, 10, '#232f44');
        bpx(73, groundY + 1, 3, 2, p >= 0.85 ? '#ffd66b' : '#4a6080');
      }
      if (p >= 0.88) {
        // 右侧河心岛像素圣诞树 + 守林小熊剪影
        drawBgPixelChristmasTree(274, groundY + 14, t, p >= 0.91);
        bpx(292, groundY + 10, 4, 5, '#8c5328');
        bpx(292, groundY + 7, 4, 3, '#a86838');
        bpx(291, groundY + 6, 6, 1, '#d93848');
      }
    } else {
      if (p >= 0.66) {
        // 小熊面左侧雪人哨兵与滚落雪球剪影
        drawBgPixelSnowman(36, groundY + 16, t);
        const sbR = 5 + Math.min(1, (p - 0.66) / 0.34) * 5;
        bpx(14 - sbR * 0.5, groundY + 8 - sbR, sbR, sbR, '#ffffff');
      }
      if (p >= 0.78) {
        // 小熊面右侧童话大木屋与门口圣诞树
        drawBgPixelCabin(278, groundY + 14, t, p >= 0.84, true);
        drawBgPixelChristmasTree(248, groundY + 16, t, p >= 0.89);
      }
    }

    // 8) 0.95+ 满屏星夜流星与克制庆典像素火花
    if (p >= 0.94) {
      const mPh = (t * 0.38) % 1;
      if (mPh < 0.35) {
        const mx = Math.round(40 + mPh * 240);
        const my = Math.round(14 + mPh * 48);
        bpx(mx, my, 3, 1, '#fff9d6');
        bpx(mx - 4, my - 1, 4, 1, 'rgba(255,240,180,0.6)');
      }
    }

    // 9) 全屏慢速像素飘雪（越接近 100% 越丰盈治愈）
    const snowCount = Math.round(20 + p * (bgSnow.length - 20));
    bgCtx.fillStyle = isBear ? 'rgba(255, 245, 250, 0.78)' : 'rgba(236, 248, 255, 0.80)';
    for (let i = 0; i < snowCount; i++) {
      const sf = bgSnow[i];
      const sx = ((sf.x + t * sf.vx + Math.sin(t * 1.4 + sf.ph) * 4) % BW + BW) % BW;
      const sy = (sf.y + t * sf.vy) % BH;
      bgCtx.fillRect(Math.round(sx), Math.round(sy), sf.s, sf.s);
    }

    updateMilestonesUI(p);
  }

  // ── 按钮与控件 ─────────────────────────────────────────────────────────────
  const btnMode3 = document.getElementById('xl-mode-3');
  const btnMode2 = document.getElementById('xl-mode-2');
  const btnMode1 = document.getElementById('xl-mode-1');
  const btnFlipToggle = document.getElementById('xl-flip-toggle');
  const btnCornerFlip = document.getElementById('xl-corner-flip');
  const cornerFlipLabel = document.getElementById('xl-corner-label');
  const flipLeafEl = document.getElementById('xl-flip-leaf');
  const btnSound = document.getElementById('xl-sound');
  const btnEnter = document.getElementById('xl-enter');
  const stageTextEl = document.getElementById('xl-stage-text');
  const stagePctEl = document.getElementById('xl-stage-pct');
  const qualityBarEl = document.getElementById('xl-quality-bar');
  const qualityHintEl = document.getElementById('xl-q-hint');
  const qualityBtns = qualityBarEl ? [...qualityBarEl.querySelectorAll('.xl-q-btn')] : [];
  const modeBarEl = document.getElementById('xl-mode-bar');
  const playModeBtns = modeBarEl ? [...modeBarEl.querySelectorAll('.xl-m-btn')] : [];

  const dismissListeners = [];
  const qualityListeners = [];
  const playModeListeners = [];
  let selectedQualityTier = null;
  const PLAY_MODE_KEY = 'fsv_play_mode';
  function resolveInitialPlayMode() {
    const rawParam = (qs.get('play') || '').trim().toLowerCase();
    if (rawParam === 'free' || rawParam === 'story') {
      try { localStorage.setItem(PLAY_MODE_KEY, rawParam); } catch (_) {}
      return rawParam;
    }
    try {
      const saved = (localStorage.getItem(PLAY_MODE_KEY) || '').trim().toLowerCase();
      if (saved === 'free' || saved === 'story') return saved;
    } catch (_) {}
    return 'story';
  }
  let selectedPlayMode = resolveInitialPlayMode();
  window.__FSV_PLAY_MODE = selectedPlayMode;
  try {
    if (document.body) document.body.dataset.playMode = selectedPlayMode;
  } catch (_) {}
  let lastRenderedPct = -1;
  let lastRenderedStage = '';

  // ── WebAudio 轻复古圣诞像素音效（零外部音频文件） ─────────────────────────
  let audioCtx = null;
  let soundOn = true;

  function ensureAudio() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    } catch (_) {}
    return audioCtx;
  }

  function playTone(freq, dur, type, vol, delay) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime + (delay || 0);
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol || 0.08, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (_) {}
  }

  function playNoise(dur, vol, highpass) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const len = Math.max(1, Math.floor(ac.sampleRate * dur));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const filter = ac.createBiquadFilter();
      filter.type = highpass ? 'highpass' : 'lowpass';
      filter.frequency.value = highpass ? 1800 : 700;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol || 0.07, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(ac.destination);
      src.start();
    } catch (_) {}
  }

  const SFX = {
    drop() {
      playTone(587.33, 0.08, 'triangle', 0.05, 0);
      playTone(880, 0.11, 'sine', 0.05, 0.06);
    },
    openGift() {
      playTone(523.25, 0.09, 'triangle', 0.07, 0);
      playTone(659.25, 0.09, 'triangle', 0.07, 0.055);
      playTone(783.99, 0.11, 'triangle', 0.08, 0.11);
      playTone(1046.5, 0.22, 'sine', 0.08, 0.165);
    },
    hop() {
      playTone(392, 0.07, 'square', 0.035, 0);
      playTone(587.33, 0.09, 'triangle', 0.045, 0.05);
    },
    crash() {
      playNoise(0.32, 0.11, false);
      playTone(130.81, 0.24, 'sawtooth', 0.06, 0);
      playTone(523.25, 0.12, 'triangle', 0.06, 0.16);
      playTone(659.25, 0.14, 'triangle', 0.06, 0.24);
      playTone(783.99, 0.18, 'sine', 0.07, 0.32);
      playTone(1046.5, 0.32, 'sine', 0.07, 0.42);
    },
    finale() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => playTone(f, 0.26, i % 2 ? 'sine' : 'triangle', 0.065, i * 0.08));
    },
    skiSwoosh() {
      playNoise(0.24, 0.065, true);
      playTone(440, 0.09, 'sine', 0.03, 0.03);
    },
    starChime() {
      const notes = [783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((f, i) => playTone(f, 0.30, 'sine', 0.055, i * 0.055));
    },
    playSkiJingle() {
      if (!soundOn || !SKI_FINALE_AUDIO_DATA_URI || SKI_FINALE_AUDIO_DATA_URI.startsWith('__')) return;
      try {
        if (!skiJingleAudio) {
          skiJingleAudio = new Audio(SKI_FINALE_AUDIO_DATA_URI);
          skiJingleAudio.volume = 0.52;
        }
        skiJingleAudio.currentTime = 0;
        const pr = skiJingleAudio.play();
        if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      } catch (_) {}
    },
  };

  // Round 53 Batch 3: 内联提取自参考视频高潮段的 7.65 KB 圣诞轻吉他旋律（100% 离线零外链，仅在开启音效且交互允许时播放）
  const SKI_FINALE_AUDIO_DATA_URI = 'data:audio/mpeg;base64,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';
  let skiJingleAudio = null;

  // ── 16×16 精绘像素礼物矩阵（完全无文字） ──────────────────────────────────
  const GIFT_PALETTE = {
    '.': null,
    // 通用高光/阴影/描边
    'K': '#231720',
    'W': '#fffaf2',
    'S': '#dce9f8',
    'I': '#9cc9f5',
    'B': '#4982c6',
    'D': '#1e4273',
    // 红色/粉色系
    'R': '#e53847',
    'r': '#a81c2b',
    'P': '#ff8fa3',
    // 绿色系
    'G': '#2fa357',
    'g': '#1b6e39',
    // 金黄/棕色系
    'Y': '#ffd15c',
    'y': '#d99526',
    'O': '#c97b3a',
    'o': '#8f4d1e',
    'C': '#5c2e14',
    'c': '#3d1c0b',
    // 奶白/可可/木头
    'M': '#f3d5a5',
    'T': '#6d4c3d',
  };

  // 6 种 16×16 像素礼物：姜饼人、糖果拐杖、玩具火车、水晶球、毛线手套、热可可
  const GIFT_SPRITES = [
    // 0: 姜饼人 (Gingerbread Man)
    [
      '.....OOOOOO.....',
      '....OOOOOOOO....',
      '...OOWO..OWOO...',
      '...OOKO..OKOO...',
      '...OOOPOOPOOO...',
      '....OOWWWWOO....',
      '..OOOOOYYOOOOO..',
      '.OOWOOOOOOOOOWO.',
      '.OOOOOOOOOOOOOO.',
      '..OOO.OOROO.OOO.',
      '......OOGOO.....',
      '.....OOWWWOO....',
      '.....OOO.OOO....',
      '....OOOW.WOOO...',
      '....OOO...OOO...',
      '....oo.....oo...',
    ],
    // 1: 糖果拐杖 (Candy Cane)
    [
      '......RRRR......',
      '....RRWWWWRR....',
      '...RWW....WWR...',
      '...WW..GG..RR...',
      '...RR.GggG.WW...',
      '......GRRG.RR...',
      '.......GG..WW...',
      '..........RRR...',
      '.........RWW....',
      '........WWR.....',
      '.......RRR......',
      '......RWW.......',
      '.....WWR........',
      '....RRR.........',
      '...RWW..........',
      '...rr...........',
    ],
    // 2: 玩具火车 (Toy Train)
    [
      '....WW..........',
      '...W..W.........',
      '....CC..........',
      '....CC.....YYYY.',
      '....CC....RRRRR.',
      '...YYYY...RWWWR.',
      '..RRRRRRRRRWWWR.',
      '.YRRRRRRRRRRRRR.',
      '.YRRRRGGRRRRRRR.',
      '.YYYYYYYYYYYYYY.',
      '..CCYYYYYYYYCC..',
      '..CYYCC..CCYYC..',
      '..CYKCC..CCKYC..',
      '..CCCCC..CCCCC..',
      '...ccc....ccc...',
      '................',
    ],
    // 3: 水晶球 (Snow Globe)
    [
      '.....SSSSSS.....',
      '...SSIIWIIISS...',
      '..SIIWIIIWIIIS..',
      '..SIIIIYYIIIIS..',
      '.SIIW.IGGI.IIIS.',
      '.SIIIIIGGGIIIIS.',
      '.SII.IGRGGIW.IS.',
      '.SIIIGGGGGGI.IS.',
      '.SIIIGGGYGGGIIS.',
      '..SIIIGCCGIW.S..',
      '..SWWWWWWWWWWS..',
      '...OOOOOOOOOO...',
      '..OOYYYYYYYYOO..',
      '..OOOOOOOOOOOO..',
      '.oCCCCCCCCCCCCo.',
      '................',
    ],
    // 4: 毛线手套 (Knitted Mittens)
    [
      '......YYYY......',
      '....YY....YY....',
      '...Y........Y...',
      '..RRRR....RRRR..',
      '.RRRRRR..RRRRRR.',
      '.RRWRRR..RRRWRR.',
      '.RWWWRR..RRWWWR.',
      'RRRWRRR..RRRWRRR',
      'RRRRRRR..RRRRRRR',
      '.RRRRRR..RRRRRR.',
      '.RRRRRR..RRRRRR.',
      '.WWWWWW..WWWWWW.',
      '.WSWWSW..WSWWSW.',
      '.WWWWWW..WWWWWW.',
      '..SSSS....SSSS..',
      '................',
    ],
    // 5: 热可可 (Hot Cocoa)
    [
      '.....W....W.....',
      '....W....W......',
      '.....W....W.....',
      '................',
      '...WWMWWMWWW....',
      '..WCCCCCCCCWW...',
      '..RRRRRRRRRRR...',
      '..RRRRRRRRRRRRR.',
      '..RRWRWRWRRRR.R.',
      '..RRRRRRRRRRR.R.',
      '..RRGGRGGRRRR.R.',
      '..RRRRRRRRRRRRR.',
      '..RRRRRRRRRRR...',
      '...rrrrrrrrr....',
      '..SSSSSSSSSSS...',
      '................',
    ],
  ];

  const BOX_THEMES = [
    { body: '#d93848', shade: '#9e1c2b', ribbon: '#ffd15c', bow: '#ffe694', glow: 'rgba(255, 209, 92, 0.42)' },
    { body: '#2c9356', shade: '#196136', ribbon: '#ff5263', bow: '#ff8a96', glow: 'rgba(92, 230, 152, 0.38)' },
    { body: '#3a79c9', shade: '#214d8a', ribbon: '#ffd15c', bow: '#fff0b3', glow: 'rgba(118, 196, 255, 0.42)' },
    { body: '#c2436e', shade: '#872245', ribbon: '#fff5dc', bow: '#ffffff', glow: 'rgba(255, 148, 186, 0.42)' },
    { body: '#c98838', shade: '#8d571a', ribbon: '#e53847', bow: '#ff707d', glow: 'rgba(255, 194, 102, 0.42)' },
    { body: '#7c53c2', shade: '#51308a', ribbon: '#ffd15c', bow: '#ffebb0', glow: 'rgba(182, 146, 255, 0.42)' },
  ];

  // 预渲染 6 个 16×16 礼物离屏 Canvas，保证零每帧开销且边缘锐利
  const giftCanvases = GIFT_SPRITES.map((grid) => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const g = c.getContext('2d');
    for (let y = 0; y < 16; y++) {
      const row = grid[y];
      for (let x = 0; x < 16; x++) {
        const col = GIFT_PALETTE[row[x]];
        if (col) {
          g.fillStyle = col;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    return c;
  });

  // ── 场景静态布局与动态状态 ─────────────────────────────────────────────────
  const TRACK_X = 76;
  const TRACK_END_X = 564;
  const TRACK_W = TRACK_END_X - TRACK_X;
  const TRACK_Y = 236;
  const TRACK_H = 14;
  const GIFT_STOPS = [0.14, 0.28, 0.42, 0.56, 0.70, 0.84];

  const stars = Array.from({ length: 54 }, (_, i) => ({
    x: ((i * 73 + 19) % 620) + 10,
    y: ((i * 37 + 11) % 128) + 8,
    size: i % 5 === 0 ? 2 : 1,
    phase: i * 0.77,
    speed: 1.4 + (i % 4) * 0.65,
  }));

  const snowflakes = Array.from({ length: 68 }, (_, i) => ({
    x: ((i * 97 + 13) % W),
    y: ((i * 53 + 7) % H),
    r: i % 4 === 0 ? 2 : 1,
    vy: 14 + (i % 5) * 7,
    vx: -6 - (i % 3) * 4,
    phase: i * 0.5,
  }));

  const bgTrees = [
    { x: 26, y: 214, s: 1.0 },
    { x: 48, y: 218, s: 0.75 },
    { x: 112, y: 216, s: 0.7 },
    { x: 204, y: 215, s: 0.82 },
    { x: 300, y: 217, s: 0.72 },
    { x: 400, y: 215, s: 0.85 },
    { x: 492, y: 217, s: 0.74 },
    { x: 616, y: 216, s: 0.92 },
  ];

  const state = {
    mode: 3, // Round 53 默认首页：滑雪点树（冲坡扬雪 → 星尘跃顶 → 红夜圣诞落雪）
    targetProgress: 0.04,
    displayProgress: 0.0,
    sceneReady: false,
    userInteracted: false,
    dismissed: false,
    sceneWakeAllowed: false,
    destroyed: false,
    time: 0,
    finaleTriggered: false,
    finaleTime: 0,
    autoDismissTimer: null,
    // 方案三（默认）：复古手绘滑雪点树演出状态
    ski: {
      skiers: [],
      nextAutoRunAt: 0.06,
      autoRunsSpawned: 0,
      snowCover: 0.0,        // 0..1 树上蓬松积雪层数
      treeSway: 0.0,         // 树身弹性摆角
      treeSwayVel: 0.0,
      starBall: { active: false, t: 0, arrived: false },
      starGlow: 0.0,         // 0..1 树顶金色同心光晕
      redBlend: 0.0,         // 0..1 冷蓝冬夜 -> 复古圣诞红夜渡色
      redSnow: Array.from({ length: 58 }, (_, i) => ({
        x: ((i * 83 + 17) % W),
        y: ((i * 47 + 13) % H),
        r: (i % 7 === 0) ? 4.2 : ((i % 3 === 0) ? 2.8 : 1.7),
        vy: 16 + (i % 5) * 6,
        vx: -4 + (i % 3) * 3,
        ph: i * 0.87,
      })),
      spray: [],
      starTrail: [],
      jinglePlayed: false,
    },
    // 方案二：礼物盒与粒子
    gifts: [],
    hoverGiftIdx: -1,
    particles: [],
    fireworks: [],
    sleighTrail: [],
    bigGift: { active: false, x: 0, y: 0, landed: false, t: 0 },
    // 方案一：雪球追小熊
    bearHop: 0,
    bearInCabin: false,
    treeLit: false,
    treeLitTimer: 0,
    shake: 0,
    snowballCrashed: false,
    snowballRot: 0,
    // 阶段文案与性能遥测
    stageLabel: '正在翻开圣诞书…',
    creepCap: 0.04,
    frameCount: 0,
    frameTimeSumMs: 0,
    maxFrameGapMs: 0,
  };

  function resetGifts() {
    state.gifts = GIFT_STOPS.map((stop, idx) => ({
      idx,
      stop,
      x: TRACK_X + stop * TRACK_W,
      y: TRACK_Y - 12,
      dropped: false,
      dropT: 0,
      startX: 0,
      startY: 0,
      opened: false,
      openT: 0,
      bounce: 0,
      theme: BOX_THEMES[idx % BOX_THEMES.length],
    }));
    state.bigGift = { active: false, x: 542, y: 92, landed: false, t: 0 };
    state.fireworks = [];
    state.sleighTrail = [];
    state.particles = [];
    state.finaleTriggered = false;
    state.finaleTime = 0;
    state.bearHop = 0;
    state.bearInCabin = false;
    state.treeLit = false;
    state.treeLitTimer = 0;
    state.shake = 0;
    state.snowballCrashed = false;
    if (state.ski) {
      state.ski.skiers = [];
      state.ski.nextAutoRunAt = 0.06;
      state.ski.autoRunsSpawned = 0;
      state.ski.snowCover = 0;
      state.ski.treeSway = 0;
      state.ski.treeSwayVel = 0;
      state.ski.starBall = { active: false, t: 0, arrived: false };
      state.ski.starGlow = 0;
      state.ski.redBlend = 0;
      state.ski.spray = [];
      state.ski.starTrail = [];
      state.ski.jinglePlayed = false;
      if (loadEl) loadEl.removeAttribute('data-ski-red');
    }
  }

  resetGifts();

  // ── 粒子系统 ───────────────────────────────────────────────────────────────
  function spawnBurst(x, y, colors, count, speedMul) {
    const n = count || 18;
    const sm = speedMul || 1;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
      const sp = (26 + Math.random() * 68) * sm;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 24 * sm,
        life: 0.65 + Math.random() * 0.55,
        maxLife: 1.2,
        size: Math.random() < 0.45 ? 3 : 2,
        color: colors[i % colors.length],
        gravity: 96,
      });
    }
  }

  function spawnFirework(x, y) {
    const palettes = [
      ['#ffd15c', '#fff3c4', '#ff7b89'],
      ['#7ce8ff', '#d8f8ff', '#a89bff'],
      ['#ff87a8', '#ffd15c', '#7ef2a6'],
    ];
    const pal = palettes[Math.floor(Math.random() * palettes.length)];
    spawnBurst(x, y, pal, 24, 1.18);
  }

  // ── 像素绘制基元 ───────────────────────────────────────────────────────────
  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // ── Round 53: 复古手绘蜡笔颗粒纹理 + 霜白毛边明信片画框离屏缓存（<0.15ms/帧）──
  const skiGrainCache = document.createElement('canvas');
  skiGrainCache.width = 320; skiGrainCache.height = 150;
  const sgCtx = skiGrainCache.getContext('2d');
  if (sgCtx) {
    const id = sgCtx.createImageData(320, 150);
    const d = id.data;
    let seed = 532026;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let y = 0; y < 150; y++) {
      for (let x = 0; x < 320; x++) {
        const i = (y * 320 + x) * 4;
        const g = rnd() > 0.5 ? 255 : 0;
        const edgeX = Math.min(x, 319 - x);
        const edgeY = Math.min(y, 149 - y);
        const edge = Math.min(edgeX, edgeY);
        if (edge < 8) {
          const frostP = (8 - edge) / 8;
          if (rnd() < frostP * 0.92 + (edge < 3 ? 0.85 : 0)) {
            d[i] = 246; d[i + 1] = 249; d[i + 2] = 255;
            d[i + 3] = Math.min(240, Math.round((edge < 3 ? 235 : 175 * frostP)));
            continue;
          }
        }
        d[i] = g; d[i + 1] = g; d[i + 2] = g;
        d[i + 3] = 16;
      }
    }
    sgCtx.putImageData(id, 0, 0);
  }

  const SKI_Y_LEFT = 266;
  const SKI_Y_RIGHT = 152;
  const SKI_TREE_X = 374;
  function skiSlopeY(x) {
    return SKI_Y_LEFT + (SKI_Y_RIGHT - SKI_Y_LEFT) * (x / W);
  }
  const SKI_SLOPE_ANG = Math.atan2(SKI_Y_RIGHT - SKI_Y_LEFT, W);

  function spawnSkiRunner(isManual) {
    if (!state.ski) return;
    if (state.ski.skiers.length >= 4) return;
    state.ski.skiers.push({
      x: W + 18,
      vx: isManual ? -268 : -238,
      passedTree: false,
      scarfPhase: Math.random() * 6.28,
    });
    if (isManual) SFX.skiSwoosh();
  }

  function spawnSkiSnowSpray(x, y, count, toTree) {
    const sk = state.ski;
    for (let i = 0; i < count; i++) {
      const ang = toTree
        ? (-Math.PI * 0.68 + (Math.random() - 0.5) * 0.85)
        : (-Math.PI * 0.22 + (Math.random() - 0.5) * 0.65);
      const sp = (toTree ? 75 : 52) + Math.random() * (toTree ? 95 : 58);
      sk.spray.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * sp + (toTree ? 18 : 42),
        vy: Math.sin(ang) * sp - (toTree ? 34 : 18),
        life: 0.45 + Math.random() * 0.55,
        maxLife: 1.0,
        r: 1.4 + Math.random() * 2.4,
      });
    }
  }

  function lerpRgb(c1, c2, t) {
    const f = Math.max(0, Math.min(1, t));
    const r = Math.round(c1[0] + (c2[0] - c1[0]) * f);
    const g = Math.round(c1[1] + (c2[1] - c1[1]) * f);
    const b = Math.round(c1[2] + (c2[2] - c1[2]) * f);
    return `rgb(${r},${g},${b})`;
  }

  function drawRetroSnowflake(cx, cy, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    const ir = Math.max(1, Math.round(r));
    if (ir <= 2) {
      ctx.fillRect(Math.round(cx - ir * 0.5), Math.round(cy - ir * 0.5), ir, ir);
    } else {
      ctx.fillRect(Math.round(cx - ir), Math.round(cy - 1), ir * 2 + 1, 2);
      ctx.fillRect(Math.round(cx - 1), Math.round(cy - ir), 2, ir * 2 + 1);
      const d = Math.max(1, Math.round(ir * 0.65));
      ctx.fillRect(Math.round(cx - d), Math.round(cy - d), 2, 2);
      ctx.fillRect(Math.round(cx + d - 1), Math.round(cy - d), 2, 2);
      ctx.fillRect(Math.round(cx - d), Math.round(cy + d - 1), 2, 2);
      ctx.fillRect(Math.round(cx + d - 1), Math.round(cy + d - 1), 2, 2);
    }
    ctx.restore();
  }

  function drawSkiStoryScene(p, t) {
    const sk = state.ski;
    const rb = sk.redBlend;

    // 1) 天空渐变：冷钴蓝冬夜 -> 暮紫过渡 -> 浓郁复古圣诞酒红
    const skyTopBlue = [10, 42, 138], skyBotBlue = [28, 86, 206];
    const skyTopMid  = [48, 34, 96],  skyBotMid  = [74, 48, 122];
    const skyTopRed  = [96, 16, 24],  skyBotRed  = [148, 30, 36];
    let topCol, botCol;
    if (rb < 0.45) {
      const f = rb / 0.45;
      topCol = lerpRgb(skyTopBlue, skyTopMid, f);
      botCol = lerpRgb(skyBotBlue, skyBotMid, f);
    } else {
      const f = (rb - 0.45) / 0.55;
      topCol = lerpRgb(skyTopMid, skyTopRed, f);
      botCol = lerpRgb(skyBotMid, skyBotRed, f);
    }
    const gSky = ctx.createLinearGradient(0, 0, 0, H);
    gSky.addColorStop(0, topCol);
    gSky.addColorStop(0.75, botCol);
    gSky.addColorStop(1, botCol);
    ctx.fillStyle = gSky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = rb > 0.5
      ? `rgba(74, 12, 20, ${(0.28 + 0.10 * rb).toFixed(2)})`
      : `rgba(14, 52, 148, ${(0.34 * (1 - rb)).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(0, 235);
    ctx.quadraticCurveTo(155, 118, 320, 178);
    ctx.quadraticCurveTo(475, 112, W, 162);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // 2) 斜切雪坡：纯冬雪白 -> 圣诞红夜薄荷青白霜光
    const slopeTop = lerpRgb([246, 250, 255], [216, 242, 228], rb);
    const slopeBot = lerpRgb([228, 240, 254], [190, 228, 210], rb);
    const gSlope = ctx.createLinearGradient(0, SKI_Y_RIGHT, 0, H);
    gSlope.addColorStop(0, slopeTop);
    gSlope.addColorStop(1, slopeBot);
    ctx.fillStyle = gSlope;
    ctx.beginPath();
    ctx.moveTo(0, SKI_Y_LEFT);
    ctx.lineTo(W, SKI_Y_RIGHT);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = lerpRgb([192, 218, 248], [164, 210, 190], rb);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, SKI_Y_LEFT + 1);
    ctx.lineTo(W, SKI_Y_RIGHT + 1);
    ctx.stroke();

    // 斜坡下沿纤细星光进度丝带
    ctx.save();
    ctx.strokeStyle = rb > 0.5 ? 'rgba(255, 224, 148, 0.25)' : 'rgba(26, 78, 174, 0.18)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(28, SKI_Y_LEFT + 14);
    ctx.lineTo(W - 28, SKI_Y_RIGHT + 14);
    ctx.stroke();
    const progEndX = 28 + (W - 56) * Math.max(0.02, p);
    const progEndY = skiSlopeY(progEndX) + 14;
    ctx.strokeStyle = rb > 0.5 ? '#ffd468' : '#3a84e8';
    ctx.beginPath();
    ctx.moveTo(28, SKI_Y_LEFT + 14);
    ctx.lineTo(progEndX, progEndY);
    ctx.stroke();
    ctx.restore();

    // 3) 斜坡松树（弹性摇晃 + 6 层蓬松积雪 + 彩灯 + 顶星三层光环）
    const treeX = SKI_TREE_X;
    const treeBaseY = skiSlopeY(treeX) + 3;
    const treeH = 134;
    const treeTopY = treeBaseY - treeH;

    ctx.fillStyle = rb > 0.5 ? 'rgba(92, 138, 122, 0.28)' : 'rgba(130, 168, 224, 0.32)';
    ctx.beginPath();
    ctx.ellipse(treeX - 10, treeBaseY + 2, 34, 6, SKI_SLOPE_ANG, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(treeX, treeBaseY);
    ctx.rotate(sk.treeSway);

    ctx.fillStyle = '#4f2f1e';
    ctx.fillRect(-5, -18, 10, 20);
    ctx.fillStyle = '#381f12';
    ctx.fillRect(0, -18, 5, 20);

    const tiers = [
      { y: -20, w: 48, h: 28 },
      { y: -39, w: 42, h: 27 },
      { y: -58, w: 36, h: 25 },
      { y: -76, w: 29, h: 23 },
      { y: -94, w: 22, h: 21 },
      { y: -111, w: 14, h: 22 },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const tr = tiers[i];
      ctx.fillStyle = i % 2 === 0 ? '#144c2e' : '#1b5f39';
      ctx.beginPath();
      ctx.moveTo(0, tr.y - tr.h);
      ctx.lineTo(-tr.w * 0.52, tr.y - tr.h * 0.44);
      ctx.lineTo(-tr.w * 0.36, tr.y - tr.h * 0.36);
      ctx.lineTo(-tr.w, tr.y + 2);
      ctx.lineTo(-tr.w * 0.38, tr.y - 3);
      ctx.lineTo(0, tr.y + 3);
      ctx.lineTo(tr.w * 0.38, tr.y - 3);
      ctx.lineTo(tr.w, tr.y + 2);
      ctx.lineTo(tr.w * 0.36, tr.y - tr.h * 0.36);
      ctx.lineTo(tr.w * 0.52, tr.y - tr.h * 0.44);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#247547';
      ctx.beginPath();
      ctx.moveTo(0, tr.y - tr.h);
      ctx.lineTo(tr.w * 0.52, tr.y - tr.h * 0.44);
      ctx.lineTo(tr.w * 0.88, tr.y - 1);
      ctx.lineTo(0, tr.y - 4);
      ctx.closePath();
      ctx.fill();

      const tierThr = i * 0.14;
      const cov = Math.max(0, Math.min(1, (sk.snowCover - tierThr) / 0.24));
      if (cov > 0.02) {
        ctx.fillStyle = lerpRgb([244, 249, 255], [248, 252, 248], rb);
        const sw = tr.w * (0.36 + 0.46 * cov);
        const sy = tr.y - tr.h * 0.22;
        ctx.beginPath();
        ctx.ellipse(-sw * 0.38, sy + 2, Math.max(4, sw * 0.42), 3.6 + cov * 2.4, -0.14, 0, Math.PI * 2);
        ctx.ellipse(sw * 0.36, sy + 1, Math.max(4, sw * 0.40), 3.4 + cov * 2.2, 0.14, 0, Math.PI * 2);
        ctx.ellipse(0, sy - 2, Math.max(4, sw * 0.34), 3.2 + cov * 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (rb > 0.12) {
      const bulbs = [
        [-22, -26, '#ff5c6c'], [16, -24, '#ffd666'], [-4, -34, '#fff2b8'],
        [-18, -46, '#ffd666'], [19, -48, '#ff5c6c'], [2, -56, '#7af5b4'],
        [-14, -68, '#ff7382'], [12, -70, '#ffd666'], [-3, -84, '#fff2b8'],
        [8, -94, '#ff5c6c'], [-7, -100, '#ffd666'],
      ];
      for (let i = 0; i < bulbs.length; i++) {
        const [bx, by, col] = bulbs[i];
        const tw = 0.65 + 0.35 * Math.sin(t * 5.2 + i * 1.4);
        ctx.globalAlpha = Math.min(1, rb * 1.2) * tw;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(bx, by, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (sk.starGlow > 0.01) {
      const sg = sk.starGlow;
      const pulse = 1.0 + 0.08 * Math.sin(t * 6.0);
      const starY = -treeH + 1;
      for (let r = 3; r >= 1; r--) {
        const rad = (10 + r * 11) * sg * pulse;
        const grd = ctx.createRadialGradient(0, starY, 1, 0, starY, rad);
        grd.addColorStop(0, `rgba(255, 246, 198, ${(0.55 * sg / r).toFixed(2)})`);
        grd.addColorStop(0.55, `rgba(255, 206, 86, ${(0.28 * sg / r).toFixed(2)})`);
        grd.addColorStop(1, 'rgba(255, 190, 60, 0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(0, starY, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath();
      const outerR = (8.5 + 2.5 * Math.sin(t * 5)) * Math.min(1, sg * 1.15);
      const innerR = outerR * 0.44;
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 === 0 ? outerR : innerR;
        const sx = Math.cos(a) * rr;
        const sy = starY + Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 4) 跃向树顶的亮白流星光球
    if (sk.starBall.active && !sk.starBall.arrived) {
      for (const tr of sk.starTrail) {
        ctx.globalAlpha = Math.max(0, tr.life / 0.45);
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const bt = sk.starBall.t;
      const p0x = 96, p0y = skiSlopeY(96) - 8;
      const p1x = 225, p1y = 26;
      const p2x = treeX, p2y = treeTopY + 1;
      const omt = 1 - bt;
      const bx = omt * omt * p0x + 2 * omt * bt * p1x + bt * bt * p2x;
      const by = omt * omt * p0y + 2 * omt * bt * p1y + bt * bt * p2y;
      const bGrd = ctx.createRadialGradient(bx, by, 1, bx, by, 12);
      bGrd.addColorStop(0, 'rgba(255,255,235,0.95)');
      bGrd.addColorStop(0.5, 'rgba(255,226,132,0.45)');
      bGrd.addColorStop(1, 'rgba(255,226,132,0)');
      ctx.fillStyle = bGrd;
      ctx.beginPath();
      ctx.arc(bx, by, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5) 红衣圣诞帽滑雪小人
    for (const r of sk.skiers) {
      const sy = skiSlopeY(r.x);
      ctx.save();
      ctx.translate(r.x, sy);
      ctx.rotate(SKI_SLOPE_ANG);
      ctx.fillStyle = '#4e2d1d';
      ctx.fillRect(-13, -2, 24, 3);
      ctx.fillStyle = '#d93848';
      ctx.fillRect(-15, -3, 4, 2);
      ctx.fillStyle = '#d92b3a';
      ctx.beginPath();
      ctx.ellipse(0, -10, 7, 8, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-7, -6, 13, 3);
      ctx.fillStyle = '#ffe0c4';
      ctx.beginPath();
      ctx.arc(-3, -18, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d92b3a';
      ctx.beginPath();
      ctx.moveTo(-8, -20);
      ctx.lineTo(1, -21);
      ctx.lineTo(10, -25 + Math.sin(t * 14 + r.scarfPhase) * 2);
      ctx.lineTo(-4, -17);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(10, -25 + Math.sin(t * 14 + r.scarfPhase) * 2, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6) 滑雪扬雪粒子
    for (const sp of sk.spray) {
      ctx.globalAlpha = Math.max(0, Math.min(1, sp.life / sp.maxLife));
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 7) 红夜复古漫天雪花
    const activeFlakes = Math.round(10 + rb * (sk.redSnow.length - 10));
    for (let i = 0; i < activeFlakes; i++) {
      const fl = sk.redSnow[i];
      drawRetroSnowflake(fl.x, fl.y, fl.r, 0.45 + 0.50 * rb);
    }

    // 8) 复古蜡笔颗粒 + 霜白毛边画框
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(skiGrainCache, 0, 0, W, H);
    ctx.restore();
  }

  // ── 静态夜空与远山雪地双层离屏缓存（每帧仅 2 次 drawImage，省 65%+ 2D 重绘开销）──
  const skyCache = document.createElement('canvas');
  skyCache.width = W; skyCache.height = H;
  const skyCtx = skyCache.getContext('2d');
  if (skyCtx) {
    skyCtx.imageSmoothingEnabled = false;
    const grad = skyCtx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#07152e');
    grad.addColorStop(0.56, '#102852');
    grad.addColorStop(0.84, '#1b3b6b');
    grad.addColorStop(1, '#122645');
    skyCtx.fillStyle = grad;
    skyCtx.fillRect(0, 0, W, H);
    // 柔和弯月
    skyCtx.fillStyle = 'rgba(255, 241, 194, 0.14)';
    skyCtx.fillRect(566, 26, 18, 18);
    skyCtx.fillStyle = '#fff0be';
    skyCtx.fillRect(569, 29, 12, 12);
    skyCtx.fillStyle = '#0a1c3d';
    skyCtx.fillRect(573, 28, 10, 10);
  }

  const sceneryCache = document.createElement('canvas');
  sceneryCache.width = W; sceneryCache.height = H;
  const scCtx = sceneryCache.getContext('2d');
  if (scCtx) {
    scCtx.imageSmoothingEnabled = false;
    // 远景冰川雪山轮廓
    scCtx.fillStyle = '#152e56';
    scCtx.beginPath();
    scCtx.moveTo(0, 222);
    scCtx.lineTo(54, 146);
    scCtx.lineTo(122, 188);
    scCtx.lineTo(206, 132);
    scCtx.lineTo(298, 192);
    scCtx.lineTo(392, 142);
    scCtx.lineTo(486, 184);
    scCtx.lineTo(568, 136);
    scCtx.lineTo(W, 182);
    scCtx.lineTo(W, 226);
    scCtx.lineTo(0, 226);
    scCtx.closePath();
    scCtx.fill();

    // 雪山高光积雪帽
    const caps = [
      [54, 146, 22],
      [206, 132, 28],
      [392, 142, 24],
      [568, 136, 26],
    ];
    scCtx.fillStyle = 'rgba(218, 236, 255, 0.35)';
    for (const [cx, cy, r] of caps) {
      scCtx.beginPath();
      scCtx.moveTo(cx, cy);
      scCtx.lineTo(cx - r * 0.72, cy + r);
      scCtx.lineTo(cx - r * 0.2, cy + r * 0.74);
      scCtx.lineTo(cx + r * 0.18, cy + r * 0.92);
      scCtx.lineTo(cx + r * 0.76, cy + r * 0.96);
      scCtx.closePath();
      scCtx.fill();
    }

    // 远景针叶松树
    for (const tr of bgTrees) {
      const w = Math.round(16 * tr.s);
      scCtx.fillStyle = '#3e2c22';
      scCtx.fillRect(Math.round(tr.x - 2), Math.round(tr.y - 4), 4, 6);
      for (let i = 0; i < 3; i++) {
        const tw = Math.round(w * (1 - i * 0.24));
        const ty = Math.round(tr.y - 10 * tr.s - i * 7 * tr.s);
        scCtx.fillStyle = '#194246';
        scCtx.fillRect(Math.round(tr.x - tw / 2), ty, tw, Math.round(7 * tr.s));
        scCtx.fillStyle = '#dceeff';
        scCtx.fillRect(Math.round(tr.x - tw / 2 + 1), ty, tw - 2, Math.max(2, Math.round(2 * tr.s)));
      }
    }

    // 前景雪地地坪
    scCtx.fillStyle = '#dbeafc'; scCtx.fillRect(0, 218, W, 82);
    scCtx.fillStyle = '#f4faff'; scCtx.fillRect(0, 218, W, 4);
    scCtx.fillStyle = '#c3d9f5'; scCtx.fillRect(0, 256, W, 44);
    scCtx.fillStyle = '#a9c5ea'; scCtx.fillRect(0, 274, W, 26);
  }

  function drawBackground(t) {
    // 1) 离屏夜空 + 弯月
    ctx.drawImage(skyCache, 0, 0);

    // 2) 轻量动态像素极光带（12px 步进，减少 33% 循环与 fillRect 调用）
    for (let band = 0; band < 2; band++) {
      const colMain = band === 0 ? 'rgba(72, 224, 186, 0.09)' : 'rgba(130, 152, 255, 0.08)';
      const colHi = band === 0 ? 'rgba(130, 255, 224, 0.06)' : 'rgba(182, 152, 255, 0.05)';
      for (let x = 0; x < W; x += 12) {
        const wave = Math.sin(x * 0.014 + t * (0.7 + band * 0.25) + band * 2.1) * 14
          + Math.cos(x * 0.029 - t * 0.45) * 6;
        const baseY = Math.round(44 + band * 26 + wave);
        const h = Math.round(24 + Math.sin(x * 0.02 + t) * 8);
        ctx.fillStyle = colMain;
        ctx.fillRect(x, baseY, 12, h);
        ctx.fillStyle = colHi;
        ctx.fillRect(x, baseY + 5, 12, Math.round(h * 0.45));
      }
    }

    // 3) 闪烁星星
    for (const s of stars) {
      const alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.fillStyle = `rgba(244, 249, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    // 4) 离屏远山 + 积雪帽 + 松树 + 雪地地坪
    ctx.drawImage(sceneryCache, 0, 0);
  }

  function drawMiniPine(x, baseY, s) {
    const w = Math.round(16 * s);
    const h = Math.round(24 * s);
    px(x - 2, baseY - 4, 4, 6, '#3e2c22');
    for (let i = 0; i < 3; i++) {
      const tw = Math.round(w * (1 - i * 0.24));
      const ty = baseY - 10 * s - i * 7 * s;
      px(x - tw / 2, ty, tw, Math.round(7 * s), '#194246');
      px(x - tw / 2 + 1, ty, tw - 2, Math.max(2, Math.round(2 * s)), '#dceeff');
    }
  }

  // ── 像素小木屋（方案二沿路小屋） ───────────────────────────────────────────
  function drawVillageHouse(x, y, lit) {
    // 墙体
    px(x - 13, y - 16, 26, 16, '#5c3b29');
    px(x - 11, y - 14, 22, 14, '#704933');
    // 尖顶与厚雪
    px(x - 16, y - 20, 32, 4, '#8d2b35');
    px(x - 13, y - 24, 26, 4, '#a63440');
    px(x - 8, y - 27, 16, 3, '#b83d4a');
    px(x - 16, y - 22, 32, 3, '#eef6ff');
    px(x - 11, y - 26, 22, 3, '#ffffff');
    // 烟囱
    px(x + 6, y - 31, 5, 7, '#4f3b38');
    px(x + 5, y - 32, 7, 2, '#f5faff');
    // 暖窗
    const winCol = lit ? '#ffd66b' : '#2a3d5f';
    const winGlow = lit ? 'rgba(255, 214, 107, 0.25)' : 'rgba(0,0,0,0)';
    if (lit) px(x - 10, y - 13, 20, 10, winGlow);
    px(x - 8, y - 11, 6, 6, winCol);
    px(x + 2, y - 11, 6, 6, winCol);
    px(x - 5, y - 11, 1, 6, '#5c3b29');
    px(x + 5, y - 11, 1, 6, '#5c3b29');
  }

  // ── 像素泰迪小熊（双方案共用） ─────────────────────────────────────────────
  function drawTeddyBear(x, y, opts) {
    const o = opts || {};
    const hop = o.hop || 0;
    const wave = o.wave || 0;
    const facing = o.facing || 1; // 1 = 向右，-1 = 向左
    const run = o.run || 0;
    const by = y - hop;

    ctx.save();
    ctx.translate(Math.round(x), Math.round(by));
    ctx.scale(facing, 1);

    // 脚底雪影
    px(-9, hop - 1, 18, 3, 'rgba(32, 58, 99, 0.24)');

    // 腿脚（奔跑摆动）
    const legA = Math.round(Math.sin(run) * 3);
    px(-6, -7 + legA, 5, 7, '#7d4a26');
    px(1, -7 - legA, 5, 7, '#7d4a26');
    px(-6, -2 + legA, 5, 2, '#d8b48c');
    px(1, -2 - legA, 5, 2, '#d8b48c');

    // 圆滚滚身躯
    px(-8, -19, 16, 13, '#8f552b');
    px(-6, -18, 12, 11, '#a36434');
    px(-4, -15, 8, 7, '#dfb98e');

    // 红色围巾
    px(-8, -20, 16, 3, '#e03344');
    px(-7, -20, 3, 3, '#fff3dc');
    px(1, -20, 3, 3, '#fff3dc');
    px(4, -18, 3, 6, '#e03344');
    px(4, -15, 3, 2, '#fff3dc');

    // 手臂（招手/奔跑）
    const armY = wave ? -22 - Math.round(Math.sin(wave) * 3) : -16 + Math.round(Math.cos(run) * 2);
    px(-11, -16 - Math.round(Math.cos(run) * 2), 4, 6, '#8f552b');
    px(7, armY, 4, 6, '#8f552b');

    // 大圆头 + 双圆耳
    px(-9, -33, 5, 5, '#7d4a26');
    px(4, -33, 5, 5, '#7d4a26');
    px(-8, -32, 3, 3, '#c89262');
    px(5, -32, 3, 3, '#c89262');
    px(-8, -31, 16, 12, '#a36434');
    px(-7, -32, 14, 13, '#a36434');

    // 圣诞毛线帽
    px(-7, -34, 14, 3, '#f4f8ff');
    px(-5, -38, 10, 4, '#2c8e54');
    px(-3, -40, 6, 2, '#e03344');
    px(-1, -42, 3, 3, '#ffffff');

    // 呆萌五官
    px(-4, -27, 2, 2, '#1f1515');
    px(3, -27, 2, 2, '#1f1515');
    px(-4, -27, 1, 1, '#ffffff');
    px(3, -27, 1, 1, '#ffffff');
    px(-3, -25, 7, 4, '#ecd0ab');
    px(0, -25, 2, 2, '#4a2615');
    // 腮红
    px(-6, -24, 2, 1, '#ff8e9e');
    px(5, -24, 2, 1, '#ff8e9e');

    ctx.restore();
  }

  // ── 像素圣诞老人 + 驯鹿雪橇 ────────────────────────────────────────────────
  function drawSantaSleigh(x, y, t) {
    const bob = Math.sin(t * 5.2) * 2.5;
    const sx = Math.round(x);
    const sy = Math.round(y + bob);

    // 金色缰绳
    ctx.strokeStyle = 'rgba(255, 217, 118, 0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx + 10, sy - 6);
    ctx.lineTo(sx + 56, sy - 5);
    ctx.stroke();

    // 2 只奔跑驯鹿
    for (let r = 0; r < 2; r++) {
      const rx = sx + 28 + r * 26;
      const ry = sy - 2 + Math.sin(t * 9 + r * 1.4) * 2;
      const stride = Math.round(Math.sin(t * 13 + r * 1.6) * 3);
      // 身体
      px(rx - 7, ry - 5, 14, 6, '#9e6234');
      px(rx - 5, ry - 4, 10, 4, '#b57441');
      // 红色铃铛项圈
      px(rx + 4, ry - 5, 3, 6, '#e03344');
      px(rx + 5, ry - 2, 2, 2, '#ffd15c');
      // 脖颈与头
      px(rx + 5, ry - 10, 4, 6, '#9e6234');
      px(rx + 6, ry - 11, 7, 5, '#b57441');
      // 鹿角
      px(rx + 7, ry - 15, 2, 4, '#e3c499');
      px(rx + 5, ry - 16, 2, 2, '#e3c499');
      px(rx + 9, ry - 16, 2, 2, '#e3c499');
      // 领头驯鹿鲁道夫发光红鼻子
      if (r === 1) {
        px(rx + 12, ry - 10, 5, 5, 'rgba(255, 64, 80, 0.35)');
        px(rx + 13, ry - 9, 3, 3, '#ff3347');
      } else {
        px(rx + 13, ry - 9, 2, 2, '#3b2416');
      }
      // 四肢奔跑
      px(rx - 6 + stride, ry + 1, 2, 5, '#6e4020');
      px(rx - 2 - stride, ry + 1, 2, 5, '#6e4020');
      px(rx + 3 + stride, ry + 1, 2, 5, '#6e4020');
      px(rx + 6 - stride, ry + 1, 2, 5, '#6e4020');
    }

    // 雪橇金色滑轨
    px(sx - 22, sy + 4, 34, 2, '#ffd15c');
    px(sx + 10, sy + 1, 4, 3, '#ffd15c');
    px(sx + 13, sy - 1, 3, 2, '#ffeaa8');
    px(sx - 16, sy, 2, 4, '#d99526');
    px(sx + 4, sy, 2, 4, '#d99526');

    // 雪橇深红车厢 + 礼物袋
    px(sx - 20, sy - 6, 28, 8, '#c92638');
    px(sx - 18, sy - 8, 24, 3, '#e53847');
    px(sx - 19, sy - 6, 26, 2, '#ffd15c');
    // 车尾鼓鼓麻布礼物袋
    px(sx - 21, sy - 15, 11, 10, '#8d5b34');
    px(sx - 19, sy - 17, 7, 3, '#a87043');
    px(sx - 17, sy - 19, 4, 3, '#2fa357');
    px(sx - 13, sy - 18, 4, 3, '#ffd15c');

    // 圣诞老人
    px(sx - 6, sy - 15, 11, 9, '#e03344');
    px(sx - 6, sy - 10, 11, 2, '#241a1e');
    px(sx - 2, sy - 10, 3, 2, '#ffd15c');
    // 头 + 蓬松白胡子 + 圣诞帽
    px(sx - 4, sy - 21, 7, 6, '#ffd2b3');
    px(sx - 5, sy - 17, 9, 5, '#ffffff');
    px(sx - 3, sy - 14, 5, 2, '#edf4ff');
    px(sx - 5, sy - 23, 9, 2, '#ffffff');
    px(sx - 4, sy - 26, 7, 3, '#e03344');
    px(sx - 7, sy - 25, 3, 2, '#e03344');
    px(sx - 9, sy - 24, 3, 3, '#ffffff');
    // 挥动的手臂
    const waveY = Math.round(Math.sin(t * 7) * 2);
    px(sx + 4, sy - 16 + waveY, 4, 4, '#e03344');
    px(sx + 6, sy - 17 + waveY, 3, 3, '#ffffff');
  }

  // ── 像素包装礼盒 ───────────────────────────────────────────────────────────
  function drawGiftBox(x, y, theme, scale, hover, bounce) {
    const s = scale || 1;
    const w = Math.round(20 * s);
    const h = Math.round(16 * s);
    const gx = Math.round(x - w / 2);
    const gy = Math.round(y - h - bounce);

    if (hover) {
      ctx.fillStyle = theme.glow;
      ctx.beginPath();
      ctx.arc(Math.round(x), Math.round(gy + h * 0.5), 16 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 盒身阴影 & 主体
    px(gx, gy + 4 * s, w, h - 4 * s, theme.shade);
    px(gx + 1, gy + 4 * s, w - 3, h - 5 * s, theme.body);
    // 盒盖
    px(gx - 1, gy, w + 2, 5 * s, theme.body);
    px(gx - 1, gy + 4 * s, w + 2, 1, theme.shade);
    // 十字丝带
    px(Math.round(x - 2 * s), gy, Math.round(4 * s), h, theme.ribbon);
    px(gx, Math.round(gy + h * 0.52), w, Math.round(3 * s), theme.ribbon);
    // 顶部蝴蝶结
    px(Math.round(x - 6 * s), gy - 4 * s, Math.round(5 * s), Math.round(4 * s), theme.bow);
    px(Math.round(x + 1 * s), gy - 4 * s, Math.round(5 * s), Math.round(4 * s), theme.bow);
    px(Math.round(x - 2 * s), gy - 3 * s, Math.round(4 * s), Math.round(3 * s), theme.ribbon);
  }

  // ── 直接显示在进度条上的 16×16 无文字像素礼物 ──────────────────────────────
  function drawOpenedPixelGift(gift, t) {
    const pop = Math.min(1, gift.openT / 0.35);
    // 弹性过冲缩放
    const elastic = pop < 1
      ? 1 + Math.sin(pop * Math.PI) * 0.28 - (1 - pop) * 0.65
      : 1;
    const floatY = Math.sin(t * 3.4 + gift.idx * 1.1) * 2.5 + gift.bounce;
    const size = Math.round(34 * elastic);
    const cx = Math.round(gift.x);
    const cy = Math.round(TRACK_Y - 26 - floatY);

    // 柔和暖色光晕底盘（衬托像素礼物）
    const glowR = 21 + Math.sin(t * 4 + gift.idx) * 2;
    const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, glowR);
    rg.addColorStop(0, gift.theme.glow);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // 进度条节点上的底座小彩盒残底（视觉锚定在进度条上）
    px(cx - 8, TRACK_Y - 5, 16, 5, gift.theme.shade);
    px(cx - 7, TRACK_Y - 5, 14, 4, gift.theme.body);
    px(cx - 2, TRACK_Y - 5, 4, 5, gift.theme.ribbon);

    // 16×16 清晰像素礼物图标（完全无文字）
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(giftCanvases[gift.idx], Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);

    // 专属动态微细节：水晶球闪雪 / 热可可与火车冒热气 / 星芒闪烁
    if (gift.idx === 3) {
      const sx1 = cx - 4 + Math.round(Math.sin(t * 3.1) * 4);
      const sy1 = cy - 5 + Math.round(((t * 12) % 8));
      px(sx1, sy1, 2, 2, '#ffffff');
    } else if (gift.idx === 5 || gift.idx === 2) {
      const stY = cy - 19 - Math.round((t * 14 + gift.idx * 5) % 8);
      const stX = gift.idx === 2 ? cx - 7 : cx - 2 + Math.round(Math.sin(t * 4) * 2);
      px(stX, stY, 2, 2, 'rgba(255, 252, 240, 0.72)');
    }
    const sparkPhase = (t * 2.5 + gift.idx * 0.9) % 1;
    if (sparkPhase < 0.45) {
      const sx = cx + (gift.idx % 2 ? 13 : -15);
      const sy = cy - 13;
      px(sx, sy, 2, 2, '#fff5b8');
    }
  }

  // ── 方案一元素：左雪山、大雪球、高大圣诞树、木屋 ───────────────────────────
  function drawTallChristmasTree(x, baseY, lit, t) {
    // 树干
    px(x - 5, baseY - 12, 10, 14, '#5c361d');
    const layers = [
      { w: 46, h: 18, y: baseY - 24 },
      { w: 38, h: 18, y: baseY - 38 },
      { w: 30, h: 17, y: baseY - 52 },
      { w: 20, h: 15, y: baseY - 64 },
      { w: 12, h: 12, y: baseY - 74 },
    ];
    for (const l of layers) {
      px(x - l.w / 2, l.y, l.w, l.h, '#1a5c3c');
      px(x - l.w / 2 + 2, l.y + 2, l.w - 4, l.h - 4, '#24754d');
      px(x - l.w / 2, l.y, l.w, 3, '#eef6ff');
    }

    // 顶星
    const starCol = lit ? '#ffe066' : '#8da5c4';
    if (lit) {
      ctx.fillStyle = 'rgba(255, 224, 102, 0.36)';
      ctx.beginPath();
      ctx.arc(x, baseY - 80, 15 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    px(x - 3, baseY - 83, 6, 6, starCol);
    px(x - 1, baseY - 86, 2, 12, starCol);
    px(x - 6, baseY - 81, 12, 2, starCol);

    // 彩灯（撞击后璀璨点亮）
    const bulbs = [
      [-14, -18, '#ff4d5e'], [11, -20, '#ffd15c'], [0, -28, '#66d9ff'],
      [-11, -34, '#ffd15c'], [10, -37, '#ff77a8'], [-6, -48, '#7ef2a6'],
      [7, -50, '#ff4d5e'], [0, -61, '#ffd15c'],
    ];
    for (let i = 0; i < bulbs.length; i++) {
      const [bx, by, col] = bulbs[i];
      if (lit) {
        const blink = 0.65 + 0.35 * Math.sin(t * 7 + i * 1.1);
        ctx.fillStyle = col;
        ctx.globalAlpha = blink;
        px(x + bx - 2, baseY + by - 2, 6, 6, col);
        ctx.globalAlpha = 1;
        px(x + bx, baseY + by, 2, 2, '#ffffff');
      } else {
        px(x + bx, baseY + by, 2, 2, '#355c54');
      }
    }
  }

  function drawCozyCabin(x, baseY, bearInside, t) {
    // 暖光散射
    if (bearInside) {
      const rg = ctx.createRadialGradient(x, baseY - 22, 4, x, baseY - 22, 44);
      rg.addColorStop(0, 'rgba(255, 206, 112, 0.38)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, baseY - 22, 44, 0, Math.PI * 2);
      ctx.fill();
    }
    // 原木墙体
    px(x - 24, baseY - 30, 48, 30, '#6a3e25');
    for (let row = 0; row < 6; row++) {
      px(x - 24, baseY - 30 + row * 5, 48, 1, '#4c2a17');
    }
    // 双坡厚雪屋顶
    px(x - 29, baseY - 35, 58, 6, '#a8323e');
    px(x - 24, baseY - 41, 48, 6, '#be3b48');
    px(x - 16, baseY - 46, 32, 5, '#cf4552');
    px(x - 29, baseY - 37, 58, 4, '#eef6ff');
    px(x - 21, baseY - 43, 42, 4, '#ffffff');
    // 烟囱与白烟
    px(x + 12, baseY - 52, 8, 12, '#5a433e');
    px(x + 11, baseY - 54, 10, 3, '#ffffff');
    for (let i = 0; i < 3; i++) {
      const sy = baseY - 58 - ((t * 14 + i * 9) % 24);
      const sx = x + 15 + Math.sin(t * 2.5 + i) * 3;
      px(sx, sy, 4, 4, 'rgba(240, 248, 255, 0.45)');
    }
    // 门与暖窗
    px(x - 6, baseY - 18, 12, 18, bearInside ? '#ffd873' : '#4a2714');
    px(x + 3, baseY - 10, 2, 2, '#ffd15c');
    px(x - 19, baseY - 21, 9, 9, '#ffd873');
    px(x + 10, baseY - 21, 9, 9, '#ffd873');
    px(x - 15, baseY - 21, 1, 9, '#6a3e25');
    px(x + 14, baseY - 21, 1, 9, '#6a3e25');
    px(x - 19, baseY - 17, 9, 1, '#6a3e25');
    px(x + 10, baseY - 17, 9, 1, '#6a3e25');
  }

  function drawRollingSnowball(x, y, radius, rot) {
    const r = Math.round(radius);
    const cx = Math.round(x);
    const cy = Math.round(y - r);

    // 阴影
    px(cx - r * 0.85, y - 1, r * 1.7, 4, 'rgba(30, 58, 102, 0.28)');

    // 像素圆球主体
    for (let dy = -r; dy <= r; dy += 2) {
      const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
      px(cx - half, cy + dy, half * 2, 2, dy > r * 0.25 ? '#c8def7' : '#f4faff');
    }
    // 旋转纹路
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      const sx = cx + Math.cos(a) * r * 0.52;
      const sy = cy + Math.sin(a) * r * 0.52;
      px(sx - 2, sy - 1, 4, 3, '#a8c6ea');
    }
    // 顶部高光
    px(cx - r * 0.35, cy - r * 0.58, Math.max(4, r * 0.45), Math.max(3, r * 0.25), '#ffffff');
  }

  // ── 纯净无文字圣诞进度条轨道 ───────────────────────────────────────────────
  function drawProgressTrack(progress) {
    const p = Math.max(0, Math.min(1, progress));
    const fillW = Math.round(TRACK_W * p);

    // 轨道外框与内槽
    px(TRACK_X - 3, TRACK_Y - 3, TRACK_W + 6, TRACK_H + 6, '#1c355e');
    px(TRACK_X - 2, TRACK_Y - 2, TRACK_W + 4, TRACK_H + 4, '#8db5e6');
    px(TRACK_X, TRACK_Y, TRACK_W, TRACK_H, '#0f2344');

    // 已加载的节日红白/冰金像素进度条（零文字）
    if (fillW > 0) {
      if (state.mode === 2) {
        const grad = ctx.createLinearGradient(TRACK_X, TRACK_Y, TRACK_X + TRACK_W, TRACK_Y);
        grad.addColorStop(0, '#d93848');
        grad.addColorStop(0.55, '#f05c4f');
        grad.addColorStop(1, '#ffd15c');
        ctx.fillStyle = grad;
        ctx.fillRect(TRACK_X, TRACK_Y, fillW, TRACK_H);
        // 细斜条糖果高光
        ctx.fillStyle = 'rgba(255, 250, 232, 0.22)';
        for (let sx = TRACK_X + ((Math.floor(state.time * 24)) % 16); sx < TRACK_X + fillW - 4; sx += 16) {
          ctx.fillRect(sx, TRACK_Y + 2, 6, TRACK_H - 4);
        }
      } else {
        const grad = ctx.createLinearGradient(TRACK_X, TRACK_Y, TRACK_X + TRACK_W, TRACK_Y);
        grad.addColorStop(0, '#72b8ff');
        grad.addColorStop(0.7, '#bfe5ff');
        grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.fillRect(TRACK_X, TRACK_Y, fillW, TRACK_H);
      }
      // 顶部一条脆亮高光
      px(TRACK_X, TRACK_Y + 1, fillW, 2, 'rgba(255, 255, 255, 0.45)');
    }

    // 轨道上的 6 个礼物节点小标记（方案二）
    if (state.mode === 2) {
      for (const stop of GIFT_STOPS) {
        const nx = Math.round(TRACK_X + stop * TRACK_W);
        px(nx - 2, TRACK_Y + TRACK_H + 3, 4, 3, p >= stop ? '#ffd15c' : '#5274a3');
      }
    }
  }

  // ── 触发打开某个礼物盒 ────────────────────────────────────────────────────
  function openGift(idx, silent) {
    const g = state.gifts[idx];
    if (!g || !g.dropped) return false;
    if (g.opened) {
      g.bounce = 7;
      spawnBurst(g.x, TRACK_Y - 26, [g.theme.ribbon, '#ffffff', g.theme.bow], 10, 0.75);
      if (!silent) SFX.hop();
      return true;
    }
    g.opened = true;
    g.openT = 0;
    g.bounce = 5;
    spawnBurst(g.x, TRACK_Y - 18, [g.theme.body, g.theme.ribbon, '#ffffff', '#ffd15c'], 20, 0.95);
    if (!silent) SFX.openGift();
    return true;
  }

  function openAllGifts() {
    state.gifts.forEach((g, i) => {
      if (!g.dropped) {
        g.dropped = true;
        g.dropT = 1;
      }
      if (!g.opened) {
        setTimeout(() => {
          if (!state.destroyed && state.mode === 2) openGift(i, i > 2);
        }, i * 115);
      }
    });
  }

  // ── 主更新与渲染循环 ───────────────────────────────────────────────────────
  let lastTs = performance.now();
  let rafId = 0;

  function scheduleAutoDismissIfNeeded() {
    if (state.dismissed || state.destroyed || !state.sceneReady || state.userInteracted) return;
    if (state.autoDismissTimer) return;
    state.autoDismissTimer = setTimeout(() => {
      if (!state.userInteracted && !state.dismissed) {
        dismissLoader();
      }
    }, 1850);
  }

  function syncStatusDOM() {
    const pct = Math.min(100, Math.max(0, Math.round(state.displayProgress * 100)));
    if (stagePctEl && pct !== lastRenderedPct) {
      lastRenderedPct = pct;
      stagePctEl.textContent = `${pct}%`;
    }
    const text = state.sceneReady && pct >= 100 ? '圣诞书已就绪，点击翻开冬夜之旅' : state.stageLabel;
    if (stageTextEl && text !== lastRenderedStage) {
      lastRenderedStage = text;
      stageTextEl.textContent = text;
    }
  }

  function update(dt, realDt) {
    const rdt = realDt || dt;
    state.time += dt;

    // 阻尼缓动推进视觉进度：未就绪时在当前目标值上方允许极缓慢微动（最多 +2.5%，绝不僵死），就绪后畅快冲刺到 100%
    const effectiveTarget = state.sceneReady
      ? 1.0
      : Math.min(0.97, Math.max(state.targetProgress, state.creepCap));
    if (!state.sceneReady && state.displayProgress >= state.targetProgress - 0.004) {
      state.creepCap = Math.min(Math.min(0.97, state.targetProgress + 0.025), state.creepCap + 0.014 * rdt);
    }
    const diff = effectiveTarget - state.displayProgress;
    if (diff > 0) {
      const rate = state.sceneReady ? 2.4 : 1.35;
      const easeStep = Math.max(0.16 * rdt, diff * (1 - Math.exp(-rdt * (state.sceneReady ? 14 : 9.5))));
      state.displayProgress = Math.min(effectiveTarget, state.displayProgress + Math.min(diff, Math.max(easeStep, rate * rdt * 0.55)));
    } else if (diff < 0 && state.targetProgress < state.displayProgress) {
      state.displayProgress = state.targetProgress;
    }
    syncStatusDOM();

    const p = state.displayProgress;

    // 飘雪更新
    for (const f of snowflakes) {
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(state.time * 1.8 + f.phase) * 9) * dt;
      if (f.y > H) { f.y = -4; f.x = Math.random() * W; }
      if (f.x < -4) f.x = W + 4;
      if (f.x > W + 4) f.x = -4;
    }

    // 粒子更新
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 18);
    if (state.bearHop > 0) state.bearHop = Math.max(0, state.bearHop - dt * 42);

    if (state.mode === 3) {
      const sk = state.ski;
      const accSway = -28.0 * sk.treeSway - 4.8 * sk.treeSwayVel;
      sk.treeSwayVel += accSway * dt;
      sk.treeSway += sk.treeSwayVel * dt;

      const desiredRuns = p < 0.12 ? 1 : (p < 0.36 ? 2 : 3);
      if (sk.autoRunsSpawned < desiredRuns && sk.skiers.length === 0 && p >= sk.nextAutoRunAt && !sk.starBall.active) {
        spawnSkiRunner(false);
        sk.autoRunsSpawned += 1;
        sk.nextAutoRunAt = p + 0.22;
      }

      for (let i = sk.skiers.length - 1; i >= 0; i--) {
        const r = sk.skiers[i];
        r.x += r.vx * dt;
        const sy = skiSlopeY(r.x);
        if (Math.random() < 0.85) {
          spawnSkiSnowSpray(r.x + 12, sy - 4, 2, false);
        }
        if (!r.passedTree && r.x <= SKI_TREE_X + 10) {
          r.passedTree = true;
          sk.treeSwayVel = -1.65;
          sk.snowCover = Math.min(1.0, Math.max(sk.snowCover + 0.36, p * 1.55));
          spawnSkiSnowSpray(SKI_TREE_X + 6, sy - 6, 28, true);
          SFX.skiSwoosh();
        }
        if (r.x < -34) sk.skiers.splice(i, 1);
      }
      if (p > 0.45) sk.snowCover = Math.max(sk.snowCover, Math.min(1, (p - 0.12) / 0.50));

      for (let i = sk.spray.length - 1; i >= 0; i--) {
        const sp = sk.spray[i];
        sp.life -= dt;
        if (sp.life <= 0) { sk.spray.splice(i, 1); continue; }
        sp.vy += 155 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }

      if (p >= 0.58 && !sk.starBall.active) {
        sk.starBall.active = true;
        sk.starBall.t = 0;
        sk.starBall.arrived = false;
      }
      if (sk.starBall.active && !sk.starBall.arrived) {
        sk.starBall.t = Math.min(1, sk.starBall.t + dt * 1.35);
        const bt = sk.starBall.t;
        const p0x = 96, p0y = skiSlopeY(96) - 8;
        const p1x = 225, p1y = 26;
        const p2x = SKI_TREE_X, p2y = skiSlopeY(SKI_TREE_X) + 3 - 134 + 1;
        const omt = 1 - bt;
        sk.starTrail.push({
          x: omt * omt * p0x + 2 * omt * bt * p1x + bt * bt * p2x,
          y: omt * omt * p0y + 2 * omt * bt * p1y + bt * bt * p2y,
          life: 0.45,
          r: 2.2,
        });
        if (sk.starBall.t >= 1) {
          sk.starBall.arrived = true;
          sk.snowCover = 1.0;
          sk.treeSwayVel = 0.85;
          SFX.starChime();
          spawnBurst(p2x, p2y, ['#fff6c2', '#ffd15c', '#ffffff'], 20, 0.85);
        }
      }
      for (let i = sk.starTrail.length - 1; i >= 0; i--) {
        sk.starTrail[i].life -= dt;
        if (sk.starTrail[i].life <= 0) sk.starTrail.splice(i, 1);
      }

      if (sk.starBall.arrived || p >= 0.90) {
        sk.starGlow = Math.min(1, sk.starGlow + dt * 2.4);
      }
      if (p >= 0.995 && sk.starGlow > 0.35 && !state.finaleTriggered) {
        state.finaleTriggered = true;
        state.finaleTime = 0;
        if (loadEl) loadEl.setAttribute('data-ski-red', '1');
        SFX.starChime();
        if (!sk.jinglePlayed) {
          sk.jinglePlayed = true;
          SFX.playSkiJingle();
        }
        if (state.sceneReady) {
          showEnterReady();
          scheduleAutoDismissIfNeeded();
        }
      }
      if (state.finaleTriggered) {
        state.finaleTime += dt;
        sk.redBlend = Math.min(1, sk.redBlend + dt * 1.9);
      }

      for (const fl of sk.redSnow) {
        fl.y += fl.vy * dt;
        fl.x += (fl.vx + Math.sin(state.time * 1.6 + fl.ph) * 8) * dt;
        if (fl.y > H + 6) { fl.y = -6; fl.x = Math.random() * W; }
        if (fl.x < -6) fl.x = W + 6;
        if (fl.x > W + 6) fl.x = -6;
      }
    } else if (state.mode === 2) {
      // 圣诞老人航线
      const sleighX = TRACK_X - 10 + p * (TRACK_W - 14);
      const sleighY = p > 0.92
        ? 86 + ((p - 0.92) / 0.08) * 44
        : 86 + Math.sin(state.time * 2.4) * 6;

      // 撒下星尘尾迹
      if (Math.random() < 0.72) {
        state.sleighTrail.push({
          x: sleighX - 22 + (Math.random() - 0.5) * 6,
          y: sleighY + 2 + (Math.random() - 0.5) * 6,
          life: 0.75,
          size: Math.random() < 0.4 ? 3 : 2,
        });
      }
      for (let i = state.sleighTrail.length - 1; i >= 0; i--) {
        const st = state.sleighTrail[i];
        st.life -= dt;
        st.y += 6 * dt;
        if (st.life <= 0) state.sleighTrail.splice(i, 1);
      }

      // 逐个空投礼物盒
      for (const g of state.gifts) {
        if (!g.dropped && p >= g.stop) {
          g.dropped = true;
          g.dropT = 0;
          g.startX = Math.min(g.x, sleighX);
          g.startY = sleighY + 8;
          SFX.drop();
        }
        if (g.dropped && g.dropT < 1) {
          g.dropT = Math.min(1, g.dropT + dt * 2.7);
          if (g.dropT >= 1) {
            spawnBurst(g.x, TRACK_Y - 2, ['#ffffff', '#dceeff', g.theme.ribbon], 8, 0.55);
          }
        }
        if (g.opened) {
          g.openT += dt;
        }
        if (g.bounce > 0) g.bounce = Math.max(0, g.bounce - dt * 28);
      }

      // 100% 终幕：圣诞老人送给小熊大礼 + 自动级联展开全部 6 个像素礼物 + 烟花
      if (p >= 0.999 && !state.finaleTriggered) {
        state.finaleTriggered = true;
        state.finaleTime = 0;
        state.bigGift.active = true;
        state.bigGift.t = 0;
        SFX.finale();
        openAllGifts();
        spawnFirework(190, 62);
        setTimeout(() => !state.destroyed && state.mode === 2 && spawnFirework(430, 54), 340);
        setTimeout(() => !state.destroyed && state.mode === 2 && spawnFirework(315, 44), 680);
        if (state.sceneReady) {
          showEnterReady();
          scheduleAutoDismissIfNeeded();
        }
      }

      if (state.bigGift.active && state.bigGift.t < 1) {
        state.bigGift.t = Math.min(1, state.bigGift.t + dt * 2.1);
        if (state.bigGift.t >= 1 && !state.bigGift.landed) {
          state.bigGift.landed = true;
          state.bearHop = 12;
          spawnBurst(564, 214, ['#ff5263', '#ffd15c', '#ffffff', '#7ef2a6'], 26, 1.1);
        }
      }
      if (state.finaleTriggered) {
        state.finaleTime += dt;
        if (Math.random() < dt * 1.4 && state.finaleTime < 6) {
          spawnFirework(120 + Math.random() * 400, 38 + Math.random() * 56);
        }
      }
    } else {
      // 方案一：雪球追小熊
      state.snowballRot += dt * (4.5 + p * 6.5);
      if (p > 0.02 && !state.snowballCrashed && Math.random() < 0.65) {
        const ballX = TRACK_X + p * (TRACK_W - 62);
        state.particles.push({
          x: ballX - 8 - p * 10,
          y: TRACK_Y - 3,
          vx: -24 - Math.random() * 28,
          vy: -16 - Math.random() * 28,
          life: 0.45,
          maxLife: 0.45,
          size: 2,
          color: '#eef6ff',
          gravity: 85,
        });
      }

      if (p >= 0.999 && !state.finaleTriggered) {
        state.finaleTriggered = true;
        state.snowballCrashed = true;
        state.bearInCabin = true;
        state.treeLit = true;
        state.shake = 7.5;
        SFX.crash();
        spawnBurst(TRACK_END_X - 48, TRACK_Y - 26, ['#ffffff', '#dceeff', '#ffd15c', '#7ef2a6'], 36, 1.35);
        if (state.sceneReady) {
          showEnterReady();
          scheduleAutoDismissIfNeeded();
        }
      }
    }
  }

  function render() {
    ctx.save();
    if (state.shake > 0.1) {
      ctx.translate(
        Math.round((Math.random() - 0.5) * state.shake),
        Math.round((Math.random() - 0.5) * state.shake)
      );
    }

    const p = state.displayProgress;

    if (state.mode === 3) {
      drawSkiStoryScene(p, state.time);
      for (const pt of state.particles) {
        ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
        px(pt.x, pt.y, pt.size, pt.size, pt.color);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    drawBackground(state.time);

    if (state.mode === 2) {
      // 沿进度条远侧雪坡的 6 栋温馨雪村小屋（略微后移，让进度条上的 6 个无文字像素礼物极其醒目）
      for (const g of state.gifts) {
        drawVillageHouse(g.x, 214, g.dropped);
      }

      // 进度条轨道
      drawProgressTrack(p);

      // 星尘尾迹
      for (const st of state.sleighTrail) {
        ctx.fillStyle = `rgba(255, 226, 138, ${Math.max(0, st.life / 0.75).toFixed(2)})`;
        px(st.x, st.y, st.size, st.size, ctx.fillStyle);
      }

      // 圣诞老人雪橇
      const sleighX = TRACK_X - 10 + p * (TRACK_W - 14);
      const sleighY = p > 0.92
        ? 86 + ((p - 0.92) / 0.08) * 44
        : 86 + Math.sin(state.time * 2.4) * 6;
      drawSantaSleigh(sleighX, sleighY, state.time);

      // 6 个礼物盒 / 展开后的 16×16 无文字像素礼物
      for (const g of state.gifts) {
        if (!g.dropped) continue;
        if (g.dropT < 1) {
          const ease = 1 - Math.pow(1 - g.dropT, 2);
          const gx = g.startX + (g.x - g.startX) * g.dropT;
          const gy = g.startY + (TRACK_Y - g.startY) * ease - Math.sin(g.dropT * Math.PI) * 18;
          drawGiftBox(gx, gy, g.theme, 0.92, false, 0);
        } else if (g.opened) {
          drawOpenedPixelGift(g, state.time);
        } else {
          const idleBob = Math.sin(state.time * 4.2 + g.idx) * 1.5;
          drawGiftBox(g.x, TRACK_Y - 1, g.theme, 1.0, state.hoverGiftIdx === g.idx, g.bounce + Math.max(0, idleBob));
        }
      }

      // 右侧等待礼物的小熊泰迪
      const bearWave = state.finaleTriggered ? state.time * 11 : state.time * 3.5;
      const bearAutoHop = state.bigGift.landed ? Math.abs(Math.sin(state.time * 7)) * 6 : 0;
      drawTeddyBear(594, 238, {
        facing: -1,
        wave: bearWave,
        hop: state.bearHop + bearAutoHop,
      });

      // 终幕送给小熊的专属大礼盒
      if (state.bigGift.active) {
        const t = state.bigGift.t;
        const bx = 542 + (570 - 542) * t;
        const by = 132 + (236 - 132) * (t * t) - Math.sin(t * Math.PI) * 14;
        drawGiftBox(bx, by, BOX_THEMES[0], 1.15, true, 0);
        if (state.bigGift.landed) {
          // 小熊头顶爱心
          const hy = 186 - Math.sin(state.time * 5) * 4;
          px(591, hy, 2, 2, '#ff5c7a');
          px(595, hy, 2, 2, '#ff5c7a');
          px(590, hy + 2, 8, 2, '#ff5c7a');
          px(592, hy + 4, 4, 2, '#ff5c7a');
          px(593, hy + 6, 2, 1, '#ff5c7a');
        }
      }
    } else {
      // 方案一：左侧雪坡 + 进度条 + 高大圣诞树 + 温暖木屋 + 滚雪球追小熊
      // 左雪山斜坡
      ctx.fillStyle = '#e5f1ff';
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.lineTo(86, 224);
      ctx.lineTo(0, 224);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c8def7';
      ctx.beginPath();
      ctx.moveTo(0, 150);
      ctx.lineTo(66, 224);
      ctx.lineTo(0, 224);
      ctx.closePath();
      ctx.fill();

      drawTallChristmasTree(526, 232, state.treeLit, state.time);
      drawCozyCabin(584, 234, state.bearInCabin, state.time);
      drawProgressTrack(p);

      // 小熊沿着进度条奔跑，100% 时躲进木屋
      if (!state.bearInCabin) {
        const bearX = TRACK_X + 52 + p * (TRACK_W - 92);
        drawTeddyBear(bearX, TRACK_Y - 1, {
          facing: 1,
          run: state.time * 16,
          hop: state.bearHop + Math.abs(Math.sin(state.time * 10)) * 2.5,
        });
      }

      // 越来越大的大雪球（撞到圣诞树后碎裂）
      if (!state.snowballCrashed) {
        const ballR = 8 + p * 22;
        const ballX = TRACK_X + p * (TRACK_W - 64);
        const ballY = p < 0.08 ? 168 + (p / 0.08) * (TRACK_Y - 168) : TRACK_Y;
        drawRollingSnowball(ballX, ballY, ballR, state.snowballRot);
      } else {
        // 树脚撞碎后的雪堆
        px(506, 226, 28, 8, '#f0f7ff');
        px(512, 221, 18, 6, '#ffffff');
      }
    }

    // 爆发粒子
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      px(pt.x, pt.y, pt.size, pt.size, pt.color);
    }
    ctx.globalAlpha = 1;

    // 前景飘雪
    ctx.fillStyle = 'rgba(246, 251, 255, 0.85)';
    for (const f of snowflakes) {
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.r, f.r);
    }

    ctx.restore();
  }

  function loop(ts) {
    if (state.destroyed) return;
    const rawMs = Math.max(1, ts - lastTs);
    if (state.frameCount > 1 && rawMs < 2000) {
      state.frameTimeSumMs += rawMs;
      if (rawMs > state.maxFrameGapMs) state.maxFrameGapMs = rawMs;
    }
    state.frameCount += 1;
    const rawDt = rawMs / 1000;
    const dt = Math.min(0.05, rawDt);
    const realDt = Math.min(0.25, rawDt);
    lastTs = ts;
    update(dt, realDt);
    render();
    bgFrameToggle = (bgFrameToggle + 1) % 2;
    if (bgFrameToggle === 0) {
      drawFullscreenPixelBackdrop(state.displayProgress, state.time);
    }
    rafId = requestAnimationFrame(loop);
  }

  // ── 交互处理（点击进度条礼物盒 / 悬停反馈 / 方案一互动，支持正常与 90° 虚拟横屏触控） ──
  function getCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    const rw = Math.max(1, rect.width);
    const rh = Math.max(1, rect.height);
    if (document.body.classList.contains('is-virtual-landscape') && window.innerHeight > window.innerWidth + 20) {
      return {
        x: ((ev.clientY - rect.top) / rh) * W,
        y: (1 - (ev.clientX - rect.left) / rw) * H,
      };
    }
    return {
      x: ((ev.clientX - rect.left) / rw) * W,
      y: ((ev.clientY - rect.top) / rh) * H,
    };
  }

  function findGiftAt(mx, my) {
    if (state.mode !== 2) return -1;
    const padX = deviceProfile.isMobile ? 34 : 24;
    const padY = deviceProfile.isMobile ? 34 : 26;
    let bestIdx = -1;
    let bestDist = Infinity;
    for (const g of state.gifts) {
      if (!g.dropped || g.dropT < 0.65) continue;
      const hitY = g.opened ? TRACK_Y - 26 : TRACK_Y - 12;
      const dx = Math.abs(mx - g.x);
      const dy = Math.abs(my - hitY);
      if (dx <= padX && dy <= padY) {
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          bestIdx = g.idx;
        }
      }
    }
    return bestIdx;
  }

  function markUserInteracted() {
    state.userInteracted = true;
    if (state.autoDismissTimer) {
      clearTimeout(state.autoDismissTimer);
      state.autoDismissTimer = null;
    }
    if (state.sceneReady) showEnterReady();
  }

  function onCanvasMove(ev) {
    const { x, y } = getCanvasCoords(ev);
    const idx = findGiftAt(x, y);
    state.hoverGiftIdx = idx;
    canvas.style.cursor = idx >= 0 || state.mode === 1 || state.mode === 3 ? 'pointer' : 'default';
  }

  let lastCanvasTapAt = 0;
  function handleCanvasActivate(ev, fromPointer) {
    const now = performance.now();
    if (!fromPointer && (now - lastCanvasTapAt) < 550) return;
    if (fromPointer) lastCanvasTapAt = now;
    ensureAudio();
    const { x, y } = getCanvasCoords(ev);
    if (state.mode === 3) {
      markUserInteracted();
      spawnSkiRunner(true);
      spawnSkiSnowSpray(x, y, 10, false);
      if (state.finaleTriggered && state.ski && !state.ski.jinglePlayed) {
        state.ski.jinglePlayed = true;
        SFX.playSkiJingle();
      }
      return;
    }
    if (state.mode === 2) {
      const idx = findGiftAt(x, y);
      if (idx >= 0) {
        markUserInteracted();
        openGift(idx, false);
        return;
      }
      // 点击小熊也可互动跳一下
      if (Math.abs(x - 594) < 34 && Math.abs(y - 220) < 38) {
        markUserInteracted();
        state.bearHop = 12;
        SFX.hop();
      }
    } else {
      markUserInteracted();
      if (!state.bearInCabin) {
        state.bearHop = 13;
        SFX.hop();
      }
      spawnBurst(x, y, ['#ffffff', '#dceeff', '#a6d2ff'], 10, 0.6);
    }
  }

  function onCanvasPointerDown(ev) {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    handleCanvasActivate(ev, true);
  }
  function onCanvasClick(ev) {
    handleCanvasActivate(ev, false);
  }

  canvas.addEventListener('mousemove', onCanvasMove);
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('click', onCanvasClick);

  // ── 模式切换 & 进入按钮 ────────────────────────────────────────────────────
  let flipBusy = false;
  function syncFlipFaceUI() {
    const isSki = state.mode === 3;
    const isSanta = state.mode === 2;
    const isBear = state.mode === 1;
    if (loadEl) {
      loadEl.dataset.loaderFace = isSki ? 'ski' : (isBear ? 'bear' : 'santa');
      if (isSki && state.ski?.redBlend > 0.35) loadEl.setAttribute('data-ski-red', '1');
      else loadEl.removeAttribute('data-ski-red');
    }
    if (btnMode3) {
      btnMode3.classList.toggle('is-active', isSki);
      btnMode3.setAttribute('aria-pressed', String(isSki));
    }
    if (btnMode2) {
      btnMode2.classList.toggle('is-active', isSanta);
      btnMode2.setAttribute('aria-pressed', String(isSanta));
    }
    if (btnMode1) {
      btnMode1.classList.toggle('is-active', isBear);
      btnMode1.setAttribute('aria-pressed', String(isBear));
    }
    const labelTxt = isSki ? '翻页 · 送礼物 ↻' : (isSanta ? '翻页 · 小熊逃跑 ↻' : '翻回 · 滑雪点树 ↺');
    if (btnFlipToggle) {
      btnFlipToggle.textContent = labelTxt;
      btnFlipToggle.setAttribute('aria-pressed', String(!isSki));
    }
    if (cornerFlipLabel) {
      cornerFlipLabel.textContent = labelTxt;
    }
    if (btnCornerFlip) {
      btnCornerFlip.setAttribute('aria-label', labelTxt);
    }
    if (canvas) {
      canvas.setAttribute('aria-label', isSki ? '复古手绘滑雪点树加载动画' : (isBear ? '像素小熊逃跑加载动画' : '像素圣诞老人送礼物加载动画'));
    }
  }

  function applyModeImmediate(m) {
    state.mode = (m === 1 || m === 2 || m === 3) ? m : 3;
    state.bearHop = 0;
    state.bearInCabin = state.mode === 1 && state.displayProgress >= 0.995;
    if (state.mode === 3 && state.displayProgress >= 0.995 && state.ski) {
      state.ski.snowCover = 1.0;
      state.ski.starBall.active = true;
      state.ski.starBall.t = 1;
      state.ski.starBall.arrived = true;
      state.ski.starGlow = 1.0;
      state.ski.redBlend = 1.0;
      state.finaleTriggered = true;
    }
    syncFlipFaceUI();
    drawFullscreenPixelBackdrop(state.displayProgress, state.time);
  }

  function setMode(m, opts = {}) {
    const nextMode = (m === 1 || m === 2 || m === 3) ? m : 3;
    const instant = Boolean(opts && opts.instant);
    if (nextMode === state.mode && !instant) {
      syncFlipFaceUI();
      return;
    }
    if (instant || !flipLeafEl || state.dismissed || state.destroyed) {
      applyModeImmediate(nextMode);
      return;
    }
    if (flipBusy) return;
    flipBusy = true;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    SFX.hop();
    if (reduced) {
      flipLeafEl.classList.add('is-fading');
      setTimeout(() => {
        applyModeImmediate(nextMode);
        flipLeafEl.classList.remove('is-fading');
        flipBusy = false;
      }, 150);
      return;
    }
    flipLeafEl.classList.remove('is-flipping-in');
    flipLeafEl.classList.add('is-flipping-out');
    setTimeout(() => {
      applyModeImmediate(nextMode);
      flipLeafEl.classList.remove('is-flipping-out');
      flipLeafEl.classList.add('is-flipping-in');
      void flipLeafEl.offsetWidth;
      requestAnimationFrame(() => {
        flipLeafEl.classList.remove('is-flipping-in');
        setTimeout(() => {
          flipBusy = false;
        }, 270);
      });
    }, 240);
  }

  function flipFace() {
    setMode(state.mode === 3 ? 2 : (state.mode === 2 ? 1 : 3));
  }
  syncFlipFaceUI();

  function showEnterReady() {
    if (!btnEnter) return;
    btnEnter.hidden = false;
    btnEnter.classList.add('is-ready');
  }

  function syncQualityButtons(tier, hintText) {
    selectedQualityTier = tier || selectedQualityTier;
    for (const btn of qualityBtns) {
      const active = btn.dataset.q === selectedQualityTier;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (qualityHintEl && typeof hintText === 'string') {
      qualityHintEl.textContent = hintText;
    }
  }

  for (const btn of qualityBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      ensureAudio();
      markUserInteracted();
      const next = btn.dataset.q;
      syncQualityButtons(next, '已手动选择');
      for (const cb of qualityListeners) {
        try { cb(next); } catch (_) {}
      }
    });
  }

  function syncPlayModeButtons(nextMode, { persist = true, notify = false } = {}) {
    selectedPlayMode = nextMode === 'free' ? 'free' : 'story';
    window.__FSV_PLAY_MODE = selectedPlayMode;
    try {
      if (document.body) document.body.dataset.playMode = selectedPlayMode;
      if (persist) localStorage.setItem(PLAY_MODE_KEY, selectedPlayMode);
    } catch (_) {}
    for (const btn of playModeBtns) {
      const active = btn.dataset.play === selectedPlayMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (notify) {
      for (const cb of playModeListeners) {
        try { cb(selectedPlayMode); } catch (_) {}
      }
    }
  }
  syncPlayModeButtons(selectedPlayMode, { persist: false, notify: false });

  for (const btn of playModeBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      ensureAudio();
      markUserInteracted();
      syncPlayModeButtons(btn.dataset.play, { persist: true, notify: true });
    });
  }

  function dismissLoader() {
    if (state.dismissed) return;
    state.dismissed = true;
    if (state.autoDismissTimer) {
      clearTimeout(state.autoDismissTimer);
      state.autoDismissTimer = null;
    }
    const triggerWake = () => {
      if (state.sceneWakeAllowed) return;
      state.sceneWakeAllowed = true;
      for (const cb of dismissListeners) {
        try { cb(); } catch (_) {}
      }
    };
    // 1) 立即停止 2D 动画并启动纯 GPU 淡出合成（底层已有预热好的 3D 画面，淡出全程零争抢满帧丝滑）
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    loadEl.classList.add('is-exiting');
    loadEl.style.pointerEvents = 'none';

    if (INSTANT_EXIT) {
      destroyLoader();
      if (loadEl.parentNode) loadEl.remove();
      if (document.body) document.body.classList.remove('is-loading');
      triggerWake();
      return;
    }

    // 2) 淡出完成并移除遮罩后，延后 1 帧同拍销毁加载器并唤醒 3D 主渲染循环（点击零阻塞、淡出零掉帧）
    setTimeout(() => {
      if (loadEl.parentNode) loadEl.remove();
      if (document.body) document.body.classList.remove('is-loading');
      const finishWake = () => {
        destroyLoader();
        triggerWake();
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(finishWake);
      } else {
        finishWake();
      }
    }, 530);
  }

  function destroyLoader() {
    if (state.destroyed) return;
    state.destroyed = true;
    if (document.body) document.body.classList.remove('is-loading');
    if (rafId) cancelAnimationFrame(rafId);
    if (state.autoDismissTimer) clearTimeout(state.autoDismissTimer);
    canvas.removeEventListener('mousemove', onCanvasMove);
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas.removeEventListener('click', onCanvasClick);
    try {
      if (audioCtx && audioCtx.state !== 'closed') audioCtx.close().catch(() => {});
    } catch (_) {}
  }

  if (btnMode3) {
    btnMode3.addEventListener('click', () => {
      ensureAudio();
      markUserInteracted();
      setMode(3);
    });
  }
  if (btnMode2) {
    btnMode2.addEventListener('click', () => {
      ensureAudio();
      markUserInteracted();
      setMode(2);
    });
  }
  if (btnMode1) {
    btnMode1.addEventListener('click', () => {
      ensureAudio();
      markUserInteracted();
      setMode(1);
    });
  }
  const onFlipClick = (e) => {
    if (e) e.stopPropagation();
    ensureAudio();
    markUserInteracted();
    flipFace();
  };
  if (btnFlipToggle) btnFlipToggle.addEventListener('click', onFlipClick);
  if (btnCornerFlip) btnCornerFlip.addEventListener('click', onFlipClick);
  if (btnSound) {
    btnSound.addEventListener('click', () => {
      soundOn = !soundOn;
      btnSound.textContent = soundOn ? '🔊' : '🔇';
      btnSound.setAttribute('aria-pressed', String(soundOn));
      if (soundOn) {
        ensureAudio();
        SFX.hop();
      }
    });
  }
  if (btnEnter) {
    btnEnter.addEventListener('click', () => {
      dismissLoader();
    });
  }

  // ── 暴露给 main.js 与调试脚本的统一控制接口 ────────────────────────────────
  window.FirstSnowLoader = {
    setProgress(frac, label) {
      const f = Math.max(0, Math.min(1, Number(frac) || 0));
      if (f > state.targetProgress) {
        state.targetProgress = f;
        if (f > state.creepCap) state.creepCap = f;
      }
      if (typeof label === 'string' && label.trim()) {
        state.stageLabel = label.trim();
      }
      syncStatusDOM();
    },
    setRecommendedQuality(tier, reason) {
      const hintMap = {
        'mobile': '移动设备推荐流畅',
        'software-renderer': '低功耗推荐流畅',
        'integrated-gpu': '轻薄本/核显推荐流畅',
        'low-cores': '已适配流畅模式',
        'discrete-gpu': '独显推荐高画质',
        'saved': '沿用上次画质',
        'url': '指定画质',
      };
      syncQualityButtons(tier, hintMap[reason] || '已自动适配');
    },
    onQualitySelect(cb) {
      if (typeof cb === 'function') qualityListeners.push(cb);
    },
    getPlayMode() {
      return selectedPlayMode;
    },
    setPlayMode(mode) {
      syncPlayModeButtons(mode, { persist: true, notify: true });
    },
    onPlayModeSelect(cb) {
      if (typeof cb === 'function') playModeListeners.push(cb);
    },
    onDismiss(cb) {
      if (typeof cb === 'function') {
        if (state.sceneWakeAllowed) {
          try { cb(); } catch (_) {}
        } else {
          dismissListeners.push(cb);
        }
      }
    },
    isVisible() {
      return !state.sceneWakeAllowed && !state.destroyed;
    },
    setMode(m) {
      setMode(m);
    },
    openAllGifts() {
      openAllGifts();
    },
    replay() {
      resetGifts();
      state.displayProgress = 0;
      state.creepCap = 0;
      state.targetProgress = 1.0;
    },
    flipFace() {
      flipFace();
    },
    getFace() {
      return state.mode === 3 ? 'ski' : (state.mode === 1 ? 'bear' : 'santa');
    },
    complete() {
      state.sceneReady = true;
      state.targetProgress = 1.0;
      state.displayProgress = 1.0;
      state.stageLabel = '圣诞书已就绪，点击翻开冬夜之旅';
      syncStatusDOM();
      const readyNow = () => {
        if (state.dismissed || state.destroyed) return;
        if (INSTANT_EXIT) {
          dismissLoader();
          return;
        }
        showEnterReady();
        if (state.finaleTriggered) {
          scheduleAutoDismissIfNeeded();
        }
      };
      // 保留 2 帧 rAF 防黑屏门禁：确保 3D 首帧绘制完成后才解锁进入按钮
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => requestAnimationFrame(readyNow));
      } else {
        readyNow();
      }
    },
    dismiss() {
      dismissLoader();
    },
    destroy() {
      destroyLoader();
    },
    showError(errMsg) {
      state.stageLabel = '加载遇到网络波动或显卡限制：' + String(errMsg || '请尝试刷新或切流畅模式').slice(0, 72);
      syncStatusDOM();
      ensureRecoveryBar(true, state.stageLabel);
    },
    getState() {
      const counted = Math.max(0, state.frameCount - 2);
      const avgMs = counted > 0 ? state.frameTimeSumMs / counted : 16.7;
      return {
        mode: state.mode,
        targetProgress: +state.targetProgress.toFixed(3),
        displayProgress: +state.displayProgress.toFixed(3),
        stageLabel: state.stageLabel,
        selectedQualityTier,
        selectedPlayMode,
        sceneReady: state.sceneReady,
        finaleTriggered: state.finaleTriggered,
        openedGifts: state.gifts.filter((g) => g.opened).length,
        dismissed: state.dismissed,
        loaderPerf: {
          frames: state.frameCount,
          avgFps: +(1000 / Math.max(1, avgMs)).toFixed(1),
          avgFrameMs: +avgMs.toFixed(1),
          maxFrameGapMs: +state.maxFrameGapMs.toFixed(1),
        },
      };
    },
  };

  // 网络波动 / 卡顿自助恢复条（若 18 秒进度无变化或发生初始化异常，立即提供“切流畅模式重试 / 刷新”按钮，杜绝永远卡在 7%/59%/95%）
  let lastProgressVal = state.targetProgress;
  let lastProgressTs = performance.now();
  let recoveryBarEl = null;
  function ensureRecoveryBar(isError = false, msg = '') {
    if (!recoveryBarEl) {
      recoveryBarEl = document.createElement('div');
      recoveryBarEl.id = 'xl-recovery-bar';
      recoveryBarEl.style.cssText = 'margin-top:8px;padding:8px 12px;border-radius:10px;background:rgba(20,30,48,0.88);border:1px solid rgba(180,220,255,0.35);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:#e5f2ff;';
      const card = loadEl.querySelector('.xmas-loader-card') || loadEl;
      card.appendChild(recoveryBarEl);
    }
    const text = msg || '网络较慢或显卡正在编译，可继续等待或切换流畅模式加速进入';
    recoveryBarEl.innerHTML = `<span style="flex:1;min-width:180px;">${isError ? '⚠️ ' : '⏳ '}${text}</span>`
      + `<span style="display:flex;gap:6px;">`
      + `<button type="button" id="xl-retry-perf" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(140,210,255,0.6);background:rgba(46,120,196,0.55);color:#fff;font-size:12px;">⚡ 流畅模式进入</button>`
      + `<button type="button" id="xl-retry-reload" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,0.35);background:rgba(255,255,255,0.12);color:#fff;font-size:12px;">↻ 刷新重试</button>`
      + `</span>`;
    recoveryBarEl.querySelector('#xl-retry-perf')?.addEventListener('click', () => {
      const u = new URL(window.location.href);
      u.searchParams.set('quality', 'performance');
      u.searchParams.set('retry', String(Date.now()).slice(-4));
      window.location.href = u.toString();
    });
    recoveryBarEl.querySelector('#xl-retry-reload')?.addEventListener('click', () => {
      window.location.reload();
    });
  }
  const stallCheckTimer = setInterval(() => {
    if (state.sceneReady || state.dismissed || state.destroyed) {
      clearInterval(stallCheckTimer);
      if (recoveryBarEl) recoveryBarEl.remove();
      return;
    }
    if (state.targetProgress > lastProgressVal + 0.002) {
      lastProgressVal = state.targetProgress;
      lastProgressTs = performance.now();
    } else if (performance.now() - lastProgressTs > 18000) {
      ensureRecoveryBar(false);
    }
  }, 2000);

  // 底部三行说明自动收纳成右下角 ? 铜钮（若 ui-help-guide.js R51 已接管则让位，避免重复绑定）
  (function initHelpHintAutoCollapse() {
    const helpBtn = document.getElementById('fsv-help-toggle');
    if (!helpBtn || helpBtn.dataset.boundR40) return;
    helpBtn.dataset.boundR40 = '1';
    let manualOpen = false;
    let timerId = 0;
    const sync = (collapsed) => {
      if (helpBtn.dataset.boundR51) return;
      document.body.classList.toggle('fsv-hints-collapsed', collapsed && !manualOpen);
      document.body.classList.toggle('fsv-help-open', manualOpen);
      helpBtn.setAttribute('aria-expanded', manualOpen ? 'true' : 'false');
      helpBtn.classList.toggle('is-active', manualOpen);
    };
    const schedule = () => {
      if (helpBtn.dataset.boundR51) return;
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => sync(true), 3500);
    };
    helpBtn.addEventListener('click', (e) => {
      if (helpBtn.dataset.boundR51) return;
      e.stopPropagation();
      manualOpen = !manualOpen;
      sync(true);
      if (manualOpen) {
        if (timerId) clearTimeout(timerId);
        timerId = setTimeout(() => { manualOpen = false; sync(true); }, 7000);
      }
    });
    dismissListeners.push(schedule);
  })();

  // 启动首帧渲染
  rafId = requestAnimationFrame(loop);
})();
