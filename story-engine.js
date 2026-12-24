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
} from './story-data.js?v=20261217p';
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
} from './story-immersion-data.js?v=20261217p';

/**
 * 《书里的人》核心状态机引擎（沉浸感升级版：五年循环 + 隐藏关系 + 记忆袋 + 怀疑日志 + 6 结局变体）
 * - 单一事实源：主窗口持有唯一 StoryState，跨 iframe（纸艺书 srcdoc / 水晶球）走双向 postMessage 协议
 * - 微信/移动端防杀后台：自动持久化 fsv_story_state_v1 与 fsv_story_ending，容错降级
 * - 零侵入降级：关闭故事模式或未命中 id 时静默回退原系统默认文案
 */

const STATE_STORAGE_KEY = 'fsv_story_state_v1';
const ENDING_STORAGE_KEY = 'fsv_story_ending';
const PLAY_MODE_STORAGE_KEY = 'fsv_play_mode';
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
    // Round 14 统一状态中枢（与《边角账》1:1 双向同步）
    bookPageUnlocked: [true, false, false, false, false, false],
    playerMemory: {
      marshmallowDoneness: null, // 'pale' | 'golden' | 'charred'
      photoTilt: null,            // 'straight' | 'tilted'
      fireworkCorrected: false,   // 第 4 年是否纠正她故意数错的烟花
      wishQuote: '雪还没停',       // 第 1 年河灯愿望原句
    },
    linaRefusal: { active: false, year: 0, calmedBy: null },
    linaAsked: false,
    linaAccompanied: false,
    lastEndingMeta: null,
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
    onOpenLedgerLastPage: null,
    onCloseLedgerModal: null,
    onLedgerPageUnlocked: null,
    onOuterLifeCue: null,
    onAudioRefusal: null,
    ...hooks,
  };

  let priorEnding = safeGetStorage(ENDING_STORAGE_KEY);
  if (priorEnding !== 'close_book' && priorEnding !== 'turn_page') priorEnding = null;

  let state = createFreshState(true);
  let secondRun = false;
  let openingShown = false;
  let pendingTruthAfterClose = false;
  let lastSavedSnowMode = 'fine';
  let pendingLedgerReaction = null;
  let year5MarshmallowEchoed = false;
  let year3HesitateShown = false;
  let year4MiscountShown = false;
  let year3HesitateTimer = null;

  function resolveInitialPlayMode() {
    try {
      if (typeof window !== 'undefined' && window.location?.search) {
        const p = (new URLSearchParams(window.location.search).get('play') || '').trim().toLowerCase();
        if (p === 'free' || p === 'story') {
          safeSetStorage(PLAY_MODE_STORAGE_KEY, p);
          return p;
        }
      }
    } catch (_) {}
    if (typeof window !== 'undefined' && (window.__FSV_PLAY_MODE === 'free' || window.__FSV_PLAY_MODE === 'story')) {
      return window.__FSV_PLAY_MODE;
    }
    const saved = (safeGetStorage(PLAY_MODE_STORAGE_KEY) || '').trim().toLowerCase();
    if (saved === 'free' || saved === 'story') return saved;
    return null;
  }

  function syncBodyStoryYear() {
    try {
      if (typeof document !== 'undefined' && document.body) {
        document.body.dataset.storyYear = String(state.year || 1);
        document.body.dataset.playMode = state.enabled ? 'story' : 'free';
      }
    } catch (_) {}
  }

  const initialPlayMode = resolveInitialPlayMode();
  if (initialPlayMode === 'free') state.enabled = false;
  else if (initialPlayMode === 'story') state.enabled = true;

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
        doubts: (() => {
          const clean = {};
          if (parsed.doubts && typeof parsed.doubts === 'object') {
            for (const [k, v] of Object.entries(parsed.doubts)) {
              if (DOUBT_SET.has(k)) clean[k] = v;
            }
          }
          return clean;
        })(),
        memories: Array.isArray(parsed.memories) && parsed.memories.length ? parsed.memories : ['snowball_confetti'],
        memoryTexts: { wish_tag: '雪还没停', postcard: '信到了就好', ...(parsed.memoryTexts || {}) },
        choices: parsed.choices && typeof parsed.choices === 'object' ? parsed.choices : {},
        assemblyPlaced: Array.isArray(parsed.assemblyPlaced) ? parsed.assemblyPlaced : [],
        minigamesDone: parsed.minigamesDone && typeof parsed.minigamesDone === 'object' ? parsed.minigamesDone : {},
        truthPlayed: !!parsed.truthPlayed,
        endingChoice: parsed.endingChoice === 'close_book' || parsed.endingChoice === 'turn_page' ? parsed.endingChoice : null,
        bookPageUnlocked: Array.isArray(parsed.bookPageUnlocked) && parsed.bookPageUnlocked.length === 6
          ? [true, ...parsed.bookPageUnlocked.slice(1).map(Boolean)]
          : [true, false, false, false, false, false],
        playerMemory: {
          marshmallowDoneness: null,
          photoTilt: null,
          fireworkCorrected: false,
          wishQuote: '雪还没停',
          ...(parsed.playerMemory && typeof parsed.playerMemory === 'object' ? parsed.playerMemory : {}),
        },
        linaRefusal: {
          active: false,
          year: 0,
          calmedBy: null,
          ...(parsed.linaRefusal && typeof parsed.linaRefusal === 'object' ? parsed.linaRefusal : {}),
        },
        linaAsked: !!parsed.linaAsked,
        linaAccompanied: !!parsed.linaAccompanied,
        lastEndingMeta: parsed.lastEndingMeta || null,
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
      state = createFreshState(initialPlayMode !== 'free');
    }
    if (initialPlayMode === 'free') state.enabled = false;
    else if (initialPlayMode === 'story') state.enabled = true;
  })();
  if (typeof window !== 'undefined') window.__FSV_PLAY_MODE = state.enabled ? 'story' : 'free';
  syncBodyStoryYear();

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
      bookPageUnlocked: state.bookPageUnlocked.slice(),
      playerMemory: { ...state.playerMemory },
      linaRefusal: { ...state.linaRefusal },
      linaAsked: !!state.linaAsked,
      linaAccompanied: !!state.linaAccompanied,
      lastEndingMeta: state.lastEndingMeta ? { ...state.lastEndingMeta } : null,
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
    syncBodyStoryYear();
    const snap = getSnapshot();
    for (const fn of listeners) {
      try { fn(snap, reason); } catch (_) {}
    }
    broadcastToIframes();
  }

  function postToLedgerFrames(msg) {
    const targets = new Set(iframeTargets);
    try {
      const el = typeof document !== 'undefined' ? document.getElementById('ledger-iframe') : null;
      if (el) targets.add(el);
    } catch (_) {}
    for (const el of targets) {
      try { el?.contentWindow?.postMessage(msg, '*'); } catch (_) {}
    }
  }

  function unlockLedgerPage(pageIdx, { hint = null } = {}) {
    const idx = Math.max(0, Math.min(5, Math.round(Number(pageIdx) || 0)));
    const wasUnlocked = !!state.bookPageUnlocked[idx];
    state.bookPageUnlocked[idx] = true;
    saveState();
    postToLedgerFrames({
      type: 'fsv:ledger-unlock',
      pageIdx: idx,
      unlockedArray: state.bookPageUnlocked.slice(),
    });
    envHooks.onLedgerPageUnlocked?.(idx, { hint, newlyUnlocked: !wasUnlocked });
    if (!wasUnlocked && hint && state.enabled) {
      presentLine(hint, { surface: 'toast' });
    }
    emitChange('ledger_unlock');
    return !wasUnlocked;
  }

  function syncLedgerMemory() {
    postToLedgerFrames({
      type: 'fsv:ledger-sync-memory',
      items: state.memories.slice(),
      playerMemory: { ...state.playerMemory },
    });
  }

  function recordPlayerMemory(key, value) {
    if (!key) return;
    state.playerMemory[key] = value;
    saveState();
    syncLedgerMemory();
    emitChange('player_memory');
  }

  let r17LastTapAt = 0;
  let r17RepeatId = null;
  let r17RepeatCount = 0;
  let r17RepeatStartAt = 0;

  function triggerLinaRefusal(year = state.year || 2) {
    if (!state.enabled) return null;
    const nowMs = Date.now();
    // Round 17 动作 3：30 秒关天冷却锁，冷却期间不再重复追问发怒，只留轻声提醒做点小事哄她
    if (state.linaRefusal?.active && (state.linaRefusal.angryUntil || 0) > nowMs) {
      presentLine('天幕裂缝还紧闭着，风雪声也薄了。先去生火、烤棉花糖或放一盏河灯吧。', { surface: 'toast' });
      return { ...state.linaRefusal };
    }
    state.linaRefusal = { active: true, year: Number(year) || 2, calmedBy: null, angryUntil: nowMs + 30000 };
    saveState();
    emitChange('lina_refusal');
    if (envHooks.onR17RefuseCloseSky) {
      envHooks.onR17RefuseCloseSky({ angrySec: 30 });
    } else {
      envHooks.onLinaHandCue?.('lina_hand_withdraw', 2.4);
    }
    envHooks.onAudioRefusal?.(true);
    if (state.enabled) {
      presentLine('“家里人的。”她的语气第一次带了脾气，天幕暖光忽地合拢，风雪声也变薄了。', { surface: 'subtitle' });
    }
    return { ...state.linaRefusal };
  }

  function calmLinaRefusal(action = 'stockings') {
    if (!state.linaRefusal?.active) return false;
    state.linaRefusal = { active: false, year: state.linaRefusal.year || 2, calmedBy: action, angryUntil: 0 };
    saveState();
    envHooks.onAudioRefusal?.(false);
    envHooks.onR17ReconcilePeek?.();
    if (state.enabled) {
      presentLine('过了好一会儿，一根食指先从天幕裂缝试探着探了出来，她的声音轻得像没生过气：“……吃饭了没。”', { surface: 'subtitle' });
    }
    unlockLedgerPage(2, { hint: '茶几上那本灰布旧账，第二页的红线松开了。' });
    emitChange('lina_calmed');
    return true;
  }

  function triggerR17TapIfReady(reason = 'idle') {
    if (!state.enabled || state.linaRefusal?.active || state.endingChoice) return false;
    const nowMs = Date.now();
    if (nowMs - r17LastTapAt < 25000) return false;
    r17LastTapAt = nowMs;
    envHooks.onR17TapPaper?.({ reason });
    return true;
  }

  function echoMarshmallowMemoryIfNeeded() {
    if (!state.enabled || state.year < 5 || year5MarshmallowEchoed) return false;
    const tier = state.playerMemory?.marshmallowDoneness;
    if (!tier) return false;
    year5MarshmallowEchoed = true;
    const line = tier === 'charred'
      ? '她在很近的地方轻笑了一声：“第一年烤棉花糖，你还真听话，烤那么焦。”'
      : tier === 'pale'
        ? '她轻轻嗔了一句：“那年的棉花糖还是烤那么白，跟以前一样。”'
        : '她轻声笑起来：“那年烤成金黄色的棉花糖，香味好像还留在火边。”';
    presentLine(line, { surface: 'subtitle', kicker: '她的记性' });
    return true;
  }

  function triggerYear3Hesitate() {
    if (!state.enabled || state.year < 3 || year3HesitateShown) return false;
    year3HesitateShown = true;
    presentLine('她隔着门缝有点得意地说起女儿考试，说着忽然顿住：“……你别过来了。”', { surface: 'subtitle' });
    envHooks.onLinaHandCue?.('lina_hand_hesitate', 5.8);
    if (year3HesitateTimer) clearTimeout(year3HesitateTimer);
    year3HesitateTimer = setTimeout(() => {
      year3HesitateTimer = null;
      if (!state.enabled) return;
      presentLine('停了不到两秒，她又改了主意，声音放轻：“……算了，你站那儿吧。”', { surface: 'subtitle' });
    }, 1800);
    return true;
  }

  function triggerYear4FireworkMiscount() {
    if (!state.enabled || state.year < 4 || year4MiscountShown) return false;
    year4MiscountShown = true;
    if (envHooks.showCustomChoice) {
      envHooks.showCustomChoice({
        kicker: '第四年 · 河心烟花',
        title: '第七朵烟花升空了',
        prompt: '第七朵烟花在夜空散开。她却故意数错，笑着说：“好了，六朵。”',
        options: [
          {
            id: 'correct',
            label: '纠正她：“不对，明明是七朵。”',
            reply: '她先是装生气“哼”了一声，没绷住又笑场了：“行行行，七朵，你记性最好。”',
            onSelect: () => {
              recordPlayerMemory('fireworkCorrected', true);
              recordAttitude('joke', { trust: 1 });
            },
          },
          {
            id: 'indulge',
            label: '不纠正，顺着她点点头',
            reply: '她轻轻笑了一声：“你就惯着我吧。”',
            onSelect: () => {
              recordPlayerMemory('fireworkCorrected', false);
              recordAttitude('comfort', { peace: 1 });
            },
          },
        ],
        onDone: () => {
          if (state.minigamesDone.music_note || state.interactCounts.music_box) {
            unlockLedgerPage(4, { hint: '泰迪低声说：“茶几上那本灰布旧账，第四页松开了。”' });
          }
        },
      });
    } else {
      presentLine('第七朵烟花散开时，她故意数成“六朵”，不等你辩解自己先笑出了声。', { surface: 'subtitle' });
    }
    return true;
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
    if (state.year === 2 && state.linaRefusal?.active) {
      if (!silent) {
        presentLine('她走开了。先把壁炉边那几双袜子理整齐，或者把火调暖一点吧。', { surface: 'toast' });
      }
      return state.year;
    }
    if (state.year >= 5) {
      unlockLedgerPage(5);
      openEndingChoice({ source: 'year_5' });
      return state.year;
    }
    const prevYear = state.year;
    state.year = Math.min(5, state.year + 1);
    // 宽松容错：盖印进下一年时保证前一年对应的账本开页保持解锁可重翻
    if (prevYear >= 1 && prevYear <= 4) {
      state.bookPageUnlocked[prevYear] = true;
    }
    if (state.year >= 5) {
      state.bookPageUnlocked[4] = true;
      state.bookPageUnlocked[5] = true;
    }
    recomputePhase();
    saveState();
    syncBodyStoryYear();
    postToLedgerFrames({
      type: 'fsv:ledger-unlock',
      pageIdx: Math.min(5, state.year),
      unlockedArray: state.bookPageUnlocked.slice(),
    });
    vibrateSoft(22);
    envHooks.onYearChanged?.(state.year, getYearConfig(state.year), { prevYear });
    emitChange('year');

    // 书外家人环境声（纯滤波环境声，不上字幕）
    if (state.year === 2) {
      envHooks.onOuterLifeCue?.('baby_cry_brief');
    } else if (state.year === 3 || state.year === 4) {
      envHooks.onOuterLifeCue?.('family_chatter');
    } else if (state.year >= 5) {
      envHooks.onOuterLifeCue?.('paper_only_year5');
    }

    const yCfg = getYearConfig(state.year);
    if (!silent) {
      presentLine(`${yCfg.title}\n${yCfg.pageTurnNote}`, { surface: 'toast' });
    }
    // 单词消失节点 3（第五年开场）：alone → one，与中文开场提示错峰衔接不重叠，非模态不阻塞移动
    if (state.year === 5 && typeof envHooks.playWordFade === 'function') {
      const delayMs = silent ? 400 : 3200;
      setTimeout(() => {
        if (state.enabled && state.year === 5 && state.phase !== 'ending') {
          envHooks.playWordFade('year5_opening');
        }
      }, delayMs);
    }
    // 第 4 年翻年演出结束后再提示扶正圣诞树，避免抢占动作 1 完整天空翻页；第 5 年由 onYearChanged 触发动作 4 悬停
    if (state.year === 4 && !envHooks.onR17TurnYear) {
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

  function recordChoice(choiceId, optId, { attitude = null, delta = null } = {}) {
    state.choices[choiceId] = optId;
    recordAttitude(attitude, delta);
    saveState();
    emitChange('choice');
    // 第 2 年选「问」小袜子：触发她的真实拒绝
    if (choiceId === 'choice_stocking' && optId === 'ask') {
      triggerLinaRefusal(state.year || 2);
    } else if (choiceId === 'choice_bridge' && optId === 'ask') {
      envHooks.onLinaHandCue?.('lina_hand_hesitate', 5.2);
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
      addDoubt('empty_hook_lantern', { silent: true });
      envHooks.onEliasHandFlash?.(2.0);
    }
    emitChange('lantern');
    return next;
  }

  function markMinigameDone(id) {
    state.minigamesDone[id] = true;
    saveState();
    if (id === 'music_note') {
      addDoubt('musicbox_missing_note', { silent: true });
      if (state.year >= 4) {
        unlockLedgerPage(4, { hint: '泰迪低声说：“茶几上那本灰布旧账，第四页松开了。”' });
      }
    }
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
      // 第 3 年起裂缝边首次出现犹豫/停顿的手
      envHooks.onLinaHandCue?.(state.bridgeFailCount >= 3 ? 'lina_hand_hesitate' : 'lina_hand_touch_pause', 5.4, { followWithIdle: state.year >= 4 });
      if (state.bridgeFailCount >= 3) {
        unlockLedgerPage(3, { hint: '茶几上那本灰布旧账，第三页的断桥松开了。' });
        triggerYear3Hesitate();
      }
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
    // 自动收集记忆袋物件 + 记录 4+3 怀疑日志 + 跨年自动解锁《边角账》+ 拒绝哄回与书外环境声
    if (id === 'wish_lantern') {
      collectMemory('wish_tag', opts.customWish || null);
      if (typeof opts.customWish === 'string' && opts.customWish.trim()) {
        recordPlayerMemory('wishQuote', opts.customWish.trim().slice(0, 64));
      }
      if (state.year === 1) unlockLedgerPage(1, { hint: '泰迪轻声说：“茶几上那本账，今年多了一页。”' });
      if (state.linaRefusal?.active) calmLinaRefusal('wish_lantern');
    } else if (id === 'polaroid' || id === 'star_tree_upload') {
      collectMemory('polaroid');
      if (state.year === 1) unlockLedgerPage(1, { hint: '泰迪轻声说：“茶几上那本账，今年多了一页。”' });
    } else if (id === 'campfire_roast' || id === 'campfire_burnt') {
      if (state.year === 1) unlockLedgerPage(1, { hint: '泰迪轻声说：“茶几上那本账，今年多了一页。”' });
      if (state.linaRefusal?.active) calmLinaRefusal(id);
    } else if (id === 'star_tree' || id === 'star_tree_knock') {
      envHooks.onR17StraightenTree?.({ year: state.year, knockFirst: true });
    } else if (id === 'mailbox_open' || id === 'mailbox_send') {
      collectMemory('postcard', opts.customMessage || null);
      if (state.year >= 3) {
        unlockLedgerPage(3, { hint: '茶几上那本灰布旧账，第三页的断桥松开了。' });
        triggerYear3Hesitate();
      }
    } else if (id === 'snowball_pick') {
      collectMemory('snowball_confetti');
      addDoubt('snow_no_melt', { silent: true });
    } else if (id === 'stockings') {
      addDoubt('stockings_grow', { silent: true });
      if (state.linaRefusal?.active) {
        calmLinaRefusal('stockings');
      }
    } else if (id === 'fireplace_low' || id === 'fireplace_med' || id === 'fireplace_high') {
      if (state.linaRefusal?.active) {
        calmLinaRefusal('fireplace');
      }
    } else if (id === 'music_box') {
      addDoubt('musicbox_missing_note', { silent: true });
      window.__fsvAudio?.playMusicBoxYouAndMe?.(state.year);
      if (state.year >= 4 && (state.interactCounts.fireworks || year4MiscountShown)) {
        unlockLedgerPage(4, { hint: '泰迪低声说：“茶几上那本灰布旧账，第四页松开了。”' });
      }
    } else if (id === 'telescope') {
      addDoubt('last_page_blank', { silent: true });
      envHooks.onRidgeCrease?.(3.6);
    } else if (id === 'bridge_cross' || id === 'bridge_pause') {
      addDoubt('bridge_slip', { silent: true });
      addDoubt('empty_hook_lantern', { silent: true });
      if (state.year >= 3 && !opts.silent) {
        envHooks.onBridgeFailVisual?.(state.bridgeFailCount % 2 === 0 ? 'curl' : 'confetti');
        envHooks.onLinaHandCue?.('lina_hand_hesitate', 5.2, { followWithIdle: state.year >= 4 });
      }
    } else if (id === 'cabin_enter') {
      if (state.year === 2) {
        envHooks.onOuterLifeCue?.('wood_plane');
      } else if (state.year >= 5) {
        setTimeout(() => echoMarshmallowMemoryIfNeeded(), 700);
      }
    } else if (id === 'cocoa') {
      envHooks.onEliasHandFlash?.(1.8);
      if (state.linaRefusal?.active) calmLinaRefusal('cocoa');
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

    // Round 17 动作 5：10 秒内连续重复同一互动 3 次 -> 指尖轻轻三连敲纸提醒
    const nowRep = Date.now();
    if (id && id === r17RepeatId && (nowRep - r17RepeatStartAt) < 10000) {
      r17RepeatCount += 1;
      if (r17RepeatCount >= 3) {
        r17RepeatCount = 0;
        triggerR17TapIfReady('repeat_action');
      }
    } else {
      r17RepeatId = id;
      r17RepeatCount = 1;
      r17RepeatStartAt = nowRep;
    }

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
        kicker: kicker || '圣诞书',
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
    // 2026-12-17 定版：水晶球绝不触发真相（真相唯一入口为《边角账》第 4 页提灯照透 3 行字）
    if (!state.enabled) return { triggeredTruth: false, text: null };
    const text = trigger('crystal_ball', { silent: fromIframe });
    return { triggeredTruth: false, text };
  }

  function updateWaxSeals(count) {
    // 2026-12-17 定版：蜡印绝不触发真相，仅同步年份与旧账本容错解锁
    const next = Math.max(0, Math.min(5, Number(count) || 0));
    markKeyPoint('papercraft_any');
    if (next > state.waxSeals) {
      state.waxSeals = next;
      if (next > state.year) state.year = Math.min(5, next);
      for (let i = 1; i <= Math.min(5, state.year); i++) {
        state.bookPageUnlocked[i] = true;
      }
      recomputePhase();
      saveState();
      syncBodyStoryYear();
      envHooks.onYearChanged?.(state.year, getYearConfig(state.year));
      emitChange('wax');
    }
    return { triggeredTruth: false };
  }

  function triggerTruthReveal({ source = 'ledger_page4', leadText = null, onComplete = null } = {}) {
    if (!state.enabled || state.truthPlayed) {
      onComplete?.();
      return false;
    }
    state.truthPlayed = true;
    state.phase = 'truth';
    if (state.year < 5) state.year = 5;
    state.bookPageUnlocked[4] = true;
    state.bookPageUnlocked[5] = true;
    saveState();
    syncBodyStoryYear();
    postToLedgerFrames({
      type: 'fsv:ledger-unlock',
      pageIdx: 5,
      unlockedArray: state.bookPageUnlocked.slice(),
    });
    emitChange('truth');

    // 零资源 + 延迟 3D 视听演出：真相段强保 >=3s 纯静默（绝不被钢琴顶掉）+ 雪花逆升 + 天空撕纸裂缝 + 莉娜之手缓入
    envHooks.onTruthSilence?.();
    envHooks.onSnowReverse?.(3.2);
    envHooks.onAuroraBoost?.(4.5);
    envHooks.onClockChime?.();
    envHooks.onTruthVisuals?.();
    envHooks.onOuterLifeCue?.('paper_only_year5');
    vibrateSoft(28);

    const pages = leadText ? [leadText, ...TRUTH_SEQUENCE.pages] : TRUTH_SEQUENCE.pages.slice();
    const openTruthCard = () => {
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
    };
    // 单词消失节点 1（真相揭晓 BGM 停拍同瞬）：believe → lie，伴单次克制星芒绽放（只炸 1 次不循环）
    envHooks.playStarburst?.();
    if (typeof envHooks.playWordFade === 'function') {
      envHooks.playWordFade('truth_reveal', { onComplete: openTruthCard });
    } else {
      openTruthCard();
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
    if (state.year < 5 && state.phase !== 'truth' && state.phase !== 'ending') return false;
    unlockLedgerPage(5);
    // Round 14A：优先拉起《边角账》第 5 开页作为与主山谷正反面合一的统一最后一页
    if (typeof envHooks.onOpenLedgerLastPage === 'function') {
      const opened = envHooks.onOpenLedgerLastPage({ source, pageIdx: 5 });
      if (opened) return true;
    }
    if (envHooks.showEndingChoice) {
      envHooks.showEndingChoice({
        data: ENDING_DATA,
        script: LAST_PAGE_SCRIPT,
        state: getSnapshot(),
        currentChoice: state.endingChoice,
        source,
        onAskLena: () => {
          state.askLenaDone = true;
          state.linaAsked = true;
          state.linaAccompanied = true;
          saveState();
          return getAskLenaResponse(state.relations);
        },
        onSaveAssembly: ({ placed, signatureDataUrl }) => {
          if (Array.isArray(placed)) state.assemblyPlaced = placed;
          if (signatureDataUrl) state.signatureDataUrl = signatureDataUrl;
          saveState();
        },
        onChoose: (choice) => applyEndingChoice(choice, {
          linaAsked: state.linaAsked,
          linaAccompanied: state.linaAccompanied,
          placedItems: state.assemblyPlaced,
        }),
      });
      return true;
    }
    return false;
  }

  function applyEndingChoice(rawChoice, { linaAsked, linaAccompanied, placedItems, skipWordFade = false } = {}) {
    const choice = rawChoice === 'close' ? 'close_book' : rawChoice;
    if (choice !== 'close_book' && choice !== 'turn_page') return;
    // 主窗口直调合书结局时同样先播「remember → me」，在 1.8s 压暗淡出起点无缝切入 8s 慢合书
    if (choice === 'close_book' && !skipWordFade && typeof envHooks.playWordFade === 'function') {
      envHooks.playWordFade('ending_close_book', {
        onBeginExit: () => {
          applyEndingChoice('close_book', { linaAsked, linaAccompanied, placedItems, skipWordFade: true });
        },
      });
      return null;
    }
    if (typeof linaAsked === 'boolean') state.linaAsked = linaAsked;
    if (typeof linaAccompanied === 'boolean') state.linaAccompanied = linaAccompanied;
    if (Array.isArray(placedItems)) {
      state.assemblyPlaced = placedItems.map((it) => (typeof it === 'string' ? { id: it } : it));
    }
    const askedAndAccompanied = !!(state.linaAsked && state.linaAccompanied);
    const variant = computeEndingVariant();
    state.endingChoice = choice;
    state.endingVariant = variant;
    state.phase = 'ending';
    priorEnding = choice;
    safeSetStorage(ENDING_STORAGE_KEY, choice);

    const cfg = ENDING_DATA.choices[choice];
    const vCfg = ENDING_VARIANTS[choice]?.[variant] || null;
    let handCue = 'lina_hand_close_book';
    let mergedPages = [];
    let farewellSpoken = false;

    if (choice === 'close_book') {
      envHooks.onSetSnowMode?.('stopped', { silent: true });
      envHooks.onClockChime?.();
      envHooks.onSetPhase?.(1, { silent: true }); // 晨曦
      envHooks.onEndingAudio?.('close_book');
      envHooks.playStarburst?.();
      handCue = 'r17_finale_close_book';
      if (envHooks.onR17Finale) {
        envHooks.onR17Finale({ phase: 'close_book' });
      } else {
        envHooks.onLinaHandCue?.('lina_hand_close_book', 5.0);
      }
      if (askedAndAccompanied) {
        farewellSpoken = true;
        mergedPages = [
          '合上书前，台灯下的她轻声说：“合吧。我自己的书，我看完了。”',
          ...cfg.pages,
          ...(vCfg ? [vCfg.extraPage] : []),
        ];
      } else {
        // 未问或跳过陪伴：她的告别声音缺席，只剩合书纸声与晨曦 12:00
        mergedPages = [
          '他没有问她，直接合上了书页。屋里只剩干脆的合书纸声，她的声音没有再响起。',
          '时钟走过 23:47，稳稳停在 12:00。假雪停下，晨曦铺满山谷，一片真雪在掌心安静地化成了水。',
        ];
      }
    } else {
      envHooks.onSetSnowMode?.(lastSavedSnowMode || 'fine', { silent: true });
      envHooks.onEndingAudio?.('turn_page');
      if (askedAndAccompanied) {
        farewellSpoken = true;
        // 问过并陪完 + 再翻一页：触发第 5 年半幅翻页停留 2s（或接扶正圣诞树）
        handCue = 'r17_finale_turn_page';
        if (envHooks.onR17Finale) {
          envHooks.onR17Finale({ phase: 'turn_page' });
        } else {
          envHooks.onLinaHandCue?.('lina_hand_straighten_tree', 6.0, { followWithIdle: true });
        }
        mergedPages = [
          '她隔着纸页轻声应了一句：“那就……明年见。”\n一只布满皱纹的手缓缓伸回裂缝，把歪掉的圣诞树轻轻扶正。',
          ...cfg.pages,
          ...(vCfg ? [vCfg.extraPage] : []),
        ];
      } else {
        // 未问或跳过陪伴：声音缺席，只有半幅翻页、时钟 23:47 与桥头新灯
        handCue = 'r17_finale_turn_page';
        if (envHooks.onR17Finale) {
          envHooks.onR17Finale({ phase: 'turn_page' });
        } else {
          envHooks.onLinaHandCue?.('lina_hand_turn_page', 4.2);
        }
        mergedPages = [
          '他没有问她，掀开了下一页。纸屑风暴呼啸掠过山谷，她始终没有开口。',
          '时钟仍停在 23:47，桥头空钩旁多了一盏新灯，书页边缘比去年更脆了。',
        ];
      }
    }

    state.lastEndingMeta = {
      choice,
      askedAndAccompanied,
      farewellSpoken,
      handCue,
      placedCount: state.assemblyPlaced.length,
    };
    saveState();
    emitChange('ending');

    if (envHooks.showSequenceCard && cfg) {
      envHooks.showSequenceCard({
        kicker: choice === 'close_book' ? '结局一 · 合上书' : '结局二 · 再翻一页',
        title: vCfg ? `${cfg.title} · ${vCfg.subtitle}` : cfg.title,
        pages: mergedPages,
        signature: cfg.signature || null,
        variant: choice === 'close_book' ? 'ending-close' : 'ending-turn',
        onComplete: () => {
          // 结尾卡片播完后进入 3D 书外房间尾声 + 伸手接真雪
          envHooks.onOuterRoomEpilogue?.({
            choice,
            askedAndAccompanied,
            subtitle: askedAndAccompanied
              ? (vCfg?.subtitle || cfg.title)
              : (choice === 'close_book' ? '合书纸声落定，晨曦停在十二点整' : '纸屑落定，雪夜停在二十三点四十七分'),
          });
        },
      });
    }
    return state.lastEndingMeta;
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
      .map((o) => ({ ...o }));
    return { greeting, options, phase: ph, year: state.year, question: getCurrentQuestion() };
  }

  function onLedgerOpened() {
    window.__fsvAudio?.setExternalOverlay?.('ledger', true);
    if (!state.enabled) {
      postToLedgerFrames({
        type: 'fsv:ledger-free-mode',
        enabled: true,
        unlockedArray: state.bookPageUnlocked.slice(),
      });
      return;
    }
    postToLedgerFrames({
      type: 'fsv:ledger-free-mode',
      enabled: false,
      unlockedArray: state.bookPageUnlocked.slice(),
    });
    addDoubt('red_thread', { silent: true });
    postToLedgerFrames({
      type: 'fsv:ledger-unlock',
      pageIdx: Math.min(5, state.year),
      unlockedArray: state.bookPageUnlocked.slice(),
    });
    syncLedgerMemory();
    if (state.year === 2) {
      envHooks.onOuterLifeCue?.('wood_plane');
    } else if (state.year >= 5) {
      setTimeout(() => echoMarshmallowMemoryIfNeeded(), 600);
    }
  }

  function onLedgerClosed() {
    window.__fsvAudio?.setExternalOverlay?.('ledger', false);
    if (!state.enabled) return;
    const pending = pendingLedgerReaction;
    pendingLedgerReaction = null;
    if (!pending) return;
    setTimeout(() => {
      if (!state.enabled) return;
      if (pending.kind === 'hard_pull' || pending.kind === 'pull_out_doll') {
        envHooks.onLinaHandCue?.('lina_hand_tap_fingers', 3.6);
        presentLine('合上账本回到木屋，隔着墙像有人指尖轻叩桌面，随即退远了半步。', { surface: 'toast' });
      } else if (pending.kind === 'lantern_drop_3') {
        envHooks.onLinaHandCue?.('lina_hand_hesitate', 4.6);
        presentLine('远处传来一声极轻的笑，像在说：那盏小纸灯本来就挂不住。', { surface: 'toast' });
      } else if (pending.kind === 'page4_truth_revealed') {
        if (!state.truthPlayed) {
          triggerTruthReveal({ source: 'ledger_page4' });
        } else {
          envHooks.onLinaHandCue?.('lina_hand_enter_hover', 4.8, { followWithIdle: true });
        }
      }
    }, 400);
  }

  function onPapercraftClosed() {
    if (!state.enabled) return;
    if (state.phase === 'truth' && !state.interactCounts['papercraft_close_shown']) {
      state.interactCounts['papercraft_close_shown'] = 1;
      saveState();
      presentLine(STORY_TEXTS.papercraft_close.afterTruth, { surface: 'card', kicker: '回到木屋', title: '致一夜后的你' });
    }
  }

  function getPlayMode() {
    return state.enabled ? 'story' : 'free';
  }

  function setPlayMode(mode) {
    const nextMode = mode === 'free' ? 'free' : 'story';
    const nextEnabled = nextMode === 'story';
    state.enabled = nextEnabled;
    safeSetStorage(PLAY_MODE_STORAGE_KEY, nextMode);
    if (typeof window !== 'undefined') window.__FSV_PLAY_MODE = nextMode;
    if (!nextEnabled) {
      envHooks.onAudioRefusal?.(false);
    }
    saveState();
    syncBodyStoryYear();
    postToLedgerFrames({
      type: 'fsv:ledger-free-mode',
      enabled: !nextEnabled,
      unlockedArray: state.bookPageUnlocked.slice(),
    });
    emitChange('play_mode');
    return nextMode;
  }

  function setEnabled(flag) {
    return setPlayMode(flag ? 'story' : 'free');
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
    pendingLedgerReaction = null;
    year5MarshmallowEchoed = false;
    year3HesitateShown = false;
    year4MiscountShown = false;
    envHooks.onAudioRefusal?.(false);
    saveState();
    syncBodyStoryYear();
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
      updateWaxSeals(d.count);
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
          triggeredTruth: false,
          text: res.text,
          phase: state.phase,
        }, '*');
      } catch (_) {}
      return;
    }
    // ── 《边角账》双向同步协议（Round 14A/15：自由模式不污染剧情存档） ──
    if (d.type === 'fsv:ledger-state' && d.state && typeof d.state === 'object') {
      if (!state.enabled) return;
      const ls = d.state;
      let changed = false;
      if (Array.isArray(ls.book_page_unlocked) && ls.book_page_unlocked.length === 6) {
        for (let i = 0; i < 6; i++) {
          if (ls.book_page_unlocked[i] && !state.bookPageUnlocked[i]) {
            state.bookPageUnlocked[i] = true;
            changed = true;
          }
        }
      }
      if (typeof ls.lina_asked === 'boolean' && state.linaAsked !== ls.lina_asked) {
        state.linaAsked = ls.lina_asked;
        changed = true;
      }
      if (typeof ls.lina_accompanied === 'boolean' && state.linaAccompanied !== ls.lina_accompanied) {
        state.linaAccompanied = ls.lina_accompanied;
        changed = true;
      }
      if (Array.isArray(ls.placed_items)) {
        state.assemblyPlaced = ls.placed_items.map((id) => ({ id }));
        changed = true;
      }
      if (changed) {
        saveState();
        emitChange('ledger_sync');
      }
      // 真相唯一出口：《边角账》第 4 开页提灯照透 3 行纸背字
      if (
        Array.isArray(ls.page4_revealed_lines)
        && ls.page4_revealed_lines.length === 3
        && ls.page4_revealed_lines.every(Boolean)
        && !state.truthPlayed
      ) {
        triggerTruthReveal({ source: 'ledger_page4' });
      }
      return;
    }
    if (d.type === 'fsv:ledger-reaction' && d.kind) {
      if (!state.enabled) return;
      pendingLedgerReaction = { kind: d.kind, pageIdx: Number(d.pageIdx) || 0 };
      if (d.kind === 'hard_pull') addDoubt('red_thread', { silent: true });
      return;
    }
    if (d.type === 'fsv:ledger-word-fade-close') {
      // 跨 iframe 无缝桥接：先在主窗口顶层播放「remember → me」，定格结束进入 1.8s 压暗淡出瞬间再关闭 iframe 并启动 8s 慢合书
      const finishClose = () => {
        postToLedgerFrames({ type: 'fsv:ledger-word-fade-done' });
        envHooks.onCloseLedgerModal?.();
        if (!state.enabled) {
          envHooks.onToast?.('书页已轻合，微雪归于书脊');
          return;
        }
        applyEndingChoice('close_book', {
          linaAsked: !!d.lina_asked,
          linaAccompanied: !!d.lina_accompanied,
          placedItems: Array.isArray(d.placed_items) ? d.placed_items : null,
          skipWordFade: true,
        });
      };
      if (typeof envHooks.playWordFade === 'function') {
        envHooks.playWordFade('ending_close_book', { onBeginExit: finishClose });
      } else {
        finishClose();
      }
      return;
    }
    if (d.type === 'fsv:ledger-ending' && d.choice) {
      envHooks.onCloseLedgerModal?.();
      if (!state.enabled) return;
      applyEndingChoice(d.choice === 'close' ? 'close_book' : 'turn_page', {
        linaAsked: !!d.lina_asked,
        linaAccompanied: !!d.lina_accompanied,
        placedItems: Array.isArray(d.placed_items) ? d.placed_items : null,
        skipWordFade: true,
      });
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
    triggerFarewellWordFade: (opts = {}) => envHooks.playWordFade?.('traveler_or_teddy_farewell', opts),
    openEndingChoice,
    applyEndingChoice,
    getTeddyDialogData,
    onPapercraftClosed,
    onLedgerOpened,
    onLedgerClosed,
    getPlayMode,
    setPlayMode,
    setEnabled,
    setHapticsEnabled,
    restartNight,
    rememberSnowMode,
    getClockDirective,
    // 沉浸感升级版 & Round 14 统一状态中枢 API
    advanceYear,
    unlockLedgerPage,
    syncLedgerMemory,
    recordPlayerMemory,
    triggerLinaRefusal,
    calmLinaRefusal,
    triggerR17TapIfReady,
    echoMarshmallowMemoryIfNeeded,
    triggerYear3Hesitate,
    triggerYear4FireworkMiscount,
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
    getKeyChoices: () => KEY_CHOICES,
    getKeyChoice: (id) => KEY_CHOICES[id] || null,
    isEnabled: () => !!state.enabled,
    KEY_POINTS: STORY_KEY_POINTS,
  };
}
