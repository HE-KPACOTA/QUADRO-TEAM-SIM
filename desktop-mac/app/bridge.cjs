'use strict';
// This preload belongs to the bundled status page only. The game has no bridge.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('quadro', {
  retry:() => ipcRenderer.send('quadro:retry'),
  reveal:() => ipcRenderer.send('quadro:reveal'),
  subscribe:fn => { ipcRenderer.on('quadro:state', (_, state) => fn(state)); },
});
