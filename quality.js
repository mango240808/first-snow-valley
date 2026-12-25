// ── Centralized 3-Tier Quality Preset System (Phase 5) ───────────────────────
// 支持运行时零重载热切换（performance / high / cinematic）与 localStorage 持久化，
// 严格管理 DPR、SSR、体积光、CSM 级联阴影、N8AO 与降雪密度，保证多次切换 0 显存泄漏。

export const QUALITY_STORAGE_KEY = 'fsv_quality_tier';

export const QUALITY_ORDER = ['performance', 'high', 'cinematic'];

export const QUALITY_PRESETS = {
  performance: {
    id: 'performance',
    label: '流畅',
    toastText: '画质切换：流畅模式（高清锐利 · 1024 级联阴影 · 稳定高帧）',
    dprCap: 1.0,
    maxPixels: 1100000,
    useRefraction: false,
    smaa: false,
    ssr: {
      enabled: false,
      scale: 0.5,
      steps: 0,
      binarySteps: 0,
      blurPasses: 0,
      maxRough: 0.58,
      indirectBounce: 0.0,
    },
    dof: {
      enabled: false,
      scale: 0.45,
      taps: 8,
      maxBlurPx: 3.8,
      strength: 0.58,
      nearScale: 0.24,
      focusRange: 1.30,
      skyCap: 0.28,
    },
    volumetrics: {
      enabled: true,
      outdoorEnabled: false,
      mode: 'lite',
      conesEnabled: false,
      valleyScatter: 0.0,
      windowShafts: true,
      windowIntensity: 0.58,
      dustScale: 0.55,
    },
    csm: {
      cascades: 2,
      shadowMapSize: 1024,
      maxFar: 180,
      lambda: 0.78,
      fade: true,
      updateSkip: 3,
    },
    n8ao: {
      enabled: false,
      halfRes: true,
      aoSamples: 6,
      denoiseSamples: 2,
      intensity: 0.9,
    },
    bloom: { intensity: 0.13, threshold: 1.24, radius: 0.42 },
    grade: { cinematicMix: 0.52, vignette: 0.16, grain: 0.0014, contrast: 1.06, sat: 0.97, ca: 0.0, filmHarmony: 0.72 },
    optics: 0.0,
    refrScale: 0.45,
    refractionSkip: 4,
    treeDensity: 0.72,
    snowScale: 0.50,
    snowMaxPointPx: 9.0,
    snowDriftMaxPx: 14.0,
    snowStreaks: false,
  },
  high: {
    id: 'high',
    label: '高画质',
    toastText: '画质切换：高画质（烘焙 Cycles AO + 连续远景 SSR · 体积光 · 3 级 CSM · 丝滑高帧）',
    dprCap: 1.25,
    maxPixels: 2100000,
    useRefraction: false,
    smaa: false,
    ssr: {
      enabled: true,
      scale: 0.42,
      steps: 8,
      binarySteps: 2,
      blurPasses: 1,
      maxRough: 0.58,
      indirectBounce: 0.0,
    },
    dof: {
      enabled: true,
      scale: 0.42,
      taps: 6,
      maxBlurPx: 5.2,
      strength: 0.74,
      nearScale: 0.34,
      focusRange: 1.12,
      skyCap: 0.32,
    },
    volumetrics: {
      enabled: true,
      outdoorEnabled: true,
      mode: 'full',
      conesEnabled: true,
      valleyScatter: 0.12,
      windowShafts: true,
      windowIntensity: 0.78,
      dustScale: 0.85,
    },
    csm: {
      cascades: 3,
      shadowMapSize: 1536,
      maxFar: 320,
      lambda: 0.82,
      fade: true,
      updateSkip: 3,
    },
    n8ao: {
      enabled: false,
      halfRes: true,
      aoSamples: 4,
      denoiseSamples: 1,
      denoiseIterations: 1,
      intensity: 1.05,
    },
    bloom: { intensity: 0.16, threshold: 1.20, radius: 0.46 },
    grade: { cinematicMix: 0.76, vignette: 0.17, grain: 0.0022, contrast: 1.07, sat: 0.98, ca: 0.0, filmHarmony: 0.78 },
    optics: 0.35,
    refrScale: 0.50,
    refractionSkip: 3,
    treeDensity: 0.88,
    snowScale: 0.78,
    snowMaxPointPx: 11.5,
    snowDriftMaxPx: 18.0,
    snowStreaks: true,
  },
  cinematic: {
    id: 'cinematic',
    label: '电影级',
    toastText: '画质切换：电影级（高分锐清 + SMAA · 物理折射冰河 + 时域稳噪 SSR · 满血体积雾与雪晶光学）',
    dprCap: 1.35,
    maxPixels: 2350000,
    useRefraction: true,
    smaa: true,
    ssr: {
      enabled: true,
      scale: 0.50,
      steps: 15,
      binarySteps: 2,
      blurPasses: 1,
      maxRough: 0.80,
      indirectBounce: 0.25,
      temporalBlend: 0.62,
    },
    dof: {
      enabled: true,
      scale: 0.44,
      taps: 6,
      maxBlurPx: 5.8,
      strength: 0.82,
      nearScale: 0.38,
      focusRange: 1.04,
      skyCap: 0.34,
    },
    volumetrics: {
      enabled: true,
      outdoorEnabled: true,
      mode: 'cinematic',
      conesEnabled: true,
      valleyScatter: 0.52,
      windowShafts: true,
      windowIntensity: 1.15,
      dustScale: 1.25,
    },
    csm: {
      cascades: 3,
      shadowMapSize: 1536,
      maxFar: 420,
      lambda: 0.84,
      fade: true,
      updateSkip: 3,
    },
    n8ao: {
      enabled: true,
      halfRes: true,
      aoSamples: 4,
      denoiseSamples: 1,
      denoiseIterations: 1,
      intensity: 1.12,
    },
    bloom: { intensity: 0.24, threshold: 1.16, radius: 0.60 },
    grade: { cinematicMix: 1.0, vignette: 0.20, grain: 0.0030, contrast: 1.08, sat: 0.99, ca: 0.00052, filmHarmony: 0.82 },
    optics: 1.0,
    refrScale: 0.38,
    refractionSkip: 2,
    treeDensity: 1.0,
    snowScale: 0.92,
    snowMaxPointPx: 13.5,
    snowDriftMaxPx: 20.0,
    snowStreaks: true,
  },
};

export function normalizeQualityTier(tier) {
  if (typeof tier === 'string') {
    const k = tier.trim().toLowerCase();
    if (QUALITY_PRESETS[k]) return k;
  }
  return 'high';
}

export function getSavedQualityTierRaw() {
  try {
    const raw = window.localStorage?.getItem(QUALITY_STORAGE_KEY);
    if (raw && QUALITY_PRESETS[raw]) return raw;
  } catch (_) {
    // file:// 或隐私模式禁止 localStorage 时安全回退
  }
  return null;
}

/**
 * 首次访问硬件自检（Auto-Tier）：
 * - 移动端 / 软件渲染器 / 核显 / 低核数设备默认推荐 performance（流畅模式）
 * - 独立中高端 GPU / Apple Silicon Pro+ 默认推荐 high（高画质）
 */
export function detectHardwareQualityTier(gl = null) {
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4;
  const memGB = typeof navigator !== 'undefined' ? (navigator.deviceMemory || 8) : 8;
  const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
  const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(ua);
  const isMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua)
    || (typeof window !== 'undefined' && Math.min(window.innerWidth || 1280, window.innerHeight || 720) < 640);

  let gpu = '';
  try {
    if (gl && typeof gl.getExtension === 'function') {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      }
      if (!gpu) gpu = String(gl.getParameter(gl.RENDERER) || '');
    }
  } catch (_) {}

  if (isMobile) {
    return { tier: 'performance', reason: 'mobile', gpu, cores, memGB, dpr, isSafari };
  }
  if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render|Subzero/i.test(gpu)) {
    return { tier: 'performance', reason: 'software-renderer', gpu, cores, memGB, dpr, isSafari };
  }
  // 中高端独立显卡 / Apple Silicon M 系列高性能版 -> 默认 high（Safari 显存敏感默认稳妥进 performance）
  const isStrongDiscrete =
    /\bRTX\b|GTX\s*(16|107|108|20)|RX\s*(5[6-9]\d\d|6[6-9]\d\d|7[6-9]\d\d|8\d\d\d|9\d\d\d)|Radeon\s+Pro|Quadro|RTX\s*A\d|Arc\s*[AB][57]|Apple\s+M[1-9]\s*(Pro|Max|Ultra)|Apple\s+M[3-9]/i.test(gpu);
  if (isStrongDiscrete && !isSafari) {
    return { tier: 'high', reason: 'discrete-gpu', gpu, cores, memGB, dpr, isSafari };
  }
  // 常见核显 / 轻薄本 / 老旧显卡 / 低内存或低核数设备 / Safari -> 默认 performance，保证低配首屏流畅
  const isIntegrated =
    /Intel|UHD|Iris|HD Graphics|Radeon\(TM\) Graphics|Vega\s*[3-8]|MX\s*\d{3}|GT\s*[6789]\d\d|GT\s*1030|GTX\s*(6|7|9|1050)|Mali|Adreno|PowerVR|Apple\s+M[12]\b|Apple GPU/i.test(gpu);
  if (isSafari || isIntegrated || cores <= 4 || memGB <= 4) {
    return { tier: 'performance', reason: isSafari ? 'safari-guard' : (isIntegrated ? 'integrated-gpu' : (memGB <= 4 ? 'low-memory' : 'low-cores')), gpu, cores, memGB, dpr, isSafari };
  }
  return {
    tier: 'performance',
    reason: 'conservative-default',
    gpu,
    cores,
    memGB,
    dpr,
    isSafari,
  };
}

export function loadSavedQualityTier(defaultTier = 'high') {
  const saved = getSavedQualityTierRaw();
  if (saved) return saved;
  return normalizeQualityTier(defaultTier);
}

export function saveQualityTier(tier) {
  try {
    window.localStorage?.setItem(QUALITY_STORAGE_KEY, tier);
  } catch (_) {}
}

/**
 * 创建集中式三档画质管理器。
 * 每次 setQuality(tier) 仅热更新渲染器/通道参数与复用的 RenderTarget 尺寸，绝不重建场景。
 */
export function createQualityManager({
  initialTier = null,
  defaultTier = 'high',
  onApply,
  onToast,
  controlsRoot = null,
}) {
  let currentTier = normalizeQualityTier(initialTier || loadSavedQualityTier(defaultTier));
  let switchCount = 0;

  function syncButtons(tier) {
    if (!controlsRoot) return;
    const btns = controlsRoot.querySelectorAll('button[data-quality]');
    for (const btn of btns) {
      const active = btn.dataset.quality === tier;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function apply(tier, { persist = true, silent = false, force = false } = {}) {
    const next = normalizeQualityTier(tier);
    if (!force && next === currentTier) {
      syncButtons(next);
      return QUALITY_PRESETS[next];
    }
    currentTier = next;
    switchCount += 1;
    const preset = QUALITY_PRESETS[next];
    if (persist) saveQualityTier(next);
    syncButtons(next);
    if (typeof onApply === 'function') onApply(preset);
    if (!silent && typeof onToast === 'function') onToast(preset.toastText);
    return preset;
  }

  function cycle({ persist = true, silent = false } = {}) {
    const idx = QUALITY_ORDER.indexOf(currentTier);
    const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    return apply(next, { persist, silent });
  }

  if (controlsRoot) {
    controlsRoot.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-quality]');
      if (!btn) return;
      e.stopPropagation();
      apply(btn.dataset.quality, { persist: true, silent: false });
    });
    syncButtons(currentTier);
  }

  return {
    getTier: () => currentTier,
    getPreset: () => QUALITY_PRESETS[currentTier],
    getSwitchCount: () => switchCount,
    setQuality: (tier, opts = {}) => apply(tier, opts),
    cycleQuality: (opts = {}) => cycle(opts),
    init: () => apply(currentTier, { persist: false, silent: true, force: true }),
  };
}
