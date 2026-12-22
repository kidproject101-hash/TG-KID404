const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'encrypt');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  ensureDir(dir);
}

// Wrap minified CommonJS Node source inside an AES-256-GCM encrypted payload
function encryptNodeJs(code) {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  // Split key halves & store base64 chunks so plain source isn't readable on disk
  const k1 = key.subarray(0, 16).toString('base64');
  const k2 = key.subarray(16).toString('base64');
  const ivB = iv.toString('base64');
  const tagB = tag.toString('base64');
  const payB = enc.toString('base64');

  return `'use strict';` +
    `(function(){` +
    `const c=require('crypto');` +
    `const k=Buffer.concat([Buffer.from(${JSON.stringify(k1)},'base64'),Buffer.from(${JSON.stringify(k2)},'base64')]);` +
    `const d=c.createDecipheriv('aes-256-gcm',k,Buffer.from(${JSON.stringify(ivB)},'base64'));` +
    `d.setAuthTag(Buffer.from(${JSON.stringify(tagB)},'base64'));` +
    `const s=Buffer.concat([d.update(Buffer.from(${JSON.stringify(payB)},'base64')),d.final()]).toString('utf8');` +
    `module._compile(s,__filename);` +
    `})();\n`;
}

// Obfuscate browser/sandbox JS without eval/new Function (CSP & sandbox safe)
function minifyJs(srcPath, platform, target) {
  const res = esbuild.buildSync({
    entryPoints: [srcPath],
    bundle: false,
    minify: true,
    legalComments: 'none',
    platform,
    target,
    write: false
  });
  return res.outputFiles[0].text;
}

function minifyCss(srcPath) {
  const res = esbuild.buildSync({
    entryPoints: [srcPath],
    bundle: false,
    minify: true,
    legalComments: 'none',
    write: false
  });
  return res.outputFiles[0].text;
}

function minifyHtml(srcPath) {
  const raw = fs.readFileSync(srcPath, 'utf8');
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .trim();
}

function buildEncryptedFolder() {
  cleanDir(outDir);
  ensureDir(path.join(outDir, 'renderer'));

  // 1) AES-256-GCM encrypted Node/Electron main-process files
  const nodeFiles = ['main.js', 'telegram-service.js', 'auth.js', 'extras.js'];
  for (const rel of nodeFiles) {
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) continue;
    const min = minifyJs(src, 'node', ['node20']);
    const encrypted = encryptNodeJs(min);
    fs.writeFileSync(path.join(outDir, rel), encrypted, 'utf8');
    console.log(`[AES-256-GCM] ${rel} (${(encrypted.length / 1024).toFixed(1)} KB)`);
  }

  // 2) Minified CSP/sandbox-safe JS files (no eval needed)
  const browserFiles = [
    'preload.js',
    'renderer.js',
    'renderer/app.js',
    'renderer/mobile-adapter.js'
  ];
  for (const rel of browserFiles) {
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) continue;
    const min = minifyJs(src, 'browser', ['es2018', 'safari14']);
    const dest = path.join(outDir, rel);
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, min, 'utf8');
    console.log(`[MINIFIED]    ${rel} (${(min.length / 1024).toFixed(1)} KB)`);
  }

  // 3) Minified CSS
  for (const rel of ['styles.css', 'renderer/styles.css']) {
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) continue;
    const min = minifyCss(src);
    const dest = path.join(outDir, rel);
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, min, 'utf8');
    console.log(`[CSS MIN]     ${rel} (${(min.length / 1024).toFixed(1)} KB)`);
  }

  // 4) Minified HTML
  for (const rel of ['index.html', 'renderer/index.html']) {
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) continue;
    const min = minifyHtml(src);
    const dest = path.join(outDir, rel);
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, min, 'utf8');
    console.log(`[HTML MIN]    ${rel} (${(min.length / 1024).toFixed(1)} KB)`);
  }

  // 5) Build manifests (NO .env copied!)
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const encPkg = {
    name: pkg.name,
    productName: pkg.productName || 'TG-KID',
    version: pkg.version,
    description: pkg.description,
    author: pkg.author || 'TG-KID',
    main: 'main.js',
    scripts: {
      start: 'electron .',
      dist: 'electron-builder --win nsis portable'
    },
    dependencies: {
      qrcode: pkg.dependencies.qrcode,
      telegram: pkg.dependencies.telegram
    },
    devDependencies: {
      electron: '33.4.11',
      'electron-builder': pkg.devDependencies['electron-builder']
    },
    build: {
      appId: 'com.tgkid.app',
      productName: 'TG-KID',
      electronVersion: '33.4.11',
      npmRebuild: false,
      asar: true,
      files: [
        'main.js',
        'preload.js',
        'telegram-service.js',
        'auth.js',
        'extras.js',
        'renderer/**',
        'package.json'
      ],
      win: {
        target: ['nsis', 'portable'],
        signAndEditExecutable: false
      },
      mac: {
        target: 'dmg'
      },
      linux: {
        target: 'AppImage'
      }
    }
  };
  fs.writeFileSync(path.join(outDir, 'package.json'), JSON.stringify(encPkg, null, 2) + '\n', 'utf8');

  const capSrc = path.join(root, 'capacitor.config.json');
  if (fs.existsSync(capSrc)) {
    fs.copyFileSync(capSrc, path.join(outDir, 'capacitor.config.json'));
  }

  fs.writeFileSync(
    path.join(outDir, 'README.md'),
    '# TG-KID (Encrypted Build Output)\n\n' +
    'Generated from the project source via `node scripts/build-encrypt.js`.\n\n' +
    '- Main-process Node files (`main.js`, `telegram-service.js`, `auth.js`, `extras.js`) are minified and wrapped with **AES-256-GCM** encrypted loaders.\n' +
    '- Sandbox/browser files (`preload.js`, `renderer/*`) are minified with `esbuild` so Electron sandbox and mobile WebView CSP remain strict.\n' +
    '- No `.env` credentials are included in this folder.\n',
    'utf8'
  );

  console.log('\nEncrypted project written to encrypt/');
}

buildEncryptedFolder();
