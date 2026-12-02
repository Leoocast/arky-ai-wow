import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { Coins } from './prices';
import Seg from './Seg';
import { blowText, causeTitle } from './deaths';
import TrailMap, { type MapHere, type MapTip } from './TrailMap';
import { decodeKills } from './trail';
import { Ico } from './WowIcon';
import { useLang, useT, type Lang, type T, type TKey } from './i18n';
import type { HuellasDay, HuellasMeters, HuellasStop, HuellasSummary } from './types';

// Huellas: lo que haces cada día en el juego (addon 1.0.4). El panel enseña un día, con un calendario
// para elegir otro. Dónde estuviste se ve en el mapa del mundo de OpenMap con tus rayas (addon 1.0.4, TrailMap.tsx)
// o como lista de sitios.
// La app solo recibe los datos al hacer /reload, al cerrar sesión o con /arky sync: lo que entra en cada
// sincronización se marca como «Nuevo desde el último /reload».

export const MODES = ['pie', 'montura', 'vuelo', 'nado', 'fantasma'] as const;
export type Mode = (typeof MODES)[number];
const MODE_COLOR: Record<Mode, string> = { pie: '#e8a04f', montura: '#b48cff', vuelo: '#5ab4ff', nado: '#35cdbf', fantasma: '#c3cfe2' };

/* ---------- Formatos ---------- */

const localeOf = (lang: Lang) => (lang === 'es' ? 'es-ES' : 'en-US');
export const fmtNum = (n: number, lang: Lang) => Math.round(n).toLocaleString(localeOf(lang));
export function fmtKm(m: number, lang: Lang) {
  if (m < 1000) return `${fmtNum(m, lang)} m`;
  const km = m / 1000;
  return `${km.toLocaleString(localeOf(lang), { maximumFractionDigits: km >= 100 ? 0 : 1 })} km`;
}
export function fmtTime(s: number) {
  const min = Math.round(s / 60);
  const h = Math.floor(min / 60);
  return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}
const clock = (s: number) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "jueves, 26 de noviembre" (long) o "jue, 26 nov" (short). */
export function fmtDay(iso: string, lang: Lang, style: 'long' | 'short') {
  const opts: Intl.DateTimeFormatOptions =
    style === 'long' ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' };
  return new Intl.DateTimeFormat(localeOf(lang), opts).format(dateOf(iso)).replace(/\./g, '');
}
const fmtMonth = (y: number, m: number, lang: Lang) =>
  cap(new Intl.DateTimeFormat(localeOf(lang), { month: 'long', year: 'numeric' }).format(new Date(y, m, 1)));
const listText = (items: string[], lang: Lang) =>
  items.length < 2 ? items.join('') : new Intl.ListFormat(localeOf(lang), { type: 'conjunction' }).format(items);

const levelText = (t: T, d: HuellasDay) =>
  d.levels[1] > d.levels[0] ? t('huellas.levelRange', { a: d.levels[0], b: d.levels[1] }) : t('huellas.level', { n: d.levels[1] });

/** Intensidad del cuadrito del calendario según lo recorrido ese día. */
const level = (m: number) => (m < 3000 ? 1 : m < 9000 ? 2 : m < 15000 ? 3 : 4);

/* ---------- Rachas ---------- */

export function streaks(days: HuellasDay[], today = new Date()) {
  let best = 0;
  let cur = 0;
  let prev: string | null = null;
  for (const d of days) {
    let next = '';
    if (prev) {
      const n = dateOf(prev);
      n.setDate(n.getDate() + 1);
      next = isoOf(n);
    }
    cur = next === d.date ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d.date;
  }
  const last = days[days.length - 1]?.date;
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const alive = Boolean(last) && last! >= isoOf(yesterday);
  return { best, current: alive ? cur : 0 };
}

/* ---------- «Nuevo desde el último /reload» ---------- */

interface Snap {
  at: number;
  date: string;
  stops: number;
  total: number;
  jumps: number;
  quests: number;
  mobs: number;
}
interface Stored {
  base: Snap | null;
  cur: Snap;
  /** Sincronización que ya se vio en el panel (para el punto del riel). */
  seen: number;
}
export interface Fresh {
  /** Días enteros que han llegado. */
  newDays: string[];
  /** Día que ya existía y ha crecido. */
  date: string | null;
  /** Sitios de ese día a partir de este índice son nuevos. */
  stopsFrom: number;
  delta: { total: number; jumps: number; quests: number; mobs: number };
  places: string[];
}

function snapOf(h: HuellasSummary, at: number): Snap | null {
  const d = h.days[h.days.length - 1];
  if (!d) return null;
  return { at, date: d.date, stops: d.route.length, total: d.total, jumps: d.jumps, quests: d.quests, mobs: d.mobs };
}

function readStored(key: string): Stored | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return v && typeof v === 'object' && v.cur ? (v as Stored) : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, v: Stored) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // sin almacenamiento: no se marca lo nuevo
  }
}

function freshFrom(h: HuellasSummary, base: Snap): Fresh | null {
  const newDays = h.days.filter((d) => d.date > base.date);
  const same = h.days.find((d) => d.date === base.date) ?? null;
  const delta = same
    ? {
        total: Math.max(0, same.total - base.total),
        jumps: Math.max(0, same.jumps - base.jumps),
        quests: Math.max(0, same.quests - base.quests),
        mobs: Math.max(0, same.mobs - base.mobs),
      }
    : { total: 0, jumps: 0, quests: 0, mobs: 0 };
  const newStops = same ? same.route.slice(base.stops) : [];
  const places = [...newStops.filter((r) => r.first).map((r) => r.place), ...newDays.flatMap((d) => d.firsts)];
  const grew = delta.total >= 1 || delta.jumps > 0 || delta.quests > 0 || delta.mobs > 0 || newStops.length > 0;
  if (!newDays.length && !grew) return null;
  return { newDays: newDays.map((d) => d.date), date: grew ? base.date : null, stopsFrom: base.stops, delta, places };
}

/** Lo nuevo de la última sincronización (comparado con la anterior) y si aún no se ha visto. */
export function useHuellasFresh(charKey: string, h: HuellasSummary | null | undefined, at: number, open: boolean) {
  const key = `arky.huellas.${charKey}`;
  const [state, setState] = useState<{ fresh: Fresh | null; unseen: boolean }>({ fresh: null, unseen: false });
  useEffect(() => {
    if (!h || !at) return;
    const now = snapOf(h, at);
    if (!now) return;
    let stored = readStored(key);
    if (!stored) stored = { base: null, cur: now, seen: at };
    else if (stored.cur.at !== at) stored = { base: stored.cur, cur: now, seen: stored.seen };
    const fresh = stored.base ? freshFrom(h, stored.base) : null;
    if (open) stored.seen = at;
    writeStored(key, stored);
    setState({ fresh, unseen: Boolean(fresh) && stored.seen !== at });
  }, [key, h, at, open]);
  return state;
}

export function isNewStop(fresh: Fresh | null, day: HuellasDay, i: number) {
  if (!fresh) return false;
  if (fresh.newDays.includes(day.date)) return true;
  return fresh.date === day.date && i >= fresh.stopsFrom;
}

function freshChips(t: T, f: Fresh, lang: Lang): string[] {
  const chips = f.newDays.map((d) => t('huellas.freshDay', { date: fmtDay(d, lang, 'short') }));
  if (f.delta.total >= 1) chips.push(t('huellas.freshKm', { km: fmtKm(f.delta.total, lang) }));
  if (f.delta.jumps) chips.push(t('huellas.freshJumps', { n: fmtNum(f.delta.jumps, lang) }));
  if (f.delta.quests) chips.push(t(f.delta.quests === 1 ? 'huellas.freshQuest' : 'huellas.freshQuests', { n: f.delta.quests }));
  if (f.delta.mobs) chips.push(t('huellas.freshMobs', { n: f.delta.mobs }));
  if (f.places.length) chips.push(t('huellas.freshPlaces', { list: listText(f.places, lang) }));
  return chips;
}

/* ---------- Piezas comunes ---------- */

// Iconos del juego para lo que pasa en el día. El vuelo, con la montura de los maestros de vuelo de tu
// facción (dracoleón de la Horda, grifo de la Alianza).
const GAME_ICON = {
  pie: 'inv_boots_cloth_03',
  montura: 'ability_mount_ridinghorse',
  nado: 'ability_druid_aquaticform',
  fantasma: 'spell_holy_guardianspirit',
  muerte: 'inv_misc_bone_humanskull_01',
  mazmorra: 'achievement_dungeon_classicdungeonmaster',
};
const flightIcon = (faction?: string) => (/^(horde|horda)/i.test(faction ?? '') ? 'ability_mount_wyvern_01' : 'ability_mount_gryphon_01');

/** Flechas del selector de día. */
const ARROW = {
  izq: <path d="m15 5-7 7 7 7" />,
  der: <path d="m9 5 7 7-7 7" />,
  abajo: <path d="m6 9 6 6 6-6" />,
};
function HIcon({ name, className = '' }: { name: keyof typeof ARROW; className?: string }) {
  const body = ARROW[name];
  return (
    <svg className={`hi ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      {body}
    </svg>
  );
}

/** Kilómetros por forma de moverse: la barra de las profesiones, con un tramo de color por cada forma. */
function ModeBar({ m, total }: { m: HuellasMeters; total: number }) {
  return (
    <div className="h-bar">
      <span className="h-bar-fill">
        {MODES.filter((k) => m[k] > 0).map((k) => (
          <i key={k} style={{ width: `${(m[k] / Math.max(1, total)) * 100}%`, backgroundColor: MODE_COLOR[k] }} />
        ))}
      </span>
    </div>
  );
}

/** ‹ jue, 26 nov ▾ ›: cambia de día y abre el calendario. */
function DayNav({ days, day, onDay, onPick }: { days: HuellasDay[]; day: HuellasDay; onDay(date: string): void; onPick(el: HTMLElement): void }) {
  const t = useT();
  const lang = useLang();
  const i = days.findIndex((d) => d.date === day.date);
  return (
    <div className="h-daynav">
      <button type="button" className="ib" disabled={i <= 0} onClick={() => onDay(days[i - 1].date)} aria-label={t('huellas.prevDay')} data-tip={t('huellas.prevDay')}>
        <HIcon name="izq" />
      </button>
      <button type="button" className="h-date" onClick={(e) => onPick(e.currentTarget)} aria-haspopup="dialog" data-tip={t('huellas.pickDay')}>
        {fmtDay(day.date, lang, 'short')}
        <HIcon name="abajo" />
      </button>
      <button
        type="button"
        className="ib"
        disabled={i >= days.length - 1}
        onClick={() => onDay(days[i + 1].date)}
        aria-label={t('huellas.nextDay')}
        data-tip={t('huellas.nextDay')}
      >
        <HIcon name="der" />
      </button>
    </div>
  );
}

/** Selector de día para la cabecera del panel: ‹ fecha › y, al pulsar la fecha, el calendario. */
export function HuellasDayNav({ days, day, onDay }: { days: HuellasDay[]; day: HuellasDay; onDay(date: string): void }) {
  const [pick, setPick] = useState<HTMLElement | null>(null);
  return (
    <>
      <DayNav days={days} day={day} onDay={onDay} onPick={setPick} />
      {pick ? <DayPicker days={days} selected={day.date} anchor={pick} onPick={onDay} onClose={() => setPick(null)} /> : null}
    </>
  );
}

/** Badge naranja de la cabecera: cuántas novedades trajo el último /reload, con el detalle en el tooltip. Lleva a ese día. */
export function HuellasFreshBadge({ fresh, onDay }: { fresh: Fresh | null; onDay(date: string): void }) {
  const t = useT();
  const lang = useLang();
  if (!fresh) return null;
  const chips = freshChips(t, fresh, lang);
  if (!chips.length) return null;
  const target = fresh.newDays[fresh.newDays.length - 1] ?? fresh.date;
  return (
    <button
      type="button"
      className="h-newbadge"
      data-tip={[t('huellas.fresh'), ...chips].join('\n')}
      aria-label={t('huellas.freshBadge', { n: chips.length })}
      onClick={() => target && onDay(target)}
    >
      <span>{chips.length}</span>
    </button>
  );
}

/* ---------- Calendario para elegir el día ---------- */

export function DayPicker({ days, selected, anchor, onPick, onClose }: { days: HuellasDay[]; selected: string; anchor: HTMLElement; onPick(date: string): void; onClose(): void }) {
  const t = useT();
  const lang = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const first = days[0]?.date ?? selected;
  const todayIso = isoOf(new Date());
  const lastIso = days[days.length - 1]?.date ?? todayIso;
  const end = lastIso > todayIso ? lastIso : todayIso;
  const [month, setMonth] = useState(() => selected.slice(0, 7));
  const [y, m] = month.split('-').map(Number);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    setPos({ left, top });
  }, [anchor, month]);

  // Clic fuera o Esc: se cierra (Esc no oculta Arky mientras está abierto).
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [anchor, onClose]);

  const n = new Date(y, m, 0).getDate();
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const cells: React.ReactNode[] = Array.from({ length: offset }, (_, i) => <i key={`x${i}`} />);
  for (let k = 1; k <= n; k++) {
    const iso = `${month}-${String(k).padStart(2, '0')}`;
    const d = byDate.get(iso);
    const cls = ['h-cd'];
    if (iso < first) cls.push('pre');
    else if (iso > end) cls.push('fut');
    if (d) cls.push(`l${level(d.total)}`);
    if (iso === selected) cls.push('sel');
    if (iso === todayIso) cls.push('hoy');
    const tip = d
      ? `${fmtDay(iso, lang, 'short')}: ${fmtKm(d.total, lang)}, ${fmtTime(d.played)}`
      : `${fmtDay(iso, lang, 'short')}: ${iso < first ? t('huellas.beforeStart') : iso > end ? '' : iso === todayIso ? t('huellas.todayNotYet') : t('huellas.notPlayed')}`;
    cells.push(
      d ? (
        <button
          key={iso}
          type="button"
          className={cls.join(' ')}
          data-tip={tip}
          onClick={() => {
            onPick(iso);
            onClose();
          }}
        >
          {k}
        </button>
      ) : (
        <i key={iso} className={cls.join(' ')} data-tip={tip.replace(/: $/, '')}>
          {k}
        </i>
      ),
    );
  }
  const inMonth = days.filter((d) => d.date.startsWith(month));
  const st = streaks(days);
  const step = (k: number) => {
    const d = new Date(y, m - 1 + k, 1);
    setMonth(isoOf(d).slice(0, 7));
  };
  const weekdays = t('huellas.weekdays').split(',');

  // En un portal: dentro del panel, las animaciones con transform cambiarían la referencia de position: fixed.
  return createPortal(
    <div ref={ref} className="h-pick" role="dialog" aria-label={t('huellas.pickDay')} style={pos ?? { visibility: 'hidden', left: 0, top: 0 }}>
      <div className="h-pick-h">
        <button type="button" className="ib" disabled={month <= first.slice(0, 7)} onClick={() => step(-1)} aria-label={t('huellas.prevMonth')}>
          <HIcon name="izq" />
        </button>
        <b>{fmtMonth(y, m - 1, lang)}</b>
        <button type="button" className="ib" disabled={month >= end.slice(0, 7)} onClick={() => step(1)} aria-label={t('huellas.nextMonth')}>
          <HIcon name="der" />
        </button>
      </div>
      <div className="h-cal">
        {weekdays.map((w, i) => (
          <b key={i}>{w}</b>
        ))}
        {cells}
      </div>
      <div className="h-pick-f">
        <span>
          {inMonth.length
            ? t('huellas.monthSummary', { n: inMonth.length, km: fmtKm(inMonth.reduce((a, d) => a + d.total, 0), lang) })
            : t('huellas.monthEmpty')}
          {st.current ? `, ${t('huellas.streak', { n: st.current })}` : ''}
        </span>
        {days.length ? (
          <button
            type="button"
            onClick={() => {
              onPick(days[days.length - 1].date);
              onClose();
            }}
          >
            {t('huellas.lastDay')}
          </button>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Panel: el día entero, con la bitácora abajo ---------- */

interface PanelProps {
  h: HuellasSummary | null | undefined;
  day: HuellasDay | null;
  fresh: Fresh | null;
  noAddon?: boolean;
  /** Facción del personaje (como la escribe el juego), para el icono de los vuelos. */
  faction?: string;
  /** Nombre del personaje: «Día 2 con Grimbol» (los días del Diario son de cada personaje). */
  name?: string;
  /**
   * Su versión del juego si no tiene mapa en el Diario («Classic Era»…; '' en WoW Forever y Retail, los de OpenMap):
   * sus sitios van en la lista.
   */
  otherGame?: string;
  /** Dónde está el personaje ahora (su marca en el mapa y el botón para centrarlo), o null. */
  here?: MapHere | null;
}

type WhereView = 'map' | 'list';
const VIEW_KEY = 'arky.huellasView';
const readView = (): WhereView => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'map';
  } catch {
    return 'map';
  }
};

export function HuellasPanel({ h, day, fresh, noAddon, faction, name, otherGame = '', here = null }: PanelProps) {
  const t = useT();
  const lang = useLang();
  const [chosenView, setView] = useState<WhereView>(readView);
  // De otra versión del juego (Retail…): sin el mapa de Forever, la lista.
  const view: WhereView = otherGame ? 'list' : chosenView;
  if (!h) return <div className="no-res">{t(noAddon ? 'panel.noAddon' : 'huellas.needsAddon')}</div>;
  if (!day || !h.days.length) return <div className="no-res">{t('huellas.empty')}</div>;
  const index = h.days.findIndex((d) => d.date === day.date);
  // Lo que ha crecido este día desde el último /reload (un día entero nuevo ya sale marcado arriba).
  const grew = fresh?.date === day.date ? fresh.delta : null;
  const dl = (n: number | undefined, fmt: (n: number) => string = (x) => fmtNum(x, lang)) =>
    grew && n && n > 0 ? <i className="h-dl">+{fmt(n)}</i> : null;

  // Arriba lo que cabe de un vistazo (kilómetros y el resto del día); abajo la bitácora,
  // que es lo único que se desplaza (el panel no).
  return (
    <div className="huellas">
      <div className="h-trip">
        <div className="h-trip-top">
          <b>{fmtKm(day.total, lang)}</b>
          {dl(grew?.total, (x) => fmtKm(x, lang))}
        </div>
        <small className="h-trip-sub">
          {t(name ? 'huellas.dayLine' : 'huellas.dayLineNoName', { n: index + 1, name: name ?? '', time: fmtTime(day.played), level: levelText(t, day) })}
        </small>
        <ModeBar m={day.m} total={day.total} />
        <div className="h-legend">
          {MODES.map((k) =>
            day.m[k] > 0 ? (
              <div key={k} className="h-leg" style={{ '--c': MODE_COLOR[k] } as React.CSSProperties}>
                <Ico name={k === 'vuelo' ? flightIcon(faction) : GAME_ICON[k]} px={18} />
                <span className="h-leg-l">{t(`huellas.mode.${k}` as TKey)}</span>
                <b>{fmtKm(day.m[k], lang)}</b>
              </div>
            ) : null,
          )}
        </div>
      </div>
      <div className="grp static">{t('huellas.rest')}</div>
      <div className="h-kv">
        <div>
          {t('huellas.quests')}
          <b>
            {day.quests}
            {dl(grew?.quests)}
          </b>
        </div>
        <div data-tip={mobsTip(t, day)}>
          {t('huellas.mobs')}
          <b>
            {day.mobs}
            {dl(grew?.mobs)}
          </b>
        </div>
        <div data-tip={deathsTip(t, day, lang)}>
          {t('huellas.deaths')}
          <b>{day.deaths}</b>
        </div>
        <div>
          {t('huellas.xp')}
          <b>{fmtNum(day.xp, lang)}</b>
        </div>
        <div>
          {t('huellas.goldIn')}
          <b>
            <Coins copper={day.goldIn} />
          </b>
        </div>
        <div>
          {t('huellas.goldOut')}
          <b>
            <Coins copper={day.goldOut} />
          </b>
        </div>
        <div>
          {t('huellas.items')}
          <b>{day.items}</b>
        </div>
        <div>
          {t('huellas.fish')}
          <b>{day.fish}</b>
        </div>
        {day.pvp?.length ? (
          <div data-tip={pvpTip(t, day)}>
            {t('huellas.pvp')}
            <b>{t('huellas.pvpCount', { w: day.pvp.filter((p) => p.result !== 'L').length, l: day.pvp.filter((p) => p.result === 'L').length })}</b>
          </div>
        ) : null}
      </div>

      <div className="grp static h-where">
        <span className="h-where-t">{t('huellas.where')}</span>
        <span className="gc">{day.sessions.map(([a, b]) => t('huellas.session', { a: clock(a), b: clock(b) })).join(', ')}</span>
        {otherGame ? null : (
          <Seg
            className="view"
            ariaLabel={t('huellas.view')}
            value={view}
            onChange={(v) => {
              setView(v);
              try {
                localStorage.setItem(VIEW_KEY, v);
              } catch {
                /* sin almacenamiento: solo por ahora */
              }
            }}
            options={[
              { value: 'map', label: <Icon name="map" />, tip: t('huellas.viewMap'), ariaLabel: t('huellas.viewMap') },
              { value: 'list', label: <Icon name="list" />, tip: t('huellas.viewList'), ariaLabel: t('huellas.viewList') },
            ]}
          />
        )}
      </div>
      {otherGame ? <p className="hint h-other-game">{t('huellas.map.otherGame', { game: otherGame })}</p> : null}
      {view === 'map' ? (
        <TrailMap
          trail={day.trail}
          date={day.date}
          kills={day.kills}
          killNames={day.killNames}
          deaths={day.deathsAt}
          pvp={day.pvp}
          marks={mapMarks(t, day)}
          title={`${cap(fmtDay(day.date, lang, 'long'))}: ${fmtKm(day.total, lang)}`}
          note={noTrailNote(t, day, lang)}
          day={day}
          who={name}
          here={here}
        />
      ) : null}
      <div className="h-route" hidden={view === 'map'}>
        {day.route.map((r, i) => {
          const isNew = isNewStop(fresh, day, i);
          return (
            <div key={`${r.t}-${i}`} className={`h-stop ${isNew ? 'nw' : ''}`}>
              <time>{clock(r.t)}</time>
              <StopIcon r={r} faction={faction} />
              <span className="h-place">
                {r.place}
                {r.zone && r.zone !== r.place ? <em>{r.zone}</em> : null}
              </span>
              {r.first ? <span className={`h-badge ${isNew ? 'nw' : ''}`}>{t(isNew ? 'huellas.newTag' : 'huellas.firstTag')}</span> : <span />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Por qué un día no tiene nada en el mapa, con las zonas por las que anduviste: el addon solo guarda el
 * recorrido en las zonas que salen en el mapa del mundo (no en mazmorras ni en sitios aparte, como la Isla
 * Zephras de los cielonatas, que es otro continente), y desde la versión 1.0.4. Sin zonas, el aviso general.
 */
function noTrailNote(t: T, day: HuellasDay, lang: Lang): string | undefined {
  const zones = [...new Set(day.route.filter((r) => r.via !== 'm').map((r) => r.zone || r.place))].filter(Boolean);
  if (!zones.length) return undefined;
  return t('huellas.map.noTrailZones', { zones: new Intl.ListFormat(lang, { type: 'conjunction' }).format(zones) });
}

/**
 * Qué dicen los puntos del mapa: dónde y a qué hora empezaste y acabaste el día (el sitio, el primero y el
 * último de la bitácora, salvo si es una mazmorra: la traza no entra en ellas). Hoy, el final es el último /reload.
 */
function mapMarks(t: T, day: HuellasDay): { start: MapTip; end: MapTip } {
  const detail = (stop: HuellasStop | undefined, secs: number | undefined) => {
    if (secs === undefined) return undefined;
    const time = clock(secs);
    return stop && stop.via !== 'm' ? t('huellas.map.placeAt', { place: stop.place, time }) : t('huellas.map.at', { time });
  };
  const today = day.date === isoOf(new Date());
  const lastSession = day.sessions[day.sessions.length - 1];
  return {
    start: { title: t('huellas.map.start'), text: detail(day.route[0], day.sessions[0]?.[0]) },
    end: { title: t(today ? 'huellas.map.endToday' : 'huellas.map.end'), text: detail(day.route[day.route.length - 1], lastSession?.[1]) },
  };
}

/** «Mobs»: cuáles mataste, de más a menos (addon 1.0.4). */
function mobsTip(t: T, day: HuellasDay) {
  const count = new Map<string, number>();
  for (const k of decodeKills(day.kills, day.killNames)) if (k.name) count.set(k.name, (count.get(k.name) || 0) + 1);
  const list = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!list.length) return undefined;
  const lines = list.slice(0, 8).map(([n, c]) => `${n} ×${c}`);
  if (list.length > 8) lines.push(t('huellas.killsMore', { n: list.length - 8 }));
  return lines.join('\n');
}

/** «PvP» (de Spy): a quién ganaste y contra quién perdiste. */
function pvpTip(t: T, day: HuellasDay) {
  const names = (r: (x: string) => boolean) => {
    const count = new Map<string, number>();
    for (const p of day.pvp ?? []) if (r(p.result)) count.set(p.name, (count.get(p.name) || 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n));
  };
  const won = names((r) => r !== 'L');
  const lost = names((r) => r === 'L');
  return [won.length ? t('huellas.pvpWon', { list: won.join(', ') }) : '', lost.length ? t('huellas.pvpLost', { list: lost.join(', ') }) : '']
    .filter(Boolean)
    .join('\n');
}

/** «Muertes»: dónde (los sitios de la bitácora en que moriste) y quién te mató (addon 1.0.6). */
function deathsTip(t: T, day: HuellasDay, lang: Lang) {
  const places = [...new Set(day.route.filter((r) => r.died).map((r) => r.place))];
  if (!places.length) return undefined;
  const count = new Map<string, number>();
  for (const c of day.route.flatMap((r) => r.causes ?? [])) if (c.name) count.set(c.name, (count.get(c.name) || 0) + 1);
  const who = [...count].sort((a, b) => b[1] - a[1]).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n));
  return [t('huellas.diedIn', { list: listText(places, lang) }), who.length ? t('huellas.killedByList', { list: who.join(', ') }) : '']
    .filter(Boolean)
    .join('\n');
}

/** Cómo llegaste a cada sitio: a pie, en vuelo, a una mazmorra o muriendo allí (y quién te mató). */
function StopIcon({ r, faction }: { r: HuellasStop; faction?: string }) {
  const t = useT();
  const lang = useLang();
  const [name, tip] = r.died
    ? [
        GAME_ICON.muerte,
        r.causes?.length
          ? r.causes.map((c) => [causeTitle(t, c), blowText(t, c, localeOf(lang))].filter(Boolean).join('\n')).join('\n')
          : t('huellas.died'),
      ]
    : r.via === 'v'
      ? [flightIcon(faction), t('huellas.viaFlight')]
      : r.via === 'm'
        ? [GAME_ICON.mazmorra, t('huellas.viaDungeon')]
        : [GAME_ICON.pie, ''];
  return (
    <span className="h-via" data-tip={tip || undefined}>
      <Ico name={name} px={18} />
    </span>
  );
}

/** Texto del botón del riel: lo de hoy y los días jugados. */
export function huellasRailTip(t: T, h: HuellasSummary | null | undefined, lang: Lang, fresh: Fresh | null) {
  if (!h || !h.days.length) return t('huellas.railEmpty');
  const last = h.days[h.days.length - 1];
  const lines = [t('huellas.rail', { km: fmtKm(last.total, lang), date: fmtDay(last.date, lang, 'short'), days: h.days.length })];
  if (fresh) lines.push(t('huellas.railFresh'));
  return lines.join('\n');
}
