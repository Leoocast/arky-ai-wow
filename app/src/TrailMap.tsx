import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useLang, useT, type T, type TKey } from './i18n';
import { canDeepZoom, DEEP_MAX_SCALE, drawGameLayers, FLAT_MAX_SCALE, prefetchGameLayers } from './mapLayers';
import { BASE, clamp, mapUrl, onLoaded, tile, tileAnyLevel, tilesPending, tilesSettled, worldUrl, zoneUrl } from './mapTiles';
import { blowText, causeTitle } from './deaths';
import { Player, ReplayBar, ReplayFeed } from './Replay';
import { cutFrameRect, drawCutFrame, drawGifOverlay, GifCard, GifCut, GifHeadButton, useCut, type GifRenderer } from './ReplayGif';
import { buildTimeline, type PlacedFight, type ReplayPoint, type ReplayPos, type Timeline } from './replayTimeline';
import { drawToasts, wantItemIcons } from './replayToasts';
import { decodeKills, decodeTrail, trailBounds, type Kill, type TrailLine, type TrailMode } from './trail';
import type { HuellasDay, HuellasGrave, OpenMapInfo, PvpFight, RetailMap } from './types';

// El mapa del Diario: el mapa del mundo de OpenMap (si está instalado; la app lo lee de su carpeta AddOns,
// electron/openmap.cjs) con las rayas de por donde fuiste ese día encima. Se arrastra para moverlo y se
// acerca con la rueda, con doble clic o con los botones. Al pasar el ratón por los puntos de inicio y fin o por
// una línea sale qué es; con «expandir» se abre en grande encima de la app. De muy cerca, como OpenMap, el minimapa
// del juego encima y el mapa propio de cada capital (mapLayers.ts). Encima de las rayas, los mobs que mataste
// (puntos rojos) y dónde moriste (calaveras), addon 1.0.4; y las peleas contra jugadores que guarda Spy (calaveras
// de color, como en Spy: verde si ganaste, roja si perdiste, amarilla si probablemente ganaste).
// En grande, el repaso del día (Replay.tsx) y, desde él, exportar un trozo como GIF (ReplayGif.tsx): el recuadro del
// GIF encima del mapa y cada fotograma, con el mismo dibujo (paintMap) en otro lienzo.
//
// Coordenadas: unidades del mundo (píxeles del arte del mapa de Azeroth: 1002 x 668 en WoW Forever y 3840 x 2560 en
// Retail, ver worldOf). En pantalla,
// x = ox + mundo * s, con s los píxeles CSS por unidad y el centro de la vista en (cx, cy).

const OPENMAP_URL = 'https://github.com/openmap-world/openmap';
// El tamaño del mapa de Azeroth en unidades del mundo: el de WoW Forever o, en Retail, el suyo (info.worldSize).
const FOREVER_WORLD: [number, number] = [1002, 668];
const worldOf = (info: OpenMapInfo | null | undefined): [number, number] =>
  info?.worldSize ?? (info?.world ? [info.world.width, info.world.height] : FOREVER_WORLD);
const FIT_MAX = 10; // al encuadrar un recorrido corto, no más cerca que esto
// Márgenes al encuadrar el recorrido: a la derecha están los botones, abajo el crédito y arriba la leyenda.
const PAD = { left: 18, right: 46, top: 18, bottom: 28, legend: 26 };
const SEA = '#3b4a4a';

const LINE: Record<TrailMode, { color: string; dash: number[]; label: TKey; tip: TKey }> = {
  s: { color: '#ffcf4a', dash: [], label: 'huellas.map.legendGround', tip: 'huellas.map.lineGround' },
  v: { color: '#6cc0ff', dash: [7, 6], label: 'huellas.map.legendFlight', tip: 'huellas.map.lineFlight' },
  f: { color: '#e4ebf7', dash: [1, 6], label: 'huellas.map.legendGhost', tip: 'huellas.map.lineGhost' },
};
const KILL = { color: '#ff5d4d', r: 3 };
// Dónde está el personaje ahora: azul, para no confundirlo con el amarillo de la raya ni con el rojo de los mobs.
const HERE = { color: '#3fa9ff', haloColor: 'rgba(63, 169, 255, 0.28)', r: 6, halo: 13 };
/** Lo de antes del tramo del GIF, apagado. */
const OLD = 0.32;
type MarkKind = 'kill' | 'death' | 'pvpW' | 'pvpL';
const MARK: Record<MarkKind, TKey> = {
  kill: 'huellas.map.legendKills',
  death: 'huellas.map.legendDeaths',
  pvpW: 'huellas.map.legendPvpWin',
  pvpL: 'huellas.map.legendPvpLoss',
};
const PVP_COLOR: Record<PvpFight['result'], string> = { W: '#5be05b', L: '#ff4a4a', P: '#ffd34a' };
const HIT_DOT = 10; // px alrededor de un punto que cuentan como encima
const HIT_LINE = 7; // ... y de una línea

interface View {
  cx: number;
  cy: number;
  s: number;
}

/** Lo que dice un tooltip del mapa: la primera línea en negrita. */
export interface MapTip {
  title: string;
  text?: string;
}

/** Dónde está el personaje ahora (unidades del mundo) y qué dice su marca al pasar el ratón. */
export interface MapHere {
  x: number;
  y: number;
  tip: MapTip;
  /** Lo que dice el botón de centrar («Centrar en Arky»). */
  label: string;
}

interface Hover extends MapTip {
  /** Dónde apunta (px en el mapa). */
  x: number;
  y: number;
  /** La línea que se resalta, si es una línea. */
  line?: number;
}

interface Props {
  trail: string[] | undefined;
  date: string;
  /** Los mobs que mataste (tal como los guarda el addon) y sus nombres, y dónde moriste (y quién te mató). */
  kills?: string;
  killNames?: string[];
  deaths?: HuellasGrave[];
  /** Las peleas contra jugadores (Spy). */
  pvp?: PvpFight[];
  /** Qué dicen los puntos de inicio y de fin. */
  marks?: { start?: MapTip; end?: MapTip };
  /** Título del mapa en grande (el día). */
  title?: string;
  /** Qué decir si el día no tiene nada que dibujar (si no, el aviso general). */
  note?: string;
  /** Es el mapa en grande: en vez de «expandir», «cerrar». */
  onClose?: () => void;
  /** El día entero: en grande, para repasarlo como un vídeo (Replay.tsx). */
  day?: HuellasDay;
  /** El repaso (solo el mapa en grande): se dibuja lo que había pasado en su momento. */
  player?: Player;
  /** El modo recorte del GIF (solo el mapa en grande). */
  cut?: GifCut;
  /** El nombre del personaje (arriba en el GIF y en el nombre del archivo). */
  who?: string;
  /** Dónde está el personaje ahora: su marca en el mapa y el botón para centrarlo (null si no se sabe). */
  here?: MapHere | null;
}

const clockOf = (secs: number) => `${String(Math.floor(secs / 3600) % 24).padStart(2, '0')}:${String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}`;

/** Una calavera pequeña en (x, y): cráneo (blanco o del color que se diga), mandíbula y ojos oscuros. */
function skull(ctx: CanvasRenderingContext2D, x: number, y: number, color = '#f4efe2') {
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(28, 16, 6, 0.95)';
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y - 1.5, 6, Math.PI * 0.8, Math.PI * 2.2);
  ctx.lineTo(x + 3.6, y + 5.5);
  ctx.lineTo(x - 3.6, y + 5.5);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = 'rgba(28, 16, 6, 0.95)';
  for (const dx of [-2.4, 2.4]) {
    ctx.beginPath();
    ctx.arc(x + dx, y - 1.2, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(x - 0.6, y + 2.2, 1.2, 1.6);
}

const CLASS_KEY: Record<string, TKey> = {
  WARRIOR: 'classes.WARRIOR',
  PALADIN: 'classes.PALADIN',
  HUNTER: 'classes.HUNTER',
  ROGUE: 'classes.ROGUE',
  PRIEST: 'classes.PRIEST',
  SHAMAN: 'classes.SHAMAN',
  MAGE: 'classes.MAGE',
  WARLOCK: 'classes.WARLOCK',
  DRUID: 'classes.DRUID',
};

/** Lo que dice el tooltip de una muerte: quién te mató (si se supo), con qué y a qué hora. */
function graveTip(tr: ReturnType<typeof useT>, g: HuellasGrave, locale: string): MapTip {
  const at = tr('huellas.map.at', { time: clockOf(g.t) });
  if (!g.by) return { title: tr('huellas.map.died'), text: at };
  return { title: causeTitle(tr, g.by), text: [blowText(tr, g.by, locale), at].filter(Boolean).join('\n') };
}

/** Lo que dice el tooltip de una o varias peleas en el mismo sitio. */
function pvpTip(tr: ReturnType<typeof useT>, near: PvpFight[]): MapTip {
  const line = (p: PvpFight) => {
    const who = [CLASS_KEY[p.cls] ? tr(CLASS_KEY[p.cls]) : '', p.level ? tr('huellas.map.pvpLevel', { n: p.level }) : '', p.guild ? `<${p.guild}>` : '']
      .filter(Boolean)
      .join(', ');
    const what = tr(p.result === 'L' ? 'huellas.map.pvpLoss' : p.result === 'P' ? 'huellas.map.pvpProbable' : 'huellas.map.pvpWin', { name: p.name });
    return { what, who, time: clockOf(p.t) };
  };
  if (near.length === 1) {
    const l = line(near[0]);
    return { title: l.what, text: [l.who, tr('huellas.map.at', { time: l.time })].filter(Boolean).join('\n') };
  }
  return {
    title: tr('huellas.map.pvpMany', { n: near.length }),
    text: near
      .slice(0, 6)
      .map((p) => { const l = line(p); return `${l.time} ${l.what}`; })
      .join('\n'),
  };
}

/** Lo que dice el tooltip de uno o varios mobs juntos. */
function killTip(tr: ReturnType<typeof useT>, near: Kill[]): MapTip {
  if (near.length === 1) {
    const k = near[0];
    return { title: k.name ? tr('huellas.map.killOne', { name: k.name }) : tr('huellas.map.killUnknown'), text: tr('huellas.map.at', { time: clockOf(k.t) }) };
  }
  const count = new Map<string, number>();
  for (const k of near) if (k.name) count.set(k.name, (count.get(k.name) || 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n));
  const times = near.map((k) => k.t).sort((a, b) => a - b);
  const range = tr('huellas.map.range', { a: clockOf(times[0]), b: clockOf(times[times.length - 1]) });
  return { title: tr('huellas.map.killMany', { n: near.length }), text: [top.join(', '), range].filter(Boolean).join('\n') };
}

/** Distancia de (px, py) al segmento de (ax, ay) a (bx, by). */
function segDist(ax: number, ay: number, bx: number, by: number, px: number, py: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const k = len2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1) : 0;
  return Math.hypot(px - (ax + k * dx), py - (ay + k * dy));
}

/** Un momento del repaso que dibujar: el segundo jugado p y, en el modo recorte del GIF, el tramo (a a b). */
interface Moment {
  tl: Timeline;
  p: number;
  /** ms: el pulso del personaje (el reloj de la pantalla o el del GIF). */
  now: number;
  /** Segundos del día por segundo (de repaso o de GIF): cuánto dura el destello de lo recién pasado. */
  speed: number;
  /** El personaje late (repasando o viendo el GIF). */
  pulse: boolean;
  a?: number;
  b?: number;
  /** Para los textos de lo que sale encima del mapa (replayToasts.ts). */
  t: T;
  locale: string;
}

type Run = { line: number; mode: TrailMode; pts: { x: number; y: number }[] };

/** La raya de la posición from a la to (las de posAt), partida en sus líneas. */
function runs(tl: Timeline, from: ReplayPos, to: ReplayPos): Run[] {
  const out: Run[] = [];
  if (to.u < from.u) return out;
  let cur: Run | null = null;
  const push = (pt: ReplayPoint) => {
    if (!cur || cur.line !== pt.line) {
      cur = { line: pt.line, mode: pt.mode, pts: [] };
      out.push(cur);
    }
    cur.pts.push(pt);
  };
  push(from);
  for (let i = from.i + 1; i <= to.i; i++) push(tl.pts[i]);
  if (to.f > 0) push(to);
  return out;
}

/**
 * Repasando el día (Replay.tsx): la raya hasta ese momento como siempre y lo que falta, tenue; los mobs, las muertes y
 * las peleas que ya pasaron (lo recién pasado, con un destello) y dónde estabas, hacia dónde ibas (de fantasma, pálido).
 * En el modo recorte del GIF, además, lo de antes del tramo apagado y lo de después, nada (el GIF acaba ahí).
 */
function drawReplay(ctx: CanvasRenderingContext2D, m: Moment, ox: number, oy: number, s: number, w: number, h: number) {
  const { tl, p } = m;
  const here = tl.posAt(p);
  if (!here) return;
  const X = (x: number) => ox + x * s;
  const Y = (y: number) => oy + y * s;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const n = tl.pts.length;
  const first: ReplayPos = { ...tl.pts[0], i: 0, f: 0 };
  const last: ReplayPos = { ...tl.pts[n - 1], i: n - 1, f: 0 };
  const cut = m.a !== undefined;
  const A = (cut && tl.posAt(m.a!)) || first;
  const Z = (m.b !== undefined && tl.posAt(m.b)) || last;
  const stroke = (list: Run[], style: 'before' | 'past' | 'future') => {
    for (const pass of [0, 1]) {
      for (const l of list) {
        if (l.pts.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(X(l.pts[0].x), Y(l.pts[0].y));
        for (let i = 1; i < l.pts.length; i++) ctx.lineTo(X(l.pts[i].x), Y(l.pts[i].y));
        ctx.setLineDash(LINE[l.mode].dash);
        if (style === 'future') {
          ctx.strokeStyle = pass ? 'rgba(244, 239, 226, 0.55)' : 'rgba(28, 16, 6, 0.35)';
          ctx.lineWidth = pass ? 1.5 : 3.5;
        } else {
          ctx.strokeStyle = pass ? LINE[l.mode].color : 'rgba(28, 16, 6, 0.85)';
          ctx.lineWidth = pass ? 2.5 : 5.5;
        }
        ctx.globalAlpha = style === 'before' ? OLD : 1;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };
  if (cut) stroke(runs(tl, first, A), 'before');
  stroke(runs(tl, here, Z), 'future');
  stroke(runs(tl, A, here), 'past');
  ctx.setLineDash([]);

  // Lo que ya pasó; lo recién pasado (en segundos de repaso o de GIF), con un destello. Lo de antes del tramo, apagado.
  const tNow = tl.clockOf(p);
  const tA = cut ? tl.clockOf(m.a!) : -Infinity;
  const age = (t: number) => (p - tl.playedOf(t)) / m.speed;
  const ring = (x: number, y: number, r: number, color: string, width: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (const k of tl.kills) {
    if (k.t > tNow) break;
    const x = X(k.x);
    const y = Y(k.y);
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
    const old = k.t < tA;
    const a = old ? 9 : age(k.t);
    ctx.globalAlpha = old ? OLD : 1;
    if (a < 0.6) ring(x, y, 4 + (a / 0.6) * 14, `rgba(255, 93, 77, ${0.75 * (1 - a / 0.6)})`, 2);
    ctx.beginPath();
    ctx.arc(x, y, KILL.r + (a < 0.3 ? 2.5 * (1 - a / 0.3) : 0), 0, Math.PI * 2);
    ctx.fillStyle = KILL.color;
    ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
  }
  for (const g of tl.graves) {
    if (g.t > tNow) break;
    const old = g.t < tA;
    const a = old ? 9 : age(g.t);
    ctx.globalAlpha = old ? OLD : 1;
    if (a < 1.4) ring(X(g.x), Y(g.y), 8 + (a / 1.4) * 40, `rgba(255, 74, 58, ${0.9 * (1 - a / 1.4)})`, 3);
    skull(ctx, X(g.x), Y(g.y));
  }
  for (const f of tl.fights) {
    if (f.t > tNow) continue;
    ctx.globalAlpha = f.t < tA ? OLD : 1;
    skull(ctx, X(f.x), Y(f.y), PVP_COLOR[f.result]);
  }
  ctx.globalAlpha = 1;

  // Dónde empezaste (o dónde empieza el tramo) y dónde estás: un punto claro (pálido de fantasma) con un halo y una
  // flecha hacia donde vas.
  ctx.beginPath();
  ctx.arc(X(A.x), Y(A.y), 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
  ctx.stroke();
  const ghost = here.mode === 'f';
  const color = ghost ? '#e4ebf7' : '#fff6d6';
  const x = X(here.x);
  const y = Y(here.y);
  const pulse = (Math.sin(m.now / 260) + 1) / 2;
  ctx.beginPath();
  ctx.arc(x, y, 11 + (m.pulse ? pulse * 5 : 2), 0, Math.PI * 2);
  ctx.fillStyle = ghost ? 'rgba(228, 235, 247, 0.18)' : 'rgba(255, 207, 74, 0.28)';
  ctx.fill();
  const ahead = tl.posAt(p + 20);
  if (ahead && Math.hypot(ahead.x - here.x, ahead.y - here.y) * s > 2) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(ahead.y - here.y, ahead.x - here.x));
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(8.5, -5);
    ctx.lineTo(8.5, 5);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(x, y, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = ghost ? 0.85 : 1;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
  ctx.stroke();

  // Encima de todo: las misiones, lo recogido y las profesiones de hace un momento.
  drawToasts(ctx, tl, p, m.speed, X, Y, w, h, m.t, m.locale, m.a ?? -Infinity);
}

// Retail: cuándo aparece cada mapa encima del de Azeroth, según lo grande que se ve su arte (px del lienzo por px de su
// arte): los continentes enseguida, las zonas al acercarse y las ciudades al final, como en OpenMap.
const RETAIL_IN: Record<RetailMap['kind'], [number, number]> = { c: [0.2, 0.45], z: [0.3, 0.6], city: [0.45, 0.9] };
const RETAIL_MAX_LEVEL = 8;

/** Retail: los continentes, las zonas y las ciudades encima del mapa de Azeroth, cada uno en su sitio y fundiéndose. */
function drawRetailMaps(ctx: CanvasRenderingContext2D, map: OpenMapInfo, ox: number, oy: number, s: number, w: number, h: number, dpr: number) {
  for (const m of map.maps ?? []) {
    const [x, y, rw, rh] = m.rect;
    const X = ox + x * s;
    const Y = oy + y * s;
    const dw = rw * s;
    const dh = rh * s;
    if (X > w || Y > h || X + dw < 0 || Y + dh < 0) continue;
    const k = (dw * dpr) / m.art[0];
    const [a, b] = RETAIL_IN[m.kind];
    const t = clamp((k - a) / (b - a), 0, 1);
    const alpha = t * t * (3 - 2 * t);
    if (alpha < 0.02) continue;
    // (el nivel en que su arte se ve a su tamaño o algo más: 0 = entero, 1 = a la mitad...)
    const want = clamp(Math.floor(Math.log2(1 / k)), m.minLevel, RETAIL_MAX_LEVEL);
    const got = tileAnyLevel((lv) => mapUrl(map, lv, m.id), want, RETAIL_MAX_LEVEL);
    if (!got) continue;
    ctx.globalAlpha = alpha;
    ctx.drawImage(got[0], X, Y, dw, dh);
  }
  ctx.globalAlpha = 1;
}

/** Lo que se dibuja del día (además del mapa). */
interface Scene {
  map: OpenMapInfo;
  lines: TrailLine[];
  kills: Kill[];
  graves: HuellasGrave[];
  fights: PlacedFight[];
  /** La línea que se resalta (el ratón encima), o -1. */
  hoverLine: number;
  /** Dónde está el personaje ahora, o null. */
  here: { x: number; y: number } | null;
}

/**
 * El mapa en un lienzo de w × h (px CSS, dpr px del lienzo por cada uno) con la vista v: el mapa de Azeroth, las
 * zonas, de cerca el minimapa y las capitales; encima, el día entero o, repasando, el momento m. off: lienzo de
 * trabajo para el minimapa (uno por lienzo).
 */
function paintMap(ctx: CanvasRenderingContext2D, off: HTMLCanvasElement, sc: Scene, v: View, w: number, h: number, dpr: number, m: Moment | null) {
  const { map, lines: ls } = sc;
  const { cx, cy, s } = v;
  const ox = w / 2 - cx * s;
  const oy = h / 2 - cy * s;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // El mapa de Azeroth de fondo (el mar y lo que no es de ninguna zona).
  if (map.world) {
    const { cols, rows, tile: side } = map.world;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, map.world.width * s, map.world.height * s);
    ctx.clip();
    for (let n = 0; n < cols * rows; n++) {
      const x = ox + (n % cols) * side * s;
      const y = oy + Math.floor(n / cols) * side * s;
      const d = side * s;
      if (x > w || y > h || x + d < 0 || y + d < 0) continue;
      const img = tile(worldUrl(map, n + 1), true);
      if (img) ctx.drawImage(img, x, y, d + 0.5, d + 0.5);
    }
    ctx.restore();
  }

  // Retail: los continentes, las zonas y las ciudades, armados con los archivos del juego (no hay teselas de OpenMap).
  if (map.maps?.length) drawRetailMaps(ctx, map, ox, oy, s, w, h, dpr);

  // Las zonas: el nivel de cada tesela según lo grande que se ve (0 = 512 px; de lejos, uno pequeño).
  const unit = map.step / map.px;
  const d = unit * s;
  const want = clamp(Math.floor(Math.log2(map.size / (d * dpr))), 0, 7);
  const inset = (map.size - map.step) / 2;
  for (const [i, j] of map.tiles) {
    const x = ox + i * d;
    const y = oy + j * d;
    if (x > w || y > h || x + d < 0 || y + d < 0) continue;
    // (mientras llega, la que ya hubiera de otro nivel: la de BASE siempre está, en cuanto carga)
    const got = tileAnyLevel((k) => zoneUrl(map, k, i, j), want, 7, BASE);
    if (!got) continue;
    const f = 2 ** got[1];
    ctx.drawImage(got[0], inset / f, inset / f, map.step / f, map.step / f, x, y, d + 0.5, d + 0.5);
  }

  // De cerca: el minimapa del juego y las capitales.
  drawGameLayers(ctx, off, map, { ox, oy, s, w, h, dpr });

  // Repasando el día: solo lo que había pasado hasta ese momento.
  if (m) {
    drawReplay(ctx, m, ox, oy, s, w, h);
    return;
  }

  // Las rayas: primero un filo oscuro y encima el color de cada forma de ir.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const path = (l: TrailLine) => {
    ctx.beginPath();
    ctx.moveTo(ox + l.pts[0] * s, oy + l.pts[1] * s);
    for (let i = 2; i < l.pts.length; i += 2) ctx.lineTo(ox + l.pts[i] * s, oy + l.pts[i + 1] * s);
  };
  for (const pass of [0, 1]) {
    ls.forEach((l, k) => {
      if (l.pts.length < 4) return;
      path(l);
      ctx.setLineDash(LINE[l.mode].dash);
      ctx.strokeStyle = pass ? LINE[l.mode].color : 'rgba(28, 16, 6, 0.85)';
      ctx.lineWidth = (pass ? 2.5 : 5.5) + (k === sc.hoverLine ? 1.5 : 0);
      ctx.stroke();
    });
  }
  ctx.setLineDash([]);
  // Los mobs que mataste y dónde moriste.
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
  ctx.fillStyle = KILL.color;
  for (const k of sc.kills) {
    const x = ox + k.x * s;
    const y = oy + k.y * s;
    if (x < -5 || y < -5 || x > w + 5 || y > h + 5) continue;
    ctx.beginPath();
    ctx.arc(x, y, KILL.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  for (const g of sc.graves) skull(ctx, ox + g.x * s, oy + g.y * s);
  for (const p of sc.fights) skull(ctx, ox + p.x * s, oy + p.y * s, PVP_COLOR[p.result]);
  // Dónde empezaste (punto pequeño) y dónde acabaste (punto grande).
  const first = ls[0];
  const last = ls[ls.length - 1];
  const dot = (x: number, y: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(ox + x * s, oy + y * s, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
    ctx.stroke();
  };
  if (first) dot(first.pts[0], first.pts[1], 4, '#ffffff');
  if (last) {
    const n = last.pts.length;
    dot(last.pts[n - 2], last.pts[n - 1], 6, LINE.s.color);
  }
  // Dónde está el personaje ahora: un punto azul con su halo, encima de todo.
  if (sc.here) {
    const x = ox + sc.here.x * s;
    const y = oy + sc.here.y * s;
    ctx.beginPath();
    ctx.arc(x, y, HERE.halo, 0, Math.PI * 2);
    ctx.fillStyle = HERE.haloColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, HERE.r, 0, Math.PI * 2);
    ctx.fillStyle = HERE.color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}

/** Lo que ocupa el tramo del GIF en el mundo: su raya, sus mobs, sus muertes y sus peleas. */
function rangeBounds(cut: GifCut) {
  const tl = cut.player.tl;
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number) => {
    b.x0 = Math.min(b.x0, x);
    b.y0 = Math.min(b.y0, y);
    b.x1 = Math.max(b.x1, x);
    b.y1 = Math.max(b.y1, y);
  };
  const A = tl.posAt(cut.a);
  const Z = tl.posAt(cut.b);
  if (A && Z) {
    add(A.x, A.y);
    add(Z.x, Z.y);
    for (let i = A.i + 1; i <= Z.i; i++) add(tl.pts[i].x, tl.pts[i].y);
  }
  const ta = tl.clockOf(cut.a);
  const tb = tl.clockOf(cut.b);
  for (const k of tl.kills) if (k.t >= ta && k.t <= tb) add(k.x, k.y);
  for (const g of tl.graves) if (g.t >= ta && g.t <= tb) add(g.x, g.y);
  for (const f of tl.fights) if (f.t >= ta && f.t <= tb) add(f.x, f.y);
  if (!Number.isFinite(b.x0)) return { x0: 0, y0: 0, x1: FOREVER_WORLD[0], y1: FOREVER_WORLD[1] };
  return b;
}

export default function TrailMap({ trail, date, kills, killNames, deaths, pvp, marks, title, note, onClose, day, player, cut, who, here }: Props) {
  const t = useT();
  const lang = useLang();
  useCut(cut);
  const [info, setInfo] = useState<OpenMapInfo | null | undefined>(undefined);
  const [hover, setHover] = useState<Hover | null>(null);
  const [big, setBig] = useState(false);
  const [, setFrameTick] = useState(0); // (el recuadro del GIF se mueve al cambiar el tamaño: sus avisos, con él)
  // En grande, el repaso del día (si tiene raya) y su modo recorte para el GIF: uno nuevo cada vez que se abre.
  const bigPlayer = useMemo(() => {
    const tl = big && day ? buildTimeline(day) : null;
    return tl ? new Player(tl) : null;
  }, [big, day]);
  useEffect(() => {
    // (los iconos de lo recogido, para lo que sale encima del mapa: así ya están al repasar o al hacer el GIF)
    if (bigPlayer) wantItemIcons(bigPlayer.tl);
    return () => bigPlayer?.dispose();
  }, [bigPlayer]);
  const bigCut = useMemo(() => (bigPlayer ? new GifCut(bigPlayer) : null), [bigPlayer]);
  useEffect(() => () => bigCut?.dispose(), [bigCut]);
  const animating = useRef(false); // la vista va de un sitio a otro sola (animateTo): la cámara del repaso espera
  const followS = useRef(0); // lo cerca que se ve al seguir al personaje, si el jugador lo cambió con la rueda o los botones
  const tipRef = useRef<HTMLDivElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ cx: FOREVER_WORLD[0] / 2, cy: FOREVER_WORLD[1] / 2, s: 0.3 });
  const size = useRef({ w: 0, h: 0 });
  const touched = useRef(false); // el jugador movió la vista: ya no se encuadra sola
  const raf = useRef(0);
  const anim = useRef(0);
  const off = useRef<HTMLCanvasElement | null>(null); // lienzo de trabajo para el minimapa y las capitales
  const [deep, setDeep] = useState(false); // muy cerca (para el aviso de /reload)
  const deepNow = useRef(false);

  const lines = useMemo(() => decodeTrail(trail), [trail]);
  const killList = useMemo(() => decodeKills(kills, killNames), [kills, killNames]);
  const graves = useMemo(() => deaths ?? [], [deaths]);
  const fights = useMemo(() => (pvp ?? []).filter((p): p is PlacedFight => p.x !== null && p.y !== null), [pvp]);
  // Lo que se encuadra: las rayas, los mobs y las muertes.
  const bounds = useMemo(() => {
    const pts = [...killList, ...graves, ...fights].flatMap((p) => [p.x, p.y]);
    return trailBounds(pts.length ? [...lines, { mode: 's' as TrailMode, pts }] : lines);
  }, [lines, killList, graves, fights]);
  const modes = useMemo(() => [...new Set(lines.map((l) => l.mode))], [lines]);
  const markKinds = useMemo(
    () =>
      [
        ...(killList.length ? ['kill'] : []),
        ...(graves.length ? ['death'] : []),
        ...(fights.some((f) => f.result !== 'L') ? ['pvpW'] : []),
        ...(fights.some((f) => f.result === 'L') ? ['pvpL'] : []),
      ] as MarkKind[],
    [killList, graves, fights],
  );
  const legend = modes.length + markKinds.length > 1;

  // Se vuelve a pedir con cada día nuevo y cada vez que llegan datos del juego (day cambia): tras un /reload puede
  // haber mapa aunque la raya sea la misma (en Retail, el addon 1.0.10 guarda entonces el arte de sus mapas).
  useEffect(() => {
    let live = true;
    // (Una app abierta desde antes de este cambio no tiene openMapInfo hasta que se reinicia.)
    Promise.resolve(window.arky.openMapInfo?.() ?? null)
      .then((i) => live && setInfo((old) => (old && i && JSON.stringify(old) === JSON.stringify(i) ? old : i)))
      .catch(() => live && setInfo(null));
    return () => {
      live = false;
    };
  }, [trail, day]);

  // Lo que se dibuja y cómo, en refs: la vista cambia muchas veces por segundo y no pasa por React.
  const locale = lang === 'es' ? 'es-ES' : 'en-US';
  const state = useRef({ info, lines, bounds, marks, t, locale, hoverLine: -1, killList, graves, fights, legend, player, cut, here });
  state.current = { info, lines, bounds, marks, t, locale, hoverLine: hover?.line ?? -1, killList, graves, fights, legend, player, cut, here };

  // El GIF: qué día (arriba en el GIF, con el título si lo hay) y el nombre del archivo (el del personaje, si no
  // hay título).
  useEffect(() => {
    if (!bigCut) return;
    const [y, m, d] = date.split('-').map(Number);
    const when = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d));
    bigCut.meta = { when, file: who || 'Arky', date };
    bigCut.locale = locale;
  }, [bigCut, who, date, locale]);

  const minScale = () => {
    const [ww, wh] = worldOf(state.current.info);
    return Math.min(size.current.w / ww, size.current.h / wh) * 0.9;
  };
  const maxScale = () => (state.current.info && canDeepZoom(state.current.info) ? DEEP_MAX_SCALE : FLAT_MAX_SCALE);

  function fitView(): View {
    const { w, h } = size.current;
    const { bounds: b } = state.current;
    const [ww, wh] = worldOf(state.current.info);
    const whole = Math.min(w / ww, h / wh);
    if (!b) return { cx: ww / 2, cy: wh / 2, s: whole };
    // (la leyenda, lo que mida: en el panel estrecho puede ocupar dos líneas)
    const top = PAD.top + (state.current.legend ? (legendRef.current?.offsetHeight ?? PAD.legend - 8) + 8 : 0);
    const bw = w - PAD.left - PAD.right;
    const bh = h - top - PAD.bottom;
    const s = clamp(Math.min(bw / Math.max(b.x1 - b.x0, 0.01), bh / Math.max(b.y1 - b.y0, 0.01)), whole, FIT_MAX);
    // El centro del hueco libre (no el del lienzo) va al centro del recorrido.
    return { cx: (b.x0 + b.x1) / 2 - (PAD.left + bw / 2 - w / 2) / s, cy: (b.y0 + b.y1) / 2 - (top + bh / 2 - h / 2) / s, s };
  }

  /** El modo recorte del GIF, si está puesto. */
  const cutOn = () => (state.current.cut?.on ? state.current.cut : null);
  const frameRect = () => cutFrameRect(size.current.w, size.current.h);

  /** Con la cámara fija del GIF: el tramo entero en el recuadro (sin tapar lo de arriba ni la franja de abajo). */
  function fitRange(): View {
    const c = state.current.cut;
    const { w, h } = size.current;
    if (!c) return view.current;
    const b = rangeBounds(c);
    const fr = frameRect();
    const k = fr.w / c.width;
    const pad = 28 * k;
    const top = 40 * k;
    const bw = Math.max(10, fr.w - pad * 2);
    const bh = Math.max(10, fr.h - top - 58 * k);
    const s = clamp(Math.min(bw / Math.max(b.x1 - b.x0, 0.01), bh / Math.max(b.y1 - b.y0, 0.01)), minScale(), 18);
    return { cx: (b.x0 + b.x1) / 2 - (fr.x + pad + bw / 2 - w / 2) / s, cy: (b.y0 + b.y1) / 2 - (fr.y + top + bh / 2 - h / 2) / s, s };
  }

  /** La vista con (x, y) en el centro: del mapa o, en el modo recorte, del recuadro del GIF. */
  function camFor(x: number, y: number, s: number) {
    if (!cutOn()) return { cx: x, cy: y };
    const fr = frameRect();
    const { w, h } = size.current;
    return { cx: x - (fr.x + fr.w / 2 - w / 2) / s, cy: y - (fr.y + fr.h / 2 - h / 2) / s };
  }

  /** Lo cerca que se ve al seguir al personaje. */
  const followScale = () => {
    const fit = fitView().s;
    return followS.current || clamp(fit * 2.4, fit, 18);
  };

  function settle(v: View): View {
    const s = clamp(v.s, minScale(), maxScale());
    const [ww, wh] = worldOf(state.current.info);
    return { cx: clamp(v.cx, 0, ww), cy: clamp(v.cy, 0, wh), s };
  }

  function redraw() {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      draw();
    });
  }

  const sceneOf = (): Scene | null => {
    const st = state.current;
    return st.info
      ? { map: st.info, lines: st.lines, kills: st.killList, graves: st.graves, fights: st.fights, hoverLine: st.hoverLine, here: st.here ?? null }
      : null;
  };

  function draw() {
    const c = canvas.current;
    const sc = sceneOf();
    if (!c || !sc) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const { w, h } = size.current;
    off.current ??= document.createElement('canvas');
    // Repasando el día (o eligiendo el trozo del GIF): solo lo que había pasado hasta ese momento.
    const rp = state.current.player;
    const gif = cutOn();
    const moment: Moment | null =
      rp && (rp.live || gif)
        ? {
            tl: rp.tl,
            p: rp.p,
            now: performance.now(),
            speed: gif ? gif.speed : rp.speed,
            pulse: rp.playing || Boolean(gif?.previewing),
            ...(gif ? { a: gif.a, b: gif.b } : {}),
            t: state.current.t,
            locale: state.current.locale,
          }
        : null;
    paintMap(ctx, off.current, sc, view.current, w, h, dpr, moment);
    const isDeep = view.current.s > 24;
    if (isDeep !== deepNow.current) {
      deepNow.current = isDeep;
      setDeep(isDeep);
    }
    if (gif) drawCutFrame(ctx, gif, frameRect(), w, h, state.current.t);
  }

  /** Lleva la vista a target (o a lo que diga target() en cada momento: si el mapa cambia de tamaño, lo sigue). */
  function animateTo(target: View | (() => View), ms = 260) {
    cancelAnimationFrame(anim.current);
    const from = { ...view.current };
    const goal = () => settle(typeof target === 'function' ? target() : target);
    const start = performance.now();
    animating.current = true;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      if (k >= 1) animating.current = false;
      const e = 1 - (1 - k) ** 3;
      const to = goal();
      // La escala, en logaritmo: así el acercamiento se ve parejo.
      view.current = {
        cx: from.cx + (to.cx - from.cx) * e,
        cy: from.cy + (to.cy - from.cy) * e,
        s: Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e),
      };
      draw();
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }

  /** Acerca (f > 1) o aleja sin mover el punto de la pantalla (px, py). */
  function zoomAt(f: number, px: number, py: number, smooth = false) {
    const { w, h } = size.current;
    const v = view.current;
    const wx = v.cx + (px - w / 2) / v.s;
    const wy = v.cy + (py - h / 2) / v.s;
    const s = clamp(v.s * f, minScale(), maxScale());
    const next = settle({ cx: wx - (px - w / 2) / s, cy: wy - (py - h / 2) / s, s });
    touched.current = true;
    // (siguiendo al personaje en el repaso, ese acercamiento es el que se queda; en el GIF con la cámara fija, ese es
    // su encuadre)
    const rp = state.current.player;
    const gif = cutOn();
    if (gif?.cam === 'fix') gif.touchFrame();
    else if (gif || (rp?.live && rp.follow)) followS.current = s;
    if (smooth) animateTo(next);
    else {
      view.current = next;
      redraw();
    }
  }

  /** Qué hay bajo (px, py): el punto de fin, el de inicio o la línea más cercana. */
  function hitTest(px: number, py: number): Hover | null {
    const { lines: ls, marks: mk, t: tr } = state.current;
    const { w, h } = size.current;
    const { cx, cy, s } = view.current;
    const ox = w / 2 - cx * s;
    const oy = h / 2 - cy * s;
    const first = ls[0];
    const last = ls[ls.length - 1];
    // Repasando el día, solo lo que ya había pasado (y sin el punto de fin).
    const rp = state.current.player;
    const tNow = rp && (rp.live || cutOn()) ? rp.tl.clockOf(rp.p) : Infinity;
    const me = state.current.here;
    if (me && tNow === Infinity) {
      const x = ox + me.x * s;
      const y = oy + me.y * s;
      if (Math.hypot(px - x, py - y) <= HIT_DOT + 3) return { ...me.tip, x, y };
    }
    if (last && mk?.end && tNow === Infinity) {
      const n = last.pts.length;
      const x = ox + last.pts[n - 2] * s;
      const y = oy + last.pts[n - 1] * s;
      if (Math.hypot(px - x, py - y) <= HIT_DOT) return { ...mk.end, x, y };
    }
    if (first && mk?.start) {
      const x = ox + first.pts[0] * s;
      const y = oy + first.pts[1] * s;
      if (Math.hypot(px - x, py - y) <= HIT_DOT) return { ...mk.start, x, y };
    }
    const past = <P extends { t: number }>(list: P[]) => (tNow === Infinity ? list : list.filter((p) => p.t <= tNow));
    const gs = past(state.current.graves);
    const kl = past(state.current.killList);
    const fs = past(state.current.fights);
    const fight = fs.filter((p) => Math.hypot(px - (ox + p.x * s), py - (oy + p.y * s)) <= HIT_DOT);
    if (fight.length) return { ...pvpTip(tr, fight), x: ox + fight[0].x * s, y: oy + fight[0].y * s };
    for (const g of gs) {
      const x = ox + g.x * s;
      const y = oy + g.y * s;
      if (Math.hypot(px - x, py - y) <= HIT_DOT) return { ...graveTip(tr, g, state.current.locale), x, y };
    }
    const near = kl.filter((k) => Math.hypot(px - (ox + k.x * s), py - (oy + k.y * s)) <= HIT_DOT - 2);
    if (near.length) return { ...killTip(tr, near), x: ox + near[0].x * s, y: oy + near[0].y * s };
    let best = HIT_LINE;
    let hit = -1;
    ls.forEach((l, k) => {
      for (let i = 2; i < l.pts.length; i += 2) {
        const d = segDist(ox + l.pts[i - 2] * s, oy + l.pts[i - 1] * s, ox + l.pts[i] * s, oy + l.pts[i + 1] * s, px, py);
        if (d < best) {
          best = d;
          hit = k;
        }
      }
    });
    return hit < 0 ? null : { title: tr(LINE[ls[hit].mode].tip), x: px, y: py, line: hit };
  }

  // El tooltip, junto a lo que señala (encima; debajo si arriba no cabe) y sin salirse del mapa.
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !hover) return;
    const tw = el.offsetWidth;
    const th = el.offsetHeight;
    const lift = hover.line === undefined ? HIT_DOT : 6;
    const left = clamp(hover.x - tw / 2, 6, size.current.w - tw - 6);
    let top = hover.y - th - lift - 4;
    const below = top < 6;
    if (below) top = hover.y + lift + 4;
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    el.style.setProperty('--ax', Math.round(clamp(hover.x - left, 10, tw - 10)) + 'px');
    el.classList.toggle('below', below);
  }, [hover]);

  // Al resaltar otra línea, se vuelve a dibujar.
  useEffect(() => {
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover?.line]);

  // El personaje se ha movido (llegan datos nuevos): su marca, en su sitio nuevo.
  useEffect(() => {
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here?.x, here?.y]);

  // Tamaño del lienzo (y encuadre mientras el jugador no haya movido la vista).
  useEffect(() => {
    const el = wrap.current;
    const c = canvas.current;
    if (!el || !c || !info) return;
    const resize = () => {
      const r = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      size.current = { w: r.width, h: r.height };
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
      const gif = cutOn();
      if (gif) {
        // (el recuadro del GIF cambia con el mapa: con la cámara fija sin tocar, el tramo sigue encuadrado)
        if (gif.cam === 'fix' && !gif.framed && !animating.current) view.current = settle(fitRange());
        else view.current = settle(view.current);
        setFrameTick((n) => n + 1);
      } else view.current = touched.current ? settle(view.current) : fitView();
      draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    onLoaded.add(redraw);
    for (const [i, j] of info.tiles) tile(zoneUrl(info, BASE, i, j), true);
    if (info.world) for (let n = 1; n <= info.world.cols * info.world.rows; n++) tile(worldUrl(info, n), true);
    prefetchGameLayers(info);
    return () => {
      ro.disconnect();
      onLoaded.delete(redraw);
      cancelAnimationFrame(raf.current);
      cancelAnimationFrame(anim.current);
      raf.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);

  // Otro día: se encuadra su recorrido.
  useEffect(() => {
    if (!size.current.w) return;
    touched.current = false;
    view.current = fitView();
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, lines]);

  // Rueda (sin pasiva, para que no desplace el panel) y arrastre.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !info) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const k = e.deltaMode === 1 ? 0.06 : 0.0016;
      setHover(null);
      zoomAt(Math.exp(-e.deltaY * k), e.clientX - r.left, e.clientY - r.top);
    };
    let drag: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      cancelAnimationFrame(anim.current);
      animating.current = false;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      c.setPointerCapture(e.pointerId);
      c.classList.add('drag');
      setHover(null);
    };
    const move = (e: PointerEvent) => {
      if (!drag) {
        // Sin arrastrar: qué hay debajo (un punto se queda quieto; en una línea, el tooltip sigue al ratón).
        const r = c.getBoundingClientRect();
        const hit = hitTest(e.clientX - r.left, e.clientY - r.top);
        setHover((old) => (!hit || !old || hit.line !== undefined || hit.title !== old.title ? hit : old));
        return;
      }
      if (e.pointerId !== drag.id) return;
      // Mover el mapa a mano en el repaso deja de seguir al personaje (con «Seguir» vuelve); en el GIF con la cámara
      // fija, ese es su encuadre.
      const rp = state.current.player;
      const gif = cutOn();
      if (gif) gif.touchFrame();
      else if (rp?.live && rp.follow && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 2) rp.setFollow(false);
      const v = view.current;
      view.current = settle({ cx: v.cx - (e.clientX - drag.x) / v.s, cy: v.cy - (e.clientY - drag.y) / v.s, s: v.s });
      drag.x = e.clientX;
      drag.y = e.clientY;
      touched.current = true;
      redraw();
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      c.classList.remove('drag');
    };
    const dbl = (e: MouseEvent) => {
      const r = c.getBoundingClientRect();
      setHover(null);
      zoomAt(2, e.clientX - r.left, e.clientY - r.top, true);
    };
    const leave = () => setHover(null);
    c.addEventListener('wheel', wheel, { passive: false });
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('dblclick', dbl);
    c.addEventListener('pointerleave', leave);
    return () => {
      c.removeEventListener('pointerleave', leave);
      c.removeEventListener('wheel', wheel);
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      c.removeEventListener('dblclick', dbl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);

  // El repaso: con cada momento se vuelve a dibujar y, si sigue al personaje, la cámara va detrás de él (suave). Al
  // empezar o saltar, va hasta él más de cerca; al acabar, se vuelve a ver el día entero. En el modo recorte del GIF,
  // la cámara la dice el GIF: fija, o detrás del personaje en el centro del recuadro (y de golpe cuando «Ver» vuelve
  // a empezar, como en el GIF).
  useEffect(() => {
    if (!player || !info) return;
    let frame = 0;
    let last = 0;
    let cue = player.cue;
    let wasLive = player.live;
    let jump = cut?.cut ?? 0;
    const follows = () => (cut?.on ? cut.cam === 'follow' : player.live && player.follow);
    const step = (now: number) => {
      frame = 0;
      let again = player.playing;
      if (follows() && !animating.current) {
        const here = player.tl.posAt(player.p);
        if (here) {
          const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
          const k = 1 - Math.exp(-dt * 3.2);
          const v = view.current;
          const to = camFor(here.x, here.y, v.s);
          view.current = settle({ cx: v.cx + (to.cx - v.cx) * k, cy: v.cy + (to.cy - v.cy) * k, s: v.s });
          if (Math.abs(to.cx - view.current.cx) + Math.abs(to.cy - view.current.cy) > 0.05) again = true;
        }
      }
      last = again ? now : 0;
      draw();
      if (again) frame = requestAnimationFrame(step);
    };
    const onChange = () => {
      if (cut && cut.cut !== jump) {
        jump = cut.cut;
        const here = player.tl.posAt(player.p);
        if (here && cut.on && cut.cam === 'follow') {
          cancelAnimationFrame(anim.current);
          animating.current = false;
          view.current = settle({ ...camFor(here.x, here.y, view.current.s), s: view.current.s });
        }
      }
      if (player.cue !== cue) {
        cue = player.cue;
        const here = player.tl.posAt(player.p);
        if (here && player.follow && player.live && !cut?.on) {
          touched.current = true;
          animateTo({ cx: here.x, cy: here.y, s: Math.max(view.current.s, followScale()) }, 650);
        }
      }
      if (wasLive && !player.live && player.p >= player.tl.total && !cut?.on) {
        touched.current = false;
        animateTo(fitView(), 650);
      }
      wasLive = player.live;
      if (!frame) frame = requestAnimationFrame(step);
    };
    const off = player.subscribe(onChange);
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, cut, info]);

  // El modo recorte del GIF: al entrar se guarda la vista (al salir se vuelve a ella) y, cada vez que cambia el tramo
  // o la cámara, la cámara vuelve a encuadrar el tramo (fija, si el jugador no lo encuadró a mano) o va al personaje.
  useEffect(() => {
    if (!cut || !info) return;
    let on = cut.on;
    let aim = cut.aim;
    let saved: { v: View; touched: boolean } | null = null;
    const off = cut.subscribe(() => {
      if (cut.on !== on) {
        on = cut.on;
        if (on) saved = { v: { ...view.current }, touched: touched.current };
        else if (saved) {
          touched.current = saved.touched;
          animateTo(saved.v, 450);
          saved = null;
        }
      }
      if (cut.aim !== aim) {
        aim = cut.aim;
        if (cut.on && cut.cam === 'fix' && !cut.framed) {
          touched.current = true;
          animateTo(fitRange, 550);
        } else if (cut.on && cut.cam === 'follow') {
          const here = cut.player.tl.posAt(cut.player.p);
          const s = Math.max(view.current.s, followScale());
          if (here) animateTo(() => ({ ...camFor(here.x, here.y, s), s }), 650);
        }
      }
      redraw();
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cut, info]);

  // El GIF, fotograma a fotograma: el mapa tal como se ve en el recuadro, al tamaño del GIF y con lo que lleva encima.
  useEffect(() => {
    if (!cut || !info) return;
    const renderer: GifRenderer = {
      begin(W, H) {
        const { w, h } = size.current;
        const fr = frameRect();
        const v = view.current;
        const s = (v.s * W) / fr.w;
        const fixed: View = { cx: v.cx + (fr.x + fr.w / 2 - w / 2) / v.s, cy: v.cy + (fr.y + fr.h / 2 - h / 2) / v.s, s };
        const out = document.createElement('canvas');
        out.width = W;
        out.height = H;
        const g = out.getContext('2d', { willReadFrequently: true });
        const sc = sceneOf();
        if (!g || !sc) throw new Error('canvas');
        const work = document.createElement('canvas');
        const tl = cut.player.tl;
        const paint = async (p: number, ms: number, vg: View) => {
          const m: Moment = { tl, p, now: ms, speed: cut.speed, pulse: true, a: cut.a, b: cut.b, t: state.current.t, locale: state.current.locale };
          const once = () => {
            paintMap(g, work, { ...sc, hoverLine: -1 }, vg, W, H, 1, m);
            drawGifOverlay(g, cut, p, W, H, state.current.t);
          };
          once();
          // (lo que aún no ha llegado del mapa, se espera y se vuelve a pintar)
          if (tilesPending()) {
            await tilesSettled();
            once();
          }
          return g.getImageData(0, 0, W, H);
        };
        // Siguiendo al personaje, la cámara va detrás de él como en la pantalla, al paso del GIF.
        let cam: { x: number; y: number } | null = null;
        let lastMs = 0;
        return {
          sample() {
            if (cut.cam === 'fix') return paint(cut.b, 0, fixed);
            const b = rangeBounds(cut);
            const fit = Math.min((W * 0.9) / Math.max(b.x1 - b.x0, 0.01), (H * 0.9) / Math.max(b.y1 - b.y0, 0.01));
            return paint(cut.b, 0, { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, s: Math.min(fit, s) });
          },
          frame(p, ms) {
            if (cut.cam === 'fix') return paint(p, ms, fixed);
            const here = tl.posAt(p);
            if (here && !cam) cam = { x: here.x, y: here.y };
            else if (here && cam) {
              const k = 1 - Math.exp(-((ms - lastMs) / 1000) * 3.2);
              cam = { x: cam.x + (here.x - cam.x) * k, y: cam.y + (here.y - cam.y) * k };
            }
            lastMs = ms;
            return paint(p, ms, cam ? { cx: cam.x, cy: cam.y, s } : fixed);
          },
        };
      },
    };
    cut.renderer = renderer;
    return () => {
      if (cut.renderer === renderer) cut.renderer = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cut, info]);

  // En grande: Esc lo cierra (y no oculta Arky); en el modo recorte del GIF, va hacia atrás en él.
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      // (escribiendo el título del GIF, Esc solo deja de escribir)
      const el = e.target as HTMLElement | null;
      if (cut?.on && el?.tagName === 'INPUT' && el.closest('.rp-gif')) el.blur();
      else if (cut?.on) cut.escape();
      else onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose, cut]);

  if (info === undefined) return <div className="h-map h-map-msg">{t('huellas.map.loading')}</div>;
  if (info === null) {
    return (
      <div className="h-map h-map-msg">
        <Icon name="map" />
        <p>{t('huellas.map.noOpenMap')}</p>
        <a href={OPENMAP_URL} target="_blank" rel="noreferrer" className="btn-secondary btn-small">
          {t('huellas.map.getOpenMap')}
        </a>
      </div>
    );
  }

  const center = () => ({ x: size.current.w / 2, y: size.current.h / 2 });
  const fitTip = cut?.on ? t('huellas.replay.gif.refit') : t('huellas.map.fit');
  return (
    <div ref={wrap} className={`h-map ${cut?.on ? 'gif' : ''}`}>
      <canvas ref={canvas} />
      {!lines.length && !killList.length && !graves.length && !fights.length ? <div className="h-map-note">{note || t('huellas.map.noTrail')}</div> : null}
      {deep && info.game && !info.frame?.continents.length ? <div className="h-map-note low">{t('huellas.map.needReload')}</div> : null}
      {info.client === 'retail' && !info.maps?.length ? <div className="h-map-note low">{t('huellas.map.needReloadRetail')}</div> : null}
      {/* Expandir (en grande, cerrar), acercar y alejar; en grande, abajo, ver todo el recorrido. */}
      <div className="h-map-tools">
        <button
          type="button"
          className="ib"
          aria-label={t(onClose ? 'huellas.map.collapse' : 'huellas.map.expand')}
          data-tip={t(onClose ? 'huellas.map.collapse' : 'huellas.map.expand')}
          onClick={() => (onClose ? onClose() : setBig(true))}
        >
          <Icon name={onClose ? 'collapse' : 'expand'} />
        </button>
        <button type="button" className="ib" aria-label={t('huellas.map.zoomIn')} data-tip={t('huellas.map.zoomIn')} onClick={() => zoomAt(2, center().x, center().y, true)}>
          <Icon name="plus" />
        </button>
        <button type="button" className="ib" aria-label={t('huellas.map.zoomOut')} data-tip={t('huellas.map.zoomOut')} onClick={() => zoomAt(0.5, center().x, center().y, true)}>
          <Icon name="minus" />
        </button>
        {here ? (
          <button
            type="button"
            className="ib"
            aria-label={here.label}
            data-tip={here.label}
            onClick={() => {
              touched.current = true;
              player?.setFollow(false);
              animateTo({ cx: here.x, cy: here.y, s: Math.max(view.current.s, followScale()) }, 500);
            }}
          >
            <Icon name="locate" />
          </button>
        ) : null}
        {onClose ? (
          <button
            type="button"
            className="ib"
            aria-label={fitTip}
            data-tip={fitTip}
            onClick={() => {
              if (cut?.on) return cut.refit();
              touched.current = false;
              player?.setFollow(false);
              animateTo(fitView());
            }}
          >
            <Icon name="fit" />
          </button>
        ) : null}
      </div>
      {hover ? (
        <div ref={tipRef} className="h-map-tip" role="tooltip">
          <b>{hover.title}</b>
          {hover.text ? <span>{hover.text}</span> : null}
        </div>
      ) : null}
      {legend ? (
        <div ref={legendRef} className="h-map-legend">
          {modes.map((m) => (
            <span key={m} style={{ '--c': LINE[m].color } as React.CSSProperties} className={`m-${m}`}>
              <i />
              {t(LINE[m].label)}
            </span>
          ))}
          {markKinds.map((k) => (
            <span key={k} className={`m-${k}`} style={{ '--c': k === 'pvpW' ? PVP_COLOR.W : k === 'pvpL' ? PVP_COLOR.L : KILL.color } as React.CSSProperties}>
              <i />
              {t(MARK[k])}
            </span>
          ))}
        </div>
      ) : null}
      <span className="h-map-credit" data-tip={t('huellas.map.credit', { version: info.version })}>
        OpenMap
      </span>
      {player ? <ReplayFeed player={player} /> : null}
      {cut?.on ? <GifCard cut={cut} fr={frameRect()} /> : null}
      {big
        ? createPortal(
            <div className="h-map-big" onPointerDown={(e) => e.target === e.currentTarget && setBig(false)}>
              <div className="h-map-big-box" role="dialog" aria-label={title || t('huellas.where')}>
                <div className="h-map-big-h">
                  <span>{title}</span>
                  {bigCut ? <GifHeadButton cut={bigCut} /> : null}
                  <button type="button" className="ib close-btn" aria-label={t('huellas.map.collapse')} data-tip={t('huellas.map.collapse')} onClick={() => setBig(false)}>
                    <Icon name="x" />
                  </button>
                </div>
                <TrailMap
                  trail={trail}
                  date={date}
                  kills={kills}
                  killNames={killNames}
                  deaths={deaths}
                  pvp={pvp}
                  marks={marks}
                  title={title}
                  note={note}
                  onClose={() => setBig(false)}
                  player={bigPlayer ?? undefined}
                  cut={bigCut ?? undefined}
                  here={here}
                />
                {bigPlayer ? <ReplayBar player={bigPlayer} cut={bigCut ?? undefined} /> : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
