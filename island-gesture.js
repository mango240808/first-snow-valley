// 本地离线手势识别控制器（移植自 Soft1919/gesture-christmas-tree）
// 完全按需懒加载：未按 E 触发前绝不加载 MediaPipe WASM 与 8.18MB gesture_recognizer.task 模型
// 摄像头画面仅在浏览器本地推理，绝不上传或显示，支持随时启停并完整释放媒体流

export const GESTURES = {
  FIST: { icon: '✊', name: '握拳 · 聚树' },
  OPEN: { icon: '🖐️', name: '张掌 · 散开星云' },
  MORPH: { icon: '👍', name: '竖拇指 · 切换粒子形态' },
  HEART: { icon: '🫶', name: '比心 · 星云害羞' },
  ONE: { icon: '☝️', name: '一指 · 切换配色' },
  TWO: { icon: '✌️', name: '两指 · 开关大雪' },
  THREE: { icon: '🤟', name: '三指 · 烟花表演' },
  RAISE_BOTH: { icon: '🙌', name: '双手托举 · 极光流星雨' },
  WAVE: { icon: '👋', name: '挥手 · 泰迪提灯回应' },
  GRAB: { icon: '↔️', name: '左右 · 控制旋转' },
  UNKNOWN: { icon: '✋', name: '识别中…' },
  NONE: { icon: '✨', name: '等待手势' },
};

const HOLD_MS = { FIST: 120, OPEN: 120, MORPH: 260, ONE: 260, TWO: 260, THREE: 260, RAISE_BOTH: 320, WAVE: 240, UNKNOWN: 160, NONE: 220 };
const HEART_CHARGE_SEC = 0.62;   // 降低比心感应强度：需稳定保持标准比心 ~620ms 方可触发，避免误触
const HEART_DECAY_SEC  = 0.24;   // 松手后快速衰减归零（240ms），减少偶发瞬态累加
const HEART_COOLDOWN_MS = 3200;  // 延长比心触发冷却至 3.2s
const MORPH_COOLDOWN_MS = 950;   // 竖大拇指切换粒子形态防连切冷却

// MediaPipe 21 关键点骨架连线表（供摄像头迷你预览层绘制手部骨骼）
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],         // 拇指
  [0, 5], [5, 6], [6, 7], [7, 8],         // 食指
  [5, 9], [9, 10], [10, 11], [11, 12],    // 中指
  [9, 13], [13, 14], [14, 15], [15, 16],  // 无名指
  [13, 17], [17, 18], [18, 19], [19, 20], // 小指
  [0, 17],                                // 掌缘闭合
];

// 纯 2D 归一化屏幕坐标工具（彻底丢弃高噪 Z 轴，尺度与镜像完全无关）
const sub2 = (a, b) => [a.x - b.x, a.y - b.y];
const len2 = (v) => Math.hypot(v[0], v[1]);
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const cos2D = (u, v) => (u[0] * v[0] + u[1] * v[1]) / (len2(u) * len2(v) + 1e-9);

function fingerState2D(lm, mcp, pip, dip, tip) {
  const w = lm[0];
  const straight = cos2D(sub2(lm[pip], lm[mcp]), sub2(lm[dip], lm[pip])) + cos2D(sub2(lm[tip], lm[dip]), sub2(lm[dip], lm[pip]));
  const reach = dist2D(lm[tip], w) / (dist2D(lm[pip], w) + 1e-9);
  if (straight > 1.22 && reach > 1.15) return 'ext';
  if (straight < 0.68 || reach < 1.05) return 'curl';
  return '?';
}

function isFingerCurled2D(lm, mcp, pip, tip, palmScale) {
  const w = lm[0];
  const dTipW = dist2D(lm[tip], w);
  const dPipW = dist2D(lm[pip], w);
  const straight = cos2D(sub2(lm[pip], lm[mcp]), sub2(lm[tip], lm[pip]));
  return dTipW < dPipW * 1.12 || straight < 0.25 || (lm[tip].y > lm[pip].y - 0.04 * palmScale && dTipW < dPipW * 1.24);
}

// 严格单手手指比心检测（🫰，降低误触灵敏度：指尖紧贴 + 三指全部收拢 + 屏蔽握拳/竖拇指）
export function detectSingleHandHeart(lm, cat = null) {
  if (!lm || lm.length < 21) return { matched: false, confidence: 0 };
  const cName = cat?.categoryName;
  const cScore = cat?.score ?? 0;
  if ((cName === 'Closed_Fist' || cName === 'Thumb_Up' || cName === 'Open_Palm' || cName === 'Victory') && cScore > 0.50) {
    return { matched: false, confidence: 0 };
  }
  const palmScale = dist2D(lm[5], lm[17]);
  if (palmScale < 1e-4) return { matched: false, confidence: 0 };

  // 收紧指尖贴合阈值（0.62 -> 0.34），需明确拇指尖与食指尖交叠/紧贴
  const tipPinch = Math.min(dist2D(lm[4], lm[8]), dist2D(lm[4], lm[7])) / palmScale;
  if (tipPinch >= 0.34) return { matched: false, confidence: 0 };

  // 拇指尖与食指尖均明显高于掌指关节（避免自然下垂误触）
  const tipsAboveMcp = lm[4].y < lm[2].y - 0.08 * palmScale && lm[8].y < lm[5].y - 0.10 * palmScale;
  if (!tipsAboveMcp) return { matched: false, confidence: 0 };

  // 食指不能像握拳那样紧贴掌心，需与掌心拉开一定高度
  const indexReach = dist2D(lm[8], lm[0]) / palmScale;
  if (indexReach < 1.15) return { matched: false, confidence: 0 };

  // 中指、无名指、小指必须全部 3 根收拢
  let curledCount = 0;
  if (isFingerCurled2D(lm, 9, 10, 12, palmScale)) curledCount++;
  if (isFingerCurled2D(lm, 13, 14, 16, palmScale)) curledCount++;
  if (isFingerCurled2D(lm, 17, 18, 20, palmScale)) curledCount++;
  if (curledCount < 3) return { matched: false, confidence: 0 };

  const pinchScore = Math.max(0, Math.min(1, (0.34 - tipPinch) / 0.24));
  return { matched: true, confidence: Math.min(1, 0.62 + pinchScore * 0.38) };
}

// 严格双手大比心检测（🫶，收紧指尖间距与拱弧高度差，避免双手靠近即误触）
export function detectTwoHandHeart(lmA, lmB) {
  if (!lmA || !lmB || lmA.length < 21 || lmB.length < 21) return { matched: false, confidence: 0 };
  const palmA = dist2D(lmA[5], lmA[17]);
  const palmB = dist2D(lmB[5], lmB[17]);
  const avgPalm = (palmA + palmB) * 0.5;
  if (avgPalm < 1e-4) return { matched: false, confidence: 0 };

  // 双食指远端最小距离 < 0.44 * avgPalm；双拇指远端最小距离 < 0.46 * avgPalm
  const indexDist = Math.min(dist2D(lmA[8], lmB[8]), dist2D(lmA[7], lmB[7])) / avgPalm;
  const thumbDist = Math.min(dist2D(lmA[4], lmB[4]), dist2D(lmA[3], lmB[3])) / avgPalm;
  if (indexDist >= 0.44 || thumbDist >= 0.46) return { matched: false, confidence: 0 };

  // 食指中点 Y 明显高于拇指中点 Y（图像坐标系 Y 向下）
  const indexMidY = (lmA[8].y + lmB[8].y) * 0.5;
  const thumbMidY = (lmA[4].y + lmB[4].y) * 0.5;
  if (!(indexMidY < thumbMidY - 0.16 * avgPalm)) return { matched: false, confidence: 0 };

  // 双食指中节 LM[6] 横向间距明显大于指尖 LM[8] 间距（呈现清晰心形顶部拱弧）
  const pipSpanX = Math.abs(lmA[6].x - lmB[6].x);
  const tipSpanX = Math.abs(lmA[8].x - lmB[8].x);
  if (pipSpanX <= tipSpanX + 0.12 * avgPalm) return { matched: false, confidence: 0 };

  const idxScore = Math.max(0, Math.min(1, (0.44 - indexDist) / 0.32));
  const thmScore = Math.max(0, Math.min(1, (0.46 - thumbDist) / 0.34));
  return { matched: true, confidence: Math.min(1, 0.65 + idxScore * 0.20 + thmScore * 0.15) };
}

// 新增：竖大拇指（👍）切换星云粒子形态检测（兼容 MediaPipe Thumb_Up 分类 + 2D 骨骼几何兜底）
export function detectThumbUpMorph(lm, cat = null) {
  if (!lm || lm.length < 21) return false;
  const palmScale = dist2D(lm[5], lm[17]);
  if (palmScale < 1e-4) return false;
  const name = cat?.categoryName;
  const score = cat?.score ?? 0;

  // 要求食/中/无名/小指至少 3 根收拢，且拇指尖明显竖直上扬并远离食指
  const idxCurl = isFingerCurled2D(lm, 5, 6, 8, palmScale);
  const midCurl = isFingerCurled2D(lm, 9, 10, 12, palmScale);
  const rngCurl = isFingerCurled2D(lm, 13, 14, 16, palmScale);
  const pnkCurl = isFingerCurled2D(lm, 17, 18, 20, palmScale);
  const curled4 = (idxCurl ? 1 : 0) + (midCurl ? 1 : 0) + (rngCurl ? 1 : 0) + (pnkCurl ? 1 : 0);

  const thumbUpY = lm[4].y < lm[3].y - 0.10 * palmScale && lm[4].y < lm[2].y - 0.22 * palmScale && lm[4].y < lm[5].y - 0.14 * palmScale;
  const thumbApartFromIndex = dist2D(lm[4], lm[8]) / palmScale > 0.42 && dist2D(lm[4], lm[6]) / palmScale > 0.36;

  if (name === 'Thumb_Up' && score > 0.60 && curled4 >= 3 && thumbApartFromIndex) return true;
  if (curled4 === 4 && thumbUpY && thumbApartFromIndex) {
    const thumbStraight = cos2D(sub2(lm[3], lm[2]), sub2(lm[4], lm[3]));
    if (thumbStraight > 0.65) return true;
  }
  return false;
}

export function detectHeartGesture(result) {
  if (!result || !result.landmarks || result.landmarks.length === 0) return null;
  if (result.landmarks.length >= 2) {
    const two = detectTwoHandHeart(result.landmarks[0], result.landmarks[1]);
    if (two.matched) return { mode: 'two-hand', confidence: two.confidence };
  }
  let bestSingle = null;
  for (let i = 0; i < result.landmarks.length; i++) {
    const cat = result.gestures?.[i]?.[0] || null;
    const single = detectSingleHandHeart(result.landmarks[i], cat);
    if (single.matched && (!bestSingle || single.confidence > bestSingle.confidence)) {
      bestSingle = { mode: 'single-hand', confidence: single.confidence, handIndex: i };
    }
  }
  return bestSingle;
}

export function classify(result) {
  if (!result || !result.landmarks || result.landmarks.length === 0) return 'NONE';
  const lm = result.landmarks[0];
  const cat = result.gestures?.[0]?.[0];
  const name = cat?.categoryName;
  const score = cat?.score ?? 0;

  // 竖大拇指（切换粒子形态）与比心严格互斥：先判明确竖拇指，再判比心
  if (detectThumbUpMorph(lm, cat)) return 'MORPH';
  if (detectHeartGesture(result)) return 'HEART';
  const f = [
    fingerState2D(lm, 5, 6, 7, 8),
    fingerState2D(lm, 9, 10, 11, 12),
    fingerState2D(lm, 13, 14, 15, 16),
    fingerState2D(lm, 17, 18, 19, 20),
  ];
  const is = (pattern) => pattern.every((p, i) => p === f[i]);

  if ((name === 'Closed_Fist' && score > 0.55) || is(['curl', 'curl', 'curl', 'curl'])) return 'FIST';
  if (is(['ext', 'curl', 'curl', 'curl'])) return 'ONE';
  if (is(['ext', 'ext', 'curl', 'curl'])) return 'TWO';
  if (is(['ext', 'ext', 'ext', 'curl']) || is(['curl', 'ext', 'ext', 'ext'])) return 'THREE';
  if ((name === 'Open_Palm' && score > 0.55) || is(['ext', 'ext', 'ext', 'ext'])) return 'OPEN';
  if (name === 'Pointing_Up' && score > 0.6) return 'ONE';
  if (name === 'Victory' && score > 0.6) return 'TWO';
  return 'UNKNOWN';
}

export class GestureController {
  constructor({ video, onStatus, onGesture, onCandidate, onHand, onHeartCharge, onLandmarks }) {
    this.video = video;
    this.onStatus = onStatus || (() => {});
    this.onGesture = onGesture || (() => {});
    this.onCandidate = onCandidate || (() => {});
    this.onHand = onHand || (() => {});
    this.onHeartCharge = onHeartCharge || (() => {});
    this.onLandmarks = onLandmarks || (() => {});
    this.stable = 'NONE';
    this.candidate = 'NONE';
    this.candidateSince = 0;
    this.heartCharge = 0;        // 漏桶蓄力进度 [0, 1]
    this.heartMode = null;       // 'two-hand' | 'single-hand' | null
    this.heartLatched = false;   // 单次蓄满后需松开再重新比心，避免连发抖动
    this.lastHeartTriggerTs = -1e9;
    this.lastMorphTriggerTs = -1e9;
    this.lastFrameTs = 0;
    this.lastTs = 0;
    this.running = false;
    this.recognizer = null;
    this.stream = null;
    this._rafId = 0;
    this._vfcId = 0;
    this._previewRafId = 0;
    this._lastPreviewDraw = 0;
  }

  _startPreviewMirror() {
    this._stopPreviewMirror();
    const tick = (now) => {
      if (!this.running) return;
      if (now - this._lastPreviewDraw >= 55) {
        this._lastPreviewDraw = now;
        // 即使模型尚未加载完成，也持续将镜像摄像头帧推入 2D Canvas，避免 X5 / 虚拟横屏 90° 旋转导致 <video> 首帧后黑屏
        if (!this.recognizer && this.video && this.video.readyState >= 2) {
          this.onLandmarks([], null, 0);
        }
      }
      this._previewRafId = requestAnimationFrame(tick);
    };
    this._previewRafId = requestAnimationFrame(tick);
  }

  _stopPreviewMirror() {
    if (this._previewRafId) {
      cancelAnimationFrame(this._previewRafId);
      this._previewRafId = 0;
    }
  }

  async start() {
    if (this.running) return;
    this.running = true;
    const isMob = !!(
      typeof window !== 'undefined' && window.FirstSnowDevice
        ? window.FirstSnowDevice.isMobile
        : (typeof document !== 'undefined' && document.body?.classList?.contains('is-mobile-touch'))
    );
    const fallbackHint = isMob ? '请授权相机权限，或用右上角菜单操控' : '可用 G/T/Y/H 键操控';
    try {
      // 1) 关键修复：先同步在用户点击手势栈内申请摄像头并立即显示画面，防止先下 8MB 模型导致手机浏览器权限过期黑屏！
      this.onStatus('loading', isMob ? '正在打开前置摄像头…' : '正在请求本地摄像头权限…');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.onStatus('error', `${isMob ? '当前浏览器不支持摄像头' : '未检测到摄像头'} · ${fallbackHint}`);
        return;
      }
      let stream = null;
      const tryConstraints = isMob
        ? [
            { video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' }, audio: false },
            { video: { facingMode: 'user' }, audio: false },
            { video: true, audio: false },
          ]
        : [
            { video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false },
            { video: true, audio: false },
          ];
      let lastCamErr = null;
      for (const c of tryConstraints) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(c);
          break;
        } catch (err) {
          lastCamErr = err;
          if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) break;
        }
      }
      if (!stream) throw lastCamErr || new Error('camera_unavailable');
      if (!this.running) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      if (isMob) {
        this.video.setAttribute('playsinline', '');
        this.video.setAttribute('webkit-playsinline', '');
        this.video.setAttribute('x5-playsinline', 'true');
        this.video.setAttribute('x5-video-player-type', 'h5-page');
        this.video.setAttribute('x5-video-player-fullscreen', 'false');
      }
      this.video.muted = true;
      this.video.srcObject = stream;
      try { await this.video.play(); } catch (_) {}
      if (isMob) this._startPreviewMirror();

      // 2) 摄像头已出画面，后台加载本地手势模型
      if (!this.recognizer) {
        this.onStatus('loading', '相机已开启 · 加载手势模型…');
        const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/tasks-vision');
        if (!this.running) return;
        const base = new URL('./', document.baseURI).href;
        const vision = await FilesetResolver.forVisionTasks(base + 'vendor/mediapipe');
        if (!this.running) return;
        const model = { modelAssetPath: base + 'assets/models/gesture_recognizer.task' };
        // 强制 numHands: 2 并优化双手指尖近距离交叠检出阈值
        const opts = (delegate) => ({
          baseOptions: { ...model, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.48,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
        try {
          this.recognizer = await GestureRecognizer.createFromOptions(vision, opts('GPU'));
        } catch {
          this.recognizer = await GestureRecognizer.createFromOptions(vision, opts('CPU'));
        }
      }
      if (!this.running) return;

      this.onStatus('ok', isMob ? '手势识别已就绪 · 对准前置镜头' : '本地双手识别已开启（仅本地推理）');
      this._stopPreviewMirror();
      this.loop();
    } catch (e) {
      if (!this.running) return;
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      const noDev = e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError');
      this.onStatus(
        'error',
        denied
          ? `未授予摄像头权限 · ${fallbackHint}`
          : (noDev ? `未找到摄像头 · ${fallbackHint}` : `摄像头开启失败 · ${fallbackHint}`),
      );
    }
  }

  stop() {
    this.running = false;
    this._stopPreviewMirror();
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    if (this._vfcId && this.video && this.video.cancelVideoFrameCallback) {
      try { this.video.cancelVideoFrameCallback(this._vfcId); } catch (_) {}
      this._vfcId = 0;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      try { this.video.pause(); } catch (_) {}
      this.video.srcObject = null;
    }
    this.stable = 'NONE';
    this.candidate = 'NONE';
    this.heartCharge = 0;
    this.heartMode = null;
    this.heartLatched = false;
    this.lastFrameTs = 0;
    this.onHeartCharge(0, null, false);
    this.onLandmarks([], null, 0);
    this.onHand({ present: false, stable: 'NONE' });
    this.onCandidate('NONE', 'NONE');
    this.onStatus('idle', '手势识别已关闭');
  }

  loop() {
    const step = () => {
      if (!this.running) return;
      this.process();
      if (!this.running) return;
      if (this.video.requestVideoFrameCallback) {
        this._vfcId = this.video.requestVideoFrameCallback(step);
      } else {
        this._rafId = requestAnimationFrame(step);
      }
    };
    if (this.video.requestVideoFrameCallback) {
      this._vfcId = this.video.requestVideoFrameCallback(step);
    } else {
      this._rafId = requestAnimationFrame(step);
    }
  }

  // 统一关键点序列入口（同时服务真实摄像头推理与自动化手势序列单元测试）
  ingestLandmarks(result, ts = performance.now()) {
    const rawDt = this.lastFrameTs > 0 ? (ts - this.lastFrameTs) / 1000 : 0.025;
    // 若与上一帧间隔超过 0.25s（暂停/休眠恢复），按单帧步长 0.028s 计，防止单帧瞬时暴涨蓄力进度
    const dt = rawDt > 0.25 ? 0.028 : Math.min(0.06, Math.max(0.005, rawDt));
    this.lastFrameTs = ts;

    const isThumbMorph = result?.landmarks?.[0] ? detectThumbUpMorph(result.landmarks[0], result.gestures?.[0]?.[0]) : false;
    const heartHit = isThumbMorph ? null : detectHeartGesture(result);
    // 扩展双跨场景手势：双手向上托举（RAISE_BOTH）与张掌高位左右摆动（WAVE）
    let specialLabel = null;
    if (!heartHit && result?.landmarks?.length >= 2) {
      const a = result.landmarks[0], b = result.landmarks[1];
      if (a?.[0] && b?.[0] && a[0].y < 0.44 && b[0].y < 0.44 && a[12].y < a[0].y && b[12].y < b[0].y) {
        specialLabel = 'RAISE_BOTH';
      }
    } else if (!heartHit && result?.landmarks?.length === 1) {
      const lm0 = result.landmarks[0];
      if (lm0?.[0] && lm0[12] && lm0[12].y < lm0[0].y - 0.14) {
        const wx = lm0[0].x;
        if (this._prevWaveX !== undefined) {
          const dx = wx - this._prevWaveX;
          if (Math.abs(dx) > 0.025 && this._prevWaveDir && Math.sign(dx) !== this._prevWaveDir) {
            this._waveFlips = (this._waveFlips || 0) + 1;
            this._waveTs = ts;
          }
          if (Math.abs(dx) > 0.015) this._prevWaveDir = Math.sign(dx);
        }
        this._prevWaveX = wx;
        if ((this._waveFlips || 0) >= 2 && ts - (this._waveTs || 0) < 900) {
          specialLabel = 'WAVE';
          this._waveFlips = 0;
        }
      }
    }
    const label = heartHit ? 'HEART' : (specialLabel || classify(result));

    // 1) 比心漏桶蓄力状态机（Leaky Integrator：命中 +dt/0.22，偶发丢帧缓慢衰减 -dt/0.45）
    let justTriggeredHeart = false;
    if (heartHit) {
      this.heartMode = heartHit.mode;
      this.heartCharge = Math.min(1.0, this.heartCharge + dt / HEART_CHARGE_SEC);
      if (this.heartCharge >= 0.999 && !this.heartLatched && (ts - this.lastHeartTriggerTs >= HEART_COOLDOWN_MS)) {
        this.heartLatched = true;
        this.lastHeartTriggerTs = ts;
        this.stable = 'HEART';
        justTriggeredHeart = true;
        this.onGesture('HEART', { mode: heartHit.mode, confidence: heartHit.confidence, charge: this.heartCharge });
      }
    } else {
      this.heartCharge = Math.max(0.0, this.heartCharge - dt / HEART_DECAY_SEC);
      if (this.heartCharge <= 0.12) {
        this.heartLatched = false;
        if (this.heartCharge <= 0.001) this.heartMode = null;
      }
    }
    this.onHeartCharge(this.heartCharge, this.heartMode, justTriggeredHeart);
    this.onLandmarks(result?.landmarks || [], heartHit, this.heartCharge);

    // 2) 常规手势状态机（当比心蓄力 > 0.25 时抑制普通捏合/一指误触发；MORPH 支持间隔冷却重复切换）
    if (label !== 'HEART' && this.heartCharge < 0.25) {
      if (label !== this.candidate) {
        this.candidate = label;
        this.candidateSince = ts;
      }
      const holdOk = ts - this.candidateSince >= (HOLD_MS[label] ?? 180);
      if (label === 'MORPH' && holdOk && (this.stable !== 'MORPH' || ts - this.lastMorphTriggerTs >= MORPH_COOLDOWN_MS)) {
        if (ts - this.lastMorphTriggerTs >= MORPH_COOLDOWN_MS) {
          this.stable = 'MORPH';
          this.lastMorphTriggerTs = ts;
          this.onGesture('MORPH');
        }
      } else if (label !== 'MORPH' && label !== this.stable && holdOk) {
        this.stable = label;
        this.onGesture(label);
      }
    } else if (label === 'HEART') {
      this.candidate = 'HEART';
    }
    this.onCandidate(this.heartCharge > 0.12 ? 'HEART' : label, this.stable, this.heartCharge);

    // 3) 手掌横向位置（左右控制旋转，比心蓄力期间锁定防止误转）
    const lm = result?.landmarks?.[0];
    if (lm && this.heartCharge < 0.18 && label !== 'HEART') {
      const ids = [0, 5, 9, 13, 17];
      let x = 0, y = 0;
      for (const i of ids) { x += lm[i].x; y += lm[i].y; }
      this.onHand({ present: true, x: 1 - x / ids.length, y: y / ids.length, stable: this.stable });
    } else {
      this.onHand({ present: false, stable: this.stable });
    }

    return {
      label,
      heartHit,
      heartCharge: +this.heartCharge.toFixed(3),
      stable: this.stable,
      justTriggeredHeart,
    };
  }

  process() {
    if (!this.running || !this.recognizer || !this.video || this.video.readyState < 2 || document.hidden) return;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    const result = this.recognizer.recognizeForVideo(this.video, ts);
    this.ingestLandmarks(result, ts);
  }
}
