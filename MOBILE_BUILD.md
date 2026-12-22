# TG-KID Mobile Build Guide (Android `.apk` & iOS `.ipa`)

TG-KID now includes a **responsive Nicegram / Telegram mobile UI** (`renderer/`), a **Capacitor** configuration (`capacitor.config.json`), and a **GitHub Actions** cloud workflow (`.github/workflows/build-mobile.yml`) to build both Android `.apk` and unsigned iOS `.ipa` files.

## 1. Preview Mobile UX/UI Immediately
- Run `npm start` and resize the TG-KID window narrower than **768px** to preview the mobile Telegram/Nicegram interface:
  - Single-column chat list ↔ full-screen chat with **Back** button
  - Edge **swipe-right** from the left side of a chat to return to chats
  - **Bottom navigation bar** (`Contacts`, `Calls`, `Chats`, `Settings`)
  - **Floating compose button** (`New Group`, `New Channel`, `Contacts`, `Saved Messages`)
  - **Long-press** context menu on chats and messages
  - Safe-area insets & bottom-sheet modals

## 2. Build APK & IPA via GitHub Actions (No macOS or Android SDK Needed)
1. Push this repository to GitHub (make sure `.env` stays ignored by `.gitignore`).
2. Open the **Actions** tab on GitHub and run **Build TG-KID Mobile (APK & IPA)**.
3. Download both artifacts when finished:
   - `tg-kid-android-debug-apk` (`app-debug.apk`) — install directly on Android.
   - `tg-kid-ios-unsigned-ipa` (`tg-kid-ios-unsigned.ipa`) — sideload on iOS using AltStore, Sideloadly, or TrollStore (or sign with an Apple Developer certificate).

## 3. Build Android APK Locally on Windows (Optional)
Install **Android Studio** (with Java 17 & Android SDK), then run:
```powershell
npm install --no-save @capacitor/core@6 @capacitor/cli@6 @capacitor/android@6
npx cap add android
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```
Output APK: `android\app\build\outputs\apk\debug\app-debug.apk`

> **Note about iOS:** Compiling an `.ipa` locally requires **macOS + Xcode**. On Windows, use the included GitHub Actions macOS workflow.

> **Important MTProto Note:** Desktop TG-KID uses Node.js + Electron IPC (`main.js` + `telegram-service.js`). Inside standalone Capacitor APK/IPA builds, `renderer/mobile-adapter.js` provides a safe UI shim so the mobile shell renders cleanly. To connect directly to Telegram MTProto from inside the standalone mobile app, bundle a browser/WebSocket build of GramJS (`telegram`) and wire it into `renderer/mobile-adapter.js`.
