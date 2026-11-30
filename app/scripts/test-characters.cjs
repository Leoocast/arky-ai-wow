// Personajes: la lista del desplegable, ver otro personaje (y volver a seguir al juego cuando se entra con otro),
// el texto para la IA de un personaje que no es con el que se juega y de quién es cada chat antiguo.
// Uso: node scripts/test-characters.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const wow = require('../electron/wow-context.cjs');
const characters = require('../electron/characters.cjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-chars-'));
const wowPath = path.join(root, '_forever_');
const account = path.join(wowPath, 'WTF', 'Account', 'CUENTA');
const svFile = path.join(account, 'SavedVariables', 'ArkyAI.lua');
fs.mkdirSync(path.dirname(svFile), { recursive: true });
fs.mkdirSync(path.join(wowPath, 'Interface', 'AddOns', 'ArkyAI'), { recursive: true });
fs.writeFileSync(path.join(wowPath, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.toc'), '## Version: 1.0.6\n');
fs.writeFileSync(path.join(wowPath, 'Wow.exe'), '');

const at = (s) => Math.floor(new Date(s).getTime() / 1000);
const char = (name, surname, cls, level, zone, updated) => `{
    ["updated"] = ${updated},
    ["character"] = { ["name"] = "${name}", ["surname"] = "${surname}", ["class"] = "${cls}", ["classFile"] = "ROGUE", ["race"] = "No-muerto", ["level"] = ${level} },
    ["location"] = { ["zone"] = "${zone}" },
  }`;

function writeDb(last, extra = '') {
  fs.writeFileSync(
    svFile,
    `ArkyDB = {
  ["last"] = "${last}",
  ["chars"] = {
    ["Arky-Vieja"] = ${char('Arky', 'Vieja', 'Bruja', 25, 'Los Baldíos', at('2026-11-30T11:05:00'))},
    ["Arky-Nueva"] = ${char('Arky', 'Nueva', 'Pícara', 12, 'Claros de Tirisfal', at('2026-11-30T13:53:00'))},
  },
  ["huellas"] = {
    ["Arky-Vieja"] = { ["since"] = ${at('2026-11-20T10:00:00')}, ["dias"] = {
      ["2026-11-29"] = { ["t"] = 3600, ["ses"] = { { 36000, 39600 } } },
    } },
    ["Arky-Nueva"] = { ["since"] = ${at('2026-11-29T20:00:00')}, ["dias"] = {
      ["2026-11-29"] = { ["t"] = 7200, ["ses"] = { { 72000, 79200 } } },
      ["2026-11-30"] = { ["t"] = 600, ["ses"] = { { 43200, 43800 } } },
    } },
  },
${extra}}
`,
    'utf8',
  );
}

// ---- Lista y lectura de otro personaje ----
writeDb('Arky-Nueva');
const ctx = wow.readContext(svFile);
assert.equal(ctx.key, 'Arky-Nueva', 'sin pedir ninguno, el último con el que se jugó');
const summary = wow.summarize(ctx, svFile, Date.now());
assert.equal(summary.latest, true);
assert.deepEqual(
  summary.characters.map((c) => [c.key, c.last, c.level, c.zone]),
  [
    ['Arky-Nueva', true, 12, 'Claros de Tirisfal'],
    ['Arky-Vieja', false, 25, 'Los Baldíos'],
  ],
  'el último primero, luego del más reciente al más antiguo',
);
const other = wow.readContext(svFile, 'Arky-Vieja');
assert.equal(other.key, 'Arky-Vieja');
const otherSummary = wow.summarize(other, svFile, Date.now());
assert.equal(otherSummary.latest, false);
assert.equal(otherSummary.updatedAt, at('2026-11-30T11:05:00') * 1000, 'sus datos son de cuando se guardaron');
assert.equal(wow.readContext(svFile, 'Arky-NoExiste').key, 'Arky-Nueva', 'uno que ya no está: el último');

// ---- El vigilante: elegir, seguir al juego y el texto para la IA ----
const updates = [];
const watcher = wow.createContextWatcher({ getWowPath: () => wowPath, onChange: (s) => updates.push(s), intervalMs: 1e9 });
watcher.start();
assert.equal(updates.at(-1).charKey, 'Arky-Nueva');
watcher.select('Arky-Vieja');
assert.equal(updates.at(-1).charKey, 'Arky-Vieja');
assert.equal(updates.at(-1).latest, false);
const awayText = watcher.contextFor('¿qué llevo?');
assert.match(awayText, /no es con el que está jugando ahora \(el último con el que jugó es Arky Nueva\)/);
assert.match(awayText, /Personaje: Arky Vieja/);
// El chat de otro personaje lee los suyos aunque se vea este.
assert.match(watcher.contextFor('hola', 'Arky-Nueva'), /Personaje: Arky Nueva/);
assert.doesNotMatch(watcher.contextFor('hola', 'Arky-Nueva'), /no es con el que está jugando/);
assert.equal(watcher.nameOf(), 'Arky Vieja');
assert.equal(watcher.nameOf('Arky-Nueva'), 'Arky Nueva');
// Un /reload del mismo personaje no saca de lo que se está mirando…
writeDb('Arky-Nueva', '  ["otra"] = 1,\n');
const later = Date.now() / 1000 + 5;
fs.utimesSync(svFile, later, later);
watcher.refresh();
assert.equal(updates.at(-1).charKey, 'Arky-Vieja', 'el mismo último: se sigue mirando el elegido');
// …pero al entrar con otro en el juego, la app se va con él.
writeDb('Arky-Vieja');
fs.utimesSync(svFile, later + 5, later + 5);
watcher.refresh();
assert.equal(updates.at(-1).charKey, 'Arky-Vieja');
assert.equal(updates.at(-1).latest, true, 'ahora es el último con el que se jugó');
writeDb('Arky-Nueva');
fs.utimesSync(svFile, later + 10, later + 10);
watcher.refresh();
assert.equal(updates.at(-1).charKey, 'Arky-Nueva', 'otro en el juego: se sigue al juego');
watcher.select('');
assert.equal(updates.at(-1).charKey, 'Arky-Nueva');
watcher.stop();

// ---- De quién es cada chat antiguo ----
const db = wow.readContext(svFile).db;
const ms = (s) => new Date(s).getTime();
// Carpetas de personaje: la de la nueva se crea ahora (más tarde que todo lo de abajo), así que solo cuenta su Diario.
fs.mkdirSync(path.join(account, '91', 'Arky-Nueva'), { recursive: true });
const owners = characters.assignChats(db, svFile, [
  { id: 'antes', at: ms('2026-11-25T15:00:00') }, // solo existía la vieja
  { id: 'jugando-vieja', at: ms('2026-11-29T10:30:00') }, // la nueva aún no existía
  { id: 'jugando-nueva', at: ms('2026-11-29T21:00:00') }, // sesión de la nueva (20:00 a 22:00)
  { id: 'cerca-nueva', at: ms('2026-11-29T22:20:00') }, // 20 min después de su sesión
  { id: 'nadie', at: ms('2026-11-29T23:59:00') }, // jugaron las dos ese día: no se sabe
  { id: 'hoy', at: ms('2026-11-30T09:00:00') }, // hoy solo jugó la nueva (12:00)
  { id: 'roto', at: 'no' },
]);
assert.deepEqual(owners, {
  antes: 'Arky-Vieja',
  'jugando-vieja': 'Arky-Vieja',
  'jugando-nueva': 'Arky-Nueva',
  'cerca-nueva': 'Arky-Nueva',
  nadie: '',
  hoy: 'Arky-Nueva',
});
// Con un solo personaje, todos son suyos.
assert.deepEqual(
  characters.assignChats({ chars: { 'Arky-Sola': { character: { name: 'Arky' } } } }, '', [{ id: 'x', at: 1 }]),
  { x: 'Arky-Sola' },
);

fs.rmSync(root, { recursive: true, force: true });
console.log('personajes OK');
