import { createStoryMinigames } from './story-minigames.js?v=20261224r47';
import { dissolveElementToDust } from './leibox-dust-burn.js?v=20261223r36';
import { createSnowPotFx } from './bouquet-snowpot-fx.js?v=20261224r51b2';

/**
 * 《圣诞书 · 致一夜后的你》沉浸感升级版统一 UI 层（纯 DOM + 轻量样式，零额外大资源）
 * 包含：
 * 1. 两级字幕与自言自语目标条（不设任务栏，用埃利亚斯一句话自言自语）
 * 2. 分段故事卡片（真相揭晓 / 邮筒读信 / 双结局变体，350ms 防连点）
 * 3. 实体感「记忆袋」面板（5 件逐年老化记忆物件 + 3 选 1 工坊礼物）
 * 4. 「测绘手记 & 怀疑日志」面板（五年年份进度 + 按住盖蜡印翻页 + 4+3 怀疑日志 + 交互小玩法入口 + 12 雪花印记 + 4 篇边角索引 + 故事/漫游/震动开关）
 * 5. 最后一页兜底组装台（常规优先直达《边角账》第 5 开页，0-5 件任选无硬门槛）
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
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: -2px;
  flex-shrink: 0;
}

/* 自言自语心声：无框浮字，像独立游戏里的轻声独白 */
.fsv-selftalk {
  position: fixed;
  left: 50%;
  bottom: 94px;
  transform: translateX(-50%);
  z-index: 54;
  max-width: min(560px, calc(100vw - 60px));
  padding: 4px 12px;
  background: transparent;
  border: none;
  color: rgba(248, 240, 224, 0.90);
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 14px;
  letter-spacing: 0.08em;
  text-align: center;
  text-shadow: 0 2px 16px rgba(2, 7, 18, 0.95), 0 0 26px rgba(2, 7, 18, 0.72);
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
  font-size: 12px;
}

/* 电影原片字幕：两端羽化渐变透明熏纸底，避开底部漫游提示与「进入木屋」按钮，绝不裁切、绝不拦截点击 */
.fsv-subtitle {
  position: fixed;
  left: 50%;
  bottom: 54px;
  transform: translateX(-50%) translateY(6px);
  z-index: 62;
  width: min(720px, calc(100vw - 48px));
  max-height: calc(100vh - 150px);
  overflow-y: auto;
  padding: 12px 36px 11px;
  background: linear-gradient(
    90deg,
    var(--hud-fade-dark-edge, rgba(26, 21, 18, 0)) 0%,
    var(--hud-fade-dark-mid, rgba(26, 21, 18, 0.56)) 14%,
    var(--hud-fade-dark-core, rgba(26, 21, 18, 0.76)) 50%,
    var(--hud-fade-dark-mid, rgba(26, 21, 18, 0.56)) 86%,
    var(--hud-fade-dark-edge, rgba(26, 21, 18, 0)) 100%
  );
  border: none;
  border-radius: 3px;
  color: var(--ink-on-dark, #F5EFE4);
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 15.5px;
  line-height: 1.65;
  letter-spacing: 0.05em;
  text-align: center;
  text-shadow: 0 1px 5px rgba(26, 21, 18, 0.78);
  white-space: pre-line;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--dur-quick, 150ms) var(--ease-paper-in-out, cubic-bezier(0.45, 0, 0.2, 1)), transform var(--dur-quick, 150ms) var(--ease-paper-in-out, cubic-bezier(0.45, 0, 0.2, 1));
}
.fsv-subtitle > span {
  display: block;
  max-width: 42ch;
  margin-left: auto;
  margin-right: auto;
  opacity: 0;
  transform: translateY(5px);
  transition: opacity var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)) var(--dur-stagger, 40ms), transform var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)) var(--dur-stagger, 40ms);
}
/* 07 Blur In（按句级单个节点轻柔焦淡入，严禁拆字批量 blur；自由与剧情模式通用） */
@keyframes fsvSubBlurIn {
  0% {
    opacity: 0;
    filter: blur(4px);
    transform: translateY(5px);
  }
  100% {
    opacity: 1;
    filter: blur(0px);
    transform: translateY(0px);
  }
}
.fsv-subtitle.is-visible .fsv-subtitle-line.is-blur-in {
  animation: fsvSubBlurIn 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
body.fsv-fx-off .fsv-subtitle.is-visible .fsv-subtitle-line.is-blur-in {
  animation: none;
  opacity: 1;
  filter: none;
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  .fsv-subtitle.is-visible .fsv-subtitle-line.is-blur-in {
    animation: none !important;
    filter: none !important;
    transform: none !important;
    opacity: 1 !important;
    transition: opacity 150ms ease !important;
  }
}
.fsv-subtitle.is-visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
  pointer-events: none;
  transition: opacity var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)), transform var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fsv-subtitle.is-visible > span {
  opacity: 1;
  transform: translateY(0);
}
.fsv-subtitle-kicker {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 12px;
  letter-spacing: 0.14em;
  color: rgba(243, 236, 224, 0.86);
  margin-bottom: 4px;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)), transform var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fsv-subtitle.is-visible .fsv-subtitle-kicker {
  opacity: 1;
  transform: translateY(0);
}
.fsv-subtitle-hint {
  display: inline-block !important;
  margin-top: 6px;
  padding: 2px 10px;
  border-radius: 3px;
  font-family: var(--font-sans, sans-serif);
  font-size: 12px;
  color: var(--ink-on-dark, #F5EFE4);
  background: rgba(29, 24, 20, 0.64);
  border: 1px solid var(--vellum-dark-border, rgba(243, 236, 224, 0.18));
  letter-spacing: 0.08em;
  pointer-events: auto;
  cursor: pointer;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)) calc(var(--dur-stagger, 40ms) * 2), transform var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)) calc(var(--dur-stagger, 40ms) * 2);
}
.fsv-subtitle.is-visible .fsv-subtitle-hint {
  opacity: 1;
  transform: translateY(0);
}
body.fsv-has-subtitle .door-hint.is-visible {
  bottom: 204px;
}
body.is-mobile-touch .fsv-subtitle,
body.fsv-mode-mobile .fsv-subtitle {
  top: auto;
  bottom: max(10px, env(safe-area-inset-bottom));
  left: 50%;
  right: auto;
  transform: translateX(-50%);
  width: min(440px, calc(100vw - 248px));
  max-height: 58px;
  overflow: hidden;
  padding: 7px 20px;
  background: linear-gradient(
    90deg,
    var(--hud-fade-dark-edge, rgba(26, 21, 18, 0)) 0%,
    var(--hud-fade-dark-mid, rgba(26, 21, 18, 0.56)) 12%,
    var(--hud-fade-dark-core, rgba(26, 21, 18, 0.76)) 50%,
    var(--hud-fade-dark-mid, rgba(26, 21, 18, 0.56)) 88%,
    var(--hud-fade-dark-edge, rgba(26, 21, 18, 0)) 100%
  );
  border: none;
  border-radius: 4px;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
  box-sizing: border-box;
}
body.is-mobile-touch .fsv-subtitle > span,
body.fsv-mode-mobile .fsv-subtitle > span {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: none;
}
body.is-mobile-touch .fsv-subtitle-kicker,
body.fsv-mode-mobile .fsv-subtitle-kicker,
body.is-mobile-touch .fsv-subtitle-hint,
body.fsv-mode-mobile .fsv-subtitle-hint {
  display: none !important;
}

/* 故事/真相/结局宽银幕信笺：彻底去掉网页弹窗厚框感，克制的上下细眉线 + 深墨呼吸留白 */
.fsv-card-modal {
  position: fixed;
  inset: 0;
  z-index: 165;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: radial-gradient(circle at 50% 45%, rgba(18, 13, 10, 0.88), rgba(8, 5, 4, 0.96));
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.38s ease;
}
.fsv-card-modal.is-visible { opacity: 1; pointer-events: auto; }
.fsv-card-box {
  position: relative;
  width: min(600px, 92vw);
  max-height: 84vh;
  overflow-y: auto;
  padding: 36px 40px 30px;
  border-radius: 2px;
  background: linear-gradient(180deg, rgba(13, 19, 30, 0.94), rgba(8, 12, 20, 0.96));
  border-top: 1px solid rgba(230, 189, 118, 0.52);
  border-bottom: 1px solid rgba(230, 189, 118, 0.36);
  border-left: none;
  border-right: none;
  box-shadow: 0 32px 84px rgba(0, 0, 0, 0.76);
  color: #f5eee0;
}
.fsv-card-modal[data-variant="truth"] .fsv-card-box {
  background: linear-gradient(180deg, rgba(18, 18, 28, 0.96), rgba(9, 12, 20, 0.98));
  border-top-color: rgba(242, 206, 138, 0.70);
}
.fsv-card-modal[data-variant="ending-close"] .fsv-card-box,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-box {
  width: min(640px, 92vw);
  padding: 42px 46px 34px;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(236, 194, 122, 0.11), transparent 58%),
    linear-gradient(180deg, rgba(28, 22, 17, 0.97), rgba(14, 11, 9, 0.985));
  border-top: 1px solid rgba(238, 200, 130, 0.72);
  border-bottom: 1px solid rgba(238, 200, 130, 0.46);
  box-shadow: 0 38px 96px rgba(0, 0, 0, 0.84), inset 0 1px 0 rgba(255, 232, 186, 0.14);
}
.fsv-card-modal[data-variant="ending-close"] .fsv-card-box::before,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-box::before,
.fsv-card-modal[data-variant="ending-close"] .fsv-card-box::after,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-box::after {
  content: "";
  position: absolute;
  left: 24px;
  right: 24px;
  height: 1px;
  pointer-events: none;
  background: linear-gradient(90deg, transparent, rgba(234, 196, 128, 0.34) 20%, rgba(234, 196, 128, 0.34) 80%, transparent);
}
.fsv-card-modal[data-variant="ending-close"] .fsv-card-box::before,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-box::before { top: 10px; }
.fsv-card-modal[data-variant="ending-close"] .fsv-card-box::after,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-box::after { bottom: 10px; }
.fsv-card-modal[data-variant="ending-close"] .fsv-card-title,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-title {
  font-size: clamp(21px, 2.8vw, 26px);
  letter-spacing: 0.15em;
  color: #fff6e4;
  text-shadow: 0 2px 16px rgba(234, 196, 128, 0.16);
}
.fsv-card-modal[data-variant="ending-close"] .fsv-card-sig,
.fsv-card-modal[data-variant="ending-turn"] .fsv-card-sig {
  margin-top: 26px;
  padding-top: 16px;
  border-top: none;
  background-image: linear-gradient(90deg, transparent, rgba(234, 196, 128, 0.38) 60%, rgba(234, 196, 128, 0.12));
  background-size: 100% 1px;
  background-repeat: no-repeat;
  background-position: top;
  font-size: clamp(17px, 2.8vw, 21px);
  color: #f3d497;
  letter-spacing: 0.12em;
}
.fsv-card-kicker {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11px;
  letter-spacing: 0.30em;
  color: rgba(230, 189, 118, 0.85);
  margin-bottom: 10px;
}
.fsv-card-title {
  margin: 0 0 22px;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 23px;
  font-weight: 400;
  color: #fff8ea;
  letter-spacing: 0.12em;
  line-height: 1.42;
}
.fsv-card-body {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 15.5px;
  line-height: 2.04;
  color: rgba(242, 234, 218, 0.92);
  white-space: pre-line;
  min-height: 92px;
}
.fsv-card-sig {
  margin-top: 22px;
  padding: 14px 6px 2px 0;
  border-top: 1px dashed rgba(230, 189, 118, 0.26);
  font-family: Georgia, "Times New Roman", "STKaiti", "Noto Serif SC", serif;
  font-style: italic;
  font-size: clamp(16px, 2.8vw, 19px);
  line-height: 1.4;
  letter-spacing: 0.08em;
  color: #f0cf92;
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
.fsv-card-foot { margin-top: 26px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.fsv-card-dots { display: flex; gap: 8px; }
.fsv-card-dot { width: 5px; height: 5px; border-radius: 50%; background: rgba(230, 189, 118, 0.24); transition: background 0.25s, transform 0.25s; }
.fsv-card-dot.is-active { background: #e6bd76; transform: scale(1.3); }
.fsv-card-next {
  padding: 6px 18px;
  border-radius: 2px;
  border: none;
  border-bottom: 1px solid rgba(236, 202, 136, 0.65);
  background: transparent;
  color: #fff4df;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px;
  letter-spacing: 0.22em;
  cursor: pointer;
  transition: color 0.18s ease, border-color 0.18s ease;
}
.fsv-card-next:hover { color: #e6bd76; border-bottom-color: #e6bd76; }

/* Round 46: 矮横屏手机（667x375 / 844x390）信笺卡片紧凑排版，一屏完整阅读 6-8 行不挤压 */
@media (max-height: 460px) {
  .fsv-card-modal {
    padding: 10px max(14px, env(safe-area-inset-left)) 10px max(14px, env(safe-area-inset-right));
  }
  .fsv-card-box,
  .fsv-card-modal[data-variant="ending-close"] .fsv-card-box,
  .fsv-card-modal[data-variant="ending-turn"] .fsv-card-box {
    width: min(580px, 94vw);
    max-height: 90dvh;
    padding: 16px 24px 14px;
  }
  .fsv-card-kicker {
    margin-bottom: 4px;
    font-size: 10.5px;
  }
  .fsv-card-title,
  .fsv-card-modal[data-variant="ending-close"] .fsv-card-title,
  .fsv-card-modal[data-variant="ending-turn"] .fsv-card-title {
    margin: 0 0 10px;
    font-size: 17px;
    line-height: 1.32;
  }
  .fsv-card-body {
    font-size: 13.5px;
    line-height: 1.66;
    min-height: 48px;
  }
  .fsv-card-sig,
  .fsv-card-modal[data-variant="ending-close"] .fsv-card-sig,
  .fsv-card-modal[data-variant="ending-turn"] .fsv-card-sig {
    margin-top: 12px;
    padding-top: 8px;
    font-size: 15px;
  }
  .fsv-card-foot {
    margin-top: 12px;
  }
  .fsv-card-next {
    min-height: 36px;
    padding: 6px 14px;
    font-size: 12.5px;
  }
}

.fsv-journal-fab-group {
  display: none;
  position: fixed;
  top: max(6px, env(safe-area-inset-top));
  left: max(12px, env(safe-area-inset-left));
  z-index: 64;
  gap: 6px;
}
body.is-mobile-touch .fsv-journal-fab-group,
body.fsv-mode-mobile .fsv-journal-fab-group {
  display: inline-flex;
  align-items: flex-start;
}
.fsv-fab-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: 3px;
  border: 1px solid rgba(214, 179, 126, 0.38);
  border-bottom: 2px solid rgba(168, 72, 62, 0.56);
  background: linear-gradient(180deg, rgba(34, 24, 18, 0.86), rgba(20, 14, 10, 0.90));
  box-shadow: 0 4px 14px rgba(6, 4, 2, 0.44), inset 0 1px 0 rgba(255, 234, 198, 0.12);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  color: #efe1c6;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: transform var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)), background-color var(--dur-quick, 150ms) ease;
}
.fsv-fab-pill::before {
  content: "";
  position: absolute;
  inset: -4px -2px;
}
.fsv-fab-pill::after {
  content: "";
  position: absolute;
  left: 6px;
  right: 6px;
  bottom: 2px;
  height: 2px;
  background: var(--thread-red, #B33A32);
  opacity: 0;
  transform: scaleX(0.35);
  transition: opacity var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)), transform var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fsv-fab-pill:hover,
.fsv-fab-pill.is-active {
  background: linear-gradient(180deg, rgba(50, 35, 26, 0.94), rgba(30, 21, 15, 0.96));
  border-color: rgba(232, 196, 138, 0.72);
  color: #fff8ea;
  transform: translateY(1px);
}
.fsv-fab-pill:hover::after,
.fsv-fab-pill.is-active::after {
  opacity: 1;
  transform: scaleX(1);
}
.fsv-fab-pill .fsv-ico { color: #e6cfa9; }

.fsv-journal-modal {
  position: fixed;
  inset: 0;
  z-index: 162;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(20, 16, 13, 0.76);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--dur-quick, 150ms) var(--ease-paper-in-out, cubic-bezier(0.45, 0, 0.2, 1));
}
.fsv-journal-modal.is-visible {
  opacity: 1;
  pointer-events: auto;
  transition: opacity var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1));
}

/* ── 实体器物 1：测绘手记 = 横向摊开的双页手工缝线测绘本 ───────────────────── */
.fsv-journal-sheet.is-book {
  position: relative;
  width: min(920px, 95vw);
  max-height: 90dvh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 0;
  border-radius: 6px;
  /* 深靛布面硬壳封面衬底，露出四周硬壳装订边 */
  background: #1a2434;
  border: 2px solid #2b3a52;
  box-shadow:
    0 24px 64px rgba(18, 14, 11, 0.68),
    inset 0 1px 0 rgba(230, 189, 118, 0.26);
  color: #281d14;
  opacity: 0;
  transform: translateY(10px);
  transition: opacity var(--dur-quick, 150ms) var(--ease-paper-in-out, cubic-bezier(0.45, 0, 0.2, 1)), transform var(--dur-quick, 150ms) var(--ease-paper-in-out, cubic-bezier(0.45, 0, 0.2, 1));
}
.fsv-journal-modal.is-visible .fsv-journal-sheet.is-book {
  opacity: 1;
  transform: translateY(0);
  transition: opacity var(--dur-medium, 360ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1)), transform var(--dur-medium, 360ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1));
}
@keyframes fsvPanelReveal {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
.fsv-panel-reveal {
  animation: fsvPanelReveal var(--dur-fast, 250ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fsv-book-spread {
  position: relative;
  margin: 9px 11px 11px;
  padding: 26px 32px 22px;
  border-radius: 3px;
  background:
    url('./assets/ui/book_spread_paper.webp') center/100% 100% no-repeat,
    #f1e7d4;
  box-shadow: 0 3px 14px rgba(0, 0, 0, 0.42);
  display: grid;
  grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.06fr);
  gap: 52px;
  align-items: start;
}
.fsv-book-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.fsv-journal-sheet.is-book .fsv-journal-close {
  position: absolute; top: 14px; right: 18px; z-index: 5;
  width: 28px; height: 28px; border: none; background: transparent;
  color: rgba(74, 52, 32, 0.66); font-size: 22px; cursor: pointer;
}
.fsv-journal-sheet.is-book .fsv-journal-close:hover { color: #24170c; }
.fsv-journal-sheet.is-book .fsv-journal-kicker { color: #8c6432; letter-spacing: 0.22em; }
.fsv-journal-sheet.is-book .fsv-journal-title {
  margin: 4px 0 6px;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 24px;
  font-weight: 600;
  letter-spacing: 0.14em;
  color: #21170e;
}
.fsv-journal-sheet.is-book .fsv-journal-q {
  margin: 0 0 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(132, 98, 58, 0.24);
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 14.5px;
  line-height: 1.65;
  color: #5a432d;
}

.fsv-year-block {
  margin-bottom: 14px;
}
.fsv-year-title {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 15px;
  font-weight: 600;
  color: #24190f;
  letter-spacing: 0.06em;
}
.fsv-year-goal {
  font-size: 12.5px;
  color: #54402c;
  margin-top: 5px;
  line-height: 1.65;
}
.fsv-year-ledger {
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 13px;
  color: #8b3328;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px dashed rgba(138, 104, 62, 0.30);
  line-height: 1.6;
}

/* 大号实体火漆印章盖印区：直接按压真实立体雪花红蜡印翻页，绝非普通红胶囊按钮 */
.fsv-wax-stage {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 6px 0 16px;
  padding: 10px 0;
  border-top: 1px solid rgba(132, 98, 58, 0.20);
  border-bottom: 1px solid rgba(132, 98, 58, 0.20);
}
.fsv-wax-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 4px 10px 4px 2px;
  border: none;
  background: transparent;
  color: #7c2023;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.08em;
  cursor: pointer;
  user-select: none;
  text-align: left;
  transition: transform 0.14s ease;
}
.fsv-wax-btn:active { transform: scale(0.97); }
.fsv-wax-seal-wrap {
  position: relative;
  width: 54px;
  height: 54px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
}
.fsv-wax-seal-img {
  width: 54px;
  height: 54px;
  object-fit: contain;
  position: relative;
  z-index: 2;
  filter: drop-shadow(0 5px 10px rgba(72, 18, 20, 0.38));
  transition: transform 0.18s ease;
}
.fsv-wax-btn:hover .fsv-wax-seal-img { transform: scale(1.04) rotate(-3deg); }
.fsv-wax-ring {
  position: absolute;
  inset: -3px;
  width: 60px;
  height: 60px;
  pointer-events: none;
  z-index: 3;
}
.fsv-wax-ring-path {
  fill: none;
  stroke: var(--thread-red, #B33A32);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  transition: stroke-dashoffset var(--dur-medium, 360ms) var(--ease-paper-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fsv-wax-btn.is-stamping .fsv-wax-ring-path,
.fsv-wax-btn:hover .fsv-wax-ring-path {
  stroke-dashoffset: 0;
}
.fsv-wax-fill {
  position: absolute;
  left: 0; bottom: 0; height: 2px; width: 0%;
  background: var(--thread-red, #B33A32);
  pointer-events: none;
  transition: width 0.08s linear;
}
.fsv-wax-sub {
  display: block;
  margin-top: 2px;
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 12px;
  font-weight: 400;
  color: #5C4B3B;
  letter-spacing: 0.04em;
}
@media (prefers-reduced-motion: reduce) {
  .fsv-subtitle,
  .fsv-subtitle > span,
  .fsv-subtitle-kicker,
  .fsv-subtitle-hint,
  .fsv-fab-pill,
  .fsv-fab-pill::after,
  .fsv-journal-sheet.is-book {
    transition: opacity 120ms ease !important;
    transform: none !important;
  }
  .fsv-subtitle {
    transform: translateX(-50%) !important;
  }
  .fsv-panel-reveal {
    animation: none !important;
  }
  .fsv-wax-ring-path {
    transition: none !important;
  }
}

/* 左页下方：纸签式小玩法验证工具，无圆角网页按钮框 */
.fsv-mini-heading {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11px;
  letter-spacing: 0.2em;
  color: #8c6432;
  margin-bottom: 7px;
}
.fsv-mini-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px 10px;
  margin-bottom: 14px;
}
.fsv-journal-sheet.is-book .fsv-mini-grid .fsv-jbtn {
  justify-content: flex-start;
  padding: 5px 4px;
  border: none;
  border-bottom: 1px dashed rgba(132, 98, 58, 0.34);
  border-radius: 0;
  background: transparent;
  color: #3a291a;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 12.5px;
  letter-spacing: 0.04em;
}
.fsv-journal-sheet.is-book .fsv-mini-grid .fsv-jbtn:hover {
  color: #8b2b25;
  border-bottom-color: #8b2b25;
  background: rgba(154, 112, 54, 0.07);
}

/* 右页书签页签 */
.fsv-tabs {
  display: flex;
  gap: 18px;
  margin-bottom: 12px;
  border-bottom: 1px solid rgba(132, 98, 58, 0.28);
  padding-bottom: 7px;
}
.fsv-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 2px 5px;
  border: none;
  background: transparent;
  color: #7c6348;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px;
  letter-spacing: 0.08em;
  cursor: pointer;
}
.fsv-tab.is-active {
  color: #21170e;
  font-weight: 600;
}
.fsv-tab.is-active::after {
  content: "";
  position: absolute;
  left: 0; right: 0; bottom: -8px; height: 2px;
  background: #8e282b;
}

/* 右页怀疑笔记：直接手写在纸面横格线上，0 卡片套娃！ */
.fsv-doubt-list-scroll {
  max-height: 418px;
  overflow-y: auto;
  padding-right: 6px;
  padding-bottom: 18px;
  -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 90%, transparent 100%);
  mask-image: linear-gradient(180deg, #000 0%, #000 90%, transparent 100%);
}
.fsv-doubt-item {
  padding: 9px 2px 10px;
  border-bottom: 1px solid rgba(132, 98, 58, 0.20);
  background: transparent;
  border-radius: 0;
}
.fsv-doubt-item:last-child { border-bottom: none; }
.fsv-doubt-title {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px;
  font-weight: 600;
  color: #281c12;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}
.fsv-doubt-item.is-crossed .fsv-doubt-title span:first-child {
  text-decoration: line-through;
  text-decoration-color: #9e2826;
  text-decoration-thickness: 1.8px;
  opacity: 0.62;
}
.fsv-doubt-note {
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 13px;
  color: #54402d;
  line-height: 1.65;
  margin-top: 3px;
}
.fsv-cross-link {
  border: none;
  background: transparent;
  color: #8c5a2b;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11.5px;
  letter-spacing: 0.08em;
  cursor: pointer;
  padding: 1px 4px;
  border-bottom: 1px dotted rgba(140, 90, 43, 0.55);
  flex-shrink: 0;
}
.fsv-cross-link:hover { color: #94262a; border-bottom-color: #94262a; }
.fsv-stamp-tag {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 10.5px;
  color: #94262a;
  border: 1px solid rgba(148, 38, 42, 0.58);
  padding: 0 5px;
  border-radius: 2px;
  letter-spacing: 0.1em;
  transform: rotate(-3deg);
  display: inline-block;
  flex-shrink: 0;
}

.fsv-snow-marks {
  display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 10px; padding: 6px 2px 10px;
  border-bottom: 1px dashed rgba(138, 104, 62, 0.28);
}
.fsv-snow-mark { font-size: 14px; color: rgba(116, 88, 56, 0.24); }
.fsv-snow-mark.is-lit { color: #966424; }

.fsv-frag-list { display: flex; flex-direction: column; gap: 2px; max-height: 360px; overflow-y: auto; padding-right: 6px; }
.fsv-frag-item { padding: 9px 2px 10px; border-bottom: 1px solid rgba(138, 104, 62, 0.20); }
.fsv-frag-item.is-locked { opacity: 0.48; }
.fsv-frag-head { display: flex; justify-content: space-between; font-size: 11.5px; color: #8c6230; margin-bottom: 4px; font-family: var(--font-serif, "Songti SC", Georgia, serif); }
.fsv-frag-body { font-family: var(--font-serif, "Songti SC", Georgia, serif); font-size: 13px; line-height: 1.72; color: #312418; }

.fsv-journal-actions {
  display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center;
  padding-top: 10px; margin-top: auto; border-top: 1px solid rgba(138, 104, 62, 0.22);
}
.fsv-book-foot-link {
  border: none; background: transparent; padding: 2px 0;
  color: #6b5239; font-size: 11.5px; letter-spacing: 0.04em; cursor: pointer;
  border-bottom: 1px solid transparent;
}
.fsv-book-foot-link:hover { color: #24170c; border-bottom-color: rgba(138, 104, 62, 0.5); }

/* ── 实体器物 2：记忆袋 = 摊开的深褐亚麻粗呢随身布包（带明线缝线 + 牛皮纸标本签）─ */
.fsv-journal-sheet.is-pouch {
  position: relative;
  width: min(740px, 95vw);
  max-height: 90dvh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 28px 30px 24px;
  border-radius: 6px;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(230, 189, 118, 0.08), transparent 62%),
    url('./assets/ui/linen_fabric.webp') center/220px repeat,
    #1f1b18;
  border: 1px solid rgba(176, 142, 94, 0.36);
  box-shadow: 0 34px 86px rgba(0, 0, 0, 0.78);
  color: #efe5d3;
}
/* 亚麻布包内圈手工明线缝线 */
.fsv-journal-sheet.is-pouch::before {
  content: "";
  position: absolute;
  inset: 9px;
  border: 1px dashed rgba(214, 182, 130, 0.26);
  border-radius: 3px;
  pointer-events: none;
}
.fsv-journal-close {
  position: absolute; top: 14px; right: 16px; z-index: 4; width: 30px; height: 30px;
  border: none; background: transparent; color: rgba(240, 228, 206, 0.72); font-size: 22px; cursor: pointer;
}
.fsv-journal-kicker {
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 11px;
  letter-spacing: 0.24em;
  color: rgba(226, 192, 134, 0.82);
}
.fsv-journal-title {
  margin: 4px 0 5px;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 22px;
  font-weight: 500;
  letter-spacing: 0.14em;
  color: #faf1df;
  display: flex;
  align-items: center;
  gap: 8px;
}
.fsv-journal-q {
  margin: 0 0 16px;
  font-family: var(--font-script, "STKaiti", Georgia, serif);
  font-size: 14px;
  color: rgba(232, 218, 194, 0.78);
}

.fsv-pouch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 12px;
  margin-bottom: 18px;
}
/* 已收录物件：像别在亚麻布上的手工牛皮纸标本签（配右上小铜钉 + 错峰轻浮入场） */
.fsv-pouch-card {
  position: relative;
  padding: 12px 14px;
  border-radius: 2px;
  background:
    linear-gradient(160deg, rgba(244, 235, 216, 0.94), rgba(232, 218, 192, 0.96)),
    url('./assets/ui/paper_grain.webp') center/240px repeat;
  color: #2b1f15;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42);
  opacity: 0;
  transform: translateY(7px);
  transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease;
}
.fsv-journal-modal.is-visible .fsv-pouch-card {
  opacity: 1;
  transform: translateY(0);
}
.fsv-journal-modal.is-visible .fsv-pouch-card:nth-child(2) { transition-delay: 32ms; }
.fsv-journal-modal.is-visible .fsv-pouch-card:nth-child(3) { transition-delay: 64ms; }
.fsv-journal-modal.is-visible .fsv-pouch-card:nth-child(4) { transition-delay: 96ms; }
.fsv-journal-modal.is-visible .fsv-pouch-card:nth-child(5) { transition-delay: 128ms; }
.fsv-journal-modal.is-visible .fsv-pouch-card:nth-child(6) { transition-delay: 160ms; }
.fsv-pouch-fx-strip {
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: 4px;
  background: rgba(20, 14, 10, 0.34);
  border: 1px dashed rgba(214, 179, 126, 0.34);
}
.fsv-pouch-fx-title {
  font-size: 12px;
  color: #e6bd76;
  margin-bottom: 7px;
  letter-spacing: 0.08em;
}
.fsv-pouch-fx-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
@media (prefers-reduced-motion: reduce) {
  .fsv-pouch-card,
  .fsv-journal-modal.is-visible .fsv-pouch-card {
    transition: opacity 140ms ease !important;
    transition-delay: 0ms !important;
    transform: none !important;
  }
}
.fsv-pouch-card::after {
  content: "";
  position: absolute;
  top: 8px; right: 9px;
  width: 6px; height: 6px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #f0d08a, #8c6228);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}
.fsv-pouch-card.is-empty {
  background: rgba(14, 12, 10, 0.34);
  border: 1px dashed rgba(214, 182, 130, 0.28);
  color: rgba(220, 206, 184, 0.54);
  box-shadow: none;
}
.fsv-pouch-card.is-empty::after { display: none; }
.fsv-pouch-card-head {
  display: flex; align-items: center; gap: 6px;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 13.5px; font-weight: 600; color: inherit; margin-bottom: 5px;
}
.fsv-pouch-card .fsv-pouch-card-head .fsv-ico { color: #8c5c26; }
.fsv-pouch-card.is-empty .fsv-pouch-card-head .fsv-ico { color: rgba(214, 182, 130, 0.5); }

.fsv-jbtn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 12px; border-radius: 3px; border: 1px solid rgba(214, 182, 130, 0.34);
  background: rgba(255, 248, 232, 0.06); color: #f2e8d4;
  font-family: var(--font-serif, "Songti SC", Georgia, serif);
  font-size: 12px; letter-spacing: 0.05em; cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease;
}
.fsv-jbtn:hover { background: rgba(214, 182, 130, 0.18); border-color: rgba(230, 189, 118, 0.65); }
.fsv-jbtn.is-primary { border-color: rgba(236, 200, 134, 0.78); background: rgba(214, 166, 90, 0.24); color: #fff8ea; }
.fsv-wax-btn.is-refused {
  opacity: 0.52;
  filter: grayscale(0.72);
  cursor: not-allowed;
}
.fsv-wax-btn.is-refused:hover { transform: none; }

@media (max-width: 780px) {
  .fsv-book-spread {
    grid-template-columns: 1fr;
    gap: 20px;
    padding: 20px 20px 18px;
    background: url('./assets/ui/paper_grain.webp') center/280px repeat, #f2e8d5;
  }
  .fsv-card-box { padding: 26px 24px 22px; }
  .fsv-card-body { font-size: 14.5px; line-height: 1.85; }
}
@media (max-height: 480px) and (orientation: landscape) {
  .fsv-card-modal,
  .fsv-journal-modal,
  .fsv-mini-modal { padding: 8px 12px !important; }
  .fsv-journal-sheet.is-book {
    max-height: calc(100dvh - 24px) !important;
    overflow: hidden !important;
    box-sizing: border-box !important;
  }
  .fsv-book-spread {
    grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
    gap: 18px;
    margin: 6px 8px;
    padding: 12px 16px 10px;
    max-height: calc(100dvh - 38px) !important;
    overflow-y: auto !important;
    box-sizing: border-box !important;
  }
  .fsv-doubt-list-scroll { max-height: 220px; }
  .fsv-frag-list { max-height: 200px; }
  .fsv-wax-seal-wrap, .fsv-wax-seal-img { width: 42px; height: 42px; }
  .fsv-journal-sheet.is-pouch {
    max-height: 92dvh !important;
    overflow-y: auto !important;
    padding: 14px 18px 12px !important;
  }
  .fsv-card-box {
    max-height: 92dvh !important;
    overflow-y: auto !important;
    padding: 18px 22px 14px !important;
  }
  .fsv-card-title { margin: 0 0 10px; font-size: 18px; }
  .fsv-card-body { font-size: 13.5px; line-height: 1.68; min-height: 48px; }
  .fsv-card-sig { margin-top: 10px; padding-top: 8px; font-size: 15.5px; }
  .fsv-card-foot { margin-top: 14px; }
  .fsv-journal-sheet.is-book .fsv-journal-title { font-size: 18px; }
  .fsv-journal-sheet.is-book .fsv-journal-q { margin-bottom: 8px; padding-bottom: 6px; font-size: 12px; }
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
    document.body.classList.toggle('fsv-story-modal-open', !!window.__storyModalOpen);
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
  let subDucking = false;

  function hideSubtitle() {
    if (subTimer) { clearTimeout(subTimer); subTimer = null; }
    subEl.classList.remove('is-visible');
    document.body.classList.remove('fsv-has-subtitle');
    if (subDucking) {
      subDucking = false;
      window.__fsvAudio?.setDialogueDuck?.(false);
    }
  }

  function showSubtitle(text, { durationMs = null, kicker = null } = {}) {
    if (!text) return;
    if (!subDucking) {
      subDucking = true;
      window.__fsvAudio?.setDialogueDuck?.(true);
    }
    subEl.innerHTML = '';
    if (kicker) {
      const k = document.createElement('span');
      k.className = 'fsv-subtitle-kicker';
      k.textContent = kicker;
      subEl.appendChild(k);
    }
    const body = document.createElement('span');
    body.className = 'fsv-subtitle-line';
    body.textContent = text;
    subEl.appendChild(body);
    const fxOff = (() => {
      try {
        const qs = new URLSearchParams(window.location.search || '');
        return qs.get('fxPack') === '0' || qs.get('textFx') === '0';
      } catch (_) { return false; }
    })();
    if (!fxOff) {
      // 单句重排触发 07 Blur In 柔焦入场（仅 1 个 DOM 节点，绝不批量 blur）
      void body.offsetWidth;
      body.classList.add('is-blur-in');
    }
    if (text.length > 36 || kicker) {
      const h = document.createElement('span');
      h.className = 'fsv-subtitle-hint';
      h.textContent = '轻触收起';
      h.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (performance.now() < subLockUntil) return;
        hideSubtitle();
      });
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

  let cardDucking = false;

  function closeCard() {
    if (!cardOpen) return;
    cardOpen = false;
    if (cardDucking) {
      cardDucking = false;
      window.__fsvAudio?.setDialogueDuck?.(false);
    }
    const cardVariant = cardModal.dataset.variant || 'default';
    if (cardVariant === 'truth' || cardVariant === 'ending-close' || cardVariant === 'ending-turn') {
      const boxEl = cardModal.querySelector('.fsv-card-box');
      if (boxEl) dissolveElementToDust(boxEl, { variant: cardVariant, durationMs: 920 });
    }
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
    if (!cardDucking) {
      cardDucking = true;
      window.__fsvAudio?.setDialogueDuck?.(true);
    }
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
    topPouchBtn.title = '打开记忆袋（随身物件）';
    topPouchBtn.innerHTML = `${UI_ICONS.pouch}<span>记忆袋</span>`;

    topJournalBtn = document.createElement('button');
    topJournalBtn.id = 'story-journal-button';
    topJournalBtn.type = 'button';
    topJournalBtn.className = 'glass-button is-story-entry';
    topJournalBtn.title = '打开《圣诞书》测绘手记与怀疑日志';
    topJournalBtn.innerHTML = `${UI_ICONS.book}<span>手记</span>`;

    topActions.insertBefore(topPouchBtn, topActions.firstChild);
    topActions.insertBefore(topJournalBtn, topActions.firstChild);
  }

  // 阻断顶栏区域的 pointerdown/mousedown 冒泡，杜绝点偏 2px 误触画布锁鼠导致「景致」点不到
  topActions?.addEventListener('pointerdown', (e) => e.stopPropagation());
  topActions?.addEventListener('mousedown', (e) => e.stopPropagation());

  // 右上角「景致」抽屉开关（控制画质浮层与底部降雪/时段条，平时收起保持极简游戏画面）
  const hudToolsToggle = document.getElementById('hud-tools-toggle');
  const hudToolsPopover = document.getElementById('hud-tools-popover');
  const setHudToolsOpen = (open) => {
    const next = !!open;
    document.body.classList.toggle('fsv-hud-tools-open', next);
    hudToolsToggle?.setAttribute('aria-expanded', next ? 'true' : 'false');
    hudToolsPopover?.setAttribute('aria-hidden', next ? 'false' : 'true');
  };
  hudToolsToggle?.addEventListener('pointerdown', (e) => e.stopPropagation());
  hudToolsToggle?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setHudToolsOpen(!document.body.classList.contains('fsv-hud-tools-open'));
  });
  document.addEventListener('click', (e) => {
    if (!document.body.classList.contains('fsv-hud-tools-open')) return;
    if (e.target.closest?.('#hud-tools-wrap') || e.target.closest?.('.control-dock')) return;
    setHudToolsOpen(false);
  });

  // 右上角「景致」抽屉内双模式一键切换按钮（无损保留剧情年份与存档）
  const hudPlayModeBtn = document.getElementById('hud-play-mode-btn');
  function syncHudPlayModeBtn() {
    if (!hudPlayModeBtn) return;
    const isFree = engine.getPlayMode ? engine.getPlayMode() === 'free' : !engine.isEnabled();
    hudPlayModeBtn.textContent = isFree
      ? '当前：自由模式 → 切剧情模式'
      : '当前：剧情模式 → 切自由模式';
    hudPlayModeBtn.classList.toggle('is-free', isFree);
    hudPlayModeBtn.setAttribute('aria-pressed', isFree ? 'true' : 'false');
  }
  syncHudPlayModeBtn();
  hudPlayModeBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
  hudPlayModeBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const nextMode = (engine.getPlayMode ? engine.getPlayMode() : (engine.isEnabled() ? 'story' : 'free')) === 'free'
      ? 'story'
      : 'free';
    if (engine.setPlayMode) engine.setPlayMode(nextMode);
    else engine.setEnabled(nextMode === 'story');
    syncHudPlayModeBtn();
    const st = engine.getState();
    showShortToast(
      nextMode === 'free'
        ? '已切至自由模式：全图零阻断漫游、《边角账》全 8 页开放（剧情进度已保留）'
        : `已切回剧情模式：继续第 ${st.year || 1} 年进度`,
    );
  });
  engine.subscribe(() => {
    syncHudPlayModeBtn();
  });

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
      <div class="fsv-pouch-fx-strip" id="fsv-pouch-fx-strip">
        <div class="fsv-pouch-fx-title">书页词签 · 动效回看（自由模式直接可点）</div>
        <div class="fsv-pouch-fx-row" id="fsv-pouch-fx-row"></div>
      </div>
      <div class="fsv-journal-actions">
        <button type="button" class="fsv-jbtn is-primary" id="fsv-pouch-to-lastpage" hidden>翻开《边角账》最后一页</button>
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
        <div style="font-size:12px;color:${has ? '#4e3a27' : 'rgba(220,206,184,0.52)'};line-height:1.6;">${has ? def.descByYear[yIdx] : '尚未收入布袋'}</div>
        ${has && customNote ? `<div style="margin-top:6px;font-family:var(--font-script,serif);font-size:12.5px;color:#8b3328;">「${customNote}」</div>` : ''}
        ${showLenaLine ? `<div style="margin-top:5px;font-size:11.5px;color:#5a4634;font-style:italic;line-height:1.5;">莉娜：${def.lenaLine}</div>` : ''}
        ${has ? `<button type="button" class="fsv-pouch-unfold-btn" data-mem-id="${def.id}">展开折笺</button>` : ''}
      `;
      if (has) {
        card.querySelector('.fsv-pouch-unfold-btn')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          window.__fsvPaperNote?.open({
            title: def.name,
            kicker: `记忆袋 · ${st.yearConfig?.title || '第一年'}旧笺`,
            body: def.descByYear[yIdx] || '',
            note: customNote || (showLenaLine ? `莉娜：${def.lenaLine}` : ''),
            footer: '轻点纸面可重新揉皱 · 收好回到布袋',
            seed: 41 + def.id.length * 17 + yIdx * 13,
          });
        });
      }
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

    const fxRow = pouchModal.querySelector('#fsv-pouch-fx-row');
    if (fxRow) {
      fxRow.innerHTML = '';
      const isFree = !st.enabled || document.body?.dataset?.playMode === 'free';
      const canTruth = isFree || st.phase === 'truth' || st.phase === 'ending' || (st.year || 1) >= 4;
      const canEnding = isFree || st.phase === 'ending' || (st.year || 1) >= 5;

      const fxButtons = [
        {
          id: 'fsv-fx-btn-retype',
          icon: UI_ICONS.quill,
          label: 'believe → lie（改字）',
          enabled: canTruth,
          title: canTruth ? '重演 believe → lie 纸艺词根保留改字（32 Retype）' : '推进至真相章节或切换自由模式即可观看',
          run: () => window.__fsvWordFade?.play?.('truth_reveal'),
        },
        {
          id: 'fsv-fx-btn-alone',
          icon: UI_ICONS.snow,
          label: 'alone → one（散落）',
          enabled: true,
          title: '重演 alone → one 雪纸微粒散落解体（24 Fall Apart）',
          run: () => window.__fsvWordFade?.play?.('year5_opening'),
        },
        {
          id: 'fsv-fx-btn-friend',
          icon: UI_ICONS.star,
          label: 'friend → end（散落）',
          enabled: true,
          title: '重演 friend → end 告别纸屑散落解体（24 Fall Apart）',
          run: () => window.__fsvWordFade?.play?.('traveler_or_teddy_farewell'),
        },
        {
          id: 'fsv-fx-btn-converge',
          icon: UI_ICONS.book || UI_ICONS.quill,
          label: 'remember → me（合书汇聚）',
          enabled: canEnding,
          title: canEnding ? '重演合书雪粒向书脊中轴汇聚（25 Converge）' : '推进至第 5 年结局或切换自由模式即可观看',
          run: () => window.__fsvWordFade?.play?.('ending_close_book'),
        },
        {
          id: 'fsv-fx-btn-snowpot',
          icon: UI_ICONS.snow,
          label: '雪夜花盆（独立粒子交互）',
          enabled: true,
          title: '进入独立纯粒子交互项目：划雪塑枝、点盆四态变形、拨月换色、长按吹雪与明信片导出',
          run: () => {
            const pot = (typeof window !== 'undefined' && window.__fsvSnowPotFx) ? window.__fsvSnowPotFx : createSnowPotFx();
            if (typeof pot.openInteractive === 'function') pot.openInteractive();
            else pot.open();
          },
        },
        {
          id: 'fsv-fx-btn-starburst',
          icon: UI_ICONS.star,
          label: '星芒炸开（单次）',
          enabled: true,
          title: '播放一次淡金星芒斜升绽放（不循环，真相与合书共用）',
          run: () => window.__fsvStarburstFx?.play?.(),
        },
        {
          id: 'fsv-fx-btn-titlefx',
          icon: UI_ICONS.snow,
          label: '《圣诞书》雪粒聚字',
          enabled: true,
          title: '重播《圣诞书》中文字形微雪粒子汇聚（26 Particles）',
          run: () => window.__fsvTitleParticlesFx?.play?.(),
        },
        {
          id: 'fsv-fx-btn-blurin',
          icon: UI_ICONS.snow,
          label: '莉娜台词柔焦',
          enabled: true,
          title: '体验莉娜台词按句模糊淡入（07 Blur In）',
          run: () => showSubtitle('雪落稳了，这一页的字就会慢慢清晰起来。', { kicker: '莉娜 · 窗边低语', durationMs: 4600 }),
        },
      ];

      for (const item of fxButtons) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = item.id;
        btn.className = 'fsv-jbtn';
        btn.disabled = !item.enabled;
        btn.innerHTML = `${item.icon}<span>${item.label}</span>`;
        btn.title = item.title;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          setPouchOpen(false);
          item.run();
        });
        fxRow.appendChild(btn);
      }
    }

    const lpBtn = pouchModal.querySelector('#fsv-pouch-to-lastpage');
    lpBtn.hidden = !(st.enabled && (st.year >= 5 || st.phase === 'truth' || st.phase === 'ending'));
  }

  let pouchLastTrigger = null;
  function setPouchOpen(open) {
    const next = !!open;
    if (next === pouchOpen) return;
    pouchOpen = next;
    if (next) {
      pouchLastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setJournalOpen(false);
      if (document.pointerLockElement) try { document.exitPointerLock?.(); } catch (_) {}
      renderPouch();
    }
    syncGlobalModalFlag();
    pouchModal.classList.toggle('is-visible', next);
    pouchModal.setAttribute('aria-hidden', next ? 'false' : 'true');
    topPouchBtn?.classList.toggle('is-active', next);
    mobileFabGroup.querySelector('#fsv-fab-pouch')?.classList.toggle('is-active', next);
    if (!next && pouchLastTrigger && document.contains(pouchLastTrigger)) {
      try { pouchLastTrigger.focus({ preventScroll: true }); } catch (_) {}
      pouchLastTrigger = null;
    }
  }

  pouchModal.querySelector('#fsv-pouch-close').addEventListener('click', (e) => { e.stopPropagation(); setPouchOpen(false); });
  pouchModal.addEventListener('click', (e) => { if (e.target === pouchModal) setPouchOpen(false); });
  pouchModal.querySelector('#fsv-pouch-to-lastpage').addEventListener('click', (e) => {
    e.stopPropagation();
    setPouchOpen(false);
    engine.openEndingChoice({ source: 'pouch' });
  });

  // ── 5. 测绘手记 & 怀疑日志面板（实体横向双页摊开测绘本）─────────────────────
  const journalModal = document.createElement('div');
  journalModal.id = 'fsv-story-journal';
  journalModal.className = 'fsv-journal-modal';
  journalModal.setAttribute('role', 'dialog');
  journalModal.setAttribute('aria-modal', 'true');
  journalModal.setAttribute('aria-hidden', 'true');
  journalModal.innerHTML = `
    <div class="fsv-journal-sheet is-book">
      <button type="button" class="fsv-journal-close" id="fsv-journal-close" aria-label="关闭手记">×</button>
      <div class="fsv-book-spread">
        <div class="fsv-book-col fsv-book-left">
          <div class="fsv-journal-kicker" id="fsv-journal-act">圣诞书 · 测绘手记</div>
          <h3 class="fsv-journal-title" id="fsv-journal-title">致一夜后的你</h3>
          <p class="fsv-journal-q" id="fsv-journal-q"></p>
          <div class="fsv-year-block">
            <div class="fsv-year-title" id="fsv-year-label">第一年 · 重逢（林间初雪）</div>
            <div class="fsv-year-goal" id="fsv-year-goal"></div>
            <div class="fsv-year-ledger" id="fsv-year-ledger"></div>
          </div>
          <div class="fsv-wax-stage">
            <button type="button" class="fsv-wax-btn" id="fsv-wax-stamp-btn">
              <span class="fsv-wax-seal-wrap">
                <svg class="fsv-wax-ring" viewBox="0 0 60 60" aria-hidden="true"><circle class="fsv-wax-ring-path" cx="30" cy="30" r="27" pathLength="100" /></svg>
                <img class="fsv-wax-seal-img" src="./assets/ui/wax_seal.webp" alt="" aria-hidden="true" />
              </span>
              <span>
                <span id="fsv-wax-label">按住盖蜡印 · 翻下一年</span>
                <span class="fsv-wax-sub">长按压下红蜡印章，翻往雪谷的下一冬</span>
              </span>
              <span class="fsv-wax-fill" id="fsv-wax-fill"></span>
            </button>
          </div>
          <div class="fsv-mini-heading">随身测绘与验证工具</div>
          <div class="fsv-mini-grid" id="fsv-mini-launchers">
            <button type="button" class="fsv-jbtn" data-mini="survey">${UI_ICONS.compass}<span>黄铜测绘仪</span></button>
            <button type="button" class="fsv-jbtn" data-mini="doll">${UI_ICONS.doll}<span>纸偶回忆漫步</span></button>
            <button type="button" class="fsv-jbtn" data-mini="clock">${UI_ICONS.clock}<span>拆钟看纸齿轮</span></button>
            <button type="button" class="fsv-jbtn" data-mini="music">${UI_ICONS.music}<span>音乐盒补音</span></button>
            <button type="button" class="fsv-jbtn" data-mini="knitting">${UI_ICONS.yarn}<span>帮她织袜</span></button>
            <button type="button" class="fsv-jbtn" data-choice="choice_snow">${UI_ICONS.snow}<span>验雪抉择</span></button>
          </div>
          <div class="fsv-journal-actions">
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
              <button type="button" class="fsv-book-foot-link" id="fsv-btn-toggle-story">故事模式：开</button>
              <button type="button" class="fsv-book-foot-link" id="fsv-btn-toggle-haptics">触感震动：开</button>
              <button type="button" class="fsv-book-foot-link" id="fsv-btn-restart-story">重开这一夜</button>
            </div>
            <button type="button" class="fsv-book-foot-link" id="fsv-btn-open-lastpage" style="color:#8b2b25;font-weight:600;" hidden>翻开最后一页《致一页前的你》 →</button>
          </div>
        </div>
        <div class="fsv-book-col fsv-book-right">
          <div class="fsv-tabs">
            <button type="button" class="fsv-tab is-active" data-tab="doubts">${UI_ICONS.compass}<span>怀疑日志</span></button>
            <button type="button" class="fsv-tab" data-tab="frags">${UI_ICONS.quill}<span>莉娜手记与雪印</span></button>
          </div>
          <div id="fsv-tab-doubts">
            <div class="fsv-doubt-list-scroll" id="fsv-doubt-list"></div>
          </div>
          <div id="fsv-tab-frags" hidden>
            <div class="fsv-snow-marks" id="fsv-snow-marks" aria-label="雪花印记"></div>
            <div class="fsv-frag-list" id="fsv-frag-list"></div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(journalModal);

  let activeTab = 'doubts';
  const phaseOrder = { early: 0, mid: 1, truth_ready: 2, truth: 3, ending: 4 };

  function renderJournal() {
    const st = engine.getState();
    journalModal.querySelector('#fsv-journal-act').textContent = `圣诞书 · ${st.yearConfig?.act || '测绘手记'}`;
    journalModal.querySelector('#fsv-journal-q').textContent = st.enabled
      ? st.question
      : `（当前处于自由模式：零剧情阻断、《边角账》全 8 页开放；你的第 ${st.year || 1} 年剧情进度已保留，随时可切回）`;
    journalModal.querySelector('#fsv-year-label').textContent = st.yearConfig?.title || '第一年';
    journalModal.querySelector('#fsv-year-goal').textContent = st.eliasGoal || '';
    const ledgerEl = journalModal.querySelector('#fsv-year-ledger');
    if (ledgerEl) {
      const ledgerText = st.yearConfig?.marginLedger || '';
      ledgerEl.textContent = ledgerText ? `页脚边角账：${ledgerText}` : '';
      ledgerEl.hidden = !ledgerText;
    }
    const refused = !!(st.enabled && st.year === 2 && st.linaRefusal?.active);
    const waxBtnEl = journalModal.querySelector('#fsv-wax-stamp-btn');
    const waxSubEl = waxBtnEl?.querySelector('.fsv-wax-sub');
    if (waxBtnEl) {
      waxBtnEl.classList.toggle('is-refused', refused);
      waxBtnEl.setAttribute('aria-disabled', refused ? 'true' : 'false');
    }
    journalModal.querySelector('#fsv-wax-label').textContent = refused
      ? '她先走开了 · 暂不能翻到下一年'
      : st.year < 5
        ? `按住盖蜡印 · 翻至第 ${st.year + 1} 年`
        : '翻开《边角账》最后一页《致一页前的你》';
    if (waxSubEl) {
      waxSubEl.textContent = refused
        ? '回壁炉边把几双袜子理整齐，或添柴把火调暖，再听她开口'
        : '长按压下红蜡印章，翻往雪谷的下一冬';
    }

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
              ? `<button type="button" class="fsv-cross-link" data-cross="${d.id}">划掉</button>`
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

    journalModal.querySelector('#fsv-btn-toggle-story').textContent = st.enabled
      ? '当前：剧情模式 → 切自由模式'
      : '当前：自由模式 → 切剧情模式';
    journalModal.querySelector('#fsv-btn-toggle-haptics').textContent = st.hapticsEnabled ? '触感震动：开' : '触感震动：关';
    journalModal.querySelector('#fsv-btn-open-lastpage').hidden = !(st.enabled && (st.phase === 'truth' || st.phase === 'ending'));
  }

  let journalLastTrigger = null;
  function setJournalOpen(open) {
    const next = !!open;
    if (next === journalOpen) return;
    journalOpen = next;
    if (next) {
      journalLastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPouchOpen(false);
      if (document.pointerLockElement) try { document.exitPointerLock?.(); } catch (_) {}
      renderJournal();
    }
    syncGlobalModalFlag();
    journalModal.classList.toggle('is-visible', next);
    journalModal.setAttribute('aria-hidden', next ? 'false' : 'true');
    topJournalBtn?.classList.toggle('is-active', next);
    mobileFabGroup.querySelector('#fsv-fab-journal')?.classList.toggle('is-active', next);
    if (!next && journalLastTrigger && document.contains(journalLastTrigger)) {
      try { journalLastTrigger.focus({ preventScroll: true }); } catch (_) {}
      journalLastTrigger = null;
    }
  }

  // 去弹性纸艺微粒子（6–8 枚纯 CSS 蜡屑/雪屑，仅 transform+opacity，零 mojs，尊重 reduced-motion）
  function spawnPaperBurst(anchorEl) {
    if (!anchorEl) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = anchorEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const host = document.createElement('div');
    host.className = 'fsv-fleck-burst';
    host.style.left = `${cx}px`;
    host.style.top = `${cy}px`;
    const vectors = [
      [-24, -18, -32, false],
      [22, -20, 28, true],
      [-16, -28, -46, true],
      [14, -26, 42, false],
      [-28, 6, -22, true],
      [26, 8, 30, false],
      [0, -30, 18, false],
    ];
    for (const [fx, fy, fr, isSnow] of vectors) {
      const f = document.createElement('span');
      f.className = isSnow ? 'fsv-fleck is-snow' : 'fsv-fleck';
      f.style.setProperty('--fx', `${fx}px`);
      f.style.setProperty('--fy', `${fy}px`);
      f.style.setProperty('--fr', `${fr}deg`);
      host.appendChild(f);
    }
    document.body.appendChild(host);
    setTimeout(() => host.remove(), 480);
  }
  window.__fsvPaperBurst = spawnPaperBurst;

  // 按住 0.55s 盖下蜡印翻页（仪式感 + 点击也可触发）
  const waxBtn = journalModal.querySelector('#fsv-wax-stamp-btn');
  const waxFill = journalModal.querySelector('#fsv-wax-fill');
  let waxHoldTimer = null;
  let waxStartAt = 0;
  function cancelWaxHold() {
    if (waxHoldTimer) { clearInterval(waxHoldTimer); waxHoldTimer = null; }
    if (waxFill) waxFill.style.width = '0%';
    waxBtn?.classList.remove('is-stamping');
  }
  waxBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const curSt = engine.getState();
    if (curSt.year === 2 && curSt.linaRefusal?.active) {
      showShortToast('她走开了。先把壁炉边那几双袜子理整齐，或者把火调暖一点吧。');
      return;
    }
    waxStartAt = performance.now();
    cancelWaxHold();
    waxBtn.classList.add('is-stamping');
    spawnPaperBurst(waxBtn.querySelector('.fsv-wax-seal-wrap') || waxBtn);
    waxHoldTimer = setInterval(() => {
      const pct = Math.min(100, ((performance.now() - waxStartAt) / 520) * 100);
      waxFill.style.width = `${pct}%`;
      if (pct >= 100) {
        spawnPaperBurst(waxBtn.querySelector('.fsv-wax-seal-wrap') || waxBtn);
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
      const doubtsPane = journalModal.querySelector('#fsv-tab-doubts');
      const fragsPane = journalModal.querySelector('#fsv-tab-frags');
      doubtsPane.hidden = activeTab !== 'doubts';
      fragsPane.hidden = activeTab !== 'frags';
      const activePane = activeTab === 'doubts' ? doubtsPane : fragsPane;
      activePane.classList.remove('fsv-panel-reveal');
      void activePane.offsetWidth;
      activePane.classList.add('fsv-panel-reveal');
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
    const nextMode = (engine.getPlayMode ? engine.getPlayMode() : (engine.isEnabled() ? 'story' : 'free')) === 'free'
      ? 'story'
      : 'free';
    if (engine.setPlayMode) engine.setPlayMode(nextMode);
    else engine.setEnabled(nextMode === 'story');
    renderJournal();
    syncHudPlayModeBtn();
    const st = engine.getState();
    showShortToast(
      nextMode === 'free'
        ? '已切至自由模式：《边角账》全 8 页开放（剧情进度已保留）'
        : `已切回剧情模式：恢复第 ${st.year || 1} 年进度`,
    );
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
      else if (document.body.classList.contains('fsv-hud-tools-open')) { e.preventDefault(); setHudToolsOpen(false); }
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
    showCustomChoice: (opts) => minigames.openCustomChoice(opts),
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
