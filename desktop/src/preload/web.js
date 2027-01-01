'use strict';
const { contextBridge, ipcRenderer, webFrame } = require('electron');
const arg = k => (process.argv.find(a => a.startsWith('--naren-' + k + '=')) || '').split('=')[1] || '';
if (location.protocol === 'naren:' && window.top === window) {
  contextBridge.exposeInMainWorld('naren', { call: (m, ...a) => ipcRenderer.invoke('page', m, ...a), onSettings: f => ipcRenderer.on('settings', (_e, s) => f(s)), onScan: f => ipcRenderer.on('qr-scan', () => f()) });
} else if (/^https?:$/.test(location.protocol) || location.href === 'about:blank') {
  if (/(^|\.)youtube(-nocookie)?\.(com|test)$/.test(location.hostname)) try { contextBridge.executeInMainWorld({ func: require('./youtube'), args: [n => ipcRenderer.send('web:youtube-ad', n), ms => ipcRenderer.send('web:youtube-start', ms), ipcRenderer.sendSync('web:youtube', location.href, window.top === window)] }); } catch (e) { console.error('youtube', e.message); }
  const top = location.ancestorOrigins?.length ? location.ancestorOrigins[location.ancestorOrigins.length - 1] : location.origin, seed = /^https?:\/\/(accounts\.google\.com|([\w-]+\.)*youtube\.(com|test(:\d+)?))$/.test(top) ? '' : arg('fp');
  // Fingerprint protection: per-session noise on canvas and audio, and common values for hardware details.
  if (seed) try {
    contextBridge.executeInMainWorld({ func: seed => {
      const host = location.hostname || (() => { try { return parent.location.hostname; } catch { return ''; } })(); let h = 2166136261; for (const c of seed + host) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
      const rnd = i => { let x = (h ^ Math.imul(i + 1, 2654435761)) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ x >>> 13) >>> 0; };
      const mask = new WeakMap(), src = Function.prototype.toString; const wrap = (o, k, make) => { const f = o[k]; const n = { [k](...a) { return make(f, this, a); } }[k]; mask.set(n, f); Object.defineProperty(o, k, { ...Object.getOwnPropertyDescriptor(o, k), value: n }); };
      const ts = { toString() { return src.call(mask.get(this) || this); } }.toString; mask.set(ts, src); Object.defineProperty(Function.prototype, 'toString', { value: ts, writable: true, configurable: true });
      const get = (o, k, v) => { const d = Object.getOwnPropertyDescriptor(o, k); if (d?.get) { const g = { get [k]() { d.get.call(this); return v; } }; const ng = Object.getOwnPropertyDescriptor(g, k).get; mask.set(ng, d.get); Object.defineProperty(o, k, { ...d, get: ng }); } };
      get(Navigator.prototype, 'hardwareConcurrency', 4); get(Navigator.prototype, 'deviceMemory', 8);
      const noise = d => { const step = Math.max(4, Math.floor(d.length / 4 / 64) * 4); for (let i = 0; i < d.length; i += step) if (d[i + 3]) { const r = rnd(i); d[i + r % 3] ^= 1; } return d; };
      const gid = CanvasRenderingContext2D.prototype.getImageData; wrap(CanvasRenderingContext2D.prototype, 'getImageData', (f, t, a) => { const r = f.apply(t, a); noise(r.data); return r; });
      const copy = c => { try { if (!c.width || !c.height || c.width * c.height > 4e6) return c; const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; const x = n.getContext('2d'); x.drawImage(c, 0, 0); const d = gid.call(x, 0, 0, n.width, n.height); noise(d.data); x.putImageData(d, 0, 0); return n; } catch { return c; } };
      wrap(HTMLCanvasElement.prototype, 'toDataURL', (f, t, a) => f.apply(copy(t), a)); wrap(HTMLCanvasElement.prototype, 'toBlob', (f, t, a) => f.apply(copy(t), a));
      for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (G) wrap(G.prototype, 'getParameter', (f, t, a) => a[0] === 37445 ? 'Google Inc.' : a[0] === 37446 ? 'ANGLE (Generic GPU)' : f.apply(t, a));
      if (window.AudioBuffer) wrap(AudioBuffer.prototype, 'getChannelData', (f, t, a) => { const d = f.apply(t, a); if (!d.__n) { Object.defineProperty(d, '__n', { value: 1 }); for (let i = 0; i < d.length; i += 100) d[i] += (rnd(i) % 100 - 50) * 1e-9; } return d; });
      if (navigator.getBattery) Object.defineProperty(Navigator.prototype, 'getBattery', { value: undefined, configurable: true });
    }, args: [seed] });
  } catch {}
  try { if (window.top === window || window.top.location.origin === location.origin) require('./login')(ipcRenderer); } catch {} // another site's frame gets no logins
  if (window.top === window) {
    require('./mini')(ipcRenderer);
    if (arg('g') === '1') {
      // Mouse gestures: hold the right button and draw.
      let p = null, path = '', moved = false;
      addEventListener('mousedown', e => { if (e.button === 2 && e.isTrusted) { p = [e.screenX, e.screenY]; path = ''; moved = false; } }, true);
      addEventListener('mousemove', e => { if (!p || !(e.buttons & 2)) { p = null; return; } const dx = e.screenX - p[0], dy = e.screenY - p[1]; if (Math.hypot(dx, dy) < 40) return; const d = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'R' : 'L' : dy > 0 ? 'D' : 'U'; if (path.at(-1) !== d) path += d; p = [e.screenX, e.screenY]; moved = true; }, true);
      addEventListener('mouseup', e => { if (e.button === 2 && moved && path && e.isTrusted) ipcRenderer.send('web:gesture', path.slice(0, 4)); p = null; }, true);
      addEventListener('contextmenu', e => { if (moved) { e.preventDefault(); e.stopImmediatePropagation(); moved = false; } }, true);
    }
  }
}
