// Texturas y fuentes del cliente de WoW: las monedas de los precios (en todos los temas) y el tema «Juego»
// (src/skins/juego.css).
//
// Son arte de Blizzard: no van en el repositorio ni en el instalador. La app las saca una vez de los archivos del
// propio juego de este PC (CASC, casc.cjs) a una carpeta suya y se sirven a la interfaz con el protocolo
// arkytex://t/<archivo>. El tema solo se ofrece en Ajustes si están.
const fs = require('node:fs');
const path = require('node:path');
const { openCasc, resolveFileIds } = require('./casc.cjs');
const { decodeBlp, encodePng, crop, readFlavor } = require('./openmap.cjs');

// Solo nombres simples (sin carpetas): nada fuera de la carpeta de texturas.
const NAME = /^[a-z0-9-]+\.(png|ttf)$/;
const TYPES = { png: 'image/png', ttf: 'font/ttf' };
// Si falta alguna de estas, la carpeta no sirve (el tema no se ofrece y las monedas son las dibujadas).
const REQUIRED = ['dialog-border.png', 'dialog-bg.png', 'btn-up.png', 'tooltip-border.png', 'friz.ttf', 'coin-gold.png', 'coin-silver.png', 'coin-copper.png'];
// En la carpeta que llena la app: la build del juego de la que se sacó (si algo falló, no se reintenta hasta otra).
const STAMP = '.build';

// Qué sacar del juego (por FileDataID). kind: 'font' (el archivo tal cual), 'edge9' (un borde de backdrop: 8 piezas
// en fila, se rehace como imagen de 3x3 piezas para border-image); crop: [izquierda, derecha, arriba, abajo] en
// coordenadas de textura (0..1), como las escribe Blizzard en sus SetTexCoord; trim: quitar los bordes transparentes;
// flipX: dar la vuelta en horizontal. Sin kind, la textura tal cual en PNG.
const SLOTS = ['head', 'neck', 'shoulder', 'rear', 'chest', 'shirt', 'tabard', 'wrists', 'hands', 'waist', 'legs', 'feet', 'finger', 'trinket', 'mainhand', 'secondaryhand', 'ranged'];
const SLOT_IDS = [136516, 136519, 136526, 136521, 136512, 136525, 136527, 136530, 136515, 136529, 136517, 136513, 136514, 136528, 136518, 136524, 136520];
const FILES = [
  // Monedas
  { out: 'coin-gold.png', id: 237618 },
  { out: 'coin-silver.png', id: 237620 },
  { out: 'coin-copper.png', id: 237617 },
  // Marcos (backdrops) y fondos
  { out: 'dialog-border.png', id: 131072, kind: 'edge9' },
  { out: 'tooltip-border.png', id: 137057, kind: 'edge9' },
  { out: 'dialog-bg.png', id: 131071 },
  { out: 'marble.png', id: 374154 },
  { out: 'dialog-header.png', id: 131080, trim: true },
  // Botones y controles
  { out: 'btn-up.png', id: 130828, crop: [0, 0.625, 0, 0.6875] },
  { out: 'btn-down.png', id: 130825, crop: [0, 0.625, 0, 0.6875] },
  { out: 'btn-disabled.png', id: 130824, crop: [0, 0.625, 0, 0.6875] },
  { out: 'close-up.png', id: 130832 },
  { out: 'close-down.png', id: 130830 },
  { out: 'close-highlight.png', id: 130831 },
  { out: 'plus-up.png', id: 130838 },
  { out: 'minus-up.png', id: 130821 },
  { out: 'check-up.png', id: 130755 },
  { out: 'check-check.png', id: 130751 },
  { out: 'slot-bg.png', id: 130841 },
  { out: 'slot-empty.png', id: 130766 },
  { out: 'slot-highlight.png', id: 130718 },
  { out: 'slot-checked.png', id: 130724 },
  { out: 'scroll-up.png', id: 130857 },
  { out: 'scroll-up-down.png', id: 130855 },
  { out: 'scroll-down.png', id: 130853 },
  { out: 'scroll-down-down.png', id: 130851 },
  { out: 'scroll-knob.png', id: 130849 },
  { out: 'slider-border.png', id: 130859, kind: 'edge9' },
  { out: 'slider-thumb.png', id: 130860 },
  // Barras
  { out: 'statusbar.png', id: 137012 },
  { out: 'cast-border.png', id: 130874 },
  // Misiones y retrato
  { out: 'quest-active.png', id: 132048 },
  { out: 'quest-bullet.png', id: 136788 },
  { out: 'quest-title-highlight.png', id: 136810 },
  { out: 'quest-break.png', id: 136783 },
  { out: 'quest-bg.png', id: 530420, trim: true },
  // El marco del jugador es el del objetivo dado la vuelta (PlayerFrame.xml: TexCoords 1.0, 0.09375, 0, 0.78125)
  { out: 'player-frame.png', id: 137026, crop: [0.09375, 1, 0, 0.78125], flipX: true },
  // Casillas vacías del personaje (siluetas)
  ...SLOTS.map((slot, i) => ({ out: `pd-${slot}.png`, id: SLOT_IDS[i] })),
  // Fuentes del juego
  { out: 'friz.ttf', id: 615960, kind: 'font' },
  { out: 'morpheus.ttf', id: 615962, kind: 'font' },
  { out: 'arialn.ttf', id: 615958, kind: 'font' },
];
// El registro de misiones clásico: 4 piezas (256 + 128 de ancho, 256 + 256 de alto) que forman un marco de 384x512.
const COMPOSED = [
  { out: 'questlog-frame.png', width: 352, height: 440, parts: [[136804, 0, 0], [136805, 256, 0], [136798, 0, 256], [136799, 256, 256]] },
];

// ---------- Retoques de las texturas ({ width, height, rgba }) ----------

/** Quita los bordes del todo transparentes. */
function trim(img) {
  const { width, height, rgba } = img;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] > 8) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  }
  return x1 < 0 ? img : crop(img, x0 / width, (x1 + 1) / width, y0 / height, (y1 + 1) / height);
}

function flipX({ width, height, rgba }) {
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      out.set(rgba.subarray(from, from + 4), (y * width + width - 1 - x) * 4);
    }
  }
  return { width, height, rgba: out };
}

/**
 * Borde de backdrop: 8 piezas cuadradas en fila (izquierda, derecha, arriba, abajo y las cuatro esquinas). Arriba y
 * abajo vienen giradas, como en Backdrop.lua (SetTexCoord de 8 valores): en pantalla (u, v) = textura (x = v, y = S-1-u).
 */
function edgeToNine({ width, height: S, rgba }) {
  const W = S * 3;
  const out = new Uint8Array(W * W * 4);
  const copy = (section, dx, dy, rotate) => {
    for (let v = 0; v < S; v++) {
      for (let u = 0; u < S; u++) {
        const sx = rotate ? v : u;
        const sy = rotate ? S - 1 - u : v;
        const from = (sy * width + section * S + sx) * 4;
        out.set(rgba.subarray(from, from + 4), ((dy + v) * W + dx + u) * 4);
      }
    }
  };
  copy(4, 0, 0);
  copy(2, S, 0, true);
  copy(5, 2 * S, 0);
  copy(0, 0, S);
  copy(1, 2 * S, S);
  copy(6, 0, 2 * S);
  copy(3, S, 2 * S, true);
  copy(7, 2 * S, 2 * S);
  return { width: W, height: W, rgba: out };
}

/** Los bytes de un archivo de FILES ya listo para guardar. */
function build(file, raw) {
  if (file.kind === 'font') return raw;
  let img = decodeBlp(raw);
  if (file.crop) img = crop(img, ...file.crop);
  if (file.trim) img = trim(img);
  if (file.flipX) img = flipX(img);
  if (file.kind === 'edge9') img = edgeToNine(img);
  return encodePng(img);
}

function compose(comp, read) {
  const rgba = new Uint8Array(comp.width * comp.height * 4);
  for (const [id, dx, dy] of comp.parts) {
    const img = decodeBlp(read(id));
    const w = Math.min(img.width, comp.width - dx);
    for (let y = 0; y < img.height && dy + y < comp.height; y++) {
      rgba.set(img.rgba.subarray(y * img.width * 4, (y * img.width + w) * 4), ((dy + y) * comp.width + dx) * 4);
    }
  }
  return encodePng({ width: comp.width, height: comp.height, rgba });
}

/**
 * Saca del juego (la carpeta _forever_ de wowPath) lo que falte en outDir. Lee root y encoding enteros (medio
 * segundo): solo se hace si falta algo y no se probó ya con esta build. Devuelve cuántos archivos guardó.
 */
function extractFromGame(wowPath, outDir) {
  const has = (name) => fs.existsSync(path.join(outDir, name));
  const missing = [...FILES, ...COMPOSED].filter((f) => !has(f.out));
  if (!wowPath || missing.length === 0) return 0;
  const casc = openCasc(path.dirname(wowPath), readFlavor(wowPath) || 'wowf');
  if (!casc) return 0;
  try {
    let stamp = '';
    try {
      stamp = fs.readFileSync(path.join(outDir, STAMP), 'utf8').trim();
    } catch {
      stamp = '';
    }
    if (stamp === casc.buildKey) return 0;
    const ids = new Set();
    for (const f of missing) {
      if (f.parts) for (const [id] of f.parts) ids.add(id);
      else ids.add(f.id);
    }
    const ekeys = resolveFileIds(casc, [...ids]);
    const read = (id) => {
      const buf = ekeys[id] ? casc.read(ekeys[id]) : null;
      if (!buf) throw new Error(`no está en el juego: ${id}`);
      return buf;
    };
    fs.mkdirSync(outDir, { recursive: true });
    let made = 0;
    for (const f of missing) {
      try {
        const data = f.parts ? compose(f, read) : build(f, read(f.id));
        // Primero a un temporal: si se corta a medias, no queda un archivo roto que pase por bueno.
        const target = path.join(outDir, f.out);
        fs.writeFileSync(`${target}.tmp`, data);
        fs.renameSync(`${target}.tmp`, target);
        made++;
      } catch {
        /* esa no: las demás sí */
      }
    }
    fs.writeFileSync(path.join(outDir, STAMP), casc.buildKey);
    return made;
  } finally {
    casc.close();
  }
}

/**
 * dirs(): carpetas donde buscar, por orden; se usa la primera que tenga todo lo imprescindible.
 * outDir y getWowPath(): dónde las deja la app al sacarlas del juego y la carpeta _forever_ de los ajustes.
 */
function createGameTextures({ dirs, outDir, getWowPath }) {
  const dir = () => dirs().find((d) => REQUIRED.every((f) => fs.existsSync(path.join(d, f)))) ?? null;

  /** Atiende arkytex://t/<archivo>. */
  const handler = async (request) => {
    const d = dir();
    const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\/+/, ''));
    if (!d || !NAME.test(name)) return new Response('', { status: 404 });
    try {
      const buf = await fs.promises.readFile(path.join(d, name));
      return new Response(buf, {
        headers: {
          'Content-Type': TYPES[name.split('.').pop()],
          'Cache-Control': 'max-age=86400',
          // Las fuentes se piden con CORS (la interfaz en desarrollo va por http://127.0.0.1:5173)
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch {
      return new Response('', { status: 404 });
    }
  };

  /** Saca del juego lo que falte (ver extractFromGame). true si ahora hay texturas y antes no. */
  const fromGame = () => {
    const before = dir() !== null;
    try {
      extractFromGame(getWowPath(), outDir);
    } catch {
      /* sin texturas del juego: monedas dibujadas y sin tema Juego */
    }
    return !before && dir() !== null;
  };

  return { available: () => dir() !== null, handler, fromGame };
}

module.exports = { createGameTextures, extractFromGame, FILES, COMPOSED, trim, flipX, edgeToNine };
