// Pruebas del mapa del Diario sin WoW: el lector de archivos del juego (BLTE, root y encoding de CASC), la lista
// del minimapa de OpenMap, los BLP sin mipmaps (se reducen) y las líneas de la traza.
// Uso: node scripts/test-map.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { blte, encodingLookup, rootLookup } = require('../electron/casc.cjs');
const { decodeBlp, readMinimap, encodePng } = require('../electron/openmap.cjs');

// ---- BLTE: de un trozo sin cabecera, y de varios (sin comprimir y zlib) ----
{
  const single = Buffer.concat([Buffer.from('BLTE'), Buffer.alloc(4), Buffer.from('Nhola')]);
  assert.equal(blte(single).toString(), 'hola');
  const a = Buffer.concat([Buffer.from('N'), Buffer.from('abc')]);
  const b = Buffer.concat([Buffer.from('Z'), zlib.deflateSync(Buffer.from('defgh'))]);
  const head = Buffer.alloc(12 + 24 * 2);
  head.write('BLTE', 0);
  head.writeUInt32BE(head.length, 4);
  head.writeUInt32BE(0x0f000002, 8);
  head.writeUInt32BE(a.length, 12);
  head.writeUInt32BE(3, 16);
  head.writeUInt32BE(b.length, 36);
  head.writeUInt32BE(5, 40);
  assert.equal(blte(Buffer.concat([head, a, b])).toString(), 'abcdefgh');
  assert.throws(() => blte(Buffer.concat([Buffer.from('BLTE'), Buffer.alloc(4), Buffer.from('Exx')])), /tipo E/);
}

// ---- encoding: CKey -> EKey en sus páginas ----
{
  const ck = (n) => Buffer.alloc(16, n);
  const ek = (n) => Buffer.alloc(16, 0x80 + n);
  const entry = (n) => Buffer.concat([Buffer.from([1, 0, 0, 0, 0, 9]), ck(n), ek(n)]);
  const page = Buffer.alloc(1024);
  Buffer.concat([entry(1), entry(2)]).copy(page);
  const header = Buffer.alloc(22);
  header.write('EN', 0);
  header[2] = 1;
  header[3] = 16;
  header[4] = 16;
  header.writeUInt16BE(1, 5); // páginas de 1 KB
  header.writeUInt16BE(1, 7);
  header.writeUInt32BE(1, 9); // una página
  header.writeUInt32BE(0, 13);
  header.writeUInt32BE(0, 18); // sin espec
  const buf = Buffer.concat([header, Buffer.alloc(32), page]);
  const got = encodingLookup(buf, new Set([ck(2).toString('hex'), ck(7).toString('hex')]));
  assert.deepEqual([...got], [[ck(2).toString('hex'), ek(2).toString('hex')]]);
}

// ---- root (MFST, versión 2): FileDataID -> CKey, con los IDs en diferencias ----
{
  const block = (ids, locale, noNames) => {
    const head = Buffer.alloc(17);
    head.writeUInt32LE(ids.length, 0);
    head.writeUInt32LE(locale, 4);
    head.writeUInt32LE(noNames ? 0x10000000 : 0, 8);
    const deltas = Buffer.alloc(ids.length * 4);
    let prev = -1;
    ids.forEach((id, i) => {
      deltas.writeInt32LE(id - prev - 1, i * 4);
      prev = id;
    });
    const keys = Buffer.concat(ids.map((id) => Buffer.alloc(16, id % 256)));
    const names = noNames ? Buffer.alloc(0) : Buffer.alloc(ids.length * 8);
    return Buffer.concat([head, deltas, keys, names]);
  };
  const header = Buffer.alloc(24);
  header.writeUInt32LE(0x4d465354, 0);
  header.writeUInt32LE(24, 4);
  header.writeUInt32LE(2, 8);
  header.writeUInt32LE(5, 12);
  header.writeUInt32LE(5, 16);
  const buf = Buffer.concat([header, block([10, 11, 300], 0x2, false), block([12, 40], 0x2, true)]);
  const got = rootLookup(buf, new Set([11, 300, 40, 99]));
  assert.deepEqual(
    [...got].sort((x, y) => x[0] - y[0]),
    [
      [11, Buffer.alloc(16, 11).toString('hex')],
      [40, Buffer.alloc(16, 40).toString('hex')],
      [300, Buffer.alloc(16, 300 % 256).toString('hex')],
    ],
  );
}

// ---- La lista del minimapa de OpenMap ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-map-'));
  fs.mkdirSync(path.join(dir, 'Data', 'Forever'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'Data', 'Forever', 'Minimap.lua'),
    '-- [continent][x * 64 + y] = file ID\nlocal _, ns = ...\nns.MapMinimap = {\n\t[0] = {\n\t\t[1526] = 5313057, [1527] = 5313059,\n\t},\n\t[1] = {\n\t\t[0] = 1,\n\t},\n}\n',
  );
  const mm = readMinimap(dir);
  assert.deepEqual([...mm.get(0)], [[1526, 5313057], [1527, 5313059]]);
  assert.deepEqual([...mm.get(1)], [[0, 1]]);
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---- BLP DXT1 de un color y sin mipmaps: cualquier nivel da el de 0 (openmap.cjs lo reduce) ----
{
  const blp = Buffer.alloc(148 + 1024 + 8 * 4);
  blp.write('BLP2', 0);
  blp.writeUInt32LE(1, 4);
  blp[8] = 2; // DXT
  blp.writeUInt32LE(8, 12);
  blp.writeUInt32LE(8, 16);
  blp.writeUInt32LE(1172, 20);
  blp.writeUInt32LE(32, 84);
  for (let i = 0; i < 4; i++) blp.writeUInt16LE(0xf800, 1172 + i * 8); // rojo, índices 0
  const img = decodeBlp(blp, 2);
  assert.equal(img.width, 8);
  assert.deepEqual([...img.rgba.slice(0, 4)], [255, 0, 0, 255]);
  assert.equal(encodePng(img).slice(1, 4).toString(), 'PNG');
}

// ---- Texturas del juego (game-textures.cjs): retoques y sin WoW ----
{
  const { trim, flipX, edgeToNine, extractFromGame, FILES, COMPOSED } = require('../electron/game-textures.cjs');
  // Una imagen de w x h en la que cada píxel guarda su número (rojo) y es opaco salvo los de la lista.
  const make = (w, h, clear = []) => {
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) rgba.set([i, 0, 0, clear.includes(i) ? 0 : 255], i * 4);
    return { width: w, height: h, rgba };
  };
  const reds = (img) => [...img.rgba].filter((_, i) => i % 4 === 0);

  assert.deepEqual(reds(flipX(make(3, 2))), [2, 1, 0, 5, 4, 3]);
  // De 4 x 3 con la fila de arriba y la columna de la izquierda transparentes quedan 3 x 2.
  const t = trim(make(4, 3, [0, 1, 2, 3, 4, 8]));
  assert.deepEqual([t.width, t.height, ...reds(t)], [3, 2, 5, 6, 7, 9, 10, 11]);
  // Todo transparente: igual.
  assert.equal(trim(make(2, 2, [0, 1, 2, 3])).width, 2);

  // Borde de 8 piezas de 1 px (izq, der, arriba, abajo, 4 esquinas) -> 3 x 3 con cada una en su sitio.
  const nine = edgeToNine(make(8, 1));
  assert.deepEqual([nine.width, nine.height, ...reds(nine)], [3, 3, 4, 2, 5, 0, 0, 1, 6, 3, 7]);

  // Sin carpeta de WoW (o sin el juego en ella) no hace nada ni crea la carpeta.
  const out = path.join(os.tmpdir(), `arky-tex-${process.pid}`);
  assert.equal(extractFromGame('', out), 0);
  assert.equal(extractFromGame(path.join(out, 'no-hay', '_forever_'), out), 0);
  assert.equal(fs.existsSync(out), false);
  // Todo lo que pide la interfaz (arkytex://t/...) está en la lista de lo que se saca del juego.
  const names = new Set([...FILES, ...COMPOSED].map((f) => f.out));
  const src = path.join(__dirname, '..', 'src');
  const used = new Set();
  for (const file of fs.readdirSync(src, { recursive: true })) {
    if (!/\.(css|tsx?)$/.test(file)) continue;
    for (const m of fs.readFileSync(path.join(src, file), 'utf8').matchAll(/arkytex:\/\/t\/([a-z0-9-]+\.(?:png|ttf))/g)) used.add(m[1]);
  }
  assert.ok(used.has('coin-gold.png') && used.has('pd-head.png'));
  for (const n of used) assert.ok(names.has(n), `la interfaz usa ${n} y no se saca del juego (game-textures.cjs)`);
}

console.log('OK: todas las pruebas del mapa pasaron');
