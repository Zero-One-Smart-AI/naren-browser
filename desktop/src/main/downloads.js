'use strict';
const { app, dialog, shell, Notification } = require('electron');
const fs = require('fs');
const path = require('path');
const { uuid } = require('./crypto');
// File types that can run code when opened.
const DANGER = new Set('exe msi msix appx bat cmd com scr pif vbs vbe js jse wsf wsh ps1 psm1 reg hta cpl jar lnk inf dll sys application gadget msp mst scf url apk aab dmg pkg app command sh run deb rpm appimage desktop iso img vhd vhdx docm xlsm pptm xll one chm'.split(' '));
const ext = n => path.extname(n).slice(1).toLowerCase();
const safeName = n => (path.basename(n || 'download').replace(/[<>:"/\\|?*\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/[. ]+$/, '') || 'download').slice(0, 180);
function unique(dir, name) { const e = path.extname(name), b = path.basename(name, e); let p = path.join(dir, name), i = 1; while (fs.existsSync(p) || fs.existsSync(p + '.naren-part')) p = path.join(dir, `${b} (${i++})${e}`); return p; }

class Download {
  constructor(browser, profile, rec) { Object.assign(this, { browser, item: null, speed: 0, ...rec }); this.p = profile; this.profile = profile.id; }
  get live() { return !!this.item; }
  view() { const { id, url, name, path: p, total, received, state, danger, at, speed, why } = this; return { id, url, name, path: p, total, received, state, danger, at, speed, why, live: this.live, exists: state === 'done' ? this.there() : undefined }; }
  /** Looked up in the background every few seconds; the list is drawn far more often than that. */
  there() { const n = Date.now(); if (!(n - this.looked < 4000)) { this.looked = n; fs.promises.access(this.path).then(() => true, () => false).then(v => { if (v !== this.found) { this.found = v; this.browser.pushAll(this.p); } }); } return this.found ?? true; }
  record() { const { id, url, chain, name, path: p, part, total, received, state, danger, at, etag, modified, mime } = this; return { id, url, chain, name, path: p, part, total, received, state: state === 'active' ? 'paused' : state, danger, at, etag, modified, mime }; }
}
module.exports = B => {
  const persist = d => { const f = d.p.downloadsFile, l = f.data.items, i = l.findIndex(x => x.id === d.id); i < 0 ? l.push(d.record()) : l[i] = d.record(); if (l.length > 300) l.splice(0, l.length - 300); f.save(); B.pushAll(d.p); };
  function finish(d) {
    // Files download under a .naren-part name and only get their real name once complete (and, if risky, accepted).
    try { if (fs.existsSync(d.path)) d.path = unique(path.dirname(d.path), d.name); fs.renameSync(d.part, d.path); d.state = 'done';
      if (process.platform === 'win32') try { fs.writeFileSync(d.path + ':Zone.Identifier', `[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=${d.url.slice(0, 1000)}\r\n`); } catch {}
      if (Notification.isSupported() && !process.env.NAREN_TEST && !B.focused?.win.isFocused()) new Notification({ title: B.t('Download complete', d.p), body: d.name }).show();
    } catch (e) { d.state = 'failed'; d.why = e.message; }
    persist(d);
  }
  /** The same progress on the taskbar button of the window. */
  const meter = p => { const l = B.downloads.filter(d => d.p === p && d.item && !d.item.isPaused()), total = l.reduce((n, d) => n + d.total, 0), v = !l.length ? -1 : l.every(d => d.total > 0) ? l.reduce((n, d) => n + d.received, 0) / total : 2; for (const w of B.windows) if (w.profile === p && !w.win.isDestroyed()) w.win.setProgressBar(v); B.meter = v; };
  function track(d, item) {
    d.item = item; d.state = 'active'; let last = Date.now(), lb = item.getReceivedBytes();
    const sync = () => { d.total = item.getTotalBytes(); d.received = item.getReceivedBytes(); d.etag = item.getETag(); d.modified = item.getLastModifiedTime(); d.chain = item.getURLChain(); d.mime = item.getMimeType(); };
    item.on('updated', (_e, s) => { sync(); const n = Date.now(); if (n - last > 600) { const v = (d.received - lb) / (n - last) * 1000; d.speed = d.speed ? d.speed * .7 + v * .3 : v; last = n; lb = d.received; } d.state = s === 'interrupted' ? 'interrupted' : item.isPaused() ? 'paused' : 'active'; B.pushAll(d.p); meter(d.p); if (n - (d.saved || 0) > 3000) { d.saved = n; persist(d); } });
    item.once('done', (_e, s) => { sync(); d.item = null; d.speed = 0; if (s === 'completed') { if (d.danger && !d.accepted) { d.state = 'check'; persist(d); } else finish(d); } else { d.state = s === 'cancelled' ? 'cancelled' : 'failed'; if (s === 'cancelled') fs.rm(d.part, { force: true }, () => {}); persist(d); } meter(d.p); });
  }
  const pending = new Map(); // url → preset (retry, resume, "save as")
  B.downloadStart = (profile, item, wc) => {
    const url = item.getURL(), preset = pending.get(item.getURLChain()[0]) || pending.get(url); pending.delete(url); pending.delete(item.getURLChain()[0]);
    if (preset?.resume) { track(preset.resume, item); return; }
    if (B.policy.disableDownloads) { item.cancel(); return; }
    const dir = B.downloadDir(profile), name = preset?.name || safeName(item.getFilename()); let target = preset?.path || unique(dir, name);
    if (!preset?.path && profile.settings.askDownload && !process.env.NAREN_TEST) { const r = dialog.showSaveDialogSync({ defaultPath: target }); if (!r) { item.cancel(); return; } target = r; }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const d = new Download(B, profile, { id: uuid(), url, name: path.basename(target), path: target, part: target + '.naren-part', at: Date.now(), danger: DANGER.has(ext(target)) || (profile.settings.shield && profile.settings.threatProtection && B.shield.isThreat(url)) });
    item.setSavePath(d.part); B.downloads.push(d); track(d, item); persist(d);
    if (d.danger) B.winFor(wc, profile)?.bar({ key: 'dl' + d.id, icon: 'warn', text: B.t('This type of file can harm your computer. Keep it only if you trust the site.', profile) + ' — ' + d.name, buttons: [['discard', 'Discard'], ['keep', 'Keep']] }).then(v => v && B.downloadAct(profile, d.id, v));
    B.winFor(wc, profile)?.ui('download-started', d.view());
  };
  B.loadDownloads = p => { for (const r of p.downloadsFile.data.items) B.downloads.push(new Download(B, p, { ...r, state: r.state === 'active' ? 'paused' : r.state })); };
  B.downloadDir = p => p.settings.downloadDir || app.getPath('downloads');
  B.downloadAct = async (p, id, act) => {
    const d = B.downloads.find(x => x.id === id && x.profile === p.id); if (!d) return;
    if (act === 'pause') { d.item?.pause(); d.state = 'paused'; persist(d); meter(p); }
    else if (act === 'resume') {
      if (d.item) { d.item.resume(); d.state = 'active'; B.pushAll(p); }
      else { let have = 0; try { have = fs.statSync(d.part).size; } catch {} if (!have || !(d.etag || d.modified)) return B.downloadAct(p, id, 'retry'); pending.set(d.chain?.[0] || d.url, { resume: d });
        p.session.createInterruptedDownload({ path: d.part, urlChain: d.chain || [d.url], mimeType: d.mime, offset: have, length: d.total, lastModified: d.modified, eTag: d.etag, startTime: d.at / 1000 }); setTimeout(() => d.item?.resume(), 50); }
    }
    else if (act === 'cancel') { if (d.item) d.item.cancel(); else { d.state = 'cancelled'; fs.rm(d.part, { force: true }, () => {}); persist(d); } }
    else if (act === 'retry') { fs.rmSync(d.part, { force: true }); pending.set(d.url, { path: d.path, name: d.name }); B.downloadAct(p, id, 'remove'); p.session.downloadURL(d.url); }
    else if (act === 'keep') { d.accepted = true; if (d.state === 'check') finish(d); }
    else if (act === 'discard') { if (d.item) d.item.cancel(); fs.rm(d.part, { force: true }, () => {}); d.state = 'cancelled'; persist(d); }
    else if (act === 'open') { if (d.state === 'done') { if (d.danger && dialog.showMessageBoxSync({ type: 'warning', buttons: [B.t('Cancel', p), B.t('Open', p)], defaultId: 0, cancelId: 0, message: B.t('Open this file?', p), detail: d.name + '\n' + B.t('It can run programs on this computer.', p) }) !== 1) return; return shell.openPath(d.path); } }
    else if (act === 'folder') { shell.showItemInFolder(d.path); }
    else if (act === 'remove') { if (d.item) d.item.cancel(); B.downloads = B.downloads.filter(x => x !== d); p.downloadsFile.data.items = p.downloadsFile.data.items.filter(x => x.id !== id); p.downloadsFile.save(); B.pushAll(p); }
  };
  B.downloadAs = async (win, url) => { const name = safeName(decodeURIComponent(new URL(url).pathname.split('/').pop() || 'page.html')); const r = await dialog.showSaveDialog(win.win, { defaultPath: path.join(B.downloadDir(win.profile), name) }); if (r.canceled) return; pending.set(url, { path: r.filePath, name: path.basename(r.filePath) }); (win.focusedTab?.wc || win.profile.session).downloadURL(url); };
};
module.exports.safeName = safeName; module.exports.unique = unique; module.exports.DANGER = DANGER;
