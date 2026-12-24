/**
 * 《初雪山谷》黑胶唱片抽取书架 · 原生 JS/SVG/CSS 交互组件 (vinyl-shelf.js)
 * 灵感参考 LeiBox 黑胶唱片书架“纸纹架轨 -> 封套抽出 -> 滑出黑胶旋转”层级动效。
 * 合规说明：100% 原创自研程序化水彩/纸纹/墨迹 SVG 封套，零原仓库图片，零新增外部依赖，零 backdrop-filter。
 * 曲目数据完全由 audio.getTrackMetadata() 数据驱动（含 enabled 配置项）。
 */

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function makeOriginalSleeveSvg(track, idx) {
  const hex = `#${(track.labelColor || 0xa82828).toString(16).padStart(6, '0')}`;
  const themes = [
    // 冬空：绯红雪山 + 金星
    `<rect width="162" height="174" fill="#efe4ce"/>
     <rect x="0" y="0" width="162" height="110" fill="${hex}" fill-opacity="0.16"/>
     <path d="M0 132 L46 78 L88 122 L122 86 L162 128 L162 174 L0 174 Z" fill="${hex}" fill-opacity="0.24"/>
     <circle cx="118" cy="44" r="14" fill="#f7edd6" stroke="${hex}" stroke-width="1.2" stroke-opacity="0.48"/>
     <path d="M22 38 L24 44 L30 46 L24 48 L22 54 L20 48 L14 46 L20 44 Z" fill="${hex}" fill-opacity="0.65"/>`,
    // Bird：松绿林枝 + 飞鸟剪影
    `<rect width="162" height="174" fill="#ebe7d8"/>
     <circle cx="82" cy="86" r="54" fill="${hex}" fill-opacity="0.15"/>
     <path d="M0 144 Q42 98 86 126 T162 110 L162 174 L0 174 Z" fill="${hex}" fill-opacity="0.24"/>
     <path d="M38 66 Q48 56 58 66 Q68 56 78 66" fill="none" stroke="#2f4a3b" stroke-width="1.8" stroke-linecap="round"/>
     <path d="M84 52 Q92 44 100 52 Q108 44 116 52" fill="none" stroke="#2f4a3b" stroke-width="1.5" stroke-linecap="round"/>`,
    // 星が瞬くこんな夜に：午夜星蓝拱弧 + 细雪星点
    `<rect width="162" height="174" fill="#e6e7df"/>
     <rect x="0" y="0" width="162" height="174" fill="${hex}" fill-opacity="0.14"/>
     <circle cx="81" cy="76" r="46" fill="none" stroke="${hex}" stroke-width="1.2" stroke-dasharray="3 4" stroke-opacity="0.58"/>
     <circle cx="81" cy="76" r="26" fill="${hex}" fill-opacity="0.20"/>
     <circle cx="48" cy="46" r="2.6" fill="${hex}"/><circle cx="118" cy="56" r="2.2" fill="${hex}"/><circle cx="62" cy="112" r="2" fill="${hex}"/><circle cx="128" cy="96" r="1.8" fill="${hex}"/>`,
    // EGO / 默认：暖金冬夜书签 + 蜡印弧线
    `<rect width="162" height="174" fill="#f0e4cd"/>
     <path d="M18 0 L144 0 L144 174 L18 174 Z" fill="${hex}" fill-opacity="0.10"/>
     <path d="M0 116 Q81 62 162 116 L162 174 L0 174 Z" fill="${hex}" fill-opacity="0.22"/>
     <circle cx="81" cy="92" r="22" fill="none" stroke="${hex}" stroke-width="1.5" stroke-opacity="0.56"/>
     <line x1="22" y1="142" x2="140" y2="142" stroke="${hex}" stroke-width="1" stroke-opacity="0.38"/>`,
  ];
  const body = themes[idx % themes.length];
  return `<svg class="fsv-vinyl-sleeve-art" viewBox="0 0 162 174" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
}

export function createVinylShelf({
  getTracks,
  getCurrentTrackIndex,
  onSelectTrack,
  onStopTrack,
} = {}) {
  if (typeof document === 'undefined') return null;

  const modal = document.createElement('div');
  modal.id = 'fsv-vinyl-shelf-modal';
  modal.className = 'fsv-vinyl-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-hidden', 'true');
  modal.innerHTML = `
    <div class="fsv-vinyl-shell">
      <div class="fsv-vinyl-head">
        <div class="fsv-vinyl-title-group">
          <h3 class="fsv-vinyl-title">木屋黑胶唱片架</h3>
          <span class="fsv-vinyl-sub">轻点抽出牛皮纸封套 · 确认放上留声机</span>
        </div>
        <div class="fsv-vinyl-head-btns">
          <button type="button" class="fsv-paper-btn" id="fsv-vinyl-stop-btn">抬针暂停</button>
          <button type="button" class="fsv-paper-btn is-primary" id="fsv-vinyl-close-btn" aria-label="关闭唱片架">返回木屋 (Esc)</button>
        </div>
      </div>
      <div class="fsv-vinyl-shelf-wrap">
        <div class="fsv-vinyl-rail" id="fsv-vinyl-rail"></div>
      </div>
      <div class="fsv-vinyl-foot">
        <div class="fsv-vinyl-selected-info" id="fsv-vinyl-selected-info">请选择一张唱片抽出试看</div>
        <div class="fsv-vinyl-foot-btns">
          <button type="button" class="fsv-paper-btn is-primary" id="fsv-vinyl-play-btn">放上留声机播放</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const railEl = modal.querySelector('#fsv-vinyl-rail');
  const infoEl = modal.querySelector('#fsv-vinyl-selected-info');
  const playBtn = modal.querySelector('#fsv-vinyl-play-btn');
  const stopBtn = modal.querySelector('#fsv-vinyl-stop-btn');
  const closeBtn = modal.querySelector('#fsv-vinyl-close-btn');

  let open = false;
  let drawnIdx = 0;

  function renderShelf() {
    const tracks = (getTracks?.() || []);
    const playingIdx = Number(getCurrentTrackIndex?.() ?? -1);
    if (drawnIdx < 0 || drawnIdx >= tracks.length) {
      drawnIdx = playingIdx >= 0 ? playingIdx : 0;
    }
    railEl.innerHTML = '';

    tracks.forEach((track, i) => {
      const hex = `#${(track.labelColor || 0xa82828).toString(16).padStart(6, '0')}`;
      const coverUrl = track.coverUrl || '';
      const tilt = ((i % 2 === 0 ? -1 : 1) * (1.2 + (i % 3) * 0.55)).toFixed(2);
      const slot = document.createElement('div');
      slot.className = 'fsv-vinyl-slot' +
        (i === drawnIdx ? ' is-drawn' : '') +
        (i === playingIdx ? ' is-playing' : '');
      slot.tabIndex = 0;
      slot.setAttribute('role', 'button');
      slot.setAttribute('aria-label', `${track.name} ${track.subtitle || ''}`);
      slot.dataset.trackIndex = String(i);
      const labelStyle = coverUrl
        ? `background-image:url('${escapeHtml(coverUrl)}');background-size:cover;background-position:center;`
        : '';
      const sleeveArtHtml = coverUrl
        ? `<img class="fsv-vinyl-sleeve-img" src="${escapeHtml(coverUrl)}" alt="${escapeHtml(track.name)}" loading="eager" decoding="async" /><span class="fsv-vinyl-sleeve-wear" aria-hidden="true"></span>`
        : makeOriginalSleeveSvg(track, i);
      slot.innerHTML = `
        <div class="fsv-vinyl-disc" style="--disc-label:${hex};">
          <div class="fsv-vinyl-label${coverUrl ? ' has-cover' : ''}" style="${labelStyle}"></div>
        </div>
        <div class="fsv-vinyl-sleeve${coverUrl ? ' has-cover' : ''}" style="--tilt:${tilt}deg;">
          ${sleeveArtHtml}
          <span class="fsv-vinyl-playing-tag">播放中</span>
          <div class="fsv-vinyl-sleeve-top">
            <span class="fsv-vinyl-cat">LP · 0${i + 1}</span>
          </div>
          <div class="fsv-vinyl-sleeve-bottom">
            <h4 class="fsv-vinyl-name">${escapeHtml(track.name)}</h4>
            <div class="fsv-vinyl-artist">${escapeHtml(track.subtitle || (track.hasFile ? '黑胶转录' : '八音盒预演'))}</div>
          </div>
        </div>
      `;

      slot.addEventListener('click', (e) => {
        e.stopPropagation();
        if (drawnIdx === i) {
          onSelectTrack?.(i);
          syncPlayingUI();
          close();
          return;
        }
        drawnIdx = i;
        syncDrawnUI();
        slot.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
      slot.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          slot.click();
        }
      });
      railEl.appendChild(slot);
    });

    syncDrawnUI();
  }

  function syncDrawnUI() {
    const tracks = getTracks?.() || [];
    const playingIdx = Number(getCurrentTrackIndex?.() ?? -1);
    railEl.querySelectorAll('.fsv-vinyl-slot').forEach((el, i) => {
      el.classList.toggle('is-drawn', i === drawnIdx);
      el.classList.toggle('is-playing', i === playingIdx);
    });
    const t = tracks[drawnIdx];
    if (t) {
      infoEl.textContent = `已抽出：LP · 0${drawnIdx + 1} 《${t.name}》 — ${t.subtitle || ''}`;
      playBtn.disabled = false;
      playBtn.textContent = drawnIdx === playingIdx ? '正在播放 · 重新落针' : '放上留声机播放';
    } else {
      infoEl.textContent = '暂无可用唱片';
      playBtn.disabled = true;
    }
    stopBtn.disabled = playingIdx < 0;
  }

  function syncPlayingUI() {
    syncDrawnUI();
  }

  function setOpen(next) {
    const target = !!next;
    if (target === open) return;
    open = target;
    window.__fsvVinylShelfOpen = open;
    if (open) {
      const playingIdx = Number(getCurrentTrackIndex?.() ?? -1);
      drawnIdx = playingIdx >= 0 ? playingIdx : 0;
      if (document.pointerLockElement) {
        try { document.exitPointerLock?.(); } catch (_) {}
      }
      renderShelf();
    }
    modal.classList.toggle('is-visible', open);
    modal.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (!open) {
      window.__fsvReleaseOverlayInteraction?.();
    }
  }

  function close() { setOpen(false); }

  playBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onSelectTrack?.(drawnIdx);
    syncPlayingUI();
    close();
  });
  stopBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onStopTrack?.();
    syncPlayingUI();
  });
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  window.addEventListener('keydown', (e) => {
    if (open && e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }, true);

  const api = {
    open: () => setOpen(true),
    close,
    setOpen,
    isOpen: () => open,
    selectPreviewIndex: (idx) => {
      drawnIdx = idx;
      syncDrawnUI();
    },
    getState: () => ({
      open,
      drawnIdx,
      playingIdx: Number(getCurrentTrackIndex?.() ?? -1),
      trackCount: (getTracks?.() || []).length,
    }),
  };
  window.__fsvVinylShelf = api;
  return api;
}
