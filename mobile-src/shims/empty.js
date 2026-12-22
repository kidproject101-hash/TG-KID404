class LocalStorage {}

module.exports = {
  LocalStorage,
  type: () => 'Mobile',
  release: () => '',
  platform: () => 'browser',
  arch: () => 'arm64',
  hostname: () => 'tgkid-mobile',
  inspect: (x) => {
    try { return typeof x === 'string' ? x : JSON.stringify(x); } catch { return String(x); }
  },
  promisify: (fn) => fn,
  debuglog: () => () => {},
  createConnection: () => { throw new Error('TCP sockets unavailable in browser build'); },
  Socket: class Socket {}
};
