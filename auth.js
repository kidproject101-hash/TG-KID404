const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');

const STORE_FILE = 'tg-kid-mtproto.json';
const LEGACY_FILE = 'tg-session.json';

function loadTelegram() {
  for (const pkg of ['telegram', 'teleproto']) {
    try {
      const tg = require(pkg);
      const { StringSession } = require(`${pkg}/sessions`);
      const { computeCheck } = require(`${pkg}/Password`);
      const { NewMessage } = require(`${pkg}/events`);
      return { ...tg, StringSession, computeCheck, NewMessage };
    } catch {}
  }
  throw new Error('The "telegram" package is not installed yet. Run "npm install" in the project folder and restart.');
}

function getErrCode(err) {
  return String((err && (err.errorMessage || err.message)) || '');
}

function humanError(err) {
  const code = getErrCode(err);
  if (code.includes('API_ID_INVALID') || code.includes('API_ID_PUBLISHED_FLOOD')) {
    return 'Invalid api_id or api_hash. Double-check your values from my.telegram.org.';
  }
  if (code.includes('PHONE_NUMBER_INVALID')) return 'Invalid phone number. Include your country code (e.g. +85512345678).';
  if (code.includes('PHONE_NUMBER_BANNED')) return 'This phone number is banned on Telegram.';
  if (code.includes('PHONE_NUMBER_FLOOD')) return 'Too many attempts for this number. Please try again later.';
  if (code.includes('PHONE_CODE_INVALID')) return 'Incorrect verification code. Please try again.';
  if (code.includes('PHONE_CODE_EXPIRED')) return 'Verification code expired. Click Resend code to get a new one.';
  if (code.includes('PHONE_CODE_EMPTY')) return 'Please enter the verification code.';
  if (code.includes('PASSWORD_HASH_INVALID')) return 'Incorrect 2FA password. Please try again.';
  if (code.includes('SEND_CODE_UNAVAILABLE')) return 'Telegram cannot send a code right now. Try QR login or wait a moment.';
  if (code.includes('CHAT_WRITE_FORBIDDEN') || code.includes('CHAT_SEND_PLAIN_FORBIDDEN')) {
    return 'You do not have permission to send messages in this chat/channel.';
  }
  if (code.includes('USER_BANNED_IN_CHANNEL')) return 'You are restricted from posting in this group/channel.';
  if (code.includes('FLOOD')) {
    const secs = err && err.seconds;
    return secs ? `Rate limited by Telegram. Please wait ${secs} seconds.` : 'Rate limited by Telegram. Please wait a moment.';
  }
  if (code.includes('AUTH_TOKEN_ALREADY_ACCEPTED')) return 'This QR token was already accepted. Generating a new one...';
  if (code.includes('AUTH_TOKEN_INVALID')) return 'QR token was invalid. Please try again.';
  return code || 'Unexpected Telegram error.';
}

function describeDelivery(type) {
  const cls = (type && type.className) || '';
  if (cls.includes('App')) return 'We sent a code to your Telegram app on another device.';
  if (cls.includes('Sms')) return 'We sent a code via SMS to your phone.';
  if (cls.includes('Call')) return 'Telegram is calling your phone with the code.';
  if (cls.includes('FlashCall')) return 'Telegram is placing a flash call to verify your number.';
  if (cls.includes('MissedCall')) return 'Check the last digits of the missed call to your phone.';
  if (cls.includes('Email')) return 'We sent a verification code to your login email.';
  return 'Enter the verification code Telegram sent you.';
}

function serializeUser(u) {
  if (!u) return null;
  const id = u.id != null ? String(u.id) : '';
  const firstName = u.firstName || '';
  const lastName = u.lastName || '';
  const username = u.username || '';
  const phone = u.phone ? String(u.phone).replace(/^\+/, '') : '';
  const displayName = [firstName, lastName].filter(Boolean).join(' ').trim() || username || (phone ? `+${phone}` : `User ${id}`);
  return { id, firstName, lastName, username, phone, displayName };
}

function sanitizeFilename(name, fallback = 'file') {
  const base = path.basename(String(name || fallback));
  const clean = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '');
  return clean || fallback;
}

function getUniquePath(dir, rawName) {
  const safe = sanitizeFilename(rawName);
  const ext = path.extname(safe);
  const stem = ext ? safe.slice(0, -ext.length) : safe;
  let candidate = path.join(dir, safe);
  let i = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${stem} (${i})${ext}`);
    i++;
  }
  return candidate;
}

function extFromMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('jpeg') || m.includes('jpg')) return '.jpg';
  if (m.includes('png')) return '.png';
  if (m.includes('webp')) return '.webp';
  if (m.includes('gif')) return '.gif';
  if (m.includes('mp4')) return '.mp4';
  if (m.includes('webm')) return '.webm';
  if (m.includes('quicktime')) return '.mov';
  if (m.includes('ogg') || m.includes('opus')) return '.ogg';
  if (m.includes('mpeg') || m.includes('mp3')) return '.mp3';
  if (m.includes('wav')) return '.wav';
  if (m.includes('pdf')) return '.pdf';
  if (m.includes('zip')) return '.zip';
  return '.bin';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isEntityProtected(entity) {
  return Boolean(entity && entity.noforwards);
}

function isMessageProtected(msg, entity) {
  return Boolean(isEntityProtected(entity) || (msg && msg.noforwards));
}

function extractMediaInfo(msg, entity) {
  if (!msg || !msg.media) return null;
  const cls = msg.media.className || '';
  if (!cls || cls === 'MessageMediaEmpty') return null;

  const isProtected = isMessageProtected(msg, entity);

  if (cls === 'MessageMediaWebPage') {
    const wp = msg.media.webpage;
    if (!wp || wp.className !== 'WebPage' || !wp.url) return null;
    return {
      kind: 'webpage',
      title: wp.title || wp.siteName || wp.url,
      url: wp.url,
      downloadable: false,
      protected: isProtected
    };
  }

  if (cls === 'MessageMediaPhoto' && msg.media.photo && msg.media.photo.className === 'Photo') {
    const sizes = Array.isArray(msg.media.photo.sizes) ? msg.media.photo.sizes : [];
    let bestSize = 0;
    for (const s of sizes) {
      const n = Number(s.size || (Array.isArray(s.sizes) ? s.sizes[s.sizes.length - 1] : 0) || 0);
      if (n > bestSize) bestSize = n;
    }
    return {
      kind: 'photo',
      fileName: `photo_${msg.id}.jpg`,
      mimeType: 'image/jpeg',
      size: bestSize,
      downloadable: true,
      protected: isProtected
    };
  }

  if (cls === 'MessageMediaDocument' && msg.media.document && msg.media.document.className === 'Document') {
    const doc = msg.media.document;
    const attrs = Array.isArray(doc.attributes) ? doc.attributes : [];
    const mimeType = doc.mimeType || 'application/octet-stream';
    const size = Number(doc.size || 0);
    let fileName = '';
    let kind = 'file';
    let duration = 0;

    for (const a of attrs) {
      const ac = a.className || '';
      if (ac === 'DocumentAttributeFilename' && a.fileName) fileName = a.fileName;
      if (ac === 'DocumentAttributeSticker') kind = 'sticker';
      if (ac === 'DocumentAttributeAnimated') kind = 'gif';
      if (ac === 'DocumentAttributeVideo') {
        if (kind === 'file') kind = a.roundMessage ? 'video_note' : 'video';
        duration = Number(a.duration || 0);
      }
      if (ac === 'DocumentAttributeAudio') {
        kind = a.voice ? 'voice' : 'audio';
        duration = Number(a.duration || 0);
        if (!fileName && a.title) {
          fileName = `${a.performer ? a.performer + ' - ' : ''}${a.title}${extFromMime(mimeType)}`;
        }
      }
    }

    if (kind === 'file') {
      if (mimeType.startsWith('image/')) kind = 'photo';
      else if (mimeType.startsWith('video/')) kind = 'video';
      else if (mimeType.startsWith('audio/')) kind = 'audio';
    }

    if (!fileName) {
      fileName = `${kind}_${msg.id}${extFromMime(mimeType)}`;
    }

    return {
      kind,
      fileName: sanitizeFilename(fileName),
      mimeType,
      size,
      duration,
      downloadable: true,
      protected: isProtected
    };
  }

  return {
    kind: 'other',
    label: cls.replace(/^MessageMedia/, ''),
    downloadable: false,
    protected: isProtected
  };
}

function getSenderName(msg, chatEntity) {
  if (!msg) return '';
  const s = msg.sender;
  if (s) {
    if (s.className === 'User') {
      return [s.firstName, s.lastName].filter(Boolean).join(' ').trim() || s.username || '';
    }
    if (s.title) return s.title;
  }
  if (msg.postAuthor) return msg.postAuthor;
  if (msg.post && chatEntity && chatEntity.title) return chatEntity.title;
  return '';
}

function extractReactions(msg) {
  const results = msg && msg.reactions && Array.isArray(msg.reactions.results) ? msg.reactions.results : [];
  const out = [];
  for (const r of results) {
    const emoji = (r.reaction && (r.reaction.emoticon || (r.reaction.documentId ? '⭐' : ''))) || '';
    if (emoji && r.count) {
      out.push({ emoji, count: Number(r.count), chosen: Boolean(r.chosenOrder != null) });
    }
  }
  return out;
}

function formatPreviewText(msg, entity) {
  if (!msg) return '';
  const text = String(msg.message || '').trim();
  if (text) return text.replace(/\s+/g, ' ').slice(0, 120);
  const media = extractMediaInfo(msg, entity);
  if (media) {
    const map = {
      photo: '📷 Photo',
      video: '🎬 Video',
      video_note: '🎥 Video message',
      voice: '🎤 Voice message',
      audio: '🎵 Audio',
      sticker: '😊 Sticker',
      gif: '🎞️ GIF',
      file: `📎 ${media.fileName || 'File'}`,
      webpage: `🔗 ${media.title || 'Link'}`
    };
    return map[media.kind] || '📎 Media';
  }
  if (msg.action) return 'Service message';
  return '';
}

function serializeMessage(msg, chatEntity, meId) {
  if (!msg) return null;
  const senderId = msg.senderId != null ? String(msg.senderId) : '';
  const out = Boolean(msg.out || (meId && senderId && senderId === String(meId) && !(chatEntity && chatEntity.broadcast)));
  const ts = Number(msg.date || 0) * 1000;
  return {
    id: Number(msg.id),
    text: String(msg.message || ''),
    out,
    date: ts,
    senderName: getSenderName(msg, chatEntity),
    views: msg.views != null ? Number(msg.views) : null,
    protected: isMessageProtected(msg, chatEntity),
    media: extractMediaInfo(msg, chatEntity),
    reactions: extractReactions(msg)
  };
}

function canPostToEntity(entity) {
  if (!entity) return true;
  if (entity.className === 'Channel') {
    if (entity.left || entity.kicked) return false;
    if (entity.broadcast) {
      return Boolean(entity.creator || (entity.adminRights && entity.adminRights.postMessages));
    }
    if (entity.bannedRights && entity.bannedRights.sendMessages) return false;
  }
  if (entity.className === 'Chat') {
    if (entity.left || entity.kicked || entity.deactivated) return false;
    if (entity.defaultBannedRights && entity.defaultBannedRights.sendMessages && !entity.creator && !entity.adminRights) {
      return false;
    }
  }
  return true;
}

function createTelegramService(app, emitToRenderer) {
  let activeClient = null;
  let activeClientAccountId = '';
  let activeMe = null;

  let pendingClient = null;
  let pendingPhone = '';
  let pendingHash = '';
  let qrGen = 0;
  let qrWake = null;
  let qrHandlerAttached = false;

  let exportAbort = { aborted: false };
  const peerCache = new Map(); // chatId (marked string) -> { inputEntity, entity }

  const storePath = () => path.join(app.getPath('userData'), STORE_FILE);
  const legacyPath = () => path.join(app.getPath('userData'), LEGACY_FILE);
  const defaultDownloadDir = () => path.join(app.getPath('downloads'), 'TG-KID');

  function readStore() {
    let data = null;
    try {
      data = JSON.parse(fs.readFileSync(storePath(), 'utf8'));
    } catch {}

    if (!data || typeof data !== 'object') {
      data = {};
      // Migrate from earlier single-session file if present
      try {
        const legacy = JSON.parse(fs.readFileSync(legacyPath(), 'utf8'));
        if (legacy && typeof legacy === 'object') {
          if (legacy.apiId) data.apiId = Number(legacy.apiId);
          if (legacy.apiHash) data.apiHash = String(legacy.apiHash);
          if (legacy.session) {
            data.accounts = [{
              id: 'legacy',
              firstName: 'Saved Account',
              lastName: '',
              username: '',
              phone: '',
              displayName: 'Saved Account',
              session: String(legacy.session)
            }];
            data.activeAccountId = 'legacy';
          }
        }
      } catch {}
    }

    return {
      apiId: Number(data.apiId || process.env.TG_API_ID || 0),
      apiHash: String(data.apiHash || process.env.TG_API_HASH || '').trim(),
      ghostMode: data.ghostMode !== undefined ? Boolean(data.ghostMode) : true,
      downloadDir: typeof data.downloadDir === 'string' && data.downloadDir ? data.downloadDir : defaultDownloadDir(),
      activeAccountId: String(data.activeAccountId || ''),
      accounts: Array.isArray(data.accounts) ? data.accounts : []
    };
  }

  function writeStore(next) {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(storePath(), JSON.stringify(next, null, 2));
  }

  function hasValidCreds(s) {
    return Number.isInteger(s.apiId) && s.apiId > 0 && s.apiHash.length >= 16;
  }

  function publicAccounts(s) {
    return s.accounts.map((a) => ({
      id: a.id,
      firstName: a.firstName || '',
      lastName: a.lastName || '',
      username: a.username || '',
      phone: a.phone || '',
      displayName: a.displayName || [a.firstName, a.lastName].filter(Boolean).join(' ').trim() || a.username || (a.phone ? `+${a.phone}` : a.id)
    }));
  }

  function cancelQr() {
    qrGen++;
    if (qrWake) {
      const fn = qrWake;
      qrWake = null;
      fn();
    }
  }

  async function resetPendingClient() {
    cancelQr();
    qrHandlerAttached = false;
    pendingPhone = '';
    pendingHash = '';
    if (pendingClient) {
      try { await pendingClient.disconnect(); } catch {}
      pendingClient = null;
    }
  }

  async function resetActiveClient() {
    peerCache.clear();
    activeMe = null;
    activeClientAccountId = '';
    if (activeClient) {
      try { await activeClient.disconnect(); } catch {}
      activeClient = null;
    }
  }

  async function resetAll() {
    exportAbort.aborted = true;
    await resetPendingClient();
    await resetActiveClient();
  }

  async function ensurePendingClient() {
    const { TelegramClient, Api, StringSession } = loadTelegram();
    const s = readStore();
    if (!hasValidCreds(s)) {
      throw new Error('Telegram API credentials are not set. Enter your api_id and api_hash once to continue.');
    }
    if (!pendingClient) {
      pendingClient = new TelegramClient(new StringSession(''), s.apiId, s.apiHash, {
        connectionRetries: 5
      });
      if (typeof pendingClient.setLogLevel === 'function') pendingClient.setLogLevel('warn');
      qrHandlerAttached = false;
    }
    if (!pendingClient.connected) {
      await pendingClient.connect();
    }
    if (!qrHandlerAttached) {
      pendingClient.addEventHandler((update) => {
        if (update instanceof Api.UpdateLoginToken && qrWake) {
          const fn = qrWake;
          qrWake = null;
          fn();
        }
      });
      qrHandlerAttached = true;
    }
    return { client: pendingClient, store: s };
  }

  async function applyGhostStatus(c, ghostMode) {
    try {
      const { Api } = loadTelegram();
      await c.invoke(new Api.account.UpdateStatus({ offline: Boolean(ghostMode) }));
    } catch {}
  }

  function attachRealtimeHandlers(c) {
    const { NewMessage, utils } = loadTelegram();
    c.addEventHandler(async (event) => {
      try {
        const msg = event && event.message;
        if (!msg) return;
        let chatId = '';
        if (event.chatId != null) chatId = String(event.chatId);
        else if (msg.peerId && utils && typeof utils.getPeerId === 'function') {
          chatId = String(utils.getPeerId(msg.peerId));
        }
        if (!chatId) return;

        const cached = peerCache.get(chatId);
        const entity = (cached && cached.entity) || event.chat || null;
        if (entity && !cached) {
          peerCache.set(chatId, { inputEntity: entity, entity });
        }
        const serialized = serializeMessage(msg, entity, activeMe && activeMe.id);
        emitToRenderer('tg:new-message', {
          chatId,
          message: serialized,
          preview: formatPreviewText(msg, entity)
        });
      } catch {}
    }, new NewMessage({}));
  }

  async function ensureActiveClient() {
    const { TelegramClient, StringSession } = loadTelegram();
    const s = readStore();
    if (!hasValidCreds(s)) {
      throw new Error('Telegram API credentials are not configured.');
    }
    let acc = s.accounts.find((a) => a.id === s.activeAccountId) || s.accounts[0];
    if (!acc || !acc.session) {
      throw new Error('No active signed-in account.');
    }
    if (s.activeAccountId !== acc.id) {
      s.activeAccountId = acc.id;
      writeStore(s);
    }

    if (activeClient && activeClientAccountId === acc.id) {
      if (!activeClient.connected) await activeClient.connect();
      return { client: activeClient, account: acc, store: s };
    }

    await resetActiveClient();
    const c = new TelegramClient(new StringSession(acc.session), s.apiId, s.apiHash, {
      connectionRetries: 5
    });
    if (typeof c.setLogLevel === 'function') c.setLogLevel('warn');
    await c.connect();

    const authorized = await c.isUserAuthorized();
    if (!authorized) {
      try { await c.disconnect(); } catch {}
      // Remove expired account session
      s.accounts = s.accounts.filter((a) => a.id !== acc.id);
      s.activeAccountId = s.accounts[0] ? s.accounts[0].id : '';
      writeStore(s);
      throw new Error('Saved session expired. Please sign in again.');
    }

    const me = serializeUser(await c.getMe());
    activeClient = c;
    activeMe = me;

    // Normalize legacy or updated user metadata
    if (me && me.id) {
      const idx = s.accounts.findIndex((a) => a.id === acc.id || a.id === me.id);
      const updated = { ...me, session: c.session.save() };
      if (idx >= 0) s.accounts[idx] = updated;
      else s.accounts.push(updated);
      // Deduplicate if 'legacy' matched an existing id
      const seen = new Set();
      s.accounts = s.accounts.filter((a) => {
        if (seen.has(a.id)) return false;
        seen.add(a.id);
        return true;
      });
      s.activeAccountId = me.id;
      writeStore(s);
      activeClientAccountId = me.id;
      acc = updated;
    } else {
      activeClientAccountId = acc.id;
    }

    attachRealtimeHandlers(c);
    await applyGhostStatus(c, s.ghostMode);

    return { client: c, account: acc, store: s };
  }

  async function finalizePendingLogin(rawUser) {
    if (!pendingClient) throw new Error('Login client was closed.');
    const sessionStr = pendingClient.session.save();
    let user = serializeUser(rawUser);
    if (!user || !user.id) {
      user = serializeUser(await pendingClient.getMe());
    }
    await resetPendingClient();
    await resetActiveClient();

    const s = readStore();
    const record = { ...user, session: sessionStr };
    const idx = s.accounts.findIndex((a) => a.id === user.id);
    if (idx >= 0) s.accounts[idx] = record;
    else s.accounts.push(record);
    s.activeAccountId = user.id;
    writeStore(s);

    await ensureActiveClient();
    return {
      user,
      accounts: publicAccounts(s),
      activeAccountId: s.activeAccountId,
      ghostMode: s.ghostMode,
      downloadDir: s.downloadDir
    };
  }

  function waitForWakeOrTimeout(ms) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (woken) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        if (qrWake === onWake) qrWake = null;
        resolve(woken);
      };
      const onWake = () => finish(true);
      qrWake = onWake;
      const t = setTimeout(() => finish(false), ms);
    });
  }

  // ---------- Auth & Multi-Account ----------
  async function status() {
    const s = readStore();
    if (!hasValidCreds(s)) {
      return {
        needsConfig: true,
        authorized: false,
        apiId: s.apiId || '',
        accounts: [],
        ghostMode: s.ghostMode,
        downloadDir: s.downloadDir
      };
    }
    if (!s.accounts.length) {
      return {
        needsConfig: false,
        authorized: false,
        apiId: s.apiId,
        accounts: [],
        ghostMode: s.ghostMode,
        downloadDir: s.downloadDir
      };
    }
    try {
      const { store: latest } = await ensureActiveClient();
      return {
        needsConfig: false,
        authorized: true,
        apiId: latest.apiId,
        user: activeMe,
        accounts: publicAccounts(latest),
        activeAccountId: latest.activeAccountId,
        ghostMode: latest.ghostMode,
        downloadDir: latest.downloadDir
      };
    } catch (err) {
      const after = readStore();
      // If another saved account still exists, try falling back once
      if (after.accounts.length > 0) {
        try {
          const { store: latest } = await ensureActiveClient();
          return {
            needsConfig: false,
            authorized: true,
            apiId: latest.apiId,
            user: activeMe,
            accounts: publicAccounts(latest),
            activeAccountId: latest.activeAccountId,
            ghostMode: latest.ghostMode,
            downloadDir: latest.downloadDir
          };
        } catch {}
      }
      return {
        needsConfig: false,
        authorized: false,
        apiId: after.apiId,
        accounts: publicAccounts(after),
        ghostMode: after.ghostMode,
        downloadDir: after.downloadDir,
        error: humanError(err)
      };
    }
  }

  async function saveConfig({ apiId, apiHash }) {
    const id = Number(String(apiId || '').trim());
    const hash = String(apiHash || '').trim();
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, error: 'api_id must be a positive number.' };
    }
    if (hash.length < 16) {
      return { ok: false, error: 'api_hash looks too short. Copy it exactly from my.telegram.org.' };
    }
    const s = readStore();
    const changed = s.apiId !== id || s.apiHash !== hash;
    if (changed) {
      await resetAll();
    }
    s.apiId = id;
    s.apiHash = hash;
    writeStore(s);
    return { ok: true, apiId: id };
  }

  async function handlePasswordNeeded(onEvent) {
    try {
      const { Api } = loadTelegram();
      const { client: c } = await ensurePendingClient();
      const pwd = await c.invoke(new Api.account.GetPassword());
      onEvent({ type: 'password', hint: (pwd && pwd.hint) || '' });
    } catch (err) {
      onEvent({ type: 'password', hint: '', error: humanError(err) });
    }
  }

  async function startQr(onEvent) {
    await resetPendingClient();
    const myGen = qrGen;
    const isStale = () => myGen !== qrGen;

    let Api;
    try {
      ({ Api } = loadTelegram());
    } catch (err) {
      onEvent({ type: 'error', message: err.message });
      return { ok: false, error: err.message };
    }

    onEvent({ type: 'status', message: 'Connecting to Telegram...' });

    let c, s;
    try {
      ({ client: c, store: s } = await ensurePendingClient());
    } catch (err) {
      if (!isStale()) onEvent({ type: 'error', message: humanError(err) });
      return { ok: false, error: humanError(err) };
    }

    (async () => {
      while (!isStale()) {
        try {
          const exceptIds = s.accounts
            .map((a) => Number(a.id))
            .filter((n) => Number.isSafeInteger(n) && n > 0);

          let result = await c.invoke(new Api.auth.ExportLoginToken({
            apiId: s.apiId,
            apiHash: s.apiHash,
            exceptIds
          }));
          if (isStale()) return;

          if (result instanceof Api.auth.LoginTokenMigrateTo) {
            await c._switchDC(result.dcId);
            if (isStale()) return;
            result = await c.invoke(new Api.auth.ImportLoginToken({ token: result.token }));
            if (isStale()) return;
          }

          if (result instanceof Api.auth.LoginTokenSuccess) {
            if (result.authorization instanceof Api.auth.Authorization) {
              const payload = await finalizePendingLogin(result.authorization.user);
              onEvent({ type: 'success', ...payload });
            } else {
              onEvent({ type: 'error', message: 'This account is not registered on Telegram yet. Sign up in the official app first.' });
            }
            return;
          }

          if (result instanceof Api.auth.LoginToken) {
            const b64 = Buffer.from(result.token).toString('base64url');
            const dataUrl = await QRCode.toDataURL(`tg://login?token=${b64}`, {
              margin: 1,
              width: 220,
              errorCorrectionLevel: 'H'
            });
            if (isStale()) return;
            onEvent({ type: 'qr', dataUrl, expires: result.expires });

            const waitMs = Math.min(25000, Math.max(2000, (result.expires * 1000) - Date.now() - 1000));
            await waitForWakeOrTimeout(waitMs);
            continue;
          }

          onEvent({ type: 'error', message: `Unexpected QR response: ${result && result.className}` });
          return;
        } catch (err) {
          if (isStale()) return;
          const code = getErrCode(err);
          if (code.includes('SESSION_PASSWORD_NEEDED')) {
            await handlePasswordNeeded(onEvent);
            return;
          }
          if (code.includes('AUTH_TOKEN_EXPIRED')) continue;
          onEvent({ type: 'error', message: humanError(err) });
          return;
        }
      }
    })();

    return { ok: true };
  }

  async function sendCode(phone) {
    cancelQr();
    try {
      const { Api } = loadTelegram();
      const normalized = String(phone || '').replace(/[^\d+]/g, '');
      if (normalized.replace(/\D/g, '').length < 6) {
        return { ok: false, error: 'Enter a valid phone number with country code (e.g. +85512345678).' };
      }
      const { client: c, store: s } = await ensurePendingClient();
      const res = await c.invoke(new Api.auth.SendCode({
        phoneNumber: normalized,
        apiId: s.apiId,
        apiHash: s.apiHash,
        settings: new Api.CodeSettings({
          allowFlashcall: false,
          currentNumber: true,
          allowAppHash: true
        })
      }));
      pendingPhone = normalized;
      pendingHash = res.phoneCodeHash;
      return {
        ok: true,
        phone: pendingPhone,
        delivery: describeDelivery(res.type),
        length: (res.type && res.type.length) || 5
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function resendCode() {
    try {
      if (!pendingPhone || !pendingHash) {
        return { ok: false, error: 'No pending verification code. Enter your phone number again.' };
      }
      const { Api } = loadTelegram();
      const { client: c } = await ensurePendingClient();
      const res = await c.invoke(new Api.auth.ResendCode({
        phoneNumber: pendingPhone,
        phoneCodeHash: pendingHash
      }));
      pendingHash = res.phoneCodeHash;
      return {
        ok: true,
        delivery: describeDelivery(res.type),
        length: (res.type && res.type.length) || 5
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function signIn(code) {
    try {
      if (!pendingPhone || !pendingHash) {
        return { status: 'error', error: 'Session expired. Please enter your phone number again.' };
      }
      const clean = String(code || '').replace(/\D/g, '');
      if (!clean) return { status: 'error', error: 'Please enter the verification code.' };
      const { Api } = loadTelegram();
      const { client: c } = await ensurePendingClient();
      const res = await c.invoke(new Api.auth.SignIn({
        phoneNumber: pendingPhone,
        phoneCodeHash: pendingHash,
        phoneCode: clean
      }));
      if (res instanceof Api.auth.AuthorizationSignUpRequired) {
        return { status: 'error', error: 'This number is not registered on Telegram yet. Sign up in the official app first.' };
      }
      const payload = await finalizePendingLogin(res.user);
      return { status: 'ok', ...payload };
    } catch (err) {
      if (getErrCode(err).includes('SESSION_PASSWORD_NEEDED')) {
        try {
          const { Api } = loadTelegram();
          const { client: c } = await ensurePendingClient();
          const pwd = await c.invoke(new Api.account.GetPassword());
          return { status: 'password', hint: (pwd && pwd.hint) || '' };
        } catch {
          return { status: 'password', hint: '' };
        }
      }
      return { status: 'error', error: humanError(err) };
    }
  }

  async function checkPassword(password) {
    try {
      if (!password) return { status: 'error', error: 'Please enter your 2FA password.' };
      const { Api, computeCheck } = loadTelegram();
      const { client: c } = await ensurePendingClient();
      const pwd = await c.invoke(new Api.account.GetPassword());
      const srp = await computeCheck(pwd, password);
      const res = await c.invoke(new Api.auth.CheckPassword({ password: srp }));
      const payload = await finalizePendingLogin(res.user);
      return { status: 'ok', ...payload };
    } catch (err) {
      return { status: 'error', error: humanError(err) };
    }
  }

  async function switchAccount(accountId) {
    await resetPendingClient();
    const s = readStore();
    const target = s.accounts.find((a) => a.id === String(accountId));
    if (!target) return { ok: false, error: 'Account not found.' };
    if (s.activeAccountId !== target.id) {
      s.activeAccountId = target.id;
      writeStore(s);
    }
    try {
      await ensureActiveClient();
      const latest = readStore();
      return {
        ok: true,
        user: activeMe,
        accounts: publicAccounts(latest),
        activeAccountId: latest.activeAccountId,
        ghostMode: latest.ghostMode,
        downloadDir: latest.downloadDir
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function logoutAccount(accountId) {
    await resetPendingClient();
    const s = readStore();
    const targetId = String(accountId || s.activeAccountId || '');
    if (activeClient && activeClientAccountId === targetId) {
      try {
        const { Api } = loadTelegram();
        if (activeClient.connected) await activeClient.invoke(new Api.auth.LogOut());
      } catch {}
      await resetActiveClient();
    }
    s.accounts = s.accounts.filter((a) => a.id !== targetId);
    s.activeAccountId = s.accounts[0] ? s.accounts[0].id : '';
    writeStore(s);

    if (s.activeAccountId) {
      const switched = await switchAccount(s.activeAccountId);
      if (switched.ok) return { ok: true, hasRemaining: true, ...switched };
    }
    return {
      ok: true,
      hasRemaining: false,
      accounts: publicAccounts(readStore())
    };
  }

  // ---------- Settings & Ghost Mode ----------
  async function setGhostMode(enabled) {
    const s = readStore();
    s.ghostMode = Boolean(enabled);
    writeStore(s);
    if (activeClient && activeClient.connected) {
      await applyGhostStatus(activeClient, s.ghostMode);
    }
    return { ok: true, ghostMode: s.ghostMode };
  }

  function setDownloadDir(dirPath) {
    const s = readStore();
    s.downloadDir = dirPath;
    writeStore(s);
    return { ok: true, downloadDir: s.downloadDir };
  }

  function ensureDownloadDir(subFolder = '') {
    const s = readStore();
    let base = s.downloadDir || defaultDownloadDir();
    try {
      fs.mkdirSync(base, { recursive: true });
    } catch {
      base = defaultDownloadDir();
      fs.mkdirSync(base, { recursive: true });
    }
    if (!subFolder) return base;
    const sub = path.join(base, sanitizeFilename(subFolder, 'chat'));
    fs.mkdirSync(sub, { recursive: true });
    return sub;
  }

  // ---------- Chats, Messages & Ghost Read ----------
  async function resolvePeer(c, chatId) {
    const key = String(chatId);
    let cached = peerCache.get(key);
    if (!cached) {
      await getDialogs();
      cached = peerCache.get(key);
    }
    if (cached) return cached;
    const entity = await c.getEntity(key);
    const entry = { inputEntity: entity, entity };
    peerCache.set(key, entry);
    return entry;
  }

  async function getDialogs() {
    try {
      const { client: c } = await ensureActiveClient();
      const dialogs = await c.getDialogs({ limit: 150 });
      peerCache.clear();
      const meId = activeMe ? String(activeMe.id) : '';

      const items = dialogs.map((d) => {
        const id = String(d.id);
        const entity = d.entity || null;
        peerCache.set(id, { inputEntity: d.inputEntity || entity || id, entity });

        const saved = Boolean(meId && id === meId);
        let kind = 'user';
        if (saved) kind = 'saved';
        else if (d.isChannel && entity && entity.broadcast) kind = 'channel';
        else if (d.isGroup || (entity && entity.megagroup)) kind = 'group';

        const lastMsg = d.message || null;
        const ts = lastMsg && lastMsg.date ? Number(lastMsg.date) * 1000 : 0;
        const name = saved ? 'Saved Messages' : (d.title || d.name || 'Unknown');
        const participantsCount = entity && entity.participantsCount ? Number(entity.participantsCount) : null;
        const username = entity && entity.username ? String(entity.username) : '';

        return {
          id,
          name,
          kind,
          saved,
          username,
          participantsCount,
          unread: Number(d.unreadCount || 0),
          protected: isEntityProtected(entity),
          canSend: saved ? true : canPostToEntity(entity),
          lastText: formatPreviewText(lastMsg, entity),
          lastOut: Boolean(lastMsg && lastMsg.out),
          lastDate: ts
        };
      });

      return { ok: true, chats: items };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function getMessages(chatId, opts = {}) {
    try {
      const { client: c, store: s } = await ensureActiveClient();
      const { inputEntity, entity } = await resolvePeer(c, chatId);
      const limit = Math.min(100, Math.max(1, Number(opts.limit) || 50));
      const query = { limit };
      if (opts.offsetId) query.offsetId = Number(opts.offsetId);

      // getMessages fetches history WITHOUT sending readHistory!
      const raw = await c.getMessages(inputEntity, query);

      // Only mark as read when Ghost Mode is explicitly OFF
      if (!s.ghostMode && !opts.offsetId) {
        try { await c.markAsRead(inputEntity); } catch {}
      }

      const meId = activeMe ? activeMe.id : '';
      const messages = [];
      for (let i = raw.length - 1; i >= 0; i--) {
        const m = raw[i];
        if (!m || m.className === 'MessageEmpty') continue;
        if (m.className === 'MessageService') continue;
        messages.push(serializeMessage(m, entity, meId));
      }

      return {
        ok: true,
        messages,
        hasMore: raw.length >= limit,
        oldestId: raw.length ? Number(raw[raw.length - 1].id) : 0,
        markedRead: !s.ghostMode && !opts.offsetId,
        protected: isEntityProtected(entity)
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function markChatRead(chatId) {
    try {
      const { client: c } = await ensureActiveClient();
      const { inputEntity } = await resolvePeer(c, chatId);
      await c.markAsRead(inputEntity);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function sendMessage(chatId, text) {
    try {
      const clean = String(text || '').trim();
      if (!clean) return { ok: false, error: 'Message is empty.' };
      const { client: c, store: s } = await ensureActiveClient();
      const { inputEntity, entity } = await resolvePeer(c, chatId);
      const sent = await c.sendMessage(inputEntity, { message: clean });
      if (s.ghostMode) await applyGhostStatus(c, true);
      return {
        ok: true,
        message: serializeMessage(sent, entity, activeMe && activeMe.id)
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function sendFile(chatId, filePath, caption = '') {
    try {
      if (!filePath || !fs.existsSync(filePath)) return { ok: false, error: 'Selected file not found.' };
      const { client: c, store: s } = await ensureActiveClient();
      const { inputEntity, entity } = await resolvePeer(c, chatId);
      const sent = await c.sendFile(inputEntity, {
        file: filePath,
        caption: String(caption || '')
      });
      if (s.ghostMode) await applyGhostStatus(c, true);
      return {
        ok: true,
        message: serializeMessage(sent, entity, activeMe && activeMe.id)
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  async function openPeerByQuery(target) {
    try {
      const q = String(target || '').trim();
      if (!q) return { ok: false, error: 'Enter a @username or +phone number.' };
      const { client: c } = await ensureActiveClient();
      const { utils } = loadTelegram();
      const entity = await c.getEntity(q);
      const id = String(utils.getPeerId(entity));
      peerCache.set(id, { inputEntity: entity, entity });

      let kind = 'user';
      if (entity.className === 'Channel') kind = entity.broadcast ? 'channel' : 'group';
      else if (entity.className === 'Chat') kind = 'group';

      const name = entity.title || [entity.firstName, entity.lastName].filter(Boolean).join(' ').trim() || entity.username || q;
      return {
        ok: true,
        chat: {
          id,
          name,
          kind,
          saved: Boolean(activeMe && id === String(activeMe.id)),
          username: entity.username || '',
          participantsCount: entity.participantsCount ? Number(entity.participantsCount) : null,
          unread: 0,
          protected: isEntityProtected(entity),
          canSend: canPostToEntity(entity),
          lastText: '',
          lastOut: false,
          lastDate: Date.now()
        }
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  // ---------- Media Download & Chat/Group/Channel Export ----------
  async function downloadMessageMedia(chatId, messageId) {
    try {
      const { client: c } = await ensureActiveClient();
      const { inputEntity, entity } = await resolvePeer(c, chatId);

      if (isEntityProtected(entity)) {
        return {
          ok: false,
          error: 'Saving content is disabled by this group/channel owner (protected content).'
        };
      }

      const list = await c.getMessages(inputEntity, { ids: [Number(messageId)] });
      const msg = list && list[0];
      if (!msg || !msg.media) return { ok: false, error: 'Media not found on this message.' };

      if (isMessageProtected(msg, entity)) {
        return {
          ok: false,
          error: 'Saving content is disabled for this protected message.'
        };
      }

      const info = extractMediaInfo(msg, entity);
      if (!info || !info.downloadable) {
        return { ok: false, error: 'This message does not contain a downloadable file.' };
      }

      const chatTitle = (entity && (entity.title || [entity.firstName, entity.lastName].filter(Boolean).join(' '))) || String(chatId);
      const targetDir = ensureDownloadDir(chatTitle);
      const destPath = getUniquePath(targetDir, info.fileName);

      await c.downloadMedia(msg, {
        outputFile: destPath,
        progressCallback: (downloaded, total) => {
          const rec = Number(downloaded || 0);
          const tot = Number(total || info.size || 0);
          const pct = tot > 0 ? Math.min(100, Math.floor((rec / tot) * 100)) : 0;
          emitToRenderer('tg:download-progress', {
            chatId: String(chatId),
            messageId: Number(messageId),
            percent: pct
          });
        }
      });

      let previewDataUrl = '';
      if (info.kind === 'photo' && info.size < 5 * 1024 * 1024) {
        try {
          const b64 = fs.readFileSync(destPath).toString('base64');
          previewDataUrl = `data:${info.mimeType || 'image/jpeg'};base64,${b64}`;
        } catch {}
      }

      return { ok: true, filePath: destPath, previewDataUrl };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  function cancelExport() {
    exportAbort.aborted = true;
    return { ok: true };
  }

  async function exportChat({ chatId, limit = 200, includeMedia = true }) {
    exportAbort = { aborted: false };
    const token = exportAbort;

    try {
      const { client: c } = await ensureActiveClient();
      const { inputEntity, entity } = await resolvePeer(c, chatId);

      if (isEntityProtected(entity)) {
        return {
          ok: false,
          error: 'This group or channel has "Restrict saving content" enabled by its owner. Exporting is not allowed.'
        };
      }

      const maxMessages = Number(limit) > 0 ? Number(limit) : Infinity;
      const chatTitle = (entity && (entity.title || [entity.firstName, entity.lastName].filter(Boolean).join(' '))) || `chat_${chatId}`;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const exportDir = ensureDownloadDir(`${chatTitle}_${stamp}`);
      const mediaDir = path.join(exportDir, 'media');
      if (includeMedia) fs.mkdirSync(mediaDir, { recursive: true });

      const exported = [];
      let skippedProtected = 0;
      let mediaSaved = 0;
      let offsetId = 0;
      let fetchedTotal = 0;

      emitToRenderer('tg:export-progress', {
        phase: 'fetching',
        fetched: 0,
        mediaSaved: 0,
        message: 'Fetching message history (without marking as read)...'
      });

      while (!token.aborted && fetchedTotal < maxMessages) {
        const batchSize = Math.min(100, Number.isFinite(maxMessages) ? maxMessages - fetchedTotal : 100);
        let batch;
        try {
          batch = await c.getMessages(inputEntity, {
            limit: batchSize,
            ...(offsetId ? { offsetId } : {})
          });
        } catch (err) {
          if (err && err.seconds && err.seconds <= 30) {
            emitToRenderer('tg:export-progress', {
              phase: 'waiting',
              fetched: fetchedTotal,
              mediaSaved,
              message: `Rate limited by Telegram, waiting ${err.seconds}s...`
            });
            await sleep(err.seconds * 1000);
            continue;
          }
          throw err;
        }

        if (!batch || batch.length === 0) break;

        for (const msg of batch) {
          if (token.aborted) break;
          fetchedTotal++;
          offsetId = Number(msg.id);

          if (!msg || msg.className === 'MessageEmpty' || msg.className === 'MessageService') continue;

          if (isMessageProtected(msg, entity)) {
            skippedProtected++;
            continue;
          }

          const info = extractMediaInfo(msg, entity);
          let relativeMediaPath = '';

          if (includeMedia && info && info.downloadable) {
            emitToRenderer('tg:export-progress', {
              phase: 'media',
              fetched: fetchedTotal,
              mediaSaved,
              message: `Downloading ${info.fileName} (msg #${msg.id})...`
            });

            const dest = getUniquePath(mediaDir, `${msg.id}_${info.fileName}`);
            try {
              await c.downloadMedia(msg, { outputFile: dest });
              relativeMediaPath = `media/${path.basename(dest)}`;
              mediaSaved++;
              await sleep(120);
            } catch (err) {
              if (err && err.seconds && err.seconds <= 30) {
                emitToRenderer('tg:export-progress', {
                  phase: 'waiting',
                  fetched: fetchedTotal,
                  mediaSaved,
                  message: `Rate limited, waiting ${err.seconds}s...`
                });
                await sleep(err.seconds * 1000);
                try {
                  await c.downloadMedia(msg, { outputFile: dest });
                  relativeMediaPath = `media/${path.basename(dest)}`;
                  mediaSaved++;
                } catch {}
              }
            }
          }

          exported.push({
            id: Number(msg.id),
            date: new Date(Number(msg.date || 0) * 1000).toISOString(),
            sender: getSenderName(msg, entity) || (msg.out ? 'Me' : ''),
            out: Boolean(msg.out),
            text: String(msg.message || ''),
            mediaType: info ? info.kind : null,
            mediaFile: relativeMediaPath || null
          });
        }

        emitToRenderer('tg:export-progress', {
          phase: 'fetching',
          fetched: fetchedTotal,
          mediaSaved,
          message: `Processed ${fetchedTotal} messages (${mediaSaved} files saved)...`
        });

        if (batch.length < batchSize) break;
      }

      if (token.aborted) {
        return { ok: false, canceled: true, error: 'Export canceled.', exportDir };
      }

      // Chronological order (oldest -> newest)
      exported.reverse();

      fs.writeFileSync(
        path.join(exportDir, 'messages.json'),
        JSON.stringify({ chatId: String(chatId), chatTitle, exportedAt: new Date().toISOString(), count: exported.length, skippedProtected, messages: exported }, null, 2)
      );

      const rowsHtml = exported.map((m) => {
        let mediaHtml = '';
        if (m.mediaFile) {
          const safeHref = encodeURI(m.mediaFile);
          if (m.mediaType === 'photo') {
            mediaHtml = `<div class="media"><a href="${safeHref}" target="_blank"><img src="${safeHref}" alt="photo"></a></div>`;
          } else if (m.mediaType === 'video' || m.mediaType === 'video_note') {
            mediaHtml = `<div class="media"><video controls src="${safeHref}"></video></div>`;
          } else if (m.mediaType === 'audio' || m.mediaType === 'voice') {
            mediaHtml = `<div class="media"><audio controls src="${safeHref}"></audio></div>`;
          } else {
            mediaHtml = `<div class="media"><a href="${safeHref}" target="_blank">📎 ${escapeHtml(path.basename(m.mediaFile))}</a></div>`;
          }
        }
        return `<div class="msg ${m.out ? 'out' : 'in'}">
          <div class="meta"><b>${escapeHtml(m.sender || 'User')}</b> <span>#${m.id} &middot; ${escapeHtml(new Date(m.date).toLocaleString())}</span></div>
          ${mediaHtml}
          ${m.text ? `<div class="txt">${escapeHtml(m.text)}</div>` : ''}
        </div>`;
      }).join('\n');

      const htmlDoc = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(chatTitle)} - Export</title>
<style>
  body{font:15px/1.45 -apple-system,"Segoe UI",Roboto,sans-serif;background:#0e1621;color:#f5f5f5;margin:0;padding:24px}
  .wrap{max-width:780px;margin:0 auto}
  h1{font-size:22px;margin:0 0 4px}
  .sub{color:#7f91a4;font-size:13px;margin-bottom:20px}
  .msg{background:#182533;border-radius:12px;padding:10px 14px;margin-bottom:10px}
  .msg.out{background:#2b5278}
  .meta{font-size:12px;color:#8ab4e0;margin-bottom:6px;display:flex;justify-content:space-between;gap:12px}
  .txt{white-space:pre-wrap;word-break:break-word}
  .media{margin:6px 0}
  .media img,.media video{max-width:100%;max-height:420px;border-radius:8px}
  .media a{color:#6ab3f3;text-decoration:none}
</style></head><body><div class="wrap">
  <h1>${escapeHtml(chatTitle)}</h1>
  <div class="sub">${exported.length} messages exported &middot; ${mediaSaved} media files${skippedProtected ? ` &middot; ${skippedProtected} protected messages skipped` : ''}</div>
  ${rowsHtml}
</div></body></html>`;

      fs.writeFileSync(path.join(exportDir, 'messages.html'), htmlDoc);

      return {
        ok: true,
        exportDir,
        messagesCount: exported.length,
        mediaCount: mediaSaved,
        skippedProtected
      };
    } catch (err) {
      return { ok: false, error: humanError(err) };
    }
  }

  return {
    status,
    saveConfig,
    startQr,
    cancelQr,
    resetPendingClient,
    sendCode,
    resendCode,
    signIn,
    checkPassword,
    switchAccount,
    logoutAccount,
    setGhostMode,
    setDownloadDir,
    ensureDownloadDir,
    getDialogs,
    getMessages,
    markChatRead,
    sendMessage,
    sendFile,
    openPeerByQuery,
    downloadMessageMedia,
    exportChat,
    cancelExport,
    resetAll
  };
}

module.exports = { createTelegramService };
