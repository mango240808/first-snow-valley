// 手机端极简横屏全功能触控系统（小巧半透明浮层 + 多点独立摇杆 + 高灵敏顺滑视角 + 100% 桌面端功能收纳）
// 仅在触屏设备或 ?mobile=1 测试模式下激活，对桌面键鼠 0 干扰

const SENS_STORAGE_KEY = 'fsv_mobile_look_sens';
const SENS_PRESETS = {
  low:  { label: '低', mul: 0.72 },
  mid:  { label: '中', mul: 1.00 },
  high: { label: '高', mul: 1.45 },
};

export function createMobileControls({
  canvas,
  onLookDelta,
  onInteract,
  onJump,
  onBreath,
  onSnowballStart,
  onSnowballRelease,
  onEscape,
  onAction,
  isOverlayActive,
  isTelescopeActive,
  isBackVisible,
  onTelescopeZoomDelta,
  getPromptState,
} = {}) {
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const forceMobile = params?.get('mobile') === '1' || params?.get('mode') === 'mobile';
  const isTouchDevice = typeof window !== 'undefined' && window.FirstSnowDevice
    ? window.FirstSnowDevice.isMobile
    : (
      forceMobile
      || (typeof window !== 'undefined' && (
        window.matchMedia?.('(pointer: coarse)')?.matches
        || ('ontouchstart' in window && navigator.maxTouchPoints > 0)
        || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
      ))
    );

  let savedSens = 'mid';
  try {
    const s = window.localStorage?.getItem(SENS_STORAGE_KEY);
    if (s && SENS_PRESETS[s]) savedSens = s;
  } catch (_) {}

  const uaStr = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const isWeChat = /MicroMessenger/i.test(uaStr);
  const isQQBrowser = /MQQBrowser|QQBrowser/i.test(uaStr) && !isWeChat;
  const isIOS = /iPhone|iPad|iPod/i.test(uaStr);

  const state = {
    enabled: !!isTouchDevice,
    isWeChat,
    isQQBrowser,
    isIOS,
    virtualLandscape: false,
    moveX: 0,
    moveY: 0,
    sprint: false,
    drawerOpen: false,
    landscapeTipDismissed: false,
    sensKey: savedSens,
    sensMul: SENS_PRESETS[savedSens].mul,
    joyPointerId: null,
    lookPointerId: null,
    lookLastX: 0,
    lookLastY: 0,
    lookDownX: 0,
    lookDownY: 0,
    lookMoved: 0,
    pinchDist: 0,
    activeTouches: new Map(),
  };

  if (!isTouchDevice || typeof document === 'undefined') {
    return {
      enabled: false,
      getMove: () => ({ x: 0, y: 0, sprint: false }),
      getLookSensitivity: () => 1.0,
      isLooking: () => false,
      update: () => {},
      getState: () => ({ enabled: false }),
      setJoystick: () => {},
      toggleDrawer: () => false,
    };
  }

  document.documentElement.classList.add('is-mobile-touch');
  document.body.classList.add('is-mobile-touch');

  // ── 1. 暗胡桃木漆 + 暖铜绘本风手游级 HUD（安全区避让 · >=44px 触控热区 · 右上角常驻静音） ──
  const SVG_MUTE_ON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/></svg>';
  const SVG_MUTE_OFF = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
  const SVG_MENU = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>';
  const SVG_SNOWBALL = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M9.5 9.5a3.5 3.5 0 0 1 4.2-.8"/><circle cx="15" cy="14.5" r="0.8" fill="currentColor"/></svg>';
  const SVG_JUMP = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M6.5 10.5 12 5l5.5 5.5"/></svg>';
  const SVG_INTERACT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>';
  const SVG_ROTATE = '<svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="7" width="14" height="10" rx="2"/><path d="M22 10a7 7 0 0 0-3-4.5"/><path d="M22 6v4h-4"/><path d="M10 21a7 7 0 0 0 9-1.5"/></svg>';

  const root = document.createElement('div');
  root.id = 'mobile-hud';
  root.className = 'mobile-hud';
  root.innerHTML = `
    <div class="mc-rotate-overlay" id="mc-rotate-overlay" aria-hidden="true">
      <div class="mc-rotate-card">
        <div class="mc-rotate-ico">${SVG_ROTATE}</div>
        <div class="mc-rotate-title">${isWeChat ? '微信内置浏览器 · 一键横屏' : '横屏漫游画幅更舒展'}</div>
        <div class="mc-rotate-sub">${isWeChat ? '微信默认锁定竖屏，点下方按钮即可开启软件横屏（也可在右上角用系统浏览器打开）' : '左手摇杆漫步 · 右手划屏环顾 · 右上角景致菜单收纳全部功能'}</div>
        <div class="mc-rotate-btns">
          <button type="button" class="mc-rot-btn is-primary" id="mc-btn-landscape">${isWeChat ? '一键开启横屏' : '一键横屏全屏'}</button>
          <button type="button" class="mc-rot-btn" id="mc-btn-keep-portrait">继续竖屏浏览</button>
        </div>
      </div>
    </div>

    <div class="mc-joy-zone" id="mc-joy-zone" aria-label="移动摇杆区">
      <div class="mc-joy-base" id="mc-joy-base">
        <div class="mc-joy-ring"></div>
        <div class="mc-joy-knob" id="mc-joy-knob"></div>
      </div>
      <span class="mc-joy-sprint-tag" id="mc-joy-sprint-tag">疾步</span>
    </div>

    <div class="mc-right-pad" id="mc-right-pad">
      <div class="mc-sub-arc">
        <button type="button" class="mc-mini-btn" id="mc-snowball-btn" title="长按蓄力扔雪球" aria-label="扔雪球">${SVG_SNOWBALL}</button>
        <button type="button" class="mc-mini-btn" id="mc-jump-btn" title="跳跃" aria-label="跳跃">${SVG_JUMP}</button>
      </div>
      <button type="button" class="mc-interact-btn" id="mc-interact-btn" aria-label="互动">
        <span class="mc-ia-ico">${SVG_INTERACT}</span>
        <span class="mc-ia-label" id="mc-ia-label">互动</span>
      </button>
    </div>

    <div class="mc-top-right" id="mc-menu-wrap">
      <button type="button" class="mc-top-pill mc-back-pill is-hidden" id="mc-esc-btn" title="返回 / 退出">返回</button>
      <button type="button" class="mc-top-pill mc-mute-pill" id="mc-mute-btn" aria-pressed="false" title="静音（记住选择）" aria-label="声音开关">${SVG_MUTE_ON}</button>
      <button type="button" class="mc-top-pill mc-fs-pill" id="mc-fs-btn" title="切换全屏横屏" aria-label="切换全屏"></button>
      <button type="button" class="mc-top-pill mc-menu-toggle" id="mc-menu-toggle" aria-expanded="false" aria-label="景致与功能">${SVG_MENU}<span class="mc-fs-txt">景致</span></button>
      <div class="mc-drawer" id="mc-drawer" aria-hidden="true">
        <div class="mc-drawer-sec">
          <div class="mc-drawer-hd">配乐与声音</div>
          <div class="mc-music-title" id="mc-bgm-title">You and Me</div>
          <div class="mc-seg-row" id="mc-music-row">
            <button type="button" class="mc-seg-btn" data-act="bgm:prev">上一首</button>
            <button type="button" class="mc-seg-btn" data-act="bgm:next">下一首</button>
            <button type="button" class="mc-seg-btn is-active" id="mc-bgm-loop-btn" data-act="bgm:loop">列表循环</button>
            <button type="button" class="mc-seg-btn" id="mc-drawer-mute-btn" data-act="bgm:mute">静音</button>
          </div>
        </div>
        <div class="mc-drawer-sec">
          <div class="mc-drawer-hd">画质档位</div>
          <div class="mc-seg-row" id="mc-quality-row">
            <button type="button" class="mc-seg-btn" data-act="quality:performance" data-quality-tier="performance">流畅高清</button>
            <button type="button" class="mc-seg-btn" data-act="quality:high" data-quality-tier="high">高画质</button>
            <button type="button" class="mc-seg-btn" data-act="quality:cinematic" data-quality-tier="cinematic">电影级</button>
          </div>
        </div>
        <div class="mc-drawer-sec">
          <div class="mc-drawer-hd">视角灵敏度</div>
          <div class="mc-seg-row" id="mc-sens-row">
            <button type="button" class="mc-seg-btn" data-sens="low">低</button>
            <button type="button" class="mc-seg-btn" data-sens="mid">中</button>
            <button type="button" class="mc-seg-btn" data-sens="high">高</button>
          </div>
        </div>
        <div class="mc-drawer-sec mc-indoor-only">
          <div class="mc-drawer-hd">木屋快捷控制</div>
          <div class="mc-drawer-grid">
            <button type="button" class="mc-d-btn" data-act="exit-cabin">走出木屋</button>
            <button type="button" class="mc-d-btn" data-act="polaroid">拍立得留影</button>
          </div>
        </div>
        <div class="mc-drawer-sec mc-outdoor-only">
          <div class="mc-drawer-hd">降雪 · 时段 · 取景</div>
          <div class="mc-seg-row">
            <button type="button" class="mc-seg-btn" data-act="snow:stopped">停雪</button>
            <button type="button" class="mc-seg-btn" data-act="snow:fine">细雪</button>
            <button type="button" class="mc-seg-btn" data-act="snow:heavy">大雪</button>
            <button type="button" class="mc-seg-btn" data-act="snow:blizzard">风雪</button>
          </div>
          <div class="mc-seg-row" style="margin-top:6px;">
            <button type="button" class="mc-seg-btn" data-act="phase:1">雪夜</button>
            <button type="button" class="mc-seg-btn" data-act="phase:2">晨曦</button>
            <button type="button" class="mc-seg-btn" data-act="phase:3">正午</button>
            <button type="button" class="mc-seg-btn" data-act="phase:4">暮色</button>
          </div>
          <div class="mc-seg-row" style="margin-top:6px;">
            <button type="button" class="mc-seg-btn" data-act="view:valley">山谷</button>
            <button type="button" class="mc-seg-btn" data-act="view:cabin">木屋</button>
            <button type="button" class="mc-seg-btn" data-act="view:ridge">山脊</button>
          </div>
        </div>
        <div class="mc-drawer-sec mc-outdoor-only">
          <div class="mc-drawer-hd">星云圣诞树</div>
          <div class="mc-drawer-grid">
            <button type="button" class="mc-d-btn" data-act="tree-form">聚树 / 散开</button>
            <button type="button" class="mc-d-btn" data-act="tree-morph">切换星云形态</button>
            <button type="button" class="mc-d-btn" data-act="tree-heart">比心互动</button>
            <button type="button" class="mc-d-btn" data-act="tree-theme">切换星光配色</button>
            <button type="button" class="mc-d-btn" data-act="tree-fw">燃放烟花</button>
            <button type="button" class="mc-d-btn" data-act="tree-gesture">手势识别</button>
            <button type="button" class="mc-d-btn" data-act="tree-photo">挂上照片</button>
            <button type="button" class="mc-d-btn" data-act="breath">呼出白雾</button>
          </div>
        </div>
        <div class="mc-drawer-sec mc-outdoor-only">
          <div class="mc-drawer-hd">山谷探索与彩蛋</div>
          <div class="mc-drawer-grid">
            <button type="button" class="mc-d-btn" data-act="polaroid">拍立得留影</button>
            <button type="button" class="mc-d-btn" data-act="echo">山谷回声</button>
            <button type="button" class="mc-d-btn" data-act="snowman-outfit">雪人换装</button>
            <button type="button" class="mc-d-btn" data-act="ridge">山脊自由视角</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const rotateOverlay = root.querySelector('#mc-rotate-overlay');
  const btnLandscape = root.querySelector('#mc-btn-landscape');
  const btnKeepPortrait = root.querySelector('#mc-btn-keep-portrait');
  const joyZone = root.querySelector('#mc-joy-zone');
  const joyBase = root.querySelector('#mc-joy-base');
  const joyKnob = root.querySelector('#mc-joy-knob');
  const sprintTag = root.querySelector('#mc-joy-sprint-tag');
  const interactBtn = root.querySelector('#mc-interact-btn');
  const interactLabel = root.querySelector('#mc-ia-label');
  const snowballBtn = root.querySelector('#mc-snowball-btn');
  const jumpBtn = root.querySelector('#mc-jump-btn');
  const escBtn = root.querySelector('#mc-esc-btn');
  const muteBtn = root.querySelector('#mc-mute-btn');
  const drawerMuteBtn = root.querySelector('#mc-drawer-mute-btn');
  const fsBtn = root.querySelector('#mc-fs-btn');
  const menuToggle = root.querySelector('#mc-menu-toggle');
  const drawer = root.querySelector('#mc-drawer');
  const sensBtns = [...root.querySelectorAll('.mc-seg-btn[data-sens]')];
  const qualityTierBtns = [...root.querySelectorAll('.mc-seg-btn[data-quality-tier]')];
  const bgmTitleEl = root.querySelector('#mc-bgm-title');
  const bgmLoopBtn = root.querySelector('#mc-bgm-loop-btn');

  function setMuteUI(isMuted) {
    const m = !!isMuted;
    if (muteBtn) {
      muteBtn.innerHTML = m ? SVG_MUTE_OFF : SVG_MUTE_ON;
      muteBtn.classList.toggle('is-muted', m);
      muteBtn.setAttribute('aria-pressed', m ? 'true' : 'false');
      muteBtn.title = m ? '取消静音（恢复音乐与环境声）' : '静音（记住选择）';
      muteBtn.setAttribute('aria-label', muteBtn.title);
    }
    if (drawerMuteBtn) {
      drawerMuteBtn.textContent = m ? '恢复声音' : '静音';
      drawerMuteBtn.classList.toggle('is-active', m);
    }
  }
  muteBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onAction?.('bgm:mute');
  });

  function setMusicUI({ shortTitle, title, loopMode, loopLabel } = {}) {
    if (bgmTitleEl && (shortTitle || title)) {
      bgmTitleEl.textContent = shortTitle || title;
    }
    if (bgmLoopBtn) {
      bgmLoopBtn.textContent = loopLabel || '列表循环';
      bgmLoopBtn.classList.toggle('is-active', loopMode !== 'narrative');
    }
  }

  function setQualityUI(tier) {
    for (const b of qualityTierBtns) {
      const on = b.dataset.qualityTier === tier;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  function syncSensUI() {
    for (const b of sensBtns) {
      b.classList.toggle('is-active', b.dataset.sens === state.sensKey);
    }
  }
  syncSensUI();
  for (const b of sensBtns) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const k = b.dataset.sens;
      if (!SENS_PRESETS[k]) return;
      state.sensKey = k;
      state.sensMul = SENS_PRESETS[k].mul;
      try { window.localStorage?.setItem(SENS_STORAGE_KEY, k); } catch (_) {}
      syncSensUI();
      window.__merged?.toast?.(`视角滑动灵敏度：${SENS_PRESETS[k].label}`);
    });
  }

  // ── 2. 真全屏 + 横屏锁定 + 微信/iOS 虚拟横屏（原生全屏与 CSS 虚拟横屏严格互斥，根治 QQ 浏览器全屏错位/双旋转） ──
  function getPhysicalWH() {
    const rect = document.documentElement.getBoundingClientRect();
    return {
      pw: Math.max(1, Math.round(rect.width || window.innerWidth || document.documentElement.clientWidth || 1)),
      ph: Math.max(1, Math.round(rect.height || window.innerHeight || document.documentElement.clientHeight || 1)),
    };
  }

  function isFullscreenNow() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  const SVG_FS_ENTER = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
  const SVG_FS_EXIT = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';

  function syncFsButton() {
    if (!fsBtn) return;
    const on = isFullscreenNow() || state.virtualLandscape;
    const enterLbl = (state.isWeChat || state.isQQBrowser) ? '横屏' : '全屏';
    fsBtn.innerHTML = on
      ? `${SVG_FS_EXIT}<span class="mc-fs-txt">退出</span>`
      : `${SVG_FS_ENTER}<span class="mc-fs-txt">${enterLbl}</span>`;
    fsBtn.title = on ? '退出横屏 / 全屏' : ((state.isWeChat || state.isQQBrowser) ? '一键开启横屏全屏' : '切换全屏横屏');
    fsBtn.setAttribute('aria-label', fsBtn.title);
    fsBtn.classList.toggle('is-active', on);
  }

  function applyVirtualLandscape(enable, { silent = false } = {}) {
    const { pw, ph } = getPhysicalWH();
    const canVirtual = !!enable && ph > pw + 20;
    const changed = canVirtual !== state.virtualLandscape;
    // 允许在 html:fullscreen（竖屏全屏，如 QQ 浏览器锁定竖屏时）内部旋转 body，实现“真全屏无地址栏 + 强制横屏”！
    state.virtualLandscape = canVirtual;
    window.__virtualLandscape = canVirtual;
    if (canVirtual) {
      document.documentElement.style.setProperty('--vl-w', `${ph}px`);
      document.documentElement.style.setProperty('--vl-h', `${pw}px`);
      document.body.classList.add('is-virtual-landscape', 'is-mobile-landscape');
    } else {
      document.documentElement.style.removeProperty('--vl-w');
      document.documentElement.style.removeProperty('--vl-h');
      document.body.classList.remove('is-virtual-landscape');
    }
    syncFsButton();
    if (changed || canVirtual) {
      try { window.scrollTo(0, 0); } catch (_) {}
      window.dispatchEvent(new Event('resize'));
    }
    if (changed && !silent) {
      window.__merged?.toast?.(
        canVirtual
          ? '已开启横屏模式 · 请将手机逆时针横握（点右上角「退出」可切回竖屏）'
          : '已切回竖屏模式'
      );
    }
    return canVirtual;
  }

  let fsFallbackTimer = null;
  async function requestLandscapeFullscreen({ toggleExit = false } = {}) {
    if (fsFallbackTimer) { clearTimeout(fsFallbackTimer); fsFallbackTimer = null; }
    if (toggleExit && (isFullscreenNow() || state.virtualLandscape)) {
      if (state.virtualLandscape) applyVirtualLandscape(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (_) {}
      try { screen.orientation?.unlock?.(); } catch (_) {}
      syncFsButton();
      setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
      setTimeout(() => window.dispatchEvent(new Event('resize')), 380);
      return;
    }
    const el = document.documentElement;
    // 微信 & iOS 直接启用虚拟横屏（跳过必然失败或闪黑的全屏 API）
    if (state.isWeChat || state.isIOS) {
      state.landscapeTipDismissed = true;
      const { pw, ph } = getPhysicalWH();
      if (ph > pw + 40) applyVirtualLandscape(true);
      syncOrientationOverlay();
      syncFsButton();
      return;
    }
    if (state.virtualLandscape) applyVirtualLandscape(false, { silent: true });

    let lockedNative = false;
    try {
      if (!isFullscreenNow()) {
        if (el.requestFullscreen) {
          await (state.isQQBrowser ? el.requestFullscreen() : el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen()));
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      }
    } catch (_) {}
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
        lockedNative = true;
      }
    } catch (_) {}

    try { window.scrollTo(0, 0); } catch (_) {}
    state.landscapeTipDismissed = true;
    syncOrientationOverlay();
    syncFsButton();

    // 等待浏览器旋屏/全屏动画落地后检查物理宽高：若浏览器（尤其是 QQ 浏览器）进入竖屏全屏但未物理转横，则自动旋转 body 进入虚拟横屏！
    const settleDelay = (lockedNative && !state.isQQBrowser) ? 260 : 480;
    fsFallbackTimer = setTimeout(() => {
      fsFallbackTimer = null;
      const { pw, ph } = getPhysicalWH();
      if (ph > pw + 40 && !state.virtualLandscape) {
        applyVirtualLandscape(true);
      } else if (pw > ph + 20 && state.virtualLandscape) {
        applyVirtualLandscape(false, { silent: true });
      }
      syncOrientationOverlay();
      syncFsButton();
      window.dispatchEvent(new Event('resize'));
    }, settleDelay);
    setTimeout(() => { try { window.scrollTo(0, 0); } catch (_) {} window.dispatchEvent(new Event('resize')); }, 120);
    setTimeout(() => { try { window.scrollTo(0, 0); } catch (_) {} window.dispatchEvent(new Event('resize')); }, 360);
    setTimeout(() => { try { window.scrollTo(0, 0); } catch (_) {} window.dispatchEvent(new Event('resize')); }, 760);
  }

  function syncOrientationOverlay() {
    const { pw, ph } = getPhysicalWH();
    // 仅当物理视口真正变为横屏时才撤销虚拟横屏（绝不因进入竖屏全屏而撤销，根治 QQ 浏览器无法横屏）
    if (pw > ph + 20 && state.virtualLandscape) {
      applyVirtualLandscape(false, { silent: true });
    } else if (state.virtualLandscape && ph > pw + 20) {
      document.documentElement.style.setProperty('--vl-w', `${ph}px`);
      document.documentElement.style.setProperty('--vl-h', `${pw}px`);
    }
    const isPhysicalPortrait = ph > pw + 40;
    const effectivePortrait = isPhysicalPortrait && !state.virtualLandscape;
    const loaderStillVisible = !!(document.getElementById('load') && window.FirstSnowLoader?.isVisible?.());
    const show = effectivePortrait && !state.landscapeTipDismissed && !forceMobile && !loaderStillVisible;
    rotateOverlay.classList.toggle('is-visible', show);
    rotateOverlay.setAttribute('aria-hidden', String(!show));
    document.body.classList.toggle('is-mobile-landscape', !effectivePortrait);
    syncFsButton();
  }
  syncOrientationOverlay();
  window.addEventListener('resize', syncOrientationOverlay);
  window.addEventListener('orientationchange', () => {
    setTimeout(syncOrientationOverlay, 80);
    setTimeout(syncOrientationOverlay, 260);
  });
  window.visualViewport?.addEventListener('resize', syncOrientationOverlay);
  const onFsChange = () => {
    syncOrientationOverlay();
    syncFsButton();
    setTimeout(() => { syncOrientationOverlay(); window.dispatchEvent(new Event('resize')); }, 100);
    setTimeout(() => { syncOrientationOverlay(); window.dispatchEvent(new Event('resize')); }, 360);
    setTimeout(() => { syncOrientationOverlay(); window.dispatchEvent(new Event('resize')); }, 720);
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  // 在点击加载页「进入初雪山谷」时自动借由用户手势尝试全屏横屏，一步到位！
  document.getElementById('xl-enter')?.addEventListener('click', () => {
    requestLandscapeFullscreen({ toggleExit: false });
  }, { passive: true });

  btnLandscape?.addEventListener('click', (e) => {
    e.stopPropagation();
    requestLandscapeFullscreen({ toggleExit: false });
  });
  btnKeepPortrait?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.landscapeTipDismissed = true;
    syncOrientationOverlay();
  });
  fsBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    requestLandscapeFullscreen({ toggleExit: true });
  });

  // ── 3. 左手多点独立虚拟摇杆（黄金手感 94px 底座，128px 热区，半透明防遮挡） ──
  const JOY_MAX_R = 36;
  let joyOriginX = 0;
  let joyOriginY = 0;

  function setJoystickVisual(nx, ny, sprint) {
    state.moveX = Math.max(-1, Math.min(1, nx));
    state.moveY = Math.max(-1, Math.min(1, ny));
    state.sprint = !!sprint;
    if (joyKnob) {
      joyKnob.style.transform = `translate(${(state.moveX * JOY_MAX_R).toFixed(1)}px, ${(-state.moveY * JOY_MAX_R).toFixed(1)}px)`;
    }
    sprintTag?.classList.toggle('is-active', state.sprint);
  }

  function resetJoystick() {
    state.joyPointerId = null;
    joyBase?.classList.remove('is-active');
    setJoystickVisual(0, 0, false);
  }

  function updateJoystickFromPointer(cx, cy) {
    const dsx = cx - joyOriginX;
    const dsy = cy - joyOriginY;
    const dx = state.virtualLandscape ? dsy : dsx;
    const dy = state.virtualLandscape ? -dsx : dsy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_MAX_R, dist);
    const ang = Math.atan2(dy, dx);
    const nx = dist > 4 ? (Math.cos(ang) * clamped) / JOY_MAX_R : 0;
    const ny = dist > 4 ? (-Math.sin(ang) * clamped) / JOY_MAX_R : 0;
    setJoystickVisual(nx, ny, dist > JOY_MAX_R * 0.85);
  }

  joyZone.addEventListener('pointerdown', (e) => {
    if (isOverlayActive?.() || state.joyPointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();
    state.joyPointerId = e.pointerId;
    joyZone.setPointerCapture?.(e.pointerId);
    const rect = joyBase.getBoundingClientRect();
    joyOriginX = rect.left + rect.width * 0.5;
    joyOriginY = rect.top + rect.height * 0.5;
    joyBase.classList.add('is-active');
    updateJoystickFromPointer(e.clientX, e.clientY);
  });

  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== state.joyPointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromPointer(e.clientX, e.clientY);
  });

  const onJoyEnd = (e) => {
    if (e.pointerId !== state.joyPointerId) return;
    e.stopPropagation();
    resetJoystick();
  };
  joyZone.addEventListener('pointerup', onJoyEnd);
  joyZone.addEventListener('pointercancel', onJoyEnd);
  joyZone.addEventListener('lostpointercapture', () => {
    if (state.joyPointerId !== null) resetJoystick();
  });

  // ── 4. 高灵敏丝滑触控视角环顾（轻度非线性加速 + 零浏览器手势抢占 + 双指缩放） ──
  if (canvas) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && !forceMobile) return;
      if (isOverlayActive?.()) return;
      if (e.pointerId === state.joyPointerId) return;
      if (state.drawerOpen) toggleDrawer(false);
      state.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.activeTouches.size === 2 && isTelescopeActive?.()) {
        const pts = [...state.activeTouches.values()];
        state.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        state.lookPointerId = null;
        return;
      }
      if (state.lookPointerId === null) {
        state.lookPointerId = e.pointerId;
        state.lookDownX = state.lookLastX = e.clientX;
        state.lookDownY = state.lookLastY = e.clientY;
        state.lookMoved = 0;
        try { canvas.setPointerCapture?.(e.pointerId); } catch (_) {}
      }
    }, { passive: true });

    window.addEventListener('pointermove', (e) => {
      if (!state.activeTouches.has(e.pointerId)) return;
      state.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.activeTouches.size === 2 && isTelescopeActive?.()) {
        const pts = [...state.activeTouches.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (state.pinchDist > 0) {
          onTelescopeZoomDelta?.((d - state.pinchDist) * 0.015);
        }
        state.pinchDist = d;
        return;
      }
      if (e.pointerId !== state.lookPointerId) return;
      if (window.__cabinWipingFrost) return;
      const dsx = e.clientX - state.lookLastX;
      const dsy = e.clientY - state.lookLastY;
      state.lookLastX = e.clientX;
      state.lookLastY = e.clientY;
      // Round 22 P1: 丢弃多指误触/唤醒瞬间的异常坐标跳变，并钳制单帧最大步长杜绝甩头
      if (Math.hypot(dsx, dsy) > 120) return;
      const rawDx = state.virtualLandscape ? dsy : dsx;
      const rawDy = state.virtualLandscape ? -dsx : dsy;
      const dx = Math.max(-42, Math.min(42, rawDx));
      const dy = Math.max(-42, Math.min(42, rawDy));
      const step = Math.hypot(dx, dy);
      state.lookMoved += step;
      // 轻度非线性加速：慢划精准对准目标，快划一指顺滑 180° 转身
      const accel = 1.0 + Math.min(0.65, step * 0.022);
      const gain = state.sensMul * accel;
      const outDx = Math.max(-48, Math.min(48, dx * gain));
      const outDy = Math.max(-48, Math.min(48, dy * gain));
      onLookDelta?.(outDx, outDy);
    }, { passive: true });

    const onLookEnd = (e) => {
      state.activeTouches.delete(e.pointerId);
      if (state.activeTouches.size < 2) state.pinchDist = 0;
      if (e.pointerId === state.lookPointerId) {
        state.lookPointerId = null;
      }
    };
    const clearAllLookTouches = () => {
      state.activeTouches.clear();
      state.pinchDist = 0;
      state.lookPointerId = null;
    };
    window.addEventListener('pointerup', onLookEnd, { passive: true });
    window.addEventListener('pointercancel', onLookEnd, { passive: true });
    window.addEventListener('blur', clearAllLookTouches, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearAllLookTouches();
    });
  }

  // ── 5. 右侧精简动作按钮绑定（独立 pointerId 多点触控，左手推摇杆时右手点击 100% 灵敏不吞触控，且屏蔽延迟合成 click 双触发） ──
  function bindMultiTouchTap(el, handler) {
    if (!el) return;
    let downId = null;
    let sx = 0;
    let sy = 0;
    let lastPointerFireAt = 0;
    let lastAnyFireAt = 0;
    const invoke = (e, fromPointer) => {
      const now = performance.now();
      if (!fromPointer && (now - lastPointerFireAt) < 950) return;
      if ((now - lastAnyFireAt) < 220) return;
      lastAnyFireAt = now;
      if (fromPointer) lastPointerFireAt = now;
      try {
        handler(e);
      } finally {
        if (fromPointer) lastPointerFireAt = performance.now();
      }
    };
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      downId = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      el.classList.add('is-pressed');
      try { el.setPointerCapture?.(e.pointerId); } catch (_) {}
    });
    el.addEventListener('pointerup', (e) => {
      if (e.pointerId !== downId) return;
      e.stopPropagation();
      e.preventDefault();
      downId = null;
      el.classList.remove('is-pressed');
      if (Math.hypot(e.clientX - sx, e.clientY - sy) < 32) invoke(e, true);
    });
    const cancel = (e) => {
      if (downId !== null && (!e || e.pointerId === downId)) {
        downId = null;
        el.classList.remove('is-pressed');
      }
    };
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('lostpointercapture', () => { downId = null; el.classList.remove('is-pressed'); });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      invoke(e, false);
    });
  }

  bindMultiTouchTap(interactBtn, () => {
    if (interactBtn?.classList.contains('is-ready')) window.__fsvPaperBurst?.(interactBtn);
    onInteract?.();
  });
  bindMultiTouchTap(jumpBtn, () => { onJump?.(); });
  bindMultiTouchTap(escBtn, () => {
    if (state.drawerOpen) toggleDrawer(false);
    onEscape?.();
  });

  let snowballHolding = false;
  snowballBtn?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    snowballHolding = true;
    snowballBtn.classList.add('is-charging');
    onSnowballStart?.();
  });
  const endSnowball = (e) => {
    if (!snowballHolding) return;
    e?.stopPropagation?.();
    snowballHolding = false;
    snowballBtn?.classList.remove('is-charging');
    onSnowballRelease?.();
  };
  snowballBtn?.addEventListener('pointerup', endSnowball);
  snowballBtn?.addEventListener('pointercancel', endSnowball);

  // ── 6. 顶部全功能折叠抽屉（100% 桌面端功能 + 降雪/时段/取景/画质/灵敏度） ──
  function toggleDrawer(force) {
    const next = typeof force === 'boolean' ? force : !state.drawerOpen;
    state.drawerOpen = next;
    drawer?.classList.toggle('is-open', next);
    drawer?.setAttribute('aria-hidden', String(!next));
    menuToggle?.setAttribute('aria-expanded', String(next));
    menuToggle?.classList.toggle('is-active', next);
    return next;
  }

  menuToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDrawer();
  });

  drawer?.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.dataset.act;
      if (act === 'breath') {
        onBreath?.();
        toggleDrawer(false);
      } else if (act.startsWith('snow:')) {
        document.querySelector(`#snow-controls button[data-snow="${act.slice(5)}"]`)?.click();
      } else if (act.startsWith('phase:')) {
        document.querySelector(`#phase-controls button[data-phase="${act.slice(6)}"]`)?.click();
      } else if (act.startsWith('view:')) {
        document.querySelector(`#view-controls button[data-view="${act.slice(5)}"]`)?.click();
        toggleDrawer(false);
      } else {
        onAction?.(act);
        if (act !== 'tree-morph' && act !== 'tree-theme' && act !== 'quality' && !act.startsWith('quality:') && !act.startsWith('bgm:')) {
          toggleDrawer(false);
        }
      }
    });
  });

  // ── 7. 每帧轻量同步（上下文提示 + 返回键按需显隐） ─────────────────────────
  let lastPromptText = '';
  let lastHudHidden = false;
  let lastBackShown = false;
  function update() {
    const loaderVisible = !!(document.getElementById('load') && window.FirstSnowLoader?.isVisible?.());
    const overlayOn = loaderVisible || !!isOverlayActive?.();
    if (overlayOn !== lastHudHidden) {
      lastHudHidden = overlayOn;
      root.classList.toggle('is-overlay-active', overlayOn);
      if (overlayOn) resetJoystick();
    }
    const showBack = !!isBackVisible?.();
    if (showBack !== lastBackShown) {
      lastBackShown = showBack;
      escBtn?.classList.toggle('is-hidden', !showBack);
    }
    const pState = getPromptState?.();
    const raw = (pState?.text || '').trim();
    if (raw !== lastPromptText) {
      lastPromptText = raw;
      if (raw) {
        const clean = raw
          .replace(/^.*·\s*/, '')
          .replace(/点此或「互动」/g, '')
          .replace(/点「互动」/g, '')
          .replace(/按\s*[A-Z]\s*/g, '')
          .trim()
          .slice(0, 6);
        interactLabel.textContent = clean || '互动';
        interactBtn.classList.add('is-highlighted');
      } else {
        interactLabel.textContent = '互动';
        interactBtn.classList.remove('is-highlighted');
      }
    }
  }

  return {
    enabled: true,
    getMove: () => ({ x: state.moveX, y: state.moveY, sprint: state.sprint }),
    getLookSensitivity: () => state.sensMul,
    isLooking: () => state.lookPointerId !== null,
    update,
    setJoystick: (x, y, sprint = false) => setJoystickVisual(x, y, sprint),
    setSensitivity: (k) => {
      if (!SENS_PRESETS[k]) return state.sensMul;
      state.sensKey = k;
      state.sensMul = SENS_PRESETS[k].mul;
      syncSensUI();
      return state.sensMul;
    },
    toggleDrawer,
    setQualityUI,
    setMusicUI,
    setMuteUI,
    requestLandscapeFullscreen,
    setVirtualLandscape: (on) => applyVirtualLandscape(!!on),
    getState: () => ({
      enabled: true,
      isWeChat: state.isWeChat,
      virtualLandscape: state.virtualLandscape,
      moveX: +state.moveX.toFixed(2),
      moveY: +state.moveY.toFixed(2),
      sprint: state.sprint,
      drawerOpen: state.drawerOpen,
      sensKey: state.sensKey,
      sensMul: state.sensMul,
      isFullscreen: isFullscreenNow(),
      isLandscape: state.virtualLandscape || (window.visualViewport?.width || window.innerWidth) >= (window.visualViewport?.height || window.innerHeight),
      interactLabel: interactLabel?.textContent || '',
      visibleCornerButtons: root.querySelectorAll('.mc-right-pad button, .mc-top-right > button:not(.is-hidden)').length,
    }),
  };
}
