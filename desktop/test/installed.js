'use strict';
// The packaged browser, as people install it: sign-ins and saved passwords must outlive every way of closing it.
// node test/installed.js <path of the program>. Uses only a website on this computer.
const http = require('http'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const exe = process.argv[2], PORT = 9377, win = process.platform === 'win32', sleep = ms => new Promise(r => setTimeout(r, ms)), data = fs.mkdtempSync(path.join(os.tmpdir(), 'naren-in-'));
const until = async (f, what, ms = 40000) => { const t = Date.now(); let last; while (Date.now() - t < ms) { try { last = await f(); if (last) return last; } catch (e) { last = e.message; } await sleep(200); } throw new Error('timed out: ' + what + ' ' + JSON.stringify(last)); };
const html = (r, body, cookies) => { r.writeHead(200, { 'content-type': 'text/html', ...(cookies ? { 'set-cookie': cookies } : {}) }); r.end(body); };
let seen = ''; const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], c = q.headers.cookie || '';
  if (u === '/in') return html(r, '<title>In</title>', ['session=abc; Path=/; HttpOnly; SameSite=Lax', 'kept=xyz; Path=/; Max-Age=8640000; HttpOnly']);
  if (u === '/form') return html(r, '<title>Form</title><form action="/done" method="post"><input name="user" autocomplete="username"><input name="pass" type="password"><button>Sign in</button></form>');
  if (u === '/who') seen = c; html(r, `<title>${u}</title>`); });
const cdp = async (match, expression) => { const l = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(), t = l.find(x => match(x.url)); if (!t) throw new Error('no page in ' + l.map(x => x.url)); const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); const r = await new Promise(ok => { ws.onmessage = m => ok(JSON.parse(m.data)); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } })); }); ws.close(); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const ui = e => cdp(u => u.startsWith('naren://chrome/') && !u.includes('overlay'), e), call = (...a) => ui(`window.ui.call(${a.map(x => JSON.stringify(x)).join(',')})`);
let proc; const start = async () => { proc = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${data}`, '--proxy-server=direct://'], { stdio: 'inherit', env: { ...process.env, XDG_CONFIG_HOME: data } }); proc.gone = new Promise(r => proc.on('exit', r)); await until(() => ui('!!document.querySelector(".tab")'), 'the window'); await sleep(1500); };
const stop = async how => { if (how === 'killed') { await sleep(4000); win ? execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)]) : proc.kill('SIGKILL'); } else if (how === 'window closed') ui('setTimeout(()=>window.close(),50)').catch(() => {}); else call('run', how).catch(() => {}); await Promise.race([proc.gone, sleep(20000).then(() => { throw new Error('did not close: ' + how); })]); await sleep(1000); };
const go = async u => { await call('navigate', `http://localhost:${srv.address().port}${u}`); await until(() => cdp(x => x.includes(u), 'document.readyState==="complete"'), u); await sleep(600); };
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); let bad = 0, n = 0;
  const check = (name, ok, more) => { console.log(`  ${ok ? '✓' : '✗'} ${name}${ok ? '' : ' — ' + more}`); if (!ok) bad++; };
  for (const how of ['quit', 'window closed', 'killed']) { await start(); await go('/in'); await stop(how); await start(); await go('/who?' + ++n); check(`Signed in after "${how}": kept sign-in`, /kept=xyz/.test(seen), seen); if (win) check(`Signed in after "${how}": sign-in “until the browser closes”`, /session=abc/.test(seen), seen); await stop('quit'); }
  if (win) { // saved with the key store of Windows
    await start(); await go('/form?1'); await cdp(x => x.includes('/form?1'), `(async()=>{const[u,p]=document.querySelectorAll('input');for(const[e,v]of[[u,'teacher'],[p,'Secret-9']]){e.focus();document.execCommand('insertText',false,v)}document.querySelector('button').click()})()`).catch(() => {});
    await until(() => ui(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save');b?.click();return !!b})()`), 'the offer to save'); await sleep(1500); await stop('quit'); await start(); await go('/form?2'); await sleep(2500); const v = await cdp(x => x.includes('/form?2'), `[...document.querySelectorAll('input')].map(x=>x.value).join('|')`); check('A saved password is filled in after a restart', v === 'teacher|Secret-9', v); await stop('quit'); }
  srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); try { proc.kill(); } catch {} process.exit(1); });
