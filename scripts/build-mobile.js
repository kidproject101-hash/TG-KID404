const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const emptyShim = path.join(root, 'mobile-src', 'shims', 'empty.js');
const cryptoShim = path.join(root, 'mobile-src', 'shims', 'crypto.js');
const pathBrowserify = require.resolve('path-browserify');

function readDotEnv(filePath) {
  const out = {};
  try {
    if (!fs.existsSync(filePath)) return out;
    for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      let v = trimmed.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      out[k] = v;
    }
  } catch {}
  return out;
}

const injectEnv = process.argv.includes('--inject-env');
const envFile = injectEnv ? readDotEnv(path.join(root, '.env')) : {};
const apiId = injectEnv ? Number(process.env.TG_API_ID || envFile.TG_API_ID || 0) : 0;
const apiHash = injectEnv ? String(process.env.TG_API_HASH || envFile.TG_API_HASH || '').trim() : '';

const aliasPlugin = {
  name: 'tgkid-browser-shims',
  setup(build) {
    const map = {
      crypto: cryptoShim,
      fs: emptyShim,
      net: emptyShim,
      socks: emptyShim,
      os: emptyShim,
      util: emptyShim,
      'node-localstorage': emptyShim,
      path: pathBrowserify
    };
    const rx = new RegExp(`^(${Object.keys(map).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`);
    build.onResolve({ filter: rx }, (args) => ({ path: map[args.path] }));
  }
};

esbuild.build({
  entryPoints: [path.join(root, 'mobile-src', 'mtproto-bridge.js')],
  bundle: true,
  minify: true,
  platform: 'browser',
  target: ['es2018', 'safari14'],
  outfile: path.join(root, 'renderer', 'mobile-adapter.js'),
  plugins: [aliasPlugin],
  banner: {
    js: 'try{if(typeof globalThis!=="undefined"){if(typeof globalThis.global==="undefined")globalThis.global=globalThis;if(typeof globalThis.process==="undefined")globalThis.process={env:{},platform:"browser",version:"v20.0.0",nextTick:function(f){var a=[].slice.call(arguments,1);Promise.resolve().then(function(){f.apply(null,a);});},cwd:function(){return"/";}};}}catch(_e){}'
  },
  define: {
    global: 'globalThis',
    __TGKID_BUILD_API_ID__: JSON.stringify(apiId || 0),
    __TGKID_BUILD_API_HASH__: JSON.stringify(apiHash || '')
  }
}).then(() => {
  const sizeKb = (fs.statSync(path.join(root, 'renderer', 'mobile-adapter.js')).size / 1024).toFixed(1);
  console.log(`Built renderer/mobile-adapter.js (${sizeKb} KB, embeddedCreds=${Boolean(apiId && apiHash)})`);
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
