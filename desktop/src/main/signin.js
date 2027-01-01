'use strict';
/**
 * Google's sign-in pages. NareN changes nothing on them: no blocking, no altered headers, no disguise.
 * If Google still refuses, the person is offered another browser on this computer for that page.
 */
const { shell, clipboard } = require('electron');
const HANDS_OFF = ['https://accounts.google.com/*', 'https://accounts.youtube.com/*'];
const is = u => { try { const h = new URL(u); return h.protocol === 'https:' && (h.hostname === 'accounts.google.com' || h.hostname === 'accounts.youtube.com'); } catch { return false; } };
const refused = u => is(u) && /\/rejected(\/|$)/.test(new URL(u).pathname);
/** Where the person was going, as long as it is a Google page. */
const goal = u => { try { const c = new URL(new URL(u).searchParams.get('continue')); if (c.protocol === 'https:' && /(^|\.)(google|youtube)\.com$/.test(c.hostname) && !is(c.href)) return c.href; } catch {} return 'https://mail.google.com/'; };
async function offer(tab, u) {
  const win = tab.win, to = goal(u), v = await win.bar({ tab: tab.id, key: 'google-refused', icon: 'globe', text: win.t('Google did not allow signing in from this browser.'), buttons: [['open', 'Open in another browser']] }); if (v !== 'open') return;
  // As the default browser, NareN would only be handed the page again.
  if (!require('./default-browser').is()) return shell.openExternal(to); if (process.platform === 'win32') return shell.openExternal('microsoft-edge:' + to); clipboard.writeText(to); win.toast('Address copied. Paste it in another browser.');
}
module.exports = { HANDS_OFF, is, refused, goal, offer };
