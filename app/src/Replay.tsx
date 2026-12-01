// El repaso del día en el mapa grande del Diario, como un vídeo: el reproductor (Player), la barra de abajo con la
// línea del tiempo (ReplayBar) y lo último que pasó encima del mapa (ReplayFeed). La hora de cada punto y los sucesos
// salen de replayTimeline.ts; el dibujo del mapa en cada momento, de TrailMap.tsx.
//
// Al abrir el mapa en grande se ve como siempre (el día entero); con ▶ el día empieza desde el principio, la raya se
// va dibujando, los mobs y las muertes salen en su momento y la cámara sigue al personaje (botón Seguir).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Seg from './Seg';
import { causeTitle } from './deaths';
import { useLang, useT, type T } from './i18n';
import { rankUntil, sumUntil, type ReplayEvent, type Timeline } from './replayTimeline';
import { FILM, GATHER_KEY, GifBar, snapText, useCut, type GifCut, type Snap } from './ReplayGif';
import './replay.css';

const SPEEDS = ['30', '60', '120', '300'] as const;
type Speed = (typeof SPEEDS)[number];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const clock = (s: number) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;

/** El reproductor: el segundo jugado que se ve (p), si va solo, a qué velocidad y si la cámara sigue al personaje. */
export class Player {
  readonly tl: Timeline;
  /** Segundo jugado que se ve (con el día entero, el final). */
  p: number;
  playing = false;
  /** Aún no se ha tocado nada: se ve el día entero, como siempre. */
  started = false;
  /** Segundos del día por cada segundo de repaso. */
  speed = 120;
  follow = true;
  /** Sube cada vez que la cámara tiene que ir al personaje (al empezar, al saltar, al volver a seguir). */
  cue = 0;
  private version = 0;
  private listeners = new Set<() => void>();
  private raf = 0;
  private last = 0;

  constructor(tl: Timeline) {
    this.tl = tl;
    this.p = tl.total;
  }

  /** Repasando (no se ve el día entero). */
  get live() {
    return this.started && this.p < this.tl.total;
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

  toggle() {
    if (this.playing) return this.pause();
    if (!this.live) {
      this.started = true;
      this.p = 0;
      this.cue++;
    } else if (this.follow) this.cue++;
    this.playing = true;
    this.last = 0;
    const step = (now: number) => {
      if (!this.playing) return;
      const dt = this.last ? Math.min(0.25, (now - this.last) / 1000) : 0;
      this.last = now;
      this.p = Math.min(this.tl.total, this.p + dt * this.speed);
      if (this.p >= this.tl.total) this.playing = false;
      this.emit();
      if (this.playing) this.raf = requestAnimationFrame(step);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(step);
    this.emit();
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.emit();
  }

  seek(p: number) {
    const first = !this.started;
    this.started = true;
    this.p = clamp(p, 0, this.tl.total);
    if (first && this.follow) this.cue++;
    this.emit();
  }

  /** Al sitio nuevo, la muerte o la vuelta al juego de antes (-1) o de después (1). */
  jump(dir: 1 | -1) {
    // (sin haber empezado, ⏭ va al principio del día y ⏮ a lo último que pasó; ⏮ justo después de uno, al de antes)
    const cur = this.live ? this.p : dir > 0 ? -2 : this.tl.total + 3 * this.speed;
    const keys = this.tl.keys;
    const target = dir < 0 ? ([...keys].reverse().find((k) => k < cur - 3 * this.speed) ?? 0) : keys.find((k) => k > cur + 1);
    if (target === undefined) return;
    this.started = true;
    this.p = target;
    if (this.follow) this.cue++;
    this.emit();
  }

  setSpeed(k: number) {
    this.speed = k;
    this.emit();
  }

  /** Pone el momento p sin más (el modo recorte del GIF lo mueve así: las asas, «Ver»). */
  show(p: number) {
    this.started = true;
    this.p = clamp(p, 0, this.tl.total);
    this.emit();
  }

  /** Vuelve a como estaba (al salir del modo recorte). */
  restore(started: boolean, p: number) {
    this.started = started;
    this.p = clamp(p, 0, this.tl.total);
    this.emit();
  }

  setFollow(on: boolean) {
    if (this.follow === on) return;
    this.follow = on;
    if (on && this.live) this.cue++;
    this.emit();
  }

  dispose() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.listeners.clear();
  }
}

/** Vuelve a pintar el componente con cada cambio del reproductor. */
export function usePlayer(player: Player) {
  return useSyncExternalStore(player.subscribe, player.getVersion);
}

/** Cuántos de una lista ordenada por t van hasta t (incluido). */
function countUntil(list: { t: number }[], t: number) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Un texto con una parte resaltada: la variable que se diga va en su propio elemento (un sitio, un mob...). */
function Rich({ t, k, vars, mark, cls }: { t: T; k: Parameters<T>[0]; vars: Record<string, string>; mark: string; cls: string }) {
  const parts = t(k, { ...vars, [mark]: '\u0001' }).split('\u0001');
  return (
    <span>
      {parts[0]}
      <span className={cls}>{vars[mark]}</span>
      {parts.slice(1).join('')}
    </span>
  );
}

function EventText({ e, tNow, t, locale }: { e: ReplayEvent; tNow: number; t: T; locale: string }) {
  switch (e.kind) {
    case 'quest':
      return (
        <span>
          <b className="rp-q" aria-hidden="true">
            ?
          </b>
          {e.turnIn.name ? (
            <Rich t={t} k="huellas.replay.evQuest" vars={{ name: e.turnIn.name }} mark="name" cls="qt" />
          ) : (
            <span>{t('huellas.replay.evQuestUnknown')}</span>
          )}
          {e.turnIn.xp > 0 ? <span className="xp">{t('huellas.replay.xp', { n: e.turnIn.xp.toLocaleString(locale) })}</span> : null}
        </span>
      );
    case 'gather':
    case 'craft': {
      const n = sumUntil(e.parts, tNow);
      return (
        <span>
          <Rich t={t} k={e.kind === 'craft' ? 'huellas.replay.evCraft' : GATHER_KEY[e.how]} vars={{ item: e.item }} mark="item" cls="it" />
          {n > 1 ? ` ×${n}` : ''}
        </span>
      );
    }
    case 'skill':
      return <Rich t={t} k="huellas.replay.evSkill" vars={{ skill: e.name, rank: String(rankUntil(e.ranks, tNow)) }} mark="skill" cls="sk" />;
    case 'place':
      return (
        <>
          <Rich t={t} k="huellas.replay.evPlace" vars={{ place: e.place }} mark="place" cls="pl" />
          {e.first ? <span className="new">{t('huellas.firstTag')}</span> : null}
        </>
      );
    case 'death':
      return e.by ? (
        <b className="dead">{t('huellas.replay.evDeathBy', { cause: causeTitle(t, e.by), place: e.place })}</b>
      ) : (
        <b className="dead">{t('huellas.replay.evDeath', { place: e.place })}</b>
      );
    case 'alive':
      return <span>{t('huellas.replay.evAlive')}</span>;
    case 'login':
      return <span>{t('huellas.replay.evLogin')}</span>;
    case 'logout':
      return <span>{t('huellas.replay.evLogout')}</span>;
    case 'kill': {
      const n = countUntil(e.times.map((x) => ({ t: x })), tNow);
      if (!e.name) return <span>{t('huellas.map.killUnknown')}{n > 1 ? ` ×${n}` : ''}</span>;
      return (
        <span>
          <Rich t={t} k="huellas.map.killOne" vars={{ name: e.name }} mark="name" cls="mob" />
          {n > 1 ? ` ×${n}` : ''}
        </span>
      );
    }
    case 'pvp': {
      const k = e.fight.result === 'L' ? 'huellas.map.pvpLoss' : e.fight.result === 'P' ? 'huellas.map.pvpProbable' : 'huellas.map.pvpWin';
      return <Rich t={t} k={k} vars={{ name: e.fight.name }} mark="name" cls={e.fight.result === 'L' ? 'foe' : 'mob'} />;
    }
  }
}

/** Lo último que pasó, encima del mapa abajo a la izquierda (como el chat del juego): hasta cuatro, las de antes más apagadas. */
export function ReplayFeed({ player }: { player: Player }) {
  usePlayer(player);
  const t = useT();
  const locale = useLang() === 'es' ? 'es-ES' : 'en-US';
  if (!player.live) return null;
  const tl = player.tl;
  const tNow = tl.clockOf(player.p);
  const upto = countUntil(tl.events, tNow);
  const from = Math.max(0, upto - 4);
  const shown = tl.events.slice(from, upto);
  return (
    <div className="rp-feed" aria-live="polite">
      {shown.map((e, i) => (
        <div key={from + i} className={`rp-ev ${e.kind === 'death' || (e.kind === 'pvp' && e.fight.result === 'L') ? 'death' : ''}`} style={{ opacity: [0.5, 0.68, 0.84, 1][4 - shown.length + i] }}>
          <time>{clock(e.t)}</time>
          <EventText e={e} tNow={tNow} t={t} locale={locale} />
        </div>
      ))}
    </div>
  );
}

// Iconos de la barra (trazo y relleno, 24×24).
const PLAY = <path d="M8 5.5v13l10.5-6.5Z" fill="currentColor" stroke="none" />;
const PAUSE = <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" />;
const PREV = <path d="M6 5v14M18 6l-9 6 9 6Z" />;
const NEXT = <path d="M18 5v14M6 6l9 6-9 6Z" />;
const PIN = (
  <>
    <path d="M12 21s-6.5-5.8-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15.2 12 21 12 21Z" />
    <circle cx="12" cy="9.8" r="2.3" />
  </>
);
const AIM = (
  <>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
  </>
);
const svg = (d: React.ReactNode) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);
// (los botones de la barra no se quedan con el foco: así Espacio sigue siendo «reproducir» después de pulsarlos)
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/**
 * La línea del tiempo: solo lo jugado, con los mobs de cada momento, los sitios nuevos, las muertes y los huecos. En el
 * modo recorte del GIF (cut.on), con el tramo: dos asas que se pegan a los sucesos (con Alt, no), arrastrando en la
 * línea se marca uno nuevo y un clic lleva allí el asa más cercana.
 */
function Track({ player, cut }: { player: Player; cut?: GifCut }) {
  const t = useT();
  const tl = player.tl;
  const wrap = useRef<HTMLDivElement>(null);
  const hist = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<{ x: number; text: string } | null>(null);
  const [drag, setDrag] = useState(false);
  const [lit, setLit] = useState<number | null>(null); // el suceso al que se pegaría el asa
  const grab = useRef<{ h: 'a' | 'b' | 'new'; x0: number; from: number; moved: boolean } | null>(null);
  const crop = cut?.on ? cut : null;
  const p = crop || player.live ? player.p : tl.total;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Cuántos mobs cayeron en cada trozo del día: lo más movido se ve de un vistazo.
  const bins = useMemo(() => {
    const n = Math.max(10, Math.floor(width / 4));
    const counts = new Array<number>(n).fill(0);
    for (const k of tl.kills) counts[Math.min(n - 1, Math.floor((tl.playedOf(k.t) / tl.total) * n))]++;
    return counts;
  }, [tl, width]);

  useEffect(() => {
    const c = hist.current;
    if (!c || !width) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const max = Math.max(1, ...bins);
    const cut = (p / tl.total) * w;
    bins.forEach((n, i) => {
      if (!n) return;
      const bh = Math.max(2, Math.sqrt(n / max) * h);
      const x = (i / bins.length) * w;
      ctx.fillStyle = x < cut ? 'rgba(255, 93, 77, 0.75)' : 'rgba(255, 93, 77, 0.28)';
      ctx.fillRect(x + 0.5, h - bh, w / bins.length - 1, bh);
    });
  }, [bins, p, tl, width]);

  const pct = (q: number) => `${(q / tl.total) * 100}%`;
  const gaps = tl.sessions.slice(1).map(([a], i) => ({ p: tl.playedOf(a), from: tl.sessions[i][1], to: a }));
  const marks = tl.events.filter((e) => (e.kind === 'place' && e.first) || e.kind === 'death');

  const at = (clientX: number) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: clamp(clientX - r.left, 0, r.width), q: clamp((clientX - r.left) / r.width, 0, 1) * tl.total, w: r.width };
  };
  const describe = (clientX: number, snap?: Snap | null) => {
    const { x, q, w } = at(clientX);
    const near = (k: number) => Math.abs((k / tl.total) * w - x) <= 6;
    const ev = marks.find((e) => near(e.p));
    const gap = gaps.find((g) => near(g.p));
    const time = tl.clockOf(q);
    let text = `${clock(time)} ${tl.placeAt(time)?.place ?? ''}`;
    if (snap) text = `${clock(snap.t)} ${snapText(t, snap)}`;
    else if (snap === null) {
      /* (en el modo recorte, sin suceso: la hora y el sitio) */
    } else if (ev?.kind === 'death') text = `${clock(ev.t)} ${ev.by ? `${causeTitle(t, ev.by)}, ${ev.place}` : t('huellas.replay.evDeath', { place: ev.place })}`;
    else if (ev?.kind === 'place') text = `${clock(ev.t)} ${ev.place}: ${t('huellas.firstTag')}`;
    else if (gap) text = t('huellas.replay.gap', { a: clock(gap.from), b: clock(gap.to) });
    setHover({ x, text });
  };

  // Modo recorte: el momento bajo el ratón, pegado al suceso que haya a menos de 8 px (con Alt, sin pegarse).
  const snapOf = (e: React.PointerEvent) => {
    const { q, w } = at(e.clientX);
    if (!crop || e.altKey) return { q, s: null };
    let best: { d: number; s: Snap } | null = null;
    for (const s of crop.snaps) {
      const d = Math.abs(((s.p - q) / tl.total) * w);
      if (d <= 8 && (!best || d < best.d)) best = { d, s };
    }
    return best ? { q: best.s.p, s: best.s } : { q, s: null };
  };
  /** El asa bajo el ratón (a 9 px o menos), si hay. */
  const handleNear = (clientX: number): 'a' | 'b' | null => {
    if (!crop) return null;
    const { x, w } = at(clientX);
    const xa = (crop.a / tl.total) * w;
    const da = Math.abs(x - xa);
    const db = Math.abs(x - (crop.b / tl.total) * w);
    if (Math.min(da, db) > 9) return null;
    return da < db || (da === db && x <= xa) ? 'a' : 'b';
  };
  const isLit = (q: number) => crop !== null && (q === lit || q === crop.hot);
  const g = grab.current;

  return (
    <div
      ref={wrap}
      className={`rp-track ${drag ? 'drag' : ''}`}
      role="slider"
      tabIndex={-1}
      aria-label={t('huellas.replay.slider')}
      aria-valuemin={0}
      aria-valuemax={Math.round(tl.total)}
      aria-valuenow={Math.round(p)}
      aria-valuetext={clock(tl.clockOf(p))}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(true);
        if (!crop) return player.seek(at(e.clientX).q);
        crop.stopPreview();
        crop.closeMenu();
        grab.current = { h: handleNear(e.clientX) ?? 'new', x0: e.clientX, from: snapOf(e).q, moved: false };
      }}
      onPointerMove={(e) => {
        if (!crop) {
          describe(e.clientX);
          if (drag) player.seek(at(e.clientX).q);
          return;
        }
        const sp = snapOf(e);
        describe(e.clientX, sp.s);
        setLit(sp.s ? sp.s.p : null);
        const gr = grab.current;
        if (!gr) return;
        if (gr.h === 'new') {
          if (!gr.moved && Math.abs(e.clientX - gr.x0) < 4) return;
          gr.moved = true;
          crop.setRange(Math.min(gr.from, sp.q), Math.max(gr.from, sp.q), sp.q >= gr.from ? 'b' : 'a');
        } else {
          gr.moved = true;
          crop.setHandle(gr.h, sp.q);
        }
      }}
      onPointerUp={() => {
        setDrag(false);
        const gr = grab.current;
        if (!crop || !gr) return;
        grab.current = null;
        // Un clic sin arrastrar: el asa más cercana va ahí.
        if (gr.h === 'new' && !gr.moved) crop.setHandle(Math.abs(gr.from - crop.a) <= Math.abs(gr.from - crop.b) ? 'a' : 'b', gr.from);
        crop.aimAgain();
      }}
      onPointerCancel={() => {
        setDrag(false);
        grab.current = null;
      }}
      onPointerLeave={() => {
        if (drag) return;
        setHover(null);
        setLit(null);
      }}
    >
      <canvas ref={hist} className="rp-hist" />
      <div className="rp-rail">
        <div className="rp-fill" style={crop ? { marginLeft: pct(crop.a), width: pct(p - crop.a) } : { width: pct(p) }} />
      </div>
      {crop ? <div className="rp-band" style={{ left: pct(crop.a), width: pct(crop.b - crop.a) }} /> : null}
      {gaps.map((gp) => (
        <div key={gp.p} className={`rp-gap ${isLit(gp.p) ? 'snap' : ''}`} style={{ left: pct(gp.p) }} />
      ))}
      {marks.map((e, i) =>
        e.kind === 'death' ? (
          <svg key={i} className={`rp-mk death ${isLit(e.p) ? 'snap' : ''}`} style={{ left: pct(e.p) }} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 1.5a6 6 0 0 0-6 6c0 2 1 3.4 2.4 4.2V14h7.2v-2.3A5 5 0 0 0 14 7.5a6 6 0 0 0-6-6Z" />
            <circle cx="5.7" cy="7.6" r="1.4" />
            <circle cx="10.3" cy="7.6" r="1.4" />
          </svg>
        ) : (
          <i key={i} className={`rp-mk first ${isLit(e.p) ? 'snap' : ''}`} style={{ left: pct(e.p) }} />
        ),
      )}
      {crop ? (
        <>
          <div className="rp-shade l" style={{ width: `calc(${pct(crop.a)} + 7px)` }} />
          <div className="rp-shade r" style={{ width: `calc(${pct(tl.total - crop.b)} + 7px)` }} />
        </>
      ) : null}
      <i className="rp-thumb" style={{ left: pct(p) }} />
      {crop
        ? (['a', 'b'] as const).map((h) => {
            const q = h === 'a' ? crop.a : crop.b;
            const edge = h === 'a' ? (q / tl.total) * width < 46 : (1 - q / tl.total) * width < 46;
            return (
              <div
                key={h}
                className={`rp-hd ${h} ${edge ? 'flip' : ''} ${g?.h === h ? 'on' : ''}`}
                style={{ left: pct(q) }}
                aria-label={t(h === 'a' ? 'huellas.replay.gif.from' : 'huellas.replay.gif.to')}
              >
                <span>{clock(tl.clockOf(q))}</span>
              </div>
            );
          })
        : null}
      {hover ? (
        <div className="rp-hover" style={{ left: hover.x }}>
          {hover.text}
        </div>
      ) : null}
    </div>
  );
}

/** La barra de abajo del mapa grande: la línea del tiempo y los controles (en el modo recorte del GIF, los suyos). */
export function ReplayBar({ player, cut }: { player: Player; cut?: GifCut }) {
  usePlayer(player);
  useCut(cut);
  const t = useT();
  const lang = useLang();
  const locale = lang === 'es' ? 'es-ES' : 'en-US';
  const tl = player.tl;
  const live = player.live;
  const p = live ? player.p : tl.total;
  const tNow = tl.clockOf(p);
  const here = live ? tl.posAt(p) : null;

  // Espacio, ← y → (no si se está escribiendo; Esc lo atiende el mapa). Lo que tuviera el foco en la app de
  // detrás (el cuadro del chat) lo suelta: si no, Espacio escribiría allí.
  useEffect(() => {
    const a = document.activeElement as HTMLElement | null;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.closest('.h-map-big')) a.blur();
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      // (en el modo recorte, Espacio es «Ver» y las flechas no hacen nada)
      if (cut?.on) {
        if (e.key === ' ' && !(el && el.tagName === 'BUTTON')) {
          e.preventDefault();
          if (!cut.work) cut.togglePreview();
        }
        return;
      }
      if (e.key === ' ' && !(el && el.tagName === 'BUTTON')) {
        e.preventDefault();
        player.toggle();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        player.jump(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [player, cut]);

  if (cut?.on) {
    return (
      <div className={`rp-bar gif ${cut.work ? 'busy' : ''}`}>
        <Track player={player} cut={cut} />
        <GifBar cut={cut} />
      </div>
    );
  }

  const stop = tl.placeAt(tNow);
  const nk = live ? countUntil(tl.kills, tNow) : tl.kills.length;
  const nd = live ? countUntil(tl.graves, tNow) : tl.graves.length;
  const meters = here && tl.length > 0 ? (here.u / tl.length) * tl.meters : tl.meters;
  const km = meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km`;
  const end = tl.sessions[tl.sessions.length - 1][1];
  const playTip = player.playing ? t('huellas.replay.pause') : live ? t('huellas.replay.resume') : t('huellas.replay.play');

  return (
    <div className="rp-bar">
      <Track player={player} />
      <div className="rp-ctl">
        <div className="rp-btns">
          <button type="button" className="ib" aria-label={t('huellas.replay.prev')} data-tip={t('huellas.replay.prev')} onMouseDown={keepFocus} onClick={() => player.jump(-1)}>
            {svg(PREV)}
          </button>
          <button type="button" className="ib rp-play" aria-label={playTip} data-tip={playTip} onMouseDown={keepFocus} onClick={() => player.toggle()}>
            {svg(player.playing ? PAUSE : PLAY)}
          </button>
          <button type="button" className="ib" aria-label={t('huellas.replay.next')} data-tip={t('huellas.replay.next')} onMouseDown={keepFocus} onClick={() => player.jump(1)}>
            {svg(NEXT)}
          </button>
        </div>
        <div className="rp-clock">
          <b>{clock(tNow)}</b>
          <span>/ {clock(end)}</span>
          {!tl.exact ? (
            <em className="rp-approx" data-tip={t('huellas.replay.approxTip')}>
              {t('huellas.replay.approx')}
            </em>
          ) : null}
        </div>
        <div className="rp-place">
          {live ? (
            <>
              {svg(PIN)}
              <b>{stop?.place ?? ''}</b>
              {stop?.zone && stop.zone !== stop.place ? <span>{stop.zone}</span> : null}
              {stop?.first ? <span className="new">{t('huellas.firstTag')}</span> : null}
              {here?.mode === 'f' ? <span className="ghost">{t('huellas.replay.ghost')}</span> : null}
            </>
          ) : (
            <>
              {svg(PLAY)}
              <span>{t('huellas.replay.hint', { time: clock(tl.sessions[0][0]) })}</span>
            </>
          )}
        </div>
        <div className="rp-stats">
          <span>{nk === 1 ? t('huellas.replay.mob') : t('huellas.replay.mobs', { n: nk })}</span>
          <span>{nd === 1 ? t('huellas.replay.death') : t('huellas.replay.deaths', { n: nd })}</span>
          <span>{km}</span>
        </div>
        <Seg<Speed>
          className="rp-speed"
          ariaLabel={t('huellas.replay.speed')}
          value={String(player.speed) as Speed}
          options={SPEEDS.map((k) => ({ value: k, label: `×${k}`, tip: t(`huellas.replay.speed${k}`) }))}
          onChange={(k) => player.setSpeed(Number(k))}
        />
        <button
          type="button"
          className="rp-follow"
          aria-pressed={player.follow}
          data-tip={t('huellas.replay.followTip')}
          onMouseDown={keepFocus}
          onClick={() => player.setFollow(!player.follow)}
        >
          {svg(AIM)}
          {t('huellas.replay.follow')}
        </button>
        {cut ? (
          <button type="button" className="rp-follow rp-gifbtn" data-tip={t('huellas.replay.gif.tip')} onMouseDown={keepFocus} onClick={() => cut.enter()}>
            {svg(FILM)}
            {t('huellas.replay.gif.button')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
