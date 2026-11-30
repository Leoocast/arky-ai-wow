import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ContextMenu from './ContextMenu';
import Icon from './Icon';
import { Coins } from './prices';
import Seg from './Seg';
import { Ico } from './WowIcon';
import { CLASS_FILE_COLORS, QUALITY_COLORS } from './wow';
import { sanitizeTooltip } from './gear';
import { canUse, isGear, tooltipClasses, type UseVerdict } from './equip';
import { useLang, useT, type Lang, type TKey } from './i18n';
import type {
  Attachment,
  MarketCategory,
  MarketChar,
  MarketItem,
  MarketMine,
  MarketMineRow,
  MineSort,
  MarketOverview,
  MarketPage,
  MarketQuery,
  MarketRow,
} from './types';
import './market.css';

// Mercado: la casa de subastas entera (lo que guarda Auctionator), a pantalla completa dentro de la ventana.
// Explorar (categorías, lista por páginas y ficha con el historial) y Lo que llevas (las bolsas de tus personajes
// con lo que hacer con cada cosa). Los datos los busca y pagina el proceso principal (electron/market.cjs).

const WATCH_KEY = 'arky.marketWatch';
const FAV_PAGE = 25;
const CUT = 0.05;

type View = 'ex' | 'fav' | 'mine';
type MineFilter = 'all' | 'ah' | 'shop' | 'no';
type Sort = NonNullable<MarketQuery['sort']>;

interface Props {
  open: boolean;
  onClose(): void;
  /** Cuándo cambiaron los datos del juego (para volver a pedir). */
  updatedAt: number;
  /** Abre un chat nuevo con este objeto adjunto. Sin él (sin IA), el clic derecho no pregunta a Arky. */
  onAsk?(a: Attachment): void;
  /** «Buscar en el Mercado» desde otro sitio: al abrirse, Explorar con este nombre buscado (n cambia en cada búsqueda). */
  search?: { q: string; n: number } | null;
}

const localeOf = (lang: Lang) => (lang === 'es' ? 'es-ES' : 'en-US');
const qColor = (q: number | null | undefined) => (q != null ? QUALITY_COLORS[q] : undefined);
const clsColor = (c: MarketChar) => CLASS_FILE_COLORS[c.classFile] || 'var(--text)';
const GEAR = new Set(['2', '4']);

function readWatch(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(WATCH_KEY) || '[]');
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function writeWatch(keys: string[]) {
  try {
    localStorage.setItem(WATCH_KEY, JSON.stringify(keys));
  } catch {
    // sin almacenamiento: solo dura esta sesión
  }
}

// Letras de las monedas en cada idioma: oro, plata y cobre; gold, silver y copper.
const COIN_LETTERS: Record<Lang, [string, string, string]> = { es: ['o', 'p', 'c'], en: ['g', 's', 'c'] };

/** Dinero en texto corto (ejes de la gráfica, tooltips y lo que se manda a Arky): «4p 14c», «1o 20p»; «4s 14c» en inglés. */
function moneyShort(c: number, lang: Lang) {
  const [go, si, co] = COIN_LETTERS[lang] ?? COIN_LETTERS.es;
  c = Math.round(c);
  const g = Math.floor(c / 10000);
  const s = Math.floor((c % 10000) / 100);
  const b = c % 100;
  if (g) return s ? `${g}${go} ${s}${si}` : `${g}${go}`;
  if (s) return b ? `${s}${si} ${b}${co}` : `${s}${si}`;
  return `${b}${co}`;
}

/** Días entre una fecha (medianoche) y hoy. */
function daysAgo(ms: number | null | undefined) {
  if (!ms) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((today.getTime() - ms) / 86400000);
}

function useFmt() {
  const t = useT();
  const lang = useLang();
  return useMemo(() => {
    const num = (n: number) => Math.round(n).toLocaleString(localeOf(lang));
    // Redondeado antes del signo: un cambio de -0,4 % es «0 %», no «−0 %».
    const pct = (x: number) => {
      const n = Math.round(x * 100);
      return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} %`;
    };
    const day = (ms: number | null | undefined) => {
      if (!ms) return '';
      const d = daysAgo(ms);
      if (d === 0) return t('market.today');
      if (d === 1) return t('market.yesterday');
      return t('market.onDay', { date: new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short' }).format(new Date(ms)).replace('.', '') });
    };
    const date = (ms: number) => new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short' }).format(new Date(ms)).replace('.', '');
    const weekday = (ms: number) =>
      new Intl.DateTimeFormat(localeOf(lang), { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(ms)).replace('.', '');
    const time = (ms: number) => new Intl.DateTimeFormat(localeOf(lang), { hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
    const money = (c: number) => moneyShort(c, lang);
    return { num, pct, day, date, weekday, time, money };
  }, [t, lang]);
}

/** Iconos de los objetos (por id), de Wowhead con caché en disco en el proceso principal. */
function useItemIcons(ids: number[]) {
  const [icons, setIcons] = useState<Record<string, string | null>>({});
  const key = ids.join(',');
  useEffect(() => {
    const missing = [...new Set(ids)].filter((id) => !(id in icons));
    if (!missing.length) return;
    let cancelled = false;
    window.arky.getItemIcons(missing).then((found) => {
      if (!cancelled) setIcons((prev) => ({ ...prev, ...found }));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return icons;
}

/* ---------- Piezas ---------- */

/** Icono de trazo propio (los que no están en Icon.tsx). */
function Svg({ d }: { d: string }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function Chg({ row }: { row: Pick<MarketRow, 'chg' | 'prevDay' | 'prevPrice' | 'price' | 'dayAt'> }) {
  const t = useT();
  const f = useFmt();
  const c = Math.abs(row.chg) < 0.005 ? 'flat' : row.chg > 0 ? 'up' : 'down';
  const tip =
    row.prevPrice != null && row.dayAt
      ? t('market.chgTip', { from: f.money(row.prevPrice), to: f.money(row.price) })
      : t('market.chgNone');
  return (
    <span className={`mk-chg ${c}`} data-tip={tip}>
      {row.prevPrice != null ? f.pct(row.chg) : '—'}
    </span>
  );
}

function Spark({ row, lastDay }: { row: MarketRow; lastDay: number }) {
  const W = 110;
  const H = 24;
  const pts = row.spark;
  if (pts.length < 2) return <span className="mk-spark-none" aria-hidden />;
  const from = lastDay - 20;
  const lows = pts.map((p) => p[1]);
  const lo = Math.min(...lows);
  const hi = Math.max(...lows);
  const x = (d: number) => ((d - from) / 20) * (W - 4) + 2;
  const y = (p: number) => (hi === lo ? H / 2 : H - 3 - ((p - lo) / (hi - lo)) * (H - 6));
  const first = lows[0];
  const c = row.price > first * 1.03 ? 'up' : row.price < first * 0.97 ? 'down' : 'flat';
  const last = pts[pts.length - 1];
  return (
    <svg className={`mk-spark mk-chg ${c}`} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <polyline points={pts.map((p) => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ')} />
      <circle cx={x(last[0])} cy={y(last[1])} r={2.4} />
    </svg>
  );
}

function Pager({ page, onPage, what, one }: { page: MarketPage<unknown>; onPage(p: number): void; what: string; one: string }) {
  const t = useT();
  const f = useFmt();
  if (!page.total) return null;
  const size = page.pageSize || 25;
  const from = (page.page - 1) * size + 1;
  const to = Math.min(page.page * size, page.total);
  const info = page.pages > 1 ? t('market.range', { from: f.num(from), to: f.num(to), total: f.num(page.total), what }) : `${f.num(page.total)} ${page.total === 1 ? one : what}`;
  const want = new Set([1, page.pages, page.page - 1, page.page, page.page + 1].filter((n) => n >= 1 && n <= page.pages));
  if (page.page <= 3) [2, 3, 4].forEach((n) => n <= page.pages && want.add(n));
  if (page.page >= page.pages - 2) [page.pages - 1, page.pages - 2, page.pages - 3].forEach((n) => n >= 1 && want.add(n));
  const nums: number[] = [];
  let last = 0;
  for (const n of [...want].sort((a, b) => a - b)) {
    if (n - last > 1) nums.push(n - last === 2 ? last + 1 : 0);
    nums.push(n);
    last = n;
  }
  return (
    <div className="mk-pager">
      <span className="info">{info}</span>
      {page.pages > 1 ? (
        <nav className="pages" aria-label={t('market.pages')}>
          <button type="button" className="ib" disabled={page.page === 1} onClick={() => onPage(page.page - 1)} aria-label={t('market.prevPage')} data-tip={t('market.prevPage')}>
            <Svg d="m14.5 6-6 6 6 6" />
          </button>
          {nums.map((n, i) =>
            n ? (
              <button key={n} type="button" className="pn" aria-current={n === page.page} aria-label={t('market.pageN', { n })} onClick={() => onPage(n)}>
                {n}
              </button>
            ) : (
              <span key={`gap${i}`} className="gap" aria-hidden>
                …
              </span>
            ),
          )}
          <button type="button" className="ib" disabled={page.page === page.pages} onClick={() => onPage(page.page + 1)} aria-label={t('market.nextPage')} data-tip={t('market.nextPage')}>
            <Svg d="m9.5 6 6 6-6 6" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}

/** Retrato del personaje: el nuevo sacado del juego (addon 1.0.6) o el icono de la raza, con la insignia de la clase. */
function Avatar({ c, size }: { c: MarketChar; size: number }) {
  const t = useT();
  const [artFailed, setArtFailed] = useState(false);
  const art = c.portraitArt && !artFailed ? `arkymap://t/${c.portraitArt}` : null;
  const face = c.portrait || c.classIcon;
  const tip = `${c.name}\n${t('market.charLine', { race: c.race, cls: c.className.toLowerCase(), level: c.level })}`;
  return (
    <span className={`mk-av ${art ? 'art' : ''}`} style={{ '--cls': clsColor(c), '--av': `${size}px` } as React.CSSProperties} data-tip={tip}>
      {art ? <img src={art} alt="" draggable={false} onError={() => setArtFailed(true)} /> : <Ico name={face} px={size} />}
      {(art || c.portrait) && c.classIcon && size >= 30 ? (
        <span className="badge">
          <Ico name={c.classIcon} px={Math.round(size * 0.44)} />
        </span>
      ) : null}
    </span>
  );
}

/* ---------- Gráfica de la ficha ---------- */

function PriceChart({ item, range }: { item: MarketItem; range: number }) {
  const t = useT();
  const f = useFmt();
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(340);
  const [hover, setHover] = useState<number | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 340));
    ro.observe(el);
    setW(el.clientWidth || 340);
    return () => ro.disconnect();
  }, []);
  // El recuadro del día, centrado en su punto pero siempre dentro de la gráfica (si no, la ficha se desplaza de lado).
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip) return;
    const center = Number(tip.dataset.center) || 0;
    const tw = tip.offsetWidth;
    tip.style.left = `${Math.min(Math.max(center - tw / 2, 0), Math.max(0, W - tw))}px`;
    tip.style.visibility = 'visible';
  });

  const lastDay = item.hist.length ? item.hist[item.hist.length - 1][0] : 0;
  const from = lastDay - range + 1;
  const h = item.hist.filter((r) => r[0] >= from);
  if (!h.length) return <div className="mk-empty">{t('market.noHistory')}</div>;
  const Hp = 118;
  const top = 8;
  const barTop = Hp + 14;
  const barH = 28;
  const plotW = Math.max(120, W - 50);
  const span = Math.max(1, range - 1);
  const lo0 = Math.min(...h.map((r) => r[2]));
  const hi0 = Math.max(...h.map((r) => r[3]));
  const pad = (hi0 - lo0) * 0.12 || hi0 * 0.1 || 1;
  const lo = Math.max(0, lo0 - pad);
  const hi = hi0 + pad;
  const avg = h.reduce((s, r) => s + r[2], 0) / h.length;
  const x = (d: number) => ((d - from) / span) * plotW;
  const y = (p: number) => top + (1 - (p - lo) / (hi - lo)) * (Hp - top);
  const maxA = Math.max(1, ...h.map((r) => r[4]));
  const bw = Math.max(3, Math.min(12, (plotW / range) * 0.55));
  const ticks: number[] = [];
  for (let d = lastDay; d >= from; d -= range > 10 ? 7 : 2) ticks.push(d);
  const dayMsOf = (d: number) => {
    const r = item.hist.find((x2) => x2[0] === d);
    if (r) return r[1];
    const ref = item.hist[item.hist.length - 1];
    return ref[1] + (d - ref[0]) * 86400000;
  };
  const band = `${h.map((r) => `${x(r[0])},${y(r[3])}`).join(' ')} ${[...h].reverse().map((r) => `${x(r[0])},${y(r[2])}`).join(' ')}`;
  const cur = hover != null ? h[hover] : null;

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const bx = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    h.forEach((r, i) => {
      if (Math.abs(x(r[0]) - bx) < Math.abs(x(h[best][0]) - bx)) best = i;
    });
    setHover(best);
  };

  return (
    <div className="mk-chart-plot" ref={wrap}>
      <svg viewBox={`0 0 ${W} 178`} height={178} role="img" aria-label={t('market.chartLabel', { n: range })}>
        {[0, 0.5, 1].map((fr, i, all) => {
          const at = (v: number) => lo + (hi - lo) * (1 - v) * 0.92 + (hi - lo) * 0.04;
          const p = at(fr);
          // Con precios de pocos cobres las tres marcas dirían lo mismo: solo se escribe cuando cambia.
          const label = f.money(p);
          const same = i > 0 && f.money(at(all[i - 1])) === label;
          return (
            <g key={fr}>
              <line className="grid" x1={0} x2={plotW} y1={y(p)} y2={y(p)} />
              {same ? null : (
                <text className="ax" x={plotW + 6} y={y(p) + 3.5}>
                  {label}
                </text>
              )}
            </g>
          );
        })}
        <line className="avg" x1={0} x2={plotW} y1={y(avg)} y2={y(avg)} />
        <polygon className="band" points={band} />
        <polyline className="line" points={h.map((r) => `${x(r[0])},${y(r[2])}`).join(' ')} />
        {cur ? <line className="cur" x1={x(cur[0])} x2={x(cur[0])} y1={top - 4} y2={barTop + barH} /> : null}
        {h.map((r, i) => (
          <circle key={`p${r[0]}`} className={`pt ${hover === i ? 'on' : ''}`} cx={x(r[0])} cy={y(r[2])} r={3} />
        ))}
        {h.map((r, i) => {
          const bh = Math.max(2, (r[4] / maxA) * barH);
          return <rect key={`a${r[0]}`} className={`avail ${hover === i ? 'on' : ''}`} x={x(r[0]) - bw / 2} y={barTop + barH - bh} width={bw} height={bh} rx={1.5} />;
        })}
        {ticks.map((d) => (
          <text key={d} className="ax" x={x(d)} y={barTop + barH + 14} textAnchor={d === lastDay ? 'end' : 'middle'}>
            {f.date(dayMsOf(d))}
          </text>
        ))}
        <rect x={0} y={0} width={plotW} height={barTop + barH} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      </svg>
      {cur ? (
        <div className="mk-chart-tip" ref={tipRef} data-center={x(cur[0])} style={{ left: 0, visibility: 'hidden' }}>
          <b>{f.weekday(cur[1])}</b>
          {t('market.cheapest')}: <Coins copper={cur[2]} />
          <br />
          <span>{t('market.dearest')}:</span> <Coins copper={cur[3]} />
          <br />
          <span>{t('market.forSale')}:</span> {f.num(cur[4])}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Ficha ---------- */

const USE_ORDER: Record<UseVerdict['k'], number> = { ok: 0, level: 1, learn: 2, no: 3 };

/** Quién de tus personajes puede ponerse este equipo (o usar este objeto de clase), y si no, por qué. */
function WhoCanUse({ item, classes }: { item: MarketItem; classes: string[] }) {
  const t = useT();
  const gear = isGear(item.c, item.slot);
  const chars = item.chars ?? [];
  if ((!gear && !classes.length) || !chars.length) return null;
  const type = (item.subName || '').toLowerCase();
  const list = chars
    .map((c) => ({ c, v: canUse(c, item, classes) }))
    .sort((a, b) => USE_ORDER[a.v.k] - USE_ORDER[b.v.k] || b.c.level - a.c.level);
  const text = (c: MarketChar, v: UseVerdict) => {
    if (v.why === 'ok') return gear ? t('market.useOk') : t('market.useOkClass');
    if (v.why === 'level') return t('market.useLevel', { n: item.req ?? 0, level: c.level });
    if (v.why === 'learn') return t('market.useLearn', { type });
    if (v.why === 'type') return t('market.useNoType', { type });
    return t('market.useClassOnly', { classes: classes.map((cf) => t(`classes.${cf}` as TKey)).join(', ') });
  };
  const guess = gear && list.some(({ c }) => !c.profs);
  return (
    <div>
      <h4 className="mk-sec-h">{gear ? t('market.whoWear') : t('market.whoUse')}</h4>
      <div className="mk-own mk-use">
        {list.map(({ c, v }) => (
          <div className="mk-own-r" key={c.key}>
            <Avatar c={c} size={22} />
            <span className="who" style={{ color: clsColor(c) }}>
              {c.name}
            </span>
            <span className={`mk-use-v ${v.k}`}>{text(c, v)}</span>
          </div>
        ))}
      </div>
      {guess ? <p className="mk-use-note">{t('market.useGuess')}</p> : null}
    </div>
  );
}

const escHtml = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** El tooltip de Wowhead con el nombre del juego: su traducción no siempre es la de WoW Forever (y así sale el sufijo). */
function withGameName(html: string, name: string) {
  return name ? html.replace(/(<b\b[^>]*>)[^<]*(<\/b>)/, (_m, open: string, close: string) => `${open}${escHtml(name)}${close}`) : html;
}

function ItemSheet({
  item,
  icon,
  watching,
  onWatch,
  onMenu,
}: {
  item: MarketItem;
  icon: string | null | undefined;
  watching: boolean;
  onWatch(): void;
  /** Clic derecho: el menú con preguntar y favoritos. */
  onMenu(e: React.MouseEvent): void;
}) {
  const t = useT();
  const f = useFmt();
  const [range, setRange] = useState<'7' | '21'>('21');
  const [copied, setCopied] = useState(false);
  const days = Number(range);
  const lastDay = item.hist.length ? item.hist[item.hist.length - 1][0] : 0;
  const win = item.hist.filter((r) => r[0] > lastDay - days);
  const avg = win.length ? Math.round(win.reduce((s, r) => s + r[2], 0) / win.length) : item.price;
  const min = win.length ? Math.min(...win.map((r) => r[2])) : item.price;
  const max = win.length ? Math.max(...win.map((r) => r[3])) : item.price;
  const scans = item.hist.filter((r) => r[0] > lastDay - 21).length;
  const diff = avg ? (item.price - avg) / avg : 0;
  const have = item.owned.reduce((s, o) => s + o.n, 0);
  const gear = item.c === 2 || item.c === 4;
  const kind = [item.className, item.subName, item.slotName].filter(Boolean).join(', ');
  const levels = [item.ilvl ? t('market.ilvl', { n: item.ilvl }) : '', item.req && item.req > 1 ? t('market.req', { n: item.req }) : ''].filter(Boolean).join(', ');
  const haveText = have ? (
    <>
      {' '}
      {t('market.haveWorth', { n: f.num(have) })} <Coins copper={item.price * have} />.
    </>
  ) : null;
  const pctText = f.pct(Math.abs(diff)).replace('+', '');
  // El detalle del objeto: su tooltip del juego (de Wowhead, con caché en disco), como en la mochila.
  const lang = useLang();
  const [tip, setTip] = useState<string | null>(null);
  const [classes, setClasses] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    setTip(null);
    setClasses([]);
    window.arky.getItemTooltip(item.id, lang).then((html) => {
      if (!alive) return;
      setTip(html ? sanitizeTooltip(html) : '');
      setClasses(html ? tooltipClasses(html) : []);
    });
    return () => {
      alive = false;
    };
  }, [item.id, lang]);

  useEffect(() => setCopied(false), [item.key]);

  return (
    <div className="mk-fi" key={item.key} onContextMenu={onMenu}>
      <div className="mk-fi-h">
        <Ico name={icon} px={46} />
        <div className="tx">
          <h3 style={{ color: qColor(item.q) }}>{item.name || t('market.noName', { id: item.id })}</h3>
          <div className="sub">{[kind, levels].filter(Boolean).join(', ') || t('market.noInfoShort')}</div>
        </div>
        <div className="acts">
          <button type="button" className="ib star" aria-pressed={watching} aria-label={t('market.watch')} data-tip={watching ? t('market.unwatch') : t('market.watchTip')} onClick={onWatch}>
            <Svg d="m12 3.6 2.5 5.4 5.9.7-4.4 4 1.2 5.9L12 16.7l-5.2 2.9 1.2-5.9-4.4-4 5.9-.7Z" />
          </button>
          <button
            type="button"
            className="ib"
            aria-label={t('market.copy')}
            data-tip={copied ? t('market.copied') : t('market.copyTip')}
            disabled={!item.name}
            onClick={() => {
              void navigator.clipboard?.writeText(item.name).then(() => setCopied(true));
            }}
          >
            <Icon name="copy" />
          </button>
        </div>
      </div>

      {tip ? (
        <div className="wtt mk-wtt" dangerouslySetInnerHTML={{ __html: withGameName(tip, item.name) }} />
      ) : tip === null ? (
        <div className="wtt mk-wtt empty">{t('market.detailLoading')}</div>
      ) : null}
      {tip && item.key.startsWith('gr:') ? <p className="mk-wtt-note">{t('market.suffixNote')}</p> : null}

      <WhoCanUse item={item} classes={classes} />

      <div className="mk-price">
        <div className="mk-big-price">
          <span className="l">{t('market.cheapestNow')}</span>
          <Coins copper={item.price} />
          <span className="each">{gear ? t('market.perPiece') : t('market.each')}</span>
        </div>
        <div className="mk-stack">
          <span className="l">{t('market.forSale')}</span>
          <b className="mk-num">{f.num(item.qty)}</b>
        </div>
      </div>

      {win.length > 1 ? (
        diff > 0.08 ? (
          <div className="mk-hint good">
            <span className="dot" />
            <span>
              {t('market.hintHighA')} <b>{t('market.hintHighB', { pct: pctText })}</b> {t('market.hintHighC', { n: days })}
              {haveText}
            </span>
          </div>
        ) : diff < -0.08 ? (
          <div className="mk-hint bad">
            <span className="dot" />
            <span>
              {t('market.hintHighA')} <b>{t('market.hintLowB', { pct: pctText })}</b> {t('market.hintLowC', { n: days })}
              {haveText}
            </span>
          </div>
        ) : (
          <div className="mk-hint">
            <span className="dot" />
            <span>
              {t('market.hintUsual', { n: days })} <Coins copper={avg} />
              ).{haveText}
            </span>
          </div>
        )
      ) : (
        <div className="mk-hint">
          <span className="dot" />
          <span>
            {t('market.hintOne')}
            {haveText}
          </span>
        </div>
      )}

      <div className="mk-chart">
        <div className="mk-chart-h">
          <h4 className="mk-sec-h">{t('market.history')}</h4>
          <Seg<'7' | '21'>
            value={range}
            ariaLabel={t('market.history')}
            onChange={setRange}
            options={[
              { value: '7', label: t('market.days7') },
              { value: '21', label: t('market.days21') },
            ]}
          />
        </div>
        <PriceChart item={item} range={days} />
        <div className="mk-legend">
          <span>
            <i />
            {t('market.cheapest')}
          </span>
          <span>
            <i className="b" />
            {t('market.bandLegend')}
          </span>
          <span>
            <i className="a" />
            {t('market.forSale')}
          </span>
        </div>
      </div>

      <dl className="mk-kv">
        <div>
          <dt>{t('market.avgN', { n: days })}</dt>
          <dd>
            <Coins copper={avg} />
          </dd>
        </div>
        <div>
          <dt>{t('market.scans')}</dt>
          <dd className="mono">{t('market.scansN', { n: scans, of: 21 })}</dd>
        </div>
        <div>
          <dt>{t('market.minN', { n: days })}</dt>
          <dd>
            <Coins copper={min} />
          </dd>
        </div>
        <div>
          <dt>{t('market.maxN', { n: days })}</dt>
          <dd>
            <Coins copper={max} />
          </dd>
        </div>
        <div>
          <dt>{t('market.vendor')}</dt>
          <dd>{item.vendor ? <Coins copper={item.vendor} /> : <span className="mk-dim">{item.vendor === 0 ? t('market.vendorNo') : '—'}</span>}</dd>
        </div>
        <div>
          <dt>{t('market.net')}</dt>
          <dd data-tip={t('market.netTip')}>
            <Coins copper={Math.floor(item.price * (1 - CUT))} />
          </dd>
        </div>
      </dl>

      <div>
        <h4 className="mk-sec-h">{t('market.inChars')}</h4>
        <div className="mk-own">
          {item.owned.length ? (
            item.owned.map((o) => (
              <div className="mk-own-r" key={o.char.key}>
                <Avatar c={o.char} size={22} />
                <span className="who" style={{ color: clsColor(o.char) }}>
                  {o.char.name}
                </span>
                <span className="cnt">{f.num(o.n)}</span>
                <Coins copper={item.price * o.n} />
              </div>
            ))
          ) : (
            <div className="mk-own-none">{t('market.nobodyHas')}</div>
          )}
        </div>
      </div>

    </div>
  );
}

/* ---------- Explorar ---------- */

function CatButton({ cat, current, onPick, icon }: { cat: MarketCategory; current: boolean; onPick(): void; icon: string }) {
  const t = useT();
  const f = useFmt();
  return (
    <button type="button" className="mk-cat" aria-current={current} onClick={onPick}>
      <Ico name={icon} px={22} />
      <span className="nm">{cat.id === '-1' ? t('market.catNoInfo') : cat.name || t('market.catN', { n: cat.id })}</span>
      <span className="n">{f.num(cat.n)}</span>
    </button>
  );
}

// Un icono para cada clase de objeto en la lista de categorías.
const CAT_ICONS: Record<string, string> = {
  '': 'inv_misc_coin_02',
  '-1': 'inv_misc_questionmark',
  '0': 'inv_potion_51',
  '1': 'inv_misc_bag_10',
  '2': 'inv_sword_04',
  '3': 'inv_misc_gem_01',
  '4': 'inv_chest_chain_05',
  '5': 'inv_misc_dust_02',
  '6': 'inv_ammo_arrow_02',
  '7': 'inv_fabric_silk_01',
  '9': 'inv_scroll_03',
  '11': 'inv_misc_quiver_02',
  '12': 'inv_misc_note_01',
  '13': 'inv_misc_key_03',
  '15': 'inv_misc_rune_01',
};

/* ---------- La ventana ---------- */

export default function Market({ open, onClose, updatedAt, onAsk, search }: Props) {
  const t = useT();
  const f = useFmt();
  const [view, setView] = useState<View>('ex');
  const [ov, setOv] = useState<MarketOverview | null>(null);
  const [cat, setCat] = useState('');
  const [sub, setSub] = useState('');
  const [slot, setSlot] = useState('');
  const [minReq, setMinReq] = useState('');
  const [maxReq, setMaxReq] = useState('');
  const [q, setQ] = useState('');
  const [qLive, setQLive] = useState('');
  const [sort, setSort] = useState<{ k: Sort; dir: 'asc' | 'desc' }>({ k: 'qty', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [find, setFind] = useState<string | null>(null);
  const [list, setList] = useState<MarketPage<MarketRow> | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [item, setItem] = useState<MarketItem | null>(null);
  const itemRef = useRef<MarketItem | null>(null);
  itemRef.current = item;
  const [watch, setWatch] = useState<string[]>(readWatch);
  const [watchRows, setWatchRows] = useState<MarketRow[]>([]);
  const [who, setWho] = useState('');
  const [mineFilter, setMineFilter] = useState<MineFilter>('all');
  const [mpage, setMpage] = useState(1);
  const [mineData, setMineData] = useState<MarketMine | null>(null);
  const [msort, setMsort] = useState<{ k: MineSort; dir: 'asc' | 'desc' }>({ k: 'what', dir: 'desc' });
  const [fpage, setFpage] = useState(1);
  const frowsRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; key: string; title: string } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const mrowsRef = useRef<HTMLDivElement>(null);

  // La búsqueda espera a que dejes de escribir un momento.
  useEffect(() => {
    const id = setTimeout(() => setQ(qLive.trim()), 180);
    return () => clearTimeout(id);
  }, [qLive]);

  // «Buscar en el Mercado» (clic derecho en un objeto): Explorar con ese nombre buscado y el primero elegido.
  useEffect(() => {
    if (!search) return;
    setView('ex');
    setCat('');
    setSub('');
    setSlot('');
    setQLive(search.q);
    setQ(search.q);
    setPage(1);
    setSel(null);
  }, [search?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    window.arky.marketOverview().then((o) => !cancelled && setOv(o));
    return () => {
      cancelled = true;
    };
  }, [open, updatedAt]);

  const query: MarketQuery = useMemo(
    () => ({
      cat: q ? '' : cat,
      sub: q ? '' : sub,
      slot: q ? '' : slot,
      q,
      sort: sort.k,
      dir: sort.dir,
      page,
      minReq: Number(minReq) || 0,
      maxReq: Number(maxReq) || 0,
      ...(find ? { find } : {}),
    }),
    [cat, sub, slot, q, sort, page, minReq, maxReq, find],
  );

  useEffect(() => {
    if (!open || view !== 'ex') return;
    let cancelled = false;
    window.arky.marketQuery(query).then((res) => {
      if (cancelled) return;
      setList(res);
      if (find) {
        setFind(null);
        setPage(res.page);
      }
      // Sin nada elegido, el primero de la lista.
      setSel((s) => s ?? res.rows[0]?.key ?? null);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, view, query, updatedAt]);

  useEffect(() => {
    if (!open || !sel) return;
    let cancelled = false;
    window.arky.marketItem(sel).then((it) => !cancelled && setItem(it));
    return () => {
      cancelled = true;
    };
  }, [open, sel, updatedAt]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    window.arky.marketRows(watch).then((r) => !cancelled && setWatchRows(r));
    return () => {
      cancelled = true;
    };
  }, [open, watch, updatedAt]);

  useEffect(() => {
    if (!open || view !== 'mine') return;
    let cancelled = false;
    window.arky.marketMine({ who, filter: mineFilter, page: mpage, sort: msort.k, dir: msort.dir }).then((d) => {
      if (cancelled) return;
      setMineData(d);
      if (d && d.page !== mpage) setMpage(d.page);
    });
    return () => {
      cancelled = true;
    };
  }, [open, view, who, mineFilter, mpage, msort, updatedAt]);

  useEffect(() => {
    if (view === 'fav' && watch.length && (!sel || !watch.includes(sel))) setSel(watch[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const goPage = useCallback((p: number) => {
    setPage(p);
    rowsRef.current?.scrollTo({ top: 0 });
  }, []);
  const goFpage = useCallback((p: number) => {
    setFpage(p);
    frowsRef.current?.scrollTo({ top: 0 });
  }, []);
  const goMpage = useCallback((p: number) => {
    setMpage(p);
    mrowsRef.current?.scrollTo({ top: 0 });
  }, []);

  // Teclas: Esc cierra el menú de clic derecho si está abierto y, si no, el Mercado (nunca Arky AI: se escucha antes
  // que el resto de la app y no deja pasar la tecla). Ctrl+F busca; Re Pág y Av Pág cambian de página.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (menu) setMenu(null);
        else onClose();
      } else if (e.key.toLowerCase() === 'f' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setView('ex');
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if ((e.key === 'PageDown' || e.key === 'PageUp') && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        const d = e.key === 'PageDown' ? 1 : -1;
        if (view === 'ex' && list) goPage(Math.min(Math.max(1, list.page + d), list.pages));
        if (view === 'mine' && mineData) goMpage(Math.min(Math.max(1, mineData.page + d), mineData.pages));
        if (view === 'fav') goFpage(Math.max(1, Math.min(Math.ceil(watch.length / FAV_PAGE) || 1, fpage + d)));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose, view, list, mineData, goPage, goMpage, goFpage, watch.length, fpage, menu]);

  const iconIds = useMemo(
    () => [
      ...(list?.rows ?? []).map((r) => r.id),
      ...(ov?.movers ?? []).map((r) => r.id),
      ...watchRows.map((r) => r.id),
      ...(item ? [item.id] : []),
      ...(mineData?.rows ?? []).map((r) => r.id),
    ],
    [list, ov, watchRows, item, mineData],
  );
  const icons = useItemIcons(iconIds);

  if (!open) return null;

  const pick = (key: string) => {
    setSel(key);
    setFind(key);
  };
  const pickCat = (id: string) => {
    setCat(id);
    setSub('');
    setSlot('');
    setQLive('');
    setQ('');
    setPage(1);
  };
  const toggleWatch = (key: string | null = sel) => {
    if (!key) return;
    const next = watch.includes(key) ? watch.filter((k) => k !== key) : [...watch, key];
    setWatch(next);
    writeWatch(next);
  };
  /** Clic derecho sobre un objeto: preguntar a Arky y favoritos. */
  const openMenu = (e: React.MouseEvent, key: string, title: string) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, key, title });
  };
  /** Abre un chat nuevo con el objeto adjunto (con su precio, su media y quién lo lleva). */
  const ask = async (key: string) => {
    if (!onAsk) return;
    const item = key === sel && itemRef.current?.key === key ? itemRef.current : await window.arky.marketItem(key);
    if (!item || !item.name) return;
    const lastDay = item.hist.length ? item.hist[item.hist.length - 1][0] : 0;
    const win = item.hist.filter((r) => r[0] > lastDay - 21);
    const avg = win.length ? win.reduce((s, r) => s + r[2], 0) / win.length : item.price;
    const owned = item.owned.map((o) => `${o.char.name} ${o.n}`).join(', ');
    onAsk({
      kind: 'item',
      key: `market:${item.key}`,
      label: item.name,
      quality: item.q,
      icon: icons[item.id] ?? null,
      detail: t('market.askDetail', {
        name: item.name,
        price: f.money(item.price),
        avg: f.money(avg),
        qty: item.qty,
        vendor: item.vendor ? f.money(item.vendor) : t('market.vendorNo').toLowerCase(),
        day: f.day(item.dayAt),
        owned: owned || t('market.nobodyHas').toLowerCase(),
      }),
    });
  };

  const cats = ov?.cats ?? [];
  const curCat = cats.find((c) => c.id === cat) ?? null;
  const total = ov?.total ?? 0;
  const lastDay = ov?.lastDay ?? 0;
  const stale = ov?.lastAt ? (daysAgo(ov.lastAt) ?? 0) > 7 : false;
  // Cuándo se actualizaron los precios: el último escaneo completo de Auctionator (fecha y hora) o, si no lo apunta,
  // el último día con precios.
  const scanText = ov?.scanAt ? `${f.date(ov.scanAt)}, ${f.time(ov.scanAt)}` : ov?.lastAt ? f.date(ov.lastAt) : '';
  const sortBtn = (k: Sort, label: string, cls = '') => (
    <button
      type="button"
      className={cls}
      data-on={sort.k === k ? sort.dir : undefined}
      onClick={() => {
        setSort((s) => (s.k === k ? { k, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { k, dir: k === 'name' ? 'asc' : 'desc' }));
        setPage(1);
      }}
    >
      {label}
    </button>
  );
  const gearCat = GEAR.has(cat) && !q;

  /** Las filas de la tabla (Explorar y Favoritos). */
  const rowButtons = (rows: MarketRow[], gearCols: boolean, showClass: boolean, showSub: boolean) =>
    rows.map((r) => {
      const subLine = [showClass ? r.className : '', r.subName && showSub ? r.subName : '', r.slotName].filter(Boolean).join(', ');
      return (
        <button key={r.key} type="button" role="option" aria-selected={sel === r.key} className={`mk-row mk-tr ${gearCols ? 'gear' : ''}`} aria-current={sel === r.key} onClick={() => setSel(r.key)} onContextMenu={(e) => openMenu(e, r.key, r.name)}>
          <span className="mk-obj">
            <Ico name={icons[r.id]} px={30} />
            <span className="tx">
              <span className="nm" style={{ color: qColor(r.q) }}>
                {r.name || t('market.noName', { id: r.id })}
              </span>
              {subLine ? <span className="sub">{subLine}</span> : null}
            </span>
          </span>
          {gearCols ? <span className="r mk-num">{r.req ?? '—'}</span> : null}
          <span className="r">
            <Coins copper={r.price} />
          </span>
          <span className="r mk-num">{f.num(r.qty)}</span>
          <span className="r">
            <Spark row={r} lastDay={lastDay} />
          </span>
          <span className="r">
            <Chg row={r} />
          </span>
        </button>
      );
    });

  // Favoritos: ordenados como la lista y por páginas.
  const favValue = (r: MarketRow) =>
    sort.k === 'name' ? r.name : sort.k === 'price' ? r.price : sort.k === 'chg' ? r.chg : sort.k === 'req' ? (r.req ?? -1) : sort.k === 'ilvl' ? (r.ilvl ?? -1) : r.qty;
  const favSorted = [...watchRows].sort((a, b) => {
    const x = favValue(a);
    const y = favValue(b);
    const d = typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y, 'es') : Number(x) - Number(y);
    return sort.dir === 'asc' ? d : -d;
  });
  const favPages = Math.max(1, Math.ceil(favSorted.length / FAV_PAGE));
  const favCur = Math.min(fpage, favPages);
  const favPage: MarketPage<MarketRow> = {
    total: favSorted.length,
    page: favCur,
    pages: favPages,
    pageSize: FAV_PAGE,
    rows: favSorted.slice((favCur - 1) * FAV_PAGE, favCur * FAV_PAGE),
  };
  const favGear = favSorted.some((r) => GEAR.has(String(r.c)));

  const sheet = (
    <aside className="mk-item" aria-label={t('market.sheet')}>
      {item ? (
        <>
          <ItemSheet item={item} icon={icons[item.id]} watching={watch.includes(item.key)} onWatch={() => toggleWatch(item.key)} onMenu={(e) => openMenu(e, item.key, item.name)} />
        </>
      ) : (
        <div className="mk-empty">{t('market.pickOne')}</div>
      )}
    </aside>
  );

  const body =
    ov && !ov.available ? (
      <div className="mk-empty big">
        <Ico name="inv_misc_coin_02" px={46} />
        <b>{t('market.noData')}</b>
        <span>{t('market.noDataHint')}</span>
      </div>
    ) : view === 'ex' ? (
      <section className="mk-view mk-ex">
        <nav className="mk-side" aria-label={t('market.categories')}>
          <h3>{t('market.categories')}</h3>
          <CatButton cat={{ id: '', name: t('market.all'), n: total, subs: [], slots: [] }} current={!q && cat === ''} onPick={() => pickCat('')} icon={CAT_ICONS['']} />
          {cats.map((c) => (
            <div key={c.id}>
              <CatButton cat={c} current={!q && cat === c.id && !sub} onPick={() => pickCat(c.id)} icon={CAT_ICONS[c.id] ?? 'inv_misc_questionmark'} />
              {!q && cat === c.id && c.subs.length > 1 ? (
                <div className="mk-subs">
                  {c.subs.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="mk-sub"
                      aria-current={sub === s.id}
                      onClick={() => {
                        setSub(sub === s.id ? '' : s.id);
                        setPage(1);
                      }}
                    >
                      <span className="nm">{s.name || '—'}</span>
                      <span className="n">{f.num(s.n)}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </nav>

        <div className="mk-list">
          {ov && !ov.hasInfo ? <div className="mk-note warn">{t('market.needsAddon')}</div> : null}
          {ov?.movers?.length && !q ? (
            <div className="mk-movers">
              <h3>{ov.prevAt ? t('market.movers', { date: f.date(ov.prevAt) }) : t('market.moversNoDate')}</h3>
              <div className="mk-movers-row">
                {ov.movers.map((r) => (
                  <button key={r.key} type="button" className="mk-mover" onClick={() => pick(r.key)} onContextMenu={(e) => openMenu(e, r.key, r.name)}>
                    <Ico name={icons[r.id]} px={34} />
                    <span className="nm" style={{ color: qColor(r.q) }}>
                      {r.name}
                    </span>
                    <span className="ln">
                      <Coins copper={r.price} />
                      <Chg row={r} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {gearCat && curCat ? (
            <div className="mk-filters">
              {curCat.slots.length ? (
                <label>
                  {t('market.slot')}
                  <select
                    value={slot}
                    onChange={(e) => {
                      setSlot(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">{t('market.anySlot')}</option>
                    {curCat.slots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name || s.id} ({f.num(s.n)})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label>
                {t('market.levelFrom')}
                <input type="number" min={1} max={80} value={minReq} placeholder="1" onChange={(e) => { setMinReq(e.target.value); setPage(1); }} />
              </label>
              <label>
                {t('market.levelTo')}
                <input type="number" min={1} max={80} value={maxReq} placeholder="60" onChange={(e) => { setMaxReq(e.target.value); setPage(1); }} />
              </label>
            </div>
          ) : null}
          <div className="mk-table">
            <div className={`mk-tr mk-th ${gearCat ? 'gear' : ''}`}>
              {sortBtn('name', t('market.colItem'))}
              {gearCat ? sortBtn('req', t('market.colReq'), 'r') : null}
              {sortBtn('price', t('market.colPrice'), 'r')}
              {sortBtn('qty', t('market.colQty'), 'r')}
              <span className="r">{t('market.colSpark', { n: 21 })}</span>
              {sortBtn('chg', t('market.colChg'), 'r')}
            </div>
            <div className="mk-rows" ref={rowsRef} role="listbox" aria-label={t('market.items')}>
              {list && !list.rows.length ? (
                <div className="mk-empty">{q ? t('market.noMatches', { q }) : t('market.emptyCat')}</div>
              ) : (
                rowButtons(list?.rows ?? [], gearCat, Boolean(q || !cat), Boolean(q || !sub))
              )}
            </div>
            {list ? <Pager page={list} onPage={goPage} what={t('market.itemsWord')} one={t('market.itemWord')} /> : null}
          </div>
        </div>

        {sheet}
      </section>
    ) : view === 'fav' ? (
      <section className="mk-view mk-fav">
        <div className="mk-list">
          <div className="mk-table">
            <div className={`mk-tr mk-th ${favGear ? 'gear' : ''}`}>
              {sortBtn('name', t('market.colItem'))}
              {favGear ? sortBtn('req', t('market.colReq'), 'r') : null}
              {sortBtn('price', t('market.colPrice'), 'r')}
              {sortBtn('qty', t('market.colQty'), 'r')}
              <span className="r">{t('market.colSpark', { n: 21 })}</span>
              {sortBtn('chg', t('market.colChg'), 'r')}
            </div>
            <div className="mk-rows" ref={frowsRef} role="listbox" aria-label={t('market.favorites')}>
              {favSorted.length ? rowButtons(favPage.rows, favGear, true, true) : <div className="mk-empty">{t('market.favEmpty')}</div>}
            </div>
            <Pager page={favPage} onPage={goFpage} what={t('market.itemsWord')} one={t('market.itemWord')} />
          </div>
        </div>
        {sheet}
      </section>
    ) : (
      <MineView
        data={mineData}
        who={who}
        onWho={(k) => {
          setWho(k);
          setMpage(1);
        }}
        filter={mineFilter}
        sort={msort}
        onSort={(k) => {
          setMsort((cur) => (cur.k === k ? { k, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : { k, dir: k === 'name' || k === 'char' ? 'asc' : 'desc' }));
          setMpage(1);
          mrowsRef.current?.scrollTo({ top: 0 });
        }}
        onFilter={(k) => {
          setMineFilter(k);
          setMpage(1);
        }}
        icons={icons}
        onPage={goMpage}
        rowsRef={mrowsRef}
        onMenu={openMenu}
        onOpen={(key) => {
          setView('ex');
          setCat('');
          setQLive('');
          setQ('');
          pick(key);
        }}
      />
    );

  return createPortal(
    <div className="mk" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mk-box" role="dialog" aria-label={t('market.title')}>
        <header className="mk-h">
          <Ico name="inv_misc_coin_02" px={34} />
          <div className="mk-title">
            <div className="mk-title-row">
              <h2>{t('market.title')}</h2>
              {scanText ? (
                <span className={`mk-when ${stale ? 'old' : ''}`} data-tip={t('market.scanTip')}>
                  {t('market.updated', { when: scanText })}
                </span>
              ) : null}
            </div>
            <span>{ov?.available ? t('market.subtitle', { n: f.num(total) }) : t('market.subtitleNone')}</span>
          </div>
          <Seg<View>
            value={view}
            ariaLabel={t('market.view')}
            onChange={setView}
            options={[
              { value: 'ex', label: t('market.explore'), tip: t('market.exploreTip') },
              { value: 'fav', label: watch.length ? `${t('market.favorites')} ${watch.length}` : t('market.favorites'), tip: t('market.favoritesTip') },
              { value: 'mine', label: t('market.mine'), tip: t('market.mineTip') },
            ]}
          />
          <label className="mk-search">
            <Icon name="search" />
            <input
              ref={searchRef}
              type="search"
              value={qLive}
              placeholder={t('market.search', { n: f.num(total) })}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                setQLive(e.target.value);
                setPage(1);
                setView('ex');
              }}
            />
            <kbd>Ctrl F</kbd>
          </label>
          {/* La X de la app (la del tema: en los de WoW, la X roja del juego) */}
          <button type="button" className="ib close-btn" aria-label={t('market.close')} data-tip={t('market.close')} onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="mk-main">{body}</div>
      </div>
      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          title={menu.title}
          onClose={() => setMenu(null)}
          items={[
            ...(onAsk ? [{ label: t('market.ask'), icon: 'chat' as const, disabled: !menu.title, onSelect: () => void ask(menu.key) }] : []),
            { label: watch.includes(menu.key) ? t('market.unwatch') : t('market.watchTip'), icon: 'star', onSelect: () => toggleWatch(menu.key) },
          ]}
        />
      ) : null}
    </div>,
    document.body,
  );
}

/* ---------- Lo que llevas ---------- */

function MineView({
  data,
  who,
  onWho,
  filter,
  onFilter,
  sort,
  onSort,
  icons,
  onPage,
  rowsRef,
  onOpen,
  onMenu,
}: {
  data: MarketMine | null;
  who: string;
  onWho(k: string): void;
  filter: MineFilter;
  onFilter(k: MineFilter): void;
  sort: { k: MineSort; dir: 'asc' | 'desc' };
  onSort(k: MineSort): void;
  icons: Record<string, string | null>;
  onPage(p: number): void;
  rowsRef: React.RefObject<HTMLDivElement | null>;
  onOpen(key: string): void;
  onMenu(e: React.MouseEvent, key: string, title: string): void;
}) {
  const t = useT();
  const f = useFmt();
  if (!data) return <div className="mk-empty">{t('market.loading')}</div>;
  const chars = data.chars;
  const byKey = new Map(chars.map((c) => [c.key, c]));
  const showWho = !who;
  const sortBtn = (k: MineSort, label: string, cls = '') => (
    <button type="button" className={cls} data-on={sort.k === k ? sort.dir : undefined} onClick={() => onSort(k)}>
      {label}
    </button>
  );
  const verdictText = (r: MarketMineRow) => {
    if (r.v.k === 'shop') return t('market.vShop');
    const why = r.v.why ?? 'noPrice';
    return t(`market.v_${why}` as 'market.v_bound');
  };
  return (
    <section className="mk-view mk-mine">
      <nav className="mk-side" aria-label={t('market.chars')}>
        <h3>{t('market.chars')}</h3>
        <button type="button" className="mk-char" aria-current={who === ''} onClick={() => onWho('')}>
          <span className="mk-av-stack">
            {chars.slice(0, 4).map((c) => (
              <Ico key={c.key} name={c.portrait || c.classIcon} px={21} />
            ))}
          </span>
          <span className="who">{t('market.allChars')}</span>
          <span className="lv">{t('market.nChars', { n: chars.length })}</span>
          <span className="val">
            <Coins copper={chars.reduce((s, c) => s + (c.value ?? 0), 0)} />
            <small>{t('market.atAuction')}</small>
          </span>
        </button>
        {chars.map((c) => (
          <button key={c.key} type="button" className="mk-char" aria-current={who === c.key} onClick={() => onWho(c.key)}>
            <Avatar c={c} size={34} />
            <span className="who" style={{ color: clsColor(c) }}>
              {c.name}
            </span>
            <span className="lv">{t('market.levelCls', { level: c.level, cls: c.className.toLowerCase() })}</span>
            <span className="val">
              <Coins copper={c.value ?? 0} />
              <small>{t('market.atAuction')}</small>
            </span>
          </button>
        ))}
        <p className="mk-side-note">{t('market.charsNote')}</p>
      </nav>
      <div className="mk-mine-main">
        <div className="mk-totals">
          <div className="mk-total">
            <span>{t('market.totalAh')}</span>
            <Coins copper={data.totals.ah} />
          </div>
          <div className="mk-total">
            <span>{t('market.totalShop')}</span>
            <Coins copper={data.totals.shop} />
          </div>
          <div className="mk-total gain" data-tip={t('market.totalGainTip', { n: data.counts.ah })}>
            <span>{t('market.totalGain')}</span>
            <Coins copper={data.totals.gain} />
          </div>
          <div className="mk-total">
            <span>{t('market.totalMoney')}</span>
            <Coins copper={data.totals.money} />
          </div>
        </div>
        <div className="mk-mine-bar">
          <Seg<MineFilter>
            value={filter}
            ariaLabel={t('market.filter')}
            onChange={onFilter}
            options={(['all', 'ah', 'shop', 'no'] as MineFilter[]).map((k) => ({ value: k, label: `${t(`market.f_${k}` as 'market.f_all')} ${data.counts[k]}` }))}
          />
          <span className="note">{t('market.cutNote')}</span>
        </div>
        <div className="mk-table">
          <div className={`mk-tr mk-th mine ${showWho ? 'all' : ''}`}>
            {sortBtn('name', t('market.colItem'))}
            {showWho ? sortBtn('char', t('market.colChar')) : null}
            {sortBtn('count', t('market.colCount'), 'r')}
            {sortBtn('ah', t('market.colAh'), 'r')}
            {sortBtn('shop', t('market.colShop'), 'r')}
            {sortBtn('what', t('market.colWhat'), 'r')}
          </div>
          <div className="mk-rows" ref={rowsRef}>
            {data.rows.length ? (
              data.rows.map((r, i) => {
                const c = byKey.get(r.char);
                const off = r.v.k === 'no';
                const sub = r.price ? t('market.eachAh', { price: f.money(r.price) }) : verdictText(r);
                const cells = (
                  <>
                    <span className="mk-obj">
                      <Ico name={icons[r.id]} px={28} />
                      <span className="tx">
                        <span className="nm" style={{ color: qColor(r.q) }}>
                          {r.name}
                        </span>
                        <span className="sub">{sub}</span>
                      </span>
                    </span>
                    {showWho && c ? (
                      <span className="mk-who">
                        <Avatar c={c} size={20} />
                        <span style={{ color: clsColor(c) }}>{c.name.split(' ').slice(-1)[0]}</span>
                      </span>
                    ) : null}
                    <span className="r mk-num">{f.num(r.count)}</span>
                    <span className="r">{r.price && !off ? <Coins copper={r.price * r.count} /> : <span className="mk-dim">—</span>}</span>
                    <span className="r">{r.vendor && !off ? <Coins copper={r.vendor * r.count} /> : <span className="mk-dim">—</span>}</span>
                    {r.v.k === 'ah' ? (
                      <span
                        className="mk-verdict ah"
                        data-tip={t('market.vAhTip', { ah: f.money(Math.floor(r.price * (1 - data.cut)) * r.count), shop: f.money(r.vendor * r.count) })}
                      >
                        {t('market.vAh')} +<Coins copper={r.v.gain ?? 0} />
                      </span>
                    ) : (
                      <span className={`mk-verdict ${off ? 'no' : 'shop'}`}>{verdictText(r)}</span>
                    )}
                  </>
                );
                const cls = `mk-row mk-tr mine ${showWho ? 'all' : ''} ${off ? 'off' : ''}`;
                return r.key ? (
                  <button key={`${r.char}-${r.id}-${i}`} type="button" className={cls} onClick={() => onOpen(r.key as string)} onContextMenu={(e) => onMenu(e, r.key as string, r.name)} data-tip={t('market.openSheet')}>
                    {cells}
                  </button>
                ) : (
                  <div key={`${r.char}-${r.id}-${i}`} className={cls}>
                    {cells}
                  </div>
                );
              })
            ) : (
              <div className="mk-empty">{t('market.nothing')}</div>
            )}
          </div>
          <Pager page={data} onPage={onPage} what={t('market.thingsWord')} one={t('market.thingWord')} />
        </div>
      </div>
    </section>
  );
}

