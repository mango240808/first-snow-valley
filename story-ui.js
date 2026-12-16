import { createStoryMinigames } from './story-minigames.js?v=20261216d';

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

const UI_ICONS = {
  book: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 4.8C5.6 4.2 8 4.6 10 6c2-1.4 4.4-1.8 6.5-1.2v10.4c-2.1-.6-4.5-.2-6.5 1.1-2-1.3-4.4-1.7-6.5-1.1V4.8Z"/><path d="M10 6v10.3"/></svg>',
  pouch: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.2 5.2 6.2 3.2h7.6l-1 2"/><path d="M6.4 6.4h7.2c1.8 1.8 2.6 4.3 2.3 7.2-.2 1.8-1.6 3.2-3.4 3.2h-5c-1.8 0-3.2-1.4-3.4-3.2-.3-2.9.5-5.4 2.3-7.2Z"/><path d="M7 6.8h6"/></svg>',
  compass: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="4.2" r="1.4"/><path d="M10 5.6 5.2 16.5M10 5.6l4.8 10.9M6.8 12.2h6.4"/></svg>',
  quill: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M15.8 4.2c-4.4.4-8.2 3.4-10.3 8.1L4 16l3.7-1.5c4.7-2.1 7.7-5.9 8.1-10.3Z"/><path d="M4 16l6.8-6.8"/></svg>',
  doll: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="5.4" r="2.1"/><path d="M6.4 16.2 7.8 9.4h4.4l1.4 6.8M5.8 10.4l2-1M14.2 10.4l-2-1"/></svg>',
  clock: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="M10 6.2V10l2.8 1.7"/></svg>',
  music: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M8 14.2V5.4l7-1.4v8.4"/><circle cx="6.2" cy="14.4" r="1.8"/><circle cx="13.2" cy="12.8" r="1.8"/></svg>',
  yarn: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10.4" r="5.6"/><path d="M5.6 8.2c2.8 1 5.8 1 8.8-.2M6 12.6c2.6-1 5.4-1 8 .2M13.6 5.2l2.6-2.2"/></svg>',
  snow: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M4 6.5l12 7M16 6.5l-12 7M8.4 4.6 10 6.2l1.6-1.6M8.4 15.4 10 13.8l1.6 1.6"/></svg>',
  lantern: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.2h5M6.5 6.4h7l.8 7.2c.1.9-.6 1.7-1.5 1.7H7.2c-.9 0-1.6-.8-1.5-1.7l.8-7.2Z"/><path d="M10 8.4v4.2M8.4 16.8h3.2"/></svg>',
  photo: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><rect x="3.5" y="3.5" width="13" height="13" rx="1.6"/><path d="M3.8 12.6h12.4M6.2 11.4l2.4-2.6 2.2 2 1.6-1.4 1.6 2"/><circle cx="7.4" cy="7.2" r="1"/></svg>',
  mail: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="5" width="14" height="10" rx="1.5"/><path d="M3.5 5.8 10 10.6l6.5-4.8"/></svg>',
  pine: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.4c2.8 2.2 4.2 5 4.2 7.8 0 2.9-1.9 5.2-4.2 5.2s-4.2-2.3-4.2-5.2c0-2.8 1.4-5.6 4.2-7.8Z"/><path d="M7.2 8.8l5.6 3.2M12.8 8.8l-5.6 3.2"/></svg>',
  star: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.2l1.9 4.4 4.8.5-3.6 3.2 1.1 4.7-4.2-2.5-4.2 2.5 1.1-4.7-3.6-3.2 4.8-.5L10 3.2Z"/></svg>',
  horse: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.4 13.8c2.6 1.5 6.6 1.5 9.2 0M7 13.4l1-4.2 3.8-.6 1.8-2.8 1.4.8-.6 2.8-1 4M6 10.6l-1.5 1"/></svg>',
};

const MEMORY_ICON_KEY = {
  wish_tag: 'lantern',
  polaroid: 'photo',
  postcard: 'mail',
  pinecone: 'pine',
  snowball_confetti: 'snow',
};

const GIFT_ICON_KEY = {
  star: 'star',
  horse: 'horse',
  flake: 'snow',
};

const STORY_CSS = /* css */ `
.fsv-ico {
  width: 14px;
  height: 14px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.45;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: -2px;
  flex-shrink: 0;
}

.fsv-selftalk {
  position: fixed;
  left: 50%;
  bottom: 124px;
  transform: translateX(-50%);
  z-index: 54;
  max-width: min(520px, calc(100vw - 60px));
  padding: 6px 16px;
  border-radius: 6px;
  background: rgba(7, 15, 29, 0.70);
  border: 1px solid rgba(230, 189, 118, 0.28);
  color: rgba(246, 238, 222, 0.92);
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 13px;
  letter-spacing: 0.06em;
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
  bottom: 88px;
  transform: translate(-50%, 8px);
  z-index: 62;
  max-width: min(650px, calc(100vw - 48px));
  padding: 13px 26px 12px;
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(7, 14, 26, 0.74), rgba(6, 12, 23, 0.82));
  border: 1px solid rgba(230, 189, 118, 0.24);
  border-top-color: rgba(230, 189, 118, 0.42);
  box-shadow: 0 14px 38px rgba(2, 7, 18, 0.48);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: #f8f2e4;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 14.5px;
  line-height: 1.78;
  letter-spacing: 0.05em;
  text-align: center;
  text-shadow: 0 1px 10px rgba(2, 7, 18, 0.85);
  white-space: pre-line;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.34s ease, transform 0.34s ease;
}
.fsv-subtitle::before {
  display: none;
}
.fsv-subtitle.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
  pointer-events: auto;
  cursor: pointer;
}
.fsv-subtitle-kicker {
  display: block;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11px;
  letter-spacing: 0.24em;
  color: #e6bd76;
  margin-bottom: 5px;
}
.fsv-subtitle-hint {
  display: block;
  margin-top: 7px;
  font-family: var(--font-ui, sans-serif);
  font-size: 10.5px;
  color: rgba(230, 189, 118, 0.64);
  letter-spacing: 0.14em;
}
body.is-mobile-touch .fsv-subtitle,
body.fsv-mode-mobile .fsv-subtitle {
  bottom: auto;
  top: 48px;
  width: min(520px, calc(100vw - 110px));
  padding: 9px 18px 10px;
  font-size: 13.5px;
  line-height: 1.6;
}

.fsv-card-modal {
  position: fixed;
  inset: 0;
  z-index: 165;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: radial-gradient(circle at 50% 42%, rgba(16, 24, 42, 0.72), rgba(4, 8, 16, 0.90));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s ease;
}
.fsv-card-modal.is-visible { opacity: 1; pointer-events: auto; }
.fsv-card-box {
  position: relative;
  width: min(568px, 92vw);
  max-height: 84vh;
  overflow-y: auto;
  padding: 32px 34px 26px;
  border-radius: 12px;
  background: linear-gradient(168deg, rgba(16, 24, 39, 0.97), rgba(8, 14, 25, 0.99));
  border: 1px solid rgba(230, 189, 118, 0.48);
  box-shadow:
    0 28px 70px rgba(0, 0, 0, 0.66),
    inset 0 0 0 6px rgba(10, 17, 30, 0.78),
    inset 0 0 0 7px rgba(230, 189, 118, 0.18);
  color: #f5eee0;
}
.fsv-card-modal[data-variant="truth"] .fsv-card-box {
  background: linear-gradient(168deg, rgba(22, 22, 34, 0.98), rgba(10, 14, 24, 0.99));
  border-color: rgba(238, 200, 132, 0.62);
  box-shadow:
    0 0 72px rgba(230, 189, 118, 0.14),
    0 28px 70px rgba(0, 0, 0, 0.72),
    inset 0 0 0 6px rgba(14, 16, 26, 0.75),
    inset 0 0 0 7px rgba(238, 200, 132, 0.24);
}
.fsv-card-modal[data-variant="ending-close"] .fsv-card-box,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-box {
  background: linear-gradient(165deg, #251e18, #14100f);
  border-color: rgba(230, 189, 118, 0.58);
  box-shadow:
    0 28px 70px rgba(0, 0, 0, 0.70),
    inset 0 0 0 6px rgba(24, 19, 15, 0.78),
    inset 0 0 0 7px rgba(230, 189, 118, 0.22);
}
.fsv-card-kicker {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11.5px;
  letter-spacing: 0.24em;
  color: #e6bd76;
  margin-bottom: 8px;
}
.fsv-card-title {
  margin: 0 0 18px;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 21px;
  font-weight: 500;
  color: #fff8ea;
  letter-spacing: 0.08em;
  line-height: 1.38;
}
.fsv-card-body {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 15.5px;
  line-height: 1.96;
  color: #efe6d6;
  white-space: pre-line;
  min-height: 88px;
}
.fsv-card-sig {
  margin-top: 18px;
  padding: 13px 6px 2px 0;
  border-top: 1px dashed rgba(230, 189, 118, 0.30);
  font-family: Georgia, "Times New Roman", "STKaiti", "Noto Serif SC", serif;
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
.fsv-card-foot { margin-top: 24px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.fsv-card-dots { display: flex; gap: 7px; }
.fsv-card-dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(230, 189, 118, 0.26); transition: background 0.25s, transform 0.25s; }
.fsv-card-dot.is-active { background: #e6bd76; transform: scale(1.25); }
.fsv-card-next {
  padding: 7px 22px;
  border-radius: 7px;
  border: 1px solid rgba(236, 202, 136, 0.56);
  background: rgba(230, 189, 118, 0.14);
  color: #fff4df;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px;
  letter-spacing: 0.14em;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}
.fsv-card-next:hover { background: rgba(230, 189, 118, 0.28); border-color: rgba(245, 214, 152, 0.82); }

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
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid rgba(230, 189, 118, 0.44);
  background: rgba(9, 17, 30, 0.78);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: #f6ead3;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 12px;
  letter-spacing: 0.06em;
  cursor: pointer;
}
.fsv-fab-pill .fsv-ico { color: #e6bd76; }

.fsv-journal-modal {
  position: fixed;
  inset: 0;
  z-index: 162;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(5, 9, 18, 0.80);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.26s ease;
}
.fsv-journal-modal.is-visible { opacity: 1; pointer-events: auto; }

/* 记忆袋：深胡桃木与午夜天鹅绒标本匣 */
.fsv-journal-sheet {
  position: relative;
  width: min(620px, 95vw);
  max-height: 92dvh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 24px 26px 22px;
  border-radius: 12px;
  background: linear-gradient(166deg, rgba(20, 25, 38, 0.97), rgba(10, 14, 24, 0.99));
  border: 1px solid rgba(230, 189, 118, 0.42);
  box-shadow:
    0 28px 68px rgba(0, 0, 0, 0.64),
    inset 0 0 0 5px rgba(10, 14, 24, 0.72),
    inset 0 0 0 6px rgba(230, 189, 118, 0.16);
  color: #f2e9d8;
}

/* 测绘手记：真实古董手工棉纸装帧本（带深靛布面书脊） */
.fsv-journal-sheet.is-book {
  width: min(640px, 95vw);
  padding: 24px 26px 22px 38px;
  border-radius: 4px 12px 12px 4px;
  background:
    linear-gradient(90deg, #172338 0px, #1f304c 12px, #0d1626 14px, rgba(42, 30, 18, 0.20) 15px, rgba(42, 30, 18, 0.0) 28px),
    linear-gradient(165deg, rgba(245, 237, 221, 0.80), rgba(236, 224, 200, 0.84)),
    url('./assets/ui/paper_grain.webp') center/280px repeat;
  border: 1px solid rgba(154, 122, 76, 0.65);
  box-shadow:
    0 28px 72px rgba(0, 0, 0, 0.68),
    inset 0 0 0 1px rgba(255, 250, 238, 0.45);
  color: #2a1f16;
}
.fsv-journal-sheet.is-book .fsv-journal-close { color: rgba(74, 52, 32, 0.74); }
.fsv-journal-sheet.is-book .fsv-journal-close:hover { color: #24170c; }
.fsv-journal-sheet.is-book .fsv-journal-kicker { color: #8c6432; }
.fsv-journal-sheet.is-book .fsv-journal-title { color: #22170e; }
.fsv-journal-sheet.is-book .fsv-journal-q { color: #5c4530; }

.fsv-journal-close {
  position: absolute; top: 12px; right: 14px; width: 30px; height: 30px;
  border: none; background: transparent; color: rgba(240, 228, 206, 0.72); font-size: 22px; cursor: pointer;
}
.fsv-journal-kicker {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11px;
  letter-spacing: 0.22em;
  color: #e6bd76;
}
.fsv-journal-title {
  margin: 4px 0 5px;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: #fff7e9;
  display: flex;
  align-items: center;
  gap: 8px;
}
.fsv-journal-q {
  margin: 0 0 13px;
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 14px;
  color: rgba(239, 224, 196, 0.82);
}

.fsv-tabs { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; border-bottom: 1px solid rgba(138, 104, 62, 0.26); padding-bottom: 8px; }
.fsv-tab {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 12px; border-radius: 6px; border: 1px solid rgba(138, 104, 62, 0.30);
  background: rgba(138, 104, 62, 0.06); color: #5c4530;
  font-family: var(--font-serif, "Songti SC", Georgia, serif); font-size: 12.5px; letter-spacing: 0.05em; cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
.fsv-tab.is-active {
  background: #24344d;
  border-color: #24344d;
  color: #faf2e2;
}

.fsv-year-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 11px 13px; border-radius: 8px; margin-bottom: 12px;
  background: rgba(138, 104, 62, 0.09); border: 1px solid rgba(138, 104, 62, 0.28);
}
.fsv-year-title {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 14px;
  font-weight: 600;
  color: #251a10;
  letter-spacing: 0.04em;
}
.fsv-year-goal { font-size: 12px; color: #523e2a; margin-top: 3px; line-height: 1.5; }
.fsv-year-ledger {
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 12.5px;
  color: #824424;
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px dashed rgba(138, 104, 62, 0.28);
}

.fsv-wax-btn {
  position: relative; overflow: hidden;
  display: inline-flex; align-items: center; gap: 7px;
  padding: 6px 14px 6px 8px; border-radius: 999px;
  border: 1px solid rgba(154, 42, 46, 0.78);
  background: linear-gradient(180deg, #98282b, #6f1a1d);
  color: #fff6e8;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 12.5px; letter-spacing: 0.05em; cursor: pointer; user-select: none;
  box-shadow: 0 6px 16px rgba(108, 24, 28, 0.28);
}
.fsv-wax-seal-img {
  width: 24px; height: 24px; object-fit: contain; position: relative; z-index: 1; flex-shrink: 0;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.35));
}
.fsv-wax-fill {
  position: absolute; left: 0; top: 0; bottom: 0; width: 0%;
  background: rgba(244, 206, 134, 0.36); pointer-events: none; transition: width 0.08s linear;
}

.fsv-snow-marks {
  display: flex; flex-wrap: wrap; gap: 9px; margin-bottom: 12px; padding: 8px 12px;
  border-radius: 8px; background: rgba(138, 104, 62, 0.08); border: 1px solid rgba(138, 104, 62, 0.22);
}
.fsv-snow-mark { font-size: 14px; color: rgba(116, 88, 56, 0.28); }
.fsv-snow-mark.is-lit { color: #9c6a28; text-shadow: 0 0 8px rgba(206, 152, 68, 0.35); }

.fsv-doubt-item {
  padding: 10px 12px; border-radius: 6px; margin-bottom: 8px;
  background: rgba(255, 250, 240, 0.56); border: 1px solid rgba(138, 104, 62, 0.24);
}
.fsv-doubt-title {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px; font-weight: 600; color: #2b1f15;
  display: flex; justify-content: space-between; align-items: center; gap: 8px;
}
.fsv-doubt-item.is-crossed .fsv-doubt-title span:first-child {
  text-decoration: line-through;
  text-decoration-color: #9e2e2b;
  text-decoration-thickness: 1.8px;
  opacity: 0.65;
}
.fsv-doubt-note { font-size: 12.5px; color: #54402d; line-height: 1.65; margin-top: 4px; }
.fsv-stamp-tag {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11px; color: #94262a; border: 1px solid rgba(148, 38, 42, 0.52);
  padding: 1px 6px; border-radius: 3px; letter-spacing: 0.08em;
}

.fsv-pouch-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; margin-bottom: 15px;
}
.fsv-pouch-card {
  padding: 11px 12px; border-radius: 8px;
  background: linear-gradient(165deg, rgba(245, 237, 220, 0.11), rgba(230, 189, 118, 0.05));
  border: 1px solid rgba(230, 189, 118, 0.28);
}
.fsv-pouch-card.is-empty { opacity: 0.44; border-style: dashed; background: rgba(255, 255, 255, 0.02); }
.fsv-pouch-card-head {
  display: flex; align-items: center; gap: 6px;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px; font-weight: 600; color: #f8edd6; margin-bottom: 5px;
}
.fsv-pouch-card-head .fsv-ico { color: #e6bd76; }

.fsv-frag-list { display: flex; flex-direction: column; gap: 9px; margin-bottom: 14px; }
.fsv-frag-item {
  padding: 10px 13px; border-radius: 6px;
  background: rgba(255, 250, 240, 0.58); border: 1px solid rgba(138, 104, 62, 0.24);
}
.fsv-frag-item.is-locked { opacity: 0.52; }
.fsv-frag-head { display: flex; justify-content: space-between; font-size: 12px; color: #8c6230; margin-bottom: 4px; font-family: var(--font-serif, "Songti SC", Georgia, serif); }
.fsv-frag-body { font-family: var(--font-serif, "Songti SC", Georgia, serif); font-size: 13px; line-height: 1.72; color: #312418; }

.fsv-journal-actions {
  display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center;
  padding-top: 12px; border-top: 1px solid rgba(230, 189, 118, 0.16);
}
.fsv-journal-sheet.is-book .fsv-journal-actions {
  border-top-color: rgba(138, 104, 62, 0.26);
}
.fsv-jbtn {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 5px 12px; border-radius: 6px; border: 1px solid rgba(230, 189, 118, 0.36);
  background: rgba(230, 189, 118, 0.10); color: #f5ebd8; font-size: 12px; cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}
.fsv-jbtn:hover { background: rgba(230, 189, 118, 0.22); border-color: rgba(238, 202, 134, 0.65); }
.fsv-jbtn.is-primary { border-color: rgba(238, 202, 134, 0.72); background: rgba(230, 189, 118, 0.24); color: #fff8ea; }

.fsv-journal-sheet.is-book .fsv-jbtn {
  border-color: rgba(138, 104, 62, 0.38);
  background: rgba(255, 250, 238, 0.65);
  color: #3a291a;
}
.fsv-journal-sheet.is-book .fsv-jbtn:hover {
  background: rgba(182, 138, 68, 0.22);
  border-color: #8f642a;
}
.fsv-journal-sheet.is-book .fsv-jbtn.is-primary {
  background: #24344d;
  border-color: #24344d;
  color: #faf2e2;
}
.fsv-journal-sheet.is-book .fsv-jbtn .fsv-ico { color: #8c6230; }
.fsv-journal-sheet.is-book .fsv-jbtn.is-primary .fsv-ico { color: #e6bd76; }

@media (max-width: 760px) {
  .fsv-card-box { padding: 22px 20px 18px; }
  .fsv-card-body { font-size: 14.5px; line-height: 1.8; }
  .fsv-journal-sheet.is-book { padding: 18px 18px 16px 28px; }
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
    border-radius: 10px;
  }
  .fsv-journal-sheet.is-book {
    padding: 14px 16px 12px 28px !important;
  }
  .fsv-card-title { margin: 0 0 8px; font-size: 17px; }
  .fsv-card-body { font-size: 13.5px; line-height: 1.65; min-height: 48px; }
  .fsv-card-sig { margin-top: 10px; padding-top: 8px; font-size: 15.5px; }
  .fsv-card-foot { margin-top: 12px; }
  .fsv-journal-title { font-size: 17px; }
  .fsv-journal-q { margin-bottom: 8px; font-size: 12.5px; }
  .fsv-year-bar { padding: 8px 10px; margin-bottom: 8px; }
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
    document.body.classList.remove('fsv-has-subtitle');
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
    document.body.classList.add('fsv-has-subtitle');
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
    setJournalOpen(false);
    setPouchOpen(false);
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

  // ── 3. 顶栏 & 移动端入口按钮（纤细铜金线稿图标，零 Emoji）──────────────────────
  const topActions = document.querySelector('.top-actions');
  let topJournalBtn = null;
  let topPouchBtn = null;
  if (topActions && !document.getElementById('story-journal-button')) {
    topPouchBtn = document.createElement('button');
    topPouchBtn.id = 'story-pouch-button';
    topPouchBtn.type = 'button';
    topPouchBtn.className = 'glass-button is-story-entry';
    topPouchBtn.title = '打开记忆袋（随身物件与提灯）';
    topPouchBtn.innerHTML = `${UI_ICONS.pouch}<span>记忆袋</span>`;

    topJournalBtn = document.createElement('button');
    topJournalBtn.id = 'story-journal-button';
    topJournalBtn.type = 'button';
    topJournalBtn.className = 'glass-button is-story-entry';
    topJournalBtn.title = '打开《致一夜后的你》测绘手记与怀疑日志';
    topJournalBtn.innerHTML = `${UI_ICONS.book}<span>手记</span>`;

    topActions.insertBefore(topPouchBtn, topActions.firstChild);
    topActions.insertBefore(topJournalBtn, topActions.firstChild);
  }

  const mobileFabGroup = document.createElement('div');
  mobileFabGroup.id = 'fsv-journal-fab';
  mobileFabGroup.className = 'fsv-journal-fab-group';
  mobileFabGroup.innerHTML = `
    <button type="button" class="fsv-fab-pill" id="fsv-fab-journal">${UI_ICONS.book}<span>手记</span></button>
    <button type="button" class="fsv-fab-pill" id="fsv-fab-pouch">${UI_ICONS.pouch}<span>记忆袋</span></button>
  `;
  document.body.appendChild(mobileFabGroup);

  // ── 4. 实体感「记忆袋」标本匣弹窗 ───────────────────────────────────────────
  const pouchModal = document.createElement('div');
  pouchModal.id = 'fsv-story-pouch';
  pouchModal.className = 'fsv-journal-modal';
  pouchModal.setAttribute('role', 'dialog');
  pouchModal.setAttribute('aria-modal', 'true');
  pouchModal.setAttribute('aria-hidden', 'true');
  pouchModal.innerHTML = `
    <div class="fsv-journal-sheet is-pouch">
      <button type="button" class="fsv-journal-close" id="fsv-pouch-close" aria-label="关闭记忆袋">×</button>
      <div class="fsv-journal-kicker">布袋里留下的物件</div>
      <h3 class="fsv-journal-title">${UI_ICONS.pouch}<span>记忆袋</span></h3>
      <p class="fsv-journal-q" id="fsv-pouch-sub"></p>
      <div class="fsv-pouch-grid" id="fsv-pouch-grid"></div>
      <div style="margin-bottom:14px;">
        <div style="font-size:12px;color:#e6bd76;margin-bottom:7px;letter-spacing:0.06em;">精灵工坊手作礼物（3 选 1 · 逐年留在木屋角落）</div>
        <div id="fsv-gift-row" style="display:flex;gap:8px;flex-wrap:wrap;"></div>
      </div>
      <div class="fsv-journal-actions">
        <button type="button" class="fsv-jbtn" id="fsv-btn-lantern-toggle">${UI_ICONS.lantern}<span>提灯照纸纹：关</span></button>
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
      const icoSvg = UI_ICONS[MEMORY_ICON_KEY[def.id]] || UI_ICONS.snow;
      card.innerHTML = `
        <div class="fsv-pouch-card-head">${icoSvg}<span>${def.name}</span></div>
        <div style="font-size:12px;color:#d6cab4;line-height:1.58;">${has ? def.descByYear[yIdx] : '尚未收入布袋'}</div>
        ${has && customNote ? `<div style="margin-top:6px;font-family:var(--font-script,serif);font-size:12px;color:#e8c47e;">「${customNote}」</div>` : ''}
        ${showLenaLine ? `<div style="margin-top:5px;font-size:11.5px;color:#cfdcf0;font-style:italic;line-height:1.48;">莉娜：${def.lenaLine}</div>` : ''}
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
      const gIco = UI_ICONS[GIFT_ICON_KEY[g.id]] || UI_ICONS.star;
      b.innerHTML = `${gIco}<span>${g.name}${active ? ' ✓' : ''}</span>`;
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
    lanBtn.innerHTML = `${UI_ICONS.lantern}<span>${st.lanternHeld ? '提灯照纸纹：开（雪面显纸纹）' : '借泰迪铜灯照纸纹：关'}</span>`;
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

  // ── 5. 测绘手记 & 怀疑日志面板（实体古董手工棉纸测绘本）─────────────────────
  const journalModal = document.createElement('div');
  journalModal.id = 'fsv-story-journal';
  journalModal.className = 'fsv-journal-modal';
  journalModal.setAttribute('role', 'dialog');
  journalModal.setAttribute('aria-modal', 'true');
  journalModal.setAttribute('aria-hidden', 'true');
  journalModal.innerHTML = `
    <div class="fsv-journal-sheet is-book">
      <button type="button" class="fsv-journal-close" id="fsv-journal-close" aria-label="关闭手记">×</button>
      <div class="fsv-journal-kicker" id="fsv-journal-act">初雪山谷 · 测绘手记</div>
      <h3 class="fsv-journal-title" id="fsv-journal-title">致一夜后的你</h3>
      <p class="fsv-journal-q" id="fsv-journal-q"></p>
      <div class="fsv-year-bar">
        <div style="min-width:0;flex:1;">
          <div class="fsv-year-title" id="fsv-year-label">第一年 · 重逢（林间初雪）</div>
          <div class="fsv-year-goal" id="fsv-year-goal"></div>
          <div class="fsv-year-ledger" id="fsv-year-ledger"></div>
        </div>
        <button type="button" class="fsv-wax-btn" id="fsv-wax-stamp-btn">
          <span class="fsv-wax-fill" id="fsv-wax-fill"></span>
          <img class="fsv-wax-seal-img" src="./assets/ui/wax_seal.webp" alt="" aria-hidden="true" />
          <span style="position:relative;z-index:1;" id="fsv-wax-label">按住盖蜡印 · 翻下一年</span>
        </button>
      </div>
      <div class="fsv-tabs">
        <button type="button" class="fsv-tab is-active" data-tab="doubts">${UI_ICONS.compass}<span>怀疑日志与验证</span></button>
        <button type="button" class="fsv-tab" data-tab="frags">${UI_ICONS.quill}<span>莉娜手记与雪印</span></button>
      </div>
      <div id="fsv-tab-doubts">
        <div id="fsv-mini-launchers" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          <button type="button" class="fsv-jbtn" data-mini="survey">${UI_ICONS.compass}<span>黄铜测绘仪</span></button>
          <button type="button" class="fsv-jbtn" data-mini="doll">${UI_ICONS.doll}<span>纸偶回忆漫步</span></button>
          <button type="button" class="fsv-jbtn" data-mini="clock">${UI_ICONS.clock}<span>拆钟看纸齿轮</span></button>
          <button type="button" class="fsv-jbtn" data-mini="music">${UI_ICONS.music}<span>音乐盒补音</span></button>
          <button type="button" class="fsv-jbtn" data-mini="knitting">${UI_ICONS.yarn}<span>帮她织袜</span></button>
          <button type="button" class="fsv-jbtn" data-choice="choice_snow">${UI_ICONS.snow}<span>验雪抉择</span></button>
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
              : `<span class="fsv-stamp-tag">已释然</span>`}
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
