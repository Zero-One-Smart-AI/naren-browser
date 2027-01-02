'use strict';
const { BrowserWindow, WebContentsView, Menu, MenuItem, dialog, clipboard, app, shell, nativeTheme, screen, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { uuid } = require('./crypto');
const { getDomain } = require('./shield');
const mini = require('./mini');
const ext = require('./extensions');
const signin = require('./signin');

const INTERNAL = /^naren:\/\//;
const displayUrl = u => { if (!u) return ''; if (/^naren:\/\/(blocked|reader|pdf)\//.test(u)) { try { return new URL(u).searchParams.get('u') || u; } catch {} } return u === 'naren://newtab/' ? '' : u; };

class Tab {
  constructor(win, o = {}) {
    Object.assign(this, { id: uuid(), win, url: 'naren://newtab/', title: '', favicon: '', pinned: false, group: null, muted: false, audible: false, loading: false, active: Date.now(), blocked: 0, view: null, nav: null, gesture: 0, zoom: 0 }, o);
  }
  get wc() { return this.view && !this.view.webContents.isDestroyed() ? this.view.webContents : null; }
  get asleep() { return !this.view; }
  open(url) { this.typed = Date.now(); this.url = url; this.wake(url); }
  wake(url) {
    if (this.view) return;
    this.attach(new WebContentsView({ webPreferences: this.win.webPrefs() }));
    const nav = this.nav; this.nav = null;
    if (url) this.load(url);
    else if (nav?.entries?.length) { const go = () => this.wc?.navigationHistory.restore(nav).catch(() => {}); this.win.profile.ready ? this.win.profile.ready.then(go) : go(); }
    else this.load(this.url);
  }
  /** At start: websites wait the few milliseconds until this profile's sign-ins are back. */
  load(url) { const p = this.win.profile; if (p.ready && /^https?:/.test(url)) { const v = this.view; p.ready.then(() => { if (this.view === v) this.load(url); }); return; } this.wc?.loadURL(this.win.browser.stopPage(this.win.profile, url) || url).catch(() => {}); }
  sleep() {
    const wc = this.wc; if (!wc || this.mini) return;
    this.nav = this.history(); const v = this.view; this.view = null; this.audible = this.loading = false;
    this.win.win.contentView.removeChildView(v); wc.close();
  }
  history() {
    const wc = this.wc; if (!wc) return this.nav;
    const all = wc.navigationHistory.getAllEntries(), i = wc.navigationHistory.getActiveIndex(), from = Math.max(0, i - 15);
    return { entries: all.slice(from, i + 16), index: i - from };
  }
  attach(view) {
    this.view = view; const wc = view.webContents, win = this.win, B = win.browser, P = win.profile;
    view.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#0b1020' : '#ffffff');
    const id = wc.id; B.tabsByWc.set(id, this);
    const up = () => win.push();
    wc.setWebRTCIPHandlingPolicy(P.settings.fingerprint ? 'default_public_interface_only' : 'default');
    wc.on('destroyed', () => { B.tabsByWc.delete(id); if (win.closing || win.win.isDestroyed()) return; if (this.view === view) { this.view = null; win.closeTab(this.id, true); } });
    wc.on('did-start-loading', () => { this.loading = true; up(); });
    wc.on('did-stop-loading', () => { this.loading = false; up(); setTimeout(() => B.clock(this), 400); });
    wc.on('page-title-updated', (_e, t) => { this.title = t; P.touchHistory(this.url, t); up(); });
    wc.on('page-favicon-updated', async (_e, urls) => { this.favicon = await B.favicon(P, this.url, urls); up(); });
    wc.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) { for (const b of win.infobars.filter(b => b.tab === this.id)) win.barAnswer(b.id, null); this.blocked = 0; this.aiOk = false; this.kinds = {}; } });
    const nav = (url, code) => {
      this.url = url; if (signin.refused(url)) signin.offer(this, url).catch(() => {}); if (!INTERNAL.test(url)) { P.addHistory(url, wc.getTitle()); }
      const dom = getDomain(url); if (dom !== this.dom) { this.dom = dom; this.favicon = B.cachedFavicon(P, url); }
      const z = P.zoom.data[dom || '']; wc.setZoomFactor((z || P.settings.defaultZoom) / 100); this.zoom = z || P.settings.defaultZoom;
      win.suggest(null); up(); win.saveSession();
    };
    wc.on('did-navigate', (_e, url, code) => { if (/^https?:\/\/([\w-]+\.)*youtube\.(com|test)(:\d+)?\/(watch|shorts|live)/.test(url) && win.focusedTab === this && Date.now() - Math.max(this.gesture, this.typed || 0) < 20000) wc.mainFrame.executeJavaScript('0', true).catch(() => {}); if (P.upgraded.delete(url)) P.count('https'); this.title = wc.getTitle(); nav(url, code); });
    wc.on('did-navigate-in-page', (_e, url, main) => main && nav(url));
    wc.on('dom-ready', () => { B.applyCosmetics(this); B.leaveAmp(this); });
    wc.on('did-fail-load', (_e, code, desc, url, main) => { if (main && code === -20) { const to = B.stopPage(P, url); if (to && this.url !== to) this.load(to); return; } if (main && code !== -3 && code !== -20 && !INTERNAL.test(url)) B.loadFailed(this, code, desc, url); });
    wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') { this.title = 'Tab crashed'; this.load('naren://blocked/?why=crash&u=' + encodeURIComponent(this.url)); } });
    wc.on('audio-state-changed', e => { this.audible = e.audible; up(); });
    wc.on('input-event', (_e, i) => { if (['mouseDown', 'keyDown', 'rawKeyDown', 'gestureTap', 'touchStart'].includes(i.type)) { this.gesture = Date.now(); if (i.type === 'mouseDown') { win.suggest(null); win.focusTab(this.id); } } });
    wc.on('before-input-event', (e, i) => win.shortcut(e, i));
    wc.on('enter-html-full-screen', () => { win.htmlFull = this.id; win.win.setFullScreen(true); win.layout(); });
    wc.on('leave-html-full-screen', () => { win.htmlFull = null; if (win.win.isMinimized()) win.win.once('restore', () => { if (!win.htmlFull) win.win.setFullScreen(false); }); else win.win.setFullScreen(false); win.layout(); win.settle(); });
    wc.on('context-menu', (_e, p) => win.contextMenu(this, p));
    wc.on('found-in-page', (_e, r) => win.ui('found', { n: r.activeMatchOrdinal, of: r.matches }));
    wc.on('will-prevent-unload', e => { if (dialog.showMessageBoxSync(win.win, { type: 'question', buttons: [win.t('Leave'), win.t('Stay')], defaultId: 1, cancelId: 1, message: win.t('Leave this page?'), detail: win.t('Changes you made may not be saved.') }) === 0) e.preventDefault(); });
    wc.on('update-target-url', (_e, url) => { clearTimeout(this.hTimer); if (/^https:/.test(url)) this.hTimer = setTimeout(() => B.warm(P, url), 70); });
    wc.on('will-frame-navigate', e => B.guardNavigation(this, e));
    wc.setWindowOpenHandler(d => B.guardPopup(this, d));
    wc.on('login', (e, _d, info, cb) => { e.preventDefault(); win.ask({ kind: 'auth', title: win.t('Sign in to') + ' ' + info.host, detail: info.realm || '' }).then(r => r ? cb(r.user, r.pass) : cb()); });
    win.win.contentView.addChildView(view); win.raiseOverlay(); win.layout(); ext.track(this);
  }
  toJSON() { return { id: this.id, url: displayUrl(this.url), real: this.url, title: this.title, favicon: this.favicon, pinned: this.pinned, group: this.group, muted: this.muted, audible: this.audible, loading: this.loading, asleep: this.asleep, mini: !!this.mini, blocked: this.blocked, kinds: this.kinds || {}, zoom: this.zoom, back: !!this.wc?.navigationHistory.canGoBack(), fwd: !!this.wc?.navigationHistory.canGoForward() }; }
}

/** Shown for a moment wherever the window grows faster than its content is drawn. */
const paper = p => nativeTheme.shouldUseDarkColors || p.kind === 'private' ? '#0b1020' : '#eef1fb';
class Win {
  constructor(browser, profile, { restore = null, urls = [], app: appMode = false, bounds = null } = {}) {
    this.browser = browser; this.profile = profile; this.tabs = []; this.groups = []; this.activeId = null; this.splitId = null; this.splitFocus = 'main'; this.rects = null; this.closed = []; this.appMode = appMode; this.asks = new Map(); this.infobars = []; this.colour = restore ? restore.colour || null : appMode ? null : browser.freshColour(profile);
    const g = browser.global.data, b = bounds || (!profile.ephemeral && !appMode && g.bounds) || {};
    const fit = b.x != null && screen.getAllDisplays().some(d => b.x >= d.workArea.x - 50 && b.y >= d.workArea.y - 50 && b.x < d.workArea.x + d.workArea.width - 100 && b.y < d.workArea.y + d.workArea.height - 100);
    this.win = new BrowserWindow({ width: b.width || 1320, height: b.height || 860, ...(fit ? { x: b.x, y: b.y } : {}), minWidth: 420, minHeight: 380, show: false, title: 'NareN Web Browser', icon: browser.asset('icons/icon.png'),
      backgroundColor: paper(profile), titleBarStyle: 'hidden', ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 14, y: 14 } } : { titleBarOverlay: { color: '#00000000', symbolColor: '#8fa0c8', height: 42 } }),
      webPreferences: { session: browser.uiSession, preload: browser.preload('ui.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false } });
    if (b.maximized) this.win.maximize();
    this.win.loadURL('naren://chrome/' + (appMode ? '?app=1' : ''));
    this.win.once('ready-to-show', () => { this.win.show(); browser.mark('window'); });
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.webContents.on('will-navigate', e => e.preventDefault());
    this.win.webContents.on('before-input-event', (e, i) => this.shortcut(e, i));
    this.overlay = new WebContentsView({ webPreferences: { session: browser.uiSession, preload: browser.preload('ui.js'), sandbox: true, contextIsolation: true } });
    this.overlay.setBackgroundColor('#00000000'); this.overlay.webContents.loadURL('naren://chrome/overlay.html'); this.overlay.setVisible(false);
    this.win.contentView.addChildView(this.overlay);
    this.win.on('resize', () => { this.layout(); this.boundsSoon(); }); // the page follows the window at once; everything else waits until it stands still
    for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) this.win.on(ev, () => { this.layout(); this.push(); this.boundsSoon(); });
    this.win.on('leave-full-screen', () => this.settle());
    this.win.on('move', () => this.boundsSoon());
    this.win.on('minimize', () => { if (this.profile.settings.miniPlayer) this.miniPlayer(); }); this.win.on('restore', () => { mini.close(this); this.layout(); this.win.webContents.invalidate(); });
    this.win.on('focus', () => { browser.focused = this; browser.remember(this.profile); });
    this.win.on('close', () => { mini.close(this); this.saveBounds(); if (!this.profile.ephemeral) { this.saveSession(true); } this.closing = true; });
    this.win.on('closed', () => { for (const t of this.tabs) t.wc?.close(); browser.windowClosed(this); });
    if (restore?.tabs?.length) {
      this.groups = restore.groups || [];
      for (const s of restore.tabs) this.tabs.push(new Tab(this, { url: s.url, title: s.title, favicon: s.favicon, pinned: s.pinned, group: s.group, nav: s.nav }));
      if (!urls.length) this.activate(this.tabs[Math.min(restore.active || 0, this.tabs.length - 1)].id);
    }
    for (const u of urls) this.newTab(u);
    if (!this.tabs.length) this.newTab();
  }
  t(s) { return this.browser.t(s, this.profile); }
  /** Settings as this window shows them: a window can have a colour of its own. */
  look(s) { return this.colour && this.profile.settings.windowLooks ? { ...s, accent: this.colour } : s; }
  paint(c) { this.colour = c; this.browser.applyGlobal(this.profile); this.saveSession(); }
  webPrefs() { const s = this.profile.settings; return { session: this.profile.session, preload: this.browser.preload('web.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, webSecurity: true, plugins: true, spellcheck: s.spellcheck, autoplayPolicy: 'document-user-activation-required', additionalArguments: ['--naren-fp=' + (s.shield && s.fingerprint ? this.profile.fpSeed : ''), '--naren-g=' + (s.gestures ? 1 : 0)] }; }
  ui(ch, data) { if (!this.win.isDestroyed()) this.win.webContents.send(ch, data); }
  get active() { return this.tabs.find(t => t.id === this.activeId); }
  get split() { return this.tabs.find(t => t.id === this.splitId); }
  get focusedTab() { return this.splitFocus === 'split' && this.split ? this.split : this.active; }
  push() {
    // The first change is shown at once; only a burst of changes is gathered.
    if (this.pending) return; this.pending = true; const wait = Math.max(0, 30 - (Date.now() - (this.pushed || 0)));
    const go = () => { this.pending = false; this.pushed = Date.now(); if (!this.win.isDestroyed()) this.ui('state', this.state()); }; wait ? setTimeout(go, wait) : setImmediate(go);
  }
  state() {
    const p = this.profile, s = p.settings;
    return { tabs: this.tabs.map(t => t.toJSON()), groups: this.groups, active: this.activeId, split: this.splitId, splitFocus: this.splitFocus, focusedTab: this.focusedTab?.id, app: this.appMode, fullscreen: this.win.isFullScreen(), html: !!this.htmlFull, maximized: this.win.isMaximized(), presenting: !!this.presenting,
      profile: { id: p.id, name: p.name, color: p.color, kind: p.kind }, settings: this.look(this.browser.uiSettings(p)), bar: p.barRev, bookmarked: this.focusedTab && p.isBookmarked(displayUrl(this.focusedTab.url)), infobars: this.infobars.filter(b => !b.tab || b.tab === this.focusedTab?.id),
      downloads: this.browser.downloads.filter(d => d.profile === p.id).slice(-30).map(d => d.view()), shield: this.focusedTab && !INTERNAL.test(this.focusedTab.url) ? p.shieldOn(this.focusedTab.url) : null, timer: this.browser.timer.view(), hasClosed: this.closed.length > 0, exts: ext.buttons(this), policy: this.browser.policyView(), vault: p.vault.f.data.mode && !p.ephemeral };
  }
  boundsSoon() { clearTimeout(this.bTimer); this.bTimer = setTimeout(() => this.saveBounds(), 250); }
  saveBounds() { if (this.profile.ephemeral || this.appMode || this.win.isDestroyed() || this.win.isFullScreen() || this.win.isMinimized()) return; const g = this.browser.global; g.data.bounds = { ...this.win.getNormalBounds(), maximized: this.win.isMaximized() }; g.save(); }
  saveSession(now) {
    if (this.profile.ephemeral || this.appMode || this.closing) return;
    clearTimeout(this.sTimer); const go = () => { if (this.closing && !now) return; const f = this.profile.sessionFile; f.data.windows[this.win.id] = this.snapshot(); now ? f.flush() : f.save(); };
    now ? go() : this.sTimer = setTimeout(go, 2500);
  }
  snapshot() { return { colour: this.colour, groups: this.groups, active: this.tabs.findIndex(t => t.id === this.activeId), tabs: this.tabs.map(t => ({ url: t.url, title: t.title, favicon: t.favicon, pinned: t.pinned, group: t.group, nav: t.history() })) }; }
  // ---- layout ----
  /** Where the toolbar leaves room for pages. Sizes taken while it was hidden for full screen are of no use afterwards, so they are not kept. */
  setRects(r) { if (r.full) return; this.rects = r; this.layout(); }
  /** The same room in a window of another size: the toolbar answers a moment later, and not at all while Windows lets a covered part sleep. */
  room(r, w, h) {
    const [w0, h0] = this.rects?.size || [w, h]; if (!r || (w0 === w && h0 === h)) return r;
    return this.rects.split ? { x: r.x * w / w0, y: r.y, width: r.width * w / w0, height: r.height + h - h0 } : { ...r, width: r.width + w - w0, height: r.height + h - h0 };
  }
  /** After full screen: draw the window and its toolbar again now, and once more when the system has finished its own animation. */
  settle() { for (const ms of [0, 120, 400, 1000]) setTimeout(() => { if (this.win.isDestroyed() || this.htmlFull || this.presenting) return; this.layout(); this.win.webContents.invalidate(); this.push(); }, ms); }
  raiseOverlay() { this.win.contentView.addChildView(this.overlay); }
  layout() {
    if (this.win.isDestroyed()) return; const [w, h] = this.win.getContentSize(); const full = { x: 0, y: 0, width: w, height: h };
    for (const t of this.tabs) {
      if (!t.view || t.mini) continue; const main = t.id === this.activeId, sp = t.id === this.splitId; let r = this.room(main ? this.rects?.main : sp ? this.rects?.split : null, w, h);
      if (this.htmlFull) r = t.id === this.htmlFull ? full : null; else if (this.presenting) r = main ? full : null;
      const g = this.gliding, below = g && t === g.from && !main && !sp; if (main && r) this.placed = r; if (below) continue;
      const vis = !!r && (main || sp), v = t.view; if (v.seen !== vis) v.setVisible(v.seen = vis);
      if (vis) { const b = { x: Math.round(r.x), y: Math.round(r.y), width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) }, o = v.getBounds(), rad = this.htmlFull || this.presenting ? 0 : 10; if (b.x !== o.x || b.y !== o.y || b.width !== o.width || b.height !== o.height) v.setBounds(b); if (v.rad !== rad) v.setBorderRadius(v.rad = rad); }
    }
    if (this.overlayMode && this.overlayMode !== 'suggest') this.overlay.setBounds(full);
  }
  /** On minimise: the tab in front if it plays a video with sound, otherwise another tab that does. */
  async miniPlayer() {
    for (const t of [...new Set([this.focusedTab, this.split, this.active, ...this.tabs.filter(t => t.audible).sort((a, b) => b.active - a.active)])]) { if (!t?.wc || !this.win.isMinimized()) continue; if (await mini.open(this, t)) { if (!this.win.isDestroyed() && !this.win.isMinimized()) mini.close(this); return; } }
  }
  // ---- tabs ----
  find(id) { return this.tabs.find(t => t.id === id); }
  newTab(url, { background = false, after = null, view = null, group = null } = {}) {
    url = url || 'naren://newtab/';
    const t = new Tab(this, { url, group }); const i = after ? this.tabs.indexOf(after) + 1 : this.tabs.length; this.tabs.splice(i, 0, t);
    if (view) t.attach(view); else t.open(url);
    if (background) this.layout(); else { this.activate(t.id); if (url === 'naren://newtab/') setTimeout(() => this.focusOmnibox(), 60); }
    this.push(); this.saveSession(); return t;
  }
  activate(id) {
    const t = this.find(id); if (!t) return; if (t.mini) mini.close(this);
    if (id === this.splitId) { this.splitFocus = 'split'; t.wc?.focus(); return this.push(); }
    const before = this.active; if (before) before.active = Date.now();
    if (this.activeId !== id) this.ui('find-close'); this.activeId = id; this.splitFocus = 'main'; t.active = Date.now(); t.wake(); this.layout(); this.glide(before, t); t.wc?.focus(); ext.select(t); this.push(); this.saveSession();
  }
  /** Changing tabs: the new page is in front at once. The old one stays under it until the new one has drawn itself, so nothing flashes. */
  glide(from, to) {
    clearTimeout(this.gliding?.timer); const old = this.gliding; this.gliding = null; if (old) this.layout();
    if (!from || from === to || !from.view || !to.view || from.mini || to.mini || !this.placed || this.htmlFull || this.presenting || this.profile.settings.lowMemory || !this.win.isVisible()) return;
    const g = this.gliding = { from, to, at: Date.now() }; from.view.setVisible(from.view.seen = true); this.win.contentView.addChildView(to.view); this.raiseOverlay();
    const end = () => { if (this.gliding !== g || this.win.isDestroyed()) return; if (to.loading && Date.now() - g.at < 700) { g.timer = setTimeout(end, 60); return; } this.gliding = null; this.layout(); }; g.timer = setTimeout(end, 110);
  }
  /** Replaces the tab groups. list: [[name, tabs]…] */
  setGroups(list) {
    const colors = ['#2f5bff', '#8b3dff', '#00a3c4', '#10a37a', '#d98200', '#e03e6a']; for (const t of this.tabs) t.group = null; this.groups = [];
    for (const [name, tabs] of list) { const g = { id: uuid(), name, color: colors[this.groups.length % colors.length], folded: false }; this.groups.push(g); for (const t of tabs) t.group = g.id; }
    const of = id => this.tabs.filter(t => t.group === id); this.tabs = [...this.tabs.filter(t => t.pinned), ...this.groups.flatMap(g => of(g.id)), ...this.tabs.filter(t => !t.pinned && !t.group)]; this.push(); this.saveSession();
  }
  groupBySite() {
    const by = new Map(); for (const t of this.tabs) if (!t.pinned && /^https?:/.test(t.url)) { const h = getDomain(t.url) || new URL(t.url).hostname; by.set(h, [...(by.get(h) || []), t]); }
    const l = [...by].filter(([, t]) => t.length > 1).map(([h, t]) => [h.split('.')[0].replace(/^./, c => c.toUpperCase()), t]); if (!l.length) return this.toast('Two or more tabs of one website are needed'); this.setGroups(l);
  }
  focusTab(id) { const f = id === this.splitId ? 'split' : 'main'; if (f !== this.splitFocus) { this.splitFocus = f; this.push(); } }
  closeTab(id, gone) {
    const i = this.tabs.findIndex(t => t.id === id); if (i < 0) return; const t = this.tabs[i]; if (t.mini) mini.close(this);
    if (!INTERNAL.test(t.url)) { this.closed.push({ url: t.url, title: t.title, favicon: t.favicon, nav: gone ? null : t.history(), at: Date.now() }); this.closed = this.closed.slice(-25); this.profile.noteClosed(this.closed); }
    for (const b of this.infobars.filter(b => b.tab === id)) this.barAnswer(b.id, null); this.tabs.splice(i, 1); this.browser.forget(this.profile, t.url); if (this.splitId === id) { this.splitId = null; this.splitFocus = 'main'; }
    if (!gone && t.view) { const v = t.view; t.view = null; this.win.contentView.removeChildView(v); v.webContents.close(); }
    this.groups = this.groups.filter(g => this.tabs.some(x => x.group === g.id));
    if (!this.tabs.length) { if (this.appMode) return this.win.close(); return this.win.close(); }
    if (this.activeId === id) { this.activeId = null; const n = this.tabs.filter(x => x.id !== this.splitId); this.activate((n[Math.min(i, n.length - 1)] || this.tabs[0]).id); if (this.activeId === null) { this.splitId = null; this.activate(this.tabs[0].id); } }
    this.push(); this.saveSession();
  }
  reopen() { const c = this.closed.pop(); if (!c) return; const t = new Tab(this, { url: c.url, title: c.title, favicon: c.favicon, nav: c.nav }); this.tabs.push(t); this.activate(t.id); }
  duplicate(id) { const t = this.find(id); if (!t) return; const n = new Tab(this, { url: t.url, title: t.title, favicon: t.favicon, group: t.group, nav: t.history() }); this.tabs.splice(this.tabs.indexOf(t) + 1, 0, n); this.activate(n.id); }
  move(id, to) { const i = this.tabs.findIndex(t => t.id === id); if (i < 0) return; const [t] = this.tabs.splice(i, 1); const pins = this.tabs.filter(x => x.pinned).length; to = t.pinned ? Math.min(to, pins) : Math.max(to, pins); this.tabs.splice(to, 0, t); const l = this.tabs[to - 1], r = this.tabs[to + 1]; if (l?.group && l.group === r?.group) t.group = l.group; else if (t.group && l?.group !== t.group && r?.group !== t.group && this.tabs.some(x => x !== t && x.group === t.group)) t.group = null; this.push(); this.saveSession(); }
  pin(id) { const t = this.find(id); if (!t) return; t.pinned = !t.pinned; t.group = null; this.tabs = [...this.tabs.filter(x => x.pinned), ...this.tabs.filter(x => !x.pinned)]; this.push(); this.saveSession(); }
  mute(id) { const t = this.find(id); if (!t) return; t.muted = !t.muted; t.wc?.setAudioMuted(t.muted); this.push(); }
  async group(id, gid) {
    const t = this.find(id); if (!t) return;
    if (gid === null) t.group = null;
    else if (gid) t.group = gid;
    else { const r = await this.ask({ kind: 'text', title: this.t('Name this tab group'), value: '' }); if (r === null) return; const colors = ['#2f5bff', '#8b3dff', '#00b8d9', '#10b981', '#f59e0b', '#ef4476']; const g = { id: uuid(), name: r || this.t('Group'), color: colors[this.groups.length % colors.length], folded: false }; this.groups.push(g); t.group = g.id; }
    if (t.group) { const rest = this.tabs.filter(x => x !== t); const last = rest.map(x => x.group).lastIndexOf(t.group); if (last >= 0) { rest.splice(last + 1, 0, t); this.tabs = rest; } }
    this.groups = this.groups.filter(g => this.tabs.some(x => x.group === g.id)); this.push(); this.saveSession();
  }
  toggleSplit(id) {
    if (this.splitId) { this.splitId = null; this.splitFocus = 'main'; }
    else { let o = id && id !== this.activeId ? this.find(id) : null; if (!o) o = this.newTab('naren://newtab/', { background: true, after: this.active }); o.wake(); this.splitId = o.id; }
    this.layout(); this.push();
  }
  // ---- overlay ----
  suggest(list, rect) {
    if (!list?.length) { if (this.overlayMode === 'suggest') { this.overlayMode = null; this.overlay.setVisible(false); } return; }
    if (this.overlayMode && this.overlayMode !== 'suggest') return;
    this.overlayMode = 'suggest'; this.raiseOverlay(); this.overlay.setBounds({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) }); this.overlay.setVisible(true);
    this.overlay.webContents.send('overlay', { mode: 'suggest', ...rect.data, items: list, settings: this.look(this.browser.publicSettings(this.profile)) });
  }
  palette() { this.show({ mode: 'palette', tabs: this.tabs.map(t => t.toJSON()), closed: this.closed.slice(-8).reverse().map((c, i) => ({ title: c.title, url: c.url, i: this.closed.length - 1 - i })) }); }
  show(data) { this.overlayMode = data.mode; this.raiseOverlay(); this.layout(); this.overlay.setVisible(true); this.overlay.webContents.send('overlay', { ...data, settings: this.look(this.browser.publicSettings(this.profile)) }); this.overlay.webContents.focus(); }
  hideOverlay() { this.overlayMode = null; this.overlay.setVisible(false); this.focusedTab?.wc?.focus(); }
  ask(q) { return new Promise(ok => { const id = uuid(); this.asks.set(id, ok); this.show({ mode: 'ask', id, ...q }); }); }
  answer(id, v) { const f = this.asks.get(id); this.asks.delete(id); this.hideOverlay(); f?.(v); }
  /** A question bar under the toolbar. Resolves with the chosen button's value. */
  bar(o) {
    const old = this.infobars.find(b => b.key === o.key); if (old) return old.promise;
    const id = uuid(); let done; const promise = new Promise(r => done = r);
    const b = { ...o, id }; Object.defineProperty(b, 'promise', { value: promise }); Object.defineProperty(b, 'done', { value: done });
    this.infobars.push(b); this.push(); if (o.ttl) setTimeout(() => this.barAnswer(id, null), o.ttl); return promise;
  }
  barAnswer(id, v) { const i = this.infobars.findIndex(b => b.id === id); if (i < 0) return; const [b] = this.infobars.splice(i, 1); b.done(v); this.push(); }
  toast(text) { this.ui('toast', this.t(text)); }
  focusOmnibox() { this.win.webContents.focus(); this.ui('focus-omnibox'); }
  shortcut(e, i) {
    if (i.type !== 'keyDown') return;
    const mod = process.platform === 'darwin' ? i.meta : i.control;
    const k = (mod ? 'C' : '') + (i.shift ? 'S' : '') + (i.alt ? 'A' : '') + (process.platform === 'darwin' && i.control ? 'X' : '') + '+' + (i.key.length === 1 ? i.key.toLowerCase() : i.key);
    const cmd = KEYS[k]; if (!cmd) { if (i.key === 'Escape' && this.presenting) { e.preventDefault(); this.run('present'); } return; }
    e.preventDefault(); const [c, a] = Array.isArray(cmd) ? cmd : [cmd]; this.run(c, a);
  }
  run(cmd, arg) { return this.browser.commands[cmd]?.(this, arg); }
  // ---- menus ----
  contextMenu(tab, p) {
    if (tab.mini) return;
    const t = s => this.t(s), m = new Menu(), add = (label, click, o = {}) => m.append(new MenuItem({ label, click, ...o })), sep = () => m.items.length && m.items.at(-1).type !== 'separator' && m.append(new MenuItem({ type: 'separator' })), wc = tab.wc, web = /^https?:/.test(tab.url);
    if (p.misspelledWord) { for (const s of p.dictionarySuggestions.slice(0, 5)) add(s, () => wc.replaceMisspelling(s)); add(t('Add to dictionary'), () => this.profile.session.addWordToSpellCheckerDictionary(p.misspelledWord)); sep(); }
    if (p.linkURL && /^(https?|mailto|tel):/.test(p.linkURL)) {
      if (/^http/.test(p.linkURL)) { add(t('Open link in new tab'), () => this.newTab(p.linkURL, { background: true, after: tab })); add(t('Open link in split view'), () => { const n = this.newTab(p.linkURL, { background: true, after: tab }); if (this.splitId) this.toggleSplit(); this.toggleSplit(n.id); }); if (!this.browser.policy.disablePrivate) add(t('Open link in private window'), () => this.browser.openPrivate([p.linkURL])); add(t('Save link as…'), () => this.browser.downloadAs(this, p.linkURL)); add(t('Add link to reading list'), () => this.profile.addReading(p.linkURL, p.linkText)); }
      add(t('Copy link address'), () => clipboard.writeText(p.linkURL)); sep();
    }
    if (p.mediaType === 'image' && p.srcURL) { add(t('Open image in new tab'), () => /^https?:/.test(p.srcURL) && this.newTab(p.srcURL, { after: tab })); add(t('Save image as…'), () => this.browser.downloadAs(this, p.srcURL)); add(t('Copy image'), () => wc.copyImageAt(p.x, p.y)); add(t('Scan QR code in image'), () => this.browser.scanQr(this, tab)); sep(); }
    if (p.mediaType === 'video') { add(t('Picture in picture'), () => this.run('pip')); add(t('Start over'), () => { const f = `(()=>{const l=[...document.querySelectorAll('video')].filter(v=>v.readyState>0).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight),v=l[0];if(v){v.currentTime=0;v.play()}})()`; (p.frame || wc.mainFrame).executeJavaScript(f, true).catch(() => {}); }); sep(); }
    if (p.isEditable && p.selectionText.trim() && this.browser.aiAllowed(this.profile)) for (const [l, k] of [['Improve this text with NareN AI', 'improve'], ['Make it polite and formal with NareN AI', 'formal']]) add(t(l), () => this.ui('ai-task', { task: k, text: p.selectionText.trim() }));
    if (p.isEditable) { for (const [l, r] of [['Undo', 'undo'], ['Redo', 'redo'], ['Cut', 'cut'], ['Copy', 'copy'], ['Paste', 'paste'], ['Paste as plain text', 'pasteAndMatchStyle'], ['Select all', 'selectAll']]) add(t(l), () => wc[r]()); if (web) add(t('Fill saved password'), () => this.run('fill')); sep(); }
    else if (p.selectionText.trim()) {
      const q = p.selectionText.trim(); add(t('Copy'), () => wc.copy()); add(t('Search for') + ` “${q.slice(0, 24)}${q.length > 24 ? '…' : ''}”`, () => this.newTab(this.browser.searchUrl(this.profile, q), { after: tab }));
      if (this.browser.aiAllowed(this.profile)) for (const [l, k] of [['Explain with NareN AI', 'explain'], ['Translate with NareN AI', 'translate']]) add(t(l), () => this.ui('ai-task', { task: k, text: q }));
      add(t('Read aloud'), () => { this.ui('speak', q); }); sep();
    }
    if (!p.linkURL && p.mediaType === 'none' && !p.selectionText && !p.isEditable) { add(t('Back'), () => this.run('back'), { enabled: wc.navigationHistory.canGoBack() }); add(t('Forward'), () => this.run('forward'), { enabled: wc.navigationHistory.canGoForward() }); add(t('Reload'), () => this.run('reload')); sep(); add(t('Save page as…'), () => this.run('savePage')); add(t('Print…'), () => this.run('print')); if (web) { add(t('Reader mode'), () => this.run('reader')); add(t('Translate page'), () => this.run('translate')); add(t('QR code for this page'), () => this.run('qr')); add(t('View page source'), () => this.run('source')); } sep(); }
    if (web && this.profile.ext) try { const l = this.profile.ext.getContextMenuItems(wc, p); if (l.length) { l.forEach(x => m.append(x)); sep(); } } catch (e) { console.error('extension menu', e.message); }
    add(t('Inspect'), () => { wc.inspectElement(p.x, p.y); });
    if (process.env.NAREN_TEST) { this.lastMenu = m; return; } m.popup({ window: this.win });
  }
  tabMenu(id) {
    const tab = this.find(id), t = s => this.t(s); if (!tab) return;
    const m = Menu.buildFromTemplate([
      { label: t('New tab'), click: () => this.newTab(null, { after: tab }) }, { label: t('Duplicate tab'), click: () => this.duplicate(id) }, { label: tab.pinned ? t('Unpin tab') : t('Pin tab'), click: () => this.pin(id) }, { label: tab.muted ? t('Unmute tab') : t('Mute tab'), click: () => this.mute(id) },
      { label: t('Put tab to sleep'), enabled: id !== this.activeId && id !== this.splitId && !tab.asleep, click: () => { tab.sleep(); this.push(); } }, { label: this.splitId ? t('Close split view') : t('Open in split view'), enabled: !!this.splitId || id !== this.activeId, click: () => this.toggleSplit(id) }, { type: 'separator' },
      { label: t('Add to group'), submenu: [{ label: t('New group…'), click: () => this.group(id) }, ...this.groups.map(g => ({ label: g.name, click: () => this.group(id, g.id) }))] }, { label: t('Remove from group'), enabled: !!tab.group, click: () => this.group(id, null) }, { type: 'separator' },
      { label: t('Close tab'), click: () => this.closeTab(id) }, { label: t('Close other tabs'), click: () => this.tabs.filter(x => x.id !== id && !x.pinned).forEach(x => this.closeTab(x.id)) }, { label: t('Reopen closed tab'), enabled: !!this.closed.length, click: () => this.reopen() } ]);
    if (process.env.NAREN_TEST) { this.lastMenu = m; return; } m.popup({ window: this.win });
  }
  mainMenu(start) {
    const t = s => this.t(s), c = (label, cmd, accelerator, o = {}) => ({ label: t(label), click: () => this.run(cmd), accelerator, registerAccelerator: false, ...o }), B = this.browser, pol = B.policy, g = u => () => this.run('internal', u), web = /^https?:/.test(this.focusedTab?.url || '');
    const ai = B.aiAllowed(this.profile), tpl = [
      c('New tab', 'newTab', 'CmdOrCtrl+T', { ic: 'plus', sec: 'top' }), c('New window', 'newWindow', 'CmdOrCtrl+N', { ic: 'copy', sec: 'top' }), c('New private window', 'newPrivate', 'CmdOrCtrl+Shift+N', { ic: 'eye', sec: 'top', enabled: !pol.disablePrivate && !this.profile.settings.edu.active }), { type: 'separator' },
      { label: t('Profiles'), ic: 'user', sec: 'me', submenu: [...B.global.data.profiles.map(p => ({ label: p.name, type: 'radio', checked: p.id === this.profile.id, click: () => B.openProfile(p.id) })), { type: 'separator' }, { label: t('Add profile…'), click: async () => { const n = await this.ask({ kind: 'text', title: t('Name for the new profile') }); if (n) B.openProfile(B.addProfile(n)); } }, { label: t('Guest window'), enabled: !this.profile.settings.edu.active, click: () => B.openGuest() }, { label: t('Manage profiles'), click: g('settings/#accounts') }] },
      { type: 'separator' }, { label: t('Bookmarks'), ic: 'star', sec: 'you', click: g('bookmarks/'), accelerator: 'CmdOrCtrl+Shift+O', registerAccelerator: false }, { label: t('History'), ic: 'clock', sec: 'you', click: g('history/'), accelerator: 'CmdOrCtrl+H', registerAccelerator: false }, { label: t('Downloads'), ic: 'download', sec: 'you', click: g('downloads/'), accelerator: 'CmdOrCtrl+J', registerAccelerator: false }, { label: t('Passwords'), ic: 'key', sec: 'you', click: g('passwords/') }, { type: 'separator' },
      { label: t('Tab groups'), ic: 'folder', sec: 'you', submenu: [{ label: t('Group tabs by website'), click: () => this.groupBySite() }, { label: t('Undo all groups'), enabled: !!this.groups.length, click: () => this.setGroups([]) }, c('Search tabs', 'palette', 'CmdOrCtrl+Shift+A')] },
      { label: t('Extensions'), ic: 'puzzle', sec: 'you', click: g('settings/#extensions') }, { label: t('Delete browsing data'), ic: 'trash', sec: 'you', click: g('settings/#privacy') }, { type: 'separator' },
      { label: t('Smart tools'), ic: 'ai', sec: 'smart', submenu: [{ label: t('Ask NareN AI'), enabled: !pol.disableAI && this.profile.kind !== 'guest', click: () => this.ui('panel-open', 'ai') }, { label: t('Summarise this page'), enabled: ai && web, click: () => this.ui('ai-page', 'summary') }, { label: t('Compare my tabs'), enabled: ai && this.tabs.length > 1, click: () => this.ui('ai-tabs') }, { type: 'separator' }, { label: t('Close duplicate tabs'), click: () => this.closeDoubles() }, { label: t('Rest all other tabs'), click: () => this.restOthers() }, c('Read later', 'readLater', undefined, { enabled: web })] },
      { label: t('NareN Shield'), ic: 'shield', sec: 'you', click: g('shield/') }, { label: t('Performance'), ic: 'bolt', sec: 'tools', click: g('performance/') }, { label: t('Education Mode'), ic: 'cap', sec: 'tools', click: g('education/') }, { type: 'separator' },
      { label: t('Page tools'), ic: 'reader', sec: 'tools', submenu: [c('Find in page', 'find', 'CmdOrCtrl+F'), c('Reader mode', 'reader', 'F9', { enabled: web }), c('Translate page', 'translate', undefined, { enabled: web }), c('Full-page screenshot', 'shotFull', 'CmdOrCtrl+Shift+S'), c('Screenshot of visible area', 'shot'), c('Highlight a PDF', 'pdf'), c('QR codes', 'qr'), c('Picture in picture', 'pip', undefined, { enabled: web }), c('Install as app', 'installApp', undefined, { enabled: web }), { type: 'separator' }, c('Open file…', 'openFile', 'CmdOrCtrl+O'), c('Save page as…', 'savePage', 'CmdOrCtrl+S'), c('Save as PDF', 'savePdf'), c('Print…', 'print', 'CmdOrCtrl+P'), { type: 'separator' }, c('View page source', 'source', 'CmdOrCtrl+U', { enabled: web }), c('Developer tools', 'devtools', 'F12')] },
      { label: t('View'), ic: 'split', sec: 'tools', submenu: [c('Zoom in', 'zoomIn', 'CmdOrCtrl+Plus'), c('Zoom out', 'zoomOut', 'CmdOrCtrl+-'), c('Reset zoom', 'zoomReset', 'CmdOrCtrl+0'), { type: 'separator' }, c('Split view', 'split', 'CmdOrCtrl+Shift+E'), c('Search tabs', 'palette', 'CmdOrCtrl+Shift+A'), { label: t('Group tabs by website'), click: () => this.groupBySite() }, { label: t('Undo all groups'), enabled: !!this.groups.length, click: () => this.setGroups([]) }, { label: t('Colour of this window'), enabled: !this.profile.ephemeral, submenu: [{ label: t('As in Settings'), type: 'radio', checked: !this.colour, click: () => this.paint(null) }, ...[['royal', 'Royal blue'], ['indigo', 'Indigo'], ['violet', 'Purple'], ['magenta', 'Magenta'], ['rose', 'Rose'], ['red', 'Red'], ['orange', 'Orange'], ['amber', 'Amber'], ['lime', 'Lime'], ['emerald', 'Emerald'], ['teal', 'Teal'], ['cyan', 'Cyan'], ['graphite', 'Graphite']].map(([v, l]) => ({ label: t(l), type: 'radio', checked: this.colour === v, click: () => this.paint(v) }))] }, { type: 'separator' }, c('Full screen', 'fullscreen', 'F11'), c('Presentation mode', 'present', 'Shift+F11')] },
      { type: 'separator' }, { label: t('Settings'), ic: 'gear', sec: 'foot', click: g('settings/'), accelerator: 'CmdOrCtrl+,', registerAccelerator: false }, { label: t('About NareN'), ic: 'info', sec: 'foot', click: g('about/') }, c('Exit', 'quit', undefined, { ic: 'x', sec: 'foot' }) ];
    if (process.env.NAREN_TEST) this.lastMenu = Menu.buildFromTemplate(tpl.map(({ ic, sec, ...x }) => x));
    this.menuTree = tpl; const flat = l => l.map(({ label, accelerator, enabled, type, checked, submenu, ic, sec }) => ({ label, key: accelerator?.replace('CmdOrCtrl', process.platform === 'darwin' ? '⌘' : 'Ctrl').replace('Plus', '+'), off: enabled === false, type, checked: !!checked, ic, sec, sub: submenu && flat(submenu) })), r = this.rects?.main;
    this.show({ mode: 'menu', start, items: flat(tpl), top: r ? Math.round(r.y) : 90, zoom: this.focusedTab?.zoom || 100, person: { name: this.profile.name, color: this.profile.color, kind: this.profile.kind }, managed: !!Object.keys(pol).length, version: require('electron').app.getVersion() });
  }
  /** A choice in the menu, as positions in the tree that was shown. Only what is in the tree can be run. */
  menuPick(path) { let l = this.menuTree, it; for (const i of Array.isArray(path) ? path.slice(0, 4) : []) { it = l?.[i]; l = it?.submenu; } if (!it?.click || it.enabled === false) return; this.hideOverlay(); it.click(); }
  closeDoubles() { const seen = new Set([this.active?.url]), l = this.tabs.filter(t => t !== this.active && !t.pinned && /^https?:/.test(t.url) && (seen.has(t.url) || !seen.add(t.url))); l.forEach(t => this.closeTab(t.id)); this.toast(l.length ? `${this.t('Duplicate tabs closed:')} ${l.length}` : 'No duplicate tabs'); return l.length; }
  /** Frees memory now. Tabs with sound, a small window or developer tools are left alone. */
  restOthers() { const l = this.tabs.filter(t => t.view && t.id !== this.activeId && t.id !== this.splitId && !t.mini && !t.loading && /^https?:/.test(t.url) && !t.wc?.isCurrentlyAudible() && !t.wc?.isDevToolsOpened()); l.forEach(t => t.sleep()); this.push(); this.toast(`${this.t('Tabs now resting:')} ${l.length}. ${this.t('They load again when you open them.')}`); return l.length; }
}
const KEYS = { 'C+t': 'newTab', 'C+n': 'newWindow', 'CS+n': 'newPrivate', 'C+w': 'closeTab', 'C+F4': 'closeTab', 'CS+t': 'reopen', 'C+l': 'omnibox', '+F6': 'omnibox', 'A+d': 'omnibox', 'C+r': 'reload', '+F5': 'reload', 'CS+r': 'hardReload', 'C+F5': 'hardReload', 'A+ArrowLeft': 'back', 'A+ArrowRight': 'forward', 'A+Home': 'home', 'C+f': 'find', 'C+p': 'print', 'C+s': 'savePage', 'C+o': 'openFile', 'C+d': 'bookmark', 'C+h': ['internal', 'history/'], 'C+j': ['internal', 'downloads/'], 'CS+o': ['internal', 'bookmarks/'], 'C+,': ['internal', 'settings/'], 'CS+b': 'toggleBookmarksBar', 'C+u': 'source', '+F12': 'devtools', 'CS+i': 'devtools', '+F11': 'fullscreen', 'S+F11': 'present', '+F9': 'reader', 'CS+s': 'shotFull', 'CS+a': 'palette', 'CS+e': 'split', 'C+Tab': ['cycle', 1], 'CS+Tab': ['cycle', -1], 'C+PageDown': ['cycle', 1], 'C+PageUp': ['cycle', -1], 'C+=': 'zoomIn', 'CS++': 'zoomIn', 'C++': 'zoomIn', 'C+-': 'zoomOut', 'C+0': 'zoomReset', 'CS+Delete': ['internal', 'settings/#privacy'], 'CS+y': 'ai', 'CS+l': 'fill', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ['C+' + n, ['nth', n]])) };
module.exports = { paper, Win, Tab, displayUrl, INTERNAL, KEYS };
