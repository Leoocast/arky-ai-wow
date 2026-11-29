// Puente seguro entre la interfaz (React) y el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const handler = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('arky', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  // Ajustes cambiados desde el proceso principal (p. ej. un sitio de confianza nuevo al abrir un enlace).
  onSettings: (cb) => subscribe('settings:changed', cb),
  listModels: () => ipcRenderer.invoke('models:list'),
  getContext: () => ipcRenderer.invoke('context:get'),
  refreshContext: () => ipcRenderer.invoke('context:refresh'),
  installAddon: () => ipcRenderer.invoke('addon:install'),
  pickWowFolder: () => ipcRenderer.invoke('wow:pickFolder'),
  detectWow: () => ipcRenderer.invoke('wow:detect'),
  isWowRunning: () => ipcRenderer.invoke('wow:running'),
  checkAddons: () => ipcRenderer.invoke('addons:check'),
  openMapInfo: () => ipcRenderer.invoke('openmap:info'),
  onContext: (cb) => subscribe('context:update', cb),
  signIn: (opts) => ipcRenderer.invoke('auth:signin', opts),
  signOut: () => ipcRenderer.invoke('auth:signout'),
  sendChat: (requestId, messages) => ipcRenderer.invoke('chat:send', { requestId, messages }),
  abortChat: (requestId) => ipcRenderer.send('chat:abort', requestId),
  onChunk: (cb) => subscribe('chat:chunk', cb),
  onShown: (cb) => subscribe('overlay:shown', cb),
  onHotkey: (cb) => subscribe('overlay:hotkey', cb),
  hide: () => ipcRenderer.send('overlay:hide'),
  isMaximized: () => ipcRenderer.invoke('overlay:isMaximized'),
  toggleMaximize: () => ipcRenderer.invoke('overlay:toggleMaximize'),
  openLinkBeside: (url) => ipcRenderer.invoke('link:openBeside', url),
  onMaximized: (cb) => subscribe('overlay:maximized', cb),
  onZoom: (cb) => subscribe('overlay:zoom', cb),
  resumenGet: () => ipcRenderer.invoke('resumen:get'),
  resumenWrite: (date) => ipcRenderer.invoke('resumen:write', date),
  onResumen: (cb) => subscribe('resumen:changed', cb),
  setSidebar: (open) => ipcRenderer.invoke('overlay:sidebar', open),
  memoryList: () => ipcRenderer.invoke('memory:list'),
  memoryAdd: (text) => ipcRenderer.invoke('memory:add', text),
  memoryUpdate: (id, text) => ipcRenderer.invoke('memory:update', id, text),
  memoryRemove: (id) => ipcRenderer.invoke('memory:remove', id),
  memoryClear: () => ipcRenderer.invoke('memory:clear'),
  onMemory: (cb) => subscribe('memory:changed', cb),
  copyWay: (text) => ipcRenderer.invoke('clipboard:way', text),
  captureWow: () => ipcRenderer.invoke('image:captureWow'),
  pickImage: () => ipcRenderer.invoke('image:pick'),
  imageFromData: (dataUrl) => ipcRenderer.invoke('image:fromData', dataUrl),
  getImage: (id) => ipcRenderer.invoke('image:get', id),
  getItemIcons: (ids) => ipcRenderer.invoke('icons:items', ids),
  getItemTooltip: (id, lang) => ipcRenderer.invoke('items:tooltip', id, lang),
  setRightPanel: (panel) => ipcRenderer.invoke('overlay:rightPanel', panel),
  onStatus: (cb) => subscribe('chat:status', cb),
  videoMinimize: (v) => ipcRenderer.invoke('video:minimize', v),
  videoCloseMini: () => ipcRenderer.invoke('video:closeMini'),
  videoRestoreMini: () => ipcRenderer.invoke('video:restoreMini'),
  videoMiniSlot: () => ipcRenderer.invoke('video:miniSlot'),
  onVideoMini: (cb) => subscribe('video:mini', cb),
  onVideoRestore: (cb) => subscribe('video:restore', cb),
});
