'use strict';
const mini = require('./mini');
const ext = require('./extensions');
const marks = require('./bookmarks');
const def = require('./default-browser');
const signin = require('./signin');
const { app, protocol, session, ipcMain, net, dialog, clipboard, shell, nativeTheme, nativeImage, powerMonitor, Menu, webContents, webFrameMain, desktopCapturer, systemPreferences } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { JsonFile, writeAtomic } = require('./store');
const { ENGINES, SETTINGS, GLOBAL, SYNCED } = require('./defaults');
const { Shield, getDomain, getHostname } = require('./shield');
const { Profile, localDay } = require('./profile');
const { Win, paper, Tab, displayUrl, INTERNAL } = require('./window');
const { hashPin, checkPin, uuid } = require('./crypto');
const { Updater } = require('./updater');
const { clean } = require('./links');
const standIn = require('./standins');
const tldts = require('tldts');
const HI = require('../shared/hi.json');

// Test switches exist only when running from source; an installed copy ignores them.
if (app.isPackaged) for (const k of Object.keys(process.env)) if (k.startsWith('NAREN_')) delete process.env[k];
const T0 = +process.env.NAREN_T0 || Date.now();
const ROOT = __dirname; // app/
if (process.env.NAREN_DATA) app.setPath('userData', process.env.NAREN_DATA); else app.setPath('userData', path.join(app.getPath('appData'), 'NareN Web Browser'));
app.setName('NareN Web Browser'); app.setAppUserModelId('pro.naren.browser');
// Chromium's own name plus ours, as Edge and Opera do. Google's sign-in rules ask for it: no other browser's name, nothing left out.
app.userAgentFallback = app.userAgentFallback.replace(/\s(naren-web-browser|NareN Web Browser|NareNWebBrowser|Electron)\/\S+/gi, '') + ' NareN/' + app.getVersion();
protocol.registerSchemesAsPrivileged([{ scheme: 'naren', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const CSP = "default-src 'none'; script-src 'self' naren:; style-src 'self' naren: 'unsafe-inline'; img-src 'self' naren: data: blob:; font-src naren: data:; media-src blob:; worker-src naren: blob:; connect-src naren: data: blob:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'";
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf', '.icc': 'application/octet-stream' };
const PAGES = new Set(['newtab', 'settings', 'history', 'bookmarks', 'downloads', 'passwords', 'shield', 'performance', 'education', 'reader', 'pdf', 'blocked', 'qr', 'about']);

class Browser {
  constructor() {
    this.dataDir = app.getPath('userData'); this.global = new JsonFile(path.join(this.dataDir, 'global.json'), GLOBAL);
    const g = this.global.data; if (!g.deviceId) { g.deviceId = uuid(); g.deviceName = os.hostname().slice(0, 40); this.global.save(); }
    this.policy = this.loadPolicy(); this.windows = []; this.profiles = new Map(); this.tabsByWc = new Map(); this.downloads = []; this.marks = { start: T0 }; this.focused = null;
    this.shield = new Shield(path.join(ROOT, 'assets', 'shield'), path.join(this.dataDir, 'shield'));
    const conf = JSON.parse(fs.readFileSync(path.join(ROOT, 'update-config.json'), 'utf8')); if (process.env.NAREN_TEST_UPDATE) Object.assign(conf, JSON.parse(process.env.NAREN_TEST_UPDATE));
    this.updater = new Updater(conf, app.getVersion(), path.join(this.dataDir, 'updates')); this.timer = makeTimer(this);
    require('./downloads')(this); this.commands = require('./commands')(this); this.api = require('./api')(this);
  }
  asset(f) { return path.join(ROOT, 'assets', f); }
  preload(f) { return path.join(ROOT, 'preload', f); }
  mark(k) { this.marks[k] ??= Date.now(); }
  t(s, p) { return p?.settings.language === 'hi' ? HI[s] || s : s; }
  loadPolicy() {
    const file = process.env.NAREN_TEST_POLICY || (process.platform === 'win32' ? path.join(process.env.ProgramData || 'C:\\ProgramData', 'NareN', 'policies.json') : process.platform === 'darwin' ? '/Library/Application Support/NareN/policies.json' : '/etc/naren-browser/policies.json');
    try { return { ...JSON.parse(fs.readFileSync(file, 'utf8')), managed: true }; } catch (e) { if (e.code !== 'ENOENT') console.error('policy file', e.message); return {}; }
  }
  policyView() { const { managed, organisation, disablePrivate, disableAI, disableExtensions, disableDownloads, education, blockedHosts } = this.policy; return { managed: !!managed, organisation, disablePrivate, disableAI, disableExtensions, disableDownloads, educationForced: !!education?.enforced, blocked: blockedHosts?.length || 0 }; }
  // ---- profiles and windows ----
  profile(id) {
    if (!this.profiles.has(id)) { const d = this.global.data.profiles.find(p => p.id === id) || this.global.data.profiles[0]; const p = new Profile(this, d); if (this.policy.education?.enforced) p.settings.edu.active = true; this.profiles.set(d.id, p); this.loadDownloads(p); this.applyExtensions(p); return p; }
    return this.profiles.get(id);
  }
  addProfile(name) { const colors = ['#8b3dff', '#00b8d9', '#10b981', '#f59e0b', '#ef4476', '#2f5bff'], g = this.global.data; const id = 'p' + uuid().slice(0, 8); g.profiles.push({ id, name: String(name).slice(0, 40), color: colors[(g.profiles.length - 1) % colors.length] }); this.global.save(); return id; }
  openProfile(id, urls = []) {
    const w = this.windows.find(x => x.profile.id === id && !x.appMode); if (w && !urls.length) { this.remember(w.profile); w.win.focus(); return w; }
    const p = this.profile(id); this.remember(p); return this.openWindow(p, urls);
  }
  /** The profile used last is the one that opens next time. */
  remember(p) { if (p.kind === 'normal' && this.global.data.lastProfile !== p.id) { this.global.data.lastProfile = p.id; this.global.save(); } }
  /** A colour no open window of this profile has yet, so that windows can be told apart. The first window keeps the colour from Settings. */
  freshColour(p) { const used = new Set(this.windows.filter(w => w.profile === p && !w.win.isDestroyed()).map(w => w.colour || p.settings.accent)); if (!used.size || !p.settings.windowLooks || p.ephemeral) return null; const order = ['royal', 'emerald', 'orange', 'violet', 'cyan', 'rose', 'lime', 'indigo', 'amber', 'teal', 'magenta', 'red', 'graphite']; return order.find(a => !used.has(a)) || null; }
  openWindow(p, urls = [], o = {}) { const w = new Win(this, p, { urls, ...o }); this.windows.push(w); this.focused = w; if (!process.env.NAREN_TEST) setTimeout(() => this.noteSignOut(w).catch(() => {}), 2000); return w; }
  /** Settings that sign people out are easy to forget. Says so once after each start, until the person has chosen. */
  async noteSignOut(w) {
    const p = w.profile, s = p.settings; if (p.ephemeral || w.appMode || w.win.isDestroyed() || p.noted || s.signOutOk || (s.staySignedIn && !s.forgetAll && !s.clearOnExit)) return; p.noted = true;
    const v = await w.bar({ key: 'signout', icon: 'key', text: this.t('NareN is set to sign you out of websites when you close them.', p), buttons: [['ok', 'Leave it so'], ['keep', 'Keep me signed in']] });
    if (v === 'ok') p.set('signOutOk', true); if (v === 'keep') { this.api.keepSignedIn(p); w.toast('You stay signed in from now on'); }
  }
  async openPrivate(urls = []) {
    if (this.policy.disablePrivate) return; const lock = this.focused?.profile.settings.privateLock && process.platform === 'darwin' && systemPreferences.canPromptTouchID(); if (lock) try { await systemPreferences.promptTouchID('open a private window'); } catch { return; } const base = this.focused?.profile.ephemeral ? this.profile(this.global.data.lastProfile) : this.focused?.profile || this.profile('default'); if (base.settings.edu.active) return;
    let p = [...this.profiles.values()].find(x => x.kind === 'private'); if (!p) { p = new Profile(this, { id: 'private-' + uuid(), name: 'Private', color: '#8b3dff', kind: 'private', base }); this.profiles.set(p.id, p); }
    return this.openWindow(p, urls);
  }
  openGuest() { const p = new Profile(this, { id: 'guest-' + uuid(), name: 'Guest', color: '#64748b', kind: 'guest', base: this.profile(this.global.data.lastProfile) }); this.profiles.set(p.id, p); return this.openWindow(p); }
  windowClosed(w) {
    this.windows = this.windows.filter(x => x !== w); if (this.focused === w) this.focused = this.windows.at(-1) || null; const p = w.profile; if (this.quitting && !p.ephemeral) return;
    if (this.windows.some(x => x.profile === p)) { if (!p.ephemeral) { delete p.sessionFile.data.windows[w.win.id]; p.sessionFile.save(); } return; }
    if (p.ephemeral) { p.session.clearStorageData().catch(() => {}); p.session.clearCache().catch(() => {}); this.downloads = this.downloads.filter(d => d.p !== p); this.profiles.delete(p.id); }
  }
  winFor(wc, p) { return (wc && this.tabsByWc.get(wc.id)?.win) || (this.focused?.profile === p && this.focused) || this.windows.find(w => w.profile === p); }
  pushAll(p) { for (const w of this.windows) if (!p || w.profile === p) w.push(); }
  toastFor(p, text) { this.winFor(null, p)?.toast(text); }
  publicSettings(p) { const { siteShieldOff, mods, edu, ...s } = p.settings; const { pin, ...e } = edu; const f = this.global.data.family; return { ...s, edu: { ...e, hasPin: !!pin }, siteShieldOff, dark: nativeTheme.shouldUseDarkColors, kind: p.kind, platform: process.platform, dict: s.language === 'hi' ? HI : null, familyOn: f.on, canTouchId: process.platform === 'darwin' && systemPreferences.canPromptTouchID?.() }; }
  /** The toolbar redraws often, so it gets settings without the large parts: dictionary, background picture. */
  uiSettings(p) { const { dict, customBackground, shortcuts, nt, siteShieldOff, forgetSites, noScript, hiddenSites, neverSave, ...s } = this.publicSettings(p); return s; }
  aiAllowed(p) { return p.settings.aiEnabled && !this.policy.disableAI && p.kind !== 'guest'; }
  searchUrl(p, q) { const s = p.settings, e = ENGINES[s.engine]; const u = s.engine === 'custom' && s.customEngine.includes('%s') ? s.customEngine : (e || ENGINES.google).url; return u.replace('%s', encodeURIComponent(q)); }
  /** What the person typed → an address or a search. */
  resolve(p, raw) {
    const s = raw.trim(); if (!s) return null;
    if (/^naren:\/\//i.test(s)) { try { const u = new URL(s); return PAGES.has(u.hostname) ? u.href : null; } catch { return null; } }
    if (/^(https?|file):\/\//i.test(s)) { try { return new URL(s).href; } catch { return this.searchUrl(p, s); } }
    if (/^view-source:https?:/i.test(s)) return s;
    if (/^(javascript|data|vbscript|blob|about|chrome|devtools):/i.test(s)) return this.searchUrl(p, s);
    if (!/\s/.test(s)) {
      const h = s.split(/[/?#]/)[0], host = h.replace(/:\d+$/, '').replace(/^\[|\]$/g, ''), local = /^(localhost|.*\.localhost)$/i.test(host) || net_isIP(host);
      const d = tldts.parse(host); if (local || (d.domain && (d.isIcann || d.isPrivate)) || (/:\d+$/.test(h) && /^[\w.-]+$/.test(host))) { try { return new URL((local ? 'http://' : 'https://') + s).href; } catch {} }
    }
    return this.searchUrl(p, s);
  }
  // ---- network session ----
  setupSession(p) {
    const ses = p.session; ses.protocol.handle('naren', r => this.servePage(r, p)); 
    ses.setSpellCheckerEnabled(p.settings.spellcheck); if (process.platform !== 'darwin') try { ses.setSpellCheckerLanguages(['en-GB', 'en-US']); } catch {}
    this.network(p);
    const SAFE = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'storage-access', 'top-level-storage-access', 'speaker-selection', 'keyboardLock', 'window-management']);
    ses.setPermissionCheckHandler((wc, perm, origin, det) => { if (origin?.startsWith('naren://')) return ['media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm); if (SAFE.has(perm)) return perm !== 'storage-access' && perm !== 'top-level-storage-access'; try { return p.perms.data[new URL(origin).origin]?.[permKey(perm, det)] === 'allow'; } catch { return false; } });
    ses.setPermissionRequestHandler((wc, perm, cb, det) => {
      const url = det.requestingUrl || wc?.getURL() || ''; if (url.startsWith('naren://')) return cb(['media', 'clipboard-read', 'fullscreen'].includes(perm)); if (SAFE.has(perm)) return cb(!/storage-access/.test(perm) || !p.shieldOn(wc?.getURL() || url));
      const origin = new URL(url).origin, win = this.winFor(wc, p), saved = p.perms.data[origin] || {};
      if (perm === 'openExternal') { const sch = (det.externalURL || '').split(':')[0]; if (!win || !/^[a-z][a-z0-9+.-]*$/i.test(sch) || /^(file|javascript|data|ms-msdt|search-ms|ms-officecmd)$/i.test(sch)) return cb(false); return win.bar({ tab: this.tabsByWc.get(wc?.id)?.id, key: 'ext' + origin + sch, icon: 'link', text: getHostname(url) + ' ' + this.t('wants to open another app:', p) + ' ' + sch, buttons: [['no', 'Block'], ['yes', 'Open']] }).then(v => cb(v === 'yes')); }
      const keys = perm === 'media' ? (det.mediaTypes || []).map(m => m === 'video' ? 'camera' : 'microphone') : [permKey(perm, det)];
      const label = { camera: 'use your camera', microphone: 'use your microphone', geolocation: 'know your location', notifications: 'show notifications', 'clipboard-read': 'read your clipboard', 'display-capture': 'share your screen', midi: 'use MIDI devices', midiSysex: 'use MIDI devices', 'idle-detection': 'know when you are away' };
      if (!win || keys.some(k => !label[k]) || keys.some(k => saved[k] === 'block')) return cb(false); if (keys.length && keys.every(k => saved[k] === 'allow')) return cb(true);
      win.bar({ tab: this.tabsByWc.get(wc?.id)?.id, key: 'perm' + origin + keys, icon: keys[0], text: getHostname(url) + ' ' + this.t('wants to', p) + ' ' + keys.map(k => this.t(label[k], p)).join(' + '), buttons: [['block', 'Block'], ['once', 'This time'], ['allow', 'Always allow']] }).then(v => {
        if (v === 'allow' || v === 'block') { for (const k of keys) (p.perms.data[origin] ||= {})[k] = v; p.perms.save(); } cb(v === 'allow' || v === 'once'); });
    });
    ses.setDisplayMediaRequestHandler(async (req, cb) => {
      const win = this.winFor(null, p); try { const src = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 240, height: 150 } });
        const id = await win.ask({ kind: 'screens', title: this.t('Choose what to share', p), sources: src.map(s => ({ id: s.id, name: s.name, img: s.thumbnail.toDataURL() })) }); const v = src.find(s => s.id === id); v ? cb({ video: v }) : cb({}); } catch { cb({}); }
    }, { useSystemPicker: true });
    ses.on('will-download', (_e, item, wc) => this.downloadStart(p, item, wc));
  }
  /**
   * Network rules. Chromium has to ask NareN about every request a listener covers, and that is what makes pages slow.
   * So each listener covers as little as it can and is absent when its feature is not in use.
   */
  network(p) {
    const wr = p.session.webRequest, s = p.settings, f = this.global.data.family, saver = s.dataSaver, kids = f.on && f.safeSearch, noJs = Object.keys(s.noScript).length > 0;
    const key = [saver, kids, s.gpc, noJs, s.shield].join(); if (p.netKey === key) return; p.netKey = key;
    const run = (d, cb) => { try { cb(this.onRequest(p, d) || {}); } catch (e) { console.error('request filter', e); cb({}); } };
    // Video, picture and font servers that never carry blockable requests go straight through.
    wr.onBeforeRequest(saver ? { urls: ['<all_urls>'] } : { urls: ['<all_urls>'], types: ['mainFrame', 'subFrame', 'script', 'image', 'xhr', 'ping', 'webSocket', 'object', 'media'], excludeUrls: QUICK }, run);
    if (kids) wr.onBeforeSendHeaders({ urls: ['<all_urls>'], excludeUrls: signin.HANDS_OFF, types: ['mainFrame', 'subFrame', 'xhr'] }, (d, cb) => { const h = d.requestHeaders; this.signals(s, h); if (/(^|\.)(youtube|youtubei\.googleapis|youtube-nocookie)\.com$/.test(new URL(d.url).hostname)) h['YouTube-Restrict'] = 'Strict'; cb({ requestHeaders: h }); });
    else if (s.gpc || saver) wr.onBeforeSendHeaders({ urls: ['<all_urls>'], excludeUrls: signin.HANDS_OFF, types: ['mainFrame', 'subFrame'] }, (d, cb) => { this.signals(s, d.requestHeaders); cb({ requestHeaders: d.requestHeaders }); });
    else wr.onBeforeSendHeaders(null);
    if (noJs) wr.onHeadersReceived({ urls: ['<all_urls>'], types: ['mainFrame', 'subFrame'] }, (d, cb) => { const top = d.resourceType === 'mainFrame' ? d.url : this.topUrl(d); if (!/^http/.test(top) || !p.settings.noScript[getDomain(top) || getHostname(top)]) return cb({}); cb({ responseHeaders: { ...d.responseHeaders, 'Content-Security-Policy': [...Object.entries(d.responseHeaders).filter(([k]) => k.toLowerCase() === 'content-security-policy').flatMap(x => x[1]), "script-src 'none'"] } }); });
    else wr.onHeadersReceived(null);
  }
  signals(s, h) { if (s.gpc) { h['Sec-GPC'] = '1'; h.DNT = '1'; } if (s.dataSaver) h['Save-Data'] = 'on'; }
  /** Runs a stand-in in the page that asked. While a page is just opening, its frame can still be the one before, so this asks again; twice does no harm. */
  answer(d, tab, code) { let f; try { f = d.frame; } catch {} for (const ms of [0, 60, 250, 900]) setTimeout(() => { for (const x of new Set([f, tab?.wc?.mainFrame])) try { if (x && !x.isDestroyed?.()) x.executeJavaScript(code).catch(() => {}); } catch {} }, ms); }
  topUrl(d) { try { const t = d.frame?.top?.url; if (t) return t; } catch {} return this.tabsByWc.get(d.webContentsId)?.url || ''; }
  onRequest(p, d) {
    const u = d.url; if (!/^(https?|wss?):/.test(u)) return; const s = p.settings, tab = this.tabsByWc.get(d.webContentsId);
    if (d.resourceType === 'mainFrame') {
      // Backstop for redirects and restored tabs. Typed addresses and links are already checked before they load.
      const h = getHostname(u) || '', to = this.stopPage(p, u); if (to) { if (tab) setImmediate(() => { if (tab.url !== to) tab.wc?.loadURL(to).catch(() => {}); }); return { cancel: true }; }
      const c = d.method === 'GET' && this.cleanUrl(p, u); if (c && c !== u) { p.count('links'); return { redirectURL: c }; }
      const safe = this.safeSearch(u); if (safe) return { redirectURL: safe };
      if (/^http:/.test(u) && s.shield && s.httpsFirst && d.method === 'GET' && !isLocal(h) && !p.httpAllowed.has(h) && !new URL(u).port) { const to = u.replace(/^http:/, 'https:'); p.upgraded.set(to, u); if (p.upgraded.size > 200) p.upgraded.delete(p.upgraded.keys().next().value); return { redirectURL: to }; }
      if (tab) tab.opening = u; return;
    }
    // Own pictures of a website: nothing to check, and there are many of them.
    if (d.resourceType === 'image' && !s.dataSaver && d.referrer && sameHost(u, d.referrer)) return;
    // Right after a page opens, Chromium still names the previous page. The referrer already names the new one.
    let top = this.topUrl(d); const ref = d.referrer; if (/^http/.test(ref) && (!/^http/.test(top) || isTopFrame(d))) top = ref; if (!/^http/.test(top)) top = tab?.opening || top; if (d.resourceType === 'subFrame' && this.ruleFor(p, u, true)) return { cancel: true };
    if (/^(naren|chrome-extension):/.test(top) || /^chrome-extension:/.test(ref) || signin.is(top)) return;
    // YouTube refuses videos when its own requests are blocked. Dangerous addresses stay blocked there too.
    const tube = /^https?:\/\/([\w-]+\.)*(youtube|youtube-nocookie)\.(com|test)(:\d+)?\//.test(top);
    if (p.shieldOn(top)) {
      if (s.threatProtection && /^http/.test(top)) { const h = getHostname(u) || ''; if (isLocal(h) && !isLocal(getHostname(top) || '')) return { cancel: true }; } // a website may not reach the router, printer or programs on this computer
      if (s.threatProtection && ['subFrame', 'script'].includes(d.resourceType) && this.shield.isThreat(u)) { p.count('threats'); this.tally(tab, 'threats'); return { cancel: true }; }
      const m = !tube && this.shield.match(d, top, s); if (m) { p.count(m.kind); this.tally(tab, m.kind); const code = d.resourceType === 'script' && standIn(u); if (code) this.answer(d, tab, code); return { cancel: true }; }
    }
    if (s.dataSaver && ['image', 'media', 'font'].includes(d.resourceType)) return { cancel: true };
  }
  /** The warning page for an address that must not open, or null. Counts a dangerous site once per visit. */
  stopPage(p, u) {
    if (!/^https?:/.test(u)) return null; if (ext.isStore(u)) ext.ensure(this, p).catch(() => {}); let why = this.ruleFor(p, u); const s = p.settings, h = getHostname(u) || '';
    if (!why && s.shield && s.threatProtection && !p.threatAllowed.has(h) && this.shield.isThreat(u)) { why = 'threat'; if (p.lastThreat?.u !== u || Date.now() - p.lastThreat.at > 3000) { p.count('threats'); p.lastThreat = { u, at: Date.now() }; } }
    return why ? `naren://blocked/?why=${why}&u=${encodeURIComponent(u)}` : null;
  }
  cleanUrl(p, u) { return !signin.is(u) && p.settings.cleanLinks && p.shieldOn(u) ? clean(u) : u; }
  /** Opens the connection to a site the person is about to visit. Nothing is requested yet. */
  warm(p, url) { const s = p.settings; if (!s.preconnect || p.ephemeral || s.dataSaver || !/^https:/.test(url)) return; url = this.cleanUrl(p, url); const o = new URL(url).origin; if (p.warmed?.o === o && Date.now() - p.warmed.at < 9000) return; if (this.stopPage(p, url)) return; p.warmed = { o, at: Date.now() }; try { p.session.preconnect({ url: o, numSockets: 2 }); } catch {} }
  tally(tab, kind) { if (!tab) return; tab.blocked++; (tab.kinds ||= {})[kind] = (tab.kinds[kind] || 0) + 1; clearTimeout(tab.tTimer); tab.tTimer = setTimeout(() => tab.win.push(), 250); }
  /** Family, school policy and Education Mode rules. Returns the reason a page is closed, or null. */
  ruleFor(p, url, frame) {
    const h = getHostname(url) || '', inList = l => (l || []).some(x => { x = x.trim().toLowerCase().replace(/^\*?\.|^https?:\/\/|\/.*$/g, ''); return x && (h === x || h.endsWith('.' + x)); }), f = this.global.data.family;
    if (inList(this.policy.blockedHosts)) return 'policy'; if (f.on && inList(f.blocked)) return 'family'; if (f.on && f.from && f.to && !inHours(f.from, f.to)) return 'hours';
    if (frame) return null; const e = p.settings.edu, pe = this.policy.education;
    if ((e.active && e.restrict) || pe?.enforced) { if (!inList([...(pe?.allow || []), ...(pe?.enforced && pe.allow ? [] : e.allow)])) return 'study'; } return null;
  }
  safeSearch(url) {
    const f = this.global.data.family; if (!f.on || !f.safeSearch) return null; const u = new URL(url), h = u.hostname; const set = (k, v) => { if (u.searchParams.get(k) === v) return null; u.searchParams.set(k, v); return u.href; };
    if (/^(www\.)?google\.[a-z.]+$/.test(h) && u.pathname === '/search') return set('safe', 'active'); if (/^(www\.)?bing\.com$/.test(h) && u.pathname === '/search') return set('adlt', 'strict'); if (h === 'duckduckgo.com' && u.searchParams.has('q')) return set('kp', '1'); if (h === 'search.brave.com' && u.pathname === '/search') return set('safesearch', 'strict'); return null;
  }
  loadFailed(tab, code, desc, url) {
    const p = tab.win.profile, was = p.upgraded.get(url); if (code === -10 || code === -20) return; // cancelled by our own rule
    if (was) { p.upgraded.delete(url); return tab.load(`naren://blocked/?why=insecure&code=${code}&u=${encodeURIComponent(was)}`); }
    tab.load(`naren://blocked/?why=${code <= -200 && code > -300 ? 'certificate' : 'error'}&code=${code}&d=${encodeURIComponent(desc)}&u=${encodeURIComponent(url)}`);
  }
  /** Where the time of a page load went, measured by Chromium in the page itself. Kept in memory only. */
  async clock(tab) {
    const wc = tab.wc, p = tab.win.profile; if (!wc || p.kind === 'private' || !/^https?:/.test(tab.url)) return; const url = tab.url;
    const r = await wc.executeJavaScriptInIsolatedWorld(732, [{ code: `(()=>{const n=performance.getEntriesByType('navigation')[0];if(!n||!n.loadEventEnd)return null;const f=performance.getEntriesByName('first-contentful-paint')[0],r=performance.getEntriesByType('resource');let slow=null;for(const x of r)if(!slow||x.duration>slow.duration)slow=x;return{id:performance.timeOrigin,redirect:n.redirectEnd-n.redirectStart,dns:n.domainLookupEnd-n.domainLookupStart,connect:n.connectEnd-n.connectStart,wait:n.responseStart-n.requestStart,download:n.responseEnd-n.responseStart,paint:f?f.startTime:0,load:n.loadEventEnd,files:r.length,slow:slow?[new URL(slow.name).hostname,slow.duration]:null,proto:n.nextHopProtocol,cached:n.transferSize===0}})()` }]).catch(() => null);
    if (!r || tab.clockId === r.id) return; tab.clockId = r.id; (p.speed ||= []).unshift({ ...r, host: getHostname(url), at: Date.now(), blocked: tab.blocked }); p.speed.length = Math.min(p.speed.length, 25);
  }
  async applyCosmetics(tab) {
    const wc = tab.wc, p = tab.win.profile; if (!wc || !/^http/.test(tab.url) || !p.shieldOn(tab.url) || /^https?:\/\/([\w-]+\.)*youtube\.(com|test)(:\d+)?\//.test(tab.url) || !(p.settings.blockAds || p.settings.blockNotices)) return;
    try { const dom = await wc.executeJavaScriptInIsolatedWorld(731, [{ code: `(()=>{const c=new Set,i=new Set;for(const e of document.querySelectorAll('[class],[id]')){for(const x of e.classList)c.add(x);if(e.id)i.add(e.id);if(c.size>4000)break}return{classes:[...c],ids:[...i],hrefs:[...document.querySelectorAll('a[href]')].slice(0,2000).map(a=>a.href)}})()` }]);
      const css = this.shield.cosmetics(tab.url, { ...dom, getRulesFromDOM: true }, p.settings); if (css && !wc.isDestroyed()) await wc.insertCSS(css, { cssOrigin: 'user' }); } catch {}
  }
  /** An AMP copy names its real page; go there once. */
  async leaveAmp(tab) {
    const wc = tab.wc, p = tab.win.profile; if (!wc || !/^https?:/.test(tab.url) || !p.settings.cleanLinks || !p.shieldOn(tab.url)) return; const from = tab.url;
    const to = await wc.executeJavaScriptInIsolatedWorld(732, [{ code: `(()=>{const e=document.documentElement;return e.hasAttribute('amp')||e.hasAttribute('\u26a1')?document.querySelector('link[rel=canonical]')?.href:null})()` }]).catch(() => null);
    try { if (to && tab.url === from && /^https?:/.test(to) && to.split('#')[0] !== from.split('#')[0] && getDomain(to) === getDomain(from) && tab.ampFrom !== to) { tab.ampFrom = to; p.count('links'); tab.load(to); } } catch {}
  }
  /** "Forget me when I close this site": runs when its last tab closes. */
  async forget(p, url) {
    if (!/^https?:/.test(url)) return; const h = getDomain(url) || getHostname(url), s = p.settings; if (!s.forgetAll && !s.forgetSites[h]) return;
    if (this.windows.some(w => w.profile === p && w.tabs.some(t => (getDomain(t.url) || getHostname(t.url)) === h))) return; const ses = p.session, origins = new Set([new URL(url).origin, `https://${h}`, `https://www.${h}`]);
    try { for (const c of await ses.cookies.get({ domain: h })) { const host = c.domain.replace(/^\./, ''); origins.add('https://' + host); await ses.cookies.remove(`http${c.secure ? 's' : ''}://${host}${c.path}`, c.name); } await ses.cookies.flushStore(); for (const origin of origins) await ses.clearStorageData({ origin }); } catch (e) { console.error('forget', e.message); }
  }
  guardNavigation(tab, e) {
    const from = e.initiator?.url || ''; if (INTERNAL.test(e.url) && !INTERNAL.test(from || tab.url)) return e.preventDefault();
    if (e.isMainFrame && /^data:/.test(e.url)) return e.preventDefault(); const p = tab.win.profile; const to = e.isMainFrame && this.stopPage(p, e.url); if (to) { e.preventDefault(); return tab.load(to); }
    // A frame from another site pushing the whole page somewhere else, without a click.
    try { if (e.isMainFrame && e.initiator && e.initiator.parent && p.settings.blockRedirects && p.shieldOn(tab.url) && Date.now() - tab.gesture > 1500 && getDomain(e.initiator.url) !== getDomain(tab.url)) { e.preventDefault(); p.count('redirects'); this.tally(tab, 'redirects'); tab.win.toast('Unwanted redirect blocked'); } } catch {}
  }
  guardPopup(tab, d) {
    const win = tab.win, p = win.profile; if (INTERNAL.test(d.url) && !INTERNAL.test(tab.url)) return { action: 'deny' };
    if (/^chrome-extension:/.test(tab.url) && /^(https?|chrome-extension):/.test(d.url)) { win.newTab(d.url, { after: tab }); return { action: 'deny' }; }
    if (!/^(https?|about:blank|blob|file)/.test(d.url || 'about:blank') && !INTERNAL.test(d.url)) return { action: 'deny' };
    if (p.settings.blockPopups && p.shieldOn(tab.url) && !INTERNAL.test(tab.url) && Date.now() - tab.gesture > 1500) { p.count('popups'); this.tally(tab, 'popups'); const u = d.url; if (/^http/.test(u)) win.bar({ tab: tab.id, key: 'pop' + getHostname(tab.url), icon: 'shield', text: this.t('Pop-up blocked', p) + ': ' + getHostname(u), buttons: [['open', 'Open it']] }).then(v => v === 'open' && win.newTab(u, { after: tab })); return { action: 'deny' }; }
    if (INTERNAL.test(tab.url)) { win.newTab(d.url, { after: tab, background: d.disposition === 'background-tab' }); return { action: 'deny' }; }
    tab.gesture = 0; // one pop-up per click
    const { WebContentsView } = require('electron');
    return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: win.webPrefs() }, createWindow: o => { const view = new WebContentsView({ webContents: o.webContents, webPreferences: o.webPreferences }); win.newTab(d.url, { after: tab, view, background: d.disposition === 'background-tab' }); return view.webContents; } };
  }
  async favicon(p, pageUrl, urls) {
    try { const h = new URL(pageUrl).hostname; if (p.icons.data[h] && Math.random() > 0.05) return p.icons.data[h];
      for (const u of [...urls].sort((a, b) => /svg|32|png/.test(b) - /svg|32|png/.test(a)).slice(0, 3)) { let out = ''; if (u.startsWith('data:image/') && u.length < 60000) out = u; else if (/^https?:/.test(u)) { const r = await p.session.fetch(u, { signal: AbortSignal.timeout(8000) }); const type = r.headers.get('content-type')?.split(';')[0] || ''; if (!r.ok || !/^image\//.test(type)) continue; const b = Buffer.from(await r.arrayBuffer()); if (b.length > 60000) { const im = nativeImage.createFromBuffer(b); if (im.isEmpty()) continue; out = im.resize({ width: 32, height: 32 }).toDataURL(); } else out = `data:${type};base64,${b.toString('base64')}`; }
        if (out) { p.icons.data[h] = out; const k = Object.keys(p.icons.data); if (k.length > 600) delete p.icons.data[k[0]]; p.icons.save(); return out; } } } catch {} return '';
  }
  cachedFavicon(p, url) { try { return p.icons.data[new URL(url).hostname] || ''; } catch { return ''; } }
  // ---- naren:// ----
  async servePage(req, p) {
    const u = new URL(req.url); let f = decodeURIComponent(u.pathname);
    if (p && u.hostname === 'chrome') return new Response('', { status: 404 });
    if (/^\/(lib|shared|assets|pages)\//.test(f)) f = f.slice(1); else if (u.hostname === 'chrome') f = 'ui/' + (f === '/' ? 'index.html' : f.slice(1)); else if (PAGES.has(u.hostname)) { if (f !== '/') return new Response('', { status: 404 }); f = `pages/${u.hostname}.html`; } else return new Response('Not found', { status: 404 });
    const abs = path.normalize(path.join(ROOT, f)); if (!abs.startsWith(ROOT + path.sep) || /preload|main/.test(path.relative(ROOT, abs).split(path.sep)[0])) return new Response('', { status: 404 });
    try { const body = await fs.promises.readFile(abs); const type = MIME[path.extname(abs)] || 'application/octet-stream'; return new Response(body, { headers: { 'content-type': type + (/text|json|javascript/.test(type) ? '; charset=utf-8' : ''), 'content-security-policy': CSP + (u.hostname === 'pdf' ? "; script-src 'self' naren: 'wasm-unsafe-eval'" : ''), 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' } }); } catch { return new Response('Not found', { status: 404 }); }
  }
  // ---- settings with side effects ----
  applyGlobal(p) {
    const s = p.settings, f = this.global.data.family; nativeTheme.themeSource = s.theme === 'light' ? 'light' : s.theme === 'auto' ? 'system' : 'dark';
    const DOH = { cloudflare: 'https://cloudflare-dns.com/dns-query', google: 'https://dns.google/dns-query', quad9: 'https://dns.quad9.net/dns-query', adguard: 'https://dns.adguard-dns.com/dns-query' };
    let mode = s.dns === 'off' ? 'off' : s.dns === 'automatic' ? 'automatic' : 'secure', server = s.dns === 'custom' ? s.dnsCustom : DOH[s.dns]; if (f.on && f.familyDns) { mode = 'secure'; server = 'https://family.cloudflare-dns.com/dns-query'; }
    try { app.configureHostResolver({ secureDnsMode: mode === 'secure' && !server ? 'automatic' : mode, ...(server ? { secureDnsServers: [server] } : {}) }); } catch (e) { console.error('dns', e.message); }
    for (const x of this.profiles.values()) this.network(x);
    for (const w of this.windows) { w.win.setBackgroundColor(paper(w.profile)); if (process.platform !== 'darwin') w.win.setTitleBarOverlay({ color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors || w.profile.kind === 'private' ? '#c5d0f0' : '#33415c', height: 42 }); for (const t of w.tabs) if (/^naren:/.test(t.url)) t.wc?.send('settings', w.look(this.publicSettings(w.profile))); w.push(); }
  }
  async applyExtensions(p) { if (!p.ephemeral && ext.has(p)) await ext.ensure(this, p).catch(e => console.error('extensions', e.message)); }
  // ---- housekeeping ----
  tick() {
    if (powerMonitor.getSystemIdleTime() > 900) this.lockVaults();
    const free = os.freemem() / os.totalmem();
    for (const w of this.windows) {
      const s = w.profile.settings, saver = s.batterySaver === 'on' || (s.batterySaver === 'auto' && powerMonitor.isOnBatteryPower()); let mins = s.sleepMinutes; if (saver) mins = Math.min(mins, 10); if (s.lowMemory || free < 0.1) mins = Math.min(mins, 3); this.saver = saver;
      if (!s.sleepTabs) continue; for (const t of w.tabs) if (t.view && t.id !== w.activeId && t.id !== w.splitId && !t.mini && !t.audible && !t.loading && !t.wc?.isDevToolsOpened() && !t.wc?.isCurrentlyAudible() && Date.now() - t.active > mins * 60000 * (+process.env.NAREN_TEST_SPEED || 1)) { t.sleep(); w.push(); }
    }
    for (const p of this.profiles.values()) { const days = { day: 1, week: 7, month: 30 }[p.settings.autoDelete]; if (days && !p.ephemeral) { const h = p.historyFile.data, cut = Date.now() - days * 864e5; if (h.items[0]?.at < cut) { h.items = h.items.filter(x => x.at >= cut); p.historyFile.save(); } } }
    if (this.global.data.family.on && this.global.data.family.from) for (const w of this.windows) for (const t of w.tabs) if (/^http/.test(t.url) && t.wc && this.ruleFor(w.profile, t.url) === 'hours') t.load('naren://blocked/?why=hours&u=' + encodeURIComponent(t.url));
  }
  lockVaults() { for (const p of this.profiles.values()) if (p.vault.f.data.mode === 'master' && p.vault.key) p.vault.lock(); }
  async daily() {
    const g = this.global.data; if (process.env.NAREN_TEST) return; const any = this.focused?.profile; if (!any) return;
    if (any.settings.shield && Date.now() - g.listsUpdated > 864e5) this.updateLists().catch(e => console.error('lists', e.message));
    if (any.settings.updates && Date.now() - g.update.lastCheck > 864e5) { g.update.lastCheck = Date.now(); this.global.save(); const r = await this.updater.check(); if (r.status === 'available') this.focused?.bar({ key: 'update', icon: 'bolt', text: this.t('A new version is ready:', any) + ' ' + r.version, buttons: [['later', 'Later'], ['go', 'Update']] }).then(v => v === 'go' && this.focused?.run('internal', 'settings/#updates')); }
    this.syncNow().catch(() => {});
  }
  async updateLists() { await this.shield.update(u => net.fetch(u, { cache: 'no-store' }), path.join(ROOT, 'list-worker.js')); this.global.data.listsUpdated = Date.now(); this.global.save(); }
  async syncNow() { return this.api.sync(this); }
  start(argv) {
    this.uiSession = session.fromPartition('ui'); this.uiSession.protocol.handle('naren', r => this.servePage(r, null)); this.uiSession.setPermissionRequestHandler((_w, perm, cb) => cb(perm === 'media')); this.uiSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(naren|data|blob|devtools):/.test(d.url) }));
    this.shield.load(); this.mark('shield'); Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    const p = this.profile(this.global.data.lastProfile); this.applyGlobal(p); const { urls, appUrl, priv } = parseArgs(argv), s = p.settings, saved = Object.values(p.sessionFile.data.windows), crashed = !p.sessionFile.data.clean && saved.length;
    p.sessionFile.data.windows = {}; p.sessionFile.data.clean = false; p.sessionFile.flush();
    if (appUrl) this.openWindow(p, [appUrl], { app: true }); else if (priv) this.openPrivate(urls);
    else if ((s.startup === 'restore' || crashed) && saved.length) { saved.slice(0, 6).forEach((w, i) => this.openWindow(p, i ? [] : urls, { restore: w })); if (crashed) this.windows[0].toast('Your last session was restored'); }
    else this.openWindow(p, urls.length ? urls : s.startup === 'home' && this.resolve(p, s.homepage) ? [this.resolve(p, s.homepage)] : []);
    this.applyGlobal(p); setInterval(() => this.tick(), process.env.NAREN_TEST_SPEED ? 500 : 30000); setTimeout(() => this.daily(), 20000); if (!process.env.NAREN_TEST) setTimeout(() => this.focused && def.offer(this, this.focused).catch(() => {}), 2500); setInterval(() => this.daily(), 36e5); for (const e of ['lock-screen', 'suspend']) powerMonitor.on(e, () => this.lockVaults()); nativeTheme.on('updated', () => this.applyGlobal(this.focused?.profile || p));
  }
}
const QUICK = ['googlevideo.com', 'ytimg.com', 'ggpht.com', 'gstatic.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'upload.wikimedia.org'].map(h => `*://*.${h}/*`);
const permKey = (perm, det) => perm === 'media' ? (det?.mediaType === 'video' ? 'camera' : 'microphone') : perm;
const net_isIP = require('net').isIP;
const isTopFrame = d => { try { return !!d.frame && !d.frame.parent; } catch { return false; } };
const hostOf = u => { const a = u.indexOf('://') + 3, b = u.indexOf('/', a); return b < 0 ? u.slice(a) : u.slice(a, b); }, sameHost = (a, b) => hostOf(a) === hostOf(b);
const isLocal = h => h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || net_isIP(h) !== 0;
const inHours = (a, b, n = new Date()) => { const m = n.getHours() * 60 + n.getMinutes(), f = x => { const [h, i] = x.split(':'); return +h * 60 + +i; }, s = f(a), e = f(b); return s <= e ? m >= s && m < e : m >= s || m < e; };
function parseArgs(argv) { const urls = []; let appUrl = null, priv = false; for (const a of argv) { if (a === '--private') priv = true; else if (/^--app=https?:/.test(a)) appUrl = a.slice(6); else if (/^https?:\/\//.test(a)) urls.push(a); else if (!a.startsWith('-') && /\.(html?|pdf|svg|txt)$/i.test(a) && fs.existsSync(a)) urls.push(pathToFileURL(path.resolve(a)).href); } return { urls, appUrl, priv }; }
/** Pomodoro clock. Lives here so it keeps counting whatever tab is open. */
function makeTimer(B) {
  const t = { phase: null, end: 0, left: 0, paused: false, rounds: 0 }; let h;
  const mins = () => B.focused?.profile.settings.edu || SETTINGS.edu;
  const next = () => { const p = B.focused?.profile; if (t.phase === 'focus') { t.rounds++; if (p) { const d = p.stats.data.study, k = localDay(); d[k] = (d[k] || 0) + mins().focus; p.stats.save(); } begin('rest'); } else begin('focus'); B.windows.forEach(w => w.toast(t.phase === 'rest' ? 'Time for a break' : 'Back to study')); };
  const begin = ph => { t.phase = ph; t.paused = false; t.end = Date.now() + mins()[ph] * 60000 * (+process.env.NAREN_TEST_SPEED || 1); clearInterval(h); h = setInterval(() => { if (!t.paused && Date.now() >= t.end) next(); }, 250); B.pushAll(); };
  return { start: () => begin('focus'), stop() { clearInterval(h); t.phase = null; t.rounds = 0; B.pushAll(); }, pause() { if (!t.phase) return; if (t.paused) t.end = Date.now() + t.left; else t.left = t.end - Date.now(); t.paused = !t.paused; B.pushAll(); }, view: () => t.phase ? { ...t } : null };
}

// ---- boot ----
let s0 = {};
{ // these must be known before Chromium starts
  let s = {}; try { const g = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'global.json'))); s = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'profiles', g.lastProfile || 'default', 'settings.json'))); } catch {}
  s0 = s;
  if (s.hardwareAcceleration === false) app.disableHardwareAcceleration(); if (s.lowMemory) { app.commandLine.appendSwitch('renderer-process-limit', '4'); app.commandLine.appendSwitch('enable-low-end-device-mode'); }
}
if (s0.blockThirdPartyCookies !== false) app.commandLine.appendSwitch('test-third-party-cookie-phaseout');
app.commandLine.appendSwitch('disable-features', 'AutofillServerCommunication');
let browser; process.on('uncaughtException', e => console.error('uncaught', e)); process.on('unhandledRejection', e => console.error('unhandled', e?.message || e));
app.whenReady().then(() => {
  if (app.isPackaged && app.commandLine.hasSwitch('no-sandbox')) { dialog.showErrorBox('NareN Web Browser', 'This Linux system does not allow the browser sandbox, so NareN will not start without protection. Install the .deb package instead: it sets the sandbox up correctly.'); app.exit(1); return; }
  browser = new Browser(); if (process.env.NAREN_TEST) { global.browser = browser; browser.marks = marks; browser.def = def; }
  // Interface and internal pages are the only callers. Every call is checked against the frame that sent it.
  ipcMain.handle('ui', (e, m, ...a) => { const w = browser.windows.find(x => x.win.webContents === e.sender || x.overlay.webContents === e.sender); if (!w || !e.senderFrame?.url.startsWith('naren://chrome/')) throw new Error('denied'); const f = Object.hasOwn(browser.api.ui, m) && browser.api.ui[m]; if (!f) throw new Error('unknown: ' + m); return f(w, ...a); });
  ipcMain.handle('page', (e, m, ...a) => { const t = browser.tabsByWc.get(e.sender.id); const u = e.senderFrame && !e.senderFrame.parent ? new URL(e.senderFrame.url) : null; if (!t || u?.protocol !== 'naren:') throw new Error('denied'); const f = browser.api.allowed(u.hostname, m); if (!f) throw new Error('not available here: ' + m); return f({ win: t.win, tab: t, p: t.win.profile, page: u }, ...a); });
  ipcMain.on('web:gesture', (e, g) => { const t = browser.tabsByWc.get(e.sender.id); if (t && t.win.profile.settings.gestures) t.win.run({ L: 'back', R: 'forward', DR: 'closeTab', U: 'newTab', UD: 'reload', DU: 'reopen' }[g]); });
  const ytHost = u => { try { const h = new URL(u).hostname; return /(^|\.)youtube(-nocookie)?\.com$/.test(h) || (!!process.env.NAREN_TEST && h === 'youtube.test'); } catch { return false; } };
  // Skipping is on unless a setting says otherwise. A page that opens faster than its tab is known must not lose it. When it is off, say so once.
  const ytTold = new Set();
  ipcMain.on('web:youtube', (e, href, main) => {
    let ok = true; try {
      const t = browser.tabsByWc.get(e.sender.id), p = t?.win.profile || [...browser.profiles.values()].find(x => x.session === e.sender.session), u = ytHost(e.senderFrame?.url) ? e.senderFrame.url : String(href); let top = ''; try { top = e.senderFrame?.top?.url || ''; } catch {} if (main || !/^https?:/.test(top)) top = u;
      if (p) { const s = p.settings; ok = !!(s.blockAds && s.youtubeAds && p.shieldOn(u) && p.shieldOn(top)); if (!ok && main && t && !ytTold.has(p.id)) { ytTold.add(p.id); const w = t.win; setImmediate(() => w.bar({ tab: t.id, key: 'ytads', icon: 'shield', text: browser.t('YouTube ads are not being skipped: NareN Shield or the YouTube setting is off.', p), buttons: [['on', 'Turn on']] }).then(v => { if (v !== 'on') return; for (const k of ['shield', 'blockAds', 'youtubeAds']) if (!p.settings[k]) p.set(k, true); const m = { ...p.settings.siteShieldOff }; for (const h of Object.keys(m)) if (ytHost('https://' + h)) delete m[h]; p.set('siteShieldOff', m); t.wc?.reload(); w.push(); }).catch(() => {})); } }
    } catch (x) { console.error('youtube', x.message); } e.returnValue = ok;
  });
  ipcMain.on('web:youtube-ad', (e, n) => { const t = browser.tabsByWc.get(e.sender.id); if (t && ytHost(e.senderFrame?.url) && Number.isInteger(n) && n > 0 && n < 50) { t.win.profile.count('ads', n); for (let i = 0; i < n; i++) browser.tally(t, 'ads'); } });
  ipcMain.on('web:mini', (e, what) => { const t = browser.tabsByWc.get(e.sender.id); if (t?.mini && e.senderFrame && !e.senderFrame.parent) mini.act(t.win, what); });
  ipcMain.on('web:youtube-start', (e, ms) => { const t = browser.tabsByWc.get(e.sender.id), p = t?.win.profile; if (!p || p.kind === 'private' || e.senderFrame?.parent || !ytHost(e.senderFrame?.url) || !(ms >= 0 && ms < 600000)) return; (p.videoStarts ||= []).unshift(Math.round(ms)); p.videoStarts.length = Math.min(p.videoStarts.length, 10); });
  // Saved logins for the form in front: only for the top page or its own frames, and only for that exact site.
  const loginsFor = e => { const t = browser.tabsByWc.get(e.sender.id), f = e.senderFrame, p = t?.win.profile; if (!f || !p || p.ephemeral || !p.settings.autofillPasswords) return null; const o = f.origin; if (!/^https?:/.test(o) || (f.parent && f.top?.origin !== o)) return null; return { t, p, o, v: p.vault }; };
  ipcMain.handle('web:logins', e => { const x = loginsFor(e); if (!x || !x.v.f.data.mode) return null; const list = x.v.forOrigin(x.o), first = list[0], safe = /^https:/.test(x.o) || (process.env.NAREN_TEST && !browser.httpNoFill), tr = s => browser.t(s, x.p); return { locked: !x.v.key, list: list.map(l => ({ id: l.id, user: l.user })), fill: safe && first ? { user: first.user, pass: first.pass } : null, text: { unlock: tr('Unlock saved passwords'), none: tr('No user name') } }; });
  ipcMain.handle('web:login-pick', (e, id) => { const x = loginsFor(e), l = x && x.v.forOrigin(x.o).find(l => l.id === id); if (!l) return null; x.v.touch(id); return { user: l.user, pass: l.pass }; });
  ipcMain.on('web:login-unlock', async e => { const x = loginsFor(e); if (!x) return; await x.t.win.run('fill'); if (x.v.key) x.t.wc?.mainFrame.send('web:logins-changed'); });
  ipcMain.on('web:login', (e, c) => { const t = browser.tabsByWc.get(e.sender.id); if (t && e.senderFrame && !e.senderFrame.parent && typeof c?.user === 'string' && typeof c?.pass === 'string' && c.pass.length < 500 && c.user.length < 300) browser.api.offerSave(t, new URL(e.senderFrame.url).origin, c); });
  browser.start(process.argv.slice(1));
});
app.on('second-instance', (_e, argv) => { const { urls, appUrl, priv } = parseArgs(argv.slice(1)); const w = browser.focused; if (appUrl) return browser.openWindow(browser.profile(browser.global.data.lastProfile), [appUrl], { app: true }); if (priv) return browser.openPrivate(urls); if (!w || w.profile.ephemeral || w.appMode) return browser.openWindow(browser.profile(browser.global.data.lastProfile), urls); if (urls.length) urls.forEach(u => w.newTab(u)); else browser.openWindow(w.profile); if (w.win.isMinimized()) w.win.restore(); w.win.focus(); });
app.on('open-url', (e, u) => { e.preventDefault(); if (/^https?:/.test(u)) app.whenReady().then(() => (browser.focused || browser.openProfile('default')).newTab(u)); });
app.on('activate', () => { if (!browser?.windows.length) browser?.openProfile(browser.global.data.lastProfile); });
app.on('web-contents-created', (_e, wc) => { wc.on('will-attach-webview', e => e.preventDefault()); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
let cleaned = false;
app.on('before-quit', () => { if (!browser) return; for (const w of browser.windows) w.saveSession(true); browser.quitting = true; });
app.on('will-quit', async e => {
  if (cleaned || !browser) return; e.preventDefault(); cleaned = true;
  for (const p of browser.profiles.values()) { if (p.ephemeral) continue; await Promise.race([require('./logins').finish(p), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); if (p.settings.clearOnExit) await Promise.race([p.clear(['history', 'cookies', 'cache']), new Promise(r => setTimeout(r, 4000))]).catch(() => {}); p.sessionFile.data.clean = true; if (p.settings.clearOnExit) p.sessionFile.data.windows = {}; p.sessionFile.flush(); p.flush(); }
  browser.global.flush(); setImmediate(() => app.quit()); // a quit from inside this event would be ignored
});
