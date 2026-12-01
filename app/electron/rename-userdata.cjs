// Paso de los datos de la app desde su nombre anterior («Arky AI», hasta la Beta 11) a Arky.
//
// Electron guarda los datos en %APPDATA%\<productName>: al cambiar el nombre, la carpeta pasa de %APPDATA%\Arky AI a
// %APPDATA%\Arky. Ahí está todo lo del jugador: ajustes (con la clave de API cifrada), la sesión de ChatGPT (cifrada), la
// memoria, el Diario, las imágenes, los iconos, las texturas del juego y los chats (en el Local Storage de Chromium). Lo
// cifrado se sigue pudiendo leer porque la clave con la que Chromium cifra ("Local State") está dentro de la carpeta.
//
// La primera vez que arranca Arky se MUEVE la carpeta entera (renombrarla es instantáneo y no duplica los cientos de MB
// de texturas e iconos): con el mismo programa y otro nombre, no tiene sentido dejar una copia con el nombre antiguo. Si
// la nueva ya existe, no se toca nada.
//
// Tiene que ir antes de cualquier app.getPath('userData') y de requestSingleInstanceLock(): los dos crean la carpeta.
const fs = require('node:fs');
const path = require('node:path');

const OLD_DIR_NAME = 'Arky AI';

/**
 * ¿Hay una app abierta con esa carpeta? Chromium tiene abierto su "lockfile" sin dejar que nadie más escriba en él (y lo
 * borra al cerrarse), así que si no se puede abrir para escribir, está en uso.
 */
function folderInUse(dir) {
  const lock = path.join(dir, 'lockfile');
  if (!fs.existsSync(lock)) return false;
  try {
    fs.closeSync(fs.openSync(lock, 'r+'));
    return false;
  } catch (err) {
    return ['EBUSY', 'EPERM', 'EACCES'].includes(err.code);
  }
}

/**
 * Mueve %APPDATA%\Arky AI a %APPDATA%\Arky si la nueva todavía no existe.
 * Ojo: app.getPath('userData') CREA la carpeta si no existe (comprobado con Electron 45), así que la ruta nueva se
 * calcula a mano (appData + nombre de la app, que es lo que usa Electron).
 * Si la versión anterior está abierta o no se puede mover, esta vez se usan los datos donde están (mejor eso que
 * arrancar vacío) y se vuelve a intentar en el próximo arranque.
 * @returns {'moved' | 'exists' | 'no-old' | 'in-use' | 'failed'}  'no-old': no hay datos con el nombre anterior
 */
function moveOldUserData(app, { log = console } = {}) {
  const appData = app.getPath('appData');
  const to = path.join(appData, app.getName());
  const from = path.join(appData, OLD_DIR_NAME);
  if (fs.existsSync(to)) return 'exists';
  if (!fs.existsSync(from)) return 'no-old';
  if (folderInUse(from)) {
    log.warn(`[Arky] La versión anterior (Arky AI) está abierta: se usan sus datos de ${from}.`);
    app.setPath('userData', from);
    return 'in-use';
  }
  try {
    fs.renameSync(from, to);
  } catch (err) {
    log.warn(`[Arky] No se pudieron mover los datos de ${from} a ${to}: ${err.message}`);
    app.setPath('userData', from);
    return 'failed';
  }
  log.log(`[Arky] Datos movidos de ${from} a ${to}.`);
  return 'moved';
}

module.exports = { moveOldUserData, folderInUse, OLD_DIR_NAME };
