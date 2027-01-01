// Starts the real browser, drives it through its own interface, against local websites only.
const { _electron } = require('playwright-core'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const R = path.join(__dirname, '..');
exports.sleep = ms => new Promise(r => setTimeout(r, ms));
exports.until = async (f, what, ms = 12000) => { const t = Date.now(); let last; while (Date.now() - t < ms) { try { last = await f(); if (last) return last; } catch (e) { last = e.message; } await exports.sleep(80); } throw new Error('timed out: ' + what + ' (last: ' + JSON.stringify(last)?.slice(0, 200) + ')'); };
exports.launch = async ({ data = fs.mkdtempSync(path.join(os.tmpdir(), 'naren-')), args = [], env = {}, exe } = {}) => {
  const app = await _electron.launch({ executablePath: exe || path.join(R, 'node_modules/electron/dist/electron'), args: [...(exe ? [] : [path.join(R, 'app')]), '--proxy-server=direct://', '--host-resolver-rules=MAP *.test 127.0.0.1, MAP * 127.0.0.1:1, EXCLUDE localhost, EXCLUDE 127.0.0.1', ...args], env: { ...process.env, NODE_OPTIONS: '', NAREN_TEST: '1', NAREN_DATA: data, NAREN_T0: String(Date.now()), ...env }, timeout: 40000, chromiumSandbox: true });
  const log = []; app.process().stderr.on('data', d => log.push(String(d))); app.process().stdout.on('data', d => log.push(String(d)));
  const main = (f, a) => app.evaluate(f, a); const ui = await exports.until(() => app.windows().find(w => w.url().startsWith('naren://chrome/') && !w.url().includes('overlay')), 'main window'); await ui.waitForSelector('.tab');
  const state = () => main(() => browser.focused.state()); const page = async u => { const w = await exports.until(() => app.windows().findLast(w => w.url().includes(u)), 'page ' + u); if (w.url().startsWith('naren://') && !w.url().includes('chrome/')) await w.waitForSelector('main > *', { state: 'attached' }).catch(() => {}); return w; };
  const go = async (u, wait) => { await ui.evaluate(u => window.ui.call('navigate', u), u); return page(wait || u.replace(/^https?:\/\//, '')); };
  return { app, ui, main, state, page, go, data, log, close: () => app.close() };
};
exports.site = (routes, port = 0) => new Promise(ok => { const hits = []; const s = http.createServer((q, r) => { hits.push({ url: q.url, host: q.headers.host, headers: q.headers }); const f = routes[q.url.split('?')[0]]; if (!f) { r.writeHead(404); return r.end('none'); } typeof f === 'function' ? f(q, r) : (r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }), r.end(f)); }); s.listen(port, '127.0.0.1', () => ok({ port: s.address().port, hits, close: () => { s.closeAllConnections(); s.close(); } })); });
