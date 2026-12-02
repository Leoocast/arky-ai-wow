import type { OpenMapInfo } from './types';

// Las imágenes del mapa del Diario: se piden a arkymap://t/... (electron/openmap.cjs) y se guardan aquí,
// compartidas por todos los mapas (el del panel y el grande).
// El mapa de Azeroth, todas las zonas en un nivel pequeño (BASE) y las máscaras se piden al abrir el mapa y no se
// tiran: así, mientras llega el detalle, siempre hay algo debajo. Del resto (el detalle) se guardan las últimas
// MAX_DETAIL.
// Se piden con CORS (el protocolo lo permite): así el lienzo se puede leer y hacer de él un GIF (ReplayGif.tsx).

export const BASE = 5; // 16 px por tesela de zonas
const MAX_DETAIL = 300;
const base = new Map<string, HTMLImageElement | null>(); // null: no se pudo cargar
const detail = new Map<string, HTMLImageElement | null>();
/** Se llama cada vez que llega una imagen (los mapas abiertos se vuelven a dibujar). */
export const onLoaded = new Set<() => void>();
/** Las que se han pedido y aún no han llegado (ni fallado). */
let pending = 0;
const idleWaiters = new Set<() => void>();
const settled = () => {
  pending = Math.max(0, pending - 1);
  if (pending) return;
  for (const fn of idleWaiters) fn();
  idleWaiters.clear();
};

/** Hay algo pedido que aún no ha llegado. */
export const tilesPending = () => pending > 0;

/** Espera a que llegue todo lo pedido (como mucho ms): para dibujar un fotograma del GIF ya con su detalle. */
export function tilesSettled(ms = 4000): Promise<void> {
  if (!pending) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      idleWaiters.delete(done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    idleWaiters.add(done);
  });
}

const v = (map: OpenMapInfo) => `?v=${encodeURIComponent(map.version)}`;
export const zoneUrl = (map: OpenMapInfo, level: number, i: number, j: number) => `arkymap://t/z${level}/${i}_${j}.png${v(map)}`;
export const worldUrl = (map: OpenMapInfo, n: number) => `arkymap://t/world/${n}.png${v(map)}`;
export const miniUrl = (map: OpenMapInfo, level: number, cont: number, key: number) => `arkymap://t/mm${level}/${cont}_${key}.png${v(map)}`;
/** Retail: un continente, una zona o una ciudad armado con los archivos del juego (electron/openmap-retail.cjs). */
export const mapUrl = (map: OpenMapInfo, level: number, id: number) => `arkymap://t/map${level}/${id}.png${v(map)}`;
export const cityUrl = (map: OpenMapInfo, level: number, mapID: number, n: number) => `arkymap://t/city${level}/${mapID}_${n}.png${v(map)}`;
export const landUrl = (map: OpenMapInfo, mapID: number) => `arkymap://t/miniland/${mapID}.png${v(map)}`;
export const cityMaskUrl = (map: OpenMapInfo, mapID: number) =>
  map.cityMasks?.includes(mapID) ? `arkymap://t/citymask/${mapID}.png${v(map)}` : `arkymap://t/feather-round.png${v(map)}`;

/** La imagen si ya está cargada; si no, se pide (load: false solo mira). keep: es de las que no se tiran. */
export function tile(url: string, keep: boolean, load = true): HTMLImageElement | null {
  const store = keep ? base : detail;
  const got = store.get(url);
  if (got === null) return null;
  if (got) return got.complete && got.naturalWidth ? got : null;
  if (!load) return null;
  const img = new Image();
  img.decoding = 'async';
  img.crossOrigin = 'anonymous';
  pending++;
  img.onload = () => {
    onLoaded.forEach((fn) => fn());
    settled();
  };
  img.onerror = () => {
    store.set(url, null);
    settled();
  };
  img.src = url;
  store.set(url, img);
  if (!keep && detail.size > MAX_DETAIL) detail.delete(detail.keys().next().value!);
  return null;
}

/** La de ese nivel o, mientras llega, la que ya hubiera de otro: [imagen, nivel] o null. */
export function tileAnyLevel(url: (level: number) => string, want: number, max: number, keepLevel = -1): [HTMLImageElement, number] | null {
  const got = tile(url(want), want === keepLevel);
  if (got) return [got, want];
  for (let k = want + 1; k <= max; k++) {
    const img = tile(url(k), k === keepLevel, false);
    if (img) return [img, k];
  }
  for (let k = want - 1; k >= 0; k--) {
    const img = tile(url(k), k === keepLevel, false);
    if (img) return [img, k];
  }
  return null;
}

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
