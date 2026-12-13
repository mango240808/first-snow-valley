// 手机端横屏全功能触控系统（独立多点触控虚拟摇杆 + 右半屏视角环顾 + 100% 桌面端功能映射）
// 仅在触屏设备或 ?mobile=1 测试模式下激活，对桌面键鼠 0 干扰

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
  onTelescopeZoomDelta,
  getPromptState,
} = {}) {
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const forceMobile = params?.get('mobile') === '1';
  const isTouchDevice = forceMobile
    || (typeof window !== 'undefined' && (
      window.matchMedia?.('(pointer: coarse)')?.matches
      || ('ontouchstart' in window && navigator.maxTouchPoints > 0)
      || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
    ));

  const state = {
    enabled: !!isTouchDevice,
    moveX: 0,      // -1 (left) .. +1 (right)
    moveY: 0,      // -1 (back) .. +1 (forward)
    sprint: false,
    drawerOpen: false,
    landscapeTipDismissed: false,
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
      update: () => {},
      getState: () => ({ enabled: false }),
      setJoystick: () => {},
      toggleDrawer: () => false,
    };
  }

  document.documentElement.classList.add('is-mobile-touch');
  document.body.classList.add('is-mobile-touch');

  // ── 1. 构建移动端 HUD DOM（横屏引导 + 左摇杆 + 右动作组 + 顶部全功能抽屉） ──
  const root = document.createElement('div');
  root.id = 'mobile-hud';
  root.className = 'mobile-hud';
  root.innerHTML = `
    <div class="mc-rotate-overlay" id="mc-rotate-overlay" aria-hidden="true">
      <div class="mc-rotate-card">
        <div class="mc-rotate-ico">📱↻</div>
        <div class="mc-rotate-title">建议横屏漫游初雪山谷</div>
        <div class="mc-rotate-sub">左手摇杆行走 · 右手滑动环顾 · 完整支持电脑端全部互动与彩蛋</div>
        <div class="mc-rotate-btns">
          <button type="button" class="mc-rot-btn is-primary" id="mc-btn-landscape">↻ 一键横屏全屏</button>
          <button type="button" class="mc-rot-btn" id="mc-btn-keep-portrait">继续当前方向</button>
        </div>
      </div>
    </div>

    <div class="mc-joy-zone" id="mc-joy-zone" aria-label="移动摇杆区">
      <div class="mc-joy-base" id="mc-joy-base">
        <div class="mc-joy-ring"></div>
        <div class="mc-joy-knob" id="mc-joy-knob"></div>
      </div>
      <span class="mc-joy-sprint-tag" id="mc-joy-sprint-tag">冲刺</span>
    </div>

    <div class="mc-right-pad" id="mc-right-pad">
      <div class="mc-sub-actions">
        <button type="button" class="mc-circle-btn" id="mc-esc-btn" title="返回 / 退出 (Esc)">✕</button>
        <button type="button" class="mc-circle-btn" id="mc-breath-btn" title="呼出冬日白雾">💨</button>
        <button type="button" class="mc-circle-btn" id="mc-snowball-btn" title="长按蓄力扔雪球 (F)">⛄</button>
        <button type="button" class="mc-circle-btn" id="mc-jump-btn" title="跳跃 (Space)">↑</button>
      </div>
      <button type="button" class="mc-interact-btn" id="mc-interact-btn" aria-label="互动">
        <span class="mc-ia-ico">✨</span>
        <span class="mc-ia-label" id="mc-ia-label">互动</span>
      </button>
    </div>

    <div class="mc-menu-wrap" id="mc-menu-wrap">
      <button type="button" class="mc-menu-toggle" id="mc-menu-toggle" aria-expanded="false">☰ 全部功能</button>
      <div class="mc-drawer" id="mc-drawer" aria-hidden="true">
        <div class="mc-drawer-sec">
          <div class="mc-drawer-hd">🎄 圣诞树 & 星云</div>
          <div class="mc-drawer-grid">
            <button type="button" class="mc-d-btn" data-act="tree-form">✊ 聚树/散开</button>
            <button type="button" class="mc-d-btn" data-act="tree-morph">✨ 切换形态</button>
            <button type="button" class="mc-d-btn" data-act="tree-heart">🫶 比心害羞</button>
            <button type="button" class="mc-d-btn" data-act="tree-theme">🎨 切换配色</button>
            <button type="button" class="mc-d-btn" data-act="tree-fw">🎆 烟花表演</button>
            <button type="button" class="mc-d-btn" data-act="tree-gesture">🖐️ 手势识别</button>
            <button type="button" class="mc-d-btn" data-act="tree-photo">📷 上传照片</button>
          </div>
        </div>
        <div class="mc-drawer-sec">
          <div class="mc-drawer-hd">❄️ 探索 & 彩蛋</div>
          <div class="mc-drawer-grid">
            <button type="button" class="mc-d-btn" data-act="polaroid">📸 拍立得</button>
            <button type="button" class="mc-d-btn" data-act="echo">🗣️ 山谷回声</button>
            <button type="button" class="mc-d-btn" data-act="snowman-outfit">🎩 雪人换装</button>
            <button type="button" class="mc-d-btn" data-act="ridge">🏔️ 山脊视角</button>
            <button type="button" class="mc-d-btn" data-act="quality">⚙️ 切换画质</button>
            <button type="button" class="mc-d-btn" data-act="landscape">↻ 横屏全屏</button>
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
  const breathBtn = root.querySelector('#mc-breath-btn');
  const jumpBtn = root.querySelector('#mc-jump-btn');
  const escBtn = root.querySelector('#mc-esc-btn');
  const menuToggle = root.querySelector('#mc-menu-toggle');
  const drawer = root.querySelector('#mc-drawer');

  // ── 2. 横屏全屏检测与引导 ──────────────────────────────────────────────────
  async function requestLandscapeFullscreen() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch (_) {}
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
      }
    } catch (_) {}
    state.landscapeTipDismissed = true;
    syncOrientationOverlay();
  }

  function syncOrientationOverlay() {
    const isPortrait = window.innerHeight > window.innerWidth + 40;
    const show = isPortrait && !state.landscapeTipDismissed && !forceMobile;
    rotateOverlay.classList.toggle('is-visible', show);
    rotateOverlay.setAttribute('aria-hidden', String(!show));
    document.body.classList.toggle('is-mobile-landscape', !isPortrait);
  }
  syncOrientationOverlay();
  window.addEventListener('resize', syncOrientationOverlay);
  window.addEventListener('orientationchange', syncOrientationOverlay);

  btnLandscape?.addEventListener('click', (e) => {
    e.stopPropagation();
    requestLandscapeFullscreen();
  });
  btnKeepPortrait?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.landscapeTipDismissed = true;
    syncOrientationOverlay();
  });

  // ── 3. 左手多点独立浮动虚拟摇杆 ────────────────────────────────────────────
  const JOY_MAX_R = 46;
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

  function updateJoystickFromPointer(cx, cy) {
    const dx = cx - joyOriginX;
    const dy = cy - joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_MAX_R, dist);
    const ang = Math.atan2(dy, dx);
    const nx = dist > 6 ? (Math.cos(ang) * clamped) / JOY_MAX_R : 0;
    const ny = dist > 6 ? (-Math.sin(ang) * clamped) / JOY_MAX_R : 0;
    setJoystickVisual(nx, ny, dist > JOY_MAX_R * 0.86);
  }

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

  // ── 4. 右半屏触控视角环顾 + 双指望远镜缩放（与左摇杆完全解耦） ──────────
  if (canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && !forceMobile) return;
      if (isOverlayActive?.()) return;
      if (e.pointerId === state.joyPointerId) return;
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
      }
    }, { passive: true });

    window.addEventListener('pointermove', (e) => {
      if (!state.activeTouches.has(e.pointerId)) return;
      state.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.activeTouches.size === 2 && isTelescopeActive?.()) {
        const pts = [...state.activeTouches.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (state.pinchDist > 0) {
          onTelescopeZoomDelta?.((d - state.pinchDist) * 0.012);
        }
        state.pinchDist = d;
        return;
      }
      if (e.pointerId !== state.lookPointerId) return;
      const dx = e.clientX - state.lookLastX;
      const dy = e.clientY - state.lookLastY;
      state.lookLastX = e.clientX;
      state.lookLastY = e.clientY;
      state.lookMoved += Math.hypot(dx, dy);
      onLookDelta?.(dx, dy);
    }, { passive: true });

    const onLookEnd = (e) => {
      state.activeTouches.delete(e.pointerId);
      if (state.activeTouches.size < 2) state.pinchDist = 0;
      if (e.pointerId === state.lookPointerId) {
        state.lookPointerId = null;
      }
    };
    window.addEventListener('pointerup', onLookEnd, { passive: true });
    window.addEventListener('pointercancel', onLookEnd, { passive: true });
  }

  // ── 5. 右侧主交互与快捷动作按钮绑定 ──────────────────────────────────────
  interactBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onInteract?.();
  });
  jumpBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onJump?.();
  });
  breathBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onBreath?.();
  });
  escBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.drawerOpen) toggleDrawer(false);
    onEscape?.();
  });

  // 扔雪球支持长按蓄力、松手掷出（1:1 复刻电脑端长按 F 键手感）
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

  // ── 6. 顶部全功能折叠抽屉（100% 映射桌面端所有快捷键与玩法） ────────────
  function toggleDrawer(force) {
    const next = typeof force === 'boolean' ? force : !state.drawerOpen;
    state.drawerOpen = next;
    drawer?.classList.toggle('is-open', next);
    drawer?.setAttribute('aria-hidden', String(!next));
    menuToggle?.setAttribute('aria-expanded', String(next));
    return next;
  }

  menuToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDrawer();
  });

  drawer?.querySelectorAll('.mc-d-btn[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.dataset.act;
      if (act === 'landscape') {
        requestLandscapeFullscreen();
      } else {
        onAction?.(act);
      }
      if (act !== 'tree-morph' && act !== 'tree-theme' && act !== 'quality') {
        toggleDrawer(false);
      }
    });
  });

  // ── 7. 每帧轻量 UI 状态同步（跟随主场景互动提示与弹窗显隐） ─────────────
  let lastPromptText = '';
  let lastHudHidden = false;
  function update() {
    const overlayOn = !!isOverlayActive?.();
    if (overlayOn !== lastHudHidden) {
      lastHudHidden = overlayOn;
      root.classList.toggle('is-overlay-active', overlayOn);
      if (overlayOn) resetJoystick();
    }
    const pState = getPromptState?.();
    const raw = (pState?.text || '').trim();
    if (raw !== lastPromptText) {
      lastPromptText = raw;
      if (raw) {
        // 提取简洁行动短语显示在主互动大按钮上
        const clean = raw.replace(/^.*·\s*/, '').replace(/按\s*[A-Z]\s*/g, '').slice(0, 7);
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
    update,
    setJoystick: (x, y, sprint = false) => setJoystickVisual(x, y, sprint),
    toggleDrawer,
    requestLandscapeFullscreen,
    getState: () => ({
      enabled: true,
      moveX: +state.moveX.toFixed(2),
      moveY: +state.moveY.toFixed(2),
      sprint: state.sprint,
      drawerOpen: state.drawerOpen,
      isLandscape: window.innerWidth >= window.innerHeight,
      interactLabel: interactLabel?.textContent || '',
      buttonCount: root.querySelectorAll('button').length,
    }),
  };
}
