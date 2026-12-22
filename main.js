const { app, BrowserWindow, ipcMain, Menu, shell, dialog, Tray, nativeImage, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { TelegramService } = require('./telegram-service');

let win = null;
let tray = null;
let appIcon = null;
let isQuitting = false;
let settings = null;
let tgService = null;
let historyCache = null;

const MAX_HISTORY_ITEMS = 4000;
const MAX_HISTORY_MEDIA_FILE_BYTES = 25 * 1024 * 1024;
const MAX_HISTORY_MEDIA_TOTAL_BYTES = 500 * 1024 * 1024;

function createAppIcon() {
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const cx = 15.5;
  const cy = 15.5;
  const r = 14.5;

  const insideTriangle = (px, py, ax, ay, bx, by, cx0, cy0) => {
    const s = (ay - cy0) * (px - cx0) + (cx0 - bx) * (py - cy0);
    const t = (cy0 - ay) * (px - cx0) + (bx - ax) * (py - cy0);
    const d = (by - cy0) * (ax - cx0) + (cx0 - bx) * (ay - cy0);
    if (d === 0) return false;
    const u = s / d;
    const v = t / d;
    return u >= 0 && v >= 0 && u + v <= 1;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > r) {
        buf[idx + 3] = 0;
        continue;
      }
      const alpha = dist > r - 1 ? Math.round((r - dist) * 255) : 255;
      const isPlane =
        insideTriangle(x, y, 23, 9, 8, 15.5, 14, 18.5) ||
        insideTriangle(x, y, 23, 9, 14, 18.5, 19.5, 22.5);

      if (isPlane) {
        buf[idx] = 255;
        buf[idx + 1] = 255;
        buf[idx + 2] = 255;
        buf[idx + 3] = alpha;
      } else {
        buf[idx] = 236;
        buf[idx + 1] = 144;
        buf[idx + 2] = 51;
        buf[idx + 3] = alpha;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

const settingsFile = () => path.join(app.getPath('userData'), 'tg-kid-settings.json');
const historyFile = () => path.join(app.getPath('userData'), 'tg-kid-history.json');
const historyMediaDir = () => ensureDir(path.join(app.getPath('userData'), 'tg-kid-history-media'));

function sanitizeFilename(name, fallback = 'download') {
  const base = path.basename(String(name || fallback));
  const clean = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '');
  return clean || fallback;
}

function ensureDir(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    return dirPath;
  } catch {
    const fallback = path.join(app.getPath('downloads'), 'TG-KID');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function ensureRootDownloadDir() {
  return ensureDir(settings.downloadDir);
}

function escapeHtmlMain(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadSettings() {
  const fallback = {
    downloadDir: path.join(app.getPath('downloads'), 'TG-KID'),
    autoSave: true,
    closeToTray: true,
    bounds: { width: 1220, height: 780, maximized: false }
  };
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    return {
      downloadDir: typeof raw.downloadDir === 'string' && raw.downloadDir ? raw.downloadDir : fallback.downloadDir,
      autoSave: raw.autoSave !== undefined ? Boolean(raw.autoSave) : true,
      closeToTray: raw.closeToTray !== undefined ? Boolean(raw.closeToTray) : true,
      bounds: raw.bounds && typeof raw.bounds === 'object' ? { ...fallback.bounds, ...raw.bounds } : fallback.bounds
    };
  } catch {
    return fallback;
  }
}

function saveSettings(next) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2));
  } catch {}
}

function openExternalSafe(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      shell.openExternal(u.toString());
    }
  } catch {}
}

function isAllowedLocalPath(targetPath) {
  if (typeof targetPath !== 'string' || !targetPath) return false;
  const resolved = path.resolve(targetPath);
  const allowedRoots = [
    path.resolve(app.getPath('userData')),
    path.resolve(ensureRootDownloadDir())
  ];
  return allowedRoots.some((root) => resolved === root || resolved.startsWith(root + path.sep));
}

function isInsideHistoryMediaDir(targetPath) {
  if (typeof targetPath !== 'string' || !targetPath) return false;
  const base = path.resolve(historyMediaDir());
  const resolved = path.resolve(targetPath);
  return resolved.startsWith(base + path.sep);
}

// ---------- History Store ----------
function loadHistory() {
  if (historyCache) return historyCache;
  try {
    const raw = JSON.parse(fs.readFileSync(historyFile(), 'utf8'));
    historyCache = Array.isArray(raw) ? raw : [];
  } catch {
    historyCache = [];
  }
  return historyCache;
}

function saveHistory() {
  if (!historyCache) return;
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(historyFile(), JSON.stringify(historyCache, null, 2), 'utf8');
  } catch {}
}

function computeCountsByPeer(list) {
  const counts = {};
  for (const it of list) {
    const p = String(it.peerId || '');
    if (p) counts[p] = (counts[p] || 0) + 1;
  }
  return counts;
}

function pruneHistoryMediaDir() {
  try {
    const dir = historyMediaDir();
    const files = fs.readdirSync(dir).map((name) => {
      const full = path.join(dir, name);
      try {
        const st = fs.statSync(full);
        return st.isFile() ? { full, size: st.size, mtime: st.mtimeMs } : null;
      } catch {
        return null;
      }
    }).filter(Boolean);
    let total = files.reduce((s, f) => s + f.size, 0);
    if (total <= MAX_HISTORY_MEDIA_TOTAL_BYTES) return;
    files.sort((a, b) => a.mtime - b.mtime);
    for (const f of files) {
      if (total <= MAX_HISTORY_MEDIA_TOTAL_BYTES * 0.8) break;
      try {
        fs.unlinkSync(f.full);
        total -= f.size;
      } catch {}
    }
  } catch {}
}

const historyStore = {
  saveMediaBuffer(key, fileName, buf) {
    try {
      const buffer = Buffer.from(buf);
      if (!buffer.length || buffer.length > MAX_HISTORY_MEDIA_FILE_BYTES) {
        return { ok: false };
      }
      const dir = historyMediaDir();
      const keyPart = sanitizeFilename(String(key || Date.now()).replace(/:/g, '_'), 'media');
      const namePart = sanitizeFilename(String(fileName || 'file'), 'file');
      const filePath = path.join(dir, `${keyPart}_${Date.now()}_${namePart}`);
      fs.writeFileSync(filePath, buffer);
      pruneHistoryMediaDir();
      return { ok: true, mediaPath: filePath };
    } catch {
      return { ok: false };
    }
  },

  record(incoming) {
    if (!incoming || typeof incoming !== 'object' || !incoming.key) return { ok: false };
    const list = loadHistory();
    const idx = list.findIndex((x) => x.key === incoming.key);
    const safeThumb = (v) => (typeof v === 'string' && v.length < 220000 ? v : '');
    const inMediaPath = isInsideHistoryMediaDir(incoming.mediaPath) ? incoming.mediaPath : '';
    const inOldMediaPath = isInsideHistoryMediaDir(incoming.oldMediaPath) ? incoming.oldMediaPath : '';

    if (idx >= 0) {
      const prev = list[idx];
      if (
        prev.type === 'deleted' &&
        incoming.type === 'deleted' &&
        (!inMediaPath || prev.mediaPath === inMediaPath) &&
        (!incoming.thumbDataUrl || prev.thumbDataUrl)
      ) {
        return { ok: true, duplicate: true, countsByPeer: computeCountsByPeer(list), total: list.length };
      }
      if (
        prev.type === 'edited' &&
        incoming.type === 'edited' &&
        prev.newText === (incoming.newText !== undefined ? String(incoming.newText) : prev.newText) &&
        (!incoming.mediaLabel || prev.mediaLabel === incoming.mediaLabel) &&
        (!inMediaPath || prev.mediaPath === inMediaPath)
      ) {
        return { ok: true, duplicate: true, countsByPeer: computeCountsByPeer(list), total: list.length };
      }

      const versions = Array.isArray(prev.versions) ? prev.versions.slice() : [];
      if (incoming.type === 'edited' && (incoming.newText !== prev.newText || (incoming.mediaLabel && incoming.mediaLabel !== prev.mediaLabel))) {
        versions.push({
          text: String(incoming.newText || ''),
          mediaLabel: String(incoming.mediaLabel || ''),
          date: Number(incoming.eventDate || Date.now()),
          label: 'Edited'
        });
      }

      const merged = {
        ...prev,
        type: incoming.type === 'deleted' ? 'deleted' : prev.type,
        chatTitle: incoming.chatTitle && !incoming.chatTitle.startsWith('Chat_') ? incoming.chatTitle : prev.chatTitle,
        chatKind: incoming.chatKind || prev.chatKind,
        senderName: incoming.senderName || prev.senderName,
        eventDate: Number(incoming.eventDate || Date.now()),
        deletedAt: incoming.type === 'deleted' ? Number(incoming.eventDate || Date.now()) : prev.deletedAt,
        newText: incoming.newText !== undefined && incoming.newText !== '' ? String(incoming.newText) : prev.newText,
        mediaLabel: incoming.mediaLabel || prev.mediaLabel,
        oldMediaLabel: incoming.oldMediaLabel || prev.oldMediaLabel || '',
        thumbDataUrl: safeThumb(incoming.thumbDataUrl) || prev.thumbDataUrl || '',
        oldThumbDataUrl: safeThumb(incoming.oldThumbDataUrl) || prev.oldThumbDataUrl || '',
        mediaPath: inMediaPath || prev.mediaPath || '',
        oldMediaPath: inOldMediaPath || prev.oldMediaPath || '',
        mediaMime: String(incoming.mediaMime || prev.mediaMime || ''),
        mediaName: String(incoming.mediaName || prev.mediaName || ''),
        mediaCategory: String(incoming.mediaCategory || prev.mediaCategory || ''),
        versions
      };
      list.splice(idx, 1);
      list.unshift(merged);
    } else {
      const oldText = String(incoming.oldText || '');
      const newText = String(incoming.newText !== undefined ? incoming.newText : oldText);
      const versions = [];
      if (incoming.type === 'edited') {
        versions.push({ text: oldText, mediaLabel: String(incoming.oldMediaLabel || ''), date: Number(incoming.originalDate || incoming.eventDate || Date.now()), label: 'Original' });
        versions.push({ text: newText, mediaLabel: String(incoming.mediaLabel || ''), date: Number(incoming.eventDate || Date.now()), label: 'Edited' });
      } else if (oldText || incoming.mediaLabel) {
        versions.push({ text: oldText, mediaLabel: String(incoming.mediaLabel || ''), date: Number(incoming.originalDate || incoming.eventDate || Date.now()), label: 'Original' });
      }

      list.unshift({
        key: String(incoming.key),
        type: incoming.type === 'deleted' ? 'deleted' : 'edited',
        peerId: String(incoming.peerId || ''),
        chatTitle: String(incoming.chatTitle || 'Unknown Chat'),
        chatKind: String(incoming.chatKind || 'chat'),
        mid: Number(incoming.mid || 0),
        msgId: Number(incoming.msgId || incoming.mid || 0),
        senderName: String(incoming.senderName || ''),
        out: Boolean(incoming.out),
        originalDate: Number(incoming.originalDate || 0),
        eventDate: Number(incoming.eventDate || Date.now()),
        deletedAt: incoming.type === 'deleted' ? Number(incoming.eventDate || Date.now()) : null,
        oldText,
        newText,
        mediaLabel: String(incoming.mediaLabel || ''),
        oldMediaLabel: String(incoming.oldMediaLabel || ''),
        thumbDataUrl: safeThumb(incoming.thumbDataUrl),
        oldThumbDataUrl: safeThumb(incoming.oldThumbDataUrl),
        mediaPath: inMediaPath,
        oldMediaPath: inOldMediaPath,
        mediaMime: String(incoming.mediaMime || ''),
        mediaName: String(incoming.mediaName || ''),
        mediaCategory: String(incoming.mediaCategory || ''),
        versions
      });
    }

    if (list.length > MAX_HISTORY_ITEMS) list.length = MAX_HISTORY_ITEMS;
    saveHistory();
    return { ok: true, countsByPeer: computeCountsByPeer(list), total: list.length };
  },

  get(opts) {
    const list = loadHistory();
    const peerId = opts && opts.peerId ? String(opts.peerId) : '';
    const entries = peerId ? list.filter((x) => String(x.peerId) === peerId) : list;
    return { ok: true, entries, total: list.length, countsByPeer: computeCountsByPeer(list) };
  },

  clear(opts) {
    const list = loadHistory();
    const peerId = opts && opts.peerId ? String(opts.peerId) : '';
    const removed = peerId ? list.filter((x) => String(x.peerId) === peerId) : list;
    historyCache = peerId ? list.filter((x) => String(x.peerId) !== peerId) : [];
    const keptPaths = new Set();
    for (const item of historyCache) {
      if (item.mediaPath) keptPaths.add(item.mediaPath);
      if (item.oldMediaPath) keptPaths.add(item.oldMediaPath);
    }
    for (const item of removed) {
      for (const p of [item.mediaPath, item.oldMediaPath]) {
        if (p && !keptPaths.has(p) && isInsideHistoryMediaDir(p)) {
          try { fs.unlinkSync(p); } catch {}
        }
      }
    }
    saveHistory();
    return { ok: true, total: historyCache.length, countsByPeer: computeCountsByPeer(historyCache) };
  }
};

// ---------- Font Awesome Notdog CSS Loader ----------
let cachedFaCssPromise = null;

async function fetchFontAwesomeNotdogCss() {
  const baseUrl = 'https://fontawesome.chhundymey15.workers.dev/css/all.css';
  const fetchText = async (url) => {
    const res = await net.fetch(url);
    if (!res.ok) return '';
    return await res.text();
  };

  let css = await fetchText(baseUrl);
  if (!css) return '';

  const resolveCssUrls = (rawCss, cssUrl) =>
    rawCss.replace(/url\((['"]?)([^)'"]+)\1\)/gi, (full, q, ref) => {
      const trimmed = ref.trim();
      if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return full;
      try {
        return `url("${new URL(trimmed, cssUrl).toString()}")`;
      } catch {
        return full;
      }
    });

  css = resolveCssUrls(css, baseUrl);

  const importMatches = Array.from(css.matchAll(/@import\s+(?:url\()?(['"]?)([^)'";]+)\1\)?[^;]*;/gi));
  for (const m of importMatches) {
    try {
      const impUrl = new URL(m[2].trim(), baseUrl).toString();
      const impCss = await fetchText(impUrl);
      if (impCss) css = css.replace(m[0], resolveCssUrls(impCss, impUrl));
    } catch {}
  }

  if (!/notdog/i.test(css)) {
    for (const extraPath of ['notdog-solid.css', 'notdog.css', 'notdog-duo-solid.css']) {
      try {
        const extraUrl = `https://fontawesome.chhundymey15.workers.dev/css/${extraPath}`;
        const extra = await fetchText(extraUrl);
        if (extra && extra.includes('@font-face')) {
          css += '\n' + resolveCssUrls(extra, extraUrl);
        }
      } catch {}
    }
  }

  const fontUrlToData = new Map();
  const notdogFamilies = new Set();
  const solidFamilies = new Set();

  const fontFaces = css.match(/@font-face\s*\{[^}]*\}/gi) || [];
  for (const block of fontFaces) {
    const famMatch = block.match(/font-family\s*:\s*(['"]?)([^;'"]+)\1/i);
    const fam = famMatch ? famMatch[2].trim() : '';
    if (!fam) continue;
    const isNotdog = /notdog/i.test(block);
    const isSolid = /solid/i.test(block) || /fa-solid/i.test(block) || /\bfree\b|\bpro\b/i.test(fam);
    if (isNotdog) notdogFamilies.add(fam);
    else if (isSolid) solidFamilies.add(fam);
    if (!isNotdog && !isSolid) continue;

    const woff2Match = block.match(/url\((['"]?)(https?:\/\/[^)'"]+\.woff2[^)'"]*)\1\)/i);
    if (woff2Match && woff2Match[2] && !fontUrlToData.has(woff2Match[2])) {
      fontUrlToData.set(woff2Match[2], '');
    }
  }

  await Promise.all(
    Array.from(fontUrlToData.keys()).map(async (fontUrl) => {
      try {
        const res = await net.fetch(fontUrl);
        if (!res.ok) return;
        const ab = await res.arrayBuffer();
        if (ab.byteLength > 0 && ab.byteLength < 6 * 1024 * 1024) {
          fontUrlToData.set(fontUrl, `data:font/woff2;base64,${Buffer.from(ab).toString('base64')}`);
        }
      } catch {}
    })
  );

  for (const [fontUrl, dataUrl] of fontUrlToData.entries()) {
    if (dataUrl) css = css.split(fontUrl).join(dataUrl);
  }

  const stack = [...notdogFamilies, ...solidFamilies].map((f) => `"${f}"`);
  if (stack.length) {
    css += `\n.fa-notdog, .fa-notdog.fa-solid { font-family: ${stack.join(', ')} !important; font-weight: 900 !important; font-style: normal !important; }\n`;
  }
  return css;
}

// ---------- IPC Handlers ----------
ipcMain.handle('tgkid:getFontAwesomeCss', async () => {
  try {
    if (!cachedFaCssPromise) {
      cachedFaCssPromise = fetchFontAwesomeNotdogCss().catch(() => '');
    }
    const css = await cachedFaCssPromise;
    if (!css) cachedFaCssPromise = null;
    return { ok: Boolean(css), css };
  } catch {
    cachedFaCssPromise = null;
    return { ok: false, css: '' };
  }
});

ipcMain.handle('tgkid:setTitleBarTheme', (_, isDark) => {
  try {
    if (win && !win.isDestroyed() && typeof win.setTitleBarOverlay === 'function') {
      win.setTitleBarOverlay({
        color: isDark ? '#17212b' : '#ffffff',
        symbolColor: isDark ? '#7f91a4' : '#64748b',
        height: 28
      });
    }
  } catch {}
  return { ok: true };
});

ipcMain.handle('tgkid:getSettings', () => ({
  downloadDir: ensureRootDownloadDir(),
  autoSave: settings.autoSave,
  closeToTray: settings.closeToTray
}));

ipcMain.handle('tgkid:updateSettings', (_, patch) => {
  if (patch && typeof patch === 'object') {
    if (patch.closeToTray !== undefined) settings.closeToTray = Boolean(patch.closeToTray);
    if (patch.autoSave !== undefined) settings.autoSave = Boolean(patch.autoSave);
    saveSettings(settings);
  }
  return { ok: true };
});

ipcMain.handle('tgkid:chooseFolder', async () => {
  if (!win || win.isDestroyed()) return { ok: false };
  const res = await dialog.showOpenDialog(win, {
    title: 'Choose Save / Export Folder',
    defaultPath: ensureRootDownloadDir(),
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
  settings.downloadDir = res.filePaths[0];
  saveSettings(settings);
  return { ok: true, downloadDir: settings.downloadDir };
});

ipcMain.handle('tgkid:openFolder', (_, folderName) => {
  const rootDir = ensureRootDownloadDir();
  if (folderName) {
    const sub = path.join(rootDir, sanitizeFilename(folderName, ''));
    if (fs.existsSync(sub)) {
      shell.openPath(sub);
      return { ok: true };
    }
  }
  shell.openPath(rootDir);
  return { ok: true };
});

ipcMain.handle('tgkid:chooseSendFiles', async () => {
  if (!win || win.isDestroyed()) return { ok: false };
  const res = await dialog.showOpenDialog(win, {
    title: 'Select Files, Photos, or Videos to Send',
    properties: ['openFile', 'multiSelections']
  });
  if (res.canceled || !res.filePaths.length) return { ok: false };
  return { ok: true, filePaths: res.filePaths };
});

ipcMain.handle('tgkid:chooseProfilePhoto', async () => {
  if (!win || win.isDestroyed()) return { ok: false };
  const res = await dialog.showOpenDialog(win, {
    title: 'Choose Profile Photo',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
  });
  if (res.canceled || !res.filePaths[0]) return { ok: false };
  return { ok: true, filePath: res.filePaths[0] };
});

ipcMain.handle('tgkid:chooseStoryMedia', async () => {
  if (!win || win.isDestroyed()) return { ok: false };
  const res = await dialog.showOpenDialog(win, {
    title: 'Choose Photo or Video for Story',
    properties: ['openFile'],
    filters: [{ name: 'Photos & Videos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'webm'] }]
  });
  if (res.canceled || !res.filePaths[0]) return { ok: false };
  return { ok: true, filePath: res.filePaths[0] };
});

ipcMain.handle('tgkid:openLocalFile', (_, opts) => {
  const filePath = opts && opts.filePath;
  const reveal = Boolean(opts && opts.reveal);
  if (!isAllowedLocalPath(filePath) || !fs.existsSync(filePath)) return { ok: false };
  if (reveal) shell.showItemInFolder(filePath);
  else shell.openPath(filePath);
  return { ok: true };
});

ipcMain.handle('tgkid:openExternal', (_, url) => {
  openExternalSafe(url);
  return { ok: true };
});

ipcMain.handle('tgkid:getHistory', (_, opts) => historyStore.get(opts));
ipcMain.handle('tgkid:clearHistory', (_, opts) => historyStore.clear(opts));

ipcMain.handle('tgkid:exportHistoryLog', (_, opts) => {
  try {
    const { entries } = historyStore.get(opts);
    const label = opts && opts.title ? sanitizeFilename(opts.title, 'Chat') : 'All_Chats';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const rootDir = ensureRootDownloadDir();
    const jsonPath = path.join(rootDir, `History_${label}_${stamp}.json`);
    const htmlPath = path.join(rootDir, `History_${label}_${stamp}.html`);

    fs.writeFileSync(jsonPath, JSON.stringify(entries, null, 2), 'utf8');

    const cards = entries.map((e) => {
      const badge = e.type === 'deleted' ? '<span class="b del">DELETED</span>' : '<span class="b edt">EDITED</span>';
      const who = [e.chatTitle, e.senderName ? `from ${e.senderName}` : ''].filter(Boolean).join(' · ');
      const body = e.type === 'edited'
        ? `<div class="diff old"><b>Before:</b>\n${e.oldMediaLabel ? `${escapeHtmlMain(e.oldMediaLabel)}\n` : ''}${e.oldThumbDataUrl ? `<img class="th" src="${e.oldThumbDataUrl}" alt="before">` : ''}${escapeHtmlMain(e.oldText || '(empty)')}</div>
           <div class="diff new"><b>After:</b>\n${e.mediaLabel ? `${escapeHtmlMain(e.mediaLabel)}\n` : ''}${e.thumbDataUrl ? `<img class="th" src="${e.thumbDataUrl}" alt="after">` : ''}${escapeHtmlMain(e.newText || '(empty)')}</div>`
        : `<div class="txt">${escapeHtmlMain(e.newText || e.oldText || (e.mediaLabel ? '' : '(no text)'))}</div>`;
      const med = e.type === 'deleted' && e.mediaLabel ? `<div class="med">${escapeHtmlMain(e.mediaLabel)}</div>` : '';
      const img = e.type === 'deleted' && e.thumbDataUrl ? `<img class="th" src="${e.thumbDataUrl}" alt="thumb">` : '';
      const savedPath = e.mediaPath ? `<div class="tm">Saved file: ${escapeHtmlMain(e.mediaPath)}</div>` : '';
      return `<div class="card">${badge} <b>${escapeHtmlMain(who)}</b>
        <div class="tm">${escapeHtmlMain(new Date(e.eventDate).toLocaleString())}</div>
        ${med}${img}${body}${savedPath}</div>`;
    }).join('\n');

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Deleted &amp; Edited History</title>
<style>
  body{font:14.5px/1.45 "Segoe UI",sans-serif;background:#0e1621;color:#f5f5f5;margin:0;padding:24px}
  .w{max-width:800px;margin:0 auto}
  .card{background:#182533;border-radius:12px;padding:12px 15px;margin-bottom:10px}
  .b{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:8px;margin-right:6px}
  .b.del{background:#e5393533;color:#ff6b6b}.b.edt{background:#f59e0b33;color:#fbbf24}
  .tm{font-size:12px;color:#8fa2b7;margin:4px 0 8px}
  .med{color:#6ab3f3;font-weight:600;font-size:13px;margin-bottom:6px}
  .th{max-width:220px;max-height:180px;border-radius:8px;display:block;margin-bottom:8px}
  .txt,.diff{white-space:pre-wrap;word-break:break-word;padding:8px 10px;border-radius:8px;background:#0e1621}
  .diff.old{background:#e539351c;margin-bottom:6px}.diff.new{background:#2eab5f1c}
</style></head><body><div class="w"><h1>Deleted &amp; Edited Message History (${entries.length})</h1>${cards}</div></body></html>`;

    fs.writeFileSync(htmlPath, html, 'utf8');
    shell.showItemInFolder(htmlPath);
    return { ok: true, htmlPath, count: entries.length };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});

// Telegram MTProto IPC Handlers
ipcMain.handle('tgkid:tryAutoConnect', () => tgService.tryAutoConnect());
ipcMain.handle('tgkid:startQrLogin', () => tgService.startQrLogin());
ipcMain.handle('tgkid:submitQrPassword', (_, pw) => tgService.submitQrPassword(pw));
ipcMain.handle('tgkid:sendPhoneCode', (_, phoneNumber) => tgService.sendPhoneCode(typeof phoneNumber === 'object' && phoneNumber ? phoneNumber.phoneNumber : phoneNumber));
ipcMain.handle('tgkid:submitPhoneCode', (_, code) => tgService.submitPhoneCode(code));
ipcMain.handle('tgkid:submitTwoFactorPassword', (_, pw) => tgService.submitTwoFactorPassword(pw));
ipcMain.handle('tgkid:cancelAuth', () => {
  tgService.cancelPendingAuth();
  return { ok: true };
});
ipcMain.handle('tgkid:prepareAddAccount', () => tgService.prepareAddAccount());
ipcMain.handle('tgkid:switchAccount', (_, accountId) => tgService.switchAccount(accountId));
ipcMain.handle('tgkid:logout', () => tgService.logout());
ipcMain.handle('tgkid:getContacts', () => tgService.getContacts());
ipcMain.handle('tgkid:createGroup', (_, opts) => tgService.createGroup(opts));
ipcMain.handle('tgkid:createChannel', (_, opts) => tgService.createChannel(opts));
ipcMain.handle('tgkid:getCallHistory', (_, limit) => tgService.getCallHistory(limit));
ipcMain.handle('tgkid:getProfile', (_, peerId) => tgService.getProfile(peerId));
ipcMain.handle('tgkid:getCustomEmojis', (_, docIds) => tgService.getCustomEmojis(docIds));
ipcMain.handle('tgkid:getDefaultEmojiStatuses', () => tgService.getDefaultEmojiStatuses());
ipcMain.handle('tgkid:setEmojiStatus', (_, opts) => tgService.setEmojiStatus(opts || {}));
ipcMain.handle('tgkid:getActiveSessions', () => tgService.getActiveSessions());
ipcMain.handle('tgkid:uploadProfilePhoto', (_, filePath) => tgService.uploadProfilePhoto(filePath));
ipcMain.handle('tgkid:updateProfile', (_, opts) => tgService.updateProfile(opts || {}));
ipcMain.handle('tgkid:sendStory', (_, opts) => tgService.sendStory(opts || {}));
ipcMain.handle('tgkid:getAppInfo', () => ({
  name: 'TG-KID Desktop',
  version: app.getVersion(),
  arch: process.arch
}));
ipcMain.handle('tgkid:setGhostMode', (_, enabled) => tgService.setGhostMode(enabled));
ipcMain.handle('tgkid:getFolders', () => tgService.getFolders());
ipcMain.handle('tgkid:getDialogs', (_, limit) => tgService.getDialogs(limit));
ipcMain.handle('tgkid:getMessages', (_, opts) => tgService.getMessages(opts));
ipcMain.handle('tgkid:searchMessages', (_, opts) => tgService.searchMessages(opts));
ipcMain.handle('tgkid:downloadMessageMedia', (_, opts) => tgService.downloadMessageMedia(opts));
ipcMain.handle('tgkid:markAsRead', (_, peerId) => tgService.markAsRead(peerId));
ipcMain.handle('tgkid:sendMessage', (_, opts) => tgService.sendMessage(opts));
ipcMain.handle('tgkid:sendFile', (_, opts) => tgService.sendFile(opts));
ipcMain.handle('tgkid:editMessage', (_, opts) => tgService.editMessage(opts));
ipcMain.handle('tgkid:deleteMessages', (_, opts) => tgService.deleteMessages(opts));
ipcMain.handle('tgkid:toggleMute', (_, opts) => tgService.toggleMute(opts));
ipcMain.handle('tgkid:exportChat', (_, opts) => tgService.exportChat(opts));
ipcMain.handle('tgkid:stopExport', () => tgService.stopExport());

function showMainWindow() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function setupTray() {
  if (tray) return;
  tray = new Tray(appIcon);
  tray.setToolTip('TG-KID');
  const trayMenu = Menu.buildFromTemplate([
    { label: 'Open TG-KID', click: showMainWindow },
    {
      label: 'Deleted & Edited History',
      click: () => {
        showMainWindow();
        if (win && !win.isDestroyed()) win.webContents.send('tgkid:open-history');
      }
    },
    { label: 'Open Save Folder', click: () => shell.openPath(ensureRootDownloadDir()) },
    { type: 'separator' },
    { label: 'Quit TG-KID', click: () => { isQuitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(trayMenu);
  tray.on('click', showMainWindow);
  tray.on('double-click', showMainWindow);
}

function buildMenu() {
  return Menu.buildFromTemplate([
    {
      label: 'TG-KID',
      submenu: [
        {
          label: 'Deleted & Edited History',
          accelerator: 'CmdOrCtrl+Shift+H',
          click: () => {
            if (win && !win.isDestroyed()) win.webContents.send('tgkid:open-history');
          }
        },
        { label: 'Reload UI', accelerator: 'CmdOrCtrl+R', click: () => win && win.reload() },
        { label: 'Toggle Developer Tools', accelerator: 'CmdOrCtrl+Shift+I', click: () => win && win.webContents.toggleDevTools() },
        { type: 'separator' },
        { label: 'Quit TG-KID', accelerator: 'CmdOrCtrl+Q', click: () => { isQuitting = true; app.quit(); } }
      ]
    },
    { role: 'editMenu' },
    { role: 'viewMenu' }
  ]);
}

function createWindow() {
  settings = loadSettings();
  appIcon = createAppIcon();
  app.setAppUserModelId('com.tgkid.app');

  tgService = new TelegramService({
    userDataDir: app.getPath('userData'),
    historyStore,
    getSettings: () => ({ downloadDir: ensureRootDownloadDir(), ...settings }),
    onEvent: (channel, payload) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send(channel, payload);
      }
    }
  });

  Menu.setApplicationMenu(buildMenu());
  setupTray();

  const b = settings.bounds || {};
  win = new BrowserWindow({
    width: Number(b.width) || 1220,
    height: Number(b.height) || 780,
    ...(Number.isFinite(b.x) && Number.isFinite(b.y) ? { x: b.x, y: b.y } : {}),
    minWidth: 780,
    minHeight: 500,
    title: 'TG-KID',
    icon: appIcon,
    backgroundColor: '#17212b',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#17212b',
      symbolColor: '#7f91a4',
      height: 28
    },
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  });

  win.setMenuBarVisibility(false);
  if (b.maximized) win.maximize();

  const saveBounds = () => {
    if (!win || win.isDestroyed()) return;
    const maximized = win.isMaximized();
    if (!maximized) {
      const rect = win.getBounds();
      settings.bounds = { ...rect, maximized: false };
    } else {
      settings.bounds = { ...(settings.bounds || {}), maximized: true };
    }
    saveSettings(settings);
  };
  win.on('resize', saveBounds);
  win.on('move', saveBounds);
  win.on('maximize', saveBounds);
  win.on('unmaximize', saveBounds);

  win.webContents.on('context-menu', (_, params) => {
    if (!params.isEditable && !params.selectionText) return;
    const template = [];
    if (params.misspelledWord && params.dictionarySuggestions.length) {
      for (const s of params.dictionarySuggestions.slice(0, 5)) {
        template.push({ label: s, click: () => win.webContents.replaceMisspelling(s) });
      }
      template.push({ type: 'separator' });
    }
    if (params.isEditable) template.push({ role: 'cut', enabled: params.editFlags.canCut });
    if (params.selectionText) template.push({ role: 'copy', enabled: params.editFlags.canCopy });
    if (params.isEditable) template.push({ role: 'paste', enabled: params.editFlags.canPaste });
    template.push({ role: 'selectAll' });
    Menu.buildFromTemplate(template).popup({ window: win });
  });

  win.on('close', (event) => {
    if (!isQuitting && settings.closeToTray) {
      event.preventDefault();
      saveBounds();
      win.hide();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });

  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', showMainWindow);
  app.on('before-quit', async () => {
    isQuitting = true;
    if (tgService) {
      try { await tgService.disconnect(); } catch {}
    }
  });
  app.whenReady().then(createWindow);
}

app.on('window-all-closed', () => {
  if (isQuitting || !settings || !settings.closeToTray) app.quit();
});
