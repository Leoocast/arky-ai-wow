// Botón flotante de Arky AI encima del juego: un clic abre o cierra Arky AI (como el atajo) y se mueve
// arrastrándolo. Solo se ve mientras WoW está delante y Arky AI está oculto (y nunca con la mascota oculta).
//
// Es una ventana aparte, pequeña y transparente, que no toma el foco: al pulsarla WoW sigue activo
// hasta que se abre Arky AI.
const path = require('node:path');
const { BrowserWindow, ipcMain, Menu, screen } = require('electron');
const { isWowInFront } = require('./win-focus.cjs');

// Ventana del botón: el botón mide 44 px y el resto es margen transparente para que el brillo y la
// sombra no se corten en el borde de la ventana (si no, se ve un cuadrado).
const SIZE = 84;
const POLL_MS = 700;
// Los ojos siguen al ratón: cada LOOK_MS se mira dónde está; si no se mueve en SLEEP_AFTER_MS, se duerme.
const LOOK_MS = 70;
const SLEEP_AFTER_MS = 90 * 1000;
const LOOK_RANGE = 160; // a esta distancia (px) o más, mira del todo hacia ese lado

// Globo "¡Hey!": otra ventanita transparente encima del compañero (o debajo, si arriba no cabe), para
// no tocar el tamaño ni la posición guardada del botón. Se ve unos segundos al aparecer el aviso; el
// punto de aviso se queda hasta que se abre Arky AI.
const HEY_W = 130;
const HEY_H = 46;
const HEY_MS = 8000;
// En la ventana del compañero (SIZE × SIZE), dónde empiezan los cuernitos y dónde acaba el punto.
const PAL_TOP = 14;
const PAL_BOTTOM = SIZE - 16;

/**
 * @param {object} o
 * @param {() => any} o.getSettings  ajustes actuales (bubble, bubblePos)
 * @param {(patch: object) => void} o.save  guarda cambios de ajustes
 * @param {() => boolean} o.isOverlayVisible  ¿Arky AI está abierto?
 * @param {() => void} o.onClick  abrir o cerrar Arky AI
 * @param {(key: string, vars?: object) => string} o.tr  traducciones
 * @param {() => string} o.hotkey  atajo actual (para el texto de ayuda)
 * @param {() => void} [o.onMove]  el compañero se movió (el mini reproductor de vídeos lo sigue)
 */
function createBubble({ getSettings, save, isOverlayVisible, onClick, tr, hotkey, getLook = () => ({}), onMove = () => {} }) {
  let win = null;
  let timer = null;
  let unread = false;
  let thinking = false; // hay una respuesta de Arky AI a medio escribir
  let dragFrom = null;
  let lookTimer = null;
  let lastCursor = null;
  let lastMoveAt = Date.now();
  let lastLook = '';
  let heyWin = null;
  let heyReady = false;
  let heyPending = false; // hay un "¡Hey!" por enseñar en cuanto el compañero esté a la vista
  let heyTimer = null;
  let heyLive = false; // a la vista y sin haber agotado su tiempo
  let heyGeom = { below: false, tail: HEY_W / 2 };

  // Dirección del ratón respecto al centro del compañero (−1…1) y si lleva rato quieto.
  function sendLook() {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    const c = screen.getCursorScreenPoint();
    if (!lastCursor || c.x !== lastCursor.x || c.y !== lastCursor.y) {
      lastCursor = c;
      lastMoveAt = Date.now();
    }
    const [x, y] = win.getPosition();
    const dx = c.x - (x + SIZE / 2);
    const dy = c.y - (y + SIZE / 2);
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / LOOK_RANGE);
    const look = {
      x: Math.round((dx / d) * k * 100) / 100,
      y: Math.round((dy / d) * k * 100) / 100,
      idle: Date.now() - lastMoveAt > SLEEP_AFTER_MS,
    };
    const key = `${look.x},${look.y},${look.idle}`;
    if (key === lastLook) return;
    lastLook = key;
    win.webContents.send('bubble:look', look);
  }

  function startLook() {
    if (lookTimer) return;
    lastMoveAt = Date.now();
    lastLook = '';
    lookTimer = setInterval(sendLook, LOOK_MS);
  }

  function stopLook() {
    clearInterval(lookTimer);
    lookTimer = null;
  }

  function defaultPos() {
    // En el centro de la pantalla principal, bien a la vista: desde ahí el jugador lo arrastra a donde quiera.
    const { workArea: w } = screen.getPrimaryDisplay();
    return { x: Math.round(w.x + (w.width - SIZE) / 2), y: Math.round(w.y + (w.height - SIZE) / 2) };
  }

  /** Que el botón quede siempre dentro de alguna pantalla (por si cambió la configuración de monitores). */
  function clampPos(p) {
    const display = screen.getDisplayNearestPoint({ x: p.x + SIZE / 2, y: p.y + SIZE / 2 });
    const w = display.workArea;
    return {
      x: Math.round(Math.max(w.x, Math.min(p.x, w.x + w.width - SIZE))),
      y: Math.round(Math.max(w.y, Math.min(p.y, w.y + w.height - SIZE))),
    };
  }

  function sendState() {
    if (!win || win.isDestroyed()) return;
    win.webContents.send('bubble:state', {
      unread,
      thinking,
      tip: tr('main.bubbleTip', { hotkey: hotkey() }),
      reduceMotion: Boolean(getSettings().reduceMotion),
      // Tema y opción de mascota (Ajustes → Apariencia), para vestir al compañero como en la interfaz
      ...getLook(),
    });
  }

  function create() {
    const s = getSettings();
    let saved = s.bubblePos;
    // La posición guardada es la esquina de la ventana: si la ventana cambió de tamaño (antes 64 px),
    // se corrige para que el botón quede en el mismo sitio en pantalla.
    if (saved && s.bubbleSize !== SIZE) {
      const d = (SIZE - (s.bubbleSize || 64)) / 2;
      saved = { x: Math.round(saved.x - d), y: Math.round(saved.y - d) };
      save({ bubblePos: saved, bubbleSize: SIZE });
    }
    const pos = clampPos(saved || defaultPos());
    win = new BrowserWindow({
      x: pos.x,
      y: pos.y,
      width: SIZE,
      height: SIZE,
      frame: false,
      transparent: true,
      resizable: false,
      movable: true,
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
        preload: path.join(__dirname, 'bubble-preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        spellcheck: false,
      },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.loadFile(path.join(__dirname, 'bubble.html'));
    win.webContents.on('did-finish-load', () => {
      // Chromium recuerda el zoom por origen (file://): el compañero siempre a tamaño real.
      win?.webContents.setZoomFactor(1);
      sendState();
    });
    win.on('closed', () => {
      win = null;
    });
  }

  // ---------- Globo "¡Hey!" ----------

  function heyVisible() {
    return Boolean(heyWin && !heyWin.isDestroyed() && heyWin.isVisible());
  }

  function createHey() {
    heyReady = false;
    heyWin = new BrowserWindow({
      width: HEY_W,
      height: HEY_H,
      frame: false,
      transparent: true,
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
        preload: path.join(__dirname, 'bubble-hey-preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        spellcheck: false,
      },
    });
    heyWin.setAlwaysOnTop(true, 'screen-saver');
    heyWin.loadFile(path.join(__dirname, 'bubble-hey.html'));
    heyWin.webContents.on('did-finish-load', () => {
      heyWin?.webContents.setZoomFactor(1);
      heyReady = true;
      // Se pidió enseñarlo mientras cargaba.
      if (heyVisible()) sendHeyState(true);
    });
    heyWin.on('closed', () => {
      heyWin = null;
      heyReady = false;
    });
  }

  /** Coloca el globo encima del compañero (debajo si no cabe) sin salirse de la pantalla. */
  function placeHey() {
    if (!heyWin || heyWin.isDestroyed() || !win || win.isDestroyed()) return;
    const [x, y] = win.getPosition();
    const cx = x + SIZE / 2;
    const area = screen.getDisplayNearestPoint({ x: Math.round(cx), y: Math.round(y + SIZE / 2) }).workArea;
    let hy = y + PAL_TOP - HEY_H;
    const below = hy < area.y;
    if (below) hy = y + PAL_BOTTOM;
    const hx = Math.max(area.x, Math.min(Math.round(cx - HEY_W / 2), area.x + area.width - HEY_W));
    heyWin.setBounds({ x: Math.round(hx), y: Math.round(hy), width: HEY_W, height: HEY_H });
    const tail = Math.round(cx - hx);
    const moved = below !== heyGeom.below || tail !== heyGeom.tail;
    heyGeom = { below, tail };
    return moved;
  }

  /** @param {boolean} [fresh] acaba de salir: con animación de entrada (si no, solo se recoloca). */
  function sendHeyState(fresh = false) {
    if (!heyWin || heyWin.isDestroyed() || !heyReady) return;
    heyWin.webContents.send('hey:state', {
      fresh,
      text: tr('main.bubbleHey'),
      tip: tr('main.bubbleHeyTip'),
      below: heyGeom.below,
      tail: heyGeom.tail,
      reduceMotion: Boolean(getSettings().reduceMotion),
    });
  }

  function showHey() {
    heyPending = false;
    if (!heyWin || heyWin.isDestroyed()) createHey();
    placeHey();
    sendHeyState(true);
    heyWin.showInactive();
    heyWin.setAlwaysOnTop(true, 'screen-saver');
    heyLive = true;
    clearTimeout(heyTimer);
    heyTimer = setTimeout(() => hideHey(true), HEY_MS);
  }

  /** Oculta el globo; con `animated`, primero lo encoge (y luego esconde la ventana). */
  function hideHey(animated = false) {
    heyLive = false;
    clearTimeout(heyTimer);
    heyTimer = null;
    if (!heyVisible()) return;
    if (!animated || getSettings().reduceMotion || !heyReady) {
      heyWin.hide();
      return;
    }
    heyWin.webContents.send('hey:state', { out: true });
    heyTimer = setTimeout(() => {
      heyTimer = null;
      if (heyVisible()) heyWin.hide();
    }, 180);
  }

  /** El globo sigue al compañero: sale cuando este está a la vista con un aviso pendiente. */
  function syncHey() {
    const palShown = Boolean(win && !win.isDestroyed() && win.isVisible());
    if (palShown && unread && heyPending) showHey();
    else if (!palShown && heyVisible()) {
      // Si se escondió antes de tiempo (Arky AI o WoW dejaron de estar delante), vuelve a salir luego.
      const cutShort = heyLive;
      hideHey();
      heyPending = unread && cutShort;
    }
  }

  function update() {
    const s = getSettings();
    const front = isWowInFront();
    // Sin forma de saber si WoW está delante (fuera de Windows), se muestra siempre que Arky AI esté oculto.
    // «Siempre» (Ajustes → General): aunque WoW no esté delante ni abierto. Con la mascota oculta (Ajustes →
    // Apariencia) no sale en ningún sitio, tampoco aquí.
    const show =
      Boolean(s.bubble) && s.mascot !== 'oculta' && !isOverlayVisible() && (Boolean(s.bubbleAlways) || front !== false);
    if (show && !win) create();
    if (!win || win.isDestroyed()) return;
    if (show && !win.isVisible()) {
      win.showInactive();
      win.setAlwaysOnTop(true, 'screen-saver');
      sendState();
      startLook();
    } else if (!show && win.isVisible() && !dragFrom) {
      win.hide();
      stopLook();
    }
    syncHey();
  }

  ipcMain.on('bubble:click', () => {
    // Fue un clic, no un arrastre: el "inicio de arrastre" del pulsar ya no cuenta.
    dragFrom = null;
    unread = false;
    heyPending = false;
    hideHey();
    sendState();
    onClick();
    setTimeout(update, 50);
  });

  ipcMain.on('bubble:drag-start', () => {
    if (!win) return;
    const [x, y] = win.getPosition();
    dragFrom = { x, y };
  });

  ipcMain.on('bubble:drag-move', (_e, dx, dy) => {
    if (!win || !dragFrom) return;
    win.setPosition(Math.round(dragFrom.x + Number(dx || 0)), Math.round(dragFrom.y + Number(dy || 0)));
    onMove();
    // El globo acompaña al compañero (y cambia de lado si cerca del borde ya no cabe).
    if (heyVisible() && placeHey()) sendHeyState();
  });

  ipcMain.on('bubble:drag-end', () => {
    if (!win) return;
    const [x, y] = win.getPosition();
    const pos = clampPos({ x, y });
    win.setPosition(pos.x, pos.y);
    dragFrom = null;
    save({ bubblePos: pos, bubbleSize: SIZE });
    onMove();
    if (heyVisible() && placeHey()) sendHeyState();
  });

  ipcMain.on('bubble:menu', () => {
    if (!win) return;
    Menu.buildFromTemplate([
      { label: tr('main.bubbleOpen'), click: () => onClick() },
      { label: tr('main.bubbleReset'), click: () => {
        const pos = clampPos(defaultPos());
        win?.setPosition(pos.x, pos.y);
        save({ bubblePos: null });
        onMove();
        if (heyVisible() && placeHey()) sendHeyState();
      } },
      { type: 'separator' },
      { label: tr('main.bubbleHide'), click: () => {
        save({ bubble: false });
        update();
      } },
    ]).popup({ window: win });
  });

  return {
    start() {
      update();
      timer = setInterval(update, POLL_MS);
    },
    stop() {
      clearInterval(timer);
      stopLook();
      clearTimeout(heyTimer);
      if (heyWin && !heyWin.isDestroyed()) heyWin.destroy();
      if (win && !win.isDestroyed()) win.destroy();
    },
    update,
    /**
     * Dónde está el compañero en pantalla (aunque esté oculto o desactivado): esquina y tamaño de su
     * ventana, y el margen transparente hasta el botón visible (44 px en el centro).
     */
    anchor() {
      let pos;
      if (win && !win.isDestroyed()) {
        const [x, y] = win.getPosition();
        pos = { x, y };
      } else {
        const s = getSettings();
        pos = clampPos(s.bubblePos && s.bubbleSize === SIZE ? s.bubblePos : defaultPos());
      }
      return { ...pos, size: SIZE, inset: (SIZE - 44) / 2 };
    },
    /**
     * Arky AI respondió mientras estaba oculto: punto de aviso en el botón (se quita al abrir Arky AI)
     * y el globo "¡Hey!" en cuanto el compañero esté a la vista.
     */
    setUnread(v) {
      unread = Boolean(v);
      heyPending = unread;
      if (!unread) hideHey();
      sendState();
      update();
    },
    /** Arky AI está respondiendo (aunque esté oculto): el compañero se pone a pensar hasta que termine. */
    setThinking(v) {
      if (thinking === Boolean(v)) return;
      thinking = Boolean(v);
      sendState();
    },
    /** Idioma, atajo o ajustes cambiados: refresca los textos. */
    refresh() {
      sendState();
      if (heyVisible()) sendHeyState();
    },
  };
}

module.exports = { createBubble };
