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

// Idioma de la IA: contesta en el idioma en que le escriben (el de la app si no se sabe) y da los nombres del juego
// en el idioma del cliente. Antes decía «español por defecto» y pedía los nombres en español aunque el juego fuera en
// inglés, y a un jugador que escribía en inglés le contestaba en español.
const { buildSystemPrompt } = require('../electron/prompt.cjs');
const enPrompt = buildSystemPrompt({}, 'datos', '', { lang: 'en', gameLocale: 'enUS' });
assert.match(enPrompt, /Always reply in the language the player writes to you in/);
assert.match(enPrompt, /reply in English, the language they use Arky in/);
assert.match(enPrompt, /Su juego está en inglés \(enUS\): usa los nombres de misiones, PNJ, zonas y objetos en inglés/);
assert.match(enPrompt, /Remember: reply in the language the player writes to you in/);
assert.ok(enPrompt.trimEnd().endsWith('(English if you cannot tell).'), 'el recordatorio va al final, detrás de los datos');
assert.doesNotMatch(enPrompt, /español por defecto|en español cuando los conozcas|\{\{/);
const esPrompt = buildSystemPrompt({}, '', '', { lang: 'es', gameLocale: 'esMX' });
assert.match(esPrompt, /Responde siempre en el idioma en que te escriba el jugador/);
assert.match(esPrompt, /responde en español, que es el idioma en que usa Arky/);
assert.match(esPrompt, /Su juego está en español \(esMX\).*entre paréntesis el nombre en inglés/);
assert.ok(esPrompt.trimEnd().endsWith('Recuerda: responde en el idioma en que te escriba el jugador.'));
// Sin decir nada: la app en español y, sin saber el cliente, los nombres en el idioma de la respuesta.
const plain = buildSystemPrompt({}, '', '');
assert.match(plain, /responde en español/);
assert.match(plain, /nombres de misiones, PNJ y zonas en el idioma en que respondas/);
assert.match(buildSystemPrompt({}, '', '', { gameLocale: 'deDE' }), /Su juego está en alemán \(deDE\).*aunque la conversación sea en otro idioma/);

console.log(`i18n OK: ${esKeys.length} claves × ${Object.keys(langs).length} idiomas, ${used} usos en el proceso principal`);
