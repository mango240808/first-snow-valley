/**
 * 《圣诞书 · 初雪山谷》三层绘本式情境操作提醒系统（Round 51 · Batch 51-1）
 *
 * 三层结构（零毛玻璃、暗胡桃木漆 + 暖羊皮纸折页、移动端零遮挡）：
 * 1. 情境感知动态底签（#interaction-hint）：随设备（桌面/手机）、场景（室外/木屋）与模式（剧情/自由）
 *    仅展示当下最有用的 3 项，切换情境柔和浮现 3.5s 后优雅收拢至右下角 ? 暗铜钮；
 * 2. 点击 ? 或按 ?/H 键展开「守灯人操作折页卡」：按设备自适应键鼠/触屏版，汇总漫游快捷键、
 *    木屋桌案 6 大玩法速查、自由模式动效直达条与「下次不再自动浮现底签」勾选记忆；
 * 3. 与既有门提示 / 准星动词提示协调，打开弹窗/阅读《边角账》/沉浸模式时自动退避零抢戏。
 */

const NO_AUTO_HINT_KEY = 'fsv_hints_no_auto_v1';

function readNoAutoPref() {
  try {
    return window.localStorage?.getItem(NO_AUTO_HINT_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function writeNoAutoPref(v) {
  try {
    window.localStorage?.setItem(NO_AUTO_HINT_KEY, v ? '1' : '0');
  } catch (_) {}
}

function injectHelpGuideStyles() {
  if (document.getElementById('fsv-r51-help-styles')) return;
  const st = document.createElement('style');
  st.id = 'fsv-r51-help-styles';
  st.textContent = `
    .fsv-guide-backdrop {
      position: fixed;
      inset: 0;
      z-index: 940;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(11, 9, 8, 0.72);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), visibility 220ms ease;
      font-family: "Songti SC", "STSong", "Noto Serif SC", Georgia, serif;
    }
    .fsv-guide-backdrop.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }
    .fsv-guide-card {
      position: relative;
      width: min(640px, calc(100vw - 24px));
      max-height: calc(100dvh - 24px);
      overflow-y: auto;
      padding: 18px 20px 16px;
      border-radius: 5px;
      background: linear-gradient(180deg, #f5ecdc 0%, #eadbc2 100%);
      border: 2px solid #3c291b;
      outline: 1px solid rgba(154, 118, 72, 0.38);
      outline-offset: -6px;
      box-shadow: 0 26px 68px rgba(4, 3, 2, 0.74);
      color: #291d13;
      transform: translateY(10px) scale(0.985);
      transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
      box-sizing: border-box;
    }
    .fsv-guide-backdrop.is-open .fsv-guide-card {
      transform: translateY(0) scale(1);
    }
    .fsv-guide-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 10px;
      border-bottom: 1px dashed rgba(110, 82, 52, 0.34);
    }
    .fsv-guide-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .fsv-guide-title {
      margin: 0;
      font-size: 17px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #23180f;
    }
    .fsv-guide-sub {
      font-size: 12px;
      color: #6b5239;
      letter-spacing: 0.06em;
    }
    .fsv-guide-close {
      appearance: none;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 1px solid rgba(102, 74, 46, 0.38);
      background: rgba(252, 246, 234, 0.85);
      color: #362417;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .fsv-guide-close:hover {
      background: #fff9ed;
      border-color: rgba(123, 41, 51, 0.65);
    }
    .fsv-guide-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin-top: 12px;
    }
    .fsv-guide-section {
      background: rgba(255, 250, 240, 0.68);
      border: 1px solid rgba(120, 92, 60, 0.24);
      border-radius: 4px;
      padding: 10px 12px;
    }
    .fsv-guide-section.is-wide {
      grid-column: 1 / -1;
    }
    .fsv-guide-sec-title {
      margin: 0 0 7px;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #6d262f;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .fsv-guide-badge {
      font-size: 11px;
      font-weight: 500;
      padding: 1px 7px;
      border-radius: 2px;
      background: rgba(123, 41, 51, 0.11);
      color: #7b2933;
      letter-spacing: 0.04em;
    }
    .fsv-guide-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12.5px;
      line-height: 1.5;
      color: #362719;
    }
    .fsv-guide-list li {
      display: flex;
      align-items: baseline;
      gap: 7px;
    }
    .fsv-guide-key {
      flex: 0 0 auto;
      display: inline-block;
      padding: 1px 6px;
      border-radius: 3px;
      border: 1px solid rgba(92, 68, 44, 0.34);
      background: #fbf4e6;
      color: #2b1d12;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      white-space: nowrap;
    }
    .fsv-guide-shortcuts {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-top: 8px;
    }
    .fsv-guide-action {
      appearance: none;
      padding: 5px 11px;
      min-height: 32px;
      border-radius: 3px;
      border: 1px solid rgba(112, 82, 50, 0.38);
      background: rgba(253, 247, 236, 0.92);
      color: #2b1d12;
      font-family: inherit;
      font-size: 12px;
      letter-spacing: 0.06em;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
    }
    .fsv-guide-action:hover {
      background: #7b2933;
      border-color: #5b1c24;
      color: #fdf5e7;
    }
    .fsv-guide-foot {
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px dashed rgba(110, 82, 52, 0.28);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 12px;
      color: #634c35;
    }
    .fsv-guide-check {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      user-select: none;
    }
    .fsv-guide-check input {
      accent-color: #7b2933;
      width: 14px;
      height: 14px;
      cursor: pointer;
    }
    /* 手机横屏保留紧凑暗铜 ? 钮（置于左下或右上净空，不挡摇杆与互动钮） */
    body.is-mobile-touch .fsv-help-fab,
    body.fsv-mode-mobile .fsv-help-fab {
      display: inline-flex !important;
      opacity: 0.88 !important;
      pointer-events: auto !important;
      transform: scale(1) !important;
      right: auto;
      left: max(12px, env(safe-area-inset-left, 0px));
      top: 56px;
      bottom: auto;
      width: 32px;
      height: 32px;
      font-size: 13px;
    }
    body.is-ledger-open .fsv-help-fab,
    body.is-shred-tree-open .fsv-help-fab,
    body.fsv-guide-open .interaction-hint {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    @media (max-width: 720px), (max-height: 450px) {
      .fsv-guide-backdrop { padding: 8px; }
      .fsv-guide-card {
        width: min(640px, calc(100vw - 16px));
        max-height: calc(100dvh - 16px);
        padding: 9px 13px 8px;
      }
      .fsv-guide-head { padding-bottom: 6px; }
      .fsv-guide-title { font-size: 14px; }
      .fsv-guide-sub { font-size: 11px; }
      .fsv-guide-close { width: 28px; height: 28px; font-size: 16px; }
      .fsv-guide-grid { gap: 6px; margin-top: 6px; }
      .fsv-guide-section { padding: 6px 9px; }
      .fsv-guide-sec-title { margin-bottom: 4px; font-size: 12px; }
      .fsv-guide-list { font-size: 11px; line-height: 1.34; gap: 2.5px; }
      .fsv-guide-key { font-size: 10px; padding: 0 5px; }
      .fsv-guide-shortcuts { gap: 5px; margin-top: 5px; }
      .fsv-guide-action { min-height: 26px; padding: 2px 9px; font-size: 11px; }
      .fsv-guide-foot { margin-top: 6px; padding-top: 5px; font-size: 11px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .fsv-guide-backdrop, .fsv-guide-card {
        transition-duration: 120ms !important;
        transform: none !important;
      }
    }
  `;
  document.head.appendChild(st);
}

export function initHelpGuide({
  isIndoor = () => false,
  isMobile = () => false,
  getPlayMode = () => 'story',
  onOpenPouch = null,
  onTriggerSnowPot = null,
  onTriggerTitleFx = null,
  onTriggerStarburst = null,
} = {}) {
  injectHelpGuideStyles();

  const helpBtn = document.getElementById('fsv-help-toggle');
  const hintEl = document.getElementById('interaction-hint');
  if (helpBtn) helpBtn.dataset.boundR51 = '1';

  let noAuto = readNoAutoPref();
  let cardOpen = false;
  let collapseTimer = 0;
  let lastCtxSig = '';
  let lastTriggerEl = null;

  let backdrop = null;
  let bodyWrap = null;
  let modeSubEl = null;
  let noAutoInput = null;

  function getContextState() {
    const mobile = !!(
      isMobile()
      || document.body.classList.contains('is-mobile-touch')
      || document.body.classList.contains('fsv-mode-mobile')
    );
    const indoor = !!(isIndoor() || document.body.classList.contains('is-indoor'));
    const playMode = (getPlayMode?.() || document.body.dataset.playMode || 'story') === 'free' ? 'free' : 'story';
    return { mobile, indoor, playMode };
  }

  function renderHintStrip(ctx) {
    if (!hintEl) return;
    let items;
    if (ctx.mobile) {
      items = ctx.indoor
        ? ['滑屏环顾木屋', '点书桌翻书 / 点窗台插花与擦霜', '走近木门返回雪谷']
        : (ctx.playMode === 'free'
          ? ['左摇杆漫游 · 右滑环顾', '靠近发光物点「互动」', '记忆袋可一键体验全套动效']
          : ['左摇杆漫游 · 右滑环顾', '靠近发光物点「互动」', '沿桥前往河心岛与温暖木屋']);
    } else {
      items = ctx.indoor
        ? ['点书桌翻《边角账》/ 立体书 / 水晶球', '点窗台插花或擦霜 · 点留声机换黑胶', '门边按 E 出门 · ? 查看速查卡']
        : (ctx.playMode === 'free'
          ? ['WASD 漫游 · 左键 / E 互动', '右键呼气 · R 山脊视角 · Q 切画质', '点左上《圣诞书》聚字 · 记忆袋全特效']
          : ['WASD 漫游 · 点击锁定视角', '准星对准按 E / 左键互动', '右键呼气 · R 山脊视角 · ? 操作指南']);
    }
    hintEl.innerHTML = items.map((t) => `<span>${t}</span>`).join('<i></i>');
  }

  function collapseStrip(collapsed) {
    document.body.classList.toggle('fsv-hints-collapsed', collapsed && !cardOpen);
    document.body.classList.toggle('fsv-help-open', cardOpen);
    document.body.classList.toggle('fsv-guide-open', cardOpen);
    if (helpBtn) {
      helpBtn.setAttribute('aria-expanded', cardOpen ? 'true' : 'false');
      helpBtn.classList.toggle('is-active', cardOpen);
    }
  }

  function flashStripForContext({ force = false } = {}) {
    const ctx = getContextState();
    const sig = `${ctx.mobile ? 'm' : 'd'}:${ctx.indoor ? 'in' : 'out'}:${ctx.playMode}`;
    renderHintStrip(ctx);
    if (!force && sig === lastCtxSig) return;
    lastCtxSig = sig;
    if (collapseTimer) { clearTimeout(collapseTimer); collapseTimer = 0; }
    if (noAuto || ctx.mobile) {
      collapseStrip(true);
      return;
    }
    collapseStrip(false);
    collapseTimer = setTimeout(() => {
      collapseStrip(true);
      collapseTimer = 0;
    }, 3600);
  }

  function ensureCardDom() {
    if (backdrop) return;
    backdrop = document.createElement('div');
    backdrop.id = 'fsv-guide-backdrop';
    backdrop.className = 'fsv-guide-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.innerHTML = `
      <div class="fsv-guide-card">
        <div class="fsv-guide-head">
          <div class="fsv-guide-title-wrap">
            <h3 class="fsv-guide-title">守灯人操作折页卡</h3>
            <span class="fsv-guide-sub" id="fsv-guide-sub">当前场景速查 · 随时点击右下角 ? 展开</span>
          </div>
          <button type="button" class="fsv-guide-close" id="fsv-guide-close" aria-label="收起操作卡">×</button>
        </div>
        <div class="fsv-guide-grid" id="fsv-guide-grid"></div>
        <div class="fsv-guide-foot">
          <label class="fsv-guide-check">
            <input type="checkbox" id="fsv-guide-no-auto" />
            <span>切换场景时不再自动浮现底签（仅保留 ? 铜钮）</span>
          </label>
          <span>Esc 或点击空白处收起</span>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    bodyWrap = backdrop.querySelector('#fsv-guide-grid');
    modeSubEl = backdrop.querySelector('#fsv-guide-sub');
    noAutoInput = backdrop.querySelector('#fsv-guide-no-auto');
    noAutoInput.checked = noAuto;
    noAutoInput.addEventListener('change', () => {
      noAuto = !!noAutoInput.checked;
      writeNoAutoPref(noAuto);
      if (noAuto) collapseStrip(true);
    });
    backdrop.querySelector('#fsv-guide-close').addEventListener('click', (e) => {
      e.stopPropagation();
      closeCard();
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeCard();
    });
  }

  function populateCard() {
    ensureCardDom();
    const ctx = getContextState();
    const modeLabel = ctx.playMode === 'free' ? '自由模式（全玩法零门槛）' : '剧情模式（五年叙事）';
    const placeLabel = ctx.indoor ? '温暖木屋室内' : '初雪山谷室外';
    if (modeSubEl) {
      modeSubEl.textContent = `${ctx.mobile ? '触屏手势版' : '桌面键鼠版'} · ${placeLabel} · ${modeLabel}`;
    }

    const navItems = ctx.mobile
      ? [
          ['左摇杆', '漫游行走（拉满小跑）'],
          ['右半屏滑动', '环顾四周 · 准星瞄准物件'],
          ['互动钮', '进出木屋、放灯、推雪人、读信'],
          ['左上景致', '切画质 / 切模式 / 选曲 / 全屏'],
        ]
      : [
          ['WASD / Shift', '山谷漫游与雪地小跑'],
          ['左键 / E', '互动 · 进出木屋 · 瞄准雪人头可单敲'],
          ['右键', '呼出冬夜白雾 · R 切山脊全景'],
          ['Q / [ ] / Esc', '切画质 · 切换曲目 · 释放光标'],
        ];

    const cabinItems = [
      ['书桌左/中', '《边角账》手账书 & 3D 纸艺立体书'],
      ['书桌右', '360° 极光水晶球 & 碎纸照片树手办'],
      ['窗台', '冬日花束插花工坊 & 手绘擦窗冰霜'],
      ['壁炉与角柜', '4 张复古黑胶留声机点播 & 调火烘袜'],
    ];

    const modeTip = ctx.playMode === 'free'
      ? '自由模式已解锁四词演化（believe / alone / friend / remember）、雪夜花盆、主标题聚字与星芒绽放，可直接下方一键体验。'
      : '跟随左上角年份探索河心岛与木屋，跨年将自动解锁《边角账》新页与莉娜手部演出；随时可在「景致」无损切换自由模式。';

    bodyWrap.innerHTML = `
      <section class="fsv-guide-section">
        <h4 class="fsv-guide-sec-title">
          <span>${ctx.mobile ? '一、触屏漫游手势' : '一、漫游与快捷键'}</span>
          <span class="fsv-guide-badge">${ctx.mobile ? '触屏' : '键鼠'}</span>
        </h4>
        <ul class="fsv-guide-list">
          ${navItems.map(([k, d]) => `<li><span class="fsv-guide-key">${k}</span><span>${d}</span></li>`).join('')}
        </ul>
      </section>
      <section class="fsv-guide-section">
        <h4 class="fsv-guide-sec-title">
          <span>二、木屋与山谷玩法速查</span>
          <span class="fsv-guide-badge">6 大物件</span>
        </h4>
        <ul class="fsv-guide-list">
          ${cabinItems.map(([k, d]) => `<li><span class="fsv-guide-key">${k}</span><span>${d}</span></li>`).join('')}
        </ul>
      </section>
      <section class="fsv-guide-section is-wide">
        <h4 class="fsv-guide-sec-title">
          <span>三、当前模式与快捷体验</span>
          <span class="fsv-guide-badge">${ctx.playMode === 'free' ? '自由模式' : '剧情模式'}</span>
        </h4>
        <div style="font-size:12.5px;line-height:1.55;color:#3d2c1d;">${modeTip}</div>
        <div class="fsv-guide-shortcuts">
          <button type="button" class="fsv-guide-action" data-guide-act="pouch">打开记忆袋（四词/台词）</button>
          <button type="button" class="fsv-guide-action" data-guide-act="snowpot">雪夜花盆雪树</button>
          <button type="button" class="fsv-guide-action" data-guide-act="titlefx">重播《圣诞书》聚字</button>
          <button type="button" class="fsv-guide-action" data-guide-act="starburst">绽放一次星芒</button>
        </div>
      </section>
    `;

    bodyWrap.querySelectorAll('[data-guide-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.getAttribute('data-guide-act');
        closeCard();
        if (act === 'pouch') onOpenPouch?.();
        else if (act === 'snowpot') onTriggerSnowPot?.();
        else if (act === 'titlefx') onTriggerTitleFx?.();
        else if (act === 'starburst') onTriggerStarburst?.();
      });
    });
  }

  function openCard(triggerEl = null) {
    lastTriggerEl = triggerEl || document.activeElement;
    populateCard();
    cardOpen = true;
    try { document.exitPointerLock?.(); } catch (_) {}
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    collapseStrip(true);
    setTimeout(() => { try { backdrop.querySelector('#fsv-guide-close')?.focus?.(); } catch (_) {} }, 40);
  }

  function closeCard() {
    if (!cardOpen) return;
    cardOpen = false;
    backdrop?.classList.remove('is-open');
    backdrop?.setAttribute('aria-hidden', 'true');
    collapseStrip(true);
    try { lastTriggerEl?.focus?.(); } catch (_) {}
    lastTriggerEl = null;
  }

  function toggleCard(triggerEl = null) {
    if (cardOpen) closeCard();
    else openCard(triggerEl);
  }

  if (helpBtn) {
    helpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleCard(helpBtn);
    });
  }

  window.addEventListener('keydown', (e) => {
    if (window.__isTypingTarget?.(e)) return;
    if (cardOpen && e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeCard();
      return;
    }
    if ((e.key === '?' || (e.code === 'Slash' && e.shiftKey)) && !e.repeat && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      toggleCard(helpBtn);
    }
  }, true);

  window.addEventListener('fsv:context-changed', () => {
    flashStripForContext({ force: false });
  });

  // 首次进谷完成加载后浮现 3.6s 后自动收拢
  const scheduleInitial = () => flashStripForContext({ force: true });
  if (document.getElementById('load') && window.FirstSnowLoader?.isVisible?.()) {
    const checkDismiss = setInterval(() => {
      if (!document.getElementById('load') || !window.FirstSnowLoader?.isVisible?.()) {
        clearInterval(checkDismiss);
        scheduleInitial();
      }
    }, 350);
  } else {
    setTimeout(scheduleInitial, 300);
  }

  const api = {
    open: openCard,
    close: closeCard,
    toggle: toggleCard,
    isOpen: () => cardOpen,
    refreshContext: () => flashStripForContext({ force: false }),
    getState: () => ({
      open: cardOpen,
      noAuto,
      context: getContextState(),
      hintText: hintEl?.textContent?.trim() || '',
    }),
  };
  window.__fsvHelpGuide = api;
  return api;
}
