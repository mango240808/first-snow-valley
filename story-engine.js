import {
  STORY_KEY_POINTS,
  STORY_OPENINGS,
  STORY_TEXTS,
  ELIAS_QUESTIONS,
  TEDDY_STORY_DIALOG,
  TRUTH_SEQUENCE,
  ENDING_DATA,
  PAPERCRAFT_STORY,
  LENA_JOURNAL_FRAGMENTS,
} from './story-data.js';

/**
 * 《书里的人》核心状态机引擎
 * - 单一事实源：主窗口持有唯一 StoryState，跨 iframe（纸艺书 srcdoc / 水晶球）走双向 postMessage 协议
 * - 微信/移动端防杀后台：自动持久化 fsv_story_state_v1 与 fsv_story_ending，容错降级
 * - 零侵入降级：关闭故事模式或未命中 id 时静默回退原系统默认文案
 */

const STATE_STORAGE_KEY = 'fsv_story_state_v1';
const ENDING_STORAGE_KEY = 'fsv_story_ending';
const KEY_POINT_SET = new Set(STORY_KEY_POINTS);

function safeGetStorage(key) {
  try {
    return window.localStorage?.getItem(key) || null;
  } catch (_) {
    return null;
  }
}

function safeSetStorage(key, val) {
  try {
    if (val === null || val === undefined) window.localStorage?.removeItem(key);
    else window.localStorage?.setItem(key, val);
  } catch (_) {}
}

function createFreshState(enabled = true) {
  return {
    explored: {},
    exploredCount: 0,
    waxSeals: 0,
    phase: 'early', // 'early' | 'mid' | 'truth_ready' | 'truth' | 'ending'
    endingChoice: null, // 'close_book' | 'turn_page' | null
    interactCounts: {},
    truthPlayed: false,
    enabled,
  };
}

export function createStoryEngine(hooks = {}) {
  const listeners = new Set();
  const iframeTargets = new Set(); // 已注册的 iframe 元素引用

  let envHooks = {
    showShortToast: null,
    showSubtitle: null,
    showSequenceCard: null,
    showEndingChoice: null,
    onSnowReverse: null,
    onSetSnowMode: null,
    onSetPhase: null,
    onAuroraBoost: null,
    onClockChime: null,
    onOpeningDone: null,
    onPapercraftFinale: null,
    ...hooks,
  };

  let priorEnding = safeGetStorage(ENDING_STORAGE_KEY);
  if (priorEnding !== 'close_book' && priorEnding !== 'turn_page') priorEnding = null;

  let state = createFreshState(true);
  let secondRun = false;
  let openingShown = false;
  let pendingTruthAfterClose = false;
  let lastSavedSnowMode = 'fine';

  // 从 localStorage 恢复（若上一轮已达成结局，则重置探索进度开启二周目，保留 priorEnding）
  (() => {
    const raw = safeGetStorage(STATE_STORAGE_KEY);
    if (!raw) {
      if (priorEnding) secondRun = true;
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      const enabled = parsed.enabled !== false;
      if (parsed.phase === 'ending' && (parsed.endingChoice === 'close_book' || parsed.endingChoice === 'turn_page')) {
        priorEnding = parsed.endingChoice;
        safeSetStorage(ENDING_STORAGE_KEY, priorEnding);
        state = createFreshState(enabled);
        secondRun = true;
        saveState();
        return;
      }
      state = {
        ...createFreshState(enabled),
        explored: parsed.explored && typeof parsed.explored === 'object' ? parsed.explored : {},
        waxSeals: Math.max(0, Math.min(5, Number(parsed.waxSeals) || 0)),
        interactCounts: parsed.interactCounts && typeof parsed.interactCounts === 'object' ? parsed.interactCounts : {},
        truthPlayed: !!parsed.truthPlayed,
        endingChoice: parsed.endingChoice === 'close_book' || parsed.endingChoice === 'turn_page' ? parsed.endingChoice : null,
      };
      state.exploredCount = Object.keys(state.explored).filter((k) => state.explored[k] && KEY_POINT_SET.has(k)).length;
      if (parsed.phase && ['early', 'mid', 'truth_ready', 'truth', 'ending'].includes(parsed.phase)) {
        state.phase = parsed.phase;
      }
      recomputePhase();
      if (priorEnding && state.exploredCount === 0 && state.phase === 'early') {
        secondRun = true;
      }
    } catch (_) {
      state = createFreshState(true);
    }
  })();

  function saveState() {
    safeSetStorage(STATE_STORAGE_KEY, JSON.stringify(state));
  }

  function getSnapshot() {
    return {
      ...state,
      explored: { ...state.explored },
      interactCounts: { ...state.interactCounts },
      priorEnding,
      secondRun,
      question: getCurrentQuestion(),
    };
  }

  function getCurrentQuestion() {
    if (state.phase === 'ending') {
      return state.endingChoice === 'close_book' ? ELIAS_QUESTIONS.ending_close : ELIAS_QUESTIONS.ending_turn;
    }
    return ELIAS_QUESTIONS[state.phase] || ELIAS_QUESTIONS.early;
  }

  function emitChange(reason = 'update') {
    const snap = getSnapshot();
    for (const fn of listeners) {
      try { fn(snap, reason); } catch (_) {}
    }
    broadcastToIframes();
  }

  function broadcastToIframes() {
    const payload = {
      type: 'fsv-story-state',
      state: {
        phase: state.phase,
        exploredCount: state.exploredCount,
        waxSeals: state.waxSeals,
        truthPlayed: state.truthPlayed,
        endingChoice: state.endingChoice,
        enabled: state.enabled,
      },
    };
    for (const el of iframeTargets) {
      try { el?.contentWindow?.postMessage(payload, '*'); } catch (_) {}
    }
  }

  function registerIframe(iframeEl) {
    if (!iframeEl) return;
    iframeTargets.add(iframeEl);
    broadcastToIframes();
  }

  function recomputePhase() {
    if (state.endingChoice) {
      state.phase = 'ending';
      return;
    }
    if (state.truthPlayed) {
      state.phase = 'truth';
      return;
    }
    if (state.exploredCount >= 8 || state.waxSeals >= 3) {
      state.phase = 'truth_ready';
    } else if (state.exploredCount >= 4) {
      state.phase = 'mid';
    } else {
      state.phase = 'early';
    }
  }

  function markKeyPoint(keyId) {
    if (!keyId || !KEY_POINT_SET.has(keyId)) return false;
    if (state.explored[keyId]) return false;
    state.explored[keyId] = true;
    state.exploredCount = Object.keys(state.explored).filter((k) => state.explored[k] && KEY_POINT_SET.has(k)).length;
    const prevPhase = state.phase;
    recomputePhase();
    saveState();
    emitChange(prevPhase !== state.phase ? 'phase' : 'explore');
    return true;
  }

  function resolveText(id, { countIncrement = true } = {}) {
    const rec = STORY_TEXTS[id];
    if (!rec) return null;
    if (countIncrement) {
      state.interactCounts[id] = (state.interactCounts[id] || 0) + 1;
      saveState();
    }
    const cnt = state.interactCounts[id] || 1;
    const isAfterTruth = state.phase === 'truth' || state.phase === 'ending';

    if (isAfterTruth && rec.afterTruth) return { text: rec.afterTruth, surface: rec.surface, isAfterTruth: true };
    if (state.phase === 'truth_ready' && rec.truthReady) return { text: rec.truthReady, surface: rec.surface, isTruthReady: true };
    if (cnt === 1 && rec.first) return { text: rec.first, surface: rec.surface };
    if (cnt === 2 && rec.repeat2) return { text: rec.repeat2, surface: rec.surface };
    if (rec.repeat3) return { text: rec.repeat3, surface: rec.surface };
    return { text: rec.repeat2 || rec.first || rec.afterTruth || '', surface: rec.surface };
  }

  /**
   * 互动点统一触发入口
   * @param {string} id STORY_TEXTS 中的 id
   * @param {object} opts { keyPoint?, fallback?, prefix?, suffix?, silent?, forceCard? }
   * @returns {string|null} 最终展示的剧情文本（关闭故事模式或无配置时返回 fallback）
   */
  function trigger(id, opts = {}) {
    const { keyPoint = null, fallback = null, silent = false, forceCard = false } = opts;
    if (!state.enabled) {
      if (!silent && fallback && envHooks.showShortToast) envHooks.showShortToast(fallback);
      return fallback;
    }

    // 映射自动关键点
    const autoKey = keyPoint || inferKeyPoint(id);
    if (autoKey) markKeyPoint(autoKey);

    const res = resolveText(id, { countIncrement: true });
    const text = res?.text || fallback;
    if (!text) return null;

    if (!silent) {
      presentLine(text, { surface: forceCard ? 'card' : (res?.surface || 'toast') });
    }
    return text;
  }

  function inferKeyPoint(id) {
    if (!id) return null;
    if (KEY_POINT_SET.has(id)) return id;
    if (id.startsWith('wish_')) return 'wish_lantern';
    if (id.startsWith('star_tree')) return 'star_tree';
    if (id.startsWith('mailbox')) return 'mailbox';
    if (id.startsWith('snowman')) return 'snowman';
    if (id.startsWith('fireplace')) return 'fireplace';
    if (id.startsWith('window')) return 'window';
    if (id.startsWith('papercraft')) return 'papercraft_any';
    return null;
  }

  function presentLine(text, { surface = 'toast', title = null, kicker = null } = {}) {
    if (!text) return;
    const cleanLen = text.replace(/\s+/g, '').length;
    if (surface === 'card' && envHooks.showSequenceCard) {
      envHooks.showSequenceCard({
        kicker: kicker || '初雪山谷',
        title: title || '',
        pages: text.split(/\n{2,}/).filter(Boolean),
      });
      return;
    }
    // 遵循两级展示原则：<= 28 字走动态短 Toast，> 28 字或含换行走底部电影字幕条
    if (cleanLen <= 28 && !text.includes('\n')) {
      if (envHooks.showShortToast) envHooks.showShortToast(text);
    } else if (envHooks.showSubtitle) {
      envHooks.showSubtitle(text);
    } else if (envHooks.showShortToast) {
      envHooks.showShortToast(text);
    }
  }

  /** 触发开场白（Loader 退场 1.2s 后调用，纯字幕不锁交互） */
  function triggerOpening() {
    if (openingShown || !state.enabled) return;
    openingShown = true;
    const openingKey = secondRun && priorEnding ? priorEnding : 'first';
    const data = STORY_OPENINGS[openingKey] || STORY_OPENINGS.first;
    if (envHooks.showSubtitle) {
      envHooks.showSubtitle(data.lines.join('\n'), { durationMs: 7800, kicker: data.title, allowClickAdvance: true });
    }
    envHooks.onOpeningDone?.(openingKey);
  }

  /** 水晶球摇动入口（支持主场景木屋原地轻摇 + 独立水晶球页 postMessage） */
  function triggerCrystalBallShake({ fromIframe = false } = {}) {
    if (!state.enabled) return { triggeredTruth: false, text: null };
    if (state.phase === 'truth_ready' && !state.truthPlayed) {
      const lead = resolveText('crystal_ball', { countIncrement: true })?.text || '';
      if (fromIframe) {
        // 先关闭独立水晶球或直接在主层弹出真相序列
        triggerTruthReveal({ source: 'crystal_ball', leadText: lead });
      } else {
        triggerTruthReveal({ source: 'crystal_ball', leadText: lead });
      }
      return { triggeredTruth: true, text: lead };
    }
    const text = trigger('crystal_ball', { silent: fromIframe });
    return { triggeredTruth: false, text };
  }

  /** 更新蜡印数（由纸艺书 postMessage 上报） */
  function updateWaxSeals(count, { onAfterTruth = null } = {}) {
    const next = Math.max(0, Math.min(5, Number(count) || 0));
    markKeyPoint('papercraft_any');
    if (next > state.waxSeals) {
      state.waxSeals = next;
      recomputePhase();
      saveState();
      emitChange('wax');
    }
    if (state.enabled && next >= 5 && !state.truthPlayed) {
      triggerTruthReveal({ source: 'wax_seals', onComplete: onAfterTruth });
      return { triggeredTruth: true };
    }
    return { triggeredTruth: false };
  }

  /** 真相揭晓序列（只播放一次） */
  function triggerTruthReveal({ source = 'unknown', leadText = null, onComplete = null } = {}) {
    if (!state.enabled || state.truthPlayed) {
      onComplete?.();
      return false;
    }
    state.truthPlayed = true;
    state.phase = 'truth';
    saveState();
    emitChange('truth');

    // 零资源视听演出：雪花短暂逆升 3s + 极光微亮 + 摆钟低音余响
    envHooks.onSnowReverse?.(3.2);
    envHooks.onAuroraBoost?.(4.5);
    envHooks.onClockChime?.();

    const pages = leadText ? [leadText, ...TRUTH_SEQUENCE.pages] : TRUTH_SEQUENCE.pages.slice();
    if (envHooks.showSequenceCard) {
      envHooks.showSequenceCard({
        kicker: TRUTH_SEQUENCE.kicker,
        title: TRUTH_SEQUENCE.title,
        pages,
        variant: 'truth',
        onComplete: () => {
          // 告知玩家晨曦已解锁并可前往泰迪或纸艺最后一页做选择
          envHooks.onPapercraftFinale?.(source);
          onComplete?.();
        },
      });
    } else {
      onComplete?.();
    }
    return true;
  }

  /** 打开双结局空白压痕页选择层 */
  function openEndingChoice({ source = 'teddy' } = {}) {
    if (!state.enabled) return false;
    if (state.phase !== 'truth' && state.phase !== 'ending') return false;
    if (envHooks.showEndingChoice) {
      envHooks.showEndingChoice({
        data: ENDING_DATA,
        currentChoice: state.endingChoice,
        source,
        onChoose: (choice) => applyEndingChoice(choice),
      });
      return true;
    }
    return false;
  }

  /** 执行玩家结局选择：close_book | turn_page */
  function applyEndingChoice(choice) {
    if (choice !== 'close_book' && choice !== 'turn_page') return;
    state.endingChoice = choice;
    state.phase = 'ending';
    priorEnding = choice;
    safeSetStorage(ENDING_STORAGE_KEY, choice);
    saveState();
    emitChange('ending');

    const cfg = ENDING_DATA.choices[choice];
    if (choice === 'close_book') {
      // 合上书：降雪渐停 + 摆钟走至 12:00 敲钟 + 柔和切到晨曦
      envHooks.onSetSnowMode?.('stopped', { silent: true });
      envHooks.onClockChime?.();
      envHooks.onSetPhase?.(1, { silent: true }); // 1 = dawn 晨曦
    } else {
      // 再翻一页：恢复原降雪，时钟留在 11:47
      envHooks.onSetSnowMode?.(lastSavedSnowMode || 'fine', { silent: true });
    }

    if (envHooks.showSequenceCard && cfg) {
      envHooks.showSequenceCard({
        kicker: choice === 'close_book' ? '结局一 · 合上书' : '结局二 · 再翻一页',
        title: cfg.title,
        pages: cfg.pages,
        signature: cfg.signature || null,
        variant: choice === 'close_book' ? 'ending-close' : 'ending-turn',
      });
    }
  }

  /** 获取当前阶段泰迪应显示的问候与选项 */
  function getTeddyDialogData() {
    if (!state.enabled) return null;
    const ph = state.phase;
    const greetingKey = ph === 'ending'
      ? (state.endingChoice === 'close_book' ? 'ending_close' : 'ending_turn')
      : ph;
    const greeting = TEDDY_STORY_DIALOG.greetings[greetingKey] || TEDDY_STORY_DIALOG.greetings.early;
    const options = TEDDY_STORY_DIALOG.options
      .filter((o) => o.phases.includes(ph))
      .map((o) => {
        let reply = o.reply;
        if (o.id === 'valley') {
          reply = ph === 'early' ? o.replyEarly : o.replyMid;
        }
        return { ...o, reply };
      });
    return { greeting, options, phase: ph, question: getCurrentQuestion() };
  }

  /** 合上纸艺立体书返回木屋时触发 */
  function onPapercraftClosed() {
    if (!state.enabled) return;
    if (pendingTruthAfterClose && !state.truthPlayed) {
      pendingTruthAfterClose = false;
      triggerTruthReveal({ source: 'wax_seals' });
      return;
    }
    if (state.phase === 'truth' && !state.interactCounts['papercraft_close_shown']) {
      state.interactCounts['papercraft_close_shown'] = 1;
      saveState();
      presentLine(STORY_TEXTS.papercraft_close.afterTruth, { surface: 'card', kicker: '回到木屋', title: '书里的人' });
    }
  }

  /** 切换故事模式 / 自由漫游 */
  function setEnabled(flag) {
    state.enabled = !!flag;
    saveState();
    emitChange('toggle');
  }

  /** 一键重开一夜（开启二周目，保留结局标记） */
  function restartNight({ keepEnding = true } = {}) {
    if (!keepEnding) {
      priorEnding = null;
      safeSetStorage(ENDING_STORAGE_KEY, null);
    } else if (state.endingChoice) {
      priorEnding = state.endingChoice;
      safeSetStorage(ENDING_STORAGE_KEY, priorEnding);
    }
    const wasEnabled = state.enabled;
    state = createFreshState(wasEnabled);
    secondRun = !!priorEnding;
    openingShown = false;
    saveState();
    emitChange('restart');
    // 回到雪夜与细雪氛围
    envHooks.onSetPhase?.(0, { silent: true });
    envHooks.onSetSnowMode?.('fine', { silent: true });
    triggerOpening();
  }

  function rememberSnowMode(mode) {
    if (mode && mode !== 'stopped') lastSavedSnowMode = mode;
  }

  /** 监听来自纸艺书 / 水晶球 iframe 的双向 postMessage */
  function handleWindowMessage(ev) {
    const d = ev?.data;
    if (!d || typeof d !== 'object') return;

    if (d.type === 'fsv-story-hello') {
      broadcastToIframes();
      return;
    }
    if (d.type === 'fsv-story-papercraft-visit') {
      markKeyPoint('papercraft_any');
      return;
    }
    if (d.type === 'fsv-story-wax-seals') {
      const res = updateWaxSeals(d.count);
      if (res.triggeredTruth) {
        // 通知纸艺书先暂缓极光大秀文字抢戏，待真相卡片结束后放行
        for (const el of iframeTargets) {
          try { el?.contentWindow?.postMessage({ type: 'fsv-story-truth-active', active: true }, '*'); } catch (_) {}
        }
      }
      return;
    }
    if (d.type === 'fsv-story-open-ending') {
      openEndingChoice({ source: d.source || 'papercraft' });
      return;
    }
    if (d.type === 'fsv-story-crystal-shake') {
      const res = triggerCrystalBallShake({ fromIframe: true });
      try {
        ev.source?.postMessage({
          type: 'fsv-story-crystal-reply',
          triggeredTruth: res.triggeredTruth,
          text: res.text,
          phase: state.phase,
        }, '*');
      } catch (_) {}
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('message', handleWindowMessage);
  }

  /** 时钟显示态给 fireplace.js 与 HUD 用 */
  function getClockDirective() {
    if (!state.enabled) return { locked: false };
    if (state.phase === 'ending' && state.endingChoice === 'close_book') {
      return { locked: true, hours: 12, minutes: 0, seconds: 0, jitter: false, label: '00:00' };
    }
    if (state.phase === 'truth') {
      // 秒针动了一格：11:48
      return { locked: true, hours: 11, minutes: 48, seconds: 5, jitter: false, label: '23:48' };
    }
    // 真相前或再翻一页：停在 11:47，秒针原地轻轻抖
    return { locked: true, hours: 11, minutes: 47, seconds: 0, jitter: true, label: '23:47' };
  }

  return {
    getState: getSnapshot,
    setHooks: (next) => { envHooks = { ...envHooks, ...next }; },
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    registerIframe,
    markKeyPoint,
    trigger,
    presentLine,
    triggerOpening,
    triggerCrystalBallShake,
    updateWaxSeals,
    triggerTruthReveal,
    openEndingChoice,
    applyEndingChoice,
    getTeddyDialogData,
    onPapercraftClosed,
    setEnabled,
    restartNight,
    rememberSnowMode,
    getClockDirective,
    getJournalFragments: () => LENA_JOURNAL_FRAGMENTS,
    getPapercraftStory: () => PAPERCRAFT_STORY,
    isEnabled: () => !!state.enabled,
    KEY_POINTS: STORY_KEY_POINTS,
  };
}
