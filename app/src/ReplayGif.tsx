// Exportar un trozo del repaso del día como GIF, en el mapa grande del Diario.
//
// Con «Crear GIF» en la cabecera del mapa grande (junto a la X; GifHeadButton), la barra del repaso (Replay.tsx) pasa
// a «modo recorte»: el tramo se elige con dos asas en la
// línea del tiempo (se pegan a los sitios nuevos, las muertes y las vueltas al juego) o de un suceso a otro con
// «Desde» y «Hasta»; encima del mapa, un recuadro con lo que sale en el GIF (TrailMap.tsx lo dibuja, con
// drawCutFrame). «Ver» lo reproduce en bucle tal cual y «Exportar» lo hace: fotograma a fotograma con el dibujo del
// mapa (cut.renderer, de TrailMap.tsx), sin grabar la pantalla, así que sale igual aunque el equipo vaya lento.
//
// El GIF (gifenc): una sola paleta para todo (los colores del mapa más los de las rayas y las marcas, reservados) y,
// de un fotograma al siguiente, solo lo que cambia (lo demás, transparente). Con la cámara fija cambia muy poco y
// pesa poco; siguiendo al personaje cambia casi todo.
import { applyPalette, GIFEncoder, quantize, type Palette } from 'gifenc';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import Seg from './Seg';
import { causeTitle } from './deaths';
import { useLang, useT, type TKey, type T } from './i18n';
import { toast } from './toast';
import type { Player } from './Replay';
import { rankUntil, sumUntil, type ReplayEvent, type Timeline } from './replayTimeline';
import type { GatherKind } from './types';

/** Fotogramas por segundo del GIF. */
export const FPS = 15;
/** Segundos quieto en el último fotograma antes de volver a empezar. */
const HOLD = 1.5;
/** El tramo más corto (segundos jugados). */
const MIN_SPAN = 30;
const DURS = ['5', '10', '20', '30'] as const;
const WIDTHS = ['480', '720', '1080'] as const;
export type GifCam = 'fix' | 'follow';
const SANS = "'Inter Variable', Inter, 'Segoe UI', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const two = (n: number) => String(n).padStart(2, '0');
const clock = (s: number) => `${two(Math.floor(s / 3600) % 24)}:${two(Math.floor((s % 3600) / 60))}`;

// ---------- Los sucesos a los que se pegan las asas ----------

type KeyEvent = Extract<ReplayEvent, { kind: 'place' | 'death' | 'login' }>;
/** A lo que se pegan las asas y lo que sale en «Desde» y «Hasta»: lo que salta ⏮ ⏭, más el principio y el final. */
export type Snap = { p: number; t: number; kind: 'start' | 'end' } | KeyEvent;

function snapsOf(tl: Timeline): Snap[] {
  const keyed = tl.events.filter((e): e is KeyEvent => (e.kind === 'place' && e.first) || e.kind === 'death' || e.kind === 'login');
  return [{ p: 0, t: tl.sessions[0][0], kind: 'start' }, ...keyed, { p: tl.total, t: tl.sessions[tl.sessions.length - 1][1], kind: 'end' }];
}

export function snapText(t: T, s: Snap): string {
  switch (s.kind) {
    case 'start':
      return t('huellas.replay.gif.start');
    case 'end':
      return t('huellas.replay.gif.end');
    case 'place':
      return t('huellas.replay.evPlace', { place: s.place });
    case 'death':
      return s.by ? t('huellas.replay.evDeathBy', { cause: causeTitle(t, s.by), place: s.place }) : t('huellas.replay.evDeath', { place: s.place });
    case 'login':
      return t('huellas.replay.evLogin');
  }
}

// ---------- El estado del modo recorte ----------

/** Cómo pinta TrailMap.tsx cada fotograma del GIF (al tamaño del GIF, con lo que lleva encima). */
export interface GifJob {
  /** El tramo entero ya hecho, para sacar de ahí los colores del GIF. */
  sample(): Promise<ImageData>;
  /** El fotograma del segundo jugado p, a ms del principio del GIF (los fotogramas van en orden). */
  frame(p: number, ms: number): Promise<ImageData>;
}
export interface GifRenderer {
  begin(width: number, height: number): GifJob;
}

export class GifCut {
  readonly player: Player;
  readonly snaps: Snap[];
  on = false;
  /** El tramo, en segundos jugados. */
  a = 0;
  b: number;
  /** Segundos de GIF. */
  dur = 10;
  cam: GifCam = 'fix';
  width = 720;
  /** Los últimos sucesos dentro del GIF. */
  feed = true;
  /** «Arky» en una esquina. */
  brand = true;
  /** El título que escribe el jugador (opcional): arriba a la derecha, con la fecha. */
  title = '';
  /** El jugador movió o acercó el encuadre (cámara fija): ya no se encuadra solo. */
  framed = false;
  previewing = false;
  /** La lista abierta, la de «Desde» o la de «Hasta». */
  menu: 'a' | 'b' | null = null;
  /** El suceso de la lista por el que pasa el ratón (se ilumina en la línea del tiempo). */
  hot: number | null = null;
  work: { i: number; n: number } | null = null;
  done: { bytes: Uint8Array; name: string } | null = null;
  /** Sube cuando la cámara salta sin deslizarse (el bucle vuelve a empezar, como en el GIF). */
  cut = 0;
  /** Sube cuando la cámara tiene que volver a encuadrar el tramo (fija) o ir al personaje (siguiendo). */
  aim = 0;
  /** Lo pone TrailMap.tsx (el mapa grande). */
  renderer: GifRenderer | null = null;
  /** Qué día (arriba en el GIF, como «30 de noviembre»), el principio del nombre del archivo y la fecha para él. */
  meta = { when: '', file: 'Arky', date: '' };
  /** Cómo se escriben los números (la experiencia de las misiones). Lo pone TrailMap.tsx. */
  locale = 'es-ES';
  private chosen = false; // ya se eligió un tramo: al volver a abrirlo, el mismo
  private before: { started: boolean; p: number } | null = null;
  private version = 0;
  private listeners = new Set<() => void>();
  private raf = 0;
  private last = 0;
  private hold = 0;
  private token = 0;

  constructor(player: Player) {
    this.player = player;
    this.snaps = snapsOf(player.tl);
    this.b = player.tl.total;
  }

  get height() {
    return Math.round((this.width * 9) / 16);
  }

  /** Segundos del día por cada segundo de GIF. */
  get speed() {
    return (this.b - this.a) / this.dur;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = () => this.version;

  private emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  enter() {
    if (this.on) return;
    const pl = this.player;
    pl.pause();
    this.before = { started: pl.started, p: pl.p };
    // La primera vez, el tramo de alrededor: del suceso de antes al de después (sin haber empezado, el día entero).
    if (!this.chosen) {
      this.chosen = true;
      const keys = pl.tl.keys;
      if (pl.live) {
        this.a = [...keys].reverse().find((k) => k <= pl.p + 1) ?? 0;
        this.b = keys.find((k) => k > this.a + MIN_SPAN) ?? pl.tl.total;
      } else {
        this.a = 0;
        this.b = pl.tl.total;
      }
    }
    this.on = true;
    this.framed = false;
    this.done = null;
    this.aim++;
    pl.show(this.b);
    this.emit();
  }

  exit() {
    if (!this.on) return;
    this.cancelWork();
    this.stopPreview();
    this.on = false;
    this.menu = null;
    this.hot = null;
    this.done = null;
    if (this.before) this.player.restore(this.before.started, this.before.p);
    this.emit();
  }

  /** Esc: la lista, lo que se está haciendo, el GIF hecho y, al final, el modo recorte. */
  escape() {
    if (this.menu) this.closeMenu();
    else if (this.work) this.cancelWork();
    else if (this.done) {
      this.done = null;
      this.stopPreview();
      this.emit();
    } else this.exit();
  }

  private changed() {
    this.done = null;
  }

  setHandle(h: 'a' | 'b', p: number) {
    if (h === 'a') this.a = clamp(p, 0, this.b - MIN_SPAN);
    else this.b = clamp(p, this.a + MIN_SPAN, this.player.tl.total);
    this.changed();
    this.player.show(h === 'a' ? this.a : this.b);
    this.emit();
  }

  setRange(a: number, b: number, show: 'a' | 'b') {
    const total = this.player.tl.total;
    if (b - a < MIN_SPAN) {
      if (show === 'b') b = Math.min(total, a + MIN_SPAN);
      else a = Math.max(0, b - MIN_SPAN);
    }
    this.a = clamp(a, 0, total);
    this.b = clamp(b, this.a, total);
    this.changed();
    this.player.show(show === 'a' ? this.a : this.b);
    this.emit();
  }

  /** Ya se eligió el tramo (se soltó el asa o se eligió en la lista): se vuelve a encuadrar. */
  aimAgain() {
    this.aim++;
    this.emit();
  }

  setDur(n: number) {
    this.dur = n;
    this.changed();
    this.emit();
  }

  setCam(c: GifCam) {
    this.cam = c;
    if (c === 'fix') this.framed = false;
    this.changed();
    this.aim++;
    this.emit();
  }

  setWidth(w: number) {
    this.width = w;
    this.changed();
    this.aim++;
    this.emit();
  }

  toggle(k: 'feed' | 'brand') {
    this[k] = !this[k];
    this.changed();
    this.emit();
  }

  setTitle(s: string) {
    if (s === this.title) return;
    this.title = s;
    this.changed();
    this.emit();
  }

  /** El jugador movió o acercó el mapa: con la cámara fija, ese es el encuadre del GIF. */
  touchFrame() {
    if (!this.on || this.cam !== 'fix' || this.framed) return;
    this.framed = true;
    this.emit();
  }

  /** «Encuadrar el tramo»: cámara fija y el tramo entero en el recuadro. */
  refit() {
    this.cam = 'fix';
    this.framed = false;
    this.changed();
    this.aim++;
    this.emit();
  }

  openMenu(h: 'a' | 'b') {
    this.stopPreview();
    this.menu = this.menu === h ? null : h;
    this.hot = null;
    this.emit();
  }

  closeMenu() {
    if (!this.menu) return;
    this.menu = null;
    this.hot = null;
    this.emit();
  }

  setHot(p: number | null) {
    if (this.hot === p) return;
    this.hot = p;
    this.emit();
  }

  // ---- «Ver»: el tramo en bucle, a la velocidad del GIF y quieto un momento al final ----

  togglePreview() {
    if (this.previewing) this.stopPreview();
    else this.startPreview();
  }

  startPreview() {
    if (this.work) return;
    const pl = this.player;
    this.menu = null;
    if (pl.p >= this.b - 0.5 || pl.p < this.a) {
      this.cut++;
      pl.show(this.a);
    }
    this.previewing = true;
    this.hold = 0;
    this.last = 0;
    cancelAnimationFrame(this.raf);
    const step = (now: number) => {
      if (!this.previewing) return;
      const dt = this.last ? Math.min(0.25, (now - this.last) / 1000) : 0;
      this.last = now;
      if (this.hold > 0) {
        this.hold -= dt;
        if (this.hold <= 0) {
          this.cut++;
          pl.show(this.a);
        }
      } else {
        const p = Math.min(this.b, pl.p + dt * this.speed);
        if (p >= this.b) this.hold = HOLD;
        pl.show(p);
      }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
    this.emit();
  }

  stopPreview() {
    if (!this.previewing) return;
    this.previewing = false;
    cancelAnimationFrame(this.raf);
    this.emit();
  }

  // ---- Hacerlo y guardarlo ----

  fileName() {
    const t0 = this.player.tl.clockOf(this.a);
    // (con título, el archivo se llama como él)
    const safe = (this.title.trim() || this.meta.file).replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'Arky';
    return `${safe}_${this.meta.date}_${two(Math.floor(t0 / 3600) % 24)}-${two(Math.floor((t0 % 3600) / 60))}.gif`;
  }

  async export(t: T) {
    const r = this.renderer;
    if (!r || this.work) return;
    this.stopPreview();
    this.menu = null;
    this.done = null;
    const token = ++this.token;
    const W = this.width;
    const H = this.height;
    const play = Math.max(1, Math.round(this.dur * FPS));
    const at = (i: number) => this.a + ((this.b - this.a) * i) / play;
    this.work = { i: 0, n: play + 1 };
    this.emit();
    try {
      const job = r.begin(W, H);
      const sample = await job.sample();
      if (token !== this.token) return;
      const first = await job.frame(at(0), 0);
      if (token !== this.token) return;
      const { colors, table, clear } = paletteOf([first.data, sample.data]);
      const enc = GIFEncoder();
      let shown: Uint8Array | null = null;
      for (let i = 0; i <= play; i++) {
        const img = i === 0 ? first : await job.frame(at(i), (i * 1000) / FPS);
        if (token !== this.token) return;
        const index = applyPalette(img.data, colors);
        // Lo que no cambia desde el fotograma de antes, transparente (se ve el de antes debajo).
        if (shown) {
          for (let k = 0; k < index.length; k++) {
            if (index[k] === shown[k]) index[k] = clear;
            else shown[k] = index[k];
          }
        } else shown = index.slice();
        // (los GIF van en centésimas: se reparten para que salgan FPS de media)
        const cs = i === play ? HOLD * 100 : Math.round(((i + 1) * 100) / FPS) - Math.round((i * 100) / FPS);
        enc.writeFrame(index, W, H, {
          palette: i === 0 ? table : undefined,
          delay: cs * 10,
          transparent: i > 0,
          transparentIndex: clear,
          dispose: 1,
          repeat: 0,
        });
        this.work = { i: i + 1, n: play + 1 };
        this.emit();
        await new Promise((res) => setTimeout(res, 0));
      }
      if (token !== this.token) return;
      enc.finish();
      this.work = null;
      this.done = { bytes: enc.bytes(), name: this.fileName() };
      this.emit();
      this.startPreview();
    } catch (err) {
      if (token !== this.token) return;
      this.work = null;
      this.emit();
      toast(t('huellas.replay.gif.failed', { error: err instanceof Error ? err.message : String(err) }), { ok: false, ms: 6000 });
    }
  }

  cancelWork() {
    if (!this.work) return;
    this.token++;
    this.work = null;
    this.player.show(this.b);
    this.emit();
  }

  async save(t: T) {
    const d = this.done;
    if (!d) return;
    const bridge = window.arky as Partial<typeof window.arky> | undefined;
    if (!bridge?.saveGif) {
      // (sin el puente de la app, como en la demo de la web: se descarga)
      const url = URL.createObjectURL(new Blob([d.bytes as BlobPart], { type: 'image/gif' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = d.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      this.exit();
      return;
    }
    const r = await bridge.saveGif(d.bytes, d.name);
    if (r.canceled) return;
    if (!r.ok || !r.path) {
      toast(t('huellas.replay.gif.saveFailed', { error: r.error || '' }), { ok: false, ms: 6000 });
      return;
    }
    const path = r.path;
    this.exit();
    toast(t('huellas.replay.gif.saved', { name: path.split(/[\\/]/).pop() || d.name }), {
      ms: 8000,
      action: bridge.showInFolder ? { label: t('huellas.replay.gif.showInFolder'), onClick: () => void bridge.showInFolder?.(path) } : undefined,
    });
  }

  dispose() {
    this.token++;
    this.previewing = false;
    cancelAnimationFrame(this.raf);
    this.listeners.clear();
  }
}

/** Vuelve a pintar el componente con cada cambio del modo recorte. */
export function useCut(cut: GifCut | null | undefined) {
  return useSyncExternalStore(cut ? cut.subscribe : noSub, cut ? cut.getVersion : zero);
}
const noSub = () => () => {};
const zero = () => 0;

// Los colores que siempre van en la paleta: las rayas, los mobs, las calaveras, el personaje y lo de encima.
const RESERVED: number[][] = [
  [255, 207, 74], [108, 192, 255], [228, 235, 247], [255, 93, 77], [244, 239, 226], [28, 16, 6], [255, 255, 255],
  [255, 74, 58], [91, 224, 91], [255, 74, 74], [255, 211, 74], [255, 246, 214], [243, 215, 154], [255, 216, 132],
  [255, 156, 143], [255, 154, 141], [242, 184, 75], [154, 164, 181], [233, 226, 207], [181, 173, 153], [16, 14, 10],
  [70, 12, 8], [12, 10, 8],
];

/** La paleta del GIF: los colores de las muestras (el mapa) más los reservados, y un hueco para lo transparente. */
function paletteOf(samples: Uint8ClampedArray[]): { colors: Palette; table: Palette; clear: number } {
  const all = new Uint8ClampedArray(samples.reduce((n, s) => n + s.length, 0));
  let o = 0;
  for (const s of samples) {
    all.set(s, o);
    o += s.length;
  }
  const colors = [...quantize(all, 255 - RESERVED.length), ...RESERVED];
  return { colors, table: [...colors, [0, 0, 0]], clear: colors.length };
}

/**
 * Lo que pesará, a ojo (antes de hacerlo): el primer fotograma entero y, después, lo que cambia. Con la cámara fija
 * cambian la raya, las marcas y la franja de abajo (crece con el ancho, no con el área: las rayas miden lo mismo en
 * px); siguiendo al personaje, casi todo. Medido con un día de ejemplo, 10 s: fija 0,7 MB (720) y
 * 1,0 MB (1080) un tramo de 23 min, 1,3 MB (720) el día entero; siguiendo, 27 MB (720).
 */
export function gifBytes(cut: GifCut, cam: GifCam = cut.cam) {
  const px = cut.width * cut.height;
  return px * 0.5 + cut.dur * FPS * (cam === 'fix' ? cut.width * 5 + 1200 : px * 0.6);
}

const fmtMB = (bytes: number, locale: string) =>
  `${(bytes / 1e6).toLocaleString(locale, { maximumFractionDigits: bytes < 1e7 ? 1 : 0, minimumFractionDigits: bytes < 1e7 ? 1 : 0 })} MB`;

function fmtSpan(t: T, sec: number) {
  if (sec < 60) return t('huellas.replay.gif.secs', { n: Math.max(1, Math.round(sec)) });
  const m = Math.round(sec / 60);
  if (m < 60) return t('huellas.replay.gif.mins', { n: m });
  return m % 60 ? t('huellas.replay.gif.hoursMins', { h: Math.floor(m / 60), m: m % 60 }) : t('huellas.replay.gif.hours', { h: m / 60 });
}

// ---------- Lo que el GIF lleva encima del mapa ----------

type Piece = { text: string; color?: string; bold?: boolean; small?: boolean };

/** Un texto partido por la variable mark (que va en su propio color). */
function around(t: T, k: TKey, vars: Record<string, string>, mark: string, color: string, bold = false): Piece[] {
  const [pre, ...rest] = t(k, { ...vars, [mark]: '\u0001' }).split('\u0001');
  return [{ text: pre }, { text: vars[mark], color, bold }, { text: rest.join('') }].filter((x) => x.text);
}

/** Los colores de las misiones, la experiencia y las profesiones (los mismos que encima del mapa y en replay.css). */
export const QUEST_GOLD = '#ffd100';
export const XP_COLOR = '#c8a6ff';
export const SKILL_BLUE = '#8fb8ff';
/** Cómo se dice lo recogido según cómo (minando, recogiendo hierbas, desollando o pescando). */
export const GATHER_KEY: Record<GatherKind, TKey> = {
  mine: 'huellas.replay.evMine',
  herb: 'huellas.replay.evHerb',
  skin: 'huellas.replay.evSkin',
  fish: 'huellas.replay.evFish',
};

/** Lo que dice un suceso (como la lista de abajo a la izquierda del repaso), en trozos de color. */
function eventPieces(t: T, e: ReplayEvent, tNow: number, locale: string): Piece[] {
  switch (e.kind) {
    case 'place':
      return [
        ...around(t, 'huellas.replay.evPlace', { place: e.place }, 'place', '#ffd884', true),
        ...(e.first ? [{ text: `  ${t('huellas.firstTag')}`, color: '#f2b84b', bold: true, small: true }] : []),
      ];
    case 'death':
      return [
        {
          text: e.by ? t('huellas.replay.evDeathBy', { cause: causeTitle(t, e.by), place: e.place }) : t('huellas.replay.evDeath', { place: e.place }),
          color: '#ff9a8d',
          bold: true,
        },
      ];
    case 'alive':
      return [{ text: t('huellas.replay.evAlive') }];
    case 'login':
      return [{ text: t('huellas.replay.evLogin') }];
    case 'logout':
      return [{ text: t('huellas.replay.evLogout') }];
    case 'kill': {
      const n = e.times.filter((x) => x <= tNow).length;
      const more = n > 1 ? [{ text: ` ×${n}` }] : [];
      return e.name ? [...around(t, 'huellas.map.killOne', { name: e.name }, 'name', '#ff9c8f'), ...more] : [{ text: t('huellas.map.killUnknown') }, ...more];
    }
    case 'pvp': {
      const lost = e.fight.result === 'L';
      const k = lost ? 'huellas.map.pvpLoss' : e.fight.result === 'P' ? 'huellas.map.pvpProbable' : 'huellas.map.pvpWin';
      return around(t, k, { name: e.fight.name }, 'name', lost ? '#ff7a6b' : '#ff9c8f', lost);
    }
    case 'quest': {
      const q = e.turnIn;
      return [
        { text: '? ', color: QUEST_GOLD, bold: true },
        ...(q.name ? around(t, 'huellas.replay.evQuest', { name: q.name }, 'name', QUEST_GOLD, true) : [{ text: t('huellas.replay.evQuestUnknown') }]),
        ...(q.xp > 0 ? [{ text: `  ${t('huellas.replay.xp', { n: q.xp.toLocaleString(locale) })}`, color: XP_COLOR, small: true }] : []),
      ];
    }
    case 'gather':
    case 'craft': {
      const n = sumUntil(e.parts, tNow);
      const k = e.kind === 'craft' ? 'huellas.replay.evCraft' : GATHER_KEY[e.how];
      return [...around(t, k, { item: e.item }, 'item', '#ffffff', true), ...(n > 1 ? [{ text: ` ×${n}` }] : [])];
    }
    case 'skill':
      return around(t, 'huellas.replay.evSkill', { skill: e.name, rank: String(rankUntil(e.ranks, tNow)) }, 'skill', SKILL_BLUE, true);
  }
}
const pieceFont = (p: Piece) => `${p.bold ? 600 : 500} ${p.small ? 10.5 : 12}px ${SANS}`;

/** Un texto que no pase de maxW (con «…» si no cabe). */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/**
 * Lo que el GIF lleva encima del mapa, en un lienzo de W × H (el del GIF, o el recuadro de la pantalla escalado):
 * arriba a la derecha el título y el día; abajo la hora y el sitio, los mobs y las muertes del tramo y la marca; encima de eso, los
 * últimos sucesos del tramo.
 */
export function drawGifOverlay(ctx: CanvasRenderingContext2D, cut: GifCut, p: number, W: number, H: number, t: T) {
  const tl = cut.player.tl;
  const tNow = tl.clockOf(p);
  const tA = tl.clockOf(cut.a);
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Arriba a la derecha: el título (si lo hay) y el día, como «Por los Baldíos, 30 de noviembre».
  const title = cut.title.trim();
  const when = cut.meta.when;
  if (title || when) {
    const TITLE = `700 12.5px ${SANS}`;
    const WHEN = title ? `500 11.5px ${SANS}` : `600 11.5px ${SANS}`;
    ctx.font = WHEN;
    const tail = title && when ? `, ${when}` : when;
    const ww = ctx.measureText(tail).width;
    ctx.font = TITLE;
    const name = title ? fitText(ctx, title, Math.max(40, W * 0.6 - ww)) : '';
    const nw = name ? ctx.measureText(name).width : 0;
    const bw = nw + ww + 18;
    ctx.fillStyle = 'rgba(16, 14, 10, 0.78)';
    ctx.beginPath();
    ctx.roundRect(W - 10 - bw, 10, bw, 23, 6);
    ctx.fill();
    let x = W - 10 - bw + 9;
    if (name) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText(name, x, 26);
      x += nw;
    }
    ctx.font = WHEN;
    ctx.fillStyle = title ? '#b5ad99' : '#efe6d2';
    ctx.fillText(tail, x, 26);
  }

  // La franja de abajo.
  const SH = 36;
  const grad = ctx.createLinearGradient(0, H - SH - 16, 0, H);
  grad.addColorStop(0, 'rgba(12, 10, 8, 0)');
  grad.addColorStop(0.42, 'rgba(12, 10, 8, 0.8)');
  grad.addColorStop(1, 'rgba(12, 10, 8, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, H - SH - 16, W, SH + 16);
  const base = H - 13;
  ctx.textAlign = 'right';
  let rx = W - 12;
  if (cut.brand) {
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillText('Arky', rx, base);
    rx -= ctx.measureText('Arky').width + 7;
    ctx.beginPath();
    ctx.arc(rx - 3.5, base - 4, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffcf4a';
    ctx.fill();
    rx -= 7 + 16;
  }
  // (el número en blanco y lo demás apagado, de derecha a izquierda)
  const count = (text: string) => {
    const m = /\d+/.exec(text);
    const parts = m ? [text.slice(0, m.index), m[0], text.slice(m.index + m[0].length)] : [text, '', ''];
    for (let i = 2; i >= 0; i--) {
      if (!parts[i]) continue;
      ctx.font = i === 1 ? `600 12.5px ${MONO}` : `500 11.5px ${SANS}`;
      ctx.fillStyle = i === 1 ? '#ffffff' : '#b5ad99';
      ctx.fillText(parts[i], rx, base);
      rx -= ctx.measureText(parts[i]).width;
    }
    rx -= 14;
  };
  const nd = tl.graves.filter((g) => g.t >= tA && g.t <= tNow).length;
  const nk = tl.kills.filter((k) => k.t >= tA && k.t <= tNow).length;
  count(nd === 1 ? t('huellas.replay.death') : t('huellas.replay.deaths', { n: nd }));
  count(nk === 1 ? t('huellas.replay.mob') : t('huellas.replay.mobs', { n: nk }));
  ctx.textAlign = 'left';
  ctx.font = `600 17px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clock(tNow), 12, base + 1);
  let x = 12 + ctx.measureText(clock(tNow)).width + 11;
  const stop = tl.placeAt(tNow);
  ctx.font = `600 13px ${SANS}`;
  ctx.fillStyle = '#f3d79a';
  const place = fitText(ctx, stop?.place ?? '', Math.max(0, rx - x));
  ctx.fillText(place, x, base);
  x += ctx.measureText(place).width + 8;
  const ghost = tl.posAt(p)?.mode === 'f';
  const extra = ghost ? t('huellas.replay.ghost') : stop?.zone && stop.zone !== stop.place ? stop.zone : '';
  if (extra && rx - x > 40) {
    ctx.font = `500 11.5px ${SANS}`;
    ctx.fillStyle = ghost ? '#c9d6ee' : '#9a927f';
    ctx.fillText(fitText(ctx, extra, rx - x), x, base);
  }

  // Encima de la franja: lo último que pasó en el tramo (hasta tres; las de antes, más apagadas).
  if (cut.feed) {
    const past = tl.events.filter((e) => e.t >= tA && e.t <= tNow).slice(-3);
    let y = H - SH - 10;
    for (let i = past.length - 1; i >= 0; i--) {
      const e = past[i];
      const pieces = eventPieces(t, e, tNow, cut.locale);
      ctx.font = `500 10.5px ${MONO}`;
      const tw = ctx.measureText(clock(e.t)).width;
      let cw = 8 + tw + 7;
      for (const pc of pieces) {
        ctx.font = pieceFont(pc);
        cw += ctx.measureText(pc.text).width;
      }
      cw = Math.min(cw + 8, W * 0.62);
      const bad = e.kind === 'death' || (e.kind === 'pvp' && e.fight.result === 'L');
      ctx.globalAlpha = [1, 0.78, 0.56][past.length - 1 - i];
      ctx.fillStyle = bad ? 'rgba(70, 12, 8, 0.88)' : 'rgba(16, 14, 10, 0.8)';
      ctx.beginPath();
      ctx.roundRect(10, y - 20, cw, 20, 6);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(10, y - 20, cw - 6, 20);
      ctx.clip();
      ctx.font = `500 10.5px ${MONO}`;
      ctx.fillStyle = '#9aa4b5';
      ctx.fillText(clock(e.t), 18, y - 6);
      let sx = 18 + tw + 7;
      for (const pc of pieces) {
        ctx.font = pieceFont(pc);
        ctx.fillStyle = pc.color || '#e9e2cf';
        ctx.fillText(pc.text, sx, y - 6);
        sx += ctx.measureText(pc.text).width;
      }
      ctx.restore();
      y -= 23;
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** El recuadro del GIF en el mapa de la pantalla (16:9, lo más grande que quepa; a la derecha, los botones). */
export function cutFrameRect(w: number, h: number) {
  const L = 16;
  const R = 52;
  const TOP = 28;
  const B = 16;
  const aw = Math.max(60, w - L - R);
  const ah = Math.max(40, h - TOP - B);
  let fw = aw;
  let fh = (fw * 9) / 16;
  if (fh > ah) {
    fh = ah;
    fw = (fh * 16) / 9;
  }
  return { x: Math.round(L + (aw - fw) / 2), y: Math.round(TOP + (ah - fh) / 2), w: Math.round(fw), h: Math.round(fh) };
}
export type FrameRect = ReturnType<typeof cutFrameRect>;

/** En la pantalla: fuera del recuadro, apagado; dentro, lo que lleva el GIF a su escala; el borde y qué es. */
export function drawCutFrame(ctx: CanvasRenderingContext2D, cut: GifCut, fr: FrameRect, w: number, h: number, t: T) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.rect(fr.x, fr.y, fr.w, fr.h);
  ctx.fillStyle = 'rgba(8, 10, 14, 0.64)';
  ctx.fill('evenodd');
  ctx.beginPath();
  ctx.rect(fr.x, fr.y, fr.w, fr.h);
  ctx.clip();
  ctx.translate(fr.x, fr.y);
  const k = fr.w / cut.width;
  ctx.scale(k, k);
  drawGifOverlay(ctx, cut, cut.player.p, cut.width, cut.height, t);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 207, 74, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(fr.x - 0.75, fr.y - 0.75, fr.w + 1.5, fr.h + 1.5);
  const label = cut.work
    ? t('huellas.replay.gif.frameWork')
    : cut.previewing
      ? t('huellas.replay.gif.framePreview')
      : t('huellas.replay.gif.frameLabel', { w: cut.width, h: cut.height });
  ctx.font = `600 10.5px ${MONO}`;
  ctx.textBaseline = 'alphabetic';
  const lw = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(255, 207, 74, 0.95)';
  ctx.beginPath();
  ctx.roundRect(fr.x - 0.75, fr.y - 19, lw, 18, [4, 4, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#1c1006';
  ctx.fillText(label, fr.x + 5.5, fr.y - 6);
  ctx.restore();
}

// ---------- La barra en el modo recorte ----------

const svg = (d: React.ReactNode, cls = 'i') => (
  <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);
const PLAY = <path d="M8 5.5v13l10.5-6.5Z" fill="currentColor" stroke="none" />;
const PAUSE = <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" />;
/** El icono de «Crear GIF»: un trozo de película. */
export const FILM = (
  <>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="M3 9h18M3 15h18M8 5v4M16 5v4M8 15v4M16 15v4" />
  </>
);
const SAVE = <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />;
const SKULL = (
  <svg className="sk" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 1.5a6 6 0 0 0-6 6c0 2 1 3.4 2.4 4.2V14h7.2v-2.3A5 5 0 0 0 14 7.5a6 6 0 0 0-6-6Z" />
    <circle cx="5.7" cy="7.6" r="1.4" />
    <circle cx="10.3" cy="7.6" r="1.4" />
  </svg>
);
function SnapIcon({ s }: { s: Snap }) {
  return (
    <span className={`rp-ico ${s.kind}`} aria-hidden="true">
      {s.kind === 'place' ? (
        <i />
      ) : s.kind === 'death' ? (
        SKULL
      ) : s.kind === 'login' ? (
        svg(<path d="M10 17l5-5-5-5M15 12H3M14 4h5v16h-5" />)
      ) : s.kind === 'start' ? (
        svg(<path d="M6 21V4h11l-2.5 4 2.5 4H6" />)
      ) : (
        svg(<rect x="6" y="6" width="12" height="12" rx="2" />)
      )}
    </span>
  );
}
const keepFocus = (e: React.MouseEvent) => e.preventDefault();
const snapAt = (cut: GifCut, p: number) => cut.snaps.find((s) => Math.abs(s.p - p) < 0.5) ?? null;

/** «Desde» o «Hasta»: el suceso en el que está el asa (o la hora y el sitio) y, al pulsarlo, la lista. */
function Pick({ cut, h }: { cut: GifCut; h: 'a' | 'b' }) {
  const t = useT();
  const list = useRef<HTMLDivElement>(null);
  const tl = cut.player.tl;
  const p = h === 'a' ? cut.a : cut.b;
  const s = snapAt(cut, p);
  const time = s ? s.t : tl.clockOf(p);
  const open = cut.menu === h;

  // Abierta: con el elegido a la vista; un clic fuera la cierra.
  useEffect(() => {
    if (!open) return;
    const el = list.current;
    const sel = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && sel) el.scrollTop = sel.offsetTop - el.clientHeight / 2 + sel.offsetHeight / 2;
    const down = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('.rp-pickw')) cut.closeMenu();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [open, cut]);

  return (
    <div className="rp-pickw">
      <button type="button" className="rp-pick" aria-haspopup="listbox" aria-expanded={open} onMouseDown={keepFocus} onClick={() => cut.openMenu(h)}>
        <span className="k">{t(h === 'a' ? 'huellas.replay.gif.from' : 'huellas.replay.gif.to')}</span>
        {s ? <SnapIcon s={s} /> : null}
        <time>{clock(time)}</time>
        <span className="ev">{s ? snapText(t, s) : (tl.placeAt(time)?.place ?? '')}</span>
        {svg(<path d="M6 15l6-6 6 6" />, 'i chev')}
      </button>
      {open ? (
        <div ref={list} className="rp-menu" role="listbox" aria-label={t(h === 'a' ? 'huellas.replay.gif.from' : 'huellas.replay.gif.to')} onPointerLeave={() => cut.setHot(null)}>
          {cut.snaps.map((it, i) => {
            const bad = h === 'a' ? it.p > cut.b - MIN_SPAN : it.p < cut.a + MIN_SPAN;
            return (
              <div key={i} className="rp-menu-it">
                {i === 1 || it.kind === 'end' ? <div className="sep" /> : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={Math.abs(it.p - p) < 0.5}
                  disabled={bad}
                  onMouseDown={keepFocus}
                  onPointerEnter={() => cut.setHot(it.p)}
                  onClick={() => {
                    cut.setHandle(h, it.p);
                    cut.closeMenu();
                    cut.aimAgain();
                  }}
                >
                  <SnapIcon s={it} />
                  <time>{clock(it.t)}</time>
                  <span className="tx">{snapText(t, it)}</span>
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** Las dos filas de la barra en el modo recorte: qué tramo y cómo. */
export function GifBar({ cut }: { cut: GifCut }) {
  useCut(cut);
  const t = useT();
  const lang = useLang();
  const locale = lang === 'es' ? 'es-ES' : 'en-US';
  const bytes = gifBytes(cut);
  const heavy = bytes > 8e6;
  const see = cut.previewing ? t('huellas.replay.gif.stop') : t('huellas.replay.gif.see');
  return (
    <div className="rp-gif">
      <div className="rp-row">
        <button type="button" className="rp-see" data-tip={t('huellas.replay.gif.seeTip')} onMouseDown={keepFocus} onClick={() => cut.togglePreview()}>
          {svg(cut.previewing ? PAUSE : PLAY)}
          {see}
        </button>
        <Pick cut={cut} h="a" />
        {svg(<path d="M5 12h14M13 6l6 6-6 6" />, 'i rp-arrow')}
        <Pick cut={cut} h="b" />
        <span className="rp-sum" data-tip={t('huellas.replay.gif.perSecond', { span: fmtSpan(t, cut.speed) })}>
          {t('huellas.replay.gif.sum', { span: fmtSpan(t, cut.b - cut.a), secs: cut.dur })}
        </span>
        <div className="rp-acts">
          <button type="button" className="rp-quiet" data-tip={t('huellas.replay.gif.cancelTip')} onMouseDown={keepFocus} onClick={() => cut.exit()}>
            {t('huellas.replay.gif.cancel')}
          </button>
          <button type="button" className="rp-go" onMouseDown={keepFocus} onClick={() => void cut.export(t)}>
            {svg(FILM)}
            {t('huellas.replay.gif.export')}
          </button>
        </div>
      </div>
      <div className="rp-row">
        <div className="rp-opt">
          {t('huellas.replay.gif.duration')}
          <Seg
            className="mono"
            ariaLabel={t('huellas.replay.gif.duration')}
            value={String(cut.dur) as (typeof DURS)[number]}
            options={DURS.map((v) => ({ value: v, label: t('huellas.replay.gif.secs', { n: v }) }))}
            onChange={(v) => cut.setDur(Number(v))}
          />
        </div>
        <div className="rp-opt">
          {t('huellas.replay.gif.camera')}
          <Seg<GifCam>
            ariaLabel={t('huellas.replay.gif.camera')}
            value={cut.cam}
            options={[
              { value: 'fix', label: t('huellas.replay.gif.fixed'), tip: t('huellas.replay.gif.fixedTip') },
              { value: 'follow', label: t('huellas.replay.follow'), tip: t('huellas.replay.gif.followTip') },
            ]}
            onChange={(v) => cut.setCam(v)}
          />
        </div>
        <div className="rp-opt">
          {t('huellas.replay.gif.width')}
          <Seg
            className="mono"
            ariaLabel={t('huellas.replay.gif.width')}
            value={String(cut.width) as (typeof WIDTHS)[number]}
            options={WIDTHS.map((v) => ({ value: v, label: v, tip: t('huellas.replay.gif.widthTip', { w: v, h: Math.round((Number(v) * 9) / 16) }) }))}
            onChange={(v) => cut.setWidth(Number(v))}
          />
        </div>
        <button type="button" className="rp-follow" aria-pressed={cut.feed} data-tip={t('huellas.replay.gif.eventsTip')} onMouseDown={keepFocus} onClick={() => cut.toggle('feed')}>
          {t('huellas.replay.gif.events')}
        </button>
        <button type="button" className="rp-follow" aria-pressed={cut.brand} data-tip={t('huellas.replay.gif.brandTip')} onMouseDown={keepFocus} onClick={() => cut.toggle('brand')}>
          {t('huellas.replay.gif.brand')}
        </button>
        <input
          className="rp-title"
          type="text"
          value={cut.title}
          maxLength={60}
          spellCheck={false}
          placeholder={t('huellas.replay.gif.titlePlaceholder')}
          aria-label={t('huellas.replay.gif.title')}
          data-tip={t('huellas.replay.gif.titleTip')}
          onChange={(e) => cut.setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <span className="grow" />
        <span
          className={`rp-weight ${heavy ? 'heavy' : ''}`}
          data-tip={
            cut.cam === 'fix'
              ? t('huellas.replay.gif.weightTipFixed')
              : t('huellas.replay.gif.weightTipFollow', { size: fmtMB(gifBytes(cut, 'fix'), locale) })
          }
        >
          {t(heavy ? 'huellas.replay.gif.weightHeavy' : 'huellas.replay.gif.weight', { size: fmtMB(bytes, locale) })}
        </span>
      </div>
    </div>
  );
}

/** «Crear GIF», en la cabecera del mapa grande junto a la X: entra en el modo recorte y, dentro de él, sale. */
export function GifHeadButton({ cut }: { cut: GifCut }) {
  useCut(cut);
  const t = useT();
  return (
    <button
      type="button"
      className="gif-head"
      aria-pressed={cut.on}
      disabled={!!cut.work}
      data-tip={t(cut.on ? 'huellas.replay.gif.cancelTip' : 'huellas.replay.gif.tip')}
      onMouseDown={keepFocus}
      onClick={() => (cut.on ? cut.exit() : cut.enter())}
    >
      {svg(FILM)}
      {t('huellas.replay.gif.button')}
    </button>
  );
}

/** Encima del recuadro: haciéndolo (con su progreso) y ya hecho (guardarlo o volver). */
export function GifCard({ cut, fr }: { cut: GifCut; fr: FrameRect }) {
  useCut(cut);
  const t = useT();
  const lang = useLang();
  if (!cut.work && !cut.done) return null;
  const style = { left: fr.x + fr.w / 2, top: fr.y + fr.h - 14 };
  if (cut.work) {
    return (
      <div className="gif-card" style={style} role="status">
        <h4>{t('huellas.replay.gif.working')}</h4>
        <div className="bar">
          <i style={{ width: `${(cut.work.i / cut.work.n) * 100}%` }} />
        </div>
        <div className="row">
          <span className="grow">{t('huellas.replay.gif.frames', { i: cut.work.i, n: cut.work.n })}</span>
          <button type="button" className="rp-quiet" onClick={() => cut.cancelWork()}>
            {t('huellas.replay.gif.cancel')}
          </button>
        </div>
      </div>
    );
  }
  const d = cut.done!;
  return (
    <div className="gif-card" style={style} role="dialog" aria-label={t('huellas.replay.gif.done')}>
      <h4>{t('huellas.replay.gif.done')}</h4>
      <p>
        {t('huellas.replay.gif.doneInfo', {
          secs: cut.dur,
          w: cut.width,
          h: cut.height,
          size: fmtMB(d.bytes.length, lang === 'es' ? 'es-ES' : 'en-US'),
        })}
      </p>
      <div className="row">
        <button type="button" className="rp-quiet" onClick={() => cut.escape()}>
          {t('huellas.replay.gif.back')}
        </button>
        <button type="button" className="rp-go" data-tip={t('huellas.replay.gif.saveTip')} onClick={() => void cut.save(t)}>
          {svg(SAVE)}
          {t('huellas.replay.gif.save')}
        </button>
      </div>
    </div>
  );
}
