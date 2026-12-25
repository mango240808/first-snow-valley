import * as THREE from 'three';
import { Pass } from 'postprocessing';

const FULLSCREEN_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Pass 1: half-res HDR gather bokeh with Golden-Angle Vogel disk + depth-aware rejection
const BLUR_FRAG = `
varying vec2 vUv;

uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform vec2 uTexelSize;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uFocusRange;
uniform float uNearStrength;
uniform float uSkyCap;
uniform float uStrength;
uniform float uMaxBlurPx;
uniform int uTaps;

const float GOLDEN_ANGLE = 2.39996323;

float linearizeDepth(float d) {
  float z = clamp(d, 0.0, 1.0);
  return (uNear * uFar) / max(uFar - z * (uFar - uNear), 1e-4);
}

float computeCoc(float rawD, out float linZ) {
  linZ = linearizeDepth(rawD);
  float coc;
  if (linZ < uFocusDist) {
    // 非对称近景 CoC：0.42..1.0 死区保持焦内 0.45*focus..focus 完全锐利，仅极近处轻柔虚化，避免桥面/灯笼近视为糊团
    float nearNorm = clamp((uFocusDist - linZ) / max(uFocusDist * 0.78, 4.0), 0.0, 1.0);
    float nearCoc = smoothstep(0.42, 1.0, nearNorm) * uNearStrength;
    coc = -nearCoc;
  } else {
    float farNorm = clamp((linZ - uFocusDist) / max(linZ * uFocusRange * 0.85, 1.0), 0.0, 1.0);
    float farCoc = smoothstep(0.08, 1.0, farNorm);
    if (rawD >= 0.99985) farCoc = min(farCoc, uSkyCap);
    else farCoc = min(farCoc, 0.78);
    coc = farCoc;
  }
  return clamp(coc, -1.5, 1.5);
}

float sanitizeFinite(float v) {
  return (v == v) ? clamp(v, 0.0, 32.0) : 0.0;
}

void main() {
  vec4 sharp = texture2D(tScene, vUv);
  float centerRaw = texture2D(tDepth, vUv).r;
  float centerZ;
  float centerCoc = computeCoc(centerRaw, centerZ);
  float centerAbs = abs(centerCoc);

  float blurAmt = clamp(centerAbs * uStrength, 0.0, 1.0);
  float radiusPx = blurAmt * uMaxBlurPx;
  if (radiusPx < 0.35 || uStrength <= 0.0001) {
    vec3 passthrough = vec3(sanitizeFinite(sharp.r), sanitizeFinite(sharp.g), sanitizeFinite(sharp.b));
    gl_FragColor = vec4(passthrough, clamp(centerAbs, 0.0, 1.0));
    return;
  }

  vec3 acc = vec3(sanitizeFinite(sharp.r), sanitizeFinite(sharp.g), sanitizeFinite(sharp.b));
  float wSum = 1.0;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;

  for (int i = 0; i < 12; i++) {
    if (i >= uTaps) break;
    float fi = float(i);
    float angle = fi * GOLDEN_ANGLE + jitter;
    float r = sqrt((fi + 0.5) / float(uTaps));
    vec2 offset = vec2(cos(angle), sin(angle)) * (r * radiusPx) * uTexelSize;
    vec2 uv = clamp(vUv + offset, vec2(0.0), vec2(1.0));

    float sRaw = texture2D(tDepth, uv).r;
    float sZ;
    float sCoc = computeCoc(sRaw, sZ);
    vec3 sRgb = texture2D(tScene, uv).rgb;
    if (!(sRgb.r == sRgb.r) || !(sRgb.g == sRgb.g) || !(sRgb.b == sRgb.b)) continue;
    sRgb = clamp(sRgb, vec3(0.0), vec3(32.0));

    float sAbs = abs(sCoc);
    float w = 1.0;
    // Background sample leaking onto a sharper foreground/center silhouette
    if (sZ > centerZ * 1.10 && sAbs > centerAbs + 0.10) {
      w *= smoothstep(0.0, 0.22, centerAbs);
    }
    // Sharp in-focus foreground sample bleeding into blurred background
    if (sZ < centerZ * 0.92 && sAbs + 0.06 < centerAbs) {
      w *= smoothstep(0.0, 0.25, sAbs);
    }
    // Hard near occluder must not pollute far bokeh
    if (sZ < centerZ * 0.60 && sAbs < 0.12) {
      w = 0.0;
    }
    if (w <= 0.0001) continue;

    float luma = dot(sRgb, vec3(0.2126, 0.7152, 0.0722));
    float highlightWeight = 1.0 + clamp(luma - 1.15, 0.0, 2.2) * 0.32;
    float bw = w * highlightWeight;
    acc += sRgb * bw;
    wSum += bw;
  }

  vec3 bokehRgb = acc / max(wSum, 1e-4);
  if (!(bokehRgb.r == bokehRgb.r) || !(bokehRgb.g == bokehRgb.g) || !(bokehRgb.b == bokehRgb.b)) {
    bokehRgb = vec3(sanitizeFinite(sharp.r), sanitizeFinite(sharp.g), sanitizeFinite(sharp.b));
  }
  bokehRgb = clamp(bokehRgb, vec3(0.0), vec3(32.0));
  gl_FragColor = vec4(bokehRgb, clamp(centerAbs, 0.0, 1.0));
}
`;

// Pass 2: full-res depth-aware combine, keeping in-focus pixels razor sharp
const COMBINE_FRAG = `
varying vec2 vUv;

uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tBokeh;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uFocusRange;
uniform float uNearStrength;
uniform float uSkyCap;
uniform float uStrength;

float linearizeDepth(float d) {
  float z = clamp(d, 0.0, 1.0);
  return (uNear * uFar) / max(uFar - z * (uFar - uNear), 1e-4);
}

void main() {
  vec4 sharp = texture2D(tScene, vUv);
  float rawD = texture2D(tDepth, vUv).r;
  float linZ = linearizeDepth(rawD);
  float cocFull;
  if (linZ < uFocusDist) {
    float nearNorm = clamp((uFocusDist - linZ) / max(uFocusDist * 0.78, 4.0), 0.0, 1.0);
    float nearCoc = smoothstep(0.42, 1.0, nearNorm) * uNearStrength;
    cocFull = -nearCoc;
  } else {
    float farNorm = clamp((linZ - uFocusDist) / max(linZ * uFocusRange * 0.85, 1.0), 0.0, 1.0);
    float farCoc = smoothstep(0.08, 1.0, farNorm);
    if (rawD >= 0.99985) farCoc = min(farCoc, uSkyCap);
    else farCoc = min(farCoc, 0.78);
    cocFull = farCoc;
  }
  cocFull = clamp(cocFull, -1.5, 1.5);

  float blurAmt = clamp(abs(cocFull) * uStrength, 0.0, 1.0);
  // 近景混合上限 0.62（木柱/廊桥近景柔和过渡不生硬），远景最高 0.92（保留山脊柔润层次）
  blurAmt = min(blurAmt, cocFull < 0.0 ? 0.62 : 0.92);
  float blend = smoothstep(0.05, 0.90, blurAmt);
  vec3 bokeh = texture2D(tBokeh, vUv).rgb;
  vec3 col = mix(sharp.rgb, bokeh, blend);
  gl_FragColor = vec4(col, sharp.a);
}
`;

const COPY_FRAG = `
varying vec2 vUv;
uniform sampler2D tDiffuse;
void main() {
  gl_FragColor = texture2D(tDiffuse, vUv);
}
`;

export class CinematicDofPass extends Pass {
  constructor(scene, camera = null) {
    super('CinematicDofPass');
    this.scene = scene;
    this.camera = camera;
    this.needsDepthTexture = true;
    this.needsSwap = true;
    this.depthTexture = null;

    this.width = Math.max(1, (typeof window !== 'undefined' && window.innerWidth) || 1280);
    this.height = Math.max(1, (typeof window !== 'undefined' && window.innerHeight) || 720);

    // Quality-controlled parameters
    this.enabled = true;
    this.scale = 0.5;
    this.taps = 10;
    this.maxBlurPx = 6.2;
    this._baseStrength = 0.78;
    this.strengthScale = 1.0;
    this.strength = 0.78;
    this.nearScale = 0.32;
    this._baseFocusRange = 1.15;
    this._focusRangeScale = 1.0;
    this.focusRange = 1.15;
    this.skyCap = 0.48;
    this._defaultFocusDist = 16.0;
    this._runtimeFocusDist = null;
    this.focusDist = this._defaultFocusDist;
    this._nearOverride = null;
    this.nearStrength = this.nearScale;
    this.active = false;

    const rtW = Math.max(1, Math.floor(this.width * this.scale));
    const rtH = Math.max(1, Math.floor(this.height * this.scale));
    this.bokehRT = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    const baseUniforms = () => ({
      tScene: { value: null },
      tDepth: { value: null },
      uNear: { value: camera?.near || 0.1 },
      uFar: { value: camera?.far || 5000 },
      uFocusDist: { value: this.focusDist },
      uFocusRange: { value: this.focusRange },
      uNearStrength: { value: this.nearStrength },
      uSkyCap: { value: this.skyCap },
      uStrength: { value: this.strength },
    });

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: {
        ...baseUniforms(),
        uTexelSize: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
        uMaxBlurPx: { value: this.maxBlurPx },
        uTaps: { value: this.taps },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.combineMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMBINE_FRAG,
      uniforms: {
        ...baseUniforms(),
        tBokeh: { value: this.bokehRT.texture },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.copyMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COPY_FRAG,
      uniforms: { tDiffuse: { value: null } },
      depthTest: false,
      depthWrite: false,
    });

    this._fsGeo = new THREE.PlaneGeometry(2, 2);
    this._fsMesh = new THREE.Mesh(this._fsGeo, this.copyMat);
    this._fsMesh.frustumCulled = false;
    this._fsScene = new THREE.Scene();
    this._fsScene.add(this._fsMesh);
    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this._refreshDerived();
  }

  _refreshDerived() {
    this.strength = Math.max(0, this._baseStrength * this._strengthScale);
    this.focusRange = Math.max(0.05, this._baseFocusRange * this._focusRangeScale);
    this.focusDist = this._runtimeFocusDist != null ? this._runtimeFocusDist : this._defaultFocusDist;
    this.nearStrength = this._nearOverride != null ? this._nearOverride : this.nearScale;
    this.active = !!(this.enabled && this.depthTexture && this.strength > 0.002);

    for (const mat of [this.blurMat, this.combineMat]) {
      const u = mat.uniforms;
      u.uFocusDist.value = this.focusDist;
      u.uFocusRange.value = this.focusRange;
      u.uNearStrength.value = this.nearStrength;
      u.uSkyCap.value = this.skyCap;
      u.uStrength.value = this.strength;
    }
    this.blurMat.uniforms.uMaxBlurPx.value = this.maxBlurPx;
    this.blurMat.uniforms.uTaps.value = this.taps;
    this.combineMat.uniforms.tBokeh.value = this.bokehRT.texture;
  }

  _resizeTarget() {
    const w = Math.max(1, Math.floor(this.width * this.scale));
    const h = Math.max(1, Math.floor(this.height * this.scale));
    if (this.bokehRT.width !== w || this.bokehRT.height !== h) {
      this.bokehRT.setSize(w, h);
    }
    this.blurMat.uniforms.uTexelSize.value.set(1 / this.width, 1 / this.height);
  }

  getDepthTexture() {
    return this.depthTexture;
  }

  setDepthTexture(depthTexture) {
    this.depthTexture = depthTexture;
    this.blurMat.uniforms.tDepth.value = depthTexture;
    this.combineMat.uniforms.tDepth.value = depthTexture;
    this.active = !!(this.enabled && this.depthTexture && this.strength > 0.002);
  }

  setCamera(camera) {
    this.camera = camera || null;
  }

  setSize(width, height) {
    this.width = Math.max(1, Math.floor(Number(width) || 1));
    this.height = Math.max(1, Math.floor(Number(height) || 1));
    this._resizeTarget();
  }

  applyQualityConfig(cfg) {
    if (!cfg) return;
    if (cfg.enabled !== undefined) this.enabled = cfg.enabled !== false;
    if (Number.isFinite(cfg.scale)) this.scale = Math.min(1.0, Math.max(0.25, cfg.scale));
    if (Number.isFinite(cfg.taps)) this.taps = Math.min(12, Math.max(1, Math.round(cfg.taps)));
    if (Number.isFinite(cfg.maxBlurPx)) this.maxBlurPx = Math.min(24, Math.max(0, cfg.maxBlurPx));
    if (Number.isFinite(cfg.strength)) this._baseStrength = Math.min(2, Math.max(0, cfg.strength));
    if (Number.isFinite(cfg.nearScale)) this.nearScale = Math.min(1, Math.max(0, cfg.nearScale));
    if (Number.isFinite(cfg.focusRange)) this._baseFocusRange = Math.min(8, Math.max(0.05, cfg.focusRange));
    if (Number.isFinite(cfg.skyCap)) this.skyCap = Math.min(1, Math.max(0, cfg.skyCap));
    this._resizeTarget();
    this._refreshDerived();
  }

  setRuntimeParams({ focusDist, strengthScale, focusRangeScale, nearScale, enabled } = {}) {
    if (focusDist !== undefined) {
      this._runtimeFocusDist = Number.isFinite(focusDist) ? Math.max(0.05, focusDist) : null;
    }
    if (strengthScale !== undefined) {
      this._strengthScale = Number.isFinite(strengthScale) ? Math.max(0, strengthScale) : 1.0;
    }
    if (focusRangeScale !== undefined) {
      this._focusRangeScale = Number.isFinite(focusRangeScale) ? Math.max(0.05, focusRangeScale) : 1.0;
    }
    if (nearScale !== undefined) {
      this._nearOverride = Number.isFinite(nearScale) ? Math.min(1, Math.max(0, nearScale)) : null;
    }
    if (enabled !== undefined) this.enabled = !!enabled;
    this._refreshDerived();
  }

  getTelemetry() {
    return {
      enabled: !!this.enabled,
      active: !!(this.enabled && this.depthTexture && this.strength > 0.002),
      focusDist: +this.focusDist.toFixed(3),
      strength: +this.strength.toFixed(3),
      taps: this.taps,
      scale: this.scale,
      maxBlurPx: this.maxBlurPx,
      hasDepthTexture: !!this.depthTexture,
    };
  }

  render(renderer, inputBuffer, outputBuffer) {
    const output = this.renderToScreen ? null : outputBuffer;
    const active = !!(this.enabled && this.depthTexture && this.strength > 0.002);
    this.active = active;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;

    // Fast bypass: zero bokeh taps, single full-screen copy
    if (!active) {
      this.copyMat.uniforms.tDiffuse.value = inputBuffer.texture;
      this._fsMesh.material = this.copyMat;
      renderer.setRenderTarget(output);
      renderer.render(this._fsScene, this._fsCam);
      renderer.autoClear = prevAutoClear;
      return;
    }

    const near = this.camera && Number.isFinite(this.camera.near) ? this.camera.near : 0.1;
    const far = this.camera && Number.isFinite(this.camera.far) ? this.camera.far : 5000;
    for (const mat of [this.blurMat, this.combineMat]) {
      mat.uniforms.uNear.value = near;
      mat.uniforms.uFar.value = far;
    }

    // Pass 1: half-res bokeh gather from linear HDR scene + depth
    this.blurMat.uniforms.tScene.value = inputBuffer.texture;
    this.blurMat.uniforms.tDepth.value = this.depthTexture;
    this.blurMat.uniforms.uTexelSize.value.set(1 / this.width, 1 / this.height);
    this._fsMesh.material = this.blurMat;
    renderer.setRenderTarget(this.bokehRT);
    renderer.render(this._fsScene, this._fsCam);

    // Pass 2: full-res sharp/bokeh combine with exact CoC mask
    this.combineMat.uniforms.tScene.value = inputBuffer.texture;
    this.combineMat.uniforms.tDepth.value = this.depthTexture;
    this.combineMat.uniforms.tBokeh.value = this.bokehRT.texture;
    this._fsMesh.material = this.combineMat;
    renderer.setRenderTarget(output);
    renderer.render(this._fsScene, this._fsCam);

    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    if (this.bokehRT) this.bokehRT.dispose();
    if (this._fsGeo) this._fsGeo.dispose();
    if (this.blurMat) this.blurMat.dispose();
    if (this.combineMat) this.combineMat.dispose();
    if (this.copyMat) this.copyMat.dispose();
    super.dispose();
  }
}
