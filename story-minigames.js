import { MEMORY_ARTIFACTS, KEY_CHOICES } from './story-immersion-data.js?v=20261217p';
import { LAST_PAGE_SCRIPT } from './story-data.js?v=20261217p';
import { attachPaperEdgeBurnHold } from './leibox-dust-burn.js?v=20261223r36';

/**
 * 《圣诞书 · 致一夜后的你》沉浸交互玩法套件（零额外大资源、全触屏友好、无失败惩罚）
 * 包含：
 * 1. 测绘仪测量小游戏（桥头 / 木屋 / 远山三点测绘，等高线逐段绘制，桥段永远差一截）
 * 2. 纸偶回忆漫步（操控小纸偶埃利亚斯沿雪径走向莉娜挂灯；第 4-5 年对岸只留浅色人形压痕）
 * 3. 音乐盒补音 & 织袜节奏 & 拆钟看纸齿轮
 * 4. 关键抉择二选一纸签弹窗（问 / 不问）与第 4 年烟花数错轻互动
 * 5. 最后一页兜底组装台（0-5 件记忆物件任选摆放 + 手写描摹名字 + 询问莉娜意愿 + 导出个性化藏书票 PNG）
 */

const MINI_ICONS = {
  wish_tag: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.2h5M6.5 6.4h7l.8 7.2c.1.9-.6 1.7-1.5 1.7H7.2c-.9 0-1.6-.8-1.5-1.7l.8-7.2Z"/><path d="M10 8.4v4.2M8.4 16.8h3.2"/></svg>',
  polaroid: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><rect x="3.5" y="3.5" width="13" height="13" rx="1.6"/><path d="M3.8 12.6h12.4M6.2 11.4l2.4-2.6 2.2 2 1.6-1.4 1.6 2"/><circle cx="7.4" cy="7.2" r="1"/></svg>',
  postcard: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="5" width="14" height="10" rx="1.5"/><path d="M3.5 5.8 10 10.6l6.5-4.8"/></svg>',
  pinecone: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.4c2.8 2.2 4.2 5 4.2 7.8 0 2.9-1.9 5.2-4.2 5.2s-4.2-2.3-4.2-5.2c0-2.8 1.4-5.6 4.2-7.8Z"/><path d="M7.2 8.8l5.6 3.2M12.8 8.8l-5.6 3.2"/></svg>',
  snowball_confetti: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M4 6.5l12 7M16 6.5l-12 7"/></svg>',
  sparkles: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.2 11.4 8.6 16.8 10l-5.4 1.4L10 16.8l-1.4-5.4L3.2 10l5.4-1.4L10 3.2Z"/></svg>',
  book: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 4.8C5.6 4.2 8 4.6 10 6c2-1.4 4.4-1.8 6.5-1.2v10.4c-2.1-.6-4.5-.2-6.5 1.1-2-1.3-4.4-1.7-6.5-1.1V4.8Z"/><path d="M10 6v10.3"/></svg>',
  scroll: '<svg class="fsv-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 4.5h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><path d="M7 8.2h6M7 11.2h6M7 14h3.5"/></svg>',
};

export function createStoryMinigames(engine, { onModalChange = null } = {}) {
  let activeModal = null;
  let activeCleanup = null;

  function ensureMinigameStyles() {
    if (document.getElementById('fsv-mg-r47-style')) return;
    const st = document.createElement('style');
    st.id = 'fsv-mg-r47-style';
    st.textContent = `
      .fsv-mini-modal {
        position: fixed;
        inset: 0;
        z-index: 172;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        background: rgba(10, 7, 5, 0.84);
      }
      .fsv-mini-card {
        position: relative;
        max-height: 92dvh;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 20px 22px 18px;
        font-family: var(--font-serif, "Songti SC", "Noto Serif SC", Georgia, serif);
      }
      .fsv-mg-grid2 {
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
        gap: 12px;
        align-items: stretch;
      }
      .fsv-mg-canvas-box {
        position: relative;
        border-radius: 5px;
        overflow: hidden;
        border: 1px solid rgba(214, 179, 126, 0.34);
        background: #17120e;
        box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.55);
      }
      .fsv-mg-canvas-box canvas {
        display: block;
        width: 100%;
        height: auto;
        touch-action: none;
      }
      .fsv-mg-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px 10px;
        margin-top: 10px;
      }
      .fsv-mg-btn-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
      }
      .fsv-mg-btn {
        min-height: 36px;
        padding: 6px 13px;
        border-radius: 3px;
        border: 1px solid rgba(214, 179, 126, 0.38);
        background: rgba(38, 27, 20, 0.92);
        color: #f3e6cf;
        font-family: inherit;
        font-size: 12.5px;
        letter-spacing: 0.06em;
        cursor: pointer;
        transition: background 0.16s ease, border-color 0.16s ease, transform 0.12s ease;
      }
      .fsv-mg-btn:hover {
        background: rgba(58, 40, 28, 0.96);
        border-color: rgba(235, 198, 138, 0.68);
      }
      .fsv-mg-btn:active { transform: translateY(1px); }
      .fsv-mg-btn.is-primary {
        border-color: rgba(234, 192, 126, 0.72);
        background: linear-gradient(180deg, #9b3536, #742123);
        color: #fff6e6;
        font-weight: 600;
      }
      .fsv-mg-btn.is-done {
        border-color: rgba(154, 196, 136, 0.56);
        background: rgba(34, 52, 36, 0.88);
        color: #dff2d6;
      }
      .fsv-mg-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .fsv-mg-slider-bar {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 10px;
        padding: 8px 12px;
        border-radius: 4px;
        background: rgba(28, 20, 14, 0.90);
        border: 1px solid rgba(214, 179, 126, 0.28);
      }
      .fsv-mg-slider-bar label {
        font-size: 12px;
        letter-spacing: 0.06em;
        color: #e4cfa8;
        white-space: nowrap;
      }
      .fsv-mg-range {
        flex: 1;
        accent-color: #c98f42;
        cursor: pointer;
        height: 22px;
      }
      .fsv-mg-log {
        margin: 10px 0 0;
        padding: 8px 11px;
        border-radius: 3px;
        border-left: 2.5px solid #c9964e;
        background: rgba(34, 24, 17, 0.72);
        font-size: 12.8px;
        line-height: 1.65;
        color: #efe2cb;
      }
      .fsv-mg-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 2px 8px;
        border-radius: 3px;
        border: 1px solid rgba(214, 179, 126, 0.36);
        background: rgba(26, 18, 13, 0.88);
        font-size: 11.5px;
        color: #e9d2a8;
      }
      @media (max-width: 640px) {
        .fsv-mg-grid2 { grid-template-columns: 1fr; }
      }
      @media (max-height: 460px) {
        .fsv-mini-modal { padding: 6px; }
        .fsv-mini-card { padding: 10px 14px 10px; max-height: 96dvh; }
        .fsv-mini-card h3 { font-size: 15.5px !important; margin: 2px 0 6px !important; }
        .fsv-mg-grid2 { grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 8px; }
        .fsv-mg-canvas-box canvas { max-height: 152px; width: auto; max-width: 100%; margin: 0 auto; }
        .fsv-mg-controls { margin-top: 6px; gap: 6px; }
        .fsv-mg-log { margin-top: 6px; padding: 5px 9px; font-size: 11.5px; line-height: 1.42; }
        .fsv-mg-slider-bar { margin-top: 6px; padding: 4px 9px; }
        .fsv-mg-btn { min-height: 30px; padding: 4px 9px; font-size: 11.5px; }
      }
    `;
    document.head.appendChild(st);
  }

  function playMiniSfx(kind, freq = 523.25) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window.__fsvMiniAudioCtx) window.__fsvMiniAudioCtx = new AC();
      const ctx = window.__fsvMiniAudioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;

      if (kind === 'music_note') {
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        over.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        over.frequency.setValueAtTime(freq * 2, now);
        g.gain.setValueAtTime(0.0008, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.85);
        const og = ctx.createGain();
        og.gain.value = 0.22;
        osc.connect(g);
        over.connect(og);
        og.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        over.start(now);
        osc.stop(now + 0.9);
        over.stop(now + 0.9);
      } else if (kind === 'screw' || kind === 'focus_lock') {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(kind === 'focus_lock' ? 1320 : 860, now);
        osc.frequency.exponentialRampToValueAtTime(kind === 'focus_lock' ? 1760 : 420, now + 0.075);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (kind === 'wood_open') {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(72, now + 0.16);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.20);
      } else if (kind === 'paper_gear' || kind === 'pen_tick') {
        const dur = kind === 'paper_gear' ? 0.13 : 0.09;
        const len = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = kind === 'paper_gear' ? 1450 : 2400;
        bp.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.065, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        src.start(now);
      } else if (kind === 'knit_stitch' || kind === 'lantern_on') {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const f0 = kind === 'lantern_on' ? 660 : 520;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(kind === 'lantern_on' ? 990 : 320, now + 0.12);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.07, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      }
    } catch (_) {}
  }

  function closeActive() {
    if (activeCleanup) {
      try { activeCleanup(); } catch (_) {}
      activeCleanup = null;
    }
    if (activeModal) {
      activeModal.remove();
      activeModal = null;
      onModalChange?.(false);
    }
  }

  function makeShell(title, kicker, bodyHtml, { maxW = 620, parchment = false } = {}) {
    ensureMinigameStyles();
    closeActive();
    const wrap = document.createElement('div');
    wrap.className = 'fsv-mini-modal';
    const cardBg = parchment
      ? "background:linear-gradient(165deg,rgba(246,238,222,0.96),rgba(234,221,196,0.97)),url('./assets/ui/paper_grain.webp') center/280px repeat;color:#2b1f15;border:1px solid #a88248;border-radius:4px;box-shadow:0 32px 84px rgba(0,0,0,0.74);"
      : 'background:linear-gradient(180deg,#251b14 0%,#17110d 100%);color:#f3eadb;border:1px solid rgba(214,179,126,0.44);outline:1px solid rgba(214,179,126,0.14);outline-offset:-5px;border-radius:5px;box-shadow:0 32px 84px rgba(0,0,0,0.78);';
    wrap.innerHTML = `
      <div class="fsv-mini-card" style="width:min(${maxW}px,95vw);${cardBg}">
        <button type="button" class="fsv-mini-x" aria-label="关闭" style="position:absolute;top:10px;right:12px;width:32px;height:32px;border:1px solid ${parchment ? 'rgba(138,98,48,0.28)' : 'rgba(214,179,126,0.26)'};border-radius:3px;background:transparent;color:inherit;opacity:0.82;font-size:19px;line-height:1;cursor:pointer;">×</button>
        <div style="font-size:11px;letter-spacing:0.20em;color:${parchment ? '#8a6230' : '#dfba7c'};">${kicker}</div>
        <h3 style="margin:4px 0 11px;font-size:19px;font-weight:600;letter-spacing:0.06em;">${title}</h3>
        <div class="fsv-mini-body">${bodyHtml}</div>
      </div>
    `;
    const onEsc = (e) => {
      if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeActive();
      }
    };
    window.addEventListener('keydown', onEsc, true);
    activeCleanup = () => window.removeEventListener('keydown', onEsc, true);
    wrap.querySelector('.fsv-mini-x').addEventListener('click', (e) => { e.stopPropagation(); closeActive(); });
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeActive(); });
    document.body.appendChild(wrap);
    activeModal = wrap;
    onModalChange?.(true);
    return wrap;
  }

  function addCleanup(fn) {
    const prev = activeCleanup;
    activeCleanup = () => {
      try { fn?.(); } catch (_) {}
      try { prev?.(); } catch (_) {}
    };
  }

  // ── 1. 黄铜经纬仪目镜瞄准 + 合像调焦测绘（三点测绘 → 桥段永远差 4.2m） ─────────
  function openTheodoliteSurvey() {
    const targets = [
      {
        id: 'cabin',
        label: '极光木屋',
        az: -38,
        el: -2,
        focusTrue: 34,
        doneLog: '木屋高程闭合：1,624.0 m。门廊、烟囱与壁炉石基严丝合缝。',
      },
      {
        id: 'ridge',
        label: '北岭山脊',
        az: 2,
        el: 18,
        focusTrue: 76,
        doneLog: '合焦瞬间，北岭雪峰脊线竟然直得像用裁纸尺折过——目镜深处浮出一道淡白书脊折痕。',
      },
      {
        id: 'bridge',
        label: '跨河木桥',
        az: 40,
        el: -8,
        focusTrue: 55,
        doneLog: '十字分划板反复校准，桥墩等高线画到河心突然中断：无论重测几次，桥段永远差 4.2m 到不了对岸。',
      },
    ];
    const measured = new Set();
    let curAz = -18;
    let curEl = 2;
    let focusVal = 12;
    let animAz = curAz;
    let animEl = curEl;
    let lockedId = null;
    let drawAnim = { cabin: 0, ridge: 0, bridge: 0 };

    const wrap = makeShell(
      '黄铜测绘仪 · 目镜合焦测绘',
      '第三年验证 · 光学合像测距',
      `
        <div class="fsv-mg-grid2">
          <div class="fsv-mg-canvas-box">
            <canvas id="fsv-survey-scope" width="320" height="252" style="cursor:grab;"></canvas>
          </div>
          <div class="fsv-mg-canvas-box" style="background:#efe4cc;">
            <canvas id="fsv-survey-map" width="300" height="252"></canvas>
          </div>
        </div>
        <div class="fsv-mg-slider-bar">
          <label for="fsv-survey-focus">合焦旋钮</label>
          <input id="fsv-survey-focus" class="fsv-mg-range" type="range" min="0" max="100" value="12" />
          <span id="fsv-survey-status" class="fsv-mg-badge">寻找地标</span>
        </div>
        <div class="fsv-mg-controls">
          <div class="fsv-mg-btn-row">
            <button type="button" class="fsv-mg-btn" data-aim="cabin">瞄准木屋</button>
            <button type="button" class="fsv-mg-btn" data-aim="ridge">瞄准北岭</button>
            <button type="button" class="fsv-mg-btn" data-aim="bridge">瞄准木桥</button>
          </div>
          <button type="button" class="fsv-mg-btn is-primary" id="fsv-survey-record" disabled>合焦后记入测绘簿</button>
        </div>
        <p id="fsv-survey-log" class="fsv-mg-log">在左镜中拖拽转动照准部（或点击下方方位按钮）对准地标，再微调「合焦旋钮」使双影完全重叠。</p>
      `,
      { maxW: 690 },
    );

    const scopeCv = wrap.querySelector('#fsv-survey-scope');
    const sCtx = scopeCv.getContext('2d');
    const mapCv = wrap.querySelector('#fsv-survey-map');
    const mCtx = mapCv.getContext('2d');
    const focusEl = wrap.querySelector('#fsv-survey-focus');
    const statusEl = wrap.querySelector('#fsv-survey-status');
    const recBtn = wrap.querySelector('#fsv-survey-record');
    const logEl = wrap.querySelector('#fsv-survey-log');

    let dragging = false;
    let dragStart = null;
    scopeCv.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      dragging = true;
      scopeCv.style.cursor = 'grabbing';
      scopeCv.setPointerCapture?.(e.pointerId);
      dragStart = { x: e.clientX, y: e.clientY, az: curAz, el: curEl };
    });
    scopeCv.addEventListener('pointermove', (e) => {
      if (!dragging || !dragStart) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      curAz = Math.max(-56, Math.min(56, dragStart.az - dx * 0.28));
      curEl = Math.max(-22, Math.min(30, dragStart.el + dy * 0.22));
    });
    const stopDrag = () => { dragging = false; scopeCv.style.cursor = 'grab'; dragStart = null; };
    scopeCv.addEventListener('pointerup', stopDrag);
    scopeCv.addEventListener('pointercancel', stopDrag);

    focusEl.addEventListener('input', () => {
      focusVal = Number(focusEl.value);
    });

    function getAimedTarget() {
      let best = null;
      let bestD = 999;
      for (const t of targets) {
        const d = Math.hypot(animAz - t.az, animEl - t.el);
        if (d < 13 && d < bestD) { best = t; bestD = d; }
      }
      return best;
    }

    function recordTarget(t) {
      if (!t) return;
      const wasNew = !measured.has(t.id);
      measured.add(t.id);
      playMiniSfx('focus_lock');
      setTimeout(() => playMiniSfx('pen_tick'), 110);
      logEl.textContent = t.doneLog;
      if (t.id === 'ridge') engine.addDoubt('stars_nailed', { silent: true });
      if (t.id === 'bridge') engine.addDoubt('bridge_paper_edge', { silent: true });
      wrap.querySelectorAll('[data-aim]').forEach((b) => {
        if (measured.has(b.dataset.aim)) b.classList.add('is-done');
      });
      if (measured.size === 3) {
        engine.markMinigameDone('survey');
        if (wasNew) logEl.textContent += '（三处等高线已全部记入测绘手记）';
      }
    }

    recBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = getAimedTarget();
      if (t && Math.abs(focusVal - t.focusTrue) <= 8) recordTarget(t);
    });

    wrap.querySelectorAll('[data-aim]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = targets.find((x) => x.id === btn.dataset.aim);
        if (!t) return;
        curAz = t.az;
        curEl = t.el;
        playMiniSfx('screw');
        logEl.textContent = `照准部已转向「${t.label}」，请滑动合焦旋钮使目镜双影叠合清晰。`;
      });
    });

    function drawScopeWorld(ctx, cx, cy, ox, oy, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      // 远山与极光幕
      const ridgeY = cy - (18 - oy) * 3.1;
      ctx.strokeStyle = 'rgba(130, 214, 198, 0.34)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(cx - 220, ridgeY - 38);
      ctx.quadraticCurveTo(cx - ox * 3, ridgeY - 62, cx + 220, ridgeY - 32);
      ctx.stroke();

      // 北岭山脊（中间刻意呈现纸页直折痕）
      ctx.fillStyle = '#24354f';
      ctx.beginPath();
      ctx.moveTo(cx - 240, cy + 140);
      ctx.lineTo(cx - 125 - ox * 3.1, ridgeY + 26);
      ctx.lineTo(cx + (2 - ox) * 3.1, ridgeY - 6);
      ctx.lineTo(cx + 135 - ox * 3.1, ridgeY + 24);
      ctx.lineTo(cx + 240, cy + 140);
      ctx.closePath();
      ctx.fill();
      // 折痕白线（合焦时明显）
      ctx.strokeStyle = 'rgba(248, 236, 206, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx + (2 - ox) * 3.1, ridgeY - 22);
      ctx.lineTo(cx + (2 - ox) * 3.1, ridgeY + 46);
      ctx.stroke();
      ctx.setLineDash([]);

      // 木屋（az = -38, el = -2）
      const cabX = cx + (-38 - ox) * 3.2;
      const cabY = cy - (-2 - oy) * 3.1;
      ctx.fillStyle = '#4f311d';
      ctx.fillRect(cabX - 24, cabY - 4, 48, 28);
      ctx.fillStyle = '#dce6f2';
      ctx.beginPath();
      ctx.moveTo(cabX - 31, cabY - 3);
      ctx.lineTo(cabX, cabY - 25);
      ctx.lineTo(cabX + 31, cabY - 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8ba58';
      ctx.fillRect(cabX - 11, cabY + 4, 9, 10);
      ctx.fillRect(cabX + 4, cabY + 4, 9, 10);

      // 跨河木桥（az = 40, el = -8，右侧断口）
      const brX = cx + (40 - ox) * 3.2;
      const brY = cy - (-8 - oy) * 3.1;
      ctx.fillStyle = 'rgba(72, 118, 162, 0.56)';
      ctx.fillRect(brX - 42, brY + 8, 84, 34);
      ctx.strokeStyle = '#c89b62';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(brX - 42, brY + 6);
      ctx.quadraticCurveTo(brX - 16, brY - 6, brX + 4, brY - 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 96, 78, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(brX + 6, brY - 2);
      ctx.lineTo(brX + 40, brY + 6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawNotebook() {
      const w = mapCv.width, h = mapCv.height;
      mCtx.fillStyle = '#efe4cc';
      mCtx.fillRect(0, 0, w, h);
      // 纸格与手绘外框
      mCtx.strokeStyle = 'rgba(136, 104, 64, 0.16)';
      mCtx.lineWidth = 1;
      for (let x = 18; x < w; x += 22) { mCtx.beginPath(); mCtx.moveTo(x, 0); mCtx.lineTo(x, h); mCtx.stroke(); }
      for (let y = 18; y < h; y += 22) { mCtx.beginPath(); mCtx.moveTo(0, y); mCtx.lineTo(w, y); mCtx.stroke(); }
      mCtx.strokeStyle = 'rgba(132, 96, 52, 0.45)';
      mCtx.strokeRect(8, 8, w - 16, h - 16);

      // 冰川河道淡蓝水彩
      mCtx.fillStyle = 'rgba(104, 146, 184, 0.25)';
      mCtx.beginPath();
      mCtx.moveTo(136, 10); mCtx.quadraticCurveTo(164, 126, 126, h - 10);
      mCtx.lineTo(186, h - 10); mCtx.quadraticCurveTo(222, 126, 192, 10);
      mCtx.closePath();
      mCtx.fill();

      mCtx.fillStyle = '#5c4328';
      mCtx.font = 'italic 11px Georgia, serif';
      mCtx.fillText('SURVEY LOG · 1965', 16, 24);
      mCtx.font = '11px "Songti SC", Georgia, serif';
      mCtx.fillText('初雪河', 148, h - 18);

      // 逐笔绘制已测绘目标
      if (drawAnim.cabin > 0.01) {
        const p = drawAnim.cabin;
        mCtx.strokeStyle = '#5b361a';
        mCtx.lineWidth = 2;
        mCtx.strokeRect(32, 124, 46 * p, 34 * p);
        if (p > 0.6) {
          mCtx.fillStyle = '#472a14';
          mCtx.fillText('木屋 1,624m ✓', 24, 174);
        }
      }
      if (drawAnim.ridge > 0.01) {
        const p = drawAnim.ridge;
        mCtx.strokeStyle = '#29486e';
        mCtx.lineWidth = 2;
        mCtx.beginPath();
        mCtx.moveTo(20, 68);
        mCtx.lineTo(20 + 132 * p, 68 - 22 * p);
        if (p > 0.5) mCtx.lineTo(152 + 126 * ((p - 0.5) * 2), 46 + 24 * ((p - 0.5) * 2));
        mCtx.stroke();
        if (p > 0.7) {
          mCtx.setLineDash([4, 3]);
          mCtx.strokeStyle = '#9a6830';
          mCtx.beginPath(); mCtx.moveTo(152, 26); mCtx.lineTo(152, 86); mCtx.stroke();
          mCtx.setLineDash([]);
          mCtx.fillStyle = '#29486e';
          mCtx.fillText('北岭直折线 !', 118, 40);
        }
      }
      if (drawAnim.bridge > 0.01) {
        const p = drawAnim.bridge;
        mCtx.strokeStyle = '#8b2b22';
        mCtx.lineWidth = 3;
        mCtx.beginPath();
        mCtx.moveTo(84, 140);
        mCtx.lineTo(84 + 78 * p, 140);
        mCtx.stroke();
        if (p > 0.75) {
          mCtx.setLineDash([4, 4]);
          mCtx.strokeStyle = 'rgba(139, 43, 34, 0.52)';
          mCtx.beginPath(); mCtx.moveTo(166, 140); mCtx.lineTo(234, 140); mCtx.stroke();
          mCtx.setLineDash([]);
          mCtx.fillStyle = '#8b2b22';
          mCtx.fillText('中缝断口 · 差 4.2m', 132, 128);
          mCtx.fillStyle = '#6c563e';
          mCtx.fillText('对岸（空白）', 214, 156);
        }
      }
    }

    let rafId = 0;
    const renderFrame = () => {
      if (!document.body.contains(wrap)) return;
      animAz += (curAz - animAz) * 0.14;
      animEl += (curEl - animEl) * 0.14;
      for (const id of ['cabin', 'ridge', 'bridge']) {
        if (measured.has(id) && drawAnim[id] < 1) drawAnim[id] = Math.min(1, drawAnim[id] + 0.06);
      }

      const w = scopeCv.width, h = scopeCv.height;
      const cx = w * 0.5, cy = h * 0.5, r = Math.min(w, h) * 0.44;
      sCtx.fillStyle = '#120d0a';
      sCtx.fillRect(0, 0, w, h);

      const aimed = getAimedTarget();
      const focusErr = aimed ? Math.abs(focusVal - aimed.focusTrue) : 28;
      const focused = !!(aimed && focusErr <= 8);

      // 圆形光学目镜剪裁
      sCtx.save();
      sCtx.beginPath();
      sCtx.arc(cx, cy, r, 0, Math.PI * 2);
      sCtx.clip();
      const skyG = sCtx.createLinearGradient(0, cy - r, 0, cy + r);
      skyG.addColorStop(0, '#0c1628');
      skyG.addColorStop(0.65, '#192a44');
      skyG.addColorStop(1, '#223146');
      sCtx.fillStyle = skyG;
      sCtx.fillRect(cx - r, cy - r, r * 2, r * 2);

      // 光学合像双影偏移（越接近合焦，左右重影越重合）
      const splitPx = Math.min(22, focusErr * 0.42);
      drawScopeWorld(sCtx, cx - splitPx * 0.5, cy, animAz, animEl, 0.85);
      if (splitPx > 1.2) {
        drawScopeWorld(sCtx, cx + splitPx * 0.5, cy, animAz, animEl, 0.46);
      }

      // 十字丝分划板
      sCtx.strokeStyle = focused ? 'rgba(246, 212, 134, 0.88)' : 'rgba(220, 200, 166, 0.48)';
      sCtx.lineWidth = focused ? 1.4 : 1;
      sCtx.beginPath();
      sCtx.moveTo(cx - r, cy); sCtx.lineTo(cx - 12, cy);
      sCtx.moveTo(cx + 12, cy); sCtx.lineTo(cx + r, cy);
      sCtx.moveTo(cx, cy - r); sCtx.lineTo(cx, cy - 12);
      sCtx.moveTo(cx, cy + 12); sCtx.lineTo(cx, cy + r);
      sCtx.stroke();
      sCtx.beginPath();
      sCtx.arc(cx, cy, focused ? 14 : 18, 0, Math.PI * 2);
      sCtx.stroke();
      sCtx.restore();

      // 黄铜目镜外圈 + 刻度
      sCtx.strokeStyle = focused ? '#e4b86a' : '#9c7844';
      sCtx.lineWidth = 5;
      sCtx.beginPath();
      sCtx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      sCtx.stroke();

      // 顶部方位角读数与底部水平气泡
      sCtx.fillStyle = '#dec494';
      sCtx.font = '11px Georgia, serif';
      sCtx.textAlign = 'center';
      sCtx.fillText(`AZ ${animAz >= 0 ? '+' : ''}${animAz.toFixed(1)}°  ·  EL ${animEl.toFixed(1)}°`, cx, 16);

      const bubW = 76;
      sCtx.fillStyle = 'rgba(30, 22, 16, 0.9)';
      sCtx.fillRect(cx - bubW / 2, h - 18, bubW, 10);
      sCtx.strokeStyle = 'rgba(218, 182, 122, 0.5)';
      sCtx.strokeRect(cx - bubW / 2, h - 18, bubW, 10);
      const bubX = cx + Math.max(-28, Math.min(28, (focusVal - (aimed ? aimed.focusTrue : 50)) * 0.55));
      sCtx.fillStyle = focused ? '#b8e08a' : '#d6a456';
      sCtx.beginPath();
      sCtx.arc(bubX, h - 13, 3.8, 0, Math.PI * 2);
      sCtx.fill();

      if (aimed) {
        if (focused) {
          statusEl.textContent = `${aimed.label} · 已合焦`;
          recBtn.disabled = false;
          if (lockedId !== aimed.id) {
            lockedId = aimed.id;
            playMiniSfx('focus_lock');
          }
        } else {
          statusEl.textContent = `${aimed.label} · 调焦中`;
          recBtn.disabled = true;
          lockedId = null;
        }
      } else {
        statusEl.textContent = '拖拽搜寻地标';
        recBtn.disabled = true;
        lockedId = null;
      }

      drawNotebook();
      rafId = requestAnimationFrame(renderFrame);
    };
    rafId = requestAnimationFrame(renderFrame);
    addCleanup(() => cancelAnimationFrame(rafId));
  }

  // ── 2. 纸偶回忆漫步（三层剪纸立体推拉剧场：丝滑拉条 + 围巾/提灯摆动 + 点灯）────
  function openPaperDollMemory() {
    const st = engine.getState();
    const soloMode = st.year >= 4 || st.phase === 'truth' || st.phase === 'ending';
    const wrap = makeShell(
      soloMode ? '纸艺微缩剧场 · 空着的位置' : '纸艺微缩剧场 · 那年的雪夜木桥',
      '茶几手造纸偶戏 · 推拉条互动',
      `
        <div class="fsv-mg-canvas-box">
          <canvas id="fsv-doll-cv" width="580" height="236" style="cursor:ew-resize;"></canvas>
        </div>
        <div class="fsv-mg-slider-bar">
          <label for="fsv-doll-slider">纸艺推拉条</label>
          <input id="fsv-doll-slider" class="fsv-mg-range" type="range" min="0" max="100" value="8" />
          <button type="button" class="fsv-mg-btn is-primary" id="fsv-doll-lamp">点亮近处路灯</button>
        </div>
        <p id="fsv-doll-msg" class="fsv-mg-log">${
          soloMode
            ? '拖动纸艺拉条（或按 ← / →），带着小埃利亚斯走过木桥。桥尾只留着浅浅的纸面人形压痕。'
            : '拖动纸艺拉条（或按 ← / →）牵引纸偶埃利亚斯穿过雪夜木桥，沿途点亮三盏路灯去见莉娜。'
        }</p>
      `,
      { maxW: 640 },
    );

    const cv = wrap.querySelector('#fsv-doll-cv');
    const ctx = cv.getContext('2d');
    const sliderEl = wrap.querySelector('#fsv-doll-slider');
    const lampBtn = wrap.querySelector('#fsv-doll-lamp');
    const msgEl = wrap.querySelector('#fsv-doll-msg');

    const lamps = [
      { x: 185, lit: false },
      { x: 305, lit: false },
      { x: 420, lit: false },
    ];
    const flakes = Array.from({ length: 34 }, (_, i) => ({
      x: (i * 53) % 580,
      y: (i * 29) % 210,
      r: 1.1 + (i % 3) * 0.75,
      sp: 0.25 + (i % 5) * 0.14,
      ph: i * 0.9,
    }));
    const footprints = [];

    let targetProgress = 0.08;
    let curProgress = 0.08;
    let prevX = 76;
    let walkPhase = 0;
    let velSmooth = 0;
    let metNotified = false;

    function syncProgress(p) {
      targetProgress = Math.max(0.04, Math.min(0.96, p));
      sliderEl.value = String(Math.round(targetProgress * 100));
    }

    sliderEl.addEventListener('input', () => {
      targetProgress = Math.max(0.04, Math.min(0.96, Number(sliderEl.value) / 100));
    });

    let dragCv = false;
    cv.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const r = cv.getBoundingClientRect();
      const px = ((e.clientX - r.left) / Math.max(1, r.width)) * cv.width;
      const py = ((e.clientY - r.top) / Math.max(1, r.height)) * cv.height;
      // 点击灯柱可直接点亮
      for (const lm of lamps) {
        if (!lm.lit && Math.abs(px - lm.x) < 28 && py > 72 && py < 176) {
          lightLamp(lm);
          return;
        }
      }
      dragCv = true;
      cv.setPointerCapture?.(e.pointerId);
      syncProgress((px - 56) / 410);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!dragCv) return;
      const r = cv.getBoundingClientRect();
      const px = ((e.clientX - r.left) / Math.max(1, r.width)) * cv.width;
      syncProgress((px - 56) / 410);
    });
    const endCv = () => { dragCv = false; };
    cv.addEventListener('pointerup', endCv);
    cv.addEventListener('pointercancel', endCv);

    const onKey = (e) => {
      if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); syncProgress(targetProgress + 0.06); }
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); syncProgress(targetProgress - 0.06); }
      else if (e.code === 'Space') { e.preventDefault(); lightNearestLamp(); }
    };
    window.addEventListener('keydown', onKey);
    addCleanup(() => window.removeEventListener('keydown', onKey));

    function lightLamp(lm) {
      if (!lm || lm.lit) return;
      lm.lit = true;
      playMiniSfx('lantern_on');
      const litCnt = lamps.filter((l) => l.lit).length;
      msgEl.textContent = litCnt >= 3
        ? '三盏桥灯在雪夜依次亮起，暖黄光晕映在剪纸雪坡上。'
        : `点亮了第 ${litCnt} 盏木桥路灯，继续向右推拉前行吧。`;
      if (litCnt >= 3) engine.markMinigameDone('doll_walk');
    }

    function lightNearestLamp() {
      const eliasX = 62 + curProgress * 400;
      const unlit = lamps.filter((l) => !l.lit).sort((a, b) => Math.abs(a.x - eliasX) - Math.abs(b.x - eliasX));
      if (unlit.length) lightLamp(unlit[0]);
    }
    lampBtn.addEventListener('click', (e) => { e.stopPropagation(); lightNearestLamp(); });

    function drawCutoutDoll(x, y, { isLena = false, ghost = false, tilt = 0, bob = 0, sway = 0 }) {
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.rotate(tilt);

      if (ghost) {
        // 第 4–5 年对岸纸面空人形压痕（立体凹槽阴影 + 虚线裁边）
        ctx.fillStyle = 'rgba(244, 232, 206, 0.09)';
        ctx.strokeStyle = 'rgba(232, 204, 154, 0.56)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(-13, 0); ctx.lineTo(-9, -40); ctx.lineTo(9, -40); ctx.lineTo(13, 0); ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -52, 10.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        return;
      }

      // 纸模底部压槽接触影
      ctx.fillStyle = 'rgba(10, 8, 6, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 14, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 手工厚卡纸白边剪影
      ctx.fillStyle = '#f8f0df';
      ctx.beginPath();
      if (isLena) {
        ctx.moveTo(-16, 1); ctx.lineTo(-10, -44); ctx.lineTo(10, -44); ctx.lineTo(16, 1);
      } else {
        ctx.roundRect?.(-14, -46, 28, 47, 4) || ctx.rect(-14, -46, 28, 47);
      }
      ctx.fill();
      ctx.beginPath(); ctx.arc(0, -55, 13, 0, Math.PI * 2); ctx.fill();

      // 暖铜/深蓝大衣
      ctx.fillStyle = isLena ? '#8e282e' : '#253954';
      ctx.beginPath();
      if (isLena) {
        ctx.moveTo(-13, -1); ctx.lineTo(-8, -41); ctx.lineTo(8, -41); ctx.lineTo(13, -1); ctx.closePath();
      } else {
        ctx.roundRect?.(-11, -43, 22, 42, 3) || ctx.rect(-11, -43, 22, 42);
      }
      ctx.fill();

      // 随行风飘动的围巾尾
      ctx.strokeStyle = isLena ? '#e6cfa2' : '#b83c32';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, -41); ctx.lineTo(9, -41);
      ctx.stroke();
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-7, -40);
      ctx.quadraticCurveTo(-16 - sway * 6, -34, -20 - sway * 11, -26 + Math.abs(sway) * 2);
      ctx.stroke();

      // 面部与毛呢小帽
      ctx.fillStyle = '#f2d3b8';
      ctx.beginPath(); ctx.arc(0, -55, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isLena ? '#5a3a26' : '#2c231e';
      ctx.beginPath(); ctx.arc(0, -58, 10.5, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      ctx.fillStyle = '#241b16';
      ctx.fillRect(-4, -56, 2, 2.2); ctx.fillRect(3, -56, 2, 2.2);

      // 埃利亚斯手提摇曳小铜灯
      if (!isLena) {
        const lx = 15 + sway * 3.5;
        const ly = -24 + Math.abs(sway) * 1.5;
        const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 24);
        lg.addColorStop(0, 'rgba(255, 208, 120, 0.72)');
        lg.addColorStop(1, 'rgba(255, 184, 82, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, 24, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#c89b52';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(10, -34); ctx.lineTo(lx, ly - 4); ctx.stroke();
        ctx.fillStyle = '#ffcf72';
        ctx.fillRect(lx - 3.5, ly - 4, 7, 9);
      }
      ctx.restore();
    }

    let rafId = 0;
    const render = (nowTs) => {
      if (!document.body.contains(wrap)) return;
      const t = nowTs * 0.001;
      curProgress += (targetProgress - curProgress) * 0.14;
      const eliasX = 62 + curProgress * 400;
      const dx = eliasX - prevX;
      prevX = eliasX;
      velSmooth += (dx - velSmooth) * 0.25;
      if (Math.abs(dx) > 0.12) {
        walkPhase += Math.abs(dx) * 0.24;
        if (footprints.length === 0 || Math.abs(footprints[footprints.length - 1] - eliasX) > 18) {
          footprints.push(eliasX);
          if (footprints.length > 26) footprints.shift();
        }
      }

      const w = cv.width, h = cv.height;
      // 剧场夜空与折痕背景（层 1）
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0f1726');
      bg.addColorStop(0.6, '#1a273d');
      bg.addColorStop(1, '#263344');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 视差偏移
      const par = (curProgress - 0.5) * 18;
      // 远山剪纸层（层 2）
      ctx.fillStyle = '#213148';
      ctx.beginPath();
      ctx.moveTo(-20, 176);
      ctx.lineTo(95 - par * 0.4, 78);
      ctx.lineTo(205 - par * 0.4, 128);
      ctx.lineTo(310 - par * 0.4, 62);
      ctx.lineTo(445 - par * 0.4, 118);
      ctx.lineTo(600, 74);
      ctx.lineTo(600, 190);
      ctx.lineTo(-20, 190);
      ctx.closePath();
      ctx.fill();
      // 中缝折痕
      ctx.strokeStyle = 'rgba(248, 232, 196, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(w * 0.5, 0); ctx.lineTo(w * 0.5, h); ctx.stroke();

      // 中景冷杉剪影
      ctx.fillStyle = '#15242c';
      for (const tx of [68, 128, 250, 368, 494, 534]) {
        const sx = tx - par * 0.85;
        ctx.beginPath();
        ctx.moveTo(sx, 108); ctx.lineTo(sx - 18, 166); ctx.lineTo(sx + 18, 166); ctx.closePath();
        ctx.fill();
      }

      // 木桥拱栏与雪坡地面（层 3）
      ctx.fillStyle = '#d7e2ee';
      ctx.beginPath();
      ctx.moveTo(0, 174);
      ctx.quadraticCurveTo(w * 0.5, 162, w, 174);
      ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
      ctx.fill();
      // 木桥护栏细柱
      ctx.strokeStyle = '#5e4028';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(155, 152); ctx.quadraticCurveTo(295, 144, 435, 152);
      ctx.stroke();
      for (let bx = 165; bx <= 425; bx += 32) {
        ctx.beginPath(); ctx.moveTo(bx, 150); ctx.lineTo(bx, 172); ctx.stroke();
      }

      // 纸雪脚印
      ctx.fillStyle = 'rgba(116, 134, 158, 0.42)';
      for (const fx of footprints) {
        ctx.beginPath(); ctx.ellipse(fx, 176, 4.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
      }

      // 三盏木桥路灯
      for (const lm of lamps) {
        ctx.strokeStyle = '#6c4d32';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(lm.x, 172); ctx.lineTo(lm.x, 102); ctx.lineTo(lm.x + 12, 102); ctx.stroke();
        if (lm.lit) {
          const glow = ctx.createRadialGradient(lm.x + 12, 110, 2, lm.x + 12, 110, 44);
          glow.addColorStop(0, 'rgba(255, 218, 132, 0.85)');
          glow.addColorStop(0.45, 'rgba(255, 178, 86, 0.28)');
          glow.addColorStop(1, 'rgba(255, 166, 72, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(lm.x + 12, 110, 44, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = lm.lit ? '#ffd67a' : '#4f5868';
        ctx.fillRect(lm.x + 8, 106, 8, 11);
      }

      // 两个纸偶
      const lenaX = 486;
      const groundY = (x) => 174 - Math.sin(((x) / w) * Math.PI) * 7;
      drawCutoutDoll(lenaX, groundY(lenaX), { isLena: true, ghost: soloMode, tilt: Math.sin(t * 1.4) * 0.025 });
      drawCutoutDoll(eliasX, groundY(eliasX), {
        isLena: false,
        ghost: false,
        tilt: Math.max(-0.14, Math.min(0.14, velSmooth * 0.022)),
        bob: Math.abs(Math.sin(walkPhase)) * -3.5,
        sway: Math.max(-1.2, Math.min(1.2, velSmooth * 0.22)) + Math.sin(t * 2.2) * 0.14,
      });

      // 飘雪纸片
      ctx.fillStyle = 'rgba(244, 248, 255, 0.72)';
      for (const fl of flakes) {
        fl.y = (fl.y + fl.sp) % (h - 28);
        const sx = (fl.x + Math.sin(t * 1.2 + fl.ph) * 8 + w) % w;
        ctx.beginPath(); ctx.arc(sx, fl.y, fl.r, 0, Math.PI * 2); ctx.fill();
      }

      // 剧场两侧暗红帷幕暗框（纸戏盒景深收口）
      const curtL = ctx.createLinearGradient(0, 0, 26, 0);
      curtL.addColorStop(0, '#2d1414'); curtL.addColorStop(1, 'rgba(45, 20, 20, 0)');
      ctx.fillStyle = curtL; ctx.fillRect(0, 0, 26, h);
      const curtR = ctx.createLinearGradient(w - 26, 0, w, 0);
      curtR.addColorStop(0, 'rgba(45, 20, 20, 0)'); curtR.addColorStop(1, '#2d1414');
      ctx.fillStyle = curtR; ctx.fillRect(w - 26, 0, 26, h);

      // 走到对岸触发结局语
      if (!metNotified && eliasX >= 426) {
        metNotified = true;
        engine.markMinigameDone('doll_walk');
        playMiniSfx('lantern_on');
        msgEl.textContent = soloMode
          ? '桥尽头只剩一道浅浅的纸面压痕。他站定在那里，让手里这盏灯替她再亮一会儿。'
          : '两个小纸偶在雪桥尽头轻轻并肩：“慢些，桥上滑。这一盏灯我们一起挂。”';
      }

      const unlitLeft = lamps.some((l) => !l.lit);
      lampBtn.disabled = !unlitLeft;
      lampBtn.textContent = unlitLeft ? '点亮近处路灯' : '三盏灯已全亮';

      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    addCleanup(() => cancelAnimationFrame(rafId));
  }

  // ── 3. 拆钟看纸齿轮（可拆卸背板 + 真实啮合纸齿轮） / 音乐盒滚筒补音 / 织袜真针脚 ──
  function openRhythmOrClockMini(mode = 'music') {
    if (mode === 'clock') {
      const wrap = makeShell(
        '壁炉摆钟背面 · 手工纸齿轮内芯',
        '第二年验证 · 停在 11:47',
        `
          <div class="fsv-mg-canvas-box">
            <canvas id="fsv-clock-cv" width="560" height="248" style="cursor:pointer;"></canvas>
          </div>
          <div class="fsv-mg-controls">
            <div class="fsv-mg-btn-row">
              <button type="button" class="fsv-mg-btn is-primary" id="fsv-clock-step-btn">旋松黄铜背板螺钉</button>
              <button type="button" class="fsv-mg-btn" id="fsv-clock-push-btn" disabled>拨动主齿轮推向 12:00</button>
            </div>
            <span id="fsv-clock-badge" class="fsv-mg-badge">步骤 1 / 3 · 拆开背板</span>
          </div>
          <p id="fsv-clock-log" class="fsv-mg-log">胡桃木摆钟的秒针一直在 11:47 处轻颤。点击背板两侧黄铜螺钉（或下方按钮），打开后盖一探究竟。</p>
        `,
        { maxW: 620 },
      );

      const cv = wrap.querySelector('#fsv-clock-cv');
      const ctx = cv.getContext('2d');
      const stepBtn = wrap.querySelector('#fsv-clock-step-btn');
      const pushBtn = wrap.querySelector('#fsv-clock-push-btn');
      const badgeEl = wrap.querySelector('#fsv-clock-badge');
      const logEl = wrap.querySelector('#fsv-clock-log');

      let screwL = 0; // 0 -> 1 拧出
      let screwR = 0;
      let lidOpen = 0; // 0 -> 1 掀开
      let lidTarget = 0;
      let mainAngle = 0;
      let jamOffset = 0;
      let jamVel = 0;
      let pushTries = 0;
      let clueUnlocked = false;
      let dragGear = false;
      let dragStartAngle = 0;

      const screwPos = [{ x: 158, y: 124 }, { x: 402, y: 124 }];

      function drawPaperGear(x, y, r, teeth, rot, fill, missingToothIdx = -1) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#7c5b2e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const step = (Math.PI * 2) / teeth;
        for (let i = 0; i < teeth; i++) {
          const a0 = i * step;
          const a1 = a0 + step * 0.22;
          const a2 = a0 + step * 0.56;
          const a3 = a0 + step * 0.78;
          const outR = (i === missingToothIdx) ? (r - 2) : (r + 9);
          const inR = r - 3;
          if (i === 0) ctx.moveTo(Math.cos(a0) * inR, Math.sin(a0) * inR);
          else ctx.lineTo(Math.cos(a0) * inR, Math.sin(a0) * inR);
          ctx.lineTo(Math.cos(a1) * outR, Math.sin(a1) * outR);
          ctx.lineTo(Math.cos(a2) * outR, Math.sin(a2) * outR);
          ctx.lineTo(Math.cos(a3) * inR, Math.sin(a3) * inR);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 手工剪纸内部圆规刻线与轴孔
        ctx.strokeStyle = 'rgba(122, 88, 44, 0.34)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#251a12';
        ctx.beginPath(); ctx.arc(0, 0, Math.max(7, r * 0.22), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#b48a4e';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      function tryPushGear() {
        if (lidOpen < 0.85) return;
        pushTries += 1;
        jamVel = 0.28;
        playMiniSfx('paper_gear');
        if (pushTries >= 2 && !clueUnlocked) {
          clueUnlocked = true;
          engine.addDoubt('clock_1147', { silent: true });
          engine.markMinigameDone('clock_gears');
          badgeEl.textContent = '线索落定 · 缺齿纸芯';
          pushBtn.classList.add('is-done');
          pushBtn.textContent = '已发现缺齿卡口';
          logEl.textContent = '齿轮总在第 47 格弹回——里面根本没有冰冷的黄铜发条，只有三枚发黄厚纸剪出的齿轮，最后一齿被温柔剪空，让时间永远停在 11:47。';
        } else if (!clueUnlocked) {
          badgeEl.textContent = '步骤 3 / 3 · 卡在 11:47';
          logEl.textContent = '厚纸齿轮发出细微沙沙摩擦声，刚转到下一格就受阻弹回！再拨一次看清卡滞点。';
        }
      }

      function advanceLid() {
        if (screwL < 1) {
          screwL = 1;
          playMiniSfx('screw');
          logEl.textContent = '左侧黄铜螺钉已旋松，再拧开右侧螺钉即可掀开胡桃木背板。';
          stepBtn.textContent = '旋松右侧螺钉';
        } else if (screwR < 1) {
          screwR = 1;
          playMiniSfx('screw');
          logEl.textContent = '两颗螺钉已取下，点「掀开胡桃木背板」查看机芯。';
          stepBtn.textContent = '掀开胡桃木背板';
        } else if (lidTarget < 1) {
          lidTarget = 1;
          playMiniSfx('wood_open');
          stepBtn.disabled = true;
          stepBtn.classList.add('is-done');
          stepBtn.textContent = '背板已打开';
          pushBtn.disabled = false;
          pushBtn.classList.add('is-primary');
          badgeEl.textContent = '步骤 2 / 3 · 拨动纸齿轮';
          logEl.textContent = '背板掀开，里面竟是三枚发黄卡纸剪出的齿轮！拖动大齿轮或点「拨动主齿轮」试着推向 12:00。';
        }
      }

      stepBtn.addEventListener('click', (e) => { e.stopPropagation(); advanceLid(); });
      pushBtn.addEventListener('click', (e) => { e.stopPropagation(); tryPushGear(); });

      cv.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const r = cv.getBoundingClientRect();
        const px = ((e.clientX - r.left) / Math.max(1, r.width)) * cv.width;
        const py = ((e.clientY - r.top) / Math.max(1, r.height)) * cv.height;
        if (lidTarget < 1) {
          if (screwL < 1 && Math.hypot(px - screwPos[0].x, py - screwPos[0].y) < 36) { advanceLid(); return; }
          if (screwR < 1 && Math.hypot(px - screwPos[1].x, py - screwPos[1].y) < 36) { advanceLid(); return; }
          advanceLid();
          return;
        }
        if (Math.hypot(px - 210, py - 132) < 88) {
          dragGear = true;
          cv.setPointerCapture?.(e.pointerId);
          dragStartAngle = Math.atan2(py - 132, px - 210);
        } else {
          tryPushGear();
        }
      });
      cv.addEventListener('pointermove', (e) => {
        if (!dragGear) return;
        const r = cv.getBoundingClientRect();
        const px = ((e.clientX - r.left) / Math.max(1, r.width)) * cv.width;
        const py = ((e.clientY - r.top) / Math.max(1, r.height)) * cv.height;
        const a = Math.atan2(py - 132, px - 210);
        let da = a - dragStartAngle;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        dragStartAngle = a;
        jamOffset = Math.max(-0.18, Math.min(0.32, jamOffset + da));
        if (jamOffset > 0.24) {
          dragGear = false;
          tryPushGear();
        }
      });
      const stopG = () => { dragGear = false; };
      cv.addEventListener('pointerup', stopG);
      cv.addEventListener('pointercancel', stopG);

      let rafId = 0;
      const tick = (ts) => {
        if (!document.body.contains(wrap)) return;
        const t = ts * 0.001;
        lidOpen += (lidTarget - lidOpen) * 0.12;
        if (!dragGear) {
          jamVel += (-jamOffset * 0.26);
          jamVel *= 0.80;
          jamOffset += jamVel;
        }
        const jitter = Math.sin(t * 7.5) * 0.015;
        mainAngle = jamOffset + jitter;

        const w = cv.width, h = cv.height;
        ctx.fillStyle = '#1b130d';
        ctx.fillRect(0, 0, w, h);

        // 摆钟深胡桃内腔
        ctx.fillStyle = '#291c13';
        ctx.strokeStyle = '#6f4f30';
        ctx.lineWidth = 3;
        ctx.fillRect(92, 22, 376, 204);
        ctx.strokeRect(92, 22, 376, 204);

        // 内部发黄底衬纸与铅笔批注
        ctx.fillStyle = '#33251a';
        ctx.fillRect(104, 34, 352, 180);
        ctx.fillStyle = 'rgba(232, 204, 152, 0.42)';
        ctx.font = 'italic 11px Georgia, serif';
        ctx.fillText('L. · 11:47  DO NOT WIND', 116, 52);

        // 三枚啮合的手工厚纸剪纸齿轮（大主轮 + 右上过桥轮 + 右下缺齿秒轮）
        drawPaperGear(212, 134, 54, 16, mainAngle, '#eadcc0', -1);
        drawPaperGear(314, 96, 36, 12, -mainAngle * (16 / 12) + 0.18, '#f2e5cb', -1);
        drawPaperGear(338, 168, 28, 10, mainAngle * (16 / 10) + 0.12, '#e2cfa8', 2);

        // 若线索解锁，红色铅笔圈标出缺齿卡口 + 右侧迷你 11:47 钟面读数
        if (clueUnlocked) {
          ctx.strokeStyle = '#c94a38';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.arc(356, 152, 22, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#f2c47c';
          ctx.font = '11.5px "Songti SC", Georgia, serif';
          ctx.fillText('← 第 47 格缺齿', 382, 156);
        }

        // 右上角同步小表盘（实时受阻停在 11:47）
        const dx = 418, dy = 74;
        ctx.fillStyle = '#f4ead2';
        ctx.beginPath(); ctx.arc(dx, dy, 26, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8b6532'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.strokeStyle = '#2a1d13'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 5, dy - 12); ctx.stroke(); // 时针近 12
        const minA = -Math.PI * 0.5 + ((47 + jamOffset * 6) / 60) * Math.PI * 2;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + Math.cos(minA) * 19, dy + Math.sin(minA) * 19); ctx.stroke();

        // 胡桃木背板盖（向左侧铰链缓缓掀开）
        if (lidOpen < 0.99) {
          ctx.save();
          const slideX = -lidOpen * 265;
          ctx.globalAlpha = Math.max(0, 1 - lidOpen * 0.92);
          ctx.translate(slideX, 0);
          ctx.fillStyle = '#472d1c';
          ctx.fillRect(98, 28, 364, 192);
          ctx.strokeStyle = '#876038';
          ctx.lineWidth = 2;
          ctx.strokeRect(106, 36, 348, 176);
          ctx.fillStyle = '#d4b37c';
          ctx.font = '13px "Songti SC", Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText('胡桃木摆钟背板 · 1892', 280, 118);
          ctx.font = '11px "Songti SC", Georgia, serif';
          ctx.fillStyle = 'rgba(232, 206, 162, 0.72)';
          ctx.fillText('轻点左右两颗黄铜螺钉拆开查看', 280, 140);
          ctx.textAlign = 'left';

          // 两颗黄铜一字螺钉
          screwPos.forEach((sp, i) => {
            const out = i === 0 ? screwL : screwR;
            ctx.save();
            ctx.translate(sp.x, sp.y - out * 10);
            ctx.rotate(out * 2.2);
            ctx.globalAlpha = 1 - out * 0.55;
            ctx.fillStyle = '#cfa052';
            ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#5c3f18'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke();
            ctx.restore();
          });
          ctx.restore();
        }

        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
      addCleanup(() => cancelAnimationFrame(rafId));
      return;
    }

    // ── 3B. 壁炉织袜节奏（真实红白北欧针脚逐行长成） ──
    if (mode === 'knitting') {
      const targetRows = 5;
      const rows = []; // { quality: 'neat' | 'warm' }
      const wrap = makeShell(
        '壁炉边 · 替她织完这一段红白雪花袜',
        '手工毛线棒针 · 呼吸节拍',
        `
          <div class="fsv-mg-canvas-box">
            <canvas id="fsv-knit-cv" width="560" height="236" style="cursor:pointer;"></canvas>
          </div>
          <div class="fsv-mg-controls">
            <button type="button" class="fsv-mg-btn is-primary" id="fsv-knit-tap">绕线收针（或按 Space）</button>
            <span id="fsv-knit-prog" class="fsv-mg-badge">已织 0 / ${targetRows} 行</span>
          </div>
          <p id="fsv-knit-msg" class="fsv-mg-log">两根桦木棒针会随炉火呼吸轻摆，等底部毛线张力圈收拢至暖金环时轻点收针——哪怕稍微歪了一点，也带着她手织的温度。</p>
        `,
        { maxW: 600 },
      );
      const cv = wrap.querySelector('#fsv-knit-cv');
      const ctx = cv.getContext('2d');
      const tapBtn = wrap.querySelector('#fsv-knit-tap');
      const progEl = wrap.querySelector('#fsv-knit-prog');
      const msgEl = wrap.querySelector('#fsv-knit-msg');

      let pulse = 0;
      let needleKick = 0;
      let done = false;

      function doStitch() {
        if (done) return;
        const ring = Math.sin(pulse) * 0.5 + 0.5; // 0..1, 甜区 0.32..0.72
        const neat = ring >= 0.30 && ring <= 0.74;
        rows.push({ quality: neat ? 'neat' : 'warm', tilt: neat ? 0 : ((Math.random() > 0.5 ? 1 : -1) * 0.14) });
        needleKick = 1.0;
        playMiniSfx('knit_stitch');
        progEl.textContent = `已织 ${rows.length} / ${targetRows} 行`;
        if (rows.length >= targetRows) {
          done = true;
          tapBtn.disabled = true;
          tapBtn.classList.add('is-done');
          tapBtn.textContent = '圣诞袜已收针完成';
          engine.markMinigameDone('knitting');
          engine.recordAttitude('comfort', { peace: 2 });
          msgEl.textContent = '最后一行毛线轻轻打结收好了。有几处针脚微微歪着，摸上去却厚实暖和，正像她年轻时织的那样。';
        } else {
          msgEl.textContent = neat
            ? '顺手一绕，红白雪花纹密密实实扣紧了一行。'
            : '这一针微微歪了一点点，没关系——“老了，手不听使唤啦”，歪针脚更暖和。';
        }
      }

      tapBtn.addEventListener('click', (e) => { e.stopPropagation(); doStitch(); });
      cv.addEventListener('pointerdown', (e) => { e.stopPropagation(); doStitch(); });
      const onKey = (e) => { if (e.code === 'Space') { e.preventDefault(); doStitch(); } };
      window.addEventListener('keydown', onKey);
      addCleanup(() => window.removeEventListener('keydown', onKey));

      let rafId = 0;
      const draw = (ts) => {
        if (!document.body.contains(wrap)) return;
        pulse += 0.042;
        needleKick *= 0.86;
        const w = cv.width, h = cv.height;
        // 暖炉余晖底色
        const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 24, w * 0.5, h * 0.45, 280);
        g.addColorStop(0, '#362116');
        g.addColorStop(1, '#19110c');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // 织袜底部（已织好的暖红基础段）
        const sx = w * 0.5, baseBottom = 186;
        ctx.fillStyle = '#922a2a';
        ctx.beginPath();
        ctx.roundRect?.(sx - 66, baseBottom - 36, 132, 36, 10) || ctx.rect(sx - 66, baseBottom - 36, 132, 36);
        ctx.fill();
        ctx.fillStyle = '#efe2ca';
        ctx.fillRect(sx - 66, baseBottom - 44, 132, 8);

        // 玩家逐行织出的北欧 V 形针脚行
        rows.forEach((row, idx) => {
          const ry = baseBottom - 52 - idx * 18;
          ctx.save();
          ctx.translate(sx, ry);
          ctx.rotate(row.tilt * 0.12);
          ctx.fillStyle = idx % 2 === 0 ? '#a83430' : '#efe3cd';
          ctx.fillRect(-66, -12, 132, 17);
          // 真实毛线 V 字编织纹理
          ctx.strokeStyle = idx % 2 === 0 ? '#f4e6ce' : '#9c2d2a';
          ctx.lineWidth = 1.6;
          for (let kx = -56; kx <= 56; kx += 14) {
            const wob = row.quality === 'warm' ? Math.sin(kx + idx) * 2.0 : 0;
            ctx.beginPath();
            ctx.moveTo(kx - 4, -8 + wob);
            ctx.lineTo(kx, 1 + wob);
            ctx.lineTo(kx + 4, -8 + wob);
            ctx.stroke();
          }
          ctx.restore();
        });

        // 顶部两根桦木棒针随呼吸与落针动效交错
        const topY = baseBottom - 54 - rows.length * 18;
        const sway = Math.sin(pulse) * 6 + needleKick * 10;
        ctx.strokeStyle = '#d7b278';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx - 118, topY - 24 - sway * 0.4); ctx.lineTo(sx + 56, topY + 6 + sway * 0.3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx + 118, topY - 24 + sway * 0.4); ctx.lineTo(sx - 56, topY + 6 - sway * 0.3); ctx.stroke();
        // 棒针木珠头
        ctx.fillStyle = '#8b322c';
        ctx.beginPath(); ctx.arc(sx - 120, topY - 25 - sway * 0.4, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 120, topY - 25 + sway * 0.4, 6.5, 0, Math.PI * 2); ctx.fill();

        // 右下角呼吸毛线张力圈（引导收针时机）
        if (!done) {
          const rx = w - 68, ry = h - 54;
          const ring = Math.sin(pulse) * 0.5 + 0.5;
          const inSweet = ring >= 0.30 && ring <= 0.74;
          ctx.strokeStyle = 'rgba(232, 194, 126, 0.35)';
          ctx.lineWidth = 7;
          ctx.beginPath(); ctx.arc(rx, ry, 24, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = inSweet ? '#f6d186' : '#c68a52';
          ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(rx, ry, 10 + ring * 26, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#ead8b8';
          ctx.font = '10.5px "Songti SC", Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText(inSweet ? '落针' : '呼吸', rx, ry + 4);
          ctx.textAlign = 'left';
        }

        rafId = requestAnimationFrame(draw);
      };
      rafId = requestAnimationFrame(draw);
      addCleanup(() => cancelAnimationFrame(rafId));
      return;
    }

    // ── 3C. 旋转黄铜音梳滚筒 · 补齐《You and Me》4 个缺音 ──
    const melodyNotes = [
      { beat: 0.0, tooth: 3, freq: 523.25, missing: false },
      { beat: 0.9, tooth: 5, freq: 587.33, missing: false },
      { beat: 1.8, tooth: 7, freq: 659.25, missing: true, filled: false },
      { beat: 2.8, tooth: 9, freq: 783.99, missing: false },
      { beat: 3.7, tooth: 7, freq: 659.25, missing: false },
      { beat: 4.6, tooth: 5, freq: 587.33, missing: true, filled: false },
      { beat: 5.6, tooth: 3, freq: 523.25, missing: false },
      { beat: 6.5, tooth: 6, freq: 659.25, missing: false },
      { beat: 7.4, tooth: 9, freq: 783.99, missing: true, filled: false },
      { beat: 8.4, tooth: 10, freq: 880.00, missing: false },
      { beat: 9.3, tooth: 7, freq: 659.25, missing: false },
      { beat: 10.2, tooth: 11, freq: 1046.50, missing: true, filled: false },
    ];
    const loopLen = 11.4;
    const sparks = [];
    const toothGlow = new Array(12).fill(0);

    const wrap = makeShell(
      '旋转木马音乐盒 · 补全缺齿旋律',
      '第四年 · 黄铜音梳滚筒',
      `
        <div class="fsv-mg-canvas-box">
          <canvas id="fsv-mbox-cv" width="560" height="232" style="cursor:pointer;"></canvas>
        </div>
        <div class="fsv-mg-controls">
          <button type="button" class="fsv-mg-btn is-primary" id="fsv-mbox-tap">轻哼补上这一音（或按 Space）</button>
          <span id="fsv-mbox-prog" class="fsv-mg-badge">已补缺音 0 / 4</span>
        </div>
        <p id="fsv-mbox-msg" class="fsv-mg-log">黄铜滚筒会弹奏《You and Me》的八音盒前拍。当发光的「缺齿空位」划过右侧音梳线时，轻点替她补上这个音。</p>
      `,
      { maxW: 610 },
    );

    const cv = wrap.querySelector('#fsv-mbox-cv');
    const ctx = cv.getContext('2d');
    const tapBtn = wrap.querySelector('#fsv-mbox-tap');
    const progEl = wrap.querySelector('#fsv-mbox-prog');
    const msgEl = wrap.querySelector('#fsv-mbox-msg');

    let beatPos = 0;
    let lastBeat = 0;
    let filledCount = 0;
    let completed = false;
    const playLineX = 412;

    function spawnSparks(x, y, col = '#ffd984') {
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 0.8 + Math.random() * 2.2;
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.8, life: 1.0, col });
      }
    }

    function attemptFillNote() {
      if (completed) return;
      // 找到离播放线最近的未补缺音
      let best = null;
      let bestDiff = 99;
      for (const n of melodyNotes) {
        if (!n.missing || n.filled) continue;
        let d = Math.abs(n.beat - beatPos);
        d = Math.min(d, Math.abs(d - loopLen));
        if (d < bestDiff) { bestDiff = d; best = n; }
      }
      if (best && bestDiff <= 0.78) {
        best.filled = true;
        filledCount += 1;
        toothGlow[best.tooth] = 1.0;
        playMiniSfx('music_note', best.freq);
        const ny = 30 + best.tooth * 16;
        spawnSparks(playLineX, ny, '#ffe294');
        progEl.textContent = `已补缺音 ${filledCount} / 4`;
        if (filledCount >= 4) {
          completed = true;
          tapBtn.disabled = true;
          tapBtn.classList.add('is-done');
          tapBtn.textContent = '旋律已补完整';
          engine.markMinigameDone('music_note');
          engine.recordAttitude('comfort', { peace: 2 });
          msgEl.textContent = '四个空缺的铜齿全部补上了。完整的《You and Me》流淌出来，莉娜在远处轻声笑：“你补上了。”';
          [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            setTimeout(() => playMiniSfx('music_note', f), 160 + idx * 140);
          });
        } else {
          msgEl.textContent = `清脆的一声落进旋律缺口——还差 ${4 - filledCount} 个音。`;
        }
      } else {
        playMiniSfx('pen_tick');
        msgEl.textContent = '稍微早了一点点，等发光的金圈接近右侧音梳拨片时再轻哼。';
      }
    }

    tapBtn.addEventListener('click', (e) => { e.stopPropagation(); attemptFillNote(); });
    cv.addEventListener('pointerdown', (e) => { e.stopPropagation(); attemptFillNote(); });
    const onKey = (e) => { if (e.code === 'Space') { e.preventDefault(); attemptFillNote(); } };
    window.addEventListener('keydown', onKey);
    addCleanup(() => window.removeEventListener('keydown', onKey));

    let rafId = 0;
    const renderBox = () => {
      if (!document.body.contains(wrap)) return;
      lastBeat = beatPos;
      beatPos = (beatPos + 0.026) % loopLen;

      // 自动弹奏滚筒上已有的铜针音符
      for (const n of melodyNotes) {
        const crossed = (lastBeat <= n.beat && beatPos >= n.beat)
          || (lastBeat > beatPos && (n.beat >= lastBeat || n.beat <= beatPos));
        if (crossed) {
          if (!n.missing || n.filled) {
            toothGlow[n.tooth] = 1.0;
            playMiniSfx('music_note', n.freq);
            spawnSparks(playLineX, 30 + n.tooth * 16, n.filled ? '#ffe294' : '#d6b06e');
          }
        }
      }

      const w = cv.width, h = cv.height;
      ctx.fillStyle = '#18120e';
      ctx.fillRect(0, 0, w, h);

      // 左侧黄铜旋转滚筒主体
      const cylGrad = ctx.createLinearGradient(0, 16, 0, h - 16);
      cylGrad.addColorStop(0, '#5a4222');
      cylGrad.addColorStop(0.28, '#9b7740');
      cylGrad.addColorStop(0.54, '#cca55e');
      cylGrad.addColorStop(0.82, '#7d5b2d');
      cylGrad.addColorStop(1, '#3d2a14');
      ctx.fillStyle = cylGrad;
      ctx.fillRect(20, 18, playLineX - 24, h - 36);
      ctx.strokeStyle = '#d7b272';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(20, 18, playLineX - 24, h - 36);

      // 滚筒横向音轨细线
      ctx.strokeStyle = 'rgba(42, 26, 12, 0.28)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 12; i++) {
        const y = 30 + i * 16;
        ctx.beginPath(); ctx.moveTo(22, y); ctx.lineTo(playLineX - 4, y); ctx.stroke();
      }

      // 音符铜针与发光缺齿空位向右滚向音梳拨片线
      for (const n of melodyNotes) {
        let delta = n.beat - beatPos;
        if (delta < -1.2) delta += loopLen;
        if (delta > loopLen - 1.2) delta -= loopLen;
        const x = playLineX - delta * 68;
        if (x < 24 || x > playLineX + 16) continue;
        const y = 30 + n.tooth * 16;
        if (n.missing && !n.filled) {
          const near = Math.abs(delta) < 0.72;
          ctx.save();
          ctx.strokeStyle = near ? '#fff2be' : '#f2c772';
          ctx.lineWidth = near ? 2.6 : 1.8;
          ctx.setLineDash([3, 2]);
          ctx.beginPath(); ctx.arc(x, y, near ? 9 : 7, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          if (near) {
            ctx.fillStyle = 'rgba(255, 232, 162, 0.25)';
            ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        } else {
          ctx.fillStyle = n.filled ? '#fff0ba' : '#2f2010';
          ctx.beginPath(); ctx.arc(x, y, n.filled ? 5.2 : 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#f8e6bd';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // 拨片触发判定线
      ctx.strokeStyle = 'rgba(255, 236, 186, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(playLineX, 14); ctx.lineTo(playLineX, h - 14); ctx.stroke();

      // 右侧 12 枚真实长度递减钢质音梳琴齿
      for (let i = 0; i < 12; i++) {
        toothGlow[i] *= 0.88;
        const y = 30 + i * 16;
        const tLen = 114 - i * 4.5;
        const vib = toothGlow[i] * Math.sin(performance.now() * 0.08 + i) * 2.2;
        ctx.fillStyle = toothGlow[i] > 0.15 ? '#ffe7aa' : '#aeb5be';
        ctx.fillRect(playLineX + 4, y - 3.5 + vib, tLen, 7);
        ctx.fillStyle = '#3c342b';
        ctx.fillRect(playLineX + 4 + tLen, y - 5, 16, 10);
      }

      // 星尘火花
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx; sp.y += sp.vy; sp.life -= 0.035;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.col;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.4 * sp.life, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(renderBox);
    };
    rafId = requestAnimationFrame(renderBox);
    addCleanup(() => cancelAnimationFrame(rafId));
  }

  // ── 4. 关键抉择二选一纸签弹窗（2026-12-17 定版：问 / 不问）───────────────────
  function openKeyChoice(choiceId, { onAfter = null } = {}) {
    const cfg = KEY_CHOICES[choiceId];
    if (!cfg) return;
    const wrap = makeShell(
      cfg.title,
      '这一夜的选择',
      `
        <p style="font-size:14.5px;line-height:1.85;margin:0 0 14px;color:#3d2b18;">${cfg.prompt}</p>
        <div id="fsv-kc-opts" style="display:flex;flex-direction:column;gap:9px;"></div>
        <p id="fsv-kc-reply" style="font-size:14px;line-height:1.82;margin:12px 0 0;color:#5c3a1a;display:none;"></p>
      `,
      { maxW: 520, parchment: true },
    );
    const optsEl = wrap.querySelector('#fsv-kc-opts');
    const replyEl = wrap.querySelector('#fsv-kc-reply');

    for (const opt of cfg.options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fsv-jbtn';
      btn.style.cssText = 'text-align:left;padding:11px 14px;border-radius:3px;color:#2e1f12;border:1px solid rgba(138,100,48,0.45);background:rgba(255,250,238,0.86);';
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        optsEl.style.display = 'none';
        replyEl.textContent = opt.reply;
        replyEl.style.display = 'block';
        engine.recordChoice(choiceId, opt.id, {
          attitude: opt.attitude,
          delta: opt.delta,
        });
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'fsv-jbtn is-primary';
        okBtn.style.cssText = 'margin-top:12px;color:#2e1f12;border-color:#8c5e24;background:rgba(206,162,90,0.32);';
        okBtn.textContent = '继续';
        okBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          closeActive();
          onAfter?.(opt);
        });
        wrap.querySelector('.fsv-mini-body').appendChild(okBtn);
      });
      optsEl.appendChild(btn);
    }
  }

  function openCustomChoice({ kicker = '这一夜', title = '', prompt = '', options = [], onDone = null } = {}) {
    if (!Array.isArray(options) || !options.length) return;
    const wrap = makeShell(
      title,
      kicker,
      `
        <p style="font-size:14.5px;line-height:1.85;margin:0 0 14px;color:#3d2b18;">${prompt}</p>
        <div id="fsv-cc-opts" style="display:flex;flex-direction:column;gap:9px;"></div>
        <p id="fsv-cc-reply" style="font-size:14px;line-height:1.82;margin:12px 0 0;color:#5c3a1a;display:none;"></p>
      `,
      { maxW: 520, parchment: true },
    );
    const optsEl = wrap.querySelector('#fsv-cc-opts');
    const replyEl = wrap.querySelector('#fsv-cc-reply');
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fsv-jbtn';
      btn.style.cssText = 'text-align:left;padding:11px 14px;border-radius:3px;color:#2e1f12;border:1px solid rgba(138,100,48,0.45);background:rgba(255,250,238,0.86);';
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        optsEl.style.display = 'none';
        replyEl.textContent = opt.reply || '';
        replyEl.style.display = 'block';
        try { opt.onSelect?.(); } catch (_) {}
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'fsv-jbtn is-primary';
        okBtn.style.cssText = 'margin-top:12px;color:#2e1f12;border-color:#8c5e24;background:rgba(206,162,90,0.32);';
        okBtn.textContent = '继续';
        okBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          closeActive();
          onDone?.(opt);
        });
        wrap.querySelector('.fsv-mini-body').appendChild(okBtn);
      });
      optsEl.appendChild(btn);
    }
  }

  // ── 5. 最后一页组装台（1960s 铜版画典藏藏书票末页：手绘测绘师提灯轮廓 + 钢笔压感签名 + 5 件标本钥匙 + 书脊原句 + 问莉娜 + 晨曦/雪夜双抉择牌）──
  function ensureLastPageStyle() {
    if (document.getElementById('fsv-lastpage-style')) return;
    const st = document.createElement('style');
    st.id = 'fsv-lastpage-style';
    st.textContent = `
      .fsv-lp-card {
        position: relative;
        font-family: var(--font-serif, "Songti SC", "Noto Serif SC", Georgia, serif);
      }
      .fsv-lp-lead {
        font-size: 12.6px; line-height: 1.65; margin: 0 0 9px; color: #4b3826;
        white-space: pre-line; letter-spacing: 0.02em;
      }
      .fsv-lp-stage {
        position: relative; width: 100%; height: clamp(154px, 27dvh, 202px);
        background:
          radial-gradient(ellipse at 50% 44%, rgba(255, 252, 244, 0.94), rgba(235, 221, 194, 0.88)),
          url('./assets/ui/paper_grain.webp') center/240px repeat;
        border: 1px solid #9f793f;
        box-shadow: inset 0 0 0 4px rgba(249, 241, 224, 0.72), inset 0 0 0 5px rgba(159, 121, 63, 0.42), 0 8px 24px rgba(52, 34, 14, 0.14);
        border-radius: 2px; overflow: hidden; margin-bottom: 10px; touch-action: none;
      }
      .fsv-lp-stage::before {
        content: ""; position: absolute; left: 10px; top: 10px; bottom: 10px; width: 1px;
        border-left: 1px dashed rgba(138, 96, 48, 0.34); pointer-events: none;
      }
      .fsv-lp-corner {
        position: absolute; width: 18px; height: 18px; pointer-events: none; opacity: 0.62;
      }
      .fsv-lp-corner.tl { left: 8px; top: 8px; border-top: 1.5px solid #8f6730; border-left: 1.5px solid #8f6730; }
      .fsv-lp-corner.tr { right: 8px; top: 8px; border-top: 1.5px solid #8f6730; border-right: 1.5px solid #8f6730; }
      .fsv-lp-corner.bl { left: 8px; bottom: 8px; border-bottom: 1.5px solid #8f6730; border-left: 1.5px solid #8f6730; }
      .fsv-lp-corner.br { right: 8px; bottom: 8px; border-bottom: 1.5px solid #8f6730; border-right: 1.5px solid #8f6730; }
      .fsv-lp-plate-tag {
        position: absolute; left: 16px; top: 10px; pointer-events: none;
        font-family: Georgia, serif; font-style: italic; font-size: 10.5px;
        letter-spacing: 0.18em; color: rgba(124, 88, 42, 0.74);
      }
      .fsv-lp-count {
        position: absolute; right: 14px; top: 10px; pointer-events: none;
        padding: 2px 9px; border-radius: 2px;
        background: rgba(252, 245, 230, 0.86); border: 1px solid rgba(154, 114, 54, 0.45);
        font-size: 11px; letter-spacing: 0.08em; color: #67461d;
      }
      .fsv-lp-hint {
        position: absolute; left: 50%; bottom: 7px; transform: translateX(-50%);
        pointer-events: none; white-space: nowrap;
        font-size: 11px; letter-spacing: 0.10em; color: rgba(120, 86, 44, 0.78);
      }
      .fsv-lp-tools {
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        margin-bottom: 10px; padding: 0 2px;
      }
      .fsv-lp-tray {
        display: flex; gap: 6px; flex-wrap: wrap; align-items: center;
      }
      .fsv-lp-keybtn {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 4px 10px; border-radius: 2px;
        border: 1px solid rgba(158, 120, 62, 0.45);
        background: rgba(255, 250, 239, 0.84);
        color: #412d1a; font-family: inherit; font-size: 11.5px; letter-spacing: 0.04em;
        cursor: pointer; transition: all 0.2s ease;
      }
      .fsv-lp-keybtn:hover { border-color: #8f6528; background: #fff9eb; transform: translateY(-1px); }
      .fsv-lp-keybtn.is-on {
        border-color: #8c5f22; background: linear-gradient(180deg, rgba(204, 160, 86, 0.30), rgba(176, 128, 56, 0.20));
        color: #2b1a0c; font-weight: 600;
        box-shadow: inset 0 1px 0 rgba(255, 248, 230, 0.6);
      }
      .fsv-lp-mini-links {
        display: inline-flex; align-items: center; gap: 12px; flex-wrap: wrap;
      }
      .fsv-lp-linkbtn {
        display: inline-flex; align-items: center; gap: 4px;
        background: transparent; border: none; border-bottom: 1px dashed rgba(138, 100, 48, 0.50);
        padding: 2px 2px 3px; color: #5b4022; font-family: inherit; font-size: 11.5px;
        letter-spacing: 0.06em; cursor: pointer; transition: color 0.18s, border-color 0.18s;
      }
      .fsv-lp-linkbtn:hover { color: #2a1809; border-bottom-color: #8b5d20; }
      .fsv-lp-lena-note {
        display: none; padding: 8px 12px; margin-bottom: 10px;
        background: linear-gradient(90deg, rgba(168, 124, 58, 0.14), rgba(168, 124, 58, 0.04));
        border-left: 2.5px solid #9c6e2c; border-radius: 0 2px 2px 0;
        font-size: 12.5px; line-height: 1.72; color: #3c2815;
      }
      .fsv-lp-ritual-row {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
        margin-bottom: 10px;
      }
      .fsv-lp-ritual-btn {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 9px 13px; border-radius: 2px; text-align: left;
        border: 1px solid rgba(154, 114, 54, 0.48);
        background: linear-gradient(180deg, rgba(255, 251, 242, 0.88), rgba(242, 230, 206, 0.78));
        color: #352312; font-family: inherit; cursor: pointer;
        transition: border-color 0.2s, background 0.2s, transform 0.2s;
      }
      .fsv-lp-ritual-btn:hover {
        border-color: #8f6120; background: linear-gradient(180deg, #fffcf4, #f2e2c2);
        transform: translateY(-1px);
      }
      .fsv-lp-ritual-btn .rl-k { display: block; font-size: 10px; letter-spacing: 0.18em; color: #8c6430; }
      .fsv-lp-ritual-btn .rl-t { display: block; font-size: 13px; font-weight: 600; letter-spacing: 0.05em; margin-top: 2px; }
      .fsv-lp-ritual-btn .rl-arrow { font-size: 13px; color: #966a2e; opacity: 0.8; }
      .fsv-lp-spine {
        display: none; position: relative; padding: 11px 14px 11px 18px; margin-bottom: 10px;
        background: linear-gradient(180deg, rgba(124, 88, 40, 0.10), rgba(124, 88, 40, 0.05));
        border-top: 1px solid rgba(154, 112, 50, 0.42);
        border-bottom: 1px solid rgba(154, 112, 50, 0.42);
        font-size: 12px; line-height: 1.78; color: #382515;
      }
      .fsv-lp-spine::before {
        content: ""; position: absolute; left: 6px; top: 8px; bottom: 8px; width: 2px;
        border-left: 2px dotted rgba(142, 52, 38, 0.55);
      }
      .fsv-lp-ask-reply {
        display: none; padding: 10px 14px; margin-bottom: 11px;
        background: linear-gradient(180deg, rgba(22, 33, 52, 0.08), rgba(22, 33, 52, 0.03));
        border-left: 2.5px solid #4e6688;
        font-size: 12.8px; line-height: 1.78; color: #243144; font-style: italic;
      }
      .fsv-lp-choices {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
        margin-top: 4px;
      }
      .fsv-lp-choice {
        position: relative; display: flex; flex-direction: column; justify-content: space-between;
        padding: 12px 14px 10px; border-radius: 2px; text-align: left; cursor: pointer;
        font-family: inherit; transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
        overflow: hidden;
      }
      .fsv-lp-choice:hover { transform: translateY(-2px); }
      .fsv-lp-choice--close {
        background:
          radial-gradient(ellipse at 88% 18%, rgba(238, 192, 116, 0.24), transparent 60%),
          linear-gradient(165deg, #332215 0%, #21160e 100%);
        border: 1px solid rgba(226, 182, 108, 0.68);
        color: #fdf4e3;
        box-shadow: 0 10px 26px rgba(36, 22, 10, 0.34), inset 0 1px 0 rgba(255, 232, 186, 0.22);
      }
      .fsv-lp-choice--close:hover {
        border-color: #f3ce88;
        box-shadow: 0 14px 32px rgba(48, 28, 10, 0.45), inset 0 1px 0 rgba(255, 238, 198, 0.35);
      }
      .fsv-lp-choice--turn {
        background:
          radial-gradient(ellipse at 88% 18%, rgba(138, 182, 238, 0.20), transparent 62%),
          linear-gradient(165deg, #162238 0%, #0d1524 100%);
        border: 1px solid rgba(162, 192, 232, 0.46);
        color: #edf3fb;
        box-shadow: 0 10px 26px rgba(8, 16, 32, 0.36), inset 0 1px 0 rgba(212, 228, 250, 0.16);
      }
      .fsv-lp-choice--turn:hover {
        border-color: rgba(196, 220, 250, 0.80);
        box-shadow: 0 14px 32px rgba(8, 18, 38, 0.48), inset 0 1px 0 rgba(224, 238, 255, 0.28);
      }
      .fsv-lp-ch-head {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-bottom: 6px;
      }
      .fsv-lp-ch-kicker {
        font-size: 10px; letter-spacing: 0.24em; opacity: 0.78;
      }
      .fsv-lp-choice--close .fsv-lp-ch-kicker { color: #ebc784; }
      .fsv-lp-choice--turn .fsv-lp-ch-kicker { color: #a9c6eb; }
      .fsv-lp-seal-dot {
        width: 24px; height: 24px; border-radius: 50%; flex-shrink: 0;
        background: url('./assets/ui/wax_seal.webp') center/cover no-repeat;
        box-shadow: 0 2px 6px rgba(0,0,0,0.45);
      }
      .fsv-lp-snow-mark {
        width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center;
        color: rgba(186, 214, 248, 0.85);
      }
      .fsv-lp-ch-title {
        font-size: 17px; font-weight: 500; letter-spacing: 0.14em; margin-bottom: 5px;
      }
      .fsv-lp-ch-desc {
        font-size: 11.8px; line-height: 1.62; opacity: 0.86;
      }
      .fsv-lp-ch-cost {
        margin-top: 8px; padding-top: 6px;
        border-top: 1px dashed rgba(255, 255, 255, 0.18);
        font-size: 10.8px; letter-spacing: 0.04em; opacity: 0.72;
      }
      .fsv-lp-specimen {
        position: absolute; transform: translate(-50%, -50%);
        display: inline-flex; align-items: center; gap: 4px;
        padding: 3px 9px 3px 7px; border-radius: 2px;
        background: rgba(255, 251, 240, 0.94);
        border: 1px solid #9d7539;
        font-size: 11px; color: #312011; white-space: nowrap;
        box-shadow: 0 3px 10px rgba(72, 48, 18, 0.22);
      }
      .fsv-lp-specimen::before {
        content: ""; width: 5px; height: 5px; border-radius: 50%;
        background: #9c342b; flex-shrink: 0;
      }
      @media (max-width: 560px) {
        .fsv-lp-ritual-row, .fsv-lp-choices { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(st);
  }

  function buildEngravingSilhouetteSvg() {
    // 1960s 北欧建筑测绘手稿与铜版画风格：穿毛呢翻领大衣、系微风围巾、右手提复古小铜灯的青年测绘师埃利亚斯空心点划线剪影
    return `
      <svg viewBox="0 0 520 220" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id="fsvLanternHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#e5a64b" stop-opacity="0.34"/>
            <stop offset="55%" stop-color="#d89236" stop-opacity="0.11"/>
            <stop offset="100%" stop-color="#d89236" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <!-- 远山折痕与测绘等高线（极淡背景层） -->
        <g stroke="#9b7a4c" stroke-opacity="0.22" stroke-width="0.9">
          <path d="M18 172 Q96 146 168 158 T322 150 T502 168"/>
          <path d="M26 186 Q128 164 218 174 T396 166 T496 184" stroke-dasharray="3 4"/>
          <path d="M44 134 L106 86 L154 118 L206 72 L248 108" stroke-opacity="0.16"/>
          <path d="M312 110 L368 68 L424 104 L478 82" stroke-opacity="0.16"/>
          <!-- 木桥远景细栏 -->
          <path d="M24 192 H198 M322 192 H496" stroke-opacity="0.26"/>
          <path d="M56 184 V194 M102 184 V194 M148 184 V194 M372 184 V194 M418 184 V194 M464 184 V194" stroke-opacity="0.22"/>
        </g>
        <!-- 微光星点与飘雪 -->
        <g fill="#9e7a48" fill-opacity="0.34">
          <circle cx="88" cy="46" r="1.4"/><circle cx="144" cy="34" r="1.1"/><circle cx="176" cy="58" r="1.6"/>
          <circle cx="352" cy="36" r="1.4"/><circle cx="408" cy="52" r="1.1"/><circle cx="446" cy="32" r="1.5"/>
          <circle cx="122" cy="74" r="1.0"/><circle cx="386" cy="76" r="1.2"/>
        </g>
        <!-- 提灯暖晕（右手侧） -->
        <circle cx="318" cy="146" r="34" fill="url(#fsvLanternHalo)"/>

        <!-- 中心主角：穿翻领冬大衣、系风中围巾、手提复古煤油灯的埃利亚斯铜版画点划线留白人像 -->
        <g stroke="#7a582e" stroke-linecap="round" stroke-linejoin="round">
          <!-- 淡淡的轮廓光晕底影 -->
          <path d="M260 28 C272 28 281 36 282 49 C283 58 278 68 271 72 L286 78 C299 83 308 96 312 116 L317 142 C317 145 312 147 308 144 L298 118 L294 166 L298 202 L222 202 L226 164 L222 118 L212 146 C209 149 204 147 204 143 L210 112 C214 94 223 82 236 78 L249 72 C242 68 238 58 239 49 C240 36 248 28 260 28 Z"
                fill="#f8eed9" fill-opacity="0.38" stroke="none"/>
          <!-- 头部与旅行毛呢软帽（侧 3/4 柔和比例） -->
          <path d="M241 44 C244 31 253 25 263 26 C273 27 280 34 281 44" stroke-width="1.35" stroke-dasharray="4 2.5"/>
          <path d="M234 45 Q260 39 286 46" stroke-width="1.45" stroke-opacity="0.72"/>
          <path d="M244 45 C243 56 247 67 256 70 C266 73 275 66 277 56 C278 51 278 48 277 45" stroke-width="1.4" stroke-dasharray="3.2 2.4"/>
          <!-- 围巾绕颈与随雪风飘起的长围巾尾 -->
          <path d="M245 71 Q260 77 275 71 Q278 79 272 83 Q258 88 244 82 Q241 76 245 71 Z" stroke-width="1.35" fill="#e6cfa4" fill-opacity="0.28"/>
          <path d="M246 82 C236 93 224 102 204 105 C215 110 227 109 239 99" stroke-width="1.25" stroke-dasharray="3 2"/>
          <path d="M204 105 L197 106 M206 108 L199 111" stroke-width="1.0" stroke-opacity="0.65"/>
          <!-- 翻领长款冬大衣轮廓（点划线留白，供玩家在其中写名） -->
          <path d="M244 80 L231 85 C219 90 212 103 208 122 L203 145 C202 150 208 153 212 149 L221 124" stroke-width="1.5" stroke-dasharray="4 3"/>
          <path d="M276 80 L289 85 C301 90 308 103 312 122 L316 141 C317 145 312 147 308 144 L299 124" stroke-width="1.5" stroke-dasharray="4 3"/>
          <!-- 大衣翻领与双排衣摆垂线 -->
          <path d="M247 83 L256 106 L260 98 L264 106 L273 83" stroke-width="1.15" stroke-opacity="0.62"/>
          <path d="M223 116 C220 144 218 174 216 202 M297 116 C300 144 302 174 304 202" stroke-width="1.55" stroke-dasharray="4.5 3"/>
          <path d="M216 202 Q260 206 304 202" stroke-width="1.2" stroke-dasharray="3 3" stroke-opacity="0.65"/>
          <!-- 极淡大衣中缝与衣扣点 -->
          <path d="M260 105 V198" stroke-width="0.9" stroke-dasharray="2 4" stroke-opacity="0.32"/>
          <circle cx="255" cy="122" r="1.4" fill="#7a582e" fill-opacity="0.38" stroke="none"/>
          <circle cx="265" cy="122" r="1.4" fill="#7a582e" fill-opacity="0.38" stroke="none"/>
          <circle cx="255" cy="142" r="1.4" fill="#7a582e" fill-opacity="0.38" stroke="none"/>
          <circle cx="265" cy="142" r="1.4" fill="#7a582e" fill-opacity="0.38" stroke="none"/>
          <!-- 右手提着的复古小黄铜油灯（呼应桥头空钩与泰迪的灯） -->
          <g stroke="#8e6224" stroke-width="1.25">
            <path d="M312 142 C312 135 324 135 324 142"/>
            <path d="M311 143 H325 L322 146 H314 Z"/>
            <path d="M313 146 C310 152 311 159 314 162 H322 C325 159 326 152 323 146" fill="#f5c66c" fill-opacity="0.35"/>
            <path d="M312 162 H324 L326 168 H310 Z"/>
            <circle cx="318" cy="154" r="2.2" fill="#e59732" fill-opacity="0.72" stroke="none"/>
          </g>
        </g>

        <!-- 轮廓胸前极淡手写签名引导基准线 -->
        <line x1="214" y1="168" x2="306" y2="168" stroke="#9a7440" stroke-opacity="0.34" stroke-width="0.9" stroke-dasharray="2 3"/>
        <text x="260" y="162" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="18" fill="#8b6534" fill-opacity="0.22" letter-spacing="2">Elias</text>
      </svg>
    `;
  }

  function openLastPageAssembly({ data, state, script, onAskLena, onSaveAssembly, onChoose }) {
    ensureLastPageStyle();
    const lpScript = script || LAST_PAGE_SCRIPT;
    const userWish = (state?.memoryTexts?.wish_tag || '').trim() || '雪还没停';
    const placed = new Map();
    const defaultSlots = [
      { x: 15, y: 28, rot: -3.0 },
      { x: 84, y: 28, rot: 2.8 },
      { x: 16, y: 72, rot: 2.2 },
      { x: 84, y: 72, rot: -2.4 },
      { x: 31, y: 15, rot: -1.4 },
    ];
    (state.assemblyPlaced || []).forEach((it) => placed.set(it.id, it));

    const wrap = makeShell(
      data.promptTitle || '致一页前的你',
      data.promptKicker || '圣诞书 · 最后一页',
      `
        <div class="fsv-lp-card">
          <p class="fsv-lp-lead">${data.promptBody}</p>
          <div id="fsv-asm-stage" class="fsv-lp-stage">
            <span class="fsv-lp-corner tl"></span><span class="fsv-lp-corner tr"></span>
            <span class="fsv-lp-corner bl"></span><span class="fsv-lp-corner br"></span>
            ${buildEngravingSilhouetteSvg()}
            <canvas id="fsv-sig-canvas" width="520" height="220" style="position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;"></canvas>
            <div id="fsv-asm-items" style="position:absolute;inset:0;pointer-events:none;"></div>
            <span class="fsv-lp-plate-tag">EX-LIBRIS · 1965</span>
            <span id="fsv-asm-count" class="fsv-lp-count">已留物件 · 0 / 5</span>
            <span class="fsv-lp-hint">在轮廓中蘸墨写下名字 · 0–5 件物件任选摆放</span>
          </div>

          <div class="fsv-lp-tools">
            <div id="fsv-asm-tray" class="fsv-lp-tray"></div>
            <div class="fsv-lp-mini-links">
              <button type="button" id="fsv-place-all-btn" class="fsv-lp-linkbtn">${MINI_ICONS.sparkles}<span>一键摆齐</span></button>
              <button type="button" id="fsv-sig-clear" class="fsv-lp-linkbtn"><span>擦重写名</span></button>
              <button type="button" id="fsv-export-page-btn" class="fsv-lp-linkbtn">${MINI_ICONS.scroll}<span>存为藏书票</span></button>
            </div>
          </div>

          <div id="fsv-asm-lena-line" class="fsv-lp-lena-note"></div>

          <div class="fsv-lp-ritual-row">
            <button type="button" id="fsv-toggle-spine-btn" class="fsv-lp-ritual-btn">
              <span>
                <span class="rl-k">二十一岁缝线</span>
                <span class="rl-t">翻看书脊原句与图册续句</span>
              </span>
              <span class="rl-arrow">→</span>
            </button>
            <button type="button" id="fsv-ask-lena-btn" class="fsv-lp-ritual-btn">
              <span>
                <span class="rl-k">落笔之前</span>
                <span class="rl-t">先问莉娜：“你想合上吗？”</span>
              </span>
              <span class="rl-arrow">→</span>
            </button>
          </div>

          <div id="fsv-spine-box" class="fsv-lp-spine">
            <div><strong>童年图册扉页：</strong>「${lpScript.atlasFrontLine}」 → <strong>成年续句：</strong>「${lpScript.atlasAdultReply}」</div>
            <div style="margin-top:4px;"><strong>二十一岁书脊原句：</strong>${lpScript.spineOriginalLine}</div>
            <div style="margin-top:4px;color:#822c22;"><strong>埃利亚斯：</strong>“${lpScript.confessionLine}”</div>
          </div>

          <div id="fsv-ask-lena-reply" class="fsv-lp-ask-reply"></div>

          <div class="fsv-lp-choices">
            <button type="button" id="fsv-final-close" class="fsv-lp-choice fsv-lp-choice--close">
              <div>
                <div class="fsv-lp-ch-head">
                  <span class="fsv-lp-ch-kicker">ENDING I · 12:00 晨曦</span>
                  <span class="fsv-lp-seal-dot" aria-hidden="true"></span>
                </div>
                <div class="fsv-lp-ch-title">合上书</div>
                <div class="fsv-lp-ch-desc">在轮廓里描下名字，把铜灯挂回桥头空钩，迎向十二点整的晨曦融雪。</div>
              </div>
              <div class="fsv-lp-ch-cost">代价：她的声音不再在雪谷出现</div>
            </button>
            <button type="button" id="fsv-final-turn" class="fsv-lp-choice fsv-lp-choice--turn">
              <div>
                <div class="fsv-lp-ch-head">
                  <span class="fsv-lp-ch-kicker">ENDING II · 23:47 雪夜</span>
                  <span class="fsv-lp-snow-mark" aria-hidden="true">${MINI_ICONS.snowball_confetti}</span>
                </div>
                <div class="fsv-lp-ch-title">再翻一页</div>
                <div class="fsv-lp-ch-desc">掀开翻页风暴留在二十三点四十七分，替书外白发老人再留一夜暖灯。</div>
              </div>
              <div class="fsv-lp-ch-cost">代价：泰迪灯油见底，真雪永不融化</div>
            </button>
          </div>
        </div>
      `,
      { maxW: 680, parchment: true },
    );

    const sigCv = wrap.querySelector('#fsv-sig-canvas');
    const sigCtx = sigCv.getContext('2d');
    const itemsLayer = wrap.querySelector('#fsv-asm-items');
    const trayEl = wrap.querySelector('#fsv-asm-tray');
    const countEl = wrap.querySelector('#fsv-asm-count');
    const lenaLineEl = wrap.querySelector('#fsv-asm-lena-line');
    const spineBoxEl = wrap.querySelector('#fsv-spine-box');

    // 蘸水钢笔铁胆墨水压感笔触模拟（速度越慢墨迹略厚，收笔轻锐）
    sigCtx.strokeStyle = '#3a2210';
    sigCtx.lineCap = 'round';
    sigCtx.lineJoin = 'round';
    sigCtx.shadowColor = 'rgba(58, 34, 16, 0.16)';
    sigCtx.shadowBlur = 1.2;
    let drawing = false;
    let hasStroke = false;
    let lastPt = null;
    let lastTs = 0;

    function ptFromEvt(ev) {
      const r = sigCv.getBoundingClientRect();
      return {
        x: ((ev.clientX - r.left) / Math.max(1, r.width)) * sigCv.width,
        y: ((ev.clientY - r.top) / Math.max(1, r.height)) * sigCv.height,
      };
    }
    sigCv.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      drawing = true;
      hasStroke = true;
      sigCv.setPointerCapture?.(e.pointerId);
      lastPt = ptFromEvt(e);
      lastTs = performance.now();
      sigCtx.fillStyle = '#3a2210';
      sigCtx.beginPath();
      sigCtx.arc(lastPt.x, lastPt.y, 1.4, 0, Math.PI * 2);
      sigCtx.fill();
    });
    sigCv.addEventListener('pointermove', (e) => {
      if (!drawing || !lastPt) return;
      const p = ptFromEvt(e);
      const now = performance.now();
      const dist = Math.hypot(p.x - lastPt.x, p.y - lastPt.y);
      const speed = dist / Math.max(8, now - lastTs);
      sigCtx.lineWidth = Math.max(1.5, Math.min(3.3, 3.0 - speed * 1.1));
      sigCtx.beginPath();
      sigCtx.moveTo(lastPt.x, lastPt.y);
      sigCtx.lineTo(p.x, p.y);
      sigCtx.stroke();
      lastPt = p;
      lastTs = now;
    });
    const endDraw = () => { drawing = false; lastPt = null; };
    sigCv.addEventListener('pointerup', endDraw);
    sigCv.addEventListener('pointercancel', endDraw);

    function showLenaArtifactLine(def) {
      if (!lenaLineEl || !def) return;
      const extraWish = def.id === 'wish_tag' ? `（你的愿望：「${userWish}」）` : '';
      const ico = MINI_ICONS[def.id] || MINI_ICONS.snowball_confetti;
      lenaLineEl.innerHTML = `${ico} <strong>${def.name}</strong> · 莉娜：${def.lenaLine || ''}${extraWish}`;
      lenaLineEl.style.display = 'block';
    }

    function renderPlaced() {
      itemsLayer.innerHTML = '';
      for (const it of placed.values()) {
        const def = MEMORY_ARTIFACTS.find((m) => m.id === it.id);
        if (!def) continue;
        const tag = document.createElement('div');
        const rot = typeof it.rot === 'number' ? it.rot : 0;
        tag.className = 'fsv-lp-specimen';
        tag.style.cssText = `left:${it.x}%;top:${it.y}%;transform:translate(-50%,-50%) rotate(${rot}deg);`;
        tag.innerHTML = `${MINI_ICONS[def.id] || ''}<span>${def.name}</span>`;
        itemsLayer.appendChild(tag);
      }
      if (countEl) {
        countEl.textContent = placed.size === 0
          ? '已留物件 · 0 / 5（可空页落笔）'
          : `已留物件 · ${placed.size} / ${MEMORY_ARTIFACTS.length}`;
      }
      if (spineBoxEl && placed.size >= MEMORY_ARTIFACTS.length) {
        spineBoxEl.style.display = 'block';
      }
      trayEl.innerHTML = '';
      MEMORY_ARTIFACTS.forEach((def, idx) => {
        const on = placed.has(def.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `fsv-lp-keybtn${on ? ' is-on' : ''}`;
        btn.innerHTML = `<span>${on ? '✓' : '+'}</span>${MINI_ICONS[def.id] || ''}<span>${def.name}</span>`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (placed.has(def.id)) {
            placed.delete(def.id);
          } else {
            const sl = defaultSlots[idx % defaultSlots.length];
            placed.set(def.id, { id: def.id, x: sl.x, y: sl.y, rot: sl.rot });
            showLenaArtifactLine(def);
          }
          renderPlaced();
        });
        trayEl.appendChild(btn);
      });
    }
    renderPlaced();

    wrap.querySelector('#fsv-place-all-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      MEMORY_ARTIFACTS.forEach((def, idx) => {
        if (!placed.has(def.id)) {
          const sl = defaultSlots[idx % defaultSlots.length];
          placed.set(def.id, { id: def.id, x: sl.x, y: sl.y, rot: sl.rot });
        }
      });
      showLenaArtifactLine(MEMORY_ARTIFACTS[0]);
      if (spineBoxEl) spineBoxEl.style.display = 'block';
      renderPlaced();
    });

    wrap.querySelector('#fsv-toggle-spine-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (!spineBoxEl) return;
      spineBoxEl.style.display = spineBoxEl.style.display === 'none' ? 'block' : 'none';
    });

    wrap.querySelector('#fsv-sig-clear').addEventListener('click', (e) => {
      e.stopPropagation();
      sigCtx.clearRect(0, 0, sigCv.width, sigCv.height);
      hasStroke = false;
    });

    wrap.querySelector('#fsv-ask-lena-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const repEl = wrap.querySelector('#fsv-ask-lena-reply');
      repEl.textContent = onAskLena?.() || '';
      repEl.style.display = 'block';
    });

    wrap.querySelector('#fsv-export-page-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const outCv = document.createElement('canvas');
      outCv.width = 960;
      outCv.height = 640;
      const octx = outCv.getContext('2d');
      octx.fillStyle = '#0e1728';
      octx.fillRect(0, 0, 960, 640);
      octx.fillStyle = '#f4ead4';
      octx.fillRect(36, 32, 888, 576);
      octx.strokeStyle = '#9f793f';
      octx.lineWidth = 2.5;
      octx.strokeRect(50, 46, 860, 548);
      octx.strokeStyle = 'rgba(159, 121, 63, 0.45)';
      octx.lineWidth = 1;
      octx.strokeRect(58, 54, 844, 532);
      octx.fillStyle = '#3b2614';
      octx.font = '600 25px Georgia, "Songti SC", serif';
      octx.textAlign = 'center';
      octx.fillText(`EX-LIBRIS · 圣诞书《${lpScript.title}》`, 480, 102);
      octx.font = '14.5px Georgia, "Songti SC", serif';
      octx.fillStyle = '#6e502d';
      octx.fillText(`${lpScript.tagline} · 五枚雪花蜡印 · ${new Date().toISOString().slice(0, 10)} · 愿望：${userWish}`, 480, 134);
      // 绘制签名与摆件
      octx.drawImage(sigCv, 140, 168, 680, 288);
      for (const it of placed.values()) {
        const def = MEMORY_ARTIFACTS.find((m) => m.id === it.id);
        if (!def) continue;
        octx.fillStyle = '#4a3118';
        octx.font = '17px Georgia, "Songti SC", serif';
        octx.fillText(`• ${def.name}`, 140 + (it.x / 100) * 680, 168 + (it.y / 100) * 288);
      }
      octx.fillStyle = '#7e5928';
      octx.font = 'italic 20px Georgia, "Songti SC", serif';
      octx.fillText(lpScript.closingRewriteLine, 480, 546);
      const a = document.createElement('a');
      a.href = outCv.toDataURL('image/png');
      a.download = 'first-snow-valley-exlibris.png';
      a.click();
    });

    const finalize = (choice) => {
      // 0–5 件任选摆放，尊重玩家留白，绝不强制自动补满
      onSaveAssembly?.({
        placed: Array.from(placed.values()),
        signatureDataUrl: hasStroke ? sigCv.toDataURL('image/png') : null,
      });
      closeActive();
      onChoose?.(choice);
    };

    const cardBoxEl = wrap.querySelector('.fsv-mini-card') || wrap;
    const burnClose = attachPaperEdgeBurnHold(wrap.querySelector('#fsv-final-close'), cardBoxEl, {
      holdMs: 820,
      accent: 'close',
      onCommit: () => finalize('close_book'),
    });
    const burnTurn = attachPaperEdgeBurnHold(wrap.querySelector('#fsv-final-turn'), cardBoxEl, {
      holdMs: 820,
      accent: 'turn',
      onCommit: () => finalize('turn_page'),
    });
    if (typeof window !== 'undefined' && window.__fsvLeibox2) {
      window.__fsvLeibox2.previewActiveBurn = (p) => burnClose?.previewBurnProgress?.(p) ?? 0;
    }
  }

  return {
    openTheodoliteSurvey,
    openPaperDollMemory,
    openRhythmOrClockMini,
    openKeyChoice,
    openCustomChoice,
    openLastPageAssembly,
    closeActive,
    isOpen: () => !!activeModal,
  };
}
