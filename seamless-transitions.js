/**
 * 《圣诞书 · 初雪山谷》重大更新 #3：「一镜到底」无缝空间转场引擎（Round 51 · Batch 51-3）
 *
 * 核心机制（零外部依赖、零毛玻璃、支持 prefers-reduced-motion 与 ?fxPack=0 瞬时降级）：
 * 1. 推门进出木屋（startDoorTransition）：推门瞬间镜头柔和前冲 + FOV 微收（55° -> 47°）
 *    + 暖琥珀炉火迎面光晕（进屋）或雪夜微蓝暮纱（出门）平滑叠化，告别黑幕硬切；
 * 2. 桌案实体俯冲 Match-Cut（diveToPoint / returnFromDive）：点击《边角账》、3D 纸艺立体书、
 *    水晶球时，3D 相机在 0.36s 内平滑俯冲对准桌上实体并收窄 FOV（55° -> 36°），无缝叠化接入子场景；
 *    关闭时在 0.34s 内丝滑拉回原第一人称视角，彻底消除切 iframe 的割裂感。
 */

import * as THREE from 'three';

function shouldBypassFx() {
  if (typeof window === 'undefined') return true;
  try {
    const qs = new URLSearchParams(window.location.search || '');
    if (qs.get('fxPack') === '0' || qs.has('shot')) return true;
    if (window.__FSV_FX_PACK_ENABLED === false) return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return true;
  } catch (_) {}
  return false;
}

function easeOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById('fsv-seamless-styles')) return;
  const st = document.createElement('style');
  st.id = 'fsv-seamless-styles';
  st.textContent = `
    .fsv-matchcut-veil {
      position: fixed;
      inset: 0;
      z-index: 860;
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0ms linear 240ms;
      will-change: opacity;
    }
    .fsv-matchcut-veil.is-cabin-enter {
      background: radial-gradient(circle at 50% 48%, rgba(255, 198, 122, 0.86) 0%, rgba(164, 96, 42, 0.90) 48%, rgba(28, 17, 10, 0.96) 100%);
    }
    .fsv-matchcut-veil.is-cabin-exit {
      background: radial-gradient(circle at 50% 46%, rgba(154, 192, 232, 0.72) 0%, rgba(38, 60, 94, 0.88) 52%, rgba(10, 16, 28, 0.96) 100%);
    }
    .fsv-matchcut-veil.is-book {
      background: radial-gradient(circle at 50% 52%, rgba(242, 226, 196, 0.78) 0%, rgba(86, 62, 42, 0.88) 54%, rgba(22, 15, 10, 0.96) 100%);
    }
    .fsv-matchcut-veil.is-globe {
      background: radial-gradient(circle at 50% 48%, rgba(176, 214, 242, 0.72) 0%, rgba(24, 44, 72, 0.90) 52%, rgba(7, 14, 26, 0.96) 100%);
    }
    .fsv-matchcut-veil.is-active {
      opacity: 1;
      visibility: visible;
      transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0ms linear 0ms;
    }
    @media (prefers-reduced-motion: reduce) {
      .fsv-matchcut-veil { transition-duration: 90ms !important; }
    }
  `;
  document.head.appendChild(st);
}

export function createSeamlessTransitions() {
  injectStyles();

  let veilEl = null;
  function ensureVeil() {
    if (veilEl) return veilEl;
    veilEl = document.createElement('div');
    veilEl.id = 'fsv-matchcut-veil';
    veilEl.className = 'fsv-matchcut-veil';
    veilEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(veilEl);
    return veilEl;
  }

  function setVeil(kind, active) {
    const el = ensureVeil();
    el.classList.remove('is-cabin-enter', 'is-cabin-exit', 'is-book', 'is-globe');
    if (kind === 'cabin_enter') el.classList.add('is-cabin-enter');
    else if (kind === 'cabin_exit') el.classList.add('is-cabin-exit');
    else if (kind === 'globe') el.classList.add('is-globe');
    else el.classList.add('is-book');
    el.classList.toggle('is-active', !!active);
  }

  const state = {
    mode: 'idle', // 'idle' | 'door_in' | 'door_out' | 'dive_in' | 'dive_hold' | 'dive_out'
    t: 0,
    startMs: 0,
    dur: 0.36,
    kind: 'book',
    fromPos: new THREE.Vector3(),
    fromLook: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    toLook: new THREE.Vector3(),
    fromFov: 55,
    toFov: 38,
    savedPos: new THREE.Vector3(),
    savedLook: new THREE.Vector3(),
    savedFov: 55,
    hasSavedPose: false,
    onMidpoint: null,
    onDone: null,
    midFired: false,
    doorCount: 0,
    diveCount: 0,
    returnCount: 0,
    lastCameraPos: new THREE.Vector3(),
    lastCameraLook: new THREE.Vector3(),
    lastCameraFov: 55,
  };

  const _curPos = new THREE.Vector3();
  const _curLook = new THREE.Vector3();
  const _dirTmp = new THREE.Vector3();
  let safetyTimer = 0;
  let veilTimer = 0;

  function clearSafety() {
    if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = 0; }
  }

  function clearVeilTimer() {
    if (veilTimer) { clearTimeout(veilTimer); veilTimer = 0; }
  }

  function forceClearVeil() {
    clearVeilTimer();
    const el = veilEl || (typeof document !== 'undefined' ? document.getElementById('fsv-matchcut-veil') : null);
    if (el) {
      el.classList.remove('is-active', 'is-cabin-enter', 'is-cabin-exit', 'is-book', 'is-globe');
    }
  }

  function startDoorTransition(goingIndoor, { doorPos = null, onMidpoint = null, onDone = null } = {}) {
    state.doorCount += 1;
    const kind = goingIndoor ? 'cabin_enter' : 'cabin_exit';
    if (shouldBypassFx()) {
      try { onMidpoint?.(); } catch (err) { console.error('[seamless-door]', err); }
      try { onDone?.(); } catch (_) {}
      return true;
    }
    if (state.mode === 'door_in' || state.mode === 'door_out') return false;
    clearSafety();

    state.mode = 'door_in';
    state.kind = kind;
    state.t = 0;
    state.startMs = performance.now();
    state.dur = 0.28;
    state.midFired = false;
    state.onMidpoint = onMidpoint;
    state.onDone = onDone;

    state.fromPos.copy(state.lastCameraPos);
    state.fromLook.copy(state.lastCameraLook);
    state.fromFov = state.lastCameraFov || 55;
    state.toFov = goingIndoor ? 46 : 50;

    if (doorPos) {
      _dirTmp.set(doorPos.x - state.fromPos.x, 0, doorPos.z - state.fromPos.z);
      if (_dirTmp.lengthSq() > 0.01) _dirTmp.normalize();
      else _dirTmp.copy(state.fromLook).sub(state.fromPos).setY(0).normalize();
    } else {
      _dirTmp.copy(state.fromLook).sub(state.fromPos).setY(0).normalize();
    }
    state.toPos.copy(state.fromPos).addScaledVector(_dirTmp, 0.72);
    state.toLook.copy(state.fromLook).addScaledVector(_dirTmp, 0.85);
    setVeil(kind, true);

    // 兜底定时器：确保即使主循环被系统后台暂停也能在 420ms 内完成切场
    safetyTimer = setTimeout(() => {
      if (state.mode === 'door_in' && !state.midFired) {
        finishDoorMidpoint();
      }
    }, 420);
    return true;
  }

  function finishDoorMidpoint() {
    if (state.midFired) return;
    state.midFired = true;
    clearSafety();
    try { state.onMidpoint?.(); } catch (err) { console.error('[seamless-door-mid]', err); }
    state.mode = 'door_out';
    state.t = 0;
    state.startMs = performance.now();
    state.dur = 0.32;
    state.fromFov = state.kind === 'cabin_enter' ? 49 : 51;
    state.toFov = 55;
    clearVeilTimer();
    veilTimer = setTimeout(() => { veilTimer = 0; setVeil(state.kind, false); }, 55);
    safetyTimer = setTimeout(() => {
      if (state.mode === 'door_out') {
        state.mode = 'idle';
        forceClearVeil();
        try { state.onDone?.(); } catch (_) {}
        state.onDone = null;
      }
    }, 460);
  }

  function diveToPoint(worldPoint, { kind = 'book', targetFov = 36, durationMs = 340, onApex = null } = {}) {
    state.diveCount += 1;
    if (shouldBypassFx() || !worldPoint) {
      forceClearVeil();
      try { onApex?.(); } catch (err) { console.error('[seamless-dive]', err); }
      return true;
    }
    if (state.mode === 'dive_in') return false;
    clearSafety();
    forceClearVeil();

    state.savedPos.copy(state.lastCameraPos);
    state.savedLook.copy(state.lastCameraLook);
    state.savedFov = state.lastCameraFov || 55;
    state.hasSavedPose = true;

    state.fromPos.copy(state.savedPos);
    state.fromLook.copy(state.savedLook);
    state.fromFov = state.savedFov;
    state.toFov = targetFov;
    state.kind = kind;
    state.dur = Math.max(0.18, durationMs / 1000);
    state.t = 0;
    state.startMs = performance.now();
    state.midFired = false;
    state.onMidpoint = onApex;
    state.mode = 'dive_in';

    const tgt = new THREE.Vector3(worldPoint.x, worldPoint.y, worldPoint.z);
    _dirTmp.copy(state.fromPos).sub(tgt);
    const dist = _dirTmp.length();
    if (dist > 0.05) _dirTmp.normalize();
    else _dirTmp.set(0, 0.55, 0.83).normalize();
    const stopDist = Math.min(Math.max(0.55, dist * 0.42), 0.92);
    state.toPos.copy(tgt).addScaledVector(_dirTmp, stopDist);
    state.toPos.y = Math.max(tgt.y + 0.18, state.toPos.y);
    state.toLook.copy(tgt);

    safetyTimer = setTimeout(() => {
      if (state.mode === 'dive_in' && !state.midFired) {
        triggerDiveApex();
      }
    }, Math.round(state.dur * 1000) + 180);
    return true;
  }

  function triggerDiveApex() {
    if (state.mode !== 'dive_in' || state.midFired) return;
    state.midFired = true;
    clearSafety();
    state.mode = 'dive_hold';
    const cb = state.onMidpoint;
    state.onMidpoint = null;
    try { cb?.(); } catch (err) { console.error('[seamless-dive-apex]', err); }
    clearVeilTimer();
    veilTimer = setTimeout(() => {
      veilTimer = 0;
      forceClearVeil();
    }, 120);
  }

  function cancelDive() {
    clearSafety();
    forceClearVeil();
    const wasDiving = state.mode === 'dive_in' || state.mode === 'dive_hold';
    state.onMidpoint = null;
    state.midFired = true;
    if (wasDiving) {
      return returnFromDive();
    }
    return false;
  }

  function returnFromDive() {
    clearSafety();
    forceClearVeil();
    state.onMidpoint = null;
    state.midFired = true;
    if (!state.hasSavedPose || shouldBypassFx()) {
      state.mode = 'idle';
      state.hasSavedPose = false;
      return false;
    }
    state.returnCount += 1;
    state.mode = 'dive_out';
    state.t = 0;
    state.startMs = performance.now();
    state.dur = 0.34;
    safetyTimer = setTimeout(() => {
      if (state.mode === 'dive_out') {
        state.mode = 'idle';
        state.hasSavedPose = false;
        forceClearVeil();
      }
    }, 520);
    return true;
  }

  function applyCamera(camera, fwd, dt) {
    // 总是记录当前第一人称基准相机位姿，供触发瞬间零跳变起飞
    if (state.mode === 'idle') {
      state.lastCameraPos.copy(camera.position);
      state.lastCameraLook.copy(camera.position).add(fwd);
      state.lastCameraFov = camera.fov;
      return false;
    }

    const nowMs = performance.now();
    if (state.mode === 'door_in') {
      state.t = Math.min(1, (nowMs - state.startMs) / (state.dur * 1000));
      const k = easeInOutCubic(state.t);
      _curPos.lerpVectors(state.fromPos, state.toPos, k);
      _curLook.lerpVectors(state.fromLook, state.toLook, k);
      camera.position.copy(_curPos);
      camera.lookAt(_curLook);
      camera.getWorldDirection(fwd);
      const nextFov = state.fromFov + (state.toFov - state.fromFov) * k;
      if (Math.abs(camera.fov - nextFov) > 0.04) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      if (state.t >= 0.999) finishDoorMidpoint();
      return true;
    }

    if (state.mode === 'door_out') {
      state.t = Math.min(1, (nowMs - state.startMs) / (state.dur * 1000));
      const k = easeOutCubic(state.t);
      const nextFov = state.fromFov + (state.toFov - state.fromFov) * k;
      if (Math.abs(camera.fov - nextFov) > 0.04) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      if (state.t >= 0.999) {
        clearSafety();
        state.mode = 'idle';
        camera.fov = 55;
        camera.updateProjectionMatrix();
        setVeil(state.kind, false);
        try { state.onDone?.(); } catch (_) {}
        state.onDone = null;
      }
      return false;
    }

    if (state.mode === 'dive_in') {
      state.t = Math.min(1, (nowMs - state.startMs) / (state.dur * 1000));
      const k = easeInOutCubic(state.t);
      _curPos.lerpVectors(state.fromPos, state.toPos, k);
      _curLook.lerpVectors(state.fromLook, state.toLook, k);
      camera.position.copy(_curPos);
      camera.lookAt(_curLook);
      camera.getWorldDirection(fwd);
      const nextFov = state.fromFov + (state.toFov - state.fromFov) * k;
      if (Math.abs(camera.fov - nextFov) > 0.04) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      const anyBookOpen = typeof window !== 'undefined' && (window.__papercraftBookOpen || window.__ledgerBookOpen || window.__snowglobeModalOpen);
      if (state.t >= 0.55 && !state.midFired && !anyBookOpen) setVeil(state.kind, true);
      if (state.t >= 0.999) triggerDiveApex();
      return true;
    }

    if (state.mode === 'dive_hold') {
      camera.position.copy(state.toPos);
      camera.lookAt(state.toLook);
      camera.getWorldDirection(fwd);
      return true;
    }

    if (state.mode === 'dive_out') {
      state.t = Math.min(1, (nowMs - state.startMs) / (state.dur * 1000));
      const k = easeOutCubic(state.t);
      _curPos.lerpVectors(state.toPos, camera.position, k);
      const curBaseLook = _curLook.copy(camera.position).add(fwd);
      const blendedLook = state.toLook.clone().lerp(curBaseLook, k);
      camera.position.copy(_curPos);
      camera.lookAt(blendedLook);
      camera.getWorldDirection(fwd);
      const nextFov = state.toFov + (state.savedFov - state.toFov) * k;
      if (Math.abs(camera.fov - nextFov) > 0.04) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      if (state.t >= 0.999) {
        clearSafety();
        forceClearVeil();
        state.mode = 'idle';
        state.hasSavedPose = false;
        camera.fov = 55;
        camera.updateProjectionMatrix();
      }
      return true;
    }

    return false;
  }

  const api = {
    startDoorTransition,
    diveToPoint,
    cancelDive,
    returnFromDive,
    forceClearVeil,
    applyCamera,
    isActive: () => state.mode !== 'idle',
    getState: () => ({
      mode: state.mode,
      kind: state.kind,
      doorCount: state.doorCount,
      diveCount: state.diveCount,
      returnCount: state.returnCount,
      bypass: shouldBypassFx(),
    }),
  };

  if (typeof window !== 'undefined') {
    window.__fsvSeamless = api;
  }
  return api;
}
