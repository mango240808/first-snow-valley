// 本地离线手势识别控制器（Batch 56-1 深度检测优化版）
// 1-Euro 自适应低延迟关键点滤波 + 手掌局部坐标系倾斜归一化（±35° 抗斜手）+
// 5 帧滑动窗口多数投票与瞬断宽限 + 主手锁控去噪 + 9 类手势精准防误触冷却
// 完全按需懒加载：未触发前绝不加载 MediaPipe WASM 与 8.18MB gesture_recognizer.task 模型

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

const HOLD_MS = {
  FIST: 110,
  OPEN: 110,
  MORPH: 230,
  ONE: 220,
  TWO: 220,
  THREE: 220,
  RAISE_BOTH: 290,
  WAVE: 180,
  UNKNOWN: 160,
  NONE: 240,
};
const HEART_CHARGE_SEC = 0.56;     // 标准比心 ~560ms 蓄满，既灵敏又杜绝误触
const HEART_DECAY_SEC = 0.28;      // 松手后平滑快速衰减
const HEART_COOLDOWN_MS = 3000;    // 比心冷却 3.0s
const MORPH_COOLDOWN_MS = 900;     // 竖拇指防连切冷却
const WAVE_COOLDOWN_MS = 2200;     // 挥手防连发冷却
const RAISE_COOLDOWN_MS = 2800;    // 双手托举防连发冷却
const MIN_VALID_PALM_SCALE = 0.045; // 过滤暗光/背景极小伪手噪点

// MediaPipe 21 关键点骨架连线表
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// 纯 2D 归一化屏幕坐标向量工具（零 Z 轴噪声、尺度与镜像无关）
const sub2 = (a, b) => [a.x - b.x, a.y - b.y];
const len2 = (v) => Math.hypot(v[0], v[1]);
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const dot2 = (u, v) => u[0] * v[0] + u[1] * v[1];
const cos2D = (u, v) => dot2(u, v) / (len2(u) * len2(v) + 1e-9);

// ── 轻量 1-Euro 自适应低延迟滤波器（静止微抖强平滑、快动零延迟） ──
class OneEuro1D {
  constructor(minCutoff = 1.7, beta = 0.018, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
  }
  _alpha(cutoff, dt) {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }
  filter(x, dt) {
    if (this.xPrev === null) {
      this.xPrev = x;
      this.dxPrev = 0;
      return x;
    }
    const dx = (x - this.xPrev) / Math.max(dt, 1e-4);
    const aD = this._alpha(this.dCutoff, dt);
    const dxHat = this.dxPrev + aD * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const aX = this._alpha(cutoff, dt);
    const xHat = this.xPrev + aX * (x - this.xPrev);
    this.xPrev = xHat;
    this.dxPrev = dxHat;
    return xHat;
  }
  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
  }
}

class HandLandmarkSmoother {
  constructor() {
    this.slots = [null, null];
    this.lastSeenTs = [-1e9, -1e9];
  }
  _ensureSlot(idx) {
    if (!this.slots[idx]) {
      this.slots[idx] = Array.from({ length: 21 }, () => ({
        fx: new OneEuro1D(1.75, 0.020, 1.0),
        fy: new OneEuro1D(1.75, 0.020, 1.0),
      }));
    }
    return this.slots[idx];
  }
  smoothHands(hands, dt, ts) {
    if (!hands || hands.length === 0) return [];
    const out = [];
    for (let h = 0; h < Math.min(2, hands.length); h++) {
      const lm = hands[h];
      if (!lm || lm.length < 21) continue;
      const slot = this._ensureSlot(h);
      // 丢手超过 320ms 或单帧跳变过大（换手）时自动复位避免拖尾
      const stale = (ts - this.lastSeenTs[h]) > 320;
      const prevW = slot[0].fx.xPrev;
      const jumped = prevW !== null && Math.hypot(lm[0].x - prevW, lm[0].y - slot[0].fy.xPrev) > 0.28;
      if (stale || jumped) {
        for (let i = 0; i < 21; i++) { slot[i].fx.reset(); slot[i].fy.reset(); }
      }
      this.lastSeenTs[h] = ts;
      const smoothed = new Array(21);
      for (let i = 0; i < 21; i++) {
        const pt = lm[i];
        smoothed[i] = {
          x: slot[i].fx.filter(pt.x, dt),
          y: slot[i].fy.filter(pt.y, dt),
          z: pt.z ?? 0,
        };
      }
      out.push(smoothed);
    }
    return out;
  }
  reset() {
    for (let h = 0; h < this.slots.length; h++) {
      if (this.slots[h]) {
        for (let i = 0; i < 21; i++) { this.slots[h][i].fx.reset(); this.slots[h][i].fy.reset(); }
      }
      this.lastSeenTs[h] = -1e9;
    }
  }
}

// 计算手掌尺度（取掌宽 LM[5]-LM[17] 与 腕到中指根 LM[0]-LM[9] 加权，侧手时不坍缩）
function getPalmScale(lm) {
  const width = dist2D(lm[5], lm[17]);
  const height = dist2D(lm[0], lm[9]);
  return Math.max(width, height * 0.72);
}

// 计算倾斜鲁棒的手掌局部“上方向”单位向量（混合手掌轴 LM[0]->LM[9] 与屏幕向上 (0,-1)，兼容 ±35° 侧手）
function getRobustUpAxis(lm) {
  const v = sub2(lm[9], lm[0]);
  const l = len2(v);
  if (l < 1e-5) return [0, -1];
  const ux = v[0] / l;
  const uy = v[1] / l;
  // 混合 65% 手掌自身上轴 + 35% 屏幕垂直向上，兼顾自然斜举与防倒置误判
  const mx = ux * 0.65;
  const my = uy * 0.65 - 0.35;
  const ml = Math.hypot(mx, my) || 1;
  return [mx / ml, my / ml];
}

// 拇指独立伸直判定（支持“拇+食+中”三指手势等）
function isThumbExtended2D(lm, palmScale) {
  const tipToPinkyMcp = dist2D(lm[4], lm[17]) / palmScale;
  const ipToPinkyMcp = dist2D(lm[3], lm[17]) / palmScale;
  const tipToIndexMcp = dist2D(lm[4], lm[5]) / palmScale;
  const straight = cos2D(sub2(lm[3], lm[2]), sub2(lm[4], lm[3]));
  return straight > 0.55 && tipToPinkyMcp > ipToPinkyMcp * 1.08 && tipToIndexMcp > 0.44;
}

function fingerState2D(lm, mcp, pip, dip, tip) {
  const w = lm[0];
  const straight = cos2D(sub2(lm[pip], lm[mcp]), sub2(lm[dip], lm[pip])) + cos2D(sub2(lm[tip], lm[dip]), sub2(lm[dip], lm[pip]));
  const reach = dist2D(lm[tip], w) / (dist2D(lm[pip], w) + 1e-9);
  const tipFromMcp = dist2D(lm[tip], lm[mcp]) / (dist2D(lm[pip], lm[mcp]) + 1e-9);
  if (straight > 1.18 && reach > 1.13 && tipFromMcp > 1.38) return 'ext';
  if (straight < 0.72 || reach < 1.06 || tipFromMcp < 1.15) return 'curl';
  return '?';
}

function isFingerCurled2D(lm, mcp, pip, tip, palmScale) {
  const w = lm[0];
  const dTipW = dist2D(lm[tip], w);
  const dPipW = dist2D(lm[pip], w);
  const straight = cos2D(sub2(lm[pip], lm[mcp]), sub2(lm[tip], lm[pip]));
  const up = getRobustUpAxis(lm);
  const tipAbovePip = dot2(sub2(lm[tip], lm[pip]), up);
  return dTipW < dPipW * 1.13 || straight < 0.28 || (tipAbovePip < 0.04 * palmScale && dTipW < dPipW * 1.24);
}

// 倾斜鲁棒的单手手指比心检测（🫰）
export function detectSingleHandHeart(lm, cat = null) {
  if (!lm || lm.length < 21) return { matched: false, confidence: 0 };
  const cName = cat?.categoryName;
  const cScore = cat?.score ?? 0;
  if ((cName === 'Closed_Fist' || cName === 'Thumb_Up' || cName === 'Open_Palm' || cName === 'Victory') && cScore > 0.52) {
    return { matched: false, confidence: 0 };
  }
  const palmScale = getPalmScale(lm);
  if (palmScale < MIN_VALID_PALM_SCALE) return { matched: false, confidence: 0 };

  const tipPinch = Math.min(dist2D(lm[4], lm[8]), dist2D(lm[4], lm[7])) / palmScale;
  if (tipPinch >= 0.36) return { matched: false, confidence: 0 };

  // 使用旋转鲁棒上轴判定指尖是否高于掌指关节，兼容 ±35° 斜手比心
  const up = getRobustUpAxis(lm);
  const thumbLift = dot2(sub2(lm[4], lm[2]), up) / palmScale;
  const indexLift = dot2(sub2(lm[8], lm[5]), up) / palmScale;
  if (thumbLift < 0.06 || indexLift < 0.08) return { matched: false, confidence: 0 };

  const indexReach = dist2D(lm[8], lm[0]) / palmScale;
  if (indexReach < 1.12) return { matched: false, confidence: 0 };

  let curledCount = 0;
  if (isFingerCurled2D(lm, 9, 10, 12, palmScale)) curledCount++;
  if (isFingerCurled2D(lm, 13, 14, 16, palmScale)) curledCount++;
  if (isFingerCurled2D(lm, 17, 18, 20, palmScale)) curledCount++;
  if (curledCount < 3) return { matched: false, confidence: 0 };

  const pinchScore = Math.max(0, Math.min(1, (0.36 - tipPinch) / 0.25));
  return { matched: true, confidence: Math.min(1, 0.64 + pinchScore * 0.36) };
}

// 双手大比心检测（🫶，加入旋转鲁棒拱弧校验）
export function detectTwoHandHeart(lmA, lmB) {
  if (!lmA || !lmB || lmA.length < 21 || lmB.length < 21) return { matched: false, confidence: 0 };
  const palmA = getPalmScale(lmA);
  const palmB = getPalmScale(lmB);
  const avgPalm = (palmA + palmB) * 0.5;
  if (avgPalm < MIN_VALID_PALM_SCALE) return { matched: false, confidence: 0 };

  const indexDist = Math.min(dist2D(lmA[8], lmB[8]), dist2D(lmA[7], lmB[7])) / avgPalm;
  const thumbDist = Math.min(dist2D(lmA[4], lmB[4]), dist2D(lmA[3], lmB[3])) / avgPalm;
  if (indexDist >= 0.46 || thumbDist >= 0.48) return { matched: false, confidence: 0 };

  const indexMidY = (lmA[8].y + lmB[8].y) * 0.5;
  const thumbMidY = (lmA[4].y + lmB[4].y) * 0.5;
  if (!(indexMidY < thumbMidY - 0.14 * avgPalm)) return { matched: false, confidence: 0 };

  const pipSpan = dist2D(lmA[6], lmB[6]);
  const tipSpan = dist2D(lmA[8], lmB[8]);
  if (pipSpan <= tipSpan + 0.10 * avgPalm) return { matched: false, confidence: 0 };

  const idxScore = Math.max(0, Math.min(1, (0.46 - indexDist) / 0.34));
  const thmScore = Math.max(0, Math.min(1, (0.48 - thumbDist) / 0.34));
  return { matched: true, confidence: Math.min(1, 0.65 + idxScore * 0.20 + thmScore * 0.15) };
}

// 倾斜鲁棒的竖大拇指（👍）检测
export function detectThumbUpMorph(lm, cat = null) {
  if (!lm || lm.length < 21) return false;
  const palmScale = getPalmScale(lm);
  if (palmScale < MIN_VALID_PALM_SCALE) return false;
  const name = cat?.categoryName;
  const score = cat?.score ?? 0;

  const idxCurl = isFingerCurled2D(lm, 5, 6, 8, palmScale);
  const midCurl = isFingerCurled2D(lm, 9, 10, 12, palmScale);
  const rngCurl = isFingerCurled2D(lm, 13, 14, 16, palmScale);
  const pnkCurl = isFingerCurled2D(lm, 17, 18, 20, palmScale);
  const curled4 = (idxCurl ? 1 : 0) + (midCurl ? 1 : 0) + (rngCurl ? 1 : 0) + (pnkCurl ? 1 : 0);

  // 允许竖拇指在屏幕上方 ±38° 范围内自然竖起（不再写死纯垂直 Y 轴）
  const thumbVec = sub2(lm[4], lm[2]);
  const thumbLen = len2(thumbVec);
  const thumbUpCos = thumbLen > 1e-5 ? (-thumbVec[1] / thumbLen) : 0; // cos(与正上方夹角), cos(38°)≈0.78
  const thumbApartFromIndex = dist2D(lm[4], lm[8]) / palmScale > 0.40 && dist2D(lm[4], lm[6]) / palmScale > 0.34;
  const thumbAboveIndexMcp = lm[4].y < lm[5].y - 0.10 * palmScale;

  if (name === 'Thumb_Up' && score > 0.56 && curled4 >= 3 && thumbApartFromIndex) return true;
  if (curled4 === 4 && thumbUpCos > 0.72 && thumbAboveIndexMcp && thumbApartFromIndex) {
    const thumbStraight = cos2D(sub2(lm[3], lm[2]), sub2(lm[4], lm[3]));
    if (thumbStraight > 0.62) return true;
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

// 从多只检测到的手中锁定最可信主手（过滤过小噪点手，优先大面积且靠近画面中心的手）
function selectPrimaryHandIndex(landmarks) {
  if (!landmarks || landmarks.length === 0) return -1;
  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i];
    if (!lm || lm.length < 21) continue;
    const ps = getPalmScale(lm);
    if (ps < MIN_VALID_PALM_SCALE) continue;
    const cx = (lm[0].x + lm[9].x) * 0.5;
    const cy = (lm[0].y + lm[9].y) * 0.5;
    const centerBias = 1.0 - Math.min(0.65, Math.hypot(cx - 0.5, cy - 0.5));
    const score = ps * (0.65 + 0.55 * centerBias);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function classify(result) {
  if (!result || !result.landmarks || result.landmarks.length === 0) return 'NONE';
  const primaryIdx = selectPrimaryHandIndex(result.landmarks);
  if (primaryIdx < 0) return 'NONE';
  const lm = result.landmarks[primaryIdx];
  const cat = result.gestures?.[primaryIdx]?.[0];
  const name = cat?.categoryName;
  const score = cat?.score ?? 0;
  const palmScale = getPalmScale(lm);

  if (detectThumbUpMorph(lm, cat)) return 'MORPH';
  if (detectHeartGesture(result)) return 'HEART';

  const f = [
    fingerState2D(lm, 5, 6, 7, 8),
    fingerState2D(lm, 9, 10, 11, 12),
    fingerState2D(lm, 13, 14, 15, 16),
    fingerState2D(lm, 17, 18, 19, 20),
  ];
  const thumbExt = isThumbExtended2D(lm, palmScale);
  const extCount = f.filter((s) => s === 'ext').length;
  const curlCount = f.filter((s) => s === 'curl').length;
  const is = (pattern) => pattern.every((p, i) => p === f[i]);

  if ((name === 'Closed_Fist' && score > 0.54) || curlCount === 4) return 'FIST';
  if (is(['ext', 'curl', 'curl', 'curl'])) return 'ONE';
  // 兼容：食+中两指 (TWO) 与 拇+食+中 / 食+中+无 / 中+无+小 三种三指比法 (THREE)
  if (is(['ext', 'ext', 'curl', 'curl'])) {
    return (thumbExt && name !== 'Victory') ? 'THREE' : 'TWO';
  }
  if (is(['ext', 'ext', 'ext', 'curl']) || is(['curl', 'ext', 'ext', 'ext'])) return 'THREE';
  if ((name === 'Open_Palm' && score > 0.54 && extCount >= 3) || extCount === 4) return 'OPEN';
  if (name === 'Pointing_Up' && score > 0.58 && curlCount >= 2) return 'ONE';
  if (name === 'Victory' && score > 0.58 && curlCount >= 2) return 'TWO';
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
    this.smoother = new HandLandmarkSmoother();
    this.stable = 'NONE';
    this.candidate = 'NONE';
    this.candidateSince = 0;
    this.unknownGraceFrames = 0;
    this.voteWindow = [];
    this.heartCharge = 0;
    this.heartMode = null;
    this.heartLatched = false;
    this.lastHeartTriggerTs = -1e9;
    this.lastMorphTriggerTs = -1e9;
    this.lastWaveTriggerTs = -1e9;
    this.lastRaiseTriggerTs = -1e9;
    this.lastFrameTs = 0;
    this.lastTs = 0;
    this.running = false;
    this.recognizer = null;
    this.stream = null;
    this._rafId = 0;
    this._vfcId = 0;
    this._previewRafId = 0;
    this._lastPreviewDraw = 0;
    this._waveHistory = [];
    this._primaryPalmScale = 0;
  }

  _startPreviewMirror() {
    this._stopPreviewMirror();
    const tick = (now) => {
      if (!this.running) return;
      if (now - this._lastPreviewDraw >= 55) {
        this._lastPreviewDraw = now;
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

      if (!this.recognizer) {
        this.onStatus('loading', '相机已开启 · 加载手势模型…');
        const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/tasks-vision');
        if (!this.running) return;
        const base = new URL('./', document.baseURI).href;
        const vision = await FilesetResolver.forVisionTasks(base + 'vendor/mediapipe');
        if (!this.running) return;
        const model = { modelAssetPath: base + 'assets/models/gesture_recognizer.task' };
        // 优化暗光与近距交叠检出，同时靠 1-Euro 滤波 + 5 帧投票 + 最小掌宽兜底稳定性
        const opts = (delegate) => ({
          baseOptions: { ...model, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.44,
          minHandPresenceConfidence: 0.42,
          minTrackingConfidence: 0.40,
        });
        try {
          this.recognizer = await GestureRecognizer.createFromOptions(vision, opts('GPU'));
        } catch {
          this.recognizer = await GestureRecognizer.createFromOptions(vision, opts('CPU'));
        }
      }
      if (!this.running) return;

      this.onStatus('ok', isMob ? '手势识别已就绪 · 对准前置镜头' : '本地双手识别已开启（抗抖动增强）');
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
    this.smoother.reset();
    this.stable = 'NONE';
    this.candidate = 'NONE';
    this.voteWindow.length = 0;
    this.unknownGraceFrames = 0;
    this._waveHistory.length = 0;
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

  _voteLabel(rawLabel) {
    this.voteWindow.push(rawLabel);
    if (this.voteWindow.length > 5) this.voteWindow.shift();
    if (this.voteWindow.length < 3) return rawLabel;
    const counts = Object.create(null);
    let best = rawLabel;
    let bestC = 0;
    for (const lb of this.voteWindow) {
      const c = (counts[lb] || 0) + 1;
      counts[lb] = c;
      if (c > bestC || (c === bestC && lb === rawLabel)) {
        best = lb;
        bestC = c;
      }
    }
    return bestC >= 3 ? best : rawLabel;
  }

  _detectNormalizedWave(lm, palmScale, ts) {
    // 要求至少 3 指伸直，防止单指/握拳微晃或平移星云时误触发挥手
    const ext =
      (fingerState2D(lm, 5, 6, 7, 8) === 'ext' ? 1 : 0) +
      (fingerState2D(lm, 9, 10, 11, 12) === 'ext' ? 1 : 0) +
      (fingerState2D(lm, 13, 14, 15, 16) === 'ext' ? 1 : 0) +
      (fingerState2D(lm, 17, 18, 19, 20) === 'ext' ? 1 : 0);
    if (ext < 3 || lm[12].y >= lm[0].y - 0.12 * palmScale) {
      this._waveHistory.length = 0;
      return false;
    }
    const cx = (lm[0].x + lm[9].x) * 0.5;
    this._waveHistory.push({ x: cx, ts });
    while (this._waveHistory.length > 0 && ts - this._waveHistory[0].ts > 950) {
      this._waveHistory.shift();
    }
    if (this._waveHistory.length < 5) return false;
    // 统计归一化幅度 > 0.28 * palmScale 的方向反转次数（>= 2 次即清晰挥手）
    const minSwing = Math.max(0.028, 0.28 * palmScale);
    let anchor = this._waveHistory[0].x;
    let dir = 0;
    let flips = 0;
    for (let i = 1; i < this._waveHistory.length; i++) {
      const dx = this._waveHistory[i].x - anchor;
      if (Math.abs(dx) >= minSwing) {
        const nd = Math.sign(dx);
        if (dir !== 0 && nd !== dir) flips++;
        dir = nd;
        anchor = this._waveHistory[i].x;
      }
    }
    if (flips >= 2 && ts - this.lastWaveTriggerTs >= WAVE_COOLDOWN_MS) {
      this._waveHistory.length = 0;
      this.lastWaveTriggerTs = ts;
      return true;
    }
    return false;
  }

  // 统一关键点序列入口（服务真实摄像头推理与自动化仿真回归测试）
  ingestLandmarks(result, ts = performance.now()) {
    const rawDt = this.lastFrameTs > 0 ? (ts - this.lastFrameTs) / 1000 : 0.025;
    const dt = rawDt > 0.25 ? 0.028 : Math.min(0.06, Math.max(0.005, rawDt));
    this.lastFrameTs = ts;

    // 1) 1-Euro 自适应低延迟平滑（过滤暗光关键点高频抖动）
    const smoothLms = this.smoother.smoothHands(result?.landmarks || [], dt, ts);
    const smoothedResult = {
      landmarks: smoothLms,
      gestures: result?.gestures || [],
    };
    const primaryIdx = selectPrimaryHandIndex(smoothLms);
    const primaryLm = primaryIdx >= 0 ? smoothLms[primaryIdx] : null;
    const primaryCat = primaryIdx >= 0 ? (smoothedResult.gestures?.[primaryIdx]?.[0] || null) : null;
    this._primaryPalmScale = primaryLm ? getPalmScale(primaryLm) : 0;

    const isThumbMorph = primaryLm ? detectThumbUpMorph(primaryLm, primaryCat) : false;
    const heartHit = isThumbMorph ? null : detectHeartGesture(smoothedResult);

    // 2) 双跨场景手势：双手张掌高举（RAISE_BOTH）与张掌归一化挥手（WAVE）
    let specialLabel = null;
    if (!heartHit && smoothLms.length >= 2) {
      const a = smoothLms[0], b = smoothLms[1];
      const pa = getPalmScale(a), pb = getPalmScale(b);
      const extA = [5, 9, 13, 17].filter((m) => fingerState2D(a, m, m + 1, m + 2, m + 3) === 'ext').length;
      const extB = [5, 9, 13, 17].filter((m) => fingerState2D(b, m, m + 1, m + 2, m + 3) === 'ext').length;
      if (
        pa >= MIN_VALID_PALM_SCALE && pb >= MIN_VALID_PALM_SCALE &&
        a[0].y < 0.56 && b[0].y < 0.56 &&
        a[12].y < 0.40 && b[12].y < 0.40 &&
        a[12].y < a[0].y - 0.12 * pa && b[12].y < b[0].y - 0.12 * pb &&
        extA >= 3 && extB >= 3 &&
        ts - this.lastRaiseTriggerTs >= RAISE_COOLDOWN_MS
      ) {
        specialLabel = 'RAISE_BOTH';
      }
    } else if (!heartHit && primaryLm && smoothLms.length === 1) {
      if (this._detectNormalizedWave(primaryLm, this._primaryPalmScale, ts)) {
        specialLabel = 'WAVE';
      }
    }

    const rawLabel = heartHit ? 'HEART' : (specialLabel || classify(smoothedResult));
    // WAVE 属于瞬态动作直接放行，其余走 5 帧多数投票去抖
    const label = (rawLabel === 'WAVE' || rawLabel === 'HEART') ? rawLabel : this._voteLabel(rawLabel);

    // 3) 比心漏桶蓄力状态机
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
    this.onLandmarks(smoothLms, heartHit, this.heartCharge);

    // 4) 抗瞬断滞回常规手势状态机（允许 2 帧 UNKNOWN 偶发丢检不重置保持计时）
    if (label !== 'HEART' && this.heartCharge < 0.25) {
      if (label === 'WAVE') {
        this.stable = 'WAVE';
        this.candidate = 'WAVE';
        this.onGesture('WAVE');
      } else if (label === 'UNKNOWN' && this.candidate !== 'NONE' && this.candidate !== 'UNKNOWN' && this.unknownGraceFrames < 2) {
        this.unknownGraceFrames++;
      } else {
        this.unknownGraceFrames = 0;
        if (label !== this.candidate) {
          this.candidate = label;
          this.candidateSince = ts;
        }
        const holdOk = ts - this.candidateSince >= (HOLD_MS[label] ?? 180);
        if (label === 'MORPH' && holdOk && ts - this.lastMorphTriggerTs >= MORPH_COOLDOWN_MS) {
          this.stable = 'MORPH';
          this.lastMorphTriggerTs = ts;
          this.onGesture('MORPH');
        } else if (label === 'RAISE_BOTH' && holdOk && ts - this.lastRaiseTriggerTs >= RAISE_COOLDOWN_MS) {
          this.stable = 'RAISE_BOTH';
          this.lastRaiseTriggerTs = ts;
          this.onGesture('RAISE_BOTH');
        } else if (label !== 'MORPH' && label !== 'RAISE_BOTH' && label !== this.stable && holdOk) {
          this.stable = label;
          this.onGesture(label);
        }
      }
    } else if (label === 'HEART') {
      this.candidate = 'HEART';
      this.unknownGraceFrames = 0;
    }
    this.onCandidate(this.heartCharge > 0.12 ? 'HEART' : label, this.stable, this.heartCharge);

    // 5) 主手横向位置输出（用于左右控制旋转）
    if (primaryLm && this.heartCharge < 0.18 && label !== 'HEART') {
      const ids = [0, 5, 9, 13, 17];
      let x = 0, y = 0;
      for (const i of ids) { x += primaryLm[i].x; y += primaryLm[i].y; }
      this.onHand({ present: true, x: 1 - x / ids.length, y: y / ids.length, stable: this.stable });
    } else {
      this.onHand({ present: false, stable: this.stable });
    }

    return {
      label,
      rawLabel,
      heartHit,
      heartCharge: +this.heartCharge.toFixed(3),
      stable: this.stable,
      justTriggeredHeart,
      primaryPalmScale: +this._primaryPalmScale.toFixed(4),
    };
  }

  getTelemetry() {
    return {
      running: this.running,
      stable: this.stable,
      candidate: this.candidate,
      heartCharge: +this.heartCharge.toFixed(3),
      primaryPalmScale: +this._primaryPalmScale.toFixed(4),
      filterEnabled: true,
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
