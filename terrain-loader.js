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

function loadImageOptional(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function extractShadowRG(image, expectedRes) {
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
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      visM[i] = rgba[o] * inv;
      visE[i] = rgba[o + 1] * inv;
    }
    return { visM, visE };
  } catch (_) {
    return null;
  }
}

/**
 * Gaea-Interchangeable 16-bit Glacial Terrain Loader
 * Strictly unpacks Little-Endian Uint16 heightmap via DataView (zero 8-bit Canvas quantization).
 * Shares a single bilinear sampler across terrain mesh displacement, CPU getGroundHeight(), footprints, bridge & trees.
 */
export async function loadGlacierTerrain(basePath = './assets/terrain') {
  const injected = window.__TERRAIN_ASSETS || null;

  const metaUrl = `${basePath}/terrain-meta.json`;
  const binUrl = `${basePath}/heightmap.bin`;
  const normUrl = injected?.normalMacroUrl || `${basePath}/normal_macro.png`;
  const splatUrl = injected?.splatMapUrl || `${basePath}/splatmap.png`;
  const shadowCoarseUrl = injected?.shadowCoarseUrl || `${basePath}/shadow_coarse.png`;
  const shadowFineUrl = injected?.shadowFineUrl || `${basePath}/shadow_fine.png`;

  const texLoader = new THREE.TextureLoader();
  const loadTex = (url) => new Promise((resolve, reject) => {
    texLoader.load(url, resolve, undefined, reject);
  });

  const [meta, binBuf, normalMacroTex, splatMapTex, shadowCoarseImg, shadowFineImg] = await Promise.all([
    injected?.meta
      ? Promise.resolve(injected.meta)
      : fetch(metaUrl).then((r) => {
          if (!r.ok) throw new Error(`Failed to fetch ${metaUrl}: ${r.status}`);
          return r.json();
        }),
    injected?.heightmapB64
      ? Promise.resolve(base64ToArrayBuffer(injected.heightmapB64))
      : fetch(binUrl).then((r) => {
          if (!r.ok) throw new Error(`Failed to fetch ${binUrl}: ${r.status}`);
          return r.arrayBuffer();
        }),
    loadTex(normUrl),
    loadTex(splatUrl),
    loadImageOptional(shadowCoarseUrl),
    loadImageOptional(shadowFineUrl),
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

  const coarseShadowRG = extractShadowRG(shadowCoarseImg, res);
  const fineShadowRG = extractShadowRG(shadowFineImg, res);
  const bakedShadows = (coarseShadowRG && fineShadowRG)
    ? {
        coarseVisM: coarseShadowRG.visM,
        coarseVisE: coarseShadowRG.visE,
        fineVisM: fineShadowRG.visM,
        fineVisE: fineShadowRG.visE,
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
