// Puente del mini reproductor de vídeos con el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mini', {
  /** Devolver el vídeo al chat, en el segundo `t`. */
  restore: (t) => ipcRenderer.send('mini:restore', t),
  close: () => ipcRenderer.send('mini:close'),
  // Mover con el botón de mover (desplazamiento en px de pantalla desde que se pulsó).
  dragStart: () => ipcRenderer.send('mini:drag-start'),
  dragMove: (dx, dy) => ipcRenderer.send('mini:drag-move', dx, dy),
  dragEnd: () => ipcRenderer.send('mini:drag-end'),
  /** Otra vez junto al compañero. */
  dock: () => ipcRenderer.send('mini:dock'),
  // Cambiar el tamaño con la esquina.
  resizeStart: () => ipcRenderer.send('mini:resize-start'),
  resizeMove: (dx, dy) => ipcRenderer.send('mini:resize-move', dx, dy),
  resizeEnd: () => ipcRenderer.send('mini:resize-end'),
  onState: (cb) => ipcRenderer.on('mini:state', (_e, s) => cb(s)),
  /** ¿El ratón está encima? (los botones solo se ven entonces). */
  onHover: (cb) => ipcRenderer.on('mini:hover', (_e, v) => cb(Boolean(v))),
  /** El chat pide el vídeo de vuelta. */
  onPull: (cb) => ipcRenderer.on('mini:pull', () => cb()),
});
