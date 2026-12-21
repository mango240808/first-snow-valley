/* ==========================================================================
 * 初雪山谷 · 三面循环可翻面立体书加载页 (christmas-loader.js)
 * 纯离线零依赖 · 第 1 面纸艺立体书 -> 第 2 面像素圣诞老人送礼物 -> 第 3 面雪球追小熊（循环）
 * 进度到节点（34% / 68%）自动翻一页，也可随时点击翻页；画质/模式/进度条/恢复条全程常驻
 * ========================================================================== */
(function () {
  'use strict';

  const loadEl = document.getElementById('load');
  const canvas = document.getElementById('xmas-loader-canvas');
  if (!loadEl || !canvas) return;
  const mainCtx = canvas.getContext('2d');
  if (!mainCtx) return;
  let ctx = mainCtx;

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
  document.body?.classList?.add('is-loading');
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
  const BOOK_SCALE = 2;
  const FACE_NAMES = ['paper', 'santa', 'bear'];
  const AUTO_FLIP_NODES = [0.34, 0.68];
  canvas.width = W * BOOK_SCALE;
  canvas.height = H * BOOK_SCALE;
  mainCtx.imageSmoothingEnabled = true;

  // 像素面专用 1x 离屏画布（整数倍最近邻放大至 2x，像素锐利零糊边）
  const pixelCanvas = document.createElement('canvas');
  pixelCanvas.width = W;
  pixelCanvas.height = H;
  const pixelCtx = pixelCanvas.getContext('2d');
  if (pixelCtx) pixelCtx.imageSmoothingEnabled = false;

  // 3D 翻页双面离屏缓冲
  const faceCanvasA = document.createElement('canvas');
  faceCanvasA.width = W * BOOK_SCALE;
  faceCanvasA.height = H * BOOK_SCALE;
  const faceCtxA = faceCanvasA.getContext('2d');

  const faceCanvasB = document.createElement('canvas');
  faceCanvasB.width = W * BOOK_SCALE;
  faceCanvasB.height = H * BOOK_SCALE;
  const faceCtxB = faceCanvasB.getContext('2d');

  let paperFlipPulse = 0;
  const paperStars = Array.from({ length: 44 }, (_, i) => ({
    x: ((i * 137.5) % 610) + 15,
    y: ((i * 73.1) % 108) + 12,
    r: (i % 5 === 0) ? 1.55 : 1.05,
    a: 0.42 + (i % 4) * 0.14,
  }));
  const paperSnow = Array.from({ length: 34 }, (_, i) => ({
    x: ((i * 97.3) % W),
    y: ((i * 53.7) % H),
    w: 2.2 + (i % 3) * 0.9,
    h: 1.4 + (i % 2) * 0.8,
    vy: 10 + (i % 5) * 4.2,
    vx: -4 + (i % 3) * 3.5,
    rot: (i * 0.6) % (Math.PI * 2),
    vr: (i % 2 === 0 ? 1 : -1) * (0.6 + (i % 3) * 0.35),
  }));

  // ── 按钮与控件 ─────────────────────────────────────────────────────────────
  const btnMode0 = document.getElementById('xl-mode-0');
  const btnMode2 = document.getElementById('xl-mode-2');
  const btnMode1 = document.getElementById('xl-mode-1');
  const btnFlipNext = document.getElementById('xl-flip-next');
  const btnSound = document.getElementById('xl-sound');
  const btnEnter = document.getElementById('xl-enter');
  const stageTextEl = document.getElementById('xl-stage-text');
  const stagePctEl = document.getElementById('xl-stage-pct');
  const progressFillEl = document.getElementById('xl-progress-fill');
  const progressNodeEls = [...document.querySelectorAll('.xl-progress-node')];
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
    pageTurn() {
      playNoise(0.22, 0.05, true);
      playTone(290, 0.06, 'sine', 0.02, 0.02);
    },
  };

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
    activeFace: 0, // 0: 纸艺立体书, 1: 像素圣诞老人送礼物, 2: 雪球追小熊（三面循环）
    mode: 2, // 兼容旧接口：2 对应送礼物，1 对应滚雪球
    manualFlipped: false,
    autoFlipStage: 0,
    lastAutoFlipAt: 0,
    flipCount: 0,
    hoverCorner: false,
    flip: { active: false, fromFace: 0, toFace: 0, dir: 1, t: 0, duration: 0.64 },
    targetProgress: 0.04,
    displayProgress: 0.0,
    sceneReady: false,
    userInteracted: false,
    dismissed: false,
    sceneWakeAllowed: false,
    destroyed: false,
    time: 0,
    finaleTriggered: false,
    santaFinaleDone: false,
    bearFinaleDone: false,
    finaleTime: 0,
    autoDismissTimer: null,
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
    state.santaFinaleDone = false;
    state.bearFinaleDone = false;
    state.finaleTime = 0;
    state.bearHop = 0;
    state.bearInCabin = false;
    state.treeLit = false;
    state.treeLitTimer = 0;
    state.shake = 0;
    state.snowballCrashed = false;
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
  function drawProgressTrack(progress, trackMode) {
    const p = Math.max(0, Math.min(1, progress));
    const fillW = Math.round(TRACK_W * p);
    const tm = trackMode != null ? trackMode : state.mode;

    // 轨道外框与内槽
    px(TRACK_X - 3, TRACK_Y - 3, TRACK_W + 6, TRACK_H + 6, '#1c355e');
    px(TRACK_X - 2, TRACK_Y - 2, TRACK_W + 4, TRACK_H + 4, '#8db5e6');
    px(TRACK_X, TRACK_Y, TRACK_W, TRACK_H, '#0f2344');

    // 已加载的节日红白/冰金像素进度条（零文字）
    if (fillW > 0) {
      if (tm === 2) {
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
    if (tm === 2) {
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
          if (!state.destroyed) openGift(i, i > 2 || currentEffectiveFace() !== 1);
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

  function currentEffectiveFace() {
    return state.flip.active ? state.flip.toFace : state.activeFace;
  }

  function syncFaceButtons() {
    const f = currentEffectiveFace();
    if (btnMode0) btnMode0.classList.toggle('is-active', f === 0);
    if (btnMode2) btnMode2.classList.toggle('is-active', f === 1);
    if (btnMode1) btnMode1.classList.toggle('is-active', f === 2);
  }

  function flipToFace(nextFace, { manual = true, dir = 1 } = {}) {
    const target = ((Number(nextFace) || 0) % 3 + 3) % 3;
    if (state.flip.active) {
      state.activeFace = state.flip.toFace;
      state.flip.active = false;
      state.flip.t = 1;
    }
    if (manual) state.manualFlipped = true;
    if (target === state.activeFace) {
      paperFlipPulse = 1.0;
      syncFaceButtons();
      return false;
    }
    state.flip = {
      active: true,
      fromFace: state.activeFace,
      toFace: target,
      dir: dir < 0 ? -1 : 1,
      t: 0,
      duration: 0.64,
    };
    state.mode = target === 2 ? 1 : 2;
    state.flipCount += 1;
    paperFlipPulse = 1.0;
    syncFaceButtons();
    SFX.pageTurn();
    return true;
  }

  function flipNext({ manual = true } = {}) {
    const next = (currentEffectiveFace() + 1) % 3;
    return flipToFace(next, { manual, dir: 1 });
  }

  const threadSeamEl = document.getElementById('xl-thread-seam');

  // 第二幕复古像素圣诞老人版画（严格锁定 DESIGN.md 第 7 节 Lospec 低饱和色板，整数倍 24x24 像素，零白边杂色）
  function renderVintagePixelSanta() {
    const c0 = document.getElementById('fsv-santa-f0');
    const c1 = document.getElementById('fsv-santa-f1');
    if (!c0 || !c1) return;
    const PAL = {
      '.': '#E8DEC9', // --paper-recessed 棉纸凹底（零半透明白边）
      'K': '#2E241E', // Deep Ink Outline（禁用 #000000）
      'R': '#A83B33', // Coat Red
      'D': '#73241F', // Coat Shadow
      'W': '#EFE6D5', // Beard & Trim Cream
      'S': '#CFC0A8', // Beard Shadow
      'G': '#3B5946', // Pine / Mittens
      'L': '#D9A45B', // Lantern Warm Ochre
    };
    const FRAME_0 = [
      '........................',
      '..........KKKK..........',
      '.........KRRRRK.........',
      '........KRRRRRRKK.......',
      '.......KRRRRRRDRWK......',
      '.......KWWWWWWWWKK......',
      '......KWWSSSSSSWWK......',
      '......KWKWWWWWWKWK......',
      '......KWWWWWWRWWWK......',
      '.......KWWWWWWWWK.......',
      '......KWWSSWWSSWWK......',
      '.....KKRRWWWWWWWRKK..KK.',
      '....KGKRRRWWWWWRRRKK.KLK',
      '....KGKRRRRWWWRRRDKKKLLK',
      '....KKKRRRRWWWRRRDKK.KLK',
      '......KRRRRRRRRRRDK..KK.',
      '......KKKKKKKKKKKKK.....',
      '......KRRRRLLRRRRDK.....',
      '......KWWWWWWWWWWWK.....',
      '......KSSWWWWWWSSSK.....',
      '.......KDDK...KDDK......',
      '.......KKKK...KKKK......',
      '.....GG..........GG.....',
      '........................',
    ];
    const FRAME_1 = [
      '........................',
      '........................',
      '..........KKKK..........',
      '.........KRRRRK.........',
      '........KRRRRRRKK.......',
      '.......KRRRRRRDRWK......',
      '.......KWWWWWWWWKK......',
      '......KWWSSSSSSWWK......',
      '......KWKWWWWWWKWK......',
      '......KWWWWWWRWWWK......',
      '.......KWWWWWWWWK...LL..',
      '......KWWSSWWSSWWK..KK..',
      '.....KKRRWWWWWWWRKKKLLK.',
      '....KGKRRRWWWWWRRRKKLLK.',
      '....KGKRRRRWWWRRRDKKLLK.',
      '....KKKRRRRWWWRRRDK.KK..',
      '......KRRRRRRRRRRDK.....',
      '......KKKKKKKKKKKKK.....',
      '......KRRRRLLRRRRDK.....',
      '......KWWWWWWWWWWWK.....',
      '......KSSWWWWWWSSSK.....',
      '.......KDDK...KDDK......',
      '.....GGKKKK...KKKKGG....',
      '........................',
    ];
    const draw = (cv, rows) => {
      const g = cv.getContext('2d');
      if (!g) return;
      g.imageSmoothingEnabled = false;
      for (let y = 0; y < 24; y++) {
        const row = rows[y] || '';
        for (let x = 0; x < 24; x++) {
          g.fillStyle = PAL[row[x]] || PAL['.'];
          g.fillRect(x, y, 1, 1);
        }
      }
    };
    draw(c0, FRAME_0);
    draw(c1, FRAME_1);
  }
  renderVintagePixelSanta();

  function syncLoaderActAttr(face) {
    const f = typeof face === 'number' ? face : currentEffectiveFace();
    const act = f === 0 ? '1' : (f === 1 ? '2' : 'canvas');
    if (loadEl.dataset.loaderAct !== act) {
      loadEl.dataset.loaderAct = act;
    }
  }

  syncFaceButtons();
  syncLoaderActAttr(0);

  function syncStatusDOM() {
    const pct = Math.min(100, Math.max(0, Math.round(state.displayProgress * 100)));
    if (stagePctEl && pct !== lastRenderedPct) {
      lastRenderedPct = pct;
      stagePctEl.textContent = `${pct}%`;
    }
    const clampedPct = Math.max(0, Math.min(100, state.displayProgress * 100));
    if (progressFillEl) {
      progressFillEl.style.width = `${clampedPct.toFixed(1)}%`;
    }
    if (threadSeamEl) {
      threadSeamEl.style.strokeDashoffset = `${(100 - clampedPct).toFixed(1)}`;
    }
    for (const nodeEl of progressNodeEls) {
      const threshold = Number(nodeEl.dataset.node) || 0;
      nodeEl.classList.toggle('is-passed', pct >= threshold);
    }
    syncLoaderActAttr();
    const text = state.sceneReady && pct >= 100 ? '棉纸书页已就绪，点击揭开腊印翻开山谷' : state.stageLabel;
    if (stageTextEl && text !== lastRenderedStage) {
      lastRenderedStage = text;
      stageTextEl.textContent = text;
    }
  }

  function update(dt, realDt) {
    const rdt = realDt || dt;
    state.time += dt;

    // 推进 3D 翻页动画
    if (state.flip.active) {
      state.flip.t += rdt / Math.max(0.2, state.flip.duration);
      if (state.flip.t >= 1) {
        state.flip.t = 1;
        state.flip.active = false;
        state.activeFace = state.flip.toFace;
        state.mode = state.activeFace === 2 ? 1 : 2;
        syncFaceButtons();
      }
    }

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
    const effFace = currentEffectiveFace();

    // 进度到达自动翻页节点（34% 翻至圣诞老人送礼物，68% 翻至雪球追小熊）
    if (!state.manualFlipped && !state.flip.active) {
      if (state.autoFlipStage === 0 && p >= AUTO_FLIP_NODES[0]) {
        state.autoFlipStage = 1;
        state.lastAutoFlipAt = state.time;
        flipToFace(1, { manual: false, dir: 1 });
      } else if (state.autoFlipStage === 1 && p >= AUTO_FLIP_NODES[1] && (state.time - state.lastAutoFlipAt) >= 0.85) {
        state.autoFlipStage = 2;
        state.lastAutoFlipAt = state.time;
        flipToFace(2, { manual: false, dir: 1 });
      }
    }

    // 飘雪更新（像素面 + 纸艺面同步推进，翻面瞬间无缝衔接）
    for (const f of snowflakes) {
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(state.time * 1.8 + f.phase) * 9) * dt;
      if (f.y > H) { f.y = -4; f.x = Math.random() * W; }
      if (f.x < -4) f.x = W + 4;
      if (f.x > W + 4) f.x = -4;
    }
    if (paperFlipPulse > 0) paperFlipPulse = Math.max(0, paperFlipPulse - dt * 2.2);
    for (const fl of paperSnow) {
      fl.y += fl.vy * dt;
      fl.x += (fl.vx + Math.sin(state.time * 1.1 + fl.rot) * 5) * dt;
      fl.rot += fl.vr * dt;
      if (fl.y > H + 6) { fl.y = -6; fl.x = Math.random() * W; }
      if (fl.x < -8) fl.x = W + 8;
      if (fl.x > W + 8) fl.x = -8;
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

    // ── 面 2（圣诞老人送礼物）状态持续同步 ──
    const sleighX = TRACK_X - 10 + p * (TRACK_W - 14);
    const sleighY = p > 0.92
      ? 86 + ((p - 0.92) / 0.08) * 44
      : 86 + Math.sin(state.time * 2.4) * 6;
    if (effFace === 1 && Math.random() < 0.72) {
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
    for (const g of state.gifts) {
      if (!g.dropped && p >= g.stop) {
        g.dropped = true;
        g.dropT = effFace === 1 ? 0 : 1;
        g.startX = Math.min(g.x, sleighX);
        g.startY = sleighY + 8;
        if (effFace === 1) SFX.drop();
      }
      if (g.dropped && g.dropT < 1) {
        g.dropT = Math.min(1, g.dropT + dt * 2.7);
        if (g.dropT >= 1 && effFace === 1) {
          spawnBurst(g.x, TRACK_Y - 2, ['#ffffff', '#dceeff', g.theme.ribbon], 8, 0.55);
        }
      }
      if (g.opened) g.openT += dt;
      if (g.bounce > 0) g.bounce = Math.max(0, g.bounce - dt * 28);
    }
    if (state.bigGift.active && state.bigGift.t < 1) {
      state.bigGift.t = Math.min(1, state.bigGift.t + dt * 2.1);
      if (state.bigGift.t >= 1 && !state.bigGift.landed) {
        state.bigGift.landed = true;
        state.bearHop = 12;
        if (effFace === 1) spawnBurst(564, 214, ['#ff5263', '#ffd15c', '#ffffff', '#7ef2a6'], 26, 1.1);
      }
    }

    // ── 面 3（雪球追小熊）状态持续同步 ──
    state.snowballRot += dt * (4.5 + p * 6.5);
    if (effFace === 2 && p > 0.02 && !state.snowballCrashed && Math.random() < 0.65) {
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

    // ── 100% 终幕同步触发 ──
    if (p >= 0.995 && !state.finaleTriggered) {
      state.finaleTriggered = true;
      state.finaleTime = 0;
      if (!state.santaFinaleDone) {
        state.santaFinaleDone = true;
        state.bigGift.active = true;
        state.bigGift.t = 0;
        openAllGifts();
        if (effFace === 1) {
          SFX.finale();
          spawnFirework(190, 62);
          setTimeout(() => !state.destroyed && currentEffectiveFace() === 1 && spawnFirework(430, 54), 340);
          setTimeout(() => !state.destroyed && currentEffectiveFace() === 1 && spawnFirework(315, 44), 680);
        }
      }
      if (!state.bearFinaleDone) {
        state.bearFinaleDone = true;
        state.snowballCrashed = true;
        state.bearInCabin = true;
        state.treeLit = true;
        if (effFace === 2) {
          state.shake = 7.5;
          SFX.crash();
          spawnBurst(TRACK_END_X - 48, TRACK_Y - 26, ['#ffffff', '#dceeff', '#ffd15c', '#7ef2a6'], 36, 1.35);
        }
      }
      if (state.sceneReady) {
        showEnterReady();
        scheduleAutoDismissIfNeeded();
      }
    }
    if (state.finaleTriggered) {
      state.finaleTime += dt;
      if (effFace === 1 && Math.random() < dt * 1.4 && state.finaleTime < 6) {
        spawnFirework(120 + Math.random() * 400, 38 + Math.random() * 56);
      }
    }
  }

  function renderPaperBookLoader(p, t) {
    ctx.save();
    ctx.scale(BOOK_SCALE, BOOK_SCALE);

    // 1. 深蓝冬夜基底（印刷感星点 + 极轻冷雾）
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a162b');
    bg.addColorStop(0.62, '#10213d');
    bg.addColorStop(1, '#081223');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 柔和极光纸面晕染
    const aurora = ctx.createRadialGradient(320, 56, 12, 320, 62, 270);
    aurora.addColorStop(0, 'rgba(130, 178, 212, 0.14)');
    aurora.addColorStop(0.55, 'rgba(92, 138, 178, 0.06)');
    aurora.addColorStop(1, 'rgba(10, 22, 43, 0)');
    ctx.fillStyle = aurora;
    ctx.fillRect(0, 0, W, 170);

    // 印刷感星点（大小克制、不闪烁噪点）
    for (const st of paperStars) {
      ctx.fillStyle = `rgba(243, 234, 216, ${st.a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 摊开的旧装帧米白立体书
    const bx = 94;
    const by = 44;
    const bw = 452;
    const bh = 186;
    const midX = bx + bw * 0.5;

    // 书底阴影
    ctx.fillStyle = 'rgba(2, 6, 14, 0.52)';
    ctx.fillRect(bx - 6, by + 10, bw + 12, bh + 8);

    // 深胡桃棕硬布封壳
    ctx.fillStyle = '#3b2c22';
    ctx.fillRect(bx - 10, by - 4, bw + 20, bh + 16);
    ctx.strokeStyle = 'rgba(243, 234, 216, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 9.5, by - 3.5, bw + 19, bh + 15);

    // 左右叠层纸页侧边厚度
    for (let i = 3; i >= 1; i--) {
      ctx.fillStyle = i % 2 === 0 ? '#dfd2b8' : '#e8dcc4';
      ctx.fillRect(bx - i * 2, by + i * 2, bw + i * 4, bh + 4);
    }

    // 主书页米白纸面 (#F3EAD8)
    const pageGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
    pageGrad.addColorStop(0, '#eee2cb');
    pageGrad.addColorStop(0.45, '#f5ecd9');
    pageGrad.addColorStop(0.5, '#d7c8ac');
    pageGrad.addColorStop(0.55, '#f6eedc');
    pageGrad.addColorStop(1, '#ebe0c8');
    ctx.fillStyle = pageGrad;
    ctx.fillRect(bx, by, bw, bh);

    // 书页细墨线双边框
    ctx.strokeStyle = 'rgba(46, 42, 38, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 10.5, by + 10.5, bw * 0.5 - 18, bh - 21);
    ctx.strokeRect(midX + 7.5, by + 10.5, bw * 0.5 - 18, bh - 21);

    // 中缝装订竖线
    ctx.strokeStyle = 'rgba(46, 42, 38, 0.26)';
    ctx.beginPath();
    ctx.moveTo(midX, by);
    ctx.lineTo(midX, by + bh);
    ctx.stroke();

    // 左页：层叠纸片远山 + 拱桥微墨剪影
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx + 12, by + 12, bw * 0.5 - 21, bh - 24);
    ctx.clip();

    ctx.fillStyle = 'rgba(46, 56, 74, 0.14)';
    ctx.beginPath();
    ctx.moveTo(bx + 10, by + 138);
    ctx.lineTo(bx + 68, by + 84);
    ctx.lineTo(bx + 124, by + 114);
    ctx.lineTo(bx + 178, by + 76);
    ctx.lineTo(midX - 6, by + 126);
    ctx.lineTo(midX - 6, by + bh);
    ctx.lineTo(bx + 10, by + bh);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(46, 42, 38, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx + 36, by + 140);
    ctx.quadraticCurveTo(bx + 112, by + 116, bx + 190, by + 140);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx + 54, by + 145);
    ctx.quadraticCurveTo(bx + 112, by + 126, bx + 172, by + 145);
    ctx.stroke();

    ctx.fillStyle = '#2E2A26';
    ctx.font = '500 18.5px "FSV-Serif", "Songti SC", Georgia, serif';
    ctx.fillText('初 雪 山 谷', bx + 34, by + 50);
    ctx.fillStyle = '#4A4138';
    ctx.font = '500 12.5px "FSV-Hand", "STKaiti", Georgia, serif';
    ctx.fillText('致一夜后的你 · 冬夜立体书', bx + 34, by + 72);
    ctx.restore();

    // 右页：木屋、松林与随进度点亮的暖黄灯火
    ctx.save();
    ctx.beginPath();
    ctx.rect(midX + 9, by + 12, bw * 0.5 - 21, bh - 24);
    ctx.clip();

    ctx.fillStyle = 'rgba(46, 56, 74, 0.13)';
    ctx.beginPath();
    ctx.moveTo(midX + 6, by + 132);
    ctx.lineTo(midX + 62, by + 92);
    ctx.lineTo(midX + 128, by + 120);
    ctx.lineTo(midX + 192, by + 84);
    ctx.lineTo(bx + bw, by + 136);
    ctx.lineTo(bx + bw, by + bh);
    ctx.lineTo(midX + 6, by + bh);
    ctx.closePath();
    ctx.fill();

    const drawPine = (px0, py0, s) => {
      ctx.fillStyle = 'rgba(46, 42, 38, 0.62)';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(px0, py0 - s * (1.25 - k * 0.28));
        ctx.lineTo(px0 - s * (0.34 + k * 0.12), py0 - s * (0.55 - k * 0.24));
        ctx.lineTo(px0 + s * (0.34 + k * 0.12), py0 - s * (0.55 - k * 0.24));
        ctx.closePath();
        ctx.fill();
      }
    };
    drawPine(midX + 54, by + 148, 34);
    drawPine(midX + 80, by + 150, 26);
    drawPine(midX + 178, by + 148, 30);

    const cx0 = midX + 128;
    const cy0 = by + 146;
    ctx.fillStyle = '#2E2A26';
    ctx.fillRect(cx0 - 24, cy0 - 26, 48, 26);
    ctx.beginPath();
    ctx.moveTo(cx0 - 31, cy0 - 24);
    ctx.lineTo(cx0, cy0 - 46);
    ctx.lineTo(cx0 + 31, cy0 - 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx0 + 11, cy0 - 44, 6, 14);

    const lampAlpha = Math.max(0.18, Math.min(1, p * 1.15));
    const lampGlow = ctx.createRadialGradient(cx0, cy0 - 13, 2, cx0, cy0 - 13, 34);
    lampGlow.addColorStop(0, `rgba(244, 188, 96, ${(0.52 * lampAlpha).toFixed(2)})`);
    lampGlow.addColorStop(1, 'rgba(244, 188, 96, 0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(cx0, cy0 - 13, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(252, 214, 128, ${lampAlpha.toFixed(2)})`;
    ctx.fillRect(cx0 - 14, cy0 - 19, 10, 10);
    ctx.fillRect(cx0 + 4, cy0 - 19, 10, 10);
    ctx.restore();

    // 3. 正在轻翻的一页纸角弧线
    const curl = Math.sin(t * 1.35) * 3.5 + paperFlipPulse * 14;
    const flipSpan = 16 + (1 - Math.abs(p - 0.5) * 2) * 18 + Math.max(0, curl);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx + bw - flipSpan, by);
    ctx.quadraticCurveTo(bx + bw - flipSpan * 0.35, by + 16, bx + bw, by + flipSpan * 0.92);
    ctx.lineTo(bx + bw, by);
    ctx.closePath();
    ctx.fillStyle = '#d4c3a3';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(bx + bw - flipSpan, by);
    ctx.quadraticCurveTo(bx + bw - flipSpan * 0.45, by + flipSpan * 0.58, bx + bw, by + flipSpan * 0.92);
    ctx.lineTo(bx + bw - flipSpan * 0.88, by + flipSpan * 0.86);
    ctx.closePath();
    ctx.fillStyle = '#faf3e4';
    ctx.fill();
    ctx.restore();

    // 4. 红线装订进度缝线 (#A63A2E)
    const lineY = by + bh + 34;
    const lineX0 = bx + 4;
    const lineW = bw - 8;

    ctx.strokeStyle = 'rgba(243, 234, 216, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(lineX0, lineY);
    ctx.lineTo(lineX0 + lineW, lineY);
    ctx.stroke();
    ctx.setLineDash([]);

    const curX = lineX0 + lineW * Math.max(0.02, Math.min(1, p));
    ctx.strokeStyle = '#A63A2E';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(lineX0, lineY);
    ctx.lineTo(curX, lineY);
    ctx.stroke();

    ctx.fillStyle = '#F3EAD8';
    for (let sx = lineX0; sx < curX - 6; sx += 18) {
      ctx.fillRect(sx, lineY - 0.8, 3, 1.6);
    }
    ctx.fillStyle = '#A63A2E';
    ctx.beginPath();
    ctx.arc(curX, lineY, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // 5. 右下书页火漆蜡印（随进度渐显并压印雪花）
    const sealX = bx + bw - 36;
    const sealY = by + bh - 30;
    const sealAlpha = Math.max(0.14, Math.min(1, 0.14 + p * 0.86));
    const sealScale = 0.86 + Math.min(1, p) * 0.14 + (p >= 0.995 ? Math.sin(t * 3.2) * 0.02 : 0);
    ctx.save();
    ctx.translate(sealX, sealY);
    ctx.scale(sealScale, sealScale);
    ctx.globalAlpha = sealAlpha;

    ctx.fillStyle = 'rgba(46, 20, 16, 0.30)';
    ctx.beginPath();
    ctx.arc(1.5, 2.2, 16.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#A63A2E';
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 15.2 + Math.sin(a * 5 + 0.4) * 1.1 + Math.cos(a * 3) * 0.8;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(243, 234, 216, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 10.6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(243, 234, 216, 0.82)';
    ctx.lineWidth = 1.15;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -6.5, Math.sin(a) * -6.5);
      ctx.lineTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      ctx.stroke();
    }
    ctx.restore();

    // 6. 前景极细纸屑飘雪
    ctx.fillStyle = 'rgba(243, 234, 216, 0.62)';
    for (const fl of paperSnow) {
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.rotate(fl.rot);
      ctx.fillRect(-fl.w * 0.5, -fl.h * 0.5, fl.w, fl.h);
      ctx.restore();
    }

    // 7. 页码角标（1 / 3）与右上轻卷提示
    drawPageCornerHint(0, t);

    ctx.restore();
  }

  function drawPageCornerHint(faceIdx, t) {
    const hoverLift = state.hoverCorner ? 8 : 0;
    const curl = 24 + Math.sin(t * 2.1) * 2.4 + hoverLift;
    // 右上角立体书翻页折角（三面统一语言）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(W - curl, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, curl);
    ctx.closePath();
    ctx.fillStyle = 'rgba(5, 11, 22, 0.55)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(W - curl, 0);
    ctx.quadraticCurveTo(W - curl * 0.42, curl * 0.56, W, curl);
    ctx.lineTo(W - curl * 0.88, curl * 0.88);
    ctx.closePath();
    ctx.fillStyle = state.hoverCorner ? '#fbf3e2' : '#efe3cc';
    ctx.fill();
    ctx.strokeStyle = 'rgba(46, 42, 38, 0.28)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 底部安静页码与轻提示
    ctx.font = '500 10.5px "FSV-Serif", "Songti SC", Georgia, serif';
    ctx.fillStyle = 'rgba(243, 234, 216, 0.68)';
    ctx.textAlign = 'right';
    ctx.fillText(`${faceIdx + 1} / 3 · 点击翻页`, W - 14, H - 10);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawPixelBookOverlay(faceIdx, t) {
    ctx.save();
    ctx.scale(BOOK_SCALE, BOOK_SCALE);
    // 淡淡的立体书中缝折痕阴影，让像素页同样像摊开的立体书一页
    const midX = W * 0.5;
    const crease = ctx.createLinearGradient(midX - 18, 0, midX + 18, 0);
    crease.addColorStop(0, 'rgba(2, 6, 14, 0)');
    crease.addColorStop(0.46, 'rgba(2, 6, 14, 0.24)');
    crease.addColorStop(0.5, 'rgba(255, 248, 232, 0.10)');
    crease.addColorStop(0.54, 'rgba(2, 6, 14, 0.20)');
    crease.addColorStop(1, 'rgba(2, 6, 14, 0)');
    ctx.fillStyle = crease;
    ctx.fillRect(midX - 18, 0, 36, H);

    // 极细内框书边
    ctx.strokeStyle = 'rgba(243, 234, 216, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

    drawPageCornerHint(faceIdx, t);
    ctx.restore();
  }

  function renderPixelFace(pixelMode, p) {
    ctx.save();
    if (state.shake > 0.1 && pixelMode === 1) {
      ctx.translate(
        Math.round((Math.random() - 0.5) * state.shake),
        Math.round((Math.random() - 0.5) * state.shake)
      );
    }

    drawBackground(state.time);

    if (pixelMode === 2) {
      // 沿进度条远侧雪坡的 6 栋温馨雪村小屋
      for (const g of state.gifts) {
        drawVillageHouse(g.x, 214, g.dropped);
      }

      // 进度条轨道
      drawProgressTrack(p, 2);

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
        const bt = state.bigGift.t;
        const bx = 542 + (570 - 542) * bt;
        const by = 132 + (236 - 132) * (bt * bt) - Math.sin(bt * Math.PI) * 14;
        drawGiftBox(bx, by, BOX_THEMES[0], 1.15, true, 0);
        if (state.bigGift.landed) {
          const hy = 186 - Math.sin(state.time * 5) * 4;
          px(591, hy, 2, 2, '#ff5c7a');
          px(595, hy, 2, 2, '#ff5c7a');
          px(590, hy + 2, 8, 2, '#ff5c7a');
          px(592, hy + 4, 4, 2, '#ff5c7a');
          px(593, hy + 6, 2, 1, '#ff5c7a');
        }
      }
    } else {
      // 面 3：雪球追小熊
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
      drawProgressTrack(p, 1);

      if (!state.bearInCabin) {
        const bearX = TRACK_X + 52 + p * (TRACK_W - 92);
        drawTeddyBear(bearX, TRACK_Y - 1, {
          facing: 1,
          run: state.time * 16,
          hop: state.bearHop + Math.abs(Math.sin(state.time * 10)) * 2.5,
        });
      }

      if (!state.snowballCrashed) {
        const ballR = 8 + p * 22;
        const ballX = TRACK_X + p * (TRACK_W - 64);
        const ballY = p < 0.08 ? 168 + (p / 0.08) * (TRACK_Y - 168) : TRACK_Y;
        drawRollingSnowball(ballX, ballY, ballR, state.snowballRot);
      } else {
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

  function renderFaceTo(faceIdx, targetCtx, p, t) {
    const prevCtx = ctx;
    if (faceIdx === 0) {
      ctx = targetCtx;
      ctx.imageSmoothingEnabled = true;
      renderPaperBookLoader(p, t);
    } else if (pixelCtx) {
      ctx = pixelCtx;
      pixelCtx.clearRect(0, 0, W, H);
      renderPixelFace(faceIdx === 1 ? 2 : 1, p);
      ctx = targetCtx;
      targetCtx.imageSmoothingEnabled = false;
      targetCtx.drawImage(pixelCanvas, 0, 0, W * BOOK_SCALE, H * BOOK_SCALE);
      targetCtx.imageSmoothingEnabled = true;
      drawPixelBookOverlay(faceIdx, t);
    }
    ctx = prevCtx;
  }

  function renderBookFlip(fromCanvas, toCanvas, rawProgress, dir) {
    const t = Math.max(0, Math.min(1, rawProgress));
    const u = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const fw = W * BOOK_SCALE;
    const fh = H * BOOK_SCALE;
    const hw = fw * 0.5;

    mainCtx.save();
    mainCtx.imageSmoothingEnabled = true;
    mainCtx.clearRect(0, 0, fw, fh);

    if (dir >= 0) {
      // 向前翻页（右页向左翻起落至左侧）
      mainCtx.drawImage(fromCanvas, 0, 0, hw, fh, 0, 0, hw, fh);
      mainCtx.drawImage(toCanvas, hw, 0, hw, fh, hw, 0, hw, fh);

      // 翻开过程中在下方新页上投射的书页软影
      const underShadowAlpha = (1 - u) * 0.44;
      if (underShadowAlpha > 0.01) {
        const sg = mainCtx.createLinearGradient(hw, 0, hw + hw * 0.42, 0);
        sg.addColorStop(0, `rgba(2, 6, 16, ${underShadowAlpha.toFixed(3)})`);
        sg.addColorStop(1, 'rgba(2, 6, 16, 0)');
        mainCtx.fillStyle = sg;
        mainCtx.fillRect(hw, 0, hw * 0.42, fh);
      }

      if (u < 0.5) {
        const ang = u * Math.PI;
        const sx = Math.max(0.008, Math.cos(ang));
        const leafW = hw * sx;
        const lift = Math.sin(ang) * 7 * BOOK_SCALE;
        mainCtx.drawImage(fromCanvas, hw, 0, hw, fh, hw, -lift * 0.35, leafW, fh + lift * 0.7);
        // 翻起页的纸面明暗与纸边厚线
        const shade = mainCtx.createLinearGradient(hw, 0, hw + leafW, 0);
        shade.addColorStop(0, 'rgba(2, 6, 16, 0.24)');
        shade.addColorStop(0.75, 'rgba(255, 248, 232, 0.08)');
        shade.addColorStop(1, 'rgba(2, 6, 16, 0.18)');
        mainCtx.fillStyle = shade;
        mainCtx.fillRect(hw, -lift * 0.35, leafW, fh + lift * 0.7);
        mainCtx.fillStyle = 'rgba(243, 234, 216, 0.72)';
        mainCtx.fillRect(hw + leafW - 2, -lift * 0.35, 2.5, fh + lift * 0.7);
      } else {
        const ang = (1 - u) * Math.PI;
        const sx = Math.max(0.008, Math.cos(ang));
        const leafW = hw * sx;
        const lift = Math.sin(ang) * 7 * BOOK_SCALE;
        const leftShadowAlpha = (1 - sx) * 0.38;
        if (leftShadowAlpha > 0.01) {
          const lsg = mainCtx.createLinearGradient(hw - hw * 0.45, 0, hw, 0);
          lsg.addColorStop(0, 'rgba(2, 6, 16, 0)');
          lsg.addColorStop(1, `rgba(2, 6, 16, ${leftShadowAlpha.toFixed(3)})`);
          mainCtx.fillStyle = lsg;
          mainCtx.fillRect(hw - hw * 0.45, 0, hw * 0.45, fh);
        }
        const lx = hw - leafW;
        mainCtx.drawImage(toCanvas, 0, 0, hw, fh, lx, -lift * 0.35, leafW, fh + lift * 0.7);
        const shade = mainCtx.createLinearGradient(lx, 0, hw, 0);
        shade.addColorStop(0, 'rgba(255, 248, 232, 0.12)');
        shade.addColorStop(0.78, 'rgba(2, 6, 16, 0.04)');
        shade.addColorStop(1, 'rgba(2, 6, 16, 0.24)');
        mainCtx.fillStyle = shade;
        mainCtx.fillRect(lx, -lift * 0.35, leafW, fh + lift * 0.7);
        mainCtx.fillStyle = 'rgba(243, 234, 216, 0.72)';
        mainCtx.fillRect(lx, -lift * 0.35, 2.5, fh + lift * 0.7);
      }
    } else {
      // 向后翻页（左页向右翻起落至右侧）
      mainCtx.drawImage(toCanvas, 0, 0, hw, fh, 0, 0, hw, fh);
      mainCtx.drawImage(fromCanvas, hw, 0, hw, fh, hw, 0, hw, fh);
      if (u < 0.5) {
        const ang = u * Math.PI;
        const sx = Math.max(0.008, Math.cos(ang));
        const leafW = hw * sx;
        const lift = Math.sin(ang) * 7 * BOOK_SCALE;
        mainCtx.drawImage(fromCanvas, 0, 0, hw, fh, hw - leafW, -lift * 0.35, leafW, fh + lift * 0.7);
      } else {
        const ang = (1 - u) * Math.PI;
        const sx = Math.max(0.008, Math.cos(ang));
        const leafW = hw * sx;
        const lift = Math.sin(ang) * 7 * BOOK_SCALE;
        mainCtx.drawImage(toCanvas, hw, 0, hw, fh, hw, -lift * 0.35, leafW, fh + lift * 0.7);
      }
    }

    // 书脊中缝立体线
    const spineG = mainCtx.createLinearGradient(hw - 12, 0, hw + 12, 0);
    spineG.addColorStop(0, 'rgba(0, 0, 0, 0)');
    spineG.addColorStop(0.5, 'rgba(0, 0, 0, 0.34)');
    spineG.addColorStop(1, 'rgba(0, 0, 0, 0)');
    mainCtx.fillStyle = spineG;
    mainCtx.fillRect(hw - 12, 0, 24, fh);

    mainCtx.restore();
  }

  function render() {
    const p = state.displayProgress;
    const t = state.time;
    if (state.flip.active && faceCtxA && faceCtxB) {
      renderFaceTo(state.flip.fromFace, faceCtxA, p, t);
      renderFaceTo(state.flip.toFace, faceCtxB, p, t);
      renderBookFlip(faceCanvasA, faceCanvasB, state.flip.t, state.flip.dir);
      return;
    }
    renderFaceTo(state.activeFace, mainCtx, p, t);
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
    if (currentEffectiveFace() !== 1) return -1;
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
    state.hoverCorner = x >= W - 84 && y <= 76;
    const idx = findGiftAt(x, y);
    state.hoverGiftIdx = idx;
    canvas.style.cursor = 'pointer';
  }

  let lastCanvasTapAt = 0;
  function handleCanvasActivate(ev, fromPointer) {
    const now = performance.now();
    if (!fromPointer && (now - lastCanvasTapAt) < 550) return;
    if (fromPointer) lastCanvasTapAt = now;
    ensureAudio();
    const { x, y } = getCanvasCoords(ev);
    markUserInteracted();

    // 点击右上角翻页卷角：三面一律翻至下一页
    if (x >= W - 84 && y <= 76) {
      flipNext({ manual: true });
      return;
    }

    const face = currentEffectiveFace();
    if (face === 0) {
      flipNext({ manual: true });
      return;
    }
    if (face === 1) {
      const idx = findGiftAt(x, y);
      if (idx >= 0) {
        openGift(idx, false);
        return;
      }
      if (Math.abs(x - 594) < 30 && Math.abs(y - 220) < 34) {
        state.bearHop = 12;
        SFX.hop();
        return;
      }
      flipNext({ manual: true });
      return;
    }
    // face === 2（雪球追小熊）：点中奔跑小熊可跳跃，点其余区域翻回第 1 面纸艺立体书
    const bearX = TRACK_X + 52 + state.displayProgress * (TRACK_W - 92);
    if (!state.bearInCabin && Math.hypot(x - bearX, y - (TRACK_Y - 14)) < 28) {
      state.bearHop = 13;
      SFX.hop();
      spawnBurst(x, y, ['#ffffff', '#dceeff', '#a6d2ff'], 10, 0.6);
      return;
    }
    flipNext({ manual: true });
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

  // ── 模式切换 & 进入按钮（翻面绝不重置加载进度） ────────────────────────────
  function setMode(m) {
    const face = m === 0 ? 0 : (m === 1 ? 2 : 1);
    flipToFace(face, { manual: true, dir: 1 });
  }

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
    // 1) 立即停止 2D 动画并触发第三幕左侧书脊 3D 翻页（650ms，prefers-reduced-motion 下柔和淡出）
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    loadEl.dataset.loaderAct = '3';
    loadEl.classList.add('is-exiting');
    loadEl.style.pointerEvents = 'none';

    if (INSTANT_EXIT) {
      destroyLoader();
      if (loadEl.parentNode) loadEl.remove();
      document.body?.classList?.remove('is-loading');
      triggerWake();
      return;
    }

    const reducedMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const exitMs = reducedMotion ? 270 : 680;

    // 2) 翻页完成并彻底移除加载层合成层后，恢复底层 HUD 并唤醒 3D 主渲染循环
    setTimeout(() => {
      if (loadEl.parentNode) loadEl.remove();
      document.body?.classList?.remove('is-loading');
      const finishWake = () => {
        destroyLoader();
        triggerWake();
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(finishWake);
      } else {
        finishWake();
      }
    }, exitMs);
  }

  function destroyLoader() {
    if (state.destroyed) return;
    state.destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (state.autoDismissTimer) clearTimeout(state.autoDismissTimer);
    canvas.removeEventListener('mousemove', onCanvasMove);
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas.removeEventListener('click', onCanvasClick);
    try {
      if (audioCtx && audioCtx.state !== 'closed') audioCtx.close().catch(() => {});
    } catch (_) {}
  }

  if (btnMode0) {
    btnMode0.addEventListener('click', () => {
      ensureAudio();
      markUserInteracted();
      flipToFace(0, { manual: true, dir: 1 });
    });
  }
  if (btnMode2) {
    btnMode2.addEventListener('click', () => {
      ensureAudio();
      markUserInteracted();
      flipToFace(1, { manual: true, dir: 1 });
    });
  }
  if (btnMode1) {
    btnMode1.addEventListener('click', () => {
      ensureAudio();
      markUserInteracted();
      flipToFace(2, { manual: true, dir: 1 });
    });
  }
  if (btnFlipNext) {
    btnFlipNext.addEventListener('click', () => {
      ensureAudio();
      markUserInteracted();
      flipNext({ manual: true });
    });
  }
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
    flipNext() {
      return flipNext({ manual: true });
    },
    flipTo(faceIndex) {
      return flipToFace(faceIndex, { manual: true, dir: 1 });
    },
    openAllGifts() {
      openAllGifts();
    },
    replay() {
      resetGifts();
      state.activeFace = 0;
      state.manualFlipped = false;
      state.autoFlipStage = 0;
      state.lastAutoFlipAt = 0;
      state.flip.active = false;
      syncFaceButtons();
      state.displayProgress = 0;
      state.creepCap = 0;
      state.targetProgress = 1.0;
    },
    complete() {
      state.sceneReady = true;
      state.targetProgress = 1.0;
      state.displayProgress = 1.0;
      state.stageLabel = '棉纸书页已就绪，点击揭开腊印翻开山谷';
      syncStatusDOM();
      if (INSTANT_EXIT) {
        dismissLoader();
        return;
      }
      // 确认 Three.js 3D 首帧已真正完成绘制后再允许揭页，杜绝黑屏期提前翻开
      const readyNow = () => {
        showEnterReady();
        if (state.finaleTriggered) {
          scheduleAutoDismissIfNeeded();
        }
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => requestAnimationFrame(readyNow));
      } else {
        readyNow();
      }
    },
    setAct(act) {
      if (act === 1 || act === '1') {
        state.flip.active = false;
        state.manualFlipped = true;
        if (state.autoDismissTimer) {
          clearTimeout(state.autoDismissTimer);
          state.autoDismissTimer = null;
        }
        state.activeFace = 0;
        syncLoaderActAttr(0);
        syncFaceButtons();
      } else if (act === 2 || act === '2') {
        state.flip.active = false;
        state.manualFlipped = true;
        if (state.autoDismissTimer) {
          clearTimeout(state.autoDismissTimer);
          state.autoDismissTimer = null;
        }
        state.activeFace = 1;
        syncLoaderActAttr(1);
        syncFaceButtons();
      } else if (act === 3 || act === '3') {
        dismissLoader();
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
      const effFace = currentEffectiveFace();
      return {
        mode: state.mode,
        activeFace: effFace,
        faceName: FACE_NAMES[effFace] || 'paper',
        isFlipping: !!state.flip.active,
        flipProgress: state.flip.active ? +state.flip.t.toFixed(3) : 0,
        flipCount: state.flipCount,
        autoFlipStage: state.autoFlipStage,
        manualFlipped: state.manualFlipped,
        targetProgress: +state.targetProgress.toFixed(3),
        displayProgress: +state.displayProgress.toFixed(3),
        stageLabel: state.stageLabel,
        selectedQualityTier,
        selectedPlayMode,
        sceneReady: state.sceneReady,
        finaleTriggered: state.finaleTriggered,
        openedGifts: state.gifts.filter((g) => g.opened).length,
        recoveryVisible: !!(recoveryBarEl && recoveryBarEl.isConnected),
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

  // 启动首帧渲染
  rafId = requestAnimationFrame(loop);
})();
