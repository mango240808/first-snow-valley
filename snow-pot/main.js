/**
 * 《圣诞书 · 雪夜花盆》独立纯粒子交互项目（Round 51 · Batch 51-2）
 *
 * 五大纯粒子交互（零外部框架，零毛玻璃，全端 60–120 FPS）：
 * 1. 指尖引雪塑枝：鼠标/触屏划动产生柔和 Curl 涡旋吸引场，可扫散或牵引树梢雪粒，松手平滑归巢；
 * 2. 点赤陶花盆切换四态雪树粒子变形（Morphing）：霜枝冷杉 / 初芽雪苗 / 星雪圣诞树 / 弯月垂雪柳；
 * 3. 拨动右上淡金弯月切换三套月相与色温：弦月暖金 / 满月银白 / 极光新月；
 * 4. 长按任意处吹雪（或点「吹一阵雪风」）：成片吹落破框雪铺满羊皮纸外框下沿 + Web Audio 轻风与风铃声；
 * 5. 纸边微雪落款成字（await document.fonts.ready + DPR 采样）+ 一键导出 2× 高清绘本明信片 PNG。
 */

const qs = new URLSearchParams(window.location.search || '');
const isEmbedded = qs.get('embed') === '1' || (() => { try { return window.self !== window.top; } catch (_) { return true; } })();
const fxDisabled = qs.get('fxPack') === '0';
const reducedMotion = (() => {
  try { return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false; } catch (_) { return false; }
})();

const canvas = document.getElementById('pot-canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const plateEl = document.getElementById('pot-frame-plate');
const backBtn = document.getElementById('pot-back-btn');
const backLabelEl = document.getElementById('pot-back-label');
const soundBtn = document.getElementById('pot-sound-btn');
const saveBtn = document.getElementById('pot-save-btn');
const gustBtn = document.getElementById('pot-gust-btn');
const noteBtn = document.getElementById('pot-note-btn');
const regrowBtn = document.getElementById('pot-regrow-btn');
const windBadgeEl = document.getElementById('pot-wind-badge');
const toastEl = document.getElementById('pot-toast');
const treeSegBtns = [...document.querySelectorAll('#pot-tree-seg .pot-seg-btn')];
const moonSegBtns = [...document.querySelectorAll('#pot-moon-seg .pot-seg-btn')];

const noteModal = document.getElementById('pot-note-modal');
const noteInput = document.getElementById('pot-note-input');
const noteCancelBtn = document.getElementById('pot-note-cancel');
const noteOkBtn = document.getElementById('pot-note-ok');

if (isEmbedded && backLabelEl) backLabelEl.textContent = '收好画框';

// ── 确定性伪随机 ─────────────────────────────────────────────────────────────
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ── 轻量离线 Web Audio 合成：柔和冬风白噪低通 + 玻璃风铃泛音 ──────────────────
class PotSound {
  constructor() {
    this.enabled = true;
    this.ac = null;
    this.noiseBuf = null;
    this.lastChimeAt = 0;
    this.lastGustAt = 0;
  }
  ensure() {
    if (!this.enabled) return null;
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ac = new AC();
      const sr = this.ac.sampleRate;
      const buf = this.ac.createBuffer(1, sr * 2, sr);
      const d = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < d.length; i++) {
        prev = prev * 0.94 + (Math.random() * 2 - 1) * 0.16;
        d[i] = prev;
      }
      this.noiseBuf = buf;
    }
    if (this.ac.state === 'suspended') {
      try { this.ac.resume(); } catch (_) {}
    }
    return this.ac;
  }
  playChime(baseHz = 659.25, vol = 0.055) {
    const nowMs = performance.now();
    if (nowMs - this.lastChimeAt < 180) return;
    this.lastChimeAt = nowMs;
    const ac = this.ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const freqs = [baseHz, baseHz * 1.498, baseHz * 2.0];
    freqs.forEach((f, idx) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const amp = vol / (idx + 1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95 + idx * 0.22);
      osc.connect(g).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 1.35);
    });
  }
  playWindGust(durSec = 1.15, gainPeak = 0.07) {
    const nowMs = performance.now();
    if (nowMs - this.lastGustAt < 480) return;
    this.lastGustAt = nowMs;
    const ac = this.ensure();
    if (!ac || !this.noiseBuf) return;
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ac.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(340, t);
    filt.frequency.exponentialRampToValueAtTime(680, t + durSec * 0.45);
    filt.frequency.exponentialRampToValueAtTime(280, t + durSec);
    filt.Q.value = 1.3;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + durSec * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + durSec);
    src.connect(filt).connect(g).connect(ac.destination);
    src.start(t);
    src.stop(t + durSec + 0.05);
  }
}
const sound = new PotSound();

// ── 三套月相与克制纸艺配色 ────────────────────────────────────────────────────
const MOON_THEMES = [
  {
    name: '弦月暖金',
    skyTop: '#233148',
    skyMid: '#2e3e58',
    skyBot: '#394c68',
    moonPhase: 'crescent',
    moonColor: '#f6e7c4',
    moonGlow: 'rgba(246, 231, 196, 0.24)',
    snowPalette: ['#fbf8f1', '#eef3f8', '#f4e8cd', '#dce7f4'],
    branchColor: 'rgba(180, 165, 146, 0.36)',
    starColor: '#f7ead0',
    chimeHz: 587.33,
  },
  {
    name: '满月银白',
    skyTop: '#1d2b44',
    skyMid: '#293c5c',
    skyBot: '#364d72',
    moonPhase: 'full',
    moonColor: '#f4f6fa',
    moonGlow: 'rgba(222, 236, 252, 0.28)',
    snowPalette: ['#ffffff', '#eaf3fc', '#d5e6f8', '#f5f2ea'],
    branchColor: 'rgba(186, 198, 214, 0.36)',
    starColor: '#eef5ff',
    chimeHz: 659.25,
  },
  {
    name: '极光新月',
    skyTop: '#192b3b',
    skyMid: '#213d4d',
    skyBot: '#2d4d5a',
    moonPhase: 'slim',
    moonColor: '#e8f1e6',
    moonGlow: 'rgba(164, 214, 206, 0.24)',
    snowPalette: ['#f8fbf9', '#e2f1ef', '#f2e8d2', '#cbe3e6'],
    branchColor: 'rgba(164, 190, 184, 0.35)',
    starColor: '#dff2ec',
    chimeHz: 783.99,
  },
];

// ── 四态雪树骨架定义（相对内框归一化坐标 0..1，盆口中心位于 (0.28, 0.78)）────────
const TREE_PRESETS = [
  {
    name: '霜枝冷杉',
    branches: [
      { p0: [0.28, 0.78], p1: [0.29, 0.62], p2: [0.38, 0.45], p3: [0.49, 0.23], w: 3.6, spread: 0.048 },
      { p0: [0.33, 0.61], p1: [0.46, 0.56], p2: [0.59, 0.49], p3: [0.74, 0.43], w: 2.5, spread: 0.042 },
      { p0: [0.35, 0.52], p1: [0.25, 0.46], p2: [0.19, 0.36], p3: [0.14, 0.24], w: 2.2, spread: 0.040 },
      { p0: [0.42, 0.40], p1: [0.53, 0.35], p2: [0.65, 0.30], p3: [0.78, 0.25], w: 2.0, spread: 0.038 },
      { p0: [0.44, 0.32], p1: [0.37, 0.25], p2: [0.32, 0.17], p3: [0.27, 0.07], w: 1.8, spread: 0.036 },
      { p0: [0.49, 0.23], p1: [0.53, 0.15], p2: [0.58, 0.08], p3: [0.64, -0.02], w: 1.6, spread: 0.036 },
      { p0: [0.57, 0.50], p1: [0.65, 0.55], p2: [0.73, 0.53], p3: [0.84, 0.50], w: 1.3, spread: 0.030 },
      { p0: [0.60, 0.31], p1: [0.69, 0.24], p2: [0.75, 0.16], p3: [0.85, 0.10], w: 1.2, spread: 0.030 },
    ],
    starTip: null,
  },
  {
    name: '初芽雪苗',
    branches: [
      { p0: [0.28, 0.78], p1: [0.29, 0.66], p2: [0.34, 0.54], p3: [0.41, 0.38], w: 2.8, spread: 0.026 },
      { p0: [0.32, 0.62], p1: [0.39, 0.58], p2: [0.47, 0.53], p3: [0.56, 0.48], w: 1.8, spread: 0.024 },
      { p0: [0.34, 0.54], p1: [0.27, 0.49], p2: [0.23, 0.43], p3: [0.20, 0.35], w: 1.7, spread: 0.024 },
      { p0: [0.38, 0.46], p1: [0.45, 0.40], p2: [0.52, 0.34], p3: [0.60, 0.28], w: 1.5, spread: 0.022 },
      { p0: [0.41, 0.38], p1: [0.42, 0.30], p2: [0.45, 0.22], p3: [0.48, 0.14], w: 1.3, spread: 0.022 },
    ],
    starTip: null,
  },
  {
    name: '星雪圣诞树',
    branches: [
      { p0: [0.28, 0.78], p1: [0.31, 0.60], p2: [0.36, 0.40], p3: [0.40, 0.14], w: 3.4, spread: 0.032 },
      // 塔状四层雪枝
      { p0: [0.32, 0.63], p1: [0.22, 0.65], p2: [0.16, 0.66], p3: [0.12, 0.66], w: 2.0, spread: 0.034 },
      { p0: [0.32, 0.63], p1: [0.44, 0.65], p2: [0.56, 0.65], p3: [0.68, 0.63], w: 2.2, spread: 0.038 },
      { p0: [0.35, 0.49], p1: [0.25, 0.51], p2: [0.20, 0.51], p3: [0.16, 0.50], w: 1.8, spread: 0.032 },
      { p0: [0.35, 0.49], p1: [0.45, 0.50], p2: [0.55, 0.50], p3: [0.63, 0.48], w: 1.9, spread: 0.034 },
      { p0: [0.37, 0.36], p1: [0.29, 0.38], p2: [0.25, 0.38], p3: [0.22, 0.37], w: 1.6, spread: 0.028 },
      { p0: [0.37, 0.36], p1: [0.45, 0.37], p2: [0.52, 0.37], p3: [0.58, 0.35], w: 1.6, spread: 0.028 },
      { p0: [0.39, 0.24], p1: [0.34, 0.26], p2: [0.30, 0.26], p3: [0.28, 0.25], w: 1.3, spread: 0.022 },
      { p0: [0.39, 0.24], p1: [0.44, 0.25], p2: [0.48, 0.25], p3: [0.52, 0.24], w: 1.3, spread: 0.022 },
    ],
    starTip: [0.40, 0.11],
  },
  {
    name: '弯月垂雪柳',
    branches: [
      { p0: [0.28, 0.78], p1: [0.28, 0.56], p2: [0.36, 0.30], p3: [0.52, 0.18], w: 3.4, spread: 0.030 },
      { p0: [0.39, 0.36], p1: [0.24, 0.26], p2: [0.16, 0.34], p3: [0.13, 0.54], w: 1.6, spread: 0.028 },
      { p0: [0.44, 0.26], p1: [0.34, 0.16], p2: [0.26, 0.24], p3: [0.23, 0.44], w: 1.5, spread: 0.026 },
      { p0: [0.52, 0.18], p1: [0.65, 0.14], p2: [0.74, 0.26], p3: [0.76, 0.48], w: 1.7, spread: 0.028 },
      { p0: [0.52, 0.18], p1: [0.72, 0.16], p2: [0.84, 0.28], p3: [0.86, 0.54], w: 1.5, spread: 0.028 },
      { p0: [0.47, 0.22], p1: [0.56, 0.10], p2: [0.66, 0.04], p3: [0.76, 0.02], w: 1.3, spread: 0.026 },
      { p0: [0.50, 0.20], p1: [0.60, 0.28], p2: [0.64, 0.42], p3: [0.62, 0.62], w: 1.4, spread: 0.026 },
    ],
    starTip: null,
  },
];

function evalCubic(b, u) {
  const t = Math.max(0, Math.min(1, u));
  const inv = 1 - t;
  return [
    inv * inv * inv * b.p0[0] + 3 * inv * inv * t * b.p1[0] + 3 * inv * t * t * b.p2[0] + t * t * t * b.p3[0],
    inv * inv * inv * b.p0[1] + 3 * inv * inv * t * b.p1[1] + 3 * inv * t * t * b.p2[1] + t * t * t * b.p3[1],
  ];
}

// ── 全局画布状态与粒子池 ─────────────────────────────────────────────────────
const isCompact = () => window.innerWidth <= 920 || window.innerHeight <= 520;
const TREE_CAP = isCompact() ? 780 : 1520;
const BREAKOUT_CAP = isCompact() ? 220 : 420;
const NOTE_CAP = isCompact() ? 220 : 420;

let cw = 800, ch = 560, dpr = 1;
let box = { x: 80, y: 50, w: 640, h: 410 };
let potHit = { x: 0, y: 0, r: 46 };
let moonHit = { x: 0, y: 0, r: 36 };
let staticBgCanvas = null;

let treeIdx = 0;
let moonIdx = 0;
let growT = 0; // 0..1 生长进度
let gustPower = 0; // 0..1.5 吹风强度
let gustDir = 1;
let morphCount = 0;
let gustCount = 0;
let noteText = '愿这盆冬夜的雪，替我落在你窗前。';
let noteMorphT = 0;
let noteSettled = false;

const treeParticles = [];
const breakoutParticles = [];
const settledRimSnow = [];
const noteParticles = [];
const bgStars = [];
const windRibbons = [];

const pointer = {
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  downAt: 0,
  downX: 0,
  downY: 0,
  moved: 0,
  longPressActive: false,
};

let toastTimer = 0;
function showToast(msg, ms = 2200) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('is-show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), ms);
}

// ── 离屏静态画框底图（暖羊皮纸 + 午夜蓝灰内框 + 弯月 + 立体赤陶花盆） ────────
function rebuildStaticBg() {
  if (!staticBgCanvas) staticBgCanvas = document.createElement('canvas');
  staticBgCanvas.width = Math.max(1, Math.round(cw * dpr));
  staticBgCanvas.height = Math.max(1, Math.round(ch * dpr));
  const s = staticBgCanvas.getContext('2d');
  s.setTransform(dpr, 0, 0, dpr, 0, 0);

  const th = MOON_THEMES[moonIdx];
  // 1) 暖羊皮纸底色 + 纸纹点噪 + 四角装帧暗铜折角
  const pg = s.createLinearGradient(0, 0, 0, ch);
  pg.addColorStop(0, '#f5ecdc');
  pg.addColorStop(1, '#e7d8be');
  s.fillStyle = pg;
  s.fillRect(0, 0, cw, ch);

  const rng = makeRng(20261224 + moonIdx * 31);
  s.fillStyle = 'rgba(130, 102, 70, 0.045)';
  for (let i = 0; i < 360; i++) {
    s.fillRect(rng() * cw, rng() * ch, 1 + rng() * 1.6, 1 + rng() * 1.2);
  }

  // 外框细双线
  s.strokeStyle = 'rgba(116, 86, 54, 0.28)';
  s.lineWidth = 1;
  s.strokeRect(11, 11, cw - 22, ch - 22);

  // 2) 居中深邃午夜蓝灰内框（四边留宽裕破框走廊，底部多留空间给落款成字）
  const padX = Math.max(44, cw * 0.105);
  const padTop = Math.max(30, ch * 0.085);
  const padBot = Math.max(58, ch * 0.165);
  box = {
    x: Math.round(padX),
    y: Math.round(padTop),
    w: Math.round(cw - padX * 2),
    h: Math.round(ch - padTop - padBot),
  };

  // 内框外浅阴影 + 手工白边装裱
  s.save();
  s.shadowColor = 'rgba(32, 22, 14, 0.28)';
  s.shadowBlur = 18;
  s.shadowOffsetY = 6;
  const sg = s.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  sg.addColorStop(0, th.skyTop);
  sg.addColorStop(0.55, th.skyMid);
  sg.addColorStop(1, th.skyBot);
  s.fillStyle = sg;
  s.fillRect(box.x, box.y, box.w, box.h);
  s.restore();

  // 极光新月模式下画一缕极克制低饱和极光软带
  if (moonIdx === 2) {
    const ag = s.createLinearGradient(box.x + box.w * 0.15, box.y + box.h * 0.08, box.x + box.w * 0.85, box.y + box.h * 0.42);
    ag.addColorStop(0, 'rgba(130, 195, 186, 0.0)');
    ag.addColorStop(0.5, 'rgba(136, 204, 194, 0.14)');
    ag.addColorStop(1, 'rgba(130, 195, 186, 0.0)');
    s.fillStyle = ag;
    s.beginPath();
    s.moveTo(box.x, box.y + box.h * 0.34);
    s.bezierCurveTo(box.x + box.w * 0.32, box.y + box.h * 0.08, box.x + box.w * 0.65, box.y + box.h * 0.38, box.x + box.w, box.y + box.h * 0.16);
    s.lineTo(box.x + box.w, box.y + box.h * 0.45);
    s.lineTo(box.x, box.y + box.h * 0.52);
    s.closePath();
    s.fill();
  }

  // 内框复古细金边
  s.strokeStyle = 'rgba(232, 212, 174, 0.42)';
  s.lineWidth = 1.25;
  s.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);

  // 底部微雪坡影
  const snowHillG = s.createLinearGradient(box.x, box.y + box.h * 0.80, box.x, box.y + box.h);
  snowHillG.addColorStop(0, 'rgba(232, 238, 246, 0.0)');
  snowHillG.addColorStop(1, 'rgba(222, 230, 242, 0.16)');
  s.fillStyle = snowHillG;
  s.fillRect(box.x, box.y + box.h * 0.80, box.w, box.h * 0.20);

  // 3) 右上角可点击手工弯月
  const mx = box.x + box.w * 0.83;
  const my = box.y + box.h * 0.19;
  const mr = Math.max(14, Math.min(26, Math.min(box.w, box.h) * 0.068));
  moonHit = { x: mx, y: my, r: mr + 16 };

  const mg = s.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 3.1);
  mg.addColorStop(0, th.moonGlow);
  mg.addColorStop(1, 'rgba(0,0,0,0)');
  s.fillStyle = mg;
  s.beginPath();
  s.arc(mx, my, mr * 3.1, 0, Math.PI * 2);
  s.fill();

  s.save();
  s.fillStyle = th.moonColor;
  s.beginPath();
  s.arc(mx, my, mr, 0, Math.PI * 2);
  s.fill();
  if (th.moonPhase !== 'full') {
    const offset = th.moonPhase === 'slim' ? mr * 0.34 : mr * 0.48;
    s.fillStyle = th.skyTop;
    s.beginPath();
    s.arc(mx - offset, my - mr * 0.16, mr * 0.92, 0, Math.PI * 2);
    s.fill();
  }
  s.restore();

  // 4) 左下角复古手工赤陶花盆（高度受内框约束，确保矮横屏盆底稳落框内不碰落款字）
  const px = box.x + box.w * 0.28;
  const py = box.y + box.h * 0.78;
  const ph = Math.max(26, Math.min(62, box.h * 0.195, box.w * 0.095));
  const pw = ph / 0.74;
  potHit = { x: px, y: py + ph * 0.46, r: Math.max(36, pw * 0.74) };

  // 盆底接触暖影
  s.fillStyle = 'rgba(10, 14, 24, 0.38)';
  s.beginPath();
  s.ellipse(px, py + ph + 3, pw * 0.48, ph * 0.14, 0, 0, Math.PI * 2);
  s.fill();

  // 盆身梯形（带陶土暖斜光）
  const bodyG = s.createLinearGradient(px - pw * 0.46, py, px + pw * 0.46, py);
  bodyG.addColorStop(0, '#783c26');
  bodyG.addColorStop(0.36, '#b86442');
  bodyG.addColorStop(0.76, '#9c4e32');
  bodyG.addColorStop(1, '#5e2c1b');
  s.fillStyle = bodyG;
  s.beginPath();
  s.moveTo(px - pw * 0.45, py + ph * 0.14);
  s.lineTo(px + pw * 0.45, py + ph * 0.14);
  s.lineTo(px + pw * 0.32, py + ph);
  s.lineTo(px - pw * 0.32, py + ph);
  s.closePath();
  s.fill();

  // 盆身手工刻纹细线
  s.strokeStyle = 'rgba(246, 224, 196, 0.24)';
  s.lineWidth = 1;
  s.beginPath();
  s.moveTo(px - pw * 0.39, py + ph * 0.48);
  s.lineTo(px + pw * 0.39, py + ph * 0.48);
  s.stroke();

  // 盆口厚边沿 + 盆口雪丘
  const rimG = s.createLinearGradient(px - pw * 0.52, py, px + pw * 0.52, py);
  rimG.addColorStop(0, '#88462c');
  rimG.addColorStop(0.35, '#cc7752');
  rimG.addColorStop(1, '#68311e');
  s.fillStyle = rimG;
  s.beginPath();
  s.roundRect(px - pw * 0.52, py - ph * 0.04, pw * 1.04, ph * 0.22, 3);
  s.fill();

  // 盆口微雪积垫
  s.fillStyle = '#efeae0';
  s.beginPath();
  s.ellipse(px, py - ph * 0.03, pw * 0.42, ph * 0.09, 0, Math.PI, Math.PI * 2);
  s.fill();

  // 背景星点初始化
  bgStars.length = 0;
  for (let i = 0; i < 42; i++) {
    bgStars.push({
      x: box.x + 12 + rng() * (box.w - 24),
      y: box.y + 10 + rng() * (box.h * 0.72),
      r: 0.7 + rng() * 1.35,
      ph: rng() * Math.PI * 2,
      sp: 1.1 + rng() * 1.8,
    });
  }
}

// ── 按当前树型为所有树冠粒子分配目标坐标（支持丝滑 Morphing） ─────────────────
function assignTreeTargets(presetIdx, { respawnFromPot = false } = {}) {
  const preset = TREE_PRESETS[presetIdx] || TREE_PRESETS[0];
  const th = MOON_THEMES[moonIdx];
  const rng = makeRng(1965 + presetIdx * 97);
  const potX = box.x + box.w * 0.28;
  const potY = box.y + box.h * 0.77;
  const brs = preset.branches;

  for (let i = 0; i < TREE_CAP; i++) {
    let tx, ty, isStar = false;
    if (preset.starTip && i < 55) {
      // 圣诞树顶八芒星簇
      const ang = (i / 55) * Math.PI * 2;
      const ray = (i % 2 === 0 ? 0.034 : 0.015) * (0.4 + rng() * 0.7);
      tx = box.x + (preset.starTip[0] + Math.cos(ang) * ray * 0.85) * box.w;
      ty = box.y + (preset.starTip[1] + Math.sin(ang) * ray * 1.15) * box.h;
      isStar = true;
    } else {
      const b = brs[Math.floor(rng() * brs.length)];
      const u = Math.pow(rng(), 0.78);
      const [nx, ny] = evalCubic(b, u);
      const spread = b.spread * (0.55 + u * 0.95);
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * spread;
      tx = box.x + (nx + Math.cos(ang) * rad) * box.w;
      ty = box.y + (ny + Math.sin(ang) * rad * 0.88) * box.h;
    }

    const col = isStar ? '#f7dfa2' : th.snowPalette[Math.floor(rng() * th.snowPalette.length)];
    const r = isStar ? (1.3 + rng() * 1.8) : (0.95 + rng() * 2.05);
    const delay = (1 - Math.max(0, Math.min(1, (ty - box.y) / Math.max(1, box.h)))) * 0.58;

    if (!treeParticles[i]) {
      treeParticles[i] = {
        x: potX + (rng() - 0.5) * 26,
        y: potY + (rng() - 0.5) * 8,
        vx: (rng() - 0.5) * 40,
        vy: -30 - rng() * 80,
        tx, ty, r, col, isStar,
        delay,
        ph: rng() * Math.PI * 2,
        sway: 1.2 + rng() * 2.2,
        alpha: 0.62 + rng() * 0.36,
      };
    } else {
      const p = treeParticles[i];
      p.tx = tx;
      p.ty = ty;
      p.col = col;
      p.isStar = isStar;
      p.r = r;
      p.delay = delay;
      if (respawnFromPot) {
        p.x = potX + (rng() - 0.5) * 28;
        p.y = potY + (rng() - 0.5) * 8;
        p.vx = (rng() - 0.5) * 55;
        p.vy = -45 - rng() * 95;
      } else {
        // 变形瞬间赋予柔和向外脉冲，增强迁徙律动
        p.vx += (rng() - 0.5) * 95;
        p.vy -= 25 + rng() * 55;
      }
    }
  }
}

// ── 破框游离雪粒初始化（越过蓝框四边飘到羊皮纸外框） ─────────────────────────
function initBreakoutParticles() {
  const rng = makeRng(8842);
  const th = MOON_THEMES[moonIdx];
  breakoutParticles.length = 0;
  for (let i = 0; i < BREAKOUT_CAP; i++) {
    breakoutParticles.push(spawnBreakoutParticle(rng, th, true));
  }
}

function spawnBreakoutParticle(rng, th, scatterInitial = false) {
  const preset = TREE_PRESETS[treeIdx];
  const b = preset.branches[Math.floor(rng() * preset.branches.length)];
  const [nx, ny] = evalCubic(b, 0.55 + rng() * 0.45);
  const sx = box.x + nx * box.w;
  const sy = box.y + ny * box.h;
  const x = scatterInitial ? (rng() * cw) : sx;
  const y = scatterInitial ? (rng() * ch) : sy;
  const angle = -Math.PI * 0.78 + rng() * Math.PI * 0.95;
  const spd = 16 + rng() * 34;
  return {
    x, y,
    vx: Math.cos(angle) * spd + (rng() - 0.35) * 18,
    vy: Math.sin(angle) * spd - 8,
    r: 1.0 + rng() * 2.1,
    life: scatterInitial ? rng() * 4.5 : 0,
    maxLife: 3.4 + rng() * 3.8,
    col: th.snowPalette[Math.floor(rng() * th.snowPalette.length)],
    ph: rng() * Math.PI * 2,
  };
}

// ── 纸边赠言微雪成字采样（严格 await document.fonts.ready + DPR 采样） ────────
async function rebuildNoteParticles(text, { replay = true } = {}) {
  noteText = (text || '').trim() || '愿这盆冬夜的雪，替我落在你窗前。';
  noteMorphT = replay ? 0 : 1;
  noteSettled = !replay;
  try { await document.fonts.ready; } catch (_) {}

  const off = document.createElement('canvas');
  const nw = Math.max(240, Math.round(box.w));
  const nh = Math.max(44, Math.round(ch - (box.y + box.h) - 10));
  const sampleDpr = Math.min(window.devicePixelRatio || 1, 2);
  off.width = Math.round(nw * sampleDpr);
  off.height = Math.round(nh * sampleDpr);
  const octx = off.getContext('2d');
  octx.setTransform(sampleDpr, 0, 0, sampleDpr, 0, 0);

  const fontSize = Math.max(13, Math.min(20, Math.floor(nw / Math.max(12, noteText.length * 1.15))));
  octx.font = `500 ${fontSize}px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif`;
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.fillStyle = '#000';
  octx.fillText(noteText, nw * 0.5, nh * 0.52);

  const img = octx.getImageData(0, 0, off.width, off.height).data;
  const pts = [];
  const step = Math.max(2, Math.round(2.4 * sampleDpr));
  for (let py = 0; py < off.height; py += step) {
    for (let px = 0; px < off.width; px += step) {
      if (img[(py * off.width + px) * 4 + 3] > 95) {
        pts.push([box.x + px / sampleDpr, box.y + box.h + 6 + py / sampleDpr]);
      }
    }
  }

  // 均匀采样限流至 NOTE_CAP
  const rng = makeRng(noteText.length * 131 + 7);
  noteParticles.length = 0;
  const stride = Math.max(1, pts.length / NOTE_CAP);
  for (let k = 0; k < Math.min(NOTE_CAP, pts.length); k++) {
    const [tx, ty] = pts[Math.min(pts.length - 1, Math.floor(k * stride))];
    noteParticles.push({
      x: tx + (rng() - 0.5) * 90,
      y: ty - 26 - rng() * 54,
      tx, ty,
      r: 0.9 + rng() * 1.1,
      delay: rng() * 0.35,
    });
  }
}

// ── 切换树型 / 月相 / 吹雪风 ──────────────────────────────────────────────────
function setTreePreset(idx, { respawnFromPot = false, silent = false } = {}) {
  treeIdx = ((idx % TREE_PRESETS.length) + TREE_PRESETS.length) % TREE_PRESETS.length;
  treeSegBtns.forEach((b, i) => b.classList.toggle('is-active', i === treeIdx));
  if (respawnFromPot) growT = 0;
  morphCount += 1;
  assignTreeTargets(treeIdx, { respawnFromPot });
  if (!silent) {
    sound.playChime(523.25 + treeIdx * 74, 0.05);
    showToast(`雪树已化作「${TREE_PRESETS[treeIdx].name}」`);
  }
}

function setMoonTheme(idx, { silent = false } = {}) {
  moonIdx = ((idx % MOON_THEMES.length) + MOON_THEMES.length) % MOON_THEMES.length;
  moonSegBtns.forEach((b, i) => b.classList.toggle('is-active', i === moonIdx));
  rebuildStaticBg();
  // 更新粒子色温，不打断位置
  const th = MOON_THEMES[moonIdx];
  const rng = makeRng(51 + moonIdx * 17);
  for (const p of treeParticles) {
    if (!p.isStar) p.col = th.snowPalette[Math.floor(rng() * th.snowPalette.length)];
  }
  for (const bp of breakoutParticles) {
    bp.col = th.snowPalette[Math.floor(rng() * th.snowPalette.length)];
  }
  if (!silent) {
    sound.playChime(th.chimeHz, 0.055);
    showToast(`月相切至「${th.name}」`);
  }
}

function triggerWindGust(strength = 1.25, dir = 1) {
  gustPower = Math.max(gustPower, strength);
  gustDir = dir || 1;
  gustCount += 1;
  sound.playWindGust(1.25, 0.068);
  sound.playChime(MOON_THEMES[moonIdx].chimeHz * 1.25, 0.036);

  // 给 55% 树冠雪粒注入吹散冲量，形成壮观的破框飘雪
  for (let i = 0; i < treeParticles.length; i++) {
    if (Math.random() < 0.56) {
      const p = treeParticles[i];
      p.vx += (95 + Math.random() * 190) * gustDir;
      p.vy += -55 + (Math.random() - 0.5) * 95;
    }
  }
  // 额外生成 3 条淡金冬风丝带
  for (let k = 0; k < 3; k++) {
    windRibbons.push({
      x: box.x + (gustDir > 0 ? 0.05 : 0.95) * box.w,
      y: box.y + (0.22 + k * 0.22 + Math.random() * 0.1) * box.h,
      dir: gustDir,
      life: 0,
      maxLife: 0.95 + Math.random() * 0.35,
    });
  }
  // 纸框下沿自然积累轻雪粒（上限 140，保持克制清雅）
  const th = MOON_THEMES[moonIdx];
  for (let j = 0; j < 14; j++) {
    if (settledRimSnow.length >= 140) settledRimSnow.shift();
    settledRimSnow.push({
      x: 18 + Math.random() * (cw - 36),
      y: ch - 13 - Math.random() * 4.5,
      r: 1.2 + Math.random() * 2.1,
      col: th.snowPalette[Math.floor(Math.random() * th.snowPalette.length)],
      alpha: 0.55 + Math.random() * 0.35,
    });
  }
}

// ── 高清 2× 绘本明信片导出（含邮戳 + 落款） ───────────────────────────────────
function exportPostcardPng() {
  const out = document.createElement('canvas');
  const scale = 2;
  out.width = Math.round(cw * scale);
  out.height = Math.round(ch * scale);
  const o = out.getContext('2d');
  o.drawImage(canvas, 0, 0, out.width, out.height);

  // 右下角补一枚精致复古朱砂日期邮戳
  o.save();
  o.scale(scale, scale);
  const sx = cw - 52;
  const sy = ch - 34;
  o.strokeStyle = 'rgba(138, 46, 54, 0.58)';
  o.lineWidth = 1.2;
  o.beginPath();
  o.arc(sx, sy, 20, 0, Math.PI * 2);
  o.stroke();
  o.beginPath();
  o.arc(sx, sy, 16.5, 0, Math.PI * 2);
  o.stroke();
  o.fillStyle = 'rgba(138, 46, 54, 0.72)';
  o.font = '600 8px "Songti SC", Georgia, serif';
  o.textAlign = 'center';
  o.textBaseline = 'middle';
  o.fillText('圣诞书', sx, sy - 4);
  o.font = '500 7px Georgia, serif';
  o.fillText('1965 · SNOW', sx, sy + 5);
  o.restore();

  try {
    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `snow-pot-${TREE_PRESETS[treeIdx].name}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('已保存高清《雪夜花盆》纸艺明信片');
  } catch (_) {
    showToast('明信片已渲染就绪');
  }
}

// ── 尺寸自适配 ───────────────────────────────────────────────────────────────
function resize() {
  const r = plateEl.getBoundingClientRect();
  cw = Math.max(300, Math.round(r.width || 640));
  ch = Math.max(220, Math.round(r.height || 440));
  dpr = Math.min(window.devicePixelRatio || 1, isCompact() ? 1.75 : 2);
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  rebuildStaticBg();
  assignTreeTargets(treeIdx, { respawnFromPot: treeParticles.length === 0 });
  if (breakoutParticles.length === 0) initBreakoutParticles();
  rebuildNoteParticles(noteText, { replay: false });
}

// ── 指针与触屏交互（划雪塑枝 / 点花盆 / 点弯月 / 长按吹雪） ────────────────────
function getCanvasXY(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}

canvas.addEventListener('pointerdown', (ev) => {
  const pt = getCanvasXY(ev);
  pointer.active = true;
  pointer.x = pt.x;
  pointer.y = pt.y;
  pointer.downX = pt.x;
  pointer.downY = pt.y;
  pointer.vx = 0;
  pointer.vy = 0;
  pointer.moved = 0;
  pointer.downAt = performance.now();
  pointer.longPressActive = false;
  try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
});

canvas.addEventListener('pointermove', (ev) => {
  const pt = getCanvasXY(ev);
  const dx = pt.x - pointer.x;
  const dy = pt.y - pointer.y;
  pointer.vx = dx * 28;
  pointer.vy = dy * 28;
  pointer.x = pt.x;
  pointer.y = pt.y;
  if (pointer.active) {
    pointer.moved += Math.hypot(dx, dy);
  }
});

function endPointer(ev) {
  if (!pointer.active) return;
  const dur = performance.now() - pointer.downAt;
  const moved = pointer.moved;
  const px = pointer.x;
  const py = pointer.y;
  pointer.active = false;
  if (pointer.longPressActive) {
    pointer.longPressActive = false;
    windBadgeEl?.classList.remove('is-show');
    return;
  }
  if (moved < 14 && dur < 360) {
    // 点赤陶花盆 → 切换下一雪树构型
    if (Math.hypot(px - potHit.x, py - potHit.y) <= potHit.r) {
      setTreePreset(treeIdx + 1);
      return;
    }
    // 点右上弯月 → 切换月相色温
    if (Math.hypot(px - moonHit.x, py - moonHit.y) <= moonHit.r) {
      setMoonTheme(moonIdx + 1);
      return;
    }
    // 点其他位置：产生一次局部轻拂雪脉冲
    for (let i = 0; i < treeParticles.length; i++) {
      const p = treeParticles[i];
      const dx = p.x - px;
      const dy = p.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < 7800 && d2 > 1) {
        const inv = 1 / Math.sqrt(d2);
        const f = (1 - Math.sqrt(d2) / 88) * 145;
        p.vx += dx * inv * f;
        p.vy += dy * inv * f - 24;
      }
    }
    sound.playChime(MOON_THEMES[moonIdx].chimeHz * 1.12, 0.032);
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// ── 主渲染与物理循环 ─────────────────────────────────────────────────────────
let lastTs = performance.now();
let elapsed = 0;
let rafId = 0;
let paused = false;

function step(now) {
  rafId = requestAnimationFrame(step);
  if (paused || document.hidden) { lastTs = now; return; }
  const dt = Math.min(0.045, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;
  elapsed += dt;

  // 长按 > 360ms 且移动不大 → 持续吹出柔和冬风
  if (pointer.active && !pointer.longPressActive && pointer.moved < 24 && (now - pointer.downAt) > 360) {
    pointer.longPressActive = true;
    windBadgeEl?.classList.add('is-show');
    triggerWindGust(1.35, pointer.x < cw * 0.5 ? 1 : -1);
  }
  if (pointer.longPressActive) {
    gustPower = Math.max(gustPower, 0.72);
  }

  // 生长与衰减推进
  growT = Math.min(1, growT + dt * (reducedMotion ? 2.5 : 0.48));
  gustPower = Math.max(0, gustPower - dt * 0.78);
  if (noteMorphT < 1) {
    noteMorphT = Math.min(1, noteMorphT + dt * (reducedMotion ? 3.0 : 0.85));
    if (noteMorphT >= 1) noteSettled = true;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (staticBgCanvas) ctx.drawImage(staticBgCanvas, 0, 0, cw, ch);

  const th = MOON_THEMES[moonIdx];
  const preset = TREE_PRESETS[treeIdx];

  // 1) 内框夜空微闪烁星点
  ctx.fillStyle = th.starColor;
  for (let i = 0; i < bgStars.length; i++) {
    const s = bgStars[i];
    ctx.globalAlpha = 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(elapsed * s.sp + s.ph));
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) 极淡手绘树枝骨骼剪影（在雪粒背后隐约托底）
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.strokeStyle = th.branchColor;
  ctx.lineCap = 'round';
  for (let i = 0; i < preset.branches.length; i++) {
    const b = preset.branches[i];
    ctx.lineWidth = b.w * Math.min(1, growT * 1.4);
    ctx.beginPath();
    ctx.moveTo(box.x + b.p0[0] * box.w, box.y + b.p0[1] * box.h);
    ctx.bezierCurveTo(
      box.x + b.p1[0] * box.w, box.y + b.p1[1] * box.h,
      box.x + b.p2[0] * box.w, box.y + b.p2[1] * box.h,
      box.x + b.p3[0] * box.w, box.y + b.p3[1] * box.h
    );
    ctx.stroke();
  }
  ctx.restore();

  // 3) 树冠雪粒物理更新（阻尼归巢 + 指尖涡旋场 + 吹雪冲量 + 温和摇曳）
  const swayAmp = (reducedMotion ? 0.3 : 1.0) * (1.6 + gustPower * 6.5);
  const pActive = pointer.active && !pointer.longPressActive;
  const px = pointer.x, py = pointer.y;
  const pvx = Math.max(-320, Math.min(320, pointer.vx));
  const pvy = Math.max(-320, Math.min(320, pointer.vy));
  const springK = 6.2;
  const damp = Math.exp(-dt * 4.2);

  for (let i = 0; i < treeParticles.length; i++) {
    const p = treeParticles[i];
    if (growT < p.delay) continue;
    const localG = Math.min(1, (growT - p.delay) / 0.42);
    const goalX = p.tx + Math.sin(elapsed * p.sway + p.ph) * swayAmp + gustPower * 16 * gustDir;
    const goalY = p.ty + Math.cos(elapsed * (p.sway * 0.8) + p.ph) * (swayAmp * 0.45);

    p.vx += (goalX - p.x) * springK * dt;
    p.vy += (goalY - p.y) * springK * dt;

    if (pActive) {
      const dx = p.x - px;
      const dy = p.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < 8800 && d2 > 4) {
        const dist = Math.sqrt(d2);
        const w = (1 - dist / 94);
        // 切向轻涡流 + 跟随指尖速度牵引
        p.vx += (-dy / dist * 46 + pvx * 0.42) * w * dt * 8.5;
        p.vy += (dx / dist * 46 + pvy * 0.42) * w * dt * 8.5;
      }
    }
    if (gustPower > 0.05) {
      p.vx += Math.sin(elapsed * 5 + p.ph) * 28 * gustPower * dt + 64 * gustPower * gustDir * dt;
      p.vy += Math.cos(elapsed * 4 + p.ph) * 18 * gustPower * dt;
    }

    p.vx *= damp;
    p.vy *= damp;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    ctx.globalAlpha = p.alpha * localG;
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4) 破框飘散雪粒（持续越过蓝框四边飘到外层羊皮纸上）
  const rngStep = makeRng(Math.floor(elapsed * 60) + 17);
  for (let i = 0; i < breakoutParticles.length; i++) {
    const bp = breakoutParticles[i];
    bp.life += dt;
    bp.vx += (Math.sin(elapsed * 1.4 + bp.ph) * 12 + gustPower * 95 * gustDir) * dt;
    bp.vy += (11 + Math.cos(elapsed * 1.1 + bp.ph) * 6) * dt;
    bp.x += bp.vx * dt;
    bp.y += bp.vy * dt;
    if (bp.life >= bp.maxLife || bp.x < -12 || bp.x > cw + 12 || bp.y < -12 || bp.y > ch + 12) {
      breakoutParticles[i] = spawnBreakoutParticle(rngStep, th, false);
      continue;
    }
    const fadeIn = Math.min(1, bp.life / 0.55);
    const fadeOut = Math.min(1, (bp.maxLife - bp.life) / 0.9);
    const outsideBox = bp.x < box.x || bp.x > box.x + box.w || bp.y < box.y || bp.y > box.y + box.h;
    // 在浅色羊皮纸外框用柔和雪蓝灰提升辨识度，在深蓝内框用暖雪白
    ctx.fillStyle = outsideBox ? '#6c7c92' : bp.col;
    ctx.globalAlpha = (outsideBox ? 0.58 : 0.84) * fadeIn * fadeOut;
    ctx.beginPath();
    ctx.arc(bp.x, bp.y, bp.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5) 纸框下沿沉积的轻雪边点
  for (let i = 0; i < settledRimSnow.length; i++) {
    const s = settledRimSnow[i];
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = '#8b99ab';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6) 冬风丝带弧线（克制淡金细线）
  for (let i = windRibbons.length - 1; i >= 0; i--) {
    const wr = windRibbons[i];
    wr.life += dt;
    if (wr.life >= wr.maxLife) { windRibbons.splice(i, 1); continue; }
    const u = wr.life / wr.maxLife;
    const x0 = wr.x + wr.dir * u * box.w * 0.85;
    const x1 = x0 + wr.dir * 86;
    ctx.globalAlpha = Math.sin(u * Math.PI) * 0.42;
    ctx.strokeStyle = '#efe2c6';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x0, wr.y);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, wr.y - 14 * Math.sin(u * Math.PI * 2), x1, wr.y + 4);
    ctx.stroke();
  }

  // 7) 底部羊皮纸寄语落款（微雪聚字 + 汇聚后平滑交叉淡入清晰墨迹文本）
  const noteY = box.y + box.h + (ch - (box.y + box.h)) * 0.52;
  const noteFontSize = Math.max(13, Math.min(20, Math.floor(box.w / Math.max(12, noteText.length * 1.15))));
  if (noteMorphT < 0.96 && !fxDisabled) {
    ctx.fillStyle = '#4e3b29';
    for (let i = 0; i < noteParticles.length; i++) {
      const np = noteParticles[i];
      const u = Math.max(0, Math.min(1, (noteMorphT - np.delay) / 0.65));
      const ease = 1 - Math.pow(1 - u, 3);
      const nx = np.x + (np.tx - np.x) * ease;
      const ny = np.y + (np.ty - np.y) * ease;
      ctx.globalAlpha = (1 - Math.max(0, (noteMorphT - 0.68) / 0.28)) * 0.72 * Math.min(1, u * 2.2);
      ctx.beginPath();
      ctx.arc(nx, ny, np.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const textAlpha = fxDisabled ? 0.88 : Math.max(0, Math.min(0.88, (noteMorphT - 0.52) / 0.42));
  if (textAlpha > 0.01) {
    ctx.globalAlpha = textAlpha;
    ctx.fillStyle = '#3a2a1c';
    ctx.font = `500 ${noteFontSize}px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(noteText, cw * 0.5, noteY);
  }
  ctx.globalAlpha = 1;
}

// ── 控件绑定 ─────────────────────────────────────────────────────────────────
treeSegBtns.forEach((b) => b.addEventListener('click', () => setTreePreset(Number(b.dataset.tree || 0))));
moonSegBtns.forEach((b) => b.addEventListener('click', () => setMoonTheme(Number(b.dataset.moon || 0))));
gustBtn?.addEventListener('click', () => triggerWindGust(1.35, Math.random() < 0.5 ? 1 : -1));
regrowBtn?.addEventListener('click', () => setTreePreset(treeIdx, { respawnFromPot: true }));
saveBtn?.addEventListener('click', exportPostcardPng);
soundBtn?.addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  soundBtn.textContent = sound.enabled ? '风声：开' : '风声：关';
  soundBtn.setAttribute('aria-pressed', String(sound.enabled));
});

function openNoteModal() {
  noteInput.value = noteText;
  noteModal.classList.add('is-open');
  noteModal.setAttribute('aria-hidden', 'false');
  setTimeout(() => noteInput.focus(), 40);
}
function closeNoteModal() {
  noteModal.classList.remove('is-open');
  noteModal.setAttribute('aria-hidden', 'true');
}
noteBtn?.addEventListener('click', openNoteModal);
noteCancelBtn?.addEventListener('click', closeNoteModal);
noteModal?.addEventListener('click', (e) => { if (e.target === noteModal) closeNoteModal(); });
noteOkBtn?.addEventListener('click', () => {
  closeNoteModal();
  rebuildNoteParticles(noteInput.value, { replay: true });
  sound.playChime(698.46, 0.048);
  showToast('微雪已为你落款成字');
});
noteInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') noteOkBtn?.click();
  else if (e.key === 'Escape') closeNoteModal();
});

backBtn?.addEventListener('click', () => {
  if (isEmbedded && window.parent) {
    try { window.parent.postMessage({ type: 'fsv:close-snow-pot' }, '*'); } catch (_) {}
  } else {
    window.location.href = '../index.html?play=free';
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (noteModal?.classList.contains('is-open')) {
      closeNoteModal();
    } else if (isEmbedded && window.parent) {
      try { window.parent.postMessage({ type: 'fsv:close-snow-pot' }, '*'); } catch (_) {}
    }
  }
});

window.addEventListener('message', (ev) => {
  if (ev?.data?.type === 'snowpot-visibility') {
    paused = !ev.data.visible;
    if (!paused) lastTs = performance.now();
  }
});

window.addEventListener('resize', resize);
resize();
rafId = requestAnimationFrame(step);

// ── 验收与外部控制接口 ───────────────────────────────────────────────────────
window.__snowPotApp = {
  setTreePreset,
  setMoonTheme,
  triggerWindGust,
  setNote: (txt) => rebuildNoteParticles(txt, { replay: true }),
  getState: () => ({
    treeIdx,
    treeName: TREE_PRESETS[treeIdx]?.name,
    moonIdx,
    moonName: MOON_THEMES[moonIdx]?.name,
    treeParticles: treeParticles.length,
    breakoutParticles: breakoutParticles.length,
    noteParticles: noteParticles.length,
    totalParticles: treeParticles.length + breakoutParticles.length + noteParticles.length,
    morphCount,
    gustCount,
    noteText,
    noteSettled,
    paused,
    cw, ch, dpr,
  }),
};
