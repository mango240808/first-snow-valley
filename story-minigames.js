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

  function closeActive() {
    if (activeModal) {
      activeModal.remove();
      activeModal = null;
      onModalChange?.(false);
    }
  }

  function makeShell(title, kicker, bodyHtml, { maxW = 580, parchment = false } = {}) {
    closeActive();
    const wrap = document.createElement('div');
    wrap.className = 'fsv-mini-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:172;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(5,9,18,0.84);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);';
    const cardBg = parchment
      ? "background:linear-gradient(165deg,rgba(246,238,222,0.80),rgba(234,221,196,0.85)),url('./assets/ui/paper_grain.webp') center/280px repeat;color:#2b1f15;border:1px solid #a88248;border-radius:3px;box-shadow:0 32px 84px rgba(0,0,0,0.74);"
      : 'background:linear-gradient(180deg,rgba(14,20,32,0.96),rgba(8,13,22,0.98));color:#f3eadb;border-top:1px solid rgba(230,189,118,0.52);border-bottom:1px solid rgba(230,189,118,0.34);border-radius:2px;box-shadow:0 32px 84px rgba(0,0,0,0.76);';
    wrap.innerHTML = `
      <div class="fsv-mini-card" style="position:relative;width:min(${maxW}px,94vw);max-height:92dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:24px 26px 20px;${cardBg}">
        <button type="button" class="fsv-mini-x" aria-label="关闭" style="position:absolute;top:10px;right:12px;width:30px;height:30px;border:none;background:transparent;color:inherit;opacity:0.72;font-size:22px;cursor:pointer;">×</button>
        <div style="font-family:var(--font-serif,Georgia,serif);font-size:11px;letter-spacing:0.22em;color:${parchment ? '#8a6230' : '#e6bd76'};">${kicker}</div>
        <h3 style="margin:5px 0 12px;font-family:var(--font-serif,Georgia,serif);font-size:20px;font-weight:600;letter-spacing:0.06em;">${title}</h3>
        <div class="fsv-mini-body">${bodyHtml}</div>
      </div>
    `;
    wrap.querySelector('.fsv-mini-x').addEventListener('click', (e) => { e.stopPropagation(); closeActive(); });
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeActive(); });
    document.body.appendChild(wrap);
    activeModal = wrap;
    onModalChange?.(true);
    return wrap;
  }

  // ── 1. 测绘仪测量小游戏（三点测绘 → 桥段永远差一截） ───────────────────────
  function openTheodoliteSurvey() {
    const measured = new Set();
    const wrap = makeShell(
      '黄铜测绘仪 · 山谷等高线测绘',
      '第三年验证 · 桥段测量',
      `
        <canvas id="fsv-survey-cv" width="520" height="230" style="width:100%;height:auto;border-radius:10px;border:1px solid rgba(226,198,144,0.28);background:#151d30;display:block;margin-bottom:12px;"></canvas>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button type="button" class="fsv-jbtn" data-pt="cabin">📐 测绘木屋高程</button>
          <button type="button" class="fsv-jbtn" data-pt="ridge">🏔️ 测绘北岭山脊</button>
          <button type="button" class="fsv-jbtn" data-pt="bridge">🌉 测绘跨河木桥</button>
        </div>
        <div id="fsv-survey-log" style="font-size:13.5px;line-height:1.7;min-height:44px;color:#e9dfc9;">转动黄铜照准部，依次对准三处地标记录等高线。</div>
      `,
    );
    const cv = wrap.querySelector('#fsv-survey-cv');
    const ctx = cv.getContext('2d');
    const logEl = wrap.querySelector('#fsv-survey-log');

    function redraw() {
      ctx.fillStyle = '#f2e8d4';
      ctx.fillRect(0, 0, cv.width, cv.height);
      // 淡网格与等高线
      ctx.strokeStyle = 'rgba(130,104,68,0.16)';
      ctx.lineWidth = 1;
      for (let x = 20; x < cv.width; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cv.height); ctx.stroke(); }
      for (let y = 20; y < cv.height; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cv.width, y); ctx.stroke(); }

      // 河道
      ctx.fillStyle = 'rgba(116,158,196,0.28)';
      ctx.beginPath();
      ctx.moveTo(220, 0); ctx.quadraticCurveTo(260, 115, 210, 230);
      ctx.lineTo(295, 230); ctx.quadraticCurveTo(340, 115, 300, 0); ctx.closePath();
      ctx.fill();

      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#5d472f';
      ctx.fillText('初雪河', 246, 206);

      if (measured.has('cabin')) {
        ctx.strokeStyle = '#6c4223'; ctx.lineWidth = 2;
        ctx.strokeRect(72, 112, 54, 42);
        ctx.fillStyle = '#4a2e19'; ctx.fillText('木屋 1,624m ✓', 58, 170);
      }
      if (measured.has('ridge')) {
        ctx.strokeStyle = '#2d4b72'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(30, 56); ctx.lineTo(260, 38); ctx.lineTo(490, 58); ctx.stroke();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = '#9a6e38';
        ctx.beginPath(); ctx.moveTo(260, 12); ctx.lineTo(260, 74); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#2d4b72'; ctx.fillText('北岭直折线 !', 218, 28);
      }
      if (measured.has('bridge')) {
        // 桥段永远在河中央断开，差一截到不了对岸
        ctx.strokeStyle = '#8b2e26'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(132, 126); ctx.lineTo(256, 126); ctx.stroke();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(139,46,38,0.45)';
        ctx.beginPath(); ctx.moveTo(262, 126); ctx.lineTo(368, 126); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#8b2e26'; ctx.fillText('纸页中缝 · 差 4.2m', 238, 114);
        ctx.fillStyle = '#5f4b36'; ctx.fillText('对岸（空白）', 376, 130);
      }
    }
    redraw();

    wrap.querySelectorAll('[data-pt]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pt = btn.dataset.pt;
        measured.add(pt);
        redraw();
        if (pt === 'cabin') logEl.textContent = '木屋坐标闭合：1,624 m，门廊与壁炉尺寸严丝合缝。';
        else if (pt === 'ridge') {
          logEl.textContent = '北岭山脊线笔直得像拿尺子折出来的——测绘目镜里出现一道纸白折痕。';
          engine.addDoubt('stars_nailed', { silent: true });
        } else if (pt === 'bridge') {
          logEl.textContent = '跨河木桥的等高线画到河中央突然断了。无论重测几次，桥段永远差着最后四米到不了对岸。';
          engine.addDoubt('bridge_paper_edge', { silent: true });
        }
        if (measured.size === 3) {
          engine.markMinigameDone('survey');
          logEl.textContent += '（已记入测绘怀疑日志）';
        }
      });
    });
  }

  // ── 2. 纸偶回忆漫步（操控小纸偶埃利亚斯沿小路相遇挂灯）───────────────────────
  function openPaperDollMemory() {
    const st = engine.getState();
    const soloMode = st.year >= 4 || st.phase === 'truth' || st.phase === 'ending';
    const wrap = makeShell(
      soloMode ? '纸偶回忆 · 空着的位置' : '纸偶回忆 · 那年的雪夜小径',
      '茶几微缩剧场 · 纸偶漫步',
      `
        <canvas id="fsv-doll-cv" width="520" height="220" style="width:100%;height:auto;border-radius:10px;border:1px solid rgba(226,198,144,0.3);background:#17223a;display:block;margin-bottom:10px;"></canvas>
        <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
          <div style="display:flex;gap:8px;">
            <button type="button" class="fsv-jbtn" id="fsv-doll-left">◀ 往回走</button>
            <button type="button" class="fsv-jbtn is-primary" id="fsv-doll-right">往前走 ▶</button>
            <button type="button" class="fsv-jbtn" id="fsv-doll-lamp">🏮 一起挂灯</button>
          </div>
          <span id="fsv-doll-msg" style="font-size:13px;color:#eadfc9;">${soloMode ? '小径尽头只留着浅浅的纸面压痕。' : '带着小埃利亚斯往前走，去桥边遇见莉娜。'}</span>
        </div>
      `,
    );
    const cv = wrap.querySelector('#fsv-doll-cv');
    const ctx = cv.getContext('2d');
    const msgEl = wrap.querySelector('#fsv-doll-msg');
    let eliasX = 88;
    let lenaX = 410;
    let lanternsLit = 0;
    let stepT = 0;

    function drawDoll(x, y, coat, accent, isLena, ghost = false) {
      ctx.save();
      ctx.translate(x, y + Math.sin(stepT * 0.5) * 2.5);
      if (ghost) {
        ctx.strokeStyle = 'rgba(232,208,166,0.45)';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-14, -46, 28, 46);
        ctx.beginPath(); ctx.arc(0, -58, 12, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        return;
      }
      // 白色纸艺模切边
      ctx.fillStyle = '#fbf7ee';
      ctx.fillRect(-16, -48, 32, 50);
      ctx.beginPath(); ctx.arc(0, -60, 14, 0, Math.PI * 2); ctx.fill();
      // 衣服
      ctx.fillStyle = coat;
      if (isLena) {
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.lineTo(8, -42); ctx.lineTo(-8, -42); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillRect(-12, -44, 24, 44);
      }
      ctx.fillStyle = accent;
      ctx.fillRect(-12, -44, 24, 7);
      // 脸 + 腮红
      ctx.fillStyle = '#f3d4bc';
      ctx.beginPath(); ctx.arc(0, -60, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a2220';
      ctx.fillRect(-4, -62, 2.5, 2.5); ctx.fillRect(2.5, -62, 2.5, 2.5);
      ctx.fillStyle = 'rgba(218,120,112,0.55)';
      ctx.beginPath(); ctx.arc(-6, -57, 2.5, 0, Math.PI * 2); ctx.arc(6, -57, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function render() {
      ctx.fillStyle = '#152036';
      ctx.fillRect(0, 0, cv.width, cv.height);
      // 雪坡与纸折线
      ctx.fillStyle = '#d8e4f0';
      ctx.fillRect(0, 162, cv.width, 58);
      ctx.strokeStyle = 'rgba(255,244,218,0.22)';
      ctx.beginPath(); ctx.moveTo(260, 0); ctx.lineTo(260, 220); ctx.stroke();

      // 挂灯
      for (let i = 0; i < 3; i++) {
        const lx = 175 + i * 85;
        ctx.strokeStyle = '#6d5840';
        ctx.beginPath(); ctx.moveTo(lx, 162); ctx.lineTo(lx, 96); ctx.stroke();
        if (i < lanternsLit) {
          const g = ctx.createRadialGradient(lx, 102, 2, lx, 102, 26);
          g.addColorStop(0, 'rgba(255,214,128,0.95)');
          g.addColorStop(1, 'rgba(255,190,96,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lx, 102, 26, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = i < lanternsLit ? '#ffcf76' : '#586274';
        ctx.fillRect(lx - 4, 98, 8, 10);
      }

      drawDoll(eliasX, 166, '#1f3258', '#b83730', false, false);
      drawDoll(lenaX, 166, '#8e232e', '#dcc8a8', true, soloMode);
    }
    render();

    function move(dx) {
      stepT += 1;
      eliasX = Math.max(46, Math.min(378, eliasX + dx));
      if (!soloMode && Math.abs(eliasX - lenaX) < 52) {
        msgEl.textContent = '两个小纸偶靠在一起轻轻摇晃：“慢些，桥上滑。”';
        engine.markMinigameDone('doll_walk');
      } else if (soloMode && eliasX > 330) {
        msgEl.textContent = '只剩他一个人站在纸面压痕旁。那年一起挂的灯，现在替她亮着。';
        engine.markMinigameDone('doll_walk');
      }
      render();
    }

    wrap.querySelector('#fsv-doll-left').addEventListener('click', (e) => { e.stopPropagation(); move(-28); });
    wrap.querySelector('#fsv-doll-right').addEventListener('click', (e) => { e.stopPropagation(); move(28); });
    wrap.querySelector('#fsv-doll-lamp').addEventListener('click', (e) => {
      e.stopPropagation();
      lanternsLit = Math.min(3, lanternsLit + 1);
      msgEl.textContent = lanternsLit >= 3
        ? '三盏小灯全亮了，纸雪在暖光里轻轻落着。'
        : `点亮了第 ${lanternsLit} 盏路灯。`;
      if (lanternsLit >= 3) engine.markMinigameDone('doll_walk');
      render();
    });
  }

  // ── 3. 音乐盒补音 & 织袜节奏 & 拆钟看纸齿轮 ─────────────────────────────────
  function openRhythmOrClockMini(mode = 'music') {
    if (mode === 'clock') {
      engine.addDoubt('clock_1147', { silent: true });
      engine.markMinigameDone('clock_gears');
      makeShell(
        '壁炉摆钟背面 · 纸齿轮内芯',
        '第二年验证 · 停在 11:47',
        `
          <div style="text-align:center;padding:14px 0 8px;">
            <svg viewBox="0 0 220 130" width="220" height="130" style="max-width:100%;">
              <circle cx="80" cy="68" r="36" fill="#ede1c6" stroke="#8e6d3b" stroke-width="2" stroke-dasharray="6 4"/>
              <circle cx="80" cy="68" r="10" fill="#232c42"/>
              <circle cx="136" cy="48" r="24" fill="#f3e8d1" stroke="#8e6d3b" stroke-width="2" stroke-dasharray="5 3"/>
              <circle cx="136" cy="48" r="7" fill="#232c42"/>
              <circle cx="144" cy="94" r="18" fill="#e6d6b5" stroke="#8e6d3b" stroke-width="2" stroke-dasharray="4 3"/>
              <text x="110" y="122" text-anchor="middle" fill="#e5c589" font-size="11">11:47 · 纸剪齿轮卡在最后一格</text>
            </svg>
          </div>
          <p style="font-size:14px;line-height:1.8;margin:6px 0 0;">他轻轻拨开胡桃木钟背板——里面没有冰冷的黄铜发条，只有三枚浅黄色厚纸剪出来的齿轮。难怪秒针永远在原地轻轻抖动。</p>
        `,
      );
      return;
    }

    const isKnit = mode === 'knitting';
    let hits = 0;
    const targetHits = 4;
    const wrap = makeShell(
      isKnit ? '壁炉边 · 帮她织完这一段毛线' : '旋转木马音乐盒 · 补上最后一个音',
      isKnit ? '织袜节奏' : '第四年 · 缺口处的旋律',
      `
        <div style="padding:12px 0;">
          <div style="height:14px;border-radius:99px;background:rgba(255,255,255,0.1);position:relative;overflow:hidden;margin-bottom:14px;">
            <div style="position:absolute;left:42%;width:16%;top:0;bottom:0;background:rgba(240,204,130,0.34);border-left:1px solid #f0cc82;border-right:1px solid #f0cc82;"></div>
            <div id="fsv-rhy-cursor" style="position:absolute;left:0%;top:0;bottom:0;width:8px;border-radius:99px;background:#fff4d8;"></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <button type="button" class="fsv-jbtn is-primary" id="fsv-rhy-tap">${isKnit ? '🧶 落针' : '🎵 轻轻哼出'}</button>
            <span id="fsv-rhy-prog" style="font-size:13px;color:#e8d8ba;">0 / ${targetHits}</span>
          </div>
          <p id="fsv-rhy-msg" style="font-size:13.5px;line-height:1.7;margin:12px 0 0;color:#efe5d2;">${
            isKnit
              ? '光点滑进暖金区间时轻点落针。织歪了也没关系，她手抖时也总织得歪歪扭扭。'
              : '旋律每次都在缺口处停下。等光点落进暖金区间时，替她把最后一个音哼完。'
          }</p>
        </div>
      `,
    );
    const curEl = wrap.querySelector('#fsv-rhy-cursor');
    const progEl = wrap.querySelector('#fsv-rhy-prog');
    const msgEl = wrap.querySelector('#fsv-rhy-msg');
    let phase = 0;
    let raf = 0;
    const tick = () => {
      if (!document.body.contains(wrap)) return;
      phase = (phase + 0.015) % 2;
      const pct = (phase <= 1 ? phase : 2 - phase) * 96;
      curEl.style.left = `${pct.toFixed(1)}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    wrap.querySelector('#fsv-rhy-tap').addEventListener('click', (e) => {
      e.stopPropagation();
      const pct = parseFloat(curEl.style.left) || 0;
      const inZone = pct >= 38 && pct <= 60;
      if (inZone) {
        hits += 1;
        progEl.textContent = `${hits} / ${targetHits}`;
        if (hits >= targetHits) {
          cancelAnimationFrame(raf);
          engine.markMinigameDone(isKnit ? 'knitting' : 'music_note');
          engine.recordAttitude('comfort', { peace: 2 });
          msgEl.textContent = isKnit
            ? '最后几针收好了。针脚不算工整，但摸上去很暖，像她年轻时织的那样。'
            : '最后一个音稳稳落了下来。莉娜在远方轻声笑：“你补上了。”';
        } else {
          msgEl.textContent = isKnit ? '很好，毛线顺顺地绕过一针。' : '音符接上了，慢一点，再来一次。';
        }
      } else {
        msgEl.textContent = isKnit
          ? '漏了一针，没关系——“老了，手不听使唤啦”，再慢慢来。'
          : '稍微急了一拍，旋律停了一下，等你再哼。';
      }
    });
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
