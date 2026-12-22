# TG-KID (Encrypted Build Output)

Generated from the project source via `node scripts/build-encrypt.js`.

- Main-process Node files (`main.js`, `telegram-service.js`, `auth.js`, `extras.js`) are minified and wrapped with **AES-256-GCM** encrypted loaders.
- Sandbox/browser files (`preload.js`, `renderer/*`) are minified with `esbuild` so Electron sandbox and mobile WebView CSP remain strict.
- No `.env` credentials are included in this folder.
