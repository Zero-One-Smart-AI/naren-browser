'use strict';
/**
 * Chrome extensions: Chrome Web Store, toolbar buttons, pop-ups and menus.
 * Set up only for a profile that has an extension or opens the store, because it adds a script to every page.
 */
const { dialog, nativeImage } = require('electron');
const fs = require('fs'), path = require('path');
const { ElectronChromeExtensions } = require('electron-chrome-extensions');
const store = require('electron-chrome-web-store');
const STORE = 'https://chromewebstore.google.com/';
const isStore = u => { try { const h = new URL(u).hostname; return h === 'chromewebstore.google.com' || h === 'chrome.google.com'; } catch { return false; } };
/** Parts of Chrome that Electron does not offer to extensions. */
const MISSING = { declarativeNetRequest: 'blocking requests', declarativeNetRequestWithHostAccess: 'blocking requests', webRequest: 'watching requests', webRequestBlocking: 'blocking requests', sidePanel: 'side panel', tabCapture: 'recording a tab', desktopCapture: 'recording the screen', identity: 'signing in with Google', proxy: 'proxy and VPN', debugger: 'debugger', userScripts: 'user scripts', downloads: 'downloads', bookmarks: 'bookmarks', history: 'history', tabGroups: 'tab groups', tts: 'reading aloud', omnibox: 'address bar' };
const needs = m => [...new Set((m.permissions || []).map(x => Object.hasOwn(MISSING, x) && MISSING[x]).filter(Boolean))];
const dirOf = p => path.join(p.dir, 'Extensions');
const has = p => { try { return (p.settings.extensions || []).length > 0 || fs.readdirSync(dirOf(p)).length > 0; } catch { return false; } };

/** What the extension may do, in plain words. */
function rights(t, m) {
  const hosts = [...(m.host_permissions || []), ...(m.permissions || []).filter(x => typeof x === 'string' && /:\/\/|<all_urls>/.test(x)), ...(m.content_scripts || []).flatMap(c => c.matches || [])], all = hosts.some(x => /^(<all_urls>|(\*|https?):\/\/\*\/)/.test(x)), p = new Set(m.permissions || []), out = [];
  if (all) out.push(t('Read and change everything on all websites')); else if (hosts.length) out.push(t('Read and change these websites:') + ' ' + [...new Set(hosts.map(x => x.replace(/^[^:]*:\/\/|\/.*$/g, '')))].slice(0, 6).join(', '));
  for (const [k, l] of [['tabs', 'See which pages are open'], ['cookies', 'Read and change cookies'], ['clipboardRead', 'Read the clipboard'], ['nativeMessaging', 'Talk to programs on this computer'], ['geolocation', 'Know your location']]) if (p.has(k)) out.push(t(l)); return out;
}
/** A name such as __MSG_appName__ is looked up in the extension's own language file. */
function nameOf(m, dir) { const k = /^__MSG_(.+)__$/.exec(m.name || ''); if (!k) return m.name || 'Extension'; try { const l = JSON.parse(fs.readFileSync(path.join(dir, '_locales', m.default_locale || 'en', 'messages.json'), 'utf8').replace(/^\uFEFF/, '')); return Object.entries(l).find(([n]) => n.toLowerCase() === k[1].toLowerCase())[1].message; } catch { return m.name; } }
async function ask(B, p, win, name, m, icon) {
  if (process.env.NAREN_TEST && B.extAnswer !== undefined) { B.extAsked = { name, rights: rights(s => s, m), missing: needs(m) }; return B.extAnswer; }
  const t = s => B.t(s, p), r = rights(t, m), miss = needs(m).map(t); const x = await dialog.showMessageBox(win?.win, { type: 'question', icon: icon && !icon.isEmpty() ? icon : undefined, buttons: [t('Add extension'), t('Cancel')], defaultId: 1, cancelId: 1, noLink: true, title: 'NareN', message: `${t('Add this extension?')} “${name}”`, detail: [r.length ? t('It will be able to:') + '\n• ' + r.join('\n• ') : t('It asks for no special permissions.'), miss.length ? t('These parts do not work in NareN:') + ' ' + miss.join(', ') : ''].filter(Boolean).join('\n\n') });
  return x.response === 0;
}

/** What chrome.runtime.onInstalled should say: once after adding, once after an update. */
function fresh(p, id) { const e = p.session.extensions.getExtension(id), seen = p.settingsFile.data.extensionSeen ||= {}, was = seen[id]; if (!e || was === e.version) return null; seen[id] = e.version; p.settingsFile.save(); return was ? { reason: 'update', previousVersion: was } : { reason: 'install' }; }
/** Turns extension support on for a profile. Safe to call again. */
function ensure(B, p) {
  if (p.extReady) return p.extReady; if (B.policy.disableExtensions || p.ephemeral) return Promise.resolve(false);
  const winOf = w => B.windows.find(x => x.win === w), tabOf = wc => B.tabsByWc.get(wc.id);
  const x = p.ext = new ElectronChromeExtensions({ session: p.session,
    createTab: async d => { const w = B.windows.find(w => w.profile === p && w.win.id === d.windowId) || B.winFor(null, p) || B.openWindow(p), u = d.url && /^(https?|chrome-extension):/.test(d.url) ? d.url : 'naren://newtab/'; const t = w.newTab(u, { background: d.active === false }); return [t.wc, w.win]; },
    selectTab: (wc, bw) => { const w = winOf(bw), t = tabOf(wc); if (w && t && w.activeId !== t.id && w.tabs.includes(t)) w.activate(t.id); },
    removeTab: wc => { const t = tabOf(wc); if (t && t.wc && t.win.tabs.includes(t)) t.win.closeTab(t.id); },
    createWindow: async d => { const u = [].concat(d.url || []).filter(u => /^(https?|chrome-extension):/.test(u)); return B.openWindow(p, u).win; }, removeWindow: bw => { if (!bw.isDestroyed()) bw.close(); },
    assignTabDetails: (d, wc) => { const t = tabOf(wc); if (t) { d.pinned = t.pinned; d.discarded = false; } },
    requestPermissions: async (e, r) => ask(B, p, B.winFor(null, p), e.name, { permissions: r.permissions, host_permissions: r.origins }) });
  x.on('browser-action-popup-created', v => v.browserWindow?.webContents.setWindowOpenHandler(d => { if (/^(https?|chrome-extension):/.test(d.url)) B.winFor(null, p)?.newTab(d.url); return { action: 'deny' }; }));
  x.api.browserAction.observers.add({ isDestroyed: () => false, send: () => B.pushAll(p) });
  for (const w of B.windows) if (w.profile === p) for (const t of w.tabs) if (t.wc) track(t);
  p.session.registerPreloadScript({ id: 'naren-worker', type: 'service-worker', filePath: B.preload('worker.js') });
  p.session.serviceWorkers.on('running-status-changed', ({ versionId, runningStatus }) => { if (runningStatus !== 'starting') return; const w = p.session.serviceWorkers.getWorkerFromVersionID(versionId); if (w && !w.isDestroyed() && w.scope.startsWith('chrome-extension://')) try { w.ipc.handle('naren-installed', () => fresh(p, new URL(w.scope).hostname)); } catch {} });
  return p.extReady = store.installChromeWebStore({ session: p.session, extensionsPath: dirOf(p), minimumManifestVersion: 2, autoUpdate: !process.env.NAREN_TEST, beforeInstall: async d => ({ action: await ask(B, p, tabOf(d.frame?.top ? require('electron').webContents.fromFrame(d.frame) : {})?.win || B.winFor(null, p), d.localizedName, d.manifest, d.icon) ? 'allow' : 'deny' }) })
    .then(async () => { for (const e of p.settings.extensions || []) try { await p.session.extensions.loadExtension(e.path); } catch (y) { console.error('extension', e.path, y.message); } B.pushAll(p); return true; });
}
function track(t) { const x = t.win.profile.ext; if (x && t.wc) { x.addTab(t.wc, t.win.win); if (t.win.activeId === t.id) x.selectTab(t.wc); } }
function select(t) { const x = t.win.profile.ext; if (x && t.wc) x.selectTab(t.wc); }

/** Adds an extension from its page address or its 32-letter number. */
async function add(B, p, win, text) {
  const id = /(?:^|\/)([a-p]{32})(?:$|[/?#])/.exec(String(text).trim())?.[1]; if (!id) throw new Error('Paste the address of a Chrome Web Store page'); if (!await ensure(B, p)) throw new Error('Extensions are not available here');
  if (p.session.extensions.getExtension(id)) throw new Error('This extension is already added'); const dir = await store.downloadExtension(id, dirOf(p)).catch(e => { console.error('extension', e.message); throw new Error('The extension could not be downloaded'); }), m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), ic = Object.entries(m.icons || {}).sort((a, b) => b[0] - a[0])[0];
  if (!await ask(B, p, win, nameOf(m, dir), m, ic && nativeImage.createFromPath(path.join(dir, ic[1])))) { fs.rmSync(path.dirname(dir), { recursive: true, force: true }); return false; }
  await p.session.extensions.loadExtension(dir); return true;
}
async function addFolder(B, p, win, dir) {
  let m; try { m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); } catch { throw new Error('This folder is not an extension: manifest.json is missing'); }
  if (!await ensure(B, p)) throw new Error('Extensions are not available here'); if (!await ask(B, p, win, nameOf(m, dir), m)) return false;
  const e = await p.session.extensions.loadExtension(dir); p.settingsFile.data.extensions = [...(p.settings.extensions || []).filter(x => x.path !== e.path), { path: e.path, name: e.name }]; p.settingsFile.save(); return true;
}
async function remove(B, p, id) {
  const e = p.session.extensions.getExtension(id); if (!e) return; delete (p.settingsFile.data.extensionSeen || {})[id]; p.settingsFile.save(); const own = path.resolve(e.path).startsWith(dirOf(p) + path.sep);
  if (own) await store.uninstallExtension(id, { session: p.session, extensionsPath: dirOf(p) }); else { p.session.extensions.removeExtension(id); p.settingsFile.data.extensions = (p.settings.extensions || []).filter(x => x.path !== e.path); p.settingsFile.save(); } B.pushAll(p);
}
const list = p => p.session.extensions.getAllExtensions().map(e => ({ id: e.id, name: e.name, version: e.version, path: e.path, perms: e.manifest.permissions || [], missing: needs(e.manifest), options: !!(e.manifest.options_page || e.manifest.options_ui?.page) }));
/** Buttons for the toolbar of one window. */
function buttons(win) {
  const p = win.profile, x = p.ext; if (!x) return []; const wc = win.focusedTab?.wc?.id; const live = new Set(p.session.extensions.getAllExtensions().map(e => e.id));
  return x.api.browserAction.getState().actions.filter(a => live.has(a.id)).map(a => { const o = { ...a, ...(a.tabs[wc] || {}) }, e = p.session.extensions.getExtension(a.id); return { id: a.id, title: o.title || e.name, text: String(o.text || '').slice(0, 5), color: Array.isArray(o.color) ? `rgba(${o.color.slice(0, 3).map(Number)},${(o.color[3] ?? 255) / 255})` : typeof o.color === 'string' && /^[#\w(),. ]+$/.test(o.color) ? o.color : '', k: `${a.id}/${o.iconModified || 0}/${a.tabs[wc]?.iconModified ? wc : ''}` }; });
}
async function icon(p, id, wc) { const e = p.session.extensions.getExtension(id); if (!p.ext || !e) return ''; const r = await p.ext.api.browserAction.handleCRXRequest({ url: `crx://extension-icon/${id}/32/2${wc ? '?tabId=' + wc : ''}` }); if (r.status === 200) return 'data:image/png;base64,' + Buffer.from(await r.arrayBuffer()).toString('base64'); const ic = Object.entries(e.manifest.icons || {}).sort((a, b) => Math.abs(a[0] - 32) - Math.abs(b[0] - 32))[0]; const im = ic && nativeImage.createFromPath(path.join(e.path, ic[1])); return im && !im.isEmpty() ? im.resize({ width: 32 }).toDataURL() : ''; }
function click(win, id, r, menu) { const x = win.profile.ext, wc = win.focusedTab?.wc; if (!x || !wc) return; const anchorRect = Object.fromEntries(['x', 'y', 'width', 'height'].map(k => [k, Math.round(+r?.[k] || 0)])); menu ? x.api.browserAction.activateContextMenu({ extensionId: id, anchorRect }) : x.api.browserAction.activateClick({ eventType: 'click', extensionId: id, tabId: wc.id, anchorRect }); }
module.exports = { STORE, isStore, ensure, has, track, select, add, addFolder, remove, list, buttons, icon, click };
