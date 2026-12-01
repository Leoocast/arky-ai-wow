// Prueba el paso de los datos desde el nombre anterior de la app («Arky AI») a Arky (electron/rename-userdata.cjs),
// siempre en carpetas temporales (nunca toca %APPDATA%): la carpeta se mueve entera una sola vez y, si la versión
// anterior está abierta o no se puede mover, esa vez se usan los datos donde están.
// Uso: node scripts/test-rename-userdata.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { moveOldUserData } = require('../electron/rename-userdata.cjs');

/** Lista de archivos (ruta relativa -> contenido) de una carpeta. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(dir, p).split(path.sep).join('/')] = fs.readFileSync(p, 'hex');
    }
  };
  walk(dir);
  return out;
}

/** Carpeta de datos falsa con lo mismo que tiene la de verdad (contenido inventado). */
function fakeUserData(dir) {
  const files = {
    'settings.json': JSON.stringify({ apiKeyEnc: 'djEwAAAA-cifrado-de-prueba', hotkey: 'Alt+Q' }),
    'chatgpt-auth.json': JSON.stringify({ enc: 'djEwBBBB-cifrado-de-prueba' }),
    'Local State': JSON.stringify({ os_crypt: { encrypted_key: 'RFBBUEk-clave-de-prueba' } }),
    'memory.json': '[]',
    'Local Storage/leveldb/000003.log': Buffer.from([0, 1, 2, 3, 250, 251]),
    'Local Storage/leveldb/CURRENT': 'MANIFEST-000001\n',
    'images/abc.jpg': Buffer.from('imagen'),
    'wow-textures/coin-gold.png': Buffer.from('moneda'),
    lockfile: '', // de una sesión anterior que ya terminó (no está en uso)
  };
  for (const [rel, data] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), data);
  }
}

/** Una app de Electron de mentira: anota los setPath y no deja pedir userData (en Electron, crea la carpeta). */
function fakeApp(appData) {
  const setPaths = [];
  return {
    setPaths,
    getPath: (name) => {
      if (name === 'appData') return appData;
      throw new Error(`no se debe pedir getPath('${name}'): en Electron crea la carpeta`);
    },
    getName: () => 'Arky',
    setPath: (name, p) => setPaths.push([name, p]),
  };
}

const quiet = { log() {}, warn() {} };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-nombre-'));
try {
  // ---- Primer arranque de Arky: la carpeta de «Arky AI» pasa a ser la de Arky, entera y sin copia ----
  const appData = path.join(root, 'Roaming');
  const from = path.join(appData, 'Arky AI');
  const to = path.join(appData, 'Arky');
  fakeUserData(from);
  const FORTY_DAYS_AGO = Date.now() - 40 * 86400000;
  fs.utimesSync(path.join(from, 'images/abc.jpg'), FORTY_DAYS_AGO / 1000, FORTY_DAYS_AGO / 1000);
  const before = snapshot(from);

  const app = fakeApp(appData);
  assert.equal(moveOldUserData(app, { log: quiet }), 'moved');
  assert.deepEqual(app.setPaths, [], 'la carpeta nueva es la de siempre de Electron: no hace falta setPath');
  assert.deepEqual(snapshot(to), before, 'está todo, también el Local State con la clave de lo cifrado');
  assert.equal(fs.existsSync(from), false, 'no queda ninguna carpeta «Arky AI»');
  assert.ok(
    Math.abs(fs.statSync(path.join(to, 'images/abc.jpg')).mtimeMs - FORTY_DAYS_AGO) < 1000,
    'se conservan las fechas (la limpieza de imágenes de más de 30 días depende de ellas)',
  );

  // ---- Siguientes arranques: la nueva ya existe y no se toca nada ----
  // (aunque vuelva a aparecer una «Arky AI», por ejemplo por abrir la Beta 11: la de Arky es la buena)
  fs.writeFileSync(path.join(to, 'settings.json'), '{"nuevo":true}');
  fs.mkdirSync(from);
  fs.writeFileSync(path.join(from, 'settings.json'), '{"viejo":true}');
  assert.equal(moveOldUserData(app, { log: quiet }), 'exists');
  assert.deepEqual(app.setPaths, []);
  assert.equal(fs.readFileSync(path.join(to, 'settings.json'), 'utf8'), '{"nuevo":true}', 'no se sobrescribe');
  assert.equal(fs.readFileSync(path.join(from, 'settings.json'), 'utf8'), '{"viejo":true}');

  // ---- Instalación nueva (o con datos de Nexo, que van aparte): no hay nada que mover ----
  const appData2 = path.join(root, 'Roaming2');
  fs.mkdirSync(appData2);
  const app2 = fakeApp(appData2);
  assert.equal(moveOldUserData(app2, { log: quiet }), 'no-old');
  assert.deepEqual(app2.setPaths, []);
  assert.deepEqual(fs.readdirSync(appData2), [], 'no crea ninguna carpeta');

  // ---- La versión anterior está abierta: esta vez se usan sus datos y no se mueve nada ----
  const appData3 = path.join(root, 'Roaming3');
  const from3 = path.join(appData3, 'Arky AI');
  fakeUserData(from3);
  const lock3 = path.join(from3, 'lockfile');
  const realOpen = fs.openSync;
  // Chromium abre su lockfile sin compartirlo; Node siempre comparte, así que se simula.
  fs.openSync = (p, ...rest) => {
    if (path.resolve(p) === path.resolve(lock3)) throw Object.assign(new Error('EBUSY (simulado)'), { code: 'EBUSY' });
    return realOpen(p, ...rest);
  };
  const app3 = fakeApp(appData3);
  const warnings3 = [];
  try {
    assert.equal(moveOldUserData(app3, { log: { log() {}, warn: (m) => warnings3.push(m) } }), 'in-use');
  } finally {
    fs.openSync = realOpen;
  }
  assert.deepEqual(app3.setPaths, [['userData', from3]]);
  assert.equal(fs.existsSync(path.join(appData3, 'Arky')), false);
  assert.match(warnings3[0], /abierta/);

  // Al cerrarla, el siguiente arranque ya la mueve.
  const app3b = fakeApp(appData3);
  assert.equal(moveOldUserData(app3b, { log: quiet }), 'moved');
  assert.ok(fs.existsSync(path.join(appData3, 'Arky', 'settings.json')));

  // ---- Si no se puede mover (un archivo abierto por otro programa): esta vez, los datos donde están ----
  const appData4 = path.join(root, 'Roaming4');
  const from4 = path.join(appData4, 'Arky AI');
  fakeUserData(from4);
  const before4 = snapshot(from4);
  const realRename = fs.renameSync;
  fs.renameSync = () => {
    throw Object.assign(new Error('EPERM: operation not permitted (simulado)'), { code: 'EPERM' });
  };
  const app4 = fakeApp(appData4);
  const warnings4 = [];
  try {
    assert.equal(moveOldUserData(app4, { log: { log() {}, warn: (m) => warnings4.push(m) } }), 'failed');
  } finally {
    fs.renameSync = realRename;
  }
  assert.deepEqual(app4.setPaths, [['userData', from4]]);
  assert.equal(fs.existsSync(path.join(appData4, 'Arky')), false, 'no queda una carpeta nueva a medias');
  assert.deepEqual(snapshot(from4), before4, 'la antigua sigue igual');
  assert.match(warnings4[0], /EPERM/);

  console.log('OK: todas las pruebas del paso de «Arky AI» a Arky pasaron');
} catch (err) {
  console.error('FALLO:', err);
  process.exitCode = 1;
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
