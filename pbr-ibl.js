import * as THREE from 'three';
import { HDRLoader } from './vendor/addons/loaders/HDRLoader.js';

const PBR_SLOTS = ['snow', 'rock', 'wood_log', 'wood_floor', 'ice', 'deck_planks'];
const IBL_SLOTS = ['night', 'dawn', 'noon', 'dusk', 'indoor'];

/** 1×1 neutral fallback DataTexture (zero-404 safety net) */
function makeSolidTex(r, g, b, linear = true) {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function configureTex(tex, isColor, maxAniso) {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function base64ToArrayBuffer(b64) {
  const clean = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64;
  const bin = atob(clean);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function parseHdrBufferToTexture(hdrLoader, buffer) {
  const texData = hdrLoader.parse(buffer);
  const tex = new THREE.DataTexture(
    texData.data,
    texData.width,
    texData.height,
    THREE.RGBAFormat,
    texData.type,
  );
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = texData.colorSpace || THREE.LinearSRGBColorSpace;
  tex.minFilter = texData.minFilter || THREE.LinearFilter;
  tex.magFilter = texData.magFilter || THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = texData.flipY !== undefined ? texData.flipY : true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Load all 5 standardized scanned PBR material sets (`snow`, `rock`, `wood_log`, `wood_floor`, `ice`).
 * Strictly enforces:
 *   - albedo.webp    -> THREE.SRGBColorSpace
 *   - normal_gl.webp -> THREE.NoColorSpace (OpenGL +Y Up)
 *   - orm.webp       -> THREE.NoColorSpace (R=AO, G=Roughness, B=Metalness)
 */
export async function loadScannedPBRSuite(renderer, basePath = './assets/pbr') {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
  const injected = window.__PBR_ASSETS || null;
  const loader = new THREE.TextureLoader();

  const loadOne = (url, isColor, fbRGB) => new Promise((resolve) => {
    if (!url) {
      resolve({ tex: makeSolidTex(fbRGB[0], fbRGB[1], fbRGB[2], !isColor), loaded: false });
      return;
    }
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };
    const timer = setTimeout(() => {
      finish({ tex: makeSolidTex(fbRGB[0], fbRGB[1], fbRGB[2], !isColor), loaded: false });
    }, 10000);
    loader.load(
      url,
      (tex) => finish({ tex: configureTex(tex, isColor, maxAniso), loaded: true }),
      undefined,
      () => finish({ tex: makeSolidTex(fbRGB[0], fbRGB[1], fbRGB[2], !isColor), loaded: false }),
    );
  });

  const suite = {};
  const report = {};

  await Promise.all(
    PBR_SLOTS.map(async (slot) => {
      const injSlot = injected?.[slot] || null;
      const albUrl = injSlot?.albedo || `${basePath}/${slot}/albedo.webp?v=20261217i`;
      const norUrl = injSlot?.normal_gl || `${basePath}/${slot}/normal_gl.webp?v=20261217i`;
      const ormUrl = injSlot?.orm || `${basePath}/${slot}/orm.webp?v=20261217i`;

      const [alb, nor, orm] = await Promise.all([
        loadOne(albUrl, true, [200, 205, 215]),
        loadOne(norUrl, false, [128, 128, 255]),
        loadOne(ormUrl, false, [255, 200, 0]),
      ]);

      suite[slot] = {
        albedo: alb.tex,
        normal_gl: nor.tex,
        orm: orm.tex,
        cloneWithRepeat(rx, ry = rx) {
          const dup = (src, isCol) => {
            const t = src.clone();
            t.colorSpace = isCol ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(rx, ry);
            t.anisotropy = maxAniso;
            t.needsUpdate = true;
            return t;
          };
          return {
            albedo: dup(alb.tex, true),
            normal_gl: dup(nor.tex, false),
            orm: dup(orm.tex, false),
          };
        },
      };

      report[slot] = {
        loaded: alb.loaded && nor.loaded && orm.loaded,
        albedoColorSpace: alb.tex.colorSpace,
        normalColorSpace: nor.tex.colorSpace,
        ormColorSpace: orm.tex.colorSpace,
        linearValid: nor.tex.colorSpace === THREE.NoColorSpace && orm.tex.colorSpace === THREE.NoColorSpace,
        anisotropy: maxAniso,
      };
    }),
  );

  suite.report = report;
  return suite;
}

/**
 * Phase 2: Offline 4-Time-of-Day True 32-bit HDRI + Dedicated Cabin Indoor Reflection Probe
 * - Supports both single-file `window.__HDRI_ASSETS` (zero-404 `file://`) and `./assets/hdri/manifest.json`
 * - Uses Three.js `HDRLoader` (Float/HalfFloat) -> `PMREMGenerator`
 * - Supports live A/B toggling via `setHdriMode('hdr' | 'procedural')`
 */
export async function createOfflineIBLSystem(renderer, scene, hdriBasePath = './assets/hdri', { deferSecondary = false } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const hdrLoader = new HDRLoader();
  const hdrEnvMaps = {};
  const procEnvMaps = {};
  const sourceKind = {};
  const slotMeta = {};

  const injectedHdri = window.__HDRI_ASSETS || null;
  let manifestFiles = {};
  let manifestMeta = {};

  if (injectedHdri && injectedHdri.files) {
    manifestFiles = injectedHdri.files;
    manifestMeta = injectedHdri.meta || {};
  } else {
    try {
      const resp = await fetch(`${hdriBasePath}/manifest.json`);
      if (resp.ok) {
        const json = await resp.json();
        manifestFiles = json?.files || {};
        manifestMeta = json?.meta || {};
      }
    } catch (_) {}
  }

  const presets = {
    night: {
      zenith: new THREE.Color(0.035, 0.065, 0.145),
      horizon: new THREE.Color(0.085, 0.175, 0.285),
      ground: new THREE.Color(0.045, 0.062, 0.105),
      sunCol: new THREE.Color(0.32, 0.48, 0.78),
      sunDir: new THREE.Vector3(-0.42, 0.62, 0.66).normalize(),
      aurora: 1.0,
    },
    dawn: {
      zenith: new THREE.Color(0.24, 0.36, 0.66),
      horizon: new THREE.Color(1.45, 0.78, 0.56),
      ground: new THREE.Color(0.22, 0.24, 0.30),
      sunCol: new THREE.Color(2.8, 1.45, 0.85),
      sunDir: new THREE.Vector3(0.86, 0.24, 0.44).normalize(),
      aurora: 0.0,
    },
    noon: {
      zenith: new THREE.Color(0.32, 0.54, 0.94),
      horizon: new THREE.Color(0.76, 0.86, 0.98),
      ground: new THREE.Color(0.46, 0.52, 0.62),
      sunCol: new THREE.Color(3.6, 3.4, 3.1),
      sunDir: new THREE.Vector3(0.16, 0.62, 0.76).normalize(),
      aurora: 0.0,
    },
    dusk: {
      zenith: new THREE.Color(0.18, 0.20, 0.42),
      horizon: new THREE.Color(1.55, 0.62, 0.42),
      ground: new THREE.Color(0.18, 0.17, 0.24),
      sunCol: new THREE.Color(3.2, 1.15, 0.52),
      sunDir: new THREE.Vector3(-0.84, 0.22, 0.49).normalize(),
      aurora: 0.12,
    },
    indoor: {
      zenith: new THREE.Color(0.22, 0.14, 0.08),
      horizon: new THREE.Color(0.28, 0.17, 0.11),
      ground: new THREE.Color(0.16, 0.10, 0.06),
      sunCol: new THREE.Color(2.2, 0.95, 0.32),
      sunDir: new THREE.Vector3(-0.26, -0.06, -0.96).normalize(),
      aurora: 0.0,
    },
  };

  function bakeProceduralSkyPMREM(cfg) {
    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(20, 32, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: cfg.zenith },
        uHorizon: { value: cfg.horizon },
        uGround: { value: cfg.ground },
        uSunCol: { value: cfg.sunCol },
        uSunDir: { value: cfg.sunDir },
        uAurora: { value: cfg.aurora },
      },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        precision highp float;
        uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround;
        uniform vec3 uSunCol; uniform vec3 uSunDir; uniform float uAurora;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float y = d.y;
          vec3 col = y >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.58))
            : mix(uHorizon * 0.65, uGround, pow(clamp(-y, 0.0, 1.0), 0.55));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunCol * (pow(sd, 12.0) * 0.35 + pow(sd, 96.0) * 1.45);
          if (uAurora > 0.01 && y > 0.08) {
            float band = exp(-pow((y - 0.36) * 4.5, 2.0)) * smoothstep(-0.3, 0.7, -d.z);
            float wave = 0.55 + 0.45 * sin(d.x * 7.0 + d.z * 3.0);
            col += vec3(0.14, 0.52, 0.46) * band * wave * uAurora * 0.72;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);
    const rt = pmrem.fromScene(envScene, 0.02);
    domeGeo.dispose();
    domeMat.dispose();
    return rt;
  }

  function ensureProcedural(key) {
    if (!procEnvMaps[key]) {
      procEnvMaps[key] = bakeProceduralSkyPMREM(presets[key] || presets.night);
    }
    return procEnvMaps[key];
  }

  const pendingLoads = new Map();
  let secondaryWarmStarted = false;

  for (const key of IBL_SLOTS) {
    const meta = manifestMeta[key] || {};
    slotMeta[key] = {
      width: meta.width || 512,
      height: meta.height || 256,
      bytes: meta.bytes || 0,
      sizeKB: meta.sizeKB || 0,
      rotationY: meta.rotationY || 0,
      envIntensity: meta.envIntensity ?? (key === 'indoor' ? 0.52 : (key === 'night' ? 0.80 : (key === 'noon' ? 0.90 : 0.86))),
      meanLuminance: meta.meanLuminance || 0,
      peakLuminance: meta.peakLuminance || 0,
      rawSource: meta.source || 'unknown',
    };
  }

  async function ensureSlot(key) {
    const k = presets[key] ? key : 'night';
    if (hdrEnvMaps[k]) return hdrEnvMaps[k];
    if (pendingLoads.has(k)) return pendingLoads.get(k);

    const task = (async () => {
      const entry = manifestFiles[k];
      const meta = manifestMeta[k] || {};
      if (entry) {
        try {
          let tex = null;
          if (typeof entry === 'string' && (entry.startsWith('data:') || injectedHdri)) {
            const buf = base64ToArrayBuffer(entry);
            tex = parseHdrBufferToTexture(hdrLoader, buf);
          } else {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const tmr = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null;
            try {
              const r = await fetch(`${hdriBasePath}/${entry}`, ctrl ? { signal: ctrl.signal } : undefined);
              if (!r.ok) throw new Error(`HDR HTTP ${r.status}`);
              const buf = await r.arrayBuffer();
              if (tmr) clearTimeout(tmr);
              tex = parseHdrBufferToTexture(hdrLoader, buf);
            } catch (fetchErr) {
              if (tmr) clearTimeout(tmr);
              throw fetchErr;
            }
          }
          hdrEnvMaps[k] = pmrem.fromEquirectangular(tex);
          tex.dispose();
          const label = meta.file || (typeof entry === 'string' && !entry.startsWith('data:') ? entry : `${k}.hdr`);
          sourceKind[k] = `hdr:${label}`;
          if ((activeIndoor && k === 'indoor') || (!activeIndoor && activePhase === k)) {
            applyCurrentEnv();
          }
          return hdrEnvMaps[k];
        } catch (err) {
          console.warn(`[pbr-ibl] HDR load failed for ${k}, falling back to procedural PMREM:`, err);
        }
      }
      hdrEnvMaps[k] = ensureProcedural(k);
      sourceKind[k] = 'procedural_hdr_sky_pmrem';
      if ((activeIndoor && k === 'indoor') || (!activeIndoor && activePhase === k)) {
        applyCurrentEnv();
      }
      return hdrEnvMaps[k];
    })().finally(() => {
      pendingLoads.delete(k);
    });

    pendingLoads.set(k, task);
    return task;
  }

  let hdriMode = 'hdr'; // 'hdr' | 'procedural'
  let activePhase = 'night';
  let activeIndoor = false;
  let activeEnvKey = 'night';

  function applyCurrentEnv() {
    const wantKey = activeIndoor ? 'indoor' : activePhase;
    const targetKey = (hdriMode === 'procedural' || hdrEnvMaps[wantKey] || procEnvMaps[wantKey]) ? wantKey : 'night';
    const rt = hdriMode === 'procedural'
      ? ensureProcedural(targetKey)
      : (hdrEnvMaps[targetKey] || ensureProcedural(targetKey));
    activeEnvKey = targetKey;
    if (rt && rt.texture) {
      scene.environment = rt.texture;
    }
    if (scene.environmentRotation && typeof scene.environmentRotation.y === 'number') {
      scene.environmentRotation.y = slotMeta[targetKey]?.rotationY || 0;
    }
    if (activeIndoor) {
      scene.environmentIntensity = hdriMode === 'procedural' ? 0.32 : 0.48;
    } else {
      const fallbackInt = targetKey === 'night' ? 0.80 : (targetKey === 'noon' ? 0.90 : 0.86);
      scene.environmentIntensity = slotMeta[targetKey]?.envIntensity ?? fallbackInt;
    }
  }

  // 首屏固定处于雪夜：仅同步加载并烘焙 night.hdr（105.5 KB），其余 4 档按需或首屏后后台预热
  await ensureSlot('night');
  if (!deferSecondary) {
    for (const key of IBL_SLOTS) {
      if (key !== 'night') await ensureSlot(key);
    }
  }

  function warmSecondaryIBLs() {
    if (secondaryWarmStarted) return;
    secondaryWarmStarted = true;
    const rest = IBL_SLOTS.filter((k) => k !== 'night');
    (async () => {
      for (const key of rest) {
        await ensureSlot(key);
        await new Promise((r) => setTimeout(r, 80));
      }
    })();
  }

  applyCurrentEnv();

  function setPhase(phaseKey, isIndoor = false) {
    const nextPhase = presets[phaseKey] ? phaseKey : 'night';
    const nextIndoor = !!isIndoor;
    const needKey = nextIndoor ? 'indoor' : nextPhase;
    if (!hdrEnvMaps[needKey] && hdriMode === 'hdr') {
      ensureSlot(needKey);
    }
    if (nextPhase !== activePhase || nextIndoor !== activeIndoor) {
      activePhase = nextPhase;
      activeIndoor = nextIndoor;
      applyCurrentEnv();
    }
  }

  function setHdriMode(mode) {
    const next = mode === 'procedural' ? 'procedural' : 'hdr';
    if (next !== hdriMode) {
      hdriMode = next;
      if (hdriMode === 'hdr') {
        const needKey = activeIndoor ? 'indoor' : activePhase;
        if (!hdrEnvMaps[needKey]) ensureSlot(needKey);
      }
      applyCurrentEnv();
    }
    return hdriMode;
  }

  function getIndoorEnvTexture() {
    if (hdriMode === 'procedural') {
      const rt = ensureProcedural('indoor');
      return rt ? rt.texture : null;
    }
    if (!hdrEnvMaps.indoor) {
      ensureSlot('indoor');
      const rt = ensureProcedural('indoor');
      return rt ? rt.texture : null;
    }
    return hdrEnvMaps.indoor ? hdrEnvMaps.indoor.texture : null;
  }

  function getState() {
    return {
      mode: hdriMode,
      activePhase,
      activeEnvKey,
      indoor: activeIndoor,
      hasEnvironment: !!scene.environment,
      environmentIntensity: +(scene.environmentIntensity || 0).toFixed(3),
      environmentRotationY: +(scene.environmentRotation?.y || 0).toFixed(3),
      sources: { ...sourceKind },
      meta: slotMeta,
    };
  }

  return {
    setPhase,
    setHdriMode,
    ensureSlot,
    warmSecondaryIBLs,
    getIndoorEnvTexture,
    getState,
    getIblTelemetry: getState,
    dispose() {
      for (const k of IBL_SLOTS) {
        if (hdrEnvMaps[k] && hdrEnvMaps[k] !== procEnvMaps[k]) hdrEnvMaps[k].dispose?.();
        procEnvMaps[k]?.dispose?.();
      }
      pmrem.dispose();
    },
  };
}
