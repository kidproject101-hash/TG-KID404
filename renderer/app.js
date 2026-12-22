(() => {
  const showFatalStartupError = (msg) => {
    try {
      const ls = document.getElementById('login-screen');
      const app = document.getElementById('app-shell');
      const err = document.getElementById('login-error');
      if (app) app.classList.add('hidden');
      if (ls) ls.classList.remove('hidden');
      if (err) {
        err.textContent = String(msg || 'Startup error');
        err.classList.remove('hidden');
      }
    } catch {}
  };

  window.addEventListener('error', (ev) => {
    if (window.tg && window.tg.isMobileBridge) {
      showFatalStartupError(`Startup error: ${(ev && ev.message) || 'Unknown error'}`);
    }
  });
  window.addEventListener('unhandledrejection', (ev) => {
    if (window.tg && window.tg.isMobileBridge) {
      const r = ev && ev.reason;
      showFatalStartupError(`Error: ${(r && (r.message || r.errorMessage)) || r || 'Promise rejected'}`);
    }
  });

  const tg = window.tg;
  if (!tg) {
    showFatalStartupError(
      window.__TGKID_BRIDGE_ERROR__ || 'Telegram bridge failed to initialize on this device.'
    );
    return;
  }

  const AVATAR_COLORS = ['#e17076', '#eda86c', '#a695e7', '#7bc862', '#6ec9cb', '#65aadd', '#ee7aae'];

  const COUNTRIES = [
    { iso: 'KH', name: 'Cambodia', code: '+855', example: '12 345 678' },
    { iso: 'TH', name: 'Thailand', code: '+66', example: '81 234 5678' },
    { iso: 'VN', name: 'Vietnam', code: '+84', example: '91 234 5678' },
    { iso: 'LA', name: 'Laos', code: '+856', example: '20 1234 5678' },
    { iso: 'MY', name: 'Malaysia', code: '+60', example: '12 345 6789' },
    { iso: 'SG', name: 'Singapore', code: '+65', example: '8123 4567' },
    { iso: 'ID', name: 'Indonesia', code: '+62', example: '812 3456 7890' },
    { iso: 'PH', name: 'Philippines', code: '+63', example: '917 123 4567' },
    { iso: 'MM', name: 'Myanmar', code: '+95', example: '9 123 456 789' },
    { iso: 'BN', name: 'Brunei', code: '+673', example: '712 3456' },
    { iso: 'CN', name: 'China', code: '+86', example: '138 0013 8000' },
    { iso: 'HK', name: 'Hong Kong', code: '+852', example: '5123 4567' },
    { iso: 'MO', name: 'Macau', code: '+853', example: '6612 3456' },
    { iso: 'TW', name: 'Taiwan', code: '+886', example: '912 345 678' },
    { iso: 'JP', name: 'Japan', code: '+81', example: '90 1234 5678' },
    { iso: 'KR', name: 'South Korea', code: '+82', example: '10 1234 5678' },
    { iso: 'IN', name: 'India', code: '+91', example: '98765 43210' },
    { iso: 'PK', name: 'Pakistan', code: '+92', example: '300 1234567' },
    { iso: 'BD', name: 'Bangladesh', code: '+880', example: '1712 345678' },
    { iso: 'NP', name: 'Nepal', code: '+977', example: '984 1234567' },
    { iso: 'LK', name: 'Sri Lanka', code: '+94', example: '71 234 5678' },
    { iso: 'AU', name: 'Australia', code: '+61', example: '412 345 678' },
    { iso: 'NZ', name: 'New Zealand', code: '+64', example: '21 123 4567' },
    { iso: 'US', name: 'United States', code: '+1', example: '555 123 4567' },
    { iso: 'CA', name: 'Canada', code: '+1', example: '555 123 4567' },
    { iso: 'GB', name: 'United Kingdom', code: '+44', example: '7700 900123' },
    { iso: 'DE', name: 'Germany', code: '+49', example: '151 23456789' },
    { iso: 'FR', name: 'France', code: '+33', example: '6 12 34 56 78' },
    { iso: 'IT', name: 'Italy', code: '+39', example: '312 345 6789' },
    { iso: 'ES', name: 'Spain', code: '+34', example: '612 345 678' },
    { iso: 'PT', name: 'Portugal', code: '+351', example: '912 345 678' },
    { iso: 'NL', name: 'Netherlands', code: '+31', example: '6 12345678' },
    { iso: 'BE', name: 'Belgium', code: '+32', example: '470 12 34 56' },
    { iso: 'CH', name: 'Switzerland', code: '+41', example: '78 123 45 67' },
    { iso: 'AT', name: 'Austria', code: '+43', example: '664 1234567' },
    { iso: 'SE', name: 'Sweden', code: '+46', example: '70 123 45 67' },
    { iso: 'NO', name: 'Norway', code: '+47', example: '412 34 567' },
    { iso: 'DK', name: 'Denmark', code: '+45', example: '20 12 34 56' },
    { iso: 'FI', name: 'Finland', code: '+358', example: '40 1234567' },
    { iso: 'PL', name: 'Poland', code: '+48', example: '512 345 678' },
    { iso: 'CZ', name: 'Czechia', code: '+420', example: '601 123 456' },
    { iso: 'UA', name: 'Ukraine', code: '+380', example: '50 123 4567' },
    { iso: 'RU', name: 'Russia', code: '+7', example: '912 345 67 89' },
    { iso: 'KZ', name: 'Kazakhstan', code: '+7', example: '701 123 4567' },
    { iso: 'UZ', name: 'Uzbekistan', code: '+998', example: '90 123 45 67' },
    { iso: 'TR', name: 'Turkey', code: '+90', example: '501 234 56 78' },
    { iso: 'AE', name: 'United Arab Emirates', code: '+971', example: '50 123 4567' },
    { iso: 'SA', name: 'Saudi Arabia', code: '+966', example: '50 123 4567' },
    { iso: 'QA', name: 'Qatar', code: '+974', example: '3312 3456' },
    { iso: 'IL', name: 'Israel', code: '+972', example: '50 123 4567' },
    { iso: 'EG', name: 'Egypt', code: '+20', example: '100 123 4567' },
    { iso: 'ZA', name: 'South Africa', code: '+27', example: '71 123 4567' },
    { iso: 'NG', name: 'Nigeria', code: '+234', example: '802 123 4567' },
    { iso: 'KE', name: 'Kenya', code: '+254', example: '712 345678' },
    { iso: 'BR', name: 'Brazil', code: '+55', example: '11 91234 5678' },
    { iso: 'MX', name: 'Mexico', code: '+52', example: '55 1234 5678' },
    { iso: 'AR', name: 'Argentina', code: '+54', example: '9 11 2345 6789' },
    { iso: 'CL', name: 'Chile', code: '+56', example: '9 1234 5678' },
    { iso: 'CO', name: 'Colombia', code: '+57', example: '300 123 4567' }
  ];

  const SORTED_COUNTRIES = [
    COUNTRIES[0],
    ...COUNTRIES.slice(1).sort((a, b) => a.name.localeCompare(b.name))
  ];
  const COUNTRIES_BY_CODE_DESC = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length);

  const state = {
    auth: null,
    dialogs: [],
    dialogsError: '',
    folders: [],
    activeFolder: 'all',
    searchQuery: '',
    activePeerId: '',
    activeMeta: null,
    messages: [],
    pinnedMsg: null,
    pinnedHidden: false,
    loadingOlder: false,
    hasMoreOlder: true,
    selectMode: false,
    selectedIds: new Set(),
    replyToMsg: null,
    editingMsg: null,
    ghostMode: true,
    blockedCount: 0,
    historyCountsByPeer: {},
    historyTotal: 0,
    peerHistory: new Map(), // peerId -> entries[]
    nightMode: localStorage.getItem('tgkid_night') !== '0',
    authTab: 'qr',
    hasApiCredentials: true,
    pendingPhoneNumber: '',
    pendingTwoFaMode: 'phone',
    accountsOpen: true,
    returnAccountId: ''
  };

  const $ = (id) => document.getElementById(id);

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const emojiCache = new Map(); // docId -> { id, url, isVideo, alt }
  const pendingEmojiIds = new Set();
  let emojiFlushTimer = null;

  function makeCustomEmojiHtml(docId, alt = '', sizeClass = '') {
    const id = String(docId || '').trim();
    if (!id) return escapeHtml(alt);
    const cached = emojiCache.get(id);
    if (cached && cached.url) {
      const cls = `tg-custom-emoji${sizeClass ? ' ' + sizeClass : ''}`;
      if (cached.isVideo) {
        return `<video class="${cls}" data-ce-id="${escapeHtml(id)}" src="${escapeHtml(cached.url)}" autoplay loop muted playsinline></video>`;
      }
      return `<img class="${cls}" data-ce-id="${escapeHtml(id)}" src="${escapeHtml(cached.url)}" alt="${escapeHtml(alt || cached.alt || '')}">`;
    }
    queueCustomEmojis([id]);
    return `<span class="tg-custom-emoji-fallback" data-ce-id="${escapeHtml(id)}" data-ce-alt="${escapeHtml(alt)}" data-ce-size="${escapeHtml(sizeClass)}">${escapeHtml(alt || '⭐')}</span>`;
  }

  function hydrateCustomEmojiDom(root = document) {
    const nodes = root.querySelectorAll('span[data-ce-id]');
    for (const el of nodes) {
      const id = el.dataset.ceId;
      const entry = emojiCache.get(id);
      if (!entry) continue;
      const alt = el.dataset.ceAlt || entry.alt || '';
      const sz = el.dataset.ceSize || '';
      if (entry.url) {
        const cls = `tg-custom-emoji${sz ? ' ' + sz : ''}`;
        if (entry.isVideo) {
          const v = document.createElement('video');
          v.className = cls;
          v.dataset.ceId = id;
          v.src = entry.url;
          v.autoplay = true;
          v.loop = true;
          v.muted = true;
          v.playsInline = true;
          el.replaceWith(v);
        } else {
          const img = document.createElement('img');
          img.className = cls;
          img.dataset.ceId = id;
          img.src = entry.url;
          img.alt = alt;
          el.replaceWith(img);
        }
      } else if (alt && el.textContent !== alt) {
        el.textContent = alt;
      }
    }
  }

  function queueCustomEmojis(ids) {
    let added = false;
    for (const raw of ids || []) {
      const id = String(raw || '').trim();
      if (!id || !/^\d+$/.test(id) || emojiCache.has(id) || pendingEmojiIds.has(id)) continue;
      pendingEmojiIds.add(id);
      added = true;
    }
    if (!added || emojiFlushTimer) return;
    emojiFlushTimer = setTimeout(async () => {
      emojiFlushTimer = null;
      const batch = Array.from(pendingEmojiIds).slice(0, 60);
      for (const id of batch) pendingEmojiIds.delete(id);
      if (!batch.length) return;
      try {
        const res = await tg.getCustomEmojis(batch);
        if (res && res.ok && res.emojis) {
          for (const [id, entry] of Object.entries(res.emojis)) {
            emojiCache.set(String(id), entry);
          }
          hydrateCustomEmojiDom(document);
        }
      } catch {}
      if (pendingEmojiIds.size) queueCustomEmojis([]);
    }, 60);
  }

  function renderNameBadgesHtml(info, sizeClass = 'sm') {
    if (!info) return '';
    const parts = [];
    if (info.scam) parts.push('<span class="tg-badge-scam">SCAM</span>');
    else if (info.fake) parts.push('<span class="tg-badge-scam">FAKE</span>');
    if (info.verified) parts.push('<span class="tg-badge-verified" title="Verified"><i class="fa-notdog fa-solid fa-circle-check"></i></span>');
    if (info.emojiStatusId) {
      parts.push(makeCustomEmojiHtml(info.emojiStatusId, '⭐', sizeClass));
    } else if (info.premium) {
      parts.push('<span class="tg-badge-premium" title="Telegram Premium"><i class="fa-notdog fa-solid fa-star"></i></span>');
    }
    return parts.join('');
  }

  function linkifyPlain(str) {
    return escapeHtml(str).replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" data-ext-url="$1">$1</a>'
    );
  }

  function formatRichText(text, customEmojis = []) {
    const raw = String(text || '');
    if (!Array.isArray(customEmojis) || !customEmojis.length) {
      return linkifyPlain(raw);
    }
    const sorted = [...customEmojis]
      .filter((e) => e && e.id && e.length > 0 && e.offset >= 0 && e.offset < raw.length)
      .sort((a, b) => a.offset - b.offset);
    let out = '';
    let pos = 0;
    for (const e of sorted) {
      if (e.offset < pos) continue;
      if (e.offset > pos) out += linkifyPlain(raw.slice(pos, e.offset));
      const alt = raw.slice(e.offset, e.offset + e.length);
      out += makeCustomEmojiHtml(e.id, alt, '');
      pos = e.offset + e.length;
    }
    if (pos < raw.length) out += linkifyPlain(raw.slice(pos));
    return out;
  }

  function copyText(val, label = 'Copied') {
    if (!val) return;
    navigator.clipboard.writeText(String(val)).then(() => {
      showToast(`${label}: ${val}`, 2000);
    }).catch(() => {
      showToast(String(val), 2500);
    });
  }

  function avatarColor(id) {
    const n = Math.abs(Number(String(id || '0').replace(/\D/g, '').slice(-6)) || 0);
    return AVATAR_COLORS[n % AVATAR_COLORS.length];
  }

  function initialsOf(title) {
    const parts = String(title || '?').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function setAvatarEl(el, title, peerId, avatarUrl) {
    if (!el) return;
    el.innerHTML = '';
    el.style.background = avatarColor(peerId || title);
    if (avatarUrl) {
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = title || '';
      img.onerror = () => {
        el.innerHTML = '';
        el.textContent = initialsOf(title);
      };
      el.appendChild(img);
    } else {
      el.textContent = initialsOf(title);
    }
  }

  function formatTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    const diffDays = Math.floor((now - d) / 86400000);
    if (diffDays < 7) {
      return d.toLocaleDateString([], { weekday: 'short' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function formatDateHeading(ms) {
    const d = new Date(ms);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return 'Today';
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    if (d.toDateString() === yest.toDateString()) return 'Yesterday';
    if (d.getFullYear() === now.getFullYear()) {
      return d.toLocaleDateString([], { month: 'long', day: 'numeric' });
    }
    return d.toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function formatBytes(n) {
    const b = Number(n || 0);
    if (!b) return '';
    if (b < 1024) return `${b} B`;
    if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1048576).toFixed(1)} MB`;
  }

  function faIcon(name) {
    return `<i class="fa-notdog fa-solid fa-${name}" aria-hidden="true"></i>`;
  }

  function showToast(text, ms = 3200, actionLabel = '', onAction = null) {
    const root = $('toast-root');
    if (!root) return;
    root.innerHTML = '';
    const pill = document.createElement('div');
    pill.className = 'toast-pill';
    const span = document.createElement('span');
    span.textContent = text;
    pill.appendChild(span);
    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-act';
      btn.textContent = actionLabel;
      btn.onclick = () => onAction();
      pill.appendChild(btn);
    }
    root.appendChild(pill);
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      root.innerHTML = '';
    }, ms);
  }

  function applyTheme(night) {
    state.nightMode = Boolean(night);
    localStorage.setItem('tgkid_night', state.nightMode ? '1' : '0');
    document.documentElement.classList.toggle('night', state.nightMode);
    const sw = $('night-switch');
    if (sw) sw.classList.toggle('on', state.nightMode);
    tg.setTitleBarTheme(state.nightMode).catch(() => {});
  }

  async function initFontAwesome() {
    try {
      const res = await tg.getFontAwesomeCss();
      if (res && res.ok && res.css && !document.getElementById('tgkid-fa-inline')) {
        const st = document.createElement('style');
        st.id = 'tgkid-fa-inline';
        st.textContent = res.css;
        document.head.appendChild(st);
      }
    } catch {}
  }

  // ---------- Login Flow ----------
  function showLoginError(msg) {
    const el = $('login-error');
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function resetQrPlaceholder(text) {
    $('qr-img').classList.add('hidden');
    $('qr-img').removeAttribute('src');
    $('qr-placeholder').classList.remove('hidden');
    const lbl = $('qr-status-text');
    if (lbl) lbl.textContent = text || 'Generating QR code...';
  }

  function openMobileApiSetupModal() {
    if (!tg.isMobileBridge || typeof tg.setApiCredentials !== 'function') return;
    const root = $('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="mapi-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('key')} One-Time Setup</h3></div>
          <p class="auth-hint" style="margin-bottom:10px">Enter your Telegram API ID and API Hash from <b>my.telegram.org</b> once on this device to connect directly via MTProto.</p>
          <label class="field">
            <span>API ID</span>
            <input id="mapi-id" type="text" inputmode="numeric" placeholder="e.g. 12345678" autocomplete="off">
          </label>
          <label class="field">
            <span>API Hash</span>
            <input id="mapi-hash" type="password" placeholder="32-character hex hash" autocomplete="off">
          </label>
          <div id="mapi-err" class="login-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn" id="mapi-cancel">Cancel</button>
            <button type="button" class="m-btn accent" id="mapi-save">Save &amp; Connect</button>
          </div>
        </div>
      </div>
    `;
    $('mapi-cancel').onclick = () => { root.innerHTML = ''; };
    $('mapi-backdrop').onclick = (e) => { if (e.target.id === 'mapi-backdrop') root.innerHTML = ''; };
    $('mapi-save').onclick = () => {
      const res = tg.setApiCredentials({
        apiId: $('mapi-id').value,
        apiHash: $('mapi-hash').value
      });
      if (res && res.ok) {
        state.hasApiCredentials = true;
        root.innerHTML = '';
        showLoginError('');
        startQrFlow();
      } else {
        const el = $('mapi-err');
        el.textContent = (res && res.error) || 'Invalid credentials.';
        el.classList.remove('hidden');
      }
    };
    $('mapi-id').focus();
  }

  async function startQrFlow() {
    if (!state.hasApiCredentials) {
      if (tg.isMobileBridge) {
        resetQrPlaceholder('Tap "Refresh QR Code" to enter API ID & Hash once');
        showLoginError('First-time mobile setup: tap Refresh QR Code (or add TG_API_ID / TG_API_HASH in GitHub Secrets).');
      } else {
        resetQrPlaceholder('Configure TG_API_ID & TG_API_HASH in .env');
        showLoginError('Missing TG_API_ID / TG_API_HASH. Copy .env.example to .env, add your Telegram API credentials, and restart TG-KID.');
      }
      return;
    }
    showLoginError('');
    resetQrPlaceholder('Generating QR code...');
    $('btn-start-qr').disabled = true;
    state.pendingTwoFaMode = 'qr';
    try {
      const res = await tg.startQrLogin();
      if (res && res.alreadyAuthorized && res.state) {
        await enterApp(res.state);
      } else if (res && res.ok === false && res.error) {
        resetQrPlaceholder('Could not load QR code');
        showLoginError(res.error);
      }
    } catch (err) {
      resetQrPlaceholder('Could not load QR code');
      showLoginError(err.message || String(err));
    } finally {
      $('btn-start-qr').disabled = false;
    }
  }

  function showTwoFaPanel(mode, hint) {
    state.pendingTwoFaMode = mode;
    $('panel-qr').classList.add('hidden');
    $('panel-phone').classList.add('hidden');
    $('panel-2fa').classList.remove('hidden');
    $('twofa-hint').textContent = hint ? `2FA password hint: ${hint}` : 'Two-step verification is enabled. Enter your cloud password.';
    $('inp-2fa').value = '';
    $('inp-2fa').focus();
  }

  function switchAuthTab(tab, opts = {}) {
    state.authTab = tab;
    document.querySelectorAll('.login-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.authTab === tab);
    });
    $('panel-qr').classList.toggle('hidden', tab !== 'qr');
    $('panel-phone').classList.toggle('hidden', tab !== 'phone');
    $('panel-2fa').classList.add('hidden');
    showLoginError('');
    if (tab === 'phone') {
      tg.cancelAuth().catch(() => {});
      $('phone-step-2').classList.add('hidden');
      $('phone-step-1').classList.remove('hidden');
      $('inp-code').value = '';
      if (!opts.skipFocus) $('inp-phone').focus();
    } else if (tab === 'qr') {
      startQrFlow();
    }
  }

  function showLoginScreen(authState, opts = {}) {
    $('app-shell').classList.add('hidden');
    $('login-screen').classList.remove('hidden');
    state.hasApiCredentials = !authState || authState.hasApiCredentials !== false;
    const cancelBtn = $('btn-cancel-add-account');
    if (cancelBtn) cancelBtn.classList.toggle('hidden', !opts.allowCancel);
    $('inp-code').value = '';
    $('inp-2fa').value = '';
    switchAuthTab('qr', { skipFocus: true });
  }

  function renderDrawerAccounts() {
    const list = $('drawer-accounts-list');
    const wrap = $('drawer-accounts');
    const chev = $('btn-toggle-accounts');
    if (wrap) wrap.classList.toggle('hidden', !state.accountsOpen);
    if (chev) {
      chev.classList.toggle('open', state.accountsOpen);
      chev.setAttribute('aria-expanded', state.accountsOpen ? 'true' : 'false');
    }
    if (!list) return;
    const accounts = (state.auth && Array.isArray(state.auth.accounts)) ? state.auth.accounts : [];
    const activeId = state.auth && state.auth.me ? String(state.auth.me.id) : String((state.auth && state.auth.activeAccountId) || '');
    list.innerHTML = '';
    for (const acc of accounts) {
      if (String(acc.id) === activeId) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'drawer-item drawer-account-item';
      const av = document.createElement('div');
      av.className = 'avatar avatar-xs';
      setAvatarEl(av, acc.name, acc.id, acc.avatarUrl);
      const lbl = document.createElement('span');
      lbl.textContent = acc.name || acc.username || 'Account';
      btn.append(av, lbl);
      btn.onclick = async () => {
        setDrawerOpen(false);
        showToast(`Switching to ${acc.name}...`, 2500);
        const res = await tg.switchAccount(acc.id);
        if (res && res.ok && res.state) {
          state.activePeerId = '';
          state.dialogs = [];
          state.messages = [];
          $('active-chat-view').classList.add('hidden');
          $('empty-chat-state').classList.remove('hidden');
          await enterApp(res.state);
        } else if (res && res.needAuth) {
          showLoginScreen(res.state);
          showLoginError(res.error || 'Session expired. Please sign in again.');
        } else {
          showToast((res && res.error) || 'Failed to switch account.');
        }
      };
      list.appendChild(btn);
    }
  }

  async function enterApp(authState) {
    state.auth = authState;
    state.returnAccountId = '';
    state.ghostMode = authState.ghostMode !== undefined ? Boolean(authState.ghostMode) : true;
    state.blockedCount = Number(authState.blockedCount || 0);

    $('btn-cancel-add-account').classList.add('hidden');
    $('login-screen').classList.add('hidden');
    $('app-shell').classList.remove('hidden');

    if (authState.me) {
      $('drawer-name').textContent = authState.me.name || 'User';
      const badgesEl = $('drawer-badges');
      if (badgesEl) badgesEl.innerHTML = renderNameBadgesHtml(authState.me, 'sm');
      const statusBtn = $('btn-set-emoji-status');
      if (statusBtn) {
        statusBtn.textContent = authState.me.emojiStatusId ? 'Change Emoji Status' : 'Set Emoji Status';
      }
      setAvatarEl($('drawer-avatar'), authState.me.name, authState.me.id, authState.me.avatarUrl);
    }
    renderDrawerAccounts();
    tg.getAppInfo().then((info) => {
      const el = $('drawer-version-line');
      if (el && info && info.version) {
        el.innerHTML = `Version ${escapeHtml(info.version)} ${escapeHtml(info.arch || '')} &ndash; <button type="button" id="nav-about" class="drawer-about-link">About</button>`;
        const ab = $('nav-about');
        if (ab) ab.onclick = () => { setDrawerOpen(false); openAboutModal(info); };
      }
    }).catch(() => {});

    updateGhostUi();
    await Promise.all([refreshHistoryCounts(), loadFolders(), loadDialogs()]);
  }

  // ---------- Sidebar, Folders & Chat List ----------
  async function loadFolders() {
    try {
      const res = await tg.getFolders();
      if (res && res.ok) {
        state.folders = res.folders || [];
        if (
          state.activeFolder !== 'all' &&
          state.activeFolder !== 'archived' &&
          !state.folders.some((f) => String(f.id) === String(state.activeFolder))
        ) {
          state.activeFolder = 'all';
        }
        renderFolderTabs();
        renderChatList();
      }
    } catch {}
  }

  async function loadDialogs() {
    const list = $('chat-list');
    if (list && !state.dialogs.length) {
      list.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:24px 12px;font-size:13px">Loading chats...</div>';
    }
    try {
      const res = await tg.getDialogs(400);
      if (res && res.ok) {
        state.dialogs = res.dialogs || [];
        state.dialogsError = '';
        renderFolderTabs();
        renderChatList();
        const archivedCount = state.dialogs.filter((d) => d.archived).length;
        const ab = $('nav-archived-badge');
        if (archivedCount > 0) {
          ab.textContent = String(archivedCount);
          ab.classList.remove('hidden');
        } else {
          ab.classList.add('hidden');
        }
      } else {
        state.dialogsError = (res && res.error) || 'Could not load chats.';
        renderChatList();
      }
    } catch (err) {
      state.dialogsError = String((err && err.message) || err);
      renderChatList();
      showToast(`Failed to load chats: ${state.dialogsError}`);
    }
  }

  function dialogMatchesFolder(d, folderKey) {
    if (folderKey === 'archived') return Boolean(d.archived);
    if (folderKey === 'all') return !d.archived;
    const f = state.folders.find((x) => String(x.id) === String(folderKey));
    if (!f) return !d.archived;
    const pid = String(d.peerId);
    if (f.excludeIds.includes(pid)) return false;
    if (f.includeIds.includes(pid)) return true;
    if (f.excludeArchived && d.archived) return false;
    if (f.excludeMuted && d.muted) return false;
    if (f.excludeRead && d.unreadCount === 0) return false;
    if (f.groups && d.kind === 'group') return true;
    if (f.broadcasts && d.kind === 'channel') return true;
    if (f.bots && d.isBot) return true;
    if (d.kind === 'private' && !d.isBot) {
      if (d.isContact === true && f.contacts) return true;
      if (d.isContact === false && f.nonContacts) return true;
      if (d.isContact === undefined && (f.contacts || f.nonContacts)) return true;
    }
    return false;
  }

  function renderFolderTabs() {
    const wrap = $('folder-tabs');
    if (!wrap) return;
    const tabs = [{ id: 'all', title: 'All' }];
    for (const f of state.folders) {
      tabs.push({ id: String(f.id), title: f.title });
    }
    if (state.dialogs.some((d) => d.archived)) {
      tabs.push({ id: 'archived', title: 'Archived' });
    }

    wrap.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'folder-tab' + (state.activeFolder === t.id ? ' active' : '');
      const unread = state.dialogs
        .filter((d) => dialogMatchesFolder(d, t.id) && d.unreadCount > 0)
        .length;
      btn.innerHTML = `<span>${escapeHtml(t.title)}</span>${unread > 0 ? `<span class="folder-badge">${unread}</span>` : ''}`;
      btn.onclick = () => {
        state.activeFolder = t.id;
        renderFolderTabs();
        renderChatList();
      };
      wrap.appendChild(btn);
    }
  }

  function renderChatList() {
    const list = $('chat-list');
    if (!list) return;
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.dialogs.filter((d) => {
      if (!dialogMatchesFolder(d, state.activeFolder)) return false;
      if (!q) return true;
      return (
        String(d.title || '').toLowerCase().includes(q) ||
        String(d.lastMessage || '').toLowerCase().includes(q) ||
        String(d.username || '').toLowerCase().includes(q)
      );
    });

    if (state.activeFolder !== 'all' && state.activeFolder !== 'archived') {
      const f = state.folders.find((x) => String(x.id) === String(state.activeFolder));
      if (f && Array.isArray(f.pinnedIds) && f.pinnedIds.length) {
        const pinRank = new Map(f.pinnedIds.map((id, idx) => [String(id), idx]));
        filtered.sort((a, b) => {
          const ra = pinRank.has(String(a.peerId)) ? pinRank.get(String(a.peerId)) : Infinity;
          const rb = pinRank.has(String(b.peerId)) ? pinRank.get(String(b.peerId)) : Infinity;
          if (ra !== rb) return ra - rb;
          return Number(b.date || 0) - Number(a.date || 0);
        });
      }
    }

    list.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'text-align:center;color:var(--text-muted);padding:28px 14px;font-size:13px;line-height:1.5';
      if (state.dialogsError) {
        empty.innerHTML = `<div>${escapeHtml(state.dialogsError)}</div>`;
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'm-btn accent';
        retry.style.marginTop = '10px';
        retry.textContent = 'Retry';
        retry.onclick = () => loadDialogs();
        empty.appendChild(retry);
      } else if (q) {
        empty.textContent = 'No matching chats.';
      } else if (state.activeFolder === 'all') {
        empty.textContent = 'No chats found.';
      } else {
        empty.textContent = 'No chats in this folder.';
      }
      list.appendChild(empty);
      return;
    }
    for (const d of filtered) {
      const row = document.createElement('div');
      row.className = 'chat-row' + (String(d.peerId) === String(state.activePeerId) ? ' active' : '');
      row.dataset.peerId = d.peerId;

      const av = document.createElement('div');
      av.className = 'avatar avatar-md';
      setAvatarEl(av, d.title, d.peerId, d.avatarUrl);

      const body = document.createElement('div');
      body.className = 'chat-row-body';

      const top = document.createElement('div');
      top.className = 'chat-row-top';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'chat-row-title-wrap';
      const titleEl = document.createElement('span');
      titleEl.className = 'chat-row-title';
      titleEl.textContent = d.title;
      titleWrap.appendChild(titleEl);
      const badgesHtml = renderNameBadgesHtml(d, 'sm');
      if (badgesHtml) {
        const bWrap = document.createElement('span');
        bWrap.className = 'name-badges';
        bWrap.innerHTML = badgesHtml;
        titleWrap.appendChild(bWrap);
      }
      if (d.muted) {
        const muteEl = document.createElement('span');
        muteEl.className = 'chat-row-mute';
        muteEl.innerHTML = faIcon('volume-xmark');
        titleWrap.appendChild(muteEl);
      }
      const tmEl = document.createElement('span');
      tmEl.className = 'chat-row-time';
      tmEl.textContent = formatTime(d.date);
      top.append(titleWrap, tmEl);

      const bottom = document.createElement('div');
      bottom.className = 'chat-row-bottom';
      const prevEl = document.createElement('div');
      prevEl.className = 'chat-row-preview';
      if (d.lastSender) {
        prevEl.innerHTML = `<span class="chat-row-sender">${escapeHtml(d.lastSender)}: </span>${escapeHtml(d.lastMessage)}`;
      } else {
        prevEl.textContent = d.lastMessage || 'No messages';
      }

      const badges = document.createElement('div');
      badges.className = 'chat-row-badges';
      if (d.pinned && d.unreadCount === 0) {
        const pin = document.createElement('span');
        pin.className = 'chat-row-pin';
        pin.innerHTML = faIcon('thumbtack');
        badges.appendChild(pin);
      }
      if (d.unreadCount > 0) {
        const b = document.createElement('span');
        b.className = 'unread-badge' + (d.muted ? ' muted' : '');
        b.textContent = d.unreadCount > 999 ? `${(d.unreadCount / 1000).toFixed(1)}K` : String(d.unreadCount);
        badges.appendChild(b);
      }
      bottom.append(prevEl, badges);

      body.append(top, bottom);
      row.append(av, body);
      row.onclick = () => openChat(d.peerId);
      row.oncontextmenu = (e) => {
        e.preventDefault();
        openChatContextMenu(e, d);
      };
      attachLongPress(row, (pt) => openChatContextMenu({ clientX: pt.x, clientY: pt.y }, d));
      list.appendChild(row);
    }
  }

  // ---------- Active Chat & Messages ----------
  async function openChat(peerId) {
    stopActiveVoice();
    state.activePeerId = String(peerId);
    $('app-shell').classList.add('mobile-chat-open');
    state.pinnedHidden = false;
    state.hasMoreOlder = true;
    state.selectMode = false;
    state.selectedIds.clear();
    state.replyToMsg = null;
    state.editingMsg = null;
    updateComposeContext();
    $('selection-bar').classList.add('hidden');
    $('column-right').classList.add('hidden');

    renderChatList();
    $('empty-chat-state').classList.add('hidden');
    $('active-chat-view').classList.remove('hidden');

    const dlg = state.dialogs.find((d) => String(d.peerId) === state.activePeerId);
    updateChatHeader(dlg);
    updateChatBottomBar(dlg);

    $('messages-list').innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:24px">Loading messages...</div>';

    try {
      const [msgRes, histRes] = await Promise.all([
        tg.getMessages({ peerId: state.activePeerId, offsetId: 0, limit: 50 }),
        tg.getHistory({ peerId: state.activePeerId })
      ]);
      if (histRes && histRes.ok) {
        state.peerHistory.set(state.activePeerId, histRes.entries || []);
      }
      if (msgRes && msgRes.ok) {
        state.messages = msgRes.messages || [];
        state.pinnedMsg = msgRes.pinnedMsg || null;
        state.activeMeta = msgRes.meta || dlg;
        state.hasMoreOlder = state.messages.length >= 45;
        updateChatHeader(dlg);
        renderPinnedBar();
        renderMessages(true);
      }
      updateHistoryBadges();
    } catch (err) {
      $('messages-list').innerHTML = `<div style="text-align:center;color:var(--danger);padding:24px">${escapeHtml(err.message || err)}</div>`;
    }
  }

  function formatBubbleTime(ms) {
    if (!ms) return '';
    return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(Number(sec || 0)));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function buildMetaHtml(m) {
    const parts = [];
    if (m.views) parts.push(`${faIcon('eye')} ${m.views}`);
    if (m.editDate) parts.push('edited');
    parts.push(escapeHtml(formatBubbleTime(m.date)));
    if (m.out) parts.push(faIcon('check-double'));
    return parts.join(' ');
  }

  let activeVoiceState = null; // { audio, btn, bars, msgId }

  function stopActiveVoice() {
    if (!activeVoiceState) return;
    try { activeVoiceState.audio.pause(); } catch {}
    if (activeVoiceState.btn) activeVoiceState.btn.innerHTML = faIcon('play');
    activeVoiceState = null;
  }

  function updateChatHeader(dlg) {
    const meta = state.activeMeta || {};
    const title = (dlg && dlg.title) || meta.title || `Chat ${state.activePeerId}`;
    const avatarUrl = (dlg && dlg.avatarUrl) || '';
    setAvatarEl($('chat-avatar'), title, state.activePeerId, avatarUrl);
    $('chat-title').textContent = title;
    const hBadges = $('chat-header-badges');
    if (hBadges) hBadges.innerHTML = renderNameBadgesHtml(dlg, 'sm');

    const kind = (dlg && dlg.kind) || meta.kind || 'private';
    const online = Boolean(meta.online !== undefined ? meta.online : (dlg && dlg.online));
    let sub = '';
    if (kind === 'channel') {
      const cnt = (dlg && dlg.membersCount) || meta.membersCount || 0;
      sub = cnt ? `${cnt.toLocaleString()} subscribers` : 'Channel';
    } else if (kind === 'group') {
      const cnt = (dlg && dlg.membersCount) || meta.membersCount || 0;
      sub = cnt ? `${cnt.toLocaleString()} members` : 'Group';
    } else {
      sub = meta.statusText || (dlg && dlg.statusText) || (dlg && dlg.username) || 'last seen recently';
    }
    const subEl = $('chat-subtitle');
    subEl.textContent = sub;
    subEl.style.color = online ? 'var(--accent-bright)' : '';
  }

  function updateChatBottomBar(dlg) {
    const canSend = dlg ? dlg.canSend : true;
    $('composer-bar').classList.toggle('hidden', !canSend);
    $('channel-bar').classList.toggle('hidden', canSend);
    if (!canSend && dlg) {
      $('btn-channel-mute').textContent = dlg.muted ? 'Unmute' : 'Mute';
    }
  }

  function renderPinnedBar() {
    const bar = $('pinned-bar');
    if (!state.pinnedMsg || state.pinnedHidden) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const txt = state.pinnedMsg.text || (state.pinnedMsg.media ? state.pinnedMsg.media.label : 'Pinned message');
    $('pinned-text').textContent = txt;
  }

  function renderMessages(scrollToEnd = false) {
    const list = $('messages-list');
    const scroller = $('messages-scroll');
    if (!list) return;

    $('load-older-wrap').classList.toggle('hidden', !state.hasMoreOlder);

    const historyEntries = state.peerHistory.get(state.activePeerId) || [];
    const editMap = new Map();
    const deletedList = [];
    for (const e of historyEntries) {
      if (e.type === 'edited' && e.mid) editMap.set(Number(e.mid), e);
      if (e.type === 'deleted' && e.mid) deletedList.push(e);
    }

    const domIds = new Set(state.messages.map((m) => Number(m.id)));
    const combined = [];
    for (const m of state.messages) combined.push({ kind: 'msg', id: Number(m.id), date: m.date, data: m });

    const minId = state.messages.length ? Number(state.messages[0].id) : 0;
    for (const d of deletedList) {
      if (domIds.has(Number(d.mid))) continue;
      if (minId && Number(d.mid) < minId && state.messages.length > 35) continue;
      combined.push({ kind: 'deleted', id: Number(d.mid), date: d.originalDate || d.eventDate, data: d });
    }
    combined.sort((a, b) => a.id - b.id);

    // Collapse consecutive photo/video messages sharing the same groupedId into album items
    const grouped = [];
    for (let i = 0; i < combined.length; i++) {
      const cur = combined[i];
      if (
        cur.kind === 'msg' &&
        cur.data &&
        !cur.data.service &&
        cur.data.groupedId &&
        cur.data.media &&
        (cur.data.media.category === 'photos' || cur.data.media.category === 'videos')
      ) {
        const album = [cur.data];
        while (i + 1 < combined.length) {
          const nxt = combined[i + 1];
          if (
            nxt.kind === 'msg' &&
            nxt.data &&
            !nxt.data.service &&
            nxt.data.groupedId === cur.data.groupedId &&
            nxt.data.out === cur.data.out &&
            nxt.data.media &&
            (nxt.data.media.category === 'photos' || nxt.data.media.category === 'videos')
          ) {
            album.push(nxt.data);
            i++;
          } else {
            break;
          }
        }
        if (album.length > 1) {
          grouped.push({ kind: 'album', id: album[0].id, date: album[0].date, out: album[0].out, items: album });
        } else {
          grouped.push(cur);
        }
      } else {
        grouped.push(cur);
      }
    }

    const rowOutOf = (it) => (it.kind === 'msg' || it.kind === 'album' ? Boolean(it.kind === 'album' ? it.out : it.data.out) : Boolean(it.data.out));
    const isService = (it) => it.kind === 'msg' && it.data.service;

    list.innerHTML = '';
    let lastDay = '';

    for (let i = 0; i < grouped.length; i++) {
      const item = grouped[i];
      const day = item.date ? new Date(item.date).toDateString() : '';
      if (day && day !== lastDay) {
        lastDay = day;
        const div = document.createElement('div');
        div.className = 'date-divider';
        div.innerHTML = `<span class="date-pill">${escapeHtml(formatDateHeading(item.date))}</span>`;
        list.appendChild(div);
      }

      const prevItem = grouped[i - 1];
      const nextItem = grouped[i + 1];
      const sameDayPrev = prevItem && prevItem.date && new Date(prevItem.date).toDateString() === day && !isService(prevItem);
      const sameDayNext = nextItem && nextItem.date && new Date(nextItem.date).toDateString() === day && !isService(nextItem);
      const groupPrev = Boolean(sameDayPrev && !isService(item) && rowOutOf(prevItem) === rowOutOf(item));
      const groupNext = Boolean(sameDayNext && !isService(item) && rowOutOf(nextItem) === rowOutOf(item));

      if (item.kind === 'deleted') {
        const el = buildDeletedGhostRow(item.data);
        if (groupPrev) el.classList.add('grouped-prev');
        if (groupNext) el.classList.add('grouped-next');
        list.appendChild(el);
      } else if (item.kind === 'album') {
        const el = buildAlbumRow(item.items, editMap);
        if (groupPrev) el.classList.add('grouped-prev');
        if (groupNext) el.classList.add('grouped-next');
        list.appendChild(el);
      } else {
        const m = item.data;
        if (m.service) {
          const srv = document.createElement('div');
          srv.className = 'date-divider';
          srv.innerHTML = `<span class="date-pill">${escapeHtml(m.text)}</span>`;
          list.appendChild(srv);
        } else {
          const el = buildMessageRow(m, editMap.get(Number(m.id)));
          if (groupPrev) el.classList.add('grouped-prev');
          if (groupNext) el.classList.add('grouped-next');
          list.appendChild(el);
        }
      }
    }

    if (scrollToEnd && scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  function buildReplyPreviewEl(replyPreview, replyToMsgId) {
    const rep = document.createElement('div');
    rep.className = 'bubble-reply';
    if (replyPreview.thumbUrl) {
      const th = document.createElement('img');
      th.className = 'bubble-reply-thumb';
      th.src = replyPreview.thumbUrl;
      th.alt = '';
      rep.appendChild(th);
    }
    const body = document.createElement('div');
    body.className = 'bubble-reply-body';
    body.innerHTML = `<div class="bubble-reply-who">${escapeHtml(replyPreview.sender)}</div><div class="bubble-reply-txt">${escapeHtml(replyPreview.text)}</div>`;
    rep.appendChild(body);
    rep.onclick = () => scrollToMessage(replyToMsgId);
    return rep;
  }

  function buildAlbumRow(items) {
    const first = items[0];
    const captionMsg = items.find((x) => x.text) || first;
    const replyMsg = items.find((x) => x.replyPreview);
    const hasText = Boolean(captionMsg && captionMsg.text);
    const hasReactions = Boolean(captionMsg.reactions && captionMsg.reactions.length);
    const row = document.createElement('div');
    row.className = 'msg-row' + (first.out ? ' out' : '') + (state.selectedIds.has(first.id) ? ' selected' : '');
    row.dataset.msgId = String(first.id);

    const bubble = document.createElement('div');
    bubble.className = 'bubble' + (!hasText && !hasReactions ? ' media-only' : '') + (replyMsg ? ' has-reply' : '');

    if (!first.out && first.senderName && state.activeMeta && state.activeMeta.kind !== 'private') {
      const s = document.createElement('div');
      s.className = 'bubble-sender';
      s.textContent = first.senderName;
      bubble.appendChild(s);
    }
    if (replyMsg) {
      bubble.appendChild(buildReplyPreviewEl(replyMsg.replyPreview, replyMsg.replyToMsgId));
    }

    const mediaWrap = document.createElement('div');
    mediaWrap.className = 'bubble-media';
    const grid = document.createElement('div');
    grid.className = `bubble-album cols-2 count-${items.length}`;
    for (const m of items) {
      const cell = document.createElement('div');
      cell.className = 'bubble-album-cell';
      const img = document.createElement('img');
      img.alt = (m.media && m.media.fileName) || 'Photo';
      if (m.media.fileUrl || m.media.thumbUrl) {
        img.src = m.media.fileUrl || m.media.thumbUrl;
      } else {
        tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: true }).then((res) => {
          if (res && res.ok && res.url) img.src = res.url;
        });
      }
      cell.appendChild(img);
      if (m.media.category === 'videos') {
        const play = document.createElement('div');
        play.className = 'bubble-video-play';
        play.innerHTML = faIcon('play');
        cell.appendChild(play);
      }
      cell.onclick = async () => {
        const isVid = m.media.category === 'videos';
        const full = m.media.fileUrl
          ? { ok: true, url: m.media.fileUrl, filePath: m.media.filePath }
          : await tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: false });
        if (full && full.ok) {
          openMediaLightbox({ title: m.media.fileName, url: full.url, filePath: full.filePath, category: isVid ? 'videos' : 'photos' });
        } else if (img.src && !isVid) {
          openMediaLightbox({ title: m.media.fileName, url: img.src, category: 'photos' });
        }
      };
      grid.appendChild(cell);
    }
    mediaWrap.appendChild(grid);
    if (!hasText) {
      const timePill = document.createElement('div');
      timePill.className = 'bubble-media-time';
      timePill.innerHTML = buildMetaHtml(captionMsg);
      mediaWrap.appendChild(timePill);
    }
    bubble.appendChild(mediaWrap);

    if (hasText) {
      const txt = document.createElement('div');
      txt.className = 'bubble-text';
      txt.innerHTML = `${formatRichText(captionMsg.text, captionMsg.customEmojis)}<span class="bubble-meta-inline">${buildMetaHtml(captionMsg)}</span>`;
      bubble.appendChild(txt);
    }
    if (hasReactions) {
      const reacts = document.createElement('div');
      reacts.className = 'bubble-reactions';
      for (const r of captionMsg.reactions.slice(0, 6)) {
        const p = document.createElement('span');
        p.className = 'reaction-pill';
        p.textContent = `${r.emoji} ${r.count}`;
        reacts.appendChild(p);
      }
      bubble.appendChild(reacts);
    }

    row.appendChild(bubble);
    return row;
  }

  function buildMessageRow(m, editEntry) {
    const row = document.createElement('div');
    row.className = 'msg-row' + (m.out ? ' out' : '') + (state.selectedIds.has(m.id) ? ' selected' : '');
    row.dataset.msgId = String(m.id);

    if (state.selectMode) {
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'msg-select-box';
      cb.checked = state.selectedIds.has(m.id);
      cb.onchange = () => {
        if (cb.checked) state.selectedIds.add(m.id);
        else state.selectedIds.delete(m.id);
        row.classList.toggle('selected', cb.checked);
        $('selection-count').textContent = `${state.selectedIds.size} selected`;
      };
      row.appendChild(cb);
    }

    const isPhotoOrVideo = m.media && (m.media.category === 'photos' || m.media.category === 'videos');
    const isVoiceOrAudio = m.media && m.media.category === 'audio';
    const hasReactions = Boolean(m.reactions && m.reactions.length);
    const mediaOnlyVisual = Boolean(isPhotoOrVideo && !m.text && !editEntry);

    const bubble = document.createElement('div');
    bubble.className = 'bubble' + (mediaOnlyVisual ? ' media-only' : '') + (m.replyPreview ? ' has-reply' : '');

    if (!m.out && m.senderName && state.activeMeta && state.activeMeta.kind !== 'private') {
      const s = document.createElement('div');
      s.className = 'bubble-sender';
      s.textContent = m.senderName;
      bubble.appendChild(s);
    }

    if (m.replyPreview) {
      bubble.appendChild(buildReplyPreviewEl(m.replyPreview, m.replyToMsgId));
    }

    if (m.media) {
      const medEl = buildMessageMediaEl(m, mediaOnlyVisual);
      bubble.appendChild(medEl);
    }

    if (m.text) {
      const txt = document.createElement('div');
      txt.className = 'bubble-text';
      const inlineMeta = !editEntry ? `<span class="bubble-meta-inline">${buildMetaHtml(m)}</span>` : '';
      txt.innerHTML = `${formatRichText(m.text, m.customEmojis)}${inlineMeta}`;
      bubble.appendChild(txt);
    }

    if (editEntry) {
      const box = document.createElement('div');
      box.className = 'inline-edit-box';
      box.title = 'Click to open History';
      box.onclick = () => openHistoryModal(state.activePeerId);
      const lbl = document.createElement('span');
      lbl.className = 'inline-edit-lbl';
      lbl.innerHTML = `${faIcon('pen')} Original (before edit):`;
      box.appendChild(lbl);

      if (editEntry.oldThumbDataUrl || editEntry.oldMediaPath || (editEntry.oldMediaLabel && editEntry.oldMediaLabel !== editEntry.mediaLabel)) {
        appendHistoryMediaBlock(box, {
          label: editEntry.oldMediaLabel,
          thumbDataUrl: editEntry.oldThumbDataUrl,
          mediaPath: editEntry.oldMediaPath,
          mediaMime: editEntry.mediaMime,
          mediaName: editEntry.mediaName,
          mediaCategory: editEntry.mediaCategory
        });
      }
      if (editEntry.oldText) {
        const t = document.createElement('div');
        t.textContent = editEntry.oldText;
        box.appendChild(t);
      }
      bubble.appendChild(box);
    }

    if (hasReactions) {
      const reacts = document.createElement('div');
      reacts.className = 'bubble-reactions';
      for (const r of m.reactions.slice(0, 6)) {
        const p = document.createElement('span');
        p.className = 'reaction-pill';
        p.textContent = `${r.emoji} ${r.count}`;
        reacts.appendChild(p);
      }
      bubble.appendChild(reacts);
    }

    if (editEntry || (!m.text && !mediaOnlyVisual && !isVoiceOrAudio)) {
      const footer = document.createElement('div');
      footer.className = 'bubble-footer';
      const meta = document.createElement('div');
      meta.className = 'bubble-meta';
      meta.innerHTML = buildMetaHtml(m);
      footer.appendChild(meta);
      bubble.appendChild(footer);
    }

    const hoverActs = document.createElement('div');
    hoverActs.className = 'bubble-actions-hover';
    const repBtn = document.createElement('button');
    repBtn.type = 'button';
    repBtn.className = 'icon-btn sm';
    repBtn.title = 'Reply';
    repBtn.innerHTML = faIcon('reply');
    repBtn.onclick = () => {
      state.editingMsg = null;
      state.replyToMsg = m;
      updateComposeContext();
      $('inp-message').focus();
    };
    hoverActs.appendChild(repBtn);

    if (m.out && m.text) {
      const edtBtn = document.createElement('button');
      edtBtn.type = 'button';
      edtBtn.className = 'icon-btn sm';
      edtBtn.title = 'Edit';
      edtBtn.innerHTML = faIcon('pen');
      edtBtn.onclick = () => {
        state.replyToMsg = null;
        state.editingMsg = m;
        $('inp-message').value = m.text;
        updateComposeContext();
        $('inp-message').focus();
      };
      hoverActs.appendChild(edtBtn);
    }

    if (m.out || (state.activeMeta && state.activeMeta.kind === 'private')) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn sm';
      delBtn.title = 'Delete';
      delBtn.innerHTML = faIcon('trash');
      delBtn.onclick = async () => {
        await tg.deleteMessages({ peerId: state.activePeerId, msgIds: [m.id], revoke: true });
      };
      hoverActs.appendChild(delBtn);
    }

    bubble.oncontextmenu = (e) => {
      if (window.getSelection && String(window.getSelection()).trim()) return;
      e.preventDefault();
      openMessageContextMenu(e, m);
    };
    attachLongPress(bubble, (pt) => openMessageContextMenu({ clientX: pt.x, clientY: pt.y }, m));
    bubble.ondblclick = (e) => {
      if (e.target.closest('a, img, video, button, .bubble-reply, .voice-wave')) return;
      state.editingMsg = null;
      state.replyToMsg = m;
      updateComposeContext();
      $('inp-message').focus();
    };

    if (m.out) {
      row.append(hoverActs, bubble);
    } else {
      row.append(bubble, hoverActs);
    }
    return row;
  }

  function buildMessageMediaEl(m, showCornerTime = false) {
    const wrap = document.createElement('div');
    wrap.className = 'bubble-media';
    const med = m.media;

    if (med.category === 'photos') {
      const img = document.createElement('img');
      img.className = 'bubble-media-img';
      img.alt = med.fileName || 'Photo';
      if (med.fileUrl || med.thumbUrl) {
        img.src = med.fileUrl || med.thumbUrl;
      } else {
        img.style.width = '240px';
        img.style.height = '180px';
        tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: true }).then((res) => {
          if (res && res.ok && res.url) {
            img.src = res.url;
            img.style.width = '';
            img.style.height = '';
          }
        });
      }
      img.onclick = async () => {
        const full = med.fileUrl ? { ok: true, url: med.fileUrl, filePath: med.filePath } : await tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: false });
        if (full && full.ok) {
          openMediaLightbox({ title: med.fileName, url: full.url, filePath: full.filePath, category: 'photos' });
        } else if (img.src) {
          openMediaLightbox({ title: med.fileName, url: img.src, category: 'photos' });
        }
      };
      wrap.appendChild(img);
      if (showCornerTime) {
        const pill = document.createElement('div');
        pill.className = 'bubble-media-time';
        pill.innerHTML = buildMetaHtml(m);
        wrap.appendChild(pill);
      }
      return wrap;
    }

    if (med.category === 'videos') {
      const box = document.createElement('div');
      box.className = 'bubble-video-box';
      const img = document.createElement('img');
      if (med.thumbUrl) {
        img.src = med.thumbUrl;
      } else {
        img.style.width = '260px';
        img.style.height = '160px';
        tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: true }).then((res) => {
          if (res && res.ok && res.url) {
            img.src = res.url;
            img.style.width = '';
            img.style.height = '';
          }
        });
      }
      const play = document.createElement('div');
      play.className = 'bubble-video-play';
      play.innerHTML = faIcon('play');
      box.append(img, play);
      if (med.isGif) {
        const gifBadge = document.createElement('div');
        gifBadge.className = 'bubble-gif-badge';
        gifBadge.textContent = 'GIF';
        box.appendChild(gifBadge);
      }
      if (showCornerTime) {
        const pill = document.createElement('div');
        pill.className = 'bubble-media-time';
        pill.innerHTML = buildMetaHtml(m);
        box.appendChild(pill);
      }
      box.onclick = async () => {
        showToast(`Loading ${med.isGif ? 'GIF' : 'video'} ${med.fileName}...`, 3500);
        const full = med.fileUrl ? { ok: true, url: med.fileUrl, filePath: med.filePath } : await tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: false });
        if (full && full.ok) {
          openMediaLightbox({ title: med.fileName, url: full.url, filePath: full.filePath, category: 'videos' });
        } else {
          showToast((full && full.error) || 'Could not load video.');
        }
      };
      wrap.appendChild(box);
      return wrap;
    }

    if (med.category === 'audio') {
      const box = document.createElement('div');
      box.className = 'bubble-voice';
      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'voice-play-btn';
      playBtn.innerHTML = faIcon('play');

      const body = document.createElement('div');
      body.className = 'voice-body';

      const wave = document.createElement('div');
      wave.className = 'voice-wave';
      const heights = Array.isArray(med.waveform) && med.waveform.length
        ? med.waveform
        : Array.from({ length: 32 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.7)));
      const bars = heights.map((h) => {
        const b = document.createElement('span');
        b.className = 'voice-bar';
        b.style.height = `${Math.max(4, Math.round(h * 22))}px`;
        wave.appendChild(b);
        return b;
      });

      const metaRow = document.createElement('div');
      metaRow.className = 'voice-meta-row';
      const sizeStr = formatBytes(med.size);
      const durLbl = document.createElement('span');
      durLbl.textContent = [formatDuration(med.duration), sizeStr].filter(Boolean).join(', ');
      const timeEl = document.createElement('span');
      timeEl.className = 'bubble-meta';
      timeEl.innerHTML = buildMetaHtml(m);
      metaRow.append(durLbl, timeEl);

      body.append(wave, metaRow);
      box.append(playBtn, body);

      let localAudio = null;
      const paintProgress = (ratio) => {
        const idx = Math.floor(ratio * bars.length);
        bars.forEach((b, i) => b.classList.toggle('played', i <= idx && ratio > 0));
      };

      const togglePlay = async () => {
        if (activeVoiceState && activeVoiceState.msgId === m.id) {
          stopActiveVoice();
          return;
        }
        stopActiveVoice();
        if (!localAudio) {
          playBtn.disabled = true;
          const full = med.fileUrl
            ? { ok: true, url: med.fileUrl, filePath: med.filePath }
            : await tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: false });
          playBtn.disabled = false;
          if (!full || !full.ok || !full.url) {
            showToast((full && full.error) || 'Could not load voice message.');
            return;
          }
          med.fileUrl = full.url;
          med.filePath = full.filePath;
          localAudio = new Audio(full.url);
          localAudio.ontimeupdate = () => {
            if (localAudio.duration) {
              paintProgress(localAudio.currentTime / localAudio.duration);
              durLbl.textContent = [formatDuration(localAudio.currentTime), sizeStr].filter(Boolean).join(', ');
            }
          };
          localAudio.onended = () => {
            paintProgress(0);
            durLbl.textContent = [formatDuration(med.duration), sizeStr].filter(Boolean).join(', ');
            stopActiveVoice();
          };
        }
        activeVoiceState = { audio: localAudio, btn: playBtn, bars, msgId: m.id };
        playBtn.innerHTML = faIcon('pause');
        localAudio.play().catch(() => stopActiveVoice());
      };

      playBtn.onclick = togglePlay;
      wave.onclick = (e) => {
        if (!localAudio || !localAudio.duration) return togglePlay();
        const rect = wave.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        localAudio.currentTime = ratio * localAudio.duration;
        paintProgress(ratio);
      };

      wrap.appendChild(box);
      return wrap;
    }

    const card = document.createElement('div');
    card.className = 'bubble-file-card';
    card.innerHTML = `
      <div class="bubble-file-ico">${faIcon('file')}</div>
      <div class="bubble-file-meta">
        <div class="bubble-file-name">${escapeHtml(med.fileName)}</div>
        <div class="bubble-file-size">${escapeHtml(formatBytes(med.size) || med.mimeType || 'File')}</div>
      </div>
    `;
    card.onclick = async () => {
      showToast(`Downloading ${med.fileName}...`, 4000);
      const full = med.fileUrl ? { ok: true, url: med.fileUrl, filePath: med.filePath } : await tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: false });
      if (full && full.ok) {
        tg.openLocalFile({ filePath: full.filePath });
      } else {
        showToast((full && full.error) || 'Download failed.');
      }
    };
    wrap.appendChild(card);
    return wrap;
  }

  function buildDeletedGhostRow(entry) {
    const row = document.createElement('div');
    row.className = 'msg-row' + (entry.out ? ' out' : '');
    const card = document.createElement('div');
    card.className = 'deleted-ghost-bubble';

    const head = document.createElement('div');
    head.className = 'deleted-ghost-head';
    head.innerHTML = `<span>${faIcon('trash')} Deleted${entry.senderName && !entry.out ? ` &middot; ${escapeHtml(entry.senderName)}` : ''}</span><span>${escapeHtml(new Date(entry.eventDate || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span>`;
    card.appendChild(head);

    appendHistoryMediaBlock(card, {
      label: entry.mediaLabel,
      thumbDataUrl: entry.thumbDataUrl,
      mediaPath: entry.mediaPath,
      mediaMime: entry.mediaMime,
      mediaName: entry.mediaName,
      mediaCategory: entry.mediaCategory
    });

    const bodyText = entry.oldText || entry.newText || '';
    if (bodyText) {
      const t = document.createElement('div');
      t.style.whiteSpace = 'pre-wrap';
      t.textContent = bodyText;
      card.appendChild(t);
    }

    row.appendChild(card);
    return row;
  }

  function scrollToMessage(msgId) {
    const el = document.querySelector(`.msg-row[data-msg-id="${msgId}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function updateComposeContext() {
    const box = $('compose-context');
    if (state.editingMsg) {
      box.classList.remove('hidden');
      $('compose-ctx-title').textContent = 'Editing message';
      $('compose-ctx-text').textContent = state.editingMsg.text || '';
    } else if (state.replyToMsg) {
      box.classList.remove('hidden');
      $('compose-ctx-title').textContent = `Reply to ${state.replyToMsg.senderName || 'Message'}`;
      $('compose-ctx-text').textContent = state.replyToMsg.text || (state.replyToMsg.media && state.replyToMsg.media.label) || '';
    } else {
      box.classList.add('hidden');
    }
  }

  async function submitComposer() {
    const input = $('inp-message');
    const text = input.value.trim();
    if (!text || !state.activePeerId) return;
    input.value = '';
    input.style.height = 'auto';

    try {
      if (state.editingMsg) {
        const msgId = state.editingMsg.id;
        state.editingMsg = null;
        updateComposeContext();
        await tg.editMessage({ peerId: state.activePeerId, msgId, text });
      } else {
        const replyTo = state.replyToMsg ? state.replyToMsg.id : 0;
        state.replyToMsg = null;
        updateComposeContext();
        const res = await tg.sendMessage({ peerId: state.activePeerId, text, replyTo });
        if (res && res.ok && res.message) {
          if (!state.messages.some((m) => m.id === res.message.id)) {
            state.messages.push(res.message);
            renderMessages(true);
          }
        }
      }
    } catch (err) {
      showToast(`Send failed: ${err.message || err}`);
    }
  }

  // ---------- History Media & Lightbox ----------
  function inferMediaKind(opts) {
    const cat = String(opts.mediaCategory || '');
    const lbl = String(opts.label || '');
    const mime = String(opts.mediaMime || '').toLowerCase();
    if (cat === 'videos' || mime.startsWith('video/') || lbl.startsWith('🎬')) return 'videos';
    if (cat === 'photos' || mime.startsWith('image/') || lbl.startsWith('📷')) return 'photos';
    if (cat === 'audio' || mime.startsWith('audio/') || lbl.startsWith('🎤') || lbl.startsWith('🎵')) return 'audio';
    return 'files';
  }

  function appendHistoryMediaBlock(container, opts) {
    const { label, thumbDataUrl, mediaPath, mediaMime, mediaName, mediaCategory } = opts;
    if (!label && !thumbDataUrl && !mediaPath) return;
    const kind = inferMediaKind({ mediaCategory, mediaMime, label });

    if (label) {
      const med = document.createElement('div');
      med.style.cssText = 'font-size:12.5px;font-weight:600;color:var(--accent-bright);margin-bottom:4px;display:flex;align-items:center;gap:6px;';
      const icon = kind === 'videos' ? 'film' : kind === 'photos' ? 'image' : kind === 'audio' ? 'volume-high' : 'paperclip';
      const clean = String(label).replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\s*/u, '');
      med.innerHTML = `${faIcon(icon)} <span>${escapeHtml(clean || label)}</span>`;
      container.appendChild(med);
    }

    if (thumbDataUrl) {
      const img = document.createElement('img');
      img.className = 'hist-thumb';
      img.src = thumbDataUrl;
      img.alt = mediaName || label || 'media';
      img.onclick = (e) => {
        e.stopPropagation();
        openMediaLightbox({
          title: mediaName || label,
          url: mediaPath ? `file:///${mediaPath.replace(/\\/g, '/')}` : thumbDataUrl,
          filePath: mediaPath,
          category: kind === 'videos' ? 'videos' : kind === 'audio' ? 'audio' : 'photos'
        });
      };
      container.appendChild(img);
    }

    if (mediaPath) {
      const acts = document.createElement('div');
      acts.className = 'media-acts';
      if (kind === 'videos' || kind === 'photos' || kind === 'audio') {
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'media-btn';
        playBtn.innerHTML = kind === 'videos' ? `${faIcon('play')} Play Video` : kind === 'audio' ? `${faIcon('volume-high')} Play Audio` : `${faIcon('image')} View Image`;
        playBtn.onclick = (e) => {
          e.stopPropagation();
          openMediaLightbox({
            title: mediaName || label,
            url: `file:///${mediaPath.replace(/\\/g, '/')}`,
            filePath: mediaPath,
            category: kind
          });
        };
        acts.appendChild(playBtn);
      }
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'media-btn';
      openBtn.innerHTML = `${faIcon('folder-open')} Open File`;
      openBtn.onclick = (e) => {
        e.stopPropagation();
        tg.openLocalFile({ filePath: mediaPath });
      };
      acts.appendChild(openBtn);
      container.appendChild(acts);
    }
  }

  function openMediaLightbox({ title, url, filePath, category }) {
    const old = document.getElementById('tgkid-lightbox');
    if (old) old.remove();

    const box = document.createElement('div');
    box.id = 'tgkid-lightbox';
    box.className = 'lightbox';

    if (category === 'videos') {
      const vid = document.createElement('video');
      vid.src = url;
      vid.controls = true;
      vid.autoplay = true;
      box.appendChild(vid);
    } else if (category === 'audio') {
      const aud = document.createElement('audio');
      aud.src = url;
      aud.controls = true;
      aud.autoplay = true;
      aud.style.width = 'min(420px, 85vw)';
      box.appendChild(aud);
    } else {
      const img = document.createElement('img');
      img.src = url;
      img.alt = title || 'Image';
      box.appendChild(img);
    }

    const bar = document.createElement('div');
    bar.className = 'lightbox-bar';
    const lbl = document.createElement('span');
    lbl.textContent = title || 'Media';
    bar.appendChild(lbl);

    if (filePath) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'm-btn';
      openBtn.innerHTML = `${faIcon('arrow-up-right-from-square')} Open on PC`;
      openBtn.onclick = () => tg.openLocalFile({ filePath });

      const showBtn = document.createElement('button');
      showBtn.type = 'button';
      showBtn.className = 'm-btn';
      showBtn.innerHTML = `${faIcon('folder-open')} Show in Folder`;
      showBtn.onclick = () => tg.openLocalFile({ filePath, reveal: true });
      bar.append(openBtn, showBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'm-btn accent';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => box.remove();
    bar.appendChild(closeBtn);

    box.appendChild(bar);
    box.onclick = (e) => { if (e.target === box) box.remove(); };
    document.body.appendChild(box);
  }

  // ---------- History, Export & Settings Modals ----------
  async function refreshHistoryCounts() {
    try {
      const res = await tg.getHistory({});
      if (res && res.ok) {
        state.historyCountsByPeer = res.countsByPeer || {};
        state.historyTotal = Number(res.total || 0);
        updateHistoryBadges();
      }
    } catch {}
  }

  function updateHistoryBadges() {
    const peerCount = state.activePeerId ? Number(state.historyCountsByPeer[state.activePeerId] || 0) : 0;
    const tot = $('lbl-hist-total');
    if (tot) tot.textContent = state.historyTotal > 0 ? String(state.historyTotal) : '';
    $('btn-open-history').classList.toggle('has-items', state.historyTotal > 0);

    const chBadge = $('lbl-chat-hist');
    if (chBadge) {
      chBadge.textContent = String(peerCount);
      chBadge.classList.toggle('hidden', peerCount === 0);
    }

    const navBadge = $('nav-history-badge');
    if (navBadge) {
      navBadge.textContent = String(state.historyTotal);
      navBadge.classList.toggle('hidden', state.historyTotal === 0);
    }
  }

  function updateGhostUi() {
    const btn = $('btn-ghost-toggle');
    if (!btn) return;
    btn.classList.toggle('is-on', state.ghostMode);
    const suffix = state.ghostMode && state.blockedCount > 0 ? ` &middot; ${state.blockedCount}` : '';
    btn.innerHTML = state.ghostMode
      ? `${faIcon('ghost')} <span>Ghost${suffix}</span>`
      : `${faIcon('eye')} <span>Read</span>`;
    btn.title = state.ghostMode
      ? `Ghost Mode ON (${state.blockedCount} read receipts blocked)`
      : 'Ghost Mode OFF (normal read receipts)';
  }

  async function openHistoryModal(initialPeerId = '') {
    const root = $('modal-root');
    let scopePeerId = initialPeerId || '';
    let filterType = 'all';
    let query = '';
    let entries = [];

    root.innerHTML = `
      <div class="modal-backdrop" id="hist-backdrop">
        <div class="modal-card wide">
          <div class="modal-head">
            <h3>${faIcon('clock')} Deleted &amp; Edited History</h3>
            <div class="modal-tabs" id="h-scope-tabs">
              ${state.activePeerId ? `<button type="button" class="modal-tab ${scopePeerId ? 'on' : ''}" data-scope="chat">This Chat</button>` : ''}
              <button type="button" class="modal-tab ${!scopePeerId ? 'on' : ''}" data-scope="all">All Chats</button>
            </div>
          </div>
          <div class="modal-head" style="margin-bottom:8px">
            <div class="modal-tabs" id="h-type-tabs">
              <button type="button" class="modal-tab on" data-type="all">All</button>
              <button type="button" class="modal-tab" data-type="deleted">${faIcon('trash')} Deleted</button>
              <button type="button" class="modal-tab" data-type="edited">${faIcon('pen')} Edited</button>
              <button type="button" class="modal-tab" data-type="media">${faIcon('photo-film')} Media &amp; Files</button>
            </div>
          </div>
          <input id="h-search" class="modal-search" placeholder="Search text, file name, chat, or sender..." autocomplete="off">
          <div id="h-list" class="hist-list"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn" id="h-clear">${faIcon('trash')} Clear</button>
            <button type="button" class="m-btn accent" id="h-export">${faIcon('download')} Export HTML/JSON</button>
            <button type="button" class="m-btn" id="h-close">Close</button>
          </div>
        </div>
      </div>
    `;

    const listEl = $('h-list');

    async function reload() {
      const res = await tg.getHistory({ peerId: scopePeerId });
      if (res && res.ok) {
        entries = res.entries || [];
        state.historyCountsByPeer = res.countsByPeer || {};
        state.historyTotal = Number(res.total || 0);
        updateHistoryBadges();
        render();
      }
    }

    function render() {
      const q = query.trim().toLowerCase();
      const filtered = entries.filter((e) => {
        if (filterType === 'media') {
          if (!e.mediaLabel && !e.oldMediaLabel && !e.thumbDataUrl && !e.oldThumbDataUrl && !e.mediaPath && !e.oldMediaPath) return false;
        } else if (filterType !== 'all' && e.type !== filterType) {
          return false;
        }
        if (!q) return true;
        return (
          String(e.chatTitle || '').toLowerCase().includes(q) ||
          String(e.senderName || '').toLowerCase().includes(q) ||
          String(e.oldText || '').toLowerCase().includes(q) ||
          String(e.newText || '').toLowerCase().includes(q) ||
          String(e.mediaLabel || '').toLowerCase().includes(q)
        );
      });

      listEl.innerHTML = '';
      if (!filtered.length) {
        listEl.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:34px 12px">No deleted or edited messages captured yet.</div>';
        return;
      }

      for (const e of filtered) {
        const card = document.createElement('div');
        card.className = 'hist-card';

        const head = document.createElement('div');
        head.className = 'hist-head';
        const who = document.createElement('div');
        who.className = 'hist-who';
        who.innerHTML = `<span class="badge-tag ${e.type === 'deleted' ? 'del' : 'edt'}">${e.type === 'deleted' ? 'DELETED' : 'EDITED'}</span>${escapeHtml(e.chatTitle)}${e.senderName ? ` &middot; ${escapeHtml(e.senderName)}` : ''}`;
        const tm = document.createElement('div');
        tm.className = 'hist-tm';
        tm.textContent = new Date(e.eventDate).toLocaleString();
        head.append(who, tm);
        card.appendChild(head);

        if (e.type === 'edited') {
          const oldBox = document.createElement('div');
          oldBox.className = 'diff-box old';
          oldBox.innerHTML = '<span class="diff-lbl">BEFORE</span>';
          appendHistoryMediaBlock(oldBox, {
            label: e.oldMediaLabel || e.mediaLabel,
            thumbDataUrl: e.oldThumbDataUrl || (!e.oldMediaLabel ? e.thumbDataUrl : ''),
            mediaPath: e.oldMediaPath || (!e.oldMediaLabel ? e.mediaPath : ''),
            mediaMime: e.mediaMime,
            mediaName: e.mediaName,
            mediaCategory: e.mediaCategory
          });
          oldBox.appendChild(document.createTextNode(e.oldText || (e.oldMediaLabel ? '' : '(empty)')));

          const newBox = document.createElement('div');
          newBox.className = 'diff-box new';
          newBox.innerHTML = '<span class="diff-lbl">AFTER</span>';
          if (e.mediaLabel && (e.mediaLabel !== e.oldMediaLabel || e.thumbDataUrl !== e.oldThumbDataUrl || e.mediaPath !== e.oldMediaPath)) {
            appendHistoryMediaBlock(newBox, {
              label: e.mediaLabel,
              thumbDataUrl: e.thumbDataUrl,
              mediaPath: e.mediaPath,
              mediaMime: e.mediaMime,
              mediaName: e.mediaName,
              mediaCategory: e.mediaCategory
            });
          }
          newBox.appendChild(document.createTextNode(e.newText || (e.mediaLabel ? '' : '(empty)')));
          card.append(oldBox, newBox);
        } else {
          appendHistoryMediaBlock(card, {
            label: e.mediaLabel,
            thumbDataUrl: e.thumbDataUrl,
            mediaPath: e.mediaPath,
            mediaMime: e.mediaMime,
            mediaName: e.mediaName,
            mediaCategory: e.mediaCategory
          });
          if (e.newText || e.oldText || (!e.mediaLabel && !e.thumbDataUrl && !e.mediaPath)) {
            const box = document.createElement('div');
            box.className = 'diff-box';
            box.textContent = e.newText || e.oldText || '(media only)';
            card.appendChild(box);
          }
        }
        listEl.appendChild(card);
      }
    }

    $('h-scope-tabs').onclick = (e) => {
      const btn = e.target.closest('button[data-scope]');
      if (!btn) return;
      scopePeerId = btn.dataset.scope === 'chat' && state.activePeerId ? state.activePeerId : '';
      document.querySelectorAll('#h-scope-tabs button').forEach((b) => b.classList.toggle('on', b === btn));
      reload();
    };

    $('h-type-tabs').onclick = (e) => {
      const btn = e.target.closest('button[data-type]');
      if (!btn) return;
      filterType = btn.dataset.type;
      document.querySelectorAll('#h-type-tabs button').forEach((b) => b.classList.toggle('on', b === btn));
      render();
    };

    $('h-search').oninput = (e) => {
      query = e.target.value;
      render();
    };

    $('h-export').onclick = async () => {
      const title = scopePeerId && state.activeMeta ? state.activeMeta.title : 'All_Chats';
      const res = await tg.exportHistoryLog({ peerId: scopePeerId, title });
      if (res && res.ok) showToast(`Exported ${res.count} history entries`);
    };

    $('h-clear').onclick = async () => {
      await tg.clearHistory({ peerId: scopePeerId });
      if (scopePeerId) state.peerHistory.set(scopePeerId, []);
      else state.peerHistory.clear();
      await reload();
      renderMessages(false);
      showToast('History cleared');
    };

    $('h-close').onclick = () => { root.innerHTML = ''; };
    $('hist-backdrop').onclick = (e) => { if (e.target.id === 'hist-backdrop') root.innerHTML = ''; };
    await reload();
  }

  async function openExportModal(preferSelected = false) {
    if (!state.activePeerId) return showToast('Open a chat first.');
    const dlg = state.dialogs.find((d) => String(d.peerId) === state.activePeerId);
    const title = (dlg && dlg.title) || (state.activeMeta && state.activeMeta.title) || 'Telegram Chat';
    if ((dlg && dlg.noforwards) || (state.activeMeta && state.activeMeta.noforwards)) {
      return showToast('Saving content is disabled by this group/channel owner.');
    }

    const settings = await tg.getSettings();
    const selectedIds = Array.from(state.selectedIds);
    const root = $('modal-root');

    root.innerHTML = `
      <div class="modal-backdrop" id="exp-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('download')} Save / Export "${escapeHtml(title)}"</h3></div>
          <div class="folder-row">
            <span id="exp-dir" class="folder-path">${escapeHtml(settings.downloadDir)}</span>
            <button type="button" class="link-btn" id="exp-change-dir">Change</button>
            <button type="button" class="link-btn" id="exp-open-root">Open</button>
          </div>
          <label class="field">
            <span>Messages to scan</span>
            <select id="exp-range">
              ${selectedIds.length ? `<option value="selected" ${preferSelected ? 'selected' : ''}>Selected messages (${selectedIds.length})</option>` : ''}
              <option value="100">Last 100 messages</option>
              <option value="500" ${!preferSelected || !selectedIds.length ? 'selected' : ''}>Last 500 messages</option>
              <option value="2000">Last 2,000 messages</option>
              <option value="0">Entire history</option>
            </select>
          </label>
          <div class="checks-grid">
            <label><input type="checkbox" id="exp-photos" checked> Photos</label>
            <label><input type="checkbox" id="exp-videos" checked> Videos &amp; GIFs</label>
            <label><input type="checkbox" id="exp-audio" checked> Voice &amp; Audio</label>
            <label><input type="checkbox" id="exp-files" checked> Files &amp; Docs</label>
            <label style="grid-column:1/-1"><input type="checkbox" id="exp-log" checked> Save chat log (HTML + JSON)</label>
          </div>
          <div id="exp-prog" class="prog-box hidden"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn hidden" id="exp-open-folder">${faIcon('folder-open')} Open Folder</button>
            <button type="button" class="m-btn" id="exp-close">Close</button>
            <button type="button" class="m-btn accent" id="exp-start">${faIcon('download')} Start Save</button>
          </div>
        </div>
      </div>
    `;

    let running = false;
    let exportDir = '';

    $('exp-change-dir').onclick = async () => {
      const res = await tg.chooseFolder();
      if (res && res.ok) $('exp-dir').textContent = res.downloadDir;
    };
    $('exp-open-root').onclick = () => tg.openFolder('');
    $('exp-open-folder').onclick = () => tg.openLocalFile({ filePath: exportDir });
    $('exp-close').onclick = () => {
      if (running) {
        tg.stopExport();
        $('exp-prog').textContent = 'Stopping...';
        return;
      }
      root.innerHTML = '';
    };
    $('exp-backdrop').onclick = (e) => { if (e.target.id === 'exp-backdrop' && !running) root.innerHTML = ''; };

    $('exp-start').onclick = async () => {
      if (running) return;
      running = true;
      $('exp-start').disabled = true;
      $('exp-close').textContent = 'Stop';
      $('exp-prog').classList.remove('hidden');
      $('exp-prog').textContent = 'Scanning messages...';

      const res = await tg.exportChat({
        peerId: state.activePeerId,
        title,
        rangeVal: $('exp-range').value,
        selectedIds,
        want: {
          photos: $('exp-photos').checked,
          videos: $('exp-videos').checked,
          audio: $('exp-audio').checked,
          files: $('exp-files').checked,
          log: $('exp-log').checked
        }
      });

      running = false;
      $('exp-start').disabled = false;
      $('exp-close').textContent = 'Close';
      if (res && res.ok) {
        exportDir = res.exportDir;
        $('exp-prog').textContent = `${res.aborted ? 'Stopped.' : 'Done!'} Saved ${res.savedFiles} files and ${res.messagesCount} messages.`;
        $('exp-open-folder').classList.remove('hidden');
      } else {
        $('exp-prog').textContent = (res && res.error) || 'Export failed.';
      }
    };
  }

  async function openEmojiStatusModal() {
    const root = $('modal-root');
    const currentId = (state.auth && state.auth.me && state.auth.me.emojiStatusId) || '';
    const isPremium = Boolean(state.auth && state.auth.me && state.auth.me.premium);
    root.innerHTML = `
      <div class="modal-backdrop" id="emst-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('star')} Emoji Status</h3></div>
          ${!isPremium ? '<p class="auth-hint" style="margin-bottom:8px">Note: Telegram requires Telegram Premium to display a custom emoji status on your account.</p>' : ''}
          <div id="emst-grid" class="emoji-status-grid">
            <div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px">Loading Telegram emoji statuses...</div>
          </div>
          <div id="emst-err" class="login-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn" id="emst-clear">Clear Status</button>
            <button type="button" class="m-btn accent" id="emst-close">Close</button>
          </div>
        </div>
      </div>
    `;
    const showErr = (msg) => {
      const el = $('emst-err');
      if (!el) return;
      if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
      el.textContent = msg;
      el.classList.remove('hidden');
    };
    const applyStatus = async (docId) => {
      showErr('');
      const res = await tg.setEmojiStatus({ documentId: docId || '' });
      if (res && res.ok) {
        if (res.state) {
          state.auth = res.state;
          const badgesEl = $('drawer-badges');
          if (badgesEl && res.state.me) badgesEl.innerHTML = renderNameBadgesHtml(res.state.me, 'sm');
          const statusBtn = $('btn-set-emoji-status');
          if (statusBtn && res.state.me) {
            statusBtn.textContent = res.state.me.emojiStatusId ? 'Change Emoji Status' : 'Set Emoji Status';
          }
        }
        root.innerHTML = '';
        showToast(docId ? 'Emoji status updated!' : 'Emoji status cleared');
      } else {
        showErr((res && res.error) || 'Could not update emoji status.');
      }
    };
    $('emst-clear').onclick = () => applyStatus('');
    $('emst-close').onclick = () => { root.innerHTML = ''; };
    $('emst-backdrop').onclick = (e) => { if (e.target.id === 'emst-backdrop') root.innerHTML = ''; };

    const res = await tg.getDefaultEmojiStatuses();
    const grid = $('emst-grid');
    if (!grid) return;
    const statuses = (res && res.statuses) || [];
    if (!statuses.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px">${escapeHtml((res && res.error) || 'No emoji statuses available.')}</div>`;
      return;
    }
    for (const s of statuses) emojiCache.set(String(s.id), s);
    grid.innerHTML = '';
    for (const s of statuses) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emoji-status-btn' + (String(s.id) === String(currentId) ? ' active' : '');
      btn.title = s.alt || 'Emoji Status';
      btn.innerHTML = makeCustomEmojiHtml(s.id, s.alt || '⭐', 'lg');
      btn.onclick = () => applyStatus(s.id);
      grid.appendChild(btn);
    }
  }

  async function openProfileModal(peerId = '') {
    const targetId = peerId || (state.auth && state.auth.me && state.auth.me.id) || '';
    if (!targetId) return;
    const root = $('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="prof-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('circle-user')} Profile</h3></div>
          <div id="prof-body" style="color:var(--text-muted);padding:28px 0;text-align:center">Loading profile...</div>
          <div class="modal-actions">
            <button type="button" class="m-btn accent" id="prof-close">Close</button>
          </div>
        </div>
      </div>
    `;
    $('prof-close').onclick = () => { root.innerHTML = ''; };
    $('prof-backdrop').onclick = (e) => { if (e.target.id === 'prof-backdrop') root.innerHTML = ''; };

    const res = await tg.getProfile(targetId);
    const body = $('prof-body');
    if (!body) return;
    if (!res || !res.ok || !res.profile) {
      body.innerHTML = `<div style="color:var(--danger)">${escapeHtml((res && res.error) || 'Could not load profile.')}</div>`;
      return;
    }

    const p = res.profile;
    let statusSub = '';
    if (p.kind === 'channel') statusSub = p.membersCount ? `${p.membersCount.toLocaleString()} subscribers` : 'Channel';
    else if (p.kind === 'group') statusSub = p.membersCount ? `${p.membersCount.toLocaleString()} members` : 'Group';
    else if (p.isBot) statusSub = 'bot';
    else if (p.online) statusSub = 'online';
    else if (p.lastSeen) statusSub = `last seen ${formatTime(p.lastSeen)}`;
    else statusSub = p.premium ? 'Telegram Premium' : 'Telegram User';

    const rows = [];
    if (p.phone) {
      rows.push(`<div class="profile-meta-row"><span>Phone</span><button type="button" class="profile-copy-val" data-copy="${escapeHtml(p.phone)}" data-copy-label="Phone">${escapeHtml(p.phone)}</button></div>`);
    }
    if (p.username) {
      rows.push(`<div class="profile-meta-row"><span>Username</span><button type="button" class="profile-copy-val accent" data-copy="${escapeHtml(p.username)}" data-copy-label="Username">${escapeHtml(p.username)}</button></div>`);
    }
    rows.push(`<div class="profile-meta-row"><span>${p.kind === 'private' ? 'User ID' : 'Peer ID'}</span><button type="button" class="profile-copy-val accent" data-copy="${escapeHtml(p.peerId)}" data-copy-label="ID">${escapeHtml(p.peerId)}</button></div>`);
    if (p.dcId) {
      rows.push(`<div class="profile-meta-row"><span>Data Center</span><span>DC${p.dcId}</span></div>`);
    }
    if (p.commonChatsCount > 0) {
      rows.push(`<div class="profile-meta-row"><span>Groups in common</span><span>${p.commonChatsCount}</span></div>`);
    }
    if (p.noforwards) {
      rows.push('<div class="profile-meta-row"><span>Content Protection</span><span>Enabled</span></div>');
    }

    body.style.cssText = '';
    body.innerHTML = `
      <div class="profile-card-head">
        <div id="prof-avatar" class="avatar avatar-lg"></div>
        <div style="min-width:0;flex:1">
          <div class="chat-title-line">
            <span style="font-size:16.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p.name)}</span>
            <span class="name-badges">${renderNameBadgesHtml(p, 'sm')}</span>
          </div>
          <div style="font-size:12.5px;color:${p.online ? 'var(--accent-bright)' : 'var(--text-muted)'};margin-top:2px">${escapeHtml(statusSub)}</div>
        </div>
      </div>
      ${p.isMe ? `
      <div class="profile-quick-tiles">
        <button type="button" class="profile-tile-btn" id="prof-set-photo">
          ${faIcon('camera')}
          <span>Set Photo</span>
        </button>
        <button type="button" class="profile-tile-btn" id="prof-add-story">
          ${faIcon('circle-plus')}
          <span>Add Story</span>
        </button>
        <button type="button" class="profile-tile-btn" id="prof-edit-info">
          ${faIcon('pen')}
          <span>Edit Info</span>
        </button>
      </div>` : ''}
      ${p.bio ? `<div class="profile-bio-box"><div class="profile-bio-label">${p.kind === 'private' ? 'Bio' : 'Description'}</div><div>${formatRichText(p.bio)}</div></div>` : ''}
      <div class="profile-meta-list">${rows.join('')}</div>
      <div class="profile-actions-row">
        ${p.isMe ? `<button type="button" class="m-btn" id="prof-emoji-status">${faIcon('star')} Emoji Status</button>` : ''}
        ${p.isMe ? `<button type="button" class="m-btn" id="prof-saved">${faIcon('bookmark')} Saved Messages</button>` : ''}
        ${!p.isMe ? `<button type="button" class="m-btn" id="prof-open-hist">${faIcon('clock')} History</button>` : ''}
        ${!p.isMe && !p.noforwards ? `<button type="button" class="m-btn" id="prof-export">${faIcon('download')} Export</button>` : ''}
      </div>
    `;
    setAvatarEl($('prof-avatar'), p.name, p.peerId, p.avatarUrl);
    body.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.onclick = () => copyText(btn.dataset.copy, btn.dataset.copyLabel || 'Copied');
    });
    if ($('prof-set-photo')) {
      $('prof-set-photo').onclick = async () => {
        const pick = await tg.chooseProfilePhoto();
        if (!pick || !pick.ok || !pick.filePath) return;
        const btn = $('prof-set-photo');
        btn.disabled = true;
        showToast('Uploading profile photo...', 4000);
        const r = await tg.uploadProfilePhoto(pick.filePath);
        btn.disabled = false;
        if (r && r.ok) {
          if (r.state) {
            state.auth = r.state;
            const freshUrl = r.state.me && r.state.me.avatarUrl ? `${r.state.me.avatarUrl}?t=${Date.now()}` : '';
            setAvatarEl($('drawer-avatar'), r.state.me.name, r.state.me.id, freshUrl);
          }
          showToast('Profile photo updated!');
          openProfileModal(p.peerId);
        } else {
          showToast((r && r.error) || 'Failed to update profile photo.', 4000);
        }
      };
    }
    if ($('prof-add-story')) {
      $('prof-add-story').onclick = async () => {
        const pick = await tg.chooseStoryMedia();
        if (!pick || !pick.ok || !pick.filePath) return;
        openAddStoryModal(pick.filePath, p.peerId);
      };
    }
    if ($('prof-edit-info')) {
      $('prof-edit-info').onclick = () => openEditProfileModal(p);
    }
    if ($('prof-emoji-status')) $('prof-emoji-status').onclick = () => openEmojiStatusModal();
    if ($('prof-saved')) $('prof-saved').onclick = () => { root.innerHTML = ''; openChat(p.peerId); };
    if ($('prof-open-hist')) $('prof-open-hist').onclick = () => openHistoryModal(p.peerId);
    if ($('prof-export')) $('prof-export').onclick = () => { state.activePeerId = p.peerId; openExportModal(false); };
  }

  function openAddStoryModal(filePath, returnPeerId) {
    const root = $('modal-root');
    const name = filePath.split(/[\\/]/).pop() || filePath;
    root.innerHTML = `
      <div class="modal-backdrop" id="story-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('circle-plus')} Add Story</h3></div>
          <div class="story-preview-file">${escapeHtml(name)}</div>
          <label class="field">
            <span>Caption (optional)</span>
            <input id="story-caption" type="text" placeholder="Write a caption..." autocomplete="off">
          </label>
          <label class="field">
            <span>Who can see this story</span>
            <select id="story-privacy">
              <option value="everyone">Everyone</option>
              <option value="contacts">My Contacts</option>
              <option value="close">Close Friends</option>
            </select>
          </label>
          <div id="story-err" class="login-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn" id="story-back">Back</button>
            <button type="button" class="m-btn accent" id="story-post">Post Story</button>
          </div>
        </div>
      </div>
    `;
    $('story-back').onclick = () => openProfileModal(returnPeerId);
    $('story-backdrop').onclick = (e) => { if (e.target.id === 'story-backdrop') root.innerHTML = ''; };
    $('story-post').onclick = async () => {
      const btn = $('story-post');
      btn.disabled = true;
      btn.textContent = 'Posting...';
      const errEl = $('story-err');
      errEl.classList.add('hidden');
      const res = await tg.sendStory({
        filePath,
        caption: $('story-caption').value.trim(),
        privacy: $('story-privacy').value
      });
      btn.disabled = false;
      btn.textContent = 'Post Story';
      if (res && res.ok) {
        showToast('Story published!');
        openProfileModal(returnPeerId);
      } else {
        errEl.textContent = (res && res.error) || 'Could not post story.';
        errEl.classList.remove('hidden');
      }
    };
  }

  function openEditProfileModal(p) {
    const root = $('modal-root');
    const cleanUser = String(p.username || '').replace(/^@+/, '');
    root.innerHTML = `
      <div class="modal-backdrop" id="edprof-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('pen')} Edit Info</h3></div>
          <label class="field">
            <span>First Name</span>
            <input id="edprof-first" type="text" value="${escapeHtml(p.firstName || '')}" autocomplete="off">
          </label>
          <label class="field">
            <span>Last Name</span>
            <input id="edprof-last" type="text" value="${escapeHtml(p.lastName || '')}" autocomplete="off">
          </label>
          <label class="field">
            <span>Bio</span>
            <input id="edprof-bio" type="text" value="${escapeHtml(p.bio || '')}" placeholder="A few words about you" autocomplete="off">
          </label>
          <label class="field">
            <span>Username</span>
            <input id="edprof-user" type="text" value="${escapeHtml(cleanUser)}" placeholder="username" autocomplete="off">
          </label>
          <div id="edprof-err" class="login-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn" id="edprof-back">Cancel</button>
            <button type="button" class="m-btn accent" id="edprof-save">Save</button>
          </div>
        </div>
      </div>
    `;
    $('edprof-back').onclick = () => openProfileModal(p.peerId);
    $('edprof-backdrop').onclick = (e) => { if (e.target.id === 'edprof-backdrop') root.innerHTML = ''; };
    $('edprof-save').onclick = async () => {
      const btn = $('edprof-save');
      btn.disabled = true;
      const errEl = $('edprof-err');
      errEl.classList.add('hidden');
      const res = await tg.updateProfile({
        firstName: $('edprof-first').value,
        lastName: $('edprof-last').value,
        about: $('edprof-bio').value,
        username: $('edprof-user').value
      });
      btn.disabled = false;
      if (res && res.ok) {
        if (res.state) {
          state.auth = res.state;
          if (res.state.me) {
            $('drawer-name').textContent = res.state.me.name || 'User';
            const badgesEl = $('drawer-badges');
            if (badgesEl) badgesEl.innerHTML = renderNameBadgesHtml(res.state.me, 'sm');
          }
        }
        showToast('Profile updated!');
        openProfileModal(p.peerId);
      } else {
        errEl.textContent = (res && res.error) || 'Could not update profile.';
        errEl.classList.remove('hidden');
      }
    };
    $('edprof-first').focus();
  }

  async function openContactsModal() {
    const root = $('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="cnt-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('user')} Contacts</h3></div>
          <input id="cnt-search" class="modal-search" placeholder="Search contacts..." autocomplete="off">
          <div id="cnt-list" class="drawer-list-modal">
            <div style="text-align:center;color:var(--text-muted);padding:24px">Loading contacts...</div>
          </div>
          <div class="modal-actions">
            <button type="button" class="m-btn accent" id="cnt-close">Close</button>
          </div>
        </div>
      </div>
    `;
    $('cnt-close').onclick = () => { root.innerHTML = ''; };
    $('cnt-backdrop').onclick = (e) => { if (e.target.id === 'cnt-backdrop') root.innerHTML = ''; };

    let contacts = [];
    const render = () => {
      const q = ($('cnt-search').value || '').trim().toLowerCase();
      const box = $('cnt-list');
      const items = contacts.filter((c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
      box.innerHTML = '';
      if (!items.length) {
        box.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:24px">No contacts found.</div>';
        return;
      }
      for (const c of items) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'drawer-list-row';
        const av = document.createElement('div');
        av.className = 'avatar avatar-sm';
        setAvatarEl(av, c.name, c.peerId, c.avatarUrl);
        const body = document.createElement('div');
        body.className = 'drawer-list-row-body';
        const sub = c.online ? 'online' : (c.username || c.phone || 'offline');
        body.innerHTML = `<div class="drawer-list-row-title">${escapeHtml(c.name)}</div><div class="drawer-list-row-sub">${escapeHtml(sub)}</div>`;
        row.append(av, body);
        row.onclick = () => { root.innerHTML = ''; openChat(c.peerId); };
        box.appendChild(row);
      }
    };
    $('cnt-search').oninput = render;
    try {
      const res = await tg.getContacts();
      contacts = (res && res.contacts) || [];
      render();
    } catch (err) {
      $('cnt-list').innerHTML = `<div style="text-align:center;color:var(--danger);padding:24px">${escapeHtml(err.message || err)}</div>`;
    }
  }

  async function openNewGroupModal() {
    const root = $('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="grp-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('users')} New Group</h3></div>
          <label class="field">
            <span>Group Name</span>
            <input id="grp-title" type="text" placeholder="Enter group name" autocomplete="off">
          </label>
          <input id="grp-search" class="modal-search" placeholder="Add members (optional)..." autocomplete="off">
          <div id="grp-contacts" class="drawer-list-modal" style="max-height:220px">
            <div style="text-align:center;color:var(--text-muted);padding:18px">Loading contacts...</div>
          </div>
          <div id="grp-err" class="login-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn" id="grp-cancel">Cancel</button>
            <button type="button" class="m-btn accent" id="grp-create">Create</button>
          </div>
        </div>
      </div>
    `;
    const selected = new Set();
    let contacts = [];
    const render = () => {
      const q = ($('grp-search').value || '').trim().toLowerCase();
      const box = $('grp-contacts');
      box.innerHTML = '';
      const items = contacts.filter((c) => !q || c.name.toLowerCase().includes(q) || c.username.toLowerCase().includes(q));
      if (!items.length) {
        box.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:16px">No contacts found.</div>';
        return;
      }
      for (const c of items) {
        const lbl = document.createElement('label');
        lbl.className = 'contact-pick-row';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = selected.has(c.peerId);
        cb.onchange = () => {
          if (cb.checked) selected.add(c.peerId);
          else selected.delete(c.peerId);
        };
        const av = document.createElement('div');
        av.className = 'avatar avatar-sm';
        setAvatarEl(av, c.name, c.peerId, c.avatarUrl);
        const span = document.createElement('span');
        span.textContent = c.name;
        lbl.append(cb, av, span);
        box.appendChild(lbl);
      }
    };
    $('grp-search').oninput = render;
    $('grp-cancel').onclick = () => { root.innerHTML = ''; };
    $('grp-backdrop').onclick = (e) => { if (e.target.id === 'grp-backdrop') root.innerHTML = ''; };
    $('grp-create').onclick = async () => {
      const title = ($('grp-title').value || '').trim();
      if (!title) {
        $('grp-err').textContent = 'Enter a group name.';
        $('grp-err').classList.remove('hidden');
        return;
      }
      $('grp-create').disabled = true;
      const res = await tg.createGroup({ title, userIds: Array.from(selected) });
      $('grp-create').disabled = false;
      if (res && res.ok) {
        root.innerHTML = '';
        await loadDialogs();
        if (res.peerId) openChat(res.peerId);
        showToast(`Created group "${title}"`);
      } else {
        $('grp-err').textContent = (res && res.error) || 'Could not create group.';
        $('grp-err').classList.remove('hidden');
      }
    };
    $('grp-title').focus();
    try {
      const res = await tg.getContacts();
      contacts = (res && res.contacts) || [];
      render();
    } catch {
      $('grp-contacts').innerHTML = '';
    }
  }

  function openNewChannelModal() {
    const root = $('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="ch-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('bullhorn')} New Channel</h3></div>
          <label class="field">
            <span>Channel Name</span>
            <input id="ch-title" type="text" placeholder="Enter channel name" autocomplete="off">
          </label>
          <label class="field">
            <span>Description (optional)</span>
            <input id="ch-about" type="text" placeholder="What is this channel about?" autocomplete="off">
          </label>
          <div id="ch-err" class="login-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="m-btn" id="ch-cancel">Cancel</button>
            <button type="button" class="m-btn accent" id="ch-create">Create</button>
          </div>
        </div>
      </div>
    `;
    $('ch-cancel').onclick = () => { root.innerHTML = ''; };
    $('ch-backdrop').onclick = (e) => { if (e.target.id === 'ch-backdrop') root.innerHTML = ''; };
    $('ch-create').onclick = async () => {
      const title = ($('ch-title').value || '').trim();
      const about = ($('ch-about').value || '').trim();
      if (!title) {
        $('ch-err').textContent = 'Enter a channel name.';
        $('ch-err').classList.remove('hidden');
        return;
      }
      $('ch-create').disabled = true;
      const res = await tg.createChannel({ title, about });
      $('ch-create').disabled = false;
      if (res && res.ok) {
        root.innerHTML = '';
        await loadDialogs();
        if (res.peerId) openChat(res.peerId);
        showToast(`Created channel "${title}"`);
      } else {
        $('ch-err').textContent = (res && res.error) || 'Could not create channel.';
        $('ch-err').classList.remove('hidden');
      }
    };
    $('ch-title').focus();
  }

  async function openCallsModal() {
    const root = $('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="call-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('phone')} Recent Calls</h3></div>
          <div id="call-list" class="drawer-list-modal">
            <div style="text-align:center;color:var(--text-muted);padding:24px">Loading calls...</div>
          </div>
          <div class="modal-actions">
            <button type="button" class="m-btn accent" id="call-close">Close</button>
          </div>
        </div>
      </div>
    `;
    $('call-close').onclick = () => { root.innerHTML = ''; };
    $('call-backdrop').onclick = (e) => { if (e.target.id === 'call-backdrop') root.innerHTML = ''; };
    try {
      const res = await tg.getCallHistory(40);
      const box = $('call-list');
      const calls = (res && res.calls) || [];
      box.innerHTML = '';
      if (!calls.length) {
        box.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:24px">No recent calls.</div>';
        return;
      }
      for (const c of calls) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'drawer-list-row';
        const av = document.createElement('div');
        av.className = 'avatar avatar-sm';
        setAvatarEl(av, c.title, c.peerId, c.avatarUrl);
        const body = document.createElement('div');
        body.className = 'drawer-list-row-body';
        const dir = c.missed ? 'Missed call' : (c.out ? 'Outgoing call' : 'Incoming call');
        const dur = c.duration ? ` · ${c.duration}s` : '';
        body.innerHTML = `<div class="drawer-list-row-title" style="${c.missed ? 'color:var(--danger)' : ''}">${escapeHtml(c.title)}</div><div class="drawer-list-row-sub">${escapeHtml(dir + dur)} · ${escapeHtml(formatTime(c.date))}</div>`;
        row.append(av, body);
        row.onclick = () => { root.innerHTML = ''; openChat(c.peerId); };
        box.appendChild(row);
      }
    } catch (err) {
      $('call-list').innerHTML = `<div style="text-align:center;color:var(--danger);padding:24px">${escapeHtml(err.message || err)}</div>`;
    }
  }

  function openAboutModal(info) {
    const version = (info && info.version) || '1.0.0';
    const arch = (info && info.arch) || '';
    const root = $('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="about-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>TG-KID Desktop</h3></div>
          <p style="color:var(--text-muted);font-size:13.5px;line-height:1.55;margin:0 0 14px">
            Version <b>${escapeHtml(version)}</b> ${escapeHtml(arch)}<br>
            Standalone Telegram MTProto client with Ghost Mode, bulk chat export, and deleted/edited message history.
          </p>
          <div class="modal-actions">
            <button type="button" class="m-btn accent" id="about-close">Close</button>
          </div>
        </div>
      </div>
    `;
    $('about-close').onclick = () => { root.innerHTML = ''; };
    $('about-backdrop').onclick = (e) => { if (e.target.id === 'about-backdrop') root.innerHTML = ''; };
  }

  function applyUiScale(pct) {
    const clamped = Math.max(80, Math.min(130, Number(pct) || 100));
    localStorage.setItem('tgkid_scale', String(clamped));
    document.body.style.zoom = clamped === 100 ? '' : `${clamped}%`;
    return clamped;
  }

  async function openSettingsModal(initialView = 'main') {
    const root = $('modal-root');
    const s = await tg.getSettings();
    const me = (state.auth && state.auth.me) || null;
    let view = initialView;

    const closeModal = () => { root.innerHTML = ''; };

    const renderView = async () => {
      const curScale = Number(localStorage.getItem('tgkid_scale') || 100);
      const isNight = state.nightMode;

      if (view === 'privacy') {
        root.innerHTML = `
          <div class="modal-backdrop" id="set-backdrop">
            <div class="tg-settings-card">
              <div class="tg-settings-head">
                <h3><button type="button" class="icon-btn sm" id="set-back">${faIcon('arrow-left')}</button> Privacy and Security</h3>
                <button type="button" class="icon-btn sm" id="set-close">${faIcon('xmark')}</button>
              </div>
              <div class="tg-settings-scroll">
                <div class="tg-settings-subhead">Privacy</div>
                <button type="button" class="tg-settings-row" id="set-ghost-toggle">
                  <span class="tg-settings-row-l">${faIcon('ghost')}<span>Ghost Mode (Hide Read &amp; Online)</span></span>
                  <span class="tg-switch ${state.ghostMode ? 'on' : ''}"></span>
                </button>
                <div class="tg-settings-sep"></div>
                <div class="tg-settings-subhead">Active Sessions</div>
                <div id="set-sessions-list" style="padding:12px 20px;color:var(--text-muted);font-size:13px">Loading active sessions...</div>
              </div>
            </div>
          </div>
        `;
        $('set-back').onclick = () => { view = 'main'; renderView(); };
        $('set-close').onclick = closeModal;
        $('set-backdrop').onclick = (e) => { if (e.target.id === 'set-backdrop') closeModal(); };
        $('set-ghost-toggle').onclick = async () => {
          const r = await tg.setGhostMode(!state.ghostMode);
          if (r && r.ok) {
            state.ghostMode = r.ghostMode;
            state.blockedCount = r.blockedCount;
            updateGhostUi();
            renderView();
          }
        };
        const sesRes = await tg.getActiveSessions();
        const box = $('set-sessions-list');
        if (!box) return;
        const sessions = (sesRes && sesRes.sessions) || [];
        if (!sessions.length) {
          box.textContent = (sesRes && sesRes.error) || 'No sessions found.';
          return;
        }
        box.style.cssText = '';
        box.innerHTML = sessions.map((ses) => `
          <div class="session-card">
            <div class="session-card-title">
              <span>${escapeHtml(ses.appName || ses.deviceModel)}</span>
              ${ses.current ? '<span style="font-size:11px;color:var(--success)">This device</span>' : ''}
            </div>
            <div class="session-card-sub">${escapeHtml([ses.deviceModel, ses.platform, ses.systemVersion].filter(Boolean).join(' · '))}</div>
            <div class="session-card-sub">${escapeHtml([ses.country || ses.ip, ses.dateActive ? formatTime(ses.dateActive) : ''].filter(Boolean).join(' · '))}</div>
          </div>
        `).join('');
        return;
      }

      if (view === 'folders') {
        root.innerHTML = `
          <div class="modal-backdrop" id="set-backdrop">
            <div class="tg-settings-card">
              <div class="tg-settings-head">
                <h3><button type="button" class="icon-btn sm" id="set-back">${faIcon('arrow-left')}</button> Chat Folders</h3>
                <button type="button" class="icon-btn sm" id="set-close">${faIcon('xmark')}</button>
              </div>
              <div class="tg-settings-scroll">
                <div class="tg-settings-subhead">Your Telegram Folders</div>
                ${state.folders.length ? state.folders.map((f) => {
                  const count = state.dialogs.filter((d) => dialogMatchesFolder(d, String(f.id))).length;
                  return `<button type="button" class="tg-settings-row" data-jump-folder="${escapeHtml(String(f.id))}">
                    <span class="tg-settings-row-l">${faIcon('folder')}<span>${escapeHtml(f.title)}</span></span>
                    <span class="tg-settings-val muted">${count} chats</span>
                  </button>`;
                }).join('') : '<div style="padding:18px 20px;color:var(--text-muted);font-size:13px">No custom folders yet.</div>'}
              </div>
            </div>
          </div>
        `;
        $('set-back').onclick = () => { view = 'main'; renderView(); };
        $('set-close').onclick = closeModal;
        $('set-backdrop').onclick = (e) => { if (e.target.id === 'set-backdrop') closeModal(); };
        root.querySelectorAll('[data-jump-folder]').forEach((btn) => {
          btn.onclick = () => {
            state.activeFolder = btn.dataset.jumpFolder;
            renderFolderTabs();
            renderChatList();
            closeModal();
          };
        });
        return;
      }

      if (view === 'storage') {
        root.innerHTML = `
          <div class="modal-backdrop" id="set-backdrop">
            <div class="tg-settings-card">
              <div class="tg-settings-head">
                <h3><button type="button" class="icon-btn sm" id="set-back">${faIcon('arrow-left')}</button> Downloads &amp; Advanced</h3>
                <button type="button" class="icon-btn sm" id="set-close">${faIcon('xmark')}</button>
              </div>
              <div class="tg-settings-scroll">
                <div class="tg-settings-subhead">Save / Export Folder</div>
                <div class="tg-settings-box">
                  <div id="set-dir" style="word-break:break-all;margin-bottom:8px">${escapeHtml(s.downloadDir)}</div>
                  <div style="display:flex;gap:8px">
                    <button type="button" class="link-btn" id="set-change-dir">Change Folder</button>
                    <button type="button" class="link-btn" id="set-open-dir">Open Folder</button>
                  </div>
                </div>
                <div class="tg-settings-sep"></div>
                <div class="tg-settings-subhead">Desktop Behavior</div>
                <button type="button" class="tg-settings-row" id="set-tray-toggle">
                  <span class="tg-settings-row-l">${faIcon('desktop')}<span>Close Window to System Tray</span></span>
                  <span class="tg-switch ${s.closeToTray ? 'on' : ''}"></span>
                </button>
                <button type="button" class="tg-settings-row" id="set-autosave-toggle">
                  <span class="tg-settings-row-l">${faIcon('download')}<span>Auto-Save Downloads</span></span>
                  <span class="tg-switch ${s.autoSave ? 'on' : ''}"></span>
                </button>
              </div>
            </div>
          </div>
        `;
        $('set-back').onclick = () => { view = 'main'; renderView(); };
        $('set-close').onclick = closeModal;
        $('set-backdrop').onclick = (e) => { if (e.target.id === 'set-backdrop') closeModal(); };
        $('set-change-dir').onclick = async () => {
          const r = await tg.chooseFolder();
          if (r && r.ok) {
            s.downloadDir = r.downloadDir;
            $('set-dir').textContent = r.downloadDir;
          }
        };
        $('set-open-dir').onclick = () => tg.openFolder('');
        $('set-tray-toggle').onclick = async () => {
          s.closeToTray = !s.closeToTray;
          await tg.updateSettings({ closeToTray: s.closeToTray });
          renderView();
        };
        $('set-autosave-toggle').onclick = async () => {
          s.autoSave = !s.autoSave;
          await tg.updateSettings({ autoSave: s.autoSave });
          renderView();
        };
        return;
      }

      root.innerHTML = `
        <div class="modal-backdrop" id="set-backdrop">
          <div class="tg-settings-card">
            <div class="tg-settings-head">
              <h3>Settings</h3>
              <button type="button" class="icon-btn sm" id="set-close" title="Close">${faIcon('xmark')}</button>
            </div>
            <div class="tg-settings-scroll">
              <div class="tg-settings-profile" id="set-profile-btn">
                <div id="set-avatar" class="avatar avatar-lg"></div>
                <div class="tg-settings-profile-info">
                  <div class="tg-settings-profile-name">
                    <span>${escapeHtml((me && me.name) || 'Account')}</span>
                    <span class="name-badges">${renderNameBadgesHtml(me, 'sm')}</span>
                  </div>
                  ${me && me.phone ? `<div class="tg-settings-profile-sub">${escapeHtml(me.phone)}</div>` : ''}
                  ${me && me.username ? `<div class="tg-settings-profile-user">${escapeHtml(me.username)}</div>` : ''}
                </div>
              </div>
              <div class="tg-settings-sep"></div>

              <button type="button" class="tg-settings-row" id="set-my-account">
                <span class="tg-settings-row-l">${faIcon('circle-user')}<span>My Account</span></span>
              </button>
              <button type="button" class="tg-settings-row" id="set-ghost">
                <span class="tg-settings-row-l">${faIcon('ghost')}<span>Ghost Mode</span></span>
                <span class="tg-switch ${state.ghostMode ? 'on' : ''}"></span>
              </button>
              <button type="button" class="tg-settings-row" id="set-privacy">
                <span class="tg-settings-row-l">${faIcon('lock')}<span>Privacy and Security</span></span>
              </button>
              <button type="button" class="tg-settings-row" id="set-folders">
                <span class="tg-settings-row-l">${faIcon('folder')}<span>Chat Folders</span></span>
                <span class="tg-settings-val muted">${state.folders.length}</span>
              </button>
              <button type="button" class="tg-settings-row" id="set-storage">
                <span class="tg-settings-row-l">${faIcon('sliders')}<span>Downloads &amp; Advanced</span></span>
              </button>
              <button type="button" class="tg-settings-row" id="set-history">
                <span class="tg-settings-row-l">${faIcon('clock')}<span>Deleted &amp; Edited History</span></span>
                <span class="tg-settings-val muted">${state.historyTotal || 0}</span>
              </button>
              <button type="button" class="tg-settings-row" id="set-night">
                <span class="tg-settings-row-l">${faIcon('moon')}<span>Night Mode</span></span>
                <span class="tg-switch ${isNight ? 'on' : ''}"></span>
              </button>

              <div class="tg-settings-scale">
                <div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:500">
                  <span>Interface scale</span>
                  <span id="set-scale-lbl" class="tg-settings-val">${curScale}%</span>
                </div>
                <div class="tg-settings-scale-row">
                  <input type="range" id="set-scale" min="80" max="130" step="5" value="${curScale}">
                </div>
              </div>

              <div class="tg-settings-sep"></div>

              <button type="button" class="tg-settings-row" id="set-emoji-status">
                <span class="tg-settings-row-l">${faIcon('face-smile')}<span>Emoji Status</span></span>
              </button>
              <button type="button" class="tg-settings-row premium" id="set-premium">
                <span class="tg-settings-row-l">${faIcon('star')}<span>Telegram Premium</span></span>
                <span class="tg-settings-val ${me && me.premium ? '' : 'muted'}">${me && me.premium ? 'Active' : 'Not active'}</span>
              </button>

              <div class="tg-settings-sep"></div>

              <button type="button" class="tg-settings-row" id="set-shortcuts">
                <span class="tg-settings-row-l">${faIcon('keyboard')}<span>Keyboard Shortcuts</span></span>
                <span class="tg-settings-val muted">F1</span>
              </button>
              <button type="button" class="tg-settings-row" id="set-about">
                <span class="tg-settings-row-l">${faIcon('circle-info')}<span>About TG-KID</span></span>
              </button>
              <button type="button" class="tg-settings-row danger" id="set-logout">
                <span class="tg-settings-row-l">${faIcon('right-from-bracket')}<span>Log Out</span></span>
              </button>
            </div>
          </div>
        </div>
      `;

      if (me) setAvatarEl($('set-avatar'), me.name, me.id, me.avatarUrl);
      $('set-close').onclick = closeModal;
      $('set-backdrop').onclick = (e) => { if (e.target.id === 'set-backdrop') closeModal(); };
      $('set-profile-btn').onclick = () => openProfileModal();
      $('set-my-account').onclick = () => openProfileModal();
      $('set-ghost').onclick = async () => {
        const r = await tg.setGhostMode(!state.ghostMode);
        if (r && r.ok) {
          state.ghostMode = r.ghostMode;
          state.blockedCount = r.blockedCount;
          updateGhostUi();
          renderView();
        }
      };
      $('set-privacy').onclick = () => { view = 'privacy'; renderView(); };
      $('set-folders').onclick = () => { view = 'folders'; renderView(); };
      $('set-storage').onclick = () => { view = 'storage'; renderView(); };
      $('set-history').onclick = () => openHistoryModal('');
      $('set-night').onclick = () => { applyTheme(!state.nightMode); renderView(); };
      $('set-scale').oninput = (e) => {
        const v = applyUiScale(e.target.value);
        $('set-scale-lbl').textContent = `${v}%`;
      };
      $('set-emoji-status').onclick = () => openEmojiStatusModal();
      $('set-premium').onclick = () => {
        showToast(me && me.premium ? 'Telegram Premium is active on this account.' : 'Subscribe in official Telegram to enable Premium features.');
      };
      $('set-shortcuts').onclick = () => openShortcutsModal();
      $('set-about').onclick = async () => {
        const info = await tg.getAppInfo().catch(() => ({}));
        openAboutModal(info);
      };
      $('set-logout').onclick = async () => {
        closeModal();
        const res = await tg.logout();
        state.activePeerId = '';
        state.dialogs = [];
        state.messages = [];
        if (res && res.state && res.state.accounts && res.state.accounts.length) {
          const sw = await tg.switchAccount(res.state.accounts[0].id);
          if (sw && sw.ok && sw.state) {
            await enterApp(sw.state);
            return;
          }
        }
        showLoginScreen(res && res.state);
      };
    };

    await renderView();
  }

  // ---------- Drawer & Event Wiring ----------
  function setDrawerOpen(open) {
    $('nav-drawer').classList.toggle('open', open);
    $('nav-backdrop').classList.toggle('hidden', !open);
  }

  function getSelectedCountry() {
    const sel = $('inp-country');
    const iso = sel ? sel.value : 'KH';
    return COUNTRIES.find((c) => c.iso === iso) || COUNTRIES[0];
  }

  function applySelectedCountry(country, focusInput = false) {
    const sel = $('inp-country');
    const dial = $('phone-dial-code');
    const inp = $('inp-phone');
    if (sel && country) sel.value = country.iso;
    if (dial && country) dial.textContent = country.code;
    if (inp && country) {
      inp.placeholder = country.example || 'Phone number';
      if (focusInput) inp.focus();
    }
  }

  function initCountrySelect() {
    const sel = $('inp-country');
    if (!sel) return;
    sel.innerHTML = '';
    for (const c of SORTED_COUNTRIES) {
      const opt = document.createElement('option');
      opt.value = c.iso;
      opt.textContent = `${c.name} (${c.code})`;
      sel.appendChild(opt);
    }
    applySelectedCountry(COUNTRIES[0], false);
    sel.onchange = () => applySelectedCountry(getSelectedCountry(), true);
  }

  function buildFullPhoneNumber() {
    const raw = ($('inp-phone').value || '').trim();
    if (!raw) return '';
    if (raw.startsWith('+')) {
      return `+${raw.replace(/\D/g, '')}`;
    }
    const localDigits = raw.replace(/\D/g, '');
    if (!localDigits) return '';
    return `${getSelectedCountry().code}${localDigits}`;
  }

  function wireUiEvents() {
    initCountrySelect();

    $('inp-phone').oninput = () => {
      const val = $('inp-phone').value;
      const trimmed = val.trimStart();
      if (!trimmed.startsWith('+')) return;
      const compact = `+${trimmed.slice(1).replace(/\D/g, '')}`;
      const match = COUNTRIES_BY_CODE_DESC.find((c) => compact.startsWith(c.code));
      if (match) {
        applySelectedCountry(match, false);
        $('inp-phone').value = compact.slice(match.code.length);
      }
    };

    // Login tab switches
    document.querySelectorAll('.login-tab').forEach((btn) => {
      btn.onclick = () => switchAuthTab(btn.dataset.authTab);
    });

    $('btn-start-qr').onclick = () => {
      if (!state.hasApiCredentials && tg.isMobileBridge) {
        openMobileApiSetupModal();
        return;
      }
      startQrFlow();
    };

    const requestPhoneCode = async (isResend = false) => {
      if (!state.hasApiCredentials) {
        if (tg.isMobileBridge) {
          openMobileApiSetupModal();
        } else {
          showLoginError('Missing TG_API_ID / TG_API_HASH. Copy .env.example to .env, add your Telegram API credentials, and restart TG-KID.');
        }
        return;
      }
      const phone = isResend ? state.pendingPhoneNumber : buildFullPhoneNumber();
      if (!phone || phone.replace(/\D/g, '').length < 6) {
        showLoginError('Enter a valid phone number.');
        return;
      }
      showLoginError('');
      $('btn-send-code').disabled = true;
      $('btn-resend-code').disabled = true;
      try {
        const res = await tg.sendPhoneCode(phone);
        if (!res || res.ok === false) {
          showLoginError((res && res.error) || 'Could not send verification code.');
          return;
        }
        state.pendingPhoneNumber = res.phoneNumber || phone;
        $('phone-step-1').classList.add('hidden');
        $('phone-step-2').classList.remove('hidden');
        $('code-hint').textContent = res.isCodeViaApp
          ? `We sent a code to your Telegram app for ${state.pendingPhoneNumber}.`
          : `We sent a verification code via SMS to ${state.pendingPhoneNumber}.`;
        $('inp-code').value = '';
        $('inp-code').focus();
      } catch (err) {
        showLoginError(err.message || String(err));
      } finally {
        $('btn-send-code').disabled = false;
        $('btn-resend-code').disabled = false;
      }
    };

    $('btn-send-code').onclick = () => requestPhoneCode(false);
    $('btn-resend-code').onclick = () => requestPhoneCode(true);

    $('btn-back-phone').onclick = () => {
      tg.cancelAuth().catch(() => {});
      $('phone-step-2').classList.add('hidden');
      $('phone-step-1').classList.remove('hidden');
      showLoginError('');
      $('inp-phone').focus();
    };

    $('btn-verify-code').onclick = async () => {
      const code = $('inp-code').value.trim();
      if (!code) {
        showLoginError('Enter the verification code.');
        return;
      }
      showLoginError('');
      $('btn-verify-code').disabled = true;
      try {
        const res = await tg.submitPhoneCode(code);
        if (res && res.needPassword) {
          showTwoFaPanel('phone', res.hint);
        } else if (res && res.ok && res.state) {
          await enterApp(res.state);
        } else if (res && res.error) {
          showLoginError(res.error);
        }
      } catch (err) {
        showLoginError(err.message || String(err));
      } finally {
        $('btn-verify-code').disabled = false;
      }
    };

    $('btn-back-2fa').onclick = () => {
      tg.cancelAuth().catch(() => {});
      $('inp-2fa').value = '';
      switchAuthTab(state.pendingTwoFaMode === 'qr' ? 'qr' : 'phone');
    };

    $('btn-submit-2fa').onclick = async () => {
      const pw = $('inp-2fa').value;
      if (!pw) {
        showLoginError('Enter your 2FA cloud password.');
        return;
      }
      showLoginError('');
      $('btn-submit-2fa').disabled = true;
      try {
        if (state.pendingTwoFaMode === 'qr') {
          const res = await tg.submitQrPassword(pw);
          if (res && res.ok === false && res.error) showLoginError(res.error);
        } else {
          const res = await tg.submitTwoFactorPassword(pw);
          if (res && res.ok && res.state) await enterApp(res.state);
          else if (res && res.error) showLoginError(res.error);
        }
      } catch (err) {
        showLoginError(err.message || String(err));
      } finally {
        $('btn-submit-2fa').disabled = false;
      }
    };

    $('inp-phone').onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btn-send-code').click();
      }
    };
    $('inp-code').onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btn-verify-code').click();
      }
    };
    $('inp-2fa').onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btn-submit-2fa').click();
      }
    };

    // Drawer controls
    $('btn-burger').onclick = () => setDrawerOpen(true);
    $('nav-backdrop').onclick = () => setDrawerOpen(false);
    $('btn-toggle-accounts').onclick = () => {
      state.accountsOpen = !state.accountsOpen;
      renderDrawerAccounts();
    };
    $('drawer-avatar').onclick = () => { setDrawerOpen(false); openProfileModal(); };
    $('drawer-user-open').onclick = (e) => {
      if (e.target.closest('#btn-set-emoji-status')) return;
      setDrawerOpen(false);
      openProfileModal();
    };
    $('btn-set-emoji-status').onclick = (e) => {
      e.stopPropagation();
      setDrawerOpen(false);
      openEmojiStatusModal();
    };
    $('chat-header-info').onclick = () => {
      if (state.activePeerId) openProfileModal(state.activePeerId);
    };
    $('nav-add-account').onclick = async () => {
      setDrawerOpen(false);
      state.returnAccountId = state.auth && state.auth.activeAccountId ? String(state.auth.activeAccountId) : '';
      const res = await tg.prepareAddAccount();
      showLoginScreen(res && res.state, { allowCancel: Boolean(state.returnAccountId) });
    };
    $('btn-cancel-add-account').onclick = async () => {
      const targetId = state.returnAccountId;
      if (!targetId) return;
      $('btn-cancel-add-account').disabled = true;
      tg.cancelAuth().catch(() => {});
      const res = await tg.switchAccount(targetId);
      $('btn-cancel-add-account').disabled = false;
      if (res && res.ok && res.state) {
        await enterApp(res.state);
      } else {
        showLoginError((res && res.error) || 'Could not return to account.');
      }
    };
    $('nav-profile').onclick = () => { setDrawerOpen(false); openProfileModal(); };
    $('nav-new-group').onclick = () => { setDrawerOpen(false); openNewGroupModal(); };
    $('nav-new-channel').onclick = () => { setDrawerOpen(false); openNewChannelModal(); };
    $('nav-contacts').onclick = () => { setDrawerOpen(false); openContactsModal(); };
    $('nav-calls').onclick = () => { setDrawerOpen(false); openCallsModal(); };
    $('nav-saved').onclick = () => {
      setDrawerOpen(false);
      if (state.auth && state.auth.me) openChat(state.auth.me.id);
    };
    $('nav-archived').onclick = () => {
      setDrawerOpen(false);
      state.activeFolder = 'archived';
      renderFolderTabs();
      renderChatList();
    };
    $('nav-history').onclick = () => {
      setDrawerOpen(false);
      openHistoryModal('');
    };
    $('nav-settings').onclick = () => {
      setDrawerOpen(false);
      openSettingsModal();
    };
    $('nav-about').onclick = async () => {
      setDrawerOpen(false);
      const info = await tg.getAppInfo().catch(() => ({}));
      openAboutModal(info);
    };
    $('nav-night-toggle').onclick = () => applyTheme(!state.nightMode);
    $('nav-logout').onclick = async () => {
      setDrawerOpen(false);
      const res = await tg.logout();
      state.activePeerId = '';
      state.dialogs = [];
      state.messages = [];
      if (res && res.state && res.state.accounts && res.state.accounts.length) {
        const sw = await tg.switchAccount(res.state.accounts[0].id);
        if (sw && sw.ok && sw.state) {
          await enterApp(sw.state);
          return;
        }
      }
      showLoginScreen(res && res.state);
    };

    // Sidebar controls
    $('inp-chat-search').oninput = (e) => {
      state.searchQuery = e.target.value;
      renderChatList();
    };
    $('btn-ghost-toggle').onclick = async () => {
      const res = await tg.setGhostMode(!state.ghostMode);
      if (res && res.ok) {
        state.ghostMode = res.ghostMode;
        state.blockedCount = res.blockedCount;
        updateGhostUi();
        showToast(state.ghostMode ? 'Ghost Mode ON — chats will not be marked read' : 'Ghost Mode OFF');
      }
    };
    $('btn-open-history').onclick = () => openHistoryModal('');

    // Chat header & toolbar
    $('btn-chat-history').onclick = () => openHistoryModal(state.activePeerId);
    $('btn-mark-read').onclick = async () => {
      if (!state.activePeerId) return;
      await tg.markAsRead(state.activePeerId);
      const dlg = state.dialogs.find((d) => String(d.peerId) === state.activePeerId);
      if (dlg) dlg.unreadCount = 0;
      renderFolderTabs();
      renderChatList();
      showToast('Marked chat as read');
    };
    $('btn-save-chat').onclick = () => openExportModal(false);
    $('btn-select-mode').onclick = () => {
      state.selectMode = !state.selectMode;
      state.selectedIds.clear();
      $('selection-bar').classList.toggle('hidden', !state.selectMode);
      $('selection-count').textContent = '0 selected';
      renderMessages(false);
    };
    $('btn-cancel-select').onclick = () => {
      state.selectMode = false;
      state.selectedIds.clear();
      $('selection-bar').classList.add('hidden');
      renderMessages(false);
    };
    $('btn-save-selected').onclick = () => openExportModal(true);
    $('btn-delete-selected').onclick = async () => {
      const ids = Array.from(state.selectedIds);
      if (!ids.length) return;
      await tg.deleteMessages({ peerId: state.activePeerId, msgIds: ids, revoke: true });
      state.selectMode = false;
      state.selectedIds.clear();
      $('selection-bar').classList.add('hidden');
    };

    $('btn-search-chat').onclick = () => {
      $('column-right').classList.toggle('hidden');
      if (!$('column-right').classList.contains('hidden')) $('inp-msg-search').focus();
    };
    $('btn-close-right').onclick = () => $('column-right').classList.add('hidden');
    $('inp-msg-search').onkeydown = async (e) => {
      if (e.key !== 'Enter' || !state.activePeerId) return;
      const q = e.target.value.trim();
      const box = $('right-results');
      if (!q) { box.innerHTML = ''; return; }
      box.innerHTML = '<div style="color:var(--text-muted);padding:12px">Searching...</div>';
      const res = await tg.searchMessages({ peerId: state.activePeerId, query: q });
      box.innerHTML = '';
      for (const m of (res && res.messages) || []) {
        const it = document.createElement('div');
        it.className = 'right-result-item';
        it.innerHTML = `<div style="font-size:11.5px;color:var(--accent-bright);margin-bottom:2px">${escapeHtml(m.senderName || 'Message')} &middot; ${escapeHtml(formatTime(m.date))}</div><div>${escapeHtml(m.text || (m.media && m.media.label) || '')}</div>`;
        it.onclick = () => scrollToMessage(m.id);
        box.appendChild(it);
      }
      if (!box.children.length) box.innerHTML = '<div style="color:var(--text-muted);padding:12px">No matches found.</div>';
    };

    // Pinned bar
    $('pinned-bar').onclick = (e) => {
      if (e.target.closest('#btn-close-pinned')) return;
      if (state.pinnedMsg) scrollToMessage(state.pinnedMsg.id);
    };
    $('btn-close-pinned').onclick = (e) => {
      e.stopPropagation();
      state.pinnedHidden = true;
      renderPinnedBar();
    };

    // Load older & scroll-down button
    $('btn-load-older').onclick = async () => {
      if (state.loadingOlder || !state.messages.length) return;
      state.loadingOlder = true;
      const oldestId = Number(state.messages[0].id);
      const scroller = $('messages-scroll');
      const prevHeight = scroller.scrollHeight;
      try {
        const res = await tg.getMessages({ peerId: state.activePeerId, offsetId: oldestId, limit: 50 });
        if (res && res.ok) {
          const older = res.messages || [];
          state.hasMoreOlder = older.length >= 45;
          const seen = new Set(state.messages.map((m) => m.id));
          const merged = [...older.filter((m) => !seen.has(m.id)), ...state.messages];
          state.messages = merged;
          renderMessages(false);
          scroller.scrollTop = scroller.scrollHeight - prevHeight;
        }
      } finally {
        state.loadingOlder = false;
      }
    };

    $('messages-scroll').onscroll = () => {
      const s = $('messages-scroll');
      const nearBottom = s.scrollHeight - s.scrollTop - s.clientHeight < 120;
      $('btn-scroll-bottom').classList.toggle('hidden', nearBottom);
    };
    $('btn-scroll-bottom').onclick = () => {
      const s = $('messages-scroll');
      s.scrollTop = s.scrollHeight;
    };

    // Composer
    $('inp-message').oninput = () => {
      const el = $('inp-message');
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    };
    $('inp-message').onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitComposer();
      } else if (e.key === 'ArrowUp' && !$('inp-message').value.trim()) {
        const lastOwn = [...state.messages].reverse().find((m) => m.out && m.text && !m.service);
        if (lastOwn) {
          e.preventDefault();
          state.replyToMsg = null;
          state.editingMsg = lastOwn;
          $('inp-message').value = lastOwn.text;
          $('inp-message').style.height = 'auto';
          $('inp-message').style.height = `${Math.min($('inp-message').scrollHeight, 140)}px`;
          updateComposeContext();
        }
      }
    };
    $('btn-send').onclick = submitComposer;
    $('btn-cancel-ctx').onclick = () => {
      state.replyToMsg = null;
      state.editingMsg = null;
      updateComposeContext();
    };
    $('btn-attach').onclick = async () => {
      if (!state.activePeerId) return;
      const pick = await tg.chooseSendFiles();
      if (!pick || !pick.ok || !pick.filePaths || !pick.filePaths.length) return;
      const caption = $('inp-message').value.trim();
      if (caption) $('inp-message').value = '';
      for (let i = 0; i < pick.filePaths.length; i++) {
        showToast('Uploading file...', 4000);
        const res = await tg.sendFile({
          peerId: state.activePeerId,
          filePath: pick.filePaths[i],
          caption: i === 0 ? caption : '',
          replyTo: state.replyToMsg ? state.replyToMsg.id : 0
        });
        if (res && res.ok && res.message) {
          state.messages.push(res.message);
          renderMessages(true);
        }
      }
      state.replyToMsg = null;
      updateComposeContext();
    };

    $('btn-channel-mute').onclick = async () => {
      const dlg = state.dialogs.find((d) => String(d.peerId) === state.activePeerId);
      if (!dlg) return;
      const res = await tg.toggleMute({ peerId: state.activePeerId, mute: !dlg.muted });
      if (res && res.ok) {
        dlg.muted = res.muted;
        updateChatBottomBar(dlg);
        renderChatList();
      }
    };

    // External links inside messages -> open in system browser safely
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-ext-url]');
      if (a) {
        e.preventDefault();
        tg.openExternal(a.dataset.extUrl);
      }
    });

    // Main-process push events
    tg.onEvent('tgkid:qr-code', ({ dataUrl }) => {
      $('qr-placeholder').classList.add('hidden');
      $('qr-img').src = dataUrl;
      $('qr-img').classList.remove('hidden');
    });
    tg.onEvent('tgkid:auth-need-password', ({ hint, mode }) => {
      const alreadyOn2fa = !$('panel-2fa').classList.contains('hidden');
      if (!alreadyOn2fa) showLoginError('');
      showTwoFaPanel(mode || 'qr', hint);
    });
    tg.onEvent('tgkid:auth-error', ({ message }) => showLoginError(message));
    tg.onEvent('tgkid:auth-success', ({ state: authState }) => enterApp(authState));

    tg.onEvent('tgkid:avatar-updated', ({ peerId, avatarUrl }) => {
      const dlg = state.dialogs.find((d) => String(d.peerId) === String(peerId));
      if (dlg) dlg.avatarUrl = avatarUrl;
      if (String(peerId) === state.activePeerId) updateChatHeader(dlg);
      const rowAv = document.querySelector(`.chat-row[data-peer-id="${peerId}"] .avatar`);
      if (rowAv && dlg) setAvatarEl(rowAv, dlg.title, peerId, avatarUrl);
    });

    tg.onEvent('tgkid:ghost-state', ({ ghostMode, blockedCount }) => {
      state.ghostMode = ghostMode;
      state.blockedCount = blockedCount;
      updateGhostUi();
    });

    tg.onEvent('tgkid:new-message', ({ peerId, message }) => {
      if (String(peerId) === state.activePeerId && !state.messages.some((m) => m.id === message.id)) {
        state.messages.push(message);
        const scroller = $('messages-scroll');
        const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140;
        renderMessages(nearBottom);
      }
      const dlg = state.dialogs.find((d) => String(d.peerId) === String(peerId));
      if (dlg) {
        dlg.lastMessage = message.text || (message.media && message.media.label) || '';
        dlg.date = message.date;
        if (!message.out && String(peerId) !== state.activePeerId) dlg.unreadCount++;
        renderFolderTabs();
        renderChatList();
      } else {
        loadDialogs();
      }
    });

    tg.onEvent('tgkid:edited-message', ({ peerId, message }) => {
      if (String(peerId) === state.activePeerId) {
        const idx = state.messages.findIndex((m) => m.id === message.id);
        if (idx >= 0) {
          state.messages[idx] = message;
          renderMessages(false);
        }
      }
    });

    tg.onEvent('tgkid:deleted-message', ({ peerId, msgIds }) => {
      if (String(peerId) === state.activePeerId && Array.isArray(msgIds)) {
        const delSet = new Set(msgIds.map(Number));
        state.messages = state.messages.filter((m) => !delSet.has(Number(m.id)));
        renderMessages(false);
      }
    });

    tg.onEvent('tgkid:history-updated', async (res) => {
      if (!res || !res.ok) return;
      state.historyCountsByPeer = res.countsByPeer || state.historyCountsByPeer;
      state.historyTotal = Number(res.total || state.historyTotal);
      updateHistoryBadges();
      if (state.activePeerId) {
        const fresh = await tg.getHistory({ peerId: state.activePeerId });
        if (fresh && fresh.ok) {
          state.peerHistory.set(state.activePeerId, fresh.entries || []);
          renderMessages(false);
        }
      }
    });

    tg.onEvent('tgkid:export-progress', ({ text }) => {
      const p = $('exp-prog');
      if (p) p.textContent = text;
    });

    tg.onEvent('tgkid:open-history', () => openHistoryModal(''));
    wireShortcutsAndMouse();
    wireMobileUx();
  }

  function attachLongPress(el, onLongPress) {
    if (!el) return;
    let timer = null;
    let startX = 0;
    let startY = 0;
    el.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      clearTimeout(timer);
      timer = setTimeout(() => {
        onLongPress({ x: startX, y: startY });
      }, 480);
    }, { passive: true });
    const cancel = () => {
      clearTimeout(timer);
      timer = null;
    };
    el.addEventListener('touchmove', (e) => {
      if (!timer || !e.touches || !e.touches[0]) return;
      if (Math.hypot(e.touches[0].clientX - startX, e.touches[0].clientY - startY) > 10) {
        cancel();
      }
    }, { passive: true });
    el.addEventListener('touchend', cancel, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });
  }

  function closeMobileChat() {
    stopActiveVoice();
    $('app-shell').classList.remove('mobile-chat-open');
    $('column-right').classList.add('hidden');
  }

  function wireMobileUx() {
    const backBtn = $('btn-mobile-back');
    if (backBtn) backBtn.onclick = closeMobileChat;

    const fab = $('mobile-fab');
    if (fab) {
      fab.onclick = (e) => {
        const rect = fab.getBoundingClientRect();
        showContextMenu(rect.left - 140, rect.top - 165, [
          { icon: 'users', label: 'New Group', action: () => openNewGroupModal() },
          { icon: 'bullhorn', label: 'New Channel', action: () => openNewChannelModal() },
          { icon: 'user', label: 'Contacts', action: () => openContactsModal() },
          {
            icon: 'bookmark',
            label: 'Saved Messages',
            action: () => {
              if (state.auth && state.auth.me) openChat(state.auth.me.id);
            }
          }
        ]);
      };
    }

    const nav = $('mobile-bottom-nav');
    if (nav) {
      nav.onclick = (e) => {
        const btn = e.target.closest('button[data-mnav]');
        if (!btn) return;
        const tab = btn.dataset.mnav;
        nav.querySelectorAll('.mnav-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (tab === 'contacts') openContactsModal();
        else if (tab === 'calls') openCallsModal();
        else if (tab === 'settings') openSettingsModal();
        else closeMobileChat();
      };
    }

    // iOS Telegram/Nicegram edge swipe-right inside chat -> back to Chats list
    const chatCol = $('column-center');
    if (chatCol) {
      let sx = 0;
      let sy = 0;
      let tracking = false;
      chatCol.addEventListener('touchstart', (e) => {
        if (window.innerWidth > 768 || !e.touches || e.touches.length !== 1) return;
        const t = e.touches[0];
        if (t.clientX <= 36) {
          sx = t.clientX;
          sy = t.clientY;
          tracking = true;
        }
      }, { passive: true });
      chatCol.addEventListener('touchend', (e) => {
        if (!tracking || !e.changedTouches || !e.changedTouches[0]) return;
        tracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx;
        const dy = Math.abs(t.clientY - sy);
        if (dx >= 75 && dy < 60) {
          closeMobileChat();
        }
      }, { passive: true });
    }
  }

  // ---------- Mouse Context Menus & Keyboard Shortcuts ----------
  function closeContextMenu() {
    const old = document.getElementById('tgkid-ctx-menu');
    if (old) old.remove();
  }

  function showContextMenu(x, y, items) {
    closeContextMenu();
    const menu = document.createElement('div');
    menu.id = 'tgkid-ctx-menu';
    menu.className = 'tg-ctx-menu';
    for (const it of items) {
      if (it.sep) {
        const sep = document.createElement('div');
        sep.className = 'tg-ctx-sep';
        menu.appendChild(sep);
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tg-ctx-item' + (it.danger ? ' danger' : '');
      btn.innerHTML = `${faIcon(it.icon)}<span>${escapeHtml(it.label)}</span>`;
      btn.onclick = () => {
        closeContextMenu();
        it.action();
      };
      menu.appendChild(btn);
    }
    document.body.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(34, Math.min(y, window.innerHeight - rect.height - 8));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function openMessageContextMenu(e, m) {
    const items = [
      {
        icon: 'reply',
        label: 'Reply',
        action: () => {
          state.editingMsg = null;
          state.replyToMsg = m;
          updateComposeContext();
          $('inp-message').focus();
        }
      }
    ];
    if (m.text) {
      items.push({
        icon: 'copy',
        label: 'Copy Text',
        action: () => copyText(m.text, 'Copied text')
      });
    }
    if (m.out && m.text) {
      items.push({
        icon: 'pen',
        label: 'Edit',
        action: () => {
          state.replyToMsg = null;
          state.editingMsg = m;
          $('inp-message').value = m.text;
          updateComposeContext();
          $('inp-message').focus();
        }
      });
    }
    if (m.media) {
      items.push({
        icon: 'download',
        label: 'Save / Open Media',
        action: async () => {
          showToast(`Downloading ${m.media.fileName || 'media'}...`, 3000);
          const full = m.media.fileUrl
            ? { ok: true, url: m.media.fileUrl, filePath: m.media.filePath }
            : await tg.downloadMessageMedia({ peerId: state.activePeerId, msgId: m.id, thumbOnly: false });
          if (full && full.ok && full.filePath) {
            tg.openLocalFile({ filePath: full.filePath, reveal: true });
          } else {
            showToast((full && full.error) || 'Download failed.');
          }
        }
      });
    }
    items.push({
      icon: 'list-check',
      label: 'Select',
      action: () => {
        state.selectMode = true;
        state.selectedIds.add(m.id);
        $('selection-bar').classList.remove('hidden');
        $('selection-count').textContent = `${state.selectedIds.size} selected`;
        renderMessages(false);
      }
    });
    if (m.out || (state.activeMeta && state.activeMeta.kind === 'private')) {
      items.push({ sep: true });
      items.push({
        icon: 'trash',
        label: 'Delete',
        danger: true,
        action: () => tg.deleteMessages({ peerId: state.activePeerId, msgIds: [m.id], revoke: true })
      });
    }
    showContextMenu(e.clientX, e.clientY, items);
  }

  function openChatContextMenu(e, d) {
    const items = [
      { icon: 'comment', label: 'Open Chat', action: () => openChat(d.peerId) },
      { icon: 'circle-user', label: 'View Profile', action: () => openProfileModal(d.peerId) }
    ];
    if (d.unreadCount > 0) {
      items.push({
        icon: 'check-double',
        label: 'Mark as Read',
        action: async () => {
          await tg.markAsRead(d.peerId);
          d.unreadCount = 0;
          renderFolderTabs();
          renderChatList();
          showToast('Marked chat as read');
        }
      });
    }
    items.push({
      icon: d.muted ? 'volume-high' : 'volume-xmark',
      label: d.muted ? 'Unmute' : 'Mute',
      action: async () => {
        const res = await tg.toggleMute({ peerId: d.peerId, mute: !d.muted });
        if (res && res.ok) {
          d.muted = res.muted;
          if (String(d.peerId) === state.activePeerId) updateChatBottomBar(d);
          renderChatList();
        }
      }
    });
    items.push({ sep: true });
    if (!d.noforwards) {
      items.push({
        icon: 'download',
        label: 'Save / Export Chat',
        action: () => {
          state.activePeerId = String(d.peerId);
          openExportModal(false);
        }
      });
    }
    items.push({
      icon: 'clock',
      label: 'Deleted & Edited History',
      action: () => openHistoryModal(d.peerId)
    });
    showContextMenu(e.clientX, e.clientY, items);
  }

  function openShortcutsModal() {
    const root = $('modal-root');
    const list = [
      ['Ctrl + K', 'Search chats'],
      ['Ctrl + F', 'Search messages in current chat'],
      ['Alt + ↑ / ↓', 'Previous / next chat'],
      ['Ctrl + 1..9', 'Switch folder tabs'],
      ['↑ (empty box)', 'Edit last sent message'],
      ['Double-click msg', 'Quick reply to message'],
      ['Right-click', 'Context menu on chats & messages'],
      ['Ctrl + Shift + G', 'Toggle Ghost Mode'],
      ['Ctrl + Shift + H', 'Deleted & Edited History'],
      ['Ctrl + S', 'Save / Export current chat'],
      ['Ctrl + ,', 'Open Settings'],
      ['Ctrl + M', 'Open My Profile'],
      ['Ctrl + E', 'Set Emoji Status'],
      ['Ctrl + + / - / 0', 'Zoom UI in / out / reset'],
      ['Ctrl + Wheel', 'Zoom UI with mouse wheel'],
      ['Wheel on folders', 'Scroll folder tabs horizontally'],
      ['Esc', 'Close popup, drawer, or cancel reply'],
      ['F1 / ?', 'Show Keyboard Shortcuts']
    ];
    root.innerHTML = `
      <div class="modal-backdrop" id="kbd-backdrop">
        <div class="modal-card">
          <div class="modal-head"><h3>${faIcon('keyboard')} Keyboard &amp; Mouse Shortcuts</h3></div>
          <div class="kbd-list">
            ${list.map(([k, d]) => `<div class="kbd-row"><span>${escapeHtml(d)}</span><span class="kbd-key">${escapeHtml(k)}</span></div>`).join('')}
          </div>
          <div class="modal-actions">
            <button type="button" class="m-btn accent" id="kbd-close">Close</button>
          </div>
        </div>
      </div>
    `;
    $('kbd-close').onclick = () => { root.innerHTML = ''; };
    $('kbd-backdrop').onclick = (e) => { if (e.target.id === 'kbd-backdrop') root.innerHTML = ''; };
  }

  function wireShortcutsAndMouse() {
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#tgkid-ctx-menu')) closeContextMenu();
    });
    document.addEventListener('scroll', closeContextMenu, true);
    window.addEventListener('blur', closeContextMenu);

    // Horizontal mouse wheel scrolling on folder tabs
    const folderBar = $('folder-tabs');
    if (folderBar) {
      folderBar.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          folderBar.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    }

    // Ctrl + mouse wheel interface zoom
    document.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const cur = Number(localStorage.getItem('tgkid_scale') || 100);
      const next = applyUiScale(cur + (e.deltaY < 0 ? 5 : -5));
      const lbl = $('set-scale-lbl');
      const rng = $('set-scale');
      if (lbl) lbl.textContent = `${next}%`;
      if (rng) rng.value = String(next);
      showToast(`Scale: ${next}%`, 1200);
    }, { passive: false });

    document.addEventListener('keydown', (e) => {
      const appVisible = !$('app-shell').classList.contains('hidden');
      const inInput = Boolean(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));

      if (e.key === 'Escape') {
        const lightbox = document.getElementById('tgkid-lightbox');
        if (lightbox) { lightbox.remove(); return; }
        if (document.getElementById('tgkid-ctx-menu')) { closeContextMenu(); return; }
        if ($('modal-root').innerHTML.trim()) { $('modal-root').innerHTML = ''; return; }
        if ($('nav-drawer').classList.contains('open')) { setDrawerOpen(false); return; }
        if (!$('column-right').classList.contains('hidden')) { $('column-right').classList.add('hidden'); return; }
        if (state.replyToMsg || state.editingMsg) {
          state.replyToMsg = null;
          state.editingMsg = null;
          updateComposeContext();
          return;
        }
        if (state.selectMode) {
          state.selectMode = false;
          state.selectedIds.clear();
          $('selection-bar').classList.add('hidden');
          renderMessages(false);
          return;
        }
        return;
      }

      if (!appVisible) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.key === 'F1' || (e.key === '?' && !inInput && !ctrl)) {
        e.preventDefault();
        openShortcutsModal();
        return;
      }

      if (ctrl && (key === '=' || key === '+')) {
        e.preventDefault();
        const next = applyUiScale(Number(localStorage.getItem('tgkid_scale') || 100) + 5);
        showToast(`Scale: ${next}%`, 1200);
        return;
      }
      if (ctrl && key === '-') {
        e.preventDefault();
        const next = applyUiScale(Number(localStorage.getItem('tgkid_scale') || 100) - 5);
        showToast(`Scale: ${next}%`, 1200);
        return;
      }
      if (ctrl && key === '0') {
        e.preventDefault();
        applyUiScale(100);
        showToast('Scale: 100%', 1200);
        return;
      }

      if (ctrl && key === 'k') {
        e.preventDefault();
        $('inp-chat-search').focus();
        $('inp-chat-search').select();
        return;
      }
      if (ctrl && e.shiftKey && key === 'f') {
        e.preventDefault();
        $('inp-chat-search').focus();
        $('inp-chat-search').select();
        return;
      }
      if (ctrl && !e.shiftKey && key === 'f' && state.activePeerId) {
        e.preventDefault();
        $('column-right').classList.remove('hidden');
        $('inp-msg-search').focus();
        $('inp-msg-search').select();
        return;
      }
      if (ctrl && e.shiftKey && key === 'g') {
        e.preventDefault();
        $('btn-ghost-toggle').click();
        return;
      }
      if (ctrl && e.shiftKey && key === 'h') {
        e.preventDefault();
        openHistoryModal(state.activePeerId || '');
        return;
      }
      if (ctrl && key === ',') {
        e.preventDefault();
        openSettingsModal();
        return;
      }
      if (ctrl && key === 'm') {
        e.preventDefault();
        openProfileModal();
        return;
      }
      if (ctrl && key === 'e' && !inInput) {
        e.preventDefault();
        openEmojiStatusModal();
        return;
      }
      if (ctrl && key === 's' && state.activePeerId) {
        e.preventDefault();
        openExportModal(false);
        return;
      }

      // Ctrl + 1..9 switch folder tabs
      if (ctrl && !e.shiftKey && /^[1-9]$/.test(e.key)) {
        const tabs = Array.from(document.querySelectorAll('#folder-tabs .folder-tab'));
        const target = tabs[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          target.click();
        }
        return;
      }

      // Alt + Up / Down switch previous/next visible chat in exact DOM order
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const orderIds = Array.from(document.querySelectorAll('#chat-list .chat-row')).map((r) => String(r.dataset.peerId || '')).filter(Boolean);
        if (!orderIds.length) return;
        e.preventDefault();
        const idx = orderIds.indexOf(String(state.activePeerId));
        let nextIdx = 0;
        if (e.key === 'ArrowDown') nextIdx = idx < 0 ? 0 : Math.min(orderIds.length - 1, idx + 1);
        else nextIdx = idx <= 0 ? 0 : idx - 1;
        openChat(orderIds[nextIdx]);
      }
    });
  }

  async function boot() {
    try { applyTheme(state.nightMode); } catch {}
    try { applyUiScale(localStorage.getItem('tgkid_scale') || 100); } catch {}
    try { initFontAwesome(); } catch {}
    try { wireUiEvents(); } catch (err) {
      showFatalStartupError(`UI init error: ${(err && err.message) || err}`);
      return;
    }
    try {
      const res = await tg.tryAutoConnect();
      if (res && res.ok && res.state && res.state.authorized) {
        await enterApp(res.state);
      } else {
        showLoginScreen(res && res.state);
      }
    } catch (err) {
      showLoginScreen(null);
      showLoginError(`Connect error: ${(err && err.message) || err}`);
    }
  }

  boot();
})();
