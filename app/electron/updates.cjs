// Versiones nuevas de Arky: la app mira en GitHub si hay una más nueva que la suya y la interfaz la ofrece en la
// barra de arriba, a la izquierda de «Conectado» (o de «Sin IA»), junto a la versión que se tiene. Mira al abrir
// (a los 15 s), cada 6 horas y cuando se pulsa esa versión.
//
// Solo cuenta la versión marcada como «Latest» en los releases de Leoocast/arky-wow (las compila GitHub Actions:
// .github/workflows/build.yml de ese repo, que sube también el latest.yml con el SHA-512 del instalador).
// - Instalada: al pulsar, electron-updater descarga el instalador y comprueba su SHA-512; Arky se cierra, se instala
//   en silencio encima (en la misma carpeta, con los datos donde estaban) y se vuelve a abrir sola.
// - Portable: abre la página del release para bajar el zip nuevo, que se descomprime encima (la carpeta «datos»
//   se queda). electron-updater no sabe actualizar un zip: instalaría la versión con instalador.
// En desarrollo (sin empaquetar) no mira nada; con --dev y ARKY_FAKE_UPDATE=<versión> finge una para ver el aviso.

const RELEASES_URL = 'https://github.com/Leoocast/arky-wow/releases/latest';
// Dónde mira. electron-builder lo deja también en resources/app-update.yml, pero solo en la instalada (el zip no lo
// lleva): así la portable también sabe dónde mirar.
const FEED = { provider: 'github', owner: 'Leoocast', repo: 'arky-wow' };
const FIRST_CHECK_MS = 15 * 1000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * updater: el autoUpdater de electron-updater (o uno falso en las pruebas).
 * onState(state): cada vez que cambia. state.status: 'none' | 'available' | 'downloading' | 'installing'.
 */
function createUpdates({ updater, portable, onState, openUrl, timers = { setTimeout, setInterval } }) {
  let state = { status: 'none' };
  const set = (next) => {
    state = next;
    onState(state);
  };
  const busy = () => state.status === 'downloading' || state.status === 'installing';

  updater.setFeedURL?.(FEED);
  updater.autoDownload = false; // solo cuando se pulsa el aviso
  updater.autoInstallOnAppQuit = false;
  // Las versiones son «1.0.0-beta.N»: sin esto, electron-updater miraría el último release de la lista, esté o no
  // marcado como Latest. Así cuenta el que se marcó como Latest al publicarlo.
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  updater.logger = null;

  updater.on('update-available', (info) => {
    if (busy()) return;
    set({ status: 'available', version: String(info.version), portable: Boolean(portable) });
  });
  updater.on('update-not-available', () => {
    if (!busy()) set({ status: 'none' });
  });
  updater.on('download-progress', (p) => {
    if (state.status !== 'downloading') return;
    const percent = Math.max(0, Math.min(100, Math.floor(Number(p?.percent) || 0)));
    if (percent !== state.percent) set({ ...state, percent });
  });
  updater.on('update-downloaded', () => {
    set({ status: 'installing', version: state.version, portable: false });
    // En silencio y que se vuelva a abrir al terminar (el instalador la abre con --updated).
    updater.quitAndInstall(true, true);
  });
  // Sin esto, un error (sin red, sin release) tiraría el proceso: EventEmitter lanza los 'error' sin oyente.
  updater.on('error', () => {});

  /** Mira si hay una versión nueva. status: 'available' | 'none' | 'error' (con error: qué pasó, en una línea), o
   *  'downloading' / 'installing' si ya está en ello. Las vueltas solas no dicen nada si falla (sin red, sin release):
   *  se vuelve a mirar en la siguiente. Lo usa también la versión de la barra de arriba al pulsarla. */
  async function check() {
    if (busy()) return { status: state.status };
    try {
      await updater.checkForUpdates();
      return { status: state.status === 'available' ? 'available' : 'none' };
    } catch (e) {
      return { status: 'error', error: String(e?.message || e).split('\n')[0] };
    }
  }

  async function install() {
    if (state.status !== 'available') return { ok: false };
    if (state.portable) {
      openUrl(RELEASES_URL);
      return { ok: true, opened: true };
    }
    const { version } = state;
    set({ status: 'downloading', version, portable: false, percent: 0 });
    try {
      await updater.downloadUpdate();
      return { ok: true };
    } catch (e) {
      set({ status: 'available', version, portable: false });
      return { ok: false, error: e?.message || String(e) };
    }
  }

  function start() {
    timers.setTimeout(check, FIRST_CHECK_MS);
    timers.setInterval(check, CHECK_EVERY_MS);
  }

  return { start, check, install, getState: () => state };
}

/** Un updater de mentira para ver el aviso en desarrollo: dice que hay `version` y «descarga» en unos segundos.
 *  Con 'none' dice que no hay ninguna nueva y con 'error' falla, para ver lo que sale al pulsar la versión. */
function fakeUpdater(version) {
  const { EventEmitter } = require('node:events');
  const u = new EventEmitter();
  u.checkForUpdates = async () => {
    if (version === 'error') throw new Error('Sin conexión (prueba)');
    if (version === 'none') u.emit('update-not-available', {});
    else u.emit('update-available', { version });
  };
  u.downloadUpdate = async () => {
    for (let percent = 0; percent <= 100; percent += 10) {
      u.emit('download-progress', { percent });
      await new Promise((r) => setTimeout(r, 300));
    }
    u.emit('update-downloaded', { version });
  };
  u.quitAndInstall = () => {};
  return u;
}

module.exports = { createUpdates, fakeUpdater, RELEASES_URL, FEED, FIRST_CHECK_MS, CHECK_EVERY_MS };
