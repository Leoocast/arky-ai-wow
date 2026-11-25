// Comprueba las traducciones: mismas claves y mismos {marcadores} en todos los idiomas, y que las claves
// usadas en el proceso principal (tr('…')) existen. Las del renderer las comprueba TypeScript.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const langs = { es: require('../i18n/es.json'), en: require('../i18n/en.json') };

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else flatten(v, key, out);
  }
  return out;
}

const flat = Object.fromEntries(Object.entries(langs).map(([l, d]) => [l, flatten(d)]));
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

const esKeys = Object.keys(flat.es).sort();
for (const [lang, dict] of Object.entries(flat)) {
  assert.deepEqual(Object.keys(dict).sort(), esKeys, `${lang}: claves distintas de es`);
  for (const k of esKeys) {
    assert.ok(dict[k].trim(), `${lang}: ${k} vacío`);
    assert.equal(placeholders(dict[k]), placeholders(flat.es[k]), `${lang}: marcadores distintos en ${k}`);
  }
}

// Claves del proceso principal.
const electronDir = path.join(root, 'electron');
let used = 0;
for (const file of fs.readdirSync(electronDir).filter((f) => f.endsWith('.cjs'))) {
  const src = fs.readFileSync(path.join(electronDir, file), 'utf8');
  for (const m of src.matchAll(/\btr\('([\w.]+)'/g)) {
    assert.ok(flat.es[m[1]] != null, `${file}: la clave ${m[1]} no existe`);
    used++;
  }
}

// tr() del proceso principal: idioma, interpolación y respaldo.
const i18n = require('../electron/i18n.cjs');
assert.equal(i18n.resolveLang('auto', 'esMX', 'en-US'), 'es');
assert.equal(i18n.resolveLang('auto', 'enUS', 'es-ES'), 'en');
assert.equal(i18n.resolveLang('auto', '', 'es-419'), 'es');
assert.equal(i18n.resolveLang('auto', '', 'de-DE'), 'en');
assert.equal(i18n.resolveLang('en', 'esES', 'es-ES'), 'en');
i18n.setLang('en');
assert.equal(i18n.tr('main.hotkeyBusy', { next: 'F1', prev: 'Alt+Q' }).includes('"F1"'), true);
assert.equal(i18n.tr('main.trayQuit'), langs.en.main.trayQuit);
assert.equal(i18n.tr('no.such.key'), 'no.such.key');
i18n.setLang('es');
assert.equal(i18n.tr('main.trayQuit'), 'Salir');

console.log(`i18n OK: ${esKeys.length} claves × ${Object.keys(langs).length} idiomas, ${used} usos en el proceso principal`);
