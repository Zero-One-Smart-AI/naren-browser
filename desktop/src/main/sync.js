'use strict';
// End-to-end encrypted sync through a folder the person already syncs (OneDrive, Google Drive, Syncthing, USB).
// Each device writes only its own file, so two devices never overwrite each other. The folder's owner sees ciphertext only.
const fs = require('fs');
const path = require('path');
const { kdf, seal, open, randomBytes } = require('./crypto');
const { writeAtomic } = require('./store');
const dirOf = f => path.join(f, 'NareN-Browser-Sync');

function connect(folder, passphrase) {
  if (!passphrase || passphrase.length < 10) throw new Error('Use a sync passphrase of at least 10 characters');
  const dir = dirOf(folder), meta = path.join(dir, 'meta.json');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(meta)) { const salt = randomBytes(16), key = kdf(passphrase, salt); writeAtomic(meta, JSON.stringify({ v: 1, salt: salt.toString('base64'), check: seal(key, 'naren-sync', 'check') })); return key; }
  const m = JSON.parse(fs.readFileSync(meta, 'utf8')), key = kdf(passphrase, Buffer.from(m.salt, 'base64'));
  try { open(key, m.check, 'check'); } catch { throw new Error('That passphrase does not match this sync folder'); }
  return key;
}
const file = (folder, id) => path.join(dirOf(folder), `device-${id}.nsync`);
function push(folder, key, id, snapshot) { writeAtomic(file(folder, id), seal(key, JSON.stringify(snapshot), id)); }
function pull(folder, key, ownId) {
  const out = [];
  for (const f of fs.readdirSync(dirOf(folder))) {
    const id = /^device-([\w-]+)\.nsync$/.exec(f)?.[1]; if (!id || id === ownId) continue;
    try { out.push({ id, ...JSON.parse(open(key, fs.readFileSync(path.join(dirOf(folder), f), 'utf8'), id)) }); } catch (e) { out.push({ id, error: 'unreadable' }); }
  }
  return out;
}
function removeDevice(folder, id) { if (/^[\w-]+$/.test(id)) fs.rmSync(file(folder, id), { force: true }); }
/** Last writer wins per item; deletions travel as tombstones. Returns true when anything changed. */
function mergeItems(local, remote) {
  const by = new Map(local.map(x => [x.id, x])); let changed = false;
  for (const r of remote || []) { const l = by.get(r.id); if (!l) { local.push(r); by.set(r.id, r); changed = true; } else if ((r.mod || 0) > (l.mod || 0)) { for (const k of Object.keys(l)) delete l[k]; Object.assign(l, r); changed = true; } }
  return changed;
}
module.exports = { connect, push, pull, removeDevice, mergeItems };
