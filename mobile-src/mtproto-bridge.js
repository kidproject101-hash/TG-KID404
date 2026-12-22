/* global __TGKID_BUILD_API_ID__, __TGKID_BUILD_API_HASH__ */
const { Buffer } = require('buffer');

if (typeof globalThis.Buffer === 'undefined') globalThis.Buffer = Buffer;
if (typeof globalThis.process === 'undefined') {
  globalThis.process = {
    env: {},
    platform: 'browser',
    version: 'v20.0.0',
    nextTick: (fn, ...args) => Promise.resolve().then(() => fn(...args)),
    cwd: () => '/'
  };
}
if (typeof globalThis.global === 'undefined') globalThis.global = globalThis;

if (typeof window !== 'undefined' && !window.tg) {
  try {
  const bigInt = require('big-integer');
  const QRCode = require('qrcode');
  const { TelegramClient, Api, sessions, password: tgPassword, utils: tgUtils } = require('telegram');
  const { NewMessage } = require('telegram/events');
  const { EditedMessage } = require('telegram/events/EditedMessage');
  const { DeletedMessage } = require('telegram/events/DeletedMessage');
  const { CustomFile } = require('telegram/client/uploads');

  const { StringSession } = sessions;

  const STORE_KEY = 'tgkid_mobile_mtproto_v1';
  const HISTORY_KEY = 'tgkid_mobile_history_v1';
  const SETTINGS_KEY = 'tgkid_mobile_settings_v1';

  const readJson = (k, fallback) => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const writeJson = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  };

  function getBuildCreds() {
    const id = typeof __TGKID_BUILD_API_ID__ !== 'undefined' ? Number(__TGKID_BUILD_API_ID__ || 0) : 0;
    const hash = typeof __TGKID_BUILD_API_HASH__ !== 'undefined' ? String(__TGKID_BUILD_API_HASH__ || '').trim() : '';
    return { apiId: id > 0 ? id : 0, apiHash: hash };
  }

  function humanAuthError(err) {
    const code = String((err && (err.errorMessage || err.message)) || err || '');
    if (code.includes('API_ID_INVALID') || code.includes('API_ID_PUBLISHED_FLOOD')) {
      return 'Invalid Telegram API ID or API Hash.';
    }
    if (code.includes('PHONE_NUMBER_INVALID')) return 'Invalid phone number. Check country code and digits.';
    if (code.includes('PHONE_NUMBER_BANNED')) return 'This phone number is banned on Telegram.';
    if (code.includes('PHONE_NUMBER_FLOOD')) return 'Too many attempts. Please try again later.';
    if (code.includes('PHONE_CODE_INVALID')) return 'Incorrect verification code. Please try again.';
    if (code.includes('PHONE_CODE_EXPIRED')) return 'Verification code expired. Tap Resend.';
    if (code.includes('PASSWORD_HASH_INVALID')) return 'Incorrect 2FA password. Please try again.';
    if (code.includes('PREMIUM_ACCOUNT_REQUIRED')) return 'Telegram Premium is required for this feature.';
    if (code.includes('FLOOD')) {
      const secs = err && err.seconds;
      return secs ? `Too many attempts. Please wait ${secs} seconds.` : 'Rate limited by Telegram. Please wait.';
    }
    return code || 'Unexpected Telegram error.';
  }

  function bufToDataUrl(buf, mime = 'image/jpeg') {
    const bytes = buf instanceof Uint8Array ? buf : Buffer.from(buf);
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return `data:${mime};base64,${btoa(bin)}`;
  }

  function pickFile(accept, multiple = false) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      if (accept) inp.accept = accept;
      if (multiple) inp.multiple = true;
      inp.onchange = () => resolve(inp.files ? Array.from(inp.files) : []);
      inp.oncancel = () => resolve([]);
      inp.click();
    });
  }

  const listeners = new Map();
  const emit = (channel, payload) => {
    const arr = listeners.get(channel);
    if (!arr) return;
    for (const cb of arr) {
      try { cb(payload); } catch {}
    }
  };

  class MobileTelegramService {
    constructor() {
      const saved = readJson(STORE_KEY, {});
      const built = getBuildCreds();
      this.apiId = Number(built.apiId || saved.apiId || 0);
      this.apiHash = String(built.apiHash || saved.apiHash || '').trim();
      this.sessionStr = String(saved.sessionStr || '');
      this.accounts = Array.isArray(saved.accounts) ? saved.accounts.filter((a) => a && a.sessionStr) : [];
      this.activeAccountId = String(saved.activeAccountId || '');
      this.ghostMode = saved.ghostMode !== undefined ? Boolean(saved.ghostMode) : true;
      this.blockedCount = 0;

      this.client = null;
      this.me = null;
      this.connected = false;
      this.authorized = false;
      this._qrAbort = null;
      this._qrPasswordResolver = null;
      this._pendingPhoneAuth = null;
      this._handlersAttached = false;

      this.peerEntityCache = new Map();
      this.dialogMetaCache = new Map();
      this.avatarCache = new Map();
      this.thumbCache = new Map();
      this.mediaCache = new Map();
      this.emojiCache = new Map();
      this.msgSnapshots = new Map();
      this.msgObjectCache = new Map();
      this.msgIdToPeer = new Map();
      this._folderInputPeers = new Map();
      this._folderCacheAt = 0;
      this._pendingFiles = new Map();
    }

    _saveStore() {
      writeJson(STORE_KEY, {
        apiId: this.apiId,
        apiHash: this.apiHash,
        sessionStr: this.sessionStr,
        activeAccountId: this.activeAccountId,
        accounts: this.accounts,
        ghostMode: this.ghostMode
      });
    }

    setApiCredentials({ apiId, apiHash }) {
      const idNum = Number(String(apiId || '').trim());
      const hashStr = String(apiHash || '').trim();
      if (!Number.isInteger(idNum) || idNum <= 0 || hashStr.length < 16) {
        return { ok: false, error: 'Enter a valid Telegram API ID and API Hash from my.telegram.org.' };
      }
      this.apiId = idNum;
      this.apiHash = hashStr;
      this._saveStore();
      return { ok: true, state: this.getAuthState() };
    }

    _extractEmojiStatusId(ent) {
      const st = ent && ent.emojiStatus;
      if (!st || st instanceof Api.EmojiStatusEmpty || st.className === 'EmojiStatusEmpty') return '';
      return st.documentId != null ? String(st.documentId) : '';
    }

    _serializeUser(u) {
      if (!u) return null;
      const id = String(u.id || '');
      const name = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.title || (u.username ? `@${u.username}` : 'User');
      return {
        id,
        name,
        username: u.username ? `@${u.username}` : '',
        phone: u.phone ? `+${u.phone}` : '',
        premium: Boolean(u.premium),
        verified: Boolean(u.verified),
        scam: Boolean(u.scam),
        fake: Boolean(u.fake),
        dcId: u.photo && u.photo.dcId ? Number(u.photo.dcId) : 0,
        emojiStatusId: this._extractEmojiStatusId(u),
        avatarUrl: this.avatarCache.get(id) || ''
      };
    }

    getAuthState() {
      return {
        isMobileBridge: true,
        hasApiCredentials: Boolean(this.apiId && this.apiHash),
        hasSession: Boolean(this.sessionStr),
        connected: this.connected,
        authorized: this.authorized,
        me: this.me ? this._serializeUser(this.me) : null,
        accounts: this.accounts.map((a) => ({
          id: String(a.id),
          name: String(a.name || 'Account'),
          username: String(a.username || ''),
          phone: String(a.phone || ''),
          avatarUrl: this.avatarCache.get(String(a.id)) || ''
        })),
        activeAccountId: this.activeAccountId,
        ghostMode: this.ghostMode,
        blockedCount: this.blockedCount
      };
    }

    setGhostMode(enabled) {
      this.ghostMode = Boolean(enabled);
      this._saveStore();
      emit('tgkid:ghost-state', { ghostMode: this.ghostMode, blockedCount: this.blockedCount });
      return { ok: true, ghostMode: this.ghostMode, blockedCount: this.blockedCount };
    }

    async _ensureClient() {
      if (!this.apiId || !this.apiHash) {
        throw new Error('Missing Telegram API ID / API Hash. Tap "Configure API" or add TG_API_ID & TG_API_HASH to GitHub Secrets and rebuild.');
      }
      if (!this.client) {
        this.client = new TelegramClient(
          new StringSession(this.sessionStr || ''),
          this.apiId,
          this.apiHash,
          {
            connectionRetries: 5,
            useWSS: true,
            deviceModel: 'TG-KID Mobile',
            systemVersion: navigator.platform || 'Mobile',
            appVersion: '1.0.0'
          }
        );
        this._handlersAttached = false;
      }
      if (!this.client.connected) {
        await this.client.connect();
        this.connected = true;
      }
      this._attachHandlers();
      return this.client;
    }

    async _finishAuth() {
      this.authorized = true;
      this.sessionStr = this.client.session.save();
      try {
        this.me = await this.client.getMe();
        if (this.me) {
          await this._ensureAvatar(String(this.me.id), this.me);
          const info = this._serializeUser(this.me);
          const acc = { id: info.id, name: info.name, username: info.username, phone: info.phone, sessionStr: this.sessionStr };
          const idx = this.accounts.findIndex((a) => a.id === acc.id || a.sessionStr === acc.sessionStr);
          if (idx >= 0) this.accounts[idx] = acc;
          else this.accounts.push(acc);
          this.activeAccountId = acc.id;
        }
      } catch {}
      this._saveStore();
      this._attachHandlers();
    }

    cancelAuth() {
      if (this._qrAbort) {
        this._qrAbort.cancelled = true;
        this._qrAbort = null;
      }
      if (this._qrPasswordResolver) {
        this._qrPasswordResolver.reject(new Error('AUTH_CANCELLED'));
        this._qrPasswordResolver = null;
      }
      this._pendingPhoneAuth = null;
      return { ok: true };
    }

    async tryAutoConnect() {
      if (!this.apiId || !this.apiHash || !this.sessionStr) {
        return { ok: false, needAuth: true, state: this.getAuthState() };
      }
      try {
        await this._ensureClient();
        if (!(await this.client.checkAuthorization())) {
          this.authorized = false;
          return { ok: false, needAuth: true, state: this.getAuthState() };
        }
        await this._finishAuth();
        return { ok: true, state: this.getAuthState() };
      } catch (err) {
        return { ok: false, needAuth: true, error: humanAuthError(err), state: this.getAuthState() };
      }
    }

    async startQrLogin() {
      this.cancelAuth();
      let client;
      try {
        client = await this._ensureClient();
      } catch (err) {
        const msg = humanAuthError(err);
        emit('tgkid:auth-error', { message: msg });
        return { ok: false, error: msg };
      }
      if (await client.checkAuthorization()) {
        await this._finishAuth();
        return { ok: true, alreadyAuthorized: true, state: this.getAuthState() };
      }
      const tokenState = { cancelled: false };
      this._qrAbort = tokenState;
      (async () => {
        try {
          const user = await client.signInUserWithQrCode(
            { apiId: this.apiId, apiHash: this.apiHash },
            {
              qrCode: async ({ token, expires }) => {
                if (tokenState.cancelled) throw new Error('AUTH_CANCELLED');
                const b64 = Buffer.from(token).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
                const dataUrl = await QRCode.toDataURL(`tg://login?token=${b64}`, {
                  margin: 2,
                  width: 220,
                  color: { dark: '#0e1621', light: '#ffffff' }
                });
                emit('tgkid:qr-code', { dataUrl, expires });
              },
              password: async (hint) => {
                if (tokenState.cancelled) throw new Error('AUTH_CANCELLED');
                emit('tgkid:auth-need-password', { hint: hint || '', mode: 'qr' });
                return new Promise((resolve, reject) => {
                  this._qrPasswordResolver = { resolve, reject };
                });
              },
              onError: async (err) => {
                if (tokenState.cancelled) return true;
                emit('tgkid:auth-error', { message: humanAuthError(err) });
                const code = String((err && (err.errorMessage || err.message)) || '');
                return code.includes('API_ID_INVALID') || code.includes('API_ID_PUBLISHED_FLOOD');
              }
            }
          );
          if (tokenState.cancelled) return;
          this.me = user;
          await this._finishAuth();
          emit('tgkid:auth-success', { state: this.getAuthState() });
        } catch (err) {
          const m = String((err && err.message) || err);
          if (!tokenState.cancelled && m !== 'AUTH_CANCELLED' && m !== 'AUTH_USER_CANCEL') {
            emit('tgkid:auth-error', { message: humanAuthError(err) });
          }
        }
      })();
      return { ok: true };
    }

    submitQrPassword(pw) {
      if (!this._qrPasswordResolver) return { ok: false, error: 'No pending 2FA request.' };
      const val = String(pw || '');
      if (!val) return { ok: false, error: 'Enter your 2FA password.' };
      const { resolve } = this._qrPasswordResolver;
      this._qrPasswordResolver = null;
      resolve(val);
      return { ok: true };
    }

    async sendPhoneCode(phoneNumber) {
      this.cancelAuth();
      let client;
      try {
        client = await this._ensureClient();
      } catch (err) {
        return { ok: false, error: humanAuthError(err) };
      }
      const clean = String(phoneNumber || '').replace(/[^\d+]/g, '');
      if (clean.replace(/\D/g, '').length < 6) return { ok: false, error: 'Enter a valid phone number.' };
      try {
        const res = await client.sendCode({ apiId: this.apiId, apiHash: this.apiHash }, clean);
        this._pendingPhoneAuth = { phoneNumber: clean, phoneCodeHash: res.phoneCodeHash, isCodeViaApp: Boolean(res.isCodeViaApp) };
        return { ok: true, phoneNumber: clean, isCodeViaApp: Boolean(res.isCodeViaApp) };
      } catch (err) {
        return { ok: false, error: humanAuthError(err) };
      }
    }

    async submitPhoneCode(code) {
      if (!this._pendingPhoneAuth || !this.client) return { ok: false, error: 'Request a code first.' };
      const clean = String(code || '').replace(/\s+/g, '');
      if (!clean) return { ok: false, error: 'Enter the verification code.' };
      try {
        const res = await this.client.invoke(new Api.auth.SignIn({
          phoneNumber: this._pendingPhoneAuth.phoneNumber,
          phoneCodeHash: this._pendingPhoneAuth.phoneCodeHash,
          phoneCode: clean
        }));
        if (res instanceof Api.auth.AuthorizationSignUpRequired) {
          return { ok: false, error: 'This phone number does not have a Telegram account.' };
        }
        this.me = res.user;
        this._pendingPhoneAuth = null;
        await this._finishAuth();
        return { ok: true, state: this.getAuthState() };
      } catch (err) {
        if (err && err.errorMessage === 'SESSION_PASSWORD_NEEDED') {
          const srp = await this.client.invoke(new Api.account.GetPassword());
          return { ok: false, needPassword: true, hint: srp.hint || '' };
        }
        return { ok: false, error: humanAuthError(err) };
      }
    }

    async submitTwoFactorPassword(pw) {
      if (!this.client) return { ok: false, error: 'Not connected.' };
      try {
        const srp = await this.client.invoke(new Api.account.GetPassword());
        const check = await tgPassword.computeCheck(srp, String(pw || ''));
        const { user } = await this.client.invoke(new Api.auth.CheckPassword({ password: check }));
        this.me = user;
        this._pendingPhoneAuth = null;
        await this._finishAuth();
        return { ok: true, state: this.getAuthState() };
      } catch (err) {
        return { ok: false, error: humanAuthError(err) };
      }
    }

    async prepareAddAccount() {
      this.cancelAuth();
      if (this.client) {
        try { await this.client.disconnect(); } catch {}
        this.client = null;
      }
      this.connected = false;
      this.authorized = false;
      this.sessionStr = '';
      this.me = null;
      return { ok: true, state: this.getAuthState() };
    }

    async switchAccount(id) {
      const target = this.accounts.find((a) => String(a.id) === String(id));
      if (!target) return { ok: false, error: 'Account not found.' };
      this.cancelAuth();
      if (this.client) {
        try { await this.client.disconnect(); } catch {}
        this.client = null;
      }
      this.connected = false;
      this.authorized = false;
      this.me = null;
      this.activeAccountId = String(target.id);
      this.sessionStr = String(target.sessionStr);
      this._saveStore();
      return this.tryAutoConnect();
    }

    async logout() {
      this.cancelAuth();
      const removed = this.activeAccountId;
      if (this.client && this.authorized) {
        try { await this.client.invoke(new Api.auth.LogOut()); } catch {}
      }
      if (this.client) {
        try { await this.client.disconnect(); } catch {}
        this.client = null;
      }
      this.connected = false;
      this.authorized = false;
      this.me = null;
      this.accounts = this.accounts.filter((a) => String(a.id) !== String(removed));
      this.activeAccountId = this.accounts[0] ? this.accounts[0].id : '';
      this.sessionStr = this.accounts[0] ? this.accounts[0].sessionStr : '';
      this._saveStore();
      return { ok: true, state: this.getAuthState() };
    }

    _entityKind(e) {
      if (!e) return 'private';
      if (e instanceof Api.Channel) return e.broadcast ? 'channel' : 'group';
      if (e instanceof Api.Chat || e instanceof Api.ChatForbidden) return 'group';
      return 'private';
    }

    _entityTitle(e) {
      if (!e) return 'Unknown';
      if (e.title) return String(e.title);
      return [e.firstName, e.lastName].filter(Boolean).join(' ').trim() || (e.username ? `@${e.username}` : `Chat ${e.id || ''}`);
    }

    _formatUserStatus(e) {
      if (!e || !(e instanceof Api.User)) return { online: false, statusText: '' };
      if (e.bot) return { online: false, statusText: 'bot' };
      const st = e.status;
      if (!st) return { online: false, statusText: 'last seen recently' };
      if (st.className === 'UserStatusOnline') return { online: true, statusText: 'online' };
      if (st.className === 'UserStatusRecently') return { online: false, statusText: 'last seen recently' };
      if (st.className === 'UserStatusLastWeek') return { online: false, statusText: 'last seen within a week' };
      if (st.className === 'UserStatusLastMonth') return { online: false, statusText: 'last seen within a month' };
      if (st.className === 'UserStatusOffline' && st.wasOnline) {
        return { online: false, statusText: `last seen ${new Date(Number(st.wasOnline) * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` };
      }
      return { online: false, statusText: 'last seen recently' };
    }

    async _resolveEntity(peerId) {
      const k = String(peerId);
      if (this.peerEntityCache.has(k)) return this.peerEntityCache.get(k);
      const ent = await this.client.getEntity(/^-?\d+$/.test(k) ? bigInt(k) : k);
      if (ent) this.peerEntityCache.set(k, ent);
      return ent;
    }

    async _ensureAvatar(peerId, entity) {
      const k = String(peerId);
      if (this.avatarCache.has(k)) return this.avatarCache.get(k);
      try {
        const ent = entity || (await this._resolveEntity(k));
        if (!ent || !ent.photo || ent.photo instanceof Api.ChatPhotoEmpty || ent.photo instanceof Api.UserProfilePhotoEmpty) return '';
        const buf = await this.client.downloadProfilePhoto(ent, { isBig: false });
        if (buf && buf.length) {
          const url = bufToDataUrl(buf, 'image/jpeg');
          this.avatarCache.set(k, url);
          return url;
        }
      } catch {}
      return '';
    }

    _decodeWaveform(buf, target = 36) {
      if (!buf || !buf.length) return [];
      const bytes = Buffer.from(buf);
      const rawCount = Math.floor((bytes.length * 8) / 5);
      if (rawCount <= 0) return [];
      const raw = [];
      for (let i = 0; i < rawCount; i++) {
        const bp = i * 5;
        const bi = Math.floor(bp / 8);
        const bo = bp % 8;
        let v = (bytes[bi] || 0) >> bo;
        if (bo > 3 && bi + 1 < bytes.length) v |= bytes[bi + 1] << (8 - bo);
        raw.push(Math.max(0.08, Math.min(1, (v & 31) / 31)));
      }
      return Array.from({ length: target }, (_, i) => {
        const s = Math.floor((i * raw.length) / target);
        const e = Math.max(s + 1, Math.floor(((i + 1) * raw.length) / target));
        let sum = 0;
        for (let j = s; j < e && j < raw.length; j++) sum += raw[j];
        return Number((sum / Math.max(1, e - s)).toFixed(2));
      });
    }

    _classifyMedia(msg) {
      if (!msg || !msg.media) return null;
      const m = msg.media;
      const id = Number(msg.id || 0);
      if (m instanceof Api.MessageMediaPhoto && m.photo && !(m.photo instanceof Api.PhotoEmpty)) {
        return { mediaId: `photo:${m.photo.id}`, category: 'photos', fileName: `photo_${id}.jpg`, mimeType: 'image/jpeg', size: 0, label: `📷 photo_${id}.jpg`, hasThumb: true };
      }
      if (m instanceof Api.MessageMediaDocument && m.document && !(m.document instanceof Api.DocumentEmpty)) {
        const doc = m.document;
        const mime = String(doc.mimeType || '').toLowerCase();
        let fileName = '', isVideo = mime.startsWith('video/'), isAudio = mime.startsWith('audio/'), isVoice = false, isGif = false, isSticker = false, duration = 0, waveform = [];
        for (const a of doc.attributes || []) {
          if (a instanceof Api.DocumentAttributeFilename && a.fileName) fileName = a.fileName;
          else if (a instanceof Api.DocumentAttributeVideo) { isVideo = true; duration = Number(a.duration || 0); }
          else if (a instanceof Api.DocumentAttributeAnimated) { isVideo = true; isGif = true; }
          else if (a instanceof Api.DocumentAttributeAudio) { isAudio = true; isVoice = Boolean(a.voice); duration = Number(a.duration || 0); if (a.waveform) waveform = this._decodeWaveform(a.waveform, 36); }
          else if (a instanceof Api.DocumentAttributeSticker) isSticker = true;
        }
        const category = isSticker ? 'photos' : isVideo ? 'videos' : isAudio ? 'audio' : mime.startsWith('image/') ? 'photos' : 'files';
        if (!fileName) fileName = `${category}_${id}`;
        return { mediaId: `doc:${doc.id}`, category, fileName, mimeType: mime, size: Number(doc.size || 0), duration, isVoice, isGif, isSticker, waveform, label: fileName, hasThumb: Array.isArray(doc.thumbs) && doc.thumbs.length > 0 };
      }
      return null;
    }

    _serializeMessage(peerId, msg) {
      if (!msg || msg instanceof Api.MessageEmpty) return null;
      const pKey = String(peerId);
      if (msg instanceof Api.MessageService) {
        return { id: Number(msg.id), service: true, date: Number(msg.date || 0) * 1000, text: msg.action ? msg.action.className.replace(/^MessageAction/, '') : 'Service' };
      }
      const key = `${pKey}:${msg.id}`;
      this.msgObjectCache.set(key, msg);
      const info = this._classifyMedia(msg);
      const senderName = msg.out ? 'You' : (msg.sender ? this._entityTitle(msg.sender) : '');
      this.msgSnapshots.set(key, { peerId: pKey, mid: Number(msg.id), text: String(msg.message || ''), senderName, out: Boolean(msg.out), date: Number(msg.date || 0) * 1000, mediaLabel: info ? info.label : '', mediaCategory: info ? info.category : '' });
      if (!pKey.startsWith('-100')) this.msgIdToPeer.set(Number(msg.id), pKey);

      let replyPreview = null;
      const replyToMsgId = msg.replyTo && msg.replyTo.replyToMsgId ? Number(msg.replyTo.replyToMsgId) : 0;
      if (replyToMsgId) {
        const ref = this.msgSnapshots.get(`${pKey}:${replyToMsgId}`);
        if (ref) replyPreview = { id: replyToMsgId, sender: ref.senderName || 'Message', text: ref.text || ref.mediaLabel || '(media)', thumbUrl: this.thumbCache.get(`${pKey}:${replyToMsgId}`) || '' };
      }
      const customEmojis = Array.isArray(msg.entities)
        ? msg.entities.filter((e) => e && e.className === 'MessageEntityCustomEmoji' && e.documentId != null).map((e) => ({ id: String(e.documentId), offset: Number(e.offset || 0), length: Number(e.length || 0) }))
        : [];
      const reactions = msg.reactions && Array.isArray(msg.reactions.results)
        ? msg.reactions.results.map((r) => ({ emoji: r.reaction && r.reaction.emoticon ? r.reaction.emoticon : '👍', count: Number(r.count || 0), chosen: Boolean(r.chosenOrder != null) }))
        : [];
      return {
        id: Number(msg.id),
        peerId: pKey,
        groupedId: msg.groupedId != null ? String(msg.groupedId) : '',
        date: Number(msg.date || 0) * 1000,
        editDate: msg.editDate ? Number(msg.editDate) * 1000 : 0,
        out: Boolean(msg.out),
        senderName,
        text: String(msg.message || ''),
        customEmojis,
        views: msg.views ? Number(msg.views) : 0,
        replyToMsgId,
        replyPreview,
        reactions,
        media: info ? { ...info, thumbUrl: this.thumbCache.get(key) || '', fileUrl: this.mediaCache.get(key) || '', filePath: '' } : null
      };
    }

    _parseDialogs(r, folderOverride, seen) {
      const out = [];
      const rawDialogs = Array.isArray(r && r.dialogs) ? r.dialogs : [];
      const entities = new Map();
      for (const e of [...(r.users || []), ...(r.chats || [])]) {
        if (!e || e instanceof Api.UserEmpty || e instanceof Api.ChatEmpty) continue;
        try { entities.set(String(tgUtils.getPeerId(e)), e); } catch {}
      }
      const messages = new Map();
      for (const m of r.messages || []) {
        if (!m || m instanceof Api.MessageEmpty || !m.peerId) continue;
        try { if (typeof m._finishInit === 'function') m._finishInit(this.client, entities, undefined); } catch {}
        try { messages.set(`${tgUtils.getPeerId(m.peerId)}:${m.id}`, m); } catch {}
      }
      let lastPagedDialog = null, lastPagedMsg = null;
      for (const d of rawDialogs) {
        if (!d || d instanceof Api.DialogFolder || !d.peer) continue;
        let peerId = '';
        try { peerId = String(tgUtils.getPeerId(d.peer)); } catch { continue; }
        if (!peerId || seen.has(peerId)) continue;
        const ent = entities.get(peerId);
        if (!ent) continue;
        seen.add(peerId);
        this.peerEntityCache.set(peerId, ent);
        const lastMsg = messages.get(`${peerId}:${d.topMessage}`) || null;
        if (lastMsg) { lastPagedDialog = { peerId, ent }; lastPagedMsg = lastMsg; }
        const kind = this._entityKind(ent);
        const title = this._entityTitle(ent);
        this.dialogMetaCache.set(peerId, { title, kind, noforwards: Boolean(ent.noforwards) });
        const lastInfo = lastMsg ? this._classifyMedia(lastMsg) : null;
        const folderId = folderOverride !== null && folderOverride !== undefined ? (folderOverride === 1 ? 1 : Number(d.folderId || 0)) : Number(d.folderId || 0);
        const presence = this._formatUserStatus(ent);
        const notify = d.notifySettings;
        out.push({
          peerId, title, kind,
          isBot: Boolean(ent instanceof Api.User && ent.bot),
          isContact: Boolean(ent instanceof Api.User && !ent.bot && (ent.contact || ent.mutualContact)),
          online: presence.online,
          statusText: presence.statusText,
          archived: folderId === 1,
          folderId,
          pinned: Boolean(d.pinned),
          unreadCount: Number(d.unreadCount || 0),
          muted: Boolean(notify && notify.muteUntil && Number(notify.muteUntil) > Math.floor(Date.now() / 1000)),
          noforwards: Boolean(ent.noforwards),
          canSend: !(ent instanceof Api.Channel && ent.broadcast && !ent.creator && !(ent.adminRights && ent.adminRights.postMessages)),
          premium: Boolean(ent.premium),
          verified: Boolean(ent.verified),
          scam: Boolean(ent.scam),
          fake: Boolean(ent.fake),
          emojiStatusId: this._extractEmojiStatusId(ent),
          membersCount: Number(ent.participantsCount || 0),
          username: ent.username ? `@${ent.username}` : '',
          date: lastMsg && lastMsg.date ? Number(lastMsg.date) * 1000 : 0,
          lastMessage: lastMsg ? (lastMsg.message ? String(lastMsg.message) : (lastInfo ? lastInfo.label : '')) : '',
          lastSender: lastMsg && lastMsg.out ? 'You' : '',
          avatarUrl: this.avatarCache.get(peerId) || ''
        });
      }
      return { out, rawDialogs, lastPagedDialog, lastPagedMsg };
    }

    async getFolders() {
      if (!this.client || !this.authorized) return { ok: true, folders: [] };
      try {
        if (!this.me) try { this.me = await this.client.getMe(); } catch {}
        const res = await this.client.invoke(new Api.messages.GetDialogFilters());
        const filters = Array.isArray(res && res.filters) ? res.filters : (Array.isArray(res) ? res : []);
        const meId = this.me ? String(this.me.id) : '';
        const pidOf = (p) => (p instanceof Api.InputPeerSelf || p.className === 'InputPeerSelf') ? meId : String(tgUtils.getPeerId(p));
        const folders = [];
        const peerMap = new Map();
        for (const f of filters) {
          if (!f || !(f instanceof Api.DialogFilter || f instanceof Api.DialogFilterChatlist || f.className === 'DialogFilter' || f.className === 'DialogFilterChatlist')) continue;
          const inc = new Set(), exc = new Set(), pin = [];
          for (const p of f.pinnedPeers || []) try { const id = pidOf(p); if (id) { inc.add(id); pin.push(id); peerMap.set(id, p); } } catch {}
          for (const p of f.includePeers || []) try { const id = pidOf(p); if (id) { inc.add(id); peerMap.set(id, p); } } catch {}
          for (const p of f.excludePeers || []) try { const id = pidOf(p); if (id) exc.add(id); } catch {}
          folders.push({ id: Number(f.id), title: String((f.title && f.title.text) || f.title || 'Folder'), contacts: Boolean(f.contacts), nonContacts: Boolean(f.nonContacts), groups: Boolean(f.groups), broadcasts: Boolean(f.broadcasts), bots: Boolean(f.bots), excludeMuted: Boolean(f.excludeMuted), excludeRead: Boolean(f.excludeRead), excludeArchived: Boolean(f.excludeArchived), pinnedIds: pin, includeIds: Array.from(inc), excludeIds: Array.from(exc) });
        }
        this._folderInputPeers = peerMap;
        this._folderCacheAt = Date.now();
        return { ok: true, folders };
      } catch { return { ok: true, folders: [] }; }
    }

    async getDialogs(limit = 150) {
      if (!this.client || !this.authorized) throw new Error('Not logged in');
      if (!this._folderCacheAt) await this.getFolders().catch(() => {});
      const seen = new Set();
      const r0 = await this.client.invoke(new Api.messages.GetDialogs({ offsetDate: 0, offsetId: 0, offsetPeer: new Api.InputPeerEmpty(), limit: Math.min(100, limit), hash: bigInt.zero, excludePinned: false, folderId: 0 }));
      const out = this._parseDialogs(r0, 0, seen).out;
      try {
        const r1 = await this.client.invoke(new Api.messages.GetDialogs({ offsetDate: 0, offsetId: 0, offsetPeer: new Api.InputPeerEmpty(), limit: 100, hash: bigInt.zero, excludePinned: false, folderId: 1 }));
        out.push(...this._parseDialogs(r1, 1, seen).out);
      } catch {}
      const missing = Array.from(this._folderInputPeers.entries()).filter(([id]) => !seen.has(id)).slice(0, 50);
      if (missing.length) {
        try {
          const rp = await this.client.invoke(new Api.messages.GetPeerDialogs({ peers: missing.map(([, p]) => new Api.InputDialogPeer({ peer: p })) }));
          out.push(...this._parseDialogs(rp, null, seen).out);
        } catch {}
      }
      setTimeout(async () => {
        for (const it of out.slice(0, 25)) {
          if (!it.avatarUrl) {
            const url = await this._ensureAvatar(it.peerId);
            if (url) emit('tgkid:avatar-updated', { peerId: it.peerId, avatarUrl: url });
          }
        }
      }, 50);
      return { ok: true, dialogs: out };
    }

    async getMessages({ peerId, offsetId = 0, limit = 50 }) {
      const ent = await this._resolveEntity(peerId);
      const msgs = await this.client.getMessages(ent, { limit, ...(offsetId > 0 ? { offsetId: Number(offsetId) } : {}) });
      const items = msgs.map((m) => this._serializeMessage(peerId, m)).filter(Boolean).reverse();
      if (this.ghostMode) {
        this.blockedCount++;
        emit('tgkid:ghost-state', { ghostMode: true, blockedCount: this.blockedCount });
      } else if (offsetId === 0) {
        try { await this.client.markAsRead(ent); } catch {}
      }
      const p = this._formatUserStatus(ent);
      const base = this.dialogMetaCache.get(String(peerId)) || { title: this._entityTitle(ent), kind: this._entityKind(ent), noforwards: Boolean(ent.noforwards) };
      return { ok: true, messages: items, pinnedMsg: null, meta: { ...base, online: p.online, statusText: p.statusText } };
    }

    async searchMessages({ peerId, query, limit = 40 }) {
      const ent = await this._resolveEntity(peerId);
      const msgs = await this.client.getMessages(ent, { search: String(query || ''), limit });
      return { ok: true, messages: msgs.map((m) => this._serializeMessage(peerId, m)).filter(Boolean).reverse() };
    }

    async downloadMessageMedia({ peerId, msgId, thumbOnly = false }) {
      const key = `${peerId}:${msgId}`;
      const msg = this.msgObjectCache.get(key);
      if (!msg || !msg.media) return { ok: false, error: 'Media not found' };
      const info = this._classifyMedia(msg);
      if (!info) return { ok: false, error: 'Unsupported media' };
      if (thumbOnly && this.thumbCache.has(key)) return { ok: true, url: this.thumbCache.get(key) };
      if (!thumbOnly && this.mediaCache.has(key)) return { ok: true, url: this.mediaCache.get(key), info };
      try {
        const buf = await this.client.downloadMedia(msg, thumbOnly ? { thumb: 0 } : {});
        if (!buf || !buf.length) return { ok: false };
        const url = bufToDataUrl(buf, thumbOnly ? 'image/jpeg' : (info.mimeType || 'application/octet-stream'));
        if (thumbOnly) this.thumbCache.set(key, url);
        else this.mediaCache.set(key, url);
        return { ok: true, url, info };
      } catch (err) {
        return { ok: false, error: humanAuthError(err) };
      }
    }

    async markAsRead(peerId) {
      await this.client.markAsRead(await this._resolveEntity(peerId));
      return { ok: true };
    }

    async sendMessage({ peerId, text, replyTo = 0 }) {
      const ent = await this._resolveEntity(peerId);
      const sent = await this.client.sendMessage(ent, { message: String(text || ''), ...(replyTo > 0 ? { replyTo: Number(replyTo) } : {}) });
      return { ok: true, message: this._serializeMessage(peerId, sent) };
    }

    async sendFile({ peerId, filePath, caption = '', replyTo = 0 }) {
      const f = this._pendingFiles.get(filePath);
      if (!f) return { ok: false, error: 'File expired. Pick it again.' };
      const ent = await this._resolveEntity(peerId);
      const buf = Buffer.from(await f.arrayBuffer());
      const uploaded = await this.client.uploadFile({ file: new CustomFile(f.name, f.size, '', buf), workers: 1 });
      const sent = await this.client.sendFile(ent, { file: uploaded, caption: String(caption || ''), ...(replyTo > 0 ? { replyTo: Number(replyTo) } : {}) });
      this._pendingFiles.delete(filePath);
      return { ok: true, message: this._serializeMessage(peerId, sent) };
    }

    async editMessage({ peerId, msgId, text }) {
      const edited = await this.client.editMessage(await this._resolveEntity(peerId), { message: Number(msgId), text: String(text || '') });
      return { ok: true, message: this._serializeMessage(peerId, edited) };
    }

    async deleteMessages({ peerId, msgIds, revoke = true }) {
      await this.client.deleteMessages(await this._resolveEntity(peerId), msgIds.map(Number), { revoke: Boolean(revoke) });
      return { ok: true };
    }

    async toggleMute({ peerId, mute }) {
      const inputPeer = await this.client.getInputEntity(await this._resolveEntity(peerId));
      await this.client.invoke(new Api.account.UpdateNotifySettings({ peer: new Api.InputNotifyPeer({ peer: inputPeer }), settings: new Api.InputPeerNotifySettings({ muteUntil: mute ? 2147483647 : 0 }) }));
      return { ok: true, muted: Boolean(mute) };
    }

    async getContacts() {
      const res = await this.client.invoke(new Api.contacts.GetContacts({ hash: bigInt.zero }));
      const contacts = (res.users || []).filter((u) => u && !(u instanceof Api.UserEmpty) && !u.deleted).map((u) => {
        const pid = String(u.id);
        this.peerEntityCache.set(pid, u);
        return { peerId: pid, name: this._entityTitle(u), username: u.username ? `@${u.username}` : '', phone: u.phone ? `+${u.phone}` : '', online: Boolean(u.status && u.status.className === 'UserStatusOnline'), avatarUrl: this.avatarCache.get(pid) || '' };
      }).sort((a, b) => a.name.localeCompare(b.name));
      return { ok: true, contacts };
    }

    async createGroup({ title, userIds = [] }) {
      try {
        const users = [];
        for (const uid of userIds) try { users.push(await this.client.getInputEntity(await this._resolveEntity(uid))); } catch {}
        const res = await this.client.invoke(new Api.messages.CreateChat({ title: String(title || '').trim(), users }));
        const c = ((res && res.updates && res.updates.chats) || (res && res.chats) || [])[0];
        return { ok: true, peerId: c ? String(tgUtils.getPeerId(c)) : '', title };
      } catch (err) { return { ok: false, error: humanAuthError(err) }; }
    }

    async createChannel({ title, about = '' }) {
      try {
        const res = await this.client.invoke(new Api.channels.CreateChannel({ title: String(title || '').trim(), about: String(about || ''), broadcast: true }));
        const c = (res && res.chats || [])[0];
        return { ok: true, peerId: c ? String(tgUtils.getPeerId(c)) : '', title };
      } catch (err) { return { ok: false, error: humanAuthError(err) }; }
    }

    async getCallHistory(limit = 40) {
      try {
        const res = await this.client.invoke(new Api.messages.SearchGlobal({ filter: new Api.InputMessagesFilterPhoneCalls({ missed: false }), q: '', offsetRate: 0, offsetPeer: new Api.InputPeerEmpty(), offsetId: 0, limit }));
        const ents = new Map();
        for (const e of [...(res.users || []), ...(res.chats || [])]) try { ents.set(String(tgUtils.getPeerId(e)), e); } catch {}
        const calls = (res.messages || []).filter((m) => m && m.action instanceof Api.MessageActionPhoneCall).map((m) => {
          const pid = String(tgUtils.getPeerId(m.peerId));
          const ent = ents.get(pid);
          return { id: Number(m.id), peerId: pid, title: ent ? this._entityTitle(ent) : pid, out: Boolean(m.out), missed: m.action.reason instanceof Api.PhoneCallDiscardReasonMissed, duration: Number(m.action.duration || 0), date: Number(m.date || 0) * 1000, avatarUrl: this.avatarCache.get(pid) || '' };
        });
        return { ok: true, calls };
      } catch (err) { return { ok: false, error: humanAuthError(err), calls: [] }; }
    }

    async getProfile(peerId) {
      try {
        const isMe = !peerId || (this.me && String(peerId) === String(this.me.id));
        const ent = isMe ? (this.me || await this.client.getMe()) : await this._resolveEntity(peerId);
        const pid = String(tgUtils.getPeerId(ent));
        const kind = this._entityKind(ent);
        let bio = '', membersCount = Number(ent.participantsCount || 0), commonChatsCount = 0;
        try {
          if (kind === 'private') {
            const full = await this.client.invoke(new Api.users.GetFullUser({ id: await this.client.getInputEntity(ent) }));
            bio = String((full.fullUser && full.fullUser.about) || '');
            commonChatsCount = Number((full.fullUser && full.fullUser.commonChatsCount) || 0);
          } else if (ent instanceof Api.Channel) {
            const full = await this.client.invoke(new Api.channels.GetFullChannel({ channel: await this.client.getInputEntity(ent) }));
            bio = String((full.fullChat && full.fullChat.about) || '');
            membersCount = Number((full.fullChat && full.fullChat.participantsCount) || membersCount);
          }
        } catch {}
        const st = this._formatUserStatus(ent);
        return { ok: true, profile: { peerId: pid, isMe: Boolean(this.me && pid === String(this.me.id)), kind, name: this._entityTitle(ent), firstName: String(ent.firstName || ''), lastName: String(ent.lastName || ''), username: ent.username ? `@${ent.username}` : '', phone: ent.phone ? `+${ent.phone}` : '', bio, premium: Boolean(ent.premium), verified: Boolean(ent.verified), scam: Boolean(ent.scam), fake: Boolean(ent.fake), isBot: Boolean(ent instanceof Api.User && ent.bot), dcId: ent.photo && ent.photo.dcId ? Number(ent.photo.dcId) : 0, online: st.online, lastSeen: ent.status && ent.status.wasOnline ? Number(ent.status.wasOnline) * 1000 : 0, membersCount, commonChatsCount, noforwards: Boolean(ent.noforwards), emojiStatusId: this._extractEmojiStatusId(ent), avatarUrl: await this._ensureAvatar(pid, ent) } };
      } catch (err) { return { ok: false, error: humanAuthError(err) }; }
    }

    async getCustomEmojis(ids = []) {
      const uniq = Array.from(new Set(ids.map((x) => String(x || '')).filter((x) => /^\d+$/.test(x))));
      const emojis = {};
      const missing = uniq.filter((id) => {
        if (this.emojiCache.has(id)) { emojis[id] = this.emojiCache.get(id); return false; }
        return true;
      });
      if (missing.length) {
        try {
          const docs = await this.client.invoke(new Api.messages.GetCustomEmojiDocuments({ documentId: missing.map((i) => bigInt(i)) }));
          for (const doc of docs || []) {
            if (!doc || doc instanceof Api.DocumentEmpty) continue;
            const id = String(doc.id);
            let alt = '', url = '';
            for (const a of doc.attributes || []) if (a && a.alt) { alt = String(a.alt); break; }
            const mime = String(doc.mimeType || '').toLowerCase();
            if (mime === 'image/webp' || mime === 'image/png') {
              try {
                const buf = await this.client.downloadMedia(doc, {});
                if (buf && buf.length < 300000) url = bufToDataUrl(buf, mime);
              } catch {}
            }
            const entry = { id, url, isVideo: false, alt };
            this.emojiCache.set(id, entry);
            emojis[id] = entry;
          }
        } catch {}
      }
      return { ok: true, emojis };
    }

    async getDefaultEmojiStatuses() {
      try {
        const res = await this.client.invoke(new Api.account.GetDefaultEmojiStatuses({ hash: bigInt.zero }));
        const ids = (res.statuses || []).filter((s) => s && s.documentId != null).map((s) => String(s.documentId)).slice(0, 48);
        const docRes = await this.getCustomEmojis(ids);
        return { ok: true, statuses: ids.map((id) => docRes.emojis[id] || { id, url: '', isVideo: false, alt: '⭐' }) };
      } catch (err) { return { ok: false, error: humanAuthError(err), statuses: [] }; }
    }

    async setEmojiStatus({ documentId = '' }) {
      try {
        const st = documentId ? new Api.EmojiStatus({ documentId: bigInt(documentId) }) : new Api.EmojiStatusEmpty();
        await this.client.invoke(new Api.account.UpdateEmojiStatus({ emojiStatus: st }));
        this.me = await this.client.getMe();
        return { ok: true, state: this.getAuthState() };
      } catch (err) { return { ok: false, error: humanAuthError(err) }; }
    }

    async getActiveSessions() {
      try {
        const res = await this.client.invoke(new Api.account.GetAuthorizations());
        return { ok: true, sessions: (res.authorizations || []).map((a) => ({ deviceModel: a.deviceModel, platform: a.platform, systemVersion: a.systemVersion, appName: a.appName, ip: a.ip, country: a.country, current: Boolean(a.current), dateActive: Number(a.dateActive || 0) * 1000 })) };
      } catch (err) { return { ok: false, error: humanAuthError(err), sessions: [] }; }
    }

    async uploadProfilePhoto(fileKey) {
      const f = this._pendingFiles.get(fileKey);
      if (!f) return { ok: false, error: 'Image expired.' };
      try {
        const buf = Buffer.from(await f.arrayBuffer());
        const up = await this.client.uploadFile({ file: new CustomFile(f.name, f.size, '', buf), workers: 1 });
        await this.client.invoke(new Api.photos.UploadProfilePhoto({ file: up }));
        this.me = await this.client.getMe();
        this.avatarCache.delete(String(this.me.id));
        await this._ensureAvatar(String(this.me.id), this.me);
        this._pendingFiles.delete(fileKey);
        return { ok: true, state: this.getAuthState() };
      } catch (err) { return { ok: false, error: humanAuthError(err) }; }
    }

    async updateProfile({ firstName, lastName, about, username }) {
      try {
        await this.client.invoke(new Api.account.UpdateProfile({ firstName: String(firstName || '').trim(), lastName: String(lastName || '').trim(), about: String(about || '').trim() }));
        if (username !== undefined) {
          const cur = String((await this.client.getMe()).username || '').toLowerCase();
          const nxt = String(username || '').replace(/^@+/, '').trim();
          if (nxt.toLowerCase() !== cur) await this.client.invoke(new Api.account.UpdateUsername({ username: nxt }));
        }
        this.me = await this.client.getMe();
        return { ok: true, state: this.getAuthState() };
      } catch (err) { return { ok: false, error: humanAuthError(err) }; }
    }

    async sendStory({ filePath, caption = '', privacy = 'everyone' }) {
      const f = this._pendingFiles.get(filePath);
      if (!f) return { ok: false, error: 'Media expired.' };
      try {
        const buf = Buffer.from(await f.arrayBuffer());
        const up = await this.client.uploadFile({ file: new CustomFile(f.name, f.size, '', buf), workers: 1 });
        const isVideo = f.type.startsWith('video/');
        const media = isVideo
          ? new Api.InputMediaUploadedDocument({ file: up, mimeType: f.type || 'video/mp4', attributes: [new Api.DocumentAttributeFilename({ fileName: f.name }), new Api.DocumentAttributeVideo({ duration: 0, w: 720, h: 1280, supportsStreaming: true })] })
          : new Api.InputMediaUploadedPhoto({ file: up });
        const rule = privacy === 'contacts' ? new Api.InputPrivacyValueAllowContacts() : privacy === 'close' ? new Api.InputPrivacyValueAllowCloseFriends() : new Api.InputPrivacyValueAllowAll();
        await this.client.invoke(new Api.stories.SendStory({ peer: new Api.InputPeerSelf(), media, caption: String(caption || ''), privacyRules: [rule] }));
        this._pendingFiles.delete(filePath);
        return { ok: true };
      } catch (err) { return { ok: false, error: humanAuthError(err) }; }
    }

    _recordHistory(entry) {
      const list = readJson(HISTORY_KEY, []);
      list.unshift(entry);
      if (list.length > 500) list.length = 500;
      writeJson(HISTORY_KEY, list);
      const countsByPeer = {};
      for (const it of list) if (it.peerId) countsByPeer[it.peerId] = (countsByPeer[it.peerId] || 0) + 1;
      emit('tgkid:history-updated', { ok: true, total: list.length, countsByPeer });
    }

    _attachHandlers() {
      if (!this.client || this._handlersAttached) return;
      this._handlersAttached = true;
      this.client.addEventHandler((ev) => {
        try {
          const msg = ev.message;
          const peerId = msg.chatId ? String(msg.chatId) : String(tgUtils.getPeerId(msg.peerId));
          const ser = this._serializeMessage(peerId, msg);
          if (ser) emit('tgkid:new-message', { peerId, message: ser });
        } catch {}
      }, new NewMessage({}));
      this.client.addEventHandler((ev) => {
        try {
          const msg = ev.message;
          const peerId = msg.chatId ? String(msg.chatId) : String(tgUtils.getPeerId(msg.peerId));
          const prev = this.msgSnapshots.get(`${peerId}:${msg.id}`);
          const nextText = String(msg.message || '');
          if (prev && prev.text !== nextText) {
            const meta = this.dialogMetaCache.get(peerId) || { title: peerId };
            this._recordHistory({ key: `${peerId}:${msg.id}`, type: 'edited', peerId, chatTitle: meta.title, mid: Number(msg.id), senderName: prev.senderName, oldText: prev.text, newText: nextText, eventDate: Date.now() });
          }
          const ser = this._serializeMessage(peerId, msg);
          if (ser) emit('tgkid:edited-message', { peerId, message: ser });
        } catch {}
      }, new EditedMessage({}));
      this.client.addEventHandler((ev) => {
        try {
          const peerObjId = ev.peer ? String(tgUtils.getPeerId(ev.peer)) : '';
          for (const id of ev.deletedIds || []) {
            const mid = Number(id);
            const peerId = peerObjId || this.msgIdToPeer.get(mid) || '';
            if (!peerId) continue;
            const prev = this.msgSnapshots.get(`${peerId}:${mid}`);
            if (prev && prev.text) {
              const meta = this.dialogMetaCache.get(peerId) || { title: peerId };
              this._recordHistory({ key: `${peerId}:${mid}`, type: 'deleted', peerId, chatTitle: meta.title, mid, senderName: prev.senderName, oldText: prev.text, newText: prev.text, eventDate: Date.now() });
            }
            emit('tgkid:deleted-message', { peerId, msgIds: [mid] });
          }
        } catch {}
      }, new DeletedMessage({}));
    }
  }

  const svc = new MobileTelegramService();

  window.tg = {
    isMobileBridge: true,
    setApiCredentials: (creds) => svc.setApiCredentials(creds),
    tryAutoConnect: () => svc.tryAutoConnect(),
    startQrLogin: () => svc.startQrLogin(),
    submitQrPassword: (pw) => svc.submitQrPassword(pw),
    sendPhoneCode: (phone) => svc.sendPhoneCode(phone),
    submitPhoneCode: (code) => svc.submitPhoneCode(code),
    submitTwoFactorPassword: (pw) => svc.submitTwoFactorPassword(pw),
    cancelAuth: () => Promise.resolve(svc.cancelAuth()),
    prepareAddAccount: () => svc.prepareAddAccount(),
    switchAccount: (id) => svc.switchAccount(id),
    logout: () => svc.logout(),
    setGhostMode: (on) => Promise.resolve(svc.setGhostMode(on)),
    getFolders: () => svc.getFolders(),
    getDialogs: (limit) => svc.getDialogs(limit),
    getMessages: (opts) => svc.getMessages(opts),
    searchMessages: (opts) => svc.searchMessages(opts),
    downloadMessageMedia: (opts) => svc.downloadMessageMedia(opts),
    markAsRead: (peerId) => svc.markAsRead(peerId),
    sendMessage: (opts) => svc.sendMessage(opts),
    sendFile: (opts) => svc.sendFile(opts),
    editMessage: (opts) => svc.editMessage(opts),
    deleteMessages: (opts) => svc.deleteMessages(opts),
    toggleMute: (opts) => svc.toggleMute(opts),
    exportChat: async () => ({ ok: false, error: 'Bulk export is available on TG-KID Desktop.' }),
    stopExport: async () => ({ ok: true }),
    getContacts: () => svc.getContacts(),
    createGroup: (opts) => svc.createGroup(opts),
    createChannel: (opts) => svc.createChannel(opts),
    getCallHistory: (limit) => svc.getCallHistory(limit),
    getProfile: (peerId) => svc.getProfile(peerId),
    getCustomEmojis: (ids) => svc.getCustomEmojis(ids),
    getDefaultEmojiStatuses: () => svc.getDefaultEmojiStatuses(),
    setEmojiStatus: (opts) => svc.setEmojiStatus(opts),
    getActiveSessions: () => svc.getActiveSessions(),
    chooseProfilePhoto: async () => {
      const files = await pickFile('image/*', false);
      if (!files[0]) return { ok: false };
      const k = `pf:${Date.now()}:${files[0].name}`;
      svc._pendingFiles.set(k, files[0]);
      return { ok: true, filePath: k };
    },
    chooseStoryMedia: async () => {
      const files = await pickFile('image/*,video/*', false);
      if (!files[0]) return { ok: false };
      const k = `st:${Date.now()}:${files[0].name}`;
      svc._pendingFiles.set(k, files[0]);
      return { ok: true, filePath: k };
    },
    chooseSendFiles: async () => {
      const files = await pickFile('', true);
      if (!files.length) return { ok: false };
      const keys = files.map((f, i) => {
        const k = `sf:${Date.now()}_${i}:${f.name}`;
        svc._pendingFiles.set(k, f);
        return k;
      });
      return { ok: true, filePaths: keys };
    },
    uploadProfilePhoto: (k) => svc.uploadProfilePhoto(k),
    updateProfile: (opts) => svc.updateProfile(opts),
    sendStory: (opts) => svc.sendStory(opts),
    openLocalFile: async () => ({ ok: false }),
    openExternal: async (url) => { try { window.open(url, '_blank', 'noopener'); } catch {} return { ok: true }; },
    getFontAwesomeCss: async () => ({ ok: false, css: '' }),
    setTitleBarTheme: async () => ({ ok: true }),
    getSettings: async () => readJson(SETTINGS_KEY, { downloadDir: 'Browser Storage', autoSave: true, closeToTray: false }),
    updateSettings: async (patch) => { writeJson(SETTINGS_KEY, { ...readJson(SETTINGS_KEY, {}), ...(patch || {}) }); return { ok: true }; },
    chooseFolder: async () => ({ ok: false }),
    openFolder: async () => ({ ok: true }),
    getHistory: async (opts) => {
      const list = readJson(HISTORY_KEY, []);
      const pid = opts && opts.peerId ? String(opts.peerId) : '';
      const countsByPeer = {};
      for (const it of list) if (it.peerId) countsByPeer[it.peerId] = (countsByPeer[it.peerId] || 0) + 1;
      return { ok: true, entries: pid ? list.filter((x) => x.peerId === pid) : list, total: list.length, countsByPeer };
    },
    clearHistory: async (opts) => {
      const pid = opts && opts.peerId ? String(opts.peerId) : '';
      const next = pid ? readJson(HISTORY_KEY, []).filter((x) => x.peerId !== pid) : [];
      writeJson(HISTORY_KEY, next);
      return { ok: true, total: next.length, countsByPeer: {} };
    },
    exportHistoryLog: async () => ({ ok: false, error: 'History export is available on Desktop.' }),
    getAppInfo: async () => ({ name: 'TG-KID Mobile', version: '1.0.0', arch: 'mobile' }),
    onEvent: (ch, cb) => {
      if (typeof cb !== 'function') return () => {};
      if (!listeners.has(ch)) listeners.set(ch, []);
      listeners.get(ch).push(cb);
      return () => {
        const arr = listeners.get(ch);
        if (!arr) return;
        const idx = arr.indexOf(cb);
        if (idx >= 0) arr.splice(idx, 1);
      };
    }
  };
  } catch (bridgeErr) {
    window.__TGKID_BRIDGE_ERROR__ = String((bridgeErr && (bridgeErr.message || bridgeErr.stack)) || bridgeErr);
  }
}
