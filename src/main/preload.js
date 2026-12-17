'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__ariaDesktop', {
  platform: 'desktop',
  invoke: (method, params) => ipcRenderer.invoke('aria:invoke', method, params),
  onEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('aria:event', listener);
    return () => ipcRenderer.removeListener('aria:event', listener);
  },
  windowControl: (action) => ipcRenderer.send('aria:window', action),
  windowTheme: (theme) => ipcRenderer.send('aria:window-theme', theme === 'light' ? 'light' : 'dark'),
});
