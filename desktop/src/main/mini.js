'use strict';
/**
 * Mini player: a small window that stays on top of everything and keeps the video of one tab playing.
 * The tab's own page moves into it, so nothing is loaded twice; src/preload/mini.js fills it with the video and draws the controls.
 */
const { BaseWindow, screen } = require('electron');
const CSS = `video[data-naren-mini]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;object-fit:contain!important;transform:none!important;filter:none!important;opacity:1!important;visibility:visible!important;display:block!important;background:#000!important;border-radius:0!important}video[data-naren-mini]::backdrop{background:#000!important}html{overflow:hidden!important}`;
/** The biggest video that is really playing in this frame. With `any`, a paused or silent one will do. */
const FIND = any => `(()=>{let b=0,r=null;for(const v of document.querySelectorAll('video')){const q=v.getBoundingClientRect(),a=q.width*q.height;if(a<${any ? 1 : 12000}||v.readyState<2||v.ended||(!${any}&&(v.paused||v.muted||!v.volume)))continue;if(a>b){b=a;r=[a,v.videoWidth||16,v.videoHeight||9]}}return r})()`;
const GAP = 3;

/** Looks through the page and the videos other sites place in it. */
async function find(tab, any) {
  let best = null; const top = tab.wc?.mainFrame; if (!top) return null;
  const all = await Promise.all(top.framesInSubtree.map(async f => { try { return [f, await Promise.race([f.executeJavaScript(FIND(!!any)), new Promise(r => setTimeout(r, 1500))])]; } catch { return [f, null]; } }));
  for (const [f, r] of all) if (Array.isArray(r) && r.every(Number.isFinite) && (!best || r[0] > best.area)) best = { frame: f, area: r[0], ratio: Math.min(2.4, Math.max(.45, r[1] / r[2])) };
  return best;
}

async function open(win, tab, any) {
  if (win.mini || win.opening || !tab?.wc) return false; win.opening = true;
  try {
    const hit = await find(tab, any); if (!hit || !tab.wc || win.win.isDestroyed()) return false;
    // A video inside another site's frame cannot fill the window from outside, so the system's own floating window takes it.
    if (hit.frame !== tab.wc.mainFrame) { await hit.frame.executeJavaScript(`(async()=>{const v=[...document.querySelectorAll('video')].filter(v=>v.readyState>1).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];v.disablePictureInPicture=false;await v.requestPictureInPicture()})()`, true); win.pipFrame = hit.frame; return true; }
    if (win.htmlFull === tab.id) await tab.wc.executeJavaScript('document.exitFullscreen().catch(()=>{})', true).catch(() => {});
    const area = screen.getDisplayMatching(win.win.getNormalBounds()).workArea, w = Math.round(Math.sqrt(480 * 270 * hit.ratio)), hgt = Math.round(w / hit.ratio), at = win.browser.miniAt;
    const keep = at && screen.getAllDisplays().some(d => at.x >= d.workArea.x - 20 && at.y >= d.workArea.y - 20 && at.x + 120 < d.workArea.x + d.workArea.width && at.y + 80 < d.workArea.y + d.workArea.height);
    const box = new BaseWindow({ width: w, height: hgt, x: keep ? at.x : area.x + area.width - w - 24, y: keep ? at.y : area.y + area.height - hgt - 24, minWidth: 200, minHeight: 130, frame: false, alwaysOnTop: true, skipTaskbar: true, resizable: true, maximizable: false, minimizable: false, fullscreenable: false, show: false, backgroundColor: '#000000', title: tab.title || 'NareN', icon: win.browser.asset('icons/icon.png') });
    box.setAlwaysOnTop(true, 'floating'); if (process.platform !== 'win32') box.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    const m = win.mini = { tab, box, ratio: hit.ratio }; const wc = tab.wc, view = tab.view; tab.mini = true;
    const fit = () => { if (box.isDestroyed() || tab.view !== view) return; const [a, b] = box.getContentSize(); view.setBounds({ x: GAP, y: GAP, width: Math.max(1, a - 2 * GAP), height: Math.max(1, b - 2 * GAP) }); };
    box.on('resize', fit); box.on('close', e => { if (!m.done) { e.preventDefault(); close(win, { pause: true }); } });
    m.gone = () => close(win); wc.on('did-navigate', m.gone); wc.on('destroyed', m.gone);
    m.css = await wc.insertCSS(CSS, { cssOrigin: 'user' }).catch(() => null); if (win.mini !== m || tab.view !== view) return false;
    const t = s => win.t(s); wc.mainFrame.send('web:mini', { next: /(^|\.)youtube\.(com|test)$/.test(new URL(wc.getURL()).hostname), text: { back: t('Back to tab'), close: t('Close'), play: t('Play'), pause: t('Pause'), rew: t('Back 10 seconds'), fwd: t('Forward 10 seconds'), next: t('Next video'), mute: t('Sound on or off'), vol: t('Volume'), seek: t('Position in the video'), live: t('Live'), size: t('Change size') } });
    win.win.contentView.removeChildView(view); box.contentView.addChildView(view); view.setBorderRadius(view.rad = 0); view.setVisible(view.seen = true); fit(); box.showInactive(); win.push(); return true;
  } catch (e) { console.error('mini', e.message); return false; } finally { win.opening = false; }
}

/** Puts the page back into its window. */
function close(win, { pause = false } = {}) {
  const f = win.pipFrame; if (f) { win.pipFrame = null; try { f.executeJavaScript('document.pictureInPictureElement&&document.exitPictureInPicture()').catch(() => {}); } catch {} }
  const m = win.mini; if (!m || m.done) return; m.done = true; win.mini = null; const { tab, box } = m, wc = tab.wc; tab.mini = false;
  if (!box.isDestroyed()) { const b = box.getBounds(); win.browser.miniAt = m.moved ? { x: b.x, y: b.y } : win.browser.miniAt; if (tab.view) box.contentView.removeChildView(tab.view); }
  if (wc) {
    wc.off('did-navigate', m.gone); wc.off('destroyed', m.gone); try { wc.mainFrame.send('web:mini', null, pause); } catch {} if (m.css) wc.removeInsertedCSS(m.css).catch(() => {});
    if (!win.win.isDestroyed()) { win.win.contentView.addChildView(tab.view); win.raiseOverlay(); win.layout(); }
  }
  if (!box.isDestroyed()) box.destroy(); if (!win.win.isDestroyed()) win.push();
}

/** Requests from the controls. The caller has checked that they come from the page inside the mini player. */
function act(win, what) {
  const m = win.mini; if (!m || m.box.isDestroyed()) return; const c = screen.getCursorScreenPoint();
  if (what === 'close') close(win, { pause: true });
  else if (what === 'back') { const { tab } = m; close(win); if (win.win.isMinimized()) win.win.restore(); win.win.show(); win.win.focus(); win.activate(tab.id); }
  else if (what === 'next') m.tab.wc?.executeJavaScript('document.getElementById("movie_player")?.nextVideo?.()', true).catch(() => {});
  else if (what === 'grab') m.grab = { c, b: m.box.getBounds() };
  else if (what === 'move' && m.grab) { m.moved = true; m.box.setBounds({ ...m.grab.b, x: m.grab.b.x + c.x - m.grab.c.x, y: m.grab.b.y + c.y - m.grab.c.y }); }
  else if (what === 'size' && m.grab) { const w = Math.min(1100, Math.max(m.ratio < 1 ? 200 : 260, m.grab.b.width + c.x - m.grab.c.x)); m.box.setBounds({ ...m.grab.b, width: w, height: Math.round(w / m.ratio) }); }
}
module.exports = { open, close, act };
