// Prueba la pregunta antes de abrir enlaces externos (electron/external-links.cjs), con un diálogo falso.
// Uso: node scripts/test-links.cjs
const assert = require('node:assert/strict');
const { createLinkOpener, parseLink, siteOf, isDownload, cleanSites } = require('../electron/external-links.cjs');
const { tr, setLang } = require('../electron/i18n.cjs');

async function main() {
  setLang('es');

  // Solo http(s).
  for (const bad of ['javascript:alert(1)', 'file:///C:/Windows/System32/calc.exe', 'mailto:a@b.c', 'no es url', '', null]) {
    assert.equal(parseLink(bad), null, String(bad));
  }
  assert.equal(parseLink('https://www.wowhead.com/forever').href, 'https://www.wowhead.com/forever');

  // El sitio que se enseña es el real, no el que aparenta.
  const site = (u) => siteOf(parseLink(u));
  assert.equal(site('https://www.wowhead.com/forever/item=19019'), 'wowhead.com');
  assert.equal(site('https://wowhead.com@descargas-gratis.ru/addon'), 'descargas-gratis.ru', 'usuario@host');
  assert.equal(site('https://www.wowhead.com.descargas.ru/x'), 'wowhead.com.descargas.ru');
  assert.match(site('https://wоwhead.com/'), /^xn--/, 'una "о" cirílica sale en punycode');
  assert.equal(site('http://localhost:5173/'), 'localhost:5173');

  // Descargas directas.
  const dl = (u) => isDownload(parseLink(u));
  assert.equal(dl('https://x.com/Questie-Forever.zip'), true);
  assert.equal(dl('https://x.com/setup.EXE?ref=wow'), true);
  assert.equal(dl('https://x.com/addon%2Eexe'), true, 'extensión escrita con %2E');
  assert.equal(dl('https://x.com/files/arky.msi/'), true);
  assert.equal(dl('https://www.wowhead.com/forever/item=19019/fang-of-the-faceless'), false);
  assert.equal(dl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), false);
  assert.equal(dl('https://x.com/%E0%A4%A'), false, 'ruta con % rotos no rompe');

  assert.deepEqual(cleanSites(['wowhead.com', 'wowhead.com', 'localhost:5173', 'Mal Sitio', 3, '../x']), ['wowhead.com', 'localhost:5173']);
  assert.deepEqual(cleanSites('wowhead.com'), []);

  // Flujo con diálogo y navegador falsos.
  let trusted = [];
  let answer = { response: 0, checkboxChecked: false };
  const asked = [];
  const opened = [];
  const win = { isDestroyed: () => false };
  let parentWin = null;
  const dialog = {
    showMessageBox: async (...args) => {
      const options = args.length === 2 ? args[1] : args[0];
      asked.push({ parent: args.length === 2 ? args[0] : null, options });
      return answer;
    },
  };
  const shell = { openExternal: async (u) => opened.push(u) };
  const links = createLinkOpener({
    dialog,
    shell,
    tr,
    getTrusted: () => trusted,
    setTrusted: (s) => (trusted = s),
    parent: () => parentWin,
  });

  // 1. Se pregunta enseñando el sitio y la dirección completa; "Abrir" abre.
  assert.equal(await links.open('https://www.wowhead.com/forever/item=19019'), true);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].options.message, '¿Abrir wowhead.com en tu navegador?');
  assert.match(asked[0].options.detail, /^https:\/\/www\.wowhead\.com\/forever\/item=19019\n/);
  assert.equal(asked[0].options.type, 'question');
  assert.equal(asked[0].options.defaultId, 0);
  assert.equal(asked[0].options.cancelId, 1);
  assert.equal(asked[0].options.checkboxLabel, 'No volver a preguntar para wowhead.com');
  assert.deepEqual(opened, ['https://www.wowhead.com/forever/item=19019']);

  // 2. "Cancelar" no abre nada.
  answer = { response: 1, checkboxChecked: true };
  assert.equal(await links.open('https://descargas-gratis.ru/questie'), false);
  assert.equal(opened.length, 1);
  assert.deepEqual(trusted, [], 'cancelar con la casilla marcada no guarda el sitio');

  // 3. "No volver a preguntar": la próxima vez se abre directo (también con y sin www.).
  answer = { response: 0, checkboxChecked: true };
  parentWin = win;
  await links.open('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(asked.at(-1).parent, win, 'sale sobre la ventana de Arky AI si está a la vista');
  assert.deepEqual(trusted, ['youtube.com']);
  const before = asked.length;
  assert.equal(await links.open('https://youtube.com/watch?v=abcdefghijk'), true);
  assert.equal(asked.length, before, 'sitio de confianza: sin pregunta');
  assert.equal(opened.at(-1), 'https://youtube.com/watch?v=abcdefghijk');

  // 4. Una descarga directa se pregunta siempre (aunque el sitio sea de confianza), con aviso y sin casilla;
  //    Intro cancela.
  trusted = ['youtube.com', 'x.com'];
  answer = { response: 1, checkboxChecked: false };
  assert.equal(await links.open('https://x.com/Questie.zip'), false);
  const d = asked.at(-1).options;
  assert.equal(d.type, 'warning');
  assert.equal(d.message, 'Este enlace descarga un archivo de x.com');
  assert.match(d.detail, /CurseForge, Wago, WoWInterface/);
  assert.equal(d.defaultId, 1);
  assert.equal('checkboxLabel' in d, false);
  assert.deepEqual(d.buttons, ['Abrir de todas formas', 'Cancelar']);

  // 5. Lo que no es http(s) ni se pregunta ni se abre.
  const n = asked.length;
  assert.equal(await links.open('file:///C:/Windows/System32/calc.exe'), false);
  assert.equal(await links.open('javascript:alert(1)'), false);
  assert.equal(asked.length, n);

  // 6. Varios clics seguidos mientras ya se pregunta: una sola pregunta.
  let release;
  dialog.showMessageBox = (...args) => {
    asked.push({ options: args.at(-1) });
    return new Promise((r) => (release = () => r({ response: 1, checkboxChecked: false })));
  };
  const first = links.open('https://otro-sitio.com/');
  assert.equal(await links.open('https://otro-sitio.com/'), false);
  assert.equal(asked.length, n + 1);
  release();
  assert.equal(await first, false);

  // 7. Direcciones larguísimas se recortan en la pregunta.
  dialog.showMessageBox = async (...args) => {
    asked.push({ options: args.at(-1) });
    return { response: 1 };
  };
  await links.open(`https://largo.com/${'a'.repeat(2000)}`);
  assert.ok(asked.at(-1).options.detail.split('\n')[0].length <= 301);

  // 7b. Con Arky AI oculto: la pregunta sale sobre una ventana de apoyo, que se cierra al responder.
  const hosts = [];
  const hidden = createLinkOpener({
    dialog,
    shell,
    tr,
    getTrusted: () => [],
    setTrusted: () => {},
    parent: () => null,
    createHost: () => {
      const h = { destroyed: false, isDestroyed: () => h.destroyed, destroy: () => (h.destroyed = true) };
      hosts.push(h);
      return h;
    },
  });
  dialog.showMessageBox = async (...args) => {
    asked.push({ parent: args.length === 2 ? args[0] : null, options: args.at(-1) });
    return { response: 0 };
  };
  assert.equal(await hidden.open('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(hosts.length, 1);
  assert.equal(asked.at(-1).parent, hosts[0]);
  assert.equal(hosts[0].destroyed, true, 'la ventana de apoyo se cierra');
  dialog.showMessageBox = async () => {
    throw new Error('falló el diálogo');
  };
  await assert.rejects(hidden.open('https://otro.com/'), /falló el diálogo/);
  assert.equal(hosts[1].destroyed, true, 'también si el diálogo falla');
  dialog.showMessageBox = async (...args) => {
    asked.push({ options: args.at(-1) });
    return { response: 1 };
  };

  // 8. En inglés.
  setLang('en');
  await links.open('https://www.curseforge.com/wow/addons/questie');
  assert.equal(asked.at(-1).options.message, 'Open curseforge.com in your browser?');
  setLang('es');

  console.log('OK: todas las pruebas de enlaces externos pasaron');
}

main().catch((err) => {
  console.error('FALLO:', err);
  process.exitCode = 1;
});
