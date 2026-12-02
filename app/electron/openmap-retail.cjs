// El mapa del Diario para Retail, armado como lo arma OpenMap para Retail (su Map\Stitch.lua).
//
// En WoW Forever, OpenMap trae el mapa ya pintado (MapArt y MapZones: openmap.cjs los lee tal cual). Para Retail no:
// dibuja en el juego el arte de Blizzard de cada mapa (el de Azeroth, cada continente, cada zona y cada ciudad), cada
// uno en su rectángulo del mapa de Azeroth (uiMap 947), y lo encaja con sus máscaras. Aquí se hace lo mismo con los
// archivos del propio juego (casc.cjs), con:
//   de nuestro addon (ArkyDB.mapa, addon 1.0.10): el rectángulo de cada mapa en el 947 y su arte (tamaño, tamaño de
//     tesela, UiMapArtID y los archivos de sus teselas, por filas)
//   de OpenMap para Retail (Interface\AddOns\OpenMap):
//     Data\Retail\World.lua        qué mapas se ponen: los continentes y las zonas (1 una zona, 2 una ciudad)
//     Data\Retail\Reveal.lua       las piezas de lo explorado de cada arte de zona, todas: el arte base de las zonas es
//                                  casi solo pergamino y lo pintan ellas ([UiMapArtID] = { ["ancho:alto:x:y"] = "archivos" })
//     Data\Retail\Territories.lua  qué zonas tienen territorio (MapTerritories) y qué continentes tierra (MapBackLands),
//                                  las teselas vacías de las piezas (MapBlank) y las del arte base fuera del territorio
//                                  (MapOff, por filas desde 1)
//     Media\Textures\Retail\MapTerritory\<zona>.tga, MapBackLand\<continente>.tga, MapFeatherRound.tga
//                                  las máscaras: se estiran sobre el arte entero del mapa (vale su alfa)
// Cada mapa se arma en una imagen (su arte base, encima las piezas, y su máscara) al nivel pedido (0 = su arte a su
// tamaño, 1 = a la mitad...), y TrailMap.tsx la pone en su rectángulo: los continentes encima del mapa de Azeroth, las
// zonas encima de los continentes al acercarse y las ciudades al final, como en OpenMap.
const fs = require('node:fs');
const path = require('node:path');

const TEX = ['Media', 'Textures', 'Retail'];
// El lado más grande al que se arma una imagen: el arte de las zonas nuevas llega a 3840 px (150 teselas), y con la
// mitad sobra para el Diario (y pesa la cuarta parte).
const MAX_SIDE = 2048;

function readText(dir, ...parts) {
  try {
    return fs.readFileSync(path.join(dir, ...parts), 'utf8');
  } catch {
    return '';
  }
}

// (Estos archivos de OpenMap no llevan «--» dentro de sus textos: se pueden quitar los comentarios así.)
const stripComments = (text) => text.replace(/--[^\n]*/g, '');

/** Lo que hay entre las llaves de la tabla que empieza en `name` («ns.MapWorld = { ... }»), o ''. */
function tableBody(text, name) {
  const start = text.indexOf(name);
  const open = start < 0 ? -1 : text.indexOf('{', start);
  if (open < 0) return '';
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
  }
  return '';
}

const setOf = (body) => new Set([...body.matchAll(/\[(\d+)\]\s*=\s*true/g)].map((m) => Number(m[1])));

/** Las tablas de OpenMap para Retail de su carpeta, o null si no es la versión para Retail. */
function readRetailData(dir) {
  const world = stripComments(readText(dir, 'Data', 'Retail', 'World.lua'));
  const body = tableBody(world, 'ns.MapWorld');
  const continents = (/continents\s*=\s*\{([^}]*)\}/.exec(body)?.[1].match(/\d+/g) || []).map(Number);
  if (!continents.length) return null;
  const zones = new Map();
  for (const m of tableBody(body, 'zones').matchAll(/\[(\d+)\]\s*=\s*(\d+)/g)) zones.set(Number(m[1]), Number(m[2]));
  const terr = stripComments(readText(dir, 'Data', 'Retail', 'Territories.lua'));
  const off = new Map();
  for (const m of tableBody(terr, 'ns.MapOff').matchAll(/\[(\d+)\]\s*=\s*\{([^}]*)\}/g)) off.set(Number(m[1]), setOf(m[2]));
  const reveal = new Map();
  const rv = stripComments(readText(dir, 'Data', 'Retail', 'Reveal.lua'));
  for (const m of tableBody(rv, 'ns.MapReveal').matchAll(/\[(\d+)\]\s*=\s*\{([^}]*)\}/g)) {
    const pieces = [];
    for (const p of m[2].matchAll(/\["(\d+):(\d+):(\d+):(\d+)"\]\s*=\s*"([\d,\s]*)"/g)) {
      const files = p[5].split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
      if (files.length) pieces.push({ key: `${p[1]}:${p[2]}:${p[3]}:${p[4]}`, w: +p[1], h: +p[2], x: +p[3], y: +p[4], files });
    }
    // (en un orden fijo: OpenMap las pone en el de su tabla, que en Lua no lo tiene)
    pieces.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (pieces.length) reveal.set(Number(m[1]), pieces);
  }
  return {
    continents,
    zones,
    territories: setOf(tableBody(terr, 'ns.MapTerritories')),
    backLands: setOf(tableBody(terr, 'ns.MapBackLands')),
    blank: setOf(tableBody(terr, 'ns.MapBlank')),
    off,
    reveal,
  };
}

/** El arte de cada mapa que guardó el addon (ArkyDB.mapa.arte): Map(mapID -> { artID, art, tile, files }). */
const artsOf = (frame) => new Map((frame?.arts ?? []).map((a) => [a.mapID, a]));

/** El nivel más fino al que se arma el arte de ese tamaño (ver MAX_SIDE). */
const minLevelOf = ([w, h]) => Math.max(0, Math.ceil(Math.log2(Math.max(w, h) / MAX_SIDE)));

/**
 * Los mapas que se ponen, en el orden en que se pintan (continentes, zonas y ciudades), con su rectángulo en unidades
 * del mundo (píxeles del arte del 947): [{ id, kind ('c', 'z' o 'city'), rect: [x, y, ancho, alto], art: [ancho,
 * alto], minLevel }]. Solo los que tienen arte y sitio.
 */
function retailMaps(data, frame) {
  if (!data || !frame?.world) return [];
  const arts = artsOf(frame);
  const [W, H] = frame.world;
  const rectOf = (id) => frame.continents.find((c) => c.mapID === id)?.rect ?? frame.zones?.[id] ?? null;
  const out = [];
  const add = (id, kind) => {
    const a = arts.get(id);
    const r = rectOf(id);
    if (!a || !r) return;
    const [l, rr, t, b] = r;
    out.push({ id, kind, rect: [l * W, t * H, (rr - l) * W, (b - t) * H], art: a.art, minLevel: minLevelOf(a.art) });
  };
  for (const id of data.continents) add(id, 'c');
  for (const [id, kind] of data.zones) if (kind !== 2) add(id, 'z');
  for (const [id, kind] of data.zones) if (kind === 2) add(id, 'city');
  return out;
}

/** Todos los archivos del juego que puede pedir el mapa de Retail (para buscarlos de una vez en el almacén). */
function retailFiles(data, frame) {
  const out = new Set();
  for (const a of frame?.arts ?? []) {
    for (const f of a.files) if (f) out.add(f);
    for (const p of data?.reveal.get(a.artID) ?? []) for (const f of p.files) out.add(f);
  }
  return out;
}

/**
 * Pega `img` en `out` (W x H, RGBA) con su esquina en (x, y), solo dentro de [x0, x1) x [y0, y1). Encima (blend), con
 * su alfa; si no, tal cual.
 */
function paste(out, W, H, img, x, y, x0, y0, x1, y1, blend) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const xa = Math.max(ix, Math.round(x0), 0);
  const ya = Math.max(iy, Math.round(y0), 0);
  const xb = Math.min(ix + img.width, Math.round(x1), W);
  const yb = Math.min(iy + img.height, Math.round(y1), H);
  const src = img.rgba;
  for (let py = ya; py < yb; py++) {
    let s = ((py - iy) * img.width + (xa - ix)) * 4;
    let o = (py * W + xa) * 4;
    for (let px = xa; px < xb; px++, s += 4, o += 4) {
      const a = src[s + 3];
      if (!blend || a === 255) {
        out[o] = src[s];
        out[o + 1] = src[s + 1];
        out[o + 2] = src[s + 2];
        out[o + 3] = blend ? 255 : a;
      } else if (a) {
        const k = a / 255;
        const r = 1 - k;
        out[o] = src[s] * k + out[o] * r;
        out[o + 1] = src[s + 1] * k + out[o + 1] * r;
        out[o + 2] = src[s + 2] * k + out[o + 2] * r;
        out[o + 3] = a + out[o + 3] * r;
      }
    }
  }
}

/** Multiplica el alfa de la imagen por la máscara estirada sobre ella (su alfa o, si es opaca entera, su rojo). */
function applyMask(out, W, H, mask) {
  const { width: mw, height: mh, rgba: m } = mask;
  let channel = 0;
  for (let i = 3; i < m.length; i += 4) {
    if (m[i] < 250) {
      channel = 3;
      break;
    }
  }
  const at = (x, y) => m[(y * mw + x) * 4 + channel];
  for (let y = 0; y < H; y++) {
    const fy = Math.max(0, Math.min(mh - 1, ((y + 0.5) * mh) / H - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(mh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.max(0, Math.min(mw - 1, ((x + 0.5) * mw) / W - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(mw - 1, x0 + 1);
      const tx = fx - x0;
      const v = (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty;
      const o = (y * W + x) * 4 + 3;
      out[o] = (out[o] * v) / 255;
    }
  }
}

/** Sin máscara de OpenMap: los bordes se funden en una franja (FEATHER del lado menor). */
const FEATHER = 0.04;
function featherEdges(out, W, H) {
  const band = Math.max(1, Math.round(Math.min(W, H) * FEATHER));
  for (let y = 0; y < H; y++) {
    const ky = Math.min(1, (Math.min(y, H - 1 - y) + 0.5) / band);
    for (let x = 0; x < W; x++) {
      const k = Math.min(ky, (Math.min(x, W - 1 - x) + 0.5) / band);
      if (k < 1) out[(y * W + x) * 4 + 3] *= k * k * (3 - 2 * k);
    }
  }
}

/**
 * La imagen de un mapa (ver retailMaps) en el nivel pedido: su arte base (sin las teselas fuera de su territorio),
 * en las zonas todas las piezas de lo explorado encima, y su máscara: el territorio de la zona, la tierra del
 * continente o, en las ciudades, en redondo (MapFeatherRound). { width, height, rgba } o null.
 *   readTile(fileID, nivel): una tesela del juego ({ width, height, rgba }) o null
 *   dir: la carpeta de OpenMap (para sus máscaras); decodeTga: lee una .tga
 */
function composeMap(map, level, { data, frame, dir, readTile, decodeTga }) {
  const a = artsOf(frame).get(map.id);
  if (!a) return null;
  const [aw, ah] = a.art;
  const [tw, th] = a.tile;
  const lv = Math.max(level, map.minLevel);
  const f = 2 ** lv;
  const W = Math.max(1, Math.ceil(aw / f));
  const H = Math.max(1, Math.ceil(ah / f));
  const out = new Uint8Array(W * H * 4);
  const cols = Math.ceil(aw / tw);
  const off = data.off.get(map.id);
  let any = false;
  a.files.forEach((fid, i) => {
    if (!fid || off?.has(i + 1)) return;
    const img = readTile(fid, lv);
    if (!img) return;
    paste(out, W, H, img, ((i % cols) * tw) / f, (Math.floor(i / cols) * th) / f, 0, 0, W, H, false);
    any = true;
  });
  if (map.kind === 'z') {
    for (const p of data.reveal.get(a.artID) ?? []) {
      // (las teselas de cada pieza van por filas, del tamaño de tesela del arte de la zona; las del borde, más pequeñas)
      const pc = Math.ceil(p.w / tw);
      const [x0, y0, x1, y1] = [p.x / f, p.y / f, (p.x + p.w) / f, (p.y + p.h) / f];
      p.files.forEach((fid, i) => {
        if (data.blank.has(fid)) return;
        const img = readTile(fid, lv);
        if (!img) return;
        paste(out, W, H, img, x0 + ((i % pc) * tw) / f, y0 + (Math.floor(i / pc) * th) / f, x0, y0, x1, y1, true);
        any = true;
      });
    }
  }
  if (!any) return null;
  const tex = path.join(dir, ...TEX);
  const maskFile =
    map.kind === 'c'
      ? data.backLands.has(map.id) && path.join(tex, 'MapBackLand', `${map.id}.tga`)
      : map.kind === 'city'
        ? path.join(tex, 'MapFeatherRound.tga')
        : data.territories.has(map.id) && path.join(tex, 'MapTerritory', `${map.id}.tga`);
  let mask = null;
  try {
    mask = maskFile ? decodeTga(fs.readFileSync(maskFile)) : null;
  } catch {
    mask = null;
  }
  if (mask) applyMask(out, W, H, mask);
  else featherEdges(out, W, H);
  return { width: W, height: H, rgba: out };
}

module.exports = { readRetailData, retailMaps, retailFiles, composeMap, artsOf, minLevelOf, tableBody, paste, applyMask };
