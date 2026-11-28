// Mini reproductor de vídeos de YouTube junto al compañero flotante de Arky AI.
//
// Al minimizar un vídeo del chat, sigue sonando en una ventanita aparte, siempre encima y que no toma
// el foco (WoW sigue activo). Sale pegada al botón de Arky AI y lo sigue si se arrastra; arrastrando el
// propio vídeo (o el botón de mover) se lleva a cualquier sitio de la pantalla y se queda ahí la próxima
// vez (doble clic en el botón de mover la devuelve junto a Arky). Un clic en el vídeo pausa o sigue; lleva
// sus propios controles (los de YouTube quedarían debajo de la capa para arrastrar).
// La esquina de abajo a la derecha del vídeo cambia el tamaño (siempre 16:9). El marco y los botones
// siguen el tema de la interfaz. Los botones y la esquina solo se ven con el ratón encima. Desde ahí se
// devuelve al chat (en el mismo segundo) o se cierra.
const path = require('node:path');
const { BrowserWindow, ipcMain, screen } = require('electron');

// Vídeo en 16:9, su marco alrededor, columna de botones a la derecha y margen transparente para la sombra.
const DEFAULT_VIDEO_W = 320;
// Mínimo: que se pueda agarrar el vídeo por encima de los controles de YouTube y quepan los botones.
const MIN_VIDEO_W = 256;
const MAX_VIDEO_W = 1280;
const RAIL_W = 30;
const GAP = 8;
const PAD = 10;
// Grosor del marco del vídeo según el tema (el mismo --frame de video-mini.html).
const FRAME = { default: 1, moderno: 7, clasico: 7, juego: 9 };
// Separación entre el mini reproductor y el compañero (zona visible del botón dentro de su ventana).
const NEAR = 4;
// Cada cuánto se mira si el ratón está encima (los botones aparecen y se esconden).
const HOVER_MS = 100;

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

const videoH = (w) => Math.round((w * 9) / 16);
const winSize = (w, f) => ({ width: PAD + f + w + f + GAP + RAIL_W + PAD, height: PAD + f + videoH(w) + f + PAD });

/**
 * @param {object} o
 * @param {() => { x: number, y: number, size: number, inset: number }} o.anchor  dónde está el compañero
 * @param {(slot: string | null) => void} o.onChange  el vídeo minimizado cambió (null: ninguno)
 * @param {(v: { slot: string, t: number }) => void} o.onRestore  devolver el vídeo al chat
 * @param {(key: string, vars?: object) => string} o.tr  traducciones
 * @param {() => any} o.getSettings  ajustes actuales (reduceMotion, videoMiniPos, videoMiniWidth)
 * @param {() => string} o.getSkin  tema que se ve en la interfaz (default, moderno, clasico o juego)
 * @param {(patch: object) => void} o.save  guarda la posición y el tamaño elegidos
 * @param {(url: string) => void} o.openLink  abre un enlace en el navegador (preguntando antes)
 */
function createVideoMini({ anchor, onChange, onRestore, tr, getSettings, getSkin, save, openLink }) {
  let win = null;
  let ready = false;
  let current = null; // { slot, id, start }
  let videoW = DEFAULT_VIDEO_W;
  let dragFrom = null; // bounds al empezar a mover
  let resizeFrom = null; // bounds y ancho del vídeo al empezar a cambiar el tamaño
  let hoverTimer = null;
  let hovering = false;
  // Grosor del marco con que se hizo la ventana (si cambia el tema, se rehace el tamaño).
  let frame = FRAME.default;

  const skin = () => (FRAME[getSkin()] === undefined ? 'default' : getSkin());
  const size = (w) => winSize(w, frame);

  function clampWidth(w, area) {
    // Que la ventana entera quepa en la pantalla.
    const maxByArea = Math.min(area.width - 2 * PAD - 2 * frame - GAP - RAIL_W, ((area.height - 2 * PAD - 2 * frame) * 16) / 9);
    return Math.round(Math.max(MIN_VIDEO_W, Math.min(w, MAX_VIDEO_W, maxByArea)));
  }

  function clampInto(b) {
    const area = screen.getDisplayNearestPoint({
      x: Math.round(b.x + b.width / 2),
      y: Math.round(b.y + b.height / 2),
    }).workArea;
    return {
      x: Math.round(Math.max(area.x, Math.min(b.x, area.x + area.width - b.width))),
      y: Math.round(Math.max(area.y, Math.min(b.y, area.y + area.height - b.height))),
      width: b.width,
      height: b.height,
    };
  }

  /** Junto al compañero, o donde se dejó la última vez. */
  function place() {
    if (!win || win.isDestroyed() || dragFrom || resizeFrom) return;
    const saved = getSettings().videoMiniPos;
    const a = anchor();
    const area = screen.getDisplayNearestPoint(
      saved
        ? { x: Math.round(saved.x), y: Math.round(saved.y) }
        : { x: Math.round(a.x + a.size / 2), y: Math.round(a.y + a.size / 2) },
    ).workArea;
    videoW = clampWidth(videoW, area);
    const { width, height } = size(videoW);
    let x;
    let y;
    if (saved) {
      x = saved.x;
      y = saved.y;
    } else {
      // A la izquierda del compañero (suele estar pegado al borde derecho); si no cabe, a la derecha.
      x = a.x + a.inset - NEAR - (width - PAD);
      if (x < area.x) x = a.x + a.size - a.inset + NEAR - PAD;
      y = a.y + a.size / 2 - height / 2;
    }
    win.setBounds(clampInto({ x: Math.round(x), y: Math.round(y), width, height }));
  }

  function sendState() {
    if (!win || win.isDestroyed() || !ready || !current) return;
    win.webContents.send('mini:state', {
      id: current.id,
      start: current.start,
      title: tr('video.title'),
      skin: skin(),
      move: tr('video.move'),
      resize: tr('video.resize'),
      restore: tr('video.restore'),
      close: tr('video.close'),
      playPause: tr('video.playPause'),
      mute: tr('video.mute'),
      reduceMotion: Boolean(getSettings().reduceMotion),
    });
  }

  function setHover(v) {
    if (v === hovering) return;
    hovering = v;
    if (win && !win.isDestroyed() && ready) win.webContents.send('mini:hover', v);
  }

  // El reproductor de YouTube se queda con los movimientos del ratón: se mira desde aquí si está encima.
  function checkHover() {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    if (dragFrom || resizeFrom) return setHover(true);
    const c = screen.getCursorScreenPoint();
    const b = win.getBounds();
    setHover(c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height);
  }

  function create() {
    ready = false;
    hovering = false;
    frame = FRAME[skin()];
    const { width, height } = size(videoW);
    win = new BrowserWindow({
      width,
      height,
      frame: false,
      transparent: true,
      // El tamaño se cambia con la esquina de la propia ventana (las ventanas transparentes de Windows
      // no se pueden redimensionar por el borde).
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      show: false,
      alwaysOnTop: true,
      title: 'Arky AI',
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'video-mini-preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        spellcheck: false,
      },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    // Enlaces del reproductor (logo de YouTube, "ver en YouTube"): al navegador, nunca dentro.
    win.webContents.setWindowOpenHandler(({ url }) => {
      openLink(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (url.startsWith('file://')) return;
      e.preventDefault();
      openLink(url);
    });
    win.loadFile(path.join(__dirname, 'video-mini.html'));
    win.webContents.on('did-finish-load', () => {
      win?.webContents.setZoomFactor(1);
      ready = true;
      sendState();
    });
    win.on('closed', () => {
      win = null;
      ready = false;
    });
    clearInterval(hoverTimer);
    hoverTimer = setInterval(checkHover, HOVER_MS);
  }

  function close() {
    const had = Boolean(current);
    current = null;
    dragFrom = null;
    resizeFrom = null;
    clearInterval(hoverTimer);
    hoverTimer = null;
    // Se destruye para que el vídeo deje de sonar del todo.
    if (win && !win.isDestroyed()) win.destroy();
    win = null;
    ready = false;
    if (had) onChange(null);
  }

  /** @param {{ slot: string, id: string, t?: number }} v */
  function open(v) {
    const id = String(v?.id || '');
    const slot = String(v?.slot || '');
    if (!YT_ID.test(id) || !slot) return false;
    const start = Math.max(0, Math.floor(Number(v.t) || 0));
    // Otro vídeo: se recarga la ventana desde cero (y el anterior deja de sonar).
    if (win && !win.isDestroyed()) win.destroy();
    current = { slot, id, start };
    videoW = Number(getSettings().videoMiniWidth) || DEFAULT_VIDEO_W;
    create();
    place();
    win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver');
    onChange(slot);
    return true;
  }

  const fromMini = (e) => Boolean(win && !win.isDestroyed() && e.sender === win.webContents);

  ipcMain.on('mini:restore', (e, t) => {
    if (!fromMini(e) || !current) return;
    const { slot } = current;
    close();
    onRestore({ slot, t: Math.max(0, Math.floor(Number(t) || 0)) });
  });

  ipcMain.on('mini:close', (e) => {
    if (fromMini(e)) close();
  });

  // ---------- Mover (botón de mover) ----------

  ipcMain.on('mini:drag-start', (e) => {
    if (!fromMini(e)) return;
    dragFrom = win.getBounds();
  });

  ipcMain.on('mini:drag-move', (e, dx, dy) => {
    if (!fromMini(e) || !dragFrom) return;
    win.setBounds({
      ...dragFrom,
      x: Math.round(dragFrom.x + Number(dx || 0)),
      y: Math.round(dragFrom.y + Number(dy || 0)),
    });
  });

  ipcMain.on('mini:drag-end', (e) => {
    if (!fromMini(e) || !dragFrom) return;
    const b = clampInto(win.getBounds());
    dragFrom = null;
    win.setBounds(b);
    save({ videoMiniPos: { x: b.x, y: b.y } });
  });

  // Doble clic en el botón de mover: otra vez junto al compañero.
  ipcMain.on('mini:dock', (e) => {
    if (!fromMini(e)) return;
    dragFrom = null;
    save({ videoMiniPos: null });
    place();
  });

  // ---------- Tamaño (esquina de abajo a la derecha; la de arriba a la izquierda no se mueve) ----------

  ipcMain.on('mini:resize-start', (e) => {
    if (!fromMini(e)) return;
    resizeFrom = { bounds: win.getBounds(), w: videoW };
  });

  ipcMain.on('mini:resize-move', (e, dx, dy) => {
    if (!fromMini(e) || !resizeFrom) return;
    const { bounds, w } = resizeFrom;
    // Manda el lado que más se estira (el alto se pasa a ancho con 16:9).
    const byX = Number(dx || 0);
    const byY = (Number(dy || 0) * 16) / 9;
    const area = screen.getDisplayMatching(bounds).workArea;
    let next = clampWidth(w + (Math.abs(byX) >= Math.abs(byY) ? byX : byY), area);
    // Sin salirse por la derecha ni por abajo.
    next = Math.min(next, area.x + area.width - bounds.x - 2 * PAD - 2 * frame - GAP - RAIL_W);
    next = Math.min(next, Math.floor(((area.y + area.height - bounds.y - 2 * PAD - 2 * frame) * 16) / 9));
    videoW = Math.max(MIN_VIDEO_W, next);
    win.setBounds({ x: bounds.x, y: bounds.y, ...size(videoW) });
  });

  ipcMain.on('mini:resize-end', (e) => {
    if (!fromMini(e) || !resizeFrom) return;
    resizeFrom = null;
    const b = clampInto(win.getBounds());
    win.setBounds(b);
    // Con otro tamaño ya no encaja junto al compañero de la misma forma: se queda donde está.
    save({ videoMiniWidth: videoW, videoMiniPos: { x: b.x, y: b.y } });
  });

  return {
    open,
    close,
    /** El compañero se movió: el mini reproductor lo acompaña (si no se llevó a otro sitio). */
    place() {
      if (!getSettings().videoMiniPos) place();
    },
    /** Idioma o ajustes cambiados: refresca los textos y el tema (con otro marco, otro tamaño de ventana). */
    refresh() {
      if (win && !win.isDestroyed() && FRAME[skin()] !== frame && !dragFrom && !resizeFrom) {
        const b = win.getBounds();
        frame = FRAME[skin()];
        if (getSettings().videoMiniPos) win.setBounds(clampInto({ x: b.x, y: b.y, ...size(videoW) }));
        else place();
      }
      sendState();
    },
    /** Volver al chat desde el propio chat: el mini reproductor dice por dónde iba y se cierra. */
    pull() {
      if (win && !win.isDestroyed() && ready) win.webContents.send('mini:pull');
      else if (current) {
        const { slot, start } = current;
        close();
        onRestore({ slot, t: start });
      }
    },
    current: () => current?.slot ?? null,
  };
}

module.exports = { createVideoMini };
