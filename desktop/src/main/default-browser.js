'use strict';
/** Whether links from other programs open in NareN, and how to make it so. Windows lets only the person choose, in its own Settings. */
const { app, shell } = require('electron');
const DAY = 864e5;
/** Asks the system who opens https links. isDefaultProtocolClient alone is wrong on Windows, where it only sees our own entry. */
function is() { if (process.platform === 'win32' || process.platform === 'darwin') { const n = app.getApplicationNameForProtocol('https://'); if (n) return /naren/i.test(n); } return app.isDefaultProtocolClient('https'); }
async function make(win) {
  app.setAsDefaultProtocolClient('http'); app.setAsDefaultProtocolClient('https'); if (process.platform !== 'win32') return is();
  await shell.openExternal('ms-settings:defaultapps?registeredAppUser=' + encodeURIComponent('NareN Web Browser')).catch(() => shell.openExternal('ms-settings:defaultapps'));
  // When the person comes back from Settings, say how it went.
  if (win) { win.toast('In Windows Settings, press “Set default” beside NareN Web Browser'); const back = () => { if (is()) { win.toast('NareN is your default browser'); win.win.off('focus', back); } }; win.win.on('focus', back); setTimeout(() => { if (!win.win.isDestroyed()) win.win.off('focus', back); }, 10 * 60000); }
  return is();
}
/** Asks when NareN opens: at first start, then at most every 7 days, three times in all, and never again after “Don't ask”. */
async function offer(B, win) {
  const g = B.global.data, a = g.askDefault ||= { n: 0, at: 0, never: false }; if (a.never || a.n >= 3 || Date.now() - a.at < 7 * DAY || win.appMode || win.profile.ephemeral || is()) return;
  a.n++; a.at = Date.now(); B.global.save();
  const v = await win.bar({ key: 'default', icon: 'globe', text: win.t('Make NareN your default browser? Links from mail, WhatsApp and other programs will open here.'), buttons: [['yes', 'Make default'], ['later', 'Not now'], ['never', 'Don’t ask again']] });
  if (v === 'never') { a.never = true; B.global.save(); } if (v === 'yes' && await make(win)) win.toast('NareN is your default browser');
}
module.exports = { is, make, offer };
