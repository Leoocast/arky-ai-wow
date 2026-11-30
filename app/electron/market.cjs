// Mercado: la casa de subastas entera, leída del archivo de Auctionator (WTF\Account\<cuenta>\SavedVariables\
// Auctionator.lua), con lo que el addon guarda de cada objeto (nombre, clase, ranura, niveles, tienda: addon 1.0.6).
//
// Auctionator guarda, por reino, cada objeto con precio: m (lo más barato del último escaneo, en cobre) y, por día
// (días desde su SCAN_DAY_0), h (lo más caro de lo más barato que vio ese día), l (lo más barato) y a (cuántos había a
// la venta). Sus claves: "123" (objeto), "gr:123:7" (variante con sufijo, «… del oso», WoW Forever), "g:123:250"
// (por nivel de objeto, otras versiones) y "p:…" (mascotas, que no se usan). Lo guarda en CBOR (el formato del juego,
// C_EncodingUtil), en trozos de 5000 objetos: una lista de cadenas con ["serialized"] = true. Las versiones antiguas
// lo guardan como tabla normal; las dos valen.
//
// Todo se busca y se ordena aquí: la interfaz pide una página (25 filas) cada vez.
const fs = require('node:fs');
const path = require('node:path');
const { parseSavedVariables } = require('./lua-sv.cjs');
const auctionData = require('./auction.cjs');

const DAY_MS = 86400000;
const PAGE = 25;
const HIST_DAYS = 21; // lo que guarda Auctionator por defecto (y lo que se dibuja en la lista)
const MOVER_MIN_QTY = 20; // en «lo que más ha cambiado» solo cuenta lo que tiene movimiento
const MOVER_MAX_RATIO = 3; // y como mucho el triple o la tercera parte (más es un anuncio suelto, no el precio)
const CUT = 0.05; // comisión de la subasta

// ---------- CBOR ----------

/** Lee un valor CBOR (RFC 8949) de buf desde pos: { value, end }. Las cadenas salen en latin1 (bytes tal cual). */
function readCbor(buf, pos = 0) {
  let p = pos;
  const len = (ai) => {
    if (ai < 24) return ai;
    if (ai === 24) return buf[p++];
    if (ai === 25) return (p += 2), buf.readUInt16BE(p - 2);
    if (ai === 26) return (p += 4), buf.readUInt32BE(p - 4);
    if (ai === 27) return (p += 8), Number(buf.readBigUInt64BE(p - 8));
    throw new Error(`CBOR: longitud indefinida en ${p}`);
  };
  const half = (h) => {
    const exp = (h >> 10) & 0x1f;
    const mant = h & 0x3ff;
    const v = exp === 0 ? mant * 2 ** -24 : exp === 31 ? (mant ? NaN : Infinity) : (mant + 1024) * 2 ** (exp - 25);
    return h & 0x8000 ? -v : v;
  };
  function value() {
    if (p >= buf.length) throw new Error('CBOR cortado');
    const ib = buf[p++];
    const mt = ib >> 5;
    const ai = ib & 31;
    switch (mt) {
      case 0:
        return len(ai);
      case 1:
        return -1 - len(ai);
      case 2:
      case 3: {
        const n = len(ai);
        if (p + n > buf.length) throw new Error('CBOR cortado');
        const s = buf.toString(mt === 3 ? 'utf8' : 'latin1', p, p + n);
        p += n;
        return s;
      }
      case 4: {
        const n = len(ai);
        const a = new Array(n);
        for (let k = 0; k < n; k++) a[k] = value();
        return a;
      }
      case 5: {
        const n = len(ai);
        const o = {};
        for (let k = 0; k < n; k++) {
          const key = value();
          o[key] = value();
        }
        return o;
      }
      case 6:
        len(ai); // etiqueta: se ignora
        return value();
      default: {
        if (ai === 20) return false;
        if (ai === 21) return true;
        if (ai === 22 || ai === 23) return null;
        if (ai === 25) return (p += 2), half(buf.readUInt16BE(p - 2));
        if (ai === 26) return (p += 4), buf.readFloatBE(p - 4);
        if (ai === 27) return (p += 8), buf.readDoubleBE(p - 8);
        throw new Error(`CBOR: valor simple ${ai}`);
      }
    }
  }
  const v = value();
  return { value: v, end: p };
}

// ---------- Archivo de Auctionator ----------

const ESC = { n: 10, r: 13, t: 9, a: 7, b: 8, f: 12, v: 11, '\\': 92, '"': 34, "'": 39, '\n': 10 };

/** La cadena de Lua que empieza en buf[i] (unas comillas), en bytes: [Buffer, posición siguiente]. */
function luaStringAt(buf, i) {
  const out = Buffer.allocUnsafe(buf.length - i);
  let o = 0;
  i++;
  while (i < buf.length) {
    const c = buf[i];
    if (c === 34) return [out.subarray(0, o), i + 1];
    if (c === 92) {
      const n = buf[i + 1];
      if (n >= 48 && n <= 57) {
        let j = i + 1;
        let d = 0;
        for (let k = 0; k < 3 && buf[j] >= 48 && buf[j] <= 57; k++) d = d * 10 + (buf[j++] - 48);
        out[o++] = d;
        i = j;
        continue;
      }
      const e = ESC[String.fromCharCode(n)];
      if (e == null) throw new Error(`escape \\${String.fromCharCode(n)}`);
      out[o++] = e;
      i += 2;
      continue;
    }
    out[o++] = c;
    i++;
  }
  throw new Error('cadena sin cerrar');
}

const luaQuote = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * Los precios de un reino del archivo de Auctionator: { precios: { clave: { m, h, l, a } }, scanAt } o null si no
 * está ese reino. scanAt: cuándo fue el último escaneo completo (ms), si Auctionator lo apunta.
 */
function readAuctionator(file, realm) {
  const buf = fs.readFileSync(file);
  const scanTag = buf.indexOf('["TimeOfLastBrowseScan"]', 0, 'latin1');
  const scanMatch = scanTag >= 0 ? /^\["TimeOfLastBrowseScan"\]\s*=\s*(\d+)/.exec(buf.toString('latin1', scanTag, scanTag + 64)) : null;
  const scanAt = scanMatch ? Number(scanMatch[1]) * 1000 : null;
  const start = buf.indexOf('AUCTIONATOR_PRICE_DATABASE = {', 0, 'latin1');
  if (start < 0) return null;
  const tag = Buffer.from(`[${luaQuote(realm)}] = {`, 'latin1');
  const at = buf.indexOf(tag, start);
  if (at < 0) return null;
  let i = at + tag.length;
  const skipSpace = () => {
    while (i < buf.length && (buf[i] === 32 || buf[i] === 9 || buf[i] === 10 || buf[i] === 13 || buf[i] === 44)) i++;
  };
  skipSpace();
  if (buf[i] === 34) {
    // Guardado en CBOR: una lista de trozos, cada uno su propia tabla.
    const prices = {};
    while (buf[i] === 34) {
      const [chunk, next] = luaStringAt(buf, i);
      i = next;
      skipSpace();
      const { value } = readCbor(chunk);
      if (value && typeof value === 'object' && !Array.isArray(value)) Object.assign(prices, value);
    }
    return { prices, scanAt };
  }
  // Tabla normal (Auctionator antiguo): el archivo entero con el lector de SavedVariables.
  const vars = parseSavedVariables(buf.toString('latin1'));
  const table = vars.AUCTIONATOR_PRICE_DATABASE && vars.AUCTIONATOR_PRICE_DATABASE[realm];
  return table && typeof table === 'object' ? { prices: table, scanAt } : null;
}

// ---------- Lo que guarda el addon de cada objeto ----------

const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** ArkyDB.auction[reino].info: id -> { name, q, c, s, slot, ilvl, req, vendor, icon }. */
function parseInfo(meta) {
  const out = new Map();
  const info = meta && typeof meta.info === 'object' && meta.info ? meta.info : {};
  for (const [id, line] of Object.entries(info)) {
    if (typeof line !== 'string') continue;
    const f = line.split('\t');
    out.set(Number(id), {
      name: f[0] || '',
      q: num(f[1]),
      c: num(f[2]),
      s: num(f[3]),
      slot: f[4] || '',
      ilvl: num(f[5]),
      req: num(f[6]),
      vendor: num(f[7]),
      icon: num(f[8]),
    });
  }
  // Addon 1.0.5 o anterior: solo los nombres de su lista de precios.
  const items = meta && meta.items ? (Array.isArray(meta.items) ? meta.items : Object.values(meta.items)) : [];
  const names = new Map();
  for (const it of items) {
    if (it && typeof it.name === 'string' && it.name) names.set(it.key || String(it.id), it.name);
  }
  return { info: out, names };
}

const asMap = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** "123" -> { id }, "gr:123:7" -> { id, suffix }, "g:123:250" -> { id, ilvl }; null para lo demás. */
function parseKey(key) {
  let m = /^(\d+)$/.exec(key);
  if (m) return { id: Number(m[1]) };
  m = /^gr:(\d+):(\d+)$/.exec(key);
  if (m) return { id: Number(m[1]), suffix: Number(m[2]) };
  m = /^g:(\d+):(\d+)$/.exec(key);
  if (m) return { id: Number(m[1]), ilvl: Number(m[2]) };
  return null;
}

const fold = auctionData.fold;

// Orden de las categorías (clases de objeto del juego): primero lo que más se mira.
const CLASS_ORDER = [4, 2, 0, 7, 9, 3, 1, 6, 11, 5, 15, 12, 13];
const GEAR = new Set([2, 4]);

/**
 * El mercado entero de un reino.
 * @param {{ prices: object, scanAt: number|null }} source  readAuctionator()
 * @param {object} meta  ArkyDB.auction[reino] (lo que guarda el addon)
 */
function buildMarket(source, meta, realm) {
  const { info, names } = parseInfo(meta);
  const suffixes = asMap(meta && meta.suffixes);
  const day0 = Number(meta && meta.day0) || Math.floor(new Date(2020, 0, 1).getTime() / 1000);
  const items = [];
  let lastDay = 0;
  for (const [key, e] of Object.entries(source.prices || {})) {
    if (!e || typeof e !== 'object' || !(Number(e.m) > 0)) continue;
    const k = parseKey(key);
    if (!k) continue;
    const h = asMap(e.h);
    const l = asMap(e.l);
    const a = asMap(e.a);
    const days = [...new Set([...Object.keys(h), ...Object.keys(l)])].map(Number).filter(Number.isFinite).sort((x, y) => x - y);
    const hist = [];
    for (const d of days) {
      const low = Number(l[d] ?? h[d]) || 0;
      const high = Number(h[d] ?? l[d]) || low;
      if (low > 0) hist.push([d, low, Math.max(low, high), Number(a[d]) || 0]);
    }
    const day = hist.length ? hist[hist.length - 1][0] : null;
    if (day && day > lastDay) lastDay = day;
    const it = info.get(k.id) || null;
    let name = it && it.name ? it.name : '';
    if (name && k.suffix != null) name = suffixes[k.suffix] ? `${name} ${suffixes[k.suffix]}` : '';
    if (!name) name = names.get(key) || '';
    const prev = hist.length > 1 ? hist[hist.length - 2][1] : null;
    items.push({
      key,
      id: k.id,
      name,
      folded: name ? fold(name) : '',
      q: it ? it.q : null,
      c: it ? it.c : null,
      s: it ? it.s : null,
      slot: it ? it.slot : '',
      ilvl: k.ilvl ?? (it ? it.ilvl : null),
      req: it ? it.req : null,
      vendor: it ? it.vendor : null,
      icon: it ? it.icon : null,
      price: Number(e.m),
      qty: day != null ? Number(a[day]) || 0 : 0,
      day,
      prevDay: hist.length > 1 ? hist[hist.length - 2][0] : null,
      chg: prev ? (Number(e.m) - prev) / prev : 0,
      hist,
    });
  }
  const byKey = new Map(items.map((it) => [it.key, it]));
  const classes = asMap(meta && meta.classes);
  const subclasses = asMap(meta && meta.subclasses);
  const slots = asMap(meta && meta.slots);
  // Día del escaneo anterior al último (para «lo que más ha cambiado»).
  let prevDay = 0;
  for (const it of items) if (it.prevDay && it.prevDay > prevDay && it.prevDay < lastDay) prevDay = it.prevDay;
  return {
    realm,
    day0,
    lastDay: lastDay || null,
    prevDay: prevDay || null,
    scanAt: source.scanAt || null,
    items,
    byKey,
    classes,
    subclasses,
    slots,
    named: items.filter((it) => it.name).length,
    missing: Number(meta && meta.missing) || 0,
    hasInfo: info.size > 0,
  };
}

// ---------- Lo que se manda a la interfaz ----------

const dayMs = (m, d) => (d == null ? null : (m.day0 + d * 86400) * 1000);

/** Una fila de la lista: lo que se ve y los precios más bajos de los últimos 21 días para la gráfica pequeña. */
function row(m, it) {
  const from = (m.lastDay || it.day || 0) - HIST_DAYS + 1;
  return {
    key: it.key,
    id: it.id,
    name: it.name,
    q: it.q,
    c: it.c,
    s: it.s,
    slot: it.slot,
    slotName: it.slot ? m.slots[it.slot] || '' : '',
    className: it.c != null ? m.classes[it.c] || '' : '',
    subName: it.c != null && it.s != null ? m.subclasses[`${it.c}:${it.s}`] || '' : '',
    ilvl: it.ilvl,
    req: it.req,
    vendor: it.vendor,
    price: it.price,
    qty: it.qty,
    day: it.day,
    dayAt: dayMs(m, it.day),
    chg: it.chg,
    prevDay: it.prevDay,
    prevPrice: it.hist.length > 1 ? it.hist[it.hist.length - 2][1] : null,
    spark: it.hist.filter((h) => h[0] >= from).map((h) => [h[0], h[1]]),
  };
}

function categories(m) {
  const counts = new Map();
  for (const it of m.items) {
    const c = it.c ?? -1;
    let cat = counts.get(c);
    if (!cat) counts.set(c, (cat = { n: 0, subs: new Map(), slots: new Map() }));
    cat.n++;
    if (it.s != null) cat.subs.set(it.s, (cat.subs.get(it.s) || 0) + 1);
    if (GEAR.has(c) && it.slot) cat.slots.set(it.slot, (cat.slots.get(it.slot) || 0) + 1);
  }
  const order = (c) => {
    const i = CLASS_ORDER.indexOf(c);
    return c === -1 ? 999 : i < 0 ? 100 + c : i;
  };
  return [...counts.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([c, v]) => ({
      id: String(c),
      name: c === -1 ? '' : m.classes[c] || '',
      n: v.n,
      subs: [...v.subs.entries()]
        .map(([s, n]) => ({ id: String(s), name: m.subclasses[`${c}:${s}`] || '', n }))
        .sort((a, b) => b.n - a.n),
      slots: [...v.slots.entries()]
        .map(([s, n]) => ({ id: s, name: m.slots[s] || '', n }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

/** Portada: categorías, lo que más ha cambiado y de cuándo son los precios. */
function overview(m) {
  if (!m) return { available: false };
  // Con pocas unidades a la venta, un solo anuncio barato o caro mueve el precio a lo loco: solo lo que tenía
  // movimiento los dos días, y fuera los saltos de más del triple.
  const movers = m.items.filter((it) => {
    if (!it.name || !it.chg || it.day !== m.lastDay || it.prevDay !== m.prevDay || it.qty < MOVER_MIN_QTY) return false;
    const prev = it.hist[it.hist.length - 2];
    const ratio = 1 + it.chg;
    return prev[3] >= MOVER_MIN_QTY && ratio <= MOVER_MAX_RATIO && ratio >= 1 / MOVER_MAX_RATIO;
  });
  const up = movers.filter((it) => it.chg > 0).sort((a, b) => b.chg - a.chg).slice(0, 2);
  const down = movers.filter((it) => it.chg < 0).sort((a, b) => a.chg - b.chg).slice(0, 2);
  return {
    available: true,
    realm: m.realm,
    total: m.items.length,
    named: m.named,
    missing: m.missing,
    hasInfo: m.hasInfo,
    lastDay: m.lastDay,
    lastAt: dayMs(m, m.lastDay),
    prevAt: dayMs(m, m.prevDay),
    scanAt: m.scanAt,
    histDays: HIST_DAYS,
    cats: categories(m),
    movers: [...up, ...down].map((it) => row(m, it)),
  };
}

const SORTS = {
  name: (a, b) => (a.name || '￿').localeCompare(b.name || '￿', 'es'),
  price: (a, b) => a.price - b.price,
  qty: (a, b) => a.qty - b.qty,
  chg: (a, b) => a.chg - b.chg,
  ilvl: (a, b) => (a.ilvl ?? -1) - (b.ilvl ?? -1),
  req: (a, b) => (a.req ?? -1) - (b.req ?? -1),
};

/**
 * Una página de la lista.
 * opts: { cat ('' = todo, '-1' = sin datos), sub, slot, q, sort, dir ('asc'|'desc'), page, minReq, maxReq, minQ, find }
 * find: clave de un objeto; la página es la suya (para saltar a lo elegido).
 */
function query(m, opts = {}) {
  if (!m) return { total: 0, page: 1, pages: 1, rows: [] };
  const q = fold(opts.q || '').split(' ').filter(Boolean);
  const cat = opts.cat != null && opts.cat !== '' ? Number(opts.cat) : null;
  const sub = opts.sub != null && opts.sub !== '' ? Number(opts.sub) : null;
  const minReq = Number(opts.minReq) || 0;
  const maxReq = Number(opts.maxReq) || 0;
  const minQ = Number(opts.minQ) || 0;
  let list = m.items.filter((it) => {
    if (q.length) {
      if (!it.folded || !q.every((w) => it.folded.includes(w))) return false;
    } else if (cat != null && (it.c ?? -1) !== cat) {
      return false;
    }
    if (sub != null && it.s !== sub) return false;
    if (opts.slot && it.slot !== opts.slot) return false;
    if (minReq && (it.req ?? 0) < minReq) return false;
    if (maxReq && (it.req ?? 0) > maxReq) return false;
    if (minQ && (it.q ?? 0) < minQ) return false;
    return true;
  });
  const by = SORTS[opts.sort] || SORTS.qty;
  const dir = opts.dir === 'asc' ? 1 : -1;
  // Sin nombre (el juego aún no lo ha dado) siempre al final.
  list = list.sort((a, b) => (a.name ? 0 : 1) - (b.name ? 0 : 1) || by(a, b) * dir || a.key.localeCompare(b.key));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  let page = Math.min(Math.max(1, Number(opts.page) || 1), pages);
  if (opts.find) {
    const i = list.findIndex((it) => it.key === opts.find);
    if (i >= 0) page = Math.floor(i / PAGE) + 1;
  }
  return {
    total: list.length,
    page,
    pages,
    pageSize: PAGE,
    rows: list.slice((page - 1) * PAGE, page * PAGE).map((it) => row(m, it)),
  };
}

/** Las filas de unas claves (para «Siguiendo»). */
function rows(m, keys) {
  if (!m || !Array.isArray(keys)) return [];
  return keys.map((k) => m.byKey.get(String(k))).filter(Boolean).map((it) => row(m, it));
}

// ---------- Personajes ----------

/** Los personajes de la cuenta con lo que llevan (de ArkyDB.chars), del mismo reino de subasta. */
function charsOf(db, realm, icons) {
  const chars = db && db.chars && typeof db.chars === 'object' ? db.chars : {};
  return Object.entries(chars)
    .filter(([, s]) => s && typeof s === 'object' && (!realm || !s.auction || s.auction.realm === realm))
    .map(([key, s]) => {
      const c = s.character || {};
      const bags = s.bags && s.bags.items ? (Array.isArray(s.bags.items) ? s.bags.items : Object.values(s.bags.items)) : [];
      return {
        key,
        name: [c.name, c.surname].filter(Boolean).join(' '),
        className: c.class || '',
        classFile: c.classFile || '',
        race: c.race || '',
        level: Number(c.level) || 0,
        money: Number(c.money) || 0,
        portrait: icons.racePortrait(c.raceFile, c.sex),
        portraitArt: portraitArt(c.portrait),
        classIcon: icons.classIcon(c.classFile),
        // Lo que el juego dice que sabe usar (addon 1.0.6): "clase:subclase" de objeto; null si no se sabe.
        profs: typeof c.profs === 'string' && c.profs ? c.profs.split(',') : null,
        updatedAt: Number(s.updated) ? Number(s.updated) * 1000 : null,
        bags: bags.filter((it) => it && it.id != null),
      };
    });
}

/** Ruta del retrato nuevo (addon 1.0.6) para arkymap://t/atlas/…, o null. */
function portraitArt(p) {
  if (!p || typeof p !== 'object') return null;
  const file = Number(p.file);
  const coords = [p.l, p.r, p.t, p.b].map(Number);
  if (!Number.isInteger(file) || file <= 0 || coords.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) return null;
  return `atlas/${file}/${coords.map((v) => Math.round(v * 1e5)).join('_')}.png`;
}

/** Qué hacer con algo de la mochila (las mismas reglas que la marca de la mochila). */
function verdict(b, price) {
  if (Number(b.classID) === 12) return { k: 'no', why: 'quest' };
  if (b.bound) return { k: 'no', why: 'bound' };
  const vendor = Number(b.vendor) || 0;
  const gain = price ? auctionData.auctionGain({ ah: price, vendor, count: b.count, classID: b.classID }) : 0;
  if (gain) return { k: 'ah', gain };
  if (vendor) return { k: 'shop' };
  if (price) return { k: 'no', why: 'little' };
  return { k: 'no', why: 'noPrice' };
}

/**
 * Lo que llevas: por personaje, cada cosa de las bolsas con su precio de ahora en la subasta y qué hacer con ella.
 * opts: { who ('' = todos), filter ('all'|'ah'|'shop'|'no'), page,
 *         sort ('name'|'char'|'count'|'ah'|'shop'|'what'; por defecto 'what', lo que conviene subastar primero), dir }
 */
function mine(m, db, icons, opts = {}) {
  const chars = charsOf(db, m && m.realm, icons);
  const priceOf = (b) => {
    const it = m && m.byKey.get(String(b.id));
    return it ? it.price : Number(b.ah) || 0;
  };
  const all = [];
  const summary = chars.map((c) => {
    let value = 0;
    for (const b of c.bags) {
      const count = Number(b.count) || 1;
      const price = priceOf(b);
      const v = verdict({ ...b, count }, price);
      if (v.k !== 'no' || v.why === 'little') value += price * count;
      if (!opts.who || opts.who === c.key) {
        const it = m && m.byKey.get(String(b.id));
        all.push({
          char: c.key,
          id: b.id,
          key: it ? it.key : null,
          name: b.name || (it && it.name) || '',
          q: b.quality ?? (it ? it.q : null),
          count,
          price,
          vendor: Number(b.vendor) || 0,
          v,
        });
      }
    }
    const { bags, ...rest } = c;
    void bags;
    return { ...rest, value };
  });
  const sellable = all.filter((r) => r.v.k !== 'no' || r.v.why === 'little');
  const shown = opts.who ? chars.filter((c) => c.key === opts.who) : chars;
  const totals = {
    ah: sellable.reduce((s, r) => s + r.price * r.count, 0),
    shop: sellable.reduce((s, r) => s + r.vendor * r.count, 0),
    gain: all.reduce((s, r) => s + (r.v.gain || 0), 0),
    money: shown.reduce((s, c) => s + c.money, 0),
  };
  const counts = { all: all.length, ah: 0, shop: 0, no: 0 };
  for (const r of all) counts[r.v.k]++;
  // Orden: por la columna pulsada; por defecto (y para desempatar), primero lo que conviene subastar.
  const order = { ah: 0, shop: 1, no: 2 };
  const byDefault = (a, b) =>
    order[a.v.k] - order[b.v.k] || (b.v.gain || 0) - (a.v.gain || 0) || b.price * b.count - a.price * a.count || a.name.localeCompare(b.name, 'es');
  const charName = new Map(chars.map((c) => [c.key, c.name]));
  // Lo que no se vende sale con «—» en Subasta y Tienda: cuenta como 0.
  const ahOf = (r) => (r.v.k === 'no' ? 0 : r.price * r.count);
  const shopOf = (r) => (r.v.k === 'no' ? 0 : r.vendor * r.count);
  const MINE_SORTS = {
    name: (a, b) => a.name.localeCompare(b.name, 'es'),
    char: (a, b) => (charName.get(a.char) || '').localeCompare(charName.get(b.char) || '', 'es'),
    count: (a, b) => a.count - b.count,
    ah: (a, b) => ahOf(a) - ahOf(b),
    shop: (a, b) => shopOf(a) - shopOf(b),
    what: (a, b) => byDefault(b, a),
  };
  const by = MINE_SORTS[opts.sort] || MINE_SORTS.what;
  const dir = opts.sort ? (opts.dir === 'asc' ? 1 : -1) : -1;
  const list = all
    .filter((r) => !opts.filter || opts.filter === 'all' || r.v.k === opts.filter)
    .sort((a, b) => by(a, b) * dir || byDefault(a, b));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const page = Math.min(Math.max(1, Number(opts.page) || 1), pages);
  return {
    chars: summary,
    totals,
    counts,
    cut: CUT,
    total: list.length,
    page,
    pages,
    pageSize: PAGE,
    rows: list.slice((page - 1) * PAGE, page * PAGE),
  };
}

/** Ficha de un objeto: su fila, el historial entero, quién lo lleva y tus personajes (para ver quién puede usarlo). */
function item(m, db, icons, key) {
  const it = m && m.byKey.get(String(key));
  if (!it) return null;
  const owned = [];
  const chars = [];
  for (const c of charsOf(db, m.realm, icons)) {
    const { bags, ...rest } = c;
    chars.push(rest);
    if (it.key.includes(':')) continue;
    const n = bags.filter((b) => Number(b.id) === it.id).reduce((s, b) => s + (Number(b.count) || 1), 0);
    if (n) owned.push({ char: rest, n });
  }
  return { ...row(m, it), hist: it.hist.map(([d, low, high, avail]) => [d, dayMs(m, d), low, high, avail]), owned, chars };
}

/** Para la IA y la mochila: la lista de siempre de auction.cjs (solo lo que tiene nombre). */
function toAuction(m, meta) {
  if (!m) return null;
  return auctionData.normalizeAuction(
    {
      addon: 'Auctionator',
      day0: m.day0,
      updated: meta && meta.updated,
      items: m.items
        .filter((it) => it.name)
        .map((it) => ({ id: it.id, key: it.key.includes(':') ? it.key : undefined, name: it.name, price: it.price, qty: it.qty, day: it.day, ilvl: it.key.startsWith('g:') ? it.ilvl : undefined })),
    },
    m.realm,
  );
}

// ---------- Con caché ----------

/**
 * Lee el mercado del reino de la subasta junto a ArkyAI.lua, con caché mientras no cambien los archivos.
 * Devuelve null si no hay archivo de Auctionator o ese reino no está.
 */
function createMarketReader() {
  let last = { stamp: '', market: null };
  return function readMarket(svFile, db, realm) {
    if (!svFile || !realm) return null;
    const file = path.join(path.dirname(svFile), 'Auctionator.lua');
    let mtime;
    try {
      mtime = fs.statSync(file).mtimeMs;
    } catch {
      return null;
    }
    const meta = db && db.auction && typeof db.auction === 'object' ? db.auction[realm] : null;
    const stamp = `${file}|${mtime}|${realm}|${meta ? meta.updated : ''}`;
    if (last.stamp === stamp) return last.market;
    const source = readAuctionator(file, realm);
    const market = source ? buildMarket(source, meta || {}, realm) : null;
    last = { stamp, market };
    return market;
  };
}

module.exports = {
  readCbor,
  luaStringAt,
  readAuctionator,
  parseKey,
  buildMarket,
  overview,
  query,
  rows,
  mine,
  item,
  toAuction,
  portraitArt,
  createMarketReader,
  PAGE,
};
