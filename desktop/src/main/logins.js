'use strict';
/**
 * Stay signed in until you sign out. Many websites mark their sign-in "until the browser closes", so it was gone after every restart.
 * Those marks are kept per profile, encrypted with this computer's own key store, and put back before the first website loads.
 * Never for private or guest windows, for sites you asked to forget, or when everything is cleared on exit. Without a key store nothing is written.
 */
const path = require('path'), fs = require('fs');
const { getDomain } = require('tldts');
const { Secrets } = require('./vault');
const wanted = p => !p.ephemeral && p.settings.staySignedIn && !p.settings.clearOnExit && !p.settings.forgetAll;
const bare = c => c.domain.replace(/^\./, '');
async function save(p) {
  if (!p.logins || !fs.existsSync(p.dir)) return; if (!wanted(p)) return p.logins.set('c', '');
  const forget = Object.keys(p.settings.forgetSites), l = (await p.session.cookies.get({ session: true })).filter(c => !forget.length || !forget.some(f => f === bare(c) || f === getDomain(bare(c)))).slice(-4000)
    .map(({ name, value, domain, path, secure, httpOnly, sameSite, hostOnly }) => ({ name, value, domain, path, secure, httpOnly, sameSite, hostOnly }));
  p.logins.set('c', l.length ? JSON.stringify(l) : '');
}
async function restore(p) {
  let l = []; try { l = wanted(p) ? JSON.parse(p.logins.get('c') || '[]') : []; } catch {}
  await Promise.allSettled(l.map(({ hostOnly, domain, ...c }) => p.session.cookies.set({ ...c, url: `http${c.secure ? 's' : ''}://${domain.replace(/^\./, '')}${c.path || '/'}`, ...(hostOnly ? {} : { domain }) })));
}
module.exports = {
  start(p) {
    if (p.ephemeral) return; p.logins = new Secrets(path.join(p.dir, 'signed-in.json'), false); let timer = null;
    p.ready = Promise.race([restore(p), new Promise(r => setTimeout(r, 3000))]).finally(() => { p.ready = null; });
    p.session.cookies.on('changed', (_e, c) => { if (!c.session || timer) return; timer = setTimeout(() => { timer = null; save(p).catch(e => console.error('logins', e.message)); }, 1500); });
  },
  async finish(p) { await save(p); await p.session.cookies.flushStore(); },
  forget(p) { p.logins?.set('c', ''); }, save,
};
