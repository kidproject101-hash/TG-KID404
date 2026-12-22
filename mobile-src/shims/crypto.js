const { Buffer } = require('buffer');
const sha = require('sha.js');

function randomBytes(size) {
  const arr = new Uint8Array(size);
  globalThis.crypto.getRandomValues(arr);
  return Buffer.from(arr);
}

function createHash(algorithm) {
  const algo = String(algorithm || 'sha256').toLowerCase().replace('-', '');
  const h = sha(algo);
  return {
    update(data) {
      h.update(Buffer.isBuffer(data) ? data : Buffer.from(data));
      return this;
    },
    digest() {
      return Buffer.from(h.digest());
    }
  };
}

// Awaited inside GramJS Password.js computeHash(); uses native WebCrypto PBKDF2-SHA512
async function pbkdf2Sync(password, salt, iterations, keylen, digest) {
  const hashName = String(digest || 'sha512').toUpperCase().replace(/^SHA(\d+)$/, 'SHA-$1');
  const pwBytes = Buffer.isBuffer(password) ? password : Buffer.from(password);
  const saltBytes = Buffer.isBuffer(salt) ? salt : Buffer.from(salt);
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    pwBytes,
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: Number(iterations), hash: hashName },
    key,
    Number(keylen) * 8
  );
  return Buffer.from(bits);
}

module.exports = {
  randomBytes,
  createHash,
  pbkdf2Sync,
  default: { randomBytes, createHash, pbkdf2Sync }
};
