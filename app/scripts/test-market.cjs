// Pruebas del Mercado (electron/market.cjs): leer el archivo de Auctionator (CBOR en trozos o tabla normal),
// buscar, ordenar y paginar, la ficha, lo que llevas y el retrato nuevo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const market = require('../electron/market.cjs');
const icons = require('../electron/wow-icons.cjs');

// ---------- Un codificador CBOR mínimo (lo que escribe C_EncodingUtil.SerializeCBOR) ----------
function head(major, n) {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 256) return Buffer.from([(major << 5) | 24, n]);
  if (n < 65536) {
    const b = Buffer.alloc(3);
    b[0] = (major << 5) | 25;
    b.writeUInt16BE(n, 1);
    return b;
  }
  const b = Buffer.alloc(5);
  b[0] = (major << 5) | 26;
  b.writeUInt32BE(n, 1);
  return b;
}
function cbor(v) {
  if (v === true) return Buffer.from([0xf5]);
  if (v === false) return Buffer.from([0xf4]);
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return v >= 0 ? head(0, v) : head(1, -1 - v);
    const b = Buffer.alloc(9);
    b[0] = 0xfb;
    b.writeDoubleBE(v, 1);
    return b;
  }
  if (typeof v === 'string') {
    const s = Buffer.from(v, 'latin1');
    return Buffer.concat([head(2, s.length), s]); // Lua: cadenas de bytes
  }
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length), ...v.map(cbor)]);
  const keys = Object.keys(v);
  return Buffer.concat([head(5, keys.length), ...keys.flatMap((k) => [cbor(/^\d+$/.test(k) ? Number(k) : k), cbor(v[k])])]);
}
// Cadena de Lua como la escribe WoW en SavedVariables: \\, \", \n, \r y \0 con escape; lo demás, tal cual.
function luaString(buf) {
  const out = [Buffer.from('"')];
  for (const b of buf) {
    if (b === 92) out.push(Buffer.from('\\\\'));
    else if (b === 34) out.push(Buffer.from('\\"'));
    else if (b === 10) out.push(Buffer.from('\\n'));
    else if (b === 13) out.push(Buffer.from('\\r'));
    else if (b === 0) out.push(Buffer.from('\\000'));
    else out.push(Buffer.from([b]));
  }
  out.push(Buffer.from('"'));
  return Buffer.concat(out);
}

const day0 = Math.floor(new Date(2020, 0, 1).getTime() / 1000);
const D = 2525; // día del último escaneo

// Precios: un poco de todo. La «Capa» tiene variantes; «Tela» se mueve mucho y tiene movimiento; «Rara» salta
// 50 veces pero con un solo anuncio; la mascota no cuenta.
const prices = {
  2589: { m: 39, h: { [D - 4]: 22, [D - 1]: 22, [D]: 39 }, l: [], a: { [D - 4]: 23535, [D - 1]: 20570, [D]: 13706 } },
  4306: { m: 150, h: { [D - 1]: 200, [D]: 150 }, l: { [D]: 140 }, a: { [D - 1]: 900, [D]: 800 } },
  'gr:15000:7': { m: 55000, h: { [D - 1]: 50000, [D]: 55000 }, l: [], a: { [D]: 3 } },
  'gr:15000:9': { m: 61000, h: { [D]: 61000 }, l: [], a: { [D]: 1 } },
  16000: { m: 9000, h: { [D - 1]: 180, [D]: 9000 }, l: [], a: { [D - 1]: 1, [D]: 1 } },
  777: { m: 500, h: { [D]: 500 }, a: { [D]: 4 } },
  'p:123': { m: 5, h: { [D]: 5 } },
  999: { m: 0, h: {} },
  suffixes: true,
  version: 2,
};
// Muchos más, para las páginas: 60 objetos de equipo de nivel 1 a 60.
for (let i = 0; i < 60; i++) prices[20000 + i] = { m: 1000 + i, h: { [D]: 1000 + i }, l: [], a: { [D]: 10 + i } };

// ArkyDB.auction[reino] (addon 1.0.6): nombre, calidad, clase, subclase, ranura, nivel, nivel para usarlo, tienda, icono.
const info = {
  2589: 'Paño de lino\t1\t7\t5\t\t5\t1\t13\t132889',
  4306: 'Paño de seda\t1\t7\t5\t\t30\t1\t150\t132905',
  15000: 'Capa de bandido\t2\t4\t1\tINVTYPE_CLOAK\t22\t17\t1800\t133762',
  16000: 'Cosa rara\t3\t15\t0\t\t40\t1\t0\t1',
  777: '\t\t15\t0\t\t\t\t\t2',
};
for (let i = 0; i < 60; i++) info[20000 + i] = `Peto ${String(i).padStart(2, '0')}\t2\t4\t${i % 2 ? 2 : 3}\tINVTYPE_CHEST\t${10 + i}\t${i + 1}\t${100 + i}\t3`;
const meta = {
  updated: Math.floor(Date.now() / 1000),
  day0,
  info,
  classes: { 4: 'Armadura', 7: 'Objetos comerciables', 15: 'Miscelánea' },
  subclasses: { '4:1': 'Tela', '4:2': 'Cuero', '4:3': 'Malla', '7:5': 'Tela', '15:0': 'Chatarra' },
  slots: { INVTYPE_CLOAK: 'Espalda', INVTYPE_CHEST: 'Pecho' },
  suffixes: { 7: 'del oso', 9: 'del águila' },
  missing: 1,
};

// El archivo de Auctionator, en CBOR por trozos de 30 objetos (Auctionator usa 5000).
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-market-'));
const svFile = path.join(dir, 'ArkyAI.lua');
fs.writeFileSync(svFile, 'ArkyDB = {}\n');
const keys = Object.keys(prices);
const chunks = [];
for (let i = 0; i < keys.length; i += 30) chunks.push(Object.fromEntries(keys.slice(i, i + 30).map((k) => [k, prices[k]])));
const realm = 'Shadow "Horde"'; // con comillas: el nombre del reino va con escape
const file = Buffer.concat([
  Buffer.from('\nAUCTIONATOR_SAVEDVARS = {\n["TimeOfLastBrowseScan"] = 1796004295,\n}\nAUCTIONATOR_PRICE_DATABASE = {\n["__dbversion"] = 8,\n'),
  Buffer.from('["Otro Alliance"] = {\n"x",\n["serialized"] = true,\n},\n'),
  Buffer.from(`["Shadow \\"Horde\\""] = {\n`),
  ...chunks.flatMap((c) => [luaString(cbor(c)), Buffer.from(',\n')]),
  Buffer.from('["serialized"] = true,\n},\n}\nAUCTIONATOR_POSTING_HISTORY = {\n["__dbversion"] = 1,\n}\n'),
]);
fs.writeFileSync(path.join(dir, 'Auctionator.lua'), file);

// ---------- Leer ----------
assert.equal(market.readCbor(cbor({ a: [1, -2, 'x'], b: true, c: 1.5 })).value.c, 1.5);
assert.deepEqual(market.readCbor(Buffer.from([0xf9, 0x3c, 0x00])).value, 1, 'medio flotante');
const src = market.readAuctionator(path.join(dir, 'Auctionator.lua'), realm);
assert.equal(Object.keys(src.prices).length, keys.length, 'todos los trozos');
assert.equal(src.scanAt, 1796004295000);
assert.deepEqual(src.prices['2589'].a, { [D - 4]: 23535, [D - 1]: 20570, [D]: 13706 });
assert.equal(market.readAuctionator(path.join(dir, 'Auctionator.lua'), 'Nadie'), null);

const read = market.createMarketReader();
const db = { auction: { [realm]: meta }, chars: {} };
const m = read(svFile, db, realm);
assert.equal(read(svFile, db, realm), m, 'con caché mientras no cambie nada');
assert.equal(m.items.length, 6 + 60, 'sin la mascota ni lo que no tiene precio');
assert.equal(m.lastDay, D);
assert.equal(m.prevDay, D - 1);
assert.equal(m.byKey.get('gr:15000:7').name, 'Capa de bandido del oso');
assert.equal(m.byKey.get('gr:15000:9').name, 'Capa de bandido del águila');
assert.equal(m.byKey.get('777').name, '', 'sin nombre todavía');
assert.deepEqual(m.byKey.get('4306').hist, [
  [D - 1, 200, 200, 900],
  [D, 140, 150, 800],
]);
assert.equal(Math.round(m.byKey.get('2589').chg * 100), 77, '22c -> 39c');

// Tabla normal (Auctionator antiguo).
const plainDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-market-plain-'));
fs.writeFileSync(
  path.join(plainDir, 'Auctionator.lua'),
  `AUCTIONATOR_PRICE_DATABASE = {\n["Reino Horde"] = {\n["2589"] = {\n["m"] = 39,\n["h"] = {\n["${D}"] = 39,\n},\n["a"] = {\n["${D}"] = 7,\n},\n},\n},\n}\n`,
);
const plain = market.readAuctionator(path.join(plainDir, 'Auctionator.lua'), 'Reino Horde');
assert.equal(plain.prices['2589'].m, 39);

// ---------- Portada ----------
const ov = market.overview(m);
assert.equal(ov.total, 66);
assert.equal(ov.named, 65);
assert.equal(ov.missing, 1);
assert.deepEqual(
  ov.cats.map((c) => [c.id, c.name, c.n]),
  [
    ['4', 'Armadura', 62],
    ['7', 'Objetos comerciables', 2],
    ['15', 'Miscelánea', 2],
  ],
  'el equipo primero',
);
assert.deepEqual(ov.cats[0].slots.map((s) => [s.id, s.name, s.n]), [
  ['INVTYPE_CLOAK', 'Espalda', 2],
  ['INVTYPE_CHEST', 'Pecho', 60],
]);
assert.deepEqual(
  ov.movers.map((r) => r.name),
  ['Paño de lino', 'Paño de seda'],
  'lo que se mueve con muchas unidades; la «Cosa rara» (un anuncio suelto, 50 veces más cara) no',
);

// ---------- Lista ----------
const all = market.query(m, {});
assert.equal(all.total, 66);
assert.equal(all.pages, 3);
assert.equal(all.rows.length, market.PAGE);
assert.equal(all.rows[0].name, 'Paño de lino', 'por defecto, lo que más hay a la venta');
assert.equal(market.query(m, { page: 3 }).rows.at(-1).name, '', 'sin nombre, al final');
assert.equal(market.query(m, { page: 99 }).page, 3);
assert.deepEqual(market.query(m, { q: 'PANO' }).rows.map((r) => r.name), ['Paño de lino', 'Paño de seda'], 'sin tildes ni mayúsculas');
assert.deepEqual(market.query(m, { q: 'capa oso' }).rows.map((r) => r.key), ['gr:15000:7'], 'todas las palabras');
assert.equal(market.query(m, { cat: '4' }).total, 62);
assert.equal(market.query(m, { cat: '4', sub: '2' }).total, 30, 'cuero');
assert.equal(market.query(m, { cat: '4', slot: 'INVTYPE_CLOAK' }).total, 2);
assert.equal(market.query(m, { cat: '4', minReq: 20, maxReq: 29 }).total, 10, 'del 20 al 29: diez petos; la capa (17) no');
assert.deepEqual(
  market.query(m, { sort: 'price', dir: 'desc' }).rows.slice(0, 2).map((r) => r.key),
  ['gr:15000:9', 'gr:15000:7'],
);
const found = market.query(m, { cat: '4', sort: 'name', dir: 'asc', find: '20055' });
assert.equal(found.page, 3, 'la página donde está lo elegido');
assert.ok(found.rows.some((r) => r.key === '20055'));
const row = all.rows[0];
assert.deepEqual(row.spark, [
  [D - 4, 22],
  [D - 1, 22],
  [D, 39],
]);
assert.equal(row.className, 'Objetos comerciables');
assert.equal(row.prevPrice, 22);
assert.deepEqual(market.rows(m, ['4306', 'nada']).map((r) => r.name), ['Paño de seda']);

// ---------- Lo que llevas y la ficha ----------
const chars = {
  'Arky-Uno': {
    updated: 1796000000,
    auction: { realm },
    character: { name: 'Arky', surname: 'Uno', class: 'Bruja', classFile: 'WARLOCK', race: 'Orco', raceFile: 'Orc', sex: 3, level: 25, money: 56379, profs: '2:10,2:15,2:19,4:1',
      portrait: { atlas: 'raceicon128-orc-female', file: 4237583, l: 0.25, r: 0.375, t: 0.5, b: 0.625 } },
    bags: { items: [
      { id: 2589, name: 'Paño de lino', count: 20, vendor: 13, quality: 1 },
      { id: 4306, name: 'Paño de seda', count: 2, vendor: 150, quality: 1 },
      { id: 6948, name: 'Piedra de hogar', count: 1, bound: true, quality: 1 },
      { id: 5000, name: 'Cosa de misión', count: 1, classID: 12, quality: 1 },
    ] },
  },
  'Arky-Dos': {
    character: { name: 'Arky', surname: 'Dos', class: 'Druida', classFile: 'DRUID', race: 'Cielonata', raceFile: 'Skyborne', sex: 2, level: 1, money: 0 },
    bags: { items: [{ id: 2589, name: 'Paño de lino', count: 5, vendor: 13 }] },
  },
  'Arky-Otro': { auction: { realm: 'Otro Alliance' }, character: { name: 'Otro' }, bags: { items: [] } },
};
const dbc = { auction: db.auction, chars };
const mine = market.mine(m, dbc, icons, {});
assert.deepEqual(mine.chars.map((c) => c.name), ['Arky Uno', 'Arky Dos'], 'solo los de esta subasta');
assert.equal(mine.chars[0].portrait, 'achievement_character_orc_female');
assert.equal(mine.chars[0].portraitArt, 'atlas/4237583/25000_37500_50000_62500.png', 'el retrato nuevo, del juego');
assert.equal(mine.chars[1].portrait, null, 'cielonata: sin icono de raza en la web');
assert.equal(mine.chars[1].classIcon, 'classicon_druid');
// Lino: 39c en la subasta (37 sin el 5 %) contra 13c en la tienda: más del doble, se subasta.
const linen = mine.rows.find((r) => r.char === 'Arky-Uno' && r.id === 2589);
assert.equal(linen.v.k, 'ah');
assert.equal(linen.v.gain, (37 - 13) * 20);
assert.equal(mine.rows.find((r) => r.id === 4306).v.k, 'shop', 'la seda: la tienda paga casi lo mismo');
assert.equal(mine.rows.find((r) => r.id === 6948).v.why, 'bound');
assert.equal(mine.rows.find((r) => r.id === 5000).v.why, 'quest');
assert.deepEqual(mine.counts, { all: 5, ah: 2, shop: 1, no: 2 });
assert.equal(mine.totals.money, 56379);
assert.equal(mine.chars[0].value, 39 * 20 + 150 * 2);
assert.equal(market.mine(m, dbc, icons, { who: 'Arky-Dos' }).total, 1);
// Ordenar por columnas (por defecto, primero lo que conviene subastar y lo que más gana).
const sortedBy = (sort, dir) => market.mine(m, dbc, icons, { sort, dir }).rows.map((r) => `${r.char.slice(5)} ${r.id}`);
assert.deepEqual(sortedBy(), ['Uno 2589', 'Dos 2589', 'Uno 4306', 'Uno 5000', 'Uno 6948'], 'empates: por nombre');
assert.deepEqual(sortedBy('what', 'asc'), ['Uno 6948', 'Uno 5000', 'Uno 4306', 'Dos 2589', 'Uno 2589'], 'al revés');
assert.deepEqual(sortedBy('count', 'desc'), ['Uno 2589', 'Dos 2589', 'Uno 4306', 'Uno 5000', 'Uno 6948']);
assert.deepEqual(sortedBy('ah', 'desc').slice(0, 3), ['Uno 2589', 'Uno 4306', 'Dos 2589'], 'subasta: 7p 80c, 3p, 1p 95c');
assert.deepEqual(sortedBy('shop', 'desc').slice(0, 2), ['Uno 4306', 'Uno 2589'], 'tienda: 3p, 2p 60c');
assert.deepEqual(sortedBy('name', 'asc').slice(0, 3), ['Uno 5000', 'Uno 2589', 'Dos 2589'], 'por nombre (y los iguales, en el orden de siempre)');
assert.deepEqual(sortedBy('char', 'asc').slice(0, 1), ['Dos 2589']);
assert.deepEqual(sortedBy('ah', 'asc').slice(0, 2), ['Uno 5000', 'Uno 6948'], 'lo que no se vende cuenta como 0');
assert.equal(market.mine(m, dbc, icons, { filter: 'ah' }).total, 2);

const sheet = market.item(m, dbc, icons, '2589');
assert.deepEqual(sheet.owned.map((o) => [o.char.name, o.n]), [['Arky Uno', 20], ['Arky Dos', 5]]);
assert.equal(sheet.hist.length, 3);
assert.equal(sheet.hist[2][1], (day0 + D * 86400) * 1000, 'con la fecha de cada día');
assert.deepEqual(market.item(m, dbc, icons, 'gr:15000:7').owned, [], 'las variantes no se cuentan por id');
assert.deepEqual(sheet.chars.map((c) => [c.name, c.profs]), [['Arky Uno', ['2:10', '2:15', '2:19', '4:1']], ['Arky Dos', null]], 'todos, para ver quién puede usarlo');

// ---------- ¿Quién puede usarlo? (src/equip.ts) ----------
const equip = require('../src/equip.ts');
const chest = (s, req = 30) => ({ c: 4, s, slot: 'INVTYPE_CHEST', req });
const rogue = { classFile: 'ROGUE', level: 25, profs: null };
assert.deepEqual(equip.canUse(rogue, chest(3), []), { k: 'no', why: 'type', fromGame: false }, 'una pícara no lleva malla');
assert.equal(equip.canUse({ classFile: 'HUNTER', level: 25, profs: null }, chest(3), []).k, 'level', 'un cazador sí, al nivel 30');
assert.equal(equip.canUse(rogue, chest(1, 10), []).k, 'ok', 'tela: cualquiera');
assert.equal(equip.canUse(rogue, { c: 4, s: 0, slot: 'INVTYPE_FINGER', req: 20 }, []).k, 'ok', 'un anillo: cualquiera');
// Con lo que dice el juego: sabe dagas y cuero; las mazas las puede aprender; las espadas de dos manos, no.
const rogueGame = { classFile: 'ROGUE', level: 25, profs: ['2:15', '4:1', '4:2'] };
const weapon = (s) => ({ c: 2, s, slot: 'INVTYPE_WEAPON', req: 10 });
assert.deepEqual(equip.canUse(rogueGame, weapon(15), []), { k: 'ok', why: 'ok', fromGame: true });
assert.equal(equip.canUse(rogueGame, weapon(4), []).k, 'learn');
assert.equal(equip.canUse(rogueGame, weapon(8), []).k, 'no');
// Objetos de clase (Wowhead: «Clases: …»).
const html = '<div class="wowhead-tooltip-item-classes">Clases: <a href="/forever/es/class=8/mago" class="c8">Mago</a></div>';
assert.deepEqual(equip.tooltipClasses(html), ['MAGE']);
assert.deepEqual(equip.tooltipClasses('<b>Nada</b>'), []);
const book = { c: 9, s: 0, slot: '', req: 20 };
assert.deepEqual(equip.canUse({ classFile: 'WARLOCK', level: 25, profs: null }, book, ['MAGE']), { k: 'no', why: 'class', fromGame: false });
assert.equal(equip.canUse({ classFile: 'MAGE', level: 25, profs: null }, book, ['MAGE']).k, 'ok');
assert.equal(equip.isGear(4, 'INVTYPE_CHEST'), true);
assert.equal(equip.isGear(9, ''), false);
assert.equal(market.item(m, dbc, icons, 'nada'), null);

// Para la IA y la mochila: la lista de auction.cjs, solo con nombre.
const auction = market.toAuction(m, meta);
assert.equal(auction.items.length, 65);
assert.equal(auction.items.find((it) => it.name === 'Capa de bandido del oso').key, 'gr:15000:7');

// Retrato: solo con datos que tengan sentido.
assert.equal(market.portraitArt({ file: 0, l: 0, r: 1, t: 0, b: 1 }), null);
assert.equal(market.portraitArt({ file: 12, l: 0, r: 2, t: 0, b: 1 }), null);
assert.equal(market.portraitArt(null), null);

fs.rmSync(dir, { recursive: true, force: true });
fs.rmSync(plainDir, { recursive: true, force: true });
console.log('OK: todas las pruebas del Mercado pasaron');
