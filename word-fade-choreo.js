/**
 * 《初雪山谷》「单词消失四词整合」独立演出模块
 * - 严格“一词一处、永不连排”，统一挂载在主窗口顶层，跨 iframe 无缝衔接 8s 慢合书
 * - 死锁每个字母原始槽位（独立 span，绝不 display:none 或折叠宽度），保留词始终钉死原横向坐标
 * - 350ms 防误触保护期 + 之后点击/Esc 跳过（严格 stopPropagation + preventDefault 防穿透）
 * - 支持 prefers-reduced-motion: reduce、window.__FSV_WORD_FADE_ENABLED 与 ?wordFade=0 一键回滚
 */

export const WORD_FADE_NODES = Object.freeze({
  truth_reveal: Object.freeze({
    node: 'truth_reveal',
    word: 'believe',
    keepIndices: Object.freeze([2, 3, 4]), // lie
    durationMs: 2400,
    holdMs: 1100,
    exitMs: 520,
    staggerMs: 120,
    placement: 'center',
    veil: true,
    modal: true,
    sinkPx: 0,
    enabled: true,
    chineseWhisper: '以为是真的那页，原来只是被写进来的',
  }),
  ending_close_book: Object.freeze({
    node: 'ending_close_book',
    word: 'remember',
    keepIndices: Object.freeze([2, 3]), // me
    durationMs: 3600,
    holdMs: 1500,
    exitMs: 1800, // 与主窗口 8s 慢合书前 1.8s 纸背压暗同步溶入纸纹
    staggerMs: 125,
    placement: 'lower-third',
    veil: false,
    modal: true,
    sinkPx: 2,
    enabled: true,
    chineseWhisper: '合上之前，只留这一笔',
  }),
  year5_opening: Object.freeze({
    node: 'year5_opening',
    word: 'alone',
    keepIndices: Object.freeze([2, 3, 4]), // one
    durationMs: 2200,
    holdMs: 1000,
    exitMs: 600,
    staggerMs: 120,
    placement: 'center-upper',
    veil: false,
    modal: false,
    sinkPx: 0,
    enabled: true,
    chineseWhisper: '第五年的雪，落得比前四年更轻',
  }),
  traveler_or_teddy_farewell: Object.freeze({
    node: 'traveler_or_teddy_farewell',
    word: 'friend',
    keepIndices: Object.freeze([3, 4, 5]), // end
    durationMs: 2400,
    holdMs: 1200,
    exitMs: 600,
    staggerMs: 120,
    placement: 'center',
    veil: false,
    modal: false,
    sinkPx: 0,
    enabled: false, // 仅预留接口，默认关闭、不挂载 UI
    chineseWhisper: '',
  }),
});

const GUARD_MS = 350;

function readInitialEnabled() {
  if (typeof window === 'undefined') return false;
  try {
    const qs = new URLSearchParams(window.location.search || '');
    const p = qs.get('wordFade');
    if (p === '0' || p === 'false' || p === 'off') {
      window.__FSV_WORD_FADE_ENABLED = false;
      return false;
    }
  } catch (_) {}
  if (typeof window.__FSV_WORD_FADE_ENABLED === 'boolean') {
    return window.__FSV_WORD_FADE_ENABLED;
  }
  window.__FSV_WORD_FADE_ENABLED = true;
  return true;
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

export function createWordFadeChoreo() {
  readInitialEnabled();

  let rootEl = null;
  let stageEl = null;
  let wordEl = null;
  let whisperEl = null;

  let activeRun = null;
  let runSeq = 0;

  function ensureDom() {
    if (rootEl) return rootEl;
    if (typeof document === 'undefined' || !document.body) return null;
    rootEl = document.createElement('div');
    rootEl.id = 'fsv-word-fade-overlay';
    rootEl.className = 'fsv-wf-root';
    rootEl.setAttribute('role', 'status');
    rootEl.setAttribute('aria-live', 'polite');
    rootEl.hidden = true;

    stageEl = document.createElement('div');
    stageEl.className = 'fsv-wf-stage';

    wordEl = document.createElement('div');
    wordEl.className = 'fsv-wf-word';

    whisperEl = document.createElement('p');
    whisperEl.className = 'fsv-wf-whisper';

    stageEl.append(wordEl, whisperEl);
    rootEl.appendChild(stageEl);
    document.body.appendChild(rootEl);

    // 防穿透拦截：保护期内吸收点击，350ms 后允许点击跳过（绝不透传底层 3D/机关/二次合书）
    const onPointer = (ev) => {
      if (!activeRun || !activeRun.cfg.modal) return;
      ev.stopPropagation();
      ev.preventDefault();
      if (performance.now() < activeRun.guardUntil) return;
      finishActiveRun({ skipped: true });
    };
    rootEl.addEventListener('pointerdown', onPointer, true);
    rootEl.addEventListener('click', onPointer, true);

    window.addEventListener('keydown', (ev) => {
      if (!activeRun) return;
      if (ev.code === 'Escape') {
        ev.stopPropagation();
        ev.preventDefault();
        if (performance.now() < activeRun.guardUntil) return;
        finishActiveRun({ skipped: true });
      }
    }, true);

    return rootEl;
  }

  function clearTimers(run) {
    if (!run) return;
    if (run.settleTimer) clearTimeout(run.settleTimer);
    if (run.whisperTimer) clearTimeout(run.whisperTimer);
    if (run.exitTimer) clearTimeout(run.exitTimer);
    if (run.doneTimer) clearTimeout(run.doneTimer);
    run.settleTimer = null;
    run.whisperTimer = null;
    run.exitTimer = null;
    run.doneTimer = null;
  }

  function finalizeCleanup(run, { skipped = false } = {}) {
    if (!run || run.finalized) return;
    run.finalized = true;
    clearTimers(run);
    if (rootEl) {
      rootEl.classList.remove('is-visible', 'is-animating', 'is-settled', 'is-exiting', 'is-whisper-visible', 'has-veil', 'is-modal', 'is-lower-third', 'is-center-upper');
      rootEl.hidden = true;
      rootEl.dataset.node = '';
      rootEl.dataset.phase = 'idle';
    }
    if (activeRun === run) activeRun = null;
    if (!run.beginExitFired) {
      run.beginExitFired = true;
      try { run.onBeginExit?.({ node: run.cfg.node, skipped }); } catch (_) {}
    }
    try { run.onComplete?.({ node: run.cfg.node, skipped }); } catch (_) {}
    run.resolve?.({ played: true, skipped, node: run.cfg.node });
  }

  function beginExitPhase(run, { skipped = false } = {}) {
    if (!run || run.exiting || run.finalized) return;
    run.exiting = true;
    clearTimers(run);
    if (rootEl) {
      rootEl.classList.remove('is-animating');
      rootEl.classList.add('is-settled', 'is-exiting');
      rootEl.dataset.phase = 'exiting';
    }
    if (!run.beginExitFired) {
      run.beginExitFired = true;
      try { run.onBeginExit?.({ node: run.cfg.node, skipped }); } catch (_) {}
    }
    const exitDur = skipped ? Math.min(260, run.cfg.exitMs) : (prefersReducedMotion() ? 120 : run.cfg.exitMs);
    if (rootEl) rootEl.style.setProperty('--wf-exit-ms', `${exitDur}ms`);
    run.doneTimer = setTimeout(() => finalizeCleanup(run, { skipped }), exitDur + 30);
  }

  function finishActiveRun({ skipped = false } = {}) {
    if (!activeRun) return;
    beginExitPhase(activeRun, { skipped });
  }

  function isEnabled() {
    if (typeof window !== 'undefined' && typeof window.__FSV_WORD_FADE_ENABLED === 'boolean') {
      return window.__FSV_WORD_FADE_ENABLED;
    }
    return true;
  }

  /**
   * 触发指定节点的单词消失演出
   * @param {string} nodeKey - 'truth_reveal' | 'ending_close_book' | 'year5_opening' | 'traveler_or_teddy_farewell'
   * @param {{ onBeginExit?: Function, onComplete?: Function, onAudioCue?: Function, chineseWhisper?: string }} opts
   */
  function play(nodeKey, opts = {}) {
    const cfg = WORD_FADE_NODES[nodeKey];
    // 禁用、未知节点或总开关关闭：不挂载 UI，直接平滑放行回调
    if (!cfg || !cfg.enabled || !isEnabled()) {
      try { opts.onBeginExit?.({ node: nodeKey, skipped: true, disabled: true }); } catch (_) {}
      try { opts.onComplete?.({ node: nodeKey, skipped: true, disabled: true }); } catch (_) {}
      return Promise.resolve({ played: false, disabled: true, node: nodeKey });
    }

    // 防止重叠连排：若已有前序演出未完，立即收尾清理
    if (activeRun) {
      finalizeCleanup(activeRun, { skipped: true });
    }

    const el = ensureDom();
    if (!el) {
      try { opts.onBeginExit?.({ node: nodeKey, skipped: true }); } catch (_) {}
      try { opts.onComplete?.({ node: nodeKey, skipped: true }); } catch (_) {}
      return Promise.resolve({ played: false, node: nodeKey });
    }

    const reduced = prefersReducedMotion();
    const keepSet = new Set(cfg.keepIndices);
    const chars = Array.from(cfg.word);
    const fadeIndices = chars.map((_, i) => i).filter((i) => !keepSet.has(i));
    const fadeOrderMap = new Map();
    // 从外向内/自然阅读错峰 110–130ms
    fadeIndices.forEach((charIdx, orderIdx) => {
      fadeOrderMap.set(charIdx, orderIdx * (cfg.staggerMs || 120));
    });

    const maxDelay = fadeIndices.length > 0 ? (fadeIndices.length - 1) * (cfg.staggerMs || 120) : 0;
    const singleFadeDur = Math.max(850, cfg.durationMs - maxDelay);

    wordEl.innerHTML = '';
    chars.forEach((ch, idx) => {
      const sp = document.createElement('span');
      sp.className = `fsv-wf-ch ${keepSet.has(idx) ? 'is-keep' : 'is-fade'}`;
      sp.textContent = ch;
      sp.dataset.charIndex = String(idx);
      if (!keepSet.has(idx)) {
        sp.style.setProperty('--wf-delay', `${fadeOrderMap.get(idx) || 0}ms`);
      }
      wordEl.appendChild(sp);
    });

    const whisperText = typeof opts.chineseWhisper === 'string' ? opts.chineseWhisper : (cfg.chineseWhisper || '');
    whisperEl.textContent = whisperText;

    el.className = 'fsv-wf-root';
    if (cfg.veil) el.classList.add('has-veil');
    if (cfg.modal) el.classList.add('is-modal');
    if (cfg.placement === 'lower-third') el.classList.add('is-lower-third');
    if (cfg.placement === 'center-upper') el.classList.add('is-center-upper');

    el.style.setProperty('--wf-fade-dur', `${singleFadeDur}ms`);
    el.style.setProperty('--wf-keep-dur', `${cfg.durationMs}ms`);
    el.style.setProperty('--wf-sink', `${cfg.sinkPx || 0}px`);
    el.style.setProperty('--wf-exit-ms', `${cfg.exitMs}ms`);
    el.dataset.node = cfg.node;
    el.dataset.word = cfg.word;
    el.dataset.kept = chars.filter((_, i) => keepSet.has(i)).join('');
    el.dataset.phase = reduced ? 'settled' : 'animating';
    el.hidden = false;

    let resolvePromise = null;
    const donePromise = new Promise((r) => { resolvePromise = r; });

    const run = {
      id: ++runSeq,
      cfg,
      reduced,
      startedAt: performance.now(),
      guardUntil: performance.now() + GUARD_MS,
      onBeginExit: opts.onBeginExit || null,
      onComplete: opts.onComplete || null,
      onAudioCue: opts.onAudioCue || null,
      beginExitFired: false,
      exiting: false,
      finalized: false,
      settleTimer: null,
      whisperTimer: null,
      exitTimer: null,
      doneTimer: null,
      resolve: resolvePromise,
    };
    activeRun = run;

    // 强制重排一帧后启动过渡
    void el.offsetWidth;
    el.classList.add('is-visible');

    if (reduced) {
      el.classList.add('is-settled');
      if (whisperText) el.classList.add('is-whisper-visible');
      run.exitTimer = setTimeout(() => {
        try { run.onAudioCue?.('page_turn_soft'); } catch (_) {}
        beginExitPhase(run, { skipped: false });
      }, Math.max(900, cfg.holdMs));
    } else {
      el.classList.add('is-animating');
      // 在洇散完成约 72% 时轻轻浮现底部淡墨中文余韵
      if (whisperText) {
        run.whisperTimer = setTimeout(() => {
          if (activeRun === run && !run.exiting) {
            el.classList.add('is-whisper-visible');
          }
        }, Math.round(cfg.durationMs * 0.72));
      }
      // 洇散完成：移除 is-animating（释放 will-change），进入 is-settled 定格期
      run.settleTimer = setTimeout(() => {
        if (activeRun !== run || run.exiting) return;
        el.classList.remove('is-animating');
        el.classList.add('is-settled');
        el.dataset.phase = 'hold';
      }, cfg.durationMs + 40);

      // 定格结束：轻放翻页/融雪纸声并进入淡出收尾
      run.exitTimer = setTimeout(() => {
        if (activeRun !== run || run.exiting) return;
        try { run.onAudioCue?.('page_turn_soft'); } catch (_) {}
        beginExitPhase(run, { skipped: false });
      }, cfg.durationMs + cfg.holdMs);
    }

    return donePromise;
  }

  const api = {
    play,
    skip: () => finishActiveRun({ skipped: true }),
    isEnabled,
    setEnabled: (v) => {
      if (typeof window !== 'undefined') window.__FSV_WORD_FADE_ENABLED = !!v;
      if (!v && activeRun) finalizeCleanup(activeRun, { skipped: true });
    },
    getConfig: () => WORD_FADE_NODES,
    getState: () => ({
      enabled: isEnabled(),
      active: !!activeRun,
      node: activeRun?.cfg?.node || null,
      phase: rootEl?.dataset?.phase || 'idle',
      reducedMotion: prefersReducedMotion(),
      guardRemainingMs: activeRun ? Math.max(0, Math.round(activeRun.guardUntil - performance.now())) : 0,
    }),
  };

  if (typeof window !== 'undefined') {
    window.__fsvWordFade = api;
  }
  return api;
}
