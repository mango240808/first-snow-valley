/**
 * 《圣诞书 / 初雪山谷》Round 16 主线 BGM、关键场景 Cue 与拟真环境声引擎
 * 严格遵循《初雪山谷 · BGM 配乐任务书（2026-12-18 版）》：
 * - 加载页零 BGM、首屏包 +0 KB；仅点「进入 / 翻开圣诞书」后解锁音频，进谷 4 秒淡入
 * - Opus/OGG (96 kbps) 优先、MP3 (96-112 kbps) 兜底，按年份后台分批懒加载
 * - 自由探索 4 首逐年变薄轮换（You and Me 最高频 + energy flow + Aqua + Lawrence 前段），曲间 20-40s 纯风雪/纸声空档，第 5 年基本静默
 * - 对白自动压低 ~6 dB（说完 1s 内恢复）、翻页瞬间抽音 0.8s 只留纸声、室内黑胶/弹窗自动避让
 * - 《You and Me》主旋律贯穿：音乐盒缺音逐年补全、蜡印翻年碎片、第 4 页静置偶发、翻页结局乐句未完处戛然而止
 * - 《边角账》第 3 页桥头灯《Lost my pieces》截段、第 4 页纸背真相强保 >=3s 纯静默
 * - 合书结局支持《You and Me》完整版 / 坂本龙一《Merry Christmas Mr. Lawrence》完整版切换（?endingBgm=lawrence），合书尾声接《Aqua》融雪淡出
 * - 常驻静音状态 localStorage 记忆；切后台/锁屏暂停，切回从原 currentTime 断点续播不重头
 */

const STORAGE_KEY = 'fsv_audio_mix_v1';
const MUTE_STORAGE_KEY = 'fsv_audio_muted_v1';
const ENDING_PREF_KEY = 'fsv_ending_bgm_pref_v1';
const LOOP_MODE_KEY = 'fsv_audio_loop_mode_v1';
const AUDIO_VERSION = 'v20261218r16';

const LOOP_MODES = ['list', 'single', 'narrative'];
const LOOP_MODE_LABELS = {
  list: '列表循环',
  single: '单曲循环',
  narrative: '原版留白',
};

const PLAYABLE_PLAYLIST = [
  { id: 'bgm_you_and_me', title: '小濑村晶 · You and Me', shortTitle: 'You and Me', group: 'exploration', gain: 0.56 },
  { id: 'bgm_energy_flow', title: '坂本龙一 · energy flow', shortTitle: 'energy flow', group: 'exploration', gain: 0.54 },
  { id: 'bgm_aqua', title: '坂本龙一 · Aqua', shortTitle: 'Aqua', group: 'exploration', gain: 0.54 },
  { id: 'bgm_lawrence_intro', title: '坂本龙一 · Lawrence (前段)', shortTitle: 'Lawrence 前段', group: 'exploration', gain: 0.54 },
  { id: 'bgm_lawrence_full', title: '坂本龙一 · Lawrence (完整版)', shortTitle: 'Lawrence 完整版', group: 'exploration', gain: 0.58 },
  { id: 'vinyl_01_fuyuzora', title: '黑胶 · 松下優也《冬空》', shortTitle: '黑胶 · 冬空', group: 'vinyl', gain: 0.56 },
  { id: 'vinyl_02_bird', title: '黑胶 · 松下優也《Bird》', shortTitle: '黑胶 · Bird', group: 'vinyl', gain: 0.56 },
  { id: 'vinyl_03_hoshi', title: '黑胶 · supercell《星が瞬く夜に》', shortTitle: '黑胶 · 星が瞬く夜に', group: 'vinyl', gain: 0.56 },
  { id: 'vinyl_04_ego', title: '黑胶 · 小林未郁《EGO》', shortTitle: '黑胶 · EGO', group: 'vinyl', gain: 0.56 },
];

const DEFAULT_MIX = {
  master: 0.78,
  music: 0.68,
  sfx: 0.76,
};

const TRACK_IDS = {
  youAndMe: 'bgm_you_and_me',
  energyFlow: 'bgm_energy_flow',
  aqua: 'bgm_aqua',
  lawrenceIntro: 'bgm_lawrence_intro',
  lawrenceFull: 'bgm_lawrence_full',
  youAndMeFrag: 'cue_you_and_me_frag',
  youAndMeCut: 'cue_you_and_me_cut',
  lostMyPieces: 'cue_lost_my_pieces',
  aquaMelt: 'cue_aqua_melt',
};

// 《You and Me》风格清澈八音盒核心乐句（D 大调，8 拍循环动机，缺音位随年份逐年补全）
// 缺失索引：Year 1 缺 [3, 6, 7]；Year 2 缺 [6, 7]；Year 3 缺 [7]；Year 4-5 全补齐
const YOU_AND_ME_BOX_MOTIF = [74, 78, 81, 86, 85, 81, 78, 74, 76, 79, 83, 81, 78, 76, 74, 81];

function clamp01(v, fallback = 0.75) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function detectPreferredExt() {
  try {
    const a = document.createElement('audio');
    if (a && typeof a.canPlayType === 'function') {
      const opus = a.canPlayType('audio/ogg; codecs="opus"');
      if (opus === 'probably' || opus === 'maybe') return 'ogg';
    }
  } catch (_) {}
  return 'mp3';
}

function resolveEndingPrefFromEnv() {
  try {
    const qs = new URLSearchParams(window.location.search);
    const q = (qs.get('endingBgm') || '').toLowerCase();
    if (q === 'lawrence' || q === 'sakamoto') return 'lawrence';
    if (q === 'you_and_me' || q === 'kosemura') return 'you_and_me';
    const saved = window.localStorage?.getItem(ENDING_PREF_KEY);
    if (saved === 'lawrence' || saved === 'you_and_me') return saved;
  } catch (_) {}
  return 'you_and_me';
}

export function createAmbientBgmAudio({ storyEngine = null } = {}) {
  const mix = { ...DEFAULT_MIX };
  let muted = false;
  let endingBgmPref = resolveEndingPrefFromEnv();
  let loopMode = 'list'; // 'list' 列表循环 | 'single' 单曲循环 | 'narrative' 原版留白轮换
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      mix.master = clamp01(parsed.master, DEFAULT_MIX.master);
      mix.music = clamp01(parsed.music, DEFAULT_MIX.music);
      mix.sfx = clamp01(parsed.sfx, DEFAULT_MIX.sfx);
    }
    muted = window.localStorage?.getItem(MUTE_STORAGE_KEY) === '1';
    const savedLoop = window.localStorage?.getItem(LOOP_MODE_KEY);
    if (LOOP_MODES.includes(savedLoop)) loopMode = savedLoop;
  } catch (_) {}

  const preferredExt = detectPreferredExt();
  const isOfflineFile = typeof window !== 'undefined' && window.location.protocol === 'file:';

  let ctx = null;
  let masterGain = null;
  let sfxBus = null;
  let boxBus = null;
  let windGain = null;
  let windFilter = null;
  let noiseBuffer = null;

  let unlocked = false;
  let valleyEntered = false;
  let disposed = false;

  // 状态机
  let mode = 'idle'; // 'idle' | 'exploration' | 'gap' | 'cue' | 'ending' | 'silence'
  let activeEl = null;
  let activeTrackId = null;
  let activeBaseGain = 0.56;
  let activeFadeGain = 0.0;
  let activeFadeTarget = 0.0;
  let activeFadeRate = 1.0; // gain units per sec
  let activeOnEnd = null;
  let gapRemainSec = 0;
  let gapMinSec = 20;
  let gapMaxSec = 40;
  let lastExploredTrackId = null;
  let firstValleyFadeDone = false;
  let manualTrackOverride = false;
  let currentPlaylistIdx = 0;

  // 动态压低 / 抽音 / 真相静默
  let dialogueDuckCount = 0;
  let dialogueDuckCur = 1.0;
  let pageTurnCutUntil = 0;
  let truthSilenceUntil = 0;
  let refusalMuted = false;
  let skyTurnDuckActive = false;    // Round 17: 翻天捏角瞬间 BGM -6 dB + 风雪压低 50%
  let skyTurnDuckCur = 1.0;
  let angryQuietUntil = 0;          // Round 17: 生气关天后 30s 风雪变薄仅余纸声
  let paperSoundPriorityUntil = 0;  // Round 17: 指尖触纸期间纸声优先于风雪，动作结束纸声先停风雪再回
  let r17PaperCueLog = [];
  let ledgerOpen = false;
  let externalOverlayOpen = false; // 原立体书 / 水晶球弹窗打开时暂停探索 BGM
  let pausedByVisibility = false;
  let visibilityResumeTime = 0;
  let visibilityHadPlaying = false;

  // 脚步与环境计时
  let lastFootstepAt = 0;
  let footstepDistAccum = 0;
  let year5PaperTimer = 8.0;
  let lastOuterCueAt = -99;
  let activeBoxTimers = [];
  let loadedTrackHistory = new Set();

  // 按需缓存的 HTMLAudioElement 池（只在实际被调度播放或相邻曲目预热时创建）
  const audioPool = new Map();
  const prefetchedYears = new Set();
  const fadeOutTimers = new WeakMap();
  let adjacentPrefetchTimers = [];
  let bufferingToastTimer = null;

  function clearFadeOutTimer(el) {
    if (!el) return;
    const iv = fadeOutTimers.get(el);
    if (iv) {
      window.clearInterval(iv);
      fadeOutTimers.delete(el);
    }
  }

  function hasInlineAudioAsset(trackId) {
    return !!(typeof window !== 'undefined' && window.__AUDIO_ASSETS && window.__AUDIO_ASSETS[trackId]);
  }

  function trackUrl(trackId, ext = preferredExt) {
    if (hasInlineAudioAsset(trackId)) {
      return window.__AUDIO_ASSETS[trackId];
    }
    return `./assets/audio/${trackId}.${ext}?v=${AUDIO_VERSION}`;
  }

  function effectiveMaster() {
    return muted ? 0 : mix.master;
  }

  function persistMix() {
    try { window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(mix)); } catch (_) {}
  }

  function persistMute() {
    try { window.localStorage?.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0'); } catch (_) {}
  }

  function syncChristmasAudioVolume() {
    const chAudio = window.__christmas?.audio;
    if (chAudio && typeof chAudio.setVolume === 'function') {
      const m = effectiveMaster();
      const combined = clamp01(m * Math.max(mix.sfx, mix.music * 0.9), 0);
      try { chAudio.setVolume(combined); } catch (_) {}
    }
    if (chAudio && typeof chAudio.setMuted === 'function') {
      try { chAudio.setMuted(muted); } catch (_) {}
    }
  }

  function applyBusGains(smoothSec = 0.08) {
    const m = effectiveMaster();
    if (ctx && masterGain && sfxBus && boxBus) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(m, now, smoothSec);
      sfxBus.gain.cancelScheduledValues(now);
      sfxBus.gain.setTargetAtTime(mix.sfx * 0.65, now, smoothSec);
      boxBus.gain.cancelScheduledValues(now);
      boxBus.gain.setTargetAtTime(mix.music * 0.55, now, smoothSec);
    }
    syncChristmasAudioVolume();
  }

  function createNoiseBuffer(audioCtx, seconds = 2.6) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * seconds));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 0.72));
    }
    return buf;
  }

  function initGraph() {
    if (ctx || disposed) return !!ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;

      masterGain = ctx.createGain();
      masterGain.gain.value = effectiveMaster();

      sfxBus = ctx.createGain();
      sfxBus.gain.value = mix.sfx * 0.65;

      boxBus = ctx.createGain();
      boxBus.gain.value = mix.music * 0.55;

      sfxBus.connect(masterGain);
      boxBus.connect(masterGain);
      masterGain.connect(comp);
      comp.connect(ctx.destination);

      noiseBuffer = createNoiseBuffer(ctx, 2.6);

      // 寒夜柔风底层
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.85;
      windGain = ctx.createGain();
      windGain.gain.value = 0.0001;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(sfxBus);
      windSrc.start();

      applyBusGains(0.05);
      return true;
    } catch (_) {
      ctx = null;
      return false;
    }
  }

  function ensureAudioElement(trackId) {
    if (audioPool.has(trackId)) return audioPool.get(trackId);
    const a = new Audio();
    a.preload = 'auto';
    a.loop = false;
    const primaryUrl = trackUrl(trackId, preferredExt);
    const isInlineData = typeof primaryUrl === 'string' && primaryUrl.startsWith('data:');
    if (!isInlineData) a.crossOrigin = 'anonymous';
    a.volume = 0;
    a.src = primaryUrl;
    a.dataset.trackId = trackId;
    a.dataset.inline = isInlineData ? '1' : '0';
    a.dataset.fallbackTried = '0';
    a.dataset.wantPlay = '0';
    a.addEventListener('error', () => {
      if (a.dataset.inline === '1' || String(a.src || '').startsWith('data:')) return;
      if (a.dataset.fallbackTried === '0' && preferredExt === 'ogg' && !isOfflineFile) {
        a.dataset.fallbackTried = '1';
        a.src = trackUrl(trackId, 'mp3');
        a.load();
        // Round 22 P1: 修复 OGG->MP3 回退后漏调 play() 导致切歌卡死无声的缺陷
        if (!disposed && activeEl === a && a.dataset.wantPlay === '1') {
          const retryPlay = () => {
            if (disposed || activeEl !== a || a.dataset.wantPlay !== '1') return;
            const rp = a.play();
            if (rp && typeof rp.catch === 'function') rp.catch(() => {});
          };
          retryPlay();
          a.addEventListener('canplay', retryPlay, { once: true });
        }
      }
    });
    audioPool.set(trackId, a);
    loadedTrackHistory.add(trackId);
    return a;
  }

  function prefetchAdjacentTracks(centerIdx = currentPlaylistIdx) {
    if (disposed || !valleyEntered || isOfflineFile || !PLAYABLE_PLAYLIST.length) return;
    for (const tid of adjacentPrefetchTimers) window.clearTimeout(tid);
    adjacentPrefetchTimers = [];
    const len = PLAYABLE_PLAYLIST.length;
    const base = ((Number(centerIdx) || 0) % len + len) % len;
    const curItem = PLAYABLE_PLAYLIST[base];
    const neighborIndices = [
      (base + 1) % len,
      (base - 1 + len) % len,
    ];
    neighborIndices.forEach((nIdx, order) => {
      const item = PLAYABLE_PLAYLIST[nIdx];
      if (!item) return;
      // Round 51 首屏革命：黑胶唱片严格按需下载（不抢占进谷前 6 秒室外英雄模型带宽），除非当前已在切黑胶歌单
      if (item.group === 'vinyl' && curItem?.group !== 'vinyl') return;
      const delayMs = order === 0 ? 6500 : 12000;
      const tid = window.setTimeout(() => {
        if (disposed || !valleyEntered) return;
        const el = ensureAudioElement(item.id);
        try {
          el.preload = 'auto';
          if (el.readyState === 0) el.load();
        } catch (_) {}
      }, delayMs);
      adjacentPrefetchTimers.push(tid);
    });
  }

  function getCurrentStoryYear() {
    const st = storyEngine?.getState?.();
    if (!st) return 1;
    // 自由模式下按第 1 年丰沛 4 首探索歌单轮换（符合任务书：自由探索也用它们）
    if (!st.enabled) return 1;
    return Math.max(1, Math.min(5, Number(st.year) || 1));
  }

  function getPoolForYear(year) {
    if (year >= 5) return []; // 第 5 年探索基本静默
    if (year === 4) {
      // 第 4 年只剩 You and Me 碎片（高频）与 energy flow
      return [
        { id: TRACK_IDS.youAndMeFrag, weight: 0.58 },
        { id: TRACK_IDS.energyFlow, weight: 0.42 },
      ];
    }
    if (year === 2 || year === 3) {
      // 第 2、3 年 Lawrence 前段退出，You and Me 出现最频繁
      return [
        { id: TRACK_IDS.youAndMe, weight: 0.46 },
        { id: TRACK_IDS.energyFlow, weight: 0.28 },
        { id: TRACK_IDS.aqua, weight: 0.26 },
      ];
    }
    // 第 1 年（含自由模式）：4 首都在，You and Me 出现最频繁
    return [
      { id: TRACK_IDS.youAndMe, weight: 0.40 },
      { id: TRACK_IDS.energyFlow, weight: 0.22 },
      { id: TRACK_IDS.aqua, weight: 0.20 },
      { id: TRACK_IDS.lawrenceIntro, weight: 0.18 },
    ];
  }

  function pickNextExplorationTrack(year) {
    const pool = getPoolForYear(year);
    if (!pool.length) return null;
    if (pool.length === 1) return pool[0].id;
    // 首进山谷优先播《You and Me》奠定主旋律记忆；后续避免同一首连播两次
    if (!lastExploredTrackId) {
      const ynm = pool.find((p) => p.id === TRACK_IDS.youAndMe || p.id === TRACK_IDS.youAndMeFrag);
      if (ynm) return ynm.id;
    }
    const candidates = pool.filter((p) => p.id !== lastExploredTrackId);
    const list = candidates.length ? candidates : pool;
    const sum = list.reduce((acc, it) => acc + it.weight, 0);
    let r = Math.random() * sum;
    for (const it of list) {
      r -= it.weight;
      if (r <= 0) return it.id;
    }
    return list[0].id;
  }

  function prefetchForYearIfNeeded(year) {
    if (!valleyEntered || isOfflineFile || prefetchedYears.has(year)) return;
    prefetchedYears.add(year);
    // 第 5 年不需要探索曲，绝不下多余音频
    if (year >= 5) return;
    const pool = getPoolForYear(year);
    // 后台柔和预热：首曲立刻，其余错峰 12s 懒加载，绝不阻塞主线程或首屏
    pool.forEach((item, idx) => {
      if (idx === 0) return;
      window.setTimeout(() => {
        if (disposed || !valleyEntered) return;
        const curY = getCurrentStoryYear();
        if (curY >= 5) return;
        const el = ensureAudioElement(item.id);
        try { if (el.readyState === 0) el.load(); } catch (_) {}
      }, 6000 + idx * 9000);
    });
  }

  function stopActiveTrack({ immediate = false, fadeOutMs = 450 } = {}) {
    if (bufferingToastTimer) {
      window.clearTimeout(bufferingToastTimer);
      bufferingToastTimer = null;
    }
    if (!activeEl) {
      activeTrackId = null;
      activeOnEnd = null;
      return;
    }
    const el = activeEl;
    clearFadeOutTimer(el);
    el.dataset.wantPlay = '0';
    activeEl.onended = null;
    if (immediate || fadeOutMs <= 20) {
      try { el.pause(); } catch (_) {}
      el.volume = 0;
      activeEl = null;
      activeTrackId = null;
      activeFadeGain = 0;
      activeFadeTarget = 0;
      activeOnEnd = null;
    } else {
      // 平滑淡出并暂停旧轨（手动切歌 120ms 快速淡出，自动过渡维持柔和淡出）
      const startVol = el.volume;
      activeEl = null;
      activeTrackId = null;
      activeFadeGain = 0;
      activeFadeTarget = 0;
      activeOnEnd = null;
      if (startVol > 0.005) {
        let step = 0;
        const steps = fadeOutMs <= 160 ? 6 : 10;
        const stepMs = Math.max(16, Math.round(fadeOutMs / steps));
        const iv = window.setInterval(() => {
          step++;
          const k = Math.max(0, 1 - step / steps);
          try { el.volume = startVol * k; } catch (_) {}
          if (step >= steps) {
            clearFadeOutTimer(el);
            try { el.pause(); } catch (_) {}
          }
        }, stepMs);
        fadeOutTimers.set(el, iv);
      } else {
        try { el.pause(); } catch (_) {}
      }
    }
  }

  function findTrackInfo(trackId) {
    if (!trackId) return null;
    const found = PLAYABLE_PLAYLIST.find((t) => t.id === trackId);
    if (found) return found;
    if (trackId === TRACK_IDS.youAndMeFrag) return { id: trackId, title: '小濑村晶 · You and Me (碎片)', shortTitle: 'You and Me 碎片', group: 'cue', gain: 0.44 };
    if (trackId === TRACK_IDS.lostMyPieces) return { id: trackId, title: '橋本由香利 · Lost my pieces', shortTitle: 'Lost my pieces', group: 'cue', gain: 0.38 };
    if (trackId === TRACK_IDS.aquaMelt) return { id: trackId, title: '坂本龙一 · Aqua (融雪)', shortTitle: 'Aqua 融雪', group: 'cue', gain: 0.52 };
    if (trackId === TRACK_IDS.youAndMeCut) return { id: trackId, title: '小濑村晶 · You and Me (尾声)', shortTitle: 'You and Me 尾声', group: 'cue', gain: 0.56 };
    return { id: trackId, title: trackId, shortTitle: trackId, group: 'exploration', gain: 0.54 };
  }

  function getDisplayTrackInfo() {
    const chAudio = typeof window !== 'undefined' ? window.__christmas?.audio : null;
    if (chAudio?.musicOn && chAudio.currentTrack >= 0) {
      const meta = chAudio.getTrackMetadata?.()?.[chAudio.currentTrack];
      if (meta?.id) return findTrackInfo(meta.id);
    }
    if (activeTrackId) return findTrackInfo(activeTrackId);
    return PLAYABLE_PLAYLIST[currentPlaylistIdx] || PLAYABLE_PLAYLIST[0];
  }

  function emitTrackChange() {
    try {
      const info = getDisplayTrackInfo();
      window.dispatchEvent(new CustomEvent('fsv:audio-track-change', {
        detail: {
          trackId: activeTrackId || info?.id || null,
          title: info?.title || '未播放',
          shortTitle: info?.shortTitle || '未播放',
          group: info?.group || 'exploration',
          loopMode,
          loopLabel: LOOP_MODE_LABELS[loopMode] || '列表循环',
          manualTrackOverride,
          index: currentPlaylistIdx,
          total: PLAYABLE_PLAYLIST.length,
        },
      }));
    } catch (_) {}
  }

  function startTrack(trackId, {
    nextMode = 'exploration',
    fadeInSec = 1.8,
    baseGain = 0.56,
    resetTime = true,
    onEnded = null,
    manual = false,
  } = {}) {
    if (disposed || !unlocked) return false;
    if (!manual && Date.now() < truthSilenceUntil && nextMode !== 'ending') {
      return false;
    }
    if (manual) {
      truthSilenceUntil = 0;
      try { window.__christmas?.audio?.stopMusicBox?.(true); } catch (_) {}
    }
    stopActiveTrack({ immediate: false, fadeOutMs: manual ? 120 : 420 });

    const plIdx = PLAYABLE_PLAYLIST.findIndex((t) => t.id === trackId);
    if (plIdx >= 0) currentPlaylistIdx = plIdx;

    const el = ensureAudioElement(trackId);
    clearFadeOutTimer(el);
    el.dataset.wantPlay = '1';
    if (resetTime) {
      try { el.currentTime = 0; } catch (_) {}
    }
    el.volume = 0;
    activeEl = el;
    activeTrackId = trackId;
    activeBaseGain = baseGain;
    activeFadeGain = manual ? 0.08 : 0.001;
    activeFadeTarget = 1.0;
    activeFadeRate = 1.0 / Math.max(0.08, fadeInSec);
    activeOnEnd = onEnded;
    mode = nextMode;

    el.onended = () => {
      if (activeEl !== el) return;
      const cb = activeOnEnd;
      const endedId = activeTrackId;
      activeEl = null;
      activeTrackId = null;
      activeOnEnd = null;
      activeFadeGain = 0;
      activeFadeTarget = 0;
      if (typeof cb === 'function') {
        cb();
      } else if (mode === 'exploration') {
        if (loopMode === 'single' && endedId) {
          const info = findTrackInfo(endedId);
          startTrack(endedId, {
            nextMode: 'exploration',
            fadeInSec: 0.65,
            baseGain: info?.gain ?? baseGain,
            resetTime: true,
            manual: manualTrackOverride,
          });
        } else if (loopMode === 'list') {
          const nextIdx = (currentPlaylistIdx + 1) % PLAYABLE_PLAYLIST.length;
          const nextItem = PLAYABLE_PLAYLIST[nextIdx];
          currentPlaylistIdx = nextIdx;
          lastExploredTrackId = nextItem.id;
          startTrack(nextItem.id, {
            nextMode: 'exploration',
            fadeInSec: 1.2,
            baseGain: nextItem.gain,
            resetTime: true,
            manual: manualTrackOverride,
          });
        } else {
          enterExplorationGap();
        }
      } else if (mode === 'cue') {
        enterExplorationGap(14, 24);
      }
      emitTrackChange();
    };

    const triggerPlay = () => {
      if (disposed || activeEl !== el || el.dataset.wantPlay !== '1') return;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // 网络慢或解码尚未就绪时不阻塞，先留环境声；若因自动播放限制则待下次交互续播
        });
      }
    };
    triggerPlay();

    // 若曲目尚未完成缓冲，挂载一次性 canplay 就绪即播，且超过 240ms 仍在缓冲时弹轻提示
    if (el.readyState < 3 && (el.dataset.inline === '1' || !isOfflineFile)) {
      const info = findTrackInfo(trackId);
      const onReady = () => {
        if (bufferingToastTimer) {
          window.clearTimeout(bufferingToastTimer);
          bufferingToastTimer = null;
        }
        if (activeEl === el && el.paused && el.dataset.wantPlay === '1') {
          triggerPlay();
        }
      };
      el.addEventListener('canplay', onReady, { once: true });
      if (manual && el.dataset.inline !== '1') {
        bufferingToastTimer = window.setTimeout(() => {
          bufferingToastTimer = null;
          if (!disposed && activeEl === el && el.readyState < 3) {
            window.__merged?.toast?.(`正在缓冲《${info?.shortTitle || trackId}》，就绪后立即播放…`);
          }
        }, 240);
      }
    }

    if (plIdx >= 0) {
      prefetchAdjacentTracks(plIdx);
    }
    emitTrackChange();
    return true;
  }

  function playTrackById(trackId, { manual = true } = {}) {
    if (disposed) return null;
    const item = PLAYABLE_PLAYLIST.find((t) => t.id === trackId) || PLAYABLE_PLAYLIST[0];
    if (!item) return null;
    valleyEntered = true;
    firstValleyFadeDone = true;
    if (!unlocked) unlock({ fromLoaderDismiss: true });
    if (muted) setMuted(false);
    manualTrackOverride = !!manual;
    lastExploredTrackId = item.id;
    currentPlaylistIdx = PLAYABLE_PLAYLIST.indexOf(item);
    startTrack(item.id, {
      nextMode: 'exploration',
      fadeInSec: manual ? 0.20 : 0.85,
      baseGain: item.gain,
      resetTime: true,
      manual: true,
    });
    return item;
  }

  function nextTrack() {
    const baseIdx = activeTrackId
      ? PLAYABLE_PLAYLIST.findIndex((t) => t.id === activeTrackId)
      : currentPlaylistIdx;
    const nextIdx = ((baseIdx >= 0 ? baseIdx : currentPlaylistIdx) + 1) % PLAYABLE_PLAYLIST.length;
    return playTrackById(PLAYABLE_PLAYLIST[nextIdx].id, { manual: true });
  }

  function prevTrack() {
    const baseIdx = activeTrackId
      ? PLAYABLE_PLAYLIST.findIndex((t) => t.id === activeTrackId)
      : currentPlaylistIdx;
    const prevIdx = ((baseIdx >= 0 ? baseIdx : currentPlaylistIdx) - 1 + PLAYABLE_PLAYLIST.length) % PLAYABLE_PLAYLIST.length;
    return playTrackById(PLAYABLE_PLAYLIST[prevIdx].id, { manual: true });
  }

  function setLoopMode(nextMode) {
    const valid = LOOP_MODES.includes(nextMode) ? nextMode : 'list';
    loopMode = valid;
    try { window.localStorage?.setItem(LOOP_MODE_KEY, loopMode); } catch (_) {}
    try { window.__christmas?.audio?.setVinylLoopMode?.(loopMode); } catch (_) {}
    emitTrackChange();
    return loopMode;
  }

  function cycleLoopMode() {
    const idx = LOOP_MODES.indexOf(loopMode);
    return setLoopMode(LOOP_MODES[(idx + 1) % LOOP_MODES.length]);
  }

  function enterExplorationGap(minS = gapMinSec, maxS = gapMaxSec) {
    mode = 'gap';
    gapRemainSec = minS + Math.random() * Math.max(0, maxS - minS);
  }

  function startExplorationCycle({ initialValleyFade = false } = {}) {
    if (disposed || !unlocked || !valleyEntered) return false;
    const st = storyEngine?.getState?.();
    if (st && st.enabled && st.endingChoice) return false;
    const year = getCurrentStoryYear();
    if (year >= 5) {
      stopActiveTrack({ immediate: false });
      mode = 'silence';
      return false;
    }
    const nextId = pickNextExplorationTrack(year);
    if (!nextId) {
      mode = 'silence';
      return false;
    }
    lastExploredTrackId = nextId;
    prefetchForYearIfNeeded(year);
    const fadeSec = initialValleyFade ? 4.0 : 2.2;
    if (initialValleyFade) firstValleyFadeDone = true;
    return startTrack(nextId, {
      nextMode: 'exploration',
      fadeInSec: fadeSec,
      baseGain: year === 4 ? 0.44 : 0.54,
      resetTime: true,
    });
  }

  // ── 音乐盒《You and Me》缺音逐年补全（纯 WebAudio 八音盒音色，不额外下载文件）────
  function clearBoxTimers() {
    for (const t of activeBoxTimers) window.clearTimeout(t);
    activeBoxTimers = [];
  }

  function playMusicBoxNote(midi, when, duration = 1.65, vel = 0.24) {
    if (!ctx || !boxBus || !unlocked || ctx.state !== 'running') return;
    const freq = midiToHz(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 2.002, when);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4200, when);
    lp.frequency.exponentialRampToValueAtTime(1400, when + duration);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vel, when + 0.008);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vel * 0.28), when + duration * 0.38);
    g.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    const g2 = ctx.createGain();
    g2.gain.value = 0.24;
    osc1.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    g.connect(boxBus);
    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + duration + 0.05);
    osc2.stop(when + duration + 0.05);
  }

  function getMissingIndicesForYear(year) {
    const y = Math.max(1, Math.min(5, Number(year) || 1));
    if (y <= 1) return new Set([3, 7, 11, 15]); // Year 1 缺 4 处核心落音
    if (y === 2) return new Set([7, 11, 15]);   // Year 2 补上第 1 处
    if (y === 3) return new Set([15]);          // Year 3 仅缺尾音
    return new Set();                           // Year 4-5 全音补齐
  }

  function playMusicBoxYouAndMe(yearOverride = null) {
    if (!unlocked) unlock({ fromLoaderDismiss: false });
    if (!ctx || !boxBus) return { played: false, missingCount: 0 };
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    clearBoxTimers();
    const y = yearOverride != null ? Number(yearOverride) : getCurrentStoryYear();
    const missing = getMissingIndicesForYear(y);
    const stepSec = 0.44;
    const baseTime = ctx.currentTime + 0.08;
    // 短暂轻压主线探索，让清澈八音盒透出来
    setDialogueDuck(true);
    YOU_AND_ME_BOX_MOTIF.forEach((midi, idx) => {
      if (missing.has(idx)) return; // 刻意留白缺音
      playMusicBoxNote(midi, baseTime + idx * stepSec, idx % 4 === 3 ? 2.1 : 1.5, 0.24);
    });
    const totalMs = Math.round((YOU_AND_ME_BOX_MOTIF.length * stepSec + 1.2) * 1000);
    const tid = window.setTimeout(() => setDialogueDuck(false), totalMs);
    activeBoxTimers.push(tid);
    return { played: true, year: y, missingCount: missing.size, totalNotes: YOU_AND_ME_BOX_MOTIF.length - missing.size };
  }

  // ── 翻页 0.8s 瞬间抽音 + 蜡印翻年碎片 ───────────────────────────────────────
  function triggerPageTurnDuck(durationSec = 0.82) {
    const nowMs = Date.now();
    pageTurnCutUntil = Math.max(pageTurnCutUntil, nowMs + Math.round(durationSec * 1000));
    playPaperRustle(1.0);
    return true;
  }

  function onYearAdvanced(newYear) {
    const y = Math.max(1, Math.min(5, Number(newYear) || 1));
    triggerPageTurnDuck(0.85);
    if (y >= 5) {
      // 进入第 5 年：探索进入静默，仅留纸声
      stopActiveTrack({ immediate: false });
      mode = 'silence';
      return;
    }
    // 蜡印翻年后 0.9s，轻响一下《You and Me》碎片或八音盒补音动机
    window.setTimeout(() => {
      if (disposed || !unlocked || !valleyEntered) return;
      if (Date.now() < truthSilenceUntil) return;
      playMusicBoxYouAndMe(y);
      prefetchForYearIfNeeded(y);
    }, 900);
  }

  // ── 关键场景 Cue：边角账第 3 页桥头灯 / 第 4 页静置 / 真相段 >=3s 静默 ────────
  function playLedgerCue(kind) {
    if (disposed || !unlocked) return false;
    if (kind === 'page4_truth_silence') {
      // 强保至少 3.5 秒纯静默（绝不被任何钢琴顶掉，只留纸声与提灯声）
      truthSilenceUntil = Math.max(truthSilenceUntil, Date.now() + 3800);
      clearBoxTimers();
      stopActiveTrack({ immediate: false });
      mode = 'silence';
      playPaperRustle(0.55);
      return true;
    }
    if (Date.now() < truthSilenceUntil) return false;
    if (kind === 'page3_lantern') {
      return startTrack(TRACK_IDS.lostMyPieces, {
        nextMode: 'cue',
        fadeInSec: 1.5,
        baseGain: 0.38,
        resetTime: true,
      });
    }
    if (kind === 'page4_idle') {
      if (activeTrackId === TRACK_IDS.youAndMeFrag && activeEl && !activeEl.paused) return true;
      return startTrack(TRACK_IDS.youAndMeFrag, {
        nextMode: 'cue',
        fadeInSec: 1.8,
        baseGain: 0.34,
        resetTime: true,
      });
    }
    if (kind === 'page_turn') {
      triggerPageTurnDuck(0.8);
      return true;
    }
    if (kind === 'leave_special') {
      if (mode === 'cue') {
        stopActiveTrack({ immediate: false });
        enterExplorationGap(12, 22);
      }
      return true;
    }
    return false;
  }

  // ── 结局 Cue：合书完整版（可切 You and Me / Lawrence）/ 清晨融雪 Aqua / 翻页戛然而止 ──
  function setEndingBgmPreference(pref) {
    const next = pref === 'lawrence' ? 'lawrence' : 'you_and_me';
    endingBgmPref = next;
    try { window.localStorage?.setItem(ENDING_PREF_KEY, next); } catch (_) {}
    return endingBgmPref;
  }

  function playEndingCue(kind, opts = {}) {
    if (disposed) return false;
    if (!unlocked) unlock({ fromLoaderDismiss: true });
    clearBoxTimers();
    if (kind === 'close_book') {
      const pref = opts.variant || endingBgmPref;
      const trackId = pref === 'lawrence' ? TRACK_IDS.lawrenceFull : TRACK_IDS.youAndMe;
      return startTrack(trackId, {
        nextMode: 'ending',
        fadeInSec: 3.2,
        baseGain: 0.62,
        resetTime: true,
        onEnded: () => {
          // 曲终停、不循环
          mode = 'silence';
        },
      });
    }
    if (kind === 'close_book_melt') {
      // 合书后清晨融雪：《Aqua》开头截段，尾声淡出后只剩清晨环境声
      return startTrack(TRACK_IDS.aquaMelt, {
        nextMode: 'ending',
        fadeInSec: 2.2,
        baseGain: 0.52,
        resetTime: true,
        onEnded: () => {
          mode = 'silence';
        },
      });
    }
    if (kind === 'turn_page') {
      // 翻页结局：《You and Me》乐句未完处停住，不拖尾，只剩纸声
      return startTrack(TRACK_IDS.youAndMeCut, {
        nextMode: 'ending',
        fadeInSec: 0.6,
        baseGain: 0.56,
        resetTime: true,
        onEnded: () => {
          playPaperRustle(0.95);
          mode = 'silence';
        },
      });
    }
    return false;
  }

  // ── 解锁与加载页闸门 ───────────────────────────────────────────────────────
  function unlock({ fromLoaderDismiss = false } = {}) {
    if (disposed) return false;
    const loaderVisible = !!(typeof window !== 'undefined' && window.FirstSnowLoader?.isVisible?.());
    if (loaderVisible && !fromLoaderDismiss) {
      // 任务书硬规矩：加载页绝无 BGM，不绕过浏览器限制，必须等玩家点「进入」后解锁
      return false;
    }
    if (!ctx && !initGraph()) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
    syncChristmasAudioVolume();
    return true;
  }

  function onEnterValley() {
    valleyEntered = true;
    if (!unlock({ fromLoaderDismiss: true })) return false;
    if (!firstValleyFadeDone && mode === 'idle') {
      startExplorationCycle({ initialValleyFade: true });
    }
    prefetchAdjacentTracks(currentPlaylistIdx);
    return true;
  }

  // ── 静音总开关（常驻按钮 + 记住选择）────────────────────────────────────────
  function setMuted(nextMuted) {
    muted = !!nextMuted;
    persistMute();
    applyBusGains(0.05);
    if (activeEl && muted) {
      activeEl.volume = 0;
    }
    try {
      window.dispatchEvent(new CustomEvent('fsv:audio-mute-change', { detail: { muted } }));
    } catch (_) {}
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  // ── 对白闪避（压低约 6 dB，说完 1 秒内恢复）──────────────────────────────────
  function setDialogueDuck(active) {
    if (active) {
      dialogueDuckCount++;
    } else {
      dialogueDuckCount = Math.max(0, dialogueDuckCount - 1);
    }
  }

  function setExternalOverlay(kind, open) {
    if (kind === 'ledger') {
      ledgerOpen = !!open;
      if (!ledgerOpen && mode === 'cue') {
        playLedgerCue('leave_special');
      }
    } else {
      externalOverlayOpen = !!open;
    }
  }

  // ── 拟真环境音效：脚步声、纸页翻动与书外生活隔墙声 ───────────────────────────
  function playFootstep(surface = 'snow', sprint = false) {
    if (!ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return;
    if (effectiveMaster() <= 0.005 || mix.sfx <= 0.005) return;
    const now = ctx.currentTime;
    if (now - lastFootstepAt < (sprint ? 0.26 : 0.38)) return;
    lastFootstepAt = now;

    if (surface === 'wood') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const baseHz = 92 + Math.random() * 24;
      osc.frequency.setValueAtTime(baseHz, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(sprint ? 0.17 : 0.12, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(g);
      g.connect(sfxBus);
      osc.start(now);
      osc.stop(now + 0.13);
    } else {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650 + Math.random() * 550, now);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(sprint ? 0.14 : 0.095, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      src.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      src.start(now, Math.random() * 1.4, 0.17);
    }
  }

  function playPaperRustle(strength = 1.0) {
    if (!ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return;
    if (effectiveMaster() <= 0.005 || mix.sfx <= 0.005) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(820, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.24);
    bp.frequency.exponentialRampToValueAtTime(640, now + 0.62);
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    const peak = Math.min(0.28, 0.18 * strength);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    src.connect(bp);
    bp.connect(g);
    g.connect(sfxBus);
    src.start(now, Math.random() * 1.0, 0.72);
  }

  // Round 17 独立纸声音轨：翻年厚纸 / 生气关天急合 / 指尖三连敲纸 + 圣诞树星星金属细响
  function markPaperPriority(durationSec = 0.85, cueName = 'paper') {
    const nowMs = Date.now();
    paperSoundPriorityUntil = Math.max(paperSoundPriorityUntil, nowMs + Math.round(durationSec * 1000));
    r17PaperCueLog.push({ cue: cueName, at: nowMs });
    if (r17PaperCueLog.length > 24) r17PaperCueLog.shift();
  }

  function playPaperTurnYear(durationSec = 2.6) {
    markPaperPriority(durationSec, 'turn_year');
    if (!ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return true;
    if (effectiveMaster() <= 0.005 || mix.sfx <= 0.005) return true;
    const now = ctx.currentTime;
    // 1) 厚卡纸卷曲摩擦主体（带频扫，音量明显高于风雪）
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(1950, now + durationSec * 0.42);
    bp.frequency.exponentialRampToValueAtTime(520, now + durationSec * 0.92);
    bp.Q.value = 1.15;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.16);
    g.gain.linearRampToValueAtTime(0.36, now + durationSec * 0.68); // 70% 自重下坠摩擦加重
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    src.connect(bp); bp.connect(g); g.connect(sfxBus);
    src.start(now, Math.random() * 0.6);
    src.stop(now + durationSec + 0.05);
    // 2) 落页轻拍（低频纸面落定感）
    const settleT = now + durationSec * 0.82;
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, settleT);
    osc.frequency.exponentialRampToValueAtTime(52, settleT + 0.18);
    og.gain.setValueAtTime(0.0001, settleT);
    og.gain.linearRampToValueAtTime(0.18, settleT + 0.015);
    og.gain.exponentialRampToValueAtTime(0.0001, settleT + 0.22);
    osc.connect(og); og.connect(sfxBus);
    osc.start(settleT); osc.stop(settleT + 0.24);
    return true;
  }

  function playPaperCloseSky() {
    markPaperPriority(0.75, 'close_sky');
    if (!ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return true;
    if (effectiveMaster() <= 0.005 || mix.sfx <= 0.005) return true;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    bp.Q.value = 0.85;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.38, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    src.connect(bp); bp.connect(g); g.connect(sfxBus);
    src.start(now, Math.random() * 0.8, 0.38);
    // 干脆一合的纸脊闷响
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(170, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.18);
    og.gain.setValueAtTime(0.0001, now + 0.04);
    og.gain.linearRampToValueAtTime(0.22, now + 0.055);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
    osc.connect(og); og.connect(sfxBus);
    osc.start(now + 0.04); osc.stop(now + 0.22);
    return true;
  }

  function playPaperTap(tapIndex = 0) {
    markPaperPriority(0.32, `tap_${tapIndex}`);
    if (!ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return true;
    if (effectiveMaster() <= 0.005 || mix.sfx <= 0.005) return true;
    const now = ctx.currentTime;
    const pitchShift = [1.0, 1.08, 0.94][tapIndex % 3] || 1.0;
    // 清脆指尖轻叩硬卡纸（极短 0.09s，清透不闷）
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2150 * pitchShift, now);
    bp.Q.value = 2.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.30, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    src.connect(bp); bp.connect(g); g.connect(sfxBus);
    src.start(now, Math.random() * 1.2, 0.12);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290 * pitchShift, now);
    osc.frequency.exponentialRampToValueAtTime(135 * pitchShift, now + 0.075);
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.16, now + 0.005);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(og); og.connect(sfxBus);
    osc.start(now); osc.stop(now + 0.09);
    return true;
  }

  function playStarChime() {
    markPaperPriority(0.45, 'star_chime');
    if (!ctx || !sfxBus || !unlocked || ctx.state !== 'running') return true;
    if (effectiveMaster() <= 0.005 || mix.sfx <= 0.005) return true;
    const now = ctx.currentTime;
    // 圣诞树顶星被扶正时的轻微金属星铃细响（高次泛音 + 清脆衰减）
    [1760, 2637, 3520].forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, now + idx * 0.018);
      g.gain.setValueAtTime(0.0001, now + idx * 0.018);
      g.gain.linearRampToValueAtTime(0.085 / (idx + 1), now + idx * 0.018 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.018 + 0.65 - idx * 0.12);
      osc.connect(g); g.connect(sfxBus);
      osc.start(now + idx * 0.018);
      osc.stop(now + idx * 0.018 + 0.72);
    });
    return true;
  }

  function setSkyTurnAudioState({ active = null, angryQuietSec = null } = {}) {
    if (typeof active === 'boolean') {
      skyTurnDuckActive = active;
    }
    if (typeof angryQuietSec === 'number') {
      angryQuietUntil = angryQuietSec > 0 ? Date.now() + Math.round(angryQuietSec * 1000) : 0;
    }
    return { skyTurnDuckActive, angryQuietRemainSec: Math.max(0, (angryQuietUntil - Date.now()) / 1000) };
  }

  function playOuterLifeCue(kind) {
    if (disposed || !ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return false;
    if (effectiveMaster() <= 0.005 || mix.sfx <= 0.005) return false;
    const now = ctx.currentTime;
    if (kind !== 'paper_only_year5' && now - lastOuterCueAt < 1.2) return false;
    lastOuterCueAt = now;

    if (kind === 'baby_cry_brief') {
      const osc = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(415, now);
      osc.frequency.exponentialRampToValueAtTime(478, now + 0.28);
      osc.frequency.exponentialRampToValueAtTime(365, now + 1.08);
      vib.frequency.value = 5.4;
      vibGain.gain.value = 11;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);
      bp.type = 'bandpass';
      bp.frequency.value = 560;
      bp.Q.value = 2.4;
      lp.type = 'lowpass';
      lp.frequency.value = 620;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.036, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.018, now + 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      osc.connect(bp);
      bp.connect(lp);
      lp.connect(g);
      g.connect(sfxBus);
      osc.start(now);
      vib.start(now);
      osc.stop(now + 1.22);
      vib.stop(now + 1.22);
      return true;
    }

    if (kind === 'wood_plane') {
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.62;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(420 + i * 35, t);
        bp.frequency.exponentialRampToValueAtTime(760, t + 0.34);
        bp.Q.value = 1.8;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 680;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.055, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        src.connect(bp);
        bp.connect(lp);
        lp.connect(g);
        g.connect(sfxBus);
        src.start(t, Math.random() * 0.8, 0.46);
      }
      return true;
    }

    if (kind === 'family_chatter') {
      const freqs = [178, 224, 286];
      freqs.forEach((baseHz, i) => {
        const t = now + i * 0.34;
        const osc = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modG = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(baseHz, t);
        osc.frequency.linearRampToValueAtTime(baseHz * (i % 2 === 0 ? 1.07 : 0.94), t + 1.2);
        mod.frequency.value = 3.2 + i * 0.9;
        modG.gain.value = 9;
        mod.connect(modG);
        modG.connect(osc.frequency);
        lp.type = 'lowpass';
        lp.frequency.value = 460;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.022, t + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
        osc.connect(lp);
        lp.connect(g);
        g.connect(sfxBus);
        osc.start(t);
        mod.start(t);
        osc.stop(t + 1.6);
        mod.stop(t + 1.6);
      });
      return true;
    }

    if (kind === 'paper_only_year5') {
      playPaperRustle(0.42);
      year5PaperTimer = 8.5;
      return true;
    }
    return false;
  }

  function setRefusalMute(active) {
    refusalMuted = !!active;
  }

  // ── 切后台 / 锁屏暂停，回来从断点续播不重头 ────────────────────────────────
  function handleVisibilityChange() {
    if (disposed) return;
    const hidden = document.visibilityState === 'hidden';
    if (hidden) {
      if (pausedByVisibility) return;
      pausedByVisibility = true;
      visibilityHadPlaying = !!(activeEl && !activeEl.paused);
      visibilityResumeTime = activeEl ? activeEl.currentTime : 0;
      if (activeEl && !activeEl.paused) {
        try { activeEl.pause(); } catch (_) {}
      }
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
      // 同步暂停室内留声机（保持原 currentTime 不断点重头）
      window.__christmas?.audio?.pauseForBackground?.();
    } else if (pausedByVisibility) {
      pausedByVisibility = false;
      if (unlocked && ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (activeEl && visibilityHadPlaying && !muted) {
        try {
          if (Math.abs(activeEl.currentTime - visibilityResumeTime) > 0.5) {
            activeEl.currentTime = visibilityResumeTime;
          }
          activeEl.play().catch(() => {});
        } catch (_) {}
      }
      window.__christmas?.audio?.resumeFromBackground?.();
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  // ── 主帧更新：探索状态机、空档倒计时、对白/翻页/留声机闪避、风雪与脚步 ─────────
  function update(dt, { indoor = false, onBridge = false, moveSpeed = 0, grounded = true, windStrength = 0.45 } = {}) {
    if (disposed || !unlocked || pausedByVisibility) return;
    const safeDt = Math.min(0.2, Math.max(0, dt || 0.016));
    const nowMs = Date.now();
    const stNow = storyEngine?.getState?.();
    const isStoryYear5Quiet = !!(stNow && stNow.enabled && stNow.year >= 5 && !stNow.endingChoice);
    const vinylPlaying = !!(indoor && window.__christmas?.audio?.musicOn);
    const inTruthSilence = nowMs < truthSilenceUntil;
    const inPageTurnCut = nowMs < pageTurnCutUntil;
    const overlayMuted = !!(
      externalOverlayOpen ||
      window.__snowglobeModalOpen ||
      (window.__papercraftBookOpen && !window.__ledgerBookOpen)
    );

    // 1. 第 5 年静默保护（非结局且非玩家手动点播时自动停掉任何探索轨）
    if (isStoryYear5Quiet && mode === 'exploration' && !manualTrackOverride) {
      stopActiveTrack({ immediate: false });
      mode = 'silence';
    }

    // 2. 探索空档 20-40 秒倒计时（留声机播歌、真相静默、原立体书/水晶球弹窗打开期间不倒计时）
    if (mode === 'gap' && valleyEntered && !isStoryYear5Quiet && !vinylPlaying && !inTruthSilence && !overlayMuted) {
      gapRemainSec -= safeDt;
      if (gapRemainSec <= 0) {
        startExplorationCycle({ initialValleyFade: false });
      }
    }

    // 3. 活跃音轨平滑包络与多维闪避
    // 对白压低约 6 dB (0.50)，说完 1 秒内恢复（~0.6s 平滑上升）
    const targetDialogueDuck = dialogueDuckCount > 0 ? 0.50 : 1.0;
    const duckSpeed = targetDialogueDuck < dialogueDuckCur ? 5.5 : 1.75; // 压低快、恢复约 0.6-0.9s
    dialogueDuckCur += (targetDialogueDuck - dialogueDuckCur) * Math.min(1, safeDt * duckSpeed);

    // Round 17 翻天捏角 BGM 压低 6 dB (0.50)，落页后平滑恢复
    const targetSkyDuck = skyTurnDuckActive ? 0.50 : 1.0;
    const skyDuckSpeed = targetSkyDuck < skyTurnDuckCur ? 7.0 : 2.1;
    skyTurnDuckCur += (targetSkyDuck - skyTurnDuckCur) * Math.min(1, safeDt * skyDuckSpeed);

    if (activeEl) {
      if (activeFadeGain < activeFadeTarget) {
        activeFadeGain = Math.min(activeFadeTarget, activeFadeGain + activeFadeRate * safeDt);
      } else if (activeFadeGain > activeFadeTarget) {
        activeFadeGain = Math.max(activeFadeTarget, activeFadeGain - activeFadeRate * safeDt);
      }

      let envDuck = 1.0;
      if (vinylPlaying && mode !== 'ending') envDuck = 0.0;
      else if (overlayMuted && mode === 'exploration') envDuck = 0.0;
      else if (inTruthSilence && mode !== 'ending') envDuck = 0.0;
      else if (inPageTurnCut) envDuck = 0.02;
      else if (refusalMuted && mode !== 'ending') envDuck = 0.22;
      else if (indoor && mode === 'exploration') envDuck = manualTrackOverride ? 0.86 : 0.68;

      const finalVol = clamp01(
        effectiveMaster() * mix.music * activeBaseGain * activeFadeGain * dialogueDuckCur * skyTurnDuckCur * envDuck,
        0
      );
      activeEl.volume = finalVol;
    }

    // 4. 寒夜柔风（室外随风速呼吸；室内轻退；翻天压低 50%；指尖触纸纸声优先；生气关天 30s 风雪变薄仅余纸声）
    const inAngryQuiet = nowMs < angryQuietUntil || refusalMuted;
    const inPaperPriority = nowMs < paperSoundPriorityUntil;
    if (ctx && ctx.state === 'running' && windGain && windFilter) {
      const chWindActive = !!(window.__christmas?.audio?.windSource);
      const baseWind = chWindActive ? 0.014 : 0.052;
      let targetGain = indoor ? baseWind * 0.22 : baseWind * (0.55 + clamp01(windStrength, 0.4) * 0.85);
      if (isStoryYear5Quiet) targetGain *= 0.25;
      if (skyTurnDuckActive) targetGain *= 0.50;
      if (inPaperPriority) targetGain *= 0.42;
      if (inAngryQuiet) targetGain *= 0.18;
      // 纸声先停、风雪稍缓回升（上升时间常数 0.72s，压低 0.12s）
      const tc = (skyTurnDuckActive || inPaperPriority || inAngryQuiet) ? 0.14 : 0.72;
      windGain.gain.setTargetAtTime(targetGain, ctx.currentTime, tc);
      windFilter.frequency.setTargetAtTime(indoor ? 180 : (290 + clamp01(windStrength, 0.4) * 260), ctx.currentTime, 0.45);
    }
    if (isStoryYear5Quiet) {
      year5PaperTimer -= safeDt;
      if (year5PaperTimer <= 0) {
        year5PaperTimer = 9.5 + Math.random() * 6.5;
        playPaperRustle(0.32);
      }
    }

    // 5. 脚步声节拍（室外雪地踩雪声已由 snowvalley.js 落脚印瞬间统一触发，此处仅自动播放室内/木桥 wood 脚步声，消除双声叠响）
    if (grounded && moveSpeed > 0.35 && (indoor || onBridge)) {
      footstepDistAccum += moveSpeed * safeDt;
      const stride = moveSpeed > 4.2 ? 1.55 : 1.38;
      if (footstepDistAccum >= stride) {
        footstepDistAccum = 0;
        playFootstep('wood', moveSpeed > 4.2);
      }
    } else {
      footstepDistAccum = Math.min(footstepDistAccum, 0.85);
    }
  }

  function setChannel(channel, value) {
    if (!(channel in mix)) return mix[channel];
    mix[channel] = clamp01(value, mix[channel]);
    persistMix();
    applyBusGains(0.06);
    return mix[channel];
  }

  function getState() {
    return {
      unlocked,
      valleyEntered,
      muted,
      mode,
      activeTrackId,
      activeCurrentTime: activeEl ? Number(activeEl.currentTime.toFixed(2)) : 0,
      activePaused: activeEl ? !!activeEl.paused : true,
      activeVolume: activeEl ? Number(activeEl.volume.toFixed(3)) : 0,
      gapRemainSec: Number(gapRemainSec.toFixed(1)),
      dialogueDuckActive: dialogueDuckCount > 0,
      dialogueDuckCur: Number(dialogueDuckCur.toFixed(3)),
      inTruthSilence: Date.now() < truthSilenceUntil,
      inPageTurnCut: Date.now() < pageTurnCutUntil,
      skyTurnDuckActive,
      skyTurnDuckCur: Number(skyTurnDuckCur.toFixed(3)),
      angryQuietRemainSec: Number(Math.max(0, (angryQuietUntil - Date.now()) / 1000).toFixed(1)),
      r17PaperCueLog: r17PaperCueLog.slice(-8),
      endingBgmPref,
      loopMode,
      loopLabel: LOOP_MODE_LABELS[loopMode] || '列表循环',
      manualTrackOverride,
      currentTrackInfo: getDisplayTrackInfo(),
      playlistLength: PLAYABLE_PLAYLIST.length,
      preferredExt,
      year: getCurrentStoryYear(),
      loadedTracks: Array.from(loadedTrackHistory),
      pooledReadyStates: Object.fromEntries(Array.from(audioPool.entries()).map(([id, a]) => [id, a.readyState])),
      mix: { ...mix },
      contextState: ctx?.state || 'uninitialized',
    };
  }

  const api = {
    unlock,
    onEnterValley,
    update,
    setMuted,
    toggleMute,
    isMuted: () => muted,
    setDialogueDuck,
    setExternalOverlay,
    triggerPageTurnDuck,
    onYearAdvanced,
    playMusicBoxYouAndMe,
    playLedgerCue,
    playEndingCue,
    setEndingBgmPreference,
    getEndingBgmPreference: () => endingBgmPref,
    playTrackById,
    nextTrack,
    prevTrack,
    setLoopMode,
    cycleLoopMode,
    getLoopMode: () => loopMode,
    getLoopLabel: () => LOOP_MODE_LABELS[loopMode] || '列表循环',
    getPlaylist: () => PLAYABLE_PLAYLIST.map((t, i) => ({ ...t, index: i })),
    getCurrentTrackInfo: getDisplayTrackInfo,
    notifyExternalTrackChange: emitTrackChange,
    startExplorationCycle,
    playFootstep,
    playPaperRustle,
    playPaperTurnYear,
    playPaperCloseSky,
    playPaperTap,
    playStarChime,
    setSkyTurnAudioState,
    playOuterLifeCue,
    setRefusalMute,
    setMaster: (v) => setChannel('master', v),
    setMusic: (v) => setChannel('music', v),
    setSfx: (v) => setChannel('sfx', v),
    setChannel,
    getMix: () => ({ ...mix }),
    getState,
    // 验收辅助接口（不改变正式运行默认 20-40s 参数）
    _testSimulateTrackEnd: () => {
      if (activeEl && typeof activeEl.onended === 'function') activeEl.onended();
    },
    _testSkipGap: () => {
      if (mode === 'gap') gapRemainSec = 0.05;
    },
    dispose() {
      disposed = true;
      clearBoxTimers();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      stopActiveTrack({ immediate: true });
      for (const el of audioPool.values()) {
        try { el.pause(); el.src = ''; } catch (_) {}
      }
      audioPool.clear();
      try { ctx?.close?.(); } catch (_) {}
    },
  };

  if (typeof window !== 'undefined') {
    window.__fsvAudio = api;
  }
  return api;
}
