import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : (x > b ? b : x));
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Decode a base64 string into an ArrayBuffer (used when single-file build injects inline assets).
 */
function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/**
 * Load an image & extract its alpha channel (forest density mask) on CPU without touching heightmap bit-depth.
 */
function extractSplatAlpha(image, expectedRes) {
  try {
    const w = image.naturalWidth || image.width || expectedRes;
    const h = image.naturalHeight || image.height || expectedRes;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const alpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) alpha[i] = rgba[i * 4 + 3];
    return { data: alpha, width: w, height: h };
  } catch (_) {
    return null;
  }
}

async function fetchWithTimeoutRetry(url, asType = 'arrayBuffer', timeoutMs = 15000, retries = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
      const data = asType === 'json' ? await resp.json() : (asType === 'blob' ? await resp.blob() : await resp.arrayBuffer());
      if (timer) clearTimeout(timer);
      return data;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
    }
  }
  throw lastErr || new Error(`Failed to fetch ${url}`);
}

function loadImageOptional(url, timeoutMs = 7000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(v);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

function extractShadowRGB(image, expectedRes) {
  if (!image) return null;
  try {
    const w = image.naturalWidth || image.width || 0;
    const h = image.naturalHeight || image.height || 0;
    if (w !== expectedRes || h !== expectedRes) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const n = w * h;
    const inv = 1.0 / 255.0;
    const visM = new Float32Array(n);
    const visE = new Float32Array(n);
    const skyAO = new Float32Array(n);
    let bMax = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      visM[i] = rgba[o] * inv;
      visE[i] = rgba[o + 1] * inv;
      const b = rgba[o + 2];
      if (b > bMax) bMax = b;
      skyAO[i] = b * inv;
    }
    // Backward compatibility: legacy RG-only shadow maps have B=0 -> default skyAO to 1.0
    if (bMax <= 2) skyAO.fill(1.0);
    return { visM, visE, skyAO, hasSkyAO: bMax > 2 };
  } catch (_) {
    return null;
  }
}

/**
 * Gaea-Interchangeable 16-bit Glacial Terrain Loader
 * Strictly unpacks Little-Endian Uint16 heightmap via DataView (zero 8-bit Canvas quantization).
 * Shares a single bilinear sampler across terrain mesh displacement, CPU getGroundHeight(), footprints, bridge & trees.
 */
export async function loadGlacierTerrain(basePath = './assets/terrain', { onProgress } = {}) {
  const injected = window.__TERRAIN_ASSETS || null;

  const TERRAIN_VER = 'v=20261225r59';
  const metaUrl = `${basePath}/terrain-meta.json?${TERRAIN_VER}`;
  const binUrl = `${basePath}/heightmap.bin?${TERRAIN_VER}`;
  const normUrl = injected?.normalMacroUrl || `${basePath}/normal_macro.webp?${TERRAIN_VER}`;
  const normFallbackUrl = `${basePath}/normal_macro.png?${TERRAIN_VER}`;
  const splatUrl = injected?.splatMapUrl || `${basePath}/splatmap.webp?${TERRAIN_VER}`;
  const splatFallbackUrl = `${basePath}/splatmap.png?${TERRAIN_VER}`;
  const shadowCoarseUrl = injected?.shadowCoarseUrl || `${basePath}/shadow_coarse.png?${TERRAIN_VER}`;
  const shadowFineUrl = injected?.shadowFineUrl || `${basePath}/shadow_fine.png?${TERRAIN_VER}`;

  const texLoader = new THREE.TextureLoader();
  const loadTex = async (url, fallbackRGBA = [128, 128, 255, 255], altUrl = null) => {
    if (typeof url === 'string' && url.startsWith('data:')) {
      return new Promise((resolve, reject) => texLoader.load(url, resolve, undefined, reject));
    }
    const tryUrls = altUrl && altUrl !== url ? [url, altUrl] : [url];
    for (const u of tryUrls) {
      try {
        const blob = await fetchWithTimeoutRetry(u, 'blob', 15000, 1);
        const objUrl = URL.createObjectURL(blob);
        return await new Promise((resolve, reject) => {
          texLoader.load(
            objUrl,
            (t) => { URL.revokeObjectURL(objUrl); resolve(t); },
            undefined,
            (e) => { URL.revokeObjectURL(objUrl); reject(e); },
          );
        });
      } catch (err) {
        if (u === tryUrls[tryUrls.length - 1]) {
          console.warn(`[terrain-loader] Texture ${u} failed, using fallback:`, err);
        }
      }
    }
    const fb = new THREE.DataTexture(new Uint8Array(fallbackRGBA), 1, 1, THREE.RGBAFormat);
    fb.needsUpdate = true;
    return fb;
  };

  let doneCount = 0;
  const totalSteps = 6;
  const stepDone = (label) => {
    doneCount++;
    if (typeof onProgress === 'function') {
      try { onProgress(doneCount / totalSteps, label); } catch (_) {}
    }
  };

  const [meta, binBuf, normalMacroTex, splatMapTex, shadowCoarseImg, shadowFineImg] = await Promise.all([
    (injected?.meta
      ? Promise.resolve(injected.meta)
      : fetchWithTimeoutRetry(metaUrl, 'json', 15000, 2)
    ).then((v) => { stepDone('已读取山谷地貌元数据…'); return v; }),
    (injected?.heightmapB64
      ? Promise.resolve(base64ToArrayBuffer(injected.heightmapB64))
      : fetchWithTimeoutRetry(binUrl, 'arrayBuffer', 20000, 2)
    ).then((v) => { stepDone('已下载 16-bit 冰川高度场…'); return v; }),
    loadTex(normUrl, [128, 128, 255, 255], normFallbackUrl).then((v) => { stepDone('已载入山脉法线贴图…'); return v; }),
    loadTex(splatUrl, [255, 0, 0, 140], splatFallbackUrl).then((v) => { stepDone('已载入林线与雪地分布图…'); return v; }),
    loadImageOptional(shadowCoarseUrl, 7000).then((v) => { stepDone('已载入远山光影贴图…'); return v; }),
    loadImageOptional(shadowFineUrl, 7000).then((v) => { stepDone('已载入河谷光影贴图…'); return v; }),
  ]);

  const res = meta.res | 0;
  const expectedBytes = res * res * 2;
  if (binBuf.byteLength < expectedBytes) {
    throw new Error(`heightmap.bin size mismatch: got ${binBuf.byteLength}, expected ${expectedBytes}`);
  }

  // Strictly read Little-Endian Uint16 via DataView (endian-safe, zero 8-bit truncation)
  const dv = new DataView(binBuf);
  const heights = new Float32Array(res * res);
  const minY = Number(meta.minY);
  const maxY = Number(meta.maxY);
  const scaleY = (maxY - minY) / 65535.0;
  for (let i = 0; i < res * res; i++) {
    heights[i] = minY + dv.getUint16(i * 2, true) * scaleY;
  }

  // Configure Linear textures with flipY = false so PNG row 0 === heightmap row 0 (v = 0)
  normalMacroTex.colorSpace = THREE.NoColorSpace;
  normalMacroTex.flipY = false;
  normalMacroTex.wrapS = THREE.ClampToEdgeWrapping;
  normalMacroTex.wrapT = THREE.ClampToEdgeWrapping;
  normalMacroTex.minFilter = THREE.LinearMipmapLinearFilter;
  normalMacroTex.magFilter = THREE.LinearFilter;
  normalMacroTex.anisotropy = 16;
  normalMacroTex.generateMipmaps = true;
  normalMacroTex.needsUpdate = true;

  splatMapTex.colorSpace = THREE.NoColorSpace;
  splatMapTex.flipY = false;
  splatMapTex.wrapS = THREE.ClampToEdgeWrapping;
  splatMapTex.wrapT = THREE.ClampToEdgeWrapping;
  splatMapTex.minFilter = THREE.LinearFilter;
  splatMapTex.magFilter = THREE.LinearFilter;
  splatMapTex.generateMipmaps = false;
  splatMapTex.needsUpdate = true;

  const forestMask = extractSplatAlpha(splatMapTex.image, res);

  const originX = Number(meta.originX);
  const originZ = Number(meta.originZ);
  const worldSizeX = Number(meta.worldSizeX);
  const worldSizeZ = Number(meta.worldSizeZ);
  const invSizeX = 1.0 / worldSizeX;
  const invSizeZ = 1.0 / worldSizeZ;
  const maxIdx = res - 1;

  /**
   * Zero-Half-Texel-Drift Bilinear Height Sampler:
   *   u = (x - originX) / worldSizeX + 0.5  ->  fx in [0, res - 1]
   */
  function sampleHeight(x, z) {
    const u = (x - originX) * invSizeX + 0.5;
    const v = (z - originZ) * invSizeZ + 0.5;
    const fx = clamp(u * maxIdx, 0.0, maxIdx - 1e-5);
    const fz = clamp(v * maxIdx, 0.0, maxIdx - 1e-5);
    const ix = fx | 0;
    const iz = fz | 0;
    const tx = fx - ix;
    const tz = fz - iz;
    const i0 = iz * res + ix;
    const h0 = lerp(heights[i0], heights[i0 + 1], tx);
    const h1 = lerp(heights[i0 + res], heights[i0 + res + 1], tx);
    return lerp(h0, h1, tz);
  }

  /**
   * Sample splatmap.a (natural subalpine conifer forest probability density in [0, 1]).
   */
  function sampleForestDensity(x, z) {
    if (!forestMask) return 0.5;
    const u = (x - originX) * invSizeX + 0.5;
    const v = (z - originZ) * invSizeZ + 0.5;
    if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
    const fw = forestMask.width - 1;
    const fh = forestMask.height - 1;
    const fx = clamp(u * fw, 0.0, fw - 1e-5);
    const fz = clamp(v * fh, 0.0, fh - 1e-5);
    const ix = fx | 0;
    const iz = fz | 0;
    const tx = fx - ix;
    const tz = fz - iz;
    const i0 = iz * forestMask.width + ix;
    const a0 = lerp(forestMask.data[i0], forestMask.data[i0 + 1], tx);
    const a1 = lerp(forestMask.data[i0 + forestMask.width], forestMask.data[i0 + forestMask.width + 1], tx);
    return lerp(a0, a1, tz) * (1.0 / 255.0);
  }

  const coarseShadowRGB = extractShadowRGB(shadowCoarseImg, res);
  const fineShadowRGB = extractShadowRGB(shadowFineImg, res);
  const bakedShadows = (coarseShadowRGB && fineShadowRGB)
    ? {
        coarseVisM: coarseShadowRGB.visM,
        coarseVisE: coarseShadowRGB.visE,
        coarseSkyAO: coarseShadowRGB.skyAO,
        fineVisM: fineShadowRGB.visM,
        fineVisE: fineShadowRGB.visE,
        fineSkyAO: fineShadowRGB.skyAO,
        hasSkyAO: coarseShadowRGB.hasSkyAO && fineShadowRGB.hasSkyAO,
      }
    : null;

  return {
    meta,
    res,
    heights,
    normalMacroTex,
    splatMapTex,
    bakedShadows,
    sampleHeight,
    sampleForestDensity,
  };
}
