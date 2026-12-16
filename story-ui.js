import { createStoryMinigames } from './story-minigames.js?v=20261216c';

/**
 * 《致一夜后的你》（原题《书里的人》）沉浸感升级版统一 UI 层（纯 DOM + 轻量样式，零额外大资源）
 * 包含：
 * 1. 两级字幕与自言自语目标条（不设任务栏，用埃利亚斯一句话自言自语）
 * 2. 分段故事卡片（真相揭晓 / 邮筒读信 / 6 种双结局变体，350ms 防连点）
 * 3. 实体感「🎒 记忆袋」面板（5 件逐年老化记忆物件 + 3 选 1 工坊礼物 + 泰迪铜灯开关）
 * 4. 「📖 测绘手记 & 怀疑日志」面板（五年年份进度 + 按住盖蜡印翻页 + 可划掉的 7 条怀疑日志 + 交互小玩法入口 + 12 雪花印记 + 4 篇莉娜碎片 + 故事/漫游/震动开关）
 * 5. 最后一页组装台（通过 story-minigames.js 提供 5 物件摆放 + 签名描摹 + 询问莉娜意愿 + 藏书票导出）
 */

const STYLE_ID = 'fsv-story-ui-style';

const STORY_CSS = /* css */ `
.fsv-selftalk {
  position: fixed;
  left: 50%;
  bottom: 138px;
  transform: translateX(-50%);
  z-index: 54;
  max-width: min(520px, calc(100vw - 60px));
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(9, 14, 26, 0.52);
  border: 1px solid rgba(226, 200, 152, 0.18);
  color: rgba(242, 232, 212, 0.88);
  font-size: 12.5px;
  letter-spacing: 0.04em;
  text-align: center;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.6s ease;
}
.fsv-selftalk.is-visible { opacity: 1; }
body.is-mobile-touch .fsv-selftalk,
body.fsv-mode-mobile .fsv-selftalk {
  bottom: auto;
  top: 12px;
  max-width: min(360px, calc(100vw - 200px));
  font-size: 11.5px;
}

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
.fsv-card-modal.is-visible { opacity: 1; pointer-events: auto; }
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
.fsv-card-kicker { font-size: 11px; letter-spacing: 0.24em; color: #e4c385; margin-bottom: 6px; }
.fsv-card-title { margin: 0 0 16px; font-size: 20px; font-weight: 500; color: #fff7e8; letter-spacing: 0.06em; }
.fsv-card-body { font-size: 15px; line-height: 1.9; color: #ede4d4; white-space: pre-line; min-height: 88px; }
.fsv-card-sig {
  margin-top: 16px;
  padding: 12px 6px 2px 0;
  border-top: 1px dashed rgba(226, 198, 144, 0.28);
  font-family: Georgia, "Times New Roman", "Noto Serif SC", serif;
  font-style: italic;
  font-size: clamp(16px, 2.8vw, 19px);
  line-height: 1.4;
  letter-spacing: 0.06em;
  color: #f3d59c;
  text-align: right;
  white-space: normal;
  overflow-wrap: anywhere;
  overflow: visible;
  opacity: 0;
  animation: fsvSignWrite 0.7s ease forwards;
}
@keyframes fsvSignWrite {
  0% { opacity: 0; transform: translateY(5px); }
  100% { opacity: 1; transform: translateY(0); }
}
.fsv-card-foot { margin-top: 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.fsv-card-dots { display: flex; gap: 6px; }
.fsv-card-dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(235, 218, 185, 0.26); transition: background 0.25s, transform 0.25s; }
.fsv-card-dot.is-active { background: #e8c787; transform: scale(1.25); }
.fsv-card-next {
  padding: 8px 20px;
  border-radius: 999px;
  border: 1px solid rgba(236, 206, 148, 0.55);
  background: rgba(232, 196, 130, 0.16);
  color: #fff4df;
  font-size: 13px;
  letter-spacing: 0.08em;
  cursor: pointer;
}
.fsv-card-next:hover { background: rgba(232, 196, 130, 0.28); }

.fsv-journal-fab-group {
  display: none;
  position: fixed;
  top: 10px;
  left: 12px;
  z-index: 64;
  gap: 6px;
}
body.is-mobile-touch .fsv-journal-fab-group,
body.fsv-mode-mobile .fsv-journal-fab-group {
  display: inline-flex;
  align-items: center;
}
.fsv-fab-pill {
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(232, 206, 158, 0.42);
  background: rgba(11, 18, 32, 0.72);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: #f3e8d3;
  font-size: 12px;
  cursor: pointer;
}

.fsv-journal-modal {
  position: fixed;
  inset: 0;
  z-index: 162;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(6, 10, 20, 0.78);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.26s ease;
}
.fsv-journal-modal.is-visible { opacity: 1; pointer-events: auto; }
.fsv-journal-sheet {
  position: relative;
  width: min(600px, 95vw);
  max-height: 92dvh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 22px 24px 20px;
  border-radius: 18px;
  background: linear-gradient(165deg, rgba(19, 26, 42, 0.96), rgba(10, 15, 27, 0.98));
  border: 1px solid rgba(226, 198, 144, 0.36);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.56);
  color: #f1e8d8;
}
.fsv-journal-close {
  position: absolute; top: 12px; right: 14px; width: 30px; height: 30px;
  border: none; background: transparent; color: rgba(240, 228, 206, 0.72); font-size: 22px; cursor: pointer;
}
.fsv-journal-kicker { font-size: 11px; letter-spacing: 0.22em; color: #e4c385; }
.fsv-journal-title { margin: 4px 0 4px; font-size: 19px; font-weight: 500; color: #fff7e9; }
.fsv-journal-q { margin: 0 0 12px; font-size: 13px; color: rgba(239, 224, 196, 0.82); font-style: italic; }

.fsv-tabs { display: flex; gap: 6px; margin-bottom: 12px; flex-wrap: wrap; }
.fsv-tab {
  padding: 5px 12px; border-radius: 999px; border: 1px solid rgba(226, 198, 144, 0.28);
  background: rgba(255, 255, 255, 0.04); color: #ddd0ba; font-size: 12px; cursor: pointer;
}
.fsv-tab.is-active { background: rgba(232, 196, 130, 0.24); border-color: #e6c483; color: #fff8ea; }

.fsv-year-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 10px 12px; border-radius: 12px; margin-bottom: 12px;
  background: rgba(232, 196, 130, 0.08); border: 1px solid rgba(232, 196, 130, 0.24);
}
.fsv-wax-btn {
  position: relative; overflow: hidden;
  padding: 7px 14px; border-radius: 999px;
  border: 1px solid rgba(210, 74, 68, 0.72);
  background: linear-gradient(180deg, rgba(168, 42, 40, 0.85), rgba(114, 24, 24, 0.9));
  color: #fff3e2; font-size: 12.5px; cursor: pointer; user-select: none;
}
.fsv-wax-fill {
  position: absolute; left: 0; top: 0; bottom: 0; width: 0%;
  background: rgba(255, 220, 150, 0.34); pointer-events: none; transition: width 0.08s linear;
}

.fsv-snow-marks {
  display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; padding: 8px 12px;
  border-radius: 12px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.07);
}
.fsv-snow-mark { font-size: 14px; color: rgba(210, 226, 245, 0.22); }
.fsv-snow-mark.is-lit { color: #f0d79f; text-shadow: 0 0 10px rgba(244, 211, 140, 0.65); }

.fsv-doubt-item {
  padding: 10px 12px; border-radius: 10px; margin-bottom: 8px;
  background: rgba(255, 248, 232, 0.045); border: 1px solid rgba(226, 198, 144, 0.16);
}
.fsv-doubt-title { font-size: 13.5px; color: #f4e4c4; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.fsv-doubt-item.is-crossed .fsv-doubt-title span:first-child {
  text-decoration: line-through;
  text-decoration-color: #d96f56;
  text-decoration-thickness: 2px;
  opacity: 0.72;
}
.fsv-doubt-note { font-size: 12.5px; color: #d8ccb8; line-height: 1.6; margin-top: 4px; }

.fsv-pouch-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; margin-bottom: 14px;
}
.fsv-pouch-card {
  padding: 10px 12px; border-radius: 12px;
  background: rgba(255, 248, 232, 0.055); border: 1px solid rgba(226, 198, 144, 0.22);
}
.fsv-pouch-card.is-empty { opacity: 0.42; border-style: dashed; }

.fsv-frag-list { display: flex; flex-direction: column; gap: 9px; margin-bottom: 14px; }
.fsv-frag-item { padding: 10px 13px; border-radius: 12px; background: rgba(255, 248, 232, 0.045); border: 1px solid rgba(226, 198, 144, 0.16); }
.fsv-frag-item.is-locked { opacity: 0.45; }
.fsv-frag-head { display: flex; justify-content: space-between; font-size: 12px; color: #dfc088; margin-bottom: 4px; }
.fsv-frag-body { font-size: 13px; line-height: 1.68; color: #ece2d0; }

.fsv-journal-actions {
  display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center;
  padding-top: 12px; border-top: 1px solid rgba(255, 255, 255, 0.1);
}
.fsv-jbtn {
  padding: 6px 13px; border-radius: 999px; border: 1px solid rgba(226, 198, 144, 0.38);
  background: rgba(232, 196, 130, 0.12); color: #f5ebd8; font-size: 12px; cursor: pointer;
}
.fsv-jbtn:hover { background: rgba(232, 196, 130, 0.24); }
.fsv-jbtn.is-primary { border-color: rgba(244, 206, 128, 0.72); background: rgba(244, 206, 128, 0.24); color: #fff8ea; }

@media (max-width: 760px) {
  .fsv-card-box { padding: 20px 18px 18px; }
  .fsv-card-body { font-size: 14px; line-height: 1.75; }
}
@media (max-height: 480px) and (orientation: landscape) {
  .fsv-card-modal,
  .fsv-journal-modal,
  .fsv-mini-modal { padding: 8px 12px !important; }
  .fsv-card-box,
  .fsv-journal-sheet {
    max-height: 92dvh !important;
    overflow-y: auto !important;
    padding: 14px 16px 12px !important;
    border-radius: 14px;
  }
  .fsv-card-title { margin: 0 0 8px; font-size: 17px; }
  .fsv-card-body { font-size: 13.5px; line-height: 1.65; min-height: 48px; }
  .fsv-card-sig { margin-top: 10px; padding-top: 8px; font-size: 15.5px; }
  .fsv-card-foot { margin-top: 12px; }
  .fsv-journal-title { font-size: 16.5px; }
  .fsv-journal-q { margin-bottom: 8px; font-size: 12px; }
  .fsv-year-bar { padding: 7px 10px; margin-bottom: 8px; }
  .fsv-mini-card {
    max-height: 92dvh !important;
    overflow-y: auto !important;
    padding: 12px 15px 12px !important;
  }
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

  let cardOpen = false;
  let journalOpen = false;
  let pouchOpen = false;
  let miniOpen = false;

  const syncGlobalModalFlag = () => {
    window.__storyModalOpen = !!(cardOpen || journalOpen || pouchOpen || miniOpen);
  };

  const minigames = createStoryMinigames(engine, {
    onModalChange: (open) => {
      miniOpen = !!open;
      syncGlobalModalFlag();
    },
  });

  // ── 0. 自言自语目标微条（一句内敛心声，不做任务栏）────────────────────────────
  const selfTalkEl = document.createElement('div');
  selfTalkEl.id = 'fsv-story-selftalk';
  selfTalkEl.className = 'fsv-selftalk';
  document.body.appendChild(selfTalkEl);
  let selfTalkTimer = null;

  function flashSelfTalk(text, ms = 5400) {
    if (!text || !engine.isEnabled()) return;
    selfTalkEl.textContent = `“${text}”`;
    selfTalkEl.classList.add('is-visible');
    if (selfTalkTimer) clearTimeout(selfTalkTimer);
    selfTalkTimer = setTimeout(() => selfTalkEl.classList.remove('is-visible'), ms);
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
    if (subTimer) { clearTimeout(subTimer); subTimer = null; }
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
    syncGlobalModalFlag();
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
    if (!pages || !pages.length) { onComplete?.(); return; }
    hideSubtitle();
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch (_) {}
    }
    cardPages = pages;
    cardIdx = 0;
    cardSig = signature;
    cardOnDone = onComplete;
    cardOpen = true;
    syncGlobalModalFlag();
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
  cardModal.addEventListener('click', (e) => { if (e.target === cardModal) advanceCard(); });

  // ── 3. 顶栏 & 移动端入口按钮（「📖 手记」「🎒 记忆袋」）───────────────────────
  const topActions = document.querySelector('.top-actions');
  let topJournalBtn = null;
  let topPouchBtn = null;
  if (topActions && !document.getElementById('story-journal-button')) {
    topPouchBtn = document.createElement('button');
    topPouchBtn.id = 'story-pouch-button';
    topPouchBtn.type = 'button';
    topPouchBtn.className = 'glass-button';
    topPouchBtn.title = '打开记忆袋（随身物件与提灯）';
    topPouchBtn.innerHTML = '<span>🎒 记忆袋</span>';

    topJournalBtn = document.createElement('button');
    topJournalBtn.id = 'story-journal-button';
    topJournalBtn.type = 'button';
    topJournalBtn.className = 'glass-button';
    topJournalBtn.title = '打开《致一夜后的你》测绘手记与怀疑日志';
    topJournalBtn.innerHTML = '<span>📖 手记</span>';

    topActions.insertBefore(topPouchBtn, topActions.firstChild);
    topActions.insertBefore(topJournalBtn, topActions.firstChild);
  }

  const mobileFabGroup = document.createElement('div');
  mobileFabGroup.id = 'fsv-journal-fab';
  mobileFabGroup.className = 'fsv-journal-fab-group';
  mobileFabGroup.innerHTML = `
    <button type="button" class="fsv-fab-pill" id="fsv-fab-journal">📖 手记</button>
    <button type="button" class="fsv-fab-pill" id="fsv-fab-pouch">🎒 记忆袋</button>
  `;
  document.body.appendChild(mobileFabGroup);

  // ── 4. 实体感「🎒 记忆袋」弹窗 ──────────────────────────────────────────────
  const pouchModal = document.createElement('div');
  pouchModal.id = 'fsv-story-pouch';
  pouchModal.className = 'fsv-journal-modal';
  pouchModal.setAttribute('role', 'dialog');
  pouchModal.setAttribute('aria-modal', 'true');
  pouchModal.setAttribute('aria-hidden', 'true');
  pouchModal.innerHTML = `
    <div class="fsv-journal-sheet">
      <button type="button" class="fsv-journal-close" id="fsv-pouch-close" aria-label="关闭记忆袋">×</button>
      <div class="fsv-journal-kicker">布袋里留下的物件</div>
      <h3 class="fsv-journal-title">🎒 记忆袋</h3>
      <p class="fsv-journal-q" id="fsv-pouch-sub"></p>
      <div class="fsv-pouch-grid" id="fsv-pouch-grid"></div>
      <div style="margin-bottom:14px;">
        <div style="font-size:12px;color:#dfc088;margin-bottom:6px;">精灵工坊手作礼物（3 选 1 · 逐年留在木屋角落）</div>
        <div id="fsv-gift-row" style="display:flex;gap:8px;flex-wrap:wrap;"></div>
      </div>
      <div class="fsv-journal-actions">
        <button type="button" class="fsv-jbtn" id="fsv-btn-lantern-toggle">🏮 提灯照纸纹：关</button>
        <button type="button" class="fsv-jbtn is-primary" id="fsv-pouch-to-lastpage" hidden>翻开最后一页摆上物件</button>
      </div>
    </div>
  `;
  document.body.appendChild(pouchModal);

  function renderPouch() {
    const st = engine.getState();
    const yIdx = Math.max(0, Math.min(4, (st.year || 1) - 1));
    pouchModal.querySelector('#fsv-pouch-sub').textContent = `${st.yearConfig?.title || '第一年'} · ${st.yearConfig?.lenaVoice || ''}`;

    const grid = pouchModal.querySelector('#fsv-pouch-grid');
    grid.innerHTML = '';
    for (const def of engine.getMemoryDefs()) {
      const has = st.memories.includes(def.id);
      const card = document.createElement('div');
      card.className = 'fsv-pouch-card' + (has ? '' : ' is-empty');
      const customNote = st.memoryTexts?.[def.id];
      const showLenaLine = has && def.lenaLine && (st.phase === 'truth' || st.phase === 'ending');
      card.innerHTML = `
        <div style="font-size:14px;font-weight:500;margin-bottom:4px;">${def.icon} ${def.name}</div>
        <div style="font-size:12px;color:#d6cab4;line-height:1.55;">${has ? def.descByYear[yIdx] : '尚未收入布袋'}</div>
        ${has && customNote ? `<div style="margin-top:5px;font-size:11.5px;color:#e7c587;">「${customNote}」</div>` : ''}
        ${showLenaLine ? `<div style="margin-top:5px;font-size:11px;color:#cfdcf0;font-style:italic;line-height:1.45;">莉娜：${def.lenaLine}</div>` : ''}
      `;
      grid.appendChild(card);
    }

    const giftRow = pouchModal.querySelector('#fsv-gift-row');
    giftRow.innerHTML = '';
    for (const g of engine.getWorkshopGifts()) {
      const active = st.workshopGift === g.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fsv-jbtn' + (active ? ' is-primary' : '');
      b.textContent = `${g.icon} ${g.name}${active ? ' ✓' : ''}`;
      b.title = g.note;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.setWorkshopGift(g.id);
        showSubtitle(g.note, { kicker: `工坊手作 · ${g.name}` });
        renderPouch();
      });
      giftRow.appendChild(b);
    }

    const lanBtn = pouchModal.querySelector('#fsv-btn-lantern-toggle');
    lanBtn.textContent = st.lanternHeld ? '🏮 提灯照纸纹：开（雪面显纸纹）' : '🏮 借泰迪铜灯照纸纹：关';
    const lpBtn = pouchModal.querySelector('#fsv-pouch-to-lastpage');
    lpBtn.hidden = !(st.enabled && (st.phase === 'truth' || st.phase === 'ending'));
  }

  function setPouchOpen(open) {
    const next = !!open;
    if (next === pouchOpen) return;
    pouchOpen = next;
    if (next) {
      setJournalOpen(false);
      if (document.pointerLockElement) try { document.exitPointerLock?.(); } catch (_) {}
      renderPouch();
    }
    syncGlobalModalFlag();
    pouchModal.classList.toggle('is-visible', next);
    pouchModal.setAttribute('aria-hidden', next ? 'false' : 'true');
  }

  pouchModal.querySelector('#fsv-pouch-close').addEventListener('click', (e) => { e.stopPropagation(); setPouchOpen(false); });
  pouchModal.addEventListener('click', (e) => { if (e.target === pouchModal) setPouchOpen(false); });
  pouchModal.querySelector('#fsv-btn-lantern-toggle').addEventListener('click', (e) => {
    e.stopPropagation();
    const on = engine.toggleLantern();
    renderPouch();
    if (on) showSubtitle('提着铜灯走在雪地上，暖光照出纸纹细线——袜子、照片、信与愿望牌全汇聚向书脊。', { kicker: '提灯巡谷 · 书脊纸纹' });
  });
  pouchModal.querySelector('#fsv-pouch-to-lastpage').addEventListener('click', (e) => {
    e.stopPropagation();
    setPouchOpen(false);
    engine.openEndingChoice({ source: 'pouch' });
  });

  // ── 5. 测绘手记 & 怀疑日志面板 ──────────────────────────────────────────────
  const journalModal = document.createElement('div');
  journalModal.id = 'fsv-story-journal';
  journalModal.className = 'fsv-journal-modal';
  journalModal.setAttribute('role', 'dialog');
  journalModal.setAttribute('aria-modal', 'true');
  journalModal.setAttribute('aria-hidden', 'true');
  journalModal.innerHTML = `
    <div class="fsv-journal-sheet">
      <button type="button" class="fsv-journal-close" id="fsv-journal-close" aria-label="关闭手记">×</button>
      <div class="fsv-journal-kicker" id="fsv-journal-act">初雪山谷 · 测绘手记</div>
      <h3 class="fsv-journal-title" id="fsv-journal-title">致一夜后的你</h3>
      <p class="fsv-journal-q" id="fsv-journal-q"></p>
      <div class="fsv-year-bar">
        <div style="min-width:0;flex:1;">
          <div style="font-size:13px;color:#fff4dc;" id="fsv-year-label">第一年 · 重逢（林间初雪）</div>
          <div style="font-size:11.5px;color:#cbbca2;margin-top:2px;" id="fsv-year-goal"></div>
          <div style="font-size:11px;color:#e3c387;margin-top:3px;opacity:0.9;" id="fsv-year-ledger"></div>
        </div>
        <button type="button" class="fsv-wax-btn" id="fsv-wax-stamp-btn">
          <span class="fsv-wax-fill" id="fsv-wax-fill"></span>
          <span style="position:relative;z-index:1;" id="fsv-wax-label">按住盖蜡印 · 翻下一年</span>
        </button>
      </div>
      <div class="fsv-tabs">
        <button type="button" class="fsv-tab is-active" data-tab="doubts">📐 怀疑日志 & 验证</button>
        <button type="button" class="fsv-tab" data-tab="frags">📖 莉娜手记 & 雪印</button>
      </div>
      <div id="fsv-tab-doubts">
        <div id="fsv-mini-launchers" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          <button type="button" class="fsv-jbtn" data-mini="survey">📐 黄铜测绘仪</button>
          <button type="button" class="fsv-jbtn" data-mini="doll">🎭 纸偶回忆漫步</button>
          <button type="button" class="fsv-jbtn" data-mini="clock">🕰️ 拆钟看纸齿轮</button>
          <button type="button" class="fsv-jbtn" data-mini="music">🎵 音乐盒补音</button>
          <button type="button" class="fsv-jbtn" data-mini="knitting">🧶 帮她织袜</button>
          <button type="button" class="fsv-jbtn" data-choice="choice_snow">❄️ 验雪抉择</button>
        </div>
        <div id="fsv-doubt-list"></div>
      </div>
      <div id="fsv-tab-frags" hidden>
        <div class="fsv-snow-marks" id="fsv-snow-marks" aria-label="雪花印记"></div>
        <div class="fsv-frag-list" id="fsv-frag-list"></div>
      </div>
      <div class="fsv-journal-actions">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="fsv-jbtn" id="fsv-btn-toggle-story">故事模式：开</button>
          <button type="button" class="fsv-jbtn" id="fsv-btn-toggle-haptics">触感震动：开</button>
          <button type="button" class="fsv-jbtn" id="fsv-btn-restart-story">重开这一夜</button>
        </div>
        <button type="button" class="fsv-jbtn is-primary" id="fsv-btn-open-lastpage" hidden>翻开最后一页</button>
      </div>
    </div>
  `;
  document.body.appendChild(journalModal);

  let activeTab = 'doubts';
  const phaseOrder = { early: 0, mid: 1, truth_ready: 2, truth: 3, ending: 4 };

  function renderJournal() {
    const st = engine.getState();
    journalModal.querySelector('#fsv-journal-act').textContent = `初雪山谷 · ${st.yearConfig?.act || '测绘手记'}`;
    journalModal.querySelector('#fsv-journal-q').textContent = st.enabled ? st.question : '（当前处于自由漫游模式，仅保留山谷探索体验）';
    journalModal.querySelector('#fsv-year-label').textContent = st.yearConfig?.title || '第一年';
    journalModal.querySelector('#fsv-year-goal').textContent = st.eliasGoal || '';
    const ledgerEl = journalModal.querySelector('#fsv-year-ledger');
    if (ledgerEl) {
      const ledgerText = st.yearConfig?.marginLedger || '';
      ledgerEl.textContent = ledgerText ? `页脚边角账：${ledgerText}` : '';
      ledgerEl.hidden = !ledgerText;
    }
    journalModal.querySelector('#fsv-wax-label').textContent = st.year < 5
      ? `按住盖蜡印 · 翻至第 ${st.year + 1} 年`
      : (st.truthPlayed ? '翻开最后一页' : '按住盖下第 5 枚蜡印');

    // Tab 1: 怀疑日志
    const doubtList = journalModal.querySelector('#fsv-doubt-list');
    doubtList.innerHTML = '';
    const isTruth = st.phase === 'truth' || st.phase === 'ending';
    for (const d of engine.getDoubtDefs()) {
      const status = st.doubts[d.id] || (isTruth ? 'found' : null);
      const item = document.createElement('div');
      item.className = 'fsv-doubt-item' + (status === 'crossed' ? ' is-crossed' : '');
      const visible = !!status || st.year >= d.year;
      if (!visible) {
        item.style.opacity = '0.42';
        item.innerHTML = `<div class="fsv-doubt-title"><span>第 ${d.year} 年 · 未记录的异常</span></div>`;
      } else {
        item.innerHTML = `
          <div class="fsv-doubt-title">
            <span>${d.title}</span>
            ${status !== 'crossed'
              ? `<button type="button" class="fsv-jbtn" data-cross="${d.id}" style="padding:2px 9px;font-size:11px;">划掉</button>`
              : `<span style="font-size:11px;color:#d69e66;">已释然</span>`}
          </div>
          <div class="fsv-doubt-note">${isTruth || status === 'crossed' ? d.resolvedNote : d.note}</div>
        `;
      }
      doubtList.appendChild(item);
    }
    doubtList.querySelectorAll('[data-cross]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.crossOutDoubt(b.dataset.cross);
        renderJournal();
      });
    });

    // Tab 2: 雪花印记 + 4 篇莉娜手记碎片
    const marksEl = journalModal.querySelector('#fsv-snow-marks');
    marksEl.innerHTML = '';
    engine.KEY_POINTS.forEach((kp) => {
      const s = document.createElement('span');
      s.className = 'fsv-snow-mark' + (st.explored[kp] ? ' is-lit' : '');
      s.textContent = '❄';
      marksEl.appendChild(s);
    });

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

    journalModal.querySelector('#fsv-btn-toggle-story').textContent = st.enabled ? '故事模式：开' : '故事模式：关（纯漫游）';
    journalModal.querySelector('#fsv-btn-toggle-haptics').textContent = st.hapticsEnabled ? '触感震动：开' : '触感震动：关';
    journalModal.querySelector('#fsv-btn-open-lastpage').hidden = !(st.enabled && (st.phase === 'truth' || st.phase === 'ending'));
  }

  function setJournalOpen(open) {
    const next = !!open;
    if (next === journalOpen) return;
    journalOpen = next;
    if (next) {
      setPouchOpen(false);
      if (document.pointerLockElement) try { document.exitPointerLock?.(); } catch (_) {}
      renderJournal();
    }
    syncGlobalModalFlag();
    journalModal.classList.toggle('is-visible', next);
    journalModal.setAttribute('aria-hidden', next ? 'false' : 'true');
  }

  // 按住 0.55s 盖下蜡印翻页（仪式感 + 点击也可触发）
  const waxBtn = journalModal.querySelector('#fsv-wax-stamp-btn');
  const waxFill = journalModal.querySelector('#fsv-wax-fill');
  let waxHoldTimer = null;
  let waxStartAt = 0;
  function cancelWaxHold() {
    if (waxHoldTimer) { clearInterval(waxHoldTimer); waxHoldTimer = null; }
    if (waxFill) waxFill.style.width = '0%';
  }
  waxBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    waxStartAt = performance.now();
    cancelWaxHold();
    waxHoldTimer = setInterval(() => {
      const pct = Math.min(100, ((performance.now() - waxStartAt) / 520) * 100);
      waxFill.style.width = `${pct}%`;
      if (pct >= 100) {
        cancelWaxHold();
        setJournalOpen(false);
        engine.advanceYear();
      }
    }, 32);
  });
  waxBtn.addEventListener('pointerup', cancelWaxHold);
  waxBtn.addEventListener('pointerleave', cancelWaxHold);

  journalModal.querySelectorAll('.fsv-tab').forEach((tb) => {
    tb.addEventListener('click', (e) => {
      e.stopPropagation();
      activeTab = tb.dataset.tab;
      journalModal.querySelectorAll('.fsv-tab').forEach((x) => x.classList.toggle('is-active', x === tb));
      journalModal.querySelector('#fsv-tab-doubts').hidden = activeTab !== 'doubts';
      journalModal.querySelector('#fsv-tab-frags').hidden = activeTab !== 'frags';
    });
  });

  journalModal.querySelectorAll('[data-mini]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setJournalOpen(false);
      const m = btn.dataset.mini;
      if (m === 'survey') minigames.openTheodoliteSurvey();
      else if (m === 'doll') minigames.openPaperDollMemory();
      else if (m === 'clock') minigames.openRhythmOrClockMini('clock');
      else if (m === 'music') minigames.openRhythmOrClockMini('music');
      else if (m === 'knitting') minigames.openRhythmOrClockMini('knitting');
    });
  });
  journalModal.querySelectorAll('[data-choice]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setJournalOpen(false);
      minigames.openKeyChoice(btn.dataset.choice);
    });
  });

  topJournalBtn?.addEventListener('click', (e) => { e.stopPropagation(); setJournalOpen(!journalOpen); });
  topPouchBtn?.addEventListener('click', (e) => { e.stopPropagation(); setPouchOpen(!pouchOpen); });
  mobileFabGroup.querySelector('#fsv-fab-journal').addEventListener('click', (e) => { e.stopPropagation(); setJournalOpen(!journalOpen); });
  mobileFabGroup.querySelector('#fsv-fab-pouch').addEventListener('click', (e) => { e.stopPropagation(); setPouchOpen(!pouchOpen); });
  journalModal.querySelector('#fsv-journal-close').addEventListener('click', (e) => { e.stopPropagation(); setJournalOpen(false); });
  journalModal.addEventListener('click', (e) => { if (e.target === journalModal) setJournalOpen(false); });

  journalModal.querySelector('#fsv-btn-toggle-story').addEventListener('click', (e) => {
    e.stopPropagation();
    engine.setEnabled(!engine.isEnabled());
    renderJournal();
  });
  journalModal.querySelector('#fsv-btn-toggle-haptics').addEventListener('click', (e) => {
    e.stopPropagation();
    engine.setHapticsEnabled(!engine.getState().hapticsEnabled);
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
      else if (miniOpen) { e.preventDefault(); minigames.closeActive(); }
      else if (journalOpen) { e.preventDefault(); setJournalOpen(false); }
      else if (pouchOpen) { e.preventDefault(); setPouchOpen(false); }
    } else if ((e.code === 'Space' || e.code === 'Enter') && cardOpen) {
      e.preventDefault();
      advanceCard();
    }
  });

  engine.subscribe((snap, reason) => {
    if (journalOpen) renderJournal();
    if (pouchOpen) renderPouch();
    if (reason === 'year' || reason === 'restart') {
      flashSelfTalk(snap.eliasGoal, 6200);
    }
  });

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
    flashSelfTalk,
    showSequenceCard,
    showEndingChoice: (opts) => minigames.openLastPageAssembly(opts),
    openKeyChoice: (id, opts) => minigames.openKeyChoice(id, opts),
    openMini: (kind) => {
      if (kind === 'survey') minigames.openTheodoliteSurvey();
      else if (kind === 'doll') minigames.openPaperDollMemory();
      else minigames.openRhythmOrClockMini(kind);
    },
    setJournalOpen,
    setPouchOpen,
    isAnyOpen: () => !!(cardOpen || journalOpen || pouchOpen || miniOpen),
  };
}
