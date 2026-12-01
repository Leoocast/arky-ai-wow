// Pruebas del aviso de versión nueva (electron/updates.cjs) con un electron-updater de mentira.
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdates, RELEASES_URL, FEED, FIRST_CHECK_MS, CHECK_EVERY_MS } = require('../electron/updates.cjs');
const pkg = require('../package.json');

function fakeUpdater({ checkFails = false, downloadFails = false } = {}) {
  const u = new EventEmitter();
  u.calls = { check: 0, download: 0, install: [], feed: [] };
  u.setFeedURL = (feed) => u.calls.feed.push(feed);
  u.checkForUpdates = async () => {
    u.calls.check++;
    if (checkFails) {
      u.emit('error', new Error('sin red'));
      throw new Error('sin red');
    }
    u.emit('update-available', { version: '1.0.0-beta.13' });
  };
  u.downloadUpdate = async () => {
    u.calls.download++;
    if (downloadFails) throw new Error('se cortó');
    u.emit('download-progress', { percent: 12.7 });
    u.emit('download-progress', { percent: 12.9 }); // mismo entero: no cambia el estado
    u.emit('download-progress', { percent: 100 });
    u.emit('update-downloaded', { version: '1.0.0-beta.13' });
  };
  u.quitAndInstall = (...args) => u.calls.install.push(args);
  return u;
}

function setup(opts = {}, portable = false) {
  const updater = fakeUpdater(opts);
  const states = [];
  const opened = [];
  const timers = { timeouts: [], intervals: [] };
  const updates = createUpdates({
    updater,
    portable,
    onState: (s) => states.push(s),
    openUrl: (url) => opened.push(url),
    timers: {
      setTimeout: (fn, ms) => timers.timeouts.push({ fn, ms }),
      setInterval: (fn, ms) => timers.intervals.push({ fn, ms }),
    },
  });
  return { updater, updates, states, opened, timers };
}

(async () => {
  // ---- Ajustes de electron-updater: nada automático, y solo la versión marcada como Latest ----
  {
    const { updater, updates, timers } = setup();
    // La portable no lleva resources/app-update.yml: dónde mirar se le dice siempre.
    assert.deepEqual(updater.calls.feed, [{ provider: 'github', owner: 'Leoocast', repo: 'arky-wow' }]);
    assert.equal(updater.autoDownload, false, 'no descarga sin pulsar');
    assert.equal(updater.autoInstallOnAppQuit, false, 'no instala al salir');
    assert.equal(updater.allowPrerelease, false, 'la versión marcada como Latest, aunque sea beta');
    assert.equal(updater.allowDowngrade, false);
    assert.equal(updates.getState().status, 'none');
    updates.start();
    assert.deepEqual(timers.timeouts.map((t) => t.ms), [FIRST_CHECK_MS], 'primera vuelta poco después de abrir');
    assert.deepEqual(timers.intervals.map((t) => t.ms), [CHECK_EVERY_MS], 'y luego cada 6 horas');
    assert.equal(updater.calls.check, 0, 'start() no mira nada al momento');
    await timers.timeouts[0].fn();
    assert.equal(updater.calls.check, 1);
    assert.equal(updates.getState().status, 'available');
  }

  // ---- Instalada: aviso, descarga con su porcentaje y a instalar en silencio, abriéndose después ----
  {
    const { updater, updates, states } = setup();
    assert.deepEqual(await updates.install(), { ok: false }, 'sin versión nueva no hace nada');
    await updates.check();
    assert.deepEqual(updates.getState(), { status: 'available', version: '1.0.0-beta.13', portable: false });
    const res = await updates.install();
    assert.deepEqual(res, { ok: true });
    assert.equal(updater.calls.download, 1);
    assert.deepEqual(
      states.map((s) => (s.status === 'downloading' ? `downloading ${s.percent}` : s.status)),
      ['available', 'downloading 0', 'downloading 12', 'downloading 100', 'installing'],
    );
    assert.deepEqual(updater.calls.install, [[true, true]], 'quitAndInstall(silencioso, abrir después)');
    // Mientras se instala, otra vuelta no cambia nada.
    await updates.check();
    assert.equal(updater.calls.check, 1, 'no mira mientras instala');
    assert.equal(updates.getState().status, 'installing');
  }

  // ---- La descarga falla: el aviso vuelve a estar disponible y se dice por qué ----
  {
    const { updates } = setup({ downloadFails: true });
    await updates.check();
    const res = await updates.install();
    assert.equal(res.ok, false);
    assert.equal(res.error, 'se cortó');
    assert.equal(updates.getState().status, 'available');
  }

  // ---- check() dice qué encontró (lo usa la versión de la barra de arriba al pulsarla) ----
  {
    const { updates } = setup();
    assert.deepEqual(await updates.check(), { status: 'available' });
    const quiet = setup();
    quiet.updater.checkForUpdates = async () => {
      quiet.updater.emit('update-not-available', { version: '1.0.0-beta.12' });
    };
    assert.deepEqual(await quiet.updates.check(), { status: 'none' });
    const failing = setup({ checkFails: true });
    failing.updater.checkForUpdates = async () => {
      throw new Error('Cannot find latest.yml in the latest release artifacts\nHttpError: 404\n  at ...');
    };
    assert.deepEqual(await failing.updates.check(), {
      status: 'error',
      error: 'Cannot find latest.yml in the latest release artifacts',
    }, 'el error, en una línea');
  }

  // ---- Sin red: ni se cae ni enseña nada ----
  {
    const { updater, updates, states } = setup({ checkFails: true });
    assert.equal((await updates.check()).status, 'error');
    assert.equal(updates.getState().status, 'none');
    assert.equal(states.length, 0);
    assert.doesNotThrow(() => updater.emit('error', new Error('otro')), 'los «error» de electron-updater tienen oyente');
  }

  // ---- Ya no hay versión nueva (p. ej. se quitó el release): el aviso se va ----
  {
    const { updater, updates } = setup();
    await updates.check();
    updater.emit('update-not-available', {});
    assert.equal(updates.getState().status, 'none');
  }

  // ---- Portable: abre la página del release, no descarga el instalador ----
  {
    const { updater, updates, opened } = setup({}, true);
    await updates.check();
    assert.equal(updates.getState().portable, true);
    assert.deepEqual(await updates.install(), { ok: true, opened: true });
    assert.deepEqual(opened, [RELEASES_URL]);
    assert.equal(updater.calls.download, 0, 'la portable no se actualiza con el instalador');
    assert.equal(updates.getState().status, 'available');
  }

  // ---- package.json: los releases salen de Leoocast/arky-wow y electron-updater va dentro de la app ----
  assert.equal(RELEASES_URL, 'https://github.com/Leoocast/arky-wow/releases/latest');
  assert.deepEqual(pkg.build.publish, [{ provider: 'github', owner: 'Leoocast', repo: 'arky-wow' }]);
  assert.deepEqual(pkg.build.publish[0], FEED, 'la instalada y la portable miran en el mismo sitio');
  assert.ok(pkg.dependencies['electron-updater'], 'electron-updater en dependencies (no en devDependencies)');

  console.log('OK: todas las pruebas de versiones nuevas pasaron');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
