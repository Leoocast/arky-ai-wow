// Precios de la subasta que el addon saca de Auctionator (ArkyDB.auction[reino]).
// A la IA le llegan los de lo que lleva en las bolsas (siempre) y los de los objetos que nombre en la
// pregunta; la lista entera (miles de objetos) no se manda nunca.

const DAY_MS = 86400000;

/** Cobre en el formato del juego en español: "1o 20p 5c". */
function money(copper) {
  const c = Number(copper) || 0;
  const g = Math.floor(c / 10000);
  const s = Math.floor((c % 10000) / 100);
  const b = c % 100;
  return [g ? `${g}o` : '', s ? `${s}p` : '', b || (!g && !s) ? `${b}c` : ''].filter(Boolean).join(' ');
}

/** Minúsculas, sin tildes ni signos: para comparar nombres con lo que escribe el jugador. */
function fold(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

// Palabras que no identifican un objeto (de la pregunta o del nombre). "Oro", "plata" y "cobre" no van:
// también son menas y barras.
const STOPWORDS = new Set(
  (
    'de del la las el los lo un una unos unas y o u en por para con sin que cual cuales cuanto cuanta cuantos ' +
    'cuantas como donde mi mis tu tus su sus me te se le les al es son esta este estos estas eso esa ese hay ' +
    'muy mas menos ya si no tengo tiene puedo puede quiero vale valen cuesta cuestan precio precios subasta ' +
    'subastas casa venta vender vendo comprar compro objeto objetos cosa cosas item items ' +
    'the of a an and or in on for to with how much many what is are my your worth price prices auction house ' +
    'sell buy cost costs'
  ).split(/\s+/),
);

const tokens = (folded) => [...new Set(folded.split(' ').filter((w) => w.length >= 3 && !STOPWORDS.has(w)))];

// "pociones" encaja con "poción", "telas" con "tela", "cobres" con "cobre" (plurales y poco más).
function sameWord(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false;
  return a.startsWith(b) || b.startsWith(a);
}

/**
 * Prepara lo que exportó el addon para buscar en ello. null si no hay datos.
 * @param {object} raw  ArkyDB.auction[reino]
 * @param {string} realm
 */
function normalizeAuction(raw, realm = '') {
  if (!raw || typeof raw !== 'object') return null;
  const list = Array.isArray(raw.items) ? raw.items : raw.items && typeof raw.items === 'object' ? Object.values(raw.items) : [];
  const day0 = Number(raw.day0) || 0;
  const items = [];
  for (const it of list) {
    if (!it || typeof it.name !== 'string' || !it.name || !(Number(it.price) > 0)) continue;
    const day = it.day != null ? Number(it.day) : null;
    const folded = fold(it.name);
    items.push({
      id: it.id != null ? Number(it.id) : null,
      key: typeof it.key === 'string' ? it.key : '',
      name: it.name,
      ilvl: Number(it.ilvl) || 0,
      price: Number(it.price),
      qty: Number(it.qty) || 0,
      // Día del precio (medianoche local de ese día) en ms; null si no se sabe.
      seenAt: day0 && day != null && Number.isFinite(day) ? (day0 + day * 86400) * 1000 : null,
      folded,
      words: tokens(folded),
    });
  }
  // Precio de cada objeto normal por su ID (las variantes con sufijo no: su ID es el del objeto base).
  const byId = new Map();
  for (const it of items) if (it.id != null && !it.key) byId.set(it.id, it);
  const newestAt = items.reduce((m, it) => (it.seenAt && it.seenAt > m ? it.seenAt : m), 0) || null;
  return {
    realm,
    addon: typeof raw.addon === 'string' ? raw.addon : 'Auctionator',
    exportedAt: Number(raw.updated) ? Number(raw.updated) * 1000 : null,
    newestAt,
    unnamed: Number(raw.unnamed) || 0,
    items,
    byId,
  };
}

/** Días desde que se vio un precio (0 = hoy), o null si no se sabe. */
function daysAgo(seenAt, now = Date.now()) {
  if (!seenAt) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - seenAt) / DAY_MS));
}

function agoText(days) {
  if (days == null) return '';
  if (days === 0) return 'hoy';
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}

/**
 * Objetos de la subasta que nombra la pregunta, del que más encaja al que menos.
 * Vale el nombre entero ("tela de lino") o al menos la mitad de sus palabras ("lino", "pociones de curación").
 */
function findItems(auction, question, limit = 25) {
  if (!auction || !auction.items.length) return [];
  const q = fold(question);
  if (!q) return [];
  const padded = ` ${q} `;
  const qWords = tokens(q);
  const scored = [];
  for (const it of auction.items) {
    let score = 0;
    if (it.folded.length >= 4 && padded.includes(` ${it.folded} `)) {
      score = 1000 + it.words.length;
    } else if (it.words.length && qWords.length) {
      const matched = it.words.filter((w) => qWords.some((qw) => sameWord(qw, w))).length;
      if (matched && matched * 2 >= it.words.length) {
        score = matched * 10 + (matched === it.words.length ? 5 : 0) - (it.words.length - matched);
      }
    }
    if (score) scored.push({ it, score });
  }
  scored.sort(
    (a, b) => b.score - a.score || (b.it.seenAt || 0) - (a.it.seenAt || 0) || b.it.qty - a.it.qty || a.it.name.localeCompare(b.it.name),
  );
  return scored.slice(0, limit).map((s) => s.it);
}

/** Lo más caro del último día con escaneo (para "¿qué es lo que más vale?" o "¿qué farmeo para sacar oro?"). */
function topItems(auction, limit = 15) {
  if (!auction || !auction.items.length) return [];
  const latest = auction.newestAt;
  return auction.items
    .filter((it) => !latest || it.seenAt === latest)
    .sort((a, b) => b.price - a.price)
    .slice(0, limit);
}

function itemLine(it, now) {
  const ago = agoText(daysAgo(it.seenAt, now));
  const extra = [ago ? `visto ${ago}` : '', it.qty ? `${it.qty} a la venta` : ''].filter(Boolean).join(', ');
  const name = it.ilvl ? `${it.name} (nivel de objeto ${it.ilvl})` : it.name;
  return `- ${name}: ${money(it.price)}${extra ? ` (${extra})` : ''}`;
}

// La casa de subastas se queda un 5% de lo que vendes.
const AH_CUT = 0.05;
// Con menos de 1 de plata de diferencia (con la pila entera) no compensa ir a la subasta.
const MIN_GAIN = 100;
// Un precio de hace más días se avisa: puede haber cambiado.
const STALE_DAYS = 7;

/**
 * Cuánto más se saca vendiendo la pila en la subasta que en la tienda (cobre, ya sin el 5% de la subasta),
 * o 0 si no compensa: sin precio, ligado, de misión, menos del doble que en la tienda o menos de 1 de plata.
 * @param {{ ah?: number, vendor?: number, count?: number, bound?: boolean, classID?: number, classId?: number }} item
 */
function auctionGain(item) {
  const ah = Number(item.ah) || 0;
  if (!ah || item.bound || Number(item.classID ?? item.classId) === 12) return 0;
  const net = Math.floor(ah * (1 - AH_CUT));
  const vendor = Number(item.vendor) || 0;
  if (net < vendor * 2) return 0;
  const gain = (net - vendor) * (Number(item.count) || 1);
  return gain >= MIN_GAIN ? gain : 0;
}

/** Precio de la subasta de un objeto de las bolsas o del equipo: el del addon o, si no trae, el de la lista. */
function priceOf(item, auction) {
  if (Number(item.ah) > 0) return { price: Number(item.ah), days: item.ahDays != null ? Number(item.ahDays) : null };
  const found = auction && item.id != null ? auction.byId.get(Number(item.id)) : null;
  return found ? { price: found.price, days: daysAgo(found.seenAt) } : null;
}

// Preguntas sobre dinero o la subasta: entonces va también lo más caro, aunque no nombre ningún objeto.
const AUCTION_TOPIC =
  /subasta|\bah\b|auction|precio|\bvalen?\b|\bcuestan?\b|vend[eoiaá]|compr[aoeá]|dinero|\boro\b|rentable|farme|\bcar[oa]s?\b|barat|\bsell|\bbuy|price|worth|\bgold\b|money/i;

/**
 * Texto de la subasta para la IA ('' si no viene al caso).
 * @param {ReturnType<typeof normalizeAuction>} auction
 * @param {string} question
 */
function auctionContextText(auction, question = '', now = Date.now()) {
  if (!auction) return '';
  const topic = AUCTION_TOPIC.test(question);
  const found = findItems(auction, question);
  if (!topic && !found.length) return '';

  const out = [];
  const last = daysAgo(auction.newestAt, now);
  out.push(
    `Subasta: precios de ${auction.addon}${auction.realm ? ` (reino «${auction.realm}»)` : ''}, ${auction.items.length} objetos con precio${last != null ? `; el último escaneo fue ${agoText(last)}` : ''}. ` +
      'Cada precio es por unidad: el más bajo que vio Auctionator la última vez que encontró ese objeto en la subasta, así que puede haber cambiado. ' +
      'Aquí solo van los objetos que encajan con la pregunta: si pregunta por uno que no aparece, no inventes su precio; dile que Auctionator no lo tiene y que lo busque en la casa de subastas para que quede apuntado.',
  );
  if (!auction.items.length) {
    out.push('(Auctionator todavía no tiene ningún precio: el jugador tiene que escanear en la casa de subastas, con el botón de escaneo completo de Auctionator, y luego hacer /arky sync.)');
    return out.join('\n');
  }
  if (found.length) out.push(`Objetos de la pregunta:\n${found.map((it) => itemLine(it, now)).join('\n')}`);
  if (topic && found.length < 5) {
    const top = topItems(auction).filter((it) => !found.includes(it));
    if (top.length) out.push(`Lo más caro del último escaneo:\n${top.map((it) => itemLine(it, now)).join('\n')}`);
  }
  return out.join('\n');
}

/** Sin Auctionator: si pregunta por precios, que la IA sepa por qué no los tiene. */
function noAuctionText(question = '') {
  if (!AUCTION_TOPIC.test(question)) return '';
  return 'Subasta: no tienes precios de la subasta porque el jugador no tiene activo el addon Auctionator. Si pregunta cuánto vale algo, dale una idea general si la sabes, sin inventar cifras, y sugiérele instalar Auctionator (CurseForge) y escanear en la casa de subastas: Arky AI leerá los precios y los tendrás aquí.';
}

module.exports = {
  money,
  fold,
  normalizeAuction,
  findItems,
  topItems,
  priceOf,
  auctionGain,
  STALE_DAYS,
  daysAgo,
  agoText,
  auctionContextText,
  noAuctionText,
  AUCTION_TOPIC,
};
