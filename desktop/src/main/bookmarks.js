'use strict';
/** Bookmarks bar, import from other browsers, and bookmarklets (bookmarks that run a small script on the open page). */
const { Menu, nativeImage } = require('electron');
const WEB = /^(https?|file):/i, LET = /^javascript:/i;
const BAR = /^(bookmarks? bar|bookmarks? toolbar|favou?rites bar|personal toolbar folder|बुकमार्क बार|बुकमार्क पट्टी)$/i;
const live = p => p.bookmarks.data.items.filter(b => !b.del), kids = (p, id) => live(p).filter(b => (b.parent || null) === (id || null));
const un = s => String(s).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_m, n) => { try { return String.fromCodePoint(+n); } catch { return ''; } }).replace(/&#x([0-9a-f]+);/gi, (_m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ''; } }).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const attr = (tag, n) => new RegExp(`\\b${n}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)?.[1];
const pic = s => /^data:image\/(png|x-icon|vnd\.microsoft\.icon|jpeg|gif|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(s || '') && s.length < 24000 ? s : '';

/**
 * Reads the bookmarks file that Chrome, Edge, Brave, Firefox and Opera write. What was on their bar lands on ours, in the same order;
 * the rest goes into “Other bookmarks”. Importing the same file twice adds nothing twice.
 */
function importHtml(p, html, t = s => s) {
  const items = p.bookmarks.data.items, stack = [{ id: null, out: true }]; let last = null, n = 0, other = null;
  const hasBar = /PERSONAL_TOOLBAR_FOLDER\s*=\s*"true"/i.test(html) || [...html.matchAll(/<H3[^>]*>([\s\S]*?)<\/H3>/gi)].some(m => BAR.test(un(m[1]).trim()));
  const folder = (title, parent) => kids(p, parent).find(b => b.type === 'folder' && b.title === title) || p.addBookmark({ type: 'folder', title, url: '', parent }), home = at => at.out && hasBar ? (other ||= folder(t('Other bookmarks'), null)).id : at.id;
  const seen = new Set(live(p).filter(b => b.type === 'link').map(b => (b.parent || '') + ' ' + b.url));
  for (const m of html.matchAll(/<H3([^>]*)>([\s\S]*?)<\/H3>|<A\s([^>]*)>([\s\S]*?)<\/A>|<DL>|<\/DL>/gi)) {
    const at = stack.at(-1);
    if (m[2] !== undefined) { const title = un(m[2]).trim(), bar = /PERSONAL_TOOLBAR_FOLDER\s*=\s*"true"/i.test(m[1]) || (at.out && BAR.test(title)); last = bar ? { id: null, out: false } : { id: folder(title || t('Folder'), home(at)).id, out: false }; }
    else if (m[4] !== undefined) {
      const url = un(attr(m[3], 'HREF') || ''), icon = pic(attr(m[3], 'ICON')); if (!WEB.test(url) && !LET.test(url)) continue; const parent = home(at), k = (parent || '') + ' ' + url;
      if (seen.has(k)) { const b = items.find(b => !b.del && b.url === url && (b.parent || null) === parent); if (b && icon && !b.icon) { b.icon = icon; b.mod = Date.now(); } continue; }
      seen.add(k); p.addBookmark({ title: un(m[4]).trim(), url, parent, ...(icon ? { icon } : {}) }); n++;
    } else if (/^<DL>/i.test(m[0])) { stack.push(last || (stack.length === 1 ? stack[0] : { ...at })); last = null; } else if (stack.length > 1) stack.pop();
  }
  p.bookmarks.save(); return n;
}
/** Versions before 1.4 put an imported bar into a folder called “Bookmarks bar”. Its bookmarks belong on the bar itself. */
function liftOldBar(p) {
  const d = p.bookmarks.data; if (d.lifted) return; d.lifted = true; const f = kids(p, null).find(b => b.type === 'folder' && BAR.test(b.title.trim())); if (!f) return p.bookmarks.save();
  const c = kids(p, f.id); for (const b of c) { b.parent = null; b.mod = Date.now(); } d.items = [...c, ...d.items.filter(b => !c.includes(b))]; f.del = true; f.title = ''; f.mod = Date.now(); p.bookmarks.save();
}
const iconOf = (B, p, b) => b.icon || (WEB.test(b.url) ? B.cachedFavicon(p, b.url) : '');
const bar = (B, p) => kids(p, null).slice(0, 150).map(b => ({ id: b.id, type: b.type, title: b.title, url: b.url, let: LET.test(b.url), icon: iconOf(B, p, b) }));

/** Opens a bookmark. A bookmarklet runs on the page in front, and only because the person pressed it. */
async function open(w, b, o = {}) {
  if (LET.test(b.url)) {
    const tab = w.focusedTab, wc = tab?.wc; if (!wc || !/^https?:/.test(wc.getURL())) return w.toast('Open a website first, then press this button'); let code = b.url.replace(LET, ''); try { code = decodeURIComponent(code); } catch {}
    tab.gesture = Date.now(); try { await wc.mainFrame.executeJavaScript(code + '\n;0', true); } catch (e) { console.error('bookmarklet', e.message); w.toast('This bookmarklet does not work on this page'); } return;
  }
  if (!WEB.test(b.url)) return; if (o.newTab) w.newTab(b.url, { background: o.background }); else { w.focusedTab.wake(); w.focusedTab.load(b.url); }
}
const find = (p, id) => p.bookmarks.data.items.find(b => b.id === id && !b.del);
const small = s => { if (!s) return undefined; const i = nativeImage.createFromDataURL(s); return i.isEmpty() ? undefined : i.resize({ width: 16, height: 16 }); };
function template(B, w, list, depth = 0) {
  const p = w.profile, cut = s => (s.length > 60 ? s.slice(0, 58) + '…' : s).replace(/&/g, '&&');
  const out = list.slice(0, 200).map(b => b.type === 'folder' ? { label: '📁 ' + cut(b.title || w.t('Folder')), submenu: depth < 8 ? template(B, w, kids(p, b.id), depth + 1) : [] } : { label: cut(b.title || b.url), icon: small(iconOf(B, p, b)), click: (_i, _w, e) => open(w, b, { newTab: e?.ctrlKey || e?.metaKey }) });
  return out.length ? out : [{ label: w.t('Empty'), enabled: false }];
}
const pop = (w, tpl, r) => { const m = Menu.buildFromTemplate(tpl); if (process.env.NAREN_TEST) { w.lastMenu = m; return; } m.popup({ window: w.win, ...(r ? { x: Math.round(r.x), y: Math.round(r.y + r.height + 3) } : {}) }); };
/** A folder on the bar, or the bookmarks that did not fit (»). */
function menu(B, w, what, r) { const p = w.profile; pop(w, template(B, w, Array.isArray(what) ? what.map(id => find(p, id)).filter(Boolean) : kids(p, what)), r); }
function context(B, w, id) {
  const p = w.profile, b = id && find(p, id), t = s => w.t(s), links = b?.type === 'folder' ? kids(p, b.id).filter(x => WEB.test(x.url)) : [], edit = () => w.run('internal', 'bookmarks/' + (b ? '#edit=' + b.id : ''));
  pop(w, [...(b ? [b.type === 'folder' ? { label: `${t('Open all in new tabs')} (${links.length})`, enabled: links.length > 0 && links.length <= 30, click: () => links.forEach(x => w.newTab(x.url, { background: true })) } : { label: t('Open in new tab'), enabled: WEB.test(b.url), click: () => open(w, b, { newTab: true, background: true }) }, { type: 'separator' }, { label: t('Edit…'), click: edit }, { label: t('Remove'), click: () => { p.removeBookmark(b.id); B.pushAll(p); } }, { type: 'separator' }] : []), { label: t('Manage bookmarks'), click: () => w.run('internal', 'bookmarks/') }, { label: t('Bookmarks bar'), type: 'checkbox', checked: p.settings.bookmarksBar, click: () => w.run('toggleBookmarksBar') }]);
}
/** Dragging along the bar: `id` goes before `before`, or to the end. */
function move(B, p, id, before) { const l = p.bookmarks.data.items, i = l.findIndex(b => b.id === id && !b.del); if (i < 0 || id === before) return; const [b] = l.splice(i, 1); b.parent = null; b.mod = Date.now(); const j = before ? l.findIndex(x => x.id === before) : -1; j < 0 ? l.push(b) : l.splice(j, 0, b); p.bookmarks.save(); B.pushAll(p); }
/** A link dropped on the bar. */
function drop(B, p, url, title, before) { url = String(url).trim(); if ((!WEB.test(url) && !LET.test(url)) || url.length > 60000) return; const b = p.addBookmark({ title: String(title || '').trim().slice(0, 200) || (LET.test(url) ? 'Bookmarklet' : url), url }); before ? move(B, p, b.id, before) : B.pushAll(p); }
module.exports = { importHtml, liftOldBar, bar, open, menu, context, move, drop, find, LET, WEB };
