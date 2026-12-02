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

// ---- Retail: cada mapa armado con los archivos del juego, como OpenMap para Retail (openmap-retail.cjs) ----
{
  const { readRetailData, retailMaps, composeMap } = require('../electron/openmap-retail.cjs');
  const { decodeTga } = require('../electron/openmap.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-openmap-retail-'));
  const put = (rel, data) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), data);
  };
  put(
    'Data/Retail/World.lua',
    '-- yards: [mapa] = { { x0, x1 } } (llaves en un comentario)\nlocal _, ns = ...\nns.MapWorld = {\n\tcontinents = { 12, 13 },\n\tzones = {\n\t\t[1] = 1,   -- Durotar\n\t\t[85] = 2,   -- Orgrimmar\n\t},\n\tyards = {},\n}\n',
  );
  put(
    'Data/Retail/Territories.lua',
    'local _, ns = ...\nns.MapTerritories = {\n\t[1] = true,   -- Durotar\n}\nns.MapBackLands = {\n\t[12] = true,   -- Kalimdor\n}\nns.MapBlank = {[504] = true}\nns.MapOff = {\n\t[1] = { [2] = true },   -- Durotar\n}\n',
  );
  put('Data/Retail/Reveal.lua', 'local _, ns = ...\nns.MapReveal = {\n\t[7] = {["60:50:20:10"] = "501", ["8:8:0:0"] = "504"},\n}\n');
  // El territorio de Durotar: la mitad izquierda sí (alfa 255), la derecha no. TGA de 32 bits, de arriba abajo.
  const tga = Buffer.alloc(18 + 4 * 4 * 4);
  tga[2] = 2;
  tga.writeUInt16LE(4, 12);
  tga.writeUInt16LE(4, 14);
  tga[16] = 32;
  tga[17] = 8 | 0x20;
  for (let i = 0; i < 16; i++) tga.set([255, 255, 255, i % 4 < 2 ? 255 : 0], 18 + i * 4);
  put('Media/Textures/Retail/MapTerritory/1.tga', tga);

  const data = readRetailData(dir);
  assert.deepEqual(data.continents, [12, 13]);
  assert.deepEqual([...data.zones], [[1, 1], [85, 2]]);
  assert.ok(data.territories.has(1) && data.backLands.has(12) && data.blank.has(504) && data.off.get(1).has(2));
  assert.deepEqual(data.reveal.get(7).map((p) => [p.key, p.files]), [['60:50:20:10', [501]], ['8:8:0:0', [504]]]);
  assert.equal(readRetailData(path.join(dir, 'no-hay')), null, 'sin OpenMap para Retail, nada');

  // Dónde va cada uno: los que tienen arte y sitio (Orgrimmar no), en unidades del mundo (el 947 de Retail).
  const frame = {
    world: [3840, 2560],
    continents: [{ cont: 1, mapID: 12, rect: [0.1, 0.3, 0.3, 0.7] }],
    zones: { 1: [0.2, 0.22, 0.5, 0.53] },
    arts: [
      { mapID: 12, artID: 3, art: [1002, 668], tile: [256, 256], files: [1201] },
      { mapID: 1, artID: 7, art: [300, 100], tile: [256, 256], files: [101, 102] },
    ],
  };
  const maps = retailMaps(data, frame);
  assert.deepEqual(maps.map((m) => [m.id, m.kind]), [[12, 'c'], [1, 'z']]);
  assert.deepEqual(maps[1].rect.map((v) => Math.round(v * 10) / 10), [768, 1280, 76.8, 76.8]);
  assert.equal(maps[0].minLevel, 0);
  assert.equal(retailMaps(data, { ...frame, arts: [{ mapID: 12, artID: 3, art: [3840, 2560], tile: [256, 256], files: [1] }] })[0].minLevel, 1, 'el arte enorme, a la mitad como mucho');

  // Durotar: su arte base (la tesela 2 está fuera de su territorio y no se pide), encima la pieza de lo explorado (la
  // vacía tampoco se pide) y su territorio.
  const solid = (side, rgba) => ({ width: side, height: side, rgba: new Uint8Array(side * side * 4).map((_, i) => rgba[i % 4]) });
  const asked = [];
  const readTile = (fid, lv) => {
    asked.push(fid);
    if (fid === 101) return solid(256 >> lv, [128, 128, 128, 255]);
    if (fid === 501) return solid(128 >> lv, [255, 0, 0, 255]);
    return null;
  };
  const img = composeMap(maps[1], 0, { data, frame, dir, readTile, decodeTga });
  assert.deepEqual([img.width, img.height], [300, 100]);
  assert.deepEqual(asked.sort((a, b) => a - b), [101, 501]);
  const px = (im, x, y) => [...im.rgba.subarray((y * im.width + x) * 4, (y * im.width + x) * 4 + 4)];
  assert.deepEqual(px(img, 5, 5), [128, 128, 128, 255], 'el arte base, en su territorio');
  assert.deepEqual(px(img, 30, 20), [255, 0, 0, 255], 'la pieza de lo explorado, encima');
  assert.deepEqual(px(img, 100, 20), [128, 128, 128, 255], 'la pieza solo llega a su ancho');
  assert.equal(px(img, 290, 50)[3], 0, 'fuera de su territorio, transparente');
  const half = composeMap(maps[1], 1, { data, frame, dir, readTile, decodeTga });
  assert.deepEqual([half.width, half.height], [150, 50]);
  assert.deepEqual(px(half, 15, 10), [255, 0, 0, 255]);
  // Sin nada que poner (sin teselas del juego), nada.
  assert.equal(composeMap(maps[0], 0, { data, frame, dir, readTile: () => null, decodeTga }), null);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log('OK: todas las pruebas del mapa pasaron');
