/*
 * Mobile / Capacitor fallback adapter for TG-KID.
 * Inside Electron, preload.js injects window.tg backed by Node.js MTProto.
 * Inside Capacitor (Android/iOS) or a mobile browser without preload.js,
 * this file provides a safe shim so the Nicegram/Telegram mobile UI renders
 * cleanly and local settings/theme persist until a browser MTProto bundle is attached.
 */
(() => {
  if (window.tg) return;

  const lsGet = (k, fallback) => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const lsSet = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  };

  const listeners = new Map();
  const emit = (ch, payload) => {
    const arr = listeners.get(ch);
    if (!arr) return;
    for (const cb of arr) {
      try { cb(payload); } catch {}
    }
  };

  const getLocalSettings = () => lsGet('tgkid_mobile_settings', {
    downloadDir: 'Device Downloads',
    autoSave: true,
    closeToTray: false
  });

  const BRIDGE_MSG = 'Standalone mobile build UI is ready. Attach a browser MTProto bundle (e.g. GramJS WebSocket transport) to connect directly from Android/iOS.';

  window.tg = {
    tryAutoConnect: async () => ({
      ok: false,
      needAuth: true,
      state: {
        hasApiCredentials: false,
        hasSession: false,
        connected: false,
        authorized: false,
        me: null,
        accounts: [],
        activeAccountId: '',
        ghostMode: Boolean(lsGet('tgkid_mobile_ghost', true)),
        blockedCount: 0
      }
    }),
    startQrLogin: async () => {
      emit('tgkid:auth-error', { message: BRIDGE_MSG });
      return { ok: false, error: BRIDGE_MSG };
    },
    submitQrPassword: async () => ({ ok: false, error: BRIDGE_MSG }),
    sendPhoneCode: async () => ({ ok: false, error: BRIDGE_MSG }),
    submitPhoneCode: async () => ({ ok: false, error: BRIDGE_MSG }),
    submitTwoFactorPassword: async () => ({ ok: false, error: BRIDGE_MSG }),
    cancelAuth: async () => ({ ok: true }),
    prepareAddAccount: async () => ({ ok: true, state: { hasApiCredentials: false, accounts: [] } }),
    switchAccount: async () => ({ ok: false, error: BRIDGE_MSG }),
    logout: async () => ({ ok: true, state: { hasApiCredentials: false, accounts: [] } }),
    setGhostMode: async (enabled) => {
      lsSet('tgkid_mobile_ghost', Boolean(enabled));
      return { ok: true, ghostMode: Boolean(enabled), blockedCount: 0 };
    },
    getFolders: async () => ({ ok: true, folders: [] }),
    getDialogs: async () => ({ ok: true, dialogs: [] }),
    getMessages: async () => ({ ok: true, messages: [], pinnedMsg: null, meta: null }),
    searchMessages: async () => ({ ok: true, messages: [] }),
    downloadMessageMedia: async () => ({ ok: false, error: BRIDGE_MSG }),
    markAsRead: async () => ({ ok: true }),
    sendMessage: async () => ({ ok: false, error: BRIDGE_MSG }),
    sendFile: async () => ({ ok: false, error: BRIDGE_MSG }),
    editMessage: async () => ({ ok: false, error: BRIDGE_MSG }),
    deleteMessages: async () => ({ ok: false, error: BRIDGE_MSG }),
    toggleMute: async () => ({ ok: false, error: BRIDGE_MSG }),
    exportChat: async () => ({ ok: false, error: BRIDGE_MSG }),
    stopExport: async () => ({ ok: true }),
    getContacts: async () => ({ ok: true, contacts: [] }),
    createGroup: async () => ({ ok: false, error: BRIDGE_MSG }),
    createChannel: async () => ({ ok: false, error: BRIDGE_MSG }),
    getCallHistory: async () => ({ ok: true, calls: [] }),
    getProfile: async () => ({ ok: false, error: BRIDGE_MSG }),
    getCustomEmojis: async () => ({ ok: true, emojis: {} }),
    getDefaultEmojiStatuses: async () => ({ ok: false, error: BRIDGE_MSG, statuses: [] }),
    setEmojiStatus: async () => ({ ok: false, error: BRIDGE_MSG }),
    getActiveSessions: async () => ({ ok: false, error: BRIDGE_MSG, sessions: [] }),
    chooseProfilePhoto: async () => ({ ok: false }),
    chooseStoryMedia: async () => ({ ok: false }),
    uploadProfilePhoto: async () => ({ ok: false, error: BRIDGE_MSG }),
    updateProfile: async () => ({ ok: false, error: BRIDGE_MSG }),
    sendStory: async () => ({ ok: false, error: BRIDGE_MSG }),
    chooseSendFiles: async () => ({ ok: false }),
    openLocalFile: async () => ({ ok: false }),
    openExternal: async (url) => {
      try { window.open(url, '_blank', 'noopener'); } catch {}
      return { ok: true };
    },
    getFontAwesomeCss: async () => ({ ok: false, css: '' }),
    setTitleBarTheme: async () => ({ ok: true }),
    getSettings: async () => getLocalSettings(),
    updateSettings: async (patch) => {
      lsSet('tgkid_mobile_settings', { ...getLocalSettings(), ...(patch || {}) });
      return { ok: true };
    },
    chooseFolder: async () => ({ ok: false }),
    openFolder: async () => ({ ok: true }),
    getHistory: async () => ({ ok: true, entries: [], total: 0, countsByPeer: {} }),
    clearHistory: async () => ({ ok: true, total: 0, countsByPeer: {} }),
    exportHistoryLog: async () => ({ ok: false, error: BRIDGE_MSG }),
    getAppInfo: async () => ({ name: 'TG-KID Mobile', version: '1.0.0', arch: 'mobile' }),
    onEvent: (channel, cb) => {
      if (typeof cb !== 'function') return () => {};
      if (!listeners.has(channel)) listeners.set(channel, []);
      listeners.get(channel).push(cb);
      return () => {
        const arr = listeners.get(channel);
        if (!arr) return;
        const idx = arr.indexOf(cb);
        if (idx >= 0) arr.splice(idx, 1);
      };
    }
  };
})();
