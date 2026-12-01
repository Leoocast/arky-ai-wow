// Versión portable (el zip de cada release): si al lado del .exe hay una carpeta «datos», la app guarda ahí todo lo
// suyo (ajustes, sesión, chats, memoria, Diario, imágenes…) en lugar de en %APPDATA%. Así la carpeta se puede llevar
// a otro PC con sus datos y no se mezcla con la versión instalada (cada una con su carpeta de datos, así que también
// cada una con su «una sola copia abierta»). El zip trae esa carpeta (electron-builder.zip.cjs); la instalada no.
// Para actualizar, se descomprime el zip nuevo encima: la carpeta «datos» se queda.
//
// Tiene que ir antes de cualquier app.getPath('userData') y de requestSingleInstanceLock().
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = 'datos';

/** La carpeta «datos» junto al .exe, o null si no la hay (o en desarrollo, donde el .exe es el de Electron). */
function portableDataDir({ isPackaged, execPath }) {
  if (!isPackaged) return null;
  const dir = path.join(path.dirname(execPath), DATA_DIR);
  try {
    return fs.statSync(dir).isDirectory() ? dir : null;
  } catch {
    return null;
  }
}

/** Si es la portable, los datos van a su carpeta. Devuelve esa carpeta (o null si es la instalada). */
function usePortableData(app) {
  const dir = portableDataDir({ isPackaged: app.isPackaged, execPath: process.execPath });
  if (dir) app.setPath('userData', dir);
  return dir;
}

module.exports = { DATA_DIR, portableDataDir, usePortableData };
