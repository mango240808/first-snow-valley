import { MEMORY_ARTIFACTS, KEY_CHOICES } from './story-immersion-data.js?v=20261216c';
import { LAST_PAGE_SCRIPT } from './story-data.js?v=20261216c';

/**
 * 《致一夜后的你》（原题《书里的人》）沉浸交互玩法套件（零额外大资源、全触屏友好、无失败惩罚）
 * 包含：
 * 1. 测绘仪测量小游戏（桥头 / 木屋 / 远山三点测绘，等高线逐段绘制，桥段永远差一截）
 * 2. 纸偶回忆漫步（操控小纸偶埃利亚斯沿雪径走向莉娜挂灯；第 4-5 年对岸只留浅色人形压痕）
 * 3. 音乐盒补音 & 织袜节奏 & 拆钟看纸齿轮
 * 4. 关键抉择四态度弹窗（追问 / 安慰 / 玩笑 / 沉默）
 * 5. 最后一页组装台（摆放 5 件记忆物件 + 手写描摹名字 + 询问莉娜意愿 + 导出个性化藏书票 PNG）
 */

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
    wrap.style.cssText = 'position:fixed;inset:0;z-index:172;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(6,10,20,0.82);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);';
    const cardBg = parchment
      ? 'background:linear-gradient(165deg,#f8f0df,#e5d6b8);color:#35271a;border:2px solid #c69f5b;'
      : 'background:linear-gradient(165deg,rgba(20,27,44,0.96),rgba(11,16,28,0.98));color:#f3eadb;border:1px solid rgba(226,198,144,0.42);';
    wrap.innerHTML = `
      <div class="fsv-mini-card" style="position:relative;width:min(${maxW}px,94vw);max-height:92dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:20px 22px 18px;border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,0.62);${cardBg}">
        <button type="button" class="fsv-mini-x" aria-label="关闭" style="position:absolute;top:10px;right:12px;width:30px;height:30px;border:none;background:transparent;color:inherit;opacity:0.7;font-size:22px;cursor:pointer;">×</button>
        <div style="font-size:11px;letter-spacing:0.22em;color:${parchment ? '#8f6c38' : '#e3c387'};">${kicker}</div>
        <h3 style="margin:4px 0 12px;font-size:18px;font-weight:600;">${title}</h3>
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

  // ── 4. 关键抉择四态度弹窗 ───────────────────────────────────────────────────
  function openKeyChoice(choiceId, { onAfter = null } = {}) {
    const cfg = KEY_CHOICES[choiceId];
    if (!cfg) return;
    const wrap = makeShell(
      cfg.title,
      '这一夜的选择',
      `
        <p style="font-size:14.5px;line-height:1.85;margin:0 0 14px;color:#efe5d2;">${cfg.prompt}</p>
        <div id="fsv-kc-opts" style="display:flex;flex-direction:column;gap:8px;"></div>
        <p id="fsv-kc-reply" style="font-size:14px;line-height:1.8;margin:12px 0 0;color:#f3d79d;display:none;"></p>
      `,
    );
    const optsEl = wrap.querySelector('#fsv-kc-opts');
    const replyEl = wrap.querySelector('#fsv-kc-reply');

    for (const opt of cfg.options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fsv-jbtn';
      btn.style.cssText = 'text-align:left;padding:10px 14px;border-radius:10px;';
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        optsEl.style.display = 'none';
        replyEl.textContent = opt.reply;
        replyEl.style.display = 'block';
        engine.recordChoice(choiceId, opt.id, {
          attitude: opt.attitude,
          delta: opt.delta,
          triggersTruth: !!opt.triggersTruth,
        });
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'fsv-jbtn is-primary';
        okBtn.style.marginTop = '12px';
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

  // ── 5. 最后一页组装台（摆放 5 件钥匙与莉娜短话 + 书脊原句与图册续句 + 签名描摹 + 先问莉娜 + 双结局 + 导出藏书票）──
  function openLastPageAssembly({ data, state, script, onAskLena, onSaveAssembly, onChoose }) {
    const lpScript = script || LAST_PAGE_SCRIPT;
    const userWish = (state?.memoryTexts?.wish_tag || '').trim() || '雪还没停';
    const placed = new Map();
    const defaultSlots = [
      { x: 16, y: 24 },
      { x: 82, y: 24 },
      { x: 18, y: 74 },
      { x: 80, y: 74 },
      { x: 50, y: 18 },
    ];
    (state.assemblyPlaced || []).forEach((it) => placed.set(it.id, it));

    const wrap = makeShell(
      data.promptTitle || '合上书，还是再翻一页',
      data.promptKicker || '最后一页 · 人形留白与书脊',
      `
        <p style="font-size:13px;line-height:1.68;margin:0 0 8px;color:#4a3726;white-space:pre-line;">${data.promptBody}</p>
        <div id="fsv-asm-stage" style="position:relative;width:100%;height:clamp(118px,30dvh,176px);border-radius:10px;background:radial-gradient(circle at 50% 45%,#fffaf0,#e6d7b9);border:1.5px dashed #b79050;overflow:hidden;margin-bottom:8px;touch-action:none;">
          <svg viewBox="0 0 100 130" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);height:82%;opacity:0.45;pointer-events:none;" fill="none">
            <path d="M50 18 C58 18 63 24 63 32 C63 40 58 46 50 46 C42 46 37 40 37 32 C37 24 42 18 50 18 Z" stroke="#8e6c3b" stroke-width="1.6" stroke-dasharray="3 3"/>
            <path d="M28 112 C29 82 33 60 40 53 C44 50 56 50 60 53 C67 60 71 82 72 112" stroke="#8e6c3b" stroke-width="1.6" stroke-dasharray="3 3"/>
          </svg>
          <canvas id="fsv-sig-canvas" width="520" height="190" style="position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;"></canvas>
          <div id="fsv-asm-items" style="position:absolute;inset:0;pointer-events:none;"></div>
          <span id="fsv-asm-count" style="position:absolute;right:10px;top:6px;padding:2px 8px;border-radius:999px;background:rgba(255,250,238,0.86);border:1px solid rgba(181,141,77,0.45);font-size:11px;color:#6f4f24;pointer-events:none;">五件钥匙：0 / 5</span>
          <span style="position:absolute;left:10px;bottom:5px;font-size:11px;color:#856840;pointer-events:none;">摆上五件钥匙听她回应 · 在轮廓里写下名字</span>
        </div>
        <div id="fsv-asm-lena-line" style="display:none;padding:7px 10px;border-radius:9px;background:rgba(196,154,84,0.16);border-left:3px solid #a87f3e;font-size:12.5px;line-height:1.6;color:#4a331d;margin-bottom:8px;"></div>
        <div id="fsv-asm-tray" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:8px;"></div>
        <div id="fsv-spine-box" style="display:none;padding:9px 11px;border-radius:10px;background:rgba(116,82,36,0.12);border:1px dashed rgba(160,118,54,0.55);font-size:12px;line-height:1.65;color:#3c2918;margin-bottom:8px;">
          <div><strong>童年图册扉页：</strong>「${lpScript.atlasFrontLine}」 → <strong>成年续句：</strong>「${lpScript.atlasAdultReply}」</div>
          <div style="margin-top:3px;"><strong>二十一岁书脊原句：</strong>${lpScript.spineOriginalLine}</div>
          <div style="margin-top:3px;color:#6d3b22;"><strong>埃利亚斯：</strong>“${lpScript.confessionLine}”</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:8px;">
          <button type="button" id="fsv-place-all-btn" style="padding:5px 11px;border-radius:999px;border:1px solid #b58d4d;background:rgba(196,154,84,0.22);color:#3a2818;font-size:12px;cursor:pointer;">✨ 摆齐五件钥匙</button>
          <button type="button" id="fsv-toggle-spine-btn" style="padding:5px 11px;border-radius:999px;border:1px solid #b58d4d;background:rgba(196,154,84,0.12);color:#3a2818;font-size:12px;cursor:pointer;">📖 翻看书脊原句</button>
          <button type="button" id="fsv-sig-clear" style="padding:5px 11px;border-radius:999px;border:1px solid #b58d4d;background:transparent;color:#4a3622;font-size:12px;cursor:pointer;">擦重写名字</button>
          <button type="button" id="fsv-ask-lena-btn" style="padding:5px 11px;border-radius:999px;border:1px solid #b58d4d;background:rgba(196,154,84,0.18);color:#3a2818;font-size:12px;cursor:pointer;">先问莉娜：“你想合上吗？”</button>
          <button type="button" id="fsv-export-page-btn" style="padding:5px 11px;border-radius:999px;border:1px solid #b58d4d;background:rgba(196,154,84,0.12);color:#3a2818;font-size:12px;cursor:pointer;">📜 导出藏书票</button>
        </div>
        <div id="fsv-ask-lena-reply" style="display:none;padding:9px 11px;border-radius:10px;background:rgba(130,96,48,0.12);border:1px solid rgba(168,128,68,0.32);font-size:12.5px;line-height:1.68;color:#3d2b1b;margin-bottom:9px;"></div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          <button type="button" id="fsv-final-close" style="padding:10px 9px;border-radius:12px;border:1.5px solid #a87f3e;background:linear-gradient(180deg,#fff9eb,#e7d4b0);color:#2d2015;cursor:pointer;">
            <strong style="display:block;font-size:14.5px;">合上书</strong>
            <span style="font-size:11.5px;color:#664e36;">描名挂灯 · 12:00 晨曦融雪（代价：她声音不再出现）</span>
          </button>
          <button type="button" id="fsv-final-turn" style="padding:10px 9px;border-radius:12px;border:1.5px solid #a87f3e;background:linear-gradient(180deg,#fff9eb,#e7d4b0);color:#2d2015;cursor:pointer;">
            <strong style="display:block;font-size:14.5px;">再翻一页</strong>
            <span style="font-size:11.5px;color:#664e36;">翻页风暴 · 时钟仍 23:47，灯油见底再赶一年</span>
          </button>
        </div>
      `,
      { maxW: 640, parchment: true },
    );

    const sigCv = wrap.querySelector('#fsv-sig-canvas');
    const sigCtx = sigCv.getContext('2d');
    const itemsLayer = wrap.querySelector('#fsv-asm-items');
    const trayEl = wrap.querySelector('#fsv-asm-tray');
    const countEl = wrap.querySelector('#fsv-asm-count');
    const lenaLineEl = wrap.querySelector('#fsv-asm-lena-line');
    const spineBoxEl = wrap.querySelector('#fsv-spine-box');

    sigCtx.strokeStyle = '#4c3420';
    sigCtx.lineWidth = 2.4;
    sigCtx.lineCap = 'round';
    sigCtx.lineJoin = 'round';
    let drawing = false;
    let hasStroke = false;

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
      const p = ptFromEvt(e);
      sigCtx.beginPath();
      sigCtx.moveTo(p.x, p.y);
    });
    sigCv.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = ptFromEvt(e);
      sigCtx.lineTo(p.x, p.y);
      sigCtx.stroke();
    });
    const endDraw = () => { drawing = false; };
    sigCv.addEventListener('pointerup', endDraw);
    sigCv.addEventListener('pointercancel', endDraw);

    function showLenaArtifactLine(def) {
      if (!lenaLineEl || !def) return;
      const extraWish = def.id === 'wish_tag' ? `（你的愿望：「${userWish}」）` : '';
      lenaLineEl.textContent = `${def.icon} ${def.name} · 莉娜：${def.lenaLine || ''}${extraWish}`;
      lenaLineEl.style.display = 'block';
    }

    function renderPlaced() {
      itemsLayer.innerHTML = '';
      for (const it of placed.values()) {
        const def = MEMORY_ARTIFACTS.find((m) => m.id === it.id);
        if (!def) continue;
        const tag = document.createElement('div');
        tag.style.cssText = `position:absolute;left:${it.x}%;top:${it.y}%;transform:translate(-50%,-50%);padding:4px 9px;border-radius:999px;background:rgba(255,250,238,0.92);border:1px solid #b58d4d;font-size:11.5px;color:#3c2a1a;box-shadow:0 3px 10px rgba(95,68,28,0.18);white-space:nowrap;`;
        tag.textContent = `${def.icon} ${def.name}`;
        itemsLayer.appendChild(tag);
      }
      if (countEl) {
        countEl.textContent = placed.size >= MEMORY_ARTIFACTS.length
          ? '五件钥匙齐备 · 门已开'
          : `五件钥匙：${placed.size} / ${MEMORY_ARTIFACTS.length}`;
      }
      if (spineBoxEl && placed.size >= MEMORY_ARTIFACTS.length) {
        spineBoxEl.style.display = 'block';
      }
      trayEl.innerHTML = '';
      MEMORY_ARTIFACTS.forEach((def, idx) => {
        const on = placed.has(def.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = `padding:4px 9px;border-radius:999px;border:1px solid ${on ? '#8b6327' : '#c6a56b'};background:${on ? 'rgba(182,138,68,0.28)' : 'rgba(255,250,240,0.85)'};color:#3b2919;font-size:11.5px;cursor:pointer;`;
        btn.textContent = `${on ? '✓ ' : '+ '}${def.icon} ${def.name}`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (placed.has(def.id)) {
            placed.delete(def.id);
          } else {
            const sl = defaultSlots[idx % defaultSlots.length];
            placed.set(def.id, { id: def.id, x: sl.x, y: sl.y });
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
          placed.set(def.id, { id: def.id, x: sl.x, y: sl.y });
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
      octx.fillStyle = '#142038';
      octx.fillRect(0, 0, 960, 640);
      octx.fillStyle = '#f3e7ce';
      octx.fillRect(42, 38, 876, 564);
      octx.strokeStyle = '#c49b54';
      octx.lineWidth = 4;
      octx.strokeRect(56, 52, 848, 536);
      octx.fillStyle = '#3b2918';
      octx.font = '600 26px Georgia, serif';
      octx.textAlign = 'center';
      octx.fillText(`EX-LIBRIS · 初雪山谷《${lpScript.title}》`, 480, 106);
      octx.font = '15.5px sans-serif';
      octx.fillStyle = '#6e5232';
      octx.fillText(`${lpScript.tagline} · 五枚雪花蜡印 · ${new Date().toISOString().slice(0, 10)} · 愿望：${userWish}`, 480, 140);
      octx.drawImage(sigCv, 140, 178, 680, 250);
      for (const it of placed.values()) {
        const def = MEMORY_ARTIFACTS.find((m) => m.id === it.id);
        if (!def) continue;
        octx.fillStyle = '#52381e';
        octx.font = '18px sans-serif';
        octx.fillText(`${def.icon} ${def.name}`, 140 + (it.x / 100) * 680, 178 + (it.y / 100) * 250);
      }
      octx.fillStyle = '#8b6836';
      octx.font = 'italic 20px Georgia, serif';
      octx.fillText(lpScript.closingRewriteLine, 480, 540);
      const a = document.createElement('a');
      a.href = outCv.toDataURL('image/png');
      a.download = 'first-snow-valley-exlibris.png';
      a.click();
    });

    const finalize = (choice) => {
      MEMORY_ARTIFACTS.forEach((def, idx) => {
        if (!placed.has(def.id)) {
          const sl = defaultSlots[idx % defaultSlots.length];
          placed.set(def.id, { id: def.id, x: sl.x, y: sl.y });
        }
      });
      onSaveAssembly?.({
        placed: Array.from(placed.values()),
        signatureDataUrl: hasStroke ? sigCv.toDataURL('image/png') : null,
      });
      closeActive();
      onChoose?.(choice);
    };

    wrap.querySelector('#fsv-final-close').addEventListener('click', (e) => { e.stopPropagation(); finalize('close_book'); });
    wrap.querySelector('#fsv-final-turn').addEventListener('click', (e) => { e.stopPropagation(); finalize('turn_page'); });
  }

  return {
    openTheodoliteSurvey,
    openPaperDollMemory,
    openRhythmOrClockMini,
    openKeyChoice,
    openLastPageAssembly,
    closeActive,
    isOpen: () => !!activeModal,
  };
}
