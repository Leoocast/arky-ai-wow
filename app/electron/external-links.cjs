// Enlaces que se abren en el navegador (los de las respuestas de la IA, los del reproductor de YouTube…).
//
// Antes de abrir uno se pregunta, enseñando el sitio real al que lleva: el texto de un enlace puede decir
// "Descarga oficial" y llevar a cualquier otra parte (una página web puede colarle a la IA un enlace a un
// addon falso). Las descargas directas (.exe, .zip…) llevan un aviso más fuerte y se preguntan siempre.
// Con "No volver a preguntar para este sitio", ese sitio se abre directo a partir de entonces.

// Archivos que el navegador descargaría (programas, scripts y comprimidos).
const DOWNLOAD_EXT =
  /\.(exe|msi|msix|msixbundle|appx|appxbundle|bat|cmd|scr|pif|com|cpl|ps1|psm1|vbs|vbe|wsf|hta|jar|reg|lnk|dll|zip|rar|7z|tar|gz|iso|img|vhdx?)$/i;
const MAX_SITES = 50;
const MAX_URL_SHOWN = 300;

/** El enlace como URL si es http(s); null si no (file:, javascript:, mal formado…). */
function parseLink(raw) {
  try {
    const url = new URL(String(raw || ''));
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/**
 * Sitio que se enseña y se recuerda: el host sin "www." (con el puerto si no es el normal). Los dominios
 * con letras raras salen en punycode (xn--…), así no se cuela un "wowhead" escrito con letras parecidas.
 */
const siteOf = (url) => url.host.toLowerCase().replace(/^www\./, '');

/** ¿El enlace lleva a un archivo que se descargaría? */
function isDownload(url) {
  let file = url.pathname;
  try {
    file = decodeURIComponent(file);
  } catch {
    // ruta con % raros: se mira tal cual
  }
  return DOWNLOAD_EXT.test(file.replace(/\/+$/, ''));
}

/** Lista de sitios de confianza guardada: solo textos válidos, sin repetir. */
function cleanSites(list) {
  if (!Array.isArray(list)) return [];
  const ok = list.filter((s) => typeof s === 'string' && /^[a-z0-9.-]+(:\d+)?$/.test(s));
  return [...new Set(ok)].slice(-MAX_SITES);
}

/**
 * @param {object} o
 * @param {Electron.Dialog} o.dialog
 * @param {Electron.Shell} o.shell
 * @param {(key: string, vars?: object) => string} o.tr
 * @param {() => string[]} o.getTrusted          sitios que se abren sin preguntar
 * @param {(sites: string[]) => void} o.setTrusted
 * @param {() => Electron.BrowserWindow | null} [o.parent]  ventana sobre la que sale la pregunta
 * @param {() => Electron.BrowserWindow} [o.createHost]  si no hay ventana a la vista (Arky AI oculto), una de
 *   apoyo invisible y siempre encima que se cierra al responder: sin padre, la pregunta saldría detrás del
 *   juego y de las ventanas siempre encima (el compañero, el mini reproductor).
 */
function createLinkOpener({ dialog, shell, tr, getTrusted, setTrusted, parent = () => null, createHost = null }) {
  let asking = false;

  /** Abre el enlace en el navegador si el jugador lo confirma. Devuelve true si se abrió. */
  async function open(raw) {
    const url = parseLink(raw);
    if (!url) return false;
    const site = siteOf(url);
    const download = isDownload(url);
    if (!download && cleanSites(getTrusted()).includes(site)) {
      await shell.openExternal(url.href);
      return true;
    }
    // Un clic repetido mientras ya se pregunta no abre otra ventana.
    if (asking) return false;
    asking = true;
    try {
      const shown = url.href.length > MAX_URL_SHOWN ? `${url.href.slice(0, MAX_URL_SHOWN)}…` : url.href;
      const options = {
        type: download ? 'warning' : 'question',
        title: 'Arky AI',
        message: tr(download ? 'links.downloadTitle' : 'links.openTitle', { site }),
        detail: `${shown}\n\n${tr(download ? 'links.downloadWarn' : 'links.openHint')}`,
        buttons: [tr(download ? 'links.downloadAnyway' : 'links.open'), tr('links.cancel')],
        // En una descarga, Intro cancela.
        defaultId: download ? 1 : 0,
        cancelId: 1,
        noLink: true,
        ...(download ? {} : { checkboxLabel: tr('links.trustSite', { site }) }),
      };
      let win = parent();
      let host = null;
      if ((!win || win.isDestroyed()) && createHost) win = host = createHost();
      let res;
      try {
        res = win && !win.isDestroyed() ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
      } finally {
        if (host && !host.isDestroyed()) host.destroy();
      }
      if (res.response !== 0) return false;
      if (res.checkboxChecked && !download) setTrusted(cleanSites([...cleanSites(getTrusted()), site]));
      await shell.openExternal(url.href);
      return true;
    } finally {
      asking = false;
    }
  }

  return { open };
}

/**
 * Ventana de apoyo para preguntar con Arky AI oculto: 1×1 px, transparente y siempre encima, en el centro
 * de la pantalla donde está el ratón (la pregunta sale centrada sobre ella).
 * @param {{ BrowserWindow: typeof Electron.BrowserWindow, screen: Electron.Screen }} electron
 */
function createDialogHost({ BrowserWindow, screen }) {
  const { workArea: a } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const host = new BrowserWindow({
    x: Math.round(a.x + a.width / 2),
    y: Math.round(a.y + a.height / 2),
    width: 1,
    height: 1,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    alwaysOnTop: true,
    title: 'Arky AI',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  host.setAlwaysOnTop(true, 'screen-saver');
  host.show();
  // Por encima de las otras ventanas siempre encima (la pregunta sale justo encima de su dueña).
  host.moveTop();
  return host;
}

module.exports = { createLinkOpener, createDialogHost, parseLink, siteOf, isDownload, cleanSites };
