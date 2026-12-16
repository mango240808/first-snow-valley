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
  LAST_PAGE_SCRIPT,
} from './story-data.js?v=20261216c';
import {
  STORY_YEARS,
  ATTITUDE_META,
  DOUBT_ENTRIES,
  MEMORY_ARTIFACTS,
  WORKSHOP_GIFTS,
  BRIDGE_FAILURES,
  KEY_CHOICES,
  ENDING_VARIANTS,
  getAskLenaResponse,
} from './story-immersion-data.js?v=20261216c';

/**
 * 《书里的人》核心状态机引擎（沉浸感升级版：五年循环 + 隐藏关系 + 记忆袋 + 怀疑日志 + 6 结局变体）
 * - 单一事实源：主窗口持有唯一 StoryState，跨 iframe（纸艺书 srcdoc / 水晶球）走双向 postMessage 协议
 * - 微信/移动端防杀后台：自动持久化 fsv_story_state_v1 与 fsv_story_ending，容错降级
 * - 零侵入降级：关闭故事模式或未命中 id 时静默回退原系统默认文案
 */

const STATE_STORAGE_KEY = 'fsv_story_state_v1';
const ENDING_STORAGE_KEY = 'fsv_story_ending';
const KEY_POINT_SET = new Set(STORY_KEY_POINTS);
const DOUBT_SET = new Set(DOUBT_ENTRIES.map((d) => d.id));
const MEMORY_SET = new Set(MEMORY_ARTIFACTS.map((m) => m.id));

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
    year: 1, // 1..5 五年循环
    phase: 'early', // 'early' | 'mid' | 'truth_ready' | 'truth' | 'ending'
    endingChoice: null, // 'close_book' | 'turn_page' | null
    endingVariant: null, // 'peace' | 'trust' | 'obsession' | null
    interactCounts: {},
    truthPlayed: false,
    enabled,
    // 沉浸升级版扩展状态（全部轻量持久化）
    attitudes: { probe: 0, comfort: 0, joke: 0, silence: 0 },
    relations: { trust: 0, peace: 0, obsession: 0 }, // 隐藏关系值，不直接显示数字
    doubts: {}, // { [doubtId]: 'found' | 'crossed' }
    memories: ['snowball_confetti'], // 记忆袋已收录物件（开局自带手心不化的雪）
    memoryTexts: { wish_tag: '雪还没停', postcard: '信到了就好' },
    choices: {}, // 5 个关键抉择记录
    workshopGift: null, // 'star' | 'horse' | 'flake'
    lanternHeld: false,
    bridgeFailCount: 0,
    assemblyPlaced: [], // 组装台已摆放的记忆物件 { id, x, y }
    signatureDataUrl: null,
    askLenaDone: false,
    hapticsEnabled: true,
    minigamesDone: {}, // survey / doll_walk / clock_gears / music_note / knitting
  };
}

export function createStoryEngine(hooks = {}) {
  const listeners = new Set();
  const iframeTargets = new Set();

  let envHooks = {
    showShortToast: null,
    showSubtitle: null,
    showSequenceCard: null,
    showEndingChoice: null,
    showKeyChoice: null,
    onSnowReverse: null,
    onSetSnowMode: null,
    onSetPhase: null,
    onAuroraBoost: null,
    onClockChime: null,
    onOpeningDone: null,
    onPapercraftFinale: null,
    onYearChanged: null,
    onTruthVisuals: null,
    onBridgeFailVisual: null,
    onRidgeCrease: null,
    onEliasHandFlash: null,
    onLinaHandCue: null,
    onOuterRoomEpilogue: null,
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
        // 二周目保留记忆袋里玩家自定义的愿望/明信片文本与工坊礼物
        if (parsed.memoryTexts) state.memoryTexts = { ...state.memoryTexts, ...parsed.memoryTexts };
        if (parsed.workshopGift) state.workshopGift = parsed.workshopGift;
        secondRun = true;
        saveState();
        return;
      }
      state = {
        ...createFreshState(enabled),
        ...parsed,
        explored: parsed.explored && typeof parsed.explored === 'object' ? parsed.explored : {},
        waxSeals: Math.max(0, Math.min(5, Number(parsed.waxSeals) || 0)),
        year: Math.max(1, Math.min(5, Number(parsed.year) || 1)),
        interactCounts: parsed.interactCounts && typeof parsed.interactCounts === 'object' ? parsed.interactCounts : {},
        attitudes: { probe: 0, comfort: 0, joke: 0, silence: 0, ...(parsed.attitudes || {}) },
        relations: { trust: 0, peace: 0, obsession: 0, ...(parsed.relations || {}) },
        doubts: parsed.doubts && typeof parsed.doubts === 'object' ? parsed.doubts : {},
        memories: Array.isArray(parsed.memories) && parsed.memories.length ? parsed.memories : ['snowball_confetti'],
        memoryTexts: { wish_tag: '雪还没停', postcard: '信到了就好', ...(parsed.memoryTexts || {}) },
        choices: parsed.choices && typeof parsed.choices === 'object' ? parsed.choices : {},
        assemblyPlaced: Array.isArray(parsed.assemblyPlaced) ? parsed.assemblyPlaced : [],
        minigamesDone: parsed.minigamesDone && typeof parsed.minigamesDone === 'object' ? parsed.minigamesDone : {},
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

  function vibrateSoft(ms = 14) {
    if (!state.hapticsEnabled) return;
    try { navigator.vibrate?.(ms); } catch (_) {}
  }

  function getYearConfig(y = state.year) {
    return STORY_YEARS[Math.max(1, Math.min(5, y))] || STORY_YEARS[1];
  }

  function getCurrentQuestion() {
    if (state.phase === 'ending') {
      return state.endingChoice === 'close_book' ? ELIAS_QUESTIONS.ending_close : ELIAS_QUESTIONS.ending_turn;
    }
    return ELIAS_QUESTIONS[state.phase] || ELIAS_QUESTIONS.early;
  }

  function getSnapshot() {
    const yCfg = getYearConfig(state.year);
    return {
      ...state,
      explored: { ...state.explored },
      interactCounts: { ...state.interactCounts },
      attitudes: { ...state.attitudes },
      relations: { ...state.relations },
      doubts: { ...state.doubts },
      memories: state.memories.slice(),
      memoryTexts: { ...state.memoryTexts },
      choices: { ...state.choices },
      assemblyPlaced: state.assemblyPlaced.slice(),
      minigamesDone: { ...state.minigamesDone },
      priorEnding,
      secondRun,
      yearConfig: yCfg,
      eliasGoal: state.phase === 'ending'
        ? (state.endingChoice === 'close_book'
          ? '晨曦越过木桥，时钟停在 12:00。回头也是路，你想再走走也可以。'
          : '翻页风暴落定，时钟仍停在 23:47，桥头空钩旁多了一盏新灯。')
        : yCfg.eliasGoal,
      question: getCurrentQuestion(),
    };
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
        year: state.year,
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
    if (state.exploredCount >= 8 || state.waxSeals >= 3 || state.year >= 4) {
      state.phase = 'truth_ready';
    } else if (state.exploredCount >= 4 || state.year >= 2) {
      state.phase = 'mid';
    } else {
      state.phase = 'early';
    }
  }

  /** 盖蜡印翻页推进年份（1 -> 2 -> 3 -> 4 -> 5） */
  function advanceYear({ silent = false } = {}) {
    if (!state.enabled) return state.year;
    if (state.year >= 5) {
      if (!state.truthPlayed) triggerTruthReveal({ source: 'year_5' });
      else openEndingChoice({ source: 'year_5' });
      return state.year;
    }
    state.year = Math.min(5, state.year + 1);
    recomputePhase();
    saveState();
    vibrateSoft(22);
    envHooks.onYearChanged?.(state.year, getYearConfig(state.year));
    emitChange('year');

    const yCfg = getYearConfig(state.year);
    if (!silent) {
      presentLine(`${yCfg.title}\n${yCfg.pageTurnNote}`, { surface: 'toast' });
    }
    // 第 4 年自动提示莉娜之手扶正圣诞树（随后交叉淡入年迈微颤）；第 5 年由 onYearChanged 触发缓入微颤
    if (state.year === 4) {
      envHooks.onLinaHandCue?.('lina_hand_straighten_tree', 5.8, { followWithIdle: true });
    }
    return state.year;
  }

  function addDoubt(doubtId, { silent = false } = {}) {
    if (!DOUBT_SET.has(doubtId)) return false;
    if (state.doubts[doubtId]) return false;
    state.doubts[doubtId] = 'found';
    saveState();
    emitChange('doubt');
    if (!silent && state.enabled) {
      const d = DOUBT_ENTRIES.find((x) => x.id === doubtId);
      if (d) presentLine(`测绘笔记新记一笔：${d.title}`, { surface: 'toast' });
    }
    return true;
  }

  function crossOutDoubt(doubtId) {
    if (!DOUBT_SET.has(doubtId)) return false;
    state.doubts[doubtId] = 'crossed';
    saveState();
    vibrateSoft(10);
    emitChange('doubt');
    return true;
  }

  function collectMemory(memId, customText = null) {
    if (!MEMORY_SET.has(memId)) return false;
    let changed = false;
    if (!state.memories.includes(memId)) {
      state.memories.push(memId);
      changed = true;
    }
    if (typeof customText === 'string' && customText.trim()) {
      state.memoryTexts[memId] = customText.trim().slice(0, 64);
      changed = true;
    }
    if (changed) {
      saveState();
      emitChange('memory');
    }
    return changed;
  }

  function recordAttitude(attId, deltaOverride = null) {
    const meta = ATTITUDE_META[attId];
    if (meta) {
      state.attitudes[attId] = (state.attitudes[attId] || 0) + 1;
      state.relations[meta.relation] = (state.relations[meta.relation] || 0) + 1;
    }
    if (deltaOverride && typeof deltaOverride === 'object') {
      for (const [k, v] of Object.entries(deltaOverride)) {
        if (k in state.relations) state.relations[k] += Number(v) || 0;
      }
    }
    saveState();
    emitChange('attitude');
  }

  function recordChoice(choiceId, optId, { attitude = null, delta = null, triggersTruth = false } = {}) {
    state.choices[choiceId] = optId;
    recordAttitude(attitude, delta);
    saveState();
    emitChange('choice');
    if (triggersTruth && !state.truthPlayed) {
      triggerTruthReveal({ source: choiceId });
    }
  }

  function setWorkshopGift(giftId) {
    if (!WORKSHOP_GIFTS.some((g) => g.id === giftId)) return false;
    state.workshopGift = giftId;
    saveState();
    emitChange('gift');
    return true;
  }

  function toggleLantern(force = null) {
    const next = typeof force === 'boolean' ? force : !state.lanternHeld;
    state.lanternHeld = next;
    saveState();
    if (next) {
      addDoubt('lantern_paper_grain', { silent: true });
      envHooks.onEliasHandFlash?.(2.0);
    }
    emitChange('lantern');
    return next;
  }

  function markMinigameDone(id) {
    state.minigamesDone[id] = true;
    saveState();
    emitChange('minigame');
  }

  /** 三种过桥失败触发（翘角颤动 / 纸屑粒子 / 折痕显现） */
  function triggerBridgeFail() {
    if (!state.enabled) return null;
    const idx = state.bridgeFailCount % BRIDGE_FAILURES.length;
    state.bridgeFailCount += 1;
    const item = BRIDGE_FAILURES[idx];
    addDoubt(item.doubt, { silent: true });
    saveState();
    envHooks.onBridgeFailVisual?.(item.kind);
    if (state.year >= 3) {
      // 第 3 年起裂缝边首次出现停顿的手（接通 lina_hand_touch_pause，第 4 年起衔接年迈微颤）
      envHooks.onLinaHandCue?.('lina_hand_touch_pause', 5.4, { followWithIdle: state.year >= 4 });
    }
    presentLine(item.text, { surface: 'toast' });
    emitChange('bridge_fail');
    return item;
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
    const userWish = (state.memoryTexts?.wish_tag || '').trim() || '雪还没停';

    if (id === 'mailbox_open' && !isAfterTruth && (state.year >= 3 || cnt === 2)) {
      const dynamicReply = `刚投进信，立刻退回一封苍老的新信，笔迹抖得厉害：“作坊关了，我在女儿家台灯下翻书。你写的‘${userWish}’，我都看见了。信到了就好。不必回。”`;
      return { text: dynamicReply, surface: rec.surface };
    }

    if (isAfterTruth && rec.afterTruth) return { text: rec.afterTruth, surface: rec.surface, isAfterTruth: true };
    if (state.phase === 'truth_ready' && rec.truthReady) return { text: rec.truthReady, surface: rec.surface, isTruthReady: true };
    if (cnt === 1 && rec.first) return { text: rec.first, surface: rec.surface };
    if (cnt === 2 && rec.repeat2) return { text: rec.repeat2, surface: rec.surface };
    if (rec.repeat3) return { text: rec.repeat3, surface: rec.surface };
    return { text: rec.repeat2 || rec.first || rec.afterTruth || '', surface: rec.surface };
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

  function sideEffectsForTrigger(id, opts = {}) {
    // 自动收集记忆袋物件 + 记录怀疑日志 + 轻触发第一人称手部动作
    if (id === 'wish_lantern') collectMemory('wish_tag', opts.customWish || null);
    else if (id === 'polaroid') collectMemory('polaroid');
    else if (id === 'mailbox_open' || id === 'mailbox_send') {
      collectMemory('postcard', opts.customMessage || null);
      addDoubt('letters_larger', { silent: true });
    } else if (id === 'snowball_pick') {
      collectMemory('snowball_confetti');
      addDoubt('snow_no_melt', { silent: true });
    } else if (id === 'clock') {
      addDoubt('clock_1147', { silent: true });
    } else if (id === 'stockings') {
      addDoubt('stockings_grow', { silent: true });
    } else if (id === 'telescope') {
      addDoubt('stars_nailed', { silent: true });
      envHooks.onRidgeCrease?.(3.6);
    } else if (id === 'bridge_cross' || id === 'bridge_pause') {
      if (state.year >= 3 && !opts.silent) {
        envHooks.onBridgeFailVisual?.(state.bridgeFailCount % 2 === 0 ? 'curl' : 'confetti');
        envHooks.onLinaHandCue?.('lina_hand_touch_pause', 5.2, { followWithIdle: state.year >= 4 });
        addDoubt('bridge_paper_edge', { silent: true });
      }
    } else if (id === 'cocoa') {
      envHooks.onEliasHandFlash?.(1.8);
    } else if (id === 'cat_pet') {
      vibrateSoft(12);
    }
  }

  /**
   * 互动点统一触发入口（保持 100% 向后兼容）
   */
  function trigger(id, opts = {}) {
    const { keyPoint = null, fallback = null, silent = false, forceCard = false } = opts;
    if (!state.enabled) {
      if (!silent && fallback && envHooks.showShortToast) envHooks.showShortToast(fallback);
      return fallback;
    }

    const autoKey = keyPoint || inferKeyPoint(id);
    if (autoKey) markKeyPoint(autoKey);
    sideEffectsForTrigger(id, opts);

    const res = resolveText(id, { countIncrement: true });
    const text = res?.text || fallback;
    if (!text) return null;

    if (!silent) {
      presentLine(text, { surface: forceCard ? 'card' : (res?.surface || 'toast') });
    }
    return text;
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
    if (cleanLen <= 28 && !text.includes('\n')) {
      if (envHooks.showShortToast) envHooks.showShortToast(text);
    } else if (envHooks.showSubtitle) {
      envHooks.showSubtitle(text);
    } else if (envHooks.showShortToast) {
      envHooks.showShortToast(text);
    }
  }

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

  function triggerCrystalBallShake({ fromIframe = false } = {}) {
    if (!state.enabled) return { triggeredTruth: false, text: null };
    if (state.phase === 'truth_ready' && !state.truthPlayed) {
      const lead = resolveText('crystal_ball', { countIncrement: true })?.text || '';
      triggerTruthReveal({ source: 'crystal_ball', leadText: lead });
      return { triggeredTruth: true, text: lead };
    }
    const text = trigger('crystal_ball', { silent: fromIframe });
    return { triggeredTruth: false, text };
  }

  function updateWaxSeals(count, { onAfterTruth = null } = {}) {
    const next = Math.max(0, Math.min(5, Number(count) || 0));
    markKeyPoint('papercraft_any');
    if (next > state.waxSeals) {
      state.waxSeals = next;
      if (next > state.year) state.year = Math.min(5, next);
      recomputePhase();
      saveState();
      envHooks.onYearChanged?.(state.year, getYearConfig(state.year));
      emitChange('wax');
    }
    if (state.enabled && next >= 5 && !state.truthPlayed) {
      triggerTruthReveal({ source: 'wax_seals', onComplete: onAfterTruth });
      return { triggeredTruth: true };
    }
    return { triggeredTruth: false };
  }

  function triggerTruthReveal({ source = 'unknown', leadText = null, onComplete = null } = {}) {
    if (!state.enabled || state.truthPlayed) {
      onComplete?.();
      return false;
    }
    state.truthPlayed = true;
    state.phase = 'truth';
    if (state.year < 5) state.year = 5;
    saveState();
    emitChange('truth');

    // 零资源 + 延迟 3D 视听演出：雪花逆升 + 天空撕纸裂缝 + 莉娜之手缓入 + 摆钟余响
    envHooks.onSnowReverse?.(3.2);
    envHooks.onAuroraBoost?.(4.5);
    envHooks.onClockChime?.();
    envHooks.onTruthVisuals?.();
    vibrateSoft(28);

    const pages = leadText ? [leadText, ...TRUTH_SEQUENCE.pages] : TRUTH_SEQUENCE.pages.slice();
    if (envHooks.showSequenceCard) {
      envHooks.showSequenceCard({
        kicker: TRUTH_SEQUENCE.kicker,
        title: TRUTH_SEQUENCE.title,
        pages,
        variant: 'truth',
        onComplete: () => {
          envHooks.onPapercraftFinale?.(source);
          onComplete?.();
        },
      });
    } else {
      onComplete?.();
    }
    return true;
  }

  function computeEndingVariant() {
    const { peace = 0, trust = 0, obsession = 0 } = state.relations;
    if (trust > peace && trust >= obsession) return 'trust';
    if (obsession > peace && obsession > trust) return 'obsession';
    return 'peace';
  }

  function openEndingChoice({ source = 'teddy' } = {}) {
    if (!state.enabled) return false;
    if (state.phase !== 'truth' && state.phase !== 'ending') return false;
    if (envHooks.showEndingChoice) {
      envHooks.showEndingChoice({
        data: ENDING_DATA,
        script: LAST_PAGE_SCRIPT,
        state: getSnapshot(),
        currentChoice: state.endingChoice,
        source,
        onAskLena: () => {
          state.askLenaDone = true;
          saveState();
          return getAskLenaResponse(state.relations);
        },
        onSaveAssembly: ({ placed, signatureDataUrl }) => {
          if (Array.isArray(placed)) state.assemblyPlaced = placed;
          if (signatureDataUrl) state.signatureDataUrl = signatureDataUrl;
          saveState();
        },
        onChoose: (choice) => applyEndingChoice(choice),
      });
      return true;
    }
    return false;
  }

  function applyEndingChoice(choice) {
    if (choice !== 'close_book' && choice !== 'turn_page') return;
    const variant = computeEndingVariant();
    state.endingChoice = choice;
    state.endingVariant = variant;
    state.phase = 'ending';
    priorEnding = choice;
    safeSetStorage(ENDING_STORAGE_KEY, choice);
    saveState();
    emitChange('ending');

    const cfg = ENDING_DATA.choices[choice];
    const vCfg = ENDING_VARIANTS[choice]?.[variant] || null;
    if (choice === 'close_book') {
      envHooks.onSetSnowMode?.('stopped', { silent: true });
      envHooks.onClockChime?.();
      envHooks.onSetPhase?.(1, { silent: true }); // 晨曦
      envHooks.onLinaHandCue?.('lina_hand_close_book', 5.0);
    } else {
      envHooks.onSetSnowMode?.(lastSavedSnowMode || 'fine', { silent: true });
      envHooks.onLinaHandCue?.('lina_hand_turn_page', 4.2);
    }

    const mergedPages = vCfg ? [...cfg.pages, vCfg.extraPage] : cfg.pages;
    if (envHooks.showSequenceCard && cfg) {
      envHooks.showSequenceCard({
        kicker: choice === 'close_book' ? '结局一 · 合上书' : '结局二 · 再翻一页',
        title: vCfg ? `${cfg.title} · ${vCfg.subtitle}` : cfg.title,
        pages: mergedPages,
        signature: cfg.signature || null,
        variant: choice === 'close_book' ? 'ending-close' : 'ending-turn',
        onComplete: () => {
          // 结尾卡片播完后进入 3D 书外房间尾声 + 伸手接真雪（零打断，可随时关闭返回自由探索）
          envHooks.onOuterRoomEpilogue?.({ choice, subtitle: vCfg?.subtitle || cfg.title });
        },
      });
    }
  }

  function getTeddyDialogData() {
    if (!state.enabled) return null;
    const ph = state.phase;
    const yCfg = getYearConfig(state.year);
    const greetingKey = ph === 'ending'
      ? (state.endingChoice === 'close_book' ? 'ending_close' : 'ending_turn')
      : ph;
    const greeting = (ph === 'early' || ph === 'mid') && state.year >= 2
      ? yCfg.teddyOpening
      : (TEDDY_STORY_DIALOG.greetings[greetingKey] || TEDDY_STORY_DIALOG.greetings.early);
    const options = TEDDY_STORY_DIALOG.options
      .filter((o) => o.phases.includes(ph))
      .map((o) => {
        let reply = o.reply;
        if (o.id === 'valley') {
          reply = ph === 'early' ? o.replyEarly : o.replyMid;
        }
        return { ...o, reply };
      });
    // 第 4 年起增加「接过泰迪的铜灯巡谷」选项
    if (state.year >= 4 || ph === 'truth_ready' || ph === 'truth') {
      options.push({
        id: 'borrow_lantern',
        label: state.lanternHeld ? '“把铜灯先还给你。”' : '“借你的铜灯照一照雪地。”',
        reply: state.lanternHeld
          ? '泰迪接回铜灯，轻轻晃了晃：“纸纹看清楚了吗？”'
          : '泰迪把铜灯递进你手里：“提着走吧。灯光照到的地方，雪下面会露出纸纹。”',
        mood: 'greet',
        tag: state.lanternHeld ? '🏮 已归还铜灯' : '🏮 已提灯：走动时灯光下将显现雪面纸纹',
        togglesLantern: true,
      });
    }
    return { greeting, options, phase: ph, year: state.year, question: getCurrentQuestion() };
  }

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
      presentLine(STORY_TEXTS.papercraft_close.afterTruth, { surface: 'card', kicker: '回到木屋', title: '致一夜后的你' });
    }
  }

  function setEnabled(flag) {
    state.enabled = !!flag;
    saveState();
    emitChange('toggle');
  }

  function setHapticsEnabled(flag) {
    state.hapticsEnabled = !!flag;
    saveState();
    emitChange('haptics');
  }

  function restartNight({ keepEnding = true } = {}) {
    if (!keepEnding) {
      priorEnding = null;
      safeSetStorage(ENDING_STORAGE_KEY, null);
    } else if (state.endingChoice) {
      priorEnding = state.endingChoice;
      safeSetStorage(ENDING_STORAGE_KEY, priorEnding);
    }
    const wasEnabled = state.enabled;
    const savedTexts = keepEnding ? { ...state.memoryTexts } : {};
    state = createFreshState(wasEnabled);
    if (keepEnding) state.memoryTexts = { ...state.memoryTexts, ...savedTexts };
    secondRun = !!priorEnding;
    openingShown = false;
    saveState();
    emitChange('restart');
    envHooks.onYearChanged?.(1, STORY_YEARS[1]);
    envHooks.onSetPhase?.(0, { silent: true });
    envHooks.onSetSnowMode?.('fine', { silent: true });
    triggerOpening();
  }

  function rememberSnowMode(mode) {
    if (mode && mode !== 'stopped') lastSavedSnowMode = mode;
  }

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

  function getClockDirective() {
    if (!state.enabled) return { locked: false };
    if (state.phase === 'ending' && state.endingChoice === 'close_book') {
      return { locked: true, hours: 12, minutes: 0, seconds: 0, jitter: false, label: '00:00' };
    }
    if (state.phase === 'truth') {
      return { locked: true, hours: 11, minutes: 48, seconds: 5, jitter: false, label: '23:48' };
    }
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
    setHapticsEnabled,
    restartNight,
    rememberSnowMode,
    getClockDirective,
    // 沉浸感升级版新 API
    advanceYear,
    addDoubt,
    crossOutDoubt,
    collectMemory,
    recordAttitude,
    recordChoice,
    setWorkshopGift,
    toggleLantern,
    markMinigameDone,
    triggerBridgeFail,
    computeEndingVariant,
    getJournalFragments: () => LENA_JOURNAL_FRAGMENTS,
    getPapercraftStory: () => PAPERCRAFT_STORY,
    getLastPageScript: () => LAST_PAGE_SCRIPT,
    getDoubtDefs: () => DOUBT_ENTRIES,
    getMemoryDefs: () => MEMORY_ARTIFACTS,
    getWorkshopGifts: () => WORKSHOP_GIFTS,
    getKeyChoice: (id) => KEY_CHOICES[id] || null,
    isEnabled: () => !!state.enabled,
    KEY_POINTS: STORY_KEY_POINTS,
  };
}
