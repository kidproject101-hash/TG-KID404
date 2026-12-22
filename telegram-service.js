const fs = require('fs');
const path = require('path');
const bigInt = require('big-integer');
const QRCode = require('qrcode');
const { TelegramClient, Api, sessions, password: tgPassword, utils: tgUtils } = require('telegram');
const { NewMessage } = require('telegram/events');
const { EditedMessage } = require('telegram/events/EditedMessage');
const { DeletedMessage } = require('telegram/events/DeletedMessage');
const { CustomFile } = require('telegram/client/uploads');

const { StringSession } = sessions;

function sanitizeName(name, fallback = 'file') {
  const base = path.basename(String(name || fallback));
  const clean = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '');
  return clean || fallback;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseEnvFile(filePath) {
  const out = {};
  try {
    if (!fs.existsSync(filePath)) return out;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
  } catch {}
  return out;
}

function humanAuthError(err) {
  const code = String((err && (err.errorMessage || err.message)) || err || '');
  if (code.includes('API_ID_INVALID') || code.includes('API_ID_PUBLISHED_FLOOD')) {
    return 'Invalid Telegram API credentials in .env. Please check TG_API_ID and TG_API_HASH.';
  }
  if (code.includes('PHONE_NUMBER_INVALID')) return 'Invalid phone number. Include your country code (e.g. +85512345678).';
  if (code.includes('PHONE_NUMBER_BANNED')) return 'This phone number is banned on Telegram.';
  if (code.includes('PHONE_NUMBER_FLOOD')) return 'Too many attempts for this number. Please try again later.';
  if (code.includes('PHONE_CODE_INVALID')) return 'Incorrect verification code. Please try again.';
  if (code.includes('PHONE_CODE_EXPIRED')) return 'Verification code expired. Click Resend to get a new one.';
  if (code.includes('PHONE_CODE_EMPTY')) return 'Please enter the verification code.';
  if (code.includes('PASSWORD_HASH_INVALID')) return 'Incorrect 2FA password. Please try again.';
  if (code.includes('SEND_CODE_UNAVAILABLE')) return 'Telegram cannot send a code right now. Try QR Code login instead.';
  if (code.includes('FLOOD')) {
    const secs = err && err.seconds;
    return secs ? `Too many attempts. Please wait ${secs} seconds.` : 'Rate limited by Telegram. Please wait a moment.';
  }
  if (code.includes('AUTH_TOKEN_ALREADY_ACCEPTED')) return 'QR code already accepted. Refreshing...';
  if (code.includes('AUTH_TOKEN_INVALID')) return 'QR code expired or invalid. Refreshing...';
  return code || 'Unexpected Telegram error.';
}

class TelegramService {
  constructor(opts) {
    this.userDataDir = opts.userDataDir;
    this.onEvent = opts.onEvent || (() => {});
    this.historyStore = opts.historyStore;
    this.getSettings = opts.getSettings;

    this.sessionFile = path.join(this.userDataDir, 'tg-kid-mtproto.json');
    this.avatarDir = ensureDir(path.join(this.userDataDir, 'tg-kid-avatars'));
    this.mediaCacheDir = ensureDir(path.join(this.userDataDir, 'tg-kid-media-cache'));
    this.emojiCacheDir = ensureDir(path.join(this.userDataDir, 'tg-kid-emoji-cache'));
    this.emojiMetaCache = new Map(); // String(docId) -> { id, url, isVideo, alt }

    this.client = null;
    this.me = null;
    this.apiId = 0;
    this.apiHash = '';
    this.sessionStr = '';
    this.accounts = [];
    this.activeAccountId = '';
    this.ghostMode = true;
    this.blockedCount = 0;
    this.connected = false;
    this.authorized = false;

    this.peerEntityCache = new Map(); // String(peerId) -> entity
    this.dialogMetaCache = new Map(); // String(peerId) -> { title, kind, noforwards }
    this._folderInputPeers = new Map(); // String(peerId) -> Api.TypeInputPeer
    this._folderCacheAt = 0;
    this.msgSnapshots = new Map();    // `${peerId}:${msgId}` -> snapshot
    this.msgObjectCache = new Map();  // `${peerId}:${msgId}` -> Api.Message
    this.msgIdToPeer = new Map();     // msgId (private/basic group) -> String(peerId)
    this.mediaDownloadInFlight = new Map();
    this.exportAbort = false;

    this._qrAbort = null;
    this._pendingPhoneAuth = null;
    this._qrPasswordResolver = null;
    this._handlersAttached = false;

    this._loadSessionFile();
  }

  _loadExternalApiCreds() {
    const sources = [
      process.env,
      parseEnvFile(path.join(__dirname, '.env')),
      parseEnvFile(path.join(this.userDataDir, '.env'))
    ];
    let apiId = 0;
    let apiHash = '';
    for (const src of sources) {
      if (!apiId) {
        const rawId = Number(String(src.TG_API_ID || src.TELEGRAM_API_ID || '').trim());
        if (Number.isInteger(rawId) && rawId > 0) apiId = rawId;
      }
      if (!apiHash) {
        const rawHash = String(src.TG_API_HASH || src.TELEGRAM_API_HASH || '').trim();
        if (rawHash) apiHash = rawHash;
      }
    }
    return { apiId, apiHash };
  }

  _loadSessionFile() {
    let savedId = 0;
    let savedHash = '';
    try {
      const raw = JSON.parse(fs.readFileSync(this.sessionFile, 'utf8'));
      savedId = Number(raw.apiId || 0);
      savedHash = String(raw.apiHash || '').trim();
      this.sessionStr = String(raw.sessionStr || '');
      this.accounts = Array.isArray(raw.accounts) ? raw.accounts.filter((a) => a && a.sessionStr) : [];
      this.activeAccountId = String(raw.activeAccountId || '');
      if (!this.accounts.length && this.sessionStr) {
        this.accounts = [{
          id: this.activeAccountId || 'default',
          name: 'Saved Account',
          username: '',
          phone: '',
          sessionStr: this.sessionStr
        }];
        this.activeAccountId = this.accounts[0].id;
      }
      if (!this.sessionStr && this.accounts.length) {
        const active = this.accounts.find((a) => a.id === this.activeAccountId) || this.accounts[0];
        this.sessionStr = String(active.sessionStr || '');
        this.activeAccountId = String(active.id || '');
      }
      if (raw.ghostMode !== undefined) this.ghostMode = Boolean(raw.ghostMode);
    } catch {}
    const ext = this._loadExternalApiCreds();
    this.apiId = ext.apiId || savedId || 0;
    this.apiHash = ext.apiHash || savedHash || '';
  }

  _resolveApiCreds() {
    const ext = this._loadExternalApiCreds();
    const idNum = ext.apiId || this.apiId || 0;
    const hashStr = String(ext.apiHash || this.apiHash || '').trim();
    return { apiId: idNum, apiHash: hashStr };
  }

  _saveSessionFile() {
    try {
      ensureDir(this.userDataDir);
      fs.writeFileSync(this.sessionFile, JSON.stringify({
        apiId: this.apiId,
        apiHash: this.apiHash,
        sessionStr: this.sessionStr,
        activeAccountId: this.activeAccountId,
        accounts: this.accounts,
        ghostMode: this.ghostMode
      }, null, 2), 'utf8');
    } catch {}
  }

  _publicAccounts() {
    return this.accounts.map((a) => ({
      id: String(a.id),
      name: String(a.name || 'Account'),
      username: String(a.username || ''),
      phone: String(a.phone || ''),
      avatarUrl: this._getCachedAvatarUrl(String(a.id))
    }));
  }

  getAuthState() {
    const creds = this._resolveApiCreds();
    return {
      hasApiCredentials: Boolean(creds.apiId && creds.apiHash),
      hasSession: Boolean(this.sessionStr),
      connected: this.connected,
      authorized: this.authorized,
      me: this.me ? this._serializeUser(this.me) : null,
      accounts: this._publicAccounts(),
      activeAccountId: this.activeAccountId,
      ghostMode: this.ghostMode,
      blockedCount: this.blockedCount
    };
  }

  setGhostMode(enabled) {
    this.ghostMode = Boolean(enabled);
    this._saveSessionFile();
    this.onEvent('tgkid:ghost-state', { ghostMode: this.ghostMode, blockedCount: this.blockedCount });
    return { ok: true, ghostMode: this.ghostMode, blockedCount: this.blockedCount };
  }

  _recordBlocked(reason) {
    this.blockedCount++;
    this.onEvent('tgkid:ghost-state', { ghostMode: this.ghostMode, blockedCount: this.blockedCount, reason });
  }

  _extractEmojiStatusId(ent) {
    const st = ent && ent.emojiStatus;
    if (!st || st instanceof Api.EmojiStatusEmpty || st.className === 'EmojiStatusEmpty') return '';
    if (st.documentId != null) return String(st.documentId);
    return '';
  }

  _extractEmojiStatusTitle(ent) {
    const st = ent && ent.emojiStatus;
    if (!st || st instanceof Api.EmojiStatusEmpty || st.className === 'EmojiStatusEmpty') return '';
    return st.title ? String(st.title) : '';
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
      emojiStatusTitle: this._extractEmojiStatusTitle(u),
      avatarUrl: this._getCachedAvatarUrl(id)
    };
  }

  _getCachedAvatarUrl(peerId) {
    const p = path.join(this.avatarDir, `${sanitizeName(String(peerId))}.jpg`);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) {
      return `file:///${p.replace(/\\/g, '/')}`;
    }
    return '';
  }

  async _ensureClient() {
    const { apiId: idNum, apiHash: hashStr } = this._resolveApiCreds();
    if (!idNum || !hashStr) {
      throw new Error('Missing TG_API_ID / TG_API_HASH. Add them to your local .env file and restart TG-KID.');
    }

    const credentialsChanged = idNum !== this.apiId || hashStr !== this.apiHash;
    if (this.client && credentialsChanged) {
      await this.disconnect();
      this.sessionStr = '';
    }

    this.apiId = idNum;
    this.apiHash = hashStr;
    this._saveSessionFile();

    if (!this.client) {
      this.client = new TelegramClient(
        new StringSession(this.sessionStr || ''),
        this.apiId,
        this.apiHash,
        {
          connectionRetries: 5,
          deviceModel: 'TG-KID Desktop',
          systemVersion: process.platform === 'win32' ? 'Windows 11' : process.platform,
          appVersion: '1.0.0'
        }
      );
      this._handlersAttached = false;
    }

    if (!this.client.connected) {
      await this.client.connect();
      this.connected = true;
    }
    this._attachUpdateHandlers();
    return this.client;
  }

  async tryAutoConnect() {
    const creds = this._resolveApiCreds();
    if (!creds.apiId || !creds.apiHash || !this.sessionStr) {
      return { ok: false, needAuth: true, state: this.getAuthState() };
    }
    try {
      await this._ensureClient();
      const isAuth = await this.client.checkAuthorization();
      if (!isAuth) {
        this.authorized = false;
        return { ok: false, needAuth: true, state: this.getAuthState() };
      }
      await this._finishAuthSetup();
      return { ok: true, state: this.getAuthState() };
    } catch (err) {
      return { ok: false, needAuth: true, error: humanAuthError(err), state: this.getAuthState() };
    }
  }

  async _finishAuthSetup() {
    this.authorized = true;
    this.sessionStr = this.client.session.save();
    try {
      this.me = await this.client.getMe();
      if (this.me) {
        await this.ensureAvatar(String(this.me.id), this.me);
        const meInfo = this._serializeUser(this.me);
        const acc = {
          id: meInfo.id,
          name: meInfo.name,
          username: meInfo.username,
          phone: meInfo.phone,
          sessionStr: this.sessionStr
        };
        const idx = this.accounts.findIndex((a) => a.id === acc.id || a.id === 'default' || a.sessionStr === acc.sessionStr);
        if (idx >= 0) this.accounts[idx] = acc;
        else this.accounts.push(acc);
        // Deduplicate by id
        const seen = new Set();
        this.accounts = this.accounts.filter((a) => {
          if (!a.id || seen.has(a.id)) return false;
          seen.add(a.id);
          return true;
        });
        this.activeAccountId = acc.id;
      }
    } catch {}
    this._saveSessionFile();
    this._attachUpdateHandlers();
  }

  _clearRuntimeCaches() {
    this.me = null;
    this.peerEntityCache.clear();
    this.dialogMetaCache.clear();
    this._folderInputPeers.clear();
    this._folderCacheAt = 0;
    this.msgSnapshots.clear();
    this.msgObjectCache.clear();
    this.msgIdToPeer.clear();
  }

  async prepareAddAccount() {
    this.cancelPendingAuth();
    // Disconnect current client without logging out or removing saved accounts
    if (this.client) {
      try { await this.client.disconnect(); } catch {}
      this.client = null;
    }
    this.connected = false;
    this.authorized = false;
    this.sessionStr = '';
    this._clearRuntimeCaches();
    return { ok: true, state: this.getAuthState() };
  }

  async switchAccount(accountId) {
    const target = this.accounts.find((a) => String(a.id) === String(accountId));
    if (!target || !target.sessionStr) {
      return { ok: false, error: 'Saved account not found.' };
    }
    this.cancelPendingAuth();
    if (this.client) {
      try { await this.client.disconnect(); } catch {}
      this.client = null;
    }
    this.connected = false;
    this.authorized = false;
    this._clearRuntimeCaches();
    this.activeAccountId = String(target.id);
    this.sessionStr = String(target.sessionStr);
    this._saveSessionFile();
    try {
      await this._ensureClient();
      const isAuth = await this.client.checkAuthorization();
      if (!isAuth) {
        this.accounts = this.accounts.filter((a) => a.id !== target.id);
        this.activeAccountId = this.accounts[0] ? this.accounts[0].id : '';
        this.sessionStr = this.accounts[0] ? this.accounts[0].sessionStr : '';
        this._saveSessionFile();
        return { ok: false, needAuth: true, error: 'Saved session expired. Please sign in again.', state: this.getAuthState() };
      }
      await this._finishAuthSetup();
      return { ok: true, state: this.getAuthState() };
    } catch (err) {
      return { ok: false, error: humanAuthError(err), state: this.getAuthState() };
    }
  }

  async disconnect() {
    this.cancelPendingAuth();
    if (this.client) {
      try { await this.client.disconnect(); } catch {}
      this.client = null;
    }
    this.connected = false;
    this.authorized = false;
  }

  async logout() {
    this.cancelPendingAuth();
    const removedId = this.activeAccountId;
    if (this.client && this.authorized) {
      try { await this.client.invoke(new Api.auth.LogOut()); } catch {}
    }
    await this.disconnect();
    this._clearRuntimeCaches();
    this.accounts = this.accounts.filter((a) => String(a.id) !== String(removedId));
    if (this.accounts.length) {
      this.activeAccountId = String(this.accounts[0].id);
      this.sessionStr = String(this.accounts[0].sessionStr);
    } else {
      this.activeAccountId = '';
      this.sessionStr = '';
    }
    this._saveSessionFile();
    return { ok: true, state: this.getAuthState() };
  }

  cancelPendingAuth() {
    if (this._qrAbort) {
      this._qrAbort.cancelled = true;
      this._qrAbort = null;
    }
    if (this._qrPasswordResolver) {
      this._qrPasswordResolver.reject(new Error('AUTH_CANCELLED'));
      this._qrPasswordResolver = null;
    }
    this._pendingPhoneAuth = null;
  }

  async startQrLogin() {
    this.cancelPendingAuth();
    let client;
    try {
      client = await this._ensureClient();
    } catch (err) {
      const msg = humanAuthError(err);
      this.onEvent('tgkid:auth-error', { message: msg });
      return { ok: false, error: msg };
    }
    if (await client.checkAuthorization()) {
      await this._finishAuthSetup();
      return { ok: true, alreadyAuthorized: true, state: this.getAuthState() };
    }

    const tokenState = { cancelled: false };
    this._qrAbort = tokenState;

    // Run QR auth flow in background and push QR frames / completion to renderer
    (async () => {
      try {
        const user = await client.signInUserWithQrCode(
          { apiId: this.apiId, apiHash: this.apiHash },
          {
            qrCode: async ({ token, expires }) => {
              if (tokenState.cancelled) throw new Error('AUTH_CANCELLED');
              const b64 = Buffer.from(token).toString('base64url');
              const url = `tg://login?token=${b64}`;
              const dataUrl = await QRCode.toDataURL(url, {
                margin: 2,
                width: 220,
                color: { dark: '#0e1621', light: '#ffffff' }
              });
              this.onEvent('tgkid:qr-code', { dataUrl, expires });
            },
            password: async (hint) => {
              if (tokenState.cancelled) throw new Error('AUTH_CANCELLED');
              this.onEvent('tgkid:auth-need-password', { hint: hint || '', mode: 'qr' });
              return await new Promise((resolve, reject) => {
                this._qrPasswordResolver = { resolve, reject };
              });
            },
            onError: async (err) => {
              if (tokenState.cancelled) return true;
              const code = String((err && (err.errorMessage || err.message)) || '');
              this.onEvent('tgkid:auth-error', { message: humanAuthError(err) });
              if (code.includes('API_ID_INVALID') || code.includes('API_ID_PUBLISHED_FLOOD')) {
                return true;
              }
              return false;
            }
          }
        );
        if (tokenState.cancelled) return;
        this.me = user;
        await this._finishAuthSetup();
        this.onEvent('tgkid:auth-success', { state: this.getAuthState() });
      } catch (err) {
        const msg = String((err && err.message) || err);
        if (!tokenState.cancelled && msg !== 'AUTH_CANCELLED' && msg !== 'AUTH_USER_CANCEL') {
          this.onEvent('tgkid:auth-error', { message: humanAuthError(err) });
        }
      }
    })();

    return { ok: true };
  }

  submitQrPassword(password) {
    if (!this._qrPasswordResolver) return { ok: false, error: 'No pending 2FA request.' };
    const pw = String(password || '');
    if (!pw) return { ok: false, error: 'Enter your 2FA password.' };
    const { resolve } = this._qrPasswordResolver;
    this._qrPasswordResolver = null;
    resolve(pw);
    return { ok: true };
  }

  async sendPhoneCode(phoneNumber) {
    this.cancelPendingAuth();
    let client;
    try {
      client = await this._ensureClient();
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
    const cleanPhone = String(phoneNumber || '').replace(/[^\d+]/g, '');
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      return { ok: false, error: 'Enter a valid phone number with country code (e.g. +85512345678).' };
    }
    try {
      const res = await client.sendCode({ apiId: this.apiId, apiHash: this.apiHash }, cleanPhone);
      this._pendingPhoneAuth = {
        phoneNumber: cleanPhone,
        phoneCodeHash: res.phoneCodeHash,
        isCodeViaApp: Boolean(res.isCodeViaApp)
      };
      return { ok: true, phoneNumber: cleanPhone, isCodeViaApp: Boolean(res.isCodeViaApp) };
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async submitPhoneCode(code) {
    if (!this._pendingPhoneAuth || !this.client) {
      return { ok: false, error: 'Request a login code first.' };
    }
    const cleanCode = String(code || '').replace(/\s+/g, '');
    if (!cleanCode) return { ok: false, error: 'Enter the verification code.' };
    try {
      const result = await this.client.invoke(new Api.auth.SignIn({
        phoneNumber: this._pendingPhoneAuth.phoneNumber,
        phoneCodeHash: this._pendingPhoneAuth.phoneCodeHash,
        phoneCode: cleanCode
      }));
      if (result instanceof Api.auth.AuthorizationSignUpRequired) {
        return { ok: false, error: 'This phone number does not have a Telegram account yet.' };
      }
      this.me = result.user;
      this._pendingPhoneAuth = null;
      await this._finishAuthSetup();
      return { ok: true, state: this.getAuthState() };
    } catch (err) {
      if (err && err.errorMessage === 'SESSION_PASSWORD_NEEDED') {
        const srp = await this.client.invoke(new Api.account.GetPassword());
        return { ok: false, needPassword: true, hint: srp.hint || '' };
      }
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async submitTwoFactorPassword(password) {
    if (!this.client) return { ok: false, error: 'Not connected.' };
    const pw = String(password || '');
    if (!pw) return { ok: false, error: 'Enter your 2FA password.' };
    try {
      const srp = await this.client.invoke(new Api.account.GetPassword());
      const check = await tgPassword.computeCheck(srp, pw);
      const { user } = await this.client.invoke(new Api.auth.CheckPassword({ password: check }));
      this.me = user;
      this._pendingPhoneAuth = null;
      await this._finishAuthSetup();
      return { ok: true, state: this.getAuthState() };
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
  }

  _entityKind(entity) {
    if (!entity) return 'private';
    if (entity instanceof Api.Channel) {
      return entity.broadcast ? 'channel' : 'group';
    }
    if (entity instanceof Api.Chat || entity instanceof Api.ChatForbidden) {
      return 'group';
    }
    return 'private';
  }

  _entityTitle(entity) {
    if (!entity) return 'Unknown';
    if (entity.title) return String(entity.title);
    const full = [entity.firstName, entity.lastName].filter(Boolean).join(' ').trim();
    if (full) return full;
    if (entity.username) return `@${entity.username}`;
    return `Chat ${entity.id || ''}`.trim();
  }

  async _resolveEntity(peerId) {
    const key = String(peerId);
    if (this.peerEntityCache.has(key)) return this.peerEntityCache.get(key);
    if (!this.client) throw new Error('Not connected');
    const idArg = /^-?\d+$/.test(key) ? bigInt(key) : key;
    const ent = await this.client.getEntity(idArg);
    if (ent) this.peerEntityCache.set(key, ent);
    return ent;
  }

  async ensureAvatar(peerId, entity) {
    const key = String(peerId);
    const existing = this._getCachedAvatarUrl(key);
    if (existing) return existing;
    if (!this.client) return '';
    try {
      const ent = entity || (await this._resolveEntity(key));
      if (!ent || !ent.photo || ent.photo instanceof Api.ChatPhotoEmpty || ent.photo instanceof Api.UserProfilePhotoEmpty) {
        return '';
      }
      const buf = await this.client.downloadProfilePhoto(ent, { isBig: false });
      if (buf && buf.length > 0) {
        const filePath = path.join(this.avatarDir, `${sanitizeName(key)}.jpg`);
        fs.writeFileSync(filePath, buf);
        return `file:///${filePath.replace(/\\/g, '/')}`;
      }
    } catch {}
    return '';
  }

  _formatUserStatus(entity) {
    if (!entity || !(entity instanceof Api.User)) return { online: false, statusText: '' };
    if (entity.bot) return { online: false, statusText: 'bot' };
    const st = entity.status;
    if (!st) return { online: false, statusText: 'last seen a long time ago' };
    const cls = st.className || '';
    if (cls === 'UserStatusOnline') return { online: true, statusText: 'online' };
    if (cls === 'UserStatusRecently') return { online: false, statusText: 'last seen recently' };
    if (cls === 'UserStatusLastWeek') return { online: false, statusText: 'last seen within a week' };
    if (cls === 'UserStatusLastMonth') return { online: false, statusText: 'last seen within a month' };
    if (cls === 'UserStatusOffline' && st.wasOnline) {
      const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - Number(st.wasOnline));
      if (diffSec < 60) return { online: false, statusText: 'last seen just now' };
      if (diffSec < 3600) {
        const mins = Math.floor(diffSec / 60);
        return { online: false, statusText: `last seen ${mins} minute${mins === 1 ? '' : 's'} ago` };
      }
      const d = new Date(Number(st.wasOnline) * 1000);
      const now = new Date();
      const tStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      if (d.toDateString() === now.toDateString()) {
        return { online: false, statusText: `last seen today at ${tStr}` };
      }
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      if (d.toDateString() === yest.toDateString()) {
        return { online: false, statusText: `last seen yesterday at ${tStr}` };
      }
      return { online: false, statusText: `last seen ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}` };
    }
    return { online: false, statusText: 'last seen recently' };
  }

  _decodeWaveform(buf, targetBars = 36) {
    if (!buf || !buf.length) return [];
    const bytes = Buffer.from(buf);
    const totalBits = bytes.length * 8;
    const rawCount = Math.floor(totalBits / 5);
    if (rawCount <= 0) return [];
    const raw = [];
    for (let i = 0; i < rawCount; i++) {
      const bitPos = i * 5;
      const byteIdx = Math.floor(bitPos / 8);
      const bitOff = bitPos % 8;
      let val = (bytes[byteIdx] || 0) >> bitOff;
      if (bitOff > 3 && byteIdx + 1 < bytes.length) {
        val |= (bytes[byteIdx + 1] << (8 - bitOff));
      }
      raw.push(Math.max(0.08, Math.min(1, (val & 31) / 31)));
    }
    const out = [];
    for (let i = 0; i < targetBars; i++) {
      const start = Math.floor((i * raw.length) / targetBars);
      const end = Math.max(start + 1, Math.floor(((i + 1) * raw.length) / targetBars));
      let sum = 0;
      for (let j = start; j < end && j < raw.length; j++) sum += raw[j];
      out.push(Number((sum / Math.max(1, end - start)).toFixed(2)));
    }
    return out;
  }

  _classifyMessageMedia(msg) {
    if (!msg || !msg.media) return null;
    const m = msg.media;
    const id = Number(msg.id || 0);

    if (m instanceof Api.MessageMediaPhoto && m.photo && !(m.photo instanceof Api.PhotoEmpty)) {
      return {
        mediaId: `photo:${m.photo.id}`,
        category: 'photos',
        fileName: `photo_${id}.jpg`,
        mimeType: 'image/jpeg',
        size: 0,
        label: `📷 photo_${id}.jpg`,
        hasThumb: Array.isArray(m.photo.sizes) && m.photo.sizes.length > 0
      };
    }

    if (m instanceof Api.MessageMediaDocument && m.document && !(m.document instanceof Api.DocumentEmpty)) {
      const doc = m.document;
      const mime = String(doc.mimeType || '').toLowerCase();
      let fileName = '';
      let isVideo = mime.startsWith('video/');
      let isAudio = mime.startsWith('audio/');
      let isVoice = false;
      let isGif = false;
      let isSticker = false;
      let duration = 0;
      let width = 0;
      let height = 0;
      let waveform = [];

      for (const attr of doc.attributes || []) {
        if (attr instanceof Api.DocumentAttributeFilename && attr.fileName) {
          fileName = attr.fileName;
        } else if (attr instanceof Api.DocumentAttributeVideo) {
          isVideo = true;
          duration = Number(attr.duration || 0);
          width = Number(attr.w || 0);
          height = Number(attr.h || 0);
        } else if (attr instanceof Api.DocumentAttributeAnimated) {
          isVideo = true;
          isGif = true;
        } else if (attr instanceof Api.DocumentAttributeAudio) {
          isAudio = true;
          isVoice = Boolean(attr.voice);
          duration = Number(attr.duration || 0);
          if (attr.waveform) {
            waveform = this._decodeWaveform(attr.waveform, 36);
          }
        } else if (attr instanceof Api.DocumentAttributeSticker) {
          isSticker = true;
        } else if (attr instanceof Api.DocumentAttributeImageSize) {
          width = Number(attr.w || 0);
          height = Number(attr.h || 0);
        }
      }

      let category = 'files';
      if (isSticker) category = 'photos';
      else if (isVideo) category = 'videos';
      else if (isAudio) category = 'audio';
      else if (mime.startsWith('image/')) category = 'photos';

      if (!fileName) {
        const ext = mime.split('/')[1] ? `.${mime.split('/')[1].split(';')[0]}` : '';
        fileName = `${category === 'videos' ? 'video' : category === 'audio' ? (isVoice ? 'voice' : 'audio') : category === 'photos' ? 'image' : 'file'}_${id}${ext}`;
      }

      const icon = category === 'photos' ? '📷' : category === 'videos' ? '🎬' : category === 'audio' ? (isVoice ? '🎤' : '🎵') : '📎';
      return {
        mediaId: `doc:${doc.id}`,
        category,
        fileName,
        mimeType: mime || 'application/octet-stream',
        size: Number(doc.size || 0),
        duration,
        width,
        height,
        isVoice,
        isGif,
        isSticker,
        waveform,
        label: `${icon} ${fileName}`,
        hasThumb: Array.isArray(doc.thumbs) && doc.thumbs.length > 0
      };
    }

    return null;
  }

  _senderNameFromMsg(msg, peerId) {
    if (!msg) return '';
    if (msg.out) return 'You';
    if (msg.postAuthor) return String(msg.postAuthor);
    if (msg.sender) return this._entityTitle(msg.sender);
    if (msg.fromId) {
      try {
        const sId = String(tgUtils.getPeerId(msg.fromId));
        const ent = this.peerEntityCache.get(sId);
        if (ent) return this._entityTitle(ent);
      } catch {}
    }
    if (Number(peerId) > 0) {
      const ent = this.peerEntityCache.get(String(peerId));
      if (ent) return this._entityTitle(ent);
    }
    return '';
  }

  _getCachedThumbUrl(peerId, msgId, mediaId) {
    const cleanId = sanitizeName(`${peerId}_${msgId}_${mediaId || ''}`);
    const p = path.join(this.mediaCacheDir, `thumb_${cleanId}.jpg`);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) {
      return { filePath: p, url: `file:///${p.replace(/\\/g, '/')}` };
    }
    return null;
  }

  _getCachedMediaFile(peerId, msgId, mediaId, fileName) {
    const cleanId = sanitizeName(`${peerId}_${msgId}_${mediaId || ''}_${fileName || 'file'}`);
    const p = path.join(this.mediaCacheDir, cleanId);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) {
      return { filePath: p, url: `file:///${p.replace(/\\/g, '/')}` };
    }
    return null;
  }

  _snapshotMessage(peerId, msg) {
    if (!peerId || !msg || msg instanceof Api.MessageEmpty || msg instanceof Api.MessageService) return null;
    const pKey = String(peerId);
    const mid = Number(msg.id || 0);
    if (!mid) return null;
    const key = `${pKey}:${mid}`;
    this.msgObjectCache.set(key, msg);
    if (this.msgObjectCache.size > 6000) {
      const first = this.msgObjectCache.keys().next().value;
      if (first) this.msgObjectCache.delete(first);
    }
    if (!pKey.startsWith('-100')) {
      this.msgIdToPeer.set(mid, pKey);
    }

    const mediaInfo = this._classifyMessageMedia(msg);
    const prev = this.msgSnapshots.get(key);
    const thumbCached = mediaInfo ? this._getCachedThumbUrl(pKey, mid, mediaInfo.mediaId) : null;
    const fullCached = mediaInfo ? this._getCachedMediaFile(pKey, mid, mediaInfo.mediaId, mediaInfo.fileName) : null;

    const snap = {
      peerId: pKey,
      mid,
      text: String(msg.message || ''),
      senderName: this._senderNameFromMsg(msg, pKey) || (prev && prev.senderName) || '',
      out: Boolean(msg.out),
      date: Number(msg.date || 0) * 1000 || (prev && prev.date) || Date.now(),
      mediaId: mediaInfo ? mediaInfo.mediaId : '',
      mediaLabel: mediaInfo ? mediaInfo.label : '',
      mediaCategory: mediaInfo ? mediaInfo.category : '',
      mediaName: mediaInfo ? mediaInfo.fileName : '',
      mediaMime: mediaInfo ? mediaInfo.mimeType : '',
      thumbDataUrl: (prev && prev.thumbDataUrl) || '',
      thumbPath: (thumbCached && thumbCached.filePath) || (prev && prev.thumbPath) || '',
      mediaPath: (fullCached && fullCached.filePath) || (prev && prev.mediaPath) || ''
    };
    this.msgSnapshots.set(key, snap);
    if (this.msgSnapshots.size > 15000) {
      const first = this.msgSnapshots.keys().next().value;
      if (first) this.msgSnapshots.delete(first);
    }
    return snap;
  }

  async _cacheMediaForHistory(snap, msg) {
    if (!snap || !msg || !this.client) return;
    const info = this._classifyMessageMedia(msg);
    if (!info) return;

    // 1) Cache thumbnail quickly
    if (!snap.thumbDataUrl && info.hasThumb) {
      try {
        const thumbCount = msg.media instanceof Api.MessageMediaPhoto
          ? (msg.media.photo.sizes || []).length
          : ((msg.media.document && msg.media.document.thumbs) || []).length;
        const thumbIdx = thumbCount > 1 ? 1 : 0;
        const buf = await this.client.downloadMedia(msg, { thumb: thumbIdx });
        if (buf && buf.length > 0 && buf.length < 220000) {
          snap.thumbDataUrl = `data:image/jpeg;base64,${Buffer.from(buf).toString('base64')}`;
          const thumbFile = path.join(this.mediaCacheDir, `thumb_${sanitizeName(`${snap.peerId}_${snap.mid}_${info.mediaId}`)}.jpg`);
          fs.writeFileSync(thumbFile, buf);
          snap.thumbPath = thumbFile;
        }
      } catch {}
    }

    // 2) Cache media file (photos & <= 15 MB videos/files/audio) into history media vault
    if (!snap.mediaPath && (!info.size || info.size <= 15 * 1024 * 1024)) {
      const tok = `hist:${snap.peerId}:${snap.mid}:${info.mediaId}`;
      if (this.mediaDownloadInFlight.has(tok)) return;
      this.mediaDownloadInFlight.add(tok);
      try {
        const buf = await this.client.downloadMedia(msg, {});
        if (buf && buf.length > 0) {
          const saved = this.historyStore.saveMediaBuffer(`${snap.peerId}:${snap.mid}`, info.fileName, buf);
          if (saved && saved.ok) {
            snap.mediaPath = saved.mediaPath;
          }
          if (!snap.thumbDataUrl && info.category === 'photos' && buf.length < 220000) {
            snap.thumbDataUrl = `data:${info.mimeType};base64,${Buffer.from(buf).toString('base64')}`;
          }
        }
      } catch {} finally {
        this.mediaDownloadInFlight.delete(tok);
      }
    }
  }

  _serializeMessage(peerId, msg) {
    if (!msg || msg instanceof Api.MessageEmpty) return null;
    const pKey = String(peerId);
    if (msg instanceof Api.MessageService) {
      return {
        id: Number(msg.id),
        service: true,
        date: Number(msg.date || 0) * 1000,
        text: msg.action ? msg.action.className.replace(/^MessageAction/, '') : 'Service message'
      };
    }

    const snap = this._snapshotMessage(pKey, msg);
    const info = this._classifyMessageMedia(msg);
    const cachedThumb = info ? this._getCachedThumbUrl(pKey, msg.id, info.mediaId) : null;
    const cachedFile = info ? this._getCachedMediaFile(pKey, msg.id, info.mediaId, info.fileName) : null;

    let reactions = [];
    if (msg.reactions && Array.isArray(msg.reactions.results)) {
      reactions = msg.reactions.results.map((r) => ({
        emoji: r.reaction && r.reaction.emoticon ? r.reaction.emoticon : '👍',
        count: Number(r.count || 0),
        chosen: Boolean(r.chosenOrder !== undefined && r.chosenOrder !== null)
      }));
    }

    let replyToMsgId = 0;
    let replyPreview = null;
    if (msg.replyTo && msg.replyTo.replyToMsgId) {
      replyToMsgId = Number(msg.replyTo.replyToMsgId);
      const refSnap = this.msgSnapshots.get(`${pKey}:${replyToMsgId}`);
      if (refSnap) {
        let thumbUrl = '';
        if (refSnap.thumbPath && fs.existsSync(refSnap.thumbPath)) {
          thumbUrl = `file:///${refSnap.thumbPath.replace(/\\/g, '/')}`;
        } else if (refSnap.thumbDataUrl) {
          thumbUrl = refSnap.thumbDataUrl;
        }
        const mediaText = refSnap.mediaCategory === 'photos'
          ? 'Photo'
          : refSnap.mediaCategory === 'videos'
            ? 'Video'
            : refSnap.mediaCategory === 'audio'
              ? 'Voice message'
              : (refSnap.mediaName || refSnap.mediaLabel || '(media)');
        replyPreview = {
          id: replyToMsgId,
          sender: refSnap.senderName || 'Message',
          text: refSnap.text || mediaText,
          thumbUrl
        };
      }
    }

    let customEmojis = [];
    if (Array.isArray(msg.entities)) {
      customEmojis = msg.entities
        .filter((e) => e && (e instanceof Api.MessageEntityCustomEmoji || e.className === 'MessageEntityCustomEmoji') && e.documentId != null)
        .map((e) => ({
          id: String(e.documentId),
          offset: Number(e.offset || 0),
          length: Number(e.length || 0)
        }));
    }

    return {
      id: Number(msg.id),
      peerId: pKey,
      groupedId: msg.groupedId != null ? String(msg.groupedId) : '',
      date: Number(msg.date || 0) * 1000,
      editDate: msg.editDate ? Number(msg.editDate) * 1000 : 0,
      out: Boolean(msg.out),
      senderName: (snap && snap.senderName) || '',
      text: String(msg.message || ''),
      customEmojis,
      views: msg.views ? Number(msg.views) : 0,
      forwards: msg.forwards ? Number(msg.forwards) : 0,
      noforwards: Boolean(msg.noforwards),
      replyToMsgId,
      replyPreview,
      reactions,
      media: info
        ? {
            ...info,
            thumbUrl: (cachedThumb && cachedThumb.url) || '',
            fileUrl: (cachedFile && cachedFile.url) || '',
            filePath: (cachedFile && cachedFile.filePath) || ''
          }
        : null
    };
  }

  _parseDialogsResponse(r, folderIdOverride, seen) {
    const out = [];
    const rawDialogs = Array.isArray(r && r.dialogs) ? r.dialogs : [];
    if (!rawDialogs.length) return { out, rawDialogs, lastPagedDialog: null, lastPagedMsg: null };

    const entities = new Map();
    for (const entity of [...(r.users || []), ...(r.chats || [])]) {
      if (!entity || entity instanceof Api.UserEmpty || entity instanceof Api.ChatEmpty) continue;
      try {
        entities.set(String(tgUtils.getPeerId(entity)), entity);
      } catch {}
    }

    const messages = new Map();
    for (const m of r.messages || []) {
      if (!m || m instanceof Api.MessageEmpty || !m.peerId) continue;
      try {
        if (typeof m._finishInit === 'function') {
          m._finishInit(this.client, entities, undefined);
        }
      } catch {}
      try {
        const mp = String(tgUtils.getPeerId(m.peerId));
        messages.set(`${mp}:${m.id}`, m);
      } catch {}
    }

    let lastPagedDialog = null;
    let lastPagedMsg = null;

    for (const d of rawDialogs) {
      if (!d || d instanceof Api.DialogFolder || !d.peer) continue;
      let peerId = '';
      try {
        peerId = String(tgUtils.getPeerId(d.peer));
      } catch {
        continue;
      }
      if (!peerId || seen.has(peerId)) continue;
      const ent = entities.get(peerId);
      if (!ent) continue;

      seen.add(peerId);
      this.peerEntityCache.set(peerId, ent);

      const lastMsg = messages.get(`${peerId}:${d.topMessage}`) || null;
      if (lastMsg) {
        lastPagedDialog = { peerId, ent };
        lastPagedMsg = lastMsg;
        this._snapshotMessage(peerId, lastMsg);
      }

      const kind = this._entityKind(ent);
      const title = String(this._entityTitle(ent));
      const noforwards = Boolean(ent && ent.noforwards);
      this.dialogMetaCache.set(peerId, { title, kind, noforwards });

      const lastInfo = lastMsg ? this._classifyMessageMedia(lastMsg) : null;
      const lastText = lastMsg
        ? (lastMsg.message ? String(lastMsg.message) : (lastInfo ? lastInfo.label : ''))
        : '';

      const notify = d.notifySettings;
      const muted = Boolean(notify && notify.muteUntil && Number(notify.muteUntil) > Math.floor(Date.now() / 1000));
      const actualFolderId = folderIdOverride !== null && folderIdOverride !== undefined
        ? (folderIdOverride === 1 ? 1 : Number(d.folderId || 0))
        : Number(d.folderId || 0);
      const isBot = Boolean(ent instanceof Api.User && ent.bot);
      const isContact = Boolean(ent instanceof Api.User && !ent.bot && (ent.contact || ent.mutualContact));
      const presence = this._formatUserStatus(ent);

      out.push({
        peerId,
        title,
        kind,
        isBot,
        isContact,
        online: presence.online,
        statusText: presence.statusText,
        archived: actualFolderId === 1,
        folderId: actualFolderId,
        pinned: Boolean(d.pinned),
        unreadCount: Number(d.unreadCount || 0),
        muted,
        noforwards,
        canSend: !(ent instanceof Api.Channel && ent.broadcast && !ent.creator && !(ent.adminRights && ent.adminRights.postMessages)),
        isChannel: Boolean(ent instanceof Api.Channel && ent.broadcast),
        premium: Boolean(ent && ent.premium),
        verified: Boolean(ent && ent.verified),
        scam: Boolean(ent && ent.scam),
        fake: Boolean(ent && ent.fake),
        emojiStatusId: this._extractEmojiStatusId(ent),
        membersCount: Number((ent && ent.participantsCount) || 0),
        username: ent && ent.username ? `@${ent.username}` : '',
        date: lastMsg && lastMsg.date ? Number(lastMsg.date) * 1000 : 0,
        lastMessage: lastText,
        lastSender: lastMsg && !lastMsg.out && kind !== 'private' ? this._senderNameFromMsg(lastMsg, peerId) : (lastMsg && lastMsg.out ? 'You' : ''),
        avatarUrl: this._getCachedAvatarUrl(peerId)
      });
    }

    return { out, rawDialogs, lastPagedDialog, lastPagedMsg };
  }

  async _fetchDialogBucket(folderId, maxLimit, seen) {
    const out = [];
    let offsetDate = 0;
    let offsetId = 0;
    let offsetPeer = new Api.InputPeerEmpty();
    let excludePinned = false;

    while (out.length < maxLimit) {
      const chunkLimit = Math.min(100, maxLimit - out.length);
      const r = await this.client.invoke(new Api.messages.GetDialogs({
        offsetDate,
        offsetId,
        offsetPeer,
        limit: chunkLimit,
        hash: bigInt.zero,
        excludePinned,
        folderId
      }));

      if (!r || r instanceof Api.messages.DialogsNotModified) break;
      const parsed = this._parseDialogsResponse(r, folderId, seen);
      if (!parsed.rawDialogs.length) break;
      out.push(...parsed.out);

      if (!(r instanceof Api.messages.DialogsSlice) || parsed.rawDialogs.length < chunkLimit) break;
      if (!parsed.lastPagedDialog || !parsed.lastPagedMsg || !parsed.lastPagedMsg.date) break;
      try {
        offsetPeer = tgUtils.getInputPeer(parsed.lastPagedDialog.ent);
        offsetId = Number(parsed.lastPagedMsg.id || 0);
        offsetDate = Number(parsed.lastPagedMsg.date || 0);
        excludePinned = true;
      } catch {
        break;
      }
    }

    return out;
  }

  async _fetchMissingFolderPeers(seen) {
    const out = [];
    if (!this._folderInputPeers || !this._folderInputPeers.size) return out;
    const missing = [];
    for (const [peerId, inputPeer] of this._folderInputPeers.entries()) {
      if (!seen.has(peerId) && inputPeer) {
        missing.push({ peerId, inputPeer });
      }
    }
    if (!missing.length) return out;

    const batchSize = 50;
    for (let i = 0; i < missing.length; i += batchSize) {
      const batch = missing.slice(i, i + batchSize);
      try {
        const r = await this.client.invoke(new Api.messages.GetPeerDialogs({
          peers: batch.map((x) => new Api.InputDialogPeer({ peer: x.inputPeer }))
        }));
        const parsed = this._parseDialogsResponse(r, null, seen);
        out.push(...parsed.out);
      } catch {
        // Retry individually so a single inaccessible/left chat never blocks the rest
        for (const item of batch) {
          if (seen.has(item.peerId)) continue;
          try {
            const r = await this.client.invoke(new Api.messages.GetPeerDialogs({
              peers: [new Api.InputDialogPeer({ peer: item.inputPeer })]
            }));
            const parsed = this._parseDialogsResponse(r, null, seen);
            out.push(...parsed.out);
          } catch {}
        }
      }
    }
    return out;
  }

  async getDialogs(limit = 400) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const safeLimit = Math.max(20, Math.min(800, Number(limit) || 400));
    const seen = new Set();

    // Ensure folder peer list is loaded so explicitly added/pinned chats are never missed
    if (!this._folderCacheAt || Date.now() - this._folderCacheAt > 15000) {
      try { await this.getFolders(); } catch {}
    }

    const out = await this._fetchDialogBucket(0, safeLimit, seen);

    // Fetch archived chats separately without letting errors break the main list
    try {
      const archived = await this._fetchDialogBucket(1, 200, seen);
      if (archived.length) out.push(...archived);
    } catch {}

    // Explicitly fetch any chat added or pinned to a folder that wasn't in the top buckets
    try {
      const extra = await this._fetchMissingFolderPeers(seen);
      if (extra.length) out.push(...extra);
    } catch {}

    // Lazily warm avatars in background without blocking initial dialog list render
    setImmediate(async () => {
      for (const item of out.slice(0, 35)) {
        if (!item.avatarUrl) {
          const url = await this.ensureAvatar(item.peerId);
          if (url) {
            this.onEvent('tgkid:avatar-updated', { peerId: item.peerId, avatarUrl: url });
          }
        }
      }
    });

    return { ok: true, dialogs: out };
  }

  async getFolders() {
    if (!this.client || !this.authorized) return { ok: true, folders: [] };
    try {
      if (!this.me) {
        try { this.me = await this.client.getMe(); } catch {}
      }
      const res = await this.client.invoke(new Api.messages.GetDialogFilters());
      const filters = Array.isArray(res && res.filters) ? res.filters : (Array.isArray(res) ? res : []);
      const meId = this.me && this.me.id ? String(this.me.id) : '';
      const peerIdOf = (p) => {
        if (!p) return '';
        if (p instanceof Api.InputPeerSelf || p.className === 'InputPeerSelf') return meId;
        return String(tgUtils.getPeerId(p));
      };
      const folders = [];
      const nextPeerMap = new Map();

      for (const f of filters) {
        if (
          f &&
          (f instanceof Api.DialogFilter ||
            f instanceof Api.DialogFilterChatlist ||
            f.className === 'DialogFilter' ||
            f.className === 'DialogFilterChatlist')
        ) {
          const includeIds = new Set();
          const pinnedIds = [];
          const excludeIds = new Set();
          for (const p of f.pinnedPeers || []) {
            try {
              const id = peerIdOf(p);
              if (id) {
                includeIds.add(id);
                if (!pinnedIds.includes(id)) pinnedIds.push(id);
                nextPeerMap.set(id, p);
              }
            } catch {}
          }
          for (const p of f.includePeers || []) {
            try {
              const id = peerIdOf(p);
              if (id) {
                includeIds.add(id);
                nextPeerMap.set(id, p);
              }
            } catch {}
          }
          for (const p of f.excludePeers || []) {
            try {
              const id = peerIdOf(p);
              if (id) excludeIds.add(id);
            } catch {}
          }
          folders.push({
            id: Number(f.id),
            title: String((f.title && f.title.text) || f.title || 'Folder'),
            contacts: Boolean(f.contacts),
            nonContacts: Boolean(f.nonContacts),
            groups: Boolean(f.groups),
            broadcasts: Boolean(f.broadcasts),
            bots: Boolean(f.bots),
            excludeMuted: Boolean(f.excludeMuted),
            excludeRead: Boolean(f.excludeRead),
            excludeArchived: Boolean(f.excludeArchived),
            pinnedIds,
            includeIds: Array.from(includeIds),
            excludeIds: Array.from(excludeIds)
          });
        }
      }
      this._folderInputPeers = nextPeerMap;
      this._folderCacheAt = Date.now();
      return { ok: true, folders };
    } catch {
      return { ok: true, folders: [] };
    }
  }

  async getMessages({ peerId, offsetId = 0, limit = 50 }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    const opts = { limit };
    if (offsetId > 0) opts.offsetId = Number(offsetId);

    const msgs = await this.client.getMessages(ent, opts);
    // Snapshot fetched messages first so reply previews resolve within the same page
    for (const m of msgs) {
      this._snapshotMessage(peerId, m);
    }

    // Batch-fetch any replied-to messages not yet in snapshot cache
    const missingReplyIds = Array.from(new Set(
      msgs
        .map((m) => (m && m.replyTo && m.replyTo.replyToMsgId ? Number(m.replyTo.replyToMsgId) : 0))
        .filter((rid) => rid > 0 && !this.msgSnapshots.has(`${peerId}:${rid}`))
    )).slice(0, 30);
    if (missingReplyIds.length) {
      try {
        const refMsgs = await this.client.getMessages(ent, { ids: missingReplyIds });
        for (const rm of refMsgs || []) {
          if (rm) this._snapshotMessage(peerId, rm);
        }
      } catch {}
    }

    const items = [];
    for (const m of msgs) {
      const serialized = this._serializeMessage(peerId, m);
      if (serialized) items.push(serialized);
    }

    let pinnedMsg = null;
    if (offsetId === 0) {
      try {
        const pinned = await this.client.getMessages(ent, { filter: new Api.InputMessagesFilterPinned(), limit: 1 });
        if (pinned && pinned[0]) {
          pinnedMsg = this._serializeMessage(peerId, pinned[0]);
        }
      } catch {}
    }

    // Ghost Mode: only mark read when Ghost Mode is OFF
    if (this.ghostMode) {
      this._recordBlocked('readHistory');
    } else if (offsetId === 0) {
      try { await this.client.markAsRead(ent); } catch {}
    }

    // Background-cache thumbnails + recent media for deleted/edited protection
    setImmediate(async () => {
      for (const m of msgs.slice(0, 18)) {
        const snap = this.msgSnapshots.get(`${peerId}:${m.id}`);
        if (snap && snap.mediaId) {
          await this._cacheMediaForHistory(snap, m);
        }
      }
    });

    items.reverse(); // chronological oldest -> newest
    const presence = this._formatUserStatus(ent);
    const baseMeta = this.dialogMetaCache.get(String(peerId)) || {
      title: this._entityTitle(ent),
      kind: this._entityKind(ent),
      noforwards: Boolean(ent && ent.noforwards)
    };
    return {
      ok: true,
      messages: items,
      pinnedMsg,
      meta: {
        ...baseMeta,
        online: presence.online,
        statusText: presence.statusText
      }
    };
  }

  async searchMessages({ peerId, query, limit = 40 }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    const msgs = await this.client.getMessages(ent, { search: String(query || ''), limit });
    const items = msgs.map((m) => this._serializeMessage(peerId, m)).filter(Boolean).reverse();
    return { ok: true, messages: items };
  }

  async downloadMessageMedia({ peerId, msgId, thumbOnly = false }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const pKey = String(peerId);
    const key = `${pKey}:${msgId}`;
    let msg = this.msgObjectCache.get(key);
    if (!msg) {
      const ent = await this._resolveEntity(pKey);
      const list = await this.client.getMessages(ent, { ids: [Number(msgId)] });
      msg = list && list[0];
      if (msg) this._snapshotMessage(pKey, msg);
    }
    if (!msg || !msg.media) return { ok: false, error: 'Media not found' };

    const info = this._classifyMessageMedia(msg);
    if (!info) return { ok: false, error: 'Unsupported media' };

    if (thumbOnly) {
      const existing = this._getCachedThumbUrl(pKey, msgId, info.mediaId);
      if (existing) return { ok: true, url: existing.url, filePath: existing.filePath };

      const tok = `thumb:${key}`;
      if (this.mediaDownloadInFlight.has(tok)) return await this.mediaDownloadInFlight.get(tok);

      const p = (async () => {
        try {
          const thumbCount = msg.media instanceof Api.MessageMediaPhoto
            ? (msg.media.photo.sizes || []).length
            : ((msg.media.document && msg.media.document.thumbs) || []).length;
          const thumbIdx = thumbCount > 1 ? 1 : 0;
          const buf = await this.client.downloadMedia(msg, { thumb: thumbIdx });
          if (!buf || !buf.length) return { ok: false };
          const filePath = path.join(this.mediaCacheDir, `thumb_${sanitizeName(`${pKey}_${msgId}_${info.mediaId}`)}.jpg`);
          fs.writeFileSync(filePath, buf);
          const snap = this.msgSnapshots.get(key);
          if (snap && buf.length < 220000) {
            snap.thumbDataUrl = `data:image/jpeg;base64,${Buffer.from(buf).toString('base64')}`;
            snap.thumbPath = filePath;
          }
          return { ok: true, url: `file:///${filePath.replace(/\\/g, '/')}`, filePath };
        } catch {
          return { ok: false };
        } finally {
          this.mediaDownloadInFlight.delete(tok);
        }
      })();
      this.mediaDownloadInFlight.set(tok, p);
      return await p;
    }

    const existing = this._getCachedMediaFile(pKey, msgId, info.mediaId, info.fileName);
    if (existing) return { ok: true, url: existing.url, filePath: existing.filePath, info };

    const tok = `full:${key}`;
    if (this.mediaDownloadInFlight.has(tok)) return await this.mediaDownloadInFlight.get(tok);

    const p = (async () => {
      try {
        const buf = await this.client.downloadMedia(msg, {});
        if (!buf || !buf.length) return { ok: false, error: 'Empty media download' };
        const filePath = path.join(this.mediaCacheDir, sanitizeName(`${pKey}_${msgId}_${info.mediaId}_${info.fileName}`));
        fs.writeFileSync(filePath, buf);
        const snap = this.msgSnapshots.get(key);
        if (snap && !snap.mediaPath && buf.length <= 25 * 1024 * 1024) {
          const saved = this.historyStore.saveMediaBuffer(key, info.fileName, buf);
          if (saved && saved.ok) snap.mediaPath = saved.mediaPath;
        }
        return { ok: true, url: `file:///${filePath.replace(/\\/g, '/')}`, filePath, info };
      } catch (err) {
        return { ok: false, error: String((err && err.message) || err) };
      } finally {
        this.mediaDownloadInFlight.delete(tok);
      }
    })();
    this.mediaDownloadInFlight.set(tok, p);
    return await p;
  }

  async markAsRead(peerId) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    await this.client.markAsRead(ent);
    return { ok: true };
  }

  async sendMessage({ peerId, text, replyTo = 0 }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    const opts = { message: String(text || '') };
    if (replyTo > 0) opts.replyTo = Number(replyTo);
    const sent = await this.client.sendMessage(ent, opts);
    return { ok: true, message: this._serializeMessage(peerId, sent) };
  }

  async sendFile({ peerId, filePath, caption = '', replyTo = 0 }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    const opts = { file: filePath, caption: String(caption || '') };
    if (replyTo > 0) opts.replyTo = Number(replyTo);
    const sent = await this.client.sendFile(ent, opts);
    return { ok: true, message: this._serializeMessage(peerId, sent) };
  }

  async editMessage({ peerId, msgId, text }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    const edited = await this.client.editMessage(ent, { message: Number(msgId), text: String(text || '') });
    return { ok: true, message: this._serializeMessage(peerId, edited) };
  }

  async deleteMessages({ peerId, msgIds, revoke = true }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    await this.client.deleteMessages(ent, msgIds.map(Number), { revoke: Boolean(revoke) });
    return { ok: true };
  }

  async toggleMute({ peerId, mute }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const ent = await this._resolveEntity(peerId);
    const inputPeer = await this.client.getInputEntity(ent);
    await this.client.invoke(new Api.account.UpdateNotifySettings({
      peer: new Api.InputNotifyPeer({ peer: inputPeer }),
      settings: new Api.InputPeerNotifySettings({
        muteUntil: mute ? 2147483647 : 0
      })
    }));
    return { ok: true, muted: Boolean(mute) };
  }

  async getContacts() {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const res = await this.client.invoke(new Api.contacts.GetContacts({ hash: bigInt.zero }));
    const users = Array.isArray(res && res.users) ? res.users : [];
    const contacts = [];
    for (const u of users) {
      if (!u || u instanceof Api.UserEmpty || u.deleted) continue;
      const peerId = String(u.id);
      this.peerEntityCache.set(peerId, u);
      const name = this._entityTitle(u);
      contacts.push({
        peerId,
        name,
        username: u.username ? `@${u.username}` : '',
        phone: u.phone ? `+${u.phone}` : '',
        online: Boolean(u.status && u.status.className === 'UserStatusOnline'),
        lastSeen: u.status && u.status.wasOnline ? Number(u.status.wasOnline) * 1000 : 0,
        avatarUrl: this._getCachedAvatarUrl(peerId)
      });
    }
    contacts.sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, contacts };
  }

  async createGroup({ title, userIds = [] }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return { ok: false, error: 'Enter a group name.' };
    try {
      const users = [];
      for (const uid of userIds) {
        try {
          const ent = await this._resolveEntity(uid);
          if (ent) users.push(await this.client.getInputEntity(ent));
        } catch {}
      }
      const res = await this.client.invoke(new Api.messages.CreateChat({
        title: cleanTitle,
        users
      }));
      const chats = (res && res.updates && res.updates.chats) || (res && res.chats) || [];
      const created = chats[0];
      const peerId = created ? String(tgUtils.getPeerId(created)) : '';
      if (created && peerId) this.peerEntityCache.set(peerId, created);
      return { ok: true, peerId, title: cleanTitle };
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async createChannel({ title, about = '' }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return { ok: false, error: 'Enter a channel name.' };
    try {
      const res = await this.client.invoke(new Api.channels.CreateChannel({
        title: cleanTitle,
        about: String(about || '').trim(),
        broadcast: true
      }));
      const chats = (res && res.chats) || [];
      const created = chats[0];
      const peerId = created ? String(tgUtils.getPeerId(created)) : '';
      if (created && peerId) this.peerEntityCache.set(peerId, created);
      return { ok: true, peerId, title: cleanTitle };
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
  }

  _getCachedEmojiFile(docId) {
    const clean = sanitizeName(String(docId));
    for (const [ext, isVideo] of [['.webp', false], ['.png', false], ['.jpg', false], ['.webm', true]]) {
      const p = path.join(this.emojiCacheDir, `${clean}${ext}`);
      if (fs.existsSync(p) && fs.statSync(p).size > 0) {
        return { url: `file:///${p.replace(/\\/g, '/')}`, isVideo, filePath: p };
      }
    }
    return null;
  }

  async getCustomEmojis(docIds = []) {
    if (!this.client || !this.authorized) return { ok: true, emojis: {} };
    const unique = Array.from(new Set((Array.isArray(docIds) ? docIds : []).map((x) => String(x || '').trim()).filter((x) => /^\d+$/.test(x))));
    const emojis = {};
    const toFetch = [];

    for (const id of unique) {
      if (this.emojiMetaCache.has(id)) {
        emojis[id] = this.emojiMetaCache.get(id);
        continue;
      }
      const cached = this._getCachedEmojiFile(id);
      if (cached) {
        const entry = { id, url: cached.url, isVideo: cached.isVideo, alt: '' };
        this.emojiMetaCache.set(id, entry);
        emojis[id] = entry;
      } else {
        toFetch.push(id);
      }
    }

    const batchSize = 50;
    for (let i = 0; i < toFetch.length; i += batchSize) {
      const chunk = toFetch.slice(i, i + batchSize);
      try {
        const docs = await this.client.invoke(new Api.messages.GetCustomEmojiDocuments({
          documentId: chunk.map((id) => bigInt(id))
        }));
        for (const doc of docs || []) {
          if (!doc || doc instanceof Api.DocumentEmpty) continue;
          const id = String(doc.id);
          const mime = String(doc.mimeType || '').toLowerCase();
          let alt = '';
          for (const attr of doc.attributes || []) {
            if (attr && (attr instanceof Api.DocumentAttributeCustomEmoji || attr instanceof Api.DocumentAttributeSticker) && attr.alt) {
              alt = String(attr.alt);
              break;
            }
          }
          let url = '';
          let isVideo = false;
          try {
            if (mime === 'image/webp' || mime === 'image/png') {
              const buf = await this.client.downloadMedia(doc, {});
              if (buf && buf.length > 0 && buf.length < 512 * 1024) {
                const ext = mime === 'image/png' ? '.png' : '.webp';
                const fp = path.join(this.emojiCacheDir, `${sanitizeName(id)}${ext}`);
                fs.writeFileSync(fp, buf);
                url = `file:///${fp.replace(/\\/g, '/')}`;
              }
            } else if (mime === 'video/webm') {
              const buf = await this.client.downloadMedia(doc, {});
              if (buf && buf.length > 0 && buf.length < 1024 * 1024) {
                const fp = path.join(this.emojiCacheDir, `${sanitizeName(id)}.webm`);
                fs.writeFileSync(fp, buf);
                url = `file:///${fp.replace(/\\/g, '/')}`;
                isVideo = true;
              }
            } else if (Array.isArray(doc.thumbs) && doc.thumbs.length) {
              // Download static thumbnail for TGS/Lottie animated custom emoji
              const thumbSize = doc.thumbs.find((t) => t && t.className === 'PhotoSize') || doc.thumbs[0];
              if (thumbSize) {
                const buf = await this.client.downloadMedia(doc, { thumb: thumbSize });
                if (buf && buf.length > 0) {
                  const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF';
                  const fp = path.join(this.emojiCacheDir, `${sanitizeName(id)}${isWebp ? '.webp' : '.jpg'}`);
                  fs.writeFileSync(fp, buf);
                  url = `file:///${fp.replace(/\\/g, '/')}`;
                }
              }
            }
          } catch {}
          const entry = { id, url, isVideo, alt };
          this.emojiMetaCache.set(id, entry);
          emojis[id] = entry;
        }
      } catch {}
    }

    return { ok: true, emojis };
  }

  async getDefaultEmojiStatuses() {
    if (!this.client || !this.authorized) return { ok: false, error: 'Not logged in', statuses: [] };
    try {
      const res = await this.client.invoke(new Api.account.GetDefaultEmojiStatuses({ hash: bigInt.zero }));
      const raw = Array.isArray(res && res.statuses) ? res.statuses : [];
      const ids = raw
        .filter((s) => s && s.documentId != null)
        .map((s) => String(s.documentId))
        .slice(0, 60);
      const docRes = await this.getCustomEmojis(ids);
      const map = (docRes && docRes.emojis) || {};
      const statuses = ids.map((id) => map[id] || { id, url: '', isVideo: false, alt: '⭐' });
      return { ok: true, statuses };
    } catch (err) {
      return { ok: false, error: humanAuthError(err), statuses: [] };
    }
  }

  async setEmojiStatus({ documentId = '', until = 0 }) {
    if (!this.client || !this.authorized) return { ok: false, error: 'Not logged in' };
    try {
      const idStr = String(documentId || '').trim();
      let emojiStatus;
      if (!idStr) {
        emojiStatus = new Api.EmojiStatusEmpty();
      } else {
        const args = { documentId: bigInt(idStr) };
        if (Number(until) > 0) args.until = Number(until);
        emojiStatus = new Api.EmojiStatus(args);
      }
      await this.client.invoke(new Api.account.UpdateEmojiStatus({ emojiStatus }));
      try {
        this.me = await this.client.getMe();
      } catch {}
      return { ok: true, emojiStatusId: idStr, state: this.getAuthState() };
    } catch (err) {
      const raw = String((err && (err.errorMessage || err.message)) || err || '');
      if (raw.includes('PREMIUM_ACCOUNT_REQUIRED')) {
        return { ok: false, error: 'Telegram Premium is required to set a custom emoji status on your Telegram account.' };
      }
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async getProfile(peerId) {
    if (!this.client || !this.authorized) return { ok: false, error: 'Not logged in' };
    try {
      const isMe = !peerId || (this.me && String(peerId) === String(this.me.id));
      const ent = isMe
        ? (this.me || (await this.client.getMe()))
        : await this._resolveEntity(peerId);
      if (!ent) return { ok: false, error: 'Profile not found.' };

      const pid = String(tgUtils.getPeerId(ent));
      const kind = this._entityKind(ent);
      let bio = '';
      let membersCount = Number(ent.participantsCount || 0);
      let commonChatsCount = 0;

      try {
        if (kind === 'private') {
          const full = await this.client.invoke(new Api.users.GetFullUser({
            id: await this.client.getInputEntity(ent)
          }));
          if (full && full.fullUser) {
            bio = String(full.fullUser.about || '');
            commonChatsCount = Number(full.fullUser.commonChatsCount || 0);
          }
          if (full && Array.isArray(full.users) && full.users[0]) {
            this.peerEntityCache.set(pid, full.users[0]);
          }
        } else if (ent instanceof Api.Channel) {
          const full = await this.client.invoke(new Api.channels.GetFullChannel({
            channel: await this.client.getInputEntity(ent)
          }));
          if (full && full.fullChat) {
            bio = String(full.fullChat.about || '');
            membersCount = Number(full.fullChat.participantsCount || membersCount);
          }
        } else if (ent instanceof Api.Chat) {
          const full = await this.client.invoke(new Api.messages.GetFullChat({
            chatId: ent.id
          }));
          if (full && full.fullChat) {
            bio = String(full.fullChat.about || '');
            const parts = full.fullChat.participants;
            if (parts && Array.isArray(parts.participants)) {
              membersCount = parts.participants.length;
            }
          }
        }
      } catch {}

      const emojiStatusId = this._extractEmojiStatusId(ent);
      let avatarUrl = this._getCachedAvatarUrl(pid);
      if (!avatarUrl) {
        avatarUrl = await this.ensureAvatar(pid, ent);
      }
      const online = Boolean(ent.status && ent.status.className === 'UserStatusOnline');
      const lastSeen = ent.status && ent.status.wasOnline ? Number(ent.status.wasOnline) * 1000 : 0;

      return {
        ok: true,
        profile: {
          peerId: pid,
          isMe: Boolean(this.me && pid === String(this.me.id)),
          kind,
          name: this._entityTitle(ent),
          firstName: String(ent.firstName || ''),
          lastName: String(ent.lastName || ''),
          username: ent.username ? `@${ent.username}` : '',
          phone: ent.phone ? `+${ent.phone}` : '',
          bio,
          premium: Boolean(ent.premium),
          verified: Boolean(ent.verified),
          scam: Boolean(ent.scam),
          fake: Boolean(ent.fake),
          isBot: Boolean(ent instanceof Api.User && ent.bot),
          dcId: ent.photo && ent.photo.dcId ? Number(ent.photo.dcId) : 0,
          online,
          lastSeen,
          membersCount,
          commonChatsCount,
          noforwards: Boolean(ent.noforwards),
          emojiStatusId,
          emojiStatusTitle: this._extractEmojiStatusTitle(ent),
          avatarUrl
        }
      };
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async uploadProfilePhoto(filePath) {
    if (!this.client || !this.authorized) return { ok: false, error: 'Not logged in' };
    try {
      const fp = String(filePath || '');
      if (!fp || !fs.existsSync(fp)) return { ok: false, error: 'Image file not found.' };
      const st = fs.statSync(fp);
      const uploaded = await this.client.uploadFile({
        file: new CustomFile(path.basename(fp), st.size, fp),
        workers: 1
      });
      await this.client.invoke(new Api.photos.UploadProfilePhoto({ file: uploaded }));
      this.me = await this.client.getMe();
      const id = String(this.me.id);
      const cachedPath = path.join(this.avatarDir, `${sanitizeName(id)}.jpg`);
      try { if (fs.existsSync(cachedPath)) fs.unlinkSync(cachedPath); } catch {}
      const avatarUrl = await this.ensureAvatar(id, this.me);
      const meInfo = this._serializeUser(this.me);
      const idx = this.accounts.findIndex((a) => String(a.id) === id);
      if (idx >= 0) {
        this.accounts[idx] = { ...this.accounts[idx], name: meInfo.name, username: meInfo.username, phone: meInfo.phone };
      }
      this._saveSessionFile();
      if (avatarUrl) {
        const busted = `${avatarUrl}?t=${Date.now()}`;
        this.onEvent('tgkid:avatar-updated', { peerId: id, avatarUrl: busted });
      }
      return { ok: true, state: this.getAuthState() };
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async updateProfile({ firstName = '', lastName = '', about = '', username = '' }) {
    if (!this.client || !this.authorized) return { ok: false, error: 'Not logged in' };
    try {
      const fn = String(firstName || '').trim();
      if (!fn) return { ok: false, error: 'First name cannot be empty.' };
      const ln = String(lastName || '').trim();
      const bio = String(about || '').trim();
      await this.client.invoke(new Api.account.UpdateProfile({
        firstName: fn,
        lastName: ln,
        about: bio
      }));

      const curMe = await this.client.getMe();
      const curUser = String(curMe.username || '').toLowerCase();
      const nextUser = String(username || '').replace(/^@+/, '').trim();
      if (nextUser.toLowerCase() !== curUser) {
        try {
          await this.client.invoke(new Api.account.UpdateUsername({ username: nextUser }));
        } catch (uErr) {
          const code = String((uErr && (uErr.errorMessage || uErr.message)) || '');
          if (code.includes('USERNAME_OCCUPIED')) return { ok: false, error: 'That username is already taken.' };
          if (code.includes('USERNAME_INVALID')) return { ok: false, error: 'Invalid username. Use 5–32 letters, numbers, or underscores.' };
          if (!code.includes('USERNAME_NOT_MODIFIED')) return { ok: false, error: humanAuthError(uErr) };
        }
      }

      this.me = await this.client.getMe();
      const meInfo = this._serializeUser(this.me);
      const idx = this.accounts.findIndex((a) => String(a.id) === String(meInfo.id));
      if (idx >= 0) {
        this.accounts[idx] = { ...this.accounts[idx], name: meInfo.name, username: meInfo.username, phone: meInfo.phone };
      }
      this._saveSessionFile();
      return { ok: true, state: this.getAuthState() };
    } catch (err) {
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async sendStory({ filePath, caption = '', privacy = 'everyone' }) {
    if (!this.client || !this.authorized) return { ok: false, error: 'Not logged in' };
    try {
      const fp = String(filePath || '');
      if (!fp || !fs.existsSync(fp)) return { ok: false, error: 'Media file not found.' };
      const st = fs.statSync(fp);
      const ext = path.extname(fp).toLowerCase();
      const isVideo = ['.mp4', '.mov', '.webm', '.m4v', '.mkv'].includes(ext);
      const uploaded = await this.client.uploadFile({
        file: new CustomFile(path.basename(fp), st.size, fp),
        workers: 1
      });
      const media = isVideo
        ? new Api.InputMediaUploadedDocument({
            file: uploaded,
            mimeType: ext === '.webm' ? 'video/webm' : 'video/mp4',
            attributes: [
              new Api.DocumentAttributeFilename({ fileName: path.basename(fp) }),
              new Api.DocumentAttributeVideo({ duration: 0, w: 720, h: 1280, supportsStreaming: true })
            ]
          })
        : new Api.InputMediaUploadedPhoto({ file: uploaded });

      const rule = privacy === 'contacts'
        ? new Api.InputPrivacyValueAllowContacts()
        : privacy === 'close'
          ? new Api.InputPrivacyValueAllowCloseFriends()
          : new Api.InputPrivacyValueAllowAll();

      await this.client.invoke(new Api.stories.SendStory({
        peer: new Api.InputPeerSelf(),
        media,
        caption: String(caption || ''),
        privacyRules: [rule]
      }));
      return { ok: true };
    } catch (err) {
      const raw = String((err && (err.errorMessage || err.message)) || err || '');
      if (raw.includes('PREMIUM_ACCOUNT_REQUIRED')) {
        return { ok: false, error: 'Telegram Premium is required to post stories on this account.' };
      }
      if (raw.includes('STORIES_TOO_MUCH')) {
        return { ok: false, error: 'You reached your active story limit on Telegram.' };
      }
      if (raw.includes('STORY_SEND_FLOOD')) {
        return { ok: false, error: 'Too many stories sent recently. Please try again later.' };
      }
      return { ok: false, error: humanAuthError(err) };
    }
  }

  async getActiveSessions() {
    if (!this.client || !this.authorized) return { ok: false, error: 'Not logged in', sessions: [] };
    try {
      const res = await this.client.invoke(new Api.account.GetAuthorizations());
      const auths = Array.isArray(res && res.authorizations) ? res.authorizations : [];
      const sessions = auths.map((a) => ({
        hash: String(a.hash || ''),
        deviceModel: String(a.deviceModel || 'Device'),
        platform: String(a.platform || ''),
        systemVersion: String(a.systemVersion || ''),
        appName: String(a.appName || ''),
        appVersion: String(a.appVersion || ''),
        ip: String(a.ip || ''),
        country: String(a.country || ''),
        region: String(a.region || ''),
        current: Boolean(a.current),
        dateActive: Number(a.dateActive || 0) * 1000,
        dateCreated: Number(a.dateCreated || 0) * 1000
      }));
      return { ok: true, sessions };
    } catch (err) {
      return { ok: false, error: humanAuthError(err), sessions: [] };
    }
  }

  async getCallHistory(limit = 40) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    try {
      const res = await this.client.invoke(new Api.messages.SearchGlobal({
        filter: new Api.InputMessagesFilterPhoneCalls({ missed: false }),
        q: '',
        offsetRate: 0,
        offsetPeer: new Api.InputPeerEmpty(),
        offsetId: 0,
        limit
      }));
      const entities = new Map();
      for (const e of [...(res.users || []), ...(res.chats || [])]) {
        if (!e || e instanceof Api.UserEmpty || e instanceof Api.ChatEmpty) continue;
        try {
          const pid = String(tgUtils.getPeerId(e));
          entities.set(pid, e);
          this.peerEntityCache.set(pid, e);
        } catch {}
      }
      const calls = [];
      for (const m of res.messages || []) {
        if (!m || !m.action || !(m.action instanceof Api.MessageActionPhoneCall)) continue;
        let peerId = '';
        try { peerId = String(tgUtils.getPeerId(m.peerId)); } catch { continue; }
        const ent = entities.get(peerId);
        const missed = m.action.reason instanceof Api.PhoneCallDiscardReasonMissed;
        calls.push({
          id: Number(m.id),
          peerId,
          title: ent ? this._entityTitle(ent) : `Chat ${peerId}`,
          out: Boolean(m.out),
          missed,
          video: Boolean(m.action.video),
          duration: Number(m.action.duration || 0),
          date: Number(m.date || 0) * 1000,
          avatarUrl: this._getCachedAvatarUrl(peerId)
        });
      }
      return { ok: true, calls };
    } catch (err) {
      return { ok: false, error: humanAuthError(err), calls: [] };
    }
  }

  async exportChat({ peerId, title, rangeVal, selectedIds = [], want }) {
    if (!this.client || !this.authorized) throw new Error('Not logged in');
    this.exportAbort = false;
    const ent = await this._resolveEntity(peerId);
    const meta = this.dialogMetaCache.get(String(peerId));
    if ((ent && ent.noforwards) || (meta && meta.noforwards)) {
      return { ok: false, error: 'Saving content is disabled by this group/channel owner.' };
    }

    const appSettings = this.getSettings();
    const rootDir = ensureDir(appSettings.downloadDir);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const folderName = `${sanitizeName(title || this._entityTitle(ent), 'Telegram_Chat')}_${stamp}`;
    const exportDir = ensureDir(path.join(rootDir, folderName));
    const mediaDir = ensureDir(path.join(exportDir, 'media'));

    let msgs = [];
    if (rangeVal === 'selected' && selectedIds.length) {
      msgs = await this.client.getMessages(ent, { ids: selectedIds.map(Number) });
    } else {
      const maxCount = Number(rangeVal) > 0 ? Number(rangeVal) : 10000;
      let offsetId = 0;
      while (!this.exportAbort && msgs.length < maxCount) {
        const batch = await this.client.getMessages(ent, {
          limit: Math.min(100, maxCount - msgs.length),
          ...(offsetId > 0 ? { offsetId } : {})
        });
        if (!batch || !batch.length) break;
        msgs.push(...batch);
        const oldest = Number(batch[batch.length - 1].id || 0);
        if (!oldest || oldest === offsetId) break;
        offsetId = oldest;
        this.onEvent('tgkid:export-progress', { text: `Fetched ${msgs.length} messages...` });
        await sleep(120);
      }
    }

    const exportedRows = [];
    let savedFiles = 0;
    let skippedProtected = 0;

    for (let i = 0; i < msgs.length; i++) {
      if (this.exportAbort) break;
      const m = msgs[i];
      if (!m || m instanceof Api.MessageEmpty || m instanceof Api.MessageService) continue;
      if (m.noforwards) {
        skippedProtected++;
        continue;
      }

      const info = this._classifyMessageMedia(m);
      let savedMediaName = '';
      if (info && want[info.category]) {
        this.onEvent('tgkid:export-progress', {
          text: `Scanned ${i + 1}/${msgs.length} · Saving #${savedFiles + 1}: ${info.fileName}...`
        });
        try {
          const buf = await this.client.downloadMedia(m, {});
          if (buf && buf.length) {
            const targetPath = path.join(mediaDir, sanitizeName(info.fileName));
            fs.writeFileSync(targetPath, buf);
            savedFiles++;
            savedMediaName = path.basename(targetPath);
          }
        } catch {}
      }

      if (want.log) {
        exportedRows.push({
          id: Number(m.id),
          date: m.date ? new Date(Number(m.date) * 1000).toISOString() : '',
          out: Boolean(m.out),
          sender: this._senderNameFromMsg(m, peerId),
          text: String(m.message || ''),
          mediaCategory: info ? info.category : null,
          mediaFile: savedMediaName || (info ? info.fileName : null)
        });
      }
    }

    if (want.log && exportedRows.length) {
      exportedRows.reverse();
      const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const jsonStr = JSON.stringify({
        chatTitle: title || this._entityTitle(ent),
        peerId: String(peerId),
        exportedAt: new Date().toISOString(),
        messagesCount: exportedRows.length,
        mediaSaved: savedFiles,
        skippedProtected,
        messages: exportedRows
      }, null, 2);
      const htmlItems = exportedRows.map((m) => `
        <div class="msg ${m.out ? 'out' : 'in'}">
          <div class="meta">#${m.id} ${m.sender ? `&middot; ${esc(m.sender)}` : ''} &middot; ${esc(m.date ? new Date(m.date).toLocaleString() : '')}</div>
          ${m.mediaFile ? `<div class="med">📎 ${esc(m.mediaFile)}</div>` : ''}
          ${m.text ? `<div class="txt">${esc(m.text)}</div>` : ''}
        </div>`).join('\n');
      const htmlStr = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${esc(title)}</title>
<style>body{font:15px/1.45 "Segoe UI",sans-serif;background:#0e1621;color:#f5f5f5;margin:0;padding:24px}.wrap{max-width:780px;margin:0 auto}.msg{background:#182533;border-radius:12px;padding:10px 14px;margin-bottom:9px}.msg.out{background:#2b5278}.meta{font-size:12px;color:#8ab4e0;margin-bottom:5px}.med{font-size:13px;color:#6ab3f3;margin-bottom:5px;font-weight:600}.txt{white-space:pre-wrap;word-break:break-word}</style>
</head><body><div class="wrap"><h1>${esc(title)}</h1><p>${exportedRows.length} messages &middot; ${savedFiles} media files</p>${htmlItems}</div></body></html>`;
      fs.writeFileSync(path.join(exportDir, 'messages.json'), jsonStr, 'utf8');
      fs.writeFileSync(path.join(exportDir, 'messages.html'), htmlStr, 'utf8');
    }

    return {
      ok: true,
      aborted: this.exportAbort,
      folderName,
      exportDir,
      savedFiles,
      messagesCount: exportedRows.length,
      skippedProtected
    };
  }

  stopExport() {
    this.exportAbort = true;
    return { ok: true };
  }

  _attachUpdateHandlers() {
    if (!this.client || this._handlersAttached) return;
    this._handlersAttached = true;

    this.client.addEventHandler(async (event) => {
      try {
        const msg = event.message;
        if (!msg) return;
        const peerId = msg.chatId ? String(msg.chatId) : (msg.peerId ? String(tgUtils.getPeerId(msg.peerId)) : '');
        if (!peerId) return;
        const snap = this._snapshotMessage(peerId, msg);
        if (snap && snap.mediaId) {
          this._cacheMediaForHistory(snap, msg).catch(() => {});
        }
        const serialized = this._serializeMessage(peerId, msg);
        if (serialized) {
          this.onEvent('tgkid:new-message', { peerId, message: serialized });
        }
      } catch {}
    }, new NewMessage({}));

    this.client.addEventHandler(async (event) => {
      try {
        const msg = event.message;
        if (!msg) return;
        const peerId = msg.chatId ? String(msg.chatId) : (msg.peerId ? String(tgUtils.getPeerId(msg.peerId)) : '');
        if (!peerId) return;
        const key = `${peerId}:${msg.id}`;
        const prev = this.msgSnapshots.get(key);
        const info = this._classifyMessageMedia(msg);
        const newText = String(msg.message || '');
        const newMediaId = info ? info.mediaId : '';
        const newMediaLabel = info ? info.label : '';

        if (!prev) {
          const snap = this._snapshotMessage(peerId, msg);
          if (snap && snap.mediaId) this._cacheMediaForHistory(snap, msg).catch(() => {});
        } else {
          const mediaChanged = Boolean(newMediaId && prev.mediaId && newMediaId !== prev.mediaId);
          if (prev.text !== newText || mediaChanged) {
            const oldText = prev.text;
            const oldMediaLabel = prev.mediaLabel || '';
            const oldThumbDataUrl = prev.thumbDataUrl || '';
            const oldMediaPath = prev.mediaPath || '';

            prev.text = newText;
            if (mediaChanged) {
              prev.mediaId = newMediaId;
              prev.mediaLabel = newMediaLabel;
              prev.mediaCategory = info.category;
              prev.mediaName = info.fileName;
              prev.mediaMime = info.mimeType;
              prev.thumbDataUrl = '';
              prev.mediaPath = '';
              await this._cacheMediaForHistory(prev, msg);
            }

            const meta = this.dialogMetaCache.get(peerId) || { title: `Chat_${peerId}`, kind: peerId.startsWith('-100') ? 'channel' : 'private' };
            const res = this.historyStore.record({
              key,
              type: 'edited',
              peerId,
              chatTitle: meta.title,
              chatKind: meta.kind,
              mid: Number(msg.id),
              senderName: prev.senderName || this._senderNameFromMsg(msg, peerId),
              out: Boolean(prev.out || msg.out),
              originalDate: prev.date || Number(msg.date || 0) * 1000,
              eventDate: Date.now(),
              oldText,
              newText,
              oldMediaLabel,
              mediaLabel: prev.mediaLabel,
              oldThumbDataUrl,
              thumbDataUrl: prev.thumbDataUrl || '',
              oldMediaPath,
              mediaPath: prev.mediaPath || '',
              mediaMime: prev.mediaMime || '',
              mediaName: prev.mediaName || '',
              mediaCategory: prev.mediaCategory || ''
            });
            this.onEvent('tgkid:history-updated', res);
          }
        }

        const serialized = this._serializeMessage(peerId, msg);
        if (serialized) {
          this.onEvent('tgkid:edited-message', { peerId, message: serialized });
        }
      } catch {}
    }, new EditedMessage({}));

    this.client.addEventHandler(async (event) => {
      try {
        const ids = Array.isArray(event.deletedIds) ? event.deletedIds : [];
        const peerObjId = event.peer ? String(tgUtils.getPeerId(event.peer)) : '';
        const deletedByPeer = new Map();

        for (const rawId of ids) {
          const mid = Number(rawId);
          if (!mid) continue;
          const peerId = peerObjId || this.msgIdToPeer.get(mid) || '';
          if (!peerId) continue;

          if (!deletedByPeer.has(peerId)) deletedByPeer.set(peerId, []);
          deletedByPeer.get(peerId).push(mid);

          const key = `${peerId}:${mid}`;
          const snap = this.msgSnapshots.get(key);
          if (!snap) continue;
          if (!snap.text && !snap.mediaLabel && !snap.thumbDataUrl && !snap.mediaPath) continue;

          const meta = this.dialogMetaCache.get(peerId) || { title: `Chat_${peerId}`, kind: peerId.startsWith('-100') ? 'channel' : 'private' };
          const res = this.historyStore.record({
            key,
            type: 'deleted',
            peerId,
            chatTitle: meta.title,
            chatKind: meta.kind,
            mid,
            senderName: snap.senderName || '',
            out: Boolean(snap.out),
            originalDate: snap.date || 0,
            eventDate: Date.now(),
            oldText: snap.text || '',
            newText: snap.text || '',
            mediaLabel: snap.mediaLabel || '',
            thumbDataUrl: snap.thumbDataUrl || '',
            mediaPath: snap.mediaPath || '',
            mediaMime: snap.mediaMime || '',
            mediaName: snap.mediaName || '',
            mediaCategory: snap.mediaCategory || ''
          });
          this.onEvent('tgkid:history-updated', res);
        }

        for (const [pId, delIds] of deletedByPeer.entries()) {
          this.onEvent('tgkid:deleted-message', { peerId: pId, msgIds: delIds });
        }
      } catch {}
    }, new DeletedMessage({}));
  }
}

module.exports = { TelegramService };
