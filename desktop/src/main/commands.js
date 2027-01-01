'use strict';
const mini = require('./mini');
const { app, dialog, clipboard, ClipboardItem, nativeImage, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { displayUrl, INTERNAL } = require('./window');
const { safeName, unique } = require('./downloads');
let READER = null;
const ZOOMS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];
module.exports = B => {
  const web = w => /^https?:/.test(w.focusedTab?.url || '');
  const saveTo = (w, name, buf) => { const dir = B.downloadDir(w.profile); fs.mkdirSync(dir, { recursive: true }); const f = unique(dir, safeName(name)); fs.writeFileSync(f, buf); return f; };
  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const zoom = (w, z) => { const t = w.focusedTab, wc = t?.wc; if (!wc) return; const p = w.profile; t.zoom = z; wc.setZoomFactor(z / 100); if (t.dom != null) { if (z === p.settings.defaultZoom) delete p.zoom.data[t.dom || '']; else p.zoom.data[t.dom || ''] = z; p.zoom.save(); } w.push(); };
  const C = {
    newTab: w => w.newTab(), newWindow: w => w.profile.kind === 'private' ? B.openPrivate() : w.profile.kind === 'guest' ? B.openGuest() : B.openWindow(w.profile), newPrivate: () => B.openPrivate(), closeTab: (w, id) => w.closeTab(id || w.focusedTab.id), reopen: w => w.reopen(),
    omnibox: w => w.focusOmnibox(), reload: w => { const t = w.focusedTab; if (!t.wc) return t.wake(); if (/^naren:\/\/blocked/.test(t.url)) return t.load(displayUrl(t.url)); t.wc.reload(); }, hardReload: w => w.focusedTab.wc?.reloadIgnoringCache(), stop: w => w.focusedTab.wc?.stop(),
    back: w => { const n = w.focusedTab?.wc?.navigationHistory; if (n?.canGoBack()) n.goBack(); }, forward: w => { const n = w.focusedTab?.wc?.navigationHistory; if (n?.canGoForward()) n.goForward(); },
    home: w => w.focusedTab.load(B.resolve(w.profile, w.profile.settings.homepage) || 'naren://newtab/'),
    find: w => { w.win.webContents.focus(); w.ui('find-open'); }, cycle: (w, d) => { const l = w.tabs, i = l.indexOf(w.active); w.activate(l[(i + d + l.length) % l.length].id); }, nth: (w, n) => { const t = n === 9 ? w.tabs.at(-1) : w.tabs[n - 1]; if (t) w.activate(t.id); },
    zoomIn: w => zoom(w, ZOOMS.find(z => z > (w.focusedTab.zoom || 100)) || 500), zoomOut: w => zoom(w, [...ZOOMS].reverse().find(z => z < (w.focusedTab.zoom || 100)) || 25), zoomReset: w => zoom(w, w.profile.settings.defaultZoom),
    print: w => w.focusedTab.wc?.print({}, () => {}), palette: w => w.palette(), split: w => w.toggleSplit(),
    /** Internal page: reuse the current tab when it is empty, or an open copy. */
    internal: (w, page) => { const url = 'naren://' + page, base = url.split('#')[0], open = w.tabs.find(t => t.url.split('#')[0] === base); if (open) { w.activate(open.id); if (url.includes('#')) open.load(url); return open; } if (w.focusedTab?.url === 'naren://newtab/') { w.focusedTab.load(url); return w.focusedTab; } return w.newTab(url); },
    bookmark: w => { const t = w.focusedTab, u = displayUrl(t.url); if (!/^(https?|file):/.test(u)) return; const it = w.profile.bookmarks.data.items.find(b => !b.del && b.type === 'link' && b.url === u); if (it) { w.profile.removeBookmark(it.id); w.toast('Bookmark removed'); } else { w.profile.addBookmark({ title: t.title || u, url: u }); w.toast('Bookmark added'); } B.pushAll(w.profile); },
    toggleBookmarksBar: w => { w.profile.set('bookmarksBar', !w.profile.settings.bookmarksBar); B.pushAll(w.profile); }, readLater: w => { if (web(w)) w.profile.addReading(w.focusedTab.url, w.focusedTab.title); },
    fullscreen: w => w.win.setFullScreen(!w.win.isFullScreen()), present: w => { w.presenting = !w.presenting; w.win.setFullScreen(w.presenting); w.layout(); w.push(); if (!w.presenting) w.settle(); if (w.presenting) w.active.wc?.focus(); },
    devtools: w => { const wc = w.focusedTab?.wc; if (!wc) return; wc.isDevToolsOpened() ? wc.closeDevTools() : wc.openDevTools({ mode: 'detach' }); }, source: w => { if (web(w)) w.newTab('view-source:' + w.focusedTab.url, { after: w.focusedTab }); },
    openFile: async w => { const r = await dialog.showOpenDialog(w.win, { filters: [{ name: 'Web, PDF, image', extensions: ['html', 'htm', 'pdf', 'svg', 'txt', 'png', 'jpg', 'jpeg', 'webp', 'mp4', 'mp3', 'json'] }] }); if (!r.canceled) w.newTab(require('url').pathToFileURL(r.filePaths[0]).href); },
    savePage: async w => { const t = w.focusedTab; if (!t.wc || INTERNAL.test(t.url)) return; const r = await dialog.showSaveDialog(w.win, { defaultPath: path.join(B.downloadDir(w.profile), safeName((t.title || 'page') + '.html')), filters: [{ name: 'Web page, complete', extensions: ['html'] }, { name: 'Single file', extensions: ['mhtml'] }] }); if (r.canceled) return; await t.wc.savePage(r.filePath, /\.mhtml$/i.test(r.filePath) ? 'MHTML' : 'HTMLComplete'); w.toast('Page saved'); },
    savePdf: async w => { const t = w.focusedTab; if (!t.wc) return; const f = saveTo(w, (t.title || 'page') + '.pdf', await t.wc.printToPDF({ printBackground: true, pageSize: 'A4' })); w.bar({ ttl: 9000, key: 'saved', icon: 'check', text: B.t('Saved', w.profile) + ': ' + path.basename(f), buttons: [['show', 'Show in folder']] }).then(v => v && shell.showItemInFolder(f)); return f; },
    shot: async w => { const t = w.focusedTab; if (!t.wc) return; return done(w, await t.wc.capturePage(), t); },
    shotFull: async w => {
      const wc = w.focusedTab?.wc; if (!wc) return; const own = !wc.debugger.isAttached();
      try { if (own) wc.debugger.attach('1.3'); const m = await wc.debugger.sendCommand('Page.getLayoutMetrics'), s = m.cssContentSize; const height = Math.min(s.height, 16000);
        const r = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: s.width, height, scale: 1 } }); return done(w, nativeImage.createFromBuffer(Buffer.from(r.data, 'base64')), w.focusedTab, Buffer.from(r.data, 'base64'), s.height > height);
      } catch (e) { w.toast('Could not capture this page'); console.error('screenshot', e.message); } finally { if (own && wc.debugger.isAttached()) wc.debugger.detach(); }
    },
    reader: async w => {
      const t = w.focusedTab; if (/^naren:\/\/reader/.test(t.url)) return C.back(w); if (!web(w) || !t.wc) return;
      READER ||= fs.readFileSync(path.join(B.asset('..'), 'lib', 'Readability.js'), 'utf8');
      const a = await t.wc.executeJavaScriptInIsolatedWorld(732, [{ code: `(()=>{${READER};const a=new Readability(document.cloneNode(true)).parse();return a&&{title:a.title,byline:a.byline,site:a.siteName,lang:a.lang||document.documentElement.lang,html:a.content,length:a.length}})()` }]).catch(() => null);
      if (!a || a.length < 200) return w.toast('No article found on this page'); t.article = { ...a, url: t.url }; t.load('naren://reader/?u=' + encodeURIComponent(t.url));
    },
    pageText: async (w, t = w.focusedTab) => { const wc = t?.wc; if (!wc) return ''; if (/\.pdf($|[?#])/i.test(t.url) || t.pdfText) return t.pdfText || ''; return (await wc.executeJavaScriptInIsolatedWorld(732, [{ code: '(document.querySelector("article,main,[role=main]")?.innerText?.length>400?document.querySelector("article,main,[role=main]"):document.body).innerText.replace(/\\n{3,}/g,"\\n\\n").slice(0,60000)' }]).catch(() => '')) || ''; },
    translate: async w => { if (!web(w)) return; const u = w.focusedTab.url, to = w.profile.settings.language === 'en' ? 'hi' : 'en'; const v = await w.bar({ key: 'tr', icon: 'translate', text: B.t('Google Translate will receive the address of this page.', w.profile), buttons: [['no', 'Cancel'], ['hi', 'To Hindi'], ['en', 'To English']] }); if (v === 'hi' || v === 'en') w.newTab(`https://translate.google.com/translate?sl=auto&tl=${v}&u=${encodeURIComponent(u)}`, { after: w.focusedTab }); return to; },
    qr: w => C.internal(w, 'qr/' + (web(w) ? '#' + encodeURIComponent(w.focusedTab.url) : '')), pdf: w => { const u = displayUrl(w.focusedTab?.url || ''); if (/^(https?|file):.*\.pdf($|[?#])/i.test(u)) w.focusedTab.load('naren://pdf/?u=' + encodeURIComponent(u)); else C.internal(w, 'pdf/'); },
    pip: async w => { if (w.mini || w.pipFrame) return mini.close(w); if (!await mini.open(w, w.focusedTab, true)) w.toast('No playing video found'); },
    installApp: async w => {
      if (!web(w)) return; const t = w.focusedTab, u = new URL(t.url); const man = await t.wc.executeJavaScriptInIsolatedWorld(732, [{ code: 'document.querySelector("link[rel=manifest]")?.href' }]).catch(() => null); let name = t.title || u.hostname, start = u.origin + '/';
      if (man) try { const m = await (await w.profile.session.fetch(man)).json(); name = m.short_name || m.name || name; const s = new URL(m.start_url || '/', man); if (s.origin === u.origin) start = s.href; } catch {}
      name = safeName(name).slice(0, 60); const args = `--app=${start}`, exe = process.env.APPIMAGE || process.execPath; let ok = false; const desk = app.getPath('desktop');
      if (process.platform === 'win32') ok = shell.writeShortcutLink(path.join(desk, name + '.lnk'), { target: exe, args, description: name, icon: exe, iconIndex: 0 });
      else if (process.platform === 'linux') { const f = path.join(app.getPath('home'), '.local/share/applications', `naren-app-${u.hostname}.desktop`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `[Desktop Entry]\nType=Application\nName=${name.replace(/[\n\r]/g, ' ')}\nExec="${exe}" "${args.replace(/["$`\\]/g, '')}"\nIcon=naren-web-browser\nCategories=Network;\n`, { mode: 0o755 }); ok = true; }
      B.openWindow(w.profile, [start], { app: true }); w.toast(ok ? 'App installed. Find it on your desktop or app menu.' : 'Opened as an app window'); return ok;
    },
    fill: async w => {
      const t = w.focusedTab; if (!web(w) || !t.wc) return; const p = w.profile; if (p.vault.f.data.mode === 'master' && !p.vault.key) { const m = await w.ask({ kind: 'password', title: B.t('Master password', p) }); if (m === null) return; if (!p.vault.unlock(m)) return w.toast('Wrong master password'); }
      const origin = new URL(t.url).origin, l = p.vault.forOrigin(origin); if (!l.length) return w.toast('No saved password for this site'); let c = l[0]; if (l.length > 1) { const id = await w.ask({ kind: 'choose', title: B.t('Choose an account', p), options: l.map(x => ({ id: x.id, name: x.user || '—' })) }); c = l.find(x => x.id === id); if (!c) return; }
      if (new URL(t.wc.getURL()).origin !== origin) return; await p.vault.confirmUser(B.t('fill your password', p)).catch(() => { throw new Error('cancelled'); });
      const ok = await t.wc.executeJavaScriptInIsolatedWorld(732, [{ code: `(()=>{const set=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);for(const n of['input','change'])e.dispatchEvent(new Event(n,{bubbles:true}))};const vis=e=>e.offsetParent!==null;const p=[...document.querySelectorAll('input[type=password]')].find(vis);const all=[...(p?.form||document).querySelectorAll('input')].filter(e=>vis(e)&&/^(text|email|tel|)$/.test(e.type));const u=p?all.filter(e=>e.compareDocumentPosition(p)&4).pop():all.find(e=>/user|mail|login|id/i.test(e.name+e.id+e.autocomplete));if(u)set(u,${JSON.stringify(c.user)});if(p)set(p,${JSON.stringify(c.pass)});return!!(u||p)})()` }]); w.toast(ok ? 'Filled' : 'No sign-in form found'); return ok;
    },
    ai: w => w.ui('panel', 'ai'), panel: (w, n) => w.ui('panel', n), quit: () => app.quit(), menu: (w, start) => w.mainMenu(start), tabMenu: (w, id) => w.tabMenu(id),
  };
  async function done(w, img, t, buf, cut) { const f = saveTo(w, `NareN ${safeName(t.title || 'page').slice(0, 60)} ${stamp()}.png`, buf || img.toPNG()); const png = buf || img.toPNG(); const copied = await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]).then(() => true, e => { console.error('clipboard', e.message); return false; }); w.bar({ ttl: 9000, key: 'shot', icon: 'camera', text: B.t(cut ? 'Page was very long: the first 16,000 pixels were saved' : copied ? 'Screenshot saved and copied' : 'Screenshot saved', w.profile), buttons: [['show', 'Show in folder']] }).then(v => v && shell.showItemInFolder(f)); return f; }
  B.scanQr = async (w, t) => { const img = await t.wc.capturePage(); B.qrImage = img.toDataURL(); C.internal(w, 'qr/').wc?.send('qr-scan'); };
  return C;
};
