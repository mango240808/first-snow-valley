/**
 * 《书里的人》统一剧情 UI 层（纯 DOM + 内联轻量 CSS，零额外资源加载）
 * 包含：
 * 1. 两级展示：动态短 Toast + 底部电影字幕条（自动避让移动端横屏摇杆与控件）
 * 2. 分段故事卡片（用于真相揭晓、邮筒三封信、合书回归、双结局正文；350ms 防连点）
 * 3. 纯 CSS 烫金羊皮纸「空白页 + 极简 SVG 人形折痕压印」双结局选择层（带手写签名动效）
 * 4. 顶栏 & 移动端克制「📖 手记」入口面板（12 颗无剧透微亮雪花、4 篇莉娜手记碎片、故事/漫游开关、重开一夜）
 */

const STYLE_ID = 'fsv-story-ui-style';

const STORY_CSS = /* css */ `
/* ── 底部电影字幕条（长句 > 28 字 / 开场白） ── */
.fsv-subtitle {
  position: fixed;
  left: 50%;
  bottom: 92px;
  transform: translate(-50%, 10px);
  z-index: 62;
  max-width: min(640px, calc(100vw - 44px));
  padding: 12px 20px 13px;
  border-radius: 14px;
  background: rgba(9, 15, 28, 0.78);
  border: 1px solid rgba(226, 206, 168, 0.28);
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: #f3ece0;
  font-size: 14px;
  line-height: 1.72;
  letter-spacing: 0.02em;
  text-align: center;
  white-space: pre-line;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.34s ease, transform 0.34s ease;
}
.fsv-subtitle.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
  pointer-events: auto;
  cursor: pointer;
}
.fsv-subtitle-kicker {
  display: block;
  font-size: 11px;
  letter-spacing: 0.22em;
  color: #e4c68e;
  margin-bottom: 4px;
  opacity: 0.9;
}
.fsv-subtitle-hint {
  display: block;
  margin-top: 6px;
  font-size: 11px;
  color: rgba(235, 224, 204, 0.56);
  letter-spacing: 0.08em;
}
body.is-mobile-touch .fsv-subtitle,
body.fsv-mode-mobile .fsv-subtitle {
  bottom: auto;
  top: 52px;
  max-width: min(520px, calc(100vw - 120px));
  padding: 9px 15px 10px;
  font-size: 13px;
  line-height: 1.56;
}

/* ── 故事分段卡片（真相揭晓 / 邮筒读信 / 结局演出） ── */
.fsv-card-modal {
  position: fixed;
  inset: 0;
  z-index: 165;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: radial-gradient(circle at 50% 42%, rgba(20, 29, 48, 0.72), rgba(5, 9, 18, 0.88));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s ease;
}
.fsv-card-modal.is-visible {
  opacity: 1;
  pointer-events: auto;
}
.fsv-card-box {
  position: relative;
  width: min(560px, 92vw);
  max-height: 84vh;
  overflow-y: auto;
  padding: 28px 30px 24px;
  border-radius: 18px;
  background: linear-gradient(165deg, rgba(20, 27, 42, 0.95), rgba(11, 16, 28, 0.97));
  border: 1px solid rgba(226, 198, 144, 0.42);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 240, 210, 0.14);
  color: #f4ede0;
}
.fsv-card-modal[data-variant="truth"] .fsv-card-box {
  background: linear-gradient(165deg, rgba(28, 26, 36, 0.96), rgba(12, 16, 28, 0.98));
  border-color: rgba(242, 206, 138, 0.58);
  box-shadow: 0 0 68px rgba(255, 206, 134, 0.16), 0 24px 60px rgba(0, 0, 0, 0.65);
}
.fsv-card-modal[data-variant="ending-close"] .fsv-card-box,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-box {
  background: linear-gradient(165deg, #27201a, #171312);
  border-color: rgba(226, 192, 128, 0.56);
}
.fsv-card-kicker {
  font-size: 11px;
  letter-spacing: 0.24em;
  color: #e4c385;
  margin-bottom: 6px;
}
.fsv-card-title {
  margin: 0 0 16px;
  font-size: 20px;
  font-weight: 500;
  color: #fff7e8;
  letter-spacing: 0.06em;
}
.fsv-card-body {
  font-size: 15px;
  line-height: 1.9;
  color: #ede4d4;
  white-space: pre-line;
  min-height: 88px;
}
.fsv-card-sig {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed rgba(226, 198, 144, 0.28);
  font-family: Georgia, "Times New Roman", serif;
  font-style: italic;
  font-size: 22px;
  letter-spacing: 0.12em;
  color: #f3d59c;
  text-align: right;
  opacity: 0;
  animation: fsvSignWrite 1.4s ease forwards;
}
@keyframes fsvSignWrite {
  0% { opacity: 0; clip-path: inset(0 100% 0 0); }
  100% { opacity: 1; clip-path: inset(0 0 0 0); }
}
.fsv-card-foot {
  margin-top: 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.fsv-card-dots {
  display: flex;
  gap: 6px;
}
.fsv-card-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(235, 218, 185, 0.26);
  transition: background 0.25s, transform 0.25s;
}
.fsv-card-dot.is-active {
  background: #e8c787;
  transform: scale(1.25);
}
.fsv-card-next {
  padding: 8px 20px;
  border-radius: 999px;
  border: 1px solid rgba(236, 206, 148, 0.55);
  background: rgba(232, 196, 130, 0.16);
  color: #fff4df;
  font-size: 13px;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: background 0.2s, transform 0.15s;
}
.fsv-card-next:hover {
  background: rgba(232, 196, 130, 0.28);
}

/* ── 纯 CSS 烫金羊皮纸「空白页 + 人形压痕」双结局选择层 ── */
.fsv-ending-modal {
  position: fixed;
  inset: 0;
  z-index: 170;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(6, 9, 17, 0.86);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.4s ease;
}
.fsv-ending-modal.is-visible {
  opacity: 1;
  pointer-events: auto;
}
.fsv-parchment {
  position: relative;
  width: min(600px, 94vw);
  max-height: 90vh;
  overflow-y: auto;
  padding: 28px 30px 26px;
  border-radius: 14px;
  background:
    radial-gradient(circle at 50% 34%, rgba(255, 250, 238, 0.96), rgba(238, 226, 201, 0.96) 65%, rgba(222, 206, 176, 0.96)),
    #efe3c8;
  border: 2px solid #c9a35f;
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.65), inset 0 0 0 6px rgba(201, 163, 95, 0.18), inset 0 0 42px rgba(132, 99, 52, 0.18);
  color: #36291e;
  text-align: center;
}
.fsv-parchment-close {
  position: absolute;
  top: 12px;
  right: 14px;
  width: 30px;
  height: 30px;
  border: none;
  background: transparent;
  color: #7c6244;
  font-size: 22px;
  cursor: pointer;
}
.fsv-parchment-kicker {
  font-size: 11px;
  letter-spacing: 0.24em;
  color: #93703c;
  margin-bottom: 4px;
}
.fsv-parchment-title {
  margin: 0 0 12px;
  font-size: 21px;
  font-weight: 600;
  color: #2f2318;
  letter-spacing: 0.08em;
}
.fsv-imprint-wrap {
  margin: 6px auto 14px;
  width: 112px;
  height: 128px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(164, 132, 86, 0.13), transparent 72%);
}
.fsv-imprint-svg {
  width: 96px;
  height: 118px;
  filter: drop-shadow(0 1px 0 rgba(255, 252, 244, 0.9)) drop-shadow(0 -1px 1px rgba(112, 86, 52, 0.28));
}
.fsv-parchment-body {
  font-size: 14.5px;
  line-height: 1.85;
  color: #463526;
  white-space: pre-line;
  margin: 0 auto 20px;
  max-width: 460px;
}
.fsv-ending-btns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.fsv-ending-btn {
  padding: 13px 14px;
  border-radius: 12px;
  border: 1.5px solid #b88f4c;
  background: linear-gradient(180deg, rgba(255, 251, 240, 0.9), rgba(235, 220, 189, 0.9));
  color: #2f2217;
  cursor: pointer;
  text-align: center;
  transition: transform 0.16s ease, box-shadow 0.2s ease, background 0.2s;
}
.fsv-ending-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(115, 83, 35, 0.22);
  background: #fff9eb;
}
.fsv-ending-btn strong {
  display: block;
  font-size: 15px;
  letter-spacing: 0.08em;
  margin-bottom: 4px;
}
.fsv-ending-btn span {
  display: block;
  font-size: 12px;
  color: #6b533b;
  line-height: 1.45;
}

/* ── 顶栏与移动端「📖 手记」入口与面板 ── */
.fsv-journal-fab {
  display: none;
  position: fixed;
  top: 10px;
  left: 12px;
  z-index: 64;
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid rgba(232, 206, 158, 0.42);
  background: rgba(11, 18, 32, 0.72);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: #f3e8d3;
  font-size: 12px;
  letter-spacing: 0.06em;
  cursor: pointer;
}
body.is-mobile-touch .fsv-journal-fab,
body.fsv-mode-mobile .fsv-journal-fab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.fsv-journal-modal {
  position: fixed;
  inset: 0;
  z-index: 162;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(6, 10, 20, 0.76);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.26s ease;
}
.fsv-journal-modal.is-visible {
  opacity: 1;
  pointer-events: auto;
}
.fsv-journal-sheet {
  position: relative;
  width: min(540px, 94vw);
  max-height: 86vh;
  overflow-y: auto;
  padding: 24px 26px 22px;
  border-radius: 18px;
  background: linear-gradient(165deg, rgba(19, 26, 42, 0.96), rgba(10, 15, 27, 0.98));
  border: 1px solid rgba(226, 198, 144, 0.36);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.56);
  color: #f1e8d8;
}
.fsv-journal-close {
  position: absolute;
  top: 12px;
  right: 14px;
  width: 30px;
  height: 30px;
  border: none;
  background: transparent;
  color: rgba(240, 228, 206, 0.72);
  font-size: 22px;
  cursor: pointer;
}
.fsv-journal-kicker {
  font-size: 11px;
  letter-spacing: 0.22em;
  color: #e4c385;
}
.fsv-journal-title {
  margin: 4px 0 6px;
  font-size: 19px;
  font-weight: 500;
  color: #fff7e9;
}
.fsv-journal-q {
  margin: 0 0 14px;
  font-size: 13.5px;
  color: rgba(239, 224, 196, 0.8);
  font-style: italic;
}
.fsv-snow-marks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
}
.fsv-snow-mark {
  font-size: 14px;
  color: rgba(210, 226, 245, 0.22);
  transition: color 0.3s, text-shadow 0.3s, transform 0.3s;
}
.fsv-snow-mark.is-lit {
  color: #f0d79f;
  text-shadow: 0 0 10px rgba(244, 211, 140, 0.65);
}
.fsv-frag-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 16px;
}
.fsv-frag-item {
  padding: 11px 14px;
  border-radius: 12px;
  background: rgba(255, 248, 232, 0.045);
  border: 1px solid rgba(226, 198, 144, 0.16);
}
.fsv-frag-item.is-locked {
  opacity: 0.45;
}
.fsv-frag-head {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #dfc088;
  margin-bottom: 4px;
}
.fsv-frag-body {
  font-size: 13.5px;
  line-height: 1.7;
  color: #ece2d0;
}
.fsv-journal-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
  align-items: center;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}
.fsv-jbtn {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(226, 198, 144, 0.38);
  background: rgba(232, 196, 130, 0.12);
  color: #f5ebd8;
  font-size: 12.5px;
  cursor: pointer;
}
.fsv-jbtn:hover {
  background: rgba(232, 196, 130, 0.24);
}
.fsv-jbtn.is-primary {
  border-color: rgba(244, 206, 128, 0.72);
  background: rgba(244, 206, 128, 0.24);
  color: #fff8ea;
}

@media (max-width: 760px) {
  .fsv-card-box { padding: 20px 20px 18px; }
  .fsv-card-body { font-size: 14px; line-height: 1.78; }
  .fsv-parchment { padding: 20px 18px; }
  .fsv-ending-btns { grid-template-columns: 1fr; }
}
`;

export function createStoryUI(engine) {
  if (typeof document === 'undefined') return {};

  if (!document.getElementById(STYLE_ID)) {
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = STORY_CSS;
    document.head.appendChild(st);
  }

  // ── 1. 底部电影字幕条 ───────────────────────────────────────────────────────
  const subEl = document.createElement('div');
  subEl.id = 'fsv-story-subtitle';
  subEl.className = 'fsv-subtitle';
  subEl.setAttribute('role', 'status');
  subEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(subEl);

  let subTimer = null;
  let subLockUntil = 0;

  function hideSubtitle() {
    if (subTimer) {
      clearTimeout(subTimer);
      subTimer = null;
    }
    subEl.classList.remove('is-visible');
  }

  function showSubtitle(text, { durationMs = null, kicker = null } = {}) {
    if (!text) return;
    subEl.innerHTML = '';
    if (kicker) {
      const k = document.createElement('span');
      k.className = 'fsv-subtitle-kicker';
      k.textContent = kicker;
      subEl.appendChild(k);
    }
    const body = document.createElement('span');
    body.textContent = text;
    subEl.appendChild(body);
    if (text.length > 48) {
      const h = document.createElement('span');
      h.className = 'fsv-subtitle-hint';
      h.textContent = '轻触收起';
      subEl.appendChild(h);
    }
    subEl.classList.add('is-visible');
    subLockUntil = performance.now() + 350;
    const ms = durationMs ?? Math.min(8200, Math.max(4200, text.length * 105));
    if (subTimer) clearTimeout(subTimer);
    subTimer = setTimeout(hideSubtitle, ms);
  }

  subEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (performance.now() < subLockUntil) return;
    hideSubtitle();
  });

  // ── 2. 分段故事卡片 ─────────────────────────────────────────────────────────
  const cardModal = document.createElement('div');
  cardModal.id = 'fsv-story-card';
  cardModal.className = 'fsv-card-modal';
  cardModal.setAttribute('role', 'dialog');
  cardModal.setAttribute('aria-modal', 'true');
  cardModal.setAttribute('aria-hidden', 'true');
  cardModal.innerHTML = `
    <div class="fsv-card-box">
      <div class="fsv-card-kicker" id="fsv-card-kicker"></div>
      <h3 class="fsv-card-title" id="fsv-card-title"></h3>
      <div class="fsv-card-body" id="fsv-card-body"></div>
      <div class="fsv-card-sig" id="fsv-card-sig" hidden></div>
      <div class="fsv-card-foot">
        <div class="fsv-card-dots" id="fsv-card-dots"></div>
        <button type="button" class="fsv-card-next" id="fsv-card-next">继续</button>
      </div>
    </div>
  `;
  document.body.appendChild(cardModal);

  const cardKickerEl = cardModal.querySelector('#fsv-card-kicker');
  const cardTitleEl = cardModal.querySelector('#fsv-card-title');
  const cardBodyEl = cardModal.querySelector('#fsv-card-body');
  const cardSigEl = cardModal.querySelector('#fsv-card-sig');
  const cardDotsEl = cardModal.querySelector('#fsv-card-dots');
  const cardNextBtn = cardModal.querySelector('#fsv-card-next');

  let cardPages = [];
  let cardIdx = 0;
  let cardSig = null;
  let cardOnDone = null;
  let cardLockUntil = 0;
  let cardOpen = false;

  function renderCardPage() {
    cardBodyEl.textContent = cardPages[cardIdx] || '';
    const isLast = cardIdx >= cardPages.length - 1;
    cardNextBtn.textContent = isLast ? '收起' : '继续';
    if (cardSig && cardIdx === 0) {
      cardSigEl.textContent = cardSig;
      cardSigEl.hidden = false;
    } else {
      cardSigEl.hidden = true;
    }
    cardDotsEl.innerHTML = '';
    if (cardPages.length > 1) {
      cardPages.forEach((_, i) => {
        const d = document.createElement('span');
        d.className = 'fsv-card-dot' + (i === cardIdx ? ' is-active' : '');
        cardDotsEl.appendChild(d);
      });
    }
  }

  function closeCard() {
    if (!cardOpen) return;
    cardOpen = false;
    window.__storyModalOpen = !!(endingOpen || journalOpen);
    cardModal.classList.remove('is-visible');
    cardModal.setAttribute('aria-hidden', 'true');
    const done = cardOnDone;
    cardOnDone = null;
    done?.();
  }

  function advanceCard() {
    if (!cardOpen || performance.now() < cardLockUntil) return;
    cardLockUntil = performance.now() + 350;
    if (cardIdx < cardPages.length - 1) {
      cardIdx += 1;
      renderCardPage();
    } else {
      closeCard();
    }
  }

  function showSequenceCard({ kicker = '', title = '', pages = [], signature = null, variant = 'default', onComplete = null } = {}) {
    if (!pages || !pages.length) {
      onComplete?.();
      return;
    }
    hideSubtitle();
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
    cardPages = pages;
    cardIdx = 0;
    cardSig = signature;
    cardOnDone = onComplete;
    cardOpen = true;
    window.__storyModalOpen = true;
    cardModal.dataset.variant = variant;
    cardKickerEl.textContent = kicker;
    cardTitleEl.textContent = title;
    cardTitleEl.hidden = !title;
    renderCardPage();
    cardModal.classList.add('is-visible');
    cardModal.setAttribute('aria-hidden', 'false');
    cardLockUntil = performance.now() + 350;
  }

  cardNextBtn.addEventListener('click', (e) => { e.stopPropagation(); advanceCard(); });
  cardModal.addEventListener('click', (e) => {
    if (e.target === cardModal) advanceCard();
  });

  // ── 3. 纯 CSS 烫金羊皮纸「空白页 + 人形压痕」双结局选择层 ────────────────────
  const endingModal = document.createElement('div');
  endingModal.id = 'fsv-story-ending';
  endingModal.className = 'fsv-ending-modal';
  endingModal.setAttribute('role', 'dialog');
  endingModal.setAttribute('aria-modal', 'true');
  endingModal.setAttribute('aria-hidden', 'true');
  endingModal.innerHTML = `
    <div class="fsv-parchment">
      <button type="button" class="fsv-parchment-close" id="fsv-ending-close" aria-label="稍后再选">×</button>
      <div class="fsv-parchment-kicker" id="fsv-ending-kicker"></div>
      <h3 class="fsv-parchment-title" id="fsv-ending-title"></h3>
      <div class="fsv-imprint-wrap" aria-hidden="true">
        <svg class="fsv-imprint-svg" viewBox="0 0 100 130" fill="none">
          <path d="M50 18 C58 18 63 24 63 32 C63 40 58 46 50 46 C42 46 37 40 37 32 C37 24 42 18 50 18 Z"
                stroke="#9e7f54" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="3 3"/>
          <path d="M28 112 C29 82 33 60 40 53 C44 50 56 50 60 53 C67 60 71 82 72 112"
                stroke="#9e7f54" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="3 3" stroke-linecap="round"/>
          <path d="M18 114 H82" stroke="#b6935f" stroke-opacity="0.35" stroke-width="1.1"/>
        </svg>
      </div>
      <div class="fsv-parchment-body" id="fsv-ending-body"></div>
      <div class="fsv-ending-btns">
        <button type="button" class="fsv-ending-btn" data-choice="close_book" id="fsv-btn-close-book">
          <strong>合上书</strong>
          <span>在轮廓里写下名字，让这一夜安静落幕</span>
        </button>
        <button type="button" class="fsv-ending-btn" data-choice="turn_page" id="fsv-btn-turn-page">
          <strong>再翻一页</strong>
          <span>放下笔，等明年再热两次可可</span>
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(endingModal);

  let endingOpen = false;
  let endingCallback = null;

  function closeEndingChoice() {
    if (!endingOpen) return;
    endingOpen = false;
    window.__storyModalOpen = !!(cardOpen || journalOpen);
    endingModal.classList.remove('is-visible');
    endingModal.setAttribute('aria-hidden', 'true');
  }

  function showEndingChoice({ data, onChoose } = {}) {
    if (!data) return;
    hideSubtitle();
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
    endingModal.querySelector('#fsv-ending-kicker').textContent = data.promptKicker;
    endingModal.querySelector('#fsv-ending-title').textContent = data.promptTitle;
    endingModal.querySelector('#fsv-ending-body').textContent = data.promptBody;
    endingCallback = onChoose;
    endingOpen = true;
    window.__storyModalOpen = true;
    endingModal.classList.add('is-visible');
    endingModal.setAttribute('aria-hidden', 'false');
  }

  endingModal.querySelector('#fsv-ending-close').addEventListener('click', (e) => {
    e.stopPropagation();
    closeEndingChoice();
  });
  endingModal.querySelectorAll('.fsv-ending-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const ch = btn.dataset.choice;
      const cb = endingCallback;
      closeEndingChoice();
      cb?.(ch);
    });
  });

  // ── 4. 顶栏 & 移动端「📖 手记」按钮与面板 ──────────────────────────────────
  const topActions = document.querySelector('.top-actions');
  let topJournalBtn = null;
  if (topActions && !document.getElementById('story-journal-button')) {
    topJournalBtn = document.createElement('button');
    topJournalBtn.id = 'story-journal-button';
    topJournalBtn.type = 'button';
    topJournalBtn.className = 'glass-button';
    topJournalBtn.title = '打开《书里的人》守灯手记';
    topJournalBtn.innerHTML = '<span>📖 手记</span>';
    topActions.insertBefore(topJournalBtn, topActions.firstChild);
  }

  const mobileFab = document.createElement('button');
  mobileFab.id = 'fsv-journal-fab';
  mobileFab.type = 'button';
  mobileFab.className = 'fsv-journal-fab';
  mobileFab.innerHTML = '📖 手记';
  document.body.appendChild(mobileFab);

  const journalModal = document.createElement('div');
  journalModal.id = 'fsv-story-journal';
  journalModal.className = 'fsv-journal-modal';
  journalModal.setAttribute('role', 'dialog');
  journalModal.setAttribute('aria-modal', 'true');
  journalModal.setAttribute('aria-hidden', 'true');
  journalModal.innerHTML = `
    <div class="fsv-journal-sheet">
      <button type="button" class="fsv-journal-close" id="fsv-journal-close" aria-label="关闭手记">×</button>
      <div class="fsv-journal-kicker">初雪山谷 · 守灯手记</div>
      <h3 class="fsv-journal-title">书里的人</h3>
      <p class="fsv-journal-q" id="fsv-journal-q"></p>
      <div class="fsv-snow-marks" id="fsv-snow-marks" aria-label="雪花印记"></div>
      <div class="fsv-frag-list" id="fsv-frag-list"></div>
      <div class="fsv-journal-actions">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="fsv-jbtn" id="fsv-btn-toggle-story">故事模式：开</button>
          <button type="button" class="fsv-jbtn" id="fsv-btn-restart-story">重开这一夜</button>
        </div>
        <button type="button" class="fsv-jbtn is-primary" id="fsv-btn-open-lastpage" hidden>翻开最后一页</button>
      </div>
    </div>
  `;
  document.body.appendChild(journalModal);

  let journalOpen = false;
  const phaseOrder = { early: 0, mid: 1, truth_ready: 2, truth: 3, ending: 4 };

  function renderJournal() {
    const st = engine.getState();
    journalModal.querySelector('#fsv-journal-q').textContent = st.enabled ? st.question : '（当前处于自由漫游模式，仅保留山谷探索体验）';

    // 12 颗无剧透微亮雪花印记
    const marksEl = journalModal.querySelector('#fsv-snow-marks');
    marksEl.innerHTML = '';
    engine.KEY_POINTS.forEach((kp) => {
      const s = document.createElement('span');
      s.className = 'fsv-snow-mark' + (st.explored[kp] ? ' is-lit' : '');
      s.textContent = '❄';
      marksEl.appendChild(s);
    });

    // 4 篇精简莉娜手记碎片
    const fragsEl = journalModal.querySelector('#fsv-frag-list');
    fragsEl.innerHTML = '';
    const curRank = phaseOrder[st.phase] ?? 0;
    for (const frag of engine.getJournalFragments()) {
      const unlocked = curRank >= (phaseOrder[frag.unlockPhase] ?? 0);
      const item = document.createElement('div');
      item.className = 'fsv-frag-item' + (unlocked ? '' : ' is-locked');
      item.innerHTML = `
        <div class="fsv-frag-head"><span>${frag.kicker}</span><span>${unlocked ? frag.title : '未翻到的页'}</span></div>
        <div class="fsv-frag-body">${unlocked ? frag.body : '继续在山谷和木屋里走走，雪落稳后字迹会浮出来。'}</div>
      `;
      fragsEl.appendChild(item);
    }

    const toggleBtn = journalModal.querySelector('#fsv-btn-toggle-story');
    toggleBtn.textContent = st.enabled ? '故事模式：开' : '故事模式：关（纯漫游）';

    const lastPageBtn = journalModal.querySelector('#fsv-btn-open-lastpage');
    lastPageBtn.hidden = !(st.enabled && (st.phase === 'truth' || st.phase === 'ending'));
  }

  function setJournalOpen(open) {
    const next = !!open;
    if (next === journalOpen) return;
    journalOpen = next;
    window.__storyModalOpen = !!(cardOpen || endingOpen || journalOpen);
    if (next) {
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      renderJournal();
    }
    journalModal.classList.toggle('is-visible', next);
    journalModal.setAttribute('aria-hidden', next ? 'false' : 'true');
  }

  topJournalBtn?.addEventListener('click', (e) => { e.stopPropagation(); setJournalOpen(!journalOpen); });
  mobileFab.addEventListener('click', (e) => { e.stopPropagation(); setJournalOpen(!journalOpen); });
  journalModal.querySelector('#fsv-journal-close').addEventListener('click', (e) => { e.stopPropagation(); setJournalOpen(false); });
  journalModal.addEventListener('click', (e) => { if (e.target === journalModal) setJournalOpen(false); });

  journalModal.querySelector('#fsv-btn-toggle-story').addEventListener('click', (e) => {
    e.stopPropagation();
    engine.setEnabled(!engine.isEnabled());
    renderJournal();
  });
  journalModal.querySelector('#fsv-btn-restart-story').addEventListener('click', (e) => {
    e.stopPropagation();
    setJournalOpen(false);
    engine.restartNight({ keepEnding: true });
  });
  journalModal.querySelector('#fsv-btn-open-lastpage').addEventListener('click', (e) => {
    e.stopPropagation();
    setJournalOpen(false);
    engine.openEndingChoice({ source: 'journal' });
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (cardOpen) { e.preventDefault(); closeCard(); }
      else if (endingOpen) { e.preventDefault(); closeEndingChoice(); }
      else if (journalOpen) { e.preventDefault(); setJournalOpen(false); }
    } else if ((e.code === 'Space' || e.code === 'Enter') && cardOpen) {
      e.preventDefault();
      advanceCard();
    }
  });

  engine.subscribe(() => {
    if (journalOpen) renderJournal();
  });

  /** 动态停留短 Toast（复用现有 #toast，<= 28 字） */
  let shortToastTimer = null;
  function showShortToast(text) {
    const el = document.getElementById('toast');
    if (!el || !text) return;
    el.textContent = text;
    el.classList.add('is-visible');
    if (shortToastTimer) clearTimeout(shortToastTimer);
    const ms = Math.min(4500, Math.max(2800, text.length * 115));
    shortToastTimer = setTimeout(() => el.classList.remove('is-visible'), ms);
  }

  return {
    showShortToast,
    showSubtitle,
    hideSubtitle,
    showSequenceCard,
    showEndingChoice,
    setJournalOpen,
    isAnyOpen: () => !!(cardOpen || endingOpen || journalOpen),
  };
}
