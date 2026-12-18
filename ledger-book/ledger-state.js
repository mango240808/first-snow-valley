/**
 * 《边角账》持久化状态管理与主山谷桥接
 * 状态字段严格对齐《边角账-开发规格-20261217》：
 * book_page_unlocked[0..5], book_page_seen[0..5], book_mechanism_done[0..5],
 * lantern_fail, lina_asked, lina_accompanied, ending_choice
 */

import { LEDGER_DEFAULT_STATE } from './ledger-spec-data.js';

const STORAGE_KEY = 'fsv_ledger_book_state_v1';
const STORY_STORAGE_KEY = 'fsv_story_state_v1';
const LEGACY_STORY_STORAGE_KEY = 'fsv_story_state_v2';

function cloneDefault() {
  return {
    book_page_unlocked: [...LEDGER_DEFAULT_STATE.book_page_unlocked],
    book_page_seen: [...LEDGER_DEFAULT_STATE.book_page_seen],
    book_mechanism_done: [...LEDGER_DEFAULT_STATE.book_mechanism_done],
    lantern_fail: 0,
    lina_asked: false,
    lina_accompanied: false,
    ending_choice: null,
    placed_items: [],
    signature_done: false,
    cover_opened_once: false,
    page4_revealed_lines: [false, false, false],
    page4_teddy_lit: false,
    page1_ink_deepened: false,
  };
}

export function createLedgerState() {
  const params = new URLSearchParams(window.location.search);
  const demoAll = params.get('demo') === 'all' || params.get('unlock') === 'all';
  const fresh = params.get('fresh') === '1';
  let freeMode = demoAll || params.get('play') === 'free';
  if (!freeMode) {
    try {
      if ((localStorage.getItem('fsv_play_mode') || '').trim().toLowerCase() === 'free') {
        freeMode = true;
      }
    } catch (_) {}
  }

  let state = cloneDefault();
  if (!fresh) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = {
          ...state,
          ...parsed,
          book_page_unlocked: Array.isArray(parsed.book_page_unlocked) && parsed.book_page_unlocked.length === 6
            ? parsed.book_page_unlocked.map(Boolean)
            : state.book_page_unlocked,
          book_page_seen: Array.isArray(parsed.book_page_seen) && parsed.book_page_seen.length === 6
            ? parsed.book_page_seen.map(Boolean)
            : state.book_page_seen,
          book_mechanism_done: Array.isArray(parsed.book_mechanism_done) && parsed.book_mechanism_done.length === 6
            ? parsed.book_mechanism_done.map(Boolean)
            : state.book_mechanism_done,
          placed_items: Array.isArray(parsed.placed_items) ? parsed.placed_items : [],
          page4_revealed_lines: Array.isArray(parsed.page4_revealed_lines) && parsed.page4_revealed_lines.length === 3
            ? parsed.page4_revealed_lines.map(Boolean)
            : [false, false, false],
        };
      }
    } catch (_) {}
  }

  // 与主山谷故事存档同步年份解锁（先经历后看书；统一读取 fsv_story_state_v1 并兼容旧键）
  try {
    const storyRaw = localStorage.getItem(STORY_STORAGE_KEY) || localStorage.getItem(LEGACY_STORY_STORAGE_KEY);
    if (storyRaw) {
      const st = JSON.parse(storyRaw);
      const yr = Number(st?.year || 1);
      // 序页永远解锁
      state.book_page_unlocked[0] = true;
      if (Array.isArray(st?.bookPageUnlocked) && st.bookPageUnlocked.length === 6) {
        for (let i = 0; i < 6; i++) {
          if (st.bookPageUnlocked[i]) state.book_page_unlocked[i] = true;
        }
      }
      // 若主山谷已走过对应年份或处于真相/结局阶段，确保已历年份页可重翻
      if (yr >= 2) state.book_page_unlocked[1] = true;
      if (yr >= 3) state.book_page_unlocked[2] = true;
      if (yr >= 4) state.book_page_unlocked[3] = true;
      if (yr >= 5) {
        state.book_page_unlocked[4] = true;
        state.book_page_unlocked[5] = true;
      }
      if (st?.phase === 'truth' || st?.phase === 'ending') {
        state.book_page_unlocked[4] = true;
        state.book_page_unlocked[5] = true;
      }
      if (st?.linaAsked) state.lina_asked = true;
      if (st?.linaAccompanied) state.lina_accompanied = true;
      if (st?.playerMemory && typeof st.playerMemory === 'object') {
        state.player_memory = { ...st.playerMemory };
      }
      if (Array.isArray(st?.memories)) {
        state.available_memory_items = [...st.memories];
      }
    }
  } catch (_) {}

  let storyBookUnlockedSnapshot = [...state.book_page_unlocked];
  storyBookUnlockedSnapshot[0] = true;

  if (demoAll || freeMode) {
    state.book_page_unlocked = [true, true, true, true, true, true];
  }
  state.book_page_unlocked[0] = true;

  const listeners = new Set();

  function save() {
    if (demoAll || freeMode) return; // 调试演示与自由模式绝不污染真实玩家剧情存档
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function emit(reason = 'change', { broadcast = true } = {}) {
    save();
    for (const fn of listeners) {
      try { fn(state, reason); } catch (_) {}
    }
    if (!broadcast) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'fsv:ledger-state',
          reason,
          state: {
            book_page_unlocked: [...state.book_page_unlocked],
            book_page_seen: [...state.book_page_seen],
            book_mechanism_done: [...state.book_mechanism_done],
            lantern_fail: state.lantern_fail,
            lina_asked: state.lina_asked,
            lina_accompanied: state.lina_accompanied,
            ending_choice: state.ending_choice,
            placed_items: [...state.placed_items],
            signature_done: state.signature_done,
            page4_revealed_lines: [...state.page4_revealed_lines],
            page4_teddy_lit: !!state.page4_teddy_lit,
          },
        }, '*');
      }
    } catch (_) {}
  }

  function sendReaction(kind, pageIdx = 0) {
    if (!kind) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'fsv:ledger-reaction',
          kind,
          pageIdx,
        }, '*');
      }
    } catch (_) {}
  }

  // 接收主山谷主动推送的解锁/记忆同步指令
  window.addEventListener('message', (ev) => {
    const msg = ev?.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'fsv:ledger-free-mode') {
      const nextFree = !!msg.enabled;
      if (Array.isArray(msg.unlockedArray) && msg.unlockedArray.length === 6) {
        storyBookUnlockedSnapshot = [true, ...msg.unlockedArray.slice(1).map(Boolean)];
      }
      freeMode = nextFree;
      if (freeMode || demoAll) {
        state.book_page_unlocked = [true, true, true, true, true, true];
      } else {
        state.book_page_unlocked = [...storyBookUnlockedSnapshot];
        state.book_page_unlocked[0] = true;
      }
      emit('free_mode', { broadcast: false });
      return;
    }
    if (msg.type === 'fsv:ledger-unlock') {
      let changed = false;
      if (Array.isArray(msg.unlockedArray) && msg.unlockedArray.length === 6) {
        for (let i = 0; i < 6; i++) {
          if (msg.unlockedArray[i]) storyBookUnlockedSnapshot[i] = true;
          if (msg.unlockedArray[i] && !state.book_page_unlocked[i]) {
            state.book_page_unlocked[i] = true;
            changed = true;
          }
        }
      }
      if (Number.isInteger(msg.pageIdx)) {
        const idx = Math.max(0, Math.min(5, msg.pageIdx));
        storyBookUnlockedSnapshot[idx] = true;
        if (!state.book_page_unlocked[idx]) {
          state.book_page_unlocked[idx] = true;
          changed = true;
        }
      }
      if (changed) emit('unlock', { broadcast: false });
    } else if (msg.type === 'fsv:ledger-sync-memory') {
      let changed = false;
      if (Array.isArray(msg.items)) {
        state.available_memory_items = [...msg.items];
        changed = true;
      }
      if (msg.playerMemory && typeof msg.playerMemory === 'object') {
        state.player_memory = { ...msg.playerMemory };
        changed = true;
      }
      if (changed) emit('memory', { broadcast: false });
    }
  });

  return {
    get: () => state,
    isDemoAll: () => demoAll || freeMode,
    isFreeMode: () => freeMode,
    isPageUnlocked(pageIdx) {
      if (pageIdx <= 0) return true; // 封面(-1)与序页(0)始终可开
      if (demoAll || freeMode) return true; // 自由模式或演示模式下全 8 页畅玩
      if (pageIdx === 6) {
        // 封底：完成结局选择或演示模式下可看
        return !!state.ending_choice;
      }
      return !!state.book_page_unlocked[pageIdx];
    },
    unlockPage(pageIdx) {
      if (pageIdx < 0 || pageIdx > 5) return;
      if (!state.book_page_unlocked[pageIdx]) {
        state.book_page_unlocked[pageIdx] = true;
        emit('unlock');
      }
    },
    markSeen(pageIdx) {
      if (pageIdx < 0 || pageIdx > 5) return false;
      const wasSeen = !!state.book_page_seen[pageIdx];
      if (!wasSeen) {
        state.book_page_seen[pageIdx] = true;
        emit('seen');
      }
      return wasSeen;
    },
    markMechanismDone(pageIdx) {
      if (pageIdx < 0 || pageIdx > 5) return;
      if (!state.book_mechanism_done[pageIdx]) {
        state.book_mechanism_done[pageIdx] = true;
        emit('mechanism_done');
      }
    },
    incLanternFail() {
      state.lantern_fail = (state.lantern_fail || 0) + 1;
      emit('lantern_fail');
      return state.lantern_fail;
    },
    togglePlacedItem(itemId) {
      const i = state.placed_items.indexOf(itemId);
      let added = false;
      if (i >= 0) {
        state.placed_items.splice(i, 1);
      } else {
        state.placed_items.push(itemId);
        added = true;
      }
      emit('placed_items');
      return added;
    },
    setSignatureDone(v = true) {
      if (state.signature_done !== !!v) {
        state.signature_done = !!v;
        emit('signature');
      }
    },
    setAsked(v = true) {
      state.lina_asked = !!v;
      emit('asked');
    },
    setAccompanied(v = true) {
      state.lina_accompanied = !!v;
      emit('accompanied');
    },
    setEndingChoice(choice) {
      state.ending_choice = choice; // 'close' | 'turn_page'
      emit('ending');
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({
            type: 'fsv:ledger-ending',
            choice,
            lina_asked: state.lina_asked,
            lina_accompanied: state.lina_accompanied,
            placed_items: [...state.placed_items],
          }, '*');
        }
      } catch (_) {}
    },
    setPage4LineRevealed(idx) {
      if (idx >= 0 && idx < 3 && !state.page4_revealed_lines[idx]) {
        state.page4_revealed_lines[idx] = true;
        emit('page4_reveal');
      }
    },
    setPage4TeddyLit() {
      if (!state.page4_teddy_lit) {
        state.page4_teddy_lit = true;
        emit('page4_teddy');
      }
    },
    sendReaction,
    resetForTest() {
      state = cloneDefault();
      emit('reset');
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
