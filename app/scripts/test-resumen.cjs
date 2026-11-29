// Pruebas del Resumen del día (electron/resumen.cjs): qué es nuevo desde el último trozo, que lo ya escrito no
// cambia de un /reload a otro, los errores y cómo se lee la respuesta de la IA.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createResumen, whatsNew, countsOf, buildPrompt, parseReply, decodeKills, charKeyOf } = require('../electron/resumen.cjs');

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const enc = (n, len) => {
  let s = '';
  for (let i = 0; i < len; i++) {
    s = B64[n % 64] + s;
    n = Math.floor(n / 64);
  }
  return s;
};
// Un mob: x e y (3 y 3), el segundo del día (3) y el número de su nombre (2).
const kill = (t, nameIdx) => enc(100, 3) + enc(200, 3) + enc(t, 3) + enc(nameIdx, 2);

function makeDay(over = {}) {
  return {
    date: '2026-11-29',
    sessions: [[0, 1300]],
    played: 1300,
    m: { pie: 2000, montura: 0, vuelo: 0, nado: 0, fantasma: 0 },
    total: 2000,
    jumps: 100,
    falls: 10,
    still: 0,
    afk: 0,
    levels: [6, 7],
    xp: 3000,
    quests: 2,
    mobs: 20,
    deaths: 1,
    goldIn: 1500,
    goldOut: 0,
    items: 30,
    fish: 0,
    route: [
      { t: 0, place: "Aldea Shen'dar", zone: 'Isla Zephras', via: '', died: false, first: false },
      { t: 136, place: 'Piedras Erguidas de Son del Viento', zone: 'Isla Zephras', via: '', died: false, first: true },
      { t: 1272, place: "Tierras Altas de Shen'dar", zone: 'Isla Zephras', via: '', died: true, first: false },
    ],
    firsts: ['Piedras Erguidas de Son del Viento'],
    flights: [],
    dungeons: [],
    slept: null,
    kills: kill(200, 1) + kill(900, 2) + kill(950, 2),
    killNames: ['Hipogrifo salvaje', 'Raptor de las alturas'],
    ...over,
  };
}

// ---------- Los mobs ----------
assert.deepEqual(decodeKills(kill(200, 1) + kill(900, 2), ['A', 'B']), [
  { t: 200, name: 'A' },
  { t: 900, name: 'B' },
]);
assert.deepEqual(decodeKills('', []), []);
assert.deepEqual(decodeKills(undefined, undefined), []);

// ---------- Qué es nuevo ----------
const day1 = makeDay();
const all = whatsNew(day1, null);
assert.ok(all, 'el primer trozo del día cuenta todo');
assert.equal(all.first, true);
assert.equal(all.from, 0);
assert.equal(all.to, 1300);
assert.equal(all.stops.length, 3);
assert.equal(all.kills.length, 3);
assert.equal(all.fromLevel, 6);
assert.equal(all.toLevel, 7);
assert.deepEqual(all.firsts, ['Piedras Erguidas de Son del Viento']);

const entry1 = { title: 'Las Tierras Altas no perdonan', frags: [{ from: 0, to: 1300, at: 1, text: 'Primer trozo.', counts: countsOf(day1) }] };
assert.equal(whatsNew(day1, entry1), null, 'sin nada nuevo no hay trozo');
// Solo pasó el tiempo (quieto o AFK): nada que contar.
assert.equal(whatsNew(makeDay({ sessions: [[0, 2000]], played: 2000 }), entry1), null);
// Dos mobs más no bastan; tres sí.
assert.equal(whatsNew(makeDay({ mobs: 22 }), entry1), null);
assert.ok(whatsNew(makeDay({ mobs: 23 }), entry1));

const day2 = makeDay({
  sessions: [[0, 4237]],
  m: { pie: 11041, montura: 0, vuelo: 0, nado: 270, fantasma: 20 },
  total: 11331,
  levels: [6, 8],
  mobs: 85,
  quests: 6,
  jumps: 1324,
  route: [
    ...day1.route,
    { t: 2062, place: "Aldea Shen'dar", zone: 'Isla Zephras', via: '', died: false, first: false },
    { t: 4149, place: 'Lago Son del Viento', zone: 'Isla Zephras', via: '', died: false, first: true },
  ],
  firsts: ['Piedras Erguidas de Son del Viento', 'Lago Son del Viento'],
  kills: day1.kills + kill(2500, 1),
});
const more = whatsNew(day2, entry1);
assert.ok(more);
assert.equal(more.first, false);
assert.equal(more.from, 1300, 'sigue donde acabó el trozo anterior');
assert.equal(more.to, 4237);
assert.deepEqual(
  more.stops.map((s) => s.t),
  [2062, 4149],
  'solo los sitios después del último trozo',
);
assert.deepEqual(more.kills, [{ t: 2500, name: 'Hipogrifo salvaje' }]);
assert.equal(more.delta.mobs, 65);
assert.equal(more.delta.quests, 4);
assert.equal(more.fromLevel, 7, 'el nivel sigue desde el del trozo anterior');
assert.equal(more.toLevel, 8);
assert.deepEqual(more.firsts, ['Lago Son del Viento']);

// ---------- Lo que se le pide a la IA ----------
const prompt = buildPrompt({ lang: 'es', character: { name: 'Arky', surname: 'Nightveil', race: 'Cielonata', className: 'Pícara', level: 8 }, day: day2, entry: entry1, news: more });
assert.match(prompt.instructions, /Arky Nightveil/);
assert.match(prompt.instructions, /definitivo/);
assert.match(prompt.instructions, /punto medio/);
assert.match(prompt.input, /Primer trozo\./, 'lleva lo ya escrito');
assert.match(prompt.input, /Título del día: Las Tierras Altas no perdonan/);
assert.match(prompt.input, /Lo nuevo, de 0:21 a 1:10/);
assert.match(prompt.input, /Lago Son del Viento \(Isla Zephras\) \[primera vez\]/);
assert.doesNotMatch(prompt.input.split('Lo nuevo')[1], /Piedras Erguidas/, 'los sitios ya contados no vuelven');
assert.match(prompt.input, /Subió del nivel 7 al 8/);
assert.match(prompt.input, /Hipogrifo salvaje/);
assert.match(prompt.input, /11,3 km recorridos/);
assert.ok(!prompt.input.includes('·') && !prompt.instructions.includes('· '), 'sin punto medio en los datos');
const promptEn = buildPrompt({ lang: 'en', character: { name: 'Arky' }, day: day1, entry: null, news: all });
assert.match(promptEn.instructions, /Write in English/);
assert.match(promptEn.input, /Nothing written yet/);
assert.match(promptEn.input, /The day has no title yet/);

// ---------- La respuesta de la IA ----------
assert.deepEqual(parseReply('{"title": "Las Tierras Altas no perdonan", "text": "Pasada la medianoche…"}'), {
  title: 'Las Tierras Altas no perdonan',
  text: 'Pasada la medianoche…',
});
assert.deepEqual(parseReply('```json\n{"title": "«Un día raro».", "text": "Algo **pasó** aquí · y allá."}\n```'), {
  title: 'Un día raro',
  text: 'Algo pasó aquí, y allá.',
});
assert.deepEqual(parseReply('Solo texto, sin JSON.'), { title: '', text: 'Solo texto, sin JSON.' });
assert.equal(parseReply(''), null);
assert.equal(parseReply('{"title": "x", "text": ""}')?.text, '{"title": "x", "text": ""}', 'JSON sin texto: se usa la respuesta tal cual');

// ---------- La clave del personaje ----------
assert.equal(charKeyOf({ available: true, charKey: 'Arky-Nightveil', character: { name: 'Arky' } }), 'Arky-Nightveil');
assert.equal(charKeyOf({ available: true, character: { name: 'Arky', surname: 'Nightveil', realm: '' } }), 'Arky-Nightveil');
assert.equal(charKeyOf({ available: true, character: { name: 'Thrall', realm: 'Mankrik' } }), 'Thrall-Mankrik');
assert.equal(charKeyOf({ available: false }), '');

// ---------- El almacén: lo escrito no cambia ----------
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'resumen-'));
  const file = path.join(dir, 'resumen.json');
  const asked = [];
  let reply = { ok: true, text: '{"title": "Las Tierras Altas no perdonan", "text": "Primer trozo."}' };
  let changes = 0;
  const r = createResumen({ file, ask: async (instructions, input) => (asked.push(input), reply), getLang: () => 'es', onChange: () => changes++ });
  const summary = (day) => ({ available: true, charKey: 'Arky-Nightveil', character: { name: 'Arky', surname: 'Nightveil' }, huellas: { days: [day] } });

  await r.update(summary(day1));
  let v = r.view(summary(day1));
  assert.equal(asked.length, 1);
  assert.equal(v.days['2026-11-29'].title, 'Las Tierras Altas no perdonan');
  assert.deepEqual(v.days['2026-11-29'].frags.map((f) => f.text), ['Primer trozo.']);
  assert.equal(v.busy, null);
  assert.ok(changes >= 2, 'avisa al empezar y al acabar');
  assert.equal(v.days['2026-11-29'].frags[0].counts, undefined, 'la interfaz no recibe lo interno');

  // Otro /reload sin nada nuevo: no se pregunta a la IA.
  await r.update(summary(day1));
  assert.equal(asked.length, 1);

  // Un /reload con cosas nuevas: se añade un trozo; el primero y el título no cambian.
  reply = { ok: true, text: '{"title": "Otro título", "text": "Segundo trozo."}' };
  await r.update(summary(day2));
  v = r.view(summary(day2));
  assert.equal(asked.length, 2);
  assert.match(asked[1], /Primer trozo\./, 'a la IA le llega lo ya escrito');
  assert.equal(v.days['2026-11-29'].title, 'Las Tierras Altas no perdonan', 'el título no cambia');
  assert.deepEqual(v.days['2026-11-29'].frags.map((f) => [f.from, f.to, f.text]), [
    [0, 1300, 'Primer trozo.'],
    [1300, 4237, 'Segundo trozo.'],
  ]);

  // Se guarda en disco y se recupera igual.
  const again = createResumen({ file, ask: async () => reply, getLang: () => 'es' });
  assert.deepEqual(again.view(summary(day2)).days, v.days);

  // Un error se queda apuntado para ese día (sin trozo) y se puede reintentar.
  const day3 = makeDay({ ...day2, sessions: [[0, 5000]], mobs: 99, route: [...day2.route, { t: 4800, place: 'Poblado Thendal', zone: 'Isla Zephras', via: '', died: false, first: false }] });
  reply = { ok: false, error: 'Sin conexión' };
  await r.update(summary(day3));
  v = r.view(summary(day3));
  assert.equal(v.errors['2026-11-29'], 'Sin conexión');
  assert.equal(v.days['2026-11-29'].frags.length, 2);
  reply = { ok: true, text: 'Tercer trozo.' };
  assert.equal(await r.write(summary(day3), '2026-11-29'), true);
  v = r.view(summary(day3));
  assert.equal(v.errors['2026-11-29'], undefined);
  assert.deepEqual(v.days['2026-11-29'].frags.map((f) => f.text), ['Primer trozo.', 'Segundo trozo.', 'Tercer trozo.']);

  // Mientras escribe, otro /reload espera y se hace después (no se pierde ni se escribe dos veces lo mismo).
  let release;
  const slow = createResumen({
    file: path.join(dir, 'slow.json'),
    ask: () => new Promise((res) => (release = () => res({ ok: true, text: 'Lento.' }))),
    getLang: () => 'es',
  });
  const first = slow.update(summary(day1));
  await new Promise((res) => setTimeout(res, 0));
  assert.equal(slow.view(summary(day1)).busy, '2026-11-29');
  const second = slow.update(summary(day2));
  release();
  await new Promise((res) => setTimeout(res, 0));
  release();
  await Promise.all([first, second]);
  assert.deepEqual(slow.view(summary(day2)).days['2026-11-29'].frags.map((f) => f.to), [1300, 4237]);

  // Sin permiso para usar los datos del juego: no escribe nada.
  const off = createResumen({ file: path.join(dir, 'off.json'), ask: async () => ({ ok: true, text: 'x' }), getLang: () => 'es', canRun: () => false });
  await off.update(summary(day1));
  assert.deepEqual(off.view(summary(day1)).days, {});
  assert.equal(off.view(summary(day1)).off, true);

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('OK: todas las pruebas del resumen pasaron');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
