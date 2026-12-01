// Prueba la versión portable (electron/portable.cjs y electron-builder.zip.cjs): con una carpeta «datos» junto al .exe,
// la app guarda ahí sus datos; sin ella (la instalada) o en desarrollo, en %APPDATA% como siempre.
// Uso: node scripts/test-portable.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DATA_DIR, portableDataDir, usePortableData } = require('../electron/portable.cjs');

function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-portable-'));
  try {
    const exe = path.join(tmp, 'Arky.exe');

    // Sin la carpeta: la instalada
    assert.equal(portableDataDir({ isPackaged: true, execPath: exe }), null, 'sin carpeta «datos» no es la portable');

    // «datos» como archivo y no como carpeta: tampoco
    fs.writeFileSync(path.join(tmp, DATA_DIR), '');
    assert.equal(portableDataDir({ isPackaged: true, execPath: exe }), null, 'un archivo «datos» no cuenta');
    fs.rmSync(path.join(tmp, DATA_DIR));

    // Con la carpeta: la portable, y los datos van ahí
    fs.mkdirSync(path.join(tmp, DATA_DIR));
    assert.equal(portableDataDir({ isPackaged: true, execPath: exe }), path.join(tmp, DATA_DIR));

    // En desarrollo (el .exe es el de Electron) nunca, aunque haya carpeta
    assert.equal(portableDataDir({ isPackaged: false, execPath: exe }), null, 'en desarrollo no es la portable');

    // usePortableData solo cambia la carpeta de datos si es la portable
    const calls = [];
    const fakeApp = { isPackaged: false, setPath: (...a) => calls.push(a) };
    assert.equal(usePortableData(fakeApp), null);
    assert.equal(calls.length, 0, 'sin portable no se toca userData');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // La compilación del zip: zip, con la carpeta «datos» (que trae su LEEME) y con el nombre nuevo
  const zip = require('../electron-builder.zip.cjs');
  const pkg = require('../package.json');
  assert.equal(zip.win.target, 'zip');
  assert.ok(zip.extraFiles.some((f) => f.to === DATA_DIR && f.from === 'build/portable'), 'el zip trae la carpeta «datos»');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'build', 'portable', 'LEEME.txt')), 'la carpeta «datos» lleva su LEEME (sin archivos no entra en el zip)');
  assert.equal(zip.productName, 'Arky', 'en el zip, el programa es Arky.exe');
  assert.deepEqual(zip.extraResources, pkg.build.extraResources, 'el zip trae el addon como el instalador');
  assert.ok(!pkg.build.extraFiles?.some((f) => f.to === DATA_DIR), 'el instalador no trae la carpeta «datos»');
  for (const name of [zip.win.artifactName, pkg.build.nsis.artifactName]) {
    assert.match(name, /^Arky-/);
    assert.ok(!name.includes('AI'), `sin el nombre antiguo: ${name}`);
  }

  console.log('OK: todas las pruebas de la versión portable pasaron');
}

try {
  main();
} catch (err) {
  console.error('FALLO:', err);
  process.exitCode = 1;
}
