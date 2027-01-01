'use strict';
// Thin wrappers over Node's OpenSSL: AES-256-GCM + scrypt. No home-made cryptography.
const c = require('crypto');
const SCRYPT = { N: 1 << 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const kdf = (secret, salt) => c.scryptSync(String(secret).normalize('NFKC'), salt, 32, SCRYPT);
function seal(key, plain, aad = '') {
  const iv = c.randomBytes(12);
  const x = c.createCipheriv('aes-256-gcm', key, iv); x.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([x.update(Buffer.from(plain)), x.final()]);
  return Buffer.concat([iv, x.getAuthTag(), ct]).toString('base64');
}
function open(key, b64, aad = '') {
  const b = Buffer.from(b64, 'base64');
  const x = c.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 });
  x.setAAD(Buffer.from(aad)); x.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([x.update(b.subarray(28)), x.final()]);
}
function hashPin(pin) { const s = c.randomBytes(16); return s.toString('base64') + '.' + kdf(pin, s).toString('base64'); }
const pinFails = new Map();
function checkPin(pin, stored) {
  if (!stored) return true;
  const f = pinFails.get(stored) || { n: 0, until: 0 };
  if (Date.now() < f.until) return false;
  const [s, h] = stored.split('.');
  const ok = c.timingSafeEqual(kdf(pin || '', Buffer.from(s, 'base64')), Buffer.from(h, 'base64'));
  if (ok) pinFails.delete(stored);
  else { f.n++; if (f.n >= 5) f.until = Date.now() + Math.min(300000, 15000 * 2 ** (f.n - 5)); pinFails.set(stored, f); }
  return ok;
}
function genPassword(len = 18, symbols = true) {
  const a = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789' + (symbols ? '!@#$%^&*-_=+?' : '');
  let s = ''; do { s = Array.from({ length: Math.max(8, Math.min(64, len)) }, () => a[c.randomInt(a.length)]).join(''); }
  while (!/[a-z]/.test(s) || !/[A-Z]/.test(s) || !/\d/.test(s) || (symbols && !/[^\w]|_/.test(s)));
  return s;
}
module.exports = { kdf, seal, open, hashPin, checkPin, genPassword, randomBytes: c.randomBytes, uuid: c.randomUUID };
