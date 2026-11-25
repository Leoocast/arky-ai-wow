// Puente del globo "¡Hey!" del compañero con el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hey', {
  /** Clic en el globo: lo mismo que pulsar el compañero (abre Arky AI). */
  click: () => ipcRenderer.send('bubble:click'),
  /** { fresh, text, tip, below, tail, reduceMotion } al mostrarse o moverse; { out: true } justo antes de ocultarse. */
  onState: (cb) => ipcRenderer.on('hey:state', (_e, s) => cb(s)),
});
