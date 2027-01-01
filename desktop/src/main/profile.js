'use strict';
const { session } = require('electron');
const logins = require('./logins');
const path = require('path');
const fs = require('fs');
const { JsonFile } = require('./store');
const { SETTINGS } = require('./defaults');
const { Vault, Secrets } = require('./vault');
const { uuid, randomBytes } = require('./crypto');

class Profile {
  /** kind: normal | private | guest. Private and guest live in memory only. */
  constructor(browser, { id, name, color, kind = 'normal', base = null }) {
    Object.assign(this, { browser, id, name, color, kind, ephemeral: kind !== 'normal' });
    this.dir = path.join(browser.dataDir, 'profiles', id); const eph = { ephemeral: this.ephemeral };
    const f = (n, d) => new JsonFile(path.join(this.dir, n + '.json'), d, { ...eph, delay: ['history', 'favicons', 'stats'].includes(n) ? 4000 : 400 });
    this.settingsFile = f('settings', { ...SETTINGS, mods: {} });
    if (base) { const b = structuredClone(base.settingsFile.data); if (kind === 'guest') { b.shortcuts = SETTINGS.shortcuts; b.nt = { ...SETTINGS.nt, notes: false, todo: false }; } b.edu = { ...b.edu, active: false }; b.aiEnabled = kind === 'private' ? b.aiEnabled : false; this.settingsFile.data = b; }
    this.bookmarks = f('bookmarks', { items: [], reading: [] });
    this.historyFile = f('history', { items: [], closed: [] });
    this.perms = f('permissions', {}); this.zoom = f('zoom', {}); this.icons = f('favicons', {});
    this.notes = f('notes', { notes: [], todos: [], pdf: {} });
    this.stats = f('stats', { ads: 0, trackers: 0, cookies: 0, popups: 0, redirects: 0, threats: 0, https: 0, notices: 0, links: 0, since: Date.now(), days: {}, study: {} });
    this.sessionFile = f('session', { windows: {}, clean: true });
    this.downloadsFile = f('downloads', { items: [] });
    this.vault = new Vault(path.join(this.dir, 'vault.json'), this.ephemeral);
    this.secrets = kind === 'private' && base ? base.secrets : new Secrets(path.join(this.dir, 'secrets.json'), this.ephemeral);
    this.fpSeed = randomBytes(8).toString('hex');
    this.session = this.ephemeral ? session.fromPartition(`${kind}-${id}`) : session.fromPartition(`persist:profile-${id}`);
    this.httpAllowed = new Set(); this.threatAllowed = new Set(); this.upgraded = new Map();
    require('./bookmarks').liftOldBar(this);
    browser.setupSession(this); logins.start(this);
  }
  get settings() { return this.settingsFile.data; }
  set(key, value) { this.settingsFile.data[key] = value; (this.settingsFile.data.mods ||= {})[key] = Date.now(); this.settingsFile.save(); }
  files() { return [this.settingsFile, this.bookmarks, this.historyFile, this.perms, this.zoom, this.icons, this.notes, this.stats, this.sessionFile, this.downloadsFile]; }
  flush() { this.files().forEach(f => f.timer && f.flush()); }
  shieldOn(url) { try { return this.settings.shield && !this.settings.siteShieldOff[new URL(url).hostname]; } catch { return this.settings.shield; } }
  count(kind, n = 1) { const d = this.stats.data; d[kind] = (d[kind] || 0) + n; const day = localDay(); const t = d.days[day] ||= {}; t[kind] = (t[kind] || 0) + n; const keys = Object.keys(d.days).sort(); while (keys.length > 60) delete d.days[keys.shift()]; this.stats.save(); }
  addHistory(url, title) {
    if (this.kind === 'private' || !/^(https?|file):/.test(url)) return; const h = this.historyFile.data.items, last = h.at(-1);
    if (last?.url === url && Date.now() - last.at < 60000) { last.title = title || last.title; } else h.push({ url, title, at: Date.now() });
    if (h.length > 20000) h.splice(0, h.length - 20000); this.historyFile.save();
  }
  touchHistory(url, title) { const h = this.historyFile.data.items; for (let i = h.length - 1; i >= Math.max(0, h.length - 20); i--) if (h[i].url === url) { h[i].title = title; this.historyFile.save(); return; } }
  noteClosed(list) { this.historyFile.data.closed = list.map(({ nav, ...x }) => x); this.historyFile.save(); }
  topSites(n = 8) {
    const hide = new Set(this.settings.hiddenSites || []), by = new Map(), now = Date.now();
    for (const h of this.historyFile.data.items.slice(-6000)) { if (!/^http/.test(h.url)) continue; const o = new URL(h.url).origin; if (hide.has(o)) continue; const e = by.get(o) || { url: o + '/', title: '', score: 0 }; e.score += Math.max(0.05, 1 - (now - h.at) / 2592e6); if (h.url === o + '/' || !e.title) e.title = h.title || e.title; by.set(o, e); }
    return [...by.values()].sort((a, b) => b.score - a.score).slice(0, n).map(x => ({ ...x, favicon: this.icons.data[new URL(x.url).hostname] || '' }));
  }
  isBookmarked(url) { return this.bookmarks.data.items.some(b => !b.del && b.type === 'link' && b.url === url); }
  addBookmark(b) { const it = { id: uuid(), type: 'link', parent: null, at: Date.now(), mod: Date.now(), ...b }; this.bookmarks.data.items.push(it); this.bookmarks.save(); return it; }
  /** Changes when the bar may look different, so the toolbar fetches it only then. */
  get barRev() { return this.bookmarks.rev + '.' + this.icons.rev; }
  removeBookmark(id) { const kill = i => { for (const b of this.bookmarks.data.items) { if (b.id === i && !b.del) { b.del = true; b.mod = Date.now(); b.title = b.url = ''; this.bookmarks.data.items.filter(x => x.parent === i).forEach(x => kill(x.id)); } } }; kill(id); this.bookmarks.save(); }
  addReading(url, title) { if (this.bookmarks.data.reading.some(r => !r.del && r.url === url)) return; this.bookmarks.data.reading.push({ id: uuid(), url, title: title || url, at: Date.now(), read: false, mod: Date.now() }); this.bookmarks.save(); this.browser.toastFor(this, 'Added to reading list'); }
  async clear(what, since = 0) {
    const has = k => what.includes(k), ses = this.session;
    if (has('history')) { const h = this.historyFile.data; h.items = since ? h.items.filter(x => x.at < since) : []; h.closed = []; this.historyFile.flush(); this.browser.windows.filter(w => w.profile === this).forEach(w => { w.closed = []; }); }
    if (has('downloads')) { this.downloadsFile.data.items = []; this.downloadsFile.flush(); this.browser.downloads = this.browser.downloads.filter(d => d.profile !== this.id || d.live); }
    if (has('cookies')) { logins.forget(this); await ses.clearStorageData(); }
    if (has('cache')) { await ses.clearCache(); await ses.clearCodeCaches({}); this.icons.data = {}; this.icons.flush(); }
    if (has('permissions')) { this.perms.data = {}; this.perms.flush(); }
    if (has('auth')) await ses.clearAuthCache();
  }
}
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
module.exports = { Profile, localDay };
