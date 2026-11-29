import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useT, type TKey } from './i18n';
import { canDeepZoom, DEEP_MAX_SCALE, drawGameLayers, FLAT_MAX_SCALE, prefetchGameLayers } from './mapLayers';
import { BASE, clamp, onLoaded, tile, tileAnyLevel, worldUrl, zoneUrl } from './mapTiles';
import { decodeKills, decodeTrail, trailBounds, type Kill, type TrailLine, type TrailMode } from './trail';
import type { OpenMapInfo, PvpFight } from './types';

// El mapa del Diario: el mapa del mundo de OpenMap (si está instalado; la app lo lee de su carpeta AddOns,
// electron/openmap.cjs) con las rayas de por donde fuiste ese día encima. Se arrastra para moverlo y se
// acerca con la rueda, con doble clic o con los botones. Al pasar el ratón por los puntos de inicio y fin o por
// una línea sale qué es; con «expandir» se abre en grande encima de la app. De muy cerca, como OpenMap, el minimapa
// del juego encima y el mapa propio de cada capital (mapLayers.ts). Encima de las rayas, los mobs que mataste
// (puntos rojos) y dónde moriste (calaveras), addon 1.0.4; y las peleas contra jugadores que guarda Spy (calaveras
// de color, como en Spy: verde si ganaste, roja si perdiste, amarilla si probablemente ganaste).
//
// Coordenadas: unidades del mundo (píxeles del arte del mapa de Azeroth, 1002 x 668). En pantalla,
// x = ox + mundo * s, con s los píxeles CSS por unidad y el centro de la vista en (cx, cy).

const OPENMAP_URL = 'https://github.com/openmap-world/openmap';
const WORLD_W = 1002;
const WORLD_H = 668;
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
  /** Los mobs que mataste (tal como los guarda el addon) y sus nombres, y dónde moriste. */
  kills?: string;
  killNames?: string[];
  deaths?: { t: number; x: number; y: number }[];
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

export default function TrailMap({ trail, date, kills, killNames, deaths, pvp, marks, title, note, onClose }: Props) {
  const t = useT();
  const [info, setInfo] = useState<OpenMapInfo | null | undefined>(undefined);
  const [hover, setHover] = useState<Hover | null>(null);
  const [big, setBig] = useState(false);
  const tipRef = useRef<HTMLDivElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ cx: WORLD_W / 2, cy: WORLD_H / 2, s: 0.3 });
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
  const fights = useMemo(() => (pvp ?? []).filter((p): p is PvpFight & { x: number; y: number } => p.x !== null && p.y !== null), [pvp]);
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

  useEffect(() => {
    let live = true;
    // (Una app abierta desde antes de este cambio no tiene openMapInfo hasta que se reinicia.)
    Promise.resolve(window.arky.openMapInfo?.() ?? null)
      .then((i) => live && setInfo((old) => (old && i && JSON.stringify(old) === JSON.stringify(i) ? old : i)))
      .catch(() => live && setInfo(null));
    return () => {
      live = false;
    };
  }, [trail]);

  // Lo que se dibuja y cómo, en refs: la vista cambia muchas veces por segundo y no pasa por React.
  const state = useRef({ info, lines, bounds, marks, t, hoverLine: -1, killList, graves, fights, legend });
  state.current = { info, lines, bounds, marks, t, hoverLine: hover?.line ?? -1, killList, graves, fights, legend };

  const minScale = () => Math.min(size.current.w / WORLD_W, size.current.h / WORLD_H) * 0.9;
  const maxScale = () => (state.current.info && canDeepZoom(state.current.info) ? DEEP_MAX_SCALE : FLAT_MAX_SCALE);

  function fitView(): View {
    const { w, h } = size.current;
    const { bounds: b } = state.current;
    const whole = Math.min(w / WORLD_W, h / WORLD_H);
    if (!b) return { cx: WORLD_W / 2, cy: WORLD_H / 2, s: whole };
    // (la leyenda, lo que mida: en el panel estrecho puede ocupar dos líneas)
    const top = PAD.top + (state.current.legend ? (legendRef.current?.offsetHeight ?? PAD.legend - 8) + 8 : 0);
    const bw = w - PAD.left - PAD.right;
    const bh = h - top - PAD.bottom;
    const s = clamp(Math.min(bw / Math.max(b.x1 - b.x0, 0.01), bh / Math.max(b.y1 - b.y0, 0.01)), whole, FIT_MAX);
    // El centro del hueco libre (no el del lienzo) va al centro del recorrido.
    return { cx: (b.x0 + b.x1) / 2 - (PAD.left + bw / 2 - w / 2) / s, cy: (b.y0 + b.y1) / 2 - (top + bh / 2 - h / 2) / s, s };
  }

  function settle(v: View): View {
    const s = clamp(v.s, minScale(), maxScale());
    return { cx: clamp(v.cx, 0, WORLD_W), cy: clamp(v.cy, 0, WORLD_H), s };
  }

  function redraw() {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      draw();
    });
  }

  function draw() {
    const c = canvas.current;
    const { info: map, lines: ls } = state.current;
    if (!c || !map) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const { w, h } = size.current;
    const { cx, cy, s } = view.current;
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
    off.current ??= document.createElement('canvas');
    drawGameLayers(ctx, off.current, map, { ox, oy, s, w, h, dpr });
    const isDeep = s > 24;
    if (isDeep !== deepNow.current) {
      deepNow.current = isDeep;
      setDeep(isDeep);
    }

    // Las rayas: primero un filo oscuro y encima el color de cada forma de ir.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const path = (l: TrailLine) => {
      ctx.beginPath();
      ctx.moveTo(ox + l.pts[0] * s, oy + l.pts[1] * s);
      for (let i = 2; i < l.pts.length; i += 2) ctx.lineTo(ox + l.pts[i] * s, oy + l.pts[i + 1] * s);
    };
    const lit = state.current.hoverLine;
    for (const pass of [0, 1]) {
      ls.forEach((l, k) => {
        if (l.pts.length < 4) return;
        path(l);
        ctx.setLineDash(LINE[l.mode].dash);
        ctx.strokeStyle = pass ? LINE[l.mode].color : 'rgba(28, 16, 6, 0.85)';
        ctx.lineWidth = (pass ? 2.5 : 5.5) + (k === lit ? 1.5 : 0);
        ctx.stroke();
      });
    }
    ctx.setLineDash([]);
    // Los mobs que mataste y dónde moriste.
    const { killList: kl, graves: gs } = state.current;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
    ctx.fillStyle = KILL.color;
    for (const k of kl) {
      const x = ox + k.x * s;
      const y = oy + k.y * s;
      if (x < -5 || y < -5 || x > w + 5 || y > h + 5) continue;
      ctx.beginPath();
      ctx.arc(x, y, KILL.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    for (const g of gs) skull(ctx, ox + g.x * s, oy + g.y * s);
    for (const p of state.current.fights) skull(ctx, ox + p.x * s, oy + p.y * s, PVP_COLOR[p.result]);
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
  }

  function animateTo(target: View) {
    cancelAnimationFrame(anim.current);
    const from = { ...view.current };
    const to = settle(target);
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 260);
      const e = 1 - (1 - k) ** 3;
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
    if (last && mk?.end) {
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
    const { graves: gs, killList: kl, fights: fs } = state.current;
    const fight = fs.filter((p) => Math.hypot(px - (ox + p.x * s), py - (oy + p.y * s)) <= HIT_DOT);
    if (fight.length) return { ...pvpTip(tr, fight), x: ox + fight[0].x * s, y: oy + fight[0].y * s };
    for (const g of gs) {
      const x = ox + g.x * s;
      const y = oy + g.y * s;
      if (Math.hypot(px - x, py - y) <= HIT_DOT) return { title: tr('huellas.map.died'), text: tr('huellas.map.at', { time: clockOf(g.t) }), x, y };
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
      view.current = touched.current ? settle(view.current) : fitView();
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

  // En grande: Esc lo cierra (y no oculta Arky AI).
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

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
  return (
    <div ref={wrap} className="h-map">
      <canvas ref={canvas} />
      {!lines.length && !killList.length && !graves.length && !fights.length ? <div className="h-map-note">{note || t('huellas.map.noTrail')}</div> : null}
      {deep && info.game && !info.frame?.continents.length ? <div className="h-map-note low">{t('huellas.map.needReload')}</div> : null}
      <div className="h-map-tools">
        <button type="button" className="ib" aria-label={t('huellas.map.zoomIn')} data-tip={t('huellas.map.zoomIn')} onClick={() => zoomAt(2, center().x, center().y, true)}>
          <Icon name="plus" />
        </button>
        <button type="button" className="ib" aria-label={t('huellas.map.zoomOut')} data-tip={t('huellas.map.zoomOut')} onClick={() => zoomAt(0.5, center().x, center().y, true)}>
          <Icon name="minus" />
        </button>
        <button
          type="button"
          className="ib"
          aria-label={t('huellas.map.fit')}
          data-tip={t('huellas.map.fit')}
          onClick={() => {
            touched.current = false;
            animateTo(fitView());
          }}
        >
          <Icon name="fit" />
        </button>
        <button
          type="button"
          className="ib"
          aria-label={t(onClose ? 'huellas.map.collapse' : 'huellas.map.expand')}
          data-tip={t(onClose ? 'huellas.map.collapse' : 'huellas.map.expand')}
          onClick={() => (onClose ? onClose() : setBig(true))}
        >
          <Icon name={onClose ? 'collapse' : 'expand'} />
        </button>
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
      {big
        ? createPortal(
            <div className="h-map-big" onPointerDown={(e) => e.target === e.currentTarget && setBig(false)}>
              <div className="h-map-big-box" role="dialog" aria-label={title || t('huellas.where')}>
                {title ? <div className="h-map-big-h">{title}</div> : null}
                <TrailMap trail={trail} date={date} kills={kills} killNames={killNames} deaths={deaths} pvp={pvp} marks={marks} title={title} note={note} onClose={() => setBig(false)} />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
