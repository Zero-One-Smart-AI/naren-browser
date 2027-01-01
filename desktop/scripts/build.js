// src/ → app/ : bundles the main process, copies pages and libraries, compiles the protection lists.
const esbuild = require('esbuild'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), O = path.join(R, 'app'), nm = p => path.join(R, 'node_modules', p), cp = (a, b) => fs.cpSync(a, path.join(O, b), { recursive: true });
fs.rmSync(O, { recursive: true, force: true }); fs.mkdirSync(O, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(R, 'package.json')));
(async () => {
  // The store library downloads through Node; through Chromium it follows the proxy and secure DNS that the browser uses.
  const net = { name: 'net', setup: b => b.onLoad({ filter: /electron-chrome-web-store[\\/]dist[\\/].*index\.js$/ }, a => { const t = fs.readFileSync(a.path, 'utf8'), n = t.replace(/globalThis\.fetch \|\| /, '((...a) => require("electron").net.fetch(...a)) || '); if (n === t) throw new Error('electron-chrome-web-store changed: check its fetch'); return { contents: n, loader: 'js' }; }) };
  await esbuild.build({ plugins: [net], entryPoints: { main: path.join(R, 'src/main/index.js'), 'list-worker': path.join(R, 'src/main/list-worker.js') }, bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], define: { 'process.env.NODE_ENV': '"production"' }, outdir: O, minifySyntax: true, legalComments: 'none' });
  for (const [n, e] of [['qrcode', "export {toCanvas} from 'qrcode'"], ['jsqr', "export {default} from 'jsqr'"]]) await esbuild.build({ stdin: { contents: e, resolveDir: R }, bundle: true, format: 'esm', minify: true, outfile: path.join(O, 'lib', n + '.js') });
  await esbuild.build({ entryPoints: ['ui', 'web', 'worker'].map(f => path.join(R, 'src/preload', f + '.js')), bundle: true, format: 'cjs', platform: 'node', external: ['electron'], outdir: path.join(O, 'preload') });
  cp(nm('electron-chrome-extensions/dist/chrome-extension-api.preload.js'), 'chrome-extension-api.preload.js'); cp(nm('electron-chrome-web-store/dist/chrome-web-store.preload.js'), 'chrome-web-store.preload.js');
  cp(path.join(R, 'src/ui'), 'ui'); cp(path.join(R, 'src/shared'), 'shared'); cp(path.join(R, 'src/pages'), 'pages');
  for (const f of fs.readdirSync(path.join(R, 'src/pages')).filter(f => f.endsWith('.js'))) { const n = f.slice(0, -3); fs.writeFileSync(path.join(O, 'pages', n + '.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${{ newtab: 'New tab', qr: 'QR codes', pdf: 'PDF', shield: 'NareN Shield', reader: 'Reader', blocked: 'Page not opened', about: 'About NareN', education: 'Education Mode' }[n] || n[0].toUpperCase() + n.slice(1)}</title><link rel="stylesheet" href="/shared/base.css">${fs.existsSync(path.join(R, 'src/pages', n + '.css')) ? `<link rel="stylesheet" href="/pages/${n}.css">` : ''}</head><body hidden>${n === 'newtab' ? '<div id="bg"></div>' : ''}<main></main><script type="module" src="/pages/${f}"></script></body></html>`); }
  cp(nm('@mozilla/readability/Readability.js'), 'lib/Readability.js');
  for (const f of ['build/pdf.min.mjs', 'build/pdf.worker.min.mjs', 'web/pdf_viewer.mjs', 'web/pdf_viewer.css']) cp(nm('pdfjs-dist/' + f), 'lib/pdfjs/' + path.basename(f)); for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs', 'web/images']) cp(nm('pdfjs-dist/' + d), 'lib/pdfjs/' + path.basename(d));
  cp(nm('@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2'), 'assets/fonts/outfit.woff2'); cp(nm('@fontsource-variable/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2'), 'assets/fonts/devanagari.woff2');
  for (const f of ['logo.svg', 'icon.png', '64.png']) cp(path.join(R, 'assets/icons', f), 'assets/icons/' + f);
  const lists = path.join(R, 'assets/shield'), rd = f => fs.readFileSync(path.join(lists, f), 'utf8'); const { compile } = require('../src/main/shield.js');
  console.log(compile({ ads: rd('easylist.txt'), trackers: rd('easyprivacy.txt'), notices: rd('cookies.txt'), threats: rd('threats.txt') }, path.join(O, 'assets/shield')));
  fs.copyFileSync(path.join(R, 'update-config.json'), path.join(O, 'update-config.json')); cp(path.join(R, 'THIRD-PARTY-NOTICES.md'), 'THIRD-PARTY-NOTICES.md');
  fs.writeFileSync(path.join(O, 'package.json'), JSON.stringify({ name: pkg.name, productName: 'NareN Web Browser', version: pkg.version, main: 'main.js', author: pkg.author, description: pkg.description, homepage: pkg.homepage, license: pkg.license }));
})().catch(e => { console.error(e); process.exit(1); });
