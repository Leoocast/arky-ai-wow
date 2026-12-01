// Pruebas del repaso del día (src/replayTimeline.ts) sin la interfaz: la hora de cada punto de la traza con las marcas
// del addon (1.0.6) y estimada sin ellas, las sesiones y lo que pasó.
// Uso: node scripts/test-replay.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');
const { pathToFileURL } = require('node:url');

// Los .ts de src/ que hacen falta (sin la interfaz), sin los tipos y como módulos .mjs en una carpeta temporal.
async function load() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-replay-'));
  for (const name of ['replayTimeline', 'trail']) {
    const code = stripTypeScriptTypes(fs.readFileSync(path.join(__dirname, '..', 'src', `${name}.ts`), 'utf8'));
    fs.writeFileSync(path.join(dir, `${name}.mjs`), code.replace(/from '\.\/(\w+)'/g, "from './$1.mjs'"));
  }
  return import(pathToFileURL(path.join(dir, 'replayTimeline.mjs')).href);
}

load().then(({ buildTimeline, decodeMarks, sumUntil, rankUntil }) => {

// Lo que guarda el addon: números de 3 caracteres en base 64 (décimas), líneas y marcas.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const enc = (n, len) => {
  let s = '';
  for (let i = 0; i < len; i++) {
    s = B64[n % 64] + s;
    n = Math.floor(n / 64);
  }
  return s;
};
const pt = (x, y) => enc(Math.round(x * 10), 3) + enc(Math.round(y * 10), 3);
const line = (mode, ...pts) => mode + pts.map(([x, y]) => pt(x, y)).join('');
const mark = (ln, x, y, t) => enc(ln, 2) + pt(x, y) + enc(t, 3);
const kill = (x, y, t, n = 1) => pt(x, y) + enc(t, 3) + enc(n, 2);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.05, `${msg}: ${a} y ${b}`);

const H = 3600;
const base = {
  date: '2026-11-30',
  played: 0,
  m: { pie: 0, montura: 0, vuelo: 0, nado: 0, fantasma: 0 },
  total: 4000,
  jumps: 0,
  falls: 0,
  still: 0,
  afk: 0,
  levels: [1, 2],
  xp: 0,
  quests: 0,
  mobs: 0,
  deaths: 0,
  goldIn: 0,
  goldOut: 0,
  items: 0,
  fish: 0,
  firsts: [],
  flights: [],
  dungeons: [],
  slept: null,
};

// ---- Con marcas: las horas son las suyas, y parado entre dos marcas en el mismo sitio, quieto ----
{
  const day = {
    ...base,
    sessions: [[20 * H, 20 * H + 600]],
    // De (100, 100) a (110, 100) y luego a (110, 110).
    trail: [line('s', [100, 100], [110, 100], [110, 110])],
    trailTimes: [
      mark(1, 100, 100, 20 * H),
      mark(1, 105, 100, 20 * H + 100), // a mitad del primer tramo a los 100 s
      mark(1, 110, 100, 20 * H + 120), // llega a la esquina
      mark(1, 110, 100, 20 * H + 400), // se queda ahí hasta los 400 s
      mark(1, 110, 110, 20 * H + 600),
    ].join(''),
    route: [{ t: 20 * H, place: 'Rémol', zone: 'Claros de Tirisfal', via: '', died: false, first: true }],
  };
  assert.equal(decodeMarks(day.trailTimes).length, 5);
  assert.deepEqual(decodeMarks(day.trailTimes)[1], { line: 0, x: 105, y: 100, t: 20 * H + 100 });
  const tl = buildTimeline(day);
  assert.equal(tl.exact, true);
  assert.equal(tl.total, 600);
  near(tl.posAt(50).x, 102.5, 'a los 50 s, a un cuarto');
  near(tl.posAt(100).x, 105, 'a los 100 s, donde dice la marca');
  near(tl.posAt(250).x, 110, 'parado en la esquina');
  near(tl.posAt(250).y, 100, 'parado en la esquina (y)');
  near(tl.posAt(500).y, 105, 'y luego hacia abajo');
  assert.equal(tl.events[0].kind, 'place');
}

// ---- Sin marcas: los mobs dan la hora; las sesiones se juntan sin el hueco ----
{
  const day = {
    ...base,
    sessions: [
      [10 * H, 10 * H + 100],
      [11 * H, 11 * H + 300],
    ],
    trail: [line('s', [200, 200], [200, 210]), line('s', [300, 300], [330, 300])],
    kills: [kill(200, 210, 10 * H + 90), kill(310, 300, 11 * H + 200), kill(312, 300, 11 * H + 210)].join(''),
    killNames: ['Jabaespín'],
    route: [],
  };
  const tl = buildTimeline(day);
  assert.equal(tl.exact, false);
  assert.equal(tl.total, 400, 'solo lo jugado');
  assert.equal(tl.playedOf(11 * H + 50), 150);
  assert.equal(tl.clockOf(100), 11 * H, 'justo en el corte, el principio de la sesión siguiente');
  assert.equal(tl.clockOf(99), 10 * H + 99);
  near(tl.posAt(tl.playedOf(10 * H + 90)).y, 210, 'el primer mob, al final de la primera línea');
  const p2 = tl.posAt(tl.playedOf(11 * H + 200));
  near(p2.x, 310, 'el segundo mob, en la segunda línea');
  assert.equal(p2.line, 1);
  assert.deepEqual(
    tl.events.map((e) => e.kind),
    ['kill', 'logout', 'login', 'kill'],
    'los mobs seguidos del mismo nombre van juntos',
  );
  assert.deepEqual(tl.events[3].times, [11 * H + 200, 11 * H + 210]);
  assert.deepEqual(tl.keys, [0, 100], 'saltos: el principio y la vuelta al juego');
}

// ---- Una muerte: al final de la línea de antes del fantasma; luego «Volviste a la vida» ----
{
  const day = {
    ...base,
    sessions: [[8 * H, 8 * H + 1000]],
    trail: [
      line('s', [50, 50], [60, 50]), // muere en (60, 50)
      line('f', [40, 40], [60, 50]), // del cementerio al cuerpo
      line('s', [60, 50], [60, 60]),
    ],
    deathsAt: [{ t: 8 * H + 300, x: 60, y: 50, by: { name: 'Bastardo Putrepellejo', spell: 'Mordisco', amount: 23, env: '' } }],
    kills: kill(60, 60, 8 * H + 900),
    killNames: ['Zombi'],
    route: [{ t: 8 * H, place: 'Granja de Garren', zone: 'Claros de Tirisfal', via: '', died: true, first: false }],
  };
  const tl = buildTimeline(day);
  const dead = tl.posAt(tl.playedOf(8 * H + 299));
  assert.equal(dead.line, 0, 'antes de morir, en la primera línea');
  assert.equal(tl.posAt(tl.playedOf(8 * H + 301)).mode, 'f', 'después, de fantasma');
  const death = tl.events.find((e) => e.kind === 'death');
  assert.equal(death.by.name, 'Bastardo Putrepellejo');
  assert.equal(death.place, 'Granja de Garren');
  const alive = tl.events.find((e) => e.kind === 'alive');
  assert.ok(alive && alive.t > death.t, 'vuelve a la vida después de morir');
  assert.ok(tl.keys.includes(tl.playedOf(8 * H + 300)), 'la muerte es un salto de ⏮ ⏭');
}

// ---- Misiones, recolección y profesiones (addon 1.0.8): en la lista, lo mismo seguido suma; encima del mapa, cada una ----
{
  const at = (t) => ({ t: 9 * H + t, x: 70, y: 70 });
  const day = {
    ...base,
    sessions: [[9 * H, 9 * H + 1000]],
    trail: [line('s', [70, 70], [80, 70])],
    trailTimes: [mark(1, 70, 70, 9 * H), mark(1, 80, 70, 9 * H + 1000)].join(''),
    route: [],
    turnIns: [{ ...at(100), name: 'El cuerno de la bestia', xp: 450, money: 120, id: 901 }],
    gathers: [
      { ...at(200), kind: 'mine', from: 'Filón de cobre', items: [{ id: 2770, name: 'Mineral de cobre', n: 2 }, { id: 774, name: 'Malaquita', n: 1 }] },
      { ...at(260), kind: 'mine', from: 'Filón de cobre', items: [{ id: 2770, name: 'Mineral de cobre', n: 3 }] },
      { ...at(600), kind: 'mine', from: 'Filón de cobre', items: [{ id: 2770, name: 'Mineral de cobre', n: 1 }] }, // 340 s después: otra línea
    ],
    trade: [
      { ...at(210), kind: 'skill', name: 'Minería', rank: 76, icon: 'trade_mining' },
      { ...at(265), kind: 'skill', name: 'Minería', rank: 77, icon: 'trade_mining' },
      { ...at(700), kind: 'craft', id: 1251, name: 'Venda de lino', n: 1 },
      { ...at(705), kind: 'craft', id: 1251, name: 'Venda de lino', n: 2 },
    ],
  };
  const tl = buildTimeline(day);
  assert.deepEqual(
    tl.events.map((e) => e.kind),
    ['quest', 'gather', 'skill', 'gather', 'craft'],
    'el mismo mineral y la misma profesión seguidos, en una línea; lo fabricado, también',
  );
  const [quest, ore, skill, ore2, craft] = tl.events;
  assert.equal(quest.turnIn.name, 'El cuerno de la bestia');
  assert.equal(quest.p, 100);
  assert.equal(ore.item, 'Mineral de cobre');
  assert.equal(sumUntil(ore.parts, 9 * H + 230), 2, 'a los 230 s, el primer filón');
  assert.equal(sumUntil(ore.parts, 9 * H + 300), 5, 'y luego los dos');
  assert.equal(sumUntil(ore2.parts, 9 * H + 600), 1);
  assert.equal(rankUntil(skill.ranks, 9 * H + 230), 76);
  assert.equal(rankUntil(skill.ranks, 9 * H + 300), 77);
  assert.equal(sumUntil(craft.parts, 9 * H + 800), 3);
  assert.deepEqual(
    tl.toasts.map((x) => `${x.kind} ${x.p}`),
    ['quest 100', 'gather 200', 'skill 210', 'gather 260', 'skill 265', 'gather 600'],
    'encima del mapa: cada misión, recogida y subida (lo fabricado no)',
  );
  assert.deepEqual(tl.toasts[1].items.map((i) => i.name), ['Mineral de cobre', 'Malaquita'], 'con todo lo que dio');
  // Un día de antes del addon 1.0.8: nada de esto.
  const old = buildTimeline({ ...day, turnIns: undefined, gathers: undefined, trade: undefined });
  assert.equal(old.events.length, 0);
  assert.equal(old.toasts.length, 0);
}

// ---- Sin raya no hay repaso ----
assert.equal(buildTimeline({ ...base, sessions: [[0, 100]], trail: [], route: [] }), null);

console.log('OK: todas las pruebas del repaso del día pasaron');
}).catch((err) => {
  console.error('FALLO:', err);
  process.exit(1);
});
