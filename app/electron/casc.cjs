// Lee archivos del juego de su almacén local (CASC: World of Warcraft\Data), sin red y sin tocar nada.
// Para el mapa del Diario: los cuadros del minimapa y los mapas de las capitales (electron/openmap.cjs).
//
// Cómo se llega de un FileDataID a sus bytes:
//   .build.info (el producto activo, «wowf») -> su build config (Data\config\..): las claves de root y encoding
//   root:     FileDataID -> clave de contenido (CKey)
//   encoding: CKey -> clave codificada (EKey)
//   índices:  Data\data\*.idx: EKey (9 primeros bytes) -> archivo data.NNN, posición y tamaño
//   data.NNN: 30 bytes de cabecera y el archivo en BLTE (trozos sin comprimir, zlib o anidados)
// root y encoding son grandes (encoding: 141 MB): se leen una vez por build, en un hilo aparte
// (casc-worker.cjs), y lo que hace falta se guarda en caché. Lo demás (índices y data.NNN) es directo.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

/** La fila de .build.info del producto (la activa si hay varias), o null. */
function readBuildInfo(wowRoot, product) {
  let text;
  try {
    text = fs.readFileSync(path.join(wowRoot, '.build.info'), 'utf8');
  } catch {
    return null;
  }
  const [head, ...rows] = text.split(/\r?\n/).filter((l) => l.trim());
  if (!head) return null;
  const cols = head.split('|').map((c) => c.split('!')[0]);
  const list = rows.map((r) => Object.fromEntries(r.split('|').map((v, i) => [cols[i], v])));
  const mine = list.filter((r) => r.Product === product);
  return mine.find((r) => r.Active === '1') || mine[0] || null;
}

/** Un archivo de configuración (build o CDN): { clave: [valores] }. */
function readConfig(dataDir, key) {
  const text = fs.readFileSync(path.join(dataDir, 'config', key.slice(0, 2), key.slice(2, 4), key), 'utf8');
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^([\w-]+)\s*=\s*(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim().split(/\s+/);
  }
  return out;
}

// ---------- Índices locales ----------

function loadIndices(dataDir) {
  const dir = path.join(dataDir, 'data');
  const latest = new Map(); // cubo -> { file, version }
  for (const f of fs.readdirSync(dir)) {
    if (!/^[0-9a-f]{10}\.idx$/i.test(f)) continue;
    const bucket = parseInt(f.slice(0, 2), 16);
    const version = parseInt(f.slice(2, 10), 16);
    if (!latest.has(bucket) || latest.get(bucket).version < version) latest.set(bucket, { file: f, version });
  }
  const buckets = [];
  for (const [bucket, { file }] of latest) {
    const buf = fs.readFileSync(path.join(dir, file));
    const headerSize = buf.readUInt32LE(0);
    const sizeLen = buf[12];
    const offLen = buf[13];
    const keyLen = buf[14];
    const offBits = buf[15];
    let p = (8 + headerSize + 15) & ~15;
    const entriesSize = buf.readUInt32LE(p);
    p += 8;
    const rec = keyLen + offLen + sizeLen;
    buckets[bucket] = { buf, start: p, count: Math.floor(entriesSize / rec), keyLen, offLen, sizeLen, offBits, rec };
  }
  return buckets;
}

const bucketOf = (key) => {
  let x = 0;
  for (let i = 0; i < 9; i++) x ^= key[i];
  return (x & 0xf) ^ (x >> 4);
};

/** Dónde está una EKey en los data.NNN: { archive, offset, size } o null. */
function locate(buckets, ekey) {
  const b = buckets[bucketOf(ekey)];
  if (!b) return null;
  const want = ekey.subarray(0, b.keyLen);
  let lo = 0;
  let hi = b.count - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const at = b.start + mid * b.rec;
    const cmp = Buffer.compare(b.buf.subarray(at, at + b.keyLen), want);
    if (cmp === 0) {
      let v = 0;
      for (let i = 0; i < b.offLen; i++) v = v * 256 + b.buf[at + b.keyLen + i];
      const span = 2 ** b.offBits;
      return { archive: Math.floor(v / span), offset: v % span, size: b.buf.readUInt32LE(at + b.keyLen + b.offLen) };
    }
    if (cmp < 0) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

// ---------- BLTE ----------

function blteChunk(c) {
  switch (c[0]) {
    case 0x4e: // N: tal cual
      return c.subarray(1);
    case 0x5a: // Z: zlib
      return zlib.inflateSync(c.subarray(1));
    case 0x46: // F: otro BLTE dentro
      return blte(c.subarray(1));
    default: // E: cifrado (sin su clave no se puede leer)
      throw new Error(`BLTE: trozo de tipo ${String.fromCharCode(c[0])}`);
  }
}

function blte(buf) {
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x424c5445) throw new Error('no es BLTE');
  const headerSize = buf.readUInt32BE(4);
  if (headerSize === 0) return blteChunk(buf.subarray(8));
  const count = buf.readUInt32BE(8) & 0xffffff;
  const parts = [];
  let info = 12;
  let at = headerSize;
  for (let i = 0; i < count; i++) {
    const size = buf.readUInt32BE(info);
    info += 24;
    parts.push(blteChunk(buf.subarray(at, at + size)));
    at += size;
  }
  return parts.length === 1 ? parts[0] : Buffer.concat(parts);
}

// ---------- El almacén ----------

/**
 * Abre el almacén de WoW (wowRoot: la carpeta «World of Warcraft», la de .build.info y Data). null si no hay.
 * read(ekeyHex): los bytes de un archivo. readEncoding()/readRoot(): los grandes, para casc-worker.cjs.
 */
function openCasc(wowRoot, product = 'wowf') {
  const info = readBuildInfo(wowRoot, product);
  if (!info || !info['Build Key']) return null;
  const dataDir = path.join(wowRoot, 'Data');
  let build;
  try {
    build = readConfig(dataDir, info['Build Key']);
  } catch {
    return null;
  }
  let buckets = null;
  const fds = new Map();
  const handle = (archive) => {
    let fd = fds.get(archive);
    if (fd === undefined) {
      fd = fs.openSync(path.join(dataDir, 'data', `data.${String(archive).padStart(3, '0')}`), 'r');
      fds.set(archive, fd);
    }
    return fd;
  };

  function read(ekeyHex) {
    if (!buckets) buckets = loadIndices(dataDir);
    const where = locate(buckets, Buffer.from(ekeyHex, 'hex'));
    if (!where) return null;
    const buf = Buffer.alloc(where.size);
    const got = fs.readSync(handle(where.archive), buf, 0, where.size, where.offset);
    if (got < where.size) return null;
    // Lo normal: 30 bytes de cabecera y el BLTE. En Retail, algunas claves tienen además otra entrada en el índice que
    // apunta al BLTE directamente (30 bytes más adelante y 30 más corta), y la búsqueda puede dar con cualquiera.
    if (buf.length >= 8 && buf.readUInt32BE(0) === 0x424c5445) return blte(buf);
    if (where.size <= 30) return null;
    return blte(buf.subarray(30));
  }

  return {
    buildKey: info['Build Key'],
    version: info.Version || '',
    /** CKey y EKey del encoding, y CKey del root (sacadas del build config). */
    keys: { encoding: build.encoding?.[1] || '', root: build.root?.[0] || '' },
    read,
    close() {
      for (const fd of fds.values()) fs.closeSync(fd);
      fds.clear();
    },
  };
}

// ---------- encoding y root (grandes: casc-worker.cjs) ----------

/** CKey -> EKey para las CKeys pedidas (Set de hex). */
function encodingLookup(buf, wanted) {
  const out = new Map();
  if (buf.toString('latin1', 0, 2) !== 'EN') throw new Error('no es un encoding');
  const ckeySize = buf[3];
  const ekeySize = buf[4];
  const pageSize = buf.readUInt16BE(5) * 1024;
  const pageCount = buf.readUInt32BE(9);
  const especSize = buf.readUInt32BE(18);
  const pages = 22 + especSize + pageCount * (ckeySize + 16);
  for (let i = 0; i < pageCount && out.size < wanted.size; i++) {
    let p = pages + i * pageSize;
    const end = p + pageSize;
    while (p < end) {
      const n = buf[p];
      if (!n) break;
      const ckey = buf.toString('hex', p + 6, p + 6 + ckeySize);
      if (wanted.has(ckey)) out.set(ckey, buf.toString('hex', p + 6 + ckeySize, p + 6 + ckeySize + ekeySize));
      p += 6 + ckeySize + n * ekeySize;
    }
  }
  return out;
}

const NO_NAME_HASH = 0x10000000;
const LOCALE_PREFERRED = 0x2 | 0x1000; // enUS y esMX

/** FileDataID -> CKey para los pedidos (Set de números), del root moderno (MFST, versiones 1 y 2). */
function rootLookup(buf, wanted) {
  const out = new Map();
  if (buf.readUInt32LE(0) !== 0x4d465354) throw new Error('root sin cabecera MFST');
  let p = 4;
  let version = 0;
  let named = 0;
  const maybeSize = buf.readUInt32LE(4);
  if (maybeSize === 24 || maybeSize === 20) {
    version = buf.readUInt32LE(8);
    named = buf.readUInt32LE(16);
    p = maybeSize;
  } else {
    named = buf.readUInt32LE(8);
    p = 12;
  }
  while (p + 12 <= buf.length) {
    const n = buf.readUInt32LE(p);
    let locale;
    let content;
    if (version >= 2) {
      locale = buf.readUInt32LE(p + 4);
      content = (buf.readUInt32LE(p + 8) | buf.readUInt32LE(p + 12) | (buf[p + 16] << 17)) >>> 0;
      p += 17;
    } else {
      content = buf.readUInt32LE(p + 4);
      locale = buf.readUInt32LE(p + 8);
      p += 12;
    }
    const ids = p;
    const keys = ids + n * 4;
    let fid = -1;
    for (let i = 0; i < n; i++) {
      fid += 1 + buf.readInt32LE(ids + i * 4);
      if (!wanted.has(fid)) continue;
      const ckey = buf.toString('hex', keys + i * 16, keys + i * 16 + 16);
      // Si sale en varios bloques (idiomas), mejor el del idioma del cliente.
      if (!out.has(fid) || locale & LOCALE_PREFERRED) out.set(fid, ckey);
    }
    p = keys + n * 16;
    if (named > 0 && !(content & NO_NAME_HASH)) p += n * 8;
  }
  return out;
}

/** FileDataID -> EKey (hex) de los pedidos: lee root y encoding enteros (lento: en un hilo aparte). */
function resolveFileIds(casc, fileIds) {
  const encoding = casc.read(casc.keys.encoding);
  if (!encoding) throw new Error('no se encuentra el encoding');
  const rootE = encodingLookup(encoding, new Set([casc.keys.root])).get(casc.keys.root);
  const root = rootE && casc.read(rootE);
  if (!root) throw new Error('no se encuentra el root');
  const ckeys = rootLookup(root, new Set(fileIds));
  const ekeys = encodingLookup(encoding, new Set(ckeys.values()));
  const out = {};
  for (const [fid, ckey] of ckeys) {
    const e = ekeys.get(ckey);
    if (e) out[fid] = e;
  }
  return out;
}

module.exports = { openCasc, resolveFileIds, blte, readBuildInfo, encodingLookup, rootLookup };
