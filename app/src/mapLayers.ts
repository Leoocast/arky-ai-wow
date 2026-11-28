import { cityMaskUrl, cityUrl, clamp, landUrl, miniUrl, tile, tileAnyLevel } from './mapTiles';
import type { MapContinent, OpenMapInfo } from './types';

// Lo que el mapa del Diario dibuja de cerca, como el «súper zoom» de OpenMap (su Map\Close.lua), con archivos del
// propio juego (electron/casc.cjs) colocados con lo que guarda el addon (ArkyDB.mapa, addon 1.0.4):
//   el minimapa   encima del mapa pintado en una mezcla que crece al acercarte (de MINI_MIX a DEEP_MIX), sus
//                 colores un poco apagados (MINI_DESAT) y templados hacia el pergamino (PAPER), solo sobre tierra
//                 (la máscara de cada continente de OpenMap, MapMiniLand)
//   las capitales su propio mapa en su sitio, recortado a la ciudad (MapCityMask) o en redondo, solo al acercarte:
//                 cuando ya ocupan buena parte de la vista (CITY_FADE). Todas igual: OpenMap pone Orgrimmar y Cima del
//                 Trueno antes (sus teselas tienen un hueco allí), pero así salían enteras con el día encuadrado y no
//                 gustaba. El minimapa se ve sobre ellas a medias (CITY_MINI), salvo
//                 en las de bajo tierra (Forjaz, Entrañas), donde enseñaría la superficie.
// Coordenadas: el minimapa va en cuadros de TILE_YARDS yardas de cada continente (cuadro x hacia el este, y hacia
// el sur, desde la esquina de las 32 * TILE_YARDS yardas); a unidades del mundo con las esquinas del continente en
// yardas y su sitio en el mapa de Azeroth (el mapa x va con la Y del mundo y el mapa y con la X, como en OpenMap).

const TILE_YARDS = 1600 / 3;
const MINI_SIZE = 512; // px de un cuadro del minimapa
const MINI_DESAT = 0.35;
const PAPER = '#fcecce';
// La mezcla según los px por unidad del mundo (el mapa pintado tiene 16): empieza cuando ya se estira.
const MINI_FADE: [number, number] = [20, 32];
const MINI_MIX = 0.45;
const DEEP_FADE: [number, number] = [32, 64];
const DEEP_MIX = 0.85;
const CITY_FADE: [number, number] = [0.2, 0.4];
const CITY_MINI = 0.5;
const UNDERGROUND = new Set([1455, 1458]); // Forjaz, Entrañas
/** Hasta dónde se puede acercar con el minimapa (px por unidad) y sin él. */
export const DEEP_MAX_SCALE = 112;
export const FLAT_MAX_SCALE = 40;

export interface LayerView {
  ox: number;
  oy: number;
  s: number;
  w: number;
  h: number;
  dpr: number;
}

const smooth = (x: number, [a, b]: [number, number]) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
export const miniMix = (s: number) => MINI_MIX * smooth(s, MINI_FADE) + (DEEP_MIX - MINI_MIX) * smooth(s, DEEP_FADE);

/** ¿Se puede poner el minimapa del juego? (el juego se lee y el addon dijo dónde cae cada continente) */
export const canDeepZoom = (map: OpenMapInfo) => Boolean(map.game && map.minimap && map.frame?.continents.length);

const keySets = new WeakMap<number[], Set<number>>();
const keysOf = (list: number[]) => {
  let set = keySets.get(list);
  if (!set) keySets.set(list, (set = new Set(list)));
  return set;
};

function prepare(off: HTMLCanvasElement, v: LayerView) {
  const W = Math.max(1, Math.round(v.w * v.dpr));
  const H = Math.max(1, Math.round(v.h * v.dpr));
  if (off.width !== W || off.height !== H) {
    off.width = W;
    off.height = H;
  }
  const o = off.getContext('2d')!;
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = 'source-over';
  o.globalAlpha = 1;
  o.clearRect(0, 0, W, H);
  o.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  o.imageSmoothingEnabled = true;
  o.imageSmoothingQuality = 'high';
  return o;
}

function paste(ctx: CanvasRenderingContext2D, off: HTMLCanvasElement, alpha: number) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.drawImage(off, 0, 0);
  ctx.restore();
}

function drawMinimap(ctx: CanvasRenderingContext2D, off: HTMLCanvasElement, map: OpenMapInfo, v: LayerView, mix: number) {
  const frame = map.frame!;
  const [W, H] = frame.world;
  const T = TILE_YARDS;
  for (const c of frame.continents) {
    const list = map.minimap?.[c.cont];
    if (!list?.length) continue;
    const [l, r, t, b] = c.rect;
    const cx = v.ox + l * W * v.s;
    const cy = v.oy + t * H * v.s;
    const cw = (r - l) * W * v.s;
    const ch = (b - t) * H * v.s;
    if (cx > v.w || cy > v.h || cx + cw < 0 || cy + ch < 0) continue;
    const land = tile(landUrl(map, c.mapID), true);
    if (!land) continue; // (sin la máscara, el mar del minimapa taparía la costa)
    // Unidades del mundo de los bordes de los cuadros: u = u0 + tx * du, v = v0 + ty * dv.
    const u = (wy: number) => (l + ((wy - c.y0) / (c.y1 - c.y0)) * (r - l)) * W;
    const w = (wx: number) => (t + ((wx - c.x0) / (c.x1 - c.x0)) * (b - t)) * H;
    const u0 = u(32 * T);
    const du = u(31 * T) - u0;
    const v0 = w(32 * T);
    const dv = w(31 * T) - v0;
    if (!(du > 0 && dv > 0)) continue;
    const view = [-v.ox / v.s, (v.w - v.ox) / v.s, -v.oy / v.s, (v.h - v.oy) / v.s];
    const tx0 = clamp(Math.floor((view[0] - u0) / du), 0, 63);
    const tx1 = clamp(Math.floor((view[1] - u0) / du), 0, 63);
    const ty0 = clamp(Math.floor((view[2] - v0) / dv), 0, 63);
    const ty1 = clamp(Math.floor((view[3] - v0) / dv), 0, 63);
    const keys = keysOf(list);
    const want = clamp(Math.floor(Math.log2(MINI_SIZE / (du * v.s * v.dpr))), 0, 9);
    const o = prepare(off, v);
    const drawn: [number, number, number, number][] = [];
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = ty0; ty <= ty1; ty++) {
        const key = tx * 64 + ty;
        if (!keys.has(key)) continue;
        const got = tileAnyLevel((k) => miniUrl(map, k, c.cont, key), want, 9);
        if (!got) continue;
        const rect: [number, number, number, number] = [v.ox + (u0 + tx * du) * v.s, v.oy + (v0 + ty * dv) * v.s, du * v.s + 0.6, dv * v.s + 0.6];
        o.drawImage(got[0], ...rect);
        drawn.push(rect);
      }
    }
    if (!drawn.length) continue;
    // Sus colores, algo apagados y templados hacia el pergamino (solo donde hay cuadros).
    o.save();
    o.beginPath();
    for (const rect of drawn) o.rect(...rect);
    o.clip();
    o.globalCompositeOperation = 'saturation';
    o.fillStyle = `rgba(128, 128, 128, ${MINI_DESAT})`;
    o.fillRect(0, 0, v.w, v.h);
    o.globalCompositeOperation = 'multiply';
    o.fillStyle = PAPER;
    o.fillRect(0, 0, v.w, v.h);
    o.restore();
    // Solo sobre tierra.
    o.globalCompositeOperation = 'destination-in';
    o.drawImage(land, cx, cy, cw, ch);
    o.globalCompositeOperation = 'source-over';
    paste(ctx, off, mix);
  }
}

function drawCities(ctx: CanvasRenderingContext2D, off: HTMLCanvasElement, map: OpenMapInfo, v: LayerView, mix: number) {
  const frame = map.frame!;
  const [W, H] = frame.world;
  for (const c of frame.cities) {
    const [l, r, t, b] = c.rect;
    const x = v.ox + l * W * v.s;
    const y = v.oy + t * H * v.s;
    const cw = (r - l) * W * v.s;
    const ch = (b - t) * H * v.s;
    if (cw < 3 || x > v.w || y > v.h || x + cw < 0 || y + ch < 0) continue;
    let alpha = smooth(cw / v.w, CITY_FADE);
    if (!UNDERGROUND.has(c.mapID)) alpha *= 1 - (mix / DEEP_MIX) * (1 - CITY_MINI);
    if (alpha < 0.01) continue;
    const mask = tile(cityMaskUrl(map, c.mapID), true);
    if (!mask) continue;
    const [aw, ah] = c.art;
    const [tw, th] = c.tile;
    const k = cw / aw; // px de pantalla por px del arte
    const want = clamp(Math.floor(Math.log2(1 / (k * v.dpr))), 0, 8);
    const cols = Math.ceil(aw / tw);
    const o = prepare(off, v);
    c.files.forEach((fid, n) => {
      if (!fid) return;
      const col = n % cols;
      const row = Math.floor(n / cols);
      const pw = Math.min(tw, aw - col * tw);
      const ph = Math.min(th, ah - row * th);
      if (pw <= 0 || ph <= 0) return;
      const got = tileAnyLevel((lv) => cityUrl(map, lv, c.mapID, n), want, 8);
      if (!got) return;
      const f = got[0].naturalWidth / tw; // (el nivel que haya llegado)
      o.drawImage(got[0], 0, 0, pw * f, ph * f, x + col * tw * k, y + row * th * (ch / ah), pw * k + 0.5, ph * (ch / ah) + 0.5);
    });
    o.globalCompositeOperation = 'destination-in';
    o.drawImage(mask, x, y, cw, ch);
    o.globalCompositeOperation = 'source-over';
    paste(ctx, off, alpha);
  }
}

/** El minimapa y las capitales del juego, encima de las zonas y debajo de las rayas. */
export function drawGameLayers(ctx: CanvasRenderingContext2D, off: HTMLCanvasElement, map: OpenMapInfo, v: LayerView) {
  if (!map.game || !map.frame) return;
  const mix = canDeepZoom(map) ? miniMix(v.s) : 0;
  if (mix > 0.01) drawMinimap(ctx, off, map, v, mix);
  if (map.frame.cities.length) drawCities(ctx, off, map, v, mix);
}

/** Lo que el mapa pide de antemano: las máscaras (pequeñas). */
export function prefetchGameLayers(map: OpenMapInfo) {
  if (!map.game || !map.frame) return;
  for (const c of map.frame.continents as MapContinent[]) if (map.minimap?.[c.cont]) tile(landUrl(map, c.mapID), true);
  for (const c of map.frame.cities) tile(cityMaskUrl(map, c.mapID), true);
}
