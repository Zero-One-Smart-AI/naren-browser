'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'naren:' && location.hostname === 'chrome') contextBridge.exposeInMainWorld('ui', { call: (m, ...a) => ipcRenderer.invoke('ui', m, ...a), on: (ch, f) => ipcRenderer.on(ch, (_e, d) => f(d)) });
