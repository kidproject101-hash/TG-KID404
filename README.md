# TG-KID

Official **Telegram GUI** in Electron with **Ghost Mode** and **Bulk Chat / Group / Channel Downloader & Exporter** built directly into Telegram's own interface — no `api_id` or `api_hash` required.

## Run
```powershell
npm start
```

## Build installer
```powershell
npm run dist
```

## Built-In Telegram Features
- **`👻 Ghost` Toggle (Top-Left Sidebar Header, next to Search)**:
  - **ON by default** (green `👻 Ghost` pill).
  - Read private chats, private groups, channels, and stories inside real Telegram without sending read receipts (`readHistory` / `readMessageContents` / `readStories`), typing indicators, or online status.
  - Click **`👻 Ghost`** anytime to switch back to normal read receipts (`👁 Read`).
- **`✓✓` Button (Inside Every Open Chat Header)**:
  - Explicitly marks the current chat as read whenever you want, even while Ghost Mode is ON.
- **`⬇ Save` Button (Inside Every Open Chat Header) & `⬇ Save Selected` (Selection Bar)**:
  - Batch-downloads photos, videos/GIFs, voice/audio, and files/documents plus `messages.html` & `messages.json` from any chat, private group, or channel you belong to where saving is permitted (`Downloads\TG-KID\<ChatName>_<timestamp>\`), without marking messages as read.
  - Also supports selecting specific messages in Telegram and clicking **`⬇ Save Selected`**.
  - Respects Telegram's `noforwards` ("Restrict saving content") setting.
- **Auto-Save Downloads (Alt Menu → Downloads)**:
  - Regular file downloads inside Telegram automatically save to `Downloads\TG-KID` without Save-As popups.
- **`🕒` Deleted & Edited Message History (Sidebar Header, Chat Header, or `Ctrl+Shift+H`)**:
  - Automatically captures and saves deleted and edited messages from private chats, private groups, and channels while TG-KID is running (`userData/tg-kid-history.json`), and keeps them visible inline inside the chat.
  - Shows **Before → After** diffs for edited messages and original text/media info for deleted messages, with search, chat/type filters, and **⬇ Export HTML/JSON**.
- **Native Desktop App Behavior**:
  - **System Tray**: Closing the window minimizes TG-KID to the Windows System Tray so Ghost Mode and Deleted/Edited message capture keep running in the background (right-click the tray icon or press `Ctrl+Q` to quit).
  - **Remembers Window Size & Position** across launches, with native spellcheck + Cut/Copy/Paste right-click menu.
