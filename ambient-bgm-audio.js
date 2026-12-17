/**
 * 《初雪山谷 · 致一夜后的你》五阶段渐进 BGM + 拟真环境音效 + 三轨音量总控引擎
 * - 零外部资源依赖（offline single-file 100% 可用），同时支持可选懒加载 ./assets/audio/*.mp3 覆盖
 * - 五阶段编曲随剧情演进：
 *   1) Year 1: 清澈八音盒高音碎片与留白
 *   2) Year 2-3: 暖音毡槌钢琴加入，乐句尾刻意缺拍/缺主音
 *   3) Year 4-5: 补齐缺音 + 温暖低通弦乐 Pad 铺底
 *   4) close_book: 完整温暖大调钢琴和弦与余韵渐弱
 *   5) turn_page: 旋律爬升处柔顺截断，退回雪夜风声与偶发单音
 * - 与室内黑胶留声机自动闪避（ducking），绝不串音打架
 * - 拟真脚步声（雪地咯吱 vs 木桥/木屋地板踏木）、寒夜微风、天际巨手翻页纸响
 */

const STORAGE_KEY = 'fsv_audio_mix_v1';

const DEFAULT_MIX = {
  master: 0.78,
  music: 0.68,
  sfx: 0.76,
};

function clamp01(v, fallback = 0.75) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// D 大调 / B 小调温暖冬夜母题（Celtic / Nordic Felt Piano & Celesta 风格）
// null 表示休止留白，负数仅用于标记“缺音休止位”
const PHRASE_STEPS = {
  // Stage 1 (Year 1): 极简八音盒碎片，留白较多
  1: {
    stepSec: 0.62,
    melody: [74, null, 78, null, 81, null, null, null, 76, null, 74, null, 71, null, null, null],
    bass:   [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    pad: null,
  },
  // Stage 2 (Year 2-3): 毡槌钢琴浮现，但第 7/15 拍主音刻意“缺失”留悬念
  2: {
    stepSec: 0.54,
    melody: [74, 78, 81, null, 79, 78, null, null, 76, 74, 71, null, 73, null, null, null],
    bass:   [50, null, null, null, 57, null, null, null, 47, null, null, null, 55, null, null, null],
    pad: null,
  },
  // Stage 3 (Year 4-5): 缺失音补齐 + 柔和弦乐 Pad 托底
  3: {
    stepSec: 0.50,
    melody: [74, 78, 81, 86, 85, 81, 78, null, 76, 79, 83, 81, 78, 76, 74, null],
    bass:   [50, null, 57, null, 54, null, 57, null, 47, null, 54, null, 55, null, 57, null],
    pad:    [50, 57, 62, 66], // Dmaj7 warm strings
  },
  // Stage 4 (close_book 合书结局): 温暖明亮大调完整句与渐弱余韵
  4: {
    stepSec: 0.58,
    melody: [74, 78, 81, 86, 85, 81, 86, null, 83, 81, 78, 76, 74, 78, 86, null],
    bass:   [50, null, 57, 62, 54, null, 57, null, 55, null, 59, 62, 50, null, 57, null],
    pad:    [50, 57, 62, 66, 69],
  },
  // Stage 5 (turn_page 再翻一页): 爬升至半途轻柔截断，留给雪夜微风
  5: {
    stepSec: 0.66,
    melody: [74, null, 78, null, 81, null, null, null, null, null, 76, null, null, null, null, null],
    bass:   [50, null, null, null, null, null, null, null, 47, null, null, null, null, null, null, null],
    pad:    [47, 54, 59], // Bm hollow wind pad
  },
};

export function createAmbientBgmAudio({ storyEngine = null } = {}) {
  const mix = { ...DEFAULT_MIX };
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      mix.master = clamp01(parsed.master, DEFAULT_MIX.master);
      mix.music = clamp01(parsed.music, DEFAULT_MIX.music);
      mix.sfx = clamp01(parsed.sfx, DEFAULT_MIX.sfx);
    }
  } catch (_) {}

  let ctx = null;
  let masterGain = null;
  let musicBus = null;
  let musicDuckGain = null;
  let sfxBus = null;
  let windGain = null;
  let windFilter = null;
  let noiseBuffer = null;
  let unlocked = false;
  let disposed = false;

  let currentStage = 1;
  let stepIndex = 0;
  let nextNoteAt = 0;
  let stepAccum = 0;
  let lastFootstepAt = 0;
  let footstepDistAccum = 0;
  let padVoices = [];
  let activePadStage = 0;
  let refusalMuted = false;
  let year5PaperTimer = 7.5;
  let lastOuterCueAt = -99;

  // 可选外部 MP3 懒加载覆盖（不阻塞、无文件时静默使用内置编曲引擎）
  let extBgmEl = null;
  let extBgmActive = false;
  let extBgmChecked = false;

  function persistMix() {
    try {
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(mix));
    } catch (_) {}
  }

  function syncChristmasAudioVolume() {
    const chAudio = window.__christmas?.audio;
    if (chAudio && typeof chAudio.setVolume === 'function') {
      const combined = clamp01(mix.master * Math.max(mix.sfx, mix.music * 0.85), 0.7);
      try { chAudio.setVolume(combined); } catch (_) {}
    }
  }

  function applyBusGains(smoothSec = 0.08) {
    if (ctx && masterGain && musicBus && sfxBus) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(mix.master, now, smoothSec);
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setTargetAtTime(mix.music * 0.42, now, smoothSec);
      sfxBus.gain.cancelScheduledValues(now);
      sfxBus.gain.setTargetAtTime(mix.sfx * 0.65, now, smoothSec);
    }
    if (extBgmEl) {
      extBgmEl.volume = clamp01(mix.master * mix.music * 0.55, 0.35);
    }
    syncChristmasAudioVolume();
  }

  function createNoiseBuffer(audioCtx, seconds = 2.5) {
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
      masterGain.gain.value = mix.master;

      musicBus = ctx.createGain();
      musicBus.gain.value = mix.music * 0.42;
      musicDuckGain = ctx.createGain();
      musicDuckGain.gain.value = 1.0;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = mix.sfx * 0.65;

      musicBus.connect(musicDuckGain);
      musicDuckGain.connect(masterGain);
      sfxBus.connect(masterGain);
      masterGain.connect(comp);
      comp.connect(ctx.destination);

      noiseBuffer = createNoiseBuffer(ctx, 2.6);

      // 寒夜微风柔和底层（极低存在感，避免干扰沉浸）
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

      nextNoteAt = ctx.currentTime + 0.5;
      applyBusGains(0.05);
      return true;
    } catch (_) {
      ctx = null;
      return false;
    }
  }

  function tryProbeExternalBgm() {
    if (extBgmChecked || typeof window === 'undefined' || window.location.protocol === 'file:') return;
    extBgmChecked = true;
    // 若站内存在用户手工放入的定制曲目，优先懒加载播放；否则静默沿用内置 WebAudio 编曲
    fetch('./assets/audio/bgm_you_and_me.mp3', { method: 'HEAD' }).then((resp) => {
      if (!resp.ok || disposed) return;
      const a = new Audio('./assets/audio/bgm_you_and_me.mp3');
      a.loop = true;
      a.preload = 'auto';
      a.volume = clamp01(mix.master * mix.music * 0.55, 0.35);
      extBgmEl = a;
      if (unlocked) {
        a.play().then(() => { extBgmActive = true; }).catch(() => {});
      }
    }).catch(() => {});
  }

  function unlock() {
    if (disposed) return false;
    if (!ctx && !initGraph()) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
    tryProbeExternalBgm();
    if (extBgmEl && extBgmEl.paused && extBgmActive) {
      extBgmEl.play().catch(() => {});
    }
    syncChristmasAudioVolume();
    return true;
  }

  // ── 柔和毡槌钢琴 / 八音盒单音合成 ──────────────────────────────────────────
  function playFeltNote(midi, { when, duration = 2.0, velocity = 0.22, celesta = false } = {}) {
    if (!ctx || !musicBus || !unlocked || ctx.state !== 'running') return;
    const freq = midiToHz(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc1.type = celesta ? 'sine' : 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(celesta ? freq * 2.0 : freq * 1.0025, when);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(celesta ? 3600 : 1450, when);
    lp.frequency.exponentialRampToValueAtTime(celesta ? 1100 : 420, when + duration);

    const attack = celesta ? 0.008 : 0.022;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(velocity, when + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, velocity * 0.26), when + duration * 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    const g2 = ctx.createGain();
    g2.gain.value = celesta ? 0.28 : 0.34;

    osc1.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    g.connect(musicBus);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + duration + 0.06);
    osc2.stop(when + duration + 0.06);
  }

  function updatePadStage(stage) {
    if (!ctx || !musicBus || !unlocked || ctx.state !== 'running') return;
    if (activePadStage === stage) return;
    activePadStage = stage;
    const now = ctx.currentTime;
    // 淡出旧弦乐铺底
    for (const v of padVoices) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0.0001, now, 0.45);
        v.osc.stop(now + 1.8);
      } catch (_) {}
    }
    padVoices = [];

    const cfg = PHRASE_STEPS[stage];
    if (!cfg?.pad || extBgmActive) return;

    for (const m of cfg.pad) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToHz(m);
      lp.type = 'lowpass';
      lp.frequency.value = stage === 4 ? 620 : 460;
      lp.Q.value = 0.6;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.setTargetAtTime(0.022, now + 0.15, 0.85);
      osc.connect(lp);
      lp.connect(g);
      g.connect(musicBus);
      osc.start(now);
      padVoices.push({ osc, gain: g });
    }
  }

  function resolveStageFromStory() {
    const st = storyEngine?.getState?.();
    if (!st) return 1;
    if (st.endingChoice === 'close_book') return 4;
    if (st.endingChoice === 'turn_page') return 5;
    if (st.phase === 'truth') return 3;
    const y = Number(st.year) || 1;
    if (y >= 4) return 3;
    if (y >= 2) return 2;
    return 1;
  }

  // ── 拟真环境音效：脚步声（雪地咯吱 / 木桥踏木）与纸页翻动 ───────────────────
  function playFootstep(surface = 'snow', sprint = false) {
    if (!ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return;
    if (mix.master <= 0.005 || mix.sfx <= 0.005) return;
    const now = ctx.currentTime;
    if (now - lastFootstepAt < (sprint ? 0.26 : 0.38)) return;
    lastFootstepAt = now;

    if (surface === 'wood') {
      // 木桥/木屋低沉踏木共振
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
      // 粉雪压缩咯吱：高通+带通短包络噪声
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
    if (mix.master <= 0.005 || mix.sfx <= 0.005) return;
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

  /**
   * 书外真实生活隔墙环境声（纯 WebAudio 零外链，隔墙低通滤波、绝不上字幕）
   * kind: 'baby_cry_brief' | 'wood_plane' | 'family_chatter' | 'paper_only_year5'
   */
  function playOuterLifeCue(kind) {
    if (disposed || !ctx || !sfxBus || !noiseBuffer || !unlocked || ctx.state !== 'running') return false;
    if (mix.master <= 0.005 || mix.sfx <= 0.005) return false;
    const now = ctx.currentTime;
    if (kind !== 'paper_only_year5' && now - lastOuterCueAt < 1.2) return false;
    lastOuterCueAt = now;

    if (kind === 'baby_cry_brief') {
      // 隔墙模糊的 1.1s 极轻婴儿短啼（共振峰 + 540Hz 低通模拟隔墙）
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
      // 隔墙木匠刨木花的柔和沙沙声（3 下短促带通滤波噪声）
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
      // 隔墙温暖低语共振包络（无清晰字词，3 个低频柔音重叠）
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
    if (ctx && musicDuckGain && unlocked) {
      const target = refusalMuted ? 0.22 : 1.0;
      musicDuckGain.gain.setTargetAtTime(target, ctx.currentTime, 0.28);
    }
  }

  function update(dt, { indoor = false, onBridge = false, moveSpeed = 0, grounded = true, windStrength = 0.45 } = {}) {
    if (disposed || !ctx || !unlocked || ctx.state !== 'running') return;

    // 1. 剧情阶段同步 & 室内黑胶机/第 5 年极静/第 2 年拒绝自动闪避
    const stNow = storyEngine?.getState?.();
    const isYear5Quiet = !!(stNow && stNow.year >= 5 && !stNow.endingChoice);
    const desiredStage = resolveStageFromStory();
    if (desiredStage !== currentStage) {
      currentStage = desiredStage;
      stepIndex = 0;
    }
    const vinylPlaying = !!(indoor && window.__christmas?.audio?.musicOn);
    if (musicDuckGain) {
      let targetDuck = vinylPlaying ? 0.12 : (indoor ? 0.72 : 1.0);
      if (refusalMuted) targetDuck = Math.min(targetDuck, 0.22);
      if (isYear5Quiet) targetDuck = Math.min(targetDuck, 0.12);
      musicDuckGain.gain.setTargetAtTime(targetDuck, ctx.currentTime, 0.35);
    }
    if (extBgmEl && extBgmActive) {
      const duckMul = isYear5Quiet ? 0.12 : (refusalMuted ? 0.22 : (vinylPlaying ? 0.12 : 1.0));
      const targetVol = clamp01(mix.master * mix.music * 0.55 * duckMul, 0);
      extBgmEl.volume = targetVol;
    }

    // 2. 寒夜柔风（室外随风速呼吸；室内轻退到远景沉闷；第 5 年衰至 0.12 并偶发轻翻纸声）
    if (windGain && windFilter) {
      const chWindActive = !!(window.__christmas?.audio?.windSource);
      const baseWind = chWindActive ? 0.014 : 0.052;
      let targetGain = indoor ? baseWind * 0.22 : baseWind * (0.55 + clamp01(windStrength, 0.4) * 0.85);
      if (isYear5Quiet) targetGain *= 0.12;
      windGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.45);
      windFilter.frequency.setTargetAtTime(indoor ? 180 : (290 + clamp01(windStrength, 0.4) * 260), ctx.currentTime, 0.45);
    }
    if (isYear5Quiet) {
      year5PaperTimer -= dt;
      if (year5PaperTimer <= 0) {
        year5PaperTimer = 9.5 + Math.random() * 6.5;
        playPaperRustle(0.32);
      }
    }

    // 3. 脚步声节拍
    if (grounded && moveSpeed > 0.35) {
      footstepDistAccum += moveSpeed * dt;
      const stride = moveSpeed > 4.2 ? 1.55 : 1.38;
      if (footstepDistAccum >= stride) {
        footstepDistAccum = 0;
        const surf = (indoor || onBridge) ? 'wood' : 'snow';
        playFootstep(surf, moveSpeed > 4.2);
      }
    } else {
      footstepDistAccum = Math.min(footstepDistAccum, 0.85);
    }

    // 4. 内置五阶段渐进 BGM 步进器（外部 MP3 激活时自动静默）
    if (!extBgmActive && mix.master > 0.005 && mix.music > 0.005) {
      updatePadStage(currentStage);
      const cfg = PHRASE_STEPS[currentStage] || PHRASE_STEPS[1];
      stepAccum += dt;
      if (ctx.currentTime >= nextNoteAt - 0.05) {
        const idx = stepIndex % cfg.melody.length;
        const mel = cfg.melody[idx];
        const bas = cfg.bass[idx];
        const when = Math.max(ctx.currentTime + 0.02, nextNoteAt);
        if (mel !== null && mel !== undefined) {
          playFeltNote(mel, {
            when,
            duration: currentStage === 1 ? 2.4 : 1.9,
            velocity: currentStage === 1 ? 0.17 : 0.20,
            celesta: currentStage === 1 || (currentStage === 4 && idx % 4 === 0),
          });
        }
        if (bas !== null && bas !== undefined) {
          playFeltNote(bas, {
            when,
            duration: 2.6,
            velocity: 0.16,
            celesta: false,
          });
        }
        stepIndex++;
        nextNoteAt = when + cfg.stepSec;
      }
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
      stage: currentStage,
      externalBgmActive: extBgmActive,
      mix: { ...mix },
      contextState: ctx?.state || 'uninitialized',
    };
  }

  // 首次用户交互安全解锁（绝不触发 Autoplay NotAllowedError）
  const onFirstGesture = () => {
    unlock();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
    window.addEventListener('touchstart', onFirstGesture, { passive: true, once: true });
  }

  const api = {
    unlock,
    update,
    playFootstep,
    playPaperRustle,
    playOuterLifeCue,
    setRefusalMute,
    setMaster: (v) => setChannel('master', v),
    setMusic: (v) => setChannel('music', v),
    setSfx: (v) => setChannel('sfx', v),
    setChannel,
    getMix: () => ({ ...mix }),
    getState,
    dispose() {
      disposed = true;
      try { extBgmEl?.pause?.(); } catch (_) {}
      try { ctx?.close?.(); } catch (_) {}
    },
  };

  if (typeof window !== 'undefined') {
    window.__fsvAudio = api;
  }
  return api;
}
