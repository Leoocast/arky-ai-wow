import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useLang, useT, type Lang } from './i18n';
import { fmtDay } from './Huellas';
import type { ContextSummary, HuellasDay, ResumenDay, ResumenView } from './types';

// Resumen: la crónica de cada día del Diario, que la IA va escribiendo con cada /reload (electron/resumen.cjs).
// Aquí solo se enseña. Los trozos no cambian nunca: con cada /reload se añade otro al final.

const SEEN_KEY = 'arky.resumenSeen';
const FONT_KEY = 'arky.resumenFont';
// Tamaño de la letra del relato, en % (solo el del resumen): nunca más pequeña que la normal.
const FONT = { min: 100, max: 160, step: 10 };

const clock = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const timeOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Hasta qué trozo has leído, por personaje (cuándo se escribió el último que viste), en este PC.
function readSeen(key: string): number {
  try {
    return Number(JSON.parse(localStorage.getItem(SEEN_KEY) || '{}')[key]) || 0;
  } catch {
    return 0;
  }
}

function writeSeen(key: string, at: number) {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
    all[key] = at;
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // sin almacenamiento: no se recuerda
  }
}

/**
 * El resumen del personaje de ahora. unread: los trozos que no has leído (el número del botón de la barra).
 * markFrom: lo escrito después de esto sale como «Nuevo»; al abrir el panel cuenta como leído, pero la marca
 * se queda mientras siga abierto.
 */
export function useResumen(game: ContextSummary | null, open: boolean) {
  const [view, setView] = useState<ResumenView | null>(null);
  useEffect(() => window.arky.onResumen(setView), []);
  useEffect(() => {
    let off = false;
    window.arky.resumenGet().then((v) => {
      if (!off) setView(v);
    });
    return () => {
      off = true;
    };
  }, [game?.updatedAt, open]);

  const key = view?.key ?? '';
  // Se lee al momento para el personaje de ahora (con un estado aparte, el primer render tras cambiar de
  // personaje compararía con lo leído del anterior).
  const [seenTick, setSeenTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => readSeen(key), [key, seenTick]);
  const latest = useMemo(() => Math.max(0, ...Object.values(view?.days ?? {}).flatMap((d) => d.frags.map((f) => f.at))), [view]);
  const [markFrom, setMarkFrom] = useState<number | null>(null);
  useEffect(() => {
    if (!open) {
      setMarkFrom(null);
      return;
    }
    if (!key) return; // aún no se sabe de quién es: no se marca nada
    setMarkFrom((m) => (m === null ? seen : m));
    if (latest > seen) {
      writeSeen(key, latest);
      setSeenTick((n) => n + 1);
    }
  }, [open, key, latest, seen]);
  const unread = open ? 0 : Object.values(view?.days ?? {}).reduce((n, d) => n + d.frags.filter((f) => f.at > seen).length, 0);
  return { view, unread, markFrom: markFrom ?? seen };
}

// ---------- Tamaño de la letra del relato ----------

function readFont(): number {
  try {
    const v = Number(localStorage.getItem(FONT_KEY));
    return v >= FONT.min && v <= FONT.max ? v : FONT.min;
  } catch {
    return FONT.min;
  }
}

/** El deslizador de la letra del resumen: A pequeña, la barra y A grande. */
function FontSlider({ value, onChange }: { value: number; onChange(v: number): void }) {
  const t = useT();
  return (
    <label className="res-font" data-tip={t('resumen.fontTip', { n: value })}>
      <span className="res-a" aria-hidden>
        A
      </span>
      <input
        type="range"
        min={FONT.min}
        max={FONT.max}
        step={FONT.step}
        value={value}
        aria-label={t('resumen.font')}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="res-a big" aria-hidden>
        A
      </span>
    </label>
  );
}

// ---------- Palabras clave en color ----------

// Las muertes, en rojo (las palabras de cada idioma; la IA escribe en el de la app).
const DEATH_WORDS: Record<Lang, string[]> = {
  es: ['murió', 'muere', 'muerte', 'muertes', 'tumbaron', 'tumbó', 'fantasma'],
  en: ['died', 'dies', 'death', 'deaths', 'ghost'],
};

const KINDS = ['place', 'mob', 'who', 'time', 'death', 'num'] as const;
type Kind = (typeof KINDS)[number];
const KIND_CLASS: Record<Kind, string> = {
  place: 'gl gl-place',
  mob: 'gl gl-npc',
  who: 'kw-who',
  time: 'kw-time',
  death: 'kw-death',
  num: 'kw-num',
};

// Un nombre tal cual, aceptando los dos apóstrofos (la IA a veces escribe Shen’dar en vez de Shen'dar).
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]");
const anyOf = (list: string[]) =>
  [...new Set(list.map((s) => s.trim()).filter((s) => s.length >= 3))]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join('|');

/**
 * Lo que se colorea en el relato: los sitios y los mobs de ese día (del Diario), el nombre del personaje, las
 * horas, las muertes y las cifras. Una sola expresión: gana lo primero que encaja (un sitio antes que una cifra).
 */
function keywordsOf(day: HuellasDay, who: string, lang: Lang): RegExp {
  const places = [
    ...day.route.flatMap((r) => [r.place, r.zone]),
    ...day.firsts,
    ...day.flights.flat(),
    ...day.dungeons.map((d) => d.name),
  ];
  const parts: Record<Kind, string> = {
    place: anyOf(places),
    mob: anyOf(day.killNames ?? []),
    who: anyOf(who ? [who] : []),
    time: '\\d{1,2}:\\d{2}',
    death: anyOf(DEATH_WORDS[lang]),
    num: '\\d+(?:[.,]\\d+)?(?:\\s?km)?',
  };
  const alts = KINDS.filter((k) => parts[k]).map((k) => `(?<${k}>${parts[k]})`);
  // Palabras enteras (también con tildes y ñ): que «Arky» no se coloree dentro de otra palabra.
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
}

function highlight(text: string, re: RegExp | null, whoColor: string): React.ReactNode {
  if (!re) return text;
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const kind = KINDS.find((k) => m.groups?.[k] !== undefined);
    if (!kind || m.index === undefined) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <span key={m.index} className={KIND_CLASS[kind]} style={kind === 'who' && whoColor ? { color: whoColor } : undefined}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// ---------- El panel ----------

/** Los trozos del día, cada uno con el rato que cuenta y sus palabras clave en color. */
function ResumenText({ entry, markFrom, keywords, whoColor }: { entry: ResumenDay; markFrom: number; keywords: RegExp | null; whoColor: string }) {
  const t = useT();
  return (
    <>
      {entry.frags.map((f) => {
        const isNew = f.at > markFrom;
        return (
          <section key={f.at} className={`frag ${isNew ? 'nw' : ''}`}>
            <div className="frag-k" data-tip={t('resumen.spanTip', { time: timeOf(f.at) })}>
              <span>{t('resumen.span', { a: clock(f.from), b: clock(f.to) })}</span>
              {isNew ? <span className="h-badge nw">{t('resumen.new')}</span> : null}
            </div>
            <p>{highlight(f.text, keywords, whoColor)}</p>
          </section>
        );
      })}
    </>
  );
}

interface PanelProps {
  view: ResumenView | null;
  /** El día del Diario que se enseña (null sin Diario). */
  day: HuellasDay | null;
  markFrom: number;
  /** El nombre del personaje y el color de su clase, para resaltarlo en el relato. */
  who?: { name: string; color: string };
  noAddon?: boolean;
  onWrite(date: string): void;
}

export function ResumenPanel({ view, day, markFrom, who, noAddon, onWrite }: PanelProps) {
  const t = useT();
  const lang = useLang();
  const [big, setBig] = useState(false);
  const [font, setFont] = useState(readFont);
  const changeFont = (v: number) => {
    setFont(v);
    try {
      localStorage.setItem(FONT_KEY, String(v));
    } catch {
      // sin almacenamiento: no se recuerda
    }
  };
  const keywords = useMemo(() => (day ? keywordsOf(day, who?.name ?? '', lang) : null), [day, who?.name, lang]);
  if (noAddon) return <div className="no-res">{t('panel.noAddon')}</div>;
  if (!day) return <div className="no-res">{t('resumen.noDiario')}</div>;
  const entry = view?.days[day.date];
  const frags = entry?.frags.length ?? 0;
  const busy = view?.busy === day.date;
  const error = view?.errors[day.date];
  const title = entry?.title || t('panel.resumen');
  const fontVar = { '--res-font': font / 100 } as React.CSSProperties;
  const whoColor = who?.color ?? '';
  return (
    <div className="res" style={fontVar}>
      {frags ? (
        <div className="res-top">
          <h3 className="res-title">{title}</h3>
          <FontSlider value={font} onChange={changeFont} />
          <button type="button" className="ib" aria-label={t('huellas.map.expand')} data-tip={t('huellas.map.expand')} onClick={() => setBig(true)}>
            <Icon name="expand" />
          </button>
        </div>
      ) : null}
      <div className="res-scroll">
        {entry && frags ? <ResumenText entry={entry} markFrom={markFrom} keywords={keywords} whoColor={whoColor} /> : null}
        {busy ? (
          <div className="res-busy">
            <span className="res-dot" aria-hidden />
            {t('resumen.writing')}
          </div>
        ) : error ? (
          <div className="res-err">
            <p>{t('resumen.error', { error })}</p>
            <button type="button" className="btn-secondary btn-small" onClick={() => onWrite(day.date)}>
              {t('resumen.retry')}
            </button>
          </div>
        ) : !frags ? (
          view?.off ? (
            <div className="res-empty">
              <p>{t('resumen.off')}</p>
            </div>
          ) : (
            <div className="res-empty">
              <p>{t('resumen.empty')}</p>
              <button type="button" className="btn-secondary btn-small" onClick={() => onWrite(day.date)}>
                {t('resumen.write')}
              </button>
            </div>
          )
        ) : null}
      </div>
      {big && entry
        ? createPortal(
            <ResumenBig
              title={title}
              date={fmtDay(day.date, lang, 'long')}
              style={fontVar}
              tools={<FontSlider value={font} onChange={changeFont} />}
              onClose={() => setBig(false)}
            >
              <ResumenText entry={entry} markFrom={markFrom} keywords={keywords} whoColor={whoColor} />
            </ResumenBig>,
            document.body,
          )
        : null}
    </div>
  );
}

/** En grande, como el mapa con «Ver en grande»: encima de toda la app; Esc, la X o un clic fuera lo cierran. */
function ResumenBig({
  title,
  date,
  style,
  tools,
  onClose,
  children,
}: {
  title: string;
  date: string;
  style: React.CSSProperties;
  tools: React.ReactNode;
  onClose(): void;
  children: React.ReactNode;
}) {
  const t = useT();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);
  return (
    <div className="h-map-big" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="h-map-big-box res-big" role="dialog" aria-label={title} style={style}>
        <div className="res-big-head">
          <span>{t('panel.resumen')}</span>
          <span className="res-big-date">{date}</span>
          {tools}
          <button type="button" className="ib close-btn" aria-label={t('huellas.map.collapse')} data-tip={t('huellas.map.collapse')} onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        <div className="res-big-scroll">
          <article className="res-read">
            <h3>{title}</h3>
            {children}
          </article>
        </div>
      </div>
    </div>
  );
}
