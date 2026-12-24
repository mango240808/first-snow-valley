const VINYL_AUDIO_VERSION = "v20261218r16";
const VINYL_COVER_VERSION = "v20261224r47";

export function resolveVinylCoverUrl(coverKey) {
  if (!coverKey) return "";
  if (typeof window !== "undefined" && window.__FSV_VINYL_COVERS && window.__FSV_VINYL_COVERS[coverKey]) {
    return window.__FSV_VINYL_COVERS[coverKey];
  }
  return `./assets/vinyl/${coverKey}.webp?v=${VINYL_COVER_VERSION}`;
}

// 纯数据驱动黑胶曲目配置：4 张实体黑胶（冬空 / Bird / 星が瞬くこんな夜に / EGO）
export const VINYL_TRACK_CONFIG = [
  {
    id: "vinyl_01_fuyuzora",
    coverKey: "cover_01_fuyuzora",
    enabled: true,
    name: "冬空",
    subtitle: "松下優也 · 绯红冬夜盘",
    hasFile: true,
    labelColor: 0xb82428,
    noteColor: 0xffc688,
    step: 0.32,
    wave: "sine",
    overtone: "triangle",
    notes: [
      67, 72, 72, 74, 72, 71, 69, 69, 69, 74, 74, 76,
      74, 72, 71, 67, 67, 76, 76, 77, 76, 74, 72, 69,
    ],
  },
  {
    id: "vinyl_02_bird",
    coverKey: "cover_02_bird",
    enabled: true,
    name: "Bird",
    subtitle: "松下優也 · 松绿盘",
    hasFile: true,
    labelColor: 0x1d7a4a,
    noteColor: 0xa8f2cc,
    step: 0.36,
    wave: "triangle",
    overtone: "sine",
    notes: [
      67, 69, 67, 64, 67, 69, 67, 64, 74, 74, 71, 72,
      72, 67, 69, 69, 72, 71, 69, 67, 69, 67, 64, 69,
    ],
  },
  {
    id: "vinyl_03_hoshi",
    coverKey: "cover_03_hoshi",
    enabled: true,
    name: "星が瞬くこんな夜に",
    subtitle: "supercell · 午夜星蓝盘",
    hasFile: true,
    labelColor: 0x25589c,
    noteColor: 0x9cd8ff,
    step: 0.28,
    wave: "sine",
    overtone: "sine",
    notes: [
      72, 76, 79, 84, 83, 79, 76, 72, 74, 77, 81, 86,
      84, 81, 77, 74, 76, 79, 83, 88, 86, 83, 79, 76,
    ],
  },
  {
    id: "vinyl_04_ego",
    coverKey: "cover_04_ego",
    enabled: true,
    name: "EGO",
    subtitle: "小林未郁 · 暖金盘",
    hasFile: true,
    labelColor: 0xd89d28,
    noteColor: 0xffe47a,
    step: 0.34,
    wave: "triangle",
    overtone: "sine",
    notes: [
      69, 72, 76, 74, 72, 69, 67, 69, 72, 74, 76, 79,
      76, 74, 72, 71, 69, 67, 69, 72, 74, 72, 69, 67,
    ],
  },
];

const TRACKS = VINYL_TRACK_CONFIG.filter((t) => t.enabled !== false);

function detectVinylExt() {
  try {
    const a = document.createElement("audio");
    const r = a?.canPlayType?.('audio/ogg; codecs="opus"');
    if (r === "probably" || r === "maybe") return "ogg";
  } catch {}
  return "mp3";
}

const midiToFrequency = (midi) => 440 * (2 ** ((midi - 69) / 12));

export class AudioEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.compressor = null;
    this.volume = 0.7;
    this.fireOn = false;
    this.fireLevel = 2; // 1 微火 / 2 常燃 / 3 旺火
    this.fireGain = null;
    this.fireSource = null;
    this.fireFilter = null;
    this.musicOn = false;
    this.currentTrack = -1;
    this.musicGain = null;
    this.vinylSource = null;
    this.vinylGain = null;
    this.musicSources = [];
    this.musicTimer = null;
    this.noiseBuffer = null;
    this.crackleAccumulator = 0;
    this.lastWipeAt = 0;
    this.unlockPromise = null;
    // 室内外空间声场低通滤波总线（室外 18000Hz 开阔，进木屋平滑降至 420Hz 低沉闷响）
    this.indoorMode = false;
    this.outdoorBus = null;
    this.outdoorLowpass = null;
    this.outdoorLowpassHz = 18000;
    this.windSource = null;
    this.windFilter = null;
    this.windGain = null;
    this.clockTickEnabled = false;
    this.clockTickAcc = 0;
    this.clockTickSide = false;
    this.lastCreakAt = 0;
    // Round 16：留声机按需点播真实黑胶音轨池（进木屋 0 预加载，点哪张才下载哪张）
    this.preferredExt = detectVinylExt();
    this.vinylAudioPool = new Map();
    this.activeVinylEl = null;
    this.muted = false;
    this.bgPaused = false;
    this.bgResumeTime = 0;
    this.bgHadPlaying = false;
    this.requestedVinylIds = new Set();
    this.vinylLoopMode = "list";
  }

  setVinylLoopMode(mode) {
    this.vinylLoopMode = (mode === "single" || mode === "narrative") ? mode : "list";
    if (this.activeVinylEl) {
      this.activeVinylEl.loop = this.vinylLoopMode !== "list";
    }
  }

  async unlock() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      this.context = new AudioContextClass();
      this.compressor = this.context.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.006;
      this.compressor.release.value = 0.22;
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.compressor);
      this.compressor.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer(2.4);

      // 创建室外声场总线的 BiquadFilterNode(lowpass)
      this.outdoorBus = this.context.createGain();
      this.outdoorBus.gain.value = this.indoorMode ? 0.56 : 1.0;
      this.outdoorLowpass = this.context.createBiquadFilter();
      this.outdoorLowpass.type = "lowpass";
      this.outdoorLowpassHz = this.indoorMode ? 420 : 18000;
      this.outdoorLowpass.frequency.value = this.outdoorLowpassHz;
      this.outdoorLowpass.Q.value = 0.72;
      this.outdoorBus.connect(this.outdoorLowpass);
      this.outdoorLowpass.connect(this.master);

      // 室外持续柔和风雪呼啸声（进屋瞬间经 420Hz 低通滤波变为厚木墙外的低沉闷响）
      this.windFilter = this.context.createBiquadFilter();
      this.windFilter.type = "bandpass";
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 1.1;
      this.windGain = this.context.createGain();
      this.windGain.gain.value = 0.025;
      this.windSource = this.context.createBufferSource();
      this.windSource.buffer = this.noiseBuffer;
      this.windSource.loop = true;
      this.windSource.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.outdoorBus);
      this.windSource.start();
    }
    if (this.context.state === "suspended") {
      try {
        await this.context.resume();
      } catch {
        // A later pointer gesture can still unlock the context.
      }
    }
    return this.context.state === "running";
  }

  setIndoorAcoustic(inside) {
    this.indoorMode = !!inside;
    this.clockTickEnabled = this.indoorMode;
    this.outdoorLowpassHz = this.indoorMode ? 420 : 18000;
    if (this.context && this.outdoorLowpass && this.outdoorBus) {
      const now = this.context.currentTime;
      this.outdoorLowpass.frequency.cancelScheduledValues(now);
      this.outdoorLowpass.frequency.setTargetAtTime(this.outdoorLowpassHz, now, 0.24);
      this.outdoorBus.gain.cancelScheduledValues(now);
      this.outdoorBus.gain.setTargetAtTime(this.indoorMode ? 0.56 : 1.0, now, 0.24);
    }
  }

  updateOutdoorWind(windStrength = 0.4) {
    if (!this.context || this.context.state !== "running" || !this.windGain || !this.windFilter) return;
    const w = Math.max(0.05, Math.min(3.5, windStrength));
    const now = this.context.currentTime;
    const targetGain = 0.014 + Math.min(0.085, w * 0.026);
    const targetFreq = 260 + Math.min(580, w * 185);
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.35);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
  }

  playClockTick(isTick = true) {
    if (!this.context || this.context.state !== "running" || !this.master) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const g = this.context.createGain();
    osc.type = "triangle";
    const baseF = isTick ? 1180 : 940;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.exponentialRampToValueAtTime(baseF * 0.42, now + 0.022);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.016, now + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  playFloorCreak() {
    if (!this.context || this.context.state !== "running" || !this.master) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCreakAt < 380) return;
    this.lastCreakAt = nowMs;
    const now = this.context.currentTime;
    // 1) 厚橡木地板微弱踩踏沉闷木振
    const thud = this.context.createOscillator();
    const tg = this.context.createGain();
    thud.type = "sine";
    thud.frequency.setValueAtTime(118 + Math.random() * 24, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.exponentialRampToValueAtTime(0.048, now + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    thud.connect(tg);
    tg.connect(this.master);
    thud.start(now);
    thud.stop(now + 0.12);
    // 2) 随机出现的老木地板受压轻微咯吱摩擦声
    if (Math.random() < 0.55) {
      const creak = this.context.createOscillator();
      const flt = this.context.createBiquadFilter();
      const cg = this.context.createGain();
      creak.type = "sawtooth";
      const f0 = 240 + Math.random() * 140;
      creak.frequency.setValueAtTime(f0, now + 0.02);
      creak.frequency.linearRampToValueAtTime(f0 * (0.76 + Math.random() * 0.44), now + 0.16);
      flt.type = "bandpass";
      flt.frequency.value = 680 + Math.random() * 260;
      flt.Q.value = 5.0;
      cg.gain.setValueAtTime(0.0001, now + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.015, now + 0.06);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      creak.connect(flt);
      flt.connect(cg);
      cg.connect(this.master);
      creak.start(now + 0.02);
      creak.stop(now + 0.19);
    }
  }

  getAcousticState() {
    return {
      indoorMode: this.indoorMode,
      outdoorLowpassHz: this.outdoorLowpassHz,
      fireOn: this.fireOn,
      fireLevel: this.fireLevel,
      clockTickEnabled: this.clockTickEnabled,
      currentTrack: this.currentTrack,
      contextState: this.context ? this.context.state : "uninitialized",
    };
  }

  createNoiseBuffer(duration) {
    const sampleRate = this.context.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let smoothed = 0;
    for (let i = 0; i < length; i += 1) {
      const noise = Math.random() * 2 - 1;
      smoothed = smoothed * 0.78 + noise * 0.22;
      data[i] = smoothed * 0.58 + noise * 0.08;
    }
    for (let pulse = 0; pulse < 28; pulse += 1) {
      const center = Math.floor(Math.random() * length);
      const width = 6 + Math.floor(Math.random() * 34);
      const amplitude = 0.2 + Math.random() * 0.62;
      for (let i = -width; i < width; i += 1) {
        const index = center + i;
        if (index >= 0 && index < length) {
          data[index] += (Math.random() * 2 - 1) * amplitude * (1 - Math.abs(i) / width);
        }
      }
    }
    return buffer;
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, value));
    const eff = this.muted ? 0 : this.volume;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(eff, this.context.currentTime, 0.035);
    }
    if (this.activeVinylEl) {
      this.activeVinylEl.volume = Math.max(0, Math.min(1, eff * 0.78));
    }
  }

  setMuted(nextMuted) {
    this.muted = !!nextMuted;
    const eff = this.muted ? 0 : this.volume;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(eff, this.context.currentTime, 0.04);
    }
    if (this.activeVinylEl) {
      this.activeVinylEl.volume = Math.max(0, Math.min(1, eff * 0.78));
    }
  }

  pauseForBackground() {
    if (this.bgPaused) return;
    this.bgPaused = true;
    this.bgHadPlaying = !!(this.activeVinylEl && !this.activeVinylEl.paused);
    this.bgResumeTime = this.activeVinylEl ? this.activeVinylEl.currentTime : 0;
    if (this.activeVinylEl && !this.activeVinylEl.paused) {
      try { this.activeVinylEl.pause(); } catch {}
    }
    if (this.context && this.context.state === "running") {
      this.context.suspend().catch(() => {});
    }
  }

  resumeFromBackground() {
    if (!this.bgPaused) return;
    this.bgPaused = false;
    if (this.context && this.context.state === "suspended") {
      this.context.resume().catch(() => {});
    }
    if (this.activeVinylEl && this.bgHadPlaying && this.musicOn) {
      try {
        if (Math.abs(this.activeVinylEl.currentTime - this.bgResumeTime) > 0.5) {
          this.activeVinylEl.currentTime = this.bgResumeTime;
        }
        this.activeVinylEl.play().catch(() => {});
      } catch {}
    }
  }

  getVinylDownloadState() {
    return {
      requestedIds: Array.from(this.requestedVinylIds),
      activeTrackId: this.currentTrack >= 0 ? TRACKS[this.currentTrack]?.id : null,
      activeVinylCurrentTime: this.activeVinylEl ? Number(this.activeVinylEl.currentTime.toFixed(2)) : 0,
      activeVinylPaused: this.activeVinylEl ? !!this.activeVinylEl.paused : true,
    };
  }

  async setFire(active) {
    this.fireOn = active;
    if (!active) {
      if (this.fireGain && this.context) {
        this.fireGain.gain.cancelScheduledValues(this.context.currentTime);
        this.fireGain.gain.setTargetAtTime(0.0001, this.context.currentTime, 0.08);
      }
      return;
    }
    const unlocked = await this.unlock();
    if (!unlocked || !this.fireOn) return;
    if (!this.fireSource) {
      this.fireGain = this.context.createGain();
      this.fireGain.gain.value = 0.0001;
      this.fireFilter = this.context.createBiquadFilter();
      this.fireFilter.type = "bandpass";
      this.fireFilter.frequency.value = 760;
      this.fireFilter.Q.value = 0.55;
      const lowShelf = this.context.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.value = 180;
      lowShelf.gain.value = 4;
      this.fireSource = this.context.createBufferSource();
      this.fireSource.buffer = this.noiseBuffer;
      this.fireSource.loop = true;
      this.fireSource.connect(this.fireFilter);
      this.fireFilter.connect(lowShelf);
      lowShelf.connect(this.fireGain);
      this.fireGain.connect(this.master);
      this.fireSource.start();
    }
    const targetGain = this.fireLevel === 3 ? 0.082 : this.fireLevel === 1 ? 0.026 : 0.052;
    this.fireGain.gain.cancelScheduledValues(this.context.currentTime);
    this.fireGain.gain.setTargetAtTime(targetGain, this.context.currentTime, 0.18);
  }

  setFireLevel(level) {
    this.fireLevel = Math.max(1, Math.min(3, Math.round(level)));
    if (this.fireOn && this.fireGain && this.context) {
      const now = this.context.currentTime;
      const g = this.fireLevel === 3 ? 0.082 : this.fireLevel === 1 ? 0.026 : 0.052;
      const freq = this.fireLevel === 3 ? 860 : this.fireLevel === 1 ? 520 : 700;
      this.fireGain.gain.setTargetAtTime(g, now, 0.25);
      if (this.fireFilter) this.fireFilter.frequency.setTargetAtTime(freq, now, 0.25);
    }
  }

  playAddLog() {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    // 木柴沉闷落入声
    const osc = this.context.createOscillator();
    const g = this.context.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.13, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
    // 火焰呼地蹿起声
    if (this.noiseBuffer) {
      const src = this.context.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.context.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(420, now + 0.05);
      flt.frequency.exponentialRampToValueAtTime(1180, now + 0.32);
      flt.Q.value = 0.8;
      const ng = this.context.createGain();
      ng.gain.setValueAtTime(0.0001, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.095, now + 0.18);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.master);
      src.start(now + 0.04, Math.random() * 1.1, 0.65);
      src.stop(now + 0.7);
    }
    this.playFireCrackle(1.4);
  }

  playSwitch() {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    for (const [offset, freq, dur] of [[0, 1450, 0.025], [0.028, 920, 0.032]]) {
      const osc = this.context.createOscillator();
      const g = this.context.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + offset + dur);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(0.055, now + offset + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.01);
    }
  }

  playSip() {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    // 温热轻啜 + 瓷杯轻放
    if (this.noiseBuffer) {
      const src = this.context.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.context.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(1600, now);
      flt.frequency.exponentialRampToValueAtTime(800, now + 0.28);
      flt.Q.value = 1.6;
      const g = this.context.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.06, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      src.start(now, Math.random() * 1.2, 0.32);
      src.stop(now + 0.34);
    }
    const clink = this.context.createOscillator();
    const cg = this.context.createGain();
    clink.type = "sine";
    clink.frequency.setValueAtTime(2280, now + 0.32);
    cg.gain.setValueAtTime(0.0001, now + 0.32);
    cg.gain.exponentialRampToValueAtTime(0.04, now + 0.328);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    clink.connect(cg);
    cg.connect(this.master);
    clink.start(now + 0.32);
    clink.stop(now + 0.48);
  }

  playClockChime() {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    const strikes = [0, 0.72, 1.44];
    for (const off of strikes) {
      for (const [freq, lvl] of [[440, 0.08], [880, 0.04], [1318.5, 0.022], [1760, 0.012]]) {
        const osc = this.context.createOscillator();
        const g = this.context.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + off);
        g.gain.setValueAtTime(0.0001, now + off);
        g.gain.exponentialRampToValueAtTime(lvl, now + off + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 1.35);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + off);
        osc.stop(now + off + 1.4);
      }
    }
  }

  playWipe() {
    if (!this.context || this.context.state !== "running" || !this.noiseBuffer) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWipeAt < 95) return;
    this.lastWipeAt = nowMs;
    const now = this.context.currentTime;
    const src = this.context.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.context.createBiquadFilter();
    flt.type = "highpass";
    flt.frequency.value = 2400;
    const g = this.context.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.022, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now, Math.random() * 1.5, 0.09);
    src.stop(now + 0.1);
  }

  playFireCrackle(strength = 1) {
    if (!this.fireOn || !this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1100 + Math.random() * 1900;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.007 + Math.random() * 0.010 * strength, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035 + Math.random() * 0.045);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now, Math.random() * 1.8, 0.09);
    source.stop(now + 0.11);
  }

  createMusicBoxNote(frequency, start, duration, level, isGrace = false, wave = "sine", overtoneWave = "triangle") {
    const fundamental = this.context.createOscillator();
    const overtone = this.context.createOscillator();
    const noteGain = this.context.createGain();
    const fundamentalLevel = level * (isGrace ? 0.22 : 1);

    fundamental.type = wave;
    fundamental.frequency.setValueAtTime(frequency, start);
    overtone.type = overtoneWave;
    overtone.frequency.setValueAtTime(frequency * 2.005, start);
    overtone.detune.setValueAtTime(3.2, start);
    noteGain.gain.setValueAtTime(0.0001, start);
    noteGain.gain.exponentialRampToValueAtTime(fundamentalLevel, start + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(fundamentalLevel * 0.42, start + 0.08);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    const overtoneGain = this.context.createGain();
    overtoneGain.gain.value = isGrace ? 0.08 : 0.18;
    fundamental.connect(noteGain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(noteGain);
    noteGain.connect(this.musicGain);
    fundamental.start(start);
    overtone.start(start);
    fundamental.stop(start + duration + 0.08);
    overtone.stop(start + duration + 0.08);
    this.musicSources.push(fundamental, overtone);
  }

  getTrackNames() {
    return TRACKS.map((t) => t.name);
  }

  getTrackMetadata() {
    return TRACKS.map((t, index) => ({
      index,
      id: t.id,
      coverKey: t.coverKey || "",
      coverUrl: resolveVinylCoverUrl(t.coverKey),
      name: t.name,
      subtitle: t.subtitle,
      hasFile: !!t.hasFile,
      labelColor: t.labelColor,
      noteColor: t.noteColor,
    }));
  }

  playNeedleDrop() {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    // 唱针轻落黑胶纹路的闷响与短暂胶片沙沙声
    const osc = this.context.createOscillator();
    const g = this.context.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.11, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.095);
    if (this.noiseBuffer) {
      const src = this.context.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.context.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(2600, now + 0.18);
      bp.Q.value = 1.2;
      const ng = this.context.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.exponentialRampToValueAtTime(0.045, now + 0.025);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.master);
      src.start(now, Math.random() * 1.4, 0.24);
      src.stop(now + 0.25);
    }
  }

  async startTrack(trackIndex = 0, withVinyl = true, loop = true) {
    const unlocked = await this.unlock();
    if (!unlocked) return false;
    this.stopMusicBox(true);
    const idx = ((trackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
    const track = TRACKS[idx];
    this.musicOn = true;
    this.currentTrack = idx;
    this.musicGain = this.context.createGain();
    this.musicGain.gain.setValueAtTime(0.0001, this.context.currentTime);
    this.musicGain.gain.exponentialRampToValueAtTime(0.22, this.context.currentTime + 0.09);
    this.musicGain.connect(this.master);
    this.musicSources = [];

    // 轻微黑胶唱针温暖底噪
    if (withVinyl && this.noiseBuffer) {
      const vs = this.context.createBufferSource();
      vs.buffer = this.noiseBuffer;
      vs.loop = true;
      const vf = this.context.createBiquadFilter();
      vf.type = "bandpass";
      vf.frequency.value = 1850;
      vf.Q.value = 0.7;
      const vg = this.context.createGain();
      vg.gain.value = 0.0065;
      vs.connect(vf);
      vf.connect(vg);
      vg.connect(this.musicGain);
      vs.start();
      this.vinylSource = vs;
      this.vinylGain = vg;
      this.musicSources.push(vs);
    }

    const startSynthFallback = () => {
      if (!this.musicOn || this.currentTrack !== idx) return;
      const schedulePhrase = (startOffsetSec = 0.06) => {
        if (!this.musicOn || this.currentTrack !== idx || !this.context || !this.musicGain) return;
        const start = this.context.currentTime + startOffsetSec;
        const noteStep = track.step;
        track.notes.forEach((midi, index) => {
          const noteStart = start + index * noteStep;
          const duration = index % 6 === 5 ? 0.82 : 0.54;
          this.createMusicBoxNote(midiToFrequency(midi), noteStart, duration, 0.145, false, track.wave, track.overtone);
          if (index % 3 === 1 || index % 7 === 4) {
            this.createMusicBoxNote(midiToFrequency(midi - 12), noteStart + 0.02, 0.44, 0.11, true, "sine", "sine");
          }
        });
        const phraseLen = track.notes.length * noteStep;
        if (loop) {
          this.musicTimer = window.setTimeout(() => {
            if (this.musicOn && this.currentTrack === idx) {
              if (this.musicSources.length > 260) {
                this.musicSources = this.vinylSource ? [this.vinylSource] : [];
              }
              schedulePhrase(0.05);
            }
          }, Math.max(400, (phraseLen - 0.06) * 1000));
        } else {
          const tail = start + phraseLen + 0.9;
          this.musicGain.gain.setValueAtTime(0.22, tail - 0.9);
          this.musicGain.gain.exponentialRampToValueAtTime(0.0001, tail);
          this.musicTimer = window.setTimeout(() => {
            this.musicOn = false;
            this.currentTrack = -1;
            this.onMusicEnded?.();
          }, (tail - this.context.currentTime + 0.1) * 1000);
        }
      };
      schedulePhrase(withVinyl ? 0.16 : 0.06);
    };

    // 留声机黑胶按需下载真实音频（单文件离线优先使用 window.__AUDIO_ASSETS 内联 data:，禁止回退外链）
    const isOfflineFile = typeof window !== "undefined" && window.location.protocol === "file:";
    const inlineAudioUrl = (typeof window !== "undefined" && window.__AUDIO_ASSETS && track.id)
      ? window.__AUDIO_ASSETS[track.id]
      : "";
    const hasInlineAudio = typeof inlineAudioUrl === "string" && inlineAudioUrl.startsWith("data:");
    if (withVinyl && track.id && (hasInlineAudio || !isOfflineFile)) {
      this.requestedVinylIds.add(track.id);
      let el = this.vinylAudioPool.get(track.id);
      if (!el) {
        el = new Audio();
        el.preload = "auto";
        el.loop = !!loop;
        if (!hasInlineAudio) el.crossOrigin = "anonymous";
        el.dataset.inline = hasInlineAudio ? "1" : "0";
        el.dataset.fallbackTried = "0";
        el.src = hasInlineAudio
          ? inlineAudioUrl
          : `./assets/audio/${track.id}.${this.preferredExt}?v=${VINYL_AUDIO_VERSION}`;
        this.vinylAudioPool.set(track.id, el);
      }
      const globalLoopMode = (typeof window !== "undefined" && window.__fsvAudio?.getLoopMode?.()) || this.vinylLoopMode || "list";
      this.vinylLoopMode = globalLoopMode;
      const shouldSingleLoop = !!loop && globalLoopMode !== "list";
      el.loop = shouldSingleLoop;
      try { el.currentTime = 0; } catch {}
      const effVol = this.muted ? 0 : Math.max(0, Math.min(1, this.volume * 0.78));
      el.volume = effVol;
      el.onended = () => {
        if (this.activeVinylEl !== el) return;
        if (loop && this.vinylLoopMode === "list") {
          const nextIdx = (idx + 1) % TRACKS.length;
          this.startTrack(nextIdx, true, true);
          return;
        }
        if (!shouldSingleLoop) {
          this.musicOn = false;
          this.currentTrack = -1;
          this.activeVinylEl = null;
          this.onMusicEnded?.();
          try { window.__fsvAudio?.notifyExternalTrackChange?.(); } catch {}
        }
      };
      el.onerror = () => {
        if (el.dataset.inline === "1" || String(el.src || "").startsWith("data:")) {
          if (this.activeVinylEl === el && this.musicOn) {
            this.activeVinylEl = null;
            startSynthFallback();
          }
          return;
        }
        if (el.dataset.fallbackTried === "0" && this.preferredExt === "ogg") {
          el.dataset.fallbackTried = "1";
          el.src = `./assets/audio/${track.id}.mp3?v=${VINYL_AUDIO_VERSION}`;
          el.load();
          if (this.activeVinylEl === el && this.musicOn) {
            el.play().catch(() => startSynthFallback());
          }
          return;
        }
        // 如第 4 张尚未放入源文件：静默无缝切换至黑胶合成兜底，不卡死不报错
        if (this.activeVinylEl === el && this.musicOn) {
          this.activeVinylEl = null;
          startSynthFallback();
        }
      };
      this.activeVinylEl = el;
      try { window.__fsvAudio?.notifyExternalTrackChange?.(); } catch {}
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          if (this.activeVinylEl === el && this.musicOn && !track.hasFile) {
            this.activeVinylEl = null;
            startSynthFallback();
          }
        });
      }
      return true;
    }

    startSynthFallback();
    return true;
  }

  async startMusicBox() {
    return this.startTrack(0, false);
  }

  stopMusicBox(immediate = false) {
    this.musicOn = false;
    this.currentTrack = -1;
    if (this.activeVinylEl) {
      try {
        this.activeVinylEl.pause();
        this.activeVinylEl.volume = 0;
      } catch {}
      this.activeVinylEl = null;
    }
    if (this.musicTimer) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.vinylSource) {
      try { this.vinylSource.stop(); } catch {}
      this.vinylSource = null;
      this.vinylGain = null;
    }
    if (this.musicGain && this.context) {
      const now = this.context.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(Math.max(0.0001, this.musicGain.gain.value), now);
      this.musicGain.gain.exponentialRampToValueAtTime(0.0001, now + (immediate ? 0.02 : 0.18));
    }
    if (immediate) {
      for (const source of this.musicSources) {
        try {
          source.stop();
        } catch {
          // Already stopped sources are ignored.
        }
      }
    }
    this.musicSources = [];
  }

  chime() {
    if (!this.context || this.context.state !== "running") return;
    const start = this.context.currentTime + 0.01;
    const notes = [84, 88, 91, 96, 93, 100, 96, 103];
    notes.forEach((midi, index) => {
      const frequency = midiToFrequency(midi);
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      const pan = this.context.createStereoPanner?.();
      oscillator.type = index % 2 ? "sine" : "triangle";
      oscillator.frequency.setValueAtTime(frequency, start + index * 0.045);
      gain.gain.setValueAtTime(0.0001, start + index * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.075 / (1 + index * 0.1), start + index * 0.045 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + index * 0.045 + 0.8);
      oscillator.connect(gain);
      if (pan) {
        pan.pan.value = (index / (notes.length - 1) - 0.5) * 0.8;
        gain.connect(pan);
        pan.connect(this.master);
      } else {
        gain.connect(this.master);
      }
      oscillator.start(start + index * 0.045);
      oscillator.stop(start + index * 0.045 + 0.86);
    });
  }

  bell() {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    for (const [frequency, level, detune] of [
      [1760, 0.055, 0],
      [2820, 0.025, 4],
      [3540, 0.012, -5],
    ]) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      oscillator.detune.value = detune;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(now);
      oscillator.stop(now + 1.2);
    }
  }

  // 轻量 WebAudio 合成：烟花升空哨音与高空低频绽放声效（统一经 outdoorBus 低通滤波，室内自动变闷响）
  playFireworkLaunch() {
    try {
      if (!this.context || this.context.state !== "running") return;
      const dest = this.outdoorBus || this.master;
      const now = this.context.currentTime;
      const osc = this.context.createOscillator();
      const g = this.context.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(1680 + Math.random() * 340, now + 0.58);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.032, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.65);
    } catch (_) {}
  }

  playFireworkBurst() {
    try {
      if (!this.context || this.context.state !== "running") return;
      const dest = this.outdoorBus || this.master;
      const now = this.context.currentTime;
      // 1) 低频绽放冲击波
      const boom = this.context.createOscillator();
      const bg = this.context.createGain();
      boom.type = "triangle";
      boom.frequency.setValueAtTime(115 + Math.random() * 25, now);
      boom.frequency.exponentialRampToValueAtTime(34, now + 0.42);
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      boom.connect(bg);
      bg.connect(dest);
      boom.start(now);
      boom.stop(now + 0.56);
      // 2) 绽放扩散噪声 + 细碎余烬噼啪
      if (this.noiseBuffer) {
        const src = this.context.createBufferSource();
        src.buffer = this.noiseBuffer;
        const flt = this.context.createBiquadFilter();
        flt.type = "bandpass";
        flt.frequency.setValueAtTime(760 + Math.random() * 240, now);
        flt.frequency.exponentialRampToValueAtTime(240, now + 0.72);
        flt.Q.value = 0.8;
        const ng = this.context.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.exponentialRampToValueAtTime(0.12, now + 0.018);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
        src.connect(flt);
        flt.connect(ng);
        ng.connect(dest);
        src.start(now, Math.random() * 0.8, 0.8);
        src.stop(now + 0.82);
      }
    } catch (_) {}
  }

  // 炉前橘猫低频呼噜声（Purr：26Hz 调幅温暖低频共振）
  playCatPurr() {
    if (!this.context || this.context.state !== "running") return;
    try {
      const now = this.context.currentTime;
      const dest = this.indoorBus || this.master;
      const osc = this.context.createOscillator();
      const lfo = this.context.createOscillator();
      const lfoGain = this.context.createGain();
      const flt = this.context.createBiquadFilter();
      const env = this.context.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(52, now);
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(24, now);
      lfoGain.gain.setValueAtTime(0.055, now);
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(165, now);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.11, now + 0.22);
      env.gain.setValueAtTime(0.10, now + 1.35);
      env.gain.exponentialRampToValueAtTime(0.001, now + 2.15);
      lfo.connect(lfoGain);
      lfoGain.connect(env.gain);
      osc.connect(flt);
      flt.connect(env);
      env.connect(dest);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 2.2);
      lfo.stop(now + 2.2);
    } catch (_) {}
  }

  // 圣诞袜喷涌彩纸与糖果：一串清脆圣诞铃铛 + 纸花轻爆声
  playStockingBurst() {
    if (!this.context || this.context.state !== "running") return;
    try {
      const now = this.context.currentTime;
      const dest = this.indoorBus || this.master;
      const notes = [1046.5, 1318.5, 1567.98, 2093.0, 2637.0];
      notes.forEach((f, idx) => {
        const t = now + idx * 0.045;
        const osc = this.context.createOscillator();
        const g = this.context.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.075, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
        osc.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + 0.38);
      });
      if (this.noiseBuffer) {
        const src = this.context.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.context.createBiquadFilter();
        hp.type = "bandpass";
        hp.frequency.setValueAtTime(1850, now);
        const ng = this.context.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.11, now + 0.01);
        ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
        src.connect(hp);
        hp.connect(ng);
        ng.connect(dest);
        src.start(now, 0.1, 0.24);
        src.stop(now + 0.25);
      }
    } catch (_) {}
  }

  // 发条惊喜盒：上发条短促八音盒音阶 + 弹簧“嘣！”弹跳声
  playJackWindAndPop(opening = true) {
    if (!this.context || this.context.state !== "running") return;
    try {
      const now = this.context.currentTime;
      const dest = this.indoorBus || this.master;
      if (opening) {
        const tune = [523.25, 587.33, 659.25, 783.99, 659.25, 783.99];
        tune.forEach((f, i) => {
          const t = now + i * 0.075;
          const osc = this.context.createOscillator();
          const g = this.context.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.07, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          osc.connect(g); g.connect(dest);
          osc.start(t); osc.stop(t + 0.13);
        });
        // 弹簧“Boing!”弹跳声
        const popT = now + 0.48;
        const boing = this.context.createOscillator();
        const bg = this.context.createGain();
        boing.type = "sine";
        boing.frequency.setValueAtTime(180, popT);
        boing.frequency.exponentialRampToValueAtTime(640, popT + 0.14);
        boing.frequency.exponentialRampToValueAtTime(320, popT + 0.36);
        bg.gain.setValueAtTime(0.001, popT);
        bg.gain.linearRampToValueAtTime(0.14, popT + 0.018);
        bg.gain.exponentialRampToValueAtTime(0.001, popT + 0.42);
        boing.connect(bg); bg.connect(dest);
        boing.start(popT); boing.stop(popT + 0.44);
      } else {
        const osc = this.context.createOscillator();
        const g = this.context.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.16);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g); g.connect(dest);
        osc.start(now); osc.stop(now + 0.2);
      }
    } catch (_) {}
  }

  // 胡桃夹子下巴咔哒 + 轻快小军鼓踏步声
  playNutcrackerMarch() {
    if (!this.context || this.context.state !== "running") return;
    try {
      const now = this.context.currentTime;
      const dest = this.indoorBus || this.master;
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.16;
        const osc = this.context.createOscillator();
        const g = this.context.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(i % 2 === 0 ? 420 : 320, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.045);
        g.gain.setValueAtTime(0.06, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        osc.connect(g); g.connect(dest);
        osc.start(t); osc.stop(t + 0.06);
      }
    } catch (_) {}
  }

  // ── Module B：碎纸照片树手办程序化 WebAudio 音效 ──────────────────────────
  // 1) 多段带通滤波合成细腻清脆的纸叶沙沙声（按脱落密度柔和调制，绝不刺耳破音）
  playPaperRustle(intensity = 0.5) {
    if (!this.context || this.context.state !== "running" || !this.noiseBuffer) return;
    try {
      const now = this.context.currentTime;
      const lvl = Math.max(0.15, Math.min(1.0, intensity));
      const bands = [
        { freq: 1850 + Math.random() * 420, q: 2.2, gain: 0.042 * lvl, dur: 0.14 },
        { freq: 3900 + Math.random() * 750, q: 2.8, gain: 0.030 * lvl, dur: 0.11 },
      ];
      for (const b of bands) {
        const src = this.context.createBufferSource();
        src.buffer = this.noiseBuffer;
        const flt = this.context.createBiquadFilter();
        flt.type = "bandpass";
        flt.frequency.setValueAtTime(b.freq, now);
        flt.frequency.exponentialRampToValueAtTime(b.freq * 0.68, now + b.dur);
        flt.Q.value = b.q;
        const g = this.context.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(b.gain, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + b.dur);
        src.connect(flt);
        flt.connect(g);
        g.connect(this.master);
        src.start(now, Math.random() * 1.4, b.dur + 0.02);
        src.stop(now + b.dur + 0.03);
      }
    } catch (_) {}
  }

  // 2) 迷你黄铜碎纸槽温柔滑入碎纸沙沙声
  playShredder() {
    if (!this.context || this.context.state !== "running" || !this.noiseBuffer) return;
    try {
      const now = this.context.currentTime;
      const src = this.context.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.context.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(1450, now);
      flt.frequency.linearRampToValueAtTime(2600, now + 0.95);
      flt.Q.value = 1.6;
      const g = this.context.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.055, now + 0.12);
      g.gain.setValueAtTime(0.048, now + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      src.start(now, Math.random() * 0.8, 1.3);
      src.stop(now + 1.32);
    } catch (_) {}
  }

  // 3) 拼图完成瞬间清澈温暖的 WebAudio 风铃大三和弦（C5 - E5 - G5 - B5 - C6）
  playPostcardChime() {
    if (!this.context || this.context.state !== "running") return;
    try {
      const now = this.context.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.50];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.075;
        const osc = this.context.createOscillator();
        const overtone = this.context.createOscillator();
        const g = this.context.createGain();
        osc.type = "sine";
        overtone.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        overtone.frequency.setValueAtTime(freq * 2.0, t);
        const og = this.context.createGain();
        og.gain.value = 0.18;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.068 * (1 - idx * 0.08), t + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
        osc.connect(g);
        overtone.connect(og);
        og.connect(g);
        g.connect(this.master);
        osc.start(t); overtone.start(t);
        osc.stop(t + 1.4); overtone.stop(t + 1.4);
      });
    } catch (_) {}
  }

  update(dt) {
    if (!this.context || this.context.state !== "running") return;
    // 室内机械摆钟柔和规律滴答声（每 0.85s 交替 Tick / Tock）
    if (this.clockTickEnabled) {
      this.clockTickAcc += dt;
      if (this.clockTickAcc >= 0.85) {
        this.clockTickAcc = 0;
        this.clockTickSide = !this.clockTickSide;
        this.playClockTick(this.clockTickSide);
      }
    }
    if (!this.fireOn) return;
    this.crackleAccumulator += dt;
    const interval = this.fireLevel === 3 ? 0.075 : this.fireLevel === 1 ? 0.22 : 0.11;
    const chance = this.fireLevel === 3 ? 0.58 : this.fireLevel === 1 ? 0.24 : 0.42;
    if (this.crackleAccumulator > interval) {
      this.crackleAccumulator = 0;
      if (Math.random() < chance) {
        const boost = this.fireLevel === 3 ? 1.25 : this.fireLevel === 1 ? 0.55 : 0.9;
        this.playFireCrackle((Math.random() * 0.7 + 0.4) * boost);
      }
    }
  }

  async suspend() {
    if (this.context?.state === "running") {
      try {
        await this.context.suspend();
      } catch {
        // Ignore browsers that refuse a programmatic suspend.
      }
    }
  }

  async resume() {
    if (this.context?.state === "suspended") {
      try {
        await this.context.resume();
      } catch {
        // A user gesture will resume audio later.
      }
    }
  }
}
