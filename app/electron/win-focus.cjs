// Devolver el foco a WoW al ocultar Arky AI (solo Windows).
//
// Al ocultar una ventana "siempre encima", Windows activa la siguiente ventana visible, que a menudo es
// la barra de tareas y no el juego. Por eso al MOSTRAR Arky AI se guarda qué ventana estaba delante (WoW),
// y al OCULTARLO se le devuelve el foco con SetForegroundWindow.
let api;

function load() {
  if (api !== undefined) return api;
  api = null;
  if (process.platform !== 'win32') return api;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const RECT = koffi.struct('ARKY_RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
    api = {
      GetWindowRect: user32.func('bool __stdcall GetWindowRect(intptr_t hWnd, _Out_ ARKY_RECT *lpRect)'),
      IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(intptr_t hWnd)'),
      GetForegroundWindow: user32.func('intptr_t __stdcall GetForegroundWindow()'),
      SetForegroundWindow: user32.func('bool __stdcall SetForegroundWindow(intptr_t hWnd)'),
      IsWindow: user32.func('bool __stdcall IsWindow(intptr_t hWnd)'),
      IsIconic: user32.func('bool __stdcall IsIconic(intptr_t hWnd)'),
      FindWindowW: user32.func('intptr_t __stdcall FindWindowW(str16 lpClassName, str16 lpWindowName)'),
      GetClassNameW: user32.func('int __stdcall GetClassNameW(intptr_t hWnd, _Out_ uint16_t *lpClassName, int nMaxCount)'),
      GetWindowTextW: user32.func('int __stdcall GetWindowTextW(intptr_t hWnd, _Out_ uint16_t *lpString, int nMaxCount)'),
    };
  } catch (err) {
    console.warn('[Arky AI] No se pudo cargar user32 para el foco:', err.message);
    api = null;
  }
  return api;
}

const toNumber = (v) => (typeof v === 'bigint' ? Number(v) : Number(v) || 0);

// Clases de la ventana de WoW: "waApplication Window" (WoW Forever y clientes modernos) y
// "GxWindowClass" (clientes clásicos). Si ninguna coincide, se reconoce por el título.
const WOW_CLASSES = ['waApplication Window', 'GxWindowClass'];
const WOW_TITLE = 'World of Warcraft';

/** Lee un texto de Windows (clase o título) de la ventana `hwnd`. */
function readText(fn, hwnd) {
  const buf = Buffer.alloc(512);
  const n = fn(hwnd, buf, 256);
  return n > 0 ? buf.toString('utf16le', 0, n * 2) : '';
}

/** ¿La ventana `hwnd` es la de WoW? */
function isWowWindow(u, hwnd) {
  if (!hwnd) return false;
  if (WOW_CLASSES.includes(readText(u.GetClassNameW, hwnd))) return true;
  return readText(u.GetWindowTextW, hwnd) === WOW_TITLE;
}

/** HWND de la ventana de WoW, o 0 si no está abierto. */
function findWow(u) {
  for (const cls of WOW_CLASSES) {
    const h = toNumber(u.FindWindowW(cls, null));
    if (h) return h;
  }
  return toNumber(u.FindWindowW(null, WOW_TITLE));
}

/** HWND de una BrowserWindow de Electron. */
function hwndOf(win) {
  const buf = win.getNativeWindowHandle();
  return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0);
}

function createFocusKeeper() {
  let previous = 0;

  return {
    /** Llamar justo antes de mostrar Arky AI: recuerda la ventana que estaba delante. */
    remember(win) {
      const u = load();
      if (!u) return;
      const fg = toNumber(u.GetForegroundWindow());
      if (fg && fg !== hwndOf(win)) previous = fg;
    },

    /**
     * Devuelve el foco a la ventana recordada (o a WoW si no hay ninguna).
     * Devuelve true si lo consiguió.
     */
    restore() {
      const u = load();
      if (!u) return false;
      let target = previous && u.IsWindow(previous) ? previous : 0;
      // Plan B: buscar la ventana de WoW (por su clase o su título).
      if (!target) target = findWow(u);
      if (!target || u.IsIconic(target)) return false;
      return Boolean(u.SetForegroundWindow(target));
    },

    foreground() {
      const u = load();
      return u ? toNumber(u.GetForegroundWindow()) : 0;
    },
  };
}

/**
 * ¿Está WoW delante (es la ventana activa y no está minimizado)? null si no se puede saber
 * (fuera de Windows o sin user32): en ese caso quien llama decide.
 */
function isWowInFront() {
  const u = load();
  if (!u) return null;
  try {
    const fg = toNumber(u.GetForegroundWindow());
    return Boolean(fg) && !u.IsIconic(fg) && isWowWindow(u, fg);
  } catch {
    return null;
  }
}

/**
 * Rectángulo de la ventana de WoW en píxeles físicos de la pantalla ({ x, y, width, height }), o null si
 * el juego no está abierto, está minimizado o no se puede saber.
 */
function wowWindowRect() {
  const u = load();
  if (!u) return null;
  try {
    const wow = findWow(u);
    if (!wow || u.IsIconic(wow) || !u.IsWindowVisible(wow)) return null;
    const r = {};
    if (!u.GetWindowRect(wow, r)) return null;
    return { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top };
  } catch {
    return null;
  }
}

/** Para diagnosticar: ventana de WoW encontrada y la que está delante, con su clase y título. */
function describeWindows() {
  const u = load();
  if (!u) return null;
  const fg = toNumber(u.GetForegroundWindow());
  const wow = findWow(u);
  return {
    wow,
    wowClass: wow ? readText(u.GetClassNameW, wow) : '',
    foreground: fg,
    foregroundClass: fg ? readText(u.GetClassNameW, fg) : '',
    foregroundTitle: fg ? readText(u.GetWindowTextW, fg) : '',
  };
}

module.exports = { createFocusKeeper, hwndOf, isWowInFront, wowWindowRect, describeWindows };
