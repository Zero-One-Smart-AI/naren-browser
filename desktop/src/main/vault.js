'use strict';
// Passwords. The vault key is random; it is wrapped either by the OS keychain or by a master password.
const { net, safeStorage, systemPreferences } = require('electron');
const crypto = require('crypto');
const { JsonFile } = require('./store');
const { kdf, seal, open, randomBytes, uuid } = require('./crypto');

const osKeychain = () => { try { if (process.env.NAREN_TEST_KEYS) { safeStorage.setUsePlainTextEncryption(true); return true; } return safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && ['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend())); } catch { return false; } };

class Vault {
  constructor(file, ephemeral) { this.f = new JsonFile(file, { mode: '', salt: '', wrapped: '', blob: '' }, { ephemeral }); this.key = null; this.items = []; this.ephemeral = ephemeral; }
  status() { return { ready: !!this.f.data.mode, mode: this.f.data.mode, locked: !this.key, keychain: osKeychain(), count: this.key ? this.live().length : null }; }
  live() { return this.items.filter(x => !x.del); }
  setup(master) {
    if (this.ephemeral) throw new Error('Passwords are not saved in private or guest windows');
    if (!this.key) { if (this.f.data.mode) throw new Error('Unlock first'); this.key = randomBytes(32); }
    this.wrap(master); this.persist();
  }
  wrap(master) {
    const d = this.f.data;
    if (master) {
      if (master.length < 8) throw new Error('Use at least 8 characters');
      const salt = randomBytes(16); d.mode = 'master'; d.salt = salt.toString('base64'); d.wrapped = seal(kdf(master, salt), this.key, 'vault');
    } else {
      if (!osKeychain()) throw new Error('This computer has no secure keychain. Set a master password.');
      d.mode = 'os'; d.salt = ''; d.wrapped = safeStorage.encryptString(this.key.toString('base64')).toString('base64');
    }
  }
  unlock(master) {
    const d = this.f.data; if (!d.mode) return false;
    try {
      this.key = d.mode === 'os' ? Buffer.from(safeStorage.decryptString(Buffer.from(d.wrapped, 'base64')), 'base64') : open(kdf(master || '', Buffer.from(d.salt, 'base64')), d.wrapped, 'vault');
      this.items = d.blob ? JSON.parse(open(this.key, d.blob, 'items')) : [];
      return true;
    } catch { this.key = null; return false; }
  }
  auto() { if (!this.key && this.f.data.mode === 'os') this.unlock(); return !!this.key; }
  lock() { this.key = null; this.items = []; }
  need() { if (!this.auto()) throw new Error('Passwords are locked'); }
  persist() { this.f.data.blob = seal(this.key, JSON.stringify(this.items), 'items'); this.f.flush(); }
  async confirmUser(reason) { if (process.platform === 'darwin' && systemPreferences.canPromptTouchID()) await systemPreferences.promptTouchID(reason); }
  list() { this.need(); return this.live().map(({ pass, ...x }) => ({ ...x, length: pass.length })); }
  reveal(id) { this.need(); return this.live().find(x => x.id === id)?.pass ?? ''; }
  put({ id, origin, user, pass, note = '' }) {
    this.need();
    const o = new URL(/^[a-z]+:\/\//i.test(origin) ? origin : 'https://' + origin).origin;
    let it = this.live().find(x => id ? x.id === id : x.origin === o && x.user === user);
    if (it) Object.assign(it, { origin: o, user, note, mod: Date.now(), breached: pass === it.pass ? it.breached : undefined, pass });
    else this.items.push(it = { id: uuid(), origin: o, user, pass, note, mod: Date.now() });
    this.persist(); return it.id;
  }
  remove(id) { this.need(); const it = this.items.find(x => x.id === id); if (it) { Object.assign(it, { del: true, pass: '', user: '', note: '', mod: Date.now() }); this.persist(); } }
  /** Logins of this address, the last used first. One saved on http:// also belongs to the same site on https://, never the other way round. */
  forOrigin(origin) { const old = /^https:\/\/[^:]+$/.test(origin) ? origin.replace('https:', 'http:') : ''; return this.auto() ? this.live().filter(x => x.origin === origin || (old && x.origin === old)).sort((a, b) => (b.used || b.mod) - (a.used || a.mod)) : []; }
  touch(id) { const it = this.items.find(x => x.id === id); if (it) { it.used = Date.now(); this.persist(); } }
  /** Have I Been Pwned range API: only the first five characters of the SHA-1 leave the device. */
  async breaches() {
    this.need(); const out = {};
    for (const it of this.live()) {
      const h = crypto.createHash('sha1').update(it.pass).digest('hex').toUpperCase();
      const r = await net.fetch((process.env.NAREN_TEST_HIBP || 'https://api.pwnedpasswords.com/range/') + h.slice(0, 5), { headers: { 'Add-Padding': 'true' } });
      if (!r.ok) throw new Error('Breach service answered HTTP ' + r.status);
      const line = (await r.text()).split(/\r?\n/).find(l => l.startsWith(h.slice(5) + ':'));
      out[it.id] = it.breached = line ? +line.split(':')[1] : 0;
    }
    this.persist(); return out;
  }
}
/** Secrets such as AI keys. Without a keychain they stay in memory only. */
class Secrets {
  constructor(file, ephemeral) { this.f = new JsonFile(file, {}, { ephemeral }); this.mem = {}; }
  set(k, v) { this.mem[k] = v; if (!v) delete this.f.data[k]; else if (osKeychain()) this.f.data[k] = safeStorage.encryptString(v).toString('base64'); this.f.flush(); return !v || osKeychain(); }
  get(k) { if (this.mem[k]) return this.mem[k]; if (process.env.NAREN_TEST_KEYS) osKeychain(); try { return this.f.data[k] ? this.mem[k] = safeStorage.decryptString(Buffer.from(this.f.data[k], 'base64')) : ''; } catch { return ''; } }
}
module.exports = { Vault, Secrets, osKeychain };
