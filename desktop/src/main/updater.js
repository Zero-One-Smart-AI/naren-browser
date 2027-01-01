'use strict';
// Updates: an Ed25519-signed manifest names the version and the SHA-512 of each installer. Unsigned, altered or older = refused.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { net, shell } = require('electron');
const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
function verifyManifest(text, publicKeyPem) {
  const m = JSON.parse(text), payload = Buffer.from(m.payload, 'base64');
  if (!crypto.verify(null, payload, publicKeyPem, Buffer.from(m.signature, 'base64'))) throw new Error('Update signature is not valid');
  return JSON.parse(payload);
}
const platformKey = () => `${process.platform}-${process.arch}` + (process.platform === 'linux' ? (process.env.APPIMAGE ? '-appimage' : '-deb') : '');
class Updater {
  constructor(conf, version, dir) { this.conf = conf; this.version = version; this.dir = dir; this.state = { status: 'idle' }; }
  async check() {
    if (!this.conf.publicKey) return this.state = { status: 'off', message: 'No update key is built into this copy' };
    this.state = { status: 'checking' };
    try {
      const r = await net.fetch(this.conf.manifestUrl, { cache: 'no-store' }); if (!r.ok) throw new Error('Update server answered HTTP ' + r.status);
      const m = verifyManifest(await r.text(), this.conf.publicKey);
      if (cmp(m.version, this.version) <= 0) return this.state = { status: 'current', version: this.version };
      const f = m.files[platformKey()];
      return this.state = f ? { status: 'available', version: m.version, notes: m.notes || '', file: f } : { status: 'current', version: this.version, message: 'No build for this platform yet' };
    } catch (e) { return this.state = { status: 'error', message: e.message }; }
  }
  async download() {
    const { file, version } = this.state; if (!file) throw new Error('Nothing to download');
    this.state = { ...this.state, status: 'downloading' };
    try {
      const url = new URL(file.url, this.conf.manifestUrl);
      const r = await net.fetch(url.href); if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (crypto.createHash('sha512').update(buf).digest('hex') !== file.sha512) throw new Error('Downloaded file does not match its signed checksum');
      fs.mkdirSync(this.dir, { recursive: true });
      const out = path.join(this.dir, `${version}__${path.basename(url.pathname)}`); fs.writeFileSync(out, buf, { mode: 0o755 });
      // keep the two newest verified installers so the person can go back one version
      for (const o of this.installers().slice(2)) fs.rmSync(o.path, { force: true });
      return this.state = { status: 'ready', version, path: out };
    } catch (e) { return this.state = { status: 'error', message: e.message }; }
  }
  installers() { try { return fs.readdirSync(this.dir).filter(f => f.includes('__')).map(f => ({ version: f.split('__')[0], path: path.join(this.dir, f) })).sort((a, b) => cmp(b.version, a.version)); } catch { return []; } }
  rollbackOptions() { return this.installers().filter(x => cmp(x.version, this.version) < 0).map(x => x.version); }
  run(version) { const f = this.installers().find(x => x.version === version); if (!f) throw new Error('Installer not found'); return shell.openPath(f.path); }
}
module.exports = { Updater, verifyManifest, cmp, platformKey };
