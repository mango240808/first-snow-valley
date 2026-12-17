/**
 * 《边角账》纸艺声效与克制书外环境声引擎
 * 复用 papercraft skill 的 PaperSound / synthFlap（暖、低、稀疏，>=80% 能量在 1.5kHz 以下）
 * 额外补足：未解锁线缝扯回紧绷声、第 4 页发涩阻力纸声、纸屑轻落、第 2 页远处刨木微声、第 3 页雪风远钟。
 */

import { PaperSound, synthFlap, FLAP_PRESETS } from './lib/paper-sound.js';

export function createLedgerAudio() {
  const sfx = new PaperSound({ volume: 0.72, preset: FLAP_PRESETS.warm });
  let ambientNodes = [];
  let ambientTimer = null;
  let muted = false;

  function ensureUnlocked() {
    if (muted) return false;
    try { sfx.unlock(); } catch (_) {}
    return !!(sfx.ctx && sfx.ctx.state !== 'suspended');
  }

  function playTurn({ heavy = false, seed = 1 } = {}) {
    if (muted) return;
    try { sfx.unlock(); } catch (_) {}
    const ctx = sfx.ctx;
    if (!ctx) return;
    const sr = ctx.sampleRate;
    // 第 4 页发涩阻力纸声：时长 ×1.6、更低沉厚重
    const preset = heavy
      ? { ...FLAP_PRESETS.warm, gain: 0.42, lp: 920, body: 120 }
      : FLAP_PRESETS.warm;
    const samples = synthFlap({
      size: heavy ? 0.88 : 0.62,
      up: true,
      pitch: heavy ? 0.56 : 0.74,
      dur: heavy ? 0.34 : 0.19,
      seed,
      air: heavy ? 0.25 : 0.14,
      sr,
    }, preset);
    const buf = ctx.createBuffer(1, samples.length, sr);
    buf.copyToChannel(samples, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = heavy ? 0.68 : 0.55;
    const dest = sfx.master || ctx.destination;
    if (!dest) return;
    src.connect(g).connect(dest);
    src.start();
  }

  function playPopStagger(count = 4, staggerSec = 0.22) {
    if (muted) return;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (!muted) sfx.flap({ size: 0.36 + i * 0.08, up: true, seed: 100 + i * 13 });
      }, Math.round(i * staggerSec * 1000));
    }
  }

  // 未解锁页线缝扯回紧绷声（短促紧绷弦振 + 纸回弹）
  function playStitchedPullback() {
    if (muted) return;
    try { sfx.unlock(); } catch (_) {}
    const ctx = sfx.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    // 短纸折声
    sfx.flap({ size: 0.45, up: false, seed: 311 });
    // 低频绷线回弹
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.24);
    g.gain.setValueAtTime(0.001, now + 0.05);
    g.gain.linearRampToValueAtTime(0.11, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
    const dest = sfx.master || ctx.destination;
    if (!dest) return;
    osc.connect(g).connect(dest);
    osc.start(now + 0.05);
    osc.stop(now + 0.28);
  }

  // 红线绷紧震动 / 机关轻提示
  function playThreadTaut(intensity = 1) {
    if (muted) return;
    try { sfx.unlock(); } catch (_) {}
    const ctx = sfx.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128 + intensity * 38, now);
    osc.frequency.exponentialRampToValueAtTime(98, now + 0.14);
    lp.type = 'lowpass';
    lp.frequency.value = 650;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08 * Math.min(1.4, intensity), now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
    const dest = sfx.master || ctx.destination;
    if (!dest) return;
    osc.connect(lp).connect(g).connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  // 纸屑轻落 / 纸灯滑落
  function playPaperFlutter(pieces = 4) {
    if (muted) return;
    for (let i = 0; i < pieces; i++) {
      setTimeout(() => {
        if (!muted) sfx.flap({ size: 0.22, up: false, seed: 500 + i * 29 });
      }, i * 110 + Math.round(Math.random() * 60));
    }
  }

  // 柔和机制入位声
  function playSlotClick() {
    if (muted) return;
    sfx.flap({ size: 0.32, up: false, seed: 707 });
  }

  function stopAmbient() {
    if (ambientTimer) {
      clearInterval(ambientTimer);
      ambientTimer = null;
    }
    for (const n of ambientNodes) {
      try { n.stop?.(); } catch (_) {}
      try { n.disconnect?.(); } catch (_) {}
    }
    ambientNodes = [];
  }

  // 极克制的书外环境声层（不上字幕，远程低通滤波）
  function setPageAmbient(pageId) {
    stopAmbient();
    if (muted) return;
    if (!ensureUnlocked()) return;
    const ctx = sfx.ctx;

    if (pageId === 'spread2_curtain') {
      // 远处木匠刨木声（每隔 3.4 秒一次低沉柔和的木刨刮擦声）
      ambientTimer = setInterval(() => {
        if (muted || !ctx || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        const len = Math.floor(ctx.sampleRate * 0.42);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.sin(Math.PI * (i / len));
          d[i] = (Math.random() * 2 - 1) * env * 0.25;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(340, now);
        bp.frequency.linearRampToValueAtTime(480, now + 0.35);
        bp.Q.value = 2.4;
        const g = ctx.createGain();
        g.gain.value = 0.085;
        const dest = sfx.master || ctx.destination;
        if (dest) {
          src.connect(bp).connect(g).connect(dest);
          src.start(now);
        }
      }, 3400);
    } else if (pageId === 'spread3_lantern') {
      // 极轻雪风 + 远处钟声一次
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 293.66; // D4 远钟
      g.gain.setValueAtTime(0.0005, now + 0.4);
      g.gain.linearRampToValueAtTime(0.032, now + 0.48);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 2.8);
      const dest = sfx.master || ctx.destination;
    if (!dest) return;
    osc.connect(g).connect(dest);
      osc.start(now + 0.4);
      osc.stop(now + 2.9);
      ambientNodes.push(osc, g);
    }
  }

  return {
    unlock: () => { try { sfx.unlock(); } catch (_) {} },
    setMuted: (m) => { muted = !!m; if (muted) stopAmbient(); },
    isMuted: () => muted,
    playTurn,
    playPopStagger,
    playStitchedPullback,
    playThreadTaut,
    playPaperFlutter,
    playSlotClick,
    setPageAmbient,
    stopAmbient,
  };
}
