import * as THREE from "../../vendor/three.module.min.js";

/**
 * Phase 2: Runtime 3-Channel Cycles Path-Traced Lightmap Fusion
 * - Channel 1 (`cabin_gi_fire.webp`): Pure multi-bounce fireplace indirect GI (gamma2-encoded HDR)
 * - Channel 2 (`cabin_gi_window.webp`): Neutral white window indirect GI (tinted live by 4 phases + curtains)
 * - Channel 3 (`cabin_gi_ao.webp`): Cycles multi-bounce contact AO
 *
 * Safely chains existing `material.onBeforeCompile` hooks (e.g. woodFloor wear roughness)
 * and uses `uv1` strictly with `(0, 0)` auto-masking so shared unmapped meshes are unaffected.
 */

function makeNeutralTex(r, g, b) {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function configureLightmapTex(tex, maxAniso) {
  tex.colorSpace = THREE.NoColorSpace; // linear shader decode (t*t * maxRadiance)
  tex.flipY = true;                    // matches Blender baked PNG/WebP bottom-up UV
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createCabinLightmapRuntime({ renderer, root, uvStats = null, basePath = "./assets/lightmaps" }) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);

  const fallbackBlack = makeNeutralTex(0, 0, 0);
  const fallbackWhite = makeNeutralTex(255, 255, 255);

  const uniforms = {
    uCabinGiFireMap: { value: fallbackBlack },
    uCabinGiWinMap: { value: fallbackBlack },
    uCabinGiAoMap: { value: fallbackWhite },
    uCabinGiFireMax: { value: 1.0 },
    uCabinGiWinMax: { value: 1.0 },
    uCabinLmEnabled: { value: 0.0 },
    uCabinFireGiWeight: { value: 1.0 },
    uCabinWinGiWeight: { value: 1.0 },
    uCabinWinGiTint: { value: new THREE.Color(0.45, 0.78, 1.0) },
    uCabinBakeAoStrength: { value: 0.76 },
    uCabinChandelierGiLift: { value: 1.0 },
  };

  let enabledFlag = true;
  let loadedReady = false;
  let loadedSource = "pending";
  let manifestData = null;
  let patchedMaterialCount = 0;
  const loadedTextures = [];

  function patchMaterialWithCabinLightmap(mat) {
    if (!mat || mat.userData?.__cabinLightmapPatched) return;
    if (!(mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial)) return;
    mat.userData = mat.userData || {};
    mat.userData.__cabinLightmapPatched = true;

    const prevOBC = mat.onBeforeCompile;
    const prevKeyFn = mat.customProgramCacheKey;

    mat.onBeforeCompile = (shader, r) => {
      if (typeof prevOBC === "function") prevOBC.call(mat, shader, r);

      Object.assign(shader.uniforms, uniforms);

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
#ifndef USE_UV1
attribute vec2 uv1;
#endif
varying vec2 vCabinLmUv;`,
        )
        .replace(
          "#include <uv_vertex>",
          `#include <uv_vertex>
vCabinLmUv = uv1;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform sampler2D uCabinGiFireMap;
uniform sampler2D uCabinGiWinMap;
uniform sampler2D uCabinGiAoMap;
uniform float uCabinGiFireMax;
uniform float uCabinGiWinMax;
uniform float uCabinLmEnabled;
uniform float uCabinFireGiWeight;
uniform float uCabinWinGiWeight;
uniform vec3 uCabinWinGiTint;
uniform float uCabinBakeAoStrength;
uniform float uCabinChandelierGiLift;
varying vec2 vCabinLmUv;`,
        )
        .replace(
          "#include <lights_fragment_maps>",
          `#include <lights_fragment_maps>
float _cabinLmMask = step(0.002, vCabinLmUv.x + vCabinLmUv.y) * uCabinLmEnabled;
if (_cabinLmMask > 0.5) {
  vec3 _lmFireTex = texture2D(uCabinGiFireMap, vCabinLmUv).rgb;
  vec3 _lmWinTex  = texture2D(uCabinGiWinMap, vCabinLmUv).rgb;
  vec3 _lmFire = (_lmFireTex * _lmFireTex) * uCabinGiFireMax * uCabinFireGiWeight;
  vec3 _lmWin  = (_lmWinTex * _lmWinTex) * uCabinGiWinMax * uCabinWinGiTint * uCabinWinGiWeight;
  vec3 _lmChan = vec3(0.056, 0.038, 0.022) * uCabinChandelierGiLift;
  vec3 _lmSum  = _lmFire / (vec3(1.0) + _lmFire * 0.48) + _lmWin / (vec3(1.0) + _lmWin * 0.35) + _lmChan;
  irradiance += _lmSum * 3.14159265;
}`,
        )
        .replace(
          "#include <aomap_fragment>",
          `#include <aomap_fragment>
if (_cabinLmMask > 0.5) {
  float _bakeAoRaw = texture2D(uCabinGiAoMap, vCabinLmUv).r;
  float _bakeAo = mix(1.0, clamp(_bakeAoRaw, 0.08, 1.0), uCabinBakeAoStrength);
  reflectedLight.indirectDiffuse *= _bakeAo;
  #if defined( USE_CLEARCOAT )
    clearcoatSpecularIndirect *= _bakeAo;
  #endif
  #if defined( USE_SHEEN )
    sheenSpecularIndirect *= _bakeAo;
  #endif
  #if defined( USE_ENVMAP ) && defined( STANDARD )
    float _lmDotNV = saturate( dot( geometryNormal, geometryViewDir ) );
    reflectedLight.indirectSpecular *= computeSpecularOcclusion( _lmDotNV, _bakeAo, material.roughness );
  #endif
}`,
        );
    };

    mat.customProgramCacheKey = () => {
      const baseKey = typeof prevKeyFn === "function" ? prevKeyFn.call(mat) : "";
      return `${baseKey}|cabin-cycles-lm-v2`;
    };
    mat.needsUpdate = true;
    patchedMaterialCount++;
  }

  // Patch every unique PBR material used by any lightmapped mesh in cabin root (supports dynamic subtree patching for R55 cabin_interior_arch.glb)
  const seenMats = new Set();
  let lightmappedMeshes = 0;
  function patchSubtree(subRoot) {
    if (!subRoot) return 0;
    let added = 0;
    subRoot.traverse((o) => {
      if (!o.isMesh || !o.userData?.hasLightmapUV || !o.geometry?.attributes?.uv1) return;
      lightmappedMeshes++;
      added++;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && !seenMats.has(m.uuid)) {
          seenMats.add(m.uuid);
          patchMaterialWithCabinLightmap(m);
        }
      }
    });
    return added;
  }
  patchSubtree(root);

  // Async loader (zero-404 in both HTTP dev server & single-file file:// mode)
  const loader = new THREE.TextureLoader();
  const loadTex = (url) => new Promise((resolve) => {
    if (!url) { resolve(null); return; }
    loader.load(
      url,
      (t) => resolve(configureLightmapTex(t, maxAniso)),
      undefined,
      () => resolve(null),
    );
  });

  const readyPromise = (async () => {
    try {
      const injected = typeof window !== "undefined" ? window.__LIGHTMAP_ASSETS : null;
      let fireUrl = null;
      let winUrl = null;
      let aoUrl = null;
      let meta = null;

      if (injected && injected.files) {
        fireUrl = injected.files.fire || null;
        winUrl = injected.files.window || null;
        aoUrl = injected.files.ao || null;
        meta = injected.meta || {};
        loadedSource = "inline_single_file";
      } else {
        const resp = await fetch(`${basePath}/manifest.json?v=20261225r56b1`);
        if (!resp.ok) {
          loadedSource = "missing_manifest";
          return false;
        }
        const json = await resp.json();
        meta = json;
        fireUrl = json?.files?.fire ? `${basePath}/${json.files.fire}?v=20261225r56b1` : null;
        winUrl = json?.files?.window ? `${basePath}/${json.files.window}?v=20261225r56b1` : null;
        aoUrl = json?.files?.ao ? `${basePath}/${json.files.ao}?v=20261225r56b1` : null;
        loadedSource = "http_cycles_webp";
      }

      const [tFire, tWin, tAo] = await Promise.all([
        loadTex(fireUrl),
        loadTex(winUrl),
        loadTex(aoUrl),
      ]);

      if (!tFire || !tWin || !tAo) {
        loadedSource = "incomplete_textures";
        return false;
      }

      loadedTextures.push(tFire, tWin, tAo);
      manifestData = meta;
      uniforms.uCabinGiFireMap.value = tFire;
      uniforms.uCabinGiWinMap.value = tWin;
      uniforms.uCabinGiAoMap.value = tAo;
      uniforms.uCabinGiFireMax.value = Number(meta?.fireMaxRadiance) || 2.5;
      uniforms.uCabinGiWinMax.value = Number(meta?.windowMaxRadiance) || 2.0;
      loadedReady = true;
      uniforms.uCabinLmEnabled.value = enabledFlag ? 1.0 : 0.0;
      return true;
    } catch (err) {
      loadedSource = `error:${err?.message || err}`;
      return false;
    }
  })();

  function setEnabled(on) {
    enabledFlag = !!on;
    uniforms.uCabinLmEnabled.value = (enabledFlag && loadedReady) ? 1.0 : 0.0;
    return enabledFlag;
  }

  function updateDynamicGI({
    fireWeight = 1.0,
    winWeight = 1.0,
    winTint = null,
    chandelierWeight = 1.0,
    aoStrength = 0.76,
  } = {}) {
    uniforms.uCabinFireGiWeight.value = fireWeight;
    uniforms.uCabinWinGiWeight.value = winWeight;
    if (winTint) uniforms.uCabinWinGiTint.value.copy(winTint);
    uniforms.uCabinChandelierGiLift.value = chandelierWeight;
    uniforms.uCabinBakeAoStrength.value = aoStrength;
  }

  function getTelemetry() {
    return {
      ready: loadedReady,
      enabled: enabledFlag,
      active: loadedReady && enabledFlag,
      source: loadedSource,
      lightmappedMeshes,
      patchedMaterialCount,
      uvStats,
      fireMaxRadiance: uniforms.uCabinGiFireMax.value,
      windowMaxRadiance: uniforms.uCabinGiWinMax.value,
      fireWeight: +uniforms.uCabinFireGiWeight.value.toFixed(3),
      winWeight: +uniforms.uCabinWinGiWeight.value.toFixed(3),
      winTint: "#" + uniforms.uCabinWinGiTint.value.getHexString(),
      chandelierLift: +uniforms.uCabinChandelierGiLift.value.toFixed(3),
      aoStrength: +uniforms.uCabinBakeAoStrength.value.toFixed(3),
      manifest: manifestData,
    };
  }

  return {
    uniforms,
    readyPromise,
    isActive: () => loadedReady && enabledFlag,
    setEnabled,
    updateDynamicGI,
    patchSubtree,
    getTelemetry,
    dispose() {
      for (const t of loadedTextures) t.dispose?.();
      fallbackBlack.dispose();
      fallbackWhite.dispose();
    },
  };
}
