const $ = (s) => document.querySelector(s);
const COLORS = ['#e17076', '#faa774', '#a695e7', '#7bc862', '#6ec9cb', '#65aadd', '#ee7aae'];
const EMOJIS = ['😀', '😂', '😍', '😎', '🤔', '😢', '👍', '🙏', '🎉', '🔥', '❤️', '👋'];
const SEND_SVG = '<svg viewBox="0 0 24 24"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>';

const S = {
  theme: 'dark',
  layoutMode: 'web',
  webVariant: 'k',
  autoSaveWeb: true,
  ghostMode: true,
  downloadDir: '',
  tab: 'all',
  active: null,
  chats: [],
  messagesByChat: new Map(),
  downloads: new Map(),
  accounts: [],
  activeAccountId: '',
  user: null
};

let toastTimer = null;
function toast(msg, ms = 3200) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

function hashColor(idStr) {
  let h = 0;
  const s = String(idStr || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

function ini(name) {
  const clean = String(name || '?').trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  return parts.map((w) => Array.from(w)[0] || '').join('').slice(0, 2).toUpperCase() || '?';
}

function fmtListTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const diffDays = (now - d) / 86400000;
  if (diffDays < 6) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function fmtMsgTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function fmtDay(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  return d.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function fmtViews(v) {
  if (v == null) return '';
  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
  return String(v);
}

const curChat = () => S.chats.find((c) => c.id === S.active) || null;
const saveUi = () => window.tg.save({ theme: S.theme });

function applyTheme() {
  document.body.dataset.theme = S.theme;
  $('#themeBtn').textContent = S.theme === 'dark' ? 'Day Mode' : 'Night Mode';
}

function applyLayoutState(layout) {
  if (!layout) return;
  S.layoutMode = layout.mode || S.layoutMode;
  if (layout.webVariant) S.webVariant = layout.webVariant;
  if (layout.autoSaveWeb !== undefined) S.autoSaveWeb = Boolean(layout.autoSaveWeb);

  document.querySelectorAll('#modeTabs button').forEach((b) => {
    b.classList.toggle('on', b.dataset.mode === S.layoutMode);
  });

  $('#variantBtn').textContent = S.webVariant === 'a' ? 'Web A' : 'Web K';
  $('#autoSaveBtn').classList.toggle('on', S.autoSaveWeb);
  $('#autoSaveBtn').textContent = S.autoSaveWeb ? '⬇ Auto-Save ON' : '⬇ Auto-Save OFF';

  const wrap = $('#panelWrap');
  if (S.layoutMode === 'web') {
    wrap.classList.add('hidden');
  } else {
    wrap.classList.remove('hidden');
    if (S.layoutMode === 'split') {
      wrap.style.width = `${layout.panelWidth || 440}px`;
      wrap.classList.add('compact');
    } else {
      wrap.style.width = '100%';
      wrap.classList.remove('compact');
    }
    if (typeof window.onPanelVisible === 'function') window.onPanelVisible();
  }
}

function renderGhostPill() {
  const btn = $('#ghostBtn');
  btn.classList.toggle('on', S.ghostMode);
  btn.textContent = S.ghostMode ? '👻 Ghost ON' : '👁 Ghost OFF';
  btn.title = S.ghostMode
    ? 'Ghost Mode ON: Reading chats will NOT send read receipts to Telegram'
    : 'Ghost Mode OFF: Opening chats marks them as read on Telegram';
  updateChatHeader();
}

function renderAccountsMenu() {
  const box = $('#accList');
  box.innerHTML = '';
  S.accounts.forEach((a) => {
    const row = document.createElement('div');
    const isAct = a.id === S.activeAccountId;
    row.className = 'acc-item' + (isAct ? ' active' : '');
    const left = document.createElement('div');
    const b = document.createElement('div');
    b.textContent = a.displayName;
    const sub = document.createElement('small');
    sub.textContent = [a.username ? `@${a.username}` : '', a.phone ? `+${a.phone}` : ''].filter(Boolean).join(' · ') || `ID ${a.id}`;
    left.append(b, sub);
    row.append(left);
    if (isAct) {
      const dot = document.createElement('span');
      dot.className = 'acc-dot';
      dot.textContent = '●';
      row.append(dot);
    } else {
      row.onclick = async () => {
        $('#menu').classList.add('hidden');
        toast(`Switching to ${a.displayName}...`);
        const res = await window.tg.auth.switchAccount(a.id);
        if (!res.ok) return toast(res.error || 'Could not switch account.');
        await onSignedIn(res);
        toast(`Switched to ${a.displayName}`);
      };
    }
    box.append(row);
  });
}

function chatTypeTag(c) {
  if (c.saved) return '🔖';
  if (c.kind === 'channel') return '📢';
  if (c.kind === 'group') return '👥';
  return '';
}

function describeChatStatus(c) {
  if (!c) return '';
  const parts = [];
  if (c.saved) parts.push('Cloud storage');
  else if (c.kind === 'channel') parts.push(c.username ? `Channel (@${c.username})` : 'Private Channel');
  else if (c.kind === 'group') parts.push(c.username ? `Group (@${c.username})` : 'Private Group');
  else parts.push(c.username ? `@${c.username}` : 'Private Chat');

  if (c.participantsCount) parts.push(`${c.participantsCount.toLocaleString()} members`);
  if (c.protected) parts.push('🔒 Protected');
  else if (S.ghostMode) parts.push('👻 Silent read');
  return parts.join(' · ');
}

function renderList() {
  const q = $('#search').value.trim().toLowerCase();
  const box = $('#list');
  box.innerHTML = '';

  const filtered = S.chats.filter((c) => {
    if (S.tab === 'unread' && !(c.unread > 0)) return false;
    if (S.tab === 'group' && c.kind !== 'group') return false;
    if (S.tab === 'channel' && c.kind !== 'channel') return false;
    if (S.tab === 'user' && c.kind !== 'user' && c.kind !== 'saved') return false;
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || (c.username && c.username.toLowerCase().includes(q));
  });

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'list-empty';
    empty.textContent = S.chats.length ? 'No matching chats in this filter.' : 'No chats loaded yet.';
    box.append(empty);
    return;
  }

  filtered.forEach((c) => {
    const d = document.createElement('div');
    d.className = 'item' + (c.id === S.active ? ' on' : '');

    const av = document.createElement('div');
    av.className = 'av';
    av.style.background = c.saved ? '#3390ec' : hashColor(c.id);
    av.textContent = c.saved ? '🔖' : ini(c.name);

    const mid = document.createElement('div');
    mid.className = 'mid';

    const r1 = document.createElement('div');
    r1.className = 'row';
    const titleWrap = document.createElement('b');
    const tag = chatTypeTag(c);
    titleWrap.textContent = `${tag ? tag + ' ' : ''}${c.name}${c.protected ? ' 🔒' : ''}`;
    const tm = document.createElement('span');
    tm.className = 'tm';
    tm.textContent = fmtListTime(c.lastDate);
    r1.append(titleWrap, tm);

    const r2 = document.createElement('div');
    r2.className = 'row';
    const pv = document.createElement('span');
    pv.className = 'pv';
    pv.textContent = (c.lastOut ? 'You: ' : '') + (c.lastText || 'No messages yet');
    r2.append(pv);
    if (c.unread > 0) {
      const bd = document.createElement('i');
      bd.className = 'bd';
      bd.textContent = c.unread > 999 ? '999+' : String(c.unread);
      r2.append(bd);
    }

    mid.append(r1, r2);
    d.append(av, mid);
    d.onclick = () => openChat(c.id);
    box.append(d);
  });
}

function showChat(open) {
  $('#view').classList.toggle('hidden', !open);
  $('#empty').classList.toggle('hidden', open);
  $('#panelWrap').classList.toggle('chat-open', open);
}

function updateChatHeader() {
  const c = curChat();
  if (!c) return;
  const av = $('#hAv');
  av.style.background = c.saved ? '#3390ec' : hashColor(c.id);
  av.textContent = c.saved ? '🔖' : ini(c.name);
  $('#hName').textContent = `${c.name}${c.protected ? ' 🔒' : ''}`;
  $('#hStatus').textContent = describeChatStatus(c);

  $('#markReadBtn').classList.toggle('hidden', !(c.unread > 0));

  const expBtn = $('#exportBtn');
  expBtn.disabled = Boolean(c.protected);
  expBtn.textContent = c.protected ? '🔒 Protected' : '⬇ Export';
  expBtn.title = c.protected
    ? 'Saving and exporting are disabled by this group/channel owner'
    : 'Save messages and media from this chat, group, or channel';

  $('#composer').classList.toggle('hidden', !c.canSend);
  $('#readonlyBar').classList.toggle('hidden', Boolean(c.canSend));
}

function mediaIcon(kind) {
  const map = {
    photo: '📷',
    video: '🎬',
    video_note: '🎥',
    voice: '🎤',
    audio: '🎵',
    sticker: '😊',
    gif: '🎞️',
    file: '📎'
  };
  return map[kind] || '📎';
}

function buildMediaCard(chatId, msg) {
  const media = msg.media;
  if (!media) return null;

  const card = document.createElement('div');
  card.className = 'media-card';

  if (media.kind === 'webpage') {
    const link = document.createElement('a');
    link.className = 'media-link';
    link.href = media.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = `🔗 ${media.title || media.url}`;
    card.append(link);
    return card;
  }

  const dlKey = `${chatId}:${msg.id}`;
  const dlState = S.downloads.get(dlKey);

  if (dlState && dlState.previewDataUrl) {
    const img = document.createElement('img');
    img.className = 'media-preview';
    img.src = dlState.previewDataUrl;
    img.alt = media.fileName || 'photo';
    card.append(img);
  }

  const row = document.createElement('div');
  row.className = 'media-row';

  const meta = document.createElement('div');
  meta.className = 'media-meta';
  const name = document.createElement('div');
  name.className = 'media-name';
  name.textContent = `${mediaIcon(media.kind)} ${media.fileName || media.label || media.kind}`;
  const sub = document.createElement('div');
  sub.className = 'media-sub';
  sub.textContent = [media.kind.toUpperCase(), fmtBytes(media.size), media.duration ? `${Math.round(media.duration)}s` : '']
    .filter(Boolean)
    .join(' · ');
  meta.append(name, sub);
  row.append(meta);

  if (media.protected || msg.protected) {
    const lock = document.createElement('span');
    lock.className = 'media-lock';
    lock.textContent = '🔒 Protected';
    row.append(lock);
  } else if (media.downloadable) {
    const btn = document.createElement('button');
    btn.className = 'media-btn';
    if (dlState && dlState.saving) {
      btn.disabled = true;
      btn.textContent = `${dlState.percent || 0}%`;
    } else if (dlState && dlState.filePath) {
      btn.textContent = '📂 Show';
      btn.onclick = () => window.tg.client.showInFolder(dlState.filePath);
    } else {
      btn.textContent = '⬇ Save';
      btn.onclick = () => downloadSingleMedia(chatId, msg.id);
    }
    row.append(btn);
  }

  card.append(row);
  return card;
}

async function downloadSingleMedia(chatId, messageId) {
  const key = `${chatId}:${messageId}`;
  S.downloads.set(key, { saving: true, percent: 0, filePath: '', previewDataUrl: '' });
  if (S.active === chatId) renderMsgs(false);

  const res = await window.tg.client.downloadMedia(chatId, messageId);
  if (!res.ok) {
    S.downloads.delete(key);
    if (S.active === chatId) renderMsgs(false);
    return toast(res.error || 'Download failed.');
  }

  S.downloads.set(key, {
    saving: false,
    percent: 100,
    filePath: res.filePath,
    previewDataUrl: res.previewDataUrl || ''
  });
  if (S.active === chatId) renderMsgs(false);
  toast(`Saved: ${res.filePath}`);
}

function renderMsgs(scrollToBottom = true) {
  const box = $('#msgs');
  const prevTop = box.scrollTop;
  box.innerHTML = '';

  const c = curChat();
  if (!c) return;
  const state = S.messagesByChat.get(c.id);

  if (!state || (state.loading && !state.list.length)) {
    const loading = document.createElement('div');
    loading.className = 'day';
    loading.textContent = 'Loading messages silently...';
    box.append(loading);
    return;
  }

  if (state.hasMore) {
    const more = document.createElement('button');
    more.className = 'more-btn';
    more.textContent = state.loadingMore ? 'Loading older messages...' : '↑ Load older messages';
    more.disabled = Boolean(state.loadingMore);
    more.onclick = () => loadOlderMessages(c.id);
    box.append(more);
  }

  if (!state.list.length) {
    const empty = document.createElement('div');
    empty.className = 'day';
    empty.textContent = 'No messages in this chat';
    box.append(empty);
    return;
  }

  let lastDay = '';
  state.list.forEach((x) => {
    const dayStr = fmtDay(x.date);
    if (dayStr && dayStr !== lastDay) {
      lastDay = dayStr;
      const dayEl = document.createElement('div');
      dayEl.className = 'day';
      dayEl.textContent = dayStr;
      box.append(dayEl);
    }

    const d = document.createElement('div');
    d.className = 'msg ' + (x.out ? 'out' : 'in');

    if (!x.out && x.senderName && (c.kind === 'group' || c.kind === 'channel')) {
      const sender = document.createElement('div');
      sender.className = 'msg-sender';
      sender.textContent = x.senderName;
      d.append(sender);
    }

    const mediaCard = buildMediaCard(c.id, x);
    if (mediaCard) d.append(mediaCard);

    if (x.text) {
      const t = document.createElement('div');
      t.className = 'msg-text';
      t.textContent = x.text;
      d.append(t);
    }

    const meta = document.createElement('small');
    const viewsPart = x.views != null ? `👁 ${fmtViews(x.views)} · ` : '';
    meta.textContent = `${viewsPart}${fmtMsgTime(x.date)}${x.out ? ' ✓' : ''}`;
    d.append(meta);

    if (Array.isArray(x.reactions) && x.reactions.length) {
      const rx = document.createElement('div');
      rx.className = 'rx';
      x.reactions.forEach((r) => {
        const chip = document.createElement('span');
        chip.textContent = `${r.emoji} ${r.count}`;
        rx.append(chip);
      });
      d.append(rx);
    }

    box.append(d);
  });

  box.scrollTop = scrollToBottom ? box.scrollHeight : prevTop;
}

async function openChat(id) {
  S.active = id;
  const c = curChat();
  if (!c) return;

  showChat(true);
  updateChatHeader();
  renderList();

  let state = S.messagesByChat.get(id);
  if (!state) {
    state = { list: [], hasMore: false, oldestId: 0, loading: true, loadingMore: false };
    S.messagesByChat.set(id, state);
  } else {
    state.loading = true;
  }
  renderMsgs(true);

  const res = await window.tg.client.getMessages(id, { limit: 50 });
  state.loading = false;

  if (res.ok) {
    state.list = res.messages;
    state.hasMore = res.hasMore;
    state.oldestId = res.oldestId;
    if (res.protected !== undefined) c.protected = res.protected;
    if (res.markedRead) c.unread = 0;
  } else {
    toast(res.error || 'Failed to load messages.');
  }

  if (S.active === id) {
    updateChatHeader();
    renderMsgs(true);
    renderList();
    if (c.canSend) $('#input').focus();
  }
}

async function loadOlderMessages(id) {
  const state = S.messagesByChat.get(id);
  if (!state || !state.hasMore || state.loadingMore || !state.oldestId) return;
  state.loadingMore = true;
  renderMsgs(false);

  const box = $('#msgs');
  const prevHeight = box.scrollHeight;

  const res = await window.tg.client.getMessages(id, { limit: 50, offsetId: state.oldestId });
  state.loadingMore = false;

  if (res.ok) {
    const existingIds = new Set(state.list.map((m) => m.id));
    const older = res.messages.filter((m) => !existingIds.has(m.id));
    state.list = [...older, ...state.list];
    state.hasMore = res.hasMore;
    state.oldestId = res.oldestId;
  } else {
    toast(res.error || 'Could not load older messages.');
  }

  if (S.active === id) {
    renderMsgs(false);
    box.scrollTop = box.scrollHeight - prevHeight;
  }
}

async function refreshDialogs(silent = false) {
  if (!silent) {
    const box = $('#list');
    if (!S.chats.length) box.innerHTML = '<div class="list-empty">Loading chats, groups &amp; channels...</div>';
  }
  const res = await window.tg.client.getDialogs();
  if (!res.ok) {
    if (!silent) toast(res.error || 'Could not load chats.');
    return;
  }
  S.chats = res.chats;
  renderList();
  if (S.active && curChat()) updateChatHeader();
}

function grow() {
  const i = $('#input');
  i.style.height = 'auto';
  i.style.height = Math.min(i.scrollHeight, 140) + 'px';
}

async function send() {
  const c = curChat();
  const v = $('#input').value.trim();
  if (!v || !c || !c.canSend) return;
  $('#input').value = '';
  grow();

  const res = await window.tg.client.sendMessage(c.id, v);
  if (!res.ok) {
    $('#input').value = v;
    grow();
    return toast(res.error || 'Failed to send message.');
  }

  appendMessageToState(c.id, res.message, v);
}

function appendMessageToState(chatId, msg, previewFallback = '') {
  if (!msg) return;
  const c = S.chats.find((x) => x.id === chatId);
  if (c) {
    c.lastText = previewFallback || msg.text || c.lastText;
    c.lastOut = Boolean(msg.out);
    c.lastDate = msg.date || Date.now();
    S.chats = [c, ...S.chats.filter((x) => x !== c)];
  }
  const state = S.messagesByChat.get(chatId);
  if (state && !state.list.some((x) => x.id === msg.id)) {
    state.list.push(msg);
  }
  if (S.active === chatId) renderMsgs(true);
  renderList();
}

async function onSignedIn(payload) {
  S.user = payload.user || S.user;
  S.accounts = payload.accounts || S.accounts;
  S.activeAccountId = payload.activeAccountId || (S.user && S.user.id) || S.activeAccountId;
  if (payload.ghostMode !== undefined) S.ghostMode = Boolean(payload.ghostMode);
  if (payload.downloadDir) S.downloadDir = payload.downloadDir;

  S.active = null;
  S.chats = [];
  S.messagesByChat.clear();
  showChat(false);
  renderGhostPill();
  renderAccountsMenu();
  $('#login').classList.add('hidden');
  await refreshDialogs(false);
}

function onSignedOut() {
  S.user = null;
  S.active = null;
  S.chats = [];
  S.messagesByChat.clear();
  showChat(false);
  renderList();
}

async function init() {
  const ui = await window.tg.load();
  if (ui && (ui.theme === 'light' || ui.theme === 'dark')) S.theme = ui.theme;
  applyTheme();
  $('#sendBtn').innerHTML = SEND_SVG;
  renderGhostPill();

  // Top Hybrid Bar bindings
  window.tg.ui.onLayout(applyLayoutState);
  applyLayoutState(await window.tg.ui.getLayout());

  $('#modeTabs').onclick = async (e) => {
    const btn = e.target.closest('button[data-mode]');
    if (!btn) return;
    applyLayoutState(await window.tg.ui.setLayoutMode(btn.dataset.mode));
  };
  $('#variantBtn').onclick = async () => {
    const next = S.webVariant === 'k' ? 'a' : 'k';
    applyLayoutState(await window.tg.ui.setWebVariant(next));
  };
  $('#autoSaveBtn').onclick = async () => {
    applyLayoutState(await window.tg.ui.setAutoSaveWeb(!S.autoSaveWeb));
  };
  $('#barFolderBtn').onclick = () => window.tg.client.openFolder(S.downloadDir);
  $('#barReloadBtn').onclick = () => window.tg.ui.reloadWeb();

  window.tg.ui.onWebDownloadStatus((st) => {
    const badge = $('#webDlBadge');
    if (st.active > 0) {
      badge.classList.remove('hidden');
      badge.textContent = `⬇ ${st.active} (${st.percent != null ? st.percent + '%' : '...'})`;
    } else if (st.doneState === 'completed') {
      badge.classList.remove('hidden');
      badge.textContent = '✓ Saved';
      setTimeout(() => { if (badge.textContent === '✓ Saved') badge.classList.add('hidden'); }, 2500);
    } else {
      badge.classList.add('hidden');
    }
  });

  EMOJIS.forEach((e) => {
    const s = document.createElement('span');
    s.textContent = e;
    s.onclick = () => { $('#input').value += e; $('#input').focus(); };
    $('#emojis').append(s);
  });

  $('#backListBtn').onclick = () => {
    S.active = null;
    showChat(false);
    renderList();
  };

  $('#search').oninput = renderList;
  $('#tabs').onclick = (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    S.tab = btn.dataset.tab;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b === btn));
    renderList();
  };

  $('#ghostBtn').onclick = async () => {
    const next = !S.ghostMode;
    const res = await window.tg.client.setGhostMode(next);
    if (res.ok) {
      S.ghostMode = res.ghostMode;
      renderGhostPill();
      toast(S.ghostMode
        ? 'Ghost Mode ON — reading messages will NOT mark them as read'
        : 'Ghost Mode OFF — opening chats will mark them as read');
    }
  };

  $('#markReadBtn').onclick = async () => {
    const c = curChat();
    if (!c) return;
    const res = await window.tg.client.markRead(c.id);
    if (!res.ok) return toast(res.error || 'Could not mark as read.');
    c.unread = 0;
    updateChatHeader();
    renderList();
    toast(`Marked "${c.name}" as read`);
  };

  $('#attachBtn').onclick = async () => {
    const c = curChat();
    if (!c || !c.canSend) return;
    const caption = $('#input').value.trim();
    const res = await window.tg.client.pickAndSendFile(c.id, caption);
    if (res.canceled) return;
    if (!res.ok) return toast(res.error || 'Failed to send file.');
    if (caption) { $('#input').value = ''; grow(); }
    appendMessageToState(c.id, res.message, '📎 File');
    toast('File sent');
  };

  $('#input').oninput = grow;
  $('#input').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };
  $('#sendBtn').onclick = send;
  $('#emojiBtn').onclick = (e) => { e.stopPropagation(); $('#emojis').classList.toggle('hidden'); };
  $('#menuBtn').onclick = (e) => { e.stopPropagation(); $('#menu').classList.toggle('hidden'); };
  $('#themeBtn').onclick = () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; applyTheme(); saveUi(); };
  $('#refreshChats').onclick = () => refreshDialogs(false);

  $('#chooseFolder').onclick = async () => {
    const res = await window.tg.client.chooseDownloadDir();
    if (res && res.ok) {
      S.downloadDir = res.downloadDir;
      toast(`Save folder: ${res.downloadDir}`);
    }
  };
  $('#openFolder').onclick = () => window.tg.client.openFolder(S.downloadDir);

  $('#newChat').onclick = () => {
    $('#newName').value = '';
    $('#dlgErr').classList.add('hidden');
    $('#dlg').classList.remove('hidden');
    $('#newName').focus();
  };
  $('#dlgCancel').onclick = () => $('#dlg').classList.add('hidden');
  $('#dlgForm').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('#newName').value.trim();
    if (!q) return;
    $('#dlgOk').disabled = true;
    const res = await window.tg.client.openPeer(q);
    $('#dlgOk').disabled = false;
    if (!res.ok) {
      $('#dlgErr').textContent = res.error || 'User or chat not found.';
      $('#dlgErr').classList.remove('hidden');
      return;
    }
    $('#dlg').classList.add('hidden');
    if (!S.chats.some((c) => c.id === res.chat.id)) {
      S.chats.unshift(res.chat);
    }
    openChat(res.chat.id);
  };

  window.tg.client.onNewMessage(({ chatId, message, preview }) => {
    const c = S.chats.find((x) => x.id === chatId);
    if (!c) {
      refreshDialogs(true);
      return;
    }
    if (!message.out) {
      if (S.active === chatId && !S.ghostMode) {
        window.tg.client.markRead(chatId);
        c.unread = 0;
      } else {
        c.unread = (c.unread || 0) + 1;
      }
    }
    appendMessageToState(chatId, message, preview);
    if (S.active === chatId) updateChatHeader();
  });

  window.tg.client.onDownloadProgress(({ chatId, messageId, percent }) => {
    const key = `${chatId}:${messageId}`;
    const prev = S.downloads.get(key);
    if (prev && prev.saving) {
      prev.percent = percent;
      if (S.active === chatId) renderMsgs(false);
    }
  });

  document.onclick = () => {
    $('#menu').classList.add('hidden');
    $('#emojis').classList.add('hidden');
  };
  document.onkeydown = (e) => {
    if (e.key === 'Escape') {
      if (!$('#dlg').classList.contains('hidden')) {
        $('#dlg').classList.add('hidden');
      } else if (!$('#exportDlg').classList.contains('hidden')) {
        $('#expCancel').click();
      } else if (S.active) {
        S.active = null;
        showChat(false);
        renderList();
      }
    }
  };
}

window.tgApp = {
  state: S,
  onSignedIn,
  onSignedOut,
  curChat,
  toast
};
window.ready = init();
