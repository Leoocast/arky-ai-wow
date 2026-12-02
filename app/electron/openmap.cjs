// El mapa del mundo de OpenMap para el Diario: las rayas de por donde fuiste encima.
//
// OpenMap (Interface\AddOns\OpenMap, código MIT; su arte es de Blizzard) une todas las zonas en un solo mapa.
// No se copia nada en el instalador: si el jugador lo tiene instalado, se leen de su carpeta
//   Media\Textures\Forever\MapArt\947_<n>.tga   el mapa de Azeroth (uiMap 947) sin los rótulos del mar,
//                                              4 x 3 teselas de 256 px, un píxel por unidad del mundo
//   Media\Textures\Forever\MapZones\<i>_<j>.blp  todas las zonas ya pintadas encima, teselas de 512 px
//                                              (Data\Forever\ZoneArt.lua: px por unidad, tamaño y paso)
// y se sirven a la interfaz como PNG con arkymap://t/...
//
// Para acercarse más (el «súper zoom» de OpenMap, su Map\Close.lua): el minimapa del juego encima, sacado de los
// archivos del propio juego (CASC, casc.cjs: cuadros de 512 px, Data\Forever\Minimap.lua dice cuál es cuál), y el mapa
// propio de las capitales, que las teselas de OpenMap no traen. Dónde caen los dos lo dice el addon (ArkyDB.mapa).
//
// Coordenadas: «unidades del mundo» = píxeles del arte del mapa 947 (1002 x 668), las mismas que guarda el
// addon en la traza de cada día. La tesela i, j de MapZones cubre de i * step / px a (i + 1) * step / px; de sus
// size px, los (size - step) / 2 de cada borde son de las vecinas (Map\Stitch.lua de OpenMap, Baked.Build).
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { openCasc, resolveFileIds } = require('./casc.cjs');
// (se carga al pedirlo: openmap-retail.cjs usa decodeTga de aquí)
const retail = () => require('./openmap-retail.cjs');

const TEX = ['Media', 'Textures', 'Forever'];
const WORLD_ART = { cols: 4, rows: 3, tile: 256, width: 1002, height: 668 };

// ---------- BLP2 (texturas de WoW) ----------

/** Decodifica un .blp (BLP2: DXT1, DXT3, DXT5, paleta o BGRA) en el nivel de mipmap pedido: { width, height, rgba }. */
function decodeBlp(buf, level = 0) {
  if (buf.length < 148 || buf.toString('latin1', 0, 4) !== 'BLP2') throw new Error('no es un BLP2');
  const compression = buf[8];
  const alphaDepth = buf[9];
  const alphaType = buf[10];
  const hasMips = buf[11];
  const w0 = buf.readUInt32LE(12);
  const h0 = buf.readUInt32LE(16);
  let lv = hasMips ? Math.max(0, Math.floor(level)) : 0;
  while (lv > 0 && (buf.readUInt32LE(20 + lv * 4) === 0 || buf.readUInt32LE(84 + lv * 4) === 0)) lv--;
  const offset = buf.readUInt32LE(20 + lv * 4);
  const size = buf.readUInt32LE(84 + lv * 4);
  const width = Math.max(1, w0 >> lv);
  const height = Math.max(1, h0 >> lv);
  if (offset + size > buf.length) throw new Error('BLP cortado');
  const data = buf.subarray(offset, offset + size);
  const rgba = new Uint8Array(width * height * 4);
  if (compression === 2) {
    const kind = alphaType === 7 ? 5 : alphaDepth > 1 ? 3 : 1;
    decodeDxt(data, width, height, kind, alphaDepth > 0, rgba);
  } else if (compression === 1) {
    const palette = buf.subarray(148, 148 + 1024);
    const n = width * height;
    for (let p = 0; p < n; p++) {
      const c = data[p] * 4;
      rgba[p * 4] = palette[c + 2];
      rgba[p * 4 + 1] = palette[c + 1];
      rgba[p * 4 + 2] = palette[c];
      rgba[p * 4 + 3] = paletteAlpha(data, n, p, alphaDepth);
    }
  } else if (compression === 3) {
    for (let p = 0; p < width * height; p++) {
      rgba[p * 4] = data[p * 4 + 2];
      rgba[p * 4 + 1] = data[p * 4 + 1];
      rgba[p * 4 + 2] = data[p * 4];
      rgba[p * 4 + 3] = data[p * 4 + 3];
    }
  } else {
    throw new Error(`BLP con compresión ${compression}`);
  }
  return { width, height, rgba };
}

/**
 * Igual que decodeBlp, pero leyendo del archivo solo la cabecera y el nivel pedido: de lejos, un nivel
 * pequeño de cada tesela pesa mucho menos que el archivo entero.
 */
function readBlp(file, level = 0) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(148 + 1024);
    const got = fs.readSync(fd, head, 0, head.length, 0);
    if (got < 148 || head.toString('latin1', 0, 4) !== 'BLP2') throw new Error('no es un BLP2');
    let lv = head[11] ? Math.max(0, Math.floor(level)) : 0;
    while (lv > 0 && (head.readUInt32LE(20 + lv * 4) === 0 || head.readUInt32LE(84 + lv * 4) === 0)) lv--;
    const offset = head.readUInt32LE(20 + lv * 4);
    const size = head.readUInt32LE(84 + lv * 4);
    // Un BLP de una pieza: la cabecera con ese nivel como el primero (los demás, vacíos).
    const buf = Buffer.alloc(148 + 1024 + size);
    head.copy(buf, 0, 0, 148 + 1024);
    buf.fill(0, 20, 148);
    buf.writeUInt32LE(148 + 1024, 20);
    buf.writeUInt32LE(size, 84);
    buf.writeUInt32LE(Math.max(1, head.readUInt32LE(12) >> lv), 12);
    buf.writeUInt32LE(Math.max(1, head.readUInt32LE(16) >> lv), 16);
    if (fs.readSync(fd, buf, 148 + 1024, size, offset) < size) throw new Error('BLP cortado');
    return decodeBlp(buf, 0);
  } finally {
    fs.closeSync(fd);
  }
}

function paletteAlpha(data, n, p, depth) {
  if (depth === 8) return data[n + p];
  if (depth === 4) return ((data[n + (p >> 1)] >> ((p & 1) * 4)) & 0xf) * 17;
  if (depth === 1) return (data[n + (p >> 3)] >> (p & 7)) & 1 ? 255 : 0;
  return 255;
}

const c565 = (c, out, o) => {
  out[o] = ((c >> 11) & 31) * 255 / 31;
  out[o + 1] = ((c >> 5) & 63) * 255 / 63;
  out[o + 2] = (c & 31) * 255 / 31;
};

function decodeDxt(data, width, height, kind, dxt1Alpha, out) {
  const bw = Math.ceil(width / 4);
  const bh = Math.ceil(height / 4);
  const blockSize = kind === 1 ? 8 : 16;
  const colors = new Float32Array(16);
  const alphas = new Uint8Array(8);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const b = (by * bw + bx) * blockSize;
      if (b + blockSize > data.length) return;
      const cb = kind === 1 ? b : b + 8;
      const c0 = data[cb] | (data[cb + 1] << 8);
      const c1 = data[cb + 2] | (data[cb + 3] << 8);
      c565(c0, colors, 0);
      c565(c1, colors, 4);
      colors[3] = colors[7] = colors[11] = colors[15] = 255;
      const four = kind !== 1 || c0 > c1;
      for (let k = 0; k < 3; k++) {
        if (four) {
          colors[8 + k] = (2 * colors[k] + colors[4 + k]) / 3;
          colors[12 + k] = (colors[k] + 2 * colors[4 + k]) / 3;
        } else {
          colors[8 + k] = (colors[k] + colors[4 + k]) / 2;
          colors[12 + k] = 0;
        }
      }
      if (!four && dxt1Alpha) colors[15] = 0;
      if (kind === 5) {
        alphas[0] = data[b];
        alphas[1] = data[b + 1];
        if (alphas[0] > alphas[1]) {
          for (let k = 1; k < 7; k++) alphas[k + 1] = ((7 - k) * alphas[0] + k * alphas[1]) / 7;
        } else {
          for (let k = 1; k < 5; k++) alphas[k + 1] = ((5 - k) * alphas[0] + k * alphas[1]) / 5;
          alphas[6] = 0;
          alphas[7] = 255;
        }
      }
      const bits = data.readUInt32LE(cb + 4);
      // Los 48 bits de índices de alfa de DXT5, en dos trozos de 24 (cabe en un número sin perder nada).
      const aLo = kind === 5 ? data[b + 2] | (data[b + 3] << 8) | (data[b + 4] << 16) : 0;
      const aHi = kind === 5 ? data[b + 5] | (data[b + 6] << 8) | (data[b + 7] << 16) : 0;
      for (let py = 0; py < 4; py++) {
        const y = by * 4 + py;
        if (y >= height) break;
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const i = py * 4 + px;
          const ci = ((bits >>> (i * 2)) & 3) * 4;
          const o = (y * width + x) * 4;
          out[o] = colors[ci];
          out[o + 1] = colors[ci + 1];
          out[o + 2] = colors[ci + 2];
          if (kind === 5) {
            const ai = i < 8 ? (aLo >> (i * 3)) & 7 : (aHi >> ((i - 8) * 3)) & 7;
            out[o + 3] = alphas[ai];
          } else if (kind === 3) {
            const nib = (data[b + (i >> 1)] >> ((i & 1) * 4)) & 0xf;
            out[o + 3] = nib * 17;
          } else {
            out[o + 3] = colors[ci + 3];
          }
        }
      }
    }
  }
}

// ---------- TGA (sin comprimir o RLE, 24 o 32 bits) ----------

function decodeTga(buf) {
  const idLen = buf[0];
  const type = buf[2];
  const width = buf.readUInt16LE(12);
  const height = buf.readUInt16LE(14);
  const bpp = buf[16] >> 3;
  const topDown = (buf[17] & 0x20) !== 0;
  if ((type !== 2 && type !== 10) || (bpp !== 3 && bpp !== 4)) throw new Error('TGA no admitido');
  const rgba = new Uint8Array(width * height * 4);
  let p = 18 + idLen + (buf[1] ? buf.readUInt16LE(5) * (buf[7] >> 3) : 0);
  const put = (n, src) => {
    const row = Math.floor(n / width);
    const y = topDown ? row : height - 1 - row;
    const o = (y * width + (n % width)) * 4;
    rgba[o] = buf[src + 2];
    rgba[o + 1] = buf[src + 1];
    rgba[o + 2] = buf[src];
    rgba[o + 3] = bpp === 4 ? buf[src + 3] : 255;
  };
  const total = width * height;
  if (type === 2) {
    for (let n = 0; n < total; n++, p += bpp) put(n, p);
  } else {
    let n = 0;
    while (n < total && p < buf.length) {
      const head = buf[p++];
      const count = (head & 0x7f) + 1;
      if (head & 0x80) {
        for (let k = 0; k < count && n < total; k++) put(n++, p);
        p += bpp;
      } else {
        for (let k = 0; k < count && n < total; k++, p += bpp) put(n++, p);
      }
    }
  }
  return { width, height, rgba };
}

// ---------- PNG ----------

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bufs) {
  let c = -1;
  for (const b of bufs) for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const name = Buffer.from(type, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32([name, data]));
  return Buffer.concat([len, name, data, crc]);
}
function encodePng({ width, height, rgba }) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 3 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- OpenMap ----------

/** Lee de Data\Forever\ZoneArt.lua cómo están cortadas las teselas: { px, size, step, tiles: [[i, j], ...] } o null. */
function readZoneArt(dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, 'Data', 'Forever', 'ZoneArt.lua'), 'utf8');
  } catch {
    return null;
  }
  const num = (key) => {
    const m = new RegExp(`\\b${key}\\s*=\\s*(\\d+)`).exec(text);
    return m ? Number(m[1]) : 0;
  };
  const px = num('px');
  const size = num('size');
  const step = num('step');
  const list = /\btiles\s*=\s*\{([^}]*)\}/.exec(text);
  if (!px || !size || !step || step > size || !list) return null;
  const tiles = (list[1].replace(/--[^\n]*/g, '').match(/\d+/g) || []).map(Number).map((k) => [Math.floor(k / 256), k % 256]);
  return tiles.length ? { px, size, step, tiles } : null;
}

// El .toc de OpenMap de cada versión del juego: Retail lee el suyo (OpenMap_Mainline.toc) si lo hay.
const TOCS = { Forever: ['OpenMap.toc'], Retail: ['OpenMap_Mainline.toc', 'OpenMap.toc'] };
const tocOf = (dir, client = 'Forever') => TOCS[client].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f)) || '';

function readVersion(dir, client = 'Forever') {
  try {
    const toc = fs.readFileSync(tocOf(dir, client), 'utf8');
    const m = /^##\s*Version:\s*(.+)$/m.exec(toc);
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

/** La imagen a la mitad (cada píxel, la media de cuatro). */
function halve({ width, height, rgba }) {
  const w = width >> 1;
  const h = height >> 1;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = ((y * 2) * width + x * 2) * 4;
      const b = a + width * 4;
      const o = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) out[o + k] = (rgba[a + k] + rgba[a + 4 + k] + rgba[b + k] + rgba[b + 4 + k] + 2) >> 2;
    }
  }
  return { width: w, height: h, rgba: out };
}

/** El trozo de la imagen entre l y r (ancho) y t y b (alto), de 0 a 1; null si no queda nada. */
function crop({ width, height, rgba }, l, r, t, b) {
  const x0 = Math.max(0, Math.round(l * width));
  const x1 = Math.min(width, Math.round(r * width));
  const y0 = Math.max(0, Math.round(t * height));
  const y1 = Math.min(height, Math.round(b * height));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return null;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) out.set(rgba.subarray(((y0 + y) * width + x0) * 4, ((y0 + y) * width + x1) * 4), y * w * 4);
  return { width: w, height: h, rgba: out };
}

/** Los cuadros del minimapa del juego (Data\Forever\Minimap.lua): Map(continente -> Map(x * 64 + y -> FileDataID)). */
function readMinimap(dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, 'Data', 'Forever', 'Minimap.lua'), 'utf8');
  } catch {
    return null;
  }
  const start = text.indexOf('ns.MapMinimap');
  if (start < 0) return null;
  const out = new Map();
  let depth = 0;
  let cont = null;
  const re = /\[(\d+)\]\s*=\s*(\{|\d+)|\{|\}/g;
  re.lastIndex = text.indexOf('{', start);
  for (let m; (m = re.exec(text)); ) {
    if (m[0] === '{') depth++;
    else if (m[0] === '}') {
      depth--;
      if (depth === 0) break;
      if (depth === 1) cont = null;
    } else if (m[2] === '{') {
      depth++;
      if (depth === 2) {
        cont = new Map();
        out.set(Number(m[1]), cont);
      }
    } else if (cont && depth === 2) cont.set(Number(m[1]), Number(m[2]));
  }
  return out.size ? out : null;
}

/** El producto del juego de esta carpeta (.flavor.info: «wowf» en WoW Forever). */
function readFlavor(wowPath) {
  try {
    const rows = fs.readFileSync(path.join(wowPath, '.flavor.info'), 'utf8').split(/\r?\n/).filter((l) => l.trim());
    return rows[1] ? rows[1].trim() : '';
  } catch {
    return '';
  }
}

const CITY_MASKS = [1454, 1455, 1456, 1458]; // las capitales que OpenMap recorta (MapCityMask); las demás, en redondo

/**
 * getWowPath(): la carpeta de la versión del juego del personaje que se ve (_forever_ o _retail_). getMapFrame():
 * ArkyDB.mapa leído (addon 1.0.4; en Retail, con el arte de cada mapa: addon 1.0.10), o null.
 * cacheDir: dónde guardar qué EKey tiene cada archivo del juego (una vez por build).
 * info() dice si hay mapa y cómo se reparte; handler atiende arkymap://t/...:
 *   world/<n>.png               el mapa de Azeroth (WoW Forever: n de 1 a 12, de OpenMap; Retail: sus teselas del juego)
 *   z<nivel>/<i>_<j>.png        una tesela de zonas de OpenMap en ese nivel de mipmap (0 = 512 px, 1 = 256 px...)
 *   mm<nivel>/<c>_<k>.png       un cuadro del minimapa del juego (continente c, cuadro k = x * 64 + y)
 *   city<nivel>/<mapa>_<n>.png  la pieza n (desde 0) del mapa de una capital, del juego
 *   miniland/<mapa>.png, citymask/<mapa>.png, feather-round.png   las máscaras de OpenMap
 *   map<nivel>/<mapa>.png       Retail: un continente, una zona o una ciudad armado (openmap-retail.cjs)
 */
function createOpenMap({ getWowPath, getMapFrame = () => null, cacheDir = '' }) {
  const cache = new Map(); // ruta -> PNG
  let cacheBytes = 0;
  const MAX_BYTES = 160 * 1024 * 1024;
  let known = { dir: '', stamp: '', info: null, minimap: null, retail: null };
  let store = null; // { wow, checked, casc, ekeys: { fid: ekey }, file, tried }

  const folder = () => {
    const wow = getWowPath();
    return wow ? path.join(wow, 'Interface', 'AddOns', 'OpenMap') : '';
  };
  // La versión del juego de la carpeta: Retail («wow» en su .flavor.info) o WoW Forever (lo demás, como hasta ahora).
  const clientOf = (wow) => (wow && readFlavor(wow) === 'wow' ? 'Retail' : 'Forever');

  /** Lo que depende de la carpeta de OpenMap (se vuelve a leer si cambia su .toc). */
  function base() {
    const dir = folder();
    const client = clientOf(getWowPath());
    let stamp = '';
    try {
      stamp = dir ? `${client}:${fs.statSync(tocOf(dir, client)).mtimeMs}` : '';
    } catch {
      stamp = '';
    }
    if (known.dir === dir && known.stamp === stamp) return known;
    let result = null;
    let data = null;
    if (stamp && client === 'Retail') {
      // Retail: sin teselas de OpenMap (tiles vacío); el mapa de Azeroth y los demás mapas salen del juego (info).
      data = retail().readRetailData(dir);
      if (data) result = { version: `${readVersion(dir, client)}-retail`, client: 'retail', px: 1, size: 512, step: 512, tiles: [], world: null };
    } else if (stamp) {
      const tex = path.join(dir, ...TEX);
      const art = readZoneArt(dir);
      if (art && fs.existsSync(path.join(tex, 'MapZones', `${art.tiles[0][0]}_${art.tiles[0][1]}.blp`))) {
        const world = fs.existsSync(path.join(tex, 'MapArt', '947_1.tga'));
        result = { version: readVersion(dir), ...art, world: world ? WORLD_ART : null };
      }
    }
    cache.clear();
    cacheBytes = 0;
    known = { dir, stamp, info: result, minimap: result && !data ? readMinimap(dir) : null, retail: data };
    return known;
  }

  // ---- Archivos del juego (CASC) ----

  /** El almacén del juego, si se puede abrir (se vuelve a mirar cada minuto por si el juego se actualizó). */
  function game() {
    const wow = getWowPath();
    if (!wow) return null;
    if (store && store.wow === wow && Date.now() - store.checked < 60000) return store;
    const casc = openCasc(path.dirname(wow), readFlavor(wow) || 'wowf');
    if (!casc) {
      if (store) store.casc.close();
      store = null;
      return null;
    }
    if (store && store.wow === wow && store.casc.buildKey === casc.buildKey) {
      store.checked = Date.now();
      return store;
    }
    if (store) store.casc.close();
    let ekeys = {};
    const file = cacheDir ? path.join(cacheDir, `casc-${casc.buildKey}.json`) : '';
    try {
      if (file) ekeys = JSON.parse(fs.readFileSync(file, 'utf8')) || {};
    } catch {
      ekeys = {};
    }
    store = { wow, checked: Date.now(), casc, ekeys, file, tried: new Set() };
    return store;
  }

  /** La EKey de un archivo del juego. La primera vez se buscan todos los del mapa de golpe (lee root y encoding). */
  function ekeyOf(fid) {
    const g = game();
    if (!g) return null;
    if (g.ekeys[fid]) return g.ekeys[fid];
    if (g.tried.has(fid)) return null;
    const wanted = new Set([fid]);
    for (const m of known.minimap?.values() ?? []) for (const f of m.values()) wanted.add(f);
    for (const c of getMapFrame()?.cities ?? []) for (const f of c.files) if (f) wanted.add(f);
    // Retail: el arte de todos sus mapas y las piezas de lo explorado de sus zonas.
    if (known.retail) for (const f of retail().retailFiles(known.retail, getMapFrame())) wanted.add(f);
    for (const f of wanted) g.tried.add(f);
    Object.assign(g.ekeys, resolveFileIds(g.casc, [...wanted].filter((f) => !g.ekeys[f])));
    if (g.file) {
      try {
        fs.mkdirSync(path.dirname(g.file), { recursive: true });
        fs.writeFileSync(g.file, JSON.stringify(g.ekeys));
      } catch {
        /* sin caché: se volverá a buscar la próxima vez */
      }
    }
    return g.ekeys[fid] || null;
  }

  function gameBlp(fid, level) {
    const e = fid ? ekeyOf(fid) : null;
    const buf = e && store ? store.casc.read(e) : null;
    if (!buf) return null;
    // Los cuadros del minimapa no traen mipmaps: de lejos se reducen aquí (si no, irían siempre de 512 px).
    let img = decodeBlp(buf, level);
    const want = Math.max(1, buf.readUInt32LE(12) >> level);
    while (img.width > want && img.width >= 2 && img.height >= 2) img = halve(img);
    return img;
  }

  /** El arte del mapa de Azeroth de Retail (lo guarda el addon 1.0.10), o null. */
  const retailWorld = (frame) => frame?.arts?.find((a) => a.mapID === 947) ?? null;

  /**
   * Retail: el mapa de Azeroth del juego (world: sus teselas, un píxel por unidad del mundo) y los mapas que van
   * encima (maps, ver openmap-retail.cjs). Sin el arte (addon anterior a la 1.0.10, o aún sin /reload), maps va vacío.
   */
  function retailInfo(b) {
    if (!game()) return null;
    const frame = getMapFrame();
    const w = retailWorld(frame);
    const lite = frame ? { ...frame, arts: undefined } : null;
    return {
      ...b.info,
      world: w
        ? { cols: Math.ceil(w.art[0] / w.tile[0]), rows: Math.ceil(w.art[1] / w.tile[1]), tile: w.tile[0], width: w.art[0], height: w.art[1] }
        : null,
      worldSize: frame?.world ?? null,
      game: true,
      minimap: null,
      frame: lite,
      cityMasks: [],
      maps: w ? retail().retailMaps(b.retail, frame) : [],
    };
  }

  function info() {
    const b = base();
    if (!b.info) return null;
    if (b.retail) return retailInfo(b);
    const g = b.minimap ? game() : null;
    const tex = path.join(b.dir, ...TEX);
    return {
      ...b.info,
      // El minimapa y las capitales del juego: si se puede leer el juego (y, para colocarlos, el addon dijo dónde caen).
      game: Boolean(g),
      minimap: g ? Object.fromEntries([...b.minimap].map(([c, m]) => [c, [...m.keys()]])) : null,
      frame: getMapFrame() || null,
      cityMasks: CITY_MASKS.filter((id) => fs.existsSync(path.join(tex, 'MapCityMask', `${id}.tga`))),
    };
  }

  function render(pathname) {
    // Un trozo de una textura del juego (un «atlas»): el retrato nuevo de cada raza (addon 1.0.6). No necesita OpenMap.
    const a = /^\/atlas\/(\d{1,9})\/(\d{1,6})_(\d{1,6})_(\d{1,6})_(\d{1,6})\.png$/.exec(pathname);
    if (a) {
      const img = gameBlp(Number(a[1]), 0);
      const part = img ? crop(img, ...[a[2], a[3], a[4], a[5]].map((v) => Number(v) / 1e5)) : null;
      return part ? encodePng(part) : null;
    }
    const b = base();
    if (!b.info) return null;
    if (b.retail) return renderRetail(b, pathname);
    const tex = path.join(b.dir, ...TEX);
    const tga = (...parts) => encodePng(decodeTga(fs.readFileSync(path.join(tex, ...parts))));
    let m = /^\/world\/(\d{1,2})\.png$/.exec(pathname);
    if (m && b.info.world && Number(m[1]) >= 1 && Number(m[1]) <= 12) return tga('MapArt', `947_${Number(m[1])}.tga`);
    m = /^\/z(\d)\/(\d{1,3})_(\d{1,3})\.png$/.exec(pathname);
    if (m) {
      const [i, j] = [Number(m[2]), Number(m[3])];
      if (!b.info.tiles.some((t) => t[0] === i && t[1] === j)) return null;
      return encodePng(readBlp(path.join(tex, 'MapZones', `${i}_${j}.blp`), Number(m[1])));
    }
    m = /^\/mm(\d)\/(\d)_(\d{1,4})\.png$/.exec(pathname);
    if (m) {
      const fid = b.minimap?.get(Number(m[2]))?.get(Number(m[3]));
      const img = fid ? gameBlp(fid, Number(m[1])) : null;
      return img ? encodePng(img) : null;
    }
    m = /^\/city(\d)\/(\d{1,6})_(\d{1,3})\.png$/.exec(pathname);
    if (m) {
      const city = getMapFrame()?.cities.find((c) => c.mapID === Number(m[2]));
      const img = city ? gameBlp(city.files[Number(m[3])], Number(m[1])) : null;
      return img ? encodePng(img) : null;
    }
    m = /^\/miniland\/(1414|1415)\.png$/.exec(pathname);
    if (m) return tga('MapMiniLand', `${m[1]}.tga`);
    m = /^\/citymask\/(\d{4})\.png$/.exec(pathname);
    if (m && CITY_MASKS.includes(Number(m[1]))) return tga('MapCityMask', `${m[1]}.tga`);
    if (pathname === '/feather-round.png') return tga('MapFeatherRound.tga');
    return null;
  }

  /** Retail: una tesela del mapa de Azeroth (world/<n>.png) o un mapa armado (map<nivel>/<mapa>.png). */
  function renderRetail(b, pathname) {
    const frame = getMapFrame();
    let m = /^\/world\/(\d{1,3})\.png$/.exec(pathname);
    if (m) {
      const fid = retailWorld(frame)?.files[Number(m[1]) - 1];
      const img = fid ? gameBlp(fid, 0) : null;
      return img ? encodePng(img) : null;
    }
    m = /^\/map(\d)\/(\d{1,6})\.png$/.exec(pathname);
    if (!m) return null;
    const map = retail().retailMaps(b.retail, frame).find((x) => x.id === Number(m[2]));
    // (una tesela que no se pueda leer se queda sin poner: el resto del mapa sale igual)
    const readTile = (fid, lv) => {
      try {
        return gameBlp(fid, lv);
      } catch {
        return null;
      }
    };
    const img = map ? retail().composeMap(map, Number(m[1]), { data: b.retail, frame, dir: b.dir, readTile, decodeTga }) : null;
    return img ? encodePng(img) : null;
  }

  const handler = async (request) => {
    const pathname = new URL(request.url).pathname;
    let png = cache.get(pathname);
    if (png) {
      // (lo usado va al final: se tira lo que lleva más tiempo sin pedirse)
      cache.delete(pathname);
      cache.set(pathname, png);
    } else {
      try {
        png = render(pathname);
      } catch {
        png = null;
      }
      if (!png) return new Response('', { status: 404 });
      cache.set(pathname, png);
      cacheBytes += png.length;
      for (const [k, v] of cache) {
        if (cacheBytes <= MAX_BYTES) break;
        cache.delete(k);
        cacheBytes -= v.length;
      }
    }
    return new Response(png, {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400', 'Access-Control-Allow-Origin': '*' },
    });
  };

  return {
    info,
    handler,
    close() {
      if (store) store.casc.close();
      store = null;
    },
  };
}

module.exports = { createOpenMap, decodeBlp, readBlp, decodeTga, encodePng, readZoneArt, readMinimap, crop, readFlavor };
