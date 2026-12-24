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
    ssr: {
      enabled: false,
      scale: 0.5,
      steps: 0,
      binarySteps: 0,
      blurPasses: 0,
      maxRough: 0.58,
      indirectBounce: 0.0,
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
    bloom: { intensity: 0.10, threshold: 1.52, radius: 0.36 },
    grade: { cinematicMix: 0.0, vignette: 0.12, grain: 0.0, contrast: 1.04, sat: 1.02, ca: 0.0 },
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
    toastText: '画质切换：高画质（半分辨率 AO/SSR · 体积光 · 3 级 CSM）',
    dprCap: 1.25,
    maxPixels: 2100000,
    useRefraction: true,
    ssr: {
      enabled: true,
      scale: 0.5,
      steps: 12,
      binarySteps: 3,
      blurPasses: 1,
      maxRough: 0.58,
      indirectBounce: 0.0,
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
      fade: true,
      updateSkip: 2,
    },
    n8ao: {
      enabled: true,
      halfRes: true,
      aoSamples: 8,
      denoiseSamples: 3,
      intensity: 1.10,
    },
    bloom: { intensity: 0.11, threshold: 1.48, radius: 0.38 },
    grade: { cinematicMix: 0.0, vignette: 0.14, grain: 0.002, contrast: 1.06, sat: 1.03, ca: 0.0 },
    optics: 0.35,
    refrScale: 0.60,
    refractionSkip: 2,
    treeDensity: 0.88,
    snowScale: 1.0,
    snowMaxPointPx: 13.0,
    snowDriftMaxPx: 20.0,
    snowStreaks: true,
  },
  cinematic: {
    id: 'cinematic',
    label: '电影级',
    toastText: '画质切换：电影级（4K 超清 · 4×MSAA · 胶片黑柔光晕与红橙 Halation · 全分辨率 N8AO/SSR · 满血体积雾与雪晶光学）',
    dprCap: 2.0,
    maxPixels: 8300000,
    useRefraction: true,
    ssr: {
      enabled: true,
      scale: 1.0,
      steps: 64,
      binarySteps: 8,
      blurPasses: 2,
      maxRough: 0.88,
      indirectBounce: 0.46,
    },
    volumetrics: {
      enabled: true,
      outdoorEnabled: true,
      mode: 'cinematic',
      conesEnabled: true,
      valleyScatter: 0.56,
      windowShafts: true,
      windowIntensity: 1.18,
      dustScale: 1.35,
    },
    csm: {
      cascades: 3,
      shadowMapSize: 2048,
      maxFar: 980,
      lambda: 0.84,
      fade: true,
      updateSkip: 1,
    },
    n8ao: {
      enabled: true,
      halfRes: false,
      aoSamples: 24,
      denoiseSamples: 6,
      intensity: 1.32,
    },
    bloom: { intensity: 0.24, threshold: 1.30, radius: 0.64 },
    grade: { cinematicMix: 1.0, vignette: 0.20, grain: 0.0036, contrast: 1.08, sat: 1.05, ca: 0.00058 },
    optics: 1.0,
    refrScale: 0.88,
    refractionSkip: 1,
    treeDensity: 1.0,
    snowScale: 1.15,
    snowMaxPointPx: 16.0,
    snowDriftMaxPx: 24.0,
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
