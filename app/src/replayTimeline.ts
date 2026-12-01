// El repaso del día en el mapa grande del Diario: a qué hora pasaste por cada punto de la traza y qué pasó en cada
// momento, para verlo como un vídeo (Replay.tsx, la barra; TrailMap.tsx, el dibujo).
//
// La hora de cada punto: con las marcas del addon (1.0.6, trailTimes: la línea, dónde estabas y el segundo del día)
// es la de verdad. En los días de antes se estima con lo que sí tiene hora y sitio (cada mob y cada muerte): se
// busca, en orden, por qué punto de la raya pasabas en cada uno y, entre dos, el tiempo se reparte por la distancia.
//
// El tiempo es el jugado: las sesiones una detrás de otra, sin los huecos entre ellas («p», en segundos). La hora
// del día de un momento es clockOf(p).
import { decodeKills, decodeTrail, type Kill, type TrailLine, type TrailMode } from './trail';
import type { DeathCause, GatherKind, HuellasDay, HuellasGrave, HuellasStop, HuellasTurnIn, PvpFight } from './types';

export interface ReplayPoint {
  x: number;
  y: number;
  /** Lo andado por la raya hasta aquí (unidades del mundo). */
  u: number;
  line: number;
  mode: TrailMode;
}

/** Dónde estabas: la posición, el último punto de la raya por el que pasaste (i) y lo que llevas hacia el siguiente (f). */
export interface ReplayPos extends ReplayPoint {
  i: number;
  f: number;
}

export type ReplayEvent = { t: number; p: number } & (
  | { kind: 'place'; place: string; first: boolean }
  | { kind: 'death'; place: string; by?: DeathCause }
  | { kind: 'alive' }
  | { kind: 'login' }
  | { kind: 'logout' }
  | { kind: 'kill'; name: string; times: number[] }
  | { kind: 'pvp'; fight: PvpFight }
  // (addon 1.0.8; lo recogido, lo fabricado y las subidas seguidas de lo mismo van en una sola línea que va sumando)
  | { kind: 'quest'; turnIn: HuellasTurnIn }
  | { kind: 'gather'; how: GatherKind; item: string; id: number; parts: Part[] }
  | { kind: 'craft'; item: string; id: number; parts: Part[] }
  | { kind: 'skill'; name: string; icon: string | null; ranks: { t: number; rank: number }[] }
);

/** Un trozo de una línea que va sumando: el segundo del día y cuántos. */
export type Part = { t: number; n: number };

/** Lo que se lleva hasta t (incluido) de una línea que va sumando. */
export const sumUntil = (parts: Part[], t: number) => parts.reduce((n, x) => (x.t <= t ? n + x.n : n), 0);
/** El nivel de una profesión en t (el primero, si aún no ha subido más). */
export const rankUntil = (ranks: { t: number; rank: number }[], t: number) => ranks.reduce((r, x) => (x.t <= t ? x.rank : r), ranks[0].rank);

/** Lo que sale un momento encima del mapa al pasar (addon 1.0.8): cada misión, cada recogida y cada subida. */
export type Toast = { t: number; p: number } & (
  | { kind: 'quest'; name: string; xp: number }
  | { kind: 'gather'; how: GatherKind; items: { id: number; name: string; n: number }[] }
  | { kind: 'skill'; name: string; rank: number; icon: string | null }
);

export type PlacedFight = PvpFight & { x: number; y: number };

export interface Timeline {
  lines: TrailLine[];
  pts: ReplayPoint[];
  /** Lo andado en todo el día por la raya. */
  length: number;
  kills: Kill[];
  graves: HuellasGrave[];
  fights: PlacedFight[];
  /** Las sesiones (segundos del día), juntas si entre una y otra hubo menos de un minuto. */
  sessions: [number, number][];
  /** Segundos jugados. */
  total: number;
  /** Horas de verdad (marcas del addon 1.0.6) o estimadas. */
  exact: boolean;
  /** Los metros del día (los del Diario): lo recorrido hasta un momento es su parte de lo andado por la raya. */
  meters: number;
  /** Lo que pasó, en orden. */
  events: ReplayEvent[];
  /** Lo que sale encima del mapa al pasar, en orden. */
  toasts: Toast[];
  /** Momentos a los que saltan ⏮ y ⏭: sitios nuevos, muertes y vueltas al juego. */
  keys: number[];
  playedOf(t: number): number;
  clockOf(p: number): number;
  posAt(p: number): ReplayPos | null;
  placeAt(t: number): HuellasStop | null;
}

// ---------- Las marcas de hora del addon (1.0.6) ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VALUE: Record<string, number> = Object.fromEntries([...B64].map((c, i) => [c, i]));
const int = (s: string, at: number, len: number) => {
  let n = 0;
  for (let i = 0; i < len; i++) n = n * 64 + VALUE[s[at + i]];
  return n;
};

/** Las marcas: línea (desde 0), dónde estabas (unidades del mundo) y el segundo del día. */
export function decodeMarks(raw: string | undefined): { line: number; x: number; y: number; t: number }[] {
  const out = [];
  for (let i = 0; raw && i + 11 <= raw.length; i += 11) {
    const m = { line: int(raw, i, 2) - 1, x: int(raw, i + 2, 3) / 10, y: int(raw, i + 5, 3) / 10, t: int(raw, i + 8, 3) };
    if (m.line >= 0 && Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.t)) out.push(m);
  }
  return out;
}

// ---------- El día, como línea del tiempo ----------

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const MATCH = 0.6; // unidades: una marca a menos de esto de la raya está en ella (la raya simplifica los tramos rectos)
const MAX_DP_ANCHORS = 600; // sin marcas, como mucho estos mobs para colocar las horas (los demás salen igual)
const GROUP_KILLS = 120; // segundos: el mismo mob seguido es una sola línea que va sumando

export function buildTimeline(day: HuellasDay): Timeline | null {
  const lines = decodeTrail(day.trail);
  if (!lines.length) return null;
  const sessions: [number, number][] = [];
  for (const [a, b] of [...day.sessions].sort((x, y) => x[0] - y[0])) {
    const last = sessions[sessions.length - 1];
    if (last && a <= last[1] + 60) last[1] = Math.max(last[1], b);
    else if (b >= a) sessions.push([a, b]);
  }
  const total = sessions.reduce((n, [a, b]) => n + (b - a), 0);
  if (!sessions.length || total <= 0) return null;

  function playedOf(t: number) {
    let p = 0;
    for (const [a, b] of sessions) {
      if (t <= a) return p;
      if (t <= b) return p + (t - a);
      p += b - a;
    }
    return total;
  }
  function clockOf(p: number) {
    let left = clamp(p, 0, total);
    for (const [a, b] of sessions) {
      if (left < b - a) return a + left; // (justo en el corte, el principio de la sesión siguiente)
      left -= b - a;
    }
    return sessions[sessions.length - 1][1];
  }

  // Los puntos de la raya, con lo andado; y sus tramos (una línea de un solo punto es un tramo de nada).
  const pts: ReplayPoint[] = [];
  let along = 0;
  lines.forEach((l, li) => {
    for (let i = 0; i < l.pts.length; i += 2) {
      const x = l.pts[i];
      const y = l.pts[i + 1];
      if (i > 0) along += Math.hypot(x - pts[pts.length - 1].x, y - pts[pts.length - 1].y);
      pts.push({ x, y, u: along, line: li, mode: l.mode });
    }
  });
  const length = along;
  const segs: [number, number][] = [];
  const lineSegs: number[][] = lines.map(() => []);
  for (let i = 0; i < pts.length; i++) {
    const last = i === pts.length - 1 || pts[i + 1].line !== pts[i].line;
    const first = i === 0 || pts[i - 1].line !== pts[i].line;
    if (first && last) segs.push([i, i]);
    else if (!last) segs.push([i, i + 1]);
    else continue;
    lineSegs[pts[i].line].push(segs.length - 1);
  }
  const project = (k: number, x: number, y: number) => {
    const a = pts[segs[k][0]];
    const b = pts[segs[k][1]];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const f = len2 > 0 ? clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1) : 0;
    return { d: Math.hypot(x - (a.x + f * dx), y - (a.y + f * dy)), u: a.u + f * (b.u - a.u) };
  };
  // Una muerte es el final de la línea de antes de ir de fantasma (no el sitio al que vuelves, que es el mismo).
  const ghostEnds: number[] = []; // los tramos que acaban en una muerte, en orden
  lines.forEach((l, li) => {
    if (l.mode !== 'f' && lines[li + 1]?.mode === 'f' && lineSegs[li].length) ghostEnds.push(lineSegs[li][lineSegs[li].length - 1]);
  });

  const kills = decodeKills(day.kills, day.killNames).sort((a, b) => a.t - b.t);
  const graves = [...(day.deathsAt ?? [])].sort((a, b) => a.t - b.t);
  const marks = decodeMarks(day.trailTimes).filter((m) => m.line < lines.length);
  const knots: { u: number; p: number }[] = [{ u: 0, p: 0 }];
  let lastU = 0;
  const pushKnot = (u: number, t: number) => {
    lastU = Math.max(lastU, u);
    knots.push({ u: lastU, p: playedOf(t) });
  };

  if (marks.length) {
    // Con las marcas: cada una en su línea, en el primer tramo por delante que pase por donde estabas.
    const anchors = [...marks.map((m) => ({ ...m, death: false })), ...graves.map((g) => ({ line: -1, x: g.x, y: g.y, t: g.t, death: true }))].sort(
      (a, b) => a.t - b.t || Number(a.death) - Number(b.death),
    );
    for (const a of anchors) {
      if (a.death) {
        const k = ghostEnds.find((s) => pts[segs[s][1]].u >= lastU - 1e-6);
        if (k !== undefined) pushKnot(pts[segs[k][1]].u, a.t);
        continue;
      }
      let best: { d: number; u: number } | null = null;
      for (const k of lineSegs[a.line]) {
        const pr = project(k, a.x, a.y);
        if (pr.u < lastU - 1e-6 && pts[segs[k][1]].u < lastU - 1e-6) continue;
        if (pr.d <= MATCH) {
          best = pr;
          break;
        }
        if (!best || pr.d < best.d) best = pr;
      }
      if (best) pushKnot(best.u, a.t);
    }
  } else if (segs.length) {
    // Sin marcas: los mobs y las muertes, cada uno en el tramo más cercano sin volver atrás (el reparto que deja
    // todos lo más cerca posible de la raya).
    const step = Math.max(1, Math.ceil(kills.length / MAX_DP_ANCHORS));
    const anchors = [
      ...kills.filter((_, i) => i % step === 0).map((k) => ({ t: k.t, x: k.x, y: k.y, death: false })),
      ...graves.map((g) => ({ t: g.t, x: g.x, y: g.y, death: true })),
    ].sort((a, b) => a.t - b.t);
    const S = segs.length;
    const ghostEnd = new Set(ghostEnds);
    let best = new Float64Array(S);
    const from: (Uint16Array | Uint32Array)[] = [];
    for (let a = 0; a < anchors.length; a++) {
      const cur = new Float64Array(S);
      const arg = S < 65536 ? new Uint16Array(S) : new Uint32Array(S);
      let pm = Infinity;
      let pi = 0;
      for (let k = 0; k < S; k++) {
        if (a > 0 && best[k] < pm) {
          pm = best[k];
          pi = k;
        }
        const off = anchors[a].death && !ghostEnd.has(k) ? 1000 : 0;
        cur[k] = project(k, anchors[a].x, anchors[a].y).d + off + (a > 0 ? pm : 0);
        arg[k] = pi;
      }
      from.push(arg);
      best = cur;
    }
    if (anchors.length) {
      let k = 0;
      for (let i = 1; i < S; i++) if (best[i] < best[k]) k = i;
      const chosen = new Array<number>(anchors.length);
      for (let a = anchors.length - 1; a >= 0; a--) {
        chosen[a] = k;
        k = from[a][k];
      }
      anchors.forEach((an, a) => pushKnot(an.death ? pts[segs[chosen[a]][1]].u : project(chosen[a], an.x, an.y).u, an.t));
    }
  }
  knots.push({ u: Math.max(lastU, length), p: total });

  /** Lo andado en el segundo jugado p (parado si varias marcas caen en el mismo sitio). */
  function uAt(p: number) {
    let lo = 0;
    let hi = knots.length - 1;
    if (p <= knots[0].p) return knots[0].u;
    if (p >= knots[hi].p) return knots[hi].u;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (knots[mid].p <= p) lo = mid;
      else hi = mid;
    }
    const a = knots[lo];
    const b = knots[hi];
    return b.p > a.p ? a.u + ((p - a.p) / (b.p - a.p)) * (b.u - a.u) : b.u;
  }
  /** Al revés: el segundo jugado en que llegaste a lo andado u (el primero, si te quedaste ahí un rato). */
  function pOfU(u: number) {
    for (let j = 1; j < knots.length; j++) {
      const a = knots[j - 1];
      const b = knots[j];
      if (b.u >= u) return b.u > a.u ? a.p + ((u - a.u) / (b.u - a.u)) * (b.p - a.p) : a.p;
    }
    return total;
  }
  function posAt(p: number): ReplayPos | null {
    const u = uAt(p);
    let lo = 0;
    let hi = pts.length - 1;
    if (pts[hi].u <= u) lo = hi;
    else {
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (pts[mid].u <= u) lo = mid;
        else hi = mid;
      }
    }
    // Justo en un corte (el final de una línea y el principio de la siguiente andan lo mismo): aún en la de antes.
    while (lo > 0 && pts[lo].u === u && pts[lo - 1].u === u) lo--;
    const a = pts[lo];
    const b = pts[lo + 1];
    if (!b || b.line !== a.line || b.u <= a.u) return { ...a, i: lo, f: 0 };
    const f = (u - a.u) / (b.u - a.u);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, u, line: a.line, mode: a.mode, i: lo, f };
  }

  // ---- Lo que pasó ----
  const route = [...day.route].sort((a, b) => a.t - b.t);
  const placeAt = (t: number) => {
    let r: HuellasStop | null = null;
    for (const s of route) if (s.t <= t) r = s;
    return r ?? route[0] ?? null;
  };
  type Ev = ReplayEvent extends infer E ? (E extends unknown ? Omit<E, 'p'> : never) : never;
  const evs: Ev[] = [];
  route.forEach((r, i) => {
    if (i > 0 && route[i - 1].place === r.place) return;
    // (volver al campo abierto de la zona pasa a cada rato: no se cuenta)
    if (r.place === r.zone && !r.first) return;
    evs.push({ t: r.t, kind: 'place', place: r.place, first: r.first });
  });
  for (const g of graves) evs.push({ t: g.t, kind: 'death', place: placeAt(g.t)?.place ?? '', ...(g.by ? { by: g.by } : {}) });
  lines.forEach((l, li) => {
    if (l.mode !== 'f' || li === lines.length - 1) return;
    let last: ReplayPoint | null = null;
    for (const pt of pts) if (pt.line === li) last = pt;
    if (last) evs.push({ t: clockOf(pOfU(last.u)), kind: 'alive' });
  });
  sessions.forEach(([a, b], i) => {
    if (i > 0) evs.push({ t: a, kind: 'login' });
    if (i < sessions.length - 1) evs.push({ t: b, kind: 'logout' });
  });
  let group: (Ev & { kind: 'kill' }) | null = null;
  for (const k of kills) {
    if (group && group.name === k.name && k.t - group.times[group.times.length - 1] <= GROUP_KILLS) group.times.push(k.t);
    else {
      group = { t: k.t, kind: 'kill', name: k.name, times: [k.t] };
      evs.push(group);
    }
  }
  const fights = (day.pvp ?? []).filter((f): f is PlacedFight => f.x !== null && f.y !== null);
  for (const f of day.pvp ?? []) evs.push({ t: f.t, kind: 'pvp', fight: f });

  // Misiones, recolección y profesiones (addon 1.0.8): en la lista, como los mobs (lo mismo seguido, una línea que
  // va sumando); encima del mapa, cada una.
  const byT = <E extends { t: number }>(list: E[] | undefined) => [...(list ?? [])].sort((a, b) => a.t - b.t);
  const turnIns = byT(day.turnIns);
  const gathers = byT(day.gathers);
  const trade = byT(day.trade);
  type ToastAt = Toast extends infer E ? (E extends unknown ? Omit<E, 'p'> : never) : never;
  const toastList: ToastAt[] = [];
  for (const q of turnIns) {
    evs.push({ t: q.t, kind: 'quest', turnIn: q });
    toastList.push({ t: q.t, kind: 'quest', name: q.name, xp: q.xp });
  }
  let gat: (Ev & { kind: 'gather' }) | null = null;
  for (const g of gathers) {
    const main = g.items[0];
    const last = gat?.parts[gat.parts.length - 1];
    if (gat && last && gat.how === g.kind && gat.item === main.name && g.t - last.t <= GROUP_KILLS) gat.parts.push({ t: g.t, n: main.n });
    else {
      gat = { t: g.t, kind: 'gather', how: g.kind, item: main.name, id: main.id, parts: [{ t: g.t, n: main.n }] };
      evs.push(gat);
    }
    toastList.push({ t: g.t, kind: 'gather', how: g.kind, items: g.items });
  }
  let made: (Ev & { kind: 'craft' }) | null = null;
  let rose: (Ev & { kind: 'skill' }) | null = null;
  for (const o of trade) {
    if (o.kind === 'craft') {
      const last = made?.parts[made.parts.length - 1];
      if (made && last && made.item === o.name && o.t - last.t <= GROUP_KILLS) made.parts.push({ t: o.t, n: o.n });
      else {
        made = { t: o.t, kind: 'craft', item: o.name, id: o.id, parts: [{ t: o.t, n: o.n }] };
        evs.push(made);
      }
      continue;
    }
    const last = rose?.ranks[rose.ranks.length - 1];
    if (rose && last && rose.name === o.name && o.t - last.t <= GROUP_KILLS) rose.ranks.push({ t: o.t, rank: o.rank });
    else {
      rose = { t: o.t, kind: 'skill', name: o.name, icon: o.icon, ranks: [{ t: o.t, rank: o.rank }] };
      evs.push(rose);
    }
    toastList.push({ t: o.t, kind: 'skill', name: o.name, rank: o.rank, icon: o.icon });
  }

  const ORDER: Record<ReplayEvent['kind'], number> = {
    logout: 0, login: 1, place: 2, kill: 3, quest: 4, gather: 5, craft: 6, skill: 7, pvp: 8, death: 9, alive: 10,
  };
  const events = evs
    .filter((e) => e.t >= sessions[0][0] - 60)
    .sort((a, b) => a.t - b.t || ORDER[a.kind] - ORDER[b.kind])
    .map((e) => ({ ...e, p: playedOf(e.t) }) as ReplayEvent);
  const toasts = toastList
    .filter((e) => e.t >= sessions[0][0] - 60)
    .sort((a, b) => a.t - b.t)
    .map((e) => ({ ...e, p: playedOf(e.t) }) as Toast);
  // (dos casi a la vez cuentan como uno)
  const keys = [0, ...events.filter((e) => (e.kind === 'place' && e.first) || e.kind === 'death' || e.kind === 'login').map((e) => e.p)];
  for (let i = keys.length - 1; i > 0; i--) if (keys[i] - keys[i - 1] < 30) keys.splice(i, 1);

  return {
    lines, pts, length, kills, graves, fights, sessions, total, exact: marks.length > 0, meters: day.total,
    events, toasts, keys, playedOf, clockOf, posAt, placeAt,
  };
}
