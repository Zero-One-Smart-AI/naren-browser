'use strict';
// Electron never tells an extension that it was installed or updated, and many set up their menus only then.
const { contextBridge, ipcRenderer } = require('electron');
try {
  contextBridge.executeInMainWorld({ func: ask => {
    const e = globalThis.chrome?.runtime?.onInstalled; if (!e || location.protocol !== 'chrome-extension:') return; const all = new Set(); let d = null;
    const add = f => { if (typeof f !== 'function') return; all.add(f); if (d) f(d); };
    Object.defineProperties(e, { addListener: { value: add }, removeListener: { value: f => all.delete(f) }, hasListener: { value: f => all.has(f) }, hasListeners: { value: () => all.size > 0 } });
    ask().then(r => { if (!r) return; d = r; for (const f of [...all]) try { f(r); } catch (x) { console.error(x); } });
  }, args: [() => ipcRenderer.invoke('naren-installed')] });
} catch (e) { console.error('worker', e.message); }
