// Comprueba los enlaces de YouTube de una respuesta antes de mostrarla: algunos modelos se inventan vídeos
// (un id que no existe) y el chat los incrustaría rotos. Los que YouTube dice que no existen se cambian por
// un enlace de búsqueda en YouTube con el título que dio la IA; si no se puede comprobar (sin conexión,
// tarda mucho…), el enlace se deja como está.

// Enlaces de YouTube (watch, youtu.be, shorts, embed, live) con su id de 11 caracteres.
const YT_URL =
  /https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s)\]]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})[^\s)\]]*/g;
const MAX_LINKS = 6;
const TIMEOUT_MS = 4000;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Búsqueda en YouTube (el chat la muestra como enlace normal, no como vídeo incrustado). */
const searchUrl = (query) => `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

/** Título limpio para buscar: sin marcas de Markdown, sin "Wowhead"/"YouTube" sueltos ni puntuación al final. */
function cleanQuery(s) {
  return String(s || '')
    .replace(/[*_`#>[\]()]/g, ' ')
    .replace(/[\s:.,;!¡?¿]+$/, '')
    .replace(/\s[-–—|]\s*(wowhead|youtube)$/i, '')
    .replace(/[\s:–—-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/** ¿Existe el vídeo? true, false (YouTube dice que no) o null (no se pudo comprobar). */
async function videoExists(id, fetchImpl = fetch) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) return true;
    // 400/404: el id no existe. 401/403: existe pero es privado o no se puede incrustar (se deja).
    if (res.status === 400 || res.status === 404) return false;
    return null;
  } catch {
    return null;
  }
}

/**
 * Cambia los vídeos de YouTube que no existen por una búsqueda en YouTube.
 * - [título](vídeo) → [título](búsqueda de "título")
 * - un enlace suelto → la búsqueda del texto que va delante en la misma línea (o de `fallbackQuery`).
 * `label(query)` da el texto del enlace de búsqueda (traducido).
 */
async function checkYoutubeLinks(text, { label, fallbackQuery = '' }, fetchImpl = fetch) {
  if (!text || !/youtu/i.test(text)) return text;
  const urls = new Map(); // url → id
  for (const m of text.matchAll(YT_URL)) {
    if (urls.size >= MAX_LINKS) break;
    urls.set(m[0], m[1]);
  }
  if (!urls.size) return text;
  const ids = [...new Set(urls.values())];
  const exists = new Map(await Promise.all(ids.map(async (id) => [id, await videoExists(id, fetchImpl)])));
  let out = text;
  for (const [url, id] of urls) {
    if (exists.get(id) !== false) continue;
    const u = escapeRe(url);
    out = out
      .replace(new RegExp(`\\[([^\\]]*)\\]\\(<?${u}>?\\)`, 'g'), (_m, title) => {
        const q = cleanQuery(title) || cleanQuery(fallbackQuery);
        return `[${title}](${searchUrl(q)})`;
      })
      .replace(new RegExp(`([^\\n]*?)<?${u}>?`, 'g'), (_m, before) => {
        const q = cleanQuery(before) || cleanQuery(fallbackQuery);
        return `${before}[${label(q)}](${searchUrl(q)})`;
      });
  }
  return out;
}

module.exports = { checkYoutubeLinks, videoExists, cleanQuery };
