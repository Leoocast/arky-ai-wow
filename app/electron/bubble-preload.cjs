// Puente del botón flotante de Arky AI con el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bubble', {
  click: () => ipcRenderer.send('bubble:click'),
  menu: () => ipcRenderer.send('bubble:menu'),
  dragStart: () => ipcRenderer.send('bubble:drag-start'),
  dragMove: (dx, dy) => ipcRenderer.send('bubble:drag-move', dx, dy),
  dragEnd: () => ipcRenderer.send('bubble:drag-end'),
  onState: (cb) => ipcRenderer.on('bubble:state', (_e, s) => cb(s)),
  /** Hacia dónde mirar ({ x, y } de −1 a 1) y si el ratón lleva un rato quieto (se duerme). */
  onLook: (cb) => ipcRenderer.on('bubble:look', (_e, l) => cb(l)),
});
