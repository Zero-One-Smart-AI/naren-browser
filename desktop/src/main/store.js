'use strict';
// Small JSON stores with atomic writes. Ephemeral stores (private/guest) never touch the disk.
const fs = require('fs');
const path = require('path');

class JsonFile {
  constructor(file, defaults, { ephemeral = false, delay = 400 } = {}) {
    this.delay = delay;
    this.file = file; this.ephemeral = ephemeral; this.timer = null;
    this.data = structuredClone(defaults);
    if (!ephemeral) {
      try { this.data = merge(this.data, JSON.parse(fs.readFileSync(file, 'utf8'))); }
      catch (e) {
        if (e.code !== 'ENOENT') { try { fs.copyFileSync(file, file + '.corrupt'); } catch {} }
      }
    }
  }
  save() {
    this.rev = (this.rev || 0) + 1;
    if (this.ephemeral || this.timer) return;
    this.timer = setTimeout(() => this.write(), this.delay);
  }
  /** While browsing: the disk works in the background, so that a slow disk or a virus scanner never holds up a click. */
  async write() {
    this.timer = null; if (this.writing) { this.again = true; return; } const n = this.gen = (this.gen || 0) + 1, tmp = this.file + '.new'; this.writing = true;
    try { const s = JSON.stringify(this.data); await fs.promises.mkdir(path.dirname(this.file), { recursive: true }); await fs.promises.writeFile(tmp, s, { mode: 0o600 }); if (n === this.gen) { await fs.promises.rename(tmp, this.file); if (n !== this.gen) this.flush(); } } catch (e) { console.error('save failed', this.file, e.message); }
    this.writing = false; if (this.again) { this.again = false; this.save(); }
  }
  flush() {
    this.gen = (this.gen || 0) + 1; clearTimeout(this.timer); this.timer = null;
    if (this.ephemeral) return;
    try { writeAtomic(this.file, JSON.stringify(this.data)); } catch (e) { console.error('save failed', this.file, e.message); }
  }
}
function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, content, { mode: 0o600 });
  fs.renameSync(tmp, file);
}
function merge(def, val) {
  if (Array.isArray(def) || def === null || typeof def !== 'object') return val === undefined ? def : val;
  if (val === null || typeof val !== 'object' || Array.isArray(val)) return def;
  const out = { ...def };
  for (const k of Object.keys(val)) {
    if (k === '__proto__') continue;
    out[k] = k in def ? merge(def[k], val[k]) : val[k];
  }
  return out;
}
module.exports = { JsonFile, writeAtomic, merge };
