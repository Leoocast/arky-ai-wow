// Imágenes de iconos de WoW guardadas en disco y servidas a la interfaz con el protocolo arky-icon://.
//
// - Se descargan del CDN oficial de Blizzard. Si Blizzard devuelve su icono "?" por defecto (lo hace con
//   nombres que no tiene o cuando le llegan muchas peticiones a la vez), se prueba el CDN de Wowhead.
// - Una vez guardado, el icono ya no se vuelve a descargar.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SIZES = { 18: 'small', 36: 'medium', 56: 'large' };
const VALID_NAME = /^[a-z0-9_]{1,100}$/;
const PLACEHOLDER = 'inv_misc_questionmark';
const MAX_PARALLEL = 6;

const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex');

function createIconStore({ dir, fetchImpl = fetch }) {
  const inflight = new Map();
  const placeholderHash = {}; // por tamaño
  let running = 0;
  const queue = [];

  // Limita las descargas simultáneas (muchas a la vez provocan el "?" de Blizzard).
  const limited = (fn) =>
    new Promise((resolve, reject) => {
      const run = () => {
        running++;
        fn()
          .then(resolve, reject)
          .finally(() => {
            running--;
            if (queue.length) queue.shift()();
          });
      };
      if (running < MAX_PARALLEL) run();
      else queue.push(run);
    });

  async function download(url) {
    try {
      const res = await fetchImpl(url);
      if (!res.ok) return null;
      const type = (res.headers && res.headers.get && res.headers.get('content-type')) || 'image/jpeg';
      if (!/^image\//.test(type)) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }

  const blizzard = (name, size) => `https://render.worldofwarcraft.com/us/icons/${size}/${name}.jpg`;
  const wowhead = (name, size) => `https://wow.zamimg.com/images/wow/icons/${SIZES[size]}/${name}.jpg`;

  async function placeholderOf(size) {
    if (!placeholderHash[size]) {
      const buf = await download(blizzard(PLACEHOLDER, size));
      if (buf) placeholderHash[size] = sha1(buf);
    }
    return placeholderHash[size];
  }

  async function fetchIcon(name, size) {
    let buf = await download(blizzard(name, size));
    if (buf && name !== PLACEHOLDER && sha1(buf) === (await placeholderOf(size))) buf = null; // el "?" de Blizzard
    if (!buf) buf = await download(wowhead(name, size));
    return buf;
  }

  /** Devuelve los bytes JPEG del icono, o null si no existe. */
  function get(name, size) {
    const s = Number(size);
    if (!VALID_NAME.test(name) || !SIZES[s]) return Promise.resolve(null);
    const file = path.join(dir, String(s), `${name}.jpg`);
    try {
      return Promise.resolve(fs.readFileSync(file));
    } catch {
      // no está en disco todavía
    }
    const key = `${s}/${name}`;
    if (inflight.has(key)) return inflight.get(key);
    const p = limited(() => fetchIcon(name, s))
      .then((buf) => {
        if (buf) {
          try {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, buf);
          } catch {
            // sin caché en disco: se sirve igualmente
          }
        }
        return buf;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }

  return { get };
}

/**
 * Atiende peticiones arky-icon://icon/<tamaño>/<nombre> con el almacén de iconos.
 * (El tamaño va en la ruta: como "host", un número como 36 se interpretaría como una dirección IP.)
 */
function iconProtocolHandler(store) {
  return async (request) => {
    const url = new URL(request.url);
    const [size, rawName = ''] = url.pathname.replace(/^\/+/, '').split('/');
    const name = decodeURIComponent(rawName).replace(/\.jpg$/, '');
    const buf = await store.get(name, size);
    if (!buf) return new Response('', { status: 404 });
    // (con CORS, para dibujarlos en un lienzo que luego se lee: el GIF del repaso)
    return new Response(buf, {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=31536000', 'Access-Control-Allow-Origin': '*' },
    });
  };
}

module.exports = { createIconStore, iconProtocolHandler };
