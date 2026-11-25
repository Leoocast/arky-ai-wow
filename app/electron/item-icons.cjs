// Icono de cada objeto (por su id) usando la API de tooltips de Wowhead, con caché en disco.
// El addon solo puede dar el número de archivo del icono; Wowhead da su nombre (p. ej. "inv_weapon_bow_12"),
// y la interfaz lo carga del CDN oficial de Blizzard.
const fs = require('node:fs');

const SOURCES = [
  (id) => `https://nether.wowhead.com/forever/tooltip/item/${id}`,
  (id) => `https://nether.wowhead.com/classic/tooltip/item/${id}`,
  (id) => `https://nether.wowhead.com/tooltip/item/${id}`,
];
const MISS_RETRY_MS = 24 * 60 * 60 * 1000; // si no se encontró, se reintenta al día siguiente
const CONCURRENCY = 4;
const VALID_ICON = /^[a-z0-9_]+$/;

function createItemIconCache({ file, fetchImpl = fetch }) {
  let cache = {};
  try {
    cache = JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    cache = {};
  }
  const inflight = new Map();
  let saveTimer = null;

  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        fs.writeFileSync(file, JSON.stringify(cache), 'utf8');
      } catch {
        // sin caché en disco: se volverá a pedir la próxima vez
      }
    }, 500);
  };

  async function lookup(id) {
    for (const url of SOURCES) {
      try {
        const res = await fetchImpl(url(id), { headers: { Accept: 'application/json' } });
        if (!res.ok) continue;
        const body = await res.json();
        const icon = typeof body.icon === 'string' ? body.icon.toLowerCase() : '';
        if (VALID_ICON.test(icon)) return icon;
      } catch {
        // probar la siguiente fuente
      }
    }
    return null;
  }

  function one(id) {
    const hit = cache[id];
    if (hit && (hit.icon || Date.now() - hit.at < MISS_RETRY_MS)) return Promise.resolve(hit.icon || null);
    if (inflight.has(id)) return inflight.get(id);
    const p = lookup(id).then((icon) => {
      cache[id] = { ...(cache[id] || {}), icon, at: Date.now() };
      inflight.delete(id);
      save();
      return icon;
    });
    inflight.set(id, p);
    return p;
  }

  // Tooltip completo del objeto (HTML de Wowhead, en el idioma de la interfaz), para la vista de inventario.
  // Se guarda en la misma caché; la interfaz lo limpia antes de mostrarlo.
  const LOCALES = { es: 6, en: 0 };
  const ttInflight = new Map();
  async function fetchTooltip(id, lang) {
    for (const url of SOURCES) {
      try {
        const res = await fetchImpl(`${url(id)}?locale=${LOCALES[lang] ?? 0}`, { headers: { Accept: 'application/json' } });
        if (!res.ok) continue;
        const body = await res.json();
        if (typeof body.tooltip === 'string' && body.tooltip.length < 20000) return body.tooltip;
      } catch {
        // probar la siguiente fuente
      }
    }
    return null;
  }

  /** HTML del tooltip del objeto `id` en `lang` ('es' | 'en'), o null si no se encuentra. */
  function tooltip(id, lang) {
    const n = Number(id);
    const l = lang === 'en' ? 'en' : 'es';
    if (!Number.isInteger(n) || n <= 0) return Promise.resolve(null);
    const hit = cache[n]?.tt?.[l];
    if (hit && (hit.html || Date.now() - hit.at < MISS_RETRY_MS)) return Promise.resolve(hit.html || null);
    const key = `${n}:${l}`;
    if (ttInflight.has(key)) return ttInflight.get(key);
    const p = fetchTooltip(n, l).then((html) => {
      cache[n] = cache[n] || { icon: null, at: 0 };
      cache[n].tt = { ...(cache[n].tt || {}), [l]: { html, at: Date.now() } };
      ttInflight.delete(key);
      save();
      return html;
    });
    ttInflight.set(key, p);
    return p;
  }

  /** Devuelve { id: icono | null } para los ids pedidos (enteros positivos). */
  async function get(ids) {
    const list = [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 300);
    const out = {};
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const id = list[next++];
        out[id] = await one(id);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    return out;
  }

  return { get, tooltip };
}

module.exports = { createItemIconCache };
